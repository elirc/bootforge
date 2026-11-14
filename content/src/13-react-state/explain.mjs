// Explain-back items for react-state (wave 15 core template, agent c06).
// One short written item per core lesson, marked core, so the lesson's derived core shrinks to keep it at five
// items. Appended to their lessons by the course file, after components.mjs.
import { writtenEx } from '../_lib.mjs';

const explain = ({ slug, title, prompt, rubric, solution, hint, explanation, skills }) =>
  writtenEx({ slug, title, prompt, rubric, solution, difficulty: 2, tier: 'core', skills, hints: [hint], explanation });

export default {
  'usestate-semantics': [
    explain({
      slug: 'explain-updater-function',
      title: 'Explain it: why the updater form',
      skills: ['closures'],
      prompt: 'In 2–3 sentences, explain why calling `setCount(count + 1)` twice in one click handler adds 1, while `setCount((c) => c + 1)` twice adds 2.',
      rubric: [
        { id: 'snapshot', label: 'Says `count` is the value from this render, a constant inside the handler, so both calls compute the same number.' },
        { id: 'queue', label: 'Explains that React queues updates and applies them after the handler, in order.' },
        { id: 'updater', label: 'Says an updater function receives the latest queued value, so each call builds on the previous one.' },
      ],
      solution:
        '`count` is a snapshot from the current render, so both `setCount(count + 1)` calls ask for the same value, say 1. React queues the updates and applies them after the handler. An updater `(c) => c + 1` is called with the latest queued value, so the second call sees 1 and returns 2.',
      hint: 'Does `count` change between the two calls inside one handler?',
      explanation:
        'State is a snapshot per render, and setters schedule rather than assign. Reach for the updater form whenever the next value depends on the previous one.',
    }),
  ],
  'immutable-updates': [
    explain({
      slug: 'explain-spread-shallow',
      title: 'Explain it: a shallow copy is not enough',
      skills: ['immutability'],
      prompt: 'In 2–3 sentences, explain why `const next = [...todos]; next[0].done = true; setTodos(next)` still mutates state, and how to toggle one todo correctly.',
      rubric: [
        { id: 'shallow', label: 'Says spread copies the array but the todo objects inside are shared with the old array.' },
        { id: 'old-changed', label: 'Explains that changing `next[0].done` therefore changes the previous state too (breaking undo, memo or comparisons).' },
        { id: 'fix', label: 'Gives the fix: map to a new array and replace only the changed todo with a new object (`{ ...t, done: !t.done }`).' },
      ],
      solution:
        'Spread makes a new array, but the todo objects in it are the same objects as before, so `next[0].done = true` also changes the old state. Anything comparing old and new, such as undo or a memoized row, sees no difference. Use `todos.map((t) => t.id === id ? { ...t, done: !t.done } : t)`.',
      hint: 'After the spread, is `next[0] === todos[0]`?',
      explanation:
        'Copy every level you change, and only those levels. Unchanged items keep their identity, which is exactly what lets memoized rows skip re-rendering.',
    }),
  ],
  reducers: [
    explain({
      slug: 'explain-reducer-contract',
      title: 'Explain it: the reducer contract',
      skills: ['reducers'],
      prompt: 'In 2–3 sentences, explain what a reducer passed to `useReducer` must do, and why it returns the same `state` for an unknown action.',
      rubric: [
        { id: 'pure', label: 'Says it is a pure function `(state, action) => nextState` that never mutates state and has no side effects.' },
        { id: 'new-on-change', label: 'Says it returns a new object when something changes.' },
        { id: 'same-ref', label: 'Explains that returning the same reference tells React nothing changed, so it can skip the re-render.' },
      ],
      solution:
        'A reducer is a pure function `(state, action) => nextState`: no mutation, no fetching, just the next value, with a new object whenever something changed. For an unknown action it returns `state` itself, the same reference, which tells React nothing changed so it can skip re-rendering.',
      hint: 'How does React decide whether the reducer changed anything?',
      explanation:
        'Purity makes reducers replayable and testable with plain data, which is why an action log can rebuild any state. Reference equality is the "nothing happened" signal.',
    }),
  ],
  'derived-state': [
    explain({
      slug: 'explain-dont-mirror-props',
      title: 'Explain it: do not copy props into state',
      skills: ['data-transformation'],
      prompt: 'In 2–3 sentences, explain what goes wrong with `const [visible, setVisible] = useState(items.filter(matches))`, and what to write instead.',
      rubric: [
        { id: 'initial-only', label: 'Says the initial value is used only on the first render, so later changes to `items` or the query are ignored.' },
        { id: 'stale', label: 'Names the symptom: the list goes stale or needs an extra effect to keep in sync.' },
        { id: 'derive', label: 'Says to compute `visible` during render (optionally with useMemo when it is expensive).' },
      ],
      solution:
        "`useState` uses its argument only on the first render, so when `items` or the query change, `visible` keeps the old list. Syncing it with an effect adds an extra render and new bugs. Compute `const visible = items.filter(matches)` during render, with `useMemo` only if it is measurably slow.",
      hint: 'When does React read the argument of `useState`?',
      explanation:
        'If a value can be computed from props and state, it is not state. Derivation removes a whole class of "the screen did not update" bugs.',
    }),
  ],
  'effects-thinking': [
    explain({
      slug: 'explain-effect-or-handler',
      title: 'Explain it: effect or event handler?',
      skills: ['event-driven'],
      prompt: 'In 2–3 sentences, explain why "send the order when the user clicks Pay" belongs in the click handler and not in a `useEffect`, and what effects are for.',
      rubric: [
        { id: 'cause', label: 'Says the order is caused by a specific user action, so it runs where that action is handled.' },
        { id: 'effect-risk', label: 'Explains that an effect runs after renders whenever deps change (and twice in StrictMode dev), so it could send twice or at the wrong time.' },
        { id: 'effect-purpose', label: 'Says effects synchronize with something outside React (subscriptions, timers, document title) based on the current state.' },
      ],
      solution:
        'Paying is caused by one click, so the request belongs in the click handler, which runs exactly once per click. An effect runs after rendering whenever its dependencies change, and twice in StrictMode development, so an order sent from one can go out twice or at the wrong time. Effects are for keeping something outside React in sync with state.',
      hint: 'Is the order caused by a click, or by the component showing some state?',
      explanation:
        'Ask "why does this code run?" If the answer is "because the user did X", it goes in X\'s handler. If it is "because the screen shows Y", it may be an effect.',
    }),
  ],
  'cleanup-and-lifecycle': [
    explain({
      slug: 'explain-cleanup-timing',
      title: 'Explain it: when cleanup runs',
      skills: ['event-driven'],
      prompt: 'In 2–3 sentences, explain when React runs an effect\'s cleanup function, and what leaks if a chat-room subscription effect has none.',
      rubric: [
        { id: 'before-rerun', label: 'Says cleanup runs before the effect runs again with new dependencies.' },
        { id: 'unmount', label: 'Says cleanup also runs when the component unmounts.' },
        { id: 'leak', label: 'Explains that without it the old subscription stays open, so messages from the previous room keep arriving or handlers pile up.' },
      ],
      solution:
        'React runs the cleanup before re-running the effect with new dependencies, and once more when the component unmounts. Without a cleanup, switching from room A to room B leaves the A subscription open: its messages keep arriving and each switch adds another listener.',
      hint: 'What happens to the room A subscription when roomId becomes B?',
      explanation:
        'Every setup needs a matching teardown. Pairing them in one effect is what keeps subscriptions, timers and listeners from outliving the screen that needed them.',
    }),
  ],
  'fetch-lifecycle': [
    explain({
      slug: 'explain-stale-response',
      title: 'Explain it: the stale response race',
      skills: ['async-control-flow'],
      prompt: 'In 2–3 sentences, explain how a profile page can show the wrong user after quickly switching from user 1 to user 2, and how the `ignore` flag in the effect cleanup prevents it.',
      rubric: [
        { id: 'race', label: 'Says two requests are in flight and the one for user 1 can finish after the one for user 2.' },
        { id: 'overwrite', label: 'Explains that the late response calls setState and overwrites user 2 with user 1\'s data.' },
        { id: 'ignore', label: 'Says the cleanup sets `ignore = true` for the old effect, so its response is dropped when it arrives.' },
      ],
      solution:
        'Switching users starts a second request while the first is still running, and the user 1 response can arrive last. Without a guard it calls setState and replaces user 2 on screen. The cleanup of the old effect sets its own `ignore = true`, so when that late response arrives, it is dropped.',
      hint: 'Which response arrives last, and what does it do when it lands?',
      explanation:
        'Network order is not request order. Each effect run owns its own flag, which is why the fix is local and needs no shared "latest id" variable.',
    }),
  ],
  'lifting-state': [
    explain({
      slug: 'explain-lift-state',
      title: 'Explain it: lifting state up',
      skills: ['react-rendering'],
      prompt: 'In 2–3 sentences, explain why two inputs that must stay in sync (Celsius and Fahrenheit) need their state in a common parent, and how each input changes it.',
      rubric: [
        { id: 'one-source', label: 'Says one value must have one owner; two separate states would drift apart.' },
        { id: 'parent', label: 'Says the closest common parent holds the state and passes values down as props.' },
        { id: 'callbacks', label: 'Explains that children report changes up through callback props, and the parent recomputes both values.' },
      ],
      solution:
        'If each input kept its own state, changing one would not update the other. The closest common parent owns one value, passes each input its displayed value as a prop, and gives each an `onChange` callback; the parent updates its state and both inputs re-render from it.',
      hint: 'Which component can see both inputs?',
      explanation:
        'Data flows down, events flow up. Lift state only as far as the closest component that needs it, so the rest of the tree stays simple.',
    }),
  ],
};
