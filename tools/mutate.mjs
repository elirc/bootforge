// Mutation smoke test for code exercises (review D, R5).
// For every code exercise, generate plausible WRONG versions of the reference solution and grade them with the
// same machinery the validator and server use. A mutant that passes every test is a "survivor": the tests do
// not pin that behaviour (or, sometimes, the mutant is equivalent; see `equivalentHint`).
//
//   node tools/mutate.mjs --course <id> [--concurrency 3] [--max 8] [--only <exercise id>] [--no-typecheck]
//   node tools/mutate.mjs --all [--resume] [--concurrency 3]     every built course, one JSON per course, then SUMMARY.md
//   node tools/mutate.mjs --summary                               rebuild SUMMARY.md from the JSON files
//
// Output: opus55review/impl/mutants/<courseId>.json and SUMMARY.md (see writeCourseReport for the shape).
// All mutants of one exercise run in ONE runner process (gradeBatch), with the reference solution first:
// an exercise whose reference fails is reported under `referenceFails`, not mutated.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { gradeBatch, typecheckEnabled, stopTypechecker } from '../server/grade-core.mjs';
import { NO_MUTATE_PROMPT } from './tells.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, 'content', 'build');
export const OUT_DIR = path.join(REPO, 'opus55review', 'impl', 'mutants');
export const DEFAULT_CAP = 8;

/** Mutant classes, in the order a round-robin pick visits them (most diagnostic first). */
export const MUTANT_CLASSES = [
  'constant-return', 'mutate-input', 'sql-no-order', 'sql-compare-flip', 'sql-drop-condition', 'no-transaction', 'sql-order-direction',
  'guard-order', 'compare-flip', 'off-by-one', 'no-await', 'early-return-first', 'early-return-empty', 'equality-flip',
];

export { NO_MUTATE_PROMPT };

// ---------- helpers ----------

function hash(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

const KIND = { js: ts.ScriptKind.JS, jsx: ts.ScriptKind.JSX, ts: ts.ScriptKind.TS, tsx: ts.ScriptKind.TSX };
function parse(code, language) {
  return ts.createSourceFile(`solution.${language}`, code, ts.ScriptTarget.ES2022, true, KIND[language] ?? ts.ScriptKind.JS);
}

function applyEdits(code, edits) {
  const sorted = [...edits].sort((a, b) => b.start - a.start);
  let out = code;
  for (const e of sorted) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

/** A small line diff: the changed region with one line of context. */
export function lineDiff(before, after) {
  const a = before.split('\n');
  const b = after.split('\n');
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) { endA--; endB--; }
  const out = [];
  if (start > 0) out.push(`  ${a[start - 1]}`);
  for (let i = start; i <= endA; i++) out.push(`- ${a[i]}`);
  for (let i = start; i <= endB; i++) out.push(`+ ${b[i]}`);
  if (endA + 1 < a.length) out.push(`  ${a[endA + 1]}`);
  return { line: start + 1, text: out.join('\n').slice(0, 1500) };
}

function paramNames(node) {
  const names = new Set();
  const addBinding = (name) => {
    if (!name) return;
    if (ts.isIdentifier(name)) names.add(name.text);
    else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) for (const el of name.elements) if (!ts.isOmittedExpression(el)) addBinding(el.name);
  };
  for (let n = node; n; n = n.parent) if (ts.isFunctionLike(n)) for (const p of n.parameters ?? []) addBinding(p.name);
  return names;
}

function rootIdentifier(expr) {
  let e = expr;
  while (e && (ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e) || ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e))) e = e.expression;
  return e && ts.isIdentifier(e) ? e.text : null;
}
const isParamRooted = (expr) => { const root = rootIdentifier(expr); return root !== null && paramNames(expr).has(root); };

const COMPARE = new Map([
  [ts.SyntaxKind.LessThanToken, '<='], [ts.SyntaxKind.LessThanEqualsToken, '<'],
  [ts.SyntaxKind.GreaterThanToken, '>='], [ts.SyntaxKind.GreaterThanEqualsToken, '>'],
]);
const EQUALITY = new Map([
  [ts.SyntaxKind.EqualsEqualsEqualsToken, '!=='], [ts.SyntaxKind.ExclamationEqualsEqualsToken, '==='],
  [ts.SyntaxKind.EqualsEqualsToken, '!='], [ts.SyntaxKind.ExclamationEqualsToken, '=='],
]);
const isComparison = (node) => ts.isBinaryExpression(node) && (COMPARE.has(node.operatorToken.kind) || EQUALITY.has(node.operatorToken.kind));

function inSortComparator(node) {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isFunctionLike(n)) {
      const call = n.parent;
      return Boolean(call && ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression) && ['sort', 'toSorted'].includes(call.expression.name.text));
    }
  }
  return false;
}

/** `if (x > best) best = x` style: assigning an equal value on a tie changes nothing. */
function isTieUpdate(node) {
  const ifs = node.parent;
  if (!ifs || !ts.isIfStatement(ifs) || ifs.expression !== node) return false;
  const operands = new Set([node.left.getText(), node.right.getText()]);
  let body = ifs.thenStatement;
  if (ts.isBlock(body) && body.statements.length >= 1) body = body.statements[0];
  return ts.isExpressionStatement(body) && ts.isBinaryExpression(body.expression) && body.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken && operands.has(body.expression.left.getText());
}

// ---------- SQL text helpers (inside string literals) ----------

const SQL_HINT = /\b(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|WITH\s+\w+\s+AS)\b/i;
const CLAUSE_END = /^(?:ORDER\s+BY|GROUP\s+BY|LIMIT|OFFSET|HAVING|RETURNING|UNION|EXCEPT|INTERSECT|WINDOW)\b/i;

/** Depth-0 positions of a keyword regex (outside parentheses and quoted SQL strings) in an SQL fragment. */
function topLevelMatches(text, re) {
  const out = [];
  let depth = 0;
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) { if (ch === quote) quote = null; continue; }
    if (ch === "'" || ch === '"') { quote = ch; continue; }
    if (ch === '(') { depth++; continue; }
    if (ch === ')') { depth--; continue; }
    if (depth === 0 && (i === 0 || /\s|\(/.test(text[i - 1]))) {
      const m = re.exec(text.slice(i));
      if (m && m.index === 0) out.push({ index: i, length: m[0].length });
    }
  }
  return out;
}

/** End of a clause starting at `from`: the next depth-0 clause keyword, `;`, unmatched `)` or end of text. */
function clauseEnd(text, from, stopAtLogic = false) {
  let depth = 0;
  let quote = null;
  for (let i = from; i < text.length; i++) {
    const ch = text[i];
    if (quote) { if (ch === quote) quote = null; continue; }
    if (ch === "'" || ch === '"') { quote = ch; continue; }
    if (ch === '(') { depth++; continue; }
    if (ch === ')') { if (depth === 0) return i; depth--; continue; }
    if (depth > 0) continue;
    if (ch === ';') return i;
    if (/\s/.test(ch)) {
      const rest = text.slice(i).replace(/^\s+/, '');
      if (CLAUSE_END.test(rest) || (stopAtLogic && /^(?:AND|OR)\b/i.test(rest))) return i;
    }
  }
  return text.length;
}

function sqlEdits(text) {
  const found = { order: [], compare: [], drop: [] };
  // ORDER BY at depth 0 (not inside OVER (...) or a subquery)
  found.direction = [];
  found.limit = [];
  for (const m of topLevelMatches(text, /^ORDER\s+BY\b/i)) {
    let start = m.index;
    while (start > 0 && /\s/.test(text[start - 1])) start--;
    let end = clauseEnd(text, m.index + m.length);
    while (end > m.index && /\s/.test(text[end - 1])) end--;
    found.order.push({ start, end, text: '', what: text.slice(m.index, end).trim() });
    // first sort key: flip ASC/DESC (or add DESC)
    const keyStart = m.index + m.length;
    const firstKey = /^\s*([^,]+?)(\s+(?:ASC|DESC))?(?=\s*,|$)/i.exec(text.slice(keyStart, end));
    if (firstKey) {
      const dirAt = firstKey[2] ? keyStart + firstKey.index + firstKey[0].length - firstKey[2].length : keyStart + firstKey.index + firstKey[0].length;
      const flipped = firstKey[2] ? (/DESC/i.test(firstKey[2]) ? ' ASC' : ' DESC') : ' DESC';
      found.direction.push({ start: dirAt, end: dirAt + (firstKey[2]?.length ?? 0), text: flipped, what: `ORDER BY ${firstKey[1].trim()}${flipped}` });
    }
  }
  for (const m of text.matchAll(/\b(LIMIT|OFFSET)\s+(\d+)\b/gi)) {
    const n = Number(m[2]);
    const at = m.index + m[0].length - m[2].length;
    found.limit.push({ start: at, end: at + m[2].length, text: String(n + 1), what: `${m[1]} ${n} → ${n + 1}` });
  }
  // comparison operators (not <>, !=, ->, ->>, <=> )
  const re = /(?<![<>!=\-])(>=|<=|>|<)(?![>=<])/g;
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) { if (ch === quote) quote = null; continue; }
    if (ch === "'") { quote = ch; continue; }
    re.lastIndex = i;
    const m = re.exec(text);
    if (m && m.index === i) {
      const flipped = { '>': '>=', '>=': '>', '<': '<=', '<=': '<' }[m[1]];
      found.compare.push({ start: i, end: i + m[1].length, text: flipped, what: `${m[1]} → ${flipped}` });
      i += m[1].length - 1;
    }
  }
  // WHERE a AND b ...: drop the second condition
  for (const w of topLevelMatches(text, /^WHERE\b/i)) {
    const whereEnd = clauseEnd(text, w.index + w.length);
    const body = text.slice(w.index + w.length, whereEnd);
    const logic = topLevelMatches(body, /^(?:AND|OR)\b/i).filter((l) => !/\bBETWEEN\s+\S+\s*$/i.test(body.slice(0, l.index)));
    if (!logic.length) continue;
    const first = logic[0];
    const absStart = w.index + w.length + first.index;
    let start = absStart;
    while (start > 0 && /\s/.test(text[start - 1])) start--;
    const end = clauseEnd(text, absStart + first.length, true);
    if (end <= absStart + first.length) continue;
    found.drop.push({ start, end, text: '', what: `drops "${text.slice(absStart, end).trim().slice(0, 80)}"` });
  }
  return found;
}

// ---------- mutant generation ----------

function firstCaseConstant(ex, fnName) {
  for (const t of ex.tests ?? []) {
    const code = String(t.code ?? '');
    if (fnName && !new RegExp(`mod\\.${fnName}\\b`).test(code)) continue;
    const m = /assert\.(?:deepStrictEqual|deepEqual|strictEqual|equal)\(\s*got\s*,\s*([^\n]+?)\s*\);\s*$/m.exec(code);
    if (m && m[1].length <= 300) return m[1];
  }
  return null;
}

function returnKind(fn) {
  const kinds = new Set();
  const visit = (n) => {
    if (n !== fn && ts.isFunctionLike(n)) return;
    if (ts.isReturnStatement(n) && n.expression) kinds.add(kindOf(n.expression));
    ts.forEachChild(n, visit);
  };
  if (fn.body && !ts.isBlock(fn.body)) kinds.add(kindOf(fn.body));
  else if (fn.body) visit(fn.body);
  return kinds;
}
function kindOf(e) {
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression?.(e)) e = e.expression;
  if (ts.isArrayLiteralExpression(e)) return 'array';
  if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && ['map', 'filter', 'slice', 'concat', 'flatMap', 'sort', 'toSorted', 'reverse'].includes(e.expression.name.text)) return 'array';
  if (ts.isStringLiteral(e) || ts.isTemplateExpression(e) || ts.isNoSubstitutionTemplateLiteral(e)) return 'string';
  if (ts.isNumericLiteral(e)) return 'number';
  if (e.kind === ts.SyntaxKind.TrueKeyword || e.kind === ts.SyntaxKind.FalseKeyword || (ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.ExclamationToken) || (ts.isBinaryExpression(e) && (COMPARE.has(e.operatorToken.kind) || EQUALITY.has(e.operatorToken.kind)))) return 'boolean';
  if (ts.isObjectLiteralExpression(e)) return 'object';
  if (e.kind === ts.SyntaxKind.NullKeyword) return 'null';
  return 'other';
}
const EMPTY = { array: '[]', string: "''", number: '0', boolean: 'false', object: '{}', null: 'undefined', other: 'undefined' };

function exportedFunctions(sf) {
  const out = [];
  const exported = (node) => node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.body && exported(st)) out.push({ name: st.name?.text ?? 'default', fn: st });
    if (ts.isVariableStatement(st) && exported(st)) for (const d of st.declarationList.declarations) {
      if (d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)) && ts.isIdentifier(d.name)) out.push({ name: d.name.text, fn: d.initializer });
    }
  }
  return out;
}

/** Edit that makes `fn` return `value` immediately. */
function earlyReturn(fn, value, code) {
  if (fn.body && ts.isBlock(fn.body)) return { start: fn.body.getStart() + 1, end: fn.body.getStart() + 1, text: ` return ${value};` };
  if (fn.body) {
    const start = fn.body.getStart();
    const end = fn.body.getEnd();
    const wrapped = code[start] === '(' ? `(${value})` : value.startsWith('{') ? `(${value})` : value;
    return { start, end, text: wrapped };
  }
  return null;
}

/**
 * Every candidate mutant of an exercise's reference solution (before the cap):
 * `{ cls, edits, description, maybeEquivalent, equivalentHint }`.
 */
export function candidateMutants(ex) {
  const code = String(ex.solution ?? '');
  const language = ex.language ?? 'js';
  const sf = parse(code, language);
  const noMutatePrompt = NO_MUTATE_PROMPT.test(String(ex.prompt ?? ''));
  const out = [];
  const add = (cls, edits, description, equivalentHint = null, maybeEquivalent = false) => {
    if (edits.some((e) => !e)) return;
    out.push({ cls, edits, description, equivalentHint, maybeEquivalent });
  };
  const txStatements = [];

  const visit = (node) => {
    // comparisons
    if (ts.isBinaryExpression(node) && COMPARE.has(node.operatorToken.kind)) {
      const op = node.operatorToken;
      const to = COMPARE.get(op.kind);
      const sortTie = inSortComparator(node);
      const tie = isTieUpdate(node);
      add('compare-flip', [{ start: op.getStart(), end: op.getEnd(), text: to }], `\`${op.getText()}\` → \`${to}\` in \`${node.getText().slice(0, 60)}\``,
        sortTie ? 'Inside a sort comparator: only differs when two items tie. Equivalent if ties never occur or order among ties is unspecified.'
          : tie ? 'A tie assigns an equal value: equivalent unless identity, an index or a second field is returned.'
            : 'Survives when no test puts both sides equal: add a boundary case.', sortTie || tie);
    }
    if (ts.isBinaryExpression(node) && EQUALITY.has(node.operatorToken.kind)) {
      const op = node.operatorToken;
      add('equality-flip', [{ start: op.getStart(), end: op.getEnd(), text: EQUALITY.get(op.kind) }], `\`${op.getText()}\` → \`${EQUALITY.get(op.kind)}\` in \`${node.getText().slice(0, 60)}\``);
    }
    // 0/1 literals in conditions and slices
    if (ts.isNumericLiteral(node) && (node.text === '0' || node.text === '1')) {
      let p = node.parent;
      if (p && ts.isPrefixUnaryExpression(p)) p = p.parent;
      const inArith = p && ts.isBinaryExpression(p) && [ts.SyntaxKind.PlusToken, ts.SyntaxKind.MinusToken].includes(p.operatorToken.kind);
      const ctx = inArith ? p.parent : p;
      const isCond = ctx && isComparison(ctx);
      const isSlice = ctx && ts.isCallExpression(ctx) && ts.isPropertyAccessExpression(ctx.expression) && ['slice', 'substring', 'substr', 'splice', 'at'].includes(ctx.expression.name.text) && ctx.arguments.some((a) => a === (inArith ? p : node) || a === node.parent);
      const isIndexArith = inArith && ctx && ts.isElementAccessExpression(ctx);
      if (isCond || isSlice || isIndexArith) {
        const to = node.text === '0' ? '1' : '0';
        add('off-by-one', [{ start: node.getStart(), end: node.getEnd(), text: to }], `\`${node.text}\` → \`${to}\` in \`${(ctx ?? node).getText().slice(0, 60)}\``, 'Survives when no test sits on the boundary this literal sets.');
      }
    }
    // await removed
    if (ts.isAwaitExpression(node)) {
      const inner = node.expression.getText();
      const returnAwait = ts.isReturnStatement(node.parent) && !(() => { for (let n = node.parent; n && !ts.isFunctionLike(n); n = n.parent) if (ts.isTryStatement(n)) return true; return false; })();
      add('no-await', [{ start: node.getStart(), end: node.getEnd(), text: `(${inner})` }], `\`await\` removed from \`${node.getText().slice(0, 60)}\``,
        returnAwait ? '`return await` outside try/catch: removing it is equivalent (the caller awaits the same promise).' : 'Survives when no test checks the awaited result or the order of effects.', returnAwait);
    }
    // SQL inside strings
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      // Work on the literal's inner text (without its quotes, backticks or `${` / `}` delimiters).
      const tail = ts.isTemplateHead(node) || ts.isTemplateMiddle(node) ? 2 : 1;
      const start = node.getStart() + 1;
      const raw = code.slice(start, node.getEnd() - tail);
      // A literal is SQL when the whole expression it belongs to ('SELECT …' + x + ' ORDER BY id', a template) looks like SQL.
      let whole = node;
      while (whole.parent && (ts.isTemplateExpression(whole.parent) || ts.isTemplateSpan(whole.parent) || ts.isParenthesizedExpression(whole.parent)
        || (ts.isBinaryExpression(whole.parent) && whole.parent.operatorToken.kind === ts.SyntaxKind.PlusToken))) whole = whole.parent;
      if (SQL_HINT.test(whole.getText())) {
        const found = sqlEdits(raw);
        const tx = /^\s*(?:BEGIN|COMMIT|ROLLBACK|END|SAVEPOINT|RELEASE)\b/i.test(raw);
        if (!tx) {
          for (const e of found.order) add('sql-no-order', [{ start: start + e.start, end: start + e.end, text: '' }], `\`${e.what.slice(0, 60)}\` removed`, 'Survives when the seed rows already come back in this order (insert them out of order) or the query returns one row.', /\bLIMIT\s+1\b|\bCOUNT\s*\(|\bSUM\s*\(/i.test(raw));
          for (const e of found.compare) add('sql-compare-flip', [{ start: start + e.start, end: start + e.end, text: e.text }], `SQL \`${e.what}\``, 'Survives when no seed row sits exactly on the boundary value.');
          for (const e of found.drop) add('sql-drop-condition', [{ start: start + e.start, end: start + e.end, text: '' }], `SQL WHERE ${e.what}`, 'Survives when every seed row that fails this condition also fails the others (add a row that only this condition excludes).');
          for (const e of found.direction) add('sql-order-direction', [{ start: start + e.start, end: start + e.end, text: e.text }], `SQL sort reversed: \`${e.what.slice(0, 60)}\``, 'Survives when the result has at most one row, or ties on the first key decide the order.');
          for (const e of found.limit) add('off-by-one', [{ start: start + e.start, end: start + e.end, text: e.text }], `SQL \`${e.what}\``, 'Survives when the seed data has no row past the limit.');
        }
      }
    }
    // transaction statements (collected, removed together)
    if (ts.isExpressionStatement(node) && /(['"`])\s*(?:BEGIN|COMMIT|ROLLBACK|END\s+TRANSACTION|SAVEPOINT|RELEASE)\b[^'"`]*\1/i.test(node.getText()) && /\.(?:exec|prepare|run)\s*\(/.test(node.getText())) txStatements.push(node);
    // mutate-input: only where the prompt promises the input stays untouched
    if (noMutatePrompt) mutateInputSites(node, code, add);
    // guard-order: adjacent guard clauses swapped
    if (ts.isBlock(node) || ts.isSourceFile(node) || ts.isCaseClause?.(node)) {
      const stmts = node.statements ?? [];
      for (let i = 0; i + 1 < stmts.length; i++) {
        const a = stmts[i];
        const b = stmts[i + 1];
        if (isGuard(a) && isGuard(b)) {
          add('guard-order', [{ start: a.getStart(), end: a.getEnd(), text: b.getText() }, { start: b.getStart(), end: b.getEnd(), text: a.getText() }],
            `guard \`${a.expression.getText().slice(0, 40)}\` and guard \`${b.expression.getText().slice(0, 40)}\` swapped`,
            'Equivalent when both conditions can never hold together; otherwise add a case where both are true.');
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  if (txStatements.length) {
    add('no-transaction', txStatements.map((s) => ({ start: s.getStart(), end: s.getEnd(), text: ';' })),
      `transaction removed (${txStatements.length} BEGIN/COMMIT/ROLLBACK statement${txStatements.length === 1 ? '' : 's'})`,
      'Survives unless a test makes a later write fail and checks that the earlier writes were rolled back.');
  }

  for (const { name, fn } of exportedFunctions(sf)) {
    const constant = firstCaseConstant(ex, name);
    if (constant) add('constant-return', [earlyReturn(fn, constant, code)], `\`${name}\` returns the first case's expected value \`${constant.slice(0, 50)}\` for every input`, 'Survives when every test expects the same value: add a case with a different answer.');
    const kinds = [...returnKind(fn)];
    const kind = kinds.find((k) => k !== 'other') ?? 'other';
    add('early-return-empty', [earlyReturn(fn, EMPTY[kind], code)], `\`${name}\` returns \`${EMPTY[kind]}\` immediately`, 'Survives when a test expects an empty result for every input it tries.');
    if (kind === 'boolean') add('early-return-empty', [earlyReturn(fn, 'true', code)], `\`${name}\` returns \`true\` immediately`, 'Survives when every test expects true.');
    const first = fn.parameters?.[0];
    if (first && ts.isIdentifier(first.name)) {
      const p = first.name.text;
      const usedAsArray = new RegExp(`\\b${p}\\s*(?:\\.\\s*(?:map|filter|reduce|forEach|find|findIndex|some|every|sort|slice|length|at|flatMap|includes|indexOf)\\b|\\[)|\\.\\.\\.${p}\\b`).test(fn.body?.getText() ?? '');
      if (usedAsArray) add('early-return-first', [earlyReturn(fn, `${p}[0]`, code)], `\`${name}\` returns its first input element \`${p}[0]\``, 'Survives when the expected answer is always the first element (put it later in a case).');
    }
  }
  return out;
}

function isGuard(st) {
  if (!ts.isIfStatement(st) || st.elseStatement) return false;
  let body = st.thenStatement;
  if (ts.isBlock(body)) { if (body.statements.length !== 1) return false; body = body.statements[0]; }
  return ts.isReturnStatement(body) || ts.isThrowStatement(body) || ts.isContinueStatement(body);
}

function mutateInputSites(node, code, add) {
  const hint = 'Survives when no test freezes the input or compares it with a copy afterwards.';
  // [...arg, x] -> (arg.push(x), arg)
  if (ts.isArrayLiteralExpression(node) && node.elements.length >= 1 && ts.isSpreadElement(node.elements[0]) && isParamRooted(node.elements[0].expression)) {
    const target = node.elements[0].expression.getText();
    const rest = node.elements.slice(1);
    if (rest.every((e) => !ts.isSpreadElement(e)) && !(node.parent && ts.isPropertyAccessExpression(node.parent))) {
      const text = rest.length ? `(${target}.push(${rest.map((e) => e.getText()).join(', ')}), ${target})` : target;
      add('mutate-input', [{ start: node.getStart(), end: node.getEnd(), text }], `\`${node.getText().slice(0, 50)}\` → pushes onto \`${target}\` in place`, hint);
    }
  }
  // { ...arg, k: v } -> Object.assign(arg, { k: v })
  if (ts.isObjectLiteralExpression(node) && node.properties.length >= 1 && ts.isSpreadAssignment(node.properties[0]) && isParamRooted(node.properties[0].expression)) {
    const target = node.properties[0].expression.getText();
    const rest = node.properties.slice(1).map((p) => p.getText()).join(', ');
    add('mutate-input', [{ start: node.getStart(), end: node.getEnd(), text: `Object.assign(${target}, { ${rest} })` }], `\`{ ...${target}, … }\` → \`Object.assign(${target}, …)\` (writes into the input)`, hint);
  }
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
    const method = node.expression.name.text;
    const recv = node.expression.expression;
    const args = node.arguments.map((a) => a.getText()).join(', ');
    // [...arg].sort() / arg.slice().sort() / arg.toSorted() -> arg.sort()
    const copied = ts.isArrayLiteralExpression(recv) && recv.elements.length === 1 && ts.isSpreadElement(recv.elements[0]) ? recv.elements[0].expression
      : ts.isCallExpression(recv) && ts.isPropertyAccessExpression(recv.expression) && recv.expression.name.text === 'slice' && recv.arguments.length === 0 ? recv.expression.expression : null;
    if (['sort', 'reverse'].includes(method) && copied && isParamRooted(copied))
      add('mutate-input', [{ start: node.getStart(), end: node.getEnd(), text: `${copied.getText()}.${method}(${args})` }], `copy dropped: \`${copied.getText()}.${method}()\` sorts the input in place`, hint);
    if (['toSorted', 'toReversed'].includes(method) && isParamRooted(recv))
      add('mutate-input', [{ start: node.getStart(), end: node.getEnd(), text: `${recv.getText()}.${method === 'toSorted' ? 'sort' : 'reverse'}(${args})` }], `\`${method}\` → in-place \`${method === 'toSorted' ? 'sort' : 'reverse'}\` on the input`, hint);
    if (method === 'filter' && isParamRooted(recv) && node.arguments.length >= 1)
      add('mutate-input', [{ start: node.getStart(), end: node.getEnd(), text: `((a, f) => { for (let i = a.length - 1; i >= 0; i--) if (!f(a[i], i, a)) a.splice(i, 1); return a; })(${recv.getText()}, ${node.arguments[0].getText()})` }], `\`${recv.getText()}.filter(…)\` → splices the input in place`, hint);
    if (method === 'map' && isParamRooted(recv) && node.arguments.length >= 1)
      add('mutate-input', [{ start: node.getStart(), end: node.getEnd(), text: `((a, f) => { a.forEach((v, i) => { a[i] = f(v, i, a); }); return a; })(${recv.getText()}, ${node.arguments[0].getText()})` }], `\`${recv.getText()}.map(…)\` → overwrites the input's elements`, hint);
    if (method === 'concat' && isParamRooted(recv) && node.arguments.length >= 1)
      add('mutate-input', [{ start: node.getStart(), end: node.getEnd(), text: `(${recv.getText()}.push(...[].concat(${args})), ${recv.getText()})` }], `\`concat\` → pushes onto \`${recv.getText()}\` in place`, hint);
  }
}

/**
 * The mutants graded for one exercise: up to `cap`, picked round-robin across classes (MUTANT_CLASSES order),
 * each class's sites in a stable pseudo-random order seeded by the exercise id. Same input, same mutants.
 */
export function selectMutants(ex, cap = DEFAULT_CAP) {
  const code = String(ex.solution ?? '');
  let candidates;
  try { candidates = candidateMutants(ex); } catch { return []; }
  const byClass = new Map(MUTANT_CLASSES.map((c) => [c, []]));
  for (const m of candidates) byClass.get(m.cls)?.push(m);
  for (const [cls, list] of byClass) list.sort((a, b) => hash(`${ex.id}|${cls}|${a.edits[0].start}`) - hash(`${ex.id}|${cls}|${b.edits[0].start}`));
  const picked = [];
  const seen = new Set([code]);
  let round = 0;
  while (picked.length < cap) {
    let any = false;
    for (const cls of MUTANT_CLASSES) {
      const list = byClass.get(cls);
      if (round >= list.length) continue;
      any = true;
      if (picked.length >= cap) break;
      const m = list[round];
      const mutated = applyEdits(code, m.edits);
      if (seen.has(mutated)) continue;
      seen.add(mutated);
      // One small diff per edit (a transaction removal touches several distant lines).
      const whole = lineDiff(code, mutated);
      const parts = [...m.edits].sort((a, b) => a.start - b.start).map((e) => lineDiff(code, applyEdits(code, [e])));
      const diff = parts.length === 1 || whole.text.split('\n').length <= 10 ? whole : { line: parts[0].line, text: parts.map((p) => p.text).join('\n  …\n').slice(0, 1500) };
      picked.push({ ...m, code: mutated, diff });
    }
    if (!any) break;
    round++;
  }
  return picked;
}

/** Exercises the mutation test applies to: code with run-time tests, not test-writing suites. */
export function mutable(ex) {
  if (ex.type !== 'code' || !ex.solution || !Array.isArray(ex.tests) || !ex.tests.length) return false;
  if (ex.suite || ex.format === 'test-writing' || /\bexport\s+(?:async\s+)?function\s+verify\s*\(/.test(ex.solution)) return false;
  return true;
}

/** Grade an exercise's mutants. Returns { id, graded, survivors, killed, referenceFails?, error? }. */
export async function mutateExercise(ex, { cap = DEFAULT_CAP, typecheck = true } = {}) {
  const mutants = selectMutants(ex, cap);
  if (!mutants.length) return { id: ex.id, graded: 0, survivors: [], killed: 0, classes: {} };
  const checked = typecheck && typecheckEnabled(ex);
  const graded = await gradeBatch([ex.solution, ...mutants.map((m) => m.code)], ex.language, ex.tests, { ...ex, typecheck: checked, structure: undefined });
  const [reference, ...rest] = graded;
  if (!reference.pass) {
    const infra = reference.results.some((r) => r.infra);
    return { id: ex.id, graded: 0, survivors: [], killed: 0, classes: {}, ...(infra ? { error: 'type checker could not run' } : { referenceFails: reference.results.filter((r) => !r.pass).map((r) => `${r.name}: ${String(r.message ?? '').slice(0, 160)}`).join(' | ').slice(0, 400) }) };
  }
  const survivors = [];
  const classes = {};
  let killed = 0;
  rest.forEach((g, i) => {
    const m = mutants[i];
    classes[m.cls] ??= { generated: 0, survived: 0 };
    classes[m.cls].generated++;
    if (g.results.some((r) => r.infra)) return;
    if (g.pass) {
      classes[m.cls].survived++;
      survivors.push({ class: m.cls, description: m.description, line: m.diff.line, diff: m.diff.text, maybeEquivalent: m.maybeEquivalent, equivalentHint: m.equivalentHint });
    } else killed++;
  });
  return { id: ex.id, graded: mutants.length, survivors, killed, classes };
}

function courseExercises(course) {
  const list = [];
  for (const m of course.modules ?? []) for (const l of m.lessons ?? []) for (const ex of l.exercises ?? []) list.push(ex);
  return list;
}

async function pool(items, n, fn, onDone) {
  const queue = [...items];
  let done = 0;
  await Promise.all(Array.from({ length: Math.max(1, n) }, async () => {
    while (queue.length) {
      const item = queue.shift();
      await fn(item);
      onDone?.(++done);
    }
  }));
}

/**
 * Mutate one course and write <OUT_DIR>/<courseId>.json:
 * { course, generatedAt, cap, typecheck, exercises, mutable, mutants, killed, survived, exercisesWithSurvivors,
 *   byClass: { cls: { generated, survived } }, survivors: { exerciseId: [{ class, description, line, diff, maybeEquivalent, equivalentHint }] },
 *   referenceFails: { exerciseId: reason }, errors: { exerciseId: reason } }
 */
export async function mutateCourse(courseId, { cap = DEFAULT_CAP, concurrency = 3, only = null, typecheck = true, write = true, log = console.log } = {}) {
  const course = JSON.parse(fs.readFileSync(path.join(BUILD, `${courseId}.json`), 'utf8'));
  const all = courseExercises(course);
  const targets = all.filter(mutable).filter((ex) => !only || ex.id === only);
  const report = {
    course: courseId, generatedAt: new Date().toISOString(), cap, typecheck, exercises: all.length, mutable: targets.length,
    mutants: 0, killed: 0, survived: 0, exercisesWithSurvivors: 0, byClass: {}, survivors: {}, referenceFails: {}, errors: {},
  };
  const started = performance.now();
  await pool(targets, concurrency, async (ex) => {
    let r;
    try { r = await mutateExercise(ex, { cap, typecheck }); }
    catch (err) { report.errors[ex.id] = String(err?.message ?? err).slice(0, 300); return; }
    if (r.error) report.errors[ex.id] = r.error;
    if (r.referenceFails) report.referenceFails[ex.id] = r.referenceFails;
    report.mutants += r.graded;
    report.killed += r.killed;
    report.survived += r.survivors.length;
    for (const [cls, c] of Object.entries(r.classes)) {
      report.byClass[cls] ??= { generated: 0, survived: 0 };
      report.byClass[cls].generated += c.generated;
      report.byClass[cls].survived += c.survived;
    }
    if (r.survivors.length) { report.survivors[ex.id] = r.survivors; report.exercisesWithSurvivors++; }
  }, (done) => { if (done % 25 === 0) log(`  ${courseId}: ${done}/${targets.length} exercises (${Math.round((performance.now() - started) / 1000)} s)`); });
  // Stable output order.
  report.survivors = Object.fromEntries(Object.entries(report.survivors).sort(([a], [b]) => a.localeCompare(b)));
  report.seconds = Math.round((performance.now() - started) / 1000);
  if (write && !only) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(path.join(OUT_DIR, `${courseId}.json`), JSON.stringify(report, null, 1) + '\n');
  }
  return report;
}

/** SUMMARY.md from every <OUT_DIR>/<course>.json. */
export function writeSummary() {
  const files = fs.existsSync(OUT_DIR) ? fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.json')).sort() : [];
  let archived = {};
  try { archived = JSON.parse(fs.readFileSync(path.join(REPO, 'content', 'archive.json'), 'utf8')); } catch {}
  const rows = [];
  const totals = { mutable: 0, mutants: 0, survived: 0, withSurvivors: 0, refFails: 0 };
  const classTotals = {};
  for (const f of files) {
    let r;
    try { r = JSON.parse(fs.readFileSync(path.join(OUT_DIR, f), 'utf8')); } catch { continue; }
    if (!r?.course) continue;
    const refFails = Object.keys(r.referenceFails ?? {}).length;
    const maybeEq = Object.values(r.survivors ?? {}).flat().filter((s) => s.maybeEquivalent).length;
    rows.push({ ...r, refFails, maybeEq });
    totals.mutable += r.mutable; totals.mutants += r.mutants; totals.survived += r.survived; totals.withSurvivors += r.exercisesWithSurvivors; totals.refFails += refFails;
    for (const [cls, c] of Object.entries(r.byClass ?? {})) {
      classTotals[cls] ??= { generated: 0, survived: 0 };
      classTotals[cls].generated += c.generated;
      classTotals[cls].survived += c.survived;
    }
  }
  const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '–');
  const lines = [
    '# Mutation smoke test: survivors per course',
    '',
    'Generated by `node tools/mutate.mjs` (review D, R5). A survivor is a plausible wrong version of the reference',
    'solution that passes every test. Each course JSON lists survivors per exercise id with the diff, the mutant class',
    'and an `equivalentHint`; `maybeEquivalent: true` marks mutants that may behave identically (check before fixing).',
    'Fix a survivor by adding the test case the hint names (a boundary row, an out-of-order seed, a frozen input...).',
    '',
    `Totals: ${totals.mutable} exercises mutated, ${totals.mutants} mutants, **${totals.survived} survivors** (${pct(totals.survived, totals.mutants)}) in ${totals.withSurvivors} exercises; ${totals.refFails} reference solutions failed their own tests.`,
    '',
    '| course | exercises mutated | mutants | survivors | survival | exercises with survivors | maybe equivalent | reference fails | archived |',
    '|---|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.course} | ${r.mutable} | ${r.mutants} | ${r.survived} | ${pct(r.survived, r.mutants)} | ${r.exercisesWithSurvivors} | ${r.maybeEq} | ${r.refFails} | ${archived[r.course] ? 'yes' : ''} |`),
    '',
    '## By mutant class',
    '',
    '| class | generated | survived | survival |',
    '|---|---|---|---|',
    ...MUTANT_CLASSES.filter((c) => classTotals[c]).map((c) => `| ${c} | ${classTotals[c].generated} | ${classTotals[c].survived} | ${pct(classTotals[c].survived, classTotals[c].generated)} |`),
    '',
  ];
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'SUMMARY.md'), lines.join('\n'));
  return totals;
}

// ---------- CLI ----------

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const cap = Number(opt('--max')) || DEFAULT_CAP;
  const concurrency = Number(opt('--concurrency')) || 3;
  const typecheck = !args.includes('--no-typecheck');
  if (args.includes('--summary')) {
    const t = writeSummary();
    console.log(`SUMMARY.md: ${t.survived} survivors in ${t.withSurvivors} exercises`);
  } else if (args.includes('--all')) {
    const courses = fs.readdirSync(BUILD).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort();
    for (const id of courses) {
      if (args.includes('--resume') && fs.existsSync(path.join(OUT_DIR, `${id}.json`))) continue;
      const r = await mutateCourse(id, { cap, concurrency, typecheck });
      console.log(`${id}: ${r.mutable} exercises, ${r.mutants} mutants, ${r.survived} survivors in ${r.exercisesWithSurvivors} exercises (${r.seconds} s)`);
      writeSummary();
    }
    writeSummary();
  } else if (opt('--course')) {
    const only = opt('--only') ?? null;
    const r = await mutateCourse(opt('--course'), { cap, concurrency, only, typecheck });
    console.log(`${r.course}: ${r.mutable} exercises, ${r.mutants} mutants, ${r.killed} killed, ${r.survived} survivors in ${r.exercisesWithSurvivors} exercises (${r.seconds} s)`);
    for (const [id, list] of Object.entries(r.survivors)) {
      console.log(`\n${id}`);
      for (const s of list) console.log(`  [${s.class}]${s.maybeEquivalent ? ' (maybe equivalent)' : ''} ${s.description}\n${s.diff.split('\n').map((l) => `      ${l}`).join('\n')}`);
    }
    for (const [id, why] of Object.entries(r.referenceFails)) console.log(`REFERENCE FAILS ${id}: ${why}`);
    for (const [id, why] of Object.entries(r.errors)) console.log(`ERROR ${id}: ${why}`);
    if (!only) writeSummary();
  } else {
    console.log('usage: node tools/mutate.mjs --course <id> [--only <exercise id>] [--max 8] [--concurrency 3] [--no-typecheck] | --all [--resume] | --summary');
  }
  await stopTypechecker();
}
