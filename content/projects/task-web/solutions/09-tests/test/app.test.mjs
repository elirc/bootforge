import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../testing/harness.mjs';
import { fakeApi } from './fake-api.mjs';

const { renderApp, createClient, screen, within, waitFor, act, cleanup } = await setup();
afterEach(cleanup);

const BASE = 'http://api.test';

/** Renders the app against a fresh fake API and waits for the first list. */
async function start(options) {
  const api = fakeApi(options);
  const { user } = renderApp(createClient({ baseUrl: BASE, fetch: api.fetch }));
  return { api, user };
}

const titles = () => within(screen.getByRole('list', { name: 'Tasks' })).queryAllByRole('listitem').map((item) => item.textContent);
const pause = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

test('shows the tasks from the API, newest first', async () => {
  await start({ tasks: ['Buy milk', 'Write report'] });
  await waitFor(() => assert.equal(titles().length, 2));
  assert.match(titles()[0], /Write report/);
});

test('a failed load shows the error in an alert, not an empty list', async () => {
  const api = fakeApi({ tasks: ['Write report'] });
  api.fail('GET', /^\/tasks$/, 500, 'internal', 'The database is down.');
  renderApp(createClient({ baseUrl: BASE, fetch: api.fetch }));
  const alert = await screen.findByRole('alert');
  assert.match(alert.textContent, /The database is down\./);
  assert.ok(screen.queryByText(/no tasks/i) == null);
});

test('a blank title is caught before any request is sent', async () => {
  const { api, user } = await start();
  await screen.findByText(/no tasks/i);
  const form = screen.getByRole('form', { name: 'New task' });
  await user.type(within(form).getByLabelText('Title'), '   ');
  await user.click(within(form).getByRole('button', { name: /add task/i }));
  await waitFor(() => assert.equal(within(form).getByLabelText('Title').getAttribute('aria-invalid'), 'true'));
  assert.equal(api.calls.filter((call) => call.method === 'POST').length, 0);
});

test('a toggle the server refuses is rolled back and explained', async () => {
  const { api, user } = await start({ tasks: ['Write report'] });
  const box = await screen.findByRole('checkbox', { name: 'Write report' });
  api.fail('PATCH', /^\/tasks\/\d+$/, 500, 'internal', 'Could not save.');
  await user.click(box);
  await waitFor(() => assert.match(screen.getByRole('alert').textContent, /Could not save\./));
  assert.equal(screen.getByRole('checkbox', { name: 'Write report' }).checked, false);
});

test('after a 409, saving again uses the new version and wins', async () => {
  const { api, user } = await start({ tasks: ['Write report'] });
  await user.click(await screen.findByRole('button', { name: 'Edit Write report' }));
  api.edit(1, { title: 'Their title' });
  const form = screen.getByRole('form', { name: 'Edit task' });
  await user.clear(within(form).getByLabelText('Title'));
  await user.type(within(form).getByLabelText('Title'), 'My title');
  await user.click(within(form).getByRole('button', { name: 'Save' }));
  await screen.findByText(/Their title/);
  await user.click(within(screen.getByRole('form', { name: 'Edit task' })).getByRole('button', { name: 'Save' }));
  await waitFor(() => assert.ok(screen.queryByRole('form', { name: 'Edit task' }) == null));
  assert.equal(api.rows[0].title, 'My title');
});

test('Undo restores the deleted task on the server', async () => {
  const { api, user } = await start({ tasks: ['Write report'] });
  await user.click(await screen.findByRole('button', { name: 'Delete Write report' }));
  await user.click(await screen.findByRole('button', { name: /undo/i }));
  await waitFor(() => assert.equal(titles().length, 1));
  assert.ok(api.calls.some((call) => call.method === 'POST' && call.path === '/tasks/1/restore'));
  assert.equal(api.rows[0].deleted, false);
});

test('the status filter is sent to the API and kept in the URL', async () => {
  const { api, user } = await start({ tasks: [{ title: 'Done one', status: 'done' }, 'Open one'] });
  await waitFor(() => assert.equal(titles().length, 2));
  await user.selectOptions(screen.getByLabelText('Status'), 'done');
  await waitFor(() => assert.equal(titles().length, 1));
  assert.equal(api.calls.at(-1).query.get('status'), 'done');
  assert.equal(new URLSearchParams(window.location.search).get('status'), 'done');
});

test('"Load more" adds the next page under the first', async () => {
  const { user } = await start({ tasks: ['One', 'Two', 'Three'], pageSize: 2 });
  await waitFor(() => assert.equal(titles().length, 2));
  await user.click(screen.getByRole('button', { name: /load more/i }));
  await waitFor(() => assert.equal(titles().length, 3));
  assert.match(titles()[0], /Three/);
  assert.ok(screen.queryByRole('button', { name: /load more/i }) == null);
});

test('signing out forgets the token', async () => {
  const api = fakeApi();
  const client = createClient({ baseUrl: BASE, fetch: api.fetch });
  await client.signIn('ana@example.com', 'a long password');
  await client.listTasks();
  assert.equal(api.calls.at(-1).authorization, 'Bearer secret-token');
  await client.signOut();
  await client.listTasks();
  assert.equal(api.calls.at(-1).authorization, null);
});

test('a late answer for the old filter does not replace the new list', async () => {
  const api = fakeApi({ tasks: [{ title: 'Done one', status: 'done' }, 'Open one'] });
  api.hold(2);
  const { user } = renderApp(createClient({ baseUrl: BASE, fetch: api.fetch }));
  await waitFor(() => assert.equal(api.held.length, 1));
  await user.selectOptions(screen.getByLabelText('Status'), 'done');
  await waitFor(() => assert.equal(api.held.length, 2));
  api.held[1]();
  await pause();
  api.held[0]();
  await pause();
  await waitFor(() => assert.equal(titles().length, 1));
  assert.match(titles()[0], /Done one/);
});
