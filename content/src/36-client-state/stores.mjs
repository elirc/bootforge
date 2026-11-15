import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';

const C = 'client-state/stores';

// Test-side reference store and applyMiddleware, used by middleware exercises.
const STORE_PRE = `
const makeStore = (reducer, initial) => {
  let state = initial; const ls = new Set();
  return { getState: () => state, dispatch(a) { state = reducer(state, a); for (const l of [...ls]) l(); return a; }, subscribe(l) { ls.add(l); return () => ls.delete(l); } };
};
const withMiddleware = (store, ...mws) => {
  let dispatch = () => { throw new Error('dispatching while constructing'); };
  const api = { getState: store.getState, dispatch: (a) => dispatch(a) };
  dispatch = mws.map((m) => m(api)).reduceRight((next, mw) => mw(next), store.dispatch);
  return { ...store, dispatch };
};
const counter = (s = 0, a) => (a.type === 'inc' ? s + (a.by ?? 1) : a.type === 'reset' ? 0 : s);
`;

// ---------------------------------------------------------------- Lesson 1

const miniStore = lesson('mini-store', 'Build a Mini Store', `
## A store is three functions and a variable

Shared client state needs one owner that any component can read and update. A **store** is that owner. Libraries such as Redux and Zustand differ in style, but the core is small enough to write yourself:

- \`getState()\` returns the current state.
- \`dispatch(action)\` computes the next state with a **reducer** \`(state, action) => nextState\` and then notifies subscribers.
- \`subscribe(listener)\` registers a callback and returns an **unsubscribe** function.

### Worked example

\`\`\`js
function createStore(reducer, initialState) {
  let state = initialState;
  const listeners = new Set();
  return {
    getState: () => state,
    dispatch(action) {
      state = reducer(state, action);
      for (const listener of [...listeners]) listener();
      return action;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
\`\`\`

1. \`state\` lives in a closure, so nothing outside can assign to it. The only way to change it is to dispatch.
2. The reducer must be **pure**: no mutation, no fetching, no randomness. Given the same state and action it returns the same result, which makes every change replayable and testable.
3. Listeners are copied (\`[...listeners]\`) before looping, so a listener that unsubscribes itself, or another listener, during notification does not disturb the loop.
4. Listeners get no arguments. They call \`getState()\` and pick out what they need (module 3 makes that efficient).

Because every change is an action, you also get features almost for free: logging, undo/redo, and time-travel debugging all work by recording actions or states.

### Common mistakes

- Mutating state inside the reducer, then returning it. Subscribers that compare references see nothing.
- Forgetting to return an unsubscribe function, which leaks listeners from components that are gone.
- Putting side effects (API calls, \`localStorage\` writes) inside the reducer. They belong in middleware (next lesson).
- Splitting one concept across several stores, recreating the "two sources of truth" problem.
`, [
  quiz({
    slug: 'quiz-subscribe-returns',
    prompt: 'In a typical store, what does `store.subscribe(listener)` return?',
    options: ['A function that removes the listener', 'The current state', 'The listener itself', 'A promise that resolves on the next change'],
    answer: 0,
    hints: ['Components that unmount must stop listening.'],
    explanation: 'Returning an unsubscribe function ties the cleanup to the registration. A component calls it when it goes away, so the store does not keep calling a listener for something that no longer exists.',
  }),
  flashcard({
    slug: 'card-reducer-pure',
    front: 'Why must a store\'s reducer be a pure function?',
    back: 'So the same state and action always give the same next state with no side effects. That makes changes predictable and replayable, and lets the store detect changes by comparing references.',
    explanation: 'Logging, undo, and time travel all rely on being able to recompute or replay states from actions. Side effects inside the reducer would run again on every replay.',
  }),
  stepsEx({
    slug: 'worked-create-store',
    title: 'Writing createStore',
    prompt: 'Goal: build `createStore(reducer, initialState)` with `getState`, `dispatch`, and `subscribe`.',
    steps: [
      { text: 'Keep `let state = initialState` and `const listeners = new Set()` inside the function. `getState` simply returns `state`.',
        question: 'What should `dispatch(action)` do first?', options: ['Call every listener with the action first', 'Compute `state = reducer(state, action)`', 'Return the action'], answer: 1 },
      { text: 'The new state must exist before anyone is told about it, so the reducer runs first. Then notify the listeners.',
        question: 'A listener unsubscribes itself while being notified. How do you keep the loop safe?', options: ['Loop over a copy: `[...listeners]`', 'Use a `for` loop with an index', 'Ignore unsubscribes during dispatch'], answer: 0 },
      { text: 'Looping over a snapshot means removals during notification cannot skip or repeat anyone. Finally, `subscribe` adds the listener.',
        question: 'What should `subscribe` return?', options: ['`true`', 'The number of listeners left after the removal', '`() => listeners.delete(listener)`'], answer: 2 },
      { text: 'Final version:\n\n```js\nfunction createStore(reducer, initialState) {\n  let state = initialState;\n  const listeners = new Set();\n  return {\n    getState: () => state,\n    dispatch(action) {\n      state = reducer(state, action);\n      for (const l of [...listeners]) l();\n      return action;\n    },\n    subscribe(l) {\n      listeners.add(l);\n      return () => listeners.delete(l);\n    },\n  };\n}\n```' },
    ],
    hints: ['Think about the order: compute, then notify.'],
    explanation: 'The store owns one variable, changes it only through the reducer, and tells subscribers afterwards. Every state library you will meet is an elaboration of these dozen lines.',
  }),
  tested({
    slug: 'create-store', title: 'createStore', difficulty: 1,
    prompt: 'Export `createStore(reducer, initialState)` returning `{ getState, dispatch, subscribe }`. `dispatch(action)` replaces the state with `reducer(state, action)`, calls every listener (with no arguments), and returns the action. `subscribe(listener)` returns an unsubscribe function.',
    fn: 'createStore', params: 'reducer, initialState',
    sol: code`
      export function createStore(reducer, initialState) {
        let state = initialState;
        const listeners = new Set();
        return {
          getState: () => state,
          dispatch(action) {
            state = reducer(state, action);
            for (const l of [...listeners]) l();
            return action;
          },
          subscribe(l) {
            listeners.add(l);
            return () => listeners.delete(l);
          },
        };
      }`,
    tests: [
      ['dispatch runs the reducer', `const s = mod.createStore((n, a) => (a.type === 'inc' ? n + 1 : n), 0); s.dispatch({ type: 'inc' }); s.dispatch({ type: 'inc' }); s.dispatch({ type: 'noop' }); assert.equal(s.getState(), 2);`],
      ['dispatch returns the action', `const s = mod.createStore((n) => n, 0); const a = { type: 'x' }; assert.strictEqual(s.dispatch(a), a);`],
      ['listeners run after the state changes', `const s = mod.createStore((n, a) => n + a.by, 0); const seen = []; s.subscribe(() => seen.push(s.getState())); s.dispatch({ by: 2 }); s.dispatch({ by: 3 }); assert.deepEqual(seen, [2, 5]);`],
      ['unsubscribe stops notifications', `const s = mod.createStore((n) => n + 1, 0); let calls = 0; const off = s.subscribe(() => calls++); s.dispatch({}); off(); s.dispatch({}); assert.equal(calls, 1);`],
    ],
    hints: ['Keep `state` and a `Set` of listeners in the closure.', 'Run the reducer before notifying.'],
    why: 'The closure makes `dispatch` the only way to change state, which is the property that makes stores debuggable: every change has an action you can log. Notifying after the update means listeners always read the new state.',
    skills: ['state-management', 'closures'],
  }),
  tested({
    slug: 'safe-store', title: 'A store that survives tricky listeners',
    prompt: [
      'Export `createSafeStore(reducer, initialState)` with the same API as `createStore`, plus these guarantees:',
      '- Listeners are only called when the reducer returns a **different** state reference.',
      '- A listener added during a notification is not called until the next change; a listener removed during a notification is still called in that round (notify a snapshot).',
      '- Calling an unsubscribe function twice is harmless.',
      '- If a reducer calls `dispatch`, throw an `Error` with the message `"Reducers may not dispatch"`.',
    ].join('\n'),
    fn: 'createSafeStore', params: 'reducer, initialState',
    sol: code`
      export function createSafeStore(reducer, initialState) {
        let state = initialState;
        let reducing = false;
        const listeners = new Set();
        return {
          getState: () => state,
          dispatch(action) {
            if (reducing) throw new Error('Reducers may not dispatch');
            let next;
            try { reducing = true; next = reducer(state, action); } finally { reducing = false; }
            if (next !== state) {
              state = next;
              for (const l of [...listeners]) l();
            }
            return action;
          },
          subscribe(l) {
            listeners.add(l);
            return () => { listeners.delete(l); };
          },
        };
      }`,
    tests: [
      ['same reference means no notification', `const s = mod.createSafeStore((st, a) => (a.type === 'set' ? { v: a.v } : st), { v: 0 }); let calls = 0; s.subscribe(() => calls++); s.dispatch({ type: 'noop' }); s.dispatch({ type: 'set', v: 1 }); assert.equal(calls, 1); assert.deepEqual(s.getState(), { v: 1 });`],
      ['snapshot semantics during notification', `const s = mod.createSafeStore((n) => n + 1, 0); const log = []; let offB; const b = () => log.push('b');
s.subscribe(() => { log.push('a'); offB(); s.subscribe(() => log.push('late')); });
offB = s.subscribe(b);
s.dispatch({}); assert.deepEqual(log, ['a', 'b']);`],
      ['double unsubscribe is harmless', `const s = mod.createSafeStore((n) => n + 1, 0); let x = 0, y = 0; const off = s.subscribe(() => x++); s.subscribe(() => y++); off(); off(); s.dispatch({}); assert.equal(x, 0); assert.equal(y, 1);`],
      ['reducers may not dispatch', `let store; store = mod.createSafeStore((n, a) => { if (a.type === 'bad') store.dispatch({ type: 'x' }); return n; }, 0); assert.throws(() => store.dispatch({ type: 'bad' }), /Reducers may not dispatch/); store.dispatch({ type: 'ok' }); assert.equal(store.getState(), 0);`],
    ],
    hints: ['A `reducing` flag set around the reducer call catches nested dispatches.', 'Use `try/finally` so the flag resets even if the reducer throws.', 'Compare `next !== state` before notifying.'],
    why: 'Real apps hit these cases: a component unmounts while being notified, or a reducer is accidentally written to trigger another action. Snapshotting listeners gives predictable rounds, the reference check avoids pointless notifications, and the reentrancy guard turns a confusing loop into a clear error.',
    skills: ['state-management'],
  }),
  drill({
    slug: 'todos-reducer', title: 'A todos reducer',
    prompt: [
      'Export `todosReducer(state, action)`. `state` is an array of `{ id, text, done }`. Handle:',
      '- `{ type: "added", id, text }`: append a new todo with `done: false`;',
      '- `{ type: "toggled", id }`: flip `done` for that id;',
      '- `{ type: "removed", id }`: remove it;',
      '- `{ type: "clearedDone" }`: remove every done todo.',
      'Return `state` unchanged for any other action. Never mutate the input.',
    ].join('\n'),
    fn: 'todosReducer', params: 'state, action',
    sol: code`
      export function todosReducer(state, action) {
        switch (action.type) {
          case 'added': return [...state, { id: action.id, text: action.text, done: false }];
          case 'toggled': return state.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t));
          case 'removed': return state.filter((t) => t.id !== action.id);
          case 'clearedDone': return state.filter((t) => !t.done);
          default: return state;
        }
      }`,
    cases: [
      [[[], { type: 'added', id: 1, text: 'Milk' }], [{ id: 1, text: 'Milk', done: false }]],
      [[[{ id: 1, text: 'Milk', done: false }, { id: 2, text: 'Eggs', done: false }], { type: 'toggled', id: 2 }], [{ id: 1, text: 'Milk', done: false }, { id: 2, text: 'Eggs', done: true }]],
      [[[{ id: 1, text: 'Milk', done: false }], { type: 'removed', id: 1 }], []],
      [[[{ id: 1, text: 'A', done: true }, { id: 2, text: 'B', done: false }, { id: 3, text: 'C', done: true }], { type: 'clearedDone' }], [{ id: 2, text: 'B', done: false }]],
      [[[{ id: 1, text: 'A', done: false }], { type: 'unknown' }], [{ id: 1, text: 'A', done: false }]],
    ],
    hints: ['`map`, `filter`, and spreads all return new arrays and objects.'],
    why: 'Each case builds a new array, and `toggled` builds a new object only for the changed todo. Unknown actions return the same state, which is important once several reducers share one store: most actions are not meant for most reducers.',
    skills: ['reducers', 'immutability'],
  }),
  tested({
    slug: 'combine-reducers', title: 'combineReducers',
    prompt: [
      'Export `combineReducers(reducers)`. `reducers` maps keys to slice reducers. Return a reducer `(state = {}, action) => next` that calls each slice reducer with `state[key]` and the action, and builds an object of the results.',
      'If **every** slice result is the same reference as before, return the original `state` object.',
    ].join('\n\n'),
    fn: 'combineReducers', params: 'reducers',
    sol: code`
      export function combineReducers(reducers) {
        return (state = {}, action) => {
          let changed = false;
          const next = {};
          for (const [key, reducer] of Object.entries(reducers)) {
            next[key] = reducer(state[key], action);
            if (next[key] !== state[key]) changed = true;
          }
          return changed ? next : state;
        };
      }`,
    tests: [
      ['initializes slices from their defaults', `const root = mod.combineReducers({ count: (s = 0) => s, user: (s = null) => s }); assert.deepStrictEqual(root(undefined, { type: '@init' }), { count: 0, user: null });`],
      ['each slice sees only its own state', `const root = mod.combineReducers({ count: (s = 0, a) => (a.type === 'inc' ? s + 1 : s), log: (s = [], a) => [...s, a.type] });
const s1 = root(undefined, { type: '@init' }); const s2 = root(s1, { type: 'inc' }); assert.deepStrictEqual(s2, { count: 1, log: ['@init', 'inc'] });`],
      ['unchanged slices keep the same root object', `const user = (s = { name: 'Ada' }) => s; const count = (s = 0, a) => (a.type === 'inc' ? s + 1 : s); const root = mod.combineReducers({ user, count });
const s1 = root(undefined, { type: '@init' }); const s2 = root(s1, { type: 'other' }); assert.strictEqual(s2, s1); const s3 = root(s1, { type: 'inc' }); assert.notStrictEqual(s3, s1); assert.strictEqual(s3.user, s1.user);`],
    ],
    hints: ['Track a `changed` flag while building the next object.', 'Default parameters inside slice reducers handle the first call when `state[key]` is undefined.'],
    why: 'Splitting the reducer by key lets each part of the app own its slice. Returning the original root when nothing changed keeps the whole state tree reference-stable, so subscribers comparing references can skip work after an action that no slice cared about.',
    skills: ['reducers', 'higher-order-functions'],
  }),
  tested({
    slug: 'bind-actions', title: 'Bind action creators',
    prompt: 'Export `bindActions(dispatch, creators)`. `creators` maps names to action creator functions. Return an object with the same names, where each function calls the creator with its arguments and dispatches the result, returning whatever `dispatch` returns.',
    fn: 'bindActions', params: 'dispatch, creators',
    sol: code`
      export function bindActions(dispatch, creators) {
        const bound = {};
        for (const [name, create] of Object.entries(creators)) {
          bound[name] = (...args) => dispatch(create(...args));
        }
        return bound;
      }`,
    tests: [
      ['dispatches created actions', `const seen = []; const dispatch = (a) => { seen.push(a); return a; };
const actions = mod.bindActions(dispatch, { add: (text) => ({ type: 'add', text }), move: (from, to) => ({ type: 'move', from, to }) });
actions.add('Milk'); actions.move(1, 3); assert.deepStrictEqual(seen, [{ type: 'add', text: 'Milk' }, { type: 'move', from: 1, to: 3 }]);`],
      ['returns what dispatch returns', `const actions = mod.bindActions(() => 'ok', { ping: () => ({ type: 'ping' }) }); assert.equal(actions.ping(), 'ok');`],
      ['keeps the same names', `const actions = mod.bindActions(() => {}, { a: () => ({}), b: () => ({}) }); assert.deepStrictEqual(Object.keys(actions).sort(), ['a', 'b']);`],
    ],
    hints: ['Loop over `Object.entries(creators)` and wrap each one.', "`bound[name] = (...args) => dispatch(create(...args))`: rest parameters pass every argument through, and returning the dispatch result keeps whatever `dispatch` returns."],
    why: 'Components should say what happened (`actions.add("Milk")`), not how actions are shaped or delivered. Binding creators to `dispatch` once hides those details and makes components easy to test with a fake dispatch.',
    skills: ['higher-order-functions'],
  }),
  drill({
    slug: 'history-reducer', title: 'An undo/redo reducer',
    prompt: [
      'Export `historyReducer(state, action)`. `state` is `{ past, present, future }` (arrays of earlier/later values around the current one). Handle:',
      '- `{ type: "set", value }`: push `present` onto `past`, make `value` the present, clear `future`. If `value === present`, return `state` unchanged.',
      '- `{ type: "undo" }`: move the last `past` value into `present`, and put the old present at the **front** of `future`. Do nothing if `past` is empty.',
      '- `{ type: "redo" }`: the mirror image, using the first `future` value.',
    ].join('\n'),
    fn: 'historyReducer', params: 'state, action',
    sol: code`
      export function historyReducer(state, action) {
        const { past, present, future } = state;
        switch (action.type) {
          case 'set':
            if (action.value === present) return state;
            return { past: [...past, present], present: action.value, future: [] };
          case 'undo':
            if (past.length === 0) return state;
            return { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] };
          case 'redo':
            if (future.length === 0) return state;
            return { past: [...past, present], present: future[0], future: future.slice(1) };
          default:
            return state;
        }
      }`,
    cases: [
      [[{ past: [], present: 'a', future: [] }, { type: 'set', value: 'b' }], { past: ['a'], present: 'b', future: [] }],
      [[{ past: ['a', 'b'], present: 'c', future: [] }, { type: 'undo' }], { past: ['a'], present: 'b', future: ['c'] }],
      [[{ past: ['a'], present: 'b', future: ['c', 'd'] }, { type: 'redo' }], { past: ['a', 'b'], present: 'c', future: ['d'] }],
      [[{ past: [], present: 'a', future: ['b'] }, { type: 'undo' }], { past: [], present: 'a', future: ['b'] }],
      [[{ past: ['a'], present: 'b', future: ['c'] }, { type: 'set', value: 'z' }], { past: ['a', 'b'], present: 'z', future: [] }],
      [[{ past: ['a'], present: 'b', future: [] }, { type: 'set', value: 'b' }], { past: ['a'], present: 'b', future: [] }],
    ],
    hints: ['Undo takes from the end of `past`; redo takes from the start of `future`.', 'A new `set` makes the old future unreachable, so clear it.'],
    why: 'Undo is easy when every state is an immutable value: history is just a list of earlier values. Clearing `future` on a new change matches what users expect from every editor, and skipping a no-op `set` keeps pointless entries out of the history.',
    skills: ['reducers', 'immutability'],
    reviewOf: `${C}/mini-store/history-store`,
  }),
  parsonsEx({
    slug: 'parsons-dispatch', title: 'The body of dispatch',
    prompt: 'Arrange the lines into the store\'s `dispatch` method so listeners see the new state and the action is returned.',
    lines: [
      'dispatch(action) {',
      '  const next = reducer(state, action);',
      '  if (next === state) return action;',
      '  state = next;',
      '  for (const l of [...listeners]) l();',
      '  return action;',
      '},',
    ],
    distractors: ['  for (const l of listeners) l(state, action);'],
    hints: ['Listeners should run only after the state variable holds the new value.'],
    explanation: 'The reducer computes the next state, an unchanged result returns early, the store commits the new value, and only then are listeners called over a snapshot. The distractor loops the live set, which misbehaves when listeners unsubscribe during the loop.',
    skills: ['state-management'],
  }),
  spotEx({
    slug: 'spot-unsubscribe-filter', title: 'One unsubscribe silences everyone',
    prompt: 'Three components subscribe to the store. When one of them unmounts and calls its unsubscribe function, the other two stop receiving updates, and the one that left keeps getting them. Click the buggy line.',
    code: code`
      function createStore(reducer, state) {
        let listeners = [];
        return {
          getState: () => state,
          dispatch(action) {
            state = reducer(state, action);
            listeners.forEach((l) => l());
          },
          subscribe(listener) {
            listeners = [...listeners, listener];
            return () => {
              listeners = listeners.filter((l) => l === listener);
            };
          },
        };
      }`,
    bugLines: [12],
    hints: ['What does the filter keep?'],
    explanation: 'The filter keeps only the listener being removed and drops all the others, the exact opposite of what is wanted. It should be `listeners.filter((l) => l !== listener)`.',
    skills: ['debugging', 'state-management'],
  }),
  fillEx({
    slug: 'fill-subscribe', title: 'Subscribe and clean up',
    prompt: 'Complete the code so the header re-renders on store changes and stops listening when it is removed.',
    template: 'const ___ = store.subscribe(() => {\n  renderHeader(store.___());\n});\n\nfunction onHeaderRemoved() {\n  unsubscribe___;\n}',
    blanks: [['unsubscribe'], ['getState'], ['()']],
    hints: ['`subscribe` hands back the cleanup function.'],
    explanation: 'Listeners receive no arguments, so the header reads the current state with `getState()`. Keeping the returned function and calling it on removal prevents a leak where a removed header keeps rendering.',
    skills: ['state-management'],
  }),
  tested({
    slug: 'history-store', title: 'Challenge: a store with undo and redo', difficulty: 3,
    prompt: [
      'Export `createHistoryStore(reducer, initialState, limit)`. It wraps any reducer with history:',
      '- `getState()` returns the present state; `subscribe(fn)` returns an unsubscribe function.',
      '- `dispatch(action)` runs `reducer(present, action)`. If the result is the same reference, do nothing (no history entry, no notification). Otherwise push the old present onto the past, clear the future, and notify.',
      '- Keep at most `limit` past states; drop the oldest when over.',
      '- `undo()` and `redo()` move through history, notify, and return `true`; if there is nothing to move to they return `false` and do not notify.',
      '- `canUndo()` and `canRedo()` return booleans.',
    ].join('\n'),
    fn: 'createHistoryStore', params: 'reducer, initialState, limit',
    sol: code`
      export function createHistoryStore(reducer, initialState, limit) {
        let past = [];
        let present = initialState;
        let future = [];
        const listeners = new Set();
        const notify = () => { for (const l of [...listeners]) l(); };
        return {
          getState: () => present,
          subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
          dispatch(action) {
            const next = reducer(present, action);
            if (next === present) return action;
            past = [...past, present].slice(-limit);
            present = next;
            future = [];
            notify();
            return action;
          },
          undo() {
            if (past.length === 0) return false;
            future = [present, ...future];
            present = past[past.length - 1];
            past = past.slice(0, -1);
            notify();
            return true;
          },
          redo() {
            if (future.length === 0) return false;
            past = [...past, present];
            present = future[0];
            future = future.slice(1);
            notify();
            return true;
          },
          canUndo: () => past.length > 0,
          canRedo: () => future.length > 0,
        };
      }`,
    tests: [
      ['undo and redo walk the history', `const r = (s, a) => (a.type === 'type' ? s + a.ch : s); const s = mod.createHistoryStore(r, '', 10);
s.dispatch({ type: 'type', ch: 'a' }); s.dispatch({ type: 'type', ch: 'b' }); assert.equal(s.getState(), 'ab');
assert.equal(s.undo(), true); assert.equal(s.getState(), 'a'); assert.equal(s.undo(), true); assert.equal(s.getState(), '');
assert.equal(s.undo(), false); assert.equal(s.redo(), true); assert.equal(s.getState(), 'a'); assert.equal(s.canRedo(), true);`],
      ['a new action clears the future', `const r = (s, a) => (a.type === 'set' ? a.v : s); const s = mod.createHistoryStore(r, 0, 10);
s.dispatch({ type: 'set', v: 1 }); s.dispatch({ type: 'set', v: 2 }); s.undo(); s.dispatch({ type: 'set', v: 9 }); assert.equal(s.canRedo(), false); assert.equal(s.redo(), false); assert.equal(s.getState(), 9); s.undo(); assert.equal(s.getState(), 1);`],
      ['no-op actions add no history and do not notify', `const r = (s, a) => (a.type === 'set' ? a.v : s); const s = mod.createHistoryStore(r, 0, 10); let calls = 0; s.subscribe(() => calls++);
s.dispatch({ type: 'noop' }); assert.equal(s.canUndo(), false); assert.equal(calls, 0); s.dispatch({ type: 'set', v: 1 }); s.undo(); s.undo(); assert.equal(calls, 2);`],
      ['history is capped at the limit', `const r = (s, a) => s + 1; const s = mod.createHistoryStore(r, 0, 2); s.dispatch({}); s.dispatch({}); s.dispatch({}); assert.equal(s.getState(), 3);
assert.equal(s.undo(), true); assert.equal(s.undo(), true); assert.equal(s.undo(), false); assert.equal(s.getState(), 1);`],
    ],
    hints: ['Keep three variables: `past`, `present`, `future`.', '`[...past, present].slice(-limit)` adds one entry and trims the oldest.', 'Undo puts the old present at the front of `future`.'],
    why: 'Because the reducer returns new values instead of mutating, history is just a list of old references. Wrapping any reducer this way adds undo to an entire app without touching its logic. The limit keeps memory bounded, and skipping no-op actions keeps undo from stepping through invisible changes.',
    skills: ['state-management', 'reducers'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const middleware = lesson('middleware', 'Middleware, Thunks and Side Effects', `
## Where the side effects go

Reducers must stay pure, but real apps need to fetch data, write to \`localStorage\`, log, and report errors. **Middleware** is the store's extension point for that. It wraps \`dispatch\`, so it sees every action before and after the reducer runs.

A middleware is a function with three layers:

\`\`\`js
const logger = (api) => (next) => (action) => {
  const before = api.getState();
  const result = next(action);          // pass the action down the chain
  console.log(action.type, before, '->', api.getState());
  return result;
};
\`\`\`

- \`api\` is \`{ getState, dispatch }\`, given once when the store is set up.
- \`next\` is the next middleware in the chain, or the real \`dispatch\` at the end.
- The innermost function runs for every action.

### Worked example: composing the chain

\`\`\`js
function applyMiddleware(store, ...middlewares) {
  let dispatch = () => { throw new Error('Cannot dispatch while constructing'); };
  const api = { getState: store.getState, dispatch: (a) => dispatch(a) };
  const chain = middlewares.map((mw) => mw(api));
  dispatch = chain.reduceRight((next, mw) => mw(next), store.dispatch);
  return { ...store, dispatch };
}
\`\`\`

1. Each middleware gets \`api\`. Its \`api.dispatch\` is a wrapper that calls the **final** composed dispatch, so actions dispatched from inside middleware go through the whole chain again.
2. \`reduceRight\` wraps from the inside out: the last middleware wraps the real \`dispatch\`, and the first middleware ends up outermost, so it sees actions first.

A **thunk** middleware lets you dispatch a function instead of an object. The middleware calls it with \`(dispatch, getState)\`, which is a simple home for async work like "dispatch pending, await the API, dispatch success or failure".

### Common mistakes

- Calling \`api.dispatch(action)\` instead of \`next(action)\` for the same action. The action re-enters the chain forever.
- Forgetting to \`return next(action)\`, which breaks callers that use dispatch's return value (thunks return promises this way).
- Doing async work in a reducer instead of a thunk or effect.
`, [
  quiz({
    slug: 'quiz-side-effects',
    prompt: 'After a todo is added, the app must save the todo list to `localStorage`. Where should that write happen?',
    options: ['In middleware that runs after the reducer', 'Inside the todos reducer, right after the state update', 'In the action object', 'In `getState`'],
    answer: 0,
    hints: ['Which of these places is allowed to have side effects?'],
    explanation: 'Reducers must stay pure, and actions are plain data. Middleware wraps dispatch, so it can call `next(action)`, read the new state, and write it out.',
  }),
  outputEx({
    slug: 'output-middleware-order',
    prompt: 'Two middlewares wrap a dispatch function. Predict the order of the log lines.',
    code: code`
      const log = [];
      const mw = (name) => (next) => (action) => {
        log.push(name + ' before');
        const r = next(action);
        log.push(name + ' after');
        return r;
      };
      const base = (action) => { log.push('reducer ' + action.type); return action; };
      const dispatch = [mw('A'), mw('B')].reduceRight((next, m) => m(next), base);
      dispatch({ type: 'go' });
      console.log(log.join('\\n'));`,
    hints: ['`reduceRight` wraps from the last middleware outward.'],
    explanation: 'The composed dispatch is `A(B(base))`, so A runs first, calls into B, which calls the reducer. On the way back out, B finishes before A, giving the onion-shaped order.',
  }),
  stepsEx({
    slug: 'worked-persist-middleware',
    title: 'A middleware that saves state',
    prompt: 'Goal: a middleware that saves the `settings` slice to storage whenever it changes.',
    steps: [
      { text: 'Start from the three-layer shape: `(api) => (next) => (action) => { ... }`. The save must see the **new** state.',
        question: 'When should the middleware read the state to save?', options: ['Before calling `next(action)`', 'After calling `next(action)`', 'Inside the reducer'], answer: 1 },
      { text: 'Call `const result = next(action)` first, then read `api.getState().settings`. Most actions do not touch settings, though.',
        question: 'How can it avoid writing on every action?', options: ['Compare the slice reference with the last saved one', 'Compare `JSON.stringify` of the whole state', 'Only save on actions whose type contains "settings"'], answer: 0 },
      { text: 'Immutable updates mean an unchanged slice keeps its reference, so `slice !== lastSaved` is a cheap, accurate check. Remember the slice after each write.',
        question: 'What must the innermost function return?', options: ['Nothing', 'The new state', 'The result of `next(action)`'], answer: 2 },
      { text: 'Return `next`\'s result so callers further out still get dispatch\'s return value.\n\n```js\nconst persistSettings = (storage) => (api) => {\n  let saved = api.getState().settings;\n  return (next) => (action) => {\n    const result = next(action);\n    const slice = api.getState().settings;\n    if (slice !== saved) {\n      storage.setItem(\'settings\', JSON.stringify(slice));\n      saved = slice;\n    }\n    return result;\n  };\n};\n```' },
    ],
    hints: ['Read state after the reducer has run.'],
    explanation: 'Middleware gives side effects a single, well-defined place. Reference comparison works only because reducers never mutate, so purity in one place pays off in another.',
  }),
  tested({
    slug: 'apply-middleware', title: 'applyMiddleware',
    prompt: [
      'Export `applyMiddleware(store, ...middlewares)`. Each middleware has the shape `(api) => (next) => (action) => result`, where `api` is `{ getState, dispatch }`.',
      'Return a new store object with the same `getState`/`subscribe` and a composed `dispatch` in which the **first** middleware is outermost. `api.dispatch` must run the full composed chain. Calling `api.dispatch` while the middlewares are being set up must throw an `Error`.',
    ].join('\n\n'),
    fn: 'applyMiddleware', params: 'store, ...middlewares',
    pre: STORE_PRE,
    sol: code`
      export function applyMiddleware(store, ...middlewares) {
        let dispatch = () => { throw new Error('Cannot dispatch while constructing middleware'); };
        const api = { getState: store.getState, dispatch: (a) => dispatch(a) };
        const chain = middlewares.map((mw) => mw(api));
        dispatch = chain.reduceRight((next, mw) => mw(next), store.dispatch);
        return { ...store, dispatch };
      }`,
    tests: [
      ['first middleware is outermost', `const log = []; const mw = (n) => () => (next) => (a) => { log.push(n); return next(a); };
const s = mod.applyMiddleware(makeStore(counter, 0), mw('a'), mw('b')); s.dispatch({ type: 'inc' }); assert.deepEqual(log, ['a', 'b']); assert.equal(s.getState(), 1);`],
      ['middleware can transform or swallow actions', `const double = () => (next) => (a) => next(a.type === 'inc' ? { ...a, by: 2 } : a); const block = () => (next) => (a) => (a.type === 'reset' ? null : next(a));
const s = mod.applyMiddleware(makeStore(counter, 0), double, block); s.dispatch({ type: 'inc' }); s.dispatch({ type: 'reset' }); assert.equal(s.getState(), 2);`],
      ['api.dispatch goes through the whole chain', `const seen = []; const spy = () => (next) => (a) => { seen.push(a.type); return next(a); };
const echo = (api) => (next) => (a) => { const r = next(a); if (a.type === 'inc') api.dispatch({ type: 'echo' }); return r; };
const s = mod.applyMiddleware(makeStore(counter, 0), spy, echo); s.dispatch({ type: 'inc' }); assert.deepEqual(seen, ['inc', 'echo']);`],
      ['dispatching during setup throws', `const eager = (api) => { api.dispatch({ type: 'inc' }); return (next) => next; }; assert.throws(() => mod.applyMiddleware(makeStore(counter, 0), eager), Error);`],
      ['subscribe still works', `const s = mod.applyMiddleware(makeStore(counter, 0)); let calls = 0; s.subscribe(() => calls++); s.dispatch({ type: 'inc' }); assert.equal(calls, 1);`],
    ],
    hints: ['Give each middleware `api` first, keeping the `(next) => ...` functions it returns.', 'Compose with `reduceRight`, starting from `store.dispatch`.', '`api.dispatch` should call a variable that you reassign after composing.'],
    why: 'The late-bound `api.dispatch` is the clever part: middleware captures the wrapper during setup, but it always calls the final composed dispatch, so actions from middleware are seen by every other middleware. Throwing during setup prevents actions that would skip half the chain.',
    skills: ['higher-order-functions', 'state-management'],
  }),
  tested({
    slug: 'thunk-middleware', title: 'Thunk middleware', difficulty: 1,
    prompt: 'Export `thunk`, a middleware: if the action is a function, call it with `(dispatch, getState)` from the middleware `api` and return its result. Otherwise pass the action to `next` and return what it returns.',
    fn: 'thunk',
    starter: 'export const thunk = (api) => (next) => (action) => {\n  // your code here\n};\n',
    pre: STORE_PRE,
    sol: code`
      export const thunk = (api) => (next) => (action) => {
        if (typeof action === 'function') return action(api.dispatch, api.getState);
        return next(action);
      };`,
    tests: [
      ['plain actions pass through', `const s = withMiddleware(makeStore(counter, 0), mod.thunk); const a = { type: 'inc' }; assert.strictEqual(s.dispatch(a), a); assert.equal(s.getState(), 1);`],
      ['functions receive dispatch and getState', `const s = withMiddleware(makeStore(counter, 0), mod.thunk); const out = s.dispatch((dispatch, getState) => { dispatch({ type: 'inc' }); dispatch({ type: 'inc' }); return getState() * 10; }); assert.equal(out, 20);`],
      ['async thunks return their promise', `const s = withMiddleware(makeStore(counter, 0), mod.thunk); const p = s.dispatch(async (dispatch) => { await null; dispatch({ type: 'inc', by: 5 }); return 'done'; }); assert.ok(p instanceof Promise); assert.equal(await p, 'done'); assert.equal(s.getState(), 5);`],
      ['nested thunks work', `const s = withMiddleware(makeStore(counter, 0), mod.thunk); s.dispatch((d) => d((d2) => d2({ type: 'inc', by: 3 }))); assert.equal(s.getState(), 3);`],
    ],
    hints: ['Use `api.dispatch`, not `next`, when calling the thunk, so nested thunks also work.'],
    why: 'Passing `api.dispatch` (the full chain) means a thunk can dispatch another thunk. Returning the thunk\'s result is what lets components `await store.dispatch(loadUser(1))`.',
    skills: ['higher-order-functions', 'async-control-flow'],
  }),
  tested({
    slug: 'logger-middleware', title: 'A recording logger',
    prompt: 'Export `createLogger(entries)`. It returns a middleware that, for every action, pushes `{ type, prev, next }` onto the `entries` array, where `prev` and `next` are the state before and after the action. It must return what `next(action)` returns.',
    fn: 'createLogger', params: 'entries',
    pre: STORE_PRE,
    sol: code`
      export function createLogger(entries) {
        return (api) => (next) => (action) => {
          const prev = api.getState();
          const result = next(action);
          entries.push({ type: action.type, prev, next: api.getState() });
          return result;
        };
      }`,
    tests: [
      ['records before and after', `const entries = []; const s = withMiddleware(makeStore(counter, 0), mod.createLogger(entries)); s.dispatch({ type: 'inc' }); s.dispatch({ type: 'inc', by: 4 }); s.dispatch({ type: 'reset' });
assert.deepStrictEqual(entries, [{ type: 'inc', prev: 0, next: 1 }, { type: 'inc', prev: 1, next: 5 }, { type: 'reset', prev: 5, next: 0 }]);`],
      ['returns the inner result', `const entries = []; const inner = () => (next) => (a) => { next(a); return 'inner'; }; const s = withMiddleware(makeStore(counter, 0), mod.createLogger(entries), inner); assert.equal(s.dispatch({ type: 'inc' }), 'inner');`],
      ['appends to the given array, also for actions that change nothing', `const entries = ['old']; const s = withMiddleware(makeStore(counter, 0), mod.createLogger(entries)); s.dispatch({ type: 'noop' }); assert.deepStrictEqual(entries, ['old', { type: 'noop', prev: 0, next: 0 }]);`],
    ],
    hints: ['Read `getState()` once before `next(action)` and once after.', 'The middleware shape is `(store) => (next) => (action) => { ... }`. Push `{ type: action.type, prev, next: store.getState() }` and return whatever `next(action)` returned.'],
    why: 'Recording state before and after every action is the basis of time-travel debugging tools. Because states are immutable values, the recorded `prev` and `next` stay accurate forever.',
    skills: ['higher-order-functions'],
  }),
  drill({
    slug: 'validate-action', title: 'Validate an action', difficulty: 1,
    prompt: 'Export `validateAction(action)`. Return `"action must be a plain object"` if `action` is not a non-null, non-array object; `"action.type must be a non-empty string"` if `type` is missing, not a string, or empty; otherwise return `null`.',
    fn: 'validateAction', params: 'action',
    sol: code`
      export function validateAction(action) {
        if (typeof action !== 'object' || action === null || Array.isArray(action)) return 'action must be a plain object';
        if (typeof action.type !== 'string' || action.type === '') return 'action.type must be a non-empty string';
        return null;
      }`,
    cases: [
      [[{ type: 'todos/added' }], null],
      [[null], 'action must be a plain object'],
      [[['inc']], 'action must be a plain object'],
      [['inc'], 'action must be a plain object'],
      [[{}], 'action.type must be a non-empty string'],
      [[{ type: 3 }], 'action.type must be a non-empty string'],
      [[{ type: '' }], 'action.type must be a non-empty string'],
    ],
    hints: ['`typeof null` and `typeof []` are both `"object"`.'],
    why: 'A validation middleware built on this check catches the classic mistakes early: dispatching an action creator instead of calling it, or a typo that leaves `type` undefined. Without it, those actions silently do nothing.',
    skills: ['crud-validation', 'type-narrowing'],
  }),
  tested({
    slug: 'fetch-user-thunk', title: 'An async thunk with status actions',
    prompt: [
      'Export `fetchUser(id, api)`. It returns a thunk `async (dispatch) => ...` that:',
      '1. dispatches `{ type: "user/pending", id }`;',
      '2. awaits `api.getUser(id)`;',
      '3. on success dispatches `{ type: "user/fulfilled", id, user }` and returns the user;',
      '4. on failure dispatches `{ type: "user/rejected", id, error: err.message }` and returns `null` (it does not throw).',
    ].join('\n'),
    fn: 'fetchUser', params: 'id, api',
    sol: code`
      export function fetchUser(id, api) {
        return async (dispatch) => {
          dispatch({ type: 'user/pending', id });
          try {
            const user = await api.getUser(id);
            dispatch({ type: 'user/fulfilled', id, user });
            return user;
          } catch (err) {
            dispatch({ type: 'user/rejected', id, error: err.message });
            return null;
          }
        };
      }`,
    tests: [
      ['success path', `const seen = []; const api = { getUser: async (id) => ({ id, name: 'Ada' }) }; const out = await mod.fetchUser(7, api)((a) => seen.push(a));
assert.deepStrictEqual(out, { id: 7, name: 'Ada' }); assert.deepStrictEqual(seen, [{ type: 'user/pending', id: 7 }, { type: 'user/fulfilled', id: 7, user: { id: 7, name: 'Ada' } }]);`],
      ['failure path', `const seen = []; const api = { getUser: async () => { throw new Error('404'); } }; const out = await mod.fetchUser(9, api)((a) => seen.push(a));
assert.strictEqual(out, null); assert.deepStrictEqual(seen, [{ type: 'user/pending', id: 9 }, { type: 'user/rejected', id: 9, error: '404' }]);`],
      ['pending is dispatched before the request settles', `const seen = []; let release; const api = { getUser: () => new Promise((r) => { release = r; }) }; const p = mod.fetchUser(1, api)((a) => seen.push(a.type));
assert.deepStrictEqual(seen, ['user/pending']); release({ id: 1 }); await p; assert.deepStrictEqual(seen, ['user/pending', 'user/fulfilled']);`],
    ],
    hints: ['Dispatch pending before the `await`.', 'Wrap the `await` in `try/catch`.'],
    why: 'Three status actions let reducers track loading, data, and error without knowing anything about the network. Catching the error inside the thunk keeps a failed request from becoming an unhandled rejection in a click handler.',
    skills: ['async-control-flow', 'error-handling'],
    reviewOf: `${C}/middleware/effects-middleware`,
  }),
  tested({
    slug: 'persist-middleware', title: 'Persist a slice when it changes',
    prompt: 'Export `persistMiddleware(storage, key, select)`. It returns a middleware that, after each action, computes `select(getState())`. If the result is a different reference from the last saved one, it calls `storage.setItem(key, JSON.stringify(slice))`. The "last saved" value starts as the selected slice at setup time, so setup itself writes nothing. Return `next(action)`\'s result.',
    fn: 'persistMiddleware', params: 'storage, key, select',
    pre: STORE_PRE + `
const memStorage = () => { const writes = []; return { writes, setItem: (k, v) => writes.push([k, v]) }; };
const app = (s = { settings: { theme: 'light' }, count: 0 }, a) => {
  if (a.type === 'theme') return { ...s, settings: { ...s.settings, theme: a.theme } };
  if (a.type === 'inc') return { ...s, count: s.count + 1 };
  return s;
};
`,
    sol: code`
      export function persistMiddleware(storage, key, select) {
        return (api) => {
          let saved = select(api.getState());
          return (next) => (action) => {
            const result = next(action);
            const slice = select(api.getState());
            if (slice !== saved) {
              storage.setItem(key, JSON.stringify(slice));
              saved = slice;
            }
            return result;
          };
        };
      }`,
    tests: [
      ['writes only when the slice changes', `const st = memStorage(); const s = withMiddleware(makeStore(app, app(undefined, {})), mod.persistMiddleware(st, 'settings', (x) => x.settings));
s.dispatch({ type: 'inc' }); s.dispatch({ type: 'theme', theme: 'dark' }); s.dispatch({ type: 'inc' }); s.dispatch({ type: 'theme', theme: 'blue' });
assert.deepStrictEqual(st.writes, [['settings', '{"theme":"dark"}'], ['settings', '{"theme":"blue"}']]);`],
      ['setup writes nothing', `const st = memStorage(); withMiddleware(makeStore(app, app(undefined, {})), mod.persistMiddleware(st, 'settings', (x) => x.settings)); assert.deepStrictEqual(st.writes, []);`],
      ['returns the inner result', `const st = memStorage(); const s = withMiddleware(makeStore(app, app(undefined, {})), mod.persistMiddleware(st, 'k', (x) => x.count)); const a = { type: 'inc' }; assert.strictEqual(s.dispatch(a), a); assert.deepStrictEqual(st.writes, [['k', '1']]);`],
    ],
    hints: ['Compute the initial slice in the `(api) => ...` layer, which runs once.', 'Compare references, not JSON strings.'],
    why: 'The setup layer of a middleware runs once, which makes it the right place for per-store variables like the last saved slice. Comparing references is cheap and exact because reducers return the same object for unchanged slices.',
    skills: ['state-management', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-thunk', title: 'Thunk middleware in order',
    prompt: 'Arrange the lines into a thunk middleware that runs function actions and passes everything else on.',
    lines: [
      'const thunk = (api) => (next) => (action) => {',
      "  if (typeof action === 'function') {",
      '    return action(api.dispatch, api.getState);',
      '  }',
      '  return next(action);',
      '};',
    ],
    distractors: ['    return action(next, api.getState);'],
    hints: ['A thunk may dispatch other thunks. Which dispatch handles that?'],
    explanation: 'Function actions are called with the full-chain `api.dispatch`, so anything they dispatch (including more thunks) goes through every middleware. Passing `next` (the distractor) would skip the middlewares before this one and break nested thunks.',
    skills: ['higher-order-functions'],
  }),
  spotEx({
    slug: 'spot-middleware-loop', title: 'Maximum call stack exceeded',
    prompt: 'After adding this analytics middleware, the very first dispatch crashes with `RangeError: Maximum call stack size exceeded`. Click the line that causes it.',
    code: code`
      const analytics = (track) => (api) => (next) => (action) => {
        const before = api.getState();
        const result = api.dispatch(action);
        if (api.getState() !== before) {
          track(action.type);
        }
        return result;
      };`,
    bugLines: [3],
    hints: ['Where does `api.dispatch` send the action?'],
    explanation: '`api.dispatch` runs the whole middleware chain again, including this middleware, which dispatches again, forever. Passing the same action on must use `next(action)`. `api.dispatch` is only for dispatching a different, new action.',
    skills: ['debugging', 'higher-order-functions'],
  }),
  matchEx({
    slug: 'match-middleware', title: 'Middleware vocabulary',
    pairs: [
      ['`next(action)`', 'Pass the action to the rest of the chain'],
      ['`api.dispatch(action)`', 'Start a new action from the top of the chain'],
      ['A thunk', 'A function dispatched instead of a plain object'],
      ['`reduceRight` over middlewares', 'Makes the first middleware the outermost'],
      ['A reducer', 'Computes next state with no side effects'],
    ],
    hints: ['Think about which of these may cause side effects.'],
    explanation: 'Middleware passes actions on with `next`, starts new ones with `api.dispatch`, and is composed so the first listed sees actions first. Thunks carry async logic, while reducers stay pure.',
  }),
  tested({
    slug: 'effects-middleware', title: 'Challenge: an effects middleware', difficulty: 3,
    prompt: [
      'Export `createEffects(onError)`. It returns `{ middleware, on }`.',
      '- `on(type, effect)` registers an effect for an action type (`"*"` matches every action) and returns a function that removes it.',
      '- The middleware calls `next(action)` first. Then it runs every matching effect, in registration order, as `effect(action, { getState, dispatch, prevState })`, where `prevState` is the state before the action. It returns `next`\'s result.',
      '- If an effect throws, call `onError(err, action)` (if `onError` was given) and keep running the remaining effects. Dispatch must not throw because of an effect.',
      '- Effects registered or removed while effects are running take effect from the next action.',
    ].join('\n'),
    fn: 'createEffects', params: 'onError',
    pre: STORE_PRE,
    sol: code`
      export function createEffects(onError) {
        let effects = [];
        const on = (type, effect) => {
          const entry = { type, effect };
          effects = [...effects, entry];
          return () => { effects = effects.filter((e) => e !== entry); };
        };
        const middleware = (api) => (next) => (action) => {
          const prevState = api.getState();
          const result = next(action);
          for (const { type, effect } of effects) {
            if (type !== '*' && type !== action.type) continue;
            try {
              effect(action, { getState: api.getState, dispatch: api.dispatch, prevState });
            } catch (err) {
              if (onError) onError(err, action);
            }
          }
          return result;
        };
        return { middleware, on };
      }`,
    tests: [
      ['runs matching effects after the reducer', `const fx = mod.createEffects(); const seen = []; fx.on('inc', (a, api) => seen.push([api.prevState, api.getState()])); fx.on('*', (a) => seen.push(a.type));
const s = withMiddleware(makeStore(counter, 0), fx.middleware); s.dispatch({ type: 'inc' }); s.dispatch({ type: 'reset' }); assert.deepStrictEqual(seen, [[0, 1], 'inc', 'reset']);`],
      ['effects can dispatch follow-up actions', `const fx = mod.createEffects(); fx.on('inc', (a, api) => { if (api.getState() >= 3) api.dispatch({ type: 'reset' }); });
const s = withMiddleware(makeStore(counter, 0), fx.middleware); s.dispatch({ type: 'inc' }); s.dispatch({ type: 'inc' }); assert.equal(s.getState(), 2); s.dispatch({ type: 'inc' }); assert.equal(s.getState(), 0);`],
      ['errors go to onError and do not stop other effects', `const errors = []; const fx = mod.createEffects((e, a) => errors.push([e.message, a.type])); let ran = false; fx.on('inc', () => { throw new Error('boom'); }); fx.on('inc', () => { ran = true; });
const s = withMiddleware(makeStore(counter, 0), fx.middleware); const a = { type: 'inc' }; assert.strictEqual(s.dispatch(a), a); assert.equal(ran, true); assert.deepStrictEqual(errors, [['boom', 'inc']]);`],
      ['errors without onError are swallowed', `const fx = mod.createEffects(); fx.on('*', () => { throw new Error('x'); }); const s = withMiddleware(makeStore(counter, 0), fx.middleware); s.dispatch({ type: 'inc' }); assert.equal(s.getState(), 1);`],
      ['removal and mid-run registration', `const fx = mod.createEffects(); const seen = []; const off = fx.on('inc', () => seen.push('a')); fx.on('inc', () => { seen.push('b'); fx.on('inc', () => seen.push('late')); off(); });
const s = withMiddleware(makeStore(counter, 0), fx.middleware); s.dispatch({ type: 'inc' }); assert.deepStrictEqual(seen, ['a', 'b']); seen.length = 0; s.dispatch({ type: 'inc' }); assert.deepStrictEqual(seen, ['b', 'late']);`],
    ],
    hints: ['Store effects in an array you replace (not mutate) on register and remove; the loop then iterates a stable snapshot.', 'Read `prevState` before calling `next`.', 'Wrap each effect call in its own `try/catch`.'],
    why: 'An effects layer is how modern stores keep side effects out of reducers and components: "when X happens, do Y". Running effects after the reducer means they see the new state, isolating each effect in `try/catch` keeps one failing effect from breaking dispatch, and replacing the array on change gives snapshot semantics without copying on every action.',
    skills: ['event-driven', 'state-management'],
  }),
]);

export default module_('stores', 'Stores & Middleware', [miniStore, middleware]);
