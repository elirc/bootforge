// Grading for the non-code teaching formats: Parsons problems, fill-in-the-blank,
// spot-the-bug, matching, flashcards, and stepped worked examples.
// Plain JS so the server, tools/validate.mjs, and tests share one implementation.

export const INTERACTIVE_TYPES = ['parsons', 'fill', 'spot', 'match', 'flashcard', 'steps'];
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
const stripSemi = (s) => s.replace(/;$/, '');

/** Fill-in answers: whitespace-insensitive, optional trailing semicolon, case per exercise. */
export function blankMatches(given, accepted, caseSensitive) {
  const norm = (s) => { const c = stripSemi(collapse(s)); return caseSensitive ? c : c.toLowerCase(); };
  const tight = (s) => norm(s).replace(/\s+/g, '');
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
    case 'flashcard': return 'good';
    case 'steps': return ex.steps.map((s) => (s.options ? s.answerIndex : null));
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
      const firstWrong = answer.findIndex((line, i) => line !== ex.lines[i]);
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
