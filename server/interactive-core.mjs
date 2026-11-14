// Grading for the non-code teaching formats: Parsons problems, fill-in-the-blank, spot-the-bug, matching,
// flashcards, stepped worked examples, trace-the-state, estimates, diff reviews and debugging-session paths.
// Plain JS so the server, tools/validate.mjs, and tests share one implementation.

import { gradeDiagram, diagramErrors, diagramReference, diagramSolutionText } from './diagram-core.mjs'; // m-mock: diagram type

export const INTERACTIVE_TYPES = ['parsons', 'fill', 'spot', 'match', 'flashcard', 'steps', 'trace', 'estimate', 'review', 'branch', 'diagram'];
export const BLANK = '___';
export const FLASHCARD_RATINGS = ['again', 'good', 'easy'];
/** Diff-review flag categories, in display order. */
export const REVIEW_CATEGORIES = ['bug', 'security', 'performance', 'naming', 'test-gap'];
export const REVIEW_LABELS = { bug: 'Bug', security: 'Security', performance: 'Performance', naming: 'Naming / readability', 'test-gap': 'Test gap' };
/** Estimates pass within this factor of the reference unless the exercise sets its own tolerance. */
export const DEFAULT_ESTIMATE_FACTOR = 3;

/**
 * Deterministic per-exercise shuffle. By default it never returns the original order (Parsons and
 * matching must need rearranging); pass fair = true for an unbiased shuffle of answer options.
 */
export function shuffleFor(id, items, fair = false) {
  let seed = 2166136261;
  for (const ch of id) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (!fair && out.length > 1 && out.every((item, i) => item === items[i])) out.push(out.shift());
  return out;
}

const CODE_SPAN = /(`+[^`]*?`+)/;
const codeSpan = (part) => { const m = /^(`+)([^`]*?)\1$/.exec(part); return m ? (m[2].trim() || m[2]) : null; };

/** `Promise.any` → Promise.any: drops inline-code backticks from a value shown as plain text. */
export function stripCodeTicks(value) {
  return String(value ?? '').split(CODE_SPAN).map((part) => codeSpan(part) ?? part).join('').replace(/`/g, '');
}

/**
 * Plain-text form of inline markdown for result labels, which the client renders as text:
 * `code` → code, **bold** / *em* → text, [text](url) → text. Code-span contents are kept verbatim,
 * and operators such as `2**3` or `a * b` outside code spans are left alone.
 */
export function stripInlineMarkdown(value) {
  return String(value ?? '').split(CODE_SPAN).map((part) => codeSpan(part) ?? part
    .replace(/\[([^\]\n]+)\]\([^)\s]*\)/g, '$1')
    .replace(/(^|[^\w*])\*\*(?=\S)([^\n]*?\S)\*\*(?![\w*])/g, '$1$2')
    .replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?![\w*])/g, '$1$2')).join('').replace(/`/g, '');
}

const collapse = (s) => String(s).trim().replace(/\s+/g, ' ');
const stripSemi = (s) => s.replace(/;$/, '');
const QUOTES = '\'"`';

/**
 * Split source into ['code', text] and ['str', content] segments. String literals in any quote style become
 * 'str' with their quote escapes resolved. Returns null when a quote is unterminated or a template literal
 * interpolates (`${`), so callers fall back to a plain comparison.
 */
export function lexStrings(src) {
  const s = String(src);
  const out = [];
  let buf = '';
  for (let i = 0; i < s.length;) {
    const q = s[i];
    if (!QUOTES.includes(q)) { buf += q; i++; continue; }
    let j = i + 1;
    let content = '';
    while (j < s.length && s[j] !== q) {
      if (s[j] === '\\' && j + 1 < s.length) { content += QUOTES.includes(s[j + 1]) ? s[j + 1] : s[j] + s[j + 1]; j += 2; continue; }
      if (q !== '`' && s[j] === '\n') return null;
      content += s[j++];
    }
    if (j >= s.length || (q === '`' && content.includes('${'))) return null;
    if (buf) out.push(['code', buf]);
    buf = '';
    out.push(['str', content]);
    i = j + 1;
  }
  if (buf) out.push(['code', buf]);
  return out;
}

const quoteSingle = (content) => `'${content.replace(/[\\']/g, '\\$&')}'`;
const WORD = /[\w$]/;

/**
 * Comparison key for a code blank: string literals in one quote style, and whitespace dropped wherever it cannot
 * matter (it stays, as one space, between two word characters such as `typeof x`, and between `+ +` / `- -`).
 */
export function codeKey(src) {
  const segs = lexStrings(src);
  if (!segs) return collapse(src);
  const squeeze = (part) => part.replace(/\s+/g, (run, at, whole) => {
    const before = whole[at - 1] ?? '';
    const after = whole[at + run.length] ?? '';
    return (WORD.test(before) && WORD.test(after)) || (before === after && (before === '+' || before === '-')) ? ' ' : '';
  });
  return segs.map(([kind, part]) => (kind === 'str' ? quoteSingle(part) : squeeze(part))).join('').trim();
}

/**
 * Fill-in answers: whitespace-insensitive, optional trailing semicolon, case per exercise. In code mode string
 * literals match in any quote style ('a', "a", `a`) and whitespace is ignored only where it cannot change meaning.
 */
export function blankMatches(given, accepted, caseSensitive, mode = 'code') {
  const norm = (s) => { const c = stripSemi(collapse(s)); return caseSensitive ? c : c.toLowerCase(); };
  const g = norm(given);
  if (g === '') return false;
  if (mode === 'text') {
    const tight = (s) => norm(s).replace(/\s+/g, '');
    return accepted.some((a) => norm(a) === g || tight(a) === tight(given));
  }
  const key = codeKey(g);
  return accepted.some((a) => norm(a) === g || codeKey(norm(a)) === key);
}

export const fillCaseSensitive = (ex) => ex.caseSensitive ?? ex.mode !== 'text';

/**
 * Comparison key for a traced value: quotes unified, whitespace outside strings dropped, quoted identifier keys
 * unquoted ({"a": 1} = { a: 1 }), trailing commas and Map/Set sizes ignored.
 */
export function traceValueKey(value) {
  const t = String(value ?? '').trim().replace(/\b(Map|Set)\(\d+\)\s*/g, '$1');
  const segs = lexStrings(t);
  if (!segs) return t.replace(/\s+/g, '');
  return segs.map(([kind, part]) => (kind === 'str' ? quoteSingle(part) : part.replace(/\s+/g, ''))).join('')
    .replace(/([{,])'([A-Za-z_$][\w$]*)':/g, '$1$2:')
    .replace(/,([\]}])/g, '$1');
}

const NUMERIC = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;

/** Does the learner's value equal the traced one? Accepts JSON or JS notation, any quotes, and a bare string. */
export function traceValueMatches(given, expected) {
  const g = String(given ?? '').trim();
  if (!g) return false;
  const e = String(expected).trim();
  if (NUMERIC.test(g) && NUMERIC.test(e)) return Number(g) === Number(e);
  if (traceValueKey(g) === traceValueKey(e)) return true;
  // A string value may be typed without quotes (hello for 'hello'), unless the bare text reads as another
  // value: 2 is not '2', and true is not 'true'.
  if (NUMERIC.test(g) || /^(?:true|false|null|undefined|NaN|-?Infinity)$/.test(g) || /^[[{]/.test(g)) return false;
  const segs = lexStrings(e);
  return !!segs && segs.length === 1 && segs[0][0] === 'str' && ![...QUOTES].some((q) => g.includes(q)) && g === segs[0][1].trim();
}

const SUFFIX = { k: 1e3, m: 1e6, mn: 1e6, mm: 1e6, b: 1e9, bn: 1e9, g: 1e9, t: 1e12, tn: 1e12 };

/** "1.2k", "3e5", "4 × 10^6", "2,500,000", "~40M" → number (NaN when it is not a number). k/m/b/t = thousand/million/billion/trillion. */
export function parseEstimate(raw) {
  if (typeof raw === 'number') return raw;
  const s = String(raw ?? '').trim().replace(/^[~≈≃]\s*/, '').replace(/[,_\s]/g, '');
  if (!s) return NaN;
  const pow = /^([-+]?(?:\d+\.?\d*|\.\d+))(?:[x×*]10\^([-+]?\d+)|e([-+]?\d+))?$/i.exec(s);
  if (pow) return Number(pow[1]) * 10 ** Number(pow[2] ?? pow[3] ?? 0);
  const bare = /^10\^([-+]?\d+)$/.exec(s);
  if (bare) return 10 ** Number(bare[1]);
  const m = /^([-+]?(?:\d+\.?\d*|\.\d+))([a-z]{1,2})$/i.exec(s);
  if (m && SUFFIX[m[2].toLowerCase()] !== undefined) return Number(m[1]) * SUFFIX[m[2].toLowerCase()];
  return NaN;
}

/** Readable number: 1234567 → "1,234,567", 0.000012 → "1.2e-5". */
export function formatNumber(n) {
  if (!Number.isFinite(n)) return String(n);
  const a = Math.abs(n);
  if (a !== 0 && (a < 1e-3 || a >= 1e15)) return n.toExponential(2).replace(/\.?0+e/, 'e');
  return n.toLocaleString('en-US', { maximumSignificantDigits: 4 });
}

/** The accepted range of an estimate as [low, high]. */
export function estimateRange(ex) {
  const t = ex.tolerance ?? {};
  if (t.abs !== undefined) return [ex.answer - t.abs, ex.answer + t.abs];
  if (t.rel !== undefined) { const d = Math.abs(ex.answer) * t.rel; return [ex.answer - d, ex.answer + d]; }
  const f = t.factor ?? DEFAULT_ESTIMATE_FACTOR;
  return [ex.answer / f, ex.answer * f];
}

/** How the tolerance is described to the learner, e.g. "within 3× of the reference". */
export function estimateToleranceLabel(ex) {
  const t = ex.tolerance ?? {};
  if (t.abs !== undefined) return `within ±${formatNumber(t.abs)} of the reference`;
  if (t.rel !== undefined) return `within ${Math.round(t.rel * 100)}% of the reference`;
  return `within ${t.factor ?? DEFAULT_ESTIMATE_FACTOR}× of the reference`;
}

const estimateValue = (answer) => (answer && typeof answer === 'object' && !Array.isArray(answer) ? answer.value : answer);
const ordinal = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
/** "just before line 4 runs (the 2nd time)" / "when the program has finished". */
export const checkpointWhere = (cp) => (cp.line === null ? 'when the program has finished' : `just before line ${cp.line} runs${cp.visit > 1 ? ` (the ${ordinal(cp.visit)} time)` : ''}`);
const reviewRef = (ex) => [...ex.issues].sort((a, b) => a.from - b.from);
const branchCorrect = (step) => step.options.find((o) => o.correct);

/** Public option order of a debugging-session step (ids are submitted, so no mapping back is needed). */
export const branchKey = (exerciseId, step) => `${exerciseId}#branch${step}`;

/** The answer that the reference solution would submit (validate uses this to prove every exercise is solvable). */
export function referenceAnswer(ex) {
  switch (ex.type) {
    case 'parsons': return [...ex.lines];
    case 'fill': return ex.blanks.map((accepted) => accepted[0]);
    case 'spot': return [...ex.bugLines];
    case 'match': return ex.pairs.map((p) => p.right);
    case 'flashcard': return 'good';
    case 'steps': return ex.steps.map((s) => (s.options ? s.answerIndex : null));
    case 'trace': return ex.checkpoints.map((cp) => cp.vars.map((v) => v.value));
    case 'estimate': return { value: String(ex.answer), assumptions: '' };
    case 'review': return reviewRef(ex).map((issue) => ({ line: issue.from, category: issue.category }));
    case 'branch': return ex.steps.map((s) => branchCorrect(s).id);
    case 'diagram': return diagramReference(ex);
    default: throw new Error(`not an interactive type: ${ex.type}`);
  }
}

/** Human-readable reference solution shown on reveal and after solving. */
export function solutionText(ex) {
  switch (ex.type) {
    case 'parsons': return ex.lines.join('\n');
    case 'fill': { let i = 0; return ex.template.split(BLANK).reduce((acc, part, idx) => idx === 0 ? part : acc + ex.blanks[i++][0] + part, ''); }
    case 'spot': { const lines = ex.code.split('\n'); return ex.bugLines.map((n) => `Line ${n}: ${lines[n - 1].trim()}`).join('\n'); }
    case 'match': return ex.pairs.map((p) => `${p.left}  →  ${p.right}`).join('\n');
    case 'flashcard': return ex.back;
    case 'steps': return ex.steps.map((s, i) => s.options ? `Step ${i + 1}: ${s.options[s.answerIndex]}` : null).filter(Boolean).join('\n');
    case 'trace': return ex.checkpoints.map((cp, i) => `Checkpoint ${i + 1}, ${checkpointWhere(cp)}:${cp.vars.map((v) => `${v.name} = ${v.value}`).join(', ')}`).join('\n');
    case 'estimate': { const [lo, hi] = estimateRange(ex); return `About ${formatNumber(ex.answer)} ${ex.unit} (accepted: ${formatNumber(lo)} to ${formatNumber(hi)})`; }
    case 'review': {
      const lines = ex.code.split('\n');
      return reviewRef(ex).map((issue) => `Line ${issue.from === issue.to ? issue.from : `${issue.from}-${issue.to}`} [${REVIEW_LABELS[issue.category]}]: ${lines[issue.from - 1].trim()}\n  ${stripInlineMarkdown(issue.note)}`).join('\n');
    }
    case 'branch': return ex.steps.map((s, i) => `Step ${i + 1}: ${stripInlineMarkdown(branchCorrect(s).text)}`).join('\n');
    case 'diagram': return diagramSolutionText(ex);
    default: throw new Error(`not an interactive type: ${ex.type}`);
  }
}

/** Parsons answer with the lines of each `groups` entry put back in authored order when they are a permutation of it. */
function parsonsCanonical(ex, answer) {
  if (!ex.groups?.length || answer.length !== ex.lines.length) return answer;
  const out = [...answer];
  for (const group of ex.groups) {
    const at = group.map((n) => n - 1);
    const want = at.map((p) => ex.lines[p]).sort();
    const got = at.map((p) => answer[p]).sort();
    if (want.every((line, i) => line === got[i])) for (const p of at) out[p] = ex.lines[p];
  }
  return out;
}

/** Grade an interactive answer. Feedback says what is wrong without printing the answer key. */
export function gradeInteractive(ex, answer) {
  const bad = (message) => ({ pass: false, results: [{ name: 'Answer format', pass: false, message }] });
  switch (ex.type) {
    case 'parsons': {
      if (!Array.isArray(answer) || answer.some((x) => typeof x !== 'string')) return bad('Arrange the lines into a program.');
      const usedDistractor = (ex.distractors ?? []).some((d) => answer.includes(d) && !ex.lines.includes(d));
      const placedAnswer = parsonsCanonical(ex, answer);
      const placed = placedAnswer.filter((line, i) => line === ex.lines[i]).length;
      const firstWrong = placedAnswer.findIndex((line, i) => line !== ex.lines[i]);
      const pass = answer.length === ex.lines.length && placed === ex.lines.length;
      return { pass, results: [
        { name: 'Every line in the right position', pass, message: pass ? undefined
          : `${placed} of ${ex.lines.length} lines are in the right position.${firstWrong >= 0 && firstWrong < answer.length ? ` The first problem is at line ${firstWrong + 1}.` : answer.length < ex.lines.length ? ' Some required lines are still unused.' : ''}` },
        ...(ex.distractors?.length ? [{ name: 'No distractor lines used', pass: !usedDistractor, message: usedDistractor ? 'At least one line you used does not belong in the solution.' : undefined }] : []),
      ] };
    }
    case 'fill': {
      if (!Array.isArray(answer) || answer.length !== ex.blanks.length || answer.some((x) => typeof x !== 'string')) return bad(`Fill all ${ex.blanks.length} blanks.`);
      const cs = fillCaseSensitive(ex);
      const results = ex.blanks.map((accepted, i) => {
        const ok = blankMatches(answer[i], accepted, cs, ex.mode);
        return { name: `Blank ${i + 1}`, pass: ok, actual: answer[i], message: ok ? undefined : answer[i].trim() ? 'Not quite. Re-read the surrounding code.' : 'This blank is empty.' };
      });
      return { pass: results.every((r) => r.pass), results };
    }
    case 'spot': {
      if (!Array.isArray(answer) || answer.some((x) => !Number.isInteger(x))) return bad('Select the line or lines that contain the bug.');
      const picked = new Set(answer);
      const want = new Set(ex.bugLines);
      const missed = [...want].filter((n) => !picked.has(n)).length;
      const extra = [...picked].filter((n) => !want.has(n)).length;
      const pass = missed === 0 && extra === 0;
      return { pass, results: [{ name: want.size === 1 ? 'Found the buggy line' : `Found all ${want.size} buggy lines`, pass,
        message: pass ? undefined : [missed && `${missed} buggy line${missed === 1 ? '' : 's'} not selected`, extra && `${extra} selected line${extra === 1 ? ' is' : 's are'} correct as written`].filter(Boolean).join('; ') + '.' }] };
    }
    case 'match': {
      if (!Array.isArray(answer) || answer.length !== ex.pairs.length || answer.some((x) => typeof x !== 'string')) return bad('Match every item.');
      const results = ex.pairs.map((p, i) => ({ name: stripInlineMarkdown(p.left), pass: answer[i] === p.right, actual: answer[i] || '(none)', message: answer[i] === p.right ? undefined : 'Not a match.' }));
      return { pass: results.every((r) => r.pass), results };
    }
    case 'flashcard': {
      if (!FLASHCARD_RATINGS.includes(answer)) return bad('Rate how well you recalled the answer.');
      const pass = answer !== 'again';
      return { pass, selfAssessed: true, results: [{ name: 'Recall', pass, message: pass ? undefined : 'Marked for another look. It will come back in your reviews.' }] };
    }
    case 'steps': {
      if (!Array.isArray(answer) || answer.length !== ex.steps.length) return bad('Answer every checkpoint.');
      const results = ex.steps.flatMap((s, i) => s.options ? [{ name: `Checkpoint ${i + 1}: ${stripInlineMarkdown(s.question)}`, pass: answer[i] === s.answerIndex,
        actual: Number.isInteger(answer[i]) && s.options[answer[i]] !== undefined ? stripCodeTicks(s.options[answer[i]]) : '(no answer)', message: answer[i] === s.answerIndex ? undefined : 'Re-read this step and predict again.' }] : []);
      return { pass: results.every((r) => r.pass), results };
    }
    case 'trace': {
      if (!Array.isArray(answer) || answer.length !== ex.checkpoints.length || answer.some((row, i) => !Array.isArray(row) || row.length !== ex.checkpoints[i].vars.length || row.some((v) => typeof v !== 'string')))
        return bad('Give a value for every variable at every checkpoint.');
      const results = ex.checkpoints.flatMap((cp, i) => cp.vars.map((v, j) => {
        const ok = traceValueMatches(answer[i][j], v.value);
        return { name: `Checkpoint ${i + 1} · ${v.name}`, pass: ok, actual: answer[i][j].trim() || '(empty)',
          message: ok ? undefined : answer[i][j].trim() ? `Not the value ${checkpointWhere(cp)}. Step through the code by hand up to this point.` : 'This value is empty.' };
      }));
      return { pass: results.every((r) => r.pass), results };
    }
    case 'estimate': {
      const value = parseEstimate(estimateValue(answer));
      if (!Number.isFinite(value)) return bad('Enter a number, such as 1200, 1.2k, 3e5 or 4M.');
      const [lo, hi] = estimateRange(ex);
      const pass = value >= lo && value <= hi;
      return { pass, results: [{ name: `Estimate ${estimateToleranceLabel(ex)}`, pass, actual: `${formatNumber(value)} ${ex.unit}`,
        message: pass ? undefined : `${value > hi ? 'Too high' : 'Too low'}: outside ${estimateToleranceLabel(ex)}. Re-check each assumption and the unit conversions.` }] };
    }
    case 'review': {
      if (!Array.isArray(answer) || answer.some((f) => !f || !Number.isInteger(f.line) || !REVIEW_CATEGORIES.includes(f.category))) return bad('Flag lines and give each flag a category.');
      const flags = [...new Map(answer.map((f) => [f.line, f.category]))].map(([line, category]) => ({ line, category }));
      const issues = reviewRef(ex);
      const inside = (issue, line) => line >= issue.from && line <= issue.to;
      const results = issues.map((issue, k) => {
        const near = flags.filter((f) => inside(issue, f.line));
        const ok = near.some((f) => f.category === issue.category);
        return { name: `Planted issue ${k + 1} of ${issues.length}`, pass: ok, message: ok ? undefined
          : near.length ? `You flagged it as ${near.map((f) => REVIEW_LABELS[f.category].toLowerCase()).join(' and ')}; it is a different kind of problem.`
          : `Missed: a ${REVIEW_LABELS[issue.category].toLowerCase()} issue.` };
      });
      const falseFlags = flags.filter((f) => !issues.some((issue) => inside(issue, f.line))).length;
      const max = ex.maxFalse ?? 1;
      results.push({ name: `At most ${max} false flag${max === 1 ? '' : 's'}`, pass: falseFlags <= max, actual: `${falseFlags}`,
        message: falseFlags <= max ? undefined : `${falseFlags} flagged lines have no planted issue. Flag only what you would block the merge for.` });
      return { pass: results.every((r) => r.pass), results };
    }
    case 'branch': {
      if (!Array.isArray(answer) || answer.some((x) => typeof x !== 'string')) return bad('Choose an action at each step.');
      let at = 0;
      const detours = [];
      for (const id of answer) {
        if (at >= ex.steps.length) return bad('The session already reached the fix.');
        const option = ex.steps[at].options.find((o) => o.id === id);
        if (!option) return bad(`Step ${at + 1} has no action "${id}".`);
        if (option.correct) at++;
        else detours.push(at + 1);
      }
      const reached = at === ex.steps.length;
      const max = ex.maxDetours ?? 1;
      const where = [...new Set(detours)];
      return { pass: reached && detours.length <= max, results: [
        { name: 'Reached the fix', pass: reached, message: reached ? undefined : `Stopped at step ${at + 1} of ${ex.steps.length}.` },
        { name: `At most ${max} detour${max === 1 ? '' : 's'}`, pass: detours.length <= max, actual: `${detours.length}`,
          message: detours.length <= max ? undefined : `Detours at step${where.length === 1 ? '' : 's'} ${where.join(', ')}. Pick the move that gets the most evidence for the least effort.` },
      ] };
    }
    case 'diagram': return gradeDiagram(ex, answer);
    default: return bad(`Unsupported exercise type ${ex.type}.`);
  }
}

/** Schema problems for one interactive exercise (empty array when valid). */
export function interactiveErrors(ex) {
  const errs = [];
  const strArr = (v, min) => Array.isArray(v) && v.length >= min && v.every((x) => typeof x === 'string' && x.length > 0);
  const text = (v) => typeof v === 'string' && v.trim().length > 0;
  switch (ex.type) {
    case 'parsons':
      if (!strArr(ex.lines, 3)) errs.push('parsons needs 3+ nonempty lines');
      if (ex.distractors !== undefined && !strArr(ex.distractors, 1)) errs.push('parsons distractors must be nonempty strings');
      if ((ex.distractors ?? []).some((d) => ex.lines?.includes(d))) errs.push('a parsons distractor duplicates a solution line');
      if (ex.groups !== undefined) {
        const n = ex.lines?.length ?? 0;
        const all = (Array.isArray(ex.groups) ? ex.groups : []).flat();
        if (!Array.isArray(ex.groups) || !ex.groups.length || ex.groups.some((g) => !Array.isArray(g) || g.length < 2 || g.some((x) => !Number.isInteger(x) || x < 1 || x > n)) || new Set(all).size !== all.length)
          errs.push('parsons groups must be disjoint lists of 2+ solution line numbers (1-based)');
      }
      break;
    case 'fill': {
      if (typeof ex.template !== 'string') { errs.push('fill needs a template'); break; }
      const count = ex.template.split(BLANK).length - 1;
      if (count < 1) errs.push(`fill template needs at least one ${BLANK} blank`);
      if (!Array.isArray(ex.blanks) || ex.blanks.length !== count || ex.blanks.some((b) => !strArr(b, 1))) errs.push(`fill needs one nonempty accepted-answer list per blank (${count} blanks)`);
      if (!['code', 'text'].includes(ex.mode)) errs.push('fill mode must be code or text');
      break;
    }
    case 'spot': {
      const lines = typeof ex.code === 'string' ? ex.code.split('\n') : [];
      if (lines.length < 3) errs.push('spot needs 3+ lines of code');
      if (!Array.isArray(ex.bugLines) || !ex.bugLines.length || ex.bugLines.some((n) => !Number.isInteger(n) || n < 1 || n > lines.length || !lines[n - 1].trim()))
        errs.push('spot bugLines must be 1-based numbers of nonblank lines');
      break;
    }
    case 'match':
      if (!Array.isArray(ex.pairs) || ex.pairs.length < 3 || ex.pairs.some((p) => !p || typeof p.left !== 'string' || !p.left || typeof p.right !== 'string' || !p.right)) errs.push('match needs 3+ {left, right} pairs');
      else if (new Set(ex.pairs.map((p) => p.right)).size !== ex.pairs.length || new Set(ex.pairs.map((p) => p.left)).size !== ex.pairs.length) errs.push('match sides must be unique');
      break;
    case 'flashcard':
      if (typeof ex.back !== 'string' || !ex.back.trim()) errs.push('flashcard needs a back');
      break;
    case 'steps':
      if (!Array.isArray(ex.steps) || ex.steps.length < 2) { errs.push('steps needs 2+ steps'); break; }
      if (!ex.steps.some((s) => s.options)) errs.push('steps needs at least one checkpoint');
      for (const [i, s] of ex.steps.entries()) {
        if (typeof s.text !== 'string' || !s.text.trim()) errs.push(`step ${i + 1} needs text`);
        if (s.options !== undefined && (!strArr(s.options, 2) || typeof s.question !== 'string' || !s.question || !Number.isInteger(s.answerIndex) || s.answerIndex < 0 || s.answerIndex >= s.options.length || new Set(s.options).size !== s.options.length))
          errs.push(`step ${i + 1} checkpoint needs a question, 2+ unique options, and a valid answerIndex`);
      }
      break;
    case 'trace': {
      const lines = typeof ex.code === 'string' ? ex.code.split('\n') : [];
      if (lines.length < 2) errs.push('trace needs 2+ lines of code');
      if (!['js', 'ts', 'jsx', 'tsx'].includes(ex.lang)) errs.push('trace lang must be js, ts, jsx or tsx');
      if (!Array.isArray(ex.checkpoints) || ex.checkpoints.length < 2 || ex.checkpoints.length > 4) { errs.push('trace needs 2-4 checkpoints'); break; }
      for (const [i, cp] of ex.checkpoints.entries()) {
        if (!cp || !(cp.line === null || (Number.isInteger(cp.line) && cp.line >= 1 && cp.line <= lines.length)) || !Number.isInteger(cp.visit) || cp.visit < 1)
          errs.push(`trace checkpoint ${i + 1} needs a line in range (or null for the end) and a visit of 1+`);
        if (!Array.isArray(cp?.vars) || !cp.vars.length || cp.vars.some((v) => !v || !text(v.name) || !text(v.value)) || new Set(cp.vars.map((v) => v?.name)).size !== cp.vars.length)
          errs.push(`trace checkpoint ${i + 1} needs unique variable names with nonempty values`);
      }
      break;
    }
    case 'estimate': {
      if (!text(ex.unit)) errs.push('estimate needs a unit (e.g. "requests/s")');
      if (typeof ex.answer !== 'number' || !Number.isFinite(ex.answer)) errs.push('estimate answer must be a finite number');
      const t = ex.tolerance ?? {};
      const set = ['factor', 'abs', 'rel'].filter((k) => t[k] !== undefined);
      if (set.length > 1) errs.push('estimate tolerance takes one of factor, abs or rel');
      if (t.factor !== undefined && !(t.factor > 1)) errs.push('estimate tolerance factor must be greater than 1');
      if (t.abs !== undefined && !(t.abs >= 0)) errs.push('estimate tolerance abs must be 0 or more');
      if (t.rel !== undefined && !(t.rel > 0 && t.rel < 1)) errs.push('estimate tolerance rel must be between 0 and 1');
      if ((!set.length || t.factor !== undefined) && !(ex.answer > 0)) errs.push('a factor tolerance needs a positive answer (use abs or rel otherwise)');
      if (!text(ex.chain)) errs.push('estimate needs the reference chain of reasoning');
      if (!text(ex.decides)) errs.push('estimate needs "decides": what the number decides');
      break;
    }
    case 'review': {
      const lines = typeof ex.code === 'string' ? ex.code.split('\n') : [];
      if (lines.length < 3) errs.push('review needs 3+ lines of code');
      if (!Array.isArray(ex.issues) || ex.issues.length < 2 || ex.issues.length > 5) { errs.push('review needs 2-5 planted issues'); break; }
      for (const [i, issue] of ex.issues.entries()) {
        if (!issue || !Number.isInteger(issue.from) || !Number.isInteger(issue.to) || issue.from < 1 || issue.to < issue.from || issue.to > lines.length || !lines[issue.from - 1]?.trim())
          errs.push(`review issue ${i + 1} needs a line range inside the code that starts on a nonblank line`);
        if (!REVIEW_CATEGORIES.includes(issue?.category)) errs.push(`review issue ${i + 1} category must be one of ${REVIEW_CATEGORIES.join(', ')}`);
        if (!text(issue?.note)) errs.push(`review issue ${i + 1} needs a note (shown after solving)`);
      }
      const sorted = ex.issues.filter((x) => x && Number.isInteger(x.from)).sort((a, b) => a.from - b.from);
      if (sorted.some((issue, k) => k > 0 && issue.from <= sorted[k - 1].to)) errs.push('review issues must not overlap');
      if (ex.maxFalse !== undefined && !(Number.isInteger(ex.maxFalse) && ex.maxFalse >= 0)) errs.push('review maxFalse must be an integer 0 or more');
      break;
    }
    case 'branch': {
      if (!Array.isArray(ex.steps) || ex.steps.length < 2 || ex.steps.length > 6) { errs.push('branch needs 2-6 steps'); break; }
      for (const [i, s] of ex.steps.entries()) {
        if (!text(s?.text)) errs.push(`branch step ${i + 1} needs text (the observations)`);
        const opts = s?.options;
        if (!Array.isArray(opts) || opts.length < 3 || opts.length > 4) { errs.push(`branch step ${i + 1} needs 3-4 options`); continue; }
        if (opts.filter((o) => o?.correct === true).length !== 1) errs.push(`branch step ${i + 1} needs exactly one correct option`);
        if (opts.some((o) => !o || !text(o.id) || !text(o.text) || (!o.correct && !text(o.result))) || new Set(opts.map((o) => o?.id)).size !== opts.length || new Set(opts.map((o) => o?.text)).size !== opts.length)
          errs.push(`branch step ${i + 1} options need unique ids and texts, and every wrong option needs a result (its consequence)`);
      }
      if (ex.maxDetours !== undefined && !(Number.isInteger(ex.maxDetours) && ex.maxDetours >= 0)) errs.push('branch maxDetours must be an integer 0 or more');
      if (!text(ex.resolution)) errs.push('branch needs a resolution (shown when the path reaches the fix)');
      break;
    }
    case 'diagram':
      errs.push(...diagramErrors(ex));
      break;
    default:
      errs.push(`not an interactive type: ${ex.type}`);
  }
  if (!errs.length) {
    if (!gradeInteractive(ex, referenceAnswer(ex)).pass) errs.push('reference answer does not pass its own grader');
    // The learner must actually reorder something: the shuffled solution lines may not already be a correct order.
    if (ex.type === 'parsons' && gradeInteractive({ ...ex, distractors: undefined }, publicPieces(ex).filter((p) => ex.lines.includes(p))).pass)
      errs.push('parsons shuffle reproduces the solution; add or reorder lines');
    if (ex.type === 'match' && publicRight(ex).every((right, i) => right === ex.pairs[i].right))
      errs.push('match shuffle reproduces the answer order');
  }
  return errs;
}

/**
 * Display order for multiple-choice options. Authors tend to put the right answer first, so
 * quiz options and worked-example checkpoints are served in a deterministic shuffled order.
 * Public position p shows original option order[p]; submissions use public positions.
 */
export function optionOrder(key, count) {
  return shuffleFor(key, Array.from({ length: count }, (_, i) => i), true);
}
export const checkpointKey = (exerciseId, step) => `${exerciseId}#${step}`;

/** Map a steps answer from public option positions back to authored indices. */
export function stepsToAuthored(ex, answer) {
  if (!Array.isArray(answer)) return answer;
  return ex.steps.map((s, i) => {
    const v = answer[i];
    if (!s.options || !Number.isInteger(v)) return v ?? null;
    const order = optionOrder(checkpointKey(ex.id, i), s.options.length);
    return v >= 0 && v < order.length ? order[v] : -1;
  });
}

/** Shuffled Parsons pieces (solution lines plus distractors) as the client sees them. */
export function publicPieces(ex) {
  return shuffleFor(ex.id, [...ex.lines, ...(ex.distractors ?? [])]);
}

/** Shuffled right-hand column for matching. */
export function publicRight(ex) {
  return shuffleFor(ex.id, ex.pairs.map((p) => p.right));
}

/** Client view of the trace, estimate, review and branch formats (answer keys stripped); null for other types. */
export function publicInteractive(ex) {
  switch (ex.type) {
    case 'trace': {
      const { checkpoints, explanation: _e, ...rest } = ex;
      return { ...rest, checkpoints: checkpoints.map((cp) => ({ line: cp.line, visit: cp.visit, vars: cp.vars.map((v) => v.name) })) };
    }
    case 'estimate': {
      const { answer: _a, tolerance: _t, chain: _c, decides: _d, explanation: _e, ...rest } = ex;
      return { ...rest, toleranceLabel: estimateToleranceLabel(ex) };
    }
    case 'review': {
      const { issues, explanation: _e, ...rest } = ex;
      return { ...rest, issueCount: issues.length, maxFalse: ex.maxFalse ?? 1, categories: REVIEW_CATEGORIES.map((id) => ({ id, label: REVIEW_LABELS[id] })) };
    }
    case 'branch': {
      // The client gets each option's consequence and whether it moves on, so a choice gets feedback without a
      // round trip. Grading replays the submitted path on the server.
      const { steps, explanation: _e, ...rest } = ex;
      return { ...rest, maxDetours: ex.maxDetours ?? 1, branchSteps: steps.map((s, i) => ({ text: s.text, ...(s.question ? { question: s.question } : {}),
        options: shuffleFor(branchKey(ex.id, i), s.options, true).map((o) => ({ id: o.id, text: o.text, ...(o.result ? { result: o.result } : {}), ...(o.correct ? { advances: true } : {}) })) })) };
    }
    default: return null;
  }
}
