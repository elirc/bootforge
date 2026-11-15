import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { el, drill, tested } from './_kit.mjs';

const C = 'dom-browser/rendering';

// ---------------------------------------------------------------- Lesson 1

const building = lesson('building-nodes', 'Building Nodes Instead of Strings', `
## Two ways to put data on the page

You can render a list by **building a string of HTML** and handing it to the parser:

\`\`\`js
list.innerHTML = todos.map((t) => '<li>' + t.title + '</li>').join('');
\`\`\`

Or you can **build nodes** and set their text directly:

\`\`\`js
const li = document.createElement('li');
li.textContent = todo.title;
list.append(li);
\`\`\`

The second version is safe by construction. \`textContent\` creates a **text node**, and text nodes are never parsed. A title like \`<img src=x onerror=alert(1)>\` shows up as those literal characters. With \`innerHTML\`, the same title becomes a real \`<img>\` element whose error handler runs: a cross-site scripting (XSS) hole.

(The Web Accessibility & HTML course covers escaping functions in depth. This lesson looks at the DOM side: building trees, attributes versus properties, and serializing safely when you really do need a string.)

### Worked example: a tiny \`h()\` builder

Frameworks wrap \`createElement\` in a helper. Over this course's plain-object model it looks like this:

\`\`\`js
function h(tag, attrs, ...children) {
  const node = { tag, attrs, children: [] };
  for (const child of children.flat()) {
    if (child === null || child === false) continue;        // conditional rendering
    node.children.push(typeof child === 'string' ? { text: child } : child);
  }
  return node;
}
h('li', { class: 'done' }, 'Buy ', isUrgent && h('b', {}, 'now'));
\`\`\`

1. \`children.flat()\` lets you pass arrays, such as the result of \`items.map(...)\`.
2. \`null\` and \`false\` are skipped, so \`cond && h(...)\` works.
3. Strings become text nodes. They are data, never markup.

### Attributes are strings

Every attribute value is a string. \`setAttribute('data-id', 7)\` stores \`"7"\`. **Boolean attributes** such as \`disabled\` work by presence: \`disabled="false"\` still disables the button. To turn it off, remove the attribute.

### Common mistakes

- Concatenating user data into \`innerHTML\`, even "just for a name".
- Escaping \`<\` before \`&\` when you do serialize, which double-escapes your own entities.
- Writing \`disabled="false"\` and expecting an enabled button.
`, [
  quiz({
    slug: 'quiz-textcontent-safe',
    prompt: 'A user sets their display name to `<img src=x onerror=alert(1)>`. What happens with `nameEl.textContent = user.name`?',
    options: ['The literal characters appear on the page and nothing runs', 'An image element is created and the alert runs', 'The browser throws because of the angle brackets in the name', 'The name is silently removed'],
    answer: 0,
    hints: ['Does setting `textContent` invoke the HTML parser?'],
    explanation: '`textContent` replaces the children with one text node holding the exact string. Text nodes are never parsed as HTML, so no element and no handler are created. Assigning the same string to `innerHTML` would create the image and run the handler.',
    skills: ['injection-defense'],
  }),
  outputEx({
    slug: 'output-h-builder',
    code: code`
      function h(tag, attrs, ...children) {
        const node = { tag, attrs, children: [] };
        for (const child of children.flat()) {
          if (child === null || child === false) continue;
          node.children.push(typeof child === 'string' ? { text: child } : child);
        }
        return node;
      }
      const urgent = false;
      const li = h('li', {}, 'Buy ', urgent && h('b', {}, 'now'), ['milk', null]);
      console.log(li.children.length);
      console.log(li.children.map((c) => c.text).join('|'));`,
    hints: ['`false` and `null` are skipped; the array is flattened.'],
    explanation: '`urgent && h(...)` evaluates to `false`, which is skipped. The array `["milk", null]` is flattened and its `null` skipped. Two text nodes remain: "Buy " and "milk".',
  }),
  stepsEx({
    slug: 'worked-strings-to-nodes',
    title: 'Refactoring innerHTML to node building',
    prompt: 'Start: `list.innerHTML = todos.map(t => \'<li class="\' + (t.done ? \'done\' : \'\') + \'">\' + t.title + \'</li>\').join(\'\')`. Make it safe and clearer.',
    steps: [
      { text: 'Find every place user data enters the HTML string. `t.title` is concatenated straight into markup.',
        question: 'What does a title of `</li><script>…</script>` do in the original code?', options: ['It shows as text inside a paragraph, escaped', 'It closes the li and injects new elements', 'It is ignored'], answer: 1 },
      { text: 'Anything in the string is parsed, so the title can close tags and add elements. The fix is not to parse user data at all: create each `<li>` with `createElement` and set `textContent`.',
        question: 'How should the `done` class be applied in the node version?', options: ['`li.className += t.done ? "done" : ""`', '`li.classList.toggle("done", t.done)`', '`li.innerHTML = "<span class=done>"`'], answer: 1 },
      { text: '`classList.toggle(name, force)` adds the class when `force` is true and removes it when false, without string juggling.',
        question: 'Appending 500 items one by one to a live list can trigger repeated work. What batches them?', options: ['A DocumentFragment, then one append', 'Wrapping the loop in try/catch', 'Using innerHTML for the loop only, then textContent'], answer: 0 },
      { text: 'Final version:\n\n```js\nconst frag = document.createDocumentFragment();\nfor (const t of todos) {\n  const li = document.createElement(\'li\');\n  li.textContent = t.title;\n  li.classList.toggle(\'done\', t.done);\n  frag.append(li);\n}\nlist.replaceChildren(frag);\n```' },
    ],
    hints: ['Locate where data meets markup.'],
    explanation: 'The refactor removes parsing from the data path entirely: user strings only ever reach `textContent`. Building into a fragment and calling `replaceChildren` once keeps the live DOM update to a single operation.',
    skills: ['injection-defense'],
  }),
  drill({
    slug: 'h-builder', title: 'Write h()', difficulty: 1,
    prompt: 'Export `h(tag, attrs, ...children)` returning `{ tag, attrs, children }`. Flatten nested arrays in `children` (any depth), skip `null`, `undefined`, `false`, and `true`, turn strings and numbers into text nodes `{ text: String(value) }`, and keep element objects as they are.',
    fn: 'h', params: 'tag, attrs, ...children',
    sol: code`
      export function h(tag, attrs, ...children) {
        const node = { tag, attrs, children: [] };
        for (const child of children.flat(Infinity)) {
          if (child === null || child === undefined || typeof child === 'boolean') continue;
          node.children.push(typeof child === 'object' ? child : { text: String(child) });
        }
        return node;
      }`,
    cases: [
      [['li', {}, 'a', 'b'], el('li', {}, 'a', 'b')],
      [['ul', { id: 'x' }, [el('li', {}, '1'), [el('li', {}, '2')]]], el('ul', { id: 'x' }, el('li', {}, '1'), el('li', {}, '2'))],
      [['p', {}, false, null, 'hi', true], el('p', {}, 'hi')],
      [['span', {}, 3, 0], el('span', {}, '3', '0')],
      [['div', {}], el('div', {})],
    ],
    hints: ['`children.flat(Infinity)` handles any nesting depth.', 'Check `typeof child === "boolean"` so both `true` and `false` are skipped, but keep the number `0`.'],
    why: 'This is the shape of every JSX runtime: flatten mapped arrays, drop booleans and nullish values so `cond && node` works, and wrap primitives as text. Note that `0` is kept. Skipping all falsy values would make a count of zero disappear.',
    skills: ['react-rendering'],
  }),
  drill({
    slug: 'render-todos', title: 'Render todos as a tree',
    prompt: 'Export `renderTodos(todos)`. Return `<ul class="todos">` with one `<li>` per todo. Each `<li>` has `attrs` `{ "data-id": String(todo.id) }`, plus `class: "done"` when `todo.done` is true, and one text child holding the raw `title`. Titles are **not** escaped: text nodes are inert.',
    fn: 'renderTodos', params: 'todos',
    sol: code`
      export function renderTodos(todos) {
        return {
          tag: 'ul',
          attrs: { class: 'todos' },
          children: todos.map((t) => ({
            tag: 'li',
            attrs: t.done ? { 'data-id': String(t.id), class: 'done' } : { 'data-id': String(t.id) },
            children: [{ text: t.title }],
          })),
        };
      }`,
    cases: [
      [[[{ id: 1, title: 'Buy <milk>', done: true }, { id: 2, title: 'Call Bo', done: false }]], el('ul', { class: 'todos' }, el('li', { 'data-id': '1', class: 'done' }, 'Buy <milk>'), el('li', { 'data-id': '2' }, 'Call Bo'))],
      [[[]], el('ul', { class: 'todos' })],
      [[[{ id: 10, title: '&amp; "quoted"', done: false }]], el('ul', { class: 'todos' }, el('li', { 'data-id': '10' }, '&amp; "quoted"'))],
    ],
    hints: ['`todos.map` builds the children.', 'Leave the title exactly as given.'],
    why: 'Because the title goes into a text node, it needs no escaping and must not be escaped. Escaping here would show `&lt;` to the user. Escaping belongs only at the point where a tree is turned into an HTML **string**.',
    skills: ['injection-defense', 'react-rendering'],
  }),
  drill({
    slug: 'to-html', title: 'Serialize a tree to HTML',
    prompt: 'Export `toHTML(node)`. Text nodes are escaped (`&` → `&amp;`, `<` → `&lt;`, `>` → `&gt;`). Elements become `<tag a="v">children</tag>` with attributes in object order, each value converted to a string and escaped like text plus `"` → `&quot;`. No void elements here: always write a closing tag.',
    fn: 'toHTML', params: 'node',
    sol: code`
      const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const escAttr = (s) => escText(s).replace(/"/g, '&quot;');
      export function toHTML(node) {
        if ('text' in node) return escText(node.text);
        const attrs = Object.entries(node.attrs)
          .map(([k, v]) => ' ' + k + '="' + escAttr(String(v)) + '"')
          .join('');
        return '<' + node.tag + attrs + '>' + node.children.map(toHTML).join('') + '</' + node.tag + '>';
      }`,
    cases: [
      [[el('li', { class: 'done' }, 'Buy <milk> & eggs')], '<li class="done">Buy &lt;milk&gt; &amp; eggs</li>'],
      [[el('a', { title: 'say "hi"', href: '/x?a=1&b=2' }, 'go')], '<a title="say &quot;hi&quot;" href="/x?a=1&amp;b=2">go</a>'],
      [[el('ul', {}, el('li', {}, '1'), el('li', {}, '2'))], '<ul><li>1</li><li>2</li></ul>'],
      [[{ text: '&lt;' }], '&amp;lt;'],
      [[el('p', { 'data-n': 5 })], '<p data-n="5"></p>'],
    ],
    hints: ['Escape `&` first, or you will double-escape the entities you add.', 'Attribute values also need `"` escaped because they are wrapped in double quotes.'],
    why: 'Serialization is the one place where text becomes markup again, so it is where escaping belongs. Replacing `&` first matters: doing it last would turn the `&lt;` you just produced into `&amp;lt;`. Text that already contains `&lt;` is user data and correctly becomes `&amp;lt;`.',
    skills: ['injection-defense', 'recursion'],
  }),
  drill({
    slug: 'class-ops', title: 'Simulate classList',
    prompt: 'Export `applyClassOps(className, ops)`. Parse `className` into unique classes in order (split on whitespace). Apply each op: `["add", name]`, `["remove", name]`, `["toggle", name]`, or `["toggle", name, force]` (force `true` means ensure present, `false` means ensure absent). Added classes go at the end. Return the classes joined by single spaces.',
    fn: 'applyClassOps', params: 'className, ops',
    sol: code`
      export function applyClassOps(className, ops) {
        const list = [];
        for (const c of className.split(/\\s+/)) if (c && !list.includes(c)) list.push(c);
        const add = (n) => { if (!list.includes(n)) list.push(n); };
        const remove = (n) => { const i = list.indexOf(n); if (i >= 0) list.splice(i, 1); };
        for (const [op, name, force] of ops) {
          if (op === 'add') add(name);
          else if (op === 'remove') remove(name);
          else if (op === 'toggle') {
            const want = force === undefined ? !list.includes(name) : force;
            if (want) add(name); else remove(name);
          }
        }
        return list.join(' ');
      }`,
    cases: [
      [['a b', [['add', 'c'], ['remove', 'a'], ['toggle', 'b'], ['toggle', 'd', true]]], 'c d'],
      [['  item  item done ', []], 'item done'],
      [['x', [['toggle', 'x', true], ['add', 'x']]], 'x'],
      [['x y', [['toggle', 'y', false], ['toggle', 'z', false], ['toggle', 'x']]], ''],
      [['', [['add', 'a'], ['add', 'b'], ['remove', 'a'], ['add', 'a']]], 'b a'],
    ],
    hints: ['Normalize first: drop empty strings and duplicates.', 'With a `force` argument, toggle becomes "add" or "remove".'],
    why: '`classList` treats the class attribute as an ordered set of tokens. Working on a list instead of the raw string avoids duplicate classes and the classic `className.replace("a", "")` bug, which also mangles a class named `bar`.',
    skills: ['dom-events'],
  }),
  drill({
    slug: 'dataset', title: 'Simulate element.dataset',
    prompt: 'Export `dataset(attrs)`: return an object with one entry per `data-*` attribute. Strip the `data-` prefix and convert each `-letter` to the uppercase letter (`data-user-id` → `userId`). Ignore other attributes. Values stay strings.',
    fn: 'dataset', params: 'attrs',
    sol: code`
      export function dataset(attrs) {
        const out = {};
        for (const [name, value] of Object.entries(attrs)) {
          if (!name.startsWith('data-')) continue;
          const key = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          out[key] = value;
        }
        return out;
      }`,
    cases: [
      [[{ 'data-id': '7', class: 'row' }], { id: '7' }],
      [[{ 'data-user-id': '42', 'data-sort-dir': 'asc' }], { userId: '42', sortDir: 'asc' }],
      [[{ id: 'x', title: 'data-no' }], {}],
      [[{ 'data-a-b-c': '1' }], { aBC: '1' }],
    ],
    hints: ['A regex replace with a function can uppercase the letter after each dash.', "Keep the keys that start with `data-`, drop that prefix, then `name.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase())`."],
    why: '`data-*` attributes are the standard place to stash ids and actions for delegated handlers. The browser exposes them through `dataset` with camelCase keys, so `data-user-id` is read as `el.dataset.userId`.',
    skills: ['dom-events', 'regex-basics'],
  }),
  parsonsEx({
    slug: 'parsons-h', title: 'The h() helper',
    prompt: 'Arrange the lines into `h(tag, attrs, ...children)`, which flattens children, skips `null` and `false`, and wraps strings as text nodes.',
    lines: [
      'function h(tag, attrs, ...children) {',
      '  const node = { tag, attrs, children: [] };',
      '  for (const child of children.flat()) {',
      '    if (child === null || child === false) continue;',
      "    node.children.push(typeof child === 'string' ? { text: child } : child);",
      '  }',
      '  return node;',
      '}',
    ],
    distractors: ['  for (const child of children) {'],
    hints: ['`items.map(...)` passes an array as one child.'],
    explanation: 'Flattening first lets callers pass mapped arrays, and the `continue` guard drops conditional `false`/`null` values before anything is pushed. Without `.flat()` an array would be pushed as if it were an element.',
    skills: ['react-rendering'],
  }),
  spotEx({
    slug: 'spot-escape-order', title: 'Double-escaped output',
    prompt: '`toHTML({ text: "a < b" })` returns `"a &amp;lt; b"`, which displays as `a &lt; b`. Click the buggy line.',
    code: code`
      function escapeText(s) {
        return s
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/&/g, '&amp;');
      }
      function toHTML(node) {
        if ('text' in node) return escapeText(node.text);
        return '<' + node.tag + '>' + node.children.map(toHTML).join('') + '</' + node.tag + '>';
      }`,
    bugLines: [5],
    hints: ['Trace "a < b" through the three replacements in order.'],
    explanation: 'After line 3 the string is `a &lt; b`; line 5 then escapes the ampersand that line 3 just created. The `&` replacement must run first, before any entity is introduced.',
    skills: ['debugging', 'injection-defense'],
  }),
  fillEx({
    slug: 'fill-create-nodes', title: 'Build a row with DOM methods',
    prompt: 'Complete the code with real DOM methods and properties so user data is never parsed as HTML.',
    template: "const li = document.___('li');\nli.___ = user.name;              // inert text\nli.___('data-id', String(user.id));\nlist.___(li);",
    blanks: [['createElement'], ['textContent', 'innerText'], ['setAttribute'], ['append', 'appendChild']],
    hints: ['One creates, one sets text, one sets an attribute, one inserts.'],
    explanation: '`createElement` makes the node, `textContent` fills it with a text node (never parsed), `setAttribute` stores a string attribute, and `append` or `appendChild` inserts it into the list.',
    skills: ['injection-defense'],
  }),
  drill({
    slug: 'serialize', title: 'Challenge: a careful serializer', difficulty: 3,
    prompt: [
      'Export `serialize(node)`, an upgraded `toHTML`:',
      '- Text is escaped (`&`, `<`, `>`). Attribute values are escaped the same way plus `"`.',
      '- **Void elements** (`br`, `hr`, `img`, `input`, `meta`, `link`) are written as `<img ...>` with no closing tag, and their children are ignored.',
      '- **Boolean attributes**: value `true` writes just the name (` disabled`); `false` or `null` leaves the attribute out.',
      '- Event-handler attributes (names starting with `on`, any case) are always dropped.',
      '- Other values are converted with `String` and written as `name="value"`, in object order.',
    ].join('\n'),
    fn: 'serialize', params: 'node',
    sol: code`
      const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link']);
      const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const escAttr = (s) => escText(s).replace(/"/g, '&quot;');
      function attrString(attrs) {
        let out = '';
        for (const [k, v] of Object.entries(attrs)) {
          if (/^on/i.test(k) || v === false || v === null) continue;
          out += v === true ? ' ' + k : ' ' + k + '="' + escAttr(String(v)) + '"';
        }
        return out;
      }
      export function serialize(node) {
        if ('text' in node) return escText(node.text);
        const open = '<' + node.tag + attrString(node.attrs) + '>';
        if (VOID.has(node.tag)) return open;
        return open + node.children.map(serialize).join('') + '</' + node.tag + '>';
      }`,
    cases: [
      [[el('p', {}, 'a', el('br', {}), 'b')], '<p>a<br>b</p>'],
      [[el('input', { type: 'checkbox', checked: true, disabled: false, value: 3 })], '<input type="checkbox" checked value="3">'],
      [[el('img', { src: 'x.png', onerror: 'alert(1)', ONLOAD: 'x()', alt: 'A "cat"' }, 'ignored')], '<img src="x.png" alt="A &quot;cat&quot;">'],
      [[el('button', { disabled: null, title: '<b>' }, '1 < 2 & 3')], '<button title="&lt;b&gt;">1 &lt; 2 &amp; 3</button>'],
      [[el('ul', {}, el('li', { hidden: true }, 'x'))], '<ul><li hidden>x</li></ul>'],
    ],
    hints: ['Write `attrString(attrs)` separately from the element logic.', 'Check the void set before writing children or a closing tag.', '`/^on/i` matches handler names in any case.'],
    why: 'Real serializers have to know which elements are void and how boolean attributes work, or they produce HTML the parser reads differently. Dropping `on*` attributes at the serializer is a last line of defense; the safer habit is never to put handlers in attributes at all and use `addEventListener` instead.',
    skills: ['injection-defense', 'recursion'],
  }),
  drill({
    slug: 'safe-attrs', title: 'Guard attributes before setting them',
    prompt: [
      'Export `safeAttrs(attrs)`, which prepares data-driven attributes for `setAttribute`. Return a new object that:',
      '- drops any name starting with `on` (any case);',
      '- drops `href`, `src`, and `action` when the value, lowercased and with all whitespace removed, starts with `javascript:`;',
      '- turns `true` into `""` (present) and drops `false` and `null` (absent);',
      '- converts every other value with `String`.',
    ].join('\n'),
    fn: 'safeAttrs', params: 'attrs',
    sol: code`
      const URL_ATTRS = ['href', 'src', 'action'];
      export function safeAttrs(attrs) {
        const out = {};
        for (const [k, v] of Object.entries(attrs)) {
          if (/^on/i.test(k) || v === false || v === null) continue;
          if (URL_ATTRS.includes(k) && String(v).toLowerCase().replace(/\\s+/g, '').startsWith('javascript:')) continue;
          out[k] = v === true ? '' : String(v);
        }
        return out;
      }`,
    cases: [
      [[{ href: 'javascript:alert(1)', title: 'x' }], { title: 'x' }],
      [[{ href: '  Java Script:void(0)' }], {}],
      [[{ onclick: 'go()', OnMouseOver: 'x', id: 'a' }], { id: 'a' }],
      [[{ disabled: true, hidden: false, checked: null, tabindex: 0 }], { disabled: '', tabindex: '0' }],
      [[{ href: '/javascript:guide', src: 'img.png', 'data-js': 'javascript:' }], { href: '/javascript:guide', src: 'img.png', 'data-js': 'javascript:' }],
    ],
    hints: ['Normalize the URL value before checking its scheme.', 'Only URL-bearing attributes get the scheme check.'],
    why: 'Data that ends up in attributes is a second injection path besides markup. Handler attributes run code, and URL attributes can run code through the `javascript:` scheme, which browsers accept with odd spacing and casing. Normalizing before checking closes those gaps, while the boolean rules mirror how presence-based attributes work.',
    skills: ['injection-defense'],
    reviewOf: `${C}/building-nodes/serialize`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const keyed = lesson('keyed-lists', 'Keyed Updates, Batching and Big Lists', `
## Updating a list without losing state

Re-rendering a list by throwing away every \`<li>\` and building new ones is simple, but it has costs. Focus is lost, a half-typed input is cleared, checkbox state disappears, and the browser does extra layout work. Real UIs **reconcile**: they compare the old list with the new one and change only what is different.

To compare, each item needs a stable **key**, usually its database id. With keys, the reconciler knows that the row for \`id: 7\` is the same row even if it moved from position 3 to position 0.

### Why index keys break

If you key rows by their **index**, removing the first item shifts every key. Row 0 now holds what used to be row 1's data. The reconciler reuses the old DOM node for row 0, *including its checkbox state*, and attaches it to the wrong item.

### Worked example: a simple keyed patch

Old keys \`[a, b, c]\`, new keys \`[c, a, d]\`:

\`\`\`text
1. remove b            (in old, not in new)      dom: [a, c]
2. position 0 wants c, finds a  -> move c to 0  dom: [c, a]
3. position 1 wants a, finds a  -> keep
4. position 2 wants d, missing  -> insert d     dom: [c, a, d]
\`\`\`

Every surviving node (\`a\`, \`c\`) is reused, so its state survives. Production libraries go further and use a longest increasing subsequence to minimize moves, but the idea is the same.

### Batching and big lists

- Changing the live DOM many times in a row can force repeated **layout** (style and geometry recalculation), especially if you **read** geometry such as \`offsetHeight\` between writes. Group reads first, then writes.
- Build new nodes in a \`DocumentFragment\` and insert it once.
- For 10,000 rows, render only the rows in view. This is **virtualization**: compute the visible index range from \`scrollTop\` and the row height.

### Common mistakes

- Using array indexes as keys for lists that can reorder, insert, or delete.
- Duplicate keys, which make the reconciler match the wrong rows.
- Measuring an element inside the same loop that resizes elements (layout thrashing).
`, [
  quiz({
    slug: 'quiz-index-keys',
    prompt: 'A list keyed by array index shows three rows with checkboxes; the first is checked. You delete the first row. What does the user most likely see?',
    options: ['The new first row (formerly second) appears checked', 'Both remaining rows are unchecked, as expected after a delete', 'All rows become checked', 'An error about duplicate keys'],
    answer: 0,
    hints: ['After deletion, which key does the formerly second row get?'],
    explanation: 'Index keys follow positions, not items. Key 0 still exists after the delete, so its DOM node, including the checked box, is reused for the item that moved into position 0. Stable ids as keys keep state with the right item.',
    skills: ['react-rendering'],
  }),
  flashcard({
    slug: 'card-fragment',
    front: 'What is a `DocumentFragment` and why use one when rendering a list?',
    back: 'A lightweight container node that is not part of the page. You append many nodes to it, then insert it once. Its children move into the DOM in one operation, and the fragment ends up empty.',
    explanation: 'Batching insertions into one live-DOM change avoids repeated style and layout work. `element.replaceChildren(fragment)` swaps a whole list in one call.',
    skills: ['react-rendering'],
  }),
  stepsEx({
    slug: 'worked-virtual-window',
    title: 'Which rows are visible?',
    prompt: 'A list has 10,000 rows of 20px each in a 100px-tall scroll box. The user has scrolled to `scrollTop = 250`. Render only what is needed.',
    steps: [
      { text: 'The first visible row is the one whose top is at or above the scroll position: `Math.floor(scrollTop / rowHeight)`.',
        question: 'What is the first visible row index?', options: ['12', '13', '250'], answer: 0 },
      { text: '`Math.floor(250 / 20) = 12`. Row 12 spans 240–260px, so it is partly visible. The view ends at `250 + 100 = 350px`.',
        question: 'Using `Math.ceil(350 / 20)` as the exclusive end, which rows are rendered?', options: ['12 to 17 (end 18)', '12 to 16 (end 17)', '0 to 17'], answer: 0 },
      { text: '`Math.ceil(17.5) = 18`, so rows 12–17 are rendered. To avoid blank flashes while scrolling, add an **overscan** of a few rows on each side, clamped to `[0, total]`.',
        question: 'Where must the first rendered row be placed so it lines up with the scrollbar?', options: ['At the top of the box', 'Offset by `start * rowHeight` pixels', 'Offset by `scrollTop` pixels from the top'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction visibleRange(scrollTop, viewport, rowHeight, total, overscan) {\n  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);\n  const end = Math.min(total, Math.ceil((scrollTop + viewport) / rowHeight) + overscan);\n  return { start, end, offsetY: start * rowHeight };\n}\n```\n\nA spacer of `total * rowHeight` pixels keeps the scrollbar honest.' },
    ],
    hints: ['Divide pixel positions by the row height.'],
    explanation: 'Virtualization converts pixels to row indexes: floor for the first partly visible row, ceil for the exclusive end. Offsetting the rendered block by `start * rowHeight` keeps rows at their true positions, and overscan hides rendering lag.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'duplicate-keys', title: 'Find duplicate keys', difficulty: 1,
    prompt: 'Export `duplicateKeys(items)`: given items with an `id`, return the ids that appear more than once, each listed once, in the order of their first appearance.',
    fn: 'duplicateKeys', params: 'items',
    sol: code`
      export function duplicateKeys(items) {
        const counts = new Map();
        for (const { id } of items) counts.set(id, (counts.get(id) || 0) + 1);
        return [...counts].filter(([, n]) => n > 1).map(([id]) => id);
      }`,
    cases: [
      [[[{ id: 1 }, { id: 2 }, { id: 1 }, { id: 3 }, { id: 2 }, { id: 1 }]], [1, 2]],
      [[[{ id: 'a' }, { id: 'b' }]], []],
      [[[{ id: 'z' }, { id: 'y' }, { id: 'y' }, { id: 'z' }]], ['z', 'y']],
      [[[]], []],
    ],
    hints: ['A `Map` remembers insertion order.'],
    why: 'Duplicate keys break reconciliation because two rows claim the same identity. Counting with a `Map` keeps first-appearance order, which makes the warning point at the earliest offender.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'keyed-diff', title: 'Removed, added, kept',
    prompt: 'Export `keyedDiff(oldKeys, newKeys)` returning `{ removed, added, kept }`: keys only in the old list (old order), keys only in the new list (new order), and keys in both (new order).',
    fn: 'keyedDiff', params: 'oldKeys, newKeys',
    sol: code`
      export function keyedDiff(oldKeys, newKeys) {
        const oldSet = new Set(oldKeys);
        const newSet = new Set(newKeys);
        return {
          removed: oldKeys.filter((k) => !newSet.has(k)),
          added: newKeys.filter((k) => !oldSet.has(k)),
          kept: newKeys.filter((k) => oldSet.has(k)),
        };
      }`,
    cases: [
      [[['a', 'b', 'c'], ['c', 'a', 'd']], { removed: ['b'], added: ['d'], kept: ['c', 'a'] }],
      [[[], ['x']], { removed: [], added: ['x'], kept: [] }],
      [[[1, 2, 3], [1, 2, 3]], { removed: [], added: [], kept: [1, 2, 3] }],
      [[['a', 'b'], []], { removed: ['a', 'b'], added: [], kept: [] }],
    ],
    hints: ['Build a `Set` of each list for fast membership checks.', "`removed` filters `oldKeys` by `!newSet.has(k)`, `added` filters `newKeys` by `!oldSet.has(k)`, and `kept` filters `newKeys` by `oldSet.has(k)`."],
    why: 'The first step of any keyed reconciliation is classifying keys. Sets make each lookup constant time, so the diff is linear in the list sizes instead of quadratic.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'index-key-state', title: 'Index keys versus id keys',
    prompt: [
      'Simulate where checkbox state ends up after deleting one row. Export `stateAfterRemove(ids, checkedIds, removeId, keyBy)`.',
      'Each rendered row holds its own checkbox state. With `keyBy === "id"`, state belongs to the item. With `keyBy === "index"`, state belongs to the **position**: after the delete, row `i` keeps whatever state position `i` had before, and the last position is discarded.',
      'Return `[id, checked]` pairs for the remaining rows in order.',
    ].join('\n\n'),
    fn: 'stateAfterRemove', params: 'ids, checkedIds, removeId, keyBy',
    sol: code`
      export function stateAfterRemove(ids, checkedIds, removeId, keyBy) {
        const remaining = ids.filter((id) => id !== removeId);
        if (keyBy === 'id') return remaining.map((id) => [id, checkedIds.includes(id)]);
        const byPosition = ids.map((id) => checkedIds.includes(id));
        return remaining.map((id, i) => [id, byPosition[i]]);
      }`,
    cases: [
      [[['a', 'b', 'c'], ['a'], 'a', 'id'], [['b', false], ['c', false]]],
      [[['a', 'b', 'c'], ['a'], 'a', 'index'], [['b', true], ['c', false]]],
      [[['a', 'b', 'c'], ['c'], 'b', 'index'], [['a', false], ['c', false]]],
      [[['a', 'b', 'c'], ['c'], 'b', 'id'], [['a', false], ['c', true]]],
      [[['a', 'b', 'c'], ['b'], 'c', 'index'], [['a', false], ['b', true]]],
    ],
    hints: ['For index keys, record the checked state per position before the delete.', "With `keyBy === 'id'` the answer is `checkedIds` without `removeId`. With index keys, the rows that stay in place keep the checked state of their position, so the item that moves up into a checked slot looks checked."],
    why: 'With index keys, deleting an early row shifts data under the existing nodes. The state stays where it was and now describes a different item. Deleting the last row is harmless, which is why this bug often slips through manual testing.',
    skills: ['react-rendering'],
  }),
  drill({
    slug: 'visible-range', title: 'Virtualize a long list',
    prompt: 'Export `visibleRange(scrollTop, viewportHeight, rowHeight, total, overscan)` returning `{ start, end, offsetY }`: `start = floor(scrollTop / rowHeight) - overscan`, `end = ceil((scrollTop + viewportHeight) / rowHeight) + overscan` (exclusive), both clamped to `[0, total]`, and `offsetY = start * rowHeight`.',
    fn: 'visibleRange', params: 'scrollTop, viewportHeight, rowHeight, total, overscan',
    sol: code`
      export function visibleRange(scrollTop, viewportHeight, rowHeight, total, overscan) {
        const start = Math.min(total, Math.max(0, Math.floor(scrollTop / rowHeight) - overscan));
        const end = Math.min(total, Math.max(0, Math.ceil((scrollTop + viewportHeight) / rowHeight) + overscan));
        return { start, end, offsetY: start * rowHeight };
      }`,
    cases: [
      [[0, 100, 20, 1000, 0], { start: 0, end: 5, offsetY: 0 }],
      [[250, 100, 20, 1000, 2], { start: 10, end: 20, offsetY: 200 }],
      [[19900, 100, 20, 1000, 3], { start: 992, end: 1000, offsetY: 19840 }],
      [[0, 100, 20, 0, 2], { start: 0, end: 0, offsetY: 0 }],
      [[30, 50, 10, 4, 1], { start: 2, end: 4, offsetY: 20 }],
    ],
    hints: ['Floor for the first row, ceil for the exclusive end.', 'Clamp after adding overscan.'],
    why: 'Only `end - start` rows exist in the DOM no matter how long the list is. Clamping prevents negative indexes at the top and phantom rows past the end, and `offsetY` positions the rendered slice where the full list would have it.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'forced-layouts', title: 'Count forced layouts',
    prompt: 'Export `forcedLayouts(ops)`. `ops` is a sequence of `"write"` (changes styles or DOM) and `"read"` (asks for geometry like `offsetHeight`). A write makes layout dirty; a read while layout is dirty forces a synchronous layout and makes it clean. Return the number of forced layouts.',
    fn: 'forcedLayouts', params: 'ops',
    sol: code`
      export function forcedLayouts(ops) {
        let dirty = false;
        let count = 0;
        for (const op of ops) {
          if (op === 'write') dirty = true;
          else if (op === 'read' && dirty) { count++; dirty = false; }
        }
        return count;
      }`,
    cases: [
      [[['write', 'read', 'write', 'read']], 2],
      [[['write', 'write', 'read', 'read']], 1],
      [[['read', 'read', 'write']], 0],
      [[[]], 0],
      [[['read', 'write', 'read', 'read', 'write', 'write', 'read']], 2],
    ],
    hints: ['Track one boolean: is layout dirty right now?', "A `write` sets `dirty = true`. A `read` while dirty counts one forced layout and sets `dirty = false`; a read on a clean layout costs nothing."],
    why: 'Interleaving reads and writes forces the browser to recalculate layout again and again (layout thrashing). Grouping all reads before all writes brings the count down to at most one, which is why batching libraries split work into a read phase and a write phase.',
    skills: ['dom-events'],
  }),
  parsonsEx({
    slug: 'parsons-fragment', title: 'Render through a fragment',
    prompt: 'Arrange the lines into `renderList(list, todos)`, which builds every row off-page and swaps them into the list in one operation.',
    lines: [
      'function renderList(list, todos) {',
      '  const frag = document.createDocumentFragment();',
      '  for (const todo of todos) {',
      "    const li = frag.appendChild(document.createElement('li'));",
      '    li.textContent = todo.title;',
      '  }',
      '  list.replaceChildren(frag);',
      '}',
    ],
    distractors: ['    li.innerHTML = todo.title;'],
    hints: ['The live list is touched exactly once, at the end.'],
    explanation: 'Rows are built in the fragment, which is not on the page (`appendChild` returns the new `<li>`), and `replaceChildren` inserts them in one live update. The distractor uses `innerHTML`, which would parse titles as markup.',
    skills: ['injection-defense'],
  }),
  spotEx({
    slug: 'spot-layout-thrash', title: 'A slow resize loop',
    prompt: 'With 2,000 boxes, `resizeAll` takes seconds and the profiler shows a forced layout on every iteration. Click the line that forces it.',
    code: code`
      function resizeAll(boxes) {
        for (const box of boxes) {
          box.style.width = '100px';
          const height = box.offsetHeight;
          box.style.height = height + 'px';
        }
      }`,
    bugLines: [4],
    hints: ['Which line asks the browser for geometry right after a style change?'],
    explanation: 'Line 4 reads `offsetHeight` right after line 3 (and the previous iteration\'s line 5) changed styles, so the browser must recalculate layout each time. Read all the heights in one loop, then write all the styles in a second loop.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-list-techniques', title: 'List rendering techniques',
    prompt: 'Match each technique with the problem it solves.',
    pairs: [
      ['Stable keys (ids)', 'Row state stays with the right item'],
      ['`DocumentFragment`', 'Many inserts become one live update'],
      ['Virtualization', 'Ten thousand rows without ten thousand nodes'],
      ['Reads before writes', 'Avoids repeated forced layout'],
      ['`textContent`', 'User text never parsed as markup'],
    ],
    explanation: 'Each technique targets a different cost: identity (keys), live-DOM churn (fragments), node count (virtualization), layout recalculation (read/write batching), and safety (text nodes).',
    skills: ['react-rendering'],
  }),
  drill({
    slug: 'keyed-patch', title: 'Challenge: plan a keyed patch', difficulty: 3,
    prompt: [
      'Export `keyedPatch(oldKeys, newKeys)` returning a list of operations that turns the old order into the new one while reusing kept nodes:',
      '1. First, for each old key missing from the new list (old order): `{ op: "remove", key }`. Work on a copy `dom` of the old keys without the removed ones.',
      '2. Then for each index `i` of `newKeys`: if `dom[i]` is already the key, do nothing. Else if the key is somewhere in `dom`, emit `{ op: "move", key, index: i }` and move it to position `i`. Otherwise emit `{ op: "insert", key, index: i }` and insert it at `i`.',
    ].join('\n\n'),
    fn: 'keyedPatch', params: 'oldKeys, newKeys',
    sol: code`
      export function keyedPatch(oldKeys, newKeys) {
        const keep = new Set(newKeys);
        const ops = [];
        for (const k of oldKeys) if (!keep.has(k)) ops.push({ op: 'remove', key: k });
        const dom = oldKeys.filter((k) => keep.has(k));
        newKeys.forEach((key, i) => {
          if (dom[i] === key) return;
          const at = dom.indexOf(key);
          if (at >= 0) {
            dom.splice(at, 1);
            dom.splice(i, 0, key);
            ops.push({ op: 'move', key, index: i });
          } else {
            dom.splice(i, 0, key);
            ops.push({ op: 'insert', key, index: i });
          }
        });
        return ops;
      }`,
    cases: [
      [[['a', 'b', 'c'], ['c', 'a', 'd']], [{ op: 'remove', key: 'b' }, { op: 'move', key: 'c', index: 0 }, { op: 'insert', key: 'd', index: 2 }]],
      [[['a', 'b', 'c', 'd'], ['d', 'a', 'b', 'c']], [{ op: 'move', key: 'd', index: 0 }]],
      [[['a', 'b', 'c', 'd'], ['b', 'c', 'd', 'a']], [{ op: 'move', key: 'b', index: 0 }, { op: 'move', key: 'c', index: 1 }, { op: 'move', key: 'd', index: 2 }]],
      [[[], ['x', 'y']], [{ op: 'insert', key: 'x', index: 0 }, { op: 'insert', key: 'y', index: 1 }]],
      [[['x', 'y'], []], [{ op: 'remove', key: 'x' }, { op: 'remove', key: 'y' }]],
      [[['a', 'b'], ['a', 'b']], []],
      [[['a', 'b', 'c'], ['a', 'x', 'c']], [{ op: 'remove', key: 'b' }, { op: 'insert', key: 'x', index: 1 }]],
    ],
    hints: ['Emit all removes first, then walk the new keys with a mutable copy of the surviving old order.', 'A move is "take it out of its current spot, splice it in at i".', 'Inserting shifts later items right, which the next comparisons must see.'],
    why: 'This is the insertBefore walk that simple virtual-DOM libraries use. Every surviving key keeps its node, so state survives, and the plan is applied left to right so each position is final once visited. Rotating the first item to the end costs three moves here; libraries that compute a longest increasing subsequence would move only `a`, which is the optimization they add on top.',
    skills: ['react-rendering', 'data-transformation'],
  }),
  tested({
    slug: 'reconcile-rows', title: 'Reuse rows by key',
    prompt: [
      'Export `reconcile(rows, items, createRow)`. `rows` are the currently rendered row objects, each with a `key` and an `item` (plus any state, like `checked`). `items` is the new data; an item\'s key is its `id`.',
      'Return the new array of rows in `items` order. For a key that already has a row, **reuse that same row object** and set `row.item` to the new item. Otherwise call `createRow(item)` to make a new one. Rows whose keys disappeared are simply left out.',
    ].join('\n\n'),
    fn: 'reconcile', params: 'rows, items, createRow',
    sol: code`
      export function reconcile(rows, items, createRow) {
        const byKey = new Map(rows.map((r) => [r.key, r]));
        return items.map((item) => {
          const row = byKey.get(item.id);
          if (!row) return createRow(item);
          row.item = item;
          return row;
        });
      }`,
    pre: `const made = []; const createRow = (item) => { const r = { key: item.id, item, checked: false }; made.push(r); return r; };
const ra = { key: 'a', item: { id: 'a', title: 'A' }, checked: true };
const rb = { key: 'b', item: { id: 'b', title: 'B' }, checked: false };`,
    tests: [
      ['kept rows keep their identity and state', `const out = mod.reconcile([ra, rb], [{ id: 'b', title: 'B2' }, { id: 'a', title: 'A' }], createRow);
assert.equal(out[0], rb); assert.equal(out[1], ra); assert.equal(out[1].checked, true); assert.equal(made.length, 0);`],
      ['kept rows get the new item', `const fresh = { id: 'a', title: 'A!' }; const out = mod.reconcile([ra], [fresh], createRow); assert.equal(out[0].item, fresh);`],
      ['new keys create rows, removed keys vanish', `const out = mod.reconcile([ra, rb], [{ id: 'c', title: 'C' }, { id: 'a', title: 'A' }], createRow);
assert.equal(out.length, 2); assert.equal(made.length, 1); assert.equal(out[0], made[0]); assert.equal(out[1], ra);`],
      ['empty new list', `assert.deepStrictEqual(mod.reconcile([ra, rb], [], createRow), []);`],
    ],
    hints: ['Index the old rows in a `Map` by key.', "For each new item, reuse the old row with that key (updating its `item`) or call `createRow(item)`; old rows whose key is gone are dropped."],
    why: 'Reusing the same object for the same key is what keeps per-row state (checked boxes, focus, typed text) attached to the right item. The `Map` lookup makes the match independent of position, which is exactly what index keys fail to do.',
    skills: ['react-rendering'],
    reviewOf: `${C}/keyed-lists/keyed-patch`,
  }),
]);

export default module_('rendering', 'Rendering Lists Safely', [building, keyed]);
