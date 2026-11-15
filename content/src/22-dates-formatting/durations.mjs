import { lesson, module_, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: breaking milliseconds into parts ----------

const formattingDurationsLesson = lesson(
  'ms-to-parts',
  'Breaking milliseconds into parts',
  `
## Durations are numbers, not Dates

An **instant** answers "when?"; a **duration** answers "how long?". In JavaScript a duration is just a number of milliseconds — the result of subtracting two instants. Never wrap a duration in \`new Date()\`: a Date means "this many ms *after 1970*", which is a completely different thing from "this many ms *long*".

Turning a raw millisecond count into human parts is repeated **divmod**: divide for the big unit, take the remainder for what is left.

\`\`\`js
const ms = 9045000;                                  // two and a half hours + 45s
const hours = Math.floor(ms / 3600000);              // 2
const minutes = Math.floor((ms % 3600000) / 60000);  // 30
const seconds = Math.floor((ms % 60000) / 1000);     // 45
const label = hours + 'h ' + String(minutes).padStart(2, '0') + 'm'; // '2h 30m'
\`\`\`

Line by line: dividing by 3,600,000 (an hour) and flooring gives whole hours. \`ms % 3600000\` is what remains *after* removing those hours; dividing the remainder by 60,000 gives the minutes-past-the-hour. The same remainder trick one level down yields seconds. Finally \`padStart(2, '0')\` — a **string** method, so convert the number first — turns \`5\` into \`'05'\` for clock-style output.

### Common mistakes

- **Forgetting the remainder**: \`Math.floor(ms / 60000)\` is *total* minutes (150 here), not minutes-past-the-hour (30). Decide which one you mean.
- **Calling \`padStart\` on a number**: numbers have no \`padStart\`; it is \`String(n).padStart(2, '0')\`.
- **Rounding instead of flooring**: \`Math.round\` turns 1 minute 31 seconds into "2 minutes", which overstates progress. Duration displays conventionally floor.
`,
  [
    quiz({
      slug: 'quiz-minutes-part',
      prompt:
        'A duration is stored as `ms` milliseconds. Which expression gives the MINUTES-PAST-THE-HOUR part (0-59) for a duration display like "2h 30m"?',
      options: [
        'Math.floor((ms % 3600000) / 60000)',
        'Math.floor(ms / 60000)',
        'ms % 60000',
        'Math.round((ms % 3600000) / 60000)',
      ],
      answer: 0,
      skills: ['durations'],
      explanation:
        'First remove the whole hours with % 3600000, then divide the remainder by 60,000 ms per minute. Math.floor(ms / 60000) is TOTAL minutes (150 for 2.5 hours), ms % 60000 is leftover milliseconds past the minute, and dividing by 3,600,000 gives hours.',
    }),
    outputEx({
      slug: 'output-divmod',
      code: code`
        const ms = 9045000;
        console.log(Math.floor(ms / 3600000));
        console.log(Math.floor((ms % 3600000) / 60000));
        console.log(Math.floor((ms % 60000) / 1000));
        console.log(String(7).padStart(2, '0'));
      `,
      skills: ['durations'],
      hints: ['9,045,000 ms = 9045 seconds. How many whole hours is that? What remains?'],
      explanation:
        '9,045,000 ms is 2 hours (7,200,000) with 1,845,000 left; that remainder is 30 minutes (1,800,000) with 45,000 left, which is 45 seconds. The last line shows padStart working on a string: "7" becomes "07". Each unit comes from a divide, each next level from the remainder.',
    }),
    ...variants(
      [
        {
          slug: 'duration-parts', fn: 'durationParts',
          desc: 'takes a duration in ms (under 100 hours) and returns `{ hours, minutes, seconds }` using whole-number divmod',
          cases: [
            { args: [9045000], expect: { hours: 2, minutes: 30, seconds: 45 } },
            { args: [59999], expect: { hours: 0, minutes: 0, seconds: 59 } },
            { args: [3600000], expect: { hours: 1, minutes: 0, seconds: 0 } },
          ],
          sol: code`
            export function durationParts(ms) {
              return {
                hours: Math.floor(ms / 3600000),
                minutes: Math.floor((ms % 3600000) / 60000),
                seconds: Math.floor((ms % 60000) / 1000),
              };
            }
          `,
          nudge: "Peel off the largest unit first, and keep only what is left for the smaller units.",
          hint: 'Divide for hours; use % to get what remains before computing the next unit.',
          why: 'Each field is a floor-divide of what the bigger units left behind. The 59999 case pins the flooring contract: 59.999 seconds is still 59 whole seconds — sub-second milliseconds are dropped, never rounded up.',
        },
        {
          slug: 'parts-to-ms', fn: 'partsToMs',
          desc: 'takes `{ hours, minutes, seconds }` and returns the total duration in milliseconds',
          cases: [
            { args: [{ hours: 2, minutes: 30, seconds: 45 }], expect: 9045000 },
            { args: [{ hours: 0, minutes: 0, seconds: 1 }], expect: 1000 },
            { args: [{ hours: 24, minutes: 0, seconds: 0 }], expect: 86400000 },
          ],
          sol: code`
            export function partsToMs({ hours, minutes, seconds }) {
              return hours * 3600000 + minutes * 60000 + seconds * 1000;
            }
          `,
          nudge: "This undoes durationParts: convert each unit to milliseconds and add them.",
          hint: 'Multiply each part by its unit in ms and sum.',
          why: 'This is the inverse of durationParts: scale each unit to milliseconds and add. Round-tripping parts → ms → parts is a quick self-test for divmod code, and the 24-hour case shows durations are free to exceed a day — they are lengths, not clock times.',
        },
        {
          slug: 'format-clock', fn: 'formatClock',
          desc: 'formats a duration under 100 minutes as `"MM:SS"` — TOTAL minutes and leftover seconds, both zero-padded to 2 digits',
          cases: [
            { args: [125000], expect: '02:05' },
            { args: [3599000], expect: '59:59' },
            { args: [0], expect: '00:00' },
          ],
          sol: code`
            export function formatClock(ms) {
              const minutes = Math.floor(ms / 60000);
              const seconds = Math.floor((ms % 60000) / 1000);
              return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
            }
          `,
          nudge: "Minutes here are total minutes, not minutes past the hour, so 75 minutes shows as 75.",
          hint: 'Total minutes = floor(ms / 60000); seconds = floor of the remainder / 1000; pad both.',
          why: 'A track-timer display uses TOTAL minutes (no hour field), so this one deliberately skips the hour divmod level. padStart on both parts keeps the width fixed — 02:05, not 2:5 — which is what makes columns of times line up.',
        },
        {
          slug: 'format-hm', fn: 'formatHm',
          desc: 'formats a duration as `"Hh MMm"` — plain hours, then minutes-past-the-hour padded to 2 (for example `"2h 05m"`)',
          cases: [
            { args: [7500000], expect: '2h 05m' },
            { args: [3600000], expect: '1h 00m' },
            { args: [540000], expect: '0h 09m' },
          ],
          sol: code`
            export function formatHm(ms) {
              const hours = Math.floor(ms / 3600000);
              const minutes = Math.floor((ms % 3600000) / 60000);
              return hours + 'h ' + String(minutes).padStart(2, '0') + 'm';
            }
          `,
          nudge: "Only the minutes get a leading zero; hours print as they are.",
          hint: 'Hours unpadded, minutes from the remainder, padded.',
          why: 'The exact "2h 05m" shape from this module\'s title: hours read naturally unpadded, while the minutes field is padded so 5 minutes reads 05m and cannot be mistaken for 50m when scanning. Note minutes come from the remainder — 7,500,000 ms is 125 total minutes but only 05 past the 2-hour mark.',
        },
        {
          slug: 'format-hms', fn: 'formatHms',
          desc: 'formats a duration under 100 hours as `"HH:MM:SS"`, every field zero-padded to 2',
          cases: [
            { args: [3661000], expect: '01:01:01' },
            { args: [86399000], expect: '23:59:59' },
            { args: [0], expect: '00:00:00' },
          ],
          sol: code`
            export function formatHms(ms) {
              const pad = (n) => String(n).padStart(2, '0');
              const hours = Math.floor(ms / 3600000);
              const minutes = Math.floor((ms % 3600000) / 60000);
              const seconds = Math.floor((ms % 60000) / 1000);
              return pad(hours) + ':' + pad(minutes) + ':' + pad(seconds);
            }
          `,
          nudge: "Split the duration into hours, minutes and seconds first, then pad each to two digits.",
          hint: 'Three divmod levels, one little pad helper used three times.',
          why: 'Defining pad once and applying it to all three fields keeps the formatting rule in a single place. 3,661,000 ms decomposing to 01:01:01 is a handy self-check value — one hour, one minute, one second, each landing in its own field.',
        },
        {
          slug: 'humanize-duration', reviewOf: 'dates-formatting/durations/ms-to-parts/compact-duration', fn: 'humanizeDuration',
          desc: "formats a duration as space-joined nonzero parts like `'2h 30m 45s'`, OMITTING zero units (`3600000` → `'1h'`, `3605000` → `'1h 5s'`); a zero duration returns `'0s'`; values are unpadded",
          cases: [
            { args: [9045000], expect: '2h 30m 45s' },
            { args: [3600000], expect: '1h' },
            { args: [3605000], expect: '1h 5s' },
            { args: [150000], expect: '2m 30s' },
            { args: [0], expect: '0s' },
          ],
          sol: code`
            export function humanizeDuration(ms) {
              const hours = Math.floor(ms / 3600000);
              const minutes = Math.floor((ms % 3600000) / 60000);
              const seconds = Math.floor((ms % 60000) / 1000);
              const parts = [];
              if (hours > 0) parts.push(hours + 'h');
              if (minutes > 0) parts.push(minutes + 'm');
              if (seconds > 0) parts.push(seconds + 's');
              return parts.length ? parts.join(' ') : '0s';
            }
          `,
          nudge: "Collect the units that are not zero, then join them. A zero duration needs its own case.",
          hint: 'Compute all three parts, push only the nonzero ones into an array, join with spaces — and handle the all-zero case.',
          why: 'Collecting parts in an array and joining handles the variable shape cleanly: no trailing-space trimming, no conditional separators. The 1h 5s case is why this approach beats string concatenation — the zero minutes vanish from the middle without special-casing. The empty-array fallback keeps 0 ms from rendering as an empty string.',
        },
        {
          slug: 'format-days-hours', fn: 'formatDaysHours',
          desc: "formats a long duration as `'Xd Yh'` — whole days, then leftover whole hours, neither padded (for example `'1d 6h'`)",
          cases: [
            { args: [108000000], expect: '1d 6h' },
            { args: [86400000], expect: '1d 0h' },
            { args: [43200000], expect: '0d 12h' },
          ],
          sol: code`
            export function formatDaysHours(ms) {
              const days = Math.floor(ms / 86400000);
              const hours = Math.floor((ms % 86400000) / 3600000);
              return days + 'd ' + hours + 'h';
            }
          `,
          nudge: "Peel off whole days first, then whole hours from what is left.",
          hint: 'Same divmod ladder, one rung higher: days first, then leftover hours.',
          why: 'The divmod pattern scales upward unchanged: divide by a day for the big unit, the remainder divided by an hour for the small one. Delivery estimates and SLA timers use exactly this shape — minutes and seconds would be noise at this magnitude.',
        },
        {
          slug: 'percent-elapsed', vocab: ['date-math'], fn: 'percentElapsed',
          desc: 'returns the integer percent (Math.round) of the window `[startIso, endIso]` that has elapsed at the injected `nowIso`, clamped to 0-100 (args: startIso, endIso, nowIso)',
          cases: [
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T14:00:00Z', '2024-03-10T13:00:00Z'], expect: 50 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T13:00:00Z', '2024-03-10T12:15:00Z'], expect: 25 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T14:00:00Z', '2024-03-10T11:00:00Z'], expect: 0 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T14:00:00Z', '2024-03-10T15:00:00Z'], expect: 100 },
          ],
          sol: code`
            export function percentElapsed(startIso, endIso, nowIso) {
              const start = Date.parse(startIso);
              const end = Date.parse(endIso);
              const now = Date.parse(nowIso);
              const raw = Math.round(((now - start) / (end - start)) * 100);
              return Math.min(100, Math.max(0, raw));
            }
          `,
          nudge: "Work out how much of the window has passed against its whole length; now may be before the start or after the end.",
          hint: 'elapsed / total × 100 — then clamp, because now may fall outside the window.',
          why: 'Progress is the ratio of two durations: elapsed (now − start) over total (end − start). Clamping matters because real "now" values do wander outside the window — a progress bar should sit at 0% before the start and pin at 100% after the end, never at −50% or 150%. The injected now keeps every case reproducible.',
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
          skills: ['durations', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          starter: `export function ${p.fn}(/* ... */) {\n  // divmod: divide for the unit, % for what remains\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'compact-duration',
      title: 'Challenge: adaptive compact duration',
      prompt: code`
        Export \`compactDuration(ms)\` that picks its format by magnitude:
        - under 1 minute: \`'42s'\` (whole seconds, unpadded)
        - under 1 hour: \`'5m 03s'\` (unpadded minutes, seconds padded to 2)
        - under 1 day: \`'2h 05m'\` (unpadded hours, minutes padded to 2)
        - 1 day or more: \`'3d 04h'\` (unpadded days, hours padded to 2)
        Always floor; a zero duration is \`'0s'\`.
      `,
      fn: 'compactDuration',
      cases: [
        { args: [0], expect: '0s' },
        { args: [42000], expect: '42s' },
        { args: [59999], expect: '59s' },
        { args: [60000], expect: '1m 00s' },
        { args: [303000], expect: '5m 03s' },
        { args: [7500000], expect: '2h 05m' },
        { args: [86400000], expect: '1d 00h' },
        { args: [273600000], expect: '3d 04h' },
      ],
      difficulty: 3,
      skills: ['durations'],
      starter: code`
        export function compactDuration(ms) {
          // four magnitude branches; each shows exactly two adjacent units (or bare seconds)
        }
      `,
      solution: code`
        export function compactDuration(ms) {
          const pad = (n) => String(n).padStart(2, '0');
          if (ms < 60000) return Math.floor(ms / 1000) + 's';
          if (ms < 3600000) {
            return Math.floor(ms / 60000) + 'm ' + pad(Math.floor((ms % 60000) / 1000)) + 's';
          }
          if (ms < 86400000) {
            return Math.floor(ms / 3600000) + 'h ' + pad(Math.floor((ms % 3600000) / 60000)) + 'm';
          }
          return Math.floor(ms / 86400000) + 'd ' + pad(Math.floor((ms % 86400000) / 3600000)) + 'h';
        }
      `,
      hints: [
        'Branch on thresholds first (60000, 3600000, 86400000), then format inside each branch.',
        'Every compound branch is the same divmod pair: big unit by division, small unit from the remainder.',
        'The boundary cases (exactly 60000, exactly one day) belong to the LARGER format — check your < vs <=.',
      ],
      explanation:
        'Adaptive formatting means choosing precision by magnitude: seconds matter in a 42-second wait, but are noise in a 3-day one. Each branch shows exactly two adjacent units, which keeps the output width stable and scannable. The boundary cases pin the contract: exactly one minute renders as 1m 00s, not 60s — strict < against each threshold sends boundaries to the larger format.',
    }),
  ]
);

// ---------- Lesson: parsing durations, countdowns & relative time ----------

const parsingRelativeLesson = lesson(
  'parsing-and-relative',
  'Parsing durations & relative time',
  `
## From text to ms, and from two instants to words

Users type durations as text — \`'1h30m'\`, \`'02:05'\` — and interfaces show time as words: "2 minutes ago", "in 3 hours". Both directions are pure functions once **now is injected** as a parameter instead of read from the clock.

Parsing uses a strict regex with optional groups:

\`\`\`js
function parseHm(text) {
  const m = /^(?:(\\d+)h)?(?:(\\d+)m)?$/.exec(text);
  if (!m || (m[1] === undefined && m[2] === undefined)) return null;
  return Number(m[1] ?? 0) * 3600000 + Number(m[2] ?? 0) * 60000;
}
parseHm('1h30m'); // 5400000
parseHm('45m');   // 2700000
parseHm('soon');  // null
\`\`\`

Line by line: \`^\` and \`$\` anchor the whole string, so junk like \`'x1h'\` fails instead of half-matching. Each unit sits in an optional non-capturing group \`(?:...)?\` with a capturing group for the digits. An unmatched group is \`undefined\`, and \`Number(undefined)\` is \`NaN\` — the \`?? 0\` default is what makes \`'45m'\` work. The explicit both-undefined check rejects the empty string, which the regex would otherwise accept.

A **countdown** is subtraction: \`Date.parse(deadline) - Date.parse(now)\`, clamped at zero so finished timers do not go negative. **Relative time** is the same difference pushed through a unit ladder: pick the largest unit that fits, floor the value, pluralize.

### Common mistakes

- Forgetting the anchors, so \`'soon45m'\` parses as 45 minutes.
- \`Number(m[1])\` without a default — \`NaN\` silently poisons the whole sum.
- Displaying raw negative countdowns ("-3s left") instead of clamping with \`Math.max(0, ...)\`.
`,
  [
    quiz({
      slug: 'quiz-number-undefined',
      prompt:
        "A regex optional group that did not match yields `undefined`. What does `Number(undefined)` return — the reason duration parsers write `Number(m[1] ?? 0)`?",
      options: ['NaN', '0', 'undefined', 'It throws a TypeError'],
      answer: 0,
      skills: ['durations'],
      explanation:
        'Number(undefined) is NaN, and NaN is contagious: NaN * 3600000 + anything is still NaN, so one missing group would poison the whole duration. Defaulting the capture with ?? 0 before converting keeps absent units harmless. (Careful: Number(null) is 0, which is why ?? 0 on the STRING is the idiomatic guard.)',
    }),
    outputEx({
      slug: 'output-parse-groups',
      code: code`
        const m = /^(?:(\\d+)h)?(?:(\\d+)m)?$/.exec('2h30m');
        console.log(m[1]);
        console.log(m[2]);
        console.log(Number(m[1]) * 3600000 + Number(m[2]) * 60000);
        console.log(/^(?:(\\d+)h)?(?:(\\d+)m)?$/.exec('later'));
      `,
      skills: ['durations'],
      hints: ['Capture groups hold strings; exec returns null when the anchored pattern cannot match.'],
      explanation:
        "The captures are the STRINGS '2' and '30' — regexes never return numbers. Converted and scaled they sum to 9,000,000 ms (2.5 hours). The last line prints null: 'later' has no digits-then-unit shape anywhere, and the ^...$ anchors demand the whole string match, so exec reports failure with null rather than a partial match.",
    }),
    ...variants(
      [
        {
          slug: 'parse-clock', vocab: ['regex-basics'], fn: 'parseClock',
          desc: "parses `'MM:SS'` (both exactly 2 digits, seconds 00-59) into milliseconds, returning `null` for anything else",
          cases: [
            { args: ['02:05'], expect: 125000 },
            { args: ['59:59'], expect: 3599000 },
            { args: ['2:05'], expect: null },
            { args: ['02:65'], expect: null },
          ],
          sol: code`
            export function parseClock(text) {
              const m = /^(\\d{2}):(\\d{2})$/.exec(text);
              if (!m) return null;
              const seconds = Number(m[2]);
              if (seconds > 59) return null;
              return Number(m[1]) * 60000 + seconds * 1000;
            }
          `,
          nudge: "Validate before you convert: the exact shape first, then the range of each field.",
          hint: 'Anchor a two-group regex, then range-check the seconds — 65 seconds is not a valid clock reading.',
          why: 'The regex enforces SHAPE (two digits, colon, two digits) but not MEANING — 02:65 matches the shape while being nonsense. Validated parsing always has those two layers: syntactic match, then semantic range check. Returning null for both failure kinds gives callers one simple contract.',
        },
        {
          slug: 'parse-hms', vocab: ['regex-basics'], fn: 'parseHms',
          desc: "parses `'HH:MM:SS'` (each exactly 2 digits; minutes and seconds 00-59) into milliseconds, or `null`",
          cases: [
            { args: ['01:01:01'], expect: 3661000 },
            { args: ['23:59:59'], expect: 86399000 },
            { args: ['01:60:00'], expect: null },
            { args: ['1:00:00'], expect: null },
          ],
          sol: code`
            export function parseHms(text) {
              const m = /^(\\d{2}):(\\d{2}):(\\d{2})$/.exec(text);
              if (!m) return null;
              const minutes = Number(m[2]);
              const seconds = Number(m[3]);
              if (minutes > 59 || seconds > 59) return null;
              return Number(m[1]) * 3600000 + minutes * 60000 + seconds * 1000;
            }
          `,
          nudge: "Like parseClock with one more field. Hours have no upper limit here; minutes and seconds do.",
          hint: 'Three captures, two range checks (hours may exceed 23 for long durations).',
          why: 'Same shape-then-range pattern with one more field. Hours are deliberately NOT capped at 23: this parses a duration, not a time of day, and a 30-hour render job is legal. Knowing which fields have semantic caps is part of the contract you are implementing.',
        },
        {
          slug: 'parse-hm-text', vocab: ['regex-basics'], fn: 'parseHm',
          desc: "parses compact text like `'1h30m'`, `'2h'`, or `'45m'` into milliseconds, returning `null` when the text is not exactly optional-hours-then-optional-minutes or names neither",
          cases: [
            { args: ['1h30m'], expect: 5400000 },
            { args: ['45m'], expect: 2700000 },
            { args: ['2h'], expect: 7200000 },
            { args: ['soon'], expect: null },
            { args: [''], expect: null },
          ],
          sol: code`
            export function parseHm(text) {
              const m = /^(?:(\\d+)h)?(?:(\\d+)m)?$/.exec(text);
              if (!m || (m[1] === undefined && m[2] === undefined)) return null;
              return Number(m[1] ?? 0) * 3600000 + Number(m[2] ?? 0) * 60000;
            }
          `,
          nudge: "Both parts are optional, but not both at once, and nothing else may appear in the string.",
          hint: 'Two optional anchored groups; reject the case where BOTH are missing.',
          why: 'Optional groups make both units independent, but they also make the empty string match the regex — every part is allowed to be absent. The explicit both-undefined check closes that hole. Defaulting the captured strings with ?? 0 before Number keeps the arithmetic NaN-free when only one unit appears.',
        },
        {
          slug: 'parse-duration-full', vocab: ['regex-basics'], fn: 'parseDuration',
          desc: "parses `'1d2h'`, `'90s'`, `'1h30m15s'` — any subset of d/h/m/s in that order, at least one unit — into milliseconds, or `null`",
          cases: [
            { args: ['1d2h'], expect: 93600000 },
            { args: ['90s'], expect: 90000 },
            { args: ['1h30m15s'], expect: 5415000 },
            { args: ['whenever'], expect: null },
          ],
          sol: code`
            export function parseDuration(text) {
              const m = /^(?:(\\d+)d)?(?:(\\d+)h)?(?:(\\d+)m)?(?:(\\d+)s)?$/.exec(text);
              if (!m || m.slice(1).every((g) => g === undefined)) return null;
              const [d, h, min, s] = m.slice(1).map((g) => Number(g ?? 0));
              return d * 86400000 + h * 3600000 + min * 60000 + s * 1000;
            }
          `,
          nudge: "One anchored pattern with an optional group per unit, in d-h-m-s order, rejecting the empty match.",
          hint: "Extend the optional-group chain to four units; m.slice(1) gives just the captures for an 'all missing?' check.",
          why: "Four optional groups scale the two-group pattern without new ideas; slice(1).every(...) generalizes the both-undefined check so adding units later stays cheap. Note '90s' is fine — units are optional and values are unbounded, so 90 seconds never needed to be written as 1m30s.",
        },
        {
          slug: 'ms-until', vocab: ['date-math'], fn: 'msUntil',
          desc: 'returns the milliseconds remaining from the injected `nowIso` until `deadlineIso`, clamped to 0 when the deadline has passed (args: deadlineIso, nowIso)',
          cases: [
            { args: ['2024-03-10T13:00:00Z', '2024-03-10T12:00:00Z'], expect: 3600000 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T13:00:00Z'], expect: 0 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T12:00:00Z'], expect: 0 },
          ],
          sol: code`
            export function msUntil(deadlineIso, nowIso) {
              return Math.max(0, Date.parse(deadlineIso) - Date.parse(nowIso));
            }
          `,
          nudge: "Remaining time is deadline minus now; a deadline in the past has nothing left, not a negative amount.",
          hint: 'deadline − now, wrapped in Math.max(0, ...).',
          why: 'A countdown is one subtraction, and the clamp encodes a UI truth: once the deadline passes there is nothing left to count, so the timer rests at zero rather than counting up negatively. Injecting now keeps the function pure — the tests pin both instants and never flake.',
        },
        {
          slug: 'minutes-remaining', vocab: ['date-math'], fn: 'minutesRemaining',
          desc: 'returns the whole minutes to display for a countdown — Math.ceil of the remaining time, clamped to 0 — so 90 seconds left shows as 2 minutes (args: deadlineIso, nowIso)',
          cases: [
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T11:58:30Z'], expect: 2 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T11:55:00Z'], expect: 5 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T12:00:01Z'], expect: 0 },
          ],
          sol: code`
            export function minutesRemaining(deadlineIso, nowIso) {
              const left = Math.max(0, Date.parse(deadlineIso) - Date.parse(nowIso));
              return Math.ceil(left / 60000);
            }
          `,
          nudge: "A countdown should not show 0 minutes while seconds remain. Which rounding direction keeps that promise?",
          hint: 'Clamp first, then divide by 60000 and CEIL — think about what "1 minute left" should promise.',
          why: 'Countdowns ceil where elapsed-time displays floor: with 90 seconds left, "1 minute remaining" would promise less time than the user actually has, and a checkout that cuts off early feels broken. Ceiling errs on the side of the promise still being true. Clamping before dividing keeps expired deadlines at 0 instead of ceiling a negative.',
        },
        {
          slug: 'countdown-string', vocab: ['date-math'], reviewOf: 'dates-formatting/durations/parsing-and-relative/relative-time', fn: 'countdownString',
          desc: "renders the time remaining until `deadlineIso` as `'HH:MM:SS'` (hours may exceed 23; everything padded to 2), showing `'00:00:00'` once passed (args: deadlineIso, nowIso)",
          cases: [
            { args: ['2024-03-10T13:30:05Z', '2024-03-10T12:00:00Z'], expect: '01:30:05' },
            { args: ['2024-03-11T12:00:00Z', '2024-03-10T12:00:00Z'], expect: '24:00:00' },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T14:00:00Z'], expect: '00:00:00' },
          ],
          sol: code`
            export function countdownString(deadlineIso, nowIso) {
              const pad = (n) => String(n).padStart(2, '0');
              const left = Math.max(0, Date.parse(deadlineIso) - Date.parse(nowIso));
              const hours = Math.floor(left / 3600000);
              const minutes = Math.floor((left % 3600000) / 60000);
              const seconds = Math.floor((left % 60000) / 1000);
              return pad(hours) + ':' + pad(minutes) + ':' + pad(seconds);
            }
          `,
          nudge: "Combine two earlier pieces: clamp the remaining time, then format it as HH:MM:SS.",
          hint: 'msUntil-style clamp, then the HH:MM:SS divmod from the previous lesson.',
          why: 'This composes the lesson pair: clamped subtraction produces a duration, divmod renders it. The 24:00:00 case pins that hours are TOTAL hours of a duration, not a wall clock — a countdown to tomorrow legitimately reads 24, which toISOString-style formatting could never express.',
        },
        {
          slug: 'largest-unit', fn: 'largestUnit',
          desc: "returns which unit a relative-time display should use for a duration in ms: `'seconds'` under a minute, `'minutes'` under an hour, `'hours'` under a day, else `'days'`",
          cases: [
            { args: [45000], expect: 'seconds' },
            { args: [300000], expect: 'minutes' },
            { args: [7200000], expect: 'hours' },
            { args: [172800000], expect: 'days' },
          ],
          sol: code`
            export function largestUnit(ms) {
              if (ms < 60000) return 'seconds';
              if (ms < 3600000) return 'minutes';
              if (ms < 86400000) return 'hours';
              return 'days';
            }
          `,
          nudge: "Pick the unit by size, checking the smallest threshold first.",
          hint: 'A ladder of < checks against the three unit thresholds, smallest first.',
          why: 'Relative time keeps one significant unit: "92 minutes ago" is technically true but "1 hour ago" is how people read time. The ascending threshold ladder returns at the first bracket that fits, and ordering the checks smallest-first means each line only needs an upper bound.',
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
          skills: ['durations', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here — now (when needed) is injected, never read from the clock\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'relative-time',
      title: 'Challenge: relative time between two instants',
      prompt: code`
        Export \`relativeTime(thenIso, nowIso)\` describing \`thenIso\` relative to the injected \`nowIso\`:
        - within 1 second either way (absolute difference < 1000 ms): \`'just now'\`
        - otherwise pick the largest fitting unit — second / minute / hour / day — and FLOOR the value
        - past (then before now): \`'45 seconds ago'\`, \`'2 minutes ago'\`, \`'1 day ago'\`
        - future (then after now): \`'in 30 minutes'\`, \`'in 1 second'\`
        - singular unit when the value is exactly 1, plural otherwise
      `,
      fn: 'relativeTime',
      cases: [
        { args: ['2024-03-10T12:00:00Z', '2024-03-10T12:00:00.500Z'], expect: 'just now' },
        { args: ['2024-03-10T12:00:00Z', '2024-03-10T12:00:45Z'], expect: '45 seconds ago' },
        { args: ['2024-03-10T11:58:00Z', '2024-03-10T12:00:00Z'], expect: '2 minutes ago' },
        { args: ['2024-03-10T09:00:00Z', '2024-03-10T12:30:00Z'], expect: '3 hours ago' },
        { args: ['2024-03-10T12:00:00Z', '2024-03-11T15:00:00Z'], expect: '1 day ago' },
        { args: ['2024-03-10T12:30:00Z', '2024-03-10T12:00:00Z'], expect: 'in 30 minutes' },
        { args: ['2024-03-10T12:00:01Z', '2024-03-10T12:00:00Z'], expect: 'in 1 second' },
      ],
      difficulty: 3,
      skills: ['durations', 'timestamps'],
      starter: code`
        export function relativeTime(thenIso, nowIso) {
          // 1) signed diff = now - then   2) 'just now' under 1s
          // 3) largest fitting unit, floored   4) 'X ago' vs 'in X', singular at exactly 1
        }
      `,
      solution: code`
        const UNITS = [
          ['day', 86400000],
          ['hour', 3600000],
          ['minute', 60000],
          ['second', 1000],
        ];

        export function relativeTime(thenIso, nowIso) {
          const diff = Date.parse(nowIso) - Date.parse(thenIso);
          const abs = Math.abs(diff);
          if (abs < 1000) return 'just now';
          let name = 'second';
          let value = 1;
          for (const [unitName, unitMs] of UNITS) {
            if (abs >= unitMs) {
              name = unitName;
              value = Math.floor(abs / unitMs);
              break;
            }
          }
          const label = value + ' ' + name + (value === 1 ? '' : 's');
          return diff > 0 ? label + ' ago' : 'in ' + label;
        }
      `,
      hints: [
        'Compute ONE signed difference; its sign picks past vs future, its absolute value picks the unit.',
        'A [name, ms] unit table scanned largest-first replaces a pyramid of if/else.',
        "Pluralize off the FLOORED value: 27 hours floors to '1 day ago', singular.",
      ],
      explanation:
        'One signed subtraction drives everything: Math.abs feeds the unit ladder while the sign chooses the "ago"/"in" frame — computing two separate paths for past and future would double the code and the bugs. Scanning a largest-first unit table and flooring gives the conventional single-unit phrasing (27 hours → "1 day ago"), and pluralizing off the floored value, not the raw difference, is what makes the singular cases come out right.',
    }),
  ]
);

export default module_('durations', 'Durations & Humanization', [formattingDurationsLesson, parsingRelativeLesson]);
