import { lesson, module_, quiz, outputEx, code } from '../_lib.mjs';
import { h, J, TREE, drill, cases } from './_kit.mjs';

const ref = (l, s) => `web-a11y-html/aria-keyboard/${l}/${s}`;

// Tabs widget used by the tabs audit.
const tab = (id, panel, selected) => h('button', { role: 'tab', id, 'aria-controls': panel, 'aria-selected': selected ? 'true' : 'false', tabindex: selected ? '0' : '-1' }, id);
const panel = (id, tabId, hidden) => h('div', hidden ? { role: 'tabpanel', id, 'aria-labelledby': tabId, hidden: '' } : { role: 'tabpanel', id, 'aria-labelledby': tabId }, 'content ' + id);
const GOOD_TABS = h('div', {},
  h('div', { role: 'tablist', 'aria-label': 'Settings' }, tab('t1', 'p1', true), tab('t2', 'p2', false)),
  panel('p1', 't1', false),
  panel('p2', 't2', true));

// ---------- Lesson: aria-states ----------

const ariaStates = lesson(
  'aria-states',
  'ARIA Roles, States, and When Not to Use Them',
  `
## The first rule of ARIA: don't (if HTML can)

ARIA attributes change what assistive technology is **told** — nothing else. \`role="button"\` on a \`<div>\` makes a screen reader say "button", but the div is still not focusable, still ignores Enter and Space, and still is not submitted with forms. Native elements bring role, focus, keyboard behavior, and state together. So the rules, in order:

1. Use a native element (\`<button>\`, \`<a href>\`, \`<input type="checkbox">\`, \`<details>\`) whenever one exists.
2. Don't add roles that repeat the native one (\`<nav role="navigation">\`) — harmless at best, confusing in reviews.
3. When you do build a custom widget (tabs, a listbox), its ARIA **states must stay in sync** with what is on screen: \`aria-expanded\`, \`aria-selected\`, \`aria-checked\`, \`aria-pressed\`.
4. Never hide focusable content with \`aria-hidden="true"\` — keyboard users can tab into something the screen reader claims does not exist.

ARIA states are strings: \`"true"\`, \`"false"\`, and for checkboxes and toggle buttons also \`"mixed"\`. A value like \`"yes"\` or \`"1"\` is invalid and gets ignored.

### Worked example: a disclosure toggle as a pure function

~~~js
function toggleDisclosure(button, panel) {
  const open = button.attrs['aria-expanded'] !== 'true';      // flip the state
  const { hidden, ...rest } = panel.attrs;                     // drop hidden...
  return [
    { ...button, attrs: { ...button.attrs, 'aria-expanded': String(open) } },
    { ...panel, attrs: open ? rest : { ...rest, hidden: '' } }, // ...re-add when closed
  ];
}
~~~

Line by line: the new state is the opposite of the button's current \`aria-expanded\`. The panel's \`hidden\` attribute is removed with rest destructuring and re-added only when closing. Both elements are rebuilt, never mutated, and they are updated **together** — the button's announced state ("expanded") and the panel's real visibility cannot drift apart. That pairing is the essence of every ARIA widget.

### Common mistakes

- \`role="button"\` without \`tabindex="0"\` and Enter/Space handlers.
- Updating the visual state in CSS but forgetting the ARIA attribute (the screen reader keeps saying "collapsed").
- \`aria-controls\`/\`aria-labelledby\` pointing at ids that do not exist.
- \`aria-hidden="true"\` on a container that still holds links or buttons.
`,
  [
    quiz({
      slug: 'quiz-first-rule',
      hints: ['Which option gets focus and Enter/Space activation for free?'],
      prompt: 'You need a control that toggles bold formatting on and off. What is the best markup?',
      options: [
        '`<button type="button" aria-pressed="false">Bold</button>`, flipping aria-pressed when toggled',
        '`<div role="button" tabindex="0" aria-pressed="false">Bold</div>`, flipping aria-pressed when toggled',
        '`<span onclick="toggleBold()">Bold</span>`',
        '`<a href="#" role="switch">Bold</a>`',
      ],
      answer: 0,
      skills: ['aria'],
      explanation:
        'A native button already provides role, focus, and Enter/Space activation; aria-pressed is the one thing HTML lacks for a toggle, so ARIA fills exactly that gap. The div version needs tabindex and keyboard handlers to catch up; the span and fake link are worse.',
    }),
    quiz({
      slug: 'quiz-aria-hidden-focusable',
      hints: ['aria-hidden changes the accessibility tree — does it change the tab order?'],
      prompt: 'A modal is open, so the page behind it gets `aria-hidden="true"`. The background still contains links. What problem remains?',
      options: [
        'Keyboard users can still Tab to those links, landing on content the screen reader says is not there',
        'None — aria-hidden also removes every element inside it from the tab order, so keyboard users skip them too',
        'The links become invisible',
        'aria-hidden is invalid on a div',
      ],
      answer: 0,
      skills: ['aria'],
      explanation:
        'aria-hidden only removes content from the accessibility tree; it does not change focusability or visibility. Background content must also be made inert (the `inert` attribute) or focus must be trapped in the dialog.',
    }),
    quiz({
      slug: 'quiz-div-button',
      hints: ['role changes only the announcement; what about focus and keys?'],
      difficulty: 2,
      prompt: 'If you truly must use `<div role="button">`, what else is required for keyboard users?',
      options: [
        '`tabindex="0"` plus handlers that activate it on Enter and on Space',
        'Nothing — role="button" makes it behave exactly like a native button element',
        '`aria-label` only',
        '`tabindex="1"` so it is reached first',
      ],
      answer: 0,
      skills: ['aria'],
      explanation:
        'role changes the announcement only. tabindex="0" puts it in the natural tab order, and you must reproduce button activation: Enter on keydown, Space on keyup. Positive tabindex values reorder the whole page and should be avoided.',
    }),
    outputEx({
      slug: 'output-toggle',
      prompt: 'A disclosure is toggled twice. Predict exactly what this prints.',
      code: code`
        function toggle(button, panel) {
          const open = button.attrs['aria-expanded'] !== 'true';
          const { hidden, ...rest } = panel.attrs;
          return [{ ...button, attrs: { ...button.attrs, 'aria-expanded': String(open) } }, { ...panel, attrs: open ? rest : { ...rest, hidden: '' } }];
        }
        let b = { tag: 'button', attrs: { 'aria-expanded': 'false' }, children: ['FAQ'] };
        let p = { tag: 'div', attrs: { id: 'faq', hidden: '' }, children: [] };
        const original = p;
        [b, p] = toggle(b, p);
        console.log(b.attrs['aria-expanded'], 'hidden' in p.attrs);
        [b, p] = toggle(b, p);
        console.log(b.attrs['aria-expanded'], 'hidden' in p.attrs, 'hidden' in original.attrs);
      `,
      difficulty: 2,
      hints: ['The original panel object is never modified.'],
      skills: ['aria', 'immutability'],
      explanation:
        'The first toggle opens: aria-expanded becomes "true" and hidden is dropped. The second closes: "false" and hidden is back. The original panel still has hidden because each toggle builds new objects — which is what lets a UI framework detect the change and lets tests compare before and after.',
    }),
    cases({
      slug: 'redundant-roles',
      title: 'Find redundant roles',
      prompt: code`
        Export \`redundantRoles(tree)\` returning \`"tag[role=ROLE]"\` for every element whose explicit \`role\` equals its implicit role, in document order.
        Implicit roles: \`button\`→button, \`nav\`→navigation, \`main\`→main, \`ul\`/\`ol\`→list, \`li\`→listitem, \`aside\`→complementary,
        \`form\`→form, \`table\`→table, \`h1\`–\`h6\`→heading, and \`a\` → link **only when it has an href**.
      ` + TREE,
      fn: 'redundantRoles',
      params: 'tree',
      sol: code`
        const IMPLICIT = { button: 'button', nav: 'navigation', main: 'main', ul: 'list', ol: 'list', li: 'listitem', aside: 'complementary', form: 'form', table: 'table' };
        function implicitRole(n) {
          if (/^h[1-6]$/.test(n.tag)) return 'heading';
          if (n.tag === 'a') return n.attrs.href !== undefined ? 'link' : null;
          return IMPLICIT[n.tag] ?? null;
        }
        export function redundantRoles(node, out = []) {
          if (typeof node === 'string') return out;
          if (node.attrs.role !== undefined && node.attrs.role === implicitRole(node)) out.push(node.tag + '[role=' + node.attrs.role + ']');
          for (const c of node.children) redundantRoles(c, out);
          return out;
        }
      `,
      cases: [
        [[h('body', {}, h('nav', { role: 'navigation' }, h('ul', { role: 'list' }, h('li', {}, h('a', { href: '/', role: 'link' }, 'Home')))), h('main', { role: 'region' }, h('h2', { role: 'heading' }, 'x')))], ['nav[role=navigation]', 'ul[role=list]', 'a[role=link]', 'h2[role=heading]']],
        [[h('div', {}, h('a', { role: 'link' }, 'no href'), h('button', { role: 'tab' }, 'Tab'), h('div', { role: 'button' }, 'x'))], []],
        [[h('div', {}, h('a', { role: 'link' }, 'x'), h('h4', { role: 'heading' }, 'y'), h('aside', { role: 'complementary' }), h('button', { role: 'link' }, 'z'))], ["h4[role=heading]","aside[role=complementary]"], "a link needs an href, and other tags"],
      ],
      hints: ["For each element, work out the role it already has from its tag, then compare it with the explicit role.", 'Write implicitRole(node) first; headings and links need special cases.'],
      why: 'Redundant roles usually signal ARIA added by habit rather than need. Note the exceptions: `<a>` without href has no link role (so role="link" there is not redundant — though a real href is the better fix), and a role that differs from the implicit one is an override, not a duplicate.',
      skills: ['aria', 'a11y-audit'],
    }),
    drill({
      slug: 'toggle-disclosure',
      title: 'Toggle a disclosure immutably',
      prompt: code`
        Export \`toggleDisclosure(button, panel)\` returning \`[newButton, newPanel]\`. Flip the button’s \`aria-expanded\` (\`"true"\` ↔ \`"false"\`;
        a missing value counts as \`"false"\`). When the result is expanded the panel must NOT have a \`hidden\` attribute; when collapsed it
        must have \`hidden: ""\`. Keep all other attributes and children. Do not mutate the inputs.
      ` + TREE,
      fn: 'toggleDisclosure',
      params: 'button, panel',
      sol: code`
        export function toggleDisclosure(button, panel) {
          const open = button.attrs['aria-expanded'] !== 'true';
          const { hidden, ...rest } = panel.attrs;
          return [
            { ...button, attrs: { ...button.attrs, 'aria-expanded': String(open) } },
            { ...panel, attrs: open ? rest : { ...rest, hidden: '' } },
          ];
        }
      `,
      tests: [
        ['opens a closed disclosure', `const [b, p] = mod.toggleDisclosure(${J(h('button', { 'aria-expanded': 'false', 'aria-controls': 'faq' }, 'FAQ'))}, ${J(h('div', { id: 'faq', hidden: '' }, 'Answer'))}); assert.deepStrictEqual(b, ${J(h('button', { 'aria-expanded': 'true', 'aria-controls': 'faq' }, 'FAQ'))}); assert.deepStrictEqual(p, ${J(h('div', { id: 'faq' }, 'Answer'))});`],
        ['closes an open disclosure', `const [b, p] = mod.toggleDisclosure(${J(h('button', { 'aria-expanded': 'true' }, 'More'))}, ${J(h('div', { id: 'm', class: 'x' }, 'body'))}); assert.equal(b.attrs['aria-expanded'], 'false'); assert.deepStrictEqual(p.attrs, { id: 'm', class: 'x', hidden: '' });`],
        ['missing aria-expanded counts as collapsed', `const [b, p] = mod.toggleDisclosure(${J(h('button', {}, 'Go'))}, ${J(h('div', { hidden: '' }))}); assert.equal(b.attrs['aria-expanded'], 'true'); assert.equal('hidden' in p.attrs, false);`],
        ['does not mutate', `const b0 = ${J(h('button', { 'aria-expanded': 'false' }, 'x'))}; const p0 = ${J(h('div', { hidden: '' }))}; const snap = JSON.stringify([b0, p0]); mod.toggleDisclosure(b0, p0); assert.equal(JSON.stringify([b0, p0]), snap);`],
      ],
      hints: ['Compute the new open state from the button alone.', 'Rest destructuring ({ hidden, ...rest }) drops one key without mutating.'],
      why: 'Updating the trigger’s state and the target’s visibility in one function makes them impossible to desynchronize — the most common ARIA bug in custom widgets. Returning new objects keeps the function pure and easy to test.',
      skills: ['aria', 'immutability'],
    }),
    cases({
      slug: 'invalid-state-values',
      title: 'Validate ARIA state values',
      prompt: code`
        Export \`invalidStateValues(tree)\` returning \`"<who>:<attr>=<value>"\` for every invalid state value, in document order (attributes in object order).
        Allowed values: \`aria-expanded\`, \`aria-selected\`, \`aria-hidden\` → \`"true"\`/\`"false"\`; \`aria-checked\`, \`aria-pressed\` → \`"true"\`/\`"false"\`/\`"mixed"\`.
        \`<who>\` is \`attrs.id\`, else the tag. Other attributes are ignored.
      ` + TREE,
      fn: 'invalidStateValues',
      params: 'tree',
      sol: code`
        const BOOL = ['true', 'false'];
        const TRI = ['true', 'false', 'mixed'];
        const ALLOWED = { 'aria-expanded': BOOL, 'aria-selected': BOOL, 'aria-hidden': BOOL, 'aria-checked': TRI, 'aria-pressed': TRI };
        export function invalidStateValues(node, out = []) {
          if (typeof node === 'string') return out;
          for (const [k, v] of Object.entries(node.attrs))
            if (ALLOWED[k] && !ALLOWED[k].includes(v)) out.push((node.attrs.id ?? node.tag) + ':' + k + '=' + v);
          for (const c of node.children) invalidStateValues(c, out);
          return out;
        }
      `,
      cases: [
        [[h('div', {}, h('button', { id: 'menu', 'aria-expanded': 'yes' }, 'Menu'), h('div', { role: 'checkbox', 'aria-checked': 'mixed' }, 'All'), h('button', { 'aria-pressed': '1', 'aria-hidden': 'False' }, 'B'))], ['menu:aria-expanded=yes', 'button:aria-pressed=1', 'button:aria-hidden=False']],
        [[h('div', { 'aria-selected': 'mixed', id: 't' }, h('span', { 'aria-checked': 'true' }))], ['t:aria-selected=mixed']],
        [[h('div', { id: 'root', 'aria-checked': 'TRUE' }, h('span', { 'aria-selected': 'mixed', 'aria-pressed': 'mixed', 'aria-busy': 'maybe' }))], ["root:aria-checked=TRUE","span:aria-selected=mixed"], "case-sensitive values, mixed is not always allowed, other attributes ignored"],
      ],
      hints: ['A lookup table from attribute name to allowed values keeps this to one loop.', 'Values are case-sensitive: "False" is invalid.'],
      why: 'ARIA values are exact tokens. An invalid one is not an error the browser reports — it is silently treated as if absent, so the widget announces nothing. Only "mixed" is legal for the tri-state attributes, which is why aria-selected="mixed" is flagged.',
      skills: ['aria', 'crud-validation'],
    }),
    cases({
      slug: 'dangling-idrefs',
      title: 'Find dangling id references',
      prompt: code`
        Export \`danglingIdrefs(tree)\` returning a sorted, de-duplicated array of ids that are referenced but do not exist in the tree.
        Reference attributes: \`aria-controls\`, \`aria-labelledby\`, \`aria-describedby\`, \`aria-owns\` (all space-separated lists),
        \`aria-activedescendant\`, and \`for\` (single ids).
      ` + TREE,
      fn: 'danglingIdrefs',
      params: 'tree',
      sol: code`
        const REF_ATTRS = ['aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-owns', 'aria-activedescendant', 'for'];
        export function danglingIdrefs(tree) {
          const ids = new Set();
          const refs = new Set();
          (function walk(n) {
            if (typeof n === 'string') return;
            if (n.attrs.id !== undefined) ids.add(n.attrs.id);
            for (const a of REF_ATTRS) if (n.attrs[a] !== undefined) n.attrs[a].split(' ').filter(Boolean).forEach((r) => refs.add(r));
            n.children.forEach(walk);
          })(tree);
          return [...refs].filter((r) => !ids.has(r)).sort();
        }
      `,
      cases: [
        [[h('div', {}, h('button', { 'aria-controls': 'panel menu' }, 'x'), h('div', { id: 'panel' }), h('label', { for: 'email' }, 'E'), h('ul', { 'aria-activedescendant': 'opt-3', 'aria-labelledby': 'zz  panel' }))], ['email', 'menu', 'opt-3', 'zz']],
        [[h('div', {}, h('input', { id: 'a', 'aria-describedby': 'b' }), h('p', { id: 'b' }, 'hint'))], []],
        [[h('div', {}, h('input', { 'aria-describedby': 'later', 'aria-owns': 'x x' }), h('p', { id: 'later' }, 'ok'))], ["x"], "forward references and repeated ids"],
      ],
      hints: ["A reference can point to an element later in the document, so you need every id before you can judge any reference.", 'Collect ids and references in one walk, compare afterwards — references can point forward.'],
      why: 'Every ARIA relationship is an id reference, and a broken one fails silently. Gathering both sets before comparing handles forward references, and sorting gives deterministic output for reports and tests.',
      skills: ['aria', 'a11y-audit'],
    }),
    cases({
      slug: 'parent-checked',
      title: 'Tri-state "select all" checkbox',
      prompt:
        'Export `parentChecked(children)` taking an array of booleans (the child checkboxes) and returning the parent’s `aria-checked` value: `"true"` if all are checked, `"false"` if none are (or the array is empty), otherwise `"mixed"`.',
      fn: 'parentChecked',
      params: 'children',
      sol: "export function parentChecked(children) {\n  const n = children.filter(Boolean).length;\n  if (n === 0) return 'false';\n  return n === children.length ? 'true' : 'mixed';\n}",
      cases: [
        [[[true, true]], 'true'],
        [[[false, false, false]], 'false'],
        [[[true, false, true]], 'mixed'],
        [[[]], 'false'],
      ],
      hints: ["Three answers: all checked, none checked, or some. Decide where an empty array belongs.", 'Count how many are checked and compare to the total.'],
      why: 'A "select all" checkbox has three meaningful states, and "mixed" is how ARIA communicates the partial one. Deriving the parent state from the children (instead of storing it) means it can never be wrong.',
      skills: ['aria', 'data-transformation'],
    }),
    cases({
      slug: 'hidden-focusable',
      title: 'Focusable content inside aria-hidden',
      prompt: code`
        Export \`hiddenFocusable(tree)\` returning, in document order, \`attrs.id ?? tag\` for every focusable element that is inside
        (or is) an element with \`aria-hidden: "true"\`. Focusable means: has a \`tabindex\` attribute whose integer value is ≥ 0; or, with no
        tabindex, is an \`a\` with \`href\`, or a \`button\`/\`input\`/\`select\`/\`textarea\` without \`disabled\`. A tabindex below 0 makes anything unfocusable.
      ` + TREE,
      fn: 'hiddenFocusable',
      params: 'tree',
      sol: code`
        function focusable(n) {
          if (n.attrs.tabindex !== undefined) return parseInt(n.attrs.tabindex, 10) >= 0;
          if (n.tag === 'a') return n.attrs.href !== undefined;
          return ['button', 'input', 'select', 'textarea'].includes(n.tag) && n.attrs.disabled === undefined;
        }
        export function hiddenFocusable(tree) {
          const out = [];
          (function walk(n, hidden) {
            if (typeof n === 'string') return;
            const h = hidden || n.attrs['aria-hidden'] === 'true';
            if (h && focusable(n)) out.push(n.attrs.id ?? n.tag);
            n.children.forEach((c) => walk(c, h));
          })(tree, false);
          return out;
        }
      `,
      cases: [
        [[h('body', {},
          h('div', { 'aria-hidden': 'true', id: 'page' },
            h('a', { href: '/', id: 'home' }, 'Home'), h('a', {}, 'anchor'), h('button', { disabled: '' }, 'x'),
            h('div', { tabindex: '0', id: 'card' }, h('input', { tabindex: '-1', id: 'q' }), h('textarea', {}))),
          h('button', { id: 'close' }, 'Close'))], ['home', 'card', 'textarea']],
        [[h('div', {}, h('span', { 'aria-hidden': 'true', tabindex: '0' }, '★'), h('div', { 'aria-hidden': 'false' }, h('button', {}, 'ok')))], ['span']],
        [[h('div', {}, h('button', { id: 'visible' }), h('section', { 'aria-hidden': 'false' }, h('a', { href: '/', id: 'shown' })), h('button', { 'aria-hidden': 'true', id: 'self' }), h('div', { 'aria-hidden': 'true' }, h('select', { id: 'sel' }), h('textarea', { tabindex: '-1', id: 'ta' }), h('span', { tabindex: '0' })))], ["self","sel","span"], "aria-hidden false, a hidden element itself, and negative tabindex"],
      ],
      hints: ['Pass a "hidden" flag down the recursion.', 'Check tabindex first — it overrides the element’s natural focusability.'],
      why: 'This catches the dangerous mismatch from the quiz: keyboard focus reaching content that is absent from the accessibility tree. The rule order matters — an explicit tabindex decides focusability before the element type does.',
      skills: ['aria', 'recursion'],
    }),
    drill({
      slug: 'audit-tabs-challenge',
      title: 'Challenge: tabs state consistency',
      difficulty: 3,
      prompt: code`
        Export \`auditTabs(tree)\` validating a tabs widget. If no element has \`role: "tablist"\`, return \`["no-tablist"]\`.
        Otherwise take the first tablist; its tabs are its descendants with \`role: "tab"\`, in order. Return issues:
        1. \`"selected-count:N"\` when the number of tabs with \`aria-selected: "true"\` is not exactly 1 (pushed first);
        2. then for each tab, in order:
           - \`"tabindex:<tabId>"\` if a selected tab’s tabindex is not \`"0"\`, or an unselected tab’s is not \`"-1"\` (roving tabindex);
           - \`"panel-link:<tabId>"\` unless \`aria-controls\` names an element with \`role: "tabpanel"\` whose \`aria-labelledby\` equals the tab id;
           - otherwise (panel linked) \`"panel-hidden:<panelId>"\` if the selected tab’s panel has \`hidden\`, or an unselected tab’s panel lacks it.
      ` + TREE,
      fn: 'auditTabs',
      params: 'tree',
      sol: code`
        function find(n, pred, out = []) {
          if (typeof n === 'string') return out;
          if (pred(n)) out.push(n);
          n.children.forEach((c) => find(c, pred, out));
          return out;
        }
        export function auditTabs(tree) {
          const tablist = find(tree, (n) => n.attrs.role === 'tablist')[0];
          if (!tablist) return ['no-tablist'];
          const byId = {};
          find(tree, (n) => n.attrs.id !== undefined).forEach((n) => { if (!(n.attrs.id in byId)) byId[n.attrs.id] = n; });
          const tabs = find(tablist, (n) => n !== tablist && n.attrs.role === 'tab');
          const issues = [];
          const selectedCount = tabs.filter((t) => t.attrs['aria-selected'] === 'true').length;
          if (selectedCount !== 1) issues.push('selected-count:' + selectedCount);
          for (const t of tabs) {
            const selected = t.attrs['aria-selected'] === 'true';
            if (t.attrs.tabindex !== (selected ? '0' : '-1')) issues.push('tabindex:' + t.attrs.id);
            const p = byId[t.attrs['aria-controls']];
            if (!p || p.attrs.role !== 'tabpanel' || p.attrs['aria-labelledby'] !== t.attrs.id) {
              issues.push('panel-link:' + t.attrs.id);
              continue;
            }
            const isHidden = p.attrs.hidden !== undefined;
            if (selected === isHidden) issues.push('panel-hidden:' + p.attrs.id);
          }
          return issues;
        }
      `,
      tests: [
        ['a correct widget has no issues', `assert.deepStrictEqual(mod.auditTabs(${J(GOOD_TABS)}), []);`],
        ['no tablist', `assert.deepStrictEqual(mod.auditTabs(${J(h('div', {}, h('button', { role: 'tab' }, 'x')))}), ['no-tablist']);`],
        ['two selected tabs, roving and panel visibility broken', `const t = ${J(h('div', {},
          h('div', { role: 'tablist' }, tab('t1', 'p1', true), h('button', { role: 'tab', id: 't2', 'aria-controls': 'p2', 'aria-selected': 'true', tabindex: '-1' }, 't2')),
          panel('p1', 't1', false), panel('p2', 't2', true)))}; assert.deepStrictEqual(mod.auditTabs(t), ['selected-count:2', 'tabindex:t2', 'panel-hidden:p2']);`],
        ['broken panel links', `const t = ${J(h('div', {},
          h('div', { role: 'tablist' }, h('div', {}, tab('a', 'pa', true)), tab('b', 'pb', false), tab('c', 'nope', false)),
          panel('pa', 'b', false), h('div', { id: 'pb', 'aria-labelledby': 'b', hidden: '' })))}; assert.deepStrictEqual(mod.auditTabs(t), ['panel-link:a', 'panel-link:b', 'panel-link:c']);`],
        ['zero selected and an unselected panel left visible', `const t = ${J(h('div', {},
          h('div', { role: 'tablist' }, tab('x', 'px', false), tab('y', 'py', false)),
          panel('px', 'x', false), panel('py', 'y', true)))}; assert.deepStrictEqual(mod.auditTabs(t), ['selected-count:0', 'panel-hidden:px']);`],
      ],
      hints: [
        'Write a generic find(node, predicate) and use it for the tablist, the tabs, and an id index.',
        'Check selection count before looping over tabs.',
        'For each tab: tabindex rule, then the panel link; only check visibility when the link is valid.',
      ],
      why: 'A tabs widget is a set of promises that must agree: exactly one tab is selected, only that tab is in the tab order (roving tabindex), each tab and panel point at each other, and only the selected panel is shown. A consistency validator like this is cheap to run in unit tests on every render.',
      skills: ['aria', 'a11y-audit'],
    }),
    cases({
      slug: 'audit-disclosures',
      title: 'Disclosure state audit',
      prompt: code`
        Audit every disclosure trigger on a page rather than one tabs widget. Export \`auditDisclosures(tree)\` returning, in document order, for each
        element that has \`aria-expanded\` (who = \`attrs.id ?? tag\`):
        - \`"no-controls:<who>"\` if it has no \`aria-controls\`;
        - else \`"missing-target:<who>"\` if no element has that id;
        - else \`"state-mismatch:<who>"\` if it says \`"true"\` but the target has \`hidden\`, or says anything else but the target lacks \`hidden\`.
      ` + TREE,
      fn: 'auditDisclosures',
      params: 'tree',
      sol: code`
        export function auditDisclosures(tree) {
          const byId = {};
          const triggers = [];
          (function walk(n) {
            if (typeof n === 'string') return;
            if (n.attrs.id !== undefined && !(n.attrs.id in byId)) byId[n.attrs.id] = n;
            if (n.attrs['aria-expanded'] !== undefined) triggers.push(n);
            n.children.forEach(walk);
          })(tree);
          const out = [];
          for (const t of triggers) {
            const who = t.attrs.id ?? t.tag;
            const target = t.attrs['aria-controls'];
            if (target === undefined) out.push('no-controls:' + who);
            else if (!byId[target]) out.push('missing-target:' + who);
            else if ((t.attrs['aria-expanded'] === 'true') === (byId[target].attrs.hidden !== undefined)) out.push('state-mismatch:' + who);
          }
          return out;
        }
      `,
      cases: [
        [[h('div', {},
          h('button', { id: 'b1', 'aria-expanded': 'true', 'aria-controls': 'p1' }, 'One'), h('div', { id: 'p1' }, '1'),
          h('button', { id: 'b2', 'aria-expanded': 'false', 'aria-controls': 'p2' }, 'Two'), h('div', { id: 'p2' }, '2'),
          h('button', { 'aria-expanded': 'false' }, 'Three'),
          h('button', { id: 'b4', 'aria-expanded': 'true', 'aria-controls': 'p4' }, 'Four'), h('div', { id: 'p4', hidden: '' }),
          h('button', { id: 'b5', 'aria-expanded': 'false', 'aria-controls': 'p9' }, 'Five'))], ['state-mismatch:b2', 'no-controls:button', 'state-mismatch:b4', 'missing-target:b5']],
        [[GOOD_TABS], []],
        [[h('div', {}, h('button', { id: 'a', 'aria-expanded': 'false' }), h('button', { id: 'b', 'aria-expanded': 'true', 'aria-controls': 'later' }), h('button', { 'aria-expanded': 'false', 'aria-controls': 'gone' }), h('div', { id: 'later', hidden: '' }))], ["no-controls:a","state-mismatch:b","missing-target:button"], "each finding kind, with a forward target"],
      ],
      hints: ['Index ids first; triggers often come before their panels.', 'Compare "says expanded" with "is hidden" — they must disagree.'],
      why: 'Every expandable control makes a claim ("expanded"/"collapsed") that should match reality. Checking claims against the DOM catches the classic bug where CSS or a framework toggles visibility but the ARIA attribute is never updated.',
      skills: ['aria', 'a11y-audit'],
      reviewOf: ref('aria-states', 'audit-tabs-challenge'),
    }),
  ]
);

// ---------- Lesson: keyboard-live-regions ----------

const OPTS = [{ label: 'Apple' }, { label: 'Banana', disabled: true }, { label: 'Cherry' }, { label: 'Date' }];

const keyboardLive = lesson(
  'keyboard-live-regions',
  'Keyboard Patterns and Live Regions',
  `
## Everything must work from the keyboard

Many people never use a mouse: screen-reader users, switch users, people with tremors, power users. The keyboard contract for widgets is well established (the WAI-ARIA Authoring Practices):

- **Tab** moves between widgets. Inside a composite widget (tabs, menu, listbox, toolbar, grid) the **arrow keys** move between items, and **Home/End** jump to the ends.
- Only one item of a composite widget is in the tab order at a time: **roving tabindex** — the active item has \`tabindex="0"\`, all others \`tabindex="-1"\`. Tab leaves the widget in one press instead of crawling through every item.
- Never use positive \`tabindex\`: it yanks elements to the front of the page's tab order.

Keyboard logic is easiest to get right as **pure functions** of (state, key) → new state. No DOM, no events: just data in, data out, fully testable.

### Worked example: arrow keys with wrapping

~~~js
function nextIndex(current, count, key) {
  switch (key) {
    case 'ArrowRight': case 'ArrowDown': return (current + 1) % count;
    case 'ArrowLeft':  case 'ArrowUp':   return (current - 1 + count) % count;
    case 'Home': return 0;
    case 'End':  return count - 1;
    default: return current;          // every other key: no movement
  }
}
nextIndex(2, 3, 'ArrowRight') // 0 — wraps to the first item
nextIndex(0, 3, 'ArrowLeft')  // 2 — the + count keeps the result non-negative
~~~

Line by line: forward keys add one modulo the count, so the last item wraps to the first. Backward keys add \`count\` before the modulo, because JavaScript's \`%\` keeps the sign of the left side (\`-1 % 3\` is \`-1\`). Home and End jump directly. Unknown keys return the current index so the caller can treat "no change" uniformly.

### Live regions

Content that changes without focus moving (a "Saved" toast, a search result count) is invisible to screen-reader users unless it is in a **live region**: \`aria-live="polite"\` (announce when the user is idle; also \`role="status"\`) or \`aria-live="assertive"\` (interrupt; also \`role="alert"\`) — reserve assertive for urgent errors.

### Common mistakes

- Arrow-key handling that forgets to skip disabled items, or that traps focus at the ends with no Home/End.
- Every item in a toolbar at \`tabindex="0"\`.
- Making every status update assertive, so the user is constantly interrupted.
- Inserting a live region at the same time as its content: many screen readers only announce *changes* to a region that already exists.
`,
  [
    quiz({
      slug: 'quiz-positive-tabindex',
      hints: ['Positive values are visited before everything with tabindex 0.'],
      prompt: 'A developer sets `tabindex="1"` on a "Buy now" button so it is reached first. What is the effect?',
      options: [
        'The button jumps ahead of every naturally focusable element on the page, breaking the expected top-to-bottom tab order',
        'Nothing — 1 is the same as 0',
        'The button becomes unfocusable',
        'It only changes the order within its parent element, so the rest of the page keeps its usual top-to-bottom tab order',
      ],
      answer: 0,
      skills: ['aria'],
      explanation:
        'Positive tabindex values are visited first, in ascending order, before all tabindex="0"/natural elements — across the entire page. The visual and focus orders diverge. Use DOM order to control focus order; use 0 and -1 only.',
    }),
    quiz({
      slug: 'quiz-roving',
      hints: ['How many items in the toolbar have tabindex=\"0\"?'],
      prompt: 'A toolbar has 8 buttons. With roving tabindex, how many Tab presses does it take to move from the element before the toolbar to the element after it?',
      options: ['2 — one into the toolbar (its active button), one out', '9 — one per button plus one', '1', '8'],
      answer: 0,
      difficulty: 2,
      skills: ['aria'],
      explanation:
        'Only the active button has tabindex="0"; the rest are -1. So the whole toolbar is a single tab stop: Tab enters it, arrow keys move within it, and the next Tab leaves. That keeps long pages fast to traverse.',
    }),
    quiz({
      slug: 'quiz-live-polite',
      hints: ['Is \"Draft saved\" urgent enough to interrupt the user?'],
      prompt: 'After a form autosaves, the app shows "Draft saved". Which live region setting fits?',
      options: [
        '`role="status"` (polite): announced when the user pauses, without interrupting',
        '`role="alert"` (assertive): interrupt the user immediately so the update is never missed',
        'No live region — sighted users can see it',
        '`aria-hidden="true"` so it is not noisy',
      ],
      answer: 0,
      skills: ['aria'],
      explanation:
        'A save confirmation is useful but not urgent, so polite is right. Assertive announcements interrupt whatever is being read and should be reserved for errors that need immediate attention (e.g. "Session expires in 1 minute").',
    }),
    outputEx({
      slug: 'output-next-index',
      prompt: 'A roving-focus helper processes a sequence of keys over 4 items. Predict exactly what this prints.',
      code: code`
        function nextIndex(current, count, key) {
          if (key === 'ArrowRight') return (current + 1) % count;
          if (key === 'ArrowLeft') return (current - 1 + count) % count;
          if (key === 'Home') return 0;
          if (key === 'End') return count - 1;
          return current;
        }
        let i = 0;
        for (const key of ['ArrowLeft', 'ArrowLeft', 'Tab', 'Home', 'ArrowRight', 'End', 'ArrowRight']) {
          i = nextIndex(i, 4, key);
          console.log(key.padEnd(10), i, [0, 1, 2, 3].map((n) => (n === i ? 0 : -1)).join(' '));
        }
      `,
      difficulty: 2,
      hints: ['Left from 0 wraps to 3.', 'Tab is not handled here, so the index stays.'],
      skills: ['aria'],
      explanation:
        'Left from 0 wraps to the last item (3), then to 2. Tab is not an arrow key so the index is unchanged — Tab is meant to leave the widget. Home and End jump to the ends and Right from the end wraps to 0. The last column shows the roving tabindex values: exactly one 0 at the active index.',
    }),
    cases({
      slug: 'next-index',
      title: 'Arrow-key index with wrapping',
      prompt:
        'Export `nextIndex(current, count, key)`: `ArrowRight`/`ArrowDown` → next (wrapping to 0), `ArrowLeft`/`ArrowUp` → previous (wrapping to the last), `Home` → 0, `End` → count − 1, any other key → `current`.',
      fn: 'nextIndex',
      params: 'current, count, key',
      sol: "export function nextIndex(current, count, key) {\n  switch (key) {\n    case 'ArrowRight': case 'ArrowDown': return (current + 1) % count;\n    case 'ArrowLeft': case 'ArrowUp': return (current - 1 + count) % count;\n    case 'Home': return 0;\n    case 'End': return count - 1;\n    default: return current;\n  }\n}",
      cases: [
        [[0, 3, 'ArrowRight'], 1],
        [[2, 3, 'ArrowDown'], 0],
        [[0, 3, 'ArrowLeft'], 2],
        [[1, 3, 'ArrowUp'], 0],
        [[1, 5, 'End'], 4],
        [[3, 5, 'Home'], 0],
        [[2, 5, 'Enter'], 2],
      ],
      hints: ["Moving forward or back wraps around the ends; Home and End jump to them.", 'Add count before taking % when moving backwards.'],
      why: 'A pure (index, key) → index function is the heart of every composite widget. Keeping it free of DOM details makes it trivially testable, and the + count trick avoids JavaScript’s negative remainder.',
      skills: ['aria'],
    }),
    cases({
      slug: 'roving-tabindex',
      title: 'Roving tabindex values',
      prompt: 'Export `rovingTabindex(count, active)` returning an array of `count` strings: `"0"` at index `active` and `"-1"` everywhere else. If `active` is out of range, use index 0 as the active one (so the widget stays reachable).',
      fn: 'rovingTabindex',
      params: 'count, active',
      sol: "export function rovingTabindex(count, active) {\n  const a = active >= 0 && active < count ? active : 0;\n  return Array.from({ length: count }, (_, i) => (i === a ? '0' : '-1'));\n}",
      cases: [
        [[3, 1], ['-1', '0', '-1']],
        [[4, 0], ['0', '-1', '-1', '-1']],
        [[3, 7], ['0', '-1', '-1']],
        [[0, 0], []],
      ],
      hints: ["Exactly one item gets tabindex 0. Fix the active index first if it is out of range.", 'Array.from({ length: count }, (_, i) => ...) builds the array.'],
      why: 'Exactly one tab stop per composite widget: it must exist (or keyboard users cannot reach the widget at all) and it must be unique. Falling back to the first item when the active index is stale keeps the widget reachable after items are removed.',
      skills: ['aria', 'data-transformation'],
    }),
    cases({
      slug: 'next-enabled',
      title: 'Arrow keys that skip disabled items',
      prompt: code`
        Export \`nextEnabled(disabled, current, key)\` where \`disabled\` is an array of booleans. \`ArrowDown\`/\`ArrowRight\` move to the next
        enabled item, wrapping; \`ArrowUp\`/\`ArrowLeft\` to the previous enabled item, wrapping; \`Home\`/\`End\` to the first/last enabled item.
        If no item is enabled, or the key is anything else, return \`current\`.
      `,
      fn: 'nextEnabled',
      params: 'disabled, current, key',
      sol: code`
        export function nextEnabled(disabled, current, key) {
          const n = disabled.length;
          const enabled = disabled.map((d, i) => (d ? -1 : i)).filter((i) => i >= 0);
          if (enabled.length === 0) return current;
          if (key === 'Home') return enabled[0];
          if (key === 'End') return enabled[enabled.length - 1];
          let step = 0;
          if (key === 'ArrowDown' || key === 'ArrowRight') step = 1;
          if (key === 'ArrowUp' || key === 'ArrowLeft') step = -1;
          if (step === 0) return current;
          for (let k = 1; k <= n; k++) {
            const i = (((current + step * k) % n) + n) % n;
            if (!disabled[i]) return i;
          }
          return current;
        }
      `,
      cases: [
        [[[false, true, false], 0, 'ArrowDown'], 2],
        [[[false, true, false], 2, 'ArrowDown'], 0],
        [[[false, true, true], 0, 'ArrowUp'], 0],
        [[[true, false, false, true], 1, 'ArrowLeft'], 2],
        [[[true, false, false, true], 2, 'Home'], 1],
        [[[true, false, false, true], 1, 'End'], 2],
        [[[true, true], 0, 'ArrowDown'], 0],
        [[[false, false], 1, 'a'], 1],
      ],
      hints: ['Step one position at a time (with wrapping) until you hit an enabled item.', 'At most n steps are needed; if you come back around, stay put.'],
      why: 'Disabled options stay visible (so users know they exist) but focus skips them. Bounding the search at n steps guarantees termination, and a single enabled item correctly returns to itself.',
      skills: ['aria'],
    }),
    cases({
      slug: 'tab-order',
      title: 'Compute the tab sequence',
      prompt: code`
        Export \`tabOrder(tree)\` returning \`attrs.id ?? tag\` for every element in the order Tab visits them:
        first elements with a positive tabindex, by ascending value (ties in document order); then all elements with tabindex 0 or natural
        focusability, in document order. Natural focusability (no tabindex): \`a\` with \`href\`, or \`button\`/\`select\`/\`textarea\`/\`input\`
        (except \`type: "hidden"\`). Elements with \`disabled\` or a negative tabindex are skipped.
      ` + TREE,
      fn: 'tabOrder',
      params: 'tree',
      sol: code`
        function tabValue(n) {
          if (n.attrs.disabled !== undefined) return null;
          if (n.attrs.tabindex !== undefined) {
            const v = parseInt(n.attrs.tabindex, 10);
            return v >= 0 ? v : null;
          }
          if (n.tag === 'a') return n.attrs.href !== undefined ? 0 : null;
          if (n.tag === 'input') return n.attrs.type === 'hidden' ? null : 0;
          return ['button', 'select', 'textarea'].includes(n.tag) ? 0 : null;
        }
        export function tabOrder(tree) {
          const items = [];
          (function walk(n) {
            if (typeof n === 'string') return;
            const v = tabValue(n);
            if (v !== null) items.push({ v, who: n.attrs.id ?? n.tag, i: items.length });
            n.children.forEach(walk);
          })(tree);
          const positive = items.filter((x) => x.v > 0).sort((a, b) => a.v - b.v || a.i - b.i);
          const zero = items.filter((x) => x.v === 0);
          return [...positive, ...zero].map((x) => x.who);
        }
      `,
      cases: [
        [[h('body', {},
          h('a', { href: '/', id: 'logo' }, 'Logo'),
          h('input', { id: 'q' }),
          h('button', { id: 'buy', tabindex: '2' }, 'Buy'),
          h('div', { id: 'card', tabindex: '0' }, 'card'),
          h('a', { id: 'noop' }, 'no href'),
          h('button', { id: 'off', disabled: '' }, 'x'),
          h('span', { id: 'promo', tabindex: '1' }, 'promo'),
          h('input', { type: 'hidden', id: 'csrf' }),
          h('select', { id: 'size', tabindex: '-1' }),
          h('textarea', { id: 'note' }),
          h('button', { id: 'chat', tabindex: '2' }, 'Chat'))], ['promo', 'buy', 'chat', 'logo', 'q', 'card', 'note']],
        [[h('div', {}, h('input', { type: 'hidden', id: 'h' }), h('button', { id: 'd', disabled: '' }), h('a', { href: '#', id: 'x', tabindex: '-1' }), h('select', { id: 's' }))], ["s"], "hidden inputs, disabled and negative tabindex are skipped"],
        [[h('div', {}, h('span', { id: 'p3', tabindex: '3' }), h('textarea', { id: 't' }), h('b', { id: 'p1a', tabindex: '1' }), h('i', { id: 'p1b', tabindex: '1' }))], ["p1a","p1b","p3","t"], "positive tabindex ties keep document order"],
      ],
      hints: ['Record each focusable element with its tabindex value and document position.', 'Sort only the positive ones; zero ones stay in document order.'],
      why: 'This is the browser’s sequential focus navigation algorithm in miniature, and it shows why positive tabindex is harmful: "promo", "buy", and "chat" are visited before the logo and search box at the top of the page.',
      skills: ['aria', 'data-transformation'],
    }),
    cases({
      slug: 'typeahead',
      title: 'Type-ahead to an item',
      prompt:
        'Export `typeahead(labels, current, char)`: search the items AFTER `current`, wrapping around and ending with `current` itself, for the first label whose first non-space character equals `char` case-insensitively. Return its index, or `current` if none matches.',
      fn: 'typeahead',
      params: 'labels, current, char',
      sol: 'export function typeahead(labels, current, char) {\n  const n = labels.length;\n  const c = char.toLowerCase();\n  for (let k = 1; k <= n; k++) {\n    const i = (current + k) % n;\n    if (labels[i].trimStart().charAt(0).toLowerCase() === c) return i;\n  }\n  return current;\n}',
      cases: [
        [[['Apple', 'Banana', 'Blueberry', 'Cherry'], 0, 'b'], 1],
        [[['Apple', 'Banana', 'Blueberry', 'Cherry'], 1, 'B'], 2],
        [[['Apple', 'Banana', 'Blueberry', 'Cherry'], 2, 'b'], 1],
        [[['Apple', ' avocado', 'Cherry'], 1, 'a'], 0],
        [[['Apple', 'Cherry'], 0, 'z'], 0],
      ],
      hints: ["Start searching after the current item, wrap around, and check the current item last.", 'Loop k from 1 to n and look at (current + k) % n — the last step lands on current.'],
      why: 'Starting after the current item makes repeated presses of the same letter cycle through all matches (Banana → Blueberry → Banana), which is the behavior users expect from native selects and file lists.',
      skills: ['aria'],
    }),
    cases({
      slug: 'queue-announcements',
      title: 'Order live-region announcements',
      prompt: code`
        Export \`queueAnnouncements(events)\` where each event is \`{ message, politeness }\` with politeness \`"assertive"\`, \`"polite"\`, or \`"off"\`.
        Return the messages to announce: all assertive ones first (in order), then polite ones (in order). Drop \`"off"\` events, messages that are
        blank after trimming, and repeats of the same trimmed message with the same politeness (keep the first). Messages are returned trimmed.
      `,
      fn: 'queueAnnouncements',
      params: 'events',
      sol: code`
        export function queueAnnouncements(events) {
          const seen = new Set();
          const assertive = [];
          const polite = [];
          for (const { message, politeness } of events) {
            const m = message.trim();
            if (!m || politeness === 'off') continue;
            const key = politeness + '|' + m;
            if (seen.has(key)) continue;
            seen.add(key);
            (politeness === 'assertive' ? assertive : polite).push(m);
          }
          return [...assertive, ...polite];
        }
      `,
      cases: [
        [[[{ message: '3 results', politeness: 'polite' }, { message: 'Connection lost', politeness: 'assertive' }, { message: ' 3 results ', politeness: 'polite' }, { message: 'Saved', politeness: 'off' }]], ['Connection lost', '3 results']],
        [[[{ message: '  ', politeness: 'assertive' }, { message: 'Error', politeness: 'polite' }, { message: 'Error', politeness: 'assertive' }]], ['Error', 'Error']],
        [[[]], []],
      ],
      hints: ['Use a Set keyed by politeness + message to drop repeats.', 'Two arrays, concatenated at the end, give the priority order.'],
      why: 'A well-behaved announcer mirrors how screen readers treat live regions: urgent messages go first, routine ones wait, and duplicates (a result count re-rendered unchanged) are not repeated. Pure queue logic like this can sit behind a single persistent live region element.',
      skills: ['aria', 'data-transformation'],
    }),
    drill({
      slug: 'listbox-reducer-challenge',
      title: 'Challenge: select-only combobox reducer',
      difficulty: 3,
      prompt: code`
        Export \`listboxReducer(state, event)\` for a custom dropdown. \`state\` is \`{ options: [{ label, disabled? }], open, active, selected }\`
        where \`active\`/\`selected\` are indexes or \`null\`. "First enabled" means the lowest index whose option is not disabled (\`null\` if none).
        Events:
        - \`{ type: "toggle" }\`: closed → open with \`active = selected ?? firstEnabled\`; open → closed with \`active = null\`.
        - \`{ type: "key", key }\` when CLOSED: \`ArrowDown\`, \`Enter\`, or \`" "\` open it exactly like toggle; other keys change nothing.
        - \`{ type: "key", key }\` when OPEN: \`ArrowDown\`/\`ArrowUp\` move \`active\` to the next/previous enabled option without wrapping
          (stay if there is none); \`Home\`/\`End\` → first/last enabled; \`Enter\` or \`" "\` → \`selected = active\`, close, \`active = null\`;
          \`Escape\` → close, \`active = null\`, selection unchanged; other keys change nothing.
        - \`{ type: "click", index }\`: on an enabled option → \`selected = index\`, close, \`active = null\`; on a disabled one, nothing.
        Whenever nothing changes (including unknown event types), return the SAME state object. Otherwise return a new object; never mutate.
      `,
      fn: 'listboxReducer',
      params: 'state, event',
      sol: code`
        const enabledIdx = (s) => s.options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
        function openState(s) {
          const first = enabledIdx(s)[0] ?? null;
          return { ...s, open: true, active: s.selected ?? first };
        }
        function move(s, dir) {
          const en = enabledIdx(s);
          let target = s.active;
          if (dir === 1) target = en.find((i) => s.active === null || i > s.active) ?? s.active;
          else target = [...en].reverse().find((i) => s.active === null || i < s.active) ?? s.active;
          return target === s.active ? s : { ...s, active: target };
        }
        export function listboxReducer(state, event) {
          if (event.type === 'toggle') return state.open ? { ...state, open: false, active: null } : openState(state);
          if (event.type === 'click') {
            const o = state.options[event.index];
            if (!o || o.disabled) return state;
            return { ...state, selected: event.index, open: false, active: null };
          }
          if (event.type !== 'key') return state;
          const k = event.key;
          if (!state.open) return k === 'ArrowDown' || k === 'Enter' || k === ' ' ? openState(state) : state;
          const en = enabledIdx(state);
          switch (k) {
            case 'ArrowDown': return move(state, 1);
            case 'ArrowUp': return move(state, -1);
            case 'Home': return en.length && en[0] !== state.active ? { ...state, active: en[0] } : state;
            case 'End': return en.length && en[en.length - 1] !== state.active ? { ...state, active: en[en.length - 1] } : state;
            case 'Enter': case ' ': return { ...state, selected: state.active, open: false, active: null };
            case 'Escape': return { ...state, open: false, active: null };
            default: return state;
          }
        }
      `,
      tests: [
        ['ArrowDown on a closed box opens on the first enabled option', `const s = { options: ${J([{ label: 'A', disabled: true }, ...OPTS])}, open: false, active: null, selected: null }; assert.deepStrictEqual(mod.listboxReducer(s, { type: 'key', key: 'ArrowDown' }), { ...s, open: true, active: 1 });`],
        ['opening starts on the current selection', `const s = { options: ${J(OPTS)}, open: false, active: null, selected: 3 }; assert.deepStrictEqual(mod.listboxReducer(s, { type: 'toggle' }), { ...s, open: true, active: 3 });`],
        ['arrows skip disabled options and stop at the ends', `const s = { options: ${J(OPTS)}, open: true, active: 0, selected: null }; const s1 = mod.listboxReducer(s, { type: 'key', key: 'ArrowDown' }); assert.equal(s1.active, 2); const s2 = mod.listboxReducer({ ...s, active: 3 }, { type: 'key', key: 'ArrowDown' }); assert.equal(s2.active, 3); assert.equal(mod.listboxReducer(s1, { type: 'key', key: 'ArrowUp' }).active, 0);`],
        ['Home/End and Enter selects', `const s = { options: ${J(OPTS)}, open: true, active: 2, selected: 0 }; assert.equal(mod.listboxReducer(s, { type: 'key', key: 'End' }).active, 3); assert.equal(mod.listboxReducer(s, { type: 'key', key: 'Home' }).active, 0); assert.deepStrictEqual(mod.listboxReducer(s, { type: 'key', key: 'Enter' }), { ...s, open: false, active: null, selected: 2 });`],
        ['Escape closes without changing the selection', `const s = { options: ${J(OPTS)}, open: true, active: 3, selected: 0 }; assert.deepStrictEqual(mod.listboxReducer(s, { type: 'key', key: 'Escape' }), { ...s, open: false, active: null });`],
        ['clicks select enabled options only', `const s = { options: ${J(OPTS)}, open: true, active: 0, selected: null }; assert.deepStrictEqual(mod.listboxReducer(s, { type: 'click', index: 2 }), { ...s, open: false, active: null, selected: 2 }); assert.equal(mod.listboxReducer(s, { type: 'click', index: 1 }), s);`],
        ['no-ops return the same object and nothing is mutated', `const s = { options: ${J(OPTS)}, open: false, active: null, selected: 0 }; const snap = JSON.stringify(s); assert.equal(mod.listboxReducer(s, { type: 'key', key: 'Tab' }), s); assert.equal(mod.listboxReducer(s, { type: 'hover' }), s); const o = { ...s, open: true, active: 3 }; assert.equal(mod.listboxReducer(o, { type: 'key', key: 'ArrowDown' }), o); mod.listboxReducer(s, { type: 'toggle' }); assert.equal(JSON.stringify(s), snap);`],
      ],
      hints: [
        'Write helpers: enabled indexes, "open from closed", and "move by direction".',
        'Branch on event.type first, then on open/closed, then on the key.',
        'Return state itself whenever the computed target equals the current value.',
      ],
      why: 'Modelling the widget as a reducer separates keyboard semantics from rendering: the view just reads `open`, `active` (for aria-activedescendant or roving focus), and `selected` (for aria-selected). Returning the same object for no-ops lets a UI skip re-rendering, and the exhaustive event table doubles as the widget’s keyboard spec.',
      skills: ['aria', 'reducers'],
    }),
    cases({
      slug: 'grid-nav',
      title: 'Two-dimensional grid navigation',
      prompt: code`
        A data grid (calendar, spreadsheet) moves focus in two dimensions. Export \`gridNav(pos, key, rows, cols)\` where \`pos\` is \`{ row, col }\`,
        returning a NEW position: arrow keys move one cell without wrapping (stay at the edge); \`Home\`/\`End\` go to the first/last column of the
        current row; \`Ctrl+Home\`/\`Ctrl+End\` go to the first/last cell of the grid; any other key keeps the position.
      `,
      fn: 'gridNav',
      params: 'pos, key, rows, cols',
      sol: code`
        export function gridNav({ row, col }, key, rows, cols) {
          switch (key) {
            case 'ArrowRight': return { row, col: Math.min(col + 1, cols - 1) };
            case 'ArrowLeft': return { row, col: Math.max(col - 1, 0) };
            case 'ArrowDown': return { row: Math.min(row + 1, rows - 1), col };
            case 'ArrowUp': return { row: Math.max(row - 1, 0), col };
            case 'Home': return { row, col: 0 };
            case 'End': return { row, col: cols - 1 };
            case 'Ctrl+Home': return { row: 0, col: 0 };
            case 'Ctrl+End': return { row: rows - 1, col: cols - 1 };
            default: return { row, col };
          }
        }
      `,
      cases: [
        [[{ row: 1, col: 1 }, 'ArrowRight', 3, 3], { row: 1, col: 2 }],
        [[{ row: 1, col: 2 }, 'ArrowRight', 3, 3], { row: 1, col: 2 }],
        [[{ row: 0, col: 1 }, 'ArrowUp', 3, 3], { row: 0, col: 1 }],
        [[{ row: 0, col: 1 }, 'ArrowDown', 3, 3], { row: 1, col: 1 }],
        [[{ row: 2, col: 2 }, 'Home', 3, 4], { row: 2, col: 0 }],
        [[{ row: 2, col: 0 }, 'End', 3, 4], { row: 2, col: 3 }],
        [[{ row: 1, col: 1 }, 'Ctrl+End', 5, 7], { row: 4, col: 6 }],
        [[{ row: 4, col: 6 }, 'Ctrl+Home', 5, 7], { row: 0, col: 0 }],
        [[{ row: 1, col: 1 }, 'PageDown', 3, 3], { row: 1, col: 1 }],
      ],
      hints: ["Work out the new row and column for each key, then keep both inside the grid instead of wrapping.", 'Clamp with Math.min/Math.max instead of wrapping.'],
      why: 'Grids follow a different keyboard convention from one-dimensional lists: edges stop rather than wrap (wrapping a calendar row would silently change the week), and Ctrl modifies Home/End to cover the whole grid. Like the listbox reducer, it is a pure state transition that is easy to exhaustively test.',
      skills: ['aria', 'reducers'],
      reviewOf: ref('keyboard-live-regions', 'listbox-reducer-challenge'),
    }),
  ]
);

export default module_('aria-keyboard', 'ARIA and Keyboard Interaction', [ariaStates, keyboardLive]);
