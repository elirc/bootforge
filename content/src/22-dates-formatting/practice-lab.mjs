import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Dates, Time & Formatting: the whole course reviewed through the
// teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").
// Every snippet works in UTC with explicit instants; nothing depends on the current
// time or the machine's timezone unless the exercise is about exactly that bug.

const TS = 'timestamps';
const DM = 'date-math';

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: epoch milliseconds and ISO-8601, comparing instants, UTC date math and calendar fields, durations and relative time, hand-built formatting and strict parsing, ranges, business days, and time across many machines. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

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
  flashcard({ slug: 'card-local-setters', front: 'Why is `d.setDate(d.getDate() + 1)` a risky way to add a day?', back: 'It works in the machine\'s local timezone, where a daylight-saving change makes that "day" 23 or 25 hours long. Adding `24 * 60 * 60 * 1000` ms in UTC is the same everywhere.', explanation: 'UTC has no DST, so epoch arithmetic gives identical results on every machine.', skills: [DM] }),
  flashcard({ slug: 'card-month-day-getters', front: 'For `new Date("2024-03-10T18:30:00Z")`, what do `getUTCMonth()`, `getUTCDate()`, and `getUTCDay()` return?', back: '`2` (months are 0-based, so March is 2), `10` (day of the month), and `0` (day of the **week**, Sunday is 0).', explanation: '`getUTCDate` and `getUTCDay` differ by one letter and mean completely different things.', skills: [DM] }),
  flashcard({ slug: 'card-day-zero', front: 'How do you get the number of days in a month with `Date.UTC`?', back: 'Ask for day 0 of the **next** month: `new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate()`. Day 0 steps back to the last day of the month you want.', explanation: 'The same trick answers leap-year questions: February has 29 days only in a leap year.', skills: [DM] }),
  flashcard({ slug: 'card-leap-year', front: 'State the full leap-year rule.', back: 'Divisible by 4, except century years, except those divisible by 400. So 2024 and 2000 are leap years; 1900 and 2023 are not.', explanation: 'Forgetting the century exceptions is the most common hand-rolled leap-year bug.', skills: [DM] }),
  flashcard({ slug: 'card-instant-vs-duration', front: 'What is the difference between an instant and a duration, and why never write `new Date(duration)`?', back: 'An instant answers "when?", a duration answers "how long?". A duration is a plain number of milliseconds. `new Date(9000000)` means "9,000,000 ms after 1970", not "2.5 hours long".', explanation: 'Keeping durations as numbers avoids treating a length of time as a calendar date.' }),
  flashcard({ slug: 'card-divmod', front: 'For a duration of 9,000,000 ms, what is the difference between `Math.floor(ms / 60000)` and `Math.floor((ms % 3600000) / 60000)`?', back: 'The first is **total** minutes (150). The second is minutes **past the hour** (30), because `% 3600000` removes the whole hours first.', explanation: 'Repeated divide-and-remainder (divmod) is how a duration splits into hours, minutes, and seconds.' }),
  flashcard({ slug: 'card-padstart-number', front: 'Why does `(5).padStart(2, "0")` throw, and what is the fix?', back: '`padStart` is a **string** method; numbers do not have it. Convert first: `String(5).padStart(2, "0")` gives `"05"`.', explanation: 'Every zero-padding helper in the course starts with `String(n)`.' }),
  flashcard({ slug: 'card-regex-defaults', front: 'In `/^(?:(\\d+)h)?(?:(\\d+)m)?$/`, why do the anchors and a `?? 0` default both matter?', back: 'The `^` and `$` anchors make junk like `"soon45m"` fail instead of half-matching. An unmatched group is `undefined`, and `Number(undefined)` is `NaN`, so `Number(m[1] ?? 0)` keeps `"45m"` working.', explanation: 'Strict parsing rejects junk outright, and defaults keep optional parts from poisoning the sum.' }),
  flashcard({ slug: 'card-clamp-countdown', front: 'A countdown computes `deadline - now`. What should it show after the deadline passes?', back: 'Zero, not a negative number. Clamp with `Math.max(0, deadline - now)`.', explanation: 'Users should never see "-3s left"; a finished timer reads 0.' }),
  flashcard({ slug: 'card-intl-pin', front: 'If you use `Intl.DateTimeFormat`, what two things must you pin for deterministic output?', back: 'The locale and the time zone: `new Intl.DateTimeFormat("en-US", { timeZone: "UTC" })`. Unpinned, both follow the machine, so output changes between users and servers.', explanation: 'A machine west of UTC would otherwise show an instant just after midnight UTC as the previous day.' }),
  flashcard({ slug: 'card-strict-parse', front: 'Name the three checks of strict date parsing.', back: '**Shape** (an anchored regex such as `^\\d{4}-\\d{2}-\\d{2}$`), **range** (month 1 to 12), and **calendar** (day no larger than that month\'s real length).', explanation: 'Each check catches what the one before it lets through: junk text, month 13, and February 30.' }),
  flashcard({ slug: 'card-integer-cents', front: 'Why should money be stored as integer cents?', back: 'Floating point cannot represent most decimal fractions exactly: `0.1 + 0.2` is `0.30000000000000004`. Integer cents add exactly (`10 + 20 === 30`); format to dollars only for display.', explanation: 'Doing the math in cents keeps totals from drifting by fractions of a cent.' }),
  flashcard({ slug: 'card-overlap-formula', front: 'What is the overlap test for two half-open ranges A and B?', back: '`aStart < bEnd && bStart < aEnd`. Each must start before the other ends. The strict `<` means ranges that only touch do not overlap.', explanation: 'Two comparisons cover every case, including one range fully inside the other.', skills: [DM] }),
  flashcard({ slug: 'card-nights-vs-days', front: 'A hotel stay runs from the 10th to the 13th. How many nights is it, and how many dates does a calendar listing of the 10th through the 13th show?', back: '3 nights (end minus start), but 4 dates when you list the 10th through the 13th inclusive.', explanation: 'Decide whether you are counting gaps between days or the days themselves.', skills: [DM] }),
  flashcard({ slug: 'card-days-until-weekday', front: 'How do you compute how many days until a target weekday, strictly in the future?', back: '`const diff = (target - current + 7) % 7;` then turn 0 into 7. The `+ 7` matters because JavaScript\'s `%` keeps the sign of the left operand.', explanation: 'Without `+ 7`, Friday (5) to Monday (1) would give -4 instead of 3.', skills: [DM] }),
  flashcard({ slug: 'card-bucket-floor', front: 'How do you find the start of the 1-minute bucket that an instant falls in?', back: '`Math.floor(ms / 60000) * 60000`. Dividing and flooring gives the bucket number; multiplying back gives its start instant.', explanation: 'Buckets are half-open ranges, so each instant lands in exactly one.', skills: [TS] }),
  flashcard({ slug: 'card-clock-skew', front: 'Why is sorting events from several servers by their own wall-clock timestamps risky?', back: 'Server clocks drift apart. A server running 2 seconds fast makes its events look later than they were, so an effect can appear before its cause. Correct with an estimated offset, or avoid wall clocks for ordering.', explanation: 'Clock skew is why distributed systems treat wall-clock order as approximate.', skills: ['consistency'] }),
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
    slug: 'parsons-add-days', title: 'Add days with epoch math', difficulty: 1,
    prompt: 'Arrange the lines into `addDays(iso, n)` using a derived `DAY` constant. Negative `n` subtracts days.',
    lines: ['const DAY = 24 * 60 * 60 * 1000;', 'function addDays(iso, n) {', '  const ms = Date.parse(iso) + n * DAY;', '  return new Date(ms).toISOString();', '}'],
    hints: ['The constant is used inside the function, so define it first.'],
    explanation: 'The constant is derived from its parts instead of typed as 86400000, which avoids a missing zero. Inside the function the instant becomes a number, the offset is added, and `toISOString` converts back. Leap days come out right automatically.',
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
    slug: 'parsons-start-of-day', title: 'Start of the UTC day',
    prompt: 'Arrange the lines into `startOfDay(iso)`, which returns midnight UTC of the instant\'s UTC day as an ISO string.',
    lines: ['function startOfDay(iso) {', '  const d = new Date(iso);', '  const ms = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());', '  return new Date(ms).toISOString();', '}'],
    distractors: ['  const ms = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());'],
    hints: ['Every getter must read the UTC fields.'],
    explanation: 'Reading the UTC year, month, and day and rebuilding with `Date.UTC` drops the time of day. The distractor reads local fields, so near midnight it would pick the wrong day on machines outside UTC.',
    skills: [DM],
  }),
  parsonsEx({
    slug: 'parsons-duration-parts', title: 'Split a duration into parts',
    prompt: 'Arrange the lines into `durationParts(ms)`, which returns `{ hours, minutes, seconds }` by peeling off whole hours, then whole minutes, from a running remainder.',
    lines: ['function durationParts(ms) {', '  let rest = ms;', '  const hours = Math.floor(rest / 3600000);', '  rest -= hours * 3600000;', '  const minutes = Math.floor(rest / 60000);', '  rest -= minutes * 60000;', '  const seconds = Math.floor(rest / 1000);', '  return { hours, minutes, seconds };', '}'],
    distractors: ['  const minutes = Math.floor(ms / 60000);'],
    hints: ['Each unit is computed from what is left after the bigger unit was removed.'],
    explanation: 'Each unit is floored from the remainder, and that unit is subtracted before the next one is computed. The distractor divides the full duration, which gives total minutes (150 for 2.5 hours) instead of minutes past the hour.',
  }),
  parsonsEx({
    slug: 'parsons-format-clock', title: 'Format a stopwatch',
    prompt: 'Arrange the lines into `formatClock(ms)`, which shows a duration as `m:ss`, so `75000` becomes `"1:15"` and `5000` becomes `"0:05"`.',
    lines: ['function formatClock(ms) {', '  const totalSeconds = Math.floor(ms / 1000);', '  const minutes = Math.floor(totalSeconds / 60);', "  const ss = String(totalSeconds - minutes * 60).padStart(2, '0');", "  return minutes + ':' + ss;", '}'],
    distractors: ["  const ss = (totalSeconds - minutes * 60).padStart(2, '0');"],
    hints: ['`padStart` is a string method.'],
    explanation: 'Whole seconds come first, then whole minutes, then the leftover seconds are converted to a string and padded to two digits. The distractor calls `padStart` on a number, which throws a TypeError.',
  }),
  parsonsEx({
    slug: 'parsons-parse-hm', title: 'Parse "1h30m"',
    prompt: 'Arrange the lines into `parseHm(text)`: `"1h30m"` gives 5400000, `"45m"` gives 2700000, and anything else (including `""`) gives `null`.',
    lines: ['function parseHm(text) {', '  const m = /^(?:(\\d+)h)?(?:(\\d+)m)?$/.exec(text);', '  if (!m || (m[1] === undefined && m[2] === undefined)) return null;', '  return Number(m[1] ?? 0) * 3600000 + Number(m[2] ?? 0) * 60000;', '}'],
    distractors: ['  return Number(m[1]) * 3600000 + Number(m[2]) * 60000;'],
    hints: ['What is `Number(undefined)`?', 'The empty string matches the regex, so it needs its own rejection.'],
    explanation: 'The anchored regex rejects junk, the guard rejects a failed match and the empty string (both groups missing), and `?? 0` gives a missing unit the value 0. The distractor turns a missing hour into `NaN`, so `"45m"` would return `NaN`.',
    skills: ['regex-basics'],
  }),
  parsonsEx({
    slug: 'parsons-format-ymd', title: 'Format YYYY-MM-DD',
    prompt: 'Arrange the lines into `formatYmd(iso)`, which renders the UTC date, so `"2024-03-05T09:08:07Z"` becomes `"2024-03-05"`.',
    lines: ["const pad = (n) => String(n).padStart(2, '0');", 'function formatYmd(iso) {', '  const d = new Date(iso);', "  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());", '}'],
    distractors: ["  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth()) + 1 + '-' + pad(d.getUTCDate());"],
    hints: ['The month is 0-based, and the `+ 1` must happen on the number.'],
    explanation: 'The helper pads to two digits, and the month gets `+ 1` inside the call, before padding. The distractor pads first and then appends a `1` to the string, producing `"2024-021-05"`.',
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
    slug: 'parsons-next-business-day', title: 'Next business day',
    prompt: 'Arrange the lines into `nextBusinessDay(ymd, holidays)`, which returns the first day **after** `ymd` that is not a Saturday, Sunday, or listed holiday (all dates as `YYYY-MM-DD`).',
    lines: ['function nextBusinessDay(ymd, holidays) {', "  let t = Date.parse(ymd + 'T00:00:00Z') + 86400000;", '  while (true) {', '    const d = new Date(t);', '    const isWeekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;', '    if (!isWeekend && !holidays.includes(d.toISOString().slice(0, 10))) break;', '    t += 86400000;', '  }', '  return new Date(t).toISOString().slice(0, 10);', '}'],
    distractors: ["  let t = Date.parse(ymd + 'T00:00:00Z');"],
    hints: ['"After" means the given day itself never counts.', 'Test the candidate before stepping to the next day.'],
    explanation: 'Starting one day later makes the result strictly after `ymd`. Each loop iteration tests the candidate against the weekend and holiday rules and only steps forward when it fails. The distractor starts on `ymd` itself, so a Monday input would return that same Monday.',
    skills: [DM],
  }),
  parsonsEx({
    slug: 'parsons-days-until', title: 'Days until a weekday',
    prompt: 'Arrange the lines into `daysUntil(currentDay, targetDay)` (0 = Sunday ... 6 = Saturday), which returns how many days until the next `targetDay`, strictly in the future (1 to 7).',
    lines: ['function daysUntil(currentDay, targetDay) {', '  const diff = (targetDay - currentDay + 7) % 7;', '  return diff === 0 ? 7 : diff;', '}'],
    distractors: ['  const diff = (targetDay - currentDay) % 7;'],
    hints: ['What is `(1 - 5) % 7` in JavaScript?'],
    explanation: 'Adding 7 keeps the left side of `%` non-negative, so Friday to Monday gives 3. A result of 0 means "today", which becomes 7 to stay strictly in the future. The distractor returns -4 for that case.',
    skills: [DM],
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
  parsonsEx({
    slug: 'parsons-group-thousands', title: 'Thousands separators',
    prompt: 'Arrange the lines into `groupThousands(n)` for a non-negative integer: `1234567` becomes `"1,234,567"` and `999` stays `"999"`.',
    lines: ['function groupThousands(n) {', '  const digits = String(n);', '  let out = digits[0];', '  for (let i = 1; i < digits.length; i++) {', "    if ((digits.length - i) % 3 === 0) out += ',';", '    out += digits[i];', '  }', '  return out;', '}'],
    distractors: ["    if (i % 3 === 0) out += ',';"],
    hints: ['Commas are counted from the right.', 'The comma goes in before the digit that starts a new group.'],
    explanation: 'A comma goes before a digit when the number of digits from it to the end is a multiple of 3, which counts groups from the right. The distractor counts from the left and produces `"123,456,7"`.',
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
    slug: 'fill-utc-day', title: 'Weekend check',
    prompt: 'Complete `isWeekend` using the UTC day of the week.',
    template: 'function isWeekend(iso) {\n  const day = new Date(iso).___();\n  return day === 0 || day === ___;\n}',
    blanks: [['getUTCDay'], ['6']],
    hints: ['Sunday is 0. Which number is Saturday?'],
    explanation: '`getUTCDay` returns the day of the week from 0 (Sunday) to 6 (Saturday) in UTC, so weekends are 0 and 6. `getUTCDate` would return the day of the month instead.',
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
    slug: 'fill-month-plus-one', title: 'Human month number',
    prompt: 'Complete the expression so March prints as `03`.',
    template: "const pad = (n) => String(n).padStart(2, '0');\nconst label = pad(d.getUTCMonth() ___ 1);",
    blanks: [['+']],
    hints: ['`getUTCMonth()` returns 2 for March.'],
    explanation: 'UTC months are 0-based, so adding 1 converts to the human month number. The addition happens inside the `pad` call, on the number, before it becomes a string.',
  }),
  fillEx({
    slug: 'fill-divmod', title: 'Minutes past the hour',
    prompt: 'Complete `minutesPart` so 9,000,000 ms (two and a half hours) gives `30`, not `150`.',
    template: 'function minutesPart(ms) {\n  return Math.floor((ms ___ 3600000) / 60000);\n}',
    blanks: [['%']],
    hints: ['First remove the whole hours, then count minutes in what is left.'],
    explanation: 'The remainder operator removes the whole hours, leaving 1,800,000 ms, which is 30 minutes. Dividing the full duration by 60000 would give the total of 150 minutes.',
  }),
  fillEx({
    slug: 'fill-nullish-default', title: 'Default a missing unit',
    prompt: 'Complete the parser so `"45m"` returns 2700000 even though the hours group did not match.',
    template: 'const m = /^(?:(\\d+)h)?(?:(\\d+)m)?$/.exec(text);\nreturn Number(m[1] ___ 0) * 3600000 + Number(m[2] ___ 0) * 60000;',
    blanks: [['??', '||'], ['??', '||']],
    hints: ['An unmatched group is `undefined`, and `Number(undefined)` is `NaN`.'],
    explanation: 'The nullish operator replaces an unmatched (`undefined`) group with 0, so the missing unit adds nothing instead of turning the total into `NaN`. `||` also works here because a matched group is a non-empty string, but `??` states the intent precisely.',
    skills: ['regex-basics'],
  }),
  fillEx({
    slug: 'fill-clamp', title: 'A countdown that stops at zero',
    prompt: 'Complete `msUntil` so a deadline in the past returns 0 instead of a negative number.',
    template: 'function msUntil(deadlineIso, nowIso) {\n  return Math.___(0, Date.parse(deadlineIso) - Date.parse(nowIso));\n}',
    blanks: [['max']],
    hints: ['You want the larger of 0 and the difference.'],
    explanation: '`Math.max(0, diff)` returns the difference while it is positive and 0 once the deadline has passed. The current time is injected as `nowIso`, so the function is deterministic.',
  }),
  fillEx({
    slug: 'fill-intl-pin', title: 'Pin Intl to UTC',
    prompt: 'Complete the formatter so its output is the same on every machine.',
    template: "const fmt = new Intl.DateTimeFormat('en-US', {\n  ___: 'UTC',\n  year: 'numeric', month: 'short', day: 'numeric',\n});",
    blanks: [['timeZone']],
    hints: ['The locale is already pinned. Which option pins the zone?'],
    explanation: 'Setting `timeZone: \'UTC\'` stops the formatter from using the machine\'s zone. With both the locale and the zone pinned, the same instant always formats the same way.',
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
    slug: 'fill-weekday-mod', title: 'Days ahead, never negative',
    prompt: 'Complete the expression so Friday (5) to Monday (1) gives 3.',
    template: 'const diff = (target - current ___ 7) % 7;',
    blanks: [['+']],
    hints: ['JavaScript\'s `%` keeps the sign of the left operand.'],
    explanation: 'Adding 7 makes the left operand non-negative for any pair of weekdays, so `%` returns a value from 0 to 6: `(1 - 5 + 7) % 7` is 3.',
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
  fillEx({
    slug: 'fill-vocab-timestamps', title: 'Timestamp vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'The number of milliseconds since 1970-01-01T00:00:00Z is called an ___ timestamp. The letter Z at the end of an ISO string means the time is in ___. A range that includes its start but excludes its end is called half-___.',
    blanks: [['epoch', 'unix'], ['utc', 'zulu'], ['open']],
    hints: ['These terms come from the Timestamps & ISO-8601 module.'],
    explanation: 'Epoch milliseconds are what a Date stores. `Z` (Zulu) marks UTC with no offset. Half-open ranges `[start, end)` let adjacent windows meet without overlapping.',
    skills: [TS],
  }),
  fillEx({
    slug: 'fill-vocab-durations', title: 'Duration vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'An ___ answers "when?", while a duration answers "how long?". Splitting a duration into hours and minutes uses repeated division and taking the ___. Duration displays conventionally round ___, so 1 minute 59 seconds shows as 1 minute.',
    blanks: [['instant'], ['remainder', 'modulo', 'modulus'], ['down']],
    hints: ['These terms come from the Durations & Humanization module.'],
    explanation: 'Instants are points on the timeline and durations are lengths. Divmod (divide, then keep the remainder) peels off one unit at a time, and flooring keeps a display from overstating progress.',
  }),
  fillEx({
    slug: 'fill-vocab-parsing', title: 'Parsing vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'When Date.parse quietly turns February 30 into March 1, the date has rolled ___. Strict parsing checks the shape, the range, and the ___. Money is safest stored as integer ___.',
    blanks: [['over'], ['calendar'], ['cents']],
    hints: ['These terms come from the Formatting & Parsing module.'],
    explanation: 'Rollover is why `Date.parse` cannot validate dates. The calendar check compares the day with the real month length. Integer cents avoid floating-point drift.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-vocab-calendar', title: 'Calendar vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A hotel stay from the 10th to the 13th lasts three ___. Days that are neither weekends nor holidays are called ___ days. Grouping events into fixed-size time windows, such as one per minute, is called ___.',
    blanks: [['nights'], ['business', 'working', 'work'], ['bucketing', 'binning', 'bucketizing']],
    hints: ['These terms come from the Calendar Logic module and its systems view.'],
    explanation: 'Nights count the gaps between dates (end minus start). Business-day logic skips weekends and holidays. Bucketing floors each instant to the start of its window so a dashboard can count per window.',
    skills: [DM],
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
    slug: 'spot-local-setter', title: 'A 23-hour day',
    prompt: 'On a machine in New York, `addOneDay("2024-03-09T12:00:00Z")` returns `"2024-03-10T11:00:00.000Z"`, only 23 hours later. Daylight saving time started that night. Click the buggy line.',
    code: code`
      function addOneDay(iso) {
        const d = new Date(iso);
        d.setDate(d.getDate() + 1);
        return d.toISOString();
      }`,
    bugLines: [3],
    hints: ['Which timezone do `setDate` and `getDate` work in?'],
    explanation: 'Line 3 adds a calendar day in local time, and that local day was only 23 hours long. Adding milliseconds in UTC, `new Date(Date.parse(iso) + 86400000)`, gives exactly 24 hours on every machine.',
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
    slug: 'spot-date-vs-day', title: 'Weekends on the wrong days',
    prompt: '`isWeekend("2024-03-06T12:00:00Z")` (a Wednesday) returns `true`, and `isWeekend("2024-03-10T12:00:00Z")` (a Sunday) returns `false`. Click the buggy line.',
    code: code`
      function isWeekend(iso) {
        const day = new Date(iso).getUTCDate();
        return day === 0 || day === 6;
      }`,
    bugLines: [2],
    hints: ['Which getter returns the day of the week, and which the day of the month?'],
    explanation: 'Line 2 reads the day of the **month** (6 and 10 here). The weekday comes from `getUTCDay()`, which returns 0 for Sunday and 6 for Saturday.',
    skills: ['debugging', DM],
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
    slug: 'spot-total-minutes', title: '2h 150m',
    prompt: '`formatHm(9000000)` (two and a half hours) returns `"2h 150m"` instead of `"2h 30m"`. Click the buggy line.',
    code: code`
      function formatHm(ms) {
        const hours = Math.floor(ms / 3600000);
        const minutes = Math.floor(ms / 60000);
        return hours + 'h ' + String(minutes).padStart(2, '0') + 'm';
      }`,
    bugLines: [3],
    hints: ['Are you counting all the minutes, or only those left after the hours?'],
    explanation: 'Line 3 divides the full duration, giving total minutes. It should divide the remainder after whole hours: `Math.floor((ms % 3600000) / 60000)`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-padstart-number', title: 'padStart is not a function',
    prompt: '`formatClock(65000)` throws `TypeError: seconds.padStart is not a function`. Click the buggy line.',
    code: code`
      function formatClock(ms) {
        const totalSeconds = Math.floor(ms / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return minutes + ':' + seconds.padStart(2, '0');
      }`,
    bugLines: [5],
    hints: ['Which type has a `padStart` method?'],
    explanation: '`seconds` is a number, and `padStart` exists only on strings. Line 5 should convert first: `String(seconds).padStart(2, \'0\')`. Line 4 is correct; the crash happens where the method is called.',
    skills: ['debugging'],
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
    slug: 'spot-nan-sum', title: 'NaN for "45m"',
    prompt: '`parseHm("45m")` returns `NaN` instead of `2700000`. Click the buggy line.',
    code: code`
      function parseHm(text) {
        const m = /^(?:(\\d+)h)?(?:(\\d+)m)?$/.exec(text);
        if (!m || (m[1] === undefined && m[2] === undefined)) return null;
        return Number(m[1]) * 3600000 + Number(m[2]) * 60000;
      }`,
    bugLines: [4],
    hints: ['What is `m[1]` when there is no hours part, and what is `Number` of that?'],
    explanation: 'With no hours part, `m[1]` is `undefined` and `Number(undefined)` is `NaN`, which poisons the sum on line 4. Default each group: `Number(m[1] ?? 0)` and `Number(m[2] ?? 0)`.',
    skills: ['debugging', 'regex-basics'],
  }),
  spotEx({
    slug: 'spot-negative-countdown', title: '-3s left',
    prompt: 'Three seconds after a sale ends, the banner reads `"-3s left"`. It should read `"0s left"`. Click the buggy line.',
    code: code`
      function countdownLabel(deadlineIso, nowIso) {
        const ms = Date.parse(deadlineIso) - Date.parse(nowIso);
        const seconds = Math.floor(ms / 1000);
        return seconds + 's left';
      }`,
    bugLines: [2],
    hints: ['The difference becomes negative after the deadline. Where should that be stopped?'],
    explanation: 'Line 2 lets the difference go negative. Clamping it there, `Math.max(0, Date.parse(deadlineIso) - Date.parse(nowIso))`, makes every later line see 0 once the deadline has passed.',
    skills: ['debugging'],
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
  spotEx({
    slug: 'spot-group-left', title: 'Commas in the wrong places',
    prompt: '`groupThousands(1234567)` returns `"123,456,7"` instead of `"1,234,567"`. Click the buggy line.',
    code: code`
      function groupThousands(n) {
        const digits = String(n);
        let out = '';
        for (let i = 0; i < digits.length; i++) {
          if (i > 0 && i % 3 === 0) out += ',';
          out += digits[i];
        }
        return out;
      }`,
    bugLines: [5],
    hints: ['Thousands groups are counted from which end?'],
    explanation: 'Line 5 places a comma every three digits from the left. Groups count from the right, so the test should be `i > 0 && (digits.length - i) % 3 === 0`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-negative-weekday', title: 'Monday is -4 days away',
    prompt: '`daysUntil(5, 1)` (from Friday to the next Monday) returns `-4` instead of `3`. Click the buggy line.',
    code: code`
      function daysUntil(currentDay, targetDay) {
        const diff = (targetDay - currentDay) % 7;
        return diff === 0 ? 7 : diff;
      }`,
    bugLines: [2],
    hints: ['What sign does JavaScript\'s `%` give when the left side is negative?'],
    explanation: 'JavaScript\'s `%` keeps the sign of the left operand, so `(1 - 5) % 7` is -4. Line 2 should add 7 first: `(targetDay - currentDay + 7) % 7`.',
    skills: ['debugging', DM],
  }),
  spotEx({
    slug: 'spot-business-day', title: 'The next business day is today',
    prompt: '`nextBusinessDay("2024-03-08", ["2024-03-11"])` (a Friday, with the following Monday a holiday) returns `"2024-03-08"`. It should return `"2024-03-12"`. Click the buggy lines.',
    code: code`
      function nextBusinessDay(ymd, holidays) {
        let t = Date.parse(ymd + 'T00:00:00Z');
        while (true) {
          const d = new Date(t);
          const day = d.getUTCDay();
          if (day !== 0 && day !== 6) return d.toISOString().slice(0, 10);
          t += 86400000;
        }
      }`,
    bugLines: [2, 6],
    hints: ['"Next" means strictly after the given day.', 'Which rule from the prompt does the loop never check?'],
    explanation: 'Line 2 starts on the given day, so a Friday returns itself; it should add `86400000` to start on the next day. Line 6 checks weekends but never holidays; it needs `&& !holidays.includes(d.toISOString().slice(0, 10))`. With both fixes, Saturday, Sunday, and the Monday holiday are skipped.',
    skills: ['debugging', DM],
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
    slug: 'match-duration-math', title: 'Duration arithmetic', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [['`Math.floor(9045000 / 3600000)`', '2 (whole hours)'], ['`Math.floor(9045000 / 60000)`', '150 (total minutes)'], ['`Math.floor((9045000 % 3600000) / 60000)`', '30 (minutes past the hour)'], ['`Math.floor((9045000 % 60000) / 1000)`', '45 (seconds past the minute)'], ['`Math.round(91000 / 60000)`', '2 (overstates 1m 31s)']],
    hints: ['9,045,000 ms is 2 hours, 30 minutes, and 45 seconds.'],
    explanation: 'Dividing the whole duration gives a total in that unit; taking the remainder first gives the part left over after the bigger unit. Rounding 91 seconds to the nearest minute shows 2, which is why duration displays floor instead.',
  }),
  matchEx({
    slug: 'match-regex-parts', title: 'Pieces of a duration regex',
    prompt: 'Match each piece of `/^(?:(\\d+)h)?(?:(\\d+)m)?$/` (and the code around it) with its job.',
    pairs: [['`^`', 'The match must start at the first character'], ['`$`', 'The match must reach the last character'], ['`(?:...)?`', 'An optional group that captures nothing itself'], ['`(\\d+)`', 'Captures one or more digits'], ['`m[1] ?? 0`', 'Defaults a group that did not match']],
    explanation: 'The anchors make the whole string match or nothing. Non-capturing optional groups let each unit be left out, the inner capturing group grabs its digits, and the `?? 0` default keeps an absent unit from becoming `NaN`.',
    skills: ['regex-basics'],
  }),
  matchEx({
    slug: 'match-format-results', title: 'Formatting results',
    prompt: 'Match each expression with what it returns. `MONTHS` is an array of English month names starting with "January".',
    pairs: [["`String(5).padStart(2, '0')`", '"05"'], ["`String(123).padStart(2, '0')`", '"123"'], ['`MONTHS[new Date("2024-03-05T00:00:00Z").getUTCMonth()]`', '"March"'], ['`(1234.5).toFixed(2)`', '"1234.50"'], ['`(21 % 12) || 12`', '9'], ['`(0 % 12) || 12`', '12']],
    hints: ['`padStart` never shortens a string.', 'On a 12-hour clock, hour 0 is shown as 12.'],
    explanation: '`padStart` sets a minimum width only. The 0-based month is a convenient index into a names array. `toFixed` returns a string with exactly that many decimals, and `h % 12 || 12` turns 21 into 9 and midnight into 12.',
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
    slug: 'match-calendar-tools', title: 'Calendar logic tools',
    prompt: 'Match each expression with the question it answers.',
    pairs: [['`(target - current + 7) % 7`', 'How many days until a given weekday'], ['`Math.ceil((now - start) / interval)`', 'Which repetition of a recurring event comes next'], ['`(end - start) / 86400000`', 'How many nights a stay lasts'], ['`holidays.includes(d.toISOString().slice(0, 10))`', 'Whether a date is on the holiday list'], ['`d.getUTCDay() === 0 || d.getUTCDay() === 6`', 'Whether a date falls on a weekend']],
    explanation: 'Modular arithmetic finds the next weekday, and divide-then-ceil finds the next recurrence without looping. Subtracting UTC midnights counts nights. Holidays are compared as `YYYY-MM-DD` labels, and weekends by UTC day of the week.',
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
        question: 'Read as milliseconds, which date is `1710072000`?', options: ['January 20, 1970', 'March 10, 2024'], answer: 0 },
      { text: 'As milliseconds it is only about 20 days after the epoch. It is epoch **seconds**, so multiply by 1000: `new Date(1710072000 * 1000)` is `2024-03-10T12:00:00.000Z`. The last string, `13:30+01:00`, is 12:30 UTC.',
        question: 'How many distinct instants are in the input?', options: ['2', '3', '4'], answer: 0 },
      { text: 'Three inputs are 12:00 UTC and one is 12:30 UTC, so there are 2. Converting to numbers first makes duplicates easy to remove:\n\n```js\nfunction normalize(values) {\n  const ms = values.map((v) => (typeof v === \'number\' ? v * 1000 : Date.parse(v)));\n  const unique = [...new Set(ms)].sort((a, b) => a - b);\n  return unique.map((t) => new Date(t).toISOString());\n}\n// ["2024-03-10T12:00:00.000Z", "2024-03-10T12:30:00.000Z"]\n```' },
    ],
    hints: ['Turn everything into epoch milliseconds first; compare and dedupe numbers, not strings.'],
    explanation: 'Different text can describe the same instant, so normalization converts every input to epoch milliseconds, fixing the seconds-versus-milliseconds unit on the way. Equal instants become equal numbers, which a Set removes, and `toISOString` prints one canonical form.',
    skills: [TS],
  }),
  stepsEx({
    slug: 'worked-add-days', title: 'Adding days safely',
    prompt: 'Goal: `addDays(iso, n)` must give the same answer on every machine, across leap days and daylight-saving changes.',
    steps: [
      { text: 'Use epoch math: `new Date(Date.parse(iso) + n * DAY).toISOString()`, with `DAY = 24 * 60 * 60 * 1000`.',
        question: 'What is `addDays("2024-02-28T12:00:00Z", 1)`?', options: ['"2024-02-29T12:00:00.000Z"', '"2024-03-01T12:00:00.000Z"'], answer: 0 },
      { text: '2024 is a leap year, so the day after February 28 is the 29th. Epoch math needs no leap-year code, because it never looks at the calendar.',
        question: 'What is `addDays("2023-02-28T12:00:00Z", 1)`?', options: ['"2023-03-01T12:00:00.000Z"', '"2023-02-29T12:00:00.000Z"'], answer: 0 },
      { text: 'February 2023 has 28 days, so the result is March 1. Now compare a local-time version: `d.setDate(d.getDate() + 1)`. On a machine in New York, run it on `"2024-03-09T12:00:00Z"`, the day before daylight saving time starts.',
        question: 'How many hours later is the local-time result?', options: ['23', '24', '25'], answer: 0 },
      { text: 'The local calendar day that includes the DST switch is only 23 hours long, so the result is `"2024-03-10T11:00:00.000Z"`. The UTC version gives `"2024-03-10T12:00:00.000Z"` everywhere:\n\n```js\nconst DAY = 24 * 60 * 60 * 1000;\nfunction addDays(iso, n) {\n  return new Date(Date.parse(iso) + n * DAY).toISOString();\n}\n```' },
    ],
    hints: ['UTC has no daylight saving time; local time does.'],
    explanation: 'Adding milliseconds to a UTC instant is pure arithmetic, so leap days come out right and DST never applies. Local-time setters follow the machine\'s calendar, which makes some days 23 or 25 hours long.',
    skills: [DM],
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
        question: 'What should the function return then?', options: ['0', '-1'], answer: 0 },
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
        question: 'Should March\'s bill be on the 29th (the previous bill\'s day) or the 31st (the anchor day)?', options: ['The 31st: always clamp from the original anchor day', 'The 29th: continue from the last bill'], answer: 0 },
      { text: 'Clamping from the last bill would drift down to 28 forever after one February. Always clamp from the anchor:\n\n```js\nfunction monthlyDate(year, month0, anchorDay) {\n  const last = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();\n  const day = Math.min(anchorDay, last);\n  return new Date(Date.UTC(year, month0, day)).toISOString().slice(0, 10);\n}\nmonthlyDate(2024, 1, 31); // "2024-02-29"\nmonthlyDate(2024, 2, 31); // "2024-03-31"\nmonthlyDate(2023, 1, 31); // "2023-02-28"\n```' },
    ],
    hints: ['`Date.UTC` never refuses an out-of-range day; it rolls over.'],
    explanation: '`Date.UTC` silently rolls impossible days into the next month, so the day must be clamped to the real month length first. Clamping from the original anchor day, not the previous result, keeps the customer on the 31st whenever the month allows it.',
    skills: [DM],
  }),
  stepsEx({
    slug: 'worked-duration-hms', title: 'Formatting a duration as H:MM:SS',
    prompt: 'Goal: `formatHms(ms)` shows a duration such as 9,045,000 ms as `"2:30:45"`.',
    steps: [
      { text: 'Whole hours first: `Math.floor(9045000 / 3600000)` is 2. Then keep what is left with the remainder operator.',
        question: 'What is `9045000 % 3600000`?', options: ['1845000', '45000', '7200000'], answer: 0 },
      { text: '9,045,000 minus 2 hours (7,200,000) leaves 1,845,000 ms. `Math.floor(1845000 / 60000)` is 30 minutes (30.75, floored).',
        question: 'What is `Math.floor((9045000 % 60000) / 1000)`?', options: ['45', '30', '15'], answer: 0 },
      { text: 'The leftover past the last whole minute is 45,000 ms, so 45 seconds. Minutes and seconds need two digits, hours do not.',
        question: 'What should `formatHms(3605000)` (1 hour, 0 minutes, 5 seconds) return?', options: ['"1:00:05"', '"1:0:5"', '"01:00:05"'], answer: 0 },
      { text: 'Pad minutes and seconds with `String(n).padStart(2, \'0\')`. Final version:\n\n```js\nfunction formatHms(ms) {\n  const pad = (n) => String(n).padStart(2, \'0\');\n  const h = Math.floor(ms / 3600000);\n  const m = Math.floor((ms % 3600000) / 60000);\n  const s = Math.floor((ms % 60000) / 1000);\n  return h + \':\' + pad(m) + \':\' + pad(s);\n}\n```' },
    ],
    hints: ['Divide for the big unit; take the remainder for what is left.'],
    explanation: 'Repeated divmod splits a duration into units: divide and floor for the unit, then use the remainder for the next unit down. Padding happens on strings at the very end, and only for the fields that need a fixed width.',
  }),
  stepsEx({
    slug: 'worked-parse-duration', title: 'Parsing "1h30m"',
    prompt: 'Goal: `parseHm(text)` returns milliseconds for inputs like `"1h30m"`, `"2h"`, and `"45m"`, and `null` for anything else.\n\n```js\nconst m = /^(?:(\\d+)h)?(?:(\\d+)m)?$/.exec(text);\n```',
    steps: [
      { text: 'For `"1h30m"`, the match gives `m[1] = "1"` and `m[2] = "30"`, so the result is 1 * 3,600,000 + 30 * 60,000 = 5,400,000.',
        question: 'For `"45m"`, what is `m[1]`?', options: ['`undefined`', '`"0"`', '`""`'], answer: 0 },
      { text: 'A group that did not take part in the match is `undefined`, and `Number(undefined)` is `NaN`. Default it: `Number(m[1] ?? 0)`.',
        question: 'Both groups are optional. What does the regex do with the empty string `""`?', options: ['It matches, with both groups undefined', 'It fails to match'], answer: 0 },
      { text: 'Every part of the pattern is optional, so `""` matches and would return 0. Reject it explicitly when both groups are missing. The anchors handle junk around the value.',
        question: 'What does the anchored regex do with `"1h30mx"`?', options: ['No match, so parseHm returns null', 'Matches "1h30m" and ignores the x'], answer: 0 },
      { text: 'With `$`, the trailing `x` makes the whole match fail. Final version:\n\n```js\nfunction parseHm(text) {\n  const m = /^(?:(\\d+)h)?(?:(\\d+)m)?$/.exec(text);\n  if (!m || (m[1] === undefined && m[2] === undefined)) return null;\n  return Number(m[1] ?? 0) * 3600000 + Number(m[2] ?? 0) * 60000;\n}\n```' },
    ],
    hints: ['List the edge cases: a missing unit, an empty string, and trailing junk.'],
    explanation: 'The anchored regex accepts only the allowed shape, the explicit check rejects the empty match, and `?? 0` turns an absent unit into zero instead of `NaN`. Each guard handles a case the others let through.',
    skills: ['regex-basics'],
  }),
  stepsEx({
    slug: 'worked-relative-time', title: 'Relative time labels',
    prompt: 'Goal: `relativeTime(thenIso, nowIso)`. Under 1 second either way is `"just now"`. Otherwise pick the largest fitting unit (second, minute, hour, day), floor it, use singular for exactly 1, and add `" ago"` for the past or `"in "` for the future. Now is `2024-03-10T12:00:00Z`.',
    steps: [
      { text: 'Compute `diff = Date.parse(nowIso) - Date.parse(thenIso)`. Positive means the past. For then = `2024-03-10T09:15:00Z`, diff is 2 hours 45 minutes.',
        question: 'What label does that produce?', options: ['"2 hours ago"', '"3 hours ago"', '"165 minutes ago"'], answer: 0 },
      { text: 'Hours is the largest unit that fits, and 2.75 floors to 2. For a future instant the diff is negative, so take `Math.abs(diff)` for the size and use the sign only to pick the wording.',
        question: 'What is the label for then = `2024-03-12T12:00:00Z`?', options: ['"in 2 days"', '"2 days ago"', '"in 48 hours"'], answer: 0 },
      { text: 'Two days ahead is `"in 2 days"`. Now the small cases. Then = `2024-03-10T11:59:59.500Z` is 500 ms ago, under one second, so `"just now"`.',
        question: 'What is the label for then = `2024-03-10T11:59:00Z`?', options: ['"1 minute ago"', '"1 minutes ago"', '"60 seconds ago"'], answer: 0 },
      { text: 'Exactly 60,000 ms is one minute, and a value of 1 takes the singular. Final version:\n\n```js\nconst UNITS = [[\'day\', 86400000], [\'hour\', 3600000], [\'minute\', 60000], [\'second\', 1000]];\nfunction relativeTime(thenIso, nowIso) {\n  const diff = Date.parse(nowIso) - Date.parse(thenIso);\n  const size = Math.abs(diff);\n  if (size < 1000) return \'just now\';\n  const [name, ms] = UNITS.find(([, unitMs]) => size >= unitMs);\n  const n = Math.floor(size / ms);\n  const label = n + \' \' + name + (n === 1 ? \'\' : \'s\');\n  return diff > 0 ? label + \' ago\' : \'in \' + label;\n}\n```' },
    ],
    hints: ['Separate the size of the difference from its direction.'],
    explanation: 'The absolute difference picks the unit and the number, and the sign only decides between "ago" and "in". Walking a unit ladder from largest to smallest finds the biggest unit that fits, and injecting `now` keeps every label testable.',
  }),
  stepsEx({
    slug: 'worked-token-format', title: 'A token-pattern date formatter',
    prompt: 'Goal: `formatDate(iso, pattern)` replaces the tokens `YYYY`, `MM`, `DD`, `HH`, and `mm` with UTC fields. Example: `formatDate("2024-03-05T09:08:07Z", "YYYY-MM-DD HH:mm")` is `"2024-03-05 09:08"`.',
    steps: [
      { text: 'Read the UTC fields once: year 2024, month, day 5, hours 9, minutes 8.',
        question: 'What does `getUTCMonth()` return for this date?', options: ['2', '3'], answer: 0 },
      { text: 'March is index 2, so the `MM` token needs `pad(2 + 1)`, which is `"03"`. Build a lookup object of padded strings, then replace every token in one pass with `/YYYY|MM|DD|HH|mm/g`. The regex is case-sensitive, so `MM` (month) and `mm` (minutes) stay distinct.',
        question: 'What does the pattern `"DD/MM/YYYY"` produce for this date?', options: ['"05/03/2024"', '"03/05/2024"', '"5/3/2024"'], answer: 0 },
      { text: 'Each token is swapped for its value and the slashes are kept. A 12-hour token works the same way with `h = hours % 12 || 12`.',
        question: 'What does `(0 % 12) || 12` give for midnight?', options: ['12', '0'], answer: 0 },
      { text: '`0 % 12` is 0, which is falsy, so `|| 12` turns midnight into 12. Final version:\n\n```js\nfunction formatDate(iso, pattern) {\n  const d = new Date(iso);\n  const pad = (n) => String(n).padStart(2, \'0\');\n  const tokens = {\n    YYYY: String(d.getUTCFullYear()),\n    MM: pad(d.getUTCMonth() + 1),\n    DD: pad(d.getUTCDate()),\n    HH: pad(d.getUTCHours()),\n    mm: pad(d.getUTCMinutes()),\n  };\n  return pattern.replace(/YYYY|MM|DD|HH|mm/g, (t) => tokens[t]);\n}\n```' },
    ],
    hints: ['Read every field with a UTC getter, and remember the 0-based month.'],
    explanation: 'A token formatter is a lookup table plus one global replace. Building the table from UTC getters makes output identical on every machine, and replacing all tokens in one regex pass avoids order-dependent surprises.',
  }),
  stepsEx({
    slug: 'worked-strict-us-date', title: 'Strict US date to ISO',
    prompt: 'Goal: `usToIso(text)` turns `"MM/DD/YYYY"` into `"YYYY-MM-DD"`, and returns `null` for anything that is not a real date.',
    steps: [
      { text: 'Check the shape with an anchored regex: `/^(\\d{2})\\/(\\d{2})\\/(\\d{4})$/`.',
        question: 'What happens to `"3/5/2024"`?', options: ['Rejected: the month and day need two digits', 'Accepted as March 5'], answer: 0 },
      { text: 'The shape requires exactly two digits for month and day, so `"3/5/2024"` is rejected. `"02/30/2024"` passes the shape check. Could `Date.parse` finish the job?',
        question: 'What does `Date.parse("2024-02-30T00:00:00Z")` return?', options: ['The instant for March 1, 2024', 'NaN'], answer: 0 },
      { text: 'It rolls over to March 1, so it cannot reject February 30. Use the month range check and the day-0 trick for the real month length instead.',
        question: 'What should `usToIso("02/29/2023")` return?', options: ['null', '"2023-02-29"', '"2023-03-01"'], answer: 0 },
      { text: 'February 2023 has 28 days, so the 29th is rejected. Final version:\n\n```js\nfunction usToIso(text) {\n  const m = /^(\\d{2})\\/(\\d{2})\\/(\\d{4})$/.exec(text);\n  if (!m) return null;\n  const [month, day, year] = m.slice(1).map(Number);\n  if (month < 1 || month > 12) return null;\n  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();\n  if (day < 1 || day > last) return null;\n  return m[3] + \'-\' + m[1] + \'-\' + m[2];\n}\n```\n\nThe output reuses the captured digit strings, which are already zero-padded.' },
    ],
    hints: ['Shape, range, calendar: three checks, in that order.'],
    explanation: 'The regex rejects malformed text, the range check rejects month 13, and the day-0 trick rejects days past the end of the month, which `Date.parse` would silently roll over. Only a date that passes all three is reassembled.',
    skills: ['crud-validation'],
  }),
  stepsEx({
    slug: 'worked-merge-ranges', title: 'Merging busy ranges',
    prompt: 'Goal: `mergeRanges(ranges)` combines overlapping **or touching** half-open ranges. Input (all on 2024-03-10, UTC): 13:00-14:00, 09:30-11:00, 09:00-10:00, 11:00-12:00.',
    steps: [
      { text: 'Merging only works if you meet the ranges in time order, so sort a copy by start: `[...ranges].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))`.',
        question: 'Which range comes first after sorting?', options: ['09:00-10:00', '09:30-11:00', '13:00-14:00'], answer: 0 },
      { text: 'Start the current block as 09:00-10:00. The next range, 09:30-11:00, starts before the block ends (09:30 <= 10:00), so extend the block to end at the later end, 11:00.',
        question: 'The next range is 11:00-12:00. What happens?', options: ['It merges, because 11:00 <= 11:00 (touching)', 'It starts a new block'], answer: 0 },
      { text: 'Touching ranges merge too, per the goal, so the block becomes 09:00-12:00. The last range, 13:00-14:00, starts after 12:00, so it begins a new block.',
        question: 'How many ranges does the result have?', options: ['2', '3', '4'], answer: 0 },
      { text: 'The result is 09:00-12:00 and 13:00-14:00. Final version:\n\n```js\nfunction mergeRanges(ranges) {\n  const sorted = ranges\n    .map((r) => ({ start: Date.parse(r.start), end: Date.parse(r.end) }))\n    .sort((a, b) => a.start - b.start);\n  const out = [];\n  for (const r of sorted) {\n    const last = out[out.length - 1];\n    if (last && r.start <= last.end) last.end = Math.max(last.end, r.end);\n    else out.push({ ...r });\n  }\n  return out.map((r) => ({ start: new Date(r.start).toISOString(), end: new Date(r.end).toISOString() }));\n}\n```\n\n`Math.max` matters when one range sits entirely inside the block.' },
    ],
    hints: ['After sorting, each range either extends the current block or starts a new one.'],
    explanation: 'Sorting by start means a range can only overlap the most recent block, so one pass is enough. Extending with `Math.max` handles contained ranges, and working on parsed copies leaves the input untouched.',
    skills: [DM],
  }),
  stepsEx({
    slug: 'worked-add-business-days', title: 'Adding business days',
    prompt: 'Goal: `addBusinessDays(ymd, n, holidays)` steps forward `n` business days, skipping weekends and holidays. Example: `addBusinessDays("2024-03-08", 3, ["2024-03-12"])`. March 8, 2024 is a Friday.',
    steps: [
      { text: 'Step one day at a time from the start date, counting only days that are not weekends or holidays.',
        question: 'Which date is the first business day counted?', options: ['Monday 2024-03-11', 'Saturday 2024-03-09', 'Friday 2024-03-08'], answer: 0 },
      { text: 'Saturday and Sunday are skipped, so Monday the 11th is business day 1. The start date itself is not counted.',
        question: 'Tuesday the 12th is a holiday. Which date is business day 2?', options: ['Wednesday 2024-03-13', 'Tuesday 2024-03-12'], answer: 0 },
      { text: 'The holiday is skipped, so Wednesday the 13th is day 2 and Thursday the 14th is day 3.',
        question: 'Why compare holidays against `d.toISOString().slice(0, 10)` rather than `d.toLocaleDateString()`?', options: ['The ISO label is UTC and matches the holiday strings exactly on every machine', 'toLocaleDateString is slower'], answer: 0 },
      { text: 'Locale strings vary by machine and timezone; the UTC `YYYY-MM-DD` label does not. Final version:\n\n```js\nfunction addBusinessDays(ymd, n, holidays) {\n  let t = Date.parse(ymd + \'T00:00:00Z\');\n  let left = n;\n  while (left > 0) {\n    t += 86400000;\n    const d = new Date(t);\n    const label = d.toISOString().slice(0, 10);\n    const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;\n    if (!weekend && !holidays.includes(label)) left--;\n  }\n  return new Date(t).toISOString().slice(0, 10);\n}\n// addBusinessDays("2024-03-08", 3, ["2024-03-12"]) → "2024-03-14"\n```' },
    ],
    hints: ['Step first, then decide whether the new day counts.'],
    explanation: 'Each loop step moves one UTC day and only counts days that pass both rules. Comparing holidays by their UTC ISO label keeps the check identical on every machine, and starting the count after the given day matches how deadlines are usually stated.',
    skills: [DM],
  }),
  stepsEx({
    slug: 'worked-dense-buckets', title: 'Per-minute counts for a dashboard',
    prompt: 'Goal: turn request times into a per-minute series for `[10:00, 10:03)` on 2024-03-10 (UTC), with zeros for empty minutes. Requests: `10:00:15Z`, `10:00:59.999Z`, `10:02:30Z`.',
    steps: [
      { text: 'Each request belongs to the bucket `Math.floor(ms / 60000) * 60000`.',
        question: 'Which bucket does `2024-03-10T10:00:59.999Z` fall in?', options: ['10:00', '10:01'], answer: 0 },
      { text: 'Flooring never rounds up, so 10:00:59.999 stays in the 10:00 bucket. Count with a Map keyed by the bucket\'s ISO string.',
        question: 'How many keys does the Map have?', options: ['2', '3'], answer: 0 },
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
