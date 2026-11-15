import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Regex & Text Processing: the whole course reviewed through the
// teaching-method formats (recall, Parsons, fill-in, spot-the-bug, matching, worked examples).
// Backslashes: every regex backslash is doubled in this source so the built JSON shows one.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about regular expressions or text processing. **Answer it in your head (or out loud) before you flip.**
Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got part of it wrong. The card comes back in your review queue soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What does \`\\w\` match?*

1. Commit to an answer first, for example "any letter".
2. Flip: the answer is \`[A-Za-z0-9_]\`, so letters, **digits, and the underscore**.
3. You missed the digits and the underscore, so press **Again**. That gap is exactly the kind that later causes a bug, such as a "letters only" check that accepts \`user_42\`.

For regex cards, say the pattern out loud as a sentence: "start, five digits, end" for \`^\\d{5}$\`. If you can read a pattern as a sentence, you can also write one.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Skipping the small details on a card, such as whether a method returns \`null\` or an empty array. Those details are where real bugs live.
`, [
  flashcard({ slug: 'card-literal-flags', front: 'How do you write a regex literal that matches `cat` in any letter case?', back: '`/cat/i`. The pattern goes between the slashes and flags go after the closing slash. The `i` flag ignores case.', explanation: 'Flags change how the whole pattern behaves. The ones this course uses most are `i` (ignore case) and `g` (global: find every match).', skills: ['regex-basics', 'regex-flags'] }),
  flashcard({ slug: 'card-test-anywhere', front: 'Does `/cat/.test("concatenate")` return `true` or `false`, and why?', back: '`true`. `test` succeeds when the pattern matches **anywhere** inside the string, not only when it matches the whole string.', explanation: 'A substring hit is enough for `test`. Checking the whole string needs the anchors `^` and `$`.', skills: ['regex-basics'] }),
  flashcard({ slug: 'card-dot-escape', front: 'What does `.` match in a regex, and how do you match a literal period?', back: '`.` matches any single character (except a newline). Escape it as `\\.` to match a real period, so `/3\\.5/` matches `3.5` but not `3X5`.', explanation: 'Many characters are special in a regex: `. * + ? ^ $ ( ) [ ] { } | \\`. A backslash in front turns each one back into a literal.', skills: ['regex-basics'] }),
  flashcard({ slug: 'card-regexp-backslash', front: 'Why must you write `new RegExp("\\\\d+")` and not `new RegExp("\\d+")`?', back: 'The string literal is processed first. In `"\\d+"` the string eats the backslash, leaving the pattern `d+`. Doubling it, `"\\\\d+"`, leaves the pattern `\\d+`.', explanation: 'A regex literal sees your backslashes directly. A pattern built from a string goes through string escaping first, so every regex backslash must be doubled.', skills: ['regex-basics'] }),
  flashcard({ slug: 'card-negated-class', front: 'What does `[^0-9]` match?', back: 'Exactly one character that is **not** a digit. A caret as the first character inside brackets negates the set.', explanation: 'A character class always matches a single character. `[^...]` means "one character not in this set", not "anything except this string".', skills: ['character-classes'] }),
  flashcard({ slug: 'card-word-shorthand', front: 'What does `\\w` match, and what is its uppercase twin?', back: '`\\w` is `[A-Za-z0-9_]`: letters, digits, and the underscore. `\\W` matches any character that is not one of those.', explanation: 'The digits and underscore surprise people. A "letters only" check needs `[A-Za-z]`, not `\\w`.', skills: ['character-classes'] }),
  flashcard({ slug: 'card-quantifiers', front: 'What do `+`, `*`, `?`, and `{2,5}` mean after a token?', back: '`+` one or more, `*` zero or more, `?` zero or one, `{2,5}` from two to five (inclusive). Each applies only to the token directly before it.', explanation: 'To repeat more than one character, group it first: `(ab)+` repeats `ab`, while `ab+` repeats only `b`.', skills: ['regex-basics'] }),
  flashcard({ slug: 'card-anchors', front: 'How do you make a regex check the **whole** string instead of any part of it?', back: 'Wrap it in anchors: `^` for the start and `$` for the end. `/^\\d{5}$/` accepts `02134` but rejects `021345` and `zip 02134`.', explanation: 'Without anchors, `/\\d{5}/` finds five digits inside `abc123456xyz` and reports success. Every validation pattern needs both anchors.', skills: ['anchors', 'regex-basics'] }),
  flashcard({ slug: 'card-word-boundary', front: 'What does `\\b` match?', back: 'A **position** between a word character and a non-word character (or the string edge). It consumes no characters. `/\\bcat\\b/` matches `the cat` but not `scatter`.', explanation: 'Like `^` and `$`, `\\b` is zero-width. It asserts something about a position and then matching continues from that same spot.', skills: ['anchors'] }),
  flashcard({ slug: 'card-match-groups', front: 'Without the `g` flag, what does `str.match(re)` return, and what happens when nothing matches?', back: 'A match array: index 0 is the whole match, index 1 the first group, index 2 the second, and so on. When nothing matches it returns `null`, not an empty array.', explanation: 'Reading `m[1]` on a `null` result throws a TypeError, so every `match` needs a null check before you index into it.', skills: ['capture-groups'] }),
  flashcard({ slug: 'card-alternation-grouping', front: 'Why does `/^cat|dog$/` accept `"category"`, and how do you fix it?', back: 'Alternation `|` has the lowest precedence, so the pattern means `^cat` OR `dog$`. Group the branches: `/^(?:cat|dog)$/`.', explanation: 'A group limits how far `|` reaches. The non-capturing form `(?:...)` groups without adding a numbered capture.', skills: ['capture-groups'] }),
  flashcard({ slug: 'card-named-groups', front: 'Where does the text captured by `(?<year>\\d{4})` end up?', back: 'In `m.groups.year`. Named captures live on the `groups` object of the match result, not directly on the match.', explanation: 'Names survive edits to the pattern. Adding a new group never shifts `groups.year`, while numbered indexes like `m[1]` would shift.', skills: ['capture-groups'] }),
  flashcard({ slug: 'card-backreference', front: 'What does `\\1` mean inside a pattern such as `/(\\d)\\1/`?', back: 'It means "exactly the text group 1 captured", repeated. `/(\\d)\\1/` matches `77` but not `73`. It repeats the captured **text**, not the pattern.', explanation: 'Backreferences belong in the pattern. In a replacement string the equivalent is `$1`.', skills: ['capture-groups'] }),
  flashcard({ slug: 'card-lookahead', front: 'What does `\\d(?=px)` match in `"3px 4em"`?', back: 'Only `3`. The lookahead `(?=px)` requires `px` to follow but does not consume it, so `px` is not part of the match.', explanation: 'Lookaheads are zero-width assertions. `(?!...)` is the negative form: "not followed by".', skills: ['lookahead'] }),
  flashcard({ slug: 'card-stacked-lookahead', front: 'How can one regex require "at least one digit AND at least one uppercase letter"?', back: 'Stack lookaheads at the start: `/^(?=.*\\d)(?=.*[A-Z]).{8,}$/`. Each lookahead scans ahead from position 0 without consuming anything.', explanation: 'Because lookaheads are zero-width, they can all check from the same position. Note the `.*`: without it, `(?=\\d)` would require the digit to be the very next character.', skills: ['lookahead'] }),
  flashcard({ slug: 'card-match-vs-matchall', front: 'How does `match` with the `g` flag differ from `matchAll`?', back: '`match` with `g` returns an array of full-match **strings** and drops the capture groups. `matchAll` (regex must have `g`) returns an iterator of full match objects, each with its groups and `index`.', explanation: 'Use `matchAll` whenever you need every match and also its groups or position.', skills: ['capture-groups', 'regex-flags'] }),
  flashcard({ slug: 'card-replace-first', front: 'How many matches does `str.replace(/o/, "0")` change?', back: 'Only the **first**. Add the `g` flag (`/o/g`) to replace every match. `replaceAll` with a regex requires the `g` flag.', explanation: 'Forgetting `g` is a silent bug: the code works on test strings with one occurrence and fails on real data.', skills: ['regex-replace', 'regex-flags'] }),
  flashcard({ slug: 'card-replacement-tokens', front: 'In a replacement string, what do `$1`, `$&`, `$<name>`, and `$$` insert?', back: '`$1` group 1, `$&` the whole match, `$<name>` a named group, and `$$` a literal dollar sign.', explanation: 'Replacement strings have their own mini-language. It uses `$`, never the backslash form `\\1`.', skills: ['regex-replace'] }),
  flashcard({ slug: 'card-replacer-function', front: 'What arguments does a replacer function passed to `replace` receive, and what must it return?', back: 'It receives `(match, group1, group2, ...)` once per match, and must return the replacement text. Returning nothing inserts the text `"undefined"`.', explanation: 'A replacer function lets the replacement compute: change case, do arithmetic, or look a value up.', skills: ['regex-replace'] }),
  flashcard({ slug: 'card-split-empty', front: 'What does `"a,,b".split(",")` return?', back: '`["a", "", "b"]`. `split` keeps empty strings between adjacent separators and at the edges. Filter them out when they are noise.', explanation: 'A regex separator like `/\\s*,\\s*/` absorbs stray spaces, but empty fields still appear when separators touch.', skills: ['regex-split'] }),
  flashcard({ slug: 'card-allowlist', front: 'Why is `replace(/[^a-z0-9-]/g, "")` safer than `replace(/[,!?]/g, "")` for building slugs?', back: 'It is an **allowlist**: it deletes everything not explicitly allowed. A blocklist only removes the characters you thought of, so the next odd character slips through.', explanation: 'Allowlists fail safe. Unknown input is removed instead of passing into the URL.', skills: ['text-parsing'] }),
  flashcard({ slug: 'card-nonspace-fields', front: 'Why is `\\S+` usually better than `\\w+` for a log field such as `2024-01-05`?', back: '`\\w` does not match the dash, so `\\w+` stops at `2024`. `\\S+` matches any run of non-space characters, which is what a space-delimited field is.', explanation: 'Read a log line as a grammar of fields separated by spaces. `\\S+` matches one field, and a final `(.*)` captures a free-text message.', skills: ['text-parsing'] }),
  flashcard({ slug: 'card-shape-vs-range', front: 'Does `/^\\d{4}-\\d{2}-\\d{2}$/` prove a string is a valid date?', back: 'No. It only checks the **shape**: `9999-99-99` passes. Range rules (month 1 to 12, real day counts) belong in code after the match.', explanation: 'Use regex for structure and code for meaning. The same idea explains why production systems confirm emails by sending a message instead of using a giant regex.', skills: ['text-parsing'] }),
  flashcard({ slug: 'card-truncate-budget', front: 'A truncate function promises the result is at most `max` characters. How should it cut?', back: 'Return the string unchanged if it already fits. Otherwise `s.slice(0, max - 1) + "…"`, so the ellipsis uses the last allowed character.', explanation: '`s.slice(0, max) + "…"` is one character over budget, the classic off-by-one in truncation.', skills: ['text-algorithms'] }),
  flashcard({ slug: 'card-redos', front: 'What is ReDoS, and which kind of pattern causes it?', back: 'Regular expression denial of service: a pattern that backtracks exponentially on crafted input, such as nested quantifiers `(a+)+`, freezes a server. Prefer anchored patterns with simple character classes.', explanation: 'Patterns that run on untrusted input in a hot path, such as routing or log parsing, must stay simple and linear.', skills: ['system-design'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
It isolates **program structure**: what must happen first, where the null check goes, and when the result is returned. You don't have to recall the regex syntax from scratch, but you do have to read each pattern closely.

Some problems include **distractors**: plausible lines that do not belong. In this course, a distractor is often the same line with one small regex difference, such as a missing anchor or a missing \`g\` flag. Leave it out.

### Worked example

Goal: return the order number from text like \`"order #4521 shipped"\`, or \`null\`. Scrambled:

\`\`\`js
  return m[1];
function orderNumber(text) {
  if (m === null) return null;
}
  const m = text.match(/#(\\d+)/);
\`\`\`

Reasoning: the signature comes first and the closing brace last. The match must run before anything reads \`m\`. The null check must come before \`m[1]\`, because indexing into \`null\` throws. So the order is: signature, \`const m\`, the guard, \`return m[1]\`, brace.

### Common mistakes

- Picking the distractor because it looks almost the same. Compare the patterns character by character: anchors, flags, and escapes.
- Reading \`m[1]\` before the null check.
- Ignoring indentation. Deeper lines live inside a block or a callback.
`, [
  parsonsEx({
    slug: 'parsons-is-zip', title: 'Validate a ZIP code', difficulty: 1,
    prompt: 'Arrange the lines into `isZip(s)`, which returns true only when the whole string is exactly five digits.',
    lines: ['function isZip(s) {', '  const pattern = /^\\d{5}$/;', '  return pattern.test(s);', '}'],
    distractors: ['  const pattern = /\\d{5}/;'],
    hints: ['`test` matches anywhere unless the pattern is anchored.'],
    explanation: 'The anchors `^` and `$` force the five digits to be the entire string. The distractor has no anchors, so it would accept `"123456"` and `"zip 02134"` because five digits appear somewhere inside them.',
    skills: ['anchors', 'regex-basics'],
  }),
  parsonsEx({
    slug: 'parsons-count-digits', title: 'Count the digits', difficulty: 1,
    prompt: 'Arrange the lines into `countDigits(s)`, which returns how many digit characters appear in `s` (0 when there are none).',
    lines: ['function countDigits(s) {', '  const found = s.match(/\\d/g);', '  if (found === null) return 0;', '  return found.length;', '}'],
    distractors: ['  const found = s.match(/\\d/);'],
    hints: ['Which flag makes `match` return every match instead of the first?', 'What does `match` return when nothing matches?'],
    explanation: 'With the `g` flag, `match` returns an array of every digit, so its length is the count. Without `g` (the distractor) you get only the first match. When there are no digits, `match` returns `null`, so the guard returns 0 before `.length` is read.',
    skills: ['character-classes', 'regex-flags'],
  }),
  parsonsEx({
    slug: 'parsons-parse-semver', title: 'Parse a version string',
    prompt: 'Arrange the lines into `parseVersion(v)`, which turns `"2.10.3"` into `{ major: 2, minor: 10, patch: 3 }` and returns `null` for anything that is not three dot-separated numbers.',
    lines: ['function parseVersion(v) {', '  const m = v.match(/^(\\d+)\\.(\\d+)\\.(\\d+)$/);', '  if (!m) return null;', '  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };', '}'],
    distractors: ['  const m = v.match(/^(\\d+).(\\d+).(\\d+)$/);'],
    hints: ['A plain `.` matches any character. How do you match a real dot?'],
    explanation: 'The escaped dots `\\.` match literal periods, and the anchors reject extra text. The distractor uses bare `.`, so `"2x10x3"` would parse as a version. Groups 1 to 3 hold the numbers as strings, so `Number` converts them.',
    skills: ['capture-groups'],
  }),
  parsonsEx({
    slug: 'parsons-us-to-iso', title: 'US date to ISO with named groups',
    prompt: 'Arrange the lines into `usToIso(s)`, which turns `"01/05/2024"` (month/day/year) into `"2024-01-05"` and returns `null` when the shape is wrong.',
    lines: ['function usToIso(s) {', '  const m = s.match(/^(?<month>\\d{2})\\/(?<day>\\d{2})\\/(?<year>\\d{4})$/);', '  if (!m) return null;', '  const { year, month, day } = m.groups;', '  return `${year}-${month}-${day}`;', '}'],
    distractors: ['  const { year, month, day } = m;'],
    hints: ['Where do named captures live on a match result?'],
    explanation: 'Named groups land on `m.groups`, so destructuring from `m.groups` gives the three strings. Destructuring from `m` itself (the distractor) gives three `undefined` values. The null check must come before reading `m.groups`.',
    skills: ['capture-groups'],
  }),
  parsonsEx({
    slug: 'parsons-doubled-word', title: 'Find a doubled word',
    prompt: 'Arrange the lines into `doubledWord(text)`, which returns the first word that appears twice in a row (`"the the cat"` gives `"the"`), or `null`.',
    lines: ['function doubledWord(text) {', '  const m = text.match(/\\b(\\w+) \\1\\b/);', '  return m ? m[1] : null;', '}'],
    distractors: ['  const m = text.match(/\\b(\\w+) (\\w+)\\b/);'],
    hints: ['You need "the same text again", not "another word".'],
    explanation: 'The backreference `\\1` requires the exact text that group 1 captured to appear again after the space. The distractor matches any two words, so `"the cat"` would return `"the"` too.',
    skills: ['capture-groups'],
  }),
  parsonsEx({
    slug: 'parsons-hashtags', title: 'Collect hashtags',
    prompt: 'Arrange the lines into `hashtags(text)`, which returns every tag without the `#`: `"#js and #node"` gives `["js", "node"]`.',
    lines: ['function hashtags(text) {', '  const tags = [];', '  for (const m of text.matchAll(/#(\\w+)/g)) {', '    tags.push(m[1]);', '  }', '  return tags;', '}'],
    distractors: ['  for (const m of text.matchAll(/#(\\w+)/)) {'],
    hints: ['`matchAll` has a strict requirement about flags.'],
    explanation: '`matchAll` gives a match object per tag, and `m[1]` is the group without the `#`. It requires the `g` flag and throws a TypeError without it, which is why the distractor fails. The array must exist before the loop and is returned after it.',
    skills: ['capture-groups', 'regex-flags'],
  }),
  parsonsEx({
    slug: 'parsons-scale-numbers', title: 'Scale every number in a string',
    prompt: 'Arrange the lines into `scaleNumbers(text, factor)`: `scaleNumbers("x=1;y=20", 10)` returns `"x=10;y=200"`.',
    lines: ['function scaleNumbers(text, factor) {', '  return text.replace(/\\d+/g, (m) => {', '    const n = Number(m) * factor;', '    return String(n);', '  });', '}'],
    distractors: ['  return text.replace(/\\d+/, (m) => {'],
    hints: ['Every number must change, not just the first.', 'The replacer receives the matched text as a string.'],
    explanation: 'A replacer function computes each replacement: it converts the matched digits to a number, multiplies, and returns the new text. The `g` flag makes it run for every number. The distractor has no `g`, so only `x=1` would be scaled.',
    skills: ['regex-replace'],
  }),
  parsonsEx({
    slug: 'parsons-slugify', title: 'Slug pipeline',
    prompt: 'Arrange the lines into `slugify(title)`: `"  Hello,   World! "` becomes `"hello-world"`. Lowercase and trim, remove everything that is not a letter, digit, space, or dash, then turn each run of spaces into one dash.',
    lines: ['function slugify(title) {', '  const lower = title.toLowerCase().trim();', '  const cleaned = lower.replace(/[^a-z0-9\\s-]/g, "");', '  return cleaned.replace(/\\s+/g, "-");', '}'],
    distractors: ['  const cleaned = lower.replace(/[,!]/g, "");'],
    hints: ['Each step uses the result of the step before it.', 'One cleanup line is an allowlist and one is a blocklist.'],
    explanation: 'Lowercasing first means the allowlist only needs `a-z`. The allowlist removes every character not explicitly allowed, while the blocklist distractor only removes commas and exclamation marks, so a `?` or `&` would survive. The last step uses `\\s+` so a run of spaces becomes a single dash.',
    skills: ['text-parsing', 'regex-replace'],
  }),
  parsonsEx({
    slug: 'parsons-parse-log-line', title: 'Parse a log line',
    prompt: 'Arrange the lines into `parseLogLine(line)`: `"2024-01-05 14:32:01 ERROR disk full"` gives `{ date, time, level, message }`, and a line that does not fit gives `null`.',
    lines: ['function parseLogLine(line) {', '  const m = line.match(/^(\\S+) (\\S+) ([A-Z]+) (.*)$/);', '  if (m === null) return null;', '  return { date: m[1], time: m[2], level: m[3], message: m[4] };', '}'],
    distractors: ['  const m = line.split(" ");'],
    hints: ['The message contains spaces. Can `split(" ")` keep it in one piece?'],
    explanation: 'The anchored pattern is the line\'s grammar: two non-space fields, an uppercase level, and the rest as the message. `(.*)` keeps the spaces inside the message. Splitting on spaces (the distractor) would break `disk full` into two fields and could not reject malformed lines.',
    skills: ['text-parsing', 'capture-groups'],
  }),
  parsonsEx({
    slug: 'parsons-render-template', title: 'Template renderer',
    prompt: 'Arrange the lines into `render(template, data)`: `render("Hi {name}", { name: "Ada" })` gives `"Hi Ada"`, and an unknown placeholder such as `{typo}` is left as it is.',
    lines: ['function render(template, data) {', '  return template.replace(/\\{(\\w+)\\}/g, (m, key) => {', '    if (key in data) return String(data[key]);', '    return m;', '  });', '}'],
    distractors: ['    return String(data[key]);'],
    hints: ['What should happen when the key is missing from `data`?', 'The replacer\'s first argument is the whole match.'],
    explanation: 'The pattern finds each `{name}` and captures the name. Known keys are looked up; unknown keys return `m`, the original `{typo}` text, so the mistake stays visible. The distractor would insert the text `"undefined"` for missing keys.',
    skills: ['regex-replace', 'text-parsing'],
  }),
  parsonsEx({
    slug: 'parsons-snake-to-camel', title: 'snake_case to camelCase', difficulty: 1,
    prompt: 'Arrange the lines into `snakeToCamel(name)`: `"max_retry_count"` becomes `"maxRetryCount"`.',
    lines: ['function snakeToCamel(name) {', '  const pattern = /_([a-z0-9])/g;', '  return name.replace(pattern, (m, c) => c.toUpperCase());', '}'],
    distractors: ['  return name.replace(pattern, (m) => m.toUpperCase());'],
    hints: ['The underscore must disappear. Which argument holds only the letter after it?'],
    explanation: 'The match is the underscore plus the next character, and group 1 holds just that character. Returning `c.toUpperCase()` writes back only the letter, so the underscore vanishes. The distractor uppercases the whole match and keeps the underscore: `"max_Retry_Count"`.',
    skills: ['case-conversion', 'regex-replace'],
  }),
  parsonsEx({
    slug: 'parsons-truncate', title: 'Truncate to a budget', difficulty: 1,
    prompt: 'Arrange the lines into `truncate(s, max)`: the result is never longer than `max` characters, and when text is cut it ends with `"…"`.',
    lines: ['function truncate(s, max) {', '  if (s.length <= max) return s;', '  return s.slice(0, max - 1) + "…";', '}'],
    distractors: ['  return s.slice(0, max) + "…";'],
    hints: ['The ellipsis is one character too. Where does it fit in the budget?'],
    explanation: 'Text that fits passes through unchanged. When cutting, slicing to `max - 1` leaves room for the ellipsis, so the result is exactly `max` characters. The distractor produces `max + 1` characters, overflowing the box it was meant for.',
    skills: ['text-algorithms'],
  }),
  parsonsEx({
    slug: 'parsons-common-prefix', title: 'Longest common prefix',
    prompt: 'Arrange the lines into `commonPrefix(a, b)`: `commonPrefix("interview", "internet")` returns `"inter"`.',
    lines: ['function commonPrefix(a, b) {', '  let i = 0;', '  while (i < a.length && i < b.length && a[i] === b[i]) i++;', '  return a.slice(0, i);', '}'],
    distractors: ['  return a.slice(0, i + 1);'],
    hints: ['When the loop stops, `i` is the index of the first difference.'],
    explanation: 'The loop advances while both strings still have characters and they agree. It stops at the first mismatch, so `i` equals the prefix length and `slice(0, i)` is the prefix. The distractor includes the first differing character.',
    skills: ['text-algorithms'],
  }),
  parsonsEx({
    slug: 'parsons-normalize-path', title: 'Normalize paths for metrics',
    prompt: 'Arrange the lines into `normalizePath(path)`: drop the query string, then replace each numeric segment with `:id`, so `"/users/42/orders/7?x=1"` becomes `"/users/:id/orders/:id"`.',
    lines: ['function normalizePath(path) {', '  const noQuery = path.split("?")[0];', '  return noQuery.replace(/\\/\\d+(?=\\/|$)/g, "/:id");', '}'],
    hints: ['Remove the query first, so its digits are not mistaken for path segments.', 'The lookahead checks that the digits fill the whole segment.'],
    explanation: 'Splitting on `?` and keeping index 0 removes the query string. The pattern matches a slash plus digits only when the next thing is another slash or the end, so `/v2abc` is not touched. This keeps metric labels low-cardinality: every user id maps to the same series.',
    skills: ['text-parsing', 'system-design'],
  }),
  parsonsEx({
    slug: 'parsons-match-route', title: 'Compile and match a route',
    prompt: 'Arrange the lines into `matchRoute(pattern, path)`: `matchRoute("/users/:id", "/users/42")` returns `{ id: "42" }`, and `"/users/42/x"` returns `null`. (Literal segments here contain only letters, so they need no escaping.)',
    lines: ['function matchRoute(pattern, path) {', '  const source = pattern.replace(/:(\\w+)/g, "(?<$1>[^/]+)");', '  const m = new RegExp("^" + source + "$").exec(path);', '  if (!m) return null;', '  return { ...m.groups };', '}'],
    distractors: ['  const m = new RegExp(source).exec(path);'],
    hints: ['Should `/users/42/x` match the route `/users/:id`?'],
    explanation: 'Each `:name` becomes a named group that cannot cross a slash. Anchoring the compiled pattern with `^` and `$` means the whole path must fit. The unanchored distractor would accept `/users/42/x` and send the request to the wrong handler.',
    skills: ['capture-groups', 'system-design'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the pattern

Completion problems show a nearly finished program with a few blanks. Each blank is one decision: a flag, an anchor, an escape, a group index, or a method name. Reading the code around the blank tells you what the decision must be.

Type exactly what belongs in each blank. Extra spaces don't matter, but regex syntax is exact: \`\\d\` is not \`d\`, and \`$1\` is not \`\\1\`.

### Worked example

\`\`\`js
const zip = /___\\d{5}___/;
zip.test("02134");   // true
zip.test("021345");  // false
\`\`\`

The second test must fail even though five digits appear in \`"021345"\`. That means the pattern has to cover the whole string, so the blanks are the anchors: \`^\` at the start and \`$\` at the end. A quantifier or a different class would not reject the sixth digit.

### Common mistakes

- Typing a whole pattern when the blank is one token.
- Forgetting the backslash in shorthands and escapes: \`\\d\`, \`\\s\`, \`\\b\`, \`\\.\`.
- Mixing up the pattern language and the replacement language. Backreferences in a pattern are \`\\1\`; in a replacement string they are \`$1\`.
`, [
  fillEx({
    slug: 'fill-flag-and-test', title: 'Case-insensitive test',
    prompt: 'Complete the code so `found` is `true`: the pattern must match `CAT` inside `"My CATALOG"`, and the method returns a boolean.',
    template: 'const re = /cat/___;\nconst found = re.___("My CATALOG");',
    blanks: [['i'], ['test']],
    hints: ['One flag ignores letter case.', 'Which regex method returns true or false?'],
    explanation: 'The `i` flag lets lowercase `cat` match `CAT`. `re.test(str)` returns a boolean and succeeds on a match anywhere in the string, so the substring inside `CATALOG` is enough.',
    skills: ['regex-basics', 'regex-flags'],
  }),
  fillEx({
    slug: 'fill-escape-dot', title: 'A literal dot',
    prompt: 'Complete the pattern so it matches `"version 3.5"` but not `"version 3X5"`.',
    template: 'const re = /3___5/;',
    blanks: [['\\.']],
    hints: ['A bare `.` matches any character.'],
    explanation: 'Escaping the dot as `\\.` makes it a literal period. With a bare `.`, the pattern would match any character between 3 and 5, including `X`.',
    skills: ['regex-basics'],
  }),
  fillEx({
    slug: 'fill-new-regexp', title: 'Build a pattern at runtime',
    prompt: 'Complete `hasWord` so it builds a whole-word, case-insensitive pattern from a word that is only known at runtime. (Assume `word` contains only letters.)',
    template: 'function hasWord(text, word) {\n  const re = new ___("\\\\b" + word + "\\\\b", "___");\n  return re.test(text);\n}',
    blanks: [['RegExp'], ['i']],
    hints: ['Which constructor turns a string into a regex?', 'Flags are passed as the second argument, as a string.'],
    explanation: '`new RegExp(source, flags)` builds a regex from strings. The backslashes are doubled because the string literal processes them first, leaving `\\b` in the pattern. The `"i"` flag makes the search ignore case.',
    skills: ['regex-basics', 'anchors'],
  }),
  fillEx({
    slug: 'fill-negated-class', title: 'Detect punctuation',
    prompt: 'Complete `hasSymbol` so it returns true when the text contains any character that is neither a word character nor whitespace (for example `!` or `@`).',
    template: 'function hasSymbol(text) {\n  return /[___\\w\\s]/.test(text);\n}',
    blanks: [['^']],
    hints: ['One character at the start of a class flips its meaning.'],
    explanation: 'A caret as the first character inside brackets negates the class, so `[^\\w\\s]` matches one character that is not a word character and not whitespace. That is exactly punctuation and symbols.',
    skills: ['character-classes'],
  }),
  fillEx({
    slug: 'fill-username-quantifier', title: 'Username length',
    prompt: 'Complete the pattern so a username is 3 to 16 word characters and nothing else.',
    template: 'const username = /^\\w___$/;',
    blanks: [['{3,16}']],
    hints: ['Braces give an exact range of repetitions.'],
    explanation: '`{3,16}` repeats `\\w` from 3 to 16 times, inclusive. Together with the anchors, the whole string must be that run of word characters.',
    skills: ['regex-basics', 'anchors'],
  }),
  fillEx({
    slug: 'fill-version-groups', title: 'Read a capture group',
    prompt: 'Complete `minorVersion` so `minorVersion("v2.10.3")` returns `10` and a bad string returns `null`.',
    template: 'function minorVersion(v) {\n  const m = v.match(/^v(\\d+)\\.(\\d+)\\.(\\d+)$/);\n  if (m === ___) return null;\n  return Number(m[___]);\n}',
    blanks: [['null'], ['2']],
    hints: ['What does `match` return on failure?', 'Groups are numbered by their opening parenthesis, starting at 1.'],
    explanation: '`match` returns `null` when nothing matches, so the guard compares to `null`. Index 0 is the whole match, index 1 the major number, and index 2 the minor number.',
    skills: ['capture-groups'],
  }),
  fillEx({
    slug: 'fill-named-group', title: 'Name a group',
    prompt: 'Complete the code so `year` holds `"2024"`.',
    template: 'const m = "2024-01-05".match(/(?<___>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})/);\nconst year = m.___.year;',
    blanks: [['year'], ['groups']],
    hints: ['The name goes inside the angle brackets.', 'Named captures live on a property of the match result.'],
    explanation: '`(?<year>...)` names the group, and the captured text appears at `m.groups.year`. Names keep reading code clear and survive edits that would shift numbered indexes.',
    skills: ['capture-groups'],
  }),
  fillEx({
    slug: 'fill-backreference-quotes', title: 'Same quote on both ends',
    prompt: 'Complete the pattern so it matches `"hi"` and `\'hi\'` but not a string that opens with one quote style and closes with the other.',
    template: 'const quoted = /([\'"]).*?___/;',
    blanks: [['\\1']],
    hints: ['You need the same character that group 1 captured.'],
    explanation: 'The backreference `\\1` matches exactly the text group 1 captured. If the string opened with a double quote, only a double quote can close it.',
    skills: ['capture-groups'],
  }),
  fillEx({
    slug: 'fill-lookahead-unit', title: 'A number by its unit',
    prompt: 'Complete the pattern so `"3px 4em 5px".match(re)` returns `["3", "5"]`: digits followed by `px`, without including `px` in the match.',
    template: 'const re = /\\d+(___px)/g;',
    blanks: [['?=']],
    hints: ['You need a zero-width check of what comes next.'],
    explanation: '`(?=px)` is a positive lookahead. It requires `px` to follow the digits but does not consume it, so each match is just the number.',
    skills: ['lookahead'],
  }),
  fillEx({
    slug: 'fill-null-guard', title: 'Count safely',
    prompt: 'Complete `countNumbers` so it returns 0 for text with no numbers instead of throwing.',
    template: 'function countNumbers(text) {\n  return (text.match(/\\d+/g) ___ []).length;\n}',
    blanks: [['??', '||']],
    hints: ['`match` returns `null` when nothing matches.'],
    explanation: 'When there are no numbers, `match` returns `null`, and `null.length` throws. `?? []` swaps the `null` for an empty array, whose length is 0.',
    skills: ['regex-flags'],
  }),
  fillEx({
    slug: 'fill-reorder-date', title: 'Reorder with captures',
    prompt: 'Complete the replacement so `"2024-01-05"` becomes `"05/01/2024"` (day/month/year).',
    template: 'const out = "2024-01-05".replace(/(\\d{4})-(\\d{2})-(\\d{2})/, "___/___/___");',
    blanks: [['$3'], ['$2'], ['$1']],
    hints: ['Group 1 is the year, group 2 the month, group 3 the day.'],
    explanation: 'In a replacement string, `$n` inserts group n. Writing `$3/$2/$1` rebuilds the three captured parts in reverse order with slashes.',
    skills: ['regex-replace', 'capture-groups'],
  }),
  fillEx({
    slug: 'fill-split-commas', title: 'Split a messy list',
    prompt: 'Complete the separator so `"a, b ,c".split(re)` returns `["a", "b", "c"]`.',
    template: 'const re = /___,___/;',
    blanks: [['\\s*'], ['\\s*']],
    hints: ['Spaces around the comma are optional, and there may be several.'],
    explanation: '`\\s*,\\s*` treats a comma plus any surrounding whitespace as the separator, so the stray spaces are absorbed and disappear along with the comma.',
    skills: ['regex-split'],
  }),
  fillEx({
    slug: 'fill-slug-dashes', title: 'Dashes in a slug',
    prompt: 'Complete the slug steps: turn each run of whitespace into one dash, then remove dashes at the start or end.',
    template: 'const dashed = cleaned.replace(/\\s___/g, "-");\nconst slug = dashed.replace(/^-+___-+$/g, "");',
    blanks: [['+'], ['|']],
    hints: ['A run means one or more.', 'The edge cleanup removes dashes at the start OR at the end.'],
    explanation: '`\\s+` matches a whole whitespace run, so three spaces become one dash instead of three. In the edge step, `|` joins two alternatives: dashes anchored at the start, or dashes anchored at the end.',
    skills: ['text-parsing', 'regex-replace'],
  }),
  fillEx({
    slug: 'fill-log-fields', title: 'Log line grammar',
    prompt: 'Complete the pattern for lines like `"2024-01-05 14:32:01 ERROR disk full"`: the date field may contain dashes, and the last field is a free-text message with spaces.',
    template: 'const re = /^(___) (\\S+) ([A-Z]+) (___)$/;',
    blanks: [['\\S+'], ['.*', '.+']],
    hints: ['`\\w` does not match a dash.', 'The message is "everything else".'],
    explanation: '`\\S+` matches a run of non-space characters, so the date with its dashes is one field. `(.*)` captures the rest of the line, spaces included, which is why the message cannot be split out on spaces.',
    skills: ['text-parsing'],
  }),
  fillEx({
    slug: 'fill-truncate-budget', title: 'Truncate within budget',
    prompt: 'Complete `truncate` so short text passes through and cut text is exactly `max` characters including the `"…"`.',
    template: 'function truncate(s, max) {\n  if (s.length ___ max) return s;\n  return s.slice(0, max ___ 1) + "…";\n}',
    blanks: [['<='], ['-']],
    hints: ['A string of exactly `max` characters already fits.', 'The ellipsis takes one of the allowed characters.'],
    explanation: 'Text with length up to and including `max` fits, so the check is `<=`. When cutting, `slice(0, max - 1)` leaves one character for the ellipsis, keeping the result at exactly `max`.',
    skills: ['text-algorithms'],
  }),
  fillEx({
    slug: 'fill-camel-to-snake', title: 'camelCase to snake_case',
    prompt: 'Complete `camelToSnake` so `"getUserName"` becomes `"get_user_name"`.',
    template: 'function camelToSnake(name) {\n  return name.replace(/[A-Z]/___, (m) => "_" + m.___());\n}',
    blanks: [['g'], ['toLowerCase']],
    hints: ['Every capital letter must change, not only the first.'],
    explanation: 'The `g` flag runs the replacer for every capital. Each capital is the boundary marker, and the replacer rebuilds it as an underscore plus the lowercase letter.',
    skills: ['case-conversion', 'regex-replace'],
  }),
  fillEx({
    slug: 'fill-vocab-basics', title: 'Pattern vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'To match a special character such as a dot literally, you ___ it with a backslash. A set of characters in square brackets is called a character ___. Symbols such as +, * and {2,5} that repeat the token before them are called ___.',
    blanks: [['escape'], ['class', 'set'], ['quantifiers']],
    hints: ['These terms come from the Regex Basics module.'],
    explanation: 'Escaping turns a special character back into a literal. A character class matches one character from a set. Quantifiers control how many times the previous token repeats.',
    skills: ['regex-basics'],
  }),
  fillEx({
    slug: 'fill-vocab-groups', title: 'Group vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word (hyphens allowed).',
    template: 'A group written as (?:...) groups without saving text, so it is called a ___ group. Writing \\1 inside a pattern to require the same text again is a ___. A check like (?=px) that looks at what follows without consuming it is a ___.',
    blanks: [['non-capturing', 'noncapturing'], ['backreference', 'back-reference'], ['lookahead', 'look-ahead']],
    hints: ['These terms come from the Groups & Captures module.'],
    explanation: 'Non-capturing groups keep group numbering tidy. A backreference repeats captured text inside the pattern. A lookahead asserts what comes next without making it part of the match.',
    skills: ['capture-groups', 'lookahead'],
  }),
  fillEx({
    slug: 'fill-vocab-methods', title: 'String method vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Without the g flag, replace changes only the ___ match. Instead of an array, matchAll returns an ___ of match objects. A function passed as the second argument of replace is called a ___ function.',
    blanks: [['first'], ['iterator'], ['replacer']],
    hints: ['These terms come from the Strings Meet Regex module.'],
    explanation: 'Only the `g` flag makes `replace` change every match. `matchAll` yields match objects one at a time through an iterator. A replacer function computes each replacement from the match and its groups.',
    skills: ['regex-replace'],
  }),
  fillEx({
    slug: 'fill-vocab-systems', title: 'Pipeline vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Removing every character that is not explicitly permitted is called an ___. Using raw user ids as metric labels creates high ___. A route pattern without ^ and $ is ___, so it can match a longer path by accident.',
    blanks: [['allowlist', 'whitelist'], ['cardinality'], ['unanchored']],
    hints: ['These terms come from the cleanup pipelines and systems view lessons.'],
    explanation: 'Allowlists fail safe on characters you never thought of. High cardinality means one metric series per id, which overwhelms a metrics system. Unanchored patterns match substrings, so routes and log parsers need both anchors.',
    skills: ['text-parsing', 'system-design'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input and the wrong result it produces. Read the code, run the example through it in your head, and click the line that causes the bug.

Regex bugs are often one character wide: a missing anchor, a missing flag, a missing backslash, or a group index off by one. Read each pattern slowly, token by token, and ask what it would do with the example input.

### Worked example

\`\`\`js
function isPrice(s) {
  return /^\\d+.\\d{2}$/.test(s);
}
\`\`\`

Symptom: \`isPrice("12x50")\` returns \`true\`. Read the pattern as a sentence: start, digits, **any character**, two digits, end. The \`.\` is not escaped, so it accepts the \`x\`. The bug is on line 2. The fix is \`\\.\`.

### Common mistakes

- Clicking the line where the wrong value *shows up* (often a \`return\`) instead of the line where it is *created*.
- Assuming the pattern is fine because it works on the happy-path example. Try the symptom's input.
- Missing that \`match\` can return \`null\`.
`, [
  spotEx({
    slug: 'spot-unanchored-zip', title: 'Six-digit ZIP accepted', difficulty: 1,
    prompt: '`isZip("123456")` returns `true`, but a ZIP code must be exactly five digits. Click the buggy line.',
    code: code`
      function isZip(s) {
        const pattern = /\\d{5}/;
        return pattern.test(s);
      }`,
    bugLines: [2],
    hints: ['Where in the string is the pattern allowed to match?'],
    explanation: 'Without anchors, `test` finds five digits inside the six-digit string and succeeds. Line 2 should be `/^\\d{5}$/` so the five digits must be the entire string.',
    skills: ['debugging', 'anchors'],
  }),
  spotEx({
    slug: 'spot-regexp-string-escape', title: 'Numbers never found',
    prompt: '`hasNumber("42 items")` returns `false`, while `hasNumber("add")` returns `true`. Click the buggy line.',
    code: code`
      function hasNumber(text) {
        const re = new RegExp("\\d+");
        return re.test(text);
      }`,
    bugLines: [2],
    hints: ['What does the string literal `"\\d+"` contain after JavaScript processes it?'],
    explanation: 'In a string literal, `\\d` is not a recognized escape, so it becomes plain `d`. The pattern is really `d+`, which matches letters d. Line 2 needs a doubled backslash: `new RegExp("\\\\d+")`, or simply the literal `/\\d+/`.',
    skills: ['debugging', 'regex-basics'],
  }),
  spotEx({
    slug: 'spot-alternation-precedence', title: 'Category is a pet',
    prompt: '`isPet("category")` returns `true`. Only `"cat"` and `"dog"` should pass. Click the buggy line.',
    code: code`
      function isPet(word) {
        const re = /^cat|dog$/;
        return re.test(word.toLowerCase());
      }`,
    bugLines: [2],
    hints: ['How far does `|` reach on each side?'],
    explanation: 'Alternation has the lowest precedence, so the pattern means "starts with cat" OR "ends with dog". `"category"` starts with cat. Grouping the branches, `/^(?:cat|dog)$/`, applies both anchors to both words.',
    skills: ['debugging', 'capture-groups'],
  }),
  spotEx({
    slug: 'spot-match-null', title: 'Crash on text without an order', difficulty: 1,
    prompt: '`orderId("no order here")` throws `TypeError: Cannot read properties of null (reading \'1\')` instead of returning `null`. Click the buggy line.',
    code: code`
      function orderId(text) {
        const m = text.match(/#(\\d+)/);
        return m[1];
      }`,
    bugLines: [3],
    hints: ['What does `match` return when nothing matches?'],
    explanation: '`match` returns `null` on failure, and line 3 indexes into it without checking. Line 3 should guard first: `return m ? m[1] : null;`.',
    skills: ['debugging', 'capture-groups'],
  }),
  spotEx({
    slug: 'spot-group-zero', title: 'Major version is NaN',
    prompt: '`parseVersion("2.10.3")` returns `{ major: NaN, minor: 10 }`. Click the buggy line.',
    code: code`
      function parseVersion(v) {
        const m = v.match(/^(\\d+)\\.(\\d+)\\.(\\d+)$/);
        if (!m) return null;
        return { major: Number(m[0]), minor: Number(m[2]) };
      }`,
    bugLines: [4],
    hints: ['What does index 0 of a match result hold?'],
    explanation: 'Index 0 is the whole match, `"2.10.3"`, and `Number("2.10.3")` is `NaN`. The first group is at index 1, so line 4 should read `m[1]` for the major number.',
    skills: ['debugging', 'capture-groups'],
  }),
  spotEx({
    slug: 'spot-named-groups-property', title: 'Year is undefined',
    prompt: '`yearOf("2024-01-05")` returns `undefined` instead of `"2024"`. Click the buggy line.',
    code: code`
      function yearOf(date) {
        const m = date.match(/^(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})$/);
        if (!m) return null;
        return m.year;
      }`,
    bugLines: [4],
    hints: ['Where do named captures live on the match result?'],
    explanation: 'Named groups are stored on `m.groups`, not on the match array itself. Line 4 should return `m.groups.year`.',
    skills: ['debugging', 'capture-groups'],
  }),
  spotEx({
    slug: 'spot-lookahead-no-dotstar', title: 'Strong password rejected',
    prompt: '`isStrong("Secret99")` returns `false`, though it has a digit, an uppercase letter, and 8 characters. `isStrong("9Secret9")` returns `true`. Click the buggy line.',
    code: code`
      function isStrong(pw) {
        const re = /^(?=\\d)(?=.*[A-Z]).{8,}$/;
        return re.test(pw);
      }`,
    bugLines: [2],
    hints: ['Why does it pass only when the password starts with a digit?'],
    explanation: '`(?=\\d)` at position 0 requires the very first character to be a digit. To mean "a digit somewhere", the lookahead needs `.*` in front: `(?=.*\\d)`.',
    skills: ['debugging', 'lookahead'],
  }),
  spotEx({
    slug: 'spot-match-g-drops-groups', title: 'Tags cut to one letter',
    prompt: '`tags("#js #node")` returns `["j", "n"]` instead of `["js", "node"]`. Click the buggy line.',
    code: code`
      function tags(text) {
        const out = [];
        for (const m of text.match(/#(\\w+)/g) ?? []) out.push(m[1]);
        return out;
      }`,
    bugLines: [3],
    hints: ['With the `g` flag, what does each element of the `match` result contain?'],
    explanation: '`match` with `g` returns plain full-match strings like `"#js"`, so `m[1]` is the second character of the string. Line 3 should loop over `text.matchAll(/#(\\w+)/g)`, which yields match objects whose `[1]` is the group.',
    skills: ['debugging', 'capture-groups'],
  }),
  spotEx({
    slug: 'spot-matchall-no-g', title: 'matchAll throws',
    prompt: '`numbers("a1 b22")` throws `TypeError: String.prototype.matchAll called with a non-global RegExp argument`. Click the buggy line.',
    code: code`
      function numbers(text) {
        const result = [];
        for (const m of text.matchAll(/\\d+/)) {
          result.push(Number(m[0]));
        }
        return result;
      }`,
    bugLines: [3],
    hints: ['Read the error message: what kind of RegExp does `matchAll` require?'],
    explanation: '`matchAll` requires the `g` flag and throws without it. Line 3 should use `/\\d+/g`.',
    skills: ['debugging', 'regex-flags'],
  }),
  spotEx({
    slug: 'spot-redact-first-only', title: 'Secrets leak into the log',
    prompt: '`redact("token=abc token=def card 12345678 and 87654321")` returns `"token=*** token=def card #### and 87654321"`. Every token and every long number should be masked. Click the buggy lines.',
    code: code`
      function redact(line) {
        const noTokens = line.replace(/token=\\S+/, "token=***");
        return noTokens.replace(/\\d{4,}/, "####");
      }`,
    bugLines: [2, 3],
    hints: ['How many matches does `replace` change without a flag?', 'Both replace calls have the same problem.'],
    explanation: 'Without the `g` flag, `replace` changes only the first match, so the second token and the second number survive. Both line 2 and line 3 need `g`: `/token=\\S+/g` and `/\\d{4,}/g`.',
    skills: ['debugging', 'regex-replace'],
  }),
  spotEx({
    slug: 'spot-replacement-string-method', title: 'camelCase that is not camel',
    prompt: '`snakeToCamel("max_retry_count")` returns `"maxretrycount"` instead of `"maxRetryCount"`. Click the buggy line.',
    code: code`
      function snakeToCamel(name) {
        const pattern = /_([a-z0-9])/g;
        return name.replace(pattern, "$1".toUpperCase());
      }`,
    bugLines: [3],
    hints: ['When does `.toUpperCase()` run, and on what text?'],
    explanation: '`"$1".toUpperCase()` runs once, before `replace`, on the literal text `$1`, which has no letters to change. The replacement is still `$1`, so each letter is kept lowercase. Line 3 needs a replacer function: `(m, c) => c.toUpperCase()`.',
    skills: ['debugging', 'case-conversion'],
  }),
  spotEx({
    slug: 'spot-replacer-undefined', title: 'Template prints undefined',
    prompt: '`render("Hi {name}, {typo}", { name: "Ada" })` returns `"Hi Ada, undefined"`. Unknown placeholders should stay as they are. Click the buggy line.',
    code: code`
      function render(template, data) {
        return template.replace(/\\{(\\w+)\\}/g, (m, key) => {
          return String(data[key]);
        });
      }`,
    bugLines: [3],
    hints: ['What is `data.typo`, and what does `String` turn it into?'],
    explanation: 'For a missing key, `data[key]` is `undefined`, and `String(undefined)` is the text `"undefined"`. Line 3 should fall back to the original match: `return key in data ? String(data[key]) : m;`.',
    skills: ['debugging', 'regex-replace'],
  }),
  spotEx({
    slug: 'spot-split-edges', title: 'Empty words at the edges',
    prompt: '`words("  hi there ")` returns `["", "hi", "there", ""]` instead of `["hi", "there"]`. Click the buggy line.',
    code: code`
      function words(text) {
        if (text.trim() === "") return [];
        return text.split(/\\s+/);
      }`,
    bugLines: [3],
    hints: ['What does `split` produce for a separator at the very start of the string?'],
    explanation: 'Leading and trailing whitespace are separators too, so `split` returns an empty string before the first one and after the last one. Line 3 should trim first: `text.trim().split(/\\s+/)`.',
    skills: ['debugging', 'regex-split'],
  }),
  spotEx({
    slug: 'spot-slug-lowercase-last', title: 'Slug loses its capitals',
    prompt: '`slugify("Hello World")` returns `"ello-orld"` instead of `"hello-world"`. Click the buggy lines.',
    code: code`
      function slugify(title) {
        const cleaned = title.trim().replace(/[^a-z0-9\\s-]/g, "");
        const dashed = cleaned.replace(/\\s+/g, "-");
        return dashed.toLowerCase();
      }`,
    bugLines: [2, 4],
    hints: ['The allowlist only allows lowercase letters. What happens to `H` and `W`?', 'The lowercase step is in the wrong place in the pipeline.'],
    explanation: 'Line 2 runs the lowercase-only allowlist before anything is lowercased, so the capital letters are deleted. Lowercasing must move to line 2 (`title.toLowerCase().trim()...`), and line 4 then returns `dashed` unchanged. Pipeline order matters.',
    skills: ['debugging', 'text-parsing'],
  }),
  spotEx({
    slug: 'spot-log-word-fields', title: 'Every log line rejected',
    prompt: '`parseLogLine("2024-01-05 14:32:01 ERROR disk full")` returns `null`. Click the buggy line.',
    code: code`
      function parseLogLine(line) {
        const m = line.match(/^(\\w+) (\\w+) ([A-Z]+) (.*)$/);
        if (!m) return null;
        return { date: m[1], time: m[2], level: m[3], message: m[4] };
      }`,
    bugLines: [2],
    hints: ['Does `\\w` match `-` or `:`?'],
    explanation: '`\\w` matches letters, digits, and underscores only, so `\\w+` stops at the first dash of the date and the anchored pattern fails. Line 2 should use `\\S+` for the date and time fields.',
    skills: ['debugging', 'text-parsing'],
  }),
  spotEx({
    slug: 'spot-truncate-over-budget', title: 'One character too long', difficulty: 1,
    prompt: '`truncate("hello world", 8)` returns `"hello wo…"`, which is 9 characters. The result must be at most 8. Click the buggy line.',
    code: code`
      function truncate(s, max) {
        if (s.length <= max) return s;
        return s.slice(0, max) + "…";
      }`,
    bugLines: [3],
    hints: ['Count the ellipsis as a character.'],
    explanation: 'Slicing to `max` and then appending the ellipsis gives `max + 1` characters. Line 3 should slice to `max - 1`.',
    skills: ['debugging', 'text-algorithms'],
  }),
  spotEx({
    slug: 'spot-wrap-missing-space', title: 'Wrapped line too wide',
    prompt: '`wrap(["ab", "cd"], 4)` returns `["ab cd"]`, a 5-character line, instead of `["ab", "cd"]`. Click the buggy line.',
    code: code`
      function wrap(words, width) {
        const lines = [];
        let current = "";
        for (const word of words) {
          if (current === "") current = word;
          else if (current.length + word.length <= width) current += " " + word;
          else { lines.push(current); current = word; }
        }
        if (current !== "") lines.push(current);
        return lines;
      }`,
    bugLines: [6],
    hints: ['When two words are joined, how many characters does the joined line have?'],
    explanation: 'Joining adds a space, so the real length is `current.length + 1 + word.length`. Line 6 measures without the space: `2 + 2 <= 4` passes, but the line `"ab cd"` is 5 characters.',
    skills: ['debugging', 'text-algorithms'],
  }),
  spotEx({
    slug: 'spot-common-prefix-loop', title: 'Identical strings hang',
    prompt: '`commonPrefix("abc", "abc")` never returns (an infinite loop). `commonPrefix("abc", "abd")` works. Click the buggy line.',
    code: code`
      function commonPrefix(a, b) {
        let i = 0;
        while (a[i] === b[i]) i++;
        return a.slice(0, i);
      }`,
    bugLines: [3],
    hints: ['What is `"abc"[3]`? What is `undefined === undefined`?'],
    explanation: 'Past the end of both strings, `a[i]` and `b[i]` are both `undefined`, which are equal, so the loop never stops. Line 3 must also check the bounds: `while (i < a.length && i < b.length && a[i] === b[i])`.',
    skills: ['debugging', 'text-algorithms'],
  }),
  spotEx({
    slug: 'spot-route-unanchored', title: 'Route matches a longer path',
    prompt: '`matchRoute("/users/:id", "/users/42/delete")` returns `{ id: "42" }` instead of `null`. Click the buggy line.',
    code: code`
      function matchRoute(pattern, path) {
        const source = pattern.replace(/:(\\w+)/g, "(?<$1>[^/]+)");
        const m = new RegExp(source).exec(path);
        return m ? { ...m.groups } : null;
      }`,
    bugLines: [3],
    hints: ['Must the whole path fit the pattern, or just part of it?'],
    explanation: 'The compiled pattern has no anchors, so it matches the `/users/42` prefix of the longer path. Line 3 should build `new RegExp("^" + source + "$")`.',
    skills: ['debugging', 'system-design'],
  }),
  spotEx({
    slug: 'spot-route-order', title: 'The me route is unreachable',
    prompt: 'With this table, `firstMatch(routes, "/users/me")` returns `{ name: "user", params: { id: "me" } }` instead of the `"me"` route. `matchRoute` works correctly. Click the buggy lines.',
    code: code`
      const routes = [
        { name: "user", pattern: "/users/:id" },
        { name: "me", pattern: "/users/me" },
      ];
      function firstMatch(routes, path) {
        for (const r of routes) {
          const params = matchRoute(r.pattern, path);
          if (params) return { name: r.name, params };
        }
        return null;
      }`,
    bugLines: [2, 3],
    hints: ['The table is tried in order and the first match wins.', 'Which route is more specific?'],
    explanation: 'Routes are tried top to bottom, and `/users/:id` also matches `/users/me`, capturing `me` as an id. The specific route must come first, so lines 2 and 3 swap places.',
    skills: ['debugging', 'system-design'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a token and its meaning, an expression and its result, a task and the method that fits it. Regex has many small symbols that look alike, such as \`\\b\` and \`\\B\`, \`$1\` and \`\\1\`, or \`(?:\` and \`(?=\`. Seeing them side by side is how you learn to tell them apart.

### Worked example

Match each token to its meaning: \`+\`, \`*\`, \`?\` against "one or more", "zero or more", "zero or one".

Start with the one you are surest of. \`+\` is "one or more" (as in \`\\d+\`, a run of digits). That leaves two. \`?\` makes something optional, so it is "zero or one". The last pair, \`*\` with "zero or more", follows by elimination. Then check it: \`/ab*c/\` matches \`ac\`, so \`*\` must allow zero.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a surface feature, such as two items that both mention "group", instead of what each one does.
- Not checking the last pair. Elimination can hide a mistake made earlier.
`, [
  matchEx({
    slug: 'match-quantifiers', title: 'Quantifiers',
    prompt: 'Match each quantifier with how many times it repeats the token before it.',
    pairs: [['`+`', 'one or more'], ['`*`', 'zero or more'], ['`?`', 'zero or one'], ['`{3}`', 'exactly three'], ['`{2,}`', 'two or more']],
    hints: ['`?` makes a token optional.'],
    explanation: 'Quantifiers attach to the single token before them. `+`, `*`, and `?` are shorthands, and braces give exact counts or ranges.',
    skills: ['regex-basics'],
  }),
  matchEx({
    slug: 'match-shorthands', title: 'Shorthand classes',
    prompt: 'Match each token with the single character it matches.',
    pairs: [['`\\d`', 'a digit 0 to 9'], ['`\\w`', 'a letter, digit, or underscore'], ['`\\s`', 'a whitespace character'], ['`\\D`', 'any character that is not a digit'], ['`.`', 'any character except a newline']],
    hints: ['Uppercase shorthands negate their lowercase twins.'],
    explanation: 'Each shorthand stands for a character class. `\\w` includes digits and the underscore, and the uppercase forms such as `\\D` mean "not" the lowercase set.',
    skills: ['character-classes'],
  }),
  matchEx({
    slug: 'match-zero-width', title: 'Zero-width assertions',
    prompt: 'Match each assertion with the position it checks. None of them consume characters.',
    pairs: [['`^`', 'the start of the string'], ['`$`', 'the end of the string'], ['`\\b`', 'between a word and a non-word character'], ['`(?=px)`', 'the next characters are px'], ['`(?!px)`', 'the next characters are not px']],
    explanation: 'Anchors, word boundaries, and lookaheads all match positions. They check a condition and then matching continues from the same spot.',
    skills: ['anchors', 'lookahead'],
  }),
  matchEx({
    slug: 'match-group-syntax', title: 'Group syntax',
    prompt: 'Match each piece of syntax with what it does.',
    pairs: [['`(abc)`', 'groups and saves a numbered capture'], ['`(?:abc)`', 'groups without saving anything'], ['`(?<id>abc)`', 'saves a capture under a name'], ['`\\1`', 'requires the text of group 1 again'], ['`a|b`', 'matches either branch']],
    hints: ['Only one of these is used to repeat text that was already captured.'],
    explanation: 'Plain parentheses group and capture. `(?:...)` only groups, and `(?<name>...)` captures under a name. `\\1` is a backreference inside the pattern, and `|` chooses between alternatives.',
    skills: ['capture-groups'],
  }),
  matchEx({
    slug: 'match-match-results', title: 'What match returns', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [['`"a1 b22".match(/\\d+/)[0]`', '"1"'], ['`"a1 b22".match(/\\d+/g)`', '["1", "22"]'], ['`"abc".match(/\\d/)`', 'null'], ['`"a1 b22".match(/\\d+/g).length`', '2'], ['`"a1b22".split(/\\d+/)`', '["a", "b", ""]']],
    hints: ['Without `g`, you get the first match only.', 'A separator at the very end leaves an empty string.'],
    explanation: 'Without `g`, `match` returns the first match object. With `g`, it returns every full match as a string. No match gives `null`. Splitting on digit runs removes them, and the trailing `22` leaves an empty final piece.',
    skills: ['regex-flags', 'regex-split'],
  }),
  matchEx({
    slug: 'match-replacement-tokens', title: 'Replacement tokens',
    prompt: 'Match each token in a replacement string with what it inserts.',
    pairs: [['`$1`', 'the text of group 1'], ['`$&`', 'the whole match'], ['`$<year>`', 'the named group year'], ['`$$`', 'a literal dollar sign']],
    explanation: 'Replacement strings use `$` tokens. `$&` is handy for wrapping a match, and `$$` is the escape for a real dollar sign.',
    skills: ['regex-replace'],
  }),
  matchEx({
    slug: 'match-method-for-job', title: 'The right method',
    prompt: 'Match each task with the method that does it most directly.',
    pairs: [['Does the text contain a match at all?', 're.test(text)'], ['The first match and its groups', 'text.match(re) without g'], ['Every match as plain strings', 'text.match(re) with g'], ['Every match with its groups and index', 'text.matchAll(re)'], ['Compute each replacement from the match', 'text.replace(re, fn)'], ['Break the text apart on a pattern', 'text.split(re)']],
    hints: ['Only one method gives you every match together with its groups.'],
    explanation: '`test` answers yes or no. `match` changes behavior with `g`: first match with groups, or all matches as strings. `matchAll` gives every match with groups. A replacer function computes replacements, and `split` cuts on a pattern.',
    skills: ['regex-replace', 'capture-groups'],
  }),
  matchEx({
    slug: 'match-replace-results', title: 'What replace returns', difficulty: 2,
    prompt: 'Match each expression with the string it returns.',
    pairs: [['`"hello world".replace(/o/, "0")`', 'hell0 world'], ['`"hello world".replace(/o/g, "0")`', 'hell0 w0rld'], ['`"price: 5".replace(/\\d+/, "[$&]")`', 'price: [5]'], ['`"2024-01-05".replace(/(\\d+)-(\\d+)-(\\d+)/, "$3.$2.$1")`', '05.01.2024'], ['`"a-b".replace(/-/, "$$")`', 'a$b']],
    hints: ['Without `g`, only the first `o` changes.', '`$$` inserts one dollar sign.'],
    explanation: 'The `g` flag decides whether one or all matches change. `$&` wraps the whole match, `$3.$2.$1` reorders captures, and `$$` produces a single literal `$`.',
    skills: ['regex-replace'],
  }),
  matchEx({
    slug: 'match-slug-steps', title: 'Slug pipeline steps',
    prompt: 'Match each slug pipeline step with the job it does.',
    pairs: [['`toLowerCase()` first', 'lets the allowlist list only a-z'], ['`trim()`', 'removes spaces at both ends'], ['`replace(/[^a-z0-9\\s-]/g, "")`', 'deletes every character not allowed'], ['`replace(/\\s+/g, "-")`', 'turns each whitespace run into one dash'], ['`replace(/^-+|-+$/g, "")`', 'strips dashes at the edges']],
    explanation: 'A slug is built by a pipeline of small ordered steps. Each step works on the output of the previous one, so lowercasing comes before the lowercase-only allowlist.',
    skills: ['text-parsing'],
  }),
  matchEx({
    slug: 'match-case-conversions', title: 'Case conversions', difficulty: 2,
    prompt: 'Match each replace call with the conversion it performs.',
    pairs: [['`name.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase())`', 'camelCase to snake_case'], ['`name.replace(/_([a-z0-9])/g, (m, c) => c.toUpperCase())`', 'snake_case to camelCase'], ['`name.replace(/-([a-z0-9])/g, (m, c) => c.toUpperCase())`', 'kebab-case to camelCase'], ['`name.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())`', 'camelCase to kebab-case'], ['`text.replace(/\\b[a-z]/g, (c) => c.toUpperCase())`', 'Capitalize Each Word']],
    hints: ['Look at which character is matched: a capital, an underscore, or a dash.'],
    explanation: 'Each conversion finds the boundary marker and rewrites it. Leaving camelCase, the marker is a capital letter. Entering camelCase, the marker is an underscore or dash, which the replacer drops while uppercasing the captured letter.',
    skills: ['case-conversion'],
  }),
  matchEx({
    slug: 'match-text-algorithms', title: 'Text algorithms',
    prompt: 'Match each algorithm with how it works.',
    pairs: [['truncate', 'cut to the budget and mark the cut with an ellipsis'], ['greedy word wrap', 'add words to a line until the next one does not fit'], ['common prefix', 'walk both strings while characters agree'], ['difference count', 'count the positions where characters differ'], ['normalized comparison', 'clean both strings the same way, then use ===']],
    explanation: 'These small loops are the text algorithms from the last module. Most of them operate on normalized text, so the regex work happens first and the algorithm runs on its output.',
    skills: ['text-algorithms'],
  }),
  matchEx({
    slug: 'match-systems-view', title: 'Text processing at scale',
    prompt: 'Match each systems concern with what it means.',
    pairs: [['route compilation', 'turn /users/:id into an anchored regex with named groups'], ['log parsing', 'run one anchored pattern over every line to get fields'], ['path normalization', 'replace ids with :id so metric labels stay few'], ['redaction', 'mask secrets before a line leaves the process'], ['ReDoS', 'a backtracking pattern frozen by crafted input']],
    explanation: 'Each idea reuses a skill from the course at scale: named groups for routing, anchored patterns for logs, `replace` for normalization and redaction. ReDoS is the reason patterns on untrusted input stay simple.',
    skills: ['system-design'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. For regex steps, that usually means running the example string through the pattern in your head, one token at a time.

### Worked example

Here is the habit in miniature. The pattern is \`/^\\d{3}-\\d{4}$/\` and the input is \`"555-12345"\`.

1. Read the pattern as a sentence: start, three digits, a dash, four digits, end.
2. Predict: \`555\` fits, the dash fits, \`1234\` fits, and then \`$\` needs the end, but a \`5\` is still there. So the result is \`false\`.
3. Reveal and compare. If you guessed \`true\`, look again at what the \`$\` anchor demands.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Predicting from the goal instead of from the code. Trace what the pattern actually does, not what the author meant.
`, [
  stepsEx({
    slug: 'worked-validate-zip', title: 'From one digit to a ZIP validator', difficulty: 1,
    prompt: 'Goal: build `isZip(s)` that accepts exactly five digits and nothing else.',
    steps: [
      { text: 'Start small: `/\\d/` matches a single digit anywhere in the string.',
        question: 'What does `/\\d/.test("abc1")` return?', options: ['`true`', '`false`'], answer: 0 },
      { text: 'It returns `true`, because one digit anywhere is enough for `test`. We need five in a row, so add a quantifier: `/\\d{5}/`.',
        question: 'What does `/\\d{5}/.test("123456")` return?', options: ['`true`', '`false`'], answer: 0 },
      { text: 'It returns `true`: five digits appear inside the six-digit string, and the pattern is not pinned to the edges. Anchor both ends: `/^\\d{5}$/`.',
        question: 'What does `/^\\d{5}$/.test(" 02134")` (with a leading space) return?', options: ['`true`', '`false`'], answer: 1 },
      { text: 'It returns `false`, because `^` requires a digit at position 0. Final version:\n\n```js\nfunction isZip(s) {\n  return /^\\d{5}$/.test(s.trim());\n}\n```\n\nTrimming first forgives stray spaces from a form, and the anchors reject everything else.' },
    ],
    hints: ['`test` succeeds on a match anywhere unless the pattern is anchored.'],
    explanation: 'Each step fixes one problem: the quantifier sets the count and the anchors make the pattern cover the whole string. Trimming user input before validating is a separate, deliberate choice.',
    skills: ['anchors', 'regex-basics'],
  }),
  stepsEx({
    slug: 'worked-parse-version', title: 'Parsing a version string',
    prompt: 'Goal: `parseVersion(v)` turns `"v2.10.3"` or `"2.10.3"` into `{ major: 2, minor: 10, patch: 3 }`, and returns `null` for anything else.',
    steps: [
      { text: 'Capture each number with a group and escape the dots: `/(\\d+)\\.(\\d+)\\.(\\d+)/`.',
        question: 'Does this pattern match `"2.10.3-beta"`?', options: ['Yes, it matches the `2.10.3` part', 'No, the extra text makes it fail'], answer: 0 },
      { text: 'Without anchors it matches the `2.10.3` part and ignores the rest. Anchor it and allow an optional `v`: `/^v?(\\d+)\\.(\\d+)\\.(\\d+)$/`.',
        question: 'For `"v2.10.3"`, what is `m[1]`?', options: ['`"2"` (a string)', '`2` (a plain number)', '`"v2"`'], answer: 0 },
      { text: 'The `v` is outside the group, so `m[1]` is `"2"`. Captures are always strings, so convert them with `Number`. Next, think about failure.',
        question: 'What does `"2.10".match(/^v?(\\d+)\\.(\\d+)\\.(\\d+)$/)` return?', options: ['`null`', 'An empty array', 'A match with `m[3]` undefined'], answer: 0 },
      { text: 'No match means `null`, so guard before indexing. Final version:\n\n```js\nfunction parseVersion(v) {\n  const m = v.match(/^v?(\\d+)\\.(\\d+)\\.(\\d+)$/);\n  if (!m) return null;\n  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };\n}\n```' },
    ],
    hints: ['Groups capture text, not numbers.'],
    explanation: 'Escaped dots and anchors make the pattern a validator, the groups extract the three parts, and `Number` converts the captured strings. The null check is part of the contract because `match` returns `null` on failure.',
    skills: ['capture-groups'],
  }),
  stepsEx({
    slug: 'worked-us-date-iso', title: 'Rewriting dates with named groups',
    prompt: 'Goal: `usDatesToIso(text)` rewrites every `MM/DD/YYYY` date in a sentence as `YYYY-MM-DD`.',
    steps: [
      { text: 'Name the parts: `/(?<month>\\d{2})\\/(?<day>\\d{2})\\/(?<year>\\d{4})/`. The slashes are escaped because `/` ends a regex literal.',
        question: 'In a replacement string, how do you insert the named group `month`?', options: ['`$<month>`', '`\\k<month>`', '`${month}`'], answer: 0 },
      { text: '`$<month>` inserts a named group in a replacement. (`\\k<month>` is the backreference form used inside a pattern.) So the replacement is `"$<year>-$<month>-$<day>"`.',
        question: 'With this unanchored pattern, what does `"Due 01/05/2024 at noon".replace(re, "$<year>-$<month>-$<day>")` return?', options: ['`"Due 2024-01-05 at noon"`', '`"2024-01-05"`'], answer: 0 },
      { text: '`replace` only rewrites the matched part, so the rest of the sentence is kept. Now try a sentence with two dates.',
        question: 'Without the `g` flag, how many dates in `"01/05/2024 or 02/06/2024"` change?', options: ['Only the first', 'Both'], answer: 0 },
      { text: 'Only the first, so add `g`. Final version:\n\n```js\nfunction usDatesToIso(text) {\n  const re = /(?<month>\\d{2})\\/(?<day>\\d{2})\\/(?<year>\\d{4})/g;\n  return text.replace(re, "$<year>-$<month>-$<day>");\n}\n```\n\nThe names make the replacement read like the output format.' },
    ],
    hints: ['Patterns use `\\k<name>`; replacements use `$<name>`.'],
    explanation: 'Named groups make both the pattern and the replacement self-documenting. The pattern is left unanchored on purpose because it searches inside a sentence, and `g` rewrites every date instead of only the first.',
    skills: ['capture-groups', 'regex-replace'],
  }),
  stepsEx({
    slug: 'worked-password-lookahead', title: 'Stacking lookaheads',
    prompt: 'Goal: `isStrong(pw)` requires at least 8 characters, at least one digit, and at least one uppercase letter, in a single regex.',
    steps: [
      { text: 'The length rule alone is `/^.{8,}$/`. The digit rule must be checked without consuming characters, so that the length check still sees the whole string.',
        question: 'Which piece says "contains a digit somewhere" without consuming anything?', options: ['`(?=.*\\d)`', '`\\d`', '`(?=\\d)`'], answer: 0 },
      { text: 'A lookahead is zero-width. Put `(?=.*\\d)` right after `^`: it scans ahead from position 0 for a digit, then matching resumes at position 0.',
        question: 'Why is `.*` needed inside the lookahead?', options: ['Without it, the digit would have to be the very first character', 'It makes the lookahead capture the digit'], answer: 0 },
      { text: 'Exactly. `(?=\\d)` alone only checks the next character. Stack a second lookahead for uppercase: `(?=.*[A-Z])`.',
        question: 'Does `"secret99"` pass `/^(?=.*\\d)(?=.*[A-Z]).{8,}$/`?', options: ['No, it has no uppercase letter', 'Yes, it has 8 characters and digits'], answer: 0 },
      { text: 'One failed assertion sinks the whole match. Final version:\n\n```js\nfunction isStrong(pw) {\n  return /^(?=.*\\d)(?=.*[A-Z]).{8,}$/.test(pw);\n}\n```\n\nEach lookahead adds one AND condition, all checked from the start.' },
    ],
    hints: ['Lookaheads check a condition and then return to the same position.'],
    explanation: 'Stacked lookaheads are the standard way to express AND in one regex. Each one scans the whole string from position 0, and the final `.{8,}$` measures the length.',
    skills: ['lookahead'],
  }),
  stepsEx({
    slug: 'worked-word-positions', title: 'Every match with its position',
    prompt: 'Goal: `wordPositions("hi bob")` returns `[{ word: "hi", index: 0 }, { word: "bob", index: 3 }]`.',
    steps: [
      { text: 'Try `text.match(/\\w+/)` first.',
        question: 'What does it give you?', options: ['Only the first word, as a match object with `index` 0', 'Every word with its index'], answer: 0 },
      { text: 'Without `g`, `match` stops at the first match. Add `g`: `text.match(/\\w+/g)` returns `["hi", "bob"]`.',
        question: 'Does that result tell you where each word starts?', options: ['No, they are plain strings', 'Yes, each string has an `index`'], answer: 0 },
      { text: 'With `g`, `match` returns plain strings and drops positions and groups. `matchAll` returns full match objects, each with `index`.',
        question: 'What happens if you call `text.matchAll(/\\w+/)` without `g`?', options: ['It throws a TypeError', 'It returns only the first match'], answer: 0 },
      { text: '`matchAll` requires `g`. Final version:\n\n```js\nfunction wordPositions(text) {\n  return [...text.matchAll(/\\w+/g)].map((m) => ({ word: m[0], index: m.index }));\n}\n```\n\nSpreading the iterator into an array lets you `map` it.' },
    ],
    hints: ['Only one method gives every match together with its details.'],
    explanation: '`match` without `g` gives one detailed match. With `g` it gives many plain strings. `matchAll` gives many detailed matches, which is what this task needs.',
    skills: ['capture-groups', 'regex-flags'],
  }),
  stepsEx({
    slug: 'worked-phone-normalize', title: 'Normalizing phone numbers',
    prompt: 'Goal: `normalizePhone(s)` turns `"(555) 123-4567"`, `"555.123.4567"`, and `"1-555-123-4567"` into `"555-123-4567"`, and returns `null` for anything else.',
    steps: [
      { text: 'The formats differ only in punctuation, so remove everything that is not a digit: `s.replace(/\\D/g, "")`.',
        question: 'What does `"(555) 123-4567"` become?', options: ['`"5551234567"`', '`"555 1234567"`', '`"(555)1234567"`'], answer: 0 },
      { text: '`\\D` matches any non-digit, so only the ten digits remain. `"1-555-123-4567"` becomes `"15551234567"`, eleven digits with a leading country code. Drop it: `if (digits.length === 11 && digits[0] === "1") digits = digits.slice(1);`.',
        question: 'After that, how many digits must remain for a valid number?', options: ['10', '11', 'Any number'], answer: 0 },
      { text: 'Anything other than ten digits is invalid and returns `null`. Now format with groups: `digits.replace(/^(\\d{3})(\\d{3})(\\d{4})$/, "$1-$2-$3")`.',
        question: 'What does that give for `"5551234567"`?', options: ['`"555-123-4567"`', '`"$1-$2-$3"`', '`"5551234567"`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction normalizePhone(s) {\n  let digits = s.replace(/\\D/g, "");\n  if (digits.length === 11 && digits[0] === "1") digits = digits.slice(1);\n  if (digits.length !== 10) return null;\n  return digits.replace(/^(\\d{3})(\\d{3})(\\d{4})$/, "$1-$2-$3");\n}\n```\n\nNormalize first, validate the clean form, then format.' },
    ],
    hints: ['Strip the punctuation first; then every format looks the same.'],
    explanation: 'Removing non-digits collapses every input format into one canonical form. Validation and formatting are then simple, because they only ever see digits.',
    skills: ['regex-replace', 'text-parsing'],
  }),
  stepsEx({
    slug: 'worked-bold-render', title: 'Rendering **bold** text',
    prompt: 'Goal: `renderBold("**a** and **b**")` returns `"<b>a</b> and <b>b</b>"`.',
    steps: [
      { text: 'First try: `text.replace(/\\*\\*(.+)\\*\\*/g, "<b>$1</b>")`. The asterisks are escaped because `*` is a quantifier.',
        question: 'On `"**a** and **b**"`, what does `(.+)` capture?', options: ['`a** and **b`', '`a`, then `b`'], answer: 0 },
      { text: '`.+` is **greedy**: it grabs as much as it can, then backs off only until the final `**` fits. One big match wraps everything. Add `?` to make it lazy: `(.+?)` takes as little as possible.',
        question: 'With `(.+?)`, what gets captured?', options: ['`a`, then `b` in a second match', '`a** and **b`'], answer: 0 },
      { text: 'The lazy group stops at the first closing `**`, so each pair is its own match and the `g` flag finds both.',
        question: 'What does the lazy version do with `"2 ** 3"` (one pair of asterisks, no closing pair)?', options: ['Leaves it unchanged', 'Returns `"2 <b> 3</b>"`'], answer: 0 },
      { text: 'There is no closing `**`, so nothing matches and the text is unchanged. Final version:\n\n```js\nfunction renderBold(text) {\n  return text.replace(/\\*\\*(.+?)\\*\\*/g, "<b>$1</b>");\n}\n```' },
    ],
    hints: ['Greedy quantifiers take the longest match that still works.'],
    explanation: 'A greedy `.+` spans from the first opening marker to the last closing one. The lazy `.+?` stops at the earliest closing marker, so each bold span is matched separately.',
    skills: ['regex-replace', 'capture-groups'],
  }),
  stepsEx({
    slug: 'worked-slugify-edges', title: 'A slug pipeline that handles edges',
    prompt: 'Goal: `slugify(title)` turns titles like `"  --Hello, World!--  "` and `"Hello - World"` into `"hello-world"`.',
    steps: [
      { text: 'Steps so far: lowercase and trim, then allowlist with `replace(/[^a-z0-9\\s-]/g, "")`. The first title becomes `"--hello world--"`.',
        question: 'What does `replace(/\\s+/g, "-")` turn that into?', options: ['`"--hello-world--"`', '`"hello-world"`', '`"--hello world--"`'], answer: 0 },
      { text: 'The dashes at the edges survived the allowlist, because dashes are allowed. Now look at the second title: `"Hello - World"` becomes `"hello - world"` after the allowlist.',
        question: 'What does the whitespace step turn `"hello - world"` into?', options: ['`"hello---world"`', '`"hello-world"`', '`"hello - world"`'], answer: 0 },
      { text: 'Each space run becomes a dash, and the original dash sits between them. Add two more steps: collapse dash runs with `replace(/-+/g, "-")`, then strip edge dashes with `replace(/^-|-$/g, "")`.',
        question: 'What does the finished pipeline return for `"!!!"`?', options: ['`""` (an empty string)', '`"-"`', '`"!!!"`'], answer: 0 },
      { text: 'Every character is removed by the allowlist, leaving an empty slug. A caller should handle that case, for example by falling back to an id. Final version:\n\n```js\nfunction slugify(title) {\n  return title.toLowerCase().trim()\n    .replace(/[^a-z0-9\\s-]/g, "")\n    .replace(/\\s+/g, "-")\n    .replace(/-+/g, "-")\n    .replace(/^-|-$/g, "");\n}\n```' },
    ],
    hints: ['Test the whole pipeline with awkward inputs, not just a clean title.'],
    explanation: 'Each step handles one problem, and the order matters: whitespace becomes dashes before dash runs are collapsed, and edges are cleaned last. The empty-result case is real and belongs to the caller.',
    skills: ['text-parsing', 'regex-replace'],
  }),
  stepsEx({
    slug: 'worked-log-parse', title: 'Parsing a log line',
    prompt: 'Goal: `parseLogLine(line)` turns `"2024-01-05 14:32:01 ERROR disk full"` into `{ date, time, level, message }`, and returns `null` for lines that do not fit.',
    steps: [
      { text: 'First idea: `line.split(" ")`.',
        question: 'How many parts does that produce for the example line?', options: ['5', '4', '3'], answer: 0 },
      { text: 'Five parts, because the message `disk full` contains a space. Splitting cannot know where the message starts. Describe the line as a grammar instead: `/^(\\S+) (\\S+) ([A-Z]+) (.*)$/`.',
        question: 'What does group 4 hold?', options: ['`"disk full"`', '`"disk"`', '`"ERROR disk full"`'], answer: 0 },
      { text: '`(.*)` captures the rest of the line, spaces included. The anchors also make the pattern a validator.',
        question: 'What does `"hello world".match(re)` return?', options: ['`null`', 'A match with an empty message'], answer: 0 },
      { text: '`"hello world"` has too few fields, so the anchored pattern fails. Final version, with the levels listed explicitly:\n\n```js\nfunction parseLogLine(line) {\n  const m = line.match(/^(\\S+) (\\S+) (DEBUG|INFO|WARN|ERROR) (.*)$/);\n  if (!m) return null;\n  return { date: m[1], time: m[2], level: m[3], message: m[4] };\n}\n```' },
    ],
    hints: ['Split only on delimiters that can never appear inside a field.'],
    explanation: 'An anchored pattern with groups validates the shape and extracts the fields in one pass. `\\S+` matches space-free fields such as dates, and the final `(.*)` keeps the free-text message whole.',
    skills: ['text-parsing', 'capture-groups'],
  }),
  stepsEx({
    slug: 'worked-template-render', title: 'A template renderer',
    prompt: 'Goal: `render(template, data)` fills placeholders like `{name}` from `data`, keeps values such as `0`, and leaves unknown placeholders visible.',
    steps: [
      { text: 'Find each placeholder with `/\\{(\\w+)\\}/g` and use a replacer function `(m, key) => ...`.',
        question: 'For `"Hi {name}"`, what are `m` and `key`?', options: ['`m` is `"{name}"`, `key` is `"name"`', '`m` is `"name"`, `key` is `"{name}"`'], answer: 0 },
      { text: 'The first argument is the whole match and the next is group 1. A naive body is `return data[key];`.',
        question: 'What does the naive version insert for `{typo}` when `data` has no `typo`?', options: ['The text `"undefined"`', 'An empty string', 'It leaves `{typo}` in place'], answer: 0 },
      { text: 'The replacer\'s `undefined` becomes the text `"undefined"`. A tempting fix is `return data[key] || m;`.',
        question: 'With `data[key] || m`, what does `{count}` render as when `data.count` is `0`?', options: ['`"{count}"`', '`"0"`'], answer: 0 },
      { text: '`0` is falsy, so `||` falls back to the placeholder. Check that the key exists instead. Final version:\n\n```js\nfunction render(template, data) {\n  return template.replace(/\\{(\\w+)\\}/g, (m, key) =>\n    key in data ? String(data[key]) : m);\n}\n```' },
    ],
    hints: ['Decide what "missing" means before picking an operator.'],
    explanation: 'The replacer looks each name up and returns the original match for unknown keys, so typos stay visible. Testing with `key in data` keeps legitimate falsy values like `0`.',
    skills: ['regex-replace'],
  }),
  stepsEx({
    slug: 'worked-word-wrap', title: 'Greedy word wrap',
    prompt: 'Goal: `wrap("the quick brown fox", 10)` returns `["the quick", "brown fox"]`: each line is at most 10 characters, and words are never split.',
    steps: [
      { text: 'Split the text into words with `/\\s+/` and build lines one word at a time. Start with `current = "the"`.',
        question: 'Can `"quick"` join the current line?', options: ['Yes, `"the quick"` is 9 characters', 'No, it would be too long'], answer: 0 },
      { text: 'Measure the joined line, including the space: `"the quick"` is 9, which fits. Next comes `"brown"`: `"the quick brown"` is 15, too long. So push `"the quick"` and start a new line with `"brown"`.',
        question: 'Does `"fox"` join `"brown"`?', options: ['Yes, `"brown fox"` is 9 characters', 'No, it starts a third line'], answer: 0 },
      { text: 'The loop ends with `current = "brown fox"`, which has not been pushed yet.',
        question: 'If you forget to push the last line after the loop, what is returned?', options: ['`["the quick"]`', '`["the quick", "brown fox"]`'], answer: 0 },
      { text: 'The final line must be pushed after the loop. Final version:\n\n```js\nfunction wrap(text, width) {\n  const lines = [];\n  let current = "";\n  for (const word of text.trim().split(/\\s+/)) {\n    if (current === "") current = word;\n    else if ((current + " " + word).length <= width) current += " " + word;\n    else { lines.push(current); current = word; }\n  }\n  if (current !== "") lines.push(current);\n  return lines;\n}\n```\n\nA word longer than the width ends up alone on its own line.' },
    ],
    hints: ['Measure `current + " " + word`, not the two lengths added together.'],
    explanation: 'Greedy wrap fills each line until the next word would overflow, measuring the joined text with its space. The last line is still in progress when the loop ends, so it needs an explicit push.',
    skills: ['text-algorithms'],
  }),
  stepsEx({
    slug: 'worked-route-compile', title: 'Compiling a route pattern',
    prompt: 'Goal: `matchRoute("/v1.0/users/:id", path)` returns `{ id: "42" }` for `"/v1.0/users/42"` and `null` for anything else.',
    steps: [
      { text: 'Split the pattern on `/` and handle each segment. A segment starting with `:` is a parameter.',
        question: 'What should the segment `":id"` become?', options: ['`(?<id>[^/]+)`', '`(?<id>.+)`', '`(\\w+)`'], answer: 0 },
      { text: 'A named group that stops at the next slash, because `[^/]+` cannot cross segments. Literal segments are copied, but `v1.0` contains a dot.',
        question: 'If `v1.0` is copied unescaped, does the route match `"/v1x0/users/42"`?', options: ['Yes, the dot matches any character', 'No'], answer: 0 },
      { text: 'So escape every regex special character in literal segments. Then join the segments and anchor the result.',
        question: 'With `^` and `$` added, what does `"/v1.0/users/42/x"` give?', options: ['`null`', '`{ id: "42" }`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction matchRoute(pattern, path) {\n  const source = pattern.split("/").map((seg) => seg.startsWith(":")\n    ? "(?<" + seg.slice(1) + ">[^/]+)"\n    : seg.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")).join("/");\n  const m = new RegExp("^" + source + "$").exec(path);\n  return m ? { ...m.groups } : null;\n}\n```\n\nParameters become named groups, literals are escaped, and the anchors make the whole path fit or fail.' },
    ],
    hints: ['Think about what each kind of segment can safely match.'],
    explanation: 'This is what a router does when it compiles `/users/:id`. Escaping literals keeps a dot from meaning "any character", and anchoring stops a route from matching a longer path and reaching the wrong handler.',
    skills: ['capture-groups', 'system-design'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
