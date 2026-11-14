// Round 2 reinforcement pass for react-fundamentals (agent c06): retrieval openers (owner rule), warm-up items
// mapped to the arrays-objects key ideas, and one new-format core item per module (a review and a trace).
// Applied to the built course spec by the course file, after the real-component and explain-back maps.
import { quiz, outputEx, reviewEx, traceStateEx, retrieve, code } from '../_lib.mjs';

/** Warm-up items keep their derived tiers; they only name the prerequisite idea they retrieve. */
const WARMUP = {
  'output-reference-vs-copy': 'arrays-objects/objects/shallow-copy-trap',
  'output-filter-map-chain': 'arrays-objects/arrays/small-pipelines',
  'quiz-non-mutating': 'arrays-objects/arrays/mutating-vs-copying',
  'rename-user': 'arrays-objects/data-shaping/immutable-update-recipes',
  'remove-by-id': 'arrays-objects/data-shaping/immutable-update-recipes',
  'names-of-adults': 'arrays-objects/arrays/small-pipelines',
  'index-by-id': 'arrays-objects/data-shaping/index-by-id',
};

/** Retrieval openers: placed first in their lesson (optional items, labelled "Retrieve:"). */
const OPENERS = {
  'components-and-props': [
    retrieve('functions-deep/applied-patterns/pure-core', quiz({
      slug: 'quiz-retrieve-pure',
      title: 'Which function is pure?',
      prompt: 'Course 3 defined a pure function: same input, same output, no side effects. Which of these is pure?',
      options: [
        '`(items) => items.reduce((sum, i) => sum + i.price, 0)`',
        '`(items) => { items.sort((a, b) => a.price - b.price); return items[0]; }`',
        '`(item) => { console.log(item.id); return item.price * 2; }`',
        '`(item) => ({ ...item, seenAt: Date.now() })`',
      ],
      answer: 0,
      skills: ['functional-programming'],
      hints: ['Look for anything that changes an argument, writes output, or reads the clock.'],
      explanation:
        'Only the `reduce` total reads its input and returns a value. The `sort` version reorders the caller\'s array, the `console.log` version writes output, and `Date.now()` gives a different answer on every call. A component is held to the same rule: same props, same tree, and props are never changed.',
    })),
  ],
  'rendering-lists': [
    retrieve('arrays-objects/data-shaping/immutable-update-recipes', outputEx({
      slug: 'output-retrieve-sort-copy',
      title: 'Sort a copy, update one row',
      code: code`
        const rows = [{ id: 1, name: 'Cy' }, { id: 2, name: 'Ada' }];
        const sorted = [...rows].sort((a, b) => a.name.localeCompare(b.name));
        const renamed = rows.map((r) => (r.id === 1 ? { ...r, name: 'Cyd' } : r));
        console.log(rows[0].name, sorted[0].name, renamed[0].name);
        console.log(renamed[1] === rows[1], sorted === rows);
      `,
      skills: ['immutability'],
      hints: ['The spread copies the array before `sort` reorders it.', '`map` returns the untouched row itself.'],
      explanation:
        '`[...rows].sort(...)` sorts a copy, so `rows` still starts with Cy while `sorted` starts with Ada. `map` builds a new object only for the row that changes and returns the other row as it was, so `renamed[1] === rows[1]` is `true`. A sorted or filtered list on screen is built the same way: from a copy, never by reordering the state array.',
    })),
  ],
  'events-and-updates': [
    retrieve('arrays-objects/data-shaping/immutable-update-recipes', quiz({
      slug: 'quiz-retrieve-recipes',
      title: 'Which recipe toggles one todo?',
      prompt: 'From course 2: which expression returns a new `todos` array with todo `id` toggled and leaves `todos` and its objects unchanged?',
      options: [
        '`todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t))`',
        '`todos.map((t) => { if (t.id === id) t.done = !t.done; return t; })`',
        '`[...todos].forEach((t) => { if (t.id === id) t.done = !t.done; })`',
        '`Object.assign([], todos).filter((t) => t.id === id)`',
      ],
      answer: 0,
      skills: ['immutability'],
      hints: ['A new array is not enough if an object inside it is changed in place.'],
      explanation:
        'Only the first builds a new array and a new object for the matching todo. The second returns a new array but flips `done` on the shared object, so the old state changes too. `forEach` returns `undefined`, and `filter` keeps only the matching todo instead of toggling it.',
    })),
  ],
};

/** Prepended to the lesson text: the two-sentence recap that links the owner lesson. */
const RECAP = {
  'components-and-props':
    '> **Retrieve from course 3.** A pure function returns the same output for the same input and changes nothing outside itself ([Pure functions](/lesson/functions-deep/applied-patterns/pure-functions)). A component is held to that rule, with props as its input.',
  'rendering-lists':
    '> **Retrieve from course 2.** Sorting and filtering for display work on a copy, and changing one row maps to a new object for that row only ([Immutability patterns](/lesson/arrays-objects/data-shaping/immutability-patterns)). This lesson adds what React needs on top: a stable key per row.',
  'events-and-updates':
    '> **Retrieve from course 2.** The update recipes (add with spread, remove with `filter`, change one item with `map`, copy every nested level you change) are taught in [Immutability patterns](/lesson/arrays-objects/data-shaping/immutability-patterns). This lesson adds the React angle: the same reference means no re-render.',
};

const reviewTaskList = reviewEx({
  slug: 'review-task-list-pr',
  title: 'Review: a task list that also shows an unread badge',
  prompt: 'A teammate added an unread badge and moved the loading message into the list. Flag every line that renders the wrong thing and tag it.',
  lang: 'jsx',
  before: code`
    export function TaskList({ tasks, loading, error }) {
      if (loading) return <p role="status">Loading...</p>;
      if (error) return <p role="alert">{error}</p>;
      if (tasks.length === 0) return <p>No tasks yet.</p>;
      return (
        <ul>
          {tasks.map((t) => <li key={t.id}>{t.title}</li>)}
        </ul>
      );
    }
  `,
  after: code`
    export function TaskList({ tasks, loading, error, unread }) {
      if (error) return <p role="alert">{error}</p>;
      return (
        <section>
          {loading && <p role="status">Loading...</p>}
          {unread && <span className="badge">{unread} new</span>}
          <ul>
            {tasks.map((t, i) => <li key={i}>{t.title}</li>)}
          </ul>
          {tasks.length === 0 ? <p>No tasks yet.</p> : null}
        </section>
      );
    }
  `,
  issues: [
    { match: '{unread &&', category: 'bug', note: 'With `unread = 0`, `0 && ...` is `0`, and React renders the number: a stray "0" in the header. Use `unread > 0 && ...`.' },
    { match: 'key={i}', category: 'bug', note: 'Index keys tie row state to positions: after a delete or a reorder, the wrong row keeps its input or focus. Use `t.id`.' },
    { match: 'tasks.length === 0 ?', category: 'bug', note: 'While loading, `tasks` is still empty, so "No tasks yet." shows next to "Loading...". The old early returns made the states exclusive; keep them.' },
  ],
  tier: 'core',
  skills: ['react-rendering'],
  explanation:
    'Each branch of a component should render exactly one state. `&&` with a number leaks `0` into the page, index keys break row identity, and mixing the loading and empty states shows both at once. Early returns (or one `status` value) keep the states apart.',
});

const traceSameReference = await traceStateEx({
  slug: 'trace-same-reference',
  title: 'Trace it: mutate, then set state',
  prompt: 'This `setState` skips the update when the new value is the same object, as React does (it compares with `Object.is`). Work out each checkpoint. Type values as JavaScript literals: `0`, `true`.',
  code: code`
    let state = { todos: [{ id: 1, done: false }] };
    let renders = 0;
    function setState(next) {
      if (Object.is(next, state)) return;
      state = next;
      renders += 1;
    }
    state.todos[0].done = true;
    setState(state);
    console.log(renders, state.todos[0].done);
    setState({ ...state, todos: state.todos.map((t) => ({ ...t, done: false })) });
    console.log(renders, state.todos[0].done);
  `,
  probes: { 4: ['Object.is(next, state)'], 10: ['renders', 'state.todos[0].done'], 12: ['renders', 'state.todos[0].done'] },
  ask: [{ line: 4, visit: 1 }, { line: 10 }, { line: 4, visit: 2 }, { line: 12 }],
  tier: 'core',
  skills: ['immutability', 'react-rendering'],
  explanation:
    'The mutation changes the data but not the reference, so the first `setState(state)` bails out: `renders` stays 0 while the data already says `done: true`. The screen would still show the old value. The second call passes a new object, so it is a real update.',
});

const ADDED = {
  'conditional-rendering': [reviewTaskList],
  'events-and-updates': [traceSameReference],
};

export function applyR2(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    if (l.id === 'warmup-bridge') for (const ex of l.exercises) {
      if (WARMUP[ex.id]) { ex.retrieves = WARMUP[ex.id]; used.add(`w:${ex.id}`); }
    }
    if (RECAP[l.id]) { l.explanation = `${RECAP[l.id]}\n${l.explanation}`; used.add(`r:${l.id}`); }
    if (OPENERS[l.id]) { l.exercises = [...OPENERS[l.id], ...l.exercises]; used.add(`o:${l.id}`); }
    if (ADDED[l.id]) { l.exercises = [...l.exercises, ...ADDED[l.id]]; used.add(`a:${l.id}`); }
  }
  const expected = [...Object.keys(WARMUP).map((k) => `w:${k}`), ...Object.keys(RECAP).map((k) => `r:${k}`), ...Object.keys(OPENERS).map((k) => `o:${k}`), ...Object.keys(ADDED).map((k) => `a:${k}`)];
  const missing = expected.filter((k) => !used.has(k));
  if (missing.length) throw new Error(`react-fundamentals r2: unknown targets ${missing.join(', ')}`);
  return course;
}
