// Step 10 is documentation, so these checks read files instead of running the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Not _helpers.mjs: this check needs no page, and loading one would only make it slower.
const workspace = process.env.BOOTFORGE_WORKSPACE;
if (!workspace) throw new Error('BOOTFORGE_WORKSPACE is not set. Run the checks through the bf tool.');
const inWorkspace = (...parts) => path.join(workspace, ...parts);

const read = (name) => (fs.existsSync(inWorkspace(name)) ? fs.readFileSync(inWorkspace(name), 'utf8') : '');
const readme = read('README.md');
const headings = [...readme.matchAll(/^#{1,3}\s+(.+)$/gm)].map((match) => match[1].toLowerCase());
const section = (word) => {
  const at = readme.search(new RegExp(`^#{1,3}\\s+.*${word}`, 'im'));
  if (at < 0) return '';
  const rest = readme.slice(at).split(/\r?\n/);
  const end = rest.slice(1).findIndex((line) => /^#{1,3}\s+/.test(line));
  return rest.slice(0, end < 0 ? undefined : end + 1).join('\n');
};

test('README.md has sections for setup, the API it needs, and decisions', () => {
  assert.ok(readme.trim().length > 0, 'README.md is missing or empty.');
  for (const [word, hint] of [['setup', 'how to start task-api and this app, and how to run the tests'], ['api', 'which task-api endpoints the app uses'], ['decisions', 'the choices you made and why']]) {
    assert.ok(headings.some((heading) => heading.includes(word)), `Add a heading that contains "${word[0].toUpperCase()}${word.slice(1)}" (${hint}).`);
  }
  assert.doesNotMatch(readme, /You will replace this file/, 'Remove the placeholder text from the starter README.');
});

test('setup explains how to run the app next to task-api, and how to test it', () => {
  assert.match(readme, /npm (run )?start/, 'Mention npm start.');
  assert.match(readme, /npm (run )?test/, 'Mention npm test.');
  assert.match(readme, /\bTASK_API_URL\b/, 'Document the TASK_API_URL environment variable that serve.mjs reads.');
  assert.match(readme, /5173|\bPORT\b/, 'Say where the app runs (http://127.0.0.1:5173, or PORT).');
});

test('the API section lists every endpoint the app calls', () => {
  for (const route of ['GET /tasks', 'POST /tasks', 'GET /tasks/:id', 'PATCH /tasks/:id', 'DELETE /tasks/:id', 'POST /tasks/:id/restore', 'POST /sessions', 'DELETE /sessions/current']) {
    assert.ok(readme.includes(route), `The README does not mention ${route}. Write routes as "METHOD /path" with :id for the task id.`);
  }
});

test('the decisions section explains optimistic updates, conflicts, undo and where the token lives', () => {
  const decisions = section('decisions');
  assert.ok(decisions, 'Add a "Decisions" section.');
  assert.match(decisions, /optimistic/i, 'Explain when the app updates the screen before the server answers (optimistic updates), and what happens when the server says no.');
  assert.match(decisions, /409|conflict/i, 'Explain what the app does on a 409 version conflict.');
  assert.match(decisions, /undo/i, 'Explain why delete has Undo instead of a confirm dialog.');
  assert.match(decisions, /token|session/i, 'Say where the session token is kept and why (memory, sessionStorage, a cookie) and what that costs.');
  assert.ok(decisions.replace(/\s+/g, ' ').length > 400, 'The decisions section is very short; give each decision a sentence on why.');
});

test('package.json has start and test scripts', () => {
  let scripts = {};
  try { scripts = JSON.parse(read('package.json')).scripts ?? {}; } catch { assert.fail('package.json is missing or is not valid JSON.'); }
  assert.ok(typeof scripts.start === 'string' && scripts.start.includes('serve.mjs'), 'The start script should run serve.mjs.');
  assert.ok(typeof scripts.test === 'string' && scripts.test.includes('node --test'), 'The test script should run node --test.');
});
