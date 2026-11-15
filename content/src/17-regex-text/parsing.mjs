import { lesson, module_, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson 1: cleanup-pipelines ----------

const cleanupLesson = lesson(
  'cleanup-pipelines',
  'Slugs & Cleanup Pipelines',
  `
## Chains of small transformations

Real text cleanup is rarely one regex — it is a **pipeline** of small, ordered steps. The classic example is a *slug*: turning an article title into a URL-safe identifier like \`hello-world\`.

### Worked example

~~~js
const title = '  Hello,   World! ';
const lower = title.toLowerCase().trim();            // 'hello,   world!'
const cleaned = lower.replace(/[^a-z0-9\\s-]/g, '');  // 'hello   world'
const slug = cleaned.replace(/\\s+/g, '-');           // 'hello-world'
console.log(slug);
~~~

Step one normalizes case and trims the ends — lowercasing *first* means the next step's character class only needs \`a-z\`. Step two is an **allowlist** removal: instead of listing every character to delete, \`[^a-z0-9\\s-]\` deletes everything that is *not* explicitly allowed. Allowlists are safer than blocklists — you cannot forget a weird character you never thought of. Step three converts each whitespace run into a single dash; because \`\\s+\` eats the whole run, \`Hello,   World\` does not become \`hello---world\`.

Order matters everywhere: run the dash step before the removal step and the commas would still be there; lowercase last and the class would have missed every capital letter.

### Common mistakes

- Blocklisting (\`replace(/[,!]/g, '')\`) and getting surprised by the next odd character; allowlist instead.
- Forgetting that each step sees the *output* of the previous one — test the pipeline end to end, not just each regex.
- Leaving leading/trailing dashes: clean the edges as a final explicit step.
`,
  [
    quiz({
      slug: 'quiz-allowlist',
      prompt: 'Why does the slugify pipeline remove characters with [^a-z0-9\\s-] rather than listing punctuation to delete?',
      options: [
        'An allowlist keeps only known-safe characters; a blocklist misses characters you forgot',
        'Negated classes run faster than normal ones',
        'Punctuation cannot be written inside a character class, so it has to be listed outside instead',
        'It also lowercases the string in the same pass',
      ],
      answer: 0,
      hints: ['What happens to a character you never anticipated — say, an em dash — under each approach?'],
      explanation:
        'A negated class spells out exactly what may stay — lowercase letters, digits, whitespace, dashes — and deletes everything else, so an em dash, emoji, or stray control character is handled without you ever predicting it. A blocklist is only as good as your imagination the day you wrote it.',
      skills: ['text-parsing', 'character-classes'],
    }),
    quiz({
      slug: 'quiz-pipeline-order',
      prompt: 'In the slugify pipeline, why must lowercasing happen BEFORE the [^a-z0-9\\s-] removal step?',
      options: [
        "Otherwise the class would delete every uppercase letter, since they are not in a-z",
        'toLowerCase only works on strings without punctuation, so the punctuation must be removed first',
        'The order makes no difference',
        'replace requires lowercase input',
      ],
      answer: 0,
      hints: ['Walk "Hello" through the two orders by hand.'],
      explanation:
        "The removal class allows only a-z — run it first and 'Hello' loses its H, leaving 'ello'. Lowercase first and the H becomes h, which the class allows. Pipelines are function composition: each step sees the previous step's output, so reordering steps changes the result.",
      skills: ['text-parsing'],
    }),
    outputEx({
      slug: 'output-slug-steps',
      code: code`
        const title = '  Hello,   World! ';
        const lower = title.toLowerCase().trim();
        const cleaned = lower.replace(/[^a-z0-9\\s-]/g, '');
        const slug = cleaned.replace(/\\s+/g, '-');
        console.log(lower);
        console.log(cleaned);
        console.log(slug);
      `,
      hints: ['Print each stage: trim+lowercase, then the allowlist removal, then whitespace to dashes.'],
      explanation:
        "Stage one lowercases and trims the ends, but the inner spaces remain: 'hello,   world!'. Stage two deletes the comma and bang — everything not in the allowlist — leaving 'hello   world'. Stage three replaces the whole three-space run with one dash because \\s+ matches the run as a single unit: 'hello-world'.",
      skills: ['text-parsing'],
    }),
    ...variants(
      [
        {
          slug: 'slugify',
          reviewOf: 'regex-text/practical-parsing/cleanup-pipelines/clean-filename',
          title: 'Slugify a title',
          prompt:
            'Export `slugify(s)`: lowercase, keep only letters/digits/whitespace/dashes, convert each run of whitespace or dashes to a single dash, and strip leading/trailing dashes. "Hello, World!" → "hello-world".',
          fn: 'slugify',
          starter: code`
            export function slugify(s) {
              // lowercase → allowlist removal → runs to single dash → trim edge dashes
            }
          `,
          solution: code`
            export function slugify(s) {
              return s
                .toLowerCase()
                .replace(/[^a-z0-9\\s-]/g, '')
                .trim()
                .replace(/[\\s-]+/g, '-')
                .replace(/^-+|-+$/g, '');
            }
          `,
          cases: [
            { args: ['Hello, World!'], expect: 'hello-world' },
            { args: ['  JavaScript — The Good Parts  '], expect: 'javascript-the-good-parts' },
            { args: ['already-a-slug'], expect: 'already-a-slug' },
            { args: ['--weird--input--'], expect: 'weird-input' },
            { args: ['...'], expect: '' },
          ],
          nudge: "Do it as a pipeline of small replaces: lowercase, drop unwanted characters, collapse separators, trim dashes.",
          hint: 'Four replaces in a row; [\\s-]+ collapses mixed runs of spaces and dashes into one dash.',
          why: 'Each step has one job: lowercase feeds the allowlist, the allowlist deletes anything unsafe (the em dash simply vanishes), [\\s-]+ collapses whatever gaps remain — including dash runs the input already had — and the final edge-strip handles titles that started or ended with junk. Composing five tiny guaranteed steps is far more debuggable than one heroic regex.',
          skills: ['text-parsing', 'regex-replace'],
        },
        {
          slug: 'strip-html-tags',
          title: 'Strip HTML tags',
          prompt:
            'Export `stripHtmlTags(s)` that removes every <...> tag from `s`, keeping the text between tags. (A pragmatic cleaner for simple markup — real HTML needs a parser.)',
          fn: 'stripHtmlTags',
          starter: 'export function stripHtmlTags(s) {\n  // a tag is < then any non-> characters then >\n}\n',
          solution: code`
            export function stripHtmlTags(s) {
              return s.replace(/<[^>]*>/g, '');
            }
          `,
          cases: [
            { args: ['<b>bold</b>'], expect: 'bold' },
            { args: ['a <i>b</i> c'], expect: 'a b c' },
            { args: ['no tags'], expect: 'no tags' },
            { args: ['<br>'], expect: '' },
          ],
          nudge: "A tag runs from '<' to the next '>'. Make sure one match cannot swallow the text between two tags.",
          hint: 'The pattern <[^>]*> matches one tag; the negated class stops at the first >.',
          why: "The negated class is what makes this work on '<b>bold</b>': with a greedy dot (<.*>) the match would run from the first < to the LAST >, swallowing 'bold'. [^>]* cannot cross a closing bracket, so each tag matches separately. The honest caveat stands: regex handles simple markup; nested or malformed HTML belongs to a real parser.",
          skills: ['text-parsing', 'character-classes'],
        },
        {
          slug: 'squash-blank-lines',
          title: 'Squash runs of blank lines',
          prompt:
            'Export `squashBlankLines(s)` that collapses every run of 3 or more consecutive newlines into exactly 2 (one blank line). Shorter runs are left alone.',
          fn: 'squashBlankLines',
          starter: 'export function squashBlankLines(s) {\n  // target \\n{3,} specifically\n}\n',
          solution: code`
            export function squashBlankLines(s) {
              return s.replace(/\\n{3,}/g, '\\n\\n');
            }
          `,
          cases: [
            { args: ['a\n\n\n\nb'], expect: 'a\n\nb' },
            { args: ['a\nb'], expect: 'a\nb' },
            { args: ['a\n\nb'], expect: 'a\n\nb' },
            { args: ['x\n\n\ny'], expect: 'x\n\ny' },
          ],
          nudge: "Only runs of three or more newlines change; one or two stay as they are.",
          hint: 'The quantifier {3,} means "three or more" — exactly the runs that need squashing.',
          why: 'The counted quantifier {3,} encodes the policy directly: one newline (line break) and two (paragraph break) are meaningful and untouched; three or more is formatting noise, normalized to a paragraph break. Replacing \\n+ instead would destroy paragraph structure — precision in the quantifier is the whole exercise.',
          skills: ['text-parsing', 'quantifiers'],
        },
        {
          slug: 'remove-comments',
          title: 'Strip line comments',
          prompt:
            "Export `removeComments(src)` that removes every '//' comment (from the slashes to the end of its line) and any trailing spaces/tabs that removal leaves behind. Line structure must be preserved. (Pragmatic: this simple version would also strip a // inside a string literal.)",
          fn: 'removeComments',
          starter: "export function removeComments(src) {\n  // the m flag makes $ mean end-of-LINE — strip comments, then trailing blanks\n}\n",
          solution: code`
            export function removeComments(src) {
              return src.replace(/\\/\\/.*$/gm, '').replace(/[ \\t]+$/gm, '');
            }
          `,
          cases: [
            { args: ['let x = 1; // init'], expect: 'let x = 1;' },
            { args: ['a\n// whole line\nb'], expect: 'a\n\nb' },
            { args: ['no comments'], expect: 'no comments' },
          ],
          nudge: "Work line by line: each comment ends at its line's end, and the spaces before '//' should go too.",
          hint: 'With the m flag, $ anchors at each line end, so //.*$ stops at the newline.',
          why: 'The m flag re-aims the $ anchor at every line end instead of only the string end, so \\/\\/.*$ consumes from the slashes to each newline without crossing it — line structure survives, as the whole-line-comment case shows (the line stays, empty). The second pass tidies the trailing whitespace the removal exposes. The stated limitation is real: distinguishing comment slashes from slashes inside strings needs a tokenizer, not a longer regex.',
          skills: ['text-parsing', 'regex-flags'],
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
      slug: 'clean-filename',
      title: 'Challenge: safe filenames',
      prompt:
        'Export `cleanFilename(name)` that replaces every run of characters that are illegal in Windows filenames — \\ / : * ? " < > | — with a single underscore, leaving everything else (including spaces and dots) untouched.',
      fn: 'cleanFilename',
      difficulty: 3,
      starter: code`
        export function cleanFilename(name) {
          // one character class of the nine illegal characters, quantified, replaced by '_'
        }
      `,
      solution: code`
        export function cleanFilename(name) {
          return name.replace(/[\\\\/:*?"<>|]+/g, '_');
        }
      `,
      cases: [
        { args: ['a/b\\c'], expect: 'a_b_c' },
        { args: ['what?.txt'], expect: 'what_.txt' },
        { args: ['file: v2 | final'], expect: 'file_ v2 _ final' },
        { args: ['report<final>.txt'], expect: 'report_final_.txt' },
        { args: ['clean name.txt'], expect: 'clean name.txt' },
      ],
      hints: [
        'Inside a character class, * ? < > | are literal — only the backslash needs escaping.',
        'Quantify the class with + so a run like ":|" becomes ONE underscore, not two.',
        'This is a blocklist on purpose: the illegal set is fixed and documented by the OS.',
      ],
      explanation:
        'Two details carry this exercise. Inside a character class most metacharacters go literal, so [\\\\/:*?"<>|] lists the nine offenders with only the backslash escaped. And quantifying the class (+) maps each RUN of illegal characters to one underscore, so "a?|b" gives a_b rather than a__b. A blocklist is correct here — unusually — because the illegal set is a fixed, OS-documented contract rather than a guess.',
      skills: ['text-parsing', 'character-classes'],
    }),
  ]
);

// ---------- Lesson 2: structured-lines ----------

const linesLesson = lesson(
  'structured-lines',
  'CSV & Log Lines',
  `
## One line, one record

Logs, CSVs, config files: the unit of structure is the **line**, and each line follows a format. Two strategies cover most of them. When fields are separated by a reliable delimiter, \`split\` is enough. When the line has *positional structure* — a timestamp, then a level, then a free-text message — an **anchored pattern with groups** is the right tool, because it validates the shape and extracts the fields in one pass.

### Worked example

~~~js
const line = '2024-01-05 14:32:01 ERROR disk full';
const m = line.match(/^(\\S+) (\\S+) ([A-Z]+) (.*)$/);
console.log(m[1]); // '2024-01-05'
console.log(m[3]); // 'ERROR'
console.log(m[4]); // 'disk full'
~~~

Read the pattern as the line's grammar: non-space run (date), space, non-space run (time), space, capital letters (level), space, *everything else* (message). \`\\S+\` is the workhorse for space-delimited fields, and the final \`(.*)\` captures the free-text remainder — including its spaces, which is why the message cannot be \`split(' ')\` out. The anchors make this a validator too: a line that does not fit returns \`null\` instead of garbage fields.

Why not \`line.split(' ')\` everywhere? The message field contains spaces, and a quoted CSV field can contain the delimiter itself: \`Smith, "Doe, Jane", 42\` has three fields, not four. Splitting is for *reliable* delimiters only.

### Common mistakes

- Splitting on a delimiter that can legally appear inside a field (quoted CSV commas, spaces in messages).
- Forgetting the anchors, letting a malformed line half-match and produce shifted fields.
- Using \`\\w+\` for fields like dates — \`2024-01-05\` contains dashes, which \`\\w\` does not match; \`\\S+\` is usually what you mean.
`,
  [
    quiz({
      slug: 'quiz-why-not-split',
      prompt: 'Why does naive line.split(\',\') fail on the CSV line: name,"Doe, Jane",42 ?',
      options: [
        'The quoted field contains a comma, so split cuts it into two pieces',
        'split cannot handle double quotes at all, so it throws on the quoted field',
        'CSV lines never contain commas',
        'split only works on whitespace',
      ],
      answer: 0,
      hints: ['Count the fields the line SHOULD have, then count what split returns.'],
      explanation:
        "The line has three fields — name, 'Doe, Jane', 42 — but split(',') knows nothing about quoting and happily cuts inside the quoted field, returning four pieces with broken quotes. A delimiter that can legally appear inside a field disqualifies plain split; you need quote-aware matching (this lesson's challenge).",
      skills: ['text-parsing'],
    }),
    quiz({
      slug: 'quiz-anchored-grammar',
      prompt: 'In the log pattern /^(\\S+) (\\S+) ([A-Z]+) (.*)$/, why is the last field (.*) rather than (\\S+)?',
      options: [
        'The message is free text that may contain spaces — \\S+ would stop at the first one',
        '.* is faster than \\S+',
        'The last group of a regex must always be .*',
        'So the pattern can match empty lines',
      ],
      answer: 0,
      hints: ["What is in that field? 'disk full' has a space in it."],
      explanation:
        "The first three fields are space-delimited tokens, so \\S+ fits. The message is different: it is everything to the end of the line, spaces included — 'disk full' would be truncated to 'disk' by \\S+. Choosing per-field patterns that match the field's real grammar is what makes anchored line-parsing reliable.",
      skills: ['text-parsing', 'capture-groups'],
    }),
    outputEx({
      slug: 'output-log-parse',
      code: code`
        const line = '2024-01-05 14:32:01 ERROR disk full';
        const m = line.match(/^(\\S+) (\\S+) ([A-Z]+) (.*)$/);
        console.log(m[3]);
        console.log(m[4]);
        console.log(m[1]);
      `,
      hints: ['Map each group to its field: 1=date, 2=time, 3=level, 4=message.'],
      explanation:
        "The pattern mirrors the line's structure, so each group lands on one field: group 3 is the level 'ERROR', group 4 the free-text message 'disk full' (the .* keeps its internal space), and group 1 the date. Printing them out of order emphasizes that the groups are an extraction API, not just a yes/no match.",
      skills: ['text-parsing', 'capture-groups'],
    }),
    ...variants(
      [
        {
          slug: 'parse-log-line',
          title: 'Parse a LEVEL: message line',
          prompt:
            "Export `parseLogLine(line)`. For lines of the exact shape 'LEVEL: message' (level is 1+ uppercase letters, then ': ', then the message) return { level, message }. Return null otherwise.",
          fn: 'parseLogLine',
          starter: "export function parseLogLine(line) {\n  // anchored: capital letters, colon-space, rest of line\n}\n",
          solution: code`
            export function parseLogLine(line) {
              const m = line.match(/^([A-Z]+): (.*)$/);
              if (!m) return null;
              return { level: m[1], message: m[2] };
            }
          `,
          cases: [
            { args: ['ERROR: disk full'], expect: { level: 'ERROR', message: 'disk full' } },
            { args: ['INFO: all good'], expect: { level: 'INFO', message: 'all good' } },
            { args: ['bad line'], expect: null },
            { args: ['warn: lowercase'], expect: null },
          ],
          nudge: "Anchor the whole line and capture the level and the message as two groups.",
          hint: 'Shape: /^([A-Z]+): (.*)$/ — then build the object from m[1] and m[2].',
          why: "The anchored pattern is simultaneously the validator and the extractor: 'warn:' fails because [A-Z]+ demands uppercase, 'bad line' fails for lacking the colon — both return null rather than a half-parsed object. Returning null (not a default object) pushes the 'what about malformed lines?' decision to the caller, who knows the context.",
          skills: ['text-parsing', 'capture-groups', 'validation'],
        },
        {
          slug: 'split-csv-simple',
          reviewOf: 'regex-text/practical-parsing/structured-lines/parse-csv-quoted',
          title: 'Split an unquoted CSV line',
          prompt:
            'Export `splitCsvSimple(line)` that splits an unquoted CSV line on commas and trims whitespace from each field. Empty fields must be preserved as empty strings.',
          fn: 'splitCsvSimple',
          starter: "export function splitCsvSimple(line) {\n  // split(',') then trim each piece\n}\n",
          solution: code`
            export function splitCsvSimple(line) {
              return line.split(',').map((f) => f.trim());
            }
          `,
          cases: [
            { args: ['a, b ,c'], expect: ['a', 'b', 'c'] },
            { args: ['1,2,3'], expect: ['1', '2', '3'] },
            { args: ['one'], expect: ['one'] },
            { args: ['a,,b'], expect: ['a', '', 'b'] },
          ],
          nudge: "Split on commas and clean each field; an empty field between two commas must stay.",
          hint: "split keeps empty pieces between adjacent commas — trim, don't filter.",
          why: "For genuinely unquoted CSV, split-then-trim is the honest, simple answer. The subtle requirement is the empty field: 'a,,b' means a record with a blank middle column, and trim preserves it while a filter(Boolean) would silently drop it — changing the column count and shifting every later field. Know what your simple parser can and cannot promise.",
          skills: ['text-parsing', 'regex-split'],
        },
        {
          slug: 'parse-key-value',
          title: 'Parse a key=value line',
          prompt:
            "Export `parseKeyValue(line)`. For config lines like 'name = Ada' (key of word chars/dots/dashes, '=', value) return { key, value } with surrounding whitespace trimmed from both. Return null when there is no '=' shape.",
          fn: 'parseKeyValue',
          starter: "export function parseKeyValue(line) {\n  // let \\s* absorb the padding; capture key and value\n}\n",
          solution: code`
            export function parseKeyValue(line) {
              const m = line.match(/^\\s*([\\w.-]+)\\s*=\\s*(.*?)\\s*$/);
              if (!m) return null;
              return { key: m[1], value: m[2] };
            }
          `,
          cases: [
            { args: ['name = Ada'], expect: { key: 'name', value: 'Ada' } },
            { args: ['debug=true'], expect: { key: 'debug', value: 'true' } },
            { args: ['no equals here'], expect: null },
            { args: [' retries = 3 '], expect: { key: 'retries', value: '3' } },
          ],
          nudge: "Capture the key and the value with optional whitespace around the '='. Leading and trailing spaces must not end up in either.",
          hint: 'Put \\s* around the = and at both ends; make the value lazy (.*?) so \\s*$ can trim it.',
          why: 'The trimming happens inside the pattern: \\s* at the edges and around the = absorbs padding before the groups capture, so the captures come out clean. The value uses a lazy (.*?) — with a greedy (.*), the trailing \\s* would never get to trim because .* would have already consumed the spaces. Lazy quantifiers exist precisely for "give the rest of the pattern a chance" situations.',
          skills: ['text-parsing', 'capture-groups'],
        },
        {
          slug: 'parse-request-line',
          title: 'Parse an HTTP request line',
          prompt:
            "Export `parseRequestLine(line)`. For lines like 'GET /users/42 HTTP/1.1' return { method, path, version: '1.1' }. Method is uppercase letters, path is any non-space run, version is digit.digit. Return null otherwise.",
          fn: 'parseRequestLine',
          starter: "export function parseRequestLine(line) {\n  // three fields, three groups, fully anchored\n}\n",
          solution: code`
            export function parseRequestLine(line) {
              const m = line.match(/^([A-Z]+) (\\S+) HTTP\\/(\\d\\.\\d)$/);
              if (!m) return null;
              return { method: m[1], path: m[2], version: m[3] };
            }
          `,
          cases: [
            { args: ['GET /users/42 HTTP/1.1'], expect: { method: 'GET', path: '/users/42', version: '1.1' } },
            { args: ['POST /api/orders HTTP/2.0'], expect: { method: 'POST', path: '/api/orders', version: '2.0' } },
            { args: ['get /x HTTP/1.1'], expect: null },
            { args: ['GET HTTP/1.1'], expect: null },
          ],
          nudge: "Three fields separated by single spaces, with the literal text 'HTTP/' before the version.",
          hint: "Literal text anchors the fields: ' HTTP/' must appear verbatim between path and version.",
          why: "This is a real wire format, parsed the way servers parse it: the literal ' HTTP/' acts as an internal anchor separating the \\S+ path from the version digits, and the ^/$ anchors reject lines with missing fields — 'GET HTTP/1.1' fails because after the method and the path-candidate 'HTTP/1.1' there is nothing left for the literal to match. Lowercase 'get' fails the [A-Z]+ class: wire formats are case-sensitive unless specified otherwise.",
          skills: ['text-parsing', 'capture-groups', 'validation'],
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
      slug: 'parse-csv-quoted',
      title: 'Challenge: quote-aware CSV fields',
      prompt:
        'Export `parseCsvLine(line)` that splits one CSV line into fields, where a field is either double-quoted (and may contain commas) or unquoted. Quotes are stripped from quoted fields. No escaped quotes inside fields. \'a,"b,c",d\' → [\'a\', \'b,c\', \'d\'].',
      fn: 'parseCsvLine',
      difficulty: 3,
      starter: code`
        export function parseCsvLine(line) {
          // token loop: each step matches ONE field ("..." or bare) plus its
          // trailing comma or end-of-line, using re.exec on a g-flagged regex
          // const re = /(?:"([^"]*)"|([^,]*))(,|$)/g;
        }
      `,
      solution: code`
        export function parseCsvLine(line) {
          const re = /(?:"([^"]*)"|([^,]*))(,|$)/g;
          const fields = [];
          let m;
          while ((m = re.exec(line))) {
            fields.push(m[1] !== undefined ? m[1] : m[2]);
            if (m[3] === '') break; // matched end-of-line: done
          }
          return fields;
        }
      `,
      cases: [
        { args: ['a,b,c'], expect: ['a', 'b', 'c'] },
        { args: ['a,"b,c",d'], expect: ['a', 'b,c', 'd'] },
        { args: ['"only"'], expect: ['only'] },
        { args: ['x,,y'], expect: ['x', '', 'y'] },
        { args: ['"a","b"'], expect: ['a', 'b'] },
      ],
      hints: [
        'Each exec call consumes one field and its delimiter; the g flag makes exec resume where it left off.',
        'The alternation tries the quoted form first: "([^"]*)" captures the inside; [^,]* handles bare fields.',
        "Group 3 tells you WHY the field ended: ',' means more fields follow; '' means $ matched — stop.",
      ],
      explanation:
        'Split cannot parse quoted CSV, but a token loop can: the regex describes ONE field — quoted ("([^"]*)", whose class happily eats commas) or bare ([^,]*) — plus the comma or end-of-line that terminates it, and exec with g walks the line field by field. The m[1] !== undefined check distinguishes "matched the quoted branch" from "matched the bare branch" (an empty bare field makes m[2] the empty string, which is falsy but defined — a truthiness check would misfile it). Group 3 doubles as the loop exit: when it matched $ rather than a comma, the line is done. This match-one-token-at-a-time pattern is the step from regex user to parser writer.',
      skills: ['text-parsing', 'capture-groups'],
    }),
  ]
);

// ---------- Lesson 3: extract-validate-render ----------

const extractLesson = lesson(
  'extract-validate-render',
  'Extract, Validate, Render',
  `
## Pragmatic patterns for real data

Emails, URLs, dates: the formats everyone eventually matches. The engineering lesson is to be **pragmatic**. A fully RFC-compliant email regex is thousands of characters and still cannot tell you whether the mailbox exists — production systems use a reasonable pattern plus a confirmation email. Likewise a regex can check that a date is *shaped* right, but \`9999-99-99\` passes any shape check: range rules live in code.

### Worked example

~~~js
const text = 'Write a@b.com or sales@shop.co.uk today';
console.log(text.match(/[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+/g));
// ['a@b.com', 'sales@shop.co.uk']

const t = 'Hi {name}, order {id} shipped';
const out = t.replace(/\\{(\\w+)\\}/g, (m, key) =>
  ({ name: 'Ada', id: 'A7' })[key] ?? m);
console.log(out); // 'Hi Ada, order A7 shipped'
~~~

The email pattern reads: local part (word chars plus \`.+-\`), \`@\`, a domain label, then *one or more* dot-prefixed labels — the \`(?:\\.[\\w-]+)+\` is what demands a TLD, so \`a@b\` does not match. It will not catch every RFC oddity, and that is fine when you say so.

The template renderer is the replacer-function pattern at its best: \`\\{(\\w+)\\}\` finds each \`{placeholder}\`, the function looks the name up, and — the subtle part — returns the original match \`m\` when the key is unknown, leaving \`{typo}\` visible instead of silently injecting \`undefined\`.

### Common mistakes

- Chasing a "perfect" email regex instead of pattern + confirmation.
- Validating date shape and believing you validated the date.
- Rendering unknown placeholders as the string \`undefined\` — return the match instead.
`,
  [
    quiz({
      slug: 'quiz-email-pragmatism',
      prompt: 'Why do production systems use a simple email pattern plus a confirmation email, rather than a full RFC 5322 regex?',
      options: [
        'Even a perfect syntax check cannot prove the mailbox exists — delivery is the real test',
        'RFC 5322 forbids using regular expressions',
        'Simple patterns match more addresses than the RFC allows, so they accept many invalid ones',
        'JavaScript regexes cannot exceed 100 characters',
      ],
      answer: 0,
      hints: ['What question do you actually need answered about the address?'],
      explanation:
        "The business question is 'can we reach this user?', and no amount of syntax checking answers it — a syntactically perfect address can still bounce. So the pattern's job shrinks to catching obvious typos, and the confirmation email does the real validation. Scoping the regex to what it can actually promise is the mark of pragmatic text processing.",
      skills: ['text-parsing', 'validation'],
    }),
    quiz({
      slug: 'quiz-shape-vs-value',
      prompt: "The pattern /^\\d{4}-\\d{2}-\\d{2}$/ accepts '9999-99-99'. What does that tell you?",
      options: [
        'Regexes check shape; value rules like month ≤ 12 need code after the match',
        'The pattern has a bug and needs more anchors around each of the number groups',
        "'9999-99-99' is a valid ISO date",
        'The {2} quantifiers should be {1,2}',
      ],
      answer: 0,
      hints: ['Could any regex quantifier express "between 01 and 12"?'],
      explanation:
        "The pattern is doing its job — four digits, dash, two, dash, two — and '9999-99-99' has exactly that shape. 'Month between 1 and 12' is an arithmetic constraint, miserable to encode in a pattern and trivial in code: match first, then Number() the groups and compare. Shape in the regex, values in code.",
      skills: ['validation'],
    }),
    outputEx({
      slug: 'output-extract-render',
      code: code`
        const text = 'Write a@b.com or sales@shop.co.uk today';
        console.log(text.match(/[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+/g).join(', '));
        const t = 'Hi {name}, your order {id} shipped';
        console.log(t.replace(/\\{(\\w+)\\}/g, (m, key) => ({ name: 'Ada', id: 'A7' })[key] ?? m));
      `,
      hints: ['Two emails match; each {placeholder} is looked up in the object.'],
      explanation:
        "The email pattern finds both addresses — the (?:\\.[\\w-]+)+ tail matches '.com' once and '.co' then '.uk' for the second address. The renderer replaces {name} and {id} by looking each captured key up in the object; both keys exist, so the fallback ?? m never fires here and the sentence comes out fully rendered.",
      skills: ['text-parsing', 'regex-replace'],
    }),
    ...variants(
      [
        {
          slug: 'extract-emails',
          title: 'Extract every email',
          prompt:
            'Export `extractEmails(s)` returning every email-shaped substring, using the pragmatic pattern: word chars/dots/plus/dashes, @, domain labels with at least one dot. Return [] when none.',
          fn: 'extractEmails',
          starter: 'export function extractEmails(s) {\n  // local part, @, label, one-or-more .label groups\n}\n',
          solution: code`
            export function extractEmails(s) {
              return s.match(/[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+/g) ?? [];
            }
          `,
          cases: [
            { args: ['contact a@b.com'], expect: ['a@b.com'] },
            { args: ['x@y.io and z@w.org now'], expect: ['x@y.io', 'z@w.org'] },
            { args: ['not-an-email'], expect: [] },
            { args: ['missing tld a@b'], expect: [] },
          ],
          nudge: "Use one global pattern: a local part, '@', and a domain that has at least one dot.",
          hint: 'The TLD requirement is a repeated group: (?:\\.[\\w-]+)+ demands at least one .label.',
          why: "Each piece maps to email anatomy: [\\w.+-]+ allows the common local-part characters (including plus-addressing), and the non-capturing (?:\\.[\\w-]+)+ requires at least one dot-label after the first domain label — which is exactly why bare 'a@b' is rejected. Pragmatic, documented, and good enough when paired with real confirmation.",
          skills: ['text-parsing', 'regex-match'],
        },
        {
          slug: 'is-valid-date',
          title: 'Shape plus range',
          prompt:
            'Export `isValidDate(s)`: true when `s` is shaped YYYY-MM-DD AND the month is 01-12 AND the day is 01-31. (Days-per-month and leap years are out of scope — say so in real code.)',
          fn: 'isValidDate',
          starter: "export function isValidDate(s) {\n  // match the shape with groups, then check ranges with numbers\n}\n",
          solution: code`
            export function isValidDate(s) {
              const m = s.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
              if (!m) return false;
              const month = Number(m[2]);
              const day = Number(m[3]);
              return month >= 1 && month <= 12 && day >= 1 && day <= 31;
            }
          `,
          cases: [
            { args: ['2024-01-05'], expect: true },
            { args: ['2024-13-01'], expect: false },
            { args: ['2024-00-10'], expect: false },
            { args: ['2024-12-32'], expect: false },
            { args: ['24-1-5'], expect: false },
            { args: ['2024-12-31'], expect: true },
          ],
          nudge: "A regex can check the shape, but range checks such as month 1 to 12 are easier with numbers.",
          hint: 'Two layers: the regex rejects wrong shapes; Number() + comparisons reject wrong values.',
          why: "This is the division of labor from the lesson, implemented: the anchored pattern handles shape (so '24-1-5' never reaches the range checks), and plain arithmetic handles values (so month 13 and day 32 fail). Each layer does what it is good at. The honest scope note matters too — claiming 'valid date' while accepting Feb 31 is a bug; documenting the simplification is engineering.",
          skills: ['validation', 'capture-groups', 'crud-validation'],
        },
        {
          slug: 'extract-urls',
          title: 'Extract http(s) URLs',
          prompt:
            'Export `extractUrls(s)` returning every substring that starts with http:// or https:// and runs to the next whitespace. Other protocols do not count. Return [] when none.',
          fn: 'extractUrls',
          starter: "export function extractUrls(s) {\n  // https?:\\/\\/ then non-space characters\n}\n",
          solution: code`
            export function extractUrls(s) {
              return s.match(/https?:\\/\\/\\S+/g) ?? [];
            }
          `,
          cases: [
            { args: ['see https://a.com/page now'], expect: ['https://a.com/page'] },
            { args: ['http://x.org and https://y.io/z'], expect: ['http://x.org', 'https://y.io/z'] },
            { args: ['no links'], expect: [] },
            { args: ['ftp://files.example'], expect: [] },
          ],
          nudge: "A URL here is a scheme followed by everything up to the next whitespace.",
          hint: 'https? covers both schemes; \\S+ grabs everything up to the next whitespace.',
          why: "The pattern leans on a simple truth: in running text, a URL ends where whitespace begins, so \\S+ is the pragmatic terminator. The scheme is pinned to https?:// — 'ftp://' fails at the first letter. Like the email pattern, this is a text-extraction tool, not a URL validator; trailing punctuation ('see https://a.com.') is a known limitation to document.",
          skills: ['text-parsing', 'regex-match'],
        },
        {
          slug: 'get-domain',
          title: 'Extract the host',
          prompt:
            "Export `getDomain(url)` that returns the host part of an http(s) URL — the text between '://' and the first '/', '?', or '#' (or the end). Return null when `url` is not an http(s) URL.",
          fn: 'getDomain',
          starter: "export function getDomain(url) {\n  // capture characters that are not / ? #\n}\n",
          solution: code`
            export function getDomain(url) {
              const m = url.match(/^https?:\\/\\/([^/?#]+)/);
              return m ? m[1] : null;
            }
          `,
          cases: [
            { args: ['https://example.com/path'], expect: 'example.com' },
            { args: ['http://a.b.co?q=1'], expect: 'a.b.co' },
            { args: ['example.com'], expect: null },
            { args: ['https://x.io#top'], expect: 'x.io' },
          ],
          nudge: "Require the scheme at the start, then capture everything up to the first character that ends the host.",
          hint: 'The class [^/?#]+ stops at any character that can end the host section.',
          why: "The negated class encodes URL structure: a host runs until a path (/), query (?), or fragment (#) begins, so [^/?#]+ stops at whichever comes first — or at the string's end when none do. Inside the class, ? and # are literal characters, no escaping needed. The anchored scheme check doubles as validation: a bare domain without protocol returns null rather than a guess.",
          skills: ['text-parsing', 'capture-groups'],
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
      slug: 'expand-vars',
      title: 'Expand config variables and report the missing ones',
      reviewOf: 'regex-text/practical-parsing/extract-validate-render/render-template',
      prompt:
        "Export `expandVars(text, env)` for config files that reference variables as ${NAME}, where NAME starts with an uppercase letter or underscore and continues with uppercase letters, digits, or underscores. Replace each reference with String(env[NAME]) when `env` has that own property. A reference to a missing variable becomes '' (empty), and its name is reported. Return `{ text, missing }`, where `missing` lists each missing name once, in order of first appearance. Anything that is not a valid reference (such as $5 or ${lower}) stays untouched.",
      fn: 'expandVars',
      starter: code`
        export function expandVars(text, env) {
          // one replace with a replacer function; collect missing names on the side
        }
      `,
      solution: code`
        export function expandVars(text, env) {
          const missing = [];
          const out = text.replace(/\\$\\{([A-Z_][A-Z0-9_]*)\\}/g, (m, name) => {
            if (Object.hasOwn(env, name)) return String(env[name]);
            if (!missing.includes(name)) missing.push(name);
            return '';
          });
          return { text: out, missing };
        }
      `,
      cases: [
        { args: ['Hello ${USER}', { USER: 'ada' }], expect: { text: 'Hello ada', missing: [] } },
        { args: ['${HOME}/bin:${PATH}', { HOME: '/h' }], expect: { text: '/h/bin:', missing: ['PATH'] } },
        { args: ['${B}-${A}-${B}', {}], expect: { text: '--', missing: ['B', 'A'] } },
        { args: ['cost $5 and ${lower} ${9X}', { lower: 'x' }], expect: { text: 'cost $5 and ${lower} ${9X}', missing: [] } },
        { args: ['port=${PORT} debug=${DEBUG}', { PORT: 0, DEBUG: false }], expect: { text: 'port=0 debug=false', missing: [] } },
        { args: ['${TOSTRING}${_X1}', { _X1: 'ok' }], expect: { text: 'ok', missing: ['TOSTRING'] } },
      ],
      hints: [
        'Both $ and the braces are special in a regex, so escape them: \\$\\{ ... \\}.',
        'Capture the name with ([A-Z_][A-Z0-9_]*) and decide in a replacer function what each reference becomes.',
        'Use Object.hasOwn so 0 and false still render; push a missing name only if it is not already in the array, then return an empty string.',
      ],
      explanation:
        "The pattern only recognises well-formed references, so $5, ${lower}, and ${9X} never match and pass through untouched. The replacer does two jobs at once: it returns the replacement text and records each missing name as a side effect, with the includes check keeping the report free of duplicates while preserving first-appearance order. Object.hasOwn treats 0 and false as present values, which a truthiness check would wrongly report as missing. Unlike the template renderer, missing references become empty here, so returning the list of missing names is what keeps a misconfiguration visible instead of silently producing a broken path such as '/h/bin:'.",
      skills: ['text-parsing', 'regex-replace'],
    }),
    fnEx({
      slug: 'render-template',
      title: 'Challenge: template renderer',
      prompt:
        "Export `renderTemplate(template, values)` that replaces every {key} in `template` (key = word characters) with String(values[key]) when `values` has that own property. Unknown placeholders stay EXACTLY as written — never render 'undefined'.",
      fn: 'renderTemplate',
      difficulty: 3,
      starter: code`
        export function renderTemplate(template, values) {
          // replacer function over /\\{(\\w+)\\}/g
          // Object.hasOwn tells real keys from missing ones
        }
      `,
      solution: code`
        export function renderTemplate(template, values) {
          return template.replace(/\\{(\\w+)\\}/g, (m, key) =>
            Object.hasOwn(values, key) ? String(values[key]) : m
          );
        }
      `,
      cases: [
        { args: ['Hi {name}', { name: 'Ada' }], expect: 'Hi Ada' },
        { args: ['{a}+{a}={b}', { a: '1', b: '2' }], expect: '1+1=2' },
        { args: ['keep {unknown}', {}], expect: 'keep {unknown}' },
        { args: ['no placeholders', { name: 'x' }], expect: 'no placeholders' },
        { args: ['count: {n}', { n: 0 }], expect: 'count: 0' },
      ],
      hints: [
        'Braces are quantifier syntax, so escape them: \\{(\\w+)\\}.',
        'The replacer gets (match, key); return the looked-up value or the original match.',
        'values[key] ?? m fails for real falsy values like 0 — use Object.hasOwn, then String().',
      ],
      explanation:
        "A five-line template engine, and every piece earns its place. The escaped braces find placeholders; the capture hands the replacer each key; Object.hasOwn distinguishes 'key is missing' from 'key holds a falsy value' — the count: 0 case renders '0' precisely because the check is ownership, not truthiness (values[key] || m, and even ?? on a chain that treats absence and null alike, would botch it). Unknown keys return the match itself, so typos stay visible in the output instead of becoming the string 'undefined' — the most common template-engine bug in the wild.",
      skills: ['text-parsing', 'regex-replace'],
    }),
  ]
);

export default module_('practical-parsing', 'Practical Parsing', [cleanupLesson, linesLesson, extractLesson]);
