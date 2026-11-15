// Project workspace: a TypeScript expense ledger in four milestones (wave 17, roadmap E3).
// Key ideas it drills: money as integer cents (money-rounding), validation at the boundary, local dates from
// instants (time-zones), and safe CSV output (escaping plus formula injection).
const ts = String.raw;

const README = ts`# Expense ledger

A TypeScript library for tracking expenses, built one milestone at a time.

- src/money.ts: parse and format money as integer cents (milestone 1)
- src/ledger.ts: a validated in-memory ledger (milestone 2)
- src/report.ts: totals, months and local dates (milestone 3)
- src/csv.ts: CSV export and budget alerts (milestone 4)

Sources are TypeScript. The tests import them with a .js extension (import { parseAmount } from '../src/money.js').
`;

const STARTER_MONEY = ts`// Milestone 1: money as integer cents. See the brief for the contract.
export function parseAmount(text: string): number {
  throw new Error('TODO');
}

export function formatCents(cents: number): string {
  throw new Error('TODO');
}

export function splitEvenly(cents: number, parts: number): number[] {
  throw new Error('TODO');
}
`;

const MONEY = ts`const PATTERN = /^(-)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;

/** "1,234.5" -> 123450. Throws RangeError for anything that is not a plain amount with at most 2 decimals. */
export function parseAmount(text: string): number {
  const match = PATTERN.exec(String(text).trim());
  if (!match) throw new RangeError('not an amount: ' + text);
  const [, minus, whole, fraction = ''] = match;
  const cents = Number(whole.replace(/,/g, '')) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) throw new RangeError('amount too large: ' + text);
  return minus && cents !== 0 ? -cents : cents;
}

/** 123456 -> "$1,234.56"; -310 -> "-$3.10". */
export function formatCents(cents: number): string {
  if (!Number.isInteger(cents)) throw new RangeError('cents must be an integer');
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = String(abs % 100).padStart(2, '0');
  return (cents < 0 ? '-' : '') + '$' + whole + '.' + fraction;
}

/** Splits cents into parts that differ by at most 1 cent and sum exactly to the total; larger parts first. */
export function splitEvenly(cents: number, parts: number): number[] {
  if (!Number.isInteger(cents) || !Number.isInteger(parts) || parts < 1) throw new RangeError('integer cents and parts >= 1');
  const sign = cents < 0 ? -1 : 1;
  const abs = Math.abs(cents);
  const base = Math.floor(abs / parts);
  const extra = abs % parts;
  return Array.from({ length: parts }, (_, i) => sign * (base + (i < extra ? 1 : 0)) + 0);
}
`;

const STARTER_LEDGER = ts`// Milestone 2 adds createLedger() here.
export {};
`;

const LEDGER = ts`export const CATEGORIES = ['food', 'rent', 'travel', 'other'] as const;
export type Category = typeof CATEGORIES[number];
export interface Expense { id: number; amountCents: number; category: Category; date: string; note: string }
export type NewExpense = { amountCents: unknown; category: unknown; date: unknown; note?: unknown };

/** A real calendar date written as YYYY-MM-DD. */
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function createLedger() {
  const items = new Map<number, Expense>();
  let nextId = 1;
  const copy = (e: Expense): Expense => ({ ...e });
  return {
    add(input: NewExpense): { expense: Expense; error?: undefined } | { error: string; expense?: undefined } {
      const { amountCents, category, date, note = '' } = input ?? ({} as NewExpense);
      if (typeof amountCents !== 'number' || !Number.isSafeInteger(amountCents) || amountCents === 0) return { error: 'amountCents must be a non-zero integer' };
      if (typeof category !== 'string' || !(CATEGORIES as readonly string[]).includes(category)) return { error: 'unknown category' };
      if (!isCalendarDate(date)) return { error: 'date must be a real YYYY-MM-DD date' };
      if (typeof note !== 'string' || note.length > 500) return { error: 'note must be a string of at most 500 characters' };
      const expense: Expense = { id: nextId++, amountCents, category: category as Category, date, note: note.trim() };
      items.set(expense.id, expense);
      return { expense: copy(expense) };
    },
    remove(id: number): boolean { return items.delete(id); },
    list(): Expense[] { return [...items.values()].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id).map(copy); },
  };
}
`;

const STARTER_REPORT = ts`// Milestone 3 adds the reports here.
export {};
`;

const REPORT = ts`import { CATEGORIES, type Category, type Expense } from './ledger.js';

export function totalsByCategory(expenses: Expense[]): Record<Category, number> {
  const totals = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  for (const e of expenses) totals[e.category] += e.amountCents;
  return totals;
}

export function monthlyTotals(expenses: Expense[]): { month: string; cents: number }[] {
  const months = new Map<string, number>();
  for (const e of expenses) months.set(e.date.slice(0, 7), (months.get(e.date.slice(0, 7)) ?? 0) + e.amountCents);
  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, cents]) => ({ month, cents }));
}

/** The calendar date (YYYY-MM-DD) an instant falls on at a fixed UTC offset in minutes (UTC-5 is -300). */
export function toLocalDate(instant: string, offsetMinutes: number): string {
  const ms = Date.parse(instant);
  if (Number.isNaN(ms) || !/(Z|[+-]\d{2}:\d{2})$/.test(instant)) throw new RangeError('instant needs a Z or +hh:mm offset: ' + instant);
  return new Date(ms + offsetMinutes * 60_000).toISOString().slice(0, 10);
}
`;

const STARTER_CSV = ts`// Milestone 4 adds CSV export and budget alerts here.
export {};
`;

const CSV = ts`import type { Category, Expense } from './ledger.js';
import { totalsByCategory } from './report.js';

function cell(value: string): string {
  // A leading = + - @ (or tab / carriage return) makes a spreadsheet run the cell as a formula.
  const safe = /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
  return /[",\n\r]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
}

const plain = (cents: number) => (cents < 0 ? '-' : '') + Math.floor(Math.abs(cents) / 100) + '.' + String(Math.abs(cents) % 100).padStart(2, '0');

export function toCsv(expenses: Expense[]): string {
  const rows = expenses.map((e) => [e.date, e.category, plain(e.amountCents), cell(e.note)].join(','));
  return ['date,category,amount,note', ...rows].join('\n') + '\n';
}

export function budgetAlerts(expenses: Expense[], budgets: Partial<Record<Category, number>>, month: string): { category: Category; spent: number; budget: number; overBy: number }[] {
  const totals = totalsByCategory(expenses.filter((e) => e.date.startsWith(month + '-')));
  return (Object.entries(budgets) as [Category, number][])
    .map(([category, budget]) => ({ category, spent: totals[category] ?? 0, budget, overBy: (totals[category] ?? 0) - budget }))
    .filter((alert) => alert.overBy > 0)
    .sort((a, b) => b.overBy - a.overBy || a.category.localeCompare(b.category));
}
`;

const M1_TESTS = ts`import { parseAmount, formatCents, splitEvenly } from '../src/money.js';

test('parseAmount reads whole, one- and two-decimal amounts as integer cents', () => {
  assert.equal(parseAmount('12'), 1200);
  assert.equal(parseAmount('12.5'), 1250);
  assert.equal(parseAmount('12.05'), 1205);
  assert.equal(parseAmount('0.10'), 10);
});

test('parseAmount handles negatives, thousands separators and surrounding spaces', () => {
  assert.equal(parseAmount('-3.10'), -310);
  assert.equal(parseAmount('1,234.56'), 123456);
  assert.equal(parseAmount('  7  '), 700);
});

test('parseAmount throws a RangeError for anything else', () => {
  for (const bad of ['', 'abc', '1.234', '12.', '1,23', '1e3', '$5', '--1', '1,2345']) {
    assert.throws(() => parseAmount(bad), RangeError, 'expected a RangeError for ' + JSON.stringify(bad));
  }
});

test('formatCents writes dollars with separators and two decimals', () => {
  assert.equal(formatCents(123456), '$1,234.56');
  assert.equal(formatCents(5), '$0.05');
  assert.equal(formatCents(-310), '-$3.10');
  assert.equal(formatCents(100000000), '$1,000,000.00');
});

test('splitEvenly never loses a cent', () => {
  assert.deepEqual(splitEvenly(1000, 3), [334, 333, 333]);
  assert.deepEqual(splitEvenly(100, 4), [25, 25, 25, 25]);
  assert.deepEqual(splitEvenly(2, 3), [1, 1, 0]);
});
`;

const M1_HIDDEN = ts`import { parseAmount, formatCents, splitEvenly } from '../src/money.js';

test('0.1 + 0.2 style amounts come out exact', () => {
  assert.equal(parseAmount('0.29'), 29);
  assert.equal(parseAmount('1.15'), 115);
  assert.equal(parseAmount('4.35'), 435);
});

test('splitEvenly keeps the sum for many totals and part counts', () => {
  for (let cents = -50; cents <= 1000; cents += 37) {
    for (let parts = 1; parts <= 7; parts++) {
      const split = splitEvenly(cents, parts);
      assert.equal(split.length, parts);
      assert.equal(split.reduce((a, b) => a + b, 0), cents);
      assert.ok(Math.max(...split) - Math.min(...split) <= 1);
    }
  }
});

test('formatCents rejects fractional cents and round-trips parseAmount', () => {
  assert.throws(() => formatCents(1.5), RangeError);
  for (const text of ['0.01', '9.99', '1,000.00', '-12.34']) assert.equal(formatCents(parseAmount(text)).replace('$', ''), text.replace(/^-?/, (m) => m));
});

test('negative zero is not produced', () => {
  assert.ok(Object.is(parseAmount('-0.00'), 0));
});
`;

const M2_TESTS = ts`import { createLedger } from '../src/ledger.js';

const good = { amountCents: 1250, category: 'food', date: '2026-03-14', note: 'lunch' };

test('add stores a validated expense and returns it with an id', () => {
  const ledger = createLedger();
  const { expense, error } = ledger.add(good);
  assert.equal(error, undefined);
  assert.deepEqual(expense, { id: 1, ...good });
});

test('add rejects bad amounts, categories and dates', () => {
  const ledger = createLedger();
  const bad = [
    { ...good, amountCents: 12.5 }, { ...good, amountCents: 0 }, { ...good, amountCents: '1250' },
    { ...good, category: 'fun' }, { ...good, category: 'FOOD' },
    { ...good, date: '2026-3-14' }, { ...good, date: '2026-02-30' }, { ...good, date: '14/03/2026' },
  ];
  for (const input of bad) assert.equal(typeof ledger.add(input).error, 'string', JSON.stringify(input));
  assert.deepEqual(ledger.list(), []);
});

test('list is sorted by date, then by id', () => {
  const ledger = createLedger();
  ledger.add({ ...good, date: '2026-03-20' });
  ledger.add({ ...good, date: '2026-03-01' });
  ledger.add({ ...good, date: '2026-03-20' });
  assert.deepEqual(ledger.list().map((e) => e.id), [2, 1, 3]);
});

test('remove deletes by id', () => {
  const ledger = createLedger();
  ledger.add(good);
  assert.equal(ledger.remove(1), true);
  assert.equal(ledger.remove(1), false);
});
`;

const M2_HIDDEN = ts`import { createLedger } from '../src/ledger.js';

const good = { amountCents: -500, category: 'other', date: '2024-02-29' };

test('a refund (negative amount) and a leap day are valid; the note defaults to empty', () => {
  const { expense } = createLedger().add(good);
  assert.deepEqual(expense, { id: 1, ...good, note: '' });
});

test('2023-02-29 is not a date', () => {
  assert.equal(typeof createLedger().add({ ...good, date: '2023-02-29' }).error, 'string');
});

test('list returns copies', () => {
  const ledger = createLedger();
  ledger.add(good);
  ledger.list()[0].amountCents = 1;
  assert.equal(ledger.list()[0].amountCents, -500);
});

test('a missing input or a very long note is an error, not a crash', () => {
  const ledger = createLedger();
  assert.equal(typeof ledger.add(undefined).error, 'string');
  assert.equal(typeof ledger.add({ ...good, note: 'x'.repeat(501) }).error, 'string');
  assert.equal(typeof ledger.add({ ...good, category: 'toString' }).error, 'string');
});
`;

const M3_TESTS = ts`import { createLedger } from '../src/ledger.js';
import { totalsByCategory, monthlyTotals, toLocalDate } from '../src/report.js';

function sample() {
  const ledger = createLedger();
  ledger.add({ amountCents: 1250, category: 'food', date: '2026-01-05' });
  ledger.add({ amountCents: 120000, category: 'rent', date: '2026-01-01' });
  ledger.add({ amountCents: 830, category: 'food', date: '2026-02-11' });
  ledger.add({ amountCents: -200, category: 'food', date: '2026-02-12' });
  return ledger.list();
}

test('totalsByCategory includes every category, with 0 for unused ones', () => {
  assert.deepEqual(totalsByCategory(sample()), { food: 1880, rent: 120000, travel: 0, other: 0 });
});

test('monthlyTotals groups by YYYY-MM in order', () => {
  assert.deepEqual(monthlyTotals(sample()), [{ month: '2026-01', cents: 121250 }, { month: '2026-02', cents: 630 }]);
});

test('toLocalDate gives the calendar date at a UTC offset', () => {
  assert.equal(toLocalDate('2026-03-01T02:30:00Z', -300), '2026-02-28');
  assert.equal(toLocalDate('2026-03-01T02:30:00Z', 0), '2026-03-01');
  assert.equal(toLocalDate('2026-12-31T20:00:00Z', 330), '2027-01-01');
});

test('toLocalDate refuses an instant without a zone', () => {
  assert.throws(() => toLocalDate('2026-03-01T02:30:00', 0), RangeError);
  assert.throws(() => toLocalDate('yesterday', 0), RangeError);
});
`;

const M3_HIDDEN = ts`import { totalsByCategory, monthlyTotals, toLocalDate } from '../src/report.js';

test('reports of an empty list', () => {
  assert.deepEqual(totalsByCategory([]), { food: 0, rent: 0, travel: 0, other: 0 });
  assert.deepEqual(monthlyTotals([]), []);
});

test('an instant with an explicit offset is read correctly', () => {
  assert.equal(toLocalDate('2026-03-01T00:30:00+01:00', 0), '2026-02-28');
  assert.equal(toLocalDate('2026-03-01T00:30:00+01:00', 60), '2026-03-01');
});

test('monthly totals sort across years', () => {
  const rows = [{ id: 1, amountCents: 1, category: 'food', date: '2026-01-01', note: '' }, { id: 2, amountCents: 2, category: 'food', date: '2025-12-31', note: '' }];
  assert.deepEqual(monthlyTotals(rows).map((r) => r.month), ['2025-12', '2026-01']);
});
`;

const M4_TESTS = ts`import { toCsv, budgetAlerts } from '../src/csv.js';

const row = (id, amountCents, category, date, note = '') => ({ id, amountCents, category, date, note });

test('toCsv writes a header and one line per expense with a plain amount', () => {
  const csv = toCsv([row(1, 1250, 'food', '2026-03-14', 'lunch'), row(2, -310, 'other', '2026-03-15')]);
  assert.equal(csv, 'date,category,amount,note\n2026-03-14,food,12.50,lunch\n2026-03-15,other,-3.10,\n');
});

test('toCsv quotes notes with commas, quotes or newlines', () => {
  const csv = toCsv([row(1, 100, 'food', '2026-03-14', 'tea, cake'), row(2, 100, 'food', '2026-03-14', 'the "good" one'), row(3, 100, 'food', '2026-03-14', 'two\nlines')]);
  const lines = csv.split('\n');
  assert.equal(lines[1], '2026-03-14,food,1.00,"tea, cake"');
  assert.equal(lines[2], '2026-03-14,food,1.00,"the ""good"" one"');
  assert.ok(csv.includes('"two\nlines"'));
});

test('toCsv defuses spreadsheet formulas in notes', () => {
  const csv = toCsv([row(1, 100, 'food', '2026-03-14', '=HYPERLINK("http://x")'), row(2, 100, 'food', '2026-03-14', '@SUM(A1)')]);
  assert.ok(!/,=HYPERLINK|,"=HYPERLINK/.test(csv));
  assert.ok(csv.includes("'@SUM(A1)"));
});

test('budgetAlerts lists categories over budget in a month, biggest overrun first', () => {
  const rows = [row(1, 30000, 'food', '2026-03-02'), row(2, 25000, 'food', '2026-03-20'), row(3, 9000, 'travel', '2026-03-05'), row(4, 99999, 'food', '2026-04-01')];
  assert.deepEqual(budgetAlerts(rows, { food: 50000, travel: 8000, rent: 100000 }, '2026-03'), [
    { category: 'food', spent: 55000, budget: 50000, overBy: 5000 },
    { category: 'travel', spent: 9000, budget: 8000, overBy: 1000 },
  ]);
});
`;

const M4_HIDDEN = ts`import { toCsv, budgetAlerts } from '../src/csv.js';

const row = (id, amountCents, category, date, note = '') => ({ id, amountCents, category, date, note });

test('formula prefixes + - and tab are defused too, and plain dashes inside text are left alone', () => {
  const csv = toCsv([row(1, 5, 'food', '2026-01-01', '+1'), row(2, 5, 'food', '2026-01-01', '-2'), row(3, 5, 'food', '2026-01-01', 'well-known')]);
  const notes = csv.trim().split('\n').slice(1).map((line) => line.split(',').slice(3).join(','));
  assert.deepEqual(notes, ["'+1", "'-2", 'well-known']);
});

test('an empty export is just the header', () => {
  assert.equal(toCsv([]), 'date,category,amount,note\n');
});

test('a budget exactly met is not an alert, and a month prefix does not match a longer month', () => {
  const rows = [row(1, 5000, 'food', '2026-01-10'), row(2, 7000, 'food', '2026-11-10')];
  assert.deepEqual(budgetAlerts(rows, { food: 5000 }, '2026-01'), []);
  assert.deepEqual(budgetAlerts(rows, { food: 1000 }, '2026-1'), []);
});
`;

const FINAL_HIDDEN = ts`import { parseAmount, formatCents, splitEvenly } from '../src/money.js';
import { createLedger } from '../src/ledger.js';
import { totalsByCategory, monthlyTotals, toLocalDate } from '../src/report.js';
import { toCsv, budgetAlerts } from '../src/csv.js';

test('end to end: card export rows in local time become a ledger, a report and a CSV', () => {
  const feed = [
    { at: '2026-04-01T03:15:00Z', amount: '18.40', category: 'food', note: 'late dinner' },
    { at: '2026-04-15T12:00:00Z', amount: '1,450.00', category: 'rent', note: '' },
    { at: '2026-04-20T09:00:00Z', amount: '0.30', category: 'food', note: '=cmd' },
  ];
  const ledger = createLedger();
  for (const item of feed) {
    const result = ledger.add({ amountCents: parseAmount(item.amount), category: item.category, date: toLocalDate(item.at, -420), note: item.note });
    assert.equal(result.error, undefined);
  }
  const list = ledger.list();
  assert.equal(list[0].date, '2026-03-31');
  assert.deepEqual(monthlyTotals(list), [{ month: '2026-03', cents: 1840 }, { month: '2026-04', cents: 145030 }]);
  assert.equal(formatCents(totalsByCategory(list).food), '$18.70');
  assert.deepEqual(budgetAlerts(list, { rent: 140000 }, '2026-04').map((a) => a.overBy), [5000]);
  const csv = toCsv(list);
  assert.ok(csv.includes(",'=cmd"));
  assert.ok(csv.startsWith('date,category,amount,note\n2026-03-31,food,18.40,late dinner\n'));
  assert.equal(splitEvenly(totalsByCategory(list).rent, 3).reduce((a, b) => a + b, 0), 145000);
});
`;

const starter = { 'README.md': README, 'src/money.ts': STARTER_MONEY, 'src/ledger.ts': STARTER_LEDGER, 'src/report.ts': STARTER_REPORT, 'src/csv.ts': STARTER_CSV };

export default {
  id: 'expense-ledger',
  title: 'Expense ledger (TypeScript)',
  summary: 'Build a TypeScript expense library in four milestones: exact money in cents, a validated ledger, reports with local dates, and a CSV export that is safe to open in a spreadsheet.',
  language: 'ts',
  starter,
  milestones: [
    {
      id: 'm1-money', title: 'Money as integer cents', xp: 30,
      brief: [
        'In `src/money.ts`:',
        '',
        '- `parseAmount(text)` returns integer cents. It accepts an optional leading `-`, whole dollars with optional `,` thousands groups, and at most two decimals. It trims spaces first. Anything else throws a `RangeError`. Never go through a floating-point dollar value: `1.15 * 100` is not `115`.',
        '- `formatCents(cents)` returns `$1,234.56`, or `-$3.10` for a negative amount. A non-integer throws a `RangeError`.',
        '- `splitEvenly(cents, parts)` returns `parts` integers that sum exactly to `cents` and differ by at most one cent, with the larger parts first.',
      ].join('\n'),
      tests: { 'test/m1-money.test.ts': M1_TESTS },
      hidden: { 'test/m1-money.hidden.test.ts': M1_HIDDEN },
      reference: { ...starter, 'src/money.ts': MONEY },
    },
    {
      id: 'm2-ledger', title: 'A validated ledger', xp: 40,
      brief: [
        'In `src/ledger.ts`, export `CATEGORIES` (`food`, `rent`, `travel`, `other`) and `createLedger()`, which provides:',
        '',
        '- `add({ amountCents, category, date, note? })`: `amountCents` is a non-zero safe integer (negative for a refund), `category` is one of `CATEGORIES`, and `date` is a real `YYYY-MM-DD` calendar date (so not `2026-02-30`). `note` is an optional string of at most 500 characters. Returns `{ expense }` with a new id, or `{ error }`.',
        '- `list()`: copies, sorted by date and then id.',
        '- `remove(id)`: whether it existed.',
        '',
        'Validate the input, because it comes from outside.',
      ].join('\n'),
      tests: { 'test/m2-ledger.test.ts': M2_TESTS },
      hidden: { 'test/m2-ledger.hidden.test.ts': M2_HIDDEN },
      reference: { ...starter, 'src/money.ts': MONEY, 'src/ledger.ts': LEDGER },
    },
    {
      id: 'm3-reports', title: 'Reports and local dates', xp: 50,
      brief: [
        'In `src/report.ts`:',
        '',
        '- `totalsByCategory(expenses)`: cents per category, with every category present.',
        '- `monthlyTotals(expenses)`: `[{ month: "YYYY-MM", cents }]` in month order.',
        '- `toLocalDate(instant, offsetMinutes)`: the calendar date an ISO instant falls on at a fixed UTC offset (UTC-5 is `-300`). An instant without `Z` or a `+hh:mm` offset is ambiguous, so throw a `RangeError`. A purchase at 02:30 UTC on 1 March happened on 28 February in New York.',
      ].join('\n'),
      tests: { 'test/m3-reports.test.ts': M3_TESTS },
      hidden: { 'test/m3-reports.hidden.test.ts': M3_HIDDEN },
      reference: { ...starter, 'src/money.ts': MONEY, 'src/ledger.ts': LEDGER, 'src/report.ts': REPORT },
    },
    {
      id: 'm4-export', title: 'Safe CSV export and budget alerts', xp: 60,
      brief: [
        'In `src/csv.ts`:',
        '',
        '- `toCsv(expenses)`: the header `date,category,amount,note`, then one line per expense with a plain amount (`12.50`, `-3.10`) and a trailing newline. Wrap a note in double quotes when it contains a comma, a quote or a newline, and double any quotes inside it. A note that starts with `=`, `+`, `-`, `@` or a tab gets a leading `\'`, so a spreadsheet shows it instead of running it as a formula.',
        '- `budgetAlerts(expenses, budgets, month)`: the categories whose spending in `month` (`YYYY-MM`) is over budget, as `{ category, spent, budget, overBy }`, biggest overrun first.',
        '',
        'This milestone also runs a hidden end-to-end suite across all four modules.',
      ].join('\n'),
      tests: { 'test/m4-export.test.ts': M4_TESTS },
      hidden: { 'test/m4-export.hidden.test.ts': M4_HIDDEN },
      reference: { ...starter, 'src/money.ts': MONEY, 'src/ledger.ts': LEDGER, 'src/report.ts': REPORT, 'src/csv.ts': CSV },
    },
  ],
  final: { title: 'End-to-end suite', hidden: { 'test/final.hidden.test.ts': FINAL_HIDDEN } },
};
