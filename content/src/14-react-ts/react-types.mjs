// Wave 17: React's own types with the real `react` package and @types/react: ReactNode and children, component
// props from ComponentProps, event and handler types, typed refs, and a typed context with a safe hook.
// TS learner code is type-checked in strict mode; typeTests pin the types themselves.
import { lesson, module_, codeEx, quiz, fillEx, spotEx, code } from '../_lib.mjs';

const C = 'react-ts/react-types';
const t = (name, body) => ({ name, code: body });
// The attributes of the first <button ...> tag, sorted, so tests do not depend on prop order.
const ATTRS = "const attrs = (x) => (x.match(/^<button([^>]*)>/) || ['', ''])[1].trim().split(/ (?=[a-z-]+=)/).sort();\n";
const REAL = `\n\n*(This lesson uses the real \`react\` package and its type definitions. Write TypeScript without JSX: \`createElement(type, props, ...children)\`. The tests render your component with react-dom/server and type-check your module in strict mode.)*`;

// ---------------------------------------------------------------- Lesson 1: ReactNode, children, ComponentProps
const nodes = lesson('reactnode-and-props', 'ReactNode, Children and ComponentProps', `
## The types React itself uses

Until now this course typed its own element model. Real React ships types in \`@types/react\`, and three of them cover most component signatures:

- **\`ReactNode\`**: anything React can render as a child: an element, a string, a number, \`null\`, \`undefined\`, a boolean (renders nothing) or an array of those. Use it for \`children\` and for "slot" props such as \`title\` or \`footer\`.
- **\`ReactElement\`**: exactly one element made by \`createElement\` (or JSX). A string is **not** an element.
- **\`ComponentProps<'button'>\`**: every prop a real \`<button>\` accepts (\`type\`, \`disabled\`, \`onClick\`, \`aria-*\`...). Intersect it with your own props to build a wrapper that passes the rest through.

~~~ts
import { createElement, type ReactNode, type ComponentProps } from 'react';

type ButtonProps = ComponentProps<'button'> & { variant?: 'primary' | 'ghost' };   // 1.

export function Button({ variant = 'primary', className, ...rest }: ButtonProps) {  // 2.
  const cls = 'btn btn-' + variant + (className ? ' ' + className : '');
  return createElement('button', { ...rest, className: cls });                       // 3.
}

export function Card({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return createElement('section', { className: 'card' }, createElement('h2', null, title), children);
}
~~~

Line 1 combines the native button props with one prop of our own. Line 2 pulls out what the wrapper handles and keeps everything else in \`rest\`, including \`children\`, \`onClick\` and \`disabled\`. Line 3 passes the rest through, so callers can use every native attribute without the wrapper listing them.

### Common mistakes

- \`children: ReactElement\` (or \`JSX.Element\`): then \`Card\` rejects the string \`"Hello"\`.
- \`children: string\`: then it rejects elements and arrays.
- Typing a wrapper's props by hand (\`{ onClick?: () => void; disabled?: boolean }\`) and forgetting \`type\`, \`aria-label\` and the rest.
- Spreading \`rest\` **after** your own \`className\`, so a caller's \`className\` silently replaces yours.
`, [
  quiz({
    slug: 'quiz-reactnode',
    prompt: '`Card` must accept `"Hello"`, `42`, `null`, an element, or an array of those as `children`. Which type fits?',
    options: [
      '`ReactNode`',
      '`ReactElement`',
      '`JSX.Element[]`',
      '`string | Element`',
    ],
    answer: 0,
    explanation: '`ReactNode` is the union of everything React can render as a child, including strings, numbers, `null` and nested arrays. `ReactElement` and `JSX.Element` mean exactly one element, so they reject plain text; `Element` is the DOM type, not a React one.',
    skills: ['react-rendering'],
  }),
  codeEx({
    slug: 'card-reactnode',
    title: 'A card that renders any node',
    difficulty: 2,
    language: 'ts',
    prompt:
      'Export `Card({ title, children, footer })`. `title` is required and `children` and `footer` are optional; all three are `ReactNode`. Return `<section class="card">` with an `h2` holding the title, then a `div class="body"` holding the children, then, **only when `footer` is not `null` or `undefined`**, a `footer` element holding it.' + REAL,
    starter: "import { createElement, type ReactNode } from 'react';\n\nexport function Card(props: { title: ReactNode; children?: ReactNode; footer?: ReactNode }) {\n  // your code here\n}\n",
    solution: code`
      import { createElement, type ReactNode } from 'react';

      interface CardProps {
        title: ReactNode;
        children?: ReactNode;
        footer?: ReactNode;
      }

      export function Card({ title, children, footer }: CardProps) {
        return createElement(
          'section',
          { className: 'card' },
          createElement('h2', null, title),
          createElement('div', { className: 'body' }, children),
          footer == null ? null : createElement('footer', null, footer),
        );
      }
    `,
    tests: [
      t('text, numbers and elements all render', "const React = await import('react');\nconst h = React.createElement;\nassert.equal(render(h(mod.Card, { title: 'Stats' }, 'Total: ', 42)), '<section class=\"card\"><h2>Stats</h2><div class=\"body\">Total: 42</div></section>');\nassert.equal(render(h(mod.Card, { title: h('em', null, 'New') }, [h('p', { key: 'a' }, 'a'), h('p', { key: 'b' }, 'b')])), '<section class=\"card\"><h2><em>New</em></h2><div class=\"body\"><p>a</p><p>b</p></div></section>');"),
      t('the footer appears only when given, and 0 counts as given', "const React = await import('react');\nconst h = React.createElement;\nassert.equal(render(h(mod.Card, { title: 'T', footer: 'Saved' })), '<section class=\"card\"><h2>T</h2><div class=\"body\"></div><footer>Saved</footer></section>');\nassert.equal(render(h(mod.Card, { title: 'T', footer: 0 })), '<section class=\"card\"><h2>T</h2><div class=\"body\"></div><footer>0</footer></section>');\nassert.equal(render(h(mod.Card, { title: 'T', footer: null })), '<section class=\"card\"><h2>T</h2><div class=\"body\"></div></section>');"),
      t('null and false children render nothing', "const React = await import('react');\nconst h = React.createElement;\nassert.equal(render(h(mod.Card, { title: 'T' }, null, false)), '<section class=\"card\"><h2>T</h2><div class=\"body\"></div></section>');"),
    ],
    typeTests: [
      "import { createElement } from 'react';",
      "import { Card } from './solution';",
      "createElement(Card, { title: 'a', footer: 3 }, 'text', 7, null);",
      "createElement(Card, { title: createElement('b', null, 'x') });",
      '// @ts-expect-error: title is required',
      'createElement(Card, {});',
      '// @ts-expect-error: a plain object is not a ReactNode',
      "createElement(Card, { title: { label: 'x' } });",
    ].join('\n'),
    hints: [
      'Type all three props as ReactNode, with children and footer optional.',
      'createElement takes the children after the props; for the footer use footer == null ? null : createElement(\'footer\', null, footer), so 0 and \'\' still render.',
    ],
    explanation: '`ReactNode` lets callers pass text, numbers, elements, arrays or nothing, and the type-checker rejects things React cannot render, such as a plain object. The footer check uses `== null` rather than truthiness, because `0` is a valid node that a truthiness check would drop. Returning `null` for a missing child is how React says "render nothing here".',
    skills: ['react-rendering'],
  }),
  codeEx({
    slug: 'button-props',
    title: 'A button wrapper with ComponentProps',
    difficulty: 2,
    language: 'ts',
    prompt:
      "Export `Button(props)` where `props` is `ComponentProps<'button'> & { variant?: 'primary' | 'ghost' }` (default `'primary'`). Render a `button` that receives every other prop unchanged (children, `type`, `disabled`, `onClick`, `aria-*`...) and the class `btn btn-<variant>`, followed by the caller's `className` when one is given (`btn btn-ghost wide`)." + REAL,
    starter: "import { createElement, type ComponentProps } from 'react';\n\ntype ButtonProps = ComponentProps<'button'> & { variant?: 'primary' | 'ghost' };\n\nexport function Button(props: ButtonProps) {\n  // your code here\n}\n",
    solution: code`
      import { createElement, type ComponentProps } from 'react';

      type ButtonProps = ComponentProps<'button'> & { variant?: 'primary' | 'ghost' };

      export function Button({ variant = 'primary', className, ...rest }: ButtonProps) {
        const cls = 'btn btn-' + variant + (className ? ' ' + className : '');
        return createElement('button', { ...rest, className: cls });
      }
    `,
    tests: [
      t('default variant and pass-through attributes', "const React = await import('react');\nconst h = React.createElement;\nconst html = render(h(mod.Button, { type: 'submit', disabled: true }, 'Save'));\n" + ATTRS + "assert.deepStrictEqual(attrs(html), ['class=\"btn btn-primary\"', 'disabled=\"\"', 'type=\"submit\"']);\nassert.ok(html.endsWith('>Save</button>'), html);"),
      t("variant and the caller's className are combined", "const React = await import('react');\nconst h = React.createElement;\nconst html = render(h(mod.Button, { variant: 'ghost', className: 'wide', 'aria-label': 'Close' }, 'x'));\n" + ATTRS + "assert.deepStrictEqual(attrs(html), ['aria-label=\"Close\"', 'class=\"btn btn-ghost wide\"']);\nassert.ok(html.endsWith('>x</button>'), html);"),
      t('variant is not passed on to the DOM', "const React = await import('react');\nconst h = React.createElement;\nconst html = render(h(mod.Button, { variant: 'ghost' }, 'ok'));\nassert.ok(!html.includes('variant'), html);\nassert.equal(html, '<button class=\"btn btn-ghost\">ok</button>');"),
    ],
    typeTests: [
      "import { createElement } from 'react';",
      "import { Button } from './solution';",
      "createElement(Button, { type: 'button', onClick: (e) => { e.currentTarget.disabled = true; } }, 'Go');",
      "createElement(Button, { variant: 'ghost', 'aria-label': 'Close' });",
      '// @ts-expect-error: not a variant',
      "createElement(Button, { variant: 'danger' });",
      '// @ts-expect-error: not a button attribute',
      "createElement(Button, { href: '/home' });",
    ].join('\n'),
    hints: [
      'Destructure what the wrapper owns (variant with its default, className) and gather the rest with ...rest.',
      "Build the class string, then createElement('button', { ...rest, className: cls }): rest first, so your className wins and variant never reaches the DOM.",
    ],
    explanation: "`ComponentProps<'button'>` gives the wrapper every attribute a real button has, so callers can use `type`, `disabled`, `onClick` with a correctly typed event, and `aria-*` without the wrapper listing them; `href` is rejected because a button has none. Pulling `variant` and `className` out of `rest` keeps them from leaking to the DOM, and spreading `rest` before your own `className` means a caller cannot overwrite the class you built.",
    skills: ['react-rendering', 'generics'],
  }),
  fillEx({
    slug: 'fill-children-type',
    title: 'Type a layout\'s children',
    difficulty: 1,
    prompt: 'A `Layout` component must accept text, elements, numbers or nothing as its children. Fill in the type.',
    template: "import { createElement, type ReactNode } from 'react';\n\nexport function Layout({ children }: { children?: ___ }) {\n  return createElement('main', null, children);\n}",
    blanks: [['ReactNode', 'React.ReactNode']],
    hints: ['It is already imported at the top.'],
    explanation: '`ReactNode` is the type for anything renderable. `ReactElement` or `JSX.Element` would reject plain text, and `string` would reject elements.',
    skills: ['react-rendering'],
  }),
  quiz({
    slug: 'quiz-element-vs-node',
    difficulty: 2,
    prompt: "`Panel` declares `children: ReactElement`. A caller writes `createElement(Panel, null, 'Loading...')`. What happens?",
    options: [
      'A type error: a string is a ReactNode but not a ReactElement',
      'It compiles, since React converts the string into an element',
      'It compiles, but React throws at runtime for a string child',
      'A type error, because createElement accepts no string children',
    ],
    answer: 0,
    explanation: '`ReactElement` is one element object; a string is a valid child but not an element, so the compiler rejects the call. Unless the component really needs a single element (to clone it, for example), type `children` as `ReactNode`.',
    skills: ['react-rendering'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: events, refs and context
const apis = lesson('events-refs-context-types', 'Typing Events, Refs and Context', `
## Event, ref and context types

**Events.** React passes its own event objects, generic in the element type:

| prop | event type | handler type |
|---|---|---|
| \`onClick\` on a button | \`MouseEvent<HTMLButtonElement>\` | \`MouseEventHandler<HTMLButtonElement>\` |
| \`onChange\` on an input | \`ChangeEvent<HTMLInputElement>\` | \`ChangeEventHandler<HTMLInputElement>\` |
| \`onSubmit\` on a form | \`FormEvent<HTMLFormElement>\` | \`FormEventHandler<HTMLFormElement>\` |
| \`onKeyDown\` | \`KeyboardEvent<HTMLInputElement>\` | \`KeyboardEventHandler<HTMLInputElement>\` |

Import them from \`react\`, not the DOM globals of the same name. \`e.currentTarget\` is typed as the element the handler is attached to, so \`e.currentTarget.value\` is a \`string\` on an input.

**Refs.** \`useRef<HTMLInputElement>(null)\` gives a ref whose \`current\` is \`HTMLInputElement | null\`: it is \`null\` until React attaches the node, so write \`inputRef.current?.focus()\`.

**Context.** A context without a sensible default is created with \`null\`, and a custom hook turns "no provider" into a clear error instead of \`null\` checks everywhere:

~~~ts
type Session = { userId: string; role: 'admin' | 'member' };
const SessionContext = createContext<Session | null>(null);      // 1.

export function useSession(): Session {                          // 2.
  const value = useContext(SessionContext);
  if (value === null) throw new Error('useSession must be used inside SessionProvider');
  return value;                                                  // 3. narrowed to Session
}
~~~

Line 1 admits the "no provider" state in the type. Line 2 promises callers a \`Session\`, never \`null\`. Line 3 is narrowed by the check, so components using the hook need no \`?.\`.

### Common mistakes

- \`(e: any) => ...\` handlers: a typo such as \`e.target.vaule\` compiles.
- \`createContext<Session>({} as Session)\`: a lie that compiles and crashes when a provider is missing.
- \`useRef<HTMLInputElement>()\` without \`null\`, then calling \`ref.current.focus()\` without a check.
- Using the DOM's global \`MouseEvent\` type for a React handler.
`, [
  quiz({
    slug: 'quiz-change-event-type',
    prompt: 'What is the type of `e` in `createElement(\'input\', { onChange: (e) => setName(e.currentTarget.value) })`?',
    options: [
      '`ChangeEvent<HTMLInputElement>` from react',
      'The DOM global `Event`, with an untyped target',
      '`InputEvent<HTMLInputElement>` from the DOM lib',
      '`FormEvent<HTMLFormElement>` from react',
    ],
    answer: 0,
    explanation: "React's `onChange` on an input is typed `ChangeEventHandler<HTMLInputElement>`, so the parameter is React's `ChangeEvent<HTMLInputElement>` and `e.currentTarget.value` is a `string`. React wraps native events in its own synthetic event types, which is why the React imports, not the DOM globals, are the right annotations.",
    skills: ['type-narrowing'],
  }),
  codeEx({
    slug: 'typed-handlers',
    title: 'Typed handler factories',
    difficulty: 2,
    language: 'ts',
    prompt:
      'Export three factories with React\'s handler types:\n\n' +
      '- `inputHandler(set: (value: string) => void): ChangeEventHandler<HTMLInputElement>` calls `set(e.currentTarget.value)`;\n' +
      '- `submitHandler(onSubmit: () => void): FormEventHandler<HTMLFormElement>` calls `e.preventDefault()` first, then `onSubmit()`;\n' +
      "- `enterHandler(onEnter: (value: string) => void): KeyboardEventHandler<HTMLInputElement>` calls `onEnter(e.currentTarget.value)` only when `e.key === 'Enter'`.\n\n" +
      'Import the types from `react`. The type tests attach your handlers to real `createElement` props.' + REAL,
    starter: "import type { ChangeEventHandler, FormEventHandler, KeyboardEventHandler } from 'react';\n\nexport function inputHandler(set: (value: string) => void): ChangeEventHandler<HTMLInputElement> {\n  // your code here\n}\n\nexport function submitHandler(onSubmit: () => void): FormEventHandler<HTMLFormElement> {\n  // your code here\n}\n\nexport function enterHandler(onEnter: (value: string) => void): KeyboardEventHandler<HTMLInputElement> {\n  // your code here\n}\n",
    solution: code`
      import type { ChangeEventHandler, FormEventHandler, KeyboardEventHandler } from 'react';

      export function inputHandler(set: (value: string) => void): ChangeEventHandler<HTMLInputElement> {
        return (e) => set(e.currentTarget.value);
      }

      export function submitHandler(onSubmit: () => void): FormEventHandler<HTMLFormElement> {
        return (e) => {
          e.preventDefault();
          onSubmit();
        };
      }

      export function enterHandler(onEnter: (value: string) => void): KeyboardEventHandler<HTMLInputElement> {
        return (e) => {
          if (e.key === 'Enter') onEnter(e.currentTarget.value);
        };
      }
    `,
    tests: [
      t('inputHandler forwards the current value', "const got = [];\nconst h = mod.inputHandler((v) => got.push(v));\nh({ currentTarget: { value: 'Ada' }, target: { value: 'ignored' } });\nh({ currentTarget: { value: '' }, target: {} });\nassert.deepStrictEqual(got, ['Ada', '']);"),
      t('submitHandler prevents the default before calling onSubmit', "const order = [];\nconst h = mod.submitHandler(() => order.push('submit'));\nh({ preventDefault: () => order.push('prevent') });\nassert.deepStrictEqual(order, ['prevent', 'submit']);"),
      t('enterHandler reacts only to Enter', "const got = [];\nconst h = mod.enterHandler((v) => got.push(v));\nfor (const key of ['a', 'Enter', 'enter', 'Escape', 'Enter']) h({ key, currentTarget: { value: key + '!' } });\nassert.deepStrictEqual(got, ['Enter!', 'Enter!']);"),
    ],
    typeTests: [
      "import { createElement } from 'react';",
      "import { inputHandler, submitHandler, enterHandler } from './solution';",
      "createElement('input', { onChange: inputHandler(() => {}), onKeyDown: enterHandler(() => {}) });",
      "createElement('form', { onSubmit: submitHandler(() => {}) });",
      '// @ts-expect-error: the value is a string, not a number',
      'inputHandler((n: number) => {});',
      '// @ts-expect-error: onSubmit takes no arguments',
      'submitHandler((value: string) => {});',
    ].join('\n'),
    hints: [
      'With the return type declared, `return (e) => ...` gets its parameter type from context: no annotation needed on e.',
      'Use e.currentTarget.value (typed as the element the handler is on); call e.preventDefault() before onSubmit(); compare e.key with \'Enter\'.',
    ],
    explanation: "Declaring the factory's return type as React's handler type types the event parameter for you: `e.currentTarget` is an `HTMLInputElement`, so `.value` is a `string`, and `e.key` exists on keyboard events. `currentTarget` is the element the handler is attached to, which is why it is better typed than `target` (which may be a child). The type tests attach the handlers to real element props, so a handler typed for the wrong element or event would not compile.",
    reviewOf: `${C}/events-refs-context-types/typed-context`,
    skills: ['type-narrowing'],
  }),
  codeEx({
    slug: 'typed-context',
    title: 'Challenge: a typed context with a safe hook',
    difficulty: 3,
    language: 'ts',
    prompt:
      "Export a typed session context:\n\n" +
      "- `type Session = { userId: string; role: 'admin' | 'member' }` (export it);\n" +
      '- `SessionContext`, created with `createContext<Session | null>(null)`;\n' +
      '- `SessionProvider({ session, children })` that provides `session` (children is `ReactNode`);\n' +
      "- `useSession(): Session` that reads the context and throws `new Error('useSession must be used inside SessionProvider')` when there is no provider;\n" +
      "- `RoleBadge()`, a component that uses `useSession()` and renders `<span class=\"badge\">admin</span>` or `<span class=\"badge\">member</span>`.\n\n" +
      'The return type of `useSession` must be `Session`, never `Session | null`.' + REAL,
    starter: "import { createContext, createElement, useContext, type ReactNode } from 'react';\n\n// export type Session, SessionContext, SessionProvider, useSession, RoleBadge\n",
    solution: code`
      import { createContext, createElement, useContext, type ReactNode } from 'react';

      export type Session = { userId: string; role: 'admin' | 'member' };

      export const SessionContext = createContext<Session | null>(null);

      export function SessionProvider({ session, children }: { session: Session; children?: ReactNode }) {
        return createElement(SessionContext.Provider, { value: session }, children);
      }

      export function useSession(): Session {
        const value = useContext(SessionContext);
        if (value === null) throw new Error('useSession must be used inside SessionProvider');
        return value;
      }

      export function RoleBadge() {
        const { role } = useSession();
        return createElement('span', { className: 'badge' }, role);
      }
    `,
    tests: [
      t('the badge reads the nearest provider', "const React = await import('react');\nconst h = React.createElement;\nassert.equal(render(h(mod.SessionProvider, { session: { userId: 'u1', role: 'admin' } }, h(mod.RoleBadge))), '<span class=\"badge\">admin</span>');\nconst nested = h(mod.SessionProvider, { session: { userId: 'u1', role: 'admin' } }, h('div', null, h(mod.SessionProvider, { session: { userId: 'u2', role: 'member' } }, h(mod.RoleBadge))));\nassert.equal(render(nested), '<div><span class=\"badge\">member</span></div>');"),
      t('outside a provider the hook throws a clear error', "const React = await import('react');\nassert.throws(() => render(React.createElement(mod.RoleBadge)), /useSession must be used inside SessionProvider/);"),
      t('SessionContext is a real context with a null default', "const React = await import('react');\nconst h = React.createElement;\nfunction Probe() { const v = React.useContext(mod.SessionContext); return h('i', null, v === null ? 'none' : v.userId); }\nassert.equal(render(h(Probe)), '<i>none</i>');\nassert.equal(render(h(mod.SessionProvider, { session: { userId: 'u9', role: 'member' } }, h(Probe))), '<i>u9</i>');"),
    ],
    typeTests: [
      "import { useSession, SessionProvider, type Session } from './solution';",
      "import { createElement } from 'react';",
      'function Ok() { const s: Session = useSession(); return s.userId; }',
      "createElement(SessionProvider, { session: { userId: 'a', role: 'admin' } });",
      '// @ts-expect-error: not a role',
      "createElement(SessionProvider, { session: { userId: 'a', role: 'owner' } });",
      'function NoNullCheckNeeded() { return useSession().role.toUpperCase(); }',
    ].join('\n'),
    hints: [
      'createContext<Session | null>(null) admits "no provider" in the type; the provider is createElement(SessionContext.Provider, { value: session }, children).',
      'In useSession, compare the context value with null and throw; after the throw TypeScript narrows the value to Session.',
      'RoleBadge calls useSession() and renders the role inside a span with className badge.',
    ],
    explanation: 'Typing the context as `Session | null` is honest: before a provider exists there is no session. The hook does the null check once and returns the narrowed `Session`, so every component that uses it gets a non-null type and a clear error message when the provider is missing, instead of a `TypeError` deep in a render. Nested providers work because `useContext` reads the nearest provider above the component.',
    skills: ['type-narrowing', 'react-rendering'],
  }),
  fillEx({
    slug: 'fill-typed-ref',
    title: 'Type a DOM ref',
    difficulty: 1,
    prompt: 'Type the ref so it can hold the input element, and focus it safely after mount.',
    template: "const inputRef = useRef<___>(null);\nuseEffect(() => {\n  inputRef.current___focus();\n}, []);",
    blanks: [['HTMLInputElement'], ['?.']],
    hints: ['current is null until React attaches the element.'],
    explanation: "`useRef<HTMLInputElement>(null)` makes `current` an `HTMLInputElement | null`. Optional chaining calls `focus()` only when the element is attached, which strict mode requires you to handle.",
    skills: ['type-narrowing'],
  }),
  spotEx({
    slug: 'spot-context-lie',
    title: 'Spot the bug: the context that lies',
    difficulty: 2,
    prompt: "A test renders `<CartButton />` without `CartProvider` and crashes with `TypeError: Cannot read properties of undefined (reading 'length')`, even though the code compiled in strict mode. Which line lets the compiler believe something false?",
    code: code`
      type Cart = { items: string[]; add: (id: string) => void };
      const CartContext = createContext<Cart>({} as Cart);

      export function useCart(): Cart {
        return useContext(CartContext);
      }

      export function CartButton() {
        const { items } = useCart();
        return createElement('button', null, 'Cart (' + items.length + ')');
      }
    `,
    bugLines: [2],
    hints: ['What does the context contain when no provider is above the component?'],
    explanation: "Line 2 gives the context a default of `{} as Cart`: an empty object that the type claims has `items` and `add`. Without a provider, `useCart` returns it and `items.length` crashes. Use `createContext<Cart | null>(null)` and make `useCart` throw a clear error when the value is `null`.",
    skills: ['type-narrowing'],
  }),
]);

export default module_('react-types', 'Real React Types: Nodes, Events, Refs and Context', [nodes, apis]);
