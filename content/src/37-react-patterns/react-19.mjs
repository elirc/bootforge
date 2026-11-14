// React 19, Server Components and Server Functions (wave 15, review B-11/B-13). The grader runs React 18, so
// React 19 APIs and the server/client boundary are taught as concepts (quizzes, worked examples, explain-backs);
// the code items are the React 18 equivalent on a real component and a pure check of the boundary rules.
import { lesson, module_, quiz, flashcard, spotEx, stepsEx, code } from '../_lib.mjs';
import { tested } from './_kit.mjs';
import { core, explain, need, DEFER } from './real.mjs';

// ---------------------------------------------------------------- Lesson 1: actions and forms

const SUBSCRIBE = code`
  import { useState } from 'react';

  export function SubscribeForm({ subscribe }) {
    const [result, setResult] = useState({ state: 'idle', message: '' });
    const pending = result.state === 'pending';

    async function handleSubmit(event) {
      event.preventDefault();
      if (pending) return;
      const form = event.currentTarget;
      const email = form.elements.email.value.trim();
      setResult({ state: 'pending', message: '' });
      try {
        await subscribe(email);
        setResult({ state: 'done', message: 'Subscribed ' + email });
        form.reset();
      } catch (err) {
        setResult({ state: 'error', message: err.message });
      }
    }

    return (
      <form aria-label="Newsletter" onSubmit={handleSubmit}>
        <label>
          Email <input name="email" defaultValue="" />
        </label>
        <button type="submit" disabled={pending}>{pending ? 'Subscribing…' : 'Subscribe'}</button>
        {result.state === 'error' ? <p role="alert">{result.message}</p> : null}
        {result.state === 'done' ? <p role="status">{result.message}</p> : null}
      </form>
    );
  }
`;

const FORM_API = DEFER + `process.on('unhandledRejection', () => {});
const emails = [];\nconst replies = [];\nconst subscribe = (email) => { emails.push(email); const d = defer(); replies.push(d); return d.promise; };\nconst field = () => rtl.screen.getByLabelText('Email');\n`;

const actions = lesson('actions-forms', 'Form Actions, useActionState and useOptimistic', `
## React 19 turns "submit, wait, show the result" into an Action

Almost every CRUD form has the same state: is it submitting, did it fail and why, did it succeed. In React 18 you write that by hand. React 19 names the pattern an **Action**: an async function run inside a transition, with the pending state tracked for you.

### Worked example: the same form twice

\`\`\`jsx
// React 18: you own every piece of state.
function Subscribe({ subscribe }) {
  const [result, setResult] = useState({ state: 'idle' });
  async function handleSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;                          // 1. read before any await
    setResult({ state: 'pending' });
    try {
      await subscribe(new FormData(form).get('email'));
      setResult({ state: 'done' });
      form.reset();                                        // 2. clear the field yourself
    } catch (err) {
      setResult({ state: 'error', message: err.message }); // 3. keep what was typed
    }
  }
  return <form onSubmit={handleSubmit}>…<button disabled={result.state === 'pending'}>Subscribe</button></form>;
}

// React 19: the form calls an action; React tracks pending.
function Subscribe({ subscribe }) {
  const [state, formAction, isPending] = useActionState(async (previous, formData) => {
    try { await subscribe(formData.get('email')); return { error: null }; }
    catch (err) { return { error: err.message }; }
  }, { error: null });
  return (
    <form action={formAction}>
      <input name="email" />
      <button disabled={isPending}>Subscribe</button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
\`\`\`

1. React clears \`event.currentTarget\` once the handler returns, so after an \`await\` it is \`null\`: save the form first.
2. With \`<form action={fn}>\`, React 19 resets uncontrolled fields after a successful action automatically.
3. \`useActionState(action, initialState)\` returns \`[state, formAction, isPending]\`: the action's last return value, the function to pass to \`action\`, and whether it is running.

Two more React 19 pieces: \`useFormStatus()\` lets a child component (a shared \`<SubmitButton>\`) read \`{ pending }\` of the **parent** \`<form>\` without props, and \`useOptimistic\` (previous module) shows a temporary value while an Action runs. Some React 19 APIs are in the box; others come from your framework. The grader in this course runs React 18, so the exercise is the hand-written version.

### Common mistakes

- Reading \`e.currentTarget\` (or \`e.target.form\`) after an \`await\`.
- Not disabling the button while pending, so a double click submits twice.
- Clearing the form on failure, so the user has to retype.
- Using \`useFormStatus\` in the same component that renders the \`<form>\`: it reads the parent form, so it must be in a child.
`, [
  quiz({
    slug: 'quiz-use-action-state',
    prompt: 'In React 19, `const [a, b, c] = useActionState(saveTask, { error: null })`. What are `a`, `b` and `c`?',
    options: [
      'The current state, the action to pass to the form, and whether it is pending',
      'The form element, the submit handler, and the last error the action threw',
      'The pending flag, the state from the server, and a function that resets the form',
      'The FormData, the parsed fields, and the promise that the action returned',
    ],
    answer: 0,
    hints: ['The initial value `{ error: null }` is what `a` holds before the first submit.'],
    explanation: '`useActionState` returns `[state, formAction, isPending]`. `state` starts as the initial value and then becomes whatever the action returned last; `formAction` goes into `<form action={formAction}>` (or a button\'s `formAction`); `isPending` is true while the action runs.',
    skills: ['forms', 'react-hooks'],
  }),
  quiz({
    slug: 'quiz-form-status-placement',
    prompt: 'A shared `<SubmitButton>` calls React 19\'s `useFormStatus()` to disable itself while the form submits. Where must it be rendered for `pending` to work?',
    options: [
      'Inside the `<form>` whose status it should read',
      'Anywhere on the page, since the status is global to the app',
      'In the component that renders the form, before the JSX return',
      'Outside the form, next to it, wrapped in a Suspense boundary',
    ],
    answer: 0,
    hints: ['The hook reads the status of "my form". Which form is that for a component?'],
    explanation: '`useFormStatus` reads the status of the nearest parent `<form>`, like context. Called in the component that renders the form, or outside it, there is no parent form and `pending` stays `false`. That is why it is used in small child components such as a submit button.',
    skills: ['forms'],
  }),
  stepsEx({
    slug: 'worked-submit-lifecycle',
    title: 'One submit, from click to result',
    tier: 'core',
    prompt: 'A newsletter form uses the React 18 handler from the lesson. The user types `ada@example.com` and clicks **Subscribe**; the server takes 400 ms.',
    steps: [
      { text: 'The click fires \`submit\`. The handler calls \`preventDefault()\`, saves \`form = e.currentTarget\`, reads the email from \`FormData\`, and sets the state to pending.',
        question: 'During the 400 ms, what should the button look like?', options: ['Disabled, reading **Subscribing…**', 'Enabled, so the user can retry at once', 'Hidden until the response arrives'], answer: 0 },
      { text: 'Pending state drives the button: disabled, with a label that says what is happening. A second click now does nothing.',
        question: 'The server rejects the email as already subscribed. What should happen to the input?', options: ['Clear it so the user can type a new address', 'Keep the typed email and show the message', 'Reload the page to reset the form'], answer: 1 },
      { text: 'On failure keep what the user typed and show the error in an alert. They can fix a typo and submit again.',
        question: 'On success, which line clears the field: `form.reset()` or `e.currentTarget.reset()`?', options: ['`form.reset()`, saved before the `await`', '`e.currentTarget.reset()`, since it is the same form', 'Neither: React 18 clears it automatically'], answer: 0 },
      { text: 'After the `await`, React has already set `e.currentTarget` to `null`, so only the saved `form` still points at the element. In React 19, a form action resets uncontrolled fields after success without this line.' },
    ],
    hints: ['Pending, error and success are three different screens. What does each one need?'],
    explanation: 'This is the state `useActionState` manages for you in React 19: pending while the action runs, the action\'s result afterwards. Writing it once by hand makes the hook\'s return values obvious.',
    skills: ['forms', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-current-target-after-await',
    title: 'The form that never clears',
    prompt: 'Subscribing works (the server gets the email), but the field keeps the address and the console shows `TypeError: Cannot read properties of null (reading \'reset\')`. Click the line that has to change.',
    code: code`
      async function handleSubmit(e) {
        e.preventDefault();
        const email = new FormData(e.currentTarget).get('email');
        setPending(true);
        try {
          await subscribe(email);
          e.currentTarget.reset();
        } finally {
          setPending(false);
        }
      }`,
    bugLines: [7],
    hints: ['Which value does React change once the event handler has returned?'],
    explanation: 'React sets `event.currentTarget` only while it dispatches the event and clears it afterwards. Line 7 runs after the `await`, when the handler has already returned, so `e.currentTarget` is `null`. Save `const form = e.currentTarget` before the `await` and call `form.reset()`.',
    skills: ['debugging', 'forms'],
  }),
  core({
    slug: 'subscribe-form-pending',
    title: 'Pending, error and success by hand (React 18)',
    skills: ['forms', 'async-control-flow'],
    prompt: code`
      Real React 18, so no form actions: write by hand what React 19's \`useActionState\` would give you.
      Export \`SubscribeForm({ subscribe })\`, where \`subscribe(email)\` returns a promise.

      - \`<form aria-label="Newsletter">\` with an **uncontrolled** input \`name="email"\` labelled **Email** and a
        submit button **Subscribe**.
      - On submit, call \`subscribe\` with the trimmed email once. While it runs, the button reads
        **Subscribing…** and is disabled, so a second click sends nothing.
      - On failure, show \`<p role="alert">{error message}</p>\` and keep what was typed.
      - On success, show \`<p role="status">Subscribed {email}</p>\` and clear the input.

      The starter submits the page the browser way and never shows a result.
    `,
    starter: code`
      import { useState } from 'react';

      export function SubscribeForm({ subscribe }) {
        const [pending, setPending] = useState(false);

        async function handleSubmit(event) {
          setPending(true);
          await subscribe(event.currentTarget.elements.email.value);
          setPending(false);
        }

        return (
          <form aria-label="Newsletter" onSubmit={handleSubmit}>
            <label>
              Email <input name="email" defaultValue="" />
            </label>
            <button type="submit">Subscribe</button>
          </form>
        );
      }
    `,
    solution: SUBSCRIBE,
    tests: [
      {
        name: 'submitting shows a disabled pending button',
        code: need('SubscribeForm') + FORM_API + code`
          rtl.render(h(mod.SubscribeForm, { subscribe }));
          await user.type(field(), '  ada@example.com ');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Subscribe' }));
          assert.deepStrictEqual(emails, ['ada@example.com']);
          assert.equal(rtl.screen.getByRole('button', { hidden: true, name: 'Subscribing…' }).disabled, true);
        `,
      },
      {
        name: 'a double click submits once',
        code: need('SubscribeForm') + FORM_API + code`
          rtl.render(h(mod.SubscribeForm, { subscribe }));
          await user.type(field(), 'bo@example.com');
          await user.dblClick(rtl.screen.getByRole('button', { hidden: true, name: 'Subscribe' }));
          assert.deepStrictEqual(emails, ['bo@example.com']);
        `,
      },
      {
        name: 'a failure shows the message and keeps the input',
        code: need('SubscribeForm') + FORM_API + code`
          rtl.render(h(mod.SubscribeForm, { subscribe }));
          await user.type(field(), 'cy@example');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Subscribe' }));
          await rtl.act(async () => { replies[0].reject(new Error('That email address looks incomplete')); });
          assert.equal(rtl.screen.getByRole('alert', { hidden: true }).textContent, 'That email address looks incomplete');
          assert.equal(field().value, 'cy@example');
          assert.equal(rtl.screen.getByRole('button', { hidden: true, name: 'Subscribe' }).disabled, false);
        `,
      },
      {
        name: 'success confirms and clears the input',
        code: need('SubscribeForm') + FORM_API + code`
          rtl.render(h(mod.SubscribeForm, { subscribe }));
          await user.type(field(), 'di@example.com');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Subscribe' }));
          await rtl.act(async () => { replies[0].resolve(); });
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, 'Subscribed di@example.com');
          assert.equal(field().value, '');
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
        `,
      },
    ],
    previewEntry: `<mod.SubscribeForm subscribe={() => new Promise((r) => setTimeout(r, 800))} />`,
    hints: [
      'Call `event.preventDefault()` first, then save `const form = event.currentTarget` before any `await`; read the field with `form.elements.email.value`.',
      'One state value can hold the whole result: `{ state: \'idle\' | \'pending\' | \'error\' | \'done\', message }`.',
      'Disable the button while pending; on success call `form.reset()`, on failure leave the field alone.',
    ],
    explanation: code`
      The form is uncontrolled, so the handler reads the field at submit time (\`form.elements.email.value\`, or
      \`new FormData(form)\` in a browser) and \`form.reset()\` clears it,
      which is exactly what a React 19 form action does after success. One result state drives three views:
      a disabled **Subscribing…** button, an alert on failure, a status on success. The form element is saved
      before the \`await\` because React clears \`event.currentTarget\` when the handler returns. In React 19 the
      same component is \`useActionState\` plus \`<form action={formAction}>\`, and \`isPending\` replaces the
      pending branch of your state.
    `,
  }),
  explain({
    slug: 'explain-action-state',
    title: 'Explain it back: what useActionState replaces',
    skills: ['forms'],
    prompt: 'Your team is moving a form from React 18 to React 19\'s `useActionState`. Explain which state you wrote by hand in React 18 that the hook now manages, and one thing you still have to decide yourself.',
    model: 'In React 18 I tracked pending, the error and the success result in useState, disabled the button myself and reset the form after success. useActionState returns the last result of the action and an isPending flag, and a form action resets uncontrolled fields. I still decide what the action returns on failure and how errors are shown.',
    rubric: [
      ['manual-state', 'Names the hand-written state: pending flag, error/result state, disabling and resetting.'],
      ['hook-returns', 'Says useActionState returns the action\'s last result and an isPending flag (and the form action).'],
      ['still-yours', 'Names something still decided by the developer, such as the error shape, validation or messages.'],
    ],
    explanation: 'Actions remove plumbing, not decisions: validation, error messages and what to do on success are still product choices.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2: server components

const BOUNDARY_RULES = code`
  export function unserializableProps(props) {
    const bad = [];
    const visit = (value, path) => {
      if (value === null || value === undefined) return;
      const t = typeof value;
      if (t === 'string' || t === 'number' || t === 'boolean' || t === 'bigint') return;
      if (t === 'symbol') {
        if (Symbol.keyFor(value) === undefined) bad.push(path);
        return;
      }
      if (t === 'function') {
        bad.push(path);
        return;
      }
      if (value instanceof Date || value instanceof Promise) return;
      if (Array.isArray(value)) {
        value.forEach((v, i) => visit(v, path + '.' + i));
        return;
      }
      if (value instanceof Map) {
        for (const [k, v] of value) visit(v, path + '.' + String(k));
        return;
      }
      if (value instanceof Set) {
        [...value].forEach((v, i) => visit(v, path + '.' + i));
        return;
      }
      if (Object.getPrototypeOf(value) !== Object.prototype) {
        bad.push(path);
        return;
      }
      for (const [k, v] of Object.entries(value)) visit(v, path + '.' + k);
    };
    for (const [k, v] of Object.entries(props)) visit(v, k);
    return bad;
  }
`;

const serverComponents = lesson('server-components', 'Server Components and the Client Boundary', `
## Two kinds of component in one tree

With React Server Components (React 19, used through a framework such as Next.js), some components run **only on the server**. They can be \`async\`, read the database or the file system directly, and keep secrets out of the browser, but they have **no state, effects or event handlers**: they render once per request, and their output is sent to the browser as data (the "RSC payload"), not as code.

Interactive pieces are **Client Components**. A file that starts with the directive \`'use client'\` marks a boundary: that module, and everything it imports, is bundled for the browser and runs like the React you know (state, effects, \`onClick\`).

### Worked example: a task page split at the boundary

\`\`\`jsx
// app/projects/[id]/page.jsx: a Server Component (no directive)
export default async function ProjectPage({ params }) {
  const project = await db.projects.find(params.id);       // 1. data on the server
  const tasks = await db.tasks.forProject(params.id);
  return (
    <main>
      <h1>{project.name}</h1>
      <TaskFilter initialTasks={tasks}>                     {/* 2. props cross the boundary */}
        <ProjectStats projectId={project.id} />             {/* 3. server output as children */}
      </TaskFilter>
    </main>
  );
}

// TaskFilter.jsx
'use client';                                               // 4. the boundary
export function TaskFilter({ initialTasks, children }) {
  const [query, setQuery] = useState('');
  // ...
}
\`\`\`

1. The page reads the database directly: no API route, no \`useEffect\` fetch, no loading spinner for the first paint.
2. Props passed from a Server Component to a Client Component are **serialized**, so they must be serializable: strings, numbers, booleans, \`null\`, plain objects and arrays, \`Date\`, \`Map\`, \`Set\`, promises, JSX. Functions (other than Server Functions), class instances and unregistered symbols cannot cross.
3. A Client Component can render server output it receives as \`children\`; it just cannot *import* a Server Component.
4. Put \`'use client'\` as low in the tree as possible: only the interactive leaf needs to ship JavaScript.

### Server Functions (\`'use server'\`)

A function in a \`'use server'\` module can be passed to a Client Component or used as a form \`action\`; calling it from the browser sends a POST request to the server. That makes every Server Function a **public endpoint**: anyone can call it with any arguments, so it must authenticate the user, check that they may touch *this* record, and validate its input, exactly like an Express route.

### Common mistakes

- Adding \`'use client'\` to the whole page because one button needs \`onClick\`.
- Passing an event handler or a class instance (an ORM model) as a prop to a Client Component.
- Trusting that a Server Function is safe because the button that calls it is only shown to admins.
- Importing a server-only module (database, secrets) from a \`'use client'\` file, which tries to bundle it for the browser.
`, [
  quiz({
    slug: 'quiz-which-needs-client',
    prompt: 'In a Server Components app, which of these components needs the `\'use client\'` directive (or must be imported from a file that has it)?',
    options: [
      'A `LikeButton` that keeps a count in `useState` and handles `onClick`',
      'A `ProjectHeader` that awaits `db.projects.find(id)` and renders the project name',
      'A `TaskTable` that renders rows from a `tasks` prop as plain HTML',
      'A `Footer` that reads `process.env.APP_VERSION` and prints it as text',
    ],
    answer: 0,
    hints: ['Which of them needs to run in the browser after the page has loaded?'],
    explanation: 'State and event handlers only exist in the browser, so `LikeButton` must be a Client Component. Reading the database, rendering props to HTML, or reading a server environment variable all work in a Server Component, which also keeps the database code and the variable out of the browser bundle.',
    skills: ['react-rendering'],
  }),
  quiz({
    slug: 'quiz-server-function-auth',
    prompt: 'A Server Function `deleteProject(id)` is only called from a **Delete** button that the UI shows to admins. What must the function itself still do?',
    options: [
      'Check the session and this user\'s permission for the project',
      'Nothing extra, since only admins can see the button that calls it',
      'Read the admin flag that the client sends along as an argument',
      'Rate-limit the button by disabling it after the first click',
    ],
    answer: 0,
    hints: ['How does the browser call a Server Function? Could someone else send that request?'],
    explanation: 'Calling a Server Function is a POST request to your server, and anyone can send it with any `id`. Hiding the button is UX, not security. The function must read the session on the server, check that this user may delete this project, and validate the input; an admin flag sent by the client is just another argument an attacker controls.',
    skills: ['authorization'],
  }),
  stepsEx({
    slug: 'worked-move-boundary',
    title: 'Moving the client boundary down',
    tier: 'core',
    prompt: 'A product page has `\'use client\'` at the top because one **Add to cart** button needs `onClick`. The page also fetches the product and renders a long description and reviews.',
    steps: [
      { text: 'With the directive on the page file, the whole page and everything it imports is bundled for the browser, and the product must be fetched from the client (an effect or a client data library).',
        question: 'What is the smallest part that actually has to be a Client Component?', options: ['The **Add to cart** button and its state', 'The whole page, because it contains the button', 'The reviews list, because it is long'], answer: 0 },
      { text: 'Only the button needs browser JavaScript. Move it into `AddToCart.jsx` with `\'use client\'` at the top and remove the directive from the page.',
        question: 'The page now awaits `db.products.find(id)`. Which prop can it pass to `<AddToCart>`?', options: ['The whole ORM `product` model instance', 'The plain fields `{ id, price, inStock }`', 'A `formatPrice` function from a server utility'], answer: 1 },
      { text: 'Props cross the boundary as serialized data, so pass plain values. An ORM instance is a class instance with methods, and a function is not serializable (unless it is a Server Function).',
        question: 'What does the browser download for the description and reviews now?', options: ['Their component code plus the product data', 'Only their output, in the RSC payload', 'Nothing until the user scrolls to them'], answer: 1 },
      { text: 'Server Components send their result, not their code. The description and reviews cost no JavaScript in the browser; only `AddToCart` ships a bundle.' },
    ],
    hints: ['Ask of each part: does it need state, effects or event handlers?'],
    explanation: 'The boundary is a performance and security decision: everything above it stays on the server (data access, secrets, heavy rendering) and only interactive leaves become client code.',
    skills: ['react-rendering'],
  }),
  flashcard({
    slug: 'card-use-client',
    front: 'What does `\'use client\'` at the top of a file mean in a Server Components app?',
    back: 'It marks a boundary: that module and everything it imports become Client Components, bundled for the browser, where state, effects and event handlers work. Components without it (and not imported by such a file) are Server Components.',
    explanation: 'It does not mean "render only in the browser": Client Components are still rendered to HTML on the server for the first paint, then hydrated.',
  }),
  spotEx({
    slug: 'spot-server-function-idor',
    title: 'Anyone can delete anyone\'s task',
    prompt: 'This Server Function backs the **Delete** button on a user\'s own task list. A security review shows that any signed-in user can delete **another user\'s** task by calling it with that task\'s id. Click the line that has to change.',
    code: code`
      'use server';
      import { db } from './db.js';
      import { getSession } from './auth.js';

      export async function deleteTask(taskId) {
        const session = await getSession();
        if (!session) throw new Error('Not signed in');
        await db.tasks.delete({ where: { id: taskId } });
        revalidatePath('/tasks');
      }`,
    bugLines: [8],
    hints: ['The function checks that someone is signed in. Does it check whose task it is?'],
    explanation: 'Line 8 deletes by id alone. A Server Function is a public endpoint, so the delete must be scoped to the owner, for example `where: { id: taskId, ownerId: session.userId }`, and report "not found" when nothing matched. Authentication (line 7) is not authorization.',
    skills: ['debugging', 'authorization'],
  }),
  ({ ...tested({
    slug: 'unserializable-props',
    title: 'Which props cannot cross the boundary?',
    prompt: [
      'Before a Server Component renders a Client Component, React serializes its props. Export `unserializableProps(props)`, which returns the **paths** of the values that cannot cross, depth-first in property order.',
      '- Serializable: `string`, `number`, `boolean`, `bigint`, `null`, `undefined`, symbols registered with `Symbol.for`, `Date`, `Promise`, and arrays, `Map`s, `Set`s and **plain objects** (prototype `Object.prototype`) whose contents are serializable.',
      '- Not serializable: functions (Server Functions are the exception, but they do not appear here), unregistered symbols, class instances and null-prototype objects.',
      '- A path joins keys with dots. Array and `Set` items use their index, `Map` values use `String(key)`: `rows.1.render`, `byId.b`. Report a bad value\'s own path and do not look inside it.',
    ].join('\n'),
    fn: 'unserializableProps', params: 'props',
    starter: 'export function unserializableProps(props) {\n  // your code here\n  return [];\n}\n',
    sol: BOUNDARY_RULES,
    tests: [
      ['plain data passes', `const props = { title: 'Ship', count: 3, done: false, big: 10n, tags: ['a', 'b'], due: new Date(0), meta: { a: null, b: undefined }, kind: Symbol.for('task'), data: Promise.resolve(1) };
assert.deepStrictEqual(mod.unserializableProps(props), []);`],
      ['functions are reported, at any depth', `const props = { label: 'Save', onSelect() {}, actions: { save: () => {}, title: 'x' } };
assert.deepStrictEqual(mod.unserializableProps(props), ['onSelect', 'actions.save']);`],
      ['class instances and null-prototype objects are reported', `class Money { constructor(c) { this.cents = c; } }
const props = { price: new Money(500), owner: Object.create(null), plain: { cents: 500 } };
assert.deepStrictEqual(mod.unserializableProps(props), ['price', 'owner']);`],
      ['arrays, maps and sets are searched', `const props = { rows: [{ id: 1 }, { id: 2, render: () => null }], byId: new Map([['a', 1], ['b', () => 1]]), picked: new Set([1, Symbol('local')]) };
assert.deepStrictEqual(mod.unserializableProps(props), ['rows.1.render', 'byId.b', 'picked.1']);`],
      ['a bad value is reported once, not searched', `class Model { constructor() { this.save = () => {}; this.nested = { fn() {} }; } }
assert.deepStrictEqual(mod.unserializableProps({ task: new Model(), ok: [[1, [2, { deep: Symbol('x') }]]] }), ['task', 'ok.0.1.1.deep']);`],
    ],
    hints: [
      'Write `visit(value, path)` and handle the cases in order: primitives, symbols, functions, `Date`/`Promise`, arrays, `Map`, `Set`, then objects.',
      'A plain object has `Object.getPrototypeOf(value) === Object.prototype`; anything else that is still an object is a class instance or a null-prototype object.',
      '`Symbol.keyFor(s)` returns `undefined` for symbols not created with `Symbol.for`.',
    ],
    why: 'Server-to-client props travel as data in the RSC payload, so only values React knows how to rebuild in the browser may cross. Functions and class instances carry behaviour that cannot be sent, which is why passing an ORM model or an event handler from a Server Component is an error and why you pass plain fields instead.',
    skills: ['react-rendering', 'recursion'],
  }), tier: 'core' }),
  explain({
    slug: 'explain-client-boundary',
    title: 'Explain it back: the client boundary',
    skills: ['react-rendering'],
    prompt: 'A teammate puts `\'use client\'` at the top of every page "so hooks work everywhere". Explain what the directive actually does, and why you would put it only on the interactive leaves.',
    model: 'use client marks a module, and everything it imports, as Client Components that ship JavaScript to the browser and can use state and effects. Server Components above the boundary can read data directly and send only their output. Marking only interactive leaves keeps data access and secrets on the server and the browser bundle small.',
    rubric: [
      ['boundary', 'Says the directive makes that module and its imports Client Components bundled for the browser.'],
      ['server-benefit', 'Says Server Components can read data directly and send only rendered output, not code.'],
      ['leaves', 'Explains that putting it on leaves keeps bundles small and data or secrets on the server.'],
    ],
    explanation: 'The boundary works like an import graph cut: everything a client file imports is client code too, so one directive high in the tree pulls the whole subtree into the bundle.',
  }),
]);

export default module_('react-19-server', 'React 19 and Server Components (concepts)', [actions, serverComponents]);
