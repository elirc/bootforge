// Wave 17: refs and custom hooks with the REAL react + react-dom/client. Tests mount components into the tiny
// fake DOM from _dom.mjs (test infrastructure only), so state updates, effects, cleanups and clicks are real React 18.
import { lesson, module_, codeEx, quiz, fillEx, spotEx, code } from '../_lib.mjs';
import { DOM_PRELUDE } from './_dom.mjs';

const C = 'react-state/real-hooks';
const t = (name, body) => ({ name, code: body });
const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;
const CLOCK = `
const clock = { timers: new Map(), next: 0, sets: [], clears: [],
  setInterval(fn, ms) { const id = ++this.next; this.timers.set(id, fn); this.sets.push(ms); return id; },
  clearInterval(id) { this.clears.push(id); this.timers.delete(id); } };
const tick = () => act(() => { for (const fn of [...clock.timers.values()]) fn(); });
`;
const REAL = `\n\n*(These exercises use the real \`react\` package. Write plain JavaScript with \`React.createElement\` (no JSX). The tests mount your components with the real \`react-dom/client\` into a small fake DOM and click buttons by their text, so state updates, effects and cleanups run exactly as React runs them.)*`;

// ---------------------------------------------------------------- Lesson 1: useRef
const refs = lesson('use-ref', 'useRef: Values That Survive Renders', `
## A box React keeps for you

Every render calls your component function again, so a plain \`let\` variable starts over each time. \`useRef(initial)\` returns the **same object** on every render of that component: \`{ current: initial }\`. You can read and write \`ref.current\` freely, and **changing it does not re-render**.

Use a ref for values the screen does not show but the component must remember: a timer id, the previous value of a prop, the latest callback, a DOM node (\`ref\` attribute).

~~~js
function Stopwatch({ clock }) {
  const [seconds, setSeconds] = useState(0);      // 1. shown on screen: state
  const id = useRef(null);                          // 2. not shown: a ref
  const start = () => {
    if (id.current !== null) return;                // 3. already running
    id.current = clock.setInterval(() => setSeconds((s) => s + 1), 1000);
  };
  const stop = () => { clock.clearInterval(id.current); id.current = null; };
  useEffect(() => () => { if (id.current !== null) clock.clearInterval(id.current); }, [clock]); // 4.
  return h('div', null, h('span', null, 'Elapsed: ' + seconds + ' s'),
    h('button', { onClick: start }, 'Start'), h('button', { onClick: stop }, 'Stop'));
}
~~~

Line 1 is state because the number is on screen. Line 2 holds the interval id: a re-render must not lose it, and changing it should not cause one. Line 3 reads the ref to refuse a second interval. Line 4's cleanup clears a running interval when the component unmounts.

### State or ref?

- The value appears in the output, or a change should update the screen: **state**.
- The value is bookkeeping that event handlers and effects read later: **ref**.

### Common mistakes

- A \`let timerId\` inside the component: the next render has a fresh \`undefined\`, so Stop cannot clear the interval.
- Showing \`ref.current\` on screen and wondering why it does not update.
- Writing \`ref.current = value\` during render to "remember" something; React may render without committing. Write refs in effects and handlers.
`, [
  quiz({
    slug: 'quiz-ref-no-rerender',
    prompt: 'A click handler runs `countRef.current += 1`, and the component renders `countRef.current`. What does the user see after three clicks?',
    options: [
      'The old number: changing a ref does not re-render the component',
      'The new number, 3, because React watches every ref object it creates',
      'An error, because ref.current is read-only after the first render',
      'The new number, but only after React re-runs the ref initializer',
    ],
    answer: 0,
    explanation: 'A ref is a plain mutable object that React hands back unchanged on every render. Writing to it is invisible to React, so nothing schedules a render, and the screen keeps showing what the last render produced. A number the user should see belongs in state.',
    skills: ['state-management'],
  }),
  quiz({
    slug: 'quiz-ref-vs-state',
    difficulty: 2,
    prompt: 'Which of these belongs in a ref rather than in state?',
    options: [
      'The id of a running interval that the Stop button must clear',
      'The search text that the input box shows as the user types',
      'The list of todos rendered below the input on the same page',
      'Whether the dropdown menu is currently open and shown on screen',
    ],
    answer: 0,
    explanation: 'The interval id is never rendered; only the Stop handler and the unmount cleanup read it, so a ref is the right home and changing it should not re-render. The other three are all visible on screen, so they must be state, or the UI would not update when they change.',
    skills: ['state-management'],
  }),
  codeEx({
    slug: 'stopwatch-ref',
    title: 'A stopwatch that remembers its interval',
    difficulty: 2,
    prompt:
      'Export `Stopwatch({ clock })`. `clock` is `{ setInterval(fn, ms) => id, clearInterval(id) }`, injected so tests control time. Render `div` > `span` with the text `Elapsed: <n> s`, a `button` "Start" and a `button` "Stop".\n\n' +
      '- Start: begins one interval of 1000 ms that adds 1 to the seconds. Clicking Start while running does nothing (never two intervals).\n' +
      '- Stop: clears that interval; Start then works again and keeps counting from the current number.\n' +
      '- Unmounting while running clears the interval.\n\n' +
      'Keep the interval id in a `useRef`.' + REAL,
    starter: "import React, { useState, useRef, useEffect } from 'react';\nconst h = React.createElement;\n\nexport function Stopwatch({ clock }) {\n  // your code here\n}\n",
    solution: code`
      import React, { useState, useRef, useEffect } from 'react';
      const h = React.createElement;

      export function Stopwatch({ clock }) {
        const [seconds, setSeconds] = useState(0);
        const id = useRef(null);
        const start = () => {
          if (id.current !== null) return;
          id.current = clock.setInterval(() => setSeconds((s) => s + 1), 1000);
        };
        const stop = () => {
          if (id.current === null) return;
          clock.clearInterval(id.current);
          id.current = null;
        };
        useEffect(() => () => {
          if (id.current !== null) clock.clearInterval(id.current);
        }, [clock]);
        return h('div', null,
          h('span', null, 'Elapsed: ' + seconds + ' s'),
          h('button', { onClick: start }, 'Start'),
          h('button', { onClick: stop }, 'Stop'));
      }
    `,
    tests: [
      t('Start counts once per tick', has('Stopwatch') + DOM_PRELUDE + CLOCK + "const m = mount(React.createElement(mod.Stopwatch, { clock }));\nassert.ok(m.text().startsWith('Elapsed: 0 s'));\nm.click('Start');\nassert.deepStrictEqual(clock.sets, [1000]);\ntick(); tick();\nassert.ok(m.text().startsWith('Elapsed: 2 s'), m.text());\nm.unmount();"),
      t('Start twice still runs one interval', DOM_PRELUDE + CLOCK + "const m = mount(React.createElement(mod.Stopwatch, { clock }));\nm.click('Start'); m.click('Start');\nassert.equal(clock.sets.length, 1, 'a second Start must not start another interval');\ntick();\nassert.ok(m.text().startsWith('Elapsed: 1 s'), m.text());\nm.unmount();"),
      t('Stop clears the same interval, and Start resumes', DOM_PRELUDE + CLOCK + "const m = mount(React.createElement(mod.Stopwatch, { clock }));\nm.click('Start'); tick();\nm.click('Stop');\nassert.deepStrictEqual(clock.clears, [1], 'Stop must clear interval id 1');\ntick();\nassert.ok(m.text().startsWith('Elapsed: 1 s'));\nm.click('Start'); tick();\nassert.ok(m.text().startsWith('Elapsed: 2 s'), m.text());\nassert.equal(clock.timers.size, 1);\nm.unmount();"),
      t('unmounting while running clears the interval', DOM_PRELUDE + CLOCK + "const m = mount(React.createElement(mod.Stopwatch, { clock }));\nm.click('Start');\nm.unmount();\nassert.equal(clock.timers.size, 0, 'the interval kept running after unmount');"),
    ],
    hints: [
      'The seconds are on screen, so they are state; the interval id is not, so it lives in useRef(null).',
      'Start returns early when id.current is not null; Stop clears id.current and sets it back to null.',
      'An effect with an empty-ish dependency list ([clock]) can return a cleanup that clears id.current on unmount.',
    ],
    explanation: 'A `let` variable would be recreated by the re-render that each tick causes, so Stop would try to clear `undefined` while the real interval kept running. The ref is one object for the component\'s whole life, which is exactly the lifetime of the interval id. The updater form `setSeconds((s) => s + 1)` matters too: the interval callback was created once, so it must not read a stale `seconds`.',
    skills: ['state-management'],
  }),
  codeEx({
    slug: 'use-previous',
    title: 'usePrevious: remember the last render',
    difficulty: 2,
    prompt:
      'Export a custom hook `usePrevious(value)` that returns the `value` it was given on the **previous** render, and `undefined` on the first render. It must not cause any extra render. Use `useRef` and `useEffect`.' + REAL,
    starter: "import { useRef, useEffect } from 'react';\n\nexport function usePrevious(value) {\n  // your code here\n}\n",
    solution: code`
      import { useRef, useEffect } from 'react';

      export function usePrevious(value) {
        const ref = useRef(undefined);
        useEffect(() => {
          ref.current = value;
        });
        return ref.current;
      }
    `,
    tests: [
      t('first render undefined, then the value from one render ago', has('usePrevious') + DOM_PRELUDE + "function Demo() {\n  const [n, setN] = React.useState(0);\n  const prev = mod.usePrevious(n);\n  return React.createElement('button', { onClick: () => setN(n + 1) }, 'now ' + n + ' before ' + String(prev));\n}\nconst m = mount(React.createElement(Demo));\nassert.equal(m.text(), 'now 0 before undefined');\nm.click('now 0 before undefined');\nassert.equal(m.text(), 'now 1 before 0');\nm.click('now 1 before 0');\nassert.equal(m.text(), 'now 2 before 1');\nm.unmount();"),
      t('no extra renders', DOM_PRELUDE + "let renders = 0;\nfunction Demo() {\n  renders++;\n  const [n, setN] = React.useState(10);\n  mod.usePrevious(n);\n  return React.createElement('button', { onClick: () => setN(n + 5) }, 'n ' + n);\n}\nconst m = mount(React.createElement(Demo));\nconst afterMount = renders;\nm.click('n 10');\nassert.equal(renders, afterMount + 1, 'one click should cause exactly one render');\nm.unmount();"),
      t('an unrelated re-render makes previous equal the current value', DOM_PRELUDE + "function Demo() {\n  const [n, setN] = React.useState(1);\n  const [other, setOther] = React.useState(0);\n  const prev = mod.usePrevious(n);\n  return React.createElement('div', null,\n    React.createElement('button', { onClick: () => setN(n * 2) }, 'double'),\n    React.createElement('button', { onClick: () => setOther(other + 1) }, 'other'),\n    React.createElement('span', null, 'n=' + n + ' prev=' + String(prev)));\n}\nconst m = mount(React.createElement(Demo));\nm.click('double');\nassert.ok(m.text().endsWith('n=2 prev=1'), m.text());\nm.click('other');\nassert.ok(m.text().endsWith('n=2 prev=2'), m.text());\nm.unmount();"),
    ],
    hints: [
      'Return what the ref held before this render, and update it only after the render is committed.',
      'const ref = useRef(undefined); useEffect(() => { ref.current = value; }); return ref.current;',
    ],
    explanation: 'During render, `ref.current` still holds the value saved after the previous commit, so returning it gives "one render ago". The effect (with no dependency array) runs after every commit and saves the current value for next time. Writing the ref during render would return the current value, and storing the previous value in state would cost an extra render each time.',
    skills: ['state-management'],
  }),
  fillEx({
    slug: 'fill-ref-current',
    title: 'Keep a timer id in a ref',
    difficulty: 1,
    prompt: 'Complete the component so the interval id survives re-renders, and the cleanup clears it.',
    template: "const timer = ___(null);\nuseEffect(() => {\n  timer.___ = setInterval(poll, 5000);\n  return () => clearInterval(timer.current);\n}, []);",
    blanks: [['useRef', 'React.useRef'], ['current']],
    hints: ['A ref is an object with a single property.'],
    explanation: '`useRef(null)` returns the same `{ current: null }` object on every render; the effect stores the id in `current`, and the cleanup reads it back. A plain variable declared in the component body would be a new one on every render.',
    skills: ['state-management'],
  }),
  spotEx({
    slug: 'spot-let-timer',
    title: 'Spot the bug: Stop does nothing',
    difficulty: 2,
    prompt: 'Clicking Start begins counting, but Stop never stops it: the seconds keep going up. Which line causes it?',
    code: code`
      function Ticker() {
        const [n, setN] = useState(0);
        let timerId = null;
        const start = () => { timerId = setInterval(() => setN((x) => x + 1), 1000); };
        const stop = () => clearInterval(timerId);
        return h('div', null, h('span', null, n), h('button', { onClick: start }, 'Start'), h('button', { onClick: stop }, 'Stop'));
      }
    `,
    bugLines: [3],
    hints: ['What is timerId on the render after the first tick?'],
    explanation: 'Line 3 creates a fresh `timerId = null` on every render. The first tick re-renders, so the Stop handler from that render sees `null` and clears nothing. `const timerId = useRef(null)`, with `timerId.current` in the handlers, keeps one id for the component\'s life.',
    skills: ['state-management'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: custom hooks
const custom = lesson('custom-hooks', 'Custom Hooks', `
## Share logic, not state

A **custom hook** is a function whose name starts with \`use\` and that calls other hooks. It lets several components reuse stateful logic. Each component that calls it gets **its own** state: hooks share the logic, never the values.

~~~js
function useToggle(initial = false) {
  const [on, setOn] = useState(initial);
  const toggle = useCallback(() => setOn((v) => !v), []); // 1. stable, updater form
  return [on, toggle];                                     // 2. any shape you like
}

function Settings() {
  const [dark, toggleDark] = useToggle();      // 3. independent state...
  const [beta, toggleBeta] = useToggle(true);  // ...for each call
}
~~~

Line 1 uses \`useCallback\` so \`toggle\` is the same function on every render, which keeps memoized children and effect dependencies stable, and it uses the updater form so two toggles in one event flip twice. Line 2 returns a tuple, like \`useState\`. Line 3 shows two calls in one component: two separate pieces of state.

### Rules of hooks

React matches hook calls to their stored state **by call order**. So hooks are called only at the top level of a component or another hook: never inside a condition, a loop or a nested function, and never after an early \`return\`. The \`use\` prefix is how the linter (and readers) know these rules apply.

### The latest-callback pattern

An interval set up once captures the callback from that first render, with its old state. Save the newest callback in a ref after every render, and let the interval call \`saved.current()\`. The interval then restarts only when its delay changes.

### Common mistakes

- Calling a hook inside \`if\`: the next render calls a different number of hooks and React mixes up their state.
- Expecting two components using the same hook to share data; for that, lift state up or use context.
- An effect that starts a request without ignoring stale responses.
`, [
  quiz({
    slug: 'quiz-hooks-share-state',
    prompt: 'Two components on the same page both call `useToggle()`. One user clicks the toggle in the first component. What happens to the second?',
    options: [
      'Nothing: every call to a custom hook has its own state',
      'It flips too, because both calls share the hook state',
      'It flips on its next render, when React syncs the hooks',
      'React throws, since one hook cannot run in two places',
    ],
    answer: 0,
    explanation: 'A custom hook is a function that runs inside each component that calls it, and the `useState` inside it belongs to that component. Hooks reuse logic; they do not create shared storage. To share a value, lift the state to a common parent or put it in context.',
    skills: ['state-management'],
  }),
  codeEx({
    slug: 'use-toggle',
    title: 'useToggle with a stable toggle',
    difficulty: 2,
    prompt:
      'Export `useToggle(initial = false)` returning `[on, toggle]`. `toggle()` flips the value. It must:\n\n' +
      '- give each call its own state;\n' +
      '- be the **same function** on every render (use `useCallback`);\n' +
      '- flip twice when called twice in one event handler (use the updater form).' + REAL,
    starter: "import { useState, useCallback } from 'react';\n\nexport function useToggle(initial = false) {\n  // your code here\n}\n",
    solution: code`
      import { useState, useCallback } from 'react';

      export function useToggle(initial = false) {
        const [on, setOn] = useState(initial);
        const toggle = useCallback(() => setOn((v) => !v), []);
        return [on, toggle];
      }
    `,
    tests: [
      t('two calls, two independent values', has('useToggle') + DOM_PRELUDE + "function Demo() {\n  const [a, toggleA] = mod.useToggle();\n  const [b, toggleB] = mod.useToggle(true);\n  return React.createElement('div', null,\n    React.createElement('button', { onClick: toggleA }, 'A:' + a),\n    React.createElement('button', { onClick: toggleB }, 'B:' + b));\n}\nconst m = mount(React.createElement(Demo));\nassert.equal(m.text(), 'A:falseB:true');\nm.click('A:false');\nassert.equal(m.text(), 'A:trueB:true');\nm.click('B:true');\nassert.equal(m.text(), 'A:trueB:false');\nm.unmount();"),
      t('toggle is the same function on every render', DOM_PRELUDE + "const seen = [];\nfunction Demo() {\n  const [on, toggle] = mod.useToggle();\n  seen.push(toggle);\n  return React.createElement('button', { onClick: toggle }, on ? 'on' : 'off');\n}\nconst m = mount(React.createElement(Demo));\nm.click('off'); m.click('on'); m.click('off');\nassert.ok(seen.length >= 4);\nassert.ok(seen.every((f) => f === seen[0]), 'wrap toggle in useCallback so its identity is stable');\nm.unmount();"),
      t('two toggles in one handler flip twice', DOM_PRELUDE + "function Demo() {\n  const [on, toggle] = mod.useToggle(false);\n  return React.createElement('button', { onClick: () => { toggle(); toggle(); } }, on ? 'on' : 'off');\n}\nconst m = mount(React.createElement(Demo));\nm.click('off');\nassert.equal(m.text(), 'off', 'two flips should land back on off');\nm.unmount();"),
    ],
    hints: [
      'Inside the hook: one useState for the value, one useCallback for the toggle, and return them as an array.',
      'useCallback(() => setOn((v) => !v), []) is stable (empty deps) and correct even when called twice, because it never reads on.',
    ],
    explanation: 'Because the toggle never reads `on` (it uses the updater form), its closure needs no dependencies, so `useCallback(..., [])` can keep it stable forever. With `setOn(!on)` the two calls in one handler would both read the same `on` and set the same value. Stable callbacks matter when they are passed to memoized children or listed in effect dependencies.',
    reviewOf: `${C}/custom-hooks/use-interval`,
    skills: ['state-management', 'closures'],
  }),
  codeEx({
    slug: 'use-resource',
    title: 'useResource: fetch in an effect, ignore stale answers',
    difficulty: 2,
    prompt:
      'Export `useResource(load, id)`. `load(id)` returns a promise. The hook returns one of `{ status: \'loading\' }`, `{ status: \'success\', data }` or `{ status: \'error\', error }` (where `error` is the rejection\'s `message`).\n\n' +
      '- On mount and whenever `id` (or `load`) changes: set `{ status: \'loading\' }` and call `load(id)` once.\n' +
      '- When the promise settles, store success or error, **unless** `id` changed or the component unmounted in the meantime: then ignore it (a flag set in the effect cleanup).' + REAL,
    starter: "import { useState, useEffect } from 'react';\n\nexport function useResource(load, id) {\n  // your code here\n}\n",
    solution: code`
      import { useState, useEffect } from 'react';

      export function useResource(load, id) {
        const [state, setState] = useState({ status: 'loading' });
        useEffect(() => {
          let ignore = false;
          setState({ status: 'loading' });
          load(id).then(
            (data) => { if (!ignore) setState({ status: 'success', data }); },
            (err) => { if (!ignore) setState({ status: 'error', error: err.message }); },
          );
          return () => { ignore = true; };
        }, [load, id]);
        return state;
      }
    `,
    tests: [
      t('loading, then success', has('useResource') + DOM_PRELUDE + "const pending = new Map(); const calls = [];\nconst load = (id) => { calls.push(id); return new Promise((res, rej) => pending.set(id, { res, rej })); };\nfunction Demo({ id }) { const s = mod.useResource(load, id); return React.createElement('span', null, s.status + (s.data !== undefined ? ':' + s.data : '') + (s.error !== undefined ? ':' + s.error : '')); }\nconst m = mount(React.createElement(Demo, { id: 'a' }));\nassert.equal(m.text(), 'loading');\nawait act(async () => { pending.get('a').res('A'); });\nassert.equal(m.text(), 'success:A');\nassert.deepStrictEqual(calls, ['a']);\nm.unmount();"),
      t('a stale response is ignored after the id changes', DOM_PRELUDE + "const pending = new Map();\nconst load = (id) => new Promise((res, rej) => pending.set(id, { res, rej }));\nfunction Demo({ id }) { const s = mod.useResource(load, id); return React.createElement('span', null, s.status + (s.data !== undefined ? ':' + s.data : '')); }\nconst m = mount(React.createElement(Demo, { id: 'a' }));\nm.rerender(React.createElement(Demo, { id: 'b' }));\nawait act(async () => { pending.get('a').res('A-late'); });\nassert.equal(m.text(), 'loading', 'the answer for a arrived after switching to b and must be ignored');\nawait act(async () => { pending.get('b').res('B'); });\nassert.equal(m.text(), 'success:B');\nm.rerender(React.createElement(Demo, { id: 'c' }));\nassert.equal(m.text(), 'loading', 'a new id starts loading again');\nm.unmount();"),
      t('a rejection shows its message', DOM_PRELUDE + "const pending = new Map();\nconst load = (id) => new Promise((res, rej) => pending.set(id, { res, rej }));\nfunction Demo({ id }) { const s = mod.useResource(load, id); return React.createElement('span', null, s.status + (s.error !== undefined ? ':' + s.error : '')); }\nconst m = mount(React.createElement(Demo, { id: 'x' }));\nawait act(async () => { pending.get('x').rej(new Error('HTTP 503')); });\nassert.equal(m.text(), 'error:HTTP 503');\nm.unmount();"),
    ],
    hints: [
      'Everything happens in one useEffect with [load, id]: set loading, start the request, and return a cleanup.',
      'Declare let ignore = false inside the effect; the cleanup sets it to true, and both .then callbacks check it before calling setState.',
    ],
    explanation: 'Each run of the effect gets its own `ignore` variable, and React runs the previous cleanup before the next effect, so a response for an old id finds its flag already set. This is the same race guard as the request-id counter earlier in the course, expressed with the effect lifecycle. Production code often also aborts the request with an `AbortController` in the cleanup.',
    skills: ['state-management', 'async-control-flow'],
  }),
  codeEx({
    slug: 'use-interval',
    title: 'Challenge: useInterval with the latest callback',
    difficulty: 3,
    prompt:
      'Export `useInterval(callback, ms, clock = globalThis)`. `clock` provides `setInterval(fn, ms)` and `clearInterval(id)` (tests pass a fake).\n\n' +
      '- While `ms` is a number, run an interval of `ms` that calls the **latest** `callback` passed to the hook (the one from the most recent render).\n' +
      '- Changing only `callback` must **not** restart the interval. Changing `ms` clears the old interval and starts a new one; `ms === null` pauses (no interval).\n' +
      '- Unmounting clears the interval.\n\n' +
      'The tests call it as `useInterval(() => setN(n + 1), ms, clock)`, which only counts up if the interval always calls the newest callback.' + REAL,
    starter: "import { useRef, useEffect } from 'react';\n\nexport function useInterval(callback, ms, clock = globalThis) {\n  // your code here\n}\n",
    solution: code`
      import { useRef, useEffect } from 'react';

      export function useInterval(callback, ms, clock = globalThis) {
        const saved = useRef(callback);
        useEffect(() => {
          saved.current = callback;
        });
        useEffect(() => {
          if (ms === null) return undefined;
          const id = clock.setInterval(() => saved.current(), ms);
          return () => clock.clearInterval(id);
        }, [ms, clock]);
      }
    `,
    tests: [
      t('counts up with a fresh callback each tick, without restarting', has('useInterval') + DOM_PRELUDE + CLOCK + "function Demo({ ms }) { const [n, setN] = React.useState(0); mod.useInterval(() => setN(n + 1), ms, clock); return React.createElement('span', null, 'n=' + n); }\nconst m = mount(React.createElement(Demo, { ms: 1000 }));\ntick(); tick(); tick();\nassert.equal(m.text(), 'n=3', 'the interval must call the newest callback');\nassert.deepStrictEqual(clock.sets, [1000], 'a new callback must not restart the interval');\nassert.deepStrictEqual(clock.clears, []);\nm.unmount();"),
      t('changing ms restarts; null pauses', DOM_PRELUDE + CLOCK + "function Demo({ ms }) { const [n, setN] = React.useState(0); mod.useInterval(() => setN(n + 1), ms, clock); return React.createElement('span', null, 'n=' + n); }\nconst m = mount(React.createElement(Demo, { ms: 1000 }));\nm.rerender(React.createElement(Demo, { ms: 500 }));\nassert.deepStrictEqual(clock.sets, [1000, 500]);\nassert.deepStrictEqual(clock.clears, [1]);\nm.rerender(React.createElement(Demo, { ms: null }));\nassert.equal(clock.timers.size, 0, 'ms null means no interval');\ntick();\nassert.equal(m.text(), 'n=0');\nm.rerender(React.createElement(Demo, { ms: 200 }));\ntick();\nassert.equal(m.text(), 'n=1');\nm.unmount();"),
      t('unmount clears the interval', DOM_PRELUDE + CLOCK + "function Demo() { mod.useInterval(() => {}, 1000, clock); return null; }\nconst m = mount(React.createElement(Demo));\nassert.equal(clock.timers.size, 1);\nm.unmount();\nassert.equal(clock.timers.size, 0);"),
    ],
    hints: [
      'Two effects: one keeps a ref pointing at the newest callback, the other owns the interval.',
      'The interval effect depends on [ms, clock] only, and its interval calls saved.current() rather than callback.',
      'Return early (no interval) when ms is null; otherwise return () => clock.clearInterval(id).',
    ],
    explanation: 'An interval created on the first render keeps the closure from that render forever, so `setN(n + 1)` would keep setting 1. Saving the newest callback in a ref after every render, and calling `saved.current()` from a long-lived interval, separates "what to do" (changes every render) from "how often" (changes rarely). Listing `callback` in the interval effect\'s dependencies would also work, but it restarts the timer on every render, which resets its phase.',
    skills: ['closures', 'state-management'],
  }),
  fillEx({
    slug: 'fill-rules-of-hooks',
    title: 'The rules of hooks',
    difficulty: 1,
    mode: 'text',
    prompt: 'Complete the rules React relies on.',
    template: 'React matches each hook call to its stored state by the ___ of the calls, so hooks may only be called at the top level of a component or another hook, never inside a condition or a ___. A custom hook is a function whose name starts with ___.',
    blanks: [['order', 'call order'], ['loop', 'for loop'], ['use']],
    hints: ['React stores no names for hooks, only a list.'],
    explanation: 'Hook state is a list per component, matched by position. A conditional or looped call changes the positions between renders and React hands the wrong state to the wrong hook. The `use` prefix tells the linter which functions to check.',
    skills: ['state-management'],
  }),
  spotEx({
    slug: 'spot-conditional-hook',
    title: 'Spot the bug: the hook behind an if',
    difficulty: 2,
    prompt: 'The profile page crashes with "Rendered more hooks than during the previous render" as soon as the user logs in. Which line breaks the rules of hooks?',
    code: code`
      function Profile({ user }) {
        const [tab, setTab] = useState('posts');
        if (user) {
          const [draft, setDraft] = useState('');
        }
        return h(Tabs, { tab, onChange: setTab });
      }
    `,
    bugLines: [4],
    hints: ['How many hooks run before login, and how many after?'],
    explanation: 'Line 4 calls `useState` only when `user` is set, so the number and order of hook calls changes between renders. Move the call to the top level (`const [draft, setDraft] = useState(\'\')` before the `if`) and use `user` inside the render instead.',
    skills: ['state-management'],
  }),
]);

export default module_('real-hooks', 'Real React: Refs and Custom Hooks', [refs, custom]);
