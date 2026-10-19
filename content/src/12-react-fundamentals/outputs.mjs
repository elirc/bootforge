// Predict-the-output exercises for react-fundamentals. There is no React or DOM in the
// grader, so each snippet inlines a minimal element-tree simulation: h() builds
// { type, props, children } objects (the course's element convention) and a tiny
// render() turns a tree into an HTML-like string. Function types are called as
// components with { ...props, children }. This is a teaching model, not React itself.
import { outputEx, code } from '../_lib.mjs';

const SIM = code`
  // Minimal simulation: elements are plain objects; render() prints HTML-like text.
  const h = (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat() });
  function render(node) {
    if (node === null || node === undefined || node === false || node === true) return '';
    if (typeof node !== 'object') return String(node);
    if (typeof node.type === 'function') return render(node.type({ ...node.props, children: node.children }));
    const attrs = Object.entries(node.props)
      .filter(([k]) => k !== 'key')
      .map(([k, v]) => ' ' + (k === 'className' ? 'class' : k) + '="' + v + '"')
      .join('');
    return '<' + node.type + attrs + '>' + node.children.map(render).join('') + '</' + node.type + '>';
  }
`;

const PROMPT =
  'The snippet starts with a minimal simulation of React elements (plain objects plus a tiny `render`). Read it and predict exactly what it prints.';

export const outputElementTree = outputEx({
  slug: 'output-element-tree',
  title: 'Elements are just objects',
  prompt: PROMPT,
  code:
    SIM +
    '\n\n' +
    code`
      const tree = h('ul', { className: 'nav' }, h('li', null, 'Home'), h('li', null, 'About'));
      console.log(tree.type, tree.props.className, tree.children.length, tree.children[1].children[0]);
      console.log(render(tree));
    `,
  skills: ['react-rendering'],
  hints: ['h() returns an object right away. Nothing is drawn until render() walks it.', 'render turns className into class.'],
  explanation:
    'JSX like `<ul className="nav">...</ul>` compiles to calls like these, which only build nested objects: a `ul` with two `li` children, the second containing the string `About`. Turning that data into markup is a separate step. Here that step is `render`; in the browser it is React DOM.',
});

export const outputComponentDefaults = outputEx({
  slug: 'output-component-defaults',
  title: 'When do default props apply?',
  prompt: PROMPT,
  code:
    SIM +
    '\n\n' +
    code`
      function Badge({ label, tone = 'info' }) {
        return h('span', { className: 'badge badge-' + tone }, label);
      }
      console.log(render(h(Badge, { label: 'New' })));
      console.log(render(h(Badge, { label: 'Old', tone: undefined })));
      console.log(render(h(Badge, { label: 'Gone', tone: null })));
    `,
  skills: ['react-rendering'],
  hints: ['A destructuring default applies only when the value is undefined.'],
  explanation:
    'A missing prop and an explicit `undefined` both get the default `info`. `null` is a real value, so the default is skipped and the class becomes `badge-null`. This is a common source of odd CSS classes when a parent passes `null` to mean "nothing".',
});

export const outputChildrenSlot = outputEx({
  slug: 'output-children-slot',
  title: 'Where do children go?',
  prompt: PROMPT,
  difficulty: 2,
  code:
    SIM +
    '\n\n' +
    code`
      function Card({ title, children }) {
        return h('div', { className: 'card' }, h('h2', null, title), h('div', { className: 'body' }, children));
      }
      const page = h(Card, { title: 'Hi' }, h('p', null, 'one'), h('p', null, 'two'));
      console.log(page.children.length, typeof page.type);
      console.log(render(page));
    `,
  skills: ['react-rendering'],
  hints: ['The two p elements are the Card\'s children; Card decides where to put them.'],
  explanation:
    'Before rendering, `page` is just an element whose type is the `Card` function and whose children are the two paragraphs. `render` calls `Card` with `children` in its props, and Card places them inside its body div. That is composition: the parent supplies content, and the component chooses the position.',
});

export const outputZeroAnd = outputEx({
  slug: 'output-zero-and',
  title: 'The && zero trap',
  prompt: PROMPT,
  difficulty: 2,
  code:
    SIM +
    '\n\n' +
    code`
      const Inbox = ({ count }) => h('p', null, count && h('b', null, count + ' new'));
      const Fixed = ({ count }) => h('p', null, count > 0 ? h('b', null, count + ' new') : null);
      console.log(render(h(Inbox, { count: 3 })));
      console.log(render(h(Inbox, { count: 0 })));
      console.log(render(h(Fixed, { count: 0 })));
    `,
  skills: ['react-rendering'],
  hints: ['0 && anything evaluates to 0, not false.', 'Numbers are rendered as text; false and null render nothing.'],
  explanation:
    'With count 3, `&&` returns the `<b>` element. With count 0, `0 && ...` short-circuits to the number `0`, and numbers render as text, so a stray `0` appears. React has the same rule. The fix compares explicitly (`count > 0 ? ... : null`), so the condition is a real boolean.',
});

export const outputSortMutates = outputEx({
  slug: 'output-sort-mutates',
  title: 'Sorting props in place',
  prompt: PROMPT,
  difficulty: 2,
  code:
    SIM +
    '\n\n' +
    code`
      const players = [{ id: 1, name: 'Ada', score: 7 }, { id: 2, name: 'Bo', score: 9 }, { id: 3, name: 'Cy', score: 8 }];
      const TopTwo = ({ list }) => h('ol', null, list.sort((a, b) => b.score - a.score).slice(0, 2).map((p) => h('li', { key: p.id }, p.name)));
      console.log(render(h(TopTwo, { list: players })));
      console.log(players.map((p) => p.name).join(','));
      const SafeTopTwo = ({ list }) => h('ol', null, [...list].sort((a, b) => a.id - b.id).slice(0, 2).map((p) => h('li', { key: p.id }, p.name)));
      console.log(render(h(SafeTopTwo, { list: players })));
      console.log(players.map((p) => p.name).join(','));
    `,
  skills: ['react-rendering', 'immutability'],
  hints: ['Array.prototype.sort reorders the array it is called on.', 'The second component sorts a copy.'],
  explanation:
    '`TopTwo` renders Bo and Cy correctly, but `list.sort` reordered the caller\'s `players` array, so the parent\'s data is now Bo,Cy,Ada. That is a side effect in what should be a pure render. `SafeTopTwo` copies first with `[...list]`, so sorting by id does not touch `players`, which keeps the Bo,Cy,Ada order the first component left behind. Keys do not appear in the output because they are hints for React, not attributes.',
});

export const outputShallowCopy = outputEx({
  slug: 'output-shallow-copy',
  title: 'Spread copies one level',
  prompt: 'Read the code below and predict exactly what it prints.',
  difficulty: 2,
  code: code`
    const state = { user: { name: 'Ada' }, tags: ['a'] };
    const next = { ...state };
    next.user.name = 'Grace';
    next.tags = [...state.tags, 'b'];

    console.log(state.user.name, state.tags.length);
    console.log(next === state, next.user === state.user, next.tags === state.tags);
  `,
  skills: ['immutability'],
  hints: ['`{ ...state }` copies the top-level keys; the nested objects are shared.'],
  explanation:
    'The spread makes a new outer object, so `next === state` is false. `next.user` is still the same object as `state.user`, though, so changing its name also changes the old state (Grace). `tags` was replaced with a new array, so the old state keeps one tag. Immutable updates have to copy every level they change: `{ ...state, user: { ...state.user, name: \'Grace\' } }`.',
});

export const outputFormEvents = outputEx({
  slug: 'output-form-events',
  title: 'Replaying change events',
  prompt: 'Read the code below and predict exactly what it prints.',
  difficulty: 2,
  code: code`
    const updateField = (form, name, value) => ({ ...form, [name]: value });
    const errorsOf = (form) => ({
      ...(form.email.includes('@') ? {} : { email: 'Invalid email' }),
      ...(form.password.length >= 8 ? {} : { password: 'Too short' }),
    });

    const initial = { email: '', password: '' };
    const events = [['email', 'ada'], ['password', 'hunter2!'], ['email', 'ada@x.io']];
    const final = events.reduce((form, [name, value]) => updateField(form, name, value), initial);

    console.log(JSON.stringify(final));
    console.log(JSON.stringify(errorsOf(final)));
    console.log(JSON.stringify(initial));
  `,
  skills: ['immutability'],
  hints: ['Each event returns a new form; later values for the same field win.', '`hunter2!` has exactly 8 characters.'],
  explanation:
    'Reducing the events over `updateField` is what a controlled form does one keystroke at a time. The computed key `[name]` replaces only that field. The last email event wins, and `hunter2!` is 8 characters, so both rules pass and the errors object is empty. The errors are derived from the form instead of stored, and `initial` is untouched because every step builds a new object.',
});
