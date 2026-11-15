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
        'Props belong to the caller; mutating them changes the parent\'s data',
        'It throws a TypeError in all JavaScript environments',
        'Because props can only hold strings',
        'You can — React copies props defensively on every render',
      ],
      answer: 0,
      explanation:
        'A component receives a reference to data the parent owns. Rendering must be a pure read: given the same props, produce the same tree. Mutation introduces invisible side-channels that make UIs impossible to reason about — React freezes props in development precisely to catch this.',
    }),
    quiz({
      slug: 'quiz-capitalization',
      prompt: 'What is the difference between `<badge />` and `<Badge />` in JSX?',
      options: [
        "Lowercase becomes the tag string 'badge'; capitalized calls your Badge",
        'Only indentation style — both forms call your component function in the same way',
        'Lowercase is faster',
        'Capitalized tags are only for class components',
      ],
      answer: 0,
      explanation:
        "The compiler cannot know your intent, so the convention is load-bearing: lowercase → `h('badge', …)` (a bogus HTML tag, silently wrong), capitalized → `Badge({...})`. A component that mysteriously renders as an unknown element is almost always a casing bug.",
    }),
    quiz({
      slug: 'quiz-default-destructure',
      prompt:
        'With `function Avatar({ size = 48 }) {…}`, which calls render with size 48?',
      options: [
        '`Avatar({})` and `Avatar({ size: undefined })`: only undefined',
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
        'Two positional arguments: `Price(1999, "EUR")`',
        'A string: `"cents=1999 currency=EUR"`',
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
        'So React can call them any number of times, or skip them, safely',
        'Because impure functions are slower to parse',
        'Purity is only a style convention with no runtime consequence',
        'To prevent components from using local variables',
      ],
      answer: 0,
      explanation:
        'React owns the render schedule: it may render a component twice in dev (StrictMode does, deliberately), skip renders, or throw a half-finished render away. All of that is safe only if rendering merely computes a value. Effects — fetching, timers, mutation — live in handlers and effect hooks, never in the render path.',
    }),
    outputComponentDefaults,
    ...variants(
      [
        {
          slug: 'badge-component',
          fn: 'Badge',
          desc: "a component taking `{ label, color }` and returning a span with `className: 'badge badge-' + color` and the label as child. `Badge({ label: 'New', color: 'blue' })` → `{ type: 'span', props: { className: 'badge badge-blue' }, children: ['New'] }`.",
          cases: [
            { args: [{ label: 'New', color: 'blue' }], expect: el('span', { className: 'badge badge-blue' }, ['New']) },
            { args: [{ label: 'Sale', color: 'red' }], expect: el('span', { className: 'badge badge-red' }, ['Sale']) },
          ],
          sol: code`
            export function Badge({ label, color }) {
              return { type: 'span', props: { className: 'badge badge-' + color }, children: [label] };
            }
          `,
          hint: 'Destructure the single props object in the parameter list.',
          why: 'The canonical component: one props object in, one element out, with a prop participating in a computed className. The destructured signature doubles as documentation of what the component accepts.',
        },
        {
          slug: 'badge-default-color',
          fn: 'BadgeD',
          desc: "like Badge, but `color` defaults to `'gray'` via a destructuring default when the prop is missing. `BadgeD({ label: 'Hi' })` → className `'badge badge-gray'`.",
          cases: [
            { args: [{ label: 'Hi' }], expect: el('span', { className: 'badge badge-gray' }, ['Hi']) },
            { args: [{ label: 'Go', color: 'green' }], expect: el('span', { className: 'badge badge-green' }, ['Go']) },
            { args: [{"label":"Ken"}], expect: {"type":"span","props":{"className":"badge badge-gray"},"children":["Ken"]}, label: 'another input' },
          ],
          sol: code`
            export function BadgeD({ label, color = 'gray' }) {
              return { type: 'span', props: { className: 'badge badge-' + color }, children: [label] };
            }
          `,
          hint: "color = 'gray' right inside the destructuring pattern.",
          hint2: "function BadgeD({ label, color = 'gray' }) { return { type: 'span', props: { className: 'badge badge-' + color }, children: [label] }; }",
          why: "The default lives in the signature, so every use of `color` below is guaranteed a value — no scattered `color || 'gray'` repairs. Callers can omit the prop; the component's contract fills the gap.",
        },
        {
          slug: 'greeting-conditional',
          fn: 'Greeting',
          desc: "takes `{ name }` and returns `<p>Hello, {name}!</p>` — but when name is missing (undefined), greets `'stranger'` instead: children `['Hello, stranger!']`. Build the text as one string child.",
          cases: [
            { args: [{ name: 'Ada' }], expect: el('p', {}, ['Hello, Ada!']) },
            { args: [{}], expect: el('p', {}, ['Hello, stranger!']) },
            { args: [{"name":"Grace"}], expect: {"type":"p","props":{},"children":["Hello, Grace!"]}, label: 'another input' },
          ],
          sol: code`
            export function Greeting({ name = 'stranger' }) {
              return { type: 'p', props: {}, children: ['Hello, ' + name + '!'] };
            }
          `,
          hint: 'A destructuring default handles the missing prop; then it is plain string concatenation.',
          hint2: "function Greeting({ name = 'stranger' }) { return { type: 'p', props: {}, children: ['Hello, ' + name + '!'] }; }",
          why: 'Content, like classes, is just computed data. One default keeps the render expression branch-free — simpler than an if/else building two nearly identical trees.',
        },
        {
          slug: 'avatar-size',
          fn: 'Avatar',
          desc: 'takes `{ src, size = 48 }` and returns an img with props `{ src, width: size, height: size }` and no children.',
          cases: [
            { args: [{ src: '/a.png' }], expect: el('img', { src: '/a.png', width: 48, height: 48 }, []) },
            { args: [{ src: '/b.png', size: 96 }], expect: el('img', { src: '/b.png', width: 96, height: 96 }, []) },
            { args: [{"src":"/a.png b"}], expect: {"type":"img","props":{"src":"/a.png b","width":48,"height":48},"children":[]}, label: 'another input' },
          ],
          sol: code`
            export function Avatar({ src, size = 48 }) {
              return { type: 'img', props: { src, width: size, height: size }, children: [] };
            }
          `,
          hint: 'One prop fans out into two attributes — width and height both take size.',
          hint2: "Destructure { src, size = 48 } and use size for both width and height.",
          why: 'Components routinely reshape their props: the caller thinks in one concept (size), the element needs two attributes. That translation layer is a core job of components — the caller never learns what the markup required.',
        },
        {
          slug: 'price-tag',
          fn: 'PriceTag',
          desc: "takes `{ cents }` and returns `<span className=\"price\">` with the formatted dollar string as its child — `(cents / 100).toFixed(2)` prefixed with `'$'`. `PriceTag({ cents: 1999 })` → children `['$19.99']`.",
          cases: [
            { args: [{ cents: 1999 }], expect: el('span', { className: 'price' }, ['$19.99']) },
            { args: [{ cents: 5 }], expect: el('span', { className: 'price' }, ['$0.05']) },
            { args: [{"cents":2003}], expect: {"type":"span","props":{"className":"price"},"children":["$20.03"]}, label: 'another input' },
          ],
          sol: code`
            export function PriceTag({ cents }) {
              return { type: 'span', props: { className: 'price' }, children: ['$' + (cents / 100).toFixed(2)] };
            }
          `,
          hint: 'Store integer cents, format at the edge — the money rule applies to UIs too.',
          hint2: "'$' + (cents / 100).toFixed(2) gives the display text.",
          why: 'The component is the "display edge" where integer cents finally become a string. Data stays exact right up until the moment it turns into pixels — the same discipline as in the SQL and JS courses, now in the view layer.',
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
            { args: [{"user":{"name":"Grace","role":"admin"}}], expect: {"type":"div","props":{"className":"user-card"},"children":[{"type":"strong","props":{},"children":["Grace"]},{"type":"em","props":{},"children":["admin"]}]}, label: 'another input' },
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
          hint2: "function UserCard({ user }) { children: [strong with user.name, em with user.role] }",
          why: 'Props can carry entire records, not just scalars. Passing `user` whole (instead of name+role separately) keeps the call site stable when UserCard later needs a third field — a real API-design tradeoff teams argue about.',
        },
        {
          slug: 'link-button',
          fn: 'LinkButton',
          desc: "takes `{ href, label, external = false }` and returns an `a` with className 'btn'. When external is true, props additionally include `target: '_blank'` and `rel: 'noreferrer'` (exactly these keys; omit both entirely when false).",
          cases: [
            { args: [{ href: '/in', label: 'Go' }], expect: el('a', { className: 'btn', href: '/in' }, ['Go']) },
            {
              args: [{ href: 'https://x.y', label: 'Out', external: true }],
              expect: el('a', { className: 'btn', href: 'https://x.y', target: '_blank', rel: 'noreferrer' }, ['Out']),
            },
            { args: [{"href":"/in b","label":"Ken"}], expect: {"type":"a","props":{"className":"btn","href":"/in b"},"children":["Ken"]}, label: 'another input' },
          ],
          sol: code`
            export function LinkButton({ href, label, external = false }) {
              const props = { className: 'btn', href };
              if (external) {
                props.target = '_blank';
                props.rel = 'noreferrer';
              }
              return { type: 'a', props, children: [label] };
            }
          `,
          nudge: "The href always goes in props; the extra props appear only when the prompt's condition holds.",
          hint: 'Build the props object first, conditionally add keys, then return the element.',
          why: 'Conditionally *present* props (not just conditional values) are built by assembling the props object in steps — the object spread equivalent is `{ ...base, ...(external ? extras : {}) }`. Omitting versus setting-to-undefined matters when trees are compared.',
        },
        {
          slug: 'stat-component',
          fn: 'Stat',
          desc: "takes `{ label, value }` and returns `<div className=\"stat\"><span className=\"stat-value\">{value}</span><span className=\"stat-label\">{label}</span></div>` (value may be a number child).",
          cases: [
            {
              args: [{ label: 'Users', value: 42 }],
              expect: el('div', { className: 'stat' }, [
                el('span', { className: 'stat-value' }, [42]),
                el('span', { className: 'stat-label' }, ['Users']),
              ]),
            },
            {
              args: [{ label: 'Uptime', value: '99.9%' }],
              expect: el('div', { className: 'stat' }, [
                el('span', { className: 'stat-value' }, ['99.9%']),
                el('span', { className: 'stat-label' }, ['Uptime']),
              ]),
            },
            { args: [{"label":"Barbara","value":47}], expect: {"type":"div","props":{"className":"stat"},"children":[{"type":"span","props":{"className":"stat-value"},"children":[47]},{"type":"span","props":{"className":"stat-label"},"children":["Barbara"]}]}, label: 'another input' },
          ],
          sol: code`
            export function Stat({ label, value }) {
              return {
                type: 'div',
                props: { className: 'stat' },
                children: [
                  { type: 'span', props: { className: 'stat-value' }, children: [value] },
                  { type: 'span', props: { className: 'stat-label' }, children: [label] },
                ],
              };
            }
          `,
          hint: 'Visual order = children order: value first, label second.',
          hint2: "Two span children: { className: 'stat-value' } with the value, then the label span.",
          why: 'A dashboard tile as a function. Note the number 42 passes straight through as a child — components do not stringify; the renderer does. Keeping values typed until the last moment preserves formatting options downstream.',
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
          hint2: "const pct = Math.min(100, Math.max(0, percent)); then use pct wherever the tree needs it.",
          why: 'Components defend themselves: percent arrives from who-knows-where, and a 130% progress bar is a layout bug waiting to render. Validating/clamping props at the top of the function keeps the returned tree always-sane.',
        },
        {
          slug: 'dynamic-heading',
          fn: 'Heading',
          desc: "takes `{ level, text }` (level 1–6) and returns the matching heading element: `Heading({ level: 2, text: 'Hi' })` → `{ type: 'h2', props: {}, children: ['Hi'] }`.",
          cases: [
            { args: [{ level: 2, text: 'Hi' }], expect: el('h2', {}, ['Hi']) },
            { args: [{ level: 6, text: 'Fine print' }], expect: el('h6', {}, ['Fine print']) },
            { args: [{"level":2,"text":"Grace"}], expect: {"type":"h2","props":{},"children":["Grace"]}, label: 'another input' },
          ],
          sol: code`
            export function Heading({ level, text }) {
              return { type: 'h' + level, props: {}, children: [text] };
            }
          `,
          hint: "The tag is a string — build it: 'h' + level.",
          hint2: "return { type: 'h' + level, props: {}, children: [text] };",
          why: "Because type is just a string in the element object, computing it is trivial — 'h' + level. In JSX this requires the capitalized-variable trick (`const Tag = 'h' + level; <Tag>`), which makes perfect sense once you've seen the object underneath.",
        },
        {
          slug: 'pill-tone',
          fn: 'Pill',
          desc: "takes `{ text, tone = 'neutral' }` and returns `<span className={'pill pill-' + tone}>` with the text as child.",
          cases: [
            { args: [{ text: 'Draft' }], expect: el('span', { className: 'pill pill-neutral' }, ['Draft']) },
            { args: [{ text: 'Live', tone: 'success' }], expect: el('span', { className: 'pill pill-success' }, ['Live']) },
          ],
          sol: code`
            export function Pill({ text, tone = 'neutral' }) {
              return { type: 'span', props: { className: 'pill pill-' + tone }, children: [text] };
            }
          `,
          hint: 'Default the tone, compute the class.',
          why: 'The variant-prop pattern (tone/size/kind mapping to a class suffix) with a safe default: callers who don\'t care get neutral styling, and the class vocabulary stays enumerable in CSS.',
        },
        {
          slug: 'truncated-text',
          fn: 'Truncated',
          desc: "takes `{ text, max }` and returns `<span className=\"truncated\">`. Child: the text itself when its length is within max, else the first `max` characters followed by `'…'`.",
          cases: [
            { args: [{ text: 'short', max: 10 }], expect: el('span', { className: 'truncated' }, ['short']) },
            { args: [{ text: 'a very long title', max: 6 }], expect: el('span', { className: 'truncated' }, ['a very…']) },
            { args: [{"text":"short","max":15}], expect: {"type":"span","props":{"className":"truncated"},"children":["short"]}, label: 'another input' },
          ],
          sol: code`
            export function Truncated({ text, max }) {
              const display = text.length <= max ? text : text.slice(0, max) + '…';
              return { type: 'span', props: { className: 'truncated' }, children: [display] };
            }
          `,
          nudge: "Short text passes through unchanged; only text longer than max is shortened.",
          hint: 'Compute the display string first (slice + ellipsis), then build the element.',
          why: 'Derived display content again: the component owns the truncation policy so every call site stays one line. The ellipsis is appended only in the overflow branch — no "short…" bugs.',
        },
        {
          slug: 'initials-avatar',
          fn: 'Initials',
          desc: "takes `{ name }` (two space-separated words) and returns `<span className=\"initials\">` whose child is the two upper-cased initial letters: `Initials({ name: 'ada lovelace' })` → children `['AL']`.",
          cases: [
            { args: [{ name: 'ada lovelace' }], expect: el('span', { className: 'initials' }, ['AL']) },
            { args: [{ name: 'Grace Hopper' }], expect: el('span', { className: 'initials' }, ['GH']) },
            { args: [{"name":"grace hopper"}], expect: {"type":"span","props":{"className":"initials"},"children":["GH"]}, label: 'another input' },
          ],
          sol: code`
            export function Initials({ name }) {
              const parts = name.split(' ');
              const text = (parts[0][0] + parts[1][0]).toUpperCase();
              return { type: 'span', props: { className: 'initials' }, children: [text] };
            }
          `,
          hint: 'Split on the space, take each first character, uppercase the pair.',
          hint2: "name.split(' ').map((w) => w[0]).join('').toUpperCase() as the single child.",
          why: 'Non-trivial computation belongs INSIDE the component, before the return — the tree at the bottom stays a clean declaration of structure. "Compute first, declare last" is the readable component shape.',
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
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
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
        { args: [{"member":{"name":"Grace","plan":"pro2"},"highlight":false}], expect: {"type":"div","props":{"className":"row"},"children":[{"type":"strong","props":{},"children":["Grace"]},{"type":"span","props":{"className":"role"},"children":["MEMBER"]},{"type":"span","props":{"className":"plan plan-pro2"},"children":["pro2"]}]}, label: 'another input' },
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
