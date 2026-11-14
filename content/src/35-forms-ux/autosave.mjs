// Wave 15 round 2 (agent c08, rv-reinforce-a gap 15): "Unsaved changes and autosave": dirty tracking, beforeunload,
// versioned autosave with 409. The validator is fullstack-crud's `validate(body, spec)` (course 15), injected into the
// learner's code; this lesson builds no validator of its own.
import { lesson, quiz, spotEx, writtenEx, fnEx, codeEx, retrieve, code } from '../_lib.mjs';
import { domEx } from '../_dom.mjs';

// fullstack-crud/integration/validation-pipeline/validate-body, verbatim (the course 15 reference).
const VALIDATE = `function validate(body, spec) {
  const errors = {};
  for (const [field, rules] of Object.entries(spec)) {
    const value = body[field];
    if (value === undefined) { if (rules.required) errors[field] = ['required']; continue; }
    if (rules.type && typeof value !== rules.type) { errors[field] = ['expected ' + rules.type]; continue; }
    const fieldErrors = [];
    if (rules.min !== undefined && value < rules.min) fieldErrors.push('must be >= ' + rules.min);
    if (rules.max !== undefined && value > rules.max) fieldErrors.push('must be <= ' + rules.max);
    if (rules.enum && !rules.enum.includes(value)) fieldErrors.push('must be one of: ' + rules.enum.join(', '));
    if (rules.pattern && !new RegExp(rules.pattern).test(value)) fieldErrors.push('invalid format');
    if (fieldErrors.length > 0) errors[field] = fieldErrors;
  }
  if (Object.keys(errors).length === 0) return { ok: true };
  return { ok: false, errors };
}`;
const SPEC = "{ title: { required: true, type: 'string', pattern: '\\\\S' }, priority: { type: 'number', min: 0, max: 5 } }";

const KIT = `
${VALIDATE}
const spec = ${SPEC};
const timers = (() => {
  let now = 0; let next = 0; const queue = new Map();
  return {
    setTimeout(fn, ms) { queue.set(++next, { at: now + ms, fn }); return next; },
    clearTimeout(id) { queue.delete(id); },
    tick(ms) { now += ms; for (const [id, t] of [...queue].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now && queue.has(id)) { queue.delete(id); t.fn(); } },
    get pending() { return queue.size; },
  };
})();
const calls = [];
const save = (values, opts) => new Promise((resolve, reject) => { calls.push({ values, opts, resolve, reject }); });
const flush = () => new Promise((r) => setTimeout(r, 0));
const start = (extra = {}) => mod.createAutosave({ save, validate, spec, initial: { title: 'Plan', priority: 1 }, version: 3, delay: 800, timers, ...extra });
`;

const autosave = codeEx({
  slug: 'autosave-controller',
  title: 'Autosave with a version and a 409',
  tier: 'core',
  difficulty: 2,
  skills: ['async-control-flow', 'crud-validation'],
  prompt: code`
    Export \`createAutosave({ save, validate, spec, initial, version, delay, timers })\` for an edit form. \`validate(values, spec)\` is
    the course 15 validator (\`{ ok: true }\` or \`{ ok: false, errors }\`); \`save(values, { version })\` returns a promise for
    \`{ status: 200, version }\` or \`{ status: 409, current }\` (someone else saved first) and rejects on a network error;
    \`timers\` has \`setTimeout\`/\`clearTimeout\`. Return \`{ edit(values), getState() }\`; the state is
    \`{ status, version, values, errors, theirs }\`, starting as \`{ status: 'saved', version, values: initial, errors: {}, theirs: null }\`.

    - \`edit(values)\`: store the values and cancel any scheduled save. In \`'conflict'\` nothing else happens (the user must resolve it).
      While a save is in flight, only the values change. Otherwise: values equal to the last **saved** values (compare with
      \`JSON.stringify\`) → \`'saved'\`; anything else → \`'dirty'\`, and schedule a save after \`delay\` ms.
    - The scheduled save validates first: not ok → \`'invalid'\` with its \`errors\`, nothing sent. Ok → \`'saving'\`, \`errors: {}\`, and
      \`save(values, { version })\`.
    - \`200\`: those values are now the saved ones and \`version\` is the new one. If the user typed meanwhile → \`'dirty'\` and schedule
      again, else \`'saved'\`. \`409\` → \`'conflict'\` with \`theirs\` = the server's \`current\`, the user's values kept. Rejection → \`'error'\`
      (the next edit schedules again).
  `,
  starter: code`
    export function createAutosave({ save, validate, spec, initial, version, delay, timers }) {
      let state = { status: 'saved', version, values: initial, errors: {}, theirs: null };
      return {
        getState: () => state,
        edit(values) {
          // your code here
        },
      };
    }
  `,
  solution: code`
    export function createAutosave({ save, validate, spec, initial, version, delay, timers }) {
      let state = { status: 'saved', version, values: initial, errors: {}, theirs: null };
      let saved = initial;
      let timer = null;
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      const set = (patch) => { state = { ...state, ...patch }; };
      const schedule = () => { timer = timers.setTimeout(flush, delay); };

      async function flush() {
        timer = null;
        const values = state.values;
        const check = validate(values, spec);
        if (!check.ok) return set({ status: 'invalid', errors: check.errors });
        set({ status: 'saving', errors: {} });
        try {
          const res = await save(values, { version: state.version });
          if (res.status === 409) return set({ status: 'conflict', theirs: res.current });
          saved = values;
          set({ version: res.version });
          if (same(state.values, saved)) set({ status: 'saved' });
          else { set({ status: 'dirty' }); schedule(); }
        } catch {
          set({ status: 'error' });
        }
      }

      return {
        getState: () => state,
        edit(values) {
          if (timer !== null) { timers.clearTimeout(timer); timer = null; }
          set({ values });
          if (state.status === 'conflict' || state.status === 'saving') return;
          if (same(values, saved)) return set({ status: 'saved' });
          set({ status: 'dirty' });
          schedule();
        },
      };
    }
  `,
  tests: [
    { name: 'an edit is dirty, then saved once after the delay with the loaded version', code: `${KIT}
assert.equal(typeof mod.createAutosave, 'function', 'export a function named createAutosave');
const a = start();
assert.deepStrictEqual(a.getState(), { status: 'saved', version: 3, values: { title: 'Plan', priority: 1 }, errors: {}, theirs: null });
a.edit({ title: 'Plan B', priority: 1 });
assert.equal(a.getState().status, 'dirty');
timers.tick(799);
assert.equal(calls.length, 0, 'wait for the full delay');
timers.tick(1);
assert.equal(calls.length, 1);
assert.deepStrictEqual(calls[0].values, { title: 'Plan B', priority: 1 });
assert.deepStrictEqual(calls[0].opts, { version: 3 });
assert.equal(a.getState().status, 'saving');
calls[0].resolve({ status: 200, version: 4 });
await flush();
assert.equal(a.getState().status, 'saved');
assert.equal(a.getState().version, 4);` },
    { name: 'typing again restarts the timer; one save carries the last values', code: `${KIT}
const a = start();
a.edit({ title: 'P', priority: 1 });
timers.tick(500);
a.edit({ title: 'Pl', priority: 1 });
timers.tick(500);
a.edit({ title: 'Plan C', priority: 1 });
timers.tick(800);
assert.equal(calls.length, 1);
assert.deepStrictEqual(calls[0].values, { title: 'Plan C', priority: 1 });` },
    { name: 'editing back to the saved values is clean again and sends nothing', code: `${KIT}
const a = start();
a.edit({ title: 'Plan!', priority: 1 });
a.edit({ title: 'Plan', priority: 1 });
assert.equal(a.getState().status, 'saved');
timers.tick(2000);
assert.equal(calls.length, 0);
assert.equal(timers.pending, 0, 'cancel the scheduled save');` },
    { name: 'invalid values are not sent; fixing them saves', code: `${KIT}
const a = start();
a.edit({ title: '   ', priority: 9 });
timers.tick(800);
assert.equal(calls.length, 0, 'validate before sending');
assert.deepStrictEqual(a.getState().errors, { title: ['invalid format'], priority: ['must be <= 5'] });
assert.equal(a.getState().status, 'invalid');
a.edit({ title: 'Fixed', priority: 5 });
timers.tick(800);
assert.equal(calls.length, 1);
assert.deepStrictEqual(a.getState().errors, {});` },
    { name: "a 409 keeps the user's values, stores theirs, and stops autosaving", code: `${KIT}
const a = start();
a.edit({ title: 'Mine', priority: 2 });
timers.tick(800);
calls[0].resolve({ status: 409, current: { title: 'Theirs', priority: 4 } });
await flush();
assert.equal(a.getState().status, 'conflict');
assert.deepStrictEqual(a.getState().theirs, { title: 'Theirs', priority: 4 });
assert.deepStrictEqual(a.getState().values, { title: 'Mine', priority: 2 });
assert.equal(a.getState().version, 3, 'the version only moves on a successful save');
a.edit({ title: 'Mine, again', priority: 2 });
timers.tick(5000);
assert.equal(calls.length, 1, 'never overwrite the other edit automatically');
assert.equal(a.getState().status, 'conflict');
a.edit({ title: 'Plan', priority: 1 });
assert.equal(a.getState().status, 'conflict', 'even values equal to the last saved ones leave the conflict to the user');` },
    { name: 'edits during a save are saved next, with the new version', code: `${KIT}
const a = start();
a.edit({ title: 'One', priority: 1 });
timers.tick(800);
a.edit({ title: 'Two', priority: 1 });
assert.equal(a.getState().status, 'saving');
assert.equal(timers.pending, 0, 'no second save while one is in flight');
calls[0].resolve({ status: 200, version: 4 });
await flush();
assert.equal(a.getState().status, 'dirty');
timers.tick(800);
assert.equal(calls.length, 2);
assert.deepStrictEqual(calls[1].values, { title: 'Two', priority: 1 });
assert.deepStrictEqual(calls[1].opts, { version: 4 });` },
    { name: 'a network error leaves the edit unsaved until the next edit', code: `${KIT}
const a = start();
a.edit({ title: 'Offline', priority: 1 });
timers.tick(800);
calls[0].reject(new Error('network'));
await flush();
assert.equal(a.getState().status, 'error');
assert.equal(a.getState().version, 3);
a.edit({ title: 'Offline!', priority: 1 });
assert.equal(a.getState().status, 'dirty');
timers.tick(800);
assert.equal(calls.length, 2);` },
  ],
  hints: [
    'Keep `saved` (the last values the server accepted) separate from `state.values` (what the user sees).',
    'Read `state.version` when you send, and replace it only on a 200.',
    'After a 200, compare the current values with what you sent: the user may have typed during the save.',
  ],
  explanation: 'Autosave is optimistic concurrency from the form side: the version you loaded travels with every save, and the server answers 409 when someone else saved first. The one thing autosave must never do is resolve a conflict by itself, because the next automatic save would silently overwrite the other person\'s edit. Validation reuses the API\'s own spec and validator, so the form and the server cannot disagree about what is valid.',
});

const NOTE = '<form id="note">\n  <label>Title <input name="title" value="Plan"></label>\n  <label>Notes <textarea name="notes">Draft</textarea></label>\n  <button type="submit">Save</button>\n</form>\n<p id="save-status" role="status">All changes saved</p>';

const DOM_KIT = `
const saves = [];
const saveFn = (values) => new Promise((resolve, reject) => { saves.push({ values, resolve, reject }); });
const leave = () => { const ev = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(ev); return ev.defaultPrevented; };
const status = () => getByRole('status').textContent;
const title = () => getByLabelText('Title');
const edit = (label, value) => fireEvent.input(getByLabelText(label), { target: { value } });
`;

const unsavedWarning = domEx({
  slug: 'dom-unsaved-warning', title: 'Warn only while something is unsaved', tier: 'core',
  html: NOTE,
  prompt: [
    'Real DOM. The form:',
    '```html\n' + NOTE + '\n```',
    'Export `mount({ save })`; `save({ title, notes })` returns a promise. Remember the values on the page when `mount` runs as the **saved** values.',
    '1. On every `input` event, compare the form\'s current `{ title, notes }` with the saved values. Different: status `Unsaved changes`, and a `beforeunload` listener on `window` that calls `event.preventDefault()`. Equal again (the user undid the edit): status `All changes saved` and **no** listener (remove it).',
    '2. On submit (no page load): status `Saving…`, call `save(values)`. On success those values become the saved ones; set the status from a fresh comparison (the user may have typed meanwhile) and keep the listener only if still different. On failure: status `Could not save. Your changes are still here.` and keep the listener.',
  ].join('\n\n'),
  starter: code`
    export function mount({ save }) {
      const form = document.querySelector('#note');
      const status = document.querySelector('#save-status');
      window.addEventListener('beforeunload', (event) => event.preventDefault());
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        await save({ title: form.elements.title.value, notes: form.elements.notes.value });
        status.textContent = 'All changes saved';
      });
    }
  `,
  solution: code`
    export function mount({ save }) {
      const form = document.querySelector('#note');
      const status = document.querySelector('#save-status');
      const read = () => ({ title: form.elements.title.value, notes: form.elements.notes.value });
      let saved = read();
      const warn = (event) => event.preventDefault();
      let warning = false;

      function refresh() {
        const dirty = JSON.stringify(read()) !== JSON.stringify(saved);
        status.textContent = dirty ? 'Unsaved changes' : 'All changes saved';
        if (dirty && !warning) window.addEventListener('beforeunload', warn);
        if (!dirty && warning) window.removeEventListener('beforeunload', warn);
        warning = dirty;
      }

      form.addEventListener('input', refresh);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const values = read();
        status.textContent = 'Saving…';
        try {
          await save(values);
          saved = values;
          refresh();
        } catch {
          status.textContent = 'Could not save. Your changes are still here.';
        }
      });
    }
  `,
  tests: [
    { name: 'a fresh form lets the user leave', code: DOM_KIT + `assert.equal(typeof mod.mount, 'function', 'export a function named mount');
mod.mount({ save: saveFn });
assert.equal(leave(), false, 'nothing is unsaved yet');
assert.equal(status(), 'All changes saved');` },
    { name: 'an edit warns on leaving', code: DOM_KIT + `mod.mount({ save: saveFn });
edit('Title', 'Plan B');
assert.equal(status(), 'Unsaved changes');
assert.equal(leave(), true);` },
    { name: 'undoing the edit removes the warning', code: DOM_KIT + `mod.mount({ save: saveFn });
edit('Title', 'Planx');
edit('Title', 'Plan');
assert.equal(status(), 'All changes saved');
assert.equal(leave(), false, 'dirty means different from the saved values, not "was touched"');` },
    { name: 'saving clears the warning', code: DOM_KIT + `mod.mount({ save: saveFn });
edit('Title', 'Plan B');
await userEvent.click(getByRole('button', { name: 'Save' }));
assert.equal(status(), 'Saving…');
assert.deepStrictEqual(saves[0].values, { title: 'Plan B', notes: 'Draft' });
saves[0].resolve({ ok: true });
await waitFor(() => assert.equal(status(), 'All changes saved'));
assert.equal(leave(), false);
edit('Title', 'Plan B!');
assert.equal(status(), 'Unsaved changes', 'compare with the newly saved values');
edit('Title', 'Plan B');
assert.equal(status(), 'All changes saved');` },
    { name: 'typing during the save keeps the warning', code: DOM_KIT + `mod.mount({ save: saveFn });
edit('Title', 'Plan B');
await userEvent.click(getByRole('button', { name: 'Save' }));
edit('Notes', 'Draft more');
saves[0].resolve({ ok: true });
await waitFor(() => assert.equal(status(), 'Unsaved changes'));
assert.equal(leave(), true);` },
    { name: 'a failed save keeps the changes and the warning', code: DOM_KIT + `mod.mount({ save: saveFn });
edit('Title', 'Plan B');
await userEvent.click(getByRole('button', { name: 'Save' }));
saves[0].reject(new Error('offline'));
await waitFor(() => assert.equal(status(), 'Could not save. Your changes are still here.'));
assert.equal(title().value, 'Plan B');
assert.equal(leave(), true);` },
  ],
  hints: ['Keep one named listener function, so `removeEventListener` can find it again.', 'Recompute "dirty" from the page and the saved values every time; never keep a "was edited" flag.'],
  explanation: 'A `beforeunload` warning that fires when nothing is unsaved trains users to click "Leave" without reading, and an always-on listener also stops some browsers from keeping the page in the back-forward cache. So the listener exists only while the form differs from what the server last accepted. Comparing with the saved values (not with "the user typed something") is what makes undo and save both clean the form.',
  skills: ['dom-events', 'forms'],
});

export const autosaveLesson = lesson('unsaved-changes', 'Unsaved Changes and Autosave', `
> **Retrieve first (course 15).** The API validates every body with one spec and collects every field error (${'[Full-Stack CRUD: the validation pipeline](/lesson/fullstack-crud/integration/validation-pipeline)'}), and a conditional update carries the version it was based on, so a stale write is refused (${'[Full-Stack CRUD: caching and idempotency](/lesson/fullstack-crud/api-patterns/caching-idempotency)'}); the first two items check both. This lesson builds the form side of both: dirty tracking, a leave warning, and an autosave that sends its version and handles the refusal.

## Dirty means "different from what the server has"

A form is **dirty** when its current values differ from the values the server last accepted: not when the user touched a field, and not when the values differ from the page's first load. Compare with the **last saved** snapshot, and undoing an edit or finishing a save both make the form clean again.

## Warn before leaving, only while dirty

\`window.addEventListener('beforeunload', (e) => e.preventDefault())\` makes the browser ask "Leave site? Changes you made may not be saved." Browsers show their own wording, not yours. Add the listener when the form becomes dirty and **remove** it when it is clean: a warning that always fires is ignored, and an always-on listener can stop the browser from caching the page for the Back button.

## Autosave: debounce, validate, send the version, respect 409

1. **Debounce** edits (save 800 ms after the last keystroke) and keep one save in flight at a time.
2. **Validate with the API's spec** before sending, using the same \`validate(body, spec)\`; an invalid draft stays local with its field errors.
3. **Send the version you loaded** (\`version: 3\`, or \`If-Match: "v3"\`). If someone else saved in the meantime, the server answers **409 Conflict** (or 412 with \`If-Match\`).
4. **On 409, stop.** Keep the user's text, show "Someone else changed this note" with their version, and let the user choose. Never retry with the new version automatically: that silently overwrites the other edit.
5. After a 200, compare again: the user may have typed during the save, and that edit still needs saving.

### Worked example: the 200 path

\`\`\`js
const res = await save(values, { version });   // values = what was sent
saved = values;                                // 1. the server now has these
version = res.version;                         // 2. the next save is based on this
status = same(current, saved) ? 'saved' : 'dirty';  // 3. typed during the save?
\`\`\`

### Common mistakes

- A \`beforeunload\` listener added on load and never removed.
- Comparing with the first-load values, so the form stays dirty after a save.
- Clearing the user's input after a failed or conflicting save.
- Treating 409 as an error to retry, which turns a conflict into a lost update.
`, [
  retrieve('fullstack-crud/api-patterns/etags-and-idempotency-keys', quiz({
    slug: 'quiz-stale-write',
    title: 'Two tabs, one note',
    prompt: 'Tab A and tab B both loaded note 7 at version 3. Tab A saves (now version 4). Tab B then saves with `If-Match: "3"`. What should the API do?',
    options: [
      'Save tab B\'s body, because the last write wins and tab B is the newer request',
      'Refuse with 412 (or 409 for a body version): it is based on version 3',
      'Merge both bodies field by field and return the merged note with version 5',
      'Return 304 Not Modified, because the version tab B sent is already known to the server',
    ],
    answer: 1,
    skills: ['crud-validation'],
    explanation: 'Retrieves Full-Stack CRUD. A conditional update only applies when the version still matches; otherwise the server refuses (412 for `If-Match`, 409 when the version travels in the body) and the client decides what to do. "Last write wins" is the lost-update bug.',
  })),
  retrieve('fullstack-crud/integration/validate-at-the-edge', quiz({
    slug: 'quiz-same-spec',
    title: 'Which validator does the form use?',
    prompt: 'The API validates note bodies with `validate(body, spec)` and one `spec` object. The autosave in the edit form needs to know whether a draft is valid. What should it use?',
    options: [
      'A separate set of client rules, so the form can be stricter than the API',
      'The same `validate` function and the same `spec`, shared by client and server',
      'No client validation: send every draft and display whatever 400 comes back',
      'HTML `required` and `pattern` attributes only, since they cannot drift from the API',
    ],
    answer: 1,
    skills: ['crud-validation'],
    explanation: 'Retrieves the validation pipeline. One spec and one validator, imported by both sides, cannot disagree; the client runs it for fast feedback and to avoid sending drafts it knows will fail, and the server still runs it as the authority. HTML attributes are a good first layer but they are a second copy of the rules.',
  })),
  quiz({
    slug: 'quiz-beforeunload-when',
    title: 'When to register beforeunload',
    tier: 'core',
    prompt: 'An edit form wants to warn people who close the tab with unsaved changes. When should it have a `beforeunload` listener?',
    options: [
      'From page load until the user leaves, so the warning can never be missed by mistake',
      'Only while the form differs from the last saved values, removed again when clean',
      'Only while a save request is in flight, so that leaving cannot cancel the request',
      'Never: browsers show this prompt on their own whenever an input field has a value',
    ],
    answer: 1,
    skills: ['dom-events'],
    explanation: 'A prompt that appears when nothing is at stake teaches users to dismiss it. Adding the listener only while dirty (and removing it after a save or an undo) keeps the warning meaningful, and lets browsers keep the page in the back-forward cache the rest of the time.',
  }),
  fnEx({
    slug: 'changed-fields',
    title: 'Which fields are unsaved?',
    tier: 'extra',
    fn: 'changedFields',
    prompt: 'Export `changedFields(saved, current)`: the sorted list of keys (from either object) whose values differ. Compare each value with `JSON.stringify`, so arrays and nested objects compare by content. Neither input is changed.',
    cases: [
      { args: [{ title: 'Plan', notes: 'x' }, { title: 'Plan', notes: 'x' }], expect: [] },
      { args: [{ title: 'Plan', notes: 'x' }, { title: 'Plan B', notes: 'x' }], expect: ['title'] },
      { args: [{ tags: ['a', 'b'] }, { tags: ['a', 'b'] }], expect: [] },
      { args: [{ tags: ['a', 'b'] }, { tags: ['b', 'a'] }], expect: ['tags'] },
      { args: [{ title: 'A' }, { title: 'A', due: '2026-01-01' }], expect: ['due'] },
      { args: [{ z: 1, a: 1, m: 1 }, { z: 2, a: 2, m: 1 }], expect: ['a', 'z'] },
      { args: [{ n: 0 }, { n: '0' }], expect: ['n'] },
    ],
    starter: 'export function changedFields(saved, current) {\n  // keys from both objects, compared by JSON.stringify, sorted\n}\n',
    solution: code`
      export function changedFields(saved, current) {
        const keys = new Set([...Object.keys(saved), ...Object.keys(current)]);
        return [...keys].filter((k) => JSON.stringify(saved[k]) !== JSON.stringify(current[k])).sort();
      }
    `,
    hints: ['Union the keys first: a field added to the form is a change too.', '`0` and `"0"` stringify differently, which is what you want for a form that stores numbers.'],
    explanation: 'Field-level dirtiness lets the UI mark the changed fields and send a minimal PATCH. Comparing against the saved snapshot, not the initial load, is the whole trick; `JSON.stringify` is enough for form values, which are plain data.',
    skills: ['data-transformation'],
  }),
  autosave,
  unsavedWarning,
  spotEx({
    slug: 'spot-dirty-after-save',
    title: 'Still "Unsaved changes" after saving',
    prompt: 'After a successful save, the next keystroke shows "Unsaved changes" even when the user types the saved text back, and leaving the page warns forever. Click the line where the fix belongs.',
    code: code`
      let saved = readForm(form);
      form.addEventListener('input', () => {
        status.textContent = same(readForm(form), saved) ? 'All changes saved' : 'Unsaved changes';
      });
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const values = readForm(form);
        await api.save(values);
        status.textContent = 'All changes saved';
      });`,
    bugLines: [8, 9],
    hints: ['Which values does the input handler compare against after the save?'],
    explanation: 'The save succeeds but `saved` still holds the first-load values, so the comparison is against stale data. After `await api.save(values)`, set `saved = values` (line 8–9), then derive the status from a fresh comparison.',
    skills: ['debugging', 'forms'],
  }),
  quiz({
    slug: 'quiz-autosave-409',
    title: 'The autosave got a 409',
    tier: 'extra',
    prompt: 'Your autosave sent version 3 and got **409** with the server\'s current note (version 4, edited by a colleague). What should the form do next?',
    options: [
      'Retry at once with version 4, so the user\'s text is saved before anything else can be lost',
      'Keep the user\'s text, show their version, stop autosaving, and let the user choose',
      'Replace the form with the server\'s version, since the server is the source of truth',
      'Show "Save failed" and clear the form, so the user reloads and starts from version 4',
    ],
    answer: 1,
    skills: ['crud-validation', 'forms'],
    explanation: 'A 409 is information, not an error: two people edited the same thing. Retrying with the new version overwrites the colleague silently; replacing the form throws away the user\'s work. Keep both visible and let a human decide (keep mine, take theirs, or merge).',
  }),
  writtenEx({
    slug: 'explain-autosave-conflict', title: 'Explain it back: dirty state and the 409', tier: 'core', difficulty: 2,
    prompt: 'In 2–3 sentences, explain why an autosave sends the version it loaded and what the form does when the server answers 409, and why "dirty" is measured against the last saved values.',
    solution: 'The version lets the server notice that someone else saved first; it answers 409 instead of letting this save silently overwrite their edit. The form keeps the user\'s text, shows the other version and stops autosaving until the user chooses. Dirty is compared with the last saved values so a save or an undo makes the form clean again.',
    rubric: [
      { id: 'version-detects', label: 'Says the version (or If-Match) lets the server detect a stale write and refuse it, which prevents a lost update.' },
      { id: 'on-409', label: 'Says the form keeps the user\'s input, shows the conflict and does not retry automatically.' },
      { id: 'saved-snapshot', label: 'Says dirty compares with the last saved values, so saving or undoing makes the form clean (and removes the leave warning).' },
    ],
    explanation: 'Autosave turns every keystroke into a potential write, so it needs the same concurrency rule as the API, applied from the form.',
    skills: ['forms', 'crud-validation'],
  }),
]);
