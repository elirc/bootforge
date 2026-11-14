import { lesson, fnEx, quiz, outputEx, writtenEx, spotEx, matchEx, retrieve, code } from '../_lib.mjs';

// Wave 15 (c13b): date-only fields. A birthday or a due date is a calendar date, not an instant; the arithmetic
// uses UTC only as a zone-free calendar (Date.UTC and the getUTC* getters), never the machine's zone.

const ZONED_HELPER = code`
  // Given: the zone's UTC offset in minutes at an instant, and local wall time -> instant (from the formatting module).
  function offsetMinutes(ms, timeZone) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric',
      day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms);
    const n = (type) => Number(parts.find((p) => p.type === type).value);
    return (Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - ms) / 60000;
  }
  function startOfLocalDay(dateKey, timeZone) {
    const wall = Date.parse(dateKey + 'T00:00:00Z');
    const first = offsetMinutes(wall, timeZone);
    let start = wall - first * 60000;
    const second = offsetMinutes(start, timeZone);
    if (second !== first) start = wall - second * 60000;
    return new Date(start).toISOString();
  }
`;

export const dateOnlyLesson = lesson(
  'date-only-fields',
  'Date-only fields vs instants',
  `
## Two kinds of "date" column

In the SQL course you stored instants as UTC ISO text and money as integer cents ([Money, dates and booleans in SQL](/lesson/sql-data/mutations-and-modeling/money-dates-booleans)). Some fields are not instants at all. A **date-only** value names a day on the calendar, with no time and no zone:

| Field | Kind | Store as |
|---|---|---|
| \`created_at\`, \`paid_at\`, \`starts_at\` | instant | UTC ISO with \`Z\` (\`timestamptz\`) |
| \`birthday\`, \`due_date\`, \`check_in\` | date-only | \`'YYYY-MM-DD'\` text (\`date\` in Postgres) |
| "opens at 09:00" for a shop | local time + zone | \`'09:00'\` plus the shop's IANA zone |

A birthday is May 15 for the person everywhere. Store it as an instant and it moves:

\`\`\`js
const born = new Date('1990-05-15');   // date-only string: parsed as UTC midnight
born.toISOString();                    // '1990-05-15T00:00:00.000Z'
new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium' }).format(born);
// 'May 14, 1990'   (midnight UTC is the evening before in Los Angeles)
\`\`\`

Keep the string. Show it without converting through a zone, and compare it as a string: fixed-width \`YYYY-MM-DD\` values sort in calendar order.

## Calendar math on date-only values

\`Date.UTC\` and the \`getUTC*\` getters work as a **plain calendar**: UTC has no DST, so every UTC day is exactly 24 hours, and the result never depends on the machine.

\`\`\`js
const DAY = 86400000;
const toMs = (ymd) => Date.parse(ymd + 'T00:00:00Z');
const toYmd = (ms) => new Date(ms).toISOString().slice(0, 10);

toYmd(toMs('2024-02-28') + DAY);              // '2024-02-29'
(toMs('2024-03-02') - toMs('2024-02-27')) / DAY; // 4 days
new Date(Date.UTC(2024, 2, 0)).getUTCDate();     // 29: day 0 of March is the last day of February
\`\`\`

Months are calendar units, not a number of days: "one month after January 31" is February 29 in 2024 (clamp to the month's last day), and adding 30 days drifts. \`Date.UTC\` months are 0-based and roll over (\`Date.UTC(2024, 12, 1)\` is January 2025), which makes month arithmetic easy once you clamp the day.

## Parse strictly

\`Date.parse('2024-02-30')\` does not fail: it rolls over to March 1. A form field needs three checks: the **shape** (\`/^\\d{4}-\\d{2}-\\d{2}$/\`), then build the date with \`Date.UTC\` and check that the year, month and day **come back unchanged** (that rejects month 13 and February 30).

## When a date-only value meets the clock

"Due on 2024-03-10" ends at the **user's** midnight. Turn it into an instant only at the moment you need one (a reminder, an overdue query), with the user's zone: the end of the due date is the start of the next local day.

### Common mistakes

- \`new Date(birthday).toISOString()\` stored as an instant, or shown through a zone conversion.
- \`getDate()\`/\`setDate()\` on a parsed date-only value: they use the machine's zone.
- "Add a month" as \`+ 30 * DAY\`.
- Treating "due today" as UTC's today.
`,
  [
    retrieve('sql-data/mutations-and-modeling/money-dates-booleans', quiz({
      slug: 'quiz-columns-for-orders',
      title: 'Columns for an order',
      prompt: 'An `orders` table needs `total` and `paid_at` (when the payment cleared). Which column choice matches the SQL course?',
      options: [
        '`total_cents INTEGER` and `paid_at TEXT` holding a UTC ISO string with `Z`',
        '`total REAL` holding dollars and `paid_at TEXT` holding the local time string',
        '`total_cents INTEGER` and `paid_at TEXT` holding the `YYYY-MM-DD` date only',
        '`total TEXT` like `"$12.50"` and `paid_at INTEGER` holding epoch seconds',
      ],
      answer: 0,
      tier: 'core',
      skills: ['date-only', 'timestamps'],
      explanation:
        'Money is integer cents (floats drift); an instant is UTC ISO text with Z (timestamptz in Postgres). A date-only column would drop the time of an instant, and a local time string has lost its zone. This lesson adds the third case: fields that really are date-only, such as a birthday.',
    })),
    quiz({
      slug: 'quiz-birthday-shift',
      prompt: "A profile stores `birthday: new Date('1990-05-15').toISOString()`. The page shows it with `Intl.DateTimeFormat('en-US', { timeZone: user.timeZone, dateStyle: 'medium' })`. What does a user in Los Angeles see?",
      options: ['May 14, 1990', 'May 15, 1990', 'May 16, 1990', 'Invalid Date'],
      answer: 0,
      skills: ['date-only'],
      explanation:
        'The date-only string parses as UTC midnight, and midnight UTC is 5 PM on May 14 in Los Angeles. Converting a date-only value through a zone moves it for everyone west of UTC. Store and show the string "1990-05-15" as it is.',
    }),
    outputEx({
      slug: 'output-date-only-parse',
      code: code`
        console.log(Date.parse('2024-03-10') === Date.parse('2024-03-10T00:00:00Z'));
        console.log(new Date(Date.parse('2024-02-30T00:00:00Z')).toISOString().slice(0, 10));
        console.log(new Date(Date.UTC(2024, 12, 1)).toISOString().slice(0, 10));
        console.log('2024-03-09' < '2024-03-10', '2024-12-01' < '2024-02-01');
      `,
      difficulty: 2,
      skills: ['date-only'],
      hints: ['A date-only ISO string is read as UTC midnight.', 'Out-of-range days and months roll over instead of failing.', 'Fixed-width YYYY-MM-DD strings compare in calendar order.'],
      explanation:
        'A date-only string parses as UTC midnight, so the first line is true. February 30 rolls over to March 1 rather than failing, which is why parsing needs a round-trip check. Month 12 (0-based) of 2024 is January 2025. And because both strings are fixed-width YYYY-MM-DD, string comparison is calendar comparison: true, then false.',
    }),
    fnEx({
      slug: 'parse-date-only',
      title: 'Parse a date-only form field strictly',
      prompt: code`
        Export \`parseDateOnly(input)\` for a "due date" form field. Return the normalized \`'YYYY-MM-DD'\` string, or \`null\`:
        - Non-strings return \`null\`; trim the string first.
        - The shape must be exactly four digits, dash, two digits, dash, two digits.
        - The date must exist: build it with \`Date.UTC\` and check that year, month and day come back unchanged
          (\`'2023-02-29'\`, \`'2024-04-31'\` and \`'2024-13-01'\` are \`null\`).
      `,
      fn: 'parseDateOnly',
      cases: [
        { args: ['2024-02-29'], expect: '2024-02-29' },
        { args: [' 2024-04-30 '], expect: '2024-04-30' },
        { args: ['2023-02-29'], expect: null },
        { args: ['2024-04-31'], expect: null },
        { args: ['2024-13-01'], expect: null },
        { args: ['2024-00-10'], expect: null },
        { args: ['2024-1-05'], expect: null },
        { args: ['2024-04-30T00:00:00Z'], expect: null },
        { args: [20240430], expect: null },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['date-only', 'crud-validation'],
      starter: 'export function parseDateOnly(input) {\n  // your code here\n}\n',
      solution: code`
        export function parseDateOnly(input) {
          if (typeof input !== 'string') return null;
          const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(input.trim());
          if (!m) return null;
          const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
          const back = new Date(Date.UTC(y, mo - 1, d));
          if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
          return \`\${m[1]}-\${m[2]}-\${m[3]}\`;
        }
      `,
      hints: [
        'An anchored regex with three capture groups checks the shape and hands you the parts.',
        'Date.UTC(year, month - 1, day) rolls impossible dates over (April 31 becomes May 1).',
        'Compare getUTCFullYear, getUTCMonth and getUTCDate with what you asked for; any difference means the date does not exist.',
      ],
      explanation:
        'The shape check rejects junk and date-times; the round trip rejects dates that do not exist, because Date.UTC quietly rolls them into the next month and the parts no longer match. Every step uses UTC as a plain calendar, so nothing depends on the machine. The result is still a string: a due date never becomes an instant here.',
    }),
    fnEx({
      slug: 'add-days-date-only',
      reviewOf: 'dates-formatting/calendar-logic/date-only-fields/due-ends-at',
      title: 'Add days to a date-only value',
      prompt: 'Export `addDays(ymd, n)`: the `\'YYYY-MM-DD\'` date `n` calendar days after `ymd` (`n` may be negative). Use UTC as a plain calendar; the machine zone must not matter.',
      fn: 'addDays',
      cases: [
        { args: ['2024-02-28', 1], expect: '2024-02-29' },
        { args: ['2024-02-28', 2], expect: '2024-03-01' },
        { args: ['2024-12-31', 1], expect: '2025-01-01' },
        { args: ['2024-03-01', -1], expect: '2024-02-29' },
        { args: ['2024-03-09', 1], expect: '2024-03-10' },
      ],
      difficulty: 2,
      skills: ['date-only'],
      starter: 'export function addDays(ymd, n) {\n  // your code here\n}\n',
      solution: code`
        export function addDays(ymd, n) {
          const ms = Date.parse(ymd + 'T00:00:00Z') + n * 86400000;
          return new Date(ms).toISOString().slice(0, 10);
        }
      `,
      hints: ['Read the date as UTC midnight with Date.parse(ymd + "T00:00:00Z").', 'A UTC day is always 86,400,000 ms; slice(0, 10) of toISOString gives the date back.'],
      explanation:
        'UTC midnight plus whole days is exact because UTC has no DST: March 9 to March 10 is 24 hours here even though it is 23 hours in New York. Doing the same with getDate/setDate would use the machine\'s zone, and a date-only value has no zone to use.',
    }),
    fnEx({
      slug: 'add-months-clamped',
      title: 'Add months, clamping to the month end',
      prompt: code`
        Export \`addMonths(ymd, n)\`: the date \`n\` calendar months after \`ymd\` (\`n\` may be negative), as \`'YYYY-MM-DD'\`.
        When the target month is shorter, clamp to its last day: one month after \`'2024-01-31'\` is \`'2024-02-29'\`.
      `,
      fn: 'addMonths',
      cases: [
        { args: ['2024-01-31', 1], expect: '2024-02-29' },
        { args: ['2023-01-31', 1], expect: '2023-02-28' },
        { args: ['2024-03-31', -1], expect: '2024-02-29' },
        { args: ['2024-10-31', 4], expect: '2025-02-28' },
        { args: ['2024-08-31', 1], expect: '2024-09-30' },
        { args: ['2024-01-15', -1], expect: '2023-12-15' },
        { args: ['2024-05-15', 12], expect: '2025-05-15' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['date-only', 'calendar-logic'],
      starter: 'export function addMonths(ymd, n) {\n  // your code here\n}\n',
      solution: code`
        export function addMonths(ymd, n) {
          const [y, m, d] = ymd.split('-').map(Number);
          const first = new Date(Date.UTC(y, m - 1 + n, 1));
          const year = first.getUTCFullYear();
          const month = first.getUTCMonth();
          const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
          return new Date(Date.UTC(year, month, Math.min(d, lastDay))).toISOString().slice(0, 10);
        }
      `,
      hints: [
        'Move to day 1 of the target month first: Date.UTC(y, m - 1 + n, 1) handles year rollover in both directions.',
        'Day 0 of the following month is the last day of the target month.',
        'Use Math.min(originalDay, lastDay) for the day.',
      ],
      explanation:
        'Jumping to day 1 of the target month first avoids the rollover trap: Date.UTC(2024, 1, 31) would land on March 2. Then the day-0 trick gives the month length and Math.min clamps, which is the rule billing systems use for "monthly on the 31st" (and the rule Temporal\'s overflow: "constrain" applies). Adding 30 days instead would drift a day or two every month.',
    }),
    fnEx({
      slug: 'days-between',
      title: 'Days between two dates',
      prompt: 'Export `daysBetween(fromYmd, toYmd)`: the number of calendar days from `fromYmd` to `toYmd` (negative when `toYmd` is earlier). Both are `\'YYYY-MM-DD\'`.',
      fn: 'daysBetween',
      cases: [
        { args: ['2024-02-27', '2024-03-02'], expect: 4 },
        { args: ['2024-03-09', '2024-03-11'], expect: 2 },
        { args: ['2024-12-31', '2024-01-01'], expect: -365 },
        { args: ['2023-01-01', '2024-01-01'], expect: 365 },
      ],
      difficulty: 2,
      skills: ['date-only'],
      starter: 'export function daysBetween(fromYmd, toYmd) {\n  // your code here\n}\n',
      solution: code`
        export function daysBetween(fromYmd, toYmd) {
          return (Date.parse(toYmd + 'T00:00:00Z') - Date.parse(fromYmd + 'T00:00:00Z')) / 86400000;
        }
      `,
      hints: ['Subtract the two UTC midnights and divide by one day in ms.', 'The result is always a whole number because UTC days are all 24 hours.'],
      explanation:
        'Two UTC midnights are always a whole number of days apart, so the division is exact. The second case spans New York\'s 23-hour day, which does not matter here: date-only values do not live in New York. 2024 is a leap year, so the third case is -365 (December 31 back to January 1) and the fourth is 365 days.',
    }),
    fnEx({
      slug: 'age-on',
      title: 'Age on a given day',
      prompt: code`
        Export \`ageOn(birthYmd, todayYmd)\`: the person's age in whole years on \`todayYmd\`. Both are \`'YYYY-MM-DD'\`.
        Someone born on February 29 turns a year older on March 1 in years without a February 29.
      `,
      fn: 'ageOn',
      cases: [
        { args: ['1990-05-15', '2024-05-14'], expect: 33 },
        { args: ['1990-05-15', '2024-05-15'], expect: 34 },
        { args: ['2000-02-29', '2023-02-28'], expect: 22 },
        { args: ['2000-02-29', '2023-03-01'], expect: 23 },
        { args: ['2000-02-29', '2024-02-29'], expect: 24 },
      ],
      difficulty: 2,
      skills: ['date-only'],
      starter: 'export function ageOn(birthYmd, todayYmd) {\n  // your code here\n}\n',
      solution: code`
        export function ageOn(birthYmd, todayYmd) {
          const years = Number(todayYmd.slice(0, 4)) - Number(birthYmd.slice(0, 4));
          return todayYmd.slice(5) >= birthYmd.slice(5) ? years : years - 1;
        }
      `,
      hints: ['Subtract the years first.', 'The birthday has happened this year when today\'s "MM-DD" is at least the birth "MM-DD": compare the strings.'],
      explanation:
        'Age is a calendar question, so it needs no milliseconds: compare the "MM-DD" parts as strings. "02-28" < "02-29" keeps a leap-day baby at 22 on February 28, 2023, and "03-01" >= "02-29" makes them 23 on March 1. Dividing elapsed milliseconds by 365.25 days gets birthdays wrong by a day now and then.',
    }),
    spotEx({
      slug: 'spot-birthday-as-instant',
      title: 'Birthdays a day early',
      prompt: 'Users in the Americas see their birthday one day early on their profile. Click the line that causes it.',
      code: code`
        export function saveProfile(db, userId, form) {
          const birthday = new Date(form.birthday).toISOString();
          return db.update('users', userId, { name: form.name.trim(), birthday });
        }

        export function showBirthday(user, timeZone) {
          return new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'long' }).format(new Date(user.birthday));
        }
      `,
      bugLines: [2],
      skills: ['date-only'],
      hints: ['What instant does new Date("1990-05-15") represent?'],
      explanation:
        'Line 2 turns the date-only field into UTC midnight, an instant. Shown in any zone west of UTC, that instant falls on the previous evening, so the birthday moves back a day. Store the validated \'YYYY-MM-DD\' string; showBirthday then formats the string\'s own parts (or uses timeZone: \'UTC\' as a plain calendar) instead of converting it through the user\'s zone.',
    }),
    matchEx({
      slug: 'match-field-kinds',
      title: 'Instant, date-only, or local time?',
      prompt: 'Match each field with how to store it.',
      pairs: [
        ['`comments.created_at`', 'UTC instant (ISO with Z)'],
        ['`users.birthday`', "date-only 'YYYY-MM-DD'"],
        ['`sessions.ttl_ms` (24 hours)', 'exact duration in milliseconds'],
        ['`shops.opens_at` ("09:00" every day)', 'local time plus the IANA zone'],
        ['`users.time_zone`', "IANA id such as 'Europe/Paris'"],
      ],
      difficulty: 2,
      skills: ['date-only', 'time-zones'],
      explanation:
        'An instant happened at one moment for everyone; a date-only value names a calendar day; an opening hour is a wall-clock time that repeats in one place, so it needs that place\'s zone. The zone itself is stored as an IANA id. Mixing these up is the source of most "off by a day" and "off by an hour" bugs.',
    }),
    writtenEx({
      slug: 'explain-date-only',
      title: 'Explain: date-only fields',
      tier: 'core',
      difficulty: 2,
      skills: ['date-only'],
      prompt: 'In 2–3 sentences, explain how to store and compute with a date-only field such as a birthday or a due date, and why storing it as a UTC instant goes wrong.',
      solution:
        'Store it as a YYYY-MM-DD string (a date column), compare it as a string, and do day or month arithmetic with Date.UTC as a zone-free calendar. Stored as an instant it becomes UTC midnight, which is the previous day for anyone west of UTC, so birthdays and due dates shift; convert to an instant only when needed, with the user\'s zone.',
      rubric: [
        { id: 'store-string', label: 'Says to store YYYY-MM-DD (a date column), not an instant.' },
        { id: 'math', label: 'Says calendar math uses Date.UTC/getUTC* as a plain calendar (or string comparison), never the machine zone.' },
        { id: 'why', label: 'Explains the why: as an instant it is UTC midnight, the previous day west of UTC, so the date shifts.' },
      ],
      hints: ['What time is 1990-05-15T00:00:00Z in Los Angeles?'],
      explanation: 'A date-only value is a label for a day on the calendar. It only meets a zone at the moment it has to become an instant, such as "send the reminder when the due date ends for this user".',
    }),
    fnEx({
      slug: 'due-ends-at',
      title: 'Challenge: when does a due date end for this user?',
      prompt: code`
        Export \`dueEndsAt(dueDate, timeZone)\` returning the instant (canonical ISO) when \`dueDate\` (\`'YYYY-MM-DD'\`) ends for a user
        in \`timeZone\`: the start of the next local day. \`offsetMinutes\` and \`startOfLocalDay\` are given in the starter.
      `,
      fn: 'dueEndsAt',
      cases: [
        { args: ['2024-03-09', 'America/New_York'], expect: '2024-03-10T05:00:00.000Z' },
        { args: ['2024-03-10', 'America/New_York'], expect: '2024-03-11T04:00:00.000Z' },
        { args: ['2024-11-03', 'America/New_York'], expect: '2024-11-04T05:00:00.000Z' },
        { args: ['2024-03-31', 'Asia/Tokyo'], expect: '2024-03-31T15:00:00.000Z' },
        { args: ['2024-02-28', 'UTC'], expect: '2024-02-29T00:00:00.000Z' },
      ],
      difficulty: 3,
      skills: ['date-only', 'time-zones'],
      starter: `${ZONED_HELPER}\n\nexport function dueEndsAt(dueDate, timeZone) {\n  // your code here\n}\n`,
      solution: `${ZONED_HELPER}\n\n` + code`
        export function dueEndsAt(dueDate, timeZone) {
          const next = new Date(Date.parse(dueDate + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
          return startOfLocalDay(next, timeZone);
        }
      `,
      hints: [
        'First do the calendar step on the date-only value: the next date, with UTC as a plain calendar.',
        'Then cross into instants once, with the user\'s zone: startOfLocalDay(next, timeZone).',
      ],
      explanation:
        'The two steps stay separate: date-only arithmetic first (the next calendar date), then one conversion into an instant with the user\'s zone. The 2024-03-10 case is New York\'s 23-hour day, so it ends 23 hours after it started; doing "start + 24 hours" would be an hour late. This instant is what an overdue query or a reminder job compares against.',
    }),
  ]
);
