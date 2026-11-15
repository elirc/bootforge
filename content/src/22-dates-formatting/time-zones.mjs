// Wave 17: time zones with the built-in Intl APIs (Node ships full ICU). Every test uses fixed instants and an
// explicit timeZone, so results do not depend on the machine's own zone or clock.
import { lesson, module_, codeEx, quiz, fillEx, spotEx, code } from '../_lib.mjs';

const C = 'dates-formatting/time-zones';
const t = (name, body) => ({ name, code: body });
const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;
const at = (iso) => `Date.parse('${iso}')`;

// Shared reference helpers, written into the solutions that need them.
const ZONED = `function zonedParts(epochMs, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  const out = {};
  for (const p of fmt.formatToParts(new Date(epochMs))) if (p.type !== 'literal') out[p.type] = Number(p.value);
  return { year: out.year, month: out.month, day: out.day, hour: out.hour, minute: out.minute };
}

function offsetMinutes(epochMs, timeZone) {
  const p = zonedParts(epochMs, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return Math.round((asUtc - Math.floor(epochMs / 60000) * 60000) / 60000);
}

function wallTimeToEpoch({ year, month, day, hour, minute }, timeZone) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const first = guess - offsetMinutes(guess, timeZone) * 60000;
  return guess - offsetMinutes(first, timeZone) * 60000;
}`;

// ---------------------------------------------------------------- Lesson 1: zones, offsets and "today"
const zones = lesson('zones-and-offsets', 'IANA Zones, Offsets and the Local Day', `
## An offset is not a time zone

The rest of this course works in UTC, which is right for storing and comparing instants. People, though, live in **time zones**. A time zone such as \`America/New_York\` (an **IANA** name from the tz database) is a set of rules: which **offset** from UTC applies at each instant, including daylight-saving changes and historical changes. An offset such as \`-05:00\` is only a number valid at one moment: New York is \`-05:00\` in January and \`-04:00\` in July.

So store a user's zone as the IANA name, never as an offset, and work out the offset for the instant you care about.

### Reading local fields with Intl

JavaScript's \`Date\` only knows UTC and the zone of the machine it runs on. \`Intl.DateTimeFormat\` with an explicit \`timeZone\` reads the local fields for **any** zone:

~~~js
function zonedParts(epochMs, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23',                       // 1. explicit zone, 00-23 hours
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  const out = {};
  for (const p of fmt.formatToParts(new Date(epochMs)))  // 2. structured parts, not a string
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  return out;                                          // { month, day, year, hour, minute }
}
zonedParts(Date.parse('2026-03-08T13:00:00Z'), 'America/New_York'); // 09:00 local, after DST began
~~~

Line 1 passes the zone explicitly; without it the result depends on the server's zone. \`hourCycle: 'h23'\` keeps midnight as 0 (with \`hour12: false\`, some engines print 24). Line 2 uses \`formatToParts\`, which gives typed pieces instead of a locale-specific string to parse. The offset at that instant is then the local fields read as if they were UTC, minus the instant itself.

### The "today in UTC" bug

\`new Date().toISOString().slice(0, 10)\` is the **UTC** date. For a user in New York at 21:00, it is already tomorrow in UTC, so "due today" lists, daily streaks and reports are off by one for hours every day. "Today" is always "today **in the user's zone**".

### Common mistakes

- Storing \`-05:00\` instead of \`America/New_York\`.
- Calling \`getHours()\` or \`getDate()\` on a server: they use the server's zone.
- Taking the date part of \`toISOString()\` as the user's local date.
- Forgetting half-hour and 45-minute zones (\`Asia/Kolkata\` is +05:30).
`, [
  quiz({
    slug: 'quiz-iana-vs-offset',
    prompt: 'A user in New York sets "remind me at 09:00 every day" in January. Which value should the app store for the user\'s zone?',
    options: [
      '`America/New_York`, so the right offset is found for each date',
      "`-05:00`, the offset that New York used on the day of the setting",
      "`EST`, the abbreviation that is shown next to New York times",
      '`UTC`, after converting the reminder to 14:00 once and for all',
    ],
    answer: 0,
    explanation: 'An IANA zone name carries the rules, so the app can compute -05:00 for January and -04:00 for July. A stored offset or the abbreviation EST stays at winter time, and a fixed 14:00 UTC reminder fires at 10:00 local all summer.',
    skills: ['timestamps'],
  }),
  codeEx({
    slug: 'zoned-parts',
    title: 'Local date and time in any zone',
    difficulty: 2,
    prompt:
      "Export `zonedParts(epochMs, timeZone)` returning `{ year, month, day, hour, minute }` (numbers, month 1-12, hour 0-23) for the instant `epochMs` as seen in the IANA zone `timeZone`. Use `Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', ... }).formatToParts(...)`. Do not use `getHours()` and friends: they read the machine's zone.",
    starter: 'export function zonedParts(epochMs, timeZone) {\n  // your code here\n}\n',
    solution: code`
      export function zonedParts(epochMs, timeZone) {
        const fmt = new Intl.DateTimeFormat('en-US', {
          timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        });
        const out = {};
        for (const p of fmt.formatToParts(new Date(epochMs))) if (p.type !== 'literal') out[p.type] = Number(p.value);
        return { year: out.year, month: out.month, day: out.day, hour: out.hour, minute: out.minute };
      }
    `,
    tests: [
      t('New York on both sides of the March DST change', has('zonedParts') + `assert.deepStrictEqual(mod.zonedParts(${at('2026-03-07T14:00:00Z')}, 'America/New_York'), { year: 2026, month: 3, day: 7, hour: 9, minute: 0 });\nassert.deepStrictEqual(mod.zonedParts(${at('2026-03-08T13:00:00Z')}, 'America/New_York'), { year: 2026, month: 3, day: 8, hour: 9, minute: 0 });`),
      t('half-hour zones and the date line', `assert.deepStrictEqual(mod.zonedParts(${at('2026-01-01T00:00:00Z')}, 'Asia/Kolkata'), { year: 2026, month: 1, day: 1, hour: 5, minute: 30 });\nassert.deepStrictEqual(mod.zonedParts(${at('2026-06-30T20:15:00Z')}, 'Pacific/Auckland'), { year: 2026, month: 7, day: 1, hour: 8, minute: 15 });\nassert.deepStrictEqual(mod.zonedParts(${at('2026-06-30T20:15:00Z')}, 'Pacific/Honolulu'), { year: 2026, month: 6, day: 30, hour: 10, minute: 15 });`),
      t('midnight is hour 0, not 24', `assert.deepStrictEqual(mod.zonedParts(${at('2026-05-04T22:00:00Z')}, 'Europe/Berlin'), { year: 2026, month: 5, day: 5, hour: 0, minute: 0 });\nassert.deepStrictEqual(mod.zonedParts(${at('2026-05-05T00:00:00Z')}, 'UTC'), { year: 2026, month: 5, day: 5, hour: 0, minute: 0 });`),
    ],
    hints: [
      'formatToParts returns pieces like { type: "hour", value: "09" }; keep the non-literal ones and turn their values into numbers.',
      "new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).",
    ],
    explanation: 'Intl applies the tz database rules for the zone you name, so the same code gives New York, Kolkata or Auckland fields regardless of where the server runs. formatToParts avoids parsing a locale string whose order and punctuation differ by locale. `hourCycle: \'h23\'` pins midnight to 0, which matters for date arithmetic.',
    skills: ['timestamps'],
  }),
  codeEx({
    slug: 'offset-minutes',
    title: "A zone's offset at an instant",
    difficulty: 2,
    prompt:
      'Export `offsetMinutes(epochMs, timeZone)`: the zone\'s UTC offset at that instant, in minutes east of UTC (New York in winter is `-300`, Kolkata is `330`). Read the local fields with Intl (as in the previous exercise), treat them as if they were UTC with `Date.UTC`, and subtract the instant rounded down to the minute.',
    starter: 'export function offsetMinutes(epochMs, timeZone) {\n  // your code here\n}\n',
    solution: code`
      function zonedParts(epochMs, timeZone) {
        const fmt = new Intl.DateTimeFormat('en-US', {
          timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        });
        const out = {};
        for (const p of fmt.formatToParts(new Date(epochMs))) if (p.type !== 'literal') out[p.type] = Number(p.value);
        return out;
      }

      export function offsetMinutes(epochMs, timeZone) {
        const p = zonedParts(epochMs, timeZone);
        const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
        return Math.round((asUtc - Math.floor(epochMs / 60000) * 60000) / 60000);
      }
    `,
    tests: [
      t('New York in winter and summer', has('offsetMinutes') + `assert.equal(mod.offsetMinutes(${at('2026-01-15T12:00:00Z')}, 'America/New_York'), -300);\nassert.equal(mod.offsetMinutes(${at('2026-07-15T12:00:00Z')}, 'America/New_York'), -240);`),
      t('the exact switch instant and other hemispheres', `assert.equal(mod.offsetMinutes(${at('2026-03-08T06:59:00Z')}, 'America/New_York'), -300);\nassert.equal(mod.offsetMinutes(${at('2026-03-08T07:00:00Z')}, 'America/New_York'), -240);\nassert.equal(mod.offsetMinutes(${at('2026-01-15T12:00:00Z')}, 'Australia/Sydney'), 660);\nassert.equal(mod.offsetMinutes(${at('2026-07-15T12:00:00Z')}, 'Australia/Sydney'), 600);`),
      t('odd offsets and seconds in the instant', `assert.equal(mod.offsetMinutes(${at('2026-02-01T00:00:00Z')}, 'Asia/Kolkata'), 330);\nassert.equal(mod.offsetMinutes(${at('2026-02-01T00:00:00Z')}, 'Asia/Kathmandu'), 345);\nassert.equal(mod.offsetMinutes(Date.parse('2026-02-01T10:20:45.678Z'), 'Europe/London'), 0);\nassert.equal(mod.offsetMinutes(${at('2026-06-01T00:00:00Z')}, 'UTC'), 0);`),
    ],
    hints: [
      'If the local wall clock reads 09:00 when UTC reads 14:00, the offset is 09:00 - 14:00 = -5 hours.',
      'Date.UTC(year, month - 1, day, hour, minute) of the local fields, minus the instant floored to a whole minute, divided by 60000.',
    ],
    explanation: 'Reading the local fields as if they were UTC and subtracting the real instant measures how far the wall clock is from UTC at that moment, which is exactly the offset. Flooring the instant to the minute removes seconds that the local fields do not include. The function returns different values for the same zone on different dates, which is why an offset can never stand in for a zone.',
    skills: ['timestamps', 'date-math'],
  }),
  codeEx({
    slug: 'local-date-key',
    title: "Today in the user's zone",
    difficulty: 2,
    prompt:
      "Export `localDateKey(epochMs, timeZone)` returning the calendar date of that instant **in that zone** as `'YYYY-MM-DD'`. This is the fix for the \"today in UTC\" bug: `new Date(epochMs).toISOString().slice(0, 10)` gives the UTC date instead.",
    starter: 'export function localDateKey(epochMs, timeZone) {\n  // your code here\n}\n',
    solution: code`
      export function localDateKey(epochMs, timeZone) {
        const fmt = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
        const p = {};
        for (const part of fmt.formatToParts(new Date(epochMs))) p[part.type] = part.value;
        return p.year + '-' + p.month + '-' + p.day;
      }
    `,
    tests: [
      t('late evening in New York is still the same local day', has('localDateKey') + `assert.equal(mod.localDateKey(${at('2026-03-01T03:30:00Z')}, 'America/New_York'), '2026-02-28');\nassert.equal(mod.localDateKey(${at('2026-03-01T03:30:00Z')}, 'Asia/Tokyo'), '2026-03-01');`),
      t('just before and after local midnight', `assert.equal(mod.localDateKey(${at('2026-12-31T22:59:00Z')}, 'Europe/Paris'), '2026-12-31');\nassert.equal(mod.localDateKey(${at('2026-12-31T23:00:00Z')}, 'Europe/Paris'), '2027-01-01');\nassert.equal(mod.localDateKey(${at('2026-12-31T23:00:00Z')}, 'UTC'), '2026-12-31');`),
      t('far-east and far-west zones on the same instant', `const i = ${at('2026-07-04T11:00:00Z')};\nassert.deepStrictEqual(['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Kolkata'].map((z) => mod.localDateKey(i, z)), ['2026-07-05', '2026-07-04', '2026-07-04']);`),
    ],
    hints: [
      'Use Intl.DateTimeFormat with timeZone and 2-digit month and day, and read year, month and day from formatToParts.',
      "Join the three parts with '-'. The 'en-US' parts are already zero-padded with month: '2-digit' and day: '2-digit'.",
    ],
    explanation: 'The local date depends on the zone: at 03:30 UTC on 1 March it is still 28 February in New York but already 1 March in Tokyo. Building the key from Intl parts gives the date the user sees on their own calendar, which is what "due today", streaks and daily reports must use.',
    skills: ['timestamps'],
  }),
  spotEx({
    slug: 'spot-utc-today',
    title: 'Spot the bug: "due today" in the evening',
    difficulty: 2,
    prompt: 'Users in California report that every evening after 17:00 their "Due today" list switches to tomorrow\'s tasks. `user.timeZone` holds their IANA zone. Which line causes it?',
    code: code`
      export function dueToday(tasks, user, nowMs) {
        const today = new Date(nowMs).toISOString().slice(0, 10);
        return tasks.filter((task) => task.dueDate === today && !task.done);
      }
    `,
    bugLines: [2],
    hints: ['Whose date does toISOString() return?'],
    explanation: "Line 2 takes the date part of `toISOString()`, which is the UTC date. At 17:00 in California (UTC-7 in summer) it is already midnight in UTC, so \"today\" jumps a day early. Compute the date in the user's zone: `const today = localDateKey(nowMs, user.timeZone);`.",
    skills: ['timestamps'],
  }),
  fillEx({
    slug: 'fill-intl-timezone',
    title: 'Format for a zone',
    difficulty: 1,
    prompt: 'Show a meeting time to a user in Paris in 24-hour format, whatever zone the server runs in.',
    template: "new Intl.DateTimeFormat('fr-FR', {\n  timeZone: ___,\n  hourCycle: ___,\n  hour: '2-digit',\n  minute: '2-digit',\n}).format(meeting.startsAt);",
    blanks: [["'Europe/Paris'", '"Europe/Paris"'], ["'h23'", '"h23"']],
    hints: ['Name the zone the way the tz database does: Region/City.'],
    explanation: "`timeZone: 'Europe/Paris'` makes the output independent of the server's zone, and `hourCycle: 'h23'` gives 00-23 hours.",
    skills: ['timestamps'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: wall-time recurrence
const recur = lesson('wall-time-recurrence', 'Wall-Time Recurrence Across DST', `
## "9:00 every day" is a wall time, not an interval

A daily stand-up at 09:00 New York time is defined on the **wall clock**. Its instants are not 24 hours apart: on 8 March 2026 New York moves its clocks forward, so that day has only 23 hours, and in November one day has 25. Adding \`24 * 60 * 60 * 1000\` to the first meeting keeps the UTC time fixed (14:00 UTC), which shows up as 10:00 local all summer.

The rule: store the recurrence as **wall time + zone** (\`09:00\`, \`America/New_York\`), and compute each occurrence's instant from that day's wall time.

### Wall time to instant

There is no built-in inverse of \`zonedParts\`, but the offset function gives one in two steps:

~~~js
function wallTimeToEpoch({ year, month, day, hour, minute }, timeZone) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);     // 1. pretend the wall time is UTC
  const first = guess - offsetMinutes(guess, timeZone) * 60000;   // 2. correct by the offset near it
  return guess - offsetMinutes(first, timeZone) * 60000;          // 3. correct again at the real instant
}
wallTimeToEpoch({ year: 2026, month: 3, day: 9, hour: 9, minute: 0 }, 'America/New_York'); // 13:00 UTC
~~~

Line 1 reads the wall time as UTC, which is wrong by exactly the offset. Line 2 subtracts the offset found at that guess. Near a DST change the guess can sit on the other side of the switch, so line 3 recomputes the offset at the corrected instant and applies that one. Wall times inside the spring-forward gap (02:30 on 8 March 2026 in New York) do not exist, and times in the autumn overlap happen twice: a real scheduler has to choose a rule for both (libraries and the upcoming \`Temporal\` API call it the "disambiguation" option).

### Common mistakes

- Generating occurrences by adding 24 hours, or 7 days, in milliseconds.
- Storing occurrences as UTC times computed once, at creation.
- Testing only in winter, or only in the server's own zone.
`, [
  quiz({
    slug: 'quiz-dst-meeting',
    prompt: 'A New York stand-up was saved as "every day at 14:00 UTC" in February (09:00 local). What does the team see after the clocks go forward in March?',
    options: [
      'The meeting shows at 10:00 local, an hour later than intended',
      'The meeting shows at 08:00 local, an hour earlier than intended',
      'Nothing changes, because UTC already includes daylight saving',
      'The meeting is skipped once and then returns to 09:00 local',
    ],
    answer: 0,
    explanation: 'After the change New York is UTC-4, so 14:00 UTC is 10:00 local. The meeting was defined as 09:00 wall time; storing it as a fixed UTC time silently moved it. Store the wall time and the zone, and compute each date\'s instant.',
    skills: ['date-math'],
  }),
  codeEx({
    slug: 'wall-to-instant',
    title: 'Challenge: wall time to instant',
    difficulty: 3,
    prompt:
      'Export `wallTimeToEpoch({ year, month, day, hour, minute }, timeZone)` returning the epoch milliseconds at which the wall clock in `timeZone` shows that date and time (month 1-12). Use Intl to find offsets (as in the previous lesson) and the two-step correction: guess with `Date.UTC`, subtract the offset at the guess, then recompute the offset at that result and subtract that one from the guess.\n\n' +
      'Assume the wall time exists and happens once (it is not inside a DST gap or overlap).',
    starter: 'export function wallTimeToEpoch({ year, month, day, hour, minute }, timeZone) {\n  // your code here\n}\n',
    solution: ZONED.replace('function wallTimeToEpoch', 'export function wallTimeToEpoch') + '\n',
    tests: [
      t('New York before and after the spring change', has('wallTimeToEpoch') + "const iso = (ms) => new Date(ms).toISOString();\nassert.equal(iso(mod.wallTimeToEpoch({ year: 2026, month: 3, day: 6, hour: 9, minute: 0 }, 'America/New_York')), '2026-03-06T14:00:00.000Z');\nassert.equal(iso(mod.wallTimeToEpoch({ year: 2026, month: 3, day: 9, hour: 9, minute: 0 }, 'America/New_York')), '2026-03-09T13:00:00.000Z');"),
      t('the morning of the change day, and the autumn change', "const iso = (ms) => new Date(ms).toISOString();\nassert.equal(iso(mod.wallTimeToEpoch({ year: 2026, month: 3, day: 8, hour: 9, minute: 0 }, 'America/New_York')), '2026-03-08T13:00:00.000Z');\nassert.equal(iso(mod.wallTimeToEpoch({ year: 2026, month: 3, day: 8, hour: 1, minute: 30 }, 'America/New_York')), '2026-03-08T06:30:00.000Z');\nassert.equal(iso(mod.wallTimeToEpoch({ year: 2026, month: 3, day: 8, hour: 3, minute: 30 }, 'America/New_York')), '2026-03-08T07:30:00.000Z', '03:30 is just after the switch: the first guess is still in winter time');\nassert.equal(iso(mod.wallTimeToEpoch({ year: 2026, month: 10, day: 25, hour: 12, minute: 0 }, 'Europe/London')), '2026-10-25T12:00:00.000Z');\nassert.equal(iso(mod.wallTimeToEpoch({ year: 2026, month: 10, day: 24, hour: 12, minute: 0 }, 'Europe/London')), '2026-10-24T11:00:00.000Z');"),
      t('east of UTC, half hours, and across midnight', "const iso = (ms) => new Date(ms).toISOString();\nassert.equal(iso(mod.wallTimeToEpoch({ year: 2026, month: 1, day: 1, hour: 5, minute: 30 }, 'Asia/Kolkata')), '2026-01-01T00:00:00.000Z');\nassert.equal(iso(mod.wallTimeToEpoch({ year: 2026, month: 7, day: 1, hour: 8, minute: 15 }, 'Pacific/Auckland')), '2026-06-30T20:15:00.000Z');\nassert.equal(iso(mod.wallTimeToEpoch({ year: 2026, month: 12, day: 31, hour: 23, minute: 59 }, 'America/Los_Angeles')), '2027-01-01T07:59:00.000Z');"),
      t('round-trips with the local fields', "const fields = (ms, timeZone) => { const o = {}; for (const p of new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = Number(p.value); return o; };\nfor (const [zone, w] of [['Australia/Sydney', { year: 2026, month: 4, day: 6, hour: 9, minute: 0 }], ['America/Sao_Paulo', { year: 2026, month: 2, day: 15, hour: 18, minute: 45 }], ['Asia/Kathmandu', { year: 2026, month: 8, day: 1, hour: 0, minute: 5 }]]) {\n  const f = fields(mod.wallTimeToEpoch(w, zone), zone);\n  assert.deepStrictEqual({ year: f.year, month: f.month, day: f.day, hour: f.hour, minute: f.minute }, w, zone);\n}"),
    ],
    hints: [
      'First write offsetMinutes(epochMs, timeZone) from the Intl parts; the conversion is built on it.',
      'guess = Date.UTC(year, month - 1, day, hour, minute); first = guess - offset(guess) minutes; result = guess - offset(first) minutes.',
      'The second correction matters only near a DST switch, where the offset at the guess and at the real instant differ; the tests on 8 March check it.',
    ],
    explanation: 'Reading the wall time as UTC is off by exactly the zone\'s offset, so subtracting the offset gives the instant. Near a switch the offset at the wrong guess can differ from the offset at the real instant, so the second pass recomputes it where the answer actually lies. On 8 March 2026 at 09:00 the guess (09:00 UTC) is still in winter time (-5), but the meeting itself is in summer time (-4); only the second pass gets 13:00 UTC.',
    skills: ['date-math', 'timestamps'],
  }),
  codeEx({
    slug: 'daily-occurrences',
    title: 'A daily meeting across a DST change',
    difficulty: 2,
    prompt:
      "Export `dailyAt(startDate, days, hour, minute, timeZone)`: the instants of a meeting held every day at `hour:minute` wall time in `timeZone`, for `days` consecutive days starting at `startDate` (`'YYYY-MM-DD'`). Return an array of ISO strings (`toISOString()`).\n\n" +
      'Step through calendar dates (not 24-hour intervals) and convert each date\'s wall time to an instant; you may copy your `wallTimeToEpoch` from the previous exercise.',
    starter: 'export function dailyAt(startDate, days, hour, minute, timeZone) {\n  // your code here\n}\n',
    solution: ZONED + '\n\n' + code`
      export function dailyAt(startDate, days, hour, minute, timeZone) {
        const [y, m, d] = startDate.split('-').map(Number);
        const out = [];
        for (let i = 0; i < days; i++) {
          const date = new Date(Date.UTC(y, m - 1, d + i));
          const epoch = wallTimeToEpoch({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), hour, minute }, timeZone);
          out.push(new Date(epoch).toISOString());
        }
        return out;
      }
    `,
    tests: [
      t('09:00 New York keeps its wall time through the March change', has('dailyAt') + "assert.deepStrictEqual(mod.dailyAt('2026-03-06', 5, 9, 0, 'America/New_York'), ['2026-03-06T14:00:00.000Z', '2026-03-07T14:00:00.000Z', '2026-03-08T13:00:00.000Z', '2026-03-09T13:00:00.000Z', '2026-03-10T13:00:00.000Z']);"),
      t('London through the October change, and month ends', "assert.deepStrictEqual(mod.dailyAt('2026-10-24', 3, 18, 30, 'Europe/London'), ['2026-10-24T17:30:00.000Z', '2026-10-25T18:30:00.000Z', '2026-10-26T18:30:00.000Z']);\nassert.deepStrictEqual(mod.dailyAt('2026-02-27', 3, 8, 0, 'Asia/Tokyo'), ['2026-02-26T23:00:00.000Z', '2026-02-27T23:00:00.000Z', '2026-02-28T23:00:00.000Z']);"),
      t('zero days and a single day', "assert.deepStrictEqual(mod.dailyAt('2026-06-01', 0, 9, 0, 'UTC'), []);\nassert.deepStrictEqual(mod.dailyAt('2026-06-01', 1, 9, 5, 'Asia/Kolkata'), ['2026-06-01T03:35:00.000Z']);"),
    ],
    hints: [
      'Advance the calendar date with Date.UTC(y, m - 1, d + i): JavaScript rolls the day over into the next month for you.',
      'For each date, convert { year, month, day, hour, minute } in the zone to an instant with wallTimeToEpoch and push its toISOString().',
    ],
    reviewOf: `${C}/wall-time-recurrence/wall-to-instant`,
    explanation: 'Stepping through calendar days and converting each day\'s wall time is what keeps the meeting at 09:00 local: the UTC time moves from 14:00 to 13:00 exactly when New York changes its clocks. Adding 24 hours would keep UTC fixed instead, and the meeting would drift to 10:00 local. Date.UTC normalizes day overflow, so the loop crosses month ends without special cases.',
    skills: ['date-math'],
  }),
  spotEx({
    slug: 'spot-add-24h',
    title: 'Spot the bug: the drifting reminder',
    difficulty: 2,
    prompt: 'A daily 08:00 reminder for a user in Berlin fires at 09:00 local from the end of March on. `first` is the correct instant of the first reminder. Which line causes the drift?',
    code: code`
      export function nextReminders(first, count) {
        const out = [];
        let t = first;
        for (let i = 0; i < count; i++) {
          out.push(new Date(t).toISOString());
          t += 24 * 60 * 60 * 1000;
        }
        return out;
      }
    `,
    bugLines: [6],
    hints: ['How long is the day on which Berlin moves its clocks forward?'],
    explanation: 'Line 6 adds 24 hours of milliseconds, which keeps the UTC time fixed. When Berlin switches to summer time the offset changes from +1 to +2, so the same UTC instant is 09:00 local. Generate each occurrence from the next calendar date\'s wall time (08:00 in Europe/Berlin) instead.',
    skills: ['date-math'],
  }),
]);

// ---------------------------------------------------------------- Lesson 3: Intl relative time and plurals
const intl = lesson('intl-relative-plural', 'Relative Time, Plurals and Zoned Labels', `
## Let Intl handle the language rules

The durations module built English strings by hand ("3 hours ago"). Real products are translated, and the rules differ by language: Polish has different forms for 2, 5 and 22 items, Arabic has a dual, Japanese has no plural at all. \`Intl\` encodes these rules (from the Unicode CLDR data that Node ships):

~~~js
const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
rtf.format(-1, 'day');        // 'yesterday'   (numeric: 'auto' allows words)
rtf.format(3, 'hour');        // 'in 3 hours'

const rules = new Intl.PluralRules('pl');
rules.select(1);              // 'one'
rules.select(2);              // 'few'
rules.select(5);              // 'many'

const forms = { one: '{n} plik', few: '{n} pliki', many: '{n} plików', other: '{n} pliku' };
const label = (n) => (forms[rules.select(n)] ?? forms.other).replace('{n}', String(n)); // '5 plików'
~~~

\`RelativeTimeFormat\` takes a **signed** number (negative is the past) and a unit; choosing the unit (seconds, minutes, hours, days) is your job. \`PluralRules.select(n)\` returns a category (\`zero\`, \`one\`, \`two\`, \`few\`, \`many\`, \`other\`), and your message catalog supplies a form per category, falling back to \`other\`.

For absolute labels, \`Intl.DateTimeFormat\` with \`timeZone\` and \`timeZoneName: 'shortOffset'\` prints the offset that applied (\`GMT-4\`), which avoids ambiguous abbreviations like \`IST\` (India, Ireland or Israel).

### Common mistakes

- \`n === 1 ? '' : 's'\` in a translated app.
- Forgetting the sign: \`format(3, 'day')\` is the future ("in 3 days").
- Formatting in the server's zone because \`timeZone\` was left out.
- Parsing the output of \`format()\` instead of using \`formatToParts()\`.
`, [
  quiz({
    slug: 'quiz-plural-rules',
    prompt: "An app shows `count + ' file' + (count === 1 ? '' : 's')`, and the team now translates it into Polish. Why is a per-language `if` not the fix?",
    options: [
      'Plural rules differ by language; Intl.PluralRules picks the form',
      'Polish has no plurals, so the count should simply be left out',
      'Polish puts the number after the noun, which an if cannot do',
      'The browser translates English plural endings by itself anyway',
    ],
    answer: 0,
    explanation: "Polish uses one form for 1, another for 2-4 (and 22-24, ...), and a third for 5-21; Arabic, Russian and Welsh have their own patterns. Intl.PluralRules returns the CLDR category for a number in a locale, and the translation catalog provides one string per category, with 'other' as the fallback.",
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'relative-label',
    title: 'A relative time label with Intl',
    difficulty: 2,
    prompt:
      "Export `relativeLabel(fromMs, toMs, locale)`. Let `diff = toMs - fromMs` (negative means `toMs` is in the past relative to `fromMs`). Pick the unit by the size of `|diff|`:\n\n" +
      '- under 60 seconds: `second`; under 60 minutes: `minute`; under 24 hours: `hour`; otherwise `day`;\n\n' +
      "and round `diff` to that unit with `Math.round`. Return `new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(value, unit)`.",
    starter: 'export function relativeLabel(fromMs, toMs, locale) {\n  // your code here\n}\n',
    solution: code`
      const UNITS = [
        ['second', 1000, 60 * 1000],
        ['minute', 60 * 1000, 60 * 60 * 1000],
        ['hour', 60 * 60 * 1000, 24 * 60 * 60 * 1000],
        ['day', 24 * 60 * 60 * 1000, Infinity],
      ];

      export function relativeLabel(fromMs, toMs, locale) {
        const diff = toMs - fromMs;
        const [unit, size] = UNITS.find(([, , limit]) => Math.abs(diff) < limit);
        return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(Math.round(diff / size), unit);
      }
    `,
    tests: [
      t('English: past, future and the word forms', has('relativeLabel') + "const now = Date.parse('2026-05-10T12:00:00Z');\nassert.equal(mod.relativeLabel(now, now - 24 * 3600e3, 'en'), 'yesterday');\nassert.equal(mod.relativeLabel(now, now + 3 * 3600e3, 'en'), 'in 3 hours');\nassert.equal(mod.relativeLabel(now, now - 5 * 60e3, 'en'), '5 minutes ago');\nassert.equal(mod.relativeLabel(now, now, 'en'), 'now');"),
      t('unit boundaries and rounding', "const now = Date.parse('2026-05-10T12:00:00Z');\nassert.equal(mod.relativeLabel(now, now - 59e3, 'en'), '59 seconds ago');\nassert.equal(mod.relativeLabel(now, now - 60e3, 'en'), '1 minute ago');\nassert.equal(mod.relativeLabel(now, now + 90 * 60e3, 'en'), 'in 2 hours');\nassert.equal(mod.relativeLabel(now, now - 23.4 * 3600e3, 'en'), '23 hours ago');\nassert.equal(mod.relativeLabel(now, now + 10 * 24 * 3600e3, 'en'), 'in 10 days');"),
      t('other locales use their own words', "const now = Date.parse('2026-05-10T12:00:00Z');\nassert.equal(mod.relativeLabel(now, now - 2 * 24 * 3600e3, 'de'), 'vorgestern');\nassert.equal(mod.relativeLabel(now, now - 3 * 24 * 3600e3, 'de'), 'vor 3 Tagen');\nassert.equal(mod.relativeLabel(now, now + 24 * 3600e3, 'es'), 'mañana');"),
    ],
    hints: [
      'Keep the sign of diff: negative values are formatted as the past ("ago"), positive ones as the future ("in").',
      "Find the first unit whose limit |diff| is under, divide by that unit's size, Math.round, and pass the value and unit to RelativeTimeFormat with numeric: 'auto'.",
    ],
    explanation: "Intl supplies the words and grammar; the code only chooses the unit and the signed amount. `numeric: 'auto'` lets the formatter use words such as 'yesterday', 'vorgestern' or 'mañana' where the language has them. Rounding after choosing the unit is what turns 90 minutes into 'in 2 hours'.",
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'plural-message',
    title: 'Plural forms from a message catalog',
    difficulty: 2,
    prompt:
      "Export `pluralMessage(n, locale, forms)`. `forms` maps CLDR plural categories (`zero`, `one`, `two`, `few`, `many`, `other`) to templates containing `{n}`. Pick the template with `new Intl.PluralRules(locale).select(n)`, fall back to `forms.other` when that category has no template, and replace every `{n}` with the number.",
    starter: 'export function pluralMessage(n, locale, forms) {\n  // your code here\n}\n',
    solution: code`
      export function pluralMessage(n, locale, forms) {
        const category = new Intl.PluralRules(locale).select(n);
        const template = forms[category] ?? forms.other;
        return template.replaceAll('{n}', String(n));
      }
    `,
    tests: [
      t('English one and other', has('pluralMessage') + "const forms = { one: '{n} file', other: '{n} files' };\nassert.deepStrictEqual([0, 1, 2, 21].map((n) => mod.pluralMessage(n, 'en', forms)), ['0 files', '1 file', '2 files', '21 files']);"),
      t('Polish one, few and many', "const forms = { one: '{n} plik', few: '{n} pliki', many: '{n} plików', other: '{n} pliku' };\nassert.deepStrictEqual([1, 2, 5, 12, 22, 25].map((n) => mod.pluralMessage(n, 'pl', forms)), ['1 plik', '2 pliki', '5 plików', '12 plików', '22 pliki', '25 plików']);"),
      t('missing categories fall back to other, and every {n} is replaced', "const forms = { other: '{n} items ({n})', one: 'one item' };\nassert.equal(mod.pluralMessage(2, 'ar', forms), '2 items (2)');\nassert.equal(mod.pluralMessage(1, 'en', forms), 'one item');\nassert.equal(mod.pluralMessage(3, 'ja', { other: '{n}件' }), '3件');"),
    ],
    hints: [
      'select(n) gives a category name; look it up in forms, and use forms.other when the lookup is undefined.',
      "Replace all occurrences: template.replaceAll('{n}', String(n)).",
    ],
    explanation: "The catalog lists one form per category the language actually uses, and `other` is required as a fallback. In Polish, 22 is 'few' while 12 is 'many', a rule no simple `if` captures; CLDR data in Intl knows it. Arabic's 'two' category falls back to 'other' here because the catalog does not define it.",
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'zoned-stamp',
    title: 'A timestamp label with the zone offset',
    difficulty: 2,
    prompt:
      "Export `zonedStamp(epochMs, timeZone)` returning `'YYYY-MM-DD HH:mm GMT±H'` for the instant in that zone, for example `'2026-03-08 09:00 GMT-4'`. Use `Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZoneName: 'shortOffset' })` and build the string from `formatToParts` (the `timeZoneName` part is `GMT-4`, `GMT+5:30` or `GMT`).",
    starter: 'export function zonedStamp(epochMs, timeZone) {\n  // your code here\n}\n',
    solution: code`
      export function zonedStamp(epochMs, timeZone) {
        const fmt = new Intl.DateTimeFormat('en-US', {
          timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', timeZoneName: 'shortOffset',
        });
        const p = {};
        for (const part of fmt.formatToParts(new Date(epochMs))) p[part.type] = part.value;
        return p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute + ' ' + p.timeZoneName;
      }
    `,
    tests: [
      t('New York before and after DST', has('zonedStamp') + `assert.equal(mod.zonedStamp(${at('2026-03-07T14:00:00Z')}, 'America/New_York'), '2026-03-07 09:00 GMT-5');\nassert.equal(mod.zonedStamp(${at('2026-03-08T13:00:00Z')}, 'America/New_York'), '2026-03-08 09:00 GMT-4');`),
      t('offsets with minutes, and UTC itself', `assert.equal(mod.zonedStamp(${at('2026-01-01T00:00:00Z')}, 'Asia/Kolkata'), '2026-01-01 05:30 GMT+5:30');\nassert.equal(mod.zonedStamp(${at('2026-01-01T00:00:00Z')}, 'UTC'), '2026-01-01 00:00 GMT');`),
      t('the same instant in three zones', `const i = ${at('2026-07-01T23:30:00Z')};\nassert.deepStrictEqual(['Europe/Lisbon', 'Asia/Tokyo', 'America/Denver'].map((z) => mod.zonedStamp(i, z)), ['2026-07-02 00:30 GMT+1', '2026-07-02 08:30 GMT+9', '2026-07-01 17:30 GMT-6']);`),
    ],
    hints: [
      'Collect formatToParts into an object keyed by part.type; the parts you need are year, month, day, hour, minute and timeZoneName.',
      "Assemble year + '-' + month + '-' + day + ' ' + hour + ':' + minute + ' ' + timeZoneName.",
    ],
    explanation: "Building the label from parts gives a fixed layout regardless of locale punctuation, and `shortOffset` prints the offset that applied at that instant. That is clearer than abbreviations, which are ambiguous (IST, CST) and missing for many zones, and it shows the DST change directly: GMT-5 one day, GMT-4 the next.",
    skills: ['timestamps'],
  }),
  fillEx({
    slug: 'fill-relative-format',
    title: 'Relative time and plurals',
    difficulty: 1,
    prompt: 'Complete the calls: the first should print "yesterday" rather than "1 day ago", and the second should pick the plural category of 5 in Polish.',
    template: "new Intl.RelativeTimeFormat('en', { numeric: ___ }).format(-1, 'day');\nnew Intl.___('pl').select(5);",
    blanks: [["'auto'", '"auto"'], ['PluralRules']],
    hints: ["numeric: 'always' is the default and always prints a number."],
    explanation: "`numeric: 'auto'` lets RelativeTimeFormat use words like 'yesterday' and 'tomorrow'. `Intl.PluralRules('pl').select(5)` returns 'many', the category a Polish catalog uses for 5.",
    skills: ['data-transformation'],
  }),
]);

export default module_('time-zones', 'Time Zones and Intl', [zones, recur, intl]);
