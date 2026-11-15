import { lesson, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { cleanupExtras } from './w16-key-ideas.mjs';

export default lesson(
  'cleanup-and-lifecycle',
  'Cleanup Functions & Effect Order',
  `
## Every setup needs a teardown

An effect that subscribes, starts a timer, or opens a connection must return a **cleanup function**. React calls it:

- **before the effect re-runs** (deps changed), and
- **on unmount**.

\`\`\`js
useEffect(() => {
  const unsubscribe = bus.subscribe(roomId, onMessage);  // setup
  return () => unsubscribe();                            // cleanup
}, [roomId]);
\`\`\`

The lifecycle for a \`roomId\` change from \`'a'\` to \`'b'\`:

\`\`\`text
mount:        setup('a')
deps change:  cleanup('a')  →  setup('b')     ← old torn down BEFORE new is built
unmount:      cleanup('b')
\`\`\`

Walk that trace: the cleanup that runs is always the one **returned by the previous setup** — it closed over the old \`roomId\`, so it unsubscribes the OLD room. Forget the cleanup and every room change ADDS a subscription: messages double, then triple. That is the leak StrictMode's double-mount is hunting.

We simulate all of this with a **fake event bus** that records calls, and with plain closures — no React needed to reason about ordering.

### Common mistakes

- Returning nothing from an effect that subscribes — the #1 leak.
- Returning the WRONG thing: \`return bus.subscribe(...)\` only works if subscribe returns the unsubscriber; \`return unsubscribe()\` (calling it!) tears down immediately.
- Assuming cleanup runs only at unmount — it runs before EVERY re-run.
`,
  [
    quiz({
      slug: 'quiz-when-cleanup-runs',
      prompt: 'When does an effect’s cleanup function run?',
      options: [
        'Only when the component unmounts, never between renders',
        'Before each re-run of that effect, and at unmount',
        'After every render',
        'Only in StrictMode',
      ],
      answer: 1,
      explanation:
        'Cleanup is the first half of every re-synchronization: tear down the old world, then set up the new one. Unmount is just the final teardown with no setup after it. "Cleanup = unmount only" is the misconception that causes doubled subscriptions when deps change.',
    }),
    quiz({
      slug: 'quiz-cleanup-closure',
      prompt:
        'An effect with `[roomId]` deps runs for room "a", then `roomId` becomes "b". The cleanup that runs before the new setup — which `roomId` does it see?',
      options: [
        '"b" — cleanup always sees current props',
        '"a": the cleanup closed over the previous render\'s value',
        'undefined — a cleanup function has no access to the effect\'s dependencies',
        'Both, as arguments',
      ],
      answer: 1,
      explanation:
        'The cleanup function is the return value of the PREVIOUS setup call, so its closure holds the previous render’s values. That is exactly what you want: it must unsubscribe the OLD room. This pairing — each setup owns its matching teardown — is why closures, not lifecycle methods, are the right tool.',
    }),
    quiz({
      slug: 'quiz-return-call-bug',
      prompt:
        'Spot the bug:\n```js\nuseEffect(() => {\n  const unsub = bus.subscribe(room, cb);\n  return unsub();\n}, [room]);\n```',
      options: [
        'Nothing — this is correct',
        '`unsub()` is called at once, so the subscription ends immediately',
        '`subscribe` cannot be called inside useEffect, only inside event handlers',
        'The deps array should be empty',
      ],
      answer: 1,
      explanation:
        '`return unsub()` invokes the unsubscriber during setup and returns its result (undefined) as the "cleanup". The component is subscribed for roughly zero milliseconds. Correct: `return unsub;` — hand React the FUNCTION, do not call it.',
    }),
    outputEx({
      slug: 'output-lifecycle-trace',
      title: 'Predict the output: the full lifecycle trace',
      code: code`
        function makeEffect(room) {
          console.log('setup ' + room);
          return () => console.log('cleanup ' + room);
        }
        // simulate: mount with 'a', deps change to 'b', unmount
        let cleanup = makeEffect('a');
        cleanup();
        cleanup = makeEffect('b');
        cleanup();
      `,
      difficulty: 2,
      hints: ['Old cleanup runs BEFORE new setup. The printed room name comes from each closure.'],
      explanation:
        "setup a → cleanup a → setup b → cleanup b. Each cleanup logs the room captured when ITS setup ran — the closure pairing. This four-line trace is the entire mental model for effects with changing deps.",
    }),
    outputEx({
      slug: 'output-two-effects-order',
      title: 'Predict the output: multiple effects',
      code: code`
        // two effects in one component; React runs setups top-to-bottom,
        // and at unmount runs cleanups top-to-bottom as well
        const cleanups = [];
        function mount() {
          console.log('setup A');
          cleanups.push(() => console.log('cleanup A'));
          console.log('setup B');
          cleanups.push(() => console.log('cleanup B'));
        }
        mount();
        console.log('-- unmount --');
        for (const c of cleanups) c();
      `,
      difficulty: 1,
      hints: ['Read it straight down: both setups, the marker, both cleanups.'],
      explanation:
        'Effects in one component run in declaration order (A then B), and their cleanups run in the same order at unmount. Takeaway: never write effect B assuming effect A has already been cleaned up — ordering between effects is declaration order, not dependency order.',
    }),
    codeEx({
      slug: 'make-bus',
      title: 'Build the fake event bus',
      prompt: code`
        Export \`createBus()\` returning an object \`{ subscribe, emit, listenerCount }\`:
        - \`subscribe(fn)\` registers a listener and RETURNS an unsubscribe function that removes exactly that listener. Unsubscribing twice is harmless.
        - \`emit(value)\` calls every current listener with \`value\`.
        - \`listenerCount()\` returns how many listeners are registered.
      `,
      difficulty: 2,
      starter: code`
        export function createBus() {
          const listeners = [];
          // your code here: return { subscribe, emit, listenerCount }
        }
      `,
      solution: code`
        export function createBus() {
          const listeners = [];
          return {
            subscribe(fn) {
              listeners.push(fn);
              let active = true;
              return () => {
                if (!active) return;
                active = false;
                const i = listeners.indexOf(fn);
                if (i !== -1) listeners.splice(i, 1);
              };
            },
            emit(value) {
              for (const l of [...listeners]) l(value);
            },
            listenerCount() {
              return listeners.length;
            },
          };
        }
      `,
      tests: [
        {
          name: 'subscribe + emit delivers',
          code: `
            assert.equal(typeof mod.createBus, 'function', 'export createBus');
            const bus = mod.createBus();
            const got = [];
            bus.subscribe((v) => got.push(v));
            bus.emit(1); bus.emit(2);
            assert.deepStrictEqual(got, [1, 2]);
          `,
        },
        {
          name: 'unsubscribe removes only that listener',
          code: `
            const bus = mod.createBus();
            const a = []; const b = [];
            const unsubA = bus.subscribe((v) => a.push(v));
            bus.subscribe((v) => b.push(v));
            assert.equal(bus.listenerCount(), 2);
            unsubA();
            bus.emit('x');
            assert.deepStrictEqual(a, []);
            assert.deepStrictEqual(b, ['x']);
            assert.equal(bus.listenerCount(), 1);
          `,
        },
        {
          name: 'double unsubscribe is harmless',
          code: `
            const bus = mod.createBus();
            const unsub = bus.subscribe(() => {});
            unsub(); unsub();
            assert.equal(bus.listenerCount(), 0);
          `,
        },
        {
          name: 'two identical callbacks: unsubscribing one leaves one',
          code: `
            const bus = mod.createBus();
            let n = 0;
            const fn = () => n++;
            bus.subscribe(fn);
            const unsub2 = bus.subscribe(fn);
            unsub2();
            bus.emit(0);
            assert.equal(bus.listenerCount(), 1);
            assert.equal(n, 1);
          `,
        },
      ],
      hints: [
        'subscribe closes over fn; the unsubscriber removes it from the array.',
        'Careful: `filter(l => l !== fn)` removes ALL copies when the same fn subscribed twice. Remove exactly one: indexOf + splice.',
        'Make the unsubscriber idempotent with a local `active` flag so calling it twice removes nothing extra.',
      ],
      explanation:
        'This is the subscribe/unsubscribe contract every real API (WebSocket wrappers, stores, intervals) follows, and the exact thing an effect pairs with. Two subtleties the tests pin down: each subscription owns exactly ONE registration (so duplicates need indexOf+splice, not a blanket filter), and unsubscribing must be idempotent (a done flag), because React may call your cleanup in situations you did not anticipate.',
    }),
    codeEx({
      slug: 'effect-subscribe-pair',
      title: 'Write the effect: subscribe with cleanup',
      prompt: code`
        You are given a bus with \`subscribe(fn) => unsubscribe\`. Export \`connectEffect(bus, onMessage)\` that behaves like a useEffect SETUP function:
        - it subscribes \`onMessage\` to the bus,
        - and returns the cleanup function that unsubscribes.
        Tests will call it, emit, run the cleanup, emit again, and inspect listener counts.
      `,
      difficulty: 2,
      starter: 'export function connectEffect(bus, onMessage) {\n  // subscribe, return the cleanup\n}\n',
      solution: code`
        export function connectEffect(bus, onMessage) {
          const unsubscribe = bus.subscribe(onMessage);
          return unsubscribe;
        }
      `,
      tests: [
        {
          name: 'subscribes and returns a working cleanup',
          code: `
            assert.equal(typeof mod.connectEffect, 'function', 'export connectEffect');
            let listeners = [];
            const bus = {
              subscribe(fn) { listeners.push(fn); return () => { listeners = listeners.filter((l) => l !== fn); }; },
              emit(v) { for (const l of listeners) l(v); },
            };
            const got = [];
            const cleanup = mod.connectEffect(bus, (v) => got.push(v));
            assert.equal(typeof cleanup, 'function', 'the effect must RETURN the cleanup function');
            bus.emit('hello');
            assert.deepStrictEqual(got, ['hello']);
            cleanup();
            bus.emit('after');
            assert.deepStrictEqual(got, ['hello'], 'after cleanup, no more messages may arrive');
            assert.equal(listeners.length, 0);
          `,
        },
        {
          name: 'does not call the unsubscriber during setup',
          code: `
            let unsubCalls = 0;
            const bus = { subscribe() { return () => { unsubCalls++; }; } };
            const cleanup = mod.connectEffect(bus, () => {});
            assert.equal(unsubCalls, 0, 'setup must not unsubscribe immediately (return unsub, not unsub())');
            cleanup();
            assert.equal(unsubCalls, 1);
          `,
        },
        { name: 'two setups give two independent cleanups', code: `const live = new Set(); const bus = { subscribe(fn) { live.add(fn); return () => live.delete(fn); } }; const a = () => {}; const b = () => {}; const ca = mod.connectEffect(bus, a); const cb = mod.connectEffect(bus, b); assert.equal(live.size, 2); ca(); assert.deepStrictEqual([...live], [b]); cb(); assert.equal(live.size, 0);` },
      ],
      hints: ['Two lines: const unsub = bus.subscribe(onMessage); return unsub;', 'Return the FUNCTION — do not invoke it.'],
      explanation:
        'The setup/cleanup pair in its purest form. The second test pins the classic bug from the quiz: returning `unsub()` instead of `unsub`. In a component this exact function body sits inside `useEffect(() => connectEffect(bus, onMessage), [bus])`.',
    }),
    codeEx({
      slug: 'interval-effect',
      title: 'Timer effect with cleanup',
      prompt: code`
        Export \`startTicker(clock, onTick)\` where \`clock\` is \`{ setInterval(fn, ms) => id, clearInterval(id) }\` (a fake we inject for tests).
        - Start an interval at 1000ms calling \`onTick\`.
        - Return a cleanup that clears exactly that interval id.
      `,
      difficulty: 2,
      starter: 'export function startTicker(clock, onTick) {\n  // your code here\n}\n',
      solution: code`
        export function startTicker(clock, onTick) {
          const id = clock.setInterval(onTick, 1000);
          return () => clock.clearInterval(id);
        }
      `,
      tests: [
        {
          name: 'starts a 1000ms interval and clears it on cleanup',
          code: `
            assert.equal(typeof mod.startTicker, 'function', 'export startTicker');
            const calls = [];
            let nextId = 7;
            const cleared = [];
            const clock = {
              setInterval(fn, ms) { calls.push({ fn, ms }); return nextId++; },
              clearInterval(id) { cleared.push(id); },
            };
            const tick = () => {};
            const cleanup = mod.startTicker(clock, tick);
            assert.equal(calls.length, 1, 'exactly one interval must start');
            assert.equal(calls[0].ms, 1000);
            assert.strictEqual(calls[0].fn, tick);
            assert.deepStrictEqual(cleared, [], 'must not clear during setup');
            cleanup();
            assert.deepStrictEqual(cleared, [7], 'cleanup must clear the id setInterval returned');
          `,
        },
        { name: 'the cleanup clears the id this call got, not another', code: `let next = 40; const cleared = []; const clock = { setInterval: () => ++next, clearInterval: (id) => cleared.push(id) }; const stopA = mod.startTicker(clock, () => {}); const stopB = mod.startTicker(clock, () => {}); stopB(); stopA(); assert.deepStrictEqual(cleared, [42, 41]);` },
        { name: 'setup does not clear anything and passes onTick through', code: `const calls = []; const onTick = () => 'tick'; const clock = { setInterval: (fn, ms) => { calls.push(['set', fn, ms]); return 7; }, clearInterval: (id) => calls.push(['clear', id]) }; const stop = mod.startTicker(clock, onTick); assert.equal(typeof stop, 'function'); assert.equal(calls.length, 1); assert.equal(calls[0][0], 'set'); assert.equal(calls[0][2], 1000); assert.equal(calls[0][1](), 'tick');` },
      ],
      hints: ['Capture the id setInterval returns; the cleanup closes over it.', "const id = clock.setInterval(onTick, 1000); return () => clock.clearInterval(id);"],
      explanation:
        'Timers follow the identical pattern as subscriptions: the setup captures a handle (the interval id), the cleanup releases that handle. Injecting a fake clock — instead of the global — is what makes this testable, the same trick test frameworks use for fake timers.',
    }),
    codeEx({
      slug: 'leak-detector',
      title: 'Fix the leak: resubscribe on room change',
      prompt: code`
        \`watchRooms(bus, rooms)\` simulates an effect with a changing \`roomId\` dep. For each room in the array (in order) it must: run cleanup of the previous subscription FIRST (if any), then subscribe to the new room via \`bus.subscribe(room)\`; after the last room it runs the final cleanup (unmount).
        The buggy version below never cleans up, leaking subscriptions. Fix it so at most ONE subscription is live at any time and everything is unsubscribed at the end.
        \`bus.subscribe(room)\` returns an unsubscribe function.
      `,
      difficulty: 2,
      starter: code`
        export function watchRooms(bus, rooms) {
          for (const room of rooms) {
            bus.subscribe(room);   // leak: previous subscription never cleaned up
          }
          // unmount: nothing cleaned up either
        }
      `,
      solution: code`
        export function watchRooms(bus, rooms) {
          let cleanup = null;
          for (const room of rooms) {
            if (cleanup) cleanup();
            cleanup = bus.subscribe(room);
          }
          if (cleanup) cleanup();
        }
      `,
      tests: [
        {
          name: 'at most one live subscription, correct order',
          code: `
            assert.equal(typeof mod.watchRooms, 'function', 'export watchRooms');
            const log = [];
            let live = 0; let maxLive = 0;
            const bus = {
              subscribe(room) {
                live++; maxLive = Math.max(maxLive, live);
                log.push('sub:' + room);
                return () => { live--; log.push('unsub:' + room); };
              },
            };
            mod.watchRooms(bus, ['a', 'b', 'c']);
            assert.equal(maxLive, 1, 'never more than one live subscription');
            assert.equal(live, 0, 'everything unsubscribed at the end');
            assert.deepStrictEqual(log, ['sub:a', 'unsub:a', 'sub:b', 'unsub:b', 'sub:c', 'unsub:c']);
          `,
        },
        {
          name: 'empty room list does nothing',
          code: `
            const bus = { subscribe() { throw new Error('must not subscribe'); } };
            mod.watchRooms(bus, []);
          `,
        },
        { name: 'a single room is subscribed once and cleaned up at the end', code: `const log = []; const bus = { subscribe(room) { log.push('sub ' + room); return () => log.push('unsub ' + room); } }; mod.watchRooms(bus, ['solo']); assert.deepStrictEqual(log, ['sub solo', 'unsub solo']);` },
      ],
      hints: [
        'Keep the previous cleanup in a variable; call it before each new subscribe.',
        'After the loop, one final cleanup call = the unmount.',
      ],
      explanation:
        'The trace `sub:a, unsub:a, sub:b, …` is literally what React does for an effect with `[roomId]` deps across renders. The buggy version is what shipping an effect without a cleanup does: `maxLive` climbs with every change and messages multiply. One nullable `cleanup` variable is all the bookkeeping required.',
    }),
    outputEx({
      slug: 'output-three-rooms',
      title: 'Predict the output: three dep changes',
      code: code`
        function effect(room) {
          console.log('+' + room);
          return () => console.log('-' + room);
        }
        let cleanup = null;
        for (const room of ['lobby', 'games', 'help']) {
          if (cleanup) cleanup();
          cleanup = effect(room);
        }
        cleanup();
      `,
      difficulty: 2,
      hints: ['Teardown of the previous room happens right before setup of the next.'],
      explanation:
        '+lobby, -lobby, +games, -games, +help, -help. Interleaved, never nested: at any instant at most one room is live. If you expected all three setups first, re-read the loop — the previous cleanup fires BEFORE each new setup, exactly like React on a dep change.',
    }),
    codeEx({
      slug: 'subscribe-many',
      title: 'Compose cleanups',
      prompt: code`
        Export \`subscribeAll(bus, handlers)\` where \`handlers\` is an array of functions. Subscribe each via \`bus.subscribe(fn)\` (which returns an unsubscriber), and return ONE cleanup function that unsubscribes them ALL (in any order). An empty handlers array returns a cleanup that does nothing.
      `,
      difficulty: 2,
      starter: 'export function subscribeAll(bus, handlers) {\n  // your code here\n}\n',
      solution: code`
        export function subscribeAll(bus, handlers) {
          const unsubs = handlers.map((fn) => bus.subscribe(fn));
          return () => {
            for (const u of unsubs) u();
          };
        }
      `,
      tests: [
        {
          name: 'subscribes all, one cleanup removes all',
          code: `
            assert.equal(typeof mod.subscribeAll, 'function', 'export subscribeAll');
            let listeners = [];
            const bus = {
              subscribe(fn) { listeners.push(fn); return () => { listeners = listeners.filter((l) => l !== fn); }; },
            };
            const a = () => {}; const b = () => {}; const c = () => {};
            const cleanup = mod.subscribeAll(bus, [a, b, c]);
            assert.equal(listeners.length, 3);
            assert.equal(typeof cleanup, 'function', 'must return one combined cleanup function');
            cleanup();
            assert.equal(listeners.length, 0, 'the combined cleanup must unsubscribe every handler');
          `,
        },
        {
          name: 'empty handler list is safe',
          code: `
            const bus = { subscribe() { throw new Error('no'); } };
            const cleanup = mod.subscribeAll(bus, []);
            cleanup();
          `,
        },
        { name: 'setup subscribes but does not unsubscribe', code: `let subs = 0, unsubs = 0; const bus = { subscribe() { subs++; return () => { unsubs++; }; } }; const stop = mod.subscribeAll(bus, [() => {}, () => {}, () => {}]); assert.equal(subs, 3); assert.equal(unsubs, 0); stop(); assert.equal(unsubs, 3);` },
      ],
      hints: ['map handlers to their unsubscribers, return a function that loops over them.', "const unsubs = handlers.map((fn) => bus.subscribe(fn)); return () => unsubs.forEach((u) => u());"],
      explanation:
        'Cleanups compose: collect each setup’s teardown, return one function that runs them all. The same composition shows up as `return () => { unsubA(); unsubB(); clearInterval(id); }` in effects that synchronize several things from one dep — and in every test-framework afterEach stack.',
    }),
    codeEx({
      slug: 'debounced-effect',
      title: 'Debounce via cleanup',
      prompt: code`
        The idiomatic React debounce is "schedule in the effect, cancel in the cleanup": when deps change quickly, each cleanup cancels the previous timer, so only the LAST value fires.
        Export \`debounceEffect(clock, fn, value)\` where \`clock\` is \`{ setTimeout(cb, ms) => id, clearTimeout(id) }\`:
        - schedule \`() => fn(value)\` at 300ms,
        - return a cleanup that cancels that exact timer id.
      `,
      difficulty: 2,
      starter: 'export function debounceEffect(clock, fn, value) {\n  // your code here\n}\n',
      solution: code`
        export function debounceEffect(clock, fn, value) {
          const id = clock.setTimeout(() => fn(value), 300);
          return () => clock.clearTimeout(id);
        }
      `,
      tests: [
        {
          name: 'schedules at 300ms with the value baked in',
          code: `
            assert.equal(typeof mod.debounceEffect, 'function', 'export debounceEffect');
            const scheduled = [];
            const clock = { setTimeout(cb, ms) { scheduled.push({ cb, ms }); return 1; }, clearTimeout() {} };
            const fired = [];
            mod.debounceEffect(clock, (v) => fired.push(v), 'abc');
            assert.equal(scheduled.length, 1);
            assert.equal(scheduled[0].ms, 300);
            assert.deepStrictEqual(fired, [], 'must not call fn synchronously');
            scheduled[0].cb();
            assert.deepStrictEqual(fired, ['abc']);
          `,
        },
        {
          name: 'cleanup cancels the right id',
          code: `
            let next = 10; const cleared = [];
            const clock = { setTimeout() { return next++; }, clearTimeout(id) { cleared.push(id); } };
            const c1 = mod.debounceEffect(clock, () => {}, 'a');
            const c2 = mod.debounceEffect(clock, () => {}, 'b');
            c1();
            assert.deepStrictEqual(cleared, [10], 'each cleanup must clear ITS OWN timer id');
            c2();
            assert.deepStrictEqual(cleared, [10, 11]);
          `,
        },
        { name: 'quick changes: each cleanup cancels the previous timer, only the last fires', code: `const timers = new Map(); let id = 0; const clock = { setTimeout(cb, ms) { timers.set(++id, cb); return id; }, clearTimeout(i) { timers.delete(i); } }; const fired = []; const fn = (v) => fired.push(v); let cleanup = mod.debounceEffect(clock, fn, 'a'); cleanup(); cleanup = mod.debounceEffect(clock, fn, 'ab'); cleanup(); mod.debounceEffect(clock, fn, 'abc'); for (const cb of timers.values()) cb(); assert.deepStrictEqual(fired, ['abc']);` },
      ],
      hints: ['Identical shape to startTicker: capture the id, cleanup clears it.', 'Bake value into the scheduled closure: () => fn(value).'],
      explanation:
        'Rapid keystrokes → rapid dep changes → each render’s cleanup cancels the previous 300ms timer, and only the final keystroke’s timer survives to fire. Debouncing falls out of the setup/cleanup contract with zero extra machinery — a beautiful consequence of the effect model.',
    }),
    quiz({
      slug: 'quiz-cleanup-fetch',
      prompt: 'Which of these does a fetch-in-effect cleanup typically do?',
      options: [
        'Retry the request with backoff',
        'Set an `ignore` flag or abort, so a late response cannot write state',
        'Clear the component’s state back to idle',
        'Nothing — fetches clean up themselves',
      ],
      answer: 1,
      explanation:
        'The danger of an in-flight fetch is a write-after-teardown (or after a dep change): the cleanup’s job is to make the pending response inert — boolean flag for the cheap version, AbortController to also cancel the network transfer. Resetting state or retrying are separate policies, not cleanup.',
    }),
    fnEx({
      slug: 'pair-check',
      title: 'Audit: does every setup have a teardown?',
      prompt: code`
        Export \`leakReport(events)\` — given an array of strings like \`'setup:chat'\` and \`'cleanup:chat'\` in chronological order, return the array of resource names (after the colon) that were set up MORE times than they were cleaned up, sorted alphabetically. Balanced resources are omitted.
        \`['setup:a','setup:b','cleanup:a','setup:a']\` → \`['a','b']\` (a: 2 setups 1 cleanup, b: 1/0).
      `,
      fn: 'leakReport',
      cases: [
        { args: [['setup:a', 'setup:b', 'cleanup:a', 'setup:a']], expect: ['a', 'b'] },
        { args: [['setup:x', 'cleanup:x']], expect: [] },
        { args: [[]], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function leakReport(events) {\n  // your code here\n}\n',
      solution: code`
        export function leakReport(events) {
          const balance = {};
          for (const e of events) {
            const [kind, name] = e.split(':');
            balance[name] = (balance[name] ?? 0) + (kind === 'setup' ? 1 : -1);
          }
          return Object.keys(balance)
            .filter((name) => balance[name] > 0)
            .sort();
        }
      `,
      hints: ['Count +1 per setup and -1 per cleanup into an object, then keep positive balances.', "Split each event on ':' into kind and name; setup adds 1 to the name's balance, cleanup subtracts 1. Keep the names with a balance above 0, sorted."],
      explanation:
        'This is leak detection as accounting: every setup is a debit that the matching cleanup must credit back. A positive balance after unmount is exactly what StrictMode’s double-mount makes visible — and what this function reports from a log.',
    }),
    quiz({
      slug: 'quiz-async-effect',
      prompt:
        'Why is `useEffect(async () => { const d = await load(); setData(d); }, [])` wrong?',
      options: [
        'Effects cannot contain await at all',
        'It returns a Promise, and React expects a cleanup function or nothing',
        'It runs before render instead of after',
        'setData cannot be called asynchronously',
      ],
      answer: 1,
      explanation:
        'The effect’s return value is reserved for the cleanup. An async function ALWAYS returns a Promise, so React gets a Promise where it expects a function (or undefined) — the cleanup is silently lost and React warns. Correct form: declare an inner async function (or .then chain) and call it; return a real cleanup.',
    }),
    ...cleanupExtras,
    codeEx({
      slug: 'effect-manager-challenge',
      title: 'Challenge: build the effect manager',
      prompt: code`
        Export \`createEffectManager(setup)\` where \`setup(dep)\` is an effect body: it may return a cleanup function (or nothing). Return an object:
        - \`render(dep)\`: first call runs \`setup(dep)\`. Later calls: if \`dep\` is the same (Object.is) as the previous render, do NOTHING; if it changed, run the previous cleanup (if any), then \`setup(dep)\`.
        - \`unmount()\`: run the pending cleanup (if any); further \`unmount()\` calls do nothing; after unmount, \`render\` starts fresh (as if first call).
        Store whatever \`setup\` returns; only call it as a cleanup if it is a function.
      `,
      difficulty: 3,
      starter: code`
        export function createEffectManager(setup) {
          // track: mounted?, last dep, pending cleanup
          return {
            render(dep) {
              // your code here
            },
            unmount() {
              // your code here
            },
          };
        }
      `,
      solution: code`
        export function createEffectManager(setup) {
          let mounted = false;
          let lastDep;
          let cleanup;
          const runCleanup = () => {
            if (typeof cleanup === 'function') cleanup();
            cleanup = undefined;
          };
          return {
            render(dep) {
              if (mounted && Object.is(dep, lastDep)) return;
              if (mounted) runCleanup();
              cleanup = setup(dep);
              lastDep = dep;
              mounted = true;
            },
            unmount() {
              if (!mounted) return;
              runCleanup();
              mounted = false;
            },
          };
        }
      `,
      tests: [
        {
          name: 'first render sets up; same dep is a no-op',
          code: `
            assert.equal(typeof mod.createEffectManager, 'function', 'export createEffectManager');
            const log = [];
            const m = mod.createEffectManager((d) => { log.push('setup:' + d); return () => log.push('cleanup:' + d); });
            m.render('a');
            m.render('a');
            m.render('a');
            assert.deepStrictEqual(log, ['setup:a'], 'same dep must not re-run the effect');
          `,
        },
        {
          name: 'changed dep: cleanup old, setup new, in order',
          code: `
            const log = [];
            const m = mod.createEffectManager((d) => { log.push('setup:' + d); return () => log.push('cleanup:' + d); });
            m.render('a');
            m.render('b');
            assert.deepStrictEqual(log, ['setup:a', 'cleanup:a', 'setup:b']);
          `,
        },
        {
          name: 'unmount runs final cleanup once',
          code: `
            const log = [];
            const m = mod.createEffectManager((d) => { log.push('setup:' + d); return () => log.push('cleanup:' + d); });
            m.render(1);
            m.unmount();
            m.unmount();
            assert.deepStrictEqual(log, ['setup:1', 'cleanup:1']);
          `,
        },
        {
          name: 'setup returning nothing is fine',
          code: `
            const log = [];
            const m = mod.createEffectManager((d) => { log.push('setup:' + d); });
            m.render(1);
            m.render(2);
            m.unmount();
            assert.deepStrictEqual(log, ['setup:1', 'setup:2']);
          `,
        },
        {
          name: 'remount after unmount starts fresh',
          code: `
            const log = [];
            const m = mod.createEffectManager((d) => { log.push('setup:' + d); return () => log.push('cleanup:' + d); });
            m.render('x');
            m.unmount();
            m.render('x');
            assert.deepStrictEqual(log, ['setup:x', 'cleanup:x', 'setup:x'], 'after unmount, the same dep must set up again');
          `,
        },
      ],
      hints: [
        'Three pieces of closure state: mounted flag, lastDep, pending cleanup.',
        'render: bail out early on Object.is(dep, lastDep) — but only when already mounted.',
        'Guard the cleanup call with typeof === "function"; reset it after calling.',
      ],
      explanation:
        'This object is a single-dependency useEffect, extracted from React: skip when the dep is stable, tear down before re-setup, final teardown at unmount, fresh start after remount. The remount test mirrors StrictMode’s mount-unmount-remount — code that passes it has the cleanup discipline React demands.',
    }),
  ]
);
