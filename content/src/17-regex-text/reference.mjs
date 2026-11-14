import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, spotEx, reviewEx, retrieve, code } from '../_lib.mjs';
import basics from './basics.mjs';
import groups from './groups.mjs';
import stringMethods from './string-methods.mjs';
import parsing from './parsing.mjs';
import algorithms from './algorithms.mjs';
import practiceLab from './practice-lab.mjs';

// Wave 15 trim (c13b, B-16 / BATCH2 c13): regex-text is one four-lesson reference module (validate, extract, replace,
// review). The surviving items are picked from the earlier module files (kept as the item source; they are no longer
// in the course spec), with core starters reduced to stubs and core hints added. Exercise ids follow the new place.

const COURSE = 'regex-text';
const MODULE = 'regex-basics';
const SOURCES = [basics, groups, stringMethods, parsing, algorithms, practiceLab];

/** slug -> the lesson it lands in, filled as lessons pick items (for remapping reviewOf). */
const placed = new Map();
const STUB = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

function find(slug) {
  for (const mod of SOURCES) for (const l of mod.lessons) for (const ex of l.exercises) if (ex.id === slug) return ex;
  throw new Error(`regex-text reference: no exercise ${slug} in the source modules`);
}

/** Pick an item by slug, with optional overrides (starter, hints, options + answer, tier). */
function pick(lessonId, slug, overrides = {}) {
  const ex = { ...find(slug) };
  placed.set(slug, lessonId);
  const { options, answer, ...rest } = overrides;
  if (options) Object.assign(ex, { options, answerIndex: answer ?? 0 });
  return Object.assign(ex, rest);
}

/** After every lesson is built: point reviewOf at the alternates' new places, drop links to items that were cut. */
function remapReviewOf(lessons) {
  for (const l of lessons) for (const ex of l.exercises) {
    if (!ex.reviewOf) continue;
    const slug = ex.reviewOf.split('/').pop();
    if (placed.has(slug)) ex.reviewOf = `${COURSE}/${MODULE}/${placed.get(slug)}/${slug}`;
    else delete ex.reviewOf;
  }
  return lessons;
}

// ---------- Lesson 1: validate ----------

const validateLesson = lesson(
  'quantifiers-anchors',
  'Validate: anchors, classes and bounded quantifiers',
  `
## A validation regex describes the whole value

In Errors & Modules you guarded the boundary: check untrusted input once, at the edge, and fail fast ([Guards, assertions and fail-fast](/lesson/errors-modules/errors/defensive-coding)); its reference lesson covered \`test\`, \`match\` and \`replace\` ([Regex test, match, replace](/lesson/errors-modules/practice-lab/regex-basics)). A regex is the usual tool for the "is this the right shape?" part of that check.

\`\`\`js
/\\d+/.test('item42');            // true: a digit run appears somewhere
/^\\d+$/.test('item42');          // false: ^ and $ make it describe the WHOLE string
/^[a-z][a-z0-9_]{2,11}$/.test('ada_99'); // true: explicit classes, bounded length
\`\`\`

The four parts of a validator:

| Part | Example | Why |
|---|---|---|
| anchors | \`^ ... $\` | without them, any string that merely **contains** a match passes |
| explicit classes | \`[a-z0-9-]\`, \`[0-9a-fA-F]\` | say exactly which characters are allowed; \`.\` allows everything |
| bounded quantifiers | \`{3}\`, \`{2,11}\` | say how many; \`*\` and \`+\` have no upper limit |
| escapes | \`\\.\`, \`\\-\` | \`.\` means "any character" until you escape it |

Shape is not meaning: \`/^\\d{4}-\\d{2}-\\d{2}$/\` accepts \`2024-99-99\`. Check ranges in code after the shape passes (the Dates course does this with a round trip through \`Date.UTC\`).

### Common mistakes

- No anchors, so \`"x; DROP TABLE"\` passes a column allowlist that only has to appear somewhere.
- \`.*\` where a class belongs, and no length limit.
- A \`g\` flag on a regex used with \`test()\` (the review lesson shows why).
- Writing \`'\\d'\` in a \`new RegExp\` string: the string eats the backslash; write \`'\\\\d'\`.
`,
  [
    retrieve('errors-modules/errors/guard-the-boundary', codeEx({
      slug: 'assert-sku',
      title: 'Guard a SKU at the boundary',
      prompt: code`
        Export \`assertSku(input)\` for an import endpoint. A SKU is three uppercase letters, a dash and four digits (\`'ABC-1234'\`).
        Trim the input and return the SKU when the whole string has that shape; otherwise throw a \`TypeError\` with the message
        \`'invalid sku'\` (also for non-strings).
      `,
      tier: 'core',
      skills: ['regex', 'crud-validation'],
      starter: STUB('assertSku(input)'),
      solution: code`
        const SKU = /^[A-Z]{3}-\\d{4}$/;

        export function assertSku(input) {
          if (typeof input !== 'string') throw new TypeError('invalid sku');
          const sku = input.trim();
          if (!SKU.test(sku)) throw new TypeError('invalid sku');
          return sku;
        }
      `,
      tests: [
        { name: 'returns a valid SKU, trimmed', code: "assert.equal(mod.assertSku('ABC-1234'), 'ABC-1234'); assert.equal(mod.assertSku('  XYZ-0007 '), 'XYZ-0007');" },
        { name: 'rejects text around a valid SKU (anchors)', code: "for (const bad of ['xABC-1234', 'ABC-1234x', 'ABC-1234; DROP TABLE items']) assert.throws(() => mod.assertSku(bad), { name: 'TypeError', message: 'invalid sku' }, bad);" },
        { name: 'rejects wrong classes and counts', code: "for (const bad of ['abc-1234', 'AB-1234', 'ABCD-1234', 'ABC-123', 'ABC-12345', 'ABC_1234', '']) assert.throws(() => mod.assertSku(bad), { name: 'TypeError', message: 'invalid sku' }, bad);" },
        { name: 'rejects non-strings', code: "for (const bad of [null, 1234, undefined]) assert.throws(() => mod.assertSku(bad), { name: 'TypeError', message: 'invalid sku' });" },
      ],
      hints: [
        'Fail fast: check the type, trim, test the shape, and throw one clear error.',
        'Anchor the pattern with ^ and $ so text around a valid SKU is rejected.',
        'Use explicit classes with counts: [A-Z]{3} and \\d{4}.',
      ],
      explanation:
        'This is the boundary guard from Errors & Modules with a regex as the shape check. The anchors are what reject "ABC-1234; DROP TABLE items": an unanchored test only asks whether a SKU appears somewhere. Counted classes reject 3- and 5-digit codes and lowercase letters, and throwing one TypeError keeps the caller\'s error handling simple.',
    })),
    pick('quantifiers-anchors', 'quiz-anchors', {
      options: [
        'Unanchored, "abc123" passes: digits appear somewhere',
        'The anchors only make matching faster; results are the same',
        'Unanchored `/\\d+/` is a syntax error in validation code',
        'They let the pattern match several lines of input at once',
      ],
    }),
    pick('quantifiers-anchors', 'quiz-plus-vs-star', {
      options: [
        '`b+` needs at least one b; `b*` also matches none',
        '`b+` always matches more b characters than `b*`',
        'They are identical in every regex engine',
        '`b*` is greedy and `b+` is lazy',
      ],
    }),
    pick('quantifiers-anchors', 'output-anchored'),
    pick('quantifiers-anchors', 'quiz-negated-class', {
      options: [
        'Any one character that is not a digit',
        'The literal characters ^, 0, -, and 9',
        'A whole string that contains no digits',
        'The start of the line followed by a digit',
      ],
    }),
    pick('quantifiers-anchors', 'is-zip'),
    pick('quantifiers-anchors', 'is-hex-color'),
    pick('quantifiers-anchors', 'is-username', {
      tier: 'core',
      starter: STUB('isUsername(s)'),
      hints: [
        'Anchor both ends so nothing else may come before or after.',
        'The first character has its own class ([a-z]); the rest share another.',
        'Count the rest with a bounded quantifier: 2 to 11 more characters is {2,11}.',
      ],
    }),
    pick('quantifiers-anchors', 'is-iso-shape'),
    pick('quantifiers-anchors', 'contains-ellipsis'),
    pick('quantifiers-anchors', 'card-anchors'),
    pick('quantifiers-anchors', 'card-quantifiers'),
    pick('quantifiers-anchors', 'card-dot-escape'),
    pick('quantifiers-anchors', 'card-shape-vs-range'),
    writtenEx({
      slug: 'explain-anchored-validators',
      title: 'Explain: anchored validators',
      tier: 'core',
      difficulty: 2,
      skills: ['regex'],
      prompt: 'In 2–3 sentences, explain what a validation regex for a username needs (anchors, classes, quantifiers) and why `/[a-z0-9_]+/` without anchors is a bug.',
      solution:
        'A validator must describe the whole value: ^ and $ anchors, explicit character classes for what is allowed, and bounded quantifiers such as {3,12} for the length. Without anchors, test() only asks whether a match appears somewhere, so "ok; DROP" or "<script>" passes as long as it contains one allowed character.',
      rubric: [
        { id: 'anchors', label: 'Names ^ and $ (the pattern must cover the whole string).' },
        { id: 'classes-counts', label: 'Names explicit classes and bounded quantifiers for the allowed characters and length.' },
        { id: 'why', label: 'Explains the why: unanchored test() accepts any string that merely contains a match.' },
      ],
      hints: ['What does /[a-z]+/.test("123abc!!!") return?'],
      explanation: 'Anchors turn "contains" into "is". Every other part of the pattern only matters once the pattern has to account for every character.',
    }),
    pick('quantifiers-anchors', 'has-whole-word'),
  ]
);

// ---------- Lesson 2: extract ----------

const extractLesson = lesson(
  'extract-with-groups',
  'Extract: capture groups, named groups and matchAll',
  `
## Pull fields out of text

Parentheses **capture**. Without the \`g\` flag, \`match\` returns the first match with its groups; with names, read them from \`m.groups\`:

\`\`\`js
const m = '2024-01-05'.match(/^(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})$/);
m.groups.year;  // '2024'
m[0];           // '2024-01-05' (the whole match); m[1] is '2024'
'no date'.match(/\\d+/); // null: always guard before reading groups
\`\`\`

Named groups survive edits to the pattern (adding a group does not renumber them) and say what each part is.

## Every match, with its groups

\`\`\`js
'a1 b22'.match(/\\d+/g);                         // ['1', '22']: strings only, no groups
[...'#js and #regex'.matchAll(/#(\\w+)/g)].map((m) => m[1]); // ['js', 'regex']
\`\`\`

\`matchAll\` needs the \`g\` flag and yields one match object per hit, each with its groups and \`index\`. Use it whenever you need more than the matched strings.

### Common mistakes

- Reading \`m[1]\` without checking \`m !== null\`.
- \`match(/.../g)\` and then expecting groups.
- Positional groups in a long pattern: one new \`(...)\` shifts every index. Name them, or use \`(?:...)\` for groups you do not need.
- Alternation without a group: \`/^cat|dog$/\` means \`(^cat)|(dog$)\`.
`,
  [
    pick('extract-with-groups', 'quiz-match-indexing', {
      options: [
        "'ab', what group 1 captured",
        "'ab-123', the whole match from index 0",
        "'123', the last group in the pattern",
        'undefined, since groups need the g flag',
      ],
    }),
    pick('extract-with-groups', 'quiz-named-access', {
      options: ['`m.groups.year`', '`m.year`', '`m[0].year`', '`m.get("year")`'],
    }),
    pick('extract-with-groups', 'quiz-match-g-shape', {
      options: [
        "`['1', '22']`, plain strings",
        "`['1']`, only the first match",
        "`[['1'], ['22']]`, each match with its groups",
        '`2`, the number of matches it found',
      ],
    }),
    pick('extract-with-groups', 'output-match-forms'),
    pick('extract-with-groups', 'parse-date-named', {
      tier: 'core',
      starter: STUB('parseDate(s)'),
      hints: [
        'Anchor the whole pattern and give each part a name: (?<year>\\d{4}).',
        'match returns null when there is no match; return null then.',
        'Read m.groups.year (a string) and convert with Number.',
      ],
    }),
    pick('extract-with-groups', 'extract-hashtags', {
      tier: 'core',
      starter: STUB('extractHashtags(s)'),
      hints: [
        'matchAll needs a regex with the g flag.',
        'Capture the word after the #: #(\\w+).',
        'Spread the iterator and map each match to its first group.',
      ],
    }),
    pick('extract-with-groups', 'split-version'),
    pick('extract-with-groups', 'get-extension'),
    pick('extract-with-groups', 'extract-numbers'),
    pick('extract-with-groups', 'count-occurrences'),
    pick('extract-with-groups', 'parse-log-line'),
    pick('extract-with-groups', 'card-match-groups'),
    pick('extract-with-groups', 'card-named-groups'),
    pick('extract-with-groups', 'card-match-vs-matchall'),
    pick('extract-with-groups', 'card-alternation-grouping'),
    writtenEx({
      slug: 'explain-named-groups',
      title: 'Explain: extracting with named groups',
      tier: 'core',
      difficulty: 2,
      skills: ['regex'],
      prompt: 'In 2–3 sentences, explain how to extract the fields of every "key=value" pair in a line, and why named groups and `matchAll` beat positional indexes and `match` with `g`.',
      solution:
        'Write an anchored or delimited pattern with named groups, such as (?<key>\\w+)=(?<value>\\S+), and loop over line.matchAll(re) with the g flag, reading m.groups.key and m.groups.value. match with g returns only the matched strings, without groups, and positional indexes shift whenever someone adds a group, so names keep the code correct and readable.',
      rubric: [
        { id: 'named', label: 'Uses named groups and reads m.groups.' },
        { id: 'matchall', label: 'Uses matchAll with the g flag to get every match with its groups.' },
        { id: 'why', label: 'Explains the why: match with g drops groups, and positional indexes break when groups are added.' },
      ],
      hints: ['What does "a=1 b=2".match(/(\\w+)=(\\w+)/g) return?'],
      explanation: 'Extraction code is read far more often than it is written; names make each field obvious and matchAll makes "every match" one loop.',
    }),
    pick('extract-with-groups', 'word-positions'),
  ]
);

// ---------- Lesson 3: replace ----------

const replaceLesson = lesson(
  'replacer-functions',
  'Replace: $<name> tokens and replacer functions',
  `
## Rewrite text

\`replace\` changes the **first** match; add the \`g\` flag (or use \`replaceAll\`) for every match. In the replacement string, \`$1\` and \`$<name>\` insert captured text:

\`\`\`js
'03/14/2024'.replace(/(?<m>\\d{2})\\/(?<d>\\d{2})\\/(?<y>\\d{4})/, '$<y>-$<m>-$<d>'); // '2024-03-14'
'aaa'.replace('a', 'b');   // 'baa': a string pattern replaces only the first one
'aaa'.replace(/a/g, 'b');  // 'bbb'
\`\`\`

## Computed replacements: pass a function

When the new text depends on the match (a number to double, a word to look up, text to escape), pass a function. It receives the match, then each group, then the index and the whole string; whatever it returns is inserted:

\`\`\`js
'1 and 20'.replace(/\\d+/g, (n) => String(Number(n) * 2)); // '2 and 40'
'Hi {name}!'.replace(/\\{(\\w+)\\}/g, (all, key) => vars[key] ?? all);
\`\`\`

\`split\` takes a regex too: \`'a, b,c'.split(/\\s*,\\s*/)\` gives \`['a', 'b', 'c']\` in one call.

### Common mistakes

- Forgetting \`g\`, so only the first match changes.
- Building the replacement with \`$1\` when it needs logic: use a function.
- Inserting user input into a pattern unescaped (\`new RegExp(word)\` with \`word = 'a+'\`).
- Removing "bad" characters (\`[,!?]\`) instead of keeping allowed ones (\`[^a-z0-9-]\`).
`,
  [
    pick('replacer-functions', 'quiz-replace-first', {
      options: [
        "'baa': a string pattern replaces only the first one",
        "'bbb': every occurrence is replaced",
        "'aab': the last occurrence is replaced",
        'It throws, because replace needs a regex',
      ],
    }),
    pick('replacer-functions', 'quiz-dollar-patterns', {
      options: [
        'Insert the text the first group captured',
        'Insert a literal dollar sign and a 1',
        'Repeat the whole match one more time',
        'Insert the first character of the match',
      ],
    }),
    pick('replacer-functions', 'quiz-replacer-args', {
      options: ['The full text of the current match', 'The first capture group only', 'The index of the match', 'The whole input string'],
    }),
    pick('replacer-functions', 'output-replace-forms'),
    pick('replacer-functions', 'output-split-replacer'),
    pick('replacer-functions', 'redact-digits'),
    pick('replacer-functions', 'swap-date-format'),
    pick('replacer-functions', 'double-numbers', {
      tier: 'core',
      starter: STUB('doubleNumbers(s)'),
      hints: [
        'Match every run of digits with a g regex.',
        'Pass a function as the replacement: it gets the matched text.',
        'Convert with Number, double it, and return a string.',
      ],
    }),
    pick('replacer-functions', 'censor-words', {
      tier: 'core',
      starter: STUB('censor(s, words)'),
      hints: [
        'Build one pattern from the list: words joined with | inside a group.',
        'Wrap it in word boundaries (\\b, written "\\\\b" inside a RegExp string) so "class" is not censored in "classic".',
        'Use the flags "gi" for every match in any case.',
      ],
    }),
    pick('replacer-functions', 'tokenize'),
    pick('replacer-functions', 'slugify'),
    pick('replacer-functions', 'card-replacement-tokens'),
    pick('replacer-functions', 'card-replacer-function'),
    pick('replacer-functions', 'card-allowlist'),
    writtenEx({
      slug: 'explain-replacer-functions',
      title: 'Explain: when to pass a function to replace',
      tier: 'core',
      difficulty: 2,
      skills: ['regex'],
      prompt: 'In 2–3 sentences, explain when a replacement string with `$1` or `$<name>` is enough, when you pass a function to `replace` instead, and what the function receives and returns.',
      solution:
        'A replacement string is enough when the new text only reorders or wraps captured text, such as $<y>-$<m>-$<d>. When it needs logic (arithmetic, a lookup, escaping), pass a function: it is called once per match with the match, then each group, and its return value is inserted. Use the g flag so every match is replaced.',
      rubric: [
        { id: 'tokens', label: 'Says $1 / $<name> cover reordering or wrapping captured text.' },
        { id: 'function', label: 'Says a function receives the match and its groups and returns the replacement.' },
        { id: 'why', label: 'Explains the why: computed replacements need logic a template cannot express (and g replaces every match).' },
      ],
      hints: ['How would you double every number in a sentence with only $1?'],
      explanation: 'The replacement string is a template; the function is code. Choose the template when it can say everything, the function when it cannot.',
    }),
    pick('replacer-functions', 'markdown-bold'),
  ]
);

// ---------- Lesson 4: anchors, lastIndex and ReDoS review ----------

const reviewValidationPr = reviewEx({
  slug: 'review-signup-validators',
  title: 'Review: signup validators',
  tier: 'core',
  skills: ['regex', 'crud-validation'],
  code: code`
    const EMAIL = /.+@.+/;
    const HANDLE = /^([a-z0-9]+-?)+$/;
    const ZIP = /^\\d{5}$/g;

    export function validateSignup(body) {
      const errors = [];
      if (!EMAIL.test(body.email)) errors.push('email');
      if (!HANDLE.test(body.handle)) errors.push('handle');
      if (!ZIP.test(body.zip)) errors.push('zip');
      return errors;
    }
  `,
  issues: [
    { match: 'const EMAIL', category: 'bug', note: 'No anchors and `.` on both sides: "x@y<script>" and "see me@ home" both pass. Anchor it and use classes, e.g. /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/, and cap the length.' },
    { match: 'const HANDLE', category: 'security', note: 'A nested quantifier, `([a-z0-9]+-?)+`: on "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!" the engine tries exponentially many splits (ReDoS) and one request pins a CPU. Use /^[a-z0-9]+(?:-[a-z0-9]+)*$/ and check the length first.' },
    { match: 'const ZIP', category: 'bug', note: 'The g flag makes `test()` remember `lastIndex`, so the same valid ZIP passes on one request and fails on the next. Drop the g.' },
  ],
  explanation: 'validateSignup itself is fine: it collects every error instead of stopping at the first. All three problems are in the patterns, which is where validation bugs hide.',
});

const reviewLesson = lesson(
  'redos-review',
  'Review: anchors, lastIndex and ReDoS',
  `
## Three ways a regex fails in production

**1. It is not anchored.** Covered in the first lesson; it is still the most common bug in review.

**2. It keeps state.** A regex with the \`g\` (or \`y\`) flag remembers \`lastIndex\` between calls. \`test()\` and \`exec()\` start from there, so a shared module-level \`/.../g\` alternates between true and false on the same input:

\`\`\`js
const re = /\\d/g;
re.test('a1'); // true  (lastIndex is now 2)
re.test('a1'); // false (search started at 2; lastIndex reset to 0)
\`\`\`

Use no \`g\` for \`test()\`; use \`matchAll\` or \`replace\` (which reset it) when you want every match.

**3. It backtracks catastrophically (ReDoS).** When a quantifier is nested inside another (\`(a+)+\`, \`(\\w+\\s?)+\`) and the input almost matches, the engine tries every way of splitting the input between them before failing: exponential time in the input length. One crafted 30-character request can pin a CPU core.

- Give each character **one** way to match: \`^[a-z0-9]+(?:-[a-z0-9]+)*$\` (the dash separates the runs) instead of \`^([a-z0-9]+-?)*$\`.
- Check the **length** before running the regex.
- Do not run user-supplied patterns; escape user text that goes into a pattern.

## Regex is not a parser

Tokens and single-line shapes are regex work. Quoted CSV fields, HTML and JSON have nesting and escapes; use a real parser (\`JSON.parse\`, a CSV library, the DOM).

### Review checklist

Anchored? Explicit classes? Bounded? A length cap first? No nested quantifiers? No \`g\` with \`test()\`? Not parsing a nested format?
`,
  [
    pick('redos-review', 'quiz-redos', {
      options: [
        'Nested quantifiers: exponentially many splits to try (ReDoS)',
        'The `^` anchor forces the engine to rescan the line from every position',
        '`\\w` does not match spaces, so the engine loops on the space characters',
        'Regex engines cannot handle any line longer than 32 characters',
      ],
    }),
    outputEx({
      slug: 'output-lastindex',
      code: code`
        const re = /\\d/g;
        console.log(re.test('a1'), re.lastIndex);
        console.log(re.test('a1'), re.lastIndex);
        console.log(re.test('a1'), re.lastIndex);
        console.log(/\\d/.test('a1'), /\\d/.test('a1'));
      `,
      difficulty: 2,
      skills: ['regex'],
      hints: ['With g, test() starts searching at lastIndex and moves it past each match.', 'A failed search resets lastIndex to 0.'],
      explanation:
        'The first call finds "1" at index 1 and leaves lastIndex at 2. The second starts at 2, finds nothing, returns false and resets lastIndex to 0, so the third call matches again. Without the g flag there is no state: both calls are true.',
    }),
    quiz({
      slug: 'quiz-lastindex-fix',
      prompt: 'A module exports `const CODE = /^[A-Z]{2}\\d{3}$/g;` and a handler calls `CODE.test(input)` per request. Some valid codes are rejected at random. What is the fix?',
      options: [
        'Remove the `g` flag',
        'Add the `i` flag as well',
        'Call `CODE.test(input)` twice and keep the last result',
        'Move the regex inside the handler and keep the `g` flag on it',
      ],
      answer: 0,
      skills: ['regex'],
      explanation:
        'The g flag makes test() resume from lastIndex, which the previous request left behind. A validator wants a stateless yes or no, so drop the g. Creating the regex per call also hides the bug, but it keeps a flag that has no purpose there; calling twice just alternates.',
    }),
    spotEx({
      slug: 'spot-unanchored-allowlist',
      title: 'An allowlist that allows too much',
      prompt: 'A security review finds that `?sort=title;DROP TABLE tasks` reaches the SQL string. Click the line that lets it through.',
      code: code`
        const SORTABLE = /created_at|title|due_date/;

        export function orderBy(query) {
          const column = query.sort ?? 'created_at';
          if (!SORTABLE.test(column)) throw new Error('bad sort column');
          return \`ORDER BY \${column}\`;
        }
      `,
      bugLines: [1],
      skills: ['regex', 'security'],
      hints: ['Which strings does the pattern accept besides the three column names?'],
      explanation:
        'The pattern on line 1 has no anchors, so any string that contains "title" passes. Anchor and group it, /^(?:created_at|title|due_date)$/, or better, compare against a Set of column names. The check on line 5 is in the right place; the pattern is what is wrong.',
    }),
    fnEx({
      slug: 'is-safe-tag',
      title: 'Rewrite a pattern that backtracks',
      prompt: code`
        A tag is lowercase letters and digits in runs joined by single dashes (\`release-2024\`, \`v2\`), at most 64 characters.
        The old check \`/^([a-z0-9]+-?)*$/\` hangs the server on input like \`'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!'\`.
        Export \`isSafeTag(s)\`: check the type and length first, then use a pattern without a nested quantifier.
      `,
      fn: 'isSafeTag',
      cases: [
        { args: ['release-2024'], expect: true },
        { args: ['v2'], expect: true },
        { args: ['a'], expect: true },
        { args: ['a'.repeat(64)], expect: true },
        { args: ['a'.repeat(65)], expect: false },
        { args: ['a--b'], expect: false },
        { args: ['-a'], expect: false },
        { args: ['a-'], expect: false },
        { args: ['Release'], expect: false },
        { args: [''], expect: false },
        { args: ['a'.repeat(40) + '!'], expect: false },
        { args: ['ab-'.repeat(20) + '!'], expect: false },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['regex', 'security'],
      starter: STUB('isSafeTag(s)'),
      solution: code`
        const TAG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

        export function isSafeTag(s) {
          return typeof s === 'string' && s.length <= 64 && TAG.test(s);
        }
      `,
      hints: [
        'Reject non-strings and anything longer than 64 characters before the regex runs.',
        'Make each character match in exactly one way: a run, then zero or more "dash plus run" groups.',
        '/^[a-z0-9]+(?:-[a-z0-9]+)*$/ cannot split a run two ways, because a dash is required between runs.',
      ],
      explanation:
        'In ([a-z0-9]+-?)* the dash is optional, so "aaaa" can be split into runs in exponentially many ways, and the engine tries them all when the final "!" makes the match fail. Requiring the dash between runs leaves one way to match, so the check is linear. The length cap bounds the work for any pattern, and an input that would have hung the old check now returns false at once (the grader would time out otherwise).',
    }),
    reviewValidationPr,
    pick('redos-review', 'quiz-why-not-split', {
      options: [
        'The quoted field has a comma, so split cuts it',
        'split cannot handle double-quote characters in a string',
        'CSV lines never contain commas, so the input is invalid',
        'split only works when the separator is whitespace',
      ],
    }),
    pick('redos-review', 'card-redos'),
    pick('redos-review', 'card-word-boundary'),
    writtenEx({
      slug: 'explain-redos',
      title: 'Explain: keeping a regex linear',
      tier: 'core',
      difficulty: 2,
      skills: ['regex', 'security'],
      prompt: 'In 2–3 sentences, explain what makes a pattern like `/^(\\w+\\s?)+$/` vulnerable to ReDoS and two things you do so a validation regex stays fast on hostile input.',
      solution:
        'Nested quantifiers give the engine many ways to split the same characters, and when the input nearly matches it backtracks through all of them, which is exponential in the length. I write patterns where each character can match one way, such as ^\\w+(?:\\s\\w+)*$, and I cap the input length before the regex runs (and never run user-supplied patterns).',
      rubric: [
        { id: 'cause', label: 'Names nested quantifiers / many ways to split the input as the cause.' },
        { id: 'fixes', label: 'Gives two defences: unambiguous patterns and a length cap (or no user patterns).' },
        { id: 'why', label: 'Explains the why: backtracking is exponential, so one short crafted input pins a CPU.' },
      ],
      hints: ['How many ways can "aaaa" be split between (a+)+?'],
      explanation: 'ReDoS is a denial of service from one request. A linear pattern plus a length cap makes the cost of a check proportional to a small, known input.',
    }),
  ]
);

const lessons = remapReviewOf([validateLesson, extractLesson, replaceLesson, reviewLesson]);

export default module_(MODULE, 'Regex Reference: Validate, Extract, Replace', lessons);
