import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';

const C = 'react-patterns/context-providers';

// ---------------------------------------------------------------- Lesson 1

const lookup = lesson('context-lookup', 'Context as a Tree Lookup', `
## Passing data through the tree without props

Props travel one level at a time. When a theme, the signed-in user, or a locale is needed ten levels down, threading it through every component in between ("prop drilling") makes every middle component depend on data it never uses. **Context** lets a component read a value from the nearest **provider** above it in the tree.

The rule is short:

- \`createContext(defaultValue)\` makes a context object.
- A provider element says "for everything below me, this context has this value".
- A consumer reads the value of the **nearest** provider for that context above it. If there is none, it gets the context's default value.

A renderer implements this with a **stack**. Walking down into a provider pushes its value; finishing that provider's children pops it. Reading a context searches the stack from the top.

### Worked example

This course models elements as \`{ type, props, children }\`. A provider is \`{ type: 'Provider', props: { context, value }, children }\`.

\`\`\`js
function read(stack, context) {
  for (let i = stack.length - 1; i >= 0; i--) {     // 1. newest first
    if (stack[i].context === context.id) return stack[i].value;  // 2. nearest wins
  }
  return context.defaultValue;                        // 3. no provider at all
}

read([{ context: 'theme', value: 'dark' }, { context: 'theme', value: 'contrast' }],
     { id: 'theme', defaultValue: 'light' });          // 'contrast'
\`\`\`

1. Searching from the end means the innermost provider is found first.
2. A provider for a different context is skipped, so contexts never interfere.
3. With no matching provider, the default applies.

### Common mistakes

- Forgetting to pop after a provider's children. A sibling rendered later then "sees" a provider it is not inside.
- Treating the default value as a fallback for \`undefined\` values. A provider whose value is \`null\` still wins; the default only applies when there is **no provider**.
- Reaching for context for data only one or two levels away. Plain props are simpler and make data flow obvious.
`, [
  quiz({
    slug: 'quiz-nearest-provider',
    prompt: 'A `ThemeContext` has default `"light"`. The tree is `<Provider value="dark"><Sidebar><Provider value="contrast"><Button/></Provider></Sidebar><Footer/></Provider>`. What do `Button` and `Footer` read?',
    options: [
      '`Button` reads "contrast", `Footer` reads "dark"',
      'Both read "contrast"',
      'Both read "dark"',
      '`Button` reads "dark", `Footer` reads "contrast"',
    ],
    answer: 0,
    hints: ['Which provider is closest to each consumer?'],
    explanation: 'Each consumer reads the nearest provider above it. `Button` sits inside the inner "contrast" provider. `Footer` is outside the inner provider but inside the outer one, so it reads "dark".',
  }),
  outputEx({
    slug: 'output-provider-stack',
    prompt: 'This code imitates how a renderer pushes and pops provider values while walking a tree. Predict the output.',
    code: code`
      const stack = [];
      function read(id, fallback) {
        for (let i = stack.length - 1; i >= 0; i--) if (stack[i].id === id) return stack[i].value;
        return fallback;
      }
      stack.push({ id: 'theme', value: 'dark' });
      console.log(read('theme', 'light'));
      stack.push({ id: 'lang', value: 'fr' });
      stack.push({ id: 'theme', value: 'contrast' });
      console.log(read('theme', 'light'), read('lang', 'en'));
      stack.pop();
      console.log(read('theme', 'light'));
      stack.pop();
      stack.pop();
      console.log(read('theme', 'light'), read('lang', 'en'));`,
    hints: ['The search starts from the top of the stack.', 'After all the pops, is anything left on the stack?'],
    explanation: 'The first read finds "dark". After two more pushes, the newest theme entry is "contrast" and the lang entry is "fr". Popping the inner theme exposes "dark" again. With the stack empty, both reads fall back to their defaults: "light" and "en".',
  }),
  stepsEx({
    slug: 'worked-context-walk',
    title: 'Walking a tree with a provider stack',
    prompt: 'Trace a renderer that collects what each consumer reads. Default theme is `"light"`.\n\n```\nProvider(theme = "dark")\n  Consumer "nav"\n  Provider(theme = "contrast")\n    Consumer "button"\n  Consumer "footer"\nConsumer "outside"\n```',
    steps: [
      { text: 'Entering the outer provider pushes `{ theme: "dark" }`. The stack has one entry. `nav` reads the top theme entry.',
        question: 'What does `nav` read?', options: ['"dark"', '"light"', '"contrast"'], answer: 0 },
      { text: '`nav` reads "dark". Entering the inner provider pushes `{ theme: "contrast" }`, so the stack has two entries and `button` reads "contrast". Leaving the inner provider pops it.',
        question: 'What does `footer` read?', options: ['"contrast"', '"dark"', '"light"'], answer: 1 },
      { text: '`footer` reads "dark", because the inner provider was popped. Leaving the outer provider pops its entry too.',
        question: 'What does `outside` read?', options: ['"dark"', '"light"', 'It throws'], answer: 1 },
      { text: '`outside` reads the default "light": the stack is empty. Final result: `["nav=dark", "button=contrast", "footer=dark", "outside=light"]`. Push on the way in, pop on the way out, and always read from the top.' },
    ],
    hints: ['A provider only covers its own children.'],
    explanation: 'The stack mirrors the path from the root to the current node. Popping after each provider\'s children keeps later siblings from seeing values that do not belong to them.',
  }),
  drill({
    slug: 'read-context', title: 'Read the nearest provider', difficulty: 1,
    prompt: 'Export `readContext(stack, context)`. `stack` is a list of `{ context, value }` entries, outermost first. `context` is `{ id, defaultValue }`. Return the value of the last entry whose `context` equals `context.id`, or `context.defaultValue` when there is none. A provided `null` or `0` still counts.',
    fn: 'readContext', params: 'stack, context',
    sol: code`
      export function readContext(stack, context) {
        for (let i = stack.length - 1; i >= 0; i--) {
          if (stack[i].context === context.id) return stack[i].value;
        }
        return context.defaultValue;
      }`,
    cases: [
      [[[{ context: 'theme', value: 'dark' }], { id: 'theme', defaultValue: 'light' }], 'dark'],
      [[[{ context: 'theme', value: 'dark' }, { context: 'lang', value: 'fr' }, { context: 'theme', value: 'contrast' }], { id: 'theme', defaultValue: 'light' }], 'contrast'],
      [[[{ context: 'lang', value: 'fr' }], { id: 'theme', defaultValue: 'light' }], 'light'],
      [[[], { id: 'user', defaultValue: null }], null],
      [[[{ context: 'user', value: null }], { id: 'user', defaultValue: { name: 'guest' } }], null],
      [[[{ context: 'count', value: 0 }], { id: 'count', defaultValue: 5 }], 0],
    ],
    hints: ['Loop from the end of the stack toward the start.', 'Return as soon as you find a matching id; do not check the value for truthiness.'],
    why: 'Searching from the end finds the innermost provider first. Returning on the first matching id, regardless of the value, matches React: a provider with `null` overrides the default, because the default only applies when no provider exists.',
    skills: ['react-rendering'],
  }),
  fillEx({
    slug: 'fill-read-context', title: 'Complete the lookup',
    prompt: 'Fill the blanks so `readContext` returns the nearest provider\'s value, or the default when no provider matches.',
    template: 'function readContext(stack, context) {\n  for (let i = stack.length - ___; i >= 0; i___) {\n    if (stack[i].context === context.id) return stack[i].___;\n  }\n  return context.___;\n}',
    blanks: [['1'], ['--', '-=1', '-= 1'], ['value'], ['defaultValue']],
    hints: ['The last index of an array is its length minus one.', 'The loop walks backwards.'],
    explanation: 'Starting at `length - 1` and counting down visits the innermost provider first. A match returns its `value`; only when the loop finishes without a match does the context\'s `defaultValue` apply.',
  }),
  drill({
    slug: 'collect-consumers', title: 'What does each consumer read?',
    prompt: [
      'Export `collectConsumers(tree, defaults)`. Nodes are strings or `{ type, props, children }`.',
      '- `{ type: "Provider", props: { context, value } }` provides `value` for context id `context` to its children only.',
      '- `{ type: "Consumer", props: { context, label } }` reads the nearest provider for its context, or `defaults[context]`.',
      '- Other elements just render their children. Strings are ignored.',
      'Return `label + "=" + value` for every consumer, in document order.',
    ].join('\n'),
    fn: 'collectConsumers', params: 'tree, defaults',
    sol: code`
      export function collectConsumers(tree, defaults) {
        const out = [];
        const stack = [];
        function walk(node) {
          if (typeof node === 'string') return;
          if (node.type === 'Provider') {
            stack.push(node.props);
            node.children.forEach(walk);
            stack.pop();
            return;
          }
          if (node.type === 'Consumer') {
            const id = node.props.context;
            let value = defaults[id];
            for (let i = stack.length - 1; i >= 0; i--) {
              if (stack[i].context === id) { value = stack[i].value; break; }
            }
            out.push(node.props.label + '=' + value);
          }
          node.children.forEach(walk);
        }
        walk(tree);
        return out;
      }`,
    cases: [
      [[{ type: 'div', props: {}, children: [
        { type: 'Provider', props: { context: 'theme', value: 'dark' }, children: [
          { type: 'Consumer', props: { context: 'theme', label: 'nav' }, children: [] },
          { type: 'Provider', props: { context: 'theme', value: 'contrast' }, children: [
            { type: 'Consumer', props: { context: 'theme', label: 'button' }, children: [] },
          ] },
          { type: 'Consumer', props: { context: 'theme', label: 'footer' }, children: [] },
        ] },
        { type: 'Consumer', props: { context: 'theme', label: 'outside' }, children: [] },
      ] }, { theme: 'light' }], ['nav=dark', 'button=contrast', 'footer=dark', 'outside=light']],
      [[{ type: 'Provider', props: { context: 'lang', value: 'fr' }, children: [
        'Bonjour',
        { type: 'p', props: {}, children: [{ type: 'Consumer', props: { context: 'theme', label: 'text' }, children: [] }] },
        { type: 'Consumer', props: { context: 'lang', label: 'title' }, children: [] },
      ] }, { theme: 'light', lang: 'en' }], ['text=light', 'title=fr']],
      [[{ type: 'Consumer', props: { context: 'user', label: 'avatar' }, children: [] }, { user: null }], ['avatar=null']],
    ],
    hints: ['Keep a stack of provider props while you recurse.', 'Push before walking a provider\'s children and pop right after.'],
    why: 'The recursion naturally visits nodes in document order, and the stack always holds exactly the providers on the path from the root to the current node. Popping after the children is what keeps the "outside" consumer from seeing the dark theme.',
    skills: ['react-rendering', 'recursion'],
  }),
  parsonsEx({
    slug: 'parsons-provider-walk', title: 'Push, walk, pop',
    prompt: 'Arrange the lines into the provider branch of a tree walker. `stack` and `walk` already exist.',
    lines: [
      'function walkProvider(node) {',
      '  stack.push(node.props);',
      '  for (const child of node.children) {',
      '    walk(child);',
      '  }',
      '  stack.pop();',
      '}',
    ],
    distractors: ['  stack.shift();'],
    hints: ['The provider value must be visible while its children are walked, and only then.'],
    explanation: 'Pushing before the loop makes the value visible to every child, and popping after the loop removes it before the walker moves on to siblings. `shift` would remove the outermost provider instead of this one.',
    skills: ['react-rendering'],
  }),
  drill({
    slug: 'resolve-nested', title: 'Providers that extend their parent',
    prompt: 'Some providers add to their parent\'s value instead of replacing it, such as a nested theme that overrides a few tokens. Export `resolveNested(stack, id, defaultValue)`: start from a copy of `defaultValue` (an object) and spread every matching entry\'s `value` over it, outermost first. Do not mutate anything.',
    fn: 'resolveNested', params: 'stack, id, defaultValue',
    sol: code`
      export function resolveNested(stack, id, defaultValue) {
        let result = { ...defaultValue };
        for (const entry of stack) {
          if (entry.context === id) result = { ...result, ...entry.value };
        }
        return result;
      }`,
    cases: [
      [[[], 'theme', { color: 'black', size: 14 }], { color: 'black', size: 14 }],
      [[[{ context: 'theme', value: { color: 'navy' } }], 'theme', { color: 'black', size: 14 }], { color: 'navy', size: 14 }],
      [[[{ context: 'theme', value: { color: 'navy' } }, { context: 'lang', value: { code: 'fr' } }, { context: 'theme', value: { size: 18 } }], 'theme', { color: 'black', size: 14 }], { color: 'navy', size: 18 }],
      [[[{ context: 'theme', value: { size: 16 } }, { context: 'theme', value: { size: 20, radius: 4 } }], 'theme', {}], { size: 20, radius: 4 }],
    ],
    hints: ['Walk the stack from the start, so inner providers are applied last.', 'Spread into a new object on every step.'],
    why: 'Applying the outermost provider first and the innermost last means inner overrides win, while untouched keys flow down from above. Building new objects keeps every level\'s value intact for the components that read it.',
    skills: ['immutability'],
  }),
  tested({
    slug: 'context-stack', title: 'A context stack with safe cleanup',
    prompt: [
      'Export `createContextStack()` returning `{ read(context), withValue(context, value, fn) }`. Contexts are objects like `{ defaultValue: "light" }`, matched by identity.',
      '- `read(context)` returns the innermost provided value for that context, or its `defaultValue`.',
      '- `withValue(context, value, fn)` provides `value` while `fn()` runs, returns what `fn` returns, and removes the value afterwards, **even if `fn` throws** (the error still propagates).',
    ].join('\n'),
    fn: 'createContextStack',
    sol: code`
      export function createContextStack() {
        const stack = [];
        return {
          read(context) {
            for (let i = stack.length - 1; i >= 0; i--) {
              if (stack[i].context === context) return stack[i].value;
            }
            return context.defaultValue;
          },
          withValue(context, value, fn) {
            stack.push({ context, value });
            try {
              return fn();
            } finally {
              stack.pop();
            }
          },
        };
      }`,
    pre: `const Theme = { defaultValue: 'light' }; const Lang = { defaultValue: 'en' };`,
    tests: [
      ['nested values and defaults', `const s = mod.createContextStack();
const seen = s.withValue(Theme, 'dark', () => [s.read(Theme), s.withValue(Theme, 'contrast', () => s.read(Theme)), s.read(Theme), s.read(Lang)]);
assert.deepStrictEqual(seen, ['dark', 'contrast', 'dark', 'en']);
assert.equal(s.read(Theme), 'light');`],
      ['contexts are matched by identity', `const s = mod.createContextStack();
const Other = { defaultValue: 'light' };
assert.equal(s.withValue(Theme, 'dark', () => s.read(Other)), 'light');`],
      ['cleans up when fn throws', `const s = mod.createContextStack();
assert.throws(() => s.withValue(Theme, 'dark', () => { throw new Error('render failed'); }), /render failed/);
assert.equal(s.read(Theme), 'light', 'the value must be removed after a throw');`],
    ],
    hints: ['Push before calling `fn`, and pop in a `finally` block.', "`read` scans the stack from the end (innermost first) and compares `entry.context === context`; when nothing matches it returns `context.defaultValue`."],
    why: 'A renderer that throws halfway through a subtree must not leave a provider value behind, or every later read would be wrong. `try/finally` guarantees the pop while still letting the error reach whoever handles it.',
    skills: ['error-handling'],
  }),
  tested({
    slug: 'required-context', title: 'A context hook that fails loudly',
    prompt: [
      'Export `makeContextHook(context, hookName, providerName)`. It returns a function `(stack) => value` that reads `context` (an object `{ id, defaultValue }`) from a stack of `{ context, value }` entries, where `context` holds the id.',
      '- If a provider for `context.id` exists, return the nearest value.',
      '- If there is none and `context.defaultValue` is `undefined`, throw an `Error` with the message `hookName + " must be used inside <" + providerName + ">"`.',
      '- Otherwise return the default.',
    ].join('\n'),
    fn: 'makeContextHook', params: 'context, hookName, providerName',
    sol: code`
      export function makeContextHook(context, hookName, providerName) {
        return function (stack) {
          for (let i = stack.length - 1; i >= 0; i--) {
            if (stack[i].context === context.id) return stack[i].value;
          }
          if (context.defaultValue === undefined) {
            throw new Error(hookName + ' must be used inside <' + providerName + '>');
          }
          return context.defaultValue;
        };
      }`,
    tests: [
      ['returns the provided value', `const useAuth = mod.makeContextHook({ id: 'auth', defaultValue: undefined }, 'useAuth', 'AuthProvider');
assert.deepStrictEqual(useAuth([{ context: 'auth', value: { user: 'ada' } }]), { user: 'ada' });`],
      ['throws a helpful error without a provider', `const useAuth = mod.makeContextHook({ id: 'auth', defaultValue: undefined }, 'useAuth', 'AuthProvider');
assert.throws(() => useAuth([{ context: 'theme', value: 'dark' }]), { message: 'useAuth must be used inside <AuthProvider>' });`],
      ['uses a real default when one exists', `const useTheme = mod.makeContextHook({ id: 'theme', defaultValue: 'light' }, 'useTheme', 'ThemeProvider');
assert.equal(useTheme([]), 'light');`],
      ['a provided null is not an error', `const useUser = mod.makeContextHook({ id: 'user', defaultValue: undefined }, 'useUser', 'UserProvider');
assert.equal(useUser([{ context: 'user', value: null }]), null);`],
    ],
    hints: ['Look for a provider first; only decide about errors when none was found.', 'Compare the default with `=== undefined`, not a falsy check.'],
    why: 'Contexts like auth or a form have no sensible default, so a silent `undefined` would crash somewhere far away. Throwing at the read, with the hook and provider names in the message, points straight at the missing provider.',
    skills: ['error-handling'],
  }),
  spotEx({
    slug: 'spot-missing-pop', title: 'A sibling sees the wrong theme',
    prompt: 'For `<Provider theme="dark"><Nav/></Provider><Footer/>`, `Footer` reads `"dark"` even though it is outside the provider. Click the line that must change.',
    code: code`
      function walk(node, stack, out) {
        if (typeof node === 'string') return;
        if (node.type === 'Provider') {
          stack.push(node.props);
          for (const child of node.children) walk(child, stack, out);
          return;
        }
        if (node.type === 'Consumer') out.push(read(stack, node.props.context));
        for (const child of node.children) walk(child, stack, out);
      }`,
    bugLines: [6],
    hints: ['What should happen to the stack after a provider\'s children are done?'],
    explanation: 'The provider branch pushes its value but returns on line 6 without popping it, so the value stays on the stack for every node walked afterwards. Line 6 should pop first: `stack.pop(); return;`.',
    skills: ['debugging', 'react-rendering'],
  }),
  drill({
    slug: 'missing-providers', title: 'Find consumers without a provider',
    prompt: 'Export `missingProviders(tree, required)`. Using the same `Provider` and `Consumer` nodes as `collectConsumers`, return the `label` of every consumer whose context id is in `required` (contexts with no default) and that has no provider for that context above it, in document order.',
    fn: 'missingProviders', params: 'tree, required',
    sol: code`
      export function missingProviders(tree, required) {
        const out = [];
        function walk(node, provided) {
          if (typeof node === 'string') return;
          if (node.type === 'Provider') {
            const inner = new Set(provided).add(node.props.context);
            node.children.forEach((c) => walk(c, inner));
            return;
          }
          if (node.type === 'Consumer' && required.includes(node.props.context) && !provided.has(node.props.context)) {
            out.push(node.props.label);
          }
          node.children.forEach((c) => walk(c, provided));
        }
        walk(tree, new Set());
        return out;
      }`,
    cases: [
      [[{ type: 'div', props: {}, children: [
        { type: 'Provider', props: { context: 'auth', value: {} }, children: [
          { type: 'Consumer', props: { context: 'auth', label: 'menu' }, children: [] },
        ] },
        { type: 'Consumer', props: { context: 'auth', label: 'avatar' }, children: [] },
        { type: 'Consumer', props: { context: 'theme', label: 'logo' }, children: [] },
      ] }, ['auth']], ['avatar']],
      [[{ type: 'Provider', props: { context: 'form', value: {} }, children: [
        { type: 'Provider', props: { context: 'field', value: {} }, children: [
          { type: 'Consumer', props: { context: 'form', label: 'input' }, children: [] },
        ] },
        { type: 'Consumer', props: { context: 'field', label: 'error' }, children: [] },
      ] }, ['form', 'field']], ['error']],
      [[{ type: 'p', props: {}, children: ['hi'] }, ['auth']], []],
    ],
    hints: ['Pass a set of provided ids down the recursion.', 'Make a new set for a provider\'s children so siblings are unaffected.'],
    why: 'Passing a fresh set into each provider\'s subtree is the immutable version of push and pop: siblings keep the old set automatically. A check like this is what a "must be used inside a provider" error does at run time, done ahead of time over the whole tree.',
    skills: ['react-rendering', 'recursion'],
    reviewOf: `${C}/context-lookup/render-tree`,
  }),
  tested({
    slug: 'render-tree', title: 'Challenge: a renderer with context', difficulty: 3,
    prompt: [
      'Export `renderTree(node, stack = [])` returning an **array** of rendered nodes.',
      '- A string renders as itself. `null` or `false` renders nothing.',
      '- `{ type: "Provider", props: { context, value }, children }` is transparent: it renders its children with the value provided, and contributes them directly (no wrapper). `context` is a context object `{ defaultValue }`, matched by identity.',
      '- If `type` is a function, it is a component: call `type({ ...props, children }, use)` and render what it returns. `use(ctx)` returns the nearest provided value for `ctx`, or `ctx.defaultValue`.',
      '- Any other element renders as `{ type, props, children }` with its children rendered and flattened.',
    ].join('\n'),
    fn: 'renderTree', params: 'node, stack = []',
    sol: code`
      export function renderTree(node, stack = []) {
        if (node === null || node === false) return [];
        if (typeof node === 'string') return [node];
        const renderChildren = (children, s) => (children ?? []).flatMap((c) => renderTree(c, s));
        if (node.type === 'Provider') {
          return renderChildren(node.children, [...stack, node.props]);
        }
        if (typeof node.type === 'function') {
          const use = (ctx) => {
            for (let i = stack.length - 1; i >= 0; i--) {
              if (stack[i].context === ctx) return stack[i].value;
            }
            return ctx.defaultValue;
          };
          return renderTree(node.type({ ...node.props, children: node.children }, use), stack);
        }
        return [{ type: node.type, props: node.props, children: renderChildren(node.children, stack) }];
      }`,
    pre: `const Theme = { defaultValue: 'light' };
const User = { defaultValue: null };
const Button = (props, use) => ({ type: 'button', props: { className: 'btn-' + use(Theme) }, children: [props.label] });
const Greeting = (props, use) => (use(User) ? { type: 'p', props: {}, children: ['Hi ' + use(User).name] } : null);
const el = (type, props, children = []) => ({ type, props, children });`,
    tests: [
      ['default value without a provider', `assert.deepStrictEqual(mod.renderTree(el(Button, { label: 'Go' })), [el('button', { className: 'btn-light' }, ['Go'])]);`],
      ['providers are transparent and nearest wins', `const tree = el('div', {}, [
  el('Provider', { context: Theme, value: 'dark' }, [
    el(Button, { label: 'A' }),
    el('Provider', { context: Theme, value: 'contrast' }, [el(Button, { label: 'B' })]),
    el(Button, { label: 'C' }),
  ]),
  el(Button, { label: 'D' }),
]);
assert.deepStrictEqual(mod.renderTree(tree), [el('div', {}, [
  el('button', { className: 'btn-dark' }, ['A']),
  el('button', { className: 'btn-contrast' }, ['B']),
  el('button', { className: 'btn-dark' }, ['C']),
  el('button', { className: 'btn-light' }, ['D']),
])]);`],
      ['components receive children and can return null', `const Card = (props) => el('section', {}, props.children);
const tree = el(Card, {}, [el(Greeting, {}), 'body']);
assert.deepStrictEqual(mod.renderTree(tree), [el('section', {}, ['body'])]);
const signedIn = el('Provider', { context: User, value: { name: 'Ada' } }, [el(Card, {}, [el(Greeting, {})])]);
assert.deepStrictEqual(mod.renderTree(signedIn), [el('section', {}, [el('p', {}, ['Hi Ada'])])]);`],
      ['a provider inside a component covers what it renders', `const Dark = (props) => el('Provider', { context: Theme, value: 'dark' }, props.children);
assert.deepStrictEqual(mod.renderTree(el(Dark, {}, [el(Button, { label: 'X' })])), [el('button', { className: 'btn-dark' }, ['X'])]);`],
    ],
    hints: ['Return arrays everywhere so a provider can contribute several children with `flatMap`.', 'Pass a new stack `[...stack, node.props]` into a provider\'s children instead of mutating a shared one.', 'Create `use` from the current stack each time you call a component.'],
    why: 'Returning arrays lets providers disappear from the output while their children slot into the parent. Handing each subtree its own stack copy makes push and pop automatic, and building `use` from that stack is exactly what "the nearest provider above me" means.',
    skills: ['react-rendering', 'recursion'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const design = lesson('provider-design', 'Designing Providers', `
## Who re-renders when the value changes?

When a provider's \`value\` changes, **every** component that reads that context re-renders. React decides "changed" with \`Object.is\`, the same reference comparison it uses for dependency lists. That one rule drives most provider design.

### Worked example: the inline object trap

\`\`\`js
function AuthProvider(hooks, props) {
  const [user, setUser] = hooks.useState(null);
  const value = { user, setUser };          // a NEW object every render
  return provide(AuthContext, value, props.children);
}
\`\`\`

Every time \`AuthProvider\` re-renders, for any reason (a parent re-rendered, an unrelated state changed), \`value\` is a brand-new object. \`Object.is(oldValue, newValue)\` is false, so every consumer re-renders even though \`user\` did not change. The fix is to keep the object's identity until its contents change:

\`\`\`js
const value = hooks.useMemo(() => ({ user, setUser }), [user]);
\`\`\`

### Patterns that scale

- **Memoize the value** with the right dependencies.
- **Split state from actions.** Put the changing data in one context and the stable functions (built once with \`useMemo\` or \`useCallback\`) in another. Components that only dispatch, such as a "Log out" button, then never re-render when the data changes.
- **Place providers low.** A provider only needs to wrap the components that read it: the lowest common ancestor of its consumers.
- **Fail loudly** when a provider is missing, with a custom hook that throws a clear message.
- **Compose providers** instead of hand-nesting a "pyramid" of them in the app root.

### Common mistakes

- Memoizing the value but leaving a field out of the dependency list, so consumers see stale data.
- One giant "AppContext" holding everything. Any change re-renders every consumer in the app.
- Assuming \`React.memo\` on a consumer stops context updates. It does not; context changes reach the consumer anyway.
`, [
  flashcard({
    slug: 'card-split-contexts', front: 'Why split a provider into a state context and an actions context?',
    back: 'The actions object can be created once and never change, so components that only call actions never re-render when the state changes. Only components that read the state context re-render.',
    explanation: 'Context consumers re-render whenever the value identity changes. Separating the stable part from the changing part keeps write-only components out of the update path.',
  }),
  quiz({
    slug: 'quiz-inline-value',
    prompt: 'A provider renders `value={{ user, logout }}` with an inline object. Its parent re-renders because of an unrelated timer, and `user` and `logout` are unchanged. What happens to the consumers?',
    options: [
      'They all re-render, because the value is a new object and fails the Object.is check',
      'Nothing, because the contents are the same',
      'Only consumers that read `user` re-render, because React compares the fields inside the value',
      'React throws a warning and keeps the old value',
    ],
    answer: 0,
    hints: ['How does React compare the old and new provider value?'],
    explanation: 'React compares provider values by reference with `Object.is`. An inline object is new on every render, so it always counts as changed. `useMemo` with `[user, logout]` keeps the same object until one of them actually changes.',
  }),
  stepsEx({
    slug: 'worked-memo-value',
    title: 'Fixing a provider that re-renders everything',
    prompt: 'A `CartProvider` renders `const value = { items, add };` and 40 components read the cart context. The header shows a clock that ticks every second and re-renders `CartProvider` each time.',
    steps: [
      { text: 'Each tick re-renders `CartProvider`, which creates a new `value` object, even though `items` and `add` are unchanged.',
        question: 'How many consumer re-renders does one tick cause?', options: ['0', '1', '40'], answer: 2 },
      { text: 'All 40 consumers re-render, because the new object fails `Object.is`. First fix: `const value = hooks.useMemo(() => ({ items, add }), [items, add]);`.',
        question: '`add` is defined as `const add = (item) => setItems(...)` inside the provider. Does the memo now hit on a tick?', options: ['Yes, the deps are the same', 'No, `add` is a new function every render, so the deps changed'], answer: 1 },
      { text: 'A plain arrow function is recreated on every render, so it breaks the memo. Wrap it: `const add = hooks.useCallback((item) => setItems((list) => [...list, item]), []);`. The updater form means it never needs `items` as a dependency.',
        question: 'After both fixes, how many consumer re-renders does a tick cause?', options: ['0', '40', '1'], answer: 0 },
      { text: 'A tick now causes 0 consumer re-renders: `items` and `add` keep their identity, so the memoized value does too. Adding an item changes `items`, creates one new value, and correctly re-renders the consumers. Every dependency of a memoized value must itself be stable.' },
    ],
    hints: ['A memo is only as stable as its least stable dependency.'],
    explanation: 'Memoizing the provider value stops the cascade only if every dependency is stable. `useCallback` with an updater function gives `add` a permanent identity, so the value changes only when the cart data changes.',
  }),
  tested({
    slug: 'rerendered-consumers', title: 'Which consumers re-render?',
    prompt: [
      'Export `rerenderedConsumers(prevValue, nextValue, consumers)`. Each consumer is `{ label, select? }`. Return the labels (in order) of consumers that re-render when a provider goes from `prevValue` to `nextValue`:',
      '- Without `select`, a consumer re-renders when `!Object.is(prevValue, nextValue)` (plain context).',
      '- With `select`, it re-renders only when `!Object.is(select(prevValue), select(nextValue))` (a context-selector library).',
    ].join('\n'),
    fn: 'rerenderedConsumers', params: 'prevValue, nextValue, consumers',
    sol: code`
      export function rerenderedConsumers(prevValue, nextValue, consumers) {
        return consumers
          .filter((c) => (c.select ? !Object.is(c.select(prevValue), c.select(nextValue)) : !Object.is(prevValue, nextValue)))
          .map((c) => c.label);
      }`,
    tests: [
      ['same reference: nobody re-renders', `const v = { user: 'ada', theme: 'dark' };
assert.deepStrictEqual(mod.rerenderedConsumers(v, v, [{ label: 'a' }, { label: 'b', select: (x) => x.user }]), []);`],
      ['new object with equal contents still re-renders plain consumers', `const prev = { user: 'ada' };
const next = { user: 'ada' };
assert.deepStrictEqual(mod.rerenderedConsumers(prev, next, [{ label: 'plain' }, { label: 'picky', select: (x) => x.user }]), ['plain']);`],
      ['selectors re-render only on their slice', `const prev = { user: 'ada', theme: 'dark' };
const next = { ...prev, theme: 'light' };
const consumers = [{ label: 'avatar', select: (v) => v.user }, { label: 'toggle', select: (v) => v.theme }, { label: 'all' }];
assert.deepStrictEqual(mod.rerenderedConsumers(prev, next, consumers), ['toggle', 'all']);`],
      ['primitive values', `assert.deepStrictEqual(mod.rerenderedConsumers('dark', 'dark', [{ label: 'x' }]), []);
assert.deepStrictEqual(mod.rerenderedConsumers(1, 2, [{ label: 'x' }]), ['x']);`],
    ],
    hints: ['Filter the consumers, then map them to labels.', 'Choose the comparison per consumer based on whether `select` exists.'],
    why: 'Plain context has one rule: a new value reference re-renders every reader. Selector-based contexts compare only the slice each consumer cares about, which is why they can skip work that plain context cannot.',
    skills: ['state-management', 'memoization'],
  }),
  tested({
    slug: 'value-memo', title: 'Keep the provider value stable',
    prompt: 'Export `makeValueMemo()`. It returns a function `(state, actions) => value` where `value` is `{ state, actions }`. When called with the same `state` and `actions` references as the previous call, it must return the **same** object as last time. Otherwise it builds and remembers a new one.',
    fn: 'makeValueMemo',
    sol: code`
      export function makeValueMemo() {
        let last = null;
        return (state, actions) => {
          if (last && Object.is(last.state, state) && Object.is(last.actions, actions)) return last.value;
          last = { state, actions, value: { state, actions } };
          return last.value;
        };
      }`,
    tests: [
      ['same inputs, same object', `const memo = mod.makeValueMemo();
const s = { n: 1 }; const a = { inc() {} };
const v1 = memo(s, a);
assert.deepStrictEqual(v1, { state: s, actions: a });
assert.equal(memo(s, a), v1);`],
      ['a new state makes a new value', `const memo = mod.makeValueMemo();
const a = {};
const v1 = memo({ n: 1 }, a);
const v2 = memo({ n: 1 }, a);
assert.notEqual(v1, v2, 'a new state object is a change, even with equal contents');`],
      ['only the last inputs are remembered', `const memo = mod.makeValueMemo();
const a = {}; const s1 = {}; const s2 = {};
const v1 = memo(s1, a);
memo(s2, a);
assert.notEqual(memo(s1, a), v1);`],
    ],
    hints: ['Keep the previous inputs and output in a closure variable.', "Compare with `Object.is(last.state, state) && Object.is(last.actions, actions)`. On a match return `last.value`; otherwise build a new `{ state, actions }` and remember it as the new `last`."],
    why: 'This is what `useMemo(() => ({ state, actions }), [state, actions])` does for a provider: one cached entry, compared by reference. Consumers then re-render only when `state` or `actions` really changed.',
    skills: ['memoization', 'closures'],
  }),
  drill({
    slug: 'compose-providers', title: 'Flatten the provider pyramid',
    prompt: 'Export `composeProviders(providers, child)`. `providers` is a list of `{ context, value }`. Return `child` wrapped in one `{ type: "Provider", props: { context, value }, children: [inner] }` per provider, with the **first** provider outermost. An empty list returns `child` unchanged.',
    fn: 'composeProviders', params: 'providers, child',
    sol: code`
      export function composeProviders(providers, child) {
        return providers.reduceRight(
          (inner, p) => ({ type: 'Provider', props: { context: p.context, value: p.value }, children: [inner] }),
          child,
        );
      }`,
    cases: [
      [[[], { type: 'App', props: {}, children: [] }], { type: 'App', props: {}, children: [] }],
      [[[{ context: 'theme', value: 'dark' }], 'app'], { type: 'Provider', props: { context: 'theme', value: 'dark' }, children: ['app'] }],
      [[[{ context: 'auth', value: { user: null } }, { context: 'theme', value: 'dark' }, { context: 'lang', value: 'fr' }], 'app'],
        { type: 'Provider', props: { context: 'auth', value: { user: null } }, children: [
          { type: 'Provider', props: { context: 'theme', value: 'dark' }, children: [
            { type: 'Provider', props: { context: 'lang', value: 'fr' }, children: ['app'] },
          ] },
        ] }],
    ],
    hints: ['Build from the inside out: start with `child` and wrap the last provider first.', '`reduceRight` walks the list from the end.'],
    why: 'Wrapping from the last provider to the first leaves the first one outermost, matching the order you would write them by hand. Outer providers matter when an inner provider reads an outer context, such as a cart provider that needs the auth user.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-stable-actions', title: 'State plus stable actions',
    prompt: 'Arrange the lines into a provider body that returns the changing state and an actions object that never changes identity.',
    lines: [
      'function CounterProvider(hooks) {',
      '  const [count, setCount] = hooks.useState(0);',
      '  const actions = hooks.useMemo(() => ({',
      '    inc: () => setCount((c) => c + 1),',
      '  }), []);',
      '  return { state: count, actions };',
      '}',
    ],
    distractors: ['  }), [count]);'],
    hints: ['Does `inc` need to read `count` directly?'],
    explanation: 'Because `inc` uses an updater function, it never reads `count`, so the actions object can be built once with `[]`. Listing `[count]` would rebuild it on every change and re-render every component that only dispatches.',
    skills: ['state-management'],
  }),
  drill({
    slug: 'provider-placement', title: 'Place the provider as low as possible',
    prompt: 'Export `providerPlacement(paths)`. Each path lists component names from the root to one consumer, such as `["App", "Layout", "Sidebar", "UserMenu"]`. Return the longest shared prefix: the path to the lowest component that is an ancestor of every consumer (a consumer may be its own ancestor). Return `[]` for no paths.',
    fn: 'providerPlacement', params: 'paths',
    sol: code`
      export function providerPlacement(paths) {
        if (paths.length === 0) return [];
        const prefix = [];
        for (let i = 0; i < paths[0].length; i++) {
          const name = paths[0][i];
          if (!paths.every((p) => p[i] === name)) break;
          prefix.push(name);
        }
        return prefix;
      }`,
    cases: [
      [[[['App', 'Layout', 'Sidebar', 'UserMenu'], ['App', 'Layout', 'Header', 'Avatar']]], ['App', 'Layout']],
      [[[['App', 'Checkout', 'Cart', 'Line'], ['App', 'Checkout', 'Cart', 'Total']]], ['App', 'Checkout', 'Cart']],
      [[[['App', 'Settings', 'Form'], ['App', 'Settings', 'Form']]], ['App', 'Settings', 'Form']],
      [[[['App', 'Home'], ['App', 'Admin', 'Users'], ['App', 'Home', 'Feed']]], ['App']],
      [[[]], []],
    ],
    hints: ['Walk the first path and stop at the first position where some other path differs.', "At each index `i` of the first path, keep going only while `paths.every((p) => p[i] === name)`. An empty list of paths returns `[]`."],
    why: 'A provider must wrap every consumer, and nothing more. Placing it at the lowest common ancestor keeps its re-renders, and the components that can see the value, as small as possible.',
  }),
  spotEx({
    slug: 'spot-stale-provider', title: 'Logged in, but nobody knows',
    prompt: 'After `login({ name: "Ada" })`, the provider\'s state holds the user, but every consumer still reads `user: null`. Click the buggy line.',
    code: code`
      function AuthProvider(hooks, props) {
        const [user, setUser] = hooks.useState(null);
        const login = hooks.useCallback((u) => setUser(u), []);
        const value = hooks.useMemo(() => ({ user, login }), [login]);
        return provide(AuthContext, value, props.children);
      }`,
    bugLines: [4],
    hints: ['Which values does the memoized object read?'],
    explanation: 'The memo reads `user` but only lists `login` as a dependency. `login` never changes, so the cached object, with `user: null` inside, is returned forever. Line 4 needs `[user, login]`.',
    skills: ['debugging', 'memoization'],
  }),
  tested({
    slug: 'bind-actions', title: 'Bind action creators once',
    prompt: 'Export `bindActions(dispatch, creators)`. `creators` maps names to functions that build actions, such as `add: (item) => ({ type: "add", item })`. Return an object with the same keys whose functions call `dispatch(creator(...args))` and return what `dispatch` returns.',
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
      ['dispatches built actions', `const sent = [];
const actions = mod.bindActions((a) => { sent.push(a); return 'ok'; }, {
  add: (item) => ({ type: 'add', item }),
  move: (from, to) => ({ type: 'move', from, to }),
  clear: () => ({ type: 'clear' }),
});
assert.equal(actions.add('pen'), 'ok');
actions.move(0, 2);
actions.clear();
assert.deepStrictEqual(sent, [{ type: 'add', item: 'pen' }, { type: 'move', from: 0, to: 2 }, { type: 'clear' }]);`],
      ['only the creator keys are exposed', `const actions = mod.bindActions(() => {}, { a: () => ({}), b: () => ({}) });
assert.deepStrictEqual(Object.keys(actions), ['a', 'b']);`],
      ['creators run at call time, once per call', `let built = 0;
const sent = [];
const actions = mod.bindActions((a) => { sent.push(a); return sent.length; }, { inc: (n) => { built++; return { type: 'inc', n }; } });
assert.equal(built, 0, 'binding must not call the creators');
assert.equal(actions.inc(1), 1);
assert.equal(actions.inc(2), 2);
assert.equal(built, 2);
assert.deepStrictEqual(sent, [{ type: 'inc', n: 1 }, { type: 'inc', n: 2 }]);`],
    ],
    hints: ['Loop over `Object.entries(creators)`.', 'Use rest parameters so creators can take any number of arguments.'],
    why: 'Binding once produces plain functions that components can call without knowing about `dispatch`. Because they only close over `dispatch`, which is stable, the whole object can live in an actions context that never changes.',
    skills: ['higher-order-functions'],
    reviewOf: `${C}/provider-design/context-store`,
  }),
  matchEx({
    slug: 'match-provider-fixes', title: 'Provider problems and fixes',
    prompt: 'Match each provider problem with the pattern that fixes it.',
    pairs: [
      ['Consumers re-render when the provider\'s parent re-renders', 'Memoize the value with useMemo'],
      ['A "Log out" button re-renders on every profile edit', 'Split state and actions contexts'],
      ['A hook returns undefined far from the real mistake', 'Throw in a custom hook when the provider is missing'],
      ['The app root is a pyramid of nested providers', 'Compose providers from a list'],
      ['A provider at the root re-renders the whole app', 'Move it down to the lowest common ancestor'],
    ],
    hints: ['Each fix targets exactly one symptom.'],
    explanation: 'Memoizing keeps value identity stable across unrelated renders. Splitting contexts keeps write-only components out of data updates. A throwing hook turns a silent default into a clear error. Composing tidies setup, and lowering a provider limits how much of the tree its changes touch.',
  }),
  tested({
    slug: 'context-store', title: 'Challenge: a split-context store', difficulty: 3,
    prompt: [
      'Export `createContextStore(reducer, initialState, creators)` that models a provider with separate state and actions contexts. Return:',
      '- `getStateValue()`: the current state.',
      '- `getActionsValue()`: an object of bound action creators (as in `bindActions`, each calling the store\'s `dispatch`). It must be the **same object** for the store\'s whole life.',
      '- `dispatch(action)`: computes `reducer(state, action)`. If the result is `Object.is`-equal to the current state, do nothing. Otherwise store it and call every `"state"` listener with the new state.',
      '- `subscribe(which, listener)`: `which` is `"state"` or `"actions"`. Returns an unsubscribe function. `"actions"` listeners are never called, because the actions value never changes.',
    ].join('\n'),
    fn: 'createContextStore', params: 'reducer, initialState, creators',
    sol: code`
      export function createContextStore(reducer, initialState, creators) {
        let state = initialState;
        const listeners = { state: new Set(), actions: new Set() };
        function dispatch(action) {
          const next = reducer(state, action);
          if (Object.is(next, state)) return;
          state = next;
          for (const fn of [...listeners.state]) fn(state);
        }
        const actions = {};
        for (const [name, create] of Object.entries(creators)) {
          actions[name] = (...args) => dispatch(create(...args));
        }
        return {
          getStateValue: () => state,
          getActionsValue: () => actions,
          dispatch,
          subscribe(which, listener) {
            listeners[which].add(listener);
            return () => listeners[which].delete(listener);
          },
        };
      }`,
    pre: `const reducer = (s, a) => {
  if (a.type === 'add') return { ...s, items: [...s.items, a.item] };
  if (a.type === 'clear') return s.items.length ? { ...s, items: [] } : s;
  return s;
};
const creators = { add: (item) => ({ type: 'add', item }), clear: () => ({ type: 'clear' }) };`,
    tests: [
      ['actions update state and notify state listeners', `const store = mod.createContextStore(reducer, { items: [] }, creators);
const seen = [];
store.subscribe('state', (s) => seen.push(s.items.length));
store.getActionsValue().add('pen');
store.getActionsValue().add('ink');
assert.deepStrictEqual(store.getStateValue(), { items: ['pen', 'ink'] });
assert.deepStrictEqual(seen, [1, 2]);`],
      ['the actions value never changes and never notifies', `const store = mod.createContextStore(reducer, { items: [] }, creators);
const a1 = store.getActionsValue();
let actionCalls = 0;
store.subscribe('actions', () => { actionCalls++; });
a1.add('x');
store.dispatch({ type: 'clear' });
assert.equal(store.getActionsValue(), a1, 'actions must keep their identity');
assert.equal(actionCalls, 0);`],
      ['no-op transitions do not notify', `const store = mod.createContextStore(reducer, { items: [] }, creators);
let calls = 0;
store.subscribe('state', () => { calls++; });
store.dispatch({ type: 'clear' });
store.dispatch({ type: 'unknown' });
assert.equal(calls, 0, 'returning the same state is not a change');`],
      ['unsubscribe stops notifications', `const store = mod.createContextStore(reducer, { items: [] }, creators);
let calls = 0;
const off = store.subscribe('state', () => { calls++; });
store.getActionsValue().add(1);
off();
store.getActionsValue().add(2);
assert.equal(calls, 1);`],
    ],
    hints: ['Build the actions object once, right after defining `dispatch`.', 'Keep a `Set` of listeners per context name.', 'Compare with `Object.is` before notifying.'],
    why: 'This is the split-context pattern in miniature: the state value changes and notifies its readers, while the actions value is built once and never notifies anyone. Skipping notifications for no-op transitions mirrors React bailing out when a reducer returns the same state.',
    skills: ['state-management', 'reducers'],
  }),
]);

export default module_('context-providers', 'Context and Provider Patterns', [lookup, design]);
