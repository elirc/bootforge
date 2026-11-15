import { lesson, module_, quiz, outputEx, code } from '../_lib.mjs';
import { h, J, TREE, drill, cases } from './_kit.mjs';

const ref = (l, s) => `web-a11y-html/semantic-structure/${l}/${s}`;

// Shared sample page used by several drills.
const PAGE = h('body', {},
  h('header', {}, h('h1', {}, 'Bakery')),
  h('nav', { 'aria-label': 'Main' }, h('ul', {}, h('li', {}, h('a', { href: '/' }, 'Home')))),
  h('main', {},
    h('h2', {}, 'Breads'),
    h('p', {}, 'Fresh daily.'),
    h('h3', {}, 'Sourdough'),
    h('h2', {}, 'Cakes')),
  h('aside', {}, h('h2', {}, 'Hours')),
  h('footer', {}, h('p', {}, '© Bakery')));

// ---------- Lesson: landmarks-headings ----------

const landmarksHeadings = lesson(
  'landmarks-headings',
  'Landmarks & Heading Outlines',
  `
## Structure is what assistive technology navigates

A sighted user scans a page by its visual layout. A screen-reader user scans it by **structure**: they jump between *landmarks* (regions such as navigation and main content) and between *headings*, which form an outline. If a page is built from anonymous \`<div>\`s styled to look like headers and menus, that outline does not exist — the page is one long undifferentiated stream of text.

HTML elements carry **implicit roles**: \`<nav>\` is a navigation landmark, \`<main>\` is the main landmark, \`<aside>\` is complementary, and a top-level \`<header>\`/\`<footer>\` become banner/contentinfo. Headings \`<h1>\`–\`<h6>\` carry a *level*, and the levels should describe nesting: an \`h3\` belongs under the nearest preceding \`h2\`.

### The tree model used in this course

There is no browser here. Pages are plain trees: \`{ tag, attrs, children }\`, where children are elements or text strings. That is the same shape a DOM or a virtual-DOM library hands you, so every audit you write transfers directly.

### Worked example: collecting heading levels

~~~js
function headingLevels(node, out = []) {
  if (typeof node === 'string') return out;          // text has no headings
  const m = /^h([1-6])$/.exec(node.tag);
  if (m) out.push(Number(m[1]));                      // record this heading
  for (const child of node.children) headingLevels(child, out); // then descend
  return out;
}
// <body><h1/><section><h2/><h4/></section></body>  ->  [1, 2, 4]
~~~

Line by line: text nodes are skipped; an element whose tag matches \`h1\`–\`h6\` contributes its level; then the function recurses into children **in order**, so the result is in document order — exactly the order a screen reader's heading list shows. The output \`[1, 2, 4]\` reveals a problem: the outline jumps from level 2 to level 4, so a listener hears an "h4" with no h3 parent.

### Common mistakes

- Choosing heading levels for **font size**. Size is CSS; the level is structure. Style an \`h2\` small if you like, but don't skip to \`h4\` because it "looks right".
- Multiple \`<main>\` elements (only one may be visible), or none at all — the "skip to main content" jump then has nowhere to go.
- Two \`<nav>\` regions without labels: the landmark list shows "navigation, navigation". Add \`aria-label\` ("Main", "Footer") to tell them apart.
- Wrapping everything in \`<section>\` thinking it adds landmarks — an unnamed section is not a landmark.
`,
  [
    quiz({
      slug: 'quiz-nav-role',
      prompt: 'Which landmark role does a `<nav>` element expose to assistive technology without any ARIA?',
      options: ['navigation', 'menu', 'list', 'none — you must add role="navigation"'],
      answer: 0,
      skills: ['semantic-html'],
      hints: ['Native elements carry implicit roles.'],
      explanation:
        '`<nav>` has the implicit role `navigation`, so adding `role="navigation"` is redundant. `role="menu"` is a different widget pattern (application-style menus with arrow-key behavior) and is wrong for a set of site links.',
    }),
    quiz({
      slug: 'quiz-heading-size',
      prompt: 'A designer wants a small, grey subheading directly under the page `<h1>`. Which markup is right?',
      options: [
        '`<h2>` styled small and grey with CSS',
        '`<h5>` because it renders small by default',
        '`<div class="subheading">` so no heading level is "used up"',
        '`<h1>` again, since it sits in the same header',
      ],
      answer: 0,
      skills: ['semantic-html'],
      hints: ['Heading level is structure; appearance is CSS.'],
      explanation:
        'The subheading is the next outline level under the h1, so it is an h2. Picking h5 for its default size creates a skipped outline (h1 → h5), and a div removes it from the heading list entirely. CSS controls size; the level must describe nesting.',
    }),
    quiz({
      slug: 'quiz-main-count',
      hints: ['What does a \"skip to main content\" link jump to?'],
      prompt: 'How many visible `<main>` elements should a page have?',
      options: ['Exactly one', 'One per section', 'Zero or more — it is optional decoration', 'Two: one for content, one for the sidebar'],
      answer: 0,
      skills: ['semantic-html'],
      explanation:
        '`<main>` marks the dominant content of the document; screen readers and skip links jump to it. With none, there is no target; with several visible ones, the user cannot know which is "the" content. Sidebars belong in `<aside>`.',
    }),
    outputEx({
      slug: 'output-outline',
      prompt: 'This snippet prints a heading outline from a tree. Predict exactly what it prints.',
      code: code`
        const h = (tag, ...children) => ({ tag, attrs: {}, children });
        const page = h('body', h('h1', 'Guide'), h('section', h('h2', 'Setup'), h('h3', 'Windows')), h('h2', 'Usage'));
        function walk(node) {
          if (typeof node === 'string') return;
          const m = /^h([1-6])$/.exec(node.tag);
          if (m) console.log('  '.repeat(Number(m[1]) - 1) + node.children.join(''));
          node.children.forEach(walk);
        }
        walk(page);
      `,
      hints: ['Indentation is two spaces per level below 1.'],
      skills: ['recursion', 'semantic-html'],
      explanation:
        'The walk is depth-first in document order, so headings print in the order a screen reader lists them. Each line is indented by (level − 1) × 2 spaces, which turns the flat heading list into a visible outline: Guide, then Setup with Windows beneath it, then Usage.',
    }),
    cases({
      slug: 'text-content',
      title: 'Text content of a subtree',
      prompt:
        'Export `textContent(node)` returning all text inside `node` concatenated in document order. A string node is its own text. Do not trim or add spaces.' + TREE,
      fn: 'textContent',
      params: 'node',
      sol: "export function textContent(node) {\n  if (typeof node === 'string') return node;\n  return node.children.map(textContent).join('');\n}",
      cases: [
        [['plain'], 'plain'],
        [[h('p', {}, 'Hello, ', h('b', {}, 'world'), '!')], 'Hello, world!'],
        [[h('ul', {}, h('li', {}, 'a'), h('li', {}, h('span', {}, 'b'), 'c'))], 'abc'],
        [[h('img', { alt: 'x' })], ''],
      ],
      hints: ["A node is either a string or an element with children. Handle each kind and let recursion do the nesting.", 'Base case: a string. Recursive case: join the children’s text.'],
      why: 'Text is the leaf content of the tree, so the recursion bottoms out at strings and concatenates upward. Every later audit — empty headings, empty links, label text — is built on this helper.',
      skills: ['recursion'],
    }),
    cases({
      slug: 'heading-levels',
      title: 'Heading levels in document order',
      prompt: 'Export `headingLevels(tree)` returning the levels (numbers 1–6) of every `h1`–`h6` element in document order.' + TREE,
      fn: 'headingLevels',
      params: 'tree',
      sol: "export function headingLevels(node, out = []) {\n  if (typeof node === 'string') return out;\n  const m = /^h([1-6])$/.exec(node.tag);\n  if (m) out.push(Number(m[1]));\n  for (const c of node.children) headingLevels(c, out);\n  return out;\n}",
      cases: [
        [[PAGE], [1, 2, 3, 2, 2]],
        [[h('div', {}, h('p', {}, 'no headings'))], []],
        [[h('section', {}, h('h2', {}, 'A', h('h6', {}, 'nested?')), h('header', {}, 'x'))], [2, 6]],
      ],
      hints: ['Test the tag with /^h([1-6])$/ — note that "header" must not match.', 'Push before descending so parents come before their children.'],
      why: 'A pre-order traversal (visit node, then children) yields document order. Anchoring the regex matters: `header` and `hr` start with "h" but are not headings.',
      skills: ['recursion', 'semantic-html'],
    }),
    cases({
      slug: 'find-landmarks',
      title: 'List the landmarks',
      prompt: code`
        Export \`findLandmarks(tree)\` returning the landmark roles in document order. An explicit \`attrs.role\` wins when present
        (and counts only if it is one of the roles below). Otherwise use the implicit mapping:
        \`header\` → \`banner\`, \`nav\` → \`navigation\`, \`main\` → \`main\`, \`aside\` → \`complementary\`, \`footer\` → \`contentinfo\`.
        (Real browsers only treat a header/footer as banner/contentinfo at the top level; ignore that nuance here.)
      ` + TREE,
      fn: 'findLandmarks',
      params: 'tree',
      sol: code`
        const IMPLICIT = { header: 'banner', nav: 'navigation', main: 'main', aside: 'complementary', footer: 'contentinfo' };
        const ROLES = new Set(Object.values(IMPLICIT));
        export function findLandmarks(node, out = []) {
          if (typeof node === 'string') return out;
          const role = node.attrs.role !== undefined ? node.attrs.role : IMPLICIT[node.tag];
          if (ROLES.has(role)) out.push(role);
          for (const c of node.children) findLandmarks(c, out);
          return out;
        }
      `,
      cases: [
        [[PAGE], ['banner', 'navigation', 'main', 'complementary', 'contentinfo']],
        [[h('div', {}, h('div', { role: 'navigation' }, 'links'), h('div', { role: 'main' }, 'x'))], ['navigation', 'main']],
        [[h('div', {}, h('nav', { role: 'presentation' }, 'x'), h('section', {}, 'y'))], []],
      ],
      hints: ['Compute the effective role first: explicit role if present, else the implicit one.', 'An explicit role that is not a landmark (e.g. presentation) removes the landmark.'],
      why: 'The effective role is what assistive technology sees: an explicit `role` replaces the element’s implicit role entirely. That is why `<nav role="presentation">` stops being a landmark, and why `<div role="navigation">` becomes one.',
      skills: ['semantic-html'],
    }),
    cases({
      slug: 'heading-skips',
      title: 'Find skipped heading levels',
      prompt:
        'Export `headingSkips(levels)` taking an array of heading levels in document order and returning the indexes `i` (i ≥ 1) where `levels[i] > levels[i - 1] + 1`. Going back up any number of levels is fine.',
      fn: 'headingSkips',
      params: 'levels',
      sol: 'export function headingSkips(levels) {\n  const out = [];\n  for (let i = 1; i < levels.length; i++) if (levels[i] > levels[i - 1] + 1) out.push(i);\n  return out;\n}',
      cases: [
        [[[1, 2, 3, 2, 3]], []],
        [[[1, 3, 4, 2, 5]], [1, 4]],
        [[[2, 1, 4]], [2]],
        [[[]], []],
      ],
      hints: ['Compare each level to the one before it.', 'Only increases of more than one are skips; decreases never are.'],
      why: 'Outlines may close several levels at once (h4 → h2 ends two subsections) but may not open a level without its parent. Comparing neighbors captures exactly that asymmetric rule.',
      skills: ['semantic-html', 'a11y-audit'],
    }),
    cases({
      slug: 'outline-lines',
      title: 'Render an indented outline',
      prompt:
        'Export `outlineLines(tree)` returning one string per heading in document order: two spaces per level below 1, then the heading’s trimmed text content. `h1 "Guide"` → `"Guide"`, `h3 " Win "` → `"    Win"`.' + TREE,
      fn: 'outlineLines',
      params: 'tree',
      sol: code`
        const text = (n) => (typeof n === 'string' ? n : n.children.map(text).join(''));
        export function outlineLines(node, out = []) {
          if (typeof node === 'string') return out;
          const m = /^h([1-6])$/.exec(node.tag);
          if (m) out.push('  '.repeat(Number(m[1]) - 1) + text(node).trim());
          for (const c of node.children) outlineLines(c, out);
          return out;
        }
      `,
      cases: [
        [[PAGE], ['Bakery', '  Breads', '    Sourdough', '  Cakes', '  Hours']],
        [[h('div', {}, h('h2', {}, ' Intro ', h('em', {}, 'now')))], ['  Intro now']],
        [[h('div', {}, h('section', {}, h('h2', {}, ' A ', h('em', {}, 'b'), ' ')), h('h6', {}, 'deep'), h('h1', {}, 'Top'))], ["  A b","          deep","Top"], "nested headings, inline markup and every level"],
      ],
      hints: ['Reuse a textContent helper and trim its result.', "'  '.repeat(level - 1) builds the indent."],
      why: 'This is the view a screen-reader user gets from a headings list, made visible. Printing it is the fastest way to review whether the outline tells the page’s story on its own.',
      skills: ['recursion', 'semantic-html'],
    }),
    cases({
      slug: 'audit-headings-challenge',
      title: 'Challenge: heading outline audit',
      difficulty: 3,
      prompt: code`
        Export \`auditHeadings(tree)\` returning an array of issue strings. Walk headings in document order and for each heading of level L,
        check in this order:
        1. a skip: if there is a previous heading at level P and L > P + 1, push \`"skip:hP-hL"\`;
        2. an extra h1: if L is 1 and an h1 was already seen, push \`"extra-h1"\`;
        3. empty text: if its trimmed text content is empty, push \`"empty:hL"\`.
        After the walk, if no h1 was seen at all, push \`"no-h1"\`.
      ` + TREE,
      fn: 'auditHeadings',
      params: 'tree',
      sol: code`
        const text = (n) => (typeof n === 'string' ? n : n.children.map(text).join(''));
        function collect(node, out) {
          if (typeof node === 'string') return out;
          const m = /^h([1-6])$/.exec(node.tag);
          if (m) out.push({ level: Number(m[1]), text: text(node).trim() });
          for (const c of node.children) collect(c, out);
          return out;
        }
        export function auditHeadings(tree) {
          const issues = [];
          let prev = null;
          let seenH1 = false;
          for (const { level, text: t } of collect(tree, [])) {
            if (prev !== null && level > prev + 1) issues.push('skip:h' + prev + '-h' + level);
            if (level === 1) {
              if (seenH1) issues.push('extra-h1');
              seenH1 = true;
            }
            if (t === '') issues.push('empty:h' + level);
            prev = level;
          }
          if (!seenH1) issues.push('no-h1');
          return issues;
        }
      `,
      cases: [
        [[PAGE], []],
        [[h('body', {}, h('h2', {}, 'Start'), h('h4', {}, ' '), h('h3', {}, 'ok'))], ['skip:h2-h4', 'empty:h4', 'no-h1']],
        [[h('body', {}, h('h1', {}, 'A'), h('main', {}, h('h1', {}, ''), h('h3', {}, 'c')))], ['extra-h1', 'empty:h1', 'skip:h1-h3']],
        [[h('div', {}, 'no headings')], ['no-h1']],
      ],
      hints: [
        'First collect {level, text} for each heading in order, then loop over that list.',
        'Track the previous level and whether an h1 has been seen.',
        'Push "no-h1" only after the loop finishes.',
      ],
      why: 'Separating collection (a recursive walk) from judgment (a flat loop with a little state) keeps each part simple and testable. The rules mirror what automated checkers flag: skipped levels, duplicate top-level headings, and headings with no accessible text.',
      skills: ['a11y-audit', 'semantic-html'],
    }),
    cases({
      slug: 'audit-landmarks',
      title: 'Landmark audit',
      prompt: code`
        A different structural audit, this time of regions rather than headings. Export \`auditLandmarks(tree)\` returning issue strings:
        - \`"no-main"\` if the tree has no \`main\` element, or \`"multiple-main"\` if it has more than one;
        - when the tree contains two or more \`nav\` elements, push \`"unlabeled-nav:N"\` for each nav (N = its 0-based index among navs) that has neither a nonempty \`aria-label\` nor an \`aria-labelledby\`.
        Main issues come first, then nav issues in order.
      ` + TREE,
      fn: 'auditLandmarks',
      params: 'tree',
      sol: code`
        function all(node, tag, out = []) {
          if (typeof node === 'string') return out;
          if (node.tag === tag) out.push(node);
          for (const c of node.children) all(c, tag, out);
          return out;
        }
        export function auditLandmarks(tree) {
          const issues = [];
          const mains = all(tree, 'main');
          if (mains.length === 0) issues.push('no-main');
          if (mains.length > 1) issues.push('multiple-main');
          const navs = all(tree, 'nav');
          if (navs.length >= 2)
            navs.forEach((n, i) => {
              const label = (n.attrs['aria-label'] ?? '').trim();
              if (!label && n.attrs['aria-labelledby'] === undefined) issues.push('unlabeled-nav:' + i);
            });
          return issues;
        }
      `,
      cases: [
        [[PAGE], []],
        [[h('body', {}, h('nav', {}, 'a'), h('main', {}, 'x'), h('footer', {}, h('nav', { 'aria-label': ' ' }, 'b')))], ['unlabeled-nav:0', 'unlabeled-nav:1']],
        [[h('body', {}, h('nav', { 'aria-labelledby': 'h' }, 'a'), h('nav', { 'aria-label': 'Footer' }, 'b'))], ['no-main']],
        [[h('body', {}, h('main', {}, 'a'), h('main', {}, 'b'), h('nav', {}, 'c'))], ['multiple-main']],
      ],
      hints: ['Collect all main and all nav elements with one generic finder.', 'A single unlabeled nav is fine — labels only matter when there are several.'],
      why: 'Landmark navigation lists regions by role and name. One nav needs no name, but two identical "navigation" entries force the user to explore both. Main must be unique because it is the target of skip links and landmark shortcuts.',
      skills: ['a11y-audit', 'semantic-html'],
      reviewOf: ref('landmarks-headings', 'audit-headings-challenge'),
    }),
  ]
);

// ---------- Lesson: lists-tables-controls ----------

const listsTablesControls = lesson(
  'lists-tables-controls',
  'Lists, Tables, and Buttons vs Links',
  `
## Choosing the element that already does the job

Native elements come with behavior and semantics for free. A \`<ul>\` announces "list, 4 items" so a listener knows how much is coming. A \`<table>\` with header cells lets a screen reader announce "Price, column 3" as the user moves between cells. A \`<button>\` is focusable, activates on Enter **and** Space, and is announced as a button. Rebuilding any of these from \`<div>\`s means re-implementing all of that by hand — and usually forgetting part of it.

### Buttons vs links

The rule is about **what happens**, not how it looks:

- It **navigates** to a URL (another page, an anchor) → \`<a href="...">\`.
- It **does something** on this page (open a dialog, delete, toggle) → \`<button type="button">\`.
- It **submits** a form → \`<button type="submit">\` (the default type inside a form).

Links activate on Enter only and can be opened in a new tab; buttons activate on Enter and Space. Users rely on those expectations.

### Worked example: a data table as a tree

~~~js
const table = h('table', {},
  h('caption', {}, 'Opening hours'),
  h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Day'), h('th', { scope: 'col' }, 'Hours'))),
  h('tbody', {}, h('tr', {}, h('th', { scope: 'row' }, 'Mon'), h('td', {}, '9–5'))));
~~~

Line by line: the \`caption\` names the table (like a heading for it). The \`thead\` row uses \`th scope="col"\`, so each header labels its column. In the body, the first cell of each row is a \`th scope="row"\` — "Mon" labels the row — so moving to "9–5" announces "Mon, Hours, 9–5". Plain \`td\`s everywhere would announce just "9–5".

### Common mistakes

- \`<div onclick>\` or \`<span onclick>\` as a button: not focusable, no Enter/Space, no role.
- \`<a href="#" onclick="deleteItem()">\`: a link that does not navigate; screen readers announce "link" and users expect a page change.
- Putting anything other than \`<li>\` directly inside \`<ul>\`/\`<ol>\`.
- Tables used for layout, or data tables with no header cells.
`,
  [
    quiz({
      slug: 'quiz-delete-control',
      prompt: 'A row in a list has a trash-can icon that deletes the item without leaving the page. Which element should it be?',
      options: ['`<button type="button">` with an accessible name like "Delete invoice 42"', '`<a href="#">` with an onclick handler that deletes invoice 42 on the spot', '`<div onclick>` with a trash icon', '`<a href="/delete/42">`'],
      answer: 0,
      skills: ['semantic-html'],
      hints: ['Does it navigate, or perform an action?'],
      explanation:
        'Deleting is an action on the current page, so it is a button. It also needs a text name because the icon alone has none — and "Delete invoice 42" distinguishes it from the other rows. A GET link that deletes is also unsafe: crawlers and prefetchers follow links.',
    }),
    quiz({
      slug: 'quiz-view-profile',
      hints: ['Ask what happens when it is activated: does the URL change?'],
      prompt: '"View profile" takes the user to /users/7. The team built it as `<button onclick="location.href=\'/users/7\'">`. What is the main problem?',
      options: [
        'It navigates, so it should be a link: users cannot open it in a new tab, copy its address, or find it in the links list',
        'Buttons cannot contain text',
        'There is no problem; buttons and links are interchangeable, so screen readers and keyboards treat the two exactly the same',
        'onclick handlers are not allowed on buttons',
      ],
      answer: 0,
      skills: ['semantic-html'],
      explanation:
        'Navigation is a link’s job. A link exposes its destination to the browser (middle-click, new tab, copy link, status bar preview) and appears in screen readers’ links list. A button that changes location.href hides all of that.',
    }),
    quiz({
      slug: 'quiz-th-scope',
      hints: ['The cell labels every other cell in its row.'],
      prompt: 'In a pricing table, each row starts with the plan name ("Basic", "Pro"). How should that first cell be marked up?',
      options: ['`<th scope="row">`', '`<td><strong>`', '`<th scope="col">`', '`<caption>`'],
      answer: 0,
      skills: ['semantic-html'],
      explanation:
        'The plan name labels the whole row, so it is a row header: `<th scope="row">`. Then every data cell is announced with both its column header and its row header. Bold text inside a td looks the same but carries no header semantics.',
    }),
    outputEx({
      slug: 'output-list-children',
      prompt: 'This checker reports what sits directly inside each list. Predict exactly what it prints.',
      code: code`
        const h = (tag, ...children) => ({ tag, attrs: {}, children });
        const tree = h('div', h('ul', h('li', 'a'), h('div', 'b'), '  '), h('ol', h('li', h('p', 'c'))));
        function check(node) {
          if (typeof node === 'string') return;
          if (node.tag === 'ul' || node.tag === 'ol') {
            for (const c of node.children) {
              const kind = typeof c === 'string' ? (c.trim() ? 'text' : 'blank') : c.tag;
              console.log(node.tag + ' > ' + kind);
            }
          }
          node.children.forEach(check);
        }
        check(tree);
      `,
      hints: ['Only direct children of ul/ol are printed — the p inside the li is a grandchild.'],
      skills: ['semantic-html', 'recursion'],
      explanation:
        'The checker inspects only direct children of lists. The ul has an li (fine), a div (invalid — a list may only directly contain li), and a whitespace-only string (blank, harmless). The ol contains an li; the p inside it is the li’s child, which is allowed and never examined as a list child.',
    }),
    cases({
      slug: 'invalid-list-children',
      title: 'Invalid list children',
      prompt:
        'Export `invalidListChildren(tree)` returning a string for every direct child of a `ul` or `ol` that is not an `li`, in document order: `"ul>div"` for an element, `"ol>#text"` for a non-blank text string. Whitespace-only strings are ignored.' + TREE,
      fn: 'invalidListChildren',
      params: 'tree',
      sol: code`
        export function invalidListChildren(node, out = []) {
          if (typeof node === 'string') return out;
          if (node.tag === 'ul' || node.tag === 'ol')
            for (const c of node.children) {
              if (typeof c === 'string') { if (c.trim()) out.push(node.tag + '>#text'); }
              else if (c.tag !== 'li') out.push(node.tag + '>' + c.tag);
            }
          for (const c of node.children) invalidListChildren(c, out);
          return out;
        }
      `,
      cases: [
        [[h('ul', {}, h('li', {}, 'a'), ' ', h('li', {}, 'b'))], []],
        [[h('div', {}, h('ul', {}, h('div', {}, 'x'), 'loose', h('li', {}, h('ol', {}, h('span', {}, 'y')))))], ['ul>div', 'ul>#text', 'ol>span']],
        [[h('ol', {}, '\n  ', h('li', {}, 'a'), 'text', h('p', {}, 'x'))], ["ol>#text","ol>p"], "newline whitespace is ignored and order is kept"],
      ],
      hints: ["Only the direct children of ul and ol are checked, but nested lists can appear anywhere.", 'Check direct children of lists, but keep recursing everywhere — lists can be nested inside li.'],
      why: 'List semantics ("list, 3 items") come from li children. A div inside a ul breaks the item count and the item boundaries. Recursing into every child, including li, finds nested lists too.',
      skills: ['semantic-html', 'a11y-audit'],
    }),
    cases({
      slug: 'choose-control',
      title: 'Button or link?',
      prompt: code`
        Export \`chooseControl(action)\` where \`action\` is \`{ navigates: boolean, submitsForm: boolean }\`.
        Return \`"a"\` when it navigates, otherwise \`"submit"\` when it submits a form, otherwise \`"button"\`.
      `,
      fn: 'chooseControl',
      params: 'action',
      sol: "export function chooseControl({ navigates, submitsForm }) {\n  if (navigates) return 'a';\n  if (submitsForm) return 'submit';\n  return 'button';\n}",
      cases: [
        [[{ navigates: true, submitsForm: false }], 'a'],
        [[{ navigates: false, submitsForm: true }], 'submit'],
        [[{ navigates: false, submitsForm: false }], 'button'],
        [[{ navigates: true, submitsForm: true }], 'a'],
      ],
      hints: ["Three outcomes checked in a fixed order: navigation first, then form submission.", 'Navigation is checked first.'],
      why: 'Encoding the decision as a function makes the rule explicit: destination → link; form submission → submit button; any other in-page action → type="button" (so it does not accidentally submit an enclosing form).',
      skills: ['semantic-html'],
    }),
    drill({
      slug: 'fix-clickable-divs',
      title: 'Replace clickable divs with buttons',
      prompt:
        'Export `fixClickableDivs(tree)` returning a NEW tree where every `div` or `span` that has an `onclick` attribute becomes a `button`: same children (recursively fixed), the same attributes (including `onclick`) plus `type: "button"`. Do not mutate the input.' + TREE,
      fn: 'fixClickableDivs',
      params: 'tree',
      sol: code`
        export function fixClickableDivs(node) {
          if (typeof node === 'string') return node;
          const children = node.children.map(fixClickableDivs);
          if ((node.tag === 'div' || node.tag === 'span') && node.attrs.onclick !== undefined)
            return { tag: 'button', attrs: { ...node.attrs, type: 'button' }, children };
          return { tag: node.tag, attrs: { ...node.attrs }, children };
        }
      `,
      tests: [
        ['converts a clickable div', `assert.deepStrictEqual(mod.fixClickableDivs(${J(h('div', { onclick: 'save()', class: 'btn' }, 'Save'))}), ${J(h('button', { onclick: 'save()', class: 'btn', type: 'button' }, 'Save'))});`],
        ['leaves plain divs alone and recurses', `assert.deepStrictEqual(mod.fixClickableDivs(${J(h('div', {}, h('span', { onclick: 'x()' }, 'X'), h('p', {}, 'p')))}), ${J(h('div', {}, h('button', { onclick: 'x()', type: 'button' }, 'X'), h('p', {}, 'p')))});`],
        ['does not mutate the input', `const t = ${J(h('div', {}, h('div', { onclick: 'a()' }, 'A')))}; const before = JSON.stringify(t); mod.fixClickableDivs(t); assert.equal(JSON.stringify(t), before);`],
      ],
      hints: ['Map the children first, then decide what this node becomes.', 'Build new objects with spread instead of assigning into node.'],
      why: 'A codemod like this is how teams retire div-buttons at scale. Producing a new tree (instead of editing in place) keeps the function pure, so the original can be diffed against the result.',
      skills: ['immutability', 'semantic-html'],
    }),
    cases({
      slug: 'list-tree',
      title: 'Build a list tree',
      prompt:
        'Export `listTree(items, ordered)` returning an `ol` (when `ordered` is true) or `ul` element whose children are one `li` per item, each containing the item converted to a string. An empty `items` array returns `null` — an empty list should not be rendered at all.' + TREE,
      fn: 'listTree',
      params: 'items, ordered',
      sol: "export function listTree(items, ordered) {\n  if (items.length === 0) return null;\n  return { tag: ordered ? 'ol' : 'ul', attrs: {}, children: items.map((it) => ({ tag: 'li', attrs: {}, children: [String(it)] })) };\n}",
      cases: [
        [[['milk', 'eggs'], false], h('ul', {}, h('li', {}, 'milk'), h('li', {}, 'eggs'))],
        [[[3, 1], true], h('ol', {}, h('li', {}, '3'), h('li', {}, '1'))],
        [[[], true], null],
      ],
      hints: ["Deal with the empty case first; otherwise pick the tag from ordered and build one li per item.", 'Map items to li elements with a single string child.'],
      why: 'Steps and rankings are ordered lists; shopping-cart contents are not. Returning null for no items avoids announcing "list, 0 items", which is noise.',
      skills: ['semantic-html', 'react-rendering'],
    }),
    cases({
      slug: 'definition-list',
      title: 'Key/value pairs as a description list',
      prompt:
        'Export `descriptionList(obj)` returning a `dl` element with, for each own key in insertion order, a `dt` containing the key and a `dd` containing `String(value)`.' + TREE,
      fn: 'descriptionList',
      params: 'obj',
      sol: "export function descriptionList(obj) {\n  const children = [];\n  for (const [k, v] of Object.entries(obj)) {\n    children.push({ tag: 'dt', attrs: {}, children: [k] });\n    children.push({ tag: 'dd', attrs: {}, children: [String(v)] });\n  }\n  return { tag: 'dl', attrs: {}, children };\n}",
      cases: [
        [[{ Status: 'Shipped', Items: 3 }], h('dl', {}, h('dt', {}, 'Status'), h('dd', {}, 'Shipped'), h('dt', {}, 'Items'), h('dd', {}, '3'))],
        [[{}], h('dl', {})],
        [[{ zero: 0, off: false, none: null }], {"tag":"dl","attrs":{},"children":[{"tag":"dt","attrs":{},"children":["zero"]},{"tag":"dd","attrs":{},"children":["0"]},{"tag":"dt","attrs":{},"children":["off"]},{"tag":"dd","attrs":{},"children":["false"]},{"tag":"dt","attrs":{},"children":["none"]},{"tag":"dd","attrs":{},"children":["null"]}]}, "falsy values are still listed"],
      ],
      hints: ["Each key/value pair becomes two children of the dl, a dt followed by a dd.", 'Object.entries gives [key, value] pairs in insertion order.'],
      why: 'Term/description pairs (order details, metadata) are exactly what `dl` encodes, so assistive technology can associate each value with its label — something a pile of divs or a two-column layout table does not provide.',
      skills: ['semantic-html', 'data-transformation'],
    }),
    cases({
      slug: 'simple-table',
      title: 'Build a table with column headers',
      prompt:
        'Export `simpleTable(columns, rows)` returning `table > [thead > tr > th*, tbody > tr*]`. Each `th` has `attrs: { scope: "col" }`; each body row has one `td` per cell (value converted with `String`). Rows are arrays aligned with `columns`.' + TREE,
      fn: 'simpleTable',
      params: 'columns, rows',
      sol: code`
        const el = (tag, attrs, children) => ({ tag, attrs, children });
        export function simpleTable(columns, rows) {
          return el('table', {}, [
            el('thead', {}, [el('tr', {}, columns.map((c) => el('th', { scope: 'col' }, [c])))]),
            el('tbody', {}, rows.map((r) => el('tr', {}, r.map((v) => el('td', {}, [String(v)]))))),
          ]);
        }
      `,
      cases: [
        [[['Name', 'Qty'], [['Pen', 2], ['Ink', 10]]], h('table', {},
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Name'), h('th', { scope: 'col' }, 'Qty'))),
          h('tbody', {}, h('tr', {}, h('td', {}, 'Pen'), h('td', {}, '2')), h('tr', {}, h('td', {}, 'Ink'), h('td', {}, '10'))))],
        [[['A'], []], h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'A'))), h('tbody', {}))],
        [[['Only'], []], {"tag":"table","attrs":{},"children":[{"tag":"thead","attrs":{},"children":[{"tag":"tr","attrs":{},"children":[{"tag":"th","attrs":{"scope":"col"},"children":["Only"]}]}]},{"tag":"tbody","attrs":{},"children":[]}]}, "no body rows"],
      ],
      hints: ["Build the header row from columns and one body row per entry in rows, converting each cell with String.", 'A small el(tag, attrs, children) helper keeps the nesting readable.'],
      why: 'Header cells with scope tell assistive technology which header labels which cells. Building the table from data guarantees every column has a header — something hand-written markup often forgets.',
      skills: ['semantic-html', 'react-rendering'],
    }),
    cases({
      slug: 'data-table-challenge',
      title: 'Challenge: accessible data table',
      difficulty: 3,
      prompt: code`
        Export \`dataTable({ caption, columns, rows, rowHeader })\` returning a table tree:
        - first child \`caption\` containing the caption text;
        - \`thead > tr\` with one \`th\` per column, attrs \`{ scope: "col" }\`;
        - \`tbody\` with one \`tr\` per row. Cell values become strings. When \`rowHeader\` is true, the FIRST cell of each row is a
          \`th\` with \`{ scope: "row" }\`; all other cells are \`td\` with \`{}\`.
        - when \`rows\` is empty, \`tbody\` contains a single \`tr\` with one \`td\` whose attrs are \`{ colspan: "<number of columns>" }\` and text \`"No data"\`.
      ` + TREE,
      fn: 'dataTable',
      params: '{ caption, columns, rows, rowHeader }',
      sol: code`
        const el = (tag, attrs, children) => ({ tag, attrs, children });
        export function dataTable({ caption, columns, rows, rowHeader }) {
          const body = rows.length === 0
            ? [el('tr', {}, [el('td', { colspan: String(columns.length) }, ['No data'])])]
            : rows.map((r) => el('tr', {}, r.map((v, i) =>
                rowHeader && i === 0 ? el('th', { scope: 'row' }, [String(v)]) : el('td', {}, [String(v)]))));
          return el('table', {}, [
            el('caption', {}, [caption]),
            el('thead', {}, [el('tr', {}, columns.map((c) => el('th', { scope: 'col' }, [c])))]),
            el('tbody', {}, body),
          ]);
        }
      `,
      cases: [
        [[{ caption: 'Plans', columns: ['Plan', 'Price'], rows: [['Basic', 5], ['Pro', 12]], rowHeader: true }], h('table', {},
          h('caption', {}, 'Plans'),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Plan'), h('th', { scope: 'col' }, 'Price'))),
          h('tbody', {},
            h('tr', {}, h('th', { scope: 'row' }, 'Basic'), h('td', {}, '5')),
            h('tr', {}, h('th', { scope: 'row' }, 'Pro'), h('td', {}, '12'))))],
        [[{ caption: 'Log', columns: ['When', 'What'], rows: [[1, 'start']], rowHeader: false }], h('table', {},
          h('caption', {}, 'Log'),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'When'), h('th', { scope: 'col' }, 'What'))),
          h('tbody', {}, h('tr', {}, h('td', {}, '1'), h('td', {}, 'start'))))],
        [[{ caption: 'Empty', columns: ['A', 'B', 'C'], rows: [], rowHeader: true }], h('table', {},
          h('caption', {}, 'Empty'),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'A'), h('th', { scope: 'col' }, 'B'), h('th', { scope: 'col' }, 'C'))),
          h('tbody', {}, h('tr', {}, h('td', { colspan: '3' }, 'No data'))))],
      ],
      hints: [
        'Start from the simple table builder and add the caption first.',
        'Inside the row map, use the cell index to decide th vs td.',
        'Handle the empty case before mapping rows.',
      ],
      why: 'Caption, column headers, and row headers together let a screen reader announce every cell with its full context ("Pro, Price, 12"). The explicit empty state keeps the table well-formed and tells the user why there is nothing to read.',
      skills: ['semantic-html', 'react-rendering'],
    }),
    drill({
      slug: 'table-to-records',
      title: 'Read a table back into records',
      prompt: code`
        The inverse direction: given an existing table tree (as produced by real markup), export \`tableToRecords(table)\` returning
        an array of objects, one per \`tbody\` row, keyed by the trimmed text of each \`thead\` header cell. Body cells may be \`th\` or \`td\`;
        use each cell’s trimmed text content. Rows with fewer cells than headers leave the missing keys out.
      ` + TREE,
      fn: 'tableToRecords',
      params: 'table',
      sol: code`
        const text = (n) => (typeof n === 'string' ? n : n.children.map(text).join(''));
        const kids = (n, tags) => n.children.filter((c) => typeof c !== 'string' && tags.includes(c.tag));
        export function tableToRecords(table) {
          const thead = kids(table, ['thead'])[0];
          const tbody = kids(table, ['tbody'])[0];
          const headers = thead ? kids(kids(thead, ['tr'])[0], ['th', 'td']).map((c) => text(c).trim()) : [];
          if (!tbody) return [];
          return kids(tbody, ['tr']).map((tr) => {
            const rec = {};
            kids(tr, ['th', 'td']).forEach((cell, i) => {
              if (i < headers.length) rec[headers[i]] = text(cell).trim();
            });
            return rec;
          });
        }
      `,
      tests: [
        ['reads row headers and data cells', `const t = ${J(h('table', {}, h('caption', {}, 'x'), '\n', h('thead', {}, h('tr', {}, h('th', {}, ' Plan '), h('th', {}, 'Price'))), h('tbody', {}, h('tr', {}, h('th', { scope: 'row' }, 'Basic'), h('td', {}, h('b', {}, '5'))), h('tr', {}, h('th', {}, 'Pro'), h('td', {}, ' 12 ')))))}; assert.deepStrictEqual(mod.tableToRecords(t), [{ Plan: 'Basic', Price: '5' }, { Plan: 'Pro', Price: '12' }]);`],
        ['short rows omit keys', `const t = ${J(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'A'), h('th', {}, 'B'))), h('tbody', {}, h('tr', {}, h('td', {}, '1')))))}; assert.deepStrictEqual(mod.tableToRecords(t), [{ A: '1' }]);`],
        ['empty tbody', `assert.deepStrictEqual(mod.tableToRecords(${J(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'A'))), h('tbody', {})))}), []);`],
      ],
      hints: ['Ignore whitespace text nodes between elements: filter children to elements with the tags you want.', 'Header texts come from the first thead row.'],
      why: 'Reading structure back out is how scrapers, test helpers, and audit tools work — and it only works because the table encodes headers semantically. A table of plain tds would leave you guessing which row is the header.',
      skills: ['data-transformation', 'semantic-html'],
      reviewOf: ref('lists-tables-controls', 'data-table-challenge'),
    }),
  ]
);

export default module_('semantic-structure', 'Semantic Structure', [landmarksHeadings, listsTablesControls]);
