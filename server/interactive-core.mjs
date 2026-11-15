// Grading for the non-code teaching formats: Parsons problems, fill-in-the-blank,
// spot-the-bug, matching, flashcards (self-rated or typed recall), stepped worked examples,
// Fermi estimates, design diagrams, scripted interviews, rubric calibration and diff review.
// Plain JS so the server, tools/validate.mjs, and tests share one implementation.

export const INTERACTIVE_TYPES = ['parsons', 'fill', 'spot', 'match', 'flashcard', 'steps', 'estimate', 'diagram', 'interview', 'calibrate', 'review'];
export const BLANK = '___';
export const FLASHCARD_RATINGS = ['again', 'good', 'easy'];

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
const stripSemi = (s) => s.replace(/\s*;$/, '');

/**
 * Undo what phone keyboards and rich-text paste do to typed code: curly quotes, the one-character
 * ellipsis (typed as the spread `...`), a long dash (typed as `--`), and invisible characters.
 * None of these characters is ever valid in a code answer, so mapping them back cannot turn a
 * wrong answer into a right one. Deliberately NOT normalized, because both change meaning somewhere:
 * quote style (`'A%'` is a string in SQL, `"A%"` is a column name; some blanks sit inside a
 * string literal) and `==` versus `===`. Authors list those alternates per blank when they are equivalent.
 */
export function normalizeTyped(value) {
  return String(value ?? '')
    .replace(/[​-‍⁠﻿]/g, '')
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/…/g, '...')
    .replace(/—/g, '--');
}

/** Fill-in answers: whitespace-insensitive, typed-character-insensitive (see normalizeTyped), optional trailing semicolon, case per exercise. */
export function blankMatches(given, accepted, caseSensitive) {
  const norm = (s) => { const c = stripSemi(collapse(normalizeTyped(s))); return caseSensitive ? c : c.toLowerCase(); };
  // Whitespace between tokens is optional, but whitespace inside a quoted string is part of the
  // answer: `""` must not pass for `" "`, nor `','` for `', '` unless the author lists it.
  const tight = (s) => norm(s).replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1|\s+/g, (m, quote) => (quote ? m : ''));
  const g = norm(given);
  return g !== '' && accepted.some((a) => norm(a) === g || tight(a) === tight(given));
}

export const fillCaseSensitive = (ex) => ex.caseSensitive ?? ex.mode !== 'text';

/** The answer that the reference solution would submit (validate uses this to prove every exercise is solvable). */
export function referenceAnswer(ex) {
  switch (ex.type) {
    case 'parsons': return [...ex.lines];
    case 'fill': return ex.blanks.map((accepted) => accepted[0]);
    case 'spot': return [...ex.bugLines];
    case 'match': return ex.pairs.map((p) => p.right);
    case 'flashcard': return ex.accept?.length ? { typed: ex.accept[0] } : 'good';
    case 'steps': return ex.steps.map((s) => (s.options ? s.answerIndex : null));
    case 'estimate': return { assumptions: '', value: ex.answer.value, unit: ex.answer.unit };
    case 'diagram': return { nodes: ex.reference.nodes.map((n) => ({ ...n })), edges: ex.reference.edges.map((e) => ({ ...e })) };
    case 'interview': return interviewReference(ex)?.answer ?? { asked: [], choices: [] };
    case 'calibrate': return ex.samples.map((s) => ex.dimensions.map((d) => s.scores[d.id]));
    case 'review': return ex.issues.filter((i) => i.category !== NIT).map(({ line, category }) => ({ line, category }));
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
    case 'estimate': return `${formatNumber(ex.answer.value)} ${ex.answer.unit}\n\n${ex.solution}`;
    case 'diagram': return diagramText(ex, ex.reference);
    case 'interview': { const ref = interviewReference(ex); return ref ? interviewTranscript(ex, ref.walk) : ''; }
    case 'calibrate': return ex.samples.map((s) => `${stripInlineMarkdown(s.title)}: ${ex.dimensions.map((d) => `${d.label} ${s.scores[d.id]}`).join(', ')}${s.rationale ? `\n  ${s.rationale}` : ''}`).join('\n');
    case 'review': {
      const lines = parseDiff(ex.diff);
      const label = new Map(reviewCategories(ex).map((c) => [c.id, c.label]));
      return [...ex.issues].sort((a, b) => a.line - b.line).map((issue) => {
        const l = lines[issue.line - 1];
        const at = l.newNo !== undefined ? `new line ${l.newNo}` : `old line ${l.oldNo}`;
        return `Line ${issue.line} (${at}): ${l.text.trim()}\n  ${label.get(issue.category)}${issue.note ? `: ${issue.note}` : ''}`;
      }).join('\n');
    }
    default: throw new Error(`not an interactive type: ${ex.type}`);
  }
}

/** Grade an interactive answer. Feedback says what is wrong without printing the answer key. */
export function gradeInteractive(ex, answer) {
  const bad = (message) => ({ pass: false, results: [{ name: 'Answer format', pass: false, message }] });
  switch (ex.type) {
    case 'parsons': {
      if (!Array.isArray(answer) || answer.some((x) => typeof x !== 'string')) return bad('Arrange the lines into a program.');
      const placed = answer.filter((line, i) => line === ex.lines[i]).length;
      const usedDistractor = (ex.distractors ?? []).some((d) => answer.includes(d) && !ex.lines.includes(d));
      const pass = answer.length === ex.lines.length && placed === ex.lines.length;
      // No "first problem is at line N": naming the line turned Parsons into a line-by-line search.
      return { pass, results: [
        { name: 'Every line in the right position', pass, message: pass ? undefined
          : `${placed} of ${ex.lines.length} lines are in the right position.${answer.length < ex.lines.length ? ' Some required lines are still unused.' : ''}` },
        ...(ex.distractors?.length ? [{ name: 'No distractor lines used', pass: !usedDistractor, message: usedDistractor ? 'At least one line you used does not belong in the solution.' : undefined }] : []),
      ] };
    }
    case 'fill': {
      if (!Array.isArray(answer) || answer.length !== ex.blanks.length || answer.some((x) => typeof x !== 'string')) return bad(`Fill all ${ex.blanks.length} blanks.`);
      const cs = fillCaseSensitive(ex);
      const results = ex.blanks.map((accepted, i) => {
        const ok = blankMatches(answer[i], accepted, cs);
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
      // Each right-hand value belongs to exactly one item; repeating one value on every row would
      // otherwise reveal, row by row, which item it belongs to.
      const chosen = answer.filter(Boolean);
      if (new Set(chosen).size !== chosen.length) return bad('Use each answer only once.');
      const results = ex.pairs.map((p, i) => ({ name: stripInlineMarkdown(p.left), pass: answer[i] === p.right, actual: answer[i] || '(none)', message: answer[i] === p.right ? undefined : 'Not a match.' }));
      return { pass: results.every((r) => r.pass), results };
    }
    case 'flashcard': {
      // Typed recall: graded like a prose blank, so a pass is verified rather than self-rated.
      if (ex.accept?.length && isObj(answer) && 'typed' in answer) {
        if (typeof answer.typed !== 'string' || !answer.typed.trim()) return bad('Type your answer before you check it.');
        const ok = blankMatches(answer.typed, ex.accept, ex.caseSensitive ?? false);
        return { pass: ok, results: [{ name: 'Typed recall', pass: ok, actual: answer.typed,
          message: ok ? undefined : 'Not the expected answer. Compare yours with the back of the card; it will come back in your reviews.' }] };
      }
      if (!FLASHCARD_RATINGS.includes(answer)) return bad(ex.accept?.length ? 'Type your answer before you check it.' : 'Rate how well you recalled the answer.');
      const pass = answer !== 'again';
      return { pass, selfAssessed: true, results: [{ name: 'Recall', pass, message: pass ? undefined : 'Marked for another look. It will come back in your reviews.' }] };
    }
    case 'steps': {
      if (!Array.isArray(answer) || answer.length !== ex.steps.length) return bad('Answer every checkpoint.');
      const results = ex.steps.flatMap((s, i) => s.options ? [{ name: `Checkpoint ${i + 1}: ${stripInlineMarkdown(s.question)}`, pass: answer[i] === s.answerIndex,
        actual: Number.isInteger(answer[i]) && s.options[answer[i]] !== undefined ? stripCodeTicks(s.options[answer[i]]) : '(no answer)', message: answer[i] === s.answerIndex ? undefined : 'Re-read this step and predict again.' }] : []);
      return { pass: results.every((r) => r.pass), results };
    }
    case 'estimate': return gradeEstimate(ex, answer, bad);
    case 'diagram': return gradeDiagram(ex, answer, bad);
    case 'interview': return gradeInterview(ex, answer, bad);
    case 'calibrate': return gradeCalibrate(ex, answer, bad);
    case 'review': return gradeReview(ex, answer, bad);
    default: return bad(`Unsupported exercise type ${ex.type}.`);
  }
}

/** Schema problems for one interactive exercise (empty array when valid). */
export function interactiveErrors(ex) {
  const errs = [];
  const strArr = (v, min) => Array.isArray(v) && v.length >= min && v.every((x) => typeof x === 'string' && x.length > 0);
  switch (ex.type) {
    case 'parsons':
      if (!strArr(ex.lines, 3)) errs.push('parsons needs 3+ nonempty lines');
      if (ex.distractors !== undefined && !strArr(ex.distractors, 1)) errs.push('parsons distractors must be nonempty strings');
      if ((ex.distractors ?? []).some((d) => ex.lines?.includes(d))) errs.push('a parsons distractor duplicates a solution line');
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
      if (ex.accept !== undefined && (!strArr(ex.accept, 1) || ex.accept.some((a) => !a.trim()))) errs.push('flashcard accept must be a list of nonempty accepted answers');
      if (ex.caseSensitive !== undefined && typeof ex.caseSensitive !== 'boolean') errs.push('flashcard caseSensitive must be true or false');
      break;
    case 'estimate': errs.push(...estimateErrors(ex)); break;
    case 'diagram': errs.push(...diagramErrors(ex)); break;
    case 'interview': errs.push(...interviewErrors(ex)); break;
    case 'calibrate': errs.push(...calibrateErrors(ex)); break;
    case 'review': errs.push(...reviewErrors(ex)); break;
    case 'steps':
      if (!Array.isArray(ex.steps) || ex.steps.length < 2) { errs.push('steps needs 2+ steps'); break; }
      if (!ex.steps.some((s) => s.options)) errs.push('steps needs at least one checkpoint');
      for (const [i, s] of ex.steps.entries()) {
        if (typeof s.text !== 'string' || !s.text.trim()) errs.push(`step ${i + 1} needs text`);
        if (s.options !== undefined && (!strArr(s.options, 2) || typeof s.question !== 'string' || !s.question || !Number.isInteger(s.answerIndex) || s.answerIndex < 0 || s.answerIndex >= s.options.length || new Set(s.options).size !== s.options.length))
          errs.push(`step ${i + 1} checkpoint needs a question, 2+ unique options, and a valid answerIndex`);
      }
      break;
    default:
      errs.push(`not an interactive type: ${ex.type}`);
  }
  if (!errs.length) {
    if (!gradeInteractive(ex, referenceAnswer(ex)).pass) errs.push('reference answer does not pass its own grader');
    // The learner must actually reorder something: the shuffled solution lines may not already be in order.
    if (ex.type === 'parsons' && publicPieces(ex).filter((p) => ex.lines.includes(p)).every((line, i) => line === ex.lines[i]))
      errs.push('parsons shuffle reproduces the solution; add or reorder lines');
    if (ex.type === 'match' && publicRight(ex).every((right, i) => right === ex.pairs[i].right))
      errs.push('match shuffle reproduces the answer order');
    // A design task must need designing: the pre-placed starter graph may not already pass.
    if (ex.type === 'diagram' && gradeDiagram(ex, ex.starterGraph ?? { nodes: [], edges: [] }, () => ({ pass: false })).pass)
      errs.push('diagram starter graph already passes every assertion');
    if (ex.type === 'interview' && interviewReference(ex)?.everyWalkPasses)
      errs.push('every interview walk passes; some questions or responses must cost points');
    const cheap = cheapPasses(ex);
    if (cheap.length) errs.push(`${ex.type} passes without knowing the answer (${cheap.length > 3 ? `${cheap.slice(0, 3).join('; ')}; and ${cheap.length - 3} more` : cheap.join('; ')})`);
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

// ---- Shared helpers for the newer formats ----

const EPS = 1e-9;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const nonEmpty = (v) => typeof v === 'string' && v.trim().length > 0;
const SLUG = /^[a-z][a-z0-9-]*$/;
const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** 1234567 → "1,235,000"; very large or small values in exponent form. */
export function formatNumber(n) {
  if (!isNum(n)) return String(n);
  const a = Math.abs(n);
  if (a !== 0 && (a >= 1e15 || a < 1e-3)) return n.toExponential(2).replace('e+', 'e');
  return n.toLocaleString('en-US', { maximumSignificantDigits: 4 });
}
export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${s % 60 ? ` ${s % 60}s` : ''}`;
}

// ---- Fermi estimate ----
// Answer: { assumptions: string (stored, not graded), value: number > 0, unit: string, seconds?: number }.

export const ESTIMATE_DEFAULT_TOLERANCE = 2;
const ORDER_OF_MAGNITUDE = 10;

function gradeEstimate(ex, answer, bad) {
  if (!isObj(answer) || !isNum(answer.value) || answer.value <= 0) return bad('Enter your estimate as a positive number.');
  if (!ex.units.includes(answer.unit)) return bad('Pick one of the listed units.');
  if (answer.assumptions !== undefined && typeof answer.assumptions !== 'string') return bad('Assumptions must be text.');
  const tol = ex.tolerance ?? ESTIMATE_DEFAULT_TOLERANCE;
  const unitOk = answer.unit === ex.answer.unit;
  const ratio = answer.value / ex.answer.value;
  const distance = Math.abs(Math.log10(ratio));
  const within = unitOk && distance <= Math.log10(tol) + EPS;
  const order = unitOk && distance <= Math.log10(ORDER_OF_MAGNITUDE) + EPS;
  const direction = ratio > 1 ? 'high' : 'low';
  const results = [
    { name: 'Unit', pass: unitOk, actual: answer.unit, message: unitOk ? undefined : 'Not the unit this estimate is measured in. Re-read what the question asks for.' },
    { name: `Within ${tol}× of the reference estimate`, pass: within, actual: `${formatNumber(answer.value)} ${answer.unit}`,
      message: within ? undefined : !unitOk ? 'Fix the unit first; the number is compared only in the right unit.'
        : order ? `The right order of magnitude, but too ${direction}. Re-check the assumption that moves the result most.`
        : `Too ${direction} by more than ${ORDER_OF_MAGNITUDE}×. Re-check your assumptions and every unit conversion.` },
  ];
  if (tol < ORDER_OF_MAGNITUDE) results.push({ name: `Right order of magnitude (within ${ORDER_OF_MAGNITUDE}×)`, pass: order, optional: true });
  if (ex.suggestedSeconds && isNum(answer.seconds) && answer.seconds >= 0)
    results.push({ name: `Answered within the suggested ${formatDuration(ex.suggestedSeconds)}`, pass: answer.seconds <= ex.suggestedSeconds, optional: true, actual: formatDuration(answer.seconds) });
  return { pass: within, results };
}

function estimateErrors(ex) {
  const errs = [];
  const units = Array.isArray(ex.units) ? ex.units : [];
  if (!units.length || units.some((u) => !nonEmpty(u)) || new Set(units).size !== units.length) errs.push('estimate needs a list of unique nonempty units');
  if (!isObj(ex.answer) || !isNum(ex.answer.value) || ex.answer.value <= 0 || !units.includes(ex.answer.unit)) errs.push('estimate answer needs a positive value and one of the listed units');
  if (ex.tolerance !== undefined && !(isNum(ex.tolerance) && ex.tolerance > 1 && ex.tolerance <= ORDER_OF_MAGNITUDE)) errs.push('estimate tolerance must be a factor above 1 and at most 10');
  if (ex.suggestedSeconds !== undefined && !(Number.isInteger(ex.suggestedSeconds) && ex.suggestedSeconds >= 10 && ex.suggestedSeconds <= 3600)) errs.push('estimate suggestedSeconds must be a whole number from 10 to 3600');
  if (ex.givens !== undefined && (!Array.isArray(ex.givens) || !ex.givens.length || ex.givens.some((g) => !nonEmpty(g)))) errs.push('estimate givens must be nonempty strings');
  if (ex.assumptionsPrompt !== undefined && !nonEmpty(ex.assumptionsPrompt)) errs.push('estimate assumptionsPrompt must be nonempty');
  if (!nonEmpty(ex.solution)) errs.push('estimate needs a worked solution');
  return errs;
}

// ---- Design diagram ----
// Answer and reference: { nodes: [{ id, kind }], edges: [{ from, to, mode: 'sync'|'async', op: 'read'|'write'|'both' }] }.
// Assertions refer to node KINDS (every node of that kind), never to learner-chosen ids.

export const DIAGRAM_KINDS = {
  client: 'Client', cdn: 'CDN', lb: 'Load balancer', app: 'App server', cache: 'Cache', primary: 'Primary DB',
  replica: 'Read replica', queue: 'Queue', worker: 'Worker', 'object-store': 'Object storage', search: 'Search index', external: 'External API',
};
export const EDGE_MODES = ['sync', 'async'];
export const EDGE_OPS = ['read', 'write', 'both'];
const EDGE_FILTERS = ['sync', 'async', 'read', 'write'];
export const DIAGRAM_ASSERTIONS = ['path', 'noPath', 'pathPasses', 'onlyAsync', 'redundant', 'maxNodes'];
export const DIAGRAM_DEFAULT_NODE_LIMIT = 16;
/** Graded on every diagram: at most this many connections per component in the learner's graph. */
export const DIAGRAM_EDGES_PER_NODE = 2;
const DIAGRAM_MAX_NODE_LIMIT = 30;
const nodeLimit = (ex) => ex.nodeLimit ?? DIAGRAM_DEFAULT_NODE_LIMIT;

/** Why a submitted (or authored) graph is malformed, or null. */
export function graphError(g, kinds, limit) {
  if (!isObj(g) || !Array.isArray(g.nodes) || !Array.isArray(g.edges)) return 'Add components and connections to the diagram.';
  if (g.nodes.length > limit) return `Use at most ${limit} components.`;
  if (g.edges.length > limit * 4) return 'Too many connections.';
  const ids = new Set();
  for (const n of g.nodes) {
    if (!isObj(n) || typeof n.id !== 'string' || !n.id || n.id.length > 40 || ids.has(n.id)) return 'Every component needs a unique id.';
    if (!kinds.has(n.kind)) return 'A component is not in this exercise\'s palette.';
    ids.add(n.id);
  }
  const seen = new Set();
  for (const e of g.edges) {
    if (!isObj(e) || !ids.has(e.from) || !ids.has(e.to) || e.from === e.to) return 'Every connection must join two different components.';
    if (!EDGE_MODES.includes(e.mode) || !EDGE_OPS.includes(e.op)) return 'Label every connection sync or async, and read, write or both.';
    const key = `${e.from}\n${e.to}\n${e.mode}\n${e.op}`;
    if (seen.has(key)) return 'A connection is listed twice.';
    seen.add(key);
  }
  return null;
}

const filtersOf = (mode) => (mode === undefined ? [] : Array.isArray(mode) ? mode : [mode]);
const edgeMatches = (e, filters) => filters.every((f) => e.mode === f || e.op === f || (e.op === 'both' && (f === 'read' || f === 'write')));
const idsOfKind = (g, kind) => g.nodes.filter((n) => n.kind === kind).map((n) => n.id);

/** Nodes reachable from `starts` over at least one matching edge, never entering `blocked`. */
function reachedFrom(g, starts, filters, blocked) {
  const reached = new Set();
  const queue = [...starts];
  const queued = new Set(queue);
  while (queue.length) {
    const id = queue.shift();
    for (const e of g.edges) {
      if (e.from !== id || blocked.has(e.to) || !edgeMatches(e, filters)) continue;
      reached.add(e.to);
      if (!queued.has(e.to)) { queued.add(e.to); queue.push(e.to); }
    }
  }
  return reached;
}

/** Is there a walk from a node of kind `from`, through nodes of each `via` kind in order, to a node of kind `to`? */
function hasPath(g, from, to, filters, via = [], blocked = new Set()) {
  let current = idsOfKind(g, from).filter((id) => !blocked.has(id));
  for (const stop of [...via, to]) {
    const reached = reachedFrom(g, current, filters, blocked);
    const wanted = new Set(idsOfKind(g, stop));
    current = [...reached].filter((id) => wanted.has(id));
    if (!current.length) return false;
  }
  return true;
}

export function checkAssertion(g, a) {
  const filters = filtersOf(a.mode);
  switch (a.kind) {
    case 'path': return hasPath(g, a.from, a.to, filters, a.via ?? []);
    case 'noPath': return !hasPath(g, a.from, a.to, filters);
    case 'pathPasses': return hasPath(g, a.from, a.to, filters) && !hasPath(g, a.from, a.to, filters, [], new Set(idsOfKind(g, a.through)));
    case 'onlyAsync': { const from = a.from ?? 'client'; return hasPath(g, from, a.to, []) && !hasPath(g, from, a.to, ['sync']); }
    case 'redundant': {
      // Two or more nodes of the kind, and everything that calls one of them can call at least two.
      const group = new Set(idsOfKind(g, a.nodeKind));
      if (group.size < 2) return false;
      const callers = new Map();
      for (const e of g.edges) if (group.has(e.to) && !group.has(e.from)) callers.set(e.from, new Set([...(callers.get(e.from) ?? []), e.to]));
      return callers.size > 0 && [...callers.values()].every((targets) => targets.size >= 2);
    }
    case 'maxNodes': return (a.nodeKind ? idsOfKind(g, a.nodeKind).length : g.nodes.length) <= a.n;
    default: return false;
  }
}

function assertionError(a, kinds) {
  if (!isObj(a) || !DIAGRAM_ASSERTIONS.includes(a.kind)) return `kind must be one of ${DIAGRAM_ASSERTIONS.join(', ')}`;
  if (!nonEmpty(a.message)) return 'needs a human-readable message';
  const known = (k) => kinds.has(k);
  if (filtersOf(a.mode).some((f) => !EDGE_FILTERS.includes(f))) return `mode must be ${EDGE_FILTERS.join(', ')} (or a list of them)`;
  switch (a.kind) {
    case 'path': case 'noPath': case 'pathPasses':
      if (!known(a.from) || !known(a.to)) return 'from and to must be palette kinds';
      if (a.kind === 'path' && a.via !== undefined && (!Array.isArray(a.via) || a.via.some((v) => !known(v)))) return 'via must list palette kinds';
      if (a.kind === 'pathPasses' && (!known(a.through) || a.through === a.from || a.through === a.to)) return 'through must be a palette kind other than from and to';
      return null;
    case 'onlyAsync': return known(a.to) && (a.from === undefined || known(a.from)) && known(a.from ?? 'client') ? null : 'to (and from, default client) must be palette kinds';
    case 'redundant': return known(a.nodeKind) ? null : 'nodeKind must be a palette kind';
    case 'maxNodes': return Number.isInteger(a.n) && a.n >= (a.nodeKind ? 0 : 1) && (a.nodeKind === undefined || known(a.nodeKind)) ? null : 'needs a whole-number n (and an optional palette nodeKind)';
    default: return 'unknown kind';
  }
}

/** Display labels: the palette label, numbered when a kind appears more than once. */
export function nodeLabels(palette, g) {
  const label = new Map(palette.map((p) => [p.kind, p.label]));
  const total = new Map(); const seen = new Map();
  for (const n of g.nodes) total.set(n.kind, (total.get(n.kind) ?? 0) + 1);
  return new Map(g.nodes.map((n) => {
    const i = (seen.get(n.kind) ?? 0) + 1; seen.set(n.kind, i);
    return [n.id, total.get(n.kind) > 1 ? `${label.get(n.kind) ?? n.kind} ${i}` : label.get(n.kind) ?? n.kind];
  }));
}

/**
 * Not graded: availability and latency of the learner's slowest synchronous request path, from the
 * palette's per-kind defaults. A node's availability counts its parallel peers (same kind, called by the
 * same previous hop): 1 - (1 - a)^peers. Null when the palette declares no numbers.
 * client/src/components/Interactive.tsx mirrors this for the live preview.
 */
export function diagramMetrics(palette, g) {
  const spec = new Map(palette.map((p) => [p.kind, p]));
  if (!palette.some((p) => p.availability !== undefined || p.latencyMs !== undefined) || !g?.nodes?.length) return null;
  const kindOf = new Map(g.nodes.map((n) => [n.id, n.kind]));
  const sync = g.edges.filter((e) => e.mode === 'sync');
  const hasIncoming = new Set(sync.map((e) => e.to));
  const clients = g.nodes.filter((n) => n.kind === 'client').map((n) => n.id);
  const starts = clients.length ? clients : g.nodes.filter((n) => !hasIncoming.has(n.id)).map((n) => n.id);
  let best = null; let explored = 0;
  const score = (path) => {
    let latency = 0; let availability = 1;
    path.forEach((id, i) => {
      const p = spec.get(kindOf.get(id)) ?? {};
      latency += p.latencyMs ?? 0;
      const peers = i === 0 ? 1 : new Set(sync.filter((e) => e.from === path[i - 1] && kindOf.get(e.to) === kindOf.get(id)).map((e) => e.to)).size;
      availability *= 1 - (1 - (p.availability ?? 1)) ** Math.max(1, peers);
    });
    if (!best || latency > best.latencyMs + EPS || (Math.abs(latency - best.latencyMs) <= EPS && availability < best.availability)) best = { latencyMs: latency, availability, path: [...path] };
  };
  const visit = (id, path, visited) => {
    if (++explored > 5000) return;
    const next = sync.filter((e) => e.from === id && !visited.has(e.to));
    if (!next.length) { score(path); return; }
    for (const e of next) { visited.add(e.to); path.push(e.to); visit(e.to, path, visited); path.pop(); visited.delete(e.to); }
  };
  for (const s of starts) visit(s, [s], new Set([s]));
  return best;
}

export const formatAvailability = (a) => `${(a * 100).toFixed(3).replace(/\.?0+$/, '')}%`;

function diagramText(ex, g) {
  const labels = nodeLabels(ex.palette, g);
  return [`Components: ${g.nodes.map((n) => labels.get(n.id)).join(', ')}`, 'Connections:',
    ...g.edges.map((e) => `  ${labels.get(e.from)} → ${labels.get(e.to)} (${e.mode}, ${e.op === 'both' ? 'read + write' : e.op})`)].join('\n');
}

function gradeDiagram(ex, answer, bad) {
  const problem = graphError(answer, new Set(ex.palette.map((p) => p.kind)), nodeLimit(ex));
  if (problem) return bad(problem);
  const results = ex.assertions.map((a) => ({ name: a.message, pass: checkAssertion(answer, a) }));
  // Extra connections are not free: wiring everything to everything satisfies every "path" assertion.
  const budget = DIAGRAM_EDGES_PER_NODE * answer.nodes.length;
  const lean = answer.edges.length <= budget;
  results.push({ name: `At most ${DIAGRAM_EDGES_PER_NODE} connections per component`, pass: lean, actual: `${plural(answer.edges.length, 'connection')} for ${plural(answer.nodes.length, 'component')}`,
    message: lean ? undefined : `Remove connections that no request needs: this design may have at most ${budget}.` });
  const pass = results.every((r) => r.pass);
  const metrics = diagramMetrics(ex.palette, answer);
  if (metrics) results.push({ name: `Your design (not graded): slowest request path ${formatNumber(metrics.latencyMs)} ms at ${formatAvailability(metrics.availability)} availability`, pass: true, optional: true });
  return { pass, results };
}

function diagramErrors(ex) {
  const errs = [];
  const palette = Array.isArray(ex.palette) ? ex.palette : [];
  if (palette.length < 2 || palette.some((p) => !isObj(p) || !SLUG.test(p.kind ?? '') || !nonEmpty(p.label)
    || (p.availability !== undefined && !(isNum(p.availability) && p.availability > 0 && p.availability <= 1))
    || (p.latencyMs !== undefined && !(isNum(p.latencyMs) && p.latencyMs >= 0))))
    errs.push('diagram palette needs 2+ { kind, label, availability? in (0, 1], latencyMs? >= 0 } entries');
  const kinds = new Set(palette.map((p) => p?.kind));
  if (kinds.size !== palette.length) errs.push('diagram palette kinds must be unique');
  if (ex.nodeLimit !== undefined && !(Number.isInteger(ex.nodeLimit) && ex.nodeLimit >= 2 && ex.nodeLimit <= DIAGRAM_MAX_NODE_LIMIT)) errs.push(`diagram nodeLimit must be 2-${DIAGRAM_MAX_NODE_LIMIT}`);
  if (!Array.isArray(ex.assertions) || !ex.assertions.length) errs.push('diagram needs 1+ assertions');
  else ex.assertions.forEach((a, i) => { const p = assertionError(a, kinds); if (p) errs.push(`diagram assertion ${i + 1}: ${p}`); });
  const limit = nodeLimit(ex);
  const ref = graphError(ex.reference, kinds, limit);
  if (ref) errs.push(`diagram reference graph: ${ref}`);
  if (ex.starterGraph !== undefined) { const s = graphError(ex.starterGraph, kinds, limit); if (s) errs.push(`diagram starterGraph: ${s}`); }
  if (!errs.length) {
    // The connection budget already fails a complete graph; the assertions must fail it on their own too,
    // so the exercise tests a design decision and not only the edge count.
    const one = palette.map((p) => ({ id: `${p.kind}-1`, kind: p.kind }));
    for (const mode of EDGE_MODES) for (const op of EDGE_OPS) {
      const g = completeGraph(one, [mode], [op]);
      if (ex.assertions.every((a) => checkAssertion(g, a))) { errs.push(`diagram assertions all hold on a complete graph (${mode} ${op}); add a noPath, pathPasses, onlyAsync, redundant or maxNodes assertion that wiring everything violates`); break; }
    }
  }
  return errs;
}

// ---- Scripted interview ----
// Answer: { asked: questionId[], choices: number[] }; each choice is a PUBLIC position among the current
// node's responses (they are served shuffled), so the walk is replayed and checked against the graph here.

export const INTERVIEW_TAGS = ['useful', 'neutral', 'costly'];
const INTERVIEW_MAX_TURNS = 60;
export const interviewKey = (exerciseId, nodeId) => `${exerciseId}@${nodeId}`;
const responseOrder = (ex, node) => optionOrder(interviewKey(ex.id, node.id), node.responses.length);
const nodeById = (ex, id) => ex.nodes.find((n) => n.id === id);
const addScores = (totals, scores) => { for (const [k, v] of Object.entries(scores ?? {})) totals[k] = (totals[k] ?? 0) + v; };

/** Replays a submitted walk: { totals, asked, turns } or { error } when it is not a legal walk of the graph. */
export function walkInterview(ex, answer) {
  if (!isObj(answer) || !Array.isArray(answer.asked) || !Array.isArray(answer.choices)) return { error: 'Ask your questions, then answer the interviewer.' };
  const questions = ex.clarify?.questions ?? [];
  const max = ex.clarify?.maxQuestions ?? 0;
  if (answer.asked.length > max || new Set(answer.asked).size !== answer.asked.length) return { error: `Ask at most ${plural(max, 'different question')}.` };
  const asked = answer.asked.map((id) => questions.find((q) => q.id === id));
  if (asked.some((q) => !q)) return { error: 'That question is not on the list.' };
  if (answer.choices.length > INTERVIEW_MAX_TURNS) return { error: 'This is not a walk the interview allows.' };
  const totals = Object.fromEntries(ex.dimensions.map((d) => [d.id, 0]));
  for (const q of asked) addScores(totals, q.scores);
  const turns = [];
  let node = nodeById(ex, ex.start);
  for (const choice of answer.choices) {
    if (!node?.responses?.length) return { error: 'This is not a walk the interview allows: it had already ended.' };
    if (!Number.isInteger(choice) || choice < 0 || choice >= node.responses.length) return { error: 'This is not a walk the interview allows: a choice is not one of the responses.' };
    const response = node.responses[responseOrder(ex, node)[choice]];
    addScores(totals, response.scores);
    turns.push({ node, response });
    node = response.next ? nodeById(ex, response.next) : null;
  }
  if (node?.responses?.length) return { error: 'Finish the interview: the interviewer is still waiting for your answer.' };
  if (node) turns.push({ node });
  return { totals, asked, turns };
}

function interviewTranscript(ex, walk) {
  return [...walk.asked.map((q) => `You ask: ${q.text}\n  ${q.answer}`),
    ...walk.turns.flatMap((t) => [`Interviewer: ${t.node.text}`, ...(t.response ? [`You: ${t.response.text}`] : [])])].join('\n');
}

const interviewCache = new WeakMap();
/**
 * The highest-scoring passing combination of clarifying questions and a simple walk (no revisited node),
 * plus whether every combination passes (then the exercise cannot tell good answers from bad ones).
 */
export function interviewReference(ex) {
  // Keyed by object AND id: the build expands ids in place, and response order depends on the id.
  const hit = interviewCache.get(ex);
  if (hit && hit.id === ex.id) return hit.value;
  const walks = [];
  const visit = (node, picks, visited) => {
    if (walks.length >= 5000) return;
    if (!node?.responses?.length) { walks.push([...picks]); return; }
    node.responses.forEach((r, i) => {
      if (r.next && visited.has(r.next)) return;
      picks.push([node, i]);
      if (r.next) visited.add(r.next);
      visit(r.next ? nodeById(ex, r.next) : null, picks, visited);
      picks.pop();
      if (r.next) visited.delete(r.next);
    });
  };
  visit(nodeById(ex, ex.start), [], new Set([ex.start]));
  const questions = ex.clarify?.questions ?? [];
  const max = ex.clarify?.maxQuestions ?? 0;
  const subsets = [[]];
  for (const q of questions) for (const s of subsets.slice()) if (s.length < max && subsets.length < 4096) subsets.push([...s, q]);
  const qTotal = (q) => Object.values(q.scores ?? {}).reduce((a, b) => a + b, 0);
  const candidates = walks.length * subsets.length > 200000
    ? [[...questions].sort((a, b) => qTotal(b) - qTotal(a)).slice(0, max).filter((q) => qTotal(q) > 0)] : subsets;
  let best = null; let anyFail = false;
  for (const picks of walks) {
    const choices = picks.map(([node, i]) => responseOrder(ex, node).indexOf(i));
    for (const qs of candidates) {
      const answer = { asked: qs.map((q) => q.id), choices };
      const walk = walkInterview(ex, answer);
      if (walk.error) continue;
      const { pass, total } = interviewOutcome(ex, walk.totals);
      if (!pass) anyFail = true;
      else if (!best || total > best.total) best = { total, answer, walk };
    }
  }
  const out = best ? { ...best, everyWalkPasses: !anyFail } : null;
  interviewCache.set(ex, { id: ex.id, value: out });
  return out;
}

function interviewOutcome(ex, totals) {
  const total = Object.values(totals).reduce((a, b) => a + b, 0);
  return { total, pass: total >= ex.threshold && ex.dimensions.every((d) => totals[d.id] >= (d.floor ?? 0)) };
}

function gradeInterview(ex, answer, bad) {
  const walk = walkInterview(ex, answer);
  if (walk.error) return bad(walk.error);
  const { total, pass } = interviewOutcome(ex, walk.totals);
  const results = ex.dimensions.map((d) => {
    const got = walk.totals[d.id]; const ok = got >= (d.floor ?? 0);
    return { name: `${d.label}: ${plural(got, 'point')}${d.floor ? ` (floor ${d.floor})` : ''}`, pass: ok,
      message: ok ? undefined : `Below the floor of ${d.floor}. Look back at the turns that tested ${d.label.toLowerCase()}.` };
  });
  results.push({ name: `Total: ${plural(total, 'point')} (pass at ${ex.threshold})`, pass: total >= ex.threshold });
  const questions = ex.clarify?.questions ?? [];
  const useful = questions.filter((q) => q.tag === 'useful');
  if (useful.length) {
    const got = walk.asked.filter((q) => q.tag === 'useful').length;
    results.push({ name: `Asked ${got} of ${useful.length} useful clarifying questions`, pass: got >= Math.min(useful.length, ex.clarify.maxQuestions), optional: true });
  }
  for (const q of walk.asked.filter((q) => q.tag === 'costly'))
    results.push({ name: `Costly question: ${stripInlineMarkdown(q.text)}`, pass: false, optional: true, message: 'It used interview time without changing the design.' });
  return { pass, results };
}

function scoresError(scores, dims) {
  if (scores === undefined) return null;
  if (!isObj(scores)) return 'scores must be an object of dimension → points';
  for (const [k, v] of Object.entries(scores)) {
    if (!dims.has(k)) return `scores name an unknown dimension "${k}"`;
    if (!Number.isInteger(v) || Math.abs(v) > 10) return 'scores must be whole numbers from -10 to 10';
  }
  return null;
}

function interviewErrors(ex) {
  const errs = [];
  const dimsList = Array.isArray(ex.dimensions) ? ex.dimensions : [];
  if (!dimsList.length || dimsList.length > 8 || dimsList.some((d) => !isObj(d) || !SLUG.test(d.id ?? '') || !nonEmpty(d.label) || (d.floor !== undefined && !Number.isInteger(d.floor))))
    errs.push('interview needs 1-8 dimensions { id, label, floor? }');
  const dims = new Set(dimsList.map((d) => d?.id));
  if (dims.size !== dimsList.length) errs.push('interview dimension ids must be unique');
  if (!isNum(ex.threshold)) errs.push('interview needs a numeric threshold');
  if (ex.clarify !== undefined) {
    const c = ex.clarify;
    const qs = Array.isArray(c?.questions) ? c.questions : [];
    if (qs.length < 2) errs.push('interview clarify needs 2+ questions');
    if (!Number.isInteger(c?.maxQuestions) || c.maxQuestions < 1 || c.maxQuestions > qs.length) errs.push('interview clarify maxQuestions must be 1..number of questions');
    for (const [i, q] of qs.entries()) {
      if (!isObj(q) || !SLUG.test(q.id ?? '') || !nonEmpty(q.text) || !nonEmpty(q.answer) || !INTERVIEW_TAGS.includes(q.tag)) { errs.push(`interview question ${i + 1} needs id, text, answer and tag (${INTERVIEW_TAGS.join('/')})`); continue; }
      const s = scoresError(q.scores, dims); if (s) errs.push(`interview question ${q.id}: ${s}`);
    }
    if (new Set(qs.map((q) => q?.id)).size !== qs.length || new Set(qs.map((q) => q?.text)).size !== qs.length) errs.push('interview question ids and texts must be unique');
  }
  const nodes = Array.isArray(ex.nodes) ? ex.nodes : [];
  if (!nodes.length) { errs.push('interview needs nodes'); return errs; }
  const ids = new Set(nodes.map((n) => n?.id));
  if (ids.size !== nodes.length || nodes.some((n) => !isObj(n) || !SLUG.test(n.id ?? '') || !nonEmpty(n.text))) { errs.push('interview nodes need unique ids and text'); return errs; }
  for (const n of nodes) {
    if (n.responses === undefined) continue;
    if (!Array.isArray(n.responses) || n.responses.length < 3 || n.responses.length > 4) { errs.push(`interview node ${n.id} needs 3-4 responses (or none, to end the interview)`); continue; }
    for (const [i, r] of n.responses.entries()) {
      if (!isObj(r) || !nonEmpty(r.text)) { errs.push(`interview node ${n.id} response ${i + 1} needs text`); continue; }
      if (r.next !== undefined && r.next !== null && !ids.has(r.next)) errs.push(`interview node ${n.id} response ${i + 1} goes to unknown node "${r.next}"`);
      const s = scoresError(r.scores, dims); if (s) errs.push(`interview node ${n.id} response ${i + 1}: ${s}`);
    }
    if (n.responses.every((r) => isObj(r) && nonEmpty(r.text))) {
      if (new Set(n.responses.map((r) => r.text.trim())).size !== n.responses.length) errs.push(`interview node ${n.id} has duplicate responses`);
      // Equal length: the best answer must not stand out as the longest (or shortest) one.
      const lengths = n.responses.map((r) => stripInlineMarkdown(r.text).trim().length);
      if (Math.max(...lengths) > 1.5 * Math.min(...lengths)) errs.push(`interview node ${n.id} responses must be similar in length (longest at most 1.5x the shortest)`);
    }
  }
  const start = nodeById(ex, ex.start);
  if (!start) { errs.push('interview start must name a node'); return errs; }
  if (!start.responses?.length) errs.push('interview start node needs responses');
  if (errs.length) return errs;
  // Every node reachable from start, and every node able to reach an end.
  const reach = new Set([start.id]); const queue = [start];
  while (queue.length) for (const r of queue.shift().responses ?? []) if (r.next && !reach.has(r.next)) { reach.add(r.next); queue.push(nodeById(ex, r.next)); }
  for (const n of nodes) if (!reach.has(n.id)) errs.push(`interview node ${n.id} is unreachable from start`);
  const ends = new Set();
  for (let changed = true; changed;) {
    changed = false;
    for (const n of nodes) if (!ends.has(n.id) && (!n.responses?.length || n.responses.some((r) => !r.next || ends.has(r.next)))) { ends.add(n.id); changed = true; }
  }
  for (const n of nodes) if (!ends.has(n.id)) errs.push(`interview node ${n.id} can never reach the end of the interview`);
  return errs;
}

// ---- Rubric calibration ----
// Answer: number[sample][dimension], whole scores 0-3. Reference scores are revealed only in the result.

export const CALIBRATE_DEFAULT_MAX_MEAN_ERROR = 0.5;
export const CALIBRATE_MAX_SCORE = 3;
/** Reference totals this far apart must keep their order in the learner's totals. */
export const CALIBRATE_RANK_GAP = 2;

function gradeCalibrate(ex, answer, bad) {
  const dims = ex.dimensions;
  if (!Array.isArray(answer) || answer.length !== ex.samples.length
    || answer.some((row) => !Array.isArray(row) || row.length !== dims.length || row.some((v) => !Number.isInteger(v) || v < 0 || v > CALIBRATE_MAX_SCORE)))
    return bad(`Score every sample on every dimension (0-${CALIBRATE_MAX_SCORE}).`);
  let errorSum = 0;
  const results = ex.samples.map((s, i) => {
    const diffs = dims.map((d, j) => answer[i][j] - s.scores[d.id]);
    errorSum += diffs.reduce((a, x) => a + Math.abs(x), 0);
    const off = diffs.filter((x) => Math.abs(x) > 1).length;
    const reference = dims.map((d) => `${d.label} ${s.scores[d.id]}`).join(' · ');
    const yours = dims.map((d, j) => `${d.label} ${answer[i][j]}`).join(' · ');
    return { name: stripInlineMarkdown(s.title), pass: off === 0, expected: reference, actual: yours,
      message: [off ? `More than 1 point from the reference on ${plural(off, 'dimension')}.` : `Within 1 point on every dimension. Reference: ${reference}.`, s.rationale].filter(Boolean).join(' ') };
  });
  // Calibration is also relative: a sample the reference rates clearly better (2+ points more in total)
  // must get a higher total from the learner, so a flat "everything is a 2" grid cannot pass.
  const refTotal = ex.samples.map((s) => dims.reduce((a, d) => a + s.scores[d.id], 0));
  const yourTotal = answer.map((row) => row.reduce((a, v) => a + v, 0));
  const pairs = []; let inverted = 0;
  for (let i = 0; i < refTotal.length; i++) for (let j = 0; j < refTotal.length; j++) {
    if (refTotal[i] - refTotal[j] < CALIBRATE_RANK_GAP) continue;
    pairs.push([i, j]);
    if (yourTotal[i] <= yourTotal[j]) inverted++;
  }
  if (pairs.length) results.push({ name: 'Rated the clearly stronger samples above the weaker ones', pass: inverted === 0,
    message: inverted ? `${plural(inverted, 'pair')} of samples whose quality differs clearly ${inverted === 1 ? 'is' : 'are'} tied or reversed in your totals.` : undefined });
  const mean = errorSum / (ex.samples.length * dims.length);
  const max = ex.maxMeanError ?? CALIBRATE_DEFAULT_MAX_MEAN_ERROR;
  results.push({ name: `Mean error ${mean.toFixed(2)} points per score (pass at ${max} or less)`, pass: mean <= max + EPS });
  return { pass: results.every((r) => r.pass), results };
}

/** True when the values rise (or fall) strictly at every step: the order alone would predict them. */
const strictlyMonotonic = (xs) => xs.length >= 3 && (xs.every((x, i) => i === 0 || x > xs[i - 1]) || xs.every((x, i) => i === 0 || x < xs[i - 1]));

function calibrateErrors(ex) {
  const errs = [];
  const dims = Array.isArray(ex.dimensions) ? ex.dimensions : [];
  if (!dims.length || dims.length > 6 || dims.some((d) => !isObj(d) || !SLUG.test(d.id ?? '') || !nonEmpty(d.label)
    || (d.anchors !== undefined && (!Array.isArray(d.anchors) || d.anchors.length !== CALIBRATE_MAX_SCORE + 1 || d.anchors.some((a) => !nonEmpty(a))))))
    errs.push(`calibrate needs 1-6 dimensions { id, label, anchors? (${CALIBRATE_MAX_SCORE + 1} strings for scores 0-${CALIBRATE_MAX_SCORE}) }`);
  if (new Set(dims.map((d) => d?.id)).size !== dims.length) errs.push('calibrate dimension ids must be unique');
  const samples = Array.isArray(ex.samples) ? ex.samples : [];
  if (samples.length < 2 || samples.length > 6) errs.push('calibrate needs 2-6 samples');
  for (const [i, s] of samples.entries()) {
    if (!isObj(s) || !nonEmpty(s.title) || !nonEmpty(s.text)) { errs.push(`calibrate sample ${i + 1} needs a title and text`); continue; }
    if (!isObj(s.scores) || Object.keys(s.scores).length !== dims.length || dims.some((d) => !Number.isInteger(s.scores[d?.id]) || s.scores[d.id] < 0 || s.scores[d.id] > CALIBRATE_MAX_SCORE))
      errs.push(`calibrate sample ${i + 1} needs a whole score 0-${CALIBRATE_MAX_SCORE} for every dimension`);
    if (s.rationale !== undefined && !nonEmpty(s.rationale)) errs.push(`calibrate sample ${i + 1} rationale must be nonempty`);
  }
  if (new Set(samples.map((s) => s?.title)).size !== samples.length) errs.push('calibrate sample titles must be unique');
  if (!errs.length && new Set(samples.map((s) => dims.map((d) => s.scores[d.id]).join())).size === 1) errs.push('calibrate samples all have the same scores; use samples of different quality');
  if (ex.maxMeanError !== undefined && !(isNum(ex.maxMeanError) && ex.maxMeanError > 0 && ex.maxMeanError <= 1.5)) errs.push('calibrate maxMeanError must be above 0 and at most 1.5');
  if (!errs.length) {
    // Neither the order on the page nor the length of a sample may predict its quality.
    const totals = samples.map((s) => dims.reduce((a, d) => a + s.scores[d.id], 0));
    if (strictlyMonotonic(totals)) errs.push('calibrate samples are ordered by quality; put the strongest or weakest sample in the middle');
    const byLength = samples.map((s, i) => [s.text.length, totals[i]]).sort((a, b) => a[0] - b[0]);
    if (byLength.every((x, i) => i === 0 || x[0] > byLength[i - 1][0]) && strictlyMonotonic(byLength.map((x) => x[1])))
      errs.push('calibrate sample length predicts the score; make a weak sample long or a strong one short');
  }
  return errs;
}

// ---- Code review of a diff ----
// Answer: [{ line, category, comment? }], `line` = 1-based line of the diff text. Issues tagged ok-nit
// are optional: flagging them is never an extra, not flagging them is never a miss.

export const NIT = 'ok-nit';
export const REVIEW_CATEGORIES = [
  { id: 'bug', label: 'Bug' }, { id: 'security', label: 'Security' }, { id: 'performance', label: 'Performance' },
  { id: 'naming', label: 'Naming / readability' }, { id: 'test-gap', label: 'Missing test' }, { id: NIT, label: 'Nit (optional)' },
];
export const reviewCategories = (ex) => ex.categories ?? REVIEW_CATEGORIES;

/** Diff lines with old/new line anchors. Without any @@ hunk header the whole text is one hunk starting at line 1. */
export function parseDiff(diff) {
  const all = String(diff ?? '').split('\n');
  const hunks = all.some((t) => t.startsWith('@@'));
  let inHunk = !hunks; let oldNo = 1; let newNo = 1;
  return all.map((text, i) => {
    const n = i + 1;
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(text);
    if (hunk) { inHunk = true; oldNo = Number(hunk[1]); newNo = Number(hunk[2]); return { n, text, kind: 'hunk' }; }
    if (text.startsWith('diff --git ')) inHunk = false;
    if (!inHunk || text.startsWith('\\')) return { n, text, kind: 'header' };
    if (text.startsWith('+')) return { n, text, kind: 'add', newNo: newNo++ };
    if (text.startsWith('-')) return { n, text, kind: 'del', oldNo: oldNo++ };
    return { n, text, kind: 'context', oldNo: oldNo++, newNo: newNo++ };
  });
}
const selectable = (l) => (l.kind === 'add' || l.kind === 'del' || l.kind === 'context') && l.text.slice(1).trim() !== '';
const REVIEW_LINE_KINDS = { add: 'added', del: 'removed', context: 'context' };

function gradeReview(ex, answer, bad) {
  const lines = parseDiff(ex.diff);
  const cats = new Set(reviewCategories(ex).map((c) => c.id));
  if (!Array.isArray(answer) || !answer.length) return bad('Flag at least one line that needs a comment.');
  if (answer.some((c) => !isObj(c) || !Number.isInteger(c.line) || !lines[c.line - 1] || !selectable(lines[c.line - 1]))) return bad('Flag lines of the diff.');
  if (answer.some((c) => !cats.has(c.category))) return bad('Pick a category for every line you flagged.');
  if (answer.some((c) => c.comment !== undefined && typeof c.comment !== 'string')) return bad('Comments must be text.');
  if (new Set(answer.map((c) => c.line)).size !== answer.length) return bad('Flag each line once.');
  const issueAt = new Map(ex.issues.map((i) => [i.line, i]));
  const must = ex.issues.filter((i) => i.category !== NIT);
  const picked = new Map(answer.map((c) => [c.line, c.category]));
  const found = must.filter((i) => picked.get(i.line) === i.category).length;
  const wrongCategory = must.filter((i) => picked.has(i.line) && picked.get(i.line) !== i.category).length;
  const missed = must.length - found - wrongCategory;
  const extra = answer.filter((c) => !issueAt.has(c.line)).length;
  const allowed = ex.allowedExtra ?? 1;
  const allFound = found === must.length;
  return { pass: allFound && extra <= allowed, results: [
    { name: must.length === 1 ? 'Flagged the issue with the right category' : `Flagged all ${must.length} issues with the right category`, pass: allFound,
      message: allFound ? undefined : [`${found} of ${must.length} found with the right category`, wrongCategory && `${plural(wrongCategory, 'flagged issue')} need${wrongCategory === 1 ? 's' : ''} a different category`, missed && `${missed} not flagged`].filter(Boolean).join('; ') + '.' },
    { name: allowed === 0 ? 'No comments on lines that are fine' : `At most ${plural(allowed, 'comment')} on lines that are fine`, pass: extra <= allowed,
      message: extra <= allowed ? undefined : `${plural(extra, 'flagged line is', 'flagged lines are')} fine as written.` },
  ] };
}

function reviewErrors(ex) {
  const errs = [];
  if (typeof ex.diff !== 'string') { errs.push('review needs a diff'); return errs; }
  const lines = parseDiff(ex.diff);
  if (lines.length > 400) errs.push('review diff is longer than 400 lines');
  if (lines.filter(selectable).length < 3) errs.push('review diff needs 3+ nonblank changed or context lines');
  if (ex.categories !== undefined && (!Array.isArray(ex.categories) || ex.categories.length < 2 || ex.categories.some((c) => !isObj(c) || !SLUG.test(c.id ?? '') || !nonEmpty(c.label)) || new Set(ex.categories.map((c) => c?.id)).size !== ex.categories.length))
    errs.push('review categories need 2+ unique { id, label } entries');
  const cats = new Set(reviewCategories(ex).map((c) => c?.id));
  const issues = Array.isArray(ex.issues) ? ex.issues : [];
  if (!issues.some((i) => isObj(i) && i.category !== NIT)) errs.push('review needs 1+ issue that must be flagged (not ok-nit)');
  for (const [i, issue] of issues.entries()) {
    if (!isObj(issue) || !Number.isInteger(issue.line) || !lines[issue.line - 1] || !selectable(lines[issue.line - 1])) errs.push(`review issue ${i + 1}: line must be a 1-based nonblank changed or context line of the diff`);
    else if (!cats.has(issue.category)) errs.push(`review issue ${i + 1}: unknown category ${issue.category}`);
    if (issue?.note !== undefined && !nonEmpty(issue.note)) errs.push(`review issue ${i + 1}: note must be nonempty`);
  }
  if (new Set(issues.map((i) => i?.line)).size !== issues.length) errs.push('review issues must be on different lines');
  if (ex.allowedExtra !== undefined && !(Number.isInteger(ex.allowedExtra) && ex.allowedExtra >= 0 && ex.allowedExtra <= 5)) errs.push('review allowedExtra must be 0-5');
  if (!errs.length) {
    // Flagging every line of the kind the issues sit on (usually the added lines) must cost more than
    // the allowance for extras, or "flag every + line" passes whenever the category is guessed.
    const issueLines = new Set(issues.map((i) => i.line));
    const kinds = new Set(issues.filter((i) => i.category !== NIT).map((i) => lines[i.line - 1].kind));
    const fine = lines.filter((l) => selectable(l) && kinds.has(l.kind) && !issueLines.has(l.n)).length;
    const allowed = ex.allowedExtra ?? 1;
    if (fine <= allowed) errs.push(`review needs more than ${plural(allowed, 'fine line')} of the kind its issues are on (${[...kinds].map((k) => REVIEW_LINE_KINDS[k]).join(', ')}); it has ${fine}, so flagging every such line passes`);
  }
  return errs;
}

// ---- Knowledge-free strategies ----
// Answers a learner could submit without understanding the material, built ONLY from the public view.
// The validator rejects a calibrate, review or diagram exercise that any of them passes, and the tests run
// them over every built exercise. Each returns [{ name, answer }].

const spreadOf = (rank, count, lo, hi) => (count <= 1 ? lo : lo + Math.round((rank / (count - 1)) * (hi - lo)));

/** Calibrate: one score everywhere; scores ranked by sample length or by position, either direction, over 0-3 or 1-2. */
export function calibrateStrategies(ex) {
  const pub = publicView(ex);
  const count = pub.samples.length; const dims = pub.dimensions.length;
  const grid = (scoreOf) => pub.samples.map((_, i) => Array(dims).fill(scoreOf(i)));
  const out = [];
  for (let v = 0; v <= CALIBRATE_MAX_SCORE; v++) out.push({ name: `every score ${v}`, answer: grid(() => v) });
  const lengths = pub.samples.map((s) => String(s.text).length);
  const ranks = { length: lengths.map((l) => lengths.filter((x) => x < l).length), position: pub.samples.map((_, i) => i) };
  for (const [label, rank] of Object.entries(ranks)) for (const [dir, flip] of [['ascending', false], ['descending', true]]) {
    for (const [lo, hi] of [[0, CALIBRATE_MAX_SCORE], [1, CALIBRATE_MAX_SCORE - 1]])
      out.push({ name: `scores by ${label}, ${dir}, ${lo}-${hi}`, answer: grid((i) => spreadOf(flip ? count - 1 - rank[i] : rank[i], count, lo, hi)) });
  }
  return out;
}

/** Review: nothing; every added, changed or selectable line with one category; the first or last issueCount added lines with one category. */
export function reviewStrategies(ex) {
  const pub = publicView(ex);
  const sel = pub.diffLines.filter((l) => l.selectable);
  const added = sel.filter((l) => l.kind === 'add');
  const changed = sel.filter((l) => l.kind === 'add' || l.kind === 'del');
  const k = pub.issueCount;
  const out = [{ name: 'flag nothing', answer: [] }];
  for (const { id } of pub.categories) {
    const as = (list) => list.map((l) => ({ line: l.n, category: id }));
    out.push({ name: `every added line as ${id}`, answer: as(added) }, { name: `every changed line as ${id}`, answer: as(changed) },
      { name: `every line as ${id}`, answer: as(sel) }, { name: `first ${k} added lines as ${id}`, answer: as(added.slice(0, k)) },
      { name: `last ${k} added lines as ${id}`, answer: as(added.slice(-k)) });
  }
  return out;
}

function completeGraph(nodes, modes, ops) {
  return { nodes, edges: nodes.flatMap((a) => nodes.flatMap((b) => (a.id === b.id ? [] : modes.flatMap((mode) => ops.map((op) => ({ from: a.id, to: b.id, mode, op })))))) };
}

/** Diagram: empty, the starter unchanged, a complete graph or a chain in palette order (each mode and op), and bigger complete graphs. */
export function diagramStrategies(ex) {
  const pub = publicView(ex);
  const one = pub.palette.map((p) => ({ id: `${p.kind}-1`, kind: p.kind }));
  const out = [{ name: 'empty graph', answer: { nodes: [], edges: [] } }];
  if (pub.starterGraph) out.push({ name: 'starter graph unchanged', answer: pub.starterGraph });
  const chain = (mode, op) => ({ nodes: one, edges: one.slice(1).map((b, i) => ({ from: one[i].id, to: b.id, mode, op })) });
  for (const mode of EDGE_MODES) for (const op of EDGE_OPS)
    out.push({ name: `complete graph, ${mode} ${op}`, answer: completeGraph(one, [mode], [op]) }, { name: `chain in palette order, ${mode} ${op}`, answer: chain(mode, op) });
  out.push({ name: 'complete graph, sync and async, both', answer: completeGraph(one, EDGE_MODES, ['both']) });
  const two = pub.palette.flatMap((p) => [{ id: `${p.kind}-1`, kind: p.kind }, { id: `${p.kind}-2`, kind: p.kind }]);
  if (two.length <= pub.nodeLimit) out.push({ name: 'complete graph, two of each, sync both', answer: completeGraph(two, ['sync'], ['both']) });
  return out;
}

const STRATEGIES = { calibrate: calibrateStrategies, review: reviewStrategies, diagram: diagramStrategies };
/** Every knowledge-free strategy for the exercise's type (empty for types without any). */
export const cheapStrategies = (ex) => STRATEGIES[ex.type]?.(ex) ?? [];
/** Names of the knowledge-free strategies that pass this exercise (must be empty for valid content). */
export const cheapPasses = (ex) => cheapStrategies(ex).filter((s) => gradeInteractive(ex, s.answer).pass).map((s) => s.name);

// ---- Public views ----

/**
 * The client-facing form of a flashcard or one of the newer formats, with every answer key removed
 * (server/content.ts toPublic delegates here). Undefined for the formats toPublic strips itself.
 */
export function publicView(ex) {
  switch (ex.type) {
    case 'flashcard': {
      const { accept, explanation: _e, ...rest } = ex;
      return accept?.length ? { ...rest, typed: true } : rest;
    }
    case 'estimate': {
      const { answer: _a, solution: _s, explanation: _e, ...rest } = ex;
      return { ...rest, tolerance: ex.tolerance ?? ESTIMATE_DEFAULT_TOLERANCE };
    }
    case 'diagram': {
      const { assertions: _a, reference: _r, explanation: _e, ...rest } = ex;
      return { ...rest, nodeLimit: nodeLimit(ex) };
    }
    case 'interview': {
      const { clarify, nodes, explanation: _e, ...rest } = ex;
      return { ...rest,
        ...(clarify ? { clarify: { maxQuestions: clarify.maxQuestions, questions: shuffleFor(`${ex.id}#questions`, clarify.questions, true).map(({ id, text, answer }) => ({ id, text, answer })) } } : {}),
        nodes: nodes.map((n) => ({ id: n.id, text: n.text, ...(n.responses?.length
          ? { responses: responseOrder(ex, n).map((i) => ({ text: n.responses[i].text, next: n.responses[i].next ?? null })) } : {}) })) };
    }
    case 'calibrate': {
      const { samples, explanation: _e, ...rest } = ex;
      return { ...rest, samples: samples.map(({ title, text }) => ({ title, text })), maxMeanError: ex.maxMeanError ?? CALIBRATE_DEFAULT_MAX_MEAN_ERROR };
    }
    case 'review': {
      const { diff, issues, explanation: _e, ...rest } = ex;
      return { ...rest, diffLines: parseDiff(diff).map((l) => ({ ...l, selectable: selectable(l) })), categories: reviewCategories(ex),
        issueCount: issues.filter((i) => i.category !== NIT).length, allowedExtra: ex.allowedExtra ?? 1 };
    }
    default: return undefined;
  }
}
