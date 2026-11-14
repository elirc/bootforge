import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, button, cleanup, createFakeApi, expectAlert, expectTitles, load, mount, screen, settle, until, within } from './_helpers.mjs';

afterEach(cleanup);

const undoStatus = () => screen.queryAllByRole('status').find((element) => within(element).queryByRole('button', { name: /undo/i }));

test('deleteTask sends DELETE <baseUrl>/tasks/:id, and restoreTask sends POST <baseUrl>/tasks/:id/restore', async () => {
  const { createClient } = await load();
  const fake = createFakeApi({ tasks: ['Write report'] });
  const client = createClient({ baseUrl: BASE, fetch: fake.fetch });
  assert.equal(typeof client.deleteTask, 'function', 'The client needs a deleteTask(id) method.');
  assert.equal(typeof client.restoreTask, 'function', 'The client needs a restoreTask(id) method.');
  const deleted = await client.deleteTask(1);
  assert.equal(fake.callsTo('DELETE', /^\/tasks\/1$/).length, 1, `deleteTask(1) should send DELETE ${BASE}/tasks/1.`);
  assert.ok(deleted === null || deleted === undefined, 'A 204 has no body: deleteTask should resolve to null or undefined, without calling response.json().');
  const restored = await client.restoreTask(1);
  assert.equal(fake.callsTo('POST', /^\/tasks\/1\/restore$/).length, 1, `restoreTask(1) should send POST ${BASE}/tasks/1/restore.`);
  assert.equal(restored?.title, 'Write report', 'restoreTask should resolve to the restored task.');
});

test('"Delete <title>" removes the task without a confirm dialog', async () => {
  const fake = createFakeApi({ tasks: ['Buy milk', 'Write report'] });
  const { user } = await mount({ fake });
  await expectTitles(['Write report', 'Buy milk']);
  let asked = false;
  const confirm = window.confirm;
  window.confirm = () => { asked = true; return true; };
  try {
    await user.click(button('Delete Write report'));
    await expectTitles(['Buy milk'], 'After deleting "Write report", the Tasks list');
  } finally {
    window.confirm = confirm;
  }
  assert.equal(asked, false, 'Do not ask "Are you sure?": the delete can be undone, which is kinder and faster.');
  assert.equal(fake.callsTo('DELETE', /^\/tasks\/\d+$/).length, 1);
  assert.equal(fake.task(2).title, 'Write report');
  assert.equal(fake.tasks().length, 1, 'The task should be deleted on the server.');
});

test('after a delete, a status message offers Undo, and Undo brings the task back', async () => {
  const fake = createFakeApi({ tasks: ['Buy milk', 'Write report', 'Call Ana'] });
  const { user } = await mount({ fake });
  await expectTitles(['Call Ana', 'Write report', 'Buy milk']);
  await user.click(button('Delete Write report'));
  await expectTitles(['Call Ana', 'Buy milk']);
  let status;
  await until(() => {
    status = undoStatus();
    assert.ok(status, 'After a delete, show a role="status" message (such as "Deleted “Write report”.") with an "Undo" button in it.');
  });
  assert.match(status.textContent, /Write report/, 'The message should name the task that was deleted.');
  await user.click(within(status).getByRole('button', { name: /undo/i }));
  await until(() => assert.equal(fake.callsTo('POST', /^\/tasks\/2\/restore$/).length, 1, 'Undo should send POST /tasks/2/restore.'));
  await expectTitles(['Call Ana', 'Write report', 'Buy milk'], 'After Undo, the Tasks list (back in its place, newest first)');
  await until(() => assert.ok(undoStatus() == null, 'Remove the Undo message once the task is back.'));
});

test('a failed delete keeps the task and shows an alert', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  const { user } = await mount({ fake });
  await expectTitles(['Write report']);
  fake.failNext('DELETE', /^\/tasks\/\d+$/, { status: 500, code: 'internal', message: 'The database is busy.' });
  await user.click(button('Delete Write report'));
  await expectAlert(/The database is busy\./);
  await settle();
  await expectTitles(['Write report'], 'A delete the server refused must leave the task in the list');
  assert.ok(undoStatus() == null, 'Nothing was deleted, so there is nothing to undo.');
});
