import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Dates, Time & Formatting: the whole course reviewed through the
// teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").
// Every snippet uses explicit instants and names its time zone; nothing depends on the current
// time or the machine's zone unless the exercise is about exactly that bug.

const TS = 'timestamps';
const DM = 'date-math';

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: instants and ISO-8601, formatting in the user's zone, storing IANA zones, date-only fields, ranges, DST and recurring events, Temporal, and time across many machines. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What does \`new Date(Date.UTC(2024, 2, 0)).getUTCDate()\` return?*

1. Commit to an answer first, for example "0, because the day is 0".
2. Flip: it returns \`29\`. Month 2 is March (months are 0-based), and day 0 of March steps back to the last day of February. February 2024 has 29 days.
3. You were wrong, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the wording of the back. Picture a concrete instant, such as \`2024-03-10T12:00:00Z\`, and work the answer out.
`, [
  flashcard({ slug: 'card-epoch-ms', front: 'What number does a JavaScript `Date` store internally?', back: 'Epoch milliseconds: the number of milliseconds since `1970-01-01T00:00:00Z`. `Date.parse(iso)` and `date.getTime()` both give you that number.', explanation: 'Because an instant is just a number, comparing and adding time is ordinary number math.', skills: [TS] }),
  flashcard({ slug: 'card-z-suffix', front: 'What happens when you parse `"2024-01-01T00:00:00"` with no `Z` and no offset?', back: 'It is read in the **machine\'s local timezone**, so the same code gives different instants on a laptop and on a UTC server. Always include `Z` or an explicit offset like `+05:00`.', explanation: 'A missing `Z` is the classic "passes on my machine, fails in CI" date bug.', skills: [TS] }),
  flashcard({ slug: 'card-seconds-vs-ms', front: 'A JWT has `exp: 1710072000`. How do you compare it with a JavaScript timestamp?', back: 'That value is epoch **seconds**. Multiply by 1000 to get milliseconds (`exp * 1000`) before comparing it with `Date.parse(...)` or an injected `nowMs`.', explanation: 'Mixing the two units puts you in January 1970 or tens of thousands of years in the future.', skills: [TS] }),
  flashcard({ slug: 'card-rollover', front: 'What does `Date.parse("2024-02-30T00:00:00Z")` return?', back: 'A valid number: the instant `2024-03-01T00:00:00Z`. The engine rolls the impossible day over instead of failing, so `Date.parse` alone cannot validate calendar dates.', explanation: 'Strict parsing needs its own range and month-length checks.', skills: [TS] }),
  flashcard({ slug: 'card-date-identity', front: 'Why is `new Date(x) === new Date(x)` false, and what should you compare instead?', back: 'Each `new Date` is a separate object, and `===` compares object identity. Compare the numbers: `a.getTime() === b.getTime()`, or compare `Date.parse` results.', explanation: 'Equal instants are equal numbers, but never the same object.', skills: [TS] }),
  flashcard({ slug: 'card-string-compare', front: 'When is comparing two ISO strings with `<` safe?', back: 'Only when both are in the identical canonical UTC form, such as `toISOString()` output. Once an offset like `-05:00` or a missing millisecond part appears, string order lies. Parse first.', explanation: 'Canonical UTC strings sort lexicographically in time order; other forms do not.', skills: [TS] }),
  flashcard({ slug: 'card-half-open', front: 'What is a half-open range `[start, end)`, and why use it?', back: 'The start is included and the end is not: `start <= t && t < end`. Back-to-back ranges then never share an instant, so nothing is double-counted.', explanation: 'Half-open ranges make meetings, buckets, and report windows tile the timeline cleanly.', skills: [DM] }),
  flashcard({ slug: 'card-inject-now', front: 'Why pass `now` into a time function instead of calling `Date.now()` inside it?', back: 'So the function is deterministic and testable: a test can pass any instant and get a fixed answer, without waiting or depending on the real clock.', explanation: 'An injected clock is the same fake-clock technique used to test timeouts and TTLs.' }),
  flashcard({ slug: 'card-month-day-getters', front: 'For `new Date("2024-03-10T18:30:00Z")`, what do `getUTCMonth()`, `getUTCDate()`, and `getUTCDay()` return?', back: '`2` (months are 0-based, so March is 2), `10` (day of the month), and `0` (day of the **week**, Sunday is 0).', explanation: '`getUTCDate` and `getUTCDay` differ by one letter and mean completely different things.', skills: [DM] }),
  flashcard({ slug: 'card-day-zero', front: 'How do you get the number of days in a month with `Date.UTC`?', back: 'Ask for day 0 of the **next** month: `new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate()`. Day 0 steps back to the last day of the month you want.', explanation: 'The same trick answers leap-year questions: February has 29 days only in a leap year.', skills: [DM] }),
  flashcard({ slug: 'card-leap-year', front: 'State the full leap-year rule.', back: 'Divisible by 4, except century years, except those divisible by 400. So 2024 and 2000 are leap years; 1900 and 2023 are not.', explanation: 'Forgetting the century exceptions is the most common hand-rolled leap-year bug.', skills: [DM] }),
  flashcard({ slug: 'card-instant-vs-duration', front: 'What is the difference between an instant and a duration, and why never write `new Date(duration)`?', back: 'An instant answers "when?", a duration answers "how long?". A duration is a plain number of milliseconds. `new Date(9000000)` means "9,000,000 ms after 1970", not "2.5 hours long".', explanation: 'Keeping durations as numbers avoids treating a length of time as a calendar date.' }),
  flashcard({ slug: 'card-intl-pin', front: 'If you use `Intl.DateTimeFormat`, what two things must you pin for deterministic output?', back: 'The locale and the time zone: `new Intl.DateTimeFormat("en-US", { timeZone: user.timeZone })`. Unpinned, both follow the machine running the code, so output changes between servers, CI and browsers.', explanation: 'Name the viewer\'s zone (or `"UTC"` when you mean UTC); never rely on the default.', skills: ['time-zones'] }),
  flashcard({ slug: 'card-strict-parse', front: 'Name the three checks of strict date parsing.', back: '**Shape** (an anchored regex such as `^\\d{4}-\\d{2}-\\d{2}$`), **range** (month 1 to 12), and **calendar** (day no larger than that month\'s real length).', explanation: 'Each check catches what the one before it lets through: junk text, month 13, and February 30.' }),
  flashcard({ slug: 'card-integer-cents', front: 'Why should money be stored as integer cents?', back: 'Floating point cannot represent most decimal fractions exactly: `0.1 + 0.2` is `0.30000000000000004`. Integer cents add exactly (`10 + 20 === 30`); format to dollars only for display.', explanation: 'Doing the math in cents keeps totals from drifting by fractions of a cent.' }),
  flashcard({ slug: 'card-overlap-formula', front: 'What is the overlap test for two half-open ranges A and B?', back: '`aStart < bEnd && bStart < aEnd`. Each must start before the other ends. The strict `<` means ranges that only touch do not overlap.', explanation: 'Two comparisons cover every case, including one range fully inside the other.', skills: [DM] }),
  flashcard({ slug: 'card-nights-vs-days', front: 'A hotel stay runs from the 10th to the 13th. How many nights is it, and how many dates does a calendar listing of the 10th through the 13th show?', back: '3 nights (end minus start), but 4 dates when you list the 10th through the 13th inclusive.', explanation: 'Decide whether you are counting gaps between days or the days themselves.', skills: [DM] }),
  flashcard({ slug: 'card-bucket-floor', front: 'How do you find the start of the 1-minute bucket that an instant falls in?', back: '`Math.floor(ms / 60000) * 60000`. Dividing and flooring gives the bucket number; multiplying back gives its start instant.', explanation: 'Buckets are half-open ranges, so each instant lands in exactly one.', skills: [TS] }),
  flashcard({ slug: 'card-clock-skew', front: 'Why is sorting events from several servers by their own wall-clock timestamps risky?', back: 'Server clocks drift apart. A server running 2 seconds fast makes its events look later than they were, so an effect can appear before its cause. Correct with an estimated offset, or avoid wall clocks for ordering.', explanation: 'Clock skew is why distributed systems treat wall-clock order as approximate.', skills: ['consistency'] }),
  flashcard({ slug: 'card-iana-not-offset', front: 'A user profile needs a time zone. Why store `"America/New_York"` rather than `"-05:00"` or `"EST"`?', back: 'An IANA id lets Intl apply the right offset for every instant (New York is `-04:00` all summer). An offset is one season\'s snapshot, and abbreviations are ambiguous (IST is India, Ireland and Israel).', explanation: 'Validate it with `new Intl.DateTimeFormat("en-US", { timeZone })`, which throws a RangeError for unknown zones.', skills: ['time-zones'] }),
  flashcard({ slug: 'card-users-today', front: 'How do you get the user\'s calendar date ("today") for an instant on the server?', back: 'Format the instant with `Intl.DateTimeFormat` and the user\'s `timeZone` (`formatToParts` for year, month and day) to build `YYYY-MM-DD`. Not `toISOString().slice(0, 10)`: that is the UTC date.', explanation: 'At `2024-03-31T22:30Z` it is March 31 in New York and April 1 in Tokyo.', skills: ['time-zones'] }),
  flashcard({ slug: 'card-date-only', front: 'How should a birthday or a due date be stored, and why not as `new Date(input).toISOString()`?', back: 'As a `YYYY-MM-DD` string (a `date` column). As an instant it is UTC midnight, which is the previous evening west of UTC, so it shows a day early.', explanation: 'Date-only values compare as strings and use `Date.UTC` as a plain calendar for arithmetic.', skills: ['date-only'] }),
  flashcard({ slug: 'card-day-length', front: 'How long was 10 March 2024 in New York, and what does that mean for "the same time tomorrow"?', back: '23 hours (clocks jumped from 1:59 to 3:00 AM). "Same time tomorrow" means the next calendar date at that local time in the zone, not `+ 24 * 3600000`.', explanation: 'Exact durations (a 24-hour token) and wall-clock rules (a daily 9:00 reminder) are different questions.', skills: ['calendar-logic'] }),
  flashcard({ slug: 'card-gap-overlap', front: 'A daily reminder is set for 02:30 in New York. What happens on the spring-forward night, and on the fall-back night (01:30)?', back: 'Spring: 02:30 does not exist, so the compatible rule moves it forward to 03:30. Fall back: 01:30 happens twice, so take the first one (EDT).', explanation: 'This is Temporal\'s default `disambiguation: "compatible"`.', skills: ['calendar-logic'] }),
  flashcard({ slug: 'card-recurring-rule', front: 'What does a recurring event ("Mondays 9:00 in Berlin") store?', back: 'The rule: the local time, the day or first date, and the IANA zone. Each occurrence is the next calendar date at that time, converted to a UTC instant when needed.', explanation: 'Storing one instant and adding 7 × 24 h moves the meeting by an hour after each DST change.', skills: ['calendar-logic'] }),
  flashcard({ slug: 'card-rtf-auto', front: 'What does `new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-1, "day")` print, and what does your code decide?', back: '`"yesterday"`. Your code picks the value and the unit (from an injected now, and for days from the user\'s calendar dates); Intl picks the words.', explanation: 'Hand-built strings produce "1 days ago" and only speak English.', skills: ['formatting'] }),
  flashcard({ slug: 'card-temporal-types', front: 'Name the Temporal type for: `paid_at`, `birthday`, `opens_at` ("09:00"), and "next standup in Berlin".', back: '`Temporal.Instant`, `Temporal.PlainDate`, `Temporal.PlainTime`, `Temporal.ZonedDateTime`.', explanation: 'Node 22 has no Temporal; the types still name the distinctions this course draws.', skills: ['date-only', 'time-zones'] }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **structure**: what must be computed first, which value a later line depends on, and where the function returns. You don't have to recall syntax from scratch.

Date code has a strong data flow: parse the input into epoch milliseconds, do the arithmetic, then convert back for display. Use that flow to order the lines. Indentation shows which lines live inside a loop or an \`if\`.

Some problems include **distractors**: plausible lines that do not belong. In this course they usually hide a classic date bug, such as a local-time getter, a missing \`+ 1\` on the month, or \`<=\` where a half-open range needs \`<\`.

### Worked example

Goal: \`addHours(iso, n)\` returns the instant \`n\` hours later as a canonical ISO string. Scrambled:

\`\`\`js
  return new Date(ms).toISOString();
function addHours(iso, n) {
  const ms = Date.parse(iso) + n * 3600000;
}
\`\`\`

Reasoning: the signature comes first and the brace last. \`ms\` must exist before the return uses it, so the parse-and-add line comes before the conversion back to a string.

### Common mistakes

- Returning before every value the return needs has been computed.
- Picking a distractor that "looks the same" but swaps a UTC getter for a local one.
`, [
  parsonsEx({
    slug: 'parsons-is-valid-instant', title: 'Is it a valid instant?', difficulty: 1,
    prompt: 'Arrange the lines into `isValidInstant(text)`: return false for non-strings, otherwise true only when `Date.parse` produces a real number.',
    lines: ['function isValidInstant(text) {', "  if (typeof text !== 'string') return false;", '  const ms = Date.parse(text);', '  return !Number.isNaN(ms);', '}'],
    distractors: ['  return ms !== NaN;'],
    hints: ['`NaN` is not equal to anything, not even itself.'],
    explanation: 'The type guard runs first so non-strings never reach the parser. `Date.parse` returns `NaN` for unparseable text, and `Number.isNaN` is the reliable test for it. The distractor is always true, because `NaN !== NaN`.',
    skills: [TS],
  }),
  parsonsEx({
    slug: 'parsons-sort-by-created', title: 'Sort records by time', difficulty: 1,
    prompt: 'Arrange the lines into `sortByCreated(rows)`, which returns a **new** array of rows sorted oldest first by their ISO `createdAt`, leaving the input untouched.',
    lines: ['function sortByCreated(rows) {', '  return [...rows].sort(', '    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)', '  );', '}'],
    distractors: ['  return rows.sort('],
    hints: ['`sort` reorders the array it is called on.'],
    explanation: 'Copying with `[...rows]` first means the caller\'s array keeps its order. The comparator parses both timestamps and subtracts, so offsets like `-05:00` sort by the real instant. The distractor sorts the input in place.',
    skills: [TS, 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-is-between', title: 'Inside a half-open window',
    prompt: 'Arrange the lines into `isBetween(iso, startIso, endIso)`, which returns true when the instant lies in the half-open range `[start, end)`.',
    lines: ['function isBetween(iso, startIso, endIso) {', '  const t = Date.parse(iso);', '  return Date.parse(startIso) <= t && t < Date.parse(endIso);', '}'],
    distractors: ['  return Date.parse(startIso) <= t && t <= Date.parse(endIso);'],
    hints: ['Half-open means the end instant itself is outside.'],
    explanation: 'The instant is parsed once, then compared as a number: included at the start, excluded at the end. The `<=` distractor would place an instant exactly at `end` in this window and in the next one.',
    skills: [DM],
  }),
  parsonsEx({
    slug: 'parsons-days-in-month', title: 'Days in a month',
    prompt: 'Arrange the lines into `daysInMonth(year, month)`, where `month` is 1-based (1 = January). It must not depend on the machine\'s timezone.',
    lines: ['function daysInMonth(year, month) {', '  const lastDay = new Date(Date.UTC(year, month, 0));', '  return lastDay.getUTCDate();', '}'],
    distractors: ['  const lastDay = new Date(year, month, 0);'],
    hints: ['A 1-based month number is also the 0-based index of the **next** month.', 'Which constructor works in UTC?'],
    explanation: 'Passing the 1-based month as a 0-based index points at the next month, and day 0 steps back to the last day of the month you asked for. `Date.UTC` keeps it in UTC; the distractor uses the local-time constructor.',
    skills: [DM],
  }),
  parsonsEx({
    slug: 'parsons-strict-ymd', title: 'Strict YYYY-MM-DD parsing',
    prompt: 'Arrange the lines into `parseYmdStrict(text)`, which returns `{ year, month, day }` for a real calendar date and `null` for bad shape, month 13, or February 30.',
    lines: ['function parseYmdStrict(text) {', '  const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(text);', '  if (!m) return null;', '  const [year, month, day] = m.slice(1).map(Number);', '  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();', '  if (month < 1 || month > 12 || day < 1 || day > last) return null;', '  return { year, month, day };', '}'],
    hints: ['Shape first, then turn the captures into numbers, then compare against the real month length.'],
    explanation: 'The anchored regex checks the shape, the destructuring converts the captured digits to numbers, and the day-0 trick gives the real month length. The final check rejects month 13 and days past the end of the month, which `Date.parse` would silently roll over.',
    skills: ['regex-basics', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-bucket-start', title: 'Bucket an instant',
    prompt: 'Arrange the lines into `bucketStart(iso, sizeMs)`, which returns the start of the fixed-size bucket the instant falls in, as an ISO string.',
    lines: ['function bucketStart(iso, sizeMs) {', '  const ms = Date.parse(iso);', '  const start = Math.floor(ms / sizeMs) * sizeMs;', '  return new Date(start).toISOString();', '}'],
    distractors: ['  const start = Math.round(ms / sizeMs) * sizeMs;'],
    hints: ['An instant at 10:07:42 belongs to the 10:07 minute, not 10:08.'],
    explanation: 'Flooring the bucket number moves every instant back to the start of its bucket, so 10:07:42 and 10:07:05 share the 10:07 bucket. Rounding would push the second half of each bucket into the next one.',
    skills: [TS],
  }),
]);

// ---------------------------------------------------------------- fill in the blanks
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished function with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents, such as which getter, which operator, or which unit.

Type exactly what belongs in each blank. Extra spaces don't matter, but JavaScript is case-sensitive: \`getUTCDay\` is not \`getUtcDay\`.

### Worked example

\`\`\`js
const isWeekend = (iso) => {
  const day = new Date(iso).___();
  return day === 0 || day === 6;
};
\`\`\`

The comparison is with 0 and 6, so the blank must return a day of the **week**, and it must be the UTC version so the answer does not depend on the machine. That is \`getUTCDay\`. \`getUTCDate\` returns the day of the month, and \`getDay\` reads local time.

### Common mistakes

- Typing a whole expression when the blank is one token.
- Choosing a local-time method (\`getDay\`, \`getMonth\`) where the course always uses the UTC version.
`, [
  fillEx({
    slug: 'fill-date-parse', title: 'ISO to epoch milliseconds', difficulty: 1,
    prompt: 'Complete `isoToMillis` so `isoToMillis("1970-01-01T00:00:01Z")` returns `1000`.',
    template: 'function isoToMillis(iso) {\n  return Date.___(iso);\n}',
    blanks: [['parse']],
    hints: ['A static method on `Date` turns a string into a number.'],
    explanation: '`Date.parse` returns epoch milliseconds for an ISO string, or `NaN` if it cannot parse it. One second after the epoch is 1000 ms.',
    skills: [TS],
  }),
  fillEx({
    slug: 'fill-seconds', title: 'Seconds and milliseconds',
    prompt: 'Complete the converters between ISO strings and epoch **seconds** (as used by JWT `exp`).',
    template: 'function isoToSeconds(iso) {\n  return Math.floor(Date.parse(iso) / ___);\n}\n\nfunction secondsToIso(seconds) {\n  return new Date(seconds * ___).toISOString();\n}',
    blanks: [['1000'], ['1000']],
    hints: ['How many milliseconds are in one second?'],
    explanation: 'Epoch seconds are milliseconds divided by 1000, floored to drop any fraction. Going back, multiply by 1000 before building the Date, or you land in January 1970.',
    skills: [TS],
  }),
  fillEx({
    slug: 'fill-get-time', title: 'Same instant?',
    prompt: 'Complete `sameInstant` so two Date objects holding the same instant compare as equal.',
    template: 'function sameInstant(a, b) {\n  return a.___() === b.___();\n}',
    blanks: [['getTime', 'valueOf'], ['getTime', 'valueOf']],
    hints: ['Comparing the objects themselves checks identity. Compare their numbers.'],
    explanation: '`getTime()` returns the epoch milliseconds inside each Date, and equal instants are equal numbers. `a === b` would compare object identity and be false for two separate objects.',
    skills: [TS],
  }),
  fillEx({
    slug: 'fill-half-open', title: 'Half-open membership',
    prompt: 'Complete `inWindow` so an instant exactly at `end` belongs to the **next** window, not this one (all values are epoch ms).',
    template: 'function inWindow(t, start, end) {\n  return start <= t && t ___ end;\n}',
    blanks: [['<']],
    hints: ['The end is excluded.'],
    explanation: 'A half-open window `[start, end)` includes its start and excludes its end, so the end test is strict. Adjacent windows then never both claim the boundary instant.',
    skills: [DM],
  }),
  fillEx({
    slug: 'fill-day-constant', title: 'Derive the unit constants', difficulty: 1,
    prompt: 'Complete the constants so each one holds the right number of milliseconds.',
    template: 'const SECOND = ___;\nconst MINUTE = 60 * SECOND;\nconst HOUR = 60 * MINUTE;\nconst DAY = ___ * HOUR;',
    blanks: [['1000'], ['24']],
    hints: ['Build each unit from the one below it.'],
    explanation: 'Deriving each constant from the smaller unit makes the code read like the definition and avoids mistyping 86400000. A day is 24 hours.',
    skills: [DM],
  }),
  fillEx({
    slug: 'fill-day-zero', title: 'Last day of the month',
    prompt: 'Complete `daysInMonth` (with a 0-based `month0`) using the day-0 trick.',
    template: 'function daysInMonth(year, month0) {\n  return new Date(Date.UTC(year, month0 + 1, ___)).getUTCDate();\n}',
    blanks: [['0']],
    hints: ['Which day of the next month steps back into this one?'],
    explanation: 'Day 0 of the next month is the last day of this month, so `getUTCDate` returns its length: 29 for February 2024, 28 for February 2023.',
    skills: [DM],
  }),
  fillEx({
    slug: 'fill-intl-pin', title: 'Pin the time zone',
    prompt: 'Complete the formatter so its output is the same on every machine.',
    template: "const fmt = new Intl.DateTimeFormat('en-US', {\n  ___: 'America/New_York',\n  year: 'numeric', month: 'short', day: 'numeric',\n});",
    blanks: [['timeZone']],
    hints: ['The locale is already pinned. Which option pins the zone?'],
    explanation: 'Setting `timeZone` stops the formatter from using the machine\'s zone. With both the locale and the zone pinned, the same instant formats the same way on every machine.',
  }),
  fillEx({
    slug: 'fill-overlap', title: 'The overlap formula',
    prompt: 'Complete `overlaps` so ranges that only touch (one ends exactly when the other starts) do **not** overlap. All values are epoch ms of half-open ranges.',
    template: 'function overlaps(aStart, aEnd, bStart, bEnd) {\n  return aStart ___ bEnd && bStart ___ aEnd;\n}',
    blanks: [['<'], ['<']],
    hints: ['Each range must start before the other one ends.'],
    explanation: 'Two half-open ranges overlap exactly when each starts strictly before the other ends. With `<=`, a 10:00-11:00 meeting would conflict with an 11:00-12:00 one.',
    skills: [DM],
  }),
  fillEx({
    slug: 'fill-bucket-floor', title: 'Five-minute buckets',
    prompt: 'Complete `bucketOf` so every instant from 10:05:00 up to (not including) 10:10:00 maps to the 10:05 bucket.',
    template: 'const SIZE = 5 * 60 * 1000;\nfunction bucketOf(ms) {\n  return Math.___(ms / SIZE) * SIZE;\n}',
    blanks: [['floor', 'trunc']],
    hints: ['Always round down to the start of the bucket.'],
    explanation: 'Flooring the bucket number moves every instant back to its bucket\'s start. For instants after 1970 `Math.trunc` gives the same result, but `floor` is the general rule.',
    skills: [TS],
  }),
  fillEx({
    slug: 'fill-anchors', title: 'Anchor the date pattern',
    prompt: 'Complete the regex so `"x2024-03-05"` and `"2024-03-05z"` are rejected, while `"2024-03-05"` matches.',
    template: 'const SHAPE = /___(\\d{4})-(\\d{2})-(\\d{2})___/;',
    blanks: [['^'], ['$']],
    hints: ['One anchor pins the start of the string, the other the end.'],
    explanation: '`^` requires the match to begin at the first character and `$` requires it to reach the last, so extra characters on either side make the match fail. Without anchors, the pattern would find a date inside junk.',
    skills: ['regex-basics'],
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: a wrong date, a test that passes on one machine and fails on another, a duration that reads oddly, or a function that accepts February 30. Read the code, run the example input through it in your head, and click the line that causes the problem.

Date bugs often depend on **where** the code runs. A missing \`Z\`, a local getter, or a local setter gives correct answers on a machine set to UTC and wrong ones elsewhere. When a symptom mentions a laptop versus a server, look for the line that quietly uses local time.

### Worked example

\`\`\`js
function formatYmd(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth()) + '-' + pad(d.getUTCDate());
}
\`\`\`

Symptom: \`formatYmd("2024-03-05T09:00:00Z")\` returns \`"2024-02-05"\`. Trace it: \`getUTCMonth()\` returns 2 for March because months are 0-based, so the label says February. The bug is on line 4, which needs \`pad(d.getUTCMonth() + 1)\`.

### Common mistakes

- Clicking the line where the wrong value is printed instead of the line that computes it.
- Assuming a test that passes on your machine proves the code is right. Ask whether the line would behave the same in another timezone.
`, [
  spotEx({
    slug: 'spot-missing-z', title: 'Passes locally, fails in CI',
    prompt: 'Events should start at 09:00 **UTC**. On a laptop in Berlin, `eventStart("2024-03-10")` returns `"2024-03-10T08:00:00.000Z"`; on the UTC build server it returns `"2024-03-10T09:00:00.000Z"`. Click the buggy line.',
    code: code`
      function eventStart(ymd) {
        const ms = Date.parse(ymd + 'T09:00:00');
        return new Date(ms).toISOString();
      }`,
    bugLines: [2],
    hints: ['How is an ISO date-time without `Z` or an offset interpreted?'],
    explanation: 'Line 2 builds `"2024-03-10T09:00:00"` with no zone, so it is parsed as local time: 09:00 in Berlin is 08:00 UTC. Appending `Z` (`\'T09:00:00Z\'`) makes it 09:00 UTC on every machine.',
    skills: ['debugging', TS],
  }),
  spotEx({
    slug: 'spot-jwt-seconds', title: 'Every token is expired',
    prompt: 'A token with `exp: 1893456000` (a date in 2030) is reported as expired when `nowMs` is a 2024 timestamp in milliseconds. Click the buggy line.',
    code: code`
      function isExpired(token, nowMs) {
        const expiresAt = token.exp;
        return expiresAt <= nowMs;
      }`,
    bugLines: [2],
    hints: ['Is `exp` in seconds or milliseconds?'],
    explanation: 'JWT `exp` is in epoch seconds, about a thousand times smaller than a millisecond timestamp, so it always looks like it is in the past. Line 2 should convert it: `const expiresAt = token.exp * 1000;`.',
    skills: ['debugging', TS, 'tokens'],
  }),
  spotEx({
    slug: 'spot-date-identity', title: 'Equal instants that are never equal', difficulty: 1,
    prompt: '`sameInstant("2024-03-10T12:00:00Z", "2024-03-10T07:00:00-05:00")` returns `false`, but both strings describe the same instant. Click the buggy line.',
    code: code`
      function sameInstant(aIso, bIso) {
        const a = new Date(aIso);
        const b = new Date(bIso);
        return a === b;
      }`,
    bugLines: [4],
    hints: ['What does `===` compare when both sides are objects?'],
    explanation: 'Line 4 compares two different Date objects by identity, which is always false. Compare their epoch numbers instead: `a.getTime() === b.getTime()`.',
    skills: ['debugging', TS],
  }),
  spotEx({
    slug: 'spot-string-order', title: 'Offsets break the order',
    prompt: '`isBefore("2024-03-10T07:00:00-05:00", "2024-03-10T10:00:00Z")` returns `true`, but the first instant is 12:00 UTC, which is later. Click the buggy line.',
    code: code`
      function isBefore(aIso, bIso) {
        return aIso < bIso;
      }`,
    bugLines: [2],
    hints: ['Line 2 compares text. Is `"07:00-05:00"` earlier than `"10:00Z"`?'],
    explanation: 'Line 2 compares the strings character by character, and `"07"` sorts before `"10"` regardless of the offset. Parse first and compare numbers: `return Date.parse(aIso) < Date.parse(bIso);`.',
    skills: ['debugging', TS],
  }),
  spotEx({
    slug: 'spot-closed-window', title: 'Counted twice',
    prompt: 'A request at exactly `10:00:00.000Z` is counted in both the 09:00-10:00 window and the 10:00-11:00 window. Click the buggy line.',
    code: code`
      function countInWindow(times, startIso, endIso) {
        const start = Date.parse(startIso);
        const end = Date.parse(endIso);
        return times.filter((t) => {
          const ms = Date.parse(t);
          return start <= ms && ms <= end;
        }).length;
      }`,
    bugLines: [6],
    hints: ['Which window should own the boundary instant?'],
    explanation: 'Line 6 treats the window as closed on both ends, so the boundary instant belongs to two adjacent windows. A half-open test, `start <= ms && ms < end`, gives the boundary to the later window only.',
    skills: ['debugging', DM],
  }),
  spotEx({
    slug: 'spot-day-constant', title: 'A very short day',
    prompt: '`addDays("2024-03-10T00:00:00Z", 1)` returns `"2024-03-10T00:24:00.000Z"`. Click the buggy line.',
    code: code`
      const DAY = 24 * 60 * 1000;
      function addDays(iso, n) {
        return new Date(Date.parse(iso) + n * DAY).toISOString();
      }`,
    bugLines: [1],
    hints: ['Count the units in the constant: hours, minutes, seconds, milliseconds.'],
    explanation: 'Line 1 is missing a factor of 60, so `DAY` is 24 minutes. It should be `24 * 60 * 60 * 1000`. The wrong value only shows up later, in line 3, but the cause is the constant.',
    skills: ['debugging', DM],
  }),
  spotEx({
    slug: 'spot-month-zero', title: 'February instead of March', difficulty: 1,
    prompt: '`formatYmd("2024-03-05T09:00:00Z")` returns `"2024-02-05"`. Click the buggy line.',
    code: code`
      function formatYmd(iso) {
        const d = new Date(iso);
        const pad = (n) => String(n).padStart(2, '0');
        return d.getUTCFullYear() + '-' + pad(d.getUTCMonth()) + '-' + pad(d.getUTCDate());
      }`,
    bugLines: [4],
    hints: ['What does `getUTCMonth()` return for March?'],
    explanation: '`getUTCMonth()` is 0-based, so March is 2. Line 4 needs `pad(d.getUTCMonth() + 1)`, adding 1 to the number before padding.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-leap-century', title: '1900 was not a leap year',
    prompt: '`isLeapYear(1900)` returns `true`, so a birthday form accepts February 29, 1900. Click the buggy line.',
    code: code`
      function isLeapYear(year) {
        return year % 4 === 0;
      }`,
    bugLines: [2],
    hints: ['The rule has two exceptions for century years.'],
    explanation: 'Line 2 applies only the divisible-by-4 rule. The full rule is `(year % 4 === 0 && year % 100 !== 0) || year % 400 === 0`, or use the day-0 trick: `new Date(Date.UTC(year, 2, 0)).getUTCDate() === 29`.',
    skills: ['debugging', DM],
  }),
  spotEx({
    slug: 'spot-missing-end-anchor', title: 'Junk accepted',
    prompt: '`parseHm("1h30mx")` returns `5400000` instead of `null`. Click the buggy line.',
    code: code`
      function parseHm(text) {
        const m = /^(?:(\\d+)h)?(?:(\\d+)m)?/.exec(text);
        if (!m || (m[1] === undefined && m[2] === undefined)) return null;
        return Number(m[1] ?? 0) * 3600000 + Number(m[2] ?? 0) * 60000;
      }`,
    bugLines: [2],
    hints: ['The pattern is pinned to the start of the string. Is it pinned to the end?'],
    explanation: 'The regex on line 2 has `^` but no `$`, so it happily matches `"1h30m"` at the start and ignores the trailing `x`. Adding `$` makes the whole string have to match.',
    skills: ['debugging', 'regex-basics'],
  }),
  spotEx({
    slug: 'spot-touching-overlap', title: 'Back-to-back meetings conflict',
    prompt: 'A 10:00-11:00 meeting and an 11:00-12:00 meeting in the same room are reported as overlapping. Ranges are half-open and the fields are epoch ms. Click the buggy lines.',
    code: code`
      function overlaps(a, b) {
        const aStartsFirst = a.start <= b.end;
        const bStartsFirst = b.start <= a.end;
        return aStartsFirst && bStartsFirst;
      }`,
    bugLines: [2, 3],
    hints: ['For half-open ranges, does a range that ends at 11:00 contain 11:00?', 'Both comparisons have the same problem.'],
    explanation: 'With `<=`, lines 2 and 3 both treat a shared boundary as overlap: 11:00 <= 11:00 is true. Half-open ranges exclude their end, so both comparisons must be strict: `a.start < b.end` and `b.start < a.end`.',
    skills: ['debugging', DM],
  }),
  spotEx({
    slug: 'spot-rollover-validation', title: 'February 30 accepted',
    prompt: '`isValidYmd("2024-02-30")` returns `true`, so a booking form accepts a date that does not exist. Click the buggy line.',
    code: code`
      function isValidYmd(text) {
        if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(text)) return false;
        return !Number.isNaN(Date.parse(text + 'T00:00:00Z'));
      }`,
    bugLines: [3],
    hints: ['What does `Date.parse("2024-02-30T00:00:00Z")` return?'],
    explanation: 'The shape check on line 2 is fine. Line 3 trusts `Date.parse`, which rolls February 30 over to March 1 and returns a valid number. Compare the day with the real month length instead, for example with `new Date(Date.UTC(year, month, 0)).getUTCDate()`.',
    skills: ['debugging', 'crud-validation'],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas, such as an expression and its result, or a term and its meaning. Date code is full of near-twins: \`getUTCDate\` and \`getUTCDay\`, total minutes and minutes past the hour, nights and calendar days. Seeing them side by side is how you learn to tell them apart.

### Worked example

Match each getter, called on \`new Date("2024-03-10T18:30:00Z")\`, with its result:

- \`getUTCMonth()\` → \`2\` (0-based, so March)
- \`getUTCDate()\` → \`10\` (day of the month)
- \`getUTCDay()\` → \`0\` (day of the week, Sunday)

Start with the one you are sure of. If you know the date is the 10th, \`getUTCDate\` is settled, and only the 0-based month and the weekday remain.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Forgetting which values in \`Date\` are 0-based (months) and which are 1-based (days of the month).
`, [
  matchEx({
    slug: 'match-epoch-results', title: 'Epoch and ISO round trips',
    prompt: 'Match each expression with its result.',
    pairs: [['`Date.parse("1970-01-01T00:00:00Z")`', '0'], ['`new Date(86400000).toISOString()`', '1970-01-02T00:00:00.000Z'], ['`Date.parse("2024-01-01T05:00:00+05:00") === Date.parse("2024-01-01T00:00:00Z")`', 'true'], ['`Date.parse("not a date")`', 'NaN'], ['`Math.floor(Date.parse("1970-01-01T00:00:05Z") / 1000)`', '5']],
    hints: ['86,400,000 ms is one day.', 'An offset of +05:00 means the local clock is 5 hours ahead of UTC.'],
    explanation: 'The epoch itself is 0, and one day later is 86,400,000 ms. `05:00+05:00` is the same instant as `00:00Z`, so the parsed numbers are equal. Unparseable text gives `NaN`, and dividing milliseconds by 1000 gives epoch seconds.',
    skills: [TS],
  }),
  matchEx({
    slug: 'match-unit-constants', title: 'Milliseconds per unit',
    prompt: 'Match each unit with the number of milliseconds in it.',
    pairs: [['one second', '1,000'], ['one minute', '60,000'], ['one hour', '3,600,000'], ['one day (UTC)', '86,400,000'], ['one week', '604,800,000']],
    explanation: 'Each unit is the previous one times its factor: 1000 ms, then 60 seconds, 60 minutes, 24 hours, and 7 days. In UTC every day is exactly 86,400,000 ms because there is no daylight saving time.',
    skills: [DM],
  }),
  matchEx({
    slug: 'match-utc-getters', title: 'UTC getters',
    prompt: 'Each getter is called on `new Date("2024-03-10T18:30:00Z")`, a Sunday. Match it with its result.',
    pairs: [['`getUTCFullYear()`', '2024'], ['`getUTCMonth()`', '2'], ['`getUTCDate()`', '10'], ['`getUTCDay()`', '0'], ['`getUTCHours()`', '18']],
    hints: ['Months are 0-based; Sunday is day 0 of the week.'],
    explanation: 'The month is 0-based, so March is 2. `getUTCDate` is the day of the month and `getUTCDay` the day of the week, where Sunday is 0. The UTC getters read the instant in UTC, so the results are the same on every machine.',
    skills: [DM],
  }),
  matchEx({
    slug: 'match-day-zero', title: 'The day-0 trick', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [['`new Date(Date.UTC(2024, 2, 0)).getUTCDate()`', '29'], ['`new Date(Date.UTC(2023, 2, 0)).getUTCDate()`', '28'], ['`new Date(Date.UTC(2024, 4, 0)).getUTCDate()`', '30'], ['`new Date(Date.UTC(2024, 0, 0)).toISOString().slice(0, 10)`', '2023-12-31']],
    hints: ['Day 0 of a month is the last day of the month before it.', 'Month index 4 is May.'],
    explanation: 'Day 0 steps back one day into the previous month. March 2024 (index 2) gives the last day of February 2024, which is 29; the same in 2023 gives 28. May (index 4) gives April\'s 30, and January 2024 steps back into December 2023.',
    skills: [DM],
  }),
  matchEx({
    slug: 'match-time-concepts', title: 'Time vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [['instant', 'A single point on the timeline'], ['duration', 'A length of time, stored as plain milliseconds'], ['half-open range', 'Includes its start but not its end'], ['injected clock', 'The current time passed in as a parameter'], ['time bucket', 'A fixed window that instants are floored into']],
    explanation: 'Instants say when and durations say how long. Half-open ranges tile the timeline without double-counting, an injected clock makes time logic testable, and buckets group instants for counting.',
  }),
  matchEx({
    slug: 'match-strict-parse', title: 'Why strict parsing rejects it', difficulty: 2,
    prompt: 'Each input goes through `parseYmdStrict` (shape, then month range, then day against the real month length). Match it with the outcome.',
    pairs: [['`"2024-02-29"`', 'Accepted: 2024 is a leap year'], ['`"2023-02-29"`', 'Rejected: day past the end of the month'], ['`"2024-13-01"`', 'Rejected: month out of range'], ['`"2024-3-5"`', 'Rejected: wrong shape']],
    hints: ['The shape needs exactly 4-2-2 digits.'],
    explanation: 'The anchored regex rejects `"2024-3-5"` because it requires two-digit month and day. Month 13 fails the range check. February 2023 has only 28 days, so the 29th fails the calendar check, while 2024 is a leap year and passes.',
    skills: ['crud-validation'],
  }),
  matchEx({
    slug: 'match-overlaps', title: 'How two ranges relate',
    prompt: 'All ranges are half-open on the same day. Match each pair with how they relate.',
    pairs: [['`[10:00, 11:00)` and `[11:00, 12:00)`', 'They only touch, so no overlap'], ['`[10:00, 12:00)` and `[11:00, 13:00)`', 'Partial overlap of 60 minutes'], ['`[10:00, 14:00)` and `[11:00, 11:30)`', 'Full containment, 30 minutes shared'], ['`[10:00, 11:00)` and `[12:00, 13:00)`', 'Disjoint, with a one-hour gap']],
    hints: ['The shared stretch runs from the later start to the earlier end.'],
    explanation: 'The overlap is `min(ends) - max(starts)`, clamped at zero. Touching ranges give exactly zero, a partial overlap gives 12:00 - 11:00, containment gives the inner range\'s length, and disjoint ranges give a negative number that clamps to zero.',
    skills: [DM],
  }),
  matchEx({
    slug: 'match-systems-time', title: 'Time across many machines',
    prompt: 'Match each practice from the systems view with the problem it solves.',
    pairs: [['Store UTC instants, convert at display', 'Regions disagreeing about what a stored time means'], ['Floor to bucket starts in UTC', 'Two servers assigning one request to different minutes'], ['Zero-fill empty buckets', 'A chart line silently skipping an outage'], ['Absolute `expiresAt` checked against an injected clock', 'Cache expiry logic that cannot be tested'], ['Estimate and correct each server\'s clock offset', 'Effects appearing to happen before their causes']],
    explanation: 'Storing UTC removes ambiguity between regions, and UTC buckets make every server agree on windows. Zero-filled series show quiet periods honestly. An absolute expiry with an injected clock is easy to test, and correcting clock skew keeps cross-server event order believable.',
    skills: ['system-design'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, and it works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. With dates, that usually means computing a concrete value: how many milliseconds, which weekday, which day of the month. Do the arithmetic on paper if you need to.

### Worked example

This lesson's exercises *are* the worked examples. Try this routine on each one:

1. Read the step and note the exact instants involved. Every one of them is in UTC.
2. Answer the checkpoint by computing the value, for example "54 hours is 2.25 days".
3. Lock it in, then compare with the next step.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Estimating instead of computing. Off-by-one errors (nights versus days, 0-based months) are exactly what these examples train you to catch.
`, [
  stepsEx({
    slug: 'worked-normalize-list', title: 'Normalizing mixed timestamps',
    prompt: 'Goal: `normalize(values)` turns a mix of ISO strings and epoch **seconds** into sorted, de-duplicated canonical ISO strings. Input: `["2024-03-10T07:00:00-05:00", 1710072000, "2024-03-10T12:00:00Z", "2024-03-10T13:30:00+01:00"]`.',
    steps: [
      { text: 'Start with the offset string. `Date.parse` understands offsets, so it returns the real instant.',
        question: 'What does `new Date(Date.parse("2024-03-10T07:00:00-05:00")).toISOString()` return?', options: ['"2024-03-10T12:00:00.000Z"', '"2024-03-10T07:00:00.000Z"', '"2024-03-10T02:00:00.000Z"'], answer: 0 },
      { text: 'A clock at 07:00 that is 5 hours behind UTC shows 12:00 UTC. Next, the number `1710072000`. Suppose you pass it straight to `new Date`.',
        question: 'Read as milliseconds, which date is `1710072000`?', options: ['January 20, 1970', 'March 10, 2024', 'December 31, 1969'], answer: 0 },
      { text: 'As milliseconds it is only about 20 days after the epoch. It is epoch **seconds**, so multiply by 1000: `new Date(1710072000 * 1000)` is `2024-03-10T12:00:00.000Z`. The last string, `13:30+01:00`, is 12:30 UTC.',
        question: 'How many distinct instants are in the input?', options: ['2', '3', '4'], answer: 0 },
      { text: 'Three inputs are 12:00 UTC and one is 12:30 UTC, so there are 2. Converting to numbers first makes duplicates easy to remove:\n\n```js\nfunction normalize(values) {\n  const ms = values.map((v) => (typeof v === \'number\' ? v * 1000 : Date.parse(v)));\n  const unique = [...new Set(ms)].sort((a, b) => a - b);\n  return unique.map((t) => new Date(t).toISOString());\n}\n// ["2024-03-10T12:00:00.000Z", "2024-03-10T12:30:00.000Z"]\n```' },
    ],
    hints: ['Turn everything into epoch milliseconds first; compare and dedupe numbers, not strings.'],
    explanation: 'Different text can describe the same instant, so normalization converts every input to epoch milliseconds, fixing the seconds-versus-milliseconds unit on the way. Equal instants become equal numbers, which a Set removes, and `toISOString` prints one canonical form.',
    skills: [TS],
  }),
  stepsEx({
    slug: 'worked-trial-days', title: 'Trial days remaining',
    prompt: 'Goal: `trialDaysLeft(endIso, nowIso)` for a banner that says "N days left". The trial ends at `2024-03-15T00:00:00Z`; now is `2024-03-12T18:00:00Z`.',
    steps: [
      { text: 'Subtract the instants: `Date.parse(endIso) - Date.parse(nowIso)`.',
        question: 'How many hours remain?', options: ['54', '60', '78'], answer: 0 },
      { text: 'From March 12 18:00 to March 15 00:00 is 6 + 48 = 54 hours, which is 2.25 days. The banner must round that to whole days.',
        question: 'The product team wants "3 days left" until the last partial day is used up. Which function gives 3?', options: ['`Math.ceil`', '`Math.floor`', '`Math.round`'], answer: 0 },
      { text: '`Math.ceil(2.25)` is 3, so a partial day counts as a day left. Now check the edge case after the trial ends: now is `2024-03-16T00:00:00Z`.',
        question: 'What should the function return then?', options: ['0', '-1', '1'], answer: 0 },
      { text: 'The raw difference is -1 day and `Math.ceil(-1)` is -1, so clamp it. Final version:\n\n```js\nconst DAY = 24 * 60 * 60 * 1000;\nfunction trialDaysLeft(endIso, nowIso) {\n  const diff = Date.parse(endIso) - Date.parse(nowIso);\n  return Math.max(0, Math.ceil(diff / DAY));\n}\n```\n\n`now` is injected, so a test can check every case without waiting.' },
    ],
    hints: ['Decide the rounding rule from what the user should see, then handle the past.'],
    explanation: 'The difference of two instants is a duration in milliseconds. Dividing by a day gives a fraction, and the choice of ceil, floor, or round is a product decision that must be explicit. Clamping at zero handles every moment after the trial ends.',
    skills: [DM],
  }),
  stepsEx({
    slug: 'worked-monthly-billing', title: 'Billing on the 31st',
    prompt: 'Goal: `monthlyDate(year, month0, anchorDay)` returns the billing date for a customer who signed up on January 31. Short months must clamp to their last day.',
    steps: [
      { text: 'The naive approach builds the date directly: `new Date(Date.UTC(2024, 1, 31))` for February.',
        question: 'Which date does that produce?', options: ['2024-03-02', '2024-02-29', 'An Invalid Date'], answer: 0 },
      { text: '`Date.UTC` rolls February 31 over: February 2024 has 29 days, so day 31 is two days past the end, March 2. Clamp instead. The day-0 trick gives the month length: `new Date(Date.UTC(2024, 2, 0)).getUTCDate()`.',
        question: 'What is the clamped day for February 2024?', options: ['29', '28', '31'], answer: 0 },
      { text: '`Math.min(31, 29)` is 29, so February\'s bill is on the 29th. Now March.',
        question: 'Should March\'s bill be on the 29th (the previous bill\'s day) or the 31st (the anchor day)?', options: ['The 31st: clamp from the anchor day', 'The 29th: carry on from the last bill', 'The 1st: roll over into the next month'], answer: 0 },
      { text: 'Clamping from the last bill would drift down to 28 forever after one February. Always clamp from the anchor:\n\n```js\nfunction monthlyDate(year, month0, anchorDay) {\n  const last = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();\n  const day = Math.min(anchorDay, last);\n  return new Date(Date.UTC(year, month0, day)).toISOString().slice(0, 10);\n}\nmonthlyDate(2024, 1, 31); // "2024-02-29"\nmonthlyDate(2024, 2, 31); // "2024-03-31"\nmonthlyDate(2023, 1, 31); // "2023-02-28"\n```' },
    ],
    hints: ['`Date.UTC` never refuses an out-of-range day; it rolls over.'],
    explanation: '`Date.UTC` silently rolls impossible days into the next month, so the day must be clamped to the real month length first. Clamping from the original anchor day, not the previous result, keeps the customer on the 31st whenever the month allows it.',
    skills: [DM],
  }),
  stepsEx({
    slug: 'worked-merge-ranges', title: 'Merging busy ranges',
    prompt: 'Goal: `mergeRanges(ranges)` combines overlapping **or touching** half-open ranges. Input (all on 2024-03-10, UTC): 13:00-14:00, 09:30-11:00, 09:00-10:00, 11:00-12:00.',
    steps: [
      { text: 'Merging only works if you meet the ranges in time order, so sort a copy by start: `[...ranges].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))`.',
        question: 'Which range comes first after sorting?', options: ['09:00-10:00', '09:30-11:00', '13:00-14:00'], answer: 0 },
      { text: 'Start the current block as 09:00-10:00. The next range, 09:30-11:00, starts before the block ends (09:30 <= 10:00), so extend the block to end at the later end, 11:00.',
        question: 'The next range is 11:00-12:00. What happens?', options: ['It merges: 11:00 <= 11:00 (touching)', 'It starts a new block at 11:00', 'It is dropped as a duplicate'], answer: 0 },
      { text: 'Touching ranges merge too, per the goal, so the block becomes 09:00-12:00. The last range, 13:00-14:00, starts after 12:00, so it begins a new block.',
        question: 'How many ranges does the result have?', options: ['2', '3', '4'], answer: 0 },
      { text: 'The result is 09:00-12:00 and 13:00-14:00. Final version:\n\n```js\nfunction mergeRanges(ranges) {\n  const sorted = ranges\n    .map((r) => ({ start: Date.parse(r.start), end: Date.parse(r.end) }))\n    .sort((a, b) => a.start - b.start);\n  const out = [];\n  for (const r of sorted) {\n    const last = out[out.length - 1];\n    if (last && r.start <= last.end) last.end = Math.max(last.end, r.end);\n    else out.push({ ...r });\n  }\n  return out.map((r) => ({ start: new Date(r.start).toISOString(), end: new Date(r.end).toISOString() }));\n}\n```\n\n`Math.max` matters when one range sits entirely inside the block.' },
    ],
    hints: ['After sorting, each range either extends the current block or starts a new one.'],
    explanation: 'Sorting by start means a range can only overlap the most recent block, so one pass is enough. Extending with `Math.max` handles contained ranges, and working on parsed copies leaves the input untouched.',
    skills: [DM],
  }),
  stepsEx({
    slug: 'worked-dense-buckets', title: 'Per-minute counts for a dashboard',
    prompt: 'Goal: turn request times into a per-minute series for `[10:00, 10:03)` on 2024-03-10 (UTC), with zeros for empty minutes. Requests: `10:00:15Z`, `10:00:59.999Z`, `10:02:30Z`.',
    steps: [
      { text: 'Each request belongs to the bucket `Math.floor(ms / 60000) * 60000`.',
        question: 'Which bucket does `2024-03-10T10:00:59.999Z` fall in?', options: ['10:00', '10:01', '10:02'], answer: 0 },
      { text: 'Flooring never rounds up, so 10:00:59.999 stays in the 10:00 bucket. Count with a Map keyed by the bucket\'s ISO string.',
        question: 'How many keys does the Map have?', options: ['2', '3', '1'], answer: 0 },
      { text: 'Two buckets have requests: 10:00 (2) and 10:02 (1). A chart needs every minute, so walk from the start to the end in 60,000 ms steps and read each count, defaulting to 0.',
        question: 'What series comes out for 10:00, 10:01, 10:02?', options: ['[2, 0, 1]', '[2, 1]', '[2, 1, 0]'], answer: 0 },
      { text: 'The empty 10:01 minute shows as 0 instead of disappearing. Final version:\n\n```js\nconst MIN = 60000;\nfunction denseSeries(times, startIso, endIso) {\n  const counts = new Map();\n  for (const t of times) {\n    const b = Math.floor(Date.parse(t) / MIN) * MIN;\n    counts.set(b, (counts.get(b) ?? 0) + 1);\n  }\n  const out = [];\n  for (let b = Date.parse(startIso); b < Date.parse(endIso); b += MIN) {\n    out.push(counts.get(b) ?? 0);\n  }\n  return out;\n}\n```\n\nThe loop uses `<`, so the series covers the half-open range `[start, end)`.' },
    ],
    hints: ['Floor to the bucket start, count, then fill the gaps.'],
    explanation: 'Flooring assigns every instant to exactly one UTC bucket, so every server agrees on the windows. Walking the full range and defaulting missing buckets to 0 keeps quiet minutes visible, which is what makes an outage show up on the chart.',
    skills: [TS],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
