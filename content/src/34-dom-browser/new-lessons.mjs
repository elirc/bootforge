// Lessons absorbed from web-a11y-html (archived in wave 15): keyboard and focus, and escaping by context.
import { lesson, quiz, outputEx, spotEx, stepsEx, fnEx, code } from '../_lib.mjs';
import { KEYBOARD, ESCAPING } from './_real.mjs';

export const keyboardFocus = lesson('keyboard-focus', 'Keyboard and Focus', `
## Everything a mouse can do, a keyboard must do

Many people never touch a mouse: screen reader users, people with tremors, power users. They move with **Tab** and **Shift+Tab**, press buttons with **Enter** or **Space**, and use arrow keys inside composite widgets. The DOM gives you most of this for free if you use the right elements.

- \`<button>\`, \`<a href>\`, \`<input>\`, \`<select>\` and \`<textarea>\` are **focusable** and in the Tab order. A button fires \`click\` for Enter and Space; a link fires it for Enter.
- A \`<div>\` with a click listener is none of those things. It needs \`role="button"\`, \`tabindex="0"\` and a \`keydown\` handler to catch up, and it still misses details like \`disabled\`.
- \`tabindex="0"\` puts an element in the natural Tab order; \`tabindex="-1"\` makes it focusable from script only (\`el.focus()\`); a **positive** tabindex jumps the queue and breaks the order for everyone, so never use one.

### Worked example: a roving tabindex

A toolbar with ten buttons should be **one** Tab stop. Inside it, arrow keys move.

\`\`\`js
toolbar.addEventListener('keydown', (event) => {
  const i = buttons.indexOf(document.activeElement);       // 1
  const next = { ArrowRight: (i + 1) % buttons.length,      // 2
                 ArrowLeft: (i - 1 + buttons.length) % buttons.length }[event.key];
  if (next === undefined) return;                           // 3
  event.preventDefault();
  buttons.forEach((b, j) => { b.tabIndex = j === next ? 0 : -1; }); // 4
  buttons[next].focus();                                    // 5
});
\`\`\`

1. Find which button has focus now.
2. Work out the target index for the keys we handle, wrapping at both ends.
3. Any other key falls through untouched, so typing and shortcuts still work.
4. Exactly one button keeps \`tabindex="0"\`: that is the slot Tab returns to.
5. Move focus. The user hears the new button's name.

### Focus is state you manage

When content appears (a dialog, a new route), move focus into it; when it goes away, put focus back where the user came from. Otherwise keyboard users are left on \`<body>\` with no idea where they are.

### Common mistakes

- Clickable \`<div>\`s and \`<span>\`s instead of buttons.
- \`outline: none\` with no replacement focus style.
- \`tabindex="5"\`: positive values reorder the whole page.
- Opening a dialog without moving focus into it, or closing it without returning focus.
`, [
  quiz({
    slug: 'quiz-positive-tabindex', tier: 'core',
    prompt: 'A designer wants the "Buy" button to be reached first, so a developer adds `tabindex="1"` to it. What happens to keyboard users?',
    options: [
      'Buy is reached first; Tab then follows document order for the rest of the page',
      'Nothing changes, because browsers ignore tabindex on buttons',
      'Buy becomes unreachable until every tabindex="0" element is visited',
      'Buy is focused when the page loads, like the autofocus attribute',
    ],
    answer: 0,
    hints: ['Positive tabindex values are visited before every element with 0 or no tabindex.'],
    explanation: 'Positive tabindex values are visited first, in numeric order, before the whole natural order. One positive value already makes the Tab sequence differ from the visual order, and every later "fix" adds another number. Put the element earlier in the markup instead, and keep tabindex to `0` and `-1`.',
    skills: ['dom-events'],
  }),
  spotEx({
    slug: 'spot-div-button', title: 'The button nobody can press',
    prompt: 'Keyboard users report they can Tab to "Save" but pressing Enter or Space does nothing. Mouse users are fine. Which line is the bug?',
    code: code`
      const save = document.createElement('div');
      save.className = 'btn';
      save.textContent = 'Save';
      save.tabIndex = 0;
      save.setAttribute('role', 'button');
      save.addEventListener('click', submit);
      toolbar.append(save);
    `,
    bugLines: [1],
    hints: ['Which element gives you Enter and Space for free?'],
    explanation: 'A `<div>` with `role="button"` and `tabindex="0"` is announced as a button and can be focused, but the browser only synthesizes `click` from Enter and Space on real buttons. Creating a `<button type="button">` on line 1 fixes the keyboard behaviour (and lets you drop lines 4 and 5); patching it with a `keydown` handler is the fallback when you truly cannot change the element.',
    skills: ['dom-events'],
  }),
  stepsEx({
    slug: 'worked-dialog-focus', title: 'Where focus goes around a dialog', tier: 'core',
    prompt: 'A "Delete project?" dialog opens from a Delete button. Walk through where focus should be at each moment.',
    steps: [
      { text: 'The user tabs to **Delete** and presses Enter. The dialog becomes visible.',
        question: 'Where should focus go when the dialog opens?', options: ['Into the dialog, on its first control', 'It should stay on the Delete button behind it', 'On the page body, so nothing is pre-selected'], answer: 0 },
      { text: 'Focus moves into the dialog, usually to the least destructive control ("Cancel") or the dialog heading. Screen readers announce the dialog by its accessible name (from `aria-labelledby`).',
        question: 'The user presses Escape. What should happen?', options: ['Nothing until they click a button in it', 'The dialog closes, like pressing Cancel', 'The project is deleted, like pressing OK'], answer: 1 },
      { text: 'Escape is the standard "get me out" key and means Cancel.',
        question: 'After it closes, where should focus land?', options: ['On the first link at the top of the page', 'Back on the Delete button that opened it', 'On the page body, ready for the next Tab'], answer: 1 },
      { text: 'Returning focus to the opener puts the user back where they were. The native `<dialog>` with `showModal()` does all three steps (and traps Tab inside) for you.' },
    ],
    hints: ['Think about what a keyboard user can reach at each moment.'],
    explanation: 'Open: focus in. Escape: close. Close: focus back to the opener. Without those three, a keyboard user is either stuck behind the dialog or dropped at the top of the page.',
    skills: ['dom-events'],
  }),
  ...KEYBOARD,
]);

const ESCAPE_HTML = code`
  export function escapeHtml(value) {
    return String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }
`;

export const escapingContexts = lesson('escaping-contexts', 'Escaping by Context', `
## The same string is dangerous in different ways

User data ends up in several **contexts**, and each has its own rule:

| Context | Example | Rule |
|---|---|---|
| Element text | \`<p>NAME</p>\` | Use \`textContent\`, or escape \`& < >\` when building HTML on a server |
| Quoted attribute | \`<input value="NAME">\` | Use \`setAttribute\`/properties, or escape \`& < > " '\` and always quote |
| URL attribute | \`<a href="URL">\` | Parse with \`new URL\` and **allowlist** \`http:\`/\`https:\`; escaping does not help |
| Inline script, \`on…\` attribute, \`style\` | \`onclick="…"\` | Do not put user data there at all |

In the browser the DOM APIs do the first two for you: \`textContent\`, \`setAttribute\` and properties like \`input.value\` never parse markup. Server-side templates (and string-built HTML anywhere) need an escape function.

### Worked example: why escaping is not enough for href

\`\`\`js
const website = 'javascript:alert(document.cookie)';
a.href = escapeHtml(website);          // nothing to escape: still a script link
const url = new URL('  JavaScript:alert(1)');
url.protocol;                          // 'javascript:' (trimmed and lowercased)
\`\`\`

1. \`escapeHtml\` only changes \`& < > " '\`. The dangerous part, the scheme, has none of them.
2. \`new URL\` parses the way the browser does: it strips leading spaces, removes tabs and newlines, and lowercases the scheme. A \`startsWith('javascript:')\` check misses all three tricks; an allowlist on \`url.protocol\` does not.

### Escape order and defence in depth

When you escape by hand, replace \`&\` **first**; otherwise the \`&\` in \`&lt;\` gets escaped again into \`&amp;lt;\`. And assume one check will someday be missed: a **Content-Security-Policy** such as \`script-src 'self'\` makes the browser refuse inline scripts and \`javascript:\` URLs, so a slipped injection does not run.

### Common mistakes

- Escaping a URL and calling it safe.
- Unquoted attributes: \`<input value=NAME>\` breaks at the first space.
- Escaping twice (\`&amp;lt;\` on screen) because data was escaped on input and again on output. Store raw data; escape at output.
`, [
  quiz({
    slug: 'quiz-escaping-not-enough', tier: 'core',
    prompt: 'A profile page renders `<a href="${escapeHtml(user.website)}">`. Which `website` value still runs script when clicked?',
    options: ['`"><script>alert(document.cookie)</script>`', '`javascript:alert(document.cookie)`', '`https://example.com/?q=<b>`', '`" onmouseover="alert(document.cookie)`'],
    answer: 1,
    hints: ['Which value contains none of the characters escapeHtml changes?'],
    explanation: 'The three other values all rely on `<`, `>` or `"`, which escaping neutralizes. `javascript:alert(…)` contains none of them, so it reaches the `href` intact and runs when followed. URLs need a scheme allowlist on top of escaping.',
    skills: ['injection-defense'],
  }),
  outputEx({
    slug: 'output-url-protocol',
    prompt: 'Node\'s `URL` is the same WHATWG parser browsers use. Predict the output.',
    code: code`
      const inputs = ['  JaVaScRiPt:alert(1)', 'java\\tscript:alert(1)', 'https://ok.example/a b', '/relative/path'];
      for (const value of inputs) {
        try {
          const url = new URL(value);
          console.log(url.protocol, url.href);
        } catch {
          console.log('invalid', JSON.stringify(value));
        }
      }
    `,
    hints: ['The parser trims leading spaces and removes tabs before reading the scheme.', 'A path with no base URL is not an absolute URL.'],
    explanation: 'The parser strips leading and trailing spaces and removes ASCII tabs and newlines anywhere, then lowercases the scheme, so both obfuscated inputs come out as `javascript:`. A space in a path is percent-encoded. A relative path without a base throws, which is why `new URL(value)` inside `try` doubles as an "is this an absolute URL?" check.',
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'escape-html', title: 'Escape text for an HTML template',
    prompt: 'Server-rendered pages have no `textContent`. Export `escapeHtml(value)`: convert `value` to a string and replace `&`, `<`, `>`, `"` and `\'` with `&amp;`, `&lt;`, `&gt;`, `&quot;` and `&#39;`. The result must be safe inside element text **and** inside a quoted attribute, and must not double-escape.',
    fn: 'escapeHtml',
    starter: 'export function escapeHtml(value) {\n  // your code here\n}\n',
    solution: ESCAPE_HTML,
    cases: [
      { args: ['<script>alert("x")</script>'], expect: '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;' },
      { args: ['Tom & Jerry <3'], expect: 'Tom &amp; Jerry &lt;3' },
      { args: ['&lt;'], expect: '&amp;lt;' },
      { args: ["it's \"quoted\""], expect: 'it&#39;s &quot;quoted&quot;' },
      { args: [42], expect: '42' },
      { args: ['plain text'], expect: 'plain text' },
    ],
    hints: ['Replace `&` first, or the `&` in `&lt;` gets escaped again.', '`replaceAll` with five calls in the right order is enough.'],
    explanation: 'Escaping `&` first is what keeps the function from double-escaping its own output. Covering both quote characters makes the same function safe for attribute values in either quote style. Note the third case: text that merely looks like an entity is user data too, so it is escaped and the user sees exactly what they typed.',
    skills: ['injection-defense'],
  }),
  spotEx({
    slug: 'spot-scheme-blocklist', title: 'A link check that lets scripts through',
    prompt: 'Security reports that `website = "  javascript:alert(1)"` (two leading spaces) still produces a working script link. Which line is the bug?',
    code: code`
      export function profileLink(user) {
        const a = document.createElement('a');
        a.textContent = user.name;
        if (!user.website.startsWith('javascript:')) a.href = user.website;
        return a;
      }
    `,
    bugLines: [4],
    hints: ['The browser trims spaces and lowercases the scheme before using it. Does this check?'],
    explanation: 'Line 4 is a blocklist on the raw string: leading spaces, upper case (`JavaScript:`), embedded tabs and other schemes (`data:`, `vbscript:`) all get past it, and the browser normalizes them back into a working URL. Parse with `new URL(user.website)` inside `try` and allow only `http:` and `https:`.',
    skills: ['injection-defense'],
  }),
  quiz({
    slug: 'quiz-csp-role',
    prompt: 'A team already escapes all output. Why add a `Content-Security-Policy: script-src \'self\'` header as well?',
    options: [
      'It replaces escaping, so templates can skip it',
      'It stops inline script from running if escaping is missed',
      'It encrypts cookies so scripts cannot read them',
      'It makes the browser escape any HTML it receives',
    ],
    answer: 1,
    hints: ['Defence in depth: what happens on the day one template forgets to escape?'],
    explanation: 'CSP is a second layer. With `script-src \'self\'`, the browser refuses to run inline `<script>` blocks, `on…` attributes and `javascript:` URLs, so a missed escape becomes a broken page instead of stolen sessions. It does not escape anything, does not replace output encoding, and has nothing to do with cookie encryption (that is `HttpOnly` and `Secure`).',
    skills: ['injection-defense'],
  }),
  ...ESCAPING,
]);
