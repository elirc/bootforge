import { lesson, module_, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import systemsLesson from './systems-view.mjs';

// ---------- Lesson 1: case-conversions ----------

const caseLesson = lesson(
  'case-conversions',
  'Case Conversions',
  `
## camelCase, snake_case, kebab-case

Identifiers encode word boundaries three common ways: capital letters (\`getUserName\`), underscores (\`max_retry_count\`), or dashes (\`font-size\`). Converting between them is a pair of moves you will use constantly: **find the boundary marker, rewrite it** — and both directions are one \`replace\` with a replacer function.

### Worked example

~~~js
// camel → snake: every capital becomes _lowercase
console.log('getUserName'.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase()));
// 'get_user_name'

// snake → camel: every _x becomes X
console.log('max_retry_count'.replace(/_([a-z0-9])/g, (m, c) => c.toUpperCase()));
// 'maxRetryCount'
~~~

Going *out of* camelCase, the boundary marker is the capital letter itself: match each one, and the replacer rebuilds it as an underscore plus its lowercase form. Going *into* camelCase, the marker is the underscore: the pattern \`_([a-z0-9])\` captures the character after each underscore, and the replacer returns just that character uppercased — the underscore is consumed by the match and never written back, which is how it disappears.

Note the asymmetry: camel→snake needs no capture (the whole match is the letter), while snake→camel captures because the replacement keeps only *part* of what was matched.

### Common mistakes

- Forgetting the \`g\` flag and converting only the first boundary.
- Writing \`'_$1'.toUpperCase()\` style replacement strings — string methods cannot run inside a replacement string; computing needs a replacer function.
- Assuming input convention: \`camelToSnake('XMLParser')\` has no lowercase letter before \`P\`... decide and document how acronyms behave.
`,
  [
    quiz({
      slug: 'quiz-boundary-markers',
      prompt: 'Converting camelCase to snake_case, what does the regex actually search for?',
      options: [
        'Each uppercase letter — the capitals ARE the word boundaries in camelCase',
        'Each underscore in the string',
        'Pairs of adjacent words',
        'The start of the string',
      ],
      answer: 0,
      hints: ['What marks where one word ends and the next begins in getUserName?'],
      explanation:
        'Every case convention marks word boundaries differently, and conversion means translating markers: in camelCase the marker is the capital letter, so /[A-Z]/g finds exactly the positions to rewrite as _letter. Going the other way, the marker is the underscore and the regex is /_([a-z0-9])/g. Identify the marker first and the conversion writes itself.',
      skills: ['case-conversion'],
    }),
    outputEx({
      slug: 'output-case-conversions',
      code: code`
        console.log('getUserName'.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase()));
        console.log('max_retry_count'.replace(/_(\\w)/g, (m, c) => c.toUpperCase()));
        console.log('font-size'.replace(/-(\\w)/g, (m, c) => c.toUpperCase()));
      `,
      hints: ['Line 1 rewrites capitals; lines 2 and 3 consume a marker and uppercase the next character.'],
      explanation:
        "Line one finds the two capitals U and N, replacing each with underscore + lowercase: 'get_user_name'. Lines two and three are the same algorithm with different markers: the match consumes '_r' (or '-s'), the capture keeps just the letter, and the replacer returns its uppercase form — so the marker vanishes and 'maxRetryCount' / 'fontSize' appear.",
      skills: ['case-conversion'],
    }),
    ...variants(
      [
        {
          slug: 'camel-to-snake',
          reviewOf: 'regex-text/text-algorithms/case-conversions/split-identifier',
          title: 'camelCase → snake_case',
          prompt:
            "Export `camelToSnake(s)` converting a camelCase identifier (starting lowercase) to snake_case: 'getUserName' → 'get_user_name'.",
          fn: 'camelToSnake',
          starter: "export function camelToSnake(s) {\n  // each capital becomes '_' + its lowercase form\n}\n",
          solution: code`
            export function camelToSnake(s) {
              return s.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
            }
          `,
          cases: [
            { args: ['getUserName'], expect: 'get_user_name' },
            { args: ['already'], expect: 'already' },
            { args: ['parseXml'], expect: 'parse_xml' },
            { args: ['a'], expect: 'a' },
          ],
          nudge: "Every uppercase letter marks a new word, so each one becomes an underscore plus its lowercase form.",
          hint: 'Match /[A-Z]/g; the replacer returns underscore plus the lowercased match.',
          why: "Each capital letter is a word-boundary marker, and the replacer translates it into snake_case's marker: an underscore, followed by the letter itself demoted to lowercase. Strings without capitals contain no markers, so they flow through unchanged — the no-op cases are free.",
          skills: ['case-conversion', 'regex-replace'],
        },
        {
          slug: 'snake-to-camel',
          title: 'snake_case → camelCase',
          prompt: "Export `snakeToCamel(s)`: 'max_retry_count' → 'maxRetryCount'. The underscores disappear.",
          fn: 'snakeToCamel',
          starter: 'export function snakeToCamel(s) {\n  // capture the character after each underscore\n}\n',
          solution: code`
            export function snakeToCamel(s) {
              return s.replace(/_([a-z0-9])/g, (m, c) => c.toUpperCase());
            }
          `,
          cases: [
            { args: ['max_retry_count'], expect: 'maxRetryCount' },
            { args: ['one'], expect: 'one' },
            { args: ['a_b_c'], expect: 'aBC' },
            { args: ['user_id'], expect: 'userId' },
          ],
          nudge: "Each underscore and the letter after it become one uppercase letter.",
          hint: 'The match consumes _x; returning just X uppercased deletes the underscore.',
          why: 'The subtlety is what gets consumed versus what gets kept: the match covers two characters (underscore + letter), but the replacer returns only the uppercased capture — replacing two characters with one is precisely how the underscore is deleted and the letter promoted in a single operation.',
          skills: ['case-conversion', 'regex-replace', 'capture-groups'],
        },
        {
          slug: 'kebab-to-camel',
          title: 'kebab-case → camelCase',
          prompt: "Export `kebabToCamel(s)` for CSS-style names: 'font-size' → 'fontSize', 'border-top-width' → 'borderTopWidth'.",
          fn: 'kebabToCamel',
          starter: 'export function kebabToCamel(s) {\n  // same algorithm as snake→camel, different marker\n}\n',
          solution: code`
            export function kebabToCamel(s) {
              return s.replace(/-([a-z0-9])/g, (m, c) => c.toUpperCase());
            }
          `,
          cases: [
            { args: ['font-size'], expect: 'fontSize' },
            { args: ['border-top-width'], expect: 'borderTopWidth' },
            { args: ['margin'], expect: 'margin' },
            { args: ['z-index'], expect: 'zIndex' },
          ],
          hint: 'Copy the snake→camel solution and change the marker character.',
          why: "This is the DOM's own conversion — CSS property names are kebab-case ('font-size') while their JavaScript style-object twins are camelCase (style.fontSize). The algorithm is identical to snake→camel with the marker swapped from _ to -, which is the real lesson: once you see conversions as marker rewriting, every new convention is a one-character edit.",
          skills: ['case-conversion', 'regex-replace'],
        },
        {
          slug: 'camel-to-kebab',
          title: 'camelCase → kebab-case',
          prompt: "Export `camelToKebab(s)`: 'fontSize' → 'font-size', 'borderTopWidth' → 'border-top-width'.",
          fn: 'camelToKebab',
          starter: "export function camelToKebab(s) {\n  // capitals become '-' + lowercase\n}\n",
          solution: code`
            export function camelToKebab(s) {
              return s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
            }
          `,
          cases: [
            { args: ['fontSize'], expect: 'font-size' },
            { args: ['borderTopWidth'], expect: 'border-top-width' },
            { args: ['margin'], expect: 'margin' },
          ],
          hint: 'Mirror image of camelToSnake with a dash instead of an underscore.',
          why: 'The reverse direction of kebabToCamel, and the mirror of camelToSnake: each capital is rewritten as the kebab marker plus its lowercase self. Together the four converters show the full symmetry — two marker-to-capital rules and two capital-to-marker rules cover every pair of the three conventions.',
          skills: ['case-conversion', 'regex-replace'],
        },
        {
          slug: 'title-case',
          title: 'Title-case a phrase',
          prompt:
            "Export `titleCase(s)` that lowercases everything, then capitalizes the first letter of each space-separated word: 'THE QUICK fox' → 'The Quick Fox'.",
          fn: 'titleCase',
          starter: 'export function titleCase(s) {\n  // normalize to lowercase FIRST, then promote word-initial letters\n}\n',
          solution: code`
            export function titleCase(s) {
              return s.toLowerCase().replace(/\\b[a-z]/g, (c) => c.toUpperCase());
            }
          `,
          cases: [
            { args: ['hello world'], expect: 'Hello World' },
            { args: ['THE QUICK FOX'], expect: 'The Quick Fox' },
            { args: ['a'], expect: 'A' },
            { args: ['mixed CASE input'], expect: 'Mixed Case Input' },
          ],
          nudge: "Lowercase the whole string first, then uppercase the first letter of each word.",
          hint: 'Without the initial toLowerCase, "QUICK" would stay all-caps.',
          why: "Order is the point: capitalizing word-initial letters fixes only the first character of each word, so 'QUICK' must first be flattened to 'quick' or it stays shouting. Normalize-then-decorate — flatten to a known state, then apply the formatting rule — is a pattern that recurs in every text pipeline, not just case work.",
          skills: ['case-conversion', 'regex-replace'],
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
      slug: 'split-identifier',
      title: 'Challenge: split any identifier',
      prompt:
        "Export `splitIdentifier(s)` that splits an identifier in ANY convention — camelCase, snake_case, kebab-case, or mixed — into an array of lowercase words: 'getUserName' → ['get','user','name'], 'font-size' → ['font','size'].",
      fn: 'splitIdentifier',
      difficulty: 3,
      starter: code`
        export function splitIdentifier(s) {
          // 1. insert a space at each lowercase→uppercase boundary
          // 2. split on runs of dashes/underscores/spaces
          // 3. lowercase the words, drop any empties
        }
      `,
      solution: code`
        export function splitIdentifier(s) {
          return s
            .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
            .split(/[-_\\s]+/)
            .map((w) => w.toLowerCase())
            .filter(Boolean);
        }
      `,
      cases: [
        { args: ['getUserName'], expect: ['get', 'user', 'name'] },
        { args: ['max_retry_count'], expect: ['max', 'retry', 'count'] },
        { args: ['font-size'], expect: ['font', 'size'] },
        { args: ['parseJsonFile'], expect: ['parse', 'json', 'file'] },
        { args: ['a'], expect: ['a'] },
      ],
      hints: [
        'A camel boundary is a lowercase/digit immediately followed by an uppercase — two groups, reinserted with a space between: $1 $2.',
        'After that insertion, EVERY convention uses a separator character; one split handles them all.',
        'Lowercase and filter(Boolean) finish the normalization.',
      ],
      explanation:
        "The strategy is unification: camelCase is the odd one out (its boundaries are invisible characters-pairs, not separators), so step one makes it look like the others by inserting a space wherever a lowercase or digit touches an uppercase — the two-group capture with '$1 $2' keeps both characters and injects the space between them. From there a single split on [-_\\s]+ handles every convention at once, including mixed ones. Normalize the exotic case into the common case, then solve the common case once — a strategy worth stealing for problems far beyond identifiers.",
      skills: ['case-conversion', 'regex-split', 'capture-groups'],
    }),
  ]
);

// ---------- Lesson 2: wrap-and-truncate ----------

const wrapLesson = lesson(
  'wrap-and-truncate',
  'Wrapping & Truncating',
  `
## Fitting text into a box

UI text has budgets: a card title gets one line, a preview gets 120 characters, a terminal gets 80 columns. Two families of tools fit text to budget: **truncation** (cut and mark the cut) and **wrapping** (break into lines at word boundaries).

### Worked example

~~~js
function truncate(s, max) {
  return s.length <= max ? s : s.slice(0, max - 1) + '…';
}
console.log(truncate('hello world', 8)); // 'hello w…'
console.log(truncate('hi', 8));          // 'hi'
~~~

The contract is "the result never exceeds \`max\` characters" — so when cutting, slice to \`max - 1\` and spend the saved character on the ellipsis. Off-by-one bugs here are legion: slicing to \`max\` *then* appending gives a string of \`max + 1\` characters that overflows the very box it was written for. And short strings must pass through untouched — appending \`…\` to text that already fits is a classic regression.

Greedy word wrap builds lines word by word: start a line, and while the next word still fits within the width (counting the joining space), append it; otherwise finish the line and start a new one with that word. Words longer than the width get a line of their own — breaking *inside* a word is a different, rarer requirement.

### Common mistakes

- \`slice(0, max) + '…'\` — one character over budget.
- Truncating strings that already fit.
- Forgetting the joining space when measuring: \`current.length + word.length\` is one short; the test is \`current + ' ' + word\`.
`,
  [
    quiz({
      slug: 'quiz-truncate-budget',
      prompt: "truncate('abcdefghij', 8) must return at most 8 characters including the '…'. Which slice is correct?",
      options: [
        "s.slice(0, 7) + '…' — 7 characters plus the ellipsis is exactly 8",
        "s.slice(0, 8) + '…' — slice to the limit, then append",
        "s.slice(0, 8) — the ellipsis is optional",
        "s.slice(1, 8) + '…' — drop the first character to make room instead",
      ],
      answer: 0,
      hints: ['Count the characters of each candidate result.'],
      explanation:
        "The ellipsis is part of the output, so it must be part of the budget: 7 sliced characters + 1 ellipsis = 8. Slicing to 8 and then appending produces 9 characters — the string overflows the exact limit it was truncated for, which defeats the whole purpose. This is the canonical truncation off-by-one.",
      skills: ['text-algorithms'],
    }),
    quiz({
      slug: 'quiz-indent-anchor',
      prompt: 'What does the pattern /^/gm match, as used in s.replace(/^/gm, "  ")?',
      options: [
        'The zero-width start of every line — so the replace inserts spaces at each line start',
        'Only the very beginning of the string',
        'Every empty line',
        'Nothing — an empty pattern is a syntax error',
      ],
      answer: 0,
      hints: ['m re-aims ^ at line starts; a zero-width match inserts rather than replaces.'],
      explanation:
        'With the m flag, ^ matches at the start of the string AND after every newline; with g, replace visits all of those positions. The pattern consumes no characters, so the replacement is pure insertion — two spaces pushed in at each line start. Zero-width replace targets are the standard trick for per-line prefixing.',
      skills: ['text-algorithms', 'regex-flags'],
    }),
    outputEx({
      slug: 'output-truncate',
      code: code`
        function truncate(s, max) {
          return s.length <= max ? s : s.slice(0, max - 1) + '…';
        }
        console.log(truncate('hello world', 8));
        console.log(truncate('hi', 8));
        console.log(truncate('abcdefgh', 8));
      `,
      hints: ['Only strings LONGER than max get cut; count what survives the slice.'],
      explanation:
        "'hello world' (11 chars) exceeds 8, so it is sliced to 7 characters — 'hello w' — plus the ellipsis: 'hello w…', exactly 8. 'hi' fits and passes through unchanged. 'abcdefgh' is exactly 8 characters, and the <= comparison means 'exactly at the limit' also passes untouched — the boundary case that separates correct truncation from off-by-one truncation.",
      skills: ['text-algorithms'],
    }),
    ...variants(
      [
        {
          slug: 'truncate-chars',
          title: 'Truncate to a character budget',
          prompt:
            "Export `truncateChars(s, max)` returning `s` unchanged when it has at most `max` characters, otherwise the first max-1 characters plus '…' (the single-character ellipsis), for a total of exactly `max`.",
          fn: 'truncateChars',
          starter: "export function truncateChars(s, max) {\n  // short strings pass through; long ones: slice(0, max - 1) + '…'\n}\n",
          solution: code`
            export function truncateChars(s, max) {
              return s.length <= max ? s : s.slice(0, max - 1) + '…';
            }
          `,
          cases: [
            { args: ['hello world', 8], expect: 'hello w…' },
            { args: ['hi', 10], expect: 'hi' },
            { args: ['abc', 3], expect: 'abc' },
            { args: ['abcd', 3], expect: 'ab…' },
          ],
          nudge: "The ellipsis counts towards max, so the cut text must be shorter than max.",
          hint: 'The ellipsis spends one character of the budget: slice to max - 1.',
          why: "Two branches, both contractual: text within budget is returned byte-for-byte (no gratuitous ellipsis), and text over budget comes back at exactly max characters with the ellipsis included in the count. The 'abc', 3 case guards the boundary — at exactly the limit, nothing should change.",
          skills: ['text-algorithms'],
        },
        {
          slug: 'truncate-words',
          reviewOf: 'regex-text/text-algorithms/wrap-and-truncate/word-wrap',
          title: 'Truncate to a word budget',
          prompt:
            "Export `truncateWords(s, maxWords)` that returns `s` unchanged when it has at most `maxWords` whitespace-separated words, otherwise the first `maxWords` words joined by single spaces with '…' appended directly after the last word.",
          fn: 'truncateWords',
          starter: 'export function truncateWords(s, maxWords) {\n  // split on /\\s+/, compare counts, slice and rejoin\n}\n',
          solution: code`
            export function truncateWords(s, maxWords) {
              const words = s.trim().split(/\\s+/);
              if (words.length <= maxWords) return s;
              return words.slice(0, maxWords).join(' ') + '…';
            }
          `,
          cases: [
            { args: ['one two three four', 2], expect: 'one two…' },
            { args: ['one two', 5], expect: 'one two' },
            { args: ['one', 1], expect: 'one' },
            { args: ['a b c', 3], expect: 'a b c' },
          ],
          nudge: "Count words rather than characters, and return the string unchanged when there are not too many.",
          hint: 'Split on /\\s+/ after trimming; slice the array, join, append the ellipsis.',
          why: 'Word truncation never cuts mid-word, which reads better in previews than character truncation. The regex split absorbs messy multi-space gaps, and the under-budget branch returns the ORIGINAL string, preserving its exact spacing — rebuilding it from the words would silently normalize whitespace the caller never asked you to touch.',
          skills: ['text-algorithms', 'regex-split'],
        },
        {
          slug: 'indent-lines',
          title: 'Indent every line',
          prompt:
            'Export `indentLines(s, n)` that inserts `n` spaces at the start of EVERY line of `s` (including empty lines), preserving the line structure.',
          fn: 'indentLines',
          starter: "export function indentLines(s, n) {\n  // /^/gm matches each line start; replace inserts there\n}\n",
          solution: code`
            export function indentLines(s, n) {
              return s.replace(/^/gm, ' '.repeat(n));
            }
          `,
          cases: [
            { args: ['a\nb', 2], expect: '  a\n  b' },
            { args: ['solo', 1], expect: ' solo' },
            { args: ['x\ny\nz', 3], expect: '   x\n   y\n   z' },
          ],
          nudge: "Insert spaces at the start of every line, empty lines included, without removing anything.",
          hint: "The zero-width /^/gm trick: nothing is removed, ' '.repeat(n) is inserted at each line start.",
          why: "Because ^ with the m flag is a zero-width match at each line start, replace cannot remove anything — it can only insert the replacement at every matching position. One line of code indents any number of lines. The alternative — split, map with concatenation, join — works too, but the anchored insert expresses 'at each line start, add this' directly.",
          skills: ['text-algorithms', 'regex-flags'],
        },
        {
          slug: 'clamp-lines',
          title: 'Keep the first N lines',
          prompt:
            'Export `clampLines(s, maxLines)` that returns only the first `maxLines` lines of `s` joined with \\n. Handle both \\n and \\r\\n input line endings (output uses \\n).',
          fn: 'clampLines',
          starter: 'export function clampLines(s, maxLines) {\n  // split portably, slice, rejoin\n}\n',
          solution: code`
            export function clampLines(s, maxLines) {
              return s.split(/\\r?\\n/).slice(0, maxLines).join('\\n');
            }
          `,
          cases: [
            { args: ['a\nb\nc', 2], expect: 'a\nb' },
            { args: ['a', 3], expect: 'a' },
            { args: ['l1\nl2\nl3\nl4', 1], expect: 'l1' },
            { args: ['a\r\nb\r\nc', 2], expect: 'a\nb' },
          ],
          nudge: "Split into lines in a way that handles both endings, keep the first maxLines, and join with \\n.",
          hint: 'split(/\\r?\\n/) → slice(0, maxLines) → join with plain \\n.',
          why: 'A split-transform-join pipeline where the transform is just slice: split normalizes both line-ending styles into an array, slice applies the budget (and is safely a no-op when the text is already short enough), and the join emits clean \\n endings regardless of what came in — clamping and normalizing in one pass.',
          skills: ['text-algorithms', 'regex-split'],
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
      slug: 'word-wrap',
      title: 'Challenge: greedy word wrap',
      prompt:
        'Export `wordWrap(s, width)` that wraps text to `width` columns using the greedy algorithm: words (split on whitespace) are packed onto a line while they fit (counting single joining spaces); a word that does not fit starts a new line; a word longer than `width` gets its own line, unbroken. Return an ARRAY of lines; empty input gives [].',
      fn: 'wordWrap',
      difficulty: 3,
      starter: code`
        export function wordWrap(s, width) {
          // const words = s.split(/\\s+/).filter(Boolean);
          // build lines: extend the current line while (current + ' ' + word) fits
        }
      `,
      solution: code`
        export function wordWrap(s, width) {
          const words = s.split(/\\s+/).filter(Boolean);
          const lines = [];
          let current = '';
          for (const w of words) {
            if (!current) current = w;
            else if ((current + ' ' + w).length <= width) current += ' ' + w;
            else {
              lines.push(current);
              current = w;
            }
          }
          if (current) lines.push(current);
          return lines;
        }
      `,
      cases: [
        { args: ['the quick brown fox', 10], expect: ['the quick', 'brown fox'] },
        { args: ['a bb ccc', 3], expect: ['a', 'bb', 'ccc'] },
        { args: ['short', 10], expect: ['short'] },
        { args: ['', 5], expect: [] },
        { args: ['extraordinarily big', 5], expect: ['extraordinarily', 'big'] },
      ],
      hints: [
        'Keep a current-line string; a word either extends it (with a space) or finishes it and starts the next.',
        "Measure with the space included: (current + ' ' + w).length <= width.",
        'After the loop, the last line is still in `current` — push it. Oversized words land via the !current branch.',
      ],
      explanation:
        "Greedy wrapping is the algorithm terminals and text editors actually use: take each word, extend the current line when the word plus its joining space still fits, otherwise emit the line and start fresh. Two boundary behaviors do most of the correctness work. Measuring (current + ' ' + w) counts the joining space — measuring lengths separately is off by one. And an oversized word arrives when current is empty (the previous line was just flushed, or we are at the start), so the !current branch accepts it unconditionally and it occupies a line alone — the algorithm degrades gracefully instead of looping or splitting the word. The final push handles the last line, which the loop never flushes.",
      skills: ['text-algorithms'],
    }),
  ]
);

// ---------- Lesson 3: normalize-and-compare ----------

const compareLesson = lesson(
  'normalize-and-compare',
  'Normalizing & Comparing Text',
  `
## Equal after cleanup

Is \`"  Hello,   WORLD!"\` the same as \`"hello world"\`? For search, deduplication, and matching user input, the answer should usually be *yes* — which means comparing **normalized forms**: lowercase both, strip punctuation, collapse whitespace, trim. Normalize both sides with the *same* function, then compare with plain \`===\`.

### Worked example

~~~js
function norm(s) {
  return s.toLowerCase().replace(/[^a-z0-9\\s]/g, '').replace(/\\s+/g, ' ').trim();
}
console.log(norm('  Hello,   WORLD!  '));              // 'hello world'
console.log(norm('hello world') === norm('Hello,   World')); // true
~~~

The pipeline runs lowercase → allowlist strip → whitespace collapse → trim, in that order (the allowlist assumes lowercase; the trim cleans what the collapse leaves at the edges). Every string that "means the same" lands on the identical normal form, so comparison becomes trivial.

Beyond equality, text comparison has classic small algorithms: **common prefix** (walk both strings while characters agree), **Hamming-style difference counting** (count positions that differ), and **word-level comparison** (normalize, split into words, compare sets or counts). Each is a loop or a set operation over normalized pieces — the regex work is in the normalization, and the algorithm works on its output.

### Common mistakes

- Normalizing one side only — the comparison silently becomes order-dependent.
- Collapsing whitespace before stripping punctuation that *becomes* whitespace-adjacent, leaving double spaces (order the pipeline deliberately).
- Comparing word arrays with === (arrays compare by reference; compare joined strings, lengths, or element by element).
`,
  [
    quiz({
      slug: 'quiz-normalize-both',
      prompt: 'To check whether user input matches a stored title ignoring case, spacing, and punctuation, what is the right structure?',
      options: [
        'One normalize(s) function applied to BOTH strings, then ===',
        'Lowercase the input only — stored data is already clean',
        'A regex that matches the two strings against each other',
        'Compare the lengths first; equal lengths mean equal strings',
      ],
      answer: 0,
      hints: ['Symmetry: whatever cleanup one side gets, the other needs too.'],
      explanation:
        'Normalization must be symmetric: both strings go through the identical function so every "equivalent" form maps to one canonical form, and then plain equality does the comparison. Trusting one side to be pre-clean breaks the moment someone edits stored data by hand — and regexes compare a string against a pattern, not two strings against each other.',
      skills: ['normalization'],
    }),
    outputEx({
      slug: 'output-normalize',
      code: code`
        function norm(s) {
          return s.toLowerCase().replace(/[^a-z0-9\\s]/g, '').replace(/\\s+/g, ' ').trim();
        }
        console.log(norm('  Hello,   WORLD!  '));
        console.log(norm('hello world') === norm('Hello,   World'));
      `,
      hints: ['Follow the pipeline: lowercase, strip punctuation, collapse spaces, trim.'],
      explanation:
        "The messy string flows through the four steps: lowercased, comma and bang deleted by the allowlist, triple space collapsed to one, edges trimmed — landing on 'hello world'. The second line proves the point of it all: two visually different strings normalize to the same canonical form, so === finally answers the question you actually meant to ask.",
      skills: ['normalization'],
    }),
    ...variants(
      [
        {
          slug: 'normalize-text',
          title: 'A canonical form',
          prompt:
            'Export `normalizeText(s)`: lowercase, remove every character that is not a lowercase letter, digit, or whitespace, collapse whitespace runs to single spaces, and trim. "  Hello,   WORLD!  " → "hello world".',
          fn: 'normalizeText',
          starter: 'export function normalizeText(s) {\n  // lowercase → allowlist → collapse → trim\n}\n',
          solution: code`
            export function normalizeText(s) {
              return s.toLowerCase().replace(/[^a-z0-9\\s]/g, '').replace(/\\s+/g, ' ').trim();
            }
          `,
          cases: [
            { args: ['  Hello,   WORLD!  '], expect: 'hello world' },
            { args: ['a  b'], expect: 'a b' },
            { args: ['Already clean'], expect: 'already clean' },
            { args: ['!!!'], expect: '' },
          ],
          nudge: "Order matters: lowercase first so the character filter only has to allow lowercase letters.",
          hint: 'Same pipeline as the lesson: four steps, in exactly that order.',
          why: "Each step feeds the next: lowercasing first lets the allowlist be [^a-z0-9\\s]; stripping before collapsing means punctuation deletion cannot leave new double spaces behind; trimming last cleans whatever the collapse left at the edges. The '!!!' case is the degenerate input — all punctuation normalizes to the empty string, which is the honest canonical form of 'no text content'.",
          skills: ['normalization', 'regex-replace'],
        },
        {
          slug: 'word-frequency',
          reviewOf: 'regex-text/text-algorithms/normalize-and-compare/shared-words',
          title: 'Count word frequencies',
          prompt:
            'Export `wordFrequency(s)` returning an object that maps each lowercase word ([a-z0-9]+ runs after lowercasing) to how many times it appears. Empty input gives {}.',
          fn: 'wordFrequency',
          starter: 'export function wordFrequency(s) {\n  // match all words, then tally into an object\n}\n',
          solution: code`
            export function wordFrequency(s) {
              const counts = {};
              for (const w of s.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
                counts[w] = (counts[w] ?? 0) + 1;
              }
              return counts;
            }
          `,
          cases: [
            { args: ['the cat and the dog'], expect: { the: 2, cat: 1, and: 1, dog: 1 } },
            { args: ['Go go GO'], expect: { go: 3 } },
            { args: [''], expect: {} },
            { args: ['a b a'], expect: { a: 2, b: 1 } },
          ],
          nudge: "Extract the words first, then tally them in an object. Empty input has no matches.",
          hint: 'Extract with match(/[a-z0-9]+/g) ?? [], then counts[w] = (counts[w] ?? 0) + 1.',
          why: "Frequency counting composes two idioms from earlier lessons: extract-all-words (lowercase, match, null-guard) and the tally loop, where (counts[w] ?? 0) + 1 handles a word's first appearance without a separate existence check. Lowercasing before matching is what folds 'Go', 'go', and 'GO' into one key — normalization applied before counting, exactly as the lesson prescribes.",
          skills: ['normalization', 'regex-match', 'data-transformation'],
        },
        {
          slug: 'common-prefix',
          title: 'Longest common prefix',
          prompt:
            "Export `commonPrefix(a, b)` returning the longest string that both `a` and `b` start with — '' when they differ from the first character.",
          fn: 'commonPrefix',
          starter: 'export function commonPrefix(a, b) {\n  // walk both strings while the characters agree\n}\n',
          solution: code`
            export function commonPrefix(a, b) {
              let i = 0;
              while (i < a.length && i < b.length && a[i] === b[i]) i++;
              return a.slice(0, i);
            }
          `,
          cases: [
            { args: ['flower', 'flow'], expect: 'flow' },
            { args: ['dog', 'race'], expect: '' },
            { args: ['same', 'same'], expect: 'same' },
            { args: ['interspecies', 'interstellar'], expect: 'inters' },
          ],
          nudge: "Walk both strings from the start and stop at the first difference or at the end of the shorter one.",
          hint: 'Advance an index while both strings have that position and the characters match.',
          why: 'A pure pointer walk: advance while both strings still have characters and those characters agree; the index where the walk stops is the prefix length, and one slice produces the answer. The three loop conditions each guard a real case — a being shorter, b being shorter, or a genuine mismatch — and identical strings simply exhaust the loop and return everything.',
          skills: ['text-algorithms'],
        },
        {
          slug: 'hamming-distance',
          title: 'Count differing positions',
          prompt:
            'Export `hammingDistance(a, b)` returning the number of positions where `a` and `b` have different characters, plus the length difference when one is longer (extra characters each count as one difference).',
          fn: 'hammingDistance',
          starter: 'export function hammingDistance(a, b) {\n  // compare up to the shorter length; add the overhang\n}\n',
          solution: code`
            export function hammingDistance(a, b) {
              const minLen = Math.min(a.length, b.length);
              let diff = Math.abs(a.length - b.length);
              for (let i = 0; i < minLen; i++) {
                if (a[i] !== b[i]) diff++;
              }
              return diff;
            }
          `,
          cases: [
            { args: ['karolin', 'kathrin'], expect: 3 },
            { args: ['abc', 'abc'], expect: 0 },
            { args: ['abc', 'abd'], expect: 1 },
            { args: ['abc', 'ab'], expect: 1 },
          ],
          nudge: "Two kinds of difference: mismatched characters where both strings have a position, plus the extra length.",
          hint: 'Start diff at the length difference, then add one per mismatched position in the shared range.',
          why: 'Position-by-position comparison over the shared range counts substitutions; seeding the counter with the length difference charges one difference per unmatched trailing character, extending classic Hamming distance (defined only for equal lengths) to a sensible total ordering for unequal ones. This differ-count is the primitive behind similarity scores and fuzzy matching.',
          skills: ['text-algorithms'],
        },
        {
          slug: 'changed-lines',
          title: 'Diff-style changed lines',
          prompt:
            'Export `changedLines(before, after)` where both strings have the SAME number of lines. Return an array of the 1-based line numbers whose text differs. Handle \\n and \\r\\n endings.',
          fn: 'changedLines',
          starter: 'export function changedLines(before, after) {\n  // split both, compare position by position, collect 1-based indexes\n}\n',
          solution: code`
            export function changedLines(before, after) {
              const a = before.split(/\\r?\\n/);
              const b = after.split(/\\r?\\n/);
              const out = [];
              for (let i = 0; i < a.length; i++) {
                if (a[i] !== b[i]) out.push(i + 1);
              }
              return out;
            }
          `,
          cases: [
            { args: ['a\nb\nc', 'a\nx\nc'], expect: [2] },
            { args: ['a', 'a'], expect: [] },
            { args: ['a\nb', 'x\ny'], expect: [1, 2] },
            { args: ['one\r\ntwo', 'one\ntwo'], expect: [] },
          ],
          nudge: "Split both texts into lines the same way, compare them position by position, and report 1-based numbers.",
          hint: 'Split portably with /\\r?\\n/, then a positional comparison loop; report i + 1.',
          why: "This is the heart of a side-by-side diff for same-length texts: line up both line arrays and report where they disagree, 1-based because every editor and diff tool numbers lines from 1. The portable split also makes the comparison ending-agnostic — the last case has identical CONTENT in different line-ending styles, and reporting a phantom change there would be a bug real diff tools take care to avoid.",
          skills: ['text-algorithms', 'regex-split'],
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
      slug: 'shared-words',
      title: 'Challenge: shared vocabulary',
      prompt:
        'Export `sharedWords(a, b)` returning a sorted array of the distinct words (lowercased [a-z0-9]+ runs) that appear in BOTH texts. "The cat sat" and "a cat ran" share ["cat"].',
      fn: 'sharedWords',
      difficulty: 3,
      starter: code`
        export function sharedWords(a, b) {
          // normalize each text to a Set of words, intersect, sort
        }
      `,
      solution: code`
        export function sharedWords(a, b) {
          const words = (s) => new Set(s.toLowerCase().match(/[a-z0-9]+/g) ?? []);
          const setA = words(a);
          const setB = words(b);
          return [...setA].filter((w) => setB.has(w)).sort();
        }
      `,
      cases: [
        { args: ['The cat sat', 'a cat ran'], expect: ['cat'] },
        { args: ['Hello world', 'HELLO there'], expect: ['hello'] },
        { args: ['abc def', 'xyz'], expect: [] },
        { args: ['b a c', 'c a b'], expect: ['a', 'b', 'c'] },
      ],
      hints: [
        'A helper turning one text into a Set of normalized words keeps the function symmetric.',
        'Intersection: spread one set, filter by membership in the other.',
        'Sort the result — set iteration order is insertion order, not alphabetical.',
      ],
      explanation:
        "The pipeline is normalize → set → intersect → sort, and each stage has a reason. Sets deduplicate ('cat' twice in one text is still one shared word) and give O(1) membership checks for the filter-based intersection. Lowercasing during extraction is what lets 'Hello' meet 'HELLO'. And the final sort matters for the contract: Set iteration follows insertion order — whatever order words appeared in text A — so without sorting, the result would depend on word order in the input, making the function's output unstable for callers and tests alike.",
      skills: ['normalization', 'text-algorithms', 'data-transformation'],
    }),
  ]
);

export default module_('text-algorithms', 'Text Algorithms', [caseLesson, wrapLesson, compareLesson, systemsLesson]);
