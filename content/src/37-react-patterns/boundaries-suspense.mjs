import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, RUNTIME } from './_kit.mjs';

const C = 'react-patterns/boundaries-suspense';

const TEST_KIT = RUNTIME + `
const res = (d) => { let s = 'pending'; let v; d.promise.then((x) => { s = 'ok'; v = x; }, () => {}); return { read() { if (s === 'pending') throw d.promise; return v; } }; };
const el = (type, props = {}, children = []) => ({ type, props, children });`;

// ---------------------------------------------------------------- Lesson 1

const boundaries = lesson('error-boundaries', 'Error Boundaries', `
## One broken widget should not blank the page

If any component throws while rendering, React has no valid tree to show. Without help, it unmounts the whole app and the user sees an empty page. An **error boundary** is a component that catches errors thrown while rendering its subtree and shows a **fallback** instead, so the rest of the page keeps working.

In real React, an error boundary is a **class component** that defines \`static getDerivedStateFromError\` (to switch to the fallback) and usually \`componentDidCatch\` (to report the error). There is no hook equivalent, so most apps use the \`ErrorBoundary\` component from the \`react-error-boundary\` package rather than writing the class. This lesson models what any of them does. Conceptually, a boundary is a \`try/catch\` around rendering its children:

### Worked example

\`\`\`js
function renderBoundary(boundary, renderChildren) {
  try {
    return renderChildren(boundary.children);        // 1. render the subtree
  } catch (error) {
    boundary.props.onError?.(error);                 // 2. report it
    return boundary.props.fallback(error.message);   // 3. show the fallback
  }
}
\`\`\`

1. Rendering children may call many components; any of them may throw.
2. The boundary reports the error (to logging or monitoring) once.
3. The fallback replaces only this boundary's subtree. Siblings outside it render normally.

Because it is a \`try/catch\` around **rendering**, the nearest boundary above the failing component wins, and an error thrown by a fallback goes to the next boundary further up.

### What a boundary does not catch

- Errors in **event handlers**: they run later, after rendering finished. Use \`try/catch\` inside the handler.
- Errors in **async code** (rejected promises, timers): they also happen outside rendering. Catch them and store the error in state if the UI should show it.
- Errors in the boundary itself.

### Recovering

A fallback usually offers "Try again". Resetting clears the boundary's error and renders the children again. Boundaries can also reset automatically when **reset keys** change, for example when the user navigates to a different record.

### Common mistakes

- One boundary around the whole app. Any error then replaces everything; place boundaries around independent widgets too.
- Expecting a boundary to catch a failed \`fetch\` in an effect. It cannot, unless the error is stored and rethrown during render.
- Resetting without fixing the cause, so the same error fires again immediately.
`, [
  quiz({
    slug: 'quiz-boundary-scope',
    prompt: 'Which of these errors does an error boundary catch?',
    options: [
      'A child component throws while rendering because a prop is malformed',
      'A click handler throws after the user presses a button',
      'A promise from `fetch` rejects inside an effect',
      'A `setTimeout` callback throws five seconds later',
    ],
    answer: 0,
    hints: ['A boundary is a `try/catch` around rendering. When do the other three run?'],
    explanation: 'Boundaries only catch errors thrown during rendering (and lifecycle work tied to it). Event handlers, promise callbacks, and timers run later, outside the render call, so their errors never pass through the boundary\'s `try/catch`.',
  }),
  outputEx({
    slug: 'output-render-catch',
    prompt: '`render` imitates a boundary: it catches errors thrown while computing its content. Predict the output.',
    code: code`
      function render(name, fn) {
        try {
          return name + ': ' + fn();
        } catch (e) {
          return name + ' fallback (' + e.message + ')';
        }
      }
      const ok = () => 'ok';
      const broken = () => { throw new Error('bad data'); };
      console.log(render('A', ok));
      console.log(render('B', broken));
      console.log(render('C', () => render('inner', broken)));
      let later;
      console.log(render('D', () => { later = () => broken(); return 'clicked later'; }));
      try {
        later();
      } catch (e) {
        console.log('uncaught by boundary:', e.message);
      }`,
    hints: ['The nearest `try/catch` handles an error.', '`later` runs after `render("D", ...)` has already returned.'],
    explanation: 'B fails inside its own boundary and shows a fallback. In C, the inner boundary catches the error, so the outer one renders normally around the inner fallback. D only creates a function during render; calling it afterwards throws outside any boundary, just like an event handler.',
  }),
  stepsEx({
    slug: 'worked-nearest-boundary',
    title: 'Which boundary catches it?',
    prompt: 'The tree is:\n\n```\nAppBoundary\n  Header\n  WidgetBoundary\n    Chart   <- throws "no data"\n  Comments\n```\n\nBoth boundaries render `fallback(message)`.',
    steps: [
      { text: 'Rendering starts at `AppBoundary`, which wraps everything in a `try`. `Header` renders fine. Then `WidgetBoundary` starts its own `try` and renders `Chart`, which throws.',
        question: 'Which `catch` runs first?', options: ['WidgetBoundary\'s', 'AppBoundary\'s', 'Both at once'], answer: 0 },
      { text: 'The innermost `try` around the throw is `WidgetBoundary`\'s, so it catches "no data" and returns its fallback in place of `Chart`.',
        question: 'Does `Comments` still render?', options: ['Yes, the error was handled inside WidgetBoundary', 'No, rendering stops at the first error'], answer: 0 },
      { text: '`Comments` renders: from `AppBoundary`\'s point of view, `WidgetBoundary` returned normally. Now suppose the widget fallback itself throws while rendering.',
        question: 'Who catches an error thrown by WidgetBoundary\'s fallback?', options: ['WidgetBoundary again', 'AppBoundary', 'Nobody'], answer: 1 },
      { text: '`AppBoundary` catches it, because the fallback runs in WidgetBoundary\'s `catch` block, outside its own `try`. The whole page then shows the app-level fallback. Small boundaries contain failures; a top-level boundary is the last line of defense.' },
    ],
    hints: ['Errors travel up to the nearest enclosing `try`.'],
    explanation: 'Boundaries nest like `try/catch` blocks: the nearest one handles the error and everything outside it carries on. A failing fallback escapes to the next boundary up, which is why fallbacks should be simple.',
  }),
  drill({
    slug: 'reset-keys-changed', title: 'Did the reset keys change?', difficulty: 1,
    prompt: 'Export `resetKeysChanged(prev, next)`. Both are arrays. Return `true` when their lengths differ or any item differs by `Object.is`, otherwise `false`.',
    fn: 'resetKeysChanged', params: 'prev, next',
    sol: code`
      export function resetKeysChanged(prev, next) {
        if (prev.length !== next.length) return true;
        return next.some((key, i) => !Object.is(key, prev[i]));
      }`,
    cases: [
      [[['user-1'], ['user-1']], false],
      [[['user-1'], ['user-2']], true],
      [[[1, 'a'], [1]], true],
      [[[], []], false],
      [[[0, null], [0, null]], false],
    ],
    hints: ['This is the same check as a dependency list.'],
    why: 'Reset keys work like effect dependencies: when the record id or route changes, a boundary showing an error for the old data should clear itself and try rendering the new data.',
    skills: ['error-handling'],
  }),
  drill({
    slug: 'boundary-reducer', title: 'Boundary state transitions',
    prompt: [
      'Export `boundaryReducer(state, action)`. `state` is `{ error, resetKeys }` where `error` is `null` or a message string. Return a new state:',
      '- `{ type: "caught", message }`: store the message, unless an error is already shown (keep the first one; return `state` unchanged).',
      '- `{ type: "reset" }`: clear the error.',
      '- `{ type: "props", resetKeys }`: store the new keys; if an error is shown and the keys changed (length or any item by `Object.is`), clear the error.',
      '- anything else: return `state`.',
    ].join('\n'),
    fn: 'boundaryReducer', params: 'state, action',
    sol: code`
      export function boundaryReducer(state, action) {
        switch (action.type) {
          case 'caught':
            return state.error !== null ? state : { ...state, error: action.message };
          case 'reset':
            return { ...state, error: null };
          case 'props': {
            const prev = state.resetKeys;
            const next = action.resetKeys;
            const changed = prev.length !== next.length || next.some((k, i) => !Object.is(k, prev[i]));
            return { ...state, resetKeys: next, error: state.error !== null && changed ? null : state.error };
          }
          default:
            return state;
        }
      }`,
    cases: [
      [[{ error: null, resetKeys: [1] }, { type: 'caught', message: 'boom' }], { error: 'boom', resetKeys: [1] }],
      [[{ error: 'first', resetKeys: [1] }, { type: 'caught', message: 'second' }], { error: 'first', resetKeys: [1] }],
      [[{ error: 'boom', resetKeys: [1] }, { type: 'reset' }], { error: null, resetKeys: [1] }],
      [[{ error: 'boom', resetKeys: [1] }, { type: 'props', resetKeys: [2] }], { error: null, resetKeys: [2] }],
      [[{ error: 'boom', resetKeys: [1] }, { type: 'props', resetKeys: [1] }], { error: 'boom', resetKeys: [1] }],
      [[{ error: null, resetKeys: [1] }, { type: 'props', resetKeys: [2] }], { error: null, resetKeys: [2] }],
    ],
    hints: ['Handle each action type in its own branch.', 'For "props", compute whether the keys changed before building the new state.'],
    why: 'Keeping the first error avoids replacing the root cause with a follow-up failure. Clearing on a reset-key change gives automatic recovery when the user moves to different data, without a "Try again" click.',
    skills: ['reducers', 'error-handling'],
  }),
  tested({
    slug: 'with-boundary', title: 'Wrap a component in a boundary',
    prompt: 'Export `withBoundary(component, fallback, onError)`. Return a component `(props) => output` that returns `component(props)`, or, if it throws, calls `onError(error, props)` (when given) and returns `fallback(error)`.',
    fn: 'withBoundary', params: 'component, fallback, onError',
    sol: code`
      export function withBoundary(component, fallback, onError) {
        return (props) => {
          try {
            return component(props);
          } catch (error) {
            if (onError) onError(error, props);
            return fallback(error);
          }
        };
      }`,
    tests: [
      ['passes through normal output', `const Safe = mod.withBoundary((p) => 'Hello ' + p.name, () => 'oops');
assert.equal(Safe({ name: 'Ada' }), 'Hello Ada');`],
      ['renders the fallback and reports', `const reports = [];
const Price = (p) => { if (typeof p.cents !== 'number') throw new Error('bad price'); return '$' + p.cents / 100; };
const Safe = mod.withBoundary(Price, (e) => ({ type: 'span', props: { role: 'alert' }, children: [e.message] }), (e, p) => reports.push([e.message, p.id]));
assert.deepStrictEqual(Safe({ id: 7, cents: 'x' }), { type: 'span', props: { role: 'alert' }, children: ['bad price'] });
assert.deepStrictEqual(reports, [['bad price', 7]]);`],
      ['onError is optional', `const Safe = mod.withBoundary(() => { throw new Error('x'); }, () => null);
assert.equal(Safe({}), null);`],
    ],
    hints: ['Return a new function that wraps the call in `try/catch`.', "In the `catch`, call `onError(error, props)` only when `onError` was given, then return `fallback(error)`."],
    why: 'A higher-order wrapper is the function-component version of a boundary: the catch turns a crash into a fallback and the report gives you something to investigate. Passing `props` to `onError` records which input broke the component.',
    skills: ['error-handling', 'higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-boundary', title: 'A boundary as try/catch',
    prompt: 'Arrange the lines into `renderBoundary`, which renders the children, or reports the error and renders the fallback.',
    lines: [
      'function renderBoundary(boundary, renderChildren) {',
      '  try {',
      '    return renderChildren(boundary.children);',
      '  } catch (error) {',
      '    boundary.props.onError?.(error);',
      '    return boundary.props.fallback(error.message);',
      '  }',
      '}',
    ],
    distractors: ['  } finally {'],
    hints: ['Reporting must happen before the `return` in the catch block.'],
    explanation: 'The children render inside `try`, so any throw jumps to `catch`. The error is reported first, because nothing after a `return` runs, and then the fallback replaces the subtree. A `finally` block would run on success too, so it cannot be where the fallback lives.',
    skills: ['error-handling'],
  }),
  tested({
    slug: 'reporting-handler', title: 'Catch what boundaries cannot',
    prompt: 'Export `reportingHandler(handler, report)`. Return a function that calls `handler(...args)`. If it throws, call `report(error)` and return `undefined`. If it returns a promise, return a promise that resolves to the handler\'s result, or, if it rejects, calls `report(error)` and resolves to `undefined`. Other return values pass through.',
    fn: 'reportingHandler', params: 'handler, report',
    sol: code`
      export function reportingHandler(handler, report) {
        return (...args) => {
          try {
            const result = handler(...args);
            if (result && typeof result.then === 'function') {
              return result.then(undefined, (error) => {
                report(error);
                return undefined;
              });
            }
            return result;
          } catch (error) {
            report(error);
            return undefined;
          }
        };
      }`,
    tests: [
      ['passes values and arguments through', `const h = mod.reportingHandler((a, b) => a + b, () => {});
assert.equal(h(2, 3), 5);`],
      ['reports sync throws', `const reports = [];
const h = mod.reportingHandler(() => { throw new Error('click failed'); }, (e) => reports.push(e.message));
assert.equal(h(), undefined);
assert.deepStrictEqual(reports, ['click failed']);`],
      ['reports async rejections', `const reports = [];
const h = mod.reportingHandler(async () => { throw new Error('save failed'); }, (e) => reports.push(e.message));
assert.equal(await h(), undefined);
assert.deepStrictEqual(reports, ['save failed']);`],
      ['async success resolves normally', `const h = mod.reportingHandler(async (x) => x * 2, () => { throw new Error('should not report'); });
assert.equal(await h(21), 42);`],
    ],
    hints: ['Wrap the call in `try/catch` for synchronous errors.', 'Check whether the result has a `then` method, and attach a rejection handler.'],
    why: 'Event handlers and async work run outside rendering, so boundaries never see their errors. Wrapping handlers gives one consistent place to report them, and catching rejections avoids "unhandled rejection" crashes.',
    skills: ['error-handling', 'async-control-flow'],
  }),
  drill({
    slug: 'component-stack', title: 'Format a component stack', difficulty: 1,
    prompt: 'Export `componentStack(path)`. `path` lists component names from the root to the one that threw, such as `["App", "Page", "Chart"]`. Return the lines `"    in " + name` (four spaces) from the failing component up to the root, joined with `"\\n"`. An empty path gives `""`.',
    fn: 'componentStack', params: 'path',
    sol: code`
      export function componentStack(path) {
        return path.slice().reverse().map((name) => '    in ' + name).join('\\n');
      }`,
    cases: [
      [[['App', 'Page', 'Chart']], '    in Chart\n    in Page\n    in App'],
      [[['App']], '    in App'],
      [[[]], ''],
    ],
    hints: ['Copy before reversing so the input is not mutated.'],
    why: 'A component stack tells you where in the tree an error happened, which a JavaScript stack trace often cannot, because components are called by the renderer. Boundaries receive it alongside the error so logs can show both.',
  }),
  spotEx({
    slug: 'spot-async-handler', title: 'The boundary never shows',
    prompt: 'When `props.save()` rejects, the user sees nothing: no fallback, no message, only an "unhandled promise rejection" in the console. The button sits inside an error boundary. Click the line where the error escapes.',
    code: code`
      function SaveButton(props) {
        const onClick = async () => {
          await props.save();
          props.onSaved();
        };
        return el('button', { onClick }, ['Save']);
      }`,
    bugLines: [3],
    hints: ['When does this code run relative to rendering?'],
    explanation: 'The rejection surfaces at the `await` on line 3, inside an event handler that runs long after rendering, so no boundary can catch it. Wrap it in `try/catch` and store the error in state (render a message), or pass it to a reporting function.',
    skills: ['debugging', 'error-handling'],
  }),
  tested({
    slug: 'render-safe', title: 'Render with simple boundaries',
    prompt: [
      'Export `renderSafe(node)` returning an **array** of rendered nodes.',
      '- Strings render as themselves. `{ type: "Bomb", props: { message } }` throws `new Error(message)`.',
      '- `{ type: "Boundary", props: { fallback }, children }` renders its children (no wrapper). If rendering them throws, it renders `[{ type: "p", props: { role: "alert" }, children: [fallback + ": " + error.message] }]` instead.',
      '- Other elements render as `{ type, props, children }` with rendered, flattened children.',
      '- An error with no boundary above it propagates out of `renderSafe`.',
    ].join('\n'),
    fn: 'renderSafe', params: 'node',
    sol: code`
      export function renderSafe(node) {
        if (typeof node === 'string') return [node];
        const kids = (children) => (children ?? []).flatMap(renderSafe);
        if (node.type === 'Bomb') throw new Error(node.props.message);
        if (node.type === 'Boundary') {
          try {
            return kids(node.children);
          } catch (error) {
            return [{ type: 'p', props: { role: 'alert' }, children: [node.props.fallback + ': ' + error.message] }];
          }
        }
        return [{ type: node.type, props: node.props, children: kids(node.children) }];
      }`,
    pre: `const el = (type, props = {}, children = []) => ({ type, props, children });`,
    tests: [
      ['renders normally without errors', `assert.deepStrictEqual(mod.renderSafe(el('div', {}, ['hi', el('Boundary', { fallback: 'x' }, [el('b', {}, ['ok'])])])), [el('div', {}, ['hi', el('b', {}, ['ok'])])]);`],
      ['the nearest boundary replaces only its subtree', `const tree = el('main', {}, [
  el('Boundary', { fallback: 'Page failed' }, [
    el('h1', {}, ['Title']),
    el('Boundary', { fallback: 'Chart failed' }, [el('div', {}, [el('Bomb', { message: 'no data' })])]),
    el('p', {}, ['footer']),
  ]),
]);
assert.deepStrictEqual(mod.renderSafe(tree), [el('main', {}, [
  el('h1', {}, ['Title']),
  el('p', { role: 'alert' }, ['Chart failed: no data']),
  el('p', {}, ['footer']),
])]);`],
      ['errors without a boundary propagate', `assert.throws(() => mod.renderSafe(el('div', {}, [el('Bomb', { message: 'fatal' })])), /fatal/);`],
    ],
    hints: ['Return arrays so a boundary can contribute several children.', 'Only the `Boundary` branch needs a `try/catch`; other nodes let errors pass up.'],
    why: 'Putting the `try/catch` only around boundary children reproduces React\'s rule: the nearest boundary catches, everything outside it is untouched, and an error with no boundary takes the whole render down.',
    skills: ['error-handling', 'recursion'],
    reviewOf: `${C}/error-boundaries/render-boundaries`,
  }),
  matchEx({
    slug: 'match-error-sources', title: 'Where does the error go?',
    prompt: 'Match each error with what happens to it.',
    pairs: [
      ['A component throws while rendering', 'The nearest boundary above shows its fallback'],
      ['A click handler throws', 'Not caught; use try/catch inside the handler'],
      ['A fetch promise rejects in an effect', 'Not caught; handle the rejection and store it in state'],
      ['A boundary\'s own fallback throws', 'The next boundary further up catches it'],
      ['A component throws with no boundary anywhere above', 'The whole tree unmounts'],
    ],
    hints: ['Boundaries only see errors thrown during rendering.'],
    explanation: 'Render errors go to the nearest boundary, and a failing fallback goes one level further up. With no boundary at all, React unmounts the whole tree. Handler and async errors happen outside rendering, so you must catch them yourself.',
  }),
  tested({
    slug: 'render-boundaries', title: 'Challenge: boundaries with function components', difficulty: 3,
    prompt: [
      'Export `renderWithBoundaries(node)` returning an **array** of rendered nodes.',
      '- Strings render as themselves; `null` and `false` render nothing.',
      '- If `type` is a function, call `type({ ...props, children })` and render the result. It may throw.',
      '- `{ type: "Boundary", props: { fallback, onError? }, children }` renders its children with no wrapper. If that throws, call `onError(error.message)` when given, then render `fallback(error.message)` **outside** this boundary\'s protection, so an error thrown by the fallback goes to the next boundary up.',
      '- Other elements render as `{ type, props, children }` with rendered, flattened children.',
      '- An error with no boundary above it propagates.',
    ].join('\n'),
    fn: 'renderWithBoundaries', params: 'node',
    sol: code`
      export function renderWithBoundaries(node) {
        if (node === null || node === false) return [];
        if (typeof node === 'string') return [node];
        const kids = (children) => (children ?? []).flatMap(renderWithBoundaries);
        if (node.type === 'Boundary') {
          let failure = null;
          try {
            return kids(node.children);
          } catch (error) {
            failure = error;
          }
          if (node.props.onError) node.props.onError(failure.message);
          return renderWithBoundaries(node.props.fallback(failure.message));
        }
        if (typeof node.type === 'function') {
          return renderWithBoundaries(node.type({ ...node.props, children: node.children }));
        }
        return [{ type: node.type, props: node.props, children: kids(node.children) }];
      }`,
    pre: `const el = (type, props = {}, children = []) => ({ type, props, children });
const Price = (p) => { if (typeof p.cents !== 'number') throw new Error('bad price for ' + p.sku); return el('span', {}, ['$' + (p.cents / 100).toFixed(2)]); };
const Card = (p) => el('article', {}, p.children);
const Alert = (msg) => el('p', { role: 'alert' }, [msg]);`,
    tests: [
      ['components render through boundaries', `const tree = el('Boundary', { fallback: Alert }, [el(Card, {}, [el(Price, { sku: 'a', cents: 250 })])]);
assert.deepStrictEqual(mod.renderWithBoundaries(tree), [el('article', {}, [el('span', {}, ['$2.50'])])]);`],
      ['a failing component shows the nearest fallback and reports once', `const reports = [];
const tree = el('ul', {}, [
  el('Boundary', { fallback: Alert, onError: (m) => reports.push(m) }, [el(Price, { sku: 'a', cents: 'oops' })]),
  el('Boundary', { fallback: Alert }, [el(Price, { sku: 'b', cents: 100 })]),
]);
assert.deepStrictEqual(mod.renderWithBoundaries(tree), [el('ul', {}, [el('p', { role: 'alert' }, ['bad price for a']), el('span', {}, ['$1.00'])])]);
assert.deepStrictEqual(reports, ['bad price for a']);`],
      ['a failing fallback escalates to the outer boundary', `const BrokenFallback = () => { throw new Error('fallback broke'); };
const tree = el('Boundary', { fallback: (m) => el('h1', {}, ['App error: ' + m]) }, [
  el('nav', {}, ['menu']),
  el('Boundary', { fallback: () => el(BrokenFallback) }, [el(Price, { sku: 'z' })]),
]);
assert.deepStrictEqual(mod.renderWithBoundaries(tree), [el('h1', {}, ['App error: fallback broke'])]);`],
      ['errors outside any boundary propagate; null renders nothing', `assert.throws(() => mod.renderWithBoundaries(el(Card, {}, [el(Price, { sku: 'q' })])), /bad price for q/);
assert.deepStrictEqual(mod.renderWithBoundaries(el('div', {}, [null, false, 'x'])), [el('div', {}, ['x'])]);`],
    ],
    hints: ['Catch the error in the `try`, but render the fallback after the `try/catch` has finished.', 'A fallback function returns a node, which may itself be a component, so render its result recursively.'],
    why: 'Rendering the fallback outside the boundary\'s own `try` is the detail that makes boundaries nest correctly: a broken fallback cannot be caught by the boundary that is already failing, so it escalates. Reporting before rendering the fallback guarantees one report per caught error.',
    skills: ['error-handling', 'react-rendering'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const suspense = lesson('suspense-loading', 'Suspense-Style Data Loading', `
## Loading states as boundaries

Error boundaries catch **errors** thrown during render and show a fallback. Suspense applies the same idea to **waiting**: a component that needs data that is not ready yet *suspends*, and the nearest \`Suspense\` boundary above it shows a fallback (a spinner, a skeleton) until the data arrives. Then React renders the subtree again.

**How app code suspends in real React.** In React 19 a component suspends by calling \`use(promise)\`: if the promise is still pending, React stops rendering that component, shows the nearest \`Suspense\` fallback, and renders it again once the promise settles. The promise must be created outside render (passed in from a route loader, a parent, or a cache), or every render would start a new request. The other supported route is a Suspense-enabled library or framework (for example a data library's "suspense query" hook, or a framework's server components), which does the same thing for you.

**What this lesson models.** Under the hood, an older and still-visible mechanism makes the idea concrete: a \`read()\` that **throws a promise** when the data is not ready. The model boundary catches the thrown promise, shows the fallback, and waits for it before retrying. Throwing a promise is React's internal, undocumented protocol, not an API for application code; this lesson uses it because it makes the boundary logic visible in a few lines.

### Worked example (the internal mechanism)

\`\`\`js
function createResource(load) {
  let status = 'pending';
  let result;
  const promise = load().then(
    (value) => { status = 'success'; result = value; },
    (error) => { status = 'error'; result = error; },
  );
  return {
    read() {
      if (status === 'pending') throw promise;   // 1. not ready: suspend
      if (status === 'error') throw result;      // 2. failed: let an error boundary handle it
      return result;                             // 3. ready: plain synchronous value
    },
  };
}
\`\`\`

1. Throwing the promise tells the boundary *what* to wait for.
2. A failure becomes an ordinary thrown error, so error boundaries handle it.
3. When ready, \`read()\` returns synchronously, so the component code looks like the data was always there.

### Start loading early

If each component starts its own request only when it renders, a parent's data must arrive before its child even begins: a **waterfall**. Starting all requests up front (on navigation, or in a route loader) lets them run in parallel. A resource must also be **cached outside render**; creating it inside the component makes a new request on every retry.

### Transitions

When navigating, replacing the current page with a spinner feels worse than keeping the old page visible for a moment. A **transition** marks an update as non-urgent: React keeps showing the old content, with a pending indicator, until the new content is ready.

### Common mistakes

- Throwing promises from your own components in a real app. Use \`use(promise)\` or a Suspense-enabled library; the throw is an implementation detail.
- Creating the resource (or the promise passed to \`use\`) inside the component, so each retry starts a new request that never finishes in time.
- Wrapping every component in its own \`Suspense\`, so the page pops in piece by piece.
- Fetching in a child only after the parent's fetch finished (waterfalls).
`, [
  flashcard({
    slug: 'card-throw-promise', front: 'How does a component signal "my data is not ready yet" to a Suspense boundary?',
    back: 'In app code, by calling `use(promise)` (React 19) on a promise created outside render, or through a Suspense-enabled library or framework. React then stops rendering it, the nearest `Suspense` boundary shows its fallback, and the subtree renders again when the promise settles.',
    explanation: 'Internally the render is interrupted much like a thrown exception, which is what this lesson\'s `read()` model does by throwing a promise. That throw is React\'s implementation detail, not an API to call from your components. Either way the component stops at the line that needs the data, and the boundary, not the component, owns the loading UI.',
  }),
  quiz({
    slug: 'quiz-waterfall',
    prompt: '`Profile` fetches the user (300 ms) and, once it renders, its child `Posts` fetches the user\'s posts (400 ms). Both fetches start when their component first renders. About how long until posts appear?',
    options: ['About 700 ms', 'About 400 ms', 'About 300 ms', 'About 1,000 ms'],
    answer: 0,
    hints: ['When does `Posts` render for the first time?'],
    explanation: '`Posts` only renders after the user data arrives at 300 ms, so its 400 ms request starts then: 700 ms in total. Starting both requests together, when the route is entered, would show posts after about 400 ms.',
  }),
  stepsEx({
    slug: 'worked-suspend-retry',
    title: 'Suspend, fall back, retry',
    prompt: 'A page renders `Suspense(fallback = "Loading...")` around `UserCard`, which calls `userResource.read()`. The request takes 200 ms.',
    steps: [
      { text: 'First render: `UserCard` calls `read()`. The status is `pending`, so `read()` throws the request promise.',
        question: 'What does the page show?', options: ['"Loading..."', 'A crash', 'An empty card'], answer: 0 },
      { text: 'The `Suspense` boundary catches the thrown promise (it is a promise, not an Error), renders its fallback, and remembers the promise.',
        question: 'What does the boundary do when the promise resolves at 200 ms?', options: ['Renders the subtree again', 'Calls `UserCard` with the data as an argument', 'Nothing'], answer: 0 },
      { text: 'The boundary re-renders its children. `UserCard` calls `read()` again; the status is now `success`, so `read()` returns the user synchronously and the card renders.',
        question: 'If `UserCard` had created the resource inside its own body, what would the retry do?', options: ['Return the cached user', 'Start a new request and suspend again'], answer: 1 },
      { text: 'A resource created during render is a brand-new resource, with a new pending request, on every retry, so the card would suspend forever. Resources live in a cache outside the component, keyed by what they load (for example the user id).' },
    ],
    hints: ['Rendering is retried from scratch, so anything created during render is created again.'],
    explanation: 'Suspense is throw, catch, and retry. The retry only succeeds if the second render finds the same, now-finished request, which is why resources must be cached outside the component that reads them.',
  }),
  tested({
    slug: 'create-resource', title: 'A suspense resource',
    prompt: 'Export `createResource(loader)`. Call `loader()` once, immediately (it returns a promise). Return `{ read() }`: while pending, `read()` throws a promise that settles after the data is stored; after success it returns the value; after failure it throws the rejection error.',
    fn: 'createResource', params: 'loader',
    pre: TEST_KIT,
    sol: code`
      export function createResource(loader) {
        let status = 'pending';
        let result;
        const promise = loader().then(
          (value) => { status = 'success'; result = value; },
          (error) => { status = 'error'; result = error; },
        );
        return {
          read() {
            if (status === 'pending') throw promise;
            if (status === 'error') throw result;
            return result;
          },
        };
      }`,
    tests: [
      ['throws a thenable while pending, then returns the value', `const d = deferred();
const r = mod.createResource(() => d.promise);
let thrown;
try { r.read(); } catch (x) { thrown = x; }
assert.ok(thrown && typeof thrown.then === 'function', 'read() must throw a promise while pending');
d.resolve({ name: 'Ada' });
await thrown;
assert.deepStrictEqual(r.read(), { name: 'Ada' });`],
      ['throws the error after a failure', `const d = deferred();
const r = mod.createResource(() => d.promise);
let thrown;
try { r.read(); } catch (x) { thrown = x; }
d.reject(new Error('404'));
await thrown;
assert.throws(() => r.read(), /404/);`],
      ['loads once, eagerly', `let calls = 0;
const r = mod.createResource(() => { calls++; return Promise.resolve(1); });
assert.equal(calls, 1, 'the loader starts immediately');
await tick();
r.read(); r.read();
assert.equal(calls, 1);`],
    ],
    hints: ['Track `status` and `result` in the closure.', 'Attach both handlers with `.then(onSuccess, onError)` and keep the returned promise to throw.'],
    why: 'The thrown promise settles only after the status is updated, so a boundary that waits for it and retries will find the data ready. Throwing the stored error on failure hands the problem to the nearest error boundary.',
    skills: ['async-control-flow', 'closures'],
  }),
  tested({
    slug: 'resource-cache', title: 'A keyed resource cache',
    prompt: [
      'Export `createResourceCache(loader)` returning `{ read(key), preload(key), invalidate(key) }`. `loader(key)` returns a promise.',
      '- `read(key)` starts loading if needed, then behaves like a resource: throws the pending promise, throws the error, or returns the value.',
      '- `preload(key)` starts loading without throwing.',
      '- Each key is loaded at most once until `invalidate(key)` forgets it.',
    ].join('\n'),
    fn: 'createResourceCache', params: 'loader',
    pre: TEST_KIT,
    sol: code`
      export function createResourceCache(loader) {
        const entries = new Map();
        function load(key) {
          let entry = entries.get(key);
          if (!entry) {
            entry = { status: 'pending', result: undefined };
            entry.promise = loader(key).then(
              (value) => { entry.status = 'success'; entry.result = value; },
              (error) => { entry.status = 'error'; entry.result = error; },
            );
            entries.set(key, entry);
          }
          return entry;
        }
        return {
          read(key) {
            const entry = load(key);
            if (entry.status === 'pending') throw entry.promise;
            if (entry.status === 'error') throw entry.result;
            return entry.result;
          },
          preload(key) {
            load(key);
          },
          invalidate(key) {
            entries.delete(key);
          },
        };
      }`,
    tests: [
      ['dedupes per key', `const calls = [];
const cache = mod.createResourceCache((id) => { calls.push(id); return Promise.resolve('user ' + id); });
assert.throws(() => cache.read(1), (x) => typeof x.then === 'function');
assert.throws(() => cache.read(1), (x) => typeof x.then === 'function');
cache.preload(2);
await tick();
assert.equal(cache.read(1), 'user 1');
assert.equal(cache.read(2), 'user 2');
assert.deepStrictEqual(calls, [1, 2]);`],
      ['preload does not throw', `const cache = mod.createResourceCache(() => new Promise(() => {}));
assert.equal(cache.preload('x'), undefined);`],
      ['errors are thrown on read', `const cache = mod.createResourceCache(() => Promise.reject(new Error('down')));
cache.preload('a');
await tick();
assert.throws(() => cache.read('a'), /down/);`],
      ['invalidate refetches', `let n = 0;
const cache = mod.createResourceCache(() => Promise.resolve(++n));
cache.preload('k'); await tick();
assert.equal(cache.read('k'), 1);
cache.invalidate('k');
cache.preload('k'); await tick();
assert.equal(cache.read('k'), 2);`],
    ],
    hints: ['Store one entry per key in a `Map`, with its own status, result, and promise.', '`read` and `preload` share a `load(key)` helper.'],
    why: 'A keyed cache outside the component is what makes retries find the same request. `preload` lets a route start every request before rendering, which removes waterfalls, and `invalidate` is the hook for refreshing data after a change.',
    skills: ['caching', 'async-control-flow'],
  }),
  drill({
    slug: 'load-time', title: 'Waterfall or parallel?',
    prompt: 'Export `loadTime(tree, mode)`. Each node is `{ ms, children }`: a component whose data takes `ms` to load. In `"render"` mode a component starts loading only after its parent\'s data arrived, so the total is the slowest root-to-leaf sum. In `"preload"` mode every request starts at time 0, so the total is the largest single `ms`.',
    fn: 'loadTime', params: 'tree, mode',
    sol: code`
      export function loadTime(tree, mode) {
        const children = tree.children ?? [];
        if (mode === 'preload') {
          return Math.max(tree.ms, ...children.map((c) => loadTime(c, mode)));
        }
        const below = children.map((c) => loadTime(c, mode));
        return tree.ms + (below.length ? Math.max(...below) : 0);
      }`,
    cases: [
      [[{ ms: 300, children: [{ ms: 400, children: [] }] }, 'render'], 700],
      [[{ ms: 300, children: [{ ms: 400, children: [] }] }, 'preload'], 400],
      [[{ ms: 100, children: [{ ms: 200, children: [{ ms: 50, children: [] }] }, { ms: 300, children: [] }] }, 'render'], 400],
      [[{ ms: 100, children: [{ ms: 200, children: [{ ms: 50, children: [] }] }, { ms: 300, children: [] }] }, 'preload'], 300],
      [[{ ms: 80, children: [] }, 'render'], 80],
    ],
    hints: ['Recursion handles both modes.', 'Waterfall: add the slowest child path to your own time. Parallel: take the max of everything.'],
    why: 'Fetch-on-render chains requests along every path of the tree, so the deepest slow path decides the wait. Preloading collapses that to the single slowest request, which is the main reason frameworks load data per route rather than per component.',
    skills: ['async-control-flow', 'recursion'],
  }),
  parsonsEx({
    slug: 'parsons-suspense-catch', title: 'Catch a thrown promise',
    prompt: 'Arrange the lines into `renderSuspense`, which renders the children, or, if they suspend, records the promise and shows the fallback. Real errors must keep propagating.',
    lines: [
      'function renderSuspense(boundary, renderChildren, pending) {',
      '  try {',
      '    return renderChildren(boundary.children);',
      '  } catch (thrown) {',
      "    if (typeof thrown?.then !== 'function') throw thrown;",
      '    pending.push(thrown);',
      '    return boundary.props.fallback;',
      '  }',
      '}',
    ],
    distractors: ['    if (thrown instanceof Error) return boundary.props.fallback;'],
    hints: ['A Suspense boundary must not swallow real errors.', 'Check the kind of value before recording it.'],
    explanation: 'Only thenables mean "wait"; anything else is a real error and is rethrown for an error boundary to handle. The promise is recorded so the caller knows when to retry, and the fallback is returned last. The distractor would hide real errors behind a loading spinner.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  drill({
    slug: 'render-suspense-tree', title: 'Which boundary shows a fallback?',
    prompt: [
      'Export `renderSuspenseTree(node, ready)`. `ready` maps data ids to text. Return an array of rendered nodes, or `null` if something suspends with no boundary above it.',
      '- Strings render as themselves.',
      '- `{ type: "Data", props: { id } }` renders `{ type: "span", props: {}, children: [ready[id]] }` when `id` is in `ready`; otherwise it suspends.',
      '- `{ type: "Suspense", props: { fallback }, children }` renders its children with no wrapper, or `[fallback]` if anything inside suspends (a nested Suspense handles its own children).',
      '- Other elements render as `{ type, props, children }` with flattened children.',
    ].join('\n'),
    fn: 'renderSuspenseTree', params: 'node, ready',
    sol: code`
      export function renderSuspenseTree(node, ready) {
        const SUSPENDED = { suspended: true };
        function render(n) {
          if (typeof n === 'string') return [n];
          const kids = (children) => (children ?? []).flatMap(render);
          if (n.type === 'Data') {
            if (!(n.props.id in ready)) throw SUSPENDED;
            return [{ type: 'span', props: {}, children: [ready[n.props.id]] }];
          }
          if (n.type === 'Suspense') {
            try {
              return kids(n.children);
            } catch (x) {
              if (x !== SUSPENDED) throw x;
              return [n.props.fallback];
            }
          }
          return [{ type: n.type, props: n.props, children: kids(n.children) }];
        }
        try {
          return render(node);
        } catch (x) {
          if (x !== SUSPENDED) throw x;
          return null;
        }
      }`,
    cases: [
      [[{ type: 'Suspense', props: { fallback: 'Loading...' }, children: [{ type: 'Data', props: { id: 'user' }, children: [] }] }, { user: 'Ada' }],
        [{ type: 'span', props: {}, children: ['Ada'] }]],
      [[{ type: 'main', props: {}, children: [
        { type: 'Suspense', props: { fallback: 'Loading page...' }, children: [
          { type: 'h1', props: {}, children: [{ type: 'Data', props: { id: 'title' }, children: [] }] },
          { type: 'Suspense', props: { fallback: 'Loading comments...' }, children: [{ type: 'Data', props: { id: 'comments' }, children: [] }] },
        ] },
      ] }, { title: 'Hello' }],
        [{ type: 'main', props: {}, children: [{ type: 'h1', props: {}, children: [{ type: 'span', props: {}, children: ['Hello'] }] }, 'Loading comments...'] }]],
      [[{ type: 'Suspense', props: { fallback: 'Loading page...' }, children: [
        { type: 'Data', props: { id: 'title' }, children: [] },
        { type: 'Suspense', props: { fallback: 'Loading comments...' }, children: [{ type: 'Data', props: { id: 'comments' }, children: [] }] },
      ] }, { comments: '3 comments' }], ['Loading page...']],
      [[{ type: 'div', props: {}, children: [{ type: 'Data', props: { id: 'x' }, children: [] }] }, {}], null],
    ],
    hints: ['Throw a private marker object when data is missing, and catch it in the Suspense branch.', 'Wrap the top-level call too, returning `null` for an uncaught suspension.'],
    why: 'Suspense boundaries nest exactly like error boundaries: the nearest one shows its fallback, and inner boundaries let the rest of the page appear while one section is still loading. Where you put boundaries decides which parts of the page wait together.',
    skills: ['react-rendering', 'recursion'],
    reviewOf: `${C}/suspense-loading/suspense-renderer`,
  }),
  drill({
    slug: 'reveal-order', title: 'When does each section appear?',
    prompt: 'Export `revealOrder(readyAt, mode)`. `readyAt[i]` is when section `i` (in display order) has its data. Return when each section is revealed: `"independent"` reveals each when ready; `"forwards"` never reveals a section before all earlier ones (top to bottom); `"together"` reveals all at once when the last is ready.',
    fn: 'revealOrder', params: 'readyAt, mode',
    sol: code`
      export function revealOrder(readyAt, mode) {
        if (mode === 'together') {
          const last = Math.max(...readyAt);
          return readyAt.map(() => last);
        }
        if (mode === 'forwards') {
          let soFar = -Infinity;
          return readyAt.map((t) => (soFar = Math.max(soFar, t)));
        }
        return readyAt.slice();
      }`,
    cases: [
      [[[300, 100, 200], 'independent'], [300, 100, 200]],
      [[[300, 100, 200], 'forwards'], [300, 300, 300]],
      [[[100, 300, 200, 400], 'forwards'], [100, 300, 300, 400]],
      [[[100, 300, 200], 'together'], [300, 300, 300]],
      [[[], 'forwards'], []],
    ],
    hints: ['"forwards" is a running maximum.', "For \"together\" every section appears at `Math.max(...readyAt)`; for \"forwards\" keep `soFar = Math.max(soFar, t)` while mapping; \"independent\" returns a copy of `readyAt`."],
    why: 'Independent reveal is fastest but can make content jump as sections pop in out of order. Revealing forwards or together trades a little speed for a calmer layout, which is the choice coordinated Suspense boundaries let you make.',
  }),
  drill({
    slug: 'transition-reducer', title: 'Keep the old page during a transition',
    prompt: [
      'Export `transitionReducer(state, action)`. `state` is `{ shown, pending, next }`. Return a new state:',
      '- `{ type: "start", target }`: a non-urgent navigation. Keep `shown`, set `pending: true` and `next: target`.',
      '- `{ type: "ready", target }`: if `target` equals `state.next`, show it (`shown: target, pending: false, next: null`). Otherwise it is stale: return `state` unchanged.',
      '- `{ type: "urgent", target }`: show it immediately and cancel any transition (`pending: false, next: null`).',
      '- anything else: return `state`.',
    ].join('\n'),
    fn: 'transitionReducer', params: 'state, action',
    sol: code`
      export function transitionReducer(state, action) {
        switch (action.type) {
          case 'start':
            return { ...state, pending: true, next: action.target };
          case 'ready':
            return action.target === state.next ? { shown: action.target, pending: false, next: null } : state;
          case 'urgent':
            return { shown: action.target, pending: false, next: null };
          default:
            return state;
        }
      }`,
    cases: [
      [[{ shown: 'home', pending: false, next: null }, { type: 'start', target: 'profile' }], { shown: 'home', pending: true, next: 'profile' }],
      [[{ shown: 'home', pending: true, next: 'profile' }, { type: 'ready', target: 'profile' }], { shown: 'profile', pending: false, next: null }],
      [[{ shown: 'home', pending: true, next: 'settings' }, { type: 'ready', target: 'profile' }], { shown: 'home', pending: true, next: 'settings' }],
      [[{ shown: 'home', pending: true, next: 'profile' }, { type: 'urgent', target: 'search' }], { shown: 'search', pending: false, next: null }],
      [[{ shown: 'home', pending: false, next: null }, { type: 'noop' }], { shown: 'home', pending: false, next: null }],
    ],
    hints: ['"start" never changes `shown`.', 'Compare the ready target with `state.next` to ignore stale results.'],
    why: 'A transition keeps the current page interactive, with a pending indicator, instead of flashing a spinner. Ignoring a "ready" for a target the user already left behind is the same stale-result rule as in data fetching, applied to navigation.',
    skills: ['reducers', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-resource-in-render', title: 'Loading forever',
    prompt: '`UserCard` stays on the "Loading..." fallback forever, and the network log shows a new request for the same user every time the boundary retries. Click the buggy line.',
    code: code`
      function UserCard(props) {
        const resource = createResource(() => fetchUser(props.id));
        const user = resource.read();
        return el('p', {}, [user.name]);
      }`,
    bugLines: [2],
    hints: ['What happens to `resource` when the boundary renders `UserCard` again?'],
    explanation: 'Line 2 creates a new resource, with a new pending request, on every render. When the boundary retries, `read()` finds yet another pending request and suspends again. The resource must come from a cache outside the component, for example `userCache.read(props.id)`.',
    skills: ['debugging', 'caching'],
  }),
  fillEx({
    slug: 'fill-suspense-vocab', title: 'Suspense vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A component suspends by throwing a ___. When each child starts its request only after its parent\'s data arrives, the requests form a ___. While a transition is pending, React keeps showing the ___ content.',
    blanks: [['promise', 'thenable'], ['waterfall'], ['old', 'previous', 'stale', 'current']],
    hints: ['These terms all appear in this lesson.'],
    explanation: 'In the lesson\'s model of React internals, a thrown promise is the suspend signal that a boundary catches (app code triggers it with `use(promise)` or a Suspense-enabled library). Requests that wait on each other form a waterfall, which preloading avoids. A transition keeps the old (current) content on screen until the new content is ready.',
    skills: ['async-control-flow'],
  }),
  tested({
    slug: 'suspense-renderer', title: 'Challenge: a renderer that suspends', difficulty: 3,
    prompt: [
      'Export `renderWithSuspense(tree)` returning `{ output, pending }`.',
      '- Strings render as themselves; `null` and `false` render nothing. Function `type`s are components: call `type({ ...props, children })` and render the result. A component may throw a promise (a value with a `then` method) to suspend, or throw an ordinary error.',
      '- `{ type: "Suspense", props: { fallback }, children }` renders its children with no wrapper. If they throw a promise, push it onto `pending` and render `fallback` (a node) instead. Ordinary errors are rethrown.',
      '- Other elements render as `{ type, props, children }` with flattened children.',
      '- `output` is the array of rendered root nodes, or `null` if a promise was thrown outside every Suspense (it is still pushed onto `pending`).',
    ].join('\n'),
    fn: 'renderWithSuspense', params: 'tree',
    pre: TEST_KIT,
    sol: code`
      export function renderWithSuspense(tree) {
        const pending = [];
        const isThenable = (x) => x !== null && typeof x === 'object' && typeof x.then === 'function';
        function render(node) {
          if (node === null || node === false) return [];
          if (typeof node === 'string') return [node];
          const kids = (children) => (children ?? []).flatMap(render);
          if (node.type === 'Suspense') {
            try {
              return kids(node.children);
            } catch (thrown) {
              if (!isThenable(thrown)) throw thrown;
              pending.push(thrown);
              return render(node.props.fallback);
            }
          }
          if (typeof node.type === 'function') {
            return render(node.type({ ...node.props, children: node.children }));
          }
          return [{ type: node.type, props: node.props, children: kids(node.children) }];
        }
        try {
          return { output: render(tree), pending };
        } catch (thrown) {
          if (!isThenable(thrown)) throw thrown;
          pending.push(thrown);
          return { output: null, pending };
        }
      }`,
    tests: [
      ['suspends, then renders after the data arrives', `const d = deferred();
const user = res(d);
const Name = () => el('b', {}, [user.read().name]);
const tree = el('Suspense', { fallback: el('p', {}, ['Loading...']) }, [el(Name)]);
const first = mod.renderWithSuspense(tree);
assert.deepStrictEqual(first.output, [el('p', {}, ['Loading...'])]);
assert.equal(first.pending.length, 1);
d.resolve({ name: 'Ada' });
await Promise.all(first.pending); await tick();
const second = mod.renderWithSuspense(tree);
assert.deepStrictEqual(second, { output: [el('b', {}, ['Ada'])], pending: [] });`],
      ['nested boundaries reveal what is ready', `const dt = deferred(); const dc = deferred();
const title = res(dt); const comments = res(dc);
const Title = () => el('h1', {}, [title.read()]);
const Comments = () => el('ul', {}, comments.read().map((c) => el('li', {}, [c])));
const tree = el('Suspense', { fallback: 'page...' }, [el(Title), el('Suspense', { fallback: 'comments...' }, [el(Comments)])]);
dt.resolve('Post'); await tick();
const r = mod.renderWithSuspense(tree);
assert.deepStrictEqual(r.output, [el('h1', {}, ['Post']), 'comments...']);
assert.equal(r.pending.length, 1);`],
      ['ordinary errors are not swallowed', `const Broken = () => { throw new Error('render bug'); };
assert.throws(() => mod.renderWithSuspense(el('Suspense', { fallback: 'x' }, [el(Broken)])), /render bug/);`],
      ['suspending with no boundary gives null output', `const d = deferred();
const r1 = res(d);
const Lazy = () => r1.read();
const r = mod.renderWithSuspense(el('div', {}, [el(Lazy)]));
assert.equal(r.output, null);
assert.equal(r.pending.length, 1);
assert.equal(typeof r.pending[0].then, 'function');`],
      ['components receive children and fallbacks can be components', `const Spinner = () => el('i', {}, ['spin']);
const Card = (p) => el('section', {}, p.children);
const d = deferred();
const r1 = res(d);
const Body = () => r1.read();
const r = mod.renderWithSuspense(el(Card, {}, ['top', el('Suspense', { fallback: el(Spinner) }, [el(Body)])]));
assert.deepStrictEqual(r.output, [el('section', {}, ['top', el('i', {}, ['spin'])])]);`],
    ],
    hints: ['This is `renderWithBoundaries` with a different catch rule: only thenables are handled.', 'Render the fallback with the same `render` function, since it may be a component.', 'Wrap the root call to catch a promise that no boundary handled.'],
    why: 'Suspense and error boundaries share one mechanism: something thrown during render is caught by the nearest boundary of the right kind. Rethrowing non-promises keeps the two roles separate, and collecting the pending promises tells the caller exactly when a retry can succeed.',
    skills: ['async-control-flow', 'react-rendering'],
  }),
]);

export default module_('boundaries-suspense', 'Error Boundaries and Suspense', [boundaries, suspense]);
