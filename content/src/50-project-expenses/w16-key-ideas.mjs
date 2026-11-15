// Wave 16 key-idea carriers: money-rounding, derived-state, layering, effect-cleanup.
// Each array is spread into an existing lesson just before its difficulty-3 challenge.
import { outputEx, parsonsEx, code } from '../_lib.mjs';
import { fixEx } from '../_reading.mjs';
import { S, drill, tested } from './_kit.mjs';

// ---------------------------------------------------------------- contract/cents-math (money-rounding)
export const centsMathExtras = [
  drill({
    slug: 'invoice-line-tax',
    title: 'Invoice totals that add up',
    skills: ['money-rounding'],
    prompt: `Export \`invoiceTotals(lines, rateBps)\` for a printed invoice. Each line is \`{ id, unitCents, qty }\` (integers) and \`rateBps\` is the tax rate in basis points (725 = 7.25%).

- For each line: \`net = unitCents * qty\`, \`tax\` = the line's tax rounded to the nearest cent with halves rounding up, \`gross = net + tax\`.
- The invoice totals \`net\`, \`tax\` and \`gross\` are the **sums of the rounded line values**, so the printed columns add up exactly.
- Return \`{ lines: [{ id, net, tax, gross }], net, tax, gross }\`. No floating-point rates: compute in integer cents.`,
    fn: 'invoiceTotals',
    starter: S('invoiceTotals(lines, rateBps)'),
    solution: `export function invoiceTotals(lines, rateBps) {
  const rows = lines.map(({ id, unitCents, qty }) => {
    const net = unitCents * qty;
    const tax = Math.round((net * rateBps) / 10000);
    return { id, net, tax, gross: net + tax };
  });
  const sum = (key) => rows.reduce((s, r) => s + r[key], 0);
  return { lines: rows, net: sum('net'), tax: sum('tax'), gross: sum('gross') };
}`,
    cases: [
      [[[{ id: 'a', unitCents: 1999, qty: 1 }, { id: 'b', unitCents: 350, qty: 2 }], 825], { lines: [{ id: 'a', net: 1999, tax: 165, gross: 2164 }, { id: 'b', net: 700, tax: 58, gross: 758 }], net: 2699, tax: 223, gross: 2922 }],
      [[[{ id: 'x', unitCents: 199, qty: 1 }, { id: 'y', unitCents: 199, qty: 1 }, { id: 'z', unitCents: 199, qty: 1 }], 825], { lines: [{ id: 'x', net: 199, tax: 16, gross: 215 }, { id: 'y', net: 199, tax: 16, gross: 215 }, { id: 'z', net: 199, tax: 16, gross: 215 }], net: 597, tax: 48, gross: 645 }],
      [[[{ id: 'h', unitCents: 100, qty: 2 }], 725], { lines: [{ id: 'h', net: 200, tax: 15, gross: 215 }], net: 200, tax: 15, gross: 215 }],
      [[[], 825], { lines: [], net: 0, tax: 0, gross: 0 }],
    ],
    hints: [
      'Round each line\'s tax once, then add up the rounded numbers. Rounding the total tax separately can disagree with the column by a cent.',
      'Keep the rate in basis points: `Math.round((net * rateBps) / 10000)` multiplies integers first; `net * 0.0725` can land just below a half cent.',
    ],
    explanation: 'An invoice prints every line, so the totals must be the sums of what is printed: three lines of 199 cents at 8.25% each round to 16, and the tax column adds to 48, while rounding the total tax would print 49. Multiplying integer cents by integer basis points keeps the intermediate exact; 200 * 0.0725 evaluates to 14.499999999999998 and rounds to 14 instead of 15. Rounding once per line, with a stated half-up rule, is what makes the numbers reproducible.',
  }),
  outputEx({
    slug: 'output-round-once',
    title: 'Predict the output: round where?',
    skills: ['money-rounding'],
    difficulty: 2,
    code: code`
      const lines = [199, 199, 199];   // cents
      const rateBps = 825;             // 8.25%

      const perLine = lines.map((c) => Math.round((c * rateBps) / 10000));
      const sumOfLines = perLine.reduce((a, b) => a + b, 0);
      const total = lines.reduce((a, b) => a + b, 0);
      const onTotal = Math.round((total * rateBps) / 10000);

      console.log(perLine.join(' + ') + ' = ' + sumOfLines);
      console.log('tax on the total: ' + onTotal);
      console.log('difference: ' + (onTotal - sumOfLines) + ' cent');
    `,
    hints: [
      '199 * 825 / 10000 is 16.4175.',
      'The total is 597 cents; 597 * 825 / 10000 is 49.2525.',
    ],
    explanation: 'Each line rounds 16.4175 down to 16, so the column adds to 48, but the unrounded total tax is 49.2525, which rounds to 49. Neither is wrong on its own; what matters is choosing one step at which to round and computing every displayed total from the rounded values, otherwise the invoice is a cent off from its own lines.',
  }),
];

// ---------------------------------------------------------------- ui-state/expense-reducer (derived-state)
const VIS_BUGGY = code`
  export const initialState = { byId: {}, ids: [], filter: { category: 'all' }, visibleIds: [] };

  function visibleIdsOf(byId, ids, filter) {
    return ids.filter((id) => filter.category === 'all' || byId[id].category === filter.category);
  }

  export function expensesReducer(state, action) {
    switch (action.type) {
      case 'loaded': {
        const byId = {};
        for (const e of action.expenses) byId[e.id] = e;
        const ids = action.expenses.map((e) => e.id);
        return { ...state, byId, ids, visibleIds: visibleIdsOf(byId, ids, state.filter) };
      }
      case 'filterChanged': {
        const filter = { category: action.category };
        return { ...state, filter, visibleIds: visibleIdsOf(state.byId, state.ids, filter) };
      }
      case 'updated':
        return { ...state, byId: { ...state.byId, [action.expense.id]: action.expense } };
      case 'removed': {
        const { [action.id]: _gone, ...byId } = state.byId;
        return { ...state, byId, ids: state.ids.filter((id) => id !== action.id) };
      }
      default:
        return state;
    }
  }

  export function selectVisible(state) {
    return state.visibleIds.map((id) => state.byId[id]);
  }
`;
const VIS_FIXED = code`
  export const initialState = { byId: {}, ids: [], filter: { category: 'all' } };

  export function expensesReducer(state, action) {
    switch (action.type) {
      case 'loaded': {
        const byId = {};
        for (const e of action.expenses) byId[e.id] = e;
        return { ...state, byId, ids: action.expenses.map((e) => e.id) };
      }
      case 'filterChanged':
        return { ...state, filter: { category: action.category } };
      case 'updated':
        return { ...state, byId: { ...state.byId, [action.expense.id]: action.expense } };
      case 'removed': {
        const { [action.id]: _gone, ...byId } = state.byId;
        return { ...state, byId, ids: state.ids.filter((id) => id !== action.id) };
      }
      default:
        return state;
    }
  }

  export function selectVisible(state) {
    const { category } = state.filter;
    return state.ids.map((id) => state.byId[id]).filter((e) => category === 'all' || e.category === category);
  }
`;
const VIS_RUN = `const E = (id, amountCents, category) => ({ id, amountCents, category });
const run = (actions) => actions.reduce((s, a) => mod.expensesReducer(s, a), mod.initialState);
const load = { type: 'loaded', expenses: [E('a', 1250, 'food'), E('b', 899, 'fun'), E('c', 4000, 'food')] };
const ids = (s) => mod.selectVisible(s).map((e) => e && e.id);`;

export const expenseReducerExtras = [
  fixEx({
    slug: 'fix-stale-visible-list',
    title: 'Fix the filtered list that goes stale',
    skills: ['derived-state', 'reducers'],
    prompt: code`
      The expense screen stores \`visibleIds\`, a filtered copy of \`ids\`, next to the list. Bug reports: after changing an expense's category it still shows under the old filter, and deleting a visible expense crashes the row renderer with an \`undefined\` row.

      Fix it by deriving the visible list instead of storing it:
      - \`initialState\` and every state the reducer returns hold only \`byId\`, \`ids\` and \`filter\`.
      - \`selectVisible(state)\` returns the expenses in \`ids\` order whose category matches \`filter.category\` (\`'all'\` matches everything).
      - Keep the four actions (\`loaded\`, \`filterChanged\`, \`updated\`, \`removed\`) working; unknown actions return the same state.
    `,
    buggy: VIS_BUGGY,
    fixed: VIS_FIXED,
    tests: [
      {
        name: 'load and filter',
        code: `
          assert.equal(typeof mod.expensesReducer, 'function', 'export expensesReducer');
          ${VIS_RUN}
          assert.deepStrictEqual(ids(run([load])), ['a', 'b', 'c']);
          assert.deepStrictEqual(ids(run([load, { type: 'filterChanged', category: 'food' }])), ['a', 'c']);
        `,
      },
      {
        name: 'edge: an edited category leaves the filtered list',
        code: `
          ${VIS_RUN}
          const s = run([load, { type: 'filterChanged', category: 'food' }, { type: 'updated', expense: E('c', 4000, 'housing') }]);
          assert.deepStrictEqual(ids(s), ['a'], 'expense c moved to housing and must leave the food list');
          const s2 = run([load, { type: 'filterChanged', category: 'fun' }, { type: 'updated', expense: E('a', 1250, 'fun') }]);
          assert.deepStrictEqual(ids(s2), ['a', 'b'], 'expense a moved to fun and must join the fun list');
        `,
      },
      {
        name: 'edge: removing a visible expense',
        code: `
          ${VIS_RUN}
          const s = run([load, { type: 'removed', id: 'a' }]);
          assert.deepStrictEqual(ids(s), ['b', 'c'], 'a removed expense must not leave an undefined row');
        `,
      },
      {
        name: 'edge: state stores no filtered copy',
        code: `
          ${VIS_RUN}
          const s = run([load, { type: 'filterChanged', category: 'food' }]);
          assert.deepStrictEqual(Object.keys(mod.initialState).sort(), ['byId', 'filter', 'ids']);
          assert.deepStrictEqual(Object.keys(s).sort(), ['byId', 'filter', 'ids'], 'derive the visible list in selectVisible');
          assert.equal(mod.expensesReducer(s, { type: 'sorted' }), s);
        `,
      },
    ],
    hints: [
      'Which actions change `byId` or `ids` without recomputing `visibleIds`? Instead of patching them, ask whether `visibleIds` needs to exist.',
      'Delete `visibleIds` and `visibleIdsOf`; let `selectVisible` map `ids` through `byId` and filter on `state.filter.category`.',
    ],
    explanation: 'The visible list is a function of three stored facts (`byId`, `ids`, `filter`), so storing it adds a fourth copy that only some actions refresh: `updated` and `removed` forgot, and the screen drifted or crashed. Computing it in the selector on every render means each action changes one fact and every view stays consistent. Patching the two actions fixes today\'s report but not the next action someone adds.',
  }),
];

// ---------------------------------------------------------------- forms/form-state (derived-state)
const FORM_BUGGY = code`
  const CATEGORIES = ['food', 'transport', 'housing', 'fun', 'other'];

  export function validate(values) {
    const errors = {};
    if (!/^\\d+(\\.\\d{1,2})?$/.test(values.amount.trim())) errors.amount = 'Enter an amount like 12.50';
    if (!CATEGORIES.includes(values.category)) errors.category = 'Pick a category';
    return errors;
  }

  export function initialForm(values) {
    const errors = validate(values);
    return { values, errors, isValid: Object.keys(errors).length === 0, submitting: false };
  }

  export function formReducer(state, action) {
    switch (action.type) {
      case 'change': {
        const values = { ...state.values, [action.field]: action.value };
        const errors = validate(values);
        return { ...state, values, errors, isValid: Object.keys(errors).length === 0 };
      }
      case 'load':
        return { ...state, values: action.values };
      case 'submitStarted':
        return { ...state, submitting: true };
      case 'submitFailed':
        return { ...state, submitting: false };
      default:
        return state;
    }
  }

  export function selectErrors(state) {
    return state.errors;
  }

  export function selectCanSubmit(state) {
    return state.isValid && !state.submitting;
  }
`;
const FORM_FIXED = code`
  const CATEGORIES = ['food', 'transport', 'housing', 'fun', 'other'];

  export function validate(values) {
    const errors = {};
    if (!/^\\d+(\\.\\d{1,2})?$/.test(values.amount.trim())) errors.amount = 'Enter an amount like 12.50';
    if (!CATEGORIES.includes(values.category)) errors.category = 'Pick a category';
    return errors;
  }

  export function initialForm(values) {
    return { values, submitting: false };
  }

  export function formReducer(state, action) {
    switch (action.type) {
      case 'change':
        return { ...state, values: { ...state.values, [action.field]: action.value } };
      case 'load':
        return { ...state, values: action.values };
      case 'submitStarted':
        return { ...state, submitting: true };
      case 'submitFailed':
        return { ...state, submitting: false };
      default:
        return state;
    }
  }

  export function selectErrors(state) {
    return validate(state.values);
  }

  export function selectCanSubmit(state) {
    return Object.keys(selectErrors(state)).length === 0 && !state.submitting;
  }
`;
const FORM_RUN = `const blank = { amount: '', category: '' };
const saved = { amount: '42.10', category: 'housing' };
const run = (start, actions) => actions.reduce((s, a) => mod.formReducer(s, a), mod.initialForm(start));`;

export const formStateExtras = [
  fixEx({
    slug: 'fix-stale-can-submit',
    title: 'Fix the Save button that stays disabled',
    skills: ['derived-state', 'forms'],
    prompt: code`
      The expense form stores \`errors\` and \`isValid\` in its state and recomputes them on \`change\`. Bug report: open an existing expense for editing (the \`load\` action) and Save stays disabled, with "Enter an amount" showing under a perfectly good amount.

      Fix it by deriving validity instead of storing it:
      - \`initialForm(values)\` and every state the reducer returns hold only \`values\` and \`submitting\`.
      - \`selectErrors(state)\` returns \`validate(state.values)\`; \`selectCanSubmit(state)\` is true when there are no errors and the form is not submitting.
      - Keep \`validate\` and the four actions (\`change\`, \`load\`, \`submitStarted\`, \`submitFailed\`) working; unknown actions return the same state.
    `,
    buggy: FORM_BUGGY,
    fixed: FORM_FIXED,
    tests: [
      {
        name: 'typing a valid amount enables Save',
        code: `
          assert.equal(typeof mod.formReducer, 'function', 'export formReducer');
          ${FORM_RUN}
          const s = run(blank, [{ type: 'change', field: 'amount', value: '12.50' }, { type: 'change', field: 'category', value: 'food' }]);
          assert.deepStrictEqual(mod.selectErrors(s), {});
          assert.equal(mod.selectCanSubmit(s), true);
        `,
      },
      {
        name: 'edge: loading a saved expense into a blank form',
        code: `
          ${FORM_RUN}
          const s = run(blank, [{ type: 'load', values: saved }]);
          assert.deepStrictEqual(mod.selectErrors(s), {}, 'errors from the blank form are stale after load');
          assert.equal(mod.selectCanSubmit(s), true);
        `,
      },
      {
        name: 'edge: loading invalid legacy data shows its errors',
        code: `
          ${FORM_RUN}
          const s = run(saved, [{ type: 'load', values: { amount: '12.345', category: 'groceries' } }]);
          assert.deepStrictEqual(mod.selectErrors(s), { amount: 'Enter an amount like 12.50', category: 'Pick a category' });
          assert.equal(mod.selectCanSubmit(s), false);
        `,
      },
      {
        name: 'edge: submitting disables Save, and state keeps no validity copy',
        code: `
          ${FORM_RUN}
          const s = run(saved, [{ type: 'submitStarted' }]);
          assert.equal(mod.selectCanSubmit(s), false);
          assert.equal(mod.selectCanSubmit(mod.formReducer(s, { type: 'submitFailed' })), true);
          assert.deepStrictEqual(Object.keys(s).sort(), ['submitting', 'values'], 'derive errors and validity in the selectors');
          assert.equal(mod.formReducer(s, { type: 'focus' }), s);
        `,
      },
    ],
    hints: [
      'The `load` action replaces `values` but leaves the old `errors` and `isValid` behind. Do they need to be stored at all?',
      'Drop `errors` and `isValid` from state; `selectErrors` calls `validate(state.values)` and `selectCanSubmit` builds on it.',
    ],
    explanation: 'Validity is a pure function of the values, so storing it means every action that touches `values` must also remember to revalidate; `load` did not, and the form showed the blank form\'s errors for a valid expense. Computing errors in a selector during render cannot drift, and the cost is a few regex checks per render. The submitting flag stays in state because it is a real fact that cannot be derived from the values.',
  }),
];

// ---------------------------------------------------------------- budgets-reports/budgets (derived-state)
export const budgetsExtras = [
  outputEx({
    slug: 'output-stale-spent',
    title: 'Predict the output: the cached category totals',
    skills: ['derived-state'],
    difficulty: 2,
    code: code`
      const expenses = [
        { id: 'a', category: 'food', amountCents: 1200 },
        { id: 'b', category: 'fun', amountCents: 800 },
      ];
      // spent per category is stored next to the list "for speed"
      let state = { expenses, spent: { food: 1200, fun: 800 } };

      // the user moves expense b from fun to food
      state = { ...state, expenses: state.expenses.map((e) => (e.id === 'b' ? { ...e, category: 'food' } : e)) };

      const derived = {};
      for (const e of state.expenses) derived[e.category] = (derived[e.category] ?? 0) + e.amountCents;

      console.log('stored: ' + JSON.stringify(state.spent));
      console.log('derived: ' + JSON.stringify(derived));
      console.log('fun budget left: ' + (1000 - (state.spent.fun ?? 0)) + ' vs ' + (1000 - (derived.fun ?? 0)));
    `,
    hints: [
      'The update replaces `expenses` but copies `spent` unchanged through the spread.',
      'After the move, every expense is in food.',
    ],
    explanation: 'The spread copies the stored `spent` object unchanged, so it still says fun has 800 spent, while the totals derived from the current list put all 2000 cents in food and nothing in fun. The budget card would warn that only 200 cents of the fun budget are left when all 1000 are. Summing the list during render, or in a selector, cannot disagree with the list.',
  }),
];

// ---------------------------------------------------------------- budgets-reports/reports (effect-cleanup)
export const reportsExtras = [
  tested({
    slug: 'month-report-effect',
    title: 'Load the month report without stale writes',
    skills: ['effect-cleanup', 'async-control-flow'],
    fn: 'monthReportEffect',
    prompt: `Model the body of \`useEffect(() => { ... }, [month])\` on the reports screen. Users click "previous month" quickly, so several reports can be in flight.

Export \`monthReportEffect(month, api, dispatch)\`:

- Dispatch \`{ type: 'reportRequested', month }\`, then call \`api.monthReport(month, { signal })\` with a new \`AbortController\`'s signal. It returns a Promise of a report object.
- On success dispatch \`{ type: 'reportLoaded', month, report }\`; on failure dispatch \`{ type: 'reportFailed', month, message }\` with the error's message, except for errors named \`'AbortError'\`, which are ignored.
- Return a cleanup that aborts the request **and** makes sure a late answer for this month is never dispatched. Some responses come from a cache that ignores the signal, so aborting alone is not enough.`,
    starter: S('monthReportEffect(month, api, dispatch)'),
    solution: `export function monthReportEffect(month, api, dispatch) {
  const controller = new AbortController();
  let active = true;
  dispatch({ type: 'reportRequested', month });
  api.monthReport(month, { signal: controller.signal }).then(
    (report) => { if (active) dispatch({ type: 'reportLoaded', month, report }); },
    (error) => { if (active && error.name !== 'AbortError') dispatch({ type: 'reportFailed', month, message: error.message }); },
  );
  return () => {
    active = false;
    controller.abort();
  };
}`,
    pre: `const flush = () => new Promise((r) => setTimeout(r, 0));
const log = []; const dispatch = (a) => log.push(a.type + ':' + a.month + (a.report ? ':' + a.report.total : '') + (a.message ? ':' + a.message : ''));
const cachedApi = () => { const pending = new Map(); return { pending, monthReport: (m) => new Promise((resolve) => pending.set(m, resolve)) }; };
const abortingApi = () => { const signals = new Map(); return { signals, monthReport: (m, opts = {}) => new Promise((resolve, reject) => { signals.set(m, opts.signal); opts.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))); }) }; };`,
    tests: [
      ['one month loads', `const api = { monthReport: async (m) => ({ total: 4200 }) };
const cleanup = mod.monthReportEffect('2026-10', api, dispatch); await flush();
assert.deepStrictEqual(log, ['reportRequested:2026-10', 'reportLoaded:2026-10:4200']);
assert.equal(typeof cleanup, 'function', 'return a cleanup function');`],
      ['edge: quick clicks, and the oldest cached answer arrives last', `const api = cachedApi();
let cleanup = mod.monthReportEffect('2026-10', api, dispatch);
for (const m of ['2026-09', '2026-08']) { cleanup(); cleanup = mod.monthReportEffect(m, api, dispatch); }
api.pending.get('2026-08')({ total: 800 }); await flush();
api.pending.get('2026-09')({ total: 900 }); api.pending.get('2026-10')({ total: 1000 }); await flush();
assert.deepStrictEqual(log, ['reportRequested:2026-10', 'reportRequested:2026-09', 'reportRequested:2026-08', 'reportLoaded:2026-08:800'],
  'only the report for the month on screen may be dispatched');`],
      ['edge: the cleanup aborts the request in flight', `const api = abortingApi();
const cleanup = mod.monthReportEffect('2026-07', api, dispatch);
assert.ok(api.signals.get('2026-07'), 'pass { signal } to api.monthReport');
cleanup(); await flush();
assert.equal(api.signals.get('2026-07').aborted, true, 'the cleanup must abort the request');
assert.deepStrictEqual(log, ['reportRequested:2026-07'], 'an aborted request is not a failure');`],
      ['a real failure is dispatched', `const api = { monthReport: async () => { throw new Error('HTTP 502'); } };
mod.monthReportEffect('2026-06', api, dispatch); await flush();
assert.deepStrictEqual(log, ['reportRequested:2026-06', 'reportFailed:2026-06:HTTP 502']);`],
    ],
    hints: [
      'Two tools in one cleanup: `controller.abort()` cancels requests that honour the signal, and a closure flag (`active = false`) silences answers that do not.',
      'Check the flag in both the success and the failure handler, and skip `AbortError` in the failure handler.',
    ],
    explanation: 'The cleanup runs before the effect re-runs for the next month, so whatever it disables is exactly the outdated request. Aborting saves the transfer, but a cached or non-abortable response can still resolve, and the flag guarantees it is dropped, which is why the quick-click test fails a version that only aborts. Without either, the October report that answers last would replace August on screen.',
  }),
];

// ---------------------------------------------------------------- offline-sync/drafts-queue (effect-cleanup)
export const draftsQueueExtras = [
  outputEx({
    slug: 'output-double-sync-interval',
    title: 'Predict the output: StrictMode and the sync interval',
    skills: ['effect-cleanup'],
    difficulty: 2,
    code: code`
      // a fake clock keeps the output deterministic
      const intervals = [];
      const clock = {
        setInterval(fn, ms) { const t = { fn, ms, live: true }; intervals.push(t); return t; },
        clearInterval(t) { t.live = false; },
        advance(ms) { for (const t of intervals) if (t.live) for (let k = 0; k < Math.floor(ms / t.ms); k++) t.fn(); },
      };

      let flushes = 0;
      function autoSyncEffect(withCleanup) {
        const timer = clock.setInterval(() => { flushes += 1; }, 1000);
        return withCleanup ? () => clock.clearInterval(timer) : () => {};
      }

      for (const withCleanup of [false, true]) {
        flushes = 0;
        intervals.length = 0;
        // development StrictMode: mount, clean up, mount again
        const first = autoSyncEffect(withCleanup);
        first();
        autoSyncEffect(withCleanup);
        clock.advance(3000);
        console.log((withCleanup ? 'with' : 'without') + ' cleanup: ' + flushes + ' flushes in 3 s');
      }
    `,
    hints: [
      'Each mount starts one interval; only a real cleanup stops the first one.',
      'In 3000 ms a 1000 ms interval fires 3 times.',
    ],
    explanation: 'StrictMode mounts, cleans up and mounts again to expose effects without a real cleanup. Without one, two intervals survive and the outbox is flushed twice as often (6 times), which in production shows up as duplicate sync requests after every remount. With `clearInterval` in the cleanup only the second interval lives, so it flushes 3 times.',
  }),
];

// ---------------------------------------------------------------- forms/submit-flow (layering)
const LEGACY_HANDLER = code`
  // Legacy: validation, budget rules, data access and HTTP mapping in one handler.
  export function makeLegacyCreateHandler(db, today) {
    return (req) => {
      const b = req.body ?? {};
      if (!Number.isInteger(b.amountCents) || b.amountCents <= 0 || typeof b.category !== 'string' || typeof b.spentOn !== 'string')
        return { status: 400, body: { error: { code: 'bad_request', message: 'amountCents, category and spentOn are required' } } };
      if (b.spentOn > today())
        return { status: 422, body: { error: { code: 'validation', fields: { spentOn: 'Date cannot be in the future' } } } };
      const month = b.spentOn.slice(0, 7);
      const spent = db.rows
        .filter((r) => r.category === b.category && r.spentOn.startsWith(month))
        .reduce((s, r) => s + r.amountCents, 0);
      const limit = db.budgets[b.category];
      if (limit !== undefined && spent + b.amountCents > limit)
        return { status: 409, body: { error: { code: 'over_budget', message: 'This would exceed the ' + b.category + ' budget' } } };
      const row = { id: 'e' + (db.rows.length + 1), amountCents: b.amountCents, category: b.category, spentOn: b.spentOn };
      db.rows.push(row);
      return { status: 201, body: row };
    };
  }

  // Split it into three layers:
  export function createExpenseRepo(db) {
    // spentInMonth(category, month), budgetFor(category), insert({ amountCents, category, spentOn })
  }

  export function createExpenseService(repo, today) {
    // create(input) -> { ok: true, expense } | { ok: false, code: 'future_date' | 'over_budget', message }
  }

  export function makeCreateHandler(service) {
    // (req) -> { status, body }
  }
`;
const LAYERED = code`
  export function createExpenseRepo(db) {
    return {
      spentInMonth(category, month) {
        return db.rows
          .filter((r) => r.category === category && r.spentOn.startsWith(month + '-'))
          .reduce((s, r) => s + r.amountCents, 0);
      },
      budgetFor(category) {
        return db.budgets[category];
      },
      insert({ amountCents, category, spentOn }) {
        const row = { id: 'e' + (db.rows.length + 1), amountCents, category, spentOn };
        db.rows.push(row);
        return row;
      },
    };
  }

  export function createExpenseService(repo, today) {
    return {
      create(input) {
        if (input.spentOn > today()) return { ok: false, code: 'future_date', message: 'Date cannot be in the future' };
        const limit = repo.budgetFor(input.category);
        const spent = repo.spentInMonth(input.category, input.spentOn.slice(0, 7));
        if (limit !== undefined && spent + input.amountCents > limit)
          return { ok: false, code: 'over_budget', message: 'This would exceed the ' + input.category + ' budget' };
        return { ok: true, expense: repo.insert(input) };
      },
    };
  }

  export function makeCreateHandler(service) {
    return (req) => {
      const b = req.body ?? {};
      if (!Number.isInteger(b.amountCents) || b.amountCents <= 0 || typeof b.category !== 'string' || typeof b.spentOn !== 'string')
        return { status: 400, body: { error: { code: 'bad_request', message: 'amountCents, category and spentOn are required' } } };
      const result = service.create({ amountCents: b.amountCents, category: b.category, spentOn: b.spentOn });
      if (result.ok) return { status: 201, body: result.expense };
      if (result.code === 'future_date') return { status: 422, body: { error: { code: 'validation', fields: { spentOn: result.message } } } };
      return { status: 409, body: { error: { code: 'over_budget', message: result.message } } };
    };
  }
`;
const LAYER_PRE = `const today = () => '2026-10-16';
const freshDb = () => ({ rows: [{ id: 'e1', amountCents: 9000, category: 'food', spentOn: '2026-10-02' }, { id: 'e2', amountCents: 5000, category: 'food', spentOn: '2026-09-30' }], budgets: { food: 10000 } });
const fakeRepo = (spent, limit) => { const calls = []; return { calls, spentInMonth: (c, m) => { calls.push('spent:' + c + ':' + m); return spent; }, budgetFor: (c) => { calls.push('budget:' + c); return limit; }, insert: (f) => { calls.push('insert'); return { id: 'r1', ...f }; } }; };
const stubService = (result) => { const calls = []; return { calls, create: (input) => { calls.push(input); return result; } }; };`;

export const submitFlowExtras = [
  codeEx_layering(),
  parsonsEx({
    slug: 'parsons-thin-handler',
    title: 'A thin update handler',
    skills: ['layering'],
    prompt: 'Arrange a thin route handler for `PATCH /expenses/:id`. It parses the request and rejects bad input with 400 **before** calling the service, lets the service apply the business rules, and only translates the result into HTTP. The distractors put SQL or a business rule into the handler.',
    lines: [
      'export function makeUpdateHandler(service) {',
      '  return (req) => {',
      '    const input = parseUpdate(req.params.id, req.body);',
      '    if (!input.ok) return { status: 400, body: { error: input.error } };',
      '    const result = service.update(input.value);',
      '    if (!result.ok) return { status: STATUS_FOR[result.code], body: { error: result } };',
      '    return { status: 200, body: result.expense };',
      '  };',
      '}',
    ],
    distractors: [
      "    db.prepare('UPDATE expenses SET amount_cents = ? WHERE id = ?').run(req.body.amountCents, req.params.id);",
      '    if (req.body.amountCents > budgets[req.body.category]) return { status: 409 };',
    ],
    hints: [
      'Parse, reject, call the service, translate the result: each line uses the variable the line before it created.',
      'The budget check and the SQL belong to the service and the repository, not the handler.',
    ],
    explanation: 'The handler only knows HTTP: it turns the request into a validated input, hands it to the service, and maps the service result to a status. Because it never touches the database or the budget rules, it can be tested with a stub service, and the rules can be tested without building requests. The distractors are the classic smell of SQL and business rules tangled into a route.',
  }),
];

function codeEx_layering() {
  return tested({
    slug: 'split-create-handler',
    title: 'Split a tangled handler into layers',
    skills: ['layering', 'crud-validation'],
    fn: 'makeCreateHandler',
    prompt: `The starter's \`makeLegacyCreateHandler\` validates the body, applies the budget rule, reads and writes the data and builds HTTP responses, all in one function. Split it into three exported layers with the **same observable behaviour** (statuses, bodies, ids):

- \`createExpenseRepo(db)\`: the only code that touches \`db.rows\` and \`db.budgets\`. Methods \`spentInMonth(category, month)\` (\`month\` is \`'YYYY-MM'\`), \`budgetFor(category)\` and \`insert({ amountCents, category, spentOn })\`, which assigns \`'e' + (rows.length + 1)\` and returns the row.
- \`createExpenseService(repo, today)\`: the business rules, with no requests or status codes. \`create(input)\` returns \`{ ok: false, code: 'future_date', message: 'Date cannot be in the future' }\` when \`input.spentOn > today()\`, \`{ ok: false, code: 'over_budget', message: 'This would exceed the <category> budget' }\` when the month's spending plus the amount would pass the category budget (no budget means no limit), and otherwise inserts through the repo and returns \`{ ok: true, expense }\`.
- \`makeCreateHandler(service)\`: HTTP only. Reject a bad body shape with the legacy 400 (without calling the service), pass the service **only** \`{ amountCents, category, spentOn }\`, and map the result: ok to 201 with the expense, \`future_date\` to the legacy 422, \`over_budget\` to the legacy 409.`,
    starter: LEGACY_HANDLER,
    solution: LAYERED,
    pre: LAYER_PRE,
    tests: [
      ['the three layers wired together behave like the legacy handler', `const db = freshDb();
const handle = mod.makeCreateHandler(mod.createExpenseService(mod.createExpenseRepo(db), today));
assert.deepStrictEqual(handle({ body: { amountCents: 800, category: 'food', spentOn: '2026-10-10' } }), { status: 201, body: { id: 'e3', amountCents: 800, category: 'food', spentOn: '2026-10-10' } });
assert.deepStrictEqual(handle({ body: { amountCents: 300, category: 'food', spentOn: '2026-10-11' } }), { status: 409, body: { error: { code: 'over_budget', message: 'This would exceed the food budget' } } });
assert.deepStrictEqual(handle({ body: { amountCents: 300, category: 'food', spentOn: '2026-10-17' } }), { status: 422, body: { error: { code: 'validation', fields: { spentOn: 'Date cannot be in the future' } } } });
assert.deepStrictEqual(handle({ body: { amountCents: '3', category: 'food', spentOn: '2026-10-01' } }).status, 400);
assert.equal(db.rows.length, 3);`],
      ['edge: the service applies the rules through any repo, with no request objects', `assert.equal(typeof mod.createExpenseService, 'function', 'export createExpenseService');
const okRepo = fakeRepo(9000, 10000);
assert.deepStrictEqual(mod.createExpenseService(okRepo, today).create({ amountCents: 1000, category: 'food', spentOn: '2026-10-16' }), { ok: true, expense: { id: 'r1', amountCents: 1000, category: 'food', spentOn: '2026-10-16' } });
assert.ok(okRepo.calls.includes('spent:food:2026-10'), 'ask the repo for the month as YYYY-MM');
const over = fakeRepo(9000, 10000);
assert.deepStrictEqual(mod.createExpenseService(over, today).create({ amountCents: 1001, category: 'food', spentOn: '2026-10-16' }), { ok: false, code: 'over_budget', message: 'This would exceed the food budget' });
assert.ok(!over.calls.includes('insert'), 'a rejected expense must not be inserted');
const future = fakeRepo(0, undefined);
assert.deepStrictEqual(mod.createExpenseService(future, today).create({ amountCents: 1, category: 'fun', spentOn: '2026-10-17' }), { ok: false, code: 'future_date', message: 'Date cannot be in the future' });
assert.deepStrictEqual(mod.createExpenseService(fakeRepo(10 ** 9, undefined), today).create({ amountCents: 5, category: 'fun', spentOn: '2026-10-01' }).ok, true, 'no budget means no limit');`],
      ['edge: the handler only translates HTTP, using a stub service', `const bad = stubService({ ok: true, expense: {} });
assert.equal(mod.makeCreateHandler(bad)({ body: { amountCents: 0, category: 'food', spentOn: '2026-10-01' } }).status, 400);
assert.equal(mod.makeCreateHandler(bad)({}).status, 400);
assert.equal(bad.calls.length, 0, 'a bad body must never reach the service');
const ok = stubService({ ok: true, expense: { id: 'x9' } });
const r = mod.makeCreateHandler(ok)({ body: { amountCents: 50, category: 'fun', spentOn: '2026-10-01', id: 'e1', role: 'admin' } });
assert.deepStrictEqual(r, { status: 201, body: { id: 'x9' } });
assert.deepStrictEqual(ok.calls, [{ amountCents: 50, category: 'fun', spentOn: '2026-10-01' }], 'pass only the allowlisted fields');
assert.deepStrictEqual(mod.makeCreateHandler(stubService({ ok: false, code: 'over_budget', message: 'nope' }))({ body: { amountCents: 5, category: 'fun', spentOn: '2026-10-01' } }), { status: 409, body: { error: { code: 'over_budget', message: 'nope' } } });`],
      ['edge: the repo owns the data access', `assert.equal(typeof mod.createExpenseRepo, 'function', 'export createExpenseRepo');
const db = freshDb(); const repo = mod.createExpenseRepo(db);
assert.equal(repo.spentInMonth('food', '2026-10'), 9000);
assert.equal(repo.spentInMonth('food', '2026-09'), 5000);
assert.equal(repo.spentInMonth('fun', '2026-10'), 0);
assert.equal(repo.budgetFor('food'), 10000);
assert.deepStrictEqual(repo.insert({ amountCents: 1, category: 'fun', spentOn: '2026-10-03' }), { id: 'e3', amountCents: 1, category: 'fun', spentOn: '2026-10-03' });
assert.equal(db.rows.length, 3);`],
    ],
    hints: [
      'Move code, do not rewrite it: the `db.rows` filter and push go into the repo, the date and budget checks into the service, the shape check and status mapping stay in the handler.',
      'The service returns `{ ok, code, message }` and never a status; the handler builds the input object from three named fields before calling `service.create`.',
    ],
    explanation: 'Each layer now has one job and can be tested alone: the service with a fake repo and no requests, the handler with a stub service and no database, the repo with plain data. The tests are written against those seams, which is why a version that keeps the budget rule in the handler or returns status codes from the service fails. Passing only three named fields to the service is also the trust boundary: the client\'s `id` and `role` never reach the rules.',
  });
}
