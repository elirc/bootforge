import { writtenEx } from '../_lib.mjs';

// Wave 15 core shape for Reading React (c19b): one explain-back per core lesson. Each states one of the lesson's
// key ideas (content/key-ideas/read-react.json) and puts its "why" in the rubric. Model answers are 200-350 characters.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills: ['code-reading', ...skills], starter: '', difficulty: 2, tier: 'core' });

export const EXPLAIN_BACKS = {
  'render-model/renders-and-state': explain({
    slug: 'explain-snapshot', title: 'Explain: state is a snapshot',
    prompt: 'In 2–3 sentences, explain why `console.log(items.length)` right after `setItems(...)` prints the old length, and why `setUp(up + 1)` twice adds only one.',
    solution: 'Each render is a fresh call with its own state values; a setter asks React for another render but does not change the variable this render holds. Both setUp(up + 1) calls read the same snapshot, so both set 1. The updater form setUp((u) => u + 1) receives the pending value, so it adds two.',
    rubric: [
      { id: 'snapshot', label: 'Says state is a per-render snapshot that a setter does not change in place.' },
      { id: 'updater', label: 'Explains that the updater form reads the pending value.' },
      { id: 'why-reading', label: 'Says why it matters when reading: handlers see the state of the render that created them.' },
    ],
    hints: ['Which render created the click handler?'],
    explanation: 'Almost every "React shows the wrong value" bug in this course comes back to the snapshot rule. Saying it in your own words is the fastest check that you can apply it while reading.',
    skills: ['react-rendering'],
  }),
  'render-model/effects': explain({
    slug: 'explain-effect-questions', title: 'Explain: the three questions for an effect',
    prompt: 'In 2–3 sentences, explain the three questions you ask when you read a `useEffect`, and why a missing cleanup is a bug even when the screen looks right.',
    solution: 'What does it read (every value it uses belongs in deps, or it sees stale values), when does it re-run (objects created during render re-run it every time), and what does it leave behind. A subscription or timer without a cleanup outlives the component: it leaks, and every remount adds another.',
    rubric: [
      { id: 'reads-deps', label: 'Names deps: every value the effect reads, or it goes stale.' },
      { id: 'reruns', label: 'Names re-runs caused by objects or functions created during render.' },
      { id: 'why-cleanup', label: 'Explains that without cleanup, listeners or timers outlive the component and pile up.' },
    ],
    hints: ['What happens to a listener when the component that added it unmounts?'],
    explanation: 'The three questions turn effect review into a checklist. The cleanup question matters most because its failures are invisible on screen.',
    skills: ['react-rendering'],
  }),
  'crud-ui/data-hooks': explain({
    slug: 'explain-fetch-hook', title: 'Explain: reading a data-fetching hook',
    prompt: 'In 2–3 sentences, explain the four things you check in a `useResource(load, id)` hook, and why the race guard is needed even when requests are fast.',
    solution: 'Deps include the id and the loader; each run resets to loading; a cleanup flag or AbortController drops responses from cleaned-up runs; and retry still works after the first use. Without the guard, a slow response for the old id can arrive last and overwrite the new one, so the screen shows the wrong record.',
    rubric: [
      { id: 'four-checks', label: 'Names deps, reset to loading, race guard and a working retry.' },
      { id: 'race', label: 'Explains how a slower older response can overwrite a newer one.' },
      { id: 'why-wrong-record', label: 'Says the cost: the page shows data for the wrong id.' },
    ],
    hints: ['Open project 1 (slow), then project 2 (fast). Which response arrives last?'],
    explanation: 'Libraries like React Query implement these four checks for you. Being able to name them is how you review a hand-written hook, or understand what the library is protecting.',
    skills: ['react-rendering', 'async-control-flow'],
  }),
  'crud-ui/edit-forms': explain({
    slug: 'explain-edit-form', title: 'Explain: draft, dirty state and submit',
    prompt: 'In 2–3 sentences, explain how an edit form keeps its draft, how it decides it is dirty, and why validation must check the same value the form sends.',
    solution: 'The draft is a copy of the record, and each change merges one field into it. Dirty compares the draft with the record in one type, since inputs hold strings. The submit validates the trimmed, parsed values it will send; checking the raw value lets "   " pass and then be saved as an empty title.',
    rubric: [
      { id: 'merge', label: 'Says each change merges one field into the draft (spread the previous draft).' },
      { id: 'same-type', label: 'Says the dirty check compares in one type (string input vs number record).' },
      { id: 'why-same-value', label: 'Explains that validating a different value than the one sent lets bad data through.' },
    ],
    hints: ['What is `"3" !== 3`?', 'Which value does the payload contain: `draft.title` or `draft.title.trim()`?'],
    explanation: 'Every edit-form bug in the hunts sat where the draft and the record meet. These three rules cover that seam.',
    skills: ['forms'],
  }),
  'crud-ui/list-screens': explain({
    slug: 'explain-optimistic-list', title: 'Explain: derived lists and optimistic rollback',
    prompt: 'In 2–3 sentences, explain why a list screen derives its visible rows during render, and how an optimistic toggle should roll back when the request fails.',
    solution: 'Visible rows, page count and the page slice are recomputed from tasks, filter and page each render, so they never go stale, and the page is reset when a filter shrinks the list. The rollback flips only this task with a functional update; restoring a snapshot would also undo changes made while the request was in flight.',
    rubric: [
      { id: 'derive', label: 'Says visible rows and pages are derived during render (and the page reset on filter change).' },
      { id: 'functional-rollback', label: 'Says the rollback uses a functional update that reverses only this change.' },
      { id: 'why-snapshot', label: 'Explains that restoring a snapshot undoes unrelated changes made in the meantime.' },
    ],
    hints: ['What else could the user have done while the request was in flight?'],
    explanation: 'Optimistic UIs are where state from two moments meets. Reading the rollback for "which state does it undo?" is the review question that catches the bug.',
    skills: ['state-management'],
  }),
  'crud-search/search-url': explain({
    slug: 'explain-search-url', title: 'Explain: debounce and URL state',
    prompt: 'In 2–3 sentences, explain how a debounced search keeps its query in the URL, and why the URL must be read first and written only when it changes.',
    solution: 'The box starts from the URL\'s q, so shared links work. The text is normalized and debounced (each change clears the previous timer), and an effect writes the query back while keeping other params. It navigates only when the URL differs, or every render pushes a duplicate history entry and Back breaks.',
    rubric: [
      { id: 'read-first', label: 'Says the initial query comes from the URL.' },
      { id: 'debounce', label: 'Says the debounce clears the previous timer so quick typing is one update.' },
      { id: 'why-guard', label: 'Explains that writing an unchanged URL pushes duplicate history entries (or loops).' },
    ],
    hints: ['What happens to a shared link `?q=ink` if the box starts empty?'],
    explanation: 'URL state has two directions, in on mount and out on change, and each direction has its own classic bug.',
    skills: ['react-rendering'],
  }),
  'identity/keys': explain({
    slug: 'explain-keys', title: 'Explain: keys and component identity',
    prompt: 'In 2–3 sentences, explain what a key decides in a list, what goes wrong with `key={index}` when a row is removed, and when changing a key on purpose is useful.',
    solution: 'React matches each element to a component instance by key, and the instance carries its state. With index keys the state follows the position, so removing the first row hands each draft to the next item. Changing a key on purpose, such as key={doc.id} on an editor, remounts it with fresh state.',
    rubric: [
      { id: 'instance', label: 'Says the key decides which instance (and so which state) renders an item.' },
      { id: 'why-index', label: 'Explains that index keys move state to the wrong item after a removal or reorder.' },
      { id: 'reset', label: 'Names changing a key on purpose to reset a subtree.' },
    ],
    hints: ['Which instance holds the draft "late" before and after INV-1 is deleted?'],
    explanation: 'Keys are invisible in the UI and decisive for state. Knowing what they decide lets you predict exactly where a draft or a toggle will end up.',
    skills: ['react-rendering'],
  }),
  'identity/checkout-hunt': explain({
    slug: 'explain-form-hunt', title: 'Explain: hunting bugs in a form',
    prompt: 'In 2–3 sentences, explain how you read a form with several state slots, an error effect and an async submit, and why the submit\'s failure path deserves its own trace.',
    solution: 'For each piece of state, I ask who writes it and what reads it, so two writers of one errors object must merge, and memoized values must list everything they read. Then I trace the submit three ways: invalid, success and rejection. The rejection path is often unhandled and leaves the form stuck in submitting.',
    rubric: [
      { id: 'writers', label: 'Says to find every writer of each state slot (and merge shared objects).' },
      { id: 'three-paths', label: 'Names tracing the submit for invalid input, success and rejection.' },
      { id: 'why-failure', label: 'Explains that the rejection path is usually unhandled and leaves the form stuck.' },
    ],
    hints: ['What happens to `submitting` if `onSubmit` rejects?'],
    explanation: 'Form bugs appear only in specific sequences, so clicking around rarely finds them. Reading for writers and paths does.',
    skills: ['forms'],
  }),
};
