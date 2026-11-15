import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: epoch millis & ISO-8601 ----------

const epochIsoLesson = lesson(
  'epoch-and-iso',
  'Epoch milliseconds & ISO-8601',
  `
## One number, one string

Every instant in time has two deterministic representations in JavaScript:

- **Epoch milliseconds**: the number of milliseconds since \`1970-01-01T00:00:00Z\` (the Unix epoch). This is what \`Date\` stores internally.
- **ISO-8601 UTC string**: \`'2024-03-10T12:00:00.000Z'\`. The trailing \`Z\` means "Zulu" — UTC, no timezone offset.

Converting between them is the foundation of all date work:

\`\`\`js
const ms = Date.parse('2024-01-01T00:00:00Z'); // 1704067200000
const d = new Date(ms);                        // a Date wrapping that number
d.toISOString();                               // '2024-01-01T00:00:00.000Z'
d.getTime();                                   // 1704067200000 — back to the number
\`\`\`

Line by line: \`Date.parse\` turns an ISO string into epoch millis. \`new Date(ms)\` wraps the number without changing it. \`toISOString()\` always prints the **canonical UTC form** — four-digit year, milliseconds included, \`Z\` suffix — no matter what string you started from. \`'2024-01-01T05:00:00+05:00'\` and \`'2024-01-01T00:00:00Z'\` are the *same instant*, and both canonicalize to the same string.

### Common mistakes

- **Leaving off the \`Z\`**: \`Date.parse('2024-01-01T00:00:00')\` (no Z) is interpreted in the machine's *local* timezone — your tests will pass on your laptop and fail on the server. Always include \`Z\` or an explicit offset.
- **Seconds vs milliseconds**: many APIs (JWT \`exp\`, some databases) use epoch *seconds*. Multiplying or dividing by 1000 in the wrong direction puts you in the year 56,000 or in 1970.
- **Calling \`Date.now()\` inside logic**: pass \`now\` in as a parameter so the function is testable and deterministic.
- **Trusting the parser too much**: engines *roll over* some out-of-range days — \`Date.parse('2024-02-30T00:00:00Z')\` quietly becomes March 1! Strict validation needs its own range checks (we build those later in this course).
`,
  [
    quiz({
      slug: 'quiz-epoch-zero',
      prompt: 'What number does `Date.parse(\'1970-01-01T00:00:00Z\')` return?',
      options: ['0', '1', 'NaN', '86400000'],
      answer: 0,
      skills: ['timestamps'],
      explanation:
        'The Unix epoch IS 1970-01-01T00:00:00Z, so zero milliseconds have elapsed since it. Every epoch-millis value is an offset from exactly this instant; earlier instants are negative numbers.',
    }),
    outputEx({
      slug: 'output-roundtrip',
      code: code`
        const ms = Date.parse('2024-01-01T00:00:00Z');
        console.log(ms);
        console.log(new Date(ms).toISOString());
        console.log(new Date(86400000).toISOString());
      `,
      skills: ['timestamps'],
      hints: ['One day is 86,400,000 ms; toISOString always includes .000 milliseconds.'],
      explanation:
        'Date.parse gives the epoch millis for New Year 2024 UTC. Wrapping that number in a Date and calling toISOString reproduces the instant in canonical form — note the .000 milliseconds appear even though the input had none. 86400000 ms is exactly one day, so the third line is January 2nd, 1970.',
    }),
    ...variants(
      [
        {
          slug: 'iso-to-millis', fn: 'isoToMillis',
          desc: 'takes an ISO-8601 UTC string and returns its epoch milliseconds as a number',
          cases: [
            { args: ['1970-01-01T00:00:00Z'], expect: 0 },
            { args: ['1970-01-02T00:00:00Z'], expect: 86400000 },
            { args: ['2024-01-01T00:00:00Z'], expect: 1704067200000 },
          ],
          sol: "export function isoToMillis(iso) {\n  return Date.parse(iso);\n}",
          nudge: "Epoch milliseconds are a plain number. Which built-in turns an ISO string into one?",
          hint: 'Date.parse does exactly this.',
          why: 'Date.parse converts any ISO-8601 string to epoch milliseconds in one call. Because the inputs carry an explicit Z, the result is machine-independent — the parse never consults the local timezone.',
        },
        {
          slug: 'millis-to-iso', fn: 'millisToIso',
          desc: 'takes epoch milliseconds and returns the canonical ISO-8601 UTC string',
          cases: [
            { args: [0], expect: '1970-01-01T00:00:00.000Z' },
            { args: [86400000], expect: '1970-01-02T00:00:00.000Z' },
            { args: [1704067200000], expect: '2024-01-01T00:00:00.000Z' },
          ],
          sol: "export function millisToIso(ms) {\n  return new Date(ms).toISOString();\n}",
          nudge: "Go from the number back to a Date object, then ask the Date for its canonical UTC text.",
          hint: 'Wrap the number in a Date, then toISOString.',
          why: 'new Date(ms) stores the number as-is, and toISOString renders it in the one canonical UTC format. This is the inverse of Date.parse; chaining the two is a lossless round trip.',
        },
        {
          slug: 'seconds-to-iso', fn: 'secondsToIso',
          desc: 'takes epoch SECONDS (as used by JWTs and many APIs) and returns the canonical ISO-8601 UTC string',
          cases: [
            { args: [0], expect: '1970-01-01T00:00:00.000Z' },
            { args: [1704067200], expect: '2024-01-01T00:00:00.000Z' },
            { args: [946684800], expect: '2000-01-01T00:00:00.000Z' },
          ],
          sol: "export function secondsToIso(seconds) {\n  return new Date(seconds * 1000).toISOString();\n}",
          nudge: "Check the unit: JWT-style timestamps count seconds, but Date counts milliseconds.",
          hint: 'JavaScript Dates want milliseconds — multiply by 1000 first.',
          why: 'JavaScript Dates always count milliseconds, while Unix tooling usually counts seconds. The ×1000 conversion at the boundary is tiny but critical: forgetting it lands you in January 1970, and applying it twice overflows into a far-future date.',
        },
        {
          slug: 'iso-to-seconds', fn: 'isoToSeconds',
          desc: 'takes an ISO-8601 UTC string and returns whole epoch seconds (floor any sub-second part)',
          cases: [
            { args: ['2000-01-01T00:00:00Z'], expect: 946684800 },
            { args: ['1970-01-01T00:00:30Z'], expect: 30 },
            { args: ['2024-01-01T00:00:00.500Z'], expect: 1704067200 },
          ],
          sol: "export function isoToSeconds(iso) {\n  return Math.floor(Date.parse(iso) / 1000);\n}",
          nudge: "Two steps: get milliseconds, then convert units without keeping a fraction.",
          hint: 'Parse to millis, divide by 1000, floor.',
          why: 'Dividing epoch millis by 1000 gives seconds, but a .500Z timestamp would produce a fraction — Math.floor truncates toward the start of the second, which is the convention Unix timestamps use. Without the floor you would hand an API a non-integer timestamp.',
        },
        {
          slug: 'canonical-instant', fn: 'canonicalInstant',
          desc: 'takes any valid ISO-8601 string (with Z or a +HH:MM offset) and returns the canonical UTC form produced by toISOString',
          cases: [
            { args: ['2024-01-01T00:00:00Z'], expect: '2024-01-01T00:00:00.000Z' },
            { args: ['2024-01-01T05:00:00+05:00'], expect: '2024-01-01T00:00:00.000Z' },
            { args: ['2024-06-15T08:30:00.000Z'], expect: '2024-06-15T08:30:00.000Z' },
          ],
          sol: "export function canonicalInstant(iso) {\n  return new Date(Date.parse(iso)).toISOString();\n}",
          nudge: "Different spellings of one instant become the same text once you go through a Date.",
          hint: 'Parse, then re-serialize with toISOString.',
          why: 'Parsing collapses every equivalent spelling — missing milliseconds, explicit offsets — down to one epoch number, and toISOString prints that number one way. The second case shows why this matters: 05:00 at +05:00 offset IS midnight UTC, and canonicalizing makes equal instants compare equal as strings.',
        },
        {
          slug: 'is-valid-instant', fn: 'isValidInstant',
          desc: 'returns `true` when the string parses to a real instant and `false` when `Date.parse` yields NaN',
          cases: [
            { args: ['2024-03-10T12:00:00Z'], expect: true },
            { args: ['not a date'], expect: false },
            { args: ['2024-13-01T00:00:00Z'], expect: false },
          ],
          sol: "export function isValidInstant(s) {\n  return !Number.isNaN(Date.parse(s));\n}",
          nudge: "An unparseable string does not throw; it gives back a special number. Test for that number.",
          hint: 'Date.parse returns NaN for garbage — check with Number.isNaN.',
          why: 'Date.parse signals failure with NaN rather than throwing, so Number.isNaN is the detector. Month 13 fails the ISO grammar outright. Beware the limits of this check, though: a syntactically valid but impossible day like 2024-02-30 can roll over to March instead of failing — strict calendar validation needs explicit range checks.',
        },
        {
          slug: 'seconds-since', fn: 'secondsSince',
          desc: 'takes an earlier ISO instant and an injected `nowIso`, and returns the whole seconds elapsed between them (args: iso, nowIso)',
          cases: [
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T12:00:45Z'], expect: 45 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T13:30:00Z'], expect: 5400 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T12:00:00Z'], expect: 0 },
          ],
          sol: "export function secondsSince(iso, nowIso) {\n  return Math.floor((Date.parse(nowIso) - Date.parse(iso)) / 1000);\n}",
          nudge: "Do not read the real clock: nowIso is the current time. Parse both strings and compare them.",
          hint: 'Subtract the two parsed values; the difference is already in ms.',
          why: 'Elapsed time is a subtraction of two epoch numbers — no calendar logic required. The key design choice is that now arrives as a parameter: the function is pure, so a test can pin both instants and the answer never changes between runs or machines.',
        },
        {
          slug: 'utc-parts', fn: 'utcParts',
          desc: 'returns `{ year, month, day, hour, minute, second }` for an ISO instant, with `month` 1-12 (human style), using ONLY UTC getters',
          cases: [
            { args: ['2024-03-10T12:34:56Z'], expect: { year: 2024, month: 3, day: 10, hour: 12, minute: 34, second: 56 } },
            { args: ['1999-12-31T23:59:59Z'], expect: { year: 1999, month: 12, day: 31, hour: 23, minute: 59, second: 59 } },
            { args: ['2024-03-10T01:30:00+05:00'], expect: { year: 2024, month: 3, day: 9, hour: 20, minute: 30, second: 0 }, label: 'offset input lands on the previous UTC day' },
            { args: ['2025-01-01T00:00:00Z'], expect: { year: 2025, month: 1, day: 1, hour: 0, minute: 0, second: 0 }, label: 'January is month 1' },
          ],
          sol: code`
            export function utcParts(iso) {
              const d = new Date(iso);
              return {
                year: d.getUTCFullYear(),
                month: d.getUTCMonth() + 1,
                day: d.getUTCDate(),
                hour: d.getUTCHours(),
                minute: d.getUTCMinutes(),
                second: d.getUTCSeconds(),
              };
            }
          `,
          nudge: "Build the Date once and read each field with a UTC getter, never a local one.",
          hint: 'getUTCFullYear / getUTCMonth / getUTCDate / getUTCHours / getUTCMinutes / getUTCSeconds — and getUTCMonth is 0-based.',
          why: 'The UTC getter family reads the instant without consulting the machine timezone, which is what keeps results identical everywhere. getUTCMonth is 0-based (March is 2), so the +1 converts to the 1-12 numbering humans and databases use — the single most common off-by-one in date code.',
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
          skills: ['timestamps', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'partition-timestamps',
      title: 'Triage an untrusted timestamp column',
      prompt: code`
        An import job receives a column of timestamps from a CSV-to-JSON converter, and some cells are garbage.
        Export \`partitionTimestamps(values)\` returning \`{ instants, rejected }\`:
        - A value is usable when it is a **number** (epoch ms) or a **string** that \`Date.parse\` understands, AND it produces a real Date
          (\`1e20\` ms is past the representable range, so it is NOT usable).
        - \`instants\`: the canonical ISO strings (\`toISOString\` form) of the usable values, in their ORIGINAL order, duplicates kept.
        - \`rejected\`: the indexes of every unusable value (booleans, \`null\`, unparseable or empty strings, out-of-range numbers), ascending.
      `,
      fn: 'partitionTimestamps',
      cases: [
        {
          args: [['2024-01-01T05:00:00+05:00', 1704067200000, 'yesterday']],
          expect: { instants: ['2024-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z'], rejected: [2] },
        },
        { args: [[null, '', 86400000, true]], expect: { instants: ['1970-01-02T00:00:00.000Z'], rejected: [0, 1, 3] } },
        { args: [[1e20, '2024-02-29T12:00:00Z']], expect: { instants: ['2024-02-29T12:00:00.000Z'], rejected: [0] } },
        { args: [[]], expect: { instants: [], rejected: [] } },
      ],
      difficulty: 2,
      skills: ['timestamps', 'crud-validation'],
      reviewOf: 'dates-formatting/timestamps/epoch-and-iso/normalize-timestamps',
      starter: 'export function partitionTimestamps(values) {\n  // decide per value: number or string -> epoch ms; anything else is rejected\n}\n',
      solution: code`
        export function partitionTimestamps(values) {
          const instants = [];
          const rejected = [];
          values.forEach((v, i) => {
            const ms = typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) : NaN;
            const d = new Date(ms);
            if (Number.isNaN(d.getTime())) rejected.push(i);
            else instants.push(d.toISOString());
          });
          return { instants, rejected };
        }
      `,
      hints: [
        'Gate on typeof first — new Date(true) and new Date(null) quietly produce real dates near 1970.',
        'After converting, check the Date itself: getTime() is NaN for unparseable strings AND for numbers outside the representable range.',
        'Never call toISOString on an invalid Date — it throws a RangeError. Test validity before formatting.',
      ],
      explanation:
        'Unlike the normalize challenge, this input is untrusted, so the job is to classify rather than assume. The typeof gate matters because the Date constructor coerces: true becomes 1 ms and null becomes 0 ms, both "valid" and both wrong. Checking getTime() for NaN after construction catches unparseable strings and out-of-range numbers in one test, and it has to happen BEFORE toISOString, which throws a RangeError on invalid dates. Keeping original order and duplicates (and reporting indexes) lets the import job point at the exact bad rows.',
    }),
    fnEx({
      slug: 'normalize-timestamps',
      title: 'Challenge: normalize a mixed timestamp list',
      prompt: code`
        Export \`normalizeTimestamps(values)\`. \`values\` is an array mixing epoch-millis numbers and valid ISO-8601 strings (Z or offset form).
        Return a NEW array of canonical ISO strings (\`toISOString\` form), sorted ascending by instant, with duplicate instants removed
        (two entries that represent the same instant count as duplicates even if spelled differently).
      `,
      fn: 'normalizeTimestamps',
      cases: [
        { args: [['2024-01-02T00:00:00Z', 1704067200000, '2024-01-01T05:00:00+05:00']], expect: ['2024-01-01T00:00:00.000Z', '2024-01-02T00:00:00.000Z'] },
        { args: [[0, '1970-01-01T00:00:00.000Z', 86400000]], expect: ['1970-01-01T00:00:00.000Z', '1970-01-02T00:00:00.000Z'] },
        { args: [[]], expect: [] },
      ],
      difficulty: 3,
      skills: ['timestamps'],
      starter: 'export function normalizeTimestamps(values) {\n  // numbers are epoch ms; strings are ISO — convert, dedupe, sort\n}\n',
      solution: code`
        export function normalizeTimestamps(values) {
          const millis = values.map((v) => (typeof v === 'number' ? v : Date.parse(v)));
          const unique = [...new Set(millis)];
          unique.sort((a, b) => a - b);
          return unique.map((ms) => new Date(ms).toISOString());
        }
      `,
      hints: [
        'Convert everything to one representation (epoch ms) before comparing.',
        'A Set of numbers dedupes instants; sort numerically with (a, b) => a - b.',
        'Map the sorted numbers back through toISOString at the very end.',
      ],
      explanation:
        'The trick is to normalize FIRST: once everything is epoch millis, equality and ordering are plain number operations, so a Set dedupes and a numeric comparator sorts. Deduping or sorting the raw strings would fail — the +05:00 spelling and the Z spelling of the same instant are different strings. Converting back to ISO only at the output edge is a pattern worth keeping: numbers inside, strings at the boundary.',
    }),
  ]
);

// ---------- Lesson: comparing instants ----------

const comparingLesson = lesson(
  'comparing-instants',
  'Comparing instants',
  `
## Compare numbers, not Dates

Two \`Date\` objects are never \`===\` to each other, even when they hold the same instant — they are distinct objects. The reliable way to compare instants is to compare their **epoch numbers**:

\`\`\`js
const a = Date.parse('2024-03-10T12:00:00Z');
const b = Date.parse('2024-03-10T14:00:00Z');
a < b            // true  — plain number comparison
b - a            // 7200000 — the gap in ms (2 hours)
a === Date.parse('2024-03-10T07:00:00-05:00') // true — same instant!
\`\`\`

Line by line: both strings parse to numbers, so \`<\` orders them and subtraction measures the gap. The last line is the important one — \`07:00\` at offset \`-05:00\` *is* \`12:00Z\`, and after parsing, equal instants are equal numbers.

Sorting records works the same way: parse inside the comparator, subtract, and \`Array.prototype.sort\` does the rest. Prefer returning a **new** sorted array (\`[...rows].sort(...)\`) so you do not surprise other code holding the original.

### Common mistakes

- \`d1 === d2\` on Date objects compares identity, not time. Use \`d1.getTime() === d2.getTime()\` or compare \`Date.parse\` results.
- Comparing ISO **strings** lexicographically only works when both are in the identical canonical UTC format. The moment an offset form like \`+05:00\` appears, string order lies. Parse first.
- For time windows, prefer **half-open** intervals \`[start, end)\` — membership is \`start <= t && t < end\` — so adjacent windows never double-count their boundary.
`,
  [
    quiz({
      slug: 'quiz-date-equality',
      prompt: 'const a = new Date(0); const b = new Date(0); What does `a === b` evaluate to?',
      options: ['false', 'true', 'TypeError', 'NaN'],
      answer: 0,
      skills: ['timestamps'],
      explanation:
        'a and b are two distinct objects, and === on objects compares identity, not contents. They wrap the same instant, but they are not the same object. Compare a.getTime() === b.getTime() (numbers) to ask "same instant?".',
    }),
    outputEx({
      slug: 'output-compare',
      code: code`
        const a = Date.parse('2024-03-10T12:00:00Z');
        const b = Date.parse('2024-03-10T09:00:00-05:00');
        console.log(a < b);
        console.log(b - a);
      `,
      skills: ['timestamps'],
      hints: ['Convert 09:00 at offset -05:00 into UTC first: add 5 hours.'],
      explanation:
        '09:00 at offset -05:00 means "9 AM in a zone five hours behind UTC", which is 14:00Z. So b is two hours after a: a < b is true and b - a is 7,200,000 ms. Parsing reduced both spellings to comparable numbers.',
    }),
    ...variants(
      [
        {
          slug: 'is-before', fn: 'isBefore',
          desc: 'returns `true` when instant `aIso` is strictly before instant `bIso` (args: aIso, bIso)',
          cases: [
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T12:00:01Z'], expect: true },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T12:00:00.000Z'], expect: false },
            { args: ['2024-06-01T00:00:00Z', '2024-05-31T23:59:59Z'], expect: false },
          ],
          sol: "export function isBefore(aIso, bIso) {\n  return Date.parse(aIso) < Date.parse(bIso);\n}",
          nudge: "Comparing the ISO strings breaks when offsets differ; compare the instants as numbers.",
          hint: 'Parse both and use <.',
          why: 'Once parsed, "before" is simply the < operator on numbers. The second case shows why strictness matters: an instant is not before itself, so equal instants (even spelled with and without milliseconds) return false.',
        },
        {
          slug: 'is-same-instant', fn: 'isSameInstant',
          desc: 'returns `true` when two ISO strings denote the same instant, even with different spellings or offsets (args: aIso, bIso)',
          cases: [
            { args: ['2024-01-01T00:00:00Z', '2024-01-01T05:00:00+05:00'], expect: true },
            { args: ['2024-01-01T00:00:00Z', '2024-01-01T00:00:00.000Z'], expect: true },
            { args: ['2024-01-01T00:00:00Z', '2024-01-01T00:00:01Z'], expect: false },
          ],
          sol: "export function isSameInstant(aIso, bIso) {\n  return Date.parse(aIso) === Date.parse(bIso);\n}",
          nudge: "'10:00Z' and '12:00+02:00' are different text for the same moment. Compare what they mean, not how they are written.",
          hint: 'Equal instants parse to equal epoch numbers.',
          why: 'String comparison would call the first two pairs different, but both sides parse to identical epoch millis. This is the core reason to normalize to numbers before comparing: the many legal spellings of one instant all collapse to one value.',
        },
        {
          slug: 'earliest', fn: 'earliest',
          desc: 'takes a non-empty array of ISO strings and returns the EARLIEST instant in canonical toISOString form',
          cases: [
            { args: [['2024-03-10T12:00:00Z', '2024-01-01T00:00:00Z', '2024-02-15T08:00:00Z']], expect: '2024-01-01T00:00:00.000Z' },
            { args: [['2024-06-15T08:30:00Z']], expect: '2024-06-15T08:30:00.000Z' },
            { args: [['2024-03-10T12:00:00Z', '2024-03-10T06:59:00-05:00']], expect: '2024-03-10T11:59:00.000Z' },
          ],
          sol: "export function earliest(isoList) {\n  const min = Math.min(...isoList.map(Date.parse));\n  return new Date(min).toISOString();\n}",
          nudge: "Comparing as numbers is reliable; comparing strings is not when offsets vary. Convert, pick, convert back.",
          hint: 'Map to epoch ms, Math.min, convert back.',
          why: 'Math.min over the parsed values finds the smallest epoch number — the earliest instant — regardless of input order or spelling. Returning the canonical form (rather than the original string) gives callers a predictable format; the third case returns a string that appears in neither input spelling.',
        },
        {
          slug: 'latest', fn: 'latest',
          desc: 'takes a non-empty array of ISO strings and returns the LATEST instant in canonical toISOString form',
          cases: [
            { args: [['2024-03-10T12:00:00Z', '2024-12-31T23:00:00Z', '2024-02-15T08:00:00Z']], expect: '2024-12-31T23:00:00.000Z' },
            { args: [['1999-01-01T00:00:00Z']], expect: '1999-01-01T00:00:00.000Z' },
            { args: [['2024-03-10T12:00:00Z', '2024-03-10T18:00:00+05:00']], expect: '2024-03-10T13:00:00.000Z' },
          ],
          sol: "export function latest(isoList) {\n  const max = Math.max(...isoList.map(Date.parse));\n  return new Date(max).toISOString();\n}",
          hint: 'Same shape as earliest, with Math.max.',
          why: 'The mirror of earliest: Math.max picks the largest epoch value. The offset case is the trap — 18:00+05:00 is only 13:00Z, which IS later than 12:00Z but much earlier than the string "18:00" suggests. Numbers do not fall for it.',
        },
        {
          slug: 'sort-by-created', reviewOf: 'dates-formatting/timestamps/comparing-instants/latest-per-user', fn: 'sortByCreatedAt',
          desc: 'takes an array of `{ id, createdAt }` rows (createdAt is ISO) and returns a NEW array sorted ascending by instant, preserving each row object unchanged',
          cases: [
            {
              args: [[{ id: 1, createdAt: '2024-03-10T12:00:00Z' }, { id: 2, createdAt: '2024-01-01T00:00:00Z' }, { id: 3, createdAt: '2024-02-15T08:00:00Z' }]],
              expect: [{ id: 2, createdAt: '2024-01-01T00:00:00Z' }, { id: 3, createdAt: '2024-02-15T08:00:00Z' }, { id: 1, createdAt: '2024-03-10T12:00:00Z' }],
            },
            { args: [[]], expect: [] },
            {
              args: [[{ id: 1, createdAt: '2024-03-10T12:00:00Z' }, { id: 2, createdAt: '2024-03-10T08:00:00-05:00' }]],
              expect: [{ id: 1, createdAt: '2024-03-10T12:00:00Z' }, { id: 2, createdAt: '2024-03-10T08:00:00-05:00' }]
            },
          ],
          sol: code`
            export function sortByCreatedAt(rows) {
              return [...rows].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
            }
          `,
          nudge: "sort mutates and compares strings by default; you need a copy and a numeric comparator.",
          hint: 'Copy with [...rows], then sort with a comparator that subtracts parsed timestamps.',
          why: 'Subtracting parsed timestamps inside the comparator gives sort exactly the negative/zero/positive signal it needs. The spread copy matters because sort mutates in place — returning a new array keeps callers holding the original list safe. The last case is subtle: 08:00-05:00 is 13:00Z, so the rows are already in order even though the strings suggest otherwise.',
        },
        {
          slug: 'clamp-instant', fn: 'clampInstant',
          desc: 'clamps an instant into the inclusive window `[minIso, maxIso]` and returns the canonical ISO result (args: iso, minIso, maxIso)',
          cases: [
            { args: ['2024-03-05T00:00:00Z', '2024-03-01T00:00:00Z', '2024-03-31T00:00:00Z'], expect: '2024-03-05T00:00:00.000Z' },
            { args: ['2024-02-15T00:00:00Z', '2024-03-01T00:00:00Z', '2024-03-31T00:00:00Z'], expect: '2024-03-01T00:00:00.000Z' },
            { args: ['2024-04-15T00:00:00Z', '2024-03-01T00:00:00Z', '2024-03-31T00:00:00Z'], expect: '2024-03-31T00:00:00.000Z' },
          ],
          sol: code`
            export function clampInstant(iso, minIso, maxIso) {
              const t = Date.parse(iso);
              const lo = Date.parse(minIso);
              const hi = Date.parse(maxIso);
              return new Date(Math.min(Math.max(t, lo), hi)).toISOString();
            }
          `,
          nudge: "Clamping a number into a range is max and min; work in epoch ms and serialise at the end.",
          hint: 'Math.max against the lower bound, then Math.min against the upper.',
          why: 'Clamping is the max-then-min sandwich on epoch numbers: raise anything below the floor, lower anything above the ceiling, pass everything else through. It is how you keep user-supplied report ranges inside the data you actually have.',
        },
        {
          slug: 'is-between', fn: 'isBetween',
          desc: 'returns `true` when `iso` is in the HALF-OPEN window `[startIso, endIso)` — start inclusive, end exclusive (args: iso, startIso, endIso)',
          cases: [
            { args: ['2024-03-10T11:00:00Z', '2024-03-10T10:00:00Z', '2024-03-10T12:00:00Z'], expect: true },
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T10:00:00Z', '2024-03-10T12:00:00Z'], expect: true },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T10:00:00Z', '2024-03-10T12:00:00Z'], expect: false },
            { args: ['2024-03-10T09:59:59Z', '2024-03-10T10:00:00Z', '2024-03-10T12:00:00Z'], expect: false },
          ],
          sol: code`
            export function isBetween(iso, startIso, endIso) {
              const t = Date.parse(iso);
              return t >= Date.parse(startIso) && t < Date.parse(endIso);
            }
          `,
          nudge: "Half-open means the start counts and the end does not. Work out what an instant equal to endIso should return.",
          hint: 'start <= t && t < end — note which comparison is strict.',
          why: 'Half-open windows use >= on the start and < on the end, so an instant exactly at the boundary belongs to exactly one adjacent window. With inclusive ends, midnight would be counted by both "today" and "tomorrow" — the classic double-count bug in reports.',
        },
        {
          slug: 'minutes-apart', fn: 'minutesApart',
          desc: 'returns the absolute whole-minute distance between two instants, in either order (args: aIso, bIso)',
          cases: [
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T13:30:00Z'], expect: 90 },
            { args: ['2024-03-11T12:00:00Z', '2024-03-10T12:00:00Z'], expect: 1440 },
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T12:00:00.000Z'], expect: 0 },
          ],
          sol: code`
            export function minutesApart(aIso, bIso) {
              return Math.abs(Date.parse(aIso) - Date.parse(bIso)) / 60000;
            }
          `,
          nudge: "Either order must give the same answer, so drop the sign before converting to minutes.",
          hint: 'Subtract, Math.abs, divide by 60000.',
          why: 'Math.abs makes the distance symmetric so argument order cannot flip the sign, and dividing by 60,000 converts ms to minutes. The 1440 case is a useful landmark to memorize: one day is 1440 minutes.',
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
          skills: ['timestamps', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          starter: `export function ${p.fn}(/* ... */) {\n  // compare epoch numbers, not Date objects\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'latest-per-user',
      title: 'Challenge: latest event per user',
      prompt: code`
        Export \`latestPerUser(events)\`. \`events\` is an array of \`{ user, at }\` where \`at\` is a valid ISO instant (Z or offset form).
        Return an object mapping each user to the canonical ISO string (toISOString form) of their LATEST event.
        Do not mutate the input array or its objects. An empty array returns \`{}\`.
      `,
      difficulty: 3,
      skills: ['timestamps'],
      starter: code`
        export function latestPerUser(events) {
          // build { user: canonicalIso } keeping only each user's latest instant
        }
      `,
      solution: code`
        export function latestPerUser(events) {
          const out = {};
          for (const { user, at } of events) {
            const ms = Date.parse(at);
            if (!(user in out) || ms > Date.parse(out[user])) {
              out[user] = new Date(ms).toISOString();
            }
          }
          return out;
        }
      `,
      tests: [
        {
          name: 'keeps the latest instant per user without mutating input',
          code: "assert.equal(typeof mod.latestPerUser, 'function', 'export a function named latestPerUser'); const events = [{ user: 'alice', at: '2024-03-10T12:00:00Z' }, { user: 'bob', at: '2024-03-11T08:00:00Z' }, { user: 'alice', at: '2024-03-12T09:30:00Z' }, { user: 'bob', at: '2024-03-01T00:00:00Z' }]; const before = structuredClone(events); assert.deepStrictEqual(mod.latestPerUser(events), { alice: '2024-03-12T09:30:00.000Z', bob: '2024-03-11T08:00:00.000Z' }); assert.deepStrictEqual(events, before);",
        },
        {
          name: 'normalizes offset spellings to canonical UTC',
          code: "assert.deepStrictEqual(mod.latestPerUser([{ user: 'carol', at: '2024-03-10T07:00:00-05:00' }]), { carol: '2024-03-10T12:00:00.000Z' });",
        },
        {
          name: 'offset spelling can still be the latest instant',
          code: "assert.deepStrictEqual(mod.latestPerUser([{ user: 'dan', at: '2024-03-10T13:00:00Z' }, { user: 'dan', at: '2024-03-10T19:00:00+05:00' }]), { dan: '2024-03-10T14:00:00.000Z' });",
        },
        {
          name: 'empty input gives empty object',
          code: 'assert.deepStrictEqual(mod.latestPerUser([]), {});',
        },
      ],
      hints: [
        'Accumulate into an object; for each event decide: first time seeing the user, or newer than what is stored?',
        'Compare with Date.parse on both sides — the stored value is canonical ISO, which parses fine.',
        'Store new Date(ms).toISOString() so offset spellings normalize on the way in.',
      ],
      explanation:
        'This is a fold: one pass, keeping a running "best so far" per key. Comparing parsed numbers (not strings) is what makes the +05:00 case work — 19:00+05:00 is 14:00Z, later than 13:00Z even though "13" < "19" lexicographically is also true here; the reverse trap appears when offsets differ. Normalizing to canonical ISO at storage time means the output format is uniform no matter how the inputs were spelled.',
    }),
  ]
);

export default module_('timestamps', 'Timestamps & ISO-8601', [epochIsoLesson, comparingLesson]);
