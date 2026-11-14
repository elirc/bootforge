// TypeScript type checker, run in a worker thread (see server/typecheck.mjs).
// A check is synchronous and takes a few hundred ms warm, so it never runs on the Express thread.
// Lib and @types SourceFiles are parsed once and reused by every later program.
import { parentPort } from 'node:worker_threads';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Virtual files live inside the repo so module resolution finds <repo>/node_modules (@types/react, express...).
const VDIR = path.join(REPO, '.tmp', 'typecheck').replace(/\\/g, '/');
const HELPERS = `${VDIR}/bootforge-expect.d.ts`;
const HELPER_SOURCE = `// Helper types for type tests (global).
type Expect<T extends true> = T;
type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false;
type NotEqual<X, Y> = true extends Equal<X, Y> ? false : true;
type IsAny<T> = 0 extends 1 & T ? true : false;
`;

const baseOptions = {
  strict: true,
  noEmit: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  moduleDetection: ts.ModuleDetectionKind.Force,
  types: ['node'],
  skipLibCheck: true,
  esModuleInterop: true,
  allowSyntheticDefaultImports: true,
  // Learner code is written as `./x` imports without extensions; never let it emit or pick up .js.
  allowJs: false,
};
const OPTIONS = {
  ts: { ...baseOptions, lib: ['lib.es2023.d.ts'] },
  tsx: { ...baseOptions, lib: ['lib.es2023.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], jsx: ts.JsxEmit.ReactJSX },
  // .ts files for plain-DOM exercises (env: 'dom'): browser globals, no JSX.
  tsdom: { ...baseOptions, lib: ['lib.es2023.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'] },
};

/** Parsed SourceFiles for everything that is not a learner file: lib, @types, node_modules. */
const cache = new Map();
const fsCache = new Map();
const lastProgram = { ts: undefined, tsx: undefined, tsdom: undefined };

function makeHost(options, virtualFiles) {
  const host = ts.createCompilerHost(options, true);
  const norm = (f) => f.replace(/\\/g, '/');
  const realGetSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (fileName, languageVersionOrOptions, onError) => {
    const f = norm(fileName);
    if (virtualFiles.has(f)) return ts.createSourceFile(f, virtualFiles.get(f), languageVersionOrOptions, true);
    const key = `${f}|${typeof languageVersionOrOptions === 'object' ? languageVersionOrOptions.impliedNodeFormat ?? '' : languageVersionOrOptions}`;
    let sf = cache.get(key);
    if (!sf) {
      sf = realGetSourceFile(fileName, languageVersionOrOptions, onError);
      if (sf) cache.set(key, sf);
    }
    return sf;
  };
  const inVdir = (f) => f.startsWith(`${VDIR}/`);
  // node_modules and lib do not change while the worker runs: answer repeated probes from memory.
  const remember = (kind, real) => (arg) => {
    const f = norm(arg);
    const key = `${kind}|${f}`;
    if (fsCache.has(key)) return fsCache.get(key);
    const value = real(arg);
    fsCache.set(key, value);
    return value;
  };
  const realFileExists = remember('exists', host.fileExists.bind(host));
  host.fileExists = (fileName) => virtualFiles.has(norm(fileName)) || (!inVdir(norm(fileName)) && realFileExists(fileName));
  const realReadFile = remember('read', host.readFile.bind(host));
  host.readFile = (fileName) => virtualFiles.get(norm(fileName)) ?? (inVdir(norm(fileName)) ? undefined : realReadFile(fileName));
  // The virtual directory does not exist on disk; module resolution asks before probing files in it.
  const realDirectoryExists = host.directoryExists ? remember('dir', host.directoryExists.bind(host)) : () => true;
  host.directoryExists = (dir) => norm(dir).replace(/\/$/, '') === VDIR || realDirectoryExists(dir);
  if (host.realpath) host.realpath = remember('realpath', host.realpath.bind(host));
  host.getCurrentDirectory = () => VDIR;
  host.writeFile = () => {};
  return host;
}

function check({ code, typeTests, jsx, dom }) {
  const kind = jsx ? 'tsx' : dom ? 'tsdom' : 'ts';
  const options = OPTIONS[kind];
  const ext = jsx ? 'tsx' : 'ts';
  const solution = `${VDIR}/solution.${ext}`;
  const testsFile = `${VDIR}/type-tests.${ext}`;
  const virtualFiles = new Map([[solution, code], [HELPERS, HELPER_SOURCE]]);
  let prefixLines = 0;
  if (typeTests) {
    const prefix = /import\s+\*\s+as\s+mod\s+from\s+['"]\.\/solution['"]/.test(typeTests) ? '' : "import * as mod from './solution';\n";
    prefixLines = prefix ? 1 : 0;
    virtualFiles.set(testsFile, prefix + typeTests);
  }
  const roots = [solution, HELPERS, ...(typeTests ? [testsFile] : [])];
  const host = makeHost(options, virtualFiles);
  const program = ts.createProgram({ rootNames: roots, options, host, oldProgram: lastProgram[kind] });
  lastProgram[kind] = program;
  const all = [
    ...program.getOptionsDiagnostics(),
    ...program.getGlobalDiagnostics(),
    ...program.getSyntacticDiagnostics(),
    ...program.getSemanticDiagnostics(),
  ];
  const labels = typeTests ? typeTestLabels(typeTests) : [];
  const diagnostics = [];
  for (const d of all) {
    const message = ts.flattenDiagnosticMessageText(d.messageText, '\n');
    const fileName = d.file ? d.file.fileName.replace(/\\/g, '/') : undefined;
    let line = 0;
    let column = 0;
    if (d.file && d.start !== undefined) {
      const pos = d.file.getLineAndCharacterOfPosition(d.start);
      line = pos.line + 1;
      column = pos.character + 1;
    }
    if (fileName === solution) diagnostics.push({ file: 'solution', line, column, code: d.code, message });
    else if (fileName === testsFile) {
      const testLine = line - prefixLines;
      const label = [...labels].reverse().find((l) => l.line <= testLine)?.label;
      diagnostics.push({ file: 'typeTests', line: testLine, column, code: d.code, message, ...(label ? { label } : {}) });
    } else if (!fileName) diagnostics.push({ file: 'options', line, column, code: d.code, message });
    // Diagnostics inside lib or node_modules files are skipped (skipLibCheck covers most of them).
  }
  return diagnostics;
}

/** `// test: <label>` comments in type tests, with 1-based line numbers. */
export function typeTestLabels(typeTests) {
  const labels = [];
  typeTests.split('\n').forEach((text, i) => {
    const m = /^\s*\/\/\s*test:\s*(.+?)\s*$/.exec(text);
    if (m) labels.push({ line: i + 1, label: m[1] });
  });
  return labels;
}

/**
 * Synchronous strict type check, for build-time tools in the main thread (content/src/_ts.mjs compileQuiz).
 * Same options and helper types as graded checks. Importing this module outside a worker is safe: the message
 * handler below only attaches inside a worker thread.
 */
export function checkSync({ code, typeTests, jsx = false, dom = false }) {
  return check({ code: String(code), typeTests: typeTests ? String(typeTests) : undefined, jsx: Boolean(jsx), dom: Boolean(dom) });
}

// ---- source rules: `forbid` and `structure` (see analyzeCode) ----

export const FORBID_RULES = ['any', 'as', 'non-null', 'ts-ignore'];
const SCRIPT_KIND = { js: ts.ScriptKind.JS, jsx: ts.ScriptKind.JSX, ts: ts.ScriptKind.TS, tsx: ts.ScriptKind.TSX };
const DIRECTIVE = /@ts-(?:ignore|expect-error|nocheck)\b/;

function parse(code, language) {
  const kind = SCRIPT_KIND[language] ?? ts.ScriptKind.TS;
  return ts.createSourceFile(`solution.${language in SCRIPT_KIND ? language : 'ts'}`, String(code), ts.ScriptTarget.ES2022, true, kind);
}
const lineOf = (sf, pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;
const snippet = (sf, node) => node.getText(sf).replace(/\s+/g, ' ').slice(0, 60);

/** Every comment in the file once, with its text (string contents are not comments). */
function comments(sf) {
  const seen = new Map();
  const text = sf.getFullText();
  const add = (ranges) => { for (const r of ranges ?? []) if (!seen.has(r.pos)) seen.set(r.pos, { pos: r.pos, text: text.slice(r.pos, r.end) }); };
  const visit = (node) => {
    add(ts.getLeadingCommentRanges(text, node.getFullStart()));
    add(ts.getTrailingCommentRanges(text, node.getEnd()));
    ts.forEachChild(node, visit);
  };
  visit(sf);
  add(ts.getLeadingCommentRanges(text, sf.endOfFileToken.getFullStart()));
  return [...seen.values()];
}

const isConstType = (type) => type && ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) && type.typeName.text === 'const';

function forbidViolations(sf, rules) {
  const found = [];
  const want = new Set(rules);
  const visit = (node) => {
    if (want.has('any') && node.kind === ts.SyntaxKind.AnyKeyword)
      found.push({ rule: 'any', line: lineOf(sf, node.getStart(sf)), text: snippet(sf, node.parent ?? node) });
    if (want.has('as') && (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) && !isConstType(node.type))
      found.push({ rule: 'as', line: lineOf(sf, node.getStart(sf)), text: snippet(sf, node) });
    if (want.has('non-null') && ts.isNonNullExpression(node))
      found.push({ rule: 'non-null', line: lineOf(sf, node.getStart(sf)), text: snippet(sf, node) });
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (want.has('ts-ignore')) {
    for (const c of comments(sf)) {
      const m = DIRECTIVE.exec(c.text);
      if (m) found.push({ rule: 'ts-ignore', line: lineOf(sf, c.pos), text: m[0] });
    }
  }
  return found.sort((a, b) => a.line - b.line);
}

const FUNCTION_KINDS = new Set([
  ts.SyntaxKind.FunctionDeclaration, ts.SyntaxKind.FunctionExpression, ts.SyntaxKind.ArrowFunction,
  ts.SyntaxKind.MethodDeclaration, ts.SyntaxKind.Constructor, ts.SyntaxKind.GetAccessor, ts.SyntaxKind.SetAccessor,
]);
const NESTING_KINDS = new Set([
  ts.SyntaxKind.IfStatement, ts.SyntaxKind.ForStatement, ts.SyntaxKind.ForInStatement, ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.WhileStatement, ts.SyntaxKind.DoStatement, ts.SyntaxKind.SwitchStatement, ts.SyntaxKind.TryStatement,
]);

function functionName(node) {
  if (node.name && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) || ts.isPrivateIdentifier(node.name))) return node.name.text;
  if (node.kind === ts.SyntaxKind.Constructor) return 'constructor';
  const p = node.parent;
  if (p && (ts.isVariableDeclaration(p) || ts.isPropertyAssignment(p) || ts.isPropertyDeclaration(p)) && p.name && ts.isIdentifier(p.name)) return p.name.text;
  return null;
}

/** Literal values a refactor should name once: strings and numbers outside imports, types and object keys. */
function literalKey(node) {
  const p = node.parent;
  if (!p) return null;
  if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isExternalModuleReference(p) || ts.isLiteralTypeNode(p)) return null;
  if ((ts.isPropertyAssignment(p) || ts.isPropertyDeclaration(p) || ts.isMethodDeclaration(p) || ts.isPropertySignature(p) || ts.isEnumMember(p)) && p.name === node) return null;
  if (ts.isExpressionStatement(p)) return null; // 'use strict'
  if (ts.isCallExpression(p) && p.expression.kind === ts.SyntaxKind.ImportKeyword) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text === '' ? null : `s:${node.text}`;
  if (ts.isNumericLiteral(node)) {
    const negative = ts.isPrefixUnaryExpression(p) && p.operator === ts.SyntaxKind.MinusToken;
    const value = (negative ? -1 : 1) * Number(node.text);
    return [0, 1, -1].includes(value) ? null : `n:${value}`;
  }
  return null;
}

function structureProblems(sf, rules) {
  const out = [];
  const fns = [];
  let maxDepth = { depth: 0, line: 0, fn: null };
  const literals = new Map();
  const declarations = new Map(); // helper name -> declaration node
  const identifiers = [];

  const visit = (node, depth, fn) => {
    let nextDepth = depth;
    let nextFn = fn;
    if (FUNCTION_KINDS.has(node.kind)) {
      const start = lineOf(sf, node.getStart(sf));
      const end = lineOf(sf, node.getEnd());
      const name = functionName(node);
      fns.push({ name, lines: end - start + 1, line: start });
      if (name && !declarations.has(name)) declarations.set(name, node);
      nextDepth = 0;
      nextFn = name ?? '(anonymous)';
    } else if (NESTING_KINDS.has(node.kind)) {
      // `else if` continues the same chain: it is not one level deeper.
      const elseIf = ts.isIfStatement(node) && node.parent && ts.isIfStatement(node.parent) && node.parent.elseStatement === node;
      if (!elseIf) nextDepth = depth + 1;
      if (nextDepth > maxDepth.depth) maxDepth = { depth: nextDepth, line: lineOf(sf, node.getStart(sf)), fn };
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && !declarations.has(node.name.text)
      && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) declarations.set(node.name.text, node.initializer);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isNumericLiteral(node)) {
      const key = literalKey(node);
      if (key) {
        const entry = literals.get(key) ?? { count: 0, line: lineOf(sf, node.getStart(sf)), text: node.getText(sf) };
        entry.count++;
        if (ts.isPrefixUnaryExpression(node.parent)) entry.text = node.parent.getText(sf);
        literals.set(key, entry);
      }
    }
    if (ts.isIdentifier(node)) identifiers.push(node);
    ts.forEachChild(node, (child) => visit(child, nextDepth, nextFn));
  };
  visit(sf, 0, null);

  if (rules.maxFunctionLines !== undefined) {
    const limit = rules.maxFunctionLines;
    const long = fns.filter((f) => f.lines > limit).sort((a, b) => b.lines - a.lines);
    out.push({
      rule: 'maxFunctionLines', name: `Structure: every function is at most ${limit} lines`, pass: long.length === 0,
      ...(long.length ? { message: `${long.slice(0, 3).map((f) => `${f.name ? `\`${f.name}\`` : `The function on line ${f.line}`} is ${f.lines} lines`).join('; ')} (limit ${limit}). Extract a helper for one of its steps.` } : {}),
    });
  }
  if (rules.maxNesting !== undefined) {
    const limit = rules.maxNesting;
    out.push({
      rule: 'maxNesting', name: `Structure: blocks nest at most ${limit} deep`, pass: maxDepth.depth <= limit,
      ...(maxDepth.depth > limit ? { message: `Line ${maxDepth.line}${maxDepth.fn ? ` (in \`${maxDepth.fn}\`)` : ''} is nested ${maxDepth.depth} levels deep (limit ${limit}). Return early or move the inner block into a helper.` } : {}),
    });
  }
  for (const helper of rules.helpers ?? []) {
    const decl = declarations.get(helper);
    const used = decl && identifiers.some((id) => id.text === helper && !(id.pos >= decl.pos && id.end <= decl.end) && !(id.parent && 'name' in id.parent && id.parent.name === id && (ts.isFunctionDeclaration(id.parent) || ts.isVariableDeclaration(id.parent) || ts.isMethodDeclaration(id.parent))));
    out.push({
      rule: 'helpers', name: `Structure: helper \`${helper}\` exists and is used`, pass: Boolean(decl && used),
      ...(decl && used ? {} : { message: decl ? `\`${helper}\` is declared but nothing calls it. Use it where the duplicated logic was.` : `Declare a function named \`${helper}\` and call it from the code that needs it.` }),
    });
  }
  if (rules.maxLiteralRepeats !== undefined) {
    const limit = rules.maxLiteralRepeats;
    const allowed = new Set((rules.allowLiterals ?? []).map((v) => (typeof v === 'number' ? `n:${v}` : `s:${v}`)));
    const repeated = [...literals.entries()].filter(([key, e]) => e.count > limit && !allowed.has(key)).map(([, e]) => e).sort((a, b) => b.count - a.count);
    out.push({
      rule: 'maxLiteralRepeats', name: `Structure: no literal value repeated more than ${limit === 1 ? 'once' : `${limit} times`}`, pass: repeated.length === 0,
      ...(repeated.length ? { message: `${repeated.slice(0, 3).map((e) => `${e.text.slice(0, 40)} appears ${e.count} times (first on line ${e.line})`).join('; ')}. Give it a name (a constant or a helper) and reuse it.` } : {}),
    });
  }
  return out;
}

/**
 * Source rules for learner code, from the syntax tree (no type information needed).
 *   forbid: subset of FORBID_RULES: explicit `any`, `as` assertions (`as const` allowed), `!` non-null assertions,
 *           `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` comments.
 *   structure: { maxFunctionLines?, maxNesting?, helpers?: string[], maxLiteralRepeats?, allowLiterals? }
 * @returns {{ forbid: { rule: string, line: number, text: string }[], structure: { rule: string, name: string, pass: boolean, message?: string }[] }}
 */
export function analyzeCode({ code, language = 'ts', forbid = [], structure }) {
  const sf = parse(code, language);
  return {
    forbid: forbid?.length ? forbidViolations(sf, forbid) : [],
    structure: structure ? structureProblems(sf, structure) : [],
  };
}

parentPort?.on('message', (msg) => {
  if (msg?.type === 'warm') {
    try { check({ code: 'export const warm: number = 1;\n', jsx: Boolean(msg.jsx) }); } catch {}
    parentPort.postMessage({ id: msg.id, diagnostics: [] });
    return;
  }
  if (msg?.type === 'analyze') {
    try { parentPort.postMessage({ id: msg.id, diagnostics: analyzeCode(msg) }); }
    catch (err) { parentPort.postMessage({ id: msg.id, error: String(err?.stack ?? err).slice(0, 2000) }); }
    return;
  }
  try {
    parentPort.postMessage({ id: msg.id, diagnostics: check(msg) });
  } catch (err) {
    parentPort.postMessage({ id: msg.id, error: String(err?.stack ?? err).slice(0, 2000) });
  }
});
