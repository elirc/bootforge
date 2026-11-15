import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, RUNTIME } from './_kit.mjs';

const C = 'react-patterns/component-apis';

// ---------------------------------------------------------------- Lesson 1

const compound = lesson('compound-components', 'Compound Components', `
## Components that work as a team

Some widgets are really several components that share hidden state: tabs (a tab list, tabs, panels), an accordion (items, headers, bodies), a select (a trigger and options). You could build them as one component with a big config prop:

\`\`\`js
Tabs({ tabs: [{ id: 'a', label: 'Profile', content: profile }, ...] })
\`\`\`

That works until someone needs an icon in one tab, a badge in another, or a panel that renders lazily. Every new need becomes another prop. The **compound component** pattern hands the structure back to the caller:

\`\`\`
<Tabs defaultValue="profile">
  <TabList>
    <Tab id="profile">Profile</Tab>
    <Tab id="billing">Billing <Badge/></Tab>
  </TabList>
  <TabPanel id="profile">...</TabPanel>
  <TabPanel id="billing">...</TabPanel>
</Tabs>
\`\`\`

The parent owns the state (which tab is selected) and shares it with its parts through **context**. Each part reads what it needs: a \`Tab\` compares its \`id\` with the selected one and calls \`select\` when clicked.

### Worked example

\`\`\`js
function Tab(props, use) {
  const tabs = use(TabsContext);                 // 1. shared state from the parent
  const selected = tabs.selected === props.id;   // 2. derive this part's view
  return el('button', {
    role: 'tab',
    'aria-selected': selected,                   // 3. accessibility comes for free
    onClick: () => tabs.select(props.id),        // 4. write back through the parent
  }, props.children);
}
\`\`\`

1. The part never receives the selected id as a prop; it reads it from context.
2. Its own view is derived, so it can never disagree with the parent.
3. The pattern centralizes ARIA wiring in the parts, so callers cannot forget it.
4. Clicking asks the parent to change state; the parent re-renders every part.

Some libraries instead read \`children\` directly and assign each part an index. That is simpler but breaks when parts are wrapped in other elements, which is why context is the more robust choice.

### Common mistakes

- Counting parts with a variable outside the render, so indexes keep growing on every render.
- Letting a part be used outside its parent without a clear error.
- Forgetting keyboard support: tab lists and menus need arrow keys, Home, and End.
`, [
  quiz({
    slug: 'quiz-compound-why',
    prompt: 'What is the main advantage of a compound `<Tabs><Tab/><TabPanel/></Tabs>` API over a single `Tabs({ tabs: [...] })` config prop?',
    options: [
      'Callers control the markup inside each part while the parent still owns the shared state',
      'It renders faster because there are more components',
      'It removes the need for any state',
      'It lets each tab keep its own independent selected value, so the tabs never need to coordinate',
    ],
    answer: 0,
    hints: ['Think about adding an icon to one tab with each API.'],
    explanation: 'A config prop decides the markup for you, so every new need becomes a new prop. Compound components let callers arrange and decorate the parts freely, while the parent keeps one source of truth for the selection and shares it through context.',
  }),
  outputEx({
    slug: 'output-part-indexes',
    prompt: 'This helper assigns each part an index within its own type. Predict the output.',
    code: code`
      const children = ['Tab', 'Tab', 'Divider', 'TabPanel', 'Tab', 'TabPanel'];
      const counts = {};
      const labeled = children.map((type) => {
        if (type === 'Divider') return type;
        counts[type] = (counts[type] ?? 0) + 1;
        return type + '#' + (counts[type] - 1);
      });
      console.log(labeled.join(' '));
      console.log(JSON.stringify(counts));`,
    hints: ['Each type has its own counter, starting at 0.'],
    explanation: 'Tabs get 0, 1, and 2, panels get 0 and 1, and the divider is skipped. Counting per type is how an index-based compound component pairs the n-th tab with the n-th panel.',
  }),
  stepsEx({
    slug: 'worked-tabs-context',
    title: 'One click through a compound Tabs',
    prompt: 'A `Tabs` parent holds `selected = "profile"` and provides `{ selected, select }` through context. Two `Tab` parts (`profile`, `billing`) and two `TabPanel` parts read it. The user clicks the billing tab.',
    steps: [
      { text: 'Before the click, each `Tab` compares its id with `selected`. `profile` renders `aria-selected: true`, `billing` renders `false`. Each `TabPanel` renders its content only when its id matches.',
        question: 'What does clicking the billing tab call?', options: ['`select("billing")`, provided by the parent', '`setSelected` called inside the Tab component itself', 'Nothing; tabs are read-only'], answer: 0 },
      { text: 'The tab calls `select("billing")` from context. The parent\'s state changes to `"billing"`, so the parent re-renders and provides a new context value.',
        question: 'Which parts re-render?', options: ['Only the tab that was clicked and its own panel', 'Every part that reads the Tabs context', 'Only the panels'], answer: 1 },
      { text: 'Every part reading the context re-renders with the new value. Now `billing` is selected and the billing panel shows its content.',
        question: 'What is `aria-selected` on the profile tab now?', options: ['`true`', '`false`', 'It is removed'], answer: 1 },
      { text: 'The profile tab now renders `aria-selected: false`. No part stores its own copy of the selection, so the parts can never disagree: there is one source of truth in the parent, and every part derives its view from it.' },
    ],
    hints: ['State lives in the parent; parts only read and request changes.'],
    explanation: 'Compound parts are thin views over shared parent state. Clicks flow up through a function from context, the parent re-renders, and every part derives its new view from the same value.',
  }),
  drill({
    slug: 'assign-indexes', title: 'Number the parts',
    prompt: 'Export `assignIndexes(children)`. `children` is a list of elements and strings. Give every `"Tab"` element a `props.index` equal to the number of tabs before it, and every `"TabPanel"` the same within panels. Leave other children untouched. Return a new array and never mutate the input.',
    fn: 'assignIndexes', params: 'children',
    sol: code`
      export function assignIndexes(children) {
        const counts = { Tab: 0, TabPanel: 0 };
        return children.map((child) => {
          if (typeof child === 'string' || !(child.type in counts)) return child;
          const index = counts[child.type]++;
          return { ...child, props: { ...child.props, index } };
        });
      }`,
    cases: [
      [[[{ type: 'Tab', props: { id: 'a' }, children: ['A'] }, { type: 'Tab', props: { id: 'b' }, children: ['B'] }]],
        [{ type: 'Tab', props: { id: 'a', index: 0 }, children: ['A'] }, { type: 'Tab', props: { id: 'b', index: 1 }, children: ['B'] }]],
      [[[{ type: 'Tab', props: {}, children: [] }, 'text', { type: 'hr', props: {}, children: [] }, { type: 'TabPanel', props: {}, children: [] }, { type: 'Tab', props: {}, children: [] }, { type: 'TabPanel', props: {}, children: [] }]],
        [{ type: 'Tab', props: { index: 0 }, children: [] }, 'text', { type: 'hr', props: {}, children: [] }, { type: 'TabPanel', props: { index: 0 }, children: [] }, { type: 'Tab', props: { index: 1 }, children: [] }, { type: 'TabPanel', props: { index: 1 }, children: [] }]],
      [[[]], []],
    ],
    hints: ['Keep one counter per part type, created inside the function.', 'Copy both the element and its props.'],
    why: 'Counting inside the function means every render starts again at 0, so indexes are stable across renders. Copying the element and its props keeps the caller\'s tree untouched, which matters because the same children can be rendered many times.',
    skills: ['immutability'],
  }),
  drill({
    slug: 'render-tabs', title: 'Render accessible tabs',
    prompt: [
      'Export `renderTabs(selected, tabs)`. `tabs` is a list of `{ id, label, content }`. If no tab has id `selected`, select the first one. Return:',
      '`{ type: "div", props: { className: "tabs" }, children: [tablist, panel] }` where',
      '- `tablist` is `{ type: "div", props: { role: "tablist" }, children: buttons }` with one button per tab: `{ type: "button", props: { role: "tab", id: "tab-" + id, "aria-selected": isSelected, "aria-controls": "panel-" + id, tabIndex: isSelected ? 0 : -1 }, children: [label] }`.',
      '- `panel` is `{ type: "div", props: { role: "tabpanel", id: "panel-" + id, "aria-labelledby": "tab-" + id }, children: [content] }` for the selected tab only.',
    ].join('\n'),
    fn: 'renderTabs', params: 'selected, tabs',
    sol: code`
      export function renderTabs(selected, tabs) {
        const active = tabs.find((t) => t.id === selected) ?? tabs[0];
        const buttons = tabs.map((t) => {
          const isSelected = t.id === active.id;
          return {
            type: 'button',
            props: { role: 'tab', id: 'tab-' + t.id, 'aria-selected': isSelected, 'aria-controls': 'panel-' + t.id, tabIndex: isSelected ? 0 : -1 },
            children: [t.label],
          };
        });
        return {
          type: 'div',
          props: { className: 'tabs' },
          children: [
            { type: 'div', props: { role: 'tablist' }, children: buttons },
            { type: 'div', props: { role: 'tabpanel', id: 'panel-' + active.id, 'aria-labelledby': 'tab-' + active.id }, children: [active.content] },
          ],
        };
      }`,
    cases: [
      [['b', [{ id: 'a', label: 'One', content: 'first' }, { id: 'b', label: 'Two', content: 'second' }]],
        { type: 'div', props: { className: 'tabs' }, children: [
          { type: 'div', props: { role: 'tablist' }, children: [
            { type: 'button', props: { role: 'tab', id: 'tab-a', 'aria-selected': false, 'aria-controls': 'panel-a', tabIndex: -1 }, children: ['One'] },
            { type: 'button', props: { role: 'tab', id: 'tab-b', 'aria-selected': true, 'aria-controls': 'panel-b', tabIndex: 0 }, children: ['Two'] },
          ] },
          { type: 'div', props: { role: 'tabpanel', id: 'panel-b', 'aria-labelledby': 'tab-b' }, children: ['second'] },
        ] }],
      [['zzz', [{ id: 'x', label: 'X', content: 'only' }]],
        { type: 'div', props: { className: 'tabs' }, children: [
          { type: 'div', props: { role: 'tablist' }, children: [
            { type: 'button', props: { role: 'tab', id: 'tab-x', 'aria-selected': true, 'aria-controls': 'panel-x', tabIndex: 0 }, children: ['X'] },
          ] },
          { type: 'div', props: { role: 'tabpanel', id: 'panel-x', 'aria-labelledby': 'tab-x' }, children: ['only'] },
        ] }],
      [['c', [{ id: 'a', label: 'A', content: '1' }, { id: 'b', label: 'B', content: '2' }, { id: 'c', label: 'C', content: '3' }]],
        { type: 'div', props: { className: 'tabs' }, children: [
          { type: 'div', props: { role: 'tablist' }, children: [
            { type: 'button', props: { role: 'tab', id: 'tab-a', 'aria-selected': false, 'aria-controls': 'panel-a', tabIndex: -1 }, children: ['A'] },
            { type: 'button', props: { role: 'tab', id: 'tab-b', 'aria-selected': false, 'aria-controls': 'panel-b', tabIndex: -1 }, children: ['B'] },
            { type: 'button', props: { role: 'tab', id: 'tab-c', 'aria-selected': true, 'aria-controls': 'panel-c', tabIndex: 0 }, children: ['C'] },
          ] },
          { type: 'div', props: { role: 'tabpanel', id: 'panel-c', 'aria-labelledby': 'tab-c' }, children: ['3'] },
        ] }],
    ],
    hints: ['Find the active tab first, falling back to `tabs[0]`.', 'Only the selected tab gets `tabIndex: 0`; the rest get -1 so Tab moves focus straight into the panel.'],
    why: 'The ids tie each tab to its panel in both directions, which is how screen readers announce the relationship. A single `tabIndex: 0` is the "roving tabindex" convention: Tab enters the list once, and arrow keys move between tabs.',
    skills: ['react-rendering'],
    reviewOf: `${C}/compound-components/render-select`,
  }),
  drill({
    slug: 'accordion-reducer', title: 'Accordion state: one or many open',
    prompt: [
      'Export `accordionReducer(state, action)`. `state` is `{ open, multiple }` where `open` is a list of item ids. Return a new state:',
      '- `{ type: "toggle", id }`: when `multiple` is true, add the id if closed or remove it if open. When false, open only this id, or close it if it was already open.',
      '- `{ type: "collapseAll" }`: `open` becomes empty.',
      '- anything else: return `state` unchanged (the same object).',
    ].join('\n'),
    fn: 'accordionReducer', params: 'state, action',
    sol: code`
      export function accordionReducer(state, action) {
        if (action.type === 'collapseAll') return { ...state, open: [] };
        if (action.type !== 'toggle') return state;
        const isOpen = state.open.includes(action.id);
        if (state.multiple) {
          return { ...state, open: isOpen ? state.open.filter((id) => id !== action.id) : [...state.open, action.id] };
        }
        return { ...state, open: isOpen ? [] : [action.id] };
      }`,
    cases: [
      [[{ open: [], multiple: false }, { type: 'toggle', id: 'a' }], { open: ['a'], multiple: false }],
      [[{ open: ['a'], multiple: false }, { type: 'toggle', id: 'b' }], { open: ['b'], multiple: false }],
      [[{ open: ['a'], multiple: false }, { type: 'toggle', id: 'a' }], { open: [], multiple: false }],
      [[{ open: ['a'], multiple: true }, { type: 'toggle', id: 'b' }], { open: ['a', 'b'], multiple: true }],
      [[{ open: ['a', 'b'], multiple: true }, { type: 'toggle', id: 'a' }], { open: ['b'], multiple: true }],
      [[{ open: ['a', 'b'], multiple: true }, { type: 'collapseAll' }], { open: [], multiple: true }],
      [[{ open: ['a'], multiple: true }, { type: 'noop' }], { open: ['a'], multiple: true }],
    ],
    hints: ['Check whether the id is already open first.', 'Single mode replaces the whole list; multiple mode adds or filters.'],
    why: 'Keeping the open ids in the parent lets every item derive "am I open?" from one list. The `multiple` flag changes only the transition, not the shape, so the same item parts work for both kinds of accordion.',
    skills: ['reducers', 'immutability'],
  }),
  fillEx({
    slug: 'fill-tab-part', title: 'A part that reads its parent',
    prompt: 'Fill the blanks so a `TabPanel` part shows its content only when its parent says it is selected.',
    template: 'function TabPanel(props, use) {\n  const tabs = ___(TabsContext);\n  if (tabs.selected !== props.___) return null;\n  return el(\'div\', { role: \'___\' }, props.children);\n}',
    blanks: [['use'], ['id'], ['tabpanel']],
    hints: ['Parts read shared state from context.', 'The ARIA role for tab content is one word.'],
    explanation: 'The panel reads the shared selection through `use(TabsContext)`, compares it with its own `id`, and renders nothing when another tab is selected. The `tabpanel` role is what assistive technology expects for tab content.',
  }),
  drill({
    slug: 'validate-children', title: 'Only allowed parts inside',
    prompt: 'Export `validateChildren(parent, children, allowed)`. Return a list of error messages, one per invalid child in order: `"<" + parent + "> does not accept <" + type + ">"` for an element whose type is not in `allowed`, and `"<" + parent + "> does not accept text"` for a string that is not just whitespace. Whitespace-only strings are fine.',
    fn: 'validateChildren', params: 'parent, children, allowed',
    sol: code`
      export function validateChildren(parent, children, allowed) {
        const errors = [];
        for (const child of children) {
          if (typeof child === 'string') {
            if (child.trim() !== '') errors.push('<' + parent + '> does not accept text');
          } else if (!allowed.includes(child.type)) {
            errors.push('<' + parent + '> does not accept <' + child.type + '>');
          }
        }
        return errors;
      }`,
    cases: [
      [['TabList', [{ type: 'Tab', props: {}, children: [] }, '  ', { type: 'Tab', props: {}, children: [] }], ['Tab']], []],
      [['TabList', [{ type: 'Tab', props: {}, children: [] }, { type: 'div', props: {}, children: [] }], ['Tab']], ['<TabList> does not accept <div>']],
      [['Select', ['Pick one', { type: 'Option', props: {}, children: [] }, { type: 'Group', props: {}, children: [] }, { type: 'span', props: {}, children: [] }], ['Option', 'Group']],
        ['<Select> does not accept text', '<Select> does not accept <span>']],
    ],
    hints: ['Handle strings and elements in separate branches.', "A string child is an error only when `child.trim() !== ''`; whitespace is fine. An element child is an error when `allowed` does not include `child.type`."],
    why: 'Compound parts depend on their parent, so a stray child usually means a broken widget rather than an extra decoration. A development-time check with a precise message is far easier to act on than a silent rendering gap.',
    skills: ['crud-validation'],
  }),
  drill({
    slug: 'roving-focus', title: 'Arrow keys across the parts',
    prompt: [
      'Export `nextFocus(index, key, items)` for a tab list or menu. `items` is a list of `{ disabled }`. Return the index that should receive focus:',
      '- `ArrowRight` / `ArrowDown`: the next enabled item, wrapping to the start.',
      '- `ArrowLeft` / `ArrowUp`: the previous enabled item, wrapping to the end.',
      '- `Home`: the first enabled item. `End`: the last enabled item.',
      '- Any other key, or no enabled items: return `index`.',
    ].join('\n'),
    fn: 'nextFocus', params: 'index, key, items',
    sol: code`
      export function nextFocus(index, key, items) {
        const n = items.length;
        const enabled = (i) => !items[i].disabled;
        if (!items.some((it) => !it.disabled)) return index;
        if (key === 'Home') return items.findIndex((it) => !it.disabled);
        if (key === 'End') {
          for (let i = n - 1; i >= 0; i--) if (enabled(i)) return i;
        }
        let step = 0;
        if (key === 'ArrowRight' || key === 'ArrowDown') step = 1;
        if (key === 'ArrowLeft' || key === 'ArrowUp') step = -1;
        if (step === 0) return index;
        let i = index;
        do {
          i = (i + step + n) % n;
        } while (!enabled(i));
        return i;
      }`,
    cases: [
      [[0, 'ArrowRight', [{ disabled: false }, { disabled: false }, { disabled: false }]], 1],
      [[2, 'ArrowRight', [{ disabled: false }, { disabled: false }, { disabled: false }]], 0],
      [[0, 'ArrowLeft', [{ disabled: false }, { disabled: false }, { disabled: false }]], 2],
      [[0, 'ArrowDown', [{ disabled: false }, { disabled: true }, { disabled: false }]], 2],
      [[2, 'Home', [{ disabled: true }, { disabled: false }, { disabled: false }]], 1],
      [[0, 'End', [{ disabled: false }, { disabled: false }, { disabled: true }]], 1],
      [[1, 'Enter', [{ disabled: false }, { disabled: false }]], 1],
      [[0, 'ArrowRight', [{ disabled: true }, { disabled: true }]], 0],
    ],
    hints: ['Step by +1 or -1 and use `% n` to wrap.', 'Keep stepping while the item is disabled, but guard the all-disabled case first or the loop never ends.'],
    why: 'Arrow keys move within the composite widget while Tab moves past it, which is the keyboard contract users expect from tab lists and menus. Skipping disabled items and wrapping at both ends are the details that make it feel right.',
  }),
  parsonsEx({
    slug: 'parsons-tab-part', title: 'A guarded Tab part',
    prompt: 'Arrange the lines into a `Tab` part that throws a clear error outside `<Tabs>` and otherwise renders a selectable tab button.',
    lines: [
      'function Tab(props, use) {',
      '  const tabs = use(TabsContext);',
      "  if (!tabs) throw new Error('<Tab> must be used inside <Tabs>');",
      '  const selected = tabs.selected === props.id;',
      "  return el('button', { role: 'tab', 'aria-selected': selected, onClick: () => tabs.select(props.id) }, props.children);",
      '}',
    ],
    distractors: ['  const selected = props.selected;'],
    hints: ['The guard must run before anything reads a property of `tabs`.'],
    explanation: 'The context read comes first, then the guard, because `tabs.selected` would throw a confusing TypeError if `tabs` were missing. The selection is derived from the parent, not passed as a prop, which is the point of the pattern.',
    skills: ['design-patterns'],
  }),
  tested({
    slug: 'descendant-registry', title: 'A registry of parts',
    prompt: [
      'Context-based compound components often let parts register themselves so the parent knows their order. Export `createRegistry()` returning:',
      '- `register(id)`: adds `id` at the end if it is not already registered, and returns its index.',
      '- `unregister(id)`: removes it (later items move up).',
      '- `indexOf(id)`: its current index, or `-1`.',
      '- `items()`: a copy of the ids in order.',
    ].join('\n'),
    fn: 'createRegistry',
    sol: code`
      export function createRegistry() {
        const ids = [];
        return {
          register(id) {
            if (!ids.includes(id)) ids.push(id);
            return ids.indexOf(id);
          },
          unregister(id) {
            const i = ids.indexOf(id);
            if (i !== -1) ids.splice(i, 1);
          },
          indexOf: (id) => ids.indexOf(id),
          items: () => ids.slice(),
        };
      }`,
    tests: [
      ['registers in order and is idempotent', `const r = mod.createRegistry();
assert.equal(r.register('a'), 0);
assert.equal(r.register('b'), 1);
assert.equal(r.register('a'), 0, 'registering twice keeps the first position');
assert.deepStrictEqual(r.items(), ['a', 'b']);`],
      ['unregister shifts later items', `const r = mod.createRegistry();
['a', 'b', 'c'].forEach((id) => r.register(id));
r.unregister('a');
assert.equal(r.indexOf('c'), 1);
assert.equal(r.indexOf('a'), -1);`],
      ['items returns a copy', `const r = mod.createRegistry();
r.register('x');
r.items().push('hack');
assert.deepStrictEqual(r.items(), ['x']);`],
    ],
    hints: ['A private array is enough.', 'Return `ids.slice()` so callers cannot change the registry by accident.'],
    why: 'A registry lets parts find their position even when they are wrapped in other elements, which index-by-children cannot do. Making `register` idempotent matters because a part may render, and therefore register, many times.',
    skills: ['closures'],
  }),
  spotEx({
    slug: 'spot-global-counter', title: 'No tab is selected after a re-render',
    prompt: 'On the first render the tabs get indexes 0, 1, 2 and tab 0 is selected. After any re-render they get 3, 4, 5, so nothing matches `selected = 0`. Click the line that causes the bug.',
    code: code`
      let count = 0;
      function assignIndexes(children) {
        return children.map((child) => {
          if (child.type !== 'Tab') return child;
          return { ...child, props: { ...child.props, index: count++ } };
        });
      }`,
    bugLines: [1],
    hints: ['When does `count` go back to 0?'],
    explanation: 'The counter lives outside the function, so it keeps growing across renders. It is used on line 5, but the cause is line 1: the declaration belongs inside `assignIndexes` so each render starts at 0.',
    skills: ['debugging'],
  }),
  drill({
    slug: 'render-select', title: 'Challenge: a compound Select', difficulty: 3,
    prompt: [
      'Export `renderSelect(state, children)`. `state` is `{ value, open, highlighted }`. `children` contains `{ type: "Option", props: { value, disabled? }, children: [label] }` and `{ type: "Group", props: { label }, children: [options...] }`. Strings among children are ignored.',
      'Number the options 0, 1, 2... in document order across groups. Return `{ type: "div", props: { className: "select" }, children }` where children are:',
      '1. A trigger `{ type: "button", props: { "aria-haspopup": "listbox", "aria-expanded": open }, children: [text] }`. `text` is the label of the option whose value equals `state.value`, or `"Choose..."`.',
      '2. Only when `open`: `{ type: "ul", props: { role: "listbox" }, children: items }`. Each group adds `{ type: "li", props: { role: "presentation" }, children: [groupLabel] }` followed by its options. Each option is `{ type: "li", props: { role: "option", "aria-selected": isSelected, "aria-disabled": Boolean(disabled), "data-highlighted": number === highlighted }, children: [label] }`.',
    ].join('\n'),
    fn: 'renderSelect', params: 'state, children',
    sol: code`
      export function renderSelect(state, children) {
        let number = 0;
        let triggerText = 'Choose...';
        const optionItem = (opt) => {
          const isSelected = opt.props.value === state.value;
          if (isSelected) triggerText = opt.children[0];
          const item = {
            type: 'li',
            props: { role: 'option', 'aria-selected': isSelected, 'aria-disabled': Boolean(opt.props.disabled), 'data-highlighted': number === state.highlighted },
            children: [opt.children[0]],
          };
          number++;
          return item;
        };
        const items = [];
        for (const child of children) {
          if (typeof child === 'string') continue;
          if (child.type === 'Group') {
            items.push({ type: 'li', props: { role: 'presentation' }, children: [child.props.label] });
            for (const opt of child.children) if (typeof opt !== 'string') items.push(optionItem(opt));
          } else if (child.type === 'Option') {
            items.push(optionItem(child));
          }
        }
        const trigger = { type: 'button', props: { 'aria-haspopup': 'listbox', 'aria-expanded': state.open }, children: [triggerText] };
        const out = [trigger];
        if (state.open) out.push({ type: 'ul', props: { role: 'listbox' }, children: items });
        return { type: 'div', props: { className: 'select' }, children: out };
      }`,
    cases: [
      [[{ value: 'b', open: false, highlighted: 0 }, [
        { type: 'Option', props: { value: 'a' }, children: ['Apple'] },
        { type: 'Option', props: { value: 'b' }, children: ['Banana'] },
      ]], { type: 'div', props: { className: 'select' }, children: [
        { type: 'button', props: { 'aria-haspopup': 'listbox', 'aria-expanded': false }, children: ['Banana'] },
      ] }],
      [[{ value: null, open: true, highlighted: 1 }, [
        { type: 'Option', props: { value: 'a' }, children: ['Apple'] },
        '\n',
        { type: 'Group', props: { label: 'Citrus' }, children: [
          { type: 'Option', props: { value: 'o' }, children: ['Orange'] },
          { type: 'Option', props: { value: 'l', disabled: true }, children: ['Lemon'] },
        ] },
      ]], { type: 'div', props: { className: 'select' }, children: [
        { type: 'button', props: { 'aria-haspopup': 'listbox', 'aria-expanded': true }, children: ['Choose...'] },
        { type: 'ul', props: { role: 'listbox' }, children: [
          { type: 'li', props: { role: 'option', 'aria-selected': false, 'aria-disabled': false, 'data-highlighted': false }, children: ['Apple'] },
          { type: 'li', props: { role: 'presentation' }, children: ['Citrus'] },
          { type: 'li', props: { role: 'option', 'aria-selected': false, 'aria-disabled': false, 'data-highlighted': true }, children: ['Orange'] },
          { type: 'li', props: { role: 'option', 'aria-selected': false, 'aria-disabled': true, 'data-highlighted': false }, children: ['Lemon'] },
        ] },
      ] }],
      [[{ value: 'l', open: true, highlighted: 0 }, [
        { type: 'Group', props: { label: 'Citrus' }, children: [
          { type: 'Option', props: { value: 'l' }, children: ['Lemon'] },
        ] },
      ]], { type: 'div', props: { className: 'select' }, children: [
        { type: 'button', props: { 'aria-haspopup': 'listbox', 'aria-expanded': true }, children: ['Lemon'] },
        { type: 'ul', props: { role: 'listbox' }, children: [
          { type: 'li', props: { role: 'presentation' }, children: ['Citrus'] },
          { type: 'li', props: { role: 'option', 'aria-selected': true, 'aria-disabled': false, 'data-highlighted': true }, children: ['Lemon'] },
        ] },
      ] }],
    ],
    hints: ['Walk the children once, keeping a running option number that only options increment.', 'Group headers are list items too, but they do not get a number.', 'Find the trigger label while you walk, then build the trigger at the end.'],
    why: 'The caller writes plain `Option` and `Group` parts, and the parent derives everything else: numbering for keyboard highlight, the trigger text, and the ARIA state of each option. Numbering only options means the highlight index stays meaningful no matter how the options are grouped.',
    skills: ['react-rendering', 'design-patterns'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const controlled = lesson('controlled-uncontrolled', 'Controlled, Uncontrolled, and Both', `
## Who owns the value?

A component's value can live in one of two places:

- **Controlled**: the parent owns it. The component receives \`value\` and reports changes through \`onChange\`; it shows exactly what the parent passes. To change what is shown, the parent must update its state.
- **Uncontrolled**: the component owns it. The parent may pass \`defaultValue\` for the starting point and reads the current value only when it needs to (through a ref, or on submit).

Controlled gives the parent full power: validation as you type, formatting, resetting from outside, syncing two inputs. Uncontrolled is simpler and cheaper when the parent only needs the final value. Good reusable components support **both**: if \`value\` is provided they are controlled, otherwise they keep internal state seeded from \`defaultValue\`.

### Worked example

\`\`\`js
function useControllableState(hooks, { value, defaultValue, onChange }) {
  const [inner, setInner] = hooks.useState(defaultValue);
  const controlled = value !== undefined;           // 1. decide each render
  const current = controlled ? value : inner;       // 2. one value to render
  const setValue = (next) => {
    if (!controlled) setInner(next);                // 3. own it only when uncontrolled
    if (onChange) onChange(next);                   // 4. always report
  };
  return [current, setValue];
}
\`\`\`

1. The mode is decided from props on every render.
2. The component renders \`value\` when controlled, so the parent always wins.
3. Writing internal state in controlled mode would create a second, stale source of truth.
4. Both modes report changes, so a parent can listen without taking control.

### Inversion of control

Two more patterns let callers customize behavior without new props: **prop getters** (\`getToggleProps(userProps)\`) merge the caller's props and handlers with the ones the component needs, and **state reducers** let the caller inspect and override each state change before it is applied.

### Common mistakes

- Copying \`value\` into state once (\`useState(props.value)\`) and ignoring later changes. The parent can no longer reset the field.
- Switching a component from controlled to uncontrolled (passing \`undefined\` after a real value). React warns because the source of truth silently moves.
- Overwriting the caller's \`onClick\` instead of calling both handlers.
`, [
  flashcard({
    slug: 'card-controlled', front: 'What is the difference between a controlled and an uncontrolled component?',
    back: 'A **controlled** component shows the `value` its parent passes and reports edits through `onChange`; the parent owns the state. An **uncontrolled** component keeps its own state, seeded from `defaultValue`, and the parent reads it only when needed.',
    explanation: 'The question is always "where does the source of truth live?". Controlled puts it in the parent; uncontrolled keeps it inside the component.',
  }),
  quiz({
    slug: 'quiz-ignored-onchange',
    prompt: 'A parent renders a controlled input with `value="Ada"` and an `onChange` that does nothing. The user types "m". What does the input show after the render?',
    options: [
      '"Ada", because the parent passed the same value again',
      '"Adam", because the input keeps the keystroke',
      'An empty string',
      'It throws an error',
    ],
    answer: 0,
    hints: ['Who decides what a controlled input displays?'],
    explanation: 'A controlled input displays exactly what its parent passes. The keystroke is reported through `onChange`, but the parent never updates its state, so the next render passes "Ada" again and the input looks read-only.',
  }),
  stepsEx({
    slug: 'worked-controllable',
    title: 'One component, two modes',
    prompt: 'Trace `useControllableState` from the lesson in two uses: `Rating({ defaultValue: 3 })` and `Rating({ value: 4, onChange })` whose parent keeps the rating in its own state.',
    steps: [
      { text: 'Uncontrolled use: `value` is `undefined`, so `controlled` is false and the component renders `inner`, which starts at 3. The user clicks 5, so `setValue(5)` runs.',
        question: 'What does the next render show for the uncontrolled rating?', options: ['5, from internal state', '3, the default', 'undefined'], answer: 0 },
      { text: 'Because it is uncontrolled, `setValue` wrote 5 into internal state, so the next render shows 5. The parent was never involved.',
        question: 'Controlled use: the user clicks 5. What does `setValue(5)` do?', options: ['Writes internal state and calls onChange', 'Only calls `onChange(5)`', 'Nothing'], answer: 1 },
      { text: 'In controlled mode, `setValue` only calls `onChange(5)`. The parent sets its own state to 5 and re-renders `Rating({ value: 5 })`.',
        question: 'If the parent rejects ratings above 4 and keeps passing 4, what is shown?', options: ['5', '4'], answer: 1 },
      { text: 'It shows 4. The parent is the source of truth, so it can validate, clamp, or reset the value. Same component, two modes: the mode is chosen by whether the caller passes `value`.' },
    ],
    hints: ['Controlled mode never writes internal state.'],
    explanation: 'Supporting both modes costs one check per render. Uncontrolled callers get a working widget for free, and controlled callers get full authority over what is displayed.',
  }),
  drill({
    slug: 'is-controlled', title: 'Is this prop controlled?', difficulty: 1,
    prompt: 'Export `isControlled(props, name = "value")`: `true` when `props[name]` is neither `undefined` nor `null`. An empty string, `0`, and `false` are real controlled values.',
    fn: 'isControlled', params: 'props, name = "value"',
    sol: code`
      export function isControlled(props, name = 'value') {
        return props[name] !== undefined && props[name] !== null;
      }`,
    cases: [
      [[{ value: 'Ada' }], true],
      [[{ value: '' }], true],
      [[{ defaultValue: 'Ada' }], false],
      [[{ value: null }], false],
      [[{ checked: false }, 'checked'], true],
      [[{ open: 0 }, 'open'], true],
      [[{}, 'open'], false],
    ],
    hints: ['Do not use a truthiness check; `""` and `false` count.'],
    why: 'An empty string is a perfectly good controlled value, such as a cleared input. Only "no value at all" means uncontrolled, which is why the check compares with `undefined` and `null` instead of testing truthiness.',
    skills: ['forms'],
  }),
  tested({
    slug: 'use-controllable-state', title: 'useControllableState',
    prompt: [
      'Export `useControllableState(hooks, { value, defaultValue, onChange })` returning `[current, setValue]`.',
      '- Controlled when `value !== undefined`: `current` is `value`, and `setValue` only calls `onChange`.',
      '- Uncontrolled: `current` comes from internal state seeded with `defaultValue`, and `setValue` updates it and calls `onChange`.',
      '- `setValue` accepts a value or an updater function of the current value.',
      '- Do not call `onChange` when the next value is `Object.is`-equal to the current one.',
    ].join('\n'),
    fn: 'useControllableState', params: 'hooks, { value, defaultValue, onChange }',
    pre: RUNTIME,
    sol: code`
      export function useControllableState(hooks, { value, defaultValue, onChange }) {
        const [inner, setInner] = hooks.useState(defaultValue);
        const controlled = value !== undefined;
        const current = controlled ? value : inner;
        const setValue = (next) => {
          const resolved = typeof next === 'function' ? next(current) : next;
          if (Object.is(resolved, current)) return;
          if (!controlled) setInner(resolved);
          if (onChange) onChange(resolved);
        };
        return [current, setValue];
      }`,
    tests: [
      ['uncontrolled keeps its own state', `const changes = [];
const h = mount((hk) => mod.useControllableState(hk, { defaultValue: 3, onChange: (v) => changes.push(v) }));
assert.equal(h.result[0], 3);
h.result[1](5);
assert.equal(h.rerender()[0], 5);
assert.deepStrictEqual(changes, [5]);`],
      ['controlled shows the prop and only reports', `const changes = [];
let value = 'a';
const h = mount((hk) => mod.useControllableState(hk, { value, onChange: (v) => changes.push(v) }));
h.result[1]('b');
assert.equal(h.rerender()[0], 'a', 'the parent did not update, so the value stays');
value = 'c';
assert.equal(h.rerender()[0], 'c');
assert.deepStrictEqual(changes, ['b']);`],
      ['updater functions use the current value', `let value = 10;
const changes = [];
const h = mount((hk) => mod.useControllableState(hk, { value, onChange: (v) => changes.push(v) }));
h.result[1]((n) => n + 1);
const u = mount((hk) => mod.useControllableState(hk, { defaultValue: 1 }));
u.result[1]((n) => n * 7);
assert.deepStrictEqual(changes, [11]);
assert.equal(u.rerender()[0], 7);`],
      ['no onChange for the same value', `const changes = [];
const h = mount((hk) => mod.useControllableState(hk, { defaultValue: 'x', onChange: (v) => changes.push(v) }));
h.result[1]('x');
assert.deepStrictEqual(changes, []);`],
    ],
    hints: ['Decide `controlled` from `value !== undefined` on every call.', 'Resolve an updater against `current`, not against internal state.', 'Return early when the resolved value equals `current`.'],
    why: 'Deciding the mode on every render and resolving updaters against the displayed value keeps both modes consistent. Skipping no-op changes saves callers from handling events that changed nothing.',
    skills: ['forms', 'react-hooks'],
  }),
  drill({
    slug: 'control-mode-warning', title: 'Warn about switching modes',
    prompt: 'Export `controlModeWarning(prevProps, nextProps, name = "value")`. A prop is controlled when it is neither `undefined` nor `null`. Return `"A component changed from controlled to uncontrolled: " + name` or `"A component changed from uncontrolled to controlled: " + name` when the mode switches between the two renders, otherwise `null`.',
    fn: 'controlModeWarning', params: 'prevProps, nextProps, name = "value"',
    sol: code`
      export function controlModeWarning(prevProps, nextProps, name = 'value') {
        const was = prevProps[name] !== undefined && prevProps[name] !== null;
        const is = nextProps[name] !== undefined && nextProps[name] !== null;
        if (was && !is) return 'A component changed from controlled to uncontrolled: ' + name;
        if (!was && is) return 'A component changed from uncontrolled to controlled: ' + name;
        return null;
      }`,
    cases: [
      [[{ value: 'a' }, { value: 'b' }], null],
      [[{ value: 'a' }, {}], 'A component changed from controlled to uncontrolled: value'],
      [[{ defaultValue: 'a' }, { value: '' }], 'A component changed from uncontrolled to controlled: value'],
      [[{ value: 'a' }, { value: null }], 'A component changed from controlled to uncontrolled: value'],
      [[{ checked: true }, { checked: false }, 'checked'], null],
      [[{}, {}], null],
    ],
    hints: ['Compute "was controlled" and "is controlled", then compare.', "Controlled means `props[name] !== undefined && props[name] !== null`. Only a change between the two states returns a message; same mode in both returns `null`."],
    why: 'A mode switch usually comes from state that starts as `undefined` (such as an API field not loaded yet) and later gets a value. Warning at the switch points to the real fix: initialize the state with a real value like `""`.',
    skills: ['forms'],
  }),
  drill({
    slug: 'read-uncontrolled', title: 'Read uncontrolled fields from refs',
    prompt: [
      'Export `readUncontrolled(refs)`. `refs` maps field names to ref objects `{ current }`, where `current` is a fake input `{ type, value, checked }` or `null` (not mounted). Return an object of values:',
      '- `"checkbox"`: the `checked` boolean.',
      '- `"number"`: `null` for an empty string, otherwise `Number(value)`.',
      '- anything else: the `value` string.',
      'Skip refs whose `current` is `null`.',
    ].join('\n'),
    fn: 'readUncontrolled', params: 'refs',
    sol: code`
      export function readUncontrolled(refs) {
        const out = {};
        for (const [name, ref] of Object.entries(refs)) {
          const input = ref.current;
          if (input === null) continue;
          if (input.type === 'checkbox') out[name] = input.checked;
          else if (input.type === 'number') out[name] = input.value === '' ? null : Number(input.value);
          else out[name] = input.value;
        }
        return out;
      }`,
    cases: [
      [[{ name: { current: { type: 'text', value: 'Ada' } }, agree: { current: { type: 'checkbox', value: 'on', checked: true } } }], { name: 'Ada', agree: true }],
      [[{ age: { current: { type: 'number', value: '36' } }, qty: { current: { type: 'number', value: '' } } }], { age: 36, qty: null }],
      [[{ note: { current: null }, email: { current: { type: 'email', value: 'a@b.co' } } }], { email: 'a@b.co' }],
    ],
    hints: ['Loop over `Object.entries(refs)` and skip `null` currents.', 'A checkbox\'s `value` is always "on"; read `checked`.'],
    why: 'Uncontrolled forms skip per-keystroke state and read the inputs once, usually on submit. Refs can be `null` while a field is hidden, so a reader that skips them avoids crashes in conditional forms.',
    skills: ['forms'],
  }),
  parsonsEx({
    slug: 'parsons-controllable', title: 'The core of useControllableState',
    prompt: 'Arrange the lines into `useControllableState`. Inside `setValue`, store the value first (only when uncontrolled), then notify the parent.',
    lines: [
      'function useControllableState(hooks, { value, defaultValue, onChange }) {',
      '  const [inner, setInner] = hooks.useState(defaultValue);',
      '  const current = value !== undefined ? value : inner;',
      '  const setValue = (next) => {',
      '    if (value === undefined) setInner(next);',
      '    if (onChange) onChange(next);',
      '  };',
      '  return [current, setValue];',
      '}',
    ],
    distractors: ['    setInner(next);'],
    hints: ['`current` needs `inner`, so the state hook comes first.', 'Writing internal state unconditionally would create a second source of truth in controlled mode.'],
    explanation: 'The state hook must exist before `current` can fall back to it. Inside the setter, internal state is written only in uncontrolled mode, and `onChange` always runs so parents can observe either mode. The unconditional `setInner` distractor would let the component drift from its controlled `value`.',
    skills: ['forms', 'react-hooks'],
  }),
  tested({
    slug: 'toggle-state-reducer', title: 'The state reducer pattern',
    prompt: [
      'Export `createToggle({ initial = false, stateReducer } = {})` returning `{ get(), toggle(), reset() }`.',
      '- Each action computes default `changes`: `toggle` gives `{ on: !state.on }`, `reset` gives `{ on: initial }`.',
      '- The new state is `stateReducer(state, { type, changes })`, where `type` is `"toggle"` or `"reset"`. Without a `stateReducer`, the new state is `changes`.',
      '- `get()` returns the current state object `{ on }`.',
    ].join('\n'),
    fn: 'createToggle', params: '{ initial = false, stateReducer } = {}',
    sol: code`
      export function createToggle({ initial = false, stateReducer } = {}) {
        let state = { on: initial };
        const apply = (type, changes) => {
          state = stateReducer ? stateReducer(state, { type, changes }) : changes;
        };
        return {
          get: () => state,
          toggle: () => apply('toggle', { on: !state.on }),
          reset: () => apply('reset', { on: initial }),
        };
      }`,
    tests: [
      ['works without a reducer', `const t = mod.createToggle();
t.toggle();
assert.deepStrictEqual(t.get(), { on: true });
t.toggle(); t.toggle(); t.reset();
assert.deepStrictEqual(t.get(), { on: false });`],
      ['a caller can limit toggles', `let clicks = 0;
const t = mod.createToggle({
  stateReducer: (state, action) => {
    if (action.type === 'toggle') { clicks++; if (clicks > 2) return state; }
    return action.changes;
  },
});
t.toggle(); t.toggle(); t.toggle();
assert.deepStrictEqual(t.get(), { on: false }, 'the third toggle is refused');`],
      ['the reducer sees the type and the proposed changes', `const seen = [];
const t = mod.createToggle({ initial: true, stateReducer: (s, a) => { seen.push([s.on, a.type, a.changes.on]); return a.changes; } });
t.toggle();
t.reset();
assert.deepStrictEqual(seen, [[true, 'toggle', false], [false, 'reset', true]]);`],
      ['a reducer can add fields', `const t = mod.createToggle({ stateReducer: (s, a) => ({ ...a.changes, last: a.type }) });
t.toggle();
assert.deepStrictEqual(t.get(), { on: true, last: 'toggle' });`],
    ],
    hints: ['Route both actions through one `apply(type, changes)` function.', 'Pass the current state and `{ type, changes }` to the reducer.'],
    why: 'The component proposes changes and the caller gets the final word, so new behavior (limits, logging, extra fields) needs no new props. This is inversion of control: the component keeps the mechanics, the caller owns the policy.',
    skills: ['design-patterns', 'reducers'],
  }),
  fillEx({
    slug: 'fill-prop-getter', title: 'Merge, do not overwrite',
    prompt: 'Fill the blanks so `getToggleProps` keeps the caller\'s props, sets the pressed state, and calls the caller\'s `onClick` before toggling unless the caller prevented the default.',
    template: 'function getToggleProps({ on, toggle }, userProps = {}) {\n  return {\n    ...___,\n    \'aria-pressed\': ___,\n    onClick: (event) => {\n      userProps.onClick?.(event);\n      if (!event.___) toggle();\n    },\n  };\n}',
    blanks: [['userProps'], ['on'], ['defaultPrevented']],
    hints: ['Spread the caller\'s props first so the required ones can follow.', 'An event that was `preventDefault()`-ed has a flag set.'],
    explanation: 'Spreading `userProps` first keeps the caller\'s extras such as `className`, while `aria-pressed` and the merged `onClick` come after so the component\'s requirements are not lost. Checking `defaultPrevented` gives the caller a way to veto the toggle.',
    skills: ['higher-order-functions'],
  }),
  tested({
    slug: 'get-toggle-props', title: 'Prop getters that compose handlers',
    prompt: [
      'Export `getToggleProps({ on, toggle }, userProps = {})` returning props for a toggle button:',
      '- All of `userProps`, plus `role: "switch"` and `"aria-checked": on`.',
      '- `onClick(event)` calls `userProps.onClick(event)` first if it exists, then calls `toggle()` unless `event.defaultPrevented` is true.',
      '- `disabled: true` in `userProps` means `onClick` must not toggle at all.',
    ].join('\n'),
    fn: 'getToggleProps', params: '{ on, toggle }, userProps = {}',
    sol: code`
      export function getToggleProps({ on, toggle }, userProps = {}) {
        return {
          ...userProps,
          role: 'switch',
          'aria-checked': on,
          onClick: (event) => {
            if (userProps.onClick) userProps.onClick(event);
            if (userProps.disabled || event.defaultPrevented) return;
            toggle();
          },
        };
      }`,
    tests: [
      ['merges props and toggles', `let toggles = 0;
const p = mod.getToggleProps({ on: false, toggle: () => toggles++ }, { className: 'big', id: 'dark-mode' });
assert.equal(p.className, 'big');
assert.equal(p.id, 'dark-mode');
assert.equal(p.role, 'switch');
assert.equal(p['aria-checked'], false);
p.onClick({ defaultPrevented: false });
assert.equal(toggles, 1);`],
      ['calls the user handler first and respects preventDefault', `const log = [];
const p = mod.getToggleProps({ on: true, toggle: () => log.push('toggle') }, {
  onClick: (e) => { log.push('user'); if (e.block) e.defaultPrevented = true; },
});
p.onClick({ defaultPrevented: false });
p.onClick({ defaultPrevented: false, block: true });
assert.deepStrictEqual(log, ['user', 'toggle', 'user']);`],
      ['disabled never toggles', `let toggles = 0;
const p = mod.getToggleProps({ on: false, toggle: () => toggles++ }, { disabled: true });
p.onClick({ defaultPrevented: false });
assert.equal(toggles, 0);`],
    ],
    hints: ['Spread `userProps` first, then add the required props.', 'Inside `onClick`, call the user handler, then check `disabled` and `defaultPrevented`.'],
    why: 'A prop getter lets callers add any props and handlers without the component losing the ones it needs. Calling the caller\'s handler first and honoring `defaultPrevented` gives callers a standard escape hatch, the same contract native DOM events use.',
    skills: ['higher-order-functions', 'design-patterns'],
    reviewOf: `${C}/controlled-uncontrolled/use-disclosure`,
  }),
  spotEx({
    slug: 'spot-copied-prop', title: 'The parent cannot clear the field',
    prompt: 'A search box uses this hook with `value` from its parent. When the parent clears its state to `""`, the box still shows the old text. Click the buggy line.',
    code: code`
      function useControllableState(hooks, { value, defaultValue, onChange }) {
        const [inner, setInner] = hooks.useState(value ?? defaultValue);
        const current = inner;
        const setValue = (next) => {
          setInner(next);
          onChange?.(next);
        };
        return [current, setValue];
      }`,
    bugLines: [3],
    hints: ['After the first render, does `value` affect what is shown at all?'],
    explanation: 'Line 2 copies `value` into state once, and line 3 always renders that copy, so later `value` changes from the parent are ignored. Line 3 should prefer the prop when it is provided: `const current = value !== undefined ? value : inner;`.',
    skills: ['debugging', 'forms'],
  }),
  tested({
    slug: 'use-disclosure', title: 'Challenge: useDisclosure with prop getters', difficulty: 3,
    prompt: [
      'Export `useDisclosure(hooks, props = {})` for a show/hide widget. `props` may contain `open`, `defaultOpen` (default `false`), `onOpenChange`, and `id` (default `"disclosure"`). Return `{ open, toggle, getButtonProps, getPanelProps }`:',
      '- `open` is controlled when `props.open !== undefined`, otherwise internal state seeded from `defaultOpen`. `toggle()` requests `!open`: it updates internal state only when uncontrolled and always calls `onOpenChange(next)` if given.',
      '- `getButtonProps(user = {})` returns `{ ...user, id: id + "-button", "aria-expanded": open, "aria-controls": id + "-panel", onClick }`. `onClick(event)` calls `user.onClick(event)` first if present, then toggles unless `event.defaultPrevented`.',
      '- `getPanelProps(user = {})` returns `{ ...user, id: id + "-panel", "aria-labelledby": id + "-button", hidden: !open }`.',
    ].join('\n'),
    fn: 'useDisclosure', params: 'hooks, props = {}',
    pre: RUNTIME,
    sol: code`
      export function useDisclosure(hooks, props = {}) {
        const { open: openProp, defaultOpen = false, onOpenChange, id = 'disclosure' } = props;
        const [inner, setInner] = hooks.useState(defaultOpen);
        const controlled = openProp !== undefined;
        const open = controlled ? openProp : inner;
        const toggle = () => {
          const next = !open;
          if (!controlled) setInner(next);
          if (onOpenChange) onOpenChange(next);
        };
        const getButtonProps = (user = {}) => ({
          ...user,
          id: id + '-button',
          'aria-expanded': open,
          'aria-controls': id + '-panel',
          onClick: (event) => {
            if (user.onClick) user.onClick(event);
            if (!event.defaultPrevented) toggle();
          },
        });
        const getPanelProps = (user = {}) => ({
          ...user,
          id: id + '-panel',
          'aria-labelledby': id + '-button',
          hidden: !open,
        });
        return { open, toggle, getButtonProps, getPanelProps };
      }`,
    tests: [
      ['uncontrolled opens and wires ARIA', `const h = mount((hk) => mod.useDisclosure(hk, { id: 'faq' }));
let b = h.result.getButtonProps({ className: 'q' });
assert.deepStrictEqual({ ...b, onClick: undefined }, { className: 'q', id: 'faq-button', 'aria-expanded': false, 'aria-controls': 'faq-panel', onClick: undefined });
b.onClick({ defaultPrevented: false });
h.rerender();
assert.equal(h.result.open, true);
assert.deepStrictEqual(h.result.getPanelProps({ role: 'region' }), { role: 'region', id: 'faq-panel', 'aria-labelledby': 'faq-button', hidden: false });`],
      ['controlled only reports', `const changes = [];
let open = false;
const h = mount((hk) => mod.useDisclosure(hk, { open, onOpenChange: (v) => changes.push(v) }));
h.result.toggle();
h.rerender();
assert.equal(h.result.open, false, 'the parent did not change open');
open = true;
h.rerender();
assert.equal(h.result.getPanelProps().hidden, false);
h.result.toggle();
assert.deepStrictEqual(changes, [true, false]);`],
      ['user onClick runs first and can prevent the toggle', `const log = [];
const h = mount((hk) => mod.useDisclosure(hk, { defaultOpen: true, onOpenChange: (v) => log.push('change ' + v) }));
const b = h.result.getButtonProps({ onClick: (e) => { log.push('user'); e.defaultPrevented = e.stop; } });
b.onClick({ defaultPrevented: false, stop: true });
b.onClick({ defaultPrevented: false, stop: false });
assert.deepStrictEqual(log, ['user', 'user', 'change false']);`],
      ['defaults', `const h = mount((hk) => mod.useDisclosure(hk));
assert.equal(h.result.open, false);
assert.equal(h.result.getButtonProps().id, 'disclosure-button');
assert.equal(h.result.getPanelProps().hidden, true);`],
    ],
    hints: ['Start from `useControllableState`: decide `controlled`, compute `open`, write internal state only when uncontrolled.', 'Spread `user` first in both getters so the required props win.', 'Build `onClick` so it calls the user handler, then checks `defaultPrevented`.'],
    why: 'This combines the lesson\'s three patterns: a controllable value, prop getters that merge caller props and handlers, and ARIA ids generated in one place so the button and panel always reference each other correctly. Callers get a fully accessible widget while keeping control over markup and state.',
    skills: ['design-patterns', 'react-hooks'],
  }),
]);

export default module_('component-apis', 'Compound and Controlled Components', [compound, controlled]);
