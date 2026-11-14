import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// Short reference lessons (wave 15, A-13): dates and regex basics stay here as optional extras; the electives
// dates-formatting (22) and regex-text (17) own the depth. They live in the practice-lab module, so nothing in
// them is core.

// ---------- Lesson: dates ----------

const datesLesson = lesson(
  'dates',
  'Reference: Dates Without Tears',
  `
> **Optional reference.** Nothing here is required for this course. The dates elective (course 22) teaches zone-aware dates with \`Intl\` in depth.

## Dates, deterministically

A \`Date\` is a wrapper around one number: milliseconds since 1970-01-01T00:00:00Z (the *epoch*). For predictable code — and testable code — construct dates from **fixed ISO strings with a Z** (UTC) and read them with **UTC getters**:

\`\`\`js
const d = new Date('2024-03-15T00:00:00Z');
d.getTime();          // 1710460800000 — ms since epoch
d.getUTCFullYear();   // 2024
d.getUTCMonth();      // 2   ← MARCH! months are 0-indexed
d.getUTCDate();       // 15  — day of month
d.getUTCDay();        // 5   — day of week (0 = Sunday)
d.toISOString();      // '2024-03-15T00:00:00.000Z'
\`\`\`

Line by line: the \`Z\` suffix pins the string to UTC, so the same code gives the same answers on every machine in every timezone. \`getUTCMonth\` returning 2 for March is the most famous Date trap — months run 0-11 while days of the month run 1-31. \`getUTCDay\` is the *weekday* (0-6 from Sunday), a different thing from \`getUTCDate\`.

Date math works through milliseconds:

\`\`\`js
const MS_PER_DAY = 86400000;  // 24 * 60 * 60 * 1000
const diffDays = Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
const later = new Date(d.getTime() + 7 * MS_PER_DAY);   // a week later
later.toISOString().slice(0, 10);                        // 'YYYY-MM-DD'
\`\`\`

### Common mistakes

- \`Date.now()\` or \`new Date()\` in logic you want to test — inject the "current" date as a parameter instead.
- Local getters (\`getMonth\`, \`getDate\`) on UTC data — answers change with the machine's timezone.
- Forgetting months are 0-indexed when constructing from parts.
`,
  [
    quiz({
      slug: 'quiz-month-index',
      prompt: "What does `new Date('2024-12-25T00:00:00Z').getUTCMonth()` return?",
      options: ['`12`', '`11`', "`'December'`", '`25`'],
      answer: 1,
      explanation:
        'Months are 0-indexed: January is 0, December is 11. Days of the month are 1-indexed. This asymmetry causes endless off-by-one bugs — any time you convert a month to a name or a label, the 0-index must be accounted for.',
    }),
    quiz({
      slug: 'quiz-date-now-tests',
      skills: ['timestamps'],
      prompt: 'Why should `dueInDays(task)` take a `nowIso` parameter instead of calling `Date.now()` inside?',
      options: [
        '`Date.now()` is slow enough to make the tests time out',
        'Real-clock code changes every run; an injected "now" is repeatable',
        '`Date.now()` only works in browsers, so a Node test runner throws on it',
        'Parameters are always faster than calling a function',
      ],
      answer: 1,
      explanation:
        'A hidden clock read is a hidden input: the same arguments produce different results tomorrow, so tests flake and bugs can’t be replayed. Passing "now" in makes the function a pure calculation — the caller (and the test) controls time. This is dependency injection in its smallest form.',
    }),
    quiz({
      slug: 'quiz-invalid-date',
      prompt: "What does `new Date('not a date')` produce?",
      difficulty: 2,
      options: [
        'It throws a TypeError at the point where the date is created',
        '`null`',
        'An "Invalid Date" whose `getTime()` is `NaN`; no throw',
        'The current date and time, used as a fallback for bad input',
      ],
      answer: 2,
      explanation:
        'Unparseable input yields a real Date object in a broken state: every getter returns NaN and `toISOString()` is what finally throws. Because construction fails *silently*, boundary code should check `Number.isNaN(d.getTime())` right after parsing untrusted date strings.',
    }),
    outputEx({
      slug: 'output-date-math',
      skills: ['date-math'],
      difficulty: 2,
      code: code`
        const MS_PER_DAY = 86400000;
        const start = new Date('2024-01-01T00:00:00Z');
        const end = new Date('2024-01-15T00:00:00Z');
        console.log(end.getTime() - start.getTime());
        console.log((end.getTime() - start.getTime()) / MS_PER_DAY);
        const next = new Date(start.getTime() + 2 * MS_PER_DAY);
        console.log(next.toISOString().slice(0, 10));
      `,
      hints: ['86400000 ms per day; toISOString().slice(0, 10) yields YYYY-MM-DD.'],
      explanation:
        '14 days apart is 14 × 86400000 = 1209600000 ms, dividing back gives 14. Adding 2 days of milliseconds to Jan 1 lands on Jan 3, and slicing the first 10 chars of the ISO string is the standard way to format YYYY-MM-DD.',
    }),
    ...variants(
      [
        {
          slug: 'format-ymd',
          skills: ['timestamps'],
          fn: 'formatYMD',
          desc: "takes an ISO datetime string and returns just the UTC calendar date as `'YYYY-MM-DD'`, e.g. `'2024-03-05T14:30:00Z'` → `'2024-03-05'`",
          cases: [
            { args: ['2024-03-05T14:30:00Z'], expect: '2024-03-05' },
            { args: ['2024-12-25T00:00:00Z'], expect: '2024-12-25' },
          ],
          sol: "export function formatYMD(iso) {\n  return new Date(iso).toISOString().slice(0, 10);\n}",
          hint: 'toISOString() always starts with YYYY-MM-DD — slice it.',
          why: '`toISOString()` is normalized and zero-padded by spec, so slicing its first 10 characters is the most reliable YYYY-MM-DD formatter — no manual padding of single-digit months, no locale surprises from `toLocaleDateString`.',
        },
        {
          slug: 'days-between',
          skills: ['date-math'],
          fn: 'daysBetween',
          desc: 'takes two ISO date strings and returns the whole number of days from the first to the second (positive when the second is later). Use getTime() and 86400000 ms per day with Math.round',
          cases: [
            { args: ['2024-01-01T00:00:00Z', '2024-01-15T00:00:00Z'], expect: 14 },
            { args: ['2024-01-15T00:00:00Z', '2024-01-01T00:00:00Z'], expect: -14 },
            { args: ['2024-02-28T00:00:00Z', '2024-03-01T00:00:00Z'], expect: 2 },
            { args: ['2024-05-05T00:00:00Z', '2024-05-05T00:00:00Z'], expect: 0 },
          ],
          sol: code`
            const MS_PER_DAY = 86400000;

            export function daysBetween(fromIso, toIso) {
              const from = new Date(fromIso).getTime();
              const to = new Date(toIso).getTime();
              return Math.round((to - from) / MS_PER_DAY);
            }
          `,
          hint: 'Subtract the getTime() values, divide by 86400000, Math.round.',
          why: 'All date differences reduce to millisecond subtraction. The leap-year test (2024-02-28 → 03-01 is 2 days, because Feb 29 exists) passes with zero special-casing — the epoch milliseconds already encode the calendar. Math.round guards against daylight-saving-length days when inputs aren’t pure UTC.',
        },
        {
          slug: 'add-days',
          skills: ['date-math'],
          fn: 'addDays',
          desc: "takes an ISO date string and a day count (possibly negative) and returns the resulting UTC date as `'YYYY-MM-DD'`, e.g. `('2024-01-30T00:00:00Z', 3)` → `'2024-02-02'`",
          cases: [
            { args: ['2024-01-30T00:00:00Z', 3], expect: '2024-02-02' },
            { args: ['2024-03-01T00:00:00Z', -1], expect: '2024-02-29' },
            { args: ['2024-12-30T00:00:00Z', 5], expect: '2025-01-04' },
          ],
          sol: code`
            const MS_PER_DAY = 86400000;

            export function addDays(iso, days) {
              const t = new Date(iso).getTime() + days * MS_PER_DAY;
              return new Date(t).toISOString().slice(0, 10);
            }
          `,
          hint: 'getTime() + days * 86400000, wrap in new Date, format with toISOString().slice(0, 10).',
          why: 'Adding at the millisecond level delegates every hard calendar question — month ends, leap days (note 2024-03-01 minus a day is Feb 29), year rollovers — to the Date engine. Hand-incrementing the day-of-month field is how the classic "Jan 32nd" bugs are born.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'age-in-days',
      reviewOf: 'errors-modules/practice-lab/dates/due-status-challenge',
      skills: ['date-math'],
      title: 'Age of a record',
      prompt:
        "Export `ageInDays(createdIso, nowIso)` returning how many whole days old a record is — `Math.floor` of the millisecond difference divided by 86400000. A record created 36 hours ago is 1 day old.",
      fn: 'ageInDays',
      cases: [
        { args: ['2024-03-10T00:00:00Z', '2024-03-15T00:00:00Z'], expect: 5 },
        { args: ['2024-03-14T12:00:00Z', '2024-03-16T00:00:00Z'], expect: 1 },
        { args: ['2024-03-15T00:00:00Z', '2024-03-15T23:00:00Z'], expect: 0 },
      ],
      starter: 'export function ageInDays(createdIso, nowIso) {\n  // your code here\n}\n',
      solution: code`
        const MS_PER_DAY = 86400000;

        export function ageInDays(createdIso, nowIso) {
          const diff = new Date(nowIso).getTime() - new Date(createdIso).getTime();
          return Math.floor(diff / MS_PER_DAY);
        }
      `,
      hints: ['Same subtraction as daysBetween, but Math.floor — partial days don’t count toward age.'],
      explanation:
        'The rounding mode is the design decision: `floor` means "completed days only", so 36 hours is 1 day and 23 hours is 0 — matching how people read "N days old". `round` would call 36 hours "2 days". Pick floor/round/ceil deliberately per use case; they differ on every partial day.',
    }),
    codeEx({
      slug: 'due-status-challenge',
      skills: ['date-math'],
      title: 'Challenge: due-date status',
      prompt: code`
        Export \`dueStatus(dueIso, nowIso)\` comparing a task's due date to an injected "now" (both full ISO strings with Z). Compute the whole-day difference (due minus now, via getTime and 86400000, Math.round) and return:
        - \`'overdue'\` when the difference is negative
        - \`'due-today'\` when it is 0
        - \`'due-soon'\` when it is 1 to 3 days
        - \`'ok'\` for anything later
      `,
      difficulty: 3,
      starter: 'export function dueStatus(dueIso, nowIso) {\n  // your code here\n}\n',
      solution: code`
        const MS_PER_DAY = 86400000;

        export function dueStatus(dueIso, nowIso) {
          const diffDays = Math.round(
            (new Date(dueIso).getTime() - new Date(nowIso).getTime()) / MS_PER_DAY
          );
          if (diffDays < 0) return 'overdue';
          if (diffDays === 0) return 'due-today';
          if (diffDays <= 3) return 'due-soon';
          return 'ok';
        }
      `,
      tests: [
        { name: 'exports dueStatus', code: "assert.equal(typeof mod.dueStatus, 'function', 'export dueStatus');" },
        { name: 'overdue', code: "assert.equal(mod.dueStatus('2024-03-10T00:00:00Z', '2024-03-15T00:00:00Z'), 'overdue');" },
        { name: 'due today', code: "assert.equal(mod.dueStatus('2024-03-15T00:00:00Z', '2024-03-15T00:00:00Z'), 'due-today');" },
        { name: 'due soon boundaries', code: "assert.equal(mod.dueStatus('2024-03-16T00:00:00Z', '2024-03-15T00:00:00Z'), 'due-soon'); assert.equal(mod.dueStatus('2024-03-18T00:00:00Z', '2024-03-15T00:00:00Z'), 'due-soon');" },
        { name: 'ok at 4+ days', code: "assert.equal(mod.dueStatus('2024-03-19T00:00:00Z', '2024-03-15T00:00:00Z'), 'ok');" },
        { name: 'works across a month boundary', code: "assert.equal(mod.dueStatus('2024-04-01T00:00:00Z', '2024-03-30T00:00:00Z'), 'due-soon');" },
      ],
      hints: [
        'First compute diffDays exactly like daysBetween; then it is a pure classification problem.',
        'Order the branches from most negative to most positive — each check can then be a simple threshold.',
        'The 3/4 day boundary: 3 is still due-soon, 4 is ok.',
      ],
      explanation:
        'Injecting `nowIso` is what makes a time-dependent feature testable: the tests freeze "now" at a chosen instant and every boundary can be pinned exactly. The function decomposes into the two skills of this lesson — millisecond subtraction for the difference, then an ordered threshold ladder for classification. In the real app, only the outermost caller touches the actual clock: `dueStatus(task.due, new Date().toISOString())`.',
    }),
  ]
);

// ---------- Lesson: regex-basics ----------

const regexLesson = lesson(
  'regex-basics',
  'Reference: Regex test, match, replace',
  `
> **Optional reference.** Nothing here is required for this course. The regex elective (course 17) goes further.

## Pattern matching, minimally

A regular expression describes a text pattern. You need a small, honest subset:

\`\`\`js
/\\d/.test('abc123')        // true  — is there a digit anywhere?
/^\\d+$/.test('123')        // true  — ONLY digits, start (^) to end ($)
'a1b22'.match(/\\d+/g)      // ['1', '22']  — all digit runs (g = global)
'a1b2'.replace(/\\d/g, '#') // 'a#b#'
'post-123'.match(/(\\d+)$/) // the (capture group) grabs '123'
\`\`\`

The pieces used above: \`\\d\` is any digit, \`+\` means "one or more of the previous thing", \`^\` and \`$\` anchor the pattern to the start/end of the string, \`g\` makes match/replace find **all** occurrences instead of the first, and parentheses **capture** part of the match for extraction.

### Worked example: extracting an id

\`\`\`js
function idFromSlug(slug) {          // 'post-123' → 123
  const m = slug.match(/(\\d+)$/);   // digits at the END
  return m ? Number(m[1]) : null;   // m[1] = first capture group
}
\`\`\`

Line by line: \`match\` returns \`null\` when nothing matches — always handle it. On success, \`m[0]\` is the whole match and \`m[1]\` is the first parenthesized group. \`Number(...)\` converts the captured text.

Also useful: \`[a-z]\` character ranges, \`\\s\` whitespace, \`.\` any character, \`?\` optional.

### Common mistakes

- Forgetting \`^...$\` anchors: \`/\\d+/.test('abc1')\` is true — it asks "contains", not "is".
- Forgetting the \`g\` flag on \`replace\`, which then replaces only the first occurrence.
- Not handling \`match\` returning \`null\`.
`,
  [
    quiz({
      slug: 'quiz-anchors',
      skills: ['regex-basics'],
      prompt: 'Why does `/\\d+/.test("item42")` return `true`, and how do you make a pattern that only accepts ALL-digit strings?',
      options: [
        'It is a bug: `test` always checks the whole string',
        'Unanchored patterns match anywhere; use `/^\\d+$/`',
        'Add the `g` flag so the pattern has to cover every character',
        'Use `.match` instead of `.test`, which only checks the start',
      ],
      answer: 1,
      explanation:
        'A regex scans for its pattern *anywhere* unless told otherwise — "item42" contains the digit run "42", so the unanchored test passes. `^` pins the match to the start and `$` to the end, leaving no room for other characters. Forgotten anchors are the top validation-regex bug.',
    }),
    quiz({
      slug: 'quiz-match-null',
      prompt: "What does `'hello'.match(/\\d+/)` return?",
      options: [
        '`[]`, an empty array of matches',
        '`null`, so reading `[0]` throws',
        '`[\'\']`',
        '`false`',
      ],
      answer: 1,
      explanation:
        '`match` returns `null` on no match, not an empty array — so `s.match(re)[0]` is a TypeError waiting for the first non-matching input. Either check the result first or use optional chaining: `s.match(re)?.[0]`.',
    }),
    quiz({
      slug: 'quiz-global-flag',
      skills: ['regex-basics'],
      prompt: "What is the difference between `'a1b2'.replace(/\\d/, '#')` and `'a1b2'.replace(/\\d/g, '#')`?",
      options: [
        'No difference: replace always replaces every match',
        'Without `g`, only the first match is replaced: \'a#b2\'',
        'The `g` flag makes the pattern case-insensitive as well as global',
        'Without `g`, replace throws when there are several matches',
      ],
      answer: 1,
      explanation:
        "`replace` with a non-global regex stops after one substitution — a notorious silent bug since the code works perfectly on single-occurrence test data. The `g` flag means 'all occurrences'. (For plain strings, `replaceAll` is the modern alternative.)",
    }),
    outputEx({
      slug: 'output-capture-group',
      skills: ['regex-basics'],
      difficulty: 2,
      code: code`
        const m = 'order-2024-0042'.match(/order-(\\d{4})-(\\d+)/);
        console.log(m[0]);
        console.log(m[1]);
        console.log(m[2]);
        console.log(Number(m[2]));
      `,
      hints: ['m[0] is the entire match; m[1] and m[2] are the parenthesized groups in order. \\d{4} is exactly four digits.'],
      explanation:
        'The full match occupies index 0, then each capture group in left-to-right order: the four-digit year "2024", then the digit run "0042". `Number("0042")` strips the leading zeros → 42. Capture groups are how regex goes from "does it match" to "pull the pieces out".',
    }),
    ...variants(
      [
        {
          slug: 'is-digits-only',
          skills: ['regex-basics'],
          fn: 'isDigitsOnly',
          desc: 'returns `true` when the string is non-empty and consists ONLY of digits',
          cases: [
            { args: ['123'], expect: true },
            { args: ['12a3'], expect: false },
            { args: [''], expect: false },
            { args: ['007'], expect: true },
          ],
          sol: 'export function isDigitsOnly(s) {\n  return /^\\d+$/.test(s);\n}',
          hint: 'Anchor both ends and use + (one or more) so the empty string fails.',
          why: 'The three pieces each earn their place: `^`/`$` forbid any non-digit sneaking in at the edges, and `+` (rather than `*`) requires at least one digit, rejecting the empty string. This is the pattern for ids arriving as URL path segments.',
        },
        {
          slug: 'id-from-slug',
          reviewOf: 'errors-modules/practice-lab/regex-basics/parse-route-challenge',
          skills: ['regex-basics'],
          fn: 'idFromSlug',
          desc: "extracts the trailing numeric id from a slug as a NUMBER: `'post-123'` → `123`. Return `null` when the slug does not end in digits",
          cases: [
            { args: ['post-123'], expect: 123 },
            { args: ['user-7'], expect: 7 },
            { args: ['about'], expect: null },
            { args: ['v2-intro'], expect: null },
          ],
          sol: code`
            export function idFromSlug(slug) {
              const m = slug.match(/(\\d+)$/);
              return m ? Number(m[1]) : null;
            }
          `,
          hint: 'Capture (\\d+) anchored to the end with $; convert m[1] with Number.',
          why: "The `$` anchor is what rejects 'v2-intro' — it has digits, but not at the end. Capture + convert + null-on-miss is the complete extraction idiom: routing layers pull entity ids out of URLs exactly this way.",
        },
        {
          slug: 'normalize-spaces',
          skills: ['regex-basics'],
          fn: 'normalizeSpaces',
          desc: "collapses every run of whitespace to a single space and trims the ends: `'  a   b  '` → `'a b'`",
          cases: [
            { args: ['  a   b  '], expect: 'a b' },
            { args: ['one two'], expect: 'one two' },
            { args: ['tabs\tand\nnewlines'], expect: 'tabs and newlines' },
          ],
          sol: "export function normalizeSpaces(s) {\n  return s.replace(/\\s+/g, ' ').trim();\n}",
          hint: '\\s+ matches a run of ANY whitespace (spaces, tabs, newlines); replace with one space, then trim.',
          why: '`\\s` covers tabs and newlines too — which `replaceAll(\"  \", \" \")` never could, and `+` collapses a whole run in one replacement. Cleaning pasted user input before storage is the canonical use.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'redact-emails',
      skills: ['regex-basics'],
      title: 'Redact every email',
      prompt:
        "Export `redactEmails(text)` replacing every email-looking token (pattern `/[^\\s@]+@[^\\s@]+\\.[^\\s@]+/g`) with `'[email]'`.",
      fn: 'redactEmails',
      cases: [
        { args: ['contact ada@x.io or grace@navy.mil now'], expect: 'contact [email] or [email] now' },
        { args: ['no emails here'], expect: 'no emails here' },
      ],
      difficulty: 2,
      starter: 'export function redactEmails(text) {\n  // your code here\n}\n',
      solution: "export function redactEmails(text) {\n  return text.replace(/[^\\s@]+@[^\\s@]+\\.[^\\s@]+/g, '[email]');\n}",
      hints: ['Reuse the loose email pattern from isEmailish — minus the anchors, plus the g flag.'],
      explanation:
        'The same pattern serves validation and redaction with two adjustments: anchors come OFF (we are hunting inside text now, not checking a whole string) and `g` goes ON (all occurrences). Knowing when a pattern needs anchors is half of practical regex.',
    }),
    codeEx({
      slug: 'parse-route-challenge',
      skills: ['regex-basics'],
      title: 'Challenge: parse a route',
      prompt: code`
        Export \`parseRoute(path)\` for URL paths shaped like \`'/posts/123'\` or \`'/users/7/comments'\`. Match with the pattern \`/^\\/([a-z]+)\\/(\\d+)(?:\\/([a-z]+))?$/\` (or equivalent) and return:
        - \`{ resource, id, sub }\` — resource as string, id as NUMBER, sub as string or \`null\` when the third segment is absent
        - \`null\` when the path does not match at all
        E.g. \`'/posts/123'\` → \`{ resource: 'posts', id: 123, sub: null }\`; \`'/users/7/comments'\` → \`{ resource: 'users', id: 7, sub: 'comments' }\`.
      `,
      difficulty: 3,
      starter: 'export function parseRoute(path) {\n  // your code here\n}\n',
      solution: code`
        export function parseRoute(path) {
          const m = path.match(/^\\/([a-z]+)\\/(\\d+)(?:\\/([a-z]+))?$/);
          if (!m) return null;
          return {
            resource: m[1],
            id: Number(m[2]),
            sub: m[3] ?? null,
          };
        }
      `,
      tests: [
        { name: 'exports parseRoute', code: "assert.equal(typeof mod.parseRoute, 'function', 'export parseRoute');" },
        { name: 'two segments', code: "assert.deepStrictEqual(mod.parseRoute('/posts/123'), { resource: 'posts', id: 123, sub: null });" },
        { name: 'three segments', code: "assert.deepStrictEqual(mod.parseRoute('/users/7/comments'), { resource: 'users', id: 7, sub: 'comments' });" },
        { name: 'no match → null', code: "assert.equal(mod.parseRoute('/posts'), null); assert.equal(mod.parseRoute('posts/123'), null); assert.equal(mod.parseRoute('/posts/abc'), null);" },
        { name: 'id is a number', code: "assert.strictEqual(mod.parseRoute('/posts/042').id, 42);" },
      ],
      hints: [
        'Slashes inside the pattern must be escaped: \\/ . The (?: ... )? wrapper makes the whole third segment optional without capturing the slash.',
        'When the optional group did not participate, its capture is undefined — convert to null with ?? null.',
        'Convert the id capture with Number().',
      ],
      explanation:
        'This is a toy version of what every web router does: one anchored pattern both *validates* the path shape and *extracts* its parts. The two regex features doing the heavy lifting: `(?: ... )` groups without capturing (so the optional slash doesn’t pollute the captures), and `?` makes that whole group optional — with an unparticipating group yielding `undefined`, normalized to `null` at the boundary. Anchors reject partial matches like `\'posts/123\'` missing its leading slash.',
    }),
  ]
);

export { datesLesson, regexLesson };
