import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { ref, t, has, S, testEx, UI, UI_NOTE } from './_local.mjs';

const M = 'component-tests';

const TREE_NOTE = '*(An element here is a plain object `{ type, props, children }`; `children` holds elements and strings. This is a simplified model of a rendered DOM tree.)*';
// A small tree used by several tests (source string).
const FORM_TREE = `const tree = { type: 'form', props: {}, children: [
  { type: 'h2', props: {}, children: ['Sign ', { type: 'em', props: {}, children: ['in'] }] },
  { type: 'label', props: { htmlFor: 'email' }, children: ['Email'] },
  { type: 'input', props: { id: 'email', type: 'text', value: '' }, children: [] },
  { type: 'label', props: {}, children: ['Remember me', { type: 'input', props: { type: 'checkbox' }, children: [] }] },
  { type: 'input', props: { type: 'text', 'aria-label': 'Search' }, children: [] },
  { type: 'button', props: { type: 'submit' }, children: [' Sign in '] },
  { type: 'button', props: { 'aria-label': 'Close' }, children: ['x'] },
  { type: 'a', props: { href: '/help' }, children: ['Help'] },
  { type: 'a', props: {}, children: ['Not a link'] },
  { type: 'div', props: { role: 'alert' }, children: ['Wrong password'] },
  { type: 'p', props: {}, children: ['Help'] },
] };\n`;

// ---------------------------------------------------------------- candidate components (source strings)
const taskList = (o = {}) => `({ tasks }) => h('section', null,
    h('h2', null, 'Tasks (' + tasks.filter((t) => ${o.countAll ? 'true' : '!t.done'}).length + ' open)'),
    ${o.alwaysEmptyMsg ? "h('p', null, 'No tasks yet')," : ''}
    tasks.length === 0 ${o.noEmptyMsg ? "? h('ul', null)" : o.alwaysEmptyMsg ? '? null' : "? h('p', null, 'No tasks yet')"}
      : h('ul', null, ${o.reversed ? '[...tasks].reverse()' : 'tasks'}.map((t) => h('li', null,
          h('input', { type: 'checkbox', ${o.unlabelled ? '' : "'aria-label': t.title, "}checked: ${o.inverted ? '!t.done' : 't.done'} }),
          h('span', null, t.title)))))`;

const counter = (o = {}) => `({ max }) => {
    const [n, setN] = useState(0);
    return h('div', null,
      h('p', null, 'Count: ' + n),
      h('button', { onClick: () => setN(n + ${o.step ?? 1}), disabled: ${o.neverDisabled ? 'false' : o.early ? 'n >= max - 1' : 'n >= max'} }, 'Add'),
      h('button', { onClick: () => ${o.noReset ? 'undefined' : `setN(${o.resetTo ?? 0})`} }, 'Reset'));
  }`;

const addTaskForm = (o = {}) => `({ onAdd }) => {
    const [title, setTitle] = useState('');
    const [error, setError] = useState('');
    const submit = (event) => {
      event.preventDefault();
      const clean = ${o.noTrim ? 'title' : 'title.trim()'};
      if (${o.rawBlankCheck ? "title === ''" : '!title.trim()'}) { setError('Title is required'); ${o.addBlank ? "onAdd('');" : ''} return; }
      onAdd(clean);
      ${o.twice ? 'onAdd(clean);' : ''}
      ${o.noClear ? '' : "setTitle('');"}
      ${o.stickyError ? '' : "setError('');"}
    };
    return h('form', { onSubmit: submit },
      ${o.wrapLabel
        ? "h('label', null, 'Title', h('input', { value: title, onChange: (e) => setTitle(e.target.value) })),"
        : `${o.noLabel ? "h('span', null, 'Title')," : "h('label', { htmlFor: 'title' }, 'Title'),"} h('input', { id: 'title', value: title, onChange: (e) => setTitle(e.target.value) }),`}
      error ? h('p', ${o.noAlertRole ? 'null' : "{ role: 'alert' }"}, error) : null,
      h('button', { type: 'submit' }, 'Add task'));
  }`;

const userList = (o = {}) => `({ api }) => {
    const [state, setState] = useState(${o.callOnMount ? "() => { api.listUsers().then(() => {}, () => {}); return { status: 'idle', users: [], failed: false }; }" : "{ status: 'idle', users: [], failed: false }"});
    const load = () => {
      setState((s) => ({ ...s, status: 'loading', users: [] }));
      api.listUsers().then(
        (users) => setState((s) => ({ ...s, status: ${o.stuckLoading ? "'loading-done'" : "'done'"}, users })),
        () => { ${o.swallowError ? '' : "setState((s) => ({ ...s, status: 'error', users: [], failed: true }));"} }
      );
    };
    const loading = state.status === 'loading' || state.status === 'loading-done';
    const done = state.status === 'done' || state.status === 'loading-done';
    return h('section', null,
      h('button', { onClick: load, disabled: ${o.neverDisabled ? 'false' : o.disabledAfterError ? "state.status === 'loading' || state.status === 'error'" : "state.status === 'loading'"} }, 'Load users'),
      ${o.noIndicator ? 'null' : "loading ? h('p', { role: 'status' }, 'Loading...') : null"},
      state.status === 'error'${o.alertPersists ? ' || state.failed' : ''} ? h('p', { role: 'alert' }, 'Could not load users') : null,
      ${o.noEmptyText ? 'null' : "done && state.users.length === 0 ? h('p', null, 'No users') : null"},
      done && state.users.length > 0 ? h('ul', null, ${o.reversed ? '[...state.users].reverse()' : 'state.users'}.map((u) => h('li', null, u.name))) : null);
  }`;

// ---------------------------------------------------------------- Lesson 1
const queries = lesson('queries', 'Queries by Role, Text and Label', `
## Find elements the way a user does

A component test renders a component and then has to find things in the output: the button to press, the message to read. How it finds them decides whether the test survives a refactor. A selector like \`.btn-primary\` or \`div > span:nth-child(2)\` describes markup; rename a class and the test fails though nothing a user can see has changed. A query like "the **button** named **Save**" describes what a person, or a screen reader, perceives.

Three kinds of query cover most needs:

- **By role**, with an accessible name: \`getByRole('button', { name: 'Save' })\`. Roles come from the element (\`button\`, \`a href\` is a \`link\`, \`h1\`-\`h6\` are \`heading\`, a text input is a \`textbox\`; a password input has no role, so find it by its label) or from an explicit \`role\` attribute. *Semantic HTML, Forms & Accessibility* covers roles and names in depth.
- **By label text** for form fields: \`getByLabelText('Email')\`.
- **By text** for non-interactive content: \`getByText('No tasks yet')\`.

Each comes in three variants. \`getBy...\` returns the one match and **throws** when there are none or several. \`queryBy...\` returns \`null\` when there is none, which is what you need to assert absence. \`findBy...\` waits for the element to appear (next lesson).

### Worked example

~~~js
const ui = render(TaskList, { tasks: [{ id: 1, title: 'Write tests', done: true }] });

assert.equal(ui.getByRole('heading').text, 'Tasks (0 open)');
assert.equal(ui.getByRole('checkbox', { name: 'Write tests' }).checked, true);
assert.equal(ui.queryByText('No tasks yet'), null);
~~~

Line by line: \`render\` builds the element tree for the component with those props. The heading query needs no name because there is one heading. The checkbox query uses the task title as the accessible name; if a developer drops the label, the query fails, so the test doubles as an accessibility check. The last line asserts that something is **not** shown, so it uses \`queryBy\`.

In this course \`render\` is a small renderer over plain objects, a **simplified model** of React Testing Library. Query results are snapshots with \`type\`, \`props\`, \`role\`, \`name\`, \`text\`, \`value\`, \`checked\` and \`disabled\`.

> **The real thing this maps to.** React Testing Library: \`render(<TaskList tasks={...} />)\`, then \`screen.getByRole('checkbox', { name: 'Write tests' })\`, \`screen.queryByText(...)\`, \`screen.getByLabelText(...)\`, with assertions such as \`toBeChecked()\` from jest-dom. Its documented query priority is role first, then label, then text, with test ids as the last resort.

### Common mistakes

- Using \`getBy\` to assert absence. It throws before your assertion runs; use \`queryBy\`.
- Reaching for a test id or class when a role and name exist.
- Matching text that appears twice. \`getBy\` then throws "multiple elements"; narrow the query with a role and name.
- Asserting on element counts or nesting depth that users never notice.
`, [
  quiz({
    slug: 'quiz-why-role-queries',
    title: 'Why query by role?',
    prompt: 'A test finds a button with `getByRole("button", { name: "Save" })` and not by its CSS class. What is the main benefit?',
    options: [
      'Role queries run faster than class selectors',
      'It depends on what users perceive, not on styling',
      'Role queries work on elements that are not rendered',
      'It guarantees the button has an onClick handler attached to it',
    ],
    answer: 1,
    hints: ['Think about which changes should and should not break the test.'],
    explanation: 'A role and an accessible name are the user-facing contract of a control. Restyling or restructuring markup leaves them alone, so the test keeps passing; removing the label breaks them, and the test fails for a reason that matters. Speed and event handlers have nothing to do with it.',
    skills: ['test-design'],
  }),
  matchEx({
    slug: 'match-implicit-roles',
    title: 'Elements and their roles',
    prompt: 'Match each element with the role a role query would find it by.',
    pairs: [
      ['`<button>`', 'button'],
      ['`<a href="/help">`', 'link'],
      ['`<h2>`', 'heading'],
      ['`<input type="text">`', 'textbox'],
      ['`<input type="checkbox">`', 'checkbox'],
      ['`<li>`', 'listitem'],
    ],
    hints: ['Native elements carry a role without any `role` attribute.'],
    explanation: 'Native HTML elements have implicit roles, which is why semantic markup makes components easy to test. An `a` without `href` is not a link, and a `div` with a click handler has no role at all, so a role query cannot find it, and neither can assistive technology.',
    skills: ['aria'],
  }),
  codeEx({
    slug: 'text-of',
    title: 'Text content of a tree',
    difficulty: 1,
    prompt: 'Export `textOf(node)`: the text content of an element tree, which is all string children at any depth, concatenated in document order. A string node is its own text.\n\n' + TREE_NOTE,
    starter: S('textOf(node)'),
    solution: code`
      export function textOf(node) {
        if (typeof node === 'string') return node;
        return node.children.map(textOf).join('');
      }
    `,
    tests: [
      t('a string is its own text', has('textOf') + "assert.equal(mod.textOf('hello'), 'hello');"),
      t('joins direct string children', "assert.equal(mod.textOf({ type: 'p', props: {}, children: ['Count: ', '3'] }), 'Count: 3');"),
      t('includes nested elements in order', "assert.equal(mod.textOf({ type: 'p', props: {}, children: ['Sign ', { type: 'em', props: {}, children: ['in', { type: 'b', props: {}, children: ['!'] }] }, ' now'] }), 'Sign in! now');"),
      t('an element without children has no text', "assert.equal(mod.textOf({ type: 'input', props: { value: 'typed' }, children: [] }), '');"),
    ],
    hints: ['Two cases: the node is a string, or it is an element with `children`.', 'Recursion: map each child to its text and join with the empty string.'],
    explanation: 'Text content is a depth-first walk that keeps only the strings. Attributes such as `value` are not text content, which is why an input contributes nothing. Every query in this module is built on walks like this one.',
    skills: ['recursion'],
  }),
  fnEx({
    slug: 'role-of',
    title: 'The role of an element',
    prompt: 'Export `roleOf(node)` for one element `{ type, props, children }`. Return its role as a string, or `null` when it has none.\n\n- An explicit `props.role` always wins.\n- `button` is `button`; `h1` to `h6` are `heading`; `ul` and `ol` are `list`; `li` is `listitem`.\n- `a` is `link` only when it has `props.href`.\n- `input` is `checkbox` when `props.type` is `"checkbox"`, `radio` when it is `"radio"`, has **no role** when it is `"password"` (as in real Testing Library, where password fields are found by label), otherwise `textbox`.\n- Everything else has no role.\n\n' + TREE_NOTE,
    fn: 'roleOf',
    starter: S('roleOf(node)'),
    solution: code`
      const BY_TYPE = { button: 'button', ul: 'list', ol: 'list', li: 'listitem' };

      export function roleOf(node) {
        if (node.props.role) return node.props.role;
        if (/^h[1-6]$/.test(node.type)) return 'heading';
        if (node.type === 'a') return node.props.href ? 'link' : null;
        if (node.type === 'input') {
          if (node.props.type === 'checkbox') return 'checkbox';
          if (node.props.type === 'radio') return 'radio';
          if (node.props.type === 'password') return null;
          return 'textbox';
        }
        return BY_TYPE[node.type] ?? null;
      }
    `,
    cases: [
      { args: [{ type: 'button', props: {}, children: ['Save'] }], expect: 'button' },
      { args: [{ type: 'h3', props: {}, children: [] }], expect: 'heading' },
      { args: [{ type: 'header', props: {}, children: [] }], expect: null },
      { args: [{ type: 'a', props: { href: '/x' }, children: [] }], expect: 'link' },
      { args: [{ type: 'a', props: {}, children: [] }], expect: null },
      { args: [{ type: 'input', props: {}, children: [] }], expect: 'textbox' },
      { args: [{ type: 'input', props: { type: 'email' }, children: [] }], expect: 'textbox' },
      { args: [{ type: 'input', props: { type: 'checkbox' }, children: [] }], expect: 'checkbox' },
      { args: [{ type: 'input', props: { type: 'radio' }, children: [] }], expect: 'radio' },
      { args: [{ type: 'input', props: { type: 'password' }, children: [] }], expect: null },
      { args: [{ type: 'ol', props: {}, children: [] }], expect: 'list' },
      { args: [{ type: 'li', props: {}, children: [] }], expect: 'listitem' },
      { args: [{ type: 'div', props: { role: 'alert' }, children: [] }], expect: 'alert' },
      { args: [{ type: 'button', props: { role: 'tab' }, children: [] }], expect: 'tab' },
      { args: [{ type: 'div', props: {}, children: [] }], expect: null },
    ],
    hints: ['Check `props.role` first.', 'Headings are easiest with a regular expression such as `/^h[1-6]$/`; `header` must not match.', 'Handle `a` and `input` separately, then fall back to a lookup table.'],
    explanation: 'A role comes from an explicit attribute or from the element type, sometimes refined by an attribute (`href`, `type`). A `div` has none, which is the reason clickable `div`s are invisible to role queries. The real mapping is much larger (it is defined by the ARIA in HTML specification); this is the slice the course\'s renderer uses.',
    skills: ['aria'],
  }),
  codeEx({
    slug: 'get-by-text',
    title: 'Build getByText',
    prompt: 'Export `getByText(tree, text)`. An element **matches** when its *own* text equals `text`: join the strings that are its **direct** children and trim the result. (Text inside nested elements belongs to those elements.)\n\n- exactly one match: return that element (the same object);\n- no match: throw an `Error` whose message starts with `Unable to find`;\n- several matches: throw an `Error` whose message starts with `Found multiple`.\n\nSearch the whole tree, including the root.\n\n' + TREE_NOTE,
    starter: S('getByText(tree, text)'),
    solution: code`
      export function getByText(tree, text) {
        const found = [];
        const visit = (node) => {
          if (typeof node === 'string') return;
          const own = node.children.filter((child) => typeof child === 'string').join('').trim();
          if (own === text) found.push(node);
          node.children.forEach(visit);
        };
        visit(tree);
        if (found.length === 0) throw new Error('Unable to find an element with the text "' + text + '"');
        if (found.length > 1) throw new Error('Found multiple elements with the text "' + text + '"');
        return found[0];
      }
    `,
    tests: [
      t('finds a nested element by its text', has('getByText') + FORM_TREE + "assert.equal(mod.getByText(tree, 'Wrong password'), tree.children[9]);"),
      t('trims surrounding whitespace', FORM_TREE + "assert.equal(mod.getByText(tree, 'Sign in'), tree.children[5]);"),
      t('uses own text, not text of nested elements', FORM_TREE + "assert.equal(mod.getByText(tree, 'in').type, 'em'); assert.equal(mod.getByText(tree, 'Sign').type, 'h2');"),
      t('can match the root', "const root = { type: 'p', props: {}, children: ['Hello'] }; assert.equal(mod.getByText(root, 'Hello'), root);"),
      t('throws when nothing matches', FORM_TREE + "assert.throws(() => mod.getByText(tree, 'Sign up'), /^Error: Unable to find/); assert.throws(() => mod.getByText(tree, ''), /^Error: (Unable to find|Found multiple)/);"),
      t('throws when several match', FORM_TREE + "assert.throws(() => mod.getByText(tree, 'Help'), /^Error: Found multiple/);"),
    ],
    hints: ['Collect all matches first, then decide between return and the two errors.', 'Own text: `node.children.filter((c) => typeof c === "string").join("").trim()`.', 'Recurse into every element child, whether or not the parent matched.'],
    explanation: 'Collecting every match before deciding is what gives `getBy` its two useful failures: nothing found, and ambiguity. The ambiguity error protects tests from silently clicking the wrong one of two "Help" elements. Matching on own text keeps a wrapper element from matching just because a descendant contains the words.',
    skills: ['recursion', 'react-rendering'],
  }),
  flashcard({
    slug: 'card-get-query-find',
    front: '`getBy`, `queryBy`, `findBy`: what does each do when the element is missing?',
    back: '`getBy` **throws** immediately (use it for things that must be there). `queryBy` returns **`null`** (use it to assert absence). `findBy` returns a promise that **retries until a timeout**, then rejects (use it for things that appear after async work).',
    explanation: 'Choosing the variant states the expectation: present now, absent now, or present soon.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-query-variants',
    title: 'Pick the query',
    prompt: 'Fill in the query variant and kind for each line.',
    template: code`
      // the save button must be there
      const save = ui.___('button', { name: 'Save' });
      // no error message may be shown
      assert.equal(ui.___('alert'), null);
      // the field labelled Email
      const email = ui.getBy___('Email');
    `,
    blanks: ['getByRole', 'queryByRole', 'LabelText'],
    hints: ['One of these must not throw when nothing is found.'],
    explanation: '`getByRole` for a control that must exist, `queryByRole` when the expected result is "nothing", and `getByLabelText` for a form field, which also proves the field has a label.',
    skills: ['testing'],
  }),
  quiz({
    slug: 'quiz-assert-absence',
    title: 'Asserting that something is not shown',
    prompt: 'After a successful save, no error should be visible. A test writes `assert.equal(ui.getByRole("alert"), null)`. What happens when the component behaves correctly?',
    options: [
      'The assertion passes',
      'getByRole throws because nothing matches, and the test fails',
      'getByRole returns undefined and the assertion fails',
      'The test waits until a timeout',
    ],
    answer: 1,
    hints: ['What does a `getBy` query do when there is no match?'],
    explanation: '`getBy` throws when nothing matches, so the correct component makes this test fail before `assert.equal` runs. `queryByRole("alert")` returns `null` and lets the assertion do its job.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'get-by-label-text',
    title: 'Build getByLabelText',
    reviewOf: ref(M, 'queries', 'get-by-role'),
    prompt: 'Export `getByLabelText(tree, text)`. It returns the form control (`input`, `select` or `textarea` element) labelled by `text`. A control is labelled by `text` when any of these holds:\n\n1. its `props["aria-label"]` equals `text`;\n2. it has `props.id` and some `label` element in the tree has `props.htmlFor` equal to that id and trimmed text content equal to `text`;\n3. it is a descendant of a `label` element whose trimmed text content equals `text`.\n\nThrow an `Error` starting with `Unable to find` when no control matches and one starting with `Found multiple` when several do.\n\n' + TREE_NOTE,
    starter: S('getByLabelText(tree, text)'),
    solution: code`
      const CONTROLS = ['input', 'select', 'textarea'];
      const textOf = (node) => (typeof node === 'string' ? node : node.children.map(textOf).join(''));

      export function getByLabelText(tree, text) {
        const labels = [];
        const controls = [];
        const visit = (node, ancestors) => {
          if (typeof node === 'string') return;
          if (node.type === 'label') labels.push(node);
          if (CONTROLS.includes(node.type)) controls.push({ node, ancestors });
          node.children.forEach((child) => visit(child, [...ancestors, node]));
        };
        visit(tree, []);
        const named = (label) => textOf(label).trim() === text;
        const found = controls
          .filter(({ node, ancestors }) =>
            node.props['aria-label'] === text ||
            (node.props.id !== undefined && labels.some((l) => l.props.htmlFor === node.props.id && named(l))) ||
            ancestors.some((a) => a.type === 'label' && named(a)))
          .map(({ node }) => node);
        if (found.length === 0) throw new Error('Unable to find a control with the label "' + text + '"');
        if (found.length > 1) throw new Error('Found multiple controls with the label "' + text + '"');
        return found[0];
      }
    `,
    tests: [
      t('finds a control by htmlFor / id', has('getByLabelText') + FORM_TREE + "assert.equal(mod.getByLabelText(tree, 'Email'), tree.children[2]);"),
      t('finds a control wrapped in its label', FORM_TREE + "assert.equal(mod.getByLabelText(tree, 'Remember me'), tree.children[3].children[1]);"),
      t('finds a control by aria-label', FORM_TREE + "assert.equal(mod.getByLabelText(tree, 'Search'), tree.children[4]);"),
      t('never returns the label or a button', FORM_TREE + "assert.throws(() => mod.getByLabelText(tree, 'Close'), /^Error: Unable to find/); assert.equal(mod.getByLabelText(tree, 'Email').type, 'input');"),
      t('throws when no control has that label', FORM_TREE + "assert.throws(() => mod.getByLabelText(tree, 'Password'), /^Error: Unable to find/);"),
      t('a label pointing at a missing id finds nothing', "const tree = { type: 'div', props: {}, children: [{ type: 'label', props: { htmlFor: 'nope' }, children: ['Name'] }, { type: 'input', props: { id: 'name' }, children: [] }] }; assert.throws(() => mod.getByLabelText(tree, 'Name'), /^Error: Unable to find/);"),
      t('throws when two controls share a label', "const tree = { type: 'div', props: {}, children: [{ type: 'textarea', props: { 'aria-label': 'Notes' }, children: [] }, { type: 'label', props: {}, children: [' Notes ', { type: 'select', props: {}, children: [] }] }] }; assert.throws(() => mod.getByLabelText(tree, 'Notes'), /^Error: Found multiple/);"),
      t('a label\'s text includes its nested elements', "const tree = { type: 'div', props: {}, children: [{ type: 'label', props: { htmlFor: 'q' }, children: ['Search ', { type: 'b', props: {}, children: ['all'] }] }, { type: 'input', props: { id: 'q' }, children: [] }] }; assert.equal(mod.getByLabelText(tree, 'Search all'), tree.children[1]);"),
      t('works with a deeper wrapping label', "const input = { type: 'input', props: {}, children: [] }; const tree = { type: 'label', props: {}, children: ['Age', { type: 'span', props: {}, children: [input] }] }; assert.equal(mod.getByLabelText(tree, 'Age'), input);"),
    ],
    hints: ['Walk the tree once, collecting all `label` elements and all controls together with their ancestor chain.', 'A control matches through `aria-label`, through a label whose `htmlFor` is its `id`, or through a `label` among its ancestors.', 'Compare with the label\'s trimmed text content (strings at any depth).'],
    explanation: 'A label is the accessible name of a form field, attached in one of three ways. A query that goes through the label fails when the association is broken, even if the word "Email" is still on the screen next to the input. That is why label queries are the recommended way to find fields in component tests.',
    skills: ['aria', 'accessible-forms'],
  }),
  codeEx({
    slug: 'get-by-role',
    title: 'Challenge: build getByRole with accessible names',
    difficulty: 3,
    prompt: 'Export `getByRole(tree, role, options)` where `options` is optional and may contain `name`.\n\n**Role** of an element: explicit `props.role` wins; otherwise `button` is `button`, `a` with `props.href` is `link`, `h1`-`h6` are `heading`, `input` is `checkbox` when `props.type === "checkbox"`, has no role when `props.type === "password"`, and is `textbox` otherwise. Other elements have no role.\n\n**Accessible name** of an element:\n\n1. `props["aria-label"]` when present;\n2. otherwise, for an `input`: the trimmed text content of the `label` element whose `props.htmlFor` equals the input\'s `props.id`, or `""` when there is none;\n3. otherwise the element\'s trimmed text content (strings at any depth).\n\nReturn the single element with that role (and that exact name, when `options.name` is given). Throw an `Error` starting with `Unable to find` for no match and `Found multiple` for several.\n\n' + TREE_NOTE,
    starter: S('getByRole(tree, role, options = {})'),
    solution: code`
      const textOf = (node) => (typeof node === 'string' ? node : node.children.map(textOf).join(''));

      function roleOf(node) {
        if (node.props.role) return node.props.role;
        if (node.type === 'button') return 'button';
        if (node.type === 'a') return node.props.href ? 'link' : null;
        if (/^h[1-6]$/.test(node.type)) return 'heading';
        if (node.type === 'input') return node.props.type === 'checkbox' ? 'checkbox' : node.props.type === 'password' ? null : 'textbox';
        return null;
      }

      export function getByRole(tree, role, options = {}) {
        const all = [];
        const visit = (node) => {
          if (typeof node === 'string') return;
          all.push(node);
          node.children.forEach(visit);
        };
        visit(tree);

        const nameOf = (node) => {
          if (node.props['aria-label']) return node.props['aria-label'];
          if (node.type === 'input') {
            const label = all.find((n) => n.type === 'label' && node.props.id !== undefined && n.props.htmlFor === node.props.id);
            return label ? textOf(label).trim() : '';
          }
          return textOf(node).trim();
        };

        const found = all.filter((node) => roleOf(node) === role && (options.name === undefined || nameOf(node) === options.name));
        if (found.length === 0) throw new Error('Unable to find an element with the role "' + role + '"');
        if (found.length > 1) throw new Error('Found multiple elements with the role "' + role + '"');
        return found[0];
      }
    `,
    tests: [
      t('finds the only element with a role', has('getByRole') + FORM_TREE + "assert.equal(mod.getByRole(tree, 'heading'), tree.children[0]); assert.equal(mod.getByRole(tree, 'link'), tree.children[7]); assert.equal(mod.getByRole(tree, 'alert'), tree.children[9]);"),
      t('an anchor without href is not a link', "const tree = { type: 'div', props: {}, children: [{ type: 'a', props: {}, children: ['Docs'] }] }; assert.throws(() => mod.getByRole(tree, 'link'), /^Error: Unable to find/);"),
      t('several buttons without a name are ambiguous', FORM_TREE + "assert.throws(() => mod.getByRole(tree, 'button'), /^Error: Found multiple/);"),
      t('name from trimmed text content', FORM_TREE + "assert.equal(mod.getByRole(tree, 'button', { name: 'Sign in' }), tree.children[5]); assert.equal(mod.getByRole(tree, 'heading', { name: 'Sign in' }), tree.children[0]);"),
      t('aria-label beats text content', FORM_TREE + "assert.equal(mod.getByRole(tree, 'button', { name: 'Close' }), tree.children[6]); assert.throws(() => mod.getByRole(tree, 'button', { name: 'x' }), /^Error: Unable to find/);"),
      t('inputs are named by their label or aria-label', FORM_TREE + "assert.equal(mod.getByRole(tree, 'textbox', { name: 'Email' }), tree.children[2]); assert.equal(mod.getByRole(tree, 'textbox', { name: 'Search' }), tree.children[4]); assert.throws(() => mod.getByRole(tree, 'textbox'), /^Error: Found multiple/);"),
      t('an unlabelled input has an empty name', "const tree = { type: 'div', props: {}, children: [{ type: 'span', props: {}, children: ['Email'] }, { type: 'input', props: { id: 'email' }, children: [] }] }; assert.throws(() => mod.getByRole(tree, 'textbox', { name: 'Email' }), /^Error: Unable to find/); assert.equal(mod.getByRole(tree, 'textbox', { name: '' }), tree.children[1]);"),
      t('checkbox role and explicit roles', FORM_TREE + "assert.equal(mod.getByRole(tree, 'checkbox'), tree.children[3].children[1]); const tabs = { type: 'div', props: {}, children: [{ type: 'button', props: { role: 'tab' }, children: ['One'] }] }; assert.equal(mod.getByRole(tabs, 'tab', { name: 'One' }), tabs.children[0]); assert.throws(() => mod.getByRole(tabs, 'button'), /^Error: Unable to find/);"),
      t('a password input has no role', "const tree = { type: 'form', props: {}, children: [{ type: 'input', props: { type: 'password', 'aria-label': 'Password' }, children: [] }, { type: 'input', props: { 'aria-label': 'Email' }, children: [] }] }; assert.equal(mod.getByRole(tree, 'textbox'), tree.children[1]);"),
      t('names must match exactly', FORM_TREE + "assert.throws(() => mod.getByRole(tree, 'button', { name: 'Sign' }), /^Error: Unable to find/); assert.throws(() => mod.getByRole(tree, 'button', { name: 'sign in' }), /^Error: Unable to find/);"),
    ],
    hints: ['Flatten the tree into an array of elements first; the label lookup needs to search all of them.', 'Write `roleOf(node)` and `nameOf(node)` as two small functions, then filter.', 'For the name: `aria-label`, then (inputs only) the label with a matching `htmlFor`, then trimmed text content.'],
    explanation: 'Role plus accessible name is how assistive technology identifies a control, and the query computes the same two things. The unlabelled-input test is the interesting one: the text "Email" sits right beside the field, yet the field has no name, so the query fails just as a screen reader user would be lost. The real name computation has more steps (`aria-labelledby`, wrapping labels, `alt`, `title`); this is its core.',
    skills: ['aria', 'recursion'],
  }),
  spotEx({
    slug: 'spot-class-selector',
    title: 'The test that broke on a restyle',
    prompt: 'A designer renames the CSS class `btn-primary` to `button-main`. The page works exactly as before, but this test now fails with "Cannot read properties of null". Click the line that tied the test to the styling.',
    code: code`
      test('saving shows a confirmation', async () => {
        render(<Settings />);
        const save = document.querySelector('.btn-primary');
        await userEvent.click(save);
        expect(screen.getByText('Saved')).toBeInTheDocument();
      });
    `,
    bugLines: [3],
    hints: ['Which line would a user of the page be unable to perform?'],
    explanation: 'Line 3 finds the button by a class name, which users never see and designers are free to change. `screen.getByRole("button", { name: "Save" })` finds it by what it is and what it says, and would also have produced a clear "unable to find" error instead of a null dereference one line later.',
    skills: ['debugging', 'test-design'],
  }),
  testEx({
    slug: 'test-task-list',
    title: 'Write the test: TaskList',
    prelude: UI,
    call: 'mod.verify(candidate, render)',
    signature: 'verify(TaskList, render)',
    prompt: 'Candidate: a `TaskList` component taking `{ tasks }`, an array of `{ id, title, done }`.\n\nContract:\n\n- a heading with the text `Tasks (N open)`, where N is the number of tasks that are **not** done;\n- with no tasks: the text `No tasks yet` and **no** list;\n- otherwise: a list with one list item per task, in the given order, each item\'s text being the task title; `No tasks yet` is not shown;\n- each item contains a checkbox whose accessible name is the task title, checked exactly when the task is done.\n\nExport `verify(TaskList, render)`. Use `const ui = render(TaskList, { tasks })` and the queries `getByRole`, `getAllByRole`, `queryByRole`, `getByText`, `queryByText`. A `getBy` query that finds nothing fails the test like a failed assertion.',
    note: UI_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(TaskList, render) {
        const tasks = [
          { id: 1, title: 'Write tests', done: false },
          { id: 2, title: 'Ship it', done: true },
          { id: 3, title: 'Celebrate', done: false },
        ];
        const ui = render(TaskList, { tasks });
        assert.equal(ui.getByRole('heading').text, 'Tasks (2 open)');
        assert.deepEqual(ui.getAllByRole('listitem').map((item) => item.text), ['Write tests', 'Ship it', 'Celebrate']);
        assert.equal(ui.getByRole('checkbox', { name: 'Write tests' }).checked, false);
        assert.equal(ui.getByRole('checkbox', { name: 'Ship it' }).checked, true);
        assert.equal(ui.queryByText('No tasks yet'), null);

        const empty = render(TaskList, { tasks: [] });
        assert.equal(empty.getByRole('heading').text, 'Tasks (0 open)');
        assert.equal(empty.getByText('No tasks yet').text, 'No tasks yet');
        assert.equal(empty.queryByRole('list'), null);
      }
    `,
    candidates: [
      ['accepts the reference component', taskList(), true],
      ['detects a heading that counts done tasks too', taskList({ countAll: true }), false],
      ['detects a missing empty message', taskList({ noEmptyMsg: true }), false],
      ['detects the empty message shown above a full list', taskList({ alwaysEmptyMsg: true }), false],
      ['detects checkboxes without an accessible name', taskList({ unlabelled: true }), false],
      ['detects inverted checkboxes', taskList({ inverted: true }), false],
      ['detects items in reverse order', taskList({ reversed: true }), false],
    ],
    hints: [
      'Use a mix of done and open tasks, so "open count" and "total count" are different numbers.',
      'Find each checkbox by role and name (`{ name: task.title }`) and assert `.checked`.',
      'Render a second time with `tasks: []`; use `queryByText` / `queryByRole` for the things that must be absent.',
    ],
    explanation: 'The queries are the assertions: finding the checkbox by its name proves it is labelled, and reading `.checked` proves its state. A mixed list separates "open" from "all", and the item-text array checks order. The empty case is a separate render because it is a separate behaviour, with its own presence and absence checks.',
    skills: ['testing', 'react-rendering'],
  }),
  parsonsEx({
    slug: 'parsons-static-render-test',
    title: 'Render, query, assert',
    prompt: 'Arrange the lines into a test for a profile card.',
    lines: [
      "test('links to the edit page of that user', () => {",
      "  const ui = render(ProfileCard, { user: { name: 'Ana', id: 7 } });",
      "  const link = ui.getByRole('link', { name: 'Edit profile' });",
      "  assert.equal(link.props.href, '/users/7/edit');",
      '});',
    ],
    distractors: ["  const link = ui.getByText('.edit-link');"],
    hints: ['The link must be found before its href can be checked.'],
    explanation: 'Render with props, find by role and name, assert what the user gets: a link that goes to the right place. The distractor passes a CSS selector to a text query, which would look for an element whose text is literally ".edit-link".',
    skills: ['testing'],
  }),
  stepsEx({
    slug: 'steps-choose-a-query',
    title: 'Worked example: choosing the query',
    prompt: 'Pick the best query for four elements of a login form.',
    steps: [
      {
        text: 'The markup contains `<button type="submit" class="btn btn-lg" data-testid="login-btn">Log in</button>`. Several queries could find it.',
        question: 'Which query should the test use?',
        options: ['The data-testid', 'The class btn-lg', 'Role button, name "Log in"', 'The third child of the form'],
        answer: 2,
      },
      {
        text: '`getByRole("button", { name: "Log in" })`: it is how a user identifies the control, and it fails if the visible label changes, which is a change worth noticing.\n\nNext: `<label for="pw">Password</label><input id="pw" type="password">`.',
        question: 'How should the test find the password field?',
        options: ['getByLabelText("Password")', 'getByText("Password")', 'querySelector("#pw"), by its id', 'getByRole("heading")'],
        answer: 0,
      },
      {
        text: '`getByLabelText("Password")` returns the **input**, and only works while the label is correctly attached. `getByText("Password")` would return the label element, which cannot be typed into.\n\nNext: after a failed login, `<p role="alert">Wrong email or password</p>` appears.',
        question: 'Before submitting, the test wants to assert that no error is shown. Which query?',
        options: ['getByRole("alert")', 'findByRole("alert")', 'queryByRole("alert")', 'getAllByRole("alert")'],
        answer: 2,
      },
      {
        text: '`queryByRole("alert")` returns `null` when there is none, so `assert.equal(ui.queryByRole("alert"), null)` works. The `getBy` variants would throw.\n\nLast: a decorative `<div class="spinner">` with no text, role or label, shown while logging in.',
        question: 'What is the honest conclusion for the spinner?',
        options: ['Query it by class', 'Give it a role and text', 'Test it with a snapshot instead', 'It cannot be tested'],
        answer: 1,
      },
      {
        text: 'If the test cannot find it by role or text, neither can a screen reader user. Adding `role="status"` with the text "Logging in..." fixes the component and makes the test straightforward: `getByRole("status")`.\n\nA test id is the fallback for the rare element that has no user-facing handle and should not get one.',
      },
    ],
    hints: ['Prefer the query that describes what the user perceives.'],
    explanation: 'Query priority is role, then label, then text, with test ids last. Difficulty in querying is feedback about the component: an element with no accessible handle is usually an accessibility gap, and fixing it helps the tests and the users together.',
    skills: ['test-design', 'aria'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2
const behaviour = lesson('behaviour', 'Interactions, Snapshots and Async UI', `
## Test behaviour, not implementation

A component's behaviour is what a user can do and see: type here, press that, read the result. Its implementation is how it gets there: which state variables exist, which handler is called, how the markup is nested. A test tied to the implementation fails when you refactor and passes when you break the behaviour in a way it did not anticipate. Drive the component through **user events** and assert on **rendered output** or on **calls to props** (a callback prop is the component's public output, so a spy from Module 1 is right there).

### Worked example

~~~js
test('adding a task calls onAdd with the trimmed title and clears the field', () => {
  const onAdd = createSpy();
  const ui = render(AddTaskForm, { onAdd });

  ui.type(ui.getByLabelText('Title'), '  Write tests ');
  ui.click(ui.getByRole('button', { name: 'Add task' }));

  assert.deepEqual(onAdd.calls, [['Write tests']]);
  assert.equal(ui.getByLabelText('Title').value, '');
});
~~~

Line by line: the spy stands in for the parent. \`type\` and \`click\` do what a user does; clicking a submit button also submits its form. The first assertion is on the component's output to its parent, the second on what is on screen. The field is **queried again** after the interaction, because a query result describes the screen at the moment of the query. Nothing mentions \`useState\`, handler names or markup structure, so the test survives any rewrite that keeps the behaviour.

### Why snapshot tests rot

A snapshot test serialises the whole rendered output and compares it with a stored copy. It fails on **every** markup change, relevant or not, and the "fix" is one command that overwrites the stored copy. Large snapshots get updated without being read, at which point the test asserts nothing. Small snapshots of deliberately stable output (an error-message format, a serialiser) can be fine; a 300-line component dump is not a specification.

### Async UI

When output appears after a promise or a timer, do not sleep for a guessed duration. **Wait for the condition**: \`findBy\` polls until the element appears or a timeout passes. In this course time is virtual: you create a scheduler, build fake API calls from it (\`scheduler.delay(100, value)\`, \`scheduler.fail(100, message)\`) and pass \`{ scheduler }\` to \`findBy\`, which advances the clock between attempts. Tests stay deterministic and take no real time.

> **The real thing this maps to.** \`await userEvent.type(...)\` / \`userEvent.click(...)\` from user-event, \`await screen.findByRole('alert')\` and \`waitFor(() => ...)\` from Testing Library, \`toMatchSnapshot()\` in Jest/Vitest, and fake timers (\`vi.useFakeTimers()\`, \`jest.useFakeTimers()\`) for controlling time.

### Common mistakes

- Asserting on internal state or on which internal function ran.
- Reusing a query result after an interaction and reading stale values.
- Fixed sleeps before an assertion: too short on a slow machine, wasted time on a fast one.
- Testing only the success state of an async component. Loading, empty and error are states too.
`, [
  quiz({
    slug: 'quiz-behaviour-vs-implementation',
    title: 'Which assertion survives a refactor?',
    prompt: 'A counter component is rewritten from `useState` to `useReducer`; users see no difference. Which assertion keeps passing?',
    options: [
      'The component\'s state object equals `{ count: 1 }`',
      'The text "Count: 1" is shown after one click on "Add"',
      'The `setCount` function was called once',
      'The component function called `useState` exactly once during render',
    ],
    answer: 1,
    hints: ['Which one could a person looking at the screen verify?'],
    explanation: 'Only the rendered text is behaviour. The state shape, the setter and the hook are implementation choices that the rewrite changed on purpose. A test tied to them fails on a correct refactor and tells you nothing about what users see.',
    skills: ['test-design'],
  }),
  testEx({
    slug: 'test-counter',
    title: 'Write the test: a bounded counter',
    prelude: UI,
    call: 'mod.verify(candidate, render)',
    signature: 'verify(Counter, render)',
    prompt: 'Candidate: a `Counter` component taking `{ max }`.\n\nContract:\n\n- it shows the text `Count: N`, starting at 0;\n- the `Add` button adds 1;\n- `Add` is disabled exactly when the count has reached `max` (so the count can never pass it);\n- the `Reset` button sets the count back to 0.\n\nExport `verify(Counter, render)`. Interact with `ui.click(element)`. After each interaction, query again to read the new state: a query result does not update itself.',
    note: UI_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(Counter, render) {
        const ui = render(Counter, { max: 2 });
        const add = () => ui.getByRole('button', { name: 'Add' });
        const shows = (text) => assert.equal(ui.getByText(/^Count: /).text, text);

        shows('Count: 0');
        assert.equal(add().disabled, false);

        ui.click(add());
        shows('Count: 1');
        assert.equal(add().disabled, false);

        ui.click(add());
        shows('Count: 2');
        assert.equal(add().disabled, true);

        ui.click(add());
        shows('Count: 2');

        ui.click(ui.getByRole('button', { name: 'Reset' }));
        shows('Count: 0');
        assert.equal(add().disabled, false);
      }
    `,
    candidates: [
      ['accepts the reference component', counter(), true],
      ['detects Add adding 2', counter({ step: 2 }), false],
      ['detects Add never being disabled', counter({ neverDisabled: true }), false],
      ['detects Add disabled one step early', counter({ early: true }), false],
      ['detects a Reset that does nothing', counter({ noReset: true }), false],
      ['detects a Reset that goes to 1', counter({ resetTo: 1 }), false],
    ],
    hints: [
      'Render with a small `max` such as 2, so you can reach the limit in two clicks.',
      'After every click, query the text and the button again and assert both the count and `disabled`.',
      'Check `disabled` on both sides of the limit (false at `max - 1`, true at `max`), then Reset.',
    ],
    explanation: 'The test walks the component through its states the way a user would: start, one below the limit, at the limit, reset. Checking `disabled` just below and at the limit is the boundary pair that separates `>=` from the off-by-one version. Every assertion reads the screen; none looks inside the component.',
    skills: ['testing', 'react-rendering'],
  }),
  outputEx({
    slug: 'output-snapshot-vs-query',
    title: 'A restyle hits a snapshot',
    prompt: 'A button gets a new CSS class. One check compares the serialised markup with a stored snapshot; the other reads the text. Predict the output.',
    code: code`
      const html = (node) =>
        typeof node === 'string'
          ? node
          : '<' + node.type + Object.entries(node.props).map(([k, v]) => ' ' + k + '="' + v + '"').join('') + '>' +
            node.children.map(html).join('') + '</' + node.type + '>';

      const before = { type: 'button', props: { class: 'btn' }, children: ['Save'] };
      const after = { type: 'button', props: { class: 'btn btn-primary' }, children: ['Save'] };

      const snapshot = html(before);
      console.log(snapshot);
      console.log('snapshot still matches:', html(after) === snapshot);
      console.log('button still says Save:', after.children.join('') === 'Save');
    `,
    hints: ['The snapshot contains every attribute.'],
    explanation: 'The stored snapshot includes `class="btn"`, so the restyled button no longer matches, although nothing about its behaviour changed. The text check is unaffected. A snapshot failure like this one gets "fixed" by regenerating the snapshot, and after enough of those nobody reads the diff.',
    skills: ['testing'],
  }),
  quiz({
    slug: 'quiz-snapshot-rot',
    title: 'How snapshots stop testing',
    prompt: 'A 400-line snapshot of a dashboard fails in most pull requests, and developers run the update command each time. What has the test become?',
    options: [
      'A strict specification of the dashboard',
      'A record of the latest output that asserts nothing',
      'A performance benchmark',
      'An accessibility audit of the page that runs on every pull request',
    ],
    answer: 1,
    hints: ['What does the test compare against after each update?'],
    explanation: 'Once updates are routine, the stored copy is simply whatever the code produced last, and the comparison can never catch a regression: the regression is accepted with the same command as every other change. Assertions about specific behaviour fail only when that behaviour changes.',
    skills: ['test-design'],
  }),
  flashcard({
    slug: 'card-when-snapshot-ok',
    front: 'When is a snapshot test a reasonable choice?',
    back: 'When the output is **small**, **deliberately stable**, and reviewing its diff is the point: a formatted error message, a generated SQL string, a serialiser\'s JSON. Not for whole components or pages, where most diffs are noise and get approved unread.',
    explanation: 'The question to ask is whether a reviewer will read the diff. If not, write assertions for the few facts that matter.',
    skills: ['test-design'],
  }),
  testEx({
    slug: 'test-add-task-form',
    title: 'Write the test: AddTaskForm',
    prelude: UI,
    call: 'mod.verify(candidate, render)',
    signature: 'verify(AddTaskForm, render)',
    prompt: 'Candidate: an `AddTaskForm` component taking `{ onAdd }`.\n\nContract:\n\n- a text field labelled `Title` and a submit button named `Add task`;\n- submitting with a title that is empty or only whitespace shows an element with role `alert` and the text `Title is required`, and does **not** call `onAdd`;\n- submitting a real title calls `onAdd` exactly once with the **trimmed** title, clears the field, and removes the alert.\n\nExport `verify(AddTaskForm, render)`. Pass your own spy as `onAdd`. Use `ui.type(field, text)` (it appends to the field, one character at a time) and `ui.click(button)`; clicking a submit button submits its form.',
    note: UI_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(AddTaskForm, render) {
        const calls = [];
        const ui = render(AddTaskForm, { onAdd: (...args) => calls.push(args) });
        const field = () => ui.getByLabelText('Title');
        const submit = () => ui.click(ui.getByRole('button', { name: 'Add task' }));

        assert.equal(ui.queryByRole('alert'), null);
        submit();
        assert.equal(ui.getByRole('alert').text, 'Title is required');
        assert.deepEqual(calls, []);

        ui.type(field(), '   ');
        submit();
        assert.equal(ui.getByRole('alert').text, 'Title is required');
        assert.deepEqual(calls, []);

        ui.type(field(), 'Write tests ');
        submit();
        assert.deepEqual(calls, [['Write tests']]);
        assert.equal(field().value, '');
        assert.equal(ui.queryByRole('alert'), null);
      }
    `,
    candidates: [
      ['accepts the reference component', addTaskForm(), true],
      ['accepts a component whose label wraps the input', addTaskForm({ wrapLabel: true }), true],
      ['detects an untrimmed title passed to onAdd', addTaskForm({ noTrim: true }), false],
      ['detects onAdd called for a blank title', addTaskForm({ addBlank: true }), false],
      ['detects whitespace-only titles being accepted', addTaskForm({ rawBlankCheck: true }), false],
      ['detects a field that is not cleared', addTaskForm({ noClear: true }), false],
      ['detects an error message without the alert role', addTaskForm({ noAlertRole: true }), false],
      ['detects an alert that never goes away', addTaskForm({ stickyError: true }), false],
      ['detects onAdd called twice', addTaskForm({ twice: true }), false],
      ['detects a field with no label', addTaskForm({ noLabel: true }), false],
    ],
    hints: [
      'Record the calls to `onAdd` in an array and compare the whole array, which checks count and arguments together.',
      'Submit three times: with an empty field, with only spaces, then with a padded real title.',
      'After the successful submit, query the field again for its `value` and use `queryByRole("alert")` to assert the error is gone.',
    ],
    explanation: 'The form\'s outputs are the `onAdd` call and what the screen shows, and the test reads exactly those. Finding the field through its label means an unlabelled field fails the test; finding the error by the `alert` role means a silent visual-only message fails too. The second correct candidate attaches its label differently and passes, because the test never looked at the markup.',
    skills: ['testing', 'forms'],
  }),
  parsonsEx({
    slug: 'parsons-interaction-test',
    title: 'An interaction test',
    prompt: 'Arrange the lines into a test that a user can dismiss a banner.',
    lines: [
      "test('the banner can be dismissed', () => {",
      "  const ui = render(Banner, { message: 'Trial ends soon' });",
      "  assert.equal(ui.getByRole('status').text, 'Trial ends soon');",
      "  ui.click(ui.getByRole('button', { name: 'Dismiss' }));",
      "  assert.equal(ui.queryByRole('status'), null);",
      '});',
    ],
    distractors: ["  assert.equal(ui.getByRole('status'), null);"],
    hints: ['First prove the banner is there, then act, then prove it is gone.'],
    explanation: 'Asserting presence before the click proves the test is able to see the banner, so the absence afterwards means something. The distractor uses `getByRole` for the absence check, which would throw on the correct component.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'wait-for',
    title: 'Build a waitFor with an injected clock',
    reviewOf: ref(M, 'behaviour', 'test-user-list'),
    prompt: 'Export `async waitUntil(check, options)` (Testing Library calls its version `waitFor`). `options` has `advance` (required; an async function `advance(ms)` that moves a virtual clock forward and lets pending work run), `timeout` (default 1000) and `interval` (default 50).\n\n- Call `check()` (it may be async). If it does not throw, return its value at once.\n- If it throws and less than `timeout` ms have been waited so far, `await advance(interval)`, count those ms as waited, and try again.\n- If it throws once `timeout` ms have been waited, rethrow that last error.\n\nNo real timers: the only waiting is done through `advance`.',
    starter: 'export async function waitUntil(check, { advance, timeout = 1000, interval = 50 }) {\n  // your code here\n}\n',
    solution: code`
      export async function waitUntil(check, { advance, timeout = 1000, interval = 50 }) {
        let waited = 0;
        for (;;) {
          try {
            return await check();
          } catch (error) {
            if (waited >= timeout) throw error;
            await advance(interval);
            waited += interval;
          }
        }
      }
    `,
    tests: [
      t('returns at once when the check passes', has('waitUntil') + "const advances = []; const value = await mod.waitUntil(() => 'ready', { advance: async (ms) => { advances.push(ms); } }); assert.equal(value, 'ready'); assert.deepEqual(advances, []);"),
      t('retries, advancing by the interval', "const advances = []; let now = 0; const value = await mod.waitUntil(() => { if (now < 120) throw new Error('not yet'); return now; }, { advance: async (ms) => { advances.push(ms); now += ms; }, interval: 50 }); assert.equal(value, 150); assert.deepEqual(advances, [50, 50, 50]);"),
      t('uses the default interval of 50', "const advances = []; let tries = 0; await mod.waitUntil(() => { if (++tries < 3) throw new Error('no'); }, { advance: async (ms) => { advances.push(ms); } }); assert.deepEqual(advances, [50, 50]);"),
      t('rethrows the last error after the timeout', "const advances = []; let tries = 0; await assert.rejects(() => mod.waitUntil(() => { tries++; throw new Error('still missing #' + tries); }, { advance: async (ms) => { advances.push(ms); }, timeout: 200, interval: 50 }), { message: 'still missing #5' }); assert.deepEqual(advances, [50, 50, 50, 50]);"),
      t('the default timeout is 1000', "let total = 0; await assert.rejects(() => mod.waitUntil(() => { throw new Error('never'); }, { advance: async (ms) => { total += ms; }, interval: 100 })); assert.equal(total, 1000);"),
      t('supports an async check', "let now = 0; const value = await mod.waitUntil(async () => { await null; if (now < 50) throw new Error('not yet'); return 'ok'; }, { advance: async (ms) => { now += ms; } }); assert.equal(value, 'ok');"),
      t('awaits advance before checking again', "const log = []; let ready = false; await mod.waitUntil(() => { log.push('check'); if (!ready) throw new Error('no'); }, { advance: async () => { await null; await null; ready = true; log.push('advanced'); } }); assert.deepEqual(log, ['check', 'advanced', 'check']);"),
    ],
    hints: ['A loop with `try { return await check(); } catch (error) { ... }` inside.', 'Track the total waited. Compare it with `timeout` before advancing, so the last check happens at exactly `timeout`.', '`await advance(interval)` before the next attempt; never use `setTimeout`.'],
    explanation: 'Waiting for a condition is a retry loop with a deadline: check, and if it fails, let time pass and check again. Because time passes only through the injected `advance`, the loop is deterministic and instant, the same idea as the injected clock in *Testing & Code Quality*. Rethrowing the last error means a timeout reports what was still missing.',
    skills: ['async-control-flow', 'testing'],
  }),
  spotEx({
    slug: 'spot-fixed-sleep',
    title: 'Green on your laptop, red on CI',
    prompt: 'This test passes locally, where the fake server answers in about 20 ms. On a loaded CI machine the answer sometimes takes longer and the test fails with "Unable to find an element with the text: Ana". Click the line responsible.',
    code: code`
      test('shows the users after loading', async () => {
        render(<UserList />);
        await userEvent.click(screen.getByRole('button', { name: 'Load users' }));
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(screen.getByText('Ana')).toBeInTheDocument();
      });
    `,
    bugLines: [4],
    hints: ['Which line contains a guess about how long something takes?'],
    explanation: 'Line 4 sleeps for a guessed 100 ms. When loading takes longer, `getByText` runs too early; when it takes 20 ms, the test wastes 80. Replacing lines 4 and 5 with `expect(await screen.findByText("Ana")).toBeInTheDocument()` waits for the condition itself, up to a timeout.',
    skills: ['debugging', 'async-control-flow'],
  }),
  fillEx({
    slug: 'fill-find-by',
    title: 'Wait for the result',
    prompt: 'Complete the test: the list appears after the fake API resolves, so the test must wait for it, using the virtual clock.',
    template: code`
      const scheduler = createScheduler();
      const api = { listUsers: () => scheduler.___(100, [{ id: 1, name: 'Ana' }]) };
      const ui = render(UserList, { api });
      ui.click(ui.getByRole('button', { name: 'Load users' }));
      const item = ___ ui.___('Ana', { scheduler });
      assert.equal(item.text, 'Ana');
    `,
    blanks: ['delay', 'await', 'findByText'],
    hints: ['`delay(ms, value)` resolves later; `fail(ms, message)` rejects later.', 'The waiting query returns a promise.'],
    explanation: '`scheduler.delay` builds a promise that resolves after 100 virtual milliseconds. `findByText` polls, advancing the scheduler between attempts, and resolves once the text is rendered. Forgetting `await` would hand `assert` a promise.',
    skills: ['async-control-flow'],
  }),
  testEx({
    slug: 'test-user-list',
    title: 'Challenge: write the tests for an async UserList',
    difficulty: 3,
    prelude: UI,
    call: 'mod.verify(candidate, render, createScheduler)',
    signature: 'verify(UserList, render, createScheduler)',
    prompt: 'Candidate: a `UserList` component taking `{ api }`, where `api.listUsers()` returns a promise of `[{ id, name }]`.\n\nContract:\n\n- at first there is only an enabled `Load users` button: no status, no alert, no list, and the API has not been called;\n- clicking it calls `api.listUsers()` once, shows an element with role `status` and text `Loading...`, and disables the button;\n- when the promise resolves with users: the status disappears, a list shows one item per user (names, in order), and the button is enabled again;\n- when it resolves with `[]`: the text `No users` is shown;\n- when it rejects: an element with role `alert` and text `Could not load users` is shown, the status disappears and the button is enabled. Loading again successfully removes the alert.\n\nExport `verify(UserList, render, createScheduler)`. Build the API from a scheduler: `scheduler.delay(ms, value)` resolves later, `scheduler.fail(ms, message)` rejects later. Wait with `await ui.findByText(text, { scheduler })` or `await ui.findByRole(role, undefined, { scheduler })`.',
    note: UI_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(UserList, render, createScheduler) {
        const scheduler = createScheduler();
        const replies = [
          () => scheduler.fail(100, 'server down'),
          () => scheduler.delay(100, [{ id: 1, name: 'Ana' }, { id: 2, name: 'Ben' }]),
          () => scheduler.delay(100, []),
        ];
        let calls = 0;
        const api = { listUsers: () => replies[calls++]() };
        const ui = render(UserList, { api });
        const button = () => ui.getByRole('button', { name: 'Load users' });

        assert.equal(button().disabled, false);
        assert.equal(ui.queryByRole('status'), null);
        assert.equal(ui.queryByRole('alert'), null);
        assert.equal(calls, 0);

        ui.click(button());
        assert.equal(calls, 1);
        assert.equal(ui.getByRole('status').text, 'Loading...');
        assert.equal(button().disabled, true);

        const alert = await ui.findByRole('alert', undefined, { scheduler });
        assert.equal(alert.text, 'Could not load users');
        assert.equal(ui.queryByRole('status'), null);
        assert.equal(button().disabled, false);

        ui.click(button());
        await ui.findByText('Ana', { scheduler });
        assert.deepEqual(ui.getAllByRole('listitem').map((item) => item.text), ['Ana', 'Ben']);
        assert.equal(ui.queryByRole('alert'), null);
        assert.equal(ui.queryByRole('status'), null);
        assert.equal(button().disabled, false);

        ui.click(button());
        await ui.findByText('No users', { scheduler });
        assert.equal(calls, 3);
      }
    `,
    candidates: [
      ['accepts the reference component', userList(), true],
      ['detects a missing loading indicator', userList({ noIndicator: true }), false],
      ['detects a loading indicator that never goes away', userList({ stuckLoading: true }), false],
      ['detects a failure that shows no error', userList({ swallowError: true }), false],
      ['detects a button that stays enabled while loading', userList({ neverDisabled: true }), false],
      ['detects an empty result that shows nothing', userList({ noEmptyText: true }), false],
      ['detects the API being called before the button is clicked', userList({ callOnMount: true }), false],
      ['detects a button that stays disabled after a failure', userList({ disabledAfterError: true }), false],
      ['detects an alert that stays after a successful retry', userList({ alertPersists: true }), false],
      ['detects names in the wrong order', userList({ reversed: true }), false],
    ],
    hints: [
      'Give the fake API a queue of replies: a failure, a list of two users, an empty list. Count the calls.',
      'Right after the click, before waiting, assert the loading state: status text and a disabled button.',
      'After each `await ui.find...`, assert what must be gone as well (`queryByRole("status")`, `queryByRole("alert")`) and that the button is enabled.',
    ],
    explanation: 'An async component has four states (idle, loading, success, error) plus the empty result, and each one is a place for a bug. The scheduler lets the test stand inside the loading state for as long as it likes, then move time forward on demand. `findBy` expresses "this will appear" without a sleep, and the absence checks after each transition catch leftovers such as a spinner that never leaves.',
    skills: ['testing', 'async-control-flow'],
  }),
  matchEx({
    slug: 'match-rtl-vocabulary',
    title: 'Same idea, real API',
    prompt: 'Match each call from this course\'s mini renderer with its counterpart in React Testing Library and user-event.',
    pairs: [
      ['`ui.getByRole("button", { name })`', 'screen.getByRole("button", { name })'],
      ['`ui.click(element)`', 'await userEvent.click(element)'],
      ['`ui.type(field, "abc")`', 'await userEvent.type(field, "abc")'],
      ['`ui.findByText("Ana", { scheduler })`', 'await screen.findByText("Ana")'],
      ['`ui.html()` compared with a stored string', 'expect(container).toMatchSnapshot()'],
    ],
    hints: ['The real library exposes queries on a shared `screen` object.'],
    explanation: 'The shapes are the same: queries on the rendered screen, user-level events, a waiting query for async output. In the real libraries the events are async and the DOM nodes are live objects, so a node you hold does update; re-querying after an interaction is still the common habit.',
  }),
  stepsEx({
    slug: 'steps-refactor-proof-test',
    title: 'Worked example: making a test refactor-proof',
    prompt: 'Improve a test for a "show password" toggle, one assertion at a time.',
    steps: [
      {
        text: 'The original test:\n\n~~~js\nconst ui = render(PasswordField);\nui.click(ui.getByRole("button", { name: "Show password" }));\nassert.equal(component.state.visible, true);\n~~~\n\nIt clicks like a user, then reads the component\'s internal state.',
        question: 'What would a user actually notice after clicking?',
        options: ['A state variable flipping', 'The field showing its characters', 'A re-render count', 'A handler name'],
        answer: 1,
      },
      {
        text: 'The field reveals the password: its `type` changes from `password` to `text`. Assert that:\n\n~~~js\nassert.equal(ui.getByLabelText("Password").props.type, "text");\n~~~\n\nThere is a second visible change: the button itself.',
        question: 'What should the button say after the click?',
        options: ['Show password', 'Hide password', 'Nothing', 'Toggle'],
        answer: 1,
      },
      {
        text: 'It becomes "Hide password", so the next query documents and checks it: `ui.getByRole("button", { name: "Hide password" })`.\n\nThe test now passes for the right reasons. One more question decides whether it is finished.',
        question: 'Which extra step makes this a test of a toggle?',
        options: ['Click again; the field hides', 'Asserting the click handler\'s name', 'Taking a snapshot of the markup', 'Checking the CSS class'],
        answer: 0,
      },
      {
        text: 'Click "Hide password" and assert the field\'s type is `password` again and the button says "Show password". A component that can show but never hide would have passed without this.\n\nThe finished test mentions a label, two button names and the field type. It would survive a rewrite from state to reducer, or to an uncontrolled input.',
      },
    ],
    hints: ['For each assertion ask: could someone using the page check this?'],
    explanation: 'The rewrite replaces "what is the state" with "what is on the screen", then adds the round trip that makes it a toggle test. Internal-state assertions tend to be easy to write and worthless under change; screen assertions cost one more query and keep their value.',
    skills: ['test-design', 'react-rendering'],
  }),
  writtenEx({
    slug: 'review-snapshot-only-pr',
    title: 'Review: a snapshot-only component test',
    difficulty: 2,
    format: 'pr-review',
    prompt: 'A pull request adds a `CheckoutSummary` component (line items, a discount-code field with an "Apply" button, a total, and an error message for invalid codes). Its only test is:\n\n~~~js\ntest("renders", () => {\n  const { container } = render(<CheckoutSummary cart={cart} />);\n  expect(container).toMatchSnapshot();\n});\n~~~\n\nThe snapshot file is 180 lines. Write the review comment: what this test protects and what it does not, why it is likely to decay, and which three or four behaviour tests you would ask for (name the queries and interactions you would expect to see).',
    starter: 'What the snapshot protects:\n\nWhy it will decay:\n\nTests I would ask for:\n',
    solution: 'What it protects: only the initial markup for one cart. Any markup change fails it, whether or not behaviour changed. It never applies a discount code, so the Apply button, the total recalculation and the error message are untested.\n\nWhy it will decay: 180 lines is too much to review, so when it fails (a class rename, a wrapper div) people will run the update command without reading the diff. After that it accepts whatever the component renders, including regressions.\n\nTests to ask for: (1) the total: render with a known cart and assert the text of the total (found by role or its label) equals the expected formatted amount. (2) a valid code: type into getByLabelText("Discount code"), click getByRole("button", { name: "Apply" }), assert the new total and that queryByRole("alert") is null. (3) an invalid code: same interaction, assert getByRole("alert") has the error text and the total is unchanged. (4) line items: getAllByRole("listitem") texts match the cart, in order. If a snapshot is kept at all, limit it to something small and stable such as the formatted total line.',
    rubric: [
      { id: 'protects-little', label: 'Says the snapshot covers only initial markup and exercises no interaction (discount code, error, total change).' },
      { id: 'decay', label: 'Explains the decay mechanism: fails on irrelevant markup changes and gets updated without the large diff being read.' },
      { id: 'behaviour-tests', label: 'Proposes at least three concrete behaviour tests, including the valid-code and invalid-code paths.' },
      { id: 'queries-named', label: 'Names user-facing queries and interactions (role/label/text queries, type and click), not selectors or internal state.' },
      { id: 'error-and-absence', label: 'Includes an assertion on the error message for an invalid code and on its absence (or an unchanged total) where appropriate.' },
    ],
    hints: ['List what a user can do on this component; each action is a candidate test.', 'Ask who will read a 180-line diff.'],
    explanation: 'A snapshot answers "did anything change?", while a behaviour test answers "does it still work?". Reviews should ask for the second kind wherever there is interaction, and should name the behaviours so the author knows what "tested" means here.',
    skills: ['test-design', 'testing'],
  }),
]);

export default module_(M, 'Component Tests', [queries, behaviour]);
