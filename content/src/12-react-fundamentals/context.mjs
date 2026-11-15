// Wave 17: useContext with the real `react` package. Rendering tests use react-dom/server (`render`); the
// interactive challenge mounts with react-dom/client into the fake DOM from ../13-react-state/_dom.mjs.
import { lesson, module_, codeEx, quiz, fillEx, spotEx, code } from '../_lib.mjs';
import { DOM_PRELUDE } from '../13-react-state/_dom.mjs';

const C = 'react-fundamentals/context';
const t = (name, body) => ({ name, code: body });
const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;
const R = "const React = await import('react');\nconst h = React.createElement;\n";
const REAL = `\n\n*(This lesson uses the real \`react\` package, not the element-object model from the earlier lessons. Write plain JavaScript with \`React.createElement\` (no JSX). The tests render your components with react-dom.)*`;

const ctx = lesson('use-context', 'Context: Values Without Prop Drilling', `
## Passing a value through many layers

A theme, the signed-in user or a cart is needed deep in the tree. Passing it as a prop through every component in between (\`App → Layout → Sidebar → Menu → Button\`) is **prop drilling**: the middle components receive props they never use. **Context** lets a component read a value from the nearest **provider** above it, however deep it sits.

~~~js
import React, { createContext, useContext } from 'react';
const h = React.createElement;

const ThemeContext = createContext('light');            // 1. default, used with no provider

function ThemedButton({ label }) {
  const theme = useContext(ThemeContext);                // 2. read the nearest provider
  return h('button', { className: 'btn-' + theme }, label);
}

function App() {
  return h(ThemeContext.Provider, { value: 'dark' },      // 3. everything inside sees 'dark'
    h(Toolbar));                                          //    Toolbar never mentions theme
}
~~~

Line 1 creates the context and its **default value**, which a component gets only when there is no provider above it. Line 2 reads the value. Line 3 provides a value to the whole subtree; a nested provider overrides it for its own subtree. When the provider's \`value\` changes, every component that reads the context re-renders.

### When to use it

Context suits values many components need: theme, locale, the current user, a store. It is not a replacement for all props: a component that reads context is harder to reuse elsewhere, and a frequently changing value re-renders every consumer. A common pattern is a context **plus a custom hook** (\`useCart()\`) that throws a clear error when the provider is missing.

### Common mistakes

- Forgetting the provider, so every consumer silently gets the default.
- Passing the value under another prop name (\`theme=\`): the provider's prop must be called \`value\`.
- Creating a new object for \`value\` on every render when nothing changed, which re-renders all consumers.
- Expecting a consumer above the provider to see its value: context only flows down.
`, [
  quiz({
    slug: 'quiz-prop-drilling',
    prompt: '`App` holds the signed-in user, and only `Avatar`, five components down, shows it. The four components in between just pass `user` along. What does context change?',
    options: [
      'Avatar reads the user from a provider; the middle layers drop the prop',
      'Each middle component gets a faster copy of the user from React',
      'The user is stored globally, so every component re-renders at once',
      'Avatar can now change the user without telling the App about it',
    ],
    answer: 0,
    explanation: 'A provider near the top makes the value available to any descendant through `useContext`, so the intermediate components no longer need a prop they never use. It is not a global variable: a component sees the nearest provider above it, and only components that read the context re-render when its value changes.',
    skills: ['react-rendering'],
  }),
  codeEx({
    slug: 'theme-context',
    title: 'A themed button',
    difficulty: 2,
    prompt:
      "Export `ThemeContext`, created with the default `'light'`, and `ThemedButton({ label })`, which reads the theme with `useContext` and renders `<button class=\"btn-<theme>\">label</button>`. Also export `Toolbar()`, which renders a `div` with class `toolbar` containing `ThemedButton` with label `Save` and **no theme prop**." + REAL,
    starter: "import React, { createContext, useContext } from 'react';\nconst h = React.createElement;\n\n// export ThemeContext, ThemedButton, Toolbar\n",
    solution: code`
      import React, { createContext, useContext } from 'react';
      const h = React.createElement;

      export const ThemeContext = createContext('light');

      export function ThemedButton({ label }) {
        const theme = useContext(ThemeContext);
        return h('button', { className: 'btn-' + theme }, label);
      }

      export function Toolbar() {
        return h('div', { className: 'toolbar' }, h(ThemedButton, { label: 'Save' }));
      }
    `,
    tests: [
      t('without a provider the default theme is used', has('ThemedButton') + R + "assert.equal(render(h(mod.Toolbar)), '<div class=\"toolbar\"><button class=\"btn-light\">Save</button></div>');"),
      t('a provider above Toolbar reaches the button', R + "assert.equal(render(h(mod.ThemeContext.Provider, { value: 'dark' }, h(mod.Toolbar))), '<div class=\"toolbar\"><button class=\"btn-dark\">Save</button></div>');"),
      t('the nearest provider wins', R + "const tree = h(mod.ThemeContext.Provider, { value: 'dark' }, h('main', null, h(mod.ThemedButton, { label: 'A' }), h(mod.ThemeContext.Provider, { value: 'contrast' }, h(mod.ThemedButton, { label: 'B' }))));\nassert.equal(render(tree), '<main><button class=\"btn-dark\">A</button><button class=\"btn-contrast\">B</button></main>');"),
    ],
    hints: [
      "createContext('light') makes the context; useContext(ThemeContext) inside ThemedButton reads it.",
      "ThemedButton: return h('button', { className: 'btn-' + theme }, label). Toolbar passes only label, never the theme.",
    ],
    explanation: 'The button never receives the theme as a prop: `useContext` finds the nearest `ThemeContext.Provider` above it, or falls back to the default given to `createContext`. That is why `Toolbar` stays unchanged when a theme is added, and why a nested provider can restyle one corner of the page.',
    skills: ['react-rendering'],
  }),
  codeEx({
    slug: 'user-menu-context',
    title: 'Signed in or not',
    difficulty: 2,
    prompt:
      "Export `UserContext`, created with the default `null`, and `UserMenu()`. `UserMenu` reads the user from the context and renders:\n\n- no user: `<button>Sign in</button>`;\n- a user `{ name }`: `<span class=\"user\">Hi, <name></span>`." + REAL,
    starter: "import React, { createContext, useContext } from 'react';\nconst h = React.createElement;\n\n// export UserContext and UserMenu\n",
    solution: code`
      import React, { createContext, useContext } from 'react';
      const h = React.createElement;

      export const UserContext = createContext(null);

      export function UserMenu() {
        const user = useContext(UserContext);
        if (user === null) return h('button', null, 'Sign in');
        return h('span', { className: 'user' }, 'Hi, ' + user.name);
      }
    `,
    tests: [
      t('no provider: a sign-in button', has('UserMenu') + R + "assert.equal(render(h(mod.UserMenu)), '<button>Sign in</button>');"),
      t('a provided user is greeted', R + "assert.equal(render(h(mod.UserContext.Provider, { value: { name: 'Ada' } }, h(mod.UserMenu))), '<span class=\"user\">Hi, Ada</span>');\nassert.equal(render(h(mod.UserContext.Provider, { value: { name: 'Linus' } }, h('nav', null, h(mod.UserMenu)))), '<nav><span class=\"user\">Hi, Linus</span></nav>');"),
      t('an explicit null value means signed out', R + "assert.equal(render(h(mod.UserContext.Provider, { value: { name: 'Ada' } }, h(mod.UserContext.Provider, { value: null }, h(mod.UserMenu)))), '<button>Sign in</button>');"),
    ],
    hints: [
      'The default null stands for "nobody is signed in"; branch on it inside UserMenu.',
      "if (user === null) return h('button', null, 'Sign in'); otherwise h('span', { className: 'user' }, 'Hi, ' + user.name).",
    ],
    explanation: 'A context can carry an object, and its default doubles as the "nothing provided" state. A nested provider with `value: null` signs the subtree out again, which is how tests and previews render one part of an app as a different user.',
    reviewOf: `${C}/use-context/cart-context-click`,
    skills: ['react-rendering'],
  }),
  fillEx({
    slug: 'fill-use-context',
    title: 'Provide and read a context',
    difficulty: 1,
    prompt: 'Complete the code: the app provides the locale `fr`, and the label reads it.',
    template: "const LocaleContext = createContext('en');\n\nfunction Label() {\n  const locale = ___(LocaleContext);\n  return h('span', null, locale);\n}\n\nfunction App() {\n  return h(LocaleContext.___, { ___: 'fr' }, h(Label));\n}",
    blanks: [['useContext', 'React.useContext'], ['Provider'], ['value']],
    hints: ['The provider is a property of the context object, and its prop has a fixed name.'],
    explanation: '`useContext(LocaleContext)` reads the nearest provider, `LocaleContext.Provider` is the component that provides it, and the provided value always goes in the `value` prop.',
    skills: ['react-rendering'],
  }),
  spotEx({
    slug: 'spot-provider-prop',
    title: 'Spot the bug: the provider that provides nothing',
    difficulty: 2,
    prompt: 'The app wraps everything in a provider meant to set the dark theme, yet every button renders with the class `btn-undefined`. Which line is wrong?',
    code: code`
      const ThemeContext = createContext('light');

      function Button({ label }) {
        const theme = useContext(ThemeContext);
        return h('button', { className: 'btn-' + theme }, label);
      }

      export function App() {
        return h(ThemeContext.Provider, { theme: 'dark' }, h(Button, { label: 'Save' }));
      }
    `,
    bugLines: [9],
    hints: ['Which prop name does a context provider read?'],
    explanation: 'Line 9 passes the theme as `theme`, but a provider only reads its `value` prop. A provider without `value` provides `undefined`: the default from `createContext` is used only when there is no provider above the component at all. Write `{ value: \'dark\' }`.',
    skills: ['react-rendering'],
  }),
  codeEx({
    slug: 'cart-context-click',
    title: 'Challenge: a cart shared through context',
    difficulty: 3,
    prompt:
      'Export `CartProvider({ children })`, `useCart()`, `AddButton({ id })` and `CartBadge()`.\n\n' +
      '- `CartProvider` keeps an array of item ids in state and provides `{ items, add }`, where `add(id)` appends an id.\n' +
      "- `useCart()` returns the provided value, and throws `new Error('useCart must be used inside CartProvider')` when there is no provider (create the context with `null`).\n" +
      "- `AddButton({ id })` renders `<button>Add <id></button>` and calls `add(id)` when clicked.\n" +
      "- `CartBadge()` renders `<span>Cart: <count></span>`.\n\n" +
      'A button and a badge that are siblings, with no props connecting them, must stay in sync. The tests click buttons in a real react-dom tree.' + REAL,
    starter: "import React, { createContext, useContext, useState } from 'react';\nconst h = React.createElement;\n\n// export CartProvider, useCart, AddButton, CartBadge\n",
    solution: code`
      import React, { createContext, useContext, useState } from 'react';
      const h = React.createElement;

      const CartContext = createContext(null);

      export function CartProvider({ children }) {
        const [items, setItems] = useState([]);
        const add = (id) => setItems((prev) => [...prev, id]);
        return h(CartContext.Provider, { value: { items, add } }, children);
      }

      export function useCart() {
        const value = useContext(CartContext);
        if (value === null) throw new Error('useCart must be used inside CartProvider');
        return value;
      }

      export function AddButton({ id }) {
        const { add } = useCart();
        return h('button', { onClick: () => add(id) }, 'Add ' + id);
      }

      export function CartBadge() {
        const { items } = useCart();
        return h('span', null, 'Cart: ' + items.length);
      }
    `,
    tests: [
      t('sibling button and badge stay in sync', has('CartProvider') + DOM_PRELUDE + "const m = mount(React.createElement(mod.CartProvider, null, React.createElement('div', null, React.createElement(mod.AddButton, { id: 'lamp' }), React.createElement(mod.AddButton, { id: 'desk' })), React.createElement(mod.CartBadge)));\nassert.ok(m.text().endsWith('Cart: 0'), m.text());\nm.click('Add lamp'); m.click('Add desk'); m.click('Add lamp');\nassert.ok(m.text().endsWith('Cart: 3'), m.text());\nm.unmount();"),
      t('useCart exposes the ids in order', DOM_PRELUDE + "function Ids() { const { items } = mod.useCart(); return React.createElement('i', null, items.join(',')); }\nconst m = mount(React.createElement(mod.CartProvider, null, React.createElement(mod.AddButton, { id: 'a' }), React.createElement(mod.AddButton, { id: 'b' }), React.createElement(Ids)));\nm.click('Add b'); m.click('Add a');\nassert.ok(m.text().endsWith('b,a'), m.text());\nm.unmount();"),
      t('two providers keep separate carts', DOM_PRELUDE + "const cart = (id) => React.createElement(mod.CartProvider, null, React.createElement(mod.AddButton, { id }), React.createElement(mod.CartBadge));\nconst m = mount(React.createElement('div', null, cart('x'), cart('y')));\nm.click('Add x'); m.click('Add x');\nassert.equal(m.text(), 'Add xCart: 2Add yCart: 0');\nm.unmount();"),
      t('outside a provider the hook throws a clear error', "const React = await import('react');\nassert.throws(() => render(React.createElement(mod.CartBadge)), /useCart must be used inside CartProvider/);"),
    ],
    hints: [
      'The state lives in CartProvider; the provided value is an object holding the items and the add function.',
      'Create the context with null, and in useCart throw when useContext returns null.',
      'AddButton and CartBadge each call useCart(); neither receives cart data as a prop.',
    ],
    explanation: 'The provider owns the state and hands out both the data and the function that changes it, so a click in one branch of the tree re-renders the badge in another: the provider re-renders with new items, and every consumer of the context renders with the new value. Each `CartProvider` instance has its own state, which is why two carts on one page stay separate. The throwing hook turns a forgotten provider into an immediate, readable error.',
    skills: ['react-rendering', 'state-management'],
  }),
]);

export default module_('context', 'Real React: Context', [ctx]);
