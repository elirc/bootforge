import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, writtenEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB } from '../_crud.mjs';
import { ticketRangeSelect } from './_tickets.mjs';

const { t, ref, S, has } = crudHelpers('crud-lists');
const M = 'selection';

// ---------- Lesson 3: selecting rows ----------

const pageSelection = lesson('page-selection', 'Selecting Rows', `
## The selection model

Checkboxes on a table look trivial until you list the behaviours users expect:

- clicking a row checkbox toggles that row;
- **Shift-clicking** selects the whole range between the last clicked row (the **anchor**) and this one;
- the **header checkbox** is checked when every visible row is selected, **indeterminate** when some are, and empty when none are;
- clicking the header selects all visible rows, or deselects them if all were already selected;
- a status line says "3 selected", and "(1 not shown)" when some selected rows are on another page.

Keep selection as data (an array of ids plus the anchor) and derive everything else from it.

### Worked example: the header checkbox

\`\`\`js
function headerState(visibleIds, selectedIds) {
  if (visibleIds.length === 0) return 'none';
  const selected = new Set(selectedIds);
  const count = visibleIds.filter((id) => selected.has(id)).length;
  if (count === 0) return 'none';
  return count === visibleIds.length ? 'all' : 'some';
}
\`\`\`

Line by line: an empty page is \`none\`. Without that guard, "every visible row is selected" is vacuously true for zero rows, and the header shows checked on an empty table. A \`Set\` makes each membership test O(1). \`some\` maps to the DOM's \`checkbox.indeterminate = true\` (a DOM property; there is no HTML attribute for it).

### Ranges use display order

Shift-click selects by **position in the current display order**, not by id order. With rows sorted by due date, ids 9, 2, 7, 4, a shift-click from 2 to 4 selects 2, 7 and 4. The ids themselves say nothing about what lies between them on screen.

### Common mistakes

- \`[].every(...)\` returning \`true\`, so an empty page shows a checked header.
- Computing a range from id values instead of display positions.
- Clearing selections on other pages when the header is toggled. It acts on visible rows only.
- Keeping the selection array in a non-deterministic order, which makes tests and payloads flaky.
`, [
  quiz({
    slug: 'quiz-header-some',
    prompt: '10 rows are visible and 3 of them are selected. What should the header checkbox show?',
    options: ['Indeterminate (a dash)', 'Checked', 'Unchecked', 'Hidden until all rows are selected'],
    answer: 0,
    hints: ['There is a third state between checked and unchecked.'],
    explanation: 'A partial selection is shown as indeterminate. Clicking it then selects all visible rows, the common convention, so one more click finishes the selection.',
    skills: ['state-management'],
  }),
  outputEx({
    slug: 'output-vacuous-every',
    title: 'Every element of nothing',
    prompt: 'What does this print?',
    code: code`
      const visible = [];
      const selected = new Set([4, 5]);
      console.log(visible.every((id) => selected.has(id)));
      console.log(visible.some((id) => selected.has(id)));
      console.log(visible.length > 0 && visible.every((id) => selected.has(id)));
    `,
    hints: ['What should "all of zero things" return?'],
    explanation: '`every` on an empty array is `true` (there is no counter-example), and `some` is `false`. An "all visible selected" check therefore needs an explicit non-empty guard, as on the last line.',
  }),
  pureFnEx({
    slug: 'header-state',
    tier: 'core',
    title: 'Header checkbox state',
    prompt: 'Export `headerState(visibleIds, selectedIds)` returning `"none"`, `"some"` or `"all"` as in the worked example. Selected ids that are not visible do not count.',
    fn: 'headerState',
    starter: S('headerState(visibleIds, selectedIds)'),
    solution: `export function headerState(visibleIds, selectedIds) {
  if (visibleIds.length === 0) return 'none';
  const selected = new Set(selectedIds);
  const count = visibleIds.filter((id) => selected.has(id)).length;
  if (count === 0) return 'none';
  return count === visibleIds.length ? 'all' : 'some';
}`,
    cases: [
      { args: [[1, 2, 3], [2]], expect: 'some' },
      { args: [[1, 2, 3], [3, 1, 2]], expect: 'all' },
      { args: [[1, 2, 3], []], expect: 'none' },
      { args: [[], [5]], expect: 'none' },
      { args: [[1, 2], [7, 8]], expect: 'none' },
      { args: [[1, 2], [1, 2, 9]], expect: 'all' },
      { args: [[5], [5]], expect: 'all' },
    ],
    hints: ['Guard the empty page first.', 'Count only selected ids that are visible.'],
    explanation: 'Counting only visible selected rows keeps the header honest when the selection spans pages. The empty-page guard avoids the vacuous-truth trap.',
    skills: ['state-management'],
  }),
  pureFnEx({
    slug: 'toggle-all-visible',
    title: 'Header click',
    prompt: 'Export `toggleAllVisible(visibleIds, selectedIds)`. If every visible id is selected (and there is at least one), return the selection with all visible ids removed. Otherwise return the selection with every missing visible id appended in display order. Selected ids from other pages are always kept, in their original order.',
    fn: 'toggleAllVisible',
    starter: S('toggleAllVisible(visibleIds, selectedIds)'),
    solution: `export function toggleAllVisible(visibleIds, selectedIds) {
  const selected = new Set(selectedIds);
  const all = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
  if (all) {
    const visible = new Set(visibleIds);
    return selectedIds.filter((id) => !visible.has(id));
  }
  return [...selectedIds, ...visibleIds.filter((id) => !selected.has(id))];
}`,
    cases: [
      { args: [[1, 2, 3], [2]], expect: [2, 1, 3] },
      { args: [[1, 2, 3], [9, 1, 2, 3]], expect: [9] },
      { args: [[4, 5], [9]], expect: [9, 4, 5] },
      { args: [[], [9]], expect: [9] },
      { args: [[3, 1], []], expect: [3, 1] },
      { args: [[3], [8, 3]], expect: [8] },
    ],
    hints: ['Decide "all selected?" first, then either remove or append.', 'Put the selection in a `Set` for the checks. "All selected" is `visibleIds.length > 0 && visibleIds.every(...)`. To remove, `filter` the selection; to add, spread the selection and append the visible ids that are missing.', 'Shape of the add branch: `return [...selectedIds, ...visibleIds.filter((id) => !selected.has(id))];`. The remove branch filters `selectedIds` against a `Set` of the visible ids.'],
    explanation: 'Acting on visible rows only means the header never silently discards work done on other pages. Appending in display order keeps the selection deterministic.',
    skills: ['immutability'],
  }),
  pureFnEx({
    slug: 'range-select',
    title: 'Shift-click ranges',
    prompt: 'Export `rangeSelect(orderedIds, selectedIds, anchorId, targetId)`. `orderedIds` is the current display order. If the anchor is not in `orderedIds` (or is `null`), add just `targetId`. Otherwise add every id between the anchor and the target **positions**, inclusive, in display order. Return the selection with new ids appended (no duplicates; existing order kept).',
    fn: 'rangeSelect',
    starter: S('rangeSelect(orderedIds, selectedIds, anchorId, targetId)'),
    solution: `export function rangeSelect(orderedIds, selectedIds, anchorId, targetId) {
  const a = anchorId === null ? -1 : orderedIds.indexOf(anchorId);
  const b = orderedIds.indexOf(targetId);
  const range = a === -1 || b === -1 ? [targetId] : orderedIds.slice(Math.min(a, b), Math.max(a, b) + 1);
  const selected = new Set(selectedIds);
  return [...selectedIds, ...range.filter((id) => !selected.has(id))];
}`,
    cases: [
      { args: [[9, 2, 7, 4], [2], 2, 4], expect: [2, 7, 4] },
      { args: [[9, 2, 7, 4], [4], 4, 9], expect: [4, 9, 2, 7] },
      { args: [[9, 2, 7, 4], [], null, 7], expect: [7] },
      { args: [[9, 2, 7, 4], [5], 5, 2], expect: [5, 2] },
      { args: [[1, 2, 3, 4, 5], [1, 3], 2, 4], expect: [1, 3, 2, 4] },
    ],
    hints: ['Work with positions (`indexOf`), not id values.', 'Slice from the smaller position to the larger, inclusive.'],
    explanation: 'Ranges are about what the user sees between the two clicks, which is the display order. Falling back to a single toggle when the anchor scrolled away or was filtered out avoids selecting an invisible range.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'page-selection', 'selection-reducer'),
  }),
  fnEx({
    slug: 'selection-summary',
    title: 'The status line',
    prompt: 'Export `selectionSummary(selectedIds, visibleIds)`. Return `""` for no selection, otherwise `"<n> selected"`, adding `" (<h> not shown)"` when `h` selected ids are not visible.',
    fn: 'selectionSummary',
    starter: S('selectionSummary(selectedIds, visibleIds)'),
    solution: `export function selectionSummary(selectedIds, visibleIds) {
  if (!selectedIds.length) return '';
  const visible = new Set(visibleIds);
  const hidden = selectedIds.filter((id) => !visible.has(id)).length;
  return selectedIds.length + ' selected' + (hidden ? ' (' + hidden + ' not shown)' : '');
}`,
    cases: [
      { args: [[], [1, 2]], expect: '' },
      { args: [[1, 2], [1, 2, 3]], expect: '2 selected' },
      { args: [[1, 9, 8], [1, 2, 3]], expect: '3 selected (2 not shown)' },
    ],
    hints: ['Count the selected ids that are not in the visible set.', 'Return `\'\'` early for an empty selection. Build a `Set` from `visibleIds` and `filter` the selected ids that are not in it.', 'Shape: `selectedIds.length + \' selected\' + (hidden ? \' (\' + hidden + \' not shown)\' : \'\')`.'],
    explanation: 'Telling users that part of their selection is off-screen prevents the classic surprise of a bulk action hitting rows they forgot about.',
    skills: ['state-management'],
  }),
  codeEx({
    slug: 'selection-reducer',
    title: 'Challenge: the selection reducer',
    difficulty: 3,
    prompt: `Export \`selectionReducer(state, action)\` for state \`{ selected: number[], anchor: number | null }\`. Return a NEW state:

- \`{ type: 'toggle', id, shift: false }\`: toggle \`id\` (remove it if present, else append it); the anchor becomes \`id\`.
- \`{ type: 'toggle', id, shift: true, orderedIds }\`: range-add from the anchor to \`id\` by display position (as in \`rangeSelect\`; with no usable anchor, just add \`id\`); the anchor stays put, unless there was no usable anchor, in which case it becomes \`id\`.
- \`{ type: 'toggleAll', visibleIds }\`: as \`toggleAllVisible\`; anchor becomes \`null\`.
- \`{ type: 'clear' }\`: \`{ selected: [], anchor: null }\`.
- anything else: return \`state\`.`,
    starter: S('selectionReducer(state, action)'),
    solution: `export function selectionReducer(state, action) {
  const { selected, anchor } = state;
  switch (action.type) {
    case 'toggle': {
      if (!action.shift) {
        const next = selected.includes(action.id) ? selected.filter((x) => x !== action.id) : [...selected, action.id];
        return { selected: next, anchor: action.id };
      }
      const order = action.orderedIds;
      const a = anchor === null ? -1 : order.indexOf(anchor);
      const b = order.indexOf(action.id);
      const usable = a !== -1 && b !== -1;
      const range = usable ? order.slice(Math.min(a, b), Math.max(a, b) + 1) : [action.id];
      const have = new Set(selected);
      return { selected: [...selected, ...range.filter((x) => !have.has(x))], anchor: usable ? anchor : action.id };
    }
    case 'toggleAll': {
      const have = new Set(selected);
      const vis = action.visibleIds;
      const all = vis.length > 0 && vis.every((x) => have.has(x));
      if (all) {
        const v = new Set(vis);
        return { selected: selected.filter((x) => !v.has(x)), anchor: null };
      }
      return { selected: [...selected, ...vis.filter((x) => !have.has(x))], anchor: null };
    }
    case 'clear':
      return { selected: [], anchor: null };
    default:
      return state;
  }
}`,
    tests: [
      t('click, shift-click range', `${has('selectionReducer')} const order = [9, 2, 7, 4, 5]; let s = { selected: [], anchor: null }; s = mod.selectionReducer(s, { type: 'toggle', id: 2, shift: false }); assert.deepStrictEqual(s, { selected: [2], anchor: 2 }); s = mod.selectionReducer(s, { type: 'toggle', id: 4, shift: true, orderedIds: order }); assert.deepStrictEqual(s, { selected: [2, 7, 4], anchor: 2 }); s = mod.selectionReducer(s, { type: 'toggle', id: 9, shift: true, orderedIds: order }); assert.deepStrictEqual(s, { selected: [2, 7, 4, 9], anchor: 2 });`),
      t('plain click deselects and moves the anchor', `${has('selectionReducer')} let s = { selected: [2, 7], anchor: 2 }; s = mod.selectionReducer(s, { type: 'toggle', id: 7, shift: false }); assert.deepStrictEqual(s, { selected: [2], anchor: 7 });`),
      t('shift with no usable anchor', `${has('selectionReducer')} let s = { selected: [1], anchor: 99 }; s = mod.selectionReducer(s, { type: 'toggle', id: 4, shift: true, orderedIds: [3, 4, 5] }); assert.deepStrictEqual(s, { selected: [1, 4], anchor: 4 });`),
      t('toggleAll on a one-row page', `${has('selectionReducer')} const s = mod.selectionReducer({ selected: [8, 1], anchor: 1 }, { type: 'toggleAll', visibleIds: [1] }); assert.deepStrictEqual(s, { selected: [8], anchor: null });`),
      t('toggleAll and clear', `${has('selectionReducer')} let s = { selected: [8], anchor: 8 }; s = mod.selectionReducer(s, { type: 'toggleAll', visibleIds: [1, 2] }); assert.deepStrictEqual(s, { selected: [8, 1, 2], anchor: null }); s = mod.selectionReducer(s, { type: 'toggleAll', visibleIds: [1, 2] }); assert.deepStrictEqual(s, { selected: [8], anchor: null }); assert.deepStrictEqual(mod.selectionReducer(s, { type: 'clear' }), { selected: [], anchor: null });`),
      t('pure and identity on unknown', `${has('selectionReducer')} const s = Object.freeze({ selected: Object.freeze([1]), anchor: 1 }); const n = mod.selectionReducer(s, { type: 'toggle', id: 2, shift: false }); assert.deepStrictEqual(s.selected, [1]); assert.notEqual(n, s); assert.equal(mod.selectionReducer(s, { type: 'what' }), s);`),
    ],
    hints: ['Plain toggles move the anchor; shift ranges keep it.', 'Reuse your `rangeSelect` and `toggleAllVisible` logic.', 'Frozen inputs in the tests catch mutation.'],
    explanation: 'Keeping the anchor fixed across shift-clicks matches desktop conventions: you can shift-click several times to grow or adjust the range from the same starting row. Treating an anchor that is no longer visible as unusable prevents selecting rows the user cannot see.',
    skills: ['reducers', 'state-management'],
  }),
  spotEx({
    slug: 'spot-empty-header',
    title: 'Empty pages show a checked header',
    prompt: 'When a filter matches nothing, the empty table still shows a checked header checkbox, and clicking it "deselects all" (which clears selections on other pages). Click the faulty line.',
    code: code`
      function headerState(visibleIds, selectedIds) {
        const selected = new Set(selectedIds);
        const count = visibleIds.filter((id) => selected.has(id)).length;
        if (count === visibleIds.length) return 'all';
        return count === 0 ? 'none' : 'some';
      }
    `,
    bugLines: [4],
    hints: ['What are `count` and `visibleIds.length` for an empty page?'],
    explanation: 'For an empty page both are 0, so line 4 returns `all`. Guard with `visibleIds.length > 0 &&` (or return `none` for an empty page first).',
    skills: ['debugging'],
  }),
  parsonsEx({
    slug: 'parsons-range',
    title: 'Shift-click range',
    prompt: 'Arrange the lines into `rangeSelect`.',
    lines: [
      'function rangeSelect(orderedIds, selectedIds, anchorId, targetId) {',
      '  const a = anchorId === null ? -1 : orderedIds.indexOf(anchorId), b = orderedIds.indexOf(targetId);',
      '  const range = a === -1 || b === -1 ? [targetId] : orderedIds.slice(Math.min(a, b), Math.max(a, b) + 1);',
      '  return [...selectedIds, ...range.filter((id) => !selectedIds.includes(id))];',
      '}',
    ],
    distractors: ['  const range = orderedIds.filter((id) => id >= Math.min(anchorId, targetId) && id <= Math.max(anchorId, targetId));'],
    hints: ['Positions first, then the range, then the merge.'],
    explanation: 'Find both positions, slice between them, append what is new. The distractor compares id values, which has nothing to do with what is between the rows on screen.',
    skills: ['data-transformation'],
  }),
  flashcard({
    slug: 'card-indeterminate',
    front: 'How do you show the "some selected" state on an HTML checkbox?',
    back: 'Set `checkbox.indeterminate = true` from script (there is no HTML attribute for it), and set `aria-checked="mixed"` on custom checkboxes.',
    explanation: 'Native checkboxes expose indeterminate only as a DOM property; assistive tech reads it as "mixed".',
  }),
  ticketRangeSelect,
  writtenEx({
    slug: 'explain-selection-model',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: the selection model',
    prompt: 'In 2–3 sentences, explain what a table stores for its row selection and how it derives the header checkbox and a shift-click range from it.',
    solution: 'It stores the selected ids plus the anchor of the last plain click, and derives the rest. The header is all, some or none from the visible rows only (an empty page is none), and shift-click selects by position in the current display order, because ids say nothing about which rows lie between two clicks on screen.',
    rubric: [
      { id: 'ids-anchor', label: 'Selection is data: a list of ids plus an anchor; everything else is derived.' },
      { id: 'display-order-why', label: 'Ranges use display positions (not id values) and the header counts visible rows only, with an empty page as none.' },
    ],
    hints: ['What is stored, and what is computed from it?'],
    explanation: 'Keeping selection as ids and deriving the header and ranges is what lets it survive paging, sorting and refreshes without surprises.',
    skills: ['state-management'],
  }),
]);

// ---------- Lesson 4: select all matching ----------

const TASKS_SQL = "db.exec(\"CREATE TABLE tasks(id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL, status TEXT NOT NULL, assignee_id INTEGER); INSERT INTO tasks(id, owner_id, status, assignee_id) VALUES (1,1,'open',5),(2,1,'open',NULL),(3,1,'done',5),(4,1,'open',6),(5,2,'open',5),(6,1,'open',5),(7,1,'blocked',5);\");";

const allMatching = lesson('all-matching', 'Select All Matching', `
## "Select all 2,431 matching"

When the user ticks the header on page 1 of 2,431 results, the polished pattern is a banner: *"25 selected. **Select all 2,431 matching tasks**"*. Clicking it cannot mean "download 2,431 ids". The selection switches to a different **mode**:

\`\`\`js
{ mode: 'ids', ids: [4, 9, 12] }                 // explicit selection
{ mode: 'all', excluded: [7] }                   // everything matching the filters, except 7
\`\`\`

In \`all\` mode, unticking a row adds it to \`excluded\`, ticking it again removes it, and the count is \`total - excluded.length\`. The bulk request sends the **filters** plus the exclusions, and the server resolves the actual rows.

### Worked example: toggling in both modes

\`\`\`js
toggleRow({ mode: 'ids', ids: [4, 9] }, 9);   // { mode: 'ids', ids: [4] }
toggleRow({ mode: 'all', excluded: [] }, 9);  // { mode: 'all', excluded: [9] }
toggleRow({ mode: 'all', excluded: [9] }, 9); // { mode: 'all', excluded: [] }
\`\`\`

Line by line: in \`ids\` mode a toggle edits the list of chosen rows. In \`all\` mode it edits the list of **rejected** rows. The same click has the opposite effect on the stored array, which is why both modes live behind one \`toggleRow\` function.

### Server-side resolution

The server rebuilds the set with the same filters (**always** scoped to what the user may access), subtracts the exclusions, and guards against drift:

- rows created after the user clicked should not be swept in silently. Send the selection time (or the max id seen) and add \`AND id <= ?\` or \`AND created_at <= ?\`;
- if the count the server finds differs a lot from the count the user confirmed, ask again before acting.

### Common mistakes

- Keeping \`all\` mode after the filters change. The selection now means a different set of rows.
- Sending thousands of ids in a request body.
- Resolving the filter on the server without the user's access scope.
- Counting \`all\` mode as \`total\` and forgetting the exclusions.

### Counting before acting

The confirmation dialog says *"Archive 2,388 tasks: 2,301 open, 87 blocked"*. That breakdown is one query over the resolved set, and it reads best as named steps: a CTE \`selected\` that applies the owner scope, the filter and the exclusions, then a \`GROUP BY\` over it (*Advanced SQL & Data Modeling*, [CTEs](/lesson/sql-advanced/subqueries-ctes/ctes)). Filters that mean "has no match elsewhere" (unassigned, assignee no longer on the team) are anti-joins: write them with \`NOT EXISTS\`, because \`NOT IN\` over a column that holds a NULL matches nothing ([Self and Anti-Joins](/lesson/sql-advanced/joins-mastery/self-and-anti-joins)).
`, [
  retrieve('sql-advanced/joins-mastery/anti-join', quiz({
    slug: 'retrieve-not-in-null',
    title: 'The filter that matches nothing',
    prompt: 'The filter "assignee has left the team" is `assignee_id NOT IN (SELECT user_id FROM team_members WHERE team_id = ?)`. One team_members row is a pending invite with `user_id = NULL`. What does "select all matching" select?',
    options: [
      'Nothing at all, whatever the assignees are',
      'Exactly the tasks whose assignee left the team',
      'Every task, including the unassigned ones',
      'Only the tasks that have no assignee at all',
    ],
    answer: 0,
    hints: ['What is `5 NOT IN (1, 2, NULL)` in SQL?'],
    explanation: 'With a NULL in the list, `x NOT IN (...)` is never true (it is NULL), so the filter matches no rows and the dialog says 0. Write the anti-join as `NOT EXISTS (SELECT 1 FROM team_members m WHERE m.team_id = ? AND m.user_id = t.assignee_id)`, which ignores the NULL row.',
    skills: ['sql-joins'],
  })),
  quiz({
    slug: 'quiz-why-not-ids',
    prompt: 'The user chose "Select all 2,431 matching" and clicked Archive. What should the request contain?',
    options: [
      'The filters plus the excluded ids, resolved by the server',
      'All 2,431 ids, fetched page by page by the client',
      'Only the 25 ids on the current page, since those are the rows the user can actually see',
      'Nothing: the server archives everything the user can see',
    ],
    answer: 0,
    hints: ['The client never had all 2,431 ids.'],
    explanation: 'The filters describe the set compactly and the exclusions record the user\'s exceptions. The server must apply its own access scope, because filters from the client are just input.',
    skills: ['state-management', 'authorization'],
  }),
  fnEx({
    slug: 'selection-count',
    title: 'Count the selection',
    prompt: 'Export `selectionCount(sel, total)`. For `{ mode: "ids", ids }` return the number of ids. For `{ mode: "all", excluded }` return `total` minus the number of distinct excluded ids, never below 0.',
    fn: 'selectionCount',
    starter: S('selectionCount(sel, total)'),
    solution: `export function selectionCount(sel, total) {
  if (sel.mode === 'ids') return sel.ids.length;
  return Math.max(0, total - new Set(sel.excluded).size);
}`,
    cases: [
      { args: [{ mode: 'ids', ids: [1, 2, 3] }, 2431], expect: 3 },
      { args: [{ mode: 'all', excluded: [] }, 2431], expect: 2431 },
      { args: [{ mode: 'all', excluded: [7, 9, 7] }, 2431], expect: 2429 },
      { args: [{ mode: 'all', excluded: [1, 2] }, 1], expect: 0 },
    ],
    hints: ['Count distinct exclusions with a Set.', 'Branch on `sel.mode`. In `all` mode the same id may be excluded twice, so count `new Set(sel.excluded).size`.', 'Shape of the `all` branch: `Math.max(0, total - <distinct exclusions>)`.'],
    explanation: 'In `all` mode the count is derived from the server\'s total, so the client never needs every id. De-duplicating and clamping keeps the count honest even if the exclusion list gets messy.',
    skills: ['state-management'],
  }),
  pureFnEx({
    slug: 'toggle-row',
    title: 'Toggle a row in either mode',
    prompt: 'Export `toggleRow(sel, id)`. In `ids` mode, remove `id` if present, else append it. In `all` mode, do the same to `excluded`. Return a new selection object; never mutate the input.',
    fn: 'toggleRow',
    starter: S('toggleRow(sel, id)'),
    solution: `export function toggleRow(sel, id) {
  const key = sel.mode === 'ids' ? 'ids' : 'excluded';
  const list = sel[key];
  const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  return { ...sel, [key]: next };
}`,
    cases: [
      { args: [{ mode: 'ids', ids: [4, 9] }, 9], expect: { mode: 'ids', ids: [4] } },
      { args: [{ mode: 'ids', ids: [4] }, 9], expect: { mode: 'ids', ids: [4, 9] } },
      { args: [{ mode: 'all', excluded: [] }, 9], expect: { mode: 'all', excluded: [9] } },
      { args: [{ mode: 'all', excluded: [9, 3] }, 9], expect: { mode: 'all', excluded: [3] } },
    ],
    hints: ['Pick which array to edit based on the mode, then toggle membership.', 'Compute the key first: `\'ids\'` or `\'excluded\'`. Build the next list with `filter` (remove) or a spread (append), never with `push` or `splice`.', 'Shape: `return { ...sel, [key]: next };` where `next` is `list.includes(id) ? list.filter(...) : [...list, id]`.'],
    explanation: 'One function, two meanings: in `ids` mode the list holds chosen rows; in `all` mode it holds rejected ones. Keeping that in one place stops UI code from guessing which list to edit.',
    skills: ['immutability'],
  }),
  fnEx({
    slug: 'is-selected',
    title: 'Is this row ticked?',
    prompt: 'Export `isSelected(sel, id)`: in `ids` mode, whether `id` is in `ids`; in `all` mode, whether it is NOT in `excluded`.',
    fn: 'isSelected',
    starter: S('isSelected(sel, id)'),
    solution: `export function isSelected(sel, id) {
  return sel.mode === 'ids' ? sel.ids.includes(id) : !sel.excluded.includes(id);
}`,
    cases: [
      { args: [{ mode: 'ids', ids: [1, 2] }, 2], expect: true },
      { args: [{ mode: 'ids', ids: [1, 2] }, 3], expect: false },
      { args: [{ mode: 'all', excluded: [3] }, 2], expect: true },
      { args: [{ mode: 'all', excluded: [3] }, 3], expect: false },
    ],
    hints: ['The `all` mode is "everything except".', 'One conditional expression on `sel.mode` with `includes` in both branches.', 'Shape: `sel.mode === \'ids\' ? sel.ids.includes(id) : !<the id is excluded>`.'],
    explanation: 'Row checkboxes render from this one predicate, so both modes look identical to the user.',
    skills: ['state-management'],
  }),
  pureFnEx({
    slug: 'bulk-payload',
    title: 'Build the bulk request body',
    prompt: 'Export `bulkPayload(sel, filters, selectedAt)`. For `ids` mode return `{ ids }` with the ids de-duplicated and sorted ascending. For `all` mode return `{ filter: filters, excludeIds, selectedAt }` with `excludeIds` de-duplicated and sorted ascending.',
    fn: 'bulkPayload',
    starter: S('bulkPayload(sel, filters, selectedAt)'),
    solution: `export function bulkPayload(sel, filters, selectedAt) {
  const tidy = (list) => [...new Set(list)].sort((a, b) => a - b);
  if (sel.mode === 'ids') return { ids: tidy(sel.ids) };
  return { filter: filters, excludeIds: tidy(sel.excluded), selectedAt };
}`,
    cases: [
      { args: [{ mode: 'ids', ids: [9, 4, 9, 12] }, { status: 'open' }, 1000], expect: { ids: [4, 9, 12] } },
      { args: [{ mode: 'all', excluded: [10, 7, 10] }, { status: 'open' }, 1000], expect: { filter: { status: 'open' }, excludeIds: [7, 10], selectedAt: 1000 } },
      { args: [{ mode: 'all', excluded: [] }, {}, 5], expect: { filter: {}, excludeIds: [], selectedAt: 5 } },
    ],
    hints: ['Sort numerically: `(a, b) => a - b`.', 'Write one helper that de-duplicates with a `Set` and sorts a copy, and use it for `ids` and for `excluded`.', 'Shape of the helper: `(list) => [...new Set(list)].sort((a, b) => a - b)`. The `all` branch returns three keys: `filter`, `excludeIds` and `selectedAt`.'],
    explanation: 'A canonical body (sorted, de-duplicated) makes retries and logs comparable. Sending `selectedAt` lets the server exclude rows created after the user confirmed the selection.',
      }),
  codeEx({
    slug: 'resolve-selection',
    title: 'Challenge: resolve "all matching" on the server (real SQLite)',
    difficulty: 3,
    prompt: `Export \`resolveSelection(db, payload, { ownerId, maxId })\` for \`tasks(id, owner_id, status, assignee_id)\`. \`db\` is a real \`node:sqlite\` \`DatabaseSync\`.

- \`{ ids }\` payload: return the given ids that exist and belong to \`ownerId\`, sorted ascending.
- \`{ filter, excludeIds }\` payload: \`filter\` may contain \`status\` (a string) and/or \`assigneeId\` (a number, or \`null\` meaning unassigned). Return the ids of rows owned by \`ownerId\`, matching every given filter, with \`id <= maxId\` (rows created after the selection are left out), minus \`excludeIds\`, sorted ascending.

Use placeholders for every value, including the ids in an \`IN (...)\` list. Ignore filter keys other than \`status\` and \`assigneeId\`.`,
    starter: S('resolveSelection(db, payload, { ownerId, maxId })'),
    solution: `export function resolveSelection(db, payload, { ownerId, maxId }) {
  if (Array.isArray(payload.ids)) {
    if (!payload.ids.length) return [];
    const marks = payload.ids.map(() => '?').join(', ');
    return db.prepare('SELECT id FROM tasks WHERE owner_id = ? AND id IN (' + marks + ') ORDER BY id').all(ownerId, ...payload.ids).map((r) => r.id);
  }
  const where = ['owner_id = ?', 'id <= ?'];
  const params = [ownerId, maxId];
  const filter = payload.filter ?? {};
  if (Object.hasOwn(filter, 'status')) { where.push('status = ?'); params.push(filter.status); }
  if (Object.hasOwn(filter, 'assigneeId')) {
    if (filter.assigneeId === null) where.push('assignee_id IS NULL');
    else { where.push('assignee_id = ?'); params.push(filter.assigneeId); }
  }
  const excluded = payload.excludeIds ?? [];
  if (excluded.length) { where.push('id NOT IN (' + excluded.map(() => '?').join(', ') + ')'); params.push(...excluded); }
  return db.prepare('SELECT id FROM tasks WHERE ' + where.join(' AND ') + ' ORDER BY id').all(...params).map((r) => r.id);
}`,
    tests: [
      t('rows come back in id order even when the engine scans differently', `${has('resolveSelection')} ${DB} ${TASKS_SQL} db.exec('PRAGMA reverse_unordered_selects = ON'); assert.deepStrictEqual(mod.resolveSelection(db, { ids: [6, 1, 4] }, { ownerId: 1, maxId: 100 }), [1, 4, 6]); assert.deepStrictEqual(mod.resolveSelection(db, { filter: { status: 'open' }, excludeIds: [] }, { ownerId: 1, maxId: 100 }), [1, 2, 4, 6]);`),
      t('explicit ids are scoped to the owner', `${has('resolveSelection')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.resolveSelection(db, { ids: [5, 1, 99, 3] }, { ownerId: 1, maxId: 100 }), [1, 3]);`),
      t('filter + exclusions + owner scope', `${has('resolveSelection')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.resolveSelection(db, { filter: { status: 'open', assigneeId: 5 }, excludeIds: [6] }, { ownerId: 1, maxId: 100 }), [1]);`),
      t('unassigned means IS NULL', `${has('resolveSelection')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.resolveSelection(db, { filter: { assigneeId: null }, excludeIds: [] }, { ownerId: 1, maxId: 100 }), [2]);`),
      t('rows newer than the selection are left out', `${has('resolveSelection')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.resolveSelection(db, { filter: { status: 'open' }, excludeIds: [] }, { ownerId: 1, maxId: 4 }), [1, 2, 4]);`),
      t('values never reach the SQL text', `${has('resolveSelection')} ${DB} ${TASKS_SQL} const out = mod.resolveSelection(db, { filter: { status: "open' OR '1'='1" }, excludeIds: [] }, { ownerId: 1, maxId: 100 }); assert.deepStrictEqual(out, []); assert.deepStrictEqual(mod.resolveSelection(db, { filter: { status: 'open', role: 'admin' }, excludeIds: [1, 2] }, { ownerId: 1, maxId: 100 }), [4, 6]);`),
      t('ids and exclusions are bound, never concatenated', `${has('resolveSelection')} ${DB} ${TASKS_SQL} const sqls = []; const orig = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig(sql); }; assert.deepStrictEqual(mod.resolveSelection(db, { filter: { status: 'open' }, excludeIds: ['0) OR (1=1'] }, { ownerId: 1, maxId: 9999 }), [1, 2, 4, 6]); assert.deepStrictEqual(mod.resolveSelection(db, { ids: ['1) OR (1=1'] }, { ownerId: 1, maxId: 9999 }), []); mod.resolveSelection(db, { filter: { assigneeId: 6 }, excludeIds: [77] }, { ownerId: 1, maxId: 9999 }); assert.ok(sqls.every((s) => !/9999|77|OR \\(1=1/.test(s)), 'bind every value as a parameter, found: ' + sqls.join(' | '));`),
      t('empty explicit selection', `${has('resolveSelection')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.resolveSelection(db, { ids: [] }, { ownerId: 1, maxId: 100 }), []);`),
    ],
    hints: ['Collect WHERE fragments and parameters side by side.', 'Build `IN (?, ?, ...)` with `list.map(() => "?").join(", ")`.', '`assignee_id = NULL` is never true in SQL; use `IS NULL`.'],
    explanation: 'The server rebuilds the selection from the filter description, always adding its own owner scope, and pins it to the moment of selection with `id <= maxId`. Every value is a bound parameter, so neither filter values nor ids can change the query shape. `IS NULL` handles "unassigned", a classic trap.',
    skills: ['injection-defense', 'authorization'],
  }),
  codeEx({
    slug: 'count-selection',
    tier: 'core',
    title: 'Confirm the count before acting (real SQLite)',
    prompt: `Export \`confirmCount(db, filter, excludeIds, ownerId, expected)\` for the same \`tasks\` table. Count the rows owned by \`ownerId\` matching \`filter.status\` (when given), minus \`excludeIds\`. Return \`{ ok: true, count }\` when the count equals \`expected\`, otherwise \`{ ok: false, count }\` so the UI can ask the user to confirm again. Use placeholders for every value.`,
    starter: S('confirmCount(db, filter, excludeIds, ownerId, expected)'),
    solution: `export function confirmCount(db, filter, excludeIds, ownerId, expected) {
  const where = ['owner_id = ?'];
  const params = [ownerId];
  if (Object.hasOwn(filter, 'status')) { where.push('status = ?'); params.push(filter.status); }
  if (excludeIds.length) { where.push('id NOT IN (' + excludeIds.map(() => '?').join(', ') + ')'); params.push(...excludeIds); }
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE ' + where.join(' AND ')).get(...params);
  return { ok: n === expected, count: n };
}`,
    tests: [
      t('matching count', `${has('confirmCount')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.confirmCount(db, { status: 'open' }, [2], 1, 3), { ok: true, count: 3 });`),
      t('drifted count', `${has('confirmCount')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.confirmCount(db, { status: 'open' }, [], 1, 3), { ok: false, count: 4 });`),
      t('owner scope and no filter', `${has('confirmCount')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.confirmCount(db, {}, [], 2, 1), { ok: true, count: 1 });`),
      t('exclusions are bound, never concatenated', `${has('confirmCount')} ${DB} ${TASKS_SQL} const sqls = []; const orig = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig(sql); }; assert.deepStrictEqual(mod.confirmCount(db, { status: 'open' }, ['0) OR (1=1'], 1, 4), { ok: true, count: 4 }); mod.confirmCount(db, {}, [77], 1, 0); assert.ok(sqls.every((s) => !/77|OR \\(1=1/.test(s)), 'bind every value as a parameter');`),
    ],
    hints: ['Same WHERE-building approach as the challenge, with COUNT(*).', 'Collect conditions in a `where` array and values in a `params` array, starting with the owner. Add the status condition only when `filter` has that key, and the `NOT IN` list only when there are exclusions.', 'Shape: `\'id NOT IN (\' + excludeIds.map(() => \'?\').join(\', \') + \')\'` with `params.push(...excludeIds)`, then `db.prepare(\'SELECT COUNT(*) AS n FROM tasks WHERE \' + where.join(\' AND \')).get(...params)`.'],
    explanation: 'Re-counting at action time catches the case where the set changed a lot between "Select all matching" and "Archive". Showing the new count before acting is cheap insurance against surprising bulk changes.',
    skills: ['injection-defense', 'sql-aggregation'],
    reviewOf: ref(M, 'all-matching', 'resolve-selection'),
  }),
  spotEx({
    slug: 'spot-all-mode-sticks',
    title: 'Archive hit the wrong tasks',
    prompt: 'A user selected "all 40 matching" with `status = done`, then changed the filter to `status = open` and clicked Archive. Every open task was archived. Click the faulty line.',
    code: code`
      function onFilterChange(state, key, value) {
        const filters = { ...state.filters, [key]: value };
        return { ...state, filters, page: 1 };
      }
      function onArchive(state) {
        return api.bulkArchive(bulkPayload(state.selection, state.filters, state.selectedAt));
      }
    `,
    bugLines: [3],
    hints: ['What happens to `state.selection` when the filters change?'],
    explanation: 'Line 3 keeps the old selection (in `all` mode) when the filters change, so "all matching" silently means the new filter. Reset the selection (`selection: { mode: "ids", ids: [] }`) whenever the filters change.',
    skills: ['debugging', 'state-management'],
  }),
  matchEx({
    slug: 'match-selection-modes',
    title: 'Selection facts',
    prompt: 'Match each statement to the selection mode (or rule) it describes.',
    pairs: [
      ['Clicking a row removes it from a list of exceptions', 'the exclusion list of all mode'],
      ['Count is the length of the chosen list', 'the explicit list of ids mode'],
      ['The request carries filters, not ids', 'a filter-based request body'],
      ['Must be reset when filters change', 'every kind of selection'],
    ],
    hints: ['One mode stores choices, the other stores exceptions.'],
    explanation: '`ids` mode stores choices; `all` mode stores exceptions and sends a filter. Either way a filter change invalidates the selection.',
    skills: ['state-management'],
  }),
  flashcard({
    slug: 'card-selected-at',
    front: 'Why send `selectedAt` (or the max id seen) with an "all matching" bulk request?',
    back: 'So rows created after the user confirmed the selection are not swept in. The server adds `created_at <= selectedAt` (or `id <= maxId`) to the query.',
    explanation: 'Without it, a long-open tab can archive tasks that did not exist when the user looked at the count.',
  }),
  stepsEx({
    slug: 'worked-select-all-banner',
    title: 'The "select all matching" banner',
    prompt: 'Page size 25, 2,431 open tasks. Follow the UI through the selection.',
    steps: [
      { text: 'The user clicks the header checkbox. In `ids` mode, the 25 visible ids are added.',
        question: 'What banner appears?',
        options: ['"25 selected. Select all 2,431 matching tasks"', '"2,431 selected", because the header selects every matching row', 'No banner'], answer: 0 },
      { text: 'The banner offers the upgrade. The user clicks it: the selection becomes `{ mode: "all", excluded: [] }`, and the banner now says "All 2,431 matching tasks selected · Clear".',
        question: 'The user unticks two rows. What is the count?',
        options: ['2,429', '23', '2,431'], answer: 0 },
      { text: '`excluded` holds the two ids, so the count is 2,431 − 2. On Archive, the client sends `{ filter, excludeIds, selectedAt }`. The server re-counts within the user\'s access; if it finds 2,388 (some tasks were closed in the meantime), it answers with the new count and the UI asks to confirm again.' },
    ],
    hints: ['Header → banner → mode switch.'],
    explanation: 'The two-step banner keeps the common case (this page) simple and makes the large, risky case explicit, with a server-side re-count as the safety net.',
    skills: ['state-management'],
  }),
  retrieve('sql-advanced/subqueries-ctes/ctes-name-steps', codeEx({
    slug: 'selection-breakdown',
    title: 'Break the selection down by status (real SQLite)',
    prompt: `Export \`selectionBreakdown(db, ownerId, filter, excludeIds)\` for the same \`tasks\` table. Return \`[{ status, n }]\` ordered by \`status\`: how many of the selected tasks have each status, for a dialog such as "2 open, 1 blocked".

The selected tasks are the owner's rows matching \`filter.assigneeId\` when that key is present (\`null\` means unassigned), minus \`excludeIds\`. Write ONE query with a CTE named \`selected\` that applies those conditions, and group over it. Use placeholders for every value.`,
    starter: S('selectionBreakdown(db, ownerId, filter, excludeIds)'),
    solution: `export function selectionBreakdown(db, ownerId, filter, excludeIds) {
  const where = ['owner_id = ?'];
  const params = [ownerId];
  if (Object.hasOwn(filter, 'assigneeId')) {
    if (filter.assigneeId === null) where.push('assignee_id IS NULL');
    else { where.push('assignee_id = ?'); params.push(filter.assigneeId); }
  }
  if (excludeIds.length) { where.push('id NOT IN (' + excludeIds.map(() => '?').join(', ') + ')'); params.push(...excludeIds); }
  const sql = 'WITH selected AS (SELECT id, status FROM tasks WHERE ' + where.join(' AND ') + ') '
    + 'SELECT status, COUNT(*) AS n FROM selected GROUP BY status ORDER BY status';
  return db.prepare(sql).all(...params).map((row) => ({ status: row.status, n: row.n }));
}`,
    tests: [
      t('counts the whole selection by status', `${has('selectionBreakdown')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.selectionBreakdown(db, 1, {}, []), [{ status: 'blocked', n: 1 }, { status: 'done', n: 1 }, { status: 'open', n: 4 }]);`),
      t('applies the filter and the exclusions', `${has('selectionBreakdown')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.selectionBreakdown(db, 1, { assigneeId: 5 }, [6]), [{ status: 'blocked', n: 1 }, { status: 'done', n: 1 }, { status: 'open', n: 1 }]); assert.deepStrictEqual(mod.selectionBreakdown(db, 1, { assigneeId: null }, []), [{ status: 'open', n: 1 }]); assert.deepStrictEqual(mod.selectionBreakdown(db, 2, {}, [5]), []);`),
      t('one query, with a CTE named selected', `${has('selectionBreakdown')} ${DB} ${TASKS_SQL} const sqls = []; const orig = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig(sql); }; mod.selectionBreakdown(db, 1, { assigneeId: 6 }, [77]); assert.equal(sqls.length, 1, 'use one query'); assert.match(sqls[0], /WITH\\s+selected\\s+AS/i, 'name the step with a CTE called selected'); assert.ok(!/\\b(77|6)\\b/.test(sqls[0]), 'bind every value as a parameter');`),
    ],
    hints: ['Build the WHERE list and its parameters the same way as in `confirmCount`, then put them inside `WITH selected AS (...)`.', 'Shape: `WITH selected AS (SELECT id, status FROM tasks WHERE ...) SELECT status, COUNT(*) AS n FROM selected GROUP BY status ORDER BY status`.'],
    explanation: 'The CTE names the step that matters ("these are the selected rows") and the outer query only counts them, so the same `selected` block can feed the count, the breakdown and the eventual UPDATE. *Advanced SQL* introduced CTEs as readable steps; here the step is the user\'s selection, scoped to the owner like every other query on the list.',
    skills: ['sql-aggregation', 'injection-defense'],
  })),
  reviewEx({
    slug: 'review-archive-matching',
    tier: 'core',
    title: 'Review: archive "all matching" on the server',
    prompt: 'This PR adds the server side of "Select all matching → Archive". The payload is `{ filter: { status }, excludeIds, selectedAt }`; `user` is the authenticated user. Flag each problem and tag it.',
    code: code`
      export function archiveMatching(db, user, payload, now) {
        const where = ['status = ?'];
        const params = [payload.filter.status];
        if (payload.excludeIds.length) where.push('id NOT IN (' + payload.excludeIds.join(', ') + ')');
        const ids = db.prepare('SELECT id FROM tasks WHERE ' + where.join(' AND ')).all(...params).map((r) => r.id);
        for (const id of ids) db.prepare('UPDATE tasks SET archived_at = ? WHERE id = ?').run(now, id);
        return { archived: ids.length };
      }
    `,
    issues: [
      { match: "const where = ['status = ?'];", category: 'security', note: 'No owner scope: "all matching" archives every organisation\'s matching tasks. Start the conditions with `owner_id = ?` from the session.' },
      { match: "payload.excludeIds.join(', ')", category: 'security', note: 'The excluded ids are concatenated into the SQL, so `"0) OR (1=1"` changes the query. Bind them: one `?` per id.' },
      { match: "const ids = db.prepare('SELECT id FROM tasks WHERE '", category: 'bug', note: '`selectedAt` is ignored, so tasks created after the user confirmed the count are swept in. Add `AND created_at <= ?` (or `id <= maxId`).' },
      { match: 'for (const id of ids) db.prepare(', category: 'performance', note: 'One prepared UPDATE per row, outside a transaction: thousands of statements, and a failure half-way leaves the archive half done. Use one set-based `UPDATE ... WHERE` with the same conditions, inside a transaction.' },
    ],
    explanation: 'The fix applies the lesson\'s server-side rules: owner scope first, every value bound, the selection pinned to the moment it was confirmed, and one set-based write.',
    skills: ['authorization', 'code-reading'],
  }),
  writtenEx({
    slug: 'explain-all-matching',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: select all matching',
    prompt: 'In 2–3 sentences, explain what "select all matching" sends to the server and what the server must do before it acts on it.',
    solution: 'It sends the filter plus the rows the user unticked, never thousands of ids. The server rebuilds the set from that filter inside its own owner scope, bounded by the selection time so new rows are not swept in, and re-counts it; any filter change on the client resets the selection, because it now means a different set.',
    rubric: [
      { id: 'filter-plus-exclusions', label: 'The selection is a filter plus exclusions, not a list of every id.' },
      { id: 'server-scope-why', label: 'The server applies its own owner scope and the selection time, because client filters are just input and data changes after the click.' },
    ],
    hints: ['What travels, and what the server adds to it?'],
    explanation: 'The pattern keeps requests small and makes the large, risky case explicit, with the server as the authority on what "matching" means.',
    skills: ['state-management', 'authorization'],
  }),
]);

export default module_(M, 'Selection Models', [pageSelection, allMatching]);
