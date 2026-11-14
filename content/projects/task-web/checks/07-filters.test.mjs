import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, button, cleanup, createFakeApi, expectTitles, field, load, mount, rowTexts, screen, settle, until } from './_helpers.mjs';

afterEach(cleanup);

const statusSelect = () => {
  const select = field(document.body, /^status$/i);
  assert.equal(select.tagName, 'SELECT', 'The "Status" filter should be a <select>.');
  return select;
};
const statusOf = (call) => call.query.get('status');

function mixedTasks() {
  return createFakeApi({ tasks: [{ title: 'Pay rent', status: 'done' }, 'Buy milk', { title: 'Write report', status: 'doing' }, { title: 'File taxes', status: 'done' }] });
}

test('listTasks puts the filters in the query string and leaves out empty ones', async () => {
  const { createClient } = await load();
  const urls = [];
  const client = createClient({ baseUrl: BASE, fetch: async (url) => { urls.push(new URL(String(url))); return new Response('{"items":[],"nextCursor":null}', { status: 200, headers: { 'content-type': 'application/json' } }); } });
  await client.listTasks({ status: 'done', cursor: 'abc=', sort: undefined, tag: '' });
  const [url] = urls;
  assert.equal(`${url.origin}${url.pathname}`, `${BASE}/tasks`);
  assert.equal(url.searchParams.get('status'), 'done');
  assert.equal(url.searchParams.get('cursor'), 'abc=', 'Encode values with URLSearchParams, so a cursor with "=" or "+" arrives unchanged.');
  assert.ok(!url.searchParams.has('sort') && !url.searchParams.has('tag'), `Leave out undefined and empty values; the request was ${url.search}.`);
  await client.listTasks();
  assert.equal(urls[1].search, '', 'listTasks() with no filters should request /tasks with no query string.');
});

test('a "Status" select filters the list through the request', async () => {
  const fake = mixedTasks();
  const { user } = await mount({ fake });
  await expectTitles(['File taxes', 'Write report', 'Buy milk', 'Pay rent']);
  const select = statusSelect();
  for (const value of ['', 'todo', 'doing', 'done']) assert.ok([...select.options].some((option) => option.value === value), `The Status select needs an option with value="${value}"${value ? '' : ' for "All"'}.`);
  await user.selectOptions(select, 'done');
  await expectTitles(['File taxes', 'Pay rent'], 'With Status "done", the Tasks list');
  assert.equal(statusOf(fake.callsTo('GET', '/tasks').at(-1)), 'done', 'Filter on the server: send GET /tasks?status=done instead of hiding rows in the browser.');
  await user.selectOptions(select, '');
  await expectTitles(['File taxes', 'Write report', 'Buy milk', 'Pay rent'], 'Back on "All", the Tasks list');
  assert.equal(statusOf(fake.callsTo('GET', '/tasks').at(-1)), null, '"All" should send no status at all.');
});

test('the status filter is kept in the address bar', async () => {
  const { user } = await mount({ fake: mixedTasks() });
  await expectTitles(['File taxes', 'Write report', 'Buy milk', 'Pay rent']);
  await user.selectOptions(statusSelect(), 'doing');
  await until(() => assert.equal(new URLSearchParams(window.location.search).get('status'), 'doing', `After choosing "doing", the URL should end in ?status=doing (history.pushState or replaceState); it is ${window.location.href}.`));
  await user.selectOptions(statusSelect(), '');
  await until(() => assert.equal(new URLSearchParams(window.location.search).has('status'), false, `On "All", remove status from the URL; it is ${window.location.href}.`));
});

test('opening the page with ?status=doing starts with that filter', async () => {
  const fake = mixedTasks();
  await mount({ fake, url: '/?status=doing' });
  await expectTitles(['Write report']);
  assert.equal(statusOf(fake.callsTo('GET', '/tasks')[0]), 'doing', 'Read the filter from window.location.search before the first request, so the first GET already has status=doing.');
  assert.equal(fake.callsTo('GET', '/tasks').length, 1, 'One request is enough: start with the filter from the URL instead of loading everything first.');
  assert.equal(statusSelect().value, 'doing', 'The select should show the filter from the URL.');
});

test('"Load more" appends the next page and disappears after the last one', async () => {
  const fake = createFakeApi({ tasks: Array.from({ length: 25 }, (_, index) => `Task ${index + 1}`) });
  const { user } = await mount({ fake });
  await until(() => assert.equal(rowTexts().length, 20, `The first page has 20 tasks (task-api's default limit); the list shows ${rowTexts().length}.`));
  await user.click(button(/load more/i));
  await until(() => assert.equal(rowTexts().length, 25, `After "Load more", all 25 tasks should be listed, the first page followed by the second; the list shows ${rowTexts().length}.`));
  const rows = rowTexts();
  assert.ok(rows[0].includes('Task 25') && rows[19].includes('Task 6') && rows[24].includes('Task 1'), 'Append the next page after the rows you already have.');
  assert.ok(fake.callsTo('GET', '/tasks').at(-1).query.get('cursor'), 'Ask for the next page with ?cursor=<nextCursor from the previous answer>.');
  await settle();
  assert.ok(screen.queryByRole('button', { name: /load more/i }) == null, 'When nextCursor is null there is no next page: hide the "Load more" button.');
});

test('a slow answer for an old filter never replaces the list for the new one', async () => {
  const fake = mixedTasks();
  fake.hold('GET', '/tasks', 2);
  const { user } = await mount({ fake });
  await until(() => assert.equal(fake.callsTo('GET', '/tasks').length, 1));
  await user.selectOptions(statusSelect(), 'done');
  await until(() => assert.equal(fake.callsTo('GET', '/tasks').length, 2, 'Changing the filter should send a new GET /tasks.'));
  const [oldCall, newCall] = fake.callsTo('GET', '/tasks');
  const heldFor = (call) => fake.held.find((entry) => entry.call === call);
  // The answer for "done" arrives first; the old answer for "all" (unless it was aborted) arrives after it.
  heldFor(newCall)?.release();
  await settle();
  heldFor(oldCall)?.release();
  await settle();
  await expectTitles(['File taxes', 'Pay rent'], 'The list for "done", even after the late answer for "all" arrived,');
  assert.equal(fake.callsTo('GET', '/tasks')[0].signal?.aborted ?? false, true, 'Abort the old request when the filter changes (the effect cleanup), so its answer is never used.');
});
