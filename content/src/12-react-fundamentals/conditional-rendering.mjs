import { lesson, quiz, fnEx, variants, code } from '../_lib.mjs';
import { el, ELEMENT_SPEC } from './_react.mjs';
import { outputZeroAnd } from './outputs.mjs';

export default lesson(
  'conditional-rendering',
  'Conditional Rendering',
  `
## Different trees for different props

A component returns a value, so "show X or Y" is ordinary JavaScript control flow:

\`\`\`jsx
function Status({ online }) {
  return <span>{online ? 'Online' : 'Offline'}</span>;   // ternary: either/or
}

function AdminPanel({ user }) {
  if (!user) return null;                                 // early return: render nothing
  return <div className="admin">{user.name}</div>;
}

function Inbox({ count }) {
  return <div>{count > 0 && <span className="pill">{count}</span>}</div>;  // &&: maybe
}
\`\`\`

Three idioms. The **ternary** picks between two renderings. The **early return of \`null\`** ("render nothing") handles guard cases before the main tree — in our object model, returning \`null\` literally means the component contributes nothing. The **\`&&\`** renders its right side only when the left is truthy, because \`false\`, \`null\` and \`undefined\` children are dropped (your \`hFlat\` built this!).

And here lives React's most famous footgun: \`{count && <Pill/>}\` when count is \`0\`. \`0 && anything\` evaluates to \`0\` — and **\`0\` is a renderable child**, not a dropped one. Your UI shows a stray "0". The fixes: make the left side a real boolean (\`count > 0 && …\`) or use a ternary (\`count ? … : null\`).

### Common mistakes

- \`{items.length && <List/>}\` — renders \`0\` for empty lists. Compare: \`items.length > 0\`.
- Nesting ternaries three deep. Extract an early-returning helper instead.
- Returning \`undefined\` by forgetting a branch — make "nothing" explicit with \`return null\`.
`,
  [
    quiz({
      slug: 'quiz-zero-and',
      prompt: 'With `count = 0`, what does `<div>{count && <p>new!</p>}</div>` render inside the div?',
      options: [
        'The number 0: `0 && x` is 0, and React renders 0',
        'Nothing — falsy children never render',
        'The paragraph — && renders the right side regardless',
        'It throws at render time',
      ],
      answer: 0,
      explanation:
        '&& returns its left operand when that operand is falsy. `false` is in the dropped set (false/null/undefined), but `0` is NOT — React renders numbers. So the div displays "0". Write `count > 0 && …` to make the left side a true boolean.',
    }),
    quiz({
      slug: 'quiz-ternary-vs-and',
      prompt: 'When should you prefer a ternary (`cond ? <A/> : <B/>`) over `&&`?',
      options: [
        'Whenever there is an either/or; && only means "this or nothing"',
        'Never — && is strictly more powerful',
        'Only when rendering lists',
        'Ternaries are required for strings, while && is required for elements and lists',
      ],
      answer: 0,
      explanation:
        '`&&` is the "maybe render" operator; the ternary is the "choose between" operator — and `cond ? <A/> : null` is the explicit, 0-proof spelling of "maybe render" too. Use the construct that says what you mean.',
    }),
    quiz({
      slug: 'quiz-return-null',
      prompt: 'What does returning `null` from a component mean?',
      options: [
        '"Render nothing": a legal way to produce no output',
        'An error — components must always return an element, at least an empty div',
        'It renders the text "null"',
        'It unmounts the entire app',
      ],
      answer: 0,
      explanation:
        'null is the official "nothing" value: guard clauses like `if (!visible) return null` keep the main tree unconditional below them. Returning null is a rendering decision — the component still ran, still follows the rules, just produced no tree.',
    }),
    quiz({
      slug: 'quiz-early-return',
      prompt: 'A component shows a spinner while loading, an error box on failure, else the data. The cleanest structure?',
      options: [
        'Guard clauses: return early for loading, then for error',
        'One expression: `loading ? <Spinner/> : error ? <ErrorBox/> : <Data/>` nested forever',
        'Render all three and hide two with CSS',
        'Throw an exception for the error case',
      ],
      answer: 0,
      explanation:
        'Sequential early returns read top-to-bottom as priorities: loading beats error beats data. Each branch is flat and independently editable — the nested-ternary version expresses the same logic but ages badly past two levels. (CSS-hiding renders work you meant to skip.)',
    }),
    outputZeroAnd,
    ...variants(
      [
        {
          slug: 'status-ternary',
          fn: 'Status',
          desc: "takes `{ online }` and returns `<span className={online ? 'status on' : 'status off'}>` with child `'Online'` or `'Offline'` to match.",
          cases: [
            { args: [{ online: true }], expect: el('span', { className: 'status on' }, ['Online']) },
            { args: [{ online: false }], expect: el('span', { className: 'status off' }, ['Offline']) },
            { args: [{ online: false, since: 5 }], expect: { type: 'span', props: { className: 'status off' }, children: ['Offline'] }, label: 'other props are ignored' },
          ],
          sol: code`
            export function Status({ online }) {
              return {
                type: 'span',
                props: { className: online ? 'status on' : 'status off' },
                children: [online ? 'Online' : 'Offline'],
              };
            }
          `,
          hint: 'Two ternaries off the same boolean — one for the class, one for the text.',
          hint2: "className: online ? 'status on' : 'status off', children: [online ? 'Online' : 'Offline']",
          why: 'The same condition can steer several spots in one tree. Both ternaries read from one source boolean, so class and text can never disagree.',
        },
        {
          slug: 'alert-kind',
          fn: 'Alert',
          desc: "takes `{ kind, message }` where kind is `'error'` or `'info'`, returning `<div className={'alert alert-' + kind} role={kind === 'error' ? 'alert' : 'status'}>` with the message as child.",
          cases: [
            { args: [{ kind: 'error', message: 'Nope' }], expect: el('div', { className: 'alert alert-error', role: 'alert' }, ['Nope']) },
            { args: [{ kind: 'info', message: 'FYI' }], expect: el('div', { className: 'alert alert-info', role: 'status' }, ['FYI']) },
            { args: [{"kind":"error","message":"Alan"}], expect: {"type":"div","props":{"className":"alert alert-error","role":"alert"},"children":["Alan"]}, label: 'another input' },
          ],
          sol: code`
            export function Alert({ kind, message }) {
              return {
                type: 'div',
                props: { className: 'alert alert-' + kind, role: kind === 'error' ? 'alert' : 'status' },
                children: [message],
              };
            }
          `,
          nudge: "The class is built from kind; one extra prop depends on whether the kind is an error.",
          hint: 'Computed class from kind; ternary for the role.',
          why: 'Variant props drive both styling and semantics. The role ternary matters beyond looks: screen readers interrupt for role="alert" but not role="status" — conditional rendering is also conditional accessibility.',
        },
        {
          slug: 'maybe-badge',
          fn: 'CountBadge',
          desc: "takes `{ count }` and returns `null` when count is 0 (or negative), otherwise `<span className=\"badge\">` with the **number** as its child.",
          cases: [
            { args: [{ count: 3 }], expect: el('span', { className: 'badge' }, [3]) },
            { args: [{ count: 0 }], expect: null },
            { args: [{ count: -2 }], expect: null },
          ],
          sol: code`
            export function CountBadge({ count }) {
              if (count <= 0) return null;
              return { type: 'span', props: { className: 'badge' }, children: [count] };
            }
          `,
          hint: 'Guard clause first: if (count <= 0) return null.',
          hint2: "if (count <= 0) return null; return the badge element with the count as its child.",
          why: 'The 0-badge problem solved at the source: the component itself decides that zero means nothing to show. Callers can then render `<CountBadge count={n}/>` unconditionally — the condition lives in exactly one place.',
        },
        {
          slug: 'logged-in-gate',
          fn: 'AccountMenu',
          desc: "takes `{ user }` (an object `{ name }` or `null`). When user is null return `<a href=\"/login\">` with child `'Log in'`; otherwise `<span className=\"who\">` with child user.name.",
          cases: [
            { args: [{ user: { name: 'Ada' } }], expect: el('span', { className: 'who' }, ['Ada']) },
            { args: [{ user: null }], expect: el('a', { href: '/login' }, ['Log in']) },
            { args: [{"user":{"name":"Grace"}}], expect: {"type":"span","props":{"className":"who"},"children":["Grace"]}, label: 'another input' },
          ],
          sol: code`
            export function AccountMenu({ user }) {
              if (user === null) {
                return { type: 'a', props: { href: '/login' }, children: ['Log in'] };
              }
              return { type: 'span', props: { className: 'who' }, children: [user.name] };
            }
          `,
          hint: 'Early return for the logged-out branch; the main path then uses user safely.',
          hint2: "if (!user) return the logged-out element; otherwise return the span with user.name.",
          why: 'The guard does double duty: it renders the alternate branch AND guarantees `user` is non-null below it, so `user.name` cannot crash. Conditional rendering and null-safety are the same move here.',
        },
        {
          slug: 'loading-state',
          fn: 'DataView',
          desc: "takes `{ loading, error, data }` and returns, in priority order: `<p className=\"loading\">['Loading…']` when loading is true; else `<p className=\"error\">[error]` when error is a non-empty string; else `<p className=\"data\">[data]`.",
          cases: [
            { args: [{ loading: true, error: '', data: 'x' }], expect: el('p', { className: 'loading' }, ['Loading…']) },
            { args: [{ loading: false, error: 'Boom', data: 'x' }], expect: el('p', { className: 'error' }, ['Boom']) },
            { args: [{ loading: false, error: '', data: '42 rows' }], expect: el('p', { className: 'data' }, ['42 rows']) },
          ],
          sol: code`
            export function DataView({ loading, error, data }) {
              if (loading) return { type: 'p', props: { className: 'loading' }, children: ['Loading…'] };
              if (error !== '') return { type: 'p', props: { className: 'error' }, children: [error] };
              return { type: 'p', props: { className: 'data' }, children: [data] };
            }
          `,
          nudge: "Check the states in the order the prompt lists them; the first that applies decides what renders.",
          hint: 'Three returns, checked in the stated priority order.',
          why: 'The async-UI trinity. Order encodes policy: while loading, even a stale error stays hidden. Every data-fetching component you ever write will have this spine.',
        },
        {
          slug: 'sale-price',
          fn: 'Price',
          desc: "takes `{ cents, saleCents }` (saleCents may be null). Without a sale: `<span className=\"price\">['$' + formatted]`. With a sale: `<span className=\"price sale\">` whose children are `<s>` (strikethrough) with the original formatted price, and the string sale price. Format with `(c / 100).toFixed(2)` prefixed by `'$'`.",
          cases: [
            { args: [{ cents: 2000, saleCents: null }], expect: el('span', { className: 'price' }, ['$20.00']) },
            {
              args: [{ cents: 2000, saleCents: 1500 }],
              expect: el('span', { className: 'price sale' }, [el('s', {}, ['$20.00']), '$15.00']),
            },
            { args: [{"cents":2004,"saleCents":null}], expect: {"type":"span","props":{"className":"price"},"children":["$20.04"]}, label: 'another input' },
          ],
          sol: code`
            function fmt(c) {
              return '$' + (c / 100).toFixed(2);
            }
            export function Price({ cents, saleCents }) {
              if (saleCents === null) {
                return { type: 'span', props: { className: 'price' }, children: [fmt(cents)] };
              }
              return {
                type: 'span',
                props: { className: 'price sale' },
                children: [{ type: 's', props: {}, children: [fmt(cents)] }, fmt(saleCents)],
              };
            }
          `,
          nudge: "Without a sale price render one formatted price; with one render both, old and new.",
          hint: 'Branch on saleCents === null; a tiny fmt helper avoids writing the format twice.',
          why: 'The two branches return trees of different *shapes* (one child vs two) — perfectly normal. The explicit null check beats truthiness: a hypothetical saleCents of 0 ("free!") would be falsy but is a real sale.',
        },
        {
          slug: 'safe-count-line',
          fn: 'InboxLine',
          desc: "takes `{ unread }` and returns `<div className=\"inbox\">` whose children are `['Inbox']` when unread is 0, or `['Inbox', <span className=\"pill\">[unread]</span>]` when unread > 0 — the && pitfall done right: never a stray 0 child.",
          cases: [
            { args: [{ unread: 0 }], expect: el('div', { className: 'inbox' }, ['Inbox']) },
            { args: [{ unread: 5 }], expect: el('div', { className: 'inbox' }, ['Inbox', el('span', { className: 'pill' }, [5])]) },
            { args: [{"unread":4}], expect: {"type":"div","props":{"className":"inbox"},"children":["Inbox",{"type":"span","props":{"className":"pill"},"children":[4]}]}, label: 'another input' },
          ],
          sol: code`
            export function InboxLine({ unread }) {
              const children = ['Inbox'];
              if (unread > 0) {
                children.push({ type: 'span', props: { className: 'pill' }, children: [unread] });
              }
              return { type: 'div', props: { className: 'inbox' }, children };
            }
          `,
          nudge: "`unread && pill` renders 0 when unread is 0; compare with > 0 to get a real boolean.",
          hint: 'Build the children array, conditionally push the pill — the comparison unread > 0 is the fix.',
          why: 'This is `{unread > 0 && <span/>}` in object form: the pill joins the children only behind a real boolean. With bare `unread &&`, zero would land in the array and render — the exact bug from the quiz, now structurally impossible.',
        },
        {
          slug: 'visibility-gate',
          fn: 'Show',
          desc: 'takes `{ when, children }` and returns `null` when `when` is false, otherwise a `div` whose children are the given children — a reusable conditional wrapper.',
          cases: [
            { args: [{ when: true, children: [el('p', {}, ['secret'])] }], expect: el('div', {}, [el('p', {}, ['secret'])]) },
            { args: [{ when: false, children: [el('p', {}, ['secret'])] }], expect: null },
            { args: [{"when":false,"children":[{"type":"p","props":{},"children":["secret2"]}]}], expect: null, label: 'another input' },
          ],
          sol: code`
            export function Show({ when, children }) {
              if (!when) return null;
              return { type: 'div', props: {}, children };
            }
          `,
          hint: 'Guard on !when, else wrap the children.',
          hint2: "return when ? { type: 'div', props: {}, children } : null;",
          why: 'Conditions can be packaged: `<Show when={isAdmin}>…</Show>` reads like prose at call sites. Note the children were still *built* by the caller before Show discarded them — exactly how JSX behaves, and why expensive subtrees sometimes hide behind && instead.',
        },
        {
          slug: 'plural-label',
          fn: 'ItemCount',
          desc: "takes `{ count }` and returns `<p>` with the grammatically correct text: `'1 item'` for exactly 1, otherwise `count + ' items'` (including 0 → `'0 items'`).",
          cases: [
            { args: [{ count: 1 }], expect: el('p', {}, ['1 item']) },
            { args: [{ count: 4 }], expect: el('p', {}, ['4 items']) },
            { args: [{ count: 0 }], expect: el('p', {}, ['0 items']) },
          ],
          sol: code`
            export function ItemCount({ count }) {
              const text = count === 1 ? '1 item' : count + ' items';
              return { type: 'p', props: {}, children: [text] };
            }
          `,
          hint: 'One ternary on count === 1 builds the string.',
          hint2: "count + ' ' + (count === 1 ? singular : plural)",
          why: '"1 items" is the small bug users notice instantly. Computing the text before the return keeps the tree simple — conditional *content* does not always need conditional *structure*.',
        },
        {
          slug: 'optional-subtitle',
          fn: 'PageTitle',
          desc: "takes `{ title, subtitle }` (subtitle may be an empty string). Return `<header>` whose children are the `<h1>[title]` alone when subtitle is empty, or the h1 followed by `<p className=\"sub\">[subtitle]` when non-empty.",
          cases: [
            { args: [{ title: 'Docs', subtitle: '' }], expect: el('header', {}, [el('h1', {}, ['Docs'])]) },
            {
              args: [{ title: 'Docs', subtitle: 'v2 API' }],
              expect: el('header', {}, [el('h1', {}, ['Docs']), el('p', { className: 'sub' }, ['v2 API'])]),
            },
            { args: [{"title":"Ken","subtitle":"x"}], expect: {"type":"header","props":{},"children":[{"type":"h1","props":{},"children":["Ken"]},{"type":"p","props":{"className":"sub"},"children":["x"]}]}, label: 'another input' },
          ],
          sol: code`
            export function PageTitle({ title, subtitle }) {
              const children = [{ type: 'h1', props: {}, children: [title] }];
              if (subtitle !== '') {
                children.push({ type: 'p', props: { className: 'sub' }, children: [subtitle] });
              }
              return { type: 'header', props: {}, children };
            }
          `,
          nudge: "The h1 is always there; the subtitle element exists only when a subtitle is given.",
          hint: 'Start the children array with the h1; push the subtitle element only when there is one.',
          why: 'Optional *elements* (not just optional text) are the conditional-push pattern again. The empty-string check is explicit — an && with "" on the left would leave an empty string child in the array, subtly changing the tree.',
        },
        {
          slug: 'empty-tag',
          fn: 'Tag',
          desc: "takes `{ label }` and returns `null` for an empty or whitespace-only label, otherwise `<span className=\"tag\">` with the **trimmed** label as child.",
          cases: [
            { args: [{ label: ' js ' }], expect: el('span', { className: 'tag' }, ['js']) },
            { args: [{ label: '' }], expect: null },
            { args: [{ label: '   ' }], expect: null },
          ],
          sol: code`
            export function Tag({ label }) {
              const trimmed = label.trim();
              if (trimmed === '') return null;
              return { type: 'span', props: { className: 'tag' }, children: [trimmed] };
            }
          `,
          nudge: "A tag of only spaces counts as empty, and the rendered text is the trimmed one.",
          hint: 'Trim once, guard on the trimmed value, render the trimmed value.',
          why: 'Garbage-in guards belong in the leaf component: whatever sloppy data arrives, no empty chip ever renders. Trimming once and using the result for both the test and the output keeps the two consistent.',
        },
        {
          slug: 'discount-banner',
          fn: 'Discount',
          desc: "takes `{ percent }` and returns `null` unless percent is greater than 0, in which case `<div className=\"discount\">` with the single child `'Save ' + percent + '%'`.",
          cases: [
            { args: [{ percent: 20 }], expect: el('div', { className: 'discount' }, ['Save 20%']) },
            { args: [{ percent: 0 }], expect: null },
            { args: [{"percent":24}], expect: {"type":"div","props":{"className":"discount"},"children":["Save 24%"]}, label: 'another input' },
          ],
          sol: code`
            export function Discount({ percent }) {
              if (percent <= 0) return null;
              return { type: 'div', props: { className: 'discount' }, children: ['Save ' + percent + '%'] };
            }
          `,
          hint: 'Guard on percent <= 0, else build the banner text.',
          hint2: "if (percent <= 0) return null; children: ['Save ' + percent + '%']",
          why: 'A "0% off" banner is worse than none — the guard encodes the marketing rule. Numeric gates should be explicit comparisons; a truthiness check would behave the same here but says less.',
        },
        {
          slug: 'yes-no',
          fn: 'YesNo',
          desc: "takes `{ value }` (a boolean) and returns `<span className=\"yes\">['Yes']` or `<span className=\"no\">['No']`.",
          cases: [
            { args: [{ value: true }], expect: el('span', { className: 'yes' }, ['Yes']) },
            { args: [{ value: false }], expect: el('span', { className: 'no' }, ['No']) },
            { args: [{ value: false, label: 'x' }], expect: { type: 'span', props: { className: 'no' }, children: ['No'] }, label: 'other props are ignored' },
          ],
          sol: code`
            export function YesNo({ value }) {
              return value
                ? { type: 'span', props: { className: 'yes' }, children: ['Yes'] }
                : { type: 'span', props: { className: 'no' }, children: ['No'] };
            }
          `,
          hint: 'One ternary over two complete elements.',
          hint2: "return value ? { type: 'span', props: { className: 'yes' }, children: ['Yes'] } : { ...className 'no', children ['No'] };",
          why: 'When both branches are tiny, a ternary over whole elements reads perfectly — compare the earlier pattern of one element with two ternaries inside. Both are idiomatic; pick whichever keeps the duplication smaller.',
        },
        {
          slug: 'toggle-row',
          fn: 'SettingRow',
          desc: "takes `{ label, enabled }` and returns `<div className=\"setting\">` with children: `<span>[label]</span>` and `<button className={enabled ? 'toggle on' : 'toggle'}>` whose child is `'ON'` or `'OFF'`.",
          cases: [
            {
              args: [{ label: 'Dark mode', enabled: true }],
              expect: el('div', { className: 'setting' }, [el('span', {}, ['Dark mode']), el('button', { className: 'toggle on' }, ['ON'])]),
            },
            {
              args: [{ label: 'Alerts', enabled: false }],
              expect: el('div', { className: 'setting' }, [el('span', {}, ['Alerts']), el('button', { className: 'toggle' }, ['OFF'])]),
            },
            { args: [{"label":"Dark mode b","enabled":false}], expect: {"type":"div","props":{"className":"setting"},"children":[{"type":"span","props":{},"children":["Dark mode b"]},{"type":"button","props":{"className":"toggle"},"children":["OFF"]}]}, label: 'another input' },
          ],
          sol: code`
            export function SettingRow({ label, enabled }) {
              return {
                type: 'div',
                props: { className: 'setting' },
                children: [
                  { type: 'span', props: {}, children: [label] },
                  { type: 'button', props: { className: enabled ? 'toggle on' : 'toggle' }, children: [enabled ? 'ON' : 'OFF'] },
                ],
              };
            }
          `,
          nudge: "One boolean decides two things in the row; compute both from enabled.",
          hint: 'Both the className and the text key off the same boolean.',
          why: 'A classic settings row: one boolean prop, three visual consequences (class, text, and eventually behavior). Deriving all of them from the single prop means no render can show ON while styled off.',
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
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'challenge-notification-bell',
      title: 'Challenge: the notification bell',
      prompt: `Export \`NotificationBell\` taking \`{ count, muted }\`:

- when \`muted\` is true: return \`<span className="bell muted">\` with the single child \`'🔕'\` — regardless of count
- when not muted and \`count\` is 0: \`<span className="bell">\` with the single child \`'🔔'\`
- when not muted and \`count > 0\`: \`<span className="bell active">\` with children \`['🔔', <span className="count">[c]</span>]\` where the displayed count \`c\` is the **number** itself up to 99, or the **string** \`'99+'\` beyond that.

${ELEMENT_SPEC}`,
      fn: 'NotificationBell',
      cases: [
        { args: [{ count: 5, muted: true }], expect: el('span', { className: 'bell muted' }, ['🔕']) },
        { args: [{ count: 0, muted: false }], expect: el('span', { className: 'bell' }, ['🔔']) },
        { args: [{ count: 7, muted: false }], expect: el('span', { className: 'bell active' }, ['🔔', el('span', { className: 'count' }, [7])]) },
        { args: [{ count: 250, muted: false }], expect: el('span', { className: 'bell active' }, ['🔔', el('span', { className: 'count' }, ['99+'])]) },
      ],
      difficulty: 3,
      starter: 'export function NotificationBell({ count, muted }) {\n  // your code here\n}\n',
      solution: code`
        export function NotificationBell({ count, muted }) {
          if (muted) return { type: 'span', props: { className: 'bell muted' }, children: ['🔕'] };
          if (count === 0) return { type: 'span', props: { className: 'bell' }, children: ['🔔'] };
          const display = count > 99 ? '99+' : count;
          return {
            type: 'span',
            props: { className: 'bell active' },
            children: ['🔔', { type: 'span', props: { className: 'count' }, children: [display] }],
          };
        }
      `,
      hints: [
        'Priority order as guard clauses: muted first, then the zero case, then the main branch.',
        "The 99+ cap is a ternary producing either the number or the string — both are valid children.",
      ],
      explanation:
        'Three-way priority via guards (mute beats everything), a conditional child (the count pill only in the active branch), and a derived display value with a cap — every technique from the lesson in one tiny, very real component. Note the deliberate `count === 0` instead of `!count`: the muted/zero/active triage must be exact.',
    }),
  ]
);
