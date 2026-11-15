import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB, USABLE } from '../_crud.mjs';

const { t, ref, S, has } = crudHelpers('crud-lists');
const M = 'row-edits';

// Optimistic-update drills (wave 16): a row store and an api whose requests the test settles by hand.
const OPT_PRE = "const rowsById = new Map([[1, { id: 1, title: 'Ship', status: 'todo', updatedAt: 10 }]]); const store = { get: (id) => ({ ...rowsById.get(id) }), set: (id, row) => { rowsById.set(id, { ...row }); } }; const calls = []; const api = { calls, update: (id, patch) => new Promise((resolve, reject) => calls.push({ id, patch, resolve, reject })) };";
const DEL_PRE = "let shown = Object.freeze([{ id: 1, title: 'One' }, { id: 2, title: 'Two' }, { id: 3, title: 'Three' }, { id: 4, title: 'Four' }].map((r) => Object.freeze(r))); const list = { get: () => shown, set: (rows) => { shown = Object.freeze([...rows]); } }; const ids = () => shown.map((r) => r.id); const calls = []; const api = { calls, remove: (id) => new Promise((resolve, reject) => calls.push({ id, resolve, reject })) };";

// ---------- Lesson 7: inline editing ----------

const inlineEdit = lesson('inline-edit', 'Inline Editing', `
## Editing a cell in place

Inline editing (click a cell, type, press Enter) makes list screens feel fast, and it is full of small state bugs. Model each editable cell as a tiny state machine:

| mode | meaning | events it accepts |
|---|---|---|
| \`view\` | showing the stored value | \`start\` |
| \`editing\` | an input with a \`draft\` | \`input\`, \`commit\`, \`cancel\` |
| \`saving\` | request in flight; input read-only | \`saved\`, \`failed\` |
| \`error\` | save failed; the draft is **kept** with a message | \`input\`, \`commit\`, \`cancel\` |

Keyboard conventions: **Enter** commits, **Escape** cancels (restores the stored value), **Tab** commits and moves to the next cell. Committing an unchanged draft goes straight back to \`view\` without a request.

### Worked example

\`\`\`js
let s = { mode: 'view', value: 'Ship', draft: null, error: null };
s = cellReducer(s, { type: 'start' });                 // editing, draft 'Ship'
s = cellReducer(s, { type: 'input', text: 'Ship v2' });
s = cellReducer(s, { type: 'commit' });                // saving
s = cellReducer(s, { type: 'failed', message: 'Title is locked' });
// { mode: 'error', value: 'Ship', draft: 'Ship v2', error: 'Title is locked' }
\`\`\`

Line by line: \`start\` copies the stored value into the draft. \`commit\` with a changed draft moves to \`saving\` (the component sends the request on entering that mode). A failure keeps the user's text and shows the message, so they can fix it or press Escape. Throwing the draft away on failure is the most user-hostile bug in inline editing.

### Several edits to one row

A user can edit the title, Tab to the status and change it before the first save returns. Sending both requests at once lets responses arrive out of order: the older response lands last and overwrites the newer value on screen. A **per-row save queue** fixes it: one request in flight per row; later edits wait and are **merged** into one follow-up patch.

### Optimistic rows: apply, send, reconcile or roll back

Showing the new value before the server confirms it makes the list feel instant. The recipe has four steps: **snapshot** what you are about to change, **apply** the change to the list, **send** the request, then either **reconcile** with the row the server returns (it may trim the title, set \`updatedAt\` or a computed field, and it is the truth) or **roll back** to the snapshot and tell the user.

\`\`\`js
const before = { title: row.title };            // 1. snapshot only the fields you change
setRow(id, { title: 'Ship v2' });               // 2. apply at once
try {
  setRow(id, await api.update(id, { title: 'Ship v2' }));   // 3. reconcile with the server's row
} catch (err) {
  if (getRow(id).title === 'Ship v2') setRow(id, before);   // 4. roll back, unless a newer edit replaced it
  showError(err);
}
\`\`\`

Step 4 holds the subtle rule: a failure that arrives **late** must not undo an edit the user made after it. Restore a field only while it still shows the value this request applied. The same applies to deletes: an optimistic delete that fails must put the row back **where it was**, not at the end of the list.

### Common mistakes

- Dropping the draft when a save fails.
- Sending a request for an unchanged value.
- Concurrent saves for the same row, so an older response overwrites a newer edit.
- Accepting \`input\` while \`saving\`, so the text changes underneath the request that is already sending it.
`, [
  quiz({
    slug: 'quiz-escape',
    prompt: 'A user is editing a cell (draft "Ship v2", stored "Ship") and presses Escape. What should happen?',
    options: [
      'Discard the draft and show the stored value "Ship"; no request is sent',
      'Save "Ship v2", because the user typed it and probably wants to keep it',
      'Keep the input open with "Ship v2" until the user clicks somewhere else on the page',
      'Clear the cell to an empty value and wait for the user to type something new',
    ],
    answer: 0,
    hints: ['Escape means "never mind".'],
    explanation: 'Escape is the universal cancel: restore the stored value and leave edit mode without touching the server. Users rely on it to back out of accidental edits.',
    skills: ['state-management'],
  }),
  pureFnEx({
    slug: 'cell-reducer',
    title: 'The cell state machine',
    prompt: `Export \`cellReducer(state, event)\` for state \`{ mode, value, draft, error }\`. Return a NEW state, or the state unchanged when the event is not accepted in the current mode:

- \`view\` + \`{ type: 'start' }\` → \`editing\`, \`draft = value\`.
- \`editing\` or \`error\` + \`{ type: 'input', text }\` → \`editing\`, \`draft = text\`, \`error = null\`.
- \`editing\` or \`error\` + \`{ type: 'cancel' }\` → \`view\`, \`draft = null\`, \`error = null\`.
- \`editing\` or \`error\` + \`{ type: 'commit' }\` → \`view\` (draft null, error null) when \`draft === value\`; otherwise \`saving\`.
- \`saving\` + \`{ type: 'saved', value }\` → \`view\` with the new \`value\`, \`draft = null\`.
- \`saving\` + \`{ type: 'failed', message }\` → \`error\`, keep the draft, \`error = message\`.`,
    fn: 'cellReducer',
    starter: S('cellReducer(state, event)'),
    solution: `export function cellReducer(state, event) {
  const { mode } = state;
  const editable = mode === 'editing' || mode === 'error';
  switch (event.type) {
    case 'start':
      return mode === 'view' ? { ...state, mode: 'editing', draft: state.value, error: null } : state;
    case 'input':
      return editable ? { ...state, mode: 'editing', draft: event.text, error: null } : state;
    case 'cancel':
      return editable ? { ...state, mode: 'view', draft: null, error: null } : state;
    case 'commit':
      if (!editable) return state;
      return state.draft === state.value ? { ...state, mode: 'view', draft: null, error: null } : { ...state, mode: 'saving', error: null };
    case 'saved':
      return mode === 'saving' ? { ...state, mode: 'view', value: event.value, draft: null, error: null } : state;
    case 'failed':
      return mode === 'saving' ? { ...state, mode: 'error', error: event.message } : state;
    default:
      return state;
  }
}`,
    cases: [
      { args: [{ mode: 'view', value: 'Ship', draft: null, error: null }, { type: 'start' }], expect: { mode: 'editing', value: 'Ship', draft: 'Ship', error: null } },
      { args: [{ mode: 'editing', value: 'Ship', draft: 'Ship', error: null }, { type: 'input', text: 'Ship v2' }], expect: { mode: 'editing', value: 'Ship', draft: 'Ship v2', error: null } },
      { args: [{ mode: 'editing', value: 'Ship', draft: 'Ship v2', error: null }, { type: 'commit' }], expect: { mode: 'saving', value: 'Ship', draft: 'Ship v2', error: null } },
      { args: [{ mode: 'editing', value: 'Ship', draft: 'Ship', error: null }, { type: 'commit' }], expect: { mode: 'view', value: 'Ship', draft: null, error: null } },
      { args: [{ mode: 'saving', value: 'Ship', draft: 'Ship v2', error: null }, { type: 'saved', value: 'Ship v2' }], expect: { mode: 'view', value: 'Ship v2', draft: null, error: null } },
      { args: [{ mode: 'saving', value: 'Ship', draft: 'Ship v2', error: null }, { type: 'failed', message: 'Title is locked' }], expect: { mode: 'error', value: 'Ship', draft: 'Ship v2', error: 'Title is locked' } },
      { args: [{ mode: 'error', value: 'Ship', draft: 'Ship v2', error: 'Title is locked' }, { type: 'input', text: 'Ship 2' }], expect: { mode: 'editing', value: 'Ship', draft: 'Ship 2', error: null } },
      { args: [{ mode: 'error', value: 'Ship', draft: 'Ship v2', error: 'x' }, { type: 'cancel' }], expect: { mode: 'view', value: 'Ship', draft: null, error: null } },
      { args: [{ mode: 'saving', value: 'Ship', draft: 'Ship v2', error: null }, { type: 'input', text: 'zzz' }], expect: { mode: 'saving', value: 'Ship', draft: 'Ship v2', error: null } },
      { args: [{ mode: 'view', value: 'Ship', draft: null, error: null }, { type: 'commit' }], expect: { mode: 'view', value: 'Ship', draft: null, error: null } },
      { args: [{ mode: 'editing', value: 'Ship', draft: 'Ship v2', error: null }, { type: 'start' }], expect: { mode: 'editing', value: 'Ship', draft: 'Ship v2', error: null } },
      { args: [{ mode: 'view', value: 'Ship', draft: null, error: null }, { type: 'failed', message: 'x' }], expect: { mode: 'view', value: 'Ship', draft: null, error: null } },
      { args: [{ mode: 'editing', value: 'Ship', draft: 'Ship v2', error: null }, { type: 'saved', value: 'Other' }], expect: { mode: 'editing', value: 'Ship', draft: 'Ship v2', error: null } },
    ],
    hints: ['Compute `editable` (editing or error) once; most events need it.', 'Events that do not apply in the current mode return `state` untouched.', 'A failure keeps the draft.'],
    explanation: 'A reducer with explicit modes makes the illegal moves impossible: no typing during a save, no save of an unchanged value, no lost draft after a failure. The component only maps keys to events and sends the request when the mode becomes `saving`.',
    skills: ['reducers', 'state-management'],
  }),
  spotEx({
    slug: 'spot-lost-draft',
    title: 'Failed saves erase what the user typed',
    prompt: 'When an inline save fails (for example "title is locked"), the error message appears, but the cell now shows the old value and the user\'s typing is gone. Click the faulty line.',
    code: code`
      function cellReducer(state, event) {
        switch (event.type) {
          case 'commit': return { ...state, mode: 'saving' };
          case 'saved': return { mode: 'view', value: event.value, draft: null, error: null };
          case 'failed': return { ...state, mode: 'error', draft: null, error: event.message };
          default: return state;
        }
      }
    `,
    bugLines: [5],
    hints: ['Which field holds what the user typed?'],
    explanation: 'Line 5 clears `draft` on failure, so the input re-renders with the stored value. Keep the draft (`{ ...state, mode: "error", error: event.message }`) so the user can correct it or cancel.',
    skills: ['debugging', 'state-management'],
  }),
  pureFnEx({
    slug: 'merge-pending',
    title: 'Merge queued edits per row',
    prompt: 'Export `mergePending(queue)`. `queue` is a list of `{ rowId, patch }` edits in the order they were made. Return one `{ rowId, patch }` per row, rows in first-seen order, where each patch merges that row\'s patches in order (later keys win). Do not modify the input.',
    fn: 'mergePending',
    starter: S('mergePending(queue)'),
    solution: `export function mergePending(queue) {
  const byRow = new Map();
  for (const { rowId, patch } of queue) byRow.set(rowId, { ...(byRow.get(rowId) ?? {}), ...patch });
  return [...byRow].map(([rowId, patch]) => ({ rowId, patch }));
}`,
    cases: [
      { args: [[{ rowId: 1, patch: { title: 'a' } }, { rowId: 2, patch: { status: 'done' } }, { rowId: 1, patch: { title: 'b', notes: 'n' } }]], expect: [{ rowId: 1, patch: { title: 'b', notes: 'n' } }, { rowId: 2, patch: { status: 'done' } }] },
      { args: [[{ rowId: 7, patch: { a: 1 } }]], expect: [{ rowId: 7, patch: { a: 1 } }] },
      { args: [[{ rowId: 3, patch: { a: 1 } }, { rowId: 3, patch: { a: null } }]], expect: [{ rowId: 3, patch: { a: null } }] },
      { args: [[]], expect: [] },
    ],
    hints: ['A Map keeps insertion order, so it gives you first-seen row order for free.', "For each edit, `byRow.set(rowId, { ...(byRow.get(rowId) ?? {}), ...patch })` lets later patches win field by field. Turn the Map into `{ rowId, patch }` objects at the end."],
    explanation: 'Merging queued edits turns "five keystroke-saves" into one request per row with the latest value of every field. A later `null` correctly overrides an earlier value, because it is the user\'s latest intent.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'inline-edit', 'row-saver'),
  }),
  codeEx({
    slug: 'row-saver',
    title: 'Challenge: a per-row save queue',
    difficulty: 3,
    prompt: `Export \`makeRowSaver(save)\`. \`save(rowId, patch)\` returns a promise for the saved row. The saver has one method, \`edit(rowId, patch)\`, which returns a promise:

- If nothing is in flight for that row, call \`save(rowId, patch)\` **immediately** (synchronously, inside \`edit\`).
- While a save for that row is in flight, queue the patch, merging it into any already-queued patch for that row (later keys win). Do not call \`save\` again yet.
- When the in-flight save settles (either way), send the merged queued patch, if there is one.
- Each \`edit\` promise settles with the outcome of the request that carried its patch: it resolves with that request's result, or rejects with its error.
- Different rows are independent: they may have saves in flight at the same time.`,
    starter: S('makeRowSaver(save)'),
    solution: `export function makeRowSaver(save) {
  const rows = new Map();
  const state = (rowId) => {
    if (!rows.has(rowId)) rows.set(rowId, { inFlight: false, pending: null, waiters: [] });
    return rows.get(rowId);
  };
  const pump = (rowId) => {
    const row = state(rowId);
    if (row.inFlight || !row.pending) return;
    const patch = row.pending;
    const waiters = row.waiters;
    row.pending = null;
    row.waiters = [];
    row.inFlight = true;
    let request;
    try { request = Promise.resolve(save(rowId, patch)); } catch (error) { request = Promise.reject(error); }
    request.then(
      (result) => { for (const w of waiters) w.resolve(result); },
      (error) => { for (const w of waiters) w.reject(error); },
    ).finally(() => { row.inFlight = false; pump(rowId); });
  };
  return {
    edit(rowId, patch) {
      const row = state(rowId);
      row.pending = { ...(row.pending ?? {}), ...patch };
      return new Promise((resolve, reject) => {
        row.waiters.push({ resolve, reject });
        pump(rowId);
      });
    },
  };
}`,
    tests: (() => {
      const PRE = "const calls = []; const save = (rowId, patch) => new Promise((resolve, reject) => calls.push({ rowId, patch, resolve, reject })); const tick = () => new Promise((r) => setTimeout(r, 0));";
      return [
        t('queues and merges while in flight', `${has('makeRowSaver')} ${PRE} const saver = mod.makeRowSaver(save); const p1 = saver.edit(1, { title: 'a' }); assert.equal(calls.length, 1, 'the first edit must call save immediately'); assert.deepStrictEqual(calls[0].patch, { title: 'a' }); const p2 = saver.edit(1, { title: 'b' }); const p3 = saver.edit(1, { notes: 'n' }); assert.equal(calls.length, 1, 'no second request while one is in flight'); calls[0].resolve({ id: 1, title: 'a' }); await tick(); assert.equal(calls.length, 2); assert.deepStrictEqual(calls[1].patch, { title: 'b', notes: 'n' }); calls[1].resolve({ id: 1, title: 'b', notes: 'n' }); assert.deepStrictEqual(await p1, { id: 1, title: 'a' }); assert.deepStrictEqual(await p2, { id: 1, title: 'b', notes: 'n' }); assert.deepStrictEqual(await p3, { id: 1, title: 'b', notes: 'n' });`),
        t('rows are independent', `${has('makeRowSaver')} ${PRE} const saver = mod.makeRowSaver(save); saver.edit(1, { a: 1 }); saver.edit(2, { b: 2 }); assert.deepStrictEqual(calls.map((c) => c.rowId), [1, 2]);`),
        t('a failure rejects its own edits and the queue continues', `${has('makeRowSaver')} ${PRE} const saver = mod.makeRowSaver(save); const p1 = saver.edit(1, { title: 'x' }); const p2 = saver.edit(1, { title: 'y' }); calls[0].reject(new Error('locked')); await assert.rejects(p1, /locked/); await tick(); assert.equal(calls.length, 2); assert.deepStrictEqual(calls[1].patch, { title: 'y' }); calls[1].resolve({ id: 1, title: 'y' }); assert.deepStrictEqual(await p2, { id: 1, title: 'y' });`),
        t('idle again after the queue drains', `${has('makeRowSaver')} ${PRE} const saver = mod.makeRowSaver(save); const p1 = saver.edit(5, { a: 1 }); calls[0].resolve('r1'); await p1; await tick(); assert.equal(calls.length, 1, 'nothing queued, so no extra request'); const p2 = saver.edit(5, { a: 2 }); assert.equal(calls.length, 2, 'a new edit on an idle row sends immediately'); calls[1].resolve('r2'); assert.equal(await p2, 'r2');`),
        t('a throwing save still settles', `${has('makeRowSaver')} const saver = mod.makeRowSaver(() => { throw new Error('offline'); }); await assert.rejects(saver.edit(1, { a: 1 }), /offline/);`),
      ];
    })(),
    hints: ['Keep per-row state: whether a save is in flight, the merged pending patch, and the promises waiting on it.', 'A `pump(rowId)` function sends the pending patch when the row is idle; call it from `edit` and when a save settles.', 'Hand the current waiters to the request you send, and start a fresh waiter list for edits that arrive later.'],
    explanation: 'One request in flight per row makes responses arrive in the order the edits were made, so an old response can never overwrite a newer value. Merging what accumulates while waiting keeps the request count low without dropping any field. Settling each edit with the outcome of the request that carried it lets each cell show the right success or error.',
    skills: ['async-control-flow', 'state-management'],
  }),
  parsonsEx({
    slug: 'parsons-commit',
    title: 'Commit only real changes',
    prompt: 'Arrange the `commit` branch of the cell reducer. (`editable` is computed at the top of the reducer: the mode is `editing` or `error`.)',
    lines: [
      "case 'commit':",
      '  if (!editable) return state;',
      '  if (state.draft === state.value) return { ...state, mode: "view", draft: null, error: null };',
      '  return { ...state, mode: "saving", error: null };',
    ],
    distractors: ['  return { ...state, mode: "saving", draft: null, error: null };'],
    hints: ['Guard the mode, short-circuit unchanged drafts, then save.'],
    explanation: 'Ignore commits outside edit mode, skip the request for an unchanged draft, otherwise move to saving with the draft still present. The distractor clears the draft, which the request still needs and which the error state must keep.',
    skills: ['reducers'],
  }),
  codeEx({
    slug: 'save-optimistic',
    title: 'Optimistic save with reconcile and rollback',
    prompt: `Export \`async function saveOptimistic(store, api, id, patch)\`. \`store.get(id)\` returns the row shown on screen and \`store.set(id, row)\` replaces it. \`api.update(id, patch)\` returns a promise for the row the server saved.

1. Remember the current values of the fields in \`patch\`, then show the change at once: \`store.set(id, { ...row, ...patch })\` BEFORE waiting for the server.
2. On success, \`store.set(id, serverRow)\` (the server's row is the truth: it may normalise values or add fields) and return \`{ ok: true, row: serverRow }\`.
3. On failure, roll back: for each field in \`patch\`, put the remembered value back, but only if the row still shows the value this call applied (a newer edit may have replaced it meanwhile). Return \`{ ok: false, error: err.message }\`. Never throw.`,
    starter: 'export async function saveOptimistic(store, api, id, patch) {\n  // your code here\n}\n',
    solution: `export async function saveOptimistic(store, api, id, patch) {
  const before = {};
  for (const key of Object.keys(patch)) before[key] = store.get(id)[key];
  store.set(id, { ...store.get(id), ...patch });
  try {
    const row = await api.update(id, patch);
    store.set(id, row);
    return { ok: true, row };
  } catch (err) {
    const current = { ...store.get(id) };
    for (const key of Object.keys(patch)) if (current[key] === patch[key]) current[key] = before[key];
    store.set(id, current);
    return { ok: false, error: err.message };
  }
}`,
    tests: [
      t('the change shows before the server answers, then the server row wins', `${has('saveOptimistic')} ${OPT_PRE} const done = mod.saveOptimistic(store, api, 1, { title: ' Ship v2 ' }); await null; assert.equal(store.get(1).title, ' Ship v2 ', 'apply the patch before awaiting the request'); assert.equal(api.calls.length, 1); api.calls[0].resolve({ id: 1, title: 'Ship v2', status: 'todo', updatedAt: 50 }); assert.deepStrictEqual(await done, { ok: true, row: { id: 1, title: 'Ship v2', status: 'todo', updatedAt: 50 } }); assert.deepStrictEqual(store.get(1), { id: 1, title: 'Ship v2', status: 'todo', updatedAt: 50 }, 'reconcile with the row the server returned');`),
      t('a failure rolls the change back and reports it', `${has('saveOptimistic')} ${OPT_PRE} const done = mod.saveOptimistic(store, api, 1, { title: 'Locked', status: 'done' }); await null; api.calls[0].reject(new Error('title is locked')); assert.deepStrictEqual(await done, { ok: false, error: 'title is locked' }); assert.deepStrictEqual(store.get(1), { id: 1, title: 'Ship', status: 'todo', updatedAt: 10 }, 'the screen must not keep data the server never saved');`),
      t('edge: a late failure does not undo a newer edit', `${has('saveOptimistic')} ${OPT_PRE} const first = mod.saveOptimistic(store, api, 1, { title: 'A' }); const second = mod.saveOptimistic(store, api, 1, { title: 'B', status: 'doing' }); await null; api.calls[1].resolve({ id: 1, title: 'B', status: 'doing', updatedAt: 60 }); await second; api.calls[0].reject(new Error('timeout')); assert.equal((await first).ok, false); assert.deepStrictEqual(store.get(1), { id: 1, title: 'B', status: 'doing', updatedAt: 60 }, 'the older request failed after the newer one was saved: restoring its snapshot would undo the newer edit');`),
      t('edge: rollback keeps a newer pending value of the same field', `${has('saveOptimistic')} ${OPT_PRE} const first = mod.saveOptimistic(store, api, 1, { title: 'A', status: 'doing' }); const second = mod.saveOptimistic(store, api, 1, { title: 'B' }); await null; api.calls[0].reject(new Error('nope')); await first; assert.deepStrictEqual(store.get(1), { id: 1, title: 'B', status: 'todo', updatedAt: 10 }, 'restore only the fields that still show the failed value'); api.calls[1].resolve({ id: 1, title: 'B', status: 'todo', updatedAt: 70 }); assert.equal((await second).ok, true);`),
    ],
    hints: ['Copy the patched fields out of the current row first, then `store.set` the merged row, then `await` inside `try`.', 'In `catch`, start from the CURRENT row and restore a field only when it still equals `patch[field]`.'],
    explanation: 'Applying before awaiting is what makes the UI feel instant, and replacing the row with the server\'s answer fixes anything the optimistic guess got wrong (a trimmed title, a new `updatedAt`). Rolling back only the fields that still show this request\'s value means a slow failure cannot erase a newer edit, which a whole-row snapshot restore does. Returning an error object instead of throwing lets the cell show a message while the list keeps working.',
    skills: ['optimistic-updates', 'async-control-flow'],
  }),
  pureFnEx({
    slug: 'optimistic-reducer',
    title: 'An optimistic-update reducer',
    prompt: `Export \`optimisticReducer(state, action)\` for a list screen. \`state\` is \`{ rows, pending }\`: \`rows\` is an array of rows with an \`id\`; \`pending\` lists in-flight edits \`{ opId, id, patch, before }\`, oldest first, where \`before\` holds the values the patched fields had when the edit was applied. Return a NEW state; never modify the input.

- \`{ type: 'apply', opId, id, patch }\`: merge \`patch\` into that row and append \`{ opId, id, patch, before }\` to \`pending\`.
- \`{ type: 'confirm', opId, row }\`: remove that edit from \`pending\`, replace the row with the server's \`row\`, then re-apply (merge, oldest first) the patches of the edits still pending for the same id, so newer optimistic values stay on screen.
- \`{ type: 'fail', opId }\`: remove that edit from \`pending\`. For each field of its \`patch\`, restore \`before[field]\` only if no edit still pending for that row patches the same field AND the row still shows \`patch[field]\`.
- An \`opId\` that is not pending: return \`state\` unchanged.

Values are strings, numbers, booleans or \`null\`.`,
    fn: 'optimisticReducer',
    starter: S('optimisticReducer(state, action)'),
    solution: `export function optimisticReducer(state, action) {
  const setRow = (rows, id, fn) => rows.map((r) => (r.id === id ? fn(r) : r));
  if (action.type === 'apply') {
    const row = state.rows.find((r) => r.id === action.id);
    const before = {};
    for (const key of Object.keys(action.patch)) before[key] = row[key];
    return {
      rows: setRow(state.rows, action.id, (r) => ({ ...r, ...action.patch })),
      pending: [...state.pending, { opId: action.opId, id: action.id, patch: { ...action.patch }, before }],
    };
  }
  const op = state.pending.find((p) => p.opId === action.opId);
  if (!op) return state;
  const pending = state.pending.filter((p) => p.opId !== action.opId);
  const others = pending.filter((p) => p.id === op.id);
  if (action.type === 'confirm') {
    let row = { ...action.row };
    for (const p of others) row = { ...row, ...p.patch };
    return { rows: setRow(state.rows, op.id, () => row), pending };
  }
  if (action.type === 'fail') {
    const rows = setRow(state.rows, op.id, (r) => {
      const next = { ...r };
      for (const key of Object.keys(op.patch)) {
        const newer = others.some((p) => Object.hasOwn(p.patch, key));
        if (!newer && next[key] === op.patch[key]) next[key] = op.before[key];
      }
      return next;
    });
    return { rows, pending };
  }
  return state;
}`,
    cases: [
      { args: [{ rows: [{ id: 1, title: 'Ship', done: false }, { id: 2, title: 'Test', done: false }], pending: [] }, { type: 'apply', opId: 'a', id: 2, patch: { done: true } }],
        expect: { rows: [{ id: 1, title: 'Ship', done: false }, { id: 2, title: 'Test', done: true }], pending: [{ opId: 'a', id: 2, patch: { done: true }, before: { done: false } }] } },
      { args: [{ rows: [{ id: 1, title: 'x ', v: 1 }], pending: [{ opId: 'a', id: 1, patch: { title: 'x ' }, before: { title: 'old' } }] }, { type: 'confirm', opId: 'a', row: { id: 1, title: 'x', v: 2 } }],
        expect: { rows: [{ id: 1, title: 'x', v: 2 }], pending: [] } },
      { args: [{ rows: [{ id: 1, title: 'A', done: true }], pending: [{ opId: 'a', id: 1, patch: { title: 'A', done: true }, before: { title: 'Ship', done: false } }] }, { type: 'fail', opId: 'a' }],
        expect: { rows: [{ id: 1, title: 'Ship', done: false }], pending: [] }, label: 'a failure restores the snapshot' },
      { args: [{ rows: [{ id: 1, title: 'B' }], pending: [{ opId: 'a', id: 1, patch: { title: 'A' }, before: { title: 'Ship' } }, { opId: 'b', id: 1, patch: { title: 'B' }, before: { title: 'A' } }] }, { type: 'fail', opId: 'a' }],
        expect: { rows: [{ id: 1, title: 'B' }], pending: [{ opId: 'b', id: 1, patch: { title: 'B' }, before: { title: 'A' } }] }, label: 'edge: a late failure keeps a newer pending edit of the same field' },
      { args: [{ rows: [{ id: 1, title: 'B', v: 3 }], pending: [{ opId: 'a', id: 1, patch: { title: 'A' }, before: { title: 'Ship' } }] }, { type: 'fail', opId: 'a' }],
        expect: { rows: [{ id: 1, title: 'B', v: 3 }], pending: [] }, label: 'edge: a late failure keeps a newer value that the server already confirmed' },
      { args: [{ rows: [{ id: 1, title: 'A', notes: 'n' }], pending: [{ opId: 'a', id: 1, patch: { title: 'A' }, before: { title: 'Ship' } }, { opId: 'b', id: 1, patch: { notes: 'n' }, before: { notes: '' } }] }, { type: 'confirm', opId: 'a', row: { id: 1, title: 'A', notes: '', v: 2 } }],
        expect: { rows: [{ id: 1, title: 'A', notes: 'n', v: 2 }], pending: [{ opId: 'b', id: 1, patch: { notes: 'n' }, before: { notes: '' } }] }, label: 'edge: reconciling keeps a newer optimistic value on screen' },
      { args: [{ rows: [{ id: 1, title: 'B', notes: 'x' }], pending: [{ opId: 'a', id: 1, patch: { title: 'A', notes: 'x' }, before: { title: 'Ship', notes: '' } }, { opId: 'b', id: 1, patch: { title: 'B' }, before: { title: 'A' } }] }, { type: 'fail', opId: 'a' }],
        expect: { rows: [{ id: 1, title: 'B', notes: '' }], pending: [{ opId: 'b', id: 1, patch: { title: 'B' }, before: { title: 'A' } }] }, label: 'edge: only the fields nobody touched since are restored' },
      { args: [{ rows: [{ id: 1, title: 'Ship' }], pending: [] }, { type: 'fail', opId: 'zzz' }], expect: { rows: [{ id: 1, title: 'Ship' }], pending: [] }, label: 'an edit that is no longer pending changes nothing' },
    ],
    hints: ['For `confirm` and `fail`, find the pending edit first; the edits still pending for the same row decide what happens next.', 'Restoring a field needs two checks: no remaining pending edit for that row patches it, and the row still shows this edit\'s value.'],
    explanation: 'The pending list is what makes optimistic updates safe: it remembers what each in-flight edit changed and what was there before. Confirm trusts the server row but re-applies newer in-flight edits so the screen does not flicker back, and fail restores only what is still this edit\'s doing. A reducer that restores the whole snapshot on any failure passes the simple cases and then erases a newer edit when an old request times out.',
    skills: ['optimistic-updates', 'reducers'],
  }),
  outputEx({
    slug: 'output-late-failure',
    title: 'A late failure meets a newer edit',
    code: code`
      const makeApi = () => {
        const calls = [];
        return { calls, update: (id, patch) => new Promise((resolve, reject) => calls.push({ patch, resolve, reject })) };
      };
      async function naiveSave(rows, api, id, patch) {
        const snapshot = { ...rows[id] };
        rows[id] = { ...rows[id], ...patch };
        try { rows[id] = await api.update(id, patch); } catch { rows[id] = snapshot; }
      }
      async function carefulSave(rows, api, id, patch) {
        const before = Object.fromEntries(Object.keys(patch).map((k) => [k, rows[id][k]]));
        rows[id] = { ...rows[id], ...patch };
        try { rows[id] = await api.update(id, patch); } catch {
          for (const k of Object.keys(patch)) if (rows[id][k] === patch[k]) rows[id] = { ...rows[id], [k]: before[k] };
        }
      }
      for (const save of [naiveSave, carefulSave]) {
        const rows = { 1: { id: 1, title: 'Ship', status: 'todo' } };
        const api = makeApi();
        const renaming = save(rows, api, 1, { title: 'Ship v2' });
        const finishing = save(rows, api, 1, { status: 'done' });
        console.log('on screen', JSON.stringify(rows[1]));
        api.calls[1].resolve({ id: 1, title: 'Ship', status: 'done' });
        await finishing;
        api.calls[0].reject(new Error('timeout'));
        await renaming;
        console.log(save.name, JSON.stringify(rows[1]));
      }
    `,
    difficulty: 2,
    hints: ['Both saves apply their change before any request settles.', 'The second request succeeds first; the server never saved the rename, so its row says "Ship".'],
    explanation: 'Both versions show both edits at once. The status save then succeeds with the server\'s row. When the rename times out, the naive version restores the snapshot it took before either edit and wipes out the confirmed `done`. The careful version only restores fields that still show its own value; the title already shows the server\'s "Ship", so nothing changes and the screen matches the server.',
    skills: ['optimistic-updates'],
  }),
  matchEx({
    slug: 'match-cell-keys',
    title: 'Key → cell event',
    prompt: 'Match each user action in an editable cell to the event it should dispatch.',
    pairs: [
      ['Enter', 'commit'],
      ['Escape', 'cancel'],
      ['Typing a character', 'input'],
      ['Double-click on a cell in view mode', 'start'],
    ],
    hints: ['Spreadsheet conventions.'],
    explanation: 'These conventions come from spreadsheets, and users expect them everywhere. Tab usually commits and then moves focus to the next cell.',
    skills: ['state-management'],
  }),
  flashcard({
    slug: 'card-out-of-order',
    front: 'Two saves for the same row are sent at once. How can the screen end up showing the older value?',
    back: 'Responses can arrive out of order. If the first request\'s response arrives last, it overwrites the newer value. One request in flight per row (with later edits merged) prevents it.',
    explanation: 'Serialising per row costs a little latency on rapid edits and removes a whole class of flicker and lost-update bugs.',
  }),
  stepsEx({
    slug: 'worked-row-queue',
    title: 'Two quick edits on one row',
    prompt: 'A user edits a task\'s title, then changes its status 200 ms later. The first save takes 600 ms.',
    steps: [
      { text: 'Edit 1 `{ title: "Ship v2" }` arrives on an idle row, so `save(7, { title: "Ship v2" })` is sent immediately.',
        question: 'Edit 2 `{ status: "done" }` arrives while the first save is in flight. What happens?',
        options: ['It is queued; no request is sent yet', 'A second request is sent immediately', 'It is dropped'], answer: 0 },
      { text: 'It waits in the row\'s pending patch. At 600 ms the first save resolves, which settles edit 1\'s promise and lets the queue continue.',
        question: 'What does the follow-up request contain?',
        options: ['`{ status: "done" }`', '`{ title: "Ship v2", status: "done" }`', 'Nothing; the first save covered it'], answer: 0 },
      { text: 'Only the queued patch is sent. The title was already saved by request 1. If the user had also re-edited the title while waiting, the merged patch would carry the latest title too. Responses now arrive in edit order, so the screen never flips back to an older value.' },
    ],
    hints: ['One in flight, the rest merged.'],
    explanation: 'The queue sends exactly what has not been saved yet, in order, as few requests as possible.',
    skills: ['async-control-flow'],
  }),
]);

// ---------- Lesson 8: undoable deletes ----------

const TRASH_SQL = "db.exec(\"CREATE TABLE tasks(id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL, title TEXT NOT NULL, deleted_at INTEGER); INSERT INTO tasks(id, owner_id, title, deleted_at) VALUES (1,1,'Ship',NULL),(2,1,'Old',1000),(3,1,'Recent',9000),(4,2,'Theirs',9500);\");";

const undoDelete = lesson('undo-delete', 'Undoable Deletes', `
## "Task deleted · Undo"

A confirmation dialog on every delete slows people down, and they click through it anyway. The friendlier pattern is to **delete immediately and offer Undo** for a few seconds. There are two ways to build it, and they behave differently.

**A. Deferred delete (client-side).** Hide the row at once and schedule the real \`DELETE\` for 5 seconds later; Undo cancels the timer. Simple, and no server changes are needed. But other tabs and devices still see the row for 5 seconds, and if the tab closes before the timer fires, the pending deletes must be **flushed** when the page is hidden (listen for \`visibilitychange\` to \`hidden\` as well as \`pagehide\`, because mobile browsers may never fire \`pagehide\`), using \`fetch(..., { method: 'DELETE', keepalive: true })\`, or they are lost. (\`navigator.sendBeacon\` can only POST, so it needs a POST-based delete endpoint; keepalive bodies are limited to about 64 KiB.)

**B. Soft delete (server-side).** \`DELETE\` sets \`deleted_at\` immediately; lists exclude deleted rows; Undo calls \`POST /tasks/:id/restore\` within a **restore window**; a job purges rows whose window has passed. Every device agrees at once, and a "Trash" view comes for free. (*Data Access Layers* covers soft-delete scopes, the trash TTL and purging in repositories. This lesson covers the undo flow around them and the owner-scoped, race-safe restore write.)

### Worked example: a deferred-delete queue

\`\`\`js
const queue = makeUndoQueue({ delayMs: 5000, schedule, cancel, commit });
queue.remove(7);     // row 7 hidden, commit(7) scheduled in 5 s
queue.undo(7);       // timer cancelled, row 7 visible again → true
queue.remove(8);
queue.flush();       // page is closing: commit(8) now, cancel its timer
\`\`\`

Line by line: \`schedule\` and \`cancel\` are injected (in the browser, \`setTimeout\`/\`clearTimeout\`), which makes the queue testable without waiting. \`undo\` only works while the delete is still pending. \`flush\` commits everything pending at once and cancels the timers, so nothing commits twice.

### Common mistakes

- An Undo that "restores" a row the server already deleted, because the queue forgot the commit had happened.
- No flush on page close, so deferred deletes silently never happen.
- Soft-deleted rows still appearing in counts, search or unique-name checks.
- A restore endpoint that ignores ownership, or that works forever.
`, [
  quiz({
    slug: 'quiz-which-undo',
    prompt: 'A team app is used on phones and laptops at the same time. Deleting a task should disappear everywhere at once and be undoable for 30 seconds. Which design fits?',
    options: [
      'Soft delete on the server with a restore endpoint and a 30-second restore window',
      'Hide the row in this tab and send the DELETE request 30 seconds later from the browser',
      'Ask for confirmation in a dialog, then delete permanently with no way to undo',
      'Delete permanently on the server at once and keep a copy in this tab\'s memory for undo',
    ],
    answer: 0,
    hints: ['Which design makes other devices agree immediately?'],
    explanation: 'Only a server-side soft delete updates every device at once and survives the tab closing. Deferred client deletes leave other devices showing the row and depend on the tab staying open (or flushing).',
    skills: ['state-management', 'data-integrity'],
  }),
  codeEx({
    slug: 'undo-queue',
    title: 'A deferred-delete queue',
    prompt: `Export \`makeUndoQueue({ delayMs, schedule, cancel, commit })\`. \`schedule(fn, ms)\` returns a handle; \`cancel(handle)\` cancels it. Return an object with:

- \`remove(id)\`: if \`id\` is not already pending, mark it hidden and schedule \`commit(id)\` after \`delayMs\`. When the timer fires, \`id\` stops being pending (and hidden) and \`commit(id)\` is called.
- \`undo(id)\`: if pending, cancel its timer, un-hide it and return \`true\`; otherwise return \`false\`.
- \`flush()\`: for every pending id in removal order, cancel its timer and call \`commit(id)\`; afterwards nothing is pending.
- \`hidden()\`: the pending ids in removal order.`,
    starter: S('makeUndoQueue({ delayMs, schedule, cancel, commit })'),
    solution: `export function makeUndoQueue({ delayMs, schedule, cancel, commit }) {
  const timers = new Map();
  return {
    remove(id) {
      if (timers.has(id)) return;
      timers.set(id, schedule(() => { timers.delete(id); commit(id); }, delayMs));
    },
    undo(id) {
      if (!timers.has(id)) return false;
      cancel(timers.get(id));
      timers.delete(id);
      return true;
    },
    flush() {
      const pending = [...timers];
      timers.clear();
      for (const [id, handle] of pending) { cancel(handle); commit(id); }
    },
    hidden() {
      return [...timers.keys()];
    },
  };
}`,
    tests: (() => {
      const PRE = "const fns = new Map(); let next = 1; const cancelled = []; const committed = []; const schedule = (fn, ms) => { const h = next++; fns.set(h, { fn, ms }); return h; }; const cancel = (h) => { cancelled.push(h); fns.delete(h); }; const fire = (h) => { const t = fns.get(h); fns.delete(h); t.fn(); }; const q = mod.makeUndoQueue({ delayMs: 5000, schedule, cancel, commit: (id) => committed.push(id) });";
      return [
        t('remove hides and schedules', `${has('makeUndoQueue')} ${PRE} q.remove(7); assert.deepStrictEqual(q.hidden(), [7]); assert.equal(fns.get(1).ms, 5000); fire(1); assert.deepStrictEqual(committed, [7]); assert.deepStrictEqual(q.hidden(), []);`),
        t('undo cancels while pending', `${has('makeUndoQueue')} ${PRE} q.remove(7); assert.equal(q.undo(7), true); assert.deepStrictEqual(cancelled, [1]); assert.deepStrictEqual(q.hidden(), []); assert.deepStrictEqual(committed, []);`),
        t('undo after commit is refused', `${has('makeUndoQueue')} ${PRE} q.remove(7); fire(1); assert.equal(q.undo(7), false, 'the delete already happened'); assert.deepStrictEqual(q.hidden(), []);`),
        t('flush commits once, in order', `${has('makeUndoQueue')} ${PRE} q.remove(3); q.remove(1); q.remove(3); q.flush(); assert.deepStrictEqual(committed, [3, 1]); assert.deepStrictEqual(cancelled, [1, 2]); assert.deepStrictEqual(q.hidden(), []); assert.equal(fns.size, 0);`),
      ];
    })(),
    hints: ['A Map from id to timer handle is the whole state; its insertion order is removal order.', 'The scheduled callback must forget the id before committing.', 'Clear the map in `flush` before committing, and cancel each timer.'],
    explanation: 'One map answers every question: is it pending, which timer to cancel, what to show as hidden, and in what order to flush. Forgetting the id when the timer fires is what makes a late Undo honest: it reports that the delete already happened instead of resurrecting a ghost row.',
    skills: ['closures', 'state-management'],
  }),
  spotEx({
    slug: 'spot-ghost-undo',
    title: 'Undo resurrects deleted rows',
    prompt: 'Clicking Undo 10 seconds after a delete (the window is 5 s) makes the row reappear in the list, but it is already gone on the server and errors when opened. Click the faulty line.',
    code: code`
      function makeUndoQueue({ delayMs, schedule, cancel, commit }) {
        const timers = new Map();
        return {
          remove(id) { if (!timers.has(id)) timers.set(id, schedule(() => commit(id), delayMs)); },
          undo(id) {
            if (!timers.has(id)) return false;
            cancel(timers.get(id));
            timers.delete(id);
            return true;
          },
        };
      }
    `,
    bugLines: [4],
    hints: ['What happens to the map entry when the timer fires?'],
    explanation: 'The callback scheduled on line 4 commits but never removes the id from `timers`, so `undo` still sees it as pending after the real delete. The callback must do `timers.delete(id)` before `commit(id)`.',
    skills: ['debugging', 'closures'],
  }),
  fnEx({
    slug: 'undo-toast',
    title: 'The toast text',
    prompt: 'Export `undoToast(count, singular, plural)`. Return `"<Singular> deleted"` (first letter upper-cased) for 1, `"<count> <plural> deleted"` otherwise, and `""` for 0.',
    fn: 'undoToast',
    starter: S('undoToast(count, singular, plural)'),
    solution: `export function undoToast(count, singular, plural) {
  if (count === 0) return '';
  if (count === 1) return singular[0].toUpperCase() + singular.slice(1) + ' deleted';
  return count + ' ' + plural + ' deleted';
}`,
    cases: [
      { args: [1, 'task', 'tasks'], expect: 'Task deleted' },
      { args: [3, 'task', 'tasks'], expect: '3 tasks deleted' },
      { args: [0, 'task', 'tasks'], expect: '' },
      { args: [2, 'person', 'people'], expect: '2 people deleted' },
    ],
    hints: ['Handle 0 and 1 before the general case.', "For 1, upper-case the first letter with `singular[0].toUpperCase() + singular.slice(1)`; for more, use `count + ' ' + plural + ' deleted'`."],
    explanation: 'Taking the plural as a parameter (instead of appending "s") keeps irregular nouns right. In a localised app this becomes a plural-aware message, but the shape is the same.',
    skills: ['data-transformation'],
  }),
  pureFnEx({
    slug: 'restore-response',
    title: 'Restore outcome → HTTP response',
    prompt: 'Export `restoreResponse(result)`. Map the result of a restore attempt to `{ status, body }`: `{ ok: true }` → `200` with body `{ restored: true }`; `not_found` → `404`; `not_deleted` and `expired` → `409`. Error bodies are `{ error: { code } }` with the error string as the code. (The window check itself is practised in *Data Access Layers*.)',
    fn: 'restoreResponse',
    starter: S('restoreResponse(result)'),
    solution: `export function restoreResponse(result) {
  if (result.ok) return { status: 200, body: { restored: true } };
  const status = result.error === 'not_found' ? 404 : 409;
  return { status, body: { error: { code: result.error } } };
}`,
    cases: [
      { args: [{ ok: true }], expect: { status: 200, body: { restored: true } } },
      { args: [{ ok: false, error: 'not_found' }], expect: { status: 404, body: { error: { code: 'not_found' } } } },
      { args: [{ ok: false, error: 'expired' }], expect: { status: 409, body: { error: { code: 'expired' } } } },
      { args: [{ ok: false, error: 'not_deleted' }], expect: { status: 409, body: { error: { code: 'not_deleted' } } } },
    ],
    hints: ['Only one failure is a missing resource; the others conflict with the current state of the row.', "`not_found` is 404 and every other error is 409. Error bodies are `{ error: { code } }`, using the error string as the code."],
    explanation: 'A task of another tenant and a missing task both answer 404, so restores cannot be used to probe ids. "Already restored" and "too late" are conflicts with current state, and the stable code lets the UI show the right message ("This task was already restored" or "The undo window has passed").',
    skills: ['http-semantics'],
    reviewOf: ref(M, 'undo-delete', 'restore-task'),
  }),
  codeEx({
    slug: 'restore-task',
    title: 'Challenge: restore and purge (real SQLite)',
    difficulty: 3,
    prompt: `Export two functions for \`tasks(id, owner_id, title, deleted_at)\` (\`db\` is a real \`node:sqlite\` \`DatabaseSync\`):

- \`restoreTask(db, id, ownerId, now, windowMs)\`: return \`{ ok: false, error: 'not_found' }\` when the row does not exist **for this owner**, \`'not_deleted'\` when \`deleted_at\` is NULL, \`'expired'\` when \`now - deleted_at > windowMs\`; otherwise set \`deleted_at = NULL\` and return \`{ ok: true }\`. Make the UPDATE itself conditional (owner, still deleted, still in the window) so a purge running at the same moment cannot race it; if it changes no row, report \`'expired'\`.
- \`purgeExpired(db, now, windowMs)\`: permanently delete every row with \`deleted_at IS NOT NULL AND deleted_at < now - windowMs\`; return the number of rows deleted.

Use placeholders for every value.`,
    starter: S('restoreTask(db, id, ownerId, now, windowMs)') + '\n' + S('purgeExpired(db, now, windowMs)'),
    solution: `export function restoreTask(db, id, ownerId, now, windowMs) {
  const row = db.prepare('SELECT deleted_at FROM tasks WHERE id = ? AND owner_id = ?').get(id, ownerId);
  if (!row) return { ok: false, error: 'not_found' };
  if (row.deleted_at === null) return { ok: false, error: 'not_deleted' };
  if (now - row.deleted_at > windowMs) return { ok: false, error: 'expired' };
  const info = db.prepare('UPDATE tasks SET deleted_at = NULL WHERE id = ? AND owner_id = ? AND deleted_at IS NOT NULL AND deleted_at >= ?').run(id, ownerId, now - windowMs);
  return info.changes ? { ok: true } : { ok: false, error: 'expired' };
}

export function purgeExpired(db, now, windowMs) {
  return Number(db.prepare('DELETE FROM tasks WHERE deleted_at IS NOT NULL AND deleted_at < ?').run(now - windowMs).changes);
}`,
    tests: [
      t('restore within the window', `${has('restoreTask')} ${DB} ${TRASH_SQL} assert.deepStrictEqual(mod.restoreTask(db, 3, 1, 10000, 5000), { ok: true }); assert.equal(db.prepare('SELECT deleted_at FROM tasks WHERE id = 3').get().deleted_at, null);`),
      t('restore errors', `${has('restoreTask')} ${DB} ${TRASH_SQL} assert.deepStrictEqual(mod.restoreTask(db, 2, 1, 10000, 5000), { ok: false, error: 'expired' }); assert.deepStrictEqual(mod.restoreTask(db, 1, 1, 10000, 5000), { ok: false, error: 'not_deleted' }); assert.deepStrictEqual(mod.restoreTask(db, 4, 1, 10000, 5000), { ok: false, error: 'not_found' }); assert.deepStrictEqual(mod.restoreTask(db, 99, 1, 10000, 5000), { ok: false, error: 'not_found' }); assert.equal(db.prepare('SELECT deleted_at FROM tasks WHERE id = 4').get().deleted_at, 9500);`),
      t('the write re-checks the window (race with purge or expiry)', `${has('restoreTask')} ${DB} ${TRASH_SQL} const orig = db.prepare.bind(db); let fired = false; db.prepare = (sql) => { if (/^\\s*UPDATE/i.test(sql) && !fired) { fired = true; orig('UPDATE tasks SET deleted_at = 1 WHERE id = 3').run(); } return orig(sql); }; assert.deepStrictEqual(mod.restoreTask(db, 3, 1, 10000, 5000), { ok: false, error: 'expired' }); assert.equal(db.prepare('SELECT deleted_at FROM tasks WHERE id = 3').get().deleted_at, 1, 'the expired row must stay deleted');`),
      t('the write is owner-scoped', `${has('restoreTask')} ${DB} ${TRASH_SQL} const orig = db.prepare.bind(db); let fired = false; db.prepare = (sql) => { if (/^\\s*UPDATE/i.test(sql) && !fired) { fired = true; orig('UPDATE tasks SET owner_id = 2 WHERE id = 3').run(); } return orig(sql); }; const out = mod.restoreTask(db, 3, 1, 10000, 5000); assert.equal(out.ok, false); assert.equal(db.prepare('SELECT deleted_at FROM tasks WHERE id = 3').get().deleted_at, 9000);`),
      t('purge removes only expired rows', `assert.equal(typeof mod.purgeExpired, 'function', 'export purgeExpired'); ${DB} ${TRASH_SQL} assert.equal(mod.purgeExpired(db, 10000, 5000), 1); assert.deepStrictEqual(plain(db.prepare('SELECT id FROM tasks ORDER BY id').all()).map((r) => r.id), [1, 3, 4]); assert.equal(mod.purgeExpired(db, 10000, 5000), 0); ${USABLE}`),
    ],
    hints: ['Look the row up by id AND owner, so other owners\' rows are simply not found.', 'Put the same conditions in the UPDATE\'s WHERE clause and check `changes`.', '`run(...).changes` tells you how many rows a DELETE removed.'],
    explanation: 'The SELECT gives precise error messages; the conditional UPDATE is what actually guarantees correctness, because it re-checks owner, deleted state and window at write time. The purge and the restore use the same window arithmetic, so a row is never purged while it can still be restored.',
    skills: ['data-integrity', 'authorization'],
  }),
  codeEx({
    slug: 'optimistic-delete-position',
    title: 'A failed delete puts the row back where it was',
    prompt: `Export \`async function deleteOptimistic(list, api, id)\`. \`list.get()\` returns the array of rows on screen (each has an \`id\`) and \`list.set(rows)\` replaces it. \`api.remove(id)\` returns a promise that rejects when the server refuses.

1. Before awaiting anything, remember the row and the ids of the rows ABOVE it (nearest first), then \`list.set\` the list without it.
2. On success return \`{ ok: true }\`.
3. On failure, put the row back into the CURRENT list (other rows may have been added or removed meanwhile): right after the nearest row that was above it and is still on screen, or at the top if none is. Do not restore an old copy of the whole list, which would undo other changes. Return \`{ ok: false, error: err.message }\`; never throw.

Do not modify the arrays you get from \`list.get()\`.`,
    starter: 'export async function deleteOptimistic(list, api, id) {\n  // your code here\n}\n',
    solution: `export async function deleteOptimistic(list, api, id) {
  const rows = list.get();
  const index = rows.findIndex((r) => r.id === id);
  if (index === -1) return { ok: true };
  const row = rows[index];
  const above = rows.slice(0, index).map((r) => r.id).reverse();
  list.set(rows.filter((r) => r.id !== id));
  try {
    await api.remove(id);
    return { ok: true };
  } catch (err) {
    const current = list.get();
    const anchor = above.find((a) => current.some((r) => r.id === a));
    const at = anchor === undefined ? 0 : current.findIndex((r) => r.id === anchor) + 1;
    list.set([...current.slice(0, at), row, ...current.slice(at)]);
    return { ok: false, error: err.message };
  }
}`,
    tests: [
      t('the row disappears at once and comes back in place on failure', `${has('deleteOptimistic')} ${DEL_PRE} const done = mod.deleteOptimistic(list, api, 3); await null; assert.deepStrictEqual(ids(), [1, 2, 4], 'remove the row before awaiting the server'); api.calls[0].reject(new Error('forbidden')); assert.deepStrictEqual(await done, { ok: false, error: 'forbidden' }); assert.deepStrictEqual(ids(), [1, 2, 3, 4], 'the row must return to its old position, not the end'); assert.deepStrictEqual(list.get()[2], { id: 3, title: 'Three' });`),
      t('success keeps it removed', `${has('deleteOptimistic')} ${DEL_PRE} const done = mod.deleteOptimistic(list, api, 1); await null; api.calls[0].resolve(); assert.deepStrictEqual(await done, { ok: true }); assert.deepStrictEqual(ids(), [2, 3, 4]);`),
      t('edge: other changes made meanwhile survive the rollback', `${has('deleteOptimistic')} ${DEL_PRE} const done = mod.deleteOptimistic(list, api, 3); await null; list.set([{ id: 9, title: 'New' }, ...list.get()]); api.calls[0].reject(new Error('locked')); await done; assert.deepStrictEqual(ids(), [9, 1, 2, 3, 4], 'a row added while the delete was in flight must stay, and 3 goes back after 2');`),
      t('edge: the neighbour above is gone too, or the row was first', `${has('deleteOptimistic')} ${DEL_PRE} const a = mod.deleteOptimistic(list, api, 2); const b = mod.deleteOptimistic(list, api, 3); await null; assert.deepStrictEqual(ids(), [1, 4]); api.calls[1].reject(new Error('no')); await b; assert.deepStrictEqual(ids(), [1, 3, 4], '2 is still removed, so 3 goes after the next row above it'); api.calls[0].resolve(); await a; const c = mod.deleteOptimistic(list, api, 1); await null; api.calls[2].reject(new Error('no')); await c; assert.deepStrictEqual(ids(), [1, 3, 4], 'the first row goes back to the top');`),
    ],
    hints: ['Record `above`: the ids before the row, nearest first, and remove the row before the `await`.', 'On failure, read the current list, find the first id of `above` that is still there, and insert right after it (index 0 if none).'],
    explanation: 'An optimistic delete is only honest if a refusal restores the list the user would expect, and the expected place is where the row was, not the bottom of the list. Anchoring to the neighbour above works even after other rows were added or removed meanwhile, which restoring an old snapshot of the whole list would undo. Doing the removal before the `await` is what makes the delete feel instant in the first place.',
    skills: ['optimistic-updates', 'immutability'],
  }),
  matchEx({
    slug: 'match-undo-designs',
    title: 'Undo design → trade-off',
    prompt: 'Match each delete design with its main trade-off.',
    pairs: [
      ['Confirmation dialog, then hard delete', 'slow and still irreversible'],
      ['Deferred client-side delete', 'other devices see the row for a few seconds'],
      ['Server soft delete with restore window', 'needs a purge job and deleted-aware queries'],
      ['Soft delete with no purge', 'deleted data piles up and retention breaks'],
    ],
    hints: ['Each design trades simplicity for correctness somewhere.'],
    explanation: 'Dialogs are irreversible friction; deferred deletes are simple but local; soft deletes are correct everywhere but need purging and query discipline.',
    skills: ['data-integrity'],
  }),
  flashcard({
    slug: 'card-flush-pagehide',
    front: 'With deferred client-side deletes, what must happen when the user closes the tab during the undo window?',
    back: 'Flush the pending deletes as soon as the page is hidden (`visibilitychange` to hidden, plus `pagehide`): send them with `fetch(..., { method: "DELETE", keepalive: true })`, because timers die with the page. `sendBeacon` only sends POST requests.',
    explanation: 'Without a flush, a delete the user saw succeed simply never happens.',
  }),
  writtenEx({
    slug: 'choose-undo-design',
    title: 'Choose the delete and undo design',
    difficulty: 2,
    prompt: 'You own the delete flow for three entities in a project-management app: (1) comments, (2) tasks, (3) whole projects with thousands of tasks. For each, choose a confirmation dialog, deferred client-side delete, or server soft delete with restore, give the undo window, and say what else must handle deleted rows (lists, counts, search, unique names, retention).',
    starter: 'Comments:\n\nTasks:\n\nProjects:\n\nCross-cutting:\n',
    solution: `Comments: server soft delete with a short window (about 10 s, Undo toast), or deferred client delete if comments are low-stakes and single-device. Lists exclude deleted comments; the thread shows "comment deleted" placeholders if replies exist.

Tasks: server soft delete with Undo toast plus a Trash view for 30 days; restore endpoint scoped by owner/project; purge job after 30 days. Counts, search indexes, board columns and "due today" queries must exclude deleted_at IS NOT NULL; unique constraints (e.g. task keys) must either ignore deleted rows (partial unique index WHERE deleted_at IS NULL) or keep the key reserved until purge.

Projects: confirmation dialog that requires typing the project name (high blast radius), then soft delete of the project only; its tasks are hidden through the project's deleted flag rather than updated one by one; restore within 30 days restores everything at once; purge runs as a background job in batches. Notify members.

Cross-cutting: one repository scope ("not deleted") used by every query, tests that deleted rows never appear in counts/search, retention policy documented (purge = real erasure for privacy requests), and audit entries for delete/restore/purge.`,
    rubric: [
      { id: 'per-entity', label: 'Chooses a design per entity with a reason tied to stakes and blast radius (stronger confirmation for projects).' },
      { id: 'windows', label: 'Gives concrete undo/trash windows and a purge mechanism.' },
      { id: 'queries', label: 'Names the queries that must exclude deleted rows (lists, counts, search) and the unique-constraint problem.' },
      { id: 'cascade', label: 'Handles project children without updating thousands of rows one by one, and restores them together.' },
    ],
    hints: ['Blast radius decides how much friction is worth it.'],
    explanation: 'There is no single right delete UX. Small, frequent deletes want undo; huge ones want deliberate confirmation plus recovery. Soft deletes are only correct if every query respects them.',
    skills: ['data-integrity', 'schema-design'],
  }),
  stepsEx({
    slug: 'worked-soft-undo',
    title: 'Undo with a server-side soft delete',
    prompt: 'The user deletes task 7 and clicks Undo 3 seconds later. Follow the requests.',
    steps: [
      { text: '`DELETE /tasks/7` sets `deleted_at = now` (scoped by owner) and returns 204. The list removes the row and shows "Task deleted · Undo".',
        question: 'Another device refreshes its list one second later. Does it show task 7?',
        options: ['No, because lists exclude soft-deleted rows', 'Yes, it keeps showing the task until the undo window has passed', 'Only if it is in the same browser'], answer: 0 },
      { text: 'Every device agrees immediately. The user clicks Undo: `POST /tasks/7/restore`.',
        question: 'What does the restore check before clearing `deleted_at`?',
        options: ['Owner, still deleted, and still inside the window', 'Only that the id exists', 'Nothing; restore always succeeds because the user just deleted it'], answer: 0 },
      { text: 'The conditional UPDATE re-checks all three. It succeeds, the toast disappears, and the row reappears in place. Thirty days later, the purge job permanently removes rows deleted before the window, which is also when a privacy erasure really completes.' },
    ],
    hints: ['Delete → hidden everywhere; restore → re-checked at write time.'],
    explanation: 'Server-side soft delete makes undo a normal, authorised write, and it keeps every device consistent.',
    skills: ['data-integrity'],
  }),
]);

export default module_(M, 'Inline Edits & Undoable Deletes', [inlineEdit, undoDelete]);
