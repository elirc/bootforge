import { lesson, module_, fnEx, quiz, outputEx, writtenEx, reviewEx, spotEx, matchEx, traceStateEx, retrieve, code } from '../_lib.mjs';

// Wave 15 rewrite (c13b): showing instants in the user's zone with Intl. Every Intl call passes an explicit
// `timeZone` (and a locale), so output never depends on the machine running it.

const PARTS_HELPER = code`
  // Given: the wall-clock offset of a zone at an instant, in minutes (New York in winter: -300).
  function offsetMinutes(iso, timeZone) {
    const ms = Date.parse(iso);
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric',
      day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms);
    const n = (type) => Number(parts.find((p) => p.type === type).value);
    return (Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - ms) / 60000;
  }
`;

// ---------- Lesson: Intl.DateTimeFormat with an explicit timeZone ----------

const datePatternsLesson = lesson(
  'date-patterns',
  'Intl.DateTimeFormat with an explicit timeZone',
  `
## Format at the edge, in the viewer's zone

Earlier you formatted money with \`Intl.NumberFormat\` and an explicit locale ([Strings and templates](/lesson/js-fundamentals/values/strings)). Dates work the same way, with one more thing to pin: the **time zone**. Data and APIs keep the raw instant (\`'2024-03-31T22:30:00.000Z'\`); the view formats it once, for the person looking at it.

\`\`\`js
const at = new Date('2024-03-31T22:30:00Z');
const show = (timeZone) =>
  new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'medium', timeStyle: 'short' }).format(at);

show('UTC');              // 'Mar 31, 2024, 10:30 PM'
show('America/New_York'); // 'Mar 31, 2024, 6:30 PM'
show('Asia/Tokyo');       // 'Apr 1, 2024, 7:30 AM'   (already the next day)
\`\`\`

One instant, three correct answers. Leave out \`timeZone\` and Intl uses the zone of **the machine running the code**: your laptop in development, a UTC container in production, the user's browser on the client. Leave out the locale and the same happens with the language. Pin both, every time.

## Pick parts with formatToParts

For a custom layout or for calendar math, ask for the parts instead of a string:

\`\`\`js
const parts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Tokyo', hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
}).formatToParts(at);
// [{ type: 'month', value: '4' }, { type: 'literal', value: '/' }, { type: 'day', value: '1' }, ...]
const get = (type) => Number(parts.find((p) => p.type === type).value);
get('day');  // 1
get('hour'); // 7
\`\`\`

\`hourCycle: 'h23'\` asks for hours 0 to 23, so you never have to undo "12 AM". Find parts by \`type\`, never by position: the order changes with the locale.

### Options you will use

| Option | Example output |
|---|---|
| \`dateStyle: 'medium', timeStyle: 'short'\` | \`Mar 31, 2024, 6:30 PM\` |
| \`weekday: 'short', month: 'short', day: 'numeric'\` | \`Sun, Mar 31\` |
| \`timeZoneName: 'short'\` | adds \`EDT\`, \`GMT+11\` |

### Common mistakes

- No \`timeZone\`: correct on your machine, wrong for everyone else.
- \`toISOString().slice(0, 10)\` as "the date": that is the **UTC** date, which is not the user's date for hours every day.
- Hand-built formats with \`padStart\` and month-name arrays: wrong for other locales and zones, and it is code Intl already has.
- Formatting in the API: send the instant, let the client format it for its viewer.
- Creating a new formatter inside a tight loop: build it once and reuse it.
`,
  [
    retrieve('js-fundamentals/values/strings-template-methods', outputEx({
      slug: 'output-money-format',
      title: 'Intl.NumberFormat with a pinned locale',
      code: code`
        const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
        console.log(usd.format(123456 / 100));
        console.log(new Intl.NumberFormat('de-DE').format(1234.5));
        console.log((123456 / 100).toFixed(2));
      `,
      tier: 'core',
      skills: ['formatting'],
      hints: ['en-US groups thousands with commas; de-DE uses dots for groups and a comma for decimals.', 'toFixed only rounds: no symbol, no grouping.'],
      explanation:
        'The money stays in integer cents until the edge, and Intl.NumberFormat formats it with the locale you pinned: "$1,234.56". The German locale swaps the separators ("1.234,5"). toFixed gives "1234.56" with no currency and no grouping. Dates follow the same rule, plus one more option to pin: the time zone.',
    })),
    quiz({
      slug: 'quiz-default-zone',
      prompt: "A server in Frankfurt (UTC+1 on that date) renders an email with `new Intl.DateTimeFormat('en-US', { timeStyle: 'short' }).format(new Date('2024-03-10T12:00:00Z'))`. What time does a reader in New York see?",
      options: ['1:00 PM', '8:00 AM', '7:00 AM', '12:00 PM'],
      answer: 0,
      skills: ['formatting', 'time-zones'],
      explanation:
        'With no timeZone option, Intl uses the zone of the machine running the code: the Frankfurt server prints 13:00, "1:00 PM". The reader wanted 8:00 AM (New York had switched to EDT, UTC-4, at 07:00Z that morning). Pass the reader\'s zone: { timeZone: \'America/New_York\' }.',
    }),
    outputEx({
      slug: 'output-three-zones',
      code: code`
        const at = new Date('2024-03-31T22:30:00Z');
        const show = (timeZone) =>
          new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'medium', timeStyle: 'short' }).format(at);
        console.log(show('UTC'));
        console.log(show('America/New_York'));
        console.log(show('Asia/Tokyo'));
      `,
      difficulty: 2,
      skills: ['formatting', 'time-zones'],
      hints: ['New York is UTC-4 on March 31 (daylight time); Tokyo is UTC+9 all year.', 'Adding 9 hours to 22:30 crosses midnight.'],
      explanation:
        'One instant, three wall clocks. UTC shows 10:30 PM on March 31. New York is four hours behind in daylight time: 6:30 PM the same day. Tokyo is nine hours ahead: 7:30 AM on April 1. The date itself depends on the zone, which is why "the day of an instant" is never a zone-free question.',
    }),
    fnEx({
      slug: 'format-in-zone',
      title: 'Format an instant for a viewer',
      prompt: code`
        Export \`formatInZone(iso, timeZone)\`. It takes an ISO instant and an IANA zone id and returns the en-US medium date
        and short time for that zone, exactly as \`Intl.DateTimeFormat\` prints them: \`'Mar 10, 2024, 3:30 AM'\`.
        The result must not depend on the machine's zone.
      `,
      fn: 'formatInZone',
      cases: [
        { args: ['2024-03-10T06:30:00Z', 'America/New_York'], expect: 'Mar 10, 2024, 1:30 AM' },
        { args: ['2024-03-10T07:30:00Z', 'America/New_York'], expect: 'Mar 10, 2024, 3:30 AM' },
        { args: ['2024-03-31T22:30:00Z', 'Europe/Berlin'], expect: 'Apr 1, 2024, 12:30 AM' },
        { args: ['2024-01-15T18:00:00Z', 'Asia/Kolkata'], expect: 'Jan 15, 2024, 11:30 PM' },
        { args: ['2024-07-01T15:05:00Z', 'UTC'], expect: 'Jul 1, 2024, 3:05 PM' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['formatting', 'time-zones'],
      starter: 'export function formatInZone(iso, timeZone) {\n  // your code here\n}\n',
      solution: code`
        export function formatInZone(iso, timeZone) {
          return new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
        }
      `,
      hints: [
        'Intl.DateTimeFormat takes a locale and an options object.',
        'dateStyle: "medium" and timeStyle: "short" give "Mar 10, 2024, 3:30 AM".',
        'Pass timeZone in the options; without it the machine\'s zone is used.',
      ],
      explanation:
        'The formatter does all the zone work: it looks up the offset in force at that instant in that zone, DST included. The first two cases straddle New York\'s spring-forward jump (one real hour apart, two wall-clock hours apart), and Kolkata\'s half-hour offset needs no special code. Only the timeZone option keeps this identical on every machine.',
    }),
    fnEx({
      slug: 'zoned-parts',
      title: 'Read the wall-clock parts in a zone',
      prompt: code`
        Export \`zonedParts(iso, timeZone)\` returning \`{ year, month, day, hour, minute, weekday }\` for the wall clock in
        \`timeZone\` at that instant. \`month\` is 1-12, \`hour\` is 0-23 (numbers), and \`weekday\` is the en-US short name
        (\`'Mon'\`). Use \`formatToParts\`; do not depend on the machine's zone.
      `,
      fn: 'zonedParts',
      cases: [
        { args: ['2024-03-31T22:30:00Z', 'Asia/Tokyo'], expect: { year: 2024, month: 4, day: 1, hour: 7, minute: 30, weekday: 'Mon' } },
        { args: ['2024-03-31T22:30:00Z', 'America/New_York'], expect: { year: 2024, month: 3, day: 31, hour: 18, minute: 30, weekday: 'Sun' } },
        { args: ['2024-01-01T00:00:00Z', 'UTC'], expect: { year: 2024, month: 1, day: 1, hour: 0, minute: 0, weekday: 'Mon' } },
        { args: ['2024-11-03T06:30:00Z', 'America/New_York'], expect: { year: 2024, month: 11, day: 3, hour: 1, minute: 30, weekday: 'Sun' } },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['formatting', 'time-zones'],
      starter: 'export function zonedParts(iso, timeZone) {\n  // your code here\n}\n',
      solution: code`
        export function zonedParts(iso, timeZone) {
          const parts = new Intl.DateTimeFormat('en-US', {
            timeZone, hourCycle: 'h23', weekday: 'short',
            year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
          }).formatToParts(new Date(iso));
          const get = (type) => parts.find((p) => p.type === type).value;
          return {
            year: Number(get('year')), month: Number(get('month')), day: Number(get('day')),
            hour: Number(get('hour')), minute: Number(get('minute')), weekday: get('weekday'),
          };
        }
      `,
      hints: [
        'Ask Intl for each field you need (year, month, day, hour, minute, weekday) plus the timeZone.',
        'hourCycle: "h23" makes midnight 0, not 12.',
        'formatToParts returns { type, value } objects with string values: find by type and convert with Number (except weekday).',
      ],
      explanation:
        'formatToParts is the zone-aware replacement for getHours() and friends: the local getters read the machine\'s zone, the UTC getters read UTC, and only Intl reads the zone you name. The last case is 1:30 AM on the night New York falls back, the second time that wall-clock time happens; the parts are the same as an hour earlier, which is why you store the instant and not the wall clock.',
    }),
    fnEx({
      slug: 'event-label',
      title: 'A calendar label with the zone name',
      prompt: code`
        Export \`eventLabel(iso, timeZone)\` returning an en-US label such as \`'Tue, Mar 12, 9:00 AM EDT'\`: short weekday,
        short month, numeric day, numeric hour, two-digit minute and the short zone name, all for \`timeZone\`.
        Use one \`Intl.DateTimeFormat\` call with those fields; Intl decides the punctuation.
      `,
      fn: 'eventLabel',
      cases: [
        { args: ['2024-03-12T13:00:00Z', 'America/New_York'], expect: 'Tue, Mar 12, 9:00 AM EDT' },
        { args: ['2024-03-12T13:00:00Z', 'Europe/London'], expect: 'Tue, Mar 12, 1:00 PM GMT' },
        { args: ['2024-12-31T23:30:00Z', 'Australia/Sydney'], expect: 'Wed, Jan 1, 10:30 AM GMT+11' },
      ],
      difficulty: 2,
      skills: ['formatting', 'time-zones'],
      starter: 'export function eventLabel(iso, timeZone) {\n  // your code here\n}\n',
      solution: code`
        export function eventLabel(iso, timeZone) {
          return new Intl.DateTimeFormat('en-US', {
            timeZone, weekday: 'short', month: 'short', day: 'numeric',
            hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
          }).format(new Date(iso));
        }
      `,
      hints: ['List the fields: weekday, month, day, hour, minute, timeZoneName.', 'minute: "2-digit" keeps "9:00" instead of "9:0".'],
      explanation:
        'Showing the zone name next to the time ("EDT", "GMT+11") tells the reader which clock the label uses, which matters for shared calendars. Intl knows that London is on GMT in March and that Sydney is on daylight time over New Year; a hand-built label would have to.',
    }),
    spotEx({
      slug: 'spot-missing-time-zone',
      title: 'Reminders show the server\'s time',
      prompt: 'Users say the reminder email shows the wrong time. The server runs in a UTC container. Click the line that causes it.',
      code: code`
        export function reminderText(task, user) {
          const when = new Intl.DateTimeFormat(user.locale, {
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(new Date(task.dueAt));
          return \`Hi \${user.name}, "\${task.title}" is due \${when}.\`;
        }
      `,
      bugLines: [2],
      skills: ['formatting', 'time-zones'],
      hints: ['The locale is pinned. What else must a formatter be told?'],
      explanation:
        'The formatter gets the user\'s locale but no timeZone, so it formats in the container\'s zone (UTC) and every user sees UTC wall-clock times. Pass `timeZone: user.timeZone` in the options on line 2. The instant in task.dueAt is fine; only the display is wrong.',
    }),
    quiz({
      slug: 'quiz-format-at-edge',
      prompt: 'A React client shows task due times to users around the world. What should `GET /tasks` return for each task\'s due time?',
      options: [
        "`dueAt: '2024-03-12T13:00:00.000Z'`, formatted by the client in the user's zone",
        "`dueAt: 'Tue, Mar 12, 9:00 AM EDT'`, formatted once by the server",
        "`dueAt: '2024-03-12T09:00:00'`, the creator's local wall time without an offset",
        "`dueAt: 'Mar 12, 2024'` plus a separate `dueTime: '9:00 AM'` field",
      ],
      answer: 0,
      skills: ['formatting', 'time-zones'],
      explanation:
        'The API sends the instant; each client formats it for its own viewer, locale and zone. A server-formatted string is right for one reader and wrong for the rest, and it cannot be sorted or re-formatted. A wall time without an offset is not an instant at all. Split date and time strings lose the zone too.',
    }),
    matchEx({
      slug: 'match-noon-utc',
      title: 'Noon UTC on 1 July 2024',
      prompt: 'Match each zone with what `Intl.DateTimeFormat(\'en-US\', { timeZone, timeStyle: \'short\' })` prints for `2024-07-01T12:00:00Z`.',
      pairs: [
        ['America/Los_Angeles', '5:00 AM'],
        ['America/New_York', '8:00 AM'],
        ['Europe/London', '1:00 PM'],
        ['Asia/Kolkata', '5:30 PM'],
        ['Asia/Tokyo', '9:00 PM'],
      ],
      difficulty: 2,
      skills: ['time-zones'],
      explanation:
        'In July, Los Angeles is UTC-7 and New York UTC-4 (daylight time), London UTC+1 (BST), Kolkata UTC+5:30 all year and Tokyo UTC+9 all year. Offsets are not whole hours everywhere, and they change with the season in some zones and not others, which is why you name the zone and let Intl apply the offset.',
    }),
    writtenEx({
      slug: 'explain-format-in-zone',
      title: 'Explain: format with an explicit timeZone',
      tier: 'core',
      difficulty: 2,
      skills: ['formatting', 'time-zones'],
      prompt: 'In 2–3 sentences, explain where a CRUD app should turn an instant into text, which two options it must pass to `Intl.DateTimeFormat`, and why leaving the time zone out is a bug.',
      solution:
        'Keep the raw instant in data and APIs and format it once, in the view, with Intl.DateTimeFormat given the viewer\'s locale and IANA timeZone. Without timeZone, Intl uses the zone of whatever machine runs the code, so the server, the CI box and each browser print different times and even different dates.',
      rubric: [
        { id: 'edge', label: 'Says to format only at the view edge, keeping the raw instant in data and APIs.' },
        { id: 'options', label: 'Names both the locale and the timeZone option.' },
        { id: 'why', label: 'Explains the why: without timeZone the machine\'s zone is used, so output differs between server, CI and users.' },
      ],
      hints: ['Which machine\'s zone does Intl use when you do not say?'],
      explanation: 'Intl already knows every zone\'s offsets and every locale\'s formats. Your job is to tell it which ones, every time, at the one place where text is made.',
    }),
  ]
);

// ---------- Lesson: the user's today, from a stored IANA zone ----------

const traceStartOfDay = await traceStateEx({
  slug: 'trace-start-of-day',
  title: 'Trace: turn a local wall time into an instant',
  tier: 'core',
  skills: ['time-zones'],
  code: code`
    const offsetAt = (ms, timeZone) => {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23',
        year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(ms);
      const n = (type) => Number(parts.find((p) => p.type === type).value);
      return (Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute')) - ms) / 60000;
    };
    const zone = 'America/New_York';
    const wall = Date.parse('2024-03-10T04:00:00Z'); // 04:00 local, read as if it were UTC
    const first = offsetAt(wall, zone);
    let start = wall - first * 60000;
    const second = offsetAt(start, zone);
    if (second !== first) start = wall - second * 60000;
    const iso = new Date(start).toISOString();
    console.log(iso);
  `,
  probes: { 10: ['first'], 11: ['new Date(start).toISOString()'], 12: ['second'] },
  end: ['iso'],
  ask: [{ line: 10, vars: ['first'] }, { line: 12, vars: ['second'] }, { end: true, vars: ['iso'] }],
  hints: [
    'Each probe shows the values just before its line runs.',
    'New York is UTC-5 (-300 minutes) until 07:00Z on 10 March 2024, then UTC-4 (-240).',
    'The first guess reads the offset at the wrong instant; the second read happens at the corrected instant.',
  ],
  explanation:
    'The trick converts "04:00 on 10 March in New York" to an instant without a library. Reading the wall clock as if it were UTC gives an instant five hours too early, and the offset there (-300, still winter time) moves it to 09:00Z. But 09:00Z is after the 07:00Z jump to daylight time, where the offset is -240, so the second pass corrects the start to 08:00Z, which really is 04:00 EDT. Most days both reads agree; the second read is for the hours after a change.',
});

const usersTodayLesson = lesson(
  'users-today',
  "The user's today, from a stored IANA zone",
  `
## "Today" is a question about a zone

At \`2024-03-31T22:30:00Z\` it is still March 31 in New York, but already April 1 in Berlin and Tokyo. "Is this task due today?", "show today's orders", "group the feed by day" all need **the user's** calendar date, not the server's and not UTC's.

\`\`\`js
function localDateKey(iso, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(iso));
  const get = (type) => parts.find((p) => p.type === type).value;
  return \`\${get('year')}-\${get('month')}-\${get('day')}\`;
}
localDateKey('2024-03-31T22:30:00Z', 'America/New_York'); // '2024-03-31'
localDateKey('2024-03-31T22:30:00Z', 'Asia/Tokyo');       // '2024-04-01'
\`\`\`

The \`'YYYY-MM-DD'\` key compares and sorts as a string, and it matches a date-only field such as a due date.

## Store the zone as an IANA id

To answer "what is today for this user?" on the server, the user row needs their zone. Store the **IANA id**:

| Store | Problem |
|---|---|
| \`'America/New_York'\` | correct: Intl knows its whole history of offsets and DST rules |
| \`'-05:00'\` | an offset is a snapshot: New York is \`-04:00\` all summer |
| \`'EST'\` | abbreviations are ambiguous (IST is India, Ireland and Israel) and Intl treats them oddly |

Get it from the browser with \`Intl.DateTimeFormat().resolvedOptions().timeZone\` (the one place where the default zone is what you want: it is the user's own), send it with the signup form, and validate it on the server before saving:

\`\`\`js
function normalizeTimeZone(input) {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: input }).resolvedOptions().timeZone; // canonical spelling
  } catch {
    return null; // RangeError: not a zone Intl knows
  }
}
\`\`\`

Intl also accepts offsets such as \`'+01:00'\` and some abbreviations, so an app that wants real zones adds its own rule (for example: \`'UTC'\` or an id containing \`/\`).

## From the user's wall clock back to an instant

"Today's orders" is a half-open range \`[start of the user's day, start of the next day)\` in UTC instants. To get the start of a local day you need the zone's **offset** at that moment, which Intl gives you indirectly: format an instant into parts, rebuild those parts with \`Date.UTC\`, and subtract.

\`\`\`js
${PARTS_HELPER}
offsetMinutes('2024-01-15T12:00:00Z', 'America/New_York'); // -300
offsetMinutes('2024-07-15T12:00:00Z', 'America/New_York'); // -240
\`\`\`

Then read the wall time "as if it were UTC", subtract the offset, and check the offset once more at the result (the offset can change between the two). The trace below walks through it.

### Common mistakes

- \`new Date(nowIso).toISOString().slice(0, 10)\`: the UTC date, wrong for users west of UTC every evening and east of UTC every morning.
- \`getDate()\`/\`getHours()\`: the machine's zone, which on a server is nobody's.
- Storing an offset or an abbreviation in the user profile.
- Assuming every day starts at midnight: a few zones have skipped midnight on DST days. Converting a time that falls in a gap is the next module's job.
`,
  [
    retrieve('dates-formatting/timestamps/store-utc-instants', quiz({
      slug: 'quiz-orders-today',
      title: 'Which instants are stored?',
      prompt: 'A shop stores `orders.created_at` as UTC ISO strings. A manager in Tokyo opens "Today\'s orders" at `2024-04-01T01:00:00Z`. Which rows should the page show?',
      options: [
        "Rows from `'2024-03-31T15:00:00Z'` up to, not including, `'2024-04-01T15:00:00Z'`",
        "Rows from `'2024-04-01T00:00:00Z'` up to, not including, `'2024-04-02T00:00:00Z'`",
        "Rows whose `created_at` starts with `'2024-04-01'`, the UTC date of the request time",
        "Rows from `'2024-03-31T01:00:00Z'` up to `'2024-04-01T01:00:00Z'`, the last 24 hours",
      ],
      answer: 0,
      skills: ['time-zones', 'timestamps'],
      explanation:
        'At 01:00Z it is 10:00 on April 1 in Tokyo (UTC+9), so "today" is the Tokyo day April 1, which starts at 15:00Z on March 31 and ends at 15:00Z on April 1. The stored instants stay in UTC; only the range boundaries come from the user\'s zone. The UTC date and "the last 24 hours" both answer a different question.',
    })),
    quiz({
      slug: 'quiz-whose-today',
      prompt: "At `2024-03-31T22:30:00Z` a task is due `'2024-04-01'`. For which users is it due **today**?",
      options: [
        'Users in Berlin and Tokyo, not New York',
        'Users in New York, but not in Berlin or Tokyo',
        'Every user: the due date is the same for all',
        'No user: it is still March 31 in UTC',
      ],
      answer: 0,
      skills: ['time-zones'],
      explanation:
        'Berlin (UTC+2 after its March 31 switch) is at 00:30 on April 1 and Tokyo (UTC+9) at 07:30 on April 1, so it is due today there. New York (UTC-4) is at 6:30 PM on March 31: due tomorrow. The UTC date is nobody\'s "today" here.',
    }),
    outputEx({
      slug: 'output-local-dates',
      code: code`
        const key = (iso, timeZone) =>
          new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
        const at = '2024-01-01T04:59:00Z';
        console.log(key(at, 'UTC'));
        console.log(key(at, 'America/New_York'));
        console.log(key(at, 'Asia/Kathmandu'));
      `,
      difficulty: 2,
      skills: ['time-zones'],
      hints: ['The en-CA locale prints dates as YYYY-MM-DD.', 'New York is UTC-5 in January; Kathmandu is UTC+5:45.'],
      explanation:
        'At 04:59Z on New Year\'s Day it is already January 1 in UTC and in Kathmandu (10:44), but New York is at 11:59 PM on December 31. The en-CA locale happens to print ISO-shaped dates, a handy shortcut; formatToParts is the version that does not depend on a locale\'s layout.',
    }),
    fnEx({
      slug: 'local-date-key',
      title: "The user's calendar date",
      prompt: code`
        Export \`localDateKey(iso, timeZone)\` returning the calendar date of the instant in \`timeZone\` as \`'YYYY-MM-DD'\`.
        It must not depend on the machine's zone.
      `,
      fn: 'localDateKey',
      cases: [
        { args: ['2024-03-31T22:30:00Z', 'America/New_York'], expect: '2024-03-31' },
        { args: ['2024-03-31T22:30:00Z', 'Asia/Tokyo'], expect: '2024-04-01' },
        { args: ['2024-01-01T04:59:00Z', 'America/New_York'], expect: '2023-12-31' },
        { args: ['2024-12-31T18:20:00Z', 'Asia/Kathmandu'], expect: '2025-01-01' },
        { args: ['2024-12-31T18:10:00Z', 'Asia/Kathmandu'], expect: '2024-12-31' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['time-zones'],
      starter: 'export function localDateKey(iso, timeZone) {\n  // your code here\n}\n',
      solution: code`
        export function localDateKey(iso, timeZone) {
          const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
            .formatToParts(new Date(iso));
          const get = (type) => parts.find((p) => p.type === type).value;
          return \`\${get('year')}-\${get('month')}-\${get('day')}\`;
        }
      `,
      hints: [
        'Ask Intl.DateTimeFormat for year, month and day in that timeZone.',
        'month: "2-digit" and day: "2-digit" give zero-padded strings.',
        'formatToParts lets you pick each part by its type and join them with dashes.',
      ],
      explanation:
        'The date of an instant is a zone question, so the zone goes into the formatter and the parts come out already shifted, DST and half-hour offsets included. The Kathmandu cases sit ten minutes either side of its midnight (UTC+5:45), a boundary no "add whole hours" shortcut would find.',
    }),
    fnEx({
      slug: 'is-due-today',
      reviewOf: 'dates-formatting/formatting/users-today/agenda-by-day',
      title: 'Due today for this user?',
      prompt: code`
        Export \`isDueToday(dueDate, nowIso, timeZone)\`. \`dueDate\` is a date-only \`'YYYY-MM-DD'\` string, \`nowIso\` is the
        current instant (injected) and \`timeZone\` is the user's stored IANA zone. Return \`true\` when the user's calendar date
        at \`nowIso\` equals \`dueDate\`.
      `,
      fn: 'isDueToday',
      cases: [
        { args: ['2024-04-01', '2024-03-31T22:30:00Z', 'Asia/Tokyo'], expect: true },
        { args: ['2024-04-01', '2024-03-31T22:30:00Z', 'America/New_York'], expect: false },
        { args: ['2024-03-31', '2024-03-31T22:30:00Z', 'America/New_York'], expect: true },
        { args: ['2024-03-31', '2024-04-01T03:59:00Z', 'America/New_York'], expect: true },
        { args: ['2024-03-31', '2024-04-01T04:00:00Z', 'America/New_York'], expect: false },
      ],
      difficulty: 2,
      skills: ['time-zones', 'date-only'],
      starter: 'export function isDueToday(dueDate, nowIso, timeZone) {\n  // your code here\n}\n',
      solution: code`
        export function isDueToday(dueDate, nowIso, timeZone) {
          const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
            .formatToParts(new Date(nowIso));
          const get = (type) => parts.find((p) => p.type === type).value;
          return \`\${get('year')}-\${get('month')}-\${get('day')}\` === dueDate;
        }
      `,
      hints: ['Turn nowIso into the user\'s YYYY-MM-DD date, then compare strings.', 'The last two cases are one minute either side of midnight in New York (UTC-4 in daylight time).'],
      explanation:
        'A due date has no zone of its own; "due today" asks which date it is for this user right now. Computing the user\'s date key and comparing strings is exact, and it flips at the user\'s midnight (04:00Z for New York in summer), not at UTC midnight.',
    }),
    fnEx({
      slug: 'normalize-time-zone',
      title: 'Validate a time zone before saving it',
      prompt: code`
        A profile form sends the browser's time zone. Export \`normalizeTimeZone(input)\` returning the canonical IANA id to store, or \`null\`:
        - Trim the string. Non-strings return \`null\`.
        - Accept only \`'UTC'\` or an id that contains \`/\` (so offsets like \`'+01:00'\` and abbreviations like \`'EST'\` return \`null\`).
        - Accept it only when \`Intl.DateTimeFormat\` accepts it as a \`timeZone\`, and return the spelling Intl resolves it to
          (\`'america/new_york'\` becomes \`'America/New_York'\`, \`'US/Eastern'\` becomes \`'America/New_York'\`).
      `,
      fn: 'normalizeTimeZone',
      cases: [
        { args: ['America/New_York'], expect: 'America/New_York' },
        { args: ['america/new_york'], expect: 'America/New_York' },
        { args: [' Europe/Berlin '], expect: 'Europe/Berlin' },
        { args: ['US/Eastern'], expect: 'America/New_York' },
        { args: ['UTC'], expect: 'UTC' },
        { args: ['+01:00'], expect: null },
        { args: ['EST'], expect: null },
        { args: ['Mars/Olympus'], expect: null },
        { args: [''], expect: null },
        { args: [42], expect: null },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['time-zones', 'crud-validation'],
      starter: 'export function normalizeTimeZone(input) {\n  // your code here\n}\n',
      solution: code`
        export function normalizeTimeZone(input) {
          if (typeof input !== 'string') return null;
          const zone = input.trim();
          if (zone !== 'UTC' && !zone.includes('/')) return null;
          try {
            return new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone;
          } catch {
            return null;
          }
        }
      `,
      hints: [
        'Reject the shapes you do not want (no slash and not "UTC") before asking Intl.',
        'new Intl.DateTimeFormat("en-US", { timeZone }) throws a RangeError for a zone it does not know.',
        'resolvedOptions().timeZone gives the canonical spelling to store.',
      ],
      explanation:
        'Intl is the zone database, so asking it is the validation: an unknown id throws a RangeError. resolvedOptions().timeZone canonicalizes case and old aliases, so one user cannot be stored as three spellings. The slash rule exists because Intl also accepts offsets and some abbreviations, which are exactly what a profile must not store: an offset is right for half the year and an abbreviation can mean several zones.',
    }),
    fnEx({
      slug: 'offset-minutes',
      title: "A zone's offset at an instant",
      prompt: code`
        Export \`offsetMinutes(iso, timeZone)\`: the zone's UTC offset at that instant in minutes (New York in January: \`-300\`;
        Kolkata: \`330\`). Format the instant into parts in \`timeZone\`, rebuild those parts with \`Date.UTC\`, and subtract
        the instant.
      `,
      fn: 'offsetMinutes',
      cases: [
        { args: ['2024-01-15T12:00:00Z', 'America/New_York'], expect: -300 },
        { args: ['2024-07-15T12:00:00Z', 'America/New_York'], expect: -240 },
        { args: ['2024-07-15T12:00:00Z', 'Asia/Kolkata'], expect: 330 },
        { args: ['2024-03-10T06:59:00Z', 'America/New_York'], expect: -300 },
        { args: ['2024-03-10T07:00:00Z', 'America/New_York'], expect: -240 },
        { args: ['2024-01-15T12:00:00Z', 'Australia/Sydney'], expect: 660 },
        { args: ['2024-07-15T12:00:00Z', 'UTC'], expect: 0 },
      ],
      difficulty: 2,
      skills: ['time-zones'],
      starter: 'export function offsetMinutes(iso, timeZone) {\n  // your code here\n}\n',
      solution: PARTS_HELPER.replace(/^\/\/.*\n/, '').replace('function offsetMinutes', 'export function offsetMinutes'),
      hints: [
        'formatToParts with hourCycle "h23" and year, month, day, hour, minute, second gives the wall clock.',
        'Date.UTC(year, month - 1, day, hour, minute, second) reads that wall clock as if it were UTC.',
        'The difference from the real instant, divided by 60000, is the offset in minutes.',
      ],
      explanation:
        'Intl does not hand you an offset number directly, but it hands you the wall clock, and wall clock minus instant is the offset. The two New York cases one minute apart show the jump to daylight time at 07:00Z on 10 March 2024; Sydney in January is on daylight time (+11). Because the offset comes from the zone\'s rules at that instant, no table of offsets is ever stored.',
    }),
    fnEx({
      slug: 'local-time-to-instant',
      title: 'A local wall time as an instant',
      prompt: code`
        Export \`localTimeToInstant(dateKey, time, timeZone)\` returning the instant (canonical ISO) when the wall clock in \`timeZone\`
        shows \`time\` (\`'HH:MM'\`) on \`dateKey\` (\`'YYYY-MM-DD'\`). \`offsetMinutes\` is given in the starter. Read the wall time as if it
        were UTC, subtract the offset there, then check the offset at that result and correct once if it differs (the trace in this
        lesson shows why). Times that fall in a DST gap are the next module's job; they are not tested here.
      `,
      fn: 'localTimeToInstant',
      cases: [
        { args: ['2024-03-10', '00:00', 'America/New_York'], expect: '2024-03-10T05:00:00.000Z' },
        { args: ['2024-07-01', '00:00', 'America/New_York'], expect: '2024-07-01T04:00:00.000Z' },
        { args: ['2024-03-10', '04:00', 'America/New_York'], expect: '2024-03-10T08:00:00.000Z' },
        { args: ['2024-04-01', '00:00', 'Asia/Tokyo'], expect: '2024-03-31T15:00:00.000Z' },
        { args: ['2024-01-01', '00:00', 'Asia/Kathmandu'], expect: '2023-12-31T18:15:00.000Z' },
        { args: ['2024-10-27', '00:00', 'Europe/Berlin'], expect: '2024-10-26T22:00:00.000Z' },
        { args: ['2024-03-31', '01:30', 'Europe/Berlin'], expect: '2024-03-31T00:30:00.000Z' },
      ],
      difficulty: 2,
      skills: ['time-zones'],
      starter: `${PARTS_HELPER}\n\nexport function localTimeToInstant(dateKey, time, timeZone) {\n  // your code here\n}\n`,
      solution: `${PARTS_HELPER}\n\n` + code`
        export function localTimeToInstant(dateKey, time, timeZone) {
          const wall = Date.parse(\`\${dateKey}T\${time}:00Z\`);
          const first = offsetMinutes(new Date(wall).toISOString(), timeZone);
          let start = wall - first * 60000;
          const second = offsetMinutes(new Date(start).toISOString(), timeZone);
          if (second !== first) start = wall - second * 60000;
          return new Date(start).toISOString();
        }
      `,
      hints: [
        'wall = Date.parse(`${dateKey}T${time}:00Z`) is the wall time read as if it were UTC.',
        'Subtract offsetMinutes(...) * 60000 to move it to the real instant.',
        'Ask for the offset again at that result; if it differs, subtract the new one from wall instead.',
      ],
      explanation:
        'With time "00:00" this gives the start of the user\'s day, and the next day\'s start is its end: a local day is a half-open range of instants. 04:00 on 10 March in New York and 01:30 on 31 March in Berlin are the cases where the first guess reads the offset on the wrong side of a DST change and the second read fixes it. The Berlin midnight on 27 October is still summer time (+2), so that day starts at 22:00Z the evening before and lasts 25 hours.',
    }),
    traceStartOfDay,
    quiz({
      slug: 'quiz-offset-not-zone',
      prompt: "A user in New York signed up in January, and the app saved `time_zone = '-05:00'`. What goes wrong in July?",
      options: [
        'Times and "today" boundaries are an hour off',
        'Nothing: New York is always five hours behind UTC',
        'Intl throws a RangeError for the offset string',
        'Only the dates are wrong; the times are still right',
      ],
      answer: 0,
      skills: ['time-zones'],
      explanation:
        'An offset is a snapshot of one season. New York is UTC-4 from March to November, so a stored -05:00 shows 8:00 for a 9:00 meeting and moves the user\'s midnight by an hour. Intl does accept offset strings, so nothing even errors. Store \'America/New_York\' and let Intl apply the right offset for each instant.',
    }),
    spotEx({
      slug: 'spot-utc-today',
      title: 'Overdue every evening',
      prompt: 'Users in California see their tasks marked overdue every evening, hours before the due date ends. Click the line that causes it.',
      code: code`
        export function isOverdue(task, nowIso, user) {
          if (task.done) return false;
          const today = new Date(nowIso).toISOString().slice(0, 10);
          return task.dueDate < today;
        }
      `,
      bugLines: [3],
      skills: ['time-zones', 'date-only'],
      hints: ['Which zone does toISOString use?'],
      explanation:
        'toISOString is always UTC, so after 4 or 5 PM in California the "today" here is already tomorrow and a task due today counts as overdue. Compute today in the user\'s stored zone instead, with Intl and user.timeZone. Comparing two YYYY-MM-DD strings on line 4 is fine.',
    }),
    writtenEx({
      slug: 'explain-store-iana-zone',
      title: "Explain: the user's today needs their zone",
      tier: 'core',
      difficulty: 2,
      skills: ['time-zones'],
      prompt: 'In 2–3 sentences, explain how the server decides which calendar day it is for a user, what it must store on the user to do that, and why an offset such as `-05:00` is not enough.',
      solution:
        'The server formats the current instant in the user\'s time zone with Intl to get their YYYY-MM-DD date, and turns that day back into a UTC range for queries. So the user row stores an IANA zone id such as America/New_York, validated with Intl. An offset is only right for one season: DST changes it, so dates and times drift by an hour.',
      rubric: [
        { id: 'compute', label: 'Says the user\'s date comes from formatting the instant in their zone (not the UTC or server date).' },
        { id: 'store-iana', label: 'Says to store an IANA zone id, validated before saving.' },
        { id: 'why', label: 'Explains the why: an offset is a snapshot that DST changes (abbreviations are ambiguous), so times drift.' },
      ],
      hints: ['What is New York\'s offset in July?'],
      explanation: 'An IANA id is a pointer into the zone database, which knows the past and future offsets; an offset is one row of it.',
    }),
    fnEx({
      slug: 'agenda-by-day',
      title: 'Challenge: an agenda grouped by local day',
      prompt: code`
        Export \`agendaByDay(events, timeZone)\`. Each event is \`{ title, at }\` with \`at\` an ISO instant. Return
        \`[{ date: 'YYYY-MM-DD', titles: [...] }]\`, one entry per calendar date **in \`timeZone\`**, dates ascending, titles in
        time order within a day. An empty list returns \`[]\`.
      `,
      fn: 'agendaByDay',
      cases: [
        {
          args: [[
            { title: 'Retro', at: '2024-03-12T01:00:00Z' },
            { title: 'Standup', at: '2024-03-11T13:00:00Z' },
            { title: 'Lunch', at: '2024-03-11T16:30:00Z' },
          ], 'America/New_York'],
          expect: [{ date: '2024-03-11', titles: ['Standup', 'Lunch', 'Retro'] }],
        },
        {
          args: [[
            { title: 'Retro', at: '2024-03-12T01:00:00Z' },
            { title: 'Standup', at: '2024-03-11T13:00:00Z' },
          ], 'Europe/London'],
          expect: [{ date: '2024-03-11', titles: ['Standup'] }, { date: '2024-03-12', titles: ['Retro'] }],
        },
        { args: [[], 'UTC'], expect: [] },
      ],
      difficulty: 3,
      skills: ['time-zones'],
      starter: 'export function agendaByDay(events, timeZone) {\n  // your code here\n}\n',
      solution: code`
        export function agendaByDay(events, timeZone) {
          const fmt = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
          const keyOf = (iso) => {
            const parts = fmt.formatToParts(new Date(iso));
            const get = (type) => parts.find((p) => p.type === type).value;
            return \`\${get('year')}-\${get('month')}-\${get('day')}\`;
          };
          const sorted = [...events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
          const days = [];
          for (const e of sorted) {
            const date = keyOf(e.at);
            const last = days[days.length - 1];
            if (last && last.date === date) last.titles.push(e.title);
            else days.push({ date, titles: [e.title] });
          }
          return days;
        }
      `,
      hints: [
        'Sort a copy by instant first; then events of one local day are next to each other.',
        'Compute each event\'s local date key with one reused formatter.',
        'Start a new group whenever the key changes.',
      ],
      explanation:
        'The same three events are one day in New York and two days in London: 01:00Z on March 12 is 9:00 PM on March 11 in New York (EDT) but 1:00 AM on March 12 in London. Grouping by the UTC date would be right for neither. Sorting by instant before grouping keeps both the days and the titles in order with one pass.',
    }),
  ]
);

// ---------- Lesson: relative time ----------

const relativeTimeLesson = lesson(
  'relative-time',
  'Relative time with Intl.RelativeTimeFormat',
  `
## "3 hours ago" without string building

Feeds, comments and notifications show relative times. Do not build them by hand (\`n + ' day' + (n === 1 ? '' : 's') + ' ago'\`): plurals, word order and words like "yesterday" differ by language. \`Intl.RelativeTimeFormat\` does it:

\`\`\`js
const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
rtf.format(-3, 'hour');   // '3 hours ago'
rtf.format(-1, 'day');    // 'yesterday'   (numeric: 'always' says '1 day ago')
rtf.format(2, 'week');    // 'in 2 weeks'
rtf.format(0, 'second');  // 'now'
new Intl.RelativeTimeFormat('de', { numeric: 'auto' }).format(-1, 'day'); // 'gestern'
\`\`\`

Negative values are the past, positive the future. Your code picks the **value and the unit**; Intl picks the words.

## Picking the unit

Compute the difference from an **injected** \`now\`, then take the largest unit that fits:

\`\`\`js
const UNITS = [['year', 365 * 86400000], ['month', 30 * 86400000], ['week', 7 * 86400000],
  ['day', 86400000], ['hour', 3600000], ['minute', 60000], ['second', 1000]];
\`\`\`

Divide and truncate toward zero (\`Math.trunc\`) so "89 minutes ago" reads "1 hour ago", not "2 hours ago".

## Elapsed time vs calendar days

Elapsed-time units are right for "posted 3 hours ago". For day labels ("today", "yesterday") the question is the **user's calendar**: a comment at 11:30 PM is "yesterday" at 12:30 AM, only an hour later. Compute both local date keys in the user's zone, subtract them in days, and format with the unit \`'day'\`.

### Common mistakes

- Hand-built strings: "1 days ago", "in -2 days", English only.
- Calling \`Date.now()\` inside the formatter, so tests cannot pin it and server-rendered labels go stale. Inject \`now\`.
- Using elapsed 24-hour periods for "yesterday".
- Rounding with \`Math.round\` and showing "2 hours ago" for 90 minutes.
`,
  [
    quiz({
      slug: 'quiz-numeric-auto',
      prompt: "What does `new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(-1, 'day')` return?",
      options: ["'yesterday'", "'1 day ago'", "'-1 days'", "'a day ago'"],
      answer: 0,
      skills: ['formatting'],
      explanation:
        "numeric: 'auto' lets Intl use a word when the language has one: yesterday, tomorrow, now, last month. With the default numeric: 'always' the same call returns '1 day ago'. Neither ever produces '-1 days'; the sign only decides past or future.",
    }),
    outputEx({
      slug: 'output-rtf',
      code: code`
        const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
        console.log(rtf.format(-3, 'hour'));
        console.log(rtf.format(1, 'day'));
        console.log(rtf.format(-1, 'month'));
        console.log(new Intl.RelativeTimeFormat('en').format(-1, 'day'));
      `,
      skills: ['formatting'],
      hints: ['numeric: "auto" uses words such as tomorrow and last month; the last formatter uses the default.'],
      explanation:
        'Past values read "... ago", future ones "in ...". With numeric: \'auto\' one day ahead is "tomorrow" and one month back is "last month". The last formatter has the default numeric: \'always\', so it prints "1 day ago".',
    }),
    fnEx({
      slug: 'relative-label',
      title: 'Posted ... ago',
      prompt: code`
        Export \`relativeLabel(thenIso, nowIso)\` returning an English relative label from \`Intl.RelativeTimeFormat('en', { numeric: 'auto' })\`.
        Let \`diff = then - now\` in ms. Use the first unit whose length fits in \`|diff|\`, from: year (365 days), month (30 days), week (7 days),
        day, hour, minute, second (use second when nothing larger fits). The value is \`Math.trunc(diff / unitLength)\`.
      `,
      fn: 'relativeLabel',
      cases: [
        { args: ['2024-03-10T11:59:30Z', '2024-03-10T12:00:00Z'], expect: '30 seconds ago' },
        { args: ['2024-03-10T11:15:00Z', '2024-03-10T12:00:00Z'], expect: '45 minutes ago' },
        { args: ['2024-03-10T10:31:00Z', '2024-03-10T12:00:00Z'], expect: '1 hour ago' },
        { args: ['2024-03-09T12:00:00Z', '2024-03-10T12:00:00Z'], expect: 'yesterday' },
        { args: ['2024-03-12T13:00:00Z', '2024-03-10T12:00:00Z'], expect: 'in 2 days' },
        { args: ['2024-02-20T12:00:00Z', '2024-03-10T12:00:00Z'], expect: '2 weeks ago' },
        { args: ['2023-01-10T12:00:00Z', '2024-03-10T12:00:00Z'], expect: 'last year' },
        { args: ['2024-03-10T12:00:00Z', '2024-03-10T12:00:00Z'], expect: 'now' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['formatting'],
      starter: 'export function relativeLabel(thenIso, nowIso) {\n  // your code here\n}\n',
      solution: code`
        const DAY = 86400000;
        const UNITS = [['year', 365 * DAY], ['month', 30 * DAY], ['week', 7 * DAY], ['day', DAY], ['hour', 3600000], ['minute', 60000]];
        const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

        export function relativeLabel(thenIso, nowIso) {
          const diff = Date.parse(thenIso) - Date.parse(nowIso);
          for (const [unit, length] of UNITS) {
            if (Math.abs(diff) >= length) return rtf.format(Math.trunc(diff / length), unit);
          }
          return rtf.format(Math.trunc(diff / 1000), 'second');
        }
      `,
      hints: [
        'Keep the units in a table from largest to smallest.',
        'Compare Math.abs(diff) with each unit length; the sign stays in the value.',
        'Math.trunc(-89 minutes / 1 hour) is -1, which Intl prints as "1 hour ago".',
      ],
      explanation:
        'Your code chooses a number and a unit; Intl chooses the words, including "yesterday", "last year" and "now". Truncating keeps 89 minutes at "1 hour ago". The injected nowIso makes every case reproducible, and the same function renders "in 2 days" for future instants without a second code path.',
    }),
    fnEx({
      slug: 'day-label',
      title: 'Today, yesterday, in the user\'s calendar',
      prompt: code`
        Export \`dayLabel(thenIso, nowIso, timeZone)\`: compute the calendar date of both instants **in \`timeZone\`**, take the
        difference in whole days (then minus now) and return \`Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(days, 'day')\`
        (\`'today'\`, \`'yesterday'\`, \`'3 days ago'\`, \`'tomorrow'\`).
      `,
      fn: 'dayLabel',
      cases: [
        { args: ['2024-03-10T04:30:00Z', '2024-03-10T05:30:00Z', 'America/New_York'], expect: 'yesterday' },
        { args: ['2024-03-10T04:30:00Z', '2024-03-10T05:30:00Z', 'UTC'], expect: 'today' },
        { args: ['2024-03-07T15:00:00Z', '2024-03-10T15:00:00Z', 'Asia/Tokyo'], expect: '3 days ago' },
        { args: ['2024-03-10T16:00:00Z', '2024-03-10T14:00:00Z', 'Asia/Tokyo'], expect: 'tomorrow' },
        { args: ['2024-03-11T01:00:00Z', '2024-03-10T15:00:00Z', 'Asia/Tokyo'], expect: 'today' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['formatting', 'time-zones'],
      starter: 'export function dayLabel(thenIso, nowIso, timeZone) {\n  // your code here\n}\n',
      solution: code`
        const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

        function dateKey(iso, timeZone) {
          const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
            .formatToParts(new Date(iso));
          const get = (type) => parts.find((p) => p.type === type).value;
          return \`\${get('year')}-\${get('month')}-\${get('day')}\`;
        }

        export function dayLabel(thenIso, nowIso, timeZone) {
          const then = Date.parse(dateKey(thenIso, timeZone) + 'T00:00:00Z');
          const now = Date.parse(dateKey(nowIso, timeZone) + 'T00:00:00Z');
          return rtf.format((then - now) / 86400000, 'day');
        }
      `,
      hints: [
        'Reuse the localDateKey idea from the previous lesson for both instants.',
        'Two YYYY-MM-DD dates read as UTC midnights are a whole number of days apart.',
        'Format that number with the unit "day".',
      ],
      explanation:
        'The first case is one hour of elapsed time (11:30 PM to 12:30 AM in New York) and still "yesterday", because the user\'s calendar date changed. The same instants in UTC are both on March 10: "today". Reading the two date keys as UTC midnights turns calendar dates into exact day counts, since UTC days are always 24 hours.',
    }),
    quiz({
      slug: 'quiz-calendar-vs-elapsed',
      prompt: 'A comment was posted at 11:30 PM and the user reads it at 12:30 AM, in their own zone. Which label is right for a "day" heading in the feed?',
      options: ["'Yesterday'", "'Today'", "'1 hour ago, so today'", "'0 days ago'"],
      answer: 0,
      skills: ['formatting', 'time-zones'],
      explanation:
        'Day headings follow the reader\'s calendar: the comment is from the previous date, so it is yesterday even though only an hour has passed. "1 hour ago" is a fine elapsed-time label, but it answers a different question. Dividing elapsed ms by 24 hours gives 0 days and the wrong heading.',
    }),
    spotEx({
      slug: 'spot-hand-built-ago',
      title: '"1 days ago" in production',
      prompt: 'The feed shows labels like "1 days ago" and, for scheduled posts, "-2 days ago". Click the line to replace with Intl.',
      code: code`
        const DAY = 86400000;
        export function ago(thenIso, nowIso) {
          const days = Math.trunc((Date.parse(nowIso) - Date.parse(thenIso)) / DAY);
          return days + ' days ago';
        }
      `,
      bugLines: [4],
      skills: ['formatting'],
      hints: ['Which line decides the words, the plural and the direction?'],
      explanation:
        'Line 4 hard-codes the plural and the past tense, so it says "1 days ago" and "-2 days ago" and only ever English. Return `new Intl.RelativeTimeFormat(\'en\', { numeric: \'auto\' }).format(-days, \'day\')` instead: Intl handles plurals, "yesterday", the future ("in 2 days") and other languages.',
    }),
    reviewEx({
      slug: 'review-activity-feed',
      title: 'Review: an activity feed',
      tier: 'core',
      skills: ['formatting', 'time-zones'],
      before: code`
        export function feedItem(event) {
          return { id: event.id, text: event.text, at: event.at };
        }
      `,
      after: code`
        export function feedItem(event, user) {
          const minutes = Math.round((Date.now() - Date.parse(event.at)) / 60000);
          const label = minutes < 60 ? minutes + ' minutes ago' : Math.round(minutes / 60) + ' hours ago';
          const isYesterday = Date.now() - Date.parse(event.at) < 2 * 86400000 && minutes >= 1440;
          return { id: event.id, text: event.text, label, isYesterday };
        }
      `,
      issues: [
        { match: 'Math.round((Date.now()', category: 'test-gap', note: 'Reads the real clock inside the function, so no test can pin "now" and server-rendered labels go stale. Inject `nowIso`.' },
        { match: "' minutes ago'", category: 'bug', note: 'Hand-built English: "1 minutes ago", no future, no other languages, and Math.round turns 90 minutes into "2 hours ago". Use Intl.RelativeTimeFormat with Math.trunc.' },
        { match: 'const isYesterday', category: 'bug', note: '"Yesterday" is the user\'s calendar date, not 24 to 48 elapsed hours: compare date keys computed in `user.timeZone`.' },
        { match: 'return { id: event.id, text: event.text, label', category: 'bug', note: 'The payload now carries a formatted label and drops the raw `at` instant, so clients cannot sort, re-format or localize it. Keep `at` and format in the client.' },
      ],
      explanation: 'The original handler was fine: it sent the raw instant. The change moved formatting into the API and hand-built it.',
    }),
    matchEx({
      slug: 'match-rtf-outputs',
      title: 'What does it print?',
      prompt: "Match each call on `new Intl.RelativeTimeFormat('en', { numeric: 'auto' })` with its output.",
      pairs: [
        ["format(-1, 'day')", 'yesterday'],
        ["format(1, 'day')", 'tomorrow'],
        ["format(0, 'day')", 'today'],
        ["format(-2, 'day')", '2 days ago'],
        ["format(1, 'week')", 'next week'],
        ["format(-5, 'minute')", '5 minutes ago'],
      ],
      skills: ['formatting'],
      explanation:
        'With numeric: \'auto\', values that have a word in English (-1, 0, 1 for days and weeks) use it; everything else is "n units ago" or "in n units". You pass numbers and units; the phrasing is Intl\'s.',
    }),
    writtenEx({
      slug: 'explain-relative-time',
      title: 'Explain: relative labels with Intl',
      tier: 'core',
      difficulty: 2,
      skills: ['formatting'],
      prompt: 'In 2–3 sentences, explain how to produce labels like "3 hours ago" and "yesterday", which part your code decides and which part Intl decides, and why hand-built strings are a bug.',
      solution:
        'Compute the difference from an injected now, pick the largest unit that fits (and for day labels compare the user\'s local dates), then call Intl.RelativeTimeFormat with numeric: auto. My code decides the number and unit; Intl decides the words. Hand-built strings get plurals, "yesterday", the future and every other language wrong.',
      rubric: [
        { id: 'inject-now', label: 'Computes the difference from an injected now (not Date.now inside).' },
        { id: 'split', label: 'Says the code picks value and unit while Intl.RelativeTimeFormat picks the words.' },
        { id: 'why', label: 'Explains the why: hand-built strings break plurals, words like yesterday, the future and other languages.' },
      ],
      hints: ['What does "1 days ago" tell you about who built the string?'],
      explanation: 'Splitting the job keeps the testable part (the arithmetic) in your code and the language part in the platform.',
    }),
  ]
);

export default module_('formatting', "Showing Time in the User's Zone", [datePatternsLesson, usersTodayLesson, relativeTimeLesson]);
