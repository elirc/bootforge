import { lesson, module_, quiz, matchEx, stepsEx, writtenEx, retrieve, code } from '../_lib.mjs';
import { hunt, huntFix, checkedQuiz, traceViz, annotateViz, fence } from '../_reading.mjs';
import { TWINS } from './twins.mjs';
import { TEST_ITEMS } from './tests.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

const C = 'read-react';
const M = 'crud-ui';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;
const SIM_NOTE = '\n\n*The last lines drive the simulated render: `sim.click("x")` is "the user clicks x", and `await wait(ms)` lets simulated time pass.*';

// ---------------------------------------------------------------- lesson: data hooks
const RESOURCE = code`
  import { useState, useEffect, useCallback } from 'react';

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const api = {
    calls: 0,
    async getProject(id) {
      api.calls++;
      await sleep(id === 1 ? 300 : 100);
      if (id === 404) throw new Error('Project not found');
      return { id, name: 'Project ' + id };
    },
  };

  function useResource(load, id) {
    const [state, setState] = useState({ status: 'loading', data: null, error: null });
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
      let ignore = false;
      setState({ status: 'loading', data: null, error: null });
      load(id)
        .then((data) => {
          if (!ignore) setState({ status: 'ready', data, error: null });
        })
        .catch((err) => {
          if (!ignore) setState({ status: 'error', data: null, error: err.message });
        });
      return () => {
        ignore = true;
      };
    }, [load, id, attempt]);
    const retry = useCallback(() => setAttempt((n) => n + 1), []);
    return { ...state, retry };
  }

  function ProjectHeader({ id }) {
    const { status, data, error, retry } = useResource(api.getProject, id);
    if (status === 'loading') return <p>Loading…</p>;
    if (status === 'error') return <p>{error} <button onClick={retry}>Retry</button></p>;
    return <h1>{data.name}</h1>;
  }

  function App() {
    const [id, setId] = useState(1);
    return (
      <main>
        <button onClick={() => setId(2)}>Open 2</button>
        <button onClick={() => setId(404)}>Open missing</button>
        <ProjectHeader id={id} />
      </main>
    );
  }
`;
const RES_PRELUDE = `const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const screen = () => console.log(sim.text().replace('Open 2Open missing', ''));`;

const hooksMd = `
## The data-fetching hook every CRUD screen has

> **Recap** from [The fetch lifecycle](/lesson/react-state/effects-and-data/fetch-lifecycle): a fetch is a status (loading, success, error), and an effect must ignore or abort responses from runs it has cleaned up. This lesson reads one such hook line by line and hunts for the guard, the dep or the retry that is missing.

Before React Query or SWR, and still inside them, there is a hook shaped like \`useResource(load, id)\`: an effect that loads something when \`id\` changes and stores \`{ status, data, error }\`. Detail pages, edit forms and dashboards all depend on one. Reading one well means checking four things:

1. **Deps:** the effect re-runs when the **id** (and the loader) change.
2. **Reset:** each run first goes back to \`loading\`, so stale data and errors from the previous id disappear.
3. **Race guard:** a cleanup flag (or an \`AbortController\`) so a slow, **older** response can't overwrite a newer one.
4. **Retry:** a way to run the effect again, built so it keeps working after the first use.

### Worked example

${annotateViz({
  title: 'useResource.jsx',
  lang: 'jsx',
  code: RESOURCE,
  regions: [
    { lines: [3, 12], kind: 'io', label: 'Fake API', note: 'Project 1 is slow (300 ms), others 100 ms; id 404 fails.' },
    { lines: [15, 16], kind: 'state', label: 'One state object', note: '`status`, `data` and `error` change together, so impossible mixes are avoided.' },
    { lines: [17, 30], kind: 'flow', label: 'The effect', note: 'Reset to loading, load, and ignore the result if this run has been cleaned up.' },
    { lines: [30, 30], kind: 'risk', label: 'Deps', note: '`attempt` is in the deps, so bumping it re-runs the effect: that is how retry works.' },
    { lines: [31, 31], kind: 'flow', label: 'Stable retry', note: 'Updater form, so the empty deps array is safe.' },
  ],
})}

${await traceViz({
  title: 'Open 2 while the slow project 1 is still loading',
  lang: 'jsx',
  react: true,
  code: RESOURCE + '\n\n' + RES_PRELUDE + "\nsim.render(<App />);\nsim.click('Open 2');\nawait wait(400);\nscreen();\nsim.render(null);",
  probes: { 18: ['id'], 22: ['ignore', 'data.name'], 28: [] },
  notes: {
    18: ['Mount: start loading project 1 (300 ms).', 'The id changed to 2, so a new run starts.'],
    28: ['The cleanup of the project-1 run sets **its** `ignore` flag.', 'Unmount.'],
    22: ['t=100: project 2 arrives; its run is current.', 't=300: project 1 finally arrives, but its run was cleaned up (`ignore` is true), so it is dropped.'],
  },
})}

### Common mistakes

- No race guard: the slowest response wins, not the latest.
- \`id\` missing from the deps: the page keeps showing the first record.
- A \`retry\` that captured the state from its first render.
- An inline loader (\`useResource((id) => api.get(id), id)\`): a new function every render, so the effect runs every render.
`;

// Decoys (D-02): harmless edits, a different set per hunt variant, so a hunt can't be solved by diffing.
const RESOURCE_DECOYS = [
  { from: "const [state, setState] = useState({ status: 'loading', data: null, error: null });\n  const [attempt, setAttempt] = useState(0);", to: "const [attempt, setAttempt] = useState(0);\n  const [state, setState] = useState({ status: 'loading', data: null, error: null });" },
  { from: 'return { ...state, retry };', to: 'return { retry, ...state };' },
  { from: 'await sleep(id === 1 ? 300 : 100);', to: 'await sleep(id !== 1 ? 100 : 300);' },
  { rename: ['ignore', 'stale'] },
];

const resourceHunts = await hunt(RESOURCE, { lang: 'jsx', prelude: RES_PRELUDE, skills: ['async-control-flow', 'react-rendering'], decoys: RESOURCE_DECOYS }, [
  { slug: 'spot-no-ignore', title: 'The wrong project title',
    from: "if (!ignore) setState({ status: 'ready'", to: "setState({ status: 'ready'",
    prompt: 'A user opens project 1, then quickly clicks **Open 2**. After a moment, the header reads **Project 1** while the URL says 2. Click the line that causes it.' + SIM_NOTE,
    driver: "sim.render(<App />);\nsim.click('Open 2');\nawait wait(400);\nscreen();\nsim.render(null);", buggy: 'Project 1', fixed: 'Project 2',
    hints: ['Both requests are in flight. Which one finishes last?', 'The error branch has a guard. Does the success branch?'],
    explanation: 'The slow project-1 response arrives after project 2 and overwrites it, because the success handler doesn\'t check whether its run is still current. The cleanup sets `ignore`, but only the error path reads it. Every path that sets state after an `await` needs the same guard.' },
  { slug: 'spot-missing-id-dep', title: 'Open 2 shows project 1 forever',
    from: '}, [load, id, attempt]);', to: '}, [load, attempt]);',
    prompt: 'After the header has loaded project 1, clicking **Open 2** does nothing: no loading state, and still "Project 1". Click the line that causes it.' + SIM_NOTE,
    driver: "sim.render(<App />);\nawait wait(400);\nsim.click('Open 2');\nawait wait(400);\nscreen();\nconsole.log(api.calls);\nsim.render(null);", buggy: 'Project 1\n1', fixed: 'Project 2\n2',
    hints: ['When does the effect re-run? Which value that it reads is not listed?'],
    explanation: 'The effect reads `id` but doesn\'t list it, so changing the id never re-runs it, and only one request is ever made. React\'s lint rule `react-hooks/exhaustive-deps` flags this. When you review an effect, read its body for every outer value and compare that list with the deps.' },
  { slug: 'spot-stale-retry', title: 'Retry works only once',
    from: 'const retry = useCallback(() => setAttempt((n) => n + 1), []);', to: 'const retry = useCallback(() => setAttempt(attempt + 1), []);',
    prompt: 'On the "Project not found" error, the first **Retry** click sends a request, but further clicks do nothing (the request count stays at 3). Click the line that causes it.' + SIM_NOTE,
    driver: "sim.render(<App />);\nawait wait(400);\nsim.click('Open missing');\nawait wait(200);\nsim.click('Retry');\nawait wait(200);\nsim.click('Retry');\nawait wait(200);\nscreen();\nconsole.log(api.calls);\nsim.render(null);", buggy: 'Project not found Retry\n3', fixed: 'Project not found Retry\n4',
    hints: ['`useCallback(fn, [])` keeps the first `fn` forever. What is `attempt` inside it?'],
    explanation: 'The memoized callback captured `attempt` from the first render (0), so every click sets it to 1. After the first click it already *is* 1, and React skips the identical update. The updater form `setAttempt((n) => n + 1)` reads the current value, so empty deps are safe.' },
]);

const resourceHunt = Object.fromEntries(resourceHunts.map((e) => [e.id, e]));

const hooks = lesson('data-hooks', 'Reading Data-Fetching Hooks', hooksMd, [
  retrieve('read-js/async-order/async-bug-shapes', resourceHunt['spot-no-ignore']),
  resourceHunt['spot-missing-id-dep'],
  resourceHunt['spot-stale-retry'],
  huntFix(resourceHunts, 'spot-no-ignore', TWINS['spot-no-ignore']),
  ...TEST_ITEMS['crud-ui/data-hooks'],
  await checkedQuiz({
    slug: 'quiz-resource-timeline', title: 'What does the user see, and when?', difficulty: 2, skills: ['code-reading', 'react-rendering', 'async-control-flow'],
    prompt: 'Using the lesson\'s `App`, the user opens a missing project, then project 2. What is on screen at each of the logged moments? (The button labels are stripped.)' + SIM_NOTE + '\n\n' + fence(code`
      sim.render(<App />);
      sim.click('Open missing');
      screen();
      await wait(150);
      screen();
      sim.click('Open 2');
      screen();
      await wait(150);
      screen();
    `, 'jsx'),
    run: { title: 'four snapshots', lang: 'jsx', react: true, code: RESOURCE + '\n\n' + RES_PRELUDE + "\nsim.render(<App />);\nsim.click('Open missing');\nscreen();\nawait wait(150);\nscreen();\nsim.click('Open 2');\nscreen();\nawait wait(150);\nscreen();\nsim.render(null);", probes: { 18: ['id'] } },
    options: ['Loading… / Project not found Retry / Loading… / Project 2', 'Loading… / Project not found Retry / Project not found Retry / Project 2', 'Project 1 / Project not found Retry / Loading… / Project 2', 'Loading… / Loading… / Loading… / Project 2'],
    answer: 'Loading… / Project not found Retry / Loading… / Project 2',
    hints: ['The effect resets the state to loading at the start of every run.'],
    explanation: 'Opening the missing project resets the state to loading straight away. After 100 ms the error arrives. Opening project 2 runs the effect again, which **resets** to loading, so the old error disappears immediately instead of lingering. Then project 2 arrives. The reset line is what keeps the screen from mixing two requests\' states.',
  }),
  retrieve('react-state/effects-and-data/fetch-status-and-races', matchEx({
    slug: 'match-fetch-hook-lines', title: 'What each line protects against', skills: ['code-reading', 'react-rendering'],
    prompt: 'Match each part of `useResource` to the bug it prevents.',
    pairs: [
      ['`if (!ignore) setState(...)`', 'A slow old response overwriting a new one'],
      ['`setState({ status: "loading", ... })` at the start', 'The previous record\'s error staying on screen'],
      ['`id` in the deps', 'Showing the first record forever'],
      ['`setAttempt((n) => n + 1)`', 'A retry button that only works once'],
      ['`return () => { ignore = true; }`', 'Setting state after unmount'],
    ],
    explanation: 'Five lines, five classic bugs. If you can say what each line is for, you can review any fetching hook (or understand what a library like React Query does for you).',
  })),
  EXPLAIN_BACKS['crud-ui/data-hooks'],
]);

// ---------------------------------------------------------------- lesson: edit forms
const FORM = code`
  import { useState } from 'react';

  function EditTaskForm({ task, onSave }) {
    const [draft, setDraft] = useState({ title: task.title, notes: task.notes, estimate: String(task.estimate) });
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    const dirty = draft.title !== task.title || draft.notes !== task.notes || Number(draft.estimate) !== task.estimate;
    const update = (field) => (e) => setDraft((d) => ({ ...d, [field]: e.target.value }));

    async function submit(e) {
      e.preventDefault();
      const estimate = Number(draft.estimate);
      if (!draft.title.trim()) return setError('Title is required');
      if (!Number.isInteger(estimate) || estimate < 0) return setError('Estimate must be a whole number');
      setError('');
      setSaving(true);
      try {
        await onSave({ ...task, title: draft.title.trim(), notes: draft.notes, estimate });
      } catch (err) {
        setError('Could not save: ' + err.message);
      } finally {
        setSaving(false);
      }
    }

    return (
      <form aria-label="edit" onSubmit={submit}>
        <input name="title" value={draft.title} onChange={update('title')} />
        <textarea name="notes" value={draft.notes} onChange={update('notes')} />
        <input name="estimate" value={draft.estimate} onChange={update('estimate')} />
        {dirty && <p>Unsaved changes</p>}
        {error && <p role="alert">{error}</p>}
        <button disabled={saving || !dirty}>{saving ? 'Saving…' : 'Save'}</button>
      </form>
    );
  }
`;
const FORM_PRELUDE = `const task = { id: 1, title: 'Write docs', notes: 'API section', estimate: 3 };
const saved = [];
const onSave = async (t) => { saved.push(t); };
const screen = () => console.log(sim.text());`;

const formsMd = `
## Edit forms: a draft, a diff and a submit

> **Recap** from [Native validation](/lesson/forms-ux/validation/native-validation) and [Rule combinators](/lesson/forms-ux/validation/rule-combinators): native constraints such as \`required\` are the first layer, and the rest is small named rules composed per field. This lesson reads a hand-written edit form to see which rules it checks, on which value, and when.

Every "edit record" screen has the same parts, and reading one is mostly checking how they connect:

- **The draft:** form state initialized from the record. Inputs show the draft, and each change updates *one* field and keeps the others.
- **Dirty state:** "is the draft different from the record?" It drives the "Unsaved changes" hint and the Save button. Compare in the **same types** (the input holds the string \`"3"\`, while the record holds the number \`3\`).
- **Submit:** prevent the browser's default, validate the draft (trimmed, parsed), clear old errors, flag \`saving\`, call the API, and **always** clear \`saving\` (\`finally\`), showing an error on failure.

### Worked example

${await traceViz({
  title: 'Change the estimate, save, and the server fails',
  lang: 'jsx',
  react: true,
  code: FORM + '\n\n' + FORM_PRELUDE + "\nconst failing = async () => { throw new Error('offline'); };\nsim.render(<EditTaskForm task={task} onSave={failing} />);\nscreen();\nsim.type('estimate', '5');\nawait sim.submit('edit');\nscreen();",
  probes: { 8: ['draft', 'error', 'saving'], 13: ['draft.estimate'], 21: ['err.message'] },
  notes: {
    8: ['First render: the draft equals the record, so the form is not dirty.', 'The estimate changed to "5": dirty, because 5 ≠ 3 after `Number()`.', 'Submitting: `saving` is true and the button reads "Saving…".', 'The save failed: `saving` is back to false (the `finally`) and the error is shown.'],
    13: 'Submit: parse and validate the draft before calling the API.',
    21: 'The API rejected. The `catch` turns it into a message for the user.',
  },
})}

### Common mistakes

- \`setDraft({ [field]: value })\` without spreading the old draft: every edit erases the other fields.
- Comparing \`draft.estimate\` (a string) with \`task.estimate\` (a number): the form is "dirty" on load.
- Validating the untrimmed title, so \`"   "\` passes.
- Forgetting to clear the previous error when a new submit succeeds.
- No \`finally\`: a failed save leaves the button stuck on "Saving…".
`;

const FORM_DECOYS = [
  { from: "const [error, setError] = useState('');\n  const [saving, setSaving] = useState(false);", to: "const [saving, setSaving] = useState(false);\n  const [error, setError] = useState('');" },
  { from: 'const estimate = Number(draft.estimate);', to: 'const estimate = +draft.estimate;' },
  { from: "setError('Could not save: ' + err.message);", to: 'setError(`Could not save: ${err.message}`);' },
  { from: '<button disabled={saving || !dirty}>', to: '<button disabled={!dirty || saving}>' },
  { rename: ['update', 'onField'] },
];

const formHunts = await hunt(FORM, { lang: 'jsx', prelude: FORM_PRELUDE, skills: ['forms'], decoys: FORM_DECOYS }, [
  { slug: 'spot-draft-overwrite', title: 'Editing the title loses the estimate', skills: ['immutability'],
    from: 'const update = (field) => (e) => setDraft((d) => ({ ...d, [field]: e.target.value }));', to: 'const update = (field) => (e) => setDraft({ [field]: e.target.value });',
    prompt: 'A user changes only the title and clicks **Save**, and gets "Estimate must be a whole number", although they never touched the estimate. Click the line that causes it.' + SIM_NOTE,
    driver: "sim.render(<EditTaskForm task={task} onSave={onSave} />);\nsim.type('title', 'Write API docs');\nawait sim.submit('edit');\nscreen();\nconsole.log(JSON.stringify(saved));", buggy: 'Unsaved changesEstimate must be a whole numberSave\n[]', fixed: 'Unsaved changesSave\n[{"id":1,"title":"Write API docs","notes":"API section","estimate":3}]',
    hints: ['After typing in the title box, what is in `draft`?'],
    explanation: 'Each change replaces the **whole** draft with a one-field object, so after editing the title, `draft.estimate` is `undefined` and `Number(undefined)` is NaN. The updater must merge: `setDraft((d) => ({ ...d, [field]: value }))`. Notice that the error message pointed at the estimate, while the bug was in the generic change handler.' },
  { slug: 'spot-dirty-types', title: '"Unsaved changes" on a fresh form',
    from: 'Number(draft.estimate) !== task.estimate', to: 'draft.estimate !== task.estimate',
    prompt: 'The edit form shows "Unsaved changes" and an enabled Save button the moment it opens, before the user has typed anything. Click the line that causes it.' + SIM_NOTE,
    driver: 'sim.render(<EditTaskForm task={task} onSave={onSave} />);\nscreen();', buggy: 'Unsaved changesSave', fixed: 'Save',
    hints: ['The draft stores `String(task.estimate)`. What is `"3" !== 3`?'],
    explanation: 'Inputs hold strings, so the draft stores `"3"`, while the record holds the number `3`, and `"3" !== 3` is `true`. Dirty checks must compare in one type: parse the draft value (as the original does), or stringify the record value. This bug also enables "Save" on untouched forms, which can create no-op writes and noisy audit logs.' },
  { slug: 'spot-blank-title', title: 'Tasks saved with no title', skills: ['crud-validation'],
    from: "if (!draft.title.trim()) return setError('Title is required');", to: "if (!draft.title) return setError('Title is required');",
    prompt: 'Some tasks were saved with an empty title. The user had typed only spaces. Click the line that causes it.' + SIM_NOTE,
    driver: "sim.render(<EditTaskForm task={task} onSave={onSave} />);\nsim.type('title', '   ');\nawait sim.submit('edit');\nscreen();\nconsole.log(JSON.stringify(saved));", buggy: 'Unsaved changesSave\n[{"id":1,"title":"","notes":"API section","estimate":3}]', fixed: 'Unsaved changesTitle is requiredSave\n[]',
    hints: ['The saved title is trimmed. Is the validated title?'],
    explanation: '`"   "` is truthy, so the check passes, and then the payload trims it to `""`. Validate the same value you send. This mirrors the server-side validators in the JavaScript and TypeScript courses, and the server should reject blank titles too.' },
  { slug: 'spot-stale-error', title: 'The error stays after a successful save',
    from: "    setError('');\n", to: '    setError(error);\n',
    prompt: 'A user submits with an empty title and sees "Title is required". They type a title and save. The save succeeds, but the red error message stays on screen. Click the line that causes it.' + SIM_NOTE,
    driver: "sim.render(<EditTaskForm task={task} onSave={onSave} />);\nsim.type('title', '');\nawait sim.submit('edit');\nsim.type('title', 'Docs v2');\nawait sim.submit('edit');\nscreen();\nconsole.log(saved.length);", buggy: 'Unsaved changesTitle is requiredSave\n1', fixed: 'Unsaved changesSave\n1',
    hints: ['Once validation passes, what should happen to the previous error message?'],
    explanation: 'On a valid submit the handler sets the error to the **current** error (the render\'s snapshot, "Title is required"), so it never clears. Every submit path should leave the error state describing *this* attempt: cleared on success, replaced on failure.' },
]);

const formHunt = Object.fromEntries(formHunts.map((e) => [e.id, e]));

const forms = lesson('edit-forms', 'Edit Forms: Drafts, Dirty State & Submit', formsMd, [
  retrieve('forms-ux/validation/native-validation-first', quiz({
    slug: 'quiz-native-required', title: 'What would `required` add?', difficulty: 1, skills: ['forms', 'code-reading'],
    prompt: 'A teammate suggests adding `required` to the edit form\'s title input, on top of the `draft.title.trim()` check in `submit`. What does the attribute add?',
    options: ['The browser blocks an empty submit and announces the field', 'Nothing: `required` is ignored on controlled React inputs', 'It also rejects a title of spaces, so the trim check can go', 'It replaces the server check, so the API can skip validation'],
    answer: 0,
    hints: ['Native constraint validation runs before `onSubmit`. Does it treat "   " as empty?'],
    explanation: 'Native validation is the first layer: an empty `required` field blocks the submit and the browser explains why, for free and accessibly. It does not trim (spaces count as a value), so the JavaScript rule stays, and the server validates again anyway.',
  })),
  formHunt['spot-draft-overwrite'],
  retrieve('forms-ux/submission-wizards/dirty-against-saved', formHunt['spot-dirty-types']),
  retrieve('forms-ux/validation/compose-rules', formHunt['spot-blank-title']),
  formHunt['spot-stale-error'],
  huntFix(formHunts, 'spot-draft-overwrite', TWINS['spot-draft-overwrite']),
  ...TEST_ITEMS['crud-ui/edit-forms'],
  stepsEx({
    slug: 'walk-form-after-save', title: 'What happens after a successful save?', skills: ['code-reading', 'forms', 'react-rendering'],
    prompt: 'Read the original `EditTaskForm`. The parent saves the task and passes the **updated** task back in as the `task` prop. Predict what the form shows.',
    steps: [
      { text: 'After the save, `saving` goes back to false, and the parent re-renders the form with the new `task` (title "Write API docs").',
        question: 'What is the draft now?', options: ['What the user typed: `useState` ignores new props', 'Reset from the new task prop on the next render', 'Empty, because the parent replaced the task object', 'The old task, because the save has not finished yet'], answer: 0 },
      { text: '`useState(initial)` uses its argument only on mount, so the draft is unchanged. In this case the draft happens to equal the new task, because the user typed it.',
        question: 'Is the form dirty after the save?', options: ['No: the draft now matches the updated record', 'Yes: dirty never resets', 'Yes, because the version changed', 'It depends on `saving`'], answer: 0 },
      { text: 'Dirty is computed during render from draft vs. **current** prop, so it clears by itself. But if the server **normalized** the record (for example, trimmed the notes), the draft would differ and the form would stay dirty. Many apps remount the form with `key={task.version}` after saving, so the draft always restarts from the server\'s version.' },
    ],
    explanation: 'Edit forms have two sources of truth (the draft and the record), and every bug lives where they meet. Reading "what happens after save" is the fastest way to find out how a form reconciles them.',
  }),
  writtenEx({
    slug: 'review-edit-form', title: 'Review the edit form', difficulty: 2, format: 'pr-review', skills: ['code-reading', 'forms'],
    prompt: 'You are reviewing the **original** `EditTaskForm` from the lesson. List what you would change before it ships, and why. Consider: what happens if the user edits while a save is in flight, keyboard and screen-reader users, and conflicting edits from another tab.',
    starter: 'Must fix:\n\nShould fix:\n\nQuestions:\n',
    solution: 'Should fix: inputs have no labels (only `name`), so screen readers announce nothing useful; add `<label>` elements or `aria-label`. The error `<p role="alert">` is good, but it is not tied to a field (`aria-describedby`). Edits during a save: the button is disabled, but inputs stay editable, and the save sends the draft as it was at submit time; then the parent passes back the saved task, and dirty may show "Unsaved changes" for the newer typing, which is correct but should be intentional. Conflicts: the payload spreads `...task`, including `version` if present, but the form never handles a 409 specifically; another tab\'s edit would either be overwritten (no version check) or surface as "Could not save: …". Ask whether the API uses optimistic concurrency and add a "reload" path for 409. Minor: `Number("")` is 0, so clearing the estimate saves 0. Decide whether blank means 0 or "unestimated".',
    rubric: [
      { id: 'labels', label: 'Flags missing accessible labels on the inputs.' },
      { id: 'concurrency', label: 'Raises conflicting edits / optimistic concurrency (409 handling or version checks).' },
      { id: 'blank-estimate', label: 'Notices that a cleared estimate becomes 0 via Number("").' },
      { id: 'in-flight', label: 'Discusses what happens to edits made while a save is in flight.' },
    ],
    hints: ['Try the form with only a keyboard and a screen reader, in your head.', 'What is `Number("")`?'],
    explanation: 'A review that names concrete scenarios (a cleared estimate, a second tab, a screen reader) is actionable. "Improve accessibility" is not.',
  }),
  EXPLAIN_BACKS['crud-ui/edit-forms'],
]);

// ---------------------------------------------------------------- lesson: list screens
const LIST = code`
  import { useState, useMemo } from 'react';

  function TaskList({ initial, api }) {
    const [tasks, setTasks] = useState(initial);
    const [filter, setFilter] = useState('all');
    const [page, setPage] = useState(1);
    const [notice, setNotice] = useState('');
    const PAGE = 2;

    const visible = useMemo(
      () => tasks.filter((t) => filter === 'all' || (filter === 'done') === t.done),
      [tasks, filter],
    );
    const pages = Math.max(1, Math.ceil(visible.length / PAGE));
    const shown = visible.slice((page - 1) * PAGE, page * PAGE);

    function changeFilter(f) {
      setFilter(f);
      setPage(1);
    }

    async function toggle(id) {
      setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
      try {
        await api.setDone(id);
      } catch {
        setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
        setNotice('Could not update task ' + id);
      }
    }

    function remove(id) {
      setTasks((ts) => ts.filter((t) => t.id !== id));
    }

    return (
      <section>
        <button onClick={() => changeFilter('open')}>Open</button>
        <button onClick={() => changeFilter('done')}>Done</button>
        <ul>
          {shown.map((t) => (
            <li key={t.id}>
              {t.title}{t.done ? ' ✓' : ''}
              <button onClick={() => toggle(t.id)}>toggle {t.id}</button>
              <button onClick={() => remove(t.id)}>delete {t.id}</button>
            </li>
          ))}
        </ul>
        <p>Page {page} of {pages}</p>
        <button onClick={() => setPage(page + 1)} disabled={page >= pages}>Next page</button>
        {notice && <p role="alert">{notice}</p>}
      </section>
    );
  }
`;
const LIST_PRELUDE = `const initial = [
  { id: 1, title: 'A', done: false }, { id: 2, title: 'B', done: true }, { id: 3, title: 'C', done: false },
  { id: 4, title: 'D', done: false }, { id: 5, title: 'E', done: true },
];
const ok = { setDone: async () => {} };
const down = { setDone: async () => { await null; throw new Error('503'); } };
const screen = () => console.log(sim.text().replace(/OpenDone|toggle \\d|delete \\d|Next page/g, ''));`;

const listsMd = `
## List screens: derived data, pages and optimistic updates

> **Recap** from [Optimistic updates](/lesson/react-patterns/server-state/optimistic-updates): an optimistic update changes the UI at once and rolls back if the request fails. This lesson reads one list screen to check that the rollback, the derived rows and the page number stay correct together.

A list screen holds a little state (the records, a filter, a page) and **derives** everything else during render: the visible rows, the page count, the slice for this page. Reading it means checking that every derived value is recomputed when its inputs change, and that the page stays valid when the filter shrinks the list.

The second half is **optimistic updates**: change the UI first, call the API, and **roll back** if the call fails. The rollback is where the subtle bugs are:

- Roll back with a **functional** update (\`setTasks((ts) => …)\`), so it undoes only *this* change, and other changes made in the meantime survive.
- Never mutate the objects that came in as props or state; build new ones.

### Worked example

${await traceViz({
  title: 'Toggle task 1 while the API is down',
  lang: 'jsx',
  react: true,
  code: LIST + '\n\n' + LIST_PRELUDE + "\nsim.render(<TaskList initial={initial} api={down} />);\nscreen();\nsim.click('toggle 1');\nscreen();\nawait new Promise((r) => setTimeout(r, 10));\nscreen();",
  probes: { 14: ['tasks.map((t) => t.done ? t.title + "✓" : t.title).join(" ")', 'page'], 23: ['id'], 27: ['id'] },
  notes: {
    14: ['First render: 5 tasks, so 3 pages of 2.', 'Optimistic: task 1 shows as done right away.', 'Rolled back: task 1 is open again, and a notice is shown.'],
    23: 'The click: flip the task in local state **before** asking the server.',
    27: 'The server failed. Undo exactly this change with a functional update.',
  },
})}

### Common mistakes

- Not resetting \`page\` when the filter changes, which leaves you on "page 3 of 1" with an empty list.
- A \`useMemo\` whose deps are missing the list itself, so the view goes stale after edits.
- Rolling back to a captured snapshot (\`setTasks(tasks)\`), which also undoes unrelated changes made while the request was in flight.
- Toggling by mutating the task object, which changes the parent's data behind its back.
- Boolean filters written as \`filter === 'done' && t.done\`, which can never match open tasks.
`;

const LIST_DECOYS = [
  { from: "const [notice, setNotice] = useState('');\n  const PAGE = 2;", to: "const PAGE = 2;\n  const [notice, setNotice] = useState('');" },
  { from: 'const pages = Math.max(1, Math.ceil(visible.length / PAGE));', to: 'const pages = Math.ceil(visible.length / PAGE) || 1;' },
  { from: 'setTasks((ts) => ts.filter((t) => t.id !== id));', to: 'setTasks((ts) => ts.filter((t) => !(t.id === id)));' },
  { rename: ['shown', 'pageRows'] },
  { from: '{notice && <p role="alert">{notice}</p>}', to: '{notice ? <p role="alert">{notice}</p> : null}' },
];

const listHunts = await hunt(LIST, { lang: 'jsx', prelude: LIST_PRELUDE, skills: ['state-management'], decoys: LIST_DECOYS }, [
  { slug: 'spot-page-not-reset', title: '"Page 3 of 1"', skills: ['pagination'],
    from: '    setPage(1);\n', to: '    setPage(page);\n',
    prompt: 'On page 3 of "All", the user clicks the **Done** filter and sees an empty list labelled "Page 3 of 1". Click the line that causes it.' + SIM_NOTE,
    driver: "sim.render(<TaskList initial={initial} api={ok} />);\nsim.click('Next page');\nsim.click('Next page');\nsim.click('Done');\nscreen();", buggy: 'Page 3 of 1', fixed: 'B ✓E ✓Page 1 of 1',
    hints: ['What should happen to the page number when the set of matching rows changes?'],
    explanation: '`changeFilter` keeps the current page instead of going back to 1, but the new filter has only one page, so the slice is empty. Any change that can shrink the list (filter, search, delete) must reset or clamp the page.' },
  { slug: 'spot-snapshot-rollback', title: 'A failed toggle brings a deleted task back',
    from: "      setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));\n      setNotice", to: '      setTasks(tasks);\n      setNotice',
    prompt: 'With the API down, a user toggles task 1 and immediately deletes task 2. When the toggle fails, task 1 is correctly reverted, but **task 2 comes back** too. Click the line that causes it.' + SIM_NOTE,
    driver: "sim.render(<TaskList initial={initial} api={down} />);\nsim.click('toggle 1');\nsim.click('delete 2');\nawait new Promise((r) => setTimeout(r, 10));\nscreen();", buggy: 'AB ✓Page 1 of 3Could not update task 1', fixed: 'ACPage 1 of 2Could not update task 1',
    hints: ['Which render\'s `tasks` does the `catch` block see?'],
    explanation: 'The rollback restores `tasks` as it was when the toggle handler was created, a snapshot from *before* the toggle and the delete. So it undoes the delete as well. A functional update reverses only this toggle on whatever the state is now. Optimistic updates must be undone surgically, not by restoring a snapshot.' },
  { slug: 'spot-mutating-toggle', title: 'The parent\'s data changes by itself', skills: ['immutability'],
    from: '{ ...t, done: !t.done } : t)));\n    try {', to: 'Object.assign(t, { done: !t.done }) : t)));\n    try {',
    prompt: 'After a toggle, the parent component\'s `initial` array (which it also uses to compute "changes since load") already shows the task as done, although nothing was saved through the parent. Click the line that causes it.' + SIM_NOTE,
    driver: "sim.render(<TaskList initial={initial} api={ok} />);\nawait sim.click('toggle 1');\nconsole.log(initial[0].done);\nscreen();", buggy: 'true\nA ✓B ✓Page 1 of 3', fixed: 'false\nA ✓B ✓Page 1 of 3',
    hints: ['`map` makes a new array. Does it make new objects?'],
    explanation: '`map` returns a new array, but `Object.assign(t, …)` writes into the existing task object, which is shared with the parent\'s `initial` array. The screen looks right; the bug only shows up elsewhere. Build a new object (`{ ...t, done: !t.done }`) for every changed item.' },
  { slug: 'spot-filter-boolean', title: 'The Open filter shows nothing',
    from: "(filter === 'done') === t.done", to: "filter === 'done' && t.done",
    prompt: 'Clicking **Done** works, but clicking **Open** shows an empty list. Click the line that causes it.' + SIM_NOTE,
    driver: "sim.render(<TaskList initial={initial} api={ok} />);\nsim.click('Open');\nscreen();", buggy: 'Page 1 of 1', fixed: 'ACPage 1 of 2',
    hints: ['Evaluate the condition for `filter = "open"` and an open task.'],
    explanation: '`filter === "done" && t.done` is false for every task when the filter is "open". The original compares two booleans, "is the done filter on?" and "is the task done?", which handles both filters with one expression. When a filter handles two cases in one line, test both cases in your head.' },
  { slug: 'spot-memo-deps', title: 'Deleted tasks stay on screen', skills: ['memoization'],
    from: '[tasks, filter],', to: '[filter],',
    prompt: 'Clicking **delete 1** removes task 1 from state (the count goes down in dev tools), but it stays on screen until the filter changes. Click the line that causes it.' + SIM_NOTE,
    driver: "sim.render(<TaskList initial={initial} api={ok} />);\nsim.click('delete 1');\nscreen();", buggy: 'AB ✓Page 1 of 3', fixed: 'B ✓CPage 1 of 2',
    hints: ['`useMemo` only recomputes when something in its deps changes.'],
    explanation: 'The memoized `visible` list depends on `tasks` but doesn\'t list it, so deleting a task (or toggling one) doesn\'t recompute it. The page count derives from `visible`, so it is stale too. For a cheap filter, the simplest fix is to not memoize at all.' },
]);

const listHunt = Object.fromEntries(listHunts.map((e) => [e.id, e]));

const lists = lesson('list-screens', 'List Screens & Optimistic Updates', listsMd, [
  retrieve('react-patterns/server-state/optimistic-with-rollback', listHunt['spot-snapshot-rollback']),
  listHunt['spot-page-not-reset'],
  retrieve('read-js/trace-state/aliasing-and-shallow-copies', listHunt['spot-mutating-toggle']),
  listHunt['spot-filter-boolean'],
  listHunt['spot-memo-deps'],
  huntFix(listHunts, 'spot-snapshot-rollback', TWINS['spot-snapshot-rollback']),
  ...TEST_ITEMS['crud-ui/list-screens'],
  await checkedQuiz({
    slug: 'quiz-optimistic-sequence', title: 'Two toggles, one failure', difficulty: 2, skills: ['code-reading', 'state-management'],
    prompt: 'In the **original** `TaskList`, the API fails only for task 2. The user toggles task 1 and then task 2 without waiting. What is on screen afterwards (button labels stripped)?' + SIM_NOTE + '\n\n' + fence(code`
      const flaky = { setDone: async (id) => { await null; if (id === 2) throw new Error('503'); } };
      sim.render(<TaskList initial={initial} api={flaky} />);
      sim.click('toggle 1');
      sim.click('toggle 2');
      await new Promise((r) => setTimeout(r, 10));
      screen();
    `, 'jsx'),
    run: { title: 'two optimistic updates', lang: 'jsx', react: true, code: LIST + '\n\n' + LIST_PRELUDE + "\nconst flaky = { setDone: async (id) => { await null; if (id === 2) throw new Error('503'); } };\nsim.render(<TaskList initial={initial} api={flaky} />);\nsim.click('toggle 1');\nsim.click('toggle 2');\nawait new Promise((r) => setTimeout(r, 10));\nscreen();", probes: { 23: ['id'] } },
    options: ['A ✓B ✓Page 1 of 3Could not update task 2', 'AB ✓Page 1 of 3Could not update task 2', 'A ✓BPage 1 of 3Could not update task 2', 'A ✓BPage 1 of 3'],
    answer: 'A ✓B ✓Page 1 of 3Could not update task 2',
    hints: ['Task 2 started as done. The toggle flips it to open; the rollback flips it back.', 'The rollback is a functional update on the current state.'],
    explanation: 'Both toggles apply immediately: A becomes done and B becomes open. Task 1\'s request succeeds. Task 2\'s fails, and the functional rollback flips only task 2 back to done, leaving task 1\'s successful change alone. That is exactly what the snapshot-rollback bug gets wrong.',
  }),
  quiz({
    slug: 'quiz-delete-from-filtered', title: 'Delete by index on a filtered list', difficulty: 2, skills: ['code-reading', 'state-management'],
    reviewOf: ref('list-screens', 'spot-snapshot-rollback'),
    prompt: 'A teammate rewrites delete to use the row\'s position:\n\n' + fence(code`
      {shown.map((t, i) => (
        <li key={t.id}>{t.title} <button onClick={() => setTasks((ts) => ts.filter((_, j) => j !== i))}>delete</button></li>
      ))}
    `, 'jsx') + '\n\nWith the **Done** filter on (showing B and E), the user deletes **E**. Which task disappears?',
    options: ['B: index 1 is B in the full list', 'E, as intended: the index is E\'s position', 'Nothing: the click handler has no row to delete', 'Both E and B, one for each render of the list'],
    answer: 0,
    hints: ['`i` is E\'s index in `shown`. The filter runs on `tasks`.'],
    explanation: 'E is at index 1 of the **filtered** list, but the filter is applied to the **full** list, where index 1 is B. Indexes from a derived list must never be used against the source list; delete by id.',
  }),
  EXPLAIN_BACKS['crud-ui/list-screens'],
]);

export default module_(M, 'CRUD Screens: Fetching, Forms & Lists', [hooks, forms, lists]);
