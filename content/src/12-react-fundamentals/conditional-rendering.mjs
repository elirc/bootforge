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
        'The number 0, as a text node in the div',
        'Nothing, because falsy children are never rendered',
        'The paragraph, since && renders the right side regardless',
        'It throws, because a number cannot be a child element',
      ],
      answer: 0,
      explanation:
        '&& returns its left operand when that operand is falsy. `false` is in the dropped set (false/null/undefined), but `0` is NOT — React renders numbers. So the div displays "0". Write `count > 0 && …` to make the left side a true boolean.',
    }),
    quiz({
      slug: 'quiz-ternary-vs-and',
      prompt: 'When should you prefer a ternary (`cond ? <A/> : <B/>`) over `&&`?',
      options: [
        'Whenever there is an either/or choice between two things to render',
        'Never, since && is strictly more powerful',
        'Only when rendering lists',
        'Only when the result is a string rather than an element',
      ],
      answer: 0,
      explanation:
        '`&&` can only express "render or nothing", and only safely with a boolean left side. It is the "maybe render" operator; the ternary is the "choose between" operator — and `cond ? <A/> : null` is the explicit, 0-proof spelling of "maybe render" too. Use the construct that says what you mean.',
    }),
    quiz({
      slug: 'quiz-return-null',
      prompt: 'What does returning `null` from a component mean?',
      options: [
        '"Render nothing" for these props: a legal, deliberate result',
        'An error: a component must return an element, and null makes React throw at render time',
        'It renders the text "null", the same way a number renders as its digits',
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
        'Guard clauses: `if (loading) return <Spinner/>;`, then error, then data',
        'One nested expression: `loading ? <Spinner/> : error ? <ErrorBox/> : <Data/>`, one level per case',
        'Render all three every time and hide the two inactive ones with CSS `display: none`',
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
          slug: 'maybe-badge',
          fn: 'CountBadge',
          desc: "takes `{ count }` and returns `null` when count is 0 (or negative), otherwise `<span className=\"badge\">` with the **number** as its child.",
          cases: [
            { args: [{ count: 3 }], expect: el('span', { className: 'badge' }, [3]) },
            { args: [{ count: 0 }], expect: null },
            { args: [{ count: -2 }], expect: null },
            { args: [{ count: 1 }], expect: el('span', { className: 'badge' }, [1]) },
          ],
          sol: code`
            export function CountBadge({ count }) {
              if (count <= 0) return null;
              return { type: 'span', props: { className: 'badge' }, children: [count] };
            }
          `,
          hint: 'Guard clause first: if (count <= 0) return null.',
          why: 'The 0-badge problem solved at the source: the component itself decides that zero means nothing to show. Callers can then render `<CountBadge count={n}/>` unconditionally — the condition lives in exactly one place.',
        },
        {
          slug: 'logged-in-gate',
          fn: 'AccountMenu',
          desc: "takes `{ user }` (an object `{ name }` or `null`). When user is null return `<a href=\"/login\">` with child `'Log in'`; otherwise `<span className=\"who\">` with child user.name.",
          cases: [
            { args: [{ user: { name: 'Ada' } }], expect: el('span', { className: 'who' }, ['Ada']) },
            { args: [{ user: null }], expect: el('a', { href: '/login' }, ['Log in']) },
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
            { args: [{ loading: true, error: 'Old error', data: 'x' }], expect: el('p', { className: 'loading' }, ['Loading…']) },
          ],
          sol: code`
            export function DataView({ loading, error, data }) {
              if (loading) return { type: 'p', props: { className: 'loading' }, children: ['Loading…'] };
              if (error !== '') return { type: 'p', props: { className: 'error' }, children: [error] };
              return { type: 'p', props: { className: 'data' }, children: [data] };
            }
          `,
          hint: 'Three returns, checked in the stated priority order.',
          why: 'The async-UI trinity. Order encodes policy: while loading, even a stale error stays hidden. Every data-fetching component you ever write will have this spine.',
        },
        {
          slug: 'safe-count-line',
          fn: 'InboxLine',
          desc: "takes `{ unread }` and returns `<div className=\"inbox\">` whose children are `['Inbox']` when unread is 0, or `['Inbox', <span className=\"pill\">[unread]</span>]` when unread > 0 — the && pitfall done right: never a stray 0 child.",
          cases: [
            { args: [{ unread: 0 }], expect: el('div', { className: 'inbox' }, ['Inbox']) },
            { args: [{ unread: 5 }], expect: el('div', { className: 'inbox' }, ['Inbox', el('span', { className: 'pill' }, [5])]) },
            { args: [{ unread: 1 }], expect: el('div', { className: 'inbox' }, ['Inbox', el('span', { className: 'pill' }, [1])]) },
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
          hint: 'Build the children array, conditionally push the pill — the comparison unread > 0 is the fix.',
          why: 'This is `{unread > 0 && <span/>}` in object form: the pill joins the children only behind a real boolean. With bare `unread &&`, zero would land in the array and render — the exact bug from the quiz, now structurally impossible.',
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
          why: '"1 items" is the small bug users notice instantly. Computing the text before the return keeps the tree simple — conditional *content* does not always need conditional *structure*.',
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
          hint: 'Trim once, guard on the trimmed value, render the trimmed value.',
          why: 'Garbage-in guards belong in the leaf component: whatever sloppy data arrives, no empty chip ever renders. Trimming once and using the result for both the test and the output keeps the two consistent.',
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
        { args: [{ count: 99, muted: false }], expect: el('span', { className: 'bell active' }, ['🔔', el('span', { className: 'count' }, [99])]) },
        { args: [{ count: 0, muted: true }], expect: el('span', { className: 'bell muted' }, ['🔕']) },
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
