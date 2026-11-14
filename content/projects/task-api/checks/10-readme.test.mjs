// Step 10 is documentation, so these checks read files instead of calling the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inWorkspace } from './_helpers.mjs';

const read = (name) => (fs.existsSync(inWorkspace(name)) ? fs.readFileSync(inWorkspace(name), 'utf8') : '');
const readme = read('README.md');

/** The curl commands in fenced code blocks, each joined onto one line. */
const curls = [...readme.matchAll(/```[^\n]*\n([\s\S]*?)```/g)]
  .flatMap((block) => block[1].replace(/\\\r?\n\s*/g, ' ').split(/\r?\n/))
  .map((line) => line.trim())
  .filter((line) => /^\$?\s*curl\b/.test(line));

const example = (pattern, what) => {
  const found = curls.find((line) => pattern.test(line));
  assert.ok(found, `Add a curl example in a code block that ${what}. Found ${curls.length} curl command${curls.length === 1 ? '' : 's'} in README.md.`);
  return found;
};

test('README.md has sections for setup, endpoints and errors', () => {
  assert.ok(readme.trim().length > 0, 'README.md is missing or empty.');
  const headings = [...readme.matchAll(/^#{1,3}\s+(.+)$/gm)].map((match) => match[1].toLowerCase());
  for (const [word, hint] of [['setup', 'how to start the server and run the tests'], ['endpoints', 'every route the API has'], ['errors', 'the error format and the codes']]) {
    assert.ok(headings.some((heading) => heading.includes(word)), `Add a heading that contains "${word[0].toUpperCase()}${word.slice(1)}" (${hint}).`);
  }
  assert.doesNotMatch(readme, /You will replace this file/, 'Remove the placeholder text from the starter README.');
});

test('setup explains how to start the server and how to run the tests', () => {
  assert.match(readme, /npm (run )?start/, 'Mention npm start.');
  assert.match(readme, /npm (run )?test/, 'Mention npm test.');
  assert.match(readme, /\bPORT\b/, 'Document the PORT environment variable that src/server.js reads.');
  assert.match(readme, /\bDATABASE_FILE\b/, 'Document the DATABASE_FILE environment variable that src/server.js reads.');
});

test('every endpoint is listed', () => {
  const routes = ['GET /health', 'POST /users', 'POST /sessions', 'DELETE /sessions/current', 'POST /tasks', 'GET /tasks', 'GET /tasks/:id', 'PATCH /tasks/:id', 'DELETE /tasks/:id', 'POST /tasks/:id/restore'];
  for (const route of routes) assert.ok(readme.includes(route), `The README does not mention ${route}. Write routes as "METHOD /path" with :id for the task id.`);
});

test('curl examples cover signing up, signing in and creating a task', () => {
  const signUp = example(/-X\s*POST\b.*\/users\b|\/users\b.*-X\s*POST\b/, 'creates an account with POST /users');
  assert.match(signUp, /email/, 'The sign-up example should send an email and a password.');
  example(/\/sessions\b/, 'signs in with POST /sessions');
  const create = example(/-X\s*POST\b.*\/tasks(?![/\w])|\/tasks(?![/\w]).*-X\s*POST\b/, 'creates a task with POST /tasks');
  assert.match(create, /content-type:\s*application\/json/i, 'The create example needs -H "Content-Type: application/json", or Express will not parse the body.');
  assert.match(create, /authorization:\s*bearer/i, 'The create example needs the Authorization: Bearer header.');
  assert.match(create, /title/, 'The create example should send a title.');
});

test('curl examples cover listing with a query, updating with a version, and deleting', () => {
  example(/\/tasks\?[^\s"']*\w+=/, 'lists tasks with at least one query parameter, such as /tasks?status=todo&limit=10');
  const update = example(/-X\s*PATCH\b/, 'updates a task with PATCH /tasks/:id');
  assert.match(update, /version/, 'The PATCH example must send the version; without it the request is a 422.');
  example(/-X\s*DELETE\b.*\/tasks\//, 'deletes a task with DELETE /tasks/:id');
});

test('the list documentation explains filters, sorting and paging', () => {
  for (const word of ['status', 'priority', 'tag', 'sort', 'order', 'limit', 'cursor', 'nextCursor']) {
    assert.ok(readme.includes(word), `Explain the "${word}" part of GET /tasks.`);
  }
});

test('the error format and every error code are documented', () => {
  for (const code of ['validation_failed', 'invalid_json', 'unauthorized', 'invalid_credentials', 'not_found', 'version_conflict', 'email_taken', 'internal']) {
    assert.ok(readme.includes(code), `The README does not mention the error code ${code}.`);
  }
  assert.match(readme, /"error"\s*:\s*\{/, 'Show one example error body, so readers see the { "error": { "code", "message" } } shape.');
  assert.match(readme, /409/, 'Say what a client should do when it gets a 409.');
});

test('package.json has start and test scripts', () => {
  let scripts = {};
  try { scripts = JSON.parse(read('package.json')).scripts ?? {}; } catch { assert.fail('package.json is missing or is not valid JSON.'); }
  assert.ok(typeof scripts.start === 'string' && scripts.start.includes('src/server.js'), 'The start script should run src/server.js.');
  assert.ok(typeof scripts.test === 'string' && scripts.test.includes('node --test'), 'The test script should run node --test.');
});
