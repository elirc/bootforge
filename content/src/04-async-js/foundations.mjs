import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import warmupLesson from './warmup.mjs';

// ---------- Lesson: the-event-loop ----------

const eventLoopLesson = lesson(
  'the-event-loop',
  'The Event Loop',
  `
## One thread, two queues

JavaScript runs your code on a **single thread**: one statement at a time, to completion. Asynchronous work (timers, network, disk) is handed to the host, and when it finishes, a callback is queued. The **event loop** runs queued callbacks only when the current synchronous code has finished — and it drains **microtasks** (promise reactions, \`queueMicrotask\`) before it runs the next **macrotask** (\`setTimeout\`, I/O).

### Worked example

\`\`\`js
console.log('a');
setTimeout(() => console.log('timeout'), 0);
Promise.resolve().then(() => console.log('promise'));
console.log('b');
// prints: a, b, promise, timeout
\`\`\`

Line by line: \`'a'\` prints immediately. \`setTimeout(..., 0)\` does NOT run now — it queues a macrotask for "as soon as possible, but after everything else". The \`.then\` callback queues a **microtask**. \`'b'\` prints — synchronous code always finishes first. The stack is now empty, so the loop drains microtasks: \`'promise'\`. Only then does the macrotask queue get a turn: \`'timeout'\`.

The ordering rule to memorize: **sync code → all microtasks → one macrotask → all microtasks → ...**

An \`async\` function runs **synchronously until its first \`await\`**, then suspends; the remainder resumes as a microtask.

### Common mistakes

- Believing \`setTimeout(fn, 0)\` runs immediately — it always waits for the stack and the microtask queue.
- Blocking the thread with a long loop: NOTHING asynchronous (clicks, timers, promises) can run until it ends.
`,
  [
    quiz({
      slug: 'quiz-single-thread',
      prompt: 'JavaScript is "single-threaded". What does that mean for your code?',
      options: [
        'Only one file can be loaded per page',
        'Only one piece of JS runs at a time; async callbacks wait for the current code to finish',
        'Promises run on a second thread, so their callbacks can interrupt the code that is running now',
        'You can only register one event listener',
      ],
      answer: 1,
      explanation:
        'There is one call stack. Async work is delegated to the host, but its CALLBACKS still run on the single thread, queued until the stack is empty. Concurrency in JS is interleaving, not parallel threads.',
    }),
    quiz({
      slug: 'quiz-micro-vs-macro',
      skills: ['async-control-flow'],
      prompt: 'Both a `setTimeout(fn, 0)` and a `Promise.resolve().then(fn2)` are queued while sync code runs. Which callback runs first when the stack empties?',
      options: [
        '`fn` — timers have priority over promise callbacks when both are ready',
        '`fn2` — the microtask queue is fully drained before the next macrotask',
        'Whichever was queued first',
        'They run in parallel',
      ],
      answer: 1,
      explanation:
        'Promise reactions are microtasks; timers are macrotasks. After the stack empties, the loop drains ALL microtasks before taking ONE macrotask — so promise callbacks always beat a 0ms timer, regardless of queueing order.',
    }),
    quiz({
      slug: 'quiz-settimeout-zero',
      prompt: 'What does the `0` in `setTimeout(fn, 0)` guarantee?',
      options: [
        'fn runs immediately, before the next line',
        'fn runs after at MOST 0ms of real time, as soon as the current statement completes',
        'Only that fn runs no sooner than now; it still waits for the stack to empty and microtasks to drain',
        'fn is skipped',
      ],
      answer: 2,
      explanation:
        'The delay is a minimum, not a schedule. fn becomes a macrotask that must wait for the current synchronous code and the entire microtask queue — and possibly earlier macrotasks — before running.',
    }),
    quiz({
      slug: 'quiz-sync-until-await',
      skills: ['async-control-flow'],
      prompt: 'When you call an `async` function, how much of its body runs immediately (synchronously)?',
      options: [
        'None — the whole body is deferred',
        'Everything up to the first `await`, then it suspends and the rest resumes as a microtask',
        'The whole body runs synchronously, including every awaited call; only the return is deferred',
        'Only the first line',
      ],
      answer: 1,
      explanation:
        'Calling an async function is a normal call: it executes until the first await, which suspends it and returns the pending promise to the caller. The continuation after the await is scheduled as a microtask.',
    }),
    quiz({
      slug: 'quiz-blocking',
      prompt: 'A `while` loop runs for 5 seconds straight. What happens to a `setTimeout` callback scheduled for 10ms that was queued before the loop?',
      options: [
        'It runs in the middle of the loop, about 10ms in, because timers interrupt running code',
        'It runs only after the loop (and any queued microtasks) finish — roughly 5 seconds late',
        'It is cancelled',
        'It runs on a worker thread',
      ],
      answer: 1,
      explanation:
        'Nothing preempts running code on the single thread. The timer expires at 10ms, but its callback just sits in the macrotask queue until the loop ends. This is why long synchronous work freezes UIs — the event loop is starved.',
    }),
    quiz({
      slug: 'quiz-queue-membership',
      prompt: 'Which list correctly sorts these into microtasks vs macrotasks: `.then` callbacks, `setTimeout` callbacks, `queueMicrotask` callbacks, the code after an `await`?',
      options: [
        'All four are macrotasks',
        'Micro: .then, queueMicrotask, post-await continuations. Macro: setTimeout',
        'Micro: setTimeout. Macro: the rest',
        'Micro: .then only. Macro: queueMicrotask, setTimeout and post-await continuations',
      ],
      answer: 1,
      explanation:
        'Everything promise-flavored — .then/.catch/.finally reactions, queueMicrotask, and the continuation after an await — is a microtask. Timers (and I/O callbacks) are macrotasks. Knowing which queue a callback joins is all you need to predict ordering.',
    }),
    outputEx({
      slug: 'output-sync-vs-timeout',
      code: code`
        console.log('a');
        setTimeout(() => {
          console.log('timeout');
        }, 0);
        console.log('b');
      `,
      explanation:
        "Synchronous code runs to completion first: 'a', then 'b'. The 0ms timer callback is a macrotask that only runs once the stack is empty — so 'timeout' prints last despite being written in the middle.",
    }),
    outputEx({
      slug: 'output-promise-vs-timeout',
      skills: ['async-control-flow'],
      code: code`
        setTimeout(() => console.log('macro'), 0);
        Promise.resolve().then(() => console.log('micro'));
        console.log('sync');
      `,
      difficulty: 2,
      hints: ['sync first, then ALL microtasks, then the macrotask queue.'],
      explanation:
        "The three tiers in one snippet: 'sync' (stack) → 'micro' (promise reaction, drained before any timer) → 'macro' (the 0ms timeout). The timer was queued FIRST in source order and still runs last.",
    }),
    outputEx({
      slug: 'output-queuemicrotask',
      code: code`
        console.log('start');
        queueMicrotask(() => console.log('task'));
        console.log('end');
      `,
      explanation:
        "queueMicrotask schedules the callback for 'right after the current synchronous code' — sooner than any timer, but never interleaved with running code. So: start, end, task.",
    }),
    outputEx({
      slug: 'output-combined-tiers',
      reviewOf: 'async-js/foundations/the-event-loop/record-order-challenge',
      skills: ['async-control-flow'],
      code: code`
        console.log('start');
        setTimeout(() => console.log('macro'), 0);
        queueMicrotask(() => console.log('micro'));
        console.log('end');
      `,
      difficulty: 2,
      hints: ['Two queued callbacks, two different queues.'],
      explanation:
        'start and end are synchronous. Then the microtask queue drains (micro) before the macrotask queue gets its turn (macro). Compare with the previous exercises — this is the full ordering rule in four lines.',
    }),
    outputEx({
      slug: 'output-then-chain-fifo',
      skills: ['async-control-flow'],
      code: code`
        Promise.resolve('x')
          .then(() => console.log('one'))
          .then(() => console.log('two'));
        queueMicrotask(() => console.log('between'));
        console.log('sync');
      `,
      difficulty: 2,
      hints: ['Each .then link queues a NEW microtask only when the previous one settles.'],
      explanation:
        "After 'sync', the microtask queue holds the first .then and then the queueMicrotask callback (FIFO): 'one', 'between'. Completing the first .then queues the SECOND .then as a fresh microtask, which runs after 'between': 'two'. Chains advance one microtask per link.",
    }),
    outputEx({
      slug: 'output-nested-micro',
      code: code`
        queueMicrotask(() => {
          console.log('m1');
          queueMicrotask(() => console.log('m2'));
        });
        setTimeout(() => console.log('t'), 0);
        console.log('sync');
      `,
      difficulty: 2,
      hints: ['Microtasks queued BY a microtask still run before the next macrotask.'],
      explanation:
        "The microtask queue is drained to EMPTY before any macrotask: m1 runs, queues m2, and m2 also runs before the timer. That is why an infinite microtask loop can starve timers forever: sync, m1, m2, t.",
    }),
    outputEx({
      slug: 'output-async-pause',
      skills: ['async-control-flow'],
      code: code`
        async function run() {
          console.log('one');
          await null;
          console.log('three');
        }
        run();
        console.log('two');
      `,
      difficulty: 2,
      hints: ['An async function runs synchronously until its first await.'],
      explanation:
        "run() executes its body synchronously until the await, printing 'one'. The await suspends it (even awaiting a plain value like null), control returns to the caller, 'two' prints, and the continuation resumes as a microtask: 'three'.",
    }),
    outputEx({
      slug: 'output-executor-sync',
      skills: ['async-control-flow'],
      code: code`
        console.log('before');
        new Promise((resolve) => {
          console.log('executor');
          resolve();
        }).then(() => console.log('then'));
        console.log('after');
      `,
      difficulty: 2,
      hints: ['The function passed to new Promise runs IMMEDIATELY; only .then callbacks are deferred.'],
      explanation:
        "The executor is called synchronously during construction — 'executor' prints between 'before' and 'after'. Only the REACTION (.then) is deferred to a microtask, printing last. 'Promises defer everything' is a myth; they defer only the callbacks.",
    }),
    outputEx({
      slug: 'output-two-delays',
      code: code`
        setTimeout(() => console.log('late'), 30);
        setTimeout(() => console.log('soon'), 0);
        console.log('sync');
      `,
      explanation:
        'Both timers queue macrotasks, but with different due times: the 0ms one is eligible first, the 30ms one later. So: sync, soon, late. Source order does not matter for timers — due time does.',
    }),
    outputEx({
      slug: 'output-await-loop',
      skills: ['async-control-flow'],
      code: code`
        async function main() {
          for (const n of [1, 2]) {
            await null;
            console.log('step ' + n);
          }
          console.log('done');
        }
        main();
        console.log('sync');
      `,
      difficulty: 2,
      hints: ['Each loop iteration hits an await and suspends.'],
      explanation:
        "main() starts, immediately awaits (before any logging), and suspends — so 'sync' prints first. Each iteration then resumes as a microtask: 'step 1', 'step 2', and finally 'done'. An await inside a loop suspends the function once per pass.",
    }),
    outputEx({
      slug: 'output-two-chains-interleave',
      code: code`
        Promise.resolve()
          .then(() => console.log('a1'))
          .then(() => console.log('a2'));
        Promise.resolve()
          .then(() => console.log('b1'))
          .then(() => console.log('b2'));
        console.log('sync');
      `,
      difficulty: 2,
      hints: ['Each chain queues its NEXT link only when the previous link finishes — the two chains take turns.'],
      explanation:
        "After 'sync', the queue holds a1 and b1 (queued at attach time, FIFO). Running a1 queues a2 BEHIND b1; running b1 queues b2 behind a2. The chains interleave: a1, b1, a2, b2 — one microtask per link, round-robin by queue position.",
    }),
    outputEx({
      slug: 'output-micro-fifo',
      code: code`
        queueMicrotask(() => console.log('first queued'));
        queueMicrotask(() => console.log('second queued'));
        console.log('sync');
      `,
      explanation:
        'Within one queue, order is FIFO: callbacks run in the order they were queued. Determinism inside each queue plus the micro-before-macro rule is what makes all of these snippets predictable.',
    }),
    codeEx({
      slug: 'defer-micro',
      skills: ['async-control-flow'],
      title: 'Defer to a microtask',
      prompt:
        'Export `defer(fn)` that schedules `fn` to run in a **microtask** (not synchronously) and returns a promise resolving to `fn()`’s return value.',
      difficulty: 2,
      starter: 'export function defer(fn) {\n  // your code here\n}\n',
      solution: 'export function defer(fn) {\n  return Promise.resolve().then(fn);\n}',
      tests: [
        { name: 'does not run synchronously, resolves to the result', code: "assert.equal(typeof mod.defer, 'function', 'export defer'); let called = false; const p = mod.defer(() => { called = true; return 7; }); assert.equal(called, false, 'fn must NOT run synchronously'); assert.equal(await p, 7); assert.equal(called, true);" },
        { name: 'passes through strings', code: "assert.equal(await mod.defer(() => 'hi'), 'hi');" },
        { name: "runs in a microtask, before any timer", code: "let ran = false; const p = mod.defer(() => { ran = true; return 'v'; }); assert.equal(ran, false); await Promise.resolve(); await Promise.resolve(); assert.equal(ran, true, 'a microtask runs before any timer'); assert.equal(await p, 'v');" },
      ],
      hints: [
        'Promise.resolve().then(fn) queues fn as a microtask.',
        'then() already returns a promise of the callback’s return value.',
      ],
      explanation:
        'Attaching fn as a reaction to an already-resolved promise queues it on the microtask queue — soon, but never mid-statement. The test proves the timing: the flag is still false right after the call, and true after one await. `.then(fn)` also wires the return value into the resulting promise for free.',
    }),
    codeEx({
      slug: 'schedule-macro',
      skills: ['async-control-flow'],
      title: 'Defer to a macrotask',
      prompt:
        'Export `scheduleMacro(fn)` that schedules `fn` via `setTimeout(..., 0)` — a **macrotask** — and returns a promise resolving to `fn()`’s return value. It must not run synchronously and must not run in a microtask.',
      difficulty: 2,
      starter: 'export function scheduleMacro(fn) {\n  // your code here\n}\n',
      solution: code`
        export function scheduleMacro(fn) {
          return new Promise((resolve) => {
            setTimeout(() => resolve(fn()), 0);
          });
        }
      `,
      tests: [
        { name: 'not sync, not a microtask', code: "assert.equal(typeof mod.scheduleMacro, 'function', 'export scheduleMacro'); let called = false; const p = mod.scheduleMacro(() => { called = true; return 'done'; }); assert.equal(called, false, 'not synchronous'); await Promise.resolve(); await Promise.resolve(); assert.equal(called, false, 'must not run during microtask drain'); assert.equal(await p, 'done'); assert.equal(called, true);" },
        { name: "resolves to the return value, even undefined", code: "assert.equal(await mod.scheduleMacro(() => 42), 42); assert.equal(await mod.scheduleMacro(() => undefined), undefined);" },
        { name: "queued behind an earlier timer", code: "const order = []; setTimeout(() => order.push('first'), 0); await mod.scheduleMacro(() => order.push('mine')); assert.deepStrictEqual(order, ['first', 'mine']);" },
      ],
      hints: [
        'Wrap setTimeout in new Promise; resolve with fn() inside the timer callback.',
        'The test awaits two flushed microtasks and checks fn STILL has not run — only a timer survives that.',
      ],
      explanation:
        'Promise.resolve().then would run too early (microtask); only a timer lands in the macrotask queue. Wrapping the callback-style setTimeout in `new Promise` so callers can await it is promisification — the whole next lesson. The two awaited microtasks in the test are a probe that distinguishes the queues.',
    }),
    codeEx({
      slug: 'is-thenable',
      skills: ['type-narrowing'],
      title: 'Detect a thenable',
      prompt:
        "Export `isThenable(v)` returning `true` when `v` is an object or function with a `.then` method (the duck-type `await` actually checks for), else `false`. `null` and primitives are not thenables.",
      difficulty: 2,
      starter: 'export function isThenable(v) {\n  // your code here\n}\n',
      solution: code`
        export function isThenable(v) {
          if (v === null) return false;
          if (typeof v !== 'object' && typeof v !== 'function') return false;
          return typeof v.then === 'function';
        }
      `,
      tests: [
        { name: 'real promise → true', code: "assert.equal(typeof mod.isThenable, 'function', 'export isThenable'); assert.equal(mod.isThenable(Promise.resolve(1)), true);" },
        { name: 'plain object with then() → true', code: 'assert.equal(mod.isThenable({ then() {} }), true);' },
        { name: 'number → false', code: 'assert.equal(mod.isThenable(5), false);' },
        { name: 'null → false', code: 'assert.equal(mod.isThenable(null), false);' },
        { name: 'object without then → false', code: 'assert.equal(mod.isThenable({}), false);' },
      ],
      hints: [
        "await treats anything with a callable then method as a promise; check for exactly that.",
        'Guard null first (typeof null is "object"!), then check typeof v.then.',
      ],
      explanation:
        '`await` and `.then` chaining do not check `instanceof Promise` — they duck-type: anything with a callable `.then` is treated as a promise. That is why promises from different libraries interoperate. The null guard reuses the typeof-null gotcha from the fundamentals course.',
    }),
    codeEx({
      slug: 'record-order-challenge',
      skills: ['async-control-flow'],
      title: 'Challenge: prove the ordering',
      prompt: code`
        Export \`recordOrder()\` returning a promise that resolves to the array
        \`['start', 'end', 'microtask', 'timeout']\` — built by actually scheduling the work:
        - push \`'start'\` synchronously
        - schedule pushing \`'timeout'\` with \`setTimeout(..., 0)\`
        - schedule pushing \`'microtask'\` with \`queueMicrotask\`
        - push \`'end'\` synchronously
        - resolve with the array only after the timeout entry has been pushed
        Hard-coding the array without scheduling defeats the point (and the structure above is the natural solution anyway).
      `,
      difficulty: 3,
      starter: 'export function recordOrder() {\n  // your code here\n}\n',
      solution: code`
        export function recordOrder() {
          return new Promise((resolve) => {
            const order = [];
            order.push('start');
            setTimeout(() => {
              order.push('timeout');
              resolve(order);
            }, 0);
            queueMicrotask(() => order.push('microtask'));
            order.push('end');
          });
        }
      `,
      tests: [
        { name: 'observed order matches the model', code: "assert.equal(typeof mod.recordOrder, 'function', 'export recordOrder'); const order = await mod.recordOrder(); assert.deepStrictEqual(order, ['start', 'end', 'microtask', 'timeout']);" },
        { name: 'fresh array per call', code: "const a = await mod.recordOrder(); const b = await mod.recordOrder(); assert.notStrictEqual(a, b); assert.deepStrictEqual(b, ['start', 'end', 'microtask', 'timeout']);" },
        { name: "concurrent calls do not share state", code: "const [a, b] = await Promise.all([mod.recordOrder(), mod.recordOrder()]); assert.deepStrictEqual(a, ['start', 'end', 'microtask', 'timeout']); assert.deepStrictEqual(b, ['start', 'end', 'microtask', 'timeout']); assert.notStrictEqual(a, b);" },
      ],
      hints: [
        'The executor runs synchronously — push start/end there and schedule the rest.',
        'The timer is the LAST thing to run, so it is the right place to resolve.',
      ],
      explanation:
        'The array is a flight recorder: each queue writes its entry when the event loop actually runs it, and the recorded order — sync pair first, microtask, then macrotask — is the ordering rule made observable. Resolving inside the timer works because the timer is provably last; this "resolve when the final event fires" move is how real code awaits multi-stage completion.',
    }),
  ]
);

// ---------- Lesson: callbacks-to-promises ----------

const promisesLesson = lesson(
  'callbacks-to-promises',
  'From Callbacks to Promises',
  `
## Why promises exist

Before promises, async APIs took **error-first callbacks**: \`loadUser(id, (err, user) => ...)\`. Nesting several of these produces the "pyramid of doom", and every level must remember to check \`err\`. A **promise** is an object representing a future result. It is in one of three states: **pending**, then settled exactly once as **fulfilled** (with a value) or **rejected** (with a reason, conventionally an \`Error\`).

### Worked example: wrapping a callback API

\`\`\`js
function loadUser(id, cb) {               // old style
  setTimeout(() => {
    if (id > 0) cb(null, { id });
    else cb(new Error('bad id'));
  }, 10);
}

function loadUserAsync(id) {              // promise wrapper
  return new Promise((resolve, reject) => {
    loadUser(id, (err, user) => {
      if (err) reject(err);
      else resolve(user);
    });
  });
}
\`\`\`

Line by line: \`new Promise(executor)\` runs the executor **immediately**, handing it two functions. We call the legacy API and translate its callback: error → \`reject\`, success → \`resolve\`. The promise settles when one of them is called — and only the **first** call counts; later resolve/reject calls are silently ignored. If the executor **throws**, the promise rejects with the thrown error automatically.

This translation is called **promisification**, and it is mechanical enough to automate — you will write the generic version below.

### Common mistakes

- Forgetting to \`reject\` on the error path — the promise then hangs pending forever.
- Calling \`resolve\` AND continuing into code that also calls \`reject\` — the second call is ignored, which can hide bugs.
- Rejecting with strings instead of \`Error\` objects (you lose the stack trace).
`,
  [
    quiz({
      slug: 'quiz-error-first',
      skills: ['error-handling'],
      prompt: 'In the Node error-first callback convention `fn(args, (err, result) => ...)`, how does the callback signal success?',
      options: [
        'err is a string describing success',
        'It is called with `(null, result)` — a null error in the first slot',
        'It is called with only one argument, the result, and no error slot at all',
        'It returns true',
      ],
      answer: 1,
      explanation:
        'The first parameter is reserved for the error: null/undefined there means success and the result rides in the second slot. Promisify wrappers rely on exactly this convention to decide between resolve and reject.',
    }),
    quiz({
      slug: 'quiz-promise-states',
      prompt: 'Which state transitions can a promise make?',
      options: [
        'pending → fulfilled → rejected, and it can keep switching each time it is awaited',
        'pending → fulfilled OR pending → rejected, exactly once — then it never changes',
        'fulfilled → pending when awaited again',
        'Any state to any state',
      ],
      answer: 1,
      explanation:
        'A promise settles once, permanently. Awaiting or .then-ing a settled promise any number of times just reads the stored outcome — it never re-runs the work or changes the state.',
    }),
    quiz({
      slug: 'quiz-resolve-once',
      prompt: 'Inside an executor you call `resolve("first")` and then `resolve("second")`. What does the promise fulfill with?',
      options: ["'second' — last call wins", "'first' — the first settle wins; later calls are ignored", 'An array of both', 'It rejects with an error about double resolution of the promise'],
      answer: 1,
      explanation:
        'Settling is one-shot: the first resolve or reject fixes the outcome and every later call is a silent no-op. This is a safety property — and the exact mechanism you will exploit when implementing race in a later lesson.',
    }),
    quiz({
      slug: 'quiz-executor-throw',
      prompt: 'The executor passed to `new Promise` throws an exception before calling resolve or reject. What happens?',
      options: [
        'The exception escapes synchronously to the caller of new Promise',
        'The promise stays pending forever',
        'The promise rejects with the thrown error',
        'The promise fulfills with undefined',
      ],
      answer: 2,
      explanation:
        'new Promise wraps the executor in a try/catch: a throw becomes a rejection. This is why `new Promise((res) => res(JSON.parse(s)))` safely rejects on bad JSON without any explicit reject call.',
    }),
    quiz({
      slug: 'quiz-pending-handlers',
      prompt: 'You attach `.then(fn)` to a promise that never settles. What happens to `fn`?',
      options: [
        'It runs after a default 30s timeout, with undefined as the value',
        'It never runs — handlers fire only when the promise settles',
        'It runs immediately with undefined',
        'It throws',
      ],
      answer: 1,
      explanation:
        'Reactions are scheduled by settlement. A forever-pending promise (e.g. an executor that forgot the reject path) quietly strands all its handlers — the "hung await" bug. Nothing errors; nothing happens.',
    }),
    quiz({
      slug: 'quiz-why-promisify',
      skills: ['async-control-flow'],
      prompt: 'What is the main win of wrapping callback APIs in promises?',
      options: [
        'Promises make the underlying operation faster, because the work moves off the main thread',
        'Results become composable values (chainable, awaitable, usable with Promise.all) with one error channel',
        'Callbacks stop being used internally',
        'It removes the need for error handling',
      ],
      answer: 1,
      explanation:
        'A promise reifies "a future result" into a value you can return, store, pass, chain, and aggregate. Error handling consolidates into catch/try-catch instead of an if (err) at every nesting level — flattening the pyramid of doom.',
    }),
    quiz({
      slug: 'quiz-resolve-vs-new',
      prompt: 'When should you reach for `new Promise(...)` instead of `Promise.resolve(value)` or just an async function?',
      options: [
        'Always — new Promise is more explicit about resolve and reject, so prefer it for every value you return',
        'Only when wrapping something that is NOT already promise-shaped: callback APIs, events, timers',
        'Whenever the value is an object',
        'Never — new Promise is deprecated',
      ],
      answer: 1,
      explanation:
        'new Promise exists to adapt foreign async styles (callbacks, events) into promises. If you already have a value, Promise.resolve; if you are writing async logic, an async function. Wrapping an existing promise in new Promise is the classic "explicit-construction antipattern".',
    }),
    outputEx({
      slug: 'output-resolve-then',
      code: code`
        const p = new Promise((resolve) => {
          resolve(5);
        });
        p.then((v) => console.log(v * 2));
        console.log('sync');
      `,
      explanation:
        "Even though the promise is ALREADY fulfilled when .then is attached, the reaction still runs as a microtask — never synchronously. So 'sync' prints before 10. Reactions are deferred unconditionally, which keeps ordering consistent.",
    }),
    outputEx({
      slug: 'output-resolve-once',
      code: code`
        const p = new Promise((resolve) => {
          resolve('first');
          resolve('second');
        });
        p.then((v) => console.log(v));
      `,
      explanation:
        "Only the first resolve settles the promise; the second is a no-op. The handler sees 'first'. One promise, one outcome, forever.",
    }),
    outputEx({
      slug: 'output-reject-catch',
      skills: ['async-control-flow', 'error-handling'],
      code: code`
        Promise.reject(new Error('boom'))
          .catch((err) => console.log('caught: ' + err.message));
        console.log('sync');
      `,
      difficulty: 2,
      hints: ['catch handlers are microtasks too.'],
      explanation:
        "The rejection is created synchronously but its catch handler runs as a microtask, after 'sync'. Attaching the catch in the same expression means the rejection is handled — no unhandled-rejection warning.",
    }),
    ...variants(
      [
        { slug: 'async-double', fn: 'asyncDouble', desc: 'is an async function returning its argument times 2', cases: [{ args: [4], expect: 8, await: true }, { args: [0], expect: 0, await: true }], sol: 'export async function asyncDouble(n) {\n  return n * 2;\n}', hint: 'Declare it async; return normally — the promise wrapping is automatic.', why: 'An async function ALWAYS returns a promise; `return n * 2` fulfills it with the value. The test awaits the call, unwrapping 8 from the promise of 8.' },
        { slug: 'async-greet', fn: 'asyncGreet', desc: "is an async function returning 'Hello, ' + name + '!'", cases: [{ args: ['Ada'], expect: 'Hello, Ada!', await: true }, { args: ['Bo'], expect: 'Hello, Bo!', await: true }], sol: "export async function asyncGreet(name) {\n  return 'Hello, ' + name + '!';\n}", hint: 'Same as a sync greet, with the async keyword.', why: 'The body is entirely synchronous; async only changes the return channel from value to promise-of-value. Callers cannot tell (and should not care) whether work inside was actually asynchronous.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export \`${p.fn}\` that ${p.desc}. (It returns a promise — the tests await it.)`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 1,
          starter: `export async function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'promise-of',
          title: 'Wrap a value',
          prompt: 'Export `promiseOf(v)` returning a promise already fulfilled with `v`.',
          starter: 'export function promiseOf(v) {\n  // your code here\n}\n',
          sol: 'export function promiseOf(v) {\n  return Promise.resolve(v);\n}',
          tests: [
            { name: 'resolves to the value', code: "assert.equal(typeof mod.promiseOf, 'function', 'export promiseOf'); const p = mod.promiseOf(5); assert.equal(typeof p.then, 'function', 'must return a promise'); assert.equal(await p, 5);" },
            { name: 'wraps objects', code: "assert.deepStrictEqual(await mod.promiseOf({ a: 1 }), { a: 1 });" },
            { name: "falsy values and arrays", code: "assert.equal(await mod.promiseOf(0), 0); assert.equal(await mod.promiseOf(null), null); assert.deepStrictEqual(await mod.promiseOf([1]), [1]);" },
          ],
          nudge: "Return a promise that is already fulfilled; nothing needs to wait.",
          hint: 'Promise.resolve(v) — or new Promise((res) => res(v)).',
          why: 'Promise.resolve is the shortcut for "already have the value, need the promise interface" — essential when an API must always return a promise but sometimes hits a synchronous cache.',
        },
        {
          slug: 'reject-with',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Build a rejection',
          prompt: "Export `rejectWith(msg)` returning a promise rejected with `new Error(msg)`.",
          starter: 'export function rejectWith(msg) {\n  // your code here\n}\n',
          sol: 'export function rejectWith(msg) {\n  return Promise.reject(new Error(msg));\n}',
          tests: [
            { name: 'rejects with the message', code: "assert.equal(typeof mod.rejectWith, 'function', 'export rejectWith'); await assert.rejects(mod.rejectWith('boom'), /boom/);" },
            { name: 'reason is an Error instance', code: "const reason = await mod.rejectWith('x').catch((e) => e); assert.equal(reason instanceof Error, true);" },
            { name: "nothing is thrown synchronously and the message is kept", code: "let p; assert.doesNotThrow(() => { p = mod.rejectWith(''); }); await assert.rejects(p, (e) => e instanceof Error && e.message === ''); await assert.rejects(mod.rejectWith('x y'), { message: 'x y' });" },
          ],
          nudge: "Return a promise that is already rejected, with a real Error object as the reason.",
          hint: 'Promise.reject(new Error(msg)).',
          why: 'Rejecting with an Error (never a bare string) preserves the stack trace and lets consumers match on .message. assert.rejects in the test is the standard way to assert a promise fails.',
        },
        {
          slug: 'even-or-reject',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Resolve or reject by rule',
          prompt: "Export `evenOrReject(n)` returning a promise: fulfill with the string `'even'` when `n` is even, reject with `new Error('odd: ' + n)` when odd.",
          starter: 'export function evenOrReject(n) {\n  // your code here\n}\n',
          sol: "export function evenOrReject(n) {\n  return new Promise((resolve, reject) => {\n    if (n % 2 === 0) resolve('even');\n    else reject(new Error('odd: ' + n));\n  });\n}",
          tests: [
            { name: 'even fulfills', code: "assert.equal(typeof mod.evenOrReject, 'function', 'export evenOrReject'); assert.equal(await mod.evenOrReject(4), 'even');" },
            { name: 'odd rejects with the number', code: "await assert.rejects(mod.evenOrReject(7), /odd: 7/);" },
            { name: "zero and negative numbers", code: "assert.equal(await mod.evenOrReject(0), 'even'); assert.equal(await mod.evenOrReject(-4), 'even'); await assert.rejects(mod.evenOrReject(-3), { message: 'odd: -3' });" },
          ],
          nudge: "Decide even or odd first, then settle the promise one way or the other.",
          hint: 'The executor receives BOTH resolve and reject — branch and call one.',
          why: 'The executor’s two functions are the promise’s only outputs: exactly one branch should call exactly one of them. This if/else-in-executor is the template for every condition-based promise.',
        },
        {
          slug: 'parse-json-async',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Lean on executor-throw',
          prompt: 'Export `parseJsonAsync(s)` returning a promise of `JSON.parse(s)` — fulfilled with the parsed value for valid JSON, rejected with the parse error for invalid JSON. Do not use try/catch.',
          starter: 'export function parseJsonAsync(s) {\n  // your code here (no try/catch needed)\n}\n',
          sol: 'export function parseJsonAsync(s) {\n  return new Promise((resolve) => resolve(JSON.parse(s)));\n}',
          tests: [
            { name: 'valid JSON fulfills', code: "assert.equal(typeof mod.parseJsonAsync, 'function', 'export parseJsonAsync'); assert.deepStrictEqual(await mod.parseJsonAsync('{\"a\":1}'), { a: 1 });" },
            { name: 'invalid JSON rejects', code: "await assert.rejects(mod.parseJsonAsync('{nope'), SyntaxError);" },
            { name: "JSON values that are not objects", code: "assert.equal(await mod.parseJsonAsync('0'), 0); assert.equal(await mod.parseJsonAsync('null'), null); await assert.rejects(mod.parseJsonAsync(''), SyntaxError);" },
          ],
          nudge: "A throw inside a promise executor rejects that promise.",
          hint: 'If JSON.parse throws inside the executor, the promise rejects automatically.',
          why: 'The executor’s built-in try/catch converts the SyntaxError from JSON.parse into a rejection — no explicit reject path needed. Knowing which errors are channeled automatically keeps wrappers short and complete.',
        },
        {
          slug: 'divide-async',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Guarded division',
          prompt: "Export `divideAsync(a, b)` returning a promise of `a / b`, rejecting with `new Error('divide by zero')` when `b` is 0.",
          starter: 'export function divideAsync(a, b) {\n  // your code here\n}\n',
          sol: "export function divideAsync(a, b) {\n  return new Promise((resolve, reject) => {\n    if (b === 0) reject(new Error('divide by zero'));\n    else resolve(a / b);\n  });\n}",
          tests: [
            { name: 'divides', code: "assert.equal(typeof mod.divideAsync, 'function', 'export divideAsync'); assert.equal(await mod.divideAsync(10, 4), 2.5);" },
            { name: 'zero divisor rejects', code: "await assert.rejects(mod.divideAsync(1, 0), /divide by zero/);" },
            { name: "a zero numerator and a negative divisor", code: "assert.equal(await mod.divideAsync(0, 5), 0); assert.equal(await mod.divideAsync(9, -3), -3); await assert.rejects(mod.divideAsync(0, 0), { message: 'divide by zero' });" },
          ],
          nudge: "Check the divisor before dividing; a zero divisor is the rejection case.",
          hint: 'Guard b === 0 → reject; otherwise resolve the quotient.',
          why: 'Synchronously, 1/0 is Infinity — not an error. Promoting the domain rule ("zero divisor is invalid") into an explicit rejection gives callers one consistent failure channel instead of a surprise Infinity downstream.',
        },
        {
          slug: 'sqrt-async',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Domain-checked sqrt',
          prompt: "Export `sqrtAsync(n)` returning a promise of `Math.sqrt(n)`, rejecting with `new Error('negative input')` when `n < 0`.",
          starter: 'export function sqrtAsync(n) {\n  // your code here\n}\n',
          sol: "export function sqrtAsync(n) {\n  return new Promise((resolve, reject) => {\n    if (n < 0) reject(new Error('negative input'));\n    else resolve(Math.sqrt(n));\n  });\n}",
          tests: [
            { name: 'sqrt of 9', code: "assert.equal(typeof mod.sqrtAsync, 'function', 'export sqrtAsync'); assert.equal(await mod.sqrtAsync(9), 3);" },
            { name: 'zero is fine', code: 'assert.equal(await mod.sqrtAsync(0), 0);' },
            { name: 'negative rejects', code: "await assert.rejects(mod.sqrtAsync(-1), /negative input/);" },
          ],
          nudge: "Check for a negative input first; that is the rejection case.",
          hint: 'Same validate-then-settle shape as divideAsync.',
          why: 'Math.sqrt(-1) silently returns NaN — the quiet-failure cousin of Infinity. An explicit rejection turns a value that would poison later math into an immediate, catchable error at the source.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'delayed-echo',
      skills: ['async-control-flow'],
      title: 'Your first timed promise',
      prompt: 'Export `delayedEcho(v)` returning a promise that fulfills with `v` after a `setTimeout` of 5 milliseconds — built with `new Promise`.',
      difficulty: 2,
      starter: 'export function delayedEcho(v) {\n  // your code here\n}\n',
      solution: code`
        export function delayedEcho(v) {
          return new Promise((resolve) => {
            setTimeout(() => resolve(v), 5);
          });
        }
      `,
      tests: [
        { name: 'echoes after the delay', code: "assert.equal(typeof mod.delayedEcho, 'function', 'export delayedEcho'); assert.equal(await mod.delayedEcho('hi'), 'hi');" },
        { name: 'not settled synchronously', code: "let settled = false; const p = mod.delayedEcho(1).then(() => { settled = true; }); await Promise.resolve(); assert.equal(settled, false, 'should still be pending right after creation'); await p;" },
        { name: "objects and falsy values come through unchanged", code: "const o = { k: 1 }; assert.equal(await mod.delayedEcho(o), o); assert.equal(await mod.delayedEcho(0), 0);" },
      ],
      hints: [
        'The executor starts the timer; the timer callback calls resolve(v).',
        'setTimeout(() => resolve(v), 5) — an arrow, so resolve is called LATER, not now.',
      ],
      explanation:
        'The smallest real promisification: a timer (callback-style) becomes an awaitable value. The arrow wrapper matters — `setTimeout(resolve(v), 5)` would call resolve immediately and pass its undefined result to setTimeout, the reference-vs-call bug yet again. This shape grows into the delay utility of the final lesson.',
    }),
    codeEx({
      slug: 'load-user-async',
      skills: ['async-control-flow', 'error-handling'],
      title: 'Wrap one callback API',
      prompt:
        'The starter contains a legacy error-first function `loadUser(id, cb)`. Export `loadUserAsync(id)` that wraps it in a promise: fulfill with the user object, reject with the error.',
      difficulty: 2,
      starter: code`
        // legacy API — do not modify
        function loadUser(id, cb) {
          setTimeout(() => {
            if (id > 0) cb(null, { id, name: 'user' + id });
            else cb(new Error('bad id: ' + id));
          }, 5);
        }

        export function loadUserAsync(id) {
          // wrap loadUser in a new Promise
        }
      `,
      solution: code`
        function loadUser(id, cb) {
          setTimeout(() => {
            if (id > 0) cb(null, { id, name: 'user' + id });
            else cb(new Error('bad id: ' + id));
          }, 5);
        }

        export function loadUserAsync(id) {
          return new Promise((resolve, reject) => {
            loadUser(id, (err, user) => {
              if (err) reject(err);
              else resolve(user);
            });
          });
        }
      `,
      tests: [
        { name: 'fulfills with the user', code: "assert.equal(typeof mod.loadUserAsync, 'function', 'export loadUserAsync'); assert.deepStrictEqual(await mod.loadUserAsync(1), { id: 1, name: 'user1' });" },
        { name: 'rejects on bad id', code: "await assert.rejects(mod.loadUserAsync(0), /bad id: 0/);" },
        { name: "negative ids reject; parallel calls get their own users", code: "await assert.rejects(mod.loadUserAsync(-1), /bad id: -1/); const [a, b] = await Promise.all([mod.loadUserAsync(2), mod.loadUserAsync(3)]); assert.deepStrictEqual([a.name, b.name], ['user2', 'user3']);" },
      ],
      hints: [
        'Call loadUser inside the executor; the callback decides resolve vs reject.',
        'if (err) reject(err); else resolve(user); — the whole translation.',
      ],
      explanation:
        'The wrapper changes the interface, not the behavior: the same timer and the same branching now surface as a promise. The err-check-then-settle callback is the universal adapter between the two async styles — once you can write it for one function, you can write it for all of them (next exercise).',
    }),
    codeEx({
      slug: 'wait-from-cb',
      skills: ['async-control-flow'],
      title: 'Promisify a timer helper',
      prompt:
        "The starter has `waitCb(ms, cb)` which calls `cb(null, 'waited')` after `ms` milliseconds. Export `wait(ms)` returning a promise of that result.",
      difficulty: 2,
      starter: code`
        // legacy API — do not modify
        function waitCb(ms, cb) {
          setTimeout(() => cb(null, 'waited'), ms);
        }

        export function wait(ms) {
          // your code here
        }
      `,
      solution: code`
        function waitCb(ms, cb) {
          setTimeout(() => cb(null, 'waited'), ms);
        }

        export function wait(ms) {
          return new Promise((resolve, reject) => {
            waitCb(ms, (err, result) => {
              if (err) reject(err);
              else resolve(result);
            });
          });
        }
      `,
      tests: [
        { name: 'resolves with waited', code: "assert.equal(typeof mod.wait, 'function', 'export wait'); assert.equal(await mod.wait(5), 'waited');" },
        { name: 'returns a promise', code: "const p = mod.wait(1); assert.equal(typeof p.then, 'function'); await p;" },
      ],
      hints: ['Identical adapter shape to loadUserAsync — translate the callback into resolve/reject.'],
      explanation:
        'Even an API that "cannot fail" gets the full err-first translation — the error branch costs nothing and stays correct if the legacy function ever grows a failure path. A promisified wait is the seed of the delay utility the last lesson builds on.',
    }),
    codeEx({
      slug: 'promisify-generic',
      reviewOf: 'async-js/foundations/callbacks-to-promises/promisify-all-challenge',
      skills: ['async-control-flow', 'higher-order-functions'],
      title: 'Generic promisify',
      prompt: code`
        Export \`promisify(fn)\` where \`fn\` follows the Node convention: its LAST argument is an error-first callback \`(err, result)\`.
        Return a new function that takes the same leading arguments and returns a promise — rejecting with \`err\` or fulfilling with \`result\`.
      `,
      difficulty: 2,
      starter: 'export function promisify(fn) {\n  // return (...args) => new Promise(...)\n}\n',
      solution: code`
        export function promisify(fn) {
          return (...args) =>
            new Promise((resolve, reject) => {
              fn(...args, (err, result) => {
                if (err) reject(err);
                else resolve(result);
              });
            });
        }
      `,
      tests: [
        { name: 'wraps a succeeding fn', code: "assert.equal(typeof mod.promisify, 'function', 'export promisify'); const addCb = (a, b, cb) => setTimeout(() => cb(null, a + b), 2); const add = mod.promisify(addCb); assert.equal(await add(2, 3), 5);" },
        { name: 'wraps a failing fn', code: "const failCb = (x, cb) => setTimeout(() => cb(new Error('nope: ' + x)), 2); const fail = mod.promisify(failCb); await assert.rejects(fail('a'), /nope: a/);" },
        { name: 'works with zero leading args', code: "const pingCb = (cb) => cb(null, 'pong'); const ping = mod.promisify(pingCb); assert.equal(await ping(), 'pong');" },
      ],
      hints: [
        'Rest-collect the leading args; append your own callback as the last argument.',
        'The appended callback is the same err-check adapter you wrote twice already.',
      ],
      explanation:
        'All three layers of the course meet here: a factory (takes fn, returns fn), rest/spread forwarding, and the resolve/reject adapter. Because the convention fixes WHERE the callback goes (last) and its shape (err-first), one wrapper covers every conforming API — this is util.promisify from Node’s standard library, reimplemented.',
    }),
    codeEx({
      slug: 'promisify-all-challenge',
      skills: ['higher-order-functions', 'async-control-flow'],
      title: 'Challenge: promisify an object',
      prompt: code`
        Export \`promisifyAll(obj)\` returning a NEW object with the same keys:
        - every function property is replaced by its promisified version (error-first, callback-last convention)
        - non-function properties are copied as-is
        The input object must not be modified.
      `,
      difficulty: 3,
      starter: 'export function promisifyAll(obj) {\n  // your code here\n}\n',
      solution: code`
        function promisify(fn) {
          return (...args) =>
            new Promise((resolve, reject) => {
              fn(...args, (err, result) => {
                if (err) reject(err);
                else resolve(result);
              });
            });
        }

        export function promisifyAll(obj) {
          const out = {};
          for (const key of Object.keys(obj)) {
            const value = obj[key];
            out[key] = typeof value === 'function' ? promisify(value) : value;
          }
          return out;
        }
      `,
      tests: [
        { name: 'methods become awaitable', code: "assert.equal(typeof mod.promisifyAll, 'function', 'export promisifyAll'); const legacy = { double: (n, cb) => cb(null, n * 2), fail: (cb) => cb(new Error('always')) }; const api = mod.promisifyAll(legacy); assert.equal(await api.double(21), 42); await assert.rejects(api.fail(), /always/);" },
        { name: 'non-functions copied', code: "const api = mod.promisifyAll({ version: 3, ping: (cb) => cb(null, 'pong') }); assert.equal(api.version, 3); assert.equal(await api.ping(), 'pong');" },
        { name: 'input object untouched', code: "const legacy = { f: (cb) => cb(null, 1) }; const original = legacy.f; mod.promisifyAll(legacy); assert.strictEqual(legacy.f, original, 'must not modify the input');" },
      ],
      hints: [
        'Loop Object.keys; branch on typeof value === "function".',
        'Reuse the promisify shape from the previous exercise as an internal helper.',
        'Build a NEW object — purity rules apply to API wrappers too.',
      ],
      explanation:
        'Mapping a transformation over an object’s function properties modernizes a whole legacy module in one call — exactly what Bluebird’s promisifyAll did for the pre-promise Node ecosystem. The typeof dispatch, the pure copy, and the promisify adapter are all techniques from earlier lessons composed into a genuinely useful tool.',
    }),
  ]
);

// ---------- Lesson: promise-chaining ----------

const chainingLesson = lesson(
  'promise-chaining',
  'Promise Chaining',
  `
## Every .then returns a NEW promise

\`.then(fn)\` does not modify the promise it is called on — it returns a **new promise** for \`fn\`'s result. That is what makes chains work:

\`\`\`js
Promise.resolve(2)
  .then((v) => v * 3)        // returns 6        → next promise fulfills with 6
  .then((v) => v + 1)        // returns 7
  .then((v) => console.log(v)); // 7
\`\`\`

Line by line: each handler receives the PREVIOUS handler's return value. Return a plain value and the next promise fulfills with it. Return a **promise** and the chain waits for it and adopts its outcome (no nested promise-of-promise — it flattens). Return **nothing** and the next handler receives \`undefined\` — the most common chaining bug.

### Errors travel down the chain

A rejection (or a \`throw\` inside any handler) **skips** every following \`.then\` until it hits a \`.catch\`:

\`\`\`js
Promise.reject(new Error('boom'))
  .then((v) => v + 1)                      // skipped
  .catch((err) => 'recovered')             // handles it, returns a value
  .then((v) => console.log(v));            // 'recovered' — chain continues!
\`\`\`

A \`.catch\` that returns normally **heals** the chain: everything after it runs on the success track. \`.finally(fn)\` runs on both tracks and passes the outcome through untouched — it is for cleanup, not transformation.

### Common mistakes

- Forgetting \`return\` inside a \`.then\` — downstream handlers get \`undefined\`.
- \`.then(onFulfilled, onRejected)\`: the second argument does NOT catch errors thrown by \`onFulfilled\` — a separate \`.catch\` does.
`,
  [
    quiz({
      slug: 'quiz-then-returns-new',
      prompt: 'What does `p.then(fn)` return?',
      options: [
        'The same promise p, so that further calls chain onto it',
        'A NEW promise representing fn’s eventual result',
        'fn’s return value directly',
        'undefined',
      ],
      answer: 1,
      explanation:
        'Each .then manufactures a fresh promise. The chain is a series of distinct promises, each fed by the previous handler’s result — p itself is never changed by attaching handlers.',
    }),
    quiz({
      slug: 'quiz-return-promise',
      prompt: 'Inside a `.then`, your handler returns ANOTHER promise. What does the next `.then` in the chain receive?',
      options: [
        'The promise object itself',
        'undefined',
        'The value that inner promise eventually fulfills with; the chain waits and flattens',
        'An array containing the promise, which the next then receives unchanged',
      ],
      answer: 2,
      explanation:
        'Returning a promise from a handler makes the chain adopt it: the next link waits for it to settle and receives its VALUE (or its rejection). This flattening is what lets you sequence async steps without nesting.',
    }),
    quiz({
      slug: 'quiz-catch-position',
      skills: ['error-handling'],
      prompt: 'A rejection happens in the FIRST step of a five-step .then chain with one .catch at the very end. Which handlers run?',
      options: [
        'All five .then handlers, then the catch',
        'None of the .then handlers — the rejection skips straight to the catch',
        'Only the first .then',
        'The catch runs first, and then all five of the .then handlers run in order',
      ],
      answer: 1,
      explanation:
        'Rejections propagate past every .then (their success handlers are skipped) until a rejection handler appears. One trailing .catch therefore covers the whole chain above it — the chain analog of one try/catch around many statements.',
    }),
    quiz({
      slug: 'quiz-then-two-args',
      prompt: 'What is the difference between `.then(onOk, onErr)` and `.then(onOk).catch(onErr)`?',
      options: [
        'No difference',
        'In the two-argument form, onErr does NOT catch errors thrown by onOk; a separate .catch does',
        'The two-argument form is faster because it creates one promise fewer, so it should be preferred',
        '.catch only handles TypeErrors',
      ],
      answer: 1,
      explanation:
        'The pair passed to one .then watch the SAME upstream promise; onErr cannot see what onOk throws. A .catch placed after watches the new promise, so it covers both the upstream rejection and onOk’s own failures — which is why the chained form is the default choice.',
    }),
    quiz({
      slug: 'quiz-finally-arg',
      prompt: 'What does the callback passed to `.finally(fn)` receive, and what happens to the chain’s value?',
      options: [
        'It receives the value or the error, and its return value replaces the outcome',
        'It receives nothing, and the original outcome passes through unchanged',
        'It receives the value only on success',
        'It receives a boolean indicating success',
      ],
      answer: 1,
      explanation:
        'finally is for cleanup that must run either way (close the spinner, release the lock) — it gets no arguments and its normal return value is ignored; the settled outcome flows past it untouched.',
    }),
    outputEx({
      slug: 'output-value-chain',
      code: code`
        Promise.resolve(2)
          .then((v) => v * 3)
          .then((v) => {
            console.log('mid: ' + v);
            return v + 1;
          })
          .then((v) => console.log('end: ' + v));
      `,
      explanation:
        'Each handler’s return value becomes the next handler’s argument: 2 → ×3 → 6 (logged as mid), → +1 → 7 (logged as end). The chain is a pipeline — composition from the functions course, stretched over time.',
    }),
    outputEx({
      slug: 'output-catch-recover',
      skills: ['async-control-flow', 'error-handling'],
      code: code`
        Promise.reject(new Error('boom'))
          .then((v) => console.log('skipped: ' + v))
          .catch((err) => {
            console.log('caught: ' + err.message);
            return 'recovered';
          })
          .then((v) => console.log('after: ' + v));
      `,
      difficulty: 2,
      hints: ['The rejection skips the .then; what track is the chain on AFTER the catch returns normally?'],
      explanation:
        "The first .then is skipped (its promise is rejected). The catch handles the error AND returns a value, so the chain flips back to the success track: the final .then receives 'recovered'. catch-and-return is the chain’s recovery mechanism.",
    }),
    outputEx({
      slug: 'output-missing-return',
      skills: ['async-control-flow'],
      code: code`
        Promise.resolve(10)
          .then((v) => {
            v * 2; // oops — no return
          })
          .then((v) => console.log(typeof v, v));
      `,
      difficulty: 2,
      hints: ['What does a function with no return statement produce?'],
      explanation:
        "The first handler computes 20 and throws it away — a function without return produces undefined, so the next link receives undefined ('undefined undefined'). The silent killer of promise chains: always return what the next step needs.",
    }),
    outputEx({
      slug: 'output-throw-in-then',
      skills: ['async-control-flow', 'error-handling'],
      code: code`
        Promise.resolve('ok')
          .then((v) => {
            throw new Error('mid-chain failure');
          })
          .then(() => console.log('never'))
          .catch((err) => console.log('caught: ' + err.message));
      `,
      difficulty: 2,
      hints: ['A throw inside a handler rejects the promise that .then returned.'],
      explanation:
        "Throwing inside a .then handler rejects the NEW promise that .then created — identical in effect to returning Promise.reject. The next .then is skipped and the catch fires. Both rejection sources (upstream and in-handler) funnel into the same channel.",
    }),
    outputEx({
      slug: 'output-finally-passthrough',
      code: code`
        Promise.resolve(42)
          .finally(() => {
            console.log('cleanup');
            return 999; // ignored
          })
          .then((v) => console.log('value: ' + v));
      `,
      difficulty: 2,
      hints: ['finally cannot change a fulfillment value.'],
      explanation:
        "finally runs its cleanup ('cleanup') but its return value is discarded — the original 42 flows through to the .then. Use finally for spinners and locks precisely because it cannot accidentally rewrite the result.",
    }),
    outputEx({
      slug: 'output-chain-flattening',
      skills: ['async-control-flow'],
      code: code`
        Promise.resolve(2)
          .then((v) => Promise.resolve(v * 10))
          .then((v) => console.log('got: ' + v));
      `,
      difficulty: 2,
      hints: ['What arrives at the second .then — a promise, or its value?'],
      explanation:
        "The first handler returns a PROMISE of 20; the chain waits for it and hands the second handler the unwrapped 20 — 'got: 20'. No promise-of-promise ever reaches your code: flattening keeps chains one level deep no matter how many async steps return promises.",
    }),
    outputEx({
      slug: 'output-branch-vs-chain',
      code: code`
        const p = Promise.resolve(5);
        p.then((v) => console.log('a: ' + (v + 1)));
        p.then((v) => console.log('b: ' + (v * 2)));
      `,
      difficulty: 2,
      hints: ['Two .then calls on the SAME promise — not a chain.'],
      explanation:
        'This is branching, not chaining: both handlers are attached to the original promise, so both receive 5 (a: 6, b: 10, in attachment order). Chaining would feed 6 into the second handler. Where you attach determines what you receive.',
    }),
    ...variants(
      [
        {
          slug: 'chain-double-twice',
          skills: ['async-control-flow'],
          title: 'Two-link chain',
          prompt: 'Export `chainDouble(n)`: start from `Promise.resolve(n)` and chain TWO `.then` steps that each double the value; return the final promise (n → 4n).',
          starter: 'export function chainDouble(n) {\n  // your code here\n}\n',
          sol: 'export function chainDouble(n) {\n  return Promise.resolve(n)\n    .then((v) => v * 2)\n    .then((v) => v * 2);\n}',
          tests: [
            { name: '3 → 12', code: "assert.equal(typeof mod.chainDouble, 'function', 'export chainDouble'); assert.equal(await mod.chainDouble(3), 12);" },
            { name: 'returns a promise', code: "const p = mod.chainDouble(1); assert.equal(typeof p.then, 'function'); assert.equal(await p, 4);" },
            { name: "zero and negative inputs", code: "assert.equal(await mod.chainDouble(0), 0); assert.equal(await mod.chainDouble(-2.5), -10);" },
          ],
          nudge: "Each then receives the previous value and returns the next one.",
          hint: 'Each .then returns the doubled value so the next link receives it.',
          why: 'Each handler RETURNS its result — delete either return (or use braces without one) and the chain degrades to undefined. Returning the whole chain lets the caller await the final link.',
        },
        {
          slug: 'extract-field',
          skills: ['async-control-flow'],
          title: 'Pluck from a promise',
          prompt: 'Export `extractField(p, key)` where `p` is a promise of an object; return a promise of `obj[key]`.',
          starter: 'export function extractField(p, key) {\n  // your code here\n}\n',
          sol: 'export function extractField(p, key) {\n  return p.then((obj) => obj[key]);\n}',
          tests: [
            { name: 'plucks name', code: "assert.equal(typeof mod.extractField, 'function', 'export extractField'); assert.equal(await mod.extractField(Promise.resolve({ name: 'ada', age: 36 }), 'name'), 'ada');" },
            { name: 'missing key → undefined', code: "assert.equal(await mod.extractField(Promise.resolve({}), 'zz'), undefined);" },
            { name: "falsy values and rejections pass through", code: "assert.equal(await mod.extractField(Promise.resolve({ n: 0 }), 'n'), 0); await assert.rejects(mod.extractField(Promise.reject(new Error('down')), 'n'), /down/);" },
          ],
          nudge: "Wait for the object, then return the one property from inside then.",
          hint: 'One .then that returns the property.',
          why: 'Transforming a promise’s eventual value is map-for-promises: the .then handler is the makePropGetter idea applied asynchronously. Note you never need the value NOW — you return a promise of the transformed future.',
        },
        {
          slug: 'or-default',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Recover with a default',
          prompt: 'Export `orDefault(p, fallback)` returning a promise that fulfills with `p`’s value — or with `fallback` if `p` rejects.',
          starter: 'export function orDefault(p, fallback) {\n  // your code here\n}\n',
          sol: 'export function orDefault(p, fallback) {\n  return p.catch(() => fallback);\n}',
          tests: [
            { name: 'passes success through', code: "assert.equal(typeof mod.orDefault, 'function', 'export orDefault'); assert.equal(await mod.orDefault(Promise.resolve(5), 0), 5);" },
            { name: 'rejection becomes the fallback', code: "assert.equal(await mod.orDefault(Promise.reject(new Error('x')), 'default'), 'default');" },
            { name: "a falsy success value is kept", code: "assert.equal(await mod.orDefault(Promise.resolve(0), 9), 0); assert.equal(await mod.orDefault(Promise.resolve(null), 'x'), null); assert.equal(await mod.orDefault(Promise.reject(new Error('e')), undefined), undefined);" },
          ],
          nudge: "Success passes through untouched; only a rejection is replaced.",
          hint: 'A single .catch that returns the fallback.',
          why: 'catch-and-return converts the failure track back to success with a chosen value — withDefault from the composition lesson, for the async error channel. Success flows past the catch untouched.',
        },
        {
          slug: 'length-of-upper',
          skills: ['async-control-flow'],
          title: 'Two transformations',
          prompt: 'Export `lengthOfUpper(p)` where `p` is a promise of a string: chain one `.then` that upper-cases it and a SECOND `.then` that returns its length.',
          starter: 'export function lengthOfUpper(p) {\n  // your code here\n}\n',
          sol: 'export function lengthOfUpper(p) {\n  return p.then((s) => s.toUpperCase()).then((s) => s.length);\n}',
          tests: [
            { name: 'hello → 5', code: "assert.equal(typeof mod.lengthOfUpper, 'function', 'export lengthOfUpper'); assert.equal(await mod.lengthOfUpper(Promise.resolve('hello')), 5);" },
            { name: 'empty string → 0', code: "assert.equal(await mod.lengthOfUpper(Promise.resolve('')), 0);" },
            { name: "the length is measured after upper-casing", code: "assert.equal(await mod.lengthOfUpper(Promise.resolve('\\u00df')), 2, 'the sharp s upper-cases to SS'); assert.equal(await mod.lengthOfUpper(Promise.resolve('a b')), 3);" },
          ],
          nudge: "Two links: the first returns the upper-cased string, the second its length.",
          hint: 'Return the string from link one so link two can measure it.',
          why: 'Splitting steps across links keeps each handler single-purpose and shows the data handoff explicitly. One combined handler would work too — chains let you choose the granularity.',
        },
        {
          slug: 'safe-parse-chain',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Parse with a safety net',
          prompt: "Export `safeParse(s)`: build a chain starting at `Promise.resolve(s)` that parses it as JSON and fulfills with the result — or with `null` if parsing throws. Use .then/.catch, not try/catch.",
          starter: 'export function safeParse(s) {\n  // your code here\n}\n',
          sol: 'export function safeParse(s) {\n  return Promise.resolve(s)\n    .then((raw) => JSON.parse(raw))\n    .catch(() => null);\n}',
          tests: [
            { name: 'valid JSON parses', code: "assert.equal(typeof mod.safeParse, 'function', 'export safeParse'); assert.deepStrictEqual(await mod.safeParse('[1,2]'), [1, 2]);" },
            { name: 'invalid → null', code: "assert.equal(await mod.safeParse('{broken'), null);" },
            { name: "valid but falsy JSON is not null", code: "assert.equal(await mod.safeParse('0'), 0); assert.equal(await mod.safeParse('false'), false); assert.equal(await mod.safeParse('{'), null);" },
          ],
          nudge: "Start from Promise.resolve(s); a parse error becomes a rejection you can catch.",
          hint: 'A throw inside .then rejects the link; the .catch converts it to null.',
          why: 'JSON.parse throwing inside the handler rejects that link, and the catch absorbs it into null — the executor-throw trick from last lesson, relocated into a chain. Error channel in, plain value out.',
        },
        {
          slug: 'tap-chain',
          skills: ['async-control-flow'],
          title: 'Observe without changing',
          prompt: 'Export `tap(p, fn)`: call `fn` with `p`’s fulfilled value (for logging/metrics) but return a promise that fulfills with the ORIGINAL value, not fn’s result.',
          starter: 'export function tap(p, fn) {\n  // your code here\n}\n',
          sol: 'export function tap(p, fn) {\n  return p.then((v) => {\n    fn(v);\n    return v;\n  });\n}',
          tests: [
            { name: 'fn sees the value, chain keeps it', code: "assert.equal(typeof mod.tap, 'function', 'export tap'); const seen = []; const out = await mod.tap(Promise.resolve(7), (v) => seen.push(v)); assert.equal(out, 7); assert.deepStrictEqual(seen, [7]);" },
            { name: 'fn result is ignored', code: "assert.equal(await mod.tap(Promise.resolve('keep'), () => 'discard'), 'keep');" },
            { name: "fn runs once, and a rejection skips it", code: "let calls = 0; assert.equal(await mod.tap(Promise.resolve(0), () => { calls++; return 99; }), 0); assert.equal(calls, 1); await assert.rejects(mod.tap(Promise.reject(new Error('no')), () => { calls++; }), /no/); assert.equal(calls, 1);" },
          ],
          nudge: "fn only observes the value; the chain must still carry the original value.",
          hint: 'Call fn, then return v — explicitly.',
          why: 'The explicit `return v` is the whole trick: without it the side-effect callback’s undefined (or its return value) would leak into the chain. tap is the chain-safe way to peek — debugging pipelines without rerouting them.',
        },
        {
          slug: 'chain-all-fns',
          reviewOf: 'async-js/foundations/promise-chaining/sequential-chain-challenge',
          skills: ['async-control-flow', 'higher-order-functions'],
          title: 'Chain an array of steps',
          prompt: 'Export `chainAll(p, fns)`: attach each function in `fns` as a successive `.then` link onto `p` and return the final promise. Empty array → a promise of `p`’s own value.',
          starter: 'export function chainAll(p, fns) {\n  // your code here\n}\n',
          sol: 'export function chainAll(p, fns) {\n  let chain = p;\n  for (const fn of fns) {\n    chain = chain.then(fn);\n  }\n  return chain;\n}',
          tests: [
            { name: 'three links', code: "assert.equal(typeof mod.chainAll, 'function', 'export chainAll'); assert.equal(await mod.chainAll(Promise.resolve(1), [(v) => v + 1, (v) => v * 10, (v) => v - 2]), 18);" },
            { name: 'empty fns → original value', code: "assert.equal(await mod.chainAll(Promise.resolve('same'), []), 'same');" },
            { name: 'async step is awaited (flattening)', code: "assert.equal(await mod.chainAll(Promise.resolve(2), [(v) => Promise.resolve(v * 5), (v) => v + 1]), 11);" },
          ],
          nudge: "Start from p and add one then per function, in order.",
          hint: 'Reassign: chain = chain.then(fn) — pipe(), but each step may be async.',
          why: 'Because .then returns a new promise, reassigning in a loop builds the chain dynamically — pipe() from the composition lesson lifted into async. The third test shows flattening doing its job: a step returning a promise is awaited before the next step runs.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'rename-user-chain',
      skills: ['async-control-flow'],
      title: 'Reshape through a chain',
      prompt:
        "Export `fullNameOf(p)` where `p` is a promise of `{ first, last }`: return a promise of the object `{ fullName }` where fullName is `first + ' ' + last`.",
      difficulty: 2,
      starter: 'export function fullNameOf(p) {\n  // your code here\n}\n',
      solution: "export function fullNameOf(p) {\n  return p.then((user) => ({ fullName: user.first + ' ' + user.last }));\n}",
      tests: [
        { name: 'combines the names', code: "assert.equal(typeof mod.fullNameOf, 'function', 'export fullNameOf'); assert.deepStrictEqual(await mod.fullNameOf(Promise.resolve({ first: 'Ada', last: 'Lovelace' })), { fullName: 'Ada Lovelace' });" },
        { name: 'another shape', code: "assert.deepStrictEqual(await mod.fullNameOf(Promise.resolve({ first: 'Grace', last: 'Hopper' })), { fullName: 'Grace Hopper' });" },
        { name: "only fullName is returned", code: "assert.deepStrictEqual(await mod.fullNameOf(Promise.resolve({ first: 'A', last: 'B', age: 3 })), { fullName: 'A B' });" },
      ],
      hints: [
        'One .then returning a NEW object literal.',
        'An arrow returning an object needs parentheses: (user) => ({ ... }) — braces alone would be a block.',
      ],
      explanation:
        'Reshaping API responses into the form your UI wants is the most common .then in real code. The `({ ... })` parentheses are load-bearing: without them the arrow body is parsed as a block and the handler returns undefined — the missing-return bug in camouflage.',
    }),
    codeEx({
      slug: 'describe-settled',
      skills: ['async-control-flow', 'error-handling'],
      title: 'Describe any outcome',
      prompt: code`
        Export \`describeSettled(p)\` returning a promise that ALWAYS fulfills:
        - if \`p\` fulfills with v → \`{ status: 'fulfilled', value: v }\`
        - if \`p\` rejects with an Error → \`{ status: 'rejected', reason: error.message }\`
      `,
      difficulty: 2,
      starter: 'export function describeSettled(p) {\n  // your code here\n}\n',
      solution: code`
        export function describeSettled(p) {
          return p.then(
            (value) => ({ status: 'fulfilled', value }),
            (err) => ({ status: 'rejected', reason: err.message })
          );
        }
      `,
      tests: [
        { name: 'fulfilled shape', code: "assert.equal(typeof mod.describeSettled, 'function', 'export describeSettled'); assert.deepStrictEqual(await mod.describeSettled(Promise.resolve(5)), { status: 'fulfilled', value: 5 });" },
        { name: 'rejected shape', code: "assert.deepStrictEqual(await mod.describeSettled(Promise.reject(new Error('oops'))), { status: 'rejected', reason: 'oops' });" },
        { name: "undefined values and empty messages", code: "assert.deepStrictEqual(await mod.describeSettled(Promise.resolve(undefined)), { status: 'fulfilled', value: undefined }); assert.deepStrictEqual(await mod.describeSettled(Promise.reject(new Error(''))), { status: 'rejected', reason: '' });" },
      ],
      hints: [
        "Both outcomes must end on the success track, each with its own description object.",
        'The two-argument .then(onOk, onErr) is the right tool here — each branch returns a description object.',
      ],
      explanation:
        'Converting both outcomes into plain data on the success track means callers can await without try/catch — failures become inspectable values. This is Promise.allSettled’s per-promise shape, built by hand; you will use it to implement settleAll in the error-handling lesson.',
    }),
    codeEx({
      slug: 'sequential-chain-challenge',
      skills: ['async-control-flow'],
      title: 'Challenge: sequence over an array',
      prompt: code`
        Export \`sequentialChain(values, fn)\` where \`fn(value)\` returns a promise.
        Process the values STRICTLY one after another (never overlapping), collecting the resolved results in order, and return a promise of the results array.
        Build it with promise chaining (a loop that extends a chain) — the tests detect overlapping calls.
      `,
      difficulty: 3,
      starter: 'export function sequentialChain(values, fn) {\n  // your code here\n}\n',
      solution: code`
        export function sequentialChain(values, fn) {
          const results = [];
          let chain = Promise.resolve();
          for (const value of values) {
            chain = chain
              .then(() => fn(value))
              .then((result) => {
                results.push(result);
              });
          }
          return chain.then(() => results);
        }
      `,
      tests: [
        { name: 'results in input order', code: "assert.equal(typeof mod.sequentialChain, 'function', 'export sequentialChain'); const out = await mod.sequentialChain([1, 2, 3], (v) => Promise.resolve(v * 2)); assert.deepStrictEqual(out, [2, 4, 6]);" },
        { name: 'calls never overlap', code: "let active = 0; let maxActive = 0; const fn = (v) => { active += 1; if (active > maxActive) maxActive = active; return new Promise((resolve) => setTimeout(() => { active -= 1; resolve(v); }, 5)); }; const out = await mod.sequentialChain(['a', 'b', 'c'], fn); assert.deepStrictEqual(out, ['a', 'b', 'c']); assert.equal(maxActive, 1, 'fn calls must run one at a time');" },
        { name: 'empty input → []', code: 'assert.deepStrictEqual(await mod.sequentialChain([], () => Promise.resolve(1)), []);' },
      ],
      hints: [
        'Seed with Promise.resolve(); each value extends the chain with .then(() => fn(value)).',
        'The () => wrapper is the key: fn must not be CALLED until the chain reaches that link.',
        'Collect results in a closure array; resolve with it after the last link.',
      ],
      explanation:
        'The crucial detail is deferring each call inside `() => fn(value)` — calling fn while building the chain would start all the work immediately (that’s the parallel pattern, next lesson). Each link begins only when the previous one settles, which the overlap-counter test verifies: max concurrency is exactly 1. This chain-extension loop is how migration steps, queued writes, and rate-limited API calls are serialized.',
    }),
  ]
);

// ---------- Lesson: async-await ----------

const asyncAwaitLesson = lesson(
  'async-await',
  'async / await',
  `
## Chains, rewritten as straight-line code

\`async/await\` is syntax over promises — no new machinery, just a readable spelling:

\`\`\`js
async function getUserName(id) {
  const user = await fetchUser(id);   // suspend until the promise settles
  return user.name.toUpperCase();     // fulfills the returned promise
}
\`\`\`

Line by line: the \`async\` keyword makes the function **always return a promise**. \`await\` takes a promise, suspends the function until it settles, and gives you the fulfilled **value** (not the promise). If the awaited promise **rejects**, \`await\` **throws** that error — catchable with ordinary \`try/catch\`:

\`\`\`js
async function safeLoad(id) {
  try {
    return await fetchUser(id);
  } catch (err) {
    return { id, name: 'guest' };    // fallback on failure
  }
}
\`\`\`

A \`throw\` inside an async function rejects the returned promise — \`throw\` and rejection are the same channel, viewed from inside and outside. Awaiting a non-promise value just wraps it (\`await 5\` is 5 after a microtask). And the rule from the event-loop lesson still holds: the body runs synchronously until the first \`await\`.

### Common mistakes

- **Forgetting await**: \`const n = getNum();\` gives you a promise object; \`n === 42\` is false, \`n + 1\` is garbage.
- Awaiting sequentially when the operations are independent (the next lesson's whole topic).
- try/catch only catches what you **await** inside it.
`,
  [
    quiz({
      slug: 'quiz-async-returns-promise',
      prompt: 'An async function’s body is `return 7;`. What does calling it produce?',
      options: ['The number 7', 'A promise that fulfills with 7', 'undefined', 'A function that returns 7 when called'],
      answer: 1,
      explanation:
        'async rewrites the return channel: whatever you return becomes the fulfillment value of a promise. The caller must await (or .then) to get the 7 — there is no way to opt out of the wrapping.',
    }),
    quiz({
      slug: 'quiz-throw-rejects',
      prompt: 'Inside an async function you `throw new Error("bad")`. What does the caller observe?',
      options: [
        'A synchronous exception thrown at the call site',
        'The returned promise rejects with that error',
        'The function returns undefined',
        'The process exits',
      ],
      answer: 1,
      explanation:
        'throw inside async = rejection outside. The caller sees a rejected promise — awaiting it re-throws the error in the caller’s context. One error channel, two spellings.',
    }),
    quiz({
      slug: 'quiz-await-non-promise',
      prompt: 'What does `await 5` evaluate to inside an async function?',
      options: ['A promise of 5, which the variable then holds', '5 — non-promises are wrapped and unwrapped after a microtask', 'undefined', 'A TypeError'],
      answer: 1,
      explanation:
        'await coerces its operand with Promise.resolve: a plain value becomes an already-fulfilled promise, so you get the value back — one microtask later. This makes functions that sometimes return values and sometimes promises safe to await uniformly.',
    }),
    quiz({
      slug: 'quiz-forgot-await',
      skills: ['async-control-flow'],
      prompt: 'You wrote `const user = fetchUser(1);` (missing await). What is `user.name`?',
      options: [
        'The user’s name',
        '`undefined`: user is a pending promise, which has no name property',
        'A promise of the name, which logs as the plain name once it resolves',
        'A ReferenceError',
      ],
      answer: 1,
      explanation:
        'Without await you hold the promise itself. Reading .name off a promise gives undefined (no error!), which then flows silently into templates and databases. typeof checks and "[object Promise]" in output are the telltale symptoms.',
    }),
    quiz({
      slug: 'quiz-trycatch-scope',
      skills: ['error-handling'],
      prompt: 'Which failure does this catch? `try { const p = mightFail(); } catch (e) { ... }` — where mightFail returns a promise that later rejects.',
      options: [
        'The rejection — try/catch sees everything started inside its block, even after the block has exited',
        'Nothing: the promise was only CREATED in the try block, so its later rejection happens outside it',
        'Only TypeErrors',
        'It converts the rejection to undefined',
      ],
      answer: 1,
      explanation:
        'try/catch catches synchronous throws and awaited rejections. A promise that rejects later, un-awaited, escapes the block entirely (and becomes an unhandled rejection). The fix is `await mightFail()` inside the try.',
    }),
    quiz({
      slug: 'quiz-async-no-await',
      prompt: 'An `async` function contains no `await` at all. What is true?',
      options: [
        'It is a syntax error',
        'It behaves like a sync function, but its result and any throw still arrive through a promise',
        'It runs on a worker thread',
        'It returns its value directly rather than a promise, because nothing inside it is ever awaited',
      ],
      answer: 1,
      explanation:
        'async changes the INTERFACE, not the execution: the body runs synchronously to completion, but the return value is promise-wrapped and throws become rejections. Teams mark functions async ahead of time so adding a real await later is not a breaking change.',
    }),
    outputEx({
      slug: 'output-async-returns',
      code: code`
        async function f() {
          return 7;
        }
        const p = f();
        console.log(typeof p.then);
        p.then((v) => console.log(v));
      `,
      explanation:
        "f() returns a promise — p.then is a 'function'. The 7 arrives only through the promise, printed by the handler as a microtask afterward. Async functions wrap even trivially synchronous bodies.",
    }),
    outputEx({
      slug: 'output-await-interleave',
      skills: ['async-control-flow'],
      code: code`
        async function steps() {
          console.log('a');
          await null;
          console.log('c');
          await null;
          console.log('e');
        }
        steps();
        console.log('b');
        console.log('d');
      `,
      difficulty: 2,
      hints: ['steps() runs to its first await, then the CALLER continues. Both sync logs run before any resumption.'],
      explanation:
        "steps() logs 'a' and suspends. The caller finishes ALL its synchronous work — 'b' AND 'd' — before any microtask runs. Then the first resumption logs 'c', suspends again, and a later microtask logs 'e'. Order: a, b, d, c, e — awaits yield to the caller, and resumptions are queued, not immediate.",
    }),
    outputEx({
      slug: 'output-return-promise-flatten',
      code: code`
        async function inner() {
          return 'deep value';
        }
        async function outer() {
          return inner(); // returning a promise from an async function
        }
        outer().then((v) => console.log(v));
        console.log(typeof outer());
      `,
      difficulty: 2,
      hints: ['Does the caller receive a promise-of-a-promise?'],
      explanation:
        "outer() returns inner()'s promise, but the async machinery flattens it: the caller's .then receives 'deep value', never a nested promise. typeof outer() is 'object' (a promise). Returning another async call directly — no await needed — is both correct and common.",
    }),
    outputEx({
      slug: 'output-forgot-await',
      skills: ['async-control-flow'],
      code: code`
        async function getNum() {
          return 42;
        }
        function show() {
          const n = getNum(); // missing await!
          console.log(typeof n);
          console.log(n === 42);
        }
        show();
      `,
      difficulty: 2,
      hints: ['What type is a promise?'],
      explanation:
        "Without await, n is the promise object: typeof says 'object' and n === 42 is false. Nothing throws — the bug is silent, which is exactly why 'forgot the await' is the most common async mistake in code review.",
    }),
    outputEx({
      slug: 'output-throw-caught-by-caller',
      skills: ['async-control-flow', 'error-handling'],
      code: code`
        async function boom() {
          throw new Error('bad');
        }
        async function main() {
          try {
            await boom();
            console.log('unreached');
          } catch (err) {
            console.log('caught: ' + err.message);
          }
        }
        main();
      `,
      difficulty: 2,
      hints: ['await re-throws a rejection inside the awaiting function.'],
      explanation:
        "boom()'s throw rejects its promise; main's await re-throws that rejection locally, where the ordinary try/catch grabs it. Errors cross async function boundaries through the promise and rematerialize as exceptions at each await — 'caught: bad' is the only output.",
    }),
    ...variants(
      [
        { slug: 'async-sum', fn: 'asyncSum', desc: 'is an async function returning the sum of its two number arguments', cases: [{ args: [2, 3], expect: 5, await: true }, { args: [-1, 1], expect: 0, await: true }, { args: [-5, -7], expect: -12, await: true, label: 'two negatives' }], sol: 'export async function asyncSum(a, b) {\n  return a + b;\n}', nudge: "An async function always returns a promise of whatever you return.", hint: 'async keyword + a plain return.', why: 'The async wrapper is all that distinguishes this from a sync sum — a reminder that await-ability is an interface property, independent of whether the body actually waits for anything.' },
        { slug: 'try-parse', skills: ['async-control-flow', 'error-handling'], fn: 'tryParse', desc: 'is an async function that returns `JSON.parse(s)`, or `null` when parsing fails — using try/catch', cases: [{ args: ['{"a":1}'], expect: { a: 1 }, await: true }, { args: ['[1,2]'], expect: [1, 2], await: true }, { args: ['{nope'], expect: null, await: true }], sol: 'export async function tryParse(s) {\n  try {\n    return JSON.parse(s);\n  } catch {\n    return null;\n  }\n}', nudge: "Inside an async function, try/catch handles the error JSON.parse throws.", hint: 'Wrap the parse in try; the catch returns null.', why: 'Inside an async function, try/catch handles synchronous throws AND awaited rejections with one syntax — here it tames JSON.parse. Returning null from catch fulfills the promise: handled errors leave on the success track.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export async function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'get-user-name',
          skills: ['async-control-flow'],
          title: 'Await and transform',
          prompt:
            "The starter has an async `fetchUser(id)` (returns the user object, or `undefined` for unknown ids). Export async `getUserName(id)` that awaits it and returns the user's name upper-cased — or `'GUEST'` when the user is missing.",
          starter: code`
        const db = { 1: { id: 1, name: 'Ada' }, 2: { id: 2, name: 'Grace' } };
        async function fetchUser(id) {
          return db[id];
        }

        export async function getUserName(id) {
          // your code here
        }
      `,
          sol: code`
        const db = { 1: { id: 1, name: 'Ada' }, 2: { id: 2, name: 'Grace' } };
        async function fetchUser(id) {
          return db[id];
        }

        export async function getUserName(id) {
          const user = await fetchUser(id);
          if (!user) return 'GUEST';
          return user.name.toUpperCase();
        }
      `,
          tests: [
            { name: 'known id', code: "assert.equal(typeof mod.getUserName, 'function', 'export getUserName'); assert.equal(await mod.getUserName(1), 'ADA');" },
            { name: 'unknown id → GUEST', code: "assert.equal(await mod.getUserName(99), 'GUEST');" },
            { name: "another user, and id 0", code: "assert.equal(await mod.getUserName(2), 'GRACE'); assert.equal(await mod.getUserName(0), 'GUEST');" },
          ],
          nudge: "Wait for the user first; a missing user means the answer is GUEST.",
          hint: 'await fetchUser(id), guard the undefined case, then transform.',
          why: 'await unwraps the promise so the missing-user guard reads like ordinary synchronous validation. Without the guard, `user.name` on undefined would throw — and that throw would surface as a rejected promise, not a crash.',
        },
        {
          slug: 'sum-doubles-seq',
          skills: ['async-control-flow'],
          title: 'Await in a loop',
          prompt:
            'The starter has async `slowDouble(n)`. Export async `sumDoubles(nums)` that awaits `slowDouble` for each number IN SEQUENCE (a plain for...of loop with await) and returns the sum.',
          starter: code`
        async function slowDouble(n) {
          await new Promise((resolve) => setTimeout(resolve, 2));
          return n * 2;
        }

        export async function sumDoubles(nums) {
          // your code here
        }
      `,
          sol: code`
        async function slowDouble(n) {
          await new Promise((resolve) => setTimeout(resolve, 2));
          return n * 2;
        }

        export async function sumDoubles(nums) {
          let total = 0;
          for (const n of nums) {
            total += await slowDouble(n);
          }
          return total;
        }
      `,
          tests: [
            { name: 'sums the doubles', code: "assert.equal(typeof mod.sumDoubles, 'function', 'export sumDoubles'); assert.equal(await mod.sumDoubles([1, 2, 3]), 12);" },
            { name: 'empty → 0', code: 'assert.equal(await mod.sumDoubles([]), 0);' },
          ],
          hint: 'for...of with `total += await slowDouble(n)` — await works mid-expression.',
          why: 'await inside a loop suspends each iteration until that call finishes — simple, ordered, and correct when steps depend on each other. The cost (total time = sum of delays) and the parallel alternative are the next lesson’s subject.',
        },
        {
          slug: 'with-fallback',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Catch an async failure',
          prompt:
            "The starter has async `mayFail(flag)` which throws when `flag` is true. Export async `withFallback(flag)` that returns `mayFail`'s result, or the string `'fallback'` if it threw.",
          starter: code`
        async function mayFail(flag) {
          if (flag) throw new Error('service down');
          return 'live data';
        }

        export async function withFallback(flag) {
          // your code here
        }
      `,
          sol: code`
        async function mayFail(flag) {
          if (flag) throw new Error('service down');
          return 'live data';
        }

        export async function withFallback(flag) {
          try {
            return await mayFail(flag);
          } catch {
            return 'fallback';
          }
        }
      `,
          tests: [
            { name: 'success path', code: "assert.equal(typeof mod.withFallback, 'function', 'export withFallback'); assert.equal(await mod.withFallback(false), 'live data');" },
            { name: 'failure → fallback', code: "assert.equal(await mod.withFallback(true), 'fallback');" },
            { name: "always returns a promise", code: "const p = mod.withFallback(true); assert.equal(typeof p.then, 'function'); assert.equal(await p, 'fallback'); assert.equal(await mod.withFallback(0), 'live data');" },
          ],
          nudge: "Await the risky call inside try so its rejection lands in your catch.",
          hint: 'try { return await ... } catch { return fallback }.',
          why: '`return await` inside try matters: with plain `return mayFail(flag)` the promise would leave the function before rejecting, skipping the catch. Awaiting pins the rejection inside the try block where the handler can reach it.',
        },
        {
          slug: 'total-price-propagate',
          reviewOf: 'async-js/foundations/async-await/load-dashboard-challenge',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Let errors propagate',
          prompt:
            "The starter has async `priceOf(id)` which rejects for unknown ids. Export async `totalPrice(ids)` that sums the prices sequentially. Do NOT catch errors — an unknown id should reject `totalPrice`'s promise with the original error.",
          starter: code`
        const prices = { apple: 100, bread: 250 };
        async function priceOf(id) {
          if (!(id in prices)) throw new Error('unknown item: ' + id);
          return prices[id];
        }

        export async function totalPrice(ids) {
          // your code here (no try/catch)
        }
      `,
          sol: code`
        const prices = { apple: 100, bread: 250 };
        async function priceOf(id) {
          if (!(id in prices)) throw new Error('unknown item: ' + id);
          return prices[id];
        }

        export async function totalPrice(ids) {
          let total = 0;
          for (const id of ids) {
            total += await priceOf(id);
          }
          return total;
        }
      `,
          tests: [
            { name: 'sums known items', code: "assert.equal(typeof mod.totalPrice, 'function', 'export totalPrice'); assert.equal(await mod.totalPrice(['apple', 'bread']), 350);" },
            { name: 'unknown item rejects with the original message', code: "await assert.rejects(mod.totalPrice(['apple', 'rocket']), /unknown item: rocket/);" },
            { name: "empty and repeated items; the first unknown id wins", code: "assert.equal(await mod.totalPrice([]), 0); assert.equal(await mod.totalPrice(['apple', 'apple']), 200); await assert.rejects(mod.totalPrice(['x', 'y']), /unknown item: x/);" },
          ],
          nudge: "Await each price in turn and add it up; do not catch anything.",
          hint: 'Just await in a loop — the rejection from priceOf automatically rejects totalPrice.',
          why: 'NOT handling an error is a valid design: the awaited rejection re-throws, nothing catches it, so it rejects totalPrice’s own promise with the original error intact. Propagation is automatic — you add try/catch only where you can actually do something about the failure.',
        },
        {
          slug: 'must-be-positive',
          skills: ['error-handling'],
          title: 'Reject by throwing',
          prompt:
            "Export async `mustBePositive(n)`: return `n` unchanged when `n >= 0`; otherwise throw `new Error('negative not allowed: ' + n)`.",
          starter: 'export async function mustBePositive(n) {\n  // your code here\n}\n',
          sol: "export async function mustBePositive(n) {\n  if (n < 0) throw new Error('negative not allowed: ' + n);\n  return n;\n}",
          tests: [
            { name: 'positive passes through', code: "assert.equal(typeof mod.mustBePositive, 'function', 'export mustBePositive'); assert.equal(await mod.mustBePositive(5), 5);" },
            { name: 'zero is allowed', code: 'assert.equal(await mod.mustBePositive(0), 0);' },
            { name: 'negative rejects', code: "await assert.rejects(mod.mustBePositive(-3), /negative not allowed: -3/);" },
          ],
          nudge: "Throwing inside an async function rejects the promise it returns.",
          hint: 'In an async function, throw IS reject.',
          why: 'Compare with evenOrReject from the promises lesson: throw replaces the explicit reject call, and the async wrapper replaces new Promise. Same rejected promise, a fraction of the ceremony — this is why validation guards read so naturally in async functions.',
        },
        {
          slug: 'validate-user-async',
          skills: ['error-handling', 'crud-validation'],
          title: 'Multi-check validation',
          prompt: code`
        Export async \`validateUser(user)\`:
        - no \`user.name\` (missing or empty) → throw \`new Error('missing name')\`
        - no \`user.email\` → throw \`new Error('missing email')\`
        - otherwise return the string \`'ok'\`
        Check name first.
      `,
          starter: 'export async function validateUser(user) {\n  // your code here\n}\n',
          sol: "export async function validateUser(user) {\n  if (!user.name) throw new Error('missing name');\n  if (!user.email) throw new Error('missing email');\n  return 'ok';\n}",
          tests: [
            { name: 'valid user', code: "assert.equal(typeof mod.validateUser, 'function', 'export validateUser'); assert.equal(await mod.validateUser({ name: 'Ada', email: 'a@b.c' }), 'ok');" },
            { name: 'missing name rejects first', code: "await assert.rejects(mod.validateUser({ email: 'a@b.c' }), /missing name/);" },
            { name: 'missing email rejects', code: "await assert.rejects(mod.validateUser({ name: 'Ada' }), /missing email/);" },
          ],
          nudge: "Check name first, then email, then return ok.",
          hint: 'Guard clauses that throw, in the specified order; the happy path falls through to return.',
          why: 'Guard-clause validation — most specific failure first, throw immediately — works unchanged in async functions because throw maps onto the rejection channel. Each distinct error message gives callers something precise to match on, as the tests do.',
        },
        {
          slug: 'rethrow-context',
          skills: ['error-handling'],
          title: 'Re-throw with context',
          prompt:
            "The starter has async `readConfig(flag)` that throws a low-level error. Export async `loadSettings(flag)` that awaits it and, on failure, throws `new Error('settings unavailable: ' + originalMessage)`. On success return the config unchanged.",
          starter: code`
        async function readConfig(flag) {
          if (!flag) throw new Error('disk offline');
          return { theme: 'dark' };
        }

        export async function loadSettings(flag) {
          // your code here
        }
      `,
          sol: code`
        async function readConfig(flag) {
          if (!flag) throw new Error('disk offline');
          return { theme: 'dark' };
        }

        export async function loadSettings(flag) {
          try {
            return await readConfig(flag);
          } catch (err) {
            throw new Error('settings unavailable: ' + err.message);
          }
        }
      `,
          tests: [
            { name: 'success returns config', code: "assert.equal(typeof mod.loadSettings, 'function', 'export loadSettings'); assert.deepStrictEqual(await mod.loadSettings(true), { theme: 'dark' });" },
            { name: 'failure gains context', code: "await assert.rejects(mod.loadSettings(false), /settings unavailable: disk offline/);" },
            { name: "the new error carries exactly the prefixed message", code: "await assert.rejects(mod.loadSettings(0), (e) => e instanceof Error && e.message === 'settings unavailable: disk offline'); assert.deepStrictEqual(await mod.loadSettings('yes'), { theme: 'dark' });" },
          ],
          nudge: "Catch the original error and throw a new Error whose message adds the prefix.",
          hint: 'catch (err) { throw new Error(prefix + err.message); } — catching and throwing again is allowed.',
          why: 'Catch-and-rethrow-with-context turns "disk offline" into "settings unavailable: disk offline" — each layer adds WHAT it was trying to do while preserving WHY it failed. Without this, deep errors surface at the top with no trail.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'load-dashboard-challenge',
      skills: ['async-control-flow', 'error-handling'],
      title: 'Challenge: dependent fetches',
      prompt: code`
        The starter has async \`getUser(id)\` (returns \`null\` for unknown ids) and \`getOrders(userId)\`.
        Export async \`loadDashboard(id)\`:
        - fetch the user; if \`null\`, throw \`new Error('user not found: ' + id)\`
        - then fetch their orders (needs the user's id — the calls are dependent, so sequence them)
        - return \`{ name: user.name, orderCount: orders.length, total }\` where total sums the orders' \`cents\`
      `,
      difficulty: 3,
      starter: code`
        const users = { 1: { id: 1, name: 'Ada' } };
        const orders = { 1: [{ id: 'o1', cents: 500 }, { id: 'o2', cents: 250 }] };

        async function getUser(id) {
          await new Promise((resolve) => setTimeout(resolve, 2));
          return users[id] ?? null;
        }
        async function getOrders(userId) {
          await new Promise((resolve) => setTimeout(resolve, 2));
          return orders[userId] ?? [];
        }

        export async function loadDashboard(id) {
          // your code here
        }
      `,
      solution: code`
        const users = { 1: { id: 1, name: 'Ada' } };
        const orders = { 1: [{ id: 'o1', cents: 500 }, { id: 'o2', cents: 250 }] };

        async function getUser(id) {
          await new Promise((resolve) => setTimeout(resolve, 2));
          return users[id] ?? null;
        }
        async function getOrders(userId) {
          await new Promise((resolve) => setTimeout(resolve, 2));
          return orders[userId] ?? [];
        }

        export async function loadDashboard(id) {
          const user = await getUser(id);
          if (!user) throw new Error('user not found: ' + id);
          const userOrders = await getOrders(user.id);
          let total = 0;
          for (const order of userOrders) {
            total += order.cents;
          }
          return { name: user.name, orderCount: userOrders.length, total };
        }
      `,
      tests: [
        { name: 'assembles the dashboard', code: "assert.equal(typeof mod.loadDashboard, 'function', 'export loadDashboard'); assert.deepStrictEqual(await mod.loadDashboard(1), { name: 'Ada', orderCount: 2, total: 750 });" },
        { name: 'unknown user rejects', code: "await assert.rejects(mod.loadDashboard(42), /user not found: 42/);" },
        { name: "id 0 is unknown; string ids still work", code: "await assert.rejects(mod.loadDashboard(0), /user not found: 0/); assert.deepStrictEqual(await mod.loadDashboard('1'), { name: 'Ada', orderCount: 2, total: 750 });" },
      ],
      hints: [
        'Await the user FIRST — the orders call needs user.id, so they cannot run in parallel.',
        'Throw the not-found error before touching orders.',
        'Sum the cents with a plain loop; return the summary object.',
      ],
      explanation:
        'This is the canonical dependent-fetch shape: step 2’s input comes from step 1’s output, so sequential awaits are CORRECT here, not a performance mistake. The not-found guard throws before the second call, failing fast with a precise error. When the next lesson introduces Promise.all, the decision rule becomes: dependent → sequence (this exercise), independent → parallelize.',
    }),
  ]
);

export default module_('foundations', 'Async Foundations', [
  warmupLesson,
  eventLoopLesson,
  promisesLesson,
  chainingLesson,
  asyncAwaitLesson,
]);
