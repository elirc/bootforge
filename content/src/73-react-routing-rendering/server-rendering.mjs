import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { t, ref, S, has, realThing, ESCAPE_SRC, ATTRS_SRC, RENDER_SRC, EMBED_SRC, H_SRC } from './_local.mjs';

const M = 'server-rendering';

const ELEMENT_NOTE = '*(Element convention, the same as in **React Fundamentals**: an element is a plain object `{ type, props, children }`. `type` is a tag name or a component function, `props` is an object, `children` is an array of elements and strings. This is a simplified model of React elements, not React itself.)*';

// ---------- Lesson 1: rendering a tree to HTML ----------

const RENDER_PAGE_SOLUTION = `${ESCAPE_SRC}
${ATTRS_SRC}
${RENDER_SRC}
${EMBED_SRC}
export function renderPage({ title, matches, components, data }) {
  let outlet = null;
  for (let i = matches.length - 1; i >= 0; i--) {
    const id = matches[i].id;
    outlet = components[id]({ data: data[id], params: matches[i].params, outlet });
  }
  return '<!doctype html><html><head><title>' + escapeHtml(title) + '</title></head><body>'
    + '<div id="root">' + renderToHtml(outlet) + '</div>'
    + '<script>window.__DATA__ = ' + embedState(data) + '</script>'
    + '</body></html>';
}
`;

const rendering = lesson('render-to-html', 'Rendering a Tree to HTML', `
## The same components, a different output

In the browser, React turns an element tree into DOM nodes. On a server there is no DOM, but the same tree can be turned into a **string of HTML** and sent as the response. The user sees content as soon as the HTML arrives, before any JavaScript has been downloaded, and crawlers see real text. That is **server-side rendering (SSR)**. *When* to choose it is a design decision owned by **Architecture Decisions & Boundaries** (lesson "Rendering and client data architecture"); this lesson shows what it mechanically does.

${ELEMENT_NOTE}

Rendering to a string is a recursion over the tree:

| node | output |
|---|---|
| string or number | the text, **escaped** |
| \`null\`, \`undefined\`, \`true\`, \`false\` | nothing |
| array | each item, concatenated |
| \`type\` is a function (a component) | call it with its props and render what it returns |
| \`type\` is a tag name | \`<tag attrs>\` + children + \`</tag>\` (void tags such as \`<br>\` have no closing tag) |

### Worked example

~~~js
const Badge = ({ label }) => h('span', { className: 'badge' }, label);
renderToHtml(h('p', null, 'Hi ', h(Badge, { label: '<new>' })));
// p is a tag            -> '<p>' + children + '</p>'
// 'Hi ' is text         -> 'Hi '
// Badge is a function   -> call it: span element with children ['<new>']
// span attrs            -> className becomes class="badge"
// '<new>' is text       -> escaped to '&lt;new&gt;'
// result: '<p>Hi <span class="badge">&lt;new&gt;</span></p>'
~~~

Line by line: tags produce markup directly, components are **called** to get more elements, and every piece of text goes through the escaper. Event handlers (\`onClick\`) produce no output at all: a string cannot hold a function. They are attached later, in the browser, which is the subject of the next lesson.

### Escaping is not optional

Text and attribute values come from data, and data comes from users. Escaping \`&\`, \`<\`, \`>\`, \`"\` and \`'\` is what stops a comment containing \`<script>\` from becoming a script. **Web Security & Auth Fundamentals** owns cross-site scripting, and **Semantic HTML, Forms & Accessibility** (lesson "Escaping Text and Attributes") owns the escaping functions themselves. This renderer applies them at three points: text is escaped, attribute **values** are escaped, and attribute **names**, which cannot be escaped because they are written bare, are checked against a pattern and dropped when they do not look like a name. One thing stays unchecked in this model: the tag name (\`type\`) is written as given, so it must come from your code, never from data.

SSR adds one more injection point. The data the page was rendered from is also embedded in the HTML as JSON inside a \`<script>\` element, so the browser can start from the same data. \`JSON.stringify\` does **not** escape \`<\`, so a string containing \`</script>\` ends the script element early and the rest is parsed as HTML. Replacing every \`<\` in the JSON with the escape \`\\u003c\` keeps the JSON equal and the HTML safe.

${realThing('React\'s server APIs: `renderToString` (one string) and the streaming `renderToPipeableStream` / `renderToReadableStream`. Frameworks such as Next.js and React Router call them for you, and embed the loader data in the HTML for the client. **Web Concepts Interview Drill** has a one-exercise version of the tree-to-string recursion; here it is built up from its parts.')}

### Common mistakes

- Escaping text but not attribute values (or the other way round).
- Spreading an object from user data into props, so attacker-chosen **names** become attributes.
- Rendering \`false\` or \`null\` as the words "false" / "null". Conditionals like \`cond && element\` rely on them rendering nothing.
- Emitting \`onClick="..."\` attributes. Handlers are not serialised.
- Embedding state with plain \`JSON.stringify\`.
`, [
  quiz({
    slug: 'quiz-why-ssr',
    prompt: 'What does the browser receive from a server-rendered page that it does not receive from a purely client-rendered one?',
    options: ['HTML that already contains the content', 'JavaScript that runs faster', 'A DOM tree instead of text', 'Event handlers that are already attached'],
    answer: 0,
    hints: ['Think about what is visible before any script runs.'],
    explanation: 'SSR sends the content as HTML, so it can be painted (and read by crawlers) before the JavaScript loads. The response is still text, not a DOM, and handlers are attached only later during hydration.',
  }),
  outputEx({
    slug: 'output-falsy-children',
    title: 'What renders as nothing?',
    prompt: 'This tiny renderer handles text and arrays only. What does it print?',
    code: code`
      const render = (node) => {
        if (node === null || node === undefined || typeof node === 'boolean') return '';
        if (Array.isArray(node)) return node.map(render).join('');
        return String(node);
      };
      const count = 0;
      console.log(render(['a', false, null, 'b', undefined, true]));
      console.log(render(['Items: ', count, count && ' (some)']));
    `,
    hints: ['Booleans and nullish values render nothing; numbers do render.', '`0 && x` evaluates to `0`.'],
    explanation: 'Booleans, `null` and `undefined` are skipped, which is what makes `cond && element` work. The number `0` is **not** skipped, so the second line is `Items: 00`: the count itself, then a stray `0` from `count && " (some)"`. That stray zero is the classic reason to write `count > 0 && ...`.',
  }),
  codeEx({
    slug: 'server-attrs',
    title: 'What a server render does with props',
    prompt: `Escaping attribute values is taught in **Semantic HTML, Forms & Accessibility** (lesson "Escaping Text and Attributes"), and \`escapeHtml\` is given. This exercise adds what a **server render of component props** needs on top: props are not a fixed list, so their **names** are data too, and some props must never reach the HTML.

Export \`serverAttrs(props)\`. Return the attribute string for an opening tag (with a leading space before each attribute, \`''\` for none), in property order:

- skip any prop whose **name** is not a safe attribute name: it must match \`/^[A-Za-z_:][-A-Za-z0-9_:.]*$/\` (so a name containing a space, \`=\`, \`>\` or a quote is dropped);
- skip event handlers: any prop named \`on\` + uppercase letter (\`onClick\`, \`onSubmit\`);
- skip props whose value is \`false\`, \`null\` or \`undefined\`;
- a value of \`true\` renders the bare name (\` disabled\`);
- \`className\` renders as \`class\`, \`htmlFor\` as \`for\`;
- every other value is converted to a string, escaped, and wrapped in double quotes.

The starter gives you \`escapeHtml\`.`,
    starter: `${ESCAPE_SRC}
export function serverAttrs(props) {
  // your code here
}
`,
    solution: `${ESCAPE_SRC}
export function serverAttrs(props) {
  let out = '';
  for (const [name, value] of Object.entries(props)) {
    if (!/^[A-Za-z_:][-A-Za-z0-9_:.]*$/.test(name)) continue;
    if (/^on[A-Z]/.test(name) || value === false || value === null || value === undefined) continue;
    const attr = name === 'className' ? 'class' : name === 'htmlFor' ? 'for' : name;
    out += value === true ? ' ' + attr : ' ' + attr + '="' + escapeHtml(value) + '"';
  }
  return out;
}
`,
    tests: [
      t('plain attributes in order', `${has('serverAttrs')} assert.equal(mod.serverAttrs({ id: 'main', title: 'Home' }), ' id="main" title="Home"'); assert.equal(mod.serverAttrs({}), '');`),
      t('className and htmlFor', `${has('serverAttrs')} assert.equal(mod.serverAttrs({ className: 'btn primary', htmlFor: 'email' }), ' class="btn primary" for="email"');`),
      t('booleans and nullish', `${has('serverAttrs')} assert.equal(mod.serverAttrs({ disabled: true, hidden: false, title: null, lang: undefined, value: 0 }), ' disabled value="0"');`),
      t('handlers are not serialised', `${has('serverAttrs')} assert.equal(mod.serverAttrs({ onClick: () => {}, onSubmit: () => {}, id: 'x' }), ' id="x"'); assert.equal(mod.serverAttrs({ online: 'yes', once: true }), ' online="yes" once');`),
      t('unsafe attribute names are dropped', `${has('serverAttrs')} assert.equal(mod.serverAttrs({ 'x onmouseover=alert(1) y': 'v', id: 'ok' }), ' id="ok"'); assert.equal(mod.serverAttrs({ 'a"b': '1', 'c>d': '2', 'e=f': '3', '': '4', '1st': '5' }), ''); assert.equal(mod.serverAttrs({ 'data-id': '7', 'aria-label': 'Close', 'xlink:href': '#a' }), ' data-id="7" aria-label="Close" xlink:href="#a"');`),
      t('values are escaped', `${has('serverAttrs')} assert.equal(mod.serverAttrs({ title: 'a "quoted" <b> & more' }), ' title="a &quot;quoted&quot; &lt;b&gt; &amp; more"'); assert.equal(mod.serverAttrs({ value: '"><script>x</script>' }), ' value="&quot;&gt;&lt;script&gt;x&lt;/script&gt;"');`),
    ],
    hints: ['Loop over `Object.entries(props)` and build the string piece by piece.', 'Test the name against the given pattern before anything else, and `continue` when it does not match.', 'The handler test is "starts with `on` followed by an uppercase letter": `online` and `once` are ordinary attributes.', 'Only `true` renders a bare name. `0` and `""` are real values and must be rendered.'],
    explanation: 'Attributes are the second place (after text) where data enters the markup, so every value is escaped; an unescaped double quote would let a value close the attribute and add its own. The **name** is written without quotes, so escaping cannot protect it: a prop object spread from user-controlled data with a key like `x onmouseover=alert(1) y` would add a live handler attribute. Names are therefore checked against an allow-list pattern and dropped when they fail. Handlers are skipped because functions cannot be written into HTML, and `false`/nullish props are how components switch an attribute off.',
    skills: ['injection-defense', 'react-rendering'],
  }),
  codeEx({
    slug: 'render-to-html',
    title: 'Render the tree',
    prompt: `Export \`renderToHtml(node)\`: the recursion from the lesson table.

- strings and numbers → escaped text; \`null\`, \`undefined\`, booleans → \`''\`; arrays → each item rendered and joined;
- an element whose \`type\` is a **function** → render the result of \`type({ ...props, children })\`;
- an element whose \`type\` is a string → \`<type\` + \`serverAttrs(props)\` + \`>\` + rendered children + \`</type>\`;
- void tags (\`br\`, \`hr\`, \`img\`, \`input\`, \`meta\`, \`link\`) → the opening tag only.

The starter gives you \`escapeHtml\`, \`serverAttrs\` and the element factory \`h\`.

${ELEMENT_NOTE}`,
    starter: `${ESCAPE_SRC}
${ATTRS_SRC}
export ${H_SRC}

export function renderToHtml(node) {
  // your code here
}
`,
    solution: `${ESCAPE_SRC}
${ATTRS_SRC}
export ${H_SRC}

const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link']);
export function renderToHtml(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return escapeHtml(node);
  if (Array.isArray(node)) return node.map(renderToHtml).join('');
  if (typeof node.type === 'function') return renderToHtml(node.type({ ...node.props, children: node.children }));
  const open = '<' + node.type + serverAttrs(node.props) + '>';
  return VOID.has(node.type) ? open : open + renderToHtml(node.children) + '</' + node.type + '>';
}
`,
    tests: [
      t('text is escaped, empty values vanish', `${has('renderToHtml')} assert.equal(mod.renderToHtml('a < b & c'), 'a &lt; b &amp; c'); assert.equal(mod.renderToHtml(7), '7'); assert.equal(mod.renderToHtml([null, undefined, true, false, 0]), '0');`),
      t('tags, attributes, nested children', `${has('renderToHtml')} const { h } = mod; assert.equal(mod.renderToHtml(h('ul', { className: 'list' }, h('li', null, 'one'), h('li', null, 'two'))), '<ul class="list"><li>one</li><li>two</li></ul>'); assert.equal(mod.renderToHtml(h('div', null)), '<div></div>');`),
      t('void tags', `${has('renderToHtml')} const { h } = mod; assert.equal(mod.renderToHtml(h('p', null, 'a', h('br', null), 'b')), '<p>a<br>b</p>'); assert.equal(mod.renderToHtml(h('input', { name: 'q', disabled: true })), '<input name="q" disabled>');`),
      t('components are called with props and children', `${has('renderToHtml')} const { h } = mod; const Card = ({ title, children }) => h('section', null, h('h2', null, title), children); assert.equal(mod.renderToHtml(h(Card, { title: 'T&C' }, h('p', null, 'body'), 'tail')), '<section><h2>T&amp;C</h2><p>body</p>tail</section>');`),
      t('components may return null, arrays or other components', `${has('renderToHtml')} const { h } = mod; const Nothing = () => null; const Pair = () => [h('i', null, 'a'), h('b', null, 'b')]; const Outer = () => h(Pair, null); assert.equal(mod.renderToHtml(h('div', null, h(Nothing, null), h(Outer, null))), '<div><i>a</i><b>b</b></div>');`),
      t('handlers leave no trace, hostile text stays text', `${has('renderToHtml')} const { h } = mod; assert.equal(mod.renderToHtml(h('button', { onClick: () => {}, type: 'button' }, '<script>alert(1)</script>')), '<button type="button">&lt;script&gt;alert(1)&lt;/script&gt;</button>');`),
    ],
    hints: ['Handle the non-element cases first: nullish/boolean, text, array.', 'For a function `type`, call it with the props plus `children` and render whatever comes back (recursively).', 'For a tag, `node.children` is an array, and your array branch already knows how to render that.'],
    explanation: 'The function is a direct translation of the table: each kind of node has one line. Components are not rendered themselves; they are called, and their result is rendered, which is why a component can return `null`, an array or another component. The element tree is the same one the browser would use, so the server and the client produce the same structure from the same data.',
    skills: ['react-rendering', 'recursion'],
  }),
  spotEx({
    slug: 'spot-unescaped-attr',
    title: 'A profile title breaks the page',
    prompt: 'A user sets their display name to `"><img src=x onerror=alert(1)>`. The server-rendered profile page then shows a broken image and runs the script. Text content on the page is fine. Click the faulty line.',
    code: code`
      function serverAttrs(props) {
        let out = '';
        for (const [name, value] of Object.entries(props)) {
          if (value === false || value == null) continue;
          out += value === true ? ' ' + name : ' ' + name + '="' + value + '"';
        }
        return out;
      }
    `,
    bugLines: [5],
    hints: ['Where does the value enter the markup?', 'What does a `"` inside the value do to the attribute?'],
    explanation: 'Line 5 writes the raw value between the quotes. A `"` in the value closes the attribute, and the rest is parsed as new markup. The value must go through `escapeHtml` so `"` becomes `&quot;` and `<` becomes `&lt;`.',
    skills: ['debugging', 'injection-defense'],
  }),
  outputEx({
    slug: 'output-script-breakout',
    title: 'JSON inside a script element',
    prompt: 'The page embeds its data in a `<script>` element. What does this print?',
    code: code`
      const data = { bio: '</script><script>alert(1)</script>' };
      const plain = JSON.stringify(data);
      const safe = plain.replace(/</g, '\\\\u003c');
      console.log(plain.includes('</script>'), safe.includes('<'));
      console.log(JSON.parse(safe).bio === data.bio);
    `,
    hints: ['`JSON.stringify` escapes quotes and backslashes, not angle brackets.', 'Inside a JSON string, `\\u003c` is an escape for `<`.'],
    explanation: 'Plain `JSON.stringify` output still contains `</script>`, which would end the script element in the middle of the data. After replacing each `<` with the JSON escape `\\u003c`, no `<` is left for the HTML parser to react to, and parsing the JSON gives back exactly the original string.',
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'embed-state',
    title: 'Embed loader data safely',
    prompt: 'Export `embedState(data)`. Return the JSON text for `data` in a form that is safe inside a `<script>` element: every `<` character must be replaced by the six characters `\\u003c`. `JSON.parse` of the result must give back a value equal to `data`.',
    fn: 'embedState',
    starter: S('embedState(data)'),
    solution: "export function embedState(data) {\n  return JSON.stringify(data).replace(/</g, '\\\\u003c');\n}",
    cases: [
      { args: [{ user: 'ana', n: 2 }], expect: '{"user":"ana","n":2}' },
      { args: [{ bio: '</script><script>alert(1)</script>' }], expect: '{"bio":"\\u003c/script>\\u003cscript>alert(1)\\u003c/script>"}' },
      { args: [['a<b', '<!--']], expect: '["a\\u003cb","\\u003c!--"]' },
      { args: [{ '<k>': 1 }], expect: '{"\\u003ck>":1}' },
      { args: [null], expect: 'null' },
    ],
    hints: ['Stringify first, then replace on the resulting text.', 'Use a global regular expression (`/</g`) so every occurrence is replaced.', 'The replacement is a backslash followed by `u003c`; in a JS string literal the backslash itself must be escaped.'],
    explanation: 'The replacement happens on the JSON text, so it covers keys as well as values. `\\u003c` is a valid JSON string escape for `<`, which means the data is unchanged after parsing while the HTML parser never sees a `<` inside the script. Real frameworks apply the same idea (and escape a few more characters).',
    skills: ['injection-defense'],
    reviewOf: ref(M, 'render-to-html', 'render-page'),
  }),
  parsonsEx({
    slug: 'parsons-render',
    title: 'Arrange the server render of a chain',
    prompt: 'Arrange `renderApp(matches, components, data)`: compose the matched chain inside-out, then render the root element to HTML.',
    lines: [
      'function renderApp(matches, components, data) {',
      '  let outlet = null;',
      '  for (let i = matches.length - 1; i >= 0; i--) {',
      '    outlet = components[matches[i].id]({ data: data[matches[i].id], outlet });',
      '  }',
      '  return renderToHtml(outlet);',
      '}',
    ],
    distractors: ['  for (let i = 0; i < matches.length; i++) {'],
    hints: ['The leaf component runs first and gets `null` as its outlet.'],
    explanation: 'The outlet starts empty, each component from the leaf up wraps what its descendants produced, and the finished root element is rendered once. The distractor walks root-first, so each parent would be handed to its own child as an outlet.',
    skills: ['react-rendering'],
  }),
  fillEx({
    slug: 'fill-escape',
    title: 'The escaper',
    mode: 'text',
    prompt: 'Fill in the HTML entity for each character (the named entity, or its numeric form).',
    template: '& becomes ___\n< becomes ___\n> becomes ___\n" becomes ___',
    blanks: [['&amp;', '&#38;', '&#x26;'], ['&lt;', '&#60;', '&#x3c;'], ['&gt;', '&#62;', '&#x3e;'], ['&quot;', '&#34;', '&#x22;']],
    hints: ['The ampersand must be replaced first, or the other entities get escaped twice.'],
    explanation: 'These four (plus the single quote) are the characters that can change the structure of HTML. The ampersand goes first: replacing it later would turn `&lt;` into `&amp;lt;`.',
    skills: ['injection-defense'],
  }),
  flashcard({
    slug: 'card-handlers-not-serialised',
    front: 'A server-rendered button has an `onClick` prop. What is in the HTML for it, and when does the button start working?',
    back: 'Nothing: functions cannot be written into HTML, so the markup is a plain `<button>`. It starts working when the page\'s JavaScript loads and **hydration** attaches the handler to the existing element.',
    explanation: 'This gap between "visible" and "interactive" is the main cost of SSR. Its size is the time it takes to download and run the JavaScript for the page.',
  }),
  stepsEx({
    slug: 'steps-render-walk',
    title: 'Worked example: rendering a component tree',
    prompt: 'Render `h(Alert, { kind: "warn" }, "Disk < 5%")`, where `Alert = ({ kind, children }) => h("div", { className: "alert " + kind, onClick: dismiss }, children)`.',
    steps: [
      { text: 'The root element\'s `type` is the function `Alert`.', question: 'What does the renderer do first?', options: ['Calls `Alert` with its props', 'Writes an `<Alert>` tag', 'Escapes the function\'s source code', 'Renders the children directly'], answer: 0 },
      { text: 'Calling `Alert({ kind: "warn", children: ["Disk < 5%"] })` returns a `div` element with props `className` and `onClick`.', question: 'Which attributes appear in the opening tag?', options: ['`class` and `onclick`', 'Only `class`', '`className` and `onClick`', 'None at all'], answer: 1 },
      { text: 'The opening tag is `<div class="alert warn">`. `className` is renamed and the handler is skipped. Next come the children: the string `Disk < 5%`.', question: 'How is that text written?', options: ['`Disk < 5%`', '`Disk &lt; 5%`', '`Disk \\u003c 5%`', '`"Disk < 5%"`'], answer: 1 },
      { text: 'Text is escaped with HTML entities, so the result is `<div class="alert warn">Disk &lt; 5%</div>`. (`\\u003c` is the escape for JSON embedded in a script, a different context.) The browser shows the alert at once; clicking it does nothing until hydration attaches `dismiss`.' },
    ],
    hints: ['Components are called; tags are written.'],
    explanation: 'One pass over the tree calls components, renames and escapes attributes, drops handlers and escapes text. The correct escape depends on the context: entities for HTML, `\\u003c` for JSON inside a script.',
  }),
  codeEx({
    slug: 'render-page',
    title: 'Challenge: render a matched chain to a document',
    difficulty: 3,
    prompt: `Export \`renderPage({ title, matches, components, data })\`: the server half of a router.

- \`matches\` is the chain \`[{ id, params }]\` root-first. \`components[id]\` is a function \`({ data, params, outlet }) => element\`, where \`data\` is \`data[id]\` (the route's loader data, possibly \`undefined\`) and \`outlet\` is the **element** produced by the next match (\`null\` for the leaf).
- Compose the chain inside-out, then render the root element with \`renderToHtml\`.
- Return exactly:

~~~html
<!doctype html><html><head><title>TITLE</title></head><body><div id="root">APP</div><script>window.__DATA__ = STATE</script></body></html>
~~~

where \`TITLE\` is the escaped title, \`APP\` the rendered chain and \`STATE\` is \`embedState(data)\`. An empty chain renders an empty root.

The starter gives you \`escapeHtml\`, \`serverAttrs\`, \`renderToHtml\`, \`embedState\` and \`h\`.`,
    starter: `${ESCAPE_SRC}
${ATTRS_SRC}
${RENDER_SRC}
${EMBED_SRC}
export ${H_SRC}

export function renderPage({ title, matches, components, data }) {
  // your code here
}
`,
    solution: RENDER_PAGE_SOLUTION.replace('export function renderPage', `export ${H_SRC}\n\nexport function renderPage`),
    tests: [
      t('composes the chain and embeds the data', `${has('renderPage')} const { h } = mod; const components = { root: ({ data, outlet }) => h('main', null, h('h1', null, 'Hi ', data.user), outlet), team: ({ data, params, outlet }) => h('section', { id: 'team-' + params.teamId }, data.name, outlet), members: ({ data }) => h('ul', null, data.map((m) => h('li', null, m))) }; const p = { teamId: '7' }; const html = mod.renderPage({ title: 'Team', matches: [{ id: 'root', params: p }, { id: 'team', params: p }, { id: 'members', params: p }], components, data: { root: { user: 'ana' }, team: { name: 'Core' }, members: ['x', 'y'] } }); assert.equal(html, '<!doctype html><html><head><title>Team</title></head><body><div id="root"><main><h1>Hi ana</h1><section id="team-7">Core<ul><li>x</li><li>y</li></ul></section></main></div><script>window.__DATA__ = {"root":{"user":"ana"},"team":{"name":"Core"},"members":["x","y"]}</script></body></html>');`),
      t('leaf gets a null outlet, missing data is undefined', `${has('renderPage')} const { h } = mod; const seen = []; const components = { root: ({ outlet }) => h('div', null, outlet), leaf: (props) => { seen.push([props.outlet, props.data]); return h('p', null, 'leaf'); } }; const html = mod.renderPage({ title: 't', matches: [{ id: 'root', params: {} }, { id: 'leaf', params: {} }], components, data: {} }); assert.deepStrictEqual(seen, [[null, undefined]]); assert.ok(html.includes('<div id="root"><div><p>leaf</p></div></div>'));`),
      t('title and content are escaped', `${has('renderPage')} const { h } = mod; const html = mod.renderPage({ title: 'A & B </title>', matches: [{ id: 'a', params: {} }], components: { a: ({ data }) => h('p', null, data.text) }, data: { a: { text: '<b>bold</b>' } } }); assert.ok(html.includes('<title>A &amp; B &lt;/title&gt;</title>')); assert.ok(html.includes('<p>&lt;b&gt;bold&lt;/b&gt;</p>'));`),
      t('embedded state cannot close the script element', `${has('renderPage')} const { h } = mod; const data = { a: { bio: '</script><script>alert(1)</script>' } }; const html = mod.renderPage({ title: 't', matches: [{ id: 'a', params: {} }], components: { a: () => h('p', null, 'x') }, data }); assert.equal(html.split('</script>').length - 1, 1, 'exactly one closing script tag'); const json = html.slice(html.indexOf('window.__DATA__ = ') + 18, html.indexOf('</script>')); assert.deepStrictEqual(JSON.parse(json), data);`),
      t('empty chain', `${has('renderPage')} assert.equal(mod.renderPage({ title: 'x', matches: [], components: {}, data: {} }), '<!doctype html><html><head><title>x</title></head><body><div id="root"></div><script>window.__DATA__ = {}</script></body></html>');`),
    ],
    hints: ['Start with `outlet = null` and loop over `matches` from the last to the first, replacing `outlet` with what each component returns.', 'After the loop, `outlet` is the root element (or `null` for an empty chain); `renderToHtml(null)` is `\'\'`.', 'Build the document by concatenation: escape the title, render the app, and embed the data with `embedState`.'],
    explanation: 'This is everything the earlier modules built, run on a server: the matched chain is composed through outlets, the element tree is rendered to escaped HTML, and the loader data rides along as script-safe JSON. The client will read `window.__DATA__` so that it can render the same tree without fetching the data a second time, which the next lesson depends on.',
    skills: ['react-rendering', 'injection-defense'],
  }),
]);

// ---------- Lesson 2: hydration ----------

const HYDRATE_SOLUTION = `export function hydrate(serverTree, clientTree) {
  const handlers = [];
  const visit = (server, client, path) => {
    const sText = typeof server === 'string';
    const cText = typeof client === 'string';
    if (sText || cText) {
      if (sText && cText) return server === client ? null : { path, reason: 'text' };
      return { path, reason: 'type' };
    }
    if (server.type !== client.type) return { path, reason: 'type' };
    const isHandler = (name) => /^on[A-Z]/.test(name);
    const names = new Set([...Object.keys(server.props), ...Object.keys(client.props)].filter((name) => !isHandler(name)));
    for (const name of names) {
      if (server.props[name] !== client.props[name]) return { path, reason: 'attribute', name };
    }
    if (server.children.length !== client.children.length) return { path, reason: 'children' };
    for (const name of Object.keys(client.props)) {
      if (isHandler(name)) handlers.push({ path, event: name.slice(2).toLowerCase() });
    }
    for (let i = 0; i < server.children.length; i++) {
      const found = visit(server.children[i], client.children[i], [...path, i]);
      if (found) return found;
    }
    return null;
  };
  const mismatch = visit(serverTree, clientTree, []);
  return mismatch ? { ok: false, mismatch, handlers: [] } : { ok: true, handlers };
}`;

const hydration = lesson('hydration', 'Hydration and Mismatches', `
## Making server HTML interactive

The server sent HTML. It looks like the app, but it is inert: no handlers, no state. **Hydration** is the client's first render. The browser runs the same components with the same data, and instead of creating DOM nodes, React **walks the existing ones**, checks that they are what it would have created, and attaches event handlers and state to them. The page keeps its pixels and gains its behaviour.

That only works if the client's first render produces **the same tree** the server produced. If it does not, that is a **hydration mismatch**: the framework warns, and has to throw away and re-create part (or all) of the server's markup, which costs time and can visibly flicker. In the worst case a handler ends up attached to the wrong element.

${ELEMENT_NOTE}

### Worked example: comparing two trees

~~~js
const server = h('p', { className: 'time' }, 'Rendered at 10:00');
const client = h('p', { className: 'time', onClick: refresh }, 'Rendered at 10:01');
// type:      'p' === 'p'                          ok
// props:     className equal; onClick is a handler, never in the HTML, so it is ignored
// children:  one each                             ok
// child 0:   'Rendered at 10:00' !== 'Rendered at 10:01'   -> mismatch at path [0], reason 'text'
~~~

Line by line: types must be equal, the non-handler props must be equal, the number of children must be equal, and then each child is compared in turn. The first difference is the mismatch. Here the cause is the classic one: the output depends on **when** it was rendered.

### Why server and client disagree

Every mismatch has the same root: the render read something that differs between the two environments.

| cause | example | fix |
|---|---|---|
| time | \`new Date()\`, "3 minutes ago" | render from a timestamp in the loader data; update after mount |
| randomness | \`Math.random()\` ids | deterministic ids (a counter per render, React's \`useId\`) |
| environment branches | \`typeof window !== 'undefined'\`, \`localStorage\`, window width | render the same first, then adjust in an effect |
| locale and time zone | \`toLocaleDateString()\` on a UTC server and a user's laptop | pass locale and time zone explicitly |
| different data | client refetches and gets newer rows | hydrate from the data embedded in the HTML |

The common fix is a **two-pass render**: the first client render deliberately matches the server (for example an ISO date), and browser-only details are filled in after hydration.

### Streaming, as a concept

A server does not have to wait for the slowest data before sending anything. With **streaming**, it sends the shell first, with a fallback (a skeleton) where a slow part will go, and later sends each part's HTML as it becomes ready, in whatever order that happens. The page becomes visible early and fills in. The model in this lesson only orders the chunks; real streaming also hydrates parts independently.

${realThing('React: `hydrateRoot` (hydration), `useId` (ids that match on both sides), `<Suspense>` boundaries with a `fallback` (the units of streaming), and `useEffect` for the after-mount pass, since effects do not run on the server. Next.js: a `loading` file is the fallback of a segment. Frameworks report mismatches as "hydration errors" in the console.')}

### Common mistakes

- Rendering \`Date.now()\`, a random id or a time-zone-dependent string during the first render.
- Branching on \`typeof window\` in render "to avoid the server error". It avoids the error and creates a mismatch.
- Silencing the warning instead of removing the difference.
- Re-fetching the data on the client before hydrating, and getting a different answer than the server did.
`, [
  flashcard({
    slug: 'card-what-hydration-does',
    front: 'What does hydration do with the HTML the server sent?',
    back: 'It keeps it. The client renders the same component tree, matches it against the existing DOM nodes, and attaches event handlers and component state to them instead of creating new nodes.',
    explanation: 'Hydration is a render that adopts existing markup. That is why it needs the client\'s first render to produce the same tree as the server\'s.',
  }),
  quiz({
    slug: 'quiz-date-mismatch',
    prompt: 'A component renders `new Date().toLocaleTimeString()`. The server renders it at 10:00:00 and the browser hydrates two seconds later. What happens?',
    options: ['A hydration mismatch on that text', 'The server time is kept silently forever', 'Hydration skips the component', 'The page reloads to resynchronise'],
    answer: 0,
    hints: ['Do the two renders produce the same string?'],
    explanation: 'The two renders read the clock at different moments (and possibly in different time zones), so the text differs and the framework reports a mismatch. Render from a timestamp that both sides share, and format the live time after mount.',
  }),
  outputEx({
    slug: 'output-timezone',
    title: 'Same instant, two machines',
    prompt: 'The server runs in UTC; the user is in Los Angeles. What does this print?',
    code: code`
      const instant = new Date('2026-01-01T02:00:00Z');
      const onServer = instant.toLocaleDateString('en-US', { timeZone: 'UTC' });
      const onClient = instant.toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles' });
      console.log(onServer);
      console.log(onClient);
      console.log(onServer === onClient);
    `,
    hints: ['Los Angeles is eight hours behind UTC in January.'],
    explanation: 'The same instant is 1 January in UTC and still 31 December in Los Angeles. A component that formats a date with the machine\'s default time zone therefore renders different text on the server and in the browser. Passing the time zone (and the locale) explicitly makes both sides agree.',
  }),
  fnEx({
    slug: 'find-mismatch',
    title: 'Find the first mismatch',
    prompt: `Export \`findMismatch(server, client, path = [])\`. Both arguments are rendered trees: a node is a string (text) or \`{ type, props, children }\` with \`type\` a tag name. Return \`null\` when the trees are equal, otherwise the **first** difference in document order as \`{ path, reason }\`, where \`path\` is the list of child indexes from the root:

1. both strings: different text → reason \`'text'\`;
2. one string and one element, or different \`type\` → \`'type'\`;
3. a prop that differs (compare the union of both nodes' prop names with \`!==\`) → \`'attribute'\`, plus \`name\`;
4. different number of children → \`'children'\`;
5. otherwise compare the children in order, extending \`path\` with the index.`,
    fn: 'findMismatch',
    starter: S('findMismatch(server, client, path = [])'),
    solution: `export function findMismatch(server, client, path = []) {
  const sText = typeof server === 'string';
  const cText = typeof client === 'string';
  if (sText || cText) {
    if (sText && cText) return server === client ? null : { path, reason: 'text' };
    return { path, reason: 'type' };
  }
  if (server.type !== client.type) return { path, reason: 'type' };
  for (const name of new Set([...Object.keys(server.props), ...Object.keys(client.props)])) {
    if (server.props[name] !== client.props[name]) return { path, reason: 'attribute', name };
  }
  if (server.children.length !== client.children.length) return { path, reason: 'children' };
  for (let i = 0; i < server.children.length; i++) {
    const found = findMismatch(server.children[i], client.children[i], [...path, i]);
    if (found) return found;
  }
  return null;
}`,
    cases: [
      { args: [{ type: 'p', props: {}, children: ['hi'] }, { type: 'p', props: {}, children: ['hi'] }], expect: null },
      { args: [{ type: 'p', props: {}, children: ['10:00'] }, { type: 'p', props: {}, children: ['10:01'] }], expect: { path: [0], reason: 'text' } },
      { args: [{ type: 'div', props: {}, children: [] }, { type: 'span', props: {}, children: [] }], expect: { path: [], reason: 'type' } },
      { args: [{ type: 'div', props: {}, children: ['x'] }, { type: 'div', props: {}, children: [{ type: 'b', props: {}, children: ['x'] }] }], expect: { path: [0], reason: 'type' } },
      { args: [{ type: 'input', props: { id: 'f-1' }, children: [] }, { type: 'input', props: { id: 'f-2' }, children: [] }], expect: { path: [], reason: 'attribute', name: 'id' } },
      { args: [{ type: 'a', props: { href: '/' }, children: [] }, { type: 'a', props: { href: '/', title: 'Home' }, children: [] }], expect: { path: [], reason: 'attribute', name: 'title' } },
      { args: [{ type: 'ul', props: {}, children: [{ type: 'li', props: {}, children: ['a'] }] }, { type: 'ul', props: {}, children: [{ type: 'li', props: {}, children: ['a'] }, { type: 'li', props: {}, children: ['b'] }] }], expect: { path: [], reason: 'children' } },
      { args: [{ type: 'main', props: {}, children: [{ type: 'h1', props: {}, children: ['T'] }, { type: 'p', props: { className: 'a' }, children: ['x', { type: 'b', props: {}, children: ['old'] }] }] }, { type: 'main', props: {}, children: [{ type: 'h1', props: {}, children: ['T'] }, { type: 'p', props: { className: 'a' }, children: ['x', { type: 'b', props: {}, children: ['new'] }] }] }], expect: { path: [1, 1, 0], reason: 'text' } },
    ],
    hints: ['Handle text first: if either node is a string, the answer is decided without looking at props.', 'For elements, check in the order type → props → child count → children.', 'When recursing into child `i`, pass `[...path, i]` and return as soon as a child reports a mismatch.'],
    explanation: 'The comparison mirrors what hydration checks: is this the node I would have created? Reporting the first difference with its path points at the component whose render depends on something that differs between server and client. A missing prop reads as `undefined`, so iterating over the union of names catches props present on only one side.',
    skills: ['recursion', 'react-rendering'],
    reviewOf: ref(M, 'hydration', 'hydrate'),
  }),
  codeEx({
    slug: 'collect-handlers',
    title: 'What does hydration attach?',
    prompt: `Export \`collectHandlers(tree, path = [])\`. Walk a client tree (\`{ type, props, children }\` nodes and strings) in document order and return one entry per event-handler prop: \`{ path, event }\`. A handler prop is named \`on\` + uppercase letter and has a function value; \`event\` is the name without \`on\`, lower-cased (\`onClick\` → \`'click'\`). \`path\` is the list of child indexes from the root. A node's own handlers come before its children's.`,
    starter: S('collectHandlers(tree, path = [])'),
    solution: `export function collectHandlers(tree, path = []) {
  if (typeof tree === 'string') return [];
  const out = [];
  for (const [name, value] of Object.entries(tree.props)) {
    if (/^on[A-Z]/.test(name) && typeof value === 'function') out.push({ path, event: name.slice(2).toLowerCase() });
  }
  tree.children.forEach((child, i) => out.push(...collectHandlers(child, [...path, i])));
  return out;
}`,
    tests: [
      t('no handlers', `${has('collectHandlers')} assert.deepStrictEqual(mod.collectHandlers({ type: 'p', props: { id: 'x' }, children: ['hi'] }), []); assert.deepStrictEqual(mod.collectHandlers('text'), []);`),
      t('handlers with paths, in document order', `${has('collectHandlers')} const f = () => {}; const tree = { type: 'form', props: { onSubmit: f }, children: [{ type: 'input', props: { name: 'q', onChange: f, onBlur: f }, children: [] }, 'or', { type: 'button', props: { onClick: f }, children: ['Go'] }] }; assert.deepStrictEqual(mod.collectHandlers(tree), [{ path: [], event: 'submit' }, { path: [0], event: 'change' }, { path: [0], event: 'blur' }, { path: [2], event: 'click' }]);`),
      t('only real handlers count', `${has('collectHandlers')} const tree = { type: 'div', props: { online: 'yes', onClick: undefined, once: () => {}, onKeyDown: () => {} }, children: [] }; assert.deepStrictEqual(mod.collectHandlers(tree), [{ path: [], event: 'keydown' }]);`),
      t('deep paths', `${has('collectHandlers')} const f = () => {}; const tree = { type: 'ul', props: {}, children: [{ type: 'li', props: {}, children: ['a'] }, { type: 'li', props: {}, children: [{ type: 'a', props: { onClick: f }, children: ['b'] }] }] }; assert.deepStrictEqual(mod.collectHandlers(tree), [{ path: [1, 0], event: 'click' }]);`),
    ],
    hints: ['Text nodes have no props: return an empty list for strings.', 'Test each prop name with `/^on[A-Z]/` and check that the value is a function.', 'Recurse into each child with `[...path, index]` and append the results after the node\'s own handlers.'],
    explanation: 'This is the "attach" half of hydration: everything the HTML could not carry. The paths say which existing DOM node each listener belongs to, which is why the tree shapes must agree; if the client tree had an extra node, every later path would point at the wrong element.',
    skills: ['recursion', 'dom-events'],
  }),
  spotEx({
    slug: 'spot-typeof-window',
    title: 'The theme toggle flickers and warns',
    prompt: 'Users with a saved dark theme see the light button first, then a hydration warning and a flicker. The server always renders "Light". Click the line that makes the client\'s first render differ.',
    code: code`
      function ThemeToggle() {
        const isBrowser = typeof window !== 'undefined';
        const saved = isBrowser ? window.localStorage.getItem('theme') : null;
        const theme = saved ?? 'light';
        return h('button', { className: 'toggle' }, theme === 'dark' ? 'Dark' : 'Light');
      }
    `,
    bugLines: [3],
    hints: ['Which value exists in the browser but not on the server?', 'The first client render must equal the server render.'],
    explanation: 'Line 3 reads `localStorage` during render, so the browser\'s first render says "Dark" where the server said "Light". The guard on line 2 prevents a crash on the server but not the mismatch. Render the default first and read the saved theme after mount (in an effect), or let the server know the theme through a cookie.',
    skills: ['debugging', 'react-rendering'],
  }),
  codeEx({
    slug: 'create-ids',
    title: 'Ids that agree on both sides',
    prompt: `A form needs matching \`id\` / \`htmlFor\` pairs. Random ids differ between server and client. Export \`createIds(prefix)\` returning a function \`nextId()\` that gives \`prefix + '-1'\`, \`prefix + '-2'\`, ... in call order. Each generator has its own counter, so the server render and the client render, each creating a fresh generator and calling it in the same order, produce the same ids.`,
    starter: 'export function createIds(prefix) {\n  // your code here\n}\n',
    solution: "export function createIds(prefix) {\n  let n = 0;\n  return () => prefix + '-' + ++n;\n}",
    tests: [
      t('counts from 1', `${has('createIds')} const next = mod.createIds('field'); assert.equal(typeof next, 'function'); assert.deepStrictEqual([next(), next(), next()], ['field-1', 'field-2', 'field-3']);`),
      t('two renders agree', `${has('createIds')} const render = () => { const next = mod.createIds('f'); return [next(), next()]; }; assert.deepStrictEqual(render(), render());`),
      t('generators are independent', `${has('createIds')} const a = mod.createIds('a'); const b = mod.createIds('b'); a(); a(); assert.equal(b(), 'b-1'); assert.equal(a(), 'a-3');`),
    ],
    hints: ['Keep the counter in a closure, not in a module-level variable.', 'A module-level counter would keep counting across requests on a long-running server.'],
    explanation: 'An id derived from "the n-th call in this render" is the same on both sides as long as both render the same tree in the same order. The counter must belong to one render: a module-level counter on the server never resets, so the second request would start at a different number than the browser. React\'s `useId` solves the same problem from the component\'s position in the tree.',
    skills: ['closures'],
  }),
  fnEx({
    slug: 'time-label',
    title: 'Two-pass rendering for a timestamp',
    prompt: `Export \`timeLabel({ iso, mounted, timeZone })\`.

- Before mount (\`mounted: false\`), which covers the server render **and** the client's first render, return \`iso\` unchanged: a string both sides agree on.
- After mount, return the local time \`HH:MM\` in the given IANA \`timeZone\`, using \`new Date(iso).toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' })\`.`,
    fn: 'timeLabel',
    starter: S('timeLabel({ iso, mounted, timeZone })'),
    solution: `export function timeLabel({ iso, mounted, timeZone }) {
  if (!mounted) return iso;
  return new Date(iso).toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });
}`,
    cases: [
      { args: [{ iso: '2026-03-01T14:05:00Z', mounted: false, timeZone: 'Asia/Tokyo' }], expect: '2026-03-01T14:05:00Z' },
      { args: [{ iso: '2026-03-01T14:05:00Z', mounted: false, timeZone: 'UTC' }], expect: '2026-03-01T14:05:00Z' },
      { args: [{ iso: '2026-03-01T14:05:00Z', mounted: true, timeZone: 'UTC' }], expect: '14:05' },
      { args: [{ iso: '2026-03-01T14:05:00Z', mounted: true, timeZone: 'Asia/Tokyo' }], expect: '23:05' },
      { args: [{ iso: '2026-03-01T14:05:00Z', mounted: true, timeZone: 'America/New_York' }], expect: '09:05' },
    ],
    hints: ['The pre-mount branch must not depend on the time zone at all.', 'Pass `timeZone` in the options object of `toLocaleTimeString`.'],
    explanation: 'The first render on both sides shows the same ISO string, so hydration finds no difference. After mount (in React, when an effect has set a `mounted` flag) the component re-renders with the user\'s local format. A brief change of text after hydration is the price; a mismatch is avoided.',
    skills: ['timestamps'],
  }),
  matchEx({
    slug: 'match-mismatch-causes',
    title: 'Cause and fix',
    prompt: 'Match each hydration-mismatch cause to its fix.',
    pairs: [
      ['`Math.random()` used for an element id', 'a per-render counter or `useId`'],
      ['`new Date()` read during render', 'a timestamp from the loader data'],
      ['`window.innerWidth` decides the layout', 'CSS media queries, or adjust after mount'],
      ['`toLocaleDateString()` with defaults', 'explicit locale and time zone'],
      ['client refetches before hydrating', 'hydrate from the embedded data'],
    ],
    hints: ['Each fix removes something that differs between the two environments.'],
    explanation: 'All five causes are the same bug: the render read a value the server and the browser do not share. The fix is always to make the first render depend only on shared inputs.',
  }),
  pureFnEx({
    slug: 'stream-order',
    title: 'Order of streamed chunks',
    difficulty: 1,
    prompt: 'Export `streamOrder(boundaries)`. Each boundary is `{ id, readyAt }`: a slow part of the page and the time (ms) its data arrives, listed in document order. The server sends the shell first, then each boundary\'s HTML when it is ready. Return the chunk order: `"shell"` followed by the boundary ids sorted by `readyAt`; boundaries that are ready at the same time keep document order. Do not modify the input.',
    fn: 'streamOrder',
    starter: S('streamOrder(boundaries)'),
    solution: "export function streamOrder(boundaries) {\n  return ['shell', ...[...boundaries].sort((a, b) => a.readyAt - b.readyAt).map((b) => b.id)];\n}",
    cases: [
      { args: [[{ id: 'comments', readyAt: 800 }, { id: 'related', readyAt: 300 }]], expect: ['shell', 'related', 'comments'] },
      { args: [[]], expect: ['shell'] },
      { args: [[{ id: 'a', readyAt: 100 }, { id: 'b', readyAt: 100 }, { id: 'c', readyAt: 50 }]], expect: ['shell', 'c', 'a', 'b'] },
      { args: [[{ id: 'only', readyAt: 0 }]], expect: ['shell', 'only'] },
    ],
    hints: ['Copy before sorting.', 'A stable sort keeps document order for ties.'],
    explanation: 'Streaming sends what is ready when it is ready: the shell (with fallbacks) at once, then each slow part in completion order, not document order. The browser slots each chunk into its placeholder. The total time is unchanged, but the user sees the page much earlier.',
    skills: ['async-control-flow'],
  }),
  quiz({
    slug: 'quiz-streaming-fallback',
    prompt: 'With streaming SSR, what does the user see where a slow section will go, before that section\'s data has arrived?',
    options: ['The boundary\'s fallback', 'Nothing: the response is held back', 'The section from the previous visit', 'An error boundary\'s message'],
    answer: 0,
    hints: ['The shell is sent before the slow data exists.'],
    explanation: 'The shell includes each pending boundary\'s fallback. When the data arrives, the server sends that section\'s HTML and it replaces the fallback. Holding the whole response back is what non-streaming SSR does.',
  }),
  stepsEx({
    slug: 'steps-hydration-mismatch',
    title: 'Worked example: tracking down a mismatch',
    prompt: 'The console reports a hydration mismatch on a product page. The component renders `h("label", { htmlFor: id }, "Qty")` and `h("input", { id })` with `id = "qty-" + Math.random().toString(36).slice(2)`.',
    steps: [
      { text: 'The server renders the component and the id comes out as `qty-k3x9`. The HTML is sent.', question: 'What id does the client compute during hydration?', options: ['A different random id', 'The same `qty-k3x9`', 'No id at all', 'The id read from the DOM'], answer: 0 },
      { text: '`Math.random()` runs again in the browser and gives, say, `qty-p81c`. Hydration compares the client tree with the server markup.', question: 'What kind of mismatch is reported?', options: ['Text content', 'An attribute value', 'Element type', 'Number of children'], answer: 1 },
      { text: 'The `id` attribute of the input (and the `for` of the label) differ. The structure and the text are identical.', question: 'Which fix removes the cause?', options: ['Suppress the warning', 'An id from a per-render counter', 'Generate the id in an effect', 'Render the form on the client only'], answer: 1 },
      { text: 'A counter that starts fresh for each render gives `qty-1` on both sides, because both render the same tree in the same order (in React: `useId`). Suppressing the warning hides the symptom; generating the id in an effect leaves the label and input unlinked in the server HTML; client-only rendering gives up SSR for this form.' },
    ],
    hints: ['Find the value that is computed twice with different results.'],
    explanation: 'A mismatch report names where the trees differ; the work is finding the input that differs between the two renders. Here it is randomness, and the fix is to derive the id from something both renders share.',
    skills: ['debugging', 'react-rendering'],
  }),
  codeEx({
    slug: 'hydrate',
    title: 'Challenge: hydrate or report',
    difficulty: 3,
    prompt: `Export \`hydrate(serverTree, clientTree)\`: a model of what hydration decides.

- \`serverTree\` is what the HTML contains: strings and \`{ type, props, children }\` nodes **without** handlers. \`clientTree\` is the client's first render and may have handler props (\`on\` + uppercase letter).
- Compare the trees as in "Find the first mismatch" (order: text → type → attribute → child count → children), but **ignore handler props** when comparing attributes.
- If they match, return \`{ ok: true, handlers }\`, where \`handlers\` lists \`{ path, event }\` for every handler prop of the client tree in document order (a node's own handlers before its children's; \`onClick\` → \`'click'\`).
- If they do not match, return \`{ ok: false, mismatch, handlers: [] }\` with the first mismatch \`{ path, reason }\` (plus \`name\` for \`'attribute'\`). Nothing is attached to a tree that does not match.`,
    starter: 'export function hydrate(serverTree, clientTree) {\n  // your code here\n}\n',
    solution: HYDRATE_SOLUTION,
    tests: [
      t('matching trees: handlers are collected', `${has('hydrate')} const f = () => {}; const server = { type: 'form', props: { id: 'f' }, children: [{ type: 'input', props: { name: 'q' }, children: [] }, { type: 'button', props: {}, children: ['Go'] }] }; const client = { type: 'form', props: { id: 'f', onSubmit: f }, children: [{ type: 'input', props: { name: 'q', onChange: f }, children: [] }, { type: 'button', props: { onClick: f }, children: ['Go'] }] }; assert.deepStrictEqual(mod.hydrate(server, client), { ok: true, handlers: [{ path: [], event: 'submit' }, { path: [0], event: 'change' }, { path: [1], event: 'click' }] });`),
      t('handler props are not attribute mismatches', `${has('hydrate')} const out = mod.hydrate({ type: 'a', props: { href: '/' }, children: ['Home'] }, { type: 'a', props: { href: '/', onClick: () => {} }, children: ['Home'] }); assert.equal(out.ok, true);`),
      t('text mismatch: nothing attached', `${has('hydrate')} const out = mod.hydrate({ type: 'p', props: {}, children: ['10:00'] }, { type: 'p', props: { onClick: () => {} }, children: ['10:01'] }); assert.deepStrictEqual(out, { ok: false, mismatch: { path: [0], reason: 'text' }, handlers: [] });`),
      t('attribute mismatch names the attribute', `${has('hydrate')} const out = mod.hydrate({ type: 'input', props: { id: 'qty-k3x9' }, children: [] }, { type: 'input', props: { id: 'qty-p81c', onChange: () => {} }, children: [] }); assert.deepStrictEqual(out, { ok: false, mismatch: { path: [], reason: 'attribute', name: 'id' }, handlers: [] });`),
      t('an attribute present on only one side is a mismatch', `${has('hydrate')} assert.deepStrictEqual(mod.hydrate({ type: 'a', props: { href: '/' }, children: [] }, { type: 'a', props: { href: '/', title: 'Home', onClick: () => {} }, children: [] }), { ok: false, mismatch: { path: [], reason: 'attribute', name: 'title' }, handlers: [] }); assert.deepStrictEqual(mod.hydrate({ type: 'a', props: { href: '/', rel: 'me' }, children: [] }, { type: 'a', props: { href: '/' }, children: [] }).mismatch, { path: [], reason: 'attribute', name: 'rel' }); assert.deepStrictEqual(mod.hydrate({ type: 'p', props: {}, children: [{ type: 'b', props: {}, children: [] }] }, { type: 'p', props: {}, children: [{ type: 'b', props: { hidden: true }, children: [] }] }).mismatch, { path: [0], reason: 'attribute', name: 'hidden' });`),
      t('type and children mismatches', `${has('hydrate')} assert.deepStrictEqual(mod.hydrate({ type: 'div', props: {}, children: ['x'] }, { type: 'div', props: {}, children: [{ type: 'b', props: {}, children: ['x'] }] }).mismatch, { path: [0], reason: 'type' }); assert.deepStrictEqual(mod.hydrate({ type: 'ul', props: {}, children: [] }, { type: 'ul', props: {}, children: [{ type: 'li', props: {}, children: [] }] }).mismatch, { path: [], reason: 'children' });`),
      t('first mismatch in document order, deep', `${has('hydrate')} const li = (text, extra) => ({ type: 'li', props: { ...extra }, children: [text] }); const server = { type: 'ul', props: {}, children: [li('a'), li('b'), li('c')] }; const client = { type: 'ul', props: {}, children: [li('a', { onClick: () => {} }), li('B'), li('C')] }; assert.deepStrictEqual(mod.hydrate(server, client), { ok: false, mismatch: { path: [1, 0], reason: 'text' }, handlers: [] });`),
      t('plain text roots', `${has('hydrate')} assert.deepStrictEqual(mod.hydrate('hi', 'hi'), { ok: true, handlers: [] }); assert.equal(mod.hydrate('hi', 'ho').ok, false);`),
    ],
    hints: ['Write one recursive walk over both trees that returns the first mismatch or `null`, and pushes handlers into an array as it goes.', 'When building the set of prop names to compare, filter out names matching `/^on[A-Z]/`.', 'Only report the collected handlers when the walk found no mismatch; otherwise return an empty list.'],
    explanation: 'Hydration is a comparison and an attachment in one walk. Handler props exist only on the client, so they are excluded from the comparison and collected for attachment. Returning no handlers on a mismatch models the important rule: listeners are only safe to attach when every path in the client tree points at the node the server really rendered.',
    skills: ['recursion', 'react-rendering'],
  }),
]);

export default module_(M, 'Server Rendering and Hydration', [rendering, hydration]);
