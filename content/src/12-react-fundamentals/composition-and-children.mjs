import { lesson, quiz, fnEx, codeEx, variants, code } from '../_lib.mjs';
import { el, ELEMENT_SPEC } from './_react.mjs';
import { outputChildrenSlot } from './outputs.mjs';

export default lesson(
  'composition-and-children',
  'Composition and children',
  `
## Components that contain things

A layout component doesn't know what goes inside it — the caller decides. JSX nesting delivers the inner content as the \`children\` prop:

\`\`\`jsx
<Card title="Stats">
  <p>42 users</p>
</Card>
// compiles to:
Card({ title: 'Stats', children: [ h('p', {}, '42 users') ] })

function Card({ title, children }) {
  return (
    <div className="card">
      <h2>{title}</h2>
      <div className="card-body">{children}</div>
    </div>
  );
}
\`\`\`

Walking through it: whatever the caller nests between \`<Card>\` and \`</Card>\` arrives as an array of already-built elements in \`props.children\`. Card never inspects them — it just places them into its own tree (here, spread into the card-body's children). **In this course, \`children\` is always an array of elements/strings**, and "placing children" means using that array (or spreading it) as some node's children.

Because elements are plain values, they can also travel through *any* prop, not just children — a \`header\` slot, a \`footer\` slot, an \`icon\` prop. And since components are plain functions, a component can be passed as a prop too and called by the receiver. This is **composition**: big UIs assembled from small parts that each own one job, instead of one component with thirty options.

### Common mistakes

- Rebuilding what you were given. Children arrive *already built* — place them, don't reconstruct them.
- Hardcoding content that should be a slot — if two screens need different footers, the footer is a prop.
- Forgetting that \`{children}\` inside a wrapper element nests the whole ARRAY as that element's children.
`,
  [
    quiz({
      slug: 'quiz-children-prop',
      prompt: 'What does `<Wrapper><p>Hi</p><p>Yo</p></Wrapper>` pass to Wrapper?',
      options: [
        'Props with the built elements: `{ children: [pHi, pYo] }`',
        'The raw JSX text "<p>Hi</p><p>Yo</p>" for Wrapper to parse',
        'Nothing; nested tags render automatically after Wrapper',
        'Two separate calls, `Wrapper({ children: pHi })` and `Wrapper({ children: pYo })`, one per child',
      ],
      answer: 0,
      explanation:
        'Nesting is prop-passing in disguise: the inner JSX compiles first (bottom-up) into element objects, and they ride into the component inside props.children. Wrapper receives finished values — content it can position but never needs to understand.',
    }),
    quiz({
      slug: 'quiz-slots',
      prompt: 'Besides children, can an element be passed in a regular prop, like `<Panel header={<h1>Hi</h1>} />`?',
      options: [
        'Yes, elements are plain values, so any prop can carry one',
        'No, only the children prop may hold elements',
        'Only if the prop is named with a capital letter',
        'Only strings can be props',
      ],
      answer: 0,
      explanation:
        'An element is just an object, so `header={<h1>Hi</h1>}` puts a tree in props.header exactly like a number or string would travel. children is merely the prop with syntactic sugar. Multiple named element props = multiple slots, which is how header/footer/sidebar layouts are built.',
    }),
    quiz({
      slug: 'quiz-composition-why',
      prompt: 'Your Card needs a different footer on 2 of 14 screens. The composition-minded fix?',
      options: [
        'Give Card a footer slot prop; each screen passes its own footer',
        'Add showFooterVariantB and showFooterVariantC boolean props to Card',
        'Copy Card into CardB and CardC',
        'Read the current URL inside Card to pick a footer',
      ],
      answer: 0,
      explanation:
        'Boolean-flag props multiply into 2^n variants and Card slowly absorbs knowledge of every screen. A slot inverts the dependency: callers own their variations, Card owns layout. When a component sprouts its third "mode" flag, it usually wants a slot instead.',
    }),
    quiz({
      slug: 'quiz-children-placement',
      prompt: 'Inside Card, what does `<div className="card-body">{children}</div>` do with the children array?',
      options: [
        "Renders the caller's elements inside the card-body div, in order",
        "Converts the children to an HTML string and sets it as the div's text",
        'Renders the children right after the card-body div, as its siblings in the parent',
        'Throws, because arrays cannot be element children',
      ],
      answer: 0,
      explanation:
        'Placing {children} inside an element adopts the whole array as that node\'s children (arrays are flattened — the hFlat behavior from lesson one). In our object model: `{ type: "div", props: { className: "card-body" }, children }` — the array just slots in.',
    }),
    outputChildrenSlot,
    ...variants(
      [
        {
          slug: 'list-wraps-items',
          fn: 'List',
          desc: 'takes `{ children }` and returns a `ul` where **each child is wrapped in its own `li`**: `List({ children: [a, b] })` → ul with children `[li>[a], li>[b]]`.',
          cases: [
            {
              args: [{ children: [el('span', {}, ['one']), el('span', {}, ['two'])] }],
              expect: el('ul', {}, [el('li', {}, [el('span', {}, ['one'])]), el('li', {}, [el('span', {}, ['two'])])]),
            },
            { args: [{ children: [] }], expect: el('ul', {}, []) },
          ],
          sol: code`
            export function List({ children }) {
              return {
                type: 'ul',
                props: {},
                children: children.map((child) => ({ type: 'li', props: {}, children: [child] })),
              };
            }
          `,
          hint: 'map over the children, producing one li element per child.',
          why: 'Components can transform children, not only place them — here enforcing the ul>li invariant so callers never ship invalid list markup. children.map is legitimate because children is just an array.',
        },
        {
          slug: 'panel-slots',
          fn: 'Panel',
          desc: "takes `{ header, children }` where `header` is itself an **element** (a slot), returning `<div className=\"panel\">` with two children: `<div className=\"panel-header\">` containing the header element, and `<div className=\"panel-body\">` containing the children.",
          cases: [
            {
              args: [{ header: el('h1', {}, ['Hi']), children: [el('p', {}, ['body'])] }],
              expect: el('div', { className: 'panel' }, [
                el('div', { className: 'panel-header' }, [el('h1', {}, ['Hi'])]),
                el('div', { className: 'panel-body' }, [el('p', {}, ['body'])]),
              ]),
            },
            {
              args: [{ header: el('h2', {}, ['Stats']), children: [el('p', {}, ['3 open']), el('p', {}, ['1 late'])] }],
              expect: el('div', { className: 'panel' }, [
                el('div', { className: 'panel-header' }, [el('h2', {}, ['Stats'])]),
                el('div', { className: 'panel-body' }, [el('p', {}, ['3 open']), el('p', {}, ['1 late'])]),
              ]),
            },
          ],
          sol: code`
            export function Panel({ header, children }) {
              return {
                type: 'div',
                props: { className: 'panel' },
                children: [
                  { type: 'div', props: { className: 'panel-header' }, children: [header] },
                  { type: 'div', props: { className: 'panel-body' }, children },
                ],
              };
            }
          `,
          hint: 'header is ONE element → wrap it in an array; children is already an array.',
          why: 'Two slots, two conventions: named element props (header) arrive as single elements and need [wrapping]; children is already an array. Multi-slot components like this are how page templates expose their regions.',
        },
        {
          slug: 'modal-three-slots',
          fn: 'Modal',
          desc: "takes `{ title, children, footer }` (footer is an element) and returns `<div className=\"modal\">` containing: `<div className=\"modal-title\">` with the title string, `<div className=\"modal-body\">` with the children, and `<div className=\"modal-footer\">` with the footer element.",
          cases: [
            {
              args: [{ title: 'Confirm', children: [el('p', {}, ['Sure?'])], footer: el('button', {}, ['OK']) }],
              expect: el('div', { className: 'modal' }, [
                el('div', { className: 'modal-title' }, ['Confirm']),
                el('div', { className: 'modal-body' }, [el('p', {}, ['Sure?'])]),
                el('div', { className: 'modal-footer' }, [el('button', {}, ['OK'])]),
              ]),
            },
            {
              args: [{ title: 'Delete task', children: [el('p', {}, ['This cannot be undone.'])], footer: el('button', {}, ['Delete']) }],
              expect: el('div', { className: 'modal' }, [
                el('div', { className: 'modal-title' }, ['Delete task']),
                el('div', { className: 'modal-body' }, [el('p', {}, ['This cannot be undone.'])]),
                el('div', { className: 'modal-footer' }, [el('button', {}, ['Delete'])]),
              ]),
            },
          ],
          sol: code`
            export function Modal({ title, children, footer }) {
              return {
                type: 'div',
                props: { className: 'modal' },
                children: [
                  { type: 'div', props: { className: 'modal-title' }, children: [title] },
                  { type: 'div', props: { className: 'modal-body' }, children },
                  { type: 'div', props: { className: 'modal-footer' }, children: [footer] },
                ],
              };
            }
          `,
          hint: 'Three regions: string slot, children array, element slot.',
          why: 'Three slot *kinds* in one component — a plain string (title), the children flow (body), and a named element (footer). Choosing the lightest-weight kind per region keeps call sites tidy: strings where text suffices, elements where structure is needed.',
        },
        {
          slug: 'repeat-component',
          fn: 'Repeat',
          desc: 'takes `{ times, child }` and returns a `div` whose children array contains the child element repeated `times` times (0 → empty).',
          cases: [
            {
              args: [{ times: 3, child: el('span', {}, ['*']) }],
              expect: el('div', {}, [el('span', {}, ['*']), el('span', {}, ['*']), el('span', {}, ['*'])]),
            },
            { args: [{ times: 0, child: el('span', {}, ['*']) }], expect: el('div', {}, []) },
          ],
          sol: code`
            export function Repeat({ times, child }) {
              return { type: 'div', props: {}, children: Array(times).fill(child) };
            }
          `,
          hint: 'Array(times).fill(child).',
          why: 'Because elements are values, the SAME element object can appear many times in a tree — descriptions are cheap and shareable (star ratings, skeleton rows). Try that with live DOM nodes and they would physically move; descriptions just repeat.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a component \`${p.fn}\` that ${p.desc}\n\n${ELEMENT_SPEC}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* props */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'component-as-prop',
      title: 'A component passed as a prop',
      prompt: `Export \`ItemShell\` taking \`{ item, renderTitle }\` where **renderTitle is a function** (a component!) — call it as \`renderTitle(item)\` and place its result inside the title area:

- return \`<div className="item">\` with two children:
  - \`<div className="item-title">\` whose single child is \`renderTitle(item)\`'s return value
  - \`<div className="item-meta">\` whose single child is the string \`item.id\` converted with \`String(...)\`

${ELEMENT_SPEC}`,
      difficulty: 2,
      starter: 'export function ItemShell({ item, renderTitle }) {\n  // call renderTitle(item) and place the result\n}\n',
      solution: code`
        export function ItemShell({ item, renderTitle }) {
          return {
            type: 'div',
            props: { className: 'item' },
            children: [
              { type: 'div', props: { className: 'item-title' }, children: [renderTitle(item)] },
              { type: 'div', props: { className: 'item-meta' }, children: [String(item.id)] },
            ],
          };
        }
      `,
      tests: [
        {
          name: 'calls renderTitle with the item and places its element',
          code: `
assert.equal(typeof mod.ItemShell, 'function', 'export ItemShell');
const calls = [];
const renderTitle = (item) => {
  calls.push(item);
  return { type: 'strong', props: {}, children: [item.name] };
};
const item = { id: 7, name: 'Widget' };
const got = mod.ItemShell({ item, renderTitle });
assert.deepStrictEqual(got, {
  type: 'div',
  props: { className: 'item' },
  children: [
    { type: 'div', props: { className: 'item-title' }, children: [{ type: 'strong', props: {}, children: ['Widget'] }] },
    { type: 'div', props: { className: 'item-meta' }, children: ['7'] },
  ],
});
assert.deepStrictEqual(calls, [item], 'renderTitle must be called exactly once, with the item');
`,
        },
        {
          name: 'works with a different renderer — the shell does not care',
          code: `
const renderTitle = (item) => ({ type: 'em', props: { className: 'quiet' }, children: [item.name.toLowerCase()] });
const got = mod.ItemShell({ item: { id: 2, name: 'GADGET' }, renderTitle });
assert.deepStrictEqual(got.children[0].children, [{ type: 'em', props: { className: 'quiet' }, children: ['gadget'] }]);
assert.deepStrictEqual(got.children[1].children, ['2']);
`,
        },
      ],
      hints: [
        'renderTitle is just a function prop — invoke it with the item and use the returned element.',
        'String(item.id) for the meta text — numbers are fine as children, but the prompt asks for the string.',
      ],
      explanation:
        'The "render prop" pattern with zero mystery: a component is a function, functions are values, so a parent can hand a child the *recipe* for part of the tree. ItemShell owns structure; the caller owns how titles look. The test proving renderTitle was called exactly once with the item is the whole contract.',
    }),
    fnEx({
      slug: 'challenge-page-composition',
      title: 'Challenge: compose a page',
      prompt: `Export \`ProfilePage\` taking \`{ user, posts }\` (user is \`{ name }\`, posts an array of strings) and composing this exact tree:

\`\`\`text
div className 'page'
├─ header → [ h1 → [user.name] ]
├─ main
│   └─ div className 'card'
│       ├─ h2 → ['Posts']
│       └─ div className 'card-body'
│           └─ ul → one li per post string, each li's children = [the post string]
└─ footer → ['© ' + user.name]
\`\`\`

${ELEMENT_SPEC}`,
      fn: 'ProfilePage',
      cases: [
        {
          args: [{ user: { name: 'Ada' }, posts: ['First!', 'SQL rocks'] }],
          expect: el('div', { className: 'page' }, [
            el('header', {}, [el('h1', {}, ['Ada'])]),
            el('main', {}, [
              el('div', { className: 'card' }, [
                el('h2', {}, ['Posts']),
                el('div', { className: 'card-body' }, [
                  el('ul', {}, [el('li', {}, ['First!']), el('li', {}, ['SQL rocks'])]),
                ]),
              ]),
            ]),
            el('footer', {}, ['© Ada']),
          ]),
        },
        {
          args: [{ user: { name: 'Linus' }, posts: [] }],
          expect: el('div', { className: 'page' }, [
            el('header', {}, [el('h1', {}, ['Linus'])]),
            el('main', {}, [
              el('div', { className: 'card' }, [
                el('h2', {}, ['Posts']),
                el('div', { className: 'card-body' }, [el('ul', {}, [])]),
              ]),
            ]),
            el('footer', {}, ['© Linus']),
          ]),
        },
      ],
      difficulty: 3,
      starter: code`
        // Tip: write small helpers (card, list) and compose them —
        // one giant literal works too, but notice which version you can still read.
        export function ProfilePage({ user, posts }) {
          // your code here
        }
      `,
      solution: code`
        function li(text) {
          return { type: 'li', props: {}, children: [text] };
        }

        export function ProfilePage({ user, posts }) {
          const list = { type: 'ul', props: {}, children: posts.map(li) };
          const card = {
            type: 'div',
            props: { className: 'card' },
            children: [
              { type: 'h2', props: {}, children: ['Posts'] },
              { type: 'div', props: { className: 'card-body' }, children: [list] },
            ],
          };
          return {
            type: 'div',
            props: { className: 'page' },
            children: [
              { type: 'header', props: {}, children: [{ type: 'h1', props: {}, children: [user.name] }] },
              { type: 'main', props: {}, children: [card] },
              { type: 'footer', props: {}, children: ['© ' + user.name] },
            ],
          };
        }
      `,
      hints: [
        'Build the inner pieces (the ul, the card) as named constants, then assemble the page from them.',
        'posts.map(...) produces the li array; an empty posts array just yields an empty ul.',
      ],
      explanation:
        'A whole page is nothing but values composed of values: a list built from data, nested in a card, nested in a layout. Extracting helpers (li, card) is exactly the moment a real codebase would extract components — the challenge makes you feel where the seams are. The empty-posts case costs nothing because map on [] is [].',
    }),
  ]
);
