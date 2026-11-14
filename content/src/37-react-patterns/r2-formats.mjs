// Round 2 (agent c06): one new-format core item per module of react-patterns (README §3: a PR review or a
// debugging branch in each module). Keyed by lesson id; appended to those lessons by the course's r2 pass.
import { reviewEx, branchEx, code } from '../_lib.mjs';

const reviewCustomHook = reviewEx({
  slug: 'review-custom-hook-pr',
  title: 'Review: a useOnlineStatus hook',
  prompt: 'A teammate extracted the online badge logic into a custom hook. Flag every line that breaks the rules of hooks or leaks work, and tag it.',
  lang: 'jsx',
  before: code`
    export function StatusBadge({ showStatus }) {
      const [online, setOnline] = useState(navigator.onLine);
      useEffect(() => {
        const update = () => setOnline(navigator.onLine);
        window.addEventListener('online', update);
        window.addEventListener('offline', update);
        return () => {
          window.removeEventListener('online', update);
          window.removeEventListener('offline', update);
        };
      }, []);
      return showStatus ? <span>{online ? 'Online' : 'Offline'}</span> : null;
    }
  `,
  after: code`
    export function useOnlineStatus(pollMs) {
      const [online, setOnline] = useState(navigator.onLine);
      useEffect(() => {
        const update = () => setOnline(navigator.onLine);
        window.addEventListener('online', update);
        setInterval(update, pollMs);
      }, []);
      return online;
    }

    export function StatusBadge({ showStatus, pollMs }) {
      if (!showStatus) return null;
      const online = useOnlineStatus(pollMs);
      return <span>{online ? 'Online' : 'Offline'}</span>;
    }
  `,
  issues: [
    { match: "window.addEventListener('online', update);", category: 'bug', note: 'The effect returns no cleanup: the listener stays after unmount, and the `offline` listener was dropped, so going offline is never noticed.' },
    { match: 'setInterval(update, pollMs);', category: 'bug', note: 'The interval is never cleared, so every mount adds a timer that runs forever. Keep the id and return `() => clearInterval(id)`.' },
    { match: '}, []);', category: 'bug', note: 'The effect reads `pollMs` but lists no dependencies, so a new `pollMs` is ignored. The deps are `[pollMs]`.' },
    { match: 'if (!showStatus) return null;', category: 'bug', note: 'An early return before a hook call makes the hook run on some renders only. Call `useOnlineStatus` first, then decide what to render.' },
  ],
  tier: 'core',
  difficulty: 2,
  skills: ['react-rendering', 'closures'],
  explanation:
    'A custom hook is ordinary hook code with a name: it must be called unconditionally, clean up what it starts, and list what its effect reads. Each flagged line breaks one of those, and none of them shows up in a quick manual test.',
});

const reviewProvider = reviewEx({
  slug: 'review-provider-pr',
  title: 'Review: a session provider for the whole app',
  prompt: 'This PR moves the session, the cart and the mouse position into one provider. Flag every line that makes consumers re-render too often or fail silently, and tag it.',
  lang: 'jsx',
  before: code`
    const SessionContext = createContext(null);

    export function SessionProvider({ children }) {
      const [user, setUser] = useState(null);
      const value = useMemo(() => ({ user, setUser }), [user]);
      return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
    }

    export function useSession() {
      const ctx = useContext(SessionContext);
      if (!ctx) throw new Error('useSession must be used inside <SessionProvider>');
      return ctx;
    }
  `,
  after: code`
    const AppContext = createContext(null);

    export function AppProvider({ children }) {
      const [user, setUser] = useState(null);
      const [cart, setCart] = useState([]);
      const [mouse, setMouse] = useState({ x: 0, y: 0 });
      useEffect(() => {
        const move = (e) => setMouse({ x: e.clientX, y: e.clientY });
        window.addEventListener('mousemove', move);
        return () => window.removeEventListener('mousemove', move);
      }, []);
      return (
        <AppContext.Provider value={{ user, setUser, cart, setCart, mouse }}>
          {children}
        </AppContext.Provider>
      );
    }

    export function useApp() {
      return useContext(AppContext);
    }
  `,
  issues: [
    { match: 'value={{ user, setUser, cart, setCart, mouse }}', category: 'performance', note: 'A new object literal on every render: every consumer re-renders whenever the provider does, even if nothing it reads changed. Memoize the value.' },
    { match: 'const [mouse, setMouse]', category: 'performance', note: 'Fast-changing state (dozens of updates a second) in the same context as the session makes every consumer re-render on every mouse move. Give it its own context, or keep it local.' },
    { match: 'return useContext(AppContext);', category: 'bug', note: 'Outside the provider this returns `null`, and the crash happens later at `useApp().user`. Keep the hook that throws a clear message.' },
  ],
  tier: 'core',
  difficulty: 2,
  skills: ['react-rendering', 'state-management'],
  explanation:
    'Every consumer re-renders when the context value changes identity, so a provider should hand out a stable value, group state that changes at the same pace, and fail loudly when it is missing.',
});

const reviewControllable = reviewEx({
  slug: 'review-controllable-pr',
  title: 'Review: making Rating controllable',
  prompt: 'A teammate made the `Rating` widget support both controlled and uncontrolled use. Flag every line that breaks one of the two modes, and tag it.',
  lang: 'jsx',
  before: code`
    export function Rating({ defaultValue = 0, onChange }) {
      const [stars, setStars] = useState(defaultValue);
      function pick(n) {
        setStars(n);
        onChange?.(n);
      }
      return <Stars value={stars} onPick={pick} />;
    }
  `,
  after: code`
    export function Rating({ value, defaultValue = 0, onChange }) {
      const [stars, setStars] = useState(value ?? defaultValue);
      const isControlled = value !== undefined;
      function pick(n) {
        setStars(n);
        if (isControlled) onChange(n);
      }
      return <Stars value={stars} onPick={pick} />;
    }
  `,
  issues: [
    { match: 'useState(value ?? defaultValue)', category: 'bug', note: 'The `value` prop is copied into state once. When the parent changes or resets it, the widget keeps showing its own copy.' },
    { match: 'if (isControlled) onChange(n);', category: 'bug', note: 'In uncontrolled mode the parent is never told about a change, and `onChange` is not optional any more. Call `onChange?.(n)` in both modes.' },
    { match: '<Stars value={stars} onPick={pick} />', category: 'bug', note: 'When controlled, the widget must show `value`, not its internal state: render `isControlled ? value : stars` and only update the state when uncontrolled.' },
  ],
  tier: 'core',
  difficulty: 2,
  skills: ['react-rendering', 'state-management'],
  explanation:
    'A controllable component decides on each render who owns the value: the parent (`value` is defined) or itself. It shows the owner\'s value and always reports changes; copying the prop into state merges the two modes and breaks both.',
});

const debugSlowBoard = branchEx({
  slug: 'debug-slow-board',
  title: 'Debug it: typing in the board filter lags',
  prompt: 'A task board with 400 rows lags on every keystroke in its filter box. Each row is `const TaskRow = memo(function TaskRow({ task, style, onToggle }) { ... })`. The team lead asks you to fix it without guessing.',
  steps: [
    {
      text: 'Typing one letter takes about 180 ms before it shows in the box.',
      question: 'What do you do first?',
      options: [
        { text: 'Record a keystroke in the React DevTools Profiler', correct: true, result: 'All 400 `TaskRow`s render on every keystroke, though only the filter text changed. Rows are the cost.' },
        { text: 'Wrap every component on the page in `memo`', result: 'Nothing gets faster, and you still do not know which renders are wasted: you changed code before measuring.' },
        { text: 'Debounce the filter input by 300 ms so it renders less often', result: 'The box now feels laggy in a different way, and each update still renders all 400 rows.' },
      ],
    },
    {
      text: 'The Profiler says each row re-rendered because "props changed: style, onToggle". The board renders `<TaskRow task={t} style={{ padding: 8 }} onToggle={() => toggle(t.id)} />`.',
      question: 'Why does `memo` not skip the rows?',
      options: [
        { text: '`memo` only works on components that have no props at all', result: 'It compares props with `Object.is`; rows with equal props would skip. Look at which props differ.' },
        { text: 'The inline `style` object and arrow are new every render', correct: true, result: 'Yes: `{ padding: 8 }` and the arrow are fresh references each render, which defeats the shallow compare.' },
        { text: 'The `task` objects are mutated, so React cannot compare them', result: 'The Profiler names `style` and `onToggle`, not `task`. The tasks are unchanged references.' },
      ],
    },
    {
      text: 'You hoist `const rowStyle = { padding: 8 }` out of the component and pass a stable `onToggle` from `useCallback((id) => ...)`, letting the row call `onToggle(task.id)`.',
      question: 'How do you confirm the fix?',
      options: [
        { text: 'Type quickly and judge whether it feels faster', result: 'It feels better on your laptop, but you have no number to compare and nothing stops a regression.' },
        { text: 'Profile the same keystroke again and compare', correct: true, result: 'Only the rows whose visibility changed render, and the commit drops from 180 ms to 9 ms.' },
        { text: 'Add `useMemo` around every value in the board as well', result: 'More code to keep correct, and the Profiler shows no further gain: the cost is already gone.' },
      ],
    },
  ],
  resolution: 'Measured with the Profiler, found that inline props defeated `memo`, made the props stable, and measured again (180 ms to 9 ms). With the React Compiler the inline object and arrow would be memoized automatically; it bails out on components that break the rules of React, such as mutating props or reading refs during render.',
  tier: 'core',
  difficulty: 2,
  skills: ['memoization', 'react-rendering'],
  explanation:
    'Memoization pays only when you know which renders are wasted and why. The Profiler names the props that changed; stable references make `memo` work, and a second measurement proves it.',
});

const reviewStore = reviewEx({
  slug: 'review-store-pr',
  title: 'Review: a cart store that saves itself',
  prompt: 'This PR adds saving and a running total to the cart store. Flag every line that breaks the store\'s rules (pure reducer, no duplicated state, no leaks), and tag it.',
  lang: 'js',
  before: code`
    function cartReducer(state, action) {
      switch (action.type) {
        case 'add':
          return { ...state, items: [...state.items, action.item] };
        default:
          return state;
      }
    }

    export function connectBadge(store, render) {
      const unsubscribe = store.subscribe(() => render(store.getState().items.length));
      return unsubscribe;
    }
  `,
  after: code`
    function cartReducer(state, action) {
      switch (action.type) {
        case 'add':
          state.items.push(action.item);
          state.total = state.total + action.item.price;
          localStorage.setItem('cart', JSON.stringify(state.items));
          return state;
        default:
          return state;
      }
    }

    export function connectBadge(store, render) {
      store.subscribe(() => render(store.getState().items.length));
    }
  `,
  issues: [
    { match: 'state.items.push(action.item);', category: 'bug', note: 'The reducer mutates the old state and returns the same object, so subscribers that compare references see no change. Return a new state with a new array.' },
    { match: 'state.total = state.total + action.item.price;', category: 'bug', note: 'The total is derived from the items. Storing it beside them gives two sources of truth that drift (a remove that forgets the total). Compute it in a selector.' },
    { match: "localStorage.setItem('cart'", category: 'bug', note: 'A side effect inside the reducer: replays, undo and tests now write to storage. Save in a subscriber or middleware, at the edge.' },
    { match: 'store.subscribe(() => render(', category: 'bug', note: 'The unsubscribe function is thrown away, so a removed badge keeps rendering on every dispatch. Return it.' },
  ],
  tier: 'core',
  difficulty: 2,
  skills: ['state-management', 'reducers'],
  explanation:
    'A store stays predictable when the reducer is a pure function from state and action to a new state, derived values are computed rather than stored, and every subscription can be undone.',
});

const debugBlankDashboard = branchEx({
  slug: 'debug-blank-dashboard',
  title: 'Debug it: one widget blanks the dashboard',
  prompt: 'Since this morning the whole dashboard is a blank white page for some users. It has six widgets; the only boundary is `<ErrorBoundary fallback={<p>Something went wrong</p>}>` around `<App />`.',
  steps: [
    {
      text: 'The console shows `TypeError: Cannot read properties of undefined (reading \'map\')` in `RevenueChart`, during render.',
      question: 'Why is the whole page affected?',
      options: [
        { text: 'A render error unmounts up to the nearest boundary: the root', correct: true, result: 'Right: the only boundary wraps `<App />`, so one chart takes the other five widgets down with it.' },
        { text: 'The browser stops running all JavaScript on the page after any error', result: 'Event handlers still work elsewhere on other pages; React unmounts the tree, the browser does not.' },
        { text: 'React retries the render forever, which freezes the page', result: 'React does not loop on a render error; it renders the nearest boundary\'s fallback once.' },
      ],
    },
    {
      text: 'Some accounts have no revenue data, and the API returns `{ series: undefined }` for them.',
      question: 'What change limits the damage?',
      options: [
        { text: 'Wrap the whole `App` in a second, more detailed boundary', result: 'Still one boundary at the top: any widget failure still replaces the whole page.' },
        { text: 'Put `try/catch` around the JSX that `RevenueChart` returns', result: 'A try around the return does not catch errors thrown while React renders children, and it hides the bug.' },
        { text: 'A boundary with a retry per widget, plus a fix for empty `series`', correct: true, result: 'The chart shows "Could not load revenue. Retry" while the other five widgets render normally.' },
      ],
    },
    {
      text: 'A teammate also wants the boundary to catch the "Export CSV" button failing in `onClick`.',
      question: 'Will the boundary catch it?',
      options: [
        { text: 'Yes, boundaries catch every error thrown inside their subtree', result: 'They do not: the click handler runs outside rendering, so the error never reaches the boundary.' },
        { text: 'No: handler and async errors need try/catch plus error state', correct: true, result: 'The handler catches the failure and sets `exportError`, which the widget renders as a message.' },
        { text: 'Only if the button is wrapped in `Suspense` as well', result: 'Suspense handles waiting, not errors, and does not change what a boundary catches.' },
      ],
    },
  ],
  resolution: 'Each widget now has its own boundary with a reset key and a retry button, `RevenueChart` renders an empty state for missing data, and the export handler catches its own error and shows it.',
  tier: 'core',
  difficulty: 2,
  skills: ['error-handling', 'react-rendering'],
  explanation:
    'A boundary contains render errors to its subtree, so where you place it decides how much of the page a failure takes down. Errors in handlers and promises never reach a boundary and need ordinary handling.',
});

const reviewOptimistic = reviewEx({
  slug: 'review-optimistic-pr',
  title: 'Review: an instant "mark done" toggle',
  prompt: 'This PR makes the checklist toggle feel instant by writing to the query cache before the request finishes. Flag every line that can leave the cache wrong, and tag it.',
  lang: 'js',
  before: code`
    export async function toggleTask(cache, api, id) {
      await api.toggle(id);
      cache.invalidate(['tasks']);
    }
  `,
  after: code`
    export async function toggleTask(cache, api, id) {
      const list = cache.get(['tasks']);
      cache.set(['tasks'], list.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
      try {
        const saved = await api.toggle(id);
        cache.set(['tasks'], list.map((t) => (t.id === id ? saved : t)));
      } catch (err) {
        console.error(err);
      }
    }
  `,
  issues: [
    { match: 'console.error(err);', category: 'bug', note: 'On failure the optimistic value stays in the cache: the row looks done although the server refused. Restore the snapshot (and tell the user).' },
    { match: 'cache.set([\'tasks\'], list.map((t) => (t.id === id ? saved : t)));', category: 'bug', note: 'It writes the server row into `list`, the copy taken before the request. A second toggle that finished in the meantime is overwritten, and nothing invalidates `[\'tasks\']` once the request settles. Invalidate in a `finally` so the server has the last word.' },
    { match: 'const list = cache.get', category: 'bug', note: 'There is no snapshot kept for rollback and no in-flight query is cancelled, so a refetch that lands during the request can overwrite the optimistic row.' },
  ],
  tier: 'core',
  difficulty: 2,
  skills: ['caching', 'async-control-flow'],
  explanation:
    'An optimistic update is a bet: snapshot first, write the guess, roll back on failure, and reconcile with the server when the request settles. Each flagged line skips one of those steps.',
});

const reviewServerFunction = reviewEx({
  slug: 'review-server-function-pr',
  title: 'Review: moving the project page to Server Components',
  prompt: 'This PR converts the project page to Server Components with a server function for renaming. Flag every line that leaks data, breaks the client boundary or skips a check, and tag it.',
  lang: 'jsx',
  before: code`
    // app/projects/[id]/page.jsx
    export default function ProjectPage({ params }) {
      return <ProjectClient id={params.id} />;
    }
  `,
  after: code`
    // app/layout.jsx
    'use client';
    export default function RootLayout({ children }) {
      return <html><body>{children}</body></html>;
    }

    // app/projects/actions.js
    'use server';
    export async function renameProject(id, name) {
      await db.projects.update({ where: { id }, data: { name } });
    }

    // app/projects/[id]/page.jsx (server component)
    export default async function ProjectPage({ params }) {
      const project = await db.projects.find(params.id);
      return <RenameForm project={project} formatDate={(d) => d.toLocaleDateString()} />;
    }

    // app/projects/RenameForm.jsx
    'use client';
    const apiKey = process.env.STRIPE_SECRET_KEY;
  `,
  issues: [
    { match: 'await db.projects.update({ where: { id }', category: 'security', note: 'A server function is a public endpoint: anyone can call it with any id. Check the session and that the user owns the project before updating.' },
    { match: 'formatDate={(d) => d.toLocaleDateString()}', category: 'bug', note: 'Functions cannot be serialized from a server component to a client component, so this fails at render. Format on the server or define the function in the client file.' },
    { match: 'export default function RootLayout', category: 'performance', note: 'Marking the root layout as a client component makes everything it imports client code, so no Server Components remain below it.' },
    { match: 'process.env.STRIPE_SECRET_KEY', category: 'security', note: 'A client component ships to the browser: a secret read here ends up in the bundle (or is undefined). Keep secrets in server code.' },
  ],
  tier: 'core',
  difficulty: 2,
  skills: ['security', 'react-rendering'],
  explanation:
    'The client boundary is also a trust and serialization boundary: props crossing it must be plain data, code above it never ships secrets, and server functions must authorize every call like any API route.',
});

export default {
  'custom-hooks': [reviewCustomHook],
  'provider-design': [reviewProvider],
  'controlled-uncontrolled': [reviewControllable],
  'memo-rules': [debugSlowBoard],
  'mini-store': [reviewStore],
  'error-boundaries': [debugBlankDashboard],
  'optimistic-updates': [reviewOptimistic],
  'server-components': [reviewServerFunction],
};
