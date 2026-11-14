// Answer-length tells in multiple-choice items (quizzes and worked-example checkpoints).
// A learner who always picks the longest option, or one of the two longest, should score near chance.
// The 2026-11-12 review found the fix for "longest is correct" had often moved the answer to second-longest,
// so both ranks are measured.
//
// Used by tools/validate.mjs (warnings; errors with --strict-tells) and as a report:
//   node tools/tells.mjs [--course <id>] [--list]      per-course table; --list prints every offending item
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Limits per item kind. Chance: 4-option quiz longest 25%, top-two 50%; 3-option checkpoint longest 33%. */
export const TELL_LIMITS = {
  quiz: { longest: 0.35, topTwo: 0.65 },
  checkpoint: { longest: 0.45, topTwo: null },
};
/**
 * The low side (repair, k1): when the correct option is almost never the longest, "never pick the longest" beats
 * chance. Flagged LOW when it is strictly longest in under `longest` of at least `minItems` items of a kind.
 */
export const LOW_TELL = { longest: 0.08, minItems: 20 };

/** How many options are strictly longer than the correct one (0 = correct is the longest, possibly tied). */
function rankOf(options, answerIndex) {
  const lengths = options.map((option) => String(option).length);
  const right = lengths[answerIndex];
  return { longerCount: lengths.filter((len, i) => i !== answerIndex && len > right).length, strictlyLongest: lengths.every((len, i) => i === answerIndex || len < right) };
}

/** Every multiple-choice item in a built course: `{ id, kind, options, answerIndex }`. */
export function choiceItems(course) {
  const items = [];
  for (const m of course.modules ?? []) for (const l of m.lessons ?? []) for (const ex of l.exercises ?? []) {
    if (ex.type === 'quiz' && Array.isArray(ex.options) && ex.answerIndex >= 0) items.push({ id: ex.id, kind: 'quiz', options: ex.options, answerIndex: ex.answerIndex });
    if (ex.type === 'steps') (ex.steps ?? []).forEach((step, i) => {
      if (Array.isArray(step.options) && step.answerIndex >= 0) items.push({ id: `${ex.id}#${i + 1}`, kind: 'checkpoint', options: step.options, answerIndex: step.answerIndex });
    });
  }
  return items;
}

/** Per-kind tell rates for one course, plus the offending item ids. */
export function courseTells(course) {
  const out = {};
  for (const kind of ['quiz', 'checkpoint']) {
    const items = choiceItems(course).filter((item) => item.kind === kind);
    const multi = items.filter((item) => item.options.length >= 4);
    const longest = items.filter((item) => rankOf(item.options, item.answerIndex).strictlyLongest);
    const topTwo = multi.filter((item) => rankOf(item.options, item.answerIndex).longerCount <= 1);
    const twoOption = items.filter((item) => item.options.length === 2);
    out[kind] = {
      n: items.length, longest: longest.map((item) => item.id), multi: multi.length, topTwo: topTwo.map((item) => item.id), twoOption: twoOption.length,
      longestRate: items.length ? longest.length / items.length : 0, topTwoRate: multi.length ? topTwo.length / multi.length : 0,
    };
  }
  return out;
}

/** Prompts that promise the inputs are left alone (shared with tools/validate.mjs and tools/mutate.mjs). */
export const NO_MUTATE_PROMPT = /\b(?:do not|don't|never|must not|without|no)\s+mutat\w*|\b(?:do not|don't|never|must not|without)\s+(?:modify\w*|chang\w*)\s+(?:the |its |any |either )?(?:input|argument|array|list|original|caller|object|state|rows|items|cart|todos)\w*|\binputs? (?:is |are |stays? |remains? |left )?(?:untouched|unchanged|unmodified|intact)\b|\bnew (?:array|object|list)\b|\bimmutabl\w*|\bnon-?mutating\b|\b(?:leaves?|leaving|keeps?|keeping) (?:the )?(?:input|original|argument)s? (?:array |object )?(?:untouched|unchanged|intact)\b/i;

/** Worked-example checkpoints with only two options (coin flips): ids like `<exercise id>#<step>`. */
export function twoOptionCheckpoints(course) {
  return choiceItems(course).filter((item) => item.kind === 'checkpoint' && item.options.length === 2).map((item) => item.id);
}

/** Human-readable problems for a course, empty when within limits. */
export function tellProblems(course) {
  const tells = courseTells(course);
  const problems = [];
  const pct = (x) => `${Math.round(100 * x)}%`;
  for (const [kind, limits] of Object.entries(TELL_LIMITS)) {
    const t = tells[kind];
    if (t.n >= 5 && t.longestRate > limits.longest)
      problems.push(`${course.id}: ${t.longest.length}/${t.n} ${kind}s (${pct(t.longestRate)}) have the correct option strictly longest (limit ${pct(limits.longest)}): ${t.longest.slice(0, 8).join(', ')}${t.longest.length > 8 ? `, … ${t.longest.length - 8} more` : ''}`);
    if (limits.topTwo !== null && t.multi >= 5 && t.topTwoRate > limits.topTwo)
      problems.push(`${course.id}: ${t.topTwo.length}/${t.multi} ${kind}s with 4+ options (${pct(t.topTwoRate)}) have the correct option among the two longest (limit ${pct(limits.topTwo)})`);
    if (t.n >= LOW_TELL.minItems && t.longestRate < LOW_TELL.longest)
      problems.push(`${course.id}: LOW: only ${t.longest.length}/${t.n} ${kind}s (${pct(t.longestRate)}) have the correct option strictly longest (at least ${pct(LOW_TELL.longest)}); "never pick the longest" beats chance, so let some correct answers be the longest`);
  }
  return problems;
}

/** { over, low }: which side of the limits a course's tells fall on (the CLI's OVER and LOW flags). */
export function tellFlags(course) {
  const problems = tellProblems(course);
  return { over: problems.some((p) => !p.includes(': LOW: ')), low: problems.some((p) => p.includes(': LOW: ')) };
}

// ---- CLI report ----
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const only = args.includes('--course') ? args[args.indexOf('--course') + 1] : null;
  const list = args.includes('--list');
  const dir = path.resolve('content/build');
  const rows = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json') && (!only || f === `${only}.json`)).sort()) {
    const course = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const t = courseTells(course);
    rows.push({ course, t, ...tellFlags(course) });
  }
  rows.sort((a, b) => a.course.order - b.course.order);
  const pct = (x, n) => (n ? `${String(Math.round(100 * x)).padStart(3)}%` : '   -');
  console.log('order course                          quizzes longest top2 | checkpoints longest 2-opt');
  for (const { course, t, over, low } of rows)
    console.log(`${String(course.order).padStart(5)} ${course.id.padEnd(31)} ${String(t.quiz.n).padStart(7)} ${pct(t.quiz.longestRate, t.quiz.n)} ${pct(t.quiz.topTwoRate, t.quiz.multi)} | ${String(t.checkpoint.n).padStart(11)} ${pct(t.checkpoint.longestRate, t.checkpoint.n)} ${String(t.checkpoint.twoOption).padStart(5)}${over ? '  OVER' : ''}${low ? '  LOW' : ''}`);
  const over = rows.filter((row) => row.over);
  const low = rows.filter((row) => row.low);
  console.log(`\n${over.length} of ${rows.length} courses over the limits (quiz longest ${TELL_LIMITS.quiz.longest * 100}%, quiz top-two ${TELL_LIMITS.quiz.topTwo * 100}%, checkpoint longest ${TELL_LIMITS.checkpoint.longest * 100}%).`);
  console.log(`${low.length} of ${rows.length} courses LOW (correct option strictly longest in under ${LOW_TELL.longest * 100}% of ${LOW_TELL.minItems}+ items of a kind).`);
  if (list) for (const { course, t } of over) {
    console.log(`\n## ${course.id}`);
    for (const id of new Set([...t.quiz.longest, ...t.quiz.topTwo, ...t.checkpoint.longest])) console.log(id);
  }
  if (list) for (const { course, t } of low) {
    console.log(`\n## ${course.id} (LOW: let some correct answers be the longest option; correct-and-longest now)`);
    for (const id of new Set([...t.quiz.longest, ...t.checkpoint.longest])) console.log(id);
  }
}
