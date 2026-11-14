import { lesson, module_, matchEx, stepsEx, code } from '../_lib.mjs';
import { spotFix, fixEx, tracedOut, checkedQuiz, traceViz, fence, has, t } from '../_reading.mjs';
import { finishLesson } from './finish.mjs';

const C = 'read-js';
const M = 'async-order';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// ---------------------------------------------------------------- lesson 5: event loop
const POOL = code`
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function runPool(jobs, limit) {
    const results = [];
    let next = 0;
    async function worker(name) {
      while (next < jobs.length) {
        const i = next++;
        console.log(\`\${name} starts \${jobs[i].id}\`);
        await sleep(jobs[i].ms);
        results[i] = jobs[i].id.toUpperCase();
        console.log(\`\${name} done \${jobs[i].id}\`);
      }
    }
    await Promise.all(Array.from({ length: limit }, (_, k) => worker('w' + k)));
    return results;
  }

  const jobs = [{ id: 'a', ms: 300 }, { id: 'b', ms: 100 }, { id: 'c', ms: 100 }];
  console.log(await runPool(jobs, 2));
`;

const eventLoopMd = `
## Reading async code: who runs next?

> **Recap** from [The event loop](/lesson/async-js/foundations/the-event-loop): synchronous code runs first, then promise callbacks, then timers, and each \`await\` pauses only its own function. This lesson applies that order to longer, realistic code.

Async JavaScript runs one piece at a time. To predict the order, sort every pending piece of work into three bins:

1. **Synchronous code.** It runs to completion first, and nothing interrupts it.
2. **Microtasks.** Promise callbacks (\`.then\`, the code after an \`await\`) and \`queueMicrotask\`. **All** of them run before any timer.
3. **Timers.** \`setTimeout\` callbacks, in order of their due time, and within the same due time in the order they were scheduled.

An \`await\` **pauses only the function it is in**. The caller continues synchronously. The paused function resumes later, as a microtask, once the awaited promise settles.

### Worked example: a worker pool

Two workers share one index \`next\`. Each takes the next job, awaits its sleep, and loops. The step-through runs on a simulated clock, so you can see which timers are pending and when each one fires:

${await traceViz({
  title: 'runPool(jobs, 2) on a simulated clock',
  code: POOL,
  probes: { 8: ['name', 'next'], 11: ['name', 'i', 'results'], 16: ['results'] },
  notes: {
    8: ['`w0` runs synchronously until its first `await`.', '`w1` starts only because `w0` paused at `await`. Both read the shared `next`.', '`w1` finished `b` first (100 ms) and takes `c`.', 'Back in `w1` after `c`: `next` is 3, so the loop ends.'],
    11: ['t=100: `b` (100 ms) finishes before `a` (300 ms).', 't=200: `c` finishes; `a` is still sleeping.', 't=300: `a` finally finishes.'],
    16: '`results[i]` keeps job order, even though jobs finished in the order b, c, a.',
  },
  maxSteps: 40,
})}

Two things a quick read misses. First, \`next++\` is safe here because JavaScript never interrupts synchronous code between the read and the increment. Second, the results come back in **job order** because each worker writes \`results[i]\`, not \`results.push(...)\`.

### Common mistakes

- Thinking \`setTimeout(fn, 0)\` runs "immediately". It runs after all synchronous code **and** after every queued microtask.
- Forgetting that the caller of an \`async\` function keeps going while the function is paused.
- \`array.forEach(async ...)\`: \`forEach\` ignores the returned promises, so nothing waits for them.
- \`await\` inside a \`for\` loop runs requests **one after another**. That is correct when order matters, and slow when it doesn't (\`Promise.all\` runs them together).
`;

const eventLoop = lesson('event-loop', 'Event-Loop Order in Real Code', eventLoopMd, [
  await tracedOut({
    slug: 'trace-save-flow', title: 'Trace a save button', difficulty: 2, skills: ['code-reading', 'async-control-flow'],
    prompt: 'A save handler logs as it goes. Sort every log into synchronous code, microtasks and timers, then predict the full output.',
    code: code`
      const log = (msg) => console.log(msg);

      async function save(doc) {
        log('save: start ' + doc);
        await null;
        log('save: after await');
        setTimeout(() => log('toast: saved'), 0);
        return doc.toUpperCase();
      }

      function onClick() {
        log('click');
        save('draft').then((r) => log('then: ' + r));
        queueMicrotask(() => log('microtask'));
        setTimeout(() => log('timeout'), 0);
        log('click handler done');
      }

      onClick();
    `,
    trace: { title: 'onClick()', probes: { 4: [], 6: [], 13: [], 14: [], 16: [] }, notes: { 4: 'Sync: `save` runs until its first `await`.', 6: 'A microtask: `save` resumes after the click handler has finished.', 13: '`save` paused, so control returns here at once.', 14: 'Queued behind the `save` continuation.', 16: 'Still synchronous: nothing async has run yet.' } },
    hints: ['Everything in `onClick` runs before anything that was queued.', 'Microtask order: the `save` continuation was queued first, then the explicit microtask. The `.then` runs only after `save` returns.', 'Timer order: `timeout` was scheduled during the click; `toast` was scheduled later, while `save` resumed.'],
    explanation: 'The synchronous part prints `click`, `save: start draft` and `click handler done`. Then the microtasks run in the order they were queued: the `save` continuation (`save: after await`, which also schedules the toast timer and returns), then `microtask`, then the `.then` callback that the return just queued (`then: DRAFT`). Finally the timers run in scheduling order: `timeout` (scheduled during the click), then `toast: saved`.',
  }),
  await tracedOut({
    slug: 'trace-pool-limit-1', title: 'The same pool, one worker', skills: ['code-reading', 'async-control-flow'],
    prompt: 'This is the lesson\'s worker pool with `limit` set to 1 and different job durations. Predict the output.',
    code: code`
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

      async function runPool(jobs, limit) {
        const results = [];
        let next = 0;
        async function worker(name) {
          while (next < jobs.length) {
            const i = next++;
            console.log(\`\${name} starts \${jobs[i].id}\`);
            await sleep(jobs[i].ms);
            results[i] = jobs[i].id.toUpperCase();
          }
        }
        await Promise.all(Array.from({ length: limit }, (_, k) => worker('w' + k)));
        return results;
      }

      const jobs = [{ id: 'x', ms: 50 }, { id: 'y', ms: 10 }, { id: 'z', ms: 30 }];
      runPool(jobs, 1).then((r) => console.log(r.join('')));
      console.log('pool started');
    `,
    trace: { title: 'runPool(jobs, 1)', probes: { 8: ['next'], 15: ['results'] } },
    hints: ['With one worker, each job starts only after the previous sleep ends.', 'The pool call returns a promise at the first `await`, so the last line runs early.'],
    explanation: 'With a single worker the jobs run strictly one after another: `w0 starts x`. The worker pauses at its first `await`, so control returns to the top level and `pool started` prints next. After 50 ms comes `w0 starts y`, then `w0 starts z`, and finally the joined results `XYZ` in job order. Concurrency 1 makes the pool a plain sequential loop.',
  }),
  await checkedQuiz({
    slug: 'quiz-sequential-vs-parallel', title: 'Sequential or parallel?', difficulty: 2, skills: ['code-reading', 'async-control-flow'],
    prompt: 'Both functions load three profiles, and each simulated request takes 100 ms. The simulated clock is printed at the end. What does it print?\n\n' + fence(code`
      let clock = 0;
      const wait = (ms) => new Promise((r) => setTimeout(() => { clock += ms; r(); }, 0));
      const load = async (id) => { await wait(100); return id; };

      async function oneByOne(ids) {
        const out = [];
        for (const id of ids) out.push(await load(id));
        return out;
      }
      async function together(ids) {
        return Promise.all(ids.map((id) => load(id)));
      }

      await oneByOne([1, 2, 3]);
      const a = clock;
      clock = 0;
      await together([1, 2, 3]);
      console.log(a, clock);
    `) + '\n\n(`wait` adds its duration to `clock` instead of really sleeping, so `clock` is the total time charged by all the waits.)',
    run: { title: 'charged time', code: code`
      let clock = 0;
      const wait = (ms) => new Promise((r) => setTimeout(() => { clock += ms; r(); }, 0));
      const load = async (id) => { await wait(100); return id; };

      async function oneByOne(ids) {
        const out = [];
        for (const id of ids) out.push(await load(id));
        return out;
      }
      async function together(ids) {
        return Promise.all(ids.map((id) => load(id)));
      }

      await oneByOne([1, 2, 3]);
      const a = clock;
      clock = 0;
      await together([1, 2, 3]);
      console.log(a, clock);
    `, probes: { 7: ['id', 'clock'], 15: ['clock'] } },
    options: ['300 300', '300 100', '100 100', '100 300'],
    answer: '300 300',
    hints: ['Read `wait` carefully: what does `clock` measure? Elapsed time, or the sum of every wait?'],
    explanation: 'This is a reading trap. `wait` adds `ms` to `clock` every time it runs, so `clock` is the **total** of all waits, not elapsed wall time. Both versions perform three 100 ms waits, so both print 300. In real time, `together` would finish in about 100 ms and `oneByOne` in about 300 ms. Before trusting a metric, read how it is computed.',
  }),
  await spotFix({
    slug: 'spot-foreach-async', title: 'The import reports 0 rows', skills: ['code-reading', 'debugging', 'async-control-flow'],
    prompt: 'A CSV import validates rows with an async check and then reports how many passed. It always prints `imported 0 of 3`, although the rows are valid. Click the line that causes it.',
    code: code`
      const check = (row) => new Promise((resolve) => setTimeout(() => resolve(row.email.includes('@')), 10));

      async function importRows(rows) {
        const accepted = [];
        rows.forEach(async (row) => {
          if (await check(row)) accepted.push(row);
        });
        return \`imported \${accepted.length} of \${rows.length}\`;
      }

      const rows = [{ email: 'a@x.io' }, { email: 'b@x.io' }, { email: 'c@x.io' }];
    `,
    fixed: code`
      const check = (row) => new Promise((resolve) => setTimeout(() => resolve(row.email.includes('@')), 10));

      async function importRows(rows) {
        const accepted = [];
        for (const row of rows) {
          if (await check(row)) accepted.push(row);
        }
        return \`imported \${accepted.length} of \${rows.length}\`;
      }

      const rows = [{ email: 'a@x.io' }, { email: 'b@x.io' }, { email: 'c@x.io' }];
    `,
    check: { driver: `console.log(await importRows(rows));`, buggy: 'imported 0 of 3', fixed: 'imported 3 of 3' },
    bugLines: [5, 7],
    hints: ['`forEach` calls the async callback. Does it wait for the promise the callback returns?', 'The `return` runs before any `check` has resolved.'],
    explanation: '`forEach` ignores the promises its callback returns, so `importRows` reaches the `return` while all three checks are still pending, and `accepted` is empty. Use `for...of` with `await` (sequential), or `await Promise.all(rows.map(check))` and then filter (parallel). The two clickable lines are the `forEach(async` opener and its closing `});`, because both change in the fix.',
  }),
  stepsEx({
    slug: 'walk-retry-backoff', title: 'Walk through a retry helper', skills: ['code-reading', 'async-control-flow', 'reliability'],
    prompt: 'Read this retry helper step by step.\n\n' + fence(code`
      async function retry(task, { attempts = 3, baseMs = 100, sleep }) {
        let lastError;
        for (let n = 1; n <= attempts; n++) {
          try {
            return await task(n);
          } catch (err) {
            lastError = err;
            if (err.permanent) break;
            if (n < attempts) await sleep(baseMs * 2 ** (n - 1));
          }
        }
        throw lastError;
      }
    `),
    steps: [
      { text: '**Shape.** It is a loop of up to `attempts` tries. Success returns straight out of the loop (line 5); a failure is remembered in `lastError`.',
        question: 'Why does line 5 say `return await task(n)` instead of `return task(n)`?', options: ['So a rejection is caught by the `catch` on line 6', 'It makes the call faster', 'It is required inside a `for` loop', 'So `task` receives the attempt number'], answer: 0 },
      { text: 'Without `await`, a rejected promise would be returned unchanged, the `try` would have nothing to catch, and the loop would never retry. **`return await` inside `try` is not redundant.**',
        question: 'With the defaults and a task that always fails, which sleeps happen?', options: ['100 ms, then 200 ms', '100, 200, then 400 ms', '100 ms three times', 'None: it fails at once'], answer: 0 },
      { text: 'The sleep is `baseMs * 2 ** (n - 1)`, and it runs only `if (n < attempts)`. So it sleeps 100 ms after try 1 and 200 ms after try 2. There is no sleep after the last try.',
        question: 'A task throws `{ permanent: true }` on its first try. How many tries happen?', options: ['1', '2', '3', '0'], answer: 0 },
      { text: '`break` leaves the loop immediately on a permanent error, so there is no sleep and no retry. Line 12 then throws `lastError`. In one sentence: *"retry with exponential backoff, at most `attempts` tries, no retry for permanent errors, rethrowing the last error."*' },
    ],
    explanation: 'Reading a retry helper means answering three questions: what counts as failure (a rejection, caught only because of `return await`), how long it waits between tries, and what stops it early. Each one is a common source of production bugs.',
  }),
]);
await finishLesson(eventLoop, 'async-order/event-loop', { retrieves: { 'trace-save-flow': 'async-js/foundations/event-loop-order' } });

// ---------------------------------------------------------------- lesson 6: async bugs
const RACE = code`
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const api = { search: async (q) => { await sleep(q.length === 1 ? 80 : 20); return [q + '-result']; } };

  function createSearch(render) {
    let latest = 0;
    return async function onInput(q) {
      const id = ++latest;
      const results = await api.search(q);
      if (id !== latest) return console.log(\`drop "\${q}"\`);
      render(q, results);
    };
  }

  const onInput = createSearch((q, r) => console.log(\`show "\${q}" →\`, r));
  onInput('r');
  onInput('re');
`;

const asyncBugsMd = `
## The async bugs worth recognizing on sight

> **Recap** from [async/await](/lesson/async-js/foundations/async-await): a \`try/catch\` only catches a rejection that is awaited inside it. This lesson hunts the bugs that follow when that rule, or the order of responses, is forgotten.

Most async bugs in code review are one of a few shapes. Learn to recognize them by reading, before they reach production:

| shape | what you see in the code | what goes wrong |
|---|---|---|
| **missing await** | \`try { return load() } catch\`, or \`const user = getUser()\` | errors skip the \`catch\`; you get a Promise instead of a value |
| **lost results** | \`items.forEach(async ...)\` | nothing waits; results arrive after the function returned |
| **stale response** | each keystroke starts a request, and responses update the UI | a slow, older response overwrites a newer one |
| **double work** | a cache filled *after* \`await\` | concurrent callers all miss the cache and all load |
| **fail-fast surprise** | \`Promise.all\` | one rejection rejects everything, and the others' results are lost |

### Worked example: the "latest request wins" guard

Typing \`r\` and then \`re\` starts two searches. The one-letter search is slower, so it finishes **last**. Without a guard its results would overwrite the newer ones. The guard numbers each request and drops any response that is no longer the latest:

${await traceViz({
  title: 'Two overlapping searches',
  code: RACE,
  probes: { 7: ['q', 'latest'], 9: ['q', 'id', 'latest'] },
  notes: {
    7: ['First keystroke: request #1 for "r".', 'Second keystroke: request #2. The first request is still in flight.'],
    9: ['t=20: "re" resolves first. `id === latest`, so it renders.', 't=80: the old "r" request resolves late. `id` (1) ≠ `latest` (2), so it is dropped.'],
  },
})}

Delete line 9 and the screen would show results for "r" while the box says "re". When you read any code where events start async work and the results update shared state, look for this guard (or an \`AbortController\`).

### Common mistakes

- \`return promise\` inside \`try\` without \`await\`: the \`catch\` never sees the rejection.
- Caching the **value** after an \`await\` instead of caching the **promise** right away, so callers that arrive during the load trigger duplicate loads.
- Caching a rejected promise forever: one failed load poisons the cache.
- Using \`Promise.all\` where partial results are acceptable. Use \`Promise.allSettled\` instead.
`;

const asyncBugs = lesson('async-bugs', 'Async Bugs: Races, Lost Errors & Missing Awaits', asyncBugsMd, [
  await spotFix({
    slug: 'spot-return-without-await', title: 'The fallback never kicks in', skills: ['code-reading', 'debugging', 'error-handling'],
    prompt: 'When the primary price service is down, `getPrice` should fall back to the cached price. Instead, callers get the rejection: `await getPrice("pen")` throws `primary down` even though the cache has a price. Click the line that causes it.',
    code: code`
      const cache = new Map([['pen', 150]]);
      const primary = {
        async price(sku) {
          throw new Error('primary down');
        },
      };

      async function getPrice(sku) {
        try {
          return primary.price(sku);
        } catch (err) {
          if (cache.has(sku)) return cache.get(sku);
          throw err;
        }
      }
    `,
    fixed: code`
      const cache = new Map([['pen', 150]]);
      const primary = {
        async price(sku) {
          throw new Error('primary down');
        },
      };

      async function getPrice(sku) {
        try {
          return await primary.price(sku);
        } catch (err) {
          if (cache.has(sku)) return cache.get(sku);
          throw err;
        }
      }
    `,
    check: { driver: `try { console.log(await getPrice('pen')); } catch (e) { console.log('threw', e.message); }`, buggy: 'threw primary down', fixed: '150' },
    hints: ['`primary.price` is async, so it never throws synchronously. It returns a rejected promise.', 'The `try` block finishes as soon as it has *returned* the promise. Nothing inside the `try` waited for it.'],
    explanation: '`return primary.price(sku)` hands back the rejected promise without waiting, so the `try` block completes normally and the `catch` never runs. The rejection reaches the caller. `return await` waits **inside** the `try`, so a rejection is caught and the fallback applies. This is the one place where `return await` changes behavior.',
  }),
  await spotFix({
    slug: 'spot-stale-search', title: 'Results for an old query', skills: ['code-reading', 'debugging', 'async-control-flow'],
    prompt: 'Typing quickly sometimes leaves results for an older query on screen: type `r` then `re`, and the list ends up showing `r-result` under the `re` box. The code tries to guard against this. Click the line that makes the guard useless.',
    code: code`
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const api = { search: async (q) => { await sleep(q.length === 1 ? 80 : 20); return [q + '-result']; } };
      const screen = { query: '', results: [] };

      function createSearch() {
        let latest = 0;
        return async function onInput(q) {
          screen.query = q;
          const results = await api.search(q);
          const id = ++latest;
          if (id !== latest) return;
          screen.results = results;
        };
      }

      const onInput = createSearch();
    `,
    fixed: code`
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const api = { search: async (q) => { await sleep(q.length === 1 ? 80 : 20); return [q + '-result']; } };
      const screen = { query: '', results: [] };

      function createSearch() {
        let latest = 0;
        return async function onInput(q) {
          screen.query = q;
          const id = ++latest;
          const results = await api.search(q);
          if (id !== latest) return;
          screen.results = results;
        };
      }

      const onInput = createSearch();
    `,
    bugLines: [10],
    check: { driver: `await Promise.all([onInput('r'), onInput('re')]);\nconsole.log(screen.query, screen.results.join());`, buggy: 're r-result', fixed: 're re-result' },
    hints: ['When is the request number assigned: when the request starts, or when it finishes?', 'If the id is taken after the `await`, each response is always "the latest" at the moment it checks.'],
    explanation: 'The id is taken **after** the `await`, so each response numbers itself when it *arrives*. A response is therefore always the latest at the moment it checks, and the late "r" response overwrites "re". The id must be assigned when the request **starts**, before the `await`. The fix moves line 10 above the `await`; nothing else changes.',
  }),
  fixEx({
    slug: 'fix-inflight-cache', title: 'Fix: three loads for one user', difficulty: 3, skills: ['code-reading', 'debugging', 'caching', 'async-control-flow'],
    prompt: 'Profiles render in several widgets at once, and the backend sees three identical requests per page view. `createUserCache(load)` should:\n\n- call `load(id)` **at most once** for concurrent and later calls with the same id, and return the same value to every caller;\n- **not** cache failures: if a load rejects, every caller waiting on that load gets the rejection, and the **next** call retries;\n- keep different ids independent.\n\nRead the current code, work out why concurrent callers all miss, and fix it.',
    buggy: code`
      export function createUserCache(load) {
        const values = new Map();
        return async function getUser(id) {
          if (values.has(id)) return values.get(id);
          const user = await load(id);
          values.set(id, user);
          return user;
        };
      }
    `,
    fixed: code`
      export function createUserCache(load) {
        const pending = new Map();
        return function getUser(id) {
          if (!pending.has(id)) {
            const p = Promise.resolve()
              .then(() => load(id))
              .catch((err) => {
                pending.delete(id);
                throw err;
              });
            pending.set(id, p);
          }
          return pending.get(id);
        };
      }
    `,
    tests: [
      t('concurrent calls share one load', has('createUserCache') + `
        let calls = 0; const load = async (id) => { calls++; await new Promise((r) => setTimeout(r, 10)); return { id }; };
        const get = mod.createUserCache(load);
        const [a, b, c] = await Promise.all([get(1), get(1), get(1)]);
        assert.equal(calls, 1, 'load ran ' + calls + ' times for 3 concurrent calls');
        assert.deepStrictEqual(a, { id: 1 }); assert.equal(a, b); assert.equal(b, c);`),
      t('later calls hit the cache', `
        let calls = 0; const get = mod.createUserCache(async (id) => { calls++; return { id }; });
        await get(7); await get(7); assert.equal(calls, 1);`),
      t('ids are independent', `
        const seen = []; const get = mod.createUserCache(async (id) => { seen.push(id); return id * 10; });
        assert.deepStrictEqual(await Promise.all([get(1), get(2), get(1)]), [10, 20, 10]); assert.deepStrictEqual(seen.sort(), [1, 2]);`),
      t('failures reach every waiter and are not cached', `
        let calls = 0; const get = mod.createUserCache(async (id) => { calls++; await new Promise((r) => setTimeout(r, 5)); if (calls === 1) throw new Error('boom'); return 'ok'; });
        const results = await Promise.allSettled([get(1), get(1)]);
        assert.deepStrictEqual(results.map((r) => r.status), ['rejected', 'rejected']);
        assert.equal(results[0].reason.message, 'boom'); assert.equal(calls, 1);
        assert.equal(await get(1), 'ok'); assert.equal(calls, 2);`),
      t('a synchronous throw from load is a rejection, not a crash', `
        const get = mod.createUserCache(() => { throw new Error('sync'); });
        await assert.rejects(get(1), /sync/);`),
    ],
    hints: ['Trace three concurrent `getUser(1)` calls. What does `values.has(1)` return for the second and third calls, while the first is still awaiting?', 'Store something in the map **synchronously**, before any `await`: the promise itself.', 'Remove the entry when that promise rejects, so the next call retries. Wrap `load` so a synchronous throw becomes a rejection too.'],
    explanation: 'In the buggy version the cache is filled only **after** `await load(id)`, so every caller that arrives during the load sees an empty map and starts its own load. Storing the promise synchronously makes every concurrent caller share it. Deleting the entry on rejection keeps one failure from poisoning the cache, and `Promise.resolve().then(() => load(id))` turns a synchronous throw into a rejection. This "in-flight dedupe" pattern appears in DataLoader, React Query and most HTTP clients.',
  }),
  await checkedQuiz({
    slug: 'quiz-double-load-count', title: 'How many loads?', difficulty: 2, skills: ['code-reading', 'caching'],
    reviewOf: ref('async-bugs', 'fix-inflight-cache'),
    prompt: 'This is the buggy cache from the challenge. Three widgets ask for user 1 at the same time, then one more asks after all of them are done. What does this print?\n\n' + fence(code`
      let loads = 0;
      const load = async (id) => { loads++; await null; return { id }; };

      function createUserCache(load) {
        const values = new Map();
        return async function getUser(id) {
          if (values.has(id)) return values.get(id);
          const user = await load(id);
          values.set(id, user);
          return user;
        };
      }

      const getUser = createUserCache(load);
      const [a, b] = await Promise.all([getUser(1), getUser(1), getUser(1)]);
      await getUser(1);
      console.log(loads, a === b);
    `),
    run: { title: 'the cache-after-await bug', code: code`
      let loads = 0;
      const load = async (id) => { loads++; await null; return { id }; };

      function createUserCache(load) {
        const values = new Map();
        return async function getUser(id) {
          if (values.has(id)) return values.get(id);
          const user = await load(id);
          values.set(id, user);
          return user;
        };
      }

      const getUser = createUserCache(load);
      const [a, b] = await Promise.all([getUser(1), getUser(1), getUser(1)]);
      await getUser(1);
      console.log(loads, a === b);
    `, probes: { 7: ['id', 'values.has(id)', 'loads'], 17: ['loads'] } },
    options: ['3 false', '1 true', '4 false', '3 true'],
    answer: '3 false',
    hints: ['All three calls check the map before any of them reaches `values.set`.', 'Each load returns a new object. The fourth call finds the last one that was stored.'],
    explanation: 'All three concurrent calls check `values.has(1)` before any load finishes, so all three load: `loads` is 3. Each load returns a **new** object, so `a === b` is `false`, and callers render different objects for the same user. The fourth call is a cache hit, so the count stays at 3.',
  }),
  await tracedOut({
    slug: 'trace-all-vs-allsettled', title: 'Fail fast vs settle all', difficulty: 2, skills: ['code-reading', 'error-handling', 'async-control-flow'],
    prompt: 'A dashboard loads three widgets. Predict the output of both strategies.',
    code: code`
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const widgets = {
        sales: async () => { await sleep(30); return 'sales ok'; },
        stock: async () => { await sleep(10); throw new Error('stock timeout'); },
        users: async () => { await sleep(20); return 'users ok'; },
      };

      async function strict() {
        try {
          const all = await Promise.all(Object.values(widgets).map((w) => w()));
          console.log('strict:', all.join(', '));
        } catch (err) {
          console.log('strict failed:', err.message);
        }
      }

      async function tolerant() {
        const settled = await Promise.allSettled(Object.values(widgets).map((w) => w()));
        console.log('tolerant:', settled.map((s) => (s.status === 'fulfilled' ? s.value : 'ERR ' + s.reason.message)).join(', '));
      }

      await strict();
      await tolerant();
    `,
    trace: { title: 'two strategies', probes: { 13: ['err.message'], 19: ['settled.map((s) => s.status)'] }, notes: { 13: 't=10: the first rejection rejects the whole `Promise.all`. The other widgets keep running, but their results are discarded.', 19: '`allSettled` waits for all three and reports each outcome.' } },
    hints: ['`Promise.all` rejects as soon as any input rejects.', '`allSettled` never rejects. It reports `{ status, value | reason }` for each input, in input order.'],
    explanation: '`Promise.all` rejects as soon as `stock` throws (at 10 ms), so `strict` prints only the error. The sales and users results still arrive later, but nobody uses them. `allSettled` waits for all three and keeps input order: `sales ok, ERR stock timeout, users ok`. For dashboards, where partial data beats none, `allSettled` is usually what you want.',
  }),
  matchEx({
    slug: 'match-async-smells', title: 'Async smell → consequence', skills: ['code-reading', 'async-control-flow'],
    prompt: 'Match each line you might see in review to what it causes.',
    pairs: [
      ['`try { return fetchUser(id) } catch (e) { ... }`', 'Rejections skip the catch block'],
      ['`ids.forEach(async (id) => { await save(id) })`', 'The caller continues before any save finishes'],
      ['`const data = await res.json(); cache.set(key, data)`', 'Concurrent callers each start a duplicate request'],
      ['`setResults(await search(q))` on every keystroke', 'Slow old responses overwrite newer ones'],
      ['`await Promise.all(widgets.map(load))`', 'One failure discards every other result'],
    ],
    explanation: 'Each smell can be found by reading, without running anything. That is why they are worth memorizing: you can flag them in code review at a glance.',
  }),
]);
await finishLesson(asyncBugs, 'async-order/async-bugs', { retrieves: { 'spot-return-without-await': 'async-js/foundations/await-inside-try', 'match-async-smells': 'async-js/patterns/floating-promises' } });

export default module_(M, 'Async Order & Async Bugs', [eventLoop, asyncBugs]);
