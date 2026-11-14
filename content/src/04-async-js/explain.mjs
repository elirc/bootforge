import { writtenEx } from '../_lib.mjs';

// ---------- Explain-back items (wave 15 core template) ----------
// One short written item per core lesson: the learner explains the mechanism in 2–3 sentences and checks the
// answer against the rubric. Each is marked core, so the lesson's derived core shrinks to keep it at five items.

const explain = ({ slug, title, prompt, rubric, solution, hint, explanation, skills = ['async-control-flow'] }) =>
  writtenEx({
    slug,
    title,
    prompt,
    rubric,
    solution,
    difficulty: 2,
    tier: 'core',
    skills,
    hints: [hint],
    explanation,
  });

export const EXPLAIN = {
  'the-event-loop': explain({
    slug: 'explain-microtasks-first',
    title: 'Explain it: promise before timer',
    prompt: 'In 2–3 sentences, explain why `Promise.resolve().then(a)` runs before `setTimeout(b, 0)`, even when the timer was scheduled first.',
    rubric: [
      { id: 'two-queues', label: 'Names the two queues: promise reactions are microtasks, timer callbacks are macrotasks.' },
      { id: 'drain-order', label: 'States that the loop drains every microtask before it takes the next macrotask.' },
      { id: 'sync-first', label: 'Says both callbacks wait until the current synchronous code has finished.' },
    ],
    solution:
      'Both callbacks wait for the current synchronous code to finish. Then the event loop drains the whole microtask queue, where promise reactions go, before it takes the next macrotask, which is where the timer callback sits. So `a` runs first even though the timer was scheduled earlier.',
    hint: 'Which queue does each callback join, and which queue is emptied first?',
    explanation:
      'The 0 in `setTimeout(fn, 0)` is a minimum delay, not a promise to run next. Being able to say "microtasks drain before the next macrotask" in one sentence is what lets you predict every ordering puzzle in this lesson.',
  }),
  'callbacks-to-promises': explain({
    slug: 'explain-promisify',
    title: 'Explain it: promisifying a callback API',
    prompt: 'In 2–3 sentences, explain what promisifying `readFile(path, callback)` does, and why callers prefer the promise version.',
    rubric: [
      { id: 'wrap-map', label: 'Wraps the call in `new Promise` and maps the error-first argument to `reject`, the data to `resolve`.' },
      { id: 'settle-once', label: 'Mentions that the promise settles exactly once.' },
      { id: 'caller-benefit', label: 'Says callers can `await` it with try/catch (or chain it) instead of nesting callbacks and checking `err` by hand.' },
    ],
    solution:
      'Promisifying wraps the call in `new Promise`, passing a callback that calls `reject(err)` when the error-first argument is set and `resolve(data)` otherwise. The promise settles exactly once, and callers can `await` it inside try/catch instead of nesting callbacks and checking `err` by hand.',
    hint: 'What does the wrapper do with the two arguments of an error-first callback?',
    explanation:
      'Every promisify helper, including Node\'s `util.promisify`, is this one mapping. Once a callback API is wrapped, the rest of the course (chaining, await, combinators) applies to it.',
  }),
  'promise-chaining': explain({
    slug: 'explain-then-returns',
    title: 'Explain it: the missing return',
    prompt: 'In 2–3 sentences, explain why forgetting `return` inside a `.then` callback breaks the next step of the chain.',
    rubric: [
      { id: 'new-promise', label: 'States that each `.then` returns a new promise settled with whatever its callback returns.' },
      { id: 'undefined-early', label: 'Says that without `return` the next step runs at once with `undefined` instead of waiting.' },
      { id: 'lost-rejection', label: 'Notes that a rejection of the inner promise no longer reaches the chain\'s `.catch`.' },
    ],
    solution:
      'Each `.then` returns a new promise that settles with whatever its callback returns. Without `return`, the callback returns `undefined`, so the next step runs at once with `undefined` instead of waiting for the inner promise, and a rejection of that inner promise never reaches the chain\'s `.catch`.',
    hint: 'What value does a callback without `return` hand to the next `.then`?',
    explanation:
      'The chain only waits for promises it can see, and it sees exactly what each callback returns. That is why "add the return" fixes both the ordering bug and the swallowed error at once.',
  }),
  'async-await': explain({
    slug: 'explain-return-await',
    title: 'Explain it: return vs return await',
    prompt: 'In 2–3 sentences, explain when `return await p` behaves differently from `return p` inside an async function.',
    rubric: [
      { id: 'inside-try', label: 'Says the difference only matters inside `try` (or with a `finally`).' },
      { id: 'catch-sees', label: 'Explains that `return await` keeps the function in the try until `p` settles, so its `catch` sees the rejection.' },
      { id: 'caller-gets', label: 'Explains that plain `return p` hands the unsettled promise to the caller, who gets the rejection instead.' },
    ],
    solution:
      'They differ only inside `try`. With `return await p`, the function waits for `p` while still inside the `try`, so a rejection lands in its `catch` or `finally`. With `return p`, the promise leaves the function unsettled and the rejection goes straight to the caller. Outside a try block the two behave the same.',
    hint: 'Where is the function suspended when `p` rejects, in each version?',
    explanation:
      'This is the most common "my catch never runs" bug in async code. The rule is short: inside try, return await; elsewhere it makes no difference.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  'parallel-vs-sequential': explain({
    slug: 'explain-when-parallel',
    title: 'Explain it: one by one or all at once',
    prompt: 'In 2–3 sentences, explain how you decide between awaiting calls one by one and using `Promise.all`, and what each choice costs.',
    rubric: [
      { id: 'dependency', label: 'Decides by dependency: sequential when a call needs the previous result, or the resource forbids concurrent calls.' },
      { id: 'sum-vs-max', label: 'States the cost: sequential takes the sum of the delays, `Promise.all` about the slowest one.' },
      { id: 'all-semantics', label: 'Mentions that `Promise.all` keeps input order and rejects as soon as one call fails.' },
    ],
    solution:
      'If a call needs the previous call\'s result, or the resource cannot take concurrent requests, await them one by one and pay the sum of the delays. Independent calls go into `Promise.all`, which takes about as long as the slowest call, returns results in input order and rejects as soon as one call fails.',
    hint: 'Ask what each call needs before it can start.',
    explanation:
      'The decision is about data flow and the resource, never about how many calls there are. Saying the cost as "sum versus max" makes the trade-off concrete in a code review.',
  }),
  'error-handling-async': explain({
    slug: 'explain-unawaited-catch',
    title: 'Explain it: the catch that never runs',
    prompt: 'In 2–3 sentences, explain why `try { save(row); } catch (err) { ... }` does not catch a failed save when `save` is async.',
    rubric: [
      { id: 'returns-pending', label: 'Says `save(row)` returns a pending promise immediately, so the try block finishes before anything fails.' },
      { id: 'later-outside', label: 'Says the rejection happens later, outside the try, and becomes an unhandled rejection.' },
      { id: 'fix-await', label: 'Gives the fix: `await save(row)` inside the try.' },
    ],
    solution:
      'Without `await`, `save(row)` returns a pending promise immediately and the `try` block finishes before anything fails. The rejection happens later, outside the try, so the `catch` never runs and the error becomes an unhandled rejection. Adding `await` keeps the function inside the try until the promise settles.',
    hint: 'When does the try block end, and when does the promise reject?',
    explanation:
      'try/catch only sees what happens while the function is inside the block. `await` is what keeps it there, which is also why `return await` matters inside try.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  combinators: explain({
    slug: 'explain-pick-combinator',
    title: 'Explain it: picking a combinator',
    prompt: 'In 2–3 sentences, explain when you would use `Promise.allSettled` instead of `Promise.all`, and when `Promise.any` instead of `Promise.race`.',
    rubric: [
      { id: 'allsettled-when', label: 'allSettled: partial failure is acceptable and every outcome is needed (independent widgets, a report of failures).' },
      { id: 'any-when', label: 'any: the first success wins and failures can be ignored (mirrors, replicas).' },
      { id: 'race-when', label: 'race settles on the first outcome, rejection included, which suits timeouts.' },
    ],
    solution:
      'Use `allSettled` when partial failure is acceptable and you need every outcome, such as a dashboard whose widgets load independently; `all` is for all-or-nothing work. Use `any` when you want the first success and can ignore failures, such as mirrors; `race` settles on the first outcome, failure included, which suits timeouts.',
    hint: 'For each pair, ask what should happen when one input rejects.',
    explanation:
      'All four combinators differ only in how they treat a rejection. Naming a real situation for each is the quickest way to stop reaching for `Promise.all` by habit.',
  }),
  'async-utilities': explain({
    slug: 'explain-retry-factory',
    title: 'Explain it: why retry takes a function',
    prompt: 'In 2–3 sentences, explain why `retry` takes a function instead of a promise, and why real retries wait between attempts.',
    rubric: [
      { id: 'settles-once', label: 'Says a promise settles once, so re-awaiting it replays the same failure.' },
      { id: 'fresh-attempt', label: 'Says calling the function again is what starts a fresh attempt.' },
      { id: 'backoff-why', label: 'Explains the wait: it gives a struggling service time to recover instead of every client hitting it at once.' },
    ],
    solution:
      'A promise settles once, so re-awaiting a rejected promise just replays the same failure; only calling the function again starts a fresh attempt. Waiting between attempts, ideally longer each time, gives a struggling service room to recover instead of hitting it again with every client at once.',
    hint: 'Can a rejected promise ever become fulfilled?',
    explanation:
      'A function is a recipe for a new attempt; a promise is one attempt\'s outcome. Backoff is the second half of the same idea: retries are load, so space them out.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  'await-pitfalls': explain({
    slug: 'explain-foreach-async',
    title: 'Explain it: forEach with an async callback',
    prompt: 'In 2–3 sentences, explain why `rows.forEach(async (row) => { await save(row); })` is a bug, and name two correct replacements.',
    rubric: [
      { id: 'discards', label: 'Says `forEach` discards the promise each callback returns, so nothing waits for the saves.' },
      { id: 'consequences', label: 'Names a consequence: the function returns early, or a failed save becomes an unhandled rejection.' },
      { id: 'replacements', label: 'Gives both replacements: `for...of` with `await`, and `await Promise.all(rows.map(...))`.' },
    ],
    solution:
      '`forEach` calls the async callback and discards the promise it returns, so nothing waits for the saves: the function returns early and a failed save becomes an unhandled rejection. Use `for...of` with `await` to save rows one at a time, or `await Promise.all(rows.map(save))` to save them in parallel.',
    hint: 'What does `forEach` do with the value its callback returns?',
    explanation:
      'The same reasoning covers `filter`, `some` and `reduce` with async callbacks: an array method that ignores or tests the callback\'s return value cannot wait for a promise.',
  }),
  cancellation: explain({
    slug: 'explain-abort-signal',
    title: 'Explain it: AbortSignal versus a race',
    prompt: 'In 2–3 sentences, explain what passing an `AbortSignal` gives you that a `Promise.race` timeout does not, and how you combine a user cancel with a deadline.',
    rubric: [
      { id: 'race-keeps-running', label: 'Says a race only stops waiting: the losing request keeps running.' },
      { id: 'signal-stops-work', label: 'Says an AbortSignal passed to fetch, timers or streams stops the work itself and rejects with AbortError or TimeoutError.' },
      { id: 'any-combines', label: 'Combines both with `AbortSignal.any([controller.signal, AbortSignal.timeout(ms)])`.' },
    ],
    solution:
      'Racing only stops waiting; the losing request keeps running. Passing an `AbortSignal` to fetch, timers or streams stops the work itself and rejects with an AbortError or TimeoutError. To stop on either a user cancel or a deadline, pass `AbortSignal.any([controller.signal, AbortSignal.timeout(ms)])`.',
    hint: 'What happens to the slow request after the race has settled?',
    explanation:
      'Cancellation is a contract between the caller and the I/O: the signal travels down to whatever does the work. Every modern Node and browser API that waits on something accepts one.',
  }),
};

/** The lesson with its explain-back appended. */
export function withExplain(lesson) {
  const item = EXPLAIN[lesson.id];
  if (!item) throw new Error(`no explain-back for ${lesson.id}`);
  return { ...lesson, exercises: [...lesson.exercises, item] };
}
