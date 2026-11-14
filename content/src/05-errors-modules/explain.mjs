import { writtenEx } from '../_lib.mjs';

// ---------- Explain-back items (wave 15 core template) ----------
// One short written item per core lesson, marked core: the learner explains the idea in 2–3 sentences and checks
// the answer against the rubric.

const explain = ({ slug, title, prompt, rubric, solution, hint, explanation, skills = ['error-handling'] }) =>
  writtenEx({ slug, title, prompt, rubric, solution, difficulty: 2, tier: 'core', skills, hints: [hint], explanation });

export const EXPLAIN = {
  'throwing-and-catching': explain({
    slug: 'explain-catch-or-propagate',
    title: 'Explain it: catch here, or let it propagate?',
    prompt: 'In 2–3 sentences, explain how you decide whether a function should catch an error or let it propagate to its caller, and what `finally` is for.',
    rubric: [
      { id: 'can-act', label: 'Catch only where the code can do something useful: recover, retry, fall back, or add context and rethrow.' },
      { id: 'propagate', label: 'Otherwise let it propagate, so the caller that can decide sees the original failure.' },
      { id: 'finally-cleanup', label: '`finally` runs on success and failure alike, for cleanup such as releasing a lock or connection.' },
    ],
    solution:
      'Catch an error only where you can do something useful with it: recover, retry, fall back to a default, or add context and rethrow. Anywhere else, let it propagate so the caller that can decide sees the real failure. `finally` holds cleanup, such as releasing a connection, that must run whether the try succeeded or threw.',
    hint: 'What can this function actually do about the failure?',
    explanation:
      'A catch block that cannot act tends to log and swallow, which turns a loud bug into silent bad data. The useful question is never "can this throw?" but "who can handle it?".',
  }),
  'custom-errors': explain({
    slug: 'explain-custom-error-types',
    title: 'Explain it: why custom error classes',
    prompt: 'In 2–3 sentences, explain why a data layer throws `NotFoundError` and `ValidationError` instead of a plain `Error` with a descriptive message.',
    rubric: [
      { id: 'dispatch', label: 'Callers dispatch on the type (`instanceof`) or a stable `code`, not on message text.' },
      { id: 'messages-change', label: 'Messages are for humans and get reworded; matching on them breaks silently.' },
      { id: 'one-mapping', label: 'Mentions that one place can map each type to a response (404, 400, 500 for unknown errors).' },
    ],
    solution:
      'Callers can branch on the type with `instanceof`, or on a stable `code`, instead of parsing message text that someone will reword next month. That lets one boundary map each kind of failure to a response, for example not found to 404 and validation to 400, while anything unrecognised stays a 500.',
    hint: 'How would the caller tell "not found" from "invalid" if both were plain Errors?',
    explanation:
      'Error types are part of a module\'s API, just like its return values. The HTTP status numbers come back in the HTTP course; the idea that matters here is one mapping in one place, based on types rather than strings.',
  }),
  'error-causes': explain({
    slug: 'explain-wrap-with-cause',
    title: 'Explain it: wrapping with a cause',
    prompt: 'In 2–3 sentences, explain what `new Error(message, { cause: err })` keeps that `new Error(message + err.message)` loses, and where in a call stack you should wrap.',
    rubric: [
      { id: 'keeps-object', label: 'Keeps the original error object: its class, `code` and stack, reachable through `.cause`.' },
      { id: 'decisions', label: 'Gives a reason that matters: code upstream can still check the root cause (retry, instanceof), and logs show the chain.' },
      { id: 'where', label: 'Wraps once at a boundary that can add context, not in every function.' },
    ],
    solution:
      'With `{ cause: err }` the original error object stays reachable on `.cause`, with its class, `code` and stack, so a retry policy can still find `SQLITE_BUSY` and logs print the whole chain. Concatenation keeps only the words. Wrap once, at a boundary such as a repository, where you can say what you were trying to do.',
    hint: 'After concatenation, can anything upstream still read `code` from the original?',
    explanation:
      'A cause chain is cheap structured context. The two mistakes are opposite: concatenating (losing the original) and wrapping everywhere (burying it).',
  }),
  'validation-patterns': explain({
    slug: 'explain-throw-or-result',
    title: 'Explain it: throw or return a result?',
    prompt: 'In 2–3 sentences, explain when a validator should return `{ ok, error }` result objects and when throwing is the better choice.',
    rubric: [
      { id: 'expected-input', label: 'Results for expected, user-caused failures (form or request input) that the caller will handle.' },
      { id: 'collect-all', label: 'Mentions that results make it easy to collect every error and report them together.' },
      { id: 'throw-bugs', label: 'Throwing for unexpected failures or broken programmer assumptions, which should stop the operation.' },
    ],
    solution:
      'Return result objects for failures you expect, such as a user typing a bad email, because the caller will handle them and can collect every problem to show at once. Throw for failures that should stop the operation, such as a missing configuration value or a broken assumption in your own code, where no caller should simply carry on.',
    hint: 'Is the failure part of normal use, or a sign that something is broken?',
    explanation:
      'Both are tools for the same job with different defaults: a result has to be checked, an exception has to be caught. Picking per situation, and staying consistent within one module, is what keeps validation code readable.',
  }),
  'defensive-coding': explain({
    slug: 'explain-fail-fast-or-soft',
    title: 'Explain it: fail fast or fail soft?',
    prompt: 'In 2–3 sentences, explain why `requireFields` throws on missing data while `buildPagination` falls back to defaults for bad query strings.',
    rubric: [
      { id: 'who-controls', label: 'Names who controls the input: a URL is user-editable, so garbage there is routine.' },
      { id: 'fail-fast', label: 'Missing required data means a bug or a broken contract, so failing fast at the boundary surfaces it early.' },
      { id: 'safe-default', label: 'A safe default (page 1, limit 20, clamped) keeps the request working without hiding a real bug.' },
    ],
    solution:
      'Query strings are typed by users and edited by hand, so a bad `?page=abc` is routine and a safe default such as page 1 keeps the request working. Missing required fields mean the caller broke the contract, which is a bug, so failing fast at the boundary surfaces it where it happened instead of three layers later.',
    hint: 'Who produced the bad value, and is it a bug?',
    explanation:
      'Defensive code is a policy decision per input, not a reflex. The same toolbox (guards, clamps, defaults) serves both policies; choosing the wrong one either crashes on harmless typos or silently accepts broken data.',
    skills: ['crud-validation'],
  }),
  'esm-imports-exports': explain({
    slug: 'explain-module-boundaries',
    title: 'Explain it: what a module boundary buys you',
    prompt: 'In 2–3 sentences, explain what you gain by exporting only a module\'s public functions, and what "imports are live bindings evaluated once" means for module-level state.',
    rubric: [
      { id: 'small-api', label: 'Unexported helpers can change freely; every export is an API others may depend on.' },
      { id: 'evaluated-once', label: 'A module runs once per process, so its top-level state is shared by every importer.' },
      { id: 'live-view', label: 'Importers see the current value of an exported binding, not a copy, and cannot reassign it.' },
    ],
    solution:
      'Everything you do not export is private, so helpers can be renamed or rewritten without breaking anyone; each export is a promise you have to keep. A module is evaluated once per process, so its top-level state, like a cache or a registry, is shared by every importer, and they all see the current value of an exported binding rather than a copy.',
    hint: 'What happens to a top-level `const cache = new Map()` when three files import the module?',
    explanation:
      'These two facts explain most module behaviour you will meet: why a singleton database connection works, why tests can leak state through a shared module, and why a small export list makes refactoring safe.',
    skills: ['modules'],
  }),
};

/** The lesson with its explain-back appended. */
export function withExplain(lesson) {
  const item = EXPLAIN[lesson.id];
  if (!item) throw new Error(`no explain-back for ${lesson.id}`);
  return { ...lesson, exercises: [...lesson.exercises, item] };
}
