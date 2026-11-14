import { code, retrieve } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';
import { huntTest } from '../_reading.mjs';

// Wave 15 (c19b): "write the failing test" items for Reading JavaScript, each wrapped in retrieve() for one of
// testing-quality's ideas. TEST_ITEMS are standalone modules (keyed by '<module>/<lesson>'); huntTests() builds the
// items whose subject is a lesson's hunt base, so their bugs are the hunts' own edits.

const SUITES = 'testing-quality/test-writing/suites-judged-by-bugs-caught';
const BOUNDARIES = 'testing-quality/test-design/test-boundaries';
const ERRORS = 'testing-quality/assertions/assert-the-error';
const skills = ['testing', 'test-design', 'code-reading'];

export const TEST_ITEMS = {
  'trace-state/references': [
    retrieve(SUITES, testEx({
      slug: 'test-immutable-updates', title: 'Write the tests: updates that copy', difficulty: 2, tier: 'core', subject: 'board.js', skills: [...skills, 'immutability'],
      implementation: code`
        export function renameTask(board, id, title) {
          return { ...board, tasks: board.tasks.map((t) => (t.id === id ? { ...t, title } : t)) };
        }

        export function sortedByDue(tasks) {
          return [...tasks].sort((a, b) => a.due.localeCompare(b.due));
        }
      `,
      bugs: [
        { name: 'edits the task in place', replace: ['(t.id === id ? { ...t, title } : t)', '(t.id === id ? Object.assign(t, { title }) : t)'] },
        { name: 'sorts the caller\'s array', replace: ['[...tasks].sort', 'tasks.sort'] },
        { name: 'copies tasks that did not change', replace: [', title } : t))', ', title } : { ...t }))'], hidden: true },
      ],
      prompt: 'Both helpers promise not to change their inputs: `renameTask` returns a new board with one task renamed and every other task object **reused as is**, and `sortedByDue` returns a sorted copy. Write tests that would catch a helper that mutates, or one that copies more than it needs. Freeze inputs (`Object.freeze`) or compare them before and after; use `assert.equal` on objects to check identity.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { renameTask, sortedByDue } from './board.js';

        const board = () => ({ name: 'Sprint', tasks: [{ id: 1, title: 'Spec', due: '2026-03-05' }, { id: 2, title: 'Ship', due: '2026-03-01' }] });

        test('renaming returns new objects and leaves the input alone', () => {
          const before = board();
          const after = renameTask(before, 1, 'Spec v2');
          assert.equal(after.tasks[0].title, 'Spec v2');
          assert.equal(before.tasks[0].title, 'Spec');
          assert.notEqual(after, before);
        });

        test('untouched tasks are the same objects', () => {
          const before = board();
          assert.equal(renameTask(before, 1, 'x').tasks[1], before.tasks[1]);
        });

        test('sorting copies the array', () => {
          const tasks = board().tasks;
          assert.deepEqual(sortedByDue(tasks).map((t) => t.id), [2, 1]);
          assert.deepEqual(tasks.map((t) => t.id), [1, 2]);
        });
      `,
      hints: ['After the call, what should the original board still say?', 'Which objects in the result should be identical (`===`) to the input?'],
      explanation: 'Immutability has two sides, and the suite checks both: the input must be unchanged (catching `Object.assign` and in-place `sort`), and unchanged parts must be **reused** (catching a helper that copies everything, which defeats memoized React rows). A test that only checks the returned values passes against all three bugs.',
    })),
  ],
  'async-order/event-loop': [
    retrieve(SUITES, testEx({
      slug: 'test-run-pool', title: 'Write the tests: a concurrency pool', difficulty: 2, tier: 'core', subject: 'pool.js', skills: [...skills, 'async-control-flow'],
      implementation: code`
        export async function runPool(jobs, limit, run) {
          const results = [];
          let next = 0;
          async function worker() {
            while (next < jobs.length) {
              const i = next++;
              results[i] = await run(jobs[i]);
            }
          }
          await Promise.all(Array.from({ length: limit }, () => worker()));
          return results;
        }
      `,
      bugs: [
        { name: 'stores results in finish order', replace: ['results[i] = await run(jobs[i]);', 'results.push(await run(jobs[i]));'] },
        { name: 'ignores the limit', replace: ['{ length: limit }', '{ length: jobs.length }'] },
        { name: 'returns before the jobs finish', replace: ['await Promise.all(', 'Promise.all('], hidden: true },
      ],
      prompt: '`runPool(jobs, limit, run)` is the worker pool from this lesson\'s worked example, with the job runner passed in. It runs at most `limit` jobs at a time and resolves to the results **in input order**. Write tests that would catch the order and the limit going wrong. Use small real delays (`await new Promise((r) => setTimeout(r, ms))`) inside `run`.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { runPool } from './pool.js';

        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

        test('results keep the input order, not the finish order', async () => {
          const jobs = [{ id: 'a', ms: 30 }, { id: 'b', ms: 5 }, { id: 'c', ms: 5 }];
          const out = await runPool(jobs, 2, async (job) => { await sleep(job.ms); return job.id; });
          assert.deepEqual(out, ['a', 'b', 'c']);
        });

        test('never more than limit jobs at once', async () => {
          let now = 0;
          let peak = 0;
          await runPool([1, 2, 3, 4, 5], 2, async () => { now++; peak = Math.max(peak, now); await sleep(5); now--; });
          assert.equal(peak, 2);
        });
      `,
      hints: ['Make the first job the slowest. In which order do the jobs finish?', 'Record how many `run` calls are in flight at the same time.'],
      explanation: 'The first test only catches the ordering bug because the first job is the **slowest**: with equal delays, finish order and input order agree and the bug hides. The second test measures the one number the limit promises (the peak of concurrent runs). Both also catch the hidden bug, because an un-awaited pool returns its results array before anything is in it.',
    })),
  ],
  'async-order/async-bugs': [
    retrieve(ERRORS, testEx({
      slug: 'test-load-fallback', title: 'Write the tests: fallback and auth errors', difficulty: 2, tier: 'core', subject: 'load.js', skills: [...skills, 'error-handling'],
      implementation: code`
        export async function loadWithFallback(load, fallback) {
          try {
            return await load();
          } catch (err) {
            if (err.code === 'EAUTH') throw err;
            return fallback;
          }
        }
      `,
      bugs: [
        { name: 'returns the promise without awaiting it', replace: ['return await load();', 'return load();'] },
        { name: 'hides auth errors', replace: ["if (err.code === 'EAUTH') throw err;", "if (err.code === 'EAUTH') return null;"] },
        { name: 'rethrows every error', replace: ["if (err.code === 'EAUTH') throw err;", 'throw err;'], hidden: true },
      ],
      prompt: '`loadWithFallback(load, fallback)` returns what `load()` resolves to; when it rejects, it returns `fallback`, except for errors with `code: "EAUTH"`, which must reach the caller (the user has to log in again). Write the tests. For the error case, assert **which** error came out (`await assert.rejects(promise, { code, message })`), not just that something failed.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { loadWithFallback } from './load.js';

        test('a failing load resolves to the fallback', async () => {
          assert.equal(await loadWithFallback(async () => { throw new Error('offline'); }, 'cached'), 'cached');
        });

        test('a successful load wins over the fallback', async () => {
          assert.equal(await loadWithFallback(async () => 'fresh', 'cached'), 'fresh');
        });

        test('auth errors reach the caller unchanged', async () => {
          const denied = Object.assign(new Error('token expired'), { code: 'EAUTH' });
          await assert.rejects(loadWithFallback(async () => { throw denied; }, 'cached'), { code: 'EAUTH', message: 'token expired' });
        });
      `,
      hints: ['Make `load` reject with an ordinary error. What must the caller get?', 'For the auth case, check the error\'s `code` and `message` with `assert.rejects`.'],
      explanation: '`return load()` without `await` skips the `catch`: the rejection travels to the caller, so the first test fails with "offline" instead of returning "cached". The auth test is where asserting the exact error matters: `assert.rejects(promise)` alone would also pass if a **different** error came out, while `{ code: "EAUTH" }` pins the one the caller depends on.',
    })),
  ],
  'closures-this/closures': [
    retrieve(SUITES, testEx({
      slug: 'test-memoized-convert', title: 'Write the tests: a memoized converter', difficulty: 2, tier: 'core', subject: 'memo.js', skills: [...skills, 'memoization', 'closures'],
      implementation: code`
        export function memoizeConvert(convert) {
          const cache = new Map();
          return (amount, currency) => {
            const key = currency + ':' + amount;
            if (!cache.has(key)) cache.set(key, convert(amount, currency));
            return cache.get(key);
          };
        }
      `,
      bugs: [
        { name: 'keys the cache by amount only', replace: ["const key = currency + ':' + amount;", 'const key = String(amount);'] },
        { name: 'shares one cache between memoized functions', replace: ['export function memoizeConvert(convert) {\n  const cache = new Map();', 'const cache = new Map();\nexport function memoizeConvert(convert) {'] },
        { name: 'recomputes results that are falsy', replace: ['if (!cache.has(key))', 'if (!cache.get(key))'], hidden: true },
      ],
      prompt: '`memoizeConvert(convert)` returns a cached version of `convert(amount, currency)`. Each memoized function has its own cache, a cache entry is per amount **and** currency, and each input is computed exactly once. Write tests that would catch a cache that is keyed or scoped wrongly.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { memoizeConvert } from './memo.js';

        test('a different currency is a different entry', () => {
          const rate = { USD: 1, EUR: 0.5 };
          const convert = memoizeConvert((amount, currency) => amount * rate[currency]);
          assert.equal(convert(10, 'USD'), 10);
          assert.equal(convert(10, 'EUR'), 5);
        });

        test('two memoized functions do not share answers', () => {
          const double = memoizeConvert((a) => a * 2);
          const triple = memoizeConvert((a) => a * 3);
          assert.equal(double(5, 'USD'), 10);
          assert.equal(triple(5, 'USD'), 15);
        });

        test('each input is computed once, even when the answer is 0', () => {
          let calls = 0;
          const convert = memoizeConvert(() => { calls++; return 0; });
          convert(0, 'USD');
          convert(0, 'USD');
          assert.equal(calls, 1);
        });
      `,
      hints: ['Call it with the same amount in two currencies.', 'Create two memoized functions and ask both the same question.', 'Count calls to `convert` when its answer is 0.'],
      explanation: 'Each test targets what the closure captured: the key it builds (amount **and** currency), where the cache lives (inside the factory call, one per memoized function), and how it checks for a hit (`has`, not truthiness). A test that calls the function once and checks the answer passes against every one of these bugs.',
    })),
  ],
  'closures-this/this-binding': [
    retrieve(SUITES, testEx({
      slug: 'test-cart-store', title: 'Write the tests: listeners and instances', difficulty: 2, tier: 'core', subject: 'cart.js', skills: [...skills, 'event-driven'],
      implementation: code`
        export class CartStore {
          constructor() {
            this.items = [];
            this.listeners = [];
          }
          add(sku) {
            this.items.push(sku);
            this.listeners.forEach((fn) => fn(this.items.length));
          }
          subscribe(fn) {
            this.listeners.push(fn);
            return () => { this.listeners = this.listeners.filter((l) => l !== fn); };
          }
        }
      `,
      bugs: [
        { name: 'loses this in the listener loop', replace: ['this.listeners.forEach((fn) => fn(this.items.length));', 'this.listeners.forEach(function (fn) { fn(this.items.length); });'] },
        { name: 'all carts share one item list', replace: ['this.items = [];', 'this.items = CartStore.shared ??= [];'] },
        { name: 'unsubscribe does nothing', replace: ['this.listeners = this.listeners.filter((l) => l !== fn);', 'this.listeners.filter((l) => l !== fn);'], hidden: true },
      ],
      prompt: '`CartStore` (the lesson\'s store, with an unsubscribe function returned by `subscribe`) notifies listeners with the new item count. Write tests for its promises: listeners hear every add, each store has its own items, and an unsubscribed listener stops hearing.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { CartStore } from './cart.js';

        test('listeners hear the new count', () => {
          const cart = new CartStore();
          const counts = [];
          cart.subscribe((n) => counts.push(n));
          cart.add('pen');
          cart.add('ink');
          assert.deepEqual(counts, [1, 2]);
        });

        test('each cart has its own items', () => {
          const a = new CartStore();
          const b = new CartStore();
          a.add('pen');
          assert.deepEqual(b.items, []);
        });

        test('an unsubscribed listener stops hearing', () => {
          const cart = new CartStore();
          const counts = [];
          const off = cart.subscribe((n) => counts.push(n));
          cart.add('pen');
          off();
          cart.add('ink');
          assert.deepEqual(counts, [1]);
        });
      `,
      hints: ['Subscribe, add twice, and compare everything the listener received.', 'Two stores: does adding to one change the other?'],
      explanation: 'The `function` callback loses `this`, so `add` throws as soon as anyone is subscribed; a test with a listener catches it, a test without one never does. The shared list is the aliasing bug (two instances, one array) and only shows up with **two** stores. The hidden bug computes the filtered list and throws it away, which only a listener called after `off()` can reveal.',
    })),
  ],
};

/** Test-writing items whose subject is a hunt base (bugs are the hunts' edits). */
export async function huntTests(key, hunts) {
  if (key === 'crud-logic/list-endpoints') return [
    await huntTest(hunts, {
      slug: 'test-list-pagination', title: 'Write the tests: page boundaries', difficulty: 2, tier: 'core', subject: 'list.js', exports: ['parseQuery', 'listTasks'], skills: [...skills, 'pagination'],
      retrieves: BOUNDARIES,
      bugs: [
        { variant: 'spot-page-offset', name: 'starts page 1 at the second page' },
        { variant: 'spot-page-count', name: 'rounds the page count down' },
        { variant: 'spot-page-size-cap', name: 'does not cap pageSize', hidden: true },
      ],
      prompt: 'Write boundary tests for paging: the first page, a partial last page (both its rows and the page count), and the limits on `pageSize` (1 to 100). Make your own rows; five tasks with ascending due dates sort in id order by default.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { parseQuery, listTasks } from './list.js';

        const rows = [1, 2, 3, 4, 5].map((id) => ({ id, title: 'Task ' + id, status: 'open', assignee: 1, due: '2026-03-0' + id, priority: 1 }));

        test('page 1 starts at the first row', () => {
          assert.deepEqual(listTasks(rows, { pageSize: '2' }).items, [1, 2]);
        });

        test('a partial last page is counted and served', () => {
          const last = listTasks(rows, { pageSize: '2', page: '3' });
          assert.deepEqual(last.items, [5]);
          assert.equal(last.pages, 3);
        });

        test('pageSize is clamped to 1..100', () => {
          assert.equal(parseQuery({ pageSize: '100' }).pageSize, 100);
          assert.equal(parseQuery({ pageSize: '101' }).pageSize, 100);
          assert.equal(parseQuery({ pageSize: '-5' }).pageSize, 1);
        });
      `,
      hints: ['Five rows at two per page: which page is partial, and how many pages are there?', 'Test the limits of `pageSize` on both sides of 100.'],
      explanation: 'Every paging bug sits on a boundary: the first index of page 1, the rounding of a partial last page, the largest allowed page size. The tests use five rows on purpose: with four, the last page is full and `floor` and `ceil` agree, so the page-count bug would pass.',
    }),
    await huntTest(hunts, {
      slug: 'test-list-filters', title: 'Write the tests: filters and sorting', difficulty: 2, subject: 'list.js', exports: ['parseQuery', 'listTasks'], skills: [...skills, 'crud-validation'],
      retrieves: SUITES,
      bugs: [
        { variant: 'spot-assignee-zero', name: 'treats assignee 0 as no filter' },
        { variant: 'spot-search-case', name: 'searches case-sensitively' },
        { variant: 'spot-sort-whitelist', name: 'sorts by any field' },
        { name: 'inverts the status filter', replace: ['t.status === p.status', 't.status !== p.status'], hidden: true },
      ],
      prompt: 'Write tests for the filters: an assignee id of `0`, a search term in a different case from the titles, an unknown sort field (it must fall back to due order) and the status filter. Your suite is judged by how many plausible bugs it catches.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { listTasks } from './list.js';

        const rows = [
          { id: 1, title: 'Write Spec', status: 'open', assignee: 0, due: '2026-03-02', priority: 2 },
          { id: 2, title: 'Fix login', status: 'done', assignee: 7, due: '2026-03-01', priority: 1 },
          { id: 3, title: 'Review spec', status: 'open', assignee: 7, due: '2026-03-03', priority: 3 },
        ];

        test('assignee 0 is a real filter', () => {
          assert.deepEqual(listTasks(rows, { assignee: '0' }).items, [1]);
        });

        test('search ignores case on both sides', () => {
          assert.deepEqual(listTasks(rows, { q: 'SPEC' }).items, [1, 3]);
        });

        test('an unknown sort field falls back to due order', () => {
          assert.deepEqual(listTasks(rows, { sort: 'owner' }).items, [2, 1, 3]);
        });

        test('the status filter keeps only that status', () => {
          assert.deepEqual(listTasks(rows, { status: 'done' }).items, [2]);
        });
      `,
      hints: ['Which value would a truthiness check confuse with "no filter"?', 'Search for a term in capitals.', 'Put the rows in an order where due order and id order differ.'],
      explanation: 'Each test is built so the correct and the buggy behaviour give **different** answers: an assignee of exactly 0, a capitalised search term, rows whose due order differs from their id order. Picking inputs that separate the two versions is most of the work of writing a test that catches bugs.',
    }),
  ];
  if (key === 'crud-logic/validation') return [
    await huntTest(hunts, {
      slug: 'test-signup-errors', title: 'Write the tests: which error, for which field', difficulty: 2, tier: 'core', subject: 'signup.js', exports: ['validateSignup'], skills: [...skills, 'crud-validation'],
      retrieves: ERRORS,
      bugs: [
        { variant: 'spot-unanchored-email', name: 'accepts emails with extra text' },
        { variant: 'spot-nan-range', name: 'accepts non-numeric seats' },
        { variant: 'spot-blank-optional', name: 'rejects an empty optional age' },
        { variant: 'spot-normalize-before-test', name: 'checks the username before normalizing it', hidden: true },
      ],
      prompt: 'Write tests for `validateSignup`. Start from a valid body and change one field per test. When a body must be rejected, assert the exact `errors` object (the field **and** its message): a test that only checks `ok === false` passes when the wrong rule fires.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { validateSignup } from './signup.js';

        const GOOD = { username: 'ada_l', email: 'ada@x.io', age: '36', seats: '2', password: 'correct horse', confirm: 'correct horse' };

        test('an email with extra text fails on the email field', () => {
          assert.deepEqual(validateSignup({ ...GOOD, email: 'call me: ada@x.io' }), { ok: false, errors: { email: 'Enter a valid email' } });
        });

        test('seats that are not a whole number fail on seats', () => {
          assert.deepEqual(validateSignup({ ...GOOD, seats: 'two' }).errors, { seats: '1 to 50 seats' });
        });

        test('an empty age is allowed and stored as null', () => {
          const r = validateSignup({ ...GOOD, age: '' });
          assert.equal(r.ok, true);
          assert.equal(r.value.age, null);
        });

        test('a username is normalized before it is checked', () => {
          assert.equal(validateSignup({ ...GOOD, username: ' Ada_L ' }).value.username, 'ada_l');
        });
      `,
      hints: ['Change exactly one field of a valid body per test.', 'Assert the whole `errors` object, so the test fails if a different rule rejected the body.'],
      explanation: 'One change per test makes each failure point at one rule, and asserting the whole `errors` object pins **which** rule fired. Notice the empty-age test: an optional field is a boundary between "absent" and "invalid", and only a test that expects success there catches the bug that turns `""` into 0.',
    }),
  ];
  if (key === 'crud-logic/money-dates') return [
    await huntTest(hunts, {
      slug: 'test-due-dates', title: 'Write the tests: due-date boundaries', difficulty: 2, tier: 'core', subject: 'invoice.js', exports: ['invoiceTotals', 'formatCents', 'addDays', 'isOverdue', 'dueSoon'], skills: [...skills, 'date-math'],
      retrieves: BOUNDARIES,
      bugs: [
        { variant: 'spot-overdue-today', name: 'flags an invoice on its due date' },
        { variant: 'spot-unpadded-date', name: 'builds unpadded date strings' },
        { name: 'drops the last day of the window', replace: ['i.dueDate <= limit', 'i.dueDate < limit'], hidden: true },
      ],
      prompt: 'Write boundary tests for the date rules: an invoice is overdue only **after** its due date, and `dueSoon(invoices, today, days)` returns unpaid invoices due from today up to and including `today + days`. Use dates in the first days of a month: single-digit days and months are where date strings go wrong.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { isOverdue, dueSoon } from './invoice.js';

        test('due today is not overdue; due yesterday is', () => {
          assert.equal(isOverdue({ status: 'open', dueDate: '2026-03-04' }, '2026-03-04'), false);
          assert.equal(isOverdue({ status: 'open', dueDate: '2026-03-03' }, '2026-03-04'), true);
        });

        test('due soon includes both ends of the window and nothing after', () => {
          const invoices = [
            { id: 'today', status: 'open', dueDate: '2026-03-01' },
            { id: 'last', status: 'open', dueDate: '2026-03-08' },
            { id: 'after', status: 'open', dueDate: '2026-03-09' },
            { id: 'later', status: 'open', dueDate: '2026-03-20' },
          ];
          assert.deepEqual(dueSoon(invoices, '2026-03-01', 7), ['today', 'last']);
        });
      `,
      hints: ['Test the due date itself and the day before it.', 'Put invoices on the first day, the last day and the day after the window.'],
      explanation: 'A window has two edges and each needs an invoice exactly on it, plus one just outside. The invoice due on the 20th catches the unpadded-string bug, because `"2026-03-20" <= "2026-3-8"` is true as text. Boundary tests on dates are cheap insurance: they break the moment a comparison or a format changes.',
    }),
  ];
  if (key === 'crud-auth/sessions-permissions') return [
    await huntTest(hunts, {
      slug: 'test-permissions', title: 'Write the tests: who may edit what', difficulty: 2, tier: 'core', subject: 'auth.js', exports: ['sessionUser', 'can', 'useResetToken'], skills: [...skills, 'authorization'],
      retrieves: SUITES,
      bugs: [
        { variant: 'spot-admin-unscoped', name: 'lets admins edit other projects' },
        { variant: 'spot-or-owner', name: 'lets members edit any task' },
        { variant: 'spot-unknown-role', name: 'crashes on an unknown role' },
      ],
      prompt: 'Write tests for `can(user, action, resource)`: members may update only their own tasks, admins may update any task **in their project**, and an unknown role is simply denied. Each bug that slips through is someone editing data they should not.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { can } from './auth.js';

        const member = { id: 1, role: 'member', projectId: 'p1' };
        const admin = { id: 2, role: 'admin', projectId: 'p1' };
        const otherAdmin = { id: 3, role: 'admin', projectId: 'p2' };
        const task = { id: 10, ownerId: 1, projectId: 'p1' };

        test('members edit only their own tasks', () => {
          assert.equal(can(member, 'task:update', task), true);
          assert.equal(can(member, 'task:update', { ...task, ownerId: 2 }), false);
        });

        test('admins edit only inside their own project', () => {
          assert.equal(can(admin, 'task:update', task), true);
          assert.equal(can(otherAdmin, 'task:update', task), false);
        });

        test('an unknown role is denied, not an error', () => {
          assert.equal(can({ id: 9, role: 'guest', projectId: 'p1' }, 'task:read', task), false);
        });
      `,
      hints: ['For each rule, test one user who should pass and one who should not.', 'What should a role the code has never heard of get?'],
      explanation: 'Permission tests need the "no" cases more than the "yes" cases: every bug here grants or crashes where the rule says deny. Pairing an allowed and a denied user for each rule (owner and non-owner, same project and other project) is the smallest suite that pins each rule from both sides.',
    }),
    await huntTest(hunts, {
      slug: 'test-session-expiry', title: 'Write the tests: expiry and single use', difficulty: 2, subject: 'auth.js', exports: ['sessionUser', 'can', 'useResetToken'], skills: [...skills, 'authentication'],
      retrieves: BOUNDARIES,
      bugs: [
        { variant: 'spot-ttl-units', name: 'expires sessions after 1.8 seconds' },
        { variant: 'spot-token-reuse', name: 'accepts a used reset token' },
        { name: 'expires a session exactly at 30 minutes', replace: ['now - s.lastSeen > SESSION_TTL_MS', 'now - s.lastSeen >= SESSION_TTL_MS'], hidden: true },
      ],
      prompt: 'Write boundary tests for `sessionUser(sessions, token, now)` (a session survives up to **and including** 30 minutes of inactivity, and each use refreshes it) and for `useResetToken(tokens, token, now)` (a token works once, before it expires). Times are milliseconds; build the Maps yourself.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { sessionUser, useResetToken } from './auth.js';

        const MIN = 60 * 1000;
        const user = { id: 1 };

        test('a session lasts exactly 30 minutes of inactivity', () => {
          const sessions = new Map([['tok', { user, lastSeen: 0 }]]);
          assert.equal(sessionUser(sessions, 'tok', 30 * MIN), user);
          assert.equal(sessionUser(sessions, 'tok', 60 * MIN + 1), null);
        });

        test('a reset token works once', () => {
          const tokens = new Map([['r1', { userId: 1, expiresAt: 15 * MIN, usedAt: null }]]);
          assert.deepEqual(useResetToken(tokens, 'r1', MIN), { ok: true, userId: 1 });
          assert.deepEqual(useResetToken(tokens, 'r1', 2 * MIN), { ok: false });
        });
      `,
      hints: ['Use exactly 30 minutes, then one millisecond past the refreshed limit.', 'Use the same token twice.'],
      explanation: 'The expiry test sits on the boundary twice: at exactly the TTL (still valid) and one millisecond past the refreshed deadline (expired). That pair catches a wrong unit, an off-by-one comparison and a session that is not refreshed. The token test is the simplest one-time-use check: same token, twice.',
    }),
  ];
  if (key === 'bug-hunt-lab/inventory-hunt') return [
    await huntTest(hunts, {
      slug: 'test-inventory-invariants', title: 'Write the tests: the inventory invariant', difficulty: 2, tier: 'core', subject: 'inventory.js', exports: ['createInventory'], skills: [...skills, 'crud-validation'],
      retrieves: SUITES,
      bugs: [
        { variant: 'spot-double-counted', name: 'counts confirmed reservations as held' },
        { variant: 'spot-confirm-twice', name: 'confirms the same reservation twice' },
        { variant: 'spot-last-units', name: 'refuses the last units' },
      ],
      prompt: 'Write tests for the invariant from the lab, **free = stock − held, and each reservation counts once**, through reserve, confirm and the exact amount of stock left. Create a fresh inventory per test with `createInventory([{ sku: "pen", stock: 10, price: 150 }, { sku: "ink", stock: 2, price: 450 }])`.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { createInventory } from './inventory.js';

        const seed = () => [{ sku: 'pen', stock: 10, price: 150 }, { sku: 'ink', stock: 2, price: 450 }];

        test('a confirmed reservation is counted once', () => {
          const inv = createInventory(seed());
          const r = inv.reserve('ana', [{ sku: 'pen', qty: 3 }]);
          assert.equal(inv.available('pen'), 7);
          inv.confirm(r.id);
          assert.equal(inv.available('pen'), 7);
        });

        test('confirming twice changes stock once', () => {
          const inv = createInventory(seed());
          const r = inv.reserve('ana', [{ sku: 'pen', qty: 3 }]);
          assert.equal(inv.confirm(r.id), true);
          assert.equal(inv.confirm(r.id), false);
          assert.match(inv.report(), /pen stock=7 free=7/);
        });

        test('exactly the remaining stock can be reserved', () => {
          const inv = createInventory(seed());
          assert.equal(inv.reserve('ana', [{ sku: 'ink', qty: 2 }]).ok, true);
        });
      `,
      hints: ['Check `available` before and after a confirm.', 'Confirm the same reservation twice.', 'Reserve exactly what is in stock.'],
      explanation: 'One invariant, three ways to break it, and one test per way: a confirm must move units from "held" into "stock" without changing `free`, a second confirm must change nothing, and the boundary (exactly the stock left) must succeed. Tests written from an invariant tend to catch bugs nobody listed yet.',
    }),
  ];
  return [];
}
