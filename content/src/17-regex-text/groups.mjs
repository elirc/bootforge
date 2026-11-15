import { lesson, module_, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson 1: capture-groups ----------

const captureLesson = lesson(
  'capture-groups',
  'Capture Groups & Alternation',
  `
## Parentheses capture what matched

Parentheses do two jobs at once. They **group** a sub-pattern, so a quantifier or an alternation applies to the whole thing, and they **capture** the exact text that sub-pattern matched. With \`str.match(re)\` (no \`g\` flag) you get an array-like result: index 0 holds the whole match, index 1 the first group's text, index 2 the second group's, and so on. When nothing matches, \`match\` returns \`null\` — not an empty array.

### Worked example

~~~js
const m = 'order #4521 shipped'.match(/#(\\d+) (\\w+)/);
console.log(m[0]); // '#4521 shipped'
console.log(m[1]); // '4521'
console.log(m[2]); // 'shipped'
console.log('no order here'.match(/#(\\d+)/)); // null
~~~

Line one matches \`#\` followed by digits and a word: the engine finds \`#4521 shipped\`. \`m[0]\` is always the full match including the \`#\`. \`m[1]\` is only what the first parentheses captured — the digits, without the \`#\` — which is exactly why groups exist: they let you *extract a part* of the match. \`m[2]\` is the second group. The last line shows the trap: on failure \`match\` gives \`null\`, so reading \`m[1]\` without a guard throws.

Alternation \`|\` picks one of several branches, and a group limits its reach: \`/^(cat|dog)s?$/\` matches \`cat\`, \`cats\`, \`dog\`, \`dogs\`. When you need grouping but not the captured text, use a **non-capturing group** \`(?:...)\` — it keeps group numbers tidy.

### Common mistakes

- Forgetting the \`null\` check before indexing into the result of \`match\`.
- Miscounting groups: they are numbered by *opening* parentheses, left to right.
- Writing \`/cat|dogs?/\` and expecting the \`?\` to apply to both branches — without a group, alternation has the lowest precedence.
`,
  [
    quiz({
      slug: 'quiz-match-indexing',
      prompt: "const m = 'ab-123'.match(/(\\w+)-(\\d+)/); — what is m[1]?",
      options: ["'ab' — the text the first group captured", "'ab-123' — the whole match", "'123' — the last group", 'undefined — capture groups need the g flag'],
      answer: 0,
      hints: ['Index 0 is the whole match; the groups start at index 1.'],
      explanation:
        "match without the g flag returns the full match at index 0 and each capture group's text after it, numbered by opening parenthesis. So m[0] is 'ab-123', m[1] is 'ab' (captured by (\\w+)), and m[2] is '123'. The g flag changes the shape entirely — it returns only full matches — which is a later lesson.",
      skills: ['capture-groups', 'regex-basics'],
    }),
    quiz({
      slug: 'quiz-noncapturing',
      prompt: 'What is the point of a non-capturing group (?:...) compared to (...)?',
      options: [
        'It groups for quantifiers/alternation but does not produce a numbered capture',
        'It matches faster because the engine skips over that part of the text entirely',
        'It makes the group optional',
        'It turns the group case-insensitive',
      ],
      answer: 0,
      hints: ['Both group; only one shows up in the match result.'],
      explanation:
        'Both forms group a sub-pattern so quantifiers and alternation apply to all of it. The difference is bookkeeping: (?:...) does not capture, so it gets no number and no slot in the match result. Use it when you only need grouping — your remaining group numbers stay meaningful.',
      skills: ['capture-groups', 'regex-basics'],
    }),
    outputEx({
      slug: 'output-group-indexing',
      code: code`
        const m = 'v2.10.3'.match(/(\\d+)\\.(\\d+)\\.(\\d+)/);
        console.log(m[0]);
        console.log(m[1]);
        console.log(m[3]);
        console.log('no version'.match(/(\\d+)/));
      `,
      hints: ['m[0] is the whole match; groups count from 1. What does match return when it fails?'],
      explanation:
        "The pattern finds '2.10.3' inside 'v2.10.3' — the 'v' is not part of the match, so m[0] is '2.10.3'. Groups are numbered by opening parenthesis: m[1] is '2' and m[3] is '3'. The final line prints null because match returns null (not an empty array) when the pattern matches nothing.",
      skills: ['capture-groups', 'regex-basics'],
    }),
    ...variants(
      [
        {
          slug: 'split-version',
          reviewOf: 'regex-text/groups-captures/capture-groups/swap-name',
          title: 'Parse a version string',
          prompt:
            'Export `splitVersion(s)`. For a string of the exact shape "X.Y.Z" (each part all digits), return `{ major, minor, patch }` as numbers. Return null for anything else.',
          fn: 'splitVersion',
          starter: 'export function splitVersion(s) {\n  // anchor the pattern, capture three digit groups, convert with Number()\n}\n',
          solution: code`
            export function splitVersion(s) {
              const m = s.match(/^(\\d+)\\.(\\d+)\\.(\\d+)$/);
              if (!m) return null;
              return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
            }
          `,
          cases: [
            { args: ['1.2.3'], expect: { major: 1, minor: 2, patch: 3 } },
            { args: ['10.0.1'], expect: { major: 10, minor: 0, patch: 1 } },
            { args: ['1.2'], expect: null },
            { args: ['1.2.3.4'], expect: null },
          ],
          nudge: "Capture each part separately, and remember a dot must be escaped to mean a literal period.",
          hint: 'Match against /^(\\d+)\\.(\\d+)\\.(\\d+)$/, guard the null, then Number() each group.',
          why: 'The anchors reject strings with missing or extra parts, the escaped dots match literal periods, and each (\\d+) captures one numeric field. Captures are always strings, so Number() does the final conversion — "10" must become the number 10, not stay text.',
          skills: ['capture-groups', 'validation', 'regex-basics'],
        },
        {
          slug: 'get-extension',
          title: 'Extract a file extension',
          prompt:
            'Export `getExtension(name)` that returns the file extension (the letters/digits after the LAST dot) in lowercase, or null when there is no dot-extension.',
          fn: 'getExtension',
          starter: 'export function getExtension(name) {\n  // capture what follows the final dot, anchored at the end\n}\n',
          solution: code`
            export function getExtension(name) {
              const m = name.match(/\\.([A-Za-z0-9]+)$/);
              return m ? m[1].toLowerCase() : null;
            }
          `,
          cases: [
            { args: ['photo.JPG'], expect: 'jpg' },
            { args: ['archive.tar.gz'], expect: 'gz' },
            { args: ['README'], expect: null },
            { args: ['notes.txt'], expect: 'txt' },
          ],
          nudge: "'archive.tar.gz' has two dots; the extension is what follows the last one.",
          hint: 'Anchor with $ so you grab the extension after the LAST dot: /\\.([A-Za-z0-9]+)$/.',
          why: 'Because the pattern is anchored at the end of the string and the class cannot match a dot, the match can only be the final ".ext" — that is how "archive.tar.gz" yields "gz", not "tar.gz". The capture excludes the dot itself, and the ternary turns a failed match into null instead of a crash.',
          skills: ['capture-groups', 'anchors', 'regex-basics'],
        },
        {
          slug: 'first-quoted',
          title: 'Grab the first quoted text',
          prompt:
            'Export `firstQuoted(s)` that returns the text inside the FIRST pair of double quotes, or null when the string has no quoted part. The quoted text may be empty.',
          fn: 'firstQuoted',
          starter: 'export function firstQuoted(s) {\n  // capture zero-or-more non-quote characters between two quotes\n}\n',
          solution: code`
            export function firstQuoted(s) {
              const m = s.match(/"([^"]*)"/);
              return m ? m[1] : null;
            }
          `,
          cases: [
            { args: ['she said "ok"'], expect: 'ok' },
            { args: ['nothing'], expect: null },
            { args: ['a "b" c "d"'], expect: 'b' },
            { args: ['""'], expect: '' },
          ],
          nudge: "Capture what sits between the quotes, and make sure the capture cannot run past the closing quote.",
          hint: 'The class [^"]* means "any run of characters that are not quotes" — it may be empty.',
          why: 'The negated class [^"]* is the standard way to say "everything up to the closing quote": it cannot overshoot past a quote the way .* could. With * instead of +, an empty quoted string "" still matches and captures the empty string — which is different from the null you return when there are no quotes at all.',
          skills: ['capture-groups', 'character-classes', 'regex-basics'],
        },
        {
          slug: 'get-protocol',
          title: 'Alternation: extract a protocol',
          prompt:
            "Export `getProtocol(url)` that returns 'http', 'https', or 'ftp' when `url` starts with that protocol followed by '://', and null otherwise.",
          fn: 'getProtocol',
          starter: "export function getProtocol(url) {\n  // one group with alternation: (https?|ftp)\n}\n",
          solution: code`
            export function getProtocol(url) {
              const m = url.match(/^(https?|ftp):\\/\\//);
              return m ? m[1] : null;
            }
          `,
          cases: [
            { args: ['https://a.com'], expect: 'https' },
            { args: ['http://b.org'], expect: 'http' },
            { args: ['ftp://files.example'], expect: 'ftp' },
            { args: ['mailto:x@y.z'], expect: null },
          ],
          nudge: "Three allowed protocols must sit at the start and be followed by '://'. Capture which one matched.",
          hint: "https? covers both http and https; put the alternation inside parentheses so the ':' applies after either branch.",
          why: "The group (https?|ftp) both limits the alternation — without parentheses, /^https?|ftp:/ would mean something very different — and captures which branch matched, so m[1] is the protocol name. The escaped slashes demand the literal '://', which is why 'mailto:' is rejected.",
          skills: ['capture-groups', 'anchors', 'regex-basics'],
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: p.prompt,
          fn: p.fn,
          difficulty: 2,
          starter: p.starter,
          solution: p.solution,
          cases: p.cases,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
          skills: p.skills,
          reviewOf: p.reviewOf,
        })
    ),
    fnEx({
      slug: 'swap-name',
      title: 'Challenge: reorder with captures',
      prompt:
        'Export `swapName(s)`. When `s` has the exact shape "Last, First" (one word, a comma, optional spaces, one word), return "First Last". For any other input return `s` unchanged.',
      fn: 'swapName',
      difficulty: 3,
      starter: code`
        export function swapName(s) {
          // capture both words; rebuild in the other order; fall back to s
        }
      `,
      solution: code`
        export function swapName(s) {
          const m = s.match(/^(\\w+),\\s*(\\w+)$/);
          if (!m) return s;
          return m[2] + ' ' + m[1];
        }
      `,
      cases: [
        { args: ['Lovelace, Ada'], expect: 'Ada Lovelace' },
        { args: ['Turing,Alan'], expect: 'Alan Turing' },
        { args: ['Madonna'], expect: 'Madonna' },
        { args: ['a, b, c'], expect: 'a, b, c' },
      ],
      hints: [
        'Anchor the whole shape: word, comma, optional whitespace, word.',
        '\\s* after the comma makes the space optional, handling both "a, b" and "a,b".',
        'Build the result from m[2] and m[1]; return s itself when match gives null.',
      ],
      explanation:
        'Captures turn matching into extraction: the same pass that validates the "Last, First" shape also hands you both halves, so the rebuild is pure string concatenation in the opposite order. The anchored pattern is what makes the fallback safe — "a, b, c" fails because \\w+ cannot swallow a comma, so the function returns the input untouched instead of mangling it.',
      skills: ['capture-groups', 'validation', 'regex-basics'],
    }),
  ]
);

// ---------- Lesson 2: named-groups-backrefs ----------

const namedLesson = lesson(
  'named-groups-backrefs',
  'Named Groups & Backreferences',
  `
## Names beat numbers

Numbered groups get fragile as patterns grow — insert one parenthesis and every index shifts. A **named group** \`(?<name>...)\` fixes that: the captured text lands in \`m.groups.name\`, and the name survives edits to the pattern.

A **backreference** is different: it is used *inside* the pattern to demand that the same text appear again. \`\\1\` means "exactly what group 1 captured", and \`\\k<name>\` is the named form.

### Worked example

~~~js
const m = '2024-01-05'.match(/(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})/);
console.log(m.groups.year);  // '2024'
console.log(m.groups.day);   // '05'

console.log(/\\b(\\w+) \\1\\b/.test('the the cat')); // true
console.log(/\\b(\\w+) \\1\\b/.test('the cat'));     // false
~~~

The first match names its three fields, so the reading code says \`groups.year\` instead of the mystery index \`m[1]\`. The doubled-word pattern works in two steps: \`(\\w+)\` captures a word — say \`the\` — and then \`\\1\` requires *that same text* to follow the space. It is not "another word": \`\\1\` matches the captured characters literally, which is why \`the cat\` fails.

A classic use is matching a pair of identical delimiters: \`/(['"]).*?\\1/\` matches text wrapped in either quote style, but only when the closing quote is the *same character* that opened it.

### Common mistakes

- Writing \`m.year\` instead of \`m.groups.year\` — named captures live on the \`groups\` object.
- Thinking \`\\1\` repeats the *pattern*. It repeats the captured *text*. \`/(\\d)\\1/\` matches \`77\`, not \`73\`.
- Using a backreference in a replacement string — replacements use \`$1\`, not \`\\1\` (next module).
`,
  [
    quiz({
      slug: 'quiz-named-access',
      prompt: "const m = '2024-01-05'.match(/(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})/); — how do you read the captured year?",
      options: ['m.groups.year', 'm.year', 'm[0].year', 'm.get("year")'],
      answer: 0,
      hints: ['Named captures are collected on one dedicated property of the match result.'],
      explanation:
        'All named captures live together on the groups property of the match result, so the year is m.groups.year. The numbered slots still exist too (this year is also m[1]), but names keep working even when you add or remove parentheses later — that is their whole point.',
      skills: ['capture-groups', 'regex-basics'],
    }),
    quiz({
      slug: 'quiz-backref-meaning',
      prompt: 'Inside a pattern, what does the backreference \\1 match?',
      options: [
        'The exact text that group 1 captured earlier in this match',
        'Any string that the group 1 pattern could match at that point',
        'The literal characters backslash and 1',
        'The first match found anywhere in the string',
      ],
      answer: 0,
      hints: ['/(\\d)\\1/ matches 77 and 33 — but not 73.'],
      explanation:
        'A backreference repeats captured text, not the pattern. Once (\\d) has captured 7, \\1 can only match another 7 in that same match attempt. This is what makes backreferences good at "same thing again" problems: doubled words, matching open/close quotes, repeated characters.',
      skills: ['capture-groups', 'regex-basics'],
    }),
    outputEx({
      slug: 'output-named-backref',
      code: code`
        const m = '2024-01-05'.match(/(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})/);
        console.log(m.groups.year);
        console.log(m.groups.day);
        console.log(/(\\w+) \\1/.test('go go'));
        console.log(/(\\w+) \\1/.test('go stop'));
      `,
      hints: ['groups holds the named captures; \\1 must re-match the captured text exactly.'],
      explanation:
        "The named groups capture '2024' and '05' — note the day keeps its leading zero because captures are strings. The backreference lines: in 'go go', (\\w+) captures 'go' and \\1 finds the identical text after the space, so the test is true. In 'go stop', no captured word is followed by a copy of itself, so every attempt fails and the result is false.",
      skills: ['capture-groups', 'regex-basics'],
    }),
    ...variants(
      [
        {
          slug: 'parse-date-named',
          reviewOf: 'regex-text/groups-captures/named-groups-backrefs/normalize-date',
          title: 'Parse a date with named groups',
          prompt:
            'Export `parseDate(s)`. For the exact shape "YYYY-MM-DD" return `{ year, month, day }` as numbers (so "01" becomes 1). Return null otherwise. Use named groups.',
          fn: 'parseDate',
          starter: 'export function parseDate(s) {\n  // (?<year>\\d{4}) and friends, anchored; read m.groups\n}\n',
          solution: code`
            export function parseDate(s) {
              const m = s.match(/^(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})$/);
              if (!m) return null;
              return { year: Number(m.groups.year), month: Number(m.groups.month), day: Number(m.groups.day) };
            }
          `,
          cases: [
            { args: ['2024-01-05'], expect: { year: 2024, month: 1, day: 5 } },
            { args: ['1999-12-31'], expect: { year: 1999, month: 12, day: 31 } },
            { args: ['01-05-2024'], expect: null },
            { args: ['2024/01/05'], expect: null },
          ],
          nudge: "Named groups put each capture on match.groups under its name; the values are still strings.",
          hint: 'Anchor the pattern, name all three groups, then Number() each m.groups value.',
          why: 'Named groups document the pattern from the inside: anyone reading m.groups.month knows what it holds without counting parentheses. The anchors reject re-ordered or re-delimited dates, and Number() strips the leading zeros that string captures keep ("01" → 1).',
          skills: ['capture-groups', 'validation', 'regex-basics'],
        },
        {
          slug: 'has-doubled-word',
          title: 'Spot a doubled word',
          prompt:
            'Export `hasDoubledWord(s)` that returns true when some word appears twice in a row (same case), separated by whitespace — like "the the". Partial repeats such as "nono no" must NOT count.',
          fn: 'hasDoubledWord',
          starter: 'export function hasDoubledWord(s) {\n  // capture a word, demand the SAME text again after whitespace\n}\n',
          solution: code`
            export function hasDoubledWord(s) {
              return /\\b(\\w+)\\s+\\1\\b/.test(s);
            }
          `,
          cases: [
            { args: ['the the cat'], expect: true },
            { args: ['the cat'], expect: false },
            { args: ['it is is fine'], expect: true },
            { args: ['nono no'], expect: false },
          ],
          nudge: "Capture a word, then require the same text again after some whitespace. A backreference repeats a capture.",
          hint: 'Pattern shape: \\b(\\w+)\\s+\\1\\b — boundaries on both ends keep partial words out.',
          why: 'The group captures one whole word and \\1 insists the identical text follows the whitespace. The word boundaries are what make "nono no" fail: without the trailing \\b, the "no" inside "nono" could pair with the standalone "no". This doubled-word detector is a real proofreading tool, built from one capture and one backreference.',
          skills: ['capture-groups', 'anchors', 'regex-basics'],
        },
        {
          slug: 'wrapped-in-quotes',
          title: 'Same quote on both ends',
          prompt:
            "Export `wrappedInQuotes(s)` that returns true when `s` starts and ends with the SAME quote character — both double quotes or both single quotes. A lone quote character is not wrapped.",
          fn: 'wrappedInQuotes',
          starter: "export function wrappedInQuotes(s) {\n  // capture the opening quote, backreference it at the end\n}\n",
          solution: code`
            export function wrappedInQuotes(s) {
              return /^(['"]).*\\1$/.test(s);
            }
          `,
          cases: [
            { args: ['"hi"'], expect: true },
            { args: ["'hi'"], expect: true },
            { args: [`"mixed'`], expect: false },
            { args: ['plain'], expect: false },
            { args: ['"'], expect: false },
          ],
          nudge: "Whichever quote opens the string must also close it, so capture the opener and refer back to it.",
          hint: "Capture the first character with (['\"]), let .* span the middle, and end with \\1$.",
          why: "The class (['\"]) accepts either quote style, but the capture pins down which one actually opened the string — the \\1 at the end can only match that same character. A single quote character fails because after the group captures it, .* and \\1 still need to match, and there is nothing left for \\1. This open/close pairing is the canonical backreference pattern.",
          skills: ['capture-groups', 'regex-basics'],
        },
        {
          slug: 'first-doubled-char',
          title: 'First doubled character',
          prompt:
            'Export `firstDoubledChar(s)` that returns the first character that appears twice in a row, or null when no character is immediately repeated.',
          fn: 'firstDoubledChar',
          starter: 'export function firstDoubledChar(s) {\n  // any character, then the same one again\n}\n',
          solution: code`
            export function firstDoubledChar(s) {
              const m = s.match(/(.)\\1/);
              return m ? m[1] : null;
            }
          `,
          cases: [
            { args: ['bookkeeper'], expect: 'o' },
            { args: ['abc'], expect: null },
            { args: ['aabb'], expect: 'a' },
            { args: ['hello'], expect: 'l' },
          ],
          nudge: "Capture any single character and require the next character to be the same one.",
          hint: '(.) captures any one character; \\1 requires an immediate copy.',
          why: "Two characters of pattern do all the work: (.) captures whatever character it lands on, and \\1 only matches if the very next character is identical. match scans left to right, so the result is the FIRST doubled character — 'o' in 'bookkeeper', even though 'k' and 'e' double later. The capture (not the full match m[0], which is both characters) is the single character you return.",
          skills: ['capture-groups', 'regex-basics'],
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: p.prompt,
          fn: p.fn,
          difficulty: 2,
          starter: p.starter,
          solution: p.solution,
          cases: p.cases,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
          skills: p.skills,
          reviewOf: p.reviewOf,
        })
    ),
    fnEx({
      slug: 'normalize-date',
      title: 'Challenge: US date to ISO',
      prompt:
        'Export `normalizeDate(s)`. For the exact shape "MM/DD/YYYY" (two digits, slash, two digits, slash, four digits) return the ISO form "YYYY-MM-DD". Return null for any other input. Use named groups so the reordering is readable.',
      fn: 'normalizeDate',
      difficulty: 3,
      starter: code`
        export function normalizeDate(s) {
          // (?<month>...), (?<day>...), (?<year>...) — then rebuild year-month-day
        }
      `,
      solution: code`
        export function normalizeDate(s) {
          const m = s.match(/^(?<month>\\d{2})\\/(?<day>\\d{2})\\/(?<year>\\d{4})$/);
          if (!m) return null;
          return m.groups.year + '-' + m.groups.month + '-' + m.groups.day;
        }
      `,
      cases: [
        { args: ['01/05/2024'], expect: '2024-01-05' },
        { args: ['12/31/1999'], expect: '1999-12-31' },
        { args: ['2024-01-05'], expect: null },
        { args: ['1/5/2024'], expect: null },
      ],
      hints: [
        'Slashes are not special, but escaping them as \\/ inside a literal avoids ending the regex early.',
        'Anchor both ends so partial matches like "01/05/2024 extra" cannot sneak through.',
        'Rebuild with string concatenation: groups.year + "-" + groups.month + "-" + groups.day.',
      ],
      explanation:
        'Reordering fields is where named groups pay off: the rebuild line reads year-month-day in plain words, with no risk of mixing up m[1] and m[2] — a real bug class with dates, where both orders look plausible. The strict {2}/{2}/{4} counts plus anchors mean "1/5/2024" is rejected rather than silently mis-parsed; a stricter contract beats a wrong guess.',
      skills: ['capture-groups', 'validation', 'regex-basics'],
    }),
  ]
);

// ---------- Lesson 3: lookahead ----------

const lookaheadLesson = lesson(
  'lookahead',
  'Lookahead Basics',
  `
## Peeking without consuming

A **lookahead** checks what comes next without consuming it. \`x(?=y)\` matches an \`x\` only when a \`y\` follows — but the \`y\` is not part of the match. \`x(?!y)\` is the negative form: an \`x\` NOT followed by \`y\`. Both are zero-width, like \`^\` and \`\\b\`: they assert something about a position, then matching resumes at that same position.

### Worked example

~~~js
console.log('3px 4em'.match(/\\d(?=px)/g)); // ['3']
console.log('3px 4em'.match(/\\d(?=em)/g)); // ['4']

const strong = /^(?=.*\\d)(?=.*[A-Z]).{8,}$/;
console.log(strong.test('Secret99'));  // true
console.log(strong.test('secret99'));  // false
~~~

The first two lines extract a digit *based on its context*: \`\\d(?=px)\` matches the \`3\` because \`px\` follows, yet the match itself is just \`3\` — the unit is checked, not captured or consumed. The password pattern stacks two lookaheads at the start: \`(?=.*\\d)\` scans ahead for "a digit somewhere", \`(?=.*[A-Z])\` for "an uppercase somewhere". Because each is zero-width, both requirements are checked from position 0, then \`.{8,}$\` measures the length. That stacking is the standard way to say **AND** in a single regex.

\`secret99\` fails only the uppercase lookahead — one failed assertion sinks the whole match.

### Common mistakes

- Expecting the lookahead text to appear in the match or in \`m[0]\` — it is never consumed.
- Writing \`(?=\\d)\` when you meant \`(?=.*\\d)\` — without \`.*\` the digit must be *immediately* next.
- Using \`(?!...)\` at the start without anchoring: \`/^(?!0+$)\\d+$/\` works because \`^\` pins where the check happens.
`,
  [
    quiz({
      slug: 'quiz-lookahead-width',
      prompt: "In the match for /\\d+(?= items)/ against '12 items', what is matched?",
      options: [
        "'12' — the lookahead checks for \" items\" but consumes nothing",
        "'12 items' — the lookahead text becomes part of the overall match",
        "' items' — only the lookahead text",
        'Nothing — lookaheads cannot follow quantifiers',
      ],
      answer: 0,
      hints: ['Lookaheads are zero-width assertions, like ^ and \\b.'],
      explanation:
        "A lookahead is a condition on the position, not a consumer of text: the engine verifies ' items' comes next and then pretends it never read it. So the match is just '12' — handy when you want a value only in a certain context, without dragging the context into the result.",
      skills: ['lookahead'],
    }),
    quiz({
      slug: 'quiz-negative-lookahead',
      prompt: 'Which strings contain a match for /b(?!c)/ — "abc", "abd", or "ab"?',
      options: [
        '"abd" and "ab" — the b must not be followed by a c',
        'Only "abc" — the pattern requires a c right after the b',
        'All three — the lookahead is optional',
        'None — (?! ) is invalid syntax',
      ],
      answer: 0,
      hints: ['(?!c) succeeds when the next character is anything but c — including nothing at all.'],
      explanation:
        'Negative lookahead succeeds when its pattern does NOT match next. In "abd" the b is followed by d, and in "ab" it is followed by the end of the string — both satisfy (?!c). In "abc" the c is right there, so the assertion fails. Note the end-of-string detail: "not followed by c" includes "not followed by anything".',
      skills: ['lookahead'],
    }),
    outputEx({
      slug: 'output-lookahead',
      code: code`
        console.log(/x(?=y)/.test('xy'));
        console.log(/x(?=y)/.test('xz'));
        console.log(/x(?!y)/.test('xz'));
        console.log(/x(?!y)/.test('xy'));
        console.log('3px 4em 5px'.match(/\\d(?=px)/g).join(','));
      `,
      hints: ['Positive lookahead demands the context; negative forbids it. The last line keeps only digits whose unit is px.'],
      explanation:
        "The four test calls walk the truth table: x(?=y) needs a y after the x (true for 'xy', false for 'xz'), and x(?!y) needs anything-but-y (the mirror image). The match line shows the practical payoff: \\d(?=px) selects '3' and '5' because each is followed by 'px', while '4' is followed by 'em' — and the matches are bare digits, since the lookahead consumed nothing.",
      skills: ['lookahead'],
    }),
    ...variants(
      [
        {
          slug: 'is-strong-password',
          title: 'Stacked requirements',
          prompt:
            'Export `isStrongPassword(s)`: at least 8 characters, containing at least one digit, one lowercase letter, and one uppercase letter. Use one regex with stacked lookaheads.',
          fn: 'isStrongPassword',
          starter: 'export function isStrongPassword(s) {\n  // three (?=.*...) checks, then a length requirement\n}\n',
          solution: code`
            export function isStrongPassword(s) {
              return /^(?=.*\\d)(?=.*[a-z])(?=.*[A-Z]).{8,}$/.test(s);
            }
          `,
          cases: [
            { args: ['Abcdef12'], expect: true },
            { args: ['abcdef12'], expect: false },
            { args: ['ABCDEF12'], expect: false },
            { args: ['Abc12'], expect: false },
            { args: ['Abcdefgh'], expect: false },
          ],
          nudge: "Each requirement is a separate 'somewhere ahead there is...' check, made from the start of the string.",
          hint: 'Each (?=.*X) asserts "X appears somewhere ahead"; stack three, then .{8,}$ for length.',
          why: 'Each lookahead independently scans the whole string from position 0 — zero-width means they all start from the same place, so the pattern reads as requirement AND requirement AND requirement. The failing cases each break exactly one rule: no uppercase, no lowercase, too short, no digit — proving every lookahead carries real weight.',
          skills: ['lookahead', 'validation', 'crud-validation'],
        },
        {
          slug: 'px-value',
          reviewOf: 'regex-text/groups-captures/lookahead/add-thousands-separators',
          title: 'Number by its unit',
          prompt:
            "Export `pxValue(s)` that returns the first integer immediately followed by 'px' (as a number), or null when there is none. The 'px' must not be part of what you extract.",
          fn: 'pxValue',
          starter: "export function pxValue(s) {\n  // capture digits, lookahead for 'px'\n}\n",
          solution: code`
            export function pxValue(s) {
              const m = s.match(/(\\d+)(?=px)/);
              return m ? Number(m[1]) : null;
            }
          `,
          cases: [
            { args: ['width: 42px'], expect: 42 },
            { args: ['42em'], expect: null },
            { args: ['3px and 7px'], expect: 3 },
            { args: ['px'], expect: null },
          ],
          nudge: "You want the digits only when 'px' follows, without making 'px' part of the match. A lookahead asserts without consuming.",
          hint: 'Shape: (\\d+)(?=px) — the digits are captured, the unit is only asserted.',
          why: "The lookahead makes the unit a condition instead of part of the match: '42em' has digits, but they are not followed by 'px', so the whole match fails. Compare with capturing /(\\d+)px/ — that also works here, but the lookahead version generalizes to cases where you must not consume the context (overlapping matches, split points).",
          skills: ['lookahead', 'capture-groups'],
        },
        {
          slug: 'valid-quantity',
          title: 'Digits, but not all zeros',
          prompt:
            'Export `validQuantity(s)` that returns true when `s` is one or more digits AND is not entirely zeros. "010" is valid; "000" is not. Use a negative lookahead.',
          fn: 'validQuantity',
          starter: 'export function validQuantity(s) {\n  // ^(?!...)\\d+$ — forbid the all-zeros case up front\n}\n',
          solution: code`
            export function validQuantity(s) {
              return /^(?!0+$)\\d+$/.test(s);
            }
          `,
          cases: [
            { args: ['123'], expect: true },
            { args: ['0'], expect: false },
            { args: ['000'], expect: false },
            { args: ['010'], expect: true },
            { args: ['12a'], expect: false },
          ],
          nudge: "Two rules: all digits, and not only zeros. Rule out the forbidden shape first with a negative lookahead.",
          hint: 'The forbidden shape is 0+$ — zeros all the way to the end, checked from the start.',
          why: 'The pattern layers a positive rule (all digits, via \\d+$) with a negative exception ((?!0+$) — "it must not be zeros clear to the end"). For "010" the lookahead tries 0+$ and fails when it hits the 1, so the negative assertion passes. This positive-rule-minus-exception structure handles many validation specs that are awkward to write directly.',
          skills: ['lookahead', 'validation', 'crud-validation'],
        },
        {
          slug: 'is-valid-tag',
          title: 'Forbid the shouting tag',
          prompt:
            'Export `isValidTag(s)`: a tag starts with an ASCII letter, is 3-10 characters of letters/digits/underscores total, and must NOT consist entirely of uppercase letters.',
          fn: 'isValidTag',
          starter: 'export function isValidTag(s) {\n  // negative lookahead for the all-caps case, then the shape\n}\n',
          solution: code`
            export function isValidTag(s) {
              return /^(?![A-Z]+$)[A-Za-z]\\w{2,9}$/.test(s);
            }
          `,
          cases: [
            { args: ['dev'], expect: true },
            { args: ['DEV'], expect: false },
            { args: ['Dev'], expect: true },
            { args: ['ab'], expect: false },
            { args: ['a_tag9'], expect: true },
          ],
          nudge: "Check the normal shape as usual and add one extra assertion at the start that rejects all-uppercase tags.",
          hint: 'Start with ^(?![A-Z]+$) to ban all-caps, then validate the normal shape.',
          why: 'Two independent rules share one regex: the lookahead bans the all-uppercase shape (it only fails when [A-Z]+ reaches $ — "Dev" passes because the lowercase letters stop it), and the main pattern enforces first-character and length rules with [A-Za-z]\\w{2,9}. Without lookahead you would need two separate tests and a &&; here the regex is the whole spec.',
          skills: ['lookahead', 'validation', 'crud-validation'],
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: p.prompt,
          fn: p.fn,
          difficulty: 2,
          starter: p.starter,
          solution: p.solution,
          cases: p.cases,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
          skills: p.skills,
          reviewOf: p.reviewOf,
        })
    ),
    fnEx({
      slug: 'add-thousands-separators',
      title: 'Challenge: thousands separators',
      prompt:
        'Export `addThousandsSeparators(n)` where `n` is a nonnegative integer. Return it as a string with commas every three digits from the right: 1234567 → "1,234,567". Use the classic lookahead trick with replace (a preview of the next module).',
      fn: 'addThousandsSeparators',
      difficulty: 3,
      starter: code`
        export function addThousandsSeparators(n) {
          // insert a comma at every position where (\\d{3})+ runs to the end
          // \\B keeps commas off the very front
        }
      `,
      solution: code`
        export function addThousandsSeparators(n) {
          return String(n).replace(/\\B(?=(\\d{3})+$)/g, ',');
        }
      `,
      cases: [
        { args: [1234567], expect: '1,234,567' },
        { args: [1000], expect: '1,000' },
        { args: [999], expect: '999' },
        { args: [42], expect: '42' },
        { args: [1234567890], expect: '1,234,567,890' },
      ],
      hints: [
        'The pattern matches POSITIONS, not characters: places where groups of exactly three digits run to the end of the string.',
        '\\B is "not a word boundary" — it stops a comma from landing before the first digit.',
        'replace with a zero-width pattern inserts the replacement at each matching position.',
      ],
      explanation:
        'Every part of /\\B(?=(\\d{3})+$)/g is zero-width, so the regex matches positions between digits, and replace inserts a comma at each one. The lookahead (\\d{3})+$ accepts a position only when the remaining digits can be divided into complete groups of three — true after the 1 and the 4 in 1234567. \\B excludes the position before the first digit, or 999 would become ,999. Inserting at positions, rather than capturing and rebuilding, is the cleanest formatting trick regexes offer.',
      skills: ['lookahead', 'regex-replace'],
    }),
  ]
);

export default module_('groups-captures', 'Groups & Captures', [captureLesson, namedLesson, lookaheadLesson]);
