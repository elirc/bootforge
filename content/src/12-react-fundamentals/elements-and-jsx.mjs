import { lesson, quiz, fnEx, variants, code } from '../_lib.mjs';
import { el, ELEMENT_SPEC } from './_react.mjs';
import { outputElementTree } from './outputs.mjs';

export default lesson(
  'elements-and-jsx',
  'Elements and What JSX Compiles To',
  `
## The UI is just data

React's big idea: your UI is **a value** — a tree of plain objects describing what should be on screen — and components are functions that return that value. JSX is only syntax sugar for building the tree:

\`\`\`jsx
// What you write:
<div className="row">
  <h1>Hello</h1>
</div>

// What it compiles to (conceptually):
h('div', { className: 'row' },
  h('h1', {}, 'Hello')
)
\`\`\`

Each \`h\` call (React calls it \`React.createElement\` / the JSX runtime) returns a plain object. In this course we work with that object directly, no React needed:

${ELEMENT_SPEC}

So the \`<div>\` above is:

\`\`\`js
{ type: 'div', props: { className: 'row' },
  children: [ { type: 'h1', props: {}, children: ['Hello'] } ] }
\`\`\`

JSX rules worth knowing before you ever install React: an expression must return **one** root element (hence wrapper divs and fragments); attributes are camelCase JavaScript props — \`className\` not \`class\`, \`onClick\` not \`onclick\`; and \`{ }\` switches from markup back into JavaScript, so \`<p>{count + 1}</p>\` embeds a computed child.

### Common mistakes

- Thinking JSX is HTML. It is function calls in costume — which is why \`class\` (a JS keyword) became \`className\`.
- Returning two sibling elements from a component. Two roots = two return values = impossible for one function call.
- Quoting expressions: \`<img src="{url}"/>\` passes the literal string \`"{url}"\`; \`src={url}\` passes the variable.
`,
  [
    quiz({
      slug: 'quiz-jsx-compiles',
      prompt: 'What does JSX like `<h1 className="big">Hi</h1>` actually become after compilation?',
      options: [
        "A function call returning a plain object, roughly h('h1', { className: 'big' }, 'Hi')",
        `An HTML string, '<h1 class="big">Hi</h1>', set with innerHTML`,
        "A live DOM node, created right away with document.createElement('h1')",
        'Nothing — browsers execute JSX natively',
      ],
      answer: 0,
      explanation:
        'JSX is compiled (by Babel/TypeScript/etc.) into nested function calls that return element objects — descriptions, not DOM. React later *reconciles* those descriptions against the real DOM. That is why this course can teach React thinking with plain objects and no browser.',
    }),
    quiz({
      slug: 'quiz-one-root',
      prompt:
        'Why can\'t a component return `<h1>Title</h1><p>Body</p>` (two top-level elements)?',
      options: [
        'A component returns one value; wrap both in one parent or a fragment',
        'React keeps one DOM node per component, so a second top-level tag has nowhere to go',
        'HTML forbids a p element directly after an h1, and React enforces HTML nesting rules',
        'You can — JSX merges them automatically',
      ],
      answer: 0,
      explanation:
        'JSX compiles to a function call, and a function returns one value; two roots would be two expressions, and `return x y` is not JavaScript. Wrapping in a parent — `<div>…</div>` or the empty fragment `<>…</>` — makes it a single tree with two children, which is one value again.',
    }),
    quiz({
      slug: 'quiz-classname',
      prompt: 'In JSX you write `className="card"` instead of `class="card"`. Why?',
      options: [
        '`class` is a reserved JavaScript keyword, so JSX uses the DOM property name className',
        'React renames class to className so its styles do not collide with global CSS class rules',
        'JSX copies HTML attribute names exactly, and the HTML attribute itself is spelled className',
        'It is purely stylistic; both work identically',
      ],
      answer: 0,
      explanation:
        "JSX attributes become keys of the props object — `{ className: 'card' }` — and `class` is reserved in JS. Same story for `htmlFor` (for). In this course's trees you will see exactly those props objects, no translation layer hiding them.",
    }),
    quiz({
      slug: 'quiz-curly-braces',
      prompt: 'In JSX, what is the difference between `<p>count</p>` and `<p>{count}</p>`?',
      options: [
        "The first shows the text 'count'; the second shows the value of the variable count",
        'No difference — JSX resolves names automatically',
        'The second is invalid syntax',
        'The first reads a prop named count; the braces in the second read a local variable instead',
      ],
      answer: 0,
      explanation:
        'Braces are the escape hatch from markup back to JavaScript: any expression — a variable, `count + 1`, a ternary, a .map() — can sit inside. Without braces, text is text. In our object model, `{count}` just means the number appears in the children array.',
    }),
    quiz({
      slug: 'quiz-self-closing',
      prompt: 'JSX requires `<img src={url} />` — with the slash. Why does plain HTML\'s `<img src="...">` not parse in JSX?',
      options: [
        'JSX requires every tag to be closed',
        'Images are special-cased for performance',
        'The slash tells React to cache the image',
        'It does parse: the slash is optional in JSX, and Babel adds it for void elements like img',
      ],
      answer: 0,
      explanation:
        'HTML parsers apply forgiving void-element rules; JSX is a syntax for nested function calls and needs unambiguous boundaries, so every tag either wraps children or self-closes. In the object model a self-closed element is simply one with an empty children array.',
    }),
    fnEx({
      slug: 'implement-h',
      title: 'Implement h()',
      prompt: `Export the element factory itself: \`h(type, props, ...children)\` returning \`{ type, props, children }\` where a \`null\` or \`undefined\` props becomes \`{}\` and the rest arguments become the children array (empty when none are passed).\n\n${ELEMENT_SPEC}`,
      fn: 'h',
      cases: [
        { args: ['div', { id: 'a' }, 'hi'], expect: { type: 'div', props: { id: 'a' }, children: ['hi'] } },
        { args: ['br', null], expect: { type: 'br', props: {}, children: [] } },
        {
          args: ['p', {}, 'a', 'b'],
          expect: { type: 'p', props: {}, children: ['a', 'b'] },
        },
      ],
      difficulty: 2,
      starter: 'export function h(type, props, ...children) {\n  // your code here\n}\n',
      solution: code`
        export function h(type, props, ...children) {
          return { type, props: props ?? {}, children };
        }
      `,
      hints: [
        'Rest parameters (...children) already collect the extra arguments into an array.',
        'props ?? {} normalizes null/undefined to an empty object.',
      ],
      explanation:
        'This one function IS the JSX runtime, minus details: tag, normalized props, collected children. Every `<div>...</div>` you will ever write funnels through something shaped exactly like this — demystifying it now makes the rest of React mechanics, not magic.',
    }),
    outputElementTree,
    ...variants(
      [
        {
          slug: 'make-card',
          fn: 'makeCard',
          desc: "takes `title` and `body`, returning `<div className=\"card\"><h2>{title}</h2><p>{body}</p></div>` as a tree: a div with className 'card' whose children are an h2 (title as child) and a p (body as child).",
          cases: [
            {
              args: ['Hello', 'World'],
              expect: el('div', { className: 'card' }, [el('h2', {}, ['Hello']), el('p', {}, ['World'])]),
            },
            {
              args: ['A', 'B'],
              expect: el('div', { className: 'card' }, [el('h2', {}, ['A']), el('p', {}, ['B'])]),
            },
          ],
          sol: code`
            export function makeCard(title, body) {
              return {
                type: 'div',
                props: { className: 'card' },
                children: [
                  { type: 'h2', props: {}, children: [title] },
                  { type: 'p', props: {}, children: [body] },
                ],
              };
            }
          `,
          d: 2,
          hint: 'The children array holds two element objects, in order.',
          why: 'Nesting is just children containing more elements — the tree in "element tree". Sibling order in the array is render order on screen; the object nests exactly as deep as the JSX indents.',
        },
        {
          slug: 'make-labeled-input',
          fn: 'makeLabeledInput',
          desc: "takes `id` and `label`, returning a div containing `<label htmlFor={id}>{label}</label>` and `<input id={id} />`: the label element has props `{ htmlFor: id }`, the input has props `{ id }` and no children.",
          cases: [
            {
              args: ['email', 'Email address'],
              expect: el('div', {}, [el('label', { htmlFor: 'email' }, ['Email address']), el('input', { id: 'email' }, [])]),
            },
            {
              args: ['pw', 'Password'],
              expect: el('div', {}, [el('label', { htmlFor: 'pw' }, ['Password']), el('input', { id: 'pw' }, [])]),
            },
          ],
          sol: code`
            export function makeLabeledInput(id, label) {
              return {
                type: 'div',
                props: {},
                children: [
                  { type: 'label', props: { htmlFor: id }, children: [label] },
                  { type: 'input', props: { id }, children: [] },
                ],
              };
            }
          `,
          d: 2,
          hint: 'htmlFor is the JSX spelling of the for attribute — same reason as className.',
          why: '`for` is also a JavaScript keyword, so JSX renames it htmlFor — the second and last of the famous renames. The same id appearing in two props is what links label and input for accessibility.',
        },
        {
          slug: 'compile-profile',
          fn: 'compiledProfile',
          desc: `takes a \`user\` object \`{ name, avatarUrl }\` and returns the tree this JSX compiles to (braces embed the values):

\`\`\`jsx
<div className="profile">
  <img src={user.avatarUrl} alt={user.name} />
  <span>{user.name}</span>
</div>
\`\`\``,
          cases: [
            {
              args: [{ name: 'Ada', avatarUrl: '/ada.png' }],
              expect: el('div', { className: 'profile' }, [
                el('img', { src: '/ada.png', alt: 'Ada' }, []),
                el('span', {}, ['Ada']),
              ]),
            },
            {
              args: [{ name: 'Linus', avatarUrl: '/l.png' }],
              expect: el('div', { className: 'profile' }, [
                el('img', { src: '/l.png', alt: 'Linus' }, []),
                el('span', {}, ['Linus']),
              ]),
            },
          ],
          sol: code`
            export function compiledProfile(user) {
              return {
                type: 'div',
                props: { className: 'profile' },
                children: [
                  { type: 'img', props: { src: user.avatarUrl, alt: user.name }, children: [] },
                  { type: 'span', props: {}, children: [user.name] },
                ],
              };
            }
          `,
          d: 2,
          hint: 'The {braced} JSX values are just the object properties, placed into props or children.',
          why: 'Dynamic JSX compiles to the same shape with variables in the slots: `src={user.avatarUrl}` is nothing more than `props: { src: user.avatarUrl }`. Data flows into the tree at construction time — no binding magic.',
        },
        {
          slug: 'compile-mixed-children',
          fn: 'compiledStatus',
          desc: `takes a string \`name\` and a number \`count\`, returning the tree for JSX with text and elements interleaved as children:

\`\`\`jsx
<p>{name} has <strong>{count}</strong> points</p>
\`\`\`

(children: the name string, the string \`' has '\`, the strong element with the number child, and the string \`' points'\` — four children.)`,
          cases: [
            {
              args: ['Ada', 120],
              expect: el('p', {}, ['Ada', ' has ', el('strong', {}, [120]), ' points']),
            },
            {
              args: ['Linus', 0],
              expect: el('p', {}, ['Linus', ' has ', el('strong', {}, [0]), ' points']),
            },
          ],
          sol: code`
            export function compiledStatus(name, count) {
              return {
                type: 'p',
                props: {},
                children: [name, ' has ', { type: 'strong', props: {}, children: [count] }, ' points'],
              };
            }
          `,
          d: 2,
          hint: 'Children interleave freely: string, string, element, string.',
          why: 'Mixed text-and-element children are everyday JSX, and the compiled form shows there is nothing special about them: strings and elements sit side by side in one array, in document order — including the leading/trailing spaces inside the literal text chunks.',
        },
        {
          slug: 'compile-computed',
          fn: 'compiledCounter',
          desc: `takes a number \`count\` and returns the tree for:

\`\`\`jsx
<p className={count > 0 ? 'positive' : 'zero'}>{count * 2}</p>
\`\`\`

(the doubled count is a **number** child, not a string).`,
          cases: [
            { args: [3], expect: el('p', { className: 'positive' }, [6]) },
            { args: [0], expect: el('p', { className: 'zero' }, [0]) },
            { args: [1], expect: el('p', { className: 'positive' }, [2]) },
          ],
          sol: code`
            export function compiledCounter(count) {
              return {
                type: 'p',
                props: { className: count > 0 ? 'positive' : 'zero' },
                children: [count * 2],
              };
            }
          `,
          d: 2,
          hint: 'Both braced expressions evaluate BEFORE the element is built — props and children just hold the results.',
          why: 'Braces accept any expression, and the expression runs when the element is created: the ternary picks the class, the arithmetic computes the child. Numbers are legal children (React renders them as text) — only the tree cares that it is a value, not what kind.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}\n\n${ELEMENT_SPEC}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'challenge-h-flat',
      title: 'Challenge: the real h()',
      prompt: `JSX children can be nested arrays (from \`.map()\`) and conditional leftovers (\`null\`, \`undefined\`, \`false\`, \`true\`). Export \`hFlat(type, props, ...children)\` like \`h\`, but it also:

1. flattens nested child arrays to any depth, and
2. removes every \`null\`, \`undefined\`, \`true\`, and \`false\` child (that is how React makes \`{cond && <X/>}\` render nothing)
3. keeps everything else — including \`0\` and \`''\`!

Example: \`hFlat('ul', {}, [a, [b]], false, null, c)\` → children \`[a, b, c]\`.\n\n${ELEMENT_SPEC}`,
      fn: 'hFlat',
      cases: [
        {
          args: ['ul', {}, ['x', ['y']], false, null, 'z'],
          expect: { type: 'ul', props: {}, children: ['x', 'y', 'z'] },
        },
        {
          args: ['p', null, true, undefined],
          expect: { type: 'p', props: {}, children: [] },
        },
        {
          args: ['span', {}, 0, '', 'ok'],
          expect: { type: 'span', props: {}, children: [0, '', 'ok'] },
        },
      ],
      difficulty: 3,
      starter: 'export function hFlat(type, props, ...children) {\n  // your code here\n}\n',
      solution: code`
        export function hFlat(type, props, ...children) {
          const flat = children
            .flat(Infinity)
            .filter((c) => c !== null && c !== undefined && c !== true && c !== false);
          return { type, props: props ?? {}, children: flat };
        }
      `,
      hints: [
        'Array.prototype.flat(Infinity) handles arbitrarily nested arrays.',
        'Filter by explicit comparison to the four banned values — a truthiness filter would wrongly drop 0 and "".',
      ],
      explanation:
        'This is the behavior that makes everyday JSX idioms work: `.map()` can drop an array into children (flattened), and `{cond && <X/>}` can leave behind `false` (removed). The explicit four-value filter instead of `filter(Boolean)` is the subtle part — React renders `0` and empty strings, a fact that becomes a famous gotcha in the conditional-rendering lesson.',
    }),
  ]
);
