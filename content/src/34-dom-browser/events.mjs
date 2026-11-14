import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, MINI_DOM, withItems } from './_kit.mjs';
import { PROPAGATION, DELEGATION } from './_real.mjs';
import { keyboardFocus } from './new-lessons.mjs';

const C = 'dom-browser/events';

const PATH = ['app', 'list', 'item'];
// app > list > item, test tree for the linked mini DOM
const TREE = `
const item = mk('li', { id: 'item' }, mk('button', { id: 'btn', class: 'remove' }, 'x'));
const list = mk('ul', { id: 'list' }, item);
const app = mk('div', { id: 'app' }, list);
const btn = item.children[0];
const log = [];
`;

// ---------------------------------------------------------------- Lesson 1

const propagation = lesson('propagation', 'Capture, Target and Bubble', `
## How an event travels

When you click a button inside a list, the click does not happen only on the button. The browser computes the **propagation path** from the window down to the target and sends the event along it in three phases:

1. **Capture**: from the top of the tree down to the target's parent. Only listeners registered with \`{ capture: true }\` run here.
2. **Target**: at the element that was clicked (\`event.target\`). Capture listeners on the target run first, then ordinary ones.
3. **Bubble**: back up from the target's parent to the top. Ordinary (non-capture) listeners run here. Events like \`focus\` and \`mouseenter\` have \`bubbles: false\` and skip this phase.

While a listener runs, \`event.currentTarget\` is the node whose listener is running, and \`event.target\` stays the original element.

Node has \`EventTarget\` but no tree, so this lesson simulates propagation over plain objects. The ordering rules are the real ones from the DOM specification.

### Worked example

\`\`\`text
path: app > list > item       (item is the target)
listeners: app (capture) "A", list (bubble) "L", item (bubble) "I", app (bubble) "B"
\`\`\`

1. Capture visits \`app\`, then \`list\`. Only \`A\` is a capture listener, so \`A\` fires.
2. Target phase at \`item\`: \`I\` fires.
3. Bubble visits \`list\` (\`L\`), then \`app\` (\`B\`).

Order: \`A, I, L, B\`.

### Stopping propagation

\`event.stopPropagation()\` lets the remaining listeners **on the current node** finish, then stops the event before the next node. \`stopImmediatePropagation()\` stops right away, skipping even the remaining listeners on the same node. Neither one cancels the default action. That is \`preventDefault()\`, and it only works when the event is \`cancelable\`.

### Common mistakes

- Expecting a parent's ordinary listener to run before the child's. Bubbling goes child first.
- Calling \`stopPropagation\` "to be safe". It breaks delegated listeners and analytics higher up.
- Confusing \`stopPropagation\` (stop travelling) with \`preventDefault\` (cancel the browser's default behavior).
`, [
  quiz({
    slug: 'quiz-bubble-order',
    prompt: 'A `<button>` sits inside a `<form>` inside a `<div>`. Each has an ordinary `click` listener (no capture). In what order do they run when the button is clicked?',
    options: ['button, form, div', 'div, form, button', 'Only the button\'s listener runs', 'All three at the same time, in registration order'],
    answer: 0,
    hints: ['Ordinary listeners run in the target and bubble phases.'],
    explanation: 'Without capture, the target\'s listener runs first and the event bubbles outward: button, then form, then div. Capture listeners would run on the way down, before the target.',
    skills: ['dom-events'],
  }),
  outputEx({
    slug: 'output-real-eventtarget',
    prompt: 'This uses Node\'s real `EventTarget` and `Event`, the same classes browsers have. Predict the output.',
    code: code`
      const t = new EventTarget();
      t.addEventListener('ping', () => console.log('first'));
      t.addEventListener('ping', (e) => { console.log('second'); e.stopImmediatePropagation(); });
      t.addEventListener('ping', () => console.log('third'));
      t.addEventListener('save', (e) => e.preventDefault());
      t.dispatchEvent(new Event('ping'));
      console.log(t.dispatchEvent(new Event('save', { cancelable: true })));
      console.log(t.dispatchEvent(new Event('save')));`,
    hints: ['`dispatchEvent` returns `false` only when a cancelable event was prevented.'],
    explanation: 'Listeners on one target run in registration order until `stopImmediatePropagation` halts the rest, so "third" never prints. `dispatchEvent` returns `false` when a cancelable event had `preventDefault()` called; on a non-cancelable event, `preventDefault` does nothing and it returns `true`.',
    skills: ['dom-events'],
  }),
  stepsEx({
    slug: 'worked-firing-order', tier: 'core',
    title: 'Predicting listener order',
    prompt: 'Path `app > list > item`, target `item`. Listeners in registration order: `item` bubble "I", `app` capture "A", `list` capture "Lc", `item` capture "Ic", `list` bubble "L". Find the firing order.',
    steps: [
      { text: 'Capture phase first: walk from `app` down to `list` (the target\'s parent) and run only capture listeners.',
        question: 'Which listeners fire during capture?', options: ['A, Lc', 'A, Lc, Ic', 'I, A'], answer: 0 },
      { text: 'Capture gives `A, Lc`. `Ic` is a capture listener, but it sits on the target, so it runs in the **target** phase.',
        question: 'At the target, what is the order of `I` (registered first) and `Ic`?', options: ['I then Ic, in registration order', 'Ic then I, capture listeners first', 'Only I runs; Ic waits for capture'], answer: 1 },
      { text: 'At the target, capture listeners run before non-capture ones (current DOM spec behavior), so `Ic, I`.',
        question: 'What fires in the bubble phase?', options: ['L only', 'L, A', 'Lc, A'], answer: 0 },
      { text: 'Bubble visits `list` then `app`, running non-capture listeners: only `L`. Full order: **A, Lc, Ic, I, L**.' },
    ],
    hints: ['The target is visited once, but both kinds of listener run there.'],
    explanation: 'Sort listeners by phase: capture on ancestors top-down, then the target (capture first), then non-capture on ancestors bottom-up. Registration order only breaks ties on the same node and phase.',
    skills: ['dom-events'],
  }),
  drill({
    slug: 'phase-stops', title: 'List the stops on the path', difficulty: 1,
    prompt: 'Export `phaseStops(path, bubbles)`. `path` is an array of node ids from the root to the target. Return the stops the event makes as `"id:phase"` strings: `capture` for each ancestor top-down, `target` once for the target, then `bubble` for each ancestor bottom-up, but only when `bubbles` is true.',
    fn: 'phaseStops', params: 'path, bubbles',
    sol: code`
      export function phaseStops(path, bubbles) {
        const ancestors = path.slice(0, -1);
        const target = path[path.length - 1];
        const out = ancestors.map((id) => id + ':capture');
        out.push(target + ':target');
        if (bubbles) for (const id of [...ancestors].reverse()) out.push(id + ':bubble');
        return out;
      }`,
    cases: [
      [[PATH, true], ['app:capture', 'list:capture', 'item:target', 'list:bubble', 'app:bubble']],
      [[PATH, false], ['app:capture', 'list:capture', 'item:target']],
      [[['solo'], true], ['solo:target']],
      [[['html', 'body', 'input'], false], ['html:capture', 'body:capture', 'input:target']],
    ],
    hints: ['Split the path into ancestors and the target.', 'Reverse a copy of the ancestors for the bubble phase.'],
    why: 'The path is computed once, before any listener runs. Capture walks it forward, the target is visited in the middle, and bubbling walks it backwards. Non-bubbling events such as `focus` stop after the target.',
    skills: ['dom-events'],
  }),
  drill({
    slug: 'firing-order', title: 'Firing order of listeners',
    prompt: 'Export `firingOrder(path, listeners)`. `path` lists node ids root to target. `listeners` is an array of `{ node, capture, name }` in registration order. Return the names in the order they fire for an event that bubbles. On the target, capture listeners fire before non-capture ones.',
    fn: 'firingOrder', params: 'path, listeners',
    sol: code`
      export function firingOrder(path, listeners) {
        const out = [];
        const fire = (id, capture) => {
          for (const l of listeners) if (l.node === id && l.capture === capture) out.push(l.name);
        };
        const target = path[path.length - 1];
        const ancestors = path.slice(0, -1);
        for (const id of ancestors) fire(id, true);
        fire(target, true);
        fire(target, false);
        for (const id of [...ancestors].reverse()) fire(id, false);
        return out;
      }`,
    cases: [
      [[PATH, [{ node: 'app', capture: true, name: 'A' }, { node: 'list', capture: false, name: 'L' }, { node: 'item', capture: false, name: 'I' }, { node: 'app', capture: false, name: 'B' }]], ['A', 'I', 'L', 'B']],
      [[PATH, [{ node: 'item', capture: false, name: 'I' }, { node: 'app', capture: true, name: 'A' }, { node: 'list', capture: true, name: 'Lc' }, { node: 'item', capture: true, name: 'Ic' }, { node: 'list', capture: false, name: 'L' }]], ['A', 'Lc', 'Ic', 'I', 'L']],
      [[PATH, [{ node: 'list', capture: false, name: 'L1' }, { node: 'list', capture: false, name: 'L2' }]], ['L1', 'L2']],
      [[PATH, [{ node: 'other', capture: false, name: 'X' }]], []],
    ],
    hints: ['Write a helper that fires every listener matching a node id and a capture flag.', 'Call it in phase order: ancestors capture, target capture, target bubble, ancestors reversed.'],
    why: 'Grouping by (node, phase) and visiting the groups in phase order reproduces the browser\'s algorithm. Inside a group, registration order wins, which is why `L1` fires before `L2`. Listeners on nodes outside the path never fire.',
    skills: ['dom-events'],
  }),
  tested({
    slug: 'composed-path', title: 'composedPath from parent links', difficulty: 1,
    prompt: 'Nodes now have `parent` links (the root\'s `parent` is `null`). Export `composedPath(target)` returning the array of nodes from `target` up to the root, target first, like the real `event.composedPath()`.',
    fn: 'composedPath', params: 'target',
    sol: code`
      export function composedPath(target) {
        const out = [];
        for (let n = target; n; n = n.parent) out.push(n);
        return out;
      }`,
    pre: MINI_DOM + TREE,
    tests: [
      ['button inside li inside ul inside div', `assert.deepStrictEqual(mod.composedPath(btn), [btn, item, list, app]);`],
      ['the root alone', `assert.deepStrictEqual(mod.composedPath(app), [app]);`],
      ['a middle node', `assert.deepStrictEqual(mod.composedPath(list), [list, app]);`],
    ],
    hints: ['Follow `parent` until it is `null`.'],
    why: 'Climbing parent links is how a browser builds the propagation path. The real `composedPath()` returns it target first and adds `document` and `window` at the end; reversing this array gives the capture order.',
    skills: ['dom-events'],
  }),
  tested({
    slug: 'basic-dispatch', title: 'A minimal dispatcher',
    prompt: [
      'Each node has `parent` and `listeners`, an array of `{ type, fn, capture }`.',
      'Export `dispatch(target, type)`. Build the path, then call matching listeners (`l.type === type`) in propagation order: capture listeners on ancestors top-down, then capture and then non-capture listeners on the target, then non-capture listeners on ancestors bottom-up.',
      'Pass every listener an event object with `type`, `target`, and the current `currentTarget` and `eventPhase` (1 capture, 2 target, 3 bubble). This event always bubbles.',
    ].join('\n\n'),
    fn: 'dispatch', params: 'target, type',
    sol: code`
      export function dispatch(target, type) {
        const path = [];
        for (let n = target; n; n = n.parent) path.unshift(n);
        const event = { type, target, currentTarget: null, eventPhase: 0 };
        const run = (node, phase, capture) => {
          event.currentTarget = node;
          event.eventPhase = phase;
          for (const l of node.listeners) if (l.type === type && l.capture === capture) l.fn(event);
        };
        for (const n of path.slice(0, -1)) run(n, 1, true);
        run(target, 2, true);
        run(target, 2, false);
        for (const n of path.slice(0, -1).reverse()) run(n, 3, false);
      }`,
    pre: MINI_DOM + TREE + `const rec = (name) => (e) => log.push(name + ':' + e.currentTarget.attrs.id + ':' + e.eventPhase + ':' + e.target.attrs.id);`,
    tests: [
      ['capture, target, bubble order with phases', `on(app, 'click', rec('A'), true); on(list, 'click', rec('L')); on(btn, 'click', rec('B')); on(app, 'click', rec('Ab'));
mod.dispatch(btn, 'click');
assert.deepStrictEqual(log, ['A:app:1:btn', 'B:btn:2:btn', 'L:list:3:btn', 'Ab:app:3:btn']);`],
      ['other event types are ignored', `on(list, 'keydown', rec('K')); on(list, 'click', rec('L'));
mod.dispatch(item, 'click');
assert.deepStrictEqual(log, ['L:list:3:item']);`],
      ['capture before non-capture on the target', `on(item, 'click', rec('I')); on(item, 'click', rec('Ic'), true);
mod.dispatch(item, 'click');
assert.deepStrictEqual(log, ['Ic:item:2:item', 'I:item:2:item']);`],
    ],
    hints: ['Build the path root-first with `unshift` while climbing parents.', 'One `run(node, phase, capture)` helper keeps the four loops short.'],
    why: 'The dispatcher is four passes over one precomputed path. Updating `currentTarget` and `eventPhase` before each node lets one shared event object tell every listener where it is, which is exactly what real listeners read.',
    skills: ['dom-events'],
  }),
  tested({
    slug: 'cancelable-real', title: 'Default actions with the real EventTarget',
    prompt: 'Export `trySubmit(target)`. Dispatch a **cancelable** `Event` named `"submit"` on `target` (a real `EventTarget`) and return `"sent"` if no listener prevented it, or `"blocked"` if one called `preventDefault()`.',
    fn: 'trySubmit', params: 'target',
    sol: code`
      export function trySubmit(target) {
        const ok = target.dispatchEvent(new Event('submit', { cancelable: true }));
        return ok ? 'sent' : 'blocked';
      }`,
    tests: [
      ['no listeners', `assert.equal(mod.trySubmit(new EventTarget()), 'sent');`],
      ['a listener prevents', `const t = new EventTarget(); t.addEventListener('submit', (e) => e.preventDefault()); assert.equal(mod.trySubmit(t), 'blocked');`],
      ['a listener that only observes', `const t = new EventTarget(); let seen = 0; t.addEventListener('submit', (e) => { seen++; assert.equal(e.cancelable, true, 'the event must be cancelable'); }); assert.equal(mod.trySubmit(t), 'sent'); assert.equal(seen, 1);`],
    ],
    hints: ['`new Event(type, { cancelable: true })`.', '`dispatchEvent` returns false when the default was prevented.'],
    why: 'In a browser, a form submits unless a submit listener calls `preventDefault()`. That only works because the submit event is cancelable. `dispatchEvent` reports the result through its return value, so code that fires its own events can honor a veto the same way.',
    skills: ['dom-events'],
  }),
  parsonsEx({
    slug: 'parsons-bubble-loop', title: 'The bubble pass',
    prompt: 'Arrange the lines into `bubble(path, type, event)`, which runs non-capture listeners on every ancestor of the target, nearest first. `path` is root-first and ends with the target.',
    lines: [
      'function bubble(path, type, event) {',
      '  for (let i = path.length - 2; i >= 0; i--) {',
      '    event.currentTarget = path[i];',
      '    for (const l of path[i].listeners) {',
      '      if (l.type === type && !l.capture) l.fn(event);',
      '    }',
      '  }',
      '}',
    ],
    distractors: ['  for (let i = 0; i < path.length - 1; i++) {'],
    hints: ['The last element of the path is the target; bubbling starts with its parent.'],
    explanation: 'Bubbling walks the path backwards starting at `length - 2`, the target\'s parent, and ends at the root. The distractor walks forward from the root, which is the capture order.',
    skills: ['dom-events'],
  }),
  spotEx({
    slug: 'spot-stop-too-late', title: 'stopPropagation ignored',
    prompt: 'A listener on `list` calls `event.stopPropagation()`, yet the listener on `app` still runs during bubbling. Click the buggy line.',
    code: code`
      function bubble(path, type, event) {
        let stopped = false;
        event.stopPropagation = () => { stopped = true; };
        for (let i = path.length - 2; i >= 0; i--) {
          for (const l of path[i].listeners) {
            if (l.type === type && !l.capture) l.fn(event);
          }
          stopped = false;
        }
      }`,
    bugLines: [8],
    hints: ['After a node finishes, what should happen if `stopped` is true?'],
    explanation: 'Line 8 resets the flag after every node, so a stop request is forgotten before the next ancestor. It should break out instead: `if (stopped) break;`. Remaining listeners on the same node still run, which is the correct `stopPropagation` behavior.',
    skills: ['debugging', 'dom-events'],
  }),
  fillEx({
    slug: 'fill-listener-options', title: 'Listener options and event methods',
    prompt: 'Complete the code using the real DOM API.',
    template: "// run during the capture phase\nform.addEventListener('click', onClick, { ___: true });\n// remove itself after the first call\nbtn.addEventListener('click', onOnce, { ___: true });\nfunction onSubmit(event) {\n  event.___();          // stop the browser's default action\n  event.___();          // do not reach ancestors\n}",
    blanks: [['capture'], ['once'], ['preventDefault'], ['stopPropagation']],
    hints: ['Two are listener options, two are event methods.'],
    explanation: '`capture: true` moves a listener to the capture phase and `once: true` removes it after one call. `preventDefault()` cancels the default action, and `stopPropagation()` stops the event before the next node. They are independent of each other.',
    skills: ['dom-events'],
  }),
  tested({
    slug: 'full-dispatch', title: 'Challenge: a spec-faithful dispatcher', difficulty: 3,
    prompt: [
      'Export `dispatch(target, type, options)` where `options` may contain `bubbles` (default `true`) and `cancelable` (default `false`). Nodes have `parent` and `listeners` (`{ type, fn, capture }`).',
      'Build one event object with `type`, `target`, `currentTarget`, `eventPhase` (1/2/3), `bubbles`, `cancelable`, `defaultPrevented`, and three methods:',
      '- `stopPropagation()`: finish the listeners for the current node and phase, then stop.',
      '- `stopImmediatePropagation()`: stop right now, skipping remaining listeners too.',
      '- `preventDefault()`: sets `defaultPrevented` to `true`, but only when `cancelable`.',
      'Order: capture on ancestors top-down, capture on target, non-capture on target, then (only if `bubbles`) non-capture on ancestors bottom-up. Iterate over a copy of each listener list. After dispatch, set `currentTarget` to `null` and `eventPhase` to 0. Return `!defaultPrevented`.',
    ].join('\n\n'),
    fn: 'dispatch', params: 'target, type, options = {}',
    sol: code`
      export function dispatch(target, type, { bubbles = true, cancelable = false } = {}) {
        const path = [];
        for (let n = target; n; n = n.parent) path.unshift(n);
        let stopped = false;
        let immediate = false;
        const event = {
          type, target, bubbles, cancelable,
          currentTarget: null, eventPhase: 0, defaultPrevented: false,
          stopPropagation() { stopped = true; },
          stopImmediatePropagation() { stopped = true; immediate = true; },
          preventDefault() { if (cancelable) event.defaultPrevented = true; },
        };
        const run = (node, phase, capture) => {
          if (stopped) return;
          event.currentTarget = node;
          event.eventPhase = phase;
          for (const l of [...node.listeners]) {
            if (l.type !== type || l.capture !== capture) continue;
            l.fn(event);
            if (immediate) break;
          }
        };
        const ancestors = path.slice(0, -1);
        for (const n of ancestors) run(n, 1, true);
        run(target, 2, true);
        run(target, 2, false);
        if (bubbles) for (const n of [...ancestors].reverse()) run(n, 3, false);
        event.currentTarget = null;
        event.eventPhase = 0;
        return !event.defaultPrevented;
      }`,
    pre: MINI_DOM + TREE + `const rec = (name, extra) => (e) => { log.push(name + ':' + e.eventPhase); if (extra) extra(e); };`,
    tests: [
      ['full order with phases', `on(app, 'click', rec('Ac'), true); on(btn, 'click', rec('B')); on(btn, 'click', rec('Bc'), true); on(list, 'click', rec('L')); on(app, 'click', rec('A'));
assert.equal(mod.dispatch(btn, 'click'), true);
assert.deepStrictEqual(log, ['Ac:1', 'Bc:2', 'B:2', 'L:3', 'A:3']);`],
      ['non-bubbling events skip the bubble phase', `on(app, 'focus', rec('Ac'), true); on(btn, 'focus', rec('B')); on(app, 'focus', rec('A'));
mod.dispatch(btn, 'focus', { bubbles: false });
assert.deepStrictEqual(log, ['Ac:1', 'B:2']);`],
      ['stopPropagation finishes the current node', `on(list, 'click', rec('L1', (e) => e.stopPropagation())); on(list, 'click', rec('L2')); on(app, 'click', rec('A'));
mod.dispatch(btn, 'click');
assert.deepStrictEqual(log, ['L1:3', 'L2:3']);`],
      ['stopImmediatePropagation skips siblings on the same node', `on(list, 'click', rec('L1', (e) => e.stopImmediatePropagation())); on(list, 'click', rec('L2')); on(app, 'click', rec('A'));
mod.dispatch(btn, 'click');
assert.deepStrictEqual(log, ['L1:3']);`],
      ['stopping in capture prevents the target', `on(app, 'click', rec('Ac', (e) => e.stopPropagation()), true); on(btn, 'click', rec('B'));
mod.dispatch(btn, 'click');
assert.deepStrictEqual(log, ['Ac:1']);`],
      ['preventDefault only counts when cancelable', `on(item, 'submit', (e) => e.preventDefault());
assert.equal(mod.dispatch(btn, 'submit'), true);
assert.equal(mod.dispatch(btn, 'submit', { cancelable: true }), false);`],
      ['event fields and reset after dispatch', `let seen; on(list, 'click', (e) => { seen = { t: e.target, c: e.currentTarget, b: e.bubbles }; });
const ev = []; on(app, 'click', (e) => ev.push(e));
mod.dispatch(btn, 'click');
assert.equal(seen.t, btn); assert.equal(seen.c, list); assert.equal(seen.b, true);
assert.equal(ev[0].currentTarget, null); assert.equal(ev[0].eventPhase, 0);`],
      ['a listener added during dispatch does not run on that node', `on(list, 'click', () => { log.push('first'); on(list, 'click', () => log.push('late')); });
mod.dispatch(btn, 'click');
assert.deepStrictEqual(log, ['first']);`],
    ],
    hints: ['Keep `stopped` and `immediate` flags in closure variables that the event methods set.', 'Check `stopped` at the start of each node and phase, and check `immediate` after each listener.', 'Copy the listener array (`[...node.listeners]`) so listeners added mid-dispatch wait until next time.'],
    why: 'This is the core of the DOM dispatch algorithm. The path is fixed before any listener runs, the stop flags are checked between nodes (and, for the immediate variant, between listeners), and `preventDefault` is only honored for cancelable events. Clearing `currentTarget` afterwards matches browsers, which is why logging an event later shows `currentTarget: null`.',
    skills: ['dom-events'],
  }),
  drill({
    slug: 'firing-with-stops', title: 'Firing order with stops',
    prompt: 'Export `firingWithStops(path, listeners)`. As in `firingOrder` (bubbling event, capture listeners before non-capture ones on the target), but a listener may have `stop: true` (it calls `stopPropagation`) or `stopImmediate: true` (it calls `stopImmediatePropagation`). Return the names that actually fire.',
    fn: 'firingWithStops', params: 'path, listeners',
    sol: code`
      export function firingWithStops(path, listeners) {
        const out = [];
        let stopped = false;
        const fire = (id, capture) => {
          if (stopped) return;
          for (const l of listeners) {
            if (l.node !== id || l.capture !== capture) continue;
            out.push(l.name);
            if (l.stopImmediate) { stopped = true; return; }
            if (l.stop) stopped = true;
          }
        };
        const target = path[path.length - 1];
        const ancestors = path.slice(0, -1);
        for (const id of ancestors) fire(id, true);
        fire(target, true);
        fire(target, false);
        for (const id of [...ancestors].reverse()) fire(id, false);
        return out;
      }`,
    cases: [
      [[PATH, [{ node: 'item', capture: false, name: 'I', stop: true }, { node: 'item', capture: false, name: 'I2' }, { node: 'list', capture: false, name: 'L' }]], ['I', 'I2']],
      [[PATH, [{ node: 'item', capture: false, name: 'I', stopImmediate: true }, { node: 'item', capture: false, name: 'I2' }, { node: 'list', capture: false, name: 'L' }]], ['I']],
      [[PATH, [{ node: 'app', capture: true, name: 'A', stop: true }, { node: 'item', capture: false, name: 'I' }]], ['A']],
      [[PATH, [{ node: 'item', capture: true, name: 'Ic', stop: true }, { node: 'item', capture: false, name: 'I' }]], ['Ic']],
      [[PATH, [{ node: 'list', capture: false, name: 'L' }, { node: 'app', capture: false, name: 'A' }]], ['L', 'A']],
    ],
    hints: ['Keep one `stopped` flag across all phases.', '`stop` lets the rest of the current group finish; `stopImmediate` returns at once.'],
    why: 'Propagation stops are checked between (node, phase) groups, while immediate stops are checked between listeners. Stopping in the target\'s capture group even prevents the target\'s own non-capture listeners, because they form the next group.',
    skills: ['dom-events'],
    reviewOf: `${C}/propagation/full-dispatch`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const delegation = lesson('delegation', 'Delegation, Defaults and Cleanup', `
## One listener for many elements

A todo list with 500 rows could add 500 click listeners. **Event delegation** adds one listener to the container and uses bubbling: every click inside the list reaches the container, and the listener works out which row was meant.

\`\`\`js
list.addEventListener('click', (event) => {
  const button = event.target.closest('button.remove');
  if (!button || !list.contains(button)) return; // a click elsewhere
  removeTodo(button.dataset.id);
});
\`\`\`

Walk through it:

1. \`event.target\` is the innermost element clicked. It might be an icon inside the button, not the button itself.
2. \`closest('button.remove')\` climbs from the target to the nearest matching ancestor, so clicks on the icon still count.
3. \`list.contains(button)\` guards against matching something outside the container.
4. \`event.currentTarget\` would be \`list\` here, always. That is why delegation reads \`target\`.

Delegation also works for rows added **later**, because the listener lives on the container, not on the rows. It uses less memory and needs no re-binding after re-renders.

### Cleaning up

Listeners keep their closures alive. A component that adds listeners to \`window\` must remove them when it goes away. Three rules matter:

- \`removeEventListener\` needs the **same function reference** and the same \`capture\` flag as the add call.
- Adding the same function, type, and capture flag twice is ignored. It is still one listener.
- An \`AbortController\` can remove many listeners at once: pass \`{ signal }\` to each \`addEventListener\` call, then call \`controller.abort()\`.

### Common mistakes

- Using \`event.currentTarget\` in a delegated handler. It is the container, not the clicked row.
- Comparing \`event.target.tagName === 'BUTTON'\`, which fails when the click lands on a child \`<svg>\`.
- Removing a listener with a new arrow function, which never matches the original.
- Delegating events that do not bubble, such as \`focus\`. Use \`focusin\` instead.
`, [
  quiz({
    slug: 'quiz-why-delegate',
    prompt: 'Rows are added to a list after page load. Which approach handles clicks on the new rows without extra code?',
    options: ['One listener on the list, using `event.target.closest()`', 'A click listener on each row, attached once when the page first loads', 'A capture-phase listener on each row so it runs before the button', 'Per-row listeners that call stopPropagation so clicks stop bubbling'],
    answer: 0,
    hints: ['Where does a click on a new row end up after bubbling?'],
    explanation: 'Clicks on any descendant bubble to the list, including rows created later. Listeners attached to rows at load time do not exist for rows that were added afterwards.',
    skills: ['dom-events'],
  }),
  flashcard({
    slug: 'card-target-vs-current',
    front: 'In a delegated click listener on `<ul>`, what are `event.target` and `event.currentTarget`?',
    back: '`event.target` is the innermost element that was clicked, such as a `<span>` inside an `<li>`. `event.currentTarget` is the element whose listener is running, which is always the `<ul>` here.',
    explanation: 'Delegation depends on `target`. `currentTarget` changes as the event travels and is `null` once dispatch ends.',
    skills: ['dom-events'],
  }),
  stepsEx({
    slug: 'worked-delegated-actions', tier: 'core',
    title: 'A delegated action handler',
    prompt: 'A table has buttons like `<button data-action="delete" data-id="7"><svg>…</svg></button>`. One listener on the table must run the right action for the right row.',
    steps: [
      { text: 'A user clicks the trash icon. The click\'s `event.target` is the `<svg>` (or a `<path>` inside it), not the button.',
        question: 'What finds the button from the svg?', options: ['`event.target.closest("[data-action]")`', '`event.currentTarget.querySelector("button")`', '`event.target.parentNode.parentNode`'], answer: 0 },
      { text: '`closest("[data-action]")` climbs to the nearest element with a `data-action` attribute, however deep the icon is nested. `parentNode` only goes up one level, and `currentTarget` is the table.',
        question: 'The user clicks empty table padding. What does `closest` return, and what should the handler do?', options: ['The table, so run its action', '`null`, so return early', 'It throws'], answer: 1 },
      { text: 'Clicks outside any button give `null`, so guard with `if (!btn) return;`. Then read `btn.dataset.action` and `btn.dataset.id`.',
        question: 'How should the handler choose what to run?', options: ['A chain of `if` checks on the button tag name and its text', 'Look up `btn.dataset.action` in a map of handlers', 'Add one more listener to the table per action type'], answer: 1 },
      { text: 'Final version:\n\n```js\nconst actions = { delete: (id) => remove(id), edit: (id) => openEditor(id) };\ntable.addEventListener(\'click\', (event) => {\n  const btn = event.target.closest(\'[data-action]\');\n  if (!btn || !table.contains(btn)) return;\n  actions[btn.dataset.action]?.(btn.dataset.id);\n});\n```' },
    ],
    hints: ['The clicked element can be deeper than the button.'],
    explanation: 'Delegation is a lookup: climb from the target to the nearest element that carries intent (`data-action`), guard against misses, then dispatch through a table of handlers. New rows and new actions need no new listeners.',
    skills: ['dom-events'],
  }),
  tested({
    slug: 'contains', title: 'Node.contains', difficulty: 1,
    prompt: 'Export `contains(ancestor, node)`: `true` if `node` is `ancestor` itself or sits anywhere below it (follow `parent` links), else `false`. `node` may be `null`.',
    fn: 'contains', params: 'ancestor, node',
    sol: code`
      export function contains(ancestor, node) {
        for (let n = node; n; n = n.parent) if (n === ancestor) return true;
        return false;
      }`,
    pre: MINI_DOM + TREE + `const other = mk('div', { id: 'other' });`,
    tests: [
      ['deep descendant', `assert.equal(mod.contains(app, btn), true);`],
      ['itself', `assert.equal(mod.contains(list, list), true);`],
      ['ancestor is not contained by descendant', `assert.equal(mod.contains(btn, app), false);`],
      ['unrelated tree and null', `assert.equal(mod.contains(app, other), false); assert.equal(mod.contains(app, null), false);`],
    ],
    hints: ['Climb from `node`, comparing each step to `ancestor`.'],
    why: 'Like the real `Node.contains`, a node contains itself. Climbing from the inner node is cheap (the tree depth) compared with searching every descendant of the ancestor.',
    skills: ['dom-events'],
  }),
  drill({
    slug: 'delegable-type', title: 'Pick an event that bubbles', difficulty: 1,
    prompt: 'Delegation needs events that bubble. Export `delegableType(type)`: map the non-bubbling `focus`, `blur`, `mouseenter`, and `mouseleave` to their bubbling counterparts `focusin`, `focusout`, `mouseover`, and `mouseout`. Return every other type unchanged.',
    fn: 'delegableType', params: 'type',
    sol: code`
      const BUBBLING = { focus: 'focusin', blur: 'focusout', mouseenter: 'mouseover', mouseleave: 'mouseout' };
      export function delegableType(type) {
        return BUBBLING[type] ?? type;
      }`,
    cases: [[['focus'], 'focusin'], [['blur'], 'focusout'], [['mouseenter'], 'mouseover'], [['mouseleave'], 'mouseout'], [['click'], 'click'], [['input'], 'input']],
    hints: ['A lookup object with a fallback is enough.'],
    why: '`focus` and `mouseenter` do not bubble, so a container listener never hears them from children. `focusin` and `mouseover` carry the same information and do bubble, which makes them the right choice for delegated handlers.',
    skills: ['dom-events'],
  }),
  tested({
    slug: 'delegate', title: 'Write delegate()',
    prompt: [
      'Export `delegate(container, selector, handler)`. Return a listener function `(event) => void` meant to be attached to `container`.',
      'When called, climb from `event.target` toward `container` and find the nearest element (not `container` itself) that matches `selector`: a tag (`"button"`), class (`".remove"`), or id (`"#x"`). If found, call `handler(event, match)`. If not, do nothing. Elements have `tag`, `attrs`, and `parent`.',
    ].join('\n\n'),
    fn: 'delegate', params: 'container, selector, handler',
    sol: code`
      function hit(n, s) {
        if (!n.tag) return false;
        if (s[0] === '#') return n.attrs.id === s.slice(1);
        if (s[0] === '.') return (n.attrs.class || '').split(/\\s+/).includes(s.slice(1));
        return n.tag === s;
      }
      export function delegate(container, selector, handler) {
        return (event) => {
          for (let n = event.target; n && n !== container; n = n.parent) {
            if (hit(n, selector)) { handler(event, n); return; }
          }
        };
      }`,
    pre: MINI_DOM + `
const icon = mk('i', { id: 'icon' });
const b1 = mk('button', { id: 'b1', class: 'remove' }, icon);
const li1 = mk('li', { id: 'li1' }, b1, mk('span', { id: 's1' }, 'Milk'));
const ul = mk('ul', { id: 'ul', class: 'remove' }, li1);
const calls = [];
const handler = (e, m) => calls.push(m.attrs.id);`,
    tests: [
      ['click on an icon inside the button', `mod.delegate(ul, '.remove', handler)({ target: icon }); assert.deepStrictEqual(calls, ['b1']);`],
      ['click directly on the button by tag', `mod.delegate(ul, 'button', handler)({ target: b1 }); assert.deepStrictEqual(calls, ['b1']);`],
      ['click elsewhere does nothing', `mod.delegate(ul, 'button', handler)({ target: li1.children[1] }); assert.deepStrictEqual(calls, []);`],
      ['the container itself never matches', `mod.delegate(ul, '.remove', handler)({ target: li1 }); assert.deepStrictEqual(calls, []);`],
      ['handler receives the event', `const ev = { target: icon }; let got; mod.delegate(ul, '#b1', (e) => { got = e; })(ev); assert.equal(got, ev);`],
      ['a click on a text node climbs to its element', `mod.delegate(ul, '#s1', handler)({ target: li1.children[1].children[0] }); assert.deepStrictEqual(calls, ['s1']);`],
    ],
    hints: ['Loop `for (let n = event.target; n && n !== container; n = n.parent)`.', 'Return after the first match so only the nearest one runs.'],
    why: 'This is the `closest` plus `contains` pattern in one loop: climbing stops at the container, so a matching container or anything outside it is never chosen. Passing the matched element saves every handler from repeating the lookup.',
    skills: ['dom-events', 'higher-order-functions'],
  }),
  drill({
    slug: 'active-listeners', title: 'What is still registered?',
    prompt: [
      'Export `activeListeners(ops)`. Each op is `{ op: "add" | "remove", type, fn, capture }` where `fn` is a name standing in for a function reference and `capture` defaults to `false` when missing.',
      'Apply the real rules: adding the same (type, fn, capture) twice keeps one listener; remove only removes an exact (type, fn, capture) match.',
      'Return an object mapping each type to its number of registered listeners, leaving out types with zero.',
    ].join('\n\n'),
    fn: 'activeListeners', params: 'ops',
    sol: code`
      export function activeListeners(ops) {
        const set = new Set();
        for (const o of ops) {
          const key = o.type + '|' + o.fn + '|' + Boolean(o.capture);
          if (o.op === 'add') set.add(key);
          else set.delete(key);
        }
        const out = {};
        for (const key of set) {
          const type = key.split('|')[0];
          out[type] = (out[type] || 0) + 1;
        }
        return out;
      }`,
    cases: [
      [[[{ op: 'add', type: 'click', fn: 'a' }, { op: 'add', type: 'click', fn: 'a' }]], { click: 1 }],
      [[[{ op: 'add', type: 'click', fn: 'a', capture: true }, { op: 'remove', type: 'click', fn: 'a' }]], { click: 1 }],
      [[[{ op: 'add', type: 'click', fn: 'a' }, { op: 'remove', type: 'click', fn: 'b' }, { op: 'add', type: 'keydown', fn: 'a' }]], { click: 1, keydown: 1 }],
      [[[{ op: 'add', type: 'scroll', fn: 'a' }, { op: 'remove', type: 'scroll', fn: 'a', capture: false }]], {}],
      [[[{ op: 'add', type: 'click', fn: 'a' }, { op: 'add', type: 'click', fn: 'a', capture: true }]], { click: 2 }],
    ],
    hints: ['A listener\'s identity is the triple (type, fn, capture).', 'A `Set` of string keys makes duplicates disappear.'],
    why: 'The browser identifies a listener by type, function reference, and capture flag. That is why `removeEventListener("click", () => {...})` never removes anything (a new function), and why a capture listener survives a remove call without `{ capture: true }`.',
    skills: ['dom-events'],
  }),
  tested({
    slug: 'abort-listeners', title: 'Remove many listeners with one abort()',
    prompt: 'Export `listenAll(target, types, handler)`. Add `handler` to the real `EventTarget` for every event type in `types`, all tied to one new `AbortController` through the `signal` option. Return the controller, so that `controller.abort()` removes every listener at once.',
    fn: 'listenAll', params: 'target, types, handler',
    sol: code`
      export function listenAll(target, types, handler) {
        const controller = new AbortController();
        for (const type of types) target.addEventListener(type, handler, { signal: controller.signal });
        return controller;
      }`,
    tests: [
      ['listeners fire before abort', `const t = new EventTarget(); const seen = []; mod.listenAll(t, ['a', 'b'], (e) => seen.push(e.type)); t.dispatchEvent(new Event('a')); t.dispatchEvent(new Event('b')); assert.deepStrictEqual(seen, ['a', 'b']);`],
      ['abort removes all of them', `const t = new EventTarget(); const seen = []; const c = mod.listenAll(t, ['a', 'b', 'c'], (e) => seen.push(e.type)); assert.ok(c instanceof AbortController, 'return the AbortController'); c.abort(); for (const x of ['a', 'b', 'c']) t.dispatchEvent(new Event(x)); assert.deepStrictEqual(seen, []);`],
      ['other listeners are unaffected', `const t = new EventTarget(); let other = 0; t.addEventListener('a', () => other++); mod.listenAll(t, ['a'], () => {}).abort(); t.dispatchEvent(new Event('a')); assert.equal(other, 1);`],
    ],
    hints: ['`target.addEventListener(type, handler, { signal: controller.signal })`.'],
    why: 'Passing a signal ties a listener\'s lifetime to the controller. One `abort()` cleans up every listener a component added, and you never have to keep the exact function references around for `removeEventListener`.',
    skills: ['dom-events', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-delegate', title: 'Delegated remove buttons',
    prompt: 'Arrange the lines into a delegated click listener that removes the todo whose `.remove` button (or any child of it) was clicked.',
    lines: [
      "list.addEventListener('click', (event) => {",
      "  const button = event.target.closest('.remove');",
      '  if (!button || !list.contains(button)) return;',
      '  removeTodo(button.dataset.id);',
      '});',
    ],
    distractors: ["  const button = event.currentTarget.closest('.remove');"],
    hints: ['Which property is the clicked element and which is the list?'],
    explanation: 'The lookup must start from `event.target`, the innermost clicked element. Starting from `event.currentTarget` would start at the list itself and could never find a button inside it.',
    skills: ['dom-events'],
  }),
  spotEx({
    slug: 'spot-remove-new-fn', title: 'The listener that never leaves',
    prompt: 'After `stop()` runs, resizing the window still logs `"resize"`. Click the buggy line.',
    code: code`
      function start() {
        window.addEventListener('resize', onResize);
      }
      function onResize() {
        console.log('resize');
      }
      function stop() {
        window.removeEventListener('resize', () => onResize());
      }`,
    bugLines: [8],
    hints: ['How does the browser decide which listener to remove?'],
    explanation: 'Line 8 passes a brand new arrow function, which was never added, so nothing is removed. Pass the same reference that was added: `window.removeEventListener("resize", onResize)`.',
    skills: ['debugging', 'dom-events'],
  }),
  matchEx({
    slug: 'match-event-props', title: 'Event properties',
    prompt: 'Match each event property with its meaning.',
    pairs: [
      ['`event.target`', 'Innermost element the event happened on'],
      ['`event.currentTarget`', 'Element whose listener is running now'],
      ['`event.eventPhase`', 'Number for capture, target, or bubble'],
      ['`event.defaultPrevented`', 'True after a successful preventDefault call'],
      ['`event.bubbles`', 'Whether the event travels back up the tree'],
      ['`event.cancelable`', 'Whether the default action can be vetoed'],
    ],
    hints: ['Two of these are fixed when the event is created.'],
    explanation: '`bubbles` and `cancelable` are set when the event is constructed. `target` stays fixed during dispatch, while `currentTarget` and `eventPhase` change at every stop. `defaultPrevented` records whether a cancelable event was vetoed.',
    skills: ['dom-events'],
  }),
  tested({
    slug: 'delegate-many', title: 'Challenge: a delegation router', difficulty: 3,
    prompt: [
      'Export `delegateMany(container, routes)`. `routes` is an array of `[selector, handler]` pairs, with simple selectors (`tag`, `.class`, `#id`). Return a listener `(event) => void`.',
      'When it runs:',
      '1. Collect the elements from `event.target` up to (not including) `container`. If you never reach `container`, the target is outside it, so do nothing.',
      '2. Visit those elements nearest first. For each, call every route whose selector matches, in route order, as `handler(event, element)`.',
      '3. If a handler calls `event.stopPropagation()`, finish the routes for the current element, then stop climbing. Also call the event\'s original `stopPropagation` so the real event stops too.',
    ].join('\n\n'),
    fn: 'delegateMany', params: 'container, routes',
    sol: code`
      function hit(n, s) {
        if (!n.tag) return false;
        if (s[0] === '#') return n.attrs.id === s.slice(1);
        if (s[0] === '.') return (n.attrs.class || '').split(/\\s+/).includes(s.slice(1));
        return n.tag === s;
      }
      export function delegateMany(container, routes) {
        return (event) => {
          const chain = [];
          let n = event.target;
          while (n && n !== container) { chain.push(n); n = n.parent; }
          if (n !== container) return;
          let stopped = false;
          const original = event.stopPropagation;
          event.stopPropagation = function () {
            stopped = true;
            if (original) original.call(event);
          };
          for (const node of chain) {
            for (const [selector, handler] of routes) if (hit(node, selector)) handler(event, node);
            if (stopped) break;
          }
        };
      }`,
    pre: MINI_DOM + `
const icon = mk('i', { id: 'icon', class: 'icon' });
const btn = mk('button', { id: 'del', class: 'action' }, icon);
const row = mk('tr', { id: 'row7', class: 'row' }, mk('td', { id: 'cell' }, btn));
const table = mk('table', { id: 't' }, row);
const outside = mk('div', { id: 'out' }, mk('button', { id: 'ob', class: 'action' }));
const log = [];
const rec = (name, fn) => (e, el) => { log.push(name + ':' + el.attrs.id); if (fn) fn(e); };
const ev = (target) => ({ target, realStops: 0, stopPropagation() { this.realStops++; } });`,
    tests: [
      ['nearest first, then outward', `mod.delegateMany(table, [['.row', rec('row')], ['button', rec('btn')]])(ev(icon)); assert.deepStrictEqual(log, ['btn:del', 'row:row7']);`],
      ['several routes on one element run in route order', `mod.delegateMany(table, [['.action', rec('a')], ['#del', rec('b')]])(ev(btn)); assert.deepStrictEqual(log, ['a:del', 'b:del']);`],
      ['stopPropagation finishes the element, then stops', `const e = ev(icon); mod.delegateMany(table, [['button', rec('b1', (x) => x.stopPropagation())], ['.action', rec('b2')], ['.row', rec('row')]])(e); assert.deepStrictEqual(log, ['b1:del', 'b2:del']); assert.equal(e.realStops, 1, 'call the original stopPropagation too');`],
      ['targets outside the container are ignored', `mod.delegateMany(table, [['.action', rec('a')]])(ev(outside.children[0])); assert.deepStrictEqual(log, []);`],
      ['the container is never a match', `mod.delegateMany(table, [['table', rec('t')], ['td', rec('td')]])(ev(icon)); assert.deepStrictEqual(log, ['td:cell']);`],
      ['a text-node target climbs to its element', `const cell = mk('td', { id: 'c2' }, 'note'); cell.parent = row; row.children.push(cell);
mod.delegateMany(table, [['#c2', rec('c')]])(ev(cell.children[0])); assert.deepStrictEqual(log, ['c:c2']);`],
    ],
    hints: ['Collect the chain first; only then do you know whether the target is inside the container.', 'Wrap `event.stopPropagation` with a function that sets your flag and calls the original.', 'Check the flag after finishing all routes for one element.'],
    why: 'A delegation router simulates bubbling inside one real listener. Collecting the chain first gives the containment check for free, nearest-first order mirrors real bubbling, and honoring `stopPropagation` per element keeps the router consistent with what handlers expect from native events.',
    skills: ['dom-events', 'higher-order-functions'],
  }),
  drill({
    slug: 'action-for', title: 'Resolve a data-action from a path',
    prompt: 'Export `actionFor(path)`. `path` is an array of elements `{ tag, attrs }` from the container down to the clicked element. Find the element nearest the click that has an `attrs["data-action"]`, and return `{ action, id }` where `id` is that same element\'s `attrs["data-id"]` (or `null` if missing). Return `null` if no element has an action.',
    fn: 'actionFor', params: 'path',
    sol: code`
      export function actionFor(path) {
        for (let i = path.length - 1; i >= 0; i--) {
          const a = path[i].attrs;
          if (a['data-action'] !== undefined) return { action: a['data-action'], id: a['data-id'] ?? null };
        }
        return null;
      }`,
    cases: [
      [[[{ tag: 'table', attrs: {} }, { tag: 'button', attrs: { 'data-action': 'delete', 'data-id': '7' } }, { tag: 'svg', attrs: {} }]], { action: 'delete', id: '7' }],
      [[[{ tag: 'table', attrs: { 'data-action': 'select' } }, { tag: 'td', attrs: {} }]], { action: 'select', id: null }],
      [[[{ tag: 'ul', attrs: { 'data-action': 'outer', 'data-id': '1' } }, { tag: 'li', attrs: { 'data-action': 'inner', 'data-id': '2' } }]], { action: 'inner', id: '2' }],
      [[[{ tag: 'div', attrs: {} }, { tag: 'span', attrs: {} }]], null],
    ],
    hints: ['Scan the path from the end, nearest the click.'],
    why: 'Searching from the clicked end gives the most specific action, which is what `closest("[data-action]")` returns. Reading the id from the same element keeps the action and its subject together, so an outer row id cannot leak into an inner button\'s action.',
    skills: ['dom-events'],
    reviewOf: `${C}/delegation/delegate-many`,
  }),
]);

export default module_('events', 'Events, Delegation and Keyboard', [withItems(propagation, PROPAGATION), withItems(delegation, DELEGATION), keyboardFocus]);
