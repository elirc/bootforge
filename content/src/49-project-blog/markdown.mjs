import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, ESCAPE_HTML, SAFE_URL } from './_blog.mjs';

const M = 'markdown';
const BT = '`';
const FENCE = '```';

// ---------- Lesson 1: escaping & inline markup ----------

const RENDER_INLINE = `${ESCAPE_HTML}

${SAFE_URL}

function markup(s) {
  return s
    .replace(/\\[([^\\]]+)\\]\\(([^)\\s]+)\\)/g, (m, label, url) => {
      const u = safeUrl(url);
      if (u === null) return label;
      const rel = /^https?:/i.test(u) ? ' rel="nofollow noopener"' : '';
      return '<a href="' + u + '"' + rel + '>' + label + '</a>';
    })
    .replace(/\\*\\*(?=\\S)(.+?)(?<=\\S)\\*\\*/g, '<strong>$1</strong>')
    .replace(/\\*(?=\\S)(.+?)(?<=\\S)\\*/g, '<em>$1</em>');
}

export function renderInline(text) {
  const parts = text.split('\`');
  if (parts.length % 2 === 0) {
    const last = parts.pop();
    parts[parts.length - 1] += '\`' + last;
  }
  return parts.map((p, i) => (i % 2 === 1 ? '<code>' + escapeHtml(p) + '</code>' : markup(escapeHtml(p)))).join('');
}`;

const inline = lesson('inline-rendering', 'Escaping & Inline Markup', `
## A renderer you can trust

Post bodies are written in markdown, and comments will be too. Your renderer turns that text into HTML that a browser will run, so it is a security boundary: anything a writer types must come out as **text**, never as a working \`<script>\` tag or a \`javascript:\` link. This module builds a deliberately small subset renderer instead of a full markdown engine, because a small renderer can be fully understood and tested.

The rule that makes it safe: **escape first, then add markup**. Every \`&\`, \`<\`, \`>\`, \`"\` and \`'\` in the input becomes an entity, so the input cannot contain tags. Only after that does the renderer insert its own known tags (\`<strong>\`, \`<em>\`, \`<code>\`, \`<a>\`).

### Worked example: one line through the pipeline

Input:

\`\`\`text
Use **care** with ${BT}<b>${BT} & [docs](/help)
\`\`\`

1. Split on backticks. Odd-numbered pieces are code spans: \`<b>\` is escaped to \`&lt;b&gt;\` and wrapped in \`<code>\`, with **no** further markup, so \`**\` inside code stays literal.
2. The other pieces are escaped: \`&\` becomes \`&amp;\`.
3. Links: \`[docs](/help)\` passes the URL **allowlist** (http, https, mailto, a single leading \`/\`, or \`#\`), so it becomes \`<a href="/help">docs</a>\`. A \`javascript:\` URL fails and only the label is kept.
4. Emphasis: \`**care**\` becomes \`<strong>care</strong>\`, then single stars become \`<em>\`. Strong runs first, or \`**x**\` would turn into \`<em></em>x<em></em>\`.

Result: \`Use <strong>care</strong> with <code>&lt;b&gt;</code> &amp; <a href="/help">docs</a>\`.

### Why an allowlist for URLs

A denylist ("block \`javascript:\`") loses to \`JavaScript:\`, \`java\\tscript:\`, \`data:\` and tricks nobody has thought of yet. An allowlist names the few schemes you want and rejects everything else. Protocol-relative URLs (\`//evil.example\`) are rejected too, because they leave your site.

### Common mistakes

- Adding markup first and escaping after, which escapes your own tags (or skips the user's).
- Escaping \`&\` last, which double-escapes the entities you just produced.
- Forgetting the \`g\` flag on one replacement, so only the first quote is escaped.
- Applying bold and italics inside code spans.
`, [
  quiz({
    slug: 'quiz-escape-first',
    prompt: 'Why does the renderer escape the whole input **before** it inserts `<strong>`, `<em>` and `<a>` tags?',
    options: [
      'So nothing the writer typed can become a tag; the only tags in the output are the ones the renderer added afterwards',
      'Because escaping is faster on shorter strings',
      'Because browsers ignore any tags that appear after an HTML entity, so escaping later would leave the markdown output unrendered',
      'So that markdown symbols like ** are removed',
    ],
    answer: 0,
    hints: ['If you escaped last, what would happen to the renderer\'s own `<strong>`?'],
    explanation: 'Escaping first turns all user-supplied angle brackets and quotes into entities. The renderer then adds a fixed set of tags it controls, so the output contains no markup the writer authored.',
  }),
  outputEx({
    slug: 'output-double-escape',
    prompt: 'Predict exactly what this prints.',
    code: code`
      const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const input = '<b>Tom & Jerry</b>';
      console.log(esc(input));
      console.log(esc(esc(input)));
      console.log(esc('a&lt;b'));
    `,
    hints: ['Escaping an already escaped string escapes its `&` again.'],
    explanation: 'The first line is correct output. Escaping twice turns every `&` from the first pass into `&amp;`, which a browser would show literally as `&lt;b&gt;`. The last line shows that the escaper treats `&lt;` in the input as plain text, which is right: the writer typed those four characters.',
  }),
  fnEx({
    slug: 'escape-html',
    title: 'Escape HTML',
    prompt: 'Export `escapeHtml(s)`. Replace `&` with `&amp;`, `<` with `&lt;`, `>` with `&gt;`, `"` with `&quot;` and `\'` with `&#39;`. Handle `&` first so you never double-escape your own output.',
    fn: 'escapeHtml',
    starter: S('escapeHtml(s)'),
    solution: ESCAPE_HTML,
    cases: [
      { args: ['<script>alert("x")</script>'], expect: '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;' },
      { args: ['Tom & Jerry'], expect: 'Tom &amp; Jerry' },
      { args: ["it's"], expect: 'it&#39;s' },
      { args: ['&lt;'], expect: '&amp;lt;' },
      { args: ['say "a" and "b"'], expect: 'say &quot;a&quot; and &quot;b&quot;' },
      { args: [''], expect: '' },
    ],
    hints: ['Chain five `replace` calls with the `g` flag.', 'The `&` replacement goes first.'],
    explanation: 'Escaping `&` first means the entities produced by later steps are not touched again. Covering both quote characters makes the result safe inside attribute values as well as element text.',
    skills: ['injection-defense'],
  }),
  spotEx({
    slug: 'spot-escape-quote',
    title: 'Breaking out of an attribute',
    prompt: 'A link title rendered as `title="..."` with `escapeHtml(\'say "hi" onmouseover="x"\')` lets the second quote close the attribute. The output is `say &quot;hi" onmouseover="x"`. Click the faulty line.',
    code: code`
      function escapeHtml(s) {
        return s
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/, '&quot;')
          .replace(/'/g, '&#39;');
      }`,
    bugLines: [6],
    hints: ['Compare the flags on each regex.'],
    explanation: 'Line 6 has no `g` flag, so only the first `"` is replaced. Every later quote survives and can end the attribute early, which is exactly how attribute injection works.',
    skills: ['debugging', 'injection-defense'],
  }),
  fnEx({
    slug: 'safe-url',
    title: 'Allowlist link URLs',
    prompt: 'Export `safeUrl(url)`. Trim it. Return `null` if it is empty or contains whitespace or control characters (`/[\\s\\x00-\\x1f]/`). Allow, and return trimmed: `http://` or `https://` (any case) followed by a non-`/` character, `mailto:` (any case), a path starting with a single `/` (not `//`), or a fragment starting with `#`. Everything else returns `null`.',
    fn: 'safeUrl',
    starter: S('safeUrl(url)'),
    solution: SAFE_URL,
    cases: [
      { args: ['https://example.com/a?b=1'], expect: 'https://example.com/a?b=1' },
      { args: ['  http://x.org '], expect: 'http://x.org' },
      { args: ['HTTPS://EXAMPLE.COM'], expect: 'HTTPS://EXAMPLE.COM' },
      { args: ['mailto:me@x.com'], expect: 'mailto:me@x.com' },
      { args: ['/posts/hello'], expect: '/posts/hello' },
      { args: ['#comments'], expect: '#comments' },
      { args: ['javascript:alert(1)'], expect: null },
      { args: ['JavaScript:alert(1)'], expect: null },
      { args: ['//evil.example/x'], expect: null },
      { args: ['data:text/html;base64,PHNjcmlwdD4='], expect: null },
      { args: ['https://'], expect: null },
      { args: ['https://exa mple.com'], expect: null },
    ],
    hints: ['Reject whitespace before checking schemes.', 'Check `//` before allowing a leading `/`.'],
    explanation: 'An allowlist only says yes to shapes you understand. Anything new or obfuscated (`data:`, mixed-case `javascript:`, protocol-relative URLs) falls through to `null` without you having to predict it.',
    skills: ['injection-defense', 'regex-basics'],
  }),
  stepsEx({
    slug: 'worked-inline-pipeline',
    title: 'Rendering one line',
    prompt: 'Follow `renderInline` on this input:\n\n```text\n**Bold** ' + BT + 'a*b' + BT + ' <i>\n```',
    steps: [
      { text: 'Step 1: split the input on the backtick character. That gives three pieces: `**Bold** ` (index 0), `a*b` (index 1) and ` <i>` (index 2).',
        question: 'Which piece is a code span?', options: ['The middle one, `a*b` (index 1)', 'The first one, `**Bold** `', 'None of them'], answer: 0 },
      { text: 'Odd indexes are code spans. `a*b` is escaped (no change) and wrapped: `<code>a*b</code>`. The star stays literal because code spans get no markup.',
        question: 'What does escaping turn the last piece `" <i>"` into?', options: ['`" &lt;i&gt;"`', '`" <i>"`', '`" <em>"`'], answer: 0 },
      { text: 'The last piece becomes ` &lt;i&gt;`, so the writer\'s tag is now visible text. Now markup runs on the escaped first piece `**Bold** `.',
        question: 'What does the first piece become?', options: ['`<strong>Bold</strong> `', '`<em></em>Bold<em></em> `', '`**Bold** `'], answer: 0 },
      { text: 'Strong runs before em, so `**Bold**` becomes `<strong>Bold</strong>`. Joining the pieces gives:\n\n```html\n<strong>Bold</strong> <code>a*b</code> &lt;i&gt;\n```' },
    ],
    hints: ['Odd-indexed pieces after a split on the delimiter were between delimiters.'],
    explanation: 'Splitting on backticks separates literal code from prose before anything else happens. Escaping each piece and adding markup only to prose pieces gives predictable, safe output.',
  }),
  fnEx({
    slug: 'render-emphasis',
    title: 'Bold and italics',
    prompt: 'Export `renderEmphasis(s)`. `s` is already escaped. Turn `**text**` into `<strong>text</strong>`, then `*text*` into `<em>text</em>`. The text must not start or end with whitespace (use `(?=\\S)` and `(?<=\\S)`), so `2 * 3 * 4` stays unchanged. Use lazy matching so two bold runs stay separate.',
    fn: 'renderEmphasis',
    starter: S('renderEmphasis(s)'),
    solution: `export function renderEmphasis(s) {
  return s
    .replace(/\\*\\*(?=\\S)(.+?)(?<=\\S)\\*\\*/g, '<strong>$1</strong>')
    .replace(/\\*(?=\\S)(.+?)(?<=\\S)\\*/g, '<em>$1</em>');
}`,
    cases: [
      { args: ['a **b** c'], expect: 'a <strong>b</strong> c' },
      { args: ['*x* and **y**'], expect: '<em>x</em> and <strong>y</strong>' },
      { args: ['**bold *inner* text**'], expect: '<strong>bold <em>inner</em> text</strong>' },
      { args: ['**one** and **two**'], expect: '<strong>one</strong> and <strong>two</strong>' },
      { args: ['2 * 3 * 4'], expect: '2 * 3 * 4' },
      { args: ['price*'], expect: 'price*' },
    ],
    hints: ['Replace `**` pairs before single `*` pairs.', '`.+?` stops at the first closing marker.'],
    explanation: 'Running strong first stops the italic rule from eating half of each `**`. The lookarounds encode the markdown rule that emphasis hugs its text, which keeps arithmetic and stray stars literal.',
    skills: ['regex-basics'],
  }),
  fillEx({
    slug: 'fill-safe-url',
    title: 'URL allowlist',
    prompt: 'Complete the checks in `safeUrl`: accept http(s) URLs with a host, and site paths that start with exactly one slash.',
    template: "if (/^https?:\\/\\/[^/]/i.___(u)) return u;\nif (u.startsWith('/') && !u.startsWith('___')) return u;\nreturn ___;",
    blanks: [['test'], ['//'], ['null']],
    hints: ['A regex method returns true or false.', 'Which prefix points at another site?'],
    explanation: '`regex.test` gives a boolean. Rejecting `//` stops protocol-relative URLs, which load from whatever host follows. Falling through to `null` is what makes it an allowlist.',
  }),
  parsonsEx({
    slug: 'parsons-code-spans',
    title: 'Protect code spans',
    prompt: 'Arrange `renderInline` so code spans are escaped but never get markup, and an unmatched backtick stays literal.',
    lines: [
      'function renderInline(text) {',
      "  const parts = text.split('`');",
      '  if (parts.length % 2 === 0) {',
      '    const last = parts.pop();',
      "    parts[parts.length - 1] += '`' + last;",
      '  }',
      "  return parts.map((p, i) => (i % 2 === 1 ? '<code>' + escapeHtml(p) + '</code>' : markup(escapeHtml(p)))).join('');",
      '}',
    ],
    distractors: ["  return parts.map((p, i) => (i % 2 === 1 ? '<code>' + p + '</code>' : markup(escapeHtml(p)))).join('');"],
    hints: ['An odd number of backticks gives an even number of pieces.'],
    explanation: 'An unmatched backtick would make the last piece look like code, so it is glued back on. The distractor skips escaping inside code spans, which lets `` `<script>` `` become a real tag.',
  }),
  fnEx({
    slug: 'strip-markdown',
    title: 'Plain text from markdown',
    prompt: 'Search, excerpts and feeds need plain text. Export `stripMarkdown(md)`: remove line markers at the start of lines (up to 3 spaces, then `#`-runs, `>`, `-`, `*` or `1.`, then whitespace), turn `[label](url)` into `label`, delete every `*` and backtick, collapse whitespace to single spaces, and trim.',
    fn: 'stripMarkdown',
    starter: S('stripMarkdown(md)'),
    solution: `export function stripMarkdown(md) {
  return md
    .replace(/^ {0,3}(#{1,6}|>|[-*]|\\d+\\.)\\s+/gm, '')
    .replace(/\\[([^\\]]+)\\]\\([^)]*\\)/g, '$1')
    .replace(/[*\`]/g, '')
    .replace(/\\s+/g, ' ')
    .trim();
}`,
    cases: [
      { args: ['# Hello **World**'], expect: 'Hello World' },
      { args: ['See [the docs](https://x.com) for `npm i`.'], expect: 'See the docs for npm i.' },
      { args: ['- one\n- two\n\n> quoted'], expect: 'one two quoted' },
      { args: ['1. first\n2. second'], expect: 'first second' },
      { args: ['Plain   text\nwrapped'], expect: 'Plain text wrapped' },
    ],
    hints: ['Use the `m` flag so `^` matches at each line start.', 'Strip line markers before collapsing newlines.'],
    explanation: 'Order matters: line markers can only be found while the newlines still exist. The result is what a reader would see, which makes it a good input for search indexes and feed descriptions.',
    skills: ['regex-basics', 'data-transformation'],
  }),
  fnEx({
    slug: 'render-link',
    title: 'Render one link',
    prompt: 'Export `renderLink(label, url)` (include `escapeHtml` and `safeUrl`). Both arguments are raw text. If `safeUrl(url)` is `null`, return the escaped label alone. Otherwise return `<a href="ESCAPED_URL">ESCAPED_LABEL</a>`, adding ` rel="nofollow noopener"` after the href for `http`/`https` URLs (any case).',
    fn: 'renderLink',
    starter: S('renderLink(label, url)'),
    solution: `${ESCAPE_HTML}

${SAFE_URL}

export function renderLink(label, url) {
  const text = escapeHtml(label);
  const u = safeUrl(url);
  if (u === null) return text;
  const rel = /^https?:/i.test(u) ? ' rel="nofollow noopener"' : '';
  return '<a href="' + escapeHtml(u) + '"' + rel + '>' + text + '</a>';
}`,
    cases: [
      { args: ['Docs', 'https://example.com/a?x=1&y=2'], expect: '<a href="https://example.com/a?x=1&amp;y=2" rel="nofollow noopener">Docs</a>' },
      { args: ['About', '/about'], expect: '<a href="/about">About</a>' },
      { args: ['<b>hi</b>', 'javascript:alert(1)'], expect: '&lt;b&gt;hi&lt;/b&gt;' },
      { args: ['Top', '#top'], expect: '<a href="#top">Top</a>' },
      { args: ['Mail me', 'mailto:a@b.co'], expect: '<a href="mailto:a@b.co">Mail me</a>' },
    ],
    hints: ['Escape the URL too: `&` in a query string must be `&amp;` inside an attribute.', "Call `safeUrl(url)` first; if it is not `null`, build the tag from `escapeHtml(safe)` and `escapeHtml(label)`, adding ` rel=\"nofollow noopener\"` only when `/^https?:/i` matches the URL."],
    explanation: 'The URL is checked against the allowlist and then escaped for its attribute. `rel="nofollow noopener"` tells search engines not to reward links in user content and stops the new page from controlling yours through `window.opener`.',
    skills: ['injection-defense'],
  }),
  codeEx({
    slug: 'render-inline',
    title: 'Challenge: the inline renderer',
    difficulty: 3,
    prompt: `Export \`renderInline(text)\` (include \`escapeHtml\` and \`safeUrl\`).

1. Split on backticks. Pieces at odd indexes are code spans: escape them and wrap in \`<code>...</code>\` with no other markup. If there is an odd number of backticks, the last one is literal text (glue the last two pieces back together with it).
2. Escape every other piece, then apply markup in this order:
   - links \`[label](url)\` (url has no spaces or \`)\`): if \`safeUrl(url)\` passes, \`<a href="URL">label</a>\`, with \` rel="nofollow noopener"\` after the href for http(s); otherwise just the label.
   - \`**strong**\`, then \`*em*\`, with no whitespace just inside the markers.
3. Join the pieces.`,
    starter: S('renderInline(text)'),
    solution: RENDER_INLINE,
    tests: [
      t('bold and escaping', `${has('renderInline')} assert.equal(mod.renderInline('Hello **world** & "you"'), 'Hello <strong>world</strong> &amp; &quot;you&quot;');`),
      t('code spans are literal', `${has('renderInline')} assert.equal(mod.renderInline('Use \`<div>\` and \`**not bold**\`'), 'Use <code>&lt;div&gt;</code> and <code>**not bold**</code>');`),
      t('safe and unsafe links', `${has('renderInline')} assert.equal(mod.renderInline('[home](/) and [bad](javascript:steal)'), '<a href="/">home</a> and bad'); assert.equal(mod.renderInline('[*Docs*](https://x.dev/?a=1&b=2)'), '<a href="https://x.dev/?a=1&amp;b=2" rel="nofollow noopener"><em>Docs</em></a>');`),
      t('raw HTML becomes text', `${has('renderInline')} assert.equal(mod.renderInline('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');`),
      t('lone backtick and arithmetic stay literal', `${has('renderInline')} assert.equal(mod.renderInline('a \` lone backtick'), 'a \` lone backtick'); assert.equal(mod.renderInline('2 * 3 * 4 = 24'), '2 * 3 * 4 = 24');`),
      t('mixed line', `${has('renderInline')} assert.equal(mod.renderInline('**Bold** \`a*b\` <i>'), '<strong>Bold</strong> <code>a*b</code> &lt;i&gt;');`),
    ],
    hints: ['Write a `markup(escaped)` helper for the prose pieces.', 'Links first, then strong, then em.', 'Because the text is escaped before link matching, the URL is already safe to put in the attribute.'],
    explanation: 'Every piece of user text passes through `escapeHtml` exactly once, and the only tags in the output come from the renderer itself. Matching links after escaping means the href is already attribute-safe, and the allowlist decides whether a link appears at all.',
    skills: ['injection-defense', 'regex-basics'],
  }),
  fnEx({
    slug: 'highlight-terms',
    title: 'Highlight search terms',
    prompt: 'Search results show matches in bold. Export `highlightTerms(text, terms)` (include `escapeHtml`). Match the terms case-insensitively as literal text (escape regex characters; try longer terms first), wrap each match in `<mark>...</mark>`, and escape everything. With no non-empty terms, return the escaped text.',
    fn: 'highlightTerms',
    starter: S('highlightTerms(text, terms)'),
    solution: `${ESCAPE_HTML}

export function highlightTerms(text, terms) {
  const words = terms.filter(Boolean).sort((a, b) => b.length - a.length);
  if (!words.length) return escapeHtml(text);
  const pattern = new RegExp('(' + words.map((w) => w.replace(/[^a-zA-Z0-9]/g, (c) => '\\\\' + c)).join('|') + ')', 'gi');
  return text.split(pattern).map((part, i) => (i % 2 === 1 ? '<mark>' + escapeHtml(part) + '</mark>' : escapeHtml(part))).join('');
}`,
    cases: [
      { args: ['Learning Node and node:sqlite', ['node']], expect: 'Learning <mark>Node</mark> and <mark>node</mark>:sqlite' },
      { args: ['a < b & c', ['b']], expect: 'a &lt; <mark>b</mark> &amp; c' },
      { args: ['C++ tips', ['c++']], expect: '<mark>C++</mark> tips' },
      { args: ['JavaScript and Java', ['java', 'javascript']], expect: '<mark>JavaScript</mark> and <mark>Java</mark>' },
      { args: ['Tips <script>', ['tips']], expect: '<mark>Tips</mark> &lt;script&gt;' },
      { args: ['nothing here', ['']], expect: 'nothing here' },
    ],
    hints: ['`split` with a capturing group keeps the matches at odd indexes.', 'Escape each piece separately, then add `<mark>`.'],
    explanation: 'Splitting the raw text first and escaping each piece means the inserted `<mark>` tags are the only markup. Escaping regex characters stops a term like `c++` from being read as a pattern, and longest-first stops `java` from stealing the start of `JavaScript`.',
    reviewOf: ref(M, 'inline-rendering', 'render-inline'),
    skills: ['injection-defense', 'regex-basics'],
  }),
]);

// ---------- Lesson 2: blocks ----------

const LIST_KIND = `function listKind(line) {
  if (/^[-*]\\s+\\S/.test(line)) return 'ul';
  if (/^\\d+\\.\\s+\\S/.test(line)) return 'ol';
  return null;
}`;

const CODE_BLOCK = `function codeBlock(lang, text) {
  const cls = /^[a-z0-9+-]{1,20}$/.test(lang) ? ' class="language-' + lang + '"' : '';
  return '<pre><code' + cls + '>' + escapeHtml(text) + '</code></pre>';
}`;

const SAMPLE_DOC = ['# Title', '', 'Intro line one', 'line two', '- a', '- b', '1. first', '2. second', '', '> quoted', '> more', '', FENCE + 'js', 'const x = 1;', '', 'if (x < 2) {}', FENCE, 'After fence'].join('\n');

const blocks = lesson('block-rendering', 'Blocks, Headings & Lists', `
## From lines to blocks

Inline rendering handles a single line. A post is many lines that form **blocks**: headings, paragraphs, lists, quotes and fenced code. The block parser reads lines one at a time and decides what each line starts or continues:

| line looks like | block |
|---|---|
| empty | ends the current paragraph, list or quote |
| \`${FENCE}lang\` | opens a code block; every line up to the next \`${FENCE}\` is literal |
| \`## Title\` (1-6 \`#\`, then a space) | heading |
| \`- item\` or \`* item\` | unordered list item |
| \`1. item\` | ordered list item |
| \`> text\` | quote |
| anything else | paragraph text (consecutive lines join with a space) |

The parser produces plain data first, for example \`{ type: 'heading', level: 2, text: 'Setup' }\`, and a separate step turns blocks into HTML. Keeping parse and render apart lets you test each half and reuse the parsed blocks for a table of contents.

### Worked example

\`\`\`text
## Setup
Install it
like this:
${FENCE}sh
# not a heading
${FENCE}
\`\`\`

Line 1 matches the heading rule: \`{ type: 'heading', level: 2, text: 'Setup' }\`. Lines 2-3 are ordinary text and join into one paragraph: \`'Install it like this:'\`. Line 4 opens a fence with \`lang: 'sh'\`. Line 5 starts with \`#\`, but inside a fence **nothing** is interpreted, so it is code. Line 6 closes the fence: \`{ type: 'code', lang: 'sh', text: '# not a heading' }\`.

When rendering, code text is escaped but never inline-rendered, and the language only becomes a CSS class if it passes a strict pattern, because it is user input going into an attribute.

### Common mistakes

- Checking for headings before checking whether you are inside a fence.
- Treating \`#hashtag\` (no space) or \`3.14 is pi\` as block syntax.
- Merging an unordered list straight into a following ordered list.
- Putting the fence's language into \`class="..."\` without validating it.
`, [
  quiz({
    slug: 'quiz-fence-literal',
    prompt: 'A code block contains `**important**` and `<br>`. What should the renderer output for it?',
    options: [
      'The text escaped (`&lt;br&gt;`) with the stars left as typed, and no `<strong>`',
      '`<strong>important</strong>` and a real line break, rendered exactly like ordinary paragraph text',
      'Nothing, because code blocks are stripped',
      'The text unescaped, since code is trusted',
    ],
    answer: 0,
    hints: ['A reader copying code from the post needs the exact characters.'],
    explanation: 'Code blocks show code exactly as written. Escaping keeps `<br>` visible and harmless, and skipping inline markup keeps `**` intact for someone copying the snippet.',
  }),
  outputEx({
    slug: 'output-classify',
    prompt: 'Predict exactly what this prints.',
    code: code`
      function kind(line) {
        if (line.trim() === '') return 'blank';
        if (/^#{1,6}\\s+\\S/.test(line)) return 'heading';
        if (/^[-*]\\s+\\S/.test(line)) return 'ul';
        if (/^\\d+\\.\\s+\\S/.test(line)) return 'ol';
        return 'text';
      }
      for (const l of ['## Setup', '#hashtag', '- milk', '-5 degrees', '3. third', '3.14 is pi', '   ']) {
        console.log(kind(l));
      }
    `,
    hints: ['Each rule needs whitespace right after the marker.'],
    explanation: 'Block markers only count when followed by whitespace and then content. That is why `#hashtag`, `-5 degrees` and `3.14 is pi` are ordinary text, which is what a writer expects.',
  }),
  fnEx({
    slug: 'classify-line',
    title: 'Classify a line',
    prompt: 'Export `classifyLine(line)` returning `"blank"` (only whitespace), `"fence"` (starts with three backticks), `"heading"` (1-6 `#`, whitespace, then a non-space), `"quote"` (starts with `>`), `"ul"` (`-` or `*`, whitespace, non-space), `"ol"` (digits, `.`, whitespace, non-space), or `"text"`. Check them in that order.',
    fn: 'classifyLine',
    starter: S('classifyLine(line)'),
    solution: `export function classifyLine(line) {
  if (line.trim() === '') return 'blank';
  if (line.startsWith('\`\`\`')) return 'fence';
  if (/^#{1,6}\\s+\\S/.test(line)) return 'heading';
  if (line.startsWith('>')) return 'quote';
  if (/^[-*]\\s+\\S/.test(line)) return 'ul';
  if (/^\\d+\\.\\s+\\S/.test(line)) return 'ol';
  return 'text';
}`,
    cases: [
      { args: [''], expect: 'blank' },
      { args: ['   '], expect: 'blank' },
      { args: [FENCE + 'js'], expect: 'fence' },
      { args: ['## Title'], expect: 'heading' },
      { args: ['#hashtag'], expect: 'text' },
      { args: ['####### seven'], expect: 'text' },
      { args: ['> quote'], expect: 'quote' },
      { args: ['- item'], expect: 'ul' },
      { args: ['* item'], expect: 'ul' },
      { args: ['-not a list'], expect: 'text' },
      { args: ['3. third'], expect: 'ol' },
      { args: ['3.14 is pi'], expect: 'text' },
    ],
    hints: ['`#{1,6}` followed by `\\s` rejects seven hashes.', "Test the patterns in the listed order with anchored regexes such as `/^#{1,6}\\s+\\S/` and `/^\\d+\\.\\s+\\S/`, and fall back to `paragraph`."],
    explanation: 'Each rule demands the marker plus whitespace, so ordinary sentences that happen to start with `#`, `-` or a number stay text. Checking blank and fence first keeps the later regexes simple.',
    skills: ['regex-basics'],
  }),
  stepsEx({
    slug: 'worked-parse-blocks',
    title: 'Parsing blocks',
    prompt: 'Follow the block parser over this input, one line at a time:\n\n```text\nIntro\nstill intro\n- a\n- b\n\n> note\n```',
    steps: [
      { text: 'Line 1 `Intro` is text, so a paragraph starts. Line 2 `still intro` is also text.',
        question: 'What happens to line 2?', options: ['It joins the paragraph: `"Intro still intro"`', 'It starts a second paragraph after the first line', 'It becomes a heading'], answer: 0 },
      { text: 'Consecutive text lines join with a space. Line 3 `- a` is a list line.',
        question: 'What does line 3 do to the open paragraph?', options: ['Ends it and starts a list', 'Joins it as `"Intro still intro - a"`', 'Nothing until a blank line'], answer: 0 },
      { text: 'A list line ends the paragraph even without a blank line. Lines 3-4 become `{ type: "list", ordered: false, items: ["a", "b"] }`. Line 5 is blank.',
        question: 'What does line 6 `> note` produce?', options: ['`{ type: "quote", text: "note" }`', 'A third list item', '`{ type: "paragraph", text: "> note" }`'], answer: 0 },
      { text: 'The blank line closed the list, and `>` starts a quote with the marker stripped. Final result:\n\n```js\n[\n  { type: "paragraph", text: "Intro still intro" },\n  { type: "list", ordered: false, items: ["a", "b"] },\n  { type: "quote", text: "note" },\n]\n```' },
    ],
    hints: ['Ask of each line: does it continue the current block, or start a new one?'],
    explanation: 'A block parser is a loop with a small amount of state: which block is open. Every line either continues that block or closes it and opens another.',
  }),
  fnEx({
    slug: 'group-paragraphs',
    title: 'Group paragraphs',
    prompt: 'Export `groupParagraphs(md)`. Split on `\\n` or `\\r\\n`. Blank lines (only whitespace) separate paragraphs. Join the trimmed lines of each paragraph with one space. Return the array of paragraphs.',
    fn: 'groupParagraphs',
    starter: S('groupParagraphs(md)'),
    solution: `export function groupParagraphs(md) {
  const out = [];
  let cur = [];
  for (const line of md.split(/\\r?\\n/)) {
    if (line.trim() === '') {
      if (cur.length) { out.push(cur.join(' ')); cur = []; }
    } else cur.push(line.trim());
  }
  if (cur.length) out.push(cur.join(' '));
  return out;
}`,
    cases: [
      { args: ['one\ntwo\n\nthree'], expect: ['one two', 'three'] },
      { args: ['\n\n  a  \n\n\n b\n'], expect: ['a', 'b'] },
      { args: [''], expect: [] },
      { args: ['x\r\ny\r\n\r\nz'], expect: ['x y', 'z'] },
    ],
    hints: ['Collect lines in a buffer; flush it on a blank line and at the end.', "Split with `/\\r?\\n/`; when a line is blank, push `buffer.join(' ')` if the buffer has lines and reset it; flush once more after the loop."],
    explanation: 'The buffer-and-flush pattern is the heart of every block parser. Forgetting the final flush is the classic bug: the last paragraph silently disappears.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'render-heading',
    title: 'Render a heading with an id',
    prompt: 'Export `renderHeading(line)`. For a heading line (1-6 `#`, whitespace, text), return `<hN id="ID">TEXT</hN>` where TEXT is the trimmed text escaped (`&`, `<`, `>`, `"`, `\'`) and ID is the text lowercased with every run of non `a-z0-9` replaced by `-` and dashes trimmed from the ends. Return `null` for anything that is not a heading.',
    fn: 'renderHeading',
    starter: S('renderHeading(line)'),
    solution: `${ESCAPE_HTML}

export function renderHeading(line) {
  const m = line.match(/^(#{1,6})\\s+(.*\\S)\\s*$/);
  if (!m) return null;
  const n = m[1].length;
  const id = m[2].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return '<h' + n + ' id="' + id + '">' + escapeHtml(m[2]) + '</h' + n + '>';
}`,
    cases: [
      { args: ['## Hello World'], expect: '<h2 id="hello-world">Hello World</h2>' },
      { args: ['# Tom & Jerry <3'], expect: '<h1 id="tom-jerry-3">Tom &amp; Jerry &lt;3</h1>' },
      { args: ['###   Spaced   '], expect: '<h3 id="spaced">Spaced</h3>' },
      { args: ['Not a heading'], expect: null },
      { args: ['#NoSpace'], expect: null },
    ],
    hints: ['Capture the hashes and the text in one regex.', 'The id only ever contains `a-z`, `0-9` and `-`, so it is safe in the attribute.'],
    explanation: 'Heading ids make sections linkable (`/posts/x#setup`). Building the id from a strict character set means it can go into an attribute without escaping, while the visible text is escaped as usual.',
    skills: ['injection-defense'],
  }),
  spotEx({
    slug: 'spot-fence-headings',
    title: 'Comments become headings',
    prompt: 'For a post with `## Setup` followed by a code block containing `# install deps`, `headingsOf` returns `["install deps"]` instead of `["Setup"]`. Click the faulty line.',
    code: code`
      function headingsOf(md) {
        const out = [];
        let inFence = false;
        for (const line of md.split('\\n')) {
          if (line.startsWith('${FENCE}')) { inFence = !inFence; continue; }
          const h = line.match(/^(#{1,6})\\s+(.+)$/);
          if (h && inFence) out.push(h[2]);
        }
        return out;
      }`,
    bugLines: [7],
    hints: ['When should a heading be collected?'],
    explanation: 'Line 7 collects headings only **inside** fences, the exact opposite of the rule. It should be `if (h && !inFence)`. The fence toggle on line 5 is correct.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-classify',
    title: 'Line rules',
    prompt: 'Complete the line classifier: headings have one to six hashes, numbered lines are ordered list items, and fences start with three backticks.',
    template: "if (/^#{1,___}\\s+\\S/.test(line)) return 'heading';\nif (/^\\d+\\.\\s+\\S/.test(line)) return '___';\nif (line.___('```')) return 'fence';",
    blanks: [['6'], ['ol'], ['startsWith']],
    hints: ['HTML has h1 to h6.'],
    explanation: 'Markdown headings stop at six levels because HTML does. Numbered items form an ordered list, and `startsWith` checks the fence marker without a regex.',
  }),
  parsonsEx({
    slug: 'parsons-list-items',
    title: 'Collect a list',
    prompt: 'Arrange the loop that collects consecutive list lines of the **same** kind into one list block.',
    lines: [
      'const kind = listKind(lines[i]);',
      'const items = [];',
      'while (i < lines.length && listKind(lines[i]) === kind) {',
      "  items.push(lines[i].replace(LIST[kind], '').trim());",
      '  i++;',
      '}',
      "blocks.push({ type: 'list', ordered: kind === 'ol', items });",
    ],
    distractors: ['while (i < lines.length && listKind(lines[i]) !== null) {'],
    hints: ['Remember the kind of the first line before the loop.'],
    explanation: 'The loop continues only while lines are the same kind as the first one, so a bullet list followed by a numbered list becomes two blocks. The distractor would merge them into one list.',
  }),
  fnEx({
    slug: 'render-code-block',
    title: 'Render a code block',
    prompt: 'Export `renderCodeBlock(lang, text)`. Escape `text` (`&`, `<`, `>`, `"`, `\'`). If `lang` matches `/^[a-z0-9+-]{1,20}$/`, return `<pre><code class="language-LANG">TEXT</code></pre>`; otherwise leave the class off: `<pre><code>TEXT</code></pre>`.',
    fn: 'renderCodeBlock',
    starter: S('renderCodeBlock(lang, text)'),
    solution: `${ESCAPE_HTML}

export ${CODE_BLOCK.replace('function codeBlock', 'function renderCodeBlock')}`,
    cases: [
      { args: ['js', 'if (a < b) {}'], expect: '<pre><code class="language-js">if (a &lt; b) {}</code></pre>' },
      { args: ['', 'x'], expect: '<pre><code>x</code></pre>' },
      { args: ['js" onclick="x', '1'], expect: '<pre><code>1</code></pre>' },
      { args: ['c++', 'a && b'], expect: '<pre><code class="language-c++">a &amp;&amp; b</code></pre>' },
      { args: ['JS', 'y'], expect: '<pre><code>y</code></pre>' },
    ],
    hints: ['Validate the language before building the attribute.', "Escape `&` first, then the other four characters; only add `class=\"language-...\"` when the regex test on `lang` passes."],
    explanation: 'The language label comes from the writer, and it lands inside an attribute. A strict pattern is simpler and safer than escaping it, and an unknown label just means no syntax highlighting.',
  }),
  fnEx({
    slug: 'render-blocks',
    title: 'Render parsed blocks',
    prompt: `Export \`renderBlocks(blocks)\`. Escape all text (\`&\`, \`<\`, \`>\`, \`"\`, \`'\`) and join the rendered blocks with \`\\n\`:

- \`{ type: 'heading', level, text }\` → \`<hN>TEXT</hN>\`
- \`{ type: 'paragraph', text }\` → \`<p>TEXT</p>\`
- \`{ type: 'list', ordered, items }\` → \`<ul><li>A</li><li>B</li></ul>\` (\`<ol>\` when ordered)
- \`{ type: 'quote', text }\` → \`<blockquote><p>TEXT</p></blockquote>\`
- \`{ type: 'code', lang, text }\` → the code block rules from the previous exercise.`,
    fn: 'renderBlocks',
    starter: S('renderBlocks(blocks)'),
    solution: `${ESCAPE_HTML}

${CODE_BLOCK}

export function renderBlocks(blocks) {
  return blocks.map((b) => {
    if (b.type === 'heading') return '<h' + b.level + '>' + escapeHtml(b.text) + '</h' + b.level + '>';
    if (b.type === 'paragraph') return '<p>' + escapeHtml(b.text) + '</p>';
    if (b.type === 'quote') return '<blockquote><p>' + escapeHtml(b.text) + '</p></blockquote>';
    if (b.type === 'code') return codeBlock(b.lang, b.text);
    const tag = b.ordered ? 'ol' : 'ul';
    return '<' + tag + '>' + b.items.map((it) => '<li>' + escapeHtml(it) + '</li>').join('') + '</' + tag + '>';
  }).join('\\n');
}`,
    cases: [
      { args: [[{ type: 'heading', level: 2, text: 'Q&A' }, { type: 'paragraph', text: 'Hi <there>' }]], expect: '<h2>Q&amp;A</h2>\n<p>Hi &lt;there&gt;</p>' },
      { args: [[{ type: 'list', ordered: false, items: ['a', 'b'] }, { type: 'list', ordered: true, items: ['x'] }]], expect: '<ul><li>a</li><li>b</li></ul>\n<ol><li>x</li></ol>' },
      { args: [[{ type: 'quote', text: '"Ship it"' }, { type: 'code', lang: 'sql', text: "SELECT '<b>'" }]], expect: '<blockquote><p>&quot;Ship it&quot;</p></blockquote>\n<pre><code class="language-sql">SELECT &#39;&lt;b&gt;&#39;</code></pre>' },
      { args: [[]], expect: '' },
    ],
    hints: ['One branch per block type, then `join("\\n")`.', "For lists, wrap each escaped item in `<li>` and choose `ol` or `ul` from `ordered`; join the list items with no separator and the blocks with `\\n`."],
    explanation: 'Because parsing already produced clean data, rendering is a simple mapping from block type to template. Every piece of text goes through the same escaper, so no block type can become an injection path.',
    skills: ['data-transformation', 'injection-defense'],
  }),
  fnEx({
    slug: 'parse-blocks',
    title: 'Challenge: the block parser',
    difficulty: 3,
    prompt: `Export \`parseBlocks(md)\`. Split on \`\\n\` or \`\\r\\n\` and return block objects:

- Blank lines separate blocks and produce nothing.
- A line starting with three backticks opens a code block; \`lang\` is the rest of that line, trimmed. Following lines are kept **verbatim** (joined with \`\\n\`) until a line starting with three backticks, which is consumed. An unclosed fence runs to the end. → \`{ type: 'code', lang, text }\`
- Heading: \`/^(#{1,6})\\s+(.*\\S)\\s*$/\` → \`{ type: 'heading', level, text }\`
- Consecutive list lines of the same kind (\`- x\`/\`* x\` or \`1. x\`) → \`{ type: 'list', ordered, items }\` with markers removed and items trimmed.
- Consecutive lines starting with \`>\` → \`{ type: 'quote', text }\`: strip \`>\` and one optional space, trim, join with a space.
- Any other lines → \`{ type: 'paragraph', text }\`: trimmed lines joined with a space. A fence, heading, list or quote line ends a paragraph.`,
    fn: 'parseBlocks',
    starter: S('parseBlocks(md)'),
    solution: `${LIST_KIND}

const MARKER = { ul: /^[-*]\\s+/, ol: /^\\d+\\.\\s+/ };

function isSpecial(line) {
  return line.startsWith('\`\`\`') || /^#{1,6}\\s+\\S/.test(line) || listKind(line) !== null || line.startsWith('>');
}

export function parseBlocks(md) {
  const lines = md.split(/\\r?\\n/);
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') { i++; continue; }
    if (line.startsWith('\`\`\`')) {
      const lang = line.slice(3).trim();
      const body = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('\`\`\`')) body.push(lines[i++]);
      i++;
      blocks.push({ type: 'code', lang, text: body.join('\\n') });
      continue;
    }
    const h = line.match(/^(#{1,6})\\s+(.*\\S)\\s*$/);
    if (h) { blocks.push({ type: 'heading', level: h[1].length, text: h[2] }); i++; continue; }
    const kind = listKind(line);
    if (kind) {
      const items = [];
      while (i < lines.length && listKind(lines[i]) === kind) items.push(lines[i++].replace(MARKER[kind], '').trim());
      blocks.push({ type: 'list', ordered: kind === 'ol', items });
      continue;
    }
    if (line.startsWith('>')) {
      const parts = [];
      while (i < lines.length && lines[i].startsWith('>')) parts.push(lines[i++].replace(/^>\\s?/, '').trim());
      blocks.push({ type: 'quote', text: parts.join(' ') });
      continue;
    }
    const parts = [];
    while (i < lines.length && lines[i].trim() !== '' && !isSpecial(lines[i])) parts.push(lines[i++].trim());
    blocks.push({ type: 'paragraph', text: parts.join(' ') });
  }
  return blocks;
}`,
    cases: [
      { args: [SAMPLE_DOC], expect: [
        { type: 'heading', level: 1, text: 'Title' },
        { type: 'paragraph', text: 'Intro line one line two' },
        { type: 'list', ordered: false, items: ['a', 'b'] },
        { type: 'list', ordered: true, items: ['first', 'second'] },
        { type: 'quote', text: 'quoted more' },
        { type: 'code', lang: 'js', text: 'const x = 1;\n\nif (x < 2) {}' },
        { type: 'paragraph', text: 'After fence' },
      ] },
      { args: [[FENCE, '# not a heading', '- not a list'].join('\n')], expect: [{ type: 'code', lang: '', text: '# not a heading\n- not a list' }] },
      { args: ['#hashtag and 3.14\r\nstill text\r\n## Real heading ##'], expect: [{ type: 'paragraph', text: '#hashtag and 3.14 still text' }, { type: 'heading', level: 2, text: 'Real heading ##' }] },
      { args: ['* star\n- dash\n>no space'], expect: [{ type: 'list', ordered: false, items: ['star', 'dash'] }, { type: 'quote', text: 'no space' }] },
      { args: [''], expect: [] },
    ],
    hints: ['Use an index `i` and inner `while` loops so each block consumes its own lines.', 'Check for a fence before anything else.', 'A paragraph loop stops at a blank line or any line that starts another block.'],
    explanation: 'Each block type owns a small inner loop that consumes exactly its lines, so the outer loop only has to decide what starts next. Checking for fences first is what makes code blocks literal, and the `isSpecial` test lets a heading or list interrupt a paragraph without a blank line.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'build-toc',
    title: 'Table of contents',
    prompt: 'Export `buildToc(md)`. Collect level 2 and 3 headings (`/^(#{2,3})\\s+(.*\\S)\\s*$/`) that are **not** inside fenced code blocks (a line starting with three backticks toggles the fence). Return `[{ level, text, id }]`. The id is the text lowercased, non `a-z0-9` runs turned into `-`, dashes trimmed, or `"section"` if empty. Repeated ids get `-2`, `-3`, ... in order.',
    fn: 'buildToc',
    starter: S('buildToc(md)'),
    solution: `export function buildToc(md) {
  const toc = [];
  const used = new Map();
  let inFence = false;
  for (const line of md.split(/\\r?\\n/)) {
    if (line.startsWith('\`\`\`')) { inFence = !inFence; continue; }
    if (inFence) continue;
    const h = line.match(/^(#{2,3})\\s+(.*\\S)\\s*$/);
    if (!h) continue;
    const base = h[2].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    toc.push({ level: h[1].length, text: h[2], id: n === 1 ? base : base + '-' + n });
  }
  return toc;
}`,
    cases: [
      { args: [['# Post', '## Setup', '### Install', FENCE + 'sh', '## not this', FENCE, '## Usage'].join('\n')], expect: [{ level: 2, text: 'Setup', id: 'setup' }, { level: 3, text: 'Install', id: 'install' }, { level: 2, text: 'Usage', id: 'usage' }] },
      { args: ['## Notes\n## Notes\n### Notes'], expect: [{ level: 2, text: 'Notes', id: 'notes' }, { level: 2, text: 'Notes', id: 'notes-2' }, { level: 3, text: 'Notes', id: 'notes-3' }] },
      { args: ['## ???\n#### Too deep\n## Q&A'], expect: [{ level: 2, text: '???', id: 'section' }, { level: 2, text: 'Q&A', id: 'q-a' }] },
    ],
    hints: ['Track the fence state before testing for a heading.', 'A `Map` from base id to count gives the suffixes.'],
    explanation: 'The table of contents reuses the same line rules as the block parser, including the fence rule, so a `## comment` inside a shell snippet never shows up as a section. Unique ids keep every anchor link pointing at exactly one heading.',
    reviewOf: ref(M, 'block-rendering', 'parse-blocks'),
    skills: ['data-transformation'],
  }),
  flashcard({
    slug: 'card-parse-then-render',
    front: 'Why does the renderer parse markdown into block objects before producing any HTML?',
    back: 'Parsing and rendering can then be tested separately, and the same parsed blocks feed other features, such as the table of contents, excerpts, and search text.',
    explanation: 'A plain-data middle layer is easy to inspect in a test failure and keeps HTML concerns out of the parser.',
  }),
]);

export default module_(M, 'Markdown Rendering Pipeline', [inline, blocks]);
