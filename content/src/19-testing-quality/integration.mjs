import { lesson, module_, quiz, writtenEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';

// Wave 15 (c13a, B-10): integration tests over real HTTP with a real SQLite database, React component tests with
// Testing Library (the learner writes them), and Playwright as concepts plus a review.

const explain = ({ slug, title, prompt, solution, rubric, hints = [], explanation, skills = ['testing'] }) =>
  writtenEx({ slug, title, prompt, solution, rubric: rubric.map(([id, label]) => ({ id, label })), hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

// ---------------------------------------------------------------- HTTP + SQLite

const TASKS_APP = code`
  import http from 'node:http';
  import { DatabaseSync } from 'node:sqlite';

  export function createDb() {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE tasks (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0)');
    return db;
  }

  const toTask = (r) => ({ id: r.id, title: r.title, done: r.done === 1 });

  export function createServer(db) {
    const send = (res, status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(body === undefined ? '' : JSON.stringify(body));
    };
    return http.createServer(async (req, res) => {
      const owner = req.headers['x-user'];
      if (!owner) return send(res, 401, { error: { code: 'UNAUTHENTICATED' } });
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const body = raw ? JSON.parse(raw) : {};
      const match = /^\\/tasks\\/(\\d+)$/.exec(req.url);
      if (req.method === 'POST' && req.url === '/tasks') {
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        if (!title) return send(res, 400, { error: { code: 'VALIDATION' } });
        const r = db.prepare('INSERT INTO tasks (owner, title) VALUES (?, ?)').run(owner, title);
        return send(res, 201, { data: { id: Number(r.lastInsertRowid), title, done: false } });
      }
      if (req.method === 'GET' && req.url === '/tasks') {
        const rows = db.prepare('SELECT id, title, done FROM tasks WHERE owner = ? ORDER BY id').all(owner);
        return send(res, 200, { data: rows.map(toTask) });
      }
      if (req.method === 'PATCH' && match) {
        const id = Number(match[1]);
        const r = db.prepare('UPDATE tasks SET done = ? WHERE id = ? AND owner = ?').run(body.done ? 1 : 0, id, owner);
        if (r.changes === 0) return send(res, 404, { error: { code: 'NOT_FOUND' } });
        return send(res, 200, { data: toTask(db.prepare('SELECT id, title, done FROM tasks WHERE id = ?').get(id)) });
      }
      if (req.method === 'DELETE' && match) {
        const r = db.prepare('DELETE FROM tasks WHERE id = ? AND owner = ?').run(Number(match[1]), owner);
        if (r.changes === 0) return send(res, 404, { error: { code: 'NOT_FOUND' } });
        return send(res, 204);
      }
      send(res, 404, { error: { code: 'NOT_FOUND' } });
    });
  }
`;

const PATCH_UPDATE = "const r = db.prepare('UPDATE tasks SET done = ? WHERE id = ? AND owner = ?').run(body.done ? 1 : 0, id, owner);";
const PATCH_NO_SAVE = TASKS_APP
  .replace(PATCH_UPDATE, "const r = { changes: db.prepare('SELECT id FROM tasks WHERE id = ? AND owner = ?').all(id, owner).length };")
  .replace("return send(res, 200, { data: toTask(db.prepare('SELECT id, title, done FROM tasks WHERE id = ?').get(id)) });",
    "return send(res, 200, { data: { ...toTask(db.prepare('SELECT id, title, done FROM tasks WHERE id = ?').get(id)), done: Boolean(body.done) } });");

const httpSqlite = lesson(
  'http-sqlite',
  'API tests over HTTP with a real SQLite database',
  `
## Retrieve first: test the assembled API over HTTP

[Express API: integration tests](/lesson/express-api/middleware-and-routing/rest-integration) showed the shape: start the app on port 0, send real requests, check status, headers and body, then close the server. This lesson adds the part that catches the most real bugs: **a real database, fresh for every test**.

## A real database per test

Mocking the repository makes tests fast and blind: the SQL is never run, so a missing \`AND owner = ?\` or an \`UPDATE\` that never happens passes. An in-memory SQLite database is real SQL and still starts in a millisecond, so each test can have its own.

~~~js
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, createServer } from './app.js';

describe('tasks API', () => {
  let db, server, base;
  beforeEach(async () => {
    db = createDb();                                         // fresh schema, no rows
    db.prepare("INSERT INTO tasks (owner, title) VALUES ('bob', 'bob task')").run(); // seed through the db
    server = createServer(db).listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    base = 'http://127.0.0.1:' + server.address().port;
  });
  afterEach(async () => {
    const closed = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections();                            // keep-alive sockets would hold it open
    await closed;
  });

  it('stores the trimmed title', async () => {
    const res = await fetch(base + '/tasks', { method: 'POST', headers: { 'x-user': 'ada', 'content-type': 'application/json' }, body: JSON.stringify({ title: '  milk ' }) });
    assert.equal(res.status, 201);
    const rows = db.prepare("SELECT title FROM tasks WHERE owner = 'ada'").all().map((r) => ({ ...r }));
    assert.deepStrictEqual(rows, [{ title: 'milk' }]);       // check what was stored, not only the response
  });
});
~~~

- **Fresh per test.** \`beforeEach\` builds the schema and the server, so no test sees another test's rows.
- **Seed through the database**, including rows that belong to someone else. Ownership bugs only show when another user's data exists.
- **Assert on the response and on the stored rows.** A handler can answer 200 with the right JSON and never write it. (\`node:sqlite\` rows have a null prototype; spread them before \`deepStrictEqual\`.)
- **Fake only what is outside your process:** the clock, an email provider, a payment API. The database is yours; use the real one.

### Common mistakes

- One database for the whole file: tests pass alone and fail together.
- Checking only status codes. \`200\` says nothing about what was saved.
- Never seeding another user, so a list without its owner filter looks correct.
`,
  [
    retrieve('express-api/middleware-and-routing/test-over-http', quiz({
      slug: 'quiz-port-zero',
      title: 'Why port 0?',
      prompt: 'An integration test starts the API with `server.listen(0, "127.0.0.1")`. Why port 0?',
      options: [
        'It skips TCP and calls the handler directly',
        'The OS picks a free port, so tests never collide with each other',
        'Port 0 is reserved for test traffic',
        'It forces fetch to use HTTP/2',
      ],
      answer: 1,
      skills: ['testing', 'http-semantics'],
      hints: ['What happens when two test files both try to use port 3000?'],
      explanation: 'Port 0 asks the operating system for any free port; `server.address().port` tells the test which one it got. Parallel test files, a dev server already on 3000, or a CI machine running two jobs can no longer collide. ([Express API: integration tests](/lesson/express-api/middleware-and-routing/rest-integration))',
    }), ),
    quiz({
      slug: 'quiz-real-db-vs-mock',
      title: 'What a mocked repository misses',
      prompt: 'The list handler\'s SQL lost its `AND owner = ?` in a refactor. The tests mock the repository and assert the handler returns what the mock returns. What happens?',
      options: [
        'They fail: the mock checks owners',
        'The tests stay green, because the SQL never ran',
        'They fail: the SQL text changed',
        'node:sqlite rejects the query',
      ],
      answer: 1,
      skills: ['testing', 'authorization'],
      hints: ['Which code did the test actually execute?'],
      explanation: 'A mocked repository replaces exactly the code that broke, so the test checks only that the handler passes data through. A real in-memory database with a second user\'s row seeded would have shown the leak at once: the list returns two titles instead of one.',
    }),
    quiz({
      slug: 'quiz-assert-stored-rows',
      title: 'Green response, nothing saved',
      prompt: '`PATCH /tasks/2` with `{ "done": true }` answers 200 and `{ "data": { "id": 2, "done": true } }`, and the test checks exactly that. Which extra assertion would catch a handler that never runs its UPDATE?',
      options: [
        'Assert the content-type header',
        'Read the row (GET or SELECT) and assert done is true',
        'Assert a response time under 50 ms',
        'Assert 200, not 201 or 204',
      ],
      answer: 1,
      skills: ['testing', 'data-integrity'],
      hints: ['The response can be built from the request body alone.'],
      explanation: 'A response can echo the request without touching the database. Reading the state back (with a GET, or a SELECT on the test\'s own database) is the assertion that proves the write happened. It is cheap when the test owns a real database.',
    }),
    testEx({
      slug: 'test-tasks-api-sqlite',
      title: 'Write the integration tests: tasks API with SQLite',
      tier: 'core',
      skills: ['testing', 'http-semantics', 'authorization'],
      subject: 'app.js',
      implementation: TASKS_APP,
      bugs: [
        { name: "lists other users' tasks", replace: ["'SELECT id, title, done FROM tasks WHERE owner = ? ORDER BY id').all(owner)", "'SELECT id, title, done FROM tasks ORDER BY id').all()"] },
        { name: "PATCH changes another user's task", replace: [PATCH_UPDATE, "const r = db.prepare('UPDATE tasks SET done = ? WHERE id = ?').run(body.done ? 1 : 0, id);"] },
        { name: 'PATCH answers 200 but never saves', source: PATCH_NO_SAVE },
        { name: 'DELETE of a missing task answers 204', replace: ["if (r.changes === 0) return send(res, 404, { error: { code: 'NOT_FOUND' } });\n      return send(res, 204);", 'return send(res, 204);'] },
        { name: 'POST stores the untrimmed title', replace: ['.run(owner, title);', '.run(owner, body.title);'], hidden: true },
      ],
      prompt: code`
        \`app.js\` exports \`createDb()\` (an in-memory SQLite database with a \`tasks\` table: \`id, owner, title, done\`) and \`createServer(db)\`. The caller is identified by the \`x-user\` header.

        - \`POST /tasks\` \`{ "title" }\`: trims the title, **201** with the task; a blank title is **400**.
        - \`GET /tasks\`: **200** with the caller's tasks only, by id.
        - \`PATCH /tasks/:id\` \`{ "done" }\`: **200** with the updated task, or **404** when it is missing or not the caller's.
        - \`DELETE /tasks/:id\`: **204**, or **404** when it is missing or not the caller's.

        Write integration tests with a fresh database and server per test (\`beforeEach\`/\`afterEach\`). Seed a row owned by another user through \`db\`, send real requests with \`fetch\`, and assert on the responses **and on the stored rows**. Four regressions are listed; a fifth is hidden.
      `,
      starter: code`
        import { describe, it, beforeEach, afterEach } from 'node:test';
        import assert from 'node:assert/strict';
        import { createDb, createServer } from './app.js';

        describe('tasks API', () => {
          let db, server, base;
          beforeEach(async () => {
            db = createDb();
            server = createServer(db).listen(0, '127.0.0.1');
            await new Promise((resolve) => server.once('listening', resolve));
            base = 'http://127.0.0.1:' + server.address().port;
          });
          afterEach(async () => {
            const closed = new Promise((resolve) => server.close(resolve));
            server.closeAllConnections();
            await closed;
          });

          const call = (method, path, body) => fetch(base + path, {
            method,
            headers: { 'x-user': 'ada', 'content-type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
          });

          it('creates a task', async () => {
            // send a request, then check the response and the stored row
          });
        });
      `,
      solution: code`
        import { describe, it, beforeEach, afterEach } from 'node:test';
        import assert from 'node:assert/strict';
        import { createDb, createServer } from './app.js';

        describe('tasks API', () => {
          let db, server, base;
          beforeEach(async () => {
            db = createDb();
            db.prepare("INSERT INTO tasks (owner, title) VALUES ('bob', 'bob task')").run(); // id 1, not ours
            server = createServer(db).listen(0, '127.0.0.1');
            await new Promise((resolve) => server.once('listening', resolve));
            base = 'http://127.0.0.1:' + server.address().port;
          });
          afterEach(async () => {
            const closed = new Promise((resolve) => server.close(resolve));
            server.closeAllConnections();
            await closed;
          });

          const call = (method, path, body) => fetch(base + path, {
            method,
            headers: { 'x-user': 'ada', 'content-type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
          });
          const stored = () => db.prepare("SELECT title, done FROM tasks WHERE owner = 'ada' ORDER BY id").all().map((r) => ({ ...r }));

          it('creates a task with the trimmed title', async () => {
            const res = await call('POST', '/tasks', { title: '  milk ' });
            assert.equal(res.status, 201);
            assert.deepStrictEqual(stored(), [{ title: 'milk', done: 0 }]);
          });
          it("lists only the caller's tasks", async () => {
            await call('POST', '/tasks', { title: 'a' });
            const res = await call('GET', '/tasks');
            assert.deepStrictEqual((await res.json()).data.map((t) => t.title), ['a']);
          });
          it('saves done on PATCH', async () => {
            const { data } = await (await call('POST', '/tasks', { title: 'a' })).json();
            const res = await call('PATCH', '/tasks/' + data.id, { done: true });
            assert.equal(res.status, 200);
            assert.deepStrictEqual(stored(), [{ title: 'a', done: 1 }]);
          });
          it("cannot PATCH another user's task", async () => {
            const res = await call('PATCH', '/tasks/1', { done: true });
            assert.equal(res.status, 404);
            assert.equal(db.prepare('SELECT done FROM tasks WHERE id = 1').get().done, 0);
          });
          it('answers 404 when deleting a missing task', async () => {
            const res = await call('DELETE', '/tasks/99');
            assert.equal(res.status, 404);
          });
        });
      `,
      hints: [
        'Seed a row for another user in beforeEach: two of the bugs only show when it exists.',
        'After a PATCH, read the row back with a SELECT on `db`.',
        'The hidden bug changes what is stored, not what is answered.',
      ],
      explanation: 'Every bug here passes a test that checks only the response status of the happy path. The seeded row for `bob` exposes both ownership bugs (the list shows his task; the PATCH flips his row). Reading the stored rows exposes the PATCH that never saves and the untrimmed title, because the response looked right in both. A fresh database per test keeps ids and rows predictable.',
    }),
    explain({
      slug: 'explain-real-db-tests',
      title: 'Explain: a real database per test',
      prompt: 'In 2–3 sentences, explain why API integration tests should use a real (in-memory) database created fresh for each test, and what they should assert besides the response.',
      solution: 'A real SQLite database runs the actual SQL, so a missing owner filter or an UPDATE that never runs fails the test, while a mocked repository skips that code. A fresh one per test keeps tests independent. Assert on the stored rows too, since a handler can return the right JSON without saving it.',
      rubric: [
        ['real-sql', 'Says a real database runs the actual SQL, which a mocked repository would skip.'],
        ['fresh', 'Says a fresh database per test keeps tests independent of each other.'],
        ['why-rows', 'Says to assert on stored rows (or read back), because a response can look right without the write happening.'],
      ],
      hints: ['Which bugs from the exercise did the response alone not reveal?'],
      explanation: 'In-memory SQLite makes the honest test cheap. Seeding another user\'s rows and reading state back are the two habits that turn integration tests from smoke tests into bug catchers.',
    }),
  ]
);

// ---------------------------------------------------------------- React component tests

const TODO_FORM = code`
  import { createElement as h, useState } from 'react';

  export function TodoForm({ onAdd }) {
    const [title, setTitle] = useState('');
    const [error, setError] = useState('');
    function submit(event) {
      event.preventDefault();
      const clean = title.trim();
      if (!clean) {
        setError('Title is required');
        return;
      }
      onAdd(clean);
      setTitle('');
      setError('');
    }
    return h('form', { onSubmit: submit },
      h('label', null, 'Title ', h('input', { value: title, onChange: (e) => setTitle(e.target.value) })),
      h('button', { type: 'submit' }, 'Add'),
      error ? h('p', { role: 'alert' }, error) : null,
    );
  }
`;

const componentTests = lesson(
  'component-tests',
  'Testing React components with Testing Library',
  `
## Test what the user sees and does

A component test renders the component into a DOM (jsdom), finds elements the way a user would, acts through real events, and asserts on what appears. React Testing Library is built around that rule.

~~~jsx
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { TodoForm } from './todo-form.js';

describe('TodoForm', () => {
  afterEach(() => cleanup());                    // unmount between tests

  it('adds the trimmed title', async () => {
    const onAdd = mock.fn();
    render(<TodoForm onAdd={onAdd} />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '  milk ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    assert.deepStrictEqual(onAdd.mock.calls.map((c) => c.arguments), [['milk']]);
  });
});
~~~

- **Query like a user:** \`getByRole('button', { name: 'Add' })\`, \`getByLabelText('Title')\`, \`getByText\`. These use the accessible name, so a test that finds the input by its label also proves the label is wired up. Reach for \`getByTestId\` only when nothing visible identifies the element.
- **Act through events:** \`fireEvent.change(input, { target: { value } })\` and \`fireEvent.click(button)\` dispatch the events React listens to. \`userEvent\` (from \`@testing-library/user-event\`) goes further, with every keystroke, focus and pointer event, and is the better default in your own projects; this course's grader uses \`fireEvent\` because it loads instantly.
- **Assert on the screen and on the props you passed:** the text shown, an \`alert\`, the input's value, and what the \`onAdd\` spy received. Never on state variables or component internals.
- \`getBy…\` throws when nothing matches, \`queryBy…\` returns \`null\` (use it to assert something is absent), and \`findBy…\` waits for something that appears after an async update.
- \`cleanup()\` after each test unmounts what \`render\` mounted, so tests stay independent.

### Common mistakes

- Selecting by CSS class or DOM structure: the test breaks on a restyle and passes when the label is missing.
- Testing that \`setState\` was called instead of what the user now sees.
- \`getBy\` to check that an error is gone (it throws); use \`queryBy\` and assert \`null\`.
`,
  [
    quiz({
      slug: 'quiz-which-query',
      title: 'Which query first?',
      prompt: 'You need to find the email input of a sign-up form in a Testing Library test. Which query should you try first?',
      options: [
        "container.querySelector('input[type=email]'), because it is exact",
        "screen.getByLabelText('Email')",
        "screen.getByTestId('email-input'), because test ids never change",
        "screen.getAllByRole('textbox')[1], because the email is the second field",
      ],
      answer: 1,
      skills: ['testing', 'accessibility'],
      hints: ['How does a screen-reader user find the field?'],
      explanation: '`getByLabelText` finds the input the way a user does, by its label, so it also fails when the label is missing or not associated. CSS selectors and positions break on harmless markup changes; test ids are a last resort for elements with no accessible name.',
    }),
    quiz({
      slug: 'quiz-query-absent',
      title: 'Asserting something is gone',
      prompt: 'After the user fixes the title, the error message should disappear. Which assertion checks that?',
      options: [
        "assert.equal(screen.getByRole('alert'), null)",
        "assert.equal(screen.queryByRole('alert'), null)",
        "await screen.findByRole('alert') inside a try/catch that ignores the error",
        "assert.equal(screen.getAllByRole('alert').length, 0)",
      ],
      answer: 1,
      skills: ['testing'],
      hints: ['One query family returns null instead of throwing.'],
      explanation: '`queryBy…` returns `null` when nothing matches, so it is the way to assert absence. `getBy…` and `getAllBy…` throw when nothing matches, and a swallowed `findBy` error proves nothing.',
    }),
    quiz({
      slug: 'quiz-test-behaviour-not-state',
      title: 'What to assert in a component test',
      prompt: 'A `LikeButton` shows "Like (3)" and, after a click, "Liked (4)". Which test survives a refactor from useState to useReducer?',
      options: [
        'Spy on useState and assert it was called with 4 after the click',
        'Click the button by role and assert its text is "Liked (4)"',
        'Shallow-render it and assert the internal liked flag became true',
        'Assert that the component re-rendered exactly twice during the click',
      ],
      answer: 1,
      skills: ['testing', 'test-design'],
      hints: ['Which of these does the user notice?'],
      explanation: 'The button text is what the user sees, and it stays the same whether the state lives in `useState`, `useReducer` or a store. Tests of hooks, internal flags or render counts pin the implementation and break on refactors that changed nothing visible.',
    }),
    { ...testEx({
      slug: 'test-todo-form-component',
      title: 'Write the component tests: TodoForm',
      tier: 'core',
      skills: ['testing', 'react-components', 'accessibility'],
      subject: 'todo-form.js',
      implementation: TODO_FORM,
      perTestMs: 5000,
      bugs: [
        { name: 'adds the untrimmed title', replace: ['onAdd(clean);', 'onAdd(title);'] },
        { name: 'keeps the text after adding', replace: ["setTitle('');\n    setError('');", "setError('');"] },
        { name: 'adds a blank title as well as showing the error', replace: ["if (!clean) {\n      setError('Title is required');\n      return;\n    }", "if (!clean) setError('Title is required');"] },
        { name: 'the input is not labelled', replace: ["h('label', null, 'Title ', h('input', { value: title, onChange: (e) => setTitle(e.target.value) })),", "h('span', null, 'Title '), h('input', { value: title, onChange: (e) => setTitle(e.target.value) }),"] },
        { name: 'no error message for a blank title', replace: ["error ? h('p', { role: 'alert' }, error) : null,", 'null,'], hidden: true },
      ],
      prompt: code`
        \`TodoForm({ onAdd })\` (written with \`createElement\`, so the file is plain JS) has a **Title** input and an **Add** button. On submit it calls \`onAdd\` with the trimmed title and clears the input; a blank title shows "Title is required" in an \`alert\` and calls nothing.

        Write the tests in JSX with Testing Library: \`render(<TodoForm onAdd={onAdd} />)\` with \`onAdd = mock.fn()\`, find elements with \`getByLabelText\` and \`getByRole\`, act with \`fireEvent\`, and call \`cleanup()\` in \`afterEach\`. Assert on what the user sees and on the spy's calls.
      `,
      starter: code`
        import { describe, it, afterEach, mock } from 'node:test';
        import assert from 'node:assert/strict';
        import { render, screen, cleanup, fireEvent } from '@testing-library/react';
        import { TodoForm } from './todo-form.js';

        describe('TodoForm', () => {
          afterEach(() => cleanup());

          it('adds the trimmed title and clears the field', async () => {
            const onAdd = mock.fn();
            render(<TodoForm onAdd={onAdd} />);
            // fireEvent.change(...), fireEvent.click(...), then assert
          });
        });
      `,
      solution: code`
        import { describe, it, afterEach, mock } from 'node:test';
        import assert from 'node:assert/strict';
        import { render, screen, cleanup, fireEvent } from '@testing-library/react';
        import { TodoForm } from './todo-form.js';

        describe('TodoForm', () => {
          afterEach(() => cleanup());

          it('adds the trimmed title and clears the field', async () => {
            const onAdd = mock.fn();
            render(<TodoForm onAdd={onAdd} />);
            fireEvent.change(screen.getByLabelText('Title'), { target: { value: '  milk ' } });
            fireEvent.click(screen.getByRole('button', { name: 'Add' }));
            assert.deepStrictEqual(onAdd.mock.calls.map((c) => c.arguments), [['milk']]);
            assert.equal(screen.getByLabelText('Title').value, '');
          });
          it('shows an error and adds nothing for a blank title', async () => {
            const onAdd = mock.fn();
            render(<TodoForm onAdd={onAdd} />);
            fireEvent.change(screen.getByLabelText('Title'), { target: { value: '   ' } });
            fireEvent.click(screen.getByRole('button', { name: 'Add' }));
            assert.equal(screen.getByRole('alert').textContent, 'Title is required');
            assert.equal(onAdd.mock.callCount(), 0);
          });
        });
      `,
      hints: [
        'Finding the input with `getByLabelText` is itself a check that the label is connected.',
        'After the click, read the input\'s `.value`.',
        'For the blank case, assert both the alert text and a call count of 0.',
      ],
      explanation: 'Two tests written from the user\'s side catch all five bugs. `getByLabelText("Title")` fails when the label is not associated, so the accessibility bug is caught by simply querying the way a user would. The spy\'s recorded arguments catch the untrimmed title and the blank add, the input value catches the field that is not cleared, and the alert text catches the missing message.',
    }), language: 'jsx' },
    explain({
      slug: 'explain-user-side-tests',
      title: 'Explain: test from the user\'s side',
      prompt: 'In 2–3 sentences, explain how a Testing Library test should find elements, act and assert, and why that makes it survive refactors.',
      solution: 'Find elements by role and label, the way a user or screen reader does, act with fireEvent or userEvent, and assert on visible text, input values and the props spied with mock.fn. Nothing depends on state variables or markup structure, so a refactor that keeps the screen the same keeps the tests green, and a missing label fails them.',
      rubric: [
        ['queries', 'Says to query by role or label (accessible name), not CSS or structure.'],
        ['act-assert', 'Says to act through events (fireEvent or userEvent) and assert on what is visible or on callback props.'],
        ['why-refactor', 'Says this survives refactors because it ignores internals (and catches missing labels).'],
      ],
      hints: ['What changes on screen when you swap useState for useReducer?'],
      explanation: 'Tests that read the screen the way users do are both sturdier and stricter: they ignore how the component works and insist on what it shows, including accessible names.',
    }),
  ]
);

// ---------------------------------------------------------------- Playwright (concepts)

const e2e = lesson(
  'e2e-playwright',
  'End-to-end tests with Playwright (concepts)',
  `
## A few tests through the real browser

An end-to-end (e2e) test drives the whole app in a real browser: the UI, the API and the database together. It is the only test that proves a sign-up really works, and the slowest and most fragile one. Keep a **few** of them for the journeys that must never break (sign in, create the main record, pay), and test the rules underneath with unit, component and integration tests.

Playwright is the common tool. This course cannot launch a browser, so here you read and review Playwright tests; you run them in your own projects.

~~~js
// tests/tasks.spec.js (run with: npx playwright test)
import { test, expect } from '@playwright/test';

test('a new task survives a reload', async ({ page, request }) => {
  await request.post('/api/test/reset');                        // fresh data for this test
  await page.goto('/tasks');
  await page.getByLabel('Title').fill('Buy milk');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('listitem')).toHaveText(['Buy milk']);
  await page.reload();
  await expect(page.getByRole('listitem')).toHaveText(['Buy milk']);
});
~~~

- **Locators** (\`getByRole\`, \`getByLabel\`, \`getByText\`) find elements like Testing Library does, and **auto-wait**: \`click()\` waits until the button is visible and enabled.
- **Web-first assertions** like \`await expect(locator).toHaveText(...)\` retry until they pass or time out. Never use \`page.waitForTimeout(2000)\`: it is slow on a fast machine and still too short on a loaded one.
- **Isolation:** every test gets a fresh browser context (no shared cookies or storage). Give each test its own data, created through the API or a reset endpoint; log in once in a setup project and reuse the saved \`storageState\`.
- **Config:** \`webServer\` in \`playwright.config\` starts the app before the tests; \`retries\` only in CI, with \`trace: 'on-first-retry'\` so a flaky failure leaves a trace you can open in the trace viewer instead of being silently retried.

### Common mistakes

- Dozens of e2e tests checking every validation rule: slow, flaky, and the same checks belong in component tests.
- Fixed sleeps and CSS or \`nth-child\` selectors.
- Tests that depend on data or login state left by a previous test.
`,
  [
    quiz({
      slug: 'quiz-e2e-scope',
      title: 'What deserves an e2e test?',
      prompt: 'Your team allows five e2e tests for the task app. Which one belongs in the five?',
      options: [
        'Each of the eight validation rules on the title field, one e2e test per rule',
        'Sign in, create a task, reload, and see it still listed',
        'The SQL that filters tasks by owner, checked through the browser list',
        'The date formatting helper used in the task list, checked for each locale',
      ],
      answer: 1,
      skills: ['testing', 'test-design'],
      hints: ['Which check needs the UI, the API and the database together?'],
      explanation: 'An e2e test is worth its cost for a critical journey that crosses every layer. Validation rules belong in component tests, the owner filter in an HTTP + database integration test, and formatting in a unit test: each is faster and fails with a clearer message there.',
    }),
    quiz({
      slug: 'quiz-auto-wait',
      title: 'Waiting for "Saved"',
      prompt: 'After clicking Save, the page shows "Saved" once the API answers. Which line should the test use?',
      options: [
        "await page.waitForTimeout(2000); then read the status text and compare it",
        "await expect(page.getByRole('status')).toHaveText('Saved');",
        "expect(await page.getByRole('status').textContent()).toBe('Saved');",
        "await page.reload(); then check the status text once the page has loaded",
      ],
      answer: 1,
      skills: ['testing'],
      hints: ['Which assertion keeps retrying until the text appears?'],
      explanation: 'A web-first assertion retries until the locator has the text or the timeout passes, so it is as fast as the app and does not flake under load. Reading `textContent()` once checks too early; a fixed sleep wastes time and still fails on a slow CI machine; reloading throws the status away.',
    }),
    quiz({
      slug: 'quiz-locator-choice',
      title: 'A locator that lasts',
      prompt: 'Each task row has a delete button labelled "Delete Buy milk". Which locator should the test use?',
      options: [
        "page.locator('ul.tasks > li:nth-child(2) button.btn-danger')",
        "page.getByRole('button', { name: 'Delete Buy milk' })",
        "page.locator('//ul/li[2]/button') written as an XPath to the second row",
        "page.getByText('Delete').first(), the first delete button on the page",
      ],
      answer: 1,
      skills: ['testing', 'accessibility'],
      hints: ['Which one still points at the right row after a sort or a restyle?'],
      explanation: 'The role and accessible name identify the exact button the user means, whatever its position or CSS. The `nth-child` and XPath locators click whichever row happens to be second, and `first()` deletes the wrong task as soon as the order changes.',
    }),
    quiz({
      slug: 'quiz-e2e-isolation',
      title: 'Passes alone, fails in the suite',
      prompt: 'Two Playwright tests sign in as the same seeded user. Test A deletes all of that user\'s tasks; test B expects to see the seeded task. B passes alone and fails after A. What is the fix?',
      options: [
        'Mark the file test.describe.serial',
        'Give each test its own data (reset or create it through the API first)',
        'Add retries: 2 to the config',
        'Make B wait two seconds first',
      ],
      answer: 1,
      skills: ['testing'],
      hints: ['What does B depend on that it did not create?'],
      explanation: 'B depends on data that another test changes. Each test should create (or reset) the data it needs, so the tests are independent and can run in parallel. Fixing the order hides the coupling, and retries or sleeps do not change the data at all.',
    }),
    reviewEx({
      slug: 'review-playwright-test',
      title: 'Review: a flaky Playwright test',
      tier: 'core',
      skills: ['testing', 'code-review'],
      prompt: 'A teammate added this Playwright test to the task app. It passed twice locally and failed once in CI. Flag every line you would block the merge for, and pick the category of each problem.',
      code: code`
        import { test, expect } from '@playwright/test';

        test('delete a task', async ({ page }) => {
          await page.goto('/login');
          await page.getByLabel('Email').fill('admin@acme.com');
          await page.getByLabel('Password').fill('Pr0d-Admin-2026!');
          await page.getByRole('button', { name: 'Sign in' }).click();
          await page.goto('/tasks');
          await page.waitForTimeout(3000);
          await page.locator('ul > li:nth-child(2) button').click();
          await page.getByRole('button', { name: 'Confirm' }).click();
        });
      `,
      issues: [
        { match: 'Pr0d-Admin-2026!', category: 'security', note: 'A real admin password committed to the repo. Use a seeded test user and read secrets from the environment, or log in once with a saved storageState.' },
        { match: 'waitForTimeout(3000)', category: 'performance', note: 'A fixed sleep: 3 s wasted on every run and still too short on a slow CI machine. The next locator already auto-waits; use a web-first assertion if you need to wait for a state.' },
        { match: "nth-child(2)", category: 'bug', note: 'Positional CSS: deletes whichever task is second, so the test breaks (or deletes the wrong row) when the order changes. Use getByRole with the button\'s accessible name.' },
        { match: "name: 'Confirm'", category: 'test-gap', note: 'Nothing is asserted after the delete. Expect the row to be gone (toHaveCount or not.toBeVisible), and ideally reload to prove it was saved.' },
      ],
      explanation: 'Each flagged line is a classic e2e smell: a secret in the test, a fixed sleep, a positional selector, and an action with no assertion, which makes the test pass even when delete is broken. The fixed test creates its own task through the API, signs in with a test account from storageState, clicks the row by role and name, and asserts the row disappears after a reload.',
    }),
    explain({
      slug: 'explain-few-e2e',
      title: 'Explain: few e2e tests, written well',
      prompt: 'In 2–3 sentences, explain which journeys deserve end-to-end tests, and two habits that keep Playwright tests from flaking.',
      solution: 'E2e tests run the real browser, API and database, so they are slow and fragile; keep a few for critical journeys like sign in and creating the main record, and test rules in faster tests. Use role-based locators with auto-waiting assertions instead of sleeps, and give every test its own data and fresh state.',
      rubric: [
        ['few-critical', 'Says to keep a few e2e tests for critical cross-layer journeys and push rules down to faster tests.'],
        ['habits', 'Names role/label locators with web-first (auto-waiting) assertions instead of sleeps, and per-test data or fresh state.'],
        ['why-cost', 'Says why: e2e tests are slow and fragile because they cross every layer.'],
      ],
      hints: ['What made the reviewed test flaky?'],
      explanation: 'The testing pyramid (or trophy) is about cost per bug found. E2e tests catch wiring problems nothing else can, so a handful of well-isolated ones is worth more than many brittle ones.',
    }),
  ]
);

export default module_('integration', 'Integration, Component and End-to-End Tests', [httpSqlite, componentTests, e2e]);
