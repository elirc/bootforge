// Step 10: low-stock alerts through a transactional outbox and a worker. Everything runs on loopback
// with the check's clock; the only real waits are one 200 ms request timeout and short supplier delays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { columnsOf, errorResponse, inWorkspace, load, location, move, product, receive, spyOn, status, withApp, workspace } from './_helpers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const { makeScratch } = await import(pathToFileURL(path.resolve(here, '..', '..', '..', '..', 'tools', 'bf.mjs')).href);

const SETTINGS = { timeoutMs: 10_000, leaseMs: 30_000, maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 60_000 };

/** Asserts the outbox table the step asks for, so later failures are about behaviour, not names. */
function requireOutbox(db) {
  const columns = columnsOf(db, 'outbox');
  assert.ok(columns.length, 'There is no outbox table. Add a migration that creates outbox (see the step for its columns).');
  for (const column of ['payload', 'idempotency_key', 'status']) assert.ok(columns.includes(column), `The outbox table needs a ${column} column.`);
}
const outboxRows = (db) => db.prepare('SELECT * FROM outbox ORDER BY id').all().map((row) => ({ ...row }));

async function makeWorker(db, clock, url, extra = {}) {
  const { createWorker } = await load('src/worker.js');
  assert.equal(typeof createWorker, 'function', 'src/worker.js must export a function named createWorker.');
  const worker = createWorker({ db, now: clock, webhookUrl: url, random: () => 1, ...SETTINGS, ...extra });
  assert.equal(typeof worker?.runOnce, 'function', 'createWorker(...) must return an object with a runOnce() method.');
  return worker;
}

/**
 * A fake supplier on loopback. `plan` answers requests in turn ('ok', a status number, 'hang', or
 * 'accept-hang': record the alert as accepted, then never answer); after the plan, every request is 'ok'.
 * A key it has accepted before is answered 200 again but not counted twice, as a real idempotent API does.
 */
async function supplier(plan = [], { delayMs = 0 } = {}) {
  const requests = [];
  const accepted = new Map();
  let arrived = () => {};
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', async () => {
      const key = req.headers['idempotency-key'] ?? null;
      let body = null;
      try { body = JSON.parse(raw); } catch { /* Checked below. */ }
      const mode = plan.length ? plan.shift() : 'ok';
      requests.push({ key, body, mode, method: req.method });
      arrived();
      if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
      if (mode === 'hang') return;
      if (mode === 'ok' || mode === 'accept-hang') {
        if (key && !accepted.has(key)) accepted.set(key, body);
        if (mode === 'accept-hang') return;
        res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
        return;
      }
      res.writeHead(mode, { 'content-type': 'application/json' }).end('{"error":"injected"}');
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: `http://127.0.0.1:${server.address().port}/alerts`,
    requests, accepted,
    nextRequest: () => new Promise((resolve) => { arrived = resolve; }),
    close: () => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); },
  };
}

/** WID-001 with reorder point 5 and 10 on hand at MAIN; `n` more products, each one ship away from an alert. */
async function setUp(api, n = 0) {
  await product(api, 'WID-001', { reorderPoint: 5 });
  await location(api, 'MAIN', 'Main warehouse');
  await location(api, 'EAST', 'East store');
  await receive(api, 'WID-001', 'MAIN', 10);
  for (let i = 1; i <= n; i++) {
    const sku = `BLK-00${i}`;
    await product(api, sku, { reorderPoint: 2 });
    await receive(api, sku, 'MAIN', 3);
  }
}
const ship = (api, sku, qty) => move(api, sku, 'MAIN', 'ship', qty);
const alertFor = async (api, sku) => status(await ship(api, sku, 1), 201);

test('a movement that takes a product through its reorder point writes one outbox row', () => withApp(async ({ api, db }) => {
  await setUp(api);
  requireOutbox(db);
  status(await ship(api, 'WID-001', 4), 201); // 6 left: above the reorder point of 5.
  assert.equal(outboxRows(db).length, 0, 'Shipping from 10 to 6 (reorder point 5) must not write an alert.');
  // A transfer moves units between locations; the product's total stays 6, so it is not an alert,
  // even though the product is briefly at 4 between the two legs.
  status(await api('POST', '/transfers', { json: { sku: 'WID-001', from: 'MAIN', to: 'EAST', qty: 2 } }), 201);
  assert.equal(outboxRows(db).length, 0, 'A transfer leaves the product total unchanged, so it must not write an alert. Decide on the total after the whole use case, not after each leg.');
  status(await ship(api, 'WID-001', 1), 201); // 5 left: at the reorder point, so low.
  let rows = outboxRows(db);
  assert.equal(rows.length, 1, 'Shipping from 6 to 5 takes WID-001 to its reorder point (5): write exactly one outbox row.');
  const payload = JSON.parse(rows[0].payload);
  assert.deepEqual({ type: payload.type, sku: payload.sku, onHand: payload.onHand, reorderPoint: payload.reorderPoint }, { type: 'low_stock', sku: 'WID-001', onHand: 5, reorderPoint: 5 }, 'The payload is JSON with type "low_stock", sku, onHand (after the movement) and reorderPoint.');
  assert.equal(rows[0].status, 'pending', 'A new outbox row has status "pending".');
  assert.ok(typeof rows[0].idempotency_key === 'string' && rows[0].idempotency_key.length >= 8, 'Give every outbox row its own idempotency_key when you write it.');
  status(await ship(api, 'WID-001', 1), 201); // 4: still low, no new alert.
  assert.equal(outboxRows(db).length, 1, 'Only the movement that crosses the reorder point writes an alert, not every movement while stock is low.');
  await receive(api, 'WID-001', 'MAIN', 10); // 14 in total (12 at MAIN, 2 at EAST): above again.
  status(await ship(api, 'WID-001', 9), 201); // 5 in total: crosses again.
  rows = outboxRows(db);
  assert.equal(rows.length, 2, 'After stock went back above the reorder point, the next crossing is a new alert.');
  assert.notEqual(rows[0].idempotency_key, rows[1].idempotency_key, 'Each alert needs its own idempotency key.');
}));

test('the alert is written in the movement\'s transaction: a rollback leaves neither behind', () => withApp(async ({ api, db }) => {
  await setUp(api);
  requireOutbox(db);
  status(await ship(api, 'WID-001', 4), 201);
  // 1. The outbox insert fails: the movement must not be kept without its alert.
  db.exec("CREATE TRIGGER fail_outbox BEFORE INSERT ON outbox BEGIN SELECT RAISE(ABORT, 'injected failure'); END");
  errorResponse(await ship(api, 'WID-001', 1), 500, 'internal');
  const ships = db.prepare("SELECT COUNT(*) AS n FROM stock_movements WHERE kind = 'ship'").get().n;
  assert.equal(ships, 1, 'The outbox insert failed, but the shipment was kept: that alert is lost for good. Write the movement and its outbox row in one transaction.');
  db.exec('DROP TRIGGER fail_outbox');
  // 2. The movement fails after the alert was written: the alert must go too.
  db.exec("CREATE TRIGGER fail_ship AFTER INSERT ON stock_movements WHEN NEW.kind = 'ship' BEGIN SELECT RAISE(ABORT, 'injected failure'); END");
  errorResponse(await ship(api, 'WID-001', 1), 500, 'internal');
  assert.equal(outboxRows(db).length, 0, 'The shipment was rolled back, but its alert stayed in the outbox: the supplier would be told about stock that never moved. Write both in one transaction.');
  db.exec('DROP TRIGGER fail_ship');
  status(await ship(api, 'WID-001', 1), 201);
  assert.equal(outboxRows(db).length, 1, 'After the failures, the next crossing writes its alert as usual.');
}));

test('the worker POSTs the alert with its Idempotency-Key and marks the row sent', () => withApp(async ({ api, db, clock }) => {
  await setUp(api);
  requireOutbox(db);
  const fake = await supplier();
  try {
    const worker = await makeWorker(db, clock, fake.url);
    assert.ok(!(await worker.runOnce()), 'runOnce() resolves to null when nothing is due.');
    await alertFor(api, 'WID-001'); // 10 -> 9: not yet.
    status(await ship(api, 'WID-001', 4), 201); // 5: alert.
    const result = await worker.runOnce();
    assert.ok(result, 'runOnce() should claim and send the pending alert, and resolve to something truthy.');
    assert.equal(fake.requests.length, 1, 'The worker should POST the alert to webhookUrl once.');
    const [sent] = fake.requests;
    assert.equal(sent.method, 'POST');
    assert.equal(sent.key, outboxRows(db)[0].idempotency_key, 'Send the row\'s idempotency_key in an Idempotency-Key header.');
    assert.deepEqual({ type: sent.body?.type, sku: sent.body?.sku, onHand: sent.body?.onHand }, { type: 'low_stock', sku: 'WID-001', onHand: 5 }, 'POST the stored payload as the JSON body.');
    assert.equal(outboxRows(db)[0].status, 'sent', 'After a 2xx, set the row\'s status to "sent".');
    assert.ok(!(await worker.runOnce()), 'A sent row is never claimed again.');
    assert.equal(fake.requests.length, 1);
  } finally { await fake.close(); }
}));

test('two workers never send one row twice: the claim is one atomic UPDATE with a lease', () => withApp(async ({ api, db, clock }) => {
  await setUp(api, 5);
  requireOutbox(db);
  for (let i = 1; i <= 5; i++) await alertFor(api, `BLK-00${i}`); // 3 -> 2: five alerts.
  assert.equal(outboxRows(db).length, 5);
  const fake = await supplier([], { delayMs: 40 });
  try {
    const spy = spyOn(db);
    const first = await makeWorker(spy.db, clock, fake.url);
    const second = await makeWorker(spy.db, clock, fake.url);
    // Five rows need five claims in all; 40 claims means the workers keep taking rows from each other.
    let claims = 0;
    const drain = async (worker) => {
      let n = 0;
      while (await worker.runOnce()) {
        n++;
        if (++claims > 40) assert.fail('The two workers claimed rows more than 40 times for 5 alerts: they keep taking rows the other one is still sending. A row in status "sending" may only be claimed once its lease has run out.');
      }
      return n;
    };
    const [a, b] = await Promise.all([drain(first), drain(second)]);
    const keys = fake.requests.map((request) => request.key);
    const twice = keys.filter((key, index) => keys.indexOf(key) !== index);
    assert.equal(twice.length, 0, `The same alert was sent ${keys.length - new Set(keys).size} extra time(s) while another worker was still sending it. A claimed row must be skipped by other workers until its lease runs out.`);
    assert.equal(new Set(keys).size, 5, 'All five alerts should be delivered.');
    assert.ok(a > 0 && b > 0, 'Both workers should have claimed rows while the other was waiting on the supplier.');
    assert.ok(outboxRows(db).every((row) => row.status === 'sent'));
    // How the claim is written: one UPDATE ... RETURNING, or a read and an UPDATE in one BEGIN IMMEDIATE transaction.
    const updates = spy.log.filter((entry) => /^UPDATE\s+outbox\b/i.test(entry.sql));
    assert.ok(updates.length, 'The worker should claim rows with an UPDATE on outbox.');
    const atomic = updates.some((entry) => /\bRETURNING\b/i.test(entry.sql)) || updates.some((entry) => entry.mode === 'immediate');
    assert.ok(atomic, 'Claim with one statement (UPDATE outbox SET status = \'sending\', lease_until = ... WHERE id = (SELECT ...) RETURNING ...) so finding a row and taking it cannot be split by another worker.');
  } finally { await fake.close(); }
}));

test('a worker that dies mid-job: the lease expires on the clock and the supplier accepts the alert once', async () => {
  const scratch = makeScratch('bf-inventory-outbox');
  const file = path.join(scratch.dir, 'outbox.db');
  const fake = await supplier(['accept-hang']);
  let child = null;
  try {
    await withApp(async ({ api, db, clock }) => {
      await setUp(api);
      requireOutbox(db);
      status(await ship(api, 'WID-001', 5), 201);
      // Another process claims the row, sends it, and is killed before it hears back.
      const arrived = fake.nextRequest();
      child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(here, '_outbox-child.mjs'), workspace, file, fake.url, String(clock()), String(SETTINGS.leaseMs)], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      let stderr = '';
      child.stderr.on('data', (chunk) => { stderr += chunk; });
      const exited = once(child, 'exit');
      const winner = await Promise.race([arrived.then(() => 'sent'), exited.then(() => 'exited'), new Promise((resolve) => setTimeout(resolve, 30_000, 'slow').unref())]);
      assert.equal(winner, 'sent', winner === 'exited' ? `The worker process ended before sending: ${stderr.trim().split('\n').slice(-3).join(' ')}` : 'The worker process did not POST the alert within 30 seconds.');
      child.kill();
      await exited;
      child = null;
      assert.equal(outboxRows(db)[0].status, 'sending', 'While a worker holds a row, its status is "sending".');

      const worker = await makeWorker(db, clock, fake.url);
      assert.ok(!(await worker.runOnce()), 'The dead worker\'s lease has not run out yet, so no other worker may take the row.');
      clock.advance(SETTINGS.leaseMs + 1);
      assert.ok(await worker.runOnce(), 'Once the lease has run out (leaseMs on the injected clock), another worker must take the row over.');
      assert.equal(fake.requests.length, 2, 'The alert should have been sent twice: once by the dead worker, once after the takeover.');
      assert.equal(fake.requests[1].key, fake.requests[0].key, 'The retry used a different Idempotency-Key, so the supplier counts two alerts. Store the key with the row and send the same one on every attempt.');
      assert.equal(fake.accepted.size, 1, 'The supplier should have accepted exactly one alert.');
      assert.equal(outboxRows(db)[0].status, 'sent');
    }, { file });
  } finally {
    child?.kill();
    await fake.close();
    scratch.remove();
  }
});

test('5xx, 429 and timeouts are retried with exponential backoff and jitter on the injected clock', () => withApp(async ({ api, db, clock }) => {
  await setUp(api);
  requireOutbox(db);
  status(await ship(api, 'WID-001', 5), 201);
  const fake = await supplier([503, 'hang', 429]);
  try {
    const worker = await makeWorker(db, clock, fake.url, { maxAttempts: 5 });
    // The same rows, with a short timeout for the attempt that meets a supplier that never answers.
    const quick = await makeWorker(db, clock, fake.url, { maxAttempts: 5, timeoutMs: 200 });
    await worker.runOnce(); // 503
    assert.equal(outboxRows(db)[0].status, 'pending', 'After a 503, the row goes back to "pending" for a later attempt.');
    assert.ok(!(await worker.runOnce()), 'Right after a failure the row is not due yet: wait baseDelayMs before the second attempt.');
    clock.advance(999);
    assert.ok(!(await worker.runOnce()), 'The first retry waits baseDelayMs (1000 ms with random() = 1), not less.');
    clock.advance(1);
    const timed = Date.now();
    // The supplier never answers: a 200 ms timeout must cut it off.
    await Promise.race([quick.runOnce(), new Promise((resolve, reject) => setTimeout(() => reject(new Error('runOnce() was still waiting for a supplier that never answers after 5 seconds. Give every POST a timeout: fetch(url, { ..., signal: AbortSignal.timeout(timeoutMs) }).')), 5000).unref())]);
    assert.equal(fake.requests.length, 2, 'At baseDelayMs after the first failure, the second attempt should be sent.');
    assert.ok(Date.now() - timed < 5000, 'A supplier that never answers must be cut off after timeoutMs (200 ms here). Pass a signal such as AbortSignal.timeout(timeoutMs) to fetch.');
    assert.equal(outboxRows(db)[0].status, 'pending', 'A timeout is a transient failure: retry it later.');
    clock.advance(1999);
    assert.ok(!(await worker.runOnce()), 'The second retry waits twice as long (2000 ms): baseDelayMs * 2^(attempts - 1).');
    clock.advance(1);
    await worker.runOnce(); // 429
    assert.equal(fake.requests.length, 3);
    assert.equal(outboxRows(db)[0].status, 'pending', '429 means "slow down": retry it, do not drop it.');
    clock.advance(4000);
    await worker.runOnce(); // ok
    assert.equal(fake.requests.length, 4, 'The third retry waits 4000 ms.');
    assert.ok(fake.requests.every((request) => request.key === fake.requests[0].key), 'Every attempt sends the same Idempotency-Key.');
    assert.equal(outboxRows(db)[0].status, 'sent');
  } finally { await fake.close(); }
}));

test('the backoff has jitter: random() scales the wait between half and all of it', () => withApp(async ({ api, db, clock }) => {
  await setUp(api);
  requireOutbox(db);
  status(await ship(api, 'WID-001', 5), 201);
  const fake = await supplier([503, 503]);
  try {
    const worker = await makeWorker(db, clock, fake.url, { maxAttempts: 5, random: () => 0 });
    await worker.runOnce();
    await worker.runOnce();
    clock.advance(499);
    assert.ok(!(await worker.runOnce()), 'With random() = 0 the wait is half of baseDelayMs (500 ms), not less.');
    clock.advance(1);
    await worker.runOnce();
    assert.equal(fake.requests.length, 2, 'With random() = 0 the first retry comes after 500 ms: wait = min(maxDelayMs, baseDelayMs * 2^(attempts - 1)) * (0.5 + random() / 2). Jitter keeps many workers from retrying in lockstep.');
  } finally { await fake.close(); }
}));

test('a permanent 4xx is dead-lettered at once; transient failures after maxAttempts', () => withApp(async ({ api, db, clock }) => {
  await setUp(api, 1);
  requireOutbox(db);
  status(await ship(api, 'WID-001', 5), 201); // row 1
  await alertFor(api, 'BLK-001'); // row 2
  const fake = await supplier([400, 503, 503, 503]);
  try {
    const worker = await makeWorker(db, clock, fake.url);
    await worker.runOnce(); // row 1: 400
    let [first, second] = outboxRows(db);
    assert.equal(first.status, 'dead', 'A 400 will fail the same way every time: move the row to "dead" at once instead of retrying.');
    for (let attempt = 1; attempt <= 3; attempt++) {
      await worker.runOnce();
      clock.advance(60_000);
    }
    [first, second] = outboxRows(db);
    assert.equal(fake.requests.length, 4, 'The dead row must not be sent again; the other row gets maxAttempts (3) attempts.');
    assert.equal(second.status, 'dead', 'After maxAttempts (3) transient failures, dead-letter the row so it stops costing work and someone can look at it.');
    assert.ok(!(await worker.runOnce()), 'Dead rows are never claimed again.');
  } finally { await fake.close(); }
}));

test('GET /jobs/stats reports pending, sent and dead rows and the age of the oldest pending one', () => withApp(async ({ api, db, clock }) => {
  await setUp(api, 3);
  requireOutbox(db);
  const stats = async () => { const res = await api('GET', '/jobs/stats'); status(res, 200); return res.json; };
  const empty = await stats();
  assert.deepEqual({ pending: empty.pending, dead: empty.dead, oldest: empty.oldestPendingAgeMs }, { pending: 0, dead: 0, oldest: null }, 'With an empty outbox: { pending: 0, dead: 0, oldestPendingAgeMs: null, ... }.');
  await alertFor(api, 'BLK-001');
  clock.advance(5000);
  await alertFor(api, 'BLK-002');
  await alertFor(api, 'BLK-003');
  clock.advance(2000);
  let now = await stats();
  assert.equal(now.pending, 3, 'pending counts the rows not delivered yet.');
  assert.equal(now.oldestPendingAgeMs, 7000, 'oldestPendingAgeMs is the age of the oldest undelivered row on the injected clock (7000 ms here). Age, not count, tells you users are waiting.');
  const fake = await supplier(['ok', 400]);
  try {
    const worker = await makeWorker(db, clock, fake.url);
    await worker.runOnce();
    await worker.runOnce();
  } finally { await fake.close(); }
  now = await stats();
  assert.equal(now.pending, 1, 'One alert is still waiting.');
  assert.equal(now.dead, 1, 'dead counts dead-lettered rows.');
  assert.equal(now.sent, 1, 'sent counts delivered rows.');
  assert.equal(now.oldestPendingAgeMs, 2000, 'The oldest undelivered row is now the third alert, written 2000 ms ago.');
  assert.ok(fs.existsSync(inWorkspace('src', 'worker.js')));
}));
