import { lesson, codeEx, quiz, outputEx, spotEx, code } from '../_lib.mjs';

// ---------- Lesson: cancellation (wave 15, A-15: AbortController is the core) ----------
// AbortController / AbortSignal, AbortSignal.timeout and AbortSignal.any, as fetch, Node timers and streams use
// them. Tests use injected fake fetches that honour the signal; no network.

// A fake fetch that honours `signal`: resolves after `delay` ms with a Response-like object, or rejects with the
// signal's reason when it aborts. `calls` records every call's url and options.
const FAKE_FETCH = `const makeFetch = (body, { delay = 0, status = 200 } = {}) => { const calls = []; const f = (url, opts = {}) => { calls.push({ url, opts }); return new Promise((resolve, reject) => { const signal = opts.signal; if (signal && signal.aborted) return reject(signal.reason); const timer = setTimeout(() => resolve({ ok: status >= 200 && status < 300, status, json: async () => body }), delay); if (signal) signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true }); }); }; f.calls = calls; return f; };`;

export default lesson(
  'cancellation',
  'Cancellation with AbortSignal',
  `
## Stop the work, not just the waiting

In **Async Utilities** a timeout was a race: \`Promise.race([work, deadline])\`. The race stops *waiting*, but the request keeps running, holding a socket and doing work nobody will read. Real cancellation needs a way to tell the work itself to stop. JavaScript's standard tool is the **\`AbortController\`**:

\`\`\`js
const controller = new AbortController();
const res = fetch('/api/search?q=ada', { signal: controller.signal });
controller.abort();   // the request is torn down; res rejects with an AbortError
\`\`\`

The controller holds the "stop" button; its \`signal\` is the read-only half you hand to the work. \`fetch\`, Node's \`timers/promises\` \`setTimeout\`, \`stream.pipeline\`, \`fs.readFile\` and \`events.once\` all accept \`{ signal }\`. A signal has \`aborted\` (a boolean), \`reason\` (why it stopped) and an \`'abort'\` event.

### Deadlines and combining signals

\`\`\`js
async function getJson(url, { signal, timeoutMs = 5000 } = {}) {
  const deadline = AbortSignal.timeout(timeoutMs);
  const both = signal ? AbortSignal.any([signal, deadline]) : deadline;
  const res = await fetch(url, { signal: both });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}
\`\`\`

Line by line: \`AbortSignal.timeout(ms)\` is a signal that aborts itself after \`ms\`, with a reason named **\`TimeoutError\`**. \`AbortSignal.any([...])\` aborts as soon as any input aborts, carrying that input's reason, so the request stops on a user cancel **or** the deadline. \`controller.abort()\` without an argument gives a reason named **\`AbortError\`**, which is how a \`catch\` tells "the user left" from "the server was too slow".

### Making your own code cancellable

\`\`\`js
function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
    function onAbort() { clearTimeout(timer); reject(signal.reason); }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
\`\`\`

Three duties: reject at once if the signal is already aborted, release the resource (\`clearTimeout\`) when it aborts, and remove the listener when the work finishes normally. In a loop, call \`signal.throwIfAborted()\` between steps.

### Common mistakes

- Passing the signal to the first request but not to the ones after it: cancelling then stops only half the work.
- Treating an \`AbortError\` as a failure to report or retry. The caller asked for the stop; usually you just return.
- Reusing an aborted controller. A signal aborts once and stays aborted: make a new controller per operation.
`,
  [
    quiz({
      slug: 'quiz-abort-inflight-fetch',
      skills: ['async-control-flow'],
      prompt: 'You call `controller.abort()` while `fetch(url, { signal: controller.signal })` is still waiting for the server. What does the `fetch` promise do?',
      options: [
        'It rejects with a DOMException whose name is `AbortError`',
        'It resolves with a Response whose status is 499, "client closed request"',
        'It keeps waiting; abort only flips a flag',
        'It resolves with `undefined`',
      ],
      answer: 0,
      hints: ['Aborting is a failure from the point of view of the awaiting code.'],
      explanation:
        'Aborting tears down the request and rejects the pending promise with the signal\'s reason: a `DOMException` named `AbortError` when `abort()` is called without an argument. Code that awaits the fetch usually checks `err.name === \'AbortError\'` and returns quietly, because the caller asked for the stop.',
    }),
    quiz({
      slug: 'quiz-signal-vs-race',
      skills: ['async-control-flow', 'reliability'],
      prompt: 'Why prefer `fetch(url, { signal: AbortSignal.timeout(2000) })` to racing the fetch against a 2-second timer promise?',
      options: [
        'It is faster: the signal asks the server to answer before the deadline',
        'The abort tears down the request, freeing its socket and work',
        '`Promise.race` cannot accept a fetch, because fetch does not return a real promise',
        'It retries the request once on timeout before it finally rejects',
      ],
      answer: 1,
      hints: ['After a race settles, what happens to the request that lost?'],
      explanation:
        'A race only stops waiting: the losing fetch keeps its connection open and the server keeps working. A signal passed to fetch cancels the request, and the promise rejects with a `TimeoutError`. Nothing retries automatically; retry is a policy you add on top.',
    }),
    quiz({
      slug: 'quiz-combine-signals',
      skills: ['async-control-flow'],
      prompt: 'A request should stop when the user navigates away (you hold `controller`) **or** after 5 seconds, whichever comes first. What do you pass as `signal`?',
      options: [
        '`AbortSignal.timeout(5000)` alone; navigation aborts the rest',
        '`[controller.signal, AbortSignal.timeout(5000)]`',
        '`AbortSignal.any([controller.signal, AbortSignal.timeout(5000)])`',
        '`controller.signal.any(AbortSignal.timeout(5000))`',
      ],
      answer: 2,
      hints: ['There is a static helper that makes one signal out of several.'],
      explanation:
        '`AbortSignal.any` returns a signal that aborts when the first of its inputs aborts, with that input\'s reason. `fetch` takes exactly one signal, and the method form does not exist. In a single-page app, navigating does not abort fetches for you: that is what the controller is for.',
    }),
    quiz({
      slug: 'quiz-timeout-or-cancel',
      skills: ['async-control-flow', 'error-handling'],
      prompt: 'A `catch` block around `await getJson(url, { signal, timeoutMs })` must show "Too slow, try again" for a timeout and nothing for a user cancel. What tells them apart?',
      options: [
        '`err.name`: `TimeoutError` for the deadline, `AbortError` for `abort()`',
        '`err.message`, which always contains the word "timeout" for a deadline',
        '`signal.aborted`, which is `true` for a cancel and `false` after a timeout',
        '`err instanceof TimeoutError`, a global class that fetch throws on deadlines',
      ],
      answer: 0,
      hints: ['Both are DOMExceptions; they differ in one property.'],
      explanation:
        '`AbortSignal.timeout` aborts with a DOMException named `TimeoutError`; `controller.abort()` with no argument uses one named `AbortError`. Matching on `name` is stable; messages differ between runtimes, there is no global `TimeoutError` class, and the caller\'s signal says nothing about the combined deadline.',
    }),
    quiz({
      slug: 'quiz-why-not-flag',
      skills: ['async-control-flow'],
      prompt: 'Why use an `AbortSignal` rather than a home-made `{ cancelled: true }` flag that your loop checks?',
      options: [
        'A flag cannot be read from inside an async function once it has awaited',
        'Signals are faster to check than a property on a plain object',
        'fetch, timers and streams accept a signal, so the stop reaches the I/O',
        'A flag can only be set once, while a signal can be aborted and then reset',
      ],
      answer: 2,
      hints: ['Who else understands the flag besides your own loop?'],
      explanation:
        'Your loop can check a flag between steps, but the fetch or stream in the middle of a step cannot see it, so it runs to completion. A signal is the shared protocol the platform understands. Signals cannot be reset either: one aborted signal per operation.',
    }),
    outputEx({
      slug: 'output-abort-basics',
      skills: ['async-control-flow'],
      code: code`
        const controller = new AbortController();
        const { signal } = controller;
        signal.addEventListener('abort', () => console.log('abort event: ' + signal.reason.name));
        console.log(signal.aborted);
        controller.abort();
        console.log(signal.aborted);
        controller.abort();
        console.log('done');
      `,
      hints: ['Does the second `abort()` fire the event again?'],
      explanation:
        'The listener runs synchronously inside the first `abort()`, so "abort event: AbortError" prints between `false` and `true`. A signal aborts only once: the second `abort()` does nothing, so there is no second event. The default reason is a DOMException named `AbortError`.',
    }),
    outputEx({
      slug: 'output-any-reason',
      skills: ['async-control-flow'],
      difficulty: 2,
      code: code`
        const user = new AbortController();
        const deadline = new AbortController();
        const either = AbortSignal.any([user.signal, deadline.signal]);
        console.log(either.aborted);
        deadline.abort('too slow');
        console.log(either.aborted, either.reason);
        user.abort('user left');
        console.log(either.reason, user.signal.reason);
      `,
      hints: ['The combined signal takes the reason of the first input to abort, and keeps it.'],
      explanation:
        'The combined signal aborts as soon as `deadline` aborts, taking its reason "too slow". Aborting `user` later aborts `user.signal` with its own reason, but `either` is already aborted, so its reason stays "too slow". That is how a catch block learns which condition actually stopped the work.',
    }),
    codeEx({
      slug: 'abortable-sleep',
      skills: ['async-control-flow'],
      title: 'A cancellable sleep',
      tier: 'core',
      prompt: code`
        Export \`sleep(ms, signal)\`, returning a promise that resolves (with \`undefined\`) after \`ms\` milliseconds. \`signal\` is optional:
        - if \`signal\` is already aborted, reject with \`signal.reason\` immediately;
        - if it aborts while waiting, clear the timer and reject with \`signal.reason\`;
        - when the sleep finishes normally, remove your abort listener so long-lived signals do not collect listeners.
      `,
      starter: 'export function sleep(ms, signal) {\n  // your code here\n}\n',
      solution: code`
        export function sleep(ms, signal) {
          return new Promise((resolve, reject) => {
            if (signal && signal.aborted) {
              reject(signal.reason);
              return;
            }
            const onAbort = () => {
              clearTimeout(timer);
              reject(signal.reason);
            };
            const timer = setTimeout(() => {
              if (signal) signal.removeEventListener('abort', onAbort);
              resolve();
            }, ms);
            if (signal) signal.addEventListener('abort', onAbort, { once: true });
          });
        }
      `,
      tests: [
        { name: 'resolves after the delay without a signal', code: "assert.equal(typeof mod.sleep, 'function', 'export sleep'); let done = false; const p = mod.sleep(10).then(() => { done = true; }); await Promise.resolve(); assert.equal(done, false, 'must not resolve before the timer'); assert.equal(await p, undefined); assert.equal(done, true);" },
        { name: 'abort while waiting rejects with the reason', code: "const c = new AbortController(); const p = mod.sleep(1000, c.signal); setTimeout(() => c.abort(new Error('stop')), 5); const started = Date.now(); await assert.rejects(p, /stop/); assert.ok(Date.now() - started < 500, 'should reject when aborted, not after the full delay');" },
        { name: 'already aborted rejects at once, without a timer', code: "const c = new AbortController(); c.abort(); const real = globalThis.setTimeout; let timers = 0; globalThis.setTimeout = (...args) => { timers += 1; return real(...args); }; let p; try { p = mod.sleep(1000, c.signal); } finally { globalThis.setTimeout = real; } await assert.rejects(p, (err) => err.name === 'AbortError'); assert.equal(timers, 0, 'do not start a timer for an aborted signal');" },
        { name: 'abort clears the timer', code: "const real = globalThis.clearTimeout; let cleared = 0; globalThis.clearTimeout = (id) => { cleared += 1; return real(id); }; try { const c = new AbortController(); const p = mod.sleep(1000, c.signal); c.abort(); await assert.rejects(p); } finally { globalThis.clearTimeout = real; } assert.ok(cleared >= 1, 'clear the pending timer when aborted');" },
        { name: 'finishing normally removes the listener', code: "const { getEventListeners } = await import('node:events'); const c = new AbortController(); await mod.sleep(5, c.signal); assert.equal(getEventListeners(c.signal, 'abort').length, 0, 'remove the abort listener after a normal finish');" },
      ],
      hints: [
        'Start inside `new Promise((resolve, reject) => ...)`; check `signal.aborted` first.',
        'Keep the timer id and a named `onAbort` function, so each side can clean up the other.',
        'The timer callback removes `onAbort`; `onAbort` clears the timer. `{ once: true }` handles the abort side\'s own listener.',
      ],
      explanation:
        'This is the contract every cancellable API follows: honour an already-aborted signal, release the resource on abort, and leave no listener behind on success. Node ships the same function as `setTimeout` from `node:timers/promises` (`await setTimeout(ms, undefined, { signal })`); writing it once shows what such APIs do for you.',
    }),
    codeEx({
      slug: 'get-json-deadline',
      skills: ['async-control-flow', 'error-handling'],
      title: 'Fetch JSON with a deadline and a cancel',
      tier: 'core',
      prompt: code`
        Export async \`getJson(url, { fetch, timeoutMs, signal })\`. \`fetch\` is injected (same shape as the real one); \`signal\` is optional.
        - Call \`fetch(url, { signal })\` with ONE signal that aborts on the caller's \`signal\` **or** after \`timeoutMs\` (use \`AbortSignal.timeout\` and \`AbortSignal.any\`).
        - If the response is not \`ok\`, throw \`new Error('HTTP ' + res.status)\`.
        - Otherwise resolve with \`await res.json()\`.
        Do not catch the abort: callers need its \`name\` (\`TimeoutError\` or \`AbortError\`).
      `,
      starter: 'export async function getJson(url, { fetch, timeoutMs, signal }) {\n  // your code here\n}\n',
      solution: code`
        export async function getJson(url, { fetch, timeoutMs, signal }) {
          const deadline = AbortSignal.timeout(timeoutMs);
          const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
          const res = await fetch(url, { signal: combined });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        }
      `,
      tests: [
        { name: 'returns the parsed body and passes a signal', code: `${FAKE_FETCH} assert.equal(typeof mod.getJson, 'function', 'export getJson'); const f = makeFetch({ id: 1 }); assert.deepStrictEqual(await mod.getJson('/api/tasks/1', { fetch: f, timeoutMs: 1000 }), { id: 1 }); assert.equal(f.calls[0].url, '/api/tasks/1'); assert.ok(f.calls[0].opts.signal instanceof AbortSignal, 'pass a signal to fetch');` },
        { name: 'a slow server hits the deadline (TimeoutError)', code: `${FAKE_FETCH} const f = makeFetch({}, { delay: 2000 }); await assert.rejects(mod.getJson('/slow', { fetch: f, timeoutMs: 20 }), (err) => err.name === 'TimeoutError');` },
        { name: 'the caller can cancel (AbortError)', code: `${FAKE_FETCH} const f = makeFetch({}, { delay: 2000 }); const c = new AbortController(); const p = mod.getJson('/slow', { fetch: f, timeoutMs: 1000, signal: c.signal }); setTimeout(() => c.abort(), 5); await assert.rejects(p, (err) => err.name === 'AbortError');` },
        { name: 'an already-cancelled caller never waits', code: `${FAKE_FETCH} const f = makeFetch({}, { delay: 2000 }); const c = new AbortController(); c.abort(); await assert.rejects(mod.getJson('/x', { fetch: f, timeoutMs: 1000, signal: c.signal }), (err) => err.name === 'AbortError');` },
        { name: 'a non-ok status throws HTTP <status>', code: `${FAKE_FETCH} const f = makeFetch({ error: 'nope' }, { status: 503 }); await assert.rejects(mod.getJson('/down', { fetch: f, timeoutMs: 1000 }), /HTTP 503/);` },
      ],
      hints: [
        '`AbortSignal.timeout(timeoutMs)` is the deadline signal.',
        '`AbortSignal.any([signal, deadline])` combines it with the caller\'s signal, when there is one.',
        'Check `res.ok` before calling `res.json()`.',
      ],
      explanation:
        'One combined signal reaches the fetch, so whichever condition fires first tears the request down, and the rejection keeps its name: `TimeoutError` from the deadline, `AbortError` from the caller. Checking `res.ok` matters because fetch only rejects on network failure: a 503 is a successful fetch of an error response. This is the fetch client the HTTP course builds on.',
    }),
    codeEx({
      slug: 'latest-search-only',
      skills: ['async-control-flow'],
      title: 'Only the latest search counts',
      prompt: code`
        A search box calls \`search(q)\` on every keystroke, and slow responses for old queries must not overwrite newer results.

        Export \`createSearch(fetchResults)\`, where \`fetchResults(q, signal)\` returns a promise. It returns a function \`search(q)\` that:
        - aborts the previous call's request, if one is still running;
        - calls \`fetchResults(q, signal)\` with a fresh \`AbortController\`'s signal;
        - returns that promise (an aborted call therefore rejects with \`AbortError\`).
      `,
      starter: 'export function createSearch(fetchResults) {\n  // your code here\n}\n',
      solution: code`
        export function createSearch(fetchResults) {
          let current = null;
          return function search(q) {
            if (current) current.abort();
            const controller = new AbortController();
            current = controller;
            return fetchResults(q, controller.signal);
          };
        }
      `,
      tests: [
        { name: 'a newer search aborts the older one', code: "assert.equal(typeof mod.createSearch, 'function', 'export createSearch'); const signals = []; const fetchResults = (q, signal) => new Promise((resolve, reject) => { signals.push(signal); const t = setTimeout(() => resolve(['result for ' + q]), q.length === 1 ? 50 : 5); signal.addEventListener('abort', () => { clearTimeout(t); reject(signal.reason); }, { once: true }); }); const search = mod.createSearch(fetchResults); const first = search('a'); const second = search('ad'); await assert.rejects(first, (err) => err.name === 'AbortError'); assert.deepStrictEqual(await second, ['result for ad']); assert.equal(signals[0].aborted, true); assert.equal(signals[1].aborted, false);" },
        { name: 'each call gets its own signal', code: "const signals = []; const search = mod.createSearch(async (q, signal) => { signals.push(signal); return q; }); await search('x'); await search('y'); assert.equal(signals.length, 2); assert.notEqual(signals[0], signals[1], 'use a fresh controller per call'); assert.ok(signals[1] instanceof AbortSignal);" },
        { name: 'two search boxes do not abort each other', code: "const seen = []; const fetchResults = (q, signal) => { seen.push(signal); return new Promise(() => {}); }; const a = mod.createSearch(fetchResults); const b = mod.createSearch(fetchResults); a('one'); b('two'); assert.equal(seen[0].aborted, false, 'the controller belongs to one search function');" },
      ],
      hints: [
        'Keep the current controller in a closure variable.',
        'On each call: abort the previous controller (if any), make a new one, remember it, pass its signal.',
      ],
      explanation:
        'Aborting the previous request is the cleanest fix for the type-ahead race: the old response can never arrive, so it can never overwrite the newer one, and the server stops work nobody will read. The controller lives in the closure, so each search box tracks only its own requests. React effects use the same idea: abort in the cleanup function.',
    }),
    codeEx({
      slug: 'process-until-aborted',
      skills: ['async-control-flow'],
      title: 'Stop a batch between items',
      prompt: code`
        Export async \`processAll(items, handle, signal)\`: await \`handle(item)\` for each item in order, and resolve with the number handled. Before each item, call \`signal.throwIfAborted()\`, so an abort stops the batch at the next item boundary with the signal's reason.
      `,
      starter: 'export async function processAll(items, handle, signal) {\n  // your code here\n}\n',
      solution: code`
        export async function processAll(items, handle, signal) {
          let count = 0;
          for (const item of items) {
            signal.throwIfAborted();
            await handle(item);
            count += 1;
          }
          return count;
        }
      `,
      tests: [
        { name: 'handles every item when not aborted', code: "assert.equal(typeof mod.processAll, 'function', 'export processAll'); const seen = []; const n = await mod.processAll([1, 2, 3], async (x) => { seen.push(x); }, new AbortController().signal); assert.equal(n, 3); assert.deepStrictEqual(seen, [1, 2, 3]);" },
        { name: 'an abort stops before the next item', code: "const c = new AbortController(); const seen = []; const handle = async (x) => { seen.push(x); if (x === 2) c.abort(); }; await assert.rejects(mod.processAll([1, 2, 3, 4], handle, c.signal), (err) => err.name === 'AbortError'); assert.deepStrictEqual(seen, [1, 2], 'items after the abort must not be handled');" },
        { name: 'one item at a time: each handle finishes before the next starts', code: "const log = []; const handle = async (x) => { log.push('start ' + x); await new Promise((resolve) => setTimeout(resolve, 3)); log.push('end ' + x); }; const n = await mod.processAll([1, 2], handle, new AbortController().signal); assert.equal(n, 2); assert.deepStrictEqual(log, ['start 1', 'end 1', 'start 2', 'end 2']);" },
        { name: 'already aborted handles nothing', code: "const c = new AbortController(); c.abort(new Error('shutting down')); let calls = 0; await assert.rejects(mod.processAll([1], async () => { calls += 1; }, c.signal), /shutting down/); assert.equal(calls, 0);" },
      ],
      hints: ['`signal.throwIfAborted()` throws the signal\'s reason, or does nothing when the signal is not aborted.'],
      explanation:
        'Not everything can be interrupted mid-step, but long batches should stop at the next safe boundary. `throwIfAborted` turns the check into one line, and because it throws `signal.reason`, the caller sees the same error whether the abort came before the batch or during it. Graceful shutdown in a worker is this loop with the signal aborted on SIGTERM.',
    }),
    spotEx({
      slug: 'spot-signal-not-forwarded',
      skills: ['async-control-flow'],
      title: 'Half-cancelled dashboard',
      prompt: 'Leaving the dashboard aborts `signal`. The profile request stops, but the task-list request still runs to completion every time. Click the line that causes it.',
      code: code`
        async function loadDashboard(signal) {
          const me = await fetch('/api/me', { signal }).then((r) => r.json());
          const tasks = await fetch('/api/tasks?owner=' + me.id).then((r) => r.json());
          return { me, tasks };
        }
      `,
      bugLines: [3],
      hints: ['Which requests can actually see the signal?'],
      explanation:
        'Only the first fetch receives `{ signal }`. The second request was never told about it, so aborting cannot reach it. Every call that does work on behalf of the operation needs the same signal: `fetch(url, { signal })` on line 3 as well.',
    }),
  ]
);
