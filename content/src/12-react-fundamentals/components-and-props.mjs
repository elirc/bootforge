import { lesson, quiz, fnEx, variants, code } from '../_lib.mjs';
import { el, ELEMENT_SPEC } from './_react.mjs';
import { outputComponentDefaults } from './outputs.mjs';

export default lesson(
  'components-and-props',
  'Components as Pure Functions of Props',
  `
## A component is a function

A React component is a function from **props** (one object argument) to an **element tree**:

\`\`\`jsx
function Badge({ label, color = 'gray' }) {
  return <span className={'badge badge-' + color}>{label}</span>;
}

// Used as <Badge label="New" color="blue" />, which compiles to:
Badge({ label: 'New', color: 'blue' })
// → { type: 'span', props: { className: 'badge badge-blue' }, children: ['New'] }
\`\`\`

Walking through it: JSX with a **capitalized** tag calls your function (lowercase tags become host elements like 'div'). The attributes are gathered into one props object. The parameter destructures it, and \`color = 'gray'\` supplies a default when the prop is missing — plain JavaScript destructuring, no React API. The return value is an ordinary element tree.

Two laws make components predictable:

1. **Props are read-only.** A component never modifies what it was given — it computes a new tree from it.
2. **Same props → same tree.** Rendering is a pure computation; anything that changes over time will enter later as *state*, not by mutating props.

In this course you write components exactly as the compiler sees them: exported functions taking a props object, returning \`{ type, props, children }\` trees.

### Common mistakes

- Lowercase component names: \`<badge />\` compiles to the host tag string \`'badge'\`, not your function.
- Defaulting with \`||\`: \`color || 'gray'\` wrongly replaces legitimate falsy values like \`0\` or \`''\`. Destructuring defaults only kick in for \`undefined\`.
- Mutating a prop (e.g. \`props.items.push(...)\`) — the caller's data just changed behind its back.
`,
  [
    quiz({
      slug: 'quiz-props-readonly',
      prompt: 'Inside a component, why must you never write `props.value = 42`?',
      options: [
        "Props are the parent's data, not the component's",
        'It throws a TypeError in every JavaScript environment',
        'Because props can only hold strings',
        'You can: each component gets its own copy of props',
      ],
      answer: 0,
      explanation:
        'A component receives a reference to data the parent owns. Rendering must be a pure read: given the same props, produce the same tree. Mutation introduces invisible side-channels that make UIs impossible to reason about — React freezes props in development precisely to catch this.',
    }),
    quiz({
      slug: 'quiz-capitalization',
      prompt: 'What is the difference between `<badge />` and `<Badge />` in JSX?',
      options: [
        "Lowercase compiles to the host tag *string* 'badge'; capitalized compiles to a call of your Badge function",
        'Only indentation style — both call your component',
        'Lowercase is faster',
        'Capitalized tags are reserved for class components; lowercase tags are how you write function components',
      ],
      answer: 0,
      explanation:
        "The case is how the compiler tells them apart. It cannot know your intent, so the convention is load-bearing: lowercase → `h('badge', …)` (a bogus HTML tag, silently wrong), capitalized → `Badge({...})`. A component that mysteriously renders as an unknown element is almost always a casing bug.",
    }),
    quiz({
      slug: 'quiz-default-destructure',
      prompt:
        'With `function Avatar({ size = 48 }) {…}`, which calls render with size 48?',
      options: [
        '`Avatar({})` and `Avatar({ size: undefined })`',
        'Also `Avatar({ size: null })` — null triggers defaults too',
        'Also `Avatar({ size: 0 })` — all falsy values trigger defaults',
        'Only `Avatar({ size: 48 })`',
      ],
      answer: 0,
      explanation:
        'Destructuring defaults are precise: they replace `undefined` and nothing else. `null` stays null, `0` stays 0 — unlike the sloppy `size || 48`, which would stomp a deliberate 0. This precision is why defaults-in-the-signature is the idiomatic React pattern.',
    }),
    quiz({
      slug: 'quiz-props-object',
      prompt: 'What does `<Price cents={1999} currency="EUR" />` pass to the Price function?',
      options: [
        'One object: `{ cents: 1999, currency: "EUR" }`',
        'Two positional arguments, in order: `Price(1999, "EUR")`',
        'A string of attributes: `"cents=1999 currency=EUR"`',
        'Two separate calls, one per prop',
      ],
      answer: 0,
      explanation:
        'All JSX attributes are gathered into a single props object — the one and only argument. That is why component signatures destructure (`function Price({ cents, currency })`) and why prop order in JSX never matters.',
    }),
    quiz({
      slug: 'quiz-purity',
      prompt: 'Why does React insist that rendering be pure (same props → same returned tree, no side effects during render)?',
      options: [
        'So React can call a component any number of times, skip it, or restart it safely',
        'Because impure functions are slower to parse',
        "So React can cache each component's first output forever and never call the same component twice",
        'To prevent components from using local variables',
      ],
      answer: 0,
      explanation:
        'React owns the render schedule: it may render a component twice in dev (StrictMode does, deliberately), skip renders, or throw a half-finished render away. All of that is safe only if rendering merely computes a value, with no observable effect beyond the return value. React does not cache a component\'s output unless you opt in (with memo); by default it calls the component again on every re-render. Effects — fetching, timers, mutation — live in handlers and effect hooks, never in the render path.',
    }),
    outputComponentDefaults,
    ...variants(
      [
        {
          slug: 'badge-default-color',
          fn: 'BadgeD',
          desc: "like Badge, but `color` defaults to `'gray'` via a destructuring default when the prop is missing. `BadgeD({ label: 'Hi' })` → className `'badge badge-gray'`.",
          cases: [
            { args: [{ label: 'Hi' }], expect: el('span', { className: 'badge badge-gray' }, ['Hi']) },
            { args: [{ label: 'Go', color: 'green' }], expect: el('span', { className: 'badge badge-green' }, ['Go']) },
          ],
          sol: code`
            export function BadgeD({ label, color = 'gray' }) {
              return { type: 'span', props: { className: 'badge badge-' + color }, children: [label] };
            }
          `,
          hint: "color = 'gray' right inside the destructuring pattern.",
          why: "The default lives in the signature, so every use of `color` below is guaranteed a value — no scattered `color || 'gray'` repairs. Callers can omit the prop; the component's contract fills the gap.",
        },
        {
          slug: 'greeting-conditional',
          fn: 'Greeting',
          desc: "takes `{ name }` and returns `<p>Hello, {name}!</p>` — but when name is missing (undefined), greets `'stranger'` instead: children `['Hello, stranger!']`. Build the text as one string child.",
          cases: [
            { args: [{ name: 'Ada' }], expect: el('p', {}, ['Hello, Ada!']) },
            { args: [{}], expect: el('p', {}, ['Hello, stranger!']) },
          ],
          sol: code`
            export function Greeting({ name = 'stranger' }) {
              return { type: 'p', props: {}, children: ['Hello, ' + name + '!'] };
            }
          `,
          hint: 'A destructuring default handles the missing prop; then it is plain string concatenation.',
          why: 'Content, like classes, is just computed data. One default keeps the render expression branch-free — simpler than an if/else building two nearly identical trees.',
        },
        {
          slug: 'user-card-nested',
          fn: 'UserCard',
          desc: "takes `{ user }` where user is `{ name, role }`, returning `<div className=\"user-card\"><strong>{user.name}</strong><em>{user.role}</em></div>`.",
          cases: [
            {
              args: [{ user: { name: 'Ada', role: 'admin' } }],
              expect: el('div', { className: 'user-card' }, [el('strong', {}, ['Ada']), el('em', {}, ['admin'])]),
            },
            {
              args: [{ user: { name: 'Linus', role: 'viewer' } }],
              expect: el('div', { className: 'user-card' }, [el('strong', {}, ['Linus']), el('em', {}, ['viewer'])]),
            },
          ],
          sol: code`
            export function UserCard({ user }) {
              return {
                type: 'div',
                props: { className: 'user-card' },
                children: [
                  { type: 'strong', props: {}, children: [user.name] },
                  { type: 'em', props: {}, children: [user.role] },
                ],
              };
            }
          `,
          hint: 'The prop is a whole object — reach into it with user.name / user.role.',
          why: 'Props can carry entire records, not just scalars. Passing `user` whole (instead of name+role separately) keeps the call site stable when UserCard later needs a third field — a real API-design tradeoff teams argue about.',
        },
        {
          slug: 'progress-bar',
          fn: 'ProgressBar',
          desc: 'takes `{ percent }` and returns `<div className="bar"><div className="bar-fill" width={clamped} /></div>` where clamped is percent limited to the 0–100 range (inner div has `props: { className: "bar-fill", width: clamped }` and no children).',
          cases: [
            { args: [{ percent: 40 }], expect: el('div', { className: 'bar' }, [el('div', { className: 'bar-fill', width: 40 }, [])]) },
            { args: [{ percent: 130 }], expect: el('div', { className: 'bar' }, [el('div', { className: 'bar-fill', width: 100 }, [])]) },
            { args: [{ percent: -10 }], expect: el('div', { className: 'bar' }, [el('div', { className: 'bar-fill', width: 0 }, [])]) },
          ],
          sol: code`
            export function ProgressBar({ percent }) {
              const clamped = Math.min(100, Math.max(0, percent));
              return {
                type: 'div',
                props: { className: 'bar' },
                children: [{ type: 'div', props: { className: 'bar-fill', width: clamped }, children: [] }],
              };
            }
          `,
          hint: 'Clamp with Math.min/Math.max before building the tree.',
          why: 'Components defend themselves: percent arrives from who-knows-where, and a 130% progress bar is a layout bug waiting to render. Validating/clamping props at the top of the function keeps the returned tree always-sane.',
        },
        {
          slug: 'dynamic-heading',
          fn: 'Heading',
          desc: "takes `{ level, text }` (level 1–6) and returns the matching heading element: `Heading({ level: 2, text: 'Hi' })` → `{ type: 'h2', props: {}, children: ['Hi'] }`.",
          cases: [
            { args: [{ level: 2, text: 'Hi' }], expect: el('h2', {}, ['Hi']) },
            { args: [{ level: 6, text: 'Fine print' }], expect: el('h6', {}, ['Fine print']) },
          ],
          sol: code`
            export function Heading({ level, text }) {
              return { type: 'h' + level, props: {}, children: [text] };
            }
          `,
          hint: "The tag is a string — build it: 'h' + level.",
          why: "Because type is just a string in the element object, computing it is trivial — 'h' + level. In JSX this requires the capitalized-variable trick (`const Tag = 'h' + level; <Tag>`), which makes perfect sense once you've seen the object underneath.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a component \`${p.fn}\` — ${p.desc}\n\n${ELEMENT_SPEC}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* props */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'challenge-member-row',
      title: 'Challenge: a component with full prop handling',
      prompt: `Export \`MemberRow\` taking \`{ member, highlight = false }\` where member is \`{ name, role = 'member', plan }\` — note the **nested default** for role (apply it when the role key is missing from member).

Return:

\`\`\`text
div className: 'row' (plus ' row-highlight' appended when highlight is true)
├─ strong → [member.name]
├─ span className 'role' → [role, upper-cased]
└─ span className 'plan plan-' + member.plan → [member.plan]
\`\`\`

Example: \`MemberRow({ member: { name: 'Ada', plan: 'pro' }, highlight: true })\` → div with className \`'row row-highlight'\`, children strong/Ada, span.role/'MEMBER', span.plan-pro/'pro'.\n\n${ELEMENT_SPEC}`,
      fn: 'MemberRow',
      cases: [
        {
          args: [{ member: { name: 'Ada', plan: 'pro' }, highlight: true }],
          expect: el('div', { className: 'row row-highlight' }, [
            el('strong', {}, ['Ada']),
            el('span', { className: 'role' }, ['MEMBER']),
            el('span', { className: 'plan plan-pro' }, ['pro']),
          ]),
        },
        {
          args: [{ member: { name: 'Grace', role: 'admin', plan: 'team' } }],
          expect: el('div', { className: 'row' }, [
            el('strong', {}, ['Grace']),
            el('span', { className: 'role' }, ['ADMIN']),
            el('span', { className: 'plan plan-team' }, ['team']),
          ]),
        },
      ],
      difficulty: 3,
      starter: 'export function MemberRow({ member, highlight = false }) {\n  // your code here\n}\n',
      solution: code`
        export function MemberRow({ member, highlight = false }) {
          const { name, role = 'member', plan } = member;
          const className = highlight ? 'row row-highlight' : 'row';
          return {
            type: 'div',
            props: { className },
            children: [
              { type: 'strong', props: {}, children: [name] },
              { type: 'span', props: { className: 'role' }, children: [role.toUpperCase()] },
              { type: 'span', props: { className: 'plan plan-' + plan }, children: [plan] },
            ],
          };
        }
      `,
      hints: [
        'Destructure twice: the props object in the signature, then member (with its role default) in the body.',
        'Compute className and the upper-cased role before the return — keep the tree literal clean.',
      ],
      explanation:
        'Everything from the lesson in one component: signature-level and nested destructuring defaults, a conditionally extended className, derived display values (upper-cased role), and a computed class from data (plan). The compute-then-declare shape keeps it readable: three lines of preparation, then one tree that mirrors the rendered structure.',
    }),
  ]
);
