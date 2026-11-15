// Project workspace: a task API built in four milestones (wave 17, roadmap E3).
// Each milestone's `reference` is the full tree after that milestone; it must pass that milestone's cumulative
// suite (tests/workspace.test.mjs proves it, and proves the starter and the previous reference fail).
const js = String.raw;

const README = js`# Task API

A small JSON API for a to-do list, built one milestone at a time.

- src/store.js: the in-memory task store (milestone 1, extended in 3)
- src/app.js: the Express app (milestones 2 to 4)

Run the milestone's tests from the workspace page. Earlier milestones' tests keep running, so a later change
cannot silently break earlier work. Each milestone also has hidden tests, and the last one adds a hidden
end-to-end suite.
`;

const STARTER_STORE = js`// Milestone 1: an in-memory task store.
// createStore() returns { list, get, add, remove }. See the milestone brief for the exact contract.
export function createStore() {
  // TODO
}
`;

const STORE_M1 = js`export function createStore() {
  const tasks = new Map();
  let nextId = 1;
  const copy = (task) => ({ ...task });
  return {
    list() { return [...tasks.values()].map(copy); },
    get(id) { const task = tasks.get(Number(id)); return task ? copy(task) : undefined; },
    add(input) {
      const title = typeof input?.title === 'string' ? input.title.trim() : '';
      if (!title || title.length > 200) return { error: 'title must be 1-200 characters' };
      const task = { id: nextId++, title, done: false };
      tasks.set(task.id, task);
      return { task: copy(task) };
    },
    remove(id) { return tasks.delete(Number(id)); },
  };
}
`;

const STORE_M3 = js`const EDITABLE = new Set(['title', 'done']);

function cleanTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  return title && title.length <= 200 ? title : null;
}

export function createStore() {
  const tasks = new Map();
  let nextId = 1;
  const copy = (task) => ({ ...task });
  return {
    list() { return [...tasks.values()].map(copy); },
    get(id) { const task = tasks.get(Number(id)); return task ? copy(task) : undefined; },
    add(input) {
      const title = cleanTitle(input?.title);
      if (!title) return { error: 'title must be 1-200 characters' };
      const task = { id: nextId++, title, done: false };
      tasks.set(task.id, task);
      return { task: copy(task) };
    },
    update(id, patch) {
      const task = tasks.get(Number(id));
      if (!task) return undefined;
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return { error: 'send an object' };
      const unknown = Object.keys(patch).filter((key) => !EDITABLE.has(key));
      if (unknown.length) return { error: 'unknown field: ' + unknown.join(', ') };
      const next = { ...task };
      if ('title' in patch) {
        const title = cleanTitle(patch.title);
        if (!title) return { error: 'title must be 1-200 characters' };
        next.title = title;
      }
      if ('done' in patch) {
        if (typeof patch.done !== 'boolean') return { error: 'done must be true or false' };
        next.done = patch.done;
      }
      tasks.set(task.id, next);
      return { task: copy(next) };
    },
    remove(id) { return tasks.delete(Number(id)); },
  };
}
`;

const APP_M2 = js`import express from 'express';
import { createStore } from './store.js';

export function createApp(store = createStore()) {
  const app = express();
  app.use(express.json());

  app.get('/tasks', (req, res) => { res.json(store.list()); });

  app.post('/tasks', (req, res) => {
    const result = store.add({ title: req.body?.title });
    if (result.error) return res.status(400).json({ error: result.error });
    res.status(201).json(result.task);
  });

  app.get('/tasks/:id', (req, res) => {
    const task = store.get(req.params.id);
    if (!task) return res.status(404).json({ error: 'task not found' });
    res.json(task);
  });

  return app;
}
`;

const APP_M3 = js`import express from 'express';
import { createStore } from './store.js';

const SORTS = {
  id: (a, b) => a.id - b.id,
  '-id': (a, b) => b.id - a.id,
  title: (a, b) => a.title.localeCompare(b.title) || a.id - b.id,
  '-title': (a, b) => b.title.localeCompare(a.title) || a.id - b.id,
};

export function createApp(store = createStore()) {
  const app = express();
  app.use(express.json());

  app.get('/tasks', (req, res) => {
    const { done, sort = 'id' } = req.query;
    if (done !== undefined && done !== 'true' && done !== 'false') return res.status(400).json({ error: 'done must be true or false' });
    if (!Object.hasOwn(SORTS, sort)) return res.status(400).json({ error: 'sort must be one of ' + Object.keys(SORTS).join(', ') });
    let tasks = store.list();
    if (done !== undefined) tasks = tasks.filter((task) => task.done === (done === 'true'));
    res.json(tasks.sort(SORTS[sort]));
  });

  app.post('/tasks', (req, res) => {
    const result = store.add({ title: req.body?.title });
    if (result.error) return res.status(400).json({ error: result.error });
    res.status(201).json(result.task);
  });

  app.get('/tasks/:id', (req, res) => {
    const task = store.get(req.params.id);
    if (!task) return res.status(404).json({ error: 'task not found' });
    res.json(task);
  });

  app.patch('/tasks/:id', (req, res) => {
    const result = store.update(req.params.id, req.body);
    if (!result) return res.status(404).json({ error: 'task not found' });
    if (result.error) return res.status(400).json({ error: result.error });
    res.json(result.task);
  });

  app.delete('/tasks/:id', (req, res) => {
    if (!store.remove(req.params.id)) return res.status(404).json({ error: 'task not found' });
    res.status(204).end();
  });

  return app;
}
`;

const APP_M4 = js`import express from 'express';
import { createStore } from './store.js';

const SORTS = {
  id: (a, b) => a.id - b.id,
  '-id': (a, b) => b.id - a.id,
  title: (a, b) => a.title.localeCompare(b.title) || a.id - b.id,
  '-title': (a, b) => b.title.localeCompare(a.title) || a.id - b.id,
};

// Express 4 does not catch a rejected promise from a handler: forward it to the error handler.
const handle = (fn) => (req, res, next) => Promise.resolve().then(() => fn(req, res)).catch(next);

export function createApp(store = createStore()) {
  const app = express();
  app.use(express.json());

  app.get('/tasks', handle(async (req, res) => {
    const { done, sort = 'id' } = req.query;
    if (done !== undefined && done !== 'true' && done !== 'false') return res.status(400).json({ error: 'done must be true or false' });
    if (!Object.hasOwn(SORTS, sort)) return res.status(400).json({ error: 'sort must be one of ' + Object.keys(SORTS).join(', ') });
    let tasks = await store.list();
    if (done !== undefined) tasks = tasks.filter((task) => task.done === (done === 'true'));
    res.json(tasks.sort(SORTS[sort]));
  }));

  app.post('/tasks', handle(async (req, res) => {
    const result = await store.add({ title: req.body?.title });
    if (result.error) return res.status(400).json({ error: result.error });
    res.status(201).json(result.task);
  }));

  app.get('/tasks/:id', handle(async (req, res) => {
    const task = await store.get(req.params.id);
    if (!task) return res.status(404).json({ error: 'task not found' });
    res.json(task);
  }));

  app.patch('/tasks/:id', handle(async (req, res) => {
    const result = await store.update(req.params.id, req.body);
    if (!result) return res.status(404).json({ error: 'task not found' });
    if (result.error) return res.status(400).json({ error: result.error });
    res.json(result.task);
  }));

  app.delete('/tasks/:id', handle(async (req, res) => {
    if (!(await store.remove(req.params.id))) return res.status(404).json({ error: 'task not found' });
    res.status(204).end();
  }));

  app.use((req, res) => { res.status(404).json({ error: 'not found' }); });

  // Four arguments make this Express's error handler.
  app.use((err, req, res, next) => {
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON body' });
    res.status(500).json({ error: 'internal error' });
  });

  return app;
}
`;

const M1_TESTS = js`import { createStore } from '../src/store.js';

test('add returns the new task with id 1, a trimmed title and done false', () => {
  const store = createStore();
  const { task, error } = store.add({ title: '  Buy milk  ' });
  assert.equal(error, undefined);
  assert.deepEqual(task, { id: 1, title: 'Buy milk', done: false });
});

test('add rejects a missing, empty or non-string title with an error', () => {
  const store = createStore();
  for (const input of [{}, { title: '' }, { title: '   ' }, { title: 42 }, undefined]) {
    const result = store.add(input);
    assert.equal(typeof result.error, 'string', 'expected an error for ' + JSON.stringify(input));
    assert.equal(result.task, undefined);
  }
  assert.deepEqual(store.list(), []);
});

test('list and get return copies: editing them does not change the store', () => {
  const store = createStore();
  store.add({ title: 'One' });
  store.list()[0].title = 'changed';
  store.get(1).done = true;
  assert.deepEqual(store.get(1), { id: 1, title: 'One', done: false });
});

test('get accepts a numeric string id and returns undefined for an unknown one', () => {
  const store = createStore();
  store.add({ title: 'One' });
  assert.equal(store.get('1').title, 'One');
  assert.equal(store.get(99), undefined);
});

test('remove deletes a task and reports whether it existed', () => {
  const store = createStore();
  store.add({ title: 'One' });
  assert.equal(store.remove(1), true);
  assert.equal(store.remove(1), false);
  assert.deepEqual(store.list(), []);
});
`;

const M1_HIDDEN = js`import { createStore } from '../src/store.js';

test('ids keep increasing and are never reused after a remove', () => {
  const store = createStore();
  store.add({ title: 'a' }); store.add({ title: 'b' });
  store.remove(2);
  assert.equal(store.add({ title: 'c' }).task.id, 3);
});

test('a 200-character title is accepted and a 201-character one rejected', () => {
  const store = createStore();
  assert.equal(store.add({ title: 'x'.repeat(200) }).task.title.length, 200);
  assert.equal(typeof store.add({ title: 'x'.repeat(201) }).error, 'string');
});

test('two stores do not share tasks or ids', () => {
  const a = createStore(); const b = createStore();
  a.add({ title: 'only in a' });
  assert.deepEqual(b.list(), []);
  assert.equal(b.add({ title: 'b' }).task.id, 1);
});

test('the task returned by add is a copy too', () => {
  const store = createStore();
  const { task } = store.add({ title: 'One' });
  task.title = 'changed';
  assert.equal(store.get(1).title, 'One');
});
`;

const M2_TESTS = js`import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';

test('GET /tasks starts empty and lists created tasks', async () => {
  const app = createApp(createStore());
  assert.deepEqual((await inject(app, { url: '/tasks' })).json, []);
  await inject(app, { method: 'POST', url: '/tasks', body: { title: 'One' } });
  const res = await inject(app, { url: '/tasks' });
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, [{ id: 1, title: 'One', done: false }]);
});

test('POST /tasks creates a task with 201 and returns it', async () => {
  const app = createApp(createStore());
  const res = await inject(app, { method: 'POST', url: '/tasks', body: { title: 'Write tests' } });
  assert.equal(res.status, 201);
  assert.deepEqual(res.json, { id: 1, title: 'Write tests', done: false });
});

test('POST /tasks with an invalid title is a 400 with an error message', async () => {
  const app = createApp(createStore());
  const res = await inject(app, { method: 'POST', url: '/tasks', body: { title: '' } });
  assert.equal(res.status, 400);
  assert.equal(typeof res.json?.error, 'string');
});

test('GET /tasks/:id returns the task, or 404 with an error', async () => {
  const app = createApp(createStore());
  await inject(app, { method: 'POST', url: '/tasks', body: { title: 'One' } });
  assert.equal((await inject(app, { url: '/tasks/1' })).json.title, 'One');
  const missing = await inject(app, { url: '/tasks/2' });
  assert.equal(missing.status, 404);
  assert.equal(typeof missing.json?.error, 'string');
});

test('createApp() without a store still works (it makes its own)', async () => {
  const res = await inject(createApp(), { method: 'POST', url: '/tasks', body: { title: 'x' } });
  assert.equal(res.status, 201);
});
`;

const M2_HIDDEN = js`import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';

test('POST ignores fields the client may not set (no mass assignment)', async () => {
  const app = createApp(createStore());
  const res = await inject(app, { method: 'POST', url: '/tasks', body: { title: 'x', done: true, id: 50 } });
  assert.deepEqual(res.json, { id: 1, title: 'x', done: false });
});

test('a non-numeric id is a 404, not a crash', async () => {
  const res = await inject(createApp(createStore()), { url: '/tasks/abc' });
  assert.equal(res.status, 404);
});

test('responses are JSON', async () => {
  const res = await inject(createApp(createStore()), { url: '/tasks' });
  assert.match(String(res.headers['content-type']), /application\/json/);
});
`;

const M3_TESTS = js`import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';

async function seeded() {
  const app = createApp(createStore());
  for (const title of ['banana', 'apple', 'cherry']) await inject(app, { method: 'POST', url: '/tasks', body: { title } });
  return app;
}

test('PATCH /tasks/:id updates title and done', async () => {
  const app = await seeded();
  const res = await inject(app, { method: 'PATCH', url: '/tasks/2', body: { done: true, title: 'green apple' } });
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { id: 2, title: 'green apple', done: true });
  assert.equal((await inject(app, { url: '/tasks/2' })).json.done, true);
});

test('PATCH rejects unknown fields and bad values with 400, and a missing task with 404', async () => {
  const app = await seeded();
  assert.equal((await inject(app, { method: 'PATCH', url: '/tasks/1', body: { owner: 'me' } })).status, 400);
  assert.equal((await inject(app, { method: 'PATCH', url: '/tasks/1', body: { done: 'yes' } })).status, 400);
  assert.equal((await inject(app, { method: 'PATCH', url: '/tasks/1', body: { title: ' ' } })).status, 400);
  assert.equal((await inject(app, { method: 'PATCH', url: '/tasks/9', body: { done: true } })).status, 404);
});

test('DELETE /tasks/:id answers 204, then 404', async () => {
  const app = await seeded();
  assert.equal((await inject(app, { method: 'DELETE', url: '/tasks/1' })).status, 204);
  assert.equal((await inject(app, { method: 'DELETE', url: '/tasks/1' })).status, 404);
  assert.equal((await inject(app, { url: '/tasks' })).json.length, 2);
});

test('GET /tasks?done=true and ?done=false filter', async () => {
  const app = await seeded();
  await inject(app, { method: 'PATCH', url: '/tasks/3', body: { done: true } });
  assert.deepEqual((await inject(app, { url: '/tasks?done=true' })).json.map((t) => t.id), [3]);
  assert.deepEqual((await inject(app, { url: '/tasks?done=false' })).json.map((t) => t.id), [1, 2]);
});

test('GET /tasks?sort= takes title, -title, id or -id, and rejects anything else with 400', async () => {
  const app = await seeded();
  assert.deepEqual((await inject(app, { url: '/tasks?sort=title' })).json.map((t) => t.title), ['apple', 'banana', 'cherry']);
  assert.deepEqual((await inject(app, { url: '/tasks?sort=-id' })).json.map((t) => t.id), [3, 2, 1]);
  assert.equal((await inject(app, { url: '/tasks?sort=constructor' })).status, 400);
  assert.equal((await inject(app, { url: '/tasks?sort=title;DROP' })).status, 400);
});
`;

const M3_HIDDEN = js`import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';

test('PATCH cannot change the id', async () => {
  const app = createApp(createStore());
  await inject(app, { method: 'POST', url: '/tasks', body: { title: 'x' } });
  assert.equal((await inject(app, { method: 'PATCH', url: '/tasks/1', body: { id: 7 } })).status, 400);
  assert.equal((await inject(app, { url: '/tasks/1' })).status, 200);
});

test('a rejected PATCH leaves the task unchanged', async () => {
  const app = createApp(createStore());
  await inject(app, { method: 'POST', url: '/tasks', body: { title: 'keep' } });
  await inject(app, { method: 'PATCH', url: '/tasks/1', body: { title: 'new', done: 'nope' } });
  assert.deepEqual((await inject(app, { url: '/tasks/1' })).json, { id: 1, title: 'keep', done: false });
});

test('the default order is by id, and filter and sort combine', async () => {
  const app = createApp(createStore());
  for (const title of ['c', 'a', 'b']) await inject(app, { method: 'POST', url: '/tasks', body: { title } });
  await inject(app, { method: 'PATCH', url: '/tasks/1', body: { done: true } });
  await inject(app, { method: 'PATCH', url: '/tasks/2', body: { done: true } });
  assert.deepEqual((await inject(app, { url: '/tasks' })).json.map((t) => t.id), [1, 2, 3]);
  assert.deepEqual((await inject(app, { url: '/tasks?done=true&sort=-title' })).json.map((t) => t.title), ['c', 'a']);
});

test('an invalid done filter is a 400', async () => {
  assert.equal((await inject(createApp(createStore()), { url: '/tasks?done=maybe' })).status, 400);
});
`;

const M4_TESTS = js`import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';

test('a malformed JSON body is a 400 with a JSON error, not an HTML page', async () => {
  const res = await inject(createApp(createStore()), { method: 'POST', url: '/tasks', headers: { 'content-type': 'application/json' }, body: '{"title": ' });
  assert.equal(res.status, 400);
  assert.equal(typeof res.json?.error, 'string');
});

test('an unknown route is a 404 with a JSON error', async () => {
  const res = await inject(createApp(createStore()), { url: '/nope' });
  assert.equal(res.status, 404);
  assert.equal(typeof res.json?.error, 'string');
});

test('a store that throws becomes a 500 that does not leak the error message', async () => {
  const broken = { ...createStore(), list() { throw new Error('db password is hunter2'); } };
  const res = await inject(createApp(broken), { url: '/tasks' });
  assert.equal(res.status, 500);
  assert.equal(typeof res.json?.error, 'string');
  assert.doesNotMatch(res.body, /hunter2/);
});

test('the app works with an async store (methods return promises)', async () => {
  const sync = createStore();
  const store = Object.fromEntries(Object.entries(sync).map(([k, fn]) => [k, async (...args) => fn(...args)]));
  const app = createApp(store);
  assert.equal((await inject(app, { method: 'POST', url: '/tasks', body: { title: 'later' } })).status, 201);
  assert.equal((await inject(app, { url: '/tasks/1' })).json.title, 'later');
  assert.equal((await inject(app, { url: '/tasks' })).json.length, 1);
});

test('an async store that rejects becomes a 500, not a hung request', async () => {
  const store = { ...createStore(), async list() { throw new Error('connection reset'); } };
  const res = await inject(createApp(store), { url: '/tasks' });
  assert.equal(res.status, 500);
});
`;

const M4_HIDDEN = js`import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';

test('404 and 500 responses are JSON', async () => {
  const broken = { ...createStore(), async get() { throw new Error('x'); } };
  const app = createApp(broken);
  assert.match(String((await inject(app, { url: '/missing' })).headers['content-type']), /application\/json/);
  const res = await inject(app, { url: '/tasks/1' });
  assert.equal(res.status, 500);
  assert.match(String(res.headers['content-type']), /application\/json/);
});

test('a rejected add in POST is a 500', async () => {
  const store = { ...createStore(), async add() { throw new Error('disk full'); } };
  const res = await inject(createApp(store), { method: 'POST', url: '/tasks', body: { title: 'x' } });
  assert.equal(res.status, 500);
  assert.doesNotMatch(res.body, /disk full/);
});

test('validation errors are still 400 after the error handler is added', async () => {
  const res = await inject(createApp(createStore()), { method: 'POST', url: '/tasks', body: { title: '' } });
  assert.equal(res.status, 400);
});
`;

const FINAL_HIDDEN = js`import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';

test('end to end: create, update, filter, sort, delete, against an async store', async () => {
  const sync = createStore();
  const store = Object.fromEntries(Object.entries(sync).map(([k, fn]) => [k, async (...args) => fn(...args)]));
  const app = createApp(store);
  for (const title of ['write docs', 'fix bug', 'ship it']) {
    assert.equal((await inject(app, { method: 'POST', url: '/tasks', body: { title } })).status, 201);
  }
  assert.equal((await inject(app, { method: 'PATCH', url: '/tasks/2', body: { done: true } })).status, 200);
  assert.deepEqual((await inject(app, { url: '/tasks?done=true' })).json.map((t) => t.title), ['fix bug']);
  assert.deepEqual((await inject(app, { url: '/tasks?sort=-title' })).json.map((t) => t.id), [1, 3, 2]);
  assert.equal((await inject(app, { method: 'DELETE', url: '/tasks/3' })).status, 204);
  assert.equal((await inject(app, { method: 'POST', url: '/tasks', body: { title: 'new' } })).json.id, 4);
  assert.deepEqual((await inject(app, { url: '/tasks' })).json.map((t) => t.id), [1, 2, 4]);
});

test('end to end: bad input never becomes a 500', async () => {
  const app = createApp(createStore());
  const statuses = [];
  statuses.push((await inject(app, { method: 'POST', url: '/tasks', headers: { 'content-type': 'application/json' }, body: '[' })).status);
  statuses.push((await inject(app, { method: 'POST', url: '/tasks', body: { title: { nested: true } } })).status);
  statuses.push((await inject(app, { method: 'PATCH', url: '/tasks/1', body: { done: true } })).status);
  statuses.push((await inject(app, { url: '/tasks?sort=__proto__' })).status);
  statuses.push((await inject(app, { method: 'DELETE', url: '/tasks/0' })).status);
  assert.deepEqual(statuses, [400, 400, 404, 400, 404]);
});
`;

const STARTER_APP = js`// Milestone 2 adds the Express app here: export function createApp(store = createStore()) { ... }
`;

export default {
  id: 'task-api',
  title: 'Task API',
  summary: 'Build a small JSON task API in four milestones: an in-memory store, Express routes, safe updates with filtering and sorting, then error handling that holds up against an async store.',
  language: 'js',
  starter: { 'README.md': README, 'src/store.js': STARTER_STORE, 'src/app.js': STARTER_APP },
  milestones: [
    {
      id: 'm1-store', title: 'The task store', xp: 30,
      brief: [
        'Write `createStore()` in `src/store.js`. It returns an object with four methods:',
        '',
        '- `add({ title })`: trims the title. A title that is not a string, or is empty or longer than 200 characters after trimming, returns `{ error: string }`. Otherwise it stores `{ id, title, done: false }` and returns `{ task }`. Ids start at 1 and are never reused.',
        '- `list()`: every task.',
        '- `get(id)`: the task, or `undefined`. `id` may be a number or a numeric string.',
        '- `remove(id)`: deletes the task and returns whether it existed.',
        '',
        'Everything the store returns is a copy, so a caller cannot change stored tasks by editing what it got back.',
      ].join('\n'),
      tests: { 'test/m1-store.test.js': M1_TESTS },
      hidden: { 'test/m1-store.hidden.test.js': M1_HIDDEN },
      reference: { 'README.md': README, 'src/store.js': STORE_M1, 'src/app.js': STARTER_APP },
    },
    {
      id: 'm2-routes', title: 'Read and create routes', xp: 40,
      brief: [
        'Write `createApp(store = createStore())` in `src/app.js`. It returns an Express app that parses JSON bodies and serves:',
        '',
        '- `GET /tasks`: 200 with the list.',
        '- `POST /tasks`: 201 with the created task, or 400 `{ error }` for an invalid title. Only the title comes from the client.',
        '- `GET /tasks/:id`: 200 with the task, or 404 `{ error }`.',
        '',
        'Test it with `inject(app, { method, url, body })`, which drives the app in process and returns `{ status, headers, body, json }`.',
      ].join('\n'),
      tests: { 'test/m2-routes.test.js': M2_TESTS },
      hidden: { 'test/m2-routes.hidden.test.js': M2_HIDDEN },
      reference: { 'README.md': README, 'src/store.js': STORE_M1, 'src/app.js': APP_M2 },
    },
    {
      id: 'm3-update', title: 'Update, delete, filter and sort', xp: 50,
      brief: [
        'Add `update(id, patch)` to the store. It returns `undefined` for a missing task. `patch` may set only `title` (validated like `add`) and `done` (a boolean). Any other key is an error. A rejected patch changes nothing.',
        '',
        'Then add these routes:',
        '',
        '- `PATCH /tasks/:id`: 200 with the updated task, 400 `{ error }` for a bad patch, 404 for a missing task.',
        '- `DELETE /tasks/:id`: 204 with no body, or 404.',
        '- `GET /tasks?done=true|false`: filters; any other value of `done` is a 400.',
        '- `GET /tasks?sort=`: accepts only `id` (the default), `-id`, `title` or `-title`; anything else is a 400. Check against an allowlist rather than building a sort from the raw value.',
      ].join('\n'),
      tests: { 'test/m3-update.test.js': M3_TESTS },
      hidden: { 'test/m3-update.hidden.test.js': M3_HIDDEN },
      reference: { 'README.md': README, 'src/store.js': STORE_M3, 'src/app.js': APP_M3 },
    },
    {
      id: 'm4-errors', title: 'Errors that hold up', xp: 60,
      brief: [
        'Make failures predictable:',
        '',
        '- A malformed JSON body is a 400 `{ error }`, not Express\'s HTML page.',
        '- An unknown route is a 404 `{ error }`.',
        '- Any other error is a 500 `{ error }` that never includes the original message, because it may hold secrets.',
        '- The app must work with an async store whose methods return promises. A rejected promise must become a 500. Express 4 does not catch it for you, so route the rejection to `next`.',
        '',
        'This milestone also runs a hidden end-to-end suite.',
      ].join('\n'),
      tests: { 'test/m4-errors.test.js': M4_TESTS },
      hidden: { 'test/m4-errors.hidden.test.js': M4_HIDDEN },
      reference: { 'README.md': README, 'src/store.js': STORE_M3, 'src/app.js': APP_M4 },
    },
  ],
  final: { title: 'End-to-end suite', hidden: { 'test/final.hidden.test.js': FINAL_HIDDEN } },
};
