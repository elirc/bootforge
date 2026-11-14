import { lesson, module_, codeEx, fnEx, quiz, flashcard, spotEx, matchEx, stepsEx, writtenEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB, HOUSE_LINK } from '../_crud.mjs';
import { ticketAssigneeFilter } from './_tickets.mjs';
import dateFilters from './date-filters.mjs';

const { t, ref, S, has } = crudHelpers('crud-lists');
const M = 'list-states';

// ---------- Lesson 1: view states ----------

const viewStates = lesson('view-states', 'Loading, Empty, and Error States', `
## Retrieve first: requests finish out of order

*React State Management* modelled a fetch as a status union and dropped responses that arrive for a request that is no longer current ([Fetch Lifecycle](/lesson/react-state/effects-and-data/fetch-lifecycle)). A list screen fetches on every filter, sort and page change, so it needs that rule all the time.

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

### Infinite scroll with a cursor

Cursor-paged lists answer with the house shape \`{ items, nextCursor }\` (${HOUSE_LINK}). The screen appends each page to the rows it has, stops asking when \`nextCursor\` is \`null\`, and drops a page that answers an older query: after a filter change, the next page of the *old* filter must never be appended. A query change starts again from the first page with no cursor. If the server answers 400 for the cursor (it expired, or was made for another sort), the client also restarts from the first page, deliberately and visibly, because the server never restarts silently.

### Common mistakes

- Setting \`items = null\` when a refetch starts.
- One "empty" message for both "nothing exists" and "nothing matches".
- Keeping the page number after a filter change, which lands the user on an empty page 7.
- Keeping a selection of rows that no longer match the query.
`, [
  retrieve('react-state/effects-and-data/fetch-status-and-races', quiz({
    slug: 'retrieve-stale-list-response',
    title: 'The slow response for the old filter',
    prompt: 'The user filters by `open`, then quickly by `done`. The `open` response is slow and arrives **after** the `done` response. What should the list show?',
    options: [
      'The `done` rows, and the late `open` response is dropped',
      'The `open` rows, because that response arrived last',
      'Both sets merged, de-duplicated by id',
      'An error, because two responses arrived for one list',
    ],
    answer: 0,
    hints: ['Which request matches what the filter bar says now?'],
    explanation: 'Only the response for the current query may update the screen. Tag each request with its query (or a request id) and ignore responses for anything older, otherwise the screen shows `open` rows under a `done` filter.',
    skills: ['state-management', 'async-control-flow'],
  })),
  quiz({
    slug: 'quiz-no-matches',
    prompt: 'A user with 300 projects filters by `status = archived` and gets zero rows. What should the screen say?',
    options: [
      '"No projects match this filter" and Clear filters',
      '"No projects yet. Create your first project."',
      'A generic error panel with a Retry button',
      'Nothing: the table header with an empty body',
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
    tier: 'core',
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
    hints: ['Branch on status first, then on whether you have rows from before.', 'Use three early returns: one for `loading`, one for `error`, and the rest is `success`. In the first two, `items === null` tells you whether there is anything from before to keep on screen.', 'Shape: `if (status === \'loading\') return items === null ? \'loading\' : \'refreshing\';`, the same pattern for `error`, then `items.length === 0` decides between `no-matches` and `empty` by `hasFilters`.'],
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
    hints: ['Pluralise on `filterCount === 1`.', 'Two `if` statements on `view`, then `return null` for everything else. Build the strings with concatenation.', 'Shape of the second string: `\'No \' + entity + \' match \' + filterCount + \' \' + <filter or filters> + \'.\'`.'],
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
  ticketAssigneeFilter,
  retrieve('fullstack-crud/api-patterns/cursor-over-offset', pureFnEx({
    slug: 'append-page',
    title: 'Append a cursor page to the list',
    prompt: `Export \`appendPage(state, response)\` for an infinite-scroll list. \`state\` is \`{ query, items, nextCursor }\` (\`items\` is \`null\` before the first page); \`response\` is \`{ query, items, nextCursor }\` from the house list shape plus the query it answered. Return a NEW state:

- a response whose \`query\` differs from \`state.query\` is stale: return \`state\` itself, unchanged;
- otherwise append \`response.items\` to the current items (an empty list when \`null\`), skipping any id that is already on screen, and take the response's \`nextCursor\`.

Do not modify the inputs (the tests freeze them).`,
    fn: 'appendPage',
    starter: S('appendPage(state, response)'),
    solution: `export function appendPage(state, response) {
  if (response.query !== state.query) return state;
  const current = state.items ?? [];
  const seen = new Set(current.map((item) => item.id));
  const fresh = response.items.filter((item) => !seen.has(item.id));
  return { ...state, items: [...current, ...fresh], nextCursor: response.nextCursor };
}`,
    cases: [
      { args: [{ query: 'status=open', items: null, nextCursor: null }, { query: 'status=open', items: [{ id: 9 }, { id: 7 }], nextCursor: 'c1' }], expect: { query: 'status=open', items: [{ id: 9 }, { id: 7 }], nextCursor: 'c1' } },
      { args: [{ query: 'status=open', items: [{ id: 9 }, { id: 7 }], nextCursor: 'c1' }, { query: 'status=open', items: [{ id: 7 }, { id: 4 }], nextCursor: null }], expect: { query: 'status=open', items: [{ id: 9 }, { id: 7 }, { id: 4 }], nextCursor: null } },
      { args: [{ query: 'status=done', items: null, nextCursor: null }, { query: 'status=open', items: [{ id: 9 }], nextCursor: 'c1' }], expect: { query: 'status=done', items: null, nextCursor: null } },
      { args: [{ query: 'q=ship', items: [], nextCursor: 'c2' }, { query: 'q=ship', items: [], nextCursor: null }], expect: { query: 'q=ship', items: [], nextCursor: null } },
    ],
    hints: ['Check the query first; a stale page changes nothing.', 'Put the ids already on screen in a `Set`, `filter` the new page against it, and spread both lists into a new array.'],
    explanation: '*Full-Stack CRUD* built the keyset query behind `nextCursor`; this is the client half. Comparing the response\'s query with the current one is the race rule from React State applied to pages, and skipping ids already shown keeps a row from appearing twice when data shifts between requests. `nextCursor: null` is how the screen knows to stop asking.',
    skills: ['pagination', 'state-management'],
  })),
  writtenEx({
    slug: 'explain-list-states',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: the states of a list screen',
    prompt: 'In 2–3 sentences, explain how a list screen tells loading from refreshing and empty from no-matches, and what a filter change must reset.',
    solution: 'Items stay null until the first load and keep their old value during a refetch or after a failed one, which separates loading from refreshing and error from a stale-error banner. Zero rows with filters active is no-matches, without filters it is empty. A filter change resets the page to 1 and clears the selection, because the old rows may be gone.',
    rubric: [
      { id: 'facts', label: 'Status, whether a previous result exists, and whether filters are active decide the state.' },
      { id: 'reset-why', label: 'A filter change resets the page and the selection, because the old page and the selected rows may no longer exist in the result.' },
    ],
    hints: ['Which three facts decide the state?'],
    explanation: 'Seven states from three facts: that is what lets the screen keep its rows on refresh and say the right thing when nothing shows.',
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

### Common mistakes

- Iterating only the saved columns, so new columns never appear for users with saved layouts.
- Resetting a user's whole layout whenever the column set changes.
- Comparing filter objects with \`JSON.stringify\` directly, so key order makes an unchanged view look "modified".
- Sharing a view by encoding its full state in a URL that breaks when columns are renamed. Share the view id instead.

### One default per owner, enforced by the schema

"At most one default view per user" is a rule the database can keep for you, the way *SQL & Data Modeling* used UNIQUE constraints ([Constraints and Integrity](/lesson/sql-data/mutations-and-modeling/constraints-and-integrity)): a **partial** unique index, \`CREATE UNIQUE INDEX one_default ON views(scope, owner_id) WHERE is_default = 1\`. Making a view the default then clears the old default and sets the new one in one transaction.
`, [
  retrieve('sql-data/mutations-and-modeling/constraints-guard-integrity', codeEx({
    slug: 'one-default-view',
    title: 'One default view per owner (real SQLite)',
    prompt: `Export \`createViewsSchema(db)\` that creates \`views(id INTEGER PRIMARY KEY, scope TEXT NOT NULL, owner_id INTEGER NOT NULL, name TEXT NOT NULL, is_default INTEGER NOT NULL DEFAULT 0)\` and lets the **database** enforce two rules:

- names are unique per \`(scope, owner_id)\`;
- each \`(scope, owner_id)\` has at most one view with \`is_default = 1\` (any number of non-default views is fine).

Also export \`makeDefault(db, scope, ownerId, viewId)\`: in one transaction, clear the owner's current default and set \`viewId\` as the default; return \`false\` (changing nothing) when \`viewId\` is not one of that owner's views in that scope, otherwise \`true\`.`,
    starter: S('createViewsSchema(db)') + '\n' + S('makeDefault(db, scope, ownerId, viewId)'),
    solution: `export function createViewsSchema(db) {
  db.exec(\`
    CREATE TABLE views(id INTEGER PRIMARY KEY, scope TEXT NOT NULL, owner_id INTEGER NOT NULL, name TEXT NOT NULL, is_default INTEGER NOT NULL DEFAULT 0, UNIQUE(scope, owner_id, name));
    CREATE UNIQUE INDEX one_default_view ON views(scope, owner_id) WHERE is_default = 1;
  \`);
}

export function makeDefault(db, scope, ownerId, viewId) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const view = db.prepare('SELECT id FROM views WHERE id = ? AND scope = ? AND owner_id = ?').get(viewId, scope, ownerId);
    if (!view) { db.exec('ROLLBACK'); return false; }
    db.prepare('UPDATE views SET is_default = 0 WHERE scope = ? AND owner_id = ? AND is_default = 1').run(scope, ownerId);
    db.prepare('UPDATE views SET is_default = 1 WHERE id = ?').run(viewId);
    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: (() => {
      const SEED = `${DB} mod.createViewsSchema(db); const add = (id, scope, owner, name, def) => db.prepare('INSERT INTO views VALUES (?, ?, ?, ?, ?)').run(id, scope, owner, name, def); const defaults = (scope, owner) => db.prepare('SELECT id FROM views WHERE scope = ? AND owner_id = ? AND is_default = 1 ORDER BY id').all(scope, owner).map((r) => r.id);`;
      return [
        t('a second default for the same owner is refused by the database', `${has('createViewsSchema')} ${SEED} add(1, 'user', 7, 'Mine', 1); add(2, 'user', 7, 'Open', 0); add(3, 'user', 7, 'Done', 0); assert.throws(() => add(4, 'user', 7, 'Late', 1), /UNIQUE/i); add(5, 'user', 8, 'Theirs', 1); add(6, 'team', 7, 'Team', 1); assert.deepStrictEqual(defaults('user', 7), [1]);`),
        t('names are unique per owner and scope', `${has('createViewsSchema')} ${SEED} add(1, 'user', 7, 'Mine', 0); assert.throws(() => add(2, 'user', 7, 'Mine', 0), /UNIQUE/i); add(3, 'user', 8, 'Mine', 0); add(4, 'team', 7, 'Mine', 0);`),
        t('makeDefault moves the default in one step', `${has('makeDefault')} ${SEED} add(1, 'user', 7, 'Mine', 1); add(2, 'user', 7, 'Open', 0); add(5, 'user', 8, 'Theirs', 1); assert.equal(mod.makeDefault(db, 'user', 7, 2), true); assert.deepStrictEqual(defaults('user', 7), [2]); assert.deepStrictEqual(defaults('user', 8), [5]); assert.equal(mod.makeDefault(db, 'user', 7, 2), true); assert.deepStrictEqual(defaults('user', 7), [2]);`),
        t('a failed switch keeps the old default', `${has('makeDefault')} ${SEED} add(1, 'user', 7, 'Mine', 1); add(2, 'user', 7, 'Open', 0); db.exec("CREATE TRIGGER boom BEFORE UPDATE OF is_default ON views WHEN NEW.id = 2 AND NEW.is_default = 1 BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.makeDefault(db, 'user', 7, 2)); assert.deepStrictEqual(defaults('user', 7), [1], 'clearing the old default must roll back with the failed write'); db.exec('BEGIN'); db.exec('ROLLBACK');`),
        t("another owner's view cannot become your default",`${has('makeDefault')} ${SEED} add(1, 'user', 7, 'Mine', 1); add(5, 'user', 8, 'Theirs', 0); assert.equal(mod.makeDefault(db, 'user', 7, 5), false); assert.equal(mod.makeDefault(db, 'team', 7, 1), false); assert.deepStrictEqual(defaults('user', 7), [1]); assert.deepStrictEqual(defaults('user', 8), []); db.exec('BEGIN'); db.exec('ROLLBACK');`),
      ];
    })(),
    hints: ['A table-level `UNIQUE(scope, owner_id, name)` covers the names; a partial index `... WHERE is_default = 1` covers the defaults.', 'In `makeDefault`, check the view belongs to the owner first, then clear the old default before setting the new one, all inside one transaction.'],
    explanation: 'A partial unique index constrains only the rows that match its `WHERE`, which is exactly "at most one default": non-default views are unconstrained. Clearing before setting keeps the index satisfied at every statement, and the ownership check stops a user from adopting someone else\'s view by id.',
    skills: ['schema-design', 'sql-transactions'],
  })),
  quiz({
    slug: 'quiz-new-column',
    prompt: 'A user saved a column layout last year. Since then the team added a `priority` column that is visible by default. What should the user see?',
    options: [
      'Their layout, plus `priority` appended with its default visibility',
      'Their saved layout exactly, with `priority` hidden because it was not part of what they saved',
      'The product\'s default layout, because saved layouts are discarded whenever the column set changes',
      'An error banner asking them to re-create the saved view',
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
    tier: 'core',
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
    hints: ['Same two passes as the challenge, but collect only visible ids.', 'Keep a `Set` of known definition ids and a `Set` of ids already seen. Pass 1 walks `saved` and skips unknown or repeated ids; pass 2 walks `defs` for the ids pass 1 never saw.', 'Shape: in pass 1 `seen.add(col.id); if (col.visible) out.push(col.id);`, in pass 2 `if (!seen.has(def.id) && def.defaultVisible) out.push(def.id);`.'],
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
    hints: ['Try each rule in order; the first one that finds a view wins.', 'Write a small `pick(predicate)` that returns the id of the first matching view or `null`, and chain the four rules with `??`.', 'Shape: `pick((v) => v.scope === \'user\' && v.ownerId === userId && v.isDefault) ?? pick(<team rule>) ?? pick(<system default>) ?? pick(<any system view>)`.'],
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
  reviewEx({
    slug: 'review-saved-views',
    tier: 'core',
    title: 'Review: the saved views service',
    prompt: 'This PR adds saved views to the ticket list. Views have `{ id, scope, ownerId, filters, columns, isDefault }`; the lesson\'s rules apply. Flag each problem and tag it.',
    code: code`
      export function openView(views, user) {
        return views.find((v) => v.isDefault) ?? views.find((v) => v.scope === 'system') ?? null;
      }

      export function columnsFor(view, defs) {
        const known = new Set(defs.map((d) => d.id));
        return view.columns.filter((c) => known.has(c.id) && c.visible).map((c) => c.id);
      }

      export function isModified(view, current) {
        return JSON.stringify(view.filters) !== JSON.stringify(current.filters) || view.sort !== current.sort;
      }
    `,
    issues: [
      { match: 'views.find((v) => v.isDefault)', category: 'security', note: 'The first default of **anyone** wins: another user\'s or another team\'s default opens on this user\'s screen. Match `ownerId` (user, then the user\'s team, then system) as in `resolveView`.' },
      { match: 'return view.columns.filter(', category: 'bug', note: 'Only saved columns are considered, so a column added after the view was saved never appears. Append the defs that are not in the saved layout, with their default visibility.' },
      { match: 'JSON.stringify(view.filters) !== JSON.stringify(current.filters)', category: 'bug', note: 'Comparing raw JSON makes key order and the order of values inside a filter count as changes, so an unchanged view shows "modified". Compare a canonical form (sorted keys, sorted de-duplicated values, empties dropped).' },
    ],
    explanation: 'Each of the three functions breaks one of the lesson\'s rules: resolve the default by owner, reconcile columns with the current defs, and compare views canonically.',
    skills: ['code-reading', 'state-management'],
  }),
  writtenEx({
    slug: 'explain-saved-views',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: saved views that survive change',
    prompt: 'In 2–3 sentences, explain how a saved column layout should react when the product adds or removes a column, and how the app decides that a view is "modified".',
    solution: 'The saved layout keeps the user\'s order and choices: removed columns are dropped, renamed ones mapped, and new columns appended with their default visibility, because the user never decided about them. "Modified" compares a canonical form of the filters (sorted keys and values, empties dropped) and the sort and columns exactly.',
    rubric: [
      { id: 'reconcile', label: 'Saved order and choices kept; unknown columns dropped, renames mapped, new columns appended with defaults.' },
      { id: 'canonical-why', label: 'Canonical filter comparison, because key and value order would otherwise mark an unchanged view as modified.' },
    ],
    hints: ['What did the user decide, and what did they never see?'],
    explanation: 'Saved views are data that outlives the product\'s column set; reconciling at read time and comparing canonically keep them trustworthy.',
    skills: ['state-management'],
  }),
]);

export default module_(M, 'List Screen States', [viewStates, savedViews, dateFilters]);
