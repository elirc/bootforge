import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { freePort, inWorkspace, load, same, spawnServer, tail, waitForHttp } from './_helpers.mjs';

const NOW = Date.UTC(2026, 10, 12, 8, 30, 0);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A logger from src/logger.js that writes into an array instead of stdout. */
async function capturedLogger(level = 'debug') {
  const { createLogger } = await load('src/logger.js');
  assert.equal(typeof createLogger, 'function', 'src/logger.js must export a function named createLogger.');
  const chunks = [];
  const logger = createLogger({ level, stream: { write: (chunk) => { chunks.push(String(chunk)); return true; } }, now: () => NOW });
  const lines = () => chunks.join('').split('\n').filter(Boolean).map((line) => {
    try { return JSON.parse(line); } catch { return assert.fail(`The logger wrote a line that is not JSON: ${line}`); }
  });
  return { logger, chunks, lines };
}

async function withApp(run) {
  const { createApp } = await load('src/app.js');
  const { logger, lines } = await capturedLogger();
  const db = new DatabaseSync(':memory:');
  const server = createApp({ db, now: () => NOW, logger }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run({ base, db, lines });
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

/** Starts a POST /notes and sends only part of its body. Returns { finish(), response }. */
function slowPost(port) {
  const body = JSON.stringify({ title: 'written during shutdown' });
  const request = http.request({ host: '127.0.0.1', port, path: '/notes', method: 'POST', agent: false, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } });
  const response = new Promise((resolve) => {
    request.on('response', (res) => { let text = ''; res.setEncoding('utf8').on('data', (chunk) => { text += chunk; }).on('end', () => resolve({ status: res.statusCode, text })); });
    request.on('error', (error) => resolve({ status: null, error: error.message }));
  });
  request.write(body.slice(0, 8));
  return { finish: () => request.end(body.slice(8)), abort: () => request.destroy(), response };
}

test('createLogger writes one JSON object per line with time, level and msg', async () => {
  const { logger, chunks, lines } = await capturedLogger('info');
  logger.info('note created', { noteId: 7 });
  assert.equal(chunks.join('').split('\n').filter(Boolean).length, 1, 'One call should write exactly one line.');
  assert.ok(chunks.join('').endsWith('\n'), 'End every log line with a newline, so tools can read the stream line by line.');
  assert.deepEqual(lines()[0], { time: new Date(NOW).toISOString(), level: 'info', msg: 'note created', noteId: 7 }, 'Write { time: <ISO time from now()>, level, msg, ...fields }.');
  logger.warn('careful', { level: 'debug', msg: 'overwritten?' });
  const [, second] = lines();
  assert.equal(second.level, 'warn', 'A field named level must not replace the real level.');
  assert.equal(second.msg, 'careful', 'A field named msg must not replace the message.');
});

test('levels below the configured one are dropped', async () => {
  const warnOnly = await capturedLogger('warn');
  for (const level of ['debug', 'info', 'warn', 'error']) {
    assert.equal(typeof warnOnly.logger[level], 'function', `The logger needs a ${level}(msg, fields) method.`);
    warnOnly.logger[level](`a ${level} line`);
  }
  assert.deepEqual(warnOnly.lines().map((line) => line.level), ['warn', 'error'], 'With level "warn", debug and info lines should be dropped.');
  const all = await capturedLogger('debug');
  for (const level of ['debug', 'info', 'warn', 'error']) all.logger[level]('x');
  assert.equal(all.lines().length, 4, 'With level "debug", every line is written.');
});

test('GET /healthz answers 200 while the database works and 503 when it does not', () => withApp(async ({ base, db }) => {
  const ok = await fetch(`${base}/healthz`, { signal: AbortSignal.timeout(5000) });
  assert.equal(ok.status, 200, `GET /healthz should answer 200 but answered ${ok.status}.`);
  assert.deepEqual(await ok.json(), { status: 'ok' });
  db.close();
  const down = await fetch(`${base}/healthz`, { signal: AbortSignal.timeout(5000) });
  assert.equal(down.status, 503, 'After the database is closed, GET /healthz should answer 503: a health check that never fails tells the load balancer nothing. Run SELECT 1 in it.');
  assert.deepEqual(await down.json(), { status: 'unavailable' });
}));

test('every request is logged once, with method, path, status and durationMs', () => withApp(async ({ base, lines }) => {
  await (await fetch(`${base}/notes?limit=5`, { signal: AbortSignal.timeout(5000) })).text();
  await (await fetch(`${base}/missing`, { signal: AbortSignal.timeout(5000) })).text();
  await sleep(50);
  const requests = lines().filter((line) => line.msg === 'request');
  assert.equal(requests.length, 2, `Log each request once with msg "request" when the response finishes (res.on('finish')). Found ${requests.length} such lines.`);
  const [list, missing] = requests;
  assert.equal(list.method, 'GET');
  assert.equal(list.path, '/notes', 'Log the path without the query string; query strings can carry tokens and personal data.');
  assert.equal(list.status, 200);
  assert.equal(missing.status, 404, 'The status is the one actually sent, so log it when the response finishes.');
  assert.ok(Number.isFinite(list.durationMs) && list.durationMs >= 0, 'durationMs should be a number of milliseconds measured with now().');
}));

test('no console.log calls are left in src/', () => {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.(m?js|cjs)$/.test(entry.name) && /console\.(log|info|debug)\(/.test(fs.readFileSync(file, 'utf8'))) offenders.push(path.relative(inWorkspace(), file).replaceAll('\\', '/'));
    }
  };
  walk(inWorkspace('src'));
  same(offenders, [], `These files still call console.log: ${offenders.join(', ')}. Use the logger, so every line on stdout is JSON.`);
});

test('the server writes only JSON lines to stdout, starting with a "listening" line', async () => {
  const port = await freePort();
  const server = spawnServer({ PORT: String(port), LOG_LEVEL: 'info' });
  try {
    assert.ok(await waitForHttp(`http://127.0.0.1:${port}/healthz`, 60_000, server), `The server did not answer on port ${port}. It printed:\n${tail(server.output)}`);
    await sleep(100);
    const lines = server.lines();
    const bad = lines.filter((line) => !line.json || typeof line.json.msg !== 'string' || typeof line.json.level !== 'string' || typeof line.json.time !== 'string');
    same(bad.map((line) => line.text), [], 'Every stdout line must be a JSON object with time, level and msg. Log through the logger only.');
    const listening = lines.find((line) => line.json?.msg === 'listening');
    assert.ok(listening, 'Log { msg: "listening", port } once the server is listening.');
    assert.equal(listening.json.port, port, 'The "listening" line should carry the actual port: server.address().port.');
  } finally {
    server.kill();
  }
});

test('on SIGTERM the server finishes the request in flight, then exits with code 0', async () => {
  const port = await freePort();
  const server = spawnServer({ PORT: String(port), SHUTDOWN_TIMEOUT_MS: '8000' });
  try {
    assert.ok(await waitForHttp(`http://127.0.0.1:${port}/healthz`, 60_000, server), `The server did not start. It printed:\n${tail(server.output)}`);
    const slow = slowPost(port);
    await sleep(300);
    server.sigterm();
    await sleep(500);
    assert.equal(server.exit, null, `The server exited as soon as it got SIGTERM, dropping a request that was still being sent. Stop accepting new connections with server.close() and let open requests finish. It printed:\n${tail(server.output)}`);
    slow.finish();
    const res = await slow.response;
    assert.equal(res.status, 201, `The request that was in flight when SIGTERM arrived should still succeed with 201, but got ${res.status ?? res.error}.`);
    const exit = await server.waitForExit(6000);
    assert.ok(exit, 'After SIGTERM and the last request, the server should exit by itself. Something keeps the process alive: close the server and the database, and clear your timers (or unref them).');
    assert.equal(exit.code, 0, `After a clean shutdown the exit code should be 0, but it was ${exit.code}.`);
    assert.ok(server.lines().some((line) => /SIGTERM/.test(JSON.stringify(line.json ?? {}))), 'Log that the shutdown started and why, for example { msg: "shutting down", signal: "SIGTERM" }.');
  } finally {
    server.kill();
  }
});

test('a request that never finishes cannot block the shutdown forever', async () => {
  const port = await freePort();
  const server = spawnServer({ PORT: String(port), SHUTDOWN_TIMEOUT_MS: '700' });
  try {
    assert.ok(await waitForHttp(`http://127.0.0.1:${port}/healthz`, 60_000, server), `The server did not start. It printed:\n${tail(server.output)}`);
    const stuck = slowPost(port);
    await sleep(300);
    server.sigterm();
    const exit = await server.waitForExit(6000);
    stuck.abort();
    assert.ok(exit, 'With SHUTDOWN_TIMEOUT_MS=700 and a request that never completes, the server should give up and exit within a few seconds. Start a timer when the shutdown begins.');
    assert.notEqual(exit.code, 0, 'A shutdown that had to abandon open requests is not clean: exit with code 1, so the platform knows.');
    assert.ok(server.lines().some((line) => ['warn', 'error'].includes(line.json?.level)), 'Log a warn or error line when the shutdown times out.');
  } finally {
    server.kill();
  }
});
