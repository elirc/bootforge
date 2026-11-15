import { lesson, module_, codeEx, quiz, outputEx, code } from '../_lib.mjs';
import { ASYNC, SCHED, SCHED_SRC, drills, starter } from './_perf.mjs';

const C = 'performance-caching/rate-control';

// ---------- Lesson: debounce-throttle ----------

const debounceThrottle = lesson(
  'debounce-throttle',
  'Debounce and Throttle on a Fake Scheduler',
  `
## Doing less work on purpose

Some events arrive far faster than you want to act on them: keystrokes, scroll and resize events, sensor readings. Two classic wrappers limit how often the real handler runs:

- **Debounce**: wait until the events **stop** for \`wait\` ms, then run once with the latest arguments. Use it for search-as-you-type, autosave and window-resize layout.
- **Throttle**: run **at most once per interval** while events keep coming. Use it for scroll position, progress reporting and drag handlers.

Both depend on time, so we never use the real \`setTimeout\`. Every function takes a **scheduler** object with \`now()\`, \`setTimeout(fn, ms)\` and \`clearTimeout(id)\`. Tests pass a **fake** scheduler whose clock only moves when the test calls \`advance(ms)\`, and which then runs due timers in order:

\`\`\`js
${SCHED_SRC}
\`\`\`

With it, a debounce is a cancel-and-reschedule on every call:

\`\`\`js
function debounce(fn, wait, scheduler) {
  let timer = null;
  return (...args) => {
    scheduler.clearTimeout(timer);                               // forget the previous plan
    timer = scheduler.setTimeout(() => fn(...args), wait);       // restart the quiet period
  };
}

const s = makeScheduler();
const log = [];
const save = debounce((text) => log.push(s.now() + ':' + text), 200, s);
save('h'); s.advance(100); save('hi'); s.advance(199);
// log is [] because the quiet period restarted at t = 100
s.advance(1);
// log is ['300:hi']: one call, with the latest argument
\`\`\`

Line by line: each call clears the pending timer and schedules a new one \`wait\` ms out, capturing the newest \`args\`. The first call's timer (due at 200) was cancelled at t = 100, so only the second call's timer (due at 300) fires. In the test, \`advance\` moves the clock exactly, so the assertions are deterministic and take no real time.

### Common mistakes

- **Debouncing a fresh wrapper every time** (calling \`debounce(...)\` inside the event handler), so each event gets its own timer and nothing is ever cancelled.
- **Throttling when you meant debounce**, or the reverse. Ask "should it fire **during** the burst (throttle) or only **after** it (debounce)?"
- **Losing the last event.** A leading-only throttle drops the final position of a scroll. Add a trailing call when the final value matters.
- **Starvation.** A debounce under a constant stream of events never fires. A \`maxWait\` bound fixes that (see the challenge).
`,
  [
    quiz({
      slug: 'quiz-debounce-vs-throttle',
      prompt: 'Which pairing is right?',
      options: [
        'Search-as-you-type → debounce. Scroll-position tracking → throttle.',
        'Search-as-you-type → throttle. Scroll-position tracking → debounce.',
        'Both → debounce',
        'Both → throttle',
      ],
      answer: 0,
      hints: ['Do you want results while the user is still typing, or only once they pause?'],
      explanation:
        'Search should run once the user pauses, not on every keystroke, so debounce it. Scroll tracking must keep updating during the scroll at a bounded rate, so throttle it. Debouncing scroll would freeze the UI until scrolling stops.',
    }),
    quiz({
      slug: 'quiz-fake-scheduler',
      prompt: 'Why do these exercises inject a scheduler object instead of calling the global `setTimeout`?',
      options: [
        'Tests can advance time instantly and exactly, so timing behaviour is deterministic and fast',
        'The global setTimeout does not exist in Node',
        'Injected schedulers make the timers more accurate in production, where real system clocks drift',
        'It stops the functions from ever using closures',
      ],
      answer: 0,
      hints: ["How long would a test with real 500 ms timers take, and would it be exact?"],
      explanation:
        'With real timers a test must actually wait, and timing jitter makes boundaries flaky. A fake scheduler turns time into data: `advance(199)` then `advance(1)` checks the exact firing moment in microseconds. In production you pass an object that wraps the real setTimeout and clearTimeout.',
    }),
    outputEx({
      slug: 'output-debounce-trace',
      code:
        SCHED_SRC +
        '\n' +
        code`
          const s = makeScheduler();
          function debounce(fn, wait) {
            let id = null;
            return (...args) => {
              s.clearTimeout(id);
              id = s.setTimeout(() => fn(...args), wait);
            };
          }
          const log = [];
          const search = debounce((q) => log.push(s.now() + ':' + q), 200);
          search('r'); s.advance(50);
          search('re'); s.advance(50);
          search('rea'); s.advance(300);
          search('react'); s.advance(199);
          console.log(log.join(' '));
          s.advance(1);
          console.log(log.join(' '));
        `,
      difficulty: 2,
      hints: ['Each call pushes the deadline to 200 ms after itself.', 'The last call happens at t = 400.'],
      explanation:
        'Calls at 0, 50 and 100 keep rescheduling, so only the timer from t = 100 survives and fires at 300 with "rea". "react" is called at t = 400 and is due at 600. After advancing to 599 it has not fired, so the first line shows only "300:rea". One more millisecond fires it.',
    }),
    outputEx({
      slug: 'output-throttle-trace',
      code:
        SCHED_SRC +
        '\n' +
        code`
          const s = makeScheduler();
          function throttle(fn, interval) {
            let last = -Infinity;
            return (...args) => {
              if (s.now() - last >= interval) {
                last = s.now();
                fn(...args);
              }
            };
          }
          const log = [];
          const onScroll = throttle((y) => log.push(s.now() + ':' + y), 100);
          for (let i = 0; i < 6; i++) {
            onScroll(i * 40);
            s.advance(40);
          }
          console.log(log.join(' '));
        `,
      difficulty: 2,
      hints: ['Calls arrive at t = 0, 40, 80, 120, 160 and 200.', 'A call fires only if 100 ms have passed since the last one that fired.'],
      explanation:
        'The call at 0 fires. 40 and 80 are within 100 ms of it and are dropped. 120 fires (120 − 0 ≥ 100). 160 and 200 are within 100 ms of 120 and are dropped. A leading-only throttle never reports the final position (200), which is why trailing throttles exist.',
    }),
    ...drills(
      [
        {
          slug: 'debounce-trailing',
          title: 'Trailing debounce',
          prompt: 'Export `debounce(fn, waitMs, scheduler)`. The returned function, once calls stop for `waitMs`, calls `fn` once with the **latest** arguments. Use only `scheduler.setTimeout` and `scheduler.clearTimeout`.',
          starter: starter('debounce(fn, waitMs, scheduler)'),
          sol: 'export function debounce(fn, waitMs, scheduler) {\n  let timer = null;\n  return (...args) => {\n    if (timer !== null) scheduler.clearTimeout(timer);\n    timer = scheduler.setTimeout(() => {\n      timer = null;\n      fn(...args);\n    }, waitMs);\n  };\n}',
          tests: [
            { name: 'fires once after quiet period', code: SCHED + "assert.equal(typeof mod.debounce, 'function', 'export debounce'); const s = makeScheduler(); const log = []; const d = mod.debounce((x) => log.push(s.now() + ':' + x), 100, s); d('a'); s.advance(60); d('b'); s.advance(99); assert.deepStrictEqual(log, []); s.advance(1); assert.deepStrictEqual(log, ['160:b']);" },
            { name: 'separate bursts fire separately', code: SCHED + "const s = makeScheduler(); const log = []; const d = mod.debounce((x) => log.push(x), 50, s); d(1); s.advance(50); d(2); s.advance(50); assert.deepStrictEqual(log, [1, 2]);" },
            { name: 'passes all arguments', code: SCHED + 'const s = makeScheduler(); let got; const d = mod.debounce((...a) => { got = a; }, 10, s); d(1, 2, 3); s.advance(10); assert.deepStrictEqual(got, [1, 2, 3]);' },
          ],
          hints: ['Keep the timer id in the closure.', 'Each call clears the old timer and schedules a new one with the new args.'],
          why: 'Every call cancels the pending plan and makes a new one, so the function fires only after a full quiet period, with the newest arguments captured in the closure. With the fake scheduler, the exact boundary (99 ms nothing, 100 ms fires) is an ordinary assertion.',
        },
        {
          slug: 'debounce-cancel',
          title: 'Debounce with cancel()',
          prompt: 'Export `debounceCancelable(fn, waitMs, scheduler)`. It is a trailing debounce, and the returned function also has a `cancel()` method that discards any pending call. Calls after `cancel()` work normally.',
          starter: starter('debounceCancelable(fn, waitMs, scheduler)'),
          sol: 'export function debounceCancelable(fn, waitMs, scheduler) {\n  let timer = null;\n  const d = (...args) => {\n    if (timer !== null) scheduler.clearTimeout(timer);\n    timer = scheduler.setTimeout(() => {\n      timer = null;\n      fn(...args);\n    }, waitMs);\n  };\n  d.cancel = () => {\n    if (timer !== null) scheduler.clearTimeout(timer);\n    timer = null;\n  };\n  return d;\n}',
          tests: [
            { name: 'cancel drops the pending call', code: SCHED + "assert.equal(typeof mod.debounceCancelable, 'function', 'export debounceCancelable'); const s = makeScheduler(); const log = []; const d = mod.debounceCancelable((x) => log.push(x), 100, s); d('a'); s.advance(50); d.cancel(); s.advance(500); assert.deepStrictEqual(log, []); assert.equal(s.pending(), 0, 'no timer left behind');" },
            { name: 'works after cancel', code: SCHED + "const s = makeScheduler(); const log = []; const d = mod.debounceCancelable((x) => log.push(x), 100, s); d('a'); d.cancel(); d('b'); s.advance(100); assert.deepStrictEqual(log, ['b']);" },
            { name: 'cancel with nothing pending is harmless', code: SCHED + 'const s = makeScheduler(); const d = mod.debounceCancelable(() => {}, 10, s); d.cancel(); d.cancel(); assert.equal(s.pending(), 0);' },
          ],
          hints: ["A trailing debounce keeps one pending timer. cancel only needs to clear that timer and forget it.", 'Attach `cancel` to the returned function and clear the stored timer.'],
          why: 'Cancel is what you call when a component unmounts or a form is submitted. A debounced autosave that fires after the user navigated away writes to a form that no longer exists. Checking that no timer is left pending catches the leak, not just the missing call.',
        },
        {
          slug: 'debounce-flush',
          title: 'Debounce with flush()',
          prompt: 'Export `debounceFlushable(fn, waitMs, scheduler)`. It is a trailing debounce plus a `flush()` method: if a call is pending, run `fn` **now** with the latest arguments and cancel the timer, so it does not fire again later. With nothing pending, `flush()` does nothing.',
          starter: starter('debounceFlushable(fn, waitMs, scheduler)'),
          sol: 'export function debounceFlushable(fn, waitMs, scheduler) {\n  let timer = null;\n  let lastArgs = null;\n  const run = () => {\n    const args = lastArgs;\n    timer = null;\n    lastArgs = null;\n    fn(...args);\n  };\n  const d = (...args) => {\n    lastArgs = args;\n    if (timer !== null) scheduler.clearTimeout(timer);\n    timer = scheduler.setTimeout(run, waitMs);\n  };\n  d.flush = () => {\n    if (timer === null) return;\n    scheduler.clearTimeout(timer);\n    run();\n  };\n  return d;\n}',
          tests: [
            { name: 'flush runs immediately, once', code: SCHED + "assert.equal(typeof mod.debounceFlushable, 'function', 'export debounceFlushable'); const s = makeScheduler(); const log = []; const d = mod.debounceFlushable((x) => log.push(s.now() + ':' + x), 100, s); d('draft1'); s.advance(10); d('draft2'); s.advance(10); d.flush(); assert.deepStrictEqual(log, ['20:draft2']); s.advance(1000); assert.deepStrictEqual(log, ['20:draft2'], 'must not fire again after flush');" },
            { name: 'flush with nothing pending', code: SCHED + 'const s = makeScheduler(); let n = 0; const d = mod.debounceFlushable(() => n++, 100, s); d.flush(); d(1); s.advance(100); d.flush(); assert.equal(n, 1);' },
            { name: 'after a flush, calls debounce normally again', code: SCHED + "const s = makeScheduler(); const log = []; const d = mod.debounceFlushable((x) => log.push(s.now() + ':' + x), 100, s); d('a'); d.flush(); d.flush(); assert.deepStrictEqual(log, ['0:a'], 'the second flush has nothing pending'); d('b'); s.advance(99); assert.deepStrictEqual(log, ['0:a']); s.advance(1); assert.deepStrictEqual(log, ['0:a', '100:b']);" },
          ],
          hints: ['Remember the latest args separately from the timer.', 'flush: if a timer exists, clear it and run with the saved args.'],
          why: 'Flush is the "save now" button for a debounced autosave: on blur or before unload you cannot wait for the quiet period. Running the pending call immediately and cancelling the timer guarantees the work happens exactly once, never zero times and never twice.',
        },
        {
          slug: 'debounce-leading',
          title: 'Leading-edge debounce',
          prompt: 'Export `debounceLeading(fn, waitMs, scheduler)`. A call fires `fn` **immediately** if no cooldown is active. Every call, firing or not, (re)starts a `waitMs` cooldown. Calls during the cooldown are dropped, with no trailing call.',
          starter: starter('debounceLeading(fn, waitMs, scheduler)'),
          sol: 'export function debounceLeading(fn, waitMs, scheduler) {\n  let timer = null;\n  return (...args) => {\n    if (timer === null) fn(...args);\n    else scheduler.clearTimeout(timer);\n    timer = scheduler.setTimeout(() => {\n      timer = null;\n    }, waitMs);\n  };\n}',
          tests: [
            { name: 'first call fires, burst is dropped', code: SCHED + "assert.equal(typeof mod.debounceLeading, 'function', 'export debounceLeading'); const s = makeScheduler(); const log = []; const d = mod.debounceLeading((x) => log.push(s.now() + ':' + x), 100, s); d('a'); s.advance(50); d('b'); s.advance(99); d('c'); s.advance(100); assert.deepStrictEqual(log, ['0:a']); d('d'); assert.deepStrictEqual(log, ['0:a', '249:d']);" },
            { name: 'quiet gap re-arms', code: SCHED + 'const s = makeScheduler(); let n = 0; const d = mod.debounceLeading(() => n++, 10, s); d(); s.advance(10); d(); assert.equal(n, 2);' },
            { name: 'dropped calls keep extending the cooldown', code: SCHED + "const s = makeScheduler(); const log = []; const d = mod.debounceLeading((...a) => log.push(s.now() + ':' + a.join(',')), 50, s); d(1, 2); s.advance(40); d(3); s.advance(40); d(4); assert.deepStrictEqual(log, ['0:1,2'], 'each dropped call restarts the cooldown'); s.advance(50); d(5, 6); assert.deepStrictEqual(log, ['0:1,2', '130:5,6']);" },
          ],
          hints: ["Fire when no cooldown is running. Every call, whether it fires or not, restarts the cooldown.", 'If no cooldown timer exists, call fn. Then always restart the cooldown timer.'],
          why: 'The leading edge gives instant feedback, for example a "Submit" button that reacts to the first click and ignores the double-click that follows. Restarting the cooldown on every call means a continuous burst stays suppressed until it truly stops, unlike a throttle.',
        },
        {
          slug: 'throttle-leading',
          title: 'Leading throttle',
          prompt: 'Export `throttle(fn, intervalMs, scheduler)`. A call fires `fn` immediately if at least `intervalMs` has passed since the last call that **fired** (by `scheduler.now()`). The very first call always fires. Other calls are dropped.',
          starter: starter('throttle(fn, intervalMs, scheduler)'),
          sol: 'export function throttle(fn, intervalMs, scheduler) {\n  let last = null;\n  return (...args) => {\n    const t = scheduler.now();\n    if (last === null || t - last >= intervalMs) {\n      last = t;\n      fn(...args);\n    }\n  };\n}',
          tests: [
            { name: 'at most once per interval', code: SCHED + "assert.equal(typeof mod.throttle, 'function', 'export throttle'); const s = makeScheduler(); const log = []; const th = mod.throttle((y) => log.push(s.now() + ':' + y), 100, s); for (let i = 0; i < 8; i++) { th(i); s.advance(30); } assert.deepStrictEqual(log, ['0:0', '120:4']);" },
            { name: 'exact interval boundary fires', code: SCHED + 'const s = makeScheduler(); let n = 0; const th = mod.throttle(() => n++, 50, s); th(); s.advance(49); th(); s.advance(1); th(); assert.equal(n, 2);' },
            { name: 'first call fires even at time 0', code: SCHED + 'const s = makeScheduler(); let n = 0; mod.throttle(() => n++, 1000, s)(); assert.equal(n, 1);' },
          ],
          hints: ["Compare now with the time of the last call that fired, not the last call made.", 'Remember the time of the last call that fired. Start with null so that the first call always fires.'],
          why: 'A leading throttle needs no timers at all, just a timestamp comparison against the injected clock. Starting from null (rather than 0) matters: with `last = 0`, a call at t = 0 would be blocked by a fire that never happened.',
        },
        {
          slug: 'throttle-trailing',
          title: 'Throttle with a trailing call',
          prompt: code`
            Export \`throttleTrailing(fn, intervalMs, scheduler)\`. If no window is open, a call fires \`fn\` immediately and opens an \`intervalMs\` window.
            Calls during the window only remember their arguments (the latest wins). When the window closes, if any call arrived during it, fire \`fn\` with the latest arguments, and that trailing call opens a new window. A window that closes with no pending call just closes.
          `,
          starter: starter('throttleTrailing(fn, intervalMs, scheduler)'),
          sol: 'export function throttleTrailing(fn, intervalMs, scheduler) {\n  let timer = null;\n  let pending = null;\n  const openWindow = () => {\n    timer = scheduler.setTimeout(() => {\n      timer = null;\n      if (pending) {\n        const args = pending;\n        pending = null;\n        fn(...args);\n        openWindow();\n      }\n    }, intervalMs);\n  };\n  return (...args) => {\n    if (timer === null) {\n      fn(...args);\n      openWindow();\n    } else {\n      pending = args;\n    }\n  };\n}',
          tests: [
            { name: 'leading, trailing and re-opened windows', code: SCHED + "assert.equal(typeof mod.throttleTrailing, 'function', 'export throttleTrailing'); const s = makeScheduler(); const log = []; const th = mod.throttleTrailing((x) => log.push(s.now() + ':' + x), 100, s); th(1); s.advance(30); th(2); s.advance(30); th(3); s.advance(90); th(4); s.advance(200); th(5); assert.deepStrictEqual(log, ['0:1', '100:3', '200:4', '350:5']);" },
            { name: 'single call has no trailing duplicate', code: SCHED + 'const s = makeScheduler(); let n = 0; const th = mod.throttleTrailing(() => n++, 100, s); th(); s.advance(500); assert.equal(n, 1); assert.equal(s.pending(), 0);' },
            { name: 'the trailing call uses only the latest arguments', code: SCHED + "const s = makeScheduler(); const log = []; const f = mod.throttleTrailing((x) => log.push(s.now() + ':' + x), 100, s); f('a'); f('b'); f('c'); s.advance(100); assert.deepStrictEqual(log, ['0:a', '100:c']); s.advance(100); assert.deepStrictEqual(log, ['0:a', '100:c'], 'an empty window just closes'); f('d'); assert.deepStrictEqual(log, ['0:a', '100:c', '200:d']);" },
          ],
          hints: ['Track an open-window timer and the pending args.', 'When the window timer fires with pending args, call fn and open another window.'],
          why: 'The trailing call guarantees the final state is delivered (the last scroll position, the final slider value) while still capping the rate. Opening a new window after the trailing call keeps the guarantee that calls are at least intervalMs apart. A single isolated call fires exactly once, with no ghost repeat.',
        },
        {
          slug: 'sliding-window-limiter',
          title: 'Sliding-window rate limiter',
          prompt: 'Export `createRateLimiter(limit, windowMs, now)` returning `{ tryAcquire() }`. `tryAcquire` returns `true`, and records the current time, if fewer than `limit` successful acquisitions have timestamps `t` with `now() - t < windowMs`. Otherwise it returns `false` (recording nothing). Discard old timestamps so memory stays bounded.',
          starter: starter('createRateLimiter(limit, windowMs, now)'),
          sol: 'export function createRateLimiter(limit, windowMs, now) {\n  const stamps = [];\n  return {\n    tryAcquire() {\n      const t = now();\n      while (stamps.length && t - stamps[0] >= windowMs) stamps.shift();\n      if (stamps.length >= limit) return false;\n      stamps.push(t);\n      return true;\n    },\n  };\n}',
          tests: [
            { name: 'limit within the window', code: "assert.equal(typeof mod.createRateLimiter, 'function', 'export createRateLimiter'); let t = 0; const rl = mod.createRateLimiter(3, 1000, () => t); assert.deepStrictEqual([rl.tryAcquire(), rl.tryAcquire(), rl.tryAcquire(), rl.tryAcquire()], [true, true, true, false]); t = 999; assert.equal(rl.tryAcquire(), false); t = 1000; assert.equal(rl.tryAcquire(), true);" },
            { name: 'window slides per request', code: 'let t = 0; const rl = mod.createRateLimiter(2, 100, () => t); rl.tryAcquire(); t = 60; rl.tryAcquire(); t = 100; assert.equal(rl.tryAcquire(), true, "the t=0 stamp has left the window"); assert.equal(rl.tryAcquire(), false); t = 160; assert.equal(rl.tryAcquire(), true);' },
            { name: 'rejections are not recorded', code: 'let t = 0; const rl = mod.createRateLimiter(1, 100, () => t); rl.tryAcquire(); for (let i = 0; i < 5; i++) rl.tryAcquire(); t = 100; assert.equal(rl.tryAcquire(), true);' },
          ],
          hints: ['Keep a queue of successful timestamps in time order.', 'Before deciding, drop timestamps that have left the window from the front.'],
          why: 'A sliding log is the most precise rate limiter: it counts exactly the acquisitions in the last windowMs, without the burst-at-the-boundary problem of fixed windows. Recording only successes stops rejected retries from extending the lockout, which would punish a client for retrying.',
        },
        {
          slug: 'typeahead',
          title: 'Debounced typeahead that skips useless searches',
          prompt: code`
            Export \`createTypeahead(search, waitMs, scheduler)\` returning \`{ input(text) }\`. Each \`input\` call debounces: after \`waitMs\` of no input, take the latest text, trimmed.
            If it is empty, or equal to the query most recently passed to \`search\`, do nothing. Otherwise call \`search(query)\` and remember the query.
          `,
          starter: starter('createTypeahead(search, waitMs, scheduler)'),
          sol: "export function createTypeahead(search, waitMs, scheduler) {\n  let timer = null;\n  let lastQuery = null;\n  return {\n    input(text) {\n      if (timer !== null) scheduler.clearTimeout(timer);\n      timer = scheduler.setTimeout(() => {\n        timer = null;\n        const q = text.trim();\n        if (q === '' || q === lastQuery) return;\n        lastQuery = q;\n        search(q);\n      }, waitMs);\n    },\n  };\n}",
          tests: [
            { name: 'debounces keystrokes', code: SCHED + "assert.equal(typeof mod.createTypeahead, 'function', 'export createTypeahead'); const s = makeScheduler(); const q = []; const ta = mod.createTypeahead((x) => q.push(s.now() + ':' + x), 150, s); ta.input('c'); s.advance(40); ta.input('ca'); s.advance(40); ta.input('cat'); s.advance(150); assert.deepStrictEqual(q, ['230:cat']);" },
            { name: 'skips blank and repeated queries', code: SCHED + "const s = makeScheduler(); const q = []; const ta = mod.createTypeahead((x) => q.push(x), 100, s); ta.input('dog'); s.advance(100); ta.input('dog '); s.advance(100); ta.input('   '); s.advance(100); ta.input('dogs'); s.advance(100); ta.input('dog'); s.advance(100); assert.deepStrictEqual(q, ['dog', 'dogs', 'dog']);" },
            { name: 'compares trimmed queries and uses the last text of a burst', code: SCHED + "const s = makeScheduler(); const sent = []; const t = mod.createTypeahead((q) => sent.push(s.now() + ':' + q), 200, s); t.input('ca'); s.advance(150); t.input('  cat '); s.advance(199); assert.deepStrictEqual(sent, []); s.advance(1); assert.deepStrictEqual(sent, ['350:cat']); t.input('cat  '); s.advance(200); assert.deepStrictEqual(sent, ['350:cat'], 'the same trimmed query is not sent again'); t.input('dog'); s.advance(200); assert.deepStrictEqual(sent, ['350:cat', '750:dog']);" },
          ],
          hints: ['A plain trailing debounce, with the filtering inside the timer callback.', 'Compare against the last query actually sent, not the last text typed.'],
          why: 'Debouncing removes the per-keystroke requests, and the filter removes the requests that would return what is already on screen. "dog" followed by "dog " (just a trailing space) costs nothing. Comparing against the last query sent, not the last input, is what lets "dog" run again after "dogs".',
          reviewOf: `${C}/debounce-throttle/debounce-max-wait`,
        },
      ],
      ['debounce-throttle', 'closures']
    ),
    codeEx({
      slug: 'debounce-max-wait',
      title: 'Challenge: debounce with maxWait',
      prompt: code`
        A plain debounce never fires while events keep coming. Export \`debounce(fn, waitMs, maxWaitMs, scheduler)\`:

        - It is a trailing debounce: \`fn\` runs with the latest arguments once \`waitMs\` passes with no calls.
        - However, once a burst starts (the first call with nothing pending), \`fn\` must run no later than \`maxWaitMs\` after that first call, even if calls continue.
        - Running \`fn\` ends the burst: the next call starts a new one, with a fresh maxWait deadline.
        - The returned function has \`cancel()\`, which drops any pending call and leaves no timers behind.
      `,
      difficulty: 3,
      starter: starter('debounce(fn, waitMs, maxWaitMs, scheduler)'),
      solution: code`
        export function debounce(fn, waitMs, maxWaitMs, scheduler) {
          let waitTimer = null;
          let maxTimer = null;
          let lastArgs = null;

          const clear = () => {
            if (waitTimer !== null) scheduler.clearTimeout(waitTimer);
            if (maxTimer !== null) scheduler.clearTimeout(maxTimer);
            waitTimer = null;
            maxTimer = null;
          };
          const invoke = () => {
            const args = lastArgs;
            clear();
            lastArgs = null;
            fn(...args);
          };

          const debounced = (...args) => {
            lastArgs = args;
            if (waitTimer !== null) scheduler.clearTimeout(waitTimer);
            waitTimer = scheduler.setTimeout(invoke, waitMs);
            if (maxTimer === null) maxTimer = scheduler.setTimeout(invoke, maxWaitMs);
          };
          debounced.cancel = () => {
            clear();
            lastArgs = null;
          };
          return debounced;
        }
      `,
      tests: [
        { name: 'quiet period still works', code: SCHED + "assert.equal(typeof mod.debounce, 'function', 'export debounce'); const s = makeScheduler(); const log = []; const d = mod.debounce((x) => log.push(s.now() + ':' + x), 100, 250, s); d('a'); s.advance(100); assert.deepStrictEqual(log, ['100:a']); assert.equal(s.pending(), 0, 'no leftover maxWait timer');" },
        { name: 'maxWait bounds a continuous stream', code: SCHED + "const s = makeScheduler(); const log = []; const d = mod.debounce((x) => log.push(s.now() + ':' + x), 100, 250, s); for (let t = 0; t <= 400; t += 50) { d(t); s.advance(50); } s.advance(100); assert.deepStrictEqual(log, ['250:200', '500:400']);" },
        { name: 'a new burst gets a fresh deadline', code: SCHED + "const s = makeScheduler(); const log = []; const d = mod.debounce((x) => log.push(s.now() + ':' + x), 100, 250, s); d('a'); s.advance(100); s.advance(900); d('b'); s.advance(60); d('c'); s.advance(100); assert.deepStrictEqual(log, ['100:a', '1160:c']);" },
        { name: 'cancel clears everything', code: SCHED + "const s = makeScheduler(); const log = []; const d = mod.debounce((x) => log.push(x), 100, 250, s); d(1); s.advance(50); d(2); d.cancel(); s.advance(1000); assert.deepStrictEqual(log, []); assert.equal(s.pending(), 0); d(3); s.advance(100); assert.deepStrictEqual(log, [3]);" },
      ],
      hints: [
        'Use two timers: a wait timer that is reset on every call, and a max timer set only by the first call of a burst.',
        'Whichever timer fires first invokes fn and must clear the other one.',
        'Store the latest args separately, since either timer can be the one that fires.',
      ],
      explanation:
        'maxWait fixes debounce\'s starvation problem. Under a constant stream, such as typing without pause or continuous resize, a plain debounce would never run, so an autosave would never save. The second timer is a hard deadline anchored at the start of the burst, and whichever timer fires first wins and clears the other. Clearing both timers on invoke resets the burst, and checking that no timers are pending catches the classic leak where a stale max timer fires a duplicate call later. This is exactly lodash\'s `debounce(fn, wait, { maxWait })`, and with maxWait equal to wait it behaves like a throttle.',
      skills: ['debounce-throttle', 'closures'],
    }),
  ]
);

// ---------- Lesson: coalescing-backpressure ----------

const coalescingBackpressure = lesson(
  'coalescing-backpressure',
  'Request Coalescing and Bounded Queues',
  `
## Fewer, bigger requests and a limit on waiting

Two more ways to keep a system healthy under load:

**Coalescing** merges many small requests that arrive close together into one. The first item opens a short window, and everything that arrives before it closes is flushed as a single batch. Analytics beacons, "mark as read" calls and database writes all benefit, because one round trip for 50 items beats 50 round trips. A \`maxBatch\` limit flushes early so that batches stay a sensible size.

**Backpressure** is what happens when producers outpace consumers. An **unbounded** queue looks harmless, but if 1,000 jobs per second arrive and you finish 800, the queue grows by 200 every second. Latency climbs without limit until memory runs out. A **bounded** queue forces a decision at the moment of overload:

- **Reject** the new item (\`offer\` returns false, or the HTTP server returns 503 or 429). The producer learns immediately and can retry later or report the error. Use it when every item matters (payments, orders).
- **Drop the oldest** item. Use it when only recent data matters (telemetry, live positions).

\`\`\`js
function createBoundedQueue(capacity) {
  const items = [];
  return {
    offer(item) {
      if (items.length >= capacity) return false; // backpressure signal
      items.push(item);
      return true;
    },
    poll: () => items.shift(),
    size: () => items.length,
  };
}

const q = createBoundedQueue(2);
q.offer('a'); // true
q.offer('b'); // true
q.offer('c'); // false: the caller must slow down, retry or shed load
\`\`\`

Line by line: \`offer\` refuses once the queue holds \`capacity\` items and returns \`false\` instead of growing. That boolean **is** the backpressure: it pushes the overload back to whoever is producing. \`poll\` removes the oldest item (FIFO).

Bounded **concurrency** is the same idea for async work: run at most N tasks at once and queue the rest. It protects a database or API from being flooded by \`Promise.all\` over 10,000 items.

### Common mistakes

- Treating \`Promise.all(items.map(work))\` as harmless. It starts **all** of them at once.
- Unbounded retry queues: retrying failed work forever can grow memory faster than the original load.
- Forgetting to release a concurrency slot when a task **fails**, so the limiter slowly locks up.
`,
  [
    quiz({
      slug: 'quiz-unbounded-queue',
      prompt: 'Jobs arrive at 1,000/s, and workers finish 800/s, into an unbounded in-memory queue. What happens over time?',
      options: [
        'The queue grows by about 200 jobs per second: latency rises without limit until memory runs out',
        'The queue stabilizes once it holds 200 jobs',
        'Workers automatically speed up to 1,000/s',
        'Nothing, because an unbounded queue is self-limiting: producers slow down once it holds enough jobs',
      ],
      answer: 0,
      hints: ['Compare the arrival rate with the completion rate.'],
      explanation:
        'Whenever arrivals exceed completions, the backlog grows linearly with no ceiling. Each new job waits behind everything before it, so latency grows too, and eventually the process runs out of memory. A bounded queue turns that slow crash into an explicit, immediate rejection that callers can handle.',
    }),
    quiz({
      slug: 'quiz-reject-vs-drop',
      prompt: 'Which pairing of overflow policies makes most sense?',
      options: [
        'Payment requests → reject new items when full. Live GPS telemetry → drop the oldest.',
        'Payment requests → drop the oldest. Live GPS telemetry → reject new items when full.',
        'Both → drop the oldest',
        'Both → grow without bound',
      ],
      answer: 0,
      hints: ["Which kind of data can you lose silently, and which must the caller hear about?"],
      explanation:
        'Silently dropping a payment loses money. Rejecting tells the caller to retry or show an error. For telemetry only the latest positions matter, so discarding the oldest reading keeps the freshest data while bounding memory.',
    }),
    outputEx({
      slug: 'output-bounded-queue',
      code: code`
        const cap = 3;
        const q = [];
        const offer = (x) => (q.length < cap ? (q.push(x), true) : false);
        console.log([1, 2, 3, 4].map(offer).join(','));
        q.shift();
        console.log(offer(5), q.join(','));
      `,
      hints: ['The fourth offer finds the queue full.'],
      explanation:
        'The first three offers fit and the fourth is rejected, so it prints true,true,true,false. Polling one item (1) frees a slot, so offering 5 succeeds and the queue holds 2,3,5. Item 4 was never stored: the producer was told no.',
    }),
    outputEx({
      slug: 'output-coalesce-trace',
      code:
        SCHED_SRC +
        '\n' +
        code`
          const s = makeScheduler();
          const flushed = [];
          let batch = null;
          function add(item) {
            if (!batch) {
              batch = [];
              s.setTimeout(() => { flushed.push(s.now() + ':' + batch.join('')); batch = null; }, 100);
            }
            batch.push(item);
          }
          add('a'); s.advance(30);
          add('b'); s.advance(60);
          add('c'); s.advance(60);
          add('d'); s.advance(200);
          console.log(flushed.join(' '));
        `,
      difficulty: 2,
      hints: ['The window opens at the first add, not at the latest one.'],
      explanation:
        'The window opens at t = 0 with "a" and closes at 100. "b" (t = 30) and "c" (t = 90) join it, so the first flush is 100:abc. "d" arrives at t = 150, after the flush, and opens a new window that closes at 250. Unlike a debounce, later adds do not push the deadline back.',
    }),
    ...drills(
      [
        {
          slug: 'bounded-queue',
          title: 'Bounded queue that rejects',
          prompt: 'Export `createBoundedQueue(capacity)` returning `{ offer(item), poll(), size() }`. `offer` returns `false` and stores nothing when the queue is full, and otherwise appends and returns `true`. `poll` removes and returns the oldest item, or `undefined` when empty.',
          starter: starter('createBoundedQueue(capacity)'),
          sol: 'export function createBoundedQueue(capacity) {\n  const items = [];\n  return {\n    offer(item) {\n      if (items.length >= capacity) return false;\n      items.push(item);\n      return true;\n    },\n    poll: () => items.shift(),\n    size: () => items.length,\n  };\n}',
          tests: [
            { name: 'rejects when full', code: "assert.equal(typeof mod.createBoundedQueue, 'function', 'export createBoundedQueue'); const q = mod.createBoundedQueue(2); assert.deepStrictEqual([q.offer('a'), q.offer('b'), q.offer('c')], [true, true, false]); assert.equal(q.size(), 2);" },
            { name: 'FIFO and space frees up', code: "const q = mod.createBoundedQueue(2); q.offer(1); q.offer(2); assert.equal(q.poll(), 1); assert.equal(q.offer(3), true); assert.equal(q.poll(), 2); assert.equal(q.poll(), 3); assert.equal(q.poll(), undefined);" },
            { name: 'capacity 0 and 1, and polling an empty queue', code: "const q = mod.createBoundedQueue(0); assert.equal(q.offer('x'), false); assert.equal(q.size(), 0); assert.equal(q.poll(), undefined); const r = mod.createBoundedQueue(1); assert.equal(r.offer(0), true); assert.equal(r.offer(1), false); assert.equal(r.poll(), 0); assert.equal(r.poll(), undefined); assert.equal(r.size(), 0);" },
          ],
          hints: ["A full queue rejects the new item and keeps what it has; poll takes from the front.", 'Compare the length with capacity before pushing.'],
          why: 'The boolean returned by offer is the whole point: it pushes the overload signal back to the producer at the moment it happens, instead of hiding it as unbounded memory growth. HTTP servers express the same signal as 503 Service Unavailable or 429 Too Many Requests.',
          skills: ['complexity'],
        },
        {
          slug: 'dropping-queue',
          title: 'Bounded queue that drops the oldest',
          prompt: 'Export `createDroppingQueue(capacity)` returning `{ offer(item), poll(), size(), dropped() }`. `offer` always accepts. If the queue is already full, it first removes the **oldest** item and returns it (otherwise it returns `undefined`). `dropped()` returns how many items have been discarded so far.',
          starter: starter('createDroppingQueue(capacity)'),
          sol: 'export function createDroppingQueue(capacity) {\n  const items = [];\n  let droppedCount = 0;\n  return {\n    offer(item) {\n      let evicted;\n      if (items.length >= capacity) {\n        evicted = items.shift();\n        droppedCount++;\n      }\n      items.push(item);\n      return evicted;\n    },\n    poll: () => items.shift(),\n    size: () => items.length,\n    dropped: () => droppedCount,\n  };\n}',
          tests: [
            { name: 'drops the oldest', code: "assert.equal(typeof mod.createDroppingQueue, 'function', 'export createDroppingQueue'); const q = mod.createDroppingQueue(2); assert.equal(q.offer('p1'), undefined); assert.equal(q.offer('p2'), undefined); assert.equal(q.offer('p3'), 'p1'); assert.equal(q.size(), 2); assert.equal(q.poll(), 'p2'); assert.equal(q.dropped(), 1);" },
            { name: 'keeps the freshest window', code: 'const q = mod.createDroppingQueue(3); for (let i = 1; i <= 10; i++) q.offer(i); assert.deepStrictEqual([q.poll(), q.poll(), q.poll(), q.poll()], [8, 9, 10, undefined]); assert.equal(q.dropped(), 7);' },
            { name: 'capacity 1 returns each evicted item', code: "const q = mod.createDroppingQueue(1); assert.equal(q.offer('a'), undefined); assert.equal(q.offer('b'), 'a'); assert.equal(q.offer('c'), 'b'); assert.equal(q.dropped(), 2); assert.equal(q.size(), 1); assert.equal(q.poll(), 'c'); assert.equal(q.offer('d'), undefined, 'not full after a poll'); assert.equal(q.dropped(), 2);" },
          ],
          hints: ["The opposite policy to a bounded queue: a full queue drops its oldest item to make room for the new one.", 'Check fullness before pushing. If full, shift first.'],
          why: 'For telemetry, stale readings are worth less than fresh ones, so overflow sacrifices the oldest. Counting drops matters operationally: a dropped() that keeps climbing tells you the consumer is undersized, even though nothing ever errors.',
          skills: ['complexity'],
        },
        {
          slug: 'coalescer',
          title: 'Coalesce items into a window',
          prompt: 'Export `createCoalescer(flush, windowMs, scheduler)` returning `{ add(item) }`. The first `add` with no window open schedules a flush `windowMs` later. Every item added before then joins the batch. At the deadline, call `flush(items)` once with the array in add order. The next `add` opens a new window.',
          starter: starter('createCoalescer(flush, windowMs, scheduler)'),
          sol: 'export function createCoalescer(flush, windowMs, scheduler) {\n  let batch = null;\n  return {\n    add(item) {\n      if (batch === null) {\n        batch = [];\n        scheduler.setTimeout(() => {\n          const items = batch;\n          batch = null;\n          flush(items);\n        }, windowMs);\n      }\n      batch.push(item);\n    },\n  };\n}',
          tests: [
            { name: 'one flush per window', code: SCHED + "assert.equal(typeof mod.createCoalescer, 'function', 'export createCoalescer'); const s = makeScheduler(); const out = []; const c = mod.createCoalescer((items) => out.push(s.now() + ':' + items.join(',')), 100, s); c.add('a'); s.advance(40); c.add('b'); s.advance(59); c.add('c'); s.advance(1); c.add('d'); s.advance(100); assert.deepStrictEqual(out, ['100:a,b,c', '200:d']);" },
            { name: 'later adds do not extend the window', code: SCHED + 'const s = makeScheduler(); const out = []; const c = mod.createCoalescer((items) => out.push(s.now()), 50, s); for (let i = 0; i < 10; i++) { c.add(i); s.advance(10); } assert.deepStrictEqual(out, [50, 100]);' },
            { name: 'an add made during flush opens a new window', code: SCHED + "const s = makeScheduler(); const batches = []; let c; c = mod.createCoalescer((items) => { batches.push(s.now() + ':' + items.join(',')); if (items[0] === 'a') c.add('late'); }, 50, s); c.add('a'); c.add('b'); s.advance(50); assert.deepStrictEqual(batches, ['50:a,b']); s.advance(50); assert.deepStrictEqual(batches, ['50:a,b', '100:late']);" },
          ],
          hints: ['A null batch means no window is open.', 'Detach the batch before calling flush, so adds made during flush go into a new window.'],
          why: 'The window is anchored at the first item, not the latest one. That bounds the extra latency any item suffers to windowMs, unlike a debounce, which could delay forever. Ten adds become two requests. Detaching the batch before flushing keeps re-entrant adds from mutating the array being sent.',
          skills: ['async-control-flow'],
        },
        {
          slug: 'batcher-max-size',
          title: 'Coalesce with a maximum batch size',
          prompt: code`
            Export \`createBatcher(flush, { windowMs, maxBatch }, scheduler)\` returning \`{ add(item) }\`. It is the coalescer from before, plus:
            when a batch reaches \`maxBatch\` items, flush it **immediately** and cancel its timer. The next add starts a fresh window.
          `,
          starter: starter('createBatcher(flush, { windowMs, maxBatch }, scheduler)'),
          sol: 'export function createBatcher(flush, { windowMs, maxBatch }, scheduler) {\n  let batch = null;\n  let timer = null;\n  const send = () => {\n    const items = batch;\n    batch = null;\n    if (timer !== null) scheduler.clearTimeout(timer);\n    timer = null;\n    flush(items);\n  };\n  return {\n    add(item) {\n      if (batch === null) {\n        batch = [];\n        timer = scheduler.setTimeout(send, windowMs);\n      }\n      batch.push(item);\n      if (batch.length >= maxBatch) send();\n    },\n  };\n}',
          tests: [
            { name: 'flushes at maxBatch', code: SCHED + "assert.equal(typeof mod.createBatcher, 'function', 'export createBatcher'); const s = makeScheduler(); const out = []; const b = mod.createBatcher((items) => out.push(s.now() + ':' + items.join('')), { windowMs: 100, maxBatch: 3 }, s); b.add('a'); b.add('b'); b.add('c'); b.add('d'); assert.deepStrictEqual(out, ['0:abc']); s.advance(100); assert.deepStrictEqual(out, ['0:abc', '100:d']); assert.equal(s.pending(), 0);" },
            { name: 'full batch cancels its timer', code: SCHED + 'const s = makeScheduler(); const out = []; const b = mod.createBatcher((items) => out.push(items.length), { windowMs: 100, maxBatch: 2 }, s); b.add(1); s.advance(50); b.add(2); b.add(3); s.advance(60); assert.deepStrictEqual(out, [2], "the old timer must not flush the new batch early"); s.advance(40); assert.deepStrictEqual(out, [2, 1]);' },
            { name: 'maxBatch 1 flushes each item and leaves no timer', code: SCHED + "const s = makeScheduler(); const out = []; const b = mod.createBatcher((items) => out.push(items), { windowMs: 100, maxBatch: 1 }, s); b.add('x'); b.add('y'); assert.deepStrictEqual(out, [['x'], ['y']]); assert.equal(s.pending(), 0, 'size-triggered flushes cancel their timers'); s.advance(500); assert.equal(out.length, 2);" },
          ],
          hints: ['Keep the timer id so a size-triggered flush can clear it.', 'Use one `send` helper for both triggers.'],
          why: 'Size and time bounds together give predictable batches. Under heavy load you flush full batches immediately, and under light load no item waits longer than the window. Cancelling the timer on a size flush is essential. Otherwise the stale timer fires partway through the next window and splits it unpredictably.',
          skills: ['async-control-flow'],
        },
        {
          slug: 'map-limit',
          title: 'Map with bounded concurrency',
          prompt: 'Export `async function mapLimit(items, limit, worker)`. Run `worker(item, index)` for every item with **at most `limit` in flight** at once, starting the next item as soon as one finishes. Resolve to the results in input order. If a worker rejects, reject with that error.',
          starter: 'export async function mapLimit(items, limit, worker) {\n  // your code here\n}\n',
          sol: 'export async function mapLimit(items, limit, worker) {\n  const results = new Array(items.length);\n  let next = 0;\n  async function lane() {\n    while (next < items.length) {\n      const i = next++;\n      results[i] = await worker(items[i], i);\n    }\n  }\n  const lanes = Array.from({ length: Math.min(limit, items.length) }, lane);\n  await Promise.all(lanes);\n  return results;\n}',
          tests: [
            { name: 'ordered results', code: "assert.equal(typeof mod.mapLimit, 'function', 'export mapLimit'); const out = await mod.mapLimit([3, 1, 2], 2, async (x) => x * 10); assert.deepStrictEqual(out, [30, 10, 20]);" },
            { name: 'never exceeds the limit, and refills slots', code: ASYNC + 'let active = 0; let peak = 0; const started = []; const ds = []; const p = mod.mapLimit([0, 1, 2, 3, 4], 2, (x) => { active++; peak = Math.max(peak, active); started.push(x); const d = deferred(); ds[x] = d; return d.promise.then((v) => { active--; return v; }); }); await flush(); assert.deepStrictEqual(started, [0, 1]); ds[1].resolve("b"); await flush(); assert.deepStrictEqual(started, [0, 1, 2], "a freed slot starts the next item"); ds[0].resolve("a"); ds[2].resolve("c"); await flush(); ds[3].resolve("d"); ds[4].resolve("e"); assert.deepStrictEqual(await p, ["a", "b", "c", "d", "e"]); assert.equal(peak, 2);' },
            { name: 'empty input', code: 'assert.deepStrictEqual(await mod.mapLimit([], 3, async () => 1), []);' },
            { name: 'rejection propagates', code: 'await assert.rejects(mod.mapLimit([1, 2], 1, async (x) => { if (x === 2) throw new Error("bad item"); return x; }), /bad item/);' },
          ],
          hints: ['Start `limit` "lanes". Each lane loops, taking the next unclaimed index.', 'Store each result at its index so order is preserved.'],
          why: 'The lane pattern keeps exactly `limit` tasks busy without any bookkeeping beyond a shared index. JavaScript runs one callback at a time, so `next++` is never claimed twice. It sits between sequential loops (too slow) and `Promise.all` over everything (floods the backend). Writing results by index keeps output order independent of completion order.',
          skills: ['async-control-flow'],
        },
        {
          slug: 'limiter',
          title: 'A reusable concurrency limiter',
          prompt: 'Export `createLimiter(max)` returning `{ run(task) }`. `task` is a function returning a promise. At most `max` tasks run at once, and extra tasks wait in FIFO order. `run` resolves or rejects with the task\'s outcome. A failed task must still free its slot.',
          starter: starter('createLimiter(max)'),
          sol: 'export function createLimiter(max) {\n  let active = 0;\n  const waiting = [];\n  const pump = () => {\n    while (active < max && waiting.length) {\n      const { task, resolve, reject } = waiting.shift();\n      active++;\n      Promise.resolve()\n        .then(task)\n        .then(resolve, reject)\n        .finally(() => {\n          active--;\n          pump();\n        });\n    }\n  };\n  return {\n    run(task) {\n      return new Promise((resolve, reject) => {\n        waiting.push({ task, resolve, reject });\n        pump();\n      });\n    },\n  };\n}',
          tests: [
            { name: 'FIFO with a cap', code: ASYNC + "assert.equal(typeof mod.createLimiter, 'function', 'export createLimiter'); const lim = mod.createLimiter(1); const order = []; const ds = [deferred(), deferred(), deferred()]; const ps = ds.map((d, i) => lim.run(() => { order.push(i); return d.promise; })); await flush(); assert.deepStrictEqual(order, [0]); ds[0].resolve('a'); await flush(); assert.deepStrictEqual(order, [0, 1]); ds[1].resolve('b'); ds[2].resolve('c'); assert.deepStrictEqual(await Promise.all(ps), ['a', 'b', 'c']);" },
            { name: 'failures free their slot', code: "const lim = mod.createLimiter(1); await assert.rejects(lim.run(async () => { throw new Error('task failed'); }), /task failed/); assert.equal(await lim.run(async () => 'next'), 'next');" },
            { name: 'runs up to max together', code: ASYNC + 'const lim = mod.createLimiter(2); let started = 0; const ds = [deferred(), deferred(), deferred()]; ds.forEach((d) => lim.run(() => { started++; return d.promise; })); await flush(); assert.equal(started, 2); ds[0].resolve(); await flush(); assert.equal(started, 3);' },
          ],
          hints: ['Queue `{ task, resolve, reject }`, then "pump": start tasks while active < max.', 'Decrement and pump again in a `finally`, so failures release the slot too.'],
          why: 'A shared limiter caps total pressure on one resource (a database pool, a third-party API) across every caller in the process, which mapLimit cannot do because it only limits one call. The finally-based release is the important detail: a limiter that leaks a slot on every error slowly deadlocks itself.',
          skills: ['async-control-flow', 'closures'],
        },
        {
          slug: 'coalesce-updates',
          title: 'Coalesce queued patches',
          prompt: 'Export `coalesceUpdates(updates)`. Each update is `{ id, ...fields }`. Return one merged object per id, in first-seen id order, where later fields overwrite earlier ones (`{ ...a, ...b }`). Do not mutate the inputs. A queue of 1,000 patches for 10 records becomes 10 writes.',
          starter: starter('coalesceUpdates(updates)'),
          sol: 'export function coalesceUpdates(updates) {\n  const merged = new Map();\n  for (const u of updates) merged.set(u.id, { ...(merged.get(u.id) ?? {}), ...u });\n  return [...merged.values()];\n}',
          tests: [
            { name: 'merges per id', code: "assert.equal(typeof mod.coalesceUpdates, 'function', 'export coalesceUpdates'); const out = mod.coalesceUpdates([{ id: 1, name: 'A' }, { id: 2, qty: 1 }, { id: 1, price: 5 }, { id: 2, qty: 3 }, { id: 1, name: 'A2' }]); assert.deepStrictEqual(out, [{ id: 1, name: 'A2', price: 5 }, { id: 2, qty: 3 }]);" },
            { name: 'does not mutate inputs', code: 'const a = { id: 1, x: 1 }; const b = { id: 1, y: 2 }; mod.coalesceUpdates([a, b]); assert.deepStrictEqual(a, { id: 1, x: 1 });' },
            { name: 'first-seen id order survives a later update', code: "const out = mod.coalesceUpdates([{ id: 2, a: 1 }, { id: 1, b: 1 }, { id: 2, a: 3, c: 4 }]); assert.deepStrictEqual(out, [{ id: 2, a: 3, c: 4 }, { id: 1, b: 1 }]); assert.deepStrictEqual(mod.coalesceUpdates([]), []);" },
          ],
          hints: ["Merge updates per id, keeping the order in which each id first appeared.", 'A Map from id to the merged patch so far. Spread the old patch, then the new one.'],
          why: 'Coalescing by key turns a write-heavy queue into the minimum number of writes. Because Map keeps first-seen order and spreads create fresh objects, the result is deterministic and the queued patches stay untouched, which matters if a write fails and you need to retry the originals.',
          skills: ['data-transformation', 'immutability'],
        },
        {
          slug: 'buffer-high-water',
          title: 'High-water-mark buffer with drain',
          prompt: code`
            Export \`createBuffer(highWaterMark)\` returning \`{ write(chunk), read(), onDrain(cb) }\`, modelled on Node stream backpressure.
            \`write\` always buffers the chunk and returns \`true\` while the buffered count is below \`highWaterMark\`, or \`false\` once it reaches it (a signal to stop writing).
            \`read\` removes and returns the oldest chunk, or \`undefined\`. \`onDrain(cb)\` registers a one-time callback. When a \`read\` empties the buffer **after** a write returned \`false\`, call all registered drain callbacks once and clear them. No drain fires if no write ever returned \`false\`.
          `,
          starter: starter('createBuffer(highWaterMark)'),
          sol: 'export function createBuffer(highWaterMark) {\n  const chunks = [];\n  let needDrain = false;\n  let waiters = [];\n  return {\n    write(chunk) {\n      chunks.push(chunk);\n      const ok = chunks.length < highWaterMark;\n      if (!ok) needDrain = true;\n      return ok;\n    },\n    read() {\n      const chunk = chunks.shift();\n      if (chunks.length === 0 && needDrain) {\n        needDrain = false;\n        const cbs = waiters;\n        waiters = [];\n        for (const cb of cbs) cb();\n      }\n      return chunk;\n    },\n    onDrain(cb) {\n      waiters.push(cb);\n    },\n  };\n}',
          tests: [
            { name: 'signals and drains', code: "assert.equal(typeof mod.createBuffer, 'function', 'export createBuffer'); const b = mod.createBuffer(2); let drains = 0; assert.equal(b.write('a'), true); assert.equal(b.write('b'), false); b.onDrain(() => drains++); assert.equal(b.read(), 'a'); assert.equal(drains, 0); assert.equal(b.read(), 'b'); assert.equal(drains, 1); assert.equal(b.read(), undefined); assert.equal(drains, 1);" },
            { name: 'no drain without pressure', code: 'const b = mod.createBuffer(5); let drains = 0; b.onDrain(() => drains++); b.write(1); b.read(); assert.equal(drains, 0);' },
            { name: 'callbacks are one-time', code: 'const b = mod.createBuffer(1); let n = 0; b.onDrain(() => n++); b.write(1); b.read(); b.write(2); b.read(); assert.equal(n, 1);' },
          ],
          hints: ['Remember whether any write returned false since the last drain.', 'In read, after shifting, check for "empty and needs drain".'],
          why: 'This is the contract behind `stream.write()` returning false and the "drain" event. The producer is not refused (data is never lost) but asked to pause until the consumer catches up. It is the cooperative alternative to the reject-when-full work queue in the challenge, and it fits producers you control, such as file copying or socket writes.',
          skills: ['async-control-flow'],
          reviewOf: `${C}/coalescing-backpressure/work-queue`,
        },
      ],
      ['async-control-flow']
    ),
    codeEx({
      slug: 'work-queue',
      title: 'Challenge: a bounded work queue with backpressure',
      prompt: code`
        Export \`createWorkQueue({ concurrency, capacity, worker })\` returning \`{ submit(job), stats() }\`.

        - \`submit(job)\` returns a promise for \`worker(job)\`'s result. If fewer than \`concurrency\` jobs are running, call \`worker(job)\` **synchronously** inside submit.
        - Otherwise, if fewer than \`capacity\` jobs are waiting, queue it (FIFO).
        - Otherwise reject **immediately** with \`Error('queue full')\`, without calling the worker.
        - When a running job settles, either way, start the next waiting job **before** settling the finished job's promise, so a caller who awaits a result and then submits sees the freed slot. A worker failure (rejection or synchronous throw) rejects only that job's promise.
        - \`stats()\` returns \`{ running, queued }\`.
      `,
      difficulty: 3,
      starter: starter('createWorkQueue({ concurrency, capacity, worker })'),
      solution: code`
        export function createWorkQueue({ concurrency, capacity, worker }) {
          let running = 0;
          const waiting = [];

          function start(item) {
            running++;
            let p;
            try {
              p = Promise.resolve(worker(item.job));
            } catch (err) {
              p = Promise.reject(err);
            }
            p.then(
              (value) => { finish(); item.resolve(value); },
              (err) => { finish(); item.reject(err); }
            );
          }

          function finish() {
            running--;
            const next = waiting.shift();
            if (next) start(next);
          }

          return {
            submit(job) {
              return new Promise((resolve, reject) => {
                const item = { job, resolve, reject };
                if (running < concurrency) start(item);
                else if (waiting.length < capacity) waiting.push(item);
                else reject(new Error('queue full'));
              });
            },
            stats: () => ({ running, queued: waiting.length }),
          };
        }
      `,
      tests: [
        { name: 'runs, queues, then rejects', code: ASYNC + "assert.equal(typeof mod.createWorkQueue, 'function', 'export createWorkQueue'); const ds = {}; const started = []; const q = mod.createWorkQueue({ concurrency: 2, capacity: 1, worker: (job) => { started.push(job); ds[job] = deferred(); return ds[job].promise; } }); const pa = q.submit('a'); const pb = q.submit('b'); assert.deepStrictEqual(started, ['a', 'b'], 'worker is called synchronously while slots are free'); const pc = q.submit('c'); assert.deepStrictEqual(q.stats(), { running: 2, queued: 1 }); await assert.rejects(q.submit('d'), /queue full/); assert.deepStrictEqual(started, ['a', 'b']); ds.a.resolve('A'); assert.equal(await pa, 'A'); assert.deepStrictEqual(started, ['a', 'b', 'c']); assert.deepStrictEqual(q.stats(), { running: 2, queued: 0 }); ds.b.resolve('B'); ds.c.resolve('C'); assert.deepStrictEqual(await Promise.all([pb, pc]), ['B', 'C']); await flush(); assert.deepStrictEqual(q.stats(), { running: 0, queued: 0 });" },
        { name: 'a freed slot is visible right after await', code: ASYNC + "const q = mod.createWorkQueue({ concurrency: 1, capacity: 0, worker: async (j) => j }); assert.equal(await q.submit(1), 1); assert.equal(await q.submit(2), 2, 'the slot must be free by the time the caller resumes');" },
        { name: 'failures reject one job and free the slot', code: "const q = mod.createWorkQueue({ concurrency: 1, capacity: 2, worker: async (j) => { if (j === 'bad') throw new Error('worker failed'); return j + '!'; } }); const results = await Promise.allSettled([q.submit('bad'), q.submit('x'), q.submit('y')]); assert.equal(results[0].status, 'rejected'); assert.deepStrictEqual(results.slice(1).map((r) => r.value), ['x!', 'y!']);" },
        { name: 'synchronous worker throw is contained', code: "const q = mod.createWorkQueue({ concurrency: 1, capacity: 1, worker: (j) => { if (j === 0) throw new Error('sync boom'); return Promise.resolve(j); } }); await assert.rejects(q.submit(0), /sync boom/); assert.equal(await q.submit(5), 5); assert.deepStrictEqual(q.stats(), { running: 0, queued: 0 });" },
        { name: 'FIFO order for waiting jobs', code: ASYNC + "const started = []; const gate = deferred(); const q = mod.createWorkQueue({ concurrency: 1, capacity: 5, worker: (j) => { started.push(j); return j === 0 ? gate.promise : Promise.resolve(j); } }); const ps = [0, 1, 2, 3].map((j) => q.submit(j)); gate.resolve(0); await Promise.all(ps); assert.deepStrictEqual(started, [0, 1, 2, 3]);" },
      ],
      hints: [
        'Track a running count plus an array of waiting `{ job, resolve, reject }` items.',
        'Wrap the worker call in try/catch and Promise.resolve, so sync throws and rejections take the same path.',
        'In the settle handlers, decrement and start the next job first, then resolve or reject the finished job.',
      ],
      explanation:
        'This combines both halves of the lesson: bounded concurrency protects the downstream resource, and a bounded waiting line protects your own memory and latency. Overflow becomes an immediate, explicit error the caller can turn into a 503 or a retry. Starting the next job before settling the finished one means capacity is released at the exact moment work completes, so a caller who awaits and resubmits never sees a phantom "queue full". Normalizing synchronous throws into rejections keeps one buggy job from taking down the queue. Job runners like p-queue and BullMQ, and HTTP server accept queues, are this design at scale.',
      skills: ['async-control-flow', 'error-handling'],
    }),
  ]
);

export default module_('rate-control', 'Rate Control', [debounceThrottle, coalescingBackpressure]);
