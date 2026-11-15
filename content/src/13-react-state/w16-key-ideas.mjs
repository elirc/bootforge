// Wave 16 key-idea carriers (effect-cleanup, derived-state, reading-errors), spliced into existing lessons.
// Each array is spread into its lesson just before the lesson's difficulty-3 challenge (or at the end).
import { codeEx, outputEx, fillEx, code } from '../_lib.mjs';
import { fixEx } from '../_reading.mjs';

// ---------------------------------------------------------------- cleanup-and-lifecycle
export const cleanupExtras = [
  codeEx({
    slug: 'shortcut-effect',
    title: 'Keyboard shortcut effect with a real cleanup',
    skills: ['effect-cleanup', 'dom-events'],
    prompt: code`
      Model the body of \`useEffect(() => { ... }, [key, onTrigger])\` for a keyboard shortcut.

      Export \`shortcutEffect(target, key, onTrigger)\`:
      - \`target\` is an \`EventTarget\` (in the browser: \`window\`). Add ONE \`'keydown'\` listener to it.
      - The listener calls \`onTrigger(event.key)\` only when \`event.key === key\`; other keys do nothing.
      - Return a cleanup function that removes exactly that listener.

      The tests play React's part: they call your function on mount, call the cleanup it returned before calling it again with a new \`key\`, and call the last cleanup on unmount. After the key changes from \`'s'\` to \`'k'\`, pressing \`s\` must do nothing, and after unmount nothing may fire.
    `,
    starter: code`
      export function shortcutEffect(target, key, onTrigger) {
        // subscribe, then return the matching unsubscribe
      }
    `,
    solution: code`
      export function shortcutEffect(target, key, onTrigger) {
        const onKeyDown = (event) => {
          if (event.key === key) onTrigger(event.key);
        };
        target.addEventListener('keydown', onKeyDown);
        return () => target.removeEventListener('keydown', onKeyDown);
      }
    `,
    tests: [
      {
        name: 'mount: the shortcut fires for its key only',
        code: `
          assert.equal(typeof mod.shortcutEffect, 'function', 'export shortcutEffect');
          const target = new EventTarget();
          const press = (key) => target.dispatchEvent(Object.assign(new Event('keydown'), { key }));
          const calls = [];
          const cleanup = mod.shortcutEffect(target, 's', (k) => calls.push(k));
          press('s'); press('x');
          assert.deepStrictEqual(calls, ['s']);
          assert.equal(typeof cleanup, 'function', 'the effect must return a cleanup function');
        `,
      },
      {
        name: 'edge: key change from s to k removes the old listener',
        code: `
          const target = new EventTarget();
          const press = (key) => target.dispatchEvent(Object.assign(new Event('keydown'), { key }));
          const calls = [];
          const onTrigger = (k) => calls.push(k);
          let cleanup = mod.shortcutEffect(target, 's', onTrigger);
          if (typeof cleanup === 'function') cleanup();
          cleanup = mod.shortcutEffect(target, 'k', onTrigger);
          press('s'); press('k');
          assert.deepStrictEqual(calls, ['k'], 'after the key changed, the old "s" listener must be gone');
        `,
      },
      {
        name: 'edge: one active listener per render, none after unmount',
        code: `
          class CountingTarget extends EventTarget {
            fns = new Set();
            addEventListener(type, fn, opts) { this.fns.add(fn); super.addEventListener(type, fn, opts); }
            removeEventListener(type, fn, opts) { this.fns.delete(fn); super.removeEventListener(type, fn, opts); }
          }
          const target = new CountingTarget();
          const press = (key) => target.dispatchEvent(Object.assign(new Event('keydown'), { key }));
          const calls = [];
          let cleanup = mod.shortcutEffect(target, 'a', (k) => calls.push(k));
          for (const key of ['b', 'c', 'd']) {
            if (typeof cleanup === 'function') cleanup();
            cleanup = mod.shortcutEffect(target, key, (k) => calls.push(k));
          }
          assert.equal(target.fns.size, 1, 'after three key changes exactly one listener may remain (found ' + target.fns.size + ')');
          if (typeof cleanup === 'function') cleanup();
          assert.equal(target.fns.size, 0, 'unmount must remove the last listener');
          press('d');
          assert.deepStrictEqual(calls, []);
        `,
      },
    ],
    hints: [
      'removeEventListener only removes a listener when you pass the SAME function object you added.',
      'Store the listener in a const, add it, and return `() => target.removeEventListener(\'keydown\', thatConst)`.',
    ],
    explanation:
      'The cleanup closes over the listener created by the same setup, so it removes exactly what that setup added, and React runs it before the next setup and at unmount. Passing a fresh arrow function to removeEventListener removes nothing, because listeners are matched by identity, so every key change would leave one more listener behind. That leak is what the second and third tests catch: an old key keeps firing and the listener count grows with every change.',
  }),
];

// ---------------------------------------------------------------- fetch-lifecycle
export const fetchExtras = [
  codeEx({
    slug: 'user-effect-ignore',
    title: 'Ignore the stale profile response',
    skills: ['effect-cleanup', 'async-control-flow'],
    prompt: code`
      Model the body of \`useEffect(() => { ... }, [userId])\` on a profile page.

      Export \`loadUserEffect(userId, api, setUser)\`:
      - Start \`api.getUser(userId)\` (it returns a Promise of a user object).
      - When it resolves, call \`setUser(user)\`, unless this effect has been cleaned up in the meantime.
      - Return a cleanup function. After it runs, a late response from this effect must never reach \`setUser\`.
      - A rejected request does nothing (no \`setUser\` call, no unhandled rejection).

      The tests play React's part: mount with user 1, then the id changes to 2 (cleanup of the first effect, then a new effect), and the response for user 1 arrives LAST.
    `,
    starter: code`
      export function loadUserEffect(userId, api, setUser) {
        // start the request; return a cleanup that makes a late response harmless
      }
    `,
    solution: code`
      export function loadUserEffect(userId, api, setUser) {
        let ignore = false;
        api.getUser(userId).then(
          (user) => {
            if (!ignore) setUser(user);
          },
          () => {},
        );
        return () => {
          ignore = true;
        };
      }
    `,
    tests: [
      {
        name: 'a single request shows its user',
        code: `
          assert.equal(typeof mod.loadUserEffect, 'function', 'export loadUserEffect');
          const shown = [];
          const api = { getUser: async (id) => ({ id, name: 'user ' + id }) };
          const cleanup = mod.loadUserEffect(7, api, (u) => shown.push(u.name));
          await new Promise((r) => setTimeout(r, 0));
          assert.deepStrictEqual(shown, ['user 7']);
          assert.equal(typeof cleanup, 'function', 'return a cleanup function');
        `,
      },
      {
        name: 'edge: the id changes mid-fetch and the first response arrives last',
        code: `
          const pending = new Map();
          const api = { getUser: (id) => new Promise((resolve) => pending.set(id, resolve)) };
          const shown = [];
          const setUser = (u) => shown.push(u.name);
          let cleanup = mod.loadUserEffect(1, api, setUser);
          if (typeof cleanup === 'function') cleanup();
          cleanup = mod.loadUserEffect(2, api, setUser);
          pending.get(2)({ id: 2, name: 'Bo' });
          await new Promise((r) => setTimeout(r, 0));
          pending.get(1)({ id: 1, name: 'Al' });
          await new Promise((r) => setTimeout(r, 0));
          assert.deepStrictEqual(shown, ['Bo'], 'the stale response for user 1 must not overwrite user 2');
        `,
      },
      {
        name: 'edge: unmount before the response arrives',
        code: `
          let resolve;
          const api = { getUser: () => new Promise((r) => { resolve = r; }) };
          const shown = [];
          const cleanup = mod.loadUserEffect(3, api, (u) => shown.push(u));
          if (typeof cleanup === 'function') cleanup();
          resolve({ id: 3 });
          await new Promise((r) => setTimeout(r, 0));
          assert.deepStrictEqual(shown, [], 'no state update after unmount');
        `,
      },
      {
        name: 'edge: a failed request is swallowed',
        code: `
          const leaked = [];
          const onRejection = (e) => leaked.push(e);
          process.on('unhandledRejection', onRejection);
          const shown = [];
          const api = { getUser: async () => { throw new Error('503'); } };
          mod.loadUserEffect(4, api, (u) => shown.push(u));
          await new Promise((r) => setTimeout(r, 10));
          process.off('unhandledRejection', onRejection);
          assert.deepStrictEqual(shown, []);
          assert.equal(leaked.length, 0, 'a rejected request must be handled');
        `,
      },
    ],
    hints: [
      'Each call of the effect needs its OWN flag: declare `let ignore = false` inside the function, not at module level.',
      'Check the flag inside `.then`, after the response arrives, and give `.then` a second (rejection) handler.',
    ],
    explanation:
      'Every run of the effect owns a private `ignore` flag through its closure, and only that run\'s cleanup can flip it. When the id changes, React cleans up the user-1 effect first, so its late response finds `ignore === true` and is dropped. A single module-level flag fails because the user-2 effect resets it to false before user 1 answers, and checking the flag before the request starts checks it too early.',
  }),
  codeEx({
    slug: 'search-effect-abort',
    title: 'Cancel the previous search with AbortController',
    skills: ['effect-cleanup', 'async-control-flow'],
    prompt: code`
      Model the body of \`useEffect(() => { ... }, [query])\` for a search box, this time cancelling the network request instead of only ignoring it.

      Export \`searchEffect(query, fetchJson, setState)\`:
      - Create an \`AbortController\`, call \`setState({ status: 'loading' })\`, then call \`fetchJson('/api/search?q=' + encodeURIComponent(query), { signal })\` with the controller's signal. It returns a Promise of the results array, like \`fetch\` it rejects with an error named \`'AbortError'\` when the signal aborts.
      - On success: \`setState({ status: 'success', results })\`.
      - On failure: if \`error.name === 'AbortError'\` do nothing (the request was cancelled on purpose); otherwise \`setState({ status: 'error', message: error.message })\`.
      - Return a cleanup that aborts the controller.
    `,
    starter: code`
      export function searchEffect(query, fetchJson, setState) {
        // your code here
      }
    `,
    solution: code`
      export function searchEffect(query, fetchJson, setState) {
        const controller = new AbortController();
        setState({ status: 'loading' });
        fetchJson('/api/search?q=' + encodeURIComponent(query), { signal: controller.signal })
          .then((results) => setState({ status: 'success', results }))
          .catch((error) => {
            if (error.name === 'AbortError') return;
            setState({ status: 'error', message: error.message });
          });
        return () => controller.abort();
      }
    `,
    tests: [
      {
        name: 'loading, then success, with the query encoded',
        code: `
          assert.equal(typeof mod.searchEffect, 'function', 'export searchEffect');
          const urls = [];
          const states = [];
          mod.searchEffect('red & blue', async (url) => { urls.push(url); return ['r1']; }, (s) => states.push(s));
          await new Promise((r) => setTimeout(r, 0));
          assert.deepStrictEqual(urls, ['/api/search?q=red%20%26%20blue']);
          assert.deepStrictEqual(states, [{ status: 'loading' }, { status: 'success', results: ['r1'] }]);
        `,
      },
      {
        name: 'edge: the cleanup aborts the old request and the abort is not an error',
        code: `
          const calls = [];
          const fetchJson = (url, opts = {}) => new Promise((resolve, reject) => {
            const call = { url, signal: opts.signal, resolve };
            calls.push(call);
            opts.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
          });
          const states = [];
          let cleanup = mod.searchEffect('ca', fetchJson, (s) => states.push(s));
          assert.equal(typeof cleanup, 'function', 'return a cleanup function');
          cleanup();
          cleanup = mod.searchEffect('cat', fetchJson, (s) => states.push(s));
          assert.ok(calls[0].signal, 'pass the controller signal to fetchJson');
          assert.equal(calls[0].signal.aborted, true, 'the cleanup must abort the previous request');
          assert.equal(calls[1].signal.aborted, false, 'the current request must stay alive');
          calls[1].resolve(['cat food']);
          await new Promise((r) => setTimeout(r, 0));
          assert.deepStrictEqual(states, [{ status: 'loading' }, { status: 'loading' }, { status: 'success', results: ['cat food'] }],
            'a cancelled request must not produce an error state');
        `,
      },
      {
        name: 'edge: a real failure is reported',
        code: `
          const states = [];
          mod.searchEffect('x', async () => { throw new Error('HTTP 500'); }, (s) => states.push(s));
          await new Promise((r) => setTimeout(r, 0));
          assert.deepStrictEqual(states, [{ status: 'loading' }, { status: 'error', message: 'HTTP 500' }]);
        `,
      },
    ],
    hints: [
      'One controller per effect run: `const controller = new AbortController()` inside the function, and pass `{ signal: controller.signal }`.',
      'In the catch, return early when `error.name === \'AbortError\'`; the cleanup is `() => controller.abort()`.',
    ],
    explanation:
      'The cleanup runs before the next search starts, so aborting there cancels the outdated transfer and makes it reject, which also means its results can never be written. The cancellation is expected, so the AbortError branch must stay silent; treating it as a failure would flash an error banner on every keystroke. An ignore flag alone would pass the display test but leaves every old request downloading, which is what the `signal.aborted` assertion catches.',
  }),
  outputEx({
    slug: 'output-ignore-flag',
    title: 'Predict the output: who wins the race?',
    skills: ['effect-cleanup'],
    difficulty: 2,
    code: code`
      const pending = {};
      const fetchUser = (id) => new Promise((resolve) => { pending[id] = resolve; });
      let shown = 'nobody';

      function profileEffect(id) {
        let ignore = false;
        fetchUser(id).then((name) => {
          console.log('arrived ' + name + (ignore ? ' (ignored)' : ''));
          if (!ignore) shown = name;
        });
        return () => {
          ignore = true;
          console.log('cleanup ' + id);
        };
      }

      let cleanup = profileEffect(1);
      cleanup();                 // id changes from 1 to 2
      cleanup = profileEffect(2);
      pending[2]('Bo');          // the newer request answers first
      pending[1]('Al');          // the older one answers last
      setTimeout(() => console.log('shown: ' + shown), 0);
    `,
    hints: [
      'The cleanup runs synchronously, before either response arrives.',
      'Promise callbacks run in the order the promises were resolved; then the timer runs.',
    ],
    explanation:
      'The cleanup for id 1 runs first and flips that closure\'s flag. Bo\'s promise was resolved first, so its callback runs first and writes `shown`. Al arrives last but its effect was cleaned up, so it prints "(ignored)" and leaves `shown` alone. Without the flag, the last arrival would win and the page would show Al for user 2.',
  }),
];

// ---------------------------------------------------------------- reducers (reading-errors)
const REDUCER_TRACE = code`
  file:///app/src/todos.mjs:10
    return state.items.length + ' items';
                 ^

  TypeError: Cannot read properties of undefined (reading 'items')
      at countLabel (file:///app/src/todos.mjs:10:16)
      at file:///app/src/todos.mjs:15:13
      at ModuleJob.run (node:internal/modules/esm/module_job:274:25)
      at async onImport.tracePromise.__proto__ (node:internal/modules/esm/loader:644:26)
      at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:117:5)
`;

export const reducerExtras = [
  fillEx({
    slug: 'fill-read-reducer-trace',
    title: 'Read the trace: a reducer that returned nothing',
    skills: ['reading-errors', 'reducers'],
    mode: 'text',
    difficulty: 2,
    prompt:
      'Running `todos.mjs` (line numbers on the left) crashed with the trace below. Read the message, then the top frame in your own code, then work out which value was undefined and where it became undefined.\n\n' +
      '```js\n' +
      ' 1  function todoReducer(state, action) {\n' +
      ' 2    switch (action.type) {\n' +
      " 3      case 'add':\n" +
      ' 4        return { ...state, items: [...state.items, action.item] };\n' +
      " 5      case 'clear':\n" +
      ' 6        return { ...state, items: [] };\n' +
      ' 7    }\n' +
      ' 8  }\n' +
      ' 9  function countLabel(state) {\n' +
      "10    return state.items.length + ' items';\n" +
      '11  }\n' +
      '12  let state = { items: [] };\n' +
      "13  state = todoReducer(state, { type: 'add', item: 'milk' });\n" +
      "14  state = todoReducer(state, { type: 'toggle', id: 1 });\n" +
      '15  console.log(countLabel(state));\n' +
      '```\n\n' +
      '```text\n' + REDUCER_TRACE + '\n```',
    template:
      'The error was thrown inside the function ___ on line ___. The value that was undefined is the variable ___ (the code tried to read .items from it). ' +
      'It became undefined on line ___, when todoReducer received an action whose type matched no case, so the function fell off the end and returned undefined. The fix is a ___ case that returns state.',
    blanks: [['countLabel', 'countLabel()'], ['10'], ['state'], ['14'], ['default']],
    hints: [
      '"reading \'items\'" names the property; the value before `.items` is the one that was undefined.',
      'The top frame says where it crashed, not where the bad value was made: follow `state` back to the last assignment before line 15.',
    ],
    explanation:
      'The first frame, `countLabel (todos.mjs:10:16)`, is where the crash happened, and "reading \'items\'" says `state` itself was undefined. Line 15 passed the result of line 14, and the reducer has no case and no default for "toggle", so it returned undefined. The cause is two frames away from the symptom, which is why you read the value back to where it was produced instead of patching line 10 with `state?.items`.',
  }),
];

// ---------------------------------------------------------------- lifting-state (reading-errors)
const TAG_TRACE = code`
  file:///app/src/tags.mjs:2
    return '#' + tag.label.toUpperCase();
                           ^

  TypeError: Cannot read properties of undefined (reading 'toUpperCase')
      at formatTag (file:///app/src/tags.mjs:2:26)
      at Array.map (<anonymous>)
      at TagList (file:///app/src/tags.mjs:5:15)
      at file:///app/src/tags.mjs:7:13
      at ModuleJob.run (node:internal/modules/esm/module_job:274:25)
`;

export const liftingExtras = [
  fillEx({
    slug: 'fill-read-list-trace',
    title: 'Read the trace: a list item with the wrong shape',
    skills: ['reading-errors', 'react-rendering'],
    mode: 'text',
    difficulty: 2,
    prompt:
      'A list component crashed while rendering. Here is `tags.mjs` and the trace it printed.\n\n' +
      '```js\n' +
      '1  function formatTag(tag) {\n' +
      "2    return '#' + tag.label.toUpperCase();\n" +
      '3  }\n' +
      '4  function TagList({ tags }) {\n' +
      "5    return tags.map(formatTag).join(' ');\n" +
      '6  }\n' +
      "7  console.log(TagList({ tags: [{ label: 'react' }, { name: 'hooks' }] }));\n" +
      '```\n\n' +
      '```text\n' + TAG_TRACE + '\n```',
    template:
      'The first frame in our own code is the function ___ on line ___. The property being read was toUpperCase, so the expression that was undefined is ___. ' +
      'The frame "Array.map (<anonymous>)" is built-in code that called our function for each element; the element that crashed it is tags[___], which has a name property instead of a label.',
    blanks: [['formatTag', 'formatTag()'], ['2'], ['tag.label'], ['1']],
    hints: [
      'In "Cannot read properties of undefined (reading \'toUpperCase\')", the thing before `.toUpperCase` is what was undefined.',
      'tags[0] has a label, so look at the next element.',
    ],
    explanation:
      'The top frame `formatTag (tags.mjs:2:26)` points at the crash, and column 26 is the `.toUpperCase` call, so `tag.label` was undefined (not `tag`, which would read "reading \'label\'"). `Array.map (<anonymous>)` is a built-in frame with no file: it only shows how execution got there. The bad data is the second tag, index 1, so the fix belongs in the data or a guard for that shape, not in `TagList`.',
  }),
];

// ---------------------------------------------------------------- derived-state
const CART_BUGGY = code`
  export const initialCart = { items: [], total: 0 };

  export function cartReducer(state, action) {
    switch (action.type) {
      case 'add':
        return {
          items: [...state.items, action.item],
          total: state.total + action.item.price * action.item.qty,
        };
      case 'setQty':
        return { ...state, items: state.items.map((i) => (i.id === action.id ? { ...i, qty: action.qty } : i)) };
      case 'remove':
        return { ...state, items: state.items.filter((i) => i.id !== action.id) };
      default:
        return state;
    }
  }

  export function selectTotal(state) {
    return state.total;
  }
`;
const CART_FIXED = code`
  export const initialCart = { items: [] };

  export function cartReducer(state, action) {
    switch (action.type) {
      case 'add':
        return { items: [...state.items, action.item] };
      case 'setQty':
        return { ...state, items: state.items.map((i) => (i.id === action.id ? { ...i, qty: action.qty } : i)) };
      case 'remove':
        return { ...state, items: state.items.filter((i) => i.id !== action.id) };
      default:
        return state;
    }
  }

  export function selectTotal(state) {
    return state.items.reduce((sum, i) => sum + i.price * i.qty, 0);
  }
`;
const RUN_CART = `const run = (actions) => actions.reduce((s, a) => mod.cartReducer(s, a), mod.initialCart);
const pen = { id: 1, price: 250, qty: 2 }, ink = { id: 2, price: 100, qty: 1 };`;

const NOTES = [{ id: 1, title: 'Draft' }, { id: 2, title: 'Ideas' }, { id: 3, title: 'Todo' }];

export const derivedExtras = [
  fixEx({
    slug: 'fix-stale-cart-total',
    title: 'Fix the cart total that drifts',
    skills: ['derived-state', 'reducers'],
    prompt: code`
      The cart below stores \`total\` next to \`items\`. Users report that after changing a quantity or removing a line, the total shown is wrong.

      Fix it by deriving the total instead of storing it:
      - \`initialCart\` and every state the reducer returns hold only \`items\` (no \`total\` field).
      - \`selectTotal(state)\` computes the sum of \`price * qty\` over \`state.items\` (prices are integer cents).
      - The \`add\`, \`setQty\` and \`remove\` actions keep working, and unknown actions return the same state.
    `,
    buggy: CART_BUGGY,
    fixed: CART_FIXED,
    tests: [
      {
        name: 'adding lines totals them',
        code: `
          assert.equal(typeof mod.cartReducer, 'function', 'export cartReducer');
          ${RUN_CART}
          const s = run([{ type: 'add', item: pen }, { type: 'add', item: ink }]);
          assert.equal(mod.selectTotal(s), 600);
        `,
      },
      {
        name: 'edge: changing a quantity updates the total',
        code: `
          ${RUN_CART}
          const s = run([{ type: 'add', item: pen }, { type: 'add', item: ink }, { type: 'setQty', id: 1, qty: 5 }]);
          assert.equal(mod.selectTotal(s), 1350, 'the total drifted after setQty');
        `,
      },
      {
        name: 'edge: removing a line updates the total',
        code: `
          ${RUN_CART}
          const s = run([{ type: 'add', item: pen }, { type: 'add', item: ink }, { type: 'remove', id: 1 }]);
          assert.equal(mod.selectTotal(s), 100, 'the total drifted after remove');
          assert.equal(mod.selectTotal(mod.initialCart), 0);
        `,
      },
      {
        name: 'edge: state stores only items, never a copy of the total',
        code: `
          ${RUN_CART}
          const s = run([{ type: 'add', item: pen }, { type: 'setQty', id: 1, qty: 3 }, { type: 'nope' }]);
          assert.deepStrictEqual(Object.keys(mod.initialCart), ['items']);
          assert.deepStrictEqual(Object.keys(s), ['items'], 'derive the total in selectTotal; do not keep a total field');
          assert.equal(mod.cartReducer(s, { type: 'nope' }), s);
        `,
      },
    ],
    hints: [
      'Which actions change `items` but forget `total`? Rather than patching each one, ask whether `total` needs to be stored at all.',
      'Delete the `total` field everywhere and make `selectTotal` reduce over `state.items`.',
    ],
    explanation:
      'The total is a pure function of the items, so storing it creates a second copy that every action must remember to update; `setQty` and `remove` forgot, and the copy drifted. Computing it in a selector during render means there is nothing to keep in sync, and a new action can never reintroduce the bug. Patching the two actions would fix today\'s symptom but leaves the trap for the next action someone adds.',
  }),
  codeEx({
    slug: 'selected-note-by-id',
    title: 'Store the selected id, derive the selected note',
    skills: ['derived-state', 'reducers'],
    prompt: code`
      A notes screen shows a list and the selected note in a side panel. Export:

      - \`notesReducer(state, action)\` over state \`{ notes, selectedId }\`. Actions:
        - \`{ type: 'select', id }\` sets \`selectedId\`.
        - \`{ type: 'rename', id, title }\` changes that note's title (new arrays and objects, no mutation).
        - \`{ type: 'loaded', notes }\` replaces the whole list with fresh notes from the server.
        - \`{ type: 'remove', id }\` removes that note.
        - anything else returns \`state\` unchanged.
      - \`selectSelected(state)\` returns the note whose id is \`selectedId\`, or \`null\` when none matches.

      State has exactly the two keys \`notes\` and \`selectedId\`: the panel must always show the current version of the selected note, so do not keep a copy of the note object in state.
    `,
    starter: code`
      export function notesReducer(state, action) {
        // your code here
      }

      export function selectSelected(state) {
        // your code here
      }
    `,
    solution: code`
      export function notesReducer(state, action) {
        switch (action.type) {
          case 'select':
            return { ...state, selectedId: action.id };
          case 'rename':
            return { ...state, notes: state.notes.map((n) => (n.id === action.id ? { ...n, title: action.title } : n)) };
          case 'loaded':
            return { ...state, notes: action.notes };
          case 'remove':
            return { ...state, notes: state.notes.filter((n) => n.id !== action.id) };
          default:
            return state;
        }
      }

      export function selectSelected(state) {
        return state.notes.find((n) => n.id === state.selectedId) ?? null;
      }
    `,
    tests: [
      {
        name: 'select shows the chosen note',
        code: `
          assert.equal(typeof mod.notesReducer, 'function', 'export notesReducer');
          assert.equal(typeof mod.selectSelected, 'function', 'export selectSelected');
          const s = mod.notesReducer(Object.freeze({ notes: ${JSON.stringify(NOTES)}, selectedId: null }), { type: 'select', id: 2 });
          assert.deepStrictEqual(mod.selectSelected(s), { id: 2, title: 'Ideas' });
        `,
      },
      {
        name: 'edge: renaming the selected note updates the panel',
        code: `
          let s = { notes: ${JSON.stringify(NOTES)}, selectedId: null };
          for (const a of [{ type: 'select', id: 2 }, { type: 'rename', id: 2, title: 'Big ideas' }]) s = mod.notesReducer(s, a);
          assert.deepStrictEqual(mod.selectSelected(s), { id: 2, title: 'Big ideas' }, 'the panel shows a stale copy of the note');
        `,
      },
      {
        name: 'edge: a server reload and a removal',
        code: `
          let s = { notes: ${JSON.stringify(NOTES)}, selectedId: null };
          s = mod.notesReducer(s, { type: 'select', id: 3 });
          s = mod.notesReducer(s, { type: 'loaded', notes: [{ id: 3, title: 'Todo (edited on phone)' }, { id: 4, title: 'New' }] });
          assert.deepStrictEqual(mod.selectSelected(s), { id: 3, title: 'Todo (edited on phone)' });
          s = mod.notesReducer(s, { type: 'remove', id: 3 });
          assert.equal(mod.selectSelected(s), null, 'a removed note must not stay in the panel');
        `,
      },
      {
        name: 'edge: state keeps only notes and selectedId, without mutation',
        code: `
          const deepFreeze = (v) => { if (v && typeof v === 'object') { Object.freeze(v); Object.values(v).forEach(deepFreeze); } return v; };
          let s = deepFreeze({ notes: ${JSON.stringify(NOTES)}, selectedId: null });
          for (const a of [{ type: 'select', id: 1 }, { type: 'rename', id: 1, title: 'Final' }]) s = deepFreeze(mod.notesReducer(s, a));
          assert.deepStrictEqual(Object.keys(s).sort(), ['notes', 'selectedId']);
          assert.equal(mod.notesReducer(s, { type: 'unknown' }), s);
        `,
      },
    ],
    hints: [
      'The reducer never needs to look at the selected note: `select` only stores an id.',
      'selectSelected: `state.notes.find((n) => n.id === state.selectedId) ?? null`.',
    ],
    explanation:
      'An id cannot go stale: whatever happens to the list (a rename, a reload from the server, a removal), looking the id up during render finds the current note or nothing. A stored copy of the note object would need updating in every action that touches notes, and the reload and remove paths are the ones that usually get forgotten. Keeping the minimal fact (`selectedId`) and deriving the rest is the same rule as computing totals instead of storing them.',
  }),
  outputEx({
    slug: 'output-stale-selected-copy',
    title: 'Predict the output: the stored copy',
    skills: ['derived-state', 'immutability'],
    difficulty: 2,
    code: code`
      const notes = [{ id: 1, title: 'Draft' }, { id: 2, title: 'Ideas' }];
      let state = { notes, selected: notes[0], selectedId: 1 };

      // rename note 1, immutably
      state = {
        ...state,
        notes: state.notes.map((n) => (n.id === 1 ? { ...n, title: 'Final' } : n)),
      };

      const derived = state.notes.find((n) => n.id === state.selectedId);
      console.log('stored copy: ' + state.selected.title);
      console.log('derived: ' + derived.title);
      console.log(state.selected === state.notes[0]);
    `,
    hints: [
      'The immutable rename builds a NEW object for note 1; what does `state.selected` still point at?',
      'The derived lookup runs after the rename, on the new list.',
    ],
    explanation:
      '`state.selected` still points at the old note object, because the immutable update replaced note 1 with a new object and left the stored reference alone, so it prints Draft. The lookup by id runs on the current list and finds Final. The two no longer refer to the same object (false), which is exactly how a side panel ends up showing an old title while the list shows the new one.',
  }),
];
