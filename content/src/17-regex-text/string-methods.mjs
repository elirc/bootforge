import { lesson, module_, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson 1: finding-all-matches ----------

const matchingLesson = lesson(
  'finding-all-matches',
  'match & matchAll',
  `
## One match or all of them

\`str.match(re)\` behaves in two completely different ways depending on the \`g\` flag. Without \`g\`, you get the *first* match with its capture groups (or \`null\`). With \`g\`, you get an array of **every full match as plain strings** — the capture groups are silently dropped. When you need all matches *and* their groups, use \`str.matchAll(re)\` (the regex must have \`g\`): it returns an iterator of full match objects, each with groups and an \`index\` property.

### Worked example

~~~js
const s = 'a1 b22 c333';
console.log(s.match(/\\d+/));          // ['1', index: 1, ...] — first only
console.log(s.match(/\\d+/g));         // ['1', '22', '333']
console.log(s.match(/x/g));            // null
for (const m of s.matchAll(/([a-z])(\\d+)/g)) {
  console.log(m[1], m[2], m.index);    // 'a' '1' 0 — then 'b' '22' 3 ...
}
~~~

Line one, without \`g\`: a single match object for \`1\`. Line two, with \`g\`: all three digit runs, strings only. Line three is the trap that crashes production code: no match means \`null\`, so \`s.match(/x/g).length\` throws — guard it with \`?? []\`. The \`matchAll\` loop gets the best of both worlds: every match, each with its letter group, digit group, and position.

### Common mistakes

- Calling \`.length\` or \`.map\` on a \`match\` result without the \`?? []\` null guard.
- Expecting groups from \`match\` with \`g\` — it returns full-match strings only.
- Passing a regex without \`g\` to \`matchAll\` — it throws a TypeError.
`,
  [
    quiz({
      slug: 'quiz-match-g-shape',
      prompt: "What does 'a1 b22'.match(/\\d+/g) return?",
      options: [
        "['1', '22'] — every full match, as plain strings",
        "['1'] — only the first match",
        "[['1'], ['22']] — each match as an array with its groups",
        "2 — the number of matches",
      ],
      answer: 0,
      hints: ['With g, match collects all full matches but drops group details.'],
      explanation:
        "With the g flag, match returns a simple array of every full match — here the two digit runs '1' and '22'. Capture groups, index positions, and all other details are dropped; if you need those for every match, matchAll is the tool.",
      skills: ['regex-match', 'regex-flags', 'regex-basics'],
    }),
    quiz({
      slug: 'quiz-match-null',
      prompt: "Why does `s.match(/\\d+/g).length` sometimes throw a TypeError?",
      options: [
        'When nothing matches, match returns null — and null has no .length',
        'The g flag makes match return a number',
        '.length only works on strings, so the returned array of matches has none',
        'match throws whenever the string is empty',
      ],
      answer: 0,
      hints: ['What does match return when there are zero matches? Not an empty array.'],
      explanation:
        "match signals 'no matches' with null rather than an empty array, so chaining .length (or .map) onto it crashes exactly when the input has no matches — the case you forgot to test. The standard guard is (s.match(re) ?? []).length, which turns the null into a safe empty array.",
      skills: ['regex-match', 'regex-basics'],
    }),
    outputEx({
      slug: 'output-match-forms',
      code: code`
        const s = 'cats and dogs and birds';
        console.log(s.match(/and/g).length);
        console.log(s.match(/\\w+s\\b/g).join('|'));
        console.log('no digits here'.match(/\\d+/g));
      `,
      hints: ['The second pattern wants word characters ending in s at a word boundary.'],
      explanation:
        "The first line counts the two occurrences of 'and'. The second collects every word ending in s — 'cats', 'dogs', 'birds' — because \\w+s\\b requires an s right before a word boundary ('and' ends in d, so it is skipped). The third prints null: with zero matches, match with g does not return an empty array, it returns null.",
      skills: ['regex-match', 'regex-basics'],
    }),
    ...variants(
      [
        {
          slug: 'extract-numbers',
          title: 'Extract every number',
          prompt:
            'Export `extractNumbers(s)` that returns an array of every run of digits in `s`, converted to numbers. Return [] when there are none (so "007" yields [7]).',
          fn: 'extractNumbers',
          starter: 'export function extractNumbers(s) {\n  // match all digit runs, guard the null, map Number\n}\n',
          solution: code`
            export function extractNumbers(s) {
              return (s.match(/\\d+/g) ?? []).map(Number);
            }
          `,
          cases: [
            { args: ['a1 b22 c333'], expect: [1, 22, 333] },
            { args: ['none'], expect: [] },
            { args: ['007'], expect: [7] },
            { args: [''], expect: [] },
          ],
          nudge: "Find every run of digits, handle the no-match case, and convert each run to a number.",
          hint: 'The pipeline is: match with /\\d+/g, then ?? [], then .map(Number).',
          why: 'This three-step pipeline — match all, null-guard, convert — is the everyday idiom for pulling numbers out of text. The ?? [] guard is what makes the empty cases return [] instead of crashing, and Number strips leading zeros ("007" → 7) because matches are strings until you convert them.',
          skills: ['regex-match', 'data-transformation', 'regex-basics'],
        },
        {
          slug: 'extract-hashtags',
          reviewOf: 'regex-text/string-methods/finding-all-matches/word-positions',
          title: 'Hashtags without the hash',
          prompt:
            "Export `extractHashtags(s)` that returns an array of every hashtag's text WITHOUT the leading '#' — for 'love #js and #regex' return ['js', 'regex']. Use matchAll so you can keep the capture group.",
          fn: 'extractHashtags',
          starter: "export function extractHashtags(s) {\n  // matchAll(/#(\\w+)/g), then take m[1] from each match\n}\n",
          solution: code`
            export function extractHashtags(s) {
              return [...s.matchAll(/#(\\w+)/g)].map((m) => m[1]);
            }
          `,
          cases: [
            { args: ['love #js and #regex'], expect: ['js', 'regex'] },
            { args: ['nothing here'], expect: [] },
            { args: ['#a #b'], expect: ['a', 'b'] },
            { args: ['email#notag'], expect: ['notag'] },
          ],
          nudge: "match with the g flag drops capture groups; matchAll keeps them for every match.",
          hint: 'Spread matchAll into an array, then map each match object to its group 1.',
          why: "This is the job match-with-g cannot do: you need every match AND a group from each (the tag without its #). matchAll returns full match objects, so m[1] is the captured \\w+ for each hashtag. Note matchAll returns an iterator — the spread (or Array.from) realizes it; and with zero matches the iterator is simply empty, no null to guard.",
          skills: ['regex-match', 'capture-groups', 'regex-basics'],
        },
        {
          slug: 'extract-words',
          title: 'Just the words',
          prompt:
            'Export `extractWords(s)` that returns every maximal run of ASCII letters in `s`, lowercased, in order. Punctuation and digits separate words.',
          fn: 'extractWords',
          starter: 'export function extractWords(s) {\n  // lowercase first, then one match call\n}\n',
          solution: code`
            export function extractWords(s) {
              return s.toLowerCase().match(/[a-z]+/g) ?? [];
            }
          `,
          cases: [
            { args: ['Hello, World!'], expect: ['hello', 'world'] },
            { args: [''], expect: [] },
            { args: ['a-b c'], expect: ['a', 'b', 'c'] },
            { args: ['123'], expect: [] },
          ],
          nudge: "A word is a maximal run of letters, so match runs, not single characters.",
          hint: 'Lowercasing before matching lets the class be just [a-z]+.',
          why: "Lowercasing first simplifies the pattern to a single class — the alternative, matching /[a-zA-Z]+/g and lowercasing each result, does the same work in two places. The dash in 'a-b' is not a letter, so it splits the run into two words: 'match all the [a-z]+ runs' automatically treats everything else as a separator.",
          skills: ['regex-match', 'character-classes', 'regex-basics'],
        },
        {
          slug: 'count-occurrences',
          reviewOf: 'regex-text/regex-basics/quantifiers-anchors/has-whole-word',
          title: 'Count a word, whole-word only',
          prompt:
            "Export `countOccurrences(s, word)` that counts how many times `word` appears in `s` as a whole word, ignoring case. Assume `word` contains only letters. 'theory' must not count as 'the'.",
          fn: 'countOccurrences',
          starter: "export function countOccurrences(s, word) {\n  // build a RegExp with \\\\b...\\\\b and the 'gi' flags\n}\n",
          solution: code`
            export function countOccurrences(s, word) {
              const re = new RegExp('\\\\b' + word + '\\\\b', 'gi');
              return (s.match(re) ?? []).length;
            }
          `,
          cases: [
            { args: ['the cat and the dog', 'the'], expect: 2 },
            { args: ['The theory', 'the'], expect: 1 },
            { args: ['', 'x'], expect: 0 },
            { args: ['cat CAT Cat', 'cat'], expect: 3 },
          ],
          nudge: "The word comes in as text, so build the regex with new RegExp, adding word boundaries and flags for all matches and any case.",
          hint: "Flags 'gi' = all matches + ignore case; '\\\\b' in a string becomes the \\b the engine needs.",
          why: "Counting is matching-all plus .length — with the null guard for the zero case. The word boundaries are what make 'theory' safe: inside it, 'the' is followed by another word character, so no boundary exists there. And because the pattern travels through a string literal into new RegExp, each \\b must be written as '\\\\b'.",
          skills: ['regex-match', 'anchors', 'regex-basics'],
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
      slug: 'word-positions',
      title: 'Challenge: words with positions',
      prompt:
        "Export `wordPositions(s)` that returns an array of `{ word, index }` objects — one per \\w+ run in `s`, where `index` is the character position where that word starts. Use matchAll and the match object's index property.",
      fn: 'wordPositions',
      difficulty: 3,
      starter: code`
        export function wordPositions(s) {
          // every matchAll result carries .index — map matches to { word, index }
        }
      `,
      solution: code`
        export function wordPositions(s) {
          return [...s.matchAll(/\\w+/g)].map((m) => ({ word: m[0], index: m.index }));
        }
      `,
      cases: [
        { args: ['hi there'], expect: [{ word: 'hi', index: 0 }, { word: 'there', index: 3 }] },
        { args: [''], expect: [] },
        { args: ['a b'], expect: [{ word: 'a', index: 0 }, { word: 'b', index: 2 }] },
        { args: ['  lead'], expect: [{ word: 'lead', index: 2 }] },
      ],
      hints: [
        'match with g throws position information away; matchAll keeps it.',
        'Each match object m has m[0] (the matched text) and m.index (where it starts).',
        'Spread the iterator, then map to the object shape the prompt asks for.',
      ],
      explanation:
        'Position data is the second thing (after capture groups) that match-with-g discards and matchAll preserves: every match object records where in the string it begins. Tools like syntax highlighters, linkifiers, and search-result snippets all need exactly this word+index shape — found text is only half the answer when you must point back into the original string.',
      skills: ['regex-match', 'data-transformation', 'regex-basics'],
    }),
  ]
);

// ---------- Lesson 2: replace-substitution ----------

const replaceLesson = lesson(
  'replace-substitution',
  'replace & Substitution Patterns',
  `
## Rewriting text with patterns

\`str.replace(re, replacement)\` replaces the **first** match — unless the regex has the \`g\` flag, which replaces all of them. (\`replaceAll\` does the same and *requires* \`g\` on a regex.) The replacement string has its own mini-language: \`$1\`, \`$2\`... insert what the capture groups matched, \`$&\` inserts the whole match, \`$<name>\` inserts a named group, and \`$$\` is a literal dollar sign.

### Worked example

~~~js
const iso = '2024-01-05';
console.log(iso.replace(/(\\d{4})-(\\d{2})-(\\d{2})/, '$3/$2/$1'));
// '05/01/2024'
console.log('hello world'.replace(/o/g, '0'));  // 'hell0 w0rld'
console.log('price: 5'.replace(/\\d+/, '[$&]')); // 'price: [5]'
~~~

Line one is the reorder idiom: the three groups capture year, month, day, and the replacement string rebuilds them in the opposite order with slashes. Nothing is mutated — strings are immutable, \`replace\` returns a new string. Line two needs \`g\`: without it only the first \`o\` would change. Line three shows \`$&\`, the whole match — useful for wrapping matches without capturing anything.

### Common mistakes

- Forgetting \`g\` and silently fixing only the first occurrence.
- Writing \`\\1\` in a replacement string — backreference syntax belongs in the *pattern*; replacements use \`$1\`.
- Expecting \`replace\` to change the original string. It returns a new one; you must use the return value.
`,
  [
    quiz({
      slug: 'quiz-replace-first',
      prompt: "What does 'aaa'.replace('a', 'b') return?",
      options: ["'baa' — a string pattern replaces only the first occurrence", "'bbb' — all occurrences", "'aab' — the last occurrence", 'It throws — replace needs a regex, not a string, as its first argument'],
      answer: 0,
      hints: ['Only a regex with the g flag (or replaceAll) replaces everywhere.'],
      explanation:
        "With a plain string pattern — or a regex without g — replace rewrites only the first occurrence and leaves the rest alone, giving 'baa'. To replace every 'a' you need /a/g or 'aaa'.replaceAll('a', 'b'). Silently fixing only the first occurrence is one of the most common text-processing bugs.",
      skills: ['regex-replace', 'regex-basics'],
    }),
    quiz({
      slug: 'quiz-dollar-patterns',
      prompt: 'In a replacement string, what does $1 mean?',
      options: [
        'Insert the text captured by the first group',
        'Insert a literal dollar sign and a 1',
        'Repeat the whole match once',
        'Insert the first character of the whole match',
      ],
      answer: 0,
      hints: ['The replacement string has its own placeholders: $1, $&, $<name>, $$.'],
      explanation:
        'Replacement strings interpret $1 as "whatever capture group 1 matched", letting you reuse pieces of the match in the rewritten text. The whole match is $&, named groups are $<name>, and a real dollar sign must be doubled as $$. Note the asymmetry with patterns, where backreferences are written \\1.',
      skills: ['regex-replace', 'capture-groups', 'regex-basics'],
    }),
    outputEx({
      slug: 'output-replace-forms',
      code: code`
        console.log('2024-01-05'.replace(/(\\d{4})-(\\d{2})-(\\d{2})/, '$3/$2/$1'));
        console.log('hello world'.replace(/o/g, '0'));
        console.log('price: 5'.replace(/\\d+/, '[$&]'));
        console.log('hello world'.replace(/o/, '0'));
      `,
      hints: ['Compare the two /o/ lines: one has g, one does not. $& is the whole match.'],
      explanation:
        "The first line reorders the captured date fields into day/month/year. The second, with g, replaces both o's. The third wraps the whole match ($&) in brackets. The last line is the control experiment: without g, only the first 'o' becomes '0', leaving 'hell0 world' — the single most common replace bug, shown side by side with the fix.",
      skills: ['regex-replace', 'regex-basics'],
    }),
    ...variants(
      [
        {
          slug: 'redact-digits',
          title: 'Redact every digit',
          prompt: "Export `redactDigits(s)` that replaces every digit in `s` with '#'.",
          fn: 'redactDigits',
          starter: "export function redactDigits(s) {\n  // one replace call — remember the g flag\n}\n",
          solution: code`
            export function redactDigits(s) {
              return s.replace(/\\d/g, '#');
            }
          `,
          cases: [
            { args: ['call 555-1234'], expect: 'call ###-####' },
            { args: ['no digits'], expect: 'no digits' },
            { args: ['007'], expect: '###' },
          ],
          nudge: "Replace each digit separately, and do it for every digit, not just the first.",
          hint: 'Replace /\\d/g — each digit individually — with the # character.',
          why: "Replacing \\d (one digit) rather than \\d+ (a run) keeps the output the same length as the input: every digit becomes exactly one #, so '555-1234' keeps its shape. The g flag does the 'every' part; without it only the first 5 would be masked.",
          skills: ['regex-replace', 'regex-basics'],
        },
        {
          slug: 'collapse-spaces',
          title: 'Collapse messy whitespace',
          prompt:
            'Export `collapseSpaces(s)` that trims `s` and replaces every internal run of whitespace (spaces, tabs) with a single space.',
          fn: 'collapseSpaces',
          starter: 'export function collapseSpaces(s) {\n  // trim, then one replace with \\s+\n}\n',
          solution: code`
            export function collapseSpaces(s) {
              return s.trim().replace(/\\s+/g, ' ');
            }
          `,
          cases: [
            { args: ['  a   b  '], expect: 'a b' },
            { args: ['a\tb'], expect: 'a b' },
            { args: ['one'], expect: 'one' },
            { args: ['   '], expect: '' },
          ],
          nudge: "Two jobs: remove whitespace at the ends, and turn each internal run of whitespace into one space.",
          hint: '\\s+ matches a whole run of whitespace at once, so each run becomes one space.',
          why: 'Quantifying the class (\\s+) is the key move: each maximal run of whitespace is one match, replaced by one space — collapsing rather than substituting one-for-one. Trimming first handles the edges, where a run should become nothing instead of a space; the all-spaces input shows why the order matters.',
          skills: ['regex-replace', 'regex-basics'],
        },
        {
          slug: 'swap-date-format',
          reviewOf: 'regex-text/string-methods/replace-substitution/normalize-phone',
          title: 'Rewrite every US date',
          prompt:
            'Export `swapDateFormat(s)` that rewrites every date of the form MM/DD/YYYY inside `s` into YYYY-MM-DD, leaving all other text untouched.',
          fn: 'swapDateFormat',
          starter: "export function swapDateFormat(s) {\n  // capture the three parts; reorder them with $-placeholders\n}\n",
          solution: code`
            export function swapDateFormat(s) {
              return s.replace(/(\\d{2})\\/(\\d{2})\\/(\\d{4})/g, '$3-$1-$2');
            }
          `,
          cases: [
            { args: ['due 01/05/2024'], expect: 'due 2024-01-05' },
            { args: ['01/05/2024 and 12/31/1999'], expect: '2024-01-05 and 1999-12-31' },
            { args: ['no dates'], expect: 'no dates' },
          ],
          nudge: "Capture month, day and year, then rearrange them in the replacement string.",
          hint: "Pattern: /(\\d{2})\\/(\\d{2})\\/(\\d{4})/g — replacement: '$3-$1-$2'.",
          why: 'This is search-and-restructure in one call: the pattern finds each date and carves it into month, day, year, and the replacement string reassembles them as $3-$1-$2 with dashes. The g flag extends it over the whole document, and non-matching text flows through untouched — replace only rewrites the matches.',
          skills: ['regex-replace', 'capture-groups', 'regex-basics'],
        },
        {
          slug: 'emphasize-caps',
          title: 'Wrap the shouting',
          prompt:
            'Export `emphasize(s)` that wraps every whole word of 2+ uppercase letters in asterisks: "this is URGENT" → "this is *URGENT*". Use $& so you do not need a capture group.',
          fn: 'emphasize',
          starter: "export function emphasize(s) {\n  // match the all-caps words; replacement is '*$&*'\n}\n",
          solution: code`
            export function emphasize(s) {
              return s.replace(/\\b[A-Z]{2,}\\b/g, '*$&*');
            }
          `,
          cases: [
            { args: ['this is URGENT'], expect: 'this is *URGENT*' },
            { args: ['NASA and ESA'], expect: '*NASA* and *ESA*' },
            { args: ['Ok then'], expect: 'Ok then' },
            { args: ['A'], expect: 'A' },
          ],
          nudge: "Match whole words made only of uppercase letters, at least two long, and reuse the whole match in the replacement.",
          hint: '$& stands for the entire match, so *$&* wraps it without any capture group.',
          why: "When the replacement needs the whole match, $& saves a capture group: *$&* means 'asterisk, the matched text, asterisk'. The boundaries plus {2,} define 'a whole word of at least two capitals' — 'Ok' fails the class (lowercase k) and the single 'A' fails the count, so both pass through unchanged.",
          skills: ['regex-replace', 'anchors', 'regex-basics'],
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
      slug: 'normalize-phone',
      title: 'Challenge: normalize phone formats',
      prompt:
        'Export `normalizePhone(s)`. Accept a 10-digit US phone number written as "(555) 123-4567", "555.123.4567", "555-123-4567", or "5551234567", and return the canonical "555-123-4567". Return null for anything that does not match one of those shapes.',
      fn: 'normalizePhone',
      difficulty: 3,
      starter: code`
        export function normalizePhone(s) {
          // one anchored pattern with optional separators: \\(? ... \\)? [-. ]? ...
          // capture the three digit blocks, then rebuild
        }
      `,
      solution: code`
        export function normalizePhone(s) {
          const m = s.match(/^\\(?(\\d{3})\\)?[-. ]?(\\d{3})[-. ]?(\\d{4})$/);
          if (!m) return null;
          return m[1] + '-' + m[2] + '-' + m[3];
        }
      `,
      cases: [
        { args: ['(555) 123-4567'], expect: '555-123-4567' },
        { args: ['555.123.4567'], expect: '555-123-4567' },
        { args: ['5551234567'], expect: '555-123-4567' },
        { args: ['555-123-4567'], expect: '555-123-4567' },
        { args: ['123-45'], expect: null },
      ],
      hints: [
        'Make each decoration optional: \\(? for the paren, [-. ]? for each separator.',
        'Capture ONLY the digit blocks — (\\d{3}), (\\d{3}), (\\d{4}) — not the separators.',
        'Rebuild from the captures with dashes; return null when match fails.',
      ],
      explanation:
        'Normalization means many input shapes, one output shape — so the pattern makes every decoration optional (\\(?, \\)?, [-. ]?) while the captures grab only the digits that all formats share. Whatever punctuation the user typed, m[1..3] hold the same three blocks, and the rebuild emits the canonical form. The anchors still reject garbage: optional separators loosen the format, not the digit counts.',
      skills: ['regex-replace', 'capture-groups', 'validation', 'regex-basics'],
    }),
  ]
);

// ---------- Lesson 3: split-and-replacers ----------

const splitLesson = lesson(
  'split-and-replacers',
  'split & Replacer Functions',
  `
## Splitting on patterns, computing replacements

\`str.split(separator)\` also accepts a regex, which handles messy real-world separators: \`'a, b ,c'.split(/\\s*,\\s*/)\` gives \`['a','b','c']\` with the stray spaces absorbed into the separator.

The second tool is the **replacer function**: instead of a replacement string, pass a function to \`replace\`. It is called once per match with \`(match, group1, group2, ...)\` and must return the replacement text. Now replacements can *compute*: change case, do arithmetic, look things up.

### Worked example

~~~js
console.log('a1b22c'.split(/\\d+/).join('-'));   // 'a-b-c'
console.log('x=1;y=2'.replace(/\\d+/g, (m) => String(Number(m) * 10)));
// 'x=10;y=20'
console.log('hi bob'.replace(/\\b[a-z]/g, (ch) => ch.toUpperCase()));
// 'Hi Bob'
~~~

Line one splits wherever digits appear — the digit runs are the separators, so they vanish and the letters remain. Line two is a computing replacement: for each digit run the function receives the matched text \`m\`, multiplies it by ten, and returns the new text (as a string — replacer returns are stringified anyway, but being explicit is cleaner). Line three capitalizes the first letter of each word: the pattern finds each letter that starts a word, and the function transforms just that character.

### Common mistakes

- Forgetting that \`split\` keeps empty strings: \`'a,,b'.split(',')\` is \`['a','','b']\`, and \`'!!!'.split(/\\W+/)\` starts and ends with \`''\`. Filter them when they are noise.
- Using a replacement *string* where you need logic — \`'$1'.toUpperCase()\` uppercases the literal text \`$1\`, not the captured group. Only a replacer function sees the real captured text.
- Returning nothing from a replacer — \`undefined\` becomes the literal text "undefined".
`,
  [
    quiz({
      slug: 'quiz-split-regex',
      prompt: "What does 'a, b ,c'.split(/\\s*,\\s*/) return?",
      options: [
        "['a', 'b', 'c'] — the regex separator absorbs the spaces around each comma",
        "['a', ' b ', 'c'] — split never touches spaces",
        "['a', 'b', 'c', ''] — a regex split always leaves one trailing empty string",
        'It throws — split takes only string separators',
      ],
      answer: 0,
      hints: ['Whatever the separator pattern matches is removed from the results.'],
      explanation:
        "split removes whatever the separator pattern matches, so \\s*,\\s* swallows each comma AND the whitespace around it, leaving clean pieces. With a plain ',' separator you would get ' b ' with spaces still attached and need to trim each piece afterward — the regex separator does it in one step.",
      skills: ['regex-split', 'regex-basics'],
    }),
    quiz({
      slug: 'quiz-replacer-args',
      prompt: 'When you pass a function to replace, what is its first argument on each call?',
      options: [
        'The full text of the current match',
        'The text of the first capture group',
        'The index of the match',
        'The whole input string',
      ],
      answer: 0,
      hints: ['The signature is (match, group1, group2, ..., index, fullString).'],
      explanation:
        'The replacer is called once per match as (match, group1, group2, ..., index, fullString): first the whole matched text, then each capture group, then the position and the original string. Whatever it returns becomes the replacement — which is what lets replacements compute instead of merely substitute.',
      skills: ['regex-replace', 'regex-basics'],
    }),
    outputEx({
      slug: 'output-split-replacer',
      code: code`
        console.log('a1b22c'.split(/\\d+/).join('-'));
        console.log('one  two   three'.split(/\\s+/).length);
        console.log('x=1;y=2'.replace(/\\d+/g, (m) => String(Number(m) * 10)));
      `,
      hints: ['Splitting on digits leaves the letters; the replacer multiplies each matched number.'],
      explanation:
        "Splitting 'a1b22c' on /\\d+/ removes the digit runs, leaving ['a','b','c'], joined to 'a-b-c'. The second split treats each whitespace run as one separator, so three words → length 3. The replacer receives '1' then '2', multiplies each by ten, and returns the digits' replacement — 'x=10;y=20'.",
      skills: ['regex-split', 'regex-replace', 'regex-basics'],
    }),
    ...variants(
      [
        {
          slug: 'split-lines',
          title: 'Split lines portably',
          prompt:
            'Export `splitLines(s)` that splits text into lines, handling both Unix (\\n) and Windows (\\r\\n) line endings. Empty lines must be preserved.',
          fn: 'splitLines',
          starter: 'export function splitLines(s) {\n  // one split on an optional \\r followed by \\n\n}\n',
          solution: code`
            export function splitLines(s) {
              return s.split(/\\r?\\n/);
            }
          `,
          cases: [
            { args: ['a\nb'], expect: ['a', 'b'] },
            { args: ['a\r\nb'], expect: ['a', 'b'] },
            { args: ['one'], expect: ['one'] },
            { args: ['a\n\nb'], expect: ['a', '', 'b'] },
          ],
          nudge: "Split on a pattern rather than a single character, so both line-ending styles are one separator.",
          hint: '\\r?\\n matches both styles: the \\r is optional.',
          why: "Splitting on the literal '\\n' leaves a trailing \\r glued to every line of a Windows file — an invisible bug that breaks comparisons later. The pattern \\r?\\n treats both endings as one separator. Empty lines survive because split keeps empty pieces between adjacent separators, which here is exactly what you want.",
          skills: ['regex-split', 'regex-basics'],
        },
        {
          slug: 'tokenize',
          title: 'Tokenize on non-word runs',
          prompt:
            'Export `tokenize(s)` that splits `s` on runs of non-word characters and returns only the nonempty tokens.',
          fn: 'tokenize',
          starter: 'export function tokenize(s) {\n  // split on /\\W+/, then drop empty strings\n}\n',
          solution: code`
            export function tokenize(s) {
              return s.split(/\\W+/).filter(Boolean);
            }
          `,
          cases: [
            { args: ['hello, world!'], expect: ['hello', 'world'] },
            { args: ['a_b c'], expect: ['a_b', 'c'] },
            { args: ['!!!'], expect: [] },
            { args: [''], expect: [] },
          ],
          nudge: "Split on runs of non-word characters, then deal with the empty pieces that leading or trailing separators produce.",
          hint: 'Separators at the edges produce empty strings — filter(Boolean) removes them.',
          why: "When the string starts or ends with separators ('!!!'), split produces empty strings at the edges — '!!!'.split(/\\W+/) is ['', '']. The filter(Boolean) pass removes them, since empty strings are falsy. Note 'a_b' stays whole: the underscore is a word character, so \\W does not split it.",
          skills: ['regex-split', 'character-classes', 'regex-basics'],
        },
        {
          slug: 'double-numbers',
          reviewOf: 'regex-text/string-methods/split-and-replacers/markdown-bold',
          title: 'Compute each replacement',
          prompt:
            'Export `doubleNumbers(s)` that replaces every integer in `s` with twice its value: "1 and 2" → "2 and 4".',
          fn: 'doubleNumbers',
          starter: 'export function doubleNumbers(s) {\n  // replacer function: Number the match, double it, return a string\n}\n',
          solution: code`
            export function doubleNumbers(s) {
              return s.replace(/\\d+/g, (m) => String(Number(m) * 2));
            }
          `,
          cases: [
            { args: ['1 and 2'], expect: '2 and 4' },
            { args: ['x10'], expect: 'x20' },
            { args: ['none'], expect: 'none' },
            { args: ['9'], expect: '18' },
          ],
          nudge: "The replacement depends on the matched value, so a fixed replacement string will not do.",
          hint: 'A replacement string cannot do math — pass (m) => String(Number(m) * 2) instead.',
          why: 'No replacement string can double a number — $-placeholders only move text around. The replacer function receives each matched digit run, converts it to a number, doubles it, and returns the result. This match-transform-return loop is the general mechanism behind every computed rewrite.',
          skills: ['regex-replace', 'regex-basics'],
        },
        {
          slug: 'censor-words',
          title: 'Censor a word list',
          prompt:
            "Export `censor(s, words)` that replaces every whole-word occurrence of any word in the `words` array with '***', ignoring case. Assume the words contain only letters.",
          fn: 'censor',
          starter: "export function censor(s, words) {\n  // build one alternation: \\\\b(?:w1|w2)\\\\b with flags 'gi'\n}\n",
          solution: code`
            export function censor(s, words) {
              const re = new RegExp('\\\\b(?:' + words.join('|') + ')\\\\b', 'gi');
              return s.replace(re, '***');
            }
          `,
          cases: [
            { args: ['darn it', ['darn']], expect: '*** it' },
            { args: ['no darn heck', ['darn', 'heck']], expect: 'no *** ***' },
            { args: ['a scatter plot', ['cat']], expect: 'a scatter plot' },
            { args: ['Darn DARN', ['darn']], expect: '*** ***' },
          ],
          nudge: "Build one regex that matches any of the words as a whole word, ignoring case.",
          hint: "words.join('|') builds the alternation; wrap it in a non-capturing group between \\\\b anchors.",
          why: "One dynamically built regex beats looping replace per word: join the list with '|' into an alternation, group it with (?:...) so the boundaries apply to every branch, and let the gi flags cover all occurrences in any case. The word boundaries keep 'cat' from censoring the middle of 'scatter'.",
          skills: ['regex-replace', 'anchors', 'regex-basics'],
        },
        {
          slug: 'capitalize-words',
          title: 'Capitalize each word',
          prompt:
            'Export `capitalizeWords(s)` that uppercases the first letter of every word in `s`, leaving all other characters as they are.',
          fn: 'capitalizeWords',
          starter: 'export function capitalizeWords(s) {\n  // match each word-starting lowercase letter; uppercase it in a replacer\n}\n',
          solution: code`
            export function capitalizeWords(s) {
              return s.replace(/\\b[a-z]/g, (ch) => ch.toUpperCase());
            }
          `,
          cases: [
            { args: ['hello world'], expect: 'Hello World' },
            { args: ['already Up'], expect: 'Already Up' },
            { args: ['a-b'], expect: 'A-B' },
            { args: [''], expect: '' },
          ],
          nudge: "Find the first letter of each word and change only that letter.",
          hint: 'The pattern \\b[a-z] finds each lowercase letter at a word boundary — the replacer flips just that one character.',
          why: "Targeting \\b[a-z] means the match is exactly one character — the lowercase letter that starts a word — so the replacer's job is tiny: uppercase it. Letters that are already uppercase do not match and pass through untouched. The boundary also fires after punctuation, which is why both halves of 'a-b' get capitalized.",
          skills: ['regex-replace', 'anchors', 'regex-basics'],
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
      slug: 'markdown-bold',
      title: 'Challenge: render **bold**',
      prompt:
        'Export `markdownBold(s)` that converts every **bold** span into <b>bold</b>: text between double asterisks becomes the same text wrapped in <b></b> tags. Unclosed markers like "**oops" must pass through unchanged.',
      fn: 'markdownBold',
      difficulty: 3,
      starter: code`
        export function markdownBold(s) {
          // escape the asterisks in the pattern; capture the inner text
        }
      `,
      solution: code`
        export function markdownBold(s) {
          return s.replace(/\\*\\*([^*]+)\\*\\*/g, '<b>$1</b>');
        }
      `,
      cases: [
        { args: ['**hi**'], expect: '<b>hi</b>' },
        { args: ['a **b** c **d**'], expect: 'a <b>b</b> c <b>d</b>' },
        { args: ['no bold'], expect: 'no bold' },
        { args: ['**unclosed'], expect: '**unclosed' },
      ],
      hints: [
        'The asterisk is a quantifier, so each literal one must be escaped: \\*\\*.',
        '[^*]+ captures the inner text without overshooting into the next bold span.',
        "Replacement: '<b>$1</b>' — the captured text goes between the tags.",
      ],
      explanation:
        'Three ideas combine here. Escaping: ** must be written \\*\\* because a bare * is a quantifier. Containment: [^*]+ for the inner text cannot run past a closing marker, so two bold spans on one line stay separate (a greedy .* would merge them into one giant match). And the $1 replacement carries the inner text into the tags. Unclosed markers survive because the pattern demands both delimiters before it rewrites anything.',
      skills: ['regex-replace', 'capture-groups', 'text-parsing', 'regex-basics'],
    }),
  ]
);

export default module_('string-methods', 'Strings Meet Regex', [matchingLesson, replaceLesson, splitLesson]);
