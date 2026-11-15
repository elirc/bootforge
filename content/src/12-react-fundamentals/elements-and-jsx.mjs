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
        "A function call that returns a plain object describing the h1",
        'An HTML string that gets pasted into the page',
        'A live DOM node created immediately',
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
        'JSX compiles to one function call, so it needs one parent or a fragment',
        'Because browsers only allow one h1 per page, so a second root would be dropped',
        'Because p tags cannot follow h1 tags',
        'You can — JSX merges them automatically',
      ],
      answer: 0,
      explanation:
        'A function returns one value; `return x y` is not JavaScript. Wrapping in a parent — `<div>…</div>` or the empty fragment `<>…</>` — makes it a single tree with two children, which is one value again.',
    }),
    quiz({
      slug: 'quiz-classname',
      prompt: 'In JSX you write `className="card"` instead of `class="card"`. Why?',
      options: [
        '`class` is a reserved word in JavaScript, so JSX uses className',
        'React renames it to avoid CSS conflicts',
        'class only works on divs',
        'It is purely stylistic; both spellings work identically in every React version',
      ],
      answer: 0,
      explanation:
        "JSX attributes become keys of the props object — `{ className: 'card' }` — and `class` is reserved in JS. Same story for `htmlFor` (for). In this course's trees you will see exactly those props objects, no translation layer hiding them.",
    }),
    quiz({
      slug: 'quiz-curly-braces',
      prompt: 'In JSX, what is the difference between `<p>count</p>` and `<p>{count}</p>`?',
      options: [
        "The first shows the text 'count'; the braces embed the variable's value",
        'No difference — JSX resolves variable names automatically, with or without braces',
        'The second is invalid syntax',
        'The first is faster but otherwise identical',
      ],
      answer: 0,
      explanation:
        'Braces are the escape hatch from markup back to JavaScript: any expression — a variable, `count + 1`, a ternary, a .map() — can sit inside. Without braces, text is text. In our object model, `{count}` just means the number appears in the children array.',
    }),
    quiz({
      slug: 'quiz-self-closing',
      prompt: 'JSX requires `<img src={url} />` — with the slash. Why does plain HTML\'s `<img src="...">` not parse in JSX?',
      options: [
        'JSX is stricter than HTML: every element must be closed',
        'Images are special-cased for performance',
        'The slash tells React to cache the image',
        'It does parse — the closing slash is optional in JSX, exactly as it is in HTML',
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
          slug: 'make-heading',
          fn: 'makeHeading',
          desc: "takes text and returns an `h1` element with empty props and the text as its only child: `makeHeading('Welcome')` → `{ type: 'h1', props: {}, children: ['Welcome'] }`.",
          cases: [
            { args: ['Welcome'], expect: el('h1', {}, ['Welcome']) },
            { args: ['Dashboard'], expect: el('h1', {}, ['Dashboard']) },
          ],
          sol: "export function makeHeading(text) {\n  return { type: 'h1', props: {}, children: [text] };\n}",
          d: 1,
          hint: 'Return the object literal directly — type, props, children.',
          why: 'The simplest possible element: a tag and one text child. Writing the object by hand once makes `<h1>{text}</h1>` forever transparent — it is exactly this value.',
        },
        {
          slug: 'make-link',
          fn: 'makeLink',
          desc: "takes `href` and `text`, returning an `a` element whose props carry the href: `makeLink('/docs', 'Docs')` → `{ type: 'a', props: { href: '/docs' }, children: ['Docs'] }`.",
          cases: [
            { args: ['/docs', 'Docs'], expect: el('a', { href: '/docs' }, ['Docs']) },
            { args: ['https://example.com', 'Site'], expect: el('a', { href: 'https://example.com' }, ['Site']) },
          ],
          sol: "export function makeLink(href, text) {\n  return { type: 'a', props: { href }, children: [text] };\n}",
          d: 1,
          hint: 'The href goes in props; the label is a child.',
          why: 'Attributes vs content, as data: configuration of the tag itself (href) lives in props; what appears *inside* the tag lives in children. `<a href={href}>{text}</a>` is this object.',
        },
        {
          slug: 'make-image',
          fn: 'makeImage',
          desc: "takes `src` and `alt`, returning an `img` element with both in props and **no children** (void elements have an empty children array): `makeImage('/cat.png', 'A cat')` → `{ type: 'img', props: { src: '/cat.png', alt: 'A cat' }, children: [] }`.",
          cases: [
            { args: ['/cat.png', 'A cat'], expect: el('img', { src: '/cat.png', alt: 'A cat' }, []) },
            { args: ['/logo.svg', 'Logo'], expect: el('img', { src: '/logo.svg', alt: 'Logo' }, []) },
          ],
          sol: "export function makeImage(src, alt) {\n  return { type: 'img', props: { src, alt }, children: [] };\n}",
          d: 1,
          hint: 'Two props, empty children array.',
          why: 'Void tags like img and input carry everything in props and never have children — in JSX they are self-closing (`<img src={src} alt={alt} />`). The empty array keeps the element shape uniform so code walking trees never special-cases them.',
        },
        {
          slug: 'make-badge',
          fn: 'makeBadge',
          desc: "takes a label and returns a `span` with `className: 'badge'` and the label as child.",
          cases: [
            { args: ['New'], expect: el('span', { className: 'badge' }, ['New']) },
            { args: ['Beta'], expect: el('span', { className: 'badge' }, ['Beta']) },
            { args: ["Grace"], expect: {"type":"span","props":{"className":"badge"},"children":["Grace"]}, label: 'another input' },
          ],
          sol: "export function makeBadge(label) {\n  return { type: 'span', props: { className: 'badge' }, children: [label] };\n}",
          d: 2,
          hint: "className (not class) is the prop name.",
          hint2: "return { type: 'span', props: { className: 'badge' }, children: [text] };",
          why: "A fixed className plus dynamic content is the bread-and-butter styled element — `<span className=\"badge\">{label}</span>`. The prop is literally named className in the object, which is why JSX had to rename it.",
        },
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
            { args: ["Barbara","Linus"], expect: {"type":"div","props":{"className":"card"},"children":[{"type":"h2","props":{},"children":["Barbara"]},{"type":"p","props":{},"children":["Linus"]}]}, label: 'another input' },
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
          hint2: "{ type: 'div', props: { className: 'card' }, children: [{ type: 'h2', props: {}, children: [title] }, { type: 'p', props: {}, children: [body] }] }",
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
            { args: ["email","Email address2"], expect: {"type":"div","props":{},"children":[{"type":"label","props":{"htmlFor":"email"},"children":["Email address2"]},{"type":"input","props":{"id":"email"},"children":[]}]}, label: 'another input' },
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
          hint2: "The label gets props { htmlFor: id } and the input gets props { id }; the input has no children.",
          why: '`for` is also a JavaScript keyword, so JSX renames it htmlFor — the second and last of the famous renames. The same id appearing in two props is what links label and input for accessibility.',
        },
        {
          slug: 'make-button',
          fn: 'makeButton',
          desc: 'takes `label` and a boolean `disabled`, returning a button element with props `{ disabled }` and the label as its child.',
          cases: [
            { args: ['Save', false], expect: el('button', { disabled: false }, ['Save']) },
            { args: ['Save', true], expect: el('button', { disabled: true }, ['Save']) },
            { args: ["Ken",true], expect: {"type":"button","props":{"disabled":true},"children":["Ken"]}, label: 'another input' },
          ],
          sol: "export function makeButton(label, disabled) {\n  return { type: 'button', props: { disabled }, children: [label] };\n}",
          d: 2,
          hint: 'Booleans are ordinary prop values.',
          hint2: "return { type: 'button', props: { disabled }, children: [label] };",
          why: 'Props carry any JavaScript value — booleans here, later functions (onClick) and objects. `<button disabled={disabled}>{label}</button>`: the brace syntax exists precisely so non-string values can flow into props.',
        },
        {
          slug: 'classed-element',
          fn: 'classed',
          desc: "a generic helper taking `type`, `className`, and `text`, returning that element with the class and single text child: `classed('p', 'hint', 'Try again')` → `{ type: 'p', props: { className: 'hint' }, children: ['Try again'] }`.",
          cases: [
            { args: ['p', 'hint', 'Try again'], expect: el('p', { className: 'hint' }, ['Try again']) },
            { args: ['span', 'tag', 'js'], expect: el('span', { className: 'tag' }, ['js']) },
            { args: ['h3', 'subtle', 'Note'], expect: el('h3', { className: 'subtle' }, ['Note']) },
          ],
          sol: "export function classed(type, className, text) {\n  return { type, props: { className }, children: [text] };\n}",
          d: 2,
          hint: 'All three parts are parameters — nothing is hard-coded.',
          hint2: "return { type, props: { className }, children: [text] };",
          why: 'Even the tag name is just data, so helpers can be generic over it. This is why React components can render dynamic tags: `{ type }` works the same whether type came from a literal or a variable.',
        },
        {
          slug: 'make-pair-list',
          fn: 'makePairList',
          desc: 'takes two strings and returns a `ul` containing two `li` elements, one per string: `makePairList("a", "b")` → ul with children `[li>["a"], li>["b"]]`.',
          cases: [
            { args: ['a', 'b'], expect: el('ul', {}, [el('li', {}, ['a']), el('li', {}, ['b'])]) },
            { args: ['yes', 'no'], expect: el('ul', {}, [el('li', {}, ['yes']), el('li', {}, ['no'])]) },
          ],
          sol: code`
            export function makePairList(first, second) {
              return {
                type: 'ul',
                props: {},
                children: [
                  { type: 'li', props: {}, children: [first] },
                  { type: 'li', props: {}, children: [second] },
                ],
              };
            }
          `,
          d: 2,
          hint: 'A ul whose children array holds two li elements.',
          why: 'Lists are just parents with repeated child shapes. Building two by hand makes the upcoming .map() version (the lists lesson) feel like the obvious shortcut it is.',
        },
        {
          slug: 'compile-nav',
          fn: 'compiledNav',
          desc: `takes no arguments and returns exactly the tree this JSX compiles to:

\`\`\`jsx
<nav className="main">
  <a href="/">Home</a>
  <a href="/about">About</a>
</nav>
\`\`\`

Build the tree inside the function, so every call returns a new object.`,
          cases: [
            {
              args: [],
              expect: el('nav', { className: 'main' }, [
                el('a', { href: '/' }, ['Home']),
                el('a', { href: '/about' }, ['About']),
              ]),
            },
          ],
          sol: code`
            export function compiledNav() {
              return {
                type: 'nav',
                props: { className: 'main' },
                children: [
                  { type: 'a', props: { href: '/' }, children: ['Home'] },
                  { type: 'a', props: { href: '/about' }, children: ['About'] },
                ],
              };
            }
          `,
          extraTests: [
            { name: 'returns a fresh tree on every call', code: "const a = mod.compiledNav(); const b = mod.compiledNav(); assert.notStrictEqual(a, b, 'build the tree inside the function'); a.children.push('extra'); assert.equal(mod.compiledNav().children.length, 2);" },
            { name: 'two anchors, in order, with their hrefs', code: "const t = mod.compiledNav(); assert.deepStrictEqual(t.children.map((c) => [c.type, c.props.href, c.children[0]]), [['a', '/', 'Home'], ['a', '/about', 'About']]);" },
          ],
          d: 2,
          hint: 'Translate tag by tag: attributes → props, nesting → children, text → string children.',
          hint2: "Return a new object literal each call: nav with props { className: 'main' } and two a elements with href props.",
          why: 'Hand-compiling JSX is the fastest way to internalize it: nav wraps two anchors, each attribute lands in props, each text node is a string in children. When JSX errors confuse you later, mentally compiling to this form usually dissolves the confusion.',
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
            { args: [{"name":"Grace","avatarUrl":"/ada.png2"}], expect: {"type":"div","props":{"className":"profile"},"children":[{"type":"img","props":{"src":"/ada.png2","alt":"Grace"},"children":[]},{"type":"span","props":{},"children":["Grace"]}]}, label: 'another input' },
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
          nudge: "Write the JSX tree first in your head: which tag is the root, and which values sit in props versus children?",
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
            { args: ["Grace",125], expect: {"type":"p","props":{},"children":["Grace"," has ",{"type":"strong","props":{},"children":[125]}," points"]}, label: 'another input' },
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
          hint2: "The children array mixes values and strings in reading order: [count, ' has ', strongElement, ' points'].",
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
            { args: [7], expect: {"type":"p","props":{"className":"positive"},"children":[14]}, label: 'another input' },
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
          hint2: "Compute the class with a ternary and the child with the arithmetic, then put both results in the object.",
          why: 'Braces accept any expression, and the expression runs when the element is created: the ternary picks the class, the arithmetic computes the child. Numbers are legal children (React renders them as text) — only the tree cares that it is a value, not what kind.',
        },
      ],
      (p) => {
        const ex = fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}\n\n${ELEMENT_SPEC}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        });
        // wave 17: a zero-argument drill has only one input, so it gets property tests instead of more cases
        if (p.extraTests) ex.tests.push(...p.extraTests);
        return ex;
      }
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
