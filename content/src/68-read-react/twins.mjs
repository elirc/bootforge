// Wave 15 (c19b, review D-07): "now fix it" twins graded in **real React** (React 18 + jsdom + Testing Library).
// Each entry is the option object for huntFix(hunts, '<spot slug>', TWINS['<spot slug>']); the starter is the code
// the learner hunted in (decoys included). These runs also cross-check the build-time simulator against React.

// Responses resolved by the test, in the order it chooses (no real timers): mod.api.getProject is replaced
// for the duration of one test and restored afterwards.
const controlled = `
  const realGet = mod.api.getProject;
  const pending = [];
  mod.api.getProject = (id) => { mod.api.calls++; return new Promise((resolve, reject) => { pending.push({ id, resolve: () => (id === 404 ? reject(new Error('Project not found')) : resolve({ id, name: 'Project ' + id })) }); }); };
  const answer = async (id) => { const i = pending.findIndex((p) => p.id === id); assert.ok(i >= 0, 'no request in flight for ' + id); const [p] = pending.splice(i, 1); await rtl.act(async () => { p.resolve(); await null; await null; }); };
  const heading = () => document.querySelector('h1')?.textContent ?? document.body.textContent;
`;
// A fake setTimeout/clearTimeout for the debounce: each pending timer fires in its own act().
const fakeTimers = `
  const realSet = globalThis.setTimeout;
  const realClear = globalThis.clearTimeout;
  const timers = new Map();
  let nextTimer = 1;
  globalThis.setTimeout = (fn) => { const id = nextTimer++; timers.set(id, fn); return id; };
  globalThis.clearTimeout = (id) => { timers.delete(id); };
  const runTimers = () => { for (const [id, fn] of [...timers]) { timers.delete(id); rtl.act(() => fn()); } };
  const restore = () => { globalThis.setTimeout = realSet; globalThis.clearTimeout = realClear; };
`;

const pre = (...names) => [
  ...names.map((n) => `assert.ok(mod.${n} !== undefined, 'export ${n}');`),
  'const h = React.createElement;',
  'const { screen, fireEvent } = rtl;',
  'const pause = (ms) => rtl.act(() => new Promise((r) => setTimeout(r, ms)));',
  '',
].join('\n');

export const TWINS = {
  'spot-no-ignore': {
    slug: 'fix-no-ignore', title: 'Fix it in React: the wrong project title', difficulty: 2, tier: 'core',
    exports: ['App', 'ProjectHeader', 'useResource', 'api'], skills: ['code-reading', 'debugging', 'react-rendering', 'async-control-flow'],
    prompt: 'This is the data hook from the hunt "The wrong project title", as a real React module (it exports `App`, `ProjectHeader`, `useResource` and `api`). In the app, project 1 takes 300 ms to load and other projects 100 ms; the tests replace `api.getProject` with a loader whose responses they release in a chosen order. Fix it so a slow, superseded response can never replace the current project, without breaking the other behaviours: changing the id loads the new project, and **Retry** keeps working.',
    tests: [
      { name: 'a slow old response does not overwrite the new project', code: pre('App', 'api') + controlled + `
        try {
          rtl.render(h(mod.App));
          fireEvent.click(screen.getByText('Open 2'));
          await answer(2);
          assert.equal(heading(), 'Project 2');
          await answer(1);
          assert.equal(heading(), 'Project 2');
        } finally { mod.api.getProject = realGet; }` },
      { name: 'changing the id after a load shows the new project', code: pre('App', 'api') + controlled + `
        try {
          rtl.render(h(mod.App));
          await answer(1);
          assert.equal(heading(), 'Project 1');
          fireEvent.click(screen.getByText('Open 2'));
          assert.ok(screen.getByText('Loading…'));
          await answer(2);
          assert.equal(heading(), 'Project 2');
        } finally { mod.api.getProject = realGet; }` },
      { name: 'Retry works more than once', code: pre('App', 'api') + controlled + `
        try {
          rtl.render(h(mod.App));
          await answer(1);
          fireEvent.click(screen.getByText('Open missing'));
          await answer(404);
          const before = mod.api.calls;
          fireEvent.click(screen.getByText('Retry'));
          await answer(404);
          fireEvent.click(screen.getByText('Retry'));
          await answer(404);
          assert.equal(mod.api.calls - before, 2);
          assert.ok(screen.getByText(/Project not found/));
        } finally { mod.api.getProject = realGet; }` },
      { name: 'the fake API still behaves as described', code: pre('api') + `
        const t0 = Date.now();
        assert.deepStrictEqual(await mod.api.getProject(1), { id: 1, name: 'Project 1' });
        assert.ok(Date.now() - t0 >= 250, 'project 1 is the slow one (300 ms)');
        await assert.rejects(mod.api.getProject(404), { message: 'Project not found' });` },
    ],
    hints: ['Both requests are in flight. Which one finishes last, and what does it do when it arrives?', 'The error path already has the guard.'],
    explanation: 'Guarding the success path with the same `ignore` flag as the error path makes the cleanup effective: the project-1 run has been cleaned up, so its late response is dropped. These tests run in real React, so they also confirm what the simulator showed in the hunt.',
  },
  'spot-draft-overwrite': {
    slug: 'fix-draft-overwrite', title: 'Fix it in React: editing the title loses the estimate', difficulty: 2, tier: 'core',
    exports: ['EditTaskForm'], skills: ['code-reading', 'debugging', 'forms', 'immutability'],
    prompt: 'This is `EditTaskForm` from the hunt "Editing the title loses the estimate", exported for real React. Fix the change handler so editing one field keeps the others. Keep the rest of the form\'s contract: no "Unsaved changes" on a fresh form, a blank title is rejected, the error clears after a good save, and a failed save shows its message and re-enables Save.',
    tests: [
      { name: 'editing the title keeps the other fields', code: pre('EditTaskForm') + `
        const saved = [];
        const task = { id: 1, title: 'Write docs', notes: 'API section', estimate: 3 };
        const { container } = rtl.render(h(mod.EditTaskForm, { task, onSave: async (t) => { saved.push(t); } }));
        fireEvent.change(container.querySelector('[name=title]'), { target: { value: 'Write API docs' } });
        await rtl.act(async () => { fireEvent.submit(container.querySelector('form')); });
        assert.deepStrictEqual(saved, [{ id: 1, title: 'Write API docs', notes: 'API section', estimate: 3 }]);` },
      { name: 'a fresh form is not dirty', code: pre('EditTaskForm') + `
        rtl.render(h(mod.EditTaskForm, { task: { id: 1, title: 'A', notes: '', estimate: 3 }, onSave: async () => {} }));
        assert.equal(screen.queryByText('Unsaved changes'), null);
        assert.equal(screen.getByRole('button', { name: 'Save' }).disabled, true);` },
      { name: 'a title of spaces is rejected, and the error clears after a good save', code: pre('EditTaskForm') + `
        const saved = [];
        const { container } = rtl.render(h(mod.EditTaskForm, { task: { id: 1, title: 'A', notes: '', estimate: 3 }, onSave: async (t) => { saved.push(t); } }));
        const title = container.querySelector('[name=title]');
        fireEvent.change(title, { target: { value: '   ' } });
        await rtl.act(async () => { fireEvent.submit(container.querySelector('form')); });
        assert.equal(screen.getByRole('alert').textContent, 'Title is required');
        fireEvent.change(title, { target: { value: 'Docs v2' } });
        await rtl.act(async () => { fireEvent.submit(container.querySelector('form')); });
        assert.equal(screen.queryByRole('alert'), null);
        assert.equal(saved.length, 1);` },
      { name: 'a failed save shows the error and re-enables Save', code: pre('EditTaskForm') + `
        const { container } = rtl.render(h(mod.EditTaskForm, { task: { id: 1, title: 'A', notes: '', estimate: 3 }, onSave: async () => { throw new Error('offline'); } }));
        fireEvent.change(container.querySelector('[name=estimate]'), { target: { value: '5' } });
        await rtl.act(async () => { fireEvent.submit(container.querySelector('form')); });
        assert.equal(screen.getByRole('alert').textContent, 'Could not save: offline');
        assert.equal(screen.getByRole('button', { name: 'Save' }).disabled, false);` },
      { name: 'the title is checked first, and 0 is a valid estimate', code: pre('EditTaskForm') + `
        const saved = [];
        const { container } = rtl.render(h(mod.EditTaskForm, { task: { id: 1, title: 'A', notes: '', estimate: 3 }, onSave: async (t) => { saved.push(t); } }));
        const field = (n) => container.querySelector('[name=' + n + ']');
        fireEvent.change(field('title'), { target: { value: '' } });
        fireEvent.change(field('estimate'), { target: { value: '-1' } });
        await rtl.act(async () => { fireEvent.submit(container.querySelector('form')); });
        assert.equal(screen.getByRole('alert').textContent, 'Title is required');
        fireEvent.change(field('title'), { target: { value: 'B' } });
        await rtl.act(async () => { fireEvent.submit(container.querySelector('form')); });
        assert.equal(screen.getByRole('alert').textContent, 'Estimate must be a whole number');
        fireEvent.change(field('estimate'), { target: { value: '0' } });
        await rtl.act(async () => { fireEvent.submit(container.querySelector('form')); });
        assert.equal(saved.length, 1); assert.equal(saved[0].estimate, 0);` },
    ],
    hints: ['After typing in the title box, what is in `draft`?', 'The updater form receives the previous draft. Spread it.'],
    explanation: 'The handler must merge into the previous draft: `setDraft((d) => ({ ...d, [field]: value }))`. The other tests pin the rest of the form, so a fix that, say, resets the draft or swallows errors fails. Real React agrees with the simulator here: the estimate becomes `undefined` and `Number(undefined)` is NaN.',
  },
  'spot-snapshot-rollback': {
    slug: 'fix-snapshot-rollback', title: 'Fix it in React: a failed toggle brings a deleted task back', difficulty: 2, tier: 'core',
    exports: ['TaskList'], skills: ['code-reading', 'debugging', 'state-management'],
    prompt: 'This is `TaskList` from the hunt "A failed toggle brings a deleted task back", exported for real React. Make the rollback undo only the failed toggle, so changes made while the request was in flight survive. The filters, paging and deletes must keep working, and the `initial` array the parent passed in must never change.',
    tests: [
      { name: 'the rollback keeps a delete made in the meantime', code: pre('TaskList') + `
        const initial = [{ id: 1, title: 'A', done: false }, { id: 2, title: 'B', done: true }, { id: 3, title: 'C', done: false }, { id: 4, title: 'D', done: false }, { id: 5, title: 'E', done: true }];
        const down = { setDone: async () => { await null; throw new Error('503'); } };
        const { container } = rtl.render(h(mod.TaskList, { initial, api: down }));
        await rtl.act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'toggle 1' }));
          fireEvent.click(screen.getByRole('button', { name: 'delete 2' }));
        });
        await pause(20);
        const rows = [...container.querySelectorAll('li')].map((li) => li.textContent.split('toggle')[0]);
        assert.deepStrictEqual(rows, ['A', 'C']);
        assert.equal(screen.getByRole('alert').textContent, 'Could not update task 1');
        assert.ok(screen.getByText('Page 1 of 2'));` },
      { name: 'filters reset the page and never change the parent\'s array', code: pre('TaskList') + `
        const initial = [{ id: 1, title: 'A', done: false }, { id: 2, title: 'B', done: true }, { id: 3, title: 'C', done: false }, { id: 4, title: 'D', done: false }, { id: 5, title: 'E', done: true }];
        const ok = { setDone: async () => {} };
        const { container } = rtl.render(h(mod.TaskList, { initial, api: ok }));
        const rows = () => [...container.querySelectorAll('li')].map((li) => li.textContent.split('toggle')[0]);
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
        assert.equal(screen.getByRole('button', { name: 'Next page' }).disabled, false);
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
        assert.equal(screen.getByRole('button', { name: 'Next page' }).disabled, true);
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        assert.deepStrictEqual(rows(), ['B ✓', 'E ✓']);
        assert.ok(screen.getByText('Page 1 of 1'));
        fireEvent.click(screen.getByRole('button', { name: 'Open' }));
        assert.deepStrictEqual(rows(), ['A', 'C']);
        await rtl.act(async () => { fireEvent.click(screen.getByRole('button', { name: 'toggle 1' })); });
        assert.equal(initial[0].done, false);
        fireEvent.click(screen.getByRole('button', { name: 'delete 3' }));
        assert.deepStrictEqual(rows(), ['D']);` },
    ],
    hints: ['Which render\'s `tasks` does the `catch` block see?', 'Undo the change with a functional update on the current state, the same way it was applied.'],
    explanation: 'Restoring a captured snapshot undoes everything that happened since the handler\'s render, including the delete. Flipping the one task back with `setTasks((ts) => …)` reverses only this change. Real React shows the same result as the simulator: the stale `tasks` in the handler is that render\'s snapshot.',
  },
  'spot-debounce-no-clear': {
    slug: 'fix-debounce-no-clear', title: 'Fix it in React: one keystroke, one navigation', difficulty: 2, tier: 'core',
    exports: ['Search', 'useDebounced'], skills: ['code-reading', 'debugging', 'react-rendering'],
    prompt: 'This is the search screen from the hunt "One keystroke, one navigation", exported as `Search` and `useDebounced` for real React. Fix the debounce so quick typing causes **one** navigation. The tests host `Search` in a component that keeps the URL in state, as `App` does, and replace `setTimeout` with a fake clock so each pending timer fires on its own. Keep the other URL rules: a shared link starts with its query, the query is normalized, and an unchanged URL is never pushed again.',
    tests: [
      { name: 'quick typing navigates once', code: pre('Search') + fakeTimers + `
        try {
          const navs = [];
          function Host() { const [url, setUrl] = React.useState('/search?q=pen'); return h(mod.Search, { url, navigate: (u) => { navs.push(u); setUrl(u); } }); }
          rtl.render(h(Host));
          const box = screen.getByPlaceholderText('Search');
          fireEvent.change(box, { target: { value: 'r' } });
          fireEvent.change(box, { target: { value: 're' } });
          fireEvent.change(box, { target: { value: 'red' } });
          runTimers();
          assert.deepStrictEqual(navs, ['/search?q=red']);
          assert.deepStrictEqual([...document.querySelectorAll('li')].map((li) => li.textContent), ['Red pen', 'Red ink']);
        } finally { restore(); }` },
      { name: 'a shared link keeps its query and pushes nothing', code: pre('Search') + fakeTimers + `
        try {
          const navs = [];
          function Host() { const [url, setUrl] = React.useState('/search?q=ink'); return h(mod.Search, { url, navigate: (u) => { navs.push(u); setUrl(u); } }); }
          rtl.render(h(Host));
          runTimers();
          assert.equal(screen.getByPlaceholderText('Search').value, 'ink');
          assert.deepStrictEqual(navs, []);
          assert.ok(screen.getByText('1 results'));
        } finally { restore(); }` },
      { name: 'padded, capitalized input becomes one canonical query', code: pre('Search') + fakeTimers + `
        try {
          const navs = [];
          function Host() { const [url, setUrl] = React.useState('/search'); return h(mod.Search, { url, navigate: (u) => { navs.push(u); setUrl(u); } }); }
          rtl.render(h(Host));
          fireEvent.change(screen.getByPlaceholderText('Search'), { target: { value: 'Red ' } });
          runTimers();
          assert.deepStrictEqual(navs, ['/search?q=red']);
          assert.ok(screen.getByText('2 results'));
        } finally { restore(); }` },
    ],
    hints: ['What happens to the previous timer when the text changes?', 'The effect\'s cleanup runs before the next run of the same effect.'],
    explanation: 'Returning `() => clearTimeout(id)` from the effect cancels the pending timer whenever the value changes, so only the last one fires. A note on fidelity: with zero gaps between keystrokes, real React 18 batches two of the three buggy timer callbacks, so the buggy screen navigates twice in real React and three times in the simulator (and three times in both with human typing gaps). The fixed version navigates once in both.',
  },
  'spot-errors-overwritten': {
    slug: 'fix-errors-overwritten', title: 'Fix it in React: the seat error vanishes', difficulty: 2, tier: 'core',
    exports: ['Checkout'], skills: ['code-reading', 'debugging', 'forms'],
    prompt: 'This is `Checkout` from the hunt "The seat error vanishes", exported for real React. Fix the coupon effect so it updates only the coupon error and keeps the others. The rest must keep working: totals with coupons, the normalized order, and a double submit sending one order.',
    tests: [
      { name: 'a coupon change keeps the seat error', code: pre('Checkout') + `
        const { container } = rtl.render(h(mod.Checkout, { onSubmit: async () => {} }));
        const field = (n) => container.querySelector('[name=' + n + ']');
        fireEvent.change(field('seats'), { target: { value: '0' } });
        await rtl.act(async () => { fireEvent.submit(container.querySelector('form')); });
        assert.ok(screen.getByText('1 to 50 seats'));
        fireEvent.change(field('coupon'), { target: { value: 'VIP' } });
        assert.ok(screen.getByText('1 to 50 seats'));` },
      { name: 'coupons change the total; unknown ones show an error', code: pre('Checkout') + `
        const { container } = rtl.render(h(mod.Checkout, { onSubmit: async () => {} }));
        const field = (n) => container.querySelector('[name=' + n + ']');
        fireEvent.change(field('coupon'), { target: { value: 'VIP' } });
        assert.ok(screen.getByText('Total: 6.75'));
        fireEvent.change(field('coupon'), { target: { value: 'NOPE' } });
        assert.ok(screen.getByText('Unknown coupon'));
        assert.ok(screen.getByText('Total: 9.00'));` },
      { name: 'the order is normalized, and a double submit sends one', code: pre('Checkout') + `
        const sent = [];
        let release;
        const { container } = rtl.render(h(mod.Checkout, { onSubmit: (o) => { sent.push(o); return new Promise((r) => { release = r; }); } }));
        const field = (n) => container.querySelector('[name=' + n + ']');
        fireEvent.change(field('plan'), { target: { value: 'pro' } });
        fireEvent.change(field('seats'), { target: { value: '3' } });
        fireEvent.change(field('coupon'), { target: { value: ' spring' } });
        fireEvent.submit(container.querySelector('form'));
        fireEvent.submit(container.querySelector('form'));
        await rtl.act(async () => { release(); await null; });
        assert.deepStrictEqual(sent, [{ plan: 'pro', seats: 3, coupon: 'SPRING', total: 7830 }]);` },
      { name: 'the seat range is 1 to 50, checked before the coupon', code: pre('Checkout') + `
        const sent = [];
        const { container } = rtl.render(h(mod.Checkout, { onSubmit: async (o) => { sent.push(o.seats); } }));
        const field = (n) => container.querySelector('[name=' + n + ']');
        const pay = () => rtl.act(async () => { fireEvent.submit(container.querySelector('form')); });
        fireEvent.change(field('coupon'), { target: { value: 'NOPE' } });
        fireEvent.change(field('seats'), { target: { value: '0' } });
        await pay();
        assert.ok(screen.getByText('1 to 50 seats'));
        fireEvent.change(field('coupon'), { target: { value: '' } });
        for (const n of ['1', '50', '51']) { fireEvent.change(field('seats'), { target: { value: n } }); await pay(); }
        assert.deepStrictEqual(sent, [1, 50]);` },
    ],
    hints: ['Two places write to `errors`. Does the effect keep what the submit handler wrote?'],
    explanation: 'The effect has to merge into the previous errors (`setErrors((e) => ({ ...e, coupon: … }))`), or the errors should be separate state slots. In real React the plan `<select>` has its options, so the normalized order (`pro`, 3 seats, `SPRING`, 7830 cents) matches what the lesson\'s trace showed.',
  },
};
