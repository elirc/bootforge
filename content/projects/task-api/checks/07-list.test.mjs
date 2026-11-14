import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTask, status, taskShape, validationError, withApp } from './_helpers.mjs';

const titles = (res) => res.json.items.map((task) => task.title);

async function list(api, query = '') {
  const res = await api('GET', `/tasks${query}`);
  status(res, 200);
  assert.ok(Array.isArray(res.json?.items), `GET /tasks should answer { "items": [...], "nextCursor": ... } but sent: ${res.text.slice(0, 200)}`);
  assert.ok('nextCursor' in res.json, 'GET /tasks should always include nextCursor (null on the last page).');
  return res;
}

/** Follows nextCursor until it is null and returns every item, checking the page sizes on the way. */
async function allPages(api, query, limit) {
  const items = [];
  let cursor = null;
  for (let page = 1; page <= 50; page++) {
    const res = await list(api, `?${query}${query ? '&' : ''}limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    assert.ok(res.json.items.length <= limit, `Page ${page} has ${res.json.items.length} items but limit is ${limit}.`);
    items.push(...res.json.items);
    cursor = res.json.nextCursor;
    if (cursor === null) return items;
    assert.equal(typeof cursor, 'string', 'nextCursor should be a string or null.');
    assert.equal(res.json.items.length, limit, `Page ${page} is not the last page, so it should be full.`);
  }
  assert.fail('Followed nextCursor for 50 pages without reaching the end. nextCursor must be null on the last page.');
}

test('GET /tasks answers { items, nextCursor } with the newest task first', () => withApp(async ({ api, clock }) => {
  assert.deepEqual((await list(api)).json, { items: [], nextCursor: null });
  for (const title of ['first', 'second', 'third']) {
    clock.advance(1000);
    await createTask(api, { title });
  }
  const res = await list(api);
  res.json.items.forEach((task) => taskShape(task, 'Each item'));
  assert.deepEqual(titles(res), ['third', 'second', 'first']);
  assert.equal(res.json.nextCursor, null);
}));

test('deleted tasks are not listed', () => withApp(async ({ api }) => {
  await createTask(api, { title: 'keep' });
  const drop = await createTask(api, { title: 'drop' });
  await api('DELETE', `/tasks/${drop.id}`);
  assert.deepEqual(titles(await list(api)), ['keep']);
}));

test('status, priority and tag filter the list, and combine with AND', () => withApp(async ({ api, clock }) => {
  const make = async (title, fields, taskStatus) => {
    clock.advance(1000);
    const task = await createTask(api, { title, ...fields });
    if (taskStatus) status(await api('PATCH', `/tasks/${task.id}`, { json: { version: 1, status: taskStatus } }), 200);
  };
  await make('a', { priority: 'high', tags: ['work'] }, 'doing');
  await make('b', { priority: 'low', tags: ['work', 'home'] }, 'doing');
  await make('c', { priority: 'high', tags: ['home'] });
  await make('d', { priority: 'high', tags: ['homework'] }, 'done');

  assert.deepEqual(titles(await list(api, '?status=doing')), ['b', 'a']);
  assert.deepEqual(titles(await list(api, '?priority=high')), ['d', 'c', 'a']);
  assert.deepEqual(titles(await list(api, '?tag=home')), ['c', 'b'], 'tag=home must match the exact tag, not "homework".');
  assert.deepEqual(titles(await list(api, '?tag=Work')), ['b', 'a'], 'Clean the tag in the query the same way stored tags are cleaned.');
  assert.deepEqual(titles(await list(api, '?status=doing&priority=high&tag=work')), ['a']);
  assert.deepEqual(titles(await list(api, '?status=done&tag=work')), []);
}));

test('sort and order choose the ordering: createdAt, updatedAt or title, asc or desc', () => withApp(async ({ api, clock }) => {
  const made = {};
  for (const title of ['pear', 'apple', 'mango']) {
    clock.advance(1000);
    made[title] = await createTask(api, { title });
  }
  clock.advance(1000);
  await api('PATCH', `/tasks/${made.pear.id}`, { json: { version: 1, description: 'touched last' } });

  assert.deepEqual(titles(await list(api, '?sort=title&order=asc')), ['apple', 'mango', 'pear']);
  assert.deepEqual(titles(await list(api, '?sort=title')), ['pear', 'mango', 'apple'], 'order defaults to desc for every sort.');
  assert.deepEqual(titles(await list(api, '?order=asc')), ['pear', 'apple', 'mango'], 'sort defaults to createdAt.');
  assert.deepEqual(titles(await list(api, '?sort=updatedAt')), ['pear', 'mango', 'apple']);
}));

test('limit sets the page size: 20 by default', () => withApp(async ({ api }) => {
  for (let n = 1; n <= 23; n++) await createTask(api, { title: `task ${n}` });
  const first = await list(api);
  assert.equal(first.json.items.length, 20, 'Without limit a page holds 20 tasks.');
  assert.equal(typeof first.json.nextCursor, 'string', 'There are more tasks, so nextCursor should be a string.');
  assert.equal((await list(api, '?limit=100')).json.nextCursor, null);
  const exact = await list(api, '?limit=23');
  assert.equal(exact.json.items.length, 23);
  assert.equal(exact.json.nextCursor, null, 'When the page holds the last task, nextCursor is null. Fetch limit + 1 rows to find out.');
}));

test('following nextCursor visits every task exactly once, also when many share a timestamp', () => withApp(async ({ api, clock }) => {
  // 25 tasks in 5 groups of 5 that share createdAt: the sort value alone cannot order them.
  const created = [];
  for (let n = 0; n < 25; n++) {
    if (n % 5 === 0) clock.advance(1000);
    created.push(await createTask(api, { title: `task ${String(n).padStart(2, '0')}` }));
  }
  const expected = [...created].sort((a, b) => b.createdAt - a.createdAt || b.id - a.id).map((task) => task.id);
  const seen = (await allPages(api, '', 10)).map((task) => task.id);
  assert.equal(new Set(seen).size, seen.length, 'A task appeared on two pages. Break ties on id, in the ORDER BY and in the cursor.');
  assert.equal(seen.length, 25, `Paging returned ${seen.length} of 25 tasks. Rows that share createdAt with the cursor row must not be skipped.`);
  assert.deepEqual(seen, expected, 'Order by createdAt, then by id in the same direction.');

  const ascending = (await allPages(api, 'order=asc', 7)).map((task) => task.id);
  assert.deepEqual(ascending, [...expected].reverse());
}));

test('cursors work together with filters and with sort=title', () => withApp(async ({ api }) => {
  const names = ['kiwi', 'apple', 'fig', 'banana', 'grape', 'cherry', 'lemon', 'date', 'elderberry'];
  for (const [index, title] of names.entries()) await createTask(api, { title, priority: index % 3 === 0 ? 'low' : 'high' });
  const high = names.filter((_, index) => index % 3 !== 0).sort();
  assert.deepEqual((await allPages(api, 'sort=title&order=asc&priority=high', 2)).map((task) => task.title), high);
  assert.deepEqual((await allPages(api, 'sort=title&order=desc', 4)).map((task) => task.title), [...names].sort().reverse());
}));

test('a task created between two page requests does not repeat or shift results', () => withApp(async ({ api, clock }) => {
  for (let n = 1; n <= 6; n++) {
    clock.advance(1000);
    await createTask(api, { title: `task ${n}` });
  }
  const first = await list(api, '?limit=3');
  assert.deepEqual(titles(first), ['task 6', 'task 5', 'task 4']);
  clock.advance(1000);
  await createTask(api, { title: 'arrived late' });
  const second = await list(api, `?limit=3&cursor=${encodeURIComponent(first.json.nextCursor)}`);
  assert.deepEqual(titles(second), ['task 3', 'task 2', 'task 1'], 'The cursor must mean "after this row", not "skip N rows". OFFSET repeats task 4 here.');
}));

test('bad query values are a 400 that names the parameter', () => withApp(async ({ api }) => {
  await createTask(api);
  // A query value that does not parse is a 400 (the body rule, 422, is for fields of a body that was read).
  validationError(await api('GET', '/tasks?status=archived'), ['status'], 400);
  validationError(await api('GET', '/tasks?priority=urgent'), ['priority'], 400);
  validationError(await api('GET', '/tasks?sort=dueDate'), ['sort'], 400);
  validationError(await api('GET', '/tasks?order=up'), ['order'], 400);
  validationError(await api('GET', '/tasks?limit=0'), ['limit'], 400);
  validationError(await api('GET', '/tasks?limit=101'), ['limit'], 400);
  validationError(await api('GET', '/tasks?limit=ten'), ['limit'], 400);
  validationError(await api('GET', '/tasks?cursor=not-a-cursor'), ['cursor'], 400);
  validationError(await api('GET', '/tasks?limit=0&sort=size'), ['limit', 'sort'], 400);
}));
