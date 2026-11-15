import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Asynchronous JavaScript: the whole course reviewed through the
// teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").

const ACF = 'async-control-flow';
const js = (src) => '```js\n' + src + '\n```';

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: the event loop, promises, chaining, \`async\`/\`await\`, parallel and sequential work, error handling, combinators, async utilities, and the patterns that keep services responsive. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Which runs first: a \`setTimeout(fn, 0)\` callback or a \`.then\` callback on an already-resolved promise?*

1. Commit to an answer first, for example "the timeout, because it was scheduled first".
2. Flip: the \`.then\` callback runs first. Promise callbacks are **microtasks**, and the event loop empties the whole microtask queue before it takes the next timer task.
3. You were wrong, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing words without a picture. For event-loop cards, picture the call stack, the microtask queue, and the task queue.
`, [
  flashcard({ slug: 'card-single-thread', front: 'JavaScript runs your code on one thread. How does it still handle many network requests at once?', back: 'The runtime (Node or the browser) does the waiting. Your code starts an operation, registers a callback or promise, and keeps going. When the result is ready, the event loop runs your callback.', explanation: 'Async code is not parallel JavaScript; it is JavaScript that does not sit idle while waiting on I/O.', skills: [ACF] }),
  flashcard({ slug: 'card-event-loop', front: 'What does the event loop do?', back: 'When the call stack is empty, it runs all queued microtasks, then takes the next task (such as a timer callback) from the task queue, and repeats.', explanation: 'Nothing async can interrupt running code. Callbacks only run once the current synchronous code has finished.', skills: [ACF] }),
  flashcard({ slug: 'card-micro-vs-macro', front: 'Name two sources of microtasks and two sources of tasks (macrotasks).', back: 'Microtasks: promise reactions (`.then`, `.catch`, code after `await`) and `queueMicrotask`. Tasks: `setTimeout`/`setInterval` callbacks and I/O callbacks.', explanation: 'The two queues have different priorities, which explains most "predict the output" puzzles in this course.', skills: [ACF] }),
  flashcard({ slug: 'card-microtasks-first', front: 'Which runs first: a `setTimeout(fn, 0)` callback or a `.then` callback on an already-resolved promise?', back: 'The `.then` callback. The microtask queue is emptied completely before the event loop takes the next task.', explanation: 'A zero-millisecond timeout still waits for every microtask, including microtasks queued by other microtasks.', skills: [ACF] }),
  flashcard({ slug: 'card-promise-states', front: 'What are the three states of a promise, and what does *settled* mean?', back: '**Pending**, **fulfilled** (with a value), or **rejected** (with a reason). *Settled* means fulfilled or rejected. A promise settles at most once.', explanation: 'Once settled, a promise never changes; later calls to `resolve` or `reject` are ignored.', skills: [ACF] }),
  flashcard({ slug: 'card-executor-sync', front: 'When does the function passed to `new Promise(...)` run?', back: 'Immediately and synchronously, during the `new Promise` call. Only the `.then` callbacks are deferred.', explanation: 'So `new Promise(() => console.log("A")); console.log("B")` prints A before B.', skills: [ACF] }),
  flashcard({ slug: 'card-executor-throw', front: 'What happens if the executor of `new Promise` throws synchronously?', back: 'The promise rejects with the thrown error. Throwing later, inside a `setTimeout` callback in the executor, is **not** caught this way; it becomes an uncaught exception.', explanation: 'Only synchronous throws in the executor are converted to rejections; deferred callbacks must call `reject` themselves.', skills: [ACF, 'error-handling'] }),
  flashcard({ slug: 'card-error-first', front: 'What is the *error-first callback* convention?', back: 'Node-style callbacks are called as `callback(err, value)`: `err` is `null` on success, or an Error on failure. Promisifying maps `err` to `reject` and `value` to `resolve`.', explanation: 'Knowing the convention lets you wrap any callback API in a promise with one generic `promisify`.', skills: [ACF] }),
  flashcard({ slug: 'card-then-new-promise', front: 'What does `.then(fn)` return?', back: 'A **new** promise that fulfills with whatever `fn` returns, or rejects if `fn` throws. If `fn` returns a promise, the new promise waits for it.', explanation: 'That is why chains work: each link produces the input for the next.', skills: [ACF] }),
  flashcard({ slug: 'card-forgot-return', front: 'In a chain, what does the next `.then` receive if the previous callback has a `{ }` body with no `return`?', back: '`undefined`. Any promise created inside the callback is not waited for either.', explanation: 'Forgetting `return` inside a block-bodied callback is the most common chaining bug.', skills: [ACF] }),
  flashcard({ slug: 'card-catch-recovers', front: 'What state is the chain in after a `.catch` handler returns a value?', back: 'Fulfilled. The value returned by the handler flows into the next `.then`, so `.catch` recovers unless it throws again.', explanation: 'Place `.catch` where you want recovery to happen; everything after it continues as success.', skills: [ACF, 'error-handling'] }),
  flashcard({ slug: 'card-finally', front: 'Does `.finally(fn)` change the value or error passing through it?', back: 'No. Its callback receives no arguments, and the original value or rejection passes through unchanged (unless `fn` itself throws).', explanation: 'Use `finally` for cleanup such as hiding a spinner, not for recovering from errors.', skills: [ACF] }),
  flashcard({ slug: 'card-async-returns', front: 'What does calling an `async` function always return?', back: 'A promise. A returned value becomes the fulfillment value; a thrown error becomes the rejection.', explanation: 'That is why `if (await isValid(x))` needs the `await`: without it you are testing a promise, which is always truthy.', skills: [ACF] }),
  flashcard({ slug: 'card-await-pauses', front: 'What exactly does `await` pause?', back: 'Only the current `async` function. The rest of the program, including other callbacks, keeps running while it waits.', explanation: 'The code after `await` resumes later as a microtask once the awaited promise settles.', skills: [ACF] }),
  flashcard({ slug: 'card-return-await', front: 'Inside `try { ... }`, why write `return await fn()` instead of `return fn()`?', back: 'With `return fn()`, the promise is returned before it settles, so a rejection skips this `catch`. `await` makes the rejection throw inside the `try`.', explanation: 'Outside a `try`, the two forms behave the same; inside one, only `return await` lets the `catch` handle the failure.', skills: [ACF, 'error-handling'] }),
  flashcard({ slug: 'card-seq-vs-par', front: 'How long do three independent 100 ms requests take with `await` in a loop, versus `Promise.all`?', back: 'About 300 ms in a loop (one after another) versus about 100 ms with `Promise.all` (all in flight together).', explanation: 'Start independent work first and await it together; keep the loop only when each step needs the previous result.', skills: [ACF] }),
  flashcard({ slug: 'card-async-foreach', front: 'Why does `items.forEach(async (item) => { await save(item); })` not wait for the saves?', back: '`forEach` ignores the promises its callback returns. Use `for...of` with `await` (sequential) or `await Promise.all(items.map(save))` (parallel).', explanation: 'Only constructs that look at the returned promises can wait for them.', skills: [ACF] }),
  flashcard({ slug: 'card-all-fail-fast', front: 'How does `Promise.all` behave when one input rejects?', back: 'It rejects immediately with that reason. The other operations keep running, but their results are discarded.', explanation: 'Use `Promise.allSettled` when you want every outcome, including the failures.', skills: [ACF, 'error-handling'] }),
  flashcard({ slug: 'card-allsettled-shape', front: 'What does `Promise.allSettled` resolve to?', back: 'An array of records, one per input in input order: `{ status: "fulfilled", value }` or `{ status: "rejected", reason }`. It never rejects.', explanation: 'Index alignment lets you match each outcome back to the task that produced it.', skills: [ACF, 'error-handling'] }),
  flashcard({ slug: 'card-race-vs-any', front: 'What is the difference between `Promise.race` and `Promise.any`?', back: '`race` settles like the **first promise to settle**, success or failure. `any` fulfills with the **first success** and rejects (with an `AggregateError`) only if all fail.', explanation: 'Use `race` for timeouts, and `any` to take the first healthy mirror.', skills: [ACF] }),
  flashcard({ slug: 'card-timeout-no-cancel', front: 'When `Promise.race([work, timeout])` times out, does `work` stop?', back: 'No. A promise cannot be cancelled by racing it; the operation keeps running and its result is ignored. Real cancellation needs something like an `AbortController`.', explanation: 'Timeouts protect the caller from waiting; they do not free the resources the slow operation uses.', skills: [ACF, 'reliability'] }),
  flashcard({ slug: 'card-retry-fresh', front: 'Why must `retry` take a function `fn` rather than a promise?', back: 'A promise represents one operation that already started and settled. Retrying it just re-reads the same rejection. Calling `fn()` again starts a fresh attempt.', explanation: 'This is the "retrying a corpse" bug from the Async Utilities lesson.', skills: [ACF, 'reliability'] }),
  flashcard({ slug: 'card-map-limit', front: 'What is the difference between processing in batches and a worker pool (`mapLimit`)?', back: 'Batches wait for the slowest item in each batch before starting the next. A worker pool starts the next item as soon as **any** worker is free, so one slow item does not stall the rest.', explanation: 'Both cap concurrency, but the worker pool keeps all slots busy.', skills: [ACF] }),
  flashcard({ slug: 'card-coalesce', front: 'What is *request coalescing*?', back: 'When several callers ask for the same key while a request is already in flight, they all share that one promise instead of starting duplicates. The entry is removed once it settles.', explanation: 'Coalescing protects a database or API from a burst of identical requests, such as many users loading the same page.', skills: [ACF, 'caching'] }),
  flashcard({ slug: 'card-hedged', front: 'What is a *hedged request*?', back: 'If the first request has not answered after a short delay, send the same request to a second replica and use whichever answers first.', explanation: 'Hedging trims tail latency at the cost of some extra load, so it is only safe for idempotent reads.', skills: ['reliability', 'system-design'] }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
It isolates **program structure**: what is created first, what waits for what, and where errors are caught. You don't have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. In this course, distractors are usually the classic async slips: a missing \`await\`, \`forEach\` with an async callback, or calling \`resolve\` too early. Leave them out.

### Worked example

Goal: \`delay(ms)\` returns a promise that fulfills after \`ms\` milliseconds. Scrambled:

\`\`\`js
  });
function delay(ms) {
    setTimeout(resolve, ms);
}
  return new Promise((resolve) => {
\`\`\`

Reasoning: the signature comes first and its closing brace last. The function returns a new promise, so \`return new Promise(...)\` opens next. Inside the executor, schedule \`resolve\` with \`setTimeout\`, passing the function itself. Then the executor and the \`new Promise\` call close with \`});\`. A distractor such as \`setTimeout(resolve(), ms)\` would resolve right away.

### Common mistakes

- Ignoring indentation. It shows which callback a line belongs to.
- Choosing the line without \`await\`. Inside a \`try\` or before using a value, the \`await\` almost always matters.
- Putting the \`.catch\` before the step whose errors it should handle.
`, [
  parsonsEx({
    slug: 'parsons-delay', title: 'delay(ms)', difficulty: 1,
    prompt: 'Arrange the lines into `delay(ms)`, which returns a promise that fulfills after `ms` milliseconds.',
    lines: ['function delay(ms) {', '  return new Promise((resolve) => {', '    setTimeout(resolve, ms);', '  });', '}'],
    distractors: ['    setTimeout(resolve(), ms);'],
    hints: ['Pass `resolve` itself to the timer; do not call it.'],
    explanation: 'The timer receives the `resolve` function and calls it after `ms` milliseconds. `setTimeout(resolve(), ms)` (the distractor) calls `resolve` immediately, so the promise would fulfill without any delay.',
    skills: [ACF],
  }),
  parsonsEx({
    slug: 'parsons-promisify', title: 'Generic promisify',
    prompt: 'Arrange the lines into `promisify(fn)`, which turns a function taking an error-first callback into one that returns a promise.',
    lines: ['function promisify(fn) {', '  return (...args) => new Promise((resolve, reject) => {', '    fn(...args, (err, value) => {', '      if (err) reject(err);', '      else resolve(value);', '    });', '  });', '}'],
    distractors: ['      if (err) resolve(err);'],
    hints: ['The callback goes last, after the forwarded arguments.', 'An error must reject the promise.'],
    explanation: 'The wrapper forwards the caller\'s arguments and appends its own error-first callback. A non-null `err` rejects; otherwise the value resolves. Resolving with the error (the distractor) would make failures look like successes.',
    skills: [ACF, 'higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-safe-divide', title: 'Reject by rule', difficulty: 1,
    prompt: 'Arrange the lines into `safeDivide(a, b)`, which returns a promise that rejects for division by zero and fulfills with `a / b` otherwise.',
    lines: ['function safeDivide(a, b) {', '  return new Promise((resolve, reject) => {', '    if (b === 0) return reject(new Error("divide by zero"));', '    resolve(a / b);', '  });', '}'],
    hints: ['Check the bad case first and stop there.'],
    explanation: 'The guard rejects and returns, so the division line only runs for valid input. Returning after `reject` is not strictly required (a promise settles only once), but it makes the control flow obvious.',
    skills: [ACF, 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-chain', title: 'A chain with a fallback',
    prompt: 'Arrange the lines into `getUserName(id)`: fetch the user, take the name, uppercase it, and return `"UNKNOWN"` if any step fails.',
    lines: ['function getUserName(id) {', '  return fetchUser(id)', '    .then((user) => user.name)', '    .then((name) => name.toUpperCase())', '    .catch(() => "UNKNOWN");', '}'],
    distractors: ['    .then((user) => { user.name; })'],
    hints: ['The catch should cover every step before it.', 'A block-bodied arrow needs an explicit return.'],
    explanation: 'Each `.then` transforms the previous value, and the `.catch` at the end handles a failure in any earlier step. The distractor has a block body with no `return`, so the next step would receive `undefined`.',
    skills: [ACF, 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-load-config', title: 'Parse with a safety net',
    prompt: 'Arrange the lines into `loadConfig(read)`: await the text from `read()`, parse it as JSON, and return `{}` if reading or parsing fails.',
    lines: ['async function loadConfig(read) {', '  try {', '    const text = await read();', '    return JSON.parse(text);', '  } catch {', '    return {};', '  }', '}'],
    hints: ['Both the await and the parse belong inside `try`.'],
    explanation: 'Awaiting inside `try` turns a rejected read into a thrown error, and a bad `JSON.parse` throws too. The single `catch` handles both and returns the fallback.',
    skills: [ACF, 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-dependent', title: 'Dependent fetches',
    prompt: 'Arrange the lines into `getOrderSummary(userId, api)`: the orders lookup needs the user\'s `accountId`, so it must wait for the user.',
    lines: ['async function getOrderSummary(userId, api) {', '  const user = await api.getUser(userId);', '  const orders = await api.getOrders(user.accountId);', '  return { name: user.name, count: orders.length };', '}'],
    distractors: ['  const orders = api.getOrders(user.accountId);'],
    hints: ['Which value does the orders call need?', 'Without `await`, `orders` is a promise, and a promise has no `length`.'],
    explanation: 'The second call depends on the first result, so these awaits must run in sequence. Without `await` (the distractor), `orders.length` reads a property of a promise and gives `undefined`.',
    skills: [ACF],
  }),
  parsonsEx({
    slug: 'parsons-fetch-all', title: 'Parallel fetch',
    prompt: 'Arrange the lines into `fetchAll(ids, fetchItem)`: start every fetch at once, wait for all, and drop any `null` results.',
    lines: ['async function fetchAll(ids, fetchItem) {', '  const promises = ids.map((id) => fetchItem(id));', '  const items = await Promise.all(promises);', '  return items.filter(Boolean);', '}'],
    distractors: ['  const items = Promise.all(promises);'],
    hints: ['`map` starts every request before anything is awaited.'],
    explanation: '`map` starts every fetch right away and collects the promises; `Promise.all` waits for all of them together. Without `await` (the distractor), `items` is a promise and has no `filter` method.',
    skills: [ACF],
  }),
  parsonsEx({
    slug: 'parsons-in-order', title: 'Sequential saves',
    prompt: 'Arrange the lines into `saveInOrder(items, save)`: save each item **one at a time, in order**, and return the results.',
    lines: ['async function saveInOrder(items, save) {', '  const results = [];', '  for (const item of items) {', '    results.push(await save(item));', '  }', '  return results;', '}'],
    distractors: ['  items.forEach(async (item) => {'],
    hints: ['Which loop waits for an `await` inside its body?'],
    explanation: '`for...of` inside an async function pauses at each `await`, so saves happen one after another. `forEach` with an async callback (the distractor) starts them all at once and does not wait for any of them.',
    skills: [ACF],
  }),
  parsonsEx({
    slug: 'parsons-failure-report', title: 'Harvest the failures',
    prompt: 'Arrange the lines into `failureMessages(tasks)`: run every task (each is a function returning a promise), wait for all of them to settle, and return the error messages of the ones that failed.',
    lines: ['async function failureMessages(tasks) {', '  const outcomes = await Promise.allSettled(tasks.map((t) => t()));', '  return outcomes', '    .filter((o) => o.status === "rejected")', '    .map((o) => o.reason.message);', '}'],
    hints: ['Filter first, so only rejected records reach the map.'],
    explanation: '`allSettled` waits for every task and never rejects. Filtering on `status === "rejected"` keeps the failures, and only rejected records have a `reason` to read the message from.',
    skills: [ACF, 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-with-timeout', title: 'Timeout wrapper',
    prompt: 'Arrange the lines into `withTimeout(promise, ms)`: fulfill or reject like `promise`, but reject with `Error("timeout")` if it takes longer than `ms`.',
    lines: ['function withTimeout(promise, ms) {', '  const timer = new Promise((_, reject) => {', '    setTimeout(() => reject(new Error("timeout")), ms);', '  });', '  return Promise.race([promise, timer]);', '}'],
    distractors: ['  return Promise.all([promise, timer]);'],
    hints: ['Whichever settles first should win.'],
    explanation: 'The timer promise only ever rejects, after `ms`. `Promise.race` settles with whichever settles first. `Promise.all` (the distractor) would wait for both and always end up rejected by the timer.',
    skills: [ACF, 'reliability'],
  }),
  parsonsEx({
    slug: 'parsons-retry', title: 'retry(fn, attempts)',
    prompt: 'Arrange the lines into `retry(fn, attempts)`: call the async `fn` up to `attempts` times and return its first success. If the last attempt fails, throw its error.',
    lines: ['async function retry(fn, attempts) {', '  for (let i = 1; i <= attempts; i++) {', '    try {', '      return await fn();', '    } catch (err) {', '      if (i === attempts) throw err;', '    }', '  }', '}'],
    distractors: ['      return fn();'],
    hints: ['A rejection only reaches this `catch` if it is awaited inside the `try`.'],
    explanation: '`return await fn()` makes a rejection throw inside the `try`, so the loop can try again. Without `await` (the distractor), the promise is returned immediately and its rejection skips the `catch`, so there is never a second attempt.',
    skills: [ACF, 'reliability'],
  }),
  parsonsEx({
    slug: 'parsons-my-race', title: 'Implement race',
    prompt: 'Arrange the lines into `myRace(promises)`, which settles the same way as the first input to settle. Inputs may be plain values.',
    lines: ['function myRace(promises) {', '  return new Promise((resolve, reject) => {', '    for (const p of promises) {', '      Promise.resolve(p).then(resolve, reject);', '    }', '  });', '}'],
    hints: ['Every input is wired to the same resolve and reject.', 'A promise settles only once, so later calls are ignored.'],
    explanation: 'Each input is normalized with `Promise.resolve` and connected to the outer `resolve` and `reject`. The first one to settle wins; later calls do nothing because a promise can settle only once.',
    skills: [ACF],
  }),
  parsonsEx({
    slug: 'parsons-my-all', title: 'Implement Promise.all',
    prompt: 'Arrange the lines into `myAll(promises)` for a non-empty array. Results must be in **input order**, and the first rejection rejects the whole thing.',
    lines: ['function myAll(promises) {', '  return new Promise((resolve, reject) => {', '    let remaining = promises.length;', '    const results = new Array(remaining);', '    promises.forEach((p, i) => {', '      Promise.resolve(p).then((value) => {', '        results[i] = value;', '        if (--remaining === 0) resolve(results);', '      }, reject);', '    });', '  });', '}'],
    hints: ['Store each value at its own index before checking whether you are done.'],
    explanation: 'Writing `results[i]` keeps input order even when later inputs finish first. The counter tracks how many are still pending, and the outer promise resolves when it reaches zero. Passing `reject` as the second handler makes the first failure reject everything.',
    skills: [ACF],
  }),
  parsonsEx({
    slug: 'parsons-coalesce', title: 'Coalesce in-flight requests',
    prompt: 'Arrange the lines into `coalesce(fetchFn)`: concurrent calls with the same key share one in-flight promise, and the entry is removed once it settles.',
    lines: ['function coalesce(fetchFn) {', '  const inFlight = new Map();', '  return function (key) {', '    if (inFlight.has(key)) return inFlight.get(key);', '    const p = fetchFn(key).finally(() => inFlight.delete(key));', '    inFlight.set(key, p);', '    return p;', '  };', '}'],
    distractors: ['    const p = fetchFn(key);'],
    hints: ['Store the **promise**, not the awaited value, so later callers can share it.'],
    explanation: 'The shared promise is stored before anyone awaits it, so concurrent callers reuse it. `finally` removes the entry on success or failure, so the next call after it settles starts a fresh request. The distractor never removes the entry, so every later call would get the old result forever, even a failure.',
    skills: [ACF, 'caching'],
  }),
  parsonsEx({
    slug: 'parsons-poll', title: 'Poll until ready',
    prompt: 'Arrange the lines into `pollUntil(check, sleep, maxTries)`: call `check()` immediately, and if it is not ready, wait with `sleep(100)` before trying again. Return `true` when ready, or `false` after `maxTries` checks.',
    lines: ['async function pollUntil(check, sleep, maxTries) {', '  for (let i = 0; i < maxTries; i++) {', '    if (await check()) return true;', '    await sleep(100);', '  }', '  return false;', '}'],
    hints: ['The first check happens before any waiting.'],
    explanation: 'Checking first and sleeping after means a ready resource is detected at once, with no wasted delay. The injected `sleep` keeps tests fast, and the final `return false` runs only after every try failed.',
    skills: [ACF],
  }),
]);

// ---------------------------------------------------------------- fill in
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents. In async code those decisions are small but decisive: \`await\` or not, \`resolve\` or \`reject\`, \`race\` or \`any\`, \`"fulfilled"\` or \`"rejected"\`.

Type exactly what belongs in each blank. Extra spaces don't matter. Code blanks are case-sensitive; prose blanks are not.

### Worked example

\`\`\`js
async function firstName(api) {
  const user = ___ api.getUser();
  return user.name.split(" ")[0];
}
\`\`\`

\`api.getUser()\` returns a promise, and the next line reads \`user.name\`. A promise has no \`name\` property, so you need the fulfilled value: the blank is \`await\`. Without it, \`user.name\` is \`undefined\` and \`.split\` throws a TypeError.

### Common mistakes

- Typing a whole line when the blank is one token or a short expression.
- Mixing up the combinators. Ask: do I want every result, every outcome, the first to settle, or the first success?
- Misspelling status strings. \`allSettled\` uses exactly \`"fulfilled"\` and \`"rejected"\`.
`, [
  fillEx({
    slug: 'fill-executor-params', title: 'Executor parameters', difficulty: 1,
    prompt: 'Name the two executor parameters so the body makes sense.',
    template: 'const p = new Promise((___, ___) => {\n  if (Math.abs(-3) === 3) resolve("ok");\n  else reject(new Error("math is broken"));\n});',
    blanks: [['resolve'], ['reject']],
    hints: ['The body already calls both functions by name.'],
    explanation: 'The executor receives two functions: the first fulfills the promise, the second rejects it. Their names are up to you, but they must match how the body calls them.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-delay-value', title: 'delayValue', difficulty: 1,
    prompt: 'Complete `delayValue(v, ms)`, which fulfills with `v` after `ms` milliseconds.',
    template: 'function delayValue(v, ms) {\n  return new Promise((resolve) => {\n    setTimeout(() => ___, ms);\n  });\n}',
    blanks: [['resolve(v)']],
    hints: ['Wrap the call in an arrow so it runs later, with the value.'],
    explanation: 'The arrow delays the call: after `ms` milliseconds the timer runs `resolve(v)`, fulfilling the promise with `v`.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-defer', title: 'Defer work',
    prompt: 'Fill the two scheduling functions so `log` ends as `["sync", "micro", "macro"]`.',
    template: 'const log = [];\n___(() => log.push("macro"), 0);\n___(() => log.push("micro"));\nlog.push("sync");',
    blanks: [['setTimeout'], ['queueMicrotask']],
    hints: ['One function takes a delay argument; the other schedules a microtask directly.'],
    explanation: '`setTimeout` queues a task, and `queueMicrotask` queues a microtask. Synchronous code runs first, then every microtask, then the next task, so the order is sync, micro, macro.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-promisify-callback', title: 'Error-first callback',
    prompt: 'Complete the wrapper around a Node-style `readConfig(path, callback)` API.',
    template: 'function readConfigAsync(path) {\n  return new Promise((resolve, reject) => {\n    readConfig(path, (___, data) => {\n      if (err) ___(err);\n      else resolve(data);\n    });\n  });\n}',
    blanks: [['err'], ['reject']],
    hints: ['Error-first: which argument comes first?'],
    explanation: 'Node callbacks receive the error first and the data second. A truthy `err` must reject the promise; otherwise the data fulfills it.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-recover', title: 'Recover with a default', difficulty: 1,
    prompt: 'Complete the chain so a failed fetch produces `"guest"` and the spinner is hidden either way.',
    template: 'fetchUserName()\n  .___(() => "guest")\n  .___(() => hideSpinner());',
    blanks: [['catch'], ['finally']],
    hints: ['One method recovers from a rejection; the other runs on both outcomes without changing the value.'],
    explanation: '`.catch` turns a rejection into the fallback value `"guest"`. `.finally` runs after either outcome and passes the value through unchanged, which is right for cleanup.',
    skills: [ACF, 'error-handling'],
  }),
  fillEx({
    slug: 'fill-return-in-then', title: 'Keep the chain connected',
    prompt: 'Fill the blank so the second `.then` receives the user object, not `undefined`.',
    template: 'getUserId()\n  .then((id) => {\n    ___ fetchUser(id);\n  })\n  .then((user) => console.log(user.name));',
    blanks: [['return']],
    hints: ['A block-bodied arrow gives back nothing unless told to.'],
    explanation: 'Returning the promise from `fetchUser` makes the chain wait for it and pass its value to the next `.then`. Without `return`, the next step gets `undefined` immediately.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-async-await', title: 'async and await', difficulty: 1,
    prompt: 'Fill the keywords so this function can wait for the data.',
    template: '___ function loadTotal(api) {\n  const items = ___ api.getItems();\n  return items.reduce((sum, item) => sum + item.price, 0);\n}',
    blanks: [['async'], ['await']],
    hints: ['`await` is only allowed inside a function marked a certain way.'],
    explanation: '`async` lets the function use `await` and makes it return a promise. `await` pauses only this function until the items arrive.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-return-await', title: 'Catch an async failure',
    prompt: 'Fill the blank so a rejection from `fn()` is caught here and the fallback is returned.',
    template: 'async function withFallback(fn, fallback) {\n  try {\n    return ___ fn();\n  } catch {\n    return fallback;\n  }\n}',
    blanks: [['await']],
    hints: ['Without this keyword the promise leaves the `try` before it settles.'],
    explanation: '`return await fn()` waits inside the `try`, so a rejection throws there and the `catch` returns the fallback. A bare `return fn()` would hand back the rejecting promise and skip the `catch`.',
    skills: [ACF, 'error-handling'],
  }),
  fillEx({
    slug: 'fill-promise-all', title: 'Two independent fetches',
    prompt: 'Fill the blank so both requests run at the same time.',
    template: 'async function loadPage(api) {\n  const [user, posts] = await Promise.___([api.getUser(), api.getPosts()]);\n  return { user, posts };\n}',
    blanks: [['all']],
    hints: ['You need every result, in order, and you want to fail if either fails.'],
    explanation: 'Both calls start before anything is awaited, and `Promise.all` waits for both, returning results in input order for the destructuring.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-settled-values', title: 'Keep only the successes',
    prompt: 'Complete `successValues(outcomes)`, where `outcomes` comes from `Promise.allSettled`.',
    template: 'function successValues(outcomes) {\n  return outcomes\n    .filter((o) => o.status === ___)\n    .map((o) => o.___);\n}',
    blanks: [['"fulfilled"', "'fulfilled'"], ['value']],
    hints: ['Use the exact status string for success.', 'Fulfilled records carry a `value`; rejected ones carry a `reason`.'],
    explanation: '`allSettled` records have `status: "fulfilled"` with a `value`, or `status: "rejected"` with a `reason`. Filtering on the status first guarantees each mapped record has a `value`.',
    skills: [ACF, 'data-transformation'],
  }),
  fillEx({
    slug: 'fill-settled-reasons', title: 'Collect the reasons',
    prompt: 'Complete `failureReasons(outcomes)`, where `outcomes` comes from `Promise.allSettled`.',
    template: 'function failureReasons(outcomes) {\n  return outcomes\n    .filter((o) => o.status === ___)\n    .map((o) => o.___.message);\n}',
    blanks: [['"rejected"', "'rejected'"], ['reason']],
    hints: ['Rejected records use a different field name than fulfilled ones.'],
    explanation: 'Rejected records have `status: "rejected"` and store the error in `reason`. Reading `.message` from it gives a readable failure list.',
    skills: [ACF, 'error-handling'],
  }),
  fillEx({
    slug: 'fill-race-any', title: 'race or any',
    prompt: 'Fill each combinator: the first line enforces a deadline, the second takes the first mirror that succeeds.',
    template: 'const data = await Promise.___([fetchData(), rejectAfter(2000)]);\nconst file = await Promise.___([mirrorA(), mirrorB(), mirrorC()]);',
    blanks: [['race'], ['any']],
    hints: ['A timeout must win even when it is a rejection.', 'A failing mirror should be skipped, not fatal.'],
    explanation: '`race` settles with the first promise to settle, so the timeout rejection can win. `any` ignores failures and fulfills with the first success, rejecting only if every mirror fails.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-my-race', title: 'Normalize inputs',
    prompt: 'Complete `myRace` so plain values work as inputs too.',
    template: 'function myRace(items) {\n  return new Promise((resolve, reject) => {\n    for (const item of items) {\n      Promise.___(item).then(___, reject);\n    }\n  });\n}',
    blanks: [['resolve'], ['resolve']],
    hints: ['One static method wraps any value in a promise.', 'Success should settle the outer promise.'],
    explanation: '`Promise.resolve(item)` turns plain values and thenables into promises. Wiring each one\'s success to the outer `resolve` and failure to `reject` lets the first to settle decide the result.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-retry-fresh', title: 'Fresh attempts',
    prompt: 'Complete `retry` so every attempt starts a **new** operation.',
    template: 'async function retry(fn, attempts) {\n  for (let i = 1; i <= attempts; i++) {\n    try {\n      return await ___;\n    } catch (err) {\n      if (i === ___) throw err;\n    }\n  }\n}',
    blanks: [['fn()'], ['attempts']],
    hints: ['A settled promise cannot be re-run; a function can be called again.', 'Throw only after the final attempt.'],
    explanation: 'Calling `fn()` inside the loop starts a fresh operation each time. On the final attempt there is nothing left to try, so the error is re-thrown to the caller.',
    skills: [ACF, 'reliability'],
  }),
  fillEx({
    slug: 'fill-map-limit-claim', title: 'Worker pool claim',
    prompt: 'Complete the worker so each one claims the next unprocessed index.',
    template: 'async function mapLimit(items, limit, fn) {\n  const results = new Array(items.length);\n  let next = 0;\n  async function worker() {\n    while (next < items.length) {\n      const i = ___;\n      results[i] = await fn(items[i]);\n    }\n  }\n  const workers = Array.from({ length: Math.min(limit, items.length) }, worker);\n  await Promise.___(workers);\n  return results;\n}',
    blanks: [['next++', 'next ++'], ['all']],
    hints: ['Read the current index and advance the shared counter in one step.', 'Wait until every worker has finished.'],
    explanation: '`next++` returns the current index and advances the counter synchronously, so no two workers claim the same item. Awaiting `Promise.all(workers)` waits until every worker has drained the list.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-thenable', title: 'Detect a thenable',
    prompt: 'Complete `isThenable(value)`: true when `value` is an object or function with a callable `then` method.',
    template: 'function isThenable(value) {\n  return value !== null &&\n    (typeof value === "object" || typeof value === "function") &&\n    typeof value.___ === ___;\n}',
    blanks: [['then'], ['"function"', "'function'"]],
    hints: ['Promises are recognized by duck typing on one method.'],
    explanation: 'Anything with a callable `then` method is treated like a promise by `await` and `Promise.resolve`. Checking for null and the type first avoids errors on primitives.',
    skills: [ACF, 'type-narrowing'],
  }),
  fillEx({
    slug: 'fill-vocab-states', title: 'Promise vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A promise that has not finished yet is ___. A promise that finished successfully is ___. A promise that is either fulfilled or rejected is called ___.',
    blanks: [['pending'], ['fulfilled', 'resolved'], ['settled']],
    hints: ['The From Callbacks to Promises lesson names all three.'],
    explanation: 'Every promise starts pending and settles exactly once, either fulfilled with a value or rejected with a reason.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-vocab-loop', title: 'Event loop vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Promise callbacks are queued as ___. Timer callbacks are queued as tasks, also called ___. The event loop runs queued callbacks only when the call ___ is empty.',
    blanks: [['microtasks', 'microtask'], ['macrotasks', 'macrotask'], ['stack']],
    hints: ['Think about the two queues and what must be empty before either runs.'],
    explanation: 'Microtasks (promise reactions) run before the next macrotask (timers, I/O), and nothing queued runs until the current synchronous code has left the call stack.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-vocab-patterns', title: 'Pattern vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Awaiting requests one after another inside a loop is ___ execution. Starting them all and awaiting them together is ___ execution. Capping how many run at the same time is called limiting ___.',
    blanks: [['sequential', 'serial'], ['parallel', 'concurrent'], ['concurrency']],
    hints: ['The Parallel vs Sequential lesson and mapLimit use these words.'],
    explanation: 'Sequential work takes the sum of all durations, parallel work takes about the longest one, and a concurrency limit sits in between to protect the server you are calling.',
    skills: [ACF],
  }),
  fillEx({
    slug: 'fill-vocab-systems', title: 'Systems vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Sending a backup copy of a slow request to a second replica is a ___ request. Letting concurrent callers share one in-flight request for the same key is request ___. Requiring a majority of replicas to confirm a write is called a ___.',
    blanks: [['hedged'], ['coalescing', 'deduplication'], ['quorum']],
    hints: ['These come from the systems-view lesson of this course.'],
    explanation: 'Hedging trims tail latency, coalescing removes duplicate load, and a quorum write succeeds once a majority of replicas acknowledge it, even if some are slow or down.',
    skills: ['system-design', 'reliability'],
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves. Read the code, trace the timing in your head, and click the line that causes the bug. Some snippets have two faulty lines; the prompt says so.

Async bugs are usually about **when** something happens: a callback that runs too early, a promise nobody waits for, a rejection that escapes the \`try\` that was meant to catch it, results that arrive in a different order than expected.

### Worked example

\`\`\`js
async function saveAll(items, save) {
  items.forEach(async (item) => {
    await save(item);
  });
  return "done";
}
\`\`\`

Symptom: \`saveAll\` resolves to \`"done"\` before any save has finished, and a failed save becomes an unhandled rejection. Trace it: \`forEach\` calls the async callback for each item, gets back a promise each time, and throws those promises away. The function then returns immediately. The \`await\` on line 3 only pauses the inner callback. The bug is line 2: use \`for (const item of items)\` with \`await\`, or \`await Promise.all(items.map(save))\`.

### Common mistakes

- Clicking the line where the wrong value *shows up* instead of where the timing goes wrong.
- Assuming \`await\` inside a callback pauses the outer function. It only pauses the callback.
- Forgetting that a promise is always truthy, so \`if (somePromise)\` always passes.
`, [
  spotEx({
    slug: 'spot-resolve-called', title: 'No delay at all', difficulty: 1,
    prompt: '`await delay(1000)` resumes immediately instead of after one second. Click the buggy line.',
    code: code`
      function delay(ms) {
        return new Promise((resolve) => {
          setTimeout(resolve(), ms);
        });
      }`,
    bugLines: [3],
    hints: ['Is `resolve` passed to the timer, or called right now?'],
    explanation: '`resolve()` runs immediately and its return value (`undefined`) is passed to `setTimeout`. Pass the function itself: `setTimeout(resolve, ms)`.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-throw-in-timer', title: 'Crash instead of rejection',
    prompt: '`divideLater(1, 0)` crashes the process with an uncaught error instead of returning a rejected promise. Click the buggy line.',
    code: code`
      function divideLater(a, b) {
        return new Promise((resolve, reject) => {
          setTimeout(() => {
            if (b === 0) throw new Error("divide by zero");
            resolve(a / b);
          }, 10);
        });
      }`,
    bugLines: [4],
    hints: ['Executor throws become rejections only when they happen synchronously.'],
    explanation: 'The throw happens later inside the timer callback, after the executor has returned, so the promise machinery cannot catch it. Call `reject(new Error("divide by zero"))` and return instead.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-promisify-resolve-err', title: 'Errors arrive as values',
    prompt: 'With this wrapper, a missing file makes `await readAsync("x")` **return** an Error object instead of throwing. Click the buggy line.',
    code: code`
      function readAsync(path) {
        return new Promise((resolve, reject) => {
          readFileCb(path, (err, data) => {
            if (err) resolve(err);
            else resolve(data);
          });
        });
      }`,
    bugLines: [4],
    hints: ['Which function should a failure call?'],
    explanation: 'Line 4 fulfills the promise with the error, so callers see it as a normal value. Failures must call `reject(err)` so `await` throws and `.catch` runs.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-callback-arg-order', title: 'Data treated as an error',
    prompt: 'Every successful read rejects, with the file contents as the rejection reason. Click the buggy line.',
    code: code`
      function readAsync(path) {
        return new Promise((resolve, reject) => {
          readFileCb(path, (data, err) => {
            if (err) reject(err);
            else resolve(data);
          });
        });
      }`,
    bugLines: [3],
    hints: ['Node callbacks put the error in which position?'],
    explanation: 'Node-style callbacks are error-first: `(err, data)`. With the parameters swapped, the error (`null` on success) lands in `data`, and the contents land in `err`, which is truthy. Fix the parameter order and lines 4 and 5 behave as intended.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-missing-return-then', title: 'Undefined user',
    prompt: 'The last step logs `TypeError: Cannot read properties of undefined (reading \'name\')`. Click the buggy line.',
    code: code`
      getUserId()
        .then((id) => {
          fetchUser(id);
        })
        .then((user) => console.log(user.name));`,
    bugLines: [3],
    hints: ['What does the first callback hand to the next `.then`?'],
    explanation: 'The block-bodied callback calls `fetchUser` but never returns its promise, so the chain does not wait and the next step receives `undefined`. Write `return fetchUser(id);`.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-then-second-arg', title: 'Parse error escapes',
    prompt: 'When the server sends invalid JSON, `loadSettings()` rejects with a SyntaxError instead of returning `{}`. Click the buggy line.',
    code: code`
      function loadSettings() {
        return fetchText("/settings")
          .then((text) => JSON.parse(text), () => ({}));
      }`,
    bugLines: [3],
    hints: ['Does the second argument of `.then` see errors thrown by the first?'],
    explanation: 'The rejection handler passed as `.then`\'s second argument only handles failures from earlier in the chain, not errors thrown by its sibling `JSON.parse`. Use `.then((text) => JSON.parse(text)).catch(() => ({}))`.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-finally-recover', title: 'Default never used',
    prompt: '`getCount()` should resolve to `0` when the fetch fails, but it still rejects. Click the buggy line.',
    code: code`
      function getCount() {
        return fetchCount()
          .then((res) => res.count)
          .finally(() => 0);
      }`,
    bugLines: [4],
    hints: ['Can `finally` replace a rejection with a value?'],
    explanation: '`finally` ignores its callback\'s return value and passes the original rejection through. Recovery needs `.catch(() => 0)`.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-missing-await-try', title: 'The catch that catches nothing',
    prompt: 'When `fn` rejects, `safely(fn)` rejects too instead of returning `"fallback"`. Click the buggy line.',
    code: code`
      async function safely(fn) {
        try {
          return fn();
        } catch {
          return "fallback";
        }
      }`,
    bugLines: [3],
    hints: ['When does the rejection happen relative to leaving the `try` block?'],
    explanation: '`return fn()` hands back the pending promise and leaves the `try` immediately; the rejection happens later, outside it. `return await fn()` makes the rejection throw inside the `try`.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-async-foreach', title: 'Done too early',
    prompt: '`saveAll(items, save)` resolves to `"done"` before any save has completed. Click the buggy line.',
    code: code`
      async function saveAll(items, save) {
        items.forEach(async (item) => {
          await save(item);
        });
        return "done";
      }`,
    bugLines: [2],
    hints: ['Does `forEach` wait for the promises its callback returns?'],
    explanation: '`forEach` discards the promises returned by the async callback, so `saveAll` returns before any save finishes. Use `for (const item of items) await save(item);` or `await Promise.all(items.map(save))`.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-sequential-slow', title: 'Three times too slow',
    prompt: 'Each `fetchItem` call takes about 1 second and they are independent, but `fetchAll([1, 2, 3])` takes about 3 seconds instead of 1. Click the buggy line.',
    code: code`
      async function fetchAll(ids, fetchItem) {
        const items = [];
        for (const id of ids) items.push(await fetchItem(id));
        return items;
      }`,
    bugLines: [3],
    hints: ['When does the second request start?'],
    explanation: 'Awaiting inside the loop starts each request only after the previous one finishes. Since the requests are independent, start them all and wait together: `return Promise.all(ids.map(fetchItem));`.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-all-no-await', title: 'Length of a promise',
    prompt: '`countUsers(ids)` returns `undefined` instead of the number of users. Click the buggy line.',
    code: code`
      async function countUsers(ids, getUser) {
        const users = Promise.all(ids.map(getUser));
        return users.length;
      }`,
    bugLines: [2],
    hints: ['What is `users`: an array, or something that will become one?'],
    explanation: 'Without `await`, `users` is a promise, and promises have no `length` property. The symptom shows up on line 3, but the cause is line 2: write `await Promise.all(...)`.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-async-predicate', title: 'Everything is valid',
    prompt: '`isAvailable(name)` is an async function that resolves to `true` or `false`. `register("taken")` should throw, but it registers every name. Click the buggy line.',
    code: code`
      async function register(name) {
        if (!isAvailable(name)) {
          throw new Error("name taken");
        }
        return { name };
      }`,
    bugLines: [2],
    hints: ['What does calling an async function return, and is that truthy?'],
    explanation: '`isAvailable(name)` returns a promise, and a promise object is always truthy, so `!promise` is always false. Await the result: `if (!(await isAvailable(name)))`.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-race-all', title: 'Timeout always fires',
    prompt: '`withTimeout(fastRequest, 1000)` rejects with `"timeout"` after one second, even though `fastRequest` fulfills in 10 ms. Click the buggy line.',
    code: code`
      function withTimeout(promise, ms) {
        const timer = new Promise((_, reject) => {
          setTimeout(() => reject(new Error("timeout")), ms);
        });
        return Promise.all([promise, timer]);
      }`,
    bugLines: [5],
    hints: ['Which combinator settles as soon as the first input settles?'],
    explanation: '`Promise.all` waits for every input, and the timer always rejects eventually, so the whole thing rejects. `Promise.race` settles with whichever finishes first.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-race-for-any', title: 'One bad mirror ruins it',
    prompt: '`download()` should return data from the first mirror that **succeeds**. When the fastest mirror fails quickly, `download()` rejects even though the others succeed. Click the buggy line.',
    code: code`
      async function download(mirrors) {
        const attempts = mirrors.map((m) => m.fetch());
        return Promise.race(attempts);
      }`,
    bugLines: [3],
    hints: ['Which combinator ignores failures until all have failed?'],
    explanation: '`race` settles with the first promise to settle, including a quick failure. `Promise.any` waits for the first success and rejects only if every mirror fails.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-all-push-order', title: 'Results out of order',
    prompt: '`myAll([slow(1), fast(2)])` resolves to `[2, 1]` instead of `[1, 2]`. Click the buggy line.',
    code: code`
      function myAll(promises) {
        return new Promise((resolve, reject) => {
          const results = [];
          promises.forEach((p) => {
            Promise.resolve(p).then((value) => {
              results.push(value);
              if (results.length === promises.length) resolve(results);
            }, reject);
          });
        });
      }`,
    bugLines: [6],
    hints: ['`push` records values in completion order. What order is required?'],
    explanation: '`push` appends values in the order they finish, so the fast promise lands first. Store each value at its input index (`results[i] = value`, with `i` from `forEach`) and count completions separately.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-map-limit-claim', title: 'Stuck on the first item',
    prompt: '`mapLimit(["a", "b", "c"], 2, fn)` never finishes, and `fn` is called with `"a"` over and over. Click the buggy line.',
    code: code`
      async function mapLimit(items, limit, fn) {
        const results = new Array(items.length);
        let next = 0;
        async function worker() {
          while (next < items.length) {
            const i = next;
            results[i] = await fn(items[i]);
          }
        }
        await Promise.all(Array.from({ length: limit }, worker));
        return results;
      }`,
    bugLines: [6],
    hints: ['Does the shared counter ever move forward?'],
    explanation: 'Line 6 reads `next` but never advances it, so every worker processes index 0 forever. Claim and advance in one step: `const i = next++;`.',
    skills: ['debugging', ACF],
  }),
  spotEx({
    slug: 'spot-coalesce-stale', title: 'Failure sticks forever',
    prompt: 'After one failed fetch for a key, every later call for that key fails immediately, even after the service recovers. Click the buggy line.',
    code: code`
      function coalesce(fetchFn) {
        const inFlight = new Map();
        return function (key) {
          if (inFlight.has(key)) return inFlight.get(key);
          const p = fetchFn(key);
          inFlight.set(key, p);
          return p;
        };
      }`,
    bugLines: [5],
    hints: ['When is an entry ever removed from the map?'],
    explanation: 'Entries are never deleted, so the first promise for a key, including a rejected one, is returned forever. Remove it when it settles: `const p = fetchFn(key).finally(() => inFlight.delete(key));`.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-retry-corpse', title: 'Retrying a corpse',
    prompt: 'This retry has **two** buggy lines that together cause one problem: `retry(flaky, 3)` calls `flaky` only once and rejects with that first error, even when a second call would succeed. Click both lines.',
    code: code`
      async function retry(fn, attempts) {
        const attempt = fn();
        for (let i = 1; i <= attempts; i++) {
          try {
            return await attempt;
          } catch (err) {
            if (i === attempts) throw err;
          }
        }
      }`,
    bugLines: [2, 5],
    hints: ['How many times is `fn` actually called?', 'Awaiting a settled promise again gives the same result.'],
    explanation: 'Line 2 starts one operation and line 5 awaits that same settled promise on every pass, so each "retry" re-reads the original rejection. Remove line 2 and call `fn()` on line 5 (`return await fn();`) so every attempt is fresh.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-harvest-two-bugs', title: 'Empty failure report',
    prompt: 'This report has **two** bugs. With one failing task (`Error("boom")`), `failures(outcomes)` returns `[]` instead of `["boom"]`, and after fixing the filter it returns `[undefined]`. Click both buggy lines.',
    code: code`
      function failures(outcomes) {
        return outcomes
          .filter((o) => o.status === "error")
          .map((o) => o.value.message);
      }`,
    bugLines: [3, 4],
    hints: ['What exact status string does `allSettled` use for failures?', 'Which field holds a rejection\'s error?'],
    explanation: 'Line 3 filters on `"error"`, which never matches; `allSettled` uses `"rejected"`. Line 4 reads `value`, which rejected records do not have; the error lives in `reason`.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-semaphore-two-bugs', title: 'Semaphore lets too many through',
    prompt: 'This semaphore has **two** bugs. With `limit = 2`, three tasks run at the same time, and tasks that had to wait start in reverse order of arrival instead of first come, first served. Click both buggy lines.',
    code: code`
      function makeSemaphore(limit) {
        let active = 0;
        const waiting = [];
        async function acquire() {
          if (active <= limit) { active += 1; return; }
          await new Promise((resolve) => waiting.push(resolve));
          active += 1;
        }
        function release() {
          active -= 1;
          const next = waiting.pop();
          if (next) next();
        }
        return { acquire, release };
      }`,
    bugLines: [5, 11],
    hints: ['Count the slots: with `active` at 2 and `limit` 2, should another task start?', 'Which array method takes the oldest waiter?'],
    explanation: 'Line 5 uses `<=`, so a third task starts when `active` equals the limit; it should be `<`. Line 11 uses `pop`, which wakes the newest waiter; `shift` takes the oldest, giving first-come, first-served order.',
    skills: ['debugging', ACF],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a term and its meaning, an expression and its result, a problem and the tool that solves it. Async JavaScript is full of look-alikes: four promise combinators, two task queues, \`.catch\` versus \`.finally\`, sequential versus parallel. Seeing them side by side is how you learn to tell them apart.

### Worked example

Match each combinator with its behavior when one input rejects:

- \`Promise.all\` → rejects right away with that reason.
- \`Promise.allSettled\` → still fulfills, with a \`"rejected"\` record for that input.
- \`Promise.any\` → ignores it unless every input rejects.

Start with the one you are surest of (\`allSettled\` never rejects). Each pair you place removes an option and makes the rest easier.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a shared word ("first", "all") instead of the full behavior. \`race\` and \`any\` both involve "first", but only one cares about success.
`, [
  matchEx({
    slug: 'match-loop-terms', title: 'Event loop parts',
    prompt: 'Match each part of the runtime with its job.',
    pairs: [['Call stack', 'Holds the functions running right now'], ['Microtask queue', 'Promise reactions waiting to run'], ['Task queue', 'Timer and I/O callbacks waiting to run'], ['Event loop', 'Moves queued callbacks onto the stack when it is empty']],
    explanation: 'Synchronous code runs on the call stack. When it empties, the event loop drains the microtask queue, then takes one task from the task queue, and repeats.',
    skills: [ACF],
  }),
  matchEx({
    slug: 'match-scheduling', title: 'When does it run?', difficulty: 2,
    prompt: 'Match each piece of code with when its callback (or the code it affects) runs.',
    pairs: [['`console.log("x")`', 'Immediately, synchronously'], ['`setTimeout(fn, 0)`', 'As a task, after all microtasks'], ['`Promise.resolve().then(fn)`', 'As a microtask, once the stack is empty'], ['The code after `await p` in an async function', 'Resumes as a microtask after p settles'], ['The executor in `new Promise(executor)`', 'Synchronously, during the constructor call']],
    hints: ['Only one of these is deferred to the task queue.'],
    explanation: 'Logging and the promise executor run right away. Promise reactions and resumed async functions run as microtasks. Timers are tasks, so even a 0 ms timeout waits for every microtask.',
    skills: [ACF],
  }),
  matchEx({
    slug: 'match-promise-states', title: 'Promise states',
    prompt: 'Match each term with its meaning.',
    pairs: [['Pending', 'Not finished yet'], ['Fulfilled', 'Finished with a value'], ['Rejected', 'Finished with a reason (an error)'], ['Settled', 'Either fulfilled or rejected, and never changes again']],
    explanation: 'A promise starts pending and settles exactly once. After that, extra `resolve` or `reject` calls are ignored.',
    skills: [ACF],
  }),
  matchEx({
    slug: 'match-chain-results', title: 'Chain results', difficulty: 2,
    prompt: 'Match each chain with how it ends.',
    pairs: [['`Promise.resolve(2).then((n) => n * 3)`', 'Fulfills with 6'], ['`Promise.reject(new Error("x")).catch(() => 0)`', 'Fulfills with 0'], ['`Promise.resolve(5).finally(() => 99)`', 'Fulfills with 5'], ['`Promise.resolve(1).then(() => { throw new Error("bad"); })`', 'Rejects with the error "bad"'], ['`Promise.reject(new Error("x")).then((v) => v + 1)`', 'Rejects with the error "x"']],
    hints: ['`finally` passes the original value through.', 'A rejection skips `.then` success handlers.'],
    explanation: '`.then` transforms values and turns throws into rejections. `.catch` recovers into a fulfilled value. `.finally` cannot change the value. A rejection skips success handlers until a `.catch` handles it.',
    skills: [ACF, 'error-handling'],
  }),
  matchEx({
    slug: 'match-async-facts', title: 'async function facts',
    prompt: 'Match each situation with what happens.',
    pairs: [['`async function f() { return 1; }` then `f()`', 'Returns a promise that fulfills with 1'], ['Throwing inside an async function', 'The returned promise rejects'], ['`await 42` (not a promise)', 'Gives 42 after a microtask'], ['`try { await p } catch (e) {}` when p rejects', 'The catch block receives the reason'], ['Calling an async function without await', 'You get a pending promise back']],
    explanation: 'An async function always returns a promise: returns fulfill it and throws reject it. `await` unwraps promises (and plain values) and turns rejections into throws that `try/catch` can handle.',
    skills: [ACF],
  }),
  matchEx({
    slug: 'match-callback-to-promise', title: 'Callbacks to promises',
    prompt: 'Match each callback-world idea with its promise equivalent.',
    pairs: [['`callback(null, value)`', 'resolve(value)'], ['`callback(err)`', 'reject(err)'], ['Nested callbacks, one inside another', 'A flat .then chain or sequential awaits'], ['Checking `if (err)` in every callback', 'One .catch or try/catch for the whole flow'], ['Wrapping any error-first API', 'promisify(fn)']],
    explanation: 'Promises replace the error-first convention with two channels, fulfillment and rejection. That lets chains stay flat and errors flow to one handler instead of being checked at every level.',
    skills: [ACF],
  }),
  matchEx({
    slug: 'match-combinators', title: 'The four combinators',
    prompt: 'Match each combinator with its behavior.',
    pairs: [['`Promise.all`', 'Every value, or the first rejection'], ['`Promise.allSettled`', 'An outcome record for every input; never rejects'], ['`Promise.race`', 'Settles like the first input to settle'], ['`Promise.any`', 'The first success; rejects only if all fail']],
    hints: ['Only one combinator never rejects.'],
    explanation: '`all` is all-or-nothing, `allSettled` reports everything, `race` follows the fastest outcome of either kind, and `any` waits for the first success.',
    skills: [ACF],
  }),
  matchEx({
    slug: 'match-combinator-outcomes', title: 'Same inputs, four outcomes', difficulty: 2,
    prompt: '`a` fulfills with `"A"` after 50 ms. `b` rejects with `Error("B")` after 10 ms. Match each call with its result.',
    pairs: [['`Promise.all([a, b])`', 'Rejects with Error("B") at 10 ms'], ['`Promise.allSettled([a, b])`', 'Fulfills at 50 ms with two outcome records'], ['`Promise.race([a, b])`', 'Rejects at 10 ms because b settles first'], ['`Promise.any([a, b])`', 'Fulfills with "A" at 50 ms']],
    hints: ['Work out which input settles first, and whether each combinator cares about success.'],
    explanation: '`all` fails fast on b\'s rejection. `allSettled` waits for both. `race` follows b, the first to settle, so it rejects. `any` skips b\'s failure and fulfills with a\'s value.',
    skills: [ACF, 'error-handling'],
  }),
  matchEx({
    slug: 'match-when-to-use', title: 'Pick the pattern',
    prompt: 'Match each situation with the right pattern.',
    pairs: [['Each request needs the previous result', 'Sequential awaits'], ['Three independent requests, all required', 'Promise.all'], ['Bulk import that must report every failure', 'Promise.allSettled'], ['Give up if the API takes over 2 seconds', 'Race against a timer'], ['10,000 items, but the API allows 5 at a time', 'A worker pool (mapLimit)'], ['Read the same file from whichever mirror works', 'Promise.any']],
    explanation: 'Dependencies force sequence; independence allows `all`. Reporting needs `allSettled`, deadlines need `race`, rate-limited APIs need a concurrency cap, and redundant sources suit `any`.',
    skills: [ACF],
  }),
  matchEx({
    slug: 'match-utilities', title: 'Async utilities',
    prompt: 'Match each utility from the Async Utilities lesson with what it does.',
    pairs: [['`delay(ms)`', 'Fulfills after a pause'], ['`withTimeout(p, ms)`', 'Rejects if p is too slow'], ['`retry(fn, n)`', 'Calls fn again after failures, up to n times'], ['`mapSeries(items, fn)`', 'Processes items strictly one at a time'], ['`mapLimit(items, k, fn)`', 'Keeps at most k calls in flight'], ['`pollUntil(check, sleep, n)`', 'Checks repeatedly until something is ready']],
    explanation: 'These small helpers combine promises, timers, and loops. Most real async code is built from exactly these pieces.',
    skills: [ACF, 'reliability'],
  }),
  matchEx({
    slug: 'match-async-bug-fixes', title: 'Bug to fix',
    prompt: 'Match each async bug with its fix.',
    pairs: [['`forEach` with an async callback does not wait', 'Use for...of with await, or Promise.all'], ['`try { return fn() }` misses rejections', 'Write return await fn()'], ['Retry keeps re-reading one failure', 'Call fn() again on every attempt'], ['Next `.then` receives undefined', 'Return the inner promise'], ['`if (asyncCheck())` is always true', 'Await the check before testing it'], ['Independent awaits in a loop are slow', 'Start them all, then await Promise.all']],
    explanation: 'Each fix makes the code wait for the right promise at the right time: let the loop see the promises, keep the await inside the try, start fresh attempts, keep chains connected, test values instead of promises, and start independent work together.',
    skills: ['debugging', ACF],
  }),
  matchEx({
    slug: 'match-systems-patterns', title: 'Async at scale',
    prompt: 'Match each pattern from the systems-view lesson with what it achieves.',
    pairs: [['Hedged request', 'Cut tail latency by asking a second replica'], ['Quorum write', 'Succeed once a majority of replicas confirm'], ['Request coalescing', 'Share one in-flight call among identical callers'], ['Async semaphore', 'Cap concurrent database calls'], ['Graceful degradation', 'Show partial results when one source fails'], ['Cached fallback', 'Serve the last good value when fresh data is unavailable']],
    hints: ['Think about which failure or cost each pattern reduces.'],
    explanation: 'All of these are built from the course\'s primitives: `race` and timers for hedging, counting settled promises for quorums, a map of promises for coalescing, a waiting queue for semaphores, and `allSettled` plus fallbacks for degradation.',
    skills: ['system-design', 'reliability'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, and it works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively. For async code, predict two things: *what value* comes next, and *when* it arrives.

### Worked example

Here is the routine on a tiny problem: "what does \`await Promise.all([delayValue(1, 30), delayValue(2, 10)])\` give, and after how long?"

1. Read the step: both timers start at once, because both calls run before \`Promise.all\` is awaited.
2. Checkpoint: *what order are the results in?* Predict: \`[1, 2]\`, input order, even though 2 finishes first.
3. Reveal: the next step confirms \`[1, 2]\` after about 30 ms, the time of the slowest input.

The examples below follow the course in order: event loop, promises, chaining, async/await, parallel work, error handling, combinators, utilities, and systems patterns.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Predicting only values and ignoring timing. In async code, *when* is half the answer.
`, [
  stepsEx({
    slug: 'worked-event-loop-order', title: 'Tracing the event loop',
    prompt: 'Goal: predict exactly what this prints.\n\n' + js(code`
      console.log("A");
      setTimeout(() => console.log("B"), 0);
      Promise.resolve().then(() => console.log("C"));
      queueMicrotask(() => console.log("D"));
      console.log("E");`),
    steps: [
      { text: 'First, all synchronous code runs top to bottom. The `setTimeout` line only **schedules** B as a task, and the next two lines only schedule C and D as microtasks.',
        question: 'What has printed when the synchronous code finishes?', options: ['A, B, C, D, E', 'A, E', 'A, C, D, E'], answer: 1 },
      { text: 'Only the two `console.log` calls ran: **A, E**. Now the call stack is empty. The microtask queue holds C then D; the task queue holds B.',
        question: 'What prints next?', options: ['B, because its timer was scheduled before either promise', 'C then D, because microtasks run before the next task', 'D then C'], answer: 1 },
      { text: 'The event loop drains every microtask first, in the order queued: **C, D**. Only then does it take the timer task: **B**.\n\nFull output: A, E, C, D, B. A 0 ms timeout means "as soon as possible after the microtasks", never "right now".' },
    ],
    hints: ['Separate the code into synchronous lines, microtasks, and tasks.'],
    explanation: 'Synchronous code always finishes first. Then the microtask queue empties completely (promise reactions and queueMicrotask, in order), and only then does a task such as a timer callback run.',
    skills: [ACF],
  }),
  stepsEx({
    slug: 'worked-promisify', title: 'Promisifying a callback API',
    prompt: 'Goal: wrap `getRow(id, callback)`, a Node-style API that calls `callback(err, row)`, so callers can write `const row = await getRowAsync(5)`.',
    steps: [
      { text: 'The wrapper must return a promise, so it starts with `return new Promise((resolve, reject) => { ... })`. Inside the executor we call the original API.',
        question: 'What callback do we pass to `getRow`?', options: ['`resolve`', '`(err, row) => { if (err) reject(err); else resolve(row); }`', '`reject`'], answer: 1 },
      { text: 'The callback translates the error-first convention into the two promise channels.\n\n' + js(code`
        function getRowAsync(id) {
          return new Promise((resolve, reject) => {
            getRow(id, (err, row) => {
              if (err) reject(err);
              else resolve(row);
            });
          });
        }`),
        question: 'How would you make this work for **any** error-first function, not just `getRow`?', options: ['Copy the same wrapper by hand for every function you need', 'Write `promisify(fn)` that returns `(...args) => new Promise(...)` and appends the callback to `args`', 'Use `Promise.all`'], answer: 1 },
      { text: 'Generalize with rest and spread: forward the caller\'s arguments, then add the callback as the last one.\n\n' + js(code`
        function promisify(fn) {
          return (...args) => new Promise((resolve, reject) => {
            fn(...args, (err, value) => (err ? reject(err) : resolve(value)));
          });
        }
        const getRowAsync = promisify(getRow);`) },
    ],
    hints: ['Error-first: the callback\'s first argument is the error.'],
    explanation: 'Promisifying maps `callback(err)` to `reject` and `callback(null, value)` to `resolve`. The generic version is a higher-order function that returns a promise-returning wrapper for any error-first API.',
    skills: [ACF, 'higher-order-functions'],
  }),
  stepsEx({
    slug: 'worked-chain-recovery', title: 'Where the catch goes',
    prompt: 'Goal: trace this chain when the user has **no** `profile` field.\n\n' + js(code`
      fetchUser(1)                               // fulfills with { id: 1 }
        .then((user) => user.profile.name)
        .catch(() => "anonymous")
        .then((name) => name.toUpperCase());`),
    steps: [
      { text: '`fetchUser(1)` fulfills with `{ id: 1 }`. The first `.then` reads `user.profile.name`, but `user.profile` is `undefined`.',
        question: 'What happens to the chain at that point?', options: ['The chain fulfills with undefined and carries on to the next .then', 'The callback throws a TypeError, so the promise from that `.then` rejects', 'The whole program crashes'], answer: 1 },
      { text: 'Reading `.name` of `undefined` throws a TypeError inside the callback, and `.then` converts that throw into a rejection. The rejection skips ahead to the next rejection handler: the `.catch`.',
        question: 'The `.catch` handler returns `"anonymous"`. What does the final `.then` receive?', options: ['The TypeError', '"anonymous"', 'Nothing; it is skipped'], answer: 1 },
      { text: 'A `.catch` that returns a value **recovers**: the chain is fulfilled again with `"anonymous"`, so the last step produces `"ANONYMOUS"`.\n\nIf the `.catch` were at the very end instead, a failure would skip `toUpperCase` and the chain would end with `"anonymous"` in lowercase. Position decides what a `.catch` protects and what runs after it.' },
    ],
    hints: ['A throw inside `.then` becomes a rejection.'],
    explanation: 'Throws inside `.then` become rejections, which skip forward to the nearest `.catch`. A `.catch` that returns a value puts the chain back on the success path, so the steps after it still run.',
    skills: [ACF, 'error-handling'],
  }),
  stepsEx({
    slug: 'worked-chain-to-await', title: 'Rewriting a chain with async/await',
    prompt: 'Goal: rewrite this function with `async`/`await` without changing its behavior.\n\n' + js(code`
      function getTotal(api, userId) {
        return api.getUser(userId)
          .then((user) => api.getCart(user.cartId))
          .then((cart) => cart.items.reduce((s, i) => s + i.price, 0))
          .catch(() => 0);
      }`),
    steps: [
      { text: 'Mark the function `async`, then turn each `.then` into an `await` whose result is stored in a variable.',
        question: 'How do you express the `.catch(() => 0)` that covers every step?', options: ['Put `.catch` after the last await, on the function\'s own name', 'Wrap all the awaits in one `try { ... } catch { return 0; }`', 'You cannot; async functions never fail'], answer: 1 },
      { text: 'One `try` around the whole body plays the role of the trailing `.catch`: any rejected `await` or thrown error lands in it.\n\n' + js(code`
        async function getTotal(api, userId) {
          try {
            const user = await api.getUser(userId);
            const cart = await api.getCart(user.cartId);
            return cart.items.reduce((s, i) => s + i.price, 0);
          } catch {
            return 0;
          }
        }`),
        question: 'Could the two awaits run in parallel with `Promise.all`?', options: ['Yes, always', 'No, because getCart needs user.cartId from the first result'], answer: 1 },
      { text: 'The second call depends on the first result, so the awaits must stay sequential. The rewrite reads top to bottom, and the error handling is one obvious block. It still returns a promise, just like the chain did.' },
    ],
    hints: ['Each `.then` callback\'s parameter becomes a `const` assigned from an `await`.'],
    explanation: 'Every `.then` becomes an `await`, and a trailing `.catch` becomes a `try/catch` around the body. Dependent calls stay sequential; only independent ones could be combined with `Promise.all`.',
    skills: [ACF, 'error-handling'],
  }),
  stepsEx({
    slug: 'worked-dashboard-parallel', title: 'Mixing sequential and parallel',
    prompt: 'Goal: `loadDashboard(api, id)` needs the user first, then the user\'s orders and notifications (which do not depend on each other). Each call takes 100 ms. Make it as fast as possible.',
    steps: [
      { text: 'The naive version awaits three calls in a row: user, then orders, then notifications.',
        question: 'How long does the naive version take?', options: ['About 100 ms', 'About 200 ms', 'About 300 ms'], answer: 2 },
      { text: 'Three sequential 100 ms calls take about 300 ms. But only the user call must come first; orders and notifications both need `user.id` and nothing from each other.',
        question: 'What is the fastest correct structure?', options: ['All three in one Promise.all, since that is always the fastest option', 'Await the user, then Promise.all for orders and notifications', 'Keep all three sequential'], answer: 1 },
      { text: 'Await the dependency, then run the independent calls together:\n\n' + js(code`
        async function loadDashboard(api, id) {
          const user = await api.getUser(id);
          const [orders, notes] = await Promise.all([
            api.getOrders(user.id),
            api.getNotifications(user.id),
          ]);
          return { user, orders, notes };
        }`) + '\n\nTotal: about 100 ms for the user plus 100 ms for the parallel pair, so about 200 ms. Putting all three in one `Promise.all` is impossible because the last two need `user.id`.' },
    ],
    hints: ['Draw which call needs which result.'],
    explanation: 'Sequence only what truly depends on earlier results, and run the rest in parallel. Here the dependency graph has two levels, so the best time is two round trips instead of three.',
    skills: [ACF],
  }),
  stepsEx({
    slug: 'worked-allsettled-report', title: 'A bulk import report',
    prompt: 'Goal: `importAll(rows, save)` saves every row in parallel and returns `{ saved, failed }`, where `failed` lists `{ row, error }` for each failure. One bad row must not stop the others.',
    steps: [
      { text: 'Start all saves with `rows.map(save)`. We need every outcome, including failures.',
        question: 'Which combinator should wrap them?', options: ['`Promise.all`', '`Promise.allSettled`', '`Promise.race`'], answer: 1 },
      { text: '`Promise.all` would reject at the first failure and lose the rest of the results. `allSettled` gives one record per row, in the same order as `rows`.',
        question: 'How do you know which row a rejected record belongs to?', options: ['The record contains the row it was created from', 'Its index matches the row\'s index in `rows`', 'You cannot know'], answer: 1 },
      { text: 'Outcome `i` belongs to `rows[i]`, so iterate with the index:\n\n' + js(code`
        async function importAll(rows, save) {
          const outcomes = await Promise.allSettled(rows.map(save));
          const failed = [];
          outcomes.forEach((o, i) => {
            if (o.status === "rejected") {
              failed.push({ row: rows[i], error: o.reason.message });
            }
          });
          return { saved: rows.length - failed.length, failed };
        }`) },
    ],
    hints: ['You need every outcome, and input order is preserved.'],
    explanation: '`allSettled` waits for every save and preserves input order, so each outcome can be matched to its row by index. That turns async results into plain data you can report on.',
    skills: [ACF, 'error-handling'],
  }),
  stepsEx({
    slug: 'worked-my-all', title: 'Implementing Promise.all',
    prompt: 'Goal: write `myAll(promises)` that behaves like `Promise.all`: results in input order, the first rejection rejects everything, and an empty array fulfills with `[]`.',
    steps: [
      { text: 'Return a `new Promise` and attach a handler to every input. Normalize each input with `Promise.resolve(p)` so plain values work too.',
        question: 'Inputs can finish in any order. How do you keep results in **input** order?', options: ['`results.push(value)`', 'Store each value at its index: `results[i] = value`', 'Sort the results at the end, once every promise has settled'], answer: 1 },
      { text: 'Writing by index keeps the order, but `results.length` is no longer a reliable "done" signal: setting `results[2]` first makes the length 3.',
        question: 'So how do you know when every input has fulfilled?', options: ['Check `results.length`', 'Keep a separate counter of how many are still pending', 'Wait a fixed time'], answer: 1 },
      { text: 'Count down a `remaining` counter and resolve at zero. Pass `reject` as the error handler so the first failure wins. Handle the empty array up front, because no handler would ever run:\n\n' + js(code`
        function myAll(promises) {
          return new Promise((resolve, reject) => {
            const results = new Array(promises.length);
            let remaining = promises.length;
            if (remaining === 0) return resolve(results);
            promises.forEach((p, i) => {
              Promise.resolve(p).then((value) => {
                results[i] = value;
                if (--remaining === 0) resolve(results);
              }, reject);
            });
          });
        }`) },
    ],
    hints: ['Order and completion are two separate problems.'],
    explanation: 'Index-addressed writes preserve input order, a counter detects completion, and a shared `reject` makes the first failure decisive. The empty-array guard matters because with no inputs no handler would ever call `resolve`.',
    skills: [ACF],
  }),
  stepsEx({
    slug: 'worked-timeout-cleanup', title: 'A timeout that cleans up',
    prompt: 'Goal: `withTimeout(promise, ms)` rejects with `Error("timeout")` if `promise` takes longer than `ms`, and does not leave a stray timer behind when the promise wins.',
    steps: [
      { text: 'Create a timer promise that rejects after `ms`, and race it against the real promise: `Promise.race([promise, timer])`.',
        question: 'When `promise` wins after 10 ms with a 5000 ms timeout, what happens to the timer?', options: ['It is cancelled automatically', 'It keeps running for the full 5 seconds, then rejects a promise nobody is listening to', 'It throws an uncaught error'], answer: 1 },
      { text: '`race` does not cancel the loser. The timer still fires later. In Node, a pending timer can also keep the process alive. Keep the timer id so you can clear it.',
        question: 'Where should `clearTimeout` go so it runs whether the promise wins or loses?', options: ['In a `.then` after the race', 'In a `.finally` on the raced promise', 'Inside the timer callback, right before it rejects'], answer: 1 },
      { text: '`.finally` runs on both outcomes and leaves the result unchanged:\n\n' + js(code`
        function withTimeout(promise, ms) {
          let id;
          const timer = new Promise((_, reject) => {
            id = setTimeout(() => reject(new Error("timeout")), ms);
          });
          return Promise.race([promise, timer]).finally(() => clearTimeout(id));
        }`) + '\n\nNote that `promise` itself is still not cancelled on timeout. Stopping the real work needs something like an `AbortController`.' },
    ],
    hints: ['Racing decides the winner; it does not stop the loser.'],
    explanation: '`Promise.race` picks the first settled promise but never cancels the others. Clearing the timer in `finally` avoids stray timers on both paths, and the slow operation itself keeps running unless you cancel it separately.',
    skills: [ACF, 'reliability'],
  }),
  stepsEx({
    slug: 'worked-retry-backoff', title: 'Async retry with backoff',
    prompt: 'Goal: `retryWithBackoff(fn, attempts, base, sleep)` calls async `fn` up to `attempts` times, waiting `base`, then `2 * base`, then `4 * base` ms between attempts. `sleep(ms)` is injected so tests do not really wait.',
    steps: [
      { text: 'Loop over attempt numbers and use `try { return await fn(); }` so a rejection lands in the `catch`.',
        question: 'With `attempts = 3` and every call failing, how many times should we sleep?', options: ['3', '2', '0'], answer: 1 },
      { text: 'Sleep **between** attempts only: after attempts 1 and 2, but not after the last one, which should throw at once. That is 2 sleeps.',
        question: 'With `base = 100`, what are those two waits?', options: ['100 and 100', '100 and 200', '200 and 400'], answer: 1 },
      { text: 'The wait before attempt `i + 1` is `base * 2 ** (i - 1)`: 100, then 200.\n\n' + js(code`
        async function retryWithBackoff(fn, attempts, base, sleep) {
          for (let i = 1; i <= attempts; i++) {
            try {
              return await fn();
            } catch (err) {
              if (i === attempts) throw err;
              await sleep(base * 2 ** (i - 1));
            }
          }
        }`) + '\n\nIn production, add jitter and retry only errors that are temporary and operations that are safe to repeat.' },
    ],
    hints: ['No sleep is needed after the final failure.'],
    explanation: 'The loop calls `fn` fresh each time, awaits inside `try` so rejections are caught, and sleeps with a doubling delay only between attempts. Injecting `sleep` keeps tests instant and deterministic.',
    skills: [ACF, 'reliability'],
  }),
  stepsEx({
    slug: 'worked-map-limit', title: 'Worker pool versus batches',
    prompt: 'Goal: process four items whose calls take 300, 100, 100, and 100 ms, with at most 2 calls in flight. Compare batching with a worker pool.',
    steps: [
      { text: '**Batches of 2**: run items 1 and 2 together, wait for both, then run items 3 and 4 together.',
        question: 'How long do batches take?', options: ['300 ms', '400 ms', '600 ms'], answer: 1 },
      { text: 'Batch 1 waits for its slowest item (300 ms); batch 2 takes 100 ms. Total: 400 ms. Meanwhile one slot sat idle for 200 ms during batch 1.\n\n**Worker pool**: start 2 workers. Each one repeatedly claims the next unclaimed item with `const i = next++` and processes it.',
        question: 'How long does the worker pool take?', options: ['300 ms', '400 ms', '500 ms'], answer: 0 },
      { text: 'Worker A takes item 1 (300 ms). Worker B takes items 2, 3, and 4 back to back (100 + 100 + 100). Both finish at 300 ms.\n\n' + js(code`
        async function mapLimit(items, limit, fn) {
          const results = new Array(items.length);
          let next = 0;
          async function worker() {
            while (next < items.length) {
              const i = next++;
              results[i] = await fn(items[i]);
            }
          }
          const count = Math.min(limit, items.length);
          await Promise.all(Array.from({ length: count }, worker));
          return results;
        }`) + '\n\nNo lock is needed: `next++` runs synchronously, and JavaScript never interrupts synchronous code.' },
    ],
    hints: ['In the pool, a free worker never waits for a slow one.'],
    explanation: 'Both approaches cap concurrency at 2, but batches wait for the slowest item in each batch while a pool keeps every slot busy. Index-addressed writes keep results in input order.',
    skills: [ACF],
  }),
  stepsEx({
    slug: 'worked-coalesce', title: 'Coalescing duplicate requests',
    prompt: 'Goal: 50 users open the same product page at once, and each triggers `getProduct(42)`. Make the database see only one query, without serving stale data afterwards.',
    steps: [
      { text: 'Keep a `Map` from key to **in-flight promise**. When a call arrives for a key that is already in the map, return the same promise.',
        question: 'With 50 simultaneous calls for key 42, how many real queries run?', options: ['50', '1', '0'], answer: 1 },
      { text: 'The first call starts the query and stores the promise; the other 49 find it in the map and share it. All 50 callers get the same result.',
        question: 'When should the entry be removed?', options: ['Never; keep it as a cache', 'As soon as the promise settles, success or failure', 'Only after a success, so failed requests stay cached and are not retried'], answer: 1 },
      { text: 'Remove it in `.finally` so the next request after this burst queries fresh data, and a failure is not shared forever:\n\n' + js(code`
        function coalesce(fetchFn) {
          const inFlight = new Map();
          return (key) => {
            if (inFlight.has(key)) return inFlight.get(key);
            const p = fetchFn(key).finally(() => inFlight.delete(key));
            inFlight.set(key, p);
            return p;
          };
        }`) + '\n\nThis is not a cache: it only merges requests that overlap in time.' },
    ],
    hints: ['Store the promise itself, before anyone awaits it.'],
    explanation: 'Coalescing shares the in-flight promise among concurrent callers and forgets it once it settles. That removes duplicate load during bursts without the staleness problems of a long-lived cache.',
    skills: [ACF, 'caching'],
  }),
  stepsEx({
    slug: 'worked-hedged', title: 'A hedged request',
    prompt: 'Goal: `hedged(primary, backup, delayMs, sleep)` calls `primary()`. If it has not answered after `delayMs`, it also calls `backup()`, and returns whichever answers first.',
    steps: [
      { text: 'Start `primary()` right away. In parallel, build a second promise that first waits `delayMs`, then calls `backup()`: `sleep(delayMs).then(() => backup())`.',
        question: 'Which combinator returns the first **successful** answer, even if one of them fails?', options: ['`Promise.all`', '`Promise.race`', '`Promise.any`'], answer: 2 },
      { text: '`race` would return a fast failure from the primary; `any` waits for the first success. If both fail, `any` rejects with an `AggregateError`.',
        question: 'If the primary succeeds in 20 ms and `delayMs` is 50, does `backup()` need to be called?', options: ['Yes, always', 'No, we can skip it once the primary has succeeded'], answer: 1 },
      { text: 'Track whether the primary has succeeded and skip the backup if so; that keeps extra load low. A fast **failure** of the primary still lets the backup run:\n\n' + js(code`
        function hedged(primary, backup, delayMs, sleep) {
          let answered = false;
          const first = primary().then((value) => {
            answered = true;
            return value;
          });
          const second = sleep(delayMs).then(() => (answered ? first : backup()));
          return Promise.any([first, second]);
        }`) + '\n\nHedging only suits idempotent reads, because the same request may run twice.' },
    ],
    hints: ['Think about which combinator ignores a quick failure.'],
    explanation: 'Hedging starts a backup request only when the primary is slow, and `Promise.any` takes the first success. It trades a little extra load for much better tail latency, and is only safe when repeating the request has no side effects.',
    skills: [ACF, 'reliability'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
