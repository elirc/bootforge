import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { childEnv, freePort, inWorkspace, load, packageJson, spawnServer, tail, waitForHttp, workspace } from './_helpers.mjs';

const DEFAULTS = { port: 3000, host: '127.0.0.1', databaseFile: 'notes.db', logLevel: 'info', readOnly: false, shutdownTimeoutMs: 10000, nodeEnv: 'development' };

async function config() {
  const mod = await load('src/config.js');
  assert.equal(typeof mod.loadConfig, 'function', 'src/config.js must export a function named loadConfig.');
  return mod;
}

/** Calls loadConfig and returns the error it throws (failing when it does not throw). */
function rejects(loadConfig, env, what) {
  try {
    loadConfig(env);
  } catch (error) {
    assert.equal(error?.name, 'ConfigError', `loadConfig threw a ${error?.name ?? typeof error} for ${what}; throw a ConfigError (error.name === 'ConfigError').`);
    return error;
  }
  return assert.fail(`loadConfig(${JSON.stringify(env)}) should throw a ConfigError (${what}) but returned a config.`);
}

test('package.json is private, an ES module, and says which Node it needs', () => {
  const pkg = packageJson();
  assert.equal(pkg.private, true, 'Add "private": true, so a slip of npm publish cannot publish the service to the registry.');
  assert.equal(pkg.type, 'module', 'Keep "type": "module"; the code uses import and export.');
  assert.ok(typeof pkg.engines?.node === 'string' && /(^|[\s>=^~])(2[2-9]|[3-9]\d)\b/.test(pkg.engines.node), 'Add "engines": { "node": ">=22" }. The code uses node:sqlite and node --watch, which older Node versions do not have; CI and Docker should use the same major version.');
  if (pkg.main !== undefined) assert.ok(fs.existsSync(inWorkspace(pkg.main)), `"main" points to ${pkg.main}, which does not exist. Remove it (a service is not imported by anyone) or point it at src/server.js.`);
});

test('express is a runtime dependency with a real version range', () => {
  const pkg = packageJson();
  assert.equal(pkg.devDependencies?.express, undefined, 'express is in devDependencies. A production install (npm ci --omit=dev) leaves devDependencies out, so the server would not start. Move it to "dependencies".');
  const range = pkg.dependencies?.express;
  assert.ok(typeof range === 'string', 'Add express to "dependencies".');
  assert.ok(!/^(\*|latest|x|)$/i.test(range.trim()), `"express": "${range}" installs whatever is newest on the day you build, including a new major version. Use a range such as "^4.21.2".`);
  assert.match(range, /^[\^~]?4\.\d+\.\d+$/, `"express": "${range}": this project uses Express 4; write a caret range of a 4.x version, such as "^4.21.2".`);
});

test('the start, dev and test scripts do what their names say', () => {
  const scripts = packageJson().scripts ?? {};
  assert.match(scripts.start ?? '', /^node\s+src\/server\.js\b/, 'scripts.start should be "node src/server.js".');
  assert.match(scripts.dev ?? '', /node\s+--watch\b.*src\/server\.js/, 'Add scripts.dev: "node --watch src/server.js" restarts the server when a file changes.');
  assert.match(scripts.test ?? '', /node\s+--test\b/, 'scripts.test should run node --test.');
  assert.doesNotMatch(scripts.test, /no test specified/, 'scripts.test is still npm init’s placeholder.');
  assert.equal(typeof scripts.scenario, 'string', 'Keep the scenario script; the git steps need it.');
});

test('npm test runs the service tests and passes', () => {
  const result = spawnSync('npm', ['test'], { cwd: workspace, env: childEnv(), encoding: 'utf8', shell: true, timeout: 180_000, windowsHide: true });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  assert.equal(result.status, 0, `npm test failed:\n${tail(output, 12)}\nIf it ran tests inside scenarios/, point node --test at your own tests: node --test "test/**/*.test.js".`);
  assert.match(output, /# pass [1-9]|✔|ok \d/, 'npm test did not run any test.');
});

test('loadConfig() with no variables returns the documented defaults, frozen', async () => {
  const { loadConfig } = await config();
  const result = loadConfig({});
  assert.deepEqual({ ...result }, DEFAULTS, 'loadConfig({}) should return exactly the defaults listed in the step.');
  assert.ok(Object.isFrozen(result), 'Return Object.freeze(config), so no code can change the configuration while the server runs.');
  assert.deepEqual({ ...loadConfig({ PORT: '', LOG_LEVEL: '' }) }, DEFAULTS, 'An empty variable (PORT=) means "not set": use the default.');
});

test('loadConfig reads every variable', async () => {
  const { loadConfig } = await config();
  const result = loadConfig({ PORT: '8080', HOST: '0.0.0.0', DATABASE_FILE: '/data/notes.db', LOG_LEVEL: 'debug', NOTES_READ_ONLY: 'true', SHUTDOWN_TIMEOUT_MS: '2500', NODE_ENV: 'production' });
  assert.deepEqual({ ...result }, { port: 8080, host: '0.0.0.0', databaseFile: '/data/notes.db', logLevel: 'debug', readOnly: true, shutdownTimeoutMs: 2500, nodeEnv: 'production' });
  assert.equal(loadConfig({ PORT: '0' }).port, 0, 'PORT=0 is allowed: it asks the system for any free port (tests use it).');
  assert.equal(loadConfig({ PORT: '65535' }).port, 65535);
});

test('booleans are parsed strictly: "false" and "0" mean false', async () => {
  const { loadConfig } = await config();
  for (const [text, expected] of [['true', true], ['TRUE', true], ['1', true], ['false', false], ['False', false], ['0', false]]) {
    assert.equal(loadConfig({ NOTES_READ_ONLY: text }).readOnly, expected, `NOTES_READ_ONLY=${text} should give readOnly ${expected}. Boolean("${text}") is ${Boolean(text)}: any non-empty string is truthy.`);
  }
  const error = rejects(loadConfig, { NOTES_READ_ONLY: 'yes' }, 'NOTES_READ_ONLY=yes');
  assert.match(error.message, /NOTES_READ_ONLY/, 'The error should name NOTES_READ_ONLY.');
});

test('bad values are rejected, and every problem is reported at once', async () => {
  const { loadConfig } = await config();
  for (const port of ['3000abc', '70000', '-1', '8.5', '0x10', ' 80', 'abc']) {
    const error = rejects(loadConfig, { PORT: port }, `PORT=${JSON.stringify(port)}`);
    assert.match(error.message, /PORT/, 'The error should name PORT.');
  }
  rejects(loadConfig, { SHUTDOWN_TIMEOUT_MS: '-5' }, 'SHUTDOWN_TIMEOUT_MS=-5');
  const error = rejects(loadConfig, { PORT: 'abc', LOG_LEVEL: 'verbose', SHUTDOWN_TIMEOUT_MS: 'soon', NODE_ENV: 'prod' }, 'four bad variables');
  assert.ok(Array.isArray(error.problems), 'ConfigError should have a problems array, one sentence per bad variable.');
  for (const name of ['PORT', 'LOG_LEVEL', 'SHUTDOWN_TIMEOUT_MS', 'NODE_ENV']) {
    assert.ok(error.problems.some((problem) => String(problem).includes(name)), `problems should include ${name}. Check every variable before throwing, so one start shows every mistake.`);
    assert.match(error.message, new RegExp(name), `The message should list ${name} too.`);
  }
});

test('the server refuses to start with a bad config: exit code 1 and a readable message', async () => {
  const server = spawnServer({ PORT: 'abc' });
  const exit = await server.waitForExit(60_000);
  server.kill();
  assert.ok(exit, `With PORT=abc the server kept running. Load the config before opening the database or listening, and on a ConfigError set process.exitCode = 1 and stop. It printed:\n${tail(server.output)}`);
  assert.equal(exit.code, 1, `With PORT=abc the server should exit with code 1, but exited with ${exit.code}${exit.signal ? ` (signal ${exit.signal})` : ''}:\n${tail(server.output)}`);
  assert.match(server.output, /PORT/, 'The message should name PORT, so whoever deploys knows what to fix.');
  assert.doesNotMatch(server.output, /^\s+at .+:\d+:\d+\)?$/m, 'Print the problems, not a stack trace: catch the ConfigError in src/server.js and print error.message.');
});

test('the server uses PORT, HOST and NOTES_READ_ONLY correctly', async () => {
  for (const [flag, expected] of [['false', 201], ['true', 503]]) {
    const port = await freePort();
    const server = spawnServer({ PORT: String(port), HOST: '127.0.0.1', NOTES_READ_ONLY: flag });
    try {
      const up = await waitForHttp(`http://127.0.0.1:${port}/notes`, 60_000, server);
      assert.ok(up, `With PORT=${port} nothing answered on http://127.0.0.1:${port}. The server printed:\n${tail(server.output)}`);
      const res = await fetch(`http://127.0.0.1:${port}/notes`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'x' }), signal: AbortSignal.timeout(5000) });
      assert.equal(res.status, expected, `With NOTES_READ_ONLY=${flag}, POST /notes should answer ${expected} but answered ${res.status}.${flag === 'false' ? ' Boolean("false") is true; use loadConfig.' : ''}`);
    } finally {
      server.kill();
    }
  }
});
