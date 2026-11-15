import { lesson, module_, quiz, outputEx, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { expenseReducerExtras } from './w16-key-ideas.mjs';
import { ref, S, drill, tested, FORMAT_USD, H, ELEMENTS, CATEGORIES_JS } from './_kit.mjs';

const M = 'ui-state';

const DEEP_FREEZE = 'const deepFreeze = (o) => { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };';
const EX = (id, amountCents, category = 'food', spentOn = '2026-10-16', note = '') => ({ id, amountCents, currency: 'USD', category, note, spentOn, version: 1 });

const NORMALIZE = `export function normalize(expenses) {
  const byId = {};
  for (const e of expenses) byId[e.id] = e;
  return { byId, ids: expenses.map((e) => e.id) };
}`;

const SELECT_VISIBLE = `export function selectVisible(state) {
  const { category, month } = state.filter;
  return state.ids
    .map((id) => state.byId[id])
    .filter((e) => (category === 'all' || e.category === category) && e.spentOn.startsWith(month + '-'))
    .sort((a, b) => (a.spentOn < b.spentOn ? 1 : a.spentOn > b.spentOn ? -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}`;

const REDUCE_FILTER = `${CATEGORIES_JS}

export function reduceFilter(filter, patch) {
  const next = { ...filter };
  if (patch.category === 'all' || CATEGORIES.includes(patch.category)) next.category = patch.category;
  if (typeof patch.month === 'string' && /^\\d{4}-(0[1-9]|1[0-2])$/.test(patch.month)) next.month = patch.month;
  return next;
}`;

// ---------- Lesson 1: the expense reducer ----------

const expenseReducer = lesson('expense-reducer', 'Reducer-Driven Expense State', `
## One reducer owns the list

The expense screen has a list, a category and month filter, and a loading status. Instead of a pile of separate \`useState\` calls that must be kept in sync, the app keeps one state object and changes it only through a **reducer**: a pure function \`(state, action) => newState\`.

\`\`\`js
const initialState = {
  byId: {},                 // id -> ExpenseDto
  ids: [],                  // display order, newest first
  filter: { category: 'all', month: '2026-10' },
  status: 'idle',           // 'idle' | 'loading' | 'error'
  error: null,
};
\`\`\`

The list is **normalized**: expenses are stored once in \`byId\`, and \`ids\` keeps the order. Updating one expense touches one key instead of searching an array, and two views of the same expense can never disagree.

### Worked example: the \`added\` action

\`\`\`js
case 'added': {
  const e = action.expense;
  const ids = state.byId[e.id] ? state.ids : [e.id, ...state.ids];
  return { ...state, byId: { ...state.byId, [e.id]: e }, ids };
}
\`\`\`

Line 2 reads the new expense from the action. Line 3 adds its id to the front, unless the id is already known (the server may echo an expense the list already has), so ids are never duplicated. Line 4 returns a **new** state: a new outer object, a new \`byId\` with one key replaced, and the new \`ids\`. Every other expense object is reused as-is, so components showing them can skip re-rendering.

### Derived data is computed, not stored

The visible list and the total are **selectors**: functions of state. If you stored \`totalCents\` in state, every action that touches an expense would also have to remember to update it, and one day one would forget.

\`\`\`js
const visible = selectVisible(state);   // filter + sort
const total = visible.reduce((s, e) => s + e.amountCents, 0);
\`\`\`

### Common mistakes

- Mutating \`state.byId[id] = e\` and returning \`{ ...state }\`. The outer object is new, but \`byId\` is the same object the previous state still points at.
- Returning a new object for an action that changed nothing. Return the same \`state\` so memoized views stay put.
- Storing derived values like totals or the filtered list in state.
- Forgetting the \`default\` case, so unknown actions return \`undefined\`.
`, [
  quiz({
    slug: 'quiz-derived-total',
    prompt: 'A teammate proposes adding `totalCents` to the expense state and updating it in the `added`, `updated` and `removed` cases. What is the better design?',
    options: [
      'Compute the total with a selector from the expenses in state, so it can never disagree with the list',
      'Store it, but also recompute it in a useEffect after every render',
      'Store it in a separate reducer that listens to the same actions',
      'Store it on the server and fetch it after every change',
    ],
    answer: 0,
    hints: ['What happens when a fourth action that changes amounts is added later?'],
    explanation: 'The total is derived data. Computing it from the list in a selector means there is one source of truth, and no future action can forget to keep two values in sync.',
    skills: ['reducers'],
  }),
  stepsEx({
    slug: 'worked-reducer-added',
    title: 'Trace an added action',
    prompt: 'Goal: follow the `added` case on a small state. Predict each step.',
    steps: [
      { text: 'State: `ids: ["e1"]`, `byId: { e1: {...} }`. Action: `{ type: "added", expense: { id: "e2", amountCents: 450, ... } }`. First the reducer checks whether `e2` is already in `byId`.',
        question: 'What is the new `ids` array?', options: ['`["e2", "e1"]`', '`["e1", "e2"]`', '`["e1"]`'], answer: 0 },
      { text: '`e2` is new, so it goes to the front: `["e2", "e1"]`. Next the reducer builds `byId: { ...state.byId, e2: expense }`.',
        question: 'Is `next.byId.e1` the same object as `state.byId.e1`?', options: ['Yes, the spread copies the reference', 'No, the spread deep-copies every expense', 'No, e1 is removed'], answer: 0 },
      { text: 'Spreading copies references, so `e1` is reused. Only the outer state, `byId` and `ids` are new. Now the same action is dispatched a second time (the server echoed it).',
        question: 'What is `ids` after the second dispatch?', options: ['`["e2", "e1"]`', '`["e2", "e2", "e1"]`', '`["e1", "e2"]`'], answer: 0 },
      { text: 'Because `e2` is already known, `ids` is kept and only the `byId` entry is replaced. Handling repeats safely matters: optimistic updates and server echoes often deliver the same expense twice.' },
    ],
    hints: ['Spreading an object copies its top-level references.'],
    explanation: 'The reducer creates new containers only along the path that changed and reuses every untouched expense. Checking for a known id makes the action safe to apply twice.',
    skills: ['reducers', 'immutability'],
  }),
  drill({
    slug: 'normalize',
    title: 'Normalize a list',
    prompt: 'Export `normalize(expenses)` that returns `{ byId, ids }`: `byId` maps each id to its expense and `ids` lists the ids in the same order as the input.',
    fn: 'normalize',
    starter: S('normalize(expenses)'),
    solution: NORMALIZE,
    cases: [
      [[[]], { byId: {}, ids: [] }],
      [[[EX('e1', 100), EX('e2', 200)]], { byId: { e1: EX('e1', 100), e2: EX('e2', 200) }, ids: ['e1', 'e2'] }],
      [[[EX('b', 5), EX('a', 7)]], { byId: { b: EX('b', 5), a: EX('a', 7) }, ids: ['b', 'a'] }],
    ],
    hints: ['One loop fills `byId`; `map` produces `ids`.', "`const byId = {}; for (const e of expenses) byId[e.id] = e;` then `ids = expenses.map((e) => e.id)`."],
    explanation: 'Keeping entities in a map and order in an array gives fast lookups by id and a stable display order. It is the shape every later action in this lesson works on.',
  }),
  tested({
    slug: 'reducer-add-remove',
    title: 'Added and removed',
    fn: 'expensesReducer',
    prompt: 'Export `expensesReducer(state, action)` handling `added` (put a new id at the **front** of `ids`; a known id only replaces its `byId` entry) and `removed` (`{ type: "removed", id }`: drop it from `byId` and `ids`; an unknown id returns the same `state`). Any other action returns the same `state` object. Never mutate `state`.',
    starter: S('expensesReducer(state, action)'),
    solution: `export function expensesReducer(state, action) {
  switch (action.type) {
    case 'added': {
      const e = action.expense;
      const ids = state.byId[e.id] ? state.ids : [e.id, ...state.ids];
      return { ...state, byId: { ...state.byId, [e.id]: e }, ids };
    }
    case 'removed': {
      if (!state.byId[action.id]) return state;
      const { [action.id]: gone, ...byId } = state.byId;
      return { ...state, byId, ids: state.ids.filter((id) => id !== action.id) };
    }
    default:
      return state;
  }
}`,
    pre: `${DEEP_FREEZE} const e1 = ${JSON.stringify(EX('e1', 100))}; const e2 = ${JSON.stringify(EX('e2', 250))}; const base = () => deepFreeze({ byId: { e1 }, ids: ['e1'], filter: { category: 'all', month: '2026-10' }, status: 'idle', error: null });`,
    tests: [
      ['added puts the id first', `const s = base(); const n = mod.expensesReducer(s, { type: 'added', expense: e2 }); assert.deepStrictEqual(n.ids, ['e2', 'e1']); assert.deepStrictEqual(n.byId.e2, e2); assert.strictEqual(n.byId.e1, s.byId.e1);`],
      ['added twice does not duplicate', `let s = mod.expensesReducer(base(), { type: 'added', expense: e2 }); s = mod.expensesReducer(deepFreeze(s), { type: 'added', expense: { ...e2, amountCents: 300 } }); assert.deepStrictEqual(s.ids, ['e2', 'e1']); assert.equal(s.byId.e2.amountCents, 300);`],
      ['removed drops the expense', `const n = mod.expensesReducer(base(), { type: 'removed', id: 'e1' }); assert.deepStrictEqual(n.ids, []); assert.deepStrictEqual(n.byId, {}); assert.equal(n.filter.month, '2026-10');`],
      ['unknown id and unknown action keep the same state', `const s = base(); assert.strictEqual(mod.expensesReducer(s, { type: 'removed', id: 'zz' }), s); assert.strictEqual(mod.expensesReducer(s, { type: 'nope' }), s);`],
    ],
    hints: ['The input state is frozen in the tests, so any mutation throws.', 'Rest destructuring `const { [id]: gone, ...rest } = obj` drops one key without mutating.'],
    explanation: 'Each case builds new containers along the path it changes and returns the original `state` when nothing changed. The tests freeze the input, so a mutation throws immediately instead of causing a subtle stale-render bug later.',
    skills: ['reducers', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-removed-case',
    title: 'The removed case',
    prompt: 'Arrange a reducer that removes an expense without mutating state.',
    lines: [
      'function reducer(state, action) {',
      '  switch (action.type) {',
      "    case 'removed': {",
      '      const { [action.id]: gone, ...byId } = state.byId;',
      '      return { ...state, byId, ids: state.ids.filter((id) => id !== action.id) };',
      '    }',
      '    default:',
      '      return state;',
      '  }',
      '}',
    ],
    distractors: ['      delete state.byId[action.id];'],
    hints: ['Indentation shows which lines live inside the case block.'],
    explanation: 'Rest destructuring builds a new `byId` without the removed key, and `filter` builds a new `ids`. The distractor deletes from the existing object, mutating the previous state that other code may still hold.',
    skills: ['reducers', 'immutability'],
  }),
  drill({
    slug: 'select-visible',
    title: 'Select the visible expenses',
    prompt: 'Export `selectVisible(state)`. Return the expenses (in `ids` order mapped through `byId`) whose `spentOn` is in `state.filter.month` (`YYYY-MM`) and whose category matches `state.filter.category` (`"all"` matches everything). Sort by `spentOn` descending, then by `id` ascending. Do not reorder `state.ids`.',
    fn: 'selectVisible',
    starter: S('selectVisible(state)'),
    solution: SELECT_VISIBLE,
    cases: [
      [[{ byId: { a: EX('a', 1, 'food', '2026-10-02'), b: EX('b', 2, 'fun', '2026-10-09'), c: EX('c', 3, 'food', '2026-09-30') }, ids: ['a', 'b', 'c'], filter: { category: 'all', month: '2026-10' } }], [EX('b', 2, 'fun', '2026-10-09'), EX('a', 1, 'food', '2026-10-02')]],
      [[{ byId: { a: EX('a', 1, 'food', '2026-10-02'), b: EX('b', 2, 'fun', '2026-10-09'), c: EX('c', 3, 'food', '2026-10-30') }, ids: ['a', 'b', 'c'], filter: { category: 'food', month: '2026-10' } }], [EX('c', 3, 'food', '2026-10-30'), EX('a', 1, 'food', '2026-10-02')]],
      [[{ byId: { z: EX('z', 1, 'food', '2026-10-05'), y: EX('y', 2, 'food', '2026-10-05') }, ids: ['z', 'y'], filter: { category: 'all', month: '2026-10' } }], [EX('y', 2, 'food', '2026-10-05'), EX('z', 1, 'food', '2026-10-05')]],
      [[{ byId: { a: EX('a', 1, 'food', '2026-01-15') }, ids: ['a'], filter: { category: 'all', month: '2026-1' } }], []],
    ],
    hints: ['Map ids to expenses first, then filter, then sort the new array.', 'Match the month with `startsWith(month + "-")` so `2026-1` does not match `2026-10` or `2026-01`.'],
    explanation: '`map` creates a new array, so sorting it never disturbs `state.ids`. Comparing ISO date strings works because they sort the same way as the dates they name, and the id tiebreak makes the order fully deterministic.',
    skills: ['data-transformation'],
  }),
  spotEx({
    slug: 'spot-mutating-update',
    title: 'The list that will not refresh',
    prompt: 'After editing an amount, the memoized total still shows the old value, and the undo history shows the new amount in the previous state too. Click the line that causes it.',
    code: code`
      function expensesReducer(state, action) {
        switch (action.type) {
          case 'updated': {
            if (!state.byId[action.expense.id]) return state;
            state.byId[action.expense.id] = action.expense;
            return { ...state };
          }
          default:
            return state;
        }
      }`,
    bugLines: [5],
    hints: ['Which object does the previous state still point at?'],
    explanation: 'Line 5 writes into the existing `byId` object, which the previous state shares. The spread on line 6 creates a new outer object, but `next.byId === prev.byId`, so memoized selectors keyed on `byId` see no change, and history snapshots are silently rewritten. Build a new map: `byId: { ...state.byId, [id]: expense }`.',
    skills: ['debugging', 'immutability'],
  }),
  fillEx({
    slug: 'fill-updated-case',
    title: 'Replace one expense',
    prompt: 'Complete the `updated` case so it replaces one entry in a **new** `byId` object.',
    template: "case 'updated':\n  return { ...state, byId: { ___state.byId, [action.expense.___]: action.expense } };",
    blanks: [['...'], ['id']],
    hints: ['Copy the old entries first, then override one key.'],
    explanation: 'Spreading `state.byId` copies every existing entry into a new object, and the computed key `[action.expense.id]` overrides just the edited one. Later keys win in an object literal, so the order matters.',
    skills: ['immutability'],
  }),
  drill({
    slug: 'select-totals',
    title: 'Visible count and total',
    prompt: 'Export `selectTotals(state)` returning `{ count, totalCents }` for the expenses that `selectVisible(state)` would show (same month and category rules; include your `selectVisible`).',
    fn: 'selectTotals',
    starter: S('selectTotals(state)'),
    solution: `${SELECT_VISIBLE}

export function selectTotals(state) {
  const visible = selectVisible(state);
  return { count: visible.length, totalCents: visible.reduce((s, e) => s + e.amountCents, 0) };
}`,
    cases: [
      [[{ byId: { a: EX('a', 1250, 'food', '2026-10-02'), b: EX('b', 899, 'fun', '2026-10-09'), c: EX('c', 5000, 'food', '2026-09-30') }, ids: ['a', 'b', 'c'], filter: { category: 'all', month: '2026-10' } }], { count: 2, totalCents: 2149 }],
      [[{ byId: { a: EX('a', 1250, 'food', '2026-10-02'), b: EX('b', 899, 'fun', '2026-10-09') }, ids: ['a', 'b'], filter: { category: 'housing', month: '2026-10' } }], { count: 0, totalCents: 0 }],
      [[{ byId: { a: EX('a', 1, 'food', '2026-10-02'), b: EX('b', 2, 'food', '2026-10-09') }, ids: ['a', 'b'], filter: { category: 'food', month: '2026-10' } }], { count: 2, totalCents: 3 }],
    ],
    hints: ['Build on the visible list rather than re-implementing the filter.', "`const visible = selectVisible(state)`; return `{ count: visible.length, totalCents: visible.reduce((s, e) => s + e.amountCents, 0) }`."],
    explanation: 'Composing selectors keeps the filter rules in one place: the footer total always agrees with the rows on screen because both come from `selectVisible`.',
  }),
  drill({
    slug: 'reduce-filter',
    title: 'Apply a filter change',
    prompt: 'Export `reduceFilter(filter, patch)` returning a new filter object. Apply `patch.category` only if it is `"all"` or one of the five categories, and `patch.month` only if it matches `YYYY-MM` with month 01-12. Ignore invalid values and unknown keys.',
    fn: 'reduceFilter',
    starter: S('reduceFilter(filter, patch)'),
    solution: REDUCE_FILTER,
    cases: [
      [[{ category: 'all', month: '2026-10' }, { category: 'food' }], { category: 'food', month: '2026-10' }],
      [[{ category: 'food', month: '2026-10' }, { month: '2026-11', category: 'all' }], { category: 'all', month: '2026-11' }],
      [[{ category: 'food', month: '2026-10' }, { category: 'Food', month: '2026-13' }], { category: 'food', month: '2026-10' }],
      [[{ category: 'fun', month: '2026-10' }, { sort: 'amount' }], { category: 'fun', month: '2026-10' }],
    ],
    hints: ['Start from a copy of the old filter and override valid fields only.', "Validate `patch.category` against `['all', ...CATEGORIES]` and `patch.month` with `/^\\d{4}-(0[1-9]|1[0-2])$/` before copying each one."],
    explanation: 'Filter values often come from the URL or a select box, so the reducer guards them. Ignoring bad values keeps the state valid: a later selector never has to wonder whether `month` might be `"2026-13"`.',
  }),
  ...expenseReducerExtras,
  tested({
    slug: 'full-reducer',
    title: 'Challenge: the complete expenses reducer',
    difficulty: 3,
    fn: 'expensesReducer',
    prompt: `Export \`expensesReducer(state, action)\` for the state \`{ byId, ids, filter, status, error }\`:

- \`loadStarted\`: \`status: 'loading'\`, \`error: null\`.
- \`loaded\` \`{ expenses }\`: replace \`byId\` and \`ids\` with the normalized list (input order), \`status: 'idle'\`, \`error: null\`.
- \`loadFailed\` \`{ message }\`: \`status: 'error'\`, \`error: message\`; keep the data.
- \`added\` \`{ expense }\`: new ids go to the front; a known id only replaces its entry.
- \`updated\` \`{ expense }\`: replace a known expense; an unknown id returns the same \`state\`.
- \`removed\` \`{ id }\`: remove it; an unknown id returns the same \`state\`.
- \`filterChanged\` \`{ patch }\`: apply valid \`category\` (\`'all'\` or a category) and \`month\` (\`YYYY-MM\`) values only.
- Anything else returns the same \`state\`.

Never mutate \`state\`, and reuse every expense object you did not change.`,
    starter: S('expensesReducer(state, action)'),
    solution: `${REDUCE_FILTER}

export function expensesReducer(state, action) {
  switch (action.type) {
    case 'loadStarted':
      return { ...state, status: 'loading', error: null };
    case 'loaded': {
      const byId = {};
      for (const e of action.expenses) byId[e.id] = e;
      return { ...state, byId, ids: action.expenses.map((e) => e.id), status: 'idle', error: null };
    }
    case 'loadFailed':
      return { ...state, status: 'error', error: action.message };
    case 'added': {
      const e = action.expense;
      const ids = state.byId[e.id] ? state.ids : [e.id, ...state.ids];
      return { ...state, byId: { ...state.byId, [e.id]: e }, ids };
    }
    case 'updated': {
      const e = action.expense;
      if (!state.byId[e.id]) return state;
      return { ...state, byId: { ...state.byId, [e.id]: e } };
    }
    case 'removed': {
      if (!state.byId[action.id]) return state;
      const { [action.id]: gone, ...byId } = state.byId;
      return { ...state, byId, ids: state.ids.filter((id) => id !== action.id) };
    }
    case 'filterChanged':
      return { ...state, filter: reduceFilter(state.filter, action.patch) };
    default:
      return state;
  }
}`,
    pre: `${DEEP_FREEZE} const e1 = ${JSON.stringify(EX('e1', 100))}; const e2 = ${JSON.stringify(EX('e2', 250, 'fun'))}; const base = () => deepFreeze({ byId: { e1, e2 }, ids: ['e2', 'e1'], filter: { category: 'all', month: '2026-10' }, status: 'idle', error: null }); const R = mod.expensesReducer;`,
    tests: [
      ['loading lifecycle', `let s = R(base(), { type: 'loadStarted' }); assert.equal(s.status, 'loading'); s = R(deepFreeze(s), { type: 'loadFailed', message: 'offline' }); assert.equal(s.status, 'error'); assert.equal(s.error, 'offline'); assert.deepStrictEqual(s.ids, ['e2', 'e1']); s = R(deepFreeze(s), { type: 'loadStarted' }); assert.equal(s.error, null);`],
      ['loaded replaces the list', `const e3 = { ...e1, id: 'e3' }; const s = R(base(), { type: 'loaded', expenses: [e3, e1] }); assert.deepStrictEqual(s.ids, ['e3', 'e1']); assert.deepStrictEqual(Object.keys(s.byId).sort(), ['e1', 'e3']); assert.equal(s.status, 'idle'); assert.equal(s.error, null);`],
      ['added and updated', `const s0 = base(); const e3 = { ...e1, id: 'e3', amountCents: 7 }; let s = R(s0, { type: 'added', expense: e3 }); assert.deepStrictEqual(s.ids, ['e3', 'e2', 'e1']); s = R(deepFreeze(s), { type: 'updated', expense: { ...e1, amountCents: 999 } }); assert.equal(s.byId.e1.amountCents, 999); assert.strictEqual(s.byId.e2, s0.byId.e2, 'reuse unchanged expenses'); assert.deepStrictEqual(s.ids, ['e3', 'e2', 'e1']);`],
      ['updated and removed ignore unknown ids', `const s = base(); assert.strictEqual(R(s, { type: 'updated', expense: { ...e1, id: 'nope' } }), s); assert.strictEqual(R(s, { type: 'removed', id: 'nope' }), s);`],
      ['removed', `const s = R(base(), { type: 'removed', id: 'e2' }); assert.deepStrictEqual(s.ids, ['e1']); assert.equal('e2' in s.byId, false);`],
      ['filterChanged validates', `let s = R(base(), { type: 'filterChanged', patch: { category: 'fun', month: '2026-09' } }); assert.deepStrictEqual(s.filter, { category: 'fun', month: '2026-09' }); s = R(deepFreeze(s), { type: 'filterChanged', patch: { category: 'FUN', month: '2026-9' } }); assert.deepStrictEqual(s.filter, { category: 'fun', month: '2026-09' });`],
      ['unknown action returns the same state', `const s = base(); assert.strictEqual(R(s, { type: 'whatever' }), s);`],
    ],
    hints: ['Write one `case` per action and keep each one small.', 'Return `state` itself whenever nothing changes.', 'The tests freeze the input state deeply; a mutation throws.'],
    explanation: 'Every UI change to the list now goes through one pure function that is easy to test with plain objects. Reusing untouched expense objects and returning the same state for no-ops lets memoized components and selectors skip work, which matters as the list grows.',
    skills: ['reducers', 'immutability'],
  }),
  tested({
    slug: 'undo-reducer',
    title: 'Add undo to any reducer',
    fn: 'withUndo',
    prompt: 'Export `withUndo(reducer, limit = 10)` returning a new reducer over `{ past, present }`. For `{ type: "undo" }`, move the last entry of `past` back to `present` (if `past` is empty, return the same state). For any other action, run `reducer(present, action)`; if it returns the same `present`, return the same state; otherwise push the old `present` onto `past` (keeping only the newest `limit` entries) and store the result as `present`.',
    starter: S('withUndo(reducer, limit = 10)'),
    solution: `export function withUndo(reducer, limit = 10) {
  return function undoable(state, action) {
    if (action.type === 'undo') {
      if (state.past.length === 0) return state;
      return { past: state.past.slice(0, -1), present: state.past[state.past.length - 1] };
    }
    const next = reducer(state.present, action);
    if (next === state.present) return state;
    return { past: [...state.past, state.present].slice(-limit), present: next };
  };
}`,
    pre: "const counter = (s, a) => (a.type === 'inc' ? { n: s.n + 1 } : s);",
    tests: [
      ['records history and undoes', `const r = mod.withUndo(counter); let s = { past: [], present: { n: 0 } }; s = r(s, { type: 'inc' }); s = r(s, { type: 'inc' }); assert.deepStrictEqual(s.present, { n: 2 }); assert.equal(s.past.length, 2); s = r(s, { type: 'undo' }); assert.deepStrictEqual(s.present, { n: 1 }); s = r(s, { type: 'undo' }); assert.deepStrictEqual(s, { past: [], present: { n: 0 } });`],
      ['no-ops leave no history', `const r = mod.withUndo(counter); const s = { past: [], present: { n: 0 } }; assert.strictEqual(r(s, { type: 'noop' }), s); assert.strictEqual(r(s, { type: 'undo' }), s);`],
      ['history is capped', `const r = mod.withUndo(counter, 2); let s = { past: [], present: { n: 0 } }; for (let i = 0; i < 5; i++) s = r(s, { type: 'inc' }); assert.deepStrictEqual(s.past, [{ n: 3 }, { n: 4 }]); assert.deepStrictEqual(s.present, { n: 5 });`],
      ['does not mutate past', `const r = mod.withUndo(counter); const past = [{ n: 0 }]; const s = { past, present: { n: 1 } }; r(s, { type: 'inc' }); r(s, { type: 'undo' }); assert.deepStrictEqual(past, [{ n: 0 }]);`],
    ],
    hints: ['Return a function that closes over `reducer` and `limit`.', 'Use `slice` and spread so `past` is never mutated.'],
    explanation: 'Because the reducer never mutates, every old state is still intact, so undo is just keeping references to them. The same-reference check from this lesson is what keeps no-op actions out of the history.',
    skills: ['reducers', 'higher-order-functions'],
    reviewOf: ref(M, 'expense-reducer', 'full-reducer'),
  }),
]);

// ---------- Lesson 2: rendering ----------

const EXPENSE_ROW = `${FORMAT_USD}

export function ExpenseRow(expense) {
  return {
    type: 'li',
    props: { key: expense.id, className: 'expense ' + expense.category },
    children: [
      { type: 'span', props: { className: 'note' }, children: [expense.note || '(no note)'] },
      { type: 'span', props: { className: 'amount' }, children: [formatUsd(expense.amountCents)] },
    ],
  };
}`;

const rowEl = (e, amount) => ({
  type: 'li',
  props: { key: e.id, className: 'expense ' + e.category },
  children: [
    { type: 'span', props: { className: 'note' }, children: [e.note || '(no note)'] },
    { type: 'span', props: { className: 'amount' }, children: [amount] },
  ],
});

const TREE_HELPERS = `const textOf = (n) => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
const findAll = (n, cls, out = []) => { if (typeof n === 'string') return out; if (String(n.props.className ?? '').split(' ').includes(cls)) out.push(n); n.children.forEach((c) => findAll(c, cls, out)); return out; };
const findType = (n, type, out = []) => { if (typeof n === 'string') return out; if (n.type === type) out.push(n); n.children.forEach((c) => findType(c, type, out)); return out; };`;

const rendering = lesson('rendering', 'Rendering the List (Simulated Components)', `
## Components as pure functions

There is no React in the grader, so this course uses the convention from courses 12 to 14: a component is a **pure function from props to an element tree**, and an element is a plain object:

\`\`\`js
{ type: 'li', props: { key: 'e1', className: 'expense food' }, children: ['...'] }
\`\`\`

\`children\` is an array of strings and elements. A small \`h(type, props, ...children)\` helper builds them and flattens arrays, so a list of rows can be passed straight in. This is exactly the data JSX compiles to, minus React's bookkeeping, and it lets the tests inspect what your component would render.

### Worked example: a row

\`\`\`js
function ExpenseRow(expense) {
  return h('li', { key: expense.id, className: 'expense ' + expense.category },
    h('span', { className: 'note' }, expense.note || '(no note)'),
    h('span', { className: 'amount' }, formatUsd(expense.amountCents)));
}
\`\`\`

The \`key\` is the expense id. When a row is deleted or the list is re-sorted, React matches old and new rows by key, so each row keeps its own input focus and local state. The class name includes the category so CSS can color it. An empty note shows a placeholder instead of an empty span. The amount is formatted **here**, at render time, from integer cents in state.

### Composing views

A list component maps rows and decides what to show when there is nothing to show:

\`\`\`js
function ExpenseList({ expenses }) {
  if (expenses.length === 0) return h('p', { className: 'empty' }, 'No expenses yet');
  return h('ul', { className: 'expenses' }, expenses.map(ExpenseRow));
}
\`\`\`

The data comes from selectors on the reducer state, so the component stays dumb: same props, same tree.

### Common mistakes

- Using the array index as the key. After a delete, every later row gets a different key and state attaches to the wrong row.
- Formatting money in the reducer and storing the string. Then totals cannot be computed without parsing.
- Forgetting the empty state, so a new user sees a blank screen.
- Nesting the rows array inside \`children\` without flattening, so \`children\` is \`[[...]]\`.
`, [
  outputEx({
    slug: 'output-row-tree',
    prompt: 'Predict exactly what this prints.',
    code: code`
      function h(type, props, ...children) {
        return { type, props: props ?? {}, children: children.flat() };
      }
      const rows = ['Lunch', 'Bus'].map((note, i) => h('li', { key: 'e' + i }, note));
      const list = h('ul', null, rows);
      console.log(list.children.length);
      console.log(list.children[1].props.key, list.children[1].children[0]);
      console.log(JSON.stringify(h('p', null, 'Total: ', '$12.00').children));
    `,
    hints: ['`flat()` removes one level of array nesting.'],
    explanation: 'Passing the `rows` array as one child would nest it, but `flat()` spreads it, so the `ul` has two `li` children. `null` props become `{}`. Multiple string children stay separate strings in the array.',
  }),
  stepsEx({
    slug: 'worked-expense-row',
    title: 'Render one expense',
    prompt: 'Goal: render `{ id: "e7", amountCents: 1250, category: "food", note: "" }` with `ExpenseRow`. Predict each step.',
    steps: [
      { text: 'The outer element is an `li`. Its props are built from the expense.',
        question: 'What are the `li` props?', options: ['`{ key: "e7", className: "expense food" }`', '`{ key: 0, className: "food" }`', '`{ id: "e7" }`'], answer: 0 },
      { text: 'The key is the stable id and the class includes the category. Next comes the note span. The note is the empty string.',
        question: 'What text does the note span contain?', options: ['`"(no note)"`', '`""`', 'It is omitted'], answer: 0 },
      { text: '`"" || "(no note)"` picks the placeholder. Last, the amount span formats `1250` cents.',
        question: 'What does the amount span contain?', options: ['`"$12.50"`', '`"1250"`', '`"$1,250.00"`'], answer: 0 },
      { text: 'The finished tree is an `li` with two `span` children, `"(no note)"` and `"$12.50"`. Formatting happens during render, from cents in state, so changing the amount later re-renders the right text automatically.' },
    ],
    hints: ['`||` replaces any falsy value, including `""`.'],
    explanation: 'A row is a pure mapping from one expense to a small tree. Using the id as key, a placeholder for empty notes and render-time formatting are the three decisions that matter.',
    skills: ['react-rendering'],
  }),
  drill({
    slug: 'expense-row',
    title: 'ExpenseRow',
    prompt: `Export \`ExpenseRow(expense)\`. ${ELEMENTS} Return an \`li\` with props \`{ key: id, className: "expense " + category }\` and two children: a \`span\` with \`{ className: "note" }\` holding the note (or \`"(no note)"\` when empty) and a \`span\` with \`{ className: "amount" }\` holding the amount formatted as \`en-US\` USD.`,
    fn: 'ExpenseRow',
    starter: S('ExpenseRow(expense)'),
    solution: EXPENSE_ROW,
    cases: [
      [[EX('e7', 1250, 'food', '2026-10-16', '')], rowEl(EX('e7', 1250, 'food'), '$12.50')],
      [[EX('e8', 123456, 'housing', '2026-10-01', 'Rent')], rowEl(EX('e8', 123456, 'housing', '2026-10-01', 'Rent'), '$1,234.56')],
      [[EX('x', 5, 'fun', '2026-10-03', 'Gum')], rowEl(EX('x', 5, 'fun', '2026-10-03', 'Gum'), '$0.05')],
    ],
    hints: ['Use the id, not an index, as the key.', 'Format the cents inside the component.'],
    explanation: 'The row is pure: the same expense always yields the same tree. Keying by id lets React track rows across deletes and re-sorts, and formatting at render time keeps state in cents.',
    skills: ['react-rendering'],
  }),
  drill({
    slug: 'amount-text',
    title: 'Small cents',
    prompt: `Export \`AmountText({ cents })\`. ${ELEMENTS} Use \`formatToParts\` on an \`en-US\` USD formatter and return \`{ type: "span", props: { className }, children: [main, sup] }\` where \`main\` is the minus sign (if any), currency symbol and whole-dollar text joined (for example \`"-$1,234"\`), and \`sup\` is \`{ type: "sup", props: {}, children: [fraction] }\`. \`className\` is \`"amount"\`, or \`"amount negative"\` for negative amounts.`,
    fn: 'AmountText',
    starter: S('AmountText({ cents })'),
    solution: `const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function AmountText({ cents }) {
  const parts = USD.formatToParts(cents / 100);
  const main = parts.filter((p) => ['minusSign', 'currency', 'integer', 'group'].includes(p.type)).map((p) => p.value).join('');
  const fraction = parts.filter((p) => p.type === 'fraction').map((p) => p.value).join('');
  return { type: 'span', props: { className: cents < 0 ? 'amount negative' : 'amount' }, children: [main, { type: 'sup', props: {}, children: [fraction] }] };
}`,
    cases: [
      [[{ cents: 123456 }], { type: 'span', props: { className: 'amount' }, children: ['$1,234', { type: 'sup', props: {}, children: ['56'] }] }],
      [[{ cents: -505 }], { type: 'span', props: { className: 'amount negative' }, children: ['-$5', { type: 'sup', props: {}, children: ['05'] }] }],
      [[{ cents: 0 }], { type: 'span', props: { className: 'amount' }, children: ['$0', { type: 'sup', props: {}, children: ['00'] }] }],
    ],
    hints: ['Keep parts whose type is `minusSign`, `currency`, `integer` or `group` for the main text.', "Split the parts into the main text (minus sign, currency, integer, group) and the cents (the fraction part), then build the span from the two strings."],
    explanation: 'Selecting parts by type lets the component style the fraction separately without splitting on a `.` that another locale might not use. The class name flags negatives so CSS can color refunds.',
  }),
  parsonsEx({
    slug: 'parsons-list-or-empty',
    title: 'List with an empty state',
    prompt: 'Arrange `ExpenseList` so an empty list shows a message and a full list renders one row per expense.',
    lines: [
      'function ExpenseList({ expenses }) {',
      '  if (expenses.length === 0) {',
      "    return h('p', { className: 'empty' }, 'No expenses yet');",
      '  }',
      "  return h('ul', { className: 'expenses' }, ...expenses.map(ExpenseRow));",
      '}',
    ],
    distractors: ["  return h('ul', { className: 'expenses' }, expenses.forEach(ExpenseRow));"],
    hints: ['The empty check must return before the list is built.'],
    explanation: 'The guard handles the empty case first, then the main return maps each expense to a row. The distractor uses `forEach`, which returns `undefined`, so the list would have no rows.',
    skills: ['react-rendering'],
  }),
  drill({
    slug: 'expense-list',
    title: 'ExpenseList with a total row',
    prompt: `Export \`ExpenseList({ expenses })\` (include your \`ExpenseRow\`). ${ELEMENTS} For an empty list return \`{ type: "p", props: { className: "empty" }, children: ["No expenses yet"] }\`. Otherwise return a \`ul\` with \`{ className: "expenses" }\` whose children are one \`ExpenseRow\` per expense followed by \`{ type: "li", props: { key: "total", className: "total" }, children: ["Total: $X"] }\` with the formatted sum.`,
    fn: 'ExpenseList',
    starter: S('ExpenseList({ expenses })'),
    solution: `${EXPENSE_ROW}

export function ExpenseList({ expenses }) {
  if (expenses.length === 0) return { type: 'p', props: { className: 'empty' }, children: ['No expenses yet'] };
  const total = expenses.reduce((s, e) => s + e.amountCents, 0);
  return {
    type: 'ul',
    props: { className: 'expenses' },
    children: [...expenses.map(ExpenseRow), { type: 'li', props: { key: 'total', className: 'total' }, children: ['Total: ' + formatUsd(total)] }],
  };
}`,
    cases: [
      [[{ expenses: [] }], { type: 'p', props: { className: 'empty' }, children: ['No expenses yet'] }],
      [[{ expenses: [EX('a', 1250, 'food', '2026-10-02', 'Lunch'), EX('b', 899, 'fun')] }], { type: 'ul', props: { className: 'expenses' }, children: [rowEl(EX('a', 1250, 'food', '2026-10-02', 'Lunch'), '$12.50'), rowEl(EX('b', 899, 'fun'), '$8.99'), { type: 'li', props: { key: 'total', className: 'total' }, children: ['Total: $21.49'] }] }],
      [[{"expenses":[{"id":"a","amountCents":5,"currency":"USD","category":"food","note":"","spentOn":"2026-10-01","version":1},{"id":"b","amountCents":123400,"currency":"USD","category":"fun","note":"Concert","spentOn":"2026-10-02","version":1}]}], {"type":"ul","props":{"className":"expenses"},"children":[{"type":"li","props":{"key":"a","className":"expense food"},"children":[{"type":"span","props":{"className":"note"},"children":["(no note)"]},{"type":"span","props":{"className":"amount"},"children":["$0.05"]}]},{"type":"li","props":{"key":"b","className":"expense fun"},"children":[{"type":"span","props":{"className":"note"},"children":["Concert"]},{"type":"span","props":{"className":"amount"},"children":["$1,234.00"]}]},{"type":"li","props":{"key":"total","className":"total"},"children":["Total: $1,234.05"]}]}],
    ],
    hints: ['Spread the mapped rows into `children`, then add the total row.', "Return the empty `p` first; otherwise `children: [...expenses.map((e) => ExpenseRow({ expense: e })), totalRow]`, with the total formatted from the summed cents."],
    explanation: 'The list composes `ExpenseRow` and adds a footer whose total is computed from the same props, so it can never disagree with the rows. The footer gets its own stable key so it is never confused with an expense.',
    skills: ['react-rendering'],
  }),
  spotEx({
    slug: 'spot-index-key',
    title: 'The edit box jumps rows',
    prompt: 'A user opens the inline note editor on the second row, then deletes the first row. The editor now appears on the row that was third. Click the line that causes it.',
    code: code`
      function ExpenseList({ expenses, editingId }) {
        return h('ul', { className: 'expenses' },
          expenses.map((e, i) =>
            h('li', { key: i, className: 'expense' },
              e.note,
              e.id === editingId ? h(NoteEditor, { id: e.id }) : null)));
      }`,
    bugLines: [4],
    hints: ['How does React match old rows to new rows?'],
    explanation: 'Line 4 keys rows by array index. After deleting the first row, the old second row now has key 0 and the old third row has key 1, so React reuses the wrong component instance and its local state moves rows. Use `key: e.id`.',
    skills: ['debugging', 'react-rendering'],
  }),
  fillEx({
    slug: 'fill-text-of',
    title: 'Read the text of a tree',
    prompt: 'Complete `textOf`, a test helper that collects all the text inside an element tree.',
    template: "function textOf(node) {\n  if (typeof node === '___') return node;\n  return node.children.map(___).join('');\n}",
    blanks: [["string"], ['textOf']],
    hints: ['Leaves are strings; elements recurse into their children.'],
    explanation: 'Strings are the leaves, so they return themselves. Elements recurse over their children and join the results. Tests use helpers like this to check what a component shows without depending on its exact structure.',
  }),
  drill({
    slug: 'find-all',
    title: 'Find elements by class',
    prompt: `Export \`findAll(tree, className)\`. ${ELEMENTS} Return every element whose \`props.className\` (split on spaces) contains \`className\`, in depth-first pre-order (a parent before its children, children left to right). Strings are never matches.`,
    fn: 'findAll',
    starter: S('findAll(tree, className)'),
    solution: `export function findAll(tree, className) {
  const out = [];
  const visit = (n) => {
    if (typeof n === 'string') return;
    if (String(n.props.className ?? '').split(' ').includes(className)) out.push(n);
    n.children.forEach(visit);
  };
  visit(tree);
  return out;
}`,
    cases: [
      [[{ type: 'ul', props: {}, children: [{ type: 'li', props: { className: 'expense food' }, children: ['A'] }, { type: 'li', props: { className: 'total' }, children: ['T'] }] }, 'expense'], [{ type: 'li', props: { className: 'expense food' }, children: ['A'] }]],
      [[{ type: 'div', props: { className: 'x' }, children: [{ type: 'span', props: { className: 'x y' }, children: [] }, 'x'] }, 'x'], [{ type: 'div', props: { className: 'x' }, children: [{ type: 'span', props: { className: 'x y' }, children: [] }, 'x'] }, { type: 'span', props: { className: 'x y' }, children: [] }]],
      [[{ type: 'p', props: { className: 'expenses' }, children: [] }, 'expense'], []],
    ],
    hints: ['Split the class string so `"expenses"` does not match `"expense"`.', 'Push the node before visiting its children.'],
    explanation: 'Splitting on spaces compares whole class names, so `expenses` is not mistaken for `expense`. Pre-order traversal returns matches in reading order, which is what a test asserting "the first row" expects.',
    skills: ['recursion'],
  }),
  drill({
    slug: 'category-filter',
    title: 'CategoryFilter buttons',
    prompt: `Export \`CategoryFilter({ categories, active })\`. ${ELEMENTS} Return \`{ type: "nav", props: { className: "filters" }, children }\` with one \`button\` for \`"all"\` followed by one per category. Each button is \`{ type: "button", props: { type: "button", "data-category": c, "aria-pressed": "true" | "false" }, children: [label] }\` where the label is \`"All"\` for \`"all"\` and otherwise the category with its first letter capitalized.`,
    fn: 'CategoryFilter',
    starter: S('CategoryFilter({ categories, active })'),
    solution: `export function CategoryFilter({ categories, active }) {
  const button = (c) => ({
    type: 'button',
    props: { type: 'button', 'data-category': c, 'aria-pressed': String(c === active) },
    children: [c === 'all' ? 'All' : c[0].toUpperCase() + c.slice(1)],
  });
  return { type: 'nav', props: { className: 'filters' }, children: ['all', ...categories].map(button) };
}`,
    cases: [
      [[{ categories: ['food', 'fun'], active: 'fun' }], { type: 'nav', props: { className: 'filters' }, children: [
        { type: 'button', props: { type: 'button', 'data-category': 'all', 'aria-pressed': 'false' }, children: ['All'] },
        { type: 'button', props: { type: 'button', 'data-category': 'food', 'aria-pressed': 'false' }, children: ['Food'] },
        { type: 'button', props: { type: 'button', 'data-category': 'fun', 'aria-pressed': 'true' }, children: ['Fun'] },
      ] }],
      [[{ categories: [], active: 'all' }], { type: 'nav', props: { className: 'filters' }, children: [
        { type: 'button', props: { type: 'button', 'data-category': 'all', 'aria-pressed': 'true' }, children: ['All'] },
      ] }],
      [[{"categories":["housing","transport","other"],"active":"all"}], {"type":"nav","props":{"className":"filters"},"children":[{"type":"button","props":{"type":"button","data-category":"all","aria-pressed":"true"},"children":["All"]},{"type":"button","props":{"type":"button","data-category":"housing","aria-pressed":"false"},"children":["Housing"]},{"type":"button","props":{"type":"button","data-category":"transport","aria-pressed":"false"},"children":["Transport"]},{"type":"button","props":{"type":"button","data-category":"other","aria-pressed":"false"},"children":["Other"]}]}],
    ],
    hints: ['`aria-pressed` takes the strings `"true"` and `"false"`.', "Map over `['all', ...categories]`; the label is `'All'` or `c[0].toUpperCase() + c.slice(1)`, and `aria-pressed` is `String(c === active)`."],
    explanation: '`aria-pressed` tells assistive technology which toggle is on, and `type: "button"` stops the buttons from submitting a surrounding form. The `data-category` value is what a click handler would dispatch in a `filterChanged` action.',
    skills: ['react-rendering'],
  }),
  tested({
    slug: 'month-view',
    title: 'Challenge: the month view',
    difficulty: 3,
    fn: 'MonthView',
    prompt: `Export \`MonthView({ month, expenses })\` where \`month\` is \`YYYY-MM\` and \`expenses\` are already filtered to it. ${ELEMENTS}

- Return a \`section\` with \`{ className: "month" }\`. Its first child is an \`h2\` whose text is the month name and year, formatted with \`Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" })\` (for example \`"October 2026"\`).
- With no expenses, the second (and last) child is \`{ type: "p", props: { className: "empty" }, children: ["No expenses this month"] }\`.
- Otherwise, add one \`div\` with \`{ key: day, className: "day" }\` per distinct \`spentOn\` day, newest day first. Each \`div\` holds an \`h3\` with the text \`"YYYY-MM-DD · $X"\` (the day's formatted total; the separator is space, middle dot, space) and a \`ul\` of \`ExpenseRow\`s in their input order.
- Rows use the \`ExpenseRow\` shape from this lesson.`,
    starter: S('MonthView({ month, expenses })'),
    solution: `${EXPENSE_ROW}

const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function MonthView({ month, expenses }) {
  const [y, m] = month.split('-').map(Number);
  const heading = { type: 'h2', props: {}, children: [MONTH.format(Date.UTC(y, m - 1, 1))] };
  if (expenses.length === 0) {
    return { type: 'section', props: { className: 'month' }, children: [heading, { type: 'p', props: { className: 'empty' }, children: ['No expenses this month'] }] };
  }
  const days = new Map();
  for (const e of expenses) {
    if (!days.has(e.spentOn)) days.set(e.spentOn, []);
    days.get(e.spentOn).push(e);
  }
  const groups = [...days.keys()].sort().reverse().map((day) => {
    const items = days.get(day);
    const total = items.reduce((s, e) => s + e.amountCents, 0);
    return {
      type: 'div',
      props: { key: day, className: 'day' },
      children: [
        { type: 'h3', props: {}, children: [day + ' · ' + formatUsd(total)] },
        { type: 'ul', props: {}, children: items.map(ExpenseRow) },
      ],
    };
  });
  return { type: 'section', props: { className: 'month' }, children: [heading, ...groups] };
}`,
    pre: `${TREE_HELPERS} const ex = (id, c, day, note = '') => ({ id, amountCents: c, currency: 'USD', category: 'food', note, spentOn: day, version: 1 });`,
    tests: [
      ['heading and empty state', `const v = mod.MonthView({ month: '2026-10', expenses: [] }); assert.equal(v.type, 'section'); assert.equal(v.props.className, 'month'); assert.equal(textOf(v.children[0]), 'October 2026'); assert.equal(v.children.length, 2); assert.deepStrictEqual(v.children[1], { type: 'p', props: { className: 'empty' }, children: ['No expenses this month'] });`],
      ['January heading', `assert.equal(textOf(mod.MonthView({ month: '2027-01', expenses: [] }).children[0]), 'January 2027');`],
      ['groups by day, newest first', `const v = mod.MonthView({ month: '2026-10', expenses: [ex('a', 500, '2026-10-02'), ex('b', 1250, '2026-10-16'), ex('c', 250, '2026-10-02')] }); const days = findAll(v, 'day'); assert.deepStrictEqual(days.map((d) => d.props.key), ['2026-10-16', '2026-10-02']); assert.deepStrictEqual(findType(v, 'h3').map(textOf), ['2026-10-16 · $12.50', '2026-10-02 · $7.50']);`],
      ['rows keep input order inside a day', `const v = mod.MonthView({ month: '2026-10', expenses: [ex('a', 500, '2026-10-02', 'Coffee'), ex('c', 250, '2026-10-02', 'Bagel')] }); const rows = findAll(v, 'expense'); assert.deepStrictEqual(rows.map((r) => r.props.key), ['a', 'c']); assert.deepStrictEqual(findAll(v, 'note').map(textOf), ['Coffee', 'Bagel']); assert.equal(findType(v, 'ul').length, 1);`],
      ['rows use the ExpenseRow shape', `const v = mod.MonthView({ month: '2026-10', expenses: [ex('a', 123456, '2026-10-05')] }); assert.deepStrictEqual(findAll(v, 'expense')[0], { type: 'li', props: { key: 'a', className: 'expense food' }, children: [{ type: 'span', props: { className: 'note' }, children: ['(no note)'] }, { type: 'span', props: { className: 'amount' }, children: ['$1,234.56'] }] });`],
    ],
    hints: ['Group with a `Map` keyed by `spentOn`; it keeps insertion order inside each group.', 'ISO day strings sort correctly as text, so sort and reverse.', 'Build the month heading from `Date.UTC(year, month - 1, 1)` with the UTC time zone.'],
    explanation: 'The view composes grouping, formatting and the row component into one pure function of props. Formatting the heading in UTC from a fixed locale keeps it deterministic, and keying day groups by date lets React keep each group stable as expenses are added.',
    skills: ['react-rendering', 'data-transformation'],
  }),
  drill({
    slug: 'group-by-day',
    title: 'Group expenses by day',
    prompt: 'Export `groupByDay(expenses)` returning `[{ day, totalCents, items }]`: one entry per distinct `spentOn`, newest day first, with `items` in input order and `totalCents` their sum.',
    fn: 'groupByDay',
    starter: S('groupByDay(expenses)'),
    solution: `export function groupByDay(expenses) {
  const days = new Map();
  for (const e of expenses) {
    if (!days.has(e.spentOn)) days.set(e.spentOn, []);
    days.get(e.spentOn).push(e);
  }
  return [...days.keys()].sort().reverse().map((day) => ({
    day,
    totalCents: days.get(day).reduce((s, e) => s + e.amountCents, 0),
    items: days.get(day),
  }));
}`,
    cases: [
      [[[]], []],
      [[[EX('a', 500, 'food', '2026-10-02'), EX('b', 1250, 'fun', '2026-10-16'), EX('c', 250, 'food', '2026-10-02')]], [
        { day: '2026-10-16', totalCents: 1250, items: [EX('b', 1250, 'fun', '2026-10-16')] },
        { day: '2026-10-02', totalCents: 750, items: [EX('a', 500, 'food', '2026-10-02'), EX('c', 250, 'food', '2026-10-02')] },
      ]],
      [[[EX('x', 1, 'food', '2026-09-30'), EX('y', 2, 'food', '2026-10-01')]], [
        { day: '2026-10-01', totalCents: 2, items: [EX('y', 2, 'food', '2026-10-01')] },
        { day: '2026-09-30', totalCents: 1, items: [EX('x', 1, 'food', '2026-09-30')] },
      ]],
    ],
    hints: ['A `Map` from day to items keeps each day\'s items in input order.', "Push each expense into its day's array in a `Map`, then sort the days with a string comparison, newest first, and sum each day's items."],
    explanation: 'This is the data half of the month view, separated from rendering. Keeping it as a plain function makes the grouping easy to test, and the component becomes a simple map over the groups.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'rendering', 'month-view'),
  }),
]);

export default module_(M, 'Reducer-Driven UI', [expenseReducer, rendering]);
