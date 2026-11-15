import { lesson, module_, codeEx, quiz, outputEx, code } from '../_lib.mjs';

const C = 'realtime-events/emitters';
const t = (name, body) => ({ name, code: body });

// ---------- Lesson: emitter-basics ----------

const emitterBasics = lesson(
  'emitter-basics',
  'on, off, once and emit',
  `
## The event emitter contract

An **event emitter** lets one part of a program announce "something happened" without knowing who cares. Listeners register for a named event with \`on\`, and the emitter calls every registered listener when that event is emitted. You met Node's \`EventEmitter\` in Node.js Core. In this lesson you build the same contract yourself so the rules stop being magic.

\`\`\`js
function createEmitter() {
  const listeners = new Map();          // name -> array of functions
  return {
    on(name, fn) {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name).push(fn);
      return () => this.off(name, fn);  // handy unsubscribe
    },
    off(name, fn) {
      const list = listeners.get(name) ?? [];
      const i = list.lastIndexOf(fn);
      if (i !== -1) list.splice(i, 1);
    },
    emit(name, ...args) {
      const list = [...(listeners.get(name) ?? [])]; // snapshot!
      for (const fn of list) fn(...args);
      return list.length > 0;
    },
  };
}
\`\`\`

Walking through it:

1. \`listeners\` maps each event name to an **ordered array**. Order matters: listeners run in registration order, every time.
2. \`on\` appends and returns an unsubscribe function. That way callers never need to keep a reference to \`fn\` just to remove it later.
3. \`off\` removes **one** registration. If the same function was added twice, it stays registered once. Node removes the most recently added copy, which is why we use \`lastIndexOf\`.
4. \`emit\` copies the array before looping. If a listener unsubscribes itself mid-emit, mutating the live array would shift the indexes and silently skip the next listener. The snapshot makes each emit see the listener set as it was when the emit began.
5. \`emit\` is **synchronous**. Every listener has finished before \`emit\` returns. Events are not queued or deferred unless a listener chooses to do async work.

\`once(name, fn)\` is built on top: register a wrapper that unsubscribes itself and then calls \`fn\`. Remember the original \`fn\` on the wrapper so that \`off(name, fn)\` can still find it.

### Common mistakes

- Looping over the live listener array during \`emit\`, so self-removing listeners (like \`once\`) skip their neighbours.
- Using \`filter\` in \`off\`, which removes **every** copy of the function instead of one registration.
- Assuming \`emit\` is asynchronous. Code after \`emit(...)\` runs after all listeners have already run.
- Forgetting that \`off(name, fn)\` cannot find a \`once\` wrapper unless the wrapper records which function it wraps.
`,
  [
    quiz({
      slug: 'quiz-emit-sync',
      prompt: "A Node `EventEmitter` has one listener on `'saved'` that logs `'listener'`. The code runs `console.log('a'); e.emit('saved'); console.log('b');`. In what order do the lines print?",
      options: ["a, listener, b", "a, b, listener", "listener, a, b", "It depends on the event loop"],
      answer: 0,
      hints: ['Is emit queued or called immediately?'],
      explanation:
        'emit calls each listener synchronously, in registration order, before it returns. So the listener runs between a and b. Emitters are a dispatch mechanism, not a scheduler. Asynchrony only appears if a listener itself awaits or schedules something.',
    }),
    quiz({
      slug: 'quiz-once-semantics',
      prompt: "With `e.once('ready', fn)`, the code emits `'ready'` three times. How many times does `fn` run, and how many `'ready'` listeners remain afterwards?",
      options: ['Once; zero listeners remain', 'Three times; one listener remains', 'Once; one listener remains', 'Zero times, because once needs an argument'],
      answer: 0,
      hints: ['once removes its wrapper before calling fn.'],
      explanation:
        'once registers a wrapper that removes itself on the first emit and then calls fn. Later emits find no listener at all, so listenerCount drops back to zero. That self-removal is why emit must loop over a snapshot.',
    }),
    outputEx({
      slug: 'output-node-order',
      code: code`
        import { EventEmitter } from 'node:events';
        const e = new EventEmitter();
        e.on('tick', (n) => console.log('first', n));
        e.on('tick', (n) => console.log('second', n * 10));
        console.log('emit returned', e.emit('tick', 2));
        console.log('unknown returned', e.emit('nothing'));
      `,
      hints: ['Listeners log before emit returns. emit returns whether any listener existed.'],
      explanation:
        "Both listeners run synchronously in registration order with the emitted argument, so 'first 2' and 'second 20' print before the outer console.log can print emit's return value of true. Emitting an event with no listeners does nothing and returns false.",
    }),
    outputEx({
      slug: 'output-once-count',
      code: code`
        import { EventEmitter } from 'node:events';
        const e = new EventEmitter();
        let calls = 0;
        e.once('ready', () => calls++);
        e.on('ready', () => calls++);
        console.log(e.listenerCount('ready'));
        e.emit('ready');
        e.emit('ready');
        console.log(calls, e.listenerCount('ready'));
      `,
      hints: ['The once listener runs on the first emit only. The on listener runs on both.'],
      explanation:
        'Before any emit there are two listeners. The first emit runs both, which is 2 calls, and removes the once wrapper. The second emit runs only the persistent listener, which makes 3 calls in total, and one listener remains.',
    }),
    codeEx({
      slug: 'on-emit',
      title: 'A minimal emitter',
      prompt: code`
        Export \`createEmitter()\` returning an object with:
        - \`on(name, fn)\`: register \`fn\` for event \`name\`.
        - \`emit(name, ...args)\`: call every listener for \`name\` in registration order with \`args\`. Return \`true\` if at least one listener ran, otherwise \`false\`.
        Emitters must be independent: two emitters never share listeners.
      `,
      starter: 'export function createEmitter() {\n  // your code here\n}\n',
      solution: code`
        export function createEmitter() {
          const listeners = new Map();
          return {
            on(name, fn) {
              if (!listeners.has(name)) listeners.set(name, []);
              listeners.get(name).push(fn);
            },
            emit(name, ...args) {
              const list = [...(listeners.get(name) ?? [])];
              for (const fn of list) fn(...args);
              return list.length > 0;
            },
          };
        }
      `,
      tests: [
        t('calls listeners in order with args', "assert.equal(typeof mod.createEmitter, 'function', 'export createEmitter'); const e = mod.createEmitter(); const log = []; e.on('x', (a, b) => log.push(['one', a, b])); e.on('x', (a) => log.push(['two', a])); assert.equal(e.emit('x', 1, 2), true); assert.deepStrictEqual(log, [['one', 1, 2], ['two', 1]]);"),
        t('returns false with no listeners', "const e = mod.createEmitter(); assert.equal(e.emit('none'), false);"),
        t('events are separated by name', "const e = mod.createEmitter(); const log = []; e.on('a', () => log.push('a')); e.on('b', () => log.push('b')); e.emit('b'); assert.deepStrictEqual(log, ['b']);"),
        t('emitters are independent', "const e1 = mod.createEmitter(); const e2 = mod.createEmitter(); let n = 0; e1.on('x', () => n++); assert.equal(e2.emit('x'), false); assert.equal(n, 0);"),
      ],
      hints: ['Keep a Map from event name to an array of listeners, created inside createEmitter.', 'emit loops the array and returns whether it was non-empty.'],
      skills: ['event-driven', 'closures'],
      explanation:
        'The Map lives in the closure of createEmitter, so every emitter gets private listener storage. Arrays preserve registration order, which is the ordering guarantee callers rely on. Returning a boolean mirrors Node, where emit tells you whether anyone was listening.',
    }),
    codeEx({
      slug: 'off-one-registration',
      title: 'off removes one registration',
      prompt: code`
        Export \`createEmitter()\` with \`on(name, fn)\`, \`off(name, fn)\` and \`emit(name, ...args)\` (emit returns a boolean as before).
        \`off\` removes **one** registration of \`fn\`, the most recently added one, like Node does. If \`fn\` was registered twice, it stays registered once.
        Removing a function that was never registered is a no-op.
      `,
      starter: 'export function createEmitter() {\n  // your code here\n}\n',
      solution: code`
        export function createEmitter() {
          const listeners = new Map();
          return {
            on(name, fn) {
              if (!listeners.has(name)) listeners.set(name, []);
              listeners.get(name).push(fn);
            },
            off(name, fn) {
              const list = listeners.get(name);
              if (!list) return;
              const i = list.lastIndexOf(fn);
              if (i !== -1) list.splice(i, 1);
            },
            emit(name, ...args) {
              const list = [...(listeners.get(name) ?? [])];
              for (const fn of list) fn(...args);
              return list.length > 0;
            },
          };
        }
      `,
      tests: [
        t('off stops a listener', "assert.equal(typeof mod.createEmitter, 'function', 'export createEmitter'); const e = mod.createEmitter(); let n = 0; const f = () => n++; e.on('x', f); e.off('x', f); assert.equal(e.emit('x'), false); assert.equal(n, 0);"),
        t('double registration needs two offs', "const e = mod.createEmitter(); let n = 0; const f = () => n++; e.on('x', f); e.on('x', f); e.off('x', f); e.emit('x'); assert.equal(n, 1, 'one registration should remain'); e.off('x', f); e.emit('x'); assert.equal(n, 1);"),
        t('removes the most recent copy', "const e = mod.createEmitter(); const log = []; const f = () => log.push('f'); const g = () => log.push('g'); e.on('x', f); e.on('x', g); e.on('x', f); e.off('x', f); e.emit('x'); assert.deepStrictEqual(log, ['f', 'g']);"),
        t('unknown off is a no-op', "const e = mod.createEmitter(); e.off('missing', () => {}); const f = () => {}; e.on('x', () => {}); e.off('x', f); assert.equal(e.emit('x'), true);"),
      ],
      hints: ['filter would remove every copy. You need one splice.', 'lastIndexOf finds the most recently added copy.'],
      skills: ['event-driven'],
      explanation:
        "Each on call is a separate registration, so off must undo exactly one of them. lastIndexOf plus splice removes a single entry and matches Node's choice of the newest copy. A filter-based off is a common bug: it silently removes registrations that another part of the program still expects to be there.",
    }),
    codeEx({
      slug: 'unsubscribe-function',
      title: 'on returns an unsubscribe function',
      prompt: code`
        Export \`createEmitter()\` with \`on(name, fn)\` and \`emit(name, ...args)\`. Here \`on\` returns an **unsubscribe** function.
        Calling it removes exactly the registration it came from. Calling it a second time must do nothing, even if the same \`fn\` was registered again by someone else.
      `,
      starter: 'export function createEmitter() {\n  // your code here\n}\n',
      solution: code`
        export function createEmitter() {
          const listeners = new Map();
          return {
            on(name, fn) {
              if (!listeners.has(name)) listeners.set(name, []);
              const entry = { fn };
              listeners.get(name).push(entry);
              let active = true;
              return () => {
                if (!active) return;
                active = false;
                const list = listeners.get(name);
                const i = list.indexOf(entry);
                if (i !== -1) list.splice(i, 1);
              };
            },
            emit(name, ...args) {
              const list = [...(listeners.get(name) ?? [])];
              for (const entry of list) entry.fn(...args);
              return list.length > 0;
            },
          };
        }
      `,
      tests: [
        t('unsubscribe removes the listener', "assert.equal(typeof mod.createEmitter, 'function', 'export createEmitter'); const e = mod.createEmitter(); let n = 0; const off = e.on('x', () => n++); assert.equal(typeof off, 'function', 'on must return a function'); e.emit('x'); off(); e.emit('x'); assert.equal(n, 1);"),
        t('second call is a no-op', "const e = mod.createEmitter(); let n = 0; const f = () => n++; const off1 = e.on('x', f); off1(); e.on('x', f); off1(); e.emit('x'); assert.equal(n, 1, 'calling an old unsubscribe twice must not remove a newer registration');"),
        t('removes only its own registration', "const e = mod.createEmitter(); const log = []; const f = (tag) => log.push(tag); const offA = e.on('x', () => f('a')); e.on('x', () => f('b')); offA(); e.emit('x'); assert.deepStrictEqual(log, ['b']);"),
      ],
      hints: ['Wrap each registration in its own object so it has a unique identity.', 'Keep an active flag in the closure of the returned function.'],
      skills: ['event-driven', 'closures'],
      explanation:
        'Storing { fn } entries gives every registration its own identity, even when the same function is registered twice. The returned closure remembers its entry and an active flag. That is what makes it idempotent: a second call is harmless instead of removing someone else\'s subscription.',
    }),
    codeEx({
      slug: 'once',
      title: 'once',
      prompt: code`
        Export \`createEmitter()\` with \`on\`, \`once\` and \`emit\`. \`once(name, fn)\` registers a listener that runs at most once, receives the emitted arguments, and is then removed.
        Listeners keep their registration order: an \`on\` listener added after a \`once\` listener still runs after it.
      `,
      starter: 'export function createEmitter() {\n  // your code here\n}\n',
      solution: code`
        export function createEmitter() {
          const listeners = new Map();
          const remove = (name, fn) => {
            const list = listeners.get(name) ?? [];
            const i = list.lastIndexOf(fn);
            if (i !== -1) list.splice(i, 1);
          };
          return {
            on(name, fn) {
              if (!listeners.has(name)) listeners.set(name, []);
              listeners.get(name).push(fn);
            },
            once(name, fn) {
              const wrapper = (...args) => {
                remove(name, wrapper);
                fn(...args);
              };
              this.on(name, wrapper);
            },
            emit(name, ...args) {
              const list = [...(listeners.get(name) ?? [])];
              for (const fn of list) fn(...args);
              return list.length > 0;
            },
          };
        }
      `,
      tests: [
        t('runs exactly once with args', "assert.equal(typeof mod.createEmitter, 'function', 'export createEmitter'); const e = mod.createEmitter(); const got = []; e.once('x', (v) => got.push(v)); e.emit('x', 1); e.emit('x', 2); assert.deepStrictEqual(got, [1]);"),
        t('emit returns false after the once fired', "const e = mod.createEmitter(); e.once('x', () => {}); assert.equal(e.emit('x'), true); assert.equal(e.emit('x'), false);"),
        t('order is preserved and neighbours are not skipped', "const e = mod.createEmitter(); const log = []; e.once('x', () => log.push('once')); e.on('x', () => log.push('on')); e.emit('x'); e.emit('x'); assert.deepStrictEqual(log, ['once', 'on', 'on']);"),
      ],
      hints: ['once registers a wrapper function with on.', 'The wrapper removes itself and then calls fn.', 'emit must loop over a copy of the array, or the self-removal shifts the next listener out of reach.'],
      skills: ['event-driven', 'closures'],
      explanation:
        'The wrapper closes over its own name so it can remove itself before delegating. Without the snapshot in emit, splicing the wrapper out mid-loop would move the following listener into the index just visited, and that listener would be skipped. The third test catches exactly that bug.',
    }),
    codeEx({
      slug: 'listener-count',
      title: 'listenerCount and eventNames',
      prompt: code`
        Export \`createEmitter()\` with \`on\`, \`off\`, \`emit\`, plus:
        - \`listenerCount(name)\`: the number of registrations for \`name\` (0 when none).
        - \`eventNames()\`: an array of event names that currently have at least one listener, in the order each name first got a listener.
        An event whose last listener was removed must disappear from \`eventNames()\`.
      `,
      starter: 'export function createEmitter() {\n  // your code here\n}\n',
      solution: code`
        export function createEmitter() {
          const listeners = new Map();
          return {
            on(name, fn) {
              if (!listeners.has(name)) listeners.set(name, []);
              listeners.get(name).push(fn);
            },
            off(name, fn) {
              const list = listeners.get(name);
              if (!list) return;
              const i = list.lastIndexOf(fn);
              if (i !== -1) list.splice(i, 1);
              if (list.length === 0) listeners.delete(name);
            },
            emit(name, ...args) {
              const list = [...(listeners.get(name) ?? [])];
              for (const fn of list) fn(...args);
              return list.length > 0;
            },
            listenerCount(name) {
              return listeners.get(name)?.length ?? 0;
            },
            eventNames() {
              return [...listeners.keys()];
            },
          };
        }
      `,
      tests: [
        t('counts registrations', "assert.equal(typeof mod.createEmitter, 'function', 'export createEmitter'); const e = mod.createEmitter(); const f = () => {}; e.on('a', f); e.on('a', f); e.on('b', () => {}); assert.equal(e.listenerCount('a'), 2); assert.equal(e.listenerCount('b'), 1); assert.equal(e.listenerCount('zzz'), 0);"),
        t('eventNames in first-listener order', "const e = mod.createEmitter(); e.on('b', () => {}); e.on('a', () => {}); e.on('b', () => {}); assert.deepStrictEqual(e.eventNames(), ['b', 'a']);"),
        t('empty events disappear', "const e = mod.createEmitter(); const f = () => {}; e.on('a', f); e.on('b', f); e.off('a', f); assert.deepStrictEqual(e.eventNames(), ['b']); assert.equal(e.listenerCount('a'), 0);"),
      ],
      hints: ['Delete the Map entry when its array becomes empty.', 'Map keys keep insertion order.'],
      skills: ['event-driven'],
      explanation:
        'Introspection helpers are how you diagnose leaks: a listenerCount that keeps growing under load is the classic symptom. Deleting empty entries keeps eventNames honest and stops the Map from holding thousands of empty arrays for one-off event names.',
    }),
    codeEx({
      slug: 'fix-skipped-listener',
      title: 'Debug: a listener gets skipped',
      format: 'debugging',
      prompt: code`
        The emitter below has a bug. When a listener unsubscribes itself during \`emit\`, the **next** listener for that event is silently skipped.
        Fix it so every listener registered at the moment \`emit\` began still runs exactly once. Keep the exported API the same (\`createEmitter\` with \`on\` returning an unsubscribe function, and \`emit\`).
        Listeners added *during* an emit should first run on the next emit.
      `,
      starter: code`
        export function createEmitter() {
          const listeners = {};
          return {
            on(name, fn) {
              (listeners[name] ??= []).push(fn);
              return () => {
                const list = listeners[name];
                const i = list.indexOf(fn);
                if (i !== -1) list.splice(i, 1);
              };
            },
            emit(name, ...args) {
              const list = listeners[name] ?? [];
              for (let i = 0; i < list.length; i++) list[i](...args);
              return list.length > 0;
            },
          };
        }
      `,
      solution: code`
        export function createEmitter() {
          const listeners = {};
          return {
            on(name, fn) {
              (listeners[name] ??= []).push(fn);
              return () => {
                const list = listeners[name];
                const i = list.indexOf(fn);
                if (i !== -1) list.splice(i, 1);
              };
            },
            emit(name, ...args) {
              const list = [...(listeners[name] ?? [])];
              for (const fn of list) fn(...args);
              return list.length > 0;
            },
          };
        }
      `,
      tests: [
        t('self-removing listener does not skip the next', "assert.equal(typeof mod.createEmitter, 'function', 'export createEmitter'); const e = mod.createEmitter(); const log = []; let off; off = e.on('x', () => { log.push('a'); off(); }); e.on('x', () => log.push('b')); e.emit('x'); assert.deepStrictEqual(log, ['a', 'b']);"),
        t('listener added mid-emit waits for the next emit', "const e = mod.createEmitter(); const log = []; let added = false; e.on('x', () => { log.push('a'); if (!added) { added = true; e.on('x', () => log.push('late')); } }); e.emit('x'); assert.deepStrictEqual(log, ['a']); e.emit('x'); assert.deepStrictEqual(log, ['a', 'a', 'late']);"),
        t('emit still reports listeners', "const e = mod.createEmitter(); assert.equal(e.emit('x'), false); e.on('x', () => {}); assert.equal(e.emit('x'), true);"),
      ],
      hints: ['What happens to index i + 1 when the element at i is spliced out?', 'Iterate over a copy taken at the start of emit.'],
      skills: ['event-driven'],
      explanation:
        "Splicing during an index loop shifts every later element one slot left, so the loop counter steps over the listener that moved into the current slot. Copying the array at the start of emit freezes the listener set for that dispatch. That gives both required behaviours: removals don't skip anyone, and additions wait for the next emit. Node's EventEmitter uses the same snapshot strategy.",
    }),
    codeEx({
      slug: 'prepend-listener',
      title: 'prepend a listener',
      prompt: code`
        Export \`createEmitter()\` with \`on\`, \`prepend\` and \`emit\` (emit returns a boolean). \`prepend(name, fn)\` registers \`fn\` to run **before** all existing listeners for \`name\`, like Node's \`prependListener\`.
        Both \`on\` and \`prepend\` return an unsubscribe function.
      `,
      starter: 'export function createEmitter() {\n  // your code here\n}\n',
      solution: code`
        export function createEmitter() {
          const listeners = new Map();
          const add = (name, fn, atFront) => {
            if (!listeners.has(name)) listeners.set(name, []);
            const entry = { fn };
            const list = listeners.get(name);
            if (atFront) list.unshift(entry);
            else list.push(entry);
            return () => {
              const i = list.indexOf(entry);
              if (i !== -1) list.splice(i, 1);
            };
          };
          return {
            on: (name, fn) => add(name, fn, false),
            prepend: (name, fn) => add(name, fn, true),
            emit(name, ...args) {
              const list = [...(listeners.get(name) ?? [])];
              for (const entry of list) entry.fn(...args);
              return list.length > 0;
            },
          };
        }
      `,
      tests: [
        t('prepend runs first', "assert.equal(typeof mod.createEmitter, 'function', 'export createEmitter'); const e = mod.createEmitter(); const log = []; e.on('x', () => log.push('on1')); e.prepend('x', () => log.push('pre')); e.on('x', () => log.push('on2')); e.emit('x'); assert.deepStrictEqual(log, ['pre', 'on1', 'on2']);"),
        t('later prepend goes before earlier prepend', "const e = mod.createEmitter(); const log = []; e.prepend('x', () => log.push('p1')); e.prepend('x', () => log.push('p2')); e.emit('x'); assert.deepStrictEqual(log, ['p2', 'p1']);"),
        t('unsubscribe works for both', "const e = mod.createEmitter(); const log = []; const offP = e.prepend('x', () => log.push('p')); const offO = e.on('x', () => log.push('o')); offP(); e.emit('x'); offO(); assert.equal(e.emit('x'), false); assert.deepStrictEqual(log, ['o']);"),
      ],
      hints: ['unshift puts an element at the front of an array.', 'Share one add helper between on and prepend.'],
      explanation:
        'Prepending is useful when one listener must observe an event before the others, for example to stamp a timestamp or validate the payload. Sharing one add helper keeps the unsubscribe logic in a single place, so both registration styles remove themselves the same way.',
    }),
    codeEx({
      slug: 'full-emitter-challenge',
      title: 'Challenge: a complete emitter',
      difficulty: 3,
      prompt: code`
        Export \`createEmitter()\` with the full contract:
        - \`on(name, fn)\` returns an idempotent unsubscribe function.
        - \`once(name, fn)\` returns an unsubscribe function too, so it can be cancelled before it fires.
        - \`off(name, fn)\` removes the most recent registration of \`fn\`, and that includes a \`once\` registration made with \`fn\`.
        - \`emit(name, ...args)\` runs a snapshot of listeners in registration order and returns a boolean.
        - \`listenerCount(name)\`.
        Every listener present when an emit starts must run exactly once in that emit, even if earlier listeners remove themselves or others.
      `,
      starter: 'export function createEmitter() {\n  // your code here\n}\n',
      solution: code`
        export function createEmitter() {
          const listeners = new Map();
          const removeEntry = (name, entry) => {
            const list = listeners.get(name);
            if (!list) return;
            const i = list.indexOf(entry);
            if (i !== -1) list.splice(i, 1);
          };
          const add = (name, fn, once) => {
            if (!listeners.has(name)) listeners.set(name, []);
            const entry = { fn, once };
            listeners.get(name).push(entry);
            return () => removeEntry(name, entry);
          };
          return {
            on: (name, fn) => add(name, fn, false),
            once: (name, fn) => add(name, fn, true),
            off(name, fn) {
              const list = listeners.get(name) ?? [];
              for (let i = list.length - 1; i >= 0; i--) {
                if (list[i].fn === fn) {
                  list.splice(i, 1);
                  return;
                }
              }
            },
            emit(name, ...args) {
              const list = [...(listeners.get(name) ?? [])];
              for (const entry of list) {
                if (entry.once) removeEntry(name, entry);
                entry.fn(...args);
              }
              return list.length > 0;
            },
            listenerCount(name) {
              return listeners.get(name)?.length ?? 0;
            },
          };
        }
      `,
      tests: [
        t('on/emit/unsubscribe basics', "assert.equal(typeof mod.createEmitter, 'function', 'export createEmitter'); const e = mod.createEmitter(); const got = []; const off = e.on('x', (v) => got.push(v)); assert.equal(e.emit('x', 1), true); off(); off(); assert.equal(e.emit('x', 2), false); assert.deepStrictEqual(got, [1]);"),
        t('once fires once and can be cancelled', "const e = mod.createEmitter(); let a = 0, b = 0; e.once('x', () => a++); const cancel = e.once('x', () => b++); cancel(); e.emit('x'); e.emit('x'); assert.equal(a, 1); assert.equal(b, 0); assert.equal(e.listenerCount('x'), 0);"),
        t('off removes a once registration by original fn', "const e = mod.createEmitter(); let n = 0; const f = () => n++; e.once('x', f); e.off('x', f); e.emit('x'); assert.equal(n, 0); assert.equal(e.listenerCount('x'), 0);"),
        t('listener removing a later one still lets it run this emit', "const e = mod.createEmitter(); const log = []; const g = () => log.push('g'); e.on('x', () => { log.push('f'); e.off('x', g); }); e.on('x', g); e.emit('x'); e.emit('x'); assert.deepStrictEqual(log, ['f', 'g', 'f']);"),
        t('once does not skip neighbours and order holds', "const e = mod.createEmitter(); const log = []; e.on('x', () => log.push(1)); e.once('x', () => log.push(2)); e.on('x', () => log.push(3)); e.emit('x'); e.emit('x'); assert.deepStrictEqual(log, [1, 2, 3, 1, 3]);"),
        t('double registration and off removes most recent', "const e = mod.createEmitter(); const log = []; const f = (t) => log.push(t); e.on('x', f); e.once('x', f); e.off('x', f); e.emit('x', 'a'); e.emit('x', 'b'); assert.deepStrictEqual(log, ['a', 'b'], 'the once copy was newest, so off removed it and the on copy remains');"),
      ],
      hints: [
        'Store entries like { fn, once } so off can match on fn and the unsubscribe can match on the entry.',
        'In emit, loop a snapshot. For a once entry, remove it before calling fn.',
        "The spec says each listener present at the start runs in that emit even if removed meanwhile, which is exactly what the snapshot gives you.",
      ],
      skills: ['event-driven', 'closures'],
      explanation:
        'Storing { fn, once } entries solves several problems at once. The entry identity makes unsubscribe exact, matching on entry.fn lets off find once registrations, and the flag lets emit remove one-shot listeners without wrapper functions. The snapshot rule ("present at start runs this emit") is the same as Node\'s, and it makes dispatch predictable even when listeners rewire the emitter mid-emit.',
    }),
    codeEx({
      slug: 'typed-bus',
      title: 'A bus that rejects unknown events',
      reviewOf: `${C}/emitter-basics/full-emitter-challenge`,
      prompt: code`
        In an app, a typo like \`'user:sigend-in'\` creates a listener that never fires. Export \`createTypedBus(eventNames)\`, an emitter that only accepts the declared names.
        - \`on(name, fn)\` and \`once(name, fn)\` return unsubscribe functions.
        - \`emit(name, payload)\` delivers one payload argument to a snapshot of listeners and returns the number of listeners called.
        - Using an undeclared name in \`on\`, \`once\` or \`emit\` throws a \`TypeError\` with the message \`unknown event: <name>\`.
      `,
      starter: 'export function createTypedBus(eventNames) {\n  // your code here\n}\n',
      solution: code`
        export function createTypedBus(eventNames) {
          const listeners = new Map(eventNames.map((n) => [n, []]));
          const check = (name) => {
            if (!listeners.has(name)) throw new TypeError('unknown event: ' + name);
            return listeners.get(name);
          };
          const add = (name, fn, once) => {
            const list = check(name);
            const entry = { fn, once };
            list.push(entry);
            return () => {
              const i = list.indexOf(entry);
              if (i !== -1) list.splice(i, 1);
            };
          };
          return {
            on: (name, fn) => add(name, fn, false),
            once: (name, fn) => add(name, fn, true),
            emit(name, payload) {
              const list = check(name);
              const snapshot = [...list];
              for (const entry of snapshot) {
                if (entry.once) {
                  const i = list.indexOf(entry);
                  if (i !== -1) list.splice(i, 1);
                }
                entry.fn(payload);
              }
              return snapshot.length;
            },
          };
        }
      `,
      tests: [
        t('delivers declared events and counts listeners', "assert.equal(typeof mod.createTypedBus, 'function', 'export createTypedBus'); const bus = mod.createTypedBus(['signed-in', 'signed-out']); const got = []; bus.on('signed-in', (p) => got.push(p.id)); bus.on('signed-in', (p) => got.push(p.id * 10)); assert.equal(bus.emit('signed-in', { id: 4 }), 2); assert.deepStrictEqual(got, [4, 40]); assert.equal(bus.emit('signed-out', {}), 0);"),
        t('unknown names throw TypeError', "const bus = mod.createTypedBus(['a']); assert.throws(() => bus.on('b', () => {}), { name: 'TypeError', message: 'unknown event: b' }); assert.throws(() => bus.once('typo', () => {}), TypeError); assert.throws(() => bus.emit('nope', 1), { message: 'unknown event: nope' });"),
        t('once and unsubscribe', "const bus = mod.createTypedBus(['a']); let n = 0, m = 0; bus.once('a', () => n++); const off = bus.on('a', () => m++); bus.emit('a'); off(); assert.equal(bus.emit('a'), 0); assert.equal(n, 1); assert.equal(m, 1);"),
      ],
      hints: ['Pre-create an empty listener array for every declared name, then treat a missing key as unknown.', 'Return the length of the snapshot from emit.'],
      skills: ['event-driven', 'crud-validation'],
      explanation:
        'This review keeps the emitter mechanics from the challenge (entries, once, snapshot dispatch) but adds a validation boundary. Failing loudly at registration time turns a silent "listener never fires" bug into an immediate TypeError. TypeScript event maps give the same protection at compile time, and this runtime check covers plain JS callers.',
    }),
  ]
);

// ---------- Lesson: errors-and-leaks ----------

const errorsAndLeaks = lesson(
  'errors-and-leaks',
  'Error events, ordering & leaks',
  `
## When listeners go wrong

Emitters fail in three classic ways: **errors** nobody handles, **ordering** assumptions that don't hold, and **leaks** where listeners pile up forever.

### The special 'error' event

In Node, \`'error'\` is special. If you emit \`'error'\` and **no listener** is registered, \`emit\` throws the error. An unhandled error event can crash a server. Always attach an error listener to streams, sockets and other emitters you own.

\`\`\`js
import { EventEmitter } from 'node:events';

function waitFor(emitter, name) {
  return new Promise((resolve, reject) => {
    const onEvent = (value) => { cleanup(); resolve(value); };
    const onError = (err) => { cleanup(); reject(err); };
    const cleanup = () => {
      emitter.off(name, onEvent);
      emitter.off('error', onError);
    };
    emitter.on(name, onEvent);
    emitter.on('error', onError);
  });
}
\`\`\`

Line by line: the promise registers **two** listeners, one for success and one for failure. Whichever fires first calls \`cleanup\`, which removes **both**. Without cleanup, every call to \`waitFor\` would leave an \`'error'\` listener behind. Call it in a request handler a few thousand times and you have a memory leak, plus Node's "MaxListenersExceededWarning".

### Throwing listeners

Because \`emit\` is synchronous, a listener that throws stops the loop. Later listeners don't run and the exception surfaces at the \`emit\` call site. When listeners belong to unrelated features, isolate them: wrap each call in \`try/catch\` and collect or report the errors.

### Leaks

A leak is a listener that outlives its purpose: a per-request subscription that is never removed, or a component that subscribes on mount and never unsubscribes. The fix is ownership. Whoever subscribes keeps the unsubscribe handle and calls it when the owner goes away. A **scope** object that tracks every subscription it created and disposes them together makes this hard to get wrong.

### Common mistakes

- Emitting \`'error'\` with no listener and being surprised by the crash.
- Cleaning up only the success listener in a promise helper, so the error listener leaks.
- Letting one broken listener stop all the others from running.
- Treating the max-listeners warning as noise instead of as a leak report.
`,
  [
    quiz({
      slug: 'quiz-error-no-listener',
      prompt: "In Node, what happens when you call `emitter.emit('error', new Error('disk full'))` and no `'error'` listener is registered?",
      options: ['emit throws the error', 'emit returns false and nothing else happens', 'The error is logged and ignored', 'The error is queued until a listener is added'],
      answer: 0,
      hints: ["'error' is the one event name Node treats specially."],
      explanation:
        "For every other event name, an emit with no listeners just returns false. For 'error', Node throws the error, because an error nobody handles should not disappear silently. In a server that usually means a crash, which is why owners of streams and sockets always attach an error listener.",
    }),
    quiz({
      slug: 'quiz-leak',
      prompt: "A request handler runs `bus.on('config-changed', () => res.write('reload'))` on every request and never removes it. After 10,000 requests, what is the main problem?",
      options: [
        '10,000 listeners stay registered, keeping every old response alive and running on each change',
        'Only the newest listener runs, so the older clients silently miss every update that is published after it',
        'Node automatically removes listeners after the response ends',
        'The emitter throws once it has more than 10 listeners',
      ],
      answer: 0,
      difficulty: 2,
      hints: ['Does anything ever remove those listeners?'],
      explanation:
        "Nothing removes them, so every closure (and the response object it captured) stays reachable for as long as the bus lives. Each config change then does 10,000 writes to dead responses. Node only prints a MaxListenersExceededWarning past 10 listeners. It doesn't throw or clean up, so the subscriber has to own the unsubscribe and call it when the request ends.",
    }),
    outputEx({
      slug: 'output-error-throw',
      code: code`
        import { EventEmitter } from 'node:events';
        const e = new EventEmitter();
        try {
          e.emit('error', new Error('boom'));
        } catch (err) {
          console.log('caught:', err.message);
        }
        e.on('error', (err) => console.log('handled:', err.message));
        console.log('returned:', e.emit('error', new Error('bang')));
      `,
      difficulty: 2,
      hints: ['The first emit has no error listener. The second does.'],
      explanation:
        "With no 'error' listener, Node's emit throws the error itself, so the catch block prints 'caught: boom'. After a listener is attached the error is delivered like a normal event: the listener prints 'handled: bang' and emit returns true.",
    }),
    outputEx({
      slug: 'output-sync-microtask',
      code: code`
        import { EventEmitter } from 'node:events';
        const e = new EventEmitter();
        e.on('job', (id) => {
          console.log('sync listener', id);
          queueMicrotask(() => console.log('microtask', id));
        });
        console.log('before');
        e.emit('job', 1);
        e.emit('job', 2);
        console.log('after');
      `,
      difficulty: 2,
      hints: ['Listeners run during emit. Microtasks run only after the current script finishes.'],
      explanation:
        "Both emits run their listener synchronously, so 'sync listener 1' and 'sync listener 2' print between 'before' and 'after'. The queued microtasks run only once the synchronous script is done, in the order they were queued. So the deferred lines print last.",
    }),
    codeEx({
      slug: 'emit-safely',
      title: 'Isolate throwing listeners',
      prompt: code`
        Export \`emitSafely(listeners, ...args)\`. \`listeners\` is an array of functions. Call every one with \`args\`, in order, even if some throw.
        Return \`{ called, errors }\`, where \`called\` is how many listeners ran and \`errors\` is an array of the thrown errors' \`message\` strings in order. For a thrown non-Error value, use \`String(value)\`.
      `,
      starter: 'export function emitSafely(listeners, ...args) {\n  // your code here\n}\n',
      solution: code`
        export function emitSafely(listeners, ...args) {
          const errors = [];
          let called = 0;
          for (const fn of [...listeners]) {
            called++;
            try {
              fn(...args);
            } catch (err) {
              errors.push(err instanceof Error ? err.message : String(err));
            }
          }
          return { called, errors };
        }
      `,
      tests: [
        t('all run despite a throw', "assert.equal(typeof mod.emitSafely, 'function', 'export emitSafely'); const log = []; const r = mod.emitSafely([(x) => log.push(x), () => { throw new Error('bad'); }, (x) => log.push(x * 2)], 5); assert.deepStrictEqual(log, [5, 10]); assert.deepStrictEqual(r, { called: 3, errors: ['bad'] });"),
        t('non-Error throws are stringified', "const r = mod.emitSafely([() => { throw 'oops'; }, () => { throw 42; }]); assert.deepStrictEqual(r, { called: 2, errors: ['oops', '42'] });"),
        t('no listeners', "assert.deepStrictEqual(mod.emitSafely([]), { called: 0, errors: [] });"),
      ],
      hints: ['Put the try/catch inside the loop, not around it.', 'Check instanceof Error before reading .message.'],
      skills: ['event-driven', 'error-handling'],
      explanation:
        'A try/catch around the whole loop would stop at the first failure, which is the default emit behaviour you are avoiding. Catching per listener isolates unrelated subscribers from each other. Collecting messages instead of swallowing them keeps the failures visible to whoever can act on them.',
    }),
    codeEx({
      slug: 'error-event-semantics',
      title: "Node-style 'error' semantics",
      prompt: code`
        Export \`createEmitter()\` with \`on\` and \`emit\` (emit returns a boolean), adding Node's special rule:
        - \`emit('error', err)\` with **no** \`'error'\` listeners throws. If \`err\` is an \`Error\`, throw it as-is. Otherwise throw \`new Error('Unhandled error: ' + String(err))\`.
        - With at least one \`'error'\` listener, deliver it like any other event.
      `,
      starter: 'export function createEmitter() {\n  // your code here\n}\n',
      solution: code`
        export function createEmitter() {
          const listeners = new Map();
          return {
            on(name, fn) {
              if (!listeners.has(name)) listeners.set(name, []);
              listeners.get(name).push(fn);
            },
            emit(name, ...args) {
              const list = [...(listeners.get(name) ?? [])];
              if (name === 'error' && list.length === 0) {
                const err = args[0];
                throw err instanceof Error ? err : new Error('Unhandled error: ' + String(err));
              }
              for (const fn of list) fn(...args);
              return list.length > 0;
            },
          };
        }
      `,
      tests: [
        t('throws the Error itself', "assert.equal(typeof mod.createEmitter, 'function', 'export createEmitter'); const e = mod.createEmitter(); const err = new Error('disk'); assert.throws(() => e.emit('error', err), (x) => x === err);"),
        t('wraps non-Errors', "const e = mod.createEmitter(); assert.throws(() => e.emit('error', 'nope'), { message: 'Unhandled error: nope' });"),
        t('delivers when a listener exists', "const e = mod.createEmitter(); const got = []; e.on('error', (x) => got.push(x.message)); assert.equal(e.emit('error', new Error('a')), true); assert.deepStrictEqual(got, ['a']);"),
        t('other events with no listeners just return false', "const e = mod.createEmitter(); assert.equal(e.emit('warning', 'x'), false);"),
      ],
      hints: ["Check for name === 'error' and an empty listener list before looping.", "With no error listeners: `throw err instanceof Error ? err : new Error('Unhandled error: ' + String(err))`. Otherwise call the listeners in order and return `true` when there were any, `false` when there were none."],
      skills: ['event-driven', 'error-handling'],
      explanation:
        "The asymmetry is intentional. A missing listener for an ordinary event means nobody cares, but a missing 'error' listener means a failure is about to vanish. Throwing at the emit site forces the owner to decide how errors are handled. Wrapping non-Error values keeps a useful message and stack trace.",
    }),
    codeEx({
      slug: 'wait-for',
      title: 'waitFor without leaking',
      prompt: code`
        Export \`waitFor(emitter, name)\`. The emitter is a Node \`EventEmitter\`. Return a promise that:
        - resolves with the first argument of the next \`name\` event;
        - rejects with the error if \`'error'\` is emitted first;
        - in both cases removes **both** of its listeners, so \`listenerCount\` returns to its previous value.
      `,
      starter: 'export function waitFor(emitter, name) {\n  // your code here\n}\n',
      solution: code`
        export function waitFor(emitter, name) {
          return new Promise((resolve, reject) => {
            const cleanup = () => {
              emitter.off(name, onEvent);
              emitter.off('error', onError);
            };
            const onEvent = (value) => {
              cleanup();
              resolve(value);
            };
            const onError = (err) => {
              cleanup();
              reject(err);
            };
            emitter.on(name, onEvent);
            emitter.on('error', onError);
          });
        }
      `,
      tests: [
        t('resolves with the payload and cleans up', "assert.equal(typeof mod.waitFor, 'function', 'export waitFor'); const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); const p = mod.waitFor(e, 'ready'); e.emit('ready', 42, 'ignored'); assert.equal(await p, 42); assert.equal(e.listenerCount('ready'), 0); assert.equal(e.listenerCount('error'), 0);"),
        t('rejects on error and cleans up', "const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); const p = mod.waitFor(e, 'ready'); e.emit('error', new Error('fail')); await assert.rejects(p, { message: 'fail' }); assert.equal(e.listenerCount('ready'), 0); assert.equal(e.listenerCount('error'), 0);"),
        t('many waits do not accumulate listeners', "const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); for (let i = 0; i < 20; i++) { const p = mod.waitFor(e, 'tick'); e.emit('tick', i); assert.equal(await p, i); } assert.equal(e.listenerCount('error'), 0);"),
      ],
      hints: ['Register one listener for name and one for error.', 'Share one cleanup function that removes both. Call it first in each listener.'],
      skills: ['event-driven', 'async-control-flow'],
      explanation:
        "This bridges events to promises. The important line is cleanup: a success that leaves its 'error' listener behind leaks one closure per call, and long-running services call helpers like this constantly. Node ships the same idea as events.once(emitter, name).",
    }),
    codeEx({
      slug: 'leak-warning',
      title: 'Detect listener leaks',
      prompt: code`
        Export \`createEmitter({ maxListeners })\` with \`on(name, fn)\` (returns unsubscribe), \`emit\`, and a \`warnings\` array property.
        When adding a listener makes the count for \`name\` **exceed** \`maxListeners\`, push \`'possible leak: <name> has <count> listeners'\` to \`warnings\`. Warn at most **once per event name**, as Node does.
      `,
      starter: 'export function createEmitter({ maxListeners }) {\n  // your code here\n}\n',
      solution: code`
        export function createEmitter({ maxListeners }) {
          const listeners = new Map();
          const warned = new Set();
          const warnings = [];
          return {
            warnings,
            on(name, fn) {
              if (!listeners.has(name)) listeners.set(name, []);
              const list = listeners.get(name);
              const entry = { fn };
              list.push(entry);
              if (list.length > maxListeners && !warned.has(name)) {
                warned.add(name);
                warnings.push('possible leak: ' + name + ' has ' + list.length + ' listeners');
              }
              return () => {
                const i = list.indexOf(entry);
                if (i !== -1) list.splice(i, 1);
              };
            },
            emit(name, ...args) {
              const list = [...(listeners.get(name) ?? [])];
              for (const entry of list) entry.fn(...args);
              return list.length > 0;
            },
          };
        }
      `,
      tests: [
        t('warns once when exceeding', "assert.equal(typeof mod.createEmitter, 'function', 'export createEmitter'); const e = mod.createEmitter({ maxListeners: 2 }); e.on('x', () => {}); e.on('x', () => {}); assert.deepStrictEqual(e.warnings, []); e.on('x', () => {}); e.on('x', () => {}); assert.deepStrictEqual(e.warnings, ['possible leak: x has 3 listeners']);"),
        t('per event name', "const e = mod.createEmitter({ maxListeners: 1 }); e.on('a', () => {}); e.on('a', () => {}); e.on('b', () => {}); e.on('b', () => {}); assert.deepStrictEqual(e.warnings, ['possible leak: a has 2 listeners', 'possible leak: b has 2 listeners']);"),
        t('unsubscribing keeps counts accurate', "const e = mod.createEmitter({ maxListeners: 2 }); for (let i = 0; i < 10; i++) { const off = e.on('req', () => {}); off(); } assert.deepStrictEqual(e.warnings, [], 'subscribe/unsubscribe cycles are not leaks'); let n = 0; e.on('req', () => n++); assert.equal(e.emit('req'), true); assert.equal(n, 1);"),
      ],
      hints: ['After pushing, compare list.length against maxListeners.', 'Remember which names already warned in a Set.'],
      skills: ['event-driven', 'closures'],
      explanation:
        'A count threshold cannot prove a leak, but it is a cheap and reliable signal: legitimate code rarely needs dozens of listeners on one event, while a per-request subscription without cleanup grows without bound. Warning once per name keeps the signal readable. The third test shows that correctly paired subscribe/unsubscribe never trips it.',
    }),
    codeEx({
      slug: 'subscribe-all',
      title: 'Subscribe to many, dispose once',
      prompt: code`
        Export \`subscribeAll(emitter, handlers)\`. \`emitter\` is a Node \`EventEmitter\` and \`handlers\` is an object like \`{ data: fn, end: fn }\`.
        Register every handler for its event name and return a single \`dispose()\` function that removes exactly those registrations. Listeners added by other code must stay. Calling \`dispose\` twice is safe.
      `,
      starter: 'export function subscribeAll(emitter, handlers) {\n  // your code here\n}\n',
      solution: code`
        export function subscribeAll(emitter, handlers) {
          const entries = Object.entries(handlers);
          for (const [name, fn] of entries) emitter.on(name, fn);
          let disposed = false;
          return () => {
            if (disposed) return;
            disposed = true;
            for (const [name, fn] of entries) emitter.off(name, fn);
          };
        }
      `,
      tests: [
        t('registers and disposes', "assert.equal(typeof mod.subscribeAll, 'function', 'export subscribeAll'); const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); const log = []; const dispose = mod.subscribeAll(e, { data: (d) => log.push('data:' + d), end: () => log.push('end') }); e.emit('data', 1); e.emit('end'); dispose(); e.emit('data', 2); assert.deepStrictEqual(log, ['data:1', 'end']); assert.equal(e.listenerCount('data'), 0);"),
        t('leaves other listeners alone', "const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); let other = 0; e.on('data', () => other++); const dispose = mod.subscribeAll(e, { data: () => {} }); dispose(); dispose(); e.emit('data'); assert.equal(other, 1); assert.equal(e.listenerCount('data'), 1);"),
        t("one function on two events is removed from both; dispose twice is safe", "const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); const seen = []; const fn = (x) => seen.push(x); const dispose = mod.subscribeAll(e, { a: fn, b: fn }); e.emit('a', 1); e.emit('b', 2); dispose(); dispose(); e.emit('a', 3); e.emit('b', 4); assert.deepStrictEqual(seen, [1, 2]); assert.equal(e.listenerCount('a') + e.listenerCount('b'), 0);"),
      ],
      hints: ['Object.entries gives [name, fn] pairs. Keep them for dispose.', 'Use a flag so the second dispose returns early.'],
      skills: ['event-driven', 'closures'],
      explanation:
        'Returning one disposer for a group of subscriptions makes ownership explicit: whoever called subscribeAll owns one handle to clean up. It is the same shape as a React effect cleanup or an AbortController, and it removes the chance of forgetting one of several off calls.',
    }),
    codeEx({
      slug: 'replay-emitter',
      title: 'Replay recent events to late subscribers',
      prompt: code`
        Export \`createReplayEmitter(limit)\` with \`on(name, fn)\` and \`emit(name, value)\`.
        The emitter remembers the last \`limit\` values emitted per event name. When \`on\` registers a listener, it first **synchronously replays** the remembered values for that name (oldest first), then delivers future emits as usual.
        \`emit\` returns the number of live listeners called.
      `,
      starter: 'export function createReplayEmitter(limit) {\n  // your code here\n}\n',
      solution: code`
        export function createReplayEmitter(limit) {
          const listeners = new Map();
          const history = new Map();
          return {
            on(name, fn) {
              for (const value of history.get(name) ?? []) fn(value);
              if (!listeners.has(name)) listeners.set(name, []);
              listeners.get(name).push(fn);
            },
            emit(name, value) {
              const past = history.get(name) ?? [];
              const next = [...past, value].slice(-limit);
              history.set(name, next);
              const list = [...(listeners.get(name) ?? [])];
              for (const fn of list) fn(value);
              return list.length;
            },
          };
        }
      `,
      tests: [
        t('late subscriber sees the last values', "assert.equal(typeof mod.createReplayEmitter, 'function', 'export createReplayEmitter'); const e = mod.createReplayEmitter(2); assert.equal(e.emit('price', 1), 0); e.emit('price', 2); e.emit('price', 3); const got = []; e.on('price', (v) => got.push(v)); assert.deepStrictEqual(got, [2, 3]); assert.equal(e.emit('price', 4), 1); assert.deepStrictEqual(got, [2, 3, 4]);"),
        t('history is per event', "const e = mod.createReplayEmitter(5); e.emit('a', 'x'); e.emit('b', 'y'); const got = []; e.on('a', (v) => got.push(v)); assert.deepStrictEqual(got, ['x']);"),
        t('no history replays nothing', "const e = mod.createReplayEmitter(3); const got = []; e.on('z', (v) => got.push(v)); assert.deepStrictEqual(got, []);"),
      ],
      hints: ['Keep a second Map of name -> recent values.', 'slice(-limit) keeps the newest limit entries.'],
      skills: ['event-driven', 'immutability'],
      explanation:
        "Plain emitters are fire-and-forget: a listener that subscribes a moment too late misses the event forever. A replay buffer fixes that for state-like events such as 'latest price' or 'current presence list'. This is the idea behind RxJS's ReplaySubject and retained messages in MQTT. The buffer limit keeps memory bounded.",
    }),
    codeEx({
      slug: 'once-any',
      title: 'Wait for the first of several events',
      prompt: code`
        Export \`onceAny(emitter, names)\` for a Node \`EventEmitter\`. Return a promise resolving to \`{ name, args }\` for whichever listed event fires first (\`args\` is the array of emitted arguments).
        After it resolves, **no** listeners added by \`onceAny\` may remain on any of the names.
      `,
      starter: 'export function onceAny(emitter, names) {\n  // your code here\n}\n',
      solution: code`
        export function onceAny(emitter, names) {
          return new Promise((resolve) => {
            const handlers = names.map((name) => {
              const handler = (...args) => {
                for (const [n, h] of handlers) emitter.off(n, h);
                resolve({ name, args });
              };
              return [name, handler];
            });
            for (const [n, h] of handlers) emitter.on(n, h);
          });
        }
      `,
      tests: [
        t('resolves with the first event', "assert.equal(typeof mod.onceAny, 'function', 'export onceAny'); const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); const p = mod.onceAny(e, ['done', 'cancel', 'timeout']); e.emit('cancel', 'user', 7); e.emit('done', 'late'); assert.deepStrictEqual(await p, { name: 'cancel', args: ['user', 7] });"),
        t('cleans up every name', "const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); const p = mod.onceAny(e, ['a', 'b', 'c']); e.emit('b'); await p; assert.deepStrictEqual(['a', 'b', 'c'].map((n) => e.listenerCount(n)), [0, 0, 0]);"),
        t("several arguments, and a later event changes nothing", "const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); const p = mod.onceAny(e, ['x', 'y', 'z']); e.emit('y', 1, 'two'); e.emit('x', 'late'); assert.deepStrictEqual(await p, { name: 'y', args: [1, 'two'] }); assert.equal(e.listenerCount('x') + e.listenerCount('y') + e.listenerCount('z'), 0);"),
      ],
      hints: ['Create one handler per name and keep them all in an array.', 'Whichever handler fires removes every handler before resolving.'],
      skills: ['event-driven', 'async-control-flow'],
      explanation:
        'This is Promise.race for events, with the cleanup that Promise.race cannot do for you. The losing listeners must be removed explicitly, or each call leaves stale closures on two or more event names.',
    }),
    codeEx({
      slug: 'scope-challenge',
      title: 'Challenge: leak-proof subscription scopes',
      difficulty: 3,
      prompt: code`
        Export \`createScope(emitter)\` for a Node \`EventEmitter\`. A scope tracks the subscriptions it creates so that a request or component can release them together.
        - \`scope.on(name, fn)\` and \`scope.once(name, fn)\` subscribe through the emitter and return an unsubscribe function for that one subscription.
        - \`scope.dispose()\` removes every subscription made by this scope that is still active. It is idempotent.
        - After disposal, \`scope.on\` and \`scope.once\` throw \`Error('scope disposed')\`.
        - \`scope.size\` (a getter) reports how many subscriptions are currently active. A \`once\` that already fired, or a subscription unsubscribed individually, no longer counts.
        Listeners registered directly on the emitter by other code must never be touched.
      `,
      starter: 'export function createScope(emitter) {\n  // your code here\n}\n',
      solution: code`
        export function createScope(emitter) {
          const active = new Set();
          let disposed = false;
          const track = (name, fn, once) => {
            if (disposed) throw new Error('scope disposed');
            const sub = { name, listener: null };
            const remove = () => {
              if (!active.has(sub)) return;
              active.delete(sub);
              emitter.off(name, sub.listener);
            };
            sub.listener = once
              ? (...args) => {
                  remove();
                  fn(...args);
                }
              : fn;
            active.add(sub);
            emitter.on(name, sub.listener);
            return remove;
          };
          return {
            on: (name, fn) => track(name, fn, false),
            once: (name, fn) => track(name, fn, true),
            dispose() {
              disposed = true;
              for (const sub of [...active]) {
                active.delete(sub);
                emitter.off(sub.name, sub.listener);
              }
            },
            get size() {
              return active.size;
            },
          };
        }
      `,
      tests: [
        t('dispose removes scope listeners only', "assert.equal(typeof mod.createScope, 'function', 'export createScope'); const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); e.on('msg', () => {}); const s = mod.createScope(e); s.on('msg', () => {}); s.on('close', () => {}); assert.equal(e.listenerCount('msg'), 2); s.dispose(); assert.equal(e.listenerCount('msg'), 1); assert.equal(e.listenerCount('close'), 0);"),
        t('size tracks once firing and individual unsubscribe', "const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); const s = mod.createScope(e); let n = 0; s.once('a', () => n++); const off = s.on('b', () => {}); s.on('c', () => {}); assert.equal(s.size, 3); e.emit('a'); e.emit('a'); assert.equal(n, 1); assert.equal(s.size, 2); off(); off(); assert.equal(s.size, 1); assert.equal(e.listenerCount('b'), 0);"),
        t('disposed scope refuses new subscriptions and is idempotent', "const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); const s = mod.createScope(e); s.on('x', () => {}); s.dispose(); s.dispose(); assert.equal(s.size, 0); assert.throws(() => s.on('x', () => {}), { message: 'scope disposed' }); assert.throws(() => s.once('x', () => {}), { message: 'scope disposed' }); assert.equal(e.listenerCount('x'), 0);"),
        t('same fn in scope and outside', "const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); const log = []; const f = (v) => log.push(v); e.on('x', f); const s = mod.createScope(e); s.on('x', f); e.emit('x', 1); s.dispose(); e.emit('x', 2); assert.deepStrictEqual(log, [1, 1, 2]);"),
        t('unsubscribed once does not fire and dispose after is safe', "const { EventEmitter } = await import('node:events'); const e = new EventEmitter(); const s = mod.createScope(e); let n = 0; const off = s.once('y', () => n++); off(); e.emit('y'); s.dispose(); assert.equal(n, 0); assert.equal(e.listenerCount('y'), 0);"),
      ],
      hints: [
        'Track each subscription as an object in a Set: { name, listener }.',
        'For once, register a wrapper that removes its own subscription record before calling fn.',
        'One remove() per subscription that checks Set membership makes individual unsubscribe, once-firing and dispose all agree.',
      ],
      skills: ['event-driven', 'closures'],
      explanation:
        "A scope turns many small cleanup duties into one, which is how real frameworks avoid leaks: AbortSignal-based listeners, React effect cleanups and RxJS subscriptions all work this way. Using a Set of subscription records, rather than names or functions, means a function registered both inside and outside the scope is removed only once. It also means a once that already fired is not removed a second time.",
    }),
    codeEx({
      slug: 'wait-for-either',
      title: 'Wait for success, failure or timeout',
      reviewOf: `${C}/errors-and-leaks/scope-challenge`,
      prompt: code`
        Export \`waitForEither(emitter, okEvent, failEvent, { timeoutMs, scheduler })\`. \`emitter\` is a Node \`EventEmitter\`. \`scheduler.setTimeout(fn, ms)\` is a **fake** scheduler that returns a cancel function. No real timers are used.
        Return a promise resolving to exactly one of:
        - \`{ ok: true, value }\` when \`okEvent\` fires first (value is its first argument)
        - \`{ ok: false, error }\` when \`failEvent\` fires first (error is its first argument)
        - \`{ ok: false, error: 'timeout' }\` when the scheduled timeout fires first
        Whatever happens first, remove both listeners **and** cancel the timeout, so nothing else is left behind.
      `,
      starter: 'export function waitForEither(emitter, okEvent, failEvent, { timeoutMs, scheduler }) {\n  // your code here\n}\n',
      solution: code`
        export function waitForEither(emitter, okEvent, failEvent, { timeoutMs, scheduler }) {
          return new Promise((resolve) => {
            let cancelTimer = () => {};
            const finish = (result) => {
              emitter.off(okEvent, onOk);
              emitter.off(failEvent, onFail);
              cancelTimer();
              resolve(result);
            };
            const onOk = (value) => finish({ ok: true, value });
            const onFail = (error) => finish({ ok: false, error });
            emitter.on(okEvent, onOk);
            emitter.on(failEvent, onFail);
            cancelTimer = scheduler.setTimeout(() => finish({ ok: false, error: 'timeout' }), timeoutMs);
          });
        }
      `,
      tests: [
        t('ok wins, timer cancelled', "assert.equal(typeof mod.waitForEither, 'function', 'export waitForEither'); const { EventEmitter } = await import('node:events'); const timers = []; const scheduler = { setTimeout(fn, ms) { const t = { fn, ms, cancelled: false }; timers.push(t); return () => { t.cancelled = true; }; } }; const e = new EventEmitter(); const p = mod.waitForEither(e, 'connected', 'failed', { timeoutMs: 500, scheduler }); assert.equal(timers.length, 1); assert.equal(timers[0].ms, 500); e.emit('connected', 'sock-1'); assert.deepStrictEqual(await p, { ok: true, value: 'sock-1' }); assert.equal(timers[0].cancelled, true, 'cancel the timer'); assert.equal(e.listenerCount('connected') + e.listenerCount('failed'), 0);"),
        t('failure wins', "const { EventEmitter } = await import('node:events'); const scheduler = { setTimeout() { return () => {}; } }; const e = new EventEmitter(); const p = mod.waitForEither(e, 'connected', 'failed', { timeoutMs: 10, scheduler }); e.emit('failed', 'refused'); e.emit('connected', 'late'); assert.deepStrictEqual(await p, { ok: false, error: 'refused' }); assert.equal(e.listenerCount('connected') + e.listenerCount('failed'), 0);"),
        t('timeout wins and removes listeners', "const { EventEmitter } = await import('node:events'); let fire; const scheduler = { setTimeout(fn) { fire = fn; return () => {}; } }; const e = new EventEmitter(); const p = mod.waitForEither(e, 'connected', 'failed', { timeoutMs: 10, scheduler }); fire(); assert.deepStrictEqual(await p, { ok: false, error: 'timeout' }); assert.equal(e.listenerCount('connected') + e.listenerCount('failed'), 0);"),
      ],
      hints: ['Funnel all three outcomes through one finish(result) function.', 'finish removes both listeners and calls the cancel function returned by scheduler.setTimeout.'],
      skills: ['event-driven', 'async-control-flow'],
      explanation:
        'This review applies the scope idea (release everything you acquired, whichever way the operation ends) to a three-way race. Funnelling every outcome through finish guarantees symmetric cleanup. Injecting the scheduler keeps the test deterministic: it decides exactly when the timeout fires instead of sleeping.',
    }),
  ]
);

export default module_('emitters', 'Event Emitters', [emitterBasics, errorsAndLeaks]);
