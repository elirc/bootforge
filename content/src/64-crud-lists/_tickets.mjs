// "Work in an existing codebase" tickets for crud-lists (format: 'ticket').
// Each starter is a working module; the tests cover the new behaviour AND the behaviour that must not change.
import { codeEx, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, RES, RES_NOTE } from '../_crud.mjs';

const { t, has } = crudHelpers('crud-lists');

/** Applies exact single-occurrence edits to a base module. Throws when an edit does not apply. */
function edit(base, ...pairs) {
  let out = base;
  for (const [from, to] of pairs) {
    if (out.split(from).length !== 2) throw new Error('ticket edit must match exactly once: ' + from);
    out = out.replace(from, () => to);
  }
  return out;
}

/** The frozen-input tests pureFnEx builds for one exported function. */
const pureCases = (fn, cases) => pureFnEx({ slug: fn, title: fn, prompt: fn, solution: fn, explanation: fn, fn, cases }).tests;

const FREEZE = 'const freeze = (v) => { if (v && typeof v === \'object\' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };';

const STARTER_NOTE = 'The starter is the current, working module. Read it before you change it: the tests also cover what it already does.';

// ---------- 1. Add a filter end to end (lesson: view-states) ----------

const QUERY_BASE = code`
  // tasks/listQuery.js: URL params <-> list state <-> the rows on screen, for the task list page.

  const SORTS = ['title', 'dueDate', 'createdAt'];
  const STATUSES = ['open', 'done'];

  export const initialState = { q: '', status: null, sort: 'createdAt', dir: 'desc', page: 1, selected: [] };

  // Reads list state from URL params (an object of strings). Bad values fall back to the defaults.
  export function parseQuery(params) {
    const page = Number(params.page ?? '1');
    return {
      q: (params.q ?? '').trim(),
      status: STATUSES.includes(params.status) ? params.status : null,
      sort: SORTS.includes(params.sort) ? params.sort : 'createdAt',
      dir: params.dir === 'asc' ? 'asc' : 'desc',
      page: Number.isInteger(page) && page >= 1 ? page : 1,
      selected: [],
    };
  }

  // Writes list state back to URL params. Defaults are left out so shared links stay short.
  export function toParams(state) {
    const params = {};
    if (state.q) params.q = state.q;
    if (state.status) params.status = state.status;
    if (state.sort !== 'createdAt') params.sort = state.sort;
    if (state.dir !== 'desc') params.dir = state.dir;
    if (state.page !== 1) params.page = String(state.page);
    return params;
  }

  // A change to what the list shows goes back to page 1 and clears the selection:
  // the selected rows may no longer be on screen.
  const refine = (state, change) => ({ ...state, ...change, page: 1, selected: [] });

  export function listReducer(state, action) {
    switch (action.type) {
      case 'search':
        return refine(state, { q: action.q.trim() });
      case 'status':
        return refine(state, { status: STATUSES.includes(action.status) ? action.status : null });
      case 'sort': {
        if (!SORTS.includes(action.sort)) return state;
        const dir = state.sort === action.sort && state.dir === 'asc' ? 'desc' : 'asc';
        return refine(state, { sort: action.sort, dir });
      }
      case 'page':
        return { ...state, page: action.page };
      case 'toggle': {
        const selected = state.selected.includes(action.id)
          ? state.selected.filter((id) => id !== action.id)
          : [...state.selected, action.id];
        return { ...state, selected };
      }
      case 'clear-filters':
        return refine(state, { q: '', status: null });
      default:
        return state;
    }
  }

  // The number shown on the "Filters" button.
  export function activeFilterCount(state) {
    return (state.q ? 1 : 0) + (state.status ? 1 : 0);
  }

  function matches(row, state) {
    if (state.q && !row.title.toLowerCase().includes(state.q.toLowerCase())) return false;
    if (state.status && row.status !== state.status) return false;
    return true;
  }

  // The page of rows for this state. Response shape: { items, total, page, pageCount }.
  export function applyQuery(rows, state, pageSize = 20) {
    const sign = state.dir === 'asc' ? 1 : -1;
    const key = state.sort;
    const sorted = rows
      .filter((row) => matches(row, state))
      .sort((a, b) => (a[key] < b[key] ? -sign : a[key] > b[key] ? sign : a.id - b.id));
    const start = (state.page - 1) * pageSize;
    return {
      items: sorted.slice(start, start + pageSize),
      total: sorted.length,
      page: state.page,
      pageCount: Math.max(1, Math.ceil(sorted.length / pageSize)),
    };
  }
` + '\n';

const QUERY_SOLUTION = edit(QUERY_BASE,
  ["const STATUSES = ['open', 'done'];\n", `const STATUSES = ['open', 'done'];

// null (no filter), 'none' (unassigned tasks) or a positive integer user id.
function toAssignee(value) {
  if (value === 'none') return 'none';
  const id = typeof value === 'string' && /^[0-9]+$/.test(value) ? Number(value) : value;
  return Number.isInteger(id) && id > 0 ? id : null;
}
`],
  ["sort: 'createdAt', dir: 'desc', page: 1, selected: [] };", "assignee: null, sort: 'createdAt', dir: 'desc', page: 1, selected: [] };"],
  ["    status: STATUSES.includes(params.status) ? params.status : null,\n", "    status: STATUSES.includes(params.status) ? params.status : null,\n    assignee: toAssignee(params.assignee),\n"],
  ['  if (state.status) params.status = state.status;\n', '  if (state.status) params.status = state.status;\n  if (state.assignee !== null) params.assignee = String(state.assignee);\n'],
  ["    case 'sort': {", "    case 'assignee':\n      return refine(state, { assignee: toAssignee(action.assignee) });\n    case 'sort': {"],
  ["return refine(state, { q: '', status: null });", "return refine(state, { q: '', status: null, assignee: null });"],
  ['return (state.q ? 1 : 0) + (state.status ? 1 : 0);', 'return (state.q ? 1 : 0) + (state.status ? 1 : 0) + (state.assignee !== null ? 1 : 0);'],
  ['  if (state.status && row.status !== state.status) return false;\n', "  if (state.status && row.status !== state.status) return false;\n  if (state.assignee === 'none' && row.assigneeId !== null) return false;\n  if (typeof state.assignee === 'number' && row.assigneeId !== state.assignee) return false;\n"],
);

const QUERY_PRE = `${FREEZE} const rows = freeze([{ id: 1, title: 'Write spec', status: 'open', assigneeId: 7, dueDate: '2026-03-05', createdAt: '2026-03-01' }, { id: 2, title: 'Fix login', status: 'done', assigneeId: 7, dueDate: '2026-03-02', createdAt: '2026-03-02' }, { id: 3, title: 'Write tests', status: 'open', assigneeId: null, dueDate: '2026-03-09', createdAt: '2026-03-03' }, { id: 4, title: 'Deploy', status: 'open', assigneeId: 9, dueDate: '2026-03-04', createdAt: '2026-03-04' }, { id: 5, title: 'Write docs', status: 'done', assigneeId: null, dueDate: '2026-03-08', createdAt: '2026-03-05' }]); const base = mod.initialState; const ids = (state, size) => mod.applyQuery(rows, freeze({ ...base, ...state }), size).items.map((r) => r.id);`;

export const ticketAssigneeFilter = codeEx({
  slug: 'ticket-assignee-filter',
  title: 'Ticket: filter the task list by assignee',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**LIST-207 · Filter the task list by assignee**

Team leads want "show me Ana's tasks" and "show me what nobody has picked up". Add the filter to the list query module, from the URL to the rows.

**Acceptance criteria**

- The list state gets \`assignee\`: \`null\` (no filter), a positive integer user id, or the string \`'none'\` (tasks whose \`assigneeId\` is \`null\`). \`initialState.assignee\` is \`null\`.
- \`parseQuery\` reads \`params.assignee\`: \`'none'\` stays \`'none'\`, a string of digits for a positive integer (\`'12'\`) becomes the number, anything else (\`'0'\`, \`'-3'\`, \`'1.5'\`, \`'abc'\`, missing) is \`null\`.
- \`toParams\` writes \`assignee\` as a string (\`'12'\`, \`'none'\`) and leaves it out when it is \`null\`, so \`parseQuery(toParams(state))\` gives the same filter back.
- \`listReducer\` handles \`{ type: 'assignee', assignee }\` with the same three kinds of value (anything else becomes \`null\`). Like every other filter change it goes back to page 1 and clears the selection. \`'clear-filters'\` clears the assignee too.
- \`activeFilterCount\` counts the assignee filter.
- \`applyQuery\` applies it together with the other filters. \`total\` and \`pageCount\` describe the filtered rows.

**Do not change**

- The response shape of \`applyQuery\` (\`{ items, total, page, pageCount }\`), sorting, paging, and how the existing params, actions and filters behave.

${STARTER_NOTE}`,
  starter: QUERY_BASE,
  solution: QUERY_SOLUTION,
  tests: [
    t('new: the state has an assignee and parseQuery reads it', `${has('parseQuery')} assert.equal(mod.initialState.assignee, null); assert.equal(mod.parseQuery({ assignee: '12' }).assignee, 12); assert.equal(mod.parseQuery({ assignee: 'none' }).assignee, 'none'); for (const bad of ['0', '-3', '1.5', 'abc', '', '12abc']) assert.equal(mod.parseQuery({ assignee: bad }).assignee, null, 'assignee=' + bad); assert.equal(mod.parseQuery({}).assignee, null);`),
    t('new: toParams writes the filter and round-trips', `${has('toParams')} const base = mod.initialState; assert.deepStrictEqual(mod.toParams({ ...base, assignee: 12 }), { assignee: '12' }); assert.deepStrictEqual(mod.toParams({ ...base, assignee: 'none', status: 'open' }), { status: 'open', assignee: 'none' }); assert.deepStrictEqual(mod.toParams({ ...base }), {}); for (const value of [12, 'none', null]) assert.equal(mod.parseQuery(mod.toParams({ ...base, assignee: value })).assignee, value);`),
    t('new: the reducer sets the filter, resets the page and clears the selection', `${has('listReducer')} ${FREEZE} const state = freeze({ ...mod.initialState, q: 'spec', page: 3, selected: [4, 5] }); const next = mod.listReducer(state, { type: 'assignee', assignee: 7 }); assert.equal(next.assignee, 7); assert.equal(next.page, 1); assert.deepStrictEqual(next.selected, []); assert.equal(next.q, 'spec'); assert.equal(mod.listReducer(state, { type: 'assignee', assignee: 'none' }).assignee, 'none'); for (const bad of [null, 'abc', -1, 0, 2.5, undefined]) assert.equal(mod.listReducer(freeze({ ...state, assignee: 7 }), { type: 'assignee', assignee: bad }).assignee, null); const cleared = mod.listReducer(freeze({ ...state, assignee: 7, status: 'open' }), { type: 'clear-filters' }); assert.equal(cleared.assignee, null); assert.equal(cleared.status, null); assert.equal(cleared.q, '');`),
    t('new: activeFilterCount counts the assignee filter', `${has('activeFilterCount')} const base = mod.initialState; assert.equal(mod.activeFilterCount({ ...base }), 0); assert.equal(mod.activeFilterCount({ ...base, assignee: 7 }), 1); assert.equal(mod.activeFilterCount({ ...base, assignee: 'none', q: 'x', status: 'done' }), 3);`),
    t('new: applyQuery filters by user id and by "none"', `${has('applyQuery')} ${QUERY_PRE} assert.deepStrictEqual(ids({ assignee: 7 }), [2, 1]); assert.deepStrictEqual(ids({ assignee: 'none' }), [5, 3]); assert.deepStrictEqual(ids({ assignee: 'none', status: 'open' }), [3]); assert.deepStrictEqual(ids({ assignee: 7, q: 'write' }), [1]); assert.deepStrictEqual(ids({ assignee: null }), [5, 4, 3, 2, 1]);`),
    t('new: total and pageCount follow the filter and the shape is unchanged', `${has('applyQuery')} ${QUERY_PRE} const page = mod.applyQuery(rows, { ...base, assignee: 7 }, 1); assert.deepStrictEqual(Object.keys(page).sort(), ['items', 'page', 'pageCount', 'total']); assert.equal(page.total, 2); assert.equal(page.pageCount, 2); assert.deepStrictEqual(page.items.map((r) => r.id), [2]); const none = mod.applyQuery(rows, { ...base, assignee: 42 }); assert.deepStrictEqual(none, { items: [], total: 0, page: 1, pageCount: 1 });`),
    t('existing: parseQuery defaults and bad values', `${has('parseQuery')} const d = mod.parseQuery({}); assert.deepStrictEqual([d.q, d.status, d.sort, d.dir, d.page, d.selected], ['', null, 'createdAt', 'desc', 1, []]); const p = mod.parseQuery({ q: '  spec ', status: 'done', sort: 'title', dir: 'asc', page: '3' }); assert.deepStrictEqual([p.q, p.status, p.sort, p.dir, p.page], ['spec', 'done', 'title', 'asc', 3]); const b = mod.parseQuery({ status: 'deleted', sort: 'password', dir: 'up', page: '0' }); assert.deepStrictEqual([b.status, b.sort, b.dir, b.page], [null, 'createdAt', 'desc', 1]); assert.equal(mod.parseQuery({ page: '2.5' }).page, 1);`),
    t('existing: toParams leaves out defaults', `${has('toParams')} const base = mod.initialState; assert.deepStrictEqual(mod.toParams({ ...base, q: 'spec', status: 'open', sort: 'title', dir: 'asc', page: 3, selected: [1] }), { q: 'spec', status: 'open', sort: 'title', dir: 'asc', page: '3' });`),
    t('existing: reducer actions', `${has('listReducer')} ${FREEZE} const state = freeze({ ...mod.initialState, page: 2, selected: [3] }); const searched = mod.listReducer(state, { type: 'search', q: ' spec ' }); assert.deepStrictEqual([searched.q, searched.page, searched.selected], ['spec', 1, []]); const sorted = mod.listReducer(state, { type: 'sort', sort: 'title' }); assert.deepStrictEqual([sorted.sort, sorted.dir, sorted.page], ['title', 'asc', 1]); assert.equal(mod.listReducer(freeze(sorted), { type: 'sort', sort: 'title' }).dir, 'desc'); assert.equal(mod.listReducer(state, { type: 'sort', sort: 'password' }), state); const paged = mod.listReducer(state, { type: 'page', page: 4 }); assert.deepStrictEqual([paged.page, paged.selected], [4, [3]]); assert.deepStrictEqual(mod.listReducer(state, { type: 'toggle', id: 8 }).selected, [3, 8]); assert.deepStrictEqual(mod.listReducer(state, { type: 'toggle', id: 3 }).selected, []); assert.equal(mod.listReducer(state, { type: 'status', status: 'nope' }).status, null); assert.equal(mod.listReducer(state, { type: 'unknown' }), state);`),
    t('existing: applyQuery filters, sorts and pages', `${has('applyQuery')} ${QUERY_PRE} assert.deepStrictEqual(ids({}), [5, 4, 3, 2, 1]); assert.deepStrictEqual(ids({ q: 'WRITE', sort: 'title', dir: 'asc' }), [5, 1, 3]); assert.deepStrictEqual(ids({ sort: 'dueDate', dir: 'asc' }), [2, 4, 1, 5, 3]); const page = mod.applyQuery(rows, { ...base, status: 'open', page: 2 }, 2); assert.deepStrictEqual(page.items.map((r) => r.id), [1]); assert.equal(page.total, 3); assert.equal(page.page, 2); assert.equal(page.pageCount, 2);`),
  ],
  hints: [
    'Follow the existing `status` filter through the file: it is in the initial state, in `parseQuery`, in `toParams`, in the reducer (twice), in `activeFilterCount` and in `matches`. The new filter needs a line in each of those places.',
    'Write one small function that turns any input into `null`, `\'none\'` or a positive integer, and use it in both `parseQuery` and the reducer. The reducer case goes through `refine`, which already resets the page and the selection.',
    'Shape of the key lines: `if (state.assignee !== null) params.assignee = String(state.assignee);` in `toParams`, and two lines in `matches`: one for `\'none\'` that compares `row.assigneeId` with `null`, one for a number that compares it with the id.',
  ],
  explanation: 'A list filter lives in five layers: the state, the URL in both directions, the reducer, the filter count, and the row predicate. The solution adds one line to each and one helper that normalises the three legal values, so the URL and the reducer cannot disagree about what is valid. Because the reducer case uses `refine`, the page reset and the cleared selection come for free. The most common wrong approach filters in `applyQuery` only: the list looks right until someone reloads or shares the link, because the filter never reaches the URL, and the selection from the unfiltered list survives the change.',
  skills: ['pagination', 'state-management'],
});

// ---------- 2. Fix a reported bug (lesson: page-selection) ----------

const SELECTION_BASE = code`
  // table/selection.js: row selection for the task table.
  // State: { selected: [ids in the order they were picked], anchor: id of the last plain click, or null }.
  // 'visibleIds' is always the ids of the rows on the current page, in display order.
  // The selection is kept when the user changes page.

  export const emptySelection = { selected: [], anchor: null };

  const add = (selected, ids) => [...selected, ...ids.filter((id) => !selected.includes(id))];
  const remove = (selected, ids) => selected.filter((id) => !ids.includes(id));

  // Plain click on a row checkbox.
  export function toggleRow(state, id) {
    const selected = state.selected.includes(id) ? remove(state.selected, [id]) : add(state.selected, [id]);
    return { selected, anchor: id };
  }

  // Shift-click: select every visible row from the anchor to the clicked row, both included.
  export function selectRange(state, visibleIds, id) {
    if (state.anchor === null) return toggleRow(state, id);
    const from = visibleIds.indexOf(state.anchor);
    const to = visibleIds.indexOf(id);
    const range = [];
    for (let i = Math.min(from, to); i <= Math.max(from, to); i++) range.push(visibleIds[i]);
    return { selected: add(state.selected, range), anchor: state.anchor };
  }

  // 'none' | 'some' | 'all' for the header checkbox. An empty page is 'none'.
  export function headerState(state, visibleIds) {
    const count = visibleIds.filter((id) => state.selected.includes(id)).length;
    if (count === 0) return 'none';
    return count === visibleIds.length ? 'all' : 'some';
  }

  // Header click: clear the page when it is fully selected, otherwise select the rest of it.
  export function toggleAllVisible(state, visibleIds) {
    const selected = headerState(state, visibleIds) === 'all'
      ? remove(state.selected, visibleIds)
      : add(state.selected, visibleIds);
    return { selected, anchor: null };
  }

  // "3 selected (1 not shown)" for the status line; '' when nothing is selected.
  export function summary(state, visibleIds) {
    if (state.selected.length === 0) return '';
    const hidden = state.selected.filter((id) => !visibleIds.includes(id)).length;
    return state.selected.length + ' selected' + (hidden ? ' (' + hidden + ' not shown)' : '');
  }

  // Body of the bulk request for the current selection.
  export function bulkBody(state, action) {
    return { action, ids: [...state.selected] };
  }

  export function selectionReducer(state, event) {
    switch (event.type) {
      case 'row':
        return event.shift ? selectRange(state, event.visibleIds, event.id) : toggleRow(state, event.id);
      case 'header':
        return toggleAllVisible(state, event.visibleIds);
      case 'clear':
        return emptySelection;
      default:
        return state;
    }
  }
` + '\n';

const SELECTION_SOLUTION = edit(SELECTION_BASE,
  [`  if (state.anchor === null) return toggleRow(state, id);
  const from = visibleIds.indexOf(state.anchor);
  const to = visibleIds.indexOf(id);
  const range = [];
  for (let i = Math.min(from, to); i <= Math.max(from, to); i++) range.push(visibleIds[i]);`, `  const to = visibleIds.indexOf(id);
  if (to === -1) return state;
  const from = state.anchor === null ? -1 : visibleIds.indexOf(state.anchor);
  // No anchor on this page: there is no range to extend, so this is a plain click.
  if (from === -1) return toggleRow(state, id);
  const range = visibleIds.slice(Math.min(from, to), Math.max(from, to) + 1);`],
);

const SELECTION_PRE = `${FREEZE} const page1 = freeze([11, 12, 13, 14, 15]); const page2 = freeze([21, 22, 23, 24, 25]);`;

export const ticketRangeSelect = codeEx({
  slug: 'ticket-shift-click-other-page',
  title: 'Ticket: shift-click after changing page breaks bulk archive',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**BUG-1203 · Bulk archive fails after a shift-click on page 2**

Steps from the report:

1. On page 1, tick task 14.
2. Go to page 2 (tasks 21 to 25).
3. Shift-click the third row (task 23).

Expected: task 23 is added to the selection. There is nothing to extend on this page, so the shift-click should act like a plain click.
Actual: tasks 21, 22 and 23 are ticked, the status line says \`5 selected (2 not shown)\`, and **Archive** fails.

**Log excerpt**

\`\`\`
POST /tasks/bulk-archive 400 {"error":{"code":"invalid_id"}}
  request body: {"action":"archive","ids":[14,null,21,22,23]}
\`\`\`

**Failing test added by QA**

\`\`\`js
let state = toggleRow(emptySelection, 14);              // page 1
state = selectRange(state, [21, 22, 23, 24, 25], 23);   // page 2, shift-click
assert.deepStrictEqual(state, { selected: [14, 23], anchor: 23 });
\`\`\`

**Acceptance criteria**

- When the anchor is not one of the visible rows, a shift-click behaves exactly like a plain click on that row: it toggles the row and the row becomes the anchor.
- When the clicked id is not one of the visible rows (a stale event after a refresh), the state is returned unchanged.
- The selection only ever contains row ids.
- Ranges with a visible anchor work as before, in both directions, without duplicates, and keep their anchor. Everything else in the module is unchanged.

${STARTER_NOTE}`,
  starter: SELECTION_BASE,
  solution: SELECTION_SOLUTION,
  tests: [
    t('reported: shift-click on another page acts like a plain click', `${has('selectRange')} ${SELECTION_PRE} let state = mod.toggleRow(mod.emptySelection, 14); state = mod.selectRange(freeze(state), page2, 23); assert.deepStrictEqual(state, { selected: [14, 23], anchor: 23 }); assert.equal(mod.summary(state, page2), '2 selected (1 not shown)'); assert.deepStrictEqual(mod.bulkBody(state, 'archive'), { action: 'archive', ids: [14, 23] });`),
    t('reported: the same steps through the reducer', `${has('selectionReducer')} ${SELECTION_PRE} let state = mod.selectionReducer(mod.emptySelection, { type: 'row', id: 14, shift: false, visibleIds: page1 }); state = mod.selectionReducer(state, { type: 'row', id: 23, shift: true, visibleIds: page2 }); assert.deepStrictEqual(state.selected, [14, 23]); state = mod.selectionReducer(state, { type: 'row', id: 25, shift: true, visibleIds: page2 }); assert.deepStrictEqual(state, { selected: [14, 23, 24, 25], anchor: 23 });`),
    t('a stale anchor toggles: shift-click on a ticked row unticks it', `${has('selectRange')} ${SELECTION_PRE} const state = freeze({ selected: [14, 22], anchor: 14 }); assert.deepStrictEqual(mod.selectRange(state, page2, 22), { selected: [14], anchor: 22 });`),
    t('a click on a row that is not visible changes nothing', `${has('selectRange')} ${SELECTION_PRE} const state = freeze({ selected: [21], anchor: 21 }); assert.deepStrictEqual(mod.selectRange(state, page2, 99), { selected: [21], anchor: 21 }); assert.deepStrictEqual(mod.selectRange(freeze({ selected: [], anchor: null }), page2, 99), { selected: [], anchor: null });`),
    t('the selection never holds anything but ids', `${has('selectRange')} ${SELECTION_PRE} const cases = [[{ selected: [14], anchor: 14 }, 21], [{ selected: [14], anchor: 14 }, 25], [{ selected: [], anchor: 12 }, 23], [{ selected: [21], anchor: 21 }, 99]]; for (const [state, id] of cases) { const next = mod.selectRange(freeze(state), page2, id); assert.ok(next.selected.every((x) => Number.isInteger(x)), 'selection was ' + JSON.stringify(next.selected)); }`),
    t('existing: ranges with a visible anchor, in both directions', `${has('selectRange')} ${SELECTION_PRE} assert.deepStrictEqual(mod.selectRange(freeze({ selected: [22], anchor: 22 }), page2, 24), { selected: [22, 23, 24], anchor: 22 }); assert.deepStrictEqual(mod.selectRange(freeze({ selected: [24], anchor: 24 }), page2, 21), { selected: [24, 21, 22, 23], anchor: 24 }); assert.deepStrictEqual(mod.selectRange(freeze({ selected: [14, 23, 21], anchor: 21 }), page2, 24), { selected: [14, 23, 21, 22, 24], anchor: 21 }); assert.deepStrictEqual(mod.selectRange(freeze({ selected: [22], anchor: 22 }), page2, 22), { selected: [22], anchor: 22 }); assert.deepStrictEqual(mod.selectRange(freeze({ selected: [], anchor: null }), page2, 23), { selected: [23], anchor: 23 });`),
    t('existing: toggleRow, header state and header click', `${has('toggleAllVisible')} ${SELECTION_PRE} assert.deepStrictEqual(mod.toggleRow(freeze({ selected: [11], anchor: 11 }), 12), { selected: [11, 12], anchor: 12 }); assert.deepStrictEqual(mod.toggleRow(freeze({ selected: [11, 12], anchor: 12 }), 11), { selected: [12], anchor: 11 }); assert.equal(mod.headerState({ selected: [14], anchor: 14 }, page2), 'none'); assert.equal(mod.headerState({ selected: [14, 21], anchor: 21 }, page2), 'some'); assert.equal(mod.headerState({ selected: [...page2], anchor: null }, page2), 'all'); assert.equal(mod.headerState({ selected: [14], anchor: 14 }, []), 'none'); assert.deepStrictEqual(mod.toggleAllVisible(freeze({ selected: [14, 22], anchor: 22 }), page2), { selected: [14, 22, 21, 23, 24, 25], anchor: null }); assert.deepStrictEqual(mod.toggleAllVisible(freeze({ selected: [14, ...page2], anchor: 21 }), page2), { selected: [14], anchor: null });`),
    t('existing: summary, bulkBody and the other reducer events', `${has('summary')} ${SELECTION_PRE} assert.equal(mod.summary({ selected: [], anchor: null }, page2), ''); assert.equal(mod.summary({ selected: [21, 22], anchor: 22 }, page2), '2 selected'); assert.equal(mod.summary({ selected: [14, 21], anchor: 21 }, page2), '2 selected (1 not shown)'); const state = freeze({ selected: [14], anchor: 14 }); assert.deepStrictEqual(mod.selectionReducer(state, { type: 'header', visibleIds: page1 }).selected, [14, 11, 12, 13, 15]); assert.deepStrictEqual(mod.selectionReducer(state, { type: 'clear' }), { selected: [], anchor: null }); assert.equal(mod.selectionReducer(state, { type: 'other' }), state);`),
  ],
  hints: [
    'The `null` in the request body is the lead. `JSON.stringify` writes `undefined` array elements as `null`, so something pushed `undefined` into the selection. Run the three steps by hand through `selectRange` and write down `from` and `to`.',
    '`indexOf` returns `-1` for an id that is not on the page. The loop then starts at index `-1`, and `visibleIds[-1]` is `undefined`. Decide what each `-1` means before building the range: no visible anchor means a plain click, a clicked id that is not visible means do nothing.',
    'Shape of the fix: compute `to` and return `state` when it is `-1`; compute `from` and `return toggleRow(state, id)` when there is no anchor or it is `-1`; only then build the range, for example with `visibleIds.slice(Math.min(from, to), Math.max(from, to) + 1)`.',
  ],
  explanation: 'The anchor stays on the row of the last plain click, and the selection is kept across pages, so after a page change the anchor is usually not visible. `indexOf` then returns `-1`, the loop reads `visibleIds[-1]`, and `undefined` lands in the selection together with every row from the top of the page to the clicked one. The fix handles both `-1` cases before any range is built: a missing clicked row changes nothing, and a missing anchor turns the shift-click into a plain click, which also moves the anchor to the new page. The most common wrong fix filters `undefined` out of the range: the request stops failing, but rows 21 and 22 are still selected although the user never asked for them.',
  skills: ['debugging', 'state-management'],
});

// ---------- 3. Refactor without behaviour change (lesson: bulk-endpoint) ----------

const BULK_BASE = code`
  // tasks/bulkArchive.js: POST /tasks/bulk-archive
  // Body: { ids: [...], mode?: 'best-effort' | 'atomic' }. Responds with one result per requested id.

  const MAX_IDS = 100;

  export function bulkArchive({ repo, now }) {
    return (req, res) => {
      const body = req.body;
      if (!body || typeof body !== 'object' || !Array.isArray(body.ids) || body.ids.length === 0) {
        return res.status(400).json({ error: { code: 'ids_required' } });
      }
      for (const id of body.ids) {
        if (!Number.isSafeInteger(id) || id <= 0) {
          return res.status(400).json({ error: { code: 'invalid_id' } });
        }
      }
      const ids = [];
      for (const id of body.ids) {
        if (!ids.includes(id)) ids.push(id);
      }
      if (ids.length > MAX_IDS) {
        return res.status(400).json({ error: { code: 'too_many', max: MAX_IDS } });
      }
      let mode = 'best-effort';
      if (body.mode !== undefined) {
        if (body.mode !== 'best-effort' && body.mode !== 'atomic') {
          return res.status(400).json({ error: { code: 'invalid_mode' } });
        }
        mode = body.mode;
      }

      // One result per id. A task of another organisation looks exactly like a missing one.
      const results = [];
      for (const id of ids) {
        const task = repo.get(id);
        if (!task || task.orgId !== req.user.orgId) {
          results.push({ id, status: 'not_found' });
        } else if (task.archivedAt !== null) {
          results.push({ id, status: 'unchanged' });
        } else if (task.locked) {
          results.push({ id, status: 'locked' });
        } else {
          results.push({ id, status: 'archived' });
        }
      }

      let archived = 0;
      let unchanged = 0;
      let failed = 0;
      for (const result of results) {
        if (result.status === 'archived') archived++;
        else if (result.status === 'unchanged') unchanged++;
        else failed++;
      }

      // Atomic mode: one failure rejects the whole request and nothing is written.
      if (mode === 'atomic' && failed > 0) {
        const skipped = [];
        for (const result of results) {
          skipped.push(result.status === 'archived' ? { id: result.id, status: 'skipped' } : result);
        }
        return res.status(409).json({ error: { code: 'bulk_rejected' }, results: skipped });
      }

      const at = now();
      for (const result of results) {
        if (result.status === 'archived') repo.update(result.id, { archivedAt: at });
      }
      return res.status(200).json({ results, summary: { archived, unchanged, failed } });
    };
  }
` + '\n';

const BULK_SOLUTION = code`
  // tasks/bulkArchive.js: POST /tasks/bulk-archive
  // Body: { ids: [...], mode?: 'best-effort' | 'atomic' }. Responds with one result per requested id.

  const MAX_IDS = 100;
  const MODES = ['best-effort', 'atomic'];
  const fail = (error) => ({ ok: false, error });

  // The envelope: { ok: true, ids, mode } or { ok: false, error } with the error the handler sends.
  export function parseBulkBody(body) {
    if (!body || typeof body !== 'object' || !Array.isArray(body.ids) || body.ids.length === 0) {
      return fail({ code: 'ids_required' });
    }
    if (!body.ids.every((id) => Number.isSafeInteger(id) && id > 0)) return fail({ code: 'invalid_id' });
    const ids = [...new Set(body.ids)];
    if (ids.length > MAX_IDS) return fail({ code: 'too_many', max: MAX_IDS });
    const mode = body.mode === undefined ? 'best-effort' : body.mode;
    if (!MODES.includes(mode)) return fail({ code: 'invalid_mode' });
    return { ok: true, ids, mode };
  }

  // What archiving would do to one task. A task of another organisation looks exactly like a missing one.
  export function classifyTask(task, user) {
    if (!task || task.orgId !== user.orgId) return 'not_found';
    if (task.archivedAt !== null) return 'unchanged';
    return task.locked ? 'locked' : 'archived';
  }

  export function summarize(results) {
    const summary = { archived: 0, unchanged: 0, failed: 0 };
    for (const { status } of results) {
      if (status === 'archived' || status === 'unchanged') summary[status]++;
      else summary.failed++;
    }
    return summary;
  }

  export function bulkArchive({ repo, now }) {
    return (req, res) => {
      const parsed = parseBulkBody(req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error });
      const results = parsed.ids.map((id) => ({ id, status: classifyTask(repo.get(id), req.user) }));
      const summary = summarize(results);
      // Atomic mode: one failure rejects the whole request and nothing is written.
      if (parsed.mode === 'atomic' && summary.failed > 0) {
        const skipped = results.map((r) => (r.status === 'archived' ? { id: r.id, status: 'skipped' } : r));
        return res.status(409).json({ error: { code: 'bulk_rejected' }, results: skipped });
      }
      const at = now();
      for (const result of results) {
        if (result.status === 'archived') repo.update(result.id, { archivedAt: at });
      }
      return res.status(200).json({ results, summary });
    };
  }
` + '\n';

const BULK_PRE = `${RES} const rows = new Map([[1, { id: 1, orgId: 1, archivedAt: null, locked: false }], [2, { id: 2, orgId: 1, archivedAt: '2026-01-01', locked: false }], [3, { id: 3, orgId: 1, archivedAt: null, locked: true }], [4, { id: 4, orgId: 2, archivedAt: null, locked: false }], [5, { id: 5, orgId: 1, archivedAt: null, locked: false }]]); const repo = { writes: [], get(id) { return rows.has(id) ? { ...rows.get(id) } : null; }, update(id, p) { this.writes.push([id, p]); rows.set(id, { ...rows.get(id), ...p }); } }; const run = (body) => { const res = mkRes(); mod.bulkArchive({ repo, now: () => '2026-06-01T08:00:00Z' })({ method: 'POST', params: {}, body, user: { id: 7, orgId: 1 } }, res); return res; };`;

export const ticketSplitBulkHandler = codeEx({
  slug: 'ticket-split-bulk-handler',
  title: 'Ticket: split the bulk archive handler',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**TECH-131 · Split the bulk archive handler (no behaviour change)**

\`bulkArchive\` is one 60-line function that parses the body, classifies every task, counts the results and writes. Bulk delete and bulk reassign are next, and they need the same parsing and counting. Split the function so those parts can be reused and tested on their own.

**Acceptance criteria**

- Export \`parseBulkBody(body)\`. It returns \`{ ok: true, ids, mode }\` (ids de-duplicated, first occurrences kept; \`mode\` defaults to \`'best-effort'\`) or \`{ ok: false, error }\`, where \`error\` is exactly the error object the handler sends today (\`{ code: 'ids_required' }\`, \`{ code: 'invalid_id' }\`, \`{ code: 'too_many', max: 100 }\`, \`{ code: 'invalid_mode' }\`), checked in today's order.
- Export \`classifyTask(task, user)\`. It returns \`'not_found'\`, \`'unchanged'\`, \`'locked'\` or \`'archived'\` with today's rules. \`task\` may be \`null\`.
- Export \`summarize(results)\`. It returns \`{ archived, unchanged, failed }\`: \`archived\` and \`unchanged\` count results with that status, every other status counts as failed.
- \`bulkArchive\` uses the three functions and responds exactly as it does now, with the same writes.
- **Structural check:** the tests read the source of \`bulkArchive\` with \`String(bulkArchive)\`. It must call \`parseBulkBody(\`, \`classifyTask(\` and \`summarize(\`, and it must have at most 25 lines of code (blank lines and comment-only lines are not counted) with no line longer than 140 characters. It has about 60 now.

**House note:** this handler predates the [House API Conventions](/lesson/crud-updates/patch-semantics/house-conventions) and answers \`400\` for every envelope error, where the house uses \`422\` for an envelope that breaks a rule. Keep the 400s: a no-behaviour-change refactor does not change statuses. Moving to 422 is a contract change with its own ticket, because clients branch on the status.

${RES_NOTE}

*(The fake \`repo\` has \`get(id)\`, which returns the task or \`null\`, and \`update(id, fields)\`.)*`,
  starter: BULK_BASE,
  solution: BULK_SOLUTION,
  tests: [
    t('existing: best-effort archives what it can and reports the rest', `${has('bulkArchive')} ${BULK_PRE} const res = run({ ids: [1, 2, 3, 4, 99, 1] }); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { results: [{ id: 1, status: 'archived' }, { id: 2, status: 'unchanged' }, { id: 3, status: 'locked' }, { id: 4, status: 'not_found' }, { id: 99, status: 'not_found' }], summary: { archived: 1, unchanged: 1, failed: 3 } }); assert.deepStrictEqual(repo.writes, [[1, { archivedAt: '2026-06-01T08:00:00Z' }]]);`),
    t('existing: atomic writes everything or nothing', `${has('bulkArchive')} ${BULK_PRE} const rejected = run({ ids: [1, 2, 3], mode: 'atomic' }); assert.equal(rejected.statusCode, 409); assert.deepStrictEqual(rejected.body, { error: { code: 'bulk_rejected' }, results: [{ id: 1, status: 'skipped' }, { id: 2, status: 'unchanged' }, { id: 3, status: 'locked' }] }); assert.equal(repo.writes.length, 0); const ok = run({ ids: [5, 2, 1], mode: 'atomic' }); assert.equal(ok.statusCode, 200); assert.deepStrictEqual(ok.body.summary, { archived: 2, unchanged: 1, failed: 0 }); assert.deepStrictEqual(repo.writes.map((w) => w[0]), [5, 1]);`),
    t('existing: envelope errors, in order', `${has('bulkArchive')} ${BULK_PRE} const err = (body) => { const res = run(body); assert.equal(res.statusCode, 400); return res.body; }; for (const body of [undefined, null, {}, { ids: 'all' }, { ids: [] }]) assert.deepStrictEqual(err(body), { error: { code: 'ids_required' } }); for (const ids of [[1, '2'], [0], [1.5], [-4]]) assert.deepStrictEqual(err({ ids }), { error: { code: 'invalid_id' } }); const many = Array.from({ length: 101 }, (_, i) => i + 1); assert.deepStrictEqual(err({ ids: many }), { error: { code: 'too_many', max: 100 } }); assert.deepStrictEqual(err({ ids: [1], mode: 'fast' }), { error: { code: 'invalid_mode' } }); assert.deepStrictEqual(err({ ids: [0], mode: 'fast' }), { error: { code: 'invalid_id' } }); assert.equal(repo.writes.length, 0); assert.equal(run({ ids: [...many.slice(0, 100), 1, 2] }).statusCode, 200);`),
    ...pureCases('parseBulkBody', [
      { args: [{ ids: [3, 1, 3, 2, 1] }], expect: { ok: true, ids: [3, 1, 2], mode: 'best-effort' } },
      { args: [{ ids: [5], mode: 'atomic' }], expect: { ok: true, ids: [5], mode: 'atomic' } },
      { args: [{ ids: [] }], expect: { ok: false, error: { code: 'ids_required' } } },
      { args: [null], expect: { ok: false, error: { code: 'ids_required' } } },
      { args: [{ ids: [1, 'x'], mode: 'fast' }], expect: { ok: false, error: { code: 'invalid_id' } } },
      { args: [{ ids: [1], mode: 'fast' }], expect: { ok: false, error: { code: 'invalid_mode' } } },
    ]),
    t('parseBulkBody reports too_many after de-duplication', `${has('parseBulkBody')} const many = Array.from({ length: 101 }, (_, i) => i + 1); assert.deepStrictEqual(mod.parseBulkBody({ ids: many }), { ok: false, error: { code: 'too_many', max: 100 } }); assert.equal(mod.parseBulkBody({ ids: [...many.slice(0, 100), 7, 7] }).ok, true);`),
    ...pureCases('classifyTask', [
      { args: [{ id: 1, orgId: 1, archivedAt: null, locked: false }, { id: 7, orgId: 1 }], expect: 'archived' },
      { args: [{ id: 2, orgId: 1, archivedAt: '2026-01-01', locked: true }, { id: 7, orgId: 1 }], expect: 'unchanged' },
      { args: [{ id: 3, orgId: 1, archivedAt: null, locked: true }, { id: 7, orgId: 1 }], expect: 'locked' },
      { args: [{ id: 4, orgId: 2, archivedAt: null, locked: false }, { id: 7, orgId: 1 }], expect: 'not_found' },
      { args: [null, { id: 7, orgId: 1 }], expect: 'not_found' },
    ]),
    ...pureCases('summarize', [
      { args: [[{ id: 1, status: 'archived' }, { id: 2, status: 'unchanged' }, { id: 3, status: 'locked' }, { id: 4, status: 'not_found' }, { id: 5, status: 'archived' }]], expect: { archived: 2, unchanged: 1, failed: 2 } },
      { args: [[]], expect: { archived: 0, unchanged: 0, failed: 0 } },
    ]),
    t('structure: bulkArchive calls the helpers and has at most 25 lines of code', `${has('bulkArchive')} const source = String(mod.bulkArchive); for (const name of ['parseBulkBody(', 'classifyTask(', 'summarize(']) assert.ok(source.includes(name), 'bulkArchive should call ' + name + ')'); const lines = source.split('\\n').map((line) => line.trim()).filter((line) => line !== '' && !line.startsWith('//')); assert.ok(lines.length <= 25, 'bulkArchive has ' + lines.length + ' lines of code; the limit is 25'); const longest = Math.max(...lines.map((line) => line.length)); assert.ok(longest <= 140, 'the longest line of bulkArchive has ' + longest + ' characters; the limit is 140');`),
  ],
  hints: [
    'The comments and blank lines in the handler already mark its four parts: read the envelope, classify each id, count, then decide and write. The first three are pure: they need no `req`, `res` or `repo` beyond a task that was already loaded. Those become the exported functions.',
    'Move the code, do not rewrite the rules. `parseBulkBody` returns a result object instead of sending a response, so the handler turns `{ ok: false, error }` into one `res.status(400).json({ error })`. `classifyTask` is the body of the `if/else` chain with `return` in place of `push`. Keep the order of the checks.',
    'Shape of the handler after the split: `const parsed = parseBulkBody(req.body); if (!parsed.ok) return …;` then `const results = parsed.ids.map((id) => ({ id, status: classifyTask(repo.get(id), req.user) }));`, `const summary = summarize(results);`, the atomic check on `summary.failed`, and the write loop.',
  ],
  explanation: 'The handler mixed four jobs. Three of them (parsing the envelope, classifying one task, counting results) depend only on their arguments, so they move into exported functions that the next bulk endpoints can reuse and that tests can call without a fake request. The handler keeps the parts that need the request: turning a parse failure into a 400, the atomic decision, and the writes. The order of the checks is copied, not redesigned, because clients depend on which error wins. The most common wrong approach rewrites the validation while moving it, for example checking `mode` before the ids: every single test for one bad field still passes, and a body with two problems now gets a different error.',
  skills: ['http-semantics', 'crud-validation'],
});

// ---------- 4. Review, then fix (lesson: undo-delete) ----------

const UNDO_BASE = code`
  // tasks/softDelete.js: delete with a server-side undo window.
  // A deleted task keeps its row, with deletedAt set (milliseconds). It can be restored for UNDO_WINDOW_MS;
  // after that the nightly purge removes the row for good. 'store' is a Map of id -> task.

  export const UNDO_WINDOW_MS = 30000;

  const notFound = { status: 404, body: { error: { code: 'not_found' } } };
  // A task the caller may see: it exists and belongs to the caller's organisation.
  const visibleTo = (task, user) => Boolean(task) && task.orgId === user.orgId;
  const publicTask = (task) => ({ id: task.id, title: task.title, done: task.done });

  // GET /tasks: the live tasks of the caller's organisation, by id.
  export function listTasks(store, user) {
    const items = [...store.values()]
      .filter((task) => visibleTo(task, user) && task.deletedAt === null)
      .sort((a, b) => a.id - b.id)
      .map(publicTask);
    return { status: 200, body: { items, total: items.length } };
  }

  // GET /tasks/:id. A deleted task and another organisation's task look the same: 404.
  export function getTask(store, user, id) {
    const task = store.get(id);
    if (!visibleTo(task, user) || task.deletedAt !== null) return notFound;
    return { status: 200, body: publicTask(task) };
  }

  // DELETE /tasks/:id. The response tells the client until when Undo can be offered.
  export function deleteTask(store, user, id, now) {
    const task = store.get(id);
    if (!visibleTo(task, user) || task.deletedAt !== null) return notFound;
    store.set(id, { ...task, deletedAt: now, deletedBy: user.id });
    return { status: 200, body: { deleted: true, undoUntil: now + UNDO_WINDOW_MS } };
  }

  // ---- added in PR #402: "Undo for deleted tasks" ----

  // POST /tasks/:id/restore
  export function restoreTask(store, user, id, now) {
    const task = store.get(id);
    if (!task) return notFound;
    if (task.orgId !== user.orgId) return { status: 403, body: { error: { code: 'forbidden' } } };
    store.set(id, { ...task, deletedAt: null, deletedBy: null });
    return { status: 200, body: publicTask(task) };
  }

  // Nightly job: remove the rows whose undo window has passed. Returns how many rows it removed.
  export function purgeExpired(store, now) {
    let removed = 0;
    for (const [id, task] of store) {
      if (task.deletedAt !== null && now - task.deletedAt >= 0) {
        store.delete(id);
        removed++;
      }
    }
    return removed;
  }

  // How many deleted tasks the caller can still restore (the "Recently deleted" badge).
  export function undoableCount(store, user, now) {
    return [...store.values()]
      .filter((task) => task.deletedAt !== null && now - task.deletedAt <= UNDO_WINDOW_MS)
      .length;
  }
` + '\n';

const UNDO_SOLUTION = edit(UNDO_BASE,
  [`  if (!task) return notFound;
  if (task.orgId !== user.orgId) return { status: 403, body: { error: { code: 'forbidden' } } };
  store.set(id, { ...task, deletedAt: null, deletedBy: null });`, `  if (!visibleTo(task, user)) return notFound;
  if (task.deletedAt === null) return { status: 200, body: publicTask(task) };
  if (now - task.deletedAt > UNDO_WINDOW_MS) return { status: 409, body: { error: { code: 'undo_expired' } } };
  store.set(id, { ...task, deletedAt: null, deletedBy: null });`],
  ['if (task.deletedAt !== null && now - task.deletedAt >= 0) {', 'if (task.deletedAt !== null && now - task.deletedAt > UNDO_WINDOW_MS) {'],
  ['.filter((task) => task.deletedAt !== null && now - task.deletedAt <= UNDO_WINDOW_MS)', '.filter((task) => visibleTo(task, user) && task.deletedAt !== null && now - task.deletedAt <= UNDO_WINDOW_MS)'],
);

const UNDO_PRE = `const T0 = 1000000; const W = 30000; const task = (id, orgId, title) => [id, { id, orgId, title, done: false, deletedAt: null, deletedBy: null }]; const store = new Map([task(1, 1, 'Write spec'), task(2, 1, 'Fix login'), task(3, 2, 'Other org')]); const ana = { id: 10, orgId: 1 }; const eve = { id: 20, orgId: 2 }; const NOT_FOUND = { status: 404, body: { error: { code: 'not_found' } } };`;

export const ticketReviewUndo = codeEx({
  slug: 'ticket-review-undo-delete',
  title: 'Ticket: review the undo PR, then fix it',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**PR #402 · "Undo for deleted tasks"** is assigned to you for review. The starter is the PR branch: everything above the marker comment is on main and works; \`restoreTask\`, \`purgeExpired\` and \`undoableCount\` are new.

The team's rules for this feature (from the design note):

1. **One 404 for everything the caller may not see.** A missing task and a task of another organisation get the same \`404\` \`{ error: { code: 'not_found' } }\`. Never a 403: it would confirm that the id exists.
2. **Restore only inside the window.** A task can be restored while \`now - deletedAt <= UNDO_WINDOW_MS\`. After that the response is \`409\` \`{ error: { code: 'undo_expired' } }\` and the task stays deleted.
3. **Restore is safe to retry.** Restoring a task that is not deleted responds \`200\` with the task, like the first successful call.
4. **The purge removes only what can no longer be restored**: rows with \`now - deletedAt > UNDO_WINDOW_MS\`. It returns how many rows it removed.
5. **Every read is scoped to the caller's organisation**, counts included.

**Your task:** review the three new functions against the five rules, then fix every violation you find. The code on main must keep working.`,
  starter: UNDO_BASE,
  solution: UNDO_SOLUTION,
  tests: [
    t('existing: delete hides the task and answers with the undo deadline', `${has('deleteTask')} ${UNDO_PRE} assert.deepStrictEqual(mod.deleteTask(store, ana, 1, T0), { status: 200, body: { deleted: true, undoUntil: T0 + W } }); assert.deepStrictEqual(mod.listTasks(store, ana).body, { items: [{ id: 2, title: 'Fix login', done: false }], total: 1 }); assert.deepStrictEqual(mod.getTask(store, ana, 1), NOT_FOUND); assert.deepStrictEqual(mod.deleteTask(store, ana, 1, T0 + 5), NOT_FOUND); assert.deepStrictEqual(mod.getTask(store, ana, 3), NOT_FOUND); assert.deepStrictEqual(mod.deleteTask(store, ana, 3, T0), NOT_FOUND); assert.equal(store.get(1).deletedBy, 10);`),
    t('existing: restore inside the window brings the task back', `${has('restoreTask')} ${UNDO_PRE} mod.deleteTask(store, ana, 1, T0); const res = mod.restoreTask(store, ana, 1, T0 + W); assert.deepStrictEqual(res, { status: 200, body: { id: 1, title: 'Write spec', done: false } }); assert.equal(store.get(1).deletedAt, null); assert.equal(mod.listTasks(store, ana).body.total, 2); assert.equal(mod.getTask(store, ana, 1).status, 200);`),
    t('rule 1: another organisation gets the same 404 as a missing task', `${has('restoreTask')} ${UNDO_PRE} mod.deleteTask(store, eve, 3, T0); assert.deepStrictEqual(mod.restoreTask(store, ana, 3, T0 + 10), NOT_FOUND); assert.deepStrictEqual(mod.restoreTask(store, ana, 99, T0 + 10), NOT_FOUND); assert.equal(store.get(3).deletedAt, T0, 'the other organisation\\'s task must stay deleted');`),
    t('rule 2: after the window the restore is refused', `${has('restoreTask')} ${UNDO_PRE} mod.deleteTask(store, ana, 1, T0); const res = mod.restoreTask(store, ana, 1, T0 + W + 1); assert.deepStrictEqual(res, { status: 409, body: { error: { code: 'undo_expired' } } }); assert.equal(store.get(1).deletedAt, T0); assert.deepStrictEqual(mod.getTask(store, ana, 1), NOT_FOUND);`),
    t('rule 3: restoring a live task is a successful no-op', `${has('restoreTask')} ${UNDO_PRE} mod.deleteTask(store, ana, 1, T0); mod.restoreTask(store, ana, 1, T0 + 5); const again = mod.restoreTask(store, ana, 1, T0 + W + 500); assert.deepStrictEqual(again, { status: 200, body: { id: 1, title: 'Write spec', done: false } }); assert.deepStrictEqual(mod.restoreTask(store, ana, 2, T0), { status: 200, body: { id: 2, title: 'Fix login', done: false } }); assert.equal(store.get(2).deletedAt, null);`),
    t('rule 4: the purge keeps rows that can still be restored', `${has('purgeExpired')} ${UNDO_PRE} mod.deleteTask(store, ana, 1, T0); mod.deleteTask(store, ana, 2, T0 + 20000); assert.equal(mod.purgeExpired(store, T0 + W), 0, 'at exactly the end of the window the row can still be restored'); assert.equal(mod.purgeExpired(store, T0 + W + 1), 1); assert.equal(store.has(1), false); assert.equal(store.has(2), true); assert.equal(store.has(3), true); assert.equal(mod.restoreTask(store, ana, 2, T0 + W + 1).status, 200); assert.equal(mod.purgeExpired(store, T0 + 10 * W), 0); assert.equal(store.size, 2);`),
    t("rule 5: the badge counts only the caller's organisation",`${has('undoableCount')} ${UNDO_PRE} mod.deleteTask(store, ana, 1, T0); mod.deleteTask(store, eve, 3, T0); assert.equal(mod.undoableCount(store, ana, T0 + 10), 1); assert.equal(mod.undoableCount(store, eve, T0 + 10), 1); mod.deleteTask(store, ana, 2, T0 + 10); assert.equal(mod.undoableCount(store, ana, T0 + W), 2); assert.equal(mod.undoableCount(store, ana, T0 + W + 1), 1); assert.equal(mod.undoableCount(store, ana, T0 + 5 * W), 0);`),
  ],
  hints: [
    'Take the rules one at a time and read each new function against them. Compare the new code with the functions on main: `getTask` and `deleteTask` already show how this module decides what a caller may see and how it answers when they may not.',
    '`restoreTask` needs three decisions in this order: may the caller see the task (reuse `visibleTo`), is it deleted at all, and is it still inside the window. `purgeExpired` and `undoableCount` each have one condition to correct; write both window comparisons next to rule 2 and rule 4 and check the boundary value `now - deletedAt === UNDO_WINDOW_MS`.',
    'Shape of the fixed restore: `if (!visibleTo(task, user)) return notFound;` then `if (task.deletedAt === null) return <200 with the task>;` then `if (now - task.deletedAt > UNDO_WINDOW_MS) return <409 undo_expired>;` and only then the `store.set`. The purge uses the same `>` comparison; the count adds `visibleTo(task, user) &&`.',
  ],
  explanation: 'The PR broke four of the five rules. `restoreTask` answered 403 for another organisation\'s task, which tells the caller that the id exists, and it never looked at the window, so a task could be restored long after the client stopped offering Undo. `purgeExpired` compared with `>= 0`, which removes every deleted row the moment the job runs, including rows the user can still restore. `undoableCount` counted every organisation\'s deleted tasks. Rule 3 already held, and the tests keep it that way. The fix reuses `visibleTo` and the same window comparison everywhere. The most common partial fix corrects `restoreTask` and stops: the purge still deletes restorable rows, which only shows up when the nightly job runs inside someone\'s undo window.',
  skills: ['authorization', 'idempotency'],
});
