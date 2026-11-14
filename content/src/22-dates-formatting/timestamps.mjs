import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, reviewEx, variants, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';

// Wave 15 rewrite (c13b): one lesson on instants. Every item injects its instants; nothing reads the real clock or
// the machine's time zone, so the course grades the same under any TZ.

const epochIsoLesson = lesson(
  'epoch-and-iso',
  'Instants: epoch milliseconds and ISO-8601 with Z',
  `
## An instant is one number

An **instant** is a single point on the world's timeline: when a row was created, when a payment cleared, when a meeting starts. It is the same moment for everyone, wherever they are. JavaScript gives an instant two exact spellings:

- **Epoch milliseconds**: the number of milliseconds since \`1970-01-01T00:00:00Z\`. This is what a \`Date\` stores inside.
- **ISO-8601 in UTC**: \`'2024-03-10T12:00:00.000Z'\`. The \`Z\` means UTC: no offset.

\`\`\`js
const ms = Date.parse('2024-01-01T00:00:00Z'); // 1704067200000
new Date(ms).toISOString();                    // '2024-01-01T00:00:00.000Z'
Date.parse('2024-01-01T05:00:00+05:00') === ms; // true: the same instant, spelled with an offset
\`\`\`

\`toISOString()\` always prints the **canonical** form: four-digit year, milliseconds, \`Z\`. Two spellings of one instant parse to the same number and print to the same string.

## Store UTC, convert for display

The rule for CRUD apps: **store instants as UTC** (an ISO string ending in \`Z\`, or epoch ms; \`timestamptz\` in Postgres) and convert to the user's zone **only when you show them** (the next module). A row stored as \`'3/10/2024, 7:00:00 AM'\` has lost its zone: you can no longer tell which instant it was, sort it, or show it to someone in Tokyo.

## Compare numbers, not strings or Date objects

\`\`\`js
const a = Date.parse('2024-03-10T12:00:00Z');
const b = Date.parse('2024-03-10T09:00:00-05:00'); // 14:00Z
a < b;     // true
b - a;     // 7200000 (two hours)
new Date(0) === new Date(0); // false: two different objects
\`\`\`

Canonical UTC strings happen to sort in time order, but one \`-05:00\` spelling breaks string order. Parse first, then compare and subtract numbers. To sort, copy first (\`[...rows].sort(...)\`): \`sort\` changes the array in place.

## A string without Z or an offset is a trap

| Input | How \`Date.parse\` reads it |
|---|---|
| \`'2024-03-10T09:00:00Z'\` | UTC: the same everywhere |
| \`'2024-03-10T09:00:00-05:00'\` | the given offset: the same everywhere |
| \`'2024-03-10T09:00:00'\` | the **machine's local zone**: differs between your laptop and the server |
| \`'2024-03-10'\` | UTC midnight (a date-only string; the calendar module explains why that is its own trap) |

So every instant that crosses a boundary (an API body, a CSV import, a query parameter) must carry \`Z\` or an offset. Reject or fix strings that don't.

### Common mistakes

- Storing \`toLocaleString()\` output, or any formatted string, in the database.
- Comparing formatted strings, or Date objects with \`===\`.
- Seconds vs milliseconds: JWT \`exp\` and many APIs count **seconds**. Multiply by 1000 at the boundary.
- Calling \`Date.now()\` deep inside logic. Pass \`now\` in, so a test can pin it.
- Trusting \`Date.parse\` to validate: \`'2024-02-30T00:00:00Z'\` silently rolls over to March 1.
`,
  [
    quiz({
      slug: 'quiz-epoch-zero',
      prompt: "What number does `Date.parse('1970-01-01T00:00:00Z')` return?",
      options: ['0', '1', 'NaN', '86400000'],
      answer: 0,
      skills: ['timestamps'],
      explanation:
        'The Unix epoch IS 1970-01-01T00:00:00Z, so zero milliseconds have passed since it. Every epoch value is an offset from exactly this instant; earlier instants are negative numbers.',
    }),
    quiz({
      slug: 'quiz-no-offset-parse',
      prompt: "Which of these strings can parse to a **different instant** on a server in Frankfurt than on a laptop in Los Angeles?",
      options: [
        "`'2024-03-10T09:00:00'`",
        "`'2024-03-10T09:00:00Z'`",
        "`'2024-03-10T09:00:00+01:00'`",
        "`'2024-03-10T08:00:00.000Z'`",
      ],
      answer: 0,
      skills: ['timestamps'],
      explanation:
        'A date-time with neither Z nor an offset is read in the machine\'s local zone, so Frankfurt and Los Angeles get instants nine hours apart. The other three carry their offset (Z is offset zero), so every machine parses them to the same number. This is why instants that cross a boundary must carry Z or an offset.',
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
        'Date.parse gives the epoch milliseconds for New Year 2024 UTC. Wrapping that number in a Date and calling toISOString reproduces the instant in canonical form, with .000 milliseconds even though the input had none. 86400000 ms is exactly one day, so the third line is January 2nd, 1970.',
    }),
    outputEx({
      slug: 'output-compare',
      code: code`
        const a = Date.parse('2024-03-10T12:00:00Z');
        const b = Date.parse('2024-03-10T09:00:00-05:00');
        console.log(a < b);
        console.log(b - a);
        console.log('2024-03-10T12:00:00Z' < '2024-03-10T09:00:00-05:00');
      `,
      difficulty: 2,
      skills: ['timestamps'],
      hints: ['Convert 09:00 at offset -05:00 into UTC first: add 5 hours.'],
      explanation:
        '09:00 at offset -05:00 is 14:00Z, so b is two hours after a: `a < b` is true and `b - a` is 7,200,000 ms. The string comparison says the opposite: "1" sorts after "0" in the hour digits, so the strings claim a is later. Parsing reduced both spellings to comparable numbers; comparing the strings lied.',
    }),
    ...variants(
      [
        {
          slug: 'iso-to-millis', fn: 'isoToMillis',
          desc: 'takes an ISO-8601 string with `Z` or an offset and returns its epoch milliseconds as a number',
          cases: [
            { args: ['1970-01-01T00:00:00Z'], expect: 0 },
            { args: ['1970-01-02T00:00:00Z'], expect: 86400000 },
            { args: ['2024-01-01T05:00:00+05:00'], expect: 1704067200000 },
          ],
          sol: "export function isoToMillis(iso) {\n  return Date.parse(iso);\n}",
          hints: ['Date.parse does exactly this.', 'The offset is part of the string, so the parse never consults the machine zone.'],
          why: 'Date.parse converts an ISO-8601 string to epoch milliseconds in one call. Because the inputs carry Z or an offset, the result is the same on every machine; the third case shows that 05:00 at +05:00 is midnight UTC.',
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
          hints: ['JavaScript Dates count milliseconds.', 'Multiply by 1000, wrap in a Date, then toISOString.'],
          why: 'JavaScript Dates always count milliseconds, while Unix tooling usually counts seconds. Forgetting the ×1000 lands you in January 1970; applying it twice overflows into a far-future date.',
        },
        {
          slug: 'canonical-instant', fn: 'canonicalInstant',
          desc: 'takes any valid ISO-8601 string (with `Z` or a `+HH:MM` offset) and returns the canonical UTC form produced by `toISOString`',
          cases: [
            { args: ['2024-01-01T00:00:00Z'], expect: '2024-01-01T00:00:00.000Z' },
            { args: ['2024-01-01T05:00:00+05:00'], expect: '2024-01-01T00:00:00.000Z' },
            { args: ['2024-06-15T08:30:00-04:00'], expect: '2024-06-15T12:30:00.000Z' },
          ],
          sol: "export function canonicalInstant(iso) {\n  return new Date(Date.parse(iso)).toISOString();\n}",
          hints: ['Parse to a number first.', 'Then re-serialize with toISOString.'],
          why: 'Parsing collapses every equivalent spelling (missing milliseconds, explicit offsets) to one epoch number, and toISOString prints that number one way. Canonicalizing on the way in is what makes equal instants equal strings in storage.',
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
          hints: ['Date.parse returns NaN for garbage instead of throwing.', 'Check with Number.isNaN.'],
          why: 'Date.parse signals failure with NaN rather than throwing, so Number.isNaN is the detector. Month 13 fails the ISO grammar outright. A syntactically valid but impossible day like 2024-02-30 rolls over instead of failing, so strict calendar validation needs its own checks.',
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
          skills: ['timestamps'],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: p.hints,
          explanation: p.why,
        })
    ),
    pureFnEx({
      slug: 'sort-by-created',
      title: 'Sort rows by createdAt',
      prompt: code`
        Export \`sortByCreatedAt(rows)\`. Each row is \`{ id, createdAt }\`, where \`createdAt\` is an ISO instant with \`Z\` or an offset.
        Return a **new** array sorted from oldest to newest instant, with each row object unchanged. Do not modify the input array.
      `,
      fn: 'sortByCreatedAt',
      cases: [
        {
          args: [[{ id: 1, createdAt: '2024-03-10T12:00:00Z' }, { id: 2, createdAt: '2024-01-01T00:00:00Z' }, { id: 3, createdAt: '2024-02-15T08:00:00Z' }]],
          expect: [{ id: 2, createdAt: '2024-01-01T00:00:00Z' }, { id: 3, createdAt: '2024-02-15T08:00:00Z' }, { id: 1, createdAt: '2024-03-10T12:00:00Z' }],
        },
        { args: [[]], expect: [] },
        {
          args: [[{ id: 1, createdAt: '2024-03-10T13:00:00Z' }, { id: 2, createdAt: '2024-03-10T14:00:00+05:00' }]],
          expect: [{ id: 2, createdAt: '2024-03-10T14:00:00+05:00' }, { id: 1, createdAt: '2024-03-10T13:00:00Z' }],
        },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['timestamps'],
      starter: 'export function sortByCreatedAt(rows) {\n  // your code here\n}\n',
      solution: code`
        export function sortByCreatedAt(rows) {
          return [...rows].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
        }
      `,
      hints: [
        'sort changes the array it is called on, and the test freezes the input.',
        'Copy with [...rows] first, then sort with a comparator.',
        'The comparator subtracts parsed instants: Date.parse(a.createdAt) - Date.parse(b.createdAt).',
      ],
      explanation:
        'Subtracting parsed instants gives sort the negative, zero or positive signal it needs. The spread copy matters because sort works in place: the test freezes the input, so sorting it directly throws. The third case is the trap: 14:00+05:00 is 09:00Z, four hours before row 1, while a string comparison ("14" after "13") would put it last.',
    }),
    fnEx({
      slug: 'partition-timestamps',
      title: 'Triage an untrusted timestamp column',
      prompt: code`
        An import job receives a column of timestamps from a CSV-to-JSON converter, and some cells are garbage.
        Export \`partitionTimestamps(values)\` returning \`{ instants, rejected }\`:
        - A value is usable when it is a **number** (epoch ms) or a **string** that carries \`Z\` or a \`±HH:MM\` offset and that \`Date.parse\` understands, AND it produces a real Date
          (\`1e20\` ms is past the representable range, so it is NOT usable).
        - A string without \`Z\` or an offset (\`'2024-01-01T09:00:00'\`) is **rejected**: it would parse differently on another machine.
        - \`instants\`: the canonical ISO strings (\`toISOString\` form) of the usable values, in their ORIGINAL order, duplicates kept.
        - \`rejected\`: the indexes of every unusable value (booleans, \`null\`, strings without a zone, unparseable or empty strings, out-of-range numbers), ascending.
      `,
      fn: 'partitionTimestamps',
      cases: [
        {
          args: [['2024-01-01T05:00:00+05:00', 1704067200000, 'yesterday']],
          expect: { instants: ['2024-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z'], rejected: [2] },
        },
        { args: [[null, '', 86400000, true]], expect: { instants: ['1970-01-02T00:00:00.000Z'], rejected: [0, 1, 3] } },
        { args: [[1e20, '2024-02-29T12:00:00Z']], expect: { instants: ['2024-02-29T12:00:00.000Z'], rejected: [0] } },
        { args: [['2024-01-01T09:00:00', '2024-01-01T09:00:00-08:00']], expect: { instants: ['2024-01-01T17:00:00.000Z'], rejected: [0] } },
        { args: [[]], expect: { instants: [], rejected: [] } },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['timestamps', 'crud-validation'],
      reviewOf: 'dates-formatting/timestamps/epoch-and-iso/normalize-timestamps',
      starter: 'export function partitionTimestamps(values) {\n  // your code here\n}\n',
      solution: code`
        const HAS_ZONE = /(?:Z|[+-]\\d{2}:\\d{2})$/;

        export function partitionTimestamps(values) {
          const instants = [];
          const rejected = [];
          values.forEach((v, i) => {
            let ms = NaN;
            if (typeof v === 'number') ms = v;
            else if (typeof v === 'string' && HAS_ZONE.test(v)) ms = Date.parse(v);
            const d = new Date(ms);
            if (Number.isNaN(d.getTime())) rejected.push(i);
            else instants.push(d.toISOString());
          });
          return { instants, rejected };
        }
      `,
      hints: [
        'Gate on typeof first: new Date(true) and new Date(null) quietly produce real dates near 1970.',
        'A string needs Z or ±HH:MM at its end before you parse it; an anchored regex such as /(?:Z|[+-]\\d{2}:\\d{2})$/ checks that.',
        'After converting, check the Date itself: getTime() is NaN for unparseable strings and for numbers outside the representable range. Never call toISOString on an invalid Date: it throws.',
      ],
      explanation:
        'The input is untrusted, so the job is to classify rather than assume. The typeof gate matters because the Date constructor coerces: true becomes 1 ms and null becomes 0 ms. The zone check rejects strings that would parse to a different instant on another machine. Checking getTime() for NaN catches unparseable strings and out-of-range numbers in one test, and it has to happen before toISOString, which throws a RangeError on invalid dates.',
    }),
    reviewEx({
      slug: 'review-comment-timestamps',
      title: 'Review: timestamps on comments',
      tier: 'core',
      skills: ['timestamps'],
      code: code`
        export async function createComment(db, userId, body, now = new Date()) {
          const row = { userId, body, createdAt: now.toLocaleString() };
          await db.insert('comments', row);
          return row;
        }

        export function newestFirst(comments) {
          return [...comments].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        }

        export function isEdited(comment) {
          return Date.parse(comment.updatedAt) > Date.parse(comment.createdAt);
        }

        export function since(comments, fromIso) {
          const from = Date.parse(fromIso.slice(0, 19));
          return comments.filter((c) => Date.parse(c.createdAt) >= from);
        }
      `,
      issues: [
        { match: 'now.toLocaleString()', category: 'bug', note: 'Stores a display string in the machine\'s zone and locale ("3/10/2024, 7:00:00 AM"). The instant is lost: store `now.toISOString()` and format only when showing it.' },
        { match: 'a.createdAt < b.createdAt', category: 'bug', note: 'Compares formatted strings: "10/2/2024" sorts before "9/30/2024". Compare `Date.parse` numbers (and only once `createdAt` is canonical ISO).' },
        { match: 'fromIso.slice(0, 19)', category: 'bug', note: 'Cutting the string to 19 characters drops the `Z` (or offset), so `Date.parse` reads it in the server\'s local zone. Parse the full string.' },
      ],
      explanation: '`isEdited` is fine once both fields are ISO instants: it compares parsed numbers. Every planted bug is the same mistake in a different place: a string that lost its zone.',
    }),
    writtenEx({
      slug: 'explain-store-utc',
      title: 'Explain: store instants in UTC',
      tier: 'core',
      difficulty: 2,
      skills: ['timestamps'],
      prompt: 'In 2–3 sentences, explain how a CRUD app should store an instant such as `createdAt`, how it should compare two of them, and why storing a local or formatted string goes wrong.',
      solution:
        'Store the instant in UTC: an ISO string ending in Z (or epoch ms, timestamptz in Postgres), and convert to the user\'s zone only when displaying it. Compare instants as parsed numbers. A local or formatted string has lost its offset, so it reads differently on another server or for another user, and it cannot be sorted or compared reliably.',
      rubric: [
        { id: 'store-utc', label: 'Says to store UTC (ISO with Z, epoch ms or timestamptz) and convert only for display.' },
        { id: 'compare-numbers', label: 'Says to compare parsed numbers, not strings or Date objects.' },
        { id: 'why', label: 'Explains the why: a local or formatted string loses its offset, so it breaks across servers, users and sorting.' },
      ],
      hints: ['What does a row saying "3/10/2024, 7:00 AM" fail to tell a server in another zone?'],
      explanation: 'Storage holds the instant; the view decides how to show it. Keeping those two jobs apart is what makes the same row correct for a user in New York, a user in Tokyo and the server in between.',
    }),
    pureFnEx({
      slug: 'normalize-timestamps',
      title: 'Challenge: normalize a mixed timestamp list',
      prompt: code`
        Export \`normalizeTimestamps(values)\`. \`values\` is an array mixing epoch-millis numbers and valid ISO-8601 strings (Z or offset form).
        Return a NEW array of canonical ISO strings (\`toISOString\` form), sorted ascending by instant, with duplicate instants removed
        (two entries that represent the same instant count as duplicates even if spelled differently). Do not modify the input.
      `,
      fn: 'normalizeTimestamps',
      cases: [
        { args: [['2024-01-02T00:00:00Z', 1704067200000, '2024-01-01T05:00:00+05:00']], expect: ['2024-01-01T00:00:00.000Z', '2024-01-02T00:00:00.000Z'] },
        { args: [[0, '1970-01-01T00:00:00.000Z', 86400000]], expect: ['1970-01-01T00:00:00.000Z', '1970-01-02T00:00:00.000Z'] },
        { args: [[]], expect: [] },
      ],
      difficulty: 3,
      skills: ['timestamps'],
      starter: 'export function normalizeTimestamps(values) {\n  // your code here\n}\n',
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
        'Normalize first: once everything is epoch milliseconds, equality and ordering are plain number operations, so a Set dedupes and a numeric comparator sorts. Deduping or sorting the raw strings would fail, because the +05:00 spelling and the Z spelling of the same instant are different strings. Numbers inside, strings at the boundary.',
    }),
  ]
);

export default module_('timestamps', 'Instants: Store UTC, Compare Numbers', [epochIsoLesson]);
