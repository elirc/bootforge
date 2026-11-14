import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, button, cleanup, createFakeApi, expectFieldError, expectTitles, field, form, isDisabled, load, mount, settle, until } from './_helpers.mjs';

afterEach(cleanup);

test('createTask sends POST <baseUrl>/tasks with a JSON body and resolves to the created task', async () => {
  const { createClient } = await load();
  const fake = createFakeApi();
  const client = createClient({ baseUrl: BASE, fetch: fake.fetch });
  assert.equal(typeof client.createTask, 'function', 'The client needs a createTask(fields) method.');
  const task = await client.createTask({ title: 'Write report' });
  const [call] = fake.callsTo('POST', '/tasks');
  assert.ok(call, `createTask should send POST ${BASE}/tasks.`);
  assert.match(call.headers['content-type'] ?? '', /application\/json/, 'Send the header Content-Type: application/json with a JSON body, or Express will not parse it.');
  assert.deepEqual(call.body, { title: 'Write report' }, 'The body should be JSON.stringify(fields).');
  assert.equal(task?.title, 'Write report', 'createTask should resolve to the task in the 201 answer.');
  assert.ok(Number.isInteger(task?.id));
});

test('the "New task" form has a field labelled "Title" and an "Add task" button', async () => {
  await mount();
  const newTask = form('New task');
  field(newTask, /^title$/i);
  button(/add task/i, newTask);
});

test('a blank title shows an error on the field and sends nothing', async () => {
  const { fake, user } = await mount();
  const newTask = form('New task');
  const title = field(newTask, /^title$/i);
  await user.type(title, '   ');
  await user.click(button(/add task/i, newTask));
  await until(() => expectFieldError(title, /\S/, 'Title'));
  await settle();
  assert.equal(fake.callsTo('POST', '/tasks').length, 0, 'A blank title should be caught before any request is sent.');
});

test('a valid title is created, shown in the list, and the field is cleared', async () => {
  const fake = createFakeApi({ tasks: ['Buy milk'] });
  const { user } = await mount({ fake });
  await expectTitles(['Buy milk']);
  const newTask = form('New task');
  const title = field(newTask, /^title$/i);
  await user.type(title, 'Write report');
  await user.click(button(/add task/i, newTask));
  await expectTitles(['Write report', 'Buy milk'], 'After adding "Write report", the Tasks list (newest first)');
  assert.equal(fake.callsTo('POST', '/tasks').length, 1);
  assert.equal(fake.callsTo('GET', '/tasks').length, 1, 'Add the created task (from the 201 answer) to the list instead of loading the whole list again.');
  await until(() => assert.equal(title.value, '', 'Clear the Title field after the task is created.'));
  assert.notEqual(title.getAttribute('aria-invalid'), 'true', 'The field should not be marked invalid after a successful create.');
});

test('a 422 from the server is shown on the field it names', async () => {
  const fake = createFakeApi();
  fake.failNext('POST', '/tasks', { status: 422, code: 'validation_failed', message: 'Some fields are not valid.', details: [{ field: 'title', message: 'Title must be unique in this list.' }] });
  const { user } = await mount({ fake });
  const newTask = form('New task');
  const title = field(newTask, /^title$/i);
  await user.type(title, 'Write report');
  await user.click(button(/add task/i, newTask));
  await until(() => expectFieldError(title, /Title must be unique in this list\./, 'Title'));
  assert.equal(title.value, 'Write report', 'Keep what the learner typed when the server rejects it.');
});

test('the button is disabled while the task is being created, so a double click sends one request', async () => {
  const fake = createFakeApi();
  fake.hold('POST', '/tasks');
  const { user } = await mount({ fake });
  const newTask = form('New task');
  await user.type(field(newTask, /^title$/i), 'Write report');
  const add = button(/add task/i, newTask);
  await user.click(add);
  await until(() => assert.ok(isDisabled(add), 'While POST /tasks is on its way, disable the submit button (disabled or aria-disabled="true").'));
  await user.click(add).catch(() => {});
  await settle();
  assert.equal(fake.callsTo('POST', '/tasks').length, 1, 'Two clicks while the first request is still running must send one POST, not two.');
  fake.releaseAll();
  await expectTitles(['Write report']);
  await until(() => assert.ok(!isDisabled(add), 'Enable the button again when the request has finished.'));
});
