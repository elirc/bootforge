import { retrieve, lesson, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';

// ---------- Lesson: warmup-bridge ----------
// Re-tests async error handling (Asynchronous JavaScript) and data shaping
// (Arrays & Objects) before this course builds error layers and validators on top.

const warmupLesson = lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
## What you should already have

This course is about failure: throwing early, catching in the right place, and turning messy input into trustworthy data. It leans on two earlier skill sets:

- **Async error handling** (from *Asynchronous JavaScript*): a rejected promise is the async form of a thrown error. \`await\` inside \`try\` turns a rejection back into a catchable exception, and \`Promise.allSettled\` collects successes and failures without letting one failure discard the rest.
- **Data shaping** (from *Arrays & Objects*): \`map\`, \`filter\`, and \`reduce\` build summaries such as counts, totals, and groups from arrays of records without mutating the input.

Validators in this course do both at once. They check every record, collect the failures, and reshape the rest into a report.

### Worked example

~~~js
async function loadAll(ids, fetchOne) {
  const settled = await Promise.allSettled(ids.map(fetchOne)); // 1. never rejects
  return settled.reduce(
    (acc, r, i) => {                                           // 2. shape into one report
      if (r.status === 'fulfilled') acc.found.push(r.value);
      else acc.failed.push(ids[i]);                            // 3. keep WHICH id failed
      return acc;
    },
    { found: [], failed: [] }
  );
}
~~~

Line 1 starts every fetch in parallel and waits for all of them, recording each outcome instead of stopping at the first rejection. Line 2 folds the outcomes into a single object. Line 3 matters: \`allSettled\` keeps input order, so the index \`i\` tells you which id failed, which a useful error report needs.

### Common mistakes

- **\`return promise\` inside \`try\` without \`await\`:** the rejection escapes the \`catch\`. Use \`return await promise\` when you mean to handle it here.
- **Mutating inside \`reduce\` callbacks on shared objects:** start from a fresh accumulator every call, as above.
- **Catching and discarding:** an empty \`catch {}\` turns a bug into a silent wrong answer. Every catch should recover, translate, or rethrow.
`,
  [
    quiz({
      slug: 'quiz-await-in-try',
      title: 'Catching a rejection',
      prompt: 'Inside an async function, which version lets the surrounding `catch` handle a rejection from `loadUser()`?',
      options: [
        'try { return loadUser(); } catch (e) { ... }',
        'try { return await loadUser(); } catch (e) { ... }',
        'try { loadUser(); } catch (e) { ... }',
        'All three behave the same',
      ],
      answer: 1,
      skills: ['error-handling', 'async-control-flow'],
      hints: ['The catch only sees errors that happen while the try block is still running.'],
      explanation:
        'Only `return await` suspends inside the `try` block, so the rejection is rethrown there and the `catch` runs. Returning the bare promise leaves the `try` immediately and the caller receives the rejection. Calling without awaiting or returning leaves the rejection unhandled.',
    }),
    outputEx({
      slug: 'output-async-catch',
      title: 'Where does the error surface?',
      code: code`
        async function risky() {
          throw new Error('boom');
        }
        risky()
          .then(() => console.log('never'))
          .catch((err) => console.log('caught: ' + err.message));
        console.log('sync done');
      `,
      skills: ['error-handling', 'async-control-flow'],
      hints: ['Throwing inside an async function rejects the promise it returns; handlers run as microtasks.'],
      explanation:
        'The throw inside `risky` does not escape synchronously. It rejects the returned promise. The `.then` handler is skipped and the `.catch` handler runs, but only after the synchronous `console.log` finishes, so "sync done" prints first.',
    }),
    outputEx({
      slug: 'output-reduce-group',
      title: 'Grouping with reduce',
      code: code`
        const tickets = [
          { id: 1, status: 'open' },
          { id: 2, status: 'closed' },
          { id: 3, status: 'open' },
        ];
        const counts = tickets.reduce((acc, t) => {
          acc[t.status] = (acc[t.status] ?? 0) + 1;
          return acc;
        }, {});
        console.log(JSON.stringify(counts));
      `,
      skills: ['data-transformation'],
      hints: ['Keys appear in the order they are first assigned.'],
      explanation:
        'The accumulator starts as `{}`. Each ticket bumps the counter for its status, using `?? 0` to initialise missing keys. "open" is added first, so it comes first in the JSON, with a count of 2.',
    }),
    fnEx({
      slug: 'group-ids-by-status',
      title: 'Group ids by status',
      difficulty: 2,
      prompt:
        'Export `groupIdsByStatus(records)` where each record is `{ id, status }`. Return an object mapping each status to the array of ids with that status, in input order. An empty array returns `{}`.',
      fn: 'groupIdsByStatus',
      starter: 'export function groupIdsByStatus(records) {\n  // your code here\n}\n',
      solution: code`
        export function groupIdsByStatus(records) {
          const out = {};
          for (const r of records) {
            if (!out[r.status]) out[r.status] = [];
            out[r.status].push(r.id);
          }
          return out;
        }
      `,
      cases: [
        { args: [[{ id: 1, status: 'paid' }, { id: 2, status: 'due' }, { id: 3, status: 'paid' }]], expect: { paid: [1, 3], due: [2] } },
        { args: [[]], expect: {} },
        { args: [[{ id: 'a', status: 'x' }]], expect: { x: ['a'] } },
      ],
      skills: ['data-transformation'],
      hints: ['Start from an empty object.', 'Create the array the first time you see a status, then push into it.'],
      explanation:
        'Grouping means one pass, a lookup by key, and creating the bucket on first sight. The same shape reappears in this course when validation errors are grouped by field, and when `countByCode` tallies errors by code.',
    }),
    codeEx({
      slug: 'load-or-default',
      title: 'Async fallback on failure',
      difficulty: 2,
      prompt: code`
        Export async \`loadOrDefault(load, fallback)\`: await \`load()\` (an async function taking no arguments) and return its value.
        If it rejects, return \`fallback\` instead. A successful \`load\` must be called exactly once.
      `,
      starter: 'export async function loadOrDefault(load, fallback) {\n  // your code here\n}\n',
      solution: code`
        export async function loadOrDefault(load, fallback) {
          try {
            return await load();
          } catch {
            return fallback;
          }
        }
      `,
      tests: [
        { name: 'returns the loaded value', code: "assert.equal(typeof mod.loadOrDefault, 'function', 'export a function named loadOrDefault'); let calls = 0; const v = await mod.loadOrDefault(async () => { calls++; return 'data'; }, 'fallback'); assert.equal(v, 'data'); assert.equal(calls, 1);" },
        { name: 'falls back on rejection', code: "const v = await mod.loadOrDefault(async () => { throw new Error('down'); }, 'fallback'); assert.equal(v, 'fallback');" },
        { name: 'falsy success values are kept', code: "assert.equal(await mod.loadOrDefault(async () => 0, 99), 0); assert.equal(await mod.loadOrDefault(async () => '', 'x'), '');" },
      ],
      skills: ['error-handling', 'async-control-flow'],
      hints: ['Wrap the call in try/catch.', 'Use `return await load()` so the rejection is caught here instead of escaping.'],
      explanation:
        '`return await` keeps the function suspended inside `try` until `load()` settles, so a rejection lands in `catch`. Checking for failure with try/catch instead of truthiness keeps legitimate falsy values like `0` and `\'\'`, a distinction this course returns to when it compares `??` with `||`.',
    }),
    pureFnEx({
      slug: 'summarize-orders',
      title: 'Shape an order summary',
      difficulty: 2,
      prompt:
        'Export `summarizeOrders(orders)` where each order is `{ customer, cents }`. Return `{ count, totalCents, customers }`: the number of orders, the sum of cents, and the UNIQUE customer names sorted alphabetically. Do not mutate the input.',
      fn: 'summarizeOrders',
      starter: 'export function summarizeOrders(orders) {\n  // your code here\n}\n',
      solution: code`
        export function summarizeOrders(orders) {
          const totalCents = orders.reduce((sum, o) => sum + o.cents, 0);
          const customers = [...new Set(orders.map((o) => o.customer))].sort();
          return { count: orders.length, totalCents, customers };
        }
      `,
      cases: [
        { args: [[{ customer: 'kim', cents: 500 }, { customer: 'ada', cents: 250 }, { customer: 'kim', cents: 100 }]], expect: { count: 3, totalCents: 850, customers: ['ada', 'kim'] } },
        { args: [[]], expect: { count: 0, totalCents: 0, customers: [] } },
        { args: [[{ customer: 'zed', cents: 1 }]], expect: { count: 1, totalCents: 1, customers: ['zed'] } },
      ],
      skills: ['data-transformation'],
      hints: ['reduce for the total; map + Set for unique names.', 'Spread the Set into an array before sorting.'],
      explanation:
        'Each field comes from a different array operation: `length` for the count, `reduce` for the total, and `map` followed by a `Set` for the unique customers. Sorting the new array leaves the input untouched. Report-shaped return values like this are what the validation lessons produce from lists of results.',
    }),
    quiz({
      slug: 'quiz-allsettled-for-reports',
      title: 'Collecting every failure',
      difficulty: 2,
      prompt: 'You validate 50 uploaded rows with an async check each and must report EVERY failing row, not just the first. Which combinator fits?',
      options: ['Promise.all', 'Promise.race', 'Promise.allSettled', 'Promise.any'],
      answer: 2,
      skills: ['async-control-flow', 'error-handling'],
      hints: ['Which one never rejects and records each outcome?'],
      explanation:
        '`Promise.allSettled` waits for every promise and returns one `{ status, value | reason }` record per input, in order. `Promise.all` rejects at the first failure and discards the rest, `race` stops at the first settlement, and `any` looks for a success. Collecting all errors, as the validation lesson does, needs the full picture.',
    }),
  ]
);

// Every warm-up item retrieves a key idea of an earlier course (owner rule, opus55review/r2/rv-reinforce-a.md 4.8).
// The core items keep their place in the warm-up core; the rest are optional.
const RETRIEVES = {
  'quiz-await-in-try': 'async-js/foundations/await-inside-try',
  'output-async-catch': 'async-js/foundations/return-in-then',
  'output-reduce-group': 'arrays-objects/data-shaping/index-by-id',
  'group-ids-by-status': 'arrays-objects/data-shaping/index-by-id',
  'load-or-default': 'async-js/foundations/await-inside-try',
  'summarize-orders': 'js-fundamentals/control-flow/single-pass-accumulators',
  'quiz-allsettled-for-reports': 'async-js/patterns/pick-the-combinator'
};
const CORE = new Set(['quiz-await-in-try','group-ids-by-status','summarize-orders']);
export default {
  ...warmupLesson,
  exercises: warmupLesson.exercises.map((ex) => {
    if (!RETRIEVES[ex.id]) throw new Error(`warm-up item ${ex.id} has no key idea to retrieve`);
    return retrieve(RETRIEVES[ex.id], CORE.has(ex.id) ? { ...ex, tier: 'core' } : ex);
  }),
};
