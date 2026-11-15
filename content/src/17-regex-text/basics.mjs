import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson 1: literals-and-test ----------

const literalsLesson = lesson(
  'literals-and-test',
  'Regex Literals and .test()',
  `
## Your first pattern

A regular expression (regex) describes a *set of strings*. In JavaScript you usually write one as a **literal** between slashes: \`/cat/\`. Flags go after the closing slash — \`/cat/i\` ignores letter case. The most basic operation is \`re.test(str)\`, which returns \`true\` when the pattern matches **anywhere inside** the string, not only when it matches the whole string.

### Worked example

~~~js
const re = /cat/i;
console.log(re.test('My CATALOG'));     // true
console.log(/cat/.test('My CATALOG'));  // false
console.log(/c.t/.test('a cut above')); // true
console.log(/3\\.5/.test('version 3.5')); // true
~~~

Line by line: the first \`test\` succeeds because the \`i\` flag makes \`cat\` match the \`CAT\` inside \`CATALOG\` — a substring hit is enough. The second line drops the flag, so the uppercase letters no longer match and the result is \`false\`. The third line uses \`.\`, which matches *any single character*, so \`c.t\` finds \`cut\`. The fourth line escapes the dot as \`\\.\` to mean a **literal** period — without the backslash, \`/3.5/\` would also match \`3X5\`.

When the pattern is only known at runtime, build it with \`new RegExp(pattern, flags)\`. Inside an ordinary string literal every backslash must be doubled: \`new RegExp('\\\\d')\` produces the pattern \`\\d\`.

### Common mistakes

- Expecting \`test\` to check the *whole* string — it searches for the pattern anywhere. Whole-string checks need anchors (later lesson).
- Writing \`new RegExp('\\d')\` — the string literal eats the backslash, leaving the pattern \`d\`. Double it: \`'\\\\d'\`.
- Reaching for a regex when \`str.includes('cat')\` already says what you mean.
`,
  [
    quiz({
      slug: 'quiz-literal-parts',
      prompt: 'Which expression creates a case-insensitive regex that matches the letters "error"?',
      options: ['/error/i', '/error/g', 'new RegExp(i, "error")', '"error".ignoreCase()'],
      answer: 0,
      hints: ['Flags are single letters written after the closing slash of a regex literal.'],
      explanation:
        'A regex literal is written between slashes, and flags follow the closing slash. The `i` flag makes matching case-insensitive. `g` is a different flag (find all matches), and the other two options are not valid JavaScript at all — the RegExp constructor takes the pattern string first.',
      skills: ['regex-basics', 'regex-flags'],
    }),
    quiz({
      slug: 'quiz-test-substring',
      prompt: "What does /cat/.test('concatenate') return?",
      options: [
        'true — the pattern matches anywhere inside the string',
        'false — the string is not exactly "cat"',
        "false — 'cat' is not a separate whole word inside the string",
        'It throws, because test needs the g flag',
      ],
      answer: 0,
      hints: ['test() looks for the pattern as a substring, not as the entire string.'],
      explanation:
        "test() answers 'does this pattern occur anywhere in the string?' — and 'con**cat**enate' contains the letters c-a-t in a row. If you want a whole-string or whole-word match you must say so explicitly with anchors (^ $) or word boundaries (\\b).",
      skills: ['regex-basics'],
    }),
    outputEx({
      slug: 'output-test-flags',
      code: code`
        const re = /todo/i;
        console.log(re.test('TODO: buy milk'));
        console.log(/todo/.test('TODO: buy milk'));
        console.log(/milk/.test('TODO: buy milk'));
      `,
      hints: ['Only one of the three patterns has the i flag.'],
      explanation:
        'The first pattern carries the `i` flag, so `todo` matches `TODO` and prints true. The second pattern is case-sensitive, and the string contains no lowercase `todo`, so it prints false. The third looks for `milk`, which appears verbatim, so it prints true. Flags belong to each regex individually — they are not global settings.',
      skills: ['regex-basics', 'regex-flags'],
    }),
    ...variants(
      [
        {
          slug: 'mentions-dog',
          title: 'Mentions "dog", any case',
          prompt: 'Export `mentionsDog(s)` that returns true when the letters "dog" appear anywhere in `s`, ignoring case.',
          fn: 'mentionsDog',
          starter: 'export function mentionsDog(s) {\n  // use a regex literal with the i flag\n}\n',
          solution: code`
            export function mentionsDog(s) {
              return /dog/i.test(s);
            }
          `,
          cases: [
            { args: ['My DOG barks'], expect: true },
            { args: ['hot dog stand'], expect: true },
            { args: ['cathedral'], expect: false },
            { args: ['Dogma'], expect: true },
          ],
          nudge: "You need a yes/no answer about a fixed word, with upper and lower case treated the same.",
          hint: 'A literal like /dog/i plus .test(s) is all you need.',
          why: 'The `i` flag makes the three letters match regardless of case, and test() searches the whole string for them as a substring. "Dogma" matches too — substring search does not care about word boundaries, which is exactly the documented contract here.',
          skills: ['regex-basics', 'regex-flags'],
        },
        {
          slug: 'has-todo',
          title: 'Find an exact-case marker',
          prompt: 'Export `hasTodo(s)` that returns true only when the exact uppercase marker "TODO" appears in `s`. Lowercase "todo" must NOT count.',
          fn: 'hasTodo',
          starter: 'export function hasTodo(s) {\n  // case matters this time\n}\n',
          solution: code`
            export function hasTodo(s) {
              return /TODO/.test(s);
            }
          `,
          cases: [
            { args: ['TODO: fix the bug'], expect: true },
            { args: ['// todo later'], expect: false },
            { args: ['my TODOS list'], expect: true },
            { args: ['done'], expect: false },
          ],
          nudge: "Case matters here, so think about what to leave out of the regex rather than what to add.",
          hint: 'Without the i flag a regex is case-sensitive by default.',
          why: 'Regexes are case-sensitive unless you add the `i` flag, so /TODO/ matches only the uppercase marker. Note that "TODOS" still matches because TODO occurs inside it — test() is a substring search.',
          skills: ['regex-basics'],
        },
        {
          slug: 'contains-ellipsis',
          title: 'Escape the special dot',
          prompt:
            'Export `containsEllipsis(s)` that returns true when `s` contains three literal periods in a row ("..."). Remember that an unescaped dot matches ANY character.',
          fn: 'containsEllipsis',
          starter: 'export function containsEllipsis(s) {\n  // a bare . matches anything — escape it\n}\n',
          solution: code`
            export function containsEllipsis(s) {
              return /\\.\\.\\./.test(s);
            }
          `,
          cases: [
            { args: ['Wait for it...'], expect: true },
            { args: ['a.b.c'], expect: false },
            { args: ['hmm.... ok'], expect: true },
            { args: ['no dots'], expect: false },
          ],
          nudge: "Try /.../ on the string 'abc': it matches, because each dot means any character.",
          hint: 'Escape each dot as \\. so it matches a period instead of any character.',
          why: 'An unescaped `.` matches any single character, so /.../  would match ANY three characters — "abc" included. Escaping each one as \\. restricts the match to real periods. "a.b.c" fails because its periods are separated by letters.',
          skills: ['regex-basics'],
        },
        {
          slug: 'matches-pattern',
          reviewOf: 'regex-text/regex-basics/literals-and-test/filter-lines',
          title: 'Build a regex at runtime',
          prompt:
            'Export `matchesPattern(s, pattern)` where `pattern` is a regex source string (for example "\\\\d+"). Build a RegExp from it and return whether it matches anywhere in `s`.',
          fn: 'matchesPattern',
          starter: 'export function matchesPattern(s, pattern) {\n  // new RegExp(...) turns a string into a regex\n}\n',
          solution: code`
            export function matchesPattern(s, pattern) {
              return new RegExp(pattern).test(s);
            }
          `,
          cases: [
            { args: ['hello42', '\\d+'], expect: true },
            { args: ['hello', '\\d'], expect: false },
            { args: ['a-b', 'a.b'], expect: true },
            { args: ['route 66', '6{2}'], expect: true },
          ],
          nudge: "The pattern arrives as text, so you cannot write it as a /.../ literal. Build the regex at run time.",
          hint: 'Pass the string straight to new RegExp(), then call .test(s) on the result.',
          why: 'The RegExp constructor compiles a pattern that is only known at runtime — the tool you need whenever the pattern comes from data rather than from your source code. Note the third case: the dot in "a.b" is still a metacharacter, so it happily matches the dash in "a-b".',
          skills: ['regex-basics'],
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
      slug: 'filter-lines',
      title: 'Challenge: a tiny grep',
      prompt:
        'Export `filterLines(lines, pattern, caseInsensitive)`. `lines` is an array of strings and `pattern` is a regex source string. Return a new array containing only the lines the pattern matches. When `caseInsensitive` is true, matching must ignore case.',
      fn: 'filterLines',
      difficulty: 3,
      starter: code`
        export function filterLines(lines, pattern, caseInsensitive) {
          // 1. build ONE RegExp from pattern (+ the i flag when asked)
          // 2. keep the lines it matches
        }
      `,
      solution: code`
        export function filterLines(lines, pattern, caseInsensitive) {
          const re = new RegExp(pattern, caseInsensitive ? 'i' : '');
          return lines.filter((line) => re.test(line));
        }
      `,
      cases: [
        { args: [['ERROR: x', 'info: y', 'Error: z'], 'error', true], expect: ['ERROR: x', 'Error: z'] },
        { args: [['ERROR: x', 'info: y', 'Error: z'], 'error', false], expect: [] },
        { args: [['a1', 'b2', 'c'], '\\d', false], expect: ['a1', 'b2'] },
        { args: [[], 'x', true], expect: [] },
      ],
      hints: [
        'The second argument of new RegExp is the flags string.',
        "A ternary picks the flags: caseInsensitive ? 'i' : ''.",
        'Array.prototype.filter plus re.test(line) does the selection.',
      ],
      explanation:
        "This is grep in two lines: compile the pattern once (building it inside the filter callback would recompile it for every line), then keep the lines where test() succeeds. The flags argument of the constructor is just a string, so '' means 'no flags' and 'i' switches off case sensitivity. Compiling once also matters for correctness later, when the g flag makes a regex stateful.",
      skills: ['regex-basics', 'regex-flags'],
    }),
  ]
);

// ---------- Lesson 2: character-classes ----------

const classesLesson = lesson(
  'character-classes',
  'Character Classes',
  `
## Matching one character out of a set

A **character class** matches exactly one character chosen from a set. \`[abc]\` matches an \`a\`, a \`b\`, or a \`c\`. A dash inside the brackets gives a range: \`[a-z]\` is any lowercase letter, \`[0-9a-f]\` any hex digit. A caret as the *first* character negates the set: \`[^0-9]\` matches any character that is **not** a digit.

Three sets are so common they have shorthand: \`\\d\` is \`[0-9]\`, \`\\w\` is \`[A-Za-z0-9_]\` (note the underscore!), and \`\\s\` is any whitespace (space, tab, newline...). Their uppercase twins negate: \`\\D\`, \`\\W\`, \`\\S\`.

### Worked example

~~~js
const s = 'Agent 007';
console.log(/\\d/.test(s));       // true
console.log(/[a-z]/.test(s));     // true
console.log(/[^\\w\\s]/.test(s));  // false
~~~

Line one asks "is there any digit?" — \`007\` supplies three, and one is enough for \`test\`. Line two asks for a lowercase letter and finds \`g\` in \`Agent\`. Line three combines two shorthands inside a negated class: \`[^\\w\\s]\` means "a character that is neither a word character nor whitespace" — in other words, punctuation or symbols. \`Agent 007\` contains only letters, digits, and a space, so it prints \`false\`.

To *count* occurrences instead of just detecting one, a preview of the next module: \`s.match(/\\d/g)\` returns an array of every digit (or \`null\` when there are none), so \`(s.match(/\\d/g) ?? []).length\` counts them.

### Common mistakes

- Forgetting that \`\\w\` includes the underscore and digits — it is not "letters only".
- Writing \`[^...]\` and thinking it means "not this string"; it negates a *set of single characters*.
- Putting an unescaped dash in the middle of a class (\`[a-z-9]\` style bugs) — keep literal dashes first or last.
`,
  [
    quiz({
      slug: 'quiz-negated-class',
      prompt: 'What does the class [^0-9] match?',
      options: [
        'Any single character that is not a digit',
        'The literal characters ^, 0, -, and 9',
        'A string containing no digits',
        'The start of a line followed by any digit',
      ],
      answer: 0,
      hints: ['Inside brackets, a leading ^ flips the set.'],
      explanation:
        'A caret as the first character inside a class negates the whole set, so [^0-9] matches exactly one character that is not a digit. It still consumes one character — it says nothing about the rest of the string, which is why "no digits anywhere" needs anchors around it.',
      skills: ['character-classes'],
    }),
    quiz({
      slug: 'quiz-word-class',
      prompt: 'Which set of characters does \\w match?',
      options: [
        'Letters, digits, and the underscore',
        'Letters only',
        'Anything that is not whitespace',
        'Whole words separated by spaces',
      ],
      answer: 0,
      hints: ['\\w is shorthand for the class [A-Za-z0-9_].'],
      explanation:
        '\\w is exactly [A-Za-z0-9_]: ASCII letters of both cases, digits, and the underscore. People regularly forget the underscore and the digits. "Anything that is not whitespace" is a different (larger) set — that one is \\S.',
      skills: ['character-classes'],
    }),
    outputEx({
      slug: 'output-class-tests',
      code: code`
        const s = 'Agent 007';
        console.log(/\\d/.test(s));
        console.log(/[a-z]/.test(s));
        console.log(/\\s/.test(s));
        console.log(/[^\\w\\s]/.test(s));
      `,
      hints: ['Check each class against every character: one hit makes test() true.'],
      explanation:
        "The string contains digits (007), lowercase letters (gent), and a space, so the first three tests print true. The last pattern looks for a character that is neither a word character nor whitespace — punctuation, essentially — and 'Agent 007' has none, so it prints false.",
      skills: ['character-classes'],
    }),
    ...variants(
      [
        {
          slug: 'has-vowel',
          title: 'Detect a vowel',
          prompt: 'Export `hasVowel(s)` that returns true when `s` contains at least one vowel (a, e, i, o, u), in either case.',
          fn: 'hasVowel',
          starter: 'export function hasVowel(s) {\n  // one character class + one flag\n}\n',
          solution: code`
            export function hasVowel(s) {
              return /[aeiou]/i.test(s);
            }
          `,
          cases: [
            { args: ['rhythm'], expect: false },
            { args: ['HELLO'], expect: true },
            { args: ['sky'], expect: false },
            { args: ['Ada'], expect: true },
          ],
          nudge: "A character class matches any one of the characters listed inside it.",
          hint: 'List the five vowels inside [ ] and add the i flag.',
          why: 'The class [aeiou] matches any one of the five vowels, and the i flag extends it to their uppercase forms without listing ten characters. "rhythm" and "sky" are the classic vowel-free words that prove the negative path works.',
          skills: ['character-classes'],
        },
        {
          slug: 'has-uppercase',
          title: 'Detect an uppercase letter',
          prompt: 'Export `hasUppercase(s)` that returns true when `s` contains at least one uppercase ASCII letter.',
          fn: 'hasUppercase',
          starter: 'export function hasUppercase(s) {\n  // a range covers A through Z\n}\n',
          solution: code`
            export function hasUppercase(s) {
              return /[A-Z]/.test(s);
            }
          `,
          cases: [
            { args: ['hello World'], expect: true },
            { args: ['hello world'], expect: false },
            { args: ['123'], expect: false },
            { args: ['X'], expect: true },
          ],
          nudge: "You need one character from a contiguous range of letters; no need to list them all.",
          hint: 'A dash between two characters inside brackets means a range: [A-Z].',
          why: 'The range [A-Z] covers the 26 uppercase ASCII letters. No flag is wanted here — adding i would defeat the purpose by matching lowercase letters too. This kind of single-class probe is the building block of password and format checks.',
          skills: ['character-classes'],
        },
        {
          slug: 'has-punctuation',
          reviewOf: 'regex-text/regex-basics/character-classes/classify-char',
          title: 'Detect punctuation with a negated class',
          prompt:
            'Export `hasPunctuation(s)` that returns true when `s` contains a character that is neither a word character (\\w) nor whitespace (\\s). The underscore counts as a word character, so it is NOT punctuation.',
          fn: 'hasPunctuation',
          starter: 'export function hasPunctuation(s) {\n  // negate the union of two shorthands\n}\n',
          solution: code`
            export function hasPunctuation(s) {
              return /[^\\w\\s]/.test(s);
            }
          `,
          cases: [
            { args: ['hello!'], expect: true },
            { args: ['hello world'], expect: false },
            { args: ['a_b'], expect: false },
            { args: ['price: $5'], expect: true },
          ],
          nudge: "Describe what punctuation is NOT: not a word character and not whitespace. A negated class says that.",
          hint: 'Shorthands like \\w and \\s work inside a class: [^\\w\\s].',
          why: 'Instead of listing every punctuation mark, the negated class [^\\w\\s] defines punctuation by exclusion: not a word character, not whitespace. The a_b case confirms the underscore is part of \\w, a detail this exercise is designed to make you remember.',
          skills: ['character-classes'],
        },
        {
          slug: 'count-digits',
          title: 'Count the digits',
          prompt:
            'Export `countDigits(s)` that returns how many digit characters appear in `s`. Tip from the lesson: `s.match(/\\d/g)` returns an array of all digit matches, or null when there are none.',
          fn: 'countDigits',
          starter: 'export function countDigits(s) {\n  // match with the g flag, guard the null, take the length\n}\n',
          solution: code`
            export function countDigits(s) {
              return (s.match(/\\d/g) ?? []).length;
            }
          `,
          cases: [
            { args: ['a1b2'], expect: 2 },
            { args: ['none'], expect: 0 },
            { args: ['007'], expect: 3 },
            { args: [''], expect: 0 },
          ],
          nudge: "Find all digit matches with the g flag and count them. Think about a string with no digits at all.",
          hint: 'match() returns null (not []) when nothing matches — the ?? [] guard handles that.',
          why: 'With the g flag, match() collects every non-overlapping match into an array, so its length is the count. The crucial detail is the null return on zero matches: without the ?? [] fallback, .length would throw a TypeError on digit-free input.',
          skills: ['character-classes', 'regex-match'],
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
      slug: 'classify-char',
      title: 'Challenge: classify a character',
      prompt:
        "Export `classifyChar(ch)` where `ch` is a single character. Return 'digit' for 0-9, 'letter' for ASCII letters of either case, 'space' for whitespace, and 'other' for everything else. Check the categories in that order.",
      fn: 'classifyChar',
      difficulty: 3,
      starter: code`
        export function classifyChar(ch) {
          // test ch against one class per category, in order
        }
      `,
      solution: code`
        export function classifyChar(ch) {
          if (/\\d/.test(ch)) return 'digit';
          if (/[a-z]/i.test(ch)) return 'letter';
          if (/\\s/.test(ch)) return 'space';
          return 'other';
        }
      `,
      cases: [
        { args: ['7'], expect: 'digit' },
        { args: ['x'], expect: 'letter' },
        { args: ['Z'], expect: 'letter' },
        { args: [' '], expect: 'space' },
        { args: ['!'], expect: 'other' },
        { args: ['_'], expect: 'other' },
      ],
      hints: [
        'One if per category, each with its own small regex.',
        '/[a-z]/i covers both cases in a single class.',
        "The underscore is in \\w but it is not a letter — [a-z]/i avoids that trap.",
      ],
      explanation:
        "A chain of class tests acts like a switch over character categories. Using [a-z] with the i flag rather than \\w matters: \\w would misfile the underscore and digits as letters. The final return handles the open-ended 'everything else' category — no regex needed for the complement when the earlier branches already returned.",
      skills: ['character-classes'],
    }),
  ]
);

// ---------- Lesson 3: quantifiers-anchors ----------

const quantifiersLesson = lesson(
  'quantifiers-anchors',
  'Quantifiers & Anchors',
  `
## How many, and where

A quantifier repeats whatever stands directly before it. \`+\` means one or more, \`*\` zero or more, \`?\` zero or one, and braces give exact control: \`{3}\` exactly three, \`{2,5}\` two to five, \`{2,}\` at least two. So \`/\\d{5}/\` matches five digits in a row.

Quantifiers alone still match *anywhere* in the string. **Anchors** pin the pattern down: \`^\` matches the start of the string and \`$\` the end. The whole-string validation idiom wraps the pattern in both:

~~~js
const zip = /^\\d{5}$/;
console.log(zip.test('02134'));   // true
console.log(zip.test('021345'));  // false
console.log(zip.test('zip 02134')); // false
console.log(/\\d{5}/.test('021345')); // true (!)
~~~

Line one: five digits, nothing else — valid. Line two fails because after five digits the \`$\` anchor demands the end of the string, but a sixth digit is there. Line three fails at the other anchor: \`^\` requires digits from position zero, and \`z\` is in the way. The last line shows the danger of forgetting anchors: the *unanchored* pattern happily finds five digits inside the six-digit string and reports it valid.

A related anchor is \`\\b\`, the **word boundary** — a zero-width position between a word character and a non-word character. \`/\\bcat\\b/\` matches \`cat\` in "the cat" but not in "scatter".

### Common mistakes

- Validating with an unanchored pattern — \`/\\d{5}/\` accepts "abc12345xyz".
- Thinking \`{2,5}\` is "2 or 5" — it is the inclusive range 2 through 5.
- Expecting \`\\b\` to consume a character; it matches a position, like \`^\` and \`$\`.
`,
  [
    quiz({
      slug: 'quiz-plus-vs-star',
      prompt: 'What is the difference between /ab+/ and /ab*/?',
      options: [
        'b+ requires at least one b; b* also matches zero bs',
        'b+ always matches more bs than b* does in the same string',
        'They are identical',
        'b* is greedy and b+ is not',
      ],
      answer: 0,
      hints: ['Try both against the plain string "a".'],
      explanation:
        "+ means 'one or more' and * means 'zero or more' of the preceding item. Against the string 'a', /ab*/ matches (zero bs is fine) while /ab+/ does not. Both are greedy — greediness is about how much they take when repetition is possible, not about the minimum they require.",
      skills: ['quantifiers'],
    }),
    quiz({
      slug: 'quiz-anchors',
      prompt: 'Why does input validation use /^\\d+$/ rather than /\\d+/?',
      options: [
        'Without ^ and $, the pattern matches digits anywhere, so "abc123" would pass',
        'The anchors make matching faster, but they do not change which strings pass the test',
        '/\\d+/ is a syntax error outside of anchors',
        '^ and $ make the regex match multiple lines',
      ],
      answer: 0,
      hints: ['test() is a substring search unless anchors pin the match to the edges.'],
      explanation:
        'A regex matches anywhere inside the string by default. For validation you must demand that the match starts at the beginning (^) and reaches the end ($); otherwise any string merely containing one digit sneaks through. The anchors change correctness, not just speed — and multi-line behavior only appears with the m flag.',
      skills: ['anchors', 'validation'],
    }),
    outputEx({
      slug: 'output-anchored',
      code: code`
        console.log(/^\\d+$/.test('123'));
        console.log(/^\\d+$/.test('123abc'));
        console.log(/\\d+/.test('123abc'));
        console.log(/^#/.test('#hashtag'));
      `,
      hints: ['Decide for each line whether the match must cover the whole string or just appear somewhere.'],
      explanation:
        "The anchored pattern accepts '123' (all digits) but rejects '123abc' because $ cannot match while letters remain. The unanchored /\\d+/ finds '123' inside '123abc', so it prints true — the exact trap anchors exist to close. The last line only anchors the start: the string must *begin* with #, and it does.",
      skills: ['anchors', 'quantifiers'],
    }),
    ...variants(
      [
        {
          slug: 'is-zip',
          title: 'Validate a ZIP code',
          prompt: 'Export `isZip(s)` that returns true only when `s` is exactly five digits.',
          fn: 'isZip',
          starter: 'export function isZip(s) {\n  // anchors + a counted quantifier\n}\n',
          solution: code`
            export function isZip(s) {
              return /^\\d{5}$/.test(s);
            }
          `,
          cases: [
            { args: ['02134'], expect: true },
            { args: ['2134'], expect: false },
            { args: ['021345'], expect: false },
            { args: ['0213a'], expect: false },
          ],
          nudge: "'123456' contains five digits too. What stops extra characters before or after?",
          hint: 'Wrap \\d{5} in ^ and $ so nothing may precede or follow the five digits.',
          why: 'The counted quantifier {5} demands exactly five digits, and the anchors forbid anything before or after them. Drop either anchor and a six-digit string or a trailing letter would pass, because the regex would settle for a matching substring.',
          skills: ['quantifiers', 'anchors', 'validation'],
        },
        {
          slug: 'is-hex-color',
          title: 'Validate a hex color',
          prompt: "Export `isHexColor(s)` that returns true for a CSS hex color: a '#' followed by exactly six hex digits (0-9, a-f, either case). The three-digit short form does not count.",
          fn: 'isHexColor',
          starter: 'export function isHexColor(s) {\n  // # then a class of hex digits, counted\n}\n',
          solution: code`
            export function isHexColor(s) {
              return /^#[0-9a-f]{6}$/i.test(s);
            }
          `,
          cases: [
            { args: ['#fa3B01'], expect: true },
            { args: ['fa3b01'], expect: false },
            { args: ['#fff'], expect: false },
            { args: ['#12345g'], expect: false },
          ],
          nudge: "Anchor both ends, then the '#', then exactly six characters from the hex set in either case.",
          hint: 'The class [0-9a-f] with the i flag covers all hex digits; {6} counts them.',
          why: 'This combines everything so far: a literal # at the start anchor, a character class of valid hex digits, a counted repetition, and an end anchor. The i flag spares you writing A-F into the class. #fff fails because {6} is exact, not a minimum.',
          skills: ['quantifiers', 'anchors', 'validation', 'character-classes'],
        },
        {
          slug: 'is-username',
          title: 'Validate a username',
          prompt:
            'Export `isUsername(s)`: valid usernames start with a lowercase letter, continue with 2 to 11 more characters that are each a lowercase letter, digit, or underscore (total length 3-12).',
          fn: 'isUsername',
          starter: 'export function isUsername(s) {\n  // first char has its own class; the rest get a {min,max}\n}\n',
          solution: code`
            export function isUsername(s) {
              return /^[a-z][a-z0-9_]{2,11}$/.test(s);
            }
          `,
          cases: [
            { args: ['ada_99'], expect: true },
            { args: ['ab'], expect: false },
            { args: ['9lives'], expect: false },
            { args: ['this_name_is_way_too_long'], expect: false },
            { args: ['Ada'], expect: false },
          ],
          nudge: "The first character has stricter rules than the rest, so give it its own part of the pattern.",
          hint: 'Match the first character separately, then a wider class repeated {2,11} times.',
          why: 'Rules like "must start with a letter" translate into two parts: one class for the first position, then a broader class with a brace quantifier for the remainder. {2,11} plus the leading letter yields the 3-12 total. No i flag — the spec says lowercase, so uppercase input must fail.',
          skills: ['quantifiers', 'anchors', 'validation', 'crud-validation'],
        },
        {
          slug: 'is-iso-shape',
          title: 'Validate a date shape',
          prompt:
            'Export `isIsoDateShape(s)` that returns true when `s` has the exact shape YYYY-MM-DD (four digits, dash, two digits, dash, two digits). Only the shape — 9999-99-99 may pass.',
          fn: 'isIsoDateShape',
          starter: 'export function isIsoDateShape(s) {\n  // three counted digit groups joined by literal dashes\n}\n',
          solution: code`
            export function isIsoDateShape(s) {
              return /^\\d{4}-\\d{2}-\\d{2}$/.test(s);
            }
          `,
          cases: [
            { args: ['2024-01-05'], expect: true },
            { args: ['24-1-5'], expect: false },
            { args: ['2024-01-05T10:00'], expect: false },
            { args: ['9999-99-99'], expect: true },
          ],
          nudge: "Only the shape is checked: digits in fixed counts separated by dashes, anchored at both ends.",
          hint: 'Dashes outside a character class are literal — no escaping needed.',
          why: 'Counted groups \\d{4}, \\d{2}, \\d{2} express the fixed-width fields, and the anchors reject timestamps with extra content. The last case is deliberate: a regex checks shape, not meaning. Real range checking (months 1-12) needs code, which a later lesson adds.',
          skills: ['quantifiers', 'anchors', 'validation'],
        },
        {
          slug: 'ends-with-punct',
          title: 'Check the final character',
          prompt: 'Export `endsWithPunctuation(s)` that returns true when the LAST character of `s` is ".", "!", or "?".',
          fn: 'endsWithPunctuation',
          starter: 'export function endsWithPunctuation(s) {\n  // a class of three characters, anchored at the end\n}\n',
          solution: code`
            export function endsWithPunctuation(s) {
              return /[.!?]$/.test(s);
            }
          `,
          cases: [
            { args: ['Hi!'], expect: true },
            { args: ['Hi'], expect: false },
            { args: ['Really?'], expect: true },
            { args: ['a. b'], expect: false },
          ],
          nudge: "Only the end of the string matters; the three allowed characters fit in one class.",
          hint: 'Only the $ anchor is needed; the start of the string is unconstrained.',
          why: 'Anchors can be used one-sided: [.!?]$ demands the class match at the final position but says nothing about the rest. Inside a character class the dot and question mark lose their special meanings, so no escaping is required there. "a. b" fails because its period is not last.',
          skills: ['anchors', 'character-classes'],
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
      slug: 'has-whole-word',
      title: 'Challenge: whole-word search',
      prompt:
        'Export `hasWholeWord(s, word)` that returns true when `word` appears in `s` as a whole word — "cat" must match in "the cat!" but not inside "scatter". Build the regex with new RegExp and \\b word boundaries. You may assume `word` contains only letters.',
      fn: 'hasWholeWord',
      difficulty: 3,
      starter: code`
        export function hasWholeWord(s, word) {
          // remember: in a string literal, \\b must be written as '\\\\b'
        }
      `,
      solution: code`
        export function hasWholeWord(s, word) {
          return new RegExp('\\\\b' + word + '\\\\b').test(s);
        }
      `,
      cases: [
        { args: ['the cat sat', 'cat'], expect: true },
        { args: ['concatenate', 'cat'], expect: false },
        { args: ['cat!', 'cat'], expect: true },
        { args: ['scatter', 'cat'], expect: false },
        { args: ['Cat', 'cat'], expect: false },
      ],
      hints: [
        '\\b matches the zero-width position between a word character and a non-word character.',
        "In a JavaScript string, '\\\\b' produces the two characters backslash-b that the regex engine needs.",
        "Concatenate: '\\\\b' + word + '\\\\b', then new RegExp(...).test(s).",
      ],
      explanation:
        "Word boundaries turn a substring search into a word search: \\bcat\\b requires that no word character touches either side of 'cat', so punctuation and string edges count as boundaries while letters do not. The second lesson here is escaping: the string literal '\\b' would mean a backspace character, so the backslash must be doubled when the pattern travels through a string to new RegExp.",
      skills: ['anchors', 'regex-basics'],
    }),
  ]
);

export default module_('regex-basics', 'Regex Basics', [literalsLesson, classesLesson, quantifiersLesson]);
