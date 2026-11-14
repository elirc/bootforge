import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, button, cleanup, createFakeApi, expectAlert, expectTitles, field, form, load, mount, screen, settle, until } from './_helpers.mjs';

afterEach(cleanup);

async function openEditor(fake, title = 'Write report') {
  const mounted = await mount({ fake });
  await expectTitles([title]);
  await mounted.user.click(button(`Edit ${title}`));
  let editor;
  await until(() => { editor = form('Edit task'); });
  return { ...mounted, editor, input: field(editor, /^title$/i) };
}

test('getTask sends GET <baseUrl>/tasks/:id and resolves to the task', async () => {
  const { createClient } = await load();
  const fake = createFakeApi({ tasks: ['Write report'] });
  const client = createClient({ baseUrl: BASE, fetch: fake.fetch });
  assert.equal(typeof client.getTask, 'function', 'The client needs a getTask(id) method.');
  const task = await client.getTask(1);
  assert.equal(fake.callsTo('GET', /^\/tasks\/1$/).length, 1, `getTask(1) should send GET ${BASE}/tasks/1.`);
  assert.equal(task?.title, 'Write report');
});

test('"Edit <title>" opens a form named "Edit task" with the title filled in', async () => {
  const { input } = await openEditor(createFakeApi({ tasks: ['Write report'] }));
  assert.equal(input.value, 'Write report', 'The Title field of the edit form should start with the current title.');
  button('Save', form('Edit task'));
  button('Cancel', form('Edit task'));
});

test('Save sends the version the form was opened with, and the list shows the new title', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  const { user, input, editor } = await openEditor(fake);
  await user.clear(input);
  await user.type(input, 'Write the report');
  await user.click(button('Save', editor));
  await until(() => assert.ok(screen.queryByRole('form', { name: 'Edit task' }) == null, 'After a successful save, close the edit form.'));
  await expectTitles(['Write the report']);
  assert.deepEqual(fake.callsTo('PATCH', /^\/tasks\/1$/)[0]?.body, { title: 'Write the report', version: 1 }, 'Save should send { title, version } with the version of the task the form was opened with.');
});

test('a 409 says the task changed, shows its current title, keeps your text, and fetches the latest version', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  const { user, input, editor } = await openEditor(fake);
  fake.update(1, { title: 'Changed elsewhere' }); // Another tab saves first: version 2 on the server.
  await user.clear(input);
  await user.type(input, 'My version');
  await user.click(button('Save', editor));
  await expectAlert(/changed/i, 'tell the learner someone else saved first');
  await until(() => assert.ok(screen.queryAllByText(/Changed elsewhere/).length > 0, 'Show the title that is on the server now ("Changed elsewhere"), so the learner can decide.'));
  assert.ok(fake.callsTo('GET', /^\/tasks\/1$/).length >= 1, 'After a 409, fetch the task again (GET /tasks/1) to learn its current version.');
  assert.ok(screen.queryByRole('form', { name: 'Edit task' }), 'Keep the edit form open after a conflict.');
  assert.equal(field(form('Edit task'), /^title$/i).value, 'My version', 'Keep what the learner typed: a conflict must not throw their work away.');
});

test('saving again after a conflict sends the new version and succeeds', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  const { user, input, editor } = await openEditor(fake);
  fake.update(1, { title: 'Changed elsewhere' });
  await user.clear(input);
  await user.type(input, 'My version');
  await user.click(button('Save', editor));
  await expectAlert(/changed/i);
  await settle();
  await user.click(button('Save', form('Edit task')));
  await until(() => assert.ok(screen.queryByRole('form', { name: 'Edit task' }) == null, 'The second save, based on the new version, should succeed and close the form.'));
  const patches = fake.callsTo('PATCH', /^\/tasks\/1$/);
  assert.equal(patches.at(-1)?.body?.version, 2, 'The save after a conflict should send the version you fetched (2), not the old one.');
  await expectTitles(['My version']);
  assert.equal(fake.task(1).title, 'My version');
});

test('Cancel closes the form without a request', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  const { user, input, editor } = await openEditor(fake);
  await user.type(input, ' (draft)');
  await user.click(button('Cancel', editor));
  await until(() => assert.ok(screen.queryByRole('form', { name: 'Edit task' }) == null, 'Cancel should close the edit form.'));
  await settle();
  assert.equal(fake.callsTo('PATCH', /^\/tasks\/\d+$/).length, 0, 'Cancel must not send anything.');
  await expectTitles(['Write report']);
});
