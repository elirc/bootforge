import { lesson, module_, codeEx, fnEx, quiz, flashcard, spotEx, matchEx, stepsEx, writtenEx, parsonsEx, fillEx, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB } from '../_crud.mjs';

const TASKS_SQL = "db.exec(\"CREATE TABLE tasks(id INTEGER PRIMARY KEY, title TEXT, status TEXT, due_date TEXT, owner_id INTEGER); INSERT INTO tasks VALUES (1, 'Bravo', 'open', '2026-05-02', 7), (2, 'Alpha', 'done', '2026-05-09', 7), (3, 'Charlie', 'open', '2026-04-30', 8), (4, 'Delta', 'open', '2026-05-02', 7);\");";

const { t, ref, S, has } = crudHelpers('crud-lists');
const M = 'list-states';

// ---------- Lesson 1: view states ----------

const viewStates = lesson('view-states', 'Loading, Empty, and Error States', `
## A list screen has more than two states

"Show a spinner, then show the rows" covers the happy path once. A real list screen spends a lot of its life somewhere else:

| state | when | what the user should see |
|---|---|---|
| \`loading\` | first fetch, nothing to show yet | skeleton rows |
| \`refreshing\` | a refetch while old rows exist | the old rows plus a small spinner (never blank the table) |
| \`error\` | first fetch failed | a full error panel with Retry |
| \`error-stale\` | a refetch failed, old rows exist | the old rows plus a banner ("Could not refresh · Retry") |
| \`empty\` | loaded, zero rows, **no filters** | onboarding: "No projects yet. Create your first project." |
| \`no-matches\` | loaded, zero rows, **filters active** | "No projects match 2 filters." + **Clear filters** |
| \`ready\` | loaded, some rows | the table |

The two most common mistakes are wiping the table on every refetch (the screen flashes and the scroll position resets) and showing the onboarding message when the user simply filtered everything out ("No projects yet"? I have 300!).

(*React with TypeScript* models loading vs refreshing in a remote-data reducer, and *Client State & Data Fetching* covers stale-while-revalidate caches. This lesson builds on them with what is specific to list screens: empty vs no-matches, and what a query change must reset.)

### Worked example: deriving the view

\`\`\`js
function listView({ status, items, hasFilters }) {
  if (status === 'loading') return items === null ? 'loading' : 'refreshing';
  if (status === 'error') return items === null ? 'error' : 'error-stale';
  if (items.length === 0) return hasFilters ? 'no-matches' : 'empty';
  return 'ready';
}
\`\`\`

Line by line: \`items\` is \`null\` until the first successful load, and it **keeps its old value** while a refetch is in flight or after a refetch fails. That one rule produces the refreshing and stale-error states. Empty is split by whether filters are active.

### Resetting state when the query changes

When a filter changes, the result set changes, so **page** goes back to 1 (page 7 of the old results may not exist) and the **selection** is cleared (selected rows may no longer be visible, and a bulk action must never hit rows the user cannot see). A sort change keeps the same rows, so selection can stay, but the page still resets.

### Common mistakes

- Setting \`items = null\` when a refetch starts.
- One "empty" message for both "nothing exists" and "nothing matches".
- Keeping the page number after a filter change, which lands the user on an empty page 7.
- Keeping a selection of rows that no longer match the query.
`, [
  quiz({
    slug: 'quiz-no-matches',
    prompt: 'A user with 300 projects filters by `status = archived` and gets zero rows. What should the screen say?',
    options: [
      '"No projects match this filter" and Clear filters',
      '"No projects yet. Create your first project." with the onboarding illustration',
      'A generic error panel saying something went wrong, with a Retry button',
      'Nothing at all: the table header with an empty body underneath it',
    ],
    answer: 0,
    hints: ['Is the user\'s problem that nothing exists, or that nothing matches?'],
    explanation: 'Zero rows with filters active means "nothing matches", and the most useful action is to relax the filters. Onboarding copy is only right when the collection itself is empty.',
    skills: ['state-management'],
  }),
  flashcard({
    slug: 'card-refresh-not-blank',
    front: 'Why should a refetch not reset the list\'s `items` to `null`?',
    back: 'The table would blank out and flash back on every refresh, losing scroll position. Keep the old rows visible (dimmed, or with a small spinner) until the new ones arrive.',
    explanation: 'Distinguishing first load (`items === null`) from refresh (old items present) is what gives smooth refreshes and stale-but-visible error states.',
  }),
  fnEx({
    slug: 'list-view',
    title: 'Derive the view state',
    prompt: 'Export `listView({ status, items, hasFilters })`. `status` is `"loading" | "error" | "success"`; `items` is `null` before the first successful load and otherwise an array (kept during refetches). Return `"loading"`, `"refreshing"`, `"error"`, `"error-stale"`, `"empty"`, `"no-matches"` or `"ready"` according to the table in the lesson.',
    fn: 'listView',
    starter: S('listView({ status, items, hasFilters })'),
    solution: `export function listView({ status, items, hasFilters }) {
  if (status === 'loading') return items === null ? 'loading' : 'refreshing';
  if (status === 'error') return items === null ? 'error' : 'error-stale';
  if (items.length === 0) return hasFilters ? 'no-matches' : 'empty';
  return 'ready';
}`,
    cases: [
      { args: [{ status: 'loading', items: null, hasFilters: false }], expect: 'loading' },
      { args: [{ status: 'loading', items: [{ id: 1 }], hasFilters: false }], expect: 'refreshing' },
      { args: [{ status: 'loading', items: [], hasFilters: true }], expect: 'refreshing' },
      { args: [{ status: 'error', items: null, hasFilters: false }], expect: 'error' },
      { args: [{ status: 'error', items: [{ id: 1 }], hasFilters: false }], expect: 'error-stale' },
      { args: [{ status: 'success', items: [], hasFilters: false }], expect: 'empty' },
      { args: [{ status: 'success', items: [], hasFilters: true }], expect: 'no-matches' },
      { args: [{ status: 'success', items: [{ id: 1 }], hasFilters: true }], expect: 'ready' },
    ],
    hints: ['Branch on status first, then on whether you have rows from before.', "`items === null` means nothing has loaded yet: loading becomes \"loading\" or \"refreshing\", error becomes \"error\" or \"error-stale\". Only a success with an empty array chooses between \"no-matches\" (filters on) and \"empty\"."],
    explanation: 'Two facts (request status and whether a previous result exists) give the loading/refreshing and error/stale splits. A third fact (filters active) splits empty from no-matches. Each state gets its own, more useful UI.',
    skills: ['state-management'],
  }),
  fnEx({
    slug: 'empty-message',
    title: 'Empty-state copy',
    prompt: 'Export `emptyMessage(view, { entity, filterCount })`. `entity` is a plural noun like `"projects"`. For `"empty"` return `"No <entity> yet."`. For `"no-matches"` return `"No <entity> match <n> filter(s)."` with `filter` for 1 and `filters` otherwise. For any other view return `null`.',
    fn: 'emptyMessage',
    starter: S('emptyMessage(view, { entity, filterCount })'),
    solution: `export function emptyMessage(view, { entity, filterCount }) {
  if (view === 'empty') return 'No ' + entity + ' yet.';
  if (view === 'no-matches') return 'No ' + entity + ' match ' + filterCount + ' ' + (filterCount === 1 ? 'filter' : 'filters') + '.';
  return null;
}`,
    cases: [
      { args: ['empty', { entity: 'projects', filterCount: 0 }], expect: 'No projects yet.' },
      { args: ['no-matches', { entity: 'projects', filterCount: 1 }], expect: 'No projects match 1 filter.' },
      { args: ['no-matches', { entity: 'invoices', filterCount: 3 }], expect: 'No invoices match 3 filters.' },
      { args: ['ready', { entity: 'projects', filterCount: 0 }], expect: null },
    ],
    hints: ['Pluralise on `filterCount === 1`.', "Build the strings with the entity: `'No ' + entity + ' yet.'` for \"empty\", and `'No ' + entity + ' match ' + n + ' filter(s).'` for \"no-matches\". Any other view returns `null`."],
    explanation: 'Saying how many filters are active tells the user why the list is empty and hints at the fix. The "Clear filters" button sits next to this message.',
    skills: ['state-management'],
  }),
  pureFnEx({
    slug: 'list-reducer',
    title: 'Query changes reset page and selection',
    prompt: `Export \`listReducer(state, action)\`. State: \`{ filters, sort, page, selected }\` (\`selected\` is an array of ids). Return a NEW state:

- \`{ type: 'setFilter', key, value }\`: set \`filters[key] = value\`, or delete the key when \`value\` is \`null\` or \`""\`; reset \`page\` to 1 and \`selected\` to \`[]\`.
- \`{ type: 'clearFilters' }\`: \`filters = {}\`, page 1, selection cleared.
- \`{ type: 'setSort', sort }\`: set \`sort\`, page 1, keep the selection.
- \`{ type: 'setPage', page }\`: set \`page\`, keep everything else.
- anything else: return \`state\` unchanged (the same object).`,
    fn: 'listReducer',
    starter: S('listReducer(state, action)'),
    solution: `export function listReducer(state, action) {
  switch (action.type) {
    case 'setFilter': {
      const filters = { ...state.filters };
      if (action.value === null || action.value === '') delete filters[action.key];
      else filters[action.key] = action.value;
      return { ...state, filters, page: 1, selected: [] };
    }
    case 'clearFilters':
      return { ...state, filters: {}, page: 1, selected: [] };
    case 'setSort':
      return { ...state, sort: action.sort, page: 1 };
    case 'setPage':
      return { ...state, page: action.page };
    default:
      return state;
  }
}`,
    cases: [
      { args: [{ filters: {}, sort: 'name', page: 4, selected: [1, 2] }, { type: 'setFilter', key: 'status', value: 'open' }], expect: { filters: { status: 'open' }, sort: 'name', page: 1, selected: [] } },
      { args: [{ filters: { status: 'open', q: 'x' }, sort: 'name', page: 2, selected: [3] }, { type: 'setFilter', key: 'q', value: '' }], expect: { filters: { status: 'open' }, sort: 'name', page: 1, selected: [] } },
      { args: [{ filters: { status: 'open', owner: 'me' }, sort: 'name', page: 2, selected: [3] }, { type: 'setFilter', key: 'owner', value: null }], expect: { filters: { status: 'open' }, sort: 'name', page: 1, selected: [] } },
      { args: [{ filters: { status: 'open' }, sort: 'name', page: 3, selected: [3] }, { type: 'setSort', sort: '-createdAt' }], expect: { filters: { status: 'open' }, sort: '-createdAt', page: 1, selected: [3] } },
      { args: [{ filters: { status: 'open' }, sort: 'name', page: 1, selected: [3] }, { type: 'setPage', page: 2 }], expect: { filters: { status: 'open' }, sort: 'name', page: 2, selected: [3] } },
      { args: [{ filters: { status: 'open', owner: 'me' }, sort: 'name', page: 5, selected: [1] }, { type: 'clearFilters' }], expect: { filters: {}, sort: 'name', page: 1, selected: [] } },
    ],
    hints: ['Copy `filters` before deleting or setting a key.', 'Filter changes change the result set; sort changes only reorder it.'],
    explanation: 'Encoding the reset rules in the reducer, instead of in each button handler, guarantees that no code path can leave the user on a page that no longer exists or with a hidden selection that a bulk action would hit.',
    skills: ['reducers', 'state-management'],
  }),
  spotEx({
    slug: 'spot-blank-refresh',
    title: 'The table flashes on every refresh',
    prompt: 'Every time the list refetches (for example after a sort change), the table disappears, a skeleton flashes, and the scroll position jumps to the top. Click the faulty line.',
    code: code`
      function fetchReducer(state, action) {
        switch (action.type) {
          case 'start': return { ...state, status: 'loading', items: null };
          case 'success': return { status: 'success', items: action.items, error: null };
          case 'failure': return { ...state, status: 'error', error: action.error };
          default: return state;
        }
      }
    `,
    bugLines: [3],
    hints: ['What does the view derive from `items === null`?'],
    explanation: 'Line 3 wipes `items` when a refetch starts, so every refresh looks like a first load. Keep the old items (`{ ...state, status: "loading" }`) and the view will show `refreshing` instead.',
    skills: ['state-management', 'debugging'],
  }),
  matchEx({
    slug: 'match-view-states',
    title: 'Situation → view state',
    prompt: 'Match each situation to the view state it should produce.',
    pairs: [
      ['First visit, request in flight', 'loading'],
      ['Changed sort, old rows still on screen', 'refreshing'],
      ['Refetch failed, old rows on screen', 'error-stale'],
      ['Brand-new account, nothing created', 'empty'],
      ['Filters exclude every row', 'no-matches'],
      ['First request failed', 'error'],
    ],
    hints: ['Do old rows exist? Are filters active?'],
    explanation: 'Each state is defined by request status, whether a previous result exists, and whether filters are active.',
    skills: ['state-management'],
  }),
  stepsEx({
    slug: 'worked-orders-list',
    title: 'Designing the orders list states',
    prompt: 'You are building `/orders`. Walk through the states it needs.',
    steps: [
      { text: 'The page opens. No data has been loaded yet and the request is in flight.',
        question: 'What should render?',
        options: ['Skeleton rows', 'An empty table with "No orders yet."', 'Nothing'], answer: 0 },
      { text: 'Skeleton rows (the `loading` state). The response arrives with 40 orders. The user now changes the status filter to `refunded`.',
        question: 'While the refunded query is loading, what should render?',
        options: ['The 40 old rows, dimmed, with a spinner', 'Skeleton rows again, exactly as on the very first load', 'A blank page'], answer: 0 },
      { text: 'The old rows stay (`refreshing`), and the page resets to 1 with the selection cleared, because the filter changed. The response has zero rows.',
        question: 'Which message?',
        options: ['"No orders match 1 filter." with Clear filters', '"No orders yet." with a button to create the first order', 'An error panel'], answer: 0 },
      { text: '`no-matches`, because a filter is active. If the next refetch fails, the user keeps seeing that message plus a "Could not refresh · Retry" banner (`error-stale`), rather than losing the screen.' },
    ],
    hints: ['Track the three facts: status, previous result, filters.'],
    explanation: 'Thinking through the transitions up front avoids blank flashes, misleading empty copy and lost context on errors.',
    skills: ['state-management'],
  }),
]);

// ---------- Lesson 2: saved views ----------

const savedViews = lesson('saved-views', 'Saved Views and Column Preferences', `
## Users customise list screens

Power users of a CRUD app want to save **views**: a name plus filters, sort and column layout ("My open high-priority tickets"). The hard parts are not storing them. They are:

1. **The app changes underneath saved data.** Columns get added, removed and renamed after a user saved their layout.
2. **Choosing which view opens by default.** The user's own default beats the team's, which beats the system default.
3. **Showing "modified".** Once the user tweaks a filter, the view name should show "· modified" with a Save button, and that needs a reliable comparison.

### Reconciling saved columns

Saved: \`[{ id: 'title', visible: true }, { id: 'owner', visible: false }, { id: 'legacy', visible: true }]\`. Current column definitions: \`title\`, \`assignee\` (renamed from \`owner\`), \`priority\` (new, visible by default).

\`\`\`js
reconcileColumns(saved, defs, { owner: 'assignee' });
// [ { id: 'title', visible: true },
//   { id: 'assignee', visible: false },   // rename applied, choice kept
//   { id: 'priority', visible: true } ]   // new column appended with its default
\`\`\`

Line by line: \`legacy\` no longer exists, so it is dropped. \`owner\` maps to \`assignee\` and keeps the user's choice (hidden). \`priority\` is new, so it is appended at the end with its default visibility. The user's order and choices survive and nothing disappears silently.

### Comparing views

Compare a **canonical** form: filter keys in sorted order, filter arrays sorted (\`['b', 'a']\` and \`['a', 'b']\` mean the same filter), and empty filters dropped. Sort and column order *are* meaningful, so compare them as-is.

### Turning a view into a query

A view (or the URL it produces, \`?sort=-dueDate&status=open\`) reaches the server as strings. Placeholders can bind the filter **values**, but not a column name or \`ASC\`/\`DESC\`, so the server maps each public name through an **allowlist**:

\`\`\`js
const SORTS = { title: 'title', dueDate: 'due_date', priority: 'priority_rank' };
const desc = sort.startsWith('-');
const key = desc ? sort.slice(1) : sort;
if (!Object.hasOwn(SORTS, key)) return res.status(400).json({ error: 'unknown sort', allowed: Object.keys(SORTS) });
const orderBy = SORTS[key] + (desc ? ' DESC' : ' ASC') + ', id ASC';
\`\`\`

Only strings you wrote ever reach the SQL text; the user picks among them. \`Object.hasOwn\` keeps \`constructor\` or \`__proto__\` from passing as a "known" key, and the \`id\` tie-breaker makes the order stable. Filters work the same way: an unknown filter key is a \`400\`, not silently ignored, so a typo (\`?stauts=open\`) does not return everything, and nobody can filter on a column you never meant to expose (\`?password_hash=...\`). A saved view is stored data, so it goes through the same allowlist every time it is applied.

### Common mistakes

- Iterating only the saved columns, so new columns never appear for users with saved layouts.
- Interpolating the saved sort into SQL (\`ORDER BY \${view.sort}\`). A stored value is still user input.
- Resetting a user's whole layout whenever the column set changes.
- Comparing filter objects with \`JSON.stringify\` directly, so key order makes an unchanged view look "modified".
- Sharing a view by encoding its full state in a URL that breaks when columns are renamed. Share the view id instead.
`, [
  quiz({
    slug: 'quiz-new-column',
    prompt: 'A user saved a column layout last year. Since then the team added a `priority` column that is visible by default. What should the user see?',
    options: [
      'Their layout, plus `priority` appended with its default visibility',
      'Their saved layout exactly, with `priority` hidden because it was not part of what they saved',
      'The product\'s default layout, because saved layouts are discarded whenever the column set changes',
      'An error banner asking them to delete and re-create the saved view before continuing',
    ],
    answer: 0,
    hints: ['Respect the user\'s choices, but they never chose to hide a column that did not exist.'],
    explanation: 'The user never made a decision about `priority`, so it gets its default. Appending keeps their ordering intact. Silently hiding new columns means users with saved views never discover features.',
    skills: ['state-management'],
  }),
  pureFnEx({
    slug: 'reconcile-columns',
    title: 'Challenge: reconcile saved columns',
    difficulty: 3,
    prompt: `Export \`reconcileColumns(saved, defs, renames)\`.

- \`saved\`: the user's \`[{ id, visible }]\` in their chosen order.
- \`defs\`: current column definitions \`[{ id, defaultVisible }]\` in the product's default order.
- \`renames\`: \`{ oldId: newId }\`.

Return \`[{ id, visible }]\`: first the saved columns in saved order, with renames applied, dropping ids that are not in \`defs\` and dropping duplicates (keep the first occurrence after renaming); then every def not yet included, in \`defs\` order, with \`visible: defaultVisible\`.`,
    fn: 'reconcileColumns',
    starter: S('reconcileColumns(saved, defs, renames)'),
    solution: `export function reconcileColumns(saved, defs, renames) {
  const known = new Map(defs.map((d) => [d.id, d]));
  const out = [];
  const seen = new Set();
  for (const col of saved) {
    const id = Object.hasOwn(renames, col.id) ? renames[col.id] : col.id;
    if (!known.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, visible: col.visible });
  }
  for (const def of defs) if (!seen.has(def.id)) out.push({ id: def.id, visible: def.defaultVisible });
  return out;
}`,
    cases: [
      { args: [[{ id: 'title', visible: true }, { id: 'owner', visible: false }, { id: 'legacy', visible: true }], [{ id: 'title', defaultVisible: true }, { id: 'assignee', defaultVisible: true }, { id: 'priority', defaultVisible: true }], { owner: 'assignee' }],
        expect: [{ id: 'title', visible: true }, { id: 'assignee', visible: false }, { id: 'priority', visible: true }] },
      { args: [[{ id: 'b', visible: true }, { id: 'a', visible: true }], [{ id: 'a', defaultVisible: true }, { id: 'b', defaultVisible: false }, { id: 'c', defaultVisible: false }], {}],
        expect: [{ id: 'b', visible: true }, { id: 'a', visible: true }, { id: 'c', visible: false }] },
      { args: [[{ id: 'owner', visible: false }, { id: 'assignee', visible: true }], [{ id: 'assignee', defaultVisible: true }], { owner: 'assignee' }],
        expect: [{ id: 'assignee', visible: false }] },
      { args: [[{ id: 'constructor', visible: false }], [{ id: 'constructor', defaultVisible: true }], {}],
        expect: [{ id: 'constructor', visible: false }] },
      { args: [[], [{ id: 'x', defaultVisible: true }, { id: 'y', defaultVisible: false }], {}],
        expect: [{ id: 'x', visible: true }, { id: 'y', visible: false }] },
    ],
    hints: ['Build a Map of current defs for lookups.', 'Apply the rename before checking whether the id is known or already seen.', 'A second loop over `defs` appends whatever is missing.'],
    explanation: 'Two passes give both properties users care about: their order and choices are preserved (first pass), and nothing new is ever silently hidden (second pass). Applying renames before the duplicate check handles layouts that somehow contain both the old and new id.',
    skills: ['data-transformation', 'state-management'],
  }),
  fnEx({
    slug: 'visible-columns',
    title: 'Columns to render',
    prompt: 'Export `visibleColumns(saved, defs)`. With no renames, apply the same reconcile rules as the challenge (saved order first, unknown ids dropped, missing defs appended with their default), then return only the ids that are visible.',
    fn: 'visibleColumns',
    starter: S('visibleColumns(saved, defs)'),
    solution: `export function visibleColumns(saved, defs) {
  const known = new Set(defs.map((d) => d.id));
  const seen = new Set();
  const out = [];
  for (const col of saved) {
    if (!known.has(col.id) || seen.has(col.id)) continue;
    seen.add(col.id);
    if (col.visible) out.push(col.id);
  }
  for (const def of defs) if (!seen.has(def.id) && def.defaultVisible) out.push(def.id);
  return out;
}`,
    cases: [
      { args: [[{ id: 'title', visible: true }, { id: 'due', visible: false }], [{ id: 'title', defaultVisible: true }, { id: 'due', defaultVisible: true }, { id: 'tags', defaultVisible: true }]], expect: ['title', 'tags'] },
      { args: [[{ id: 'gone', visible: true }], [{ id: 'a', defaultVisible: false }, { id: 'b', defaultVisible: true }]], expect: ['b'] },
      { args: [[{ id: 'b', visible: true }, { id: 'a', visible: true }], [{ id: 'a', defaultVisible: true }, { id: 'b', defaultVisible: true }]], expect: ['b', 'a'] },
    ],
    hints: ['Same two passes as the challenge, but collect only visible ids.', "Pass 1 walks `saved`, skipping ids not in `defs` and ids already seen, and pushes `col.id` when `col.visible`. Pass 2 appends each def never seen whose `defaultVisible` is true."],
    explanation: 'This is the render-time version of reconciliation. It is a pure function of the saved prefs and the current defs, so it is cheap to run on every render.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'saved-views', 'reconcile-columns'),
  }),
  fnEx({
    slug: 'resolve-view',
    title: 'Which view opens by default?',
    prompt: 'Export `resolveView(views, { userId, teamId })`. Each view is `{ id, scope, ownerId, isDefault }` with `scope` `"user" | "team" | "system"`. Return the id of the first match in this priority: the user\'s own default (`scope "user"`, `ownerId === userId`, `isDefault`); the team default (`scope "team"`, `ownerId === teamId`, `isDefault`); the system default (`scope "system"`, `isDefault`); otherwise the first system view; otherwise `null`.',
    fn: 'resolveView',
    starter: S('resolveView(views, { userId, teamId })'),
    solution: `export function resolveView(views, { userId, teamId }) {
  const pick = (pred) => views.find(pred)?.id ?? null;
  return pick((v) => v.scope === 'user' && v.ownerId === userId && v.isDefault)
    ?? pick((v) => v.scope === 'team' && v.ownerId === teamId && v.isDefault)
    ?? pick((v) => v.scope === 'system' && v.isDefault)
    ?? pick((v) => v.scope === 'system');
}`,
    cases: [
      { args: [[{ id: 's1', scope: 'system', ownerId: null, isDefault: true }, { id: 't1', scope: 'team', ownerId: 'T', isDefault: true }, { id: 'u1', scope: 'user', ownerId: 'U', isDefault: true }], { userId: 'U', teamId: 'T' }], expect: 'u1' },
      { args: [[{ id: 's1', scope: 'system', ownerId: null, isDefault: true }, { id: 't1', scope: 'team', ownerId: 'T', isDefault: true }, { id: 'u2', scope: 'user', ownerId: 'OTHER', isDefault: true }], { userId: 'U', teamId: 'T' }], expect: 't1' },
      { args: [[{ id: 's1', scope: 'system', ownerId: null, isDefault: false }, { id: 's2', scope: 'system', ownerId: null, isDefault: true }, { id: 't9', scope: 'team', ownerId: 'X', isDefault: true }], { userId: 'U', teamId: 'T' }], expect: 's2' },
      { args: [[{ id: 't1', scope: 'team', ownerId: 'T', isDefault: false }, { id: 's2', scope: 'system', ownerId: null, isDefault: true }], { userId: 'U', teamId: 'T' }], expect: 's2' },
      { args: [[{ id: 's1', scope: 'system', ownerId: null, isDefault: false }, { id: 'u1', scope: 'user', ownerId: 'U', isDefault: false }], { userId: 'U', teamId: 'T' }], expect: 's1' },
      { args: [[], { userId: 'U', teamId: 'T' }], expect: null },
    ],
    hints: ['Try each rule in order; the first one that finds a view wins.', "Write `pick(pred) = views.find(pred)?.id ?? null` and chain the four rules with `??`: user default, team default, system default, then any system view."],
    explanation: 'Writing the fallback chain as ordered predicates makes the priority explicit and testable. Checking `ownerId` matters: another user\'s or another team\'s default must never leak into this user\'s screen.',
    skills: ['authorization'],
  }),
  pureFnEx({
    slug: 'is-modified',
    title: 'Has the user changed the view?',
    prompt: `Export \`isModified(view, current)\`. Both have \`{ filters, sort, columns }\`: \`filters\` maps keys to a string or an array of strings, \`sort\` is a string, \`columns\` is an array of visible ids. Return \`true\` when they differ, comparing:

- filters canonically: ignore key order, ignore the order and duplicates inside array values, treat an empty array or \`""\` as absent, and treat a one-element array as equal to that single string;
- \`sort\` and \`columns\` exactly (order matters).`,
    fn: 'isModified',
    starter: S('isModified(view, current)'),
    solution: `function canon(filters) {
  const out = {};
  for (const key of Object.keys(filters).sort()) {
    const raw = filters[key];
    const values = [...new Set(Array.isArray(raw) ? raw : [raw])].filter((v) => v !== '').sort();
    if (values.length) out[key] = values;
  }
  return JSON.stringify(out);
}

export function isModified(view, current) {
  return canon(view.filters) !== canon(current.filters)
    || view.sort !== current.sort
    || JSON.stringify(view.columns) !== JSON.stringify(current.columns);
}`,
    cases: [
      { args: [{ filters: { status: ['open', 'blocked'], owner: 'me' }, sort: '-due', columns: ['title', 'due'] }, { filters: { owner: 'me', status: ['blocked', 'open'] }, sort: '-due', columns: ['title', 'due'] }], expect: false },
      { args: [{ filters: { status: ['open'] }, sort: '-due', columns: ['title'] }, { filters: { status: 'open', q: '' }, sort: '-due', columns: ['title'] }], expect: false },
      { args: [{ filters: { status: ['open'] }, sort: '-due', columns: ['title'] }, { filters: { status: ['open', 'done'] }, sort: '-due', columns: ['title'] }], expect: true },
      { args: [{ filters: {}, sort: '-due', columns: ['title', 'due'] }, { filters: {}, sort: '-due', columns: ['due', 'title'] }], expect: true },
      { args: [{ filters: {}, sort: 'due', columns: [] }, { filters: { tags: [] }, sort: '-due', columns: [] }], expect: true },
      { args: [{ filters: { tags: ['a', 'a'] }, sort: 's', columns: [] }, { filters: { tags: ['a'] }, sort: 's', columns: [] }], expect: false },
    ],
    hints: ['Write a `canon(filters)` that returns a string you can compare.', 'Normalise every filter value to a sorted, de-duplicated array without empties.'],
    explanation: 'The "modified" badge must not appear just because the UI rebuilt the filter object in a different key order or the user ticked statuses in a different sequence. Canonicalising filters (but not sort or column order, which the user can see) gives the comparison users expect.',
    skills: ['data-transformation'],
  }),
  spotEx({
    slug: 'spot-new-columns-hidden',
    title: 'New columns never show up',
    prompt: 'The team shipped a new `priority` column (visible by default), but users with a saved layout never see it. Click the faulty line.',
    code: code`
      function visibleColumns(saved, defs) {
        const known = new Set(defs.map((d) => d.id));
        const source = saved.length ? saved : defs.map((d) => ({ id: d.id, visible: d.defaultVisible }));
        return source.filter((c) => known.has(c.id) && c.visible).map((c) => c.id);
      }
    `,
    bugLines: [3],
    hints: ['When a saved layout exists, where do new defs come from?'],
    explanation: 'Line 3 uses the saved layout *instead of* the defs whenever one exists, so defs added later are never considered. Use the saved layout first, then append missing defs with their default visibility.',
    skills: ['debugging'],
  }),
  flashcard({
    slug: 'card-share-view-id',
    front: 'Why share a saved view by its id rather than by encoding its full state in the URL?',
    back: 'The id keeps working when columns are renamed or the view is updated, and long filter state does not leak into links. The server can also check the viewer may see that view.',
    explanation: 'Ad-hoc filters belong in the URL (they are part of navigation); named views are records with ids, owners and permissions.',
  }),
  writtenEx({
    slug: 'design-saved-views',
    title: 'Design: saved views for a ticket list',
    difficulty: 2,
    prompt: 'Product wants saved views on the support ticket list: personal views, team views that leads can publish, a default per user, and sharing a view link with a colleague. Describe the storage shape, the API endpoints, how the default view is chosen, how you handle columns being added or renamed later, and who may edit or see a team view.',
    starter: 'Storage:\n\nAPI:\n\nDefault resolution:\n\nColumn evolution:\n\nPermissions:\n',
    solution: `Storage: views(id, scope ['user'|'team'|'system'], owner_id (user or team id), name, filters JSON, sort, columns JSON [{id, visible}], is_default, created_by, updated_at). Unique (scope, owner_id, name). At most one is_default per (scope, owner_id) via a partial unique index or a check in the service.

API: GET /ticket-views (the user's own + their teams' + system), POST /ticket-views, PATCH /ticket-views/:id, DELETE /ticket-views/:id, POST /ticket-views/:id/make-default. The list page URL carries ?view=<id> plus any ad-hoc filter overrides; "modified" compares current state with the stored view canonically.

Default: user default > team default (for the user's team) > system default > first system view; computed server-side so all clients agree.

Column evolution: store column ids, not positions; on read, reconcile with current defs: apply a renames map maintained with the code, drop unknown ids, append new columns with their default visibility. Never rewrite stored rows eagerly; reconciliation at read time is idempotent.

Permissions: personal views visible/editable by the owner only; team views visible to team members, editable by team leads; system views editable by admins. Sharing a link to a personal view: either copy it into the recipient's views ("Save a copy") or open it read-only; never expose another user's view by id without a check (404 if not visible).`,
    rubric: [
      { id: 'storage', label: 'Gives a views table with scope, owner, filters/sort/columns, and a default flag with one-default-per-owner enforcement.' },
      { id: 'resolution', label: 'States the user > team > system default chain, ideally computed server-side.' },
      { id: 'evolution', label: 'Handles added/removed/renamed columns by reconciling ids at read time instead of resetting layouts.' },
      { id: 'permissions', label: 'Separates who can see and who can edit personal, team and system views, and checks access when a view id is shared.' },
    ],
    hints: ['Treat views as records with owners, not as browser preferences.'],
    explanation: 'Saved views look like UI preferences but behave like shared records: they need ownership, permissions, a default rule and a migration story for the column set.',
    skills: ['schema-design', 'authorization'],
  }),
  codeEx({
    slug: 'list-with-allowlisted-sort',
    title: 'Apply a view\'s sort and filters safely (real SQLite)',
    prompt: `Export \`listTasks(db, view)\` for \`tasks(id INTEGER PRIMARY KEY, title TEXT, status TEXT, due_date TEXT, owner_id INTEGER)\`. \`view\` is \`{ sort, filters }\` from a saved view or the URL, and every part of it is untrusted.

- \`sort\` is a public name, optionally prefixed with \`-\` for descending: \`title\` → \`title\`, \`dueDate\` → \`due_date\`, \`status\` → \`status\`. Missing or empty → \`dueDate\` ascending. Always add \`id ASC\` as the tie-breaker.
- \`filters\` may contain \`status\` and \`ownerId\` (→ \`owner_id\`), each compared with \`=\` and a bound value.
- An unknown sort name (including anything that looks like SQL) → \`{ ok: false, status: 400, error: 'unknown sort' }\`; an unknown filter key → \`{ ok: false, status: 400, error: 'unknown filter', key }\` with the first unknown key. Nothing is queried in either case.
- Success → \`{ ok: true, rows: [{ id, title }] }\`.

Only your own fixed strings may appear in the SQL text.`,
    starter: S('listTasks(db, view)'),
    solution: `const SORTS = { title: 'title', dueDate: 'due_date', status: 'status' };
const FILTERS = { status: 'status', ownerId: 'owner_id' };

export function listTasks(db, view) {
  const sort = view.sort || 'dueDate';
  const desc = sort.startsWith('-');
  const key = desc ? sort.slice(1) : sort;
  if (!Object.hasOwn(SORTS, key)) return { ok: false, status: 400, error: 'unknown sort' };
  const where = [];
  const params = [];
  for (const [name, value] of Object.entries(view.filters ?? {})) {
    if (!Object.hasOwn(FILTERS, name)) return { ok: false, status: 400, error: 'unknown filter', key: name };
    where.push(FILTERS[name] + ' = ?');
    params.push(value);
  }
  const sql = 'SELECT id, title FROM tasks' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY ' + SORTS[key] + (desc ? ' DESC' : ' ASC') + ', id ASC';
  return { ok: true, rows: db.prepare(sql).all(...params).map((r) => ({ id: r.id, title: r.title })) };
}`,
    tests: [
      t('sorts by an allowed name in either direction, ties by id', `${has('listTasks')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.listTasks(db, { sort: 'dueDate' }).rows.map((r) => r.id), [3, 1, 4, 2]); assert.deepStrictEqual(mod.listTasks(db, { sort: '-dueDate' }).rows.map((r) => r.id), [2, 1, 4, 3]); assert.deepStrictEqual(mod.listTasks(db, { sort: 'title' }).rows.map((r) => r.title), ['Alpha', 'Bravo', 'Charlie', 'Delta']); assert.deepStrictEqual(mod.listTasks(db, {}).rows.map((r) => r.id), [3, 1, 4, 2], 'default: dueDate ascending');`),
      t('filters are bound values', `${has('listTasks')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(plain(mod.listTasks(db, { sort: 'title', filters: { status: 'open', ownerId: 7 } })), { ok: true, rows: [{ id: 1, title: 'Bravo' }, { id: 4, title: 'Delta' }] }); assert.deepStrictEqual(mod.listTasks(db, { filters: { status: "open' OR '1'='1" } }).rows, []);`),
      t('edge: an injection-shaped or unknown sort is a 400 and never reaches SQL', `${has('listTasks')} ${DB} ${TASKS_SQL} const sqls = []; const p0 = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return p0(sql); }; for (const sort of ['title; DROP TABLE tasks', '(SELECT password FROM users)', 'owner_id', '-constructor', '__proto__']) { assert.deepStrictEqual(mod.listTasks(db, { sort }), { ok: false, status: 400, error: 'unknown sort' }, sort); } assert.ok(sqls.every((s) => !/DROP|password|constructor|proto/i.test(s)), 'the sort value reached the SQL text: ' + sqls.join(' | ')); assert.equal(sqls.length, 0, 'reject before querying'); assert.equal(p0('SELECT COUNT(*) AS n FROM tasks').get().n, 4);`),
      t('edge: an unknown filter key is a 400, not ignored', `${has('listTasks')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.listTasks(db, { sort: 'title', filters: { status: 'open', stauts: 'done' } }), { ok: false, status: 400, error: 'unknown filter', key: 'stauts' }); assert.deepStrictEqual(mod.listTasks(db, { filters: { password_hash: 'x' } }), { ok: false, status: 400, error: 'unknown filter', key: 'password_hash' });`),
    ],
    hints: ['Strip a leading `-`, then look the rest up with `Object.hasOwn(SORTS, key)`; only the mapped column name goes into the SQL.', 'Loop over the filter entries: an unknown key returns the 400 at once, a known one adds `column = ?` and pushes its value.'],
    explanation: 'The allowlist turns an untrusted string into one of a few strings you wrote, so `ORDER BY` can be built safely even though placeholders cannot bind identifiers. Values still travel as parameters, which is why the quoted `OR` in the filter finds nothing. Rejecting unknown sort and filter names with 400 tells the client its view is broken instead of silently returning an unsorted or unfiltered list, and keeps internal columns out of reach.',
    skills: ['sort-filter-allowlist', 'injection-defense'],
  }),
  pureFnEx({
    slug: 'parse-filter-params',
    title: 'Reject unknown filter keys',
    prompt: `Export \`parseFilters(query, allowed)\`. \`query\` is a parsed query string (all values are strings); \`allowed\` maps each public filter name to its type, \`'string'\` or \`'int'\`. The keys \`sort\`, \`page\` and \`limit\` belong to other code: skip them.

- Any other key not in \`allowed\` (own keys only: \`constructor\` is not allowed) → \`{ ok: false, status: 400, unknown: [...] }\` listing EVERY unknown key in query order.
- An \`'int'\` value that is not a whole number written in digits (optionally with a leading \`-\`) → \`{ ok: false, status: 400, invalid: [key] }\` for the first such key (unknown keys are reported first).
- Otherwise \`{ ok: true, filters }\` with \`'int'\` values converted to numbers, in query order.

Do not modify the inputs.`,
    fn: 'parseFilters',
    starter: S('parseFilters(query, allowed)'),
    solution: `const RESERVED = new Set(['sort', 'page', 'limit']);

export function parseFilters(query, allowed) {
  const keys = Object.keys(query).filter((k) => !RESERVED.has(k));
  const unknown = keys.filter((k) => !Object.hasOwn(allowed, k));
  if (unknown.length) return { ok: false, status: 400, unknown };
  const filters = {};
  for (const k of keys) {
    if (allowed[k] === 'int') {
      if (!/^-?\\d+$/.test(query[k])) return { ok: false, status: 400, invalid: [k] };
      filters[k] = Number(query[k]);
    } else filters[k] = query[k];
  }
  return { ok: true, filters };
}`,
    cases: [
      { args: [{ status: 'open', ownerId: '7', sort: '-dueDate' }, { status: 'string', ownerId: 'int' }], expect: { ok: true, filters: { status: 'open', ownerId: 7 } } },
      { args: [{ stauts: 'open', page: '2' }, { status: 'string', ownerId: 'int' }], expect: { ok: false, status: 400, unknown: ['stauts'] } },
      { args: [{ password_hash: 'x', status: 'open', role: 'admin' }, { status: 'string' }], expect: { ok: false, status: 400, unknown: ['password_hash', 'role'] }, label: 'edge: every unknown key is listed, not only the first' },
      { args: [{ constructor: 'x' }, { status: 'string' }], expect: { ok: false, status: 400, unknown: ['constructor'] }, label: 'edge: inherited names are not allowed keys' },
      { args: [{ ownerId: '7 OR 1=1' }, { ownerId: 'int' }], expect: { ok: false, status: 400, invalid: ['ownerId'] }, label: 'edge: a non-numeric int filter is rejected' },
      { args: [{ ownerId: '-3', limit: '10' }, { ownerId: 'int' }], expect: { ok: true, filters: { ownerId: -3 } } },
      { args: [{}, { status: 'string' }], expect: { ok: true, filters: {} } },
    ],
    hints: ['Collect the unknown keys first (skipping sort, page and limit) and return them all in one 400.', '`Object.hasOwn(allowed, key)` rejects `constructor`; `/^-?\\d+$/` accepts only whole numbers.'],
    explanation: 'Rejecting unknown filters is what makes a typo visible: `?stauts=open` silently ignored would return every task and look like a bug in the data. Listing every unknown key in one response saves the client a round trip per mistake. The same allowlist that names the filters also decides their types, so `7 OR 1=1` never becomes a number or a query.',
    skills: ['sort-filter-allowlist', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-order-by',
    title: 'ORDER BY from an allowlist',
    prompt: 'Arrange the lines into `orderBy(sortParam)`: a leading `-` means descending; return `null` for a name that is not an own key of `SORT_COLUMNS`; otherwise return the ORDER BY clause with an `id ASC` tie-breaker.',
    lines: [
      'function orderBy(sortParam) {',
      '  const desc = sortParam.startsWith("-");',
      '  const key = desc ? sortParam.slice(1) : sortParam;',
      '  if (!Object.hasOwn(SORT_COLUMNS, key)) return null;',
      '  return "ORDER BY " + SORT_COLUMNS[key] + (desc ? " DESC" : " ASC") + ", id ASC";',
      '}',
    ],
    distractors: ['  return "ORDER BY " + key + (desc ? " DESC" : " ASC") + ", id ASC";'],
    hints: ['The key depends on whether there was a `-`.', 'Which return puts the user\'s own text into SQL?'],
    explanation: 'The direction is read first because the key is what is left after removing the `-`. The guard rejects anything that is not an allowlisted name, and the final line uses the mapped column, never `key` itself. The distractor interpolates the user\'s string, which is SQL injection through ORDER BY.',
    skills: ['sort-filter-allowlist'],
  }),
  fillEx({
    slug: 'fill-sort-allowlist',
    title: 'Guard the sort column',
    prompt: 'Fill the blanks so only allowlisted sort names reach the SQL and anything else is rejected as a bad request.',
    template: "const SORTS = { title: 'title', dueDate: 'due_date' };\nif (!Object.___(SORTS, req.query.sort)) return res.status(___).json({ error: 'unknown sort' });\nconst sql = 'SELECT id, title FROM tasks ORDER BY ' + SORTS[req.query.___] + ', id ASC';",
    blanks: [['hasOwn'], ['400'], ['sort']],
    hints: ['A plain `in` check would also accept inherited names like `constructor`.', 'The SQL uses the mapped value, looked up by the same key you checked.'],
    explanation: '`Object.hasOwn` accepts only the keys you defined. A bad sort is the client\'s mistake, so 400. The ORDER BY then uses `SORTS[key]`, one of your two column names, so the user chooses between fixed strings instead of writing SQL.',
    skills: ['sort-filter-allowlist'],
  }),
  matchEx({
    slug: 'match-view-changes',
    title: 'Column change → reconcile result',
    prompt: 'Match each change to the product\'s columns with how a user\'s saved layout should react.',
    pairs: [
      ['A column is added', 'appended with its default visibility'],
      ['A column is removed', 'silently dropped from the layout'],
      ['A column is renamed', 'mapped to the new id, keeping the user\'s choice'],
      ['The default order changes', 'saved order is kept as the user chose it'],
    ],
    hints: ['Preserve user decisions; default only what they never decided.'],
    explanation: 'Reconciliation keeps every decision the user made and fills in defaults only for columns they have never seen.',
    skills: ['state-management'],
  }),
]);

export default module_(M, 'List Screen States', [viewStates, savedViews]);
