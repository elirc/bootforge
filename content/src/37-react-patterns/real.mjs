// Real React core items for React App Architecture (wave 15, review B-04/B-13). Every componentEx runs in
// jsdom with Testing Library and React 18 (the grader has no React Compiler and no React 19 APIs; those are
// taught as concepts). Each lesson's array is appended after its existing exercises by the course file, and
// these items, together with the lesson's worked example, are the lesson's core. Time, data and servers come
// in as props (an injected timer, an injected api): no real timers or network.
import { componentEx, writtenEx, code } from '../_lib.mjs';

/** First lines of every component test: the export exists, plus small helpers. */
export const need = (name) => `assert.equal(typeof mod.${name}, 'function', 'export ${name}');\nconst h = React.createElement;\nconst absent = (el, msg) => assert.ok(el === null, msg || 'expected no matching element');\nconst user = rtl.userEvent.setup({ delay: null, pointerEventsCheck: 0 });\n`;

/** Deferred promises the tests resolve by hand. */
export const DEFER = `const defer = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };\n`;

/** React logs caught render errors with console.error; tests that throw on purpose silence it. */
export const QUIET = `const quiet = async (fn) => { const saved = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = saved; } };\n`;

export const core = (spec) => componentEx({ tier: 'core', difficulty: 2, ...spec });

/** Explain-back (README §3 core template): 2–3 sentences, 2–3 rubric bullets, a 200–350 character model. */
export function explain({ slug, title, prompt, model, rubric, explanation, skills, hints }) {
  if (!Array.isArray(rubric) || rubric.length < 2 || rubric.length > 3) throw new Error(`explain ${slug}: give 2-3 rubric items`);
  if (model.length < 180 || model.length > 380) throw new Error(`explain ${slug}: model answer is ${model.length} chars; aim for 200-350`);
  return writtenEx({
    slug, title,
    prompt: `${prompt}\n\nAnswer in 2–3 sentences in your own words, without looking back at the lesson. Then compare your answer with the checklist.`,
    solution: model,
    rubric: rubric.map(([id, label]) => ({ id, label })),
    difficulty: 2,
    tier: 'core',
    hints: hints ?? ['Explain it as you would to a teammate reviewing your pull request: what happens, and why it matters.'],
    explanation,
    ...(skills ? { skills } : {}),
  });
}

// ---------------------------------------------------------------- hook-runtime / hook-slots

const PROFILE = code`
  import { useEffect, useState } from 'react';

  export function Profile({ user }) {
    const [editing, setEditing] = useState(false);
    useEffect(() => {
      document.title = user ? 'Profile: ' + user.name : 'Sign in';
    }, [user]);
    if (!user) return <p>Sign in to see your profile</p>;
    return (
      <section>
        <h2>{user.name}</h2>
        {editing ? <p>Editing {user.name}</p> : null}
        <button onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>
      </section>
    );
  }
`;

const hookSlots = [
  core({
    slug: 'profile-hooks-top-level',
    title: 'Fix a hook after an early return',
    skills: ['react-hooks', 'debugging'],
    prompt: code`
      This runs in **real React 18** (jsdom and Testing Library). The starter's \`Profile({ user })\` works when it
      mounts with a user, but the app crashes when the same \`Profile\` goes from signed out to signed in:
      React throws **"Rendered more hooks than during the previous render"**.

      Fix it so that:

      - with no \`user\` it renders \`<p>Sign in to see your profile</p>\`,
      - with a user it renders \`<h2>{name}</h2>\` and an **Edit** button that toggles to **Done** and shows
        \`<p>Editing {name}</p>\`,
      - \`document.title\` is **Profile: Ada** while Ada is signed in and **Sign in** while nobody is,
      - the same mounted \`Profile\` survives signing in and signing out (the tests re-render it with new props).

      Keep the early return for the signed-out view; move what has to move.
    `,
    starter: code`
      import { useEffect, useState } from 'react';

      export function Profile({ user }) {
        if (!user) return <p>Sign in to see your profile</p>;
        const [editing, setEditing] = useState(false);
        if (user) {
          useEffect(() => {
            document.title = 'Profile: ' + user.name;
          }, [user]);
        }
        return (
          <section>
            <h2>{user.name}</h2>
            {editing ? <p>Editing {user.name}</p> : null}
            <button onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>
          </section>
        );
      }
    `,
    solution: PROFILE,
    tests: [
      {
        name: 'a signed-in profile toggles editing',
        code: need('Profile') + code`
          rtl.render(h(mod.Profile, { user: { name: 'Ada' } }));
          assert.ok(rtl.screen.getByRole('heading', { hidden: true, name: 'Ada' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Edit' }));
          assert.ok(rtl.screen.getByText('Editing Ada'));
          assert.ok(rtl.screen.getByRole('button', { hidden: true, name: 'Done' }));
        `,
      },
      {
        name: 'signing in after mount works and sets the title',
        code: need('Profile') + code`
          const view = rtl.render(h(mod.Profile, { user: null }));
          assert.ok(rtl.screen.getByText('Sign in to see your profile'));
          assert.equal(document.title, 'Sign in');
          view.rerender(h(mod.Profile, { user: { name: 'Ada' } }));
          assert.ok(rtl.screen.getByRole('heading', { hidden: true, name: 'Ada' }));
          assert.equal(document.title, 'Profile: Ada');
        `,
      },
      {
        name: 'signing out after mount works and resets the title',
        code: need('Profile') + code`
          const view = rtl.render(h(mod.Profile, { user: { name: 'Ada' } }));
          view.rerender(h(mod.Profile, { user: null }));
          assert.ok(rtl.screen.getByText('Sign in to see your profile'));
          assert.equal(document.title, 'Sign in');
        `,
      },
      {
        name: 'editing state survives a change of user details',
        code: need('Profile') + code`
          const view = rtl.render(h(mod.Profile, { user: { name: 'Ada' } }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Edit' }));
          view.rerender(h(mod.Profile, { user: { name: 'Ada Lovelace' } }));
          assert.ok(rtl.screen.getByText('Editing Ada Lovelace'));
          assert.equal(document.title, 'Profile: Ada Lovelace');
        `,
      },
    ],
    previewEntry: `<mod.Profile user={{ name: 'Ada' }} />`,
    hints: [
      'React matches each hook call to its stored state by call order. Count the hook calls when `user` is null and when it is not.',
      'Every hook must run on every render: put `useState` and `useEffect` above the early return.',
      'A condition that used to wrap a hook moves inside it: the effect body decides which title to set.',
    ],
    explanation: code`
      React stores hook state in a list per component and matches calls to entries by position, exactly like the
      slot runtime in this lesson. The starter calls no hooks while signed out and two hooks while signed in, so
      the first signed-in render asks for slots that do not exist and React throws. Calling both hooks first,
      on every render, keeps the order fixed; the early return comes after them, and the condition moves inside
      the effect. The most common wrong fix is wrapping the hook in \`user && useEffect(...)\`, which is the
      same conditional call in a shorter form.
    `,
  }),
  explain({
    slug: 'explain-hook-order',
    title: 'Explain it back: why hook order is fixed',
    skills: ['react-hooks'],
    prompt: 'A teammate asks why React forbids `if (user) { useEffect(...) }` when the code "obviously" works on the first render. Explain how React finds a hook\'s stored state, and what goes wrong when the number of hook calls changes between renders.',
    model: 'React keeps each component\'s hook state in an ordered list and matches every hook call to an entry by its position, not by name. If a call is skipped on one render, every later hook reads the wrong entry, and React throws when the count changes. So hooks run unconditionally at the top level and the condition goes inside the hook.',
    rubric: [
      ['position-not-name', 'Says hook state is found by call position (order), not by variable or hook name.'],
      ['skip-shifts', 'Says a skipped or extra call shifts later hooks onto the wrong state, or makes React throw.'],
      ['fix', 'Gives the fix: call hooks unconditionally at the top level and put the condition inside the hook.'],
    ],
    explanation: 'This is the whole reason for the rules of hooks and for the `use` naming convention: lint rules can find hook calls by name and check that they are never inside conditions, loops or after early returns.',
  }),
];

// ---------------------------------------------------------------- hook-runtime / custom-hooks

const FAKE_TIMEOUTS = code`
  function fakeTimer() {
    let now = 0;
    let seq = 0;
    const timers = new Map();
    return {
      setTimeout(fn, ms) { const id = ++seq; timers.set(id, { fn, at: now + ms }); return id; },
      clearTimeout(id) { timers.delete(id); },
      advance(ms) {
        now += ms;
        for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.fn(); }
      },
      pending: () => timers.size,
    };
  }
  const timer = fakeTimer();
  const advance = (ms) => rtl.act(() => timer.advance(ms));
` + '\n';

const DEBOUNCED = code`
  import { useEffect, useState } from 'react';

  export function useDebouncedValue(value, delay, timer) {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
      const id = timer.setTimeout(() => setDebounced(value), delay);
      return () => timer.clearTimeout(id);
    }, [value, delay, timer]);
    return debounced;
  }

  export function SearchBox({ timer, onSearch }) {
    const [text, setText] = useState('');
    const query = useDebouncedValue(text, 300, timer);
    useEffect(() => {
      if (query) onSearch(query);
    }, [query, onSearch]);
    return (
      <div>
        <label>
          Search <input value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <p>Searching for: {query}</p>
      </div>
    );
  }
`;

const customHooks = [
  core({
    slug: 'debounced-search-hook',
    title: 'A real useDebouncedValue hook',
    skills: ['react-hooks', 'closures'],
    prompt: code`
      Real React 18. Write a custom hook and use it:

      1. \`useDebouncedValue(value, delay, timer)\` returns \`value\` only after it has stayed the same for
         \`delay\` ms. Each new value cancels the pending timeout and starts a new one; unmounting cancels it
         too. \`timer\` has the browser's shape (\`timer.setTimeout(fn, ms)\` returns an id,
         \`timer.clearTimeout(id)\`); it is injected so the tests can move time by hand.
      2. \`SearchBox({ timer, onSearch })\` renders an input labelled **Search** and
         \`<p>Searching for: {query}</p>\`, where \`query\` is the text debounced by 300 ms. It calls
         \`onSearch(query)\` once each time the debounced query changes to a non-empty string.

      The starter calls \`onSearch\` on every keystroke. The tests type with \`userEvent\` and advance the fake
      timer inside \`act\`.
    `,
    starter: code`
      import { useEffect, useState } from 'react';

      export function useDebouncedValue(value, delay, timer) {
        // your code here
        return value;
      }

      export function SearchBox({ timer, onSearch }) {
        const [text, setText] = useState('');
        const query = useDebouncedValue(text, 300, timer);
        useEffect(() => {
          if (query) onSearch(query);
        }, [query, onSearch]);
        return (
          <div>
            <label>
              Search <input value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <p>Searching for: {query}</p>
          </div>
        );
      }
    `,
    solution: DEBOUNCED,
    tests: [
      {
        name: 'fast typing searches once, after 300 ms of quiet',
        code: need('SearchBox') + FAKE_TIMEOUTS + code`
          const calls = [];
          const onSearch = (q) => calls.push(q);
          rtl.render(h(mod.SearchBox, { timer, onSearch }));
          await user.type(rtl.screen.getByLabelText('Search'), 'cat');
          assert.deepStrictEqual(calls, [], 'no search while typing');
          advance(299);
          assert.deepStrictEqual(calls, []);
          advance(1);
          assert.deepStrictEqual(calls, ['cat']);
          assert.ok(rtl.screen.getByText('Searching for: cat'));
        `,
      },
      {
        name: 'a pause between words searches twice',
        code: need('SearchBox') + FAKE_TIMEOUTS + code`
          const calls = [];
          const onSearch = (q) => calls.push(q);
          rtl.render(h(mod.SearchBox, { timer, onSearch }));
          const box = rtl.screen.getByLabelText('Search');
          await user.type(box, 'ca');
          advance(300);
          await user.type(box, 't');
          advance(300);
          assert.deepStrictEqual(calls, ['ca', 'cat']);
        `,
      },
      {
        name: 'each keystroke cancels the previous timeout',
        code: need('SearchBox') + FAKE_TIMEOUTS + code`
          rtl.render(h(mod.SearchBox, { timer, onSearch: () => {} }));
          await user.type(rtl.screen.getByLabelText('Search'), 'dogs');
          assert.equal(timer.pending(), 1, 'only the latest timeout should still be waiting');
        `,
      },
      {
        name: 'unmounting cancels the pending timeout',
        code: need('SearchBox') + FAKE_TIMEOUTS + code`
          const view = rtl.render(h(mod.SearchBox, { timer, onSearch: () => {} }));
          await user.type(rtl.screen.getByLabelText('Search'), 'x');
          view.unmount();
          assert.equal(timer.pending(), 0);
        `,
      },
      {
        name: 'the hook works on its own in two components',
        code: need('useDebouncedValue') + FAKE_TIMEOUTS + code`
          function Probe({ label, value }) {
            return h('p', null, label + ': ' + mod.useDebouncedValue(value, 100, timer));
          }
          const view = rtl.render(h('div', null, h(Probe, { label: 'A', value: 1 }), h(Probe, { label: 'B', value: 'x' })));
          view.rerender(h('div', null, h(Probe, { label: 'A', value: 2 }), h(Probe, { label: 'B', value: 'x' })));
          assert.ok(rtl.screen.getByText('A: 1'), 'the old value is kept until the delay passes');
          advance(100);
          assert.ok(rtl.screen.getByText('A: 2'));
          assert.ok(rtl.screen.getByText('B: x'));
        `,
      },
    ],
    hints: [
      'The hook keeps the debounced value in its own `useState`, starting at `value`.',
      'An effect that depends on `[value, delay, timer]` schedules `setDebounced(value)`; its cleanup clears that timeout.',
      'The cleanup runs before the next effect and on unmount, which is exactly "cancel the pending timeout".',
    ],
    explanation: code`
      A custom hook is a function that calls hooks, so each component that uses it gets its own state and its own
      timeout, as the two-probe test shows. The effect schedules the update and returns a cleanup; React runs
      that cleanup before re-running the effect for a new value and when the component unmounts, which is
      what makes typing "cat" fire one search instead of three. The most common wrong approach is keeping the
      timeout id in a module-level variable: every component using the hook then shares (and cancels) one
      timer.
    `,
  }),
  explain({
    slug: 'explain-custom-hook-state',
    title: 'Explain it back: what a custom hook shares',
    skills: ['react-hooks'],
    prompt: 'Two components on the same page both call your `useDebouncedValue` hook. A reviewer worries that typing in one will reset the other\'s timer. Explain what a custom hook shares between callers and what it does not, and why.',
    model: 'A custom hook shares code, not state. Each component that calls it runs the hook\'s useState and useEffect as its own hook calls, so every caller gets separate state and its own timeout and cleanup. Only something stored outside React, like a module-level variable, would be shared.',
    rubric: [
      ['code-not-state', 'Says a custom hook shares logic (code), not state.'],
      ['per-caller', 'Says each calling component gets its own state, effects and cleanups from the hook\'s inner hook calls.'],
      ['module-trap', 'Names what would actually be shared, such as a module-level variable or an external store.'],
    ],
    explanation: 'To share state between components you lift it up, put it in context, or keep it in an external store; extracting a hook does none of those.',
  }),
];

// ---------------------------------------------------------------- context-providers / context-lookup

const THEME = code`
  import { createContext, useContext } from 'react';

  const ThemeContext = createContext('light');
  const UserContext = createContext(null);

  export function ThemeProvider({ theme, children }) {
    return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
  }

  export function useTheme() {
    return useContext(ThemeContext);
  }

  export function ThemedButton({ children }) {
    const theme = useTheme();
    return <button data-theme={theme}>{children} ({theme})</button>;
  }

  export function UserProvider({ user, children }) {
    return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
  }

  export function useUser() {
    const user = useContext(UserContext);
    if (user === null) throw new Error('useUser must be used inside <UserProvider>');
    return user;
  }

  export function Greeting() {
    const user = useUser();
    return <p>Hello, {user.name}</p>;
  }
`;

const contextLookup = [
  core({
    slug: 'theme-and-user-context',
    title: 'Nearest provider, default value and a required context',
    skills: ['react-rendering', 'state-management'],
    prompt: code`
      Real React 18. Export two contexts' worth of parts:

      - **Theme** (optional, default \`'light'\`): \`ThemeProvider({ theme, children })\`, \`useTheme()\` and
        \`ThemedButton({ children })\`, which renders \`<button>{children} ({theme})</button>\`, for example
        **Save (dark)**. The nearest \`ThemeProvider\` above a button wins; with none, the button says
        **(light)**.
      - **User** (required, no meaningful default): \`UserProvider({ user, children })\`, \`useUser()\` and
        \`Greeting()\`, which renders \`<p>Hello, {name}</p>\`. \`useUser()\` outside a provider throws an
        \`Error\` whose message is exactly \`useUser must be used inside <UserProvider>\`.

      The starter's providers never provide anything.
    `,
    starter: code`
      import { createContext, useContext } from 'react';

      const ThemeContext = createContext('light');
      const UserContext = createContext({ name: 'Guest' });

      export function ThemeProvider({ theme, children }) {
        return children;
      }

      export function useTheme() {
        return useContext(ThemeContext);
      }

      export function ThemedButton({ children }) {
        const theme = useTheme();
        return <button>{children} ({theme})</button>;
      }

      export function UserProvider({ user, children }) {
        return children;
      }

      export function useUser() {
        return useContext(UserContext);
      }

      export function Greeting() {
        const user = useUser();
        return <p>Hello, {user.name}</p>;
      }
    `,
    solution: THEME,
    tests: [
      {
        name: 'without a provider the default theme is used',
        code: need('ThemedButton') + code`
          rtl.render(h(mod.ThemedButton, null, 'Save'));
          assert.ok(rtl.screen.getByRole('button', { hidden: true, name: 'Save (light)' }));
        `,
      },
      {
        name: 'the nearest provider wins',
        code: need('ThemeProvider') + code`
          rtl.render(h(mod.ThemeProvider, { theme: 'dark' },
            h(mod.ThemedButton, null, 'Outer'),
            h('div', null, h(mod.ThemeProvider, { theme: 'high-contrast' }, h(mod.ThemedButton, null, 'Inner')))));
          assert.ok(rtl.screen.getByRole('button', { hidden: true, name: 'Outer (dark)' }));
          assert.ok(rtl.screen.getByRole('button', { hidden: true, name: 'Inner (high-contrast)' }));
        `,
      },
      {
        name: 'consumers re-render when the provided value changes',
        code: need('ThemeProvider') + code`
          const view = rtl.render(h(mod.ThemeProvider, { theme: 'dark' }, h('section', null, h(mod.ThemedButton, null, 'Save'))));
          view.rerender(h(mod.ThemeProvider, { theme: 'light' }, h('section', null, h(mod.ThemedButton, null, 'Save'))));
          assert.ok(rtl.screen.getByRole('button', { hidden: true, name: 'Save (light)' }));
        `,
      },
      {
        name: 'Greeting reads the user from its provider',
        code: need('UserProvider') + code`
          rtl.render(h(mod.UserProvider, { user: { name: 'Ada' } }, h('main', null, h(mod.Greeting))));
          assert.ok(rtl.screen.getByText('Hello, Ada'));
        `,
      },
      {
        name: 'useUser outside a provider throws a helpful error',
        code: need('Greeting') + QUIET + code`
          await quiet(() => {
            assert.throws(() => rtl.render(h(mod.Greeting)), (err) => err.message === 'useUser must be used inside <UserProvider>');
          });
        `,
      },
    ],
    previewEntry: `<mod.ThemeProvider theme="dark"><mod.ThemedButton>Save</mod.ThemedButton></mod.ThemeProvider>`,
    hints: [
      'A provider is `<SomeContext.Provider value={...}>{children}</SomeContext.Provider>`; without it, `useContext` returns the default from `createContext`.',
      'For a required context, make the default a value no real provider would pass (`null`) and check for it in the hook.',
      '`if (user === null) throw new Error(\'useUser must be used inside <UserProvider>\');`',
    ],
    explanation: code`
      \`useContext\` walks up from the component to the **nearest** matching provider, which is the stack lookup
      you modelled in this lesson; with no provider it returns the default passed to \`createContext\`. That
      default suits optional values like a theme. For data with no sensible default, such as the signed-in
      user, a default like \`{ name: 'Guest' }\` hides a missing provider; a \`null\` default plus a throwing
      hook turns the mistake into an error that names the fix. Consumers re-render whenever the provider's
      \`value\` changes, even through components that did not.
    `,
  }),
  explain({
    slug: 'explain-context-default',
    title: 'Explain it back: default value or throw?',
    skills: ['react-rendering'],
    prompt: 'Your team has two contexts: `ThemeContext` with the default `\'light\'`, and `UserContext`, whose hook throws when no provider is found. Explain how `useContext` finds its value and why the two contexts handle a missing provider differently.',
    model: 'useContext returns the value of the nearest matching provider above the component, or the createContext default when there is none. A theme has a sensible default, so a missing provider is fine. A signed-in user has no safe default, so the hook throws to make a forgotten provider fail loudly instead of rendering a fake user.',
    rubric: [
      ['nearest-provider', 'Says the value comes from the nearest provider above the component.'],
      ['default-fallback', 'Says the createContext default is used only when no provider is found.'],
      ['why-throw', 'Explains that throwing turns a forgotten provider into a clear error where no safe default exists.'],
    ],
    explanation: 'Silent defaults are a common source of "works in the story, broken in the app" bugs. A required-context hook is a one-line guard that tells the next developer exactly which provider is missing.',
  }),
];

// ---------------------------------------------------------------- context-providers / provider-design

const CART_CONTEXT = code`
  import { createContext, useContext, useMemo, useState } from 'react';

  const CountContext = createContext(0);
  const ActionsContext = createContext(null);

  export function CartProvider({ children }) {
    const [count, setCount] = useState(0);
    const actions = useMemo(() => ({
      add: () => setCount((c) => c + 1),
      clear: () => setCount(0),
    }), []);
    return (
      <ActionsContext.Provider value={actions}>
        <CountContext.Provider value={count}>{children}</CountContext.Provider>
      </ActionsContext.Provider>
    );
  }

  export function useCartCount() {
    return useContext(CountContext);
  }

  export function useCartActions() {
    return useContext(ActionsContext);
  }

  export function CartBadge() {
    const count = useCartCount();
    const { clear } = useCartActions();
    return (
      <div>
        <p>Cart: {count}</p>
        <button onClick={clear}>Clear cart</button>
      </div>
    );
  }

  export function AddButton() {
    const { add } = useCartActions();
    return <button onClick={add}>Add to cart</button>;
  }
`;

const providerDesign = [
  core({
    slug: 'cart-split-context',
    title: 'Split state and actions so buttons stay still',
    skills: ['state-management', 'memoization'],
    prompt: code`
      Real React 18. Export \`CartProvider({ children })\`, two hooks and two consumers:

      - \`useCartCount()\` returns the item count; \`useCartActions()\` returns \`{ add, clear }\`.
      - \`CartBadge()\` renders \`<p>Cart: N</p>\` and a **Clear cart** button.
      - \`AddButton()\` renders an **Add to cart** button and reads **only** the actions.

      The requirement the starter misses: when the count changes, \`AddButton\` must **not** re-render, and
      \`useCartActions()\` must return the **same object** on every render. The tests wrap \`AddButton\` in a
      \`React.Profiler\` and count its commits, and keep every actions object a consumer sees.
    `,
    starter: code`
      import { createContext, useContext, useState } from 'react';

      const CartContext = createContext(null);

      export function CartProvider({ children }) {
        const [count, setCount] = useState(0);
        const value = { count, add: () => setCount(count + 1), clear: () => setCount(0) };
        return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
      }

      export function useCartCount() {
        return useContext(CartContext).count;
      }

      export function useCartActions() {
        const { add, clear } = useContext(CartContext);
        return { add, clear };
      }

      export function CartBadge() {
        const count = useCartCount();
        const { clear } = useCartActions();
        return (
          <div>
            <p>Cart: {count}</p>
            <button onClick={clear}>Clear cart</button>
          </div>
        );
      }

      export function AddButton() {
        const { add } = useCartActions();
        return <button onClick={add}>Add to cart</button>;
      }
    `,
    solution: CART_CONTEXT,
    tests: [
      {
        name: 'adding and clearing update the badge',
        code: need('CartProvider') + code`
          rtl.render(h(mod.CartProvider, null, h(mod.CartBadge), h(mod.AddButton)));
          const add = rtl.screen.getByRole('button', { hidden: true, name: 'Add to cart' });
          await user.click(add);
          await user.click(add);
          assert.ok(rtl.screen.getByText('Cart: 2'));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Clear cart' }));
          assert.ok(rtl.screen.getByText('Cart: 0'));
        `,
      },
      {
        name: 'AddButton does not re-render when the count changes',
        code: need('AddButton') + code`
          let commits = 0;
          rtl.render(h(mod.CartProvider, null,
            h(mod.CartBadge),
            h(React.Profiler, { id: 'add', onRender: () => { commits++; } }, h(mod.AddButton))));
          assert.equal(commits, 1, 'first render');
          const add = rtl.screen.getByRole('button', { hidden: true, name: 'Add to cart' });
          await user.click(add);
          await user.click(add);
          await user.click(add);
          assert.ok(rtl.screen.getByText('Cart: 3'));
          assert.equal(commits, 1, 'AddButton rendered again although it only uses the actions');
        `,
      },
      {
        name: 'the actions object is the same on every render',
        code: need('useCartActions') + code`
          const seen = [];
          function Probe() {
            const count = mod.useCartCount();
            seen.push(mod.useCartActions());
            return h('p', null, 'probe ' + count);
          }
          rtl.render(h(mod.CartProvider, null, h(Probe), h(mod.AddButton)));
          const add = rtl.screen.getByRole('button', { hidden: true, name: 'Add to cart' });
          await user.click(add);
          await user.click(add);
          assert.ok(rtl.screen.getByText('probe 2'));
          assert.ok(seen.length >= 3);
          assert.ok(seen.every((a) => a === seen[0]), 'useCartActions() returned a new object');
        `,
      },
      {
        name: 'quick double clicks count twice',
        code: need('CartProvider') + code`
          rtl.render(h(mod.CartProvider, null, h(mod.CartBadge), h(mod.AddButton)));
          await user.dblClick(rtl.screen.getByRole('button', { hidden: true, name: 'Add to cart' }));
          assert.ok(rtl.screen.getByText('Cart: 2'));
        `,
      },
    ],
    previewEntry: `<mod.CartProvider><mod.CartBadge /><mod.AddButton /></mod.CartProvider>`,
    hints: [
      'Every consumer of a context re-renders when its `value` changes by `Object.is`. A value that bundles the count with the functions changes on every add.',
      'Use two contexts: one for the count, one for the actions. Memoize the actions object once with `useMemo(..., [])`.',
      'Actions created once must not read `count` from their closure: use `setCount((c) => c + 1)`.',
    ],
    explanation: code`
      \`AddButton\` is passed in as \`children\`, so when the provider's state changes React reuses that element
      and only re-renders components that read a context whose value changed. Splitting the count and the
      actions into two contexts, and creating the actions once, means the actions value never changes and the
      button never re-renders. Because the actions are created once, they must use functional updates; the
      starter's \`setCount(count + 1)\` would be stuck reading 0. With the React Compiler, the \`useMemo\` is
      inserted for you, but the split is still your design decision: the compiler cannot change what a context
      value contains.
    `,
  }),
  explain({
    slug: 'explain-split-context',
    title: 'Explain it back: why split a provider',
    skills: ['state-management'],
    prompt: 'In a code review you suggest splitting `CartContext` into a count context and an actions context. Explain which components re-render when a context value changes, and why the split plus a memoized actions object stops buttons from re-rendering.',
    model: 'Every component that reads a context re-renders when that context\'s value changes by reference. A single value holding the count and the functions changes on every add, so even buttons that only call add re-render. With the actions in their own context, created once, those buttons read a value that never changes and stay still.',
    rubric: [
      ['consumers-rerender', 'Says every consumer of a context re-renders when its value changes (by reference).'],
      ['bundled-value', 'Explains that a value bundling state with functions changes on every update.'],
      ['stable-actions', 'Says a separate, memoized actions value never changes, so action-only consumers do not re-render.'],
    ],
    explanation: 'Split by how often things change: fast-changing state in one context, stable actions in another. It is also why many state libraries expose selectors instead of one big context value.',
  }),
];

// ---------------------------------------------------------------- component-apis / compound-components

const TABS = code`
  import { createContext, useContext, useState } from 'react';

  const TabsContext = createContext(null);

  function useTabs() {
    const tabs = useContext(TabsContext);
    if (!tabs) throw new Error('Tab parts must be used inside <Tabs>');
    return tabs;
  }

  export function Tabs({ defaultValue, children }) {
    const [value, setValue] = useState(defaultValue);
    return (
      <TabsContext.Provider value={{ value, setValue }}>
        <div>{children}</div>
      </TabsContext.Provider>
    );
  }

  export function TabList({ label, children }) {
    return <div role="tablist" aria-label={label}>{children}</div>;
  }

  export function Tab({ value, children }) {
    const tabs = useTabs();
    return (
      <button
        role="tab"
        id={'tab-' + value}
        aria-selected={tabs.value === value}
        aria-controls={'panel-' + value}
        onClick={() => tabs.setValue(value)}
      >
        {children}
      </button>
    );
  }

  export function TabPanel({ value, children }) {
    const tabs = useTabs();
    if (tabs.value !== value) return null;
    return <div role="tabpanel" id={'panel-' + value} aria-labelledby={'tab-' + value}>{children}</div>;
  }
`;

const TAB_TREE = `const tree = (wrap = (x) => x) => h(mod.Tabs, { defaultValue: 'details' },
  h(mod.TabList, { label: 'Product' },
    h(mod.Tab, { value: 'details' }, 'Details'),
    wrap(h(mod.Tab, { value: 'reviews' }, 'Reviews'))),
  h('section', null,
    h(mod.TabPanel, { value: 'details' }, 'Made of oak.'),
    h(mod.TabPanel, { value: 'reviews' }, '4.8 stars')));
`;

const compoundComponents = [
  core({
    slug: 'tabs-compound-context',
    title: 'Compound tabs that share state through context',
    skills: ['react-rendering', 'state-management'],
    prompt: code`
      Real React 18. Build accessible compound tabs that are used like this:

      \`\`\`jsx
      <Tabs defaultValue="details">
        <TabList label="Product">
          <Tab value="details">Details</Tab>
          <Tab value="reviews">Reviews</Tab>
        </TabList>
        <section>
          <TabPanel value="details">Made of oak.</TabPanel>
          <TabPanel value="reviews">4.8 stars</TabPanel>
        </section>
      </Tabs>
      \`\`\`

      - \`TabList\` renders \`role="tablist"\` with \`aria-label={label}\`.
      - Each \`Tab\` is a \`<button role="tab">\` with \`aria-selected\` true only for the current value, and
        \`id="tab-{value}"\`; clicking selects it.
      - Only the selected \`TabPanel\` renders: \`role="tabpanel"\`, \`id="panel-{value}"\`, labelled by its tab
        (\`aria-labelledby\`).
      - Parts work at **any depth** inside \`Tabs\`: panels in a \`<section>\`, a tab wrapped in a \`<span>\`.
      - A \`Tab\` or \`TabPanel\` outside \`Tabs\` throws \`Tab parts must be used inside <Tabs>\`.

      The starter passes props to direct children with \`cloneElement\`, which breaks as soon as a part is wrapped.
    `,
    starter: code`
      import { Children, cloneElement, useState } from 'react';

      export function Tabs({ defaultValue, children }) {
        const [value, setValue] = useState(defaultValue);
        return <div>{Children.map(children, (child) => cloneElement(child, { current: value, onSelect: setValue }))}</div>;
      }

      export function TabList({ label, children, current, onSelect }) {
        return (
          <div role="tablist" aria-label={label}>
            {Children.map(children, (child) => cloneElement(child, { current, onSelect }))}
          </div>
        );
      }

      export function Tab({ value, children, current, onSelect }) {
        return <button role="tab" aria-selected={current === value} onClick={() => onSelect(value)}>{children}</button>;
      }

      export function TabPanel({ value, children, current }) {
        if (current !== value) return null;
        return <div role="tabpanel">{children}</div>;
      }
    `,
    solution: TABS,
    tests: [
      {
        name: 'the default tab is selected and only its panel shows',
        code: need('Tabs') + TAB_TREE + code`
          rtl.render(tree());
          assert.ok(rtl.screen.getByRole('tablist', { hidden: true, name: 'Product' }));
          assert.ok(rtl.screen.getByRole('tab', { hidden: true, name: 'Details', selected: true }));
          assert.ok(rtl.screen.getByRole('tab', { hidden: true, name: 'Reviews', selected: false }));
          assert.equal(rtl.screen.getAllByRole('tabpanel', { hidden: true }).length, 1);
          assert.equal(rtl.screen.getByRole('tabpanel', { hidden: true }).textContent, 'Made of oak.');
        `,
      },
      {
        name: 'clicking a tab selects it and shows its panel',
        code: need('Tabs') + TAB_TREE + code`
          rtl.render(tree());
          await user.click(rtl.screen.getByRole('tab', { hidden: true, name: 'Reviews' }));
          assert.ok(rtl.screen.getByRole('tab', { hidden: true, name: 'Reviews', selected: true }));
          assert.ok(rtl.screen.getByRole('tab', { hidden: true, name: 'Details', selected: false }));
          assert.equal(rtl.screen.getByRole('tabpanel', { hidden: true }).textContent, '4.8 stars');
        `,
      },
      {
        name: 'each panel is labelled by its tab',
        code: need('Tabs') + TAB_TREE + code`
          rtl.render(tree());
          assert.ok(rtl.screen.getByRole('tabpanel', { hidden: true, name: 'Details' }));
          await user.click(rtl.screen.getByRole('tab', { hidden: true, name: 'Reviews' }));
          assert.ok(rtl.screen.getByRole('tabpanel', { hidden: true, name: 'Reviews' }));
        `,
      },
      {
        name: 'a wrapped tab still works',
        code: need('Tabs') + TAB_TREE + code`
          rtl.render(tree((tab) => h('span', { className: 'badge-wrap' }, tab)));
          await user.click(rtl.screen.getByRole('tab', { hidden: true, name: 'Reviews' }));
          assert.ok(rtl.screen.getByRole('tab', { hidden: true, name: 'Reviews', selected: true }));
          assert.equal(rtl.screen.getByRole('tabpanel', { hidden: true }).textContent, '4.8 stars');
        `,
      },
      {
        name: 'a part outside Tabs throws a helpful error',
        code: need('Tab') + QUIET + code`
          await quiet(() => {
            assert.throws(() => rtl.render(h(mod.Tab, { value: 'x' }, 'X')), (err) => err.message === 'Tab parts must be used inside <Tabs>');
          });
        `,
      },
    ],
    previewEntry: `<mod.Tabs defaultValue="details"><mod.TabList label="Product"><mod.Tab value="details">Details</mod.Tab><mod.Tab value="reviews">Reviews</mod.Tab></mod.TabList><mod.TabPanel value="details">Made of oak.</mod.TabPanel><mod.TabPanel value="reviews">4.8 stars</mod.TabPanel></mod.Tabs>`,
    hints: [
      '`cloneElement` only reaches direct children. Context reaches every descendant, however deep.',
      '`Tabs` owns `[value, setValue]` and provides both; `Tab` and `TabPanel` read them with a small `useTabs()` hook that throws when the context is missing.',
      'Link each tab and panel with ids: `id={\'tab-\' + value}` on the tab, `aria-labelledby={\'tab-\' + value}` on the panel.',
    ],
    explanation: code`
      A compound component is one stateful parent plus parts that read its state through context, so the
      parts can be arranged and wrapped freely by the caller. That is what the \`cloneElement\` starter cannot
      do: it injects props into direct children only, so the wrapped tab never learns which tab is current.
      The roles and \`aria-selected\` come from the WAI-ARIA tabs pattern, and Testing Library's
      \`getByRole('tab', { selected: true })\` checks them the way a screen reader reads them; the panel's
      accessible name comes from \`aria-labelledby\`. The guard in \`useTabs\` makes misuse fail with a message
      instead of a confusing \`undefined\`.
    `,
  }),
  explain({
    slug: 'explain-compound-context',
    title: 'Explain it back: context versus cloneElement',
    skills: ['react-rendering'],
    prompt: 'A library\'s `<Tabs>` breaks as soon as you wrap one `<Tab>` in a tooltip `<span>`. Explain why a `cloneElement`-based compound component breaks there, and how sharing state through context avoids it.',
    model: 'cloneElement can only add props to the parent\'s direct children, so a Tab wrapped in a span never receives the current value or the select handler. With context, Tabs provides the state once and every part reads it with useContext, at any depth, so callers can wrap and rearrange parts freely.',
    rubric: [
      ['direct-children', 'Says cloneElement (or Children.map) only reaches direct children.'],
      ['context-depth', 'Says context makes the shared state available to parts at any depth.'],
      ['caller-freedom', 'Names the benefit: callers can wrap, reorder or nest parts without breaking them.'],
    ],
    explanation: 'Context-based compound components are how most headless UI libraries (Radix, React Aria, Headless UI) let you put any markup between the parts.',
  }),
];

// ---------------------------------------------------------------- component-apis / controlled-uncontrolled

const TOGGLE = code`
  import { useState } from 'react';

  export function Toggle({ label, on, defaultOn = false, onChange }) {
    const controlled = on !== undefined;
    const [inner, setInner] = useState(defaultOn);
    const value = controlled ? on : inner;
    function flip() {
      const next = !value;
      if (!controlled) setInner(next);
      if (onChange) onChange(next);
    }
    return (
      <button role="switch" aria-checked={value} onClick={flip}>
        {label}
      </button>
    );
  }
`;

const SWITCH = `const sw = (name = 'Email alerts') => rtl.screen.getByRole('switch', { hidden: true, name });\nconst state = (name) => sw(name).getAttribute('aria-checked');\n`;

const controlledUncontrolled = [
  core({
    slug: 'toggle-controlled-or-not',
    title: 'A switch that works controlled and uncontrolled',
    skills: ['state-management', 'forms'],
    prompt: code`
      Real React 18. Export \`Toggle({ label, on, defaultOn, onChange })\`, a
      \`<button role="switch" aria-checked={...}>{label}</button>\` that supports both modes:

      - **Uncontrolled** (\`on\` is \`undefined\`): it keeps its own state, starting from \`defaultOn\`
        (default \`false\`). Later changes to \`defaultOn\` are ignored, like \`defaultValue\` on an input.
      - **Controlled** (\`on\` is a boolean): it shows \`on\` and never changes by itself; a click only calls
        \`onChange(next)\` and the parent decides.
      - In both modes a click calls \`onChange(next)\` when \`onChange\` is given.

      The starter copies the prop into state once, so a parent can never switch it off again.
    `,
    starter: code`
      import { useState } from 'react';

      export function Toggle({ label, on, defaultOn = false, onChange }) {
        const [value, setValue] = useState(on ?? defaultOn);
        function flip() {
          setValue(!value);
          if (onChange) onChange(!value);
        }
        return (
          <button role="switch" aria-checked={value} onClick={flip}>
            {label}
          </button>
        );
      }
    `,
    solution: TOGGLE,
    tests: [
      {
        name: 'uncontrolled: starts from defaultOn and flips itself',
        code: need('Toggle') + SWITCH + code`
          const calls = [];
          rtl.render(h(mod.Toggle, { label: 'Email alerts', onChange: (v) => calls.push(v) }));
          assert.equal(state(), 'false');
          await user.click(sw());
          assert.equal(state(), 'true');
          await user.click(sw());
          assert.equal(state(), 'false');
          assert.deepStrictEqual(calls, [true, false]);
        `,
      },
      {
        name: 'uncontrolled: ignores later defaultOn changes',
        code: need('Toggle') + SWITCH + code`
          const view = rtl.render(h(mod.Toggle, { label: 'Email alerts', defaultOn: true }));
          assert.equal(state(), 'true');
          view.rerender(h(mod.Toggle, { label: 'Email alerts', defaultOn: false }));
          assert.equal(state(), 'true');
        `,
      },
      {
        name: 'controlled: a click asks the parent and does not change by itself',
        code: need('Toggle') + SWITCH + code`
          const calls = [];
          rtl.render(h(mod.Toggle, { label: 'Email alerts', on: false, onChange: (v) => calls.push(v) }));
          await user.click(sw());
          assert.deepStrictEqual(calls, [true]);
          assert.equal(state(), 'false', 'the parent kept on={false}');
        `,
      },
      {
        name: 'controlled: follows the parent, including a reset from outside',
        code: need('Toggle') + SWITCH + code`
          function Settings() {
            const [on, setOn] = React.useState(false);
            return h('div', null,
              h(mod.Toggle, { label: 'Email alerts', on, onChange: setOn }),
              h('button', { onClick: () => setOn(false) }, 'Reset'));
          }
          rtl.render(h(Settings));
          await user.click(sw());
          assert.equal(state(), 'true');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Reset' }));
          assert.equal(state(), 'false');
        `,
      },
    ],
    previewEntry: `<mod.Toggle label="Email alerts" />`,
    hints: [
      'The component is controlled exactly when `on !== undefined`. Decide that on every render.',
      'Keep internal state for the uncontrolled case only; the value you show is `controlled ? on : inner`.',
      'In `flip`, compute `next = !value`, update internal state only when uncontrolled, then call `onChange(next)`.',
    ],
    explanation: code`
      A controllable component has one rule: if the parent passes the value, the parent owns it. The starter
      copies \`on\` into state with \`useState(on ?? defaultOn)\`, which reads the prop once; afterwards the
      switch ignores the parent, so a Reset button upstream can never turn it off. Reading \`on\` on every render
      and keeping internal state only as the uncontrolled fallback fixes that, and \`defaultOn\` is read once on
      purpose, like an input's \`defaultValue\`. \`role="switch"\` with \`aria-checked\` is what assistive
      technology announces as "on" or "off".
    `,
  }),
  explain({
    slug: 'explain-controlled-owner',
    title: 'Explain it back: who owns a controlled value',
    skills: ['state-management'],
    prompt: 'A bug report says: "the switch stays on after I press Reset". The switch is written as `useState(on ?? defaultOn)`. Explain what goes wrong, and the rule a component that supports both controlled and uncontrolled use must follow.',
    model: 'useState reads its argument only on the first render, so copying the on prop into state means the switch ignores every later value from the parent, including Reset. The rule: when on is passed, show on and only report changes through onChange; keep internal state only when on is undefined, starting from defaultOn.',
    rubric: [
      ['initial-only', 'Says useState uses its initial value only on the first render, so later prop changes are ignored.'],
      ['parent-owns', 'States that when the value prop is passed the parent owns it and the component only calls onChange.'],
      ['fallback-state', 'Says internal state is only the uncontrolled fallback, seeded from the default prop.'],
    ],
    explanation: 'Copying props into state is the most common source of "the UI ignores my prop" bugs. Derive from the prop when it is given; keep state only for what nobody else owns.',
  }),
];

// ---------------------------------------------------------------- render-performance / referential-equality

const TASKS = `[{ id: 't1', title: 'Write tests', done: false }, { id: 't2', title: 'Fix login', done: false }, { id: 't3', title: 'Ship', done: true }]`;
const FROZEN_TASKS = `const initial = Object.freeze(${TASKS}.map((t) => Object.freeze(t)));\n`;

const TASK_BOARD = code`
  import { memo, useCallback, useState } from 'react';

  const TaskRow = memo(function TaskRow({ task, onToggle, onRowRender }) {
    if (onRowRender) onRowRender(task.id);
    return (
      <li>
        <label>
          <input type="checkbox" checked={task.done} onChange={() => onToggle(task.id)} /> {task.title}
        </label>
      </li>
    );
  });

  export function TaskBoard({ initial, onRowRender }) {
    const [tasks, setTasks] = useState(initial);
    const [ticks, setTicks] = useState(0);
    const toggle = useCallback((id) => {
      setTasks((list) => list.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
    }, []);
    return (
      <div>
        <button onClick={() => setTicks((n) => n + 1)}>Refresh clock</button>
        <p>Clock: {ticks}</p>
        <ul aria-label="Tasks">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} onToggle={toggle} onRowRender={onRowRender} />
          ))}
        </ul>
      </div>
    );
  }
`;

const referentialEquality = [
  core({
    slug: 'task-board-memo-rows',
    title: 'Rows that skip renders they do not need',
    skills: ['memoization', 'react-rendering'],
    prompt: code`
      Real React 18, **without** the React Compiler, so memoization is yours to write. \`TaskBoard({ initial,
      onRowRender })\` shows a **Refresh clock** button (it only bumps a counter shown as **Clock: N**) and a
      \`<ul aria-label="Tasks">\` of rows, each a checkbox labelled with the task title that toggles \`done\`.

      Each row calls \`onRowRender(task.id)\` while rendering: it is a probe, like React DevTools' "highlight
      updates". Make the board cheap to update:

      - clicking **Refresh clock** renders **no** row,
      - toggling one task renders **only that** row,
      - toggling still works for every task, any number of times (\`initial\` is frozen: build new objects).

      The starter renders every row on every change.
    `,
    starter: code`
      import { useState } from 'react';

      function TaskRow({ task, onToggle, onRowRender }) {
        if (onRowRender) onRowRender(task.id);
        return (
          <li>
            <label>
              <input type="checkbox" checked={task.done} onChange={() => onToggle(task.id)} /> {task.title}
            </label>
          </li>
        );
      }

      export function TaskBoard({ initial, onRowRender }) {
        const [tasks, setTasks] = useState(initial);
        const [ticks, setTicks] = useState(0);
        return (
          <div>
            <button onClick={() => setTicks(ticks + 1)}>Refresh clock</button>
            <p>Clock: {ticks}</p>
            <ul aria-label="Tasks">
              {tasks.map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  onToggle={(id) => setTasks(tasks.map((x) => (x.id === id ? { ...x, done: !x.done } : x)))}
                  onRowRender={onRowRender}
                />
              ))}
            </ul>
          </div>
        );
      }
    `,
    solution: TASK_BOARD,
    tests: [
      {
        name: 'renders every row once on mount',
        code: need('TaskBoard') + FROZEN_TASKS + code`
          const log = [];
          const onRowRender = (id) => log.push(id);
          rtl.render(h(mod.TaskBoard, { initial, onRowRender }));
          assert.deepStrictEqual(log, ['t1', 't2', 't3']);
          assert.equal(rtl.screen.getByLabelText('Ship').checked, true);
        `,
      },
      {
        name: 'Refresh clock renders no row',
        code: need('TaskBoard') + FROZEN_TASKS + code`
          const log = [];
          const onRowRender = (id) => log.push(id);
          rtl.render(h(mod.TaskBoard, { initial, onRowRender }));
          log.length = 0;
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Refresh clock' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Refresh clock' }));
          assert.ok(rtl.screen.getByText('Clock: 2'));
          assert.deepStrictEqual(log, [], 'rows rendered although none of their props changed');
        `,
      },
      {
        name: 'toggling one task renders only that row',
        code: need('TaskBoard') + FROZEN_TASKS + code`
          const log = [];
          const onRowRender = (id) => log.push(id);
          rtl.render(h(mod.TaskBoard, { initial, onRowRender }));
          log.length = 0;
          await user.click(rtl.screen.getByLabelText('Fix login'));
          assert.equal(rtl.screen.getByLabelText('Fix login').checked, true);
          assert.deepStrictEqual(log, ['t2']);
        `,
      },
      {
        name: 'toggles accumulate across rows and repeat clicks',
        code: need('TaskBoard') + FROZEN_TASKS + code`
          rtl.render(h(mod.TaskBoard, { initial }));
          await user.click(rtl.screen.getByLabelText('Write tests'));
          await user.click(rtl.screen.getByLabelText('Fix login'));
          await user.click(rtl.screen.getByLabelText('Ship'));
          assert.equal(rtl.screen.getByLabelText('Write tests').checked, true, 'the first toggle was lost');
          assert.equal(rtl.screen.getByLabelText('Fix login').checked, true);
          assert.equal(rtl.screen.getByLabelText('Ship').checked, false);
          await user.click(rtl.screen.getByLabelText('Write tests'));
          assert.equal(rtl.screen.getByLabelText('Write tests').checked, false);
        `,
      },
    ],
    previewEntry: `<mod.TaskBoard initial={${TASKS}} />`,
    hints: [
      '`memo(TaskRow)` skips a row whose props are all `Object.is`-equal to last time. Which prop is new on every render?',
      'The inline `onToggle` arrow is a new function each render. `useCallback` keeps one function across renders.',
      'A callback created once must not read `tasks` from its closure: `setTasks((list) => list.map(...))`.',
    ],
    explanation: code`
      \`memo\` compares a row's props with \`Object.is\`; the \`task\` objects you did not touch keep their
      identity, so only the inline callback was making every row look new. \`useCallback(fn, [])\` keeps one
      function for the life of the board, and the functional update keeps it correct without listing
      \`tasks\` as a dependency (otherwise the function would change on every toggle, or go stale and lose
      earlier toggles). This is exactly what the **React Compiler** does for you at build time: it memoizes
      the callback and the row elements automatically. Learning it by hand is how you understand what the
      compiler does and when it cannot do it.
    `,
  }),
  explain({
    slug: 'explain-memo-identity',
    title: 'Explain it back: why memo did nothing',
    skills: ['memoization'],
    prompt: 'A teammate wrapped `TaskRow` in `memo`, but every row still re-renders when the clock ticks. The parent passes `onToggle={(id) => ...}`. Explain why `memo` did not help, and what fixes it, with and without the React Compiler.',
    model: 'memo skips a render only when every prop is Object.is-equal to last time, and the inline arrow is a new function on every parent render, so each row sees a changed prop. Wrapping the handler in useCallback with a functional state update keeps one function; the React Compiler inserts that memoization automatically.',
    rubric: [
      ['shallow-compare', 'Says memo compares props by reference (Object.is), one prop at a time.'],
      ['new-function', 'Says the inline arrow is a new function each render, so the row\'s props always look changed.'],
      ['fix-and-compiler', 'Gives the fix (useCallback, functional update) and says the compiler can memoize it automatically.'],
    ],
    explanation: 'Referential equality is the whole game in React performance: memo, effect dependencies and context values all compare by reference.',
  }),
];

// ---------------------------------------------------------------- render-performance / memo-rules

const ITEMS = `[{ id: 'n1', title: 'Milk' }, { id: 'n2', title: 'Bread' }, { id: 'n3', title: 'Eggs' }]`;

const NOTE_LIST = code`
  import { useState } from 'react';

  function NoteRow({ item, onTop, onRemove }) {
    const [draft, setDraft] = useState('');
    return (
      <li>
        <label>
          {item.title} note <input value={draft} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <button onClick={() => onTop(item.id)}>Move {item.title} to top</button>
        <button onClick={() => onRemove(item.id)}>Remove {item.title}</button>
      </li>
    );
  }

  export function NoteList({ items }) {
    const [list, setList] = useState(items);
    const toTop = (id) => setList((l) => [l.find((x) => x.id === id), ...l.filter((x) => x.id !== id)]);
    const remove = (id) => setList((l) => l.filter((x) => x.id !== id));
    return (
      <ul aria-label="Notes">
        {list.map((item) => (
          <NoteRow key={item.id} item={item} onTop={toTop} onRemove={remove} />
        ))}
      </ul>
    );
  }
`;

const memoRules = [
  core({
    slug: 'note-list-keys-keep-state',
    title: 'Keys decide whose state a row keeps',
    skills: ['react-rendering'],
    prompt: code`
      Real React 18. \`NoteList({ items })\` renders one row per item. Each row keeps a **draft** in its own
      state: an input labelled **{title} note** (for example **Bread note**), plus two buttons, **Move {title} to
      top** and **Remove {title}**.

      The bug report: "I typed a note for Bread, moved Bread to the top, and my note jumped to Milk." Fix
      \`NoteList\` so that each draft stays with its item when items move or are removed.
    `,
    starter: code`
      import { useState } from 'react';

      function NoteRow({ item, onTop, onRemove }) {
        const [draft, setDraft] = useState('');
        return (
          <li>
            <label>
              {item.title} note <input value={draft} onChange={(e) => setDraft(e.target.value)} />
            </label>
            <button onClick={() => onTop(item.id)}>Move {item.title} to top</button>
            <button onClick={() => onRemove(item.id)}>Remove {item.title}</button>
          </li>
        );
      }

      export function NoteList({ items }) {
        const [list, setList] = useState(items);
        const toTop = (id) => setList((l) => [l.find((x) => x.id === id), ...l.filter((x) => x.id !== id)]);
        const remove = (id) => setList((l) => l.filter((x) => x.id !== id));
        return (
          <ul aria-label="Notes">
            {list.map((item, index) => (
              <NoteRow key={index} item={item} onTop={toTop} onRemove={remove} />
            ))}
          </ul>
        );
      }
    `,
    solution: NOTE_LIST,
    tests: [
      {
        name: 'moving an item to the top keeps its draft',
        code: need('NoteList') + code`
          rtl.render(h(mod.NoteList, { items: ${ITEMS} }));
          await user.type(rtl.screen.getByLabelText('Bread note'), 'rye');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Move Bread to top' }));
          assert.equal(rtl.screen.getByLabelText('Bread note').value, 'rye');
          assert.equal(rtl.screen.getByLabelText('Milk note').value, '');
        `,
      },
      {
        name: 'the order changes as asked',
        code: need('NoteList') + code`
          rtl.render(h(mod.NoteList, { items: ${ITEMS} }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Move Eggs to top' }));
          const labels = rtl.screen.getAllByRole('textbox', { hidden: true }).map((box) => box.parentElement.textContent.trim());
          assert.deepStrictEqual(labels, ['Eggs note', 'Milk note', 'Bread note']);
        `,
      },
      {
        name: 'removing an earlier item keeps later drafts',
        code: need('NoteList') + code`
          rtl.render(h(mod.NoteList, { items: ${ITEMS} }));
          await user.type(rtl.screen.getByLabelText('Eggs note'), 'a dozen');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Remove Milk' }));
          assert.equal(rtl.screen.getByLabelText('Eggs note').value, 'a dozen');
          assert.equal(rtl.screen.getByLabelText('Bread note').value, '');
          absent(rtl.screen.queryByLabelText('Milk note'));
        `,
      },
    ],
    previewEntry: `<mod.NoteList items={${ITEMS}} />`,
    hints: [
      'React keeps a child\'s state by its key among its siblings. What key does Bread\'s row have before and after the move?',
      'An index key describes a position, so the state stays at the position while the items move past it.',
      'Use the item\'s stable id: `key={item.id}`.',
    ],
    explanation: code`
      React matches children between renders by key. With \`key={index}\`, "the row at position 0" keeps its
      state, so after the move Bread's title is rendered into the row that still holds Milk's empty draft, and
      Bread's "rye" ends up in Milk's old row further down. A stable id key makes state follow the item, so
      moves and removals carry each draft along. Index keys are fine only for lists that never reorder, insert
      or remove and whose rows hold no state. The React Compiler does not change any of this: keys are about
      identity, not memoization.
    `,
  }),
  explain({
    slug: 'explain-compiler-bailout',
    title: 'Explain it back: what the compiler can and cannot do',
    skills: ['memoization'],
    prompt: 'Your app turns on the React Compiler. A teammate asks whether that means nobody needs to think about re-renders any more. Explain what the compiler memoizes, and name one kind of code it skips (bails out on) and why.',
    model: 'The compiler memoizes values, callbacks and JSX inside components and hooks at build time, so unchanged props no longer cause wasted renders. It skips code that breaks the Rules of React, such as mutating props or state during render or reading a ref while rendering, because memoizing it could change behaviour. Keys and context design stay our job.',
    rubric: [
      ['what-memoized', 'Says the compiler automatically memoizes values, callbacks and JSX inside components and hooks.'],
      ['bailout-example', 'Names a bail-out cause: mutating during render, reading refs in render, or other Rules of React violations.'],
      ['why-bailout', 'Explains that memoizing rule-breaking code could change behaviour, so the compiler leaves it as is.'],
    ],
    explanation: 'The compiler removes most manual `useMemo`/`useCallback`/`memo`, but it relies on components being pure. Code that mutates during render is skipped (the ESLint plugin reports it), and design choices such as keys and context shape are unchanged.',
  }),
];

// ---------------------------------------------------------------- boundaries-suspense / error-boundaries

const BOUNDARY = code`
  import { Component } from 'react';

  const sameKeys = (a = [], b = []) => a.length === b.length && a.every((k, i) => Object.is(k, b[i]));

  export class ErrorBoundary extends Component {
    constructor(props) {
      super(props);
      this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
      return { error };
    }

    componentDidCatch(error) {
      if (this.props.onError) this.props.onError(error);
    }

    componentDidUpdate(prevProps) {
      if (this.state.error && !sameKeys(prevProps.resetKeys, this.props.resetKeys)) this.setState({ error: null });
    }

    render() {
      if (this.state.error) {
        return (
          <div role="alert">
            <p>Something went wrong: {this.state.error.message}</p>
            <button onClick={() => this.setState({ error: null })}>Try again</button>
          </div>
        );
      }
      return this.props.children;
    }
  }
`;

const BOMB = `let failing = true;\nfunction Chart() { if (failing) throw new Error('chart data missing'); return h('p', null, 'Chart ready'); }\n`;

const errorBoundaries = [
  core({
    slug: 'error-boundary-reset',
    title: 'An error boundary that reports and resets',
    skills: ['error-handling', 'react-rendering'],
    prompt: code`
      Real React 18. Error boundaries are still class components (there is no hook for catching render errors).
      Export \`class ErrorBoundary\` with props \`children\`, \`onError\` and \`resetKeys\`:

      - while its children render fine, it renders them;
      - when a child throws **during render**, it renders \`<div role="alert">\` containing
        \`<p>Something went wrong: {message}</p>\` and a **Try again** button, and calls \`onError(error)\` once;
      - **Try again** clears the error and renders the children again;
      - when any value in \`resetKeys\` changes (say, the route or the selected id), the error clears too;
      - anything outside the boundary keeps rendering.

      The starter wraps \`children\` in \`try/catch\`, which never catches a child's error.
    `,
    starter: code`
      import { Component } from 'react';

      export class ErrorBoundary extends Component {
        render() {
          try {
            return this.props.children;
          } catch (error) {
            return (
              <div role="alert">
                <p>Something went wrong: {error.message}</p>
              </div>
            );
          }
        }
      }
    `,
    solution: BOUNDARY,
    tests: [
      {
        name: 'renders its children when nothing throws',
        code: need('ErrorBoundary') + code`
          rtl.render(h(mod.ErrorBoundary, null, h('p', null, 'All good')));
          assert.ok(rtl.screen.getByText('All good'));
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
        `,
      },
      {
        name: 'catches a render error, reports it, and keeps the rest of the page',
        code: need('ErrorBoundary') + QUIET + BOMB + code`
          const reported = [];
          await quiet(() => {
            rtl.render(h('main', null, h('h1', null, 'Dashboard'), h(mod.ErrorBoundary, { onError: (e) => reported.push(e.message) }, h(Chart))));
          });
          assert.ok(rtl.screen.getByRole('heading', { hidden: true, name: 'Dashboard' }));
          assert.ok(rtl.screen.getByRole('alert', { hidden: true }).textContent.includes('Something went wrong: chart data missing'));
          assert.deepStrictEqual(reported, ['chart data missing']);
        `,
      },
      {
        name: 'Try again renders the children again',
        code: need('ErrorBoundary') + QUIET + BOMB + code`
          await quiet(() => { rtl.render(h(mod.ErrorBoundary, null, h(Chart))); });
          failing = false;
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Try again' }));
          assert.ok(rtl.screen.getByText('Chart ready'));
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
        `,
      },
      {
        name: 'a change in resetKeys clears the error',
        code: need('ErrorBoundary') + QUIET + BOMB + code`
          let view;
          await quiet(() => { view = rtl.render(h(mod.ErrorBoundary, { resetKeys: ['/reports/1'] }, h(Chart))); });
          failing = false;
          view.rerender(h(mod.ErrorBoundary, { resetKeys: ['/reports/1'] }, h(Chart)));
          assert.ok(rtl.screen.getByRole('alert', { hidden: true }), 'same keys: still showing the error');
          view.rerender(h(mod.ErrorBoundary, { resetKeys: ['/reports/2'] }, h(Chart)));
          assert.ok(rtl.screen.getByText('Chart ready'));
        `,
      },
    ],
    previewEntry: `<mod.ErrorBoundary><p>All good</p></mod.ErrorBoundary>`,
    hints: [
      'A child renders after your `render` method has returned, so a `try/catch` around `this.props.children` never sees its error.',
      'React calls `static getDerivedStateFromError(error)` to get the boundary\'s next state, and `componentDidCatch(error, info)` afterwards for reporting.',
      'Reset with `this.setState({ error: null })`; for `resetKeys`, compare the arrays in `componentDidUpdate`.',
    ],
    explanation: code`
      Returning \`this.props.children\` only hands React a description; the child functions run later, so the
      error happens outside your \`try\`. React instead walks up to the nearest class component with
      \`getDerivedStateFromError\`, renders it with the error in state, then calls \`componentDidCatch\` where
      you report it. Because the boundary owns the error state, it can clear it on a retry or when
      \`resetKeys\` change, which is how a route change recovers a broken panel. Boundaries do **not** catch
      errors in event handlers, timeouts or promises: those need a \`try/catch\` and state of their own.
    `,
  }),
  explain({
    slug: 'explain-boundary-scope',
    title: 'Explain it back: what a boundary catches',
    skills: ['error-handling'],
    prompt: 'A "Save" button\'s `onClick` handler throws when the API returns 500, and the page\'s error boundary never shows its fallback. Explain which errors an error boundary catches, why this one is missed, and how you would handle it.',
    model: 'An error boundary catches errors thrown while React renders its children, in lifecycle methods and in effects below it. An error in an onClick handler or an awaited promise is thrown outside rendering, so the boundary never sees it. The handler needs its own try/catch that sets error state, which then renders a message.',
    rubric: [
      ['render-errors', 'Says boundaries catch errors during rendering (and lifecycles/effects) of their children.'],
      ['handler-missed', 'Says event handler and async errors happen outside rendering, so the boundary misses them.'],
      ['handler-fix', 'Gives the fix: try/catch in the handler and set error state that renders a message.'],
    ],
    explanation: 'A common pattern is to catch in the handler and re-throw during the next render (for example by storing the error in state and throwing it), which routes async failures to the nearest boundary on purpose.',
  }),
];

// ---------------------------------------------------------------- boundaries-suspense / suspense-loading

const REPORTS = code`
  import { Suspense, lazy, useState } from 'react';

  export function ReportsPage({ loadChart, loadTable }) {
    const [Chart] = useState(() => lazy(loadChart));
    const [Table] = useState(() => lazy(loadTable));
    return (
      <main>
        <h1>Reports</h1>
        <Suspense fallback={<p>Loading chart…</p>}>
          <Chart />
        </Suspense>
        <Suspense fallback={<p>Loading table…</p>}>
          <Table />
        </Suspense>
      </main>
    );
  }
`;

const LOADERS = DEFER + `const chart = defer();\nconst table = defer();\nlet chartLoads = 0;\nlet tableLoads = 0;\nconst props = { loadChart: () => { chartLoads++; return chart.promise; }, loadTable: () => { tableLoads++; return table.promise; } };\nconst done = (text) => ({ default: () => h('p', null, text) });\n`;

const suspenseLoading = [
  core({
    slug: 'reports-lazy-suspense',
    title: 'Lazy panels with their own loading states',
    skills: ['react-rendering', 'async-control-flow'],
    prompt: code`
      Real React 18. \`ReportsPage({ loadChart, loadTable })\` shows a heading **Reports** and two code-split
      panels. Each loader returns a promise of a module \`{ default: Component }\`, exactly like
      \`() => import('./Chart.jsx')\` (they are props here so the tests decide when each one arrives).

      - Turn each loader into a component with \`React.lazy\`, created **once** per page, not on every render.
      - Give each panel its own \`<Suspense>\` with the fallbacks **Loading chart…** and **Loading table…**,
        so the heading shows at once and each panel appears as soon as its own code is ready.
      - A re-render of the page must not load anything again.

      The starter has one \`Suspense\` around the whole page and calls \`lazy\` inside render.
    `,
    starter: code`
      import { Suspense, lazy } from 'react';

      export function ReportsPage({ loadChart, loadTable }) {
        const Chart = lazy(loadChart);
        const Table = lazy(loadTable);
        return (
          <Suspense fallback={<p>Loading…</p>}>
            <main>
              <h1>Reports</h1>
              <Chart />
              <Table />
            </main>
          </Suspense>
        );
      }
    `,
    solution: REPORTS,
    tests: [
      {
        name: 'the heading and both fallbacks show at once',
        code: need('ReportsPage') + LOADERS + code`
          rtl.render(h(mod.ReportsPage, props));
          assert.ok(rtl.screen.getByRole('heading', { hidden: true, name: 'Reports' }));
          assert.ok(rtl.screen.getByText('Loading chart…'));
          assert.ok(rtl.screen.getByText('Loading table…'));
        `,
      },
      {
        name: 'each panel appears when its own code arrives',
        code: need('ReportsPage') + LOADERS + code`
          rtl.render(h(mod.ReportsPage, props));
          await rtl.act(async () => { chart.resolve(done('Chart ready')); });
          assert.ok(await rtl.screen.findByText('Chart ready'));
          assert.ok(rtl.screen.getByText('Loading table…'), 'the table is still loading');
          await rtl.act(async () => { table.resolve(done('Table ready')); });
          assert.ok(await rtl.screen.findByText('Table ready'));
          absent(rtl.screen.queryByText('Loading chart…'));
        `,
      },
      {
        name: 'a re-render does not load the panels again',
        code: need('ReportsPage') + LOADERS + code`
          const view = rtl.render(h(mod.ReportsPage, props));
          await rtl.act(async () => { chart.resolve(done('Chart ready')); table.resolve(done('Table ready')); });
          assert.ok(await rtl.screen.findByText('Table ready'));
          view.rerender(h(mod.ReportsPage, props));
          view.rerender(h(mod.ReportsPage, props));
          assert.ok(rtl.screen.getByText('Chart ready'));
          assert.equal(chartLoads, 1, 'lazy() ran again, so the chart was unmounted and loaded again');
          assert.equal(tableLoads, 1);
        `,
      },
    ],
    hints: [
      'A `Suspense` boundary replaces everything inside it with its fallback while anything inside is loading. Where should the heading be?',
      'One `<Suspense>` per panel lets the two panels load independently.',
      '`lazy(...)` returns a new component type each call. In app code it lives at module top level; with loader props, create it once with `useState(() => lazy(loadChart))`.',
    ],
    explanation: code`
      \`lazy\` wraps a loader into a component that suspends until the module arrives, and \`Suspense\` shows the
      nearest fallback while anything below it is suspended. Where you place boundaries is a UX decision: one
      boundary around the page hides the heading until both panels load; one per panel streams them in as
      each is ready. Calling \`lazy\` in the render body creates a **new component type** on every render, so
      React unmounts the old panel and loads it again. In real code \`const Chart = lazy(() =>
      import('./Chart.jsx'))\` sits at module top level; here the loaders are props, so it is created once with a
      lazy \`useState\` initializer. Suspense for **data** (\`use(promise)\`) is React 19 and is covered in the
      React 19 module.
    `,
  }),
  explain({
    slug: 'explain-suspense-placement',
    title: 'Explain it back: where to put Suspense',
    skills: ['react-rendering'],
    prompt: 'A dashboard wraps the whole page in one `<Suspense fallback={<Spinner />}>`. Users complain they stare at a spinner although the header and the fast panel are ready. Explain what a Suspense boundary does while something inside it loads, and how you would place boundaries instead.',
    model: 'While any component inside a Suspense boundary is suspended, React shows that boundary\'s fallback instead of all of its content. One boundary around the page therefore hides the header and fast panels until the slowest part is ready. Putting a boundary around each independent panel lets ready parts show while others still load.',
    rubric: [
      ['fallback-replaces', 'Says the fallback replaces the whole boundary\'s content while anything inside is suspended.'],
      ['one-boundary-cost', 'Explains that a single outer boundary waits for the slowest part.'],
      ['per-panel', 'Proposes boundaries around independent parts so ready content shows early.'],
    ],
    explanation: 'Suspense boundaries are the loading-state equivalent of error boundaries: their placement decides which parts of the screen appear together.',
  }),
];

export default {
  'hook-slots': hookSlots,
  'custom-hooks': customHooks,
  'context-lookup': contextLookup,
  'provider-design': providerDesign,
  'compound-components': compoundComponents,
  'controlled-uncontrolled': controlledUncontrolled,
  'referential-equality': referentialEquality,
  'memo-rules': memoRules,
  'error-boundaries': errorBoundaries,
  'suspense-loading': suspenseLoading,
};
