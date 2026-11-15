import { lesson, module_, quiz, outputEx, code } from '../_lib.mjs';
import { h, J, TREE, drill, cases, suite } from './_kit.mjs';
import systemsView from './systems-view.mjs';

const ref = (l, s) => `web-a11y-html/auditing/${l}/${s}`;

const TEXT_FN = "const text = (n) => (typeof n === 'string' ? n : n.children.map(text).join(''));";
// Link name: aria-label, else text where images contribute their alt.
const NAME_FN = code`
  const nameText = (n) => (typeof n === 'string' ? n : n.tag === 'img' ? (n.attrs.alt ?? '') : n.children.map(nameText).join(''));
  const linkName = (a) => ((a.attrs['aria-label'] ?? '').trim() || nameText(a).trim());
`;

const LINT_SAMPLE = h('html', {},
  h('body', {},
    h('img', { src: 'hero.png' }),
    h('img', { src: 'logo.png', alt: 'logo.png' }),
    h('img', { src: 'divider.svg', alt: '' }),
    h('a', { href: '/cart' }, h('img', { src: 'cart.svg', alt: '' })),
    h('a', { href: '/home' }, h('img', { src: 'home.svg', alt: 'Home' })),
    h('a', { href: '/promo' }, 'Click here'),
    h('a', { href: '/docs', 'aria-label': 'Read the API docs' }, 'Read more'),
    h('p', { id: 'intro' }, 'Hi'),
    h('div', { id: 'intro' }, h('span', { id: 'x' }, '!'), h('span', { id: 'x' }, '?'))));

// ---------- Lesson: mini-linters ----------

const miniLinters = lesson(
  'mini-linters',
  'Writing Mini Accessibility Linters',
  `
## Automate what machines can check

Roughly a third of accessibility problems can be detected automatically: images with no \`alt\`, links with no text, duplicate ids, unlabeled controls, a missing \`lang\`. Tools like axe-core and eslint-plugin-jsx-a11y are collections of exactly these small rules. Writing a few yourself teaches you what the tools can and cannot see — and lets you enforce team-specific rules in tests.

A linter rule is a pure function: **tree in, list of findings out**. Rules share helpers (a walker, a text/name function) and are combined by a runner that labels and sorts their output.

### Worked example: the missing-alt rule

~~~js
function missingAlt(tree) {
  const out = [];
  (function walk(n) {
    if (typeof n === 'string') return;
    if (n.tag === 'img' && n.attrs.alt === undefined) out.push(n.attrs.src);
    n.children.forEach(walk);
  })(tree);
  return out;
}
// <img src="hero.png"> and <img src="rule.svg" alt=""> -> ['hero.png']
~~~

Line by line: the walker visits every element in document order. The rule fires only when the \`alt\` attribute is **absent**. \`alt=""\` is deliberately allowed: it is the correct markup for a decorative image, telling screen readers to skip it. A rule that flagged empty alt would push developers to write useless text like "divider", making pages noisier.

### What automation misses

A linter can tell that \`alt\` exists, not that "IMG_2048.jpg" or "image" is a useless description (though it can catch some patterns). It can tell a link has text, not that "Click here" means nothing out of context. Treat a clean report as a floor, not a certificate — manual testing with a keyboard and a screen reader is still required.

### Common mistakes

- Flagging \`alt=""\` as an error.
- Computing a link's name from its text only, ignoring \`aria-label\` and the alt text of an image inside it.
- Rules that stop at the first finding, hiding the rest of the problems.
- Unstable output order, so diffs between runs are noisy.
`,
  [
    quiz({
      slug: 'quiz-decorative-alt',
      hints: ['An empty alt and a missing alt are treated differently.'],
      prompt: 'A purely decorative flourish image sits between two sections. What alt should it have?',
      options: ['`alt=""` — an empty alt tells assistive technology to skip it', 'No alt attribute at all', '`alt="decorative image"`', '`alt="flourish.svg"`'],
      answer: 0,
      skills: ['a11y-audit'],
      explanation:
        'Empty alt marks the image as presentational. Omitting alt entirely is worse: many screen readers then read the file name. Text like "decorative image" adds noise without information.',
    }),
    quiz({
      slug: 'quiz-duplicate-ids',
      hints: ['An id reference resolves to the first matching element.'],
      prompt: 'Two inputs on a page both have `id="email"`, and a label has `for="email"`. What is the accessibility impact?',
      options: [
        'The label (and any aria-describedby references) bind to only one of them — the other input is unnamed or mis-described',
        'None — ids are only for CSS',
        'Both inputs share the label correctly',
        'The browser renames the second id automatically, so the label and aria-describedby still bind to each of the right inputs',
      ],
      answer: 0,
      skills: ['a11y-audit'],
      explanation:
        'id references resolve to the first matching element. Every relationship built on ids — label for, aria-labelledby, aria-describedby, aria-controls — breaks for the duplicates. That is why duplicate ids are a core linter rule.',
    }),
    quiz({
      slug: 'quiz-link-text',
      hints: ['Links are often heard out of context, in a list of links.'],
      prompt: 'A screen-reader user pulls up a list of all links on a page and hears "click here, click here, read more". What is the fix?',
      options: [
        'Make each link’s text describe its destination ("Download the 2026 report")',
        'Add title attributes to each link',
        'Bold the link text',
        'Add `role="link"`',
      ],
      answer: 0,
      skills: ['a11y-audit'],
      explanation:
        'Links are often navigated out of context (links list, tabbing). The text must make sense alone. title attributes are inconsistently announced and invisible to keyboard users.',
    }),
    outputEx({
      slug: 'output-rule-runner',
      prompt: 'Two tiny rules run over a tree. Predict exactly what this prints.',
      code: code`
        const h = (tag, attrs, ...children) => ({ tag, attrs, children });
        const page = h('main', {}, h('img', { src: 'a.png' }), h('img', { src: 'b.png', alt: '' }), h('a', { href: '/x' }), h('a', { href: '/y' }, 'Y'));
        function walk(n, visit) { if (typeof n === 'string') return; visit(n); n.children.forEach((c) => walk(c, visit)); }
        const rules = {
          'link-name': (n) => n.tag === 'a' && n.children.join('').trim() === '' && n.attrs.href,
          'img-alt': (n) => n.tag === 'img' && n.attrs.alt === undefined && n.attrs.src,
        };
        const findings = [];
        walk(page, (n) => { for (const [name, rule] of Object.entries(rules)) { const hit = rule(n); if (hit) findings.push(name + ' ' + hit); } });
        findings.sort();
        console.log(findings.join('\\n'));
        console.log(findings.length + ' findings');
      `,
      difficulty: 2,
      hints: ['b.png has alt="" — that is not a finding.', 'The findings are sorted alphabetically before printing.'],
      skills: ['a11y-audit', 'higher-order-functions'],
      explanation:
        'Only a.png lacks an alt attribute (b.png is decorative), and only /x has no text. Each rule returns the offending identifier or a falsy value, the walker applies every rule to every element, and sorting gives a stable order: "img-alt" sorts before "link-name".',
    }),
    cases({
      slug: 'element-paths',
      title: 'Element paths for reports',
      prompt: 'Export `elementPaths(tree)` returning, for every element in document order, its tag path from the root joined with `>`: e.g. `"body>main>p"`.' + TREE,
      fn: 'elementPaths',
      params: 'tree',
      sol: "export function elementPaths(node, prefix = '', out = []) {\n  if (typeof node === 'string') return out;\n  const path = prefix ? prefix + '>' + node.tag : node.tag;\n  out.push(path);\n  for (const c of node.children) elementPaths(c, path, out);\n  return out;\n}",
      cases: [
        [[h('body', {}, h('main', {}, h('p', {}, 'x', h('a', {}, 'y'))), h('footer', {}))], ['body', 'body>main', 'body>main>p', 'body>main>p>a', 'body>footer']],
        [['just text'], []],
        [[h('ul', {}, h('li', {}, h('a', {})), h('li', {}))], ["ul","ul>li","ul>li>a","ul>li"], "siblings repeat the same path"],
      ],
      hints: ["Each element's path is its parent's path plus its own tag.", 'Pass the path so far down the recursion.'],
      why: 'Findings are only useful if a developer can locate them. Threading the ancestor path through the recursion produces a selector-like location for every node with no extra lookups.',
      skills: ['recursion', 'a11y-audit'],
    }),
    cases({
      slug: 'img-alt-issues',
      title: 'Image alt rule',
      prompt: code`
        Export \`imgAltIssues(tree)\` returning findings for \`img\` elements in document order (\`SRC\` = the src attribute):
        - no \`alt\` attribute → \`"missing-alt:SRC"\`;
        - trimmed alt ending in \`.png\`, \`.jpg\`, \`.jpeg\`, \`.gif\`, \`.svg\` or \`.webp\` (any case) → \`"filename-alt:SRC"\`;
        - alt starting (case-insensitively, after trimming) with \`"image of"\` or \`"picture of"\` → \`"redundant-alt:SRC"\`.
        \`alt=""\` is valid. At most one finding per image, checked in that order.
      ` + TREE,
      fn: 'imgAltIssues',
      params: 'tree',
      sol: code`
        export function imgAltIssues(tree) {
          const out = [];
          (function walk(n) {
            if (typeof n === 'string') return;
            if (n.tag === 'img') {
              const alt = n.attrs.alt;
              const src = n.attrs.src;
              if (alt === undefined) out.push('missing-alt:' + src);
              else if (/[.](png|jpe?g|gif|svg|webp)$/i.test(alt.trim())) out.push('filename-alt:' + src);
              else if (/^(image|picture) of/i.test(alt.trim())) out.push('redundant-alt:' + src);
            }
            n.children.forEach(walk);
          })(tree);
          return out;
        }
      `,
      cases: [
        [[LINT_SAMPLE], ['missing-alt:hero.png', 'filename-alt:logo.png']],
        [[h('div', {}, h('img', { src: 'a', alt: 'Image of a cat' }), h('img', { src: 'b', alt: ' DSC_001.JPG ' }), h('img', { src: 'c', alt: 'Chart: sales up 20%' }), h('figure', {}, h('img', { src: 'd' })))], ['redundant-alt:a', 'filename-alt:b', 'missing-alt:d']],
        [[h('div', {}, h('img', { src: 'a.JPG', alt: ' A.JPEG ' }), h('img', { src: 'b', alt: '  Picture of a dog' }), h('img', { src: 'c', alt: 'photo.webp of' }), h('img', { src: 'd', alt: 'image.png' }))], ["filename-alt:a.JPG","redundant-alt:b","filename-alt:d"], "case, trimming and check order"],
      ],
      hints: ['Distinguish undefined (missing) from "" (decorative).', 'Regexes: /[.](png|jpe?g|gif|svg|webp)$/i and /^(image|picture) of/i.'],
      why: 'The first rule is certain; the other two are heuristics for useless alt text — screen readers already announce "image", so "image of" is redundant, and a file name describes nothing. Checking them in order gives one actionable finding per image.',
      skills: ['a11y-audit'],
    }),
    cases({
      slug: 'empty-links',
      title: 'Links without a name',
      prompt: code`
        Export \`emptyLinks(tree)\` returning the \`href\` of every \`a\` element that has an href but no accessible name, in document order.
        The name is the trimmed \`aria-label\` if non-blank; otherwise the trimmed text of its content, where an \`img\` contributes its \`alt\`
        (or nothing) instead of children.
      ` + TREE,
      fn: 'emptyLinks',
      params: 'tree',
      sol: NAME_FN + '\n' + code`
        export function emptyLinks(tree) {
          const out = [];
          (function walk(n) {
            if (typeof n === 'string') return;
            if (n.tag === 'a' && n.attrs.href !== undefined && linkName(n) === '') out.push(n.attrs.href);
            n.children.forEach(walk);
          })(tree);
          return out;
        }
      `,
      cases: [
        [[LINT_SAMPLE], ['/cart']],
        [[h('nav', {}, h('a', { href: '/a' }, '  '), h('a', { href: '/b', 'aria-label': ' ' }, h('svg', {})), h('a', { href: '/c', 'aria-label': 'Close' }), h('a', {}, ''), h('a', { href: '/d' }, h('span', {}, h('img', { src: 'x', alt: 'Profile' }))))], ['/a', '/b']],
        [[h('nav', {}, h('a', { href: '/a', 'aria-label': '  ' }, h('img', { alt: 'Home' })), h('a', { href: '/b', 'aria-label': ' ' }), h('a', { href: '/c' }, h('img', { alt: '' }), '  '), h('a', {}, ''))], ["/b","/c"], "blank aria-label falls back to content"],
      ],
      hints: ['Write a name function where img returns its alt instead of recursing.', 'Anchors without href are not links — skip them.'],
      why: 'Icon-only links are the main source of nameless links: an `<img alt="">` or an `<svg>` inside an anchor leaves nothing to announce, so the user hears only "link". The image’s alt is part of the link’s name, which is why the linked home icon with alt="Home" passes.',
      skills: ['a11y-audit', 'recursion'],
    }),
    cases({
      slug: 'vague-links',
      title: 'Vague link text',
      prompt: code`
        Export \`vagueLinks(tree)\` returning the \`href\` of every \`a[href]\` whose accessible name (same rules as the previous drill),
        lowercased with trailing \`.\` or \`!\` removed, is one of: \`click here\`, \`here\`, \`read more\`, \`more\`, \`learn more\`, \`link\`.
      ` + TREE,
      fn: 'vagueLinks',
      params: 'tree',
      sol: NAME_FN + '\n' + code`
        const VAGUE = new Set(['click here', 'here', 'read more', 'more', 'learn more', 'link']);
        export function vagueLinks(tree) {
          const out = [];
          (function walk(n) {
            if (typeof n === 'string') return;
            if (n.tag === 'a' && n.attrs.href !== undefined && VAGUE.has(linkName(n).toLowerCase().replace(/[.!]+$/, ''))) out.push(n.attrs.href);
            n.children.forEach(walk);
          })(tree);
          return out;
        }
      `,
      cases: [
        [[LINT_SAMPLE], ['/promo']],
        [[h('div', {}, h('a', { href: '/1' }, 'Learn More!'), h('a', { href: '/2' }, 'Learn more about pricing'), h('a', { href: '/3' }, h('b', {}, 'Here'), '.'), h('a', { href: '/4', 'aria-label': 'more' }, 'Pricing'))], ['/1', '/3', '/4']],
        [[h('p', {}, h('a', { href: '/1' }, 'Read More!'), h('a', { href: '/2', 'aria-label': 'Pricing' }, 'here'), h('a', { href: '/3' }, h('img', { alt: 'Learn more.' })), h('a', { href: '/4' }, 'more info'))], ["/1","/3"], "case, punctuation, aria-label and img alt"],
      ],
      hints: ["Compute each link's accessible name the same way as before, normalise it, then compare against the fixed list.", 'Reuse the link-name helper, then normalize case and trailing punctuation.'],
      why: 'Note that the accessible name decides, not the visible text: the docs link reading "Read more" passes because its aria-label is descriptive (though better still would be visible text that says it). Conversely an aria-label of "more" makes a well-written visible label vague.',
      skills: ['a11y-audit'],
    }),
    cases({
      slug: 'duplicate-ids',
      title: 'Duplicate ids',
      prompt: 'Export `duplicateIds(tree)` returning the sorted list of id values used by more than one element (each listed once).' + TREE,
      fn: 'duplicateIds',
      params: 'tree',
      sol: code`
        export function duplicateIds(tree) {
          const counts = new Map();
          (function walk(n) {
            if (typeof n === 'string') return;
            if (n.attrs.id !== undefined) counts.set(n.attrs.id, (counts.get(n.attrs.id) ?? 0) + 1);
            n.children.forEach(walk);
          })(tree);
          return [...counts].filter(([, c]) => c > 1).map(([id]) => id).sort();
        }
      `,
      cases: [
        [[LINT_SAMPLE], ['intro', 'x']],
        [[h('div', { id: 'b' }, h('p', { id: 'a' }), h('p', { id: 'b' }), h('p', { id: 'b' }), h('p', { id: 'c' }))], ['b']],
        [[h('div', {})], []],
      ],
      hints: ["Count how many times each id appears across the whole tree.", 'Count occurrences in a Map, then keep counts above 1.'],
      why: 'Counting first and filtering afterwards reports each duplicated id exactly once regardless of how many times it repeats, and sorting keeps the report stable between runs.',
      skills: ['a11y-audit', 'data-transformation'],
    }),
    drill({
      slug: 'run-rules',
      title: 'A rule runner',
      prompt: code`
        Export \`runRules(tree, rules)\` where \`rules\` is an object mapping a rule name to a function \`(tree) => string[]\`.
        Run every rule and return a flat array of \`"<name>: <finding>"\` strings, with rules processed in alphabetical order of name and each rule’s
        findings kept in the order it returned them. If a rule throws, include \`"<name>: rule crashed"\` instead and keep going.
      `,
      fn: 'runRules',
      params: 'tree, rules',
      sol: code`
        export function runRules(tree, rules) {
          const out = [];
          for (const name of Object.keys(rules).sort()) {
            let findings;
            try {
              findings = rules[name](tree);
            } catch {
              out.push(name + ': rule crashed');
              continue;
            }
            for (const f of findings) out.push(name + ': ' + f);
          }
          return out;
        }
      `,
      tests: [
        ['labels and orders findings by rule name', "const rules = { 'z-last': () => ['b', 'a'], 'a-first': (t) => [t.tag] }; assert.deepStrictEqual(mod.runRules({ tag: 'main', attrs: {}, children: [] }, rules), ['a-first: main', 'z-last: b', 'z-last: a']);"],
        ['a crashing rule does not stop the others', "const rules = { boom: () => { throw new Error('x'); }, alt: () => ['hero.png'], clean: () => [] }; assert.deepStrictEqual(mod.runRules({ tag: 'div', attrs: {}, children: [] }, rules), ['alt: hero.png', 'boom: rule crashed']);"],
        ['passes the tree to each rule', "const seen = []; mod.runRules('T', { r: (t) => { seen.push(t); return []; } }); assert.deepStrictEqual(seen, ['T']);"],
        ['no rules → no findings', 'assert.deepStrictEqual(mod.runRules({}, {}), []);'],
      ],
      hints: ['Sort Object.keys(rules) before looping.', 'Wrap each rule call in try/catch so one broken rule cannot hide the others.'],
      why: 'Rules as plain functions in an object make the linter open for extension: adding a team rule is one entry. Sorting by name gives stable output, and isolating failures means a buggy experimental rule degrades to one line instead of crashing the audit.',
      skills: ['higher-order-functions', 'a11y-audit'],
    }),
    drill({
      slug: 'lint-page-challenge',
      title: 'Challenge: page linter',
      difficulty: 3,
      prompt: code`
        Export \`lintPage(tree)\` returning findings \`{ rule, target }\` sorted by rule, then target (plain string comparison):
        - \`html-lang\`: the ROOT is an \`html\` element without a non-blank \`lang\` → target \`"html"\`;
        - \`img-alt\`: each \`img\` without an \`alt\` attribute → target = its src;
        - \`link-name\`: each \`a\` with href and an empty accessible name (aria-label, else text where img contributes alt) → target = href;
        - \`duplicate-id\`: each id used more than once (once per id) → target = the id;
        - \`control-label\`: each \`input\` (not hidden/submit/button/reset/image), \`select\` or \`textarea\` with no non-blank \`aria-label\`, no
          non-empty \`label[for=id]\`, and not inside a \`label\` → target = \`id ?? name ?? tag\`.
      ` + TREE,
      fn: 'lintPage',
      params: 'tree',
      sol: TEXT_FN + '\n' + NAME_FN + '\n' + code`
        const SKIP = new Set(['hidden', 'submit', 'button', 'reset', 'image']);
        export function lintPage(tree) {
          const findings = [];
          const ids = new Map();
          const fors = new Set();
          const controls = [];
          if (tree.tag === 'html' && !(tree.attrs.lang ?? '').trim()) findings.push({ rule: 'html-lang', target: 'html' });
          (function walk(n, inLabel) {
            if (typeof n === 'string') return;
            const a = n.attrs;
            if (a.id !== undefined) ids.set(a.id, (ids.get(a.id) ?? 0) + 1);
            if (n.tag === 'label' && a.for !== undefined && text(n).trim()) fors.add(a.for);
            if (n.tag === 'img' && a.alt === undefined) findings.push({ rule: 'img-alt', target: a.src });
            if (n.tag === 'a' && a.href !== undefined && linkName(n) === '') findings.push({ rule: 'link-name', target: a.href });
            const isControl = n.tag === 'select' || n.tag === 'textarea' || (n.tag === 'input' && !SKIP.has(a.type ?? 'text'));
            if (isControl) controls.push({ n, inLabel });
            n.children.forEach((c) => walk(c, inLabel || n.tag === 'label'));
          })(tree, false);
          for (const [id, count] of ids) if (count > 1) findings.push({ rule: 'duplicate-id', target: id });
          for (const { n, inLabel } of controls) {
            const a = n.attrs;
            const named = (a['aria-label'] ?? '').trim() !== '' || (a.id !== undefined && fors.has(a.id)) || inLabel;
            if (!named) findings.push({ rule: 'control-label', target: a.id ?? a.name ?? n.tag });
          }
          const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
          return findings.sort((p, q) => cmp(p.rule, q.rule) || cmp(p.target, q.target));
        }
      `,
      tests: [
        ['finds every rule on a messy page', `const page = ${J(h('html', {},
          h('body', {},
            h('img', { src: 'z.png' }), h('img', { src: 'a.png' }), h('img', { src: 'ok.png', alt: '' }),
            h('a', { href: '/cart' }, h('img', { src: 'cart.svg', alt: '' })),
            h('a', { href: '/icon', 'aria-label': 'Settings' }, h('svg', {})),
            h('form', { id: 'f' },
              h('label', { for: 'email' }, 'Email'), h('input', { id: 'email', type: 'email' }),
              h('input', { id: 'q', placeholder: 'Search' }),
              h('label', {}, 'Wrapped ', h('select', { name: 'size' })),
              h('textarea', { name: 'msg' }),
              h('input', { type: 'submit' })),
            h('p', { id: 'f' }, 'dup'))))}; assert.deepStrictEqual(mod.lintPage(page), [
          { rule: 'control-label', target: 'msg' },
          { rule: 'control-label', target: 'q' },
          { rule: 'duplicate-id', target: 'f' },
          { rule: 'html-lang', target: 'html' },
          { rule: 'img-alt', target: 'a.png' },
          { rule: 'img-alt', target: 'z.png' },
          { rule: 'link-name', target: '/cart' },
        ]);`],
        ['a clean page has no findings', `const page = ${J(h('html', { lang: 'en' }, h('body', {}, h('main', {}, h('img', { src: 'x', alt: 'X' }), h('a', { href: '/' }, 'Home'), h('label', { for: 'n' }, 'Name'), h('input', { id: 'n' })))))}; assert.deepStrictEqual(mod.lintPage(page), []);`],
        ['html-lang only applies to an html root; blank lang fails', `assert.deepStrictEqual(mod.lintPage(${J(h('div', {}, 'fragment'))}), []); assert.deepStrictEqual(mod.lintPage(${J(h('html', { lang: ' ' }))}), [{ rule: 'html-lang', target: 'html' }]);`],
        ['an empty label does not name a control', `assert.deepStrictEqual(mod.lintPage(${J(h('form', {}, h('label', { for: 'a' }, ' '), h('input', { id: 'a' }), h('input', { type: 'hidden', name: 'csrf' })))}), [{ rule: 'control-label', target: 'a' }]);`],
      ],
      hints: [
        'One walk can gather ids, label targets, controls (with an inLabel flag), and the img/link findings.',
        'Duplicate ids and control labels need the whole walk first — evaluate them afterwards.',
        'Sort with a comparator on rule, then target.',
      ],
      why: 'A real linter is many rules sharing one traversal plus some rules that need global knowledge (ids, label targets) gathered first. Returning structured findings sorted on stable keys makes the output diffable in CI and easy to group in a report.',
      skills: ['a11y-audit', 'recursion'],
    }),
    suite({
      slug: 'tw-missing-alt',
      title: 'Write the missing-alt rule’s test suite',
      contract: code`
        Instead of writing a rule, write the tests that would have caught a broken one. Candidate signature: \`missingAlt(tree)\`. The tree uses
        this course’s \`{ tag, attrs, children }\` shape (children are elements or strings). It returns the \`src\` of every \`img\` element that has
        NO \`alt\` attribute, in document order (depth-first, as the elements appear in the markup), searching the whole tree.
        \`alt=""\` is valid (decorative) and must NOT be reported.
      `,
      solution: code`
        import assert from 'node:assert/strict';
        const h = (tag, attrs, ...children) => ({ tag, attrs, children });
        export function verify(candidate) {
          assert.deepEqual(candidate(h('div', {}, h('img', { src: 'a' }))), ['a']);
          assert.deepEqual(candidate(h('div', {}, h('img', { src: 'deco', alt: '' }), h('img', { src: 'ok', alt: 'Cat' }))), []);
          assert.deepEqual(candidate(h('div', {}, h('section', {}, h('p', {}, h('img', { src: 'deep' }))))), ['deep']);
          assert.deepEqual(candidate(h('div', {}, h('section', {}, h('img', { src: 'first' })), h('img', { src: 'second' }))), ['first', 'second']);
          assert.deepEqual(candidate(h('p', {}, 'text only')), []);
        }
      `,
      candidates: [
        ['accepts the recursive implementation', "(tree) => { const out = []; const walk = (n) => { if (typeof n === 'string') return; if (n.tag === 'img' && n.attrs.alt === undefined) out.push(n.attrs.src); n.children.forEach(walk); }; walk(tree); return out; }", true],
        ['accepts the explicit-stack implementation', "(tree) => { const out = []; const stack = [tree]; while (stack.length) { const n = stack.pop(); if (typeof n === 'string') continue; if (n.tag === 'img' && !('alt' in n.attrs)) out.push(n.attrs.src); for (let i = n.children.length - 1; i >= 0; i--) stack.push(n.children[i]); } return out; }", true],
        ['detects flagging decorative alt=""', "(tree) => { const out = []; const walk = (n) => { if (typeof n === 'string') return; if (n.tag === 'img' && !n.attrs.alt) out.push(n.attrs.src); n.children.forEach(walk); }; walk(tree); return out; }", false],
        ['detects checking only direct children', "(tree) => tree.children.filter((n) => typeof n !== 'string' && n.tag === 'img' && n.attrs.alt === undefined).map((n) => n.attrs.src)", false],
        ['detects breadth-first order', "(tree) => { const out = []; const queue = [tree]; while (queue.length) { const n = queue.shift(); if (typeof n === 'string') continue; if (n.tag === 'img' && n.attrs.alt === undefined) out.push(n.attrs.src); queue.push(...n.children); } return out; }", false],
        ['detects ignoring alt entirely', "(tree) => { const out = []; const walk = (n) => { if (typeof n === 'string') return; if (n.tag === 'img') out.push(n.attrs.src); n.children.forEach(walk); }; walk(tree); return out; }", false],
      ],
      hints: [
        'Build small trees with a local h(tag, attrs, ...children) helper inside your test file.',
        'Include a decorative image (alt="") and a nested image.',
        'To catch breadth-first traversal, put a missing-alt image deep in the FIRST branch and another shallow in a later branch.',
      ],
      why: 'Each case kills a specific mutant: alt="" catches the falsy check, a nested image catches the shallow scan, a deep-first-branch versus shallow-later-branch layout catches breadth-first order (which reports "second" before "first"), and a described image catches the rule that ignores alt. The explicit-stack candidate shows the suite tests behavior, not implementation style.',
      skills: ['testing', 'a11y-audit'],
      reviewOf: ref('mini-linters', 'lint-page-challenge'),
    }),
  ]
);

// ---------- Lesson: contrast-reports ----------

const COLOR_FNS = code`
  function hexToRgb(hex) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
    if (!m) return null;
    let s = m[1];
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
  }
  function relativeLuminance(hex) {
    const [r, g, b] = hexToRgb(hex).map((c) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrastRatio(a, b) {
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
`;

const SEV_SORT = code`
  const SEVERITY = { error: 0, warning: 1, info: 2 };
  const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  function sortIssues(issues) {
    return [...issues].sort((a, b) => SEVERITY[a.severity] - SEVERITY[b.severity] || cmp(a.rule, b.rule) || cmp(a.target, b.target));
  }
`;

const CAPSTONE_PAGE = h('html', { lang: 'en' },
  h('body', { style: 'color: #1a1a1a; background-color: #ffffff' },
    h('h1', {}, 'Shop'),
    h('h3', {}, 'Deals'),
    h('p', { style: 'color:#999' }, 'Fine print'),
    h('p', { style: 'color: #949494; font-size: 24px' }, 'Big sale'),
    h('p', { style: 'color:#888888;font-size:19px;font-weight:bold' }, 'Bold text'),
    h('p', { style: 'color:#888888' }, 'Small'),
    h('div', { id: 'banner', style: 'background-color: #2266cc' }, h('span', { style: 'color: #ffffff' }, 'Promo'), 'Inherited text'),
    h('img', { src: 'hero.png' }),
    h('img', { src: 'deco.png', alt: '' }),
    h('a', { href: '/cart' }, h('img', { src: 'cart.svg', alt: '' })),
    h('a', { href: '/help', id: 'help' }, 'Help'),
    h('span', { id: 'help' }, 'dup')));

const contrastReports = lesson(
  'contrast-reports',
  'Contrast Math and Audit Reports',
  `
## WCAG contrast is arithmetic

Low-contrast text is one of the most common accessibility failures, and unlike most judgment calls it is fully computable. WCAG 2 defines:

1. **Relative luminance** of a color: convert each sRGB channel from 0–255 to 0–1, *linearize* it (\`c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4\`), then weight the channels by how bright they look to the eye: \`L = 0.2126 R + 0.7152 G + 0.0722 B\`.
2. **Contrast ratio** between two colors: \`(L_lighter + 0.05) / (L_darker + 0.05)\`, from 1:1 (identical) to 21:1 (black on white).
3. **Thresholds**: normal text needs **4.5:1** for level AA and 7:1 for AAA; **large text** (at least 24px, or at least 18.66px bold) needs 3:1 for AA and 4.5:1 for AAA.

(Older WCAG texts print 0.03928 as the linearization threshold; for 8-bit colors both constants give identical results.)

### Worked example

~~~js
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
ratio([0x77, 0x77, 0x77], [255, 255, 255]); // 4.478…  -> fails AA for normal text
ratio([0x76, 0x76, 0x76], [255, 255, 255]); // 4.542…  -> passes
~~~

Line by line: \`lin\` undoes the sRGB gamma curve so values are proportional to light energy. \`L\` weights green heavily because the eye is most sensitive to it. \`ratio\` sorts so the lighter luminance is on top — the formula is symmetric in its inputs, so foreground/background order does not matter. The famous result: grey \`#777\` on white just misses 4.5:1, while \`#767676\`, one step darker, passes. **Never round a ratio up** before comparing: 4.478 is a fail even though it "rounds to 4.5".

### Reports

An audit is only useful if people act on it. Sort findings by severity first (errors before warnings), then by rule and target, so the most important issues lead and repeated runs produce identical, diffable output.

### Common mistakes

- Averaging RGB channels instead of computing luminance.
- Rounding (4.48 → 4.5) before comparing against the threshold.
- Checking text color against the page background when an ancestor sets its own background.
- Treating 18px regular text as "large".
`,
  [
    quiz({
      slug: 'quiz-aa-thresholds',
      hints: ['Is 16px regular \"large text\"?'],
      prompt: 'Body text at 16px regular weight has a contrast ratio of 4.2:1 against its background. Does it meet WCAG AA?',
      options: ['No — normal text needs at least 4.5:1', 'Yes — AA requires 3:1', 'Yes — anything above 4:1 passes', 'It depends on the screen brightness'],
      answer: 0,
      skills: ['a11y-audit'],
      explanation:
        'AA requires 4.5:1 for normal-size text. 3:1 applies only to large text (24px, or 18.66px bold) and to non-text UI components such as input borders and focus indicators.',
    }),
    quiz({
      slug: 'quiz-order-independent',
      hints: ['The formula always puts the lighter luminance in the numerator.'],
      prompt: 'Is the contrast ratio of dark-grey-on-white different from white-on-dark-grey?',
      options: ['No — the formula puts the lighter luminance on top, so it is symmetric', 'Yes — light text on a dark background always scores higher than the reverse', 'Yes — dark text on light always scores higher', 'Only for colored text'],
      answer: 0,
      skills: ['a11y-audit'],
      explanation:
        'The ratio is (L_lighter + 0.05) / (L_darker + 0.05) regardless of which color is text. Light-on-dark and dark-on-light with the same two colors have identical ratios.',
    }),
    quiz({
      slug: 'quiz-large-text',
      hints: ['Large means at least 24px regular, or at least 18.66px bold.'],
      difficulty: 2,
      prompt: 'Which text counts as "large" for WCAG contrast purposes?',
      options: ['20px bold', '20px regular', '18px regular', '16px bold'],
      answer: 0,
      skills: ['a11y-audit'],
      explanation:
        'Large text is at least 24px (18pt) regular, or at least 18.66px (14pt) bold. 20px bold qualifies; 20px regular does not, so it still needs 4.5:1.',
    }),
    outputEx({
      slug: 'output-luminance',
      prompt: 'Predict exactly what this prints (ratios are floored to two decimals, never rounded up).',
      code: code`
        const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
        const L = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
        const ratio = (a, b) => (Math.max(L(a), L(b)) + 0.05) / (Math.min(L(a), L(b)) + 0.05);
        const floor2 = (r) => (Math.floor(r * 100) / 100).toFixed(2);
        console.log(L('#ffffff'), L('#000000'));
        console.log(floor2(ratio('#000000', '#ffffff')));
        console.log(floor2(ratio('#777777', '#ffffff')), floor2(ratio('#ffffff', '#767676')));
      `,
      difficulty: 2,
      hints: ['White has luminance 1, black 0.', '(1 + 0.05) / (0 + 0.05) = 21.'],
      skills: ['a11y-audit'],
      explanation:
        'White and black are the luminance extremes 1 and 0, so their ratio is 1.05 / 0.05 = 21. #777 on white floors to 4.47 — a fail for normal text — while #767676 gives 4.54 regardless of argument order, because the formula is symmetric.',
    }),
    cases({
      slug: 'hex-to-rgb',
      title: 'Parse hex colors',
      prompt: 'Export `hexToRgb(hex)` accepting `#rgb` or `#rrggbb` (hex digits in any case) and returning `[r, g, b]` as integers 0–255. Return `null` for anything else (missing `#`, wrong length, non-hex digits).',
      fn: 'hexToRgb',
      params: 'hex',
      sol: COLOR_FNS.split('function relativeLuminance')[0].replace('function hexToRgb', 'export function hexToRgb'),
      cases: [
        [['#ffffff'], [255, 255, 255]],
        [['#1A2b3C'], [26, 43, 60]],
        [['#0f8'], [0, 255, 136]],
        [['ffffff'], null],
        [['#ffff'], null],
        [['#ggg000'], null],
      ],
      hints: ["Reject anything that is not exactly '#' plus 3 or 6 hex digits before you convert anything.", 'Validate with an anchored regex, expand 3-digit forms by doubling each digit, then parseInt(pair, 16).'],
      why: 'Shorthand `#0f8` means `#00ff88` — each digit doubled, not padded. Strict validation returning null lets the audit report a malformed color instead of computing garbage luminance from NaN.',
      skills: ['a11y-audit', 'crud-validation'],
    }),
    drill({
      slug: 'relative-luminance',
      title: 'Relative luminance',
      prompt: 'Export `relativeLuminance(hex)` for a valid `#rgb`/`#rrggbb` color: linearize each channel (`c = v / 255`; `c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4`) and return `0.2126 R + 0.7152 G + 0.0722 B`.',
      fn: 'relativeLuminance',
      params: 'hex',
      sol: COLOR_FNS.split('function contrastRatio')[0].replace('function relativeLuminance', 'export function relativeLuminance'),
      tests: [
        ['white and black', "assert.ok(Math.abs(mod.relativeLuminance('#ffffff') - 1) < 1e-9); assert.equal(mod.relativeLuminance('#000'), 0);"],
        ['pure red is just the red weight', "assert.ok(Math.abs(mod.relativeLuminance('#ff0000') - 0.2126) < 1e-9);"],
        ['mid grey is NOT 0.5 (gamma)', "const l = mod.relativeLuminance('#808080'); assert.ok(Math.abs(l - 0.21586) < 1e-4, 'got ' + l);"],
        ['a blue', "assert.ok(Math.abs(mod.relativeLuminance('#336699') - 0.12506) < 1e-4);"],
        ['dark channel uses the linear segment', "assert.ok(Math.abs(mod.relativeLuminance('#0a0a0a') - (10 / 255) / 12.92) < 1e-9);"],
      ],
      hints: ['Parse the hex first (reuse hexToRgb).', 'Apply the piecewise linearization to each channel before weighting.'],
      why: 'Mid grey #808080 has luminance about 0.216, not 0.5: sRGB values are gamma-encoded, and linearizing recovers physical brightness. That is why naive "average the channels" contrast checks are badly wrong for mid-tones.',
      skills: ['a11y-audit'],
    }),
    drill({
      slug: 'contrast-ratio',
      title: 'Contrast ratio',
      prompt: 'Export `contrastRatio(hexA, hexB)` returning `(L_lighter + 0.05) / (L_darker + 0.05)` using relative luminance as defined in this lesson. Do not round.',
      fn: 'contrastRatio',
      params: 'hexA, hexB',
      sol: COLOR_FNS.replace('function contrastRatio', 'export function contrastRatio'),
      tests: [
        ['black on white is 21', "assert.ok(Math.abs(mod.contrastRatio('#000000', '#ffffff') - 21) < 1e-9);"],
        ['order does not matter', "assert.equal(mod.contrastRatio('#336699', '#f0f0f0'), mod.contrastRatio('#f0f0f0', '#336699'));"],
        ['the #777 / #767676 boundary', "const a = mod.contrastRatio('#777777', '#ffffff'); const b = mod.contrastRatio('#767676', '#fff'); assert.ok(a < 4.5 && a > 4.47, 'got ' + a); assert.ok(b >= 4.5 && b < 4.55, 'got ' + b);"],
        ['identical colors are 1', "assert.equal(mod.contrastRatio('#abc', '#aabbcc'), 1);"],
        ['an orange that fails', "assert.ok(Math.abs(mod.contrastRatio('#ff6600', '#ffffff') - 2.936) < 1e-3);"],
      ],
      hints: ["The formula needs the lighter colour's luminance on top, whichever argument it came from.", 'Compute both luminances; Math.max/Math.min pick lighter and darker.'],
      why: 'The +0.05 terms model ambient light flare so that black never yields division by zero, and taking max/min makes the measure symmetric. Returning the raw ratio leaves rounding decisions — which must never round up — to the caller.',
      skills: ['a11y-audit'],
    }),
    cases({
      slug: 'wcag-level',
      title: 'Map a ratio to a WCAG level',
      prompt: 'Export `wcagLevel(ratio, large)` returning `"AAA"`, `"AA"`, or `"fail"`. Normal text: ≥ 7 → AAA, ≥ 4.5 → AA. Large text (`large === true`): ≥ 4.5 → AAA, ≥ 3 → AA. Compare the raw ratio — no rounding.',
      fn: 'wcagLevel',
      params: 'ratio, large',
      sol: "export function wcagLevel(ratio, large) {\n  const [aaa, aa] = large ? [4.5, 3] : [7, 4.5];\n  if (ratio >= aaa) return 'AAA';\n  if (ratio >= aa) return 'AA';\n  return 'fail';\n}",
      cases: [
        [[21, false], 'AAA'],
        [[7, false], 'AAA'],
        [[4.5, false], 'AA'],
        [[4.478, false], 'fail'],
        [[4.5, true], 'AAA'],
        [[3.03, true], 'AA'],
        [[2.99, true], 'fail'],
      ],
      hints: ["Large text has lower thresholds. Choose the two thresholds first, then compare.", 'Pick the two thresholds based on `large`, then compare with >=.'],
      why: 'The thresholds are inclusive ("at least 4.5:1"), so exactly 4.5 passes, while 4.478 fails even though it displays as "4.48". Choosing the threshold pair up front keeps the comparison logic identical for both text sizes.',
      skills: ['a11y-audit'],
    }),
    cases({
      slug: 'is-large-text',
      title: 'Is it large text?',
      prompt: 'Export `isLargeText({ sizePx, bold })` returning true when `sizePx >= 24`, or when `bold` is true and `sizePx >= 18.66`.',
      fn: 'isLargeText',
      params: '{ sizePx, bold }',
      sol: 'export function isLargeText({ sizePx, bold }) {\n  return sizePx >= 24 || (bold === true && sizePx >= 18.66);\n}',
      cases: [
        [[{ sizePx: 24, bold: false }], true],
        [[{ sizePx: 23.9, bold: false }], false],
        [[{ sizePx: 19, bold: true }], true],
        [[{ sizePx: 18, bold: true }], false],
        [[{ sizePx: 32 }], true],
      ],
      hints: ["Two separate ways to count as large: by size alone, or bold and a smaller size.", 'Two conditions joined with ||.'],
      why: 'Larger and bolder strokes stay legible at lower contrast, so WCAG relaxes the requirement to 3:1 — but only above these exact sizes (18pt and 14pt bold, converted to CSS pixels).',
      skills: ['a11y-audit'],
    }),
    suite({
      slug: 'tw-wcag-level',
      title: 'Write the wcagLevel test suite',
      contract:
        'Candidate signature: wcagLevel(ratio, large). Returns "AAA", "AA", or "fail". Normal text (large false): ratio >= 7 → "AAA", ratio >= 4.5 → "AA", else "fail". Large text (large true): ratio >= 4.5 → "AAA", ratio >= 3 → "AA", else "fail". Thresholds are inclusive and the raw ratio is compared without rounding.',
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          assert.equal(candidate(21, false), 'AAA');
          assert.equal(candidate(7, false), 'AAA');
          assert.equal(candidate(4.5, false), 'AA');
          assert.equal(candidate(4.47, false), 'fail');
          assert.equal(candidate(4.5, true), 'AAA');
          assert.equal(candidate(3, true), 'AA');
          assert.equal(candidate(2.9, true), 'fail');
          assert.equal(candidate(5, false), 'AA');
        }
      `,
      candidates: [
        ['accepts the threshold-pair implementation', "(r, large) => { const [aaa, aa] = large ? [4.5, 3] : [7, 4.5]; return r >= aaa ? 'AAA' : r >= aa ? 'AA' : 'fail'; }", true],
        ['accepts the nested-if implementation', "(r, large) => { if (large) { if (r >= 4.5) return 'AAA'; if (r >= 3) return 'AA'; return 'fail'; } if (r >= 7) return 'AAA'; if (r >= 4.5) return 'AA'; return 'fail'; }", true],
        ['detects exclusive thresholds (> instead of >=)', "(r, large) => { const [aaa, aa] = large ? [4.5, 3] : [7, 4.5]; return r > aaa ? 'AAA' : r > aa ? 'AA' : 'fail'; }", false],
        ['detects rounding the ratio first', "(r, large) => { const x = Math.round(r * 10) / 10; const [aaa, aa] = large ? [4.5, 3] : [7, 4.5]; return x >= aaa ? 'AAA' : x >= aa ? 'AA' : 'fail'; }", false],
        ['detects ignoring the large flag', "(r) => (r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : 'fail')", false],
        ['detects using the large thresholds for everything', "(r) => (r >= 4.5 ? 'AAA' : r >= 3 ? 'AA' : 'fail')", false],
      ],
      hints: [
        'Test every threshold exactly at its boundary value.',
        'A value just below a threshold that would round up to it (like 4.47) catches rounding.',
        'Test the same ratio with large true and false to prove the flag matters.',
      ],
      why: 'Boundary values (exactly 7, 4.5, 3) catch exclusive comparisons; 4.47 catches rounding-before-comparing; pairs like 4.5 normal versus 4.5 large prove the flag changes the outcome in both directions. Every assertion is aimed at a plausible real bug.',
      skills: ['testing', 'a11y-audit'],
    }),
    cases({
      slug: 'sort-issues',
      title: 'Sort audit issues',
      prompt: 'Export `sortIssues(issues)` returning a NEW array of `{ severity, rule, target }` sorted by severity (`error`, then `warning`, then `info`), then `rule`, then `target` (plain string comparison). Do not mutate the input array.',
      fn: 'sortIssues',
      params: 'issues',
      sol: SEV_SORT.replace('function sortIssues', 'export function sortIssues'),
      cases: [
        [[[
          { severity: 'info', rule: 'b', target: 'x' },
          { severity: 'error', rule: 'link-name', target: '/z' },
          { severity: 'warning', rule: 'heading-skip', target: 'h4:0' },
          { severity: 'error', rule: 'img-alt', target: 'b.png' },
          { severity: 'error', rule: 'link-name', target: '/a' },
        ]], [
          { severity: 'error', rule: 'img-alt', target: 'b.png' },
          { severity: 'error', rule: 'link-name', target: '/a' },
          { severity: 'error', rule: 'link-name', target: '/z' },
          { severity: 'warning', rule: 'heading-skip', target: 'h4:0' },
          { severity: 'info', rule: 'b', target: 'x' },
        ]],
        [[[]], []],
        [[[{ severity: 'info', rule: 'a', target: 'a' }, { severity: 'warning', rule: 'a', target: 'b' }, { severity: 'warning', rule: 'a', target: 'a' }]], [{"severity":"warning","rule":"a","target":"a"},{"severity":"warning","rule":"a","target":"b"},{"severity":"info","rule":"a","target":"a"}], "severity is ranked, not alphabetical, and target breaks ties"],
      ],
      hints: ['Copy with [...issues] before sorting — sort mutates.', 'Chain comparisons with ||: severity rank, then rule, then target.'],
      why: 'Errors first means the most important work leads the report; the secondary keys make the order total, so two runs over the same page produce byte-identical output that diffs cleanly in CI. Copying before sorting keeps callers’ arrays intact.',
      skills: ['data-transformation', 'immutability'],
    }),
    cases({
      slug: 'format-report',
      title: 'Format a text report',
      prompt: code`
        Export \`formatReport(issues)\` returning a string. With no issues return \`"No issues found"\`. Otherwise the first line is
        \`"N issue(s) — error: E, warning: W, info: I"\` (use \`"1 issue"\` for one, \`"N issues"\` otherwise), followed by one line per issue,
        sorted as in the previous drill, formatted \`"SEVERITY rule target"\` with the severity uppercased. Lines are joined with \`\\n\`.
      `,
      fn: 'formatReport',
      params: 'issues',
      sol: SEV_SORT + '\n' + code`
        export function formatReport(issues) {
          if (issues.length === 0) return 'No issues found';
          const count = (s) => issues.filter((i) => i.severity === s).length;
          const head = (issues.length === 1 ? '1 issue' : issues.length + ' issues') + ' — error: ' + count('error') + ', warning: ' + count('warning') + ', info: ' + count('info');
          return [head, ...sortIssues(issues).map((i) => i.severity.toUpperCase() + ' ' + i.rule + ' ' + i.target)].join('\\n');
        }
      `,
      cases: [
        [[[{ severity: 'warning', rule: 'heading-skip', target: 'h3:0' }, { severity: 'error', rule: 'img-alt', target: 'hero.png' }]], '2 issues — error: 1, warning: 1, info: 0\nERROR img-alt hero.png\nWARNING heading-skip h3:0'],
        [[[{ severity: 'info', rule: 'vague-link', target: '/more' }]], '1 issue — error: 0, warning: 0, info: 1\nINFO vague-link /more'],
        [[[]], 'No issues found'],
      ],
      hints: ['Count per severity with filter.', 'Build an array of lines and join with "\\n".'],
      why: 'A summary line answers "how bad is it?" at a glance; one line per finding with a stable format is easy to grep and to diff between builds. Handling the singular and the empty case is what makes generated text read as if a person wrote it.',
      skills: ['data-transformation', 'a11y-audit'],
    }),
    drill({
      slug: 'audit-page-capstone',
      title: 'Capstone: full page audit with contrast',
      difficulty: 3,
      prompt: code`
        Export \`auditPage(tree)\` returning \`{ counts: { error, warning }, issues }\` where \`issues\` are sorted by severity (error first), then rule,
        then target. Each issue is \`{ severity, rule, target }\`; contrast issues also have \`detail\`.
        **Target** of an element: \`"#" + id\` if it has an id, else \`"<tag>:<n>"\` where n is the 0-based count of earlier elements with the same tag in document order.
        Rules:
        - \`img-alt\` (error): an \`img\` with no alt attribute;
        - \`link-name\` (error): an \`a\` with href whose accessible name is empty (aria-label, else text where img contributes its alt);
        - \`duplicate-id\` (error): once per id used more than once, target \`"#" + id\`;
        - \`heading-skip\` (warning): a heading whose level exceeds the previous heading’s level by more than 1;
        - \`contrast\` (error): an element with at least one direct non-blank text child whose text fails AA. Styles come from the \`style\`
          attribute (\`"prop: value; ..."\`): \`color\`, \`background-color\`, \`font-size\` (px), \`font-weight\` (\`bold\` or a number ≥ 700 is bold). All four are
          inherited from the nearest ancestor that sets them; defaults are \`#000000\`, \`#ffffff\`, 16px, not bold. Large text: ≥ 24px, or bold and ≥ 18.66px.
          Required ratio is 3 for large text, else 4.5. \`detail\` is the ratio floored to 2 decimals with \`toFixed(2)\`, e.g. \`"2.84:1 < 4.5:1"\` or \`"2.93:1 < 3:1"\`.
      ` + TREE,
      fn: 'auditPage',
      params: 'tree',
      sol: COLOR_FNS + '\n' + SEV_SORT + '\n' + NAME_FN + '\n' + code`
        function parseStyle(s) {
          const out = {};
          for (const part of (s ?? '').split(';')) {
            const i = part.indexOf(':');
            if (i === -1) continue;
            out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
          }
          return out;
        }
        export function auditPage(tree) {
          const issues = [];
          const ids = new Map();
          const tagCounts = {};
          let prevLevel = null;
          (function walk(n, inherited) {
            if (typeof n === 'string') return;
            const nth = tagCounts[n.tag] ?? 0;
            tagCounts[n.tag] = nth + 1;
            const a = n.attrs;
            const target = a.id !== undefined ? '#' + a.id : n.tag + ':' + nth;
            if (a.id !== undefined) ids.set(a.id, (ids.get(a.id) ?? 0) + 1);
            const st = parseStyle(a.style);
            const style = { ...inherited };
            if (st.color) style.color = st.color;
            if (st['background-color']) style.bg = st['background-color'];
            if (st['font-size']) style.size = parseFloat(st['font-size']);
            if (st['font-weight']) style.bold = st['font-weight'] === 'bold' || Number(st['font-weight']) >= 700;
            if (n.tag === 'img' && a.alt === undefined) issues.push({ severity: 'error', rule: 'img-alt', target });
            if (n.tag === 'a' && a.href !== undefined && linkName(n) === '') issues.push({ severity: 'error', rule: 'link-name', target });
            const hm = /^h([1-6])$/.exec(n.tag);
            if (hm) {
              const level = Number(hm[1]);
              if (prevLevel !== null && level > prevLevel + 1) issues.push({ severity: 'warning', rule: 'heading-skip', target });
              prevLevel = level;
            }
            if (n.children.some((c) => typeof c === 'string' && c.trim())) {
              const large = style.size >= 24 || (style.bold && style.size >= 18.66);
              const need = large ? 3 : 4.5;
              const r = contrastRatio(style.color, style.bg);
              if (r < need) issues.push({ severity: 'error', rule: 'contrast', target, detail: (Math.floor(r * 100) / 100).toFixed(2) + ':1 < ' + need + ':1' });
            }
            n.children.forEach((c) => walk(c, style));
          })(tree, { color: '#000000', bg: '#ffffff', size: 16, bold: false });
          for (const [id, c] of ids) if (c > 1) issues.push({ severity: 'error', rule: 'duplicate-id', target: '#' + id });
          const sorted = sortIssues(issues);
          return {
            counts: { error: sorted.filter((i) => i.severity === 'error').length, warning: sorted.filter((i) => i.severity === 'warning').length },
            issues: sorted,
          };
        }
      `,
      tests: [
        ['audits the sample shop page', `assert.deepStrictEqual(mod.auditPage(${J(CAPSTONE_PAGE)}), {
          counts: { error: 6, warning: 1 },
          issues: [
            { severity: 'error', rule: 'contrast', target: '#banner', detail: '3.18:1 < 4.5:1' },
            { severity: 'error', rule: 'contrast', target: 'p:0', detail: '2.84:1 < 4.5:1' },
            { severity: 'error', rule: 'contrast', target: 'p:3', detail: '3.54:1 < 4.5:1' },
            { severity: 'error', rule: 'duplicate-id', target: '#help' },
            { severity: 'error', rule: 'img-alt', target: 'img:0' },
            { severity: 'error', rule: 'link-name', target: 'a:0' },
            { severity: 'warning', rule: 'heading-skip', target: 'h3:0' },
          ],
        });`],
        ['a clean page', `assert.deepStrictEqual(mod.auditPage(${J(h('main', {}, h('h1', {}, 'Hi'), h('h2', {}, 'There'), h('p', {}, 'Text'), h('a', { href: '/' }, 'Home')))}), { counts: { error: 0, warning: 0 }, issues: [] });`],
        ['inherits background, uses defaults, floors the ratio', `const t = ${J(h('div', { style: 'background-color:#000000' }, h('p', {}, 'invisible'), h('p', { style: 'color: #666' }, 'dim'), h('p', { style: 'color:#666; font-size: 30px' }, 'large dim')))}; assert.deepStrictEqual(mod.auditPage(t).issues, [
          { severity: 'error', rule: 'contrast', target: 'p:0', detail: '1.00:1 < 4.5:1' },
          { severity: 'error', rule: 'contrast', target: 'p:1', detail: '3.65:1 < 4.5:1' },
        ]);`],
        ['large bold threshold uses 3:1', `const t = ${J(h('section', { style: 'font-weight: 700' }, h('p', { style: 'color:#ff6600; font-size:19px' }, 'Orange'), h('p', { style: 'color:#ff6600; font-weight: normal; font-size: 19px' }, 'Thin')))}; assert.deepStrictEqual(mod.auditPage(t).issues, [
          { severity: 'error', rule: 'contrast', target: 'p:0', detail: '2.93:1 < 3:1' },
          { severity: 'error', rule: 'contrast', target: 'p:1', detail: '2.93:1 < 4.5:1' },
        ]);`],
      ],
      hints: [
        'Walk once, passing the inherited style object down; merge each element’s parsed style into a copy.',
        'Count elements per tag as you enter them to build targets like "p:3".',
        'Collect everything, add duplicate ids after the walk, then sort with the severity/rule/target comparator.',
      ],
      why: 'The capstone combines every technique in the course: recursive traversal with inherited context (CSS cascading in miniature), accessible-name computation, global checks after a full pass, WCAG luminance math with no rounding up, and a stable, severity-first report. Like real tools, it can only check what is computable — the report is a starting point for manual review, not a certificate.',
      skills: ['a11y-audit', 'recursion'],
    }),
    drill({
      slug: 'palette-report',
      title: 'Design-token contrast report',
      prompt: code`
        Audit a design system’s palette before any page exists. Export \`paletteReport(tokens, pairs)\` where \`tokens\` maps names to hex colors
        and \`pairs\` is an array of \`{ fg, bg, large }\` token names. Return one line per FAILING pair (AA: 3 for large, else 4.5), sorted by ratio
        ascending (ties keep input order): \`"<fg> on <bg>: <ratio>:1 needs <need>:1"\`, with the ratio floored to 2 decimals via \`toFixed(2)\`.
        If a pair names an unknown token, throw an \`Error\` mentioning that token.
      `,
      fn: 'paletteReport',
      params: 'tokens, pairs',
      sol: COLOR_FNS + '\n' + code`
        export function paletteReport(tokens, pairs) {
          const rows = [];
          pairs.forEach(({ fg, bg, large }, i) => {
            for (const t of [fg, bg]) if (!(t in tokens)) throw new Error('unknown token: ' + t);
            const r = contrastRatio(tokens[fg], tokens[bg]);
            const need = large ? 3 : 4.5;
            if (r < need) rows.push({ r, i, line: fg + ' on ' + bg + ': ' + (Math.floor(r * 100) / 100).toFixed(2) + ':1 needs ' + need + ':1' });
          });
          return rows.sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.line);
        }
      `,
      tests: [
        ['reports failing pairs, worst first', "const tokens = { text: '#1a1a1a', muted: '#888888', brand: '#005fcc', accent: '#ff6600', bg: '#ffffff', subtle: '#f5f5f5' }; const pairs = [{ fg: 'text', bg: 'bg' }, { fg: 'muted', bg: 'bg' }, { fg: 'muted', bg: 'bg', large: true }, { fg: 'accent', bg: 'bg', large: true }, { fg: 'brand', bg: 'subtle' }]; assert.deepStrictEqual(mod.paletteReport(tokens, pairs), ['accent on bg: 2.93:1 needs 3:1', 'muted on bg: 3.54:1 needs 4.5:1']);"],
        ['all passing → empty', "assert.deepStrictEqual(mod.paletteReport({ a: '#000', b: '#fff' }, [{ fg: 'a', bg: 'b' }, { fg: 'b', bg: 'a', large: true }]), []);"],
        ['unknown tokens throw', "assert.throws(() => mod.paletteReport({ a: '#000' }, [{ fg: 'a', bg: 'paper' }]), /paper/);"],
        ['ties keep input order', "const t = { x: '#999', y: '#fff' }; assert.deepStrictEqual(mod.paletteReport(t, [{ fg: 'x', bg: 'y' }, { fg: 'y', bg: 'x' }]), ['x on y: 2.84:1 needs 4.5:1', 'y on x: 2.84:1 needs 4.5:1']);"],
      ],
      hints: ['Reuse contrastRatio; keep the raw ratio for sorting and format only for output.', 'Record the input index to break ties.'],
      why: 'Checking token pairs catches contrast failures once, at the source, instead of on every page that uses them. Sorting by raw ratio (not the floored display value) puts the worst offenders first, and failing loudly on unknown tokens catches typos in the pair list.',
      skills: ['a11y-audit', 'data-transformation'],
      reviewOf: ref('contrast-reports', 'audit-page-capstone'),
    }),
  ]
);

export default module_('auditing', 'Auditing and Reports', [miniLinters, contrastReports, systemsView]);
