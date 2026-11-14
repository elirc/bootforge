// Real React component exercises for react-fundamentals (graded in jsdom with Testing Library).
// Two per lesson, author-marked core; the second builds on the first. The older plain-object
// exercises in each lesson stay as extra practice. Appended to their lessons by the course file.
import { componentEx, code } from '../_lib.mjs';

/** First line of every test: the export exists. */
const need = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a component named ${name}');\nconst h = React.createElement;\nconst absent = (el, msg) => assert.ok(el === null, msg || 'expected no matching element');\n// Fast settings: no delay between keystrokes, no pointer-events CSS walk; role queries skip the\n// visibility check (nothing in these components is hidden).\nconst user = rtl.userEvent.setup({ delay: null, pointerEventsCheck: 0 });\n`;

const core = (spec) => componentEx({ tier: 'core', difficulty: 2, ...spec });

const elementsAndJsx = [
  core({
    slug: 'profile-card-component',
    title: 'Profile card from props',
    skills: ['react-rendering'],
    prompt: code`
      Export a component \`ProfileCard({ name, role, email })\` that renders, from its props:

      - an \`<article>\` whose accessible name is the person's name (\`aria-label={name}\`),
      - inside it an \`<h2>\` with the name,
      - a paragraph with the role,
      - a link whose text is \`Email \` followed by the name (for Ada: **Email Ada Lovelace**) and whose \`href\` is \`mailto:\` followed by the email.

      The tests render it with different people, so nothing may be hard-coded. They look for
      \`getByRole('article', { name })\`, \`getByRole('heading', { level: 2, name })\`, the role text, and
      \`getByRole('link', { name: 'Email Ada Lovelace' })\`.
    `,
    starter: code`
      export function ProfileCard(props) {
        // Replace the placeholders with values from props.
        return (
          <article>
            <h2>Name goes here</h2>
          </article>
        );
      }
    `,
    solution: code`
      export function ProfileCard({ name, role, email }) {
        return (
          <article aria-label={name}>
            <h2>{name}</h2>
            <p>{role}</p>
            <a href={'mailto:' + email}>Email {name}</a>
          </article>
        );
      }
    `,
    tests: [
      {
        name: 'the heading shows the name from props',
        code: need('ProfileCard') + code`
          rtl.render(h(mod.ProfileCard, { name: 'Ada Lovelace', role: 'Mathematician', email: 'ada@example.com' }));
          assert.ok(rtl.screen.getByRole('heading', { hidden: true, level: 2, name: 'Ada Lovelace' }));
          rtl.cleanup();
          rtl.render(h(mod.ProfileCard, { name: 'Grace Hopper', role: 'Rear admiral', email: 'grace@example.com' }));
          assert.ok(rtl.screen.getByRole('heading', { hidden: true, level: 2, name: 'Grace Hopper' }));
        `,
      },
      {
        name: 'the article is labelled with the name',
        code: need('ProfileCard') + code`
          rtl.render(h(mod.ProfileCard, { name: 'Grace Hopper', role: 'Rear admiral', email: 'grace@example.com' }));
          assert.ok(rtl.screen.getByRole('article', { hidden: true, name: 'Grace Hopper' }));
        `,
      },
      {
        name: 'the role is shown',
        code: need('ProfileCard') + code`
          rtl.render(h(mod.ProfileCard, { name: 'Ada Lovelace', role: 'Mathematician', email: 'ada@example.com' }));
          assert.ok(rtl.screen.getByText('Mathematician'));
        `,
      },
      {
        name: 'the email link has the right text and a mailto href',
        code: need('ProfileCard') + code`
          rtl.render(h(mod.ProfileCard, { name: 'Ada Lovelace', role: 'Mathematician', email: 'ada@example.com' }));
          const link = rtl.screen.getByRole('link', { hidden: true, name: 'Email Ada Lovelace' });
          assert.equal(link.getAttribute('href'), 'mailto:ada@example.com');
        `,
      },
    ],
    previewEntry: `<mod.ProfileCard name="Ada Lovelace" role="Mathematician" email="ada@example.com" />`,
    hints: [
      'Destructure the three props in the parameter list, then put each one where the prompt says.',
      'Curly braces switch from markup back to JavaScript: `{name}` as a child, `aria-label={name}` as an attribute.',
      'The href is one expression: `href={\'mailto:\' + email}`. Text and an expression can sit side by side as children: `Email {name}`.',
    ],
    explanation: code`
      JSX compiles to \`createElement\` calls, so every \`{...}\` is an ordinary JavaScript expression evaluated
      on each render. \`{name}\` becomes a text child, \`aria-label={name}\` becomes a prop, and
      \`'mailto:' + email\` builds the href string before React sees it. The most common wrong approach is
      writing \`href="mailto:{email}"\`: quotes make a literal string, so the link points at the text
      \`mailto:{email}\` and the href test fails.
    `,
  }),
  core({
    slug: 'profile-card-avatar',
    title: 'Profile card: avatar and computed text',
    skills: ['react-rendering'],
    prompt: code`
      Extend the profile card. Export \`ProfileCard({ name, role, email, avatarUrl, joinedYear, currentYear })\` that renders:

      - an \`<article>\` with \`aria-label={name}\` and \`className="profile-card"\`,
      - an \`<img>\` with \`src={avatarUrl}\` and alt text \`name + ' avatar'\` (for Ada: **Ada Lovelace avatar**),
      - the \`<h2>\` with the name and the paragraph with the role, as before,
      - a paragraph with the text **Member for N years**, where N is \`currentYear - joinedYear\`,
      - the **Email Ada Lovelace** link with its \`mailto:\` href, as before.

      \`currentYear\` is a prop (not \`new Date()\`) so the card is a pure function of its props.
      The tests query \`getByRole('img', { name: 'Ada Lovelace avatar' })\` and
      \`getByText('Member for 3 years')\`.
    `,
    starter: code`
      export function ProfileCard({ name, role, email }) {
        return (
          <article aria-label={name}>
            <h2>{name}</h2>
            <p>{role}</p>
            <a href={'mailto:' + email}>Email {name}</a>
          </article>
        );
      }
    `,
    solution: code`
      export function ProfileCard({ name, role, email, avatarUrl, joinedYear, currentYear }) {
        const years = currentYear - joinedYear;
        return (
          <article aria-label={name} className="profile-card">
            <img src={avatarUrl} alt={name + ' avatar'} />
            <h2>{name}</h2>
            <p>{role}</p>
            <p>Member for {years} years</p>
            <a href={'mailto:' + email}>Email {name}</a>
          </article>
        );
      }
    `,
    tests: [
      {
        name: 'the avatar has the src and alt text',
        code: need('ProfileCard') + code`
          rtl.render(h(mod.ProfileCard, { name: 'Ada Lovelace', role: 'Mathematician', email: 'ada@example.com', avatarUrl: '/img/ada.png', joinedYear: 2021, currentYear: 2024 }));
          const img = rtl.screen.getByRole('img', { hidden: true, name: 'Ada Lovelace avatar' });
          assert.equal(img.getAttribute('src'), '/img/ada.png');
        `,
      },
      {
        name: 'membership length is computed from the two years',
        code: need('ProfileCard') + code`
          rtl.render(h(mod.ProfileCard, { name: 'Ada Lovelace', role: 'Mathematician', email: 'ada@example.com', avatarUrl: '/img/ada.png', joinedYear: 2021, currentYear: 2024 }));
          assert.ok(rtl.screen.getByText('Member for 3 years'));
          rtl.cleanup();
          rtl.render(h(mod.ProfileCard, { name: 'Grace Hopper', role: 'Rear admiral', email: 'grace@example.com', avatarUrl: '/img/grace.png', joinedYear: 2014, currentYear: 2024 }));
          assert.ok(rtl.screen.getByText('Member for 10 years'));
        `,
      },
      {
        name: 'the article has the profile-card class',
        code: need('ProfileCard') + code`
          rtl.render(h(mod.ProfileCard, { name: 'Ada Lovelace', role: 'Mathematician', email: 'ada@example.com', avatarUrl: '/img/ada.png', joinedYear: 2021, currentYear: 2024 }));
          assert.equal(rtl.screen.getByRole('article', { hidden: true, name: 'Ada Lovelace' }).className, 'profile-card');
        `,
      },
      {
        name: 'heading, role and email link are still there',
        code: need('ProfileCard') + code`
          rtl.render(h(mod.ProfileCard, { name: 'Grace Hopper', role: 'Rear admiral', email: 'grace@example.com', avatarUrl: '/img/grace.png', joinedYear: 2014, currentYear: 2024 }));
          assert.ok(rtl.screen.getByRole('heading', { hidden: true, level: 2, name: 'Grace Hopper' }));
          assert.ok(rtl.screen.getByText('Rear admiral'));
          assert.equal(rtl.screen.getByRole('link', { hidden: true, name: 'Email Grace Hopper' }).getAttribute('href'), 'mailto:grace@example.com');
        `,
      },
    ],
    previewEntry: `<mod.ProfileCard name="Ada Lovelace" role="Mathematician" email="ada@example.com" joinedYear={2021} currentYear={2024} />`,
    hints: [
      'Add the three new props to the destructuring, then add the image and the new paragraph.',
      'Compute the number of years in a `const` above the `return`; JSX can embed any expression.',
      'The image is a self-closing tag with two expression attributes: `<img src={avatarUrl} alt={name + \' avatar\'} />`. In JSX the CSS class prop is `className`.',
    ],
    explanation: code`
      A component is a function of its props, so derived text like the membership length is computed during
      render from \`currentYear - joinedYear\` and placed with braces. \`alt\` gives the image its accessible
      name, which is what \`getByRole('img', { name })\` matches. The most common wrong approach is reading
      \`new Date()\` inside the component: the output then depends on the clock instead of the props, the
      same card renders differently next year, and a test cannot pin the text. Passing the year in keeps the
      component pure.
    `,
  }),
];

const BADGE = code`
  export function Badge({ label, tone = 'neutral' }) {
    return <span className={'badge badge-' + tone}>{label}</span>;
  }
`;

const componentsAndProps = [
  core({
    slug: 'badge-default-prop',
    title: 'Badge with a default tone',
    skills: ['react-rendering'],
    prompt: code`
      Export a component \`Badge({ label, tone })\` that renders a \`<span>\` containing the label, with
      \`className\` set to \`badge badge-\` followed by the tone. When no \`tone\` is passed it defaults to
      \`neutral\`.

      | Rendered as | Expected markup |
      |---|---|
      | \`<Badge label="New" />\` | \`<span class="badge badge-neutral">New</span>\` |
      | \`<Badge label="Paid" tone="success" />\` | \`<span class="badge badge-success">Paid</span>\` |

      The tests find the badge with \`getByText(label)\` and read its \`className\`.
    `,
    starter: code`
      export function Badge(props) {
        return <span className="badge">{props.label}</span>;
      }
    `,
    solution: BADGE,
    tests: [
      {
        name: 'shows the label in a span',
        code: need('Badge') + code`
          rtl.render(h(mod.Badge, { label: 'New' }));
          assert.equal(rtl.screen.getByText('New').tagName, 'SPAN');
        `,
      },
      {
        name: 'defaults the tone to neutral',
        code: need('Badge') + code`
          rtl.render(h(mod.Badge, { label: 'New' }));
          assert.equal(rtl.screen.getByText('New').className, 'badge badge-neutral');
        `,
      },
      {
        name: 'uses the tone when one is passed',
        code: need('Badge') + code`
          rtl.render(h(mod.Badge, { label: 'Paid', tone: 'success' }));
          assert.equal(rtl.screen.getByText('Paid').className, 'badge badge-success');
          rtl.cleanup();
          rtl.render(h(mod.Badge, { label: 'Overdue', tone: 'danger' }));
          assert.equal(rtl.screen.getByText('Overdue').className, 'badge badge-danger');
        `,
      },
    ],
    previewEntry: `<p><mod.Badge label="New" /> <mod.Badge label="Paid" tone="success" /></p>`,
    hints: [
      'Props arrive as one object. Destructure it in the parameter list so you can give `tone` a default.',
      'A default parameter value works on destructured props: `function Badge({ label, tone = ... })`.',
      'Build the class with string concatenation inside braces: `className={\'badge badge-\' + tone}`.',
    ],
    explanation: code`
      React calls \`Badge(props)\` with one object, so a destructuring default (\`tone = 'neutral'\`) is the
      idiomatic default prop: it applies whenever \`tone\` is \`undefined\`, which is what an omitted prop is.
      The class string is computed during render from the props. The most common wrong approach is
      \`props.tone || 'neutral'\` spread through the JSX in several places, or no default at all, which renders
      \`badge badge-undefined\`; a single default in the signature keeps one source of truth.
    `,
  }),
  core({
    slug: 'task-header-badge',
    title: 'Use Badge inside another component',
    skills: ['react-rendering'],
    prompt: code`
      Keep your \`Badge\` from the previous exercise (export it again) and add \`TaskHeader({ title, status })\`.
      It renders an \`<h3>\` containing the title, a space, and a \`Badge\` whose label is the status. The tone
      comes from this table:

      | status | tone |
      |---|---|
      | \`open\` | \`info\` |
      | \`done\` | \`success\` |
      | anything else | Badge's own default (\`neutral\`) |

      So \`<TaskHeader title="Fix login" status="open" />\` is a level-3 heading named **Fix login open**
      whose badge has \`className\` \`badge badge-info\`, and \`status="archived"\` gives \`badge badge-neutral\`.
      Do not repeat the word \`neutral\` in \`TaskHeader\`: let \`Badge\` apply its default.
    `,
    starter: BADGE + '\n\n' + code`
      export function TaskHeader({ title, status }) {
        return <h3>{title}</h3>;
      }
    `,
    solution: BADGE + '\n\n' + code`
      const TONES = { open: 'info', done: 'success' };

      export function TaskHeader({ title, status }) {
        return (
          <h3>
            {title} <Badge label={status} tone={TONES[status]} />
          </h3>
        );
      }
    `,
    tests: [
      {
        name: 'the heading contains the title and the status',
        code: need('TaskHeader') + code`
          rtl.render(h(mod.TaskHeader, { title: 'Fix login', status: 'open' }));
          assert.ok(rtl.screen.getByRole('heading', { hidden: true, level: 3, name: 'Fix login open' }));
        `,
      },
      {
        name: 'open and done map to their tones',
        code: need('TaskHeader') + code`
          rtl.render(h(mod.TaskHeader, { title: 'Fix login', status: 'open' }));
          const heading = rtl.screen.getByRole('heading', { hidden: true, level: 3 });
          assert.equal(rtl.within(heading).getByText('open').className, 'badge badge-info');
          rtl.cleanup();
          rtl.render(h(mod.TaskHeader, { title: 'Ship it', status: 'done' }));
          assert.equal(rtl.screen.getByText('done').className, 'badge badge-success');
        `,
      },
      {
        name: 'an unknown status falls back to the Badge default',
        code: need('TaskHeader') + code`
          rtl.render(h(mod.TaskHeader, { title: 'Old idea', status: 'archived' }));
          assert.equal(rtl.screen.getByText('archived').className, 'badge badge-neutral');
        `,
      },
      {
        name: 'Badge still works on its own',
        code: need('Badge') + code`
          rtl.render(h(mod.Badge, { label: 'New' }));
          assert.equal(rtl.screen.getByText('New').className, 'badge badge-neutral');
        `,
      },
    ],
    previewEntry: `<div><mod.TaskHeader title="Fix login" status="open" /><mod.TaskHeader title="Old idea" status="archived" /></div>`,
    hints: [
      'TaskHeader renders a Badge the same way it renders an `<h3>`: as a JSX tag with props.',
      'Look the tone up in an object keyed by status. A missing key gives `undefined`.',
      'Passing `tone={undefined}` lets the default in `Badge` apply: `<Badge label={status} tone={TONES[status]} />`.',
    ],
    explanation: code`
      Components compose like elements: \`<Badge label={status} tone={...} />\` calls your Badge with those
      props. A lookup object maps known statuses, and an unknown status yields \`undefined\`, which is exactly
      what triggers Badge's default parameter. The most common wrong approach is
      \`tone={TONES[status] || null}\`: a default parameter applies only to \`undefined\`, so \`null\` comes
      through and the class becomes \`badge badge-null\`. Copying \`'neutral'\` into TaskHeader also passes,
      but then the default lives in two places.
    `,
  }),
];

const CARD = code`
  export function Card({ title, children }) {
    return (
      <section aria-label={title} className="card">
        <h2>{title}</h2>
        <div className="card-body">{children}</div>
      </section>
    );
  }
`;

const compositionAndChildren = [
  core({
    slug: 'card-children-component',
    title: 'Card with a title and children',
    skills: ['react-rendering'],
    prompt: code`
      Export \`Card({ title, children })\`. It renders a \`<section>\` whose accessible name is the title
      (\`aria-label={title}\`, which gives it the \`region\` role), an \`<h2>\` with the title, and then whatever
      was nested between \`<Card>\` and \`</Card>\` inside a \`<div className="card-body">\`.

      The tests render \`<Card title="Settings"><p>Choose a theme</p><button>Save</button></Card>\` and look
      for \`getByRole('region', { name: 'Settings' })\`, the level-2 heading, and the paragraph and the
      **Save** button inside the region.
    `,
    starter: code`
      export function Card({ title }) {
        return (
          <section aria-label={title} className="card">
            <h2>{title}</h2>
            <div className="card-body">Card content goes here</div>
          </section>
        );
      }
    `,
    solution: CARD,
    tests: [
      {
        name: 'renders a region named by the title with a heading',
        code: need('Card') + code`
          rtl.render(h(mod.Card, { title: 'Settings' }, h('p', null, 'Choose a theme')));
          const region = rtl.screen.getByRole('region', { hidden: true, name: 'Settings' });
          assert.ok(rtl.within(region).getByRole('heading', { hidden: true, level: 2, name: 'Settings' }));
        `,
      },
      {
        name: 'renders a single child inside the region',
        code: need('Card') + code`
          rtl.render(h(mod.Card, { title: 'Profile' }, h('p', null, 'Ada Lovelace')));
          const region = rtl.screen.getByRole('region', { hidden: true, name: 'Profile' });
          assert.ok(rtl.within(region).getByText('Ada Lovelace'));
        `,
      },
      {
        name: 'renders several children in order inside the card body',
        code: need('Card') + code`
          rtl.render(h(mod.Card, { title: 'Settings' }, h('p', null, 'Choose a theme'), h('button', null, 'Save')));
          const region = rtl.screen.getByRole('region', { hidden: true, name: 'Settings' });
          const body = region.querySelector('.card-body');
          assert.ok(body, 'wrap the children in <div className="card-body">');
          assert.ok(rtl.within(body).getByText('Choose a theme'));
          assert.ok(rtl.within(body).getByRole('button', { hidden: true, name: 'Save' }));
          assert.equal(body.textContent, 'Choose a themeSave');
        `,
      },
    ],
    previewEntry: `<mod.Card title="Settings"><p>Choose a theme</p><button>Save</button></mod.Card>`,
    hints: [
      'Whatever is nested between the opening and closing tags arrives as a prop.',
      'That prop is called `children`. Destructure it next to `title`.',
      'Render it like any other value: `<div className="card-body">{children}</div>`.',
    ],
    explanation: code`
      JSX nested inside \`<Card>…</Card>\` is passed to the component as \`props.children\`: one element, an
      array of them, or text. The Card does not need to know what it is; \`{children}\` places it in the body,
      which is what lets one Card wrap a form, a list or a paragraph. The most common wrong approach is a
      separate \`content\` prop (or forgetting \`children\` altogether): React never inserts nested JSX on its
      own, so it silently disappears.
    `,
  }),
  core({
    slug: 'card-actions-slot',
    title: 'Card with an actions slot',
    skills: ['react-rendering'],
    prompt: code`
      Extend \`Card\` with an optional \`actions\` prop: a second slot for buttons. When \`actions\` is given,
      render it after the body inside \`<div role="group" aria-label="Card actions">\`. When it is not given,
      render no group at all.

      Then export \`NotificationSettings()\`, which uses your Card:

      - title **Notifications**,
      - children: \`<label><input type="checkbox" /> Email me</label>\` (a checkbox named **Email me**),
      - actions: a **Save** button.

      The tests look for \`getByRole('group', { name: 'Card actions' })\` with the Save button inside it, the
      **Email me** checkbox inside the region, and no group when a Card has no actions.
    `,
    starter: CARD + '\n\n' + code`
      export function NotificationSettings() {
        return <Card title="Notifications" />;
      }
    `,
    solution: code`
      export function Card({ title, children, actions }) {
        return (
          <section aria-label={title} className="card">
            <h2>{title}</h2>
            <div className="card-body">{children}</div>
            {actions && (
              <div role="group" aria-label="Card actions">
                {actions}
              </div>
            )}
          </section>
        );
      }

      export function NotificationSettings() {
        return (
          <Card title="Notifications" actions={<button>Save</button>}>
            <label>
              <input type="checkbox" /> Email me
            </label>
          </Card>
        );
      }
    `,
    tests: [
      {
        name: 'the actions slot renders in a labelled group',
        code: need('Card') + code`
          rtl.render(h(mod.Card, { title: 'Draft', actions: h('button', null, 'Publish') }, h('p', null, 'Body text')));
          const group = rtl.screen.getByRole('group', { hidden: true, name: 'Card actions' });
          assert.ok(rtl.within(group).getByRole('button', { hidden: true, name: 'Publish' }));
          assert.ok(rtl.screen.getByText('Body text'));
        `,
      },
      {
        name: 'no actions means no group',
        code: need('Card') + code`
          rtl.render(h(mod.Card, { title: 'Plain' }, h('p', null, 'Only a body')));
          absent(rtl.screen.queryByRole('group', { hidden: true }));
          assert.ok(rtl.screen.getByRole('region', { hidden: true, name: 'Plain' }));
        `,
      },
      {
        name: 'NotificationSettings puts the checkbox in the body',
        code: need('NotificationSettings') + code`
          rtl.render(h(mod.NotificationSettings));
          const region = rtl.screen.getByRole('region', { hidden: true, name: 'Notifications' });
          const box = rtl.within(region).getByLabelText('Email me');
          assert.ok(region.querySelector('.card-body').contains(box), 'the checkbox belongs in the card body (children)');
        `,
      },
      {
        name: 'NotificationSettings puts Save in the actions group',
        code: need('NotificationSettings') + code`
          rtl.render(h(mod.NotificationSettings));
          const group = rtl.screen.getByRole('group', { hidden: true, name: 'Card actions' });
          assert.ok(rtl.within(group).getByRole('button', { hidden: true, name: 'Save' }));
        `,
      },
    ],
    previewEntry: `<mod.NotificationSettings />`,
    hints: [
      'A prop can hold JSX, the same as `children` does. Give Card a second one named `actions`.',
      'Render the group only when `actions` is present: `{actions && (<div role="group" ...>{actions}</div>)}`.',
      'In NotificationSettings, pass the button as a prop value: `<Card title="Notifications" actions={<button>Save</button>}>` and nest the label inside.',
    ],
    explanation: code`
      \`children\` is one slot; any other prop can be a second one, because JSX is just a value you can pass
      around. Card decides where each slot goes, and the caller decides what fills it. \`{actions && ...}\`
      skips the group when the prop is missing (\`undefined\` renders nothing). The most common wrong approach
      is putting the Save button in the children next to the checkbox: it renders, but the layout decision
      leaks to every caller and the button is no longer in the actions group.
    `,
  }),
];

const TASKS = `[{ id: 't1', title: 'Write tests', done: false }, { id: 't2', title: 'Fix login', done: true }]`;

const TASK_LIST = code`
  export function TaskList({ loading, tasks }) {
    if (loading) return <p role="status">Loading tasks...</p>;
    if (tasks.length === 0) return <p>No tasks yet</p>;
    return (
      <ul aria-label="Tasks">
        {tasks.map((task) => (
          <li key={task.id}>{task.title}</li>
        ))}
      </ul>
    );
  }
`;

const conditionalRendering = [
  core({
    slug: 'task-list-states',
    title: 'Loading, empty and list states',
    skills: ['react-rendering'],
    prompt: code`
      Export \`TaskList({ loading, tasks })\` that renders exactly one of three states:

      1. \`loading\` is true: \`<p role="status">Loading tasks...</p>\` and nothing else.
      2. not loading and \`tasks\` is empty: \`<p>No tasks yet</p>\` and nothing else.
      3. otherwise: \`<ul aria-label="Tasks">\` with one \`<li>\` per task showing its \`title\` (key by \`id\`).

      Tasks look like \`{ id: 't1', title: 'Write tests', done: false }\`. The tests check
      \`getByRole('status')\`, \`getByText('No tasks yet')\`, \`getByRole('list', { name: 'Tasks' })\` and its
      list items, and that each state renders nothing from the other two (an empty list must not print \`0\`).
    `,
    starter: code`
      export function TaskList({ loading, tasks }) {
        return (
          <div>
            {loading && <p role="status">Loading tasks...</p>}
            {tasks.length && (
              <ul aria-label="Tasks">
                {tasks.map((task) => (
                  <li key={task.id}>{task.title}</li>
                ))}
              </ul>
            )}
          </div>
        );
      }
    `,
    solution: TASK_LIST,
    tests: [
      {
        name: 'loading shows only the status message',
        code: need('TaskList') + code`
          const view = rtl.render(h(mod.TaskList, { loading: true, tasks: ${TASKS} }));
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, 'Loading tasks...');
          absent(rtl.screen.queryByRole('list', { hidden: true }), 'do not render the list while loading');
          assert.equal(view.container.textContent, 'Loading tasks...');
          rtl.cleanup();
          const empty = rtl.render(h(mod.TaskList, { loading: true, tasks: [] }));
          assert.equal(empty.container.textContent, 'Loading tasks...', 'loading wins even when the list is still empty');
        `,
      },
      {
        name: 'an empty array shows the empty message and no stray 0',
        code: need('TaskList') + code`
          const view = rtl.render(h(mod.TaskList, { loading: false, tasks: [] }));
          assert.ok(rtl.screen.getByText('No tasks yet'));
          assert.equal(view.container.textContent, 'No tasks yet');
        `,
      },
      {
        name: 'tasks render as list items in a labelled list',
        code: need('TaskList') + code`
          rtl.render(h(mod.TaskList, { loading: false, tasks: ${TASKS} }));
          const list = rtl.screen.getByRole('list', { hidden: true, name: 'Tasks' });
          const items = rtl.within(list).getAllByRole('listitem', { hidden: true }).map((li) => li.textContent);
          assert.deepStrictEqual(items, ['Write tests', 'Fix login']);
          absent(rtl.screen.queryByRole('status', { hidden: true }));
          absent(rtl.screen.queryByText('No tasks yet'));
        `,
      },
    ],
    previewEntry: `<div><mod.TaskList loading tasks={[]} /><mod.TaskList loading={false} tasks={[]} /><mod.TaskList loading={false} tasks={${TASKS}} /></div>`,
    hints: [
      'Three states that never show together are easiest as early returns, checked in order.',
      'Check `loading` first, then `tasks.length === 0`, then render the list.',
      'Avoid `{tasks.length && ...}`: when the length is 0, React renders the number 0. Compare explicitly or return early.',
    ],
    explanation: code`
      Early returns make the three states mutually exclusive: the function stops at the first state that
      applies, so loading never shows a stale list and the empty message never appears next to items. The
      most common wrong approach is \`{tasks.length && <ul>...}\`: \`&&\` returns its left side when it is
      falsy, and React renders the number \`0\` as text (it skips only \`false\`, \`null\` and \`undefined\`).
      Stacking independent \`&&\` blocks also lets two states render at once.
    `,
  }),
  core({
    slug: 'task-list-error-state',
    title: 'Add an error state with a retry button',
    skills: ['react-rendering'],
    prompt: code`
      Extend \`TaskList\` to \`TaskList({ loading, error, tasks, onRetry })\` with a fourth state and a summary:

      - \`loading\` wins over everything: \`<p role="status">Loading tasks...</p>\`.
      - otherwise, if \`error\` is a non-empty string: \`<p role="alert">Could not load tasks: {error}</p>\`
        followed by a **Retry** button that calls \`onRetry\` when clicked. No list.
      - otherwise empty: \`No tasks yet\`, as before.
      - otherwise the list, as before, followed by \`<p>N of M done</p>\` (for the two sample tasks: **1 of 2 done**).

      The tests check \`getByRole('alert')\`, \`getByRole('button', { name: 'Retry' })\`, the order of
      precedence, and the summary text.
    `,
    starter: TASK_LIST,
    solution: code`
      export function TaskList({ loading, error, tasks, onRetry }) {
        if (loading) return <p role="status">Loading tasks...</p>;
        if (error) {
          return (
            <div>
              <p role="alert">Could not load tasks: {error}</p>
              <button onClick={onRetry}>Retry</button>
            </div>
          );
        }
        if (tasks.length === 0) return <p>No tasks yet</p>;
        const done = tasks.filter((task) => task.done).length;
        return (
          <div>
            <ul aria-label="Tasks">
              {tasks.map((task) => (
                <li key={task.id}>{task.title}</li>
              ))}
            </ul>
            <p>{done} of {tasks.length} done</p>
          </div>
        );
      }
    `,
    tests: [
      {
        name: 'an error shows the alert and no list',
        code: need('TaskList') + code`
          rtl.render(h(mod.TaskList, { loading: false, error: 'timeout', tasks: ${TASKS}, onRetry: () => {} }));
          assert.equal(rtl.screen.getByRole('alert', { hidden: true }).textContent, 'Could not load tasks: timeout');
          absent(rtl.screen.queryByRole('list', { hidden: true }));
        `,
      },
      {
        name: 'Retry calls onRetry',
        code: need('TaskList') + code`
          let calls = 0;
          rtl.render(h(mod.TaskList, { loading: false, error: 'timeout', tasks: [], onRetry: () => { calls++; } }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Retry' }));
          assert.equal(calls, 1);
        `,
      },
      {
        name: 'loading wins over an error',
        code: need('TaskList') + code`
          rtl.render(h(mod.TaskList, { loading: true, error: 'timeout', tasks: [], onRetry: () => {} }));
          assert.ok(rtl.screen.getByRole('status', { hidden: true }));
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
        `,
      },
      {
        name: 'the list shows a done summary',
        code: need('TaskList') + code`
          rtl.render(h(mod.TaskList, { loading: false, error: '', tasks: ${TASKS}, onRetry: () => {} }));
          assert.equal(rtl.screen.getAllByRole('listitem', { hidden: true }).length, 2);
          assert.ok(rtl.screen.getByText('1 of 2 done'));
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
        `,
      },
      {
        name: 'a single task is a list, not the empty state',
        code: need('TaskList') + code`
          rtl.render(h(mod.TaskList, { loading: false, error: '', tasks: [{ id: 't9', title: 'Ship it', done: true }], onRetry: () => {} }));
          assert.equal(rtl.screen.getAllByRole('listitem', { hidden: true }).length, 1);
          assert.ok(rtl.screen.getByText('1 of 1 done'));
          absent(rtl.screen.queryByText('No tasks yet'));
        `,
      },
    ],
    previewEntry: `<div><mod.TaskList loading={false} error="timeout" tasks={[]} onRetry={() => alert('retry')} /><mod.TaskList loading={false} error="" tasks={${TASKS}} /></div>`,
    hints: [
      'Add one more early return between the loading check and the empty check.',
      'An empty string is falsy, so `if (error)` covers both "no error" values.',
      'Count done tasks with `tasks.filter((t) => t.done).length`, and pass `onRetry` straight to `onClick`.',
    ],
    explanation: code`
      The order of the early returns is the precedence rule: loading first, then error, then empty, then
      data. Because each branch returns, no two states can render together. \`onClick={onRetry}\` hands React
      the function to call later. The most common wrong approach is \`onClick={onRetry()}\`, which calls the
      callback during render (and passes its return value, \`undefined\`, as the handler), so clicking does
      nothing and the parent's retry runs on every render instead.
    `,
  }),
];

const CONTACTS = `[{ id: 'c1', name: 'Ada' }, { id: 'c2', name: 'Grace' }, { id: 'c3', name: 'Linus' }]`;

const CONTACT_LIST = code`
  export function ContactList({ contacts }) {
    return (
      <ul aria-label="Contacts">
        {contacts.map((contact) => (
          <li key={contact.id}>
            {contact.name} <input aria-label={'Note for ' + contact.name} />
          </li>
        ))}
      </ul>
    );
  }
`;

const renderingLists = [
  core({
    slug: 'contact-list-keys',
    title: 'A list with stable keys',
    skills: ['react-rendering'],
    prompt: code`
      Export \`ContactList({ contacts })\`. It renders \`<ul aria-label="Contacts">\` with one \`<li>\` per
      contact: the name, a space, and an uncontrolled \`<input>\` labelled \`'Note for ' + name\` (for Ada:
      **Note for Ada**). Contacts look like \`{ id: 'c1', name: 'Ada' }\`.

      Each item needs a key that stays with its contact. The tests type a note into **Note for Ada**, then
      re-render with the contacts in a different order (and again with the same order) and check that the
      note is still in Ada's input. With index keys or keys made fresh on every render, the note ends up in
      the wrong row or disappears.
    `,
    starter: code`
      export function ContactList({ contacts }) {
        return (
          <ul aria-label="Contacts">
            {contacts.map((contact, index) => (
              <li key={index}>
                {contact.name} <input aria-label={'Note for ' + contact.name} />
              </li>
            ))}
          </ul>
        );
      }
    `,
    solution: CONTACT_LIST,
    tests: [
      {
        name: 'renders one list item per contact',
        code: need('ContactList') + code`
          rtl.render(h(mod.ContactList, { contacts: ${CONTACTS} }));
          const list = rtl.screen.getByRole('list', { hidden: true, name: 'Contacts' });
          assert.equal(rtl.within(list).getAllByRole('listitem', { hidden: true }).length, 3);
          assert.ok(rtl.screen.getByLabelText('Note for Grace'));
        `,
      },
      {
        name: 'a typed note stays with its contact when the order changes',
        code: need('ContactList') + code`
          const contacts = ${CONTACTS};
          const view = rtl.render(h(mod.ContactList, { contacts }));
          await user.type(rtl.screen.getByLabelText('Note for Ada'), 'call back');
          view.rerender(h(mod.ContactList, { contacts: [...contacts].reverse() }));
          assert.equal(rtl.screen.getByLabelText('Note for Ada').value, 'call back');
          assert.equal(rtl.screen.getByLabelText('Note for Linus').value, '');
        `,
      },
      {
        name: 'a typed note survives a re-render with the same contacts',
        code: need('ContactList') + code`
          const view = rtl.render(h(mod.ContactList, { contacts: ${CONTACTS} }));
          await user.type(rtl.screen.getByLabelText('Note for Grace'), 'lunch');
          view.rerender(h(mod.ContactList, { contacts: ${CONTACTS} }));
          assert.equal(rtl.screen.getByLabelText('Note for Grace').value, 'lunch');
        `,
      },
    ],
    previewEntry: `<mod.ContactList contacts={${CONTACTS}} />`,
    hints: [
      'The key tells React which item is which between renders. It must belong to the data, not to the position.',
      'Each contact already has a unique, stable `id`.',
      'Put the key on the outermost element returned from `map`: `<li key={contact.id}>`.',
    ],
    explanation: code`
      React matches old and new children by key. With \`key={contact.id}\`, Ada's \`<li>\` (and the input DOM
      node inside it, with whatever was typed) moves with Ada when the order changes. The most common wrong
      approach is \`key={index}\`: after reversing, position 0 is now Linus, React reuses the first row's DOM
      for him, and Ada's typed note shows up in Linus's row. \`key={Math.random()}\` is the other trap: every
      render gets new keys, so every row is thrown away and the note is lost.
    `,
  }),
  core({
    slug: 'contact-list-filter',
    title: 'Filter the list with a prop',
    skills: ['react-rendering', 'data-transformation'],
    prompt: code`
      Extend \`ContactList\` to \`ContactList({ contacts, query })\`:

      - show only contacts whose name contains \`query\`, ignoring case (\`'gr'\` matches Grace);
        an empty or missing query shows everyone,
      - after the list, a paragraph **Showing N of M** (for \`'gr'\` and three contacts: **Showing 1 of 3**),
      - when nothing matches, render \`<p>No contacts match</p>\` instead of the list (the summary still shows).

      Keys stay stable: a note typed into Grace's input must still be there after a query hides Ada.
      The tests use \`getByRole('list', { name: 'Contacts' })\`, the **Note for ...** textboxes and the
      summary text.
    `,
    starter: CONTACT_LIST,
    solution: code`
      export function ContactList({ contacts, query = '' }) {
        const needle = query.toLowerCase();
        const visible = contacts.filter((contact) => contact.name.toLowerCase().includes(needle));
        return (
          <div>
            {visible.length === 0 ? (
              <p>No contacts match</p>
            ) : (
              <ul aria-label="Contacts">
                {visible.map((contact) => (
                  <li key={contact.id}>
                    {contact.name} <input aria-label={'Note for ' + contact.name} />
                  </li>
                ))}
              </ul>
            )}
            <p>Showing {visible.length} of {contacts.length}</p>
          </div>
        );
      }
    `,
    tests: [
      {
        name: 'filters by name, ignoring case',
        code: need('ContactList') + code`
          rtl.render(h(mod.ContactList, { contacts: ${CONTACTS}, query: 'GR' }));
          const names = rtl.screen.getAllByRole('listitem', { hidden: true }).map((li) => li.textContent.trim());
          assert.deepStrictEqual(names, ['Grace']);
          assert.ok(rtl.screen.getByText('Showing 1 of 3'));
        `,
      },
      {
        name: 'no query shows everyone',
        code: need('ContactList') + code`
          rtl.render(h(mod.ContactList, { contacts: ${CONTACTS} }));
          assert.equal(rtl.screen.getAllByRole('listitem', { hidden: true }).length, 3);
          assert.ok(rtl.screen.getByText('Showing 3 of 3'));
        `,
      },
      {
        name: 'no match shows the empty message',
        code: need('ContactList') + code`
          rtl.render(h(mod.ContactList, { contacts: ${CONTACTS}, query: 'zz' }));
          absent(rtl.screen.queryByRole('list', { hidden: true }));
          assert.ok(rtl.screen.getByText('No contacts match'));
          assert.ok(rtl.screen.getByText('Showing 0 of 3'));
        `,
      },
      {
        name: 'a note stays with its contact when the filter hides rows above it',
        code: need('ContactList') + code`
          const view = rtl.render(h(mod.ContactList, { contacts: ${CONTACTS}, query: '' }));
          await user.type(rtl.screen.getByLabelText('Note for Grace'), 'lunch');
          view.rerender(h(mod.ContactList, { contacts: ${CONTACTS}, query: 'r' }));
          absent(rtl.screen.queryByLabelText('Note for Ada'));
          assert.equal(rtl.screen.getByLabelText('Note for Grace').value, 'lunch');
        `,
      },
    ],
    previewEntry: `<mod.ContactList contacts={${CONTACTS}} query="a" />`,
    hints: [
      'Compute the visible contacts during render with `filter`; do not keep a second copy in state.',
      'Lower-case both sides before `includes`, and give `query` a default of `\'\'`.',
      'Map over the filtered array with the same `key={contact.id}`, and choose between the list and the empty message with a ternary.',
    ],
    explanation: code`
      The visible list is derived from two props on every render, so it is always in sync with them. Because
      the key is still the contact's id, hiding Ada does not shift Grace's row: React keeps Grace's \`<li>\` and
      its input, and removes only Ada's. The most common wrong approach is filtering and then keying by index:
      with Ada hidden, Grace moves to index 0, React reuses Ada's old row for her, and the note lands on the
      wrong contact or vanishes.
    `,
  }),
];

const COUNTER = code`
  import { useState } from 'react';

  export function Counter({ start = 0 }) {
    const [count, setCount] = useState(start);
    return (
      <div>
        <p>Count: {count}</p>
        <button onClick={() => setCount(count - 1)}>Decrement</button>
        <button onClick={() => setCount(count + 1)}>Increment</button>
        <button onClick={() => setCount(start)}>Reset</button>
      </div>
    );
  }
`;

const eventsAndUpdates = [
  core({
    slug: 'counter-component',
    title: 'Counter with state',
    skills: ['state-management'],
    prompt: code`
      Export \`Counter({ start })\` (start defaults to 0). It renders a paragraph **Count: N** and three
      buttons: **Decrement**, **Increment** and **Reset** (back to \`start\`).

      The tests click the buttons with \`userEvent\` and read \`getByText('Count: 2')\` and so on.
    `,
    starter: code`
      import { useState } from 'react';

      export function Counter({ start = 0 }) {
        let count = start;
        return (
          <div>
            <p>Count: {count}</p>
            <button onClick={() => { count = count - 1; }}>Decrement</button>
            <button onClick={() => { count = count + 1; }}>Increment</button>
            <button>Reset</button>
          </div>
        );
      }
    `,
    solution: COUNTER,
    tests: [
      {
        name: 'starts at the start prop (0 by default)',
        code: need('Counter') + code`
          rtl.render(h(mod.Counter));
          assert.ok(rtl.screen.getByText('Count: 0'));
          rtl.cleanup();
          rtl.render(h(mod.Counter, { start: 5 }));
          assert.ok(rtl.screen.getByText('Count: 5'));
        `,
      },
      {
        name: 'Increment and Decrement change the count',
        code: need('Counter') + code`
          rtl.render(h(mod.Counter));
          const inc = rtl.screen.getByRole('button', { hidden: true, name: 'Increment' });
          await user.click(inc);
          await user.click(inc);
          assert.ok(rtl.screen.getByText('Count: 2'));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Decrement' }));
          assert.ok(rtl.screen.getByText('Count: 1'));
        `,
      },
      {
        name: 'Reset goes back to start',
        code: need('Counter') + code`
          rtl.render(h(mod.Counter, { start: 3 }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Increment' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Reset' }));
          assert.ok(rtl.screen.getByText('Count: 3'));
        `,
      },
    ],
    hints: [
      'A local variable is recreated on every render, and changing it does not ask React to render again.',
      'Keep the count in `useState(start)`; the setter schedules a new render with the new value.',
      'Each button gets a function, not a call: `onClick={() => setCount(count + 1)}`.',
    ],
    explanation: code`
      \`useState\` keeps the value between renders and its setter tells React to render again with the new
      value, which is what updates the paragraph. The starter's \`let count\` changes a local that vanishes at
      the next render, and nothing triggers that render anyway. The other common wrong approach is
      \`onClick={setCount(count + 1)}\`: it calls the setter during render, which schedules another render,
      which calls it again, and React stops with "Too many re-renders".
    `,
  }),
  core({
    slug: 'counter-lock-toggle',
    title: 'Add a lock toggle',
    skills: ['state-management'],
    prompt: code`
      Extend your \`Counter\` with a toggle button named **Lock**. It is a toggle button, so its name stays
      **Lock** and its state is in \`aria-pressed\` (\`"false"\` when unlocked, \`"true"\` when locked). Clicking
      it flips the state.

      While locked, **Decrement**, **Increment** and **Reset** are \`disabled\` and the count cannot change.
      Unlocking enables them again and the count is where it was.

      The tests use \`getByRole('button', { name: 'Lock' })\`, read \`aria-pressed\`, and check the
      \`disabled\` property of the other buttons.
    `,
    starter: COUNTER,
    solution: code`
      import { useState } from 'react';

      export function Counter({ start = 0 }) {
        const [count, setCount] = useState(start);
        const [locked, setLocked] = useState(false);
        return (
          <div>
            <p>Count: {count}</p>
            <button disabled={locked} onClick={() => setCount(count - 1)}>Decrement</button>
            <button disabled={locked} onClick={() => setCount(count + 1)}>Increment</button>
            <button disabled={locked} onClick={() => setCount(start)}>Reset</button>
            <button aria-pressed={locked} onClick={() => setLocked(!locked)}>Lock</button>
          </div>
        );
      }
    `,
    tests: [
      {
        name: 'Lock starts unpressed and toggles aria-pressed',
        code: need('Counter') + code`
          rtl.render(h(mod.Counter));
          const lock = rtl.screen.getByRole('button', { hidden: true, name: 'Lock' });
          assert.equal(lock.getAttribute('aria-pressed'), 'false');
          await user.click(lock);
          assert.equal(rtl.screen.getByRole('button', { hidden: true, name: 'Lock' }).getAttribute('aria-pressed'), 'true');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Lock' }));
          assert.equal(rtl.screen.getByRole('button', { hidden: true, name: 'Lock' }).getAttribute('aria-pressed'), 'false');
        `,
      },
      {
        name: 'locking disables the other buttons',
        code: need('Counter') + code`
          rtl.render(h(mod.Counter));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Lock' }));
          for (const name of ['Decrement', 'Increment', 'Reset'])
            assert.equal(rtl.screen.getByRole('button', { hidden: true, name }).disabled, true, name + ' should be disabled while locked');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Increment' }));
          assert.ok(rtl.screen.getByText('Count: 0'));
        `,
      },
      {
        name: 'unlocking keeps the count and enables the buttons',
        code: need('Counter') + code`
          rtl.render(h(mod.Counter, { start: 2 }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Increment' }));
          const lock = rtl.screen.getByRole('button', { hidden: true, name: 'Lock' });
          await user.click(lock);
          await user.click(lock);
          assert.equal(rtl.screen.getByRole('button', { hidden: true, name: 'Increment' }).disabled, false);
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Increment' }));
          assert.ok(rtl.screen.getByText('Count: 4'));
        `,
      },
    ],
    hints: [
      'The lock is a second, independent piece of state: a boolean.',
      'Flip it with `setLocked(!locked)`, and pass it to `aria-pressed` and to each button\'s `disabled`.',
      'React renders `aria-pressed={locked}` as the string "true" or "false", which is what the toggle-button pattern needs.',
    ],
    explanation: code`
      Two \`useState\` calls hold two independent values; clicking Lock changes only \`locked\`, so the count is
      untouched. The rendered buttons are a function of that state: \`disabled={locked}\` and
      \`aria-pressed={locked}\` follow it on every render. The most common wrong approach is changing the label
      (Lock / Unlock) as well as or instead of \`aria-pressed\`: a screen reader then announces a different
      button each time, and a test or user looking for the Lock button no longer finds it.
    `,
  }),
];

const EMAIL_FORM = code`
  import { useState } from 'react';

  const isEmail = (value) => /^[^@ ]+@[^@ ]+$/.test(value);

  export function EmailForm({ onSubmit }) {
    const [email, setEmail] = useState('');
    const valid = isEmail(email);
    function handleSubmit(event) {
      event.preventDefault();
      if (!valid) return;
      onSubmit(email);
      setEmail('');
    }
    return (
      <form aria-label="Subscribe" onSubmit={handleSubmit}>
        <label>
          Email <input value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        {email !== '' && !valid && <p role="alert">Enter a valid email</p>}
        <button type="submit" disabled={!valid}>Subscribe</button>
      </form>
    );
  }
`;

const controlledFormsLogic = [
  core({
    slug: 'email-form-controlled',
    title: 'Controlled input with validation',
    skills: ['forms', 'crud-validation'],
    prompt: code`
      Export \`EmailForm({ onSubmit })\`: a \`<form aria-label="Subscribe">\` with

      - a controlled text input labelled **Email** (\`<label>Email <input ... /></label>\`), its value in state,
      - a paragraph \`<p role="alert">Enter a valid email</p>\` shown only while the field is non-empty and
        invalid (valid = one \`@\` with non-space text on both sides, e.g. \`a@b.co\`),
      - a submit button **Subscribe** that is \`disabled\` while the email is invalid (including empty).

      Submitting calls \`onSubmit(email)\` once with the typed value, does not reload the page, and clears
      the field. The tests use \`getByLabelText('Email')\`, \`getByRole('alert')\` and
      \`getByRole('button', { name: 'Subscribe' })\`.
    `,
    starter: code`
      export function EmailForm({ onSubmit }) {
        return (
          <form aria-label="Subscribe">
            <label>
              Email <input />
            </label>
            <button type="submit">Subscribe</button>
          </form>
        );
      }
    `,
    solution: EMAIL_FORM,
    tests: [
      {
        name: 'starts empty with no message and a disabled button',
        code: need('EmailForm') + code`
          rtl.render(h(mod.EmailForm, { onSubmit: () => {} }));
          assert.equal(rtl.screen.getByLabelText('Email').value, '');
          absent(rtl.screen.queryByRole('alert', { hidden: true }), 'no message before the user types');
          assert.equal(rtl.screen.getByRole('button', { hidden: true, name: 'Subscribe' }).disabled, true);
        `,
      },
      {
        name: 'an invalid value shows the message and keeps the button disabled',
        code: need('EmailForm') + code`
          rtl.render(h(mod.EmailForm, { onSubmit: () => {} }));
          await user.type(rtl.screen.getByLabelText('Email'), 'ada');
          assert.equal(rtl.screen.getByRole('alert', { hidden: true }).textContent, 'Enter a valid email');
          assert.equal(rtl.screen.getByRole('button', { hidden: true, name: 'Subscribe' }).disabled, true);
        `,
      },
      {
        name: 'a valid value hides the message and enables the button',
        code: need('EmailForm') + code`
          rtl.render(h(mod.EmailForm, { onSubmit: () => {} }));
          await user.type(rtl.screen.getByLabelText('Email'), 'ada@x.io');
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
          assert.equal(rtl.screen.getByRole('button', { hidden: true, name: 'Subscribe' }).disabled, false);
        `,
      },
      {
        name: 'submitting calls onSubmit with the value and clears the field',
        code: need('EmailForm') + code`
          const sent = [];
          rtl.render(h(mod.EmailForm, { onSubmit: (value) => sent.push(value) }));
          const input = rtl.screen.getByLabelText('Email');
          await user.type(input, 'ada@x.io{Enter}');
          assert.deepStrictEqual(sent, ['ada@x.io']);
          assert.equal(rtl.screen.getByLabelText('Email').value, '');
        `,
      },
    ],
    previewEntry: `<mod.EmailForm onSubmit={(email) => alert('Subscribed ' + email)} />`,
    hints: [
      'Controlled means React state is the source of truth: `value={email}` plus an `onChange` that sets it.',
      'Compute `valid` from the current state during render, then use it for both the message and `disabled`.',
      'In the form\'s `onSubmit`, call `event.preventDefault()`, then `onSubmit(email)` and `setEmail(\'\')`.',
    ],
    explanation: code`
      The input's value comes from state and every keystroke goes through \`onChange\` into state, so the
      component always knows the current text. Validity is derived from that text during render, which keeps
      the message and the disabled button in agreement with no extra state. \`preventDefault\` stops the
      browser's page reload. The most common wrong approach is \`value={email}\` without \`onChange\`: React
      forces the field back to the state value, so typing does nothing (and React warns about a read-only
      field). Storing \`isValid\` in its own \`useState\` is the other trap: it lags one keystroke behind.
    `,
  }),
  core({
    slug: 'signup-form-touched',
    title: 'Two fields, errors after blur',
    skills: ['forms', 'crud-validation'],
    prompt: code`
      Export \`SignupForm({ onSubmit })\`: a \`<form aria-label="Sign up">\` with two controlled fields and a
      **Create account** submit button.

      | Field | Label | Rule | Message |
      |---|---|---|---|
      | email (text input) | **Email** | one \`@\` with text on both sides | \`Enter a valid email\` |
      | password (\`type="password"\`) | **Password** | at least 8 characters | \`Use at least 8 characters\` |

      - A field's message is a \`<p role="alert">\` shown only after that field has been **blurred** once
        (touched) and while it is invalid. Typing in the email field alone shows no message yet.
      - **Create account** is disabled until both fields are valid.
      - Submitting calls \`onSubmit({ email, password })\` once and does not reload the page.

      The tests use \`getByLabelText('Email')\`, \`getByLabelText('Password')\`, \`getAllByRole('alert')\`, and
      \`userEvent.tab()\` to blur.
    `,
    starter: EMAIL_FORM,
    solution: code`
      import { useState } from 'react';

      const RULES = {
        email: (value) => (/^[^@ ]+@[^@ ]+$/.test(value) ? '' : 'Enter a valid email'),
        password: (value) => (value.length >= 8 ? '' : 'Use at least 8 characters'),
      };

      export function SignupForm({ onSubmit }) {
        const [values, setValues] = useState({ email: '', password: '' });
        const [touched, setTouched] = useState({ email: false, password: false });
        const errors = { email: RULES.email(values.email), password: RULES.password(values.password) };
        const canSubmit = !errors.email && !errors.password;

        const change = (field) => (event) => setValues({ ...values, [field]: event.target.value });
        const blur = (field) => () => setTouched({ ...touched, [field]: true });

        function handleSubmit(event) {
          event.preventDefault();
          if (canSubmit) onSubmit({ ...values });
        }

        return (
          <form aria-label="Sign up" onSubmit={handleSubmit}>
            <label>
              Email <input value={values.email} onChange={change('email')} onBlur={blur('email')} />
            </label>
            {touched.email && errors.email && <p role="alert">{errors.email}</p>}
            <label>
              Password <input type="password" value={values.password} onChange={change('password')} onBlur={blur('password')} />
            </label>
            {touched.password && errors.password && <p role="alert">{errors.password}</p>}
            <button type="submit" disabled={!canSubmit}>Create account</button>
          </form>
        );
      }
    `,
    tests: [
      {
        name: 'no messages before a field is blurred',
        code: need('SignupForm') + code`
          rtl.render(h(mod.SignupForm, { onSubmit: () => {} }));
          await user.type(rtl.screen.getByLabelText('Email'), 'ada');
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
          assert.equal(rtl.screen.getByRole('button', { hidden: true, name: 'Create account' }).disabled, true);
        `,
      },
      {
        name: 'blurring an invalid field shows only its message',
        code: need('SignupForm') + code`
          rtl.render(h(mod.SignupForm, { onSubmit: () => {} }));
          await user.type(rtl.screen.getByLabelText('Email'), 'ada');
          await user.tab();
          const alerts = rtl.screen.getAllByRole('alert', { hidden: true }).map((p) => p.textContent);
          assert.deepStrictEqual(alerts, ['Enter a valid email']);
        `,
      },
      {
        name: 'a short password shows its message after blur, and fixing it hides it',
        code: need('SignupForm') + code`
          rtl.render(h(mod.SignupForm, { onSubmit: () => {} }));
          const password = rtl.screen.getByLabelText('Password');
          await user.type(password, 'short');
          await user.tab();
          assert.deepStrictEqual(rtl.screen.getAllByRole('alert', { hidden: true }).map((p) => p.textContent), ['Use at least 8 characters']);
          await user.type(password, 'er!!');
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
        `,
      },
      {
        name: 'both valid enables submit, which sends both values',
        code: need('SignupForm') + code`
          const sent = [];
          rtl.render(h(mod.SignupForm, { onSubmit: (v) => sent.push(v) }));
          await user.type(rtl.screen.getByLabelText('Email'), 'a@b.co');
          await user.type(rtl.screen.getByLabelText('Password'), 'pass1234');
          const button = rtl.screen.getByRole('button', { hidden: true, name: 'Create account' });
          assert.equal(button.disabled, false);
          await user.click(button);
          assert.deepStrictEqual(sent, [{ email: 'a@b.co', password: 'pass1234' }]);
        `,
      },
    ],
    previewEntry: `<mod.SignupForm onSubmit={(v) => alert(JSON.stringify(v))} />`,
    hints: [
      'You need two kinds of state per field: the value, and whether the field has been touched.',
      'Keep `values` and `touched` as objects; set `touched[field]` in `onBlur`. Derive the errors from `values` during render.',
      'Show a message with `{touched.email && errors.email && <p role="alert">{errors.email}</p>}`; disable submit with `disabled={!canSubmit}`.',
    ],
    explanation: code`
      Values and touched flags are the only state; errors and \`canSubmit\` are computed from them on every
      render, so they can never disagree with what is on screen. Gating each message on \`touched\` avoids
      shouting at the user while they are still typing their first character. Updates copy the object
      (\`{ ...values, [field]: value }\`) so React sees a new value. The most common wrong approach is
      storing \`errors\` in state and updating it in \`onChange\`: it is easy to forget a path (the password
      check when only the email changed) and the message goes stale.
    `,
  }),
];

export default {
  'elements-and-jsx': elementsAndJsx,
  'components-and-props': componentsAndProps,
  'composition-and-children': compositionAndChildren,
  'conditional-rendering': conditionalRendering,
  'rendering-lists': renderingLists,
  'events-and-updates': eventsAndUpdates,
  'controlled-forms-logic': controlledFormsLogic,
};
