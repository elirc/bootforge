import { lesson, module_, outputEx, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { budgetsExtras, reportsExtras } from './w16-key-ideas.mjs';
import { ref, S, drill, tested, CENTS_TO_INPUT } from './_kit.mjs';

const M = 'budgets-reports';

const E = (id, amountCents, category, spentOn, note = '') => ({ id, amountCents, currency: 'USD', category, note, spentOn, version: 1 });

const BUDGET_STATUS = `export function budgetStatus(spentCents, budgetCents) {
  if (!(budgetCents > 0)) return { percent: null, state: 'none' };
  const percent = Math.floor((spentCents * 100) / budgetCents);
  if (spentCents > budgetCents) return { percent, state: 'over' };
  return { percent, state: percent >= 80 ? 'warning' : 'ok' };
}`;

const MONTH_RANGE = `export function monthRange(from, to) {
  let [y, m] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  const out = [];
  while (y < ty || (y === ty && m <= tm)) {
    out.push(y + '-' + String(m).padStart(2, '0'));
    m += 1;
    if (m === 13) { m = 1; y += 1; }
  }
  return out;
}`;

// ---------- Lesson 1: budgets ----------

const budgets = lesson('budgets', 'Categories and Budgets', `
## A budget per category per month

A budget is a monthly limit in cents for one category: \`{ food: 40000, fun: 10000 }\`. The screen shows how much of each budget is used and warns before it runs out. Everything is computed from the expense list, so nothing has to be kept in sync.

### Percent without floats

The progress bar needs a whole percent. Dividing first is a trap:

\`\`\`js
29 / 100 * 100              // 28.999999999999996
Math.floor(29 / 100 * 100)  // 28  (wrong)
Math.floor(29 * 100 / 100)  // 29  (right)
\`\`\`

Multiply the integer cents by 100 **first**, then divide. The intermediate value stays an exact integer, and only the final division can produce a fraction.

### Worked example: budget status

\`\`\`js
function budgetStatus(spentCents, budgetCents) {
  if (!(budgetCents > 0)) return { percent: null, state: 'none' };
  const percent = Math.floor((spentCents * 100) / budgetCents);
  if (spentCents > budgetCents) return { percent, state: 'over' };
  return { percent, state: percent >= 80 ? 'warning' : 'ok' };
}
\`\`\`

Line 2 handles a category with no budget (or a zero budget, which would divide by zero). Line 3 computes the floored percent. Line 4 compares the **cents**, not the percent: spending \`10001\` of a \`10000\` budget floors to 100%, but it is over by a cent. Exactly \`10000\` of \`10000\` is not over; it is a warning, because the budget is fully used. Line 5 warns from 80%.

Try \`budgetStatus(32000, 40000)\`: \`32000 * 100 / 40000\` is exactly 80, it is not over, and 80 meets the warning threshold, so the result is \`{ percent: 80, state: 'warning' }\`.

### Days left

A useful number is "how much can I spend per day for the rest of the month": the remaining cents divided by the days left, **including today**, floored so the advice never overspends.

### Common mistakes

- Dividing before multiplying, so a percent comes out one too low.
- Deciding "over" from a floored percent, which hides overspends smaller than 1%.
- Dividing by a zero budget.
- Forgetting that months have 28 to 31 days. Ask \`Date.UTC(year, month, 0)\` for the last day.
`, [
  outputEx({
    slug: 'output-percent-order',
    prompt: 'Predict exactly what this prints.',
    code: code`
      const spent = 29, budget = 100;
      console.log(spent / budget * 100);
      console.log(Math.floor(spent / budget * 100));
      console.log(Math.floor(spent * 100 / budget));
      console.log(Math.floor(10001 * 100 / 10000), 10001 > 10000);
    `,
    hints: ['`29 / 100` has no exact binary form.', 'The last line compares cents directly.'],
    explanation: 'Dividing first creates a float just below 29, so flooring gives 28. Multiplying first keeps the intermediate an exact integer. The last line shows why "over" is decided by comparing cents: 100.01% floors to 100, but the spend really is over.',
  }),
  stepsEx({
    slug: 'worked-budget-status',
    title: 'Three budgets, three states',
    prompt: 'Goal: classify three categories with `budgetStatus`. Predict each result.',
    steps: [
      { text: 'Food: spent `31999`, budget `40000`. Percent is `Math.floor(3199900 / 40000)`.',
        question: 'What is the status?', options: ['`{ percent: 79, state: "ok" }`', '`{ percent: 80, state: "warning" }`', '`{ percent: 79.9975, state: "ok" }`'], answer: 0 },
      { text: '`3199900 / 40000` is `79.9975`, which floors to 79, below the 80% threshold, so food is `ok`. Fun: spent `10000`, budget `10000`.',
        question: 'What is the status?', options: ['`{ percent: 100, state: "warning" }`', '`{ percent: 100, state: "over" }`', '`{ percent: 100, state: "ok" }`'], answer: 0 },
      { text: 'Exactly at the limit is not over, but the budget is fully used, so it is a warning. Transport: spent `5001`, budget `5000`.',
        question: 'What is the status?', options: ['`{ percent: 100, state: "over" }`', '`{ percent: 100, state: "warning" }`', '`{ percent: 101, state: "over" }`'], answer: 0 },
      { text: 'The percent floors to 100, but `5001 > 5000`, so the state is `over`. Deciding from cents rather than the rounded percent means even a one-cent overspend is reported.' },
    ],
    hints: ['The percent is floored; the over check uses cents.'],
    explanation: 'The percent is for the progress bar, and the state comes from exact comparisons. Keeping those two roles separate avoids both float errors and rounding that hides small overspends.',
  }),
  drill({
    slug: 'spent-by-category',
    title: 'Spending per category',
    prompt: 'Export `spentByCategory(expenses, month)` returning an object that maps each category to the total `amountCents` spent in `month` (`YYYY-MM`). Only include categories that have spending that month.',
    fn: 'spentByCategory',
    starter: S('spentByCategory(expenses, month)'),
    solution: `export function spentByCategory(expenses, month) {
  const out = {};
  for (const e of expenses) {
    if (!e.spentOn.startsWith(month + '-')) continue;
    out[e.category] = (out[e.category] ?? 0) + e.amountCents;
  }
  return out;
}`,
    cases: [
      [[[], '2026-10'], {}],
      [[[E('a', 1250, 'food', '2026-10-02'), E('b', 899, 'fun', '2026-10-09'), E('c', 750, 'food', '2026-10-30'), E('d', 9999, 'food', '2026-09-30')], '2026-10'], { food: 2000, fun: 899 }],
      [[[E('a', 100, 'housing', '2026-11-01')], '2026-10'], {}],
    ],
    hints: ['Skip expenses outside the month, then add into an object.', "Use `e.spentOn.startsWith(month + '-')` (or `slice(0, 7) === month`) to keep the month, then `out[c] = (out[c] ?? 0) + e.amountCents`."],
    explanation: 'One pass groups spending by category for the chosen month. Matching `month + "-"` with `startsWith` keeps the comparison on whole month keys.',
  }),
  drill({
    slug: 'budget-status',
    title: 'Budget status',
    prompt: 'Export `budgetStatus(spentCents, budgetCents)`. If the budget is missing or not positive, return `{ percent: null, state: "none" }`. Otherwise `percent` is `Math.floor(spent * 100 / budget)` (multiply first), and `state` is `"over"` when spent is greater than the budget, `"warning"` when the percent is at least 80, and `"ok"` otherwise.',
    fn: 'budgetStatus',
    starter: S('budgetStatus(spentCents, budgetCents)'),
    solution: BUDGET_STATUS,
    cases: [
      [[29, 100], { percent: 29, state: 'ok' }],
      [[32000, 40000], { percent: 80, state: 'warning' }],
      [[31999, 40000], { percent: 79, state: 'ok' }],
      [[10000, 10000], { percent: 100, state: 'warning' }],
      [[5001, 5000], { percent: 100, state: 'over' }],
      [[100, 0], { percent: null, state: 'none' }],
      [[100, undefined], { percent: null, state: 'none' }],
    ],
    hints: ['Guard the budget first to avoid dividing by zero.', 'Decide "over" by comparing cents.'],
    explanation: 'Multiplying first keeps the percent exact before the floor. Comparing cents for "over" catches overspends too small to show in a whole percent, and the guard handles categories without a budget.',
  }),
  parsonsEx({
    slug: 'parsons-budget-rows',
    title: 'Build budget rows',
    prompt: 'Arrange `budgetRows` so each budgeted category gets a row, sorted by percent used, highest first.',
    lines: [
      'function budgetRows(budgets, spent) {',
      '  const rows = Object.entries(budgets).map(([category, budgetCents]) => {',
      '    const spentCents = spent[category] ?? 0;',
      '    return { category, budgetCents, spentCents, ...budgetStatus(spentCents, budgetCents) };',
      '  });',
      '  return rows.sort((a, b) => b.percent - a.percent || a.category.localeCompare(b.category));',
      '}',
    ],
    distractors: ['    const spentCents = spent[category] || null;'],
    hints: ['The row needs `spentCents` before it can compute the status.'],
    explanation: 'Each budget entry becomes a row with its spending (defaulting to 0) and its status, and the rows are sorted with a category tiebreak. The distractor defaults to `null`, which would make the percent math produce 0 by accident and the remaining amount wrong.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'budget-rows',
    title: 'Budget rows',
    prompt: 'Export `budgetRows(budgets, spent)` (include `budgetStatus`). `budgets` maps category → budget cents (all positive) and `spent` maps category → spent cents. Return one row per budgeted category: `{ category, budgetCents, spentCents, remainingCents, percent, state }` (`spentCents` defaults to 0; `remainingCents` may be negative). Sort by `percent` descending, then by category.',
    fn: 'budgetRows',
    starter: S('budgetRows(budgets, spent)'),
    solution: `${BUDGET_STATUS}

export function budgetRows(budgets, spent) {
  return Object.entries(budgets)
    .map(([category, budgetCents]) => {
      const spentCents = spent[category] ?? 0;
      return { category, budgetCents, spentCents, remainingCents: budgetCents - spentCents, ...budgetStatus(spentCents, budgetCents) };
    })
    .sort((a, b) => b.percent - a.percent || (a.category < b.category ? -1 : 1));
}`,
    cases: [
      [[{ food: 40000, fun: 10000 }, { food: 32000, fun: 10500 }], [
        { category: 'fun', budgetCents: 10000, spentCents: 10500, remainingCents: -500, percent: 105, state: 'over' },
        { category: 'food', budgetCents: 40000, spentCents: 32000, remainingCents: 8000, percent: 80, state: 'warning' },
      ]],
      [[{ transport: 5000, food: 5000, housing: 90000 }, { food: 1000, transport: 1000 }], [
        { category: 'food', budgetCents: 5000, spentCents: 1000, remainingCents: 4000, percent: 20, state: 'ok' },
        { category: 'transport', budgetCents: 5000, spentCents: 1000, remainingCents: 4000, percent: 20, state: 'ok' },
        { category: 'housing', budgetCents: 90000, spentCents: 0, remainingCents: 90000, percent: 0, state: 'ok' },
      ]],
      [[{"other":5000,"food":5000,"fun":20000},{"food":2500}], [{"category":"food","budgetCents":5000,"spentCents":2500,"remainingCents":2500,"percent":50,"state":"ok"},{"category":"fun","budgetCents":20000,"spentCents":0,"remainingCents":20000,"percent":0,"state":"ok"},{"category":"other","budgetCents":5000,"spentCents":0,"remainingCents":5000,"percent":0,"state":"ok"}]],
    ],
    hints: ['Map over `Object.entries(budgets)`, then sort with a tiebreak.', "`spentCents = spent[c] ?? 0`; `percent` and `state` come from `budgetStatus`. Sort by `b.percent - a.percent`, then compare category names."],
    explanation: 'Rows are derived from two plain maps. Sorting by percent puts the budgets that need attention at the top, and the category tiebreak keeps the order stable when two budgets are equally used.',
    skills: ['data-transformation'],
  }),
  spotEx({
    slug: 'spot-at-limit-over',
    title: 'Over at exactly the limit',
    prompt: 'A user who spent exactly their $100.00 fun budget sees a red "Over budget" badge. They should see the amber "Budget used" warning. Click the faulty line.',
    code: code`
      function budgetState(spentCents, budgetCents) {
        if (budgetCents <= 0) return 'none';
        const percent = Math.floor((spentCents * 100) / budgetCents);
        if (spentCents >= budgetCents) return 'over';
        if (percent >= 80) return 'warning';
        return 'ok';
      }`,
    bugLines: [4],
    hints: ['Is spending exactly the budget "over"?'],
    explanation: 'Line 4 uses `>=`, so spending exactly the limit counts as over. Use `>`: at the limit the budget is fully used but not exceeded, which falls through to the warning on line 5.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-percent',
    title: 'Exact percent',
    prompt: 'Complete the progress-bar percent so it never suffers float error and never divides by zero.',
    template: "if (budgetCents ___ 0) return null;\nreturn Math.___((spentCents * 100) / budgetCents);",
    blanks: [['<=', '<= '], ['floor']],
    hints: ['A zero or negative budget has no meaningful percent.'],
    explanation: 'The guard rejects budgets of zero or less. Multiplying first keeps the numerator an integer, and `Math.floor` turns the one division into a whole percent that never overstates progress.',
  }),
  drill({
    slug: 'merge-categories',
    title: 'Merge two categories',
    prompt: 'Export `mergeCategory(data, from, to)` where `data` is `{ expenses, budgets }`. Return a new object in which every expense in category `from` is moved to `to` (other expenses keep their identity), and `budgets[to]` becomes the sum of both budgets (missing counts as 0) with `budgets[from]` removed. If `from === to`, return `data` unchanged.',
    fn: 'mergeCategory',
    starter: S('mergeCategory(data, from, to)'),
    solution: `export function mergeCategory(data, from, to) {
  if (from === to) return data;
  const expenses = data.expenses.map((e) => (e.category === from ? { ...e, category: to } : e));
  const { [from]: moved = 0, ...rest } = data.budgets;
  const budgets = { ...rest };
  if (moved || Object.hasOwn(data.budgets, to)) budgets[to] = (rest[to] ?? 0) + moved;
  return { expenses, budgets };
}`,
    cases: [
      [[{ expenses: [E('a', 500, 'fun', '2026-10-01'), E('b', 700, 'food', '2026-10-02')], budgets: { fun: 10000, other: 5000, food: 40000 } }, 'fun', 'other'], { expenses: [E('a', 500, 'other', '2026-10-01'), E('b', 700, 'food', '2026-10-02')], budgets: { other: 15000, food: 40000 } }],
      [[{ expenses: [E('a', 500, 'fun', '2026-10-01')], budgets: { fun: 10000 } }, 'fun', 'other'], { expenses: [E('a', 500, 'other', '2026-10-01')], budgets: { other: 10000 } }],
      [[{ expenses: [E('a', 500, 'fun', '2026-10-01')], budgets: {} }, 'fun', 'food'], { expenses: [E('a', 500, 'food', '2026-10-01')], budgets: {} }],
    ],
    hints: ['`map` with a spread changes only the matching expenses.', 'Rest destructuring removes the old budget key.'],
    explanation: 'Merging touches two collections at once, and both updates are immutable: changed expenses are copied, untouched ones are reused, and the budget map is rebuilt without the old key. Adding the budgets keeps the user\'s total monthly plan the same.',
    skills: ['immutability'],
  }),
  drill({
    slug: 'daily-allowance',
    title: 'Daily allowance',
    prompt: 'Export `dailyAllowance(budgetCents, spentCents, today)` where `today` is `YYYY-MM-DD`. Return the remaining budget divided by the days left in the month **including today**, floored to whole cents. If nothing remains, return 0. Use `Date.UTC(year, month, 0)` to find the month length.',
    fn: 'dailyAllowance',
    starter: S('dailyAllowance(budgetCents, spentCents, today)'),
    solution: `export function dailyAllowance(budgetCents, spentCents, today) {
  const [y, m, d] = today.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const daysLeft = lastDay - d + 1;
  const remaining = budgetCents - spentCents;
  return remaining <= 0 ? 0 : Math.floor(remaining / daysLeft);
}`,
    cases: [
      [[40000, 30000, '2026-10-22'], 1000],
      [[40000, 30000, '2026-10-31'], 10000],
      [[10000, 0, '2026-02-01'], 357],
      [[10000, 0, '2024-02-01'], 344],
      [[5000, 6000, '2026-10-10'], 0],
      [[100, 0, '2026-04-01'], 3],
    ],
    hints: ['Day 0 of the next month is the last day of this month.', 'Count today as one of the days left.'],
    explanation: '`Date.UTC(y, m, 0)` uses JavaScript\'s month rollover: month `m` is the next month in zero-based terms, and day 0 steps back to the last day of the current one, which handles leap years for free. Flooring makes sure following the advice never exceeds the budget.',
    skills: ['date-math'],
  }),
  ...budgetsExtras,
  drill({
    slug: 'rollover',
    title: 'Challenge: budget rollover',
    difficulty: 3,
    prompt: `Some categories roll unspent money into next month. Export \`applyRollover(budgets, prevSpent)\`. \`budgets\` maps category → \`{ limitCents, rollover }\` and \`prevSpent\` maps category → cents spent last month (missing means 0). Return category → next month's effective budget in cents:

- \`rollover: false\`: the effective budget is \`limitCents\`.
- \`rollover: true\` and under budget last month: add the unspent amount, but carry at most \`limitCents\` (so the effective budget is never more than twice the limit).
- \`rollover: true\` and over budget last month: subtract the overspend, but never go below 0.`,
    fn: 'applyRollover',
    starter: S('applyRollover(budgets, prevSpent)'),
    solution: `export function applyRollover(budgets, prevSpent) {
  const out = {};
  for (const [category, { limitCents, rollover }] of Object.entries(budgets)) {
    if (!rollover) { out[category] = limitCents; continue; }
    const left = limitCents - (prevSpent[category] ?? 0);
    out[category] = left >= 0 ? limitCents + Math.min(left, limitCents) : Math.max(0, limitCents + left);
  }
  return out;
}`,
    cases: [
      [[{ food: { limitCents: 40000, rollover: true } }, { food: 35000 }], { food: 45000 }],
      [[{ food: { limitCents: 40000, rollover: true } }, {}], { food: 80000 }],
      [[{ fun: { limitCents: 10000, rollover: true } }, { fun: 12500 }], { fun: 7500 }],
      [[{ fun: { limitCents: 10000, rollover: true } }, { fun: 25000 }], { fun: 0 }],
      [[{ housing: { limitCents: 90000, rollover: false }, food: { limitCents: 40000, rollover: true } }, { housing: 10000, food: 40000 }], { housing: 90000, food: 40000 }],
    ],
    hints: ['Compute `left = limit - spent` first; its sign decides which rule applies.', 'Cap the carry with `Math.min` and the floor with `Math.max`.'],
    explanation: 'Rollover rewards saving and makes overspending cost next month, but both directions are bounded: the carry cap stops a year of savings from producing a meaningless budget, and the floor stops a single splurge from producing a negative one. All of it is integer arithmetic on cents.',
  }),
  drill({
    slug: 'budget-alerts',
    title: 'Which budgets just crossed a line?',
    prompt: 'After a new expense, the app shows a toast only when a budget gets worse. Export `newAlerts(budgets, spentBefore, spentAfter)` (include `budgetStatus`). For each budgeted category (sorted by name), compare the state before and after using the order `ok` < `warning` < `over`. Return `[{ category, state }]` for categories whose state moved up, with the new state.',
    fn: 'newAlerts',
    starter: S('newAlerts(budgets, spentBefore, spentAfter)'),
    solution: `${BUDGET_STATUS}

const RANK = { none: 0, ok: 0, warning: 1, over: 2 };

export function newAlerts(budgets, spentBefore, spentAfter) {
  const out = [];
  for (const category of Object.keys(budgets).sort()) {
    const before = budgetStatus(spentBefore[category] ?? 0, budgets[category]).state;
    const after = budgetStatus(spentAfter[category] ?? 0, budgets[category]).state;
    if (RANK[after] > RANK[before]) out.push({ category, state: after });
  }
  return out;
}`,
    cases: [
      [[{ food: 40000 }, { food: 30000 }, { food: 32000 }], [{ category: 'food', state: 'warning' }]],
      [[{ food: 40000 }, { food: 33000 }, { food: 34000 }], []],
      [[{ fun: 10000, food: 40000 }, { fun: 1000, food: 39000 }, { fun: 10001, food: 40001 }], [{ category: 'food', state: 'over' }, { category: 'fun', state: 'over' }]],
      [[{ fun: 10000 }, {}, {}], []],
    ],
    hints: ['Rank the states so "moved up" is a numeric comparison.', "Use a rank table `{ ok: 0, warning: 1, over: 2 }` and report a category only when the rank after is greater than the rank before."],
    explanation: 'Alerting on transitions, not on states, keeps the app from repeating the same warning after every coffee. Reusing `budgetStatus` means the toast and the progress bar always agree about thresholds.',
    reviewOf: ref(M, 'budgets', 'rollover'),
  }),
]);

// ---------- Lesson 2: reports ----------

const reports = lesson('reports', 'Monthly Reports and Chart Data', `
## Charts want tidy series

A chart library draws whatever data you give it. If October has no expenses and you pass \`[{ month: '2026-09', ... }, { month: '2026-11', ... }]\`, the line simply skips October and the chart lies. Report code is about shaping data so the picture is honest:

- **Fill gaps**: every month in the range gets a point, with 0 when nothing was spent.
- **Bound the categories**: a pie with 14 slivers is unreadable. Show the top few and group the rest as "everything else".
- **Make shares add up**: rounding 33.3%, 33.3% and 33.3% gives 99%. Use the largest remainder method so the labels add up to 100.

### Worked example: a filled monthly series

\`\`\`js
function monthlySeries(expenses, from, to) {
  const totals = new Map(monthRange(from, to).map((m) => [m, 0]));
  for (const e of expenses) {
    const month = e.spentOn.slice(0, 7);
    if (totals.has(month)) totals.set(month, totals.get(month) + e.amountCents);
  }
  return [...totals].map(([month, totalCents]) => ({ month, totalCents }));
}
\`\`\`

Line 2 creates one entry per month in the range, each starting at 0, in order. Line 4 takes the month key straight from the ISO date string: \`'2026-10-16'.slice(0, 7)\` is \`'2026-10'\`. No \`Date\` object is involved, so there is no time zone to get wrong. Line 5 ignores expenses outside the range. Line 7 turns the map back into an array in month order, because a \`Map\` iterates in insertion order.

For \`from = '2026-09'\` and \`to = '2026-11'\` with expenses only in September and November, the result has three points, and October's is \`0\`.

### Month keys

\`monthRange('2026-11', '2027-02')\` must cross the year: \`['2026-11', '2026-12', '2027-01', '2027-02']\`. Doing the arithmetic on numbers and padding the month avoids \`'2026-13'\`.

### Common mistakes

- Building month keys from \`getMonth()\`, which is zero-based and local-time.
- Forgetting empty months, so a chart connects September directly to November.
- Rounding each share independently so the pie labels add up to 99% or 101%.
- Exporting CSV without quoting notes that contain commas, or without guarding against spreadsheet formulas.
`, [
  outputEx({
    slug: 'output-share-rounding',
    prompt: 'Predict exactly what this prints.',
    code: code`
      const totals = [1000, 1000, 1000];
      const sum = totals.reduce((a, b) => a + b, 0);
      const rounded = totals.map((t) => Math.round((t * 100) / sum));
      console.log(rounded.join(' '));
      console.log(rounded.reduce((a, b) => a + b, 0));
      console.log('2026-10-16'.slice(0, 7));
    `,
    hints: ['Each share is 33.33...%.'],
    explanation: 'Each share rounds to 33 on its own, so the labels add up to 99%. The largest remainder method fixes this by giving the missing point to the share with the biggest fraction. The last line shows the safe way to get a month key from an ISO date.',
  }),
  stepsEx({
    slug: 'worked-month-series',
    title: 'Fill a gap in the series',
    prompt: 'Goal: build `monthlySeries(expenses, "2026-09", "2026-11")` for two expenses: `1500` cents on `2026-09-12` and `2500` on `2026-11-03`. Predict each step.',
    steps: [
      { text: 'First, `monthRange("2026-09", "2026-11")` creates the keys, and each starts at 0.',
        question: 'How many entries does the map start with?', options: ['3', '2', '0'], answer: 0 },
      { text: 'Three: `2026-09`, `2026-10` and `2026-11`, all 0. Now loop over expenses. The first has month key `"2026-09-12".slice(0, 7)`.',
        question: 'What is the map after both expenses?', options: ['`09 → 1500, 10 → 0, 11 → 2500`', '`09 → 1500, 11 → 2500`', '`09 → 4000, 10 → 0, 11 → 0`'], answer: 0 },
      { text: 'Each expense adds to its own month, and October stays at 0. Finally the map becomes an array.',
        question: 'Why is the output in month order without sorting?', options: ['A Map iterates in insertion order, and the keys were inserted in order', 'Map keys are always sorted alphabetically, so the months come out in order', 'Expenses were already sorted by date'], answer: 0 },
      { text: 'Result: `[{ month: "2026-09", totalCents: 1500 }, { month: "2026-10", totalCents: 0 }, { month: "2026-11", totalCents: 2500 }]`. The chart now drops to zero in October instead of drawing a misleading straight line.' },
    ],
    hints: ['Pre-filling the map is what creates the zero.'],
    explanation: 'Seeding every month with 0 before adding expenses guarantees one point per month in order. Taking the month key by slicing the ISO string avoids any time zone conversion.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'month-range',
    title: 'Month keys in a range',
    prompt: 'Export `monthRange(from, to)` returning every `YYYY-MM` key from `from` to `to` inclusive, crossing year boundaries. Return `[]` if `from` is after `to`.',
    fn: 'monthRange',
    starter: S('monthRange(from, to)'),
    solution: MONTH_RANGE,
    cases: [
      [['2026-09', '2026-11'], ['2026-09', '2026-10', '2026-11']],
      [['2026-11', '2027-02'], ['2026-11', '2026-12', '2027-01', '2027-02']],
      [['2026-10', '2026-10'], ['2026-10']],
      [['2026-10', '2026-09'], []],
    ],
    hints: ['Work with numeric year and month, and wrap month 13 to 1 of the next year.', 'Pad the month to two digits.'],
    explanation: 'Doing the arithmetic on numbers avoids string tricks, and padding keeps keys sortable as text. Because the loop condition compares year first and then month, a reversed range simply produces nothing.',
    skills: ['date-math'],
  }),
  drill({
    slug: 'monthly-series',
    title: 'Monthly totals with gaps filled',
    prompt: 'Export `monthlySeries(expenses, from, to)` (include `monthRange`). Return `[{ month, totalCents }]` for every month in the range, in order, with 0 for months without spending. Ignore expenses outside the range.',
    fn: 'monthlySeries',
    starter: S('monthlySeries(expenses, from, to)'),
    solution: `${MONTH_RANGE}

export function monthlySeries(expenses, from, to) {
  const totals = new Map(monthRange(from, to).map((m) => [m, 0]));
  for (const e of expenses) {
    const month = e.spentOn.slice(0, 7);
    if (totals.has(month)) totals.set(month, totals.get(month) + e.amountCents);
  }
  return [...totals].map(([month, totalCents]) => ({ month, totalCents }));
}`,
    cases: [
      [[[E('a', 1500, 'food', '2026-09-12'), E('b', 2500, 'fun', '2026-11-03')], '2026-09', '2026-11'], [{ month: '2026-09', totalCents: 1500 }, { month: '2026-10', totalCents: 0 }, { month: '2026-11', totalCents: 2500 }]],
      [[[E('a', 100, 'food', '2026-12-31'), E('b', 200, 'food', '2027-01-01'), E('c', 300, 'food', '2027-01-15'), E('d', 999, 'food', '2027-02-01')], '2026-12', '2027-01'], [{ month: '2026-12', totalCents: 100 }, { month: '2027-01', totalCents: 500 }]],
      [[[], '2026-10', '2026-10'], [{ month: '2026-10', totalCents: 0 }]],
    ],
    hints: ['Seed a `Map` with every month at 0 first.', "Seed the Map from `monthRange(from, to)`, add each expense whose `spentOn.slice(0, 7)` is a key, then map the entries to `{ month, totalCents }`."],
    explanation: 'The series has exactly one point per month, which is what a chart needs to draw time honestly. Slicing the ISO string gives the month key with no `Date` object and no time zone.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-top-n',
    title: 'Top categories plus the rest',
    prompt: 'Arrange `topCategories(rows, n)` so the pie shows the `n` biggest categories and one slice for everything else.',
    lines: [
      'function topCategories(rows, n) {',
      '  const sorted = [...rows].sort((a, b) => b.totalCents - a.totalCents);',
      '  const top = sorted.slice(0, n);',
      '  const restCents = sorted.slice(n).reduce((s, r) => s + r.totalCents, 0);',
      "  return restCents > 0 ? [...top, { category: 'everything else', totalCents: restCents }] : top;",
      '}',
    ],
    distractors: ['  const sorted = rows.sort((a, b) => b.totalCents - a.totalCents);'],
    hints: ['Sort a copy before slicing.'],
    explanation: 'Copy and sort, take the top `n`, sum the remainder, and add a single extra slice only when it is non-zero. The distractor sorts `rows` in place, reordering the caller\'s array as a side effect.',
    skills: ['data-transformation', 'immutability'],
  }),
  drill({
    slug: 'top-categories',
    title: 'Top N categories',
    prompt: 'Export `topCategories(totals, n)` where `totals` maps category → cents. Return the `n` largest as `[{ category, totalCents }]` (ties broken by category name), followed by `{ category: "everything else", totalCents }` summing the rest, but only when that sum is greater than 0. Skip categories with a total of 0 entirely.',
    fn: 'topCategories',
    starter: S('topCategories(totals, n)'),
    solution: `export function topCategories(totals, n) {
  const rows = Object.entries(totals)
    .filter(([, c]) => c > 0)
    .map(([category, totalCents]) => ({ category, totalCents }))
    .sort((a, b) => b.totalCents - a.totalCents || (a.category < b.category ? -1 : 1));
  const top = rows.slice(0, n);
  const rest = rows.slice(n).reduce((s, r) => s + r.totalCents, 0);
  return rest > 0 ? [...top, { category: 'everything else', totalCents: rest }] : top;
}`,
    cases: [
      [[{ food: 30000, fun: 5000, housing: 90000, transport: 4000, other: 1000 }, 2], [{ category: 'housing', totalCents: 90000 }, { category: 'food', totalCents: 30000 }, { category: 'everything else', totalCents: 10000 }]],
      [[{ food: 100, fun: 100, other: 50 }, 3], [{ category: 'food', totalCents: 100 }, { category: 'fun', totalCents: 100 }, { category: 'other', totalCents: 50 }]],
      [[{ food: 100, fun: 0, other: 0 }, 1], [{ category: 'food', totalCents: 100 }]],
      [[{}, 3], []],
    ],
    hints: ['Filter zeros, sort with a tiebreak, then slice.', "Sort the non-zero entries by `b.totalCents - a.totalCents`, then by name; take `slice(0, n)` and sum the rest for `everything else`."],
    explanation: 'Grouping the long tail into one slice keeps a pie readable while the total still adds up. The name tiebreak makes the order deterministic, and dropping zero slices avoids invisible wedges with labels.',
    skills: ['data-transformation'],
  }),
  spotEx({
    slug: 'spot-month-off-by-one',
    title: 'October shows up as September',
    prompt: 'In the monthly report, every expense appears one month early: an expense on `2026-10-16` is counted under `2026-09`. Click the faulty line.',
    code: code`
      function monthKey(spentOn) {
        const d = new Date(spentOn + 'T00:00:00Z');
        const year = d.getUTCFullYear();
        const month = String(d.getUTCMonth()).padStart(2, '0');
        return year + '-' + month;
      }`,
    bugLines: [4],
    hints: ['What does `getUTCMonth()` return for October?'],
    explanation: 'Line 4 uses `getUTCMonth()`, which is zero-based: October is 9. It needs `getUTCMonth() + 1`. Simpler still, skip the `Date` and use `spentOn.slice(0, 7)`, since the ISO string already contains the month key.',
    skills: ['debugging', 'date-math'],
  }),
  fillEx({
    slug: 'fill-share-percent',
    title: 'Shares that add up to 100',
    prompt: 'Complete the largest remainder step: give the leftover percentage points to the shares with the biggest fractional parts.',
    template: "const exact = totals.map((t) => (t * 100) / sum);\nconst pct = exact.map(Math.floor);\nlet left = 100 - pct.reduce((a, b) => a + b, 0);\nconst order = exact.map((x, i) => i).sort((a, b) => (exact[b] % 1) ___ (exact[a] % 1) || a - b);\nfor (const i of order.slice(0, ___)) pct[i] += 1;",
    blanks: [['-'], ['left']],
    hints: ['Sort descending by fractional part.', 'Hand out exactly the missing points.'],
    explanation: '`exact[b] % 1 - exact[a] % 1` sorts indices by fractional part, biggest first, with the index as a tiebreak. Exactly `left` shares receive one extra point, so the percentages always total 100.',
  }),
  drill({
    slug: 'percent-shares',
    title: 'Pie percentages',
    prompt: 'Export `percentShares(rows)` where `rows` is `[{ category, totalCents }]`. Return `[{ category, percent }]` in the same order with whole-number percents that add up to exactly 100, using the largest remainder method (ties to the earlier row). If the sum is 0, every percent is 0.',
    fn: 'percentShares',
    starter: S('percentShares(rows)'),
    solution: `export function percentShares(rows) {
  const sum = rows.reduce((s, r) => s + r.totalCents, 0);
  if (sum === 0) return rows.map((r) => ({ category: r.category, percent: 0 }));
  const exact = rows.map((r) => (r.totalCents * 100) / sum);
  const pct = exact.map(Math.floor);
  let left = 100 - pct.reduce((a, b) => a + b, 0);
  const order = exact.map((_, i) => i).sort((a, b) => (exact[b] % 1) - (exact[a] % 1) || a - b);
  for (const i of order.slice(0, left)) pct[i] += 1;
  return rows.map((r, i) => ({ category: r.category, percent: pct[i] }));
}`,
    cases: [
      [[[{ category: 'food', totalCents: 1000 }, { category: 'fun', totalCents: 1000 }, { category: 'other', totalCents: 1000 }]], [{ category: 'food', percent: 34 }, { category: 'fun', percent: 33 }, { category: 'other', percent: 33 }]],
      [[[{ category: 'housing', totalCents: 90000 }, { category: 'food', totalCents: 30000 }]], [{ category: 'housing', percent: 75 }, { category: 'food', percent: 25 }]],
      [[[{ category: 'a', totalCents: 1 }, { category: 'b', totalCents: 2 }, { category: 'c', totalCents: 997 }]], [{ category: 'a', percent: 0 }, { category: 'b', percent: 0 }, { category: 'c', percent: 100 }]],
      [[[{ category: 'a', totalCents: 0 }]], [{ category: 'a', percent: 0 }]],
    ],
    hints: ['Floor every exact share, then count how many points are missing.', 'Give them out by largest fractional part.'],
    explanation: 'This is the same largest remainder method used to split cents, applied to percentage points. Labels that add up to exactly 100 avoid confused questions about the missing percent.',
  }),
  drill({
    slug: 'month-over-month',
    title: 'Month-over-month change',
    prompt: 'Export `monthOverMonth(prevCents, curCents)` returning `{ deltaCents, percent, direction }`. `deltaCents` is `cur - prev`. `percent` is `Math.round(delta * 100 / prev)`, or `null` when `prev` is 0. `direction` is `"up"`, `"down"` or `"flat"`. Avoid `-0` in `percent`.',
    fn: 'monthOverMonth',
    starter: S('monthOverMonth(prevCents, curCents)'),
    solution: `export function monthOverMonth(prevCents, curCents) {
  const deltaCents = curCents - prevCents;
  const percent = prevCents === 0 ? null : Math.round((deltaCents * 100) / prevCents) + 0;
  const direction = deltaCents > 0 ? 'up' : deltaCents < 0 ? 'down' : 'flat';
  return { deltaCents, percent, direction };
}`,
    cases: [
      [[40000, 50000], { deltaCents: 10000, percent: 25, direction: 'up' }],
      [[30000, 20000], { deltaCents: -10000, percent: -33, direction: 'down' }],
      [[0, 1500], { deltaCents: 1500, percent: null, direction: 'up' }],
      [[1000, 1000], { deltaCents: 0, percent: 0, direction: 'flat' }],
      [[10000, 9999], { deltaCents: -1, percent: 0, direction: 'down' }],
    ],
    hints: ['A change from zero has no meaningful percentage.', 'Adding 0 turns `-0` into `0`.'],
    explanation: 'Returning `null` for a zero baseline lets the UI say "new this month" instead of showing infinity. The direction comes from the exact cents, so a one-cent drop still reads as "down" even though the rounded percent is 0.',
  }),
  ...reportsExtras,
  tested({
    slug: 'csv-export',
    title: 'Challenge: CSV export',
    difficulty: 3,
    fn: 'toCsv',
    prompt: `Export \`toCsv(expenses)\` (include \`centsToInput\`) that produces a spreadsheet-safe CSV:

- First line: \`date,category,note,amount\`.
- One line per expense, sorted by \`spentOn\` ascending, then \`id\` ascending.
- \`amount\` is plain decimal text from \`centsToInput\` (\`1250\` → \`12.50\`).
- \`note\`: if it starts with \`=\`, \`+\`, \`-\` or \`@\`, prefix it with a single quote \`'\` so spreadsheets do not run it as a formula. Then, if it contains a comma, a double quote, \`\\r\` or \`\\n\`, wrap it in double quotes and double any inner double quotes.
- Join lines with \`\\r\\n\`, with no trailing line break.`,
    starter: S('toCsv(expenses)'),
    solution: `${CENTS_TO_INPUT}

function csvNote(note) {
  let s = /^[=+\\-@]/.test(note) ? "'" + note : note;
  if (/[",\\r\\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function toCsv(expenses) {
  const rows = [...expenses].sort((a, b) => (a.spentOn < b.spentOn ? -1 : a.spentOn > b.spentOn ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const lines = ['date,category,note,amount'];
  for (const e of rows) lines.push([e.spentOn, e.category, csvNote(e.note), centsToInput(e.amountCents)].join(','));
  return lines.join('\\r\\n');
}`,
    pre: `const ex = (id, c, cat, day, note) => ({ id, amountCents: c, currency: 'USD', category: cat, note, spentOn: day, version: 1 });`,
    tests: [
      ['header only for no expenses', `assert.equal(mod.toCsv([]), 'date,category,note,amount');`],
      ['sorted rows with plain amounts', `const csv = mod.toCsv([ex('b', 899, 'fun', '2026-10-09', 'Movie'), ex('a', 1250, 'food', '2026-10-02', 'Lunch'), ex('c', 5, 'food', '2026-10-09', '')]); assert.equal(csv, ['date,category,note,amount', '2026-10-02,food,Lunch,12.50', '2026-10-09,fun,Movie,8.99', '2026-10-09,food,,0.05'].join('\\r\\n'));`],
      ['quotes commas, quotes and newlines', `const csv = mod.toCsv([ex('a', 100, 'food', '2026-10-01', 'Tea, cake'), ex('b', 200, 'food', '2026-10-02', 'The "good" one'), ex('c', 300, 'food', '2026-10-03', 'line1\\nline2')]); assert.deepStrictEqual(csv.split('\\r\\n').slice(1), ['2026-10-01,food,"Tea, cake",1.00', '2026-10-02,food,"The ""good"" one",2.00', '2026-10-03,food,"line1\\nline2",3.00']);`],
      ['guards formulas', `const csv = mod.toCsv([ex('a', 100, 'other', '2026-10-01', '=HYPERLINK("x")'), ex('b', 100, 'other', '2026-10-02', '@SUM(A1)'), ex('c', 100, 'other', '2026-10-03', '-5 refund'), ex('d', 100, 'other', '2026-10-04', 'a=b')]); assert.deepStrictEqual(csv.split('\\r\\n').slice(1).map((l) => l.split(',')[2]), ['"\\'=HYPERLINK(""x"")"', "'@SUM(A1)", "'-5 refund", 'a=b']);`],
      ['does not reorder the input', `const list = [ex('b', 1, 'fun', '2026-10-09', ''), ex('a', 1, 'fun', '2026-10-02', '')]; mod.toCsv(list); assert.deepStrictEqual(list.map((e) => e.id), ['b', 'a']);`],
    ],
    hints: ['Sort a copy, never the input.', 'Apply the formula guard first, then the quoting rule.', 'In a regex character class, escape the `-` or put it last.'],
    explanation: 'CSV looks trivial until a note contains a comma or a quote. Quoting per RFC 4180 keeps columns aligned, and the leading-quote guard stops a note like `=HYPERLINK(...)` from becoming a live formula when someone opens the export in a spreadsheet, a real injection risk for exported user data.',
    skills: ['injection-defense', 'data-transformation'],
  }),
  drill({
    slug: 'pivot-table',
    title: 'Category by month pivot',
    prompt: 'Export `pivot(expenses, months)` where `months` is a list of `YYYY-MM` keys. Return one row per category that has spending in those months, sorted by category: `{ category, cells, totalCents }` where `cells[i]` is the cents for `months[i]`. Append a final row `{ category: "total", cells, totalCents }` with column sums. Ignore expenses outside `months`.',
    fn: 'pivot',
    starter: S('pivot(expenses, months)'),
    solution: `export function pivot(expenses, months) {
  const index = new Map(months.map((m, i) => [m, i]));
  const rows = new Map();
  for (const e of expenses) {
    const col = index.get(e.spentOn.slice(0, 7));
    if (col === undefined) continue;
    if (!rows.has(e.category)) rows.set(e.category, months.map(() => 0));
    rows.get(e.category)[col] += e.amountCents;
  }
  const out = [...rows.keys()].sort().map((category) => {
    const cells = rows.get(category);
    return { category, cells, totalCents: cells.reduce((s, c) => s + c, 0) };
  });
  const totals = months.map((_, i) => out.reduce((s, r) => s + r.cells[i], 0));
  out.push({ category: 'total', cells: totals, totalCents: totals.reduce((s, c) => s + c, 0) });
  return out;
}`,
    cases: [
      [[[E('a', 1000, 'food', '2026-09-03'), E('b', 500, 'fun', '2026-10-09'), E('c', 250, 'food', '2026-10-30'), E('d', 9999, 'food', '2026-08-01')], ['2026-09', '2026-10']], [
        { category: 'food', cells: [1000, 250], totalCents: 1250 },
        { category: 'fun', cells: [0, 500], totalCents: 500 },
        { category: 'total', cells: [1000, 750], totalCents: 1750 },
      ]],
      [[[], ['2026-10']], [{ category: 'total', cells: [0], totalCents: 0 }]],
      [[[{"id":"a","amountCents":300,"currency":"USD","category":"other","note":"","spentOn":"2026-12-31","version":1},{"id":"b","amountCents":200,"currency":"USD","category":"food","note":"","spentOn":"2026-11-01","version":1},{"id":"c","amountCents":100,"currency":"USD","category":"food","note":"","spentOn":"2026-11-30","version":1}],["2026-12","2026-11"]], [{"category":"food","cells":[0,300],"totalCents":300},{"category":"other","cells":[300,0],"totalCents":300},{"category":"total","cells":[300,300],"totalCents":600}]],
    ],
    hints: ['Map each month key to its column index first.', 'Create a zero-filled row the first time a category appears.'],
    explanation: 'A pivot is grouping on two keys at once. Pre-indexing the month columns makes each expense a single addition, and the totals row is computed from the rows themselves so it always matches them.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'reports', 'csv-export'),
  }),
]);

export default module_(M, 'Budgets & Reports', [budgets, reports]);
