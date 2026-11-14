// Step 11: receiving signed supplier webhooks. The check signs deliveries with the same secret it
// passes to createApp({ webhookSecret }), on the injected clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHmac } from 'node:crypto';
import { columnsOf, errorResponse, inWorkspace, load, location, product, status, stockAt, withApp } from './_helpers.mjs';

const SECRET = 'whsec_test_8c1f0b6e2a';
const options = { options: { webhookSecret: SECRET } };

/** The supplier's signature header: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">. */
const sign = (raw, seconds, secret = SECRET) => `t=${seconds},v1=${createHmac('sha256', secret).update(`${seconds}.${raw}`).digest('hex')}`;
const seconds = (clock) => Math.floor(clock() / 1000);

/** A raw body with the supplier's own spacing: verifying a re-serialized JSON.stringify(req.body) fails on it. */
const received = (id, qty = 7, po = 'PO-1') => `{"id": "${id}", "type": "purchase_order.received",  "data": {"po": "${po}", "sku": "WID-001", "location": "MAIN", "qty": ${qty}}}`;
const updated = (id, sequence, statusText, po = 'PO-9') => `{"id": "${id}", "type": "purchase_order.updated", "data": {"po": "${po}", "status": "${statusText}", "sequence": ${sequence}}}`;

const deliver = (api, raw, signature) => api('POST', '/webhooks/supplier', { body: raw, headers: { 'content-type': 'application/json', ...(signature === null ? {} : { 'supplier-signature': signature }) } });

async function setUp(api) {
  await product(api, 'WID-001', { reorderPoint: 0 });
  await location(api, 'MAIN', 'Main warehouse');
}
const onHand = async (api) => (await stockAt(api, 'WID-001', 'MAIN')).here.onHand;
const inboxCount = (db) => (columnsOf(db, 'webhook_inbox').length ? db.prepare('SELECT COUNT(*) AS n FROM webhook_inbox').get().n : 0);

/** Waits (for real, briefly) until `probe` returns true: processing happens after the answer. */
async function eventually(probe, message, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await probe()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail(message);
}

test('a correctly signed event is answered 202 and then applied', () => withApp(async ({ api, db, clock }) => {
  await setUp(api);
  const raw = received('evt_1');
  const res = await deliver(api, raw, sign(raw, seconds(clock)));
  if (res.status === 401) assert.fail('A correctly signed delivery was rejected with 401. Compute the HMAC over the raw body exactly as it arrived (express.raw() on this route, before express.json()), not over JSON.stringify(req.body): re-serializing changes the spacing.');
  status(res, 202);
  assert.ok(columnsOf(db, 'webhook_inbox').length, 'Store each verified event in a webhook_inbox table (see the step).');
  await eventually(async () => (await onHand(api)) === 7, 'After the 202, the purchase_order.received event should add a receive movement of 7 at MAIN (within a moment; process it right after answering).');
  const movement = db.prepare("SELECT kind, qty, ref FROM stock_movements WHERE kind = 'receive'").get();
  assert.equal(movement?.ref, 'po:PO-1', 'Record the receipt with ref "po:<po>", so the ledger shows where the units came from.');
}, options));

test('a tampered body, a wrong secret or a missing signature is a 401 and stores nothing', () => withApp(async ({ api, db, clock }) => {
  await setUp(api);
  const raw = received('evt_2');
  const t = seconds(clock);
  errorResponse(await deliver(api, received('evt_2', 70), sign(raw, t)), 401, 'bad_signature');
  errorResponse(await deliver(api, raw, sign(raw, t, 'whsec_someone_else')), 401, 'bad_signature');
  errorResponse(await deliver(api, raw, null), 401, 'bad_signature');
  errorResponse(await deliver(api, raw, `t=${t},v1=abc123`), 401, 'bad_signature'); // A short signature must not crash timingSafeEqual.
  errorResponse(await deliver(api, raw, 'nonsense'), 401, 'bad_signature');
  assert.equal(inboxCount(db), 0, 'A delivery that fails verification must not be stored.');
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(await onHand(api), 0, 'A delivery that fails verification must change nothing.');
}, options));

test('a stale or future timestamp is a 401: a captured delivery cannot be replayed later', () => withApp(async ({ api, clock }) => {
  await setUp(api);
  const raw = received('evt_3');
  const t = seconds(clock);
  errorResponse(await deliver(api, raw, sign(raw, t - 301)), 401, 'stale_signature');
  errorResponse(await deliver(api, raw, sign(raw, t + 301)), 401, 'stale_signature');
  status(await deliver(api, raw, sign(raw, t - 299)), 202);
  // The tolerance follows the injected clock, not the computer's clock.
  clock.advance(10 * 60_000);
  const later = received('evt_3b');
  status(await deliver(api, later, sign(later, seconds(clock))), 202);
}, options));

test('a replayed delivery and a redelivered event id are processed once', () => withApp(async ({ api, clock }) => {
  await setUp(api);
  const raw = received('evt_4', 5);
  const signature = sign(raw, seconds(clock));
  status(await deliver(api, raw, signature), 202);
  const again = await deliver(api, raw, signature);
  assert.ok(again.status === 200, `The same delivery sent twice should be answered 200 (already received), not ${again.status}: the supplier stops retrying on any 2xx.`);
  clock.advance(60_000);
  status(await deliver(api, raw, sign(raw, seconds(clock))), 200); // Re-signed redelivery of the same event id.
  await eventually(async () => (await onHand(api)) === 5, 'The event should be applied once.');
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(await onHand(api), 5, 'The same event id arrived three times, and the stock went up more than once. Deduplicate by the event id (a primary key on webhook_inbox.event_id).');
}, options));

test('events that arrive out of order never undo newer state', () => withApp(async ({ api, clock }) => {
  await setUp(api);
  const t = seconds(clock);
  for (const raw of [updated('evt_10', 3, 'delivered'), updated('evt_11', 2, 'shipped'), updated('evt_12', 1, 'confirmed')]) status(await deliver(api, raw, sign(raw, t)), 202);
  const read = async () => { const res = await api('GET', '/purchase-orders/PO-9'); return res.status === 200 ? res.json : null; };
  await eventually(async () => (await read())?.sequence === 3, 'GET /purchase-orders/PO-9 should answer { po, status, sequence } once the events are applied.');
  await new Promise((resolve) => setTimeout(resolve, 100));
  const current = await read();
  assert.deepEqual({ status: current.status, sequence: current.sequence }, { status: 'delivered', sequence: 3 }, 'The events for sequence 2 and 1 arrived after sequence 3 and overwrote it. Apply an update only when its sequence is higher than the stored one.');
  const newer = updated('evt_13', 4, 'closed');
  status(await deliver(api, newer, sign(newer, t)), 202);
  await eventually(async () => (await read())?.status === 'closed', 'A newer sequence (4) should still update the purchase order.');
  errorResponse(await api('GET', '/purchase-orders/PO-404'), 404, 'not_found');
}, options));

test('the 2xx comes before processing: a failing handler still acknowledges, and the stored event is retried', () => withApp(async ({ api, db, clock }) => {
  await setUp(api);
  db.exec("CREATE TRIGGER fail_receive BEFORE INSERT ON stock_movements WHEN NEW.kind = 'receive' BEGIN SELECT RAISE(ABORT, 'injected failure'); END");
  const raw = received('evt_20', 4);
  const res = await deliver(api, raw, sign(raw, seconds(clock)));
  assert.ok(res.status === 202 || res.status === 200, `Processing failed after the event was verified and stored, and the answer was ${res.status}. Answer 2xx as soon as the event is stored, then process it: the supplier would otherwise retry a delivery you already have, and a slow handler makes it time out.`);
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(inboxCount(db), 1, 'The event should be kept in webhook_inbox although processing failed.');
  const kept = db.prepare('SELECT processed_at FROM webhook_inbox').get();
  assert.equal(kept.processed_at, null, 'An event whose processing failed keeps processed_at = NULL, so it is tried again.');
  db.exec('DROP TRIGGER fail_receive');
  const { processInbox } = await load('src/webhooks.js');
  assert.equal(typeof processInbox, 'function', 'src/webhooks.js must export processInbox({ db, now }), which applies every stored event that is not processed yet.');
  processInbox({ db, now: clock });
  assert.equal(await onHand(api), 4, 'processInbox should apply the event that failed before.');
  processInbox({ db, now: clock });
  assert.equal(await onHand(api), 4, 'A processed event is never applied twice.');
}, options));

test('the signature is compared in constant time with timingSafeEqual', () => {
  const files = [];
  const walk = (dir) => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, entry.name); if (entry.isDirectory()) walk(full); else if (/\.(m?js)$/.test(entry.name)) files.push(full); } };
  walk(inWorkspace('src'));
  const uses = files.some((file) => /timingSafeEqual\s*\(/.test(fs.readFileSync(file, 'utf8')));
  assert.ok(uses, 'Compare the computed HMAC with crypto.timingSafeEqual(a, b) (after checking the lengths match). === stops at the first different byte, and response times then leak how much of a forged signature is right.');
});
