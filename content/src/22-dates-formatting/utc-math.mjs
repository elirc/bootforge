import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: epoch arithmetic ----------

const epochArithmeticLesson = lesson(
  'epoch-arithmetic',
  'Adding and subtracting time',
  `
## Time math is number math

Because a \`Date\` is just epoch milliseconds, adding time is adding milliseconds. Name the unit constants once and the code reads like the sentence it implements:

\`\`\`js
const MINUTE = 60 * 1000;      // 60,000
const HOUR = 60 * MINUTE;      // 3,600,000
const DAY = 24 * HOUR;         // 86,400,000

function addDays(iso, n) {
  return new Date(Date.parse(iso) + n * DAY).toISOString();
}
addDays('2024-02-28T12:00:00Z', 1); // '2024-02-29T12:00:00.000Z'
\`\`\`

Line by line: \`Date.parse\` converts the fixed UTC instant to a number; \`n * DAY\` is the offset in ms (negative \`n\` subtracts); wrapping in \`new Date\` and calling \`toISOString\` converts back. Notice the result: the day after February 28th, 2024 is the 29th — epoch arithmetic gets leap years right *for free*, because it never thinks about calendars at all. Month boundaries, year boundaries, leap days: all just milliseconds.

Differences work the same way in reverse: \`(Date.parse(b) - Date.parse(a)) / DAY\` measures days between two instants, and \`Math.floor\` of that counts *completed* days.

### Common mistakes

- **Typo-ing the constants**: \`86400000\` has a lot of zeros. Derive them (\`24 * 60 * 60 * 1000\`) instead of typing the literal.
- **Local-time setters**: \`setDate()\`/\`setHours()\` operate in the machine's local timezone, where a DST transition makes "add one day" sometimes 23 or 25 hours. Epoch arithmetic in UTC has no DST and is identical on every machine.
- **Rounding differences wrong**: 36 hours is 1.5 days — decide explicitly whether your function floors, ceils, or returns the exact fraction, and say so in its name or docs.
`,
  [
    quiz({
      slug: 'quiz-ms-per-day',
      prompt: 'How many milliseconds are in one day?',
      options: ['86,400,000', '3,600,000', '1,440,000', '604,800,000'],
      answer: 0,
      skills: ['date-math'],
      explanation:
        '24 hours × 60 minutes × 60 seconds × 1000 ms = 86,400,000. The other options are one hour (3,600,000), 1440 seconds in ms, and one week (604,800,000). Deriving the constant from its factors beats memorizing zeros.',
    }),
    outputEx({
      slug: 'output-add-hours',
      code: code`
        const HOUR = 60 * 60 * 1000;
        const start = Date.parse('2024-03-10T22:00:00Z');
        console.log(new Date(start + 3 * HOUR).toISOString());
        console.log(new Date(start - 24 * HOUR).toISOString());
      `,
      skills: ['date-math'],
      hints: ['22:00 plus 3 hours crosses midnight into the next date.'],
      explanation:
        'Adding 3 hours to 22:00Z crosses midnight: 01:00Z on March 11. Subtracting 24 hours lands on March 9 at the same clock time. The arithmetic never special-cases the midnight boundary — the rollover falls out of the epoch representation.',
    }),
    ...variants(
      [
        {
          slug: 'add-minutes', fn: 'addMinutes',
          desc: 'returns the canonical ISO instant `n` minutes after `iso` (negative `n` subtracts) (args: iso, n)',
          cases: [
            { args: ['2024-03-10T12:00:00Z', 30], expect: '2024-03-10T12:30:00.000Z' },
            { args: ['2024-03-10T23:45:00Z', 30], expect: '2024-03-11T00:15:00.000Z' },
            { args: ['2024-03-10T00:10:00Z', -20], expect: '2024-03-09T23:50:00.000Z' },
          ],
          sol: "export function addMinutes(iso, n) {\n  return new Date(Date.parse(iso) + n * 60000).toISOString();\n}",
          nudge: "Work in epoch ms: parse, add, and serialise back with toISOString.",
          hint: 'One minute is 60,000 ms.',
          why: 'Parse, add n × 60,000 ms, serialize. The midnight-crossing cases need no special handling: the epoch number simply grows past the day boundary and toISOString renders whatever date that lands on.',
        },
        {
          slug: 'add-hours', fn: 'addHours',
          desc: 'returns the canonical ISO instant `n` hours after `iso` (negative `n` subtracts) (args: iso, n)',
          cases: [
            { args: ['2024-03-10T12:00:00Z', 5], expect: '2024-03-10T17:00:00.000Z' },
            { args: ['2024-12-31T23:00:00Z', 2], expect: '2025-01-01T01:00:00.000Z' },
            { args: ['2024-01-01T01:00:00Z', -2], expect: '2023-12-31T23:00:00.000Z' },
          ],
          sol: "export function addHours(iso, n) {\n  return new Date(Date.parse(iso) + n * 3600000).toISOString();\n}",
          hint: 'One hour is 3,600,000 ms; year boundaries are not special.',
          why: 'Same pattern with a bigger constant. Both year-boundary cases (into 2025, back into 2023) work untouched because a year boundary is just another millisecond on the number line.',
        },
        {
          slug: 'add-days', fn: 'addDays',
          desc: 'returns the canonical ISO instant `n` days (24-hour periods) after `iso` (args: iso, n)',
          cases: [
            { args: ['2024-03-10T12:00:00Z', 5], expect: '2024-03-15T12:00:00.000Z' },
            { args: ['2024-02-28T12:00:00Z', 1], expect: '2024-02-29T12:00:00.000Z' },
            { args: ['2024-01-30T00:00:00Z', 3], expect: '2024-02-02T00:00:00.000Z' },
            { args: ['2024-03-01T00:00:00Z', -1], expect: '2024-02-29T00:00:00.000Z' },
          ],
          sol: "export function addDays(iso, n) {\n  return new Date(Date.parse(iso) + n * 86400000).toISOString();\n}",
          nudge: "Here a day means exactly 24 hours, so this is the addMinutes pattern with a bigger unit.",
          hint: 'One day is 86,400,000 ms.',
          why: 'Epoch arithmetic handles the leap day in both directions — Feb 28 + 1 lands on Feb 29, and Mar 1 − 1 also lands on Feb 29 — without a single calendar check. In UTC every day is exactly 86,400,000 ms, which is precisely why this course never uses local-time methods.',
        },
        {
          slug: 'add-weeks', fn: 'addWeeks',
          desc: 'returns the canonical ISO instant `n` weeks after `iso` (args: iso, n)',
          cases: [
            { args: ['2024-03-10T12:00:00Z', 2], expect: '2024-03-24T12:00:00.000Z' },
            { args: ['2024-12-25T00:00:00Z', 1], expect: '2025-01-01T00:00:00.000Z' },
            { args: ['2024-01-08T00:00:00Z', -1], expect: '2024-01-01T00:00:00.000Z' },
          ],
          sol: "export function addWeeks(iso, n) {\n  return new Date(Date.parse(iso) + n * 7 * 86400000).toISOString();\n}",
          hint: 'A week is 7 × 86,400,000 ms.',
          why: 'A week is a fixed 604,800,000 ms in UTC, so weekly recurrence is pure multiplication. One pleasant property: adding whole weeks never changes the day of the week, which later powers "same meeting, next week" logic.',
        },
        {
          slug: 'hours-between', fn: 'hoursBetween',
          desc: 'returns the SIGNED exact number of hours from `aIso` to `bIso` (negative when b is earlier) (args: aIso, bIso)',
          cases: [
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T12:00:00Z'], expect: 2 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T09:00:00Z'], expect: -3 },
            { args: ['2024-03-10T00:00:00Z', '2024-03-11T02:00:00Z'], expect: 26 },
          ],
          sol: "export function hoursBetween(aIso, bIso) {\n  return (Date.parse(bIso) - Date.parse(aIso)) / 3600000;\n}",
          nudge: "The sign matters: b before a must give a negative result, so watch the subtraction order.",
          hint: 'Subtract b − a (in that order) and divide by an hour in ms.',
          why: 'Keeping the sign tells callers the direction as well as the distance — negative means b precedes a. The 26-hour case shows why durations should not round-trip through "days + hours" prematurely: 26 is more honest than "1 day 2 hours" for arithmetic.',
        },
        {
          slug: 'full-days-between', fn: 'fullDaysBetween',
          desc: 'returns the number of COMPLETED 24-hour days from `aIso` to a later-or-equal `bIso` (floor the fraction) (args: aIso, bIso)',
          cases: [
            { args: ['2024-03-10T18:00:00Z', '2024-03-12T06:00:00Z'], expect: 1 },
            { args: ['2024-03-10T00:00:00Z', '2024-03-12T00:00:00Z'], expect: 2 },
            { args: ['2024-03-10T00:00:00Z', '2024-03-10T23:59:59Z'], expect: 0 },
            { args: ['2024-02-01T00:00:00Z', '2024-03-01T00:00:00Z'], expect: 29 },
          ],
          sol: "export function fullDaysBetween(aIso, bIso) {\n  return Math.floor((Date.parse(bIso) - Date.parse(aIso)) / 86400000);\n}",
          nudge: "Only completed days count, so 1.9 days is 1.",
          hint: 'Divide the ms gap by 86,400,000 and Math.floor it.',
          why: 'Math.floor counts only fully elapsed 24-hour periods: 36 hours is 1 completed day, and 23:59:59 of progress is still 0. The February case quietly confirms 2024 is a leap year — 29 days separate the month boundaries.',
        },
        {
          slug: 'minutes-between', fn: 'minutesBetween',
          desc: 'returns the SIGNED exact number of minutes from `aIso` to `bIso` (args: aIso, bIso)',
          cases: [
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T13:30:00Z'], expect: 90 },
            { args: ['2024-03-10T12:45:00Z', '2024-03-10T12:00:00Z'], expect: -45 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-11T12:00:00Z'], expect: 1440 },
          ],
          sol: "export function minutesBetween(aIso, bIso) {\n  return (Date.parse(bIso) - Date.parse(aIso)) / 60000;\n}",
          hint: 'Same as hoursBetween with the minute constant.',
          why: 'The unit constant is the only thing that changes across these difference functions — a strong hint to define MINUTE/HOUR/DAY once per module. Signed results compose well: a negative answer flows correctly through further arithmetic.',
        },
        {
          slug: 'shift-all', fn: 'shiftAllByHours',
          desc: 'takes an array of ISO instants and returns a NEW array with each shifted by `hours`, in canonical form (args: isoList, hours)',
          cases: [
            { args: [['2024-03-10T12:00:00Z', '2024-03-10T23:30:00Z'], 1], expect: ['2024-03-10T13:00:00.000Z', '2024-03-11T00:30:00.000Z'] },
            { args: [['2024-01-01T00:00:00Z'], -1], expect: ['2023-12-31T23:00:00.000Z'] },
            { args: [[], 5], expect: [] },
          ],
          sol: code`
            export function shiftAllByHours(isoList, hours) {
              return isoList.map((iso) => new Date(Date.parse(iso) + hours * 3600000).toISOString());
            }
          `,
          nudge: "Apply the same single-instant shift to every element and return the new array.",
          hint: 'map each element through the parse → add → toISOString pipeline.',
          why: 'Lifting single-instant arithmetic over a list is just map — no loop bookkeeping. Rescheduling every reminder after a deadline slip is exactly this one-liner in real CRUD apps.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          skills: ['date-math', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          starter: `export function ${p.fn}(/* ... */) {\n  // epoch arithmetic: parse → add/subtract ms → toISOString\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'trial-days-left',
      title: 'Trial days remaining',
      prompt: code`
        A free trial starts at \`startIso\` and lasts \`trialDays\` 24-hour days. Export \`trialDaysLeft(startIso, trialDays, nowIso)\`
        returning the number of days to show on the "N days left" banner at the injected \`nowIso\`:
        - Round any partial day UP (1 day and 1 hour left shows 2).
        - At or after the trial's end instant, show \`0\` (never a negative number).
        Never call \`Date.now()\`.
      `,
      fn: 'trialDaysLeft',
      cases: [
        { args: ['2024-03-01T10:00:00Z', 14, '2024-03-01T10:00:00Z'], expect: 14 },
        { args: ['2024-03-01T10:00:00Z', 14, '2024-03-14T09:00:00Z'], expect: 2 },
        { args: ['2024-03-01T10:00:00Z', 14, '2024-03-15T09:59:59Z'], expect: 1 },
        { args: ['2024-03-01T10:00:00Z', 14, '2024-03-15T10:00:00Z'], expect: 0 },
        { args: ['2024-03-01T10:00:00Z', 14, '2024-04-01T00:00:00Z'], expect: 0 },
        { args: ['2024-02-28T00:00:00Z', 2, '2024-02-29T12:00:00Z'], expect: 1 },
      ],
      difficulty: 2,
      skills: ['date-math', 'timestamps'],
      reviewOf: 'dates-formatting/utc-math/epoch-arithmetic/session-expiry',
      starter: 'export function trialDaysLeft(startIso, trialDays, nowIso) {\n  // end = start + trialDays days; remaining = end - now\n}\n',
      solution: code`
        export function trialDaysLeft(startIso, trialDays, nowIso) {
          const DAY = 86400000;
          const end = Date.parse(startIso) + trialDays * DAY;
          const remaining = Math.max(0, end - Date.parse(nowIso));
          return Math.ceil(remaining / DAY);
        }
      `,
      hints: [
        'Compute the end instant first: start + trialDays × 86,400,000.',
        'Clamp the remaining milliseconds at 0 BEFORE dividing, then Math.ceil the days.',
      ],
      explanation:
        'Same expiry arithmetic as the session challenge (an end instant is the start plus a TTL), but the question changes from "expired yet?" to "how much is left, for display?". Rounding up is the honest banner choice: with 1 hour remaining the user still has part of a day, so "0 days left" would look like the trial had already ended. Clamping before dividing keeps finished trials at exactly 0 instead of a negative count (or -0), and the exact-boundary case shows that the end instant itself counts as over.',
    }),
    codeEx({
      slug: 'session-expiry',
      title: 'Challenge: session expiry',
      prompt: code`
        Sessions expire a fixed number of seconds after creation. Export BOTH:
        - \`expiresAt(createdIso, ttlSeconds)\` — canonical ISO instant when the session expires.
        - \`isExpired(createdIso, ttlSeconds, nowIso)\` — \`true\` when \`nowIso\` is AT or AFTER the expiry instant, \`false\` when strictly before.
        \`nowIso\` is injected — never call \`Date.now()\`.
      `,
      difficulty: 3,
      skills: ['date-math', 'timestamps'],
      starter: code`
        export function expiresAt(createdIso, ttlSeconds) {
          // created + ttl, as canonical ISO
        }

        export function isExpired(createdIso, ttlSeconds, nowIso) {
          // compare now against the expiry instant
        }
      `,
      solution: code`
        export function expiresAt(createdIso, ttlSeconds) {
          return new Date(Date.parse(createdIso) + ttlSeconds * 1000).toISOString();
        }

        export function isExpired(createdIso, ttlSeconds, nowIso) {
          return Date.parse(nowIso) >= Date.parse(expiresAt(createdIso, ttlSeconds));
        }
      `,
      tests: [
        { name: 'expiresAt adds the ttl', code: "assert.equal(typeof mod.expiresAt, 'function', 'export a function named expiresAt'); assert.equal(mod.expiresAt('2024-03-10T12:00:00Z', 3600), '2024-03-10T13:00:00.000Z');" },
        { name: 'expiresAt crosses midnight', code: "assert.equal(mod.expiresAt('2024-03-10T23:30:00Z', 7200), '2024-03-11T01:30:00.000Z');" },
        { name: 'isExpired is false strictly before expiry', code: "assert.equal(typeof mod.isExpired, 'function', 'export a function named isExpired'); assert.equal(mod.isExpired('2024-03-10T12:00:00Z', 3600, '2024-03-10T12:59:59Z'), false);" },
        { name: 'isExpired is true exactly at expiry', code: "assert.equal(mod.isExpired('2024-03-10T12:00:00Z', 3600, '2024-03-10T13:00:00Z'), true);" },
        { name: 'isExpired is true well after expiry', code: "assert.equal(mod.isExpired('2024-03-10T12:00:00Z', 3600, '2024-03-11T00:00:00Z'), true);" },
      ],
      hints: [
        'ttl is in seconds; the epoch is in milliseconds.',
        'Define isExpired in terms of expiresAt (or the same arithmetic) so the two can never disagree.',
        '"At or after" means >= — the boundary instant counts as expired.',
      ],
      explanation:
        'expiresAt is the familiar parse → add → serialize pipeline with a seconds-to-ms conversion at the boundary. Building isExpired on top of expiresAt keeps one source of truth for the expiry rule — if the TTL semantics ever change, only one function moves. The >= boundary is a deliberate contract choice (expiry instant counts as expired) and the test pins it so refactors cannot silently flip it.',
    }),
  ]
);

// ---------- Lesson: calendar fields in UTC ----------

const calendarFieldsLesson = lesson(
  'calendar-fields',
  'Calendar fields in UTC',
  `
## Reading the calendar, UTC-only

Epoch math handles *distances*; for anything calendar-shaped — "what weekday?", "first of the month", "how many days in February?" — you need the UTC field getters and the \`Date.UTC\` constructor:

\`\`\`js
const d = new Date('2024-03-10T18:30:00Z');
d.getUTCFullYear(); // 2024
d.getUTCMonth();    // 2  — months are 0-based: March is 2!
d.getUTCDate();     // 10 — day of month
d.getUTCDay();      // 0  — day of WEEK: 0 is Sunday
\`\`\`

Walk through it: \`getUTCMonth\` returns 0–11, \`getUTCDate\` is the day-of-month, and \`getUTCDay\` is the day-of-week starting at Sunday = 0. \`Date\` vs \`Day\` is one letter and an entirely different meaning — read those two lines twice.

Going the other way, \`Date.UTC(year, month0, day, hour, ...)\` builds epoch millis from UTC fields. It also enables a famous trick: **day 0 of next month is the last day of this month**, so

\`\`\`js
new Date(Date.UTC(2024, 2, 0)).getUTCDate(); // 29 — Feb 2024 has 29 days
\`\`\`

(month 2 = March; day 0 steps back to February's last day). That one expression answers both "days in month" and "is this a leap year?".

### Common mistakes

- Using \`getMonth()\`/\`getDay()\` (local) instead of the UTC versions — results change with the machine's timezone.
- Forgetting months are 0-based in \`getUTCMonth\` and \`Date.UTC\`, but day-of-month is 1-based. The mismatch is historical and permanent.
- Hand-rolling leap-year rules and forgetting the century exceptions: 1900 was NOT a leap year, 2000 was. (Divisible by 4, except centuries, except every 400.)
`,
  [
    quiz({
      slug: 'quiz-month-index',
      prompt: "What does `new Date('2024-03-10T00:00:00Z').getUTCMonth()` return?",
      options: ['2', '3', '03', '10'],
      answer: 0,
      skills: ['calendar-fields'],
      explanation:
        'getUTCMonth is 0-based: January is 0, so March is 2. It also returns a number, never a padded string. The 1-based human value needs an explicit + 1 — the most common off-by-one in all date code.',
    }),
    outputEx({
      slug: 'output-utc-getters',
      code: code`
        const d = new Date('2024-02-29T15:45:00Z');
        console.log(d.getUTCFullYear());
        console.log(d.getUTCMonth());
        console.log(d.getUTCDate());
        console.log(d.getUTCDay());
      `,
      skills: ['calendar-fields'],
      hints: ['Month is 0-based; getUTCDay is day-of-week (0 = Sunday). Feb 29, 2024 was a Thursday.'],
      explanation:
        'Year 2024; month 1 because February is index 1; date 29 (the leap day); and day 4 because Feb 29, 2024 fell on a Thursday (Sunday = 0). getUTCDate and getUTCDay differ by one letter but answer completely different questions.',
    }),
    ...variants(
      [
        {
          slug: 'day-of-week-name', fn: 'dayOfWeekName',
          desc: "returns the English weekday name ('Sunday'...'Saturday') of an ISO instant, judged in UTC",
          cases: [
            { args: ['2024-03-10T00:00:00Z'], expect: 'Sunday' },
            { args: ['1970-01-01T00:00:00Z'], expect: 'Thursday' },
            { args: ['2024-12-25T12:00:00Z'], expect: 'Wednesday' },
          ],
          sol: code`
            const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
            export function dayOfWeekName(iso) {
              return NAMES[new Date(iso).getUTCDay()];
            }
          `,
          nudge: "There is a UTC getter that returns 0-6 starting from Sunday.",
          hint: 'Index a fixed names array with getUTCDay().',
          why: 'getUTCDay returns 0–6 with Sunday first, so a parallel array of names turns the number into a label with no conditionals. A fixed array also keeps output independent of any locale machinery. Fun fact pinned by the second case: the Unix epoch began on a Thursday.',
        },
        {
          slug: 'is-weekend', fn: 'isWeekend',
          desc: 'returns `true` when the instant falls on Saturday or Sunday in UTC',
          cases: [
            { args: ['2024-03-09T10:00:00Z'], expect: true },
            { args: ['2024-03-10T23:59:59Z'], expect: true },
            { args: ['2024-03-11T00:00:00Z'], expect: false },
          ],
          sol: code`
            export function isWeekend(iso) {
              const day = new Date(iso).getUTCDay();
              return day === 0 || day === 6;
            }
          `,
          hint: 'Weekend means getUTCDay() of 0 or 6.',
          why: 'Saturday is 6 and Sunday is 0 — the week wraps around, so the check is two equality tests rather than a range. The last two cases sit one second apart across the Sunday/Monday boundary, pinning that the UTC date (not some local date) decides.',
        },
        {
          slug: 'start-of-day', fn: 'startOfDayUtc',
          desc: 'returns the canonical ISO instant for 00:00:00.000 UTC on the same UTC date as `iso`',
          cases: [
            { args: ['2024-03-10T18:30:45Z'], expect: '2024-03-10T00:00:00.000Z' },
            { args: ['2024-02-29T23:59:59Z'], expect: '2024-02-29T00:00:00.000Z' },
            { args: ['2024-06-01T00:00:00Z'], expect: '2024-06-01T00:00:00.000Z' },
          ],
          sol: code`
            export function startOfDayUtc(iso) {
              const d = new Date(iso);
              return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString();
            }
          `,
          nudge: "Keep the UTC year, month and date and throw away the time fields.",
          hint: 'Rebuild the instant from year/month/date only — Date.UTC fills the time with zeros.',
          why: 'Reading just the Y/M/D fields and rebuilding with Date.UTC zeroes the time components in one step. This "truncate to midnight" operation is the foundation of daily grouping, date-equality checks, and the day-boundary logic later in this course.',
        },
        {
          slug: 'end-of-day', fn: 'endOfDayUtc',
          desc: 'returns the canonical ISO instant for 23:59:59.999 UTC on the same UTC date as `iso`',
          cases: [
            { args: ['2024-03-10T08:15:00Z'], expect: '2024-03-10T23:59:59.999Z' },
            { args: ['2024-02-29T00:00:00Z'], expect: '2024-02-29T23:59:59.999Z' },
            { args: ['2024-12-31T12:00:00Z'], expect: '2024-12-31T23:59:59.999Z' },
          ],
          sol: code`
            export function endOfDayUtc(iso) {
              const d = new Date(iso);
              return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - 1).toISOString();
            }
          `,
          nudge: "The last millisecond of today is one millisecond before tomorrow starts.",
          hint: 'Start of the NEXT day minus 1 ms — Date.UTC happily accepts day 32.',
          why: 'Next-midnight-minus-one-millisecond is more robust than hand-writing 23:59:59.999, and Date.UTC normalizes out-of-range fields (Dec 31 + 1 day rolls into Jan 1) so month and year boundaries cost nothing. For range queries, though, prefer half-open [start, nextStart) over inclusive .999 endpoints.',
        },
        {
          slug: 'is-leap-year', fn: 'isLeapYear',
          desc: 'returns `true` when the given year number is a leap year (handle the century rules!)',
          cases: [
            { args: [2024], expect: true },
            { args: [2023], expect: false },
            { args: [1900], expect: false },
            { args: [2000], expect: true },
          ],
          sol: code`
            export function isLeapYear(year) {
              return new Date(Date.UTC(year, 1, 29)).getUTCDate() === 29;
            }
          `,
          nudge: "Divisible by 4 is not enough: 1900 was not a leap year and 2000 was.",
          hint: 'Either implement div-by-4/100/400, or ask the Date engine whether Feb 29 of that year exists.',
          why: 'Date.UTC(year, 1, 29) builds "Feb 29"; in a non-leap year it rolls over to March 1, so getUTCDate comes back 1 instead of 29. Delegating to the engine sidesteps the century traps that 1900 (not leap) and 2000 (leap) exist to catch. The arithmetic version — year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) — is equally correct.',
        },
        {
          slug: 'days-in-month', fn: 'daysInMonth',
          desc: 'returns the number of days in a month, with `month` given 1-12 human-style (args: year, month)',
          cases: [
            { args: [2024, 2], expect: 29 },
            { args: [2023, 2], expect: 28 },
            { args: [2024, 4], expect: 30 },
            { args: [2024, 12], expect: 31 },
          ],
          sol: code`
            export function daysInMonth(year, month) {
              return new Date(Date.UTC(year, month, 0)).getUTCDate();
            }
          `,
          nudge: "Let the Date engine count instead of keeping a table, so February in leap years comes out right.",
          hint: 'Day 0 of the NEXT month is the last day of this one — and a 1-based month already IS the next 0-based month.',
          why: 'The day-0 trick: Date.UTC(year, month, 0) with a 1-based month is "day zero of the following 0-based month", i.e. the last day of the month you asked about, and getUTCDate reads its number. No lookup table, no leap-year special case — February sorts itself out.',
        },
        {
          slug: 'start-of-month', fn: 'startOfMonthUtc',
          desc: 'returns the canonical ISO instant for the first of the month at 00:00 UTC containing `iso`',
          cases: [
            { args: ['2024-03-10T18:00:00Z'], expect: '2024-03-01T00:00:00.000Z' },
            { args: ['2024-02-29T12:00:00Z'], expect: '2024-02-01T00:00:00.000Z' },
            { args: ['2024-12-01T00:00:00Z'], expect: '2024-12-01T00:00:00.000Z' },
          ],
          sol: code`
            export function startOfMonthUtc(iso) {
              const d = new Date(iso);
              return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
            }
          `,
          hint: 'Keep year and month; pin the day to 1 and the time to midnight.',
          why: 'Truncation again, one level coarser than start-of-day: keep year and month, pin day to 1, let Date.UTC zero the clock. Monthly reports, billing cycles, and "this month" filters all begin with exactly this instant.',
        },
        {
          slug: 'end-of-month', fn: 'endOfMonthUtc',
          desc: 'returns the canonical ISO instant for the LAST millisecond (23:59:59.999) of the month containing `iso`',
          cases: [
            { args: ['2024-02-10T00:00:00Z'], expect: '2024-02-29T23:59:59.999Z' },
            { args: ['2023-02-10T00:00:00Z'], expect: '2023-02-28T23:59:59.999Z' },
            { args: ['2024-04-01T06:00:00Z'], expect: '2024-04-30T23:59:59.999Z' },
          ],
          sol: code`
            export function endOfMonthUtc(iso) {
              const d = new Date(iso);
              return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - 1).toISOString();
            }
          `,
          hint: 'First instant of NEXT month, minus 1 ms.',
          why: 'Date.UTC(y, m + 1, 1) is the first millisecond of next month even in December (month 12 normalizes into January of y + 1), and subtracting 1 ms steps back to the true month end — automatically landing on the 28th, 29th, 30th, or 31st as the calendar demands.',
        },
        {
          slug: 'day-of-year', vocab: ['date-math'], fn: 'dayOfYear',
          desc: 'returns the 1-based day-of-year for an ISO instant (Jan 1 → 1; Dec 31 → 365 or 366)',
          cases: [
            { args: ['2024-01-01T10:00:00Z'], expect: 1 },
            { args: ['2024-03-01T00:00:00Z'], expect: 61 },
            { args: ['2023-03-01T00:00:00Z'], expect: 60 },
            { args: ['2024-12-31T23:59:59Z'], expect: 366 },
          ],
          sol: code`
            export function dayOfYear(iso) {
              const d = new Date(iso);
              const jan1 = Date.UTC(d.getUTCFullYear(), 0, 1);
              const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
              return (dayStart - jan1) / 86400000 + 1;
            }
          `,
          nudge: "Measure the distance from January 1 of the same UTC year, then decide whether January 1 is 0 or 1.",
          hint: 'Count whole days from Jan 1 of the same year, then add 1.',
          why: 'Measuring from Jan 1 at UTC midnight to the instant’s own UTC midnight gives an exact whole number of days (every UTC day is 86,400,000 ms), and + 1 shifts to 1-based counting. The 61-vs-60 pair for March 1 is the leap year made visible: 2024 squeezes an extra day in before March.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          skills: ['calendar-fields', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          starter: `export function ${p.fn}(/* ... */) {\n  // UTC getters + Date.UTC only — no local-time methods\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'next-yearly-date',
      title: 'Next anniversary (leap-day aware)',
      prompt: code`
        Export \`nextYearlyDate(iso)\`: the same month, day and UTC time of day one calendar year later — the renewal date of an annual plan.
        A Feb 29 start has no twin in a non-leap year, so clamp it to Feb 28 then. Every other date keeps its day (Feb 28 stays Feb 28,
        even when the next year is a leap year). Return canonical ISO.
      `,
      fn: 'nextYearlyDate',
      cases: [
        { args: ['2024-02-29T08:00:00Z'], expect: '2025-02-28T08:00:00.000Z' },
        { args: ['2023-03-15T12:00:00Z'], expect: '2024-03-15T12:00:00.000Z' },
        { args: ['2027-02-28T00:00:00Z'], expect: '2028-02-28T00:00:00.000Z' },
        { args: ['2024-12-31T23:59:59.500Z'], expect: '2025-12-31T23:59:59.500Z' },
      ],
      difficulty: 2,
      skills: ['calendar-fields', 'date-math'],
      reviewOf: 'dates-formatting/utc-math/calendar-fields/next-monthly-date',
      starter: code`
        export function nextYearlyDate(iso) {
          // adding 365 days is wrong across leap years — work with UTC calendar fields
        }
      `,
      solution: code`
        export function nextYearlyDate(iso) {
          const d = new Date(iso);
          const year = d.getUTCFullYear() + 1;
          const month = d.getUTCMonth();
          const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
          const day = Math.min(d.getUTCDate(), lastDay);
          return new Date(Date.UTC(year, month, day, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds())).toISOString();
        }
      `,
      hints: [
        'Adding 365 days lands a day early whenever the span crosses a Feb 29.',
        'Rebuild with Date.UTC(year + 1, month, day, ...), but clamp the day against the target month length first.',
      ],
      explanation:
        'A year, like a month, has no fixed millisecond length, so the answer comes from calendar fields: bump the year, keep the month, clamp the day, and rebuild with Date.UTC carrying the time of day across. Without the clamp, Date.UTC(2025, 1, 29) silently rolls over to March 1, so a leap-day subscriber would renew in the wrong month. The 2023-03-15 case catches the "+365 days" shortcut, which lands on 2024-03-14 because 2024 contains Feb 29.',
    }),
    fnEx({
      slug: 'next-monthly-date',
      title: 'Challenge: next month, same day (clamped)',
      prompt: code`
        Export \`nextMonthlyDate(iso)\`: the same day-of-month in the FOLLOWING month, at the same UTC time of day,
        clamped to the last day when the next month is shorter (Jan 31 → Feb 29 in 2024; Jan 31 → Feb 28 in 2023).
        December rolls into January of the next year. Return canonical ISO.
      `,
      fn: 'nextMonthlyDate',
      cases: [
        { args: ['2024-01-31T09:00:00Z'], expect: '2024-02-29T09:00:00.000Z' },
        { args: ['2023-01-31T00:00:00Z'], expect: '2023-02-28T00:00:00.000Z' },
        { args: ['2024-02-29T09:00:00Z'], expect: '2024-03-29T09:00:00.000Z' },
        { args: ['2024-12-15T18:30:00Z'], expect: '2025-01-15T18:30:00.000Z' },
      ],
      difficulty: 3,
      skills: ['calendar-fields', 'date-math'],
      starter: code`
        export function nextMonthlyDate(iso) {
          // read UTC fields, step the month (mind December), clamp the day, rebuild with Date.UTC
        }
      `,
      solution: code`
        export function nextMonthlyDate(iso) {
          const d = new Date(iso);
          const y = d.getUTCFullYear();
          const m = d.getUTCMonth();
          const ny = m === 11 ? y + 1 : y;
          const nm = m === 11 ? 0 : m + 1;
          const lastDay = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
          const day = Math.min(d.getUTCDate(), lastDay);
          return new Date(Date.UTC(ny, nm, day, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds())).toISOString();
        }
      `,
      hints: [
        'You cannot just add 30 days — months have different lengths. Work with calendar fields.',
        'Compute the target month/year first, then its length with the day-0 trick, then Math.min the day.',
        'Rebuild the full instant with Date.UTC, carrying over hours/minutes/seconds/ms from the input.',
      ],
      explanation:
        'This is why subscription billing is a calendar problem, not an arithmetic one: "next month" has no fixed millisecond length. The algorithm is read fields → advance month (wrapping December) → clamp the day against the target month’s real length → rebuild. Clamping (Jan 31 → Feb 29) rather than letting Date.UTC roll over (which would yield Mar 2) is the business rule; the roll-over behavior you saw in parsing would silently bill customers in the wrong month.',
    }),
  ]
);

export default module_('utc-math', 'UTC Date Math', [epochArithmeticLesson, calendarFieldsLesson]);
