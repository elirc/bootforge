// Date filters on a list screen: retrieves the dates-formatting ideas (c13b) and adds the list-screen angle:
// saved views store a relative token, resolved per request into a half-open range in the viewer's zone.
import { lesson, quiz, codeEx, spotEx, writtenEx, retrieve, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB } from '../_crud.mjs';

const { t, S, has } = crudHelpers('crud-lists');

const DUE_RANGE = `const DAY_TOKENS = {
  today: (d) => ({ from: d, before: addDays(d, 1) }),
  tomorrow: (d) => ({ from: addDays(d, 1), before: addDays(d, 2) }),
  'next-7-days': (d) => ({ from: d, before: addDays(d, 7) }),
  overdue: (d) => ({ before: d }),
  none: () => ({ isNull: true }),
};

// Calendar math on a date-only 'YYYY-MM-DD' string, with Date.UTC as a plain calendar.
function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function dueRange(token, today) {
  return Object.hasOwn(DAY_TOKENS, token) ? DAY_TOKENS[token](today) : null;
}`;

const TASKS_SQL = "db.exec(\"CREATE TABLE tasks(id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL, title TEXT NOT NULL, due_date TEXT, done INTEGER NOT NULL DEFAULT 0); INSERT INTO tasks VALUES (1,1,'Pay rent','2026-03-01',0),(2,1,'Call Ana','2026-03-08',0),(3,1,'Ship v2','2026-03-08',1),(4,1,'Review','2026-03-09',0),(5,1,'Plan Q2','2026-03-14',0),(6,1,'Retro','2026-03-15',0),(7,1,'Someday',NULL,0),(8,2,'Theirs','2026-03-08',0),(9,1,'Taxes','2026-02-28',1);\");";

const dateFilters = lesson('date-filters', 'Date Filters: Today, Overdue, Next 7 Days', `
## Retrieve first: instants, dates and zones

*Dates, Time Zones & Formatting* owns the rules this lesson uses: instants are stored in UTC ([Instants](/lesson/dates-formatting/timestamps/epoch-and-iso)), a due date is a date-only \`YYYY-MM-DD\` value ([Date-Only Fields](/lesson/dates-formatting/calendar-logic/date-only-fields)), a user's "today" is the date of now in their stored IANA zone ([The User's Today](/lesson/dates-formatting/formatting/users-today)), and ranges are half-open ([Ranges and Overlap](/lesson/dates-formatting/calendar-logic/ranges-and-overlap)). Here they meet the filter bar of a list screen.

## A saved view stores the rule, not the dates

"Due today", saved in March, must still mean *today* in June, and must mean Tuesday for a colleague in Tokyo while it is still Monday in New York. So the view stores a **token**, \`{ due: 'today' }\`, and the server resolves it on every request, for the person viewing:

1. **today** is the calendar date of \`now\` in the viewer's stored zone;
2. the token becomes a **half-open** date range \`[from, before)\`;
3. a date-only column compares as text: \`due_date >= ? AND due_date < ?\`.

| token | range |
|---|---|
| \`today\` | \`[today, today + 1)\` |
| \`tomorrow\` | \`[today + 1, today + 2)\` |
| \`next-7-days\` | \`[today, today + 7)\` |
| \`overdue\` | \`due_date < today\`, open tasks only |
| \`none\` | \`due_date IS NULL\` |

### Worked example

\`\`\`js
// 02:30 UTC on 9 March is still 8 March, 22:30, in New York.
const today = localDate(Date.UTC(2026, 2, 9, 2, 30), 'America/New_York'); // '2026-03-08'
dueRange('next-7-days', today); // { from: '2026-03-08', before: '2026-03-15' }
\`\`\`

Line by line: the date comes from the viewer's zone, not the server's and not UTC (UTC would say the 9th). The range ends **before** the 15th, so a task due on the 15th belongs to the next week's window, never to both. Adding days is calendar math on the date string, so month ends, leap days and DST changes cannot shift it.

**Instants are different.** "Created today" filters \`created_at\`, an instant. The day becomes the two instants of local midnight and the next local midnight, converted to UTC, and the query is \`created_at >= ? AND created_at < ?\`. On a DST day those are 23 or 25 hours apart.

### Common mistakes

- Storing the resolved dates in the saved view, so "Due today" freezes on the day it was saved.
- Computing today in the server's zone or in UTC.
- \`BETWEEN\` with an inclusive end, so the boundary day shows up in two windows.
- Turning a due date into an instant (\`new Date('2026-03-08')\` is UTC midnight, which New York displays as 7 March).
`, [
  retrieve('dates-formatting/formatting/today-in-user-zone', quiz({
    slug: 'retrieve-users-today',
    title: 'Whose today?',
    prompt: 'A user whose stored zone is `Asia/Tokyo` (UTC+9) opens "Due today" at `2026-03-09T16:30:00Z`. Which date is *today* for this request?',
    options: [
      '2026-03-10, the date of that instant in Tokyo',
      '2026-03-09, the date of that instant in UTC',
      'The date on the server, which runs in its own zone',
      '2026-03-09, because the instants are stored in UTC',
    ],
    answer: 0,
    hints: ['Add nine hours to 16:30 on 9 March.'],
    explanation: '16:30 UTC plus nine hours is 01:30 on 10 March in Tokyo, so this user\'s today is the 10th. Storing instants in UTC is right, but "today" is a calendar date in the viewer\'s zone, never the server\'s.',
    skills: ['dates-time'],
  })),
  retrieve('dates-formatting/calendar-logic/date-only-fields', quiz({
    slug: 'retrieve-due-date-string',
    title: 'A due date is not an instant',
    prompt: 'A task has `due_date = \'2026-03-08\'`. The list renders it with `new Date(due).toLocaleDateString(\'en-US\', { timeZone: \'America/New_York\' })`. What does a New York user see?',
    options: [
      '3/7/2026, a day early',
      '3/8/2026, as stored',
      '3/9/2026, a day late',
      'Invalid Date, because there is no time part',
    ],
    answer: 0,
    hints: ['A date-only ISO string parses as midnight UTC.'],
    explanation: '`new Date(\'2026-03-08\')` is midnight UTC, which is the evening of 7 March in New York. A due date is a calendar date: keep it as the string, compare it as a string, and display it without converting it to an instant.',
    skills: ['dates-time'],
  })),
  quiz({
    slug: 'quiz-store-the-token',
    title: 'What a saved date filter stores',
    prompt: 'On 1 March a user saves the view "Due in the next 7 days". What should the saved view store?',
    options: [
      'The token `next-7-days`, resolved again on every request',
      'The range `2026-03-01` to `2026-03-08` that was on screen',
      'The ids of the tasks that matched when it was saved',
      'The range as UTC instants, so every zone sees the same rows',
    ],
    answer: 0,
    hints: ['What should the view show when it is opened on 20 March?'],
    explanation: 'A saved view is a rule. Storing the dates freezes it on 1 March, storing ids freezes it completely, and UTC instants ignore that the next seven days start at a different moment in every zone. The token is resolved for each viewer, on each request.',
    skills: ['state-management', 'dates-time'],
  }),
  pureFnEx({
    slug: 'due-range',
    tier: 'core',
    title: 'Turn a date token into a half-open range',
    prompt: `Export \`dueRange(token, today)\`, where \`today\` is a date-only string \`'YYYY-MM-DD'\` (already computed in the viewer's zone). Return:

- \`'today'\` → \`{ from: today, before: <today + 1 day> }\`
- \`'tomorrow'\` → \`{ from: <today + 1>, before: <today + 2> }\`
- \`'next-7-days'\` → \`{ from: today, before: <today + 7> }\`
- \`'overdue'\` → \`{ before: today }\`
- \`'none'\` → \`{ isNull: true }\`
- any other token (including \`'constructor'\`) → \`null\`

Add days with calendar math on the date string (\`Date.UTC(y, m - 1, d + n)\` and \`toISOString().slice(0, 10)\`), so month and year ends work.`,
    fn: 'dueRange',
    starter: S('dueRange(token, today)'),
    solution: DUE_RANGE,
    cases: [
      { args: ['today', '2026-03-08'], expect: { from: '2026-03-08', before: '2026-03-09' } },
      { args: ['tomorrow', '2026-02-28'], expect: { from: '2026-03-01', before: '2026-03-02' } },
      { args: ['next-7-days', '2026-12-28'], expect: { from: '2026-12-28', before: '2027-01-04' } },
      { args: ['next-7-days', '2028-02-25'], expect: { from: '2028-02-25', before: '2028-03-03' } },
      { args: ['today', '2026-03-31'], expect: { from: '2026-03-31', before: '2026-04-01' } },
      { args: ['overdue', '2026-03-08'], expect: { before: '2026-03-08' } },
      { args: ['none', '2026-03-08'], expect: { isNull: true } },
      { args: ['yesterday', '2026-03-08'], expect: null },
      { args: ['constructor', '2026-03-08'], expect: null },
    ],
    hints: [
      'A table from token to a small function keeps each rule on one line; look tokens up with `Object.hasOwn`.',
      'Write `addDays(day, n)`: split the string into numbers, build `new Date(Date.UTC(y, m - 1, d + n))`, and take `toISOString().slice(0, 10)`. `Date.UTC` rolls 32 March over to 1 April for you.',
      'Every range is half-open: `before` is the first day that is **not** included.',
    ],
    explanation: 'Each token is a rule about calendar days, so the result is date-only strings that the query can compare directly. Half-open ranges tile without overlap: today\'s `before` is tomorrow\'s `from`. Using `Date.UTC` as a plain calendar (not as a moment in time) is what keeps month ends and leap years right in every zone.',
    skills: ['dates-time', 'data-transformation'],
  }),
  codeEx({
    slug: 'list-by-due',
    tier: 'core',
    title: 'Query a list by a date token (real SQLite)',
    prompt: `Export \`listByDue(db, ownerId, token, today)\` for \`tasks(id, owner_id, title, due_date TEXT NULL, done INTEGER)\`, where \`due_date\` is a date-only \`'YYYY-MM-DD'\` string. The starter gives you \`dueRange\` from the previous exercise.

- Unknown token → \`null\`.
- Otherwise return the ids of the owner's tasks in the token's range, ordered by \`due_date\`, then \`id\`: \`due_date >= from\` (when there is a \`from\`) and \`due_date < before\`; \`none\` means \`due_date IS NULL\`; \`overdue\` also requires \`done = 0\`.

Use placeholders for every value.`,
    starter: DUE_RANGE.replace('export function dueRange', '// GIVEN\nexport function dueRange') + '\n\n' + S('listByDue(db, ownerId, token, today)'),
    solution: `${DUE_RANGE}

export function listByDue(db, ownerId, token, today) {
  const range = dueRange(token, today);
  if (!range) return null;
  const where = ['owner_id = ?'];
  const params = [ownerId];
  if (range.isNull) where.push('due_date IS NULL');
  else {
    if (range.from) { where.push('due_date >= ?'); params.push(range.from); }
    where.push('due_date < ?');
    params.push(range.before);
    if (token === 'overdue') where.push('done = 0');
  }
  return db.prepare('SELECT id FROM tasks WHERE ' + where.join(' AND ') + ' ORDER BY due_date, id').all(...params).map((row) => row.id);
}`,
    tests: [
      t('today and next 7 days are half-open', `${has('listByDue')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.listByDue(db, 1, 'today', '2026-03-08'), [2, 3]); assert.deepStrictEqual(mod.listByDue(db, 1, 'next-7-days', '2026-03-08'), [2, 3, 4, 5]); assert.deepStrictEqual(mod.listByDue(db, 1, 'next-7-days', '2026-03-09'), [4, 5, 6]); assert.deepStrictEqual(mod.listByDue(db, 1, 'tomorrow', '2026-03-08'), [4]);`),
      t('overdue skips done tasks, none means no date', `${has('listByDue')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.listByDue(db, 1, 'overdue', '2026-03-08'), [1]); assert.deepStrictEqual(mod.listByDue(db, 1, 'none', '2026-03-08'), [7]); assert.equal(mod.listByDue(db, 1, 'someday', '2026-03-08'), null);`),
      t('scoped to the owner', `${has('listByDue')} ${DB} ${TASKS_SQL} assert.deepStrictEqual(mod.listByDue(db, 2, 'today', '2026-03-08'), [8]); assert.deepStrictEqual(mod.listByDue(db, 3, 'today', '2026-03-08'), []);`),
      t('ordered by due date, then id', `${has('listByDue')} ${DB} ${TASKS_SQL} db.exec("INSERT INTO tasks VALUES (10,1,'Early','2026-03-02',0)"); assert.deepStrictEqual(mod.listByDue(db, 1, 'overdue', '2026-03-09'), [1, 10, 2]);`),
      t('values are bound, not concatenated', `${has('listByDue')} ${DB} ${TASKS_SQL} const sqls = []; const orig = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig(sql); }; mod.listByDue(db, 1, 'next-7-days', '2026-03-08'); assert.ok(sqls.every((s) => !/2026|\\b1\\b/.test(s)), 'use placeholders: ' + sqls.join(' | '));`),
    ],
    hints: [
      'Collect WHERE fragments and parameters side by side, starting with the owner.',
      'A date-only column compares as text: `due_date >= ?` and `due_date < ?` with the strings from `dueRange`.',
      'Only `overdue` adds `done = 0`; only `none` uses `IS NULL` and no range.',
    ],
    explanation: 'The range comes from one pure function and the query only compares strings, so the same SQL is right in every zone and on every DST day. `ORDER BY due_date, id` gives a stable order when several tasks share a day. The owner scope is the first condition, as in every list query.',
    skills: ['dates-time', 'injection-defense'],
  }),
  retrieve('dates-formatting/calendar-logic/half-open-overlap', spotEx({
    slug: 'spot-between-week',
    title: 'A task shows up in two weeks',
    prompt: 'The planner shows "This week" and "Next week" side by side. A task due on the 15th appears in **both** columns. (`addDays` is correct and dates are `YYYY-MM-DD` strings.) Click the faulty line.',
    code: code`
      function weekQuery(db, ownerId, monday) {
        const start = monday;
        const end = addDays(monday, 7);
        return db.prepare('SELECT id FROM tasks WHERE owner_id = ? AND due_date BETWEEN ? AND ? ORDER BY due_date, id')
          .all(ownerId, start, end).map((row) => row.id);
      }
    `,
    bugLines: [4],
    hints: ['Is `BETWEEN` inclusive at both ends?'],
    explanation: '`BETWEEN` includes both ends, so the following Monday belongs to this week and to the next. Use the half-open form `due_date >= ? AND due_date < ?`: each window ends where the next one begins.',
    skills: ['dates-time', 'debugging'],
  })),
  retrieve('dates-formatting/timestamps/store-utc-instants', quiz({
    slug: 'retrieve-created-today',
    title: '"Created today" on a DST day',
    prompt: '`created_at` holds UTC instants. A New York user filters "Created today" on 8 March 2026, the day the clocks jump from 02:00 EST to 03:00 EDT. Which condition is right?',
    options: [
      "created_at >= '2026-03-08T05:00:00Z' AND created_at < '2026-03-09T04:00:00Z'",
      "created_at >= '2026-03-08T00:00:00Z' AND created_at < '2026-03-09T00:00:00Z'",
      "created_at >= '2026-03-08T05:00:00Z' AND created_at < '2026-03-09T05:00:00Z'",
      "date(created_at) = '2026-03-08', comparing only the stored date part",
    ],
    answer: 0,
    hints: ['Local midnight is 05:00 UTC before the jump; the next midnight is in EDT (UTC-4).'],
    explanation: 'The local day runs from midnight EST (05:00Z) to midnight EDT (04:00Z the next day): 23 hours. The UTC day is the wrong day for this user, adding 24 hours includes an hour of 9 March, and `date(created_at)` takes the UTC date.',
    skills: ['dates-time'],
  })),
  writtenEx({
    slug: 'explain-date-filters',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: relative date filters',
    prompt: 'In 2–3 sentences, explain what a saved "Due today" view stores and how the server turns it into a query for the person viewing it.',
    solution: 'The view stores the token today, never dates. On each request the server takes the calendar date of now in the viewer\'s stored zone, turns the token into a half-open range [today, tomorrow), and compares the date-only due_date as strings, so the view stays right next month and in every zone.',
    rubric: [
      { id: 'token', label: 'The view stores a relative token, not resolved dates or ids.' },
      { id: 'resolve', label: 'Resolved per request: today in the viewer\'s zone, then a half-open range compared as date strings.' },
      { id: 'why', label: 'Why: stored dates freeze the view, and the server\'s or UTC\'s today is the wrong day for many users.' },
    ],
    hints: ['What is stored, and what happens on each request?'],
    explanation: 'A date filter is a rule about the viewer\'s calendar. Storing the rule and resolving it per request is what keeps saved views correct over time and across zones.',
    skills: ['dates-time', 'state-management'],
  }),
]);

export default dateFilters;
