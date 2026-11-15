import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { el, drill } from './_kit.mjs';

const C = 'dom-browser/dom-tree';

// Shared trees. Elements are { tag, attrs, children }, text nodes are { text }.
const LIST = el('div', { id: 'app' },
  el('h1', { id: 'title' }, 'Groceries'),
  el('ul', { id: 'list', class: 'items' },
    el('li', { id: 'i1', class: 'item done' }, 'Milk'),
    el('li', { id: 'i2', class: 'item' }, 'Bread ', el('b', { id: 'b1' }, 'fresh')),
  ),
);
const SPACED = el('ul', { id: 'menu' }, '\n  ', el('li', { id: 'a' }, 'Home'), '\n  ', el('li', { id: 'b' }, 'About'), '\n');
const LEAF = el('p', { id: 'solo' });
const DEEP = el('section', { id: 's' }, el('div', { id: 'd1' }, el('div', { id: 'd2' }, el('span', { id: 'sp' }, 'x'))), el('p', { id: 'p1' }, 'y'));

// ---------------------------------------------------------------- Lesson 1

const nodeModel = lesson('node-model', 'Nodes, Elements and Text', `
## The page is a tree of nodes

When a browser parses HTML it builds the **DOM** (Document Object Model): a tree of node objects your JavaScript can read and change. Two kinds of node matter most:

- **Element nodes** such as \`<ul>\` or \`<li>\`. They have a tag name, attributes, and children.
- **Text nodes**, which hold the characters between tags. They have no children and no attributes.

Node has no \`document\`, so this course models the DOM honestly with plain objects. An element is \`{ tag, attrs, children }\` and a text node is \`{ text }\`. The shapes are simpler than the real ones, but the tree logic is the same logic the browser runs.

### Whitespace is text too

\`\`\`html
<ul>
  <li>Home</li>
</ul>
\`\`\`

The \`<ul>\` has **three** child nodes: a text node holding a newline and two spaces, the \`<li>\`, and another whitespace text node. In the real DOM, \`ul.childNodes\` includes all three, while \`ul.children\` lists only the element. Many "why is my first child undefined?" bugs come from forgetting those whitespace nodes.

### Worked example: textContent

\`textContent\` returns all the text inside a node, in document order. It is a recursive walk:

\`\`\`js
function textContent(node) {
  if ('text' in node) return node.text;          // a text node is its own text
  return node.children.map(textContent).join(''); // an element joins its children
}
\`\`\`

1. Line 2 is the **base case**. A text node has no children, so it returns its own characters.
2. Line 3 is the **recursive case**. An element asks each child for its text and joins the pieces with no separator.
3. For \`<li>Bread <b>fresh</b></li>\` the result is \`"Bread " + "fresh"\`, which gives \`"Bread fresh"\`.

Most tree exercises in this course follow the same shape: handle the text node, then recurse over \`children\`.

### Common mistakes

- Treating every child as an element and reading \`child.tag\` on a text node, which gives \`undefined\`.
- Recursing only into the first child, or returning inside the loop.
- Mutating the tree while you walk it. Build a new tree instead.
`, [
  quiz({
    slug: 'quiz-child-count',
    prompt: 'How many child **nodes** does this `<ul>` have?\n\n```html\n<ul>\n  <li>A</li>\n</ul>\n```',
    options: ['1', '2', '3', '0'],
    answer: 2,
    hints: ['The newline and spaces before and after the `<li>` are characters too.'],
    explanation: 'There is a whitespace text node before the `<li>`, the `<li>` element itself, and a whitespace text node after it. `childNodes` has 3 entries; `children` (elements only) has 1.',
    skills: ['dom-events'],
  }),
  outputEx({
    slug: 'output-text-content',
    code: code`
      const tree = { tag: 'p', attrs: {}, children: [
        { text: 'Hi ' },
        { tag: 'b', attrs: {}, children: [{ text: 'there' }] },
        { text: '!' },
      ] };
      function textContent(node) {
        if ('text' in node) return node.text;
        return node.children.map(textContent).join('');
      }
      console.log(textContent(tree));
      console.log(tree.children.length);
      console.log(tree.children.filter((c) => 'tag' in c).length);`,
    hints: ['The `<b>` contributes its own text in the middle.'],
    explanation: 'The walk visits "Hi ", then recurses into `<b>` for "there", then "!". The paragraph has 3 child nodes but only 1 of them is an element.',
  }),
  stepsEx({
    slug: 'worked-count-elements',
    title: 'Counting the elements in a tree',
    prompt: 'Goal: write `countElements(node)` that counts element nodes (not text nodes) in a tree, including the root.',
    steps: [
      { text: 'Start with the base case. A text node is `{ text }` and is not an element.',
        question: 'What should `countElements({ text: "hi" })` return?', options: ['0', '1', 'undefined'], answer: 0 },
      { text: 'A text node contributes **0**. An element contributes **1 for itself**, plus whatever its children contribute.',
        question: 'For `<ul><li>A</li><li>B</li></ul>`, what is the total?', options: ['2', '3', '5'], answer: 1 },
      { text: 'The `<ul>` counts 1, each `<li>` counts 1, and the text nodes count 0, so the total is 3. In code, "plus whatever its children contribute" is a sum over the children.',
        question: 'Which expression sums the children?', options: ['`node.children.map(countElements)`, summed with the node itself', '`node.children.reduce((sum, c) => sum + countElements(c), 0)`', '`node.children.length`'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction countElements(node) {\n  if (\'text\' in node) return 0;\n  return 1 + node.children.reduce((sum, c) => sum + countElements(c), 0);\n}\n```\n\n`map` alone would give an array, and `children.length` would count text nodes and miss grandchildren.' },
    ],
    hints: ['Every element counts itself once.'],
    explanation: 'The recursion mirrors the tree: each element adds 1 and delegates the rest to its children, and text nodes stop the recursion with 0. Using `reduce` turns the children\'s counts into one number.',
    skills: ['recursion'],
  }),
  drill({
    slug: 'text-content', title: 'Implement textContent', difficulty: 1,
    prompt: 'Export `textContent(node)`. Return all text inside `node` in document order, joined with no separator. A text node `{ text }` returns its own text.',
    fn: 'textContent', params: 'node',
    sol: code`
      export function textContent(node) {
        if ('text' in node) return node.text;
        return node.children.map(textContent).join('');
      }`,
    cases: [[[LIST], 'GroceriesMilkBread fresh'], [[{ text: 'plain' }], 'plain'], [[LEAF], ''], [[SPACED], '\n  Home\n  About\n']],
    hints: ['Handle the text node first.', 'For an element, map each child to its text and join with an empty string.'],
    why: 'Text nodes are the leaves of the tree, so they are the base case. Elements have no text of their own; their text is the concatenation of their children\'s text, which is exactly what the browser\'s `textContent` getter returns, whitespace included.',
    skills: ['dom-events', 'recursion'],
  }),
  drill({
    slug: 'count-elements', title: 'Count element nodes',
    prompt: 'Export `countElements(node)`: the number of element nodes in the tree, including `node` itself. Text nodes do not count.',
    fn: 'countElements', params: 'node',
    sol: code`
      export function countElements(node) {
        if ('text' in node) return 0;
        return 1 + node.children.reduce((sum, c) => sum + countElements(c), 0);
      }`,
    cases: [[[LIST], 6], [[SPACED], 3], [[LEAF], 1], [[{ text: 'x' }], 0], [[DEEP], 5]],
    hints: ['An element is worth 1 plus the counts of its children.', "A text node returns 0. An element returns `1 + node.children.reduce((sum, child) => sum + countElements(child), 0)`."],
    why: 'Each element adds one for itself and the recursion adds its descendants. Text nodes return 0, so whitespace and words never inflate the count.',
    skills: ['recursion'],
  }),
  drill({
    slug: 'child-elements', title: 'children vs childNodes',
    prompt: 'Export `childElementTags(node)`: the tag names of the **element** children of `node` (not grandchildren), in order. Skip text nodes, like the real `element.children` does.',
    fn: 'childElementTags', params: 'node',
    sol: code`
      export function childElementTags(node) {
        return node.children.filter((c) => 'tag' in c).map((c) => c.tag);
      }`,
    cases: [[[SPACED], ['li', 'li']], [[LIST], ['h1', 'ul']], [[LEAF], []], [[el('li', {}, 'Bread ', el('b', {}, 'x'), ' ', el('i', {}, 'y'))], ['b', 'i']]],
    hints: ['Text nodes have no `tag` property.', "`node.children.filter((c) => c.tag !== undefined).map((c) => c.tag)` looks at direct children only, in order."],
    why: '`childNodes` includes text nodes, including the whitespace between tags; `children` keeps only elements. Filtering on the presence of `tag` reproduces `children`, and only direct children are inspected.',
    skills: ['dom-events'],
  }),
  drill({
    slug: 'tree-depth', title: 'Depth of the element tree',
    prompt: 'Export `treeDepth(node)`: the number of elements on the longest path from `node` down to a leaf element. A lone element has depth 1. Text nodes do not add depth.',
    fn: 'treeDepth', params: 'node',
    sol: code`
      export function treeDepth(node) {
        const kids = node.children.filter((c) => 'tag' in c);
        return 1 + Math.max(0, ...kids.map(treeDepth));
      }`,
    cases: [[[LEAF], 1], [[LIST], 4], [[DEEP], 4], [[SPACED], 2]],
    hints: ['Ignore text children.', 'Use `Math.max(0, ...depths)` so an element with no element children still works.'],
    why: 'Depth is 1 for the node itself plus the deepest child subtree. `Math.max()` with no arguments is `-Infinity`, so seeding it with 0 handles leaf elements.',
    skills: ['recursion'],
  }),
  drill({
    slug: 'strip-whitespace', title: 'Drop whitespace-only text nodes',
    prompt: 'Export `stripWhitespace(node)`: return a **new** tree with every whitespace-only text node removed at any depth. Keep other text nodes exactly as they are (do not trim them). Do not mutate the input.',
    fn: 'stripWhitespace', params: 'node',
    sol: code`
      export function stripWhitespace(node) {
        if ('text' in node) return { text: node.text };
        return {
          tag: node.tag,
          attrs: { ...node.attrs },
          children: node.children
            .filter((c) => !('text' in c) || c.text.trim() !== '')
            .map(stripWhitespace),
        };
      }`,
    cases: [
      [[SPACED], el('ul', { id: 'menu' }, el('li', { id: 'a' }, 'Home'), el('li', { id: 'b' }, 'About'))],
      [[el('p', {}, ' a ', '   ')], el('p', {}, ' a ')],
      [[el('div', {}, el('div', {}, '\n'), ' ')], el('div', {}, el('div', {}))],
    ],
    hints: ['`text.trim() === ""` detects whitespace-only text.', 'Filter the children, then recurse into the ones you keep.'],
    why: 'Pretty-printed HTML is full of whitespace text nodes that rarely matter to scripts. Filtering children and recursing produces a clean copy, and copying `attrs` keeps the original tree untouched.',
    skills: ['immutability', 'recursion'],
  }),
  parsonsEx({
    slug: 'parsons-collect-text', title: 'Collect non-empty text',
    prompt: 'Arrange the lines into `words(node)`, which returns every non-blank text node\'s trimmed text in document order.',
    lines: [
      'function words(node, out = []) {',
      "  if ('text' in node) {",
      '    if (node.text.trim()) out.push(node.text.trim());',
      '    return out;',
      '  }',
      '  for (const child of node.children) words(child, out);',
      '  return out;',
      '}',
    ],
    distractors: ['  for (const child of node.children) return words(child, out);'],
    hints: ['The text-node branch returns early.', 'Returning inside the loop would stop after the first child.'],
    explanation: 'The accumulator `out` is shared by every recursive call, so each text node pushes into one array in document order. The distractor returns from inside the loop, which would visit only the first child.',
    skills: ['recursion'],
  }),
  spotEx({
    slug: 'spot-first-child-only', title: 'Missing text',
    prompt: '`textContent(<li>Bread <b>fresh</b></li>)` returns `"Bread "` instead of `"Bread fresh"`. Click the buggy line.',
    code: code`
      function textContent(node) {
        if ('text' in node) return node.text;
        let out = '';
        for (const child of node.children) {
          return out + textContent(child);
        }
        return out;
      }`,
    bugLines: [5],
    hints: ['How many times does the loop body run?'],
    explanation: 'Line 5 returns during the first iteration, so only the first child is ever visited. It should accumulate with `out += textContent(child)` and let the final `return out` run after the loop.',
    skills: ['debugging', 'recursion'],
  }),
  fillEx({
    slug: 'fill-node-vocab', title: 'Node vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'The characters between tags live in ___ nodes. The real `element.___` property lists only element children, while `childNodes` also includes text. A text node made of spaces and newlines is called a ___ node.',
    blanks: [['text'], ['children'], ['whitespace', 'white-space']],
    hints: ['Think about the two child collections on every element.'],
    explanation: 'Text between tags becomes text nodes. `children` filters to elements, and `childNodes` keeps everything, including whitespace-only text nodes produced by indentation.',
  }),
  drill({
    slug: 'outline', title: 'Challenge: print an outline', difficulty: 3,
    prompt: [
      'Export `outline(node)`: return an array of lines describing the tree, depth first, indenting **2 spaces per level**.',
      '',
      '- An element line is its tag, then `#id` if it has an id, then `.cls` for each class in `attrs.class` (split on whitespace). Example: `li#i1.item.done`.',
      '- A text node line is its **trimmed** text wrapped in double quotes, as `JSON.stringify` writes it. Skip text nodes that are blank after trimming.',
    ].join('\n'),
    fn: 'outline', params: 'node',
    sol: code`
      function label(node) {
        let s = node.tag;
        if (node.attrs.id) s += '#' + node.attrs.id;
        for (const c of (node.attrs.class || '').split(/\\s+/)) if (c) s += '.' + c;
        return s;
      }
      export function outline(node, depth = 0, out = []) {
        const pad = '  '.repeat(depth);
        if ('text' in node) {
          const t = node.text.trim();
          if (t) out.push(pad + JSON.stringify(t));
          return out;
        }
        out.push(pad + label(node));
        for (const c of node.children) outline(c, depth + 1, out);
        return out;
      }`,
    cases: [
      [[LIST], ['div#app', '  h1#title', '    "Groceries"', '  ul#list.items', '    li#i1.item.done', '      "Milk"', '    li#i2.item', '      "Bread"', '      b#b1', '        "fresh"']],
      [[SPACED], ['ul#menu', '  li#a', '    "Home"', '  li#b', '    "About"']],
      [[el('p', { class: '  lead   big ' }, '  ')], ['p.lead.big']],
      [[LEAF], ['p#solo']],
    ],
    hints: ['Write a small `label(node)` helper first.', 'Pass `depth` down the recursion and build the indent with `"  ".repeat(depth)`.', 'Splitting `"  lead   big "` on whitespace yields empty strings; skip them.'],
    why: 'The outline is a pre-order walk: a node prints before its children, and depth controls the indent. The label helper isolates the selector-like formatting, and filtering empty class names handles messy `class` attributes.',
    skills: ['recursion'],
  }),
  drill({
    slug: 'node-stats', title: 'One walk, three numbers',
    prompt: 'Export `nodeStats(node)` returning `{ elements, texts, maxDepth }`: the count of element nodes, the count of text nodes (blank ones included), and the element depth as in `treeDepth` (a lone element is 1; a lone text node has depth 0).',
    fn: 'nodeStats', params: 'node',
    sol: code`
      export function nodeStats(node) {
        if ('text' in node) return { elements: 0, texts: 1, maxDepth: 0 };
        const stats = { elements: 1, texts: 0, maxDepth: 1 };
        for (const c of node.children) {
          const s = nodeStats(c);
          stats.elements += s.elements;
          stats.texts += s.texts;
          stats.maxDepth = Math.max(stats.maxDepth, 1 + s.maxDepth);
        }
        return stats;
      }`,
    cases: [[[LIST], { elements: 6, texts: 4, maxDepth: 4 }], [[SPACED], { elements: 3, texts: 5, maxDepth: 2 }], [[{ text: 'a' }], { elements: 0, texts: 1, maxDepth: 0 }], [[LEAF], { elements: 1, texts: 0, maxDepth: 1 }]],
    hints: ['Have each call return all three numbers and combine the children\'s results.', "A text node returns `{ elements: 0, texts: 1, maxDepth: 0 }`. An element adds 1 to the children's element total, sums their texts, and uses `1 + max(child depths)`."],
    why: 'Returning a small summary object from each recursive call lets one walk compute several facts at once. A text child returns depth 0, so `1 + 0` keeps the parent at its own depth.',
    skills: ['recursion'],
    reviewOf: `${C}/node-model/outline`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const queries = lesson('queries-traversal', 'Selectors, Queries and Traversal', `
## Finding nodes

Real code rarely walks the tree by hand. It asks the browser:

- \`element.matches('li.done')\`: does this element match a selector?
- \`root.querySelectorAll('.item')\`: every matching descendant, in **document order**.
- \`element.closest('li')\`: the nearest ancestor (or the element itself) that matches.
- \`element.nextElementSibling\`: the next sibling that is an element, skipping text.

Under the hood these are tree walks plus a selector matcher. Building small versions shows you exactly what they promise. In this lesson you implement them over the course's plain-object tree.

**Document order** is a depth-first, pre-order walk: visit a node, then its children from first to last. A parent always comes before its descendants, and an earlier sibling's whole subtree comes before a later sibling.

### Worked example: a compound selector

A compound selector like \`li.item#i2\` is a tag plus any number of \`.class\` and \`#id\` parts, all of which must match.

\`\`\`js
function matches(node, selector) {
  const parts = selector.match(/[.#]?[^.#]+/g); // ['li', '.item', '#i2']
  const classes = (node.attrs.class || '').split(/\\s+/);
  return parts.every((p) =>
    p[0] === '.' ? classes.includes(p.slice(1)) :
    p[0] === '#' ? node.attrs.id === p.slice(1) :
    node.tag === p);
}
\`\`\`

1. The regex splits the selector into pieces that start with \`.\`, \`#\`, or nothing.
2. The \`class\` attribute is one string, so it is split into a list.
3. \`every\` requires all parts to match, which is what a compound selector means.

### Common mistakes

- Checking \`attrs.class === 'done'\` when the attribute is \`"item done"\`. Classes are a space-separated list.
- Collecting matches breadth first, which breaks document order.
- Forgetting that \`closest\` checks the element itself before its ancestors.
- Forgetting that \`querySelectorAll\` returns a static list. It does not update when the DOM changes.
`, [
  quiz({
    slug: 'quiz-qsa-static',
    prompt: 'You call `const items = list.querySelectorAll("li")`, then append a new `<li>` to `list`. What is `items.length`?',
    options: ['The old count: querySelectorAll returns a static snapshot', 'The old count plus one, because a querySelectorAll list is live', 'It throws because the DOM changed', 'Zero'],
    answer: 0,
    hints: ['Contrast `querySelectorAll` with `getElementsByTagName`.'],
    explanation: '`querySelectorAll` returns a static NodeList captured at call time. Older APIs such as `getElementsByTagName` and `children` return live collections that update automatically, which can surprise you inside loops that add or remove nodes.',
    skills: ['dom-events'],
  }),
  outputEx({
    slug: 'output-document-order',
    code: code`
      const t = { tag: 'div', children: [
        { tag: 'h1', children: [] },
        { tag: 'ul', children: [{ tag: 'li', children: [] }, { tag: 'li', children: [{ tag: 'b', children: [] }] }] },
        { tag: 'footer', children: [] },
      ] };
      const order = [];
      (function walk(n) { order.push(n.tag); n.children.forEach(walk); })(t);
      console.log(order.join(' > '));`,
    hints: ['Visit a node, then all of its children, before moving to the next sibling.'],
    explanation: 'Pre-order depth-first traversal finishes the whole `<ul>` subtree, including the `<b>` inside the second `<li>`, before reaching `<footer>`. That is document order, the order `querySelectorAll` uses.',
  }),
  stepsEx({
    slug: 'worked-closest',
    title: 'Implementing closest without parent pointers',
    prompt: 'Goal: `closestId(root, targetId, tag)` returns the id of the nearest ancestor-or-self of the target with that tag. Our JSON tree has no `parent` links.',
    steps: [
      { text: 'The real `closest` climbs `parentElement` links. Our nodes only know their children, so first we need the **path** from the root down to the target.',
        question: 'For the grocery tree, what is the path to `#b1` (the `<b>` inside the second `<li>`)?', options: ['div#app, ul#list, li#i2, b#b1', 'b#b1, li#i2', 'div#app, h1#title, ul#list, li#i2, b#b1'], answer: 0 },
      { text: 'The path is root first: `div#app → ul#list → li#i2 → b#b1`. A recursive search returns `[node, ...pathFromChild]` when a child\'s subtree contains the target, and `null` otherwise.',
        question: 'To find the *nearest* matching ancestor, which end of the path do you search from?', options: ['From the root end', 'From the target end, walking backwards', 'It does not matter which end it starts'], answer: 1 },
      { text: 'Search from the target end so the first match is the closest one. The target itself is checked first, which matches the real `closest`.',
        question: 'What should `closestId(tree, "b1", "li")` return?', options: ['"b1"', '"i2"', '"list"'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction pathTo(node, id) {\n  if (\'text\' in node) return null;\n  if (node.attrs.id === id) return [node];\n  for (const c of node.children) {\n    const p = pathTo(c, id);\n    if (p) return [node, ...p];\n  }\n  return null;\n}\nfunction closestId(root, targetId, tag) {\n  const path = pathTo(root, targetId) || [];\n  for (let i = path.length - 1; i >= 0; i--)\n    if (path[i].tag === tag) return path[i].attrs.id;\n  return null;\n}\n```' },
    ],
    hints: ['Get the root-to-target path first.'],
    explanation: 'Without parent pointers, a root-to-target path gives you the ancestor chain. Scanning it backwards finds the nearest match first, and including the target itself mirrors `Element.closest`.',
    skills: ['dom-events', 'recursion'],
  }),
  drill({
    slug: 'matches-simple', title: 'Match one simple selector', difficulty: 1,
    prompt: 'Export `matchesSimple(node, selector)` for three selector forms: `"li"` (tag), `".done"` (one class from the space-separated `attrs.class`), and `"#i1"` (id). Return a boolean. Text nodes never match.',
    fn: 'matchesSimple', params: 'node, selector',
    sol: code`
      export function matchesSimple(node, selector) {
        if ('text' in node) return false;
        if (selector[0] === '#') return node.attrs.id === selector.slice(1);
        if (selector[0] === '.') return (node.attrs.class || '').split(/\\s+/).includes(selector.slice(1));
        return node.tag === selector;
      }`,
    cases: [
      [[LIST.children[1].children[0], '.done'], true],
      [[LIST.children[1].children[0], '.item'], true],
      [[LIST.children[1].children[1], '.done'], false],
      [[LIST.children[1], 'ul'], true],
      [[LIST.children[1], '#list'], true],
      [[LIST.children[1], '#lis'], false],
      [[el('div', { class: 'undone' }), '.done'], false],
      [[{ text: 'li' }, 'li'], false],
    ],
    hints: ['Look at the first character of the selector.', 'Split the class attribute so `"undone"` does not match `.done`.'],
    why: 'The `class` attribute is a list of tokens, so a substring check would wrongly match `undone`. Splitting on whitespace and using `includes` compares whole tokens, just like `classList.contains`.',
    skills: ['dom-events'],
  }),
  drill({
    slug: 'matches-compound', title: 'Compound selectors',
    prompt: 'Export `matches(node, selector)` for compound selectors made of an optional tag followed by any number of `.class` and `#id` parts, such as `"li.item.done"` or `".item#i2"`. Every part must match.',
    fn: 'matches', params: 'node, selector',
    sol: code`
      export function matches(node, selector) {
        if ('text' in node) return false;
        const classes = (node.attrs.class || '').split(/\\s+/);
        const parts = selector.match(/[.#]?[^.#]+/g) || [];
        return parts.every((p) =>
          p[0] === '.' ? classes.includes(p.slice(1)) :
          p[0] === '#' ? node.attrs.id === p.slice(1) :
          node.tag === p);
      }`,
    cases: [
      [[LIST.children[1].children[0], 'li.item.done'], true],
      [[LIST.children[1].children[1], 'li.item.done'], false],
      [[LIST.children[1].children[1], '.item#i2'], true],
      [[LIST.children[1].children[1], 'ul.item'], false],
      [[LIST, 'div#app'], true],
      [[LIST, '#app.items'], false],
    ],
    hints: ['`selector.match(/[.#]?[^.#]+/g)` splits `li.item#x` into `["li", ".item", "#x"]`.', 'Use `every` over the parts.'],
    why: 'A compound selector is an AND of simple selectors. Tokenizing first and checking each part with `every` keeps the matcher small and makes it easy to add new part types later.',
    skills: ['dom-events', 'regex-basics'],
  }),
  drill({
    slug: 'query-all', title: 'querySelectorAll in document order',
    prompt: 'Export `queryAllIds(root, selector)`: the `id` of every element **inside** `root` (descendants only, not `root` itself) that matches a simple selector (`tag`, `.class`, or `#id`), in document order. Every element in the tests has an id.',
    fn: 'queryAllIds', params: 'root, selector',
    sol: code`
      function hit(n, s) {
        if (s[0] === '#') return n.attrs.id === s.slice(1);
        if (s[0] === '.') return (n.attrs.class || '').split(/\\s+/).includes(s.slice(1));
        return n.tag === s;
      }
      export function queryAllIds(root, selector) {
        const out = [];
        (function walk(node) {
          for (const c of node.children) {
            if ('text' in c) continue;
            if (hit(c, selector)) out.push(c.attrs.id);
            walk(c);
          }
        })(root);
        return out;
      }`,
    cases: [
      [[LIST, 'li'], ['i1', 'i2']],
      [[LIST, '.item'], ['i1', 'i2']],
      [[DEEP, 'div'], ['d1', 'd2']],
      [[DEEP, 'section'], []],
      [[el('div', { id: 'r' }, el('p', { id: 'x', class: 'a' }, el('p', { id: 'y', class: 'a' })), el('p', { id: 'z', class: 'a' })), '.a'], ['x', 'y', 'z']],
    ],
    hints: ['Check a child, push it if it matches, then recurse into it before moving to the next child.', 'The root itself is never a result.'],
    why: 'Pushing a node before descending into it, and finishing each subtree before the next sibling, produces document order. Starting the walk at the root\'s children excludes the root, which matches how `root.querySelectorAll` only searches descendants.',
    skills: ['dom-events', 'recursion'],
  }),
  drill({
    slug: 'get-by-id', title: 'getElementById',
    prompt: 'Export `getById(root, id)`: return the first element (in document order, `root` included) whose `attrs.id` equals `id`, or `null`.',
    fn: 'getById', params: 'root, id',
    sol: code`
      export function getById(root, id) {
        if ('text' in root) return null;
        if (root.attrs.id === id) return root;
        for (const c of root.children) {
          const found = getById(c, id);
          if (found) return found;
        }
        return null;
      }`,
    cases: [[[LIST, 'b1'], el('b', { id: 'b1' }, 'fresh')], [[LIST, 'app'], LIST], [[LIST, 'nope'], null], [[DEEP, 'p1'], el('p', { id: 'p1' }, 'y')]],
    hints: ['Return as soon as a recursive call finds something.', "Check the node itself first (`node.attrs?.id === id`), then each child in order, returning the first non-null result. Text nodes never match."],
    why: 'The search stops at the first hit, so it returns the first match in document order. Returning `null` rather than `undefined` mirrors the real API and lets callers write `if (el)` checks.',
    skills: ['recursion'],
  }),
  drill({
    slug: 'next-element-sibling', title: 'nextElementSibling',
    prompt: 'Export `nextElementSiblingId(root, id)`: find the element with that id and return the id of its next sibling **element** (skip text nodes), or `null` if there is none or the id is not found.',
    fn: 'nextElementSiblingId', params: 'root, id',
    sol: code`
      export function nextElementSiblingId(root, id) {
        if ('text' in root) return null;
        const kids = root.children;
        for (let i = 0; i < kids.length; i++) {
          if (kids[i].attrs && kids[i].attrs.id === id) {
            for (let j = i + 1; j < kids.length; j++) if ('tag' in kids[j]) return kids[j].attrs.id;
            return null;
          }
          const deeper = nextElementSiblingId(kids[i], id);
          if (deeper !== null) return deeper;
        }
        return null;
      }`,
    cases: [[[SPACED, 'a'], 'b'], [[SPACED, 'b'], null], [[LIST, 'title'], 'list'], [[LIST, 'i1'], 'i2'], [[LIST, 'app'], null], [[LIST, 'zzz'], null]],
    hints: ['You need the parent\'s children list, so search from the parent\'s point of view.', 'After finding the index, scan forward skipping text nodes.'],
    why: 'Siblings are only visible from the parent, so the search inspects each parent\'s children list. Skipping text nodes is the difference between `nextSibling` (often a whitespace text node) and `nextElementSibling`.',
    skills: ['dom-events'],
  }),
  parsonsEx({
    slug: 'parsons-path-to', title: 'Path from root to a node',
    prompt: 'Arrange the lines into `pathTo(node, id)`, which returns the array of elements from `node` down to the element with that id, or `null`.',
    lines: [
      'function pathTo(node, id) {',
      "  if ('text' in node) return null;",
      '  if (node.attrs.id === id) return [node];',
      '  for (const child of node.children) {',
      '    const sub = pathTo(child, id);',
      '    if (sub) return [node, ...sub];',
      '  }',
      '  return null;',
      '}',
    ],
    distractors: ['    if (sub) return [...sub, node];'],
    hints: ['The root must be first in the returned path.'],
    explanation: 'Each level prepends itself to the path its child found, so the finished array runs root first. The distractor appends instead, which would produce a target-first, scrambled order.',
    skills: ['recursion'],
  }),
  spotEx({
    slug: 'spot-class-substring', title: 'Too many matches',
    prompt: '`queryAll(root, ".done")` also returns `<li class="undone">`. Click the buggy line.',
    code: code`
      function hasClass(node, name) {
        const cls = node.attrs.class || '';
        return cls.includes(name);
      }
      function queryAll(root, selector) {
        const name = selector.slice(1);
        const out = [];
        (function walk(n) {
          for (const c of n.children) {
            if ('tag' in c && hasClass(c, name)) out.push(c);
            if ('tag' in c) walk(c);
          }
        })(root);
        return out;
      }`,
    bugLines: [3],
    hints: ['What does `"undone".includes("done")` return?'],
    explanation: 'Line 3 checks for a substring of the whole class string, so `"undone"` and `"done-ish"` match `.done`. Split the attribute into tokens first: `cls.split(/\\s+/).includes(name)`.',
    skills: ['debugging', 'dom-events'],
  }),
  matchEx({
    slug: 'match-dom-apis', title: 'Traversal APIs',
    prompt: 'Match each DOM property or method with what it gives you.',
    pairs: [
      ['`el.children`', 'Live list of element children only'],
      ['`el.childNodes`', 'Child nodes including text and whitespace'],
      ['`el.closest(sel)`', 'Nearest matching ancestor, starting with itself'],
      ['`el.matches(sel)`', 'Boolean: does this element fit the selector'],
      ['`el.nextElementSibling`', 'Following sibling that is an element'],
      ['`root.querySelectorAll(sel)`', 'Static list of matching descendants'],
    ],
    hints: ['Two of these are collections that differ only in whether text nodes are included.'],
    explanation: 'Traversal APIs differ in direction (up, down, sideways), in whether they include text nodes, and in whether a collection is live or static. Knowing which is which prevents off-by-one and stale-list bugs.',
    skills: ['dom-events'],
  }),
  drill({
    slug: 'descendant-query', title: 'Challenge: descendant combinators', difficulty: 3,
    prompt: [
      'Export `queryDescendant(root, selector)`. The selector is one or more **compound** selectors separated by spaces, such as `"ul li"` or `"#app .item b"`.',
      'A descendant of `root` matches when it matches the **last** compound, and its ancestors (strictly inside `root`, from nearest outward) can match the earlier compounds in order, each one higher up than the previous.',
      'Return the ids of the matching elements in document order, each at most once.',
    ].join('\n\n'),
    fn: 'queryDescendant', params: 'root, selector',
    sol: code`
      function matches(node, sel) {
        const classes = (node.attrs.class || '').split(/\\s+/);
        return (sel.match(/[.#]?[^.#]+/g) || []).every((p) =>
          p[0] === '.' ? classes.includes(p.slice(1)) :
          p[0] === '#' ? node.attrs.id === p.slice(1) : node.tag === p);
      }
      export function queryDescendant(root, selector) {
        const parts = selector.trim().split(/\\s+/);
        const out = [];
        (function walk(node, ancestors) {
          for (const c of node.children) {
            if ('text' in c) continue;
            if (matches(c, parts[parts.length - 1])) {
              let need = parts.length - 2;
              for (let i = ancestors.length - 1; i >= 0 && need >= 0; i--) {
                if (matches(ancestors[i], parts[need])) need--;
              }
              if (need < 0) out.push(c.attrs.id);
            }
            walk(c, [...ancestors, c]);
          }
        })(root, []);
        return out;
      }`,
    cases: [
      [[LIST, 'ul li'], ['i1', 'i2']],
      [[LIST, 'li b'], ['b1']],
      [[LIST, 'h1 li'], []],
      [[LIST, '.items .done'], ['i1']],
      [[el('div', { id: 'r' }, el('div', { id: 'app' }, el('ul', { id: 'u', class: 'items' }, el('li', { id: 'l', class: 'item' }, el('b', { id: 'b' }, 'x'))))), '#app .item b'], ['b']],
      [[DEEP, 'div div'], ['d2']],
      [[DEEP, 'section span'], []],
      [[DEEP, 'span'], ['sp']],
    ],
    hints: ['Carry the list of ancestors (inside `root`) down the walk.', 'Match the last compound against the node, then scan ancestors from nearest outward, consuming earlier compounds when they match.', '`root` itself is not an ancestor candidate: `section span` finds nothing when `section` is the root.'],
    why: 'Browsers match selectors right to left: check the node against the last compound, then walk up looking for each earlier compound. Greedily consuming the nearest matching ancestor is correct for descendant combinators, because any later match higher up would also have been acceptable.',
    skills: ['dom-events', 'recursion'],
  }),
  drill({
    slug: 'closest-id', title: 'closest() over a path',
    prompt: 'Export `closestId(root, targetId, selector)`: find the element with `targetId`, then return the id of the nearest element on its ancestor chain (the target itself first, `root` included) that matches the compound `selector`. Return `null` if nothing matches or the target is missing.',
    fn: 'closestId', params: 'root, targetId, selector',
    sol: code`
      function matches(node, sel) {
        const classes = (node.attrs.class || '').split(/\\s+/);
        return (sel.match(/[.#]?[^.#]+/g) || []).every((p) =>
          p[0] === '.' ? classes.includes(p.slice(1)) :
          p[0] === '#' ? node.attrs.id === p.slice(1) : node.tag === p);
      }
      function pathTo(node, id) {
        if ('text' in node) return null;
        if (node.attrs.id === id) return [node];
        for (const c of node.children) { const p = pathTo(c, id); if (p) return [node, ...p]; }
        return null;
      }
      export function closestId(root, targetId, selector) {
        const path = pathTo(root, targetId) || [];
        for (let i = path.length - 1; i >= 0; i--) if (matches(path[i], selector)) return path[i].attrs.id;
        return null;
      }`,
    cases: [[[LIST, 'b1', 'li'], 'i2'], [[LIST, 'b1', 'b'], 'b1'], [[LIST, 'i1', '.items'], 'list'], [[LIST, 'b1', 'div'], 'app'], [[LIST, 'b1', 'h1'], null], [[LIST, 'nope', 'div'], null]],
    hints: ['Build the root-to-target path, then scan it from the end.', "Find the path with a recursive search that returns the list of nodes to the target, or `null`. Walking it backwards checks the target first, then each ancestor up to `root`."],
    why: 'This is delegation\'s core lookup: start at the event target and climb until something matches. Checking the target first and stopping at the first hit gives the nearest match, exactly as `Element.closest` does.',
    skills: ['dom-events'],
    reviewOf: `${C}/queries-traversal/descendant-query`,
  }),
]);

export default module_('dom-tree', 'The DOM Tree', [nodeModel, queries]);
