import { lesson, module_, quiz, outputEx, code } from '../_lib.mjs';
import { h, J, TREE, drill, cases, suite } from './_kit.mjs';

const ref = (l, s) => `web-a11y-html/escaping/${l}/${s}`;

const ESC_TEXT = "const escapeText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');";
const ESC_ATTR =
  "const escapeAttr = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;').replace(/'/g, '&#39;');";

// ---------- Lesson: text-attribute-escaping ----------

const textAttr = lesson(
  'text-attribute-escaping',
  'Escaping Text and Attributes',
  `
## Data must never become markup

Whenever a program builds HTML as a string, every piece of untrusted data (a username, a comment, a search query) must be **escaped** for the exact place it lands. Otherwise a user named \`<img src=x onerror=alert(1)>\` turns their name into running code in every visitor's browser. That is cross-site scripting (XSS), and it is also an accessibility problem: broken markup breaks the structure assistive technology depends on.

Two contexts matter most:

| Context | Example | Characters to escape |
|---|---|---|
| Text content | \`<p>DATA</p>\` | \`&\` \`<\` \`>\` |
| Quoted attribute value | \`<a title="DATA">\` | \`&\` \`<\` \`>\` \`"\` \`'\` |

### Worked example

~~~js
const escapeAttr = (s) => s
  .replace(/&/g, '&amp;')   // 1. ampersand FIRST
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const title = 'Tom "T" & <Co>';
'<abbr title="' + escapeAttr(title) + '">TC</abbr>';
// <abbr title="Tom &quot;T&quot; &amp; &lt;Co&gt;">TC</abbr>
~~~

Line by line: \`&\` is replaced first because every other replacement *introduces* ampersands; doing it last would turn \`&lt;\` into \`&amp;lt;\` (double escaping, visible as literal "&lt;" on screen). The quote replacements stop the value from closing the attribute early. The \`/g\` flag replaces every occurrence, not just the first. The browser decodes the entities again when it parses the attribute, so the user sees the original text and the screen reader reads it correctly.

### Common mistakes

- Escaping \`&\` last, which double-escapes everything before it.
- Using \`s.replace('<', '&lt;')\` with a string pattern: it replaces only the **first** match.
- Unquoted attributes (\`<input value=DATA>\`): a space alone ends the value, so even escaped data can inject new attributes. Always quote.
- Escaping once and then concatenating the result into a *different* context (a URL, a script) — escaping is per context.
`,
  [
    quiz({
      slug: 'quiz-amp-first',
      hints: ['Look at what `&lt;` contains.'],
      prompt: 'Why must `&` be replaced before `<`, `>`, and quotes in an escape function built from chained replaces?',
      options: [
        'The other replacements introduce `&` characters, which would then be escaped a second time',
        'Browsers parse ampersands first',
        'It is only a style convention',
        'Because `&` is the most common special character, so handling it first makes the function fastest',
      ],
      answer: 0,
      skills: ['html-escaping'],
      explanation:
        'Replacing `<` yields `&lt;`, which contains an ampersand. If `&` were replaced afterwards, that would become `&amp;lt;` and the page would literally show "&lt;". Escaping `&` first means every ampersand present at that moment came from the original data.',
    }),
    quiz({
      slug: 'quiz-unquoted-attr',
      prompt: 'A template renders `<input value=' + '${escapeText(name)}' + '>` (no quotes). The name is `x onfocus=alert(1) autofocus`. What happens?',
      options: [
        'The value ends at the first space; `onfocus` and `autofocus` become real attributes and the script runs',
        'Nothing — escapeText removed the danger',
        'The browser rejects the whole input element',
        'The value is shown literally with its spaces, because escapeText already made every character in it safe',
      ],
      answer: 0,
      skills: ['html-escaping', 'injection-defense'],
      hints: ['Which character ends an unquoted attribute value?'],
      explanation:
        'Escaping `& < >` does nothing about spaces, and in an unquoted attribute a space ends the value. The rest of the string is parsed as new attributes. Quote every attribute value and escape the quote character too.',
    }),
    outputEx({
      slug: 'output-double-escape',
      prompt: 'Two escape functions differ only in the order of their replacements. Predict exactly what this prints.',
      code: code`
        const good = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        const bad = (s) => s.replace(/</g, '&lt;').replace(/&/g, '&amp;');
        const input = 'a < b & c';
        console.log(good(input));
        console.log(bad(input));
      `,
      hints: ['In bad, the &lt; produced by the first replace contains an ampersand.'],
      skills: ['html-escaping'],
      explanation:
        'good escapes the original ampersand, then the angle bracket. bad first produces `&lt;` and then escapes every ampersand — including the one it just created — giving `&amp;lt;`, which a browser displays as the literal text "&lt;". Order matters when replacements introduce characters that later replacements match.',
    }),
    cases({
      slug: 'escape-text',
      title: 'Escape text content',
      prompt: 'Export `escapeText(s)` replacing every `&` with `&amp;`, `<` with `&lt;`, and `>` with `&gt;`. Quotes are left alone (they are harmless in text content).',
      fn: 'escapeText',
      params: 's',
      sol: "export function escapeText(s) {\n  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');\n}",
      cases: [
        [['Tom & Jerry'], 'Tom &amp; Jerry'],
        [['<script>x</script>'], '&lt;script&gt;x&lt;/script&gt;'],
        [['a<<b'], 'a&lt;&lt;b'],
        [['"quoted" \'too\''], '"quoted" \'too\''],
        [['&lt;'], '&amp;lt;'],
      ],
      hints: ['Use regular expressions with the g flag.', 'Replace & first.'],
      why: 'In text content only `<` (which starts a tag) and `&` (which starts an entity) are special; `>` is escaped for symmetry and safety. Note the last case: already-escaped input gets escaped again, which is correct — escaping is applied exactly once, at output time.',
      skills: ['html-escaping', 'injection-defense'],
    }),
    cases({
      slug: 'escape-attr',
      title: 'Escape attribute values',
      prompt: 'Export `escapeAttr(s)` for quoted attribute values: replace `&` → `&amp;`, `<` → `&lt;`, `>` → `&gt;`, `"` → `&quot;`, `\'` → `&#39;`.',
      fn: 'escapeAttr',
      params: 's',
      sol: "export function escapeAttr(s) {\n  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;').replace(/'/g, '&#39;');\n}",
      cases: [
        [['say "hi"'], 'say &quot;hi&quot;'],
        [["it's"], 'it&#39;s'],
        [['" onmouseover="steal()'], '&quot; onmouseover=&quot;steal()'],
        [['a&b<c>'], 'a&amp;b&lt;c&gt;'],
        [[''], ''],
      ],
      hints: ["Replace & before the others, or you will escape the ampersands you just added.", 'Same as escapeText plus both quote characters.'],
      why: 'Escaping both quote characters makes the function safe whichever quote style the template uses. The third case is the classic attribute breakout; after escaping, the browser sees one harmless attribute value instead of a new event handler.',
      skills: ['html-escaping', 'injection-defense'],
    }),
    cases({
      slug: 'render-attrs',
      title: 'Render an attribute object',
      prompt: code`
        Export \`renderAttrs(attrs)\` turning an object into an attribute string, in key order:
        - value \`true\` → \` name\` (boolean attribute);
        - value \`false\`, \`null\` or \`undefined\` → omitted;
        - anything else → \` name="VALUE"\` where VALUE is \`String(value)\` escaped for attributes (\`& < > " '\`).
        Each attribute starts with one space; an empty object gives \`""\`.
      `,
      fn: 'renderAttrs',
      params: 'attrs',
      sol: code`
        ${ESC_ATTR}
        export function renderAttrs(attrs) {
          let out = '';
          for (const [k, v] of Object.entries(attrs)) {
            if (v === false || v === null || v === undefined) continue;
            out += v === true ? ' ' + k : ' ' + k + '="' + escapeAttr(String(v)) + '"';
          }
          return out;
        }
      `,
      cases: [
        [[{ type: 'email', required: true, disabled: false }], ' type="email" required'],
        [[{ title: 'A "quote" & more', tabindex: 0 }], ' title="A &quot;quote&quot; &amp; more" tabindex="0"'],
        [[{ hidden: null }], ''],
        [[{}], ''],
      ],
      hints: ['Object.entries keeps insertion order.', 'Handle true/false/null before converting to a string.'],
      why: 'Centralizing attribute rendering means escaping cannot be forgotten at one call site. Treating true/false specially mirrors how JSX handles boolean attributes like `required` and `disabled`.',
      skills: ['html-escaping', 'react-rendering'],
    }),
    cases({
      slug: 'render-element',
      title: 'Render one element safely',
      prompt:
        'Export `renderElement(tag, attrs, text)` returning `<tag ATTRS>TEXT</tag>` where ATTRS follows the renderAttrs rules from the previous drill (boolean true → bare name; false/null/undefined omitted; others escaped and quoted) and TEXT is escaped for text content.',
      fn: 'renderElement',
      params: 'tag, attrs, text',
      sol: code`
        ${ESC_TEXT}
        ${ESC_ATTR}
        export function renderElement(tag, attrs, text) {
          let a = '';
          for (const [k, v] of Object.entries(attrs)) {
            if (v === false || v === null || v === undefined) continue;
            a += v === true ? ' ' + k : ' ' + k + '="' + escapeAttr(String(v)) + '"';
          }
          return '<' + tag + a + '>' + escapeText(text) + '</' + tag + '>';
        }
      `,
      cases: [
        [['p', {}, 'Hi <b>'], '<p>Hi &lt;b&gt;</p>'],
        [['button', { type: 'button', 'aria-pressed': 'false' }, 'Bold & italic'], '<button type="button" aria-pressed="false">Bold &amp; italic</button>'],
        [['span', { title: "O'Neil", hidden: true }, "O'Neil"], '<span title="O&#39;Neil" hidden>O\'Neil</span>'],
      ],
      hints: ['Two escapers: one for attribute values, one for text.'],
      why: 'Each piece of data is escaped for the context it lands in: attribute values get quotes escaped, text does not need them. The apostrophe case shows the difference — escaped in the title attribute, left as-is in the text.',
      skills: ['html-escaping', 'injection-defense'],
    }),
    cases({
      slug: 'decode-entities',
      title: 'Decode the basic entities',
      prompt:
        'Export `decodeEntities(s)` reversing the escapes in ONE pass: `&amp;` `&lt;` `&gt;` `&quot;` `&#39;` and decimal references like `&#169;` (→ `String.fromCodePoint(169)`). Anything else stays as written. One pass means `&amp;lt;` decodes to `&lt;`, not `<`.',
      fn: 'decodeEntities',
      params: 's',
      sol: "const NAMED = { amp: '&', lt: '<', gt: '>', quot: '\"', '#39': \"'\" };\nexport function decodeEntities(s) {\n  return s.replace(/&(amp|lt|gt|quot|#39|#([0-9]+));/g, (m, name, num) => (num !== undefined ? String.fromCodePoint(Number(num)) : NAMED[name]));\n}",
      cases: [
        [['Tom &amp; Jerry'], 'Tom & Jerry'],
        [['&lt;b&gt; &quot;x&quot; it&#39;s'], '<b> "x" it\'s'],
        [['&amp;lt;'], '&lt;'],
        [['&#169; 2026 &copy;'], '© 2026 &copy;'],
      ],
      hints: ['One global replace with a callback handles every entity in a single scan.', 'Capture the decimal digits separately to tell numeric references apart.'],
      why: 'A single regex pass never re-reads its own output, so `&amp;lt;` decodes exactly one level. Chaining replaces in the wrong order would decode it twice — the mirror image of the double-escaping bug.',
      skills: ['html-escaping'],
    }),
    suite({
      slug: 'tw-escape-attr',
      title: 'Write the escapeAttr test suite',
      contract:
        "Candidate signature: escapeAttr(s). Returns s with EVERY `&` → `&amp;`, `<` → `&lt;`, `>` → `&gt;`, `\"` → `&quot;`, and `'` → `&#39;`. All other characters are unchanged.",
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          assert.equal(candidate('plain text'), 'plain text');
          assert.equal(candidate('a & b'), 'a &amp; b');
          assert.equal(candidate('<b>'), '&lt;b&gt;');
          assert.equal(candidate('"x" and "y"'), '&quot;x&quot; and &quot;y&quot;');
          assert.equal(candidate("it's"), 'it&#39;s');
          assert.equal(candidate('&<'), '&amp;&lt;');
        }
      `,
      candidates: [
        ['accepts the chained-replace implementation', ESC_ATTR.replace('const escapeAttr = ', '').replace(/;$/, ''), true],
        ['accepts the lookup-table implementation', "(s) => s.replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' })[c])", true],
        ['detects escaping & last (double escaping)', "(s) => s.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;').replace(/'/g, '&#39;').replace(/&/g, '&amp;')", false],
        ['detects replacing only the first quote', "(s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace('\"', '&quot;').replace(/'/g, '&#39;')", false],
        ['detects forgetting single quotes', "(s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;')", false],
        ['detects the text-only escaper', "(s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')", false],
      ],
      hints: [
        'Give each special character its own assertion so each missing replacement is caught.',
        'Use an input with TWO of the same character to catch first-match-only replaces.',
        'Combine & with another special character to catch the ordering bug.',
      ],
      why: 'Each assertion targets a plausible defect: two quotes catch a string-pattern replace, the apostrophe catches a text-only escaper, and `&<` catches the wrong order (it would become `&amp;lt;`). The plain-text case guards against an implementation that mangles ordinary input.',
      skills: ['testing', 'html-escaping'],
    }),
    drill({
      slug: 'serialize-challenge',
      title: 'Challenge: safe tree serializer',
      difficulty: 3,
      prompt: code`
        Export \`serialize(node)\` turning a tree into an HTML string safely:
        - a text string → escaped for text content (\`& < >\`);
        - an element → \`<tag ATTRS>CHILDREN</tag>\`, children serialized in order. Each attribute is \` name="VALUE"\` with VALUE escaped
          for attributes (\`& < > " '\`), except an empty-string value, which renders as the bare name (\` required\`);
        - void elements (\`area br col hr img input link meta source wbr\`) render as \`<tag ATTRS>\` with no closing tag and no children;
        - tag names must match \`/^[a-z][a-z0-9-]*$/\` and attribute names \`/^[a-zA-Z][a-zA-Z0-9-]*$/\`; otherwise throw an \`Error\`
          (a name like \`onclick="x" foo\` must never reach the output).
      ` + TREE,
      fn: 'serialize',
      params: 'node',
      sol: code`
        ${ESC_TEXT}
        ${ESC_ATTR}
        const VOID = new Set(['area', 'br', 'col', 'hr', 'img', 'input', 'link', 'meta', 'source', 'wbr']);
        export function serialize(node) {
          if (typeof node === 'string') return escapeText(node);
          if (!/^[a-z][a-z0-9-]*$/.test(node.tag)) throw new Error('invalid tag: ' + node.tag);
          let attrs = '';
          for (const [k, v] of Object.entries(node.attrs)) {
            if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(k)) throw new Error('invalid attribute: ' + k);
            attrs += v === '' ? ' ' + k : ' ' + k + '="' + escapeAttr(String(v)) + '"';
          }
          const open = '<' + node.tag + attrs + '>';
          if (VOID.has(node.tag)) return open;
          return open + node.children.map(serialize).join('') + '</' + node.tag + '>';
        }
      `,
      tests: [
        ['nested elements and text', `assert.equal(mod.serialize(${J(h('p', { class: 'note' }, 'Hi ', h('b', {}, '<you>')))}), '<p class="note">Hi <b>&lt;you&gt;</b></p>');`],
        ['attribute escaping and boolean attributes', `assert.equal(mod.serialize(${J(h('input', { type: 'text', value: '"x" & y', required: '' }))}), '<input type="text" value="&quot;x&quot; &amp; y" required>');`],
        ['void elements ignore children', `assert.equal(mod.serialize(${J(h('div', {}, h('img', { src: 'a.png', alt: "Ann's cat" }), h('br', {}, 'ignored')))}), '<div><img src="a.png" alt="Ann&#39;s cat"><br></div>');`],
        ['rejects an injected attribute name', `assert.throws(() => mod.serialize(${J(h('a', { 'onclick="x" foo': '1' }, 'x'))}), Error);`],
        ['rejects a bad tag name', `assert.throws(() => mod.serialize(${J(h('script src=x', {}, ''))}), Error); assert.throws(() => mod.serialize(${J(h('div', {}, h('1bad', {})))}), Error);`],
        ['aria and data attributes are fine', `assert.equal(mod.serialize(${J(h('span', { 'aria-hidden': 'true', 'data-id': '7' }))}), '<span aria-hidden="true" data-id="7"></span>');`],
      ],
      hints: [
        'Recursion: strings are the base case; elements serialize their children and join.',
        'Validate the tag and every attribute name before building output.',
        'Check the void set before appending children and a closing tag.',
      ],
      why: 'This is the core of every safe templating system: data only ever enters the output through an escaper for its context, and names (which cannot be escaped) are validated against a strict pattern. Rendering trees instead of concatenating strings is exactly why React-style rendering is safe by default.',
      skills: ['html-escaping', 'recursion'],
    }),
    cases({
      slug: 'highlight-matches',
      title: 'Highlight search matches safely',
      prompt: code`
        A search results page bolds the query inside each result. Export \`highlightMatches(text, query)\` returning HTML where every
        case-insensitive, non-overlapping occurrence of \`query\` (a literal string, not a regex) in \`text\` is wrapped in \`<mark>…</mark>\`.
        Both the matched and unmatched pieces must be escaped for text content (\`& < >\`), and the original casing is preserved.
        An empty query returns the escaped text.
      `,
      fn: 'highlightMatches',
      params: 'text, query',
      sol: code`
        ${ESC_TEXT}
        export function highlightMatches(text, query) {
          if (!query) return escapeText(text);
          const lower = text.toLowerCase();
          const q = query.toLowerCase();
          let out = '';
          let i = 0;
          for (;;) {
            const j = lower.indexOf(q, i);
            if (j === -1) break;
            out += escapeText(text.slice(i, j)) + '<mark>' + escapeText(text.slice(j, j + q.length)) + '</mark>';
            i = j + q.length;
          }
          return out + escapeText(text.slice(i));
        }
      `,
      cases: [
        [['Fish & Chips, fish soup', 'fish'], '<mark>Fish</mark> &amp; Chips, <mark>fish</mark> soup'],
        [['a<b> <B> tag', '<b>'], 'a<mark>&lt;b&gt;</mark> <mark>&lt;B&gt;</mark> tag'],
        [['aaaa', 'aa'], '<mark>aa</mark><mark>aa</mark>'],
        [['x.y', '.'], 'x<mark>.</mark>y'],
        [['<i>', ''], '&lt;i&gt;'],
      ],
      hints: ['Search in lowercased copies, but slice pieces from the original text.', 'Escape each piece separately; never escape after inserting <mark>.'],
      why: 'The trap is ordering: inserting `<mark>` into escaped text and then searching again, or escaping after inserting tags, either corrupts the markup or lets a query like `<b>` inject HTML. Splitting the raw text into pieces and escaping each piece keeps data and markup apart. Treating the query as a literal (indexOf, not a RegExp) avoids regex injection from characters like `.`.',
      skills: ['html-escaping', 'injection-defense'],
      reviewOf: ref('text-attribute-escaping', 'serialize-challenge'),
    }),
  ]
);

// ---------- Lesson: urls-templates ----------

const SAFE_URL_FNS = code`
  function urlScheme(url) {
    let s = '';
    for (const ch of url) if (ch !== '\\t' && ch !== '\\n' && ch !== '\\r') s += ch;
    let a = 0, b = s.length;
    while (a < b && s.charCodeAt(a) <= 32) a++;
    while (b > a && s.charCodeAt(b - 1) <= 32) b--;
    const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(s.slice(a, b));
    return m ? m[1].toLowerCase() : null;
  }
  function isSafeUrl(url) {
    const scheme = urlScheme(url);
    return scheme === null || scheme === 'http' || scheme === 'https' || scheme === 'mailto';
  }
`;

const urlsTemplates = lesson(
  'urls-templates',
  'Dangerous URLs and Safe Templating',
  `
## Escaping is not enough for URLs

Attribute escaping stops data from *breaking out* of an attribute. It does nothing about data that is dangerous while staying *inside* one. This link contains no special characters at all:

~~~html
<a href="javascript:fetch('/api/me').then(...)">My website</a>
~~~

Clicking it runs script in the page's origin. Any place a user-supplied URL lands — \`href\`, \`src\`, \`action\`, \`formaction\` — needs a **scheme check** in addition to escaping.

### Allowlist the scheme

Browsers are forgiving when they parse URLs: they ignore leading spaces and control characters, delete tabs and newlines anywhere, and treat schemes case-insensitively. So \`" JaVa\\tScRiPt:alert(1)"\` is still \`javascript:\`. A blocklist that searches for the string "javascript:" misses these; an **allowlist** of known-good schemes (\`http\`, \`https\`, \`mailto\`, plus scheme-less relative URLs) does not.

### Worked example

~~~js
function urlScheme(url) {
  const s = url.replace(/[\\t\\n\\r]/g, '').trim();          // what the browser does
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(s);
  return m ? m[1].toLowerCase() : null;                      // null = relative URL
}
urlScheme(' JaVa\\tScript:alert(1)') // 'javascript'  -> reject
urlScheme('/profile/7')             // null          -> relative, allow
urlScheme('https://example.com')    // 'https'       -> allow
~~~

Line by line: first normalize the way the browser will (remove tabs/newlines, trim), then read the scheme with an anchored pattern — a scheme is a letter followed by letters, digits, \`+ . -\`, then a colon. Because \`/\` is not a scheme character, \`/a:b\` has no scheme and counts as relative. Lowercasing makes the allowlist comparison case-insensitive.

### Safe templating

The durable fix is structural: a template system that escapes **by default**, so the unsafe path requires an explicit, greppable marker (React's \`dangerouslySetInnerHTML\`, a \`{ __html }\` object). You will build one with a tagged template.

### Common mistakes

- Checking \`url.startsWith('javascript:')\` — defeated by case, spaces, or tabs.
- Escaping a URL and assuming that makes it safe.
- Escape-by-default with an "unescaped" escape hatch that is easy to use by accident.
`,
  [
    quiz({
      slug: 'quiz-escaping-not-enough',
      hints: ['Does `javascript:alert(1)` contain any character that escapeAttr changes?'],
      prompt: 'A profile page renders `<a href="${escapeAttr(user.website)}">`. Is it safe?',
      options: [
        'No — `javascript:alert(1)` contains nothing that escaping changes; the scheme must also be checked',
        'Yes — escaping attribute values prevents XSS',
        'Yes, as long as the attribute is double-quoted, because the escaped value can then never break out of it',
        'No, because escapeAttr breaks valid URLs',
      ],
      answer: 0,
      skills: ['injection-defense'],
      explanation:
        'Escaping keeps the value inside the attribute, but the value itself is executable when it is a `javascript:` URL. URL-bearing attributes need a scheme allowlist on top of escaping.',
    }),
    quiz({
      slug: 'quiz-allowlist',
      hints: ['Think about case, embedded tabs, and schemes you have never heard of.'],
      prompt: 'Why is an allowlist of URL schemes preferred over a blocklist that rejects "javascript:"?',
      options: [
        'Browsers accept many spellings (mixed case, embedded tabs, leading spaces) and other dangerous schemes exist, so a blocklist misses variants',
        'Allowlists are faster to evaluate',
        'Blocklists are not allowed in JavaScript',
        'There is no difference in practice',
      ],
      answer: 0,
      skills: ['injection-defense'],
      explanation:
        'A blocklist has to anticipate every encoding trick and every dangerous scheme (`javascript:`, `vbscript:`, some `data:` uses). An allowlist only has to describe what you want — http, https, mailto, relative — and fails closed on anything new.',
    }),
    quiz({
      slug: 'quiz-scheme-obfuscation',
      difficulty: 2,
      prompt: 'After browser-style normalization, which of these hrefs is NOT a `javascript:` URL?',
      options: ['`/javascript:alert(1)`', '`JAVASCRIPT:alert(1)`', '`  javascript:alert(1)`', '`java\\tscript:alert(1)` (with a real tab character)'],
      answer: 0,
      skills: ['injection-defense'],
      hints: ['Which character can never appear in a scheme?'],
      explanation:
        'Schemes are case-insensitive, leading whitespace is trimmed, and tabs are removed, so the last three all become `javascript:`. `/javascript:alert(1)` starts with a slash, which is not a scheme character, so it is a relative path on the current site.',
    }),
    outputEx({
      slug: 'output-url-protocol',
      prompt: 'The WHATWG `URL` parser (built into Node) normalizes exactly like a browser. Predict exactly what this prints.',
      code: code`
        const inputs = ['JaVaScRiPt:alert(1)', '  https://example.com/a', 'mailto:me@example.com'];
        for (const s of inputs) console.log(new URL(s.trim()).protocol);
        console.log(new URL('/profile', 'https://site.test').href);
      `,
      hints: ['protocol includes the trailing colon and is lowercased.'],
      skills: ['injection-defense'],
      explanation:
        'The parser lowercases schemes, so the mixed-case input reports `javascript:` — the same thing a browser would execute. A relative URL resolved against a base becomes an absolute URL on the base origin, which is why relative links are safe to allow.',
    }),
    cases({
      slug: 'url-scheme',
      title: 'Extract the effective scheme',
      prompt: code`
        Export \`urlScheme(url)\` returning the lowercase scheme a browser would see, or \`null\` for a relative URL.
        Normalize first: remove every tab, newline, and carriage return anywhere, then trim leading/trailing characters with code ≤ 32.
        A scheme is a letter followed by letters, digits, \`+\`, \`.\` or \`-\`, ending at a colon, at the very start.
      `,
      fn: 'urlScheme',
      params: 'url',
      sol: SAFE_URL_FNS.split('function isSafeUrl')[0].replace('function urlScheme', 'export function urlScheme'),
      cases: [
        [['https://example.com'], 'https'],
        [[' JaVaScRiPt:alert(1)'], 'javascript'],
        [['java\tscript:alert(1)'], 'javascript'],
        [['\n\u0001data:text/html,x'], 'data'],
        [['/users/7'], null],
        [['/a:b'], null],
        [['notes.html#top'], null],
        [['mailto:me@example.com'], 'mailto'],
      ],
      hints: ['Remove \\t \\n \\r first, then trim.', 'Anchor the scheme pattern at the start with ^ and require the colon.'],
      why: 'The check is only as good as its agreement with the browser. Normalizing the same way a browser does (delete tabs/newlines, trim control characters) closes the gap attackers exploit with `java\\tscript:`. Anything without a valid scheme prefix resolves relative to the current page.',
      skills: ['injection-defense'],
    }),
    cases({
      slug: 'is-safe-url',
      title: 'Allowlist URL schemes',
      prompt:
        'Export `isSafeUrl(url)` returning true when the URL is relative (no scheme) or its scheme is `http`, `https`, or `mailto`. Normalize exactly like the previous drill (remove tabs/newlines/CRs anywhere, trim chars with code ≤ 32, lowercase the scheme).',
      fn: 'isSafeUrl',
      params: 'url',
      sol: SAFE_URL_FNS.replace('function isSafeUrl', 'export function isSafeUrl'),
      cases: [
        [['https://ok.test'], true],
        [['HTTP://ok.test'], true],
        [['/relative/path'], true],
        [['mailto:a@b.test'], true],
        [[' javascript:alert(1)'], false],
        [['vbscript:x'], false],
        [['data:text/html;base64,PHNjcmlwdD4='], false],
        [['jav\nascript:alert(1)'], false],
      ],
      hints: ['Compute the scheme with the same normalization, then compare against a small set.'],
      why: 'Fail-closed: anything that is not explicitly known-good is rejected, including schemes that do not exist yet. Relative URLs are allowed because they always resolve against your own origin.',
      skills: ['injection-defense', 'crud-validation'],
    }),
    cases({
      slug: 'sanitize-attrs',
      title: 'Sanitize an attribute object',
      prompt: code`
        Export \`sanitizeAttrs(attrs)\` returning a NEW object with:
        - every attribute whose name starts with \`on\` (any case) removed — event handlers never come from data;
        - \`href\`, \`src\`, \`action\` and \`formaction\` removed when their value is not a safe URL (relative, http, https, mailto — normalized as before);
        - everything else copied unchanged, in order.
      `,
      fn: 'sanitizeAttrs',
      params: 'attrs',
      sol: SAFE_URL_FNS + '\n' + code`
        const URL_ATTRS = new Set(['href', 'src', 'action', 'formaction']);
        export function sanitizeAttrs(attrs) {
          const out = {};
          for (const [k, v] of Object.entries(attrs)) {
            if (k.toLowerCase().startsWith('on')) continue;
            if (URL_ATTRS.has(k.toLowerCase()) && !isSafeUrl(String(v))) continue;
            out[k] = v;
          }
          return out;
        }
      `,
      cases: [
        [[{ href: 'javascript:void(0)', class: 'x', onClick: 'go()' }], { class: 'x' }],
        [[{ src: '/img/a.png', alt: 'A', ONLOAD: 'x' }], { src: '/img/a.png', alt: 'A' }],
        [[{ action: 'https://forms.test/submit', formaction: 'data:text/html,x', title: 'on sale' }], { action: 'https://forms.test/submit', title: 'on sale' }],
        [[{}], {}],
      ],
      hints: ['Check the NAME for the on- prefix; values like "on sale" are fine.', 'Only a few attribute names carry URLs.'],
      why: 'This is the attribute half of an HTML sanitizer: event-handler attributes are dropped outright (no data should ever define code), and URL-bearing attributes are kept only when their scheme is allowlisted. Building a new object keeps the caller’s data untouched.',
      skills: ['injection-defense', 'immutability'],
    }),
    drill({
      slug: 'html-tagged-template',
      title: 'An escape-by-default tagged template',
      prompt: code`
        Export a tagged template function \`html(strings, ...values)\` that returns a TRUSTED object \`{ __html: string }\`.
        Each interpolated value is converted as follows:
        - \`null\`, \`undefined\` or \`false\` → \`""\`;
        - an object with a string \`__html\` property (already trusted, e.g. the result of a nested \`html\` call) → inserted raw;
        - an array → each item converted by these same rules, then joined with \`""\`;
        - anything else → \`String(value)\` escaped for attributes (\`& < > " '\`), which is also safe in text.
        Example: tagging the template literal \`<p>\${name}</p>\` with \`html\`, where name is \`"<i>"\`, returns \`{ __html: "<p>&lt;i&gt;</p>" }\`.
      `,
      fn: 'html',
      params: 'strings, ...values',
      sol: code`
        ${ESC_ATTR}
        function convert(v) {
          if (v === null || v === undefined || v === false) return '';
          if (typeof v === 'object' && typeof v.__html === 'string') return v.__html;
          if (Array.isArray(v)) return v.map(convert).join('');
          return escapeAttr(String(v));
        }
        export function html(strings, ...values) {
          let out = strings[0];
          values.forEach((v, i) => { out += convert(v) + strings[i + 1]; });
          return { __html: out };
        }
      `,
      tests: [
        ['escapes interpolations', "const name = '<img src=x onerror=alert(1)>'; assert.equal(mod.html`<p>${name}</p>`.__html, '<p>&lt;img src=x onerror=alert(1)&gt;</p>');"],
        ['escapes quotes in attributes', "const t = '\" autofocus onfocus=\"x'; assert.equal(mod.html`<b title=\"${t}\">x</b>`.__html, '<b title=\"&quot; autofocus onfocus=&quot;x\">x</b>');"],
        ['nested templates are not double-escaped', "const item = (s) => mod.html`<li>${s}</li>`; assert.equal(mod.html`<ul>${['a&b', '<c>'].map(item)}</ul>`.__html, '<ul><li>a&amp;b</li><li>&lt;c&gt;</li></ul>');"],
        ['empty values and numbers', "assert.equal(mod.html`[${null}|${undefined}|${false}|${0}|${'ok'}]`.__html, '[|||0|ok]');"],
        ['a plain object without __html is escaped as text', "assert.equal(mod.html`${{ toString: () => '<x>' }}`.__html, '&lt;x&gt;');"],
      ],
      hints: [
        'strings always has one more element than values; interleave them.',
        'Return an object, not a string — that is what lets nesting work without double escaping.',
        'Check for the trusted __html shape before treating a value as text.',
      ],
      why: 'Escape-by-default flips the failure mode: forgetting to think about a value now produces escaped text, not an injection. Returning a trusted wrapper type is what lets templates nest — the inner result is recognized as markup, while every raw string is still escaped. This is the same idea behind lit-html and React’s `{ __html }`.',
      skills: ['injection-defense', 'html-escaping'],
    }),
    cases({
      slug: 'render-link',
      title: 'Render a user-supplied link',
      prompt:
        'Export `renderLink({ href, text })` returning `<a href="HREF">TEXT</a>`. HREF is the trimmed href escaped for attributes when it is a safe URL (relative/http/https/mailto, normalized as before), otherwise the literal `#`. TEXT is escaped for text content.',
      fn: 'renderLink',
      params: '{ href, text }',
      sol: SAFE_URL_FNS + '\n' + ESC_TEXT + '\n' + ESC_ATTR + '\n' + code`
        export function renderLink({ href, text }) {
          const h = isSafeUrl(href) ? escapeAttr(href.trim()) : '#';
          return '<a href="' + h + '">' + escapeText(text) + '</a>';
        }
      `,
      cases: [
        [[{ href: 'https://ex.test/?a=1&b=2', text: 'Docs' }], '<a href="https://ex.test/?a=1&amp;b=2">Docs</a>'],
        [[{ href: ' JavaScript:alert(1)', text: 'win' }], '<a href="#">win</a>'],
        [[{ href: '/p?q="x"', text: '<Profile>' }], '<a href="/p?q=&quot;x&quot;">&lt;Profile&gt;</a>'],
      ],
      hints: ['Two separate checks: the scheme decides whether to keep the URL, escaping decides how to write it.'],
      why: 'Both defenses are needed together. The scheme allowlist rejects executable URLs; attribute escaping keeps even a legitimate URL with `&` or quotes from breaking the markup. Note `&` in a query string must be written `&amp;` in HTML — the browser decodes it back.',
      skills: ['injection-defense', 'html-escaping'],
    }),
    drill({
      slug: 'render-template-challenge',
      title: 'Challenge: a tiny safe template engine',
      difficulty: 3,
      prompt: code`
        Export \`renderTemplate(tpl, data)\` replacing placeholders in \`tpl\`:
        - \`{{key}}\` → \`String(data[key])\` escaped for attributes (\`& < > " '\`); \`null\`/\`undefined\` values render as \`""\`;
        - \`{{href:key}}\` → the value as a URL: trimmed and attribute-escaped when it is a safe URL (relative/http/https/mailto,
          normalized as in this lesson), otherwise the literal \`#\`;
        - whitespace inside the braces is allowed (\`{{ name }}\`); keys are letters, digits and underscores;
        - if a key is not present in \`data\` (\`!(key in data)\`), throw an \`Error\` whose message includes the key.
        Text outside placeholders is copied unchanged (it is the trusted template).
      `,
      fn: 'renderTemplate',
      params: 'tpl, data',
      sol: SAFE_URL_FNS + '\n' + ESC_ATTR + '\n' + code`
        export function renderTemplate(tpl, data) {
          return tpl.replace(/\\{\\{\\s*(href:)?([A-Za-z0-9_]+)\\s*\\}\\}/g, (m, isHref, key) => {
            if (!(key in data)) throw new Error('missing key: ' + key);
            const v = data[key];
            const s = v === null || v === undefined ? '' : String(v);
            if (isHref) return isSafeUrl(s) ? escapeAttr(s.trim()) : '#';
            return escapeAttr(s);
          });
        }
      `,
      tests: [
        ['escapes values', "assert.equal(mod.renderTemplate('<p>Hi {{name}}</p>', { name: '<b>Ann</b>' }), '<p>Hi &lt;b&gt;Ann&lt;/b&gt;</p>');"],
        ['href placeholders allowlist schemes', "const tpl = '<a href=\"{{href:site}}\">{{ label }}</a>'; assert.equal(mod.renderTemplate(tpl, { site: 'javascript:alert(1)', label: 'x' }), '<a href=\"#\">x</a>'); assert.equal(mod.renderTemplate(tpl, { site: ' https://a.test/?x=1&y=2 ', label: 'A \"q\"' }), '<a href=\"https://a.test/?x=1&amp;y=2\">A &quot;q&quot;</a>');"],
        ['null renders empty, numbers stringify', "assert.equal(mod.renderTemplate('{{a}}|{{ b }}|{{c}}', { a: null, b: 0, c: undefined }), '|0|');"],
        ['missing key throws', "assert.throws(() => mod.renderTemplate('{{nope}}', {}), /nope/);"],
        ['text outside placeholders is untouched', "assert.equal(mod.renderTemplate('<i>{x}</i> & {{ok}}', { ok: 'y' }), '<i>{x}</i> & y');"],
        ['obfuscated javascript scheme is rejected', "assert.equal(mod.renderTemplate('{{href:u}}', { u: 'JaVa\\tScRiPt:x' }), '#');"],
      ],
      hints: [
        'One global regex replace with a callback; capture the optional "href:" prefix and the key.',
        'Throw inside the callback when the key is missing.',
        'Reuse urlScheme/isSafeUrl from the earlier drills for href placeholders.',
      ],
      why: 'A template engine is the right place to enforce safety because every value flows through it. Here the default (`{{key}}`) is escaped, URL slots get an extra scheme check, and missing data fails loudly rather than rendering "undefined". Throwing on missing keys catches template/data drift in tests instead of in production.',
      skills: ['injection-defense', 'html-escaping'],
    }),
    cases({
      slug: 'render-comment-card',
      title: 'Render a comment card',
      prompt: code`
        A comment widget renders user-generated content. Export \`renderCommentCard({ author, body, website })\` returning
        \`<article class="comment"><h3>AUTHOR</h3><p>BODY</p></article>\` where:
        - AUTHOR is the author escaped for text; if \`website\` is a non-empty safe URL (relative/http/https/mailto), AUTHOR is instead
          \`<a href="URL">author</a>\` with the trimmed URL attribute-escaped. An unsafe or missing website just shows the plain name.
        - BODY is the body escaped for text, then each \`\\n\` replaced with \`<br>\`.
      `,
      fn: 'renderCommentCard',
      params: '{ author, body, website }',
      sol: SAFE_URL_FNS + '\n' + ESC_TEXT + '\n' + ESC_ATTR + '\n' + code`
        export function renderCommentCard({ author, body, website }) {
          const name = escapeText(author);
          const who = website && website.trim() && isSafeUrl(website)
            ? '<a href="' + escapeAttr(website.trim()) + '">' + name + '</a>'
            : name;
          const text = escapeText(body).split('\\n').join('<br>');
          return '<article class="comment"><h3>' + who + '</h3><p>' + text + '</p></article>';
        }
      `,
      cases: [
        [[{ author: 'Ann', body: 'Great post!', website: 'https://ann.test' }], '<article class="comment"><h3><a href="https://ann.test">Ann</a></h3><p>Great post!</p></article>'],
        [[{ author: '<script>', body: 'line 1\n<b>line 2</b>', website: 'javascript:alert(1)' }], '<article class="comment"><h3>&lt;script&gt;</h3><p>line 1<br>&lt;b&gt;line 2&lt;/b&gt;</p></article>'],
        [[{ author: 'Bo & Co', body: '', website: '' }], '<article class="comment"><h3>Bo &amp; Co</h3><p></p></article>'],
      ],
      hints: ['Escape the body first, THEN insert <br> — the other order would escape your own tags.', 'Decide link vs plain name with isSafeUrl.'],
      why: 'Every user-controlled field has a different context: the author is text (or link text), the website is a URL attribute needing a scheme check, and the body is text whose newlines become markup only after escaping. Doing the trusted transformation (newline → `<br>`) after escaping is the same ordering principle as the highlighter.',
      skills: ['injection-defense', 'html-escaping'],
      reviewOf: ref('urls-templates', 'render-template-challenge'),
    }),
  ]
);

export default module_('escaping', 'Escaping and Safe Rendering', [textAttr, urlsTemplates]);
