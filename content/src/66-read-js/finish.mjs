import { retrieve } from '../_lib.mjs';
import { huntFix } from '../_reading.mjs';
import { TEST_ITEMS, huntTests } from './tests.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

// Wave 15 (c19b): the reinforcement layer of Reading JavaScript, applied to each built lesson in one place.
//   1. owner-rule retrievals: the listed exercises are wrapped in retrieve(<ideaId>) and moved to the front;
//   2. the "now fix it" twin of one hunt (huntFix, real Node, with the sibling hunts as regression tests);
//   3. "write the failing test" items (tests.mjs);
//   4. the lesson's core explain-back (explain-backs.mjs).

const TWINS = {
  'crud-logic/list-endpoints': ['spot-assignee-zero', {
    slug: 'fix-assignee-zero', title: 'Fix: the triage bot\'s filter shows everything', exports: ['parseQuery', 'listTasks'],
    extraTests: [{ name: "undated tasks stay last in id order, whatever the input order", code: "const rows = [{ id: 6, title: 'b', status: 'open', assignee: 1, due: null, priority: 1 }, { id: 1, title: 'a', status: 'open', assignee: 1, due: '2026-03-02', priority: 1 }, { id: 3, title: 'c', status: 'open', assignee: 1, due: null, priority: 1 }];\nassert.deepStrictEqual(mod.listTasks(rows, {}).items, [1, 3, 6]);" }],
    prompt: 'This is the list module from the hunt "The triage bot\'s filter shows everything" (it exports `parseQuery` and `listTasks`). Fix the assignee filter so `?assignee=0` returns only tasks assigned to user 0, while a missing `assignee` still means "no filter". The other hunts\' scenarios run as regression tests, so change nothing else.',
    hints: ['`parseQuery` already turns "absent" into `null`. What should the filter compare with?'],
    explanation: 'The filter must ask exactly the question `parseQuery` encoded: "is there a filter?" is `p.assignee === null`, not `!p.assignee`. The regression tests replay the other five hunts\' drivers, so a fix that, say, also changed the sort or the paging fails even though the triage bot is happy.',
  }],
  'crud-logic/validation': ['spot-nan-range', {
    slug: 'fix-nan-range', title: 'Fix: orders with NaN seats', exports: ['validateSignup'],
    extraTests: [{ name: "the limits themselves are valid, one past them is not", code: "const GOOD = { username: 'ada_l', email: 'ada@x.io', age: '120', seats: '1', password: '0123456789', confirm: '0123456789' };\nassert.equal(mod.validateSignup(GOOD).ok, true);\nassert.equal(mod.validateSignup({ ...GOOD, seats: '50' }).ok, true);\nassert.deepStrictEqual(mod.validateSignup({ ...GOOD, seats: '0' }).errors, { seats: '1 to 50 seats' });\nassert.deepStrictEqual(mod.validateSignup({ ...GOOD, seats: '51' }).errors, { seats: '1 to 50 seats' });\nassert.deepStrictEqual(mod.validateSignup({ ...GOOD, age: '121' }).errors, { age: 'Age must be 13-120' });\nassert.deepStrictEqual(mod.validateSignup({ ...GOOD, password: '012345678', confirm: '012345678' }).errors, { password: 'At least 10 characters' });" }],
    prompt: 'This is the signup validator from the hunt "Orders with NaN seats" (it exports `validateSignup`). Fix the seats rule so only whole numbers from 1 to 50 pass; "two", "2.5" and "" must give the error `1 to 50 seats`. The other hunts\' scenarios run as regression tests.',
    hints: ['Evaluate `NaN < 1 || NaN > 50`. Which check is missing before the range?'],
    explanation: 'A range check alone cannot reject `NaN` (every comparison with it is false) or decimals. `Number.isInteger(seats)` first, then the range. The regression tests make sure the fix did not loosen or tighten any other field.',
  }],
  'crud-logic/money-dates': ['spot-tax-base', {
    slug: 'fix-tax-base', title: 'Fix: customers pay tax on the discount', exports: ['invoiceTotals', 'formatCents', 'addDays', 'isOverdue', 'dueSoon'],
    extraTests: [{ name: "zero cents and the last day of the window", code: "assert.equal(mod.formatCents(0), '$0.00');\nassert.equal(mod.formatCents(-1), '-$0.01');\nassert.deepStrictEqual(mod.dueSoon([{ id: 'edge', status: 'open', dueDate: '2026-03-08' }, { id: 'out', status: 'open', dueDate: '2026-03-09' }], '2026-03-01', 7), ['edge']);" }],
    prompt: 'This is the invoice module from the hunt "Customers pay tax on the discount" (it exports `invoiceTotals`, `formatCents`, `addDays`, `isOverdue` and `dueSoon`). Fix `invoiceTotals` so tax is charged on the discounted amount. Amounts stay integer cents; the other hunts\' scenarios run as regression tests.',
    hints: ['The function already computes the right base. Which line ignores it?'],
    explanation: 'Tax belongs on `taxable` (subtotal minus discount), which the function computes one line earlier and then ignores. The regression tests pin the rounding, the formatting and the date rules, so only the tax line may change.',
  }],
  'crud-auth/sessions-permissions': ['spot-admin-unscoped', {
    slug: 'fix-admin-unscoped', title: 'Fix: admins of other projects can edit our tasks', exports: ['sessionUser', 'can', 'useResetToken'],
    extraTests: [{ name: "sessions and tokens are still valid exactly at their limits", code: "const user = { id: 1 };\nassert.equal(mod.sessionUser(new Map([['t', { user, lastSeen: 0 }]]), 't', 30 * 60 * 1000), user);\nassert.deepStrictEqual(mod.useResetToken(new Map([['r', { userId: 1, expiresAt: 1000, usedAt: null }]]), 'r', 1000), { ok: true, userId: 1 });" }],
    prompt: 'This is the auth module from the hunt "Admins of other projects can edit our tasks" (it exports `sessionUser`, `can` and `useResetToken`). Fix `can` so an admin may update any task **of their own project** and no other. The other hunts\' scenarios run as regression tests.',
    hints: ['Compare the admin branch of the update rule with the general rule at the end of `can`.'],
    explanation: 'Every grant needs a scope: "admin" answers *what* the user may do, `resource.projectId === user.projectId` answers *where*. The regression tests keep the session, token and member rules exactly as they were.',
  }],
  'bug-hunt-lab/inventory-hunt': ['spot-confirm-twice', {
    slug: 'fix-confirm-twice', title: 'Fix: a double click empties the shelf', exports: ['createInventory'],
    extraTests: [{ name: "quantities, other skus and cancel still behave", code: "const inv = mod.createInventory([{ sku: 'pen', stock: 10, price: 150 }, { sku: 'ink', stock: 2, price: 450 }]);\nassert.deepStrictEqual(inv.reserve('a', [{ sku: 'pen', qty: 0 }]), { ok: false, problems: ['pen: bad quantity'] });\nconst one = inv.reserve('a', [{ sku: 'pen', qty: 1 }]);\nassert.equal(one.ok, true);\nassert.equal(inv.available('ink'), 2);\nassert.equal(inv.available('pen'), 9);\nconst r = inv.reserve('b', [{ sku: 'ink', qty: 2 }]);\nassert.equal(inv.cancel(r.id), true);\nassert.equal(inv.cancel(r.id), false);\nassert.equal(inv.available('ink'), 2);\nassert.equal(inv.confirm(one.id), true);\nassert.equal(inv.available('pen'), 9);" }],
    prompt: 'This is the inventory service from the hunt "A double click empties the shelf" (it exports `createInventory`). Fix `confirm` so only a **held** reservation can be confirmed: a second confirm returns `false` and changes nothing. The other hunts\' scenarios run as regression tests.',
    hints: ['Compare the guard at the top of `confirm` with the one at the top of `cancel`.'],
    explanation: 'A state transition needs a state guard: only `held` may become `confirmed`. The same guard makes retries and double clicks safe. The regression tests check that `available` still counts each reservation once and that the last units can still be sold.',
  }],
};

/**
 * Applies the reinforcement layer to a built lesson. `retrieves` maps exercise slugs to idea ids; `hunts` is the
 * lesson's hunt() result when it has one.
 */
export async function finishLesson(lesson, key, { retrieves = {}, hunts } = {}) {
  const wrapped = [];
  const rest = [];
  for (const ex of lesson.exercises) (retrieves[ex.id] ? wrapped : rest).push(retrieves[ex.id] ? retrieve(retrieves[ex.id], ex) : ex);
  for (const id of Object.keys(retrieves)) if (!lesson.exercises.some((ex) => ex.id === id)) throw new Error(`finishLesson ${key}: no exercise ${id}`);
  const extra = [];
  if (TWINS[key]) {
    const [slug, opts] = TWINS[key];
    extra.push(huntFix(hunts, slug, { difficulty: 2, tier: 'core', regression: true, skills: ['code-reading', 'debugging'], ...opts }));
  }
  if (hunts) extra.push(...(await huntTests(key, hunts)));
  extra.push(...(TEST_ITEMS[key] ?? []));
  if (!EXPLAIN_BACKS[key]) throw new Error(`finishLesson ${key}: no explain-back`);
  extra.push(EXPLAIN_BACKS[key]);
  lesson.exercises = [...wrapped, ...rest, ...extra];
  const ids = lesson.exercises.map((ex) => ex.id);
  if (new Set(ids).size !== ids.length) throw new Error(`finishLesson ${key}: duplicate exercise ids`);
  return lesson;
}
