import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { button, cleanup, createFakeApi, expectAlert, expectTitles, mount, rowTexts, screen, until } from './_helpers.mjs';

afterEach(cleanup);

const statusTexts = () => screen.queryAllByRole('status').map((element) => element.textContent.replace(/\s+/g, ' ').trim());

test('while the first page loads, an element with role="status" says it is loading', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  fake.hold('GET', '/tasks');
  await mount({ fake });
  await until(() => assert.ok(statusTexts().some((text) => /loading/i.test(text)), `While GET /tasks is on its way, show something like <p role="status">Loading tasks…</p>. Status elements now: ${statusTexts().map((text) => `"${text}"`).join(', ') || 'none'}.`));
  fake.releaseAll();
  await expectTitles(['Write report']);
});

test('the loading message goes away when the list arrives', async () => {
  await mount({ fake: createFakeApi({ tasks: ['Write report'] }) });
  await expectTitles(['Write report']);
  assert.ok(screen.queryByText(/loading/i) == null, 'Once the tasks are shown, the loading message should be gone.');
});

test('an empty list says there are no tasks', async () => {
  await mount({ fake: createFakeApi() });
  await until(() => assert.ok(screen.queryByText(/no tasks/i), 'When GET /tasks answers with no items, say so: for example "No tasks yet."'));
  assert.ok(screen.queryByText(/loading/i) == null, 'The loading message should be gone once the empty answer arrived.');
  assert.deepEqual(screen.queryByRole('list', { name: 'Tasks' }) ? rowTexts() : [], [], 'An empty answer should show no rows.');
});

test('a failed load shows the server\'s message in an alert', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  fake.failNext('GET', '/tasks', { status: 500, code: 'internal', message: 'Something went wrong on our side.' });
  await mount({ fake });
  await expectAlert(/Something went wrong on our side\./, 'the message from the ApiError');
  assert.ok(screen.queryByText(/loading/i) == null, 'After a failure, the loading message should be gone.');
  assert.ok(screen.queryByText(/no tasks/i) == null, 'A failed load is not an empty list: do not say "no tasks" when the list could not be loaded.');
});

test('a load that gets no answer shows an alert too', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  fake.failNext('GET', '/tasks', { network: true });
  await mount({ fake });
  await until(() => assert.ok(screen.queryAllByRole('alert').length > 0, 'When fetch rejects (offline), show the ApiError\'s message in role="alert".'));
});

test('"Try again" loads the list again after a failure', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  fake.failNext('GET', '/tasks', { status: 503, code: 'unavailable', message: 'Try again in a minute.' });
  const { user } = await mount({ fake });
  await expectAlert(/Try again in a minute\./);
  await user.click(button(/try again/i));
  await expectTitles(['Write report'], 'After "Try again", the Tasks list');
  assert.equal(fake.callsTo('GET', '/tasks').length, 2, 'Try again should send GET /tasks once more.');
  assert.ok(screen.queryByText(/Try again in a minute\./) == null, 'The old error should be gone once the list loaded.');
});
