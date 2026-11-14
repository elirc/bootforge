import { lesson, module_, matchEx, stepsEx, flashcard, retrieve, code } from '../_lib.mjs';
import { spotFix, fixEx, checkedQuiz, traceViz, annotateViz, fence } from '../_reading.mjs';
import { TEST_ITEMS } from './tests.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

const C = 'read-react';
const M = 'render-model';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;
const SIM_NOTE = '\n\n*The last lines of the snippet drive a simulated render (`sim.render`, `sim.click`, `sim.type`) so the build can run it. Read them as "the user does this".*';

// ---------------------------------------------------------------- lesson 1: renders and state
const CART = code`
  import { useState } from 'react';

  function Badge({ count }) {
    return <span className="badge">{count}</span>;
  }

  function Cart() {
    const [items, setItems] = useState([]);
    const [note, setNote] = useState('');
    const total = items.reduce((sum, i) => sum + i.price, 0);

    function addTea() {
      setItems([...items, { name: 'tea', price: 4 }]);
      console.log('after setItems, items.length is', items.length);
    }

    return (
      <div>
        <Badge count={items.length} />
        <button onClick={addTea}>Add tea</button>
        <input placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
        <p>Total: {total}</p>
      </div>
    );
  }

  sim.render(<Cart />);
  sim.click('Add tea');
  sim.type('Note', 'gift');
`;

const rendersMd = `
## A component is a function that React calls again and again

> **Recap** from [useState semantics](/lesson/react-state/state-mechanics/usestate-semantics) and [Immutable updates](/lesson/react-state/state-mechanics/immutable-updates): state is a snapshot per render, and arrays and objects in state are replaced, never changed in place. This lesson uses those rules to read components and predict exactly what each render sees.

Reading React code gets much easier with one mental model: **every render is a fresh call of the component function.** Each call gets its own \`props\`, its own state values (a *snapshot*), and its own handler functions created during that call.

- \`useState\` returns the state value **for this render**. Calling the setter does not change the variable you are holding; it asks React to render again with the new value.
- Every child element in the returned JSX re-renders when its parent renders (unless it is wrapped in \`memo\` with unchanged props).
- Derived values (\`total\` below) are recomputed on every render. That is normal, and it's why they never go stale.

### Worked example

${annotateViz({
  title: 'Cart.jsx',
  lang: 'jsx',
  code: CART,
  regions: [
    { lines: [3, 5], kind: 'note', label: 'Child component', note: 'Re-renders whenever `Cart` renders.' },
    { lines: [8, 10], kind: 'state', label: 'State and derived data', note: 'Two state slots, plus `total`, which is computed fresh on every render.' },
    { lines: [12, 15], kind: 'flow', label: 'Handler', note: 'Created during a render, so it sees *that render\'s* `items`.' },
    { lines: [17, 24], kind: 'io', label: 'Output', note: 'The JSX describes the screen for this snapshot.' },
    { lines: [27, 29], kind: 'risk', label: 'Simulation driver', note: 'Not part of the component: render it, click, type.' },
  ],
})}

${await traceViz({
  title: 'Two interactions, three renders',
  lang: 'jsx',
  react: true,
  code: CART,
  probes: { 10: ['items', 'note'], 14: ['items.length'], 17: ['total'] },
  notes: {
    10: ['First render: both state slots hold their initial values.', 'Re-render after the click: `items` now has one entry.', 'Re-render after typing: `items` is unchanged, `note` is "gift".'],
    14: '`setItems` has been called, but this render\'s `items` is still the old array. The new value arrives in the **next** render.',
    17: ['`total` computed from this render\'s items.', 'Recomputed: 4.', 'Recomputed again, even though only the note changed. Cheap and always correct.'],
  },
})}

The console line is the classic surprise: **after \`setItems\`, \`items.length\` is still 0**. The handler belongs to the first render, and its \`items\` is that render's snapshot.

### Common mistakes

- Reading state right after setting it and expecting the new value.
- Calling \`setX(x + 1)\` twice and expecting +2. Both calls read the same snapshot. Use \`setX((x) => x + 1)\`.
- Mutating state (\`items.push(...)\`) and then calling \`setItems(items)\`: it is the same array, so React sees no change and skips the render.
- Copying a prop into state (\`useState(props.value)\`) and expecting it to follow later prop changes. The initial value is used **once**.
`;

const renders = lesson('renders-and-state', 'Renders, Snapshots & Batching', rendersMd, [
  retrieve('react-state/state-mechanics/state-is-a-snapshot', await checkedQuiz({
    slug: 'quiz-double-set', title: 'Two increments, one click', difficulty: 2, skills: ['code-reading', 'react-rendering'],
    prompt: 'What does the screen show after one click on each button?' + SIM_NOTE + '\n\n' + fence(code`
      import { useState } from 'react';

      function Votes() {
        const [up, setUp] = useState(0);
        const [down, setDown] = useState(0);
        return (
          <div>
            <button onClick={() => { setUp(up + 1); setUp(up + 1); }}>Up</button>
            <button onClick={() => { setDown((d) => d + 1); setDown((d) => d + 1); }}>Down</button>
            <p>{up} up / {down} down</p>
          </div>
        );
      }

      sim.render(<Votes />);
      sim.click('Up');
      sim.click('Down');
      console.log(sim.text());
    `, 'jsx'),
    run: { title: 'snapshot vs updater', lang: 'jsx', react: true, code: code`
      import { useState } from 'react';

      function Votes() {
        const [up, setUp] = useState(0);
        const [down, setDown] = useState(0);
        return (
          <div>
            <button onClick={() => { setUp(up + 1); setUp(up + 1); }}>Up</button>
            <button onClick={() => { setDown((d) => d + 1); setDown((d) => d + 1); }}>Down</button>
            <p>{up} up / {down} down</p>
          </div>
        );
      }

      sim.render(<Votes />);
      sim.click('Up');
      sim.click('Down');
      console.log(sim.text());
    `, probes: { 6: ['up', 'down'] } },
    options: ['UpDown1 up / 2 down', 'UpDown2 up / 2 down', 'UpDown1 up / 1 down', 'UpDown2 up / 1 down'],
    answer: 'UpDown1 up / 2 down',
    hints: ['Inside the Up handler, what is `up` during both calls?', 'An updater function receives the latest pending value.'],
    explanation: 'Both `setUp(up + 1)` calls read the same snapshot (`up` is 0), so they both set 1. The updater form passes the pending value along: 0 → 1 → 2. `sim.text()` joins all text on the screen, including the button labels. Whenever a handler sets state from the previous value, read it as "does this need the updater form?".',
  })),
  retrieve('react-state/state-mechanics/immutable-state-updates', await checkedQuiz({
    slug: 'quiz-mutate-then-set', title: 'Push, then set', difficulty: 2, skills: ['code-reading', 'react-rendering', 'immutability'],
    prompt: 'The user adds two tags. How many tags does the screen list, and how many times did `Tags` render?' + SIM_NOTE + '\n\n' + fence(code`
      import { useState } from 'react';

      let renders = 0;
      function Tags() {
        renders++;
        const [tags, setTags] = useState(['news']);
        function add(tag) {
          tags.push(tag);
          setTags(tags);
        }
        return (
          <div>
            <button onClick={() => add('urgent')}>Add urgent</button>
            <button onClick={() => add('later')}>Add later</button>
            <ul>{tags.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        );
      }

      sim.render(<Tags />);
      sim.click('Add urgent');
      sim.click('Add later');
      console.log(sim.text().replace('Add urgentAdd later', ''), renders);
    `, 'jsx'),
    run: { title: 'mutating state in place', lang: 'jsx', react: true, code: code`
      import { useState } from 'react';

      let renders = 0;
      function Tags() {
        renders++;
        const [tags, setTags] = useState(['news']);
        function add(tag) {
          tags.push(tag);
          setTags(tags);
        }
        return (
          <div>
            <button onClick={() => add('urgent')}>Add urgent</button>
            <button onClick={() => add('later')}>Add later</button>
            <ul>{tags.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        );
      }

      sim.render(<Tags />);
      sim.click('Add urgent');
      sim.click('Add later');
      console.log(sim.text().replace('Add urgentAdd later', ''), renders);
    `, probes: { 8: ['tags'], 11: ['tags'] } },
    options: ['news 1', 'newsurgentlater 3', 'newsurgentlater 1', 'newsurgent 2'],
    answer: 'news 1',
    hints: ['`setTags(tags)` passes the same array object that is already in state.', 'React skips a re-render when the new state `Object.is` the old one.'],
    explanation: '`tags.push` mutates the array React already holds, and `setTags(tags)` passes the **same** reference, so React sees no change and never re-renders. The data changed but the screen didn\'t: it still shows only `news`, and `Tags` rendered once. The next unrelated render would suddenly show all three tags, which is why mutation bugs look random. Always create a new array: `setTags([...tags, tag])`.',
  })),
  await spotFix({
    slug: 'spot-prop-copied-to-state', title: 'The title field ignores the selected note', lang: 'jsx', skills: ['code-reading', 'debugging', 'react-rendering'],
    prompt: 'In a notes app, selecting a different note in the sidebar should show its title in the editor. The editor keeps showing the **first** note\'s title: after selecting note 2, the screen still reads `Editing: Groceries`. Click the line that causes it.',
    code: code`
      import { useState } from 'react';

      function Editor({ note }) {
        const [title, setTitle] = useState(note.title);
        return (
          <section>
            <h2>Editing: {title}</h2>
            <input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </section>
        );
      }

      function App() {
        const notes = [{ id: 1, title: 'Groceries' }, { id: 2, title: 'Trip plan' }];
        const [selected, setSelected] = useState(1);
        const note = notes.find((n) => n.id === selected);
        return (
          <main>
            <button onClick={() => setSelected(2)}>Open note 2</button>
            <Editor note={note} />
          </main>
        );
      }
    `,
    fixed: code`
      import { useState } from 'react';

      function Editor({ note }) {
        const [title, setTitle] = useState(note.title);
        return (
          <section>
            <h2>Editing: {title}</h2>
            <input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </section>
        );
      }

      function App() {
        const notes = [{ id: 1, title: 'Groceries' }, { id: 2, title: 'Trip plan' }];
        const [selected, setSelected] = useState(1);
        const note = notes.find((n) => n.id === selected);
        return (
          <main>
            <button onClick={() => setSelected(2)}>Open note 2</button>
            <Editor key={note.id} note={note} />
          </main>
        );
      }
    `,
    lang: 'jsx',
    check: { driver: `sim.render(<App />);\nsim.click('Open note 2');\nconsole.log(sim.text());`, buggy: 'Open note 2Editing: Groceries', fixed: 'Open note 2Editing: Trip plan' },
    hints: ['When is the argument to `useState` used?', '`Editor` stays mounted when the note changes, so its state slot keeps its first value. What makes React treat it as a new component?'],
    explanation: '`useState(note.title)` uses its argument only on the **first** render of that `Editor` instance. Selecting another note re-renders the same instance with new props, but the state keeps "Groceries". Giving `Editor` a `key={note.id}` tells React that a different note is a different component, so it remounts with fresh state. (Another option is to keep the draft keyed by note id in the parent.) The line to change is where `Editor` is rendered, not inside `Editor`.',
  }),
  fixEx({
    slug: 'fix-prop-copied-to-state', title: 'Fix it in React: the editor ignores the selected note', difficulty: 2, tier: 'core', language: 'jsx',
    skills: ['code-reading', 'debugging', 'react-rendering'],
    prompt: 'This is the notes app from "The title field ignores the selected note", exported as `App` for real React. Fix it so opening note 2 shows "Trip plan" in the editor, while typing in the title still updates the heading.',
    buggy: code`
      import { useState } from 'react';

      function Editor({ note }) {
        const [title, setTitle] = useState(note.title);
        return (
          <section>
            <h2>Editing: {title}</h2>
            <input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </section>
        );
      }

      export function App() {
        const notes = [{ id: 1, title: 'Groceries' }, { id: 2, title: 'Trip plan' }];
        const [selected, setSelected] = useState(1);
        const note = notes.find((n) => n.id === selected);
        return (
          <main>
            <button onClick={() => setSelected(2)}>Open note 2</button>
            <Editor note={note} />
          </main>
        );
      }
    `,
    fixed: code`
      import { useState } from 'react';

      function Editor({ note }) {
        const [title, setTitle] = useState(note.title);
        return (
          <section>
            <h2>Editing: {title}</h2>
            <input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </section>
        );
      }

      export function App() {
        const notes = [{ id: 1, title: 'Groceries' }, { id: 2, title: 'Trip plan' }];
        const [selected, setSelected] = useState(1);
        const note = notes.find((n) => n.id === selected);
        return (
          <main>
            <button onClick={() => setSelected(2)}>Open note 2</button>
            <Editor key={note.id} note={note} />
          </main>
        );
      }
    `,
    tests: [
      { name: 'opening another note shows its title', code: `
        assert.equal(typeof mod.App, 'function', 'export App');
        const h = React.createElement; const { screen, fireEvent } = rtl;
        rtl.render(h(mod.App));
        assert.equal(screen.getByRole('heading').textContent, 'Editing: Groceries');
        fireEvent.click(screen.getByRole('button', { name: 'Open note 2' }));
        assert.equal(screen.getByRole('heading').textContent, 'Editing: Trip plan');
        assert.equal(screen.getByLabelText('Title').value, 'Trip plan');` },
      { name: 'typing still edits the title', code: `
        const h = React.createElement; const { screen, fireEvent } = rtl;
        rtl.render(h(mod.App));
        fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Shopping' } });
        assert.equal(screen.getByRole('heading').textContent, 'Editing: Shopping');` },
    ],
    hints: ['\`useState(note.title)\` uses its argument only on mount.', 'What makes React treat the editor for note 2 as a different component?'],
    explanation: 'A \`key={note.id}\` on \`Editor\` makes each note a separate instance, so switching notes remounts the editor with fresh state. This is the case review D-03 found the old simulator got wrong (it ignored a key on a single child); the simulator now keys every element, and this twin checks it against real React.',
  }),
  stepsEx({
    slug: 'walk-render-order', title: 'Who renders when?', skills: ['code-reading', 'react-rendering'],
    prompt: 'Read this tree and predict what re-renders after a click.\n\n' + fence(code`
      function Header({ user }) { return <h1>Hi {user}</h1>; }
      function Sidebar() { return <nav>Links</nav>; }
      const Footer = memo(function Footer({ year }) { return <footer>{year}</footer>; });

      function Page() {
        const [likes, setLikes] = useState(0);
        return (
          <div>
            <Header user="Kim" />
            <Sidebar />
            <button onClick={() => setLikes(likes + 1)}>Like {likes}</button>
            <Footer year={2026} />
          </div>
        );
      }
    `, 'jsx'),
    steps: [
      { text: 'Clicking **Like** sets state in `Page`, so `Page` re-renders: the function runs again and returns a new tree.',
        question: 'Does `Header` re-render, even though its `user` prop is still "Kim"?', options: ['Yes: it renders whenever its parent does', 'No: its props are the same as the last render', 'Only if it uses state or context of its own', 'Only in development, where React renders twice'], answer: 0 },
      { text: 'Yes. A child re-renders whenever its parent renders, **regardless of props**, unless it opts out with `memo`. So `Header` and `Sidebar` both re-render.',
        question: 'Does `Footer` re-render?', options: ['No: `memo` sees the same `year`', 'Yes, like every child of a parent that renders', 'Yes, because `2026` is a new number each render', 'Only on the first click, then never again'], answer: 0 },
      { text: '`memo` compares props with `Object.is`. `2026 === 2026`, so `Footer` is skipped. If `Page` passed `style={{ color: "red" }}` or `onClick={() => ...}`, a **new** object or function would be created each render and `memo` would never skip.',
        question: 'Which components run on a Like click?', options: ['Page, Header, Sidebar', 'Page only', 'Page, Header, Sidebar, Footer', 'Header and Sidebar only'], answer: 0 },
      { text: '`Page`, `Header` and `Sidebar` run; `Footer` is skipped. Re-rendering is usually cheap. Read `memo` as "someone measured that this was expensive", and then check that its props are actually stable.' },
    ],
    explanation: 'Render propagation is "parent renders → all children render", with `memo` as the opt-out, which works only when every prop is referentially stable. Predicting this by reading is the first step to finding both performance problems and "why did this effect run?" bugs.',
  }),
  matchEx({
    slug: 'match-hook-timing', title: 'When does it run?', skills: ['code-reading', 'react-rendering'],
    prompt: 'Match each piece of component code to when it runs.',
    pairs: [
      ['The component function body', 'Every render'],
      ['`useState(expensive())` argument', 'Every render (the result is used only on mount)'],
      ['`useState(() => expensive())`', 'Only on mount'],
      ['`useEffect(fn, [])`', 'After the first commit only'],
      ['`useEffect(fn, [id])`', 'After commits where id changed'],
      ['The cleanup returned by an effect', 'Before the effect re-runs, and on unmount'],
    ],
    explanation: 'The second and third rows are the subtle pair. A plain call in the `useState` argument is evaluated on every render, even though React ignores the result after mount; the lazy initializer form avoids that.',
  }),
  flashcard({
    slug: 'card-snapshot', skills: ['code-reading', 'react-rendering'],
    front: 'Inside a click handler, you call `setCount(5)` and then `console.log(count)`. What is logged, and why?',
    back: 'The **old** value. `count` is a constant captured from the render that created the handler. The setter schedules a new render, where `count` will be 5.',
    explanation: 'State is a per-render snapshot, not a live variable.',
  }),
  ...TEST_ITEMS['render-model/renders-and-state'],
  EXPLAIN_BACKS['render-model/renders-and-state'],
]);

// ---------------------------------------------------------------- lesson 2: effects
const SEARCH = code`
  import { useState, useEffect } from 'react';

  function Results({ query }) {
    const [hits, setHits] = useState([]);
    useEffect(() => {
      console.log('effect: start search for', query);
      let cancelled = false;
      const id = setTimeout(() => {
        if (!cancelled) setHits([query + ' (1)', query + ' (2)']);
      }, 300);
      return () => {
        console.log('cleanup: cancel', query);
        cancelled = true;
        clearTimeout(id);
      };
    }, [query]);
    return <ul>{hits.map((h) => <li key={h}>{h}</li>)}</ul>;
  }

  function App() {
    const [q, setQ] = useState('re');
    return (
      <div>
        <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <Results query={q} />
      </div>
    );
  }

  sim.render(<App />);
  await new Promise((r) => setTimeout(r, 100));
  sim.type('Search', 'react');
  await new Promise((r) => setTimeout(r, 400));
  sim.render(null);
`;

const effectsMd = `
## Effects: what runs after the screen updates

> **Recap** from [Cleanup and lifecycle](/lesson/react-state/effects-and-data/cleanup-and-lifecycle): every subscription, timer or request an effect starts needs a cleanup. This lesson reads effects for what they read, when they re-run and what they leave behind.

\`useEffect(fn, deps)\` runs \`fn\` **after** React commits a render, and only when something in \`deps\` changed (\`Object.is\` comparison). If \`fn\` returns a function, that cleanup runs **before the next run** of the same effect, and on unmount. When you read an effect, answer three questions:

1. **What does it read?** Every prop, state value or function from the component that it uses should be in \`deps\`. Anything missing is frozen at the value from the render where the effect last ran: a *stale closure*.
2. **When does it re-run?** Look for objects, arrays or functions created during render in \`deps\`. They are new every render, so the effect runs every render.
3. **What does it leave behind?** Timers, subscriptions, listeners and in-flight requests all need cleanup, or they outlive the component.

### Worked example: a search effect with cleanup

${await traceViz({
  title: 'Typing cancels the previous search',
  lang: 'jsx',
  react: true,
  code: SEARCH,
  probes: { 6: ['query'], 9: ['cancelled', 'query'], 13: ['query'] },
  notes: {
    6: ['Mount: the effect runs after the first commit and schedules a 300 ms search.', 'The query changed to "react", so the old effect is cleaned up first, then this new run starts.'],
    13: ['At t=100 the user typed. The cleanup for "re" runs **before** the new effect, and clears its timer.', 'Unmount: cleanup runs once more for the last query.'],
    9: 't=400: only the "react" timer is still alive. `cancelled` is false, so the results are set.',
  },
})}

The "re" search never sets results. Its timer was cleared by the cleanup, and if it had already been in flight, the \`cancelled\` flag would have stopped it. Without the cleanup, a slow "re" response could land after "react" and overwrite it, which is the same race you met in the async lessons.

### Common mistakes

- Leaving a value the effect reads out of \`deps\` to "make it run once". It then sees stale values forever.
- An object or array literal in \`deps\` (\`[options]\`, where \`options = { ... }\` is created during render): the effect runs on every render.
- \`setInterval(() => setCount(count + 1), 1000)\` with \`[]\` deps: \`count\` is frozen at 0, so the counter sticks at 1.
- Subscribing in an effect without returning an unsubscribe.
`;

const effects = lesson('effects', 'Effects, Dependencies & Cleanup', effectsMd, [
  retrieve('react-state/effects-and-data/cleanup-everything', await spotFix({
    slug: 'spot-missing-cleanup', title: 'Closed widgets keep listening', lang: 'jsx', skills: ['code-reading', 'debugging', 'event-driven'],
    prompt: 'A price ticker subscribes to a feed. After the user closes the ticker panel, the feed still holds a listener for a component that is gone, and every reopen adds another one. After open → close, `feed.size` should be 0, but it is 1. Click the line that causes it.',
    code: code`
      import { useState, useEffect } from 'react';

      const feed = new Set();
      const publish = (price) => feed.forEach((fn) => fn(price));

      function Ticker({ symbol }) {
        const [price, setPrice] = useState(null);
        useEffect(() => {
          const onPrice = (p) => setPrice(p);
          feed.add(onPrice);
          return () => {};
        }, [symbol]);
        return <p>{symbol}: {price ?? '…'}</p>;
      }

      function Panel() {
        const [open, setOpen] = useState(true);
        return (
          <div>
            <button onClick={() => setOpen(!open)}>Toggle</button>
            {open && <Ticker symbol="ACME" />}
          </div>
        );
      }
    `,
    fixed: code`
      import { useState, useEffect } from 'react';

      const feed = new Set();
      const publish = (price) => feed.forEach((fn) => fn(price));

      function Ticker({ symbol }) {
        const [price, setPrice] = useState(null);
        useEffect(() => {
          const onPrice = (p) => setPrice(p);
          feed.add(onPrice);
          return () => feed.delete(onPrice);
        }, [symbol]);
        return <p>{symbol}: {price ?? '…'}</p>;
      }

      function Panel() {
        const [open, setOpen] = useState(true);
        return (
          <div>
            <button onClick={() => setOpen(!open)}>Toggle</button>
            {open && <Ticker symbol="ACME" />}
          </div>
        );
      }
    `,
    lang: 'jsx',
    check: { driver: `sim.render(<Panel />);\nsim.act(() => publish(42));\nconsole.log(sim.text());\nsim.click('Toggle');\nconsole.log(feed.size);`, buggy: 'ToggleACME: 42\n1', fixed: 'ToggleACME: 42\n0' },
    hints: ['What does the effect return, and what should that function undo?'],
    explanation: 'The effect subscribes but its cleanup (line 11) does nothing, so the listener outlives the component, and every unmount/remount adds another one. The cleanup must undo exactly what the effect did: `feed.delete(onPrice)`. An effect that adds something with no matching removal in its cleanup is the most common React leak.',
  })),
  await spotFix({
    slug: 'spot-stale-interval', title: 'The timer sticks at 1', lang: 'jsx', skills: ['code-reading', 'debugging', 'closures'],
    prompt: 'A session timer should count seconds. It shows `1s` after one second, and then stays at `1s` forever: after 3.5 seconds the screen reads `Elapsed: 1s`. Click the line that causes it.',
    code: code`
      import { useState, useEffect } from 'react';

      function SessionTimer() {
        const [seconds, setSeconds] = useState(0);

        useEffect(() => {
          const id = setInterval(() => {
            setSeconds(seconds + 1);
          }, 1000);
          return () => clearInterval(id);
        }, []);

        return <p>Elapsed: {seconds}s</p>;
      }
    `,
    fixed: code`
      import { useState, useEffect } from 'react';

      function SessionTimer() {
        const [seconds, setSeconds] = useState(0);

        useEffect(() => {
          const id = setInterval(() => {
            setSeconds((s) => s + 1);
          }, 1000);
          return () => clearInterval(id);
        }, []);

        return <p>Elapsed: {seconds}s</p>;
      }
    `,
    lang: 'jsx',
    check: { driver: `sim.render(<SessionTimer />);\nawait new Promise((r) => setTimeout(r, 3500));\nconsole.log(sim.text());\nsim.render(null);`, buggy: 'Elapsed: 1s', fixed: 'Elapsed: 3s' },
    hints: ['The effect runs once (`[]`). Which render\'s `seconds` does the interval callback see?', 'You can keep the deps as they are if the update does not need to read `seconds` from the closure.'],
    explanation: 'The effect ran once, during the first render, so its interval callback closed over that render\'s `seconds` (0) and keeps setting `0 + 1`. After the first tick the value is 1, every later tick sets 1 again, and React skips the identical update. The updater `setSeconds((s) => s + 1)` reads the current value instead, so the effect can keep its `[]` deps and its single interval.',
  }),
  await spotFix({
    slug: 'spot-object-deps', title: 'The report re-fetches on every keystroke', lang: 'jsx', skills: ['code-reading', 'debugging', 'react-rendering'],
    prompt: 'The sales report should fetch once per filter change. Typing three characters into the unrelated **Comment** box triggers three extra fetches: the log shows `fetch` 4 times instead of once. Click the line that causes it.',
    code: code`
      import { useState, useEffect } from 'react';

      function Report({ region }) {
        const [comment, setComment] = useState('');
        const filters = { region, year: 2026 };

        useEffect(() => {
          console.log('fetch', filters.region, filters.year);
        }, [filters]);

        return (
          <div>
            <h3>Sales: {region}</h3>
            <input placeholder="Comment" value={comment} onChange={(e) => setComment(e.target.value)} />
          </div>
        );
      }
    `,
    fixed: code`
      import { useState, useEffect } from 'react';

      function Report({ region }) {
        const [comment, setComment] = useState('');
        const filters = { region, year: 2026 };

        useEffect(() => {
          console.log('fetch', filters.region, filters.year);
        }, [filters.region, filters.year]);

        return (
          <div>
            <h3>Sales: {region}</h3>
            <input placeholder="Comment" value={comment} onChange={(e) => setComment(e.target.value)} />
          </div>
        );
      }
    `,
    lang: 'jsx',
    check: { driver: `sim.render(<Report region="EU" />);\nsim.type('Comment', 'g');\nsim.type('Comment', 'go');\nsim.type('Comment', 'goo');`, buggy: 'fetch EU 2026\nfetch EU 2026\nfetch EU 2026\nfetch EU 2026', fixed: 'fetch EU 2026' },
    hints: ['Is `filters` the same object on the next render?', 'Dependencies are compared with `Object.is`. A fresh object literal is never equal to the previous one.'],
    explanation: '`filters` is a new object on every render, so `[filters]` is "changed" on every render, and any state update (even typing a comment) re-runs the effect. Depend on the primitive values (`[filters.region, filters.year]`), or create the object with `useMemo`. Reading tip: for each item in a deps array, ask "is this created during render?".',
  }),
  await checkedQuiz({
    slug: 'quiz-effect-order', title: 'Effect and cleanup order', difficulty: 2, skills: ['code-reading', 'react-rendering'],
    reviewOf: ref('effects', 'spot-missing-cleanup'),
    prompt: 'What is the full log?' + SIM_NOTE + '\n\n' + fence(code`
      import { useState, useEffect } from 'react';

      function Channel({ name }) {
        console.log('render', name);
        useEffect(() => {
          console.log('join', name);
          return () => console.log('leave', name);
        }, [name]);
        return <p>#{name}</p>;
      }

      function App() {
        const [room, setRoom] = useState('general');
        return (
          <div>
            <button onClick={() => setRoom('random')}>Switch</button>
            <Channel name={room} />
          </div>
        );
      }

      sim.render(<App />);
      sim.click('Switch');
      sim.render(null);
    `, 'jsx'),
    run: { title: 'join / leave', lang: 'jsx', react: true, code: code`
      import { useState, useEffect } from 'react';

      function Channel({ name }) {
        console.log('render', name);
        useEffect(() => {
          console.log('join', name);
          return () => console.log('leave', name);
        }, [name]);
        return <p>#{name}</p>;
      }

      function App() {
        const [room, setRoom] = useState('general');
        return (
          <div>
            <button onClick={() => setRoom('random')}>Switch</button>
            <Channel name={room} />
          </div>
        );
      }

      sim.render(<App />);
      sim.click('Switch');
      sim.render(null);
    `, probes: { 4: ['name'] } },
    options: [
      'render general / join general / render random / leave general / join random / leave random',
      'render general / join general / leave general / render random / join random / leave random',
      'render general / join general / render random / join random / leave general / leave random',
      'render general / render random / join general / join random / leave random',
    ],
    answer: 'render general / join general / render random / leave general / join random / leave random',
    hints: ['Effects (and their cleanups) run **after** the render that caused them.', 'The old cleanup runs before the new effect body. Unmount runs the last cleanup.'],
    explanation: 'Render first, then effects. On the switch, `Channel` renders with "random"; after that commit, React runs the previous cleanup (`leave general`) and then the new effect (`join random`). Unmounting runs the final cleanup (`leave random`). Note that the cleanup sees the `name` from **its own** render, so it leaves the right room.',
  }),
  fixEx({
    slug: 'fix-missing-cleanup', title: 'Fix it in React: closed widgets keep listening', difficulty: 2, tier: 'core', language: 'jsx',
    skills: ['code-reading', 'debugging', 'event-driven'],
    prompt: 'This is the ticker from "Closed widgets keep listening", exported for real React (`Panel`, `feed` and `publish`). Fix the effect so a closed ticker leaves no listener behind, and reopening it subscribes exactly once.',
    buggy: code`
      import { useState, useEffect } from 'react';

      export const feed = new Set();
      export const publish = (price) => feed.forEach((fn) => fn(price));

      function Ticker({ symbol }) {
        const [price, setPrice] = useState(null);
        useEffect(() => {
          const onPrice = (p) => setPrice(p);
          feed.add(onPrice);
          return () => {};
        }, [symbol]);
        return <p>{symbol}: {price ?? '…'}</p>;
      }

      export function Panel() {
        const [open, setOpen] = useState(true);
        return (
          <div>
            <button onClick={() => setOpen(!open)}>Toggle</button>
            {open && <Ticker symbol="ACME" />}
          </div>
        );
      }
    `,
    fixed: code`
      import { useState, useEffect } from 'react';

      export const feed = new Set();
      export const publish = (price) => feed.forEach((fn) => fn(price));

      function Ticker({ symbol }) {
        const [price, setPrice] = useState(null);
        useEffect(() => {
          const onPrice = (p) => setPrice(p);
          feed.add(onPrice);
          return () => feed.delete(onPrice);
        }, [symbol]);
        return <p>{symbol}: {price ?? '…'}</p>;
      }

      export function Panel() {
        const [open, setOpen] = useState(true);
        return (
          <div>
            <button onClick={() => setOpen(!open)}>Toggle</button>
            {open && <Ticker symbol="ACME" />}
          </div>
        );
      }
    `,
    tests: [
      { name: 'closing removes the listener; reopening adds exactly one', code: `
        assert.equal(typeof mod.Panel, 'function', 'export Panel');
        const h = React.createElement; const { screen, fireEvent } = rtl;
        const { unmount } = rtl.render(h(mod.Panel));
        rtl.act(() => mod.publish(42));
        assert.ok(screen.getByText('ACME: 42'));
        assert.equal(mod.feed.size, 1);
        fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));
        assert.equal(mod.feed.size, 0);
        fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));
        assert.equal(mod.feed.size, 1);
        unmount();
        assert.equal(mod.feed.size, 0);` },
    ],
    hints: ['What does the effect return, and what should that function undo?'],
    explanation: 'The cleanup must undo exactly what the effect did: \`return () => feed.delete(onPrice)\`. The test counts listeners through a close, a reopen and an unmount, which is the observable symptom (review D-05 replaced the old "unmounted component" warning, which React 18 no longer prints).',
  }),
  stepsEx({
    slug: 'walk-fetch-effect', title: 'Audit a data-fetching effect', skills: ['code-reading', 'async-control-flow', 'react-rendering'],
    prompt: 'Review this effect the way you would in a pull request.\n\n' + fence(code`
      function Profile({ userId }) {
        const [user, setUser] = useState(null);
        const [error, setError] = useState(null);

        useEffect(() => {
          fetch('/api/users/' + userId)
            .then((r) => r.json())
            .then((data) => setUser(data))
            .catch((e) => setError(e.message));
        }, []);

        if (error) return <p>Error: {error}</p>;
        return user ? <h2>{user.name}</h2> : <p>Loading…</p>;
      }
    `, 'jsx'),
    steps: [
      { text: '**What does it read?** The effect reads `userId`. **Deps:** `[]`.',
        question: 'What happens when the parent changes `userId` from 1 to 2?', options: ['Nothing: it keeps showing user 1', 'It fetches user 2, then shows user 2', 'It crashes when the prop changes type', 'It fetches both users and shows the last one'], answer: 0 },
      { text: '`userId` is missing from deps, so the effect ran once with `userId = 1` and never again: the page shows the wrong user. Add `[userId]`. Now check for overlap.',
        question: 'With `[userId]` deps, what can happen if the user switches 1 → 2 quickly and user 1\'s response is slower?', options: ['User 1 overwrites user 2 on screen', 'User 2 is always shown', 'React cancels the first fetch automatically', 'Both names are shown'], answer: 0 },
      { text: 'Nothing cancels the first request, so its late response calls `setUser` with user 1 *after* user 2 loaded. The cleanup needs to ignore stale responses (an `ignore` flag or an `AbortController`).',
        question: 'Which other state is never reset when `userId` changes?', options: ['`error`, and the old `user` stays visible', 'None: both are replaced when the response arrives', 'Only `user`, which is set back to null by React', 'The fetch URL, which still points at user 1'], answer: 0 },
      { text: 'An error from user 1 stays on screen for user 2, and while user 2 loads, user 1\'s name is still shown. Reset both at the start of the effect (or key the component by `userId`). Three findings from 10 lines: missing deps, a race, and stale state.' },
    ],
    explanation: 'The three questions (what it reads, when it re-runs, what it leaves behind) find nearly every effect bug in review. Data-fetching effects fail all three more often than any other kind.',
  }),
  ...TEST_ITEMS['render-model/effects'],
  EXPLAIN_BACKS['render-model/effects'],
]);

export default module_(M, 'How React Code Runs', [renders, effects]);
