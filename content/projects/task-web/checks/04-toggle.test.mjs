import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, cleanup, createFakeApi, expectAlert, expectTitles, load, mount, screen, settle, until } from './_helpers.mjs';

afterEach(cleanup);

const checkbox = (title) => {
  const box = screen.queryByRole('checkbox', { name: title });
  assert.ok(box, `There is no checkbox named "${title}". Give each task <input type="checkbox"> with a <label> that holds the title.`);
  return box;
};

test('updateTask sends PATCH <baseUrl>/tasks/:id with the version and the changes', async () => {
  const { createClient } = await load();
  const fake = createFakeApi({ tasks: ['Write report'] });
  const client = createClient({ baseUrl: BASE, fetch: fake.fetch });
  assert.equal(typeof client.updateTask, 'function', 'The client needs an updateTask(id, version, changes) method.');
  const task = await client.updateTask(1, 1, { status: 'done' });
  const [call] = fake.callsTo('PATCH', /^\/tasks\/1$/);
  assert.ok(call, `updateTask(1, ...) should send PATCH ${BASE}/tasks/1.`);
  assert.match(call.headers['content-type'] ?? '', /application\/json/, 'Send Content-Type: application/json.');
  assert.deepEqual(call.body, { status: 'done', version: 1 }, 'The body should hold the changes plus the version: { status: "done", version: 1 }.');
  assert.equal(task?.version, 2, 'updateTask should resolve to the updated task from the answer.');
});

test('each task has a checkbox named by its title, checked when the task is done', async () => {
  await mount({ fake: createFakeApi({ tasks: [{ title: 'Buy milk', status: 'done' }, 'Write report'] }) });
  await expectTitles(['Write report', 'Buy milk']);
  assert.equal(checkbox('Write report').checked, false, '"Write report" is todo, so its checkbox is not checked.');
  assert.equal(checkbox('Buy milk').checked, true, '"Buy milk" is done, so its checkbox is checked.');
});

test('a toggle shows the new state at once, before the server answers', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  const { user } = await mount({ fake });
  await expectTitles(['Write report']);
  fake.hold('PATCH', /^\/tasks\/\d+$/);
  await user.click(checkbox('Write report'));
  await until(() => assert.equal(fake.callsTo('PATCH', /^\/tasks\/1$/).length, 1, 'Clicking the checkbox should send PATCH /tasks/1.'));
  assert.equal(checkbox('Write report').checked, true, 'Optimistic update: the checkbox should be checked while the PATCH is still on its way.');
  assert.deepEqual(fake.callsTo('PATCH', /^\/tasks\/1$/)[0].body, { status: 'done', version: 1 }, 'Checking a todo task should send { status: "done", version: <the task\'s version> }.');
  fake.releaseAll();
  await settle();
  assert.equal(checkbox('Write report').checked, true, 'After the server agreed, the checkbox stays checked.');
});

test('when the server rejects a toggle, the checkbox goes back and an alert says why', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  const { user } = await mount({ fake });
  await expectTitles(['Write report']);
  fake.failNext('PATCH', /^\/tasks\/\d+$/, { status: 500, code: 'internal', message: 'The database is busy.' });
  await user.click(checkbox('Write report'));
  await expectAlert(/The database is busy\./, 'the ApiError message, so the learner knows the change did not happen');
  await until(() => assert.equal(checkbox('Write report').checked, false, 'Roll back: the checkbox should be unchecked again, because the task is still todo on the server.'));
});

test('the next change uses the version from the server\'s last answer', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  const { user } = await mount({ fake });
  await expectTitles(['Write report']);
  await user.click(checkbox('Write report'));
  await until(() => assert.equal(fake.task(1).status, 'done'));
  await settle();
  await user.click(checkbox('Write report'));
  await until(() => assert.equal(fake.callsTo('PATCH', /^\/tasks\/1$/).length, 2));
  const second = fake.callsTo('PATCH', /^\/tasks\/1$/)[1].body;
  assert.deepEqual(second, { status: 'todo', version: 2 }, 'Unchecking should send { status: "todo", version: 2 }: replace the task in the list with the one the PATCH answered, which has the new version.');
  await until(() => assert.equal(fake.task(1).status, 'todo'));
  assert.equal(screen.queryAllByRole('alert').length, 0, 'No error should be shown: both changes were accepted.');
});
