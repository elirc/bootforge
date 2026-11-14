import { createHmac, timingSafeEqual } from 'node:crypto';
import express, { Router } from 'express';
import { ApiError, validationFailed } from './errors.js';
import { findLocation, findProduct } from './catalog.js';
import { insertMovement } from './stock.js';
import { immediate } from './tx.js';

/** How far a signature's timestamp may be from now() before the delivery counts as a replay. */
export const TOLERANCE_MS = 5 * 60_000;

const unauthorized = (code, message) => new ApiError(401, code, message);

/**
 * Checks `Supplier-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`.
 * The HMAC is over the raw bytes as they arrived: re-serializing parsed JSON changes spacing and key
 * order, and the signature would no longer match. The comparison takes the same time whatever the
 * bytes, so an attacker cannot learn the right signature byte by byte from response times.
 */
export function verifySignature({ header, raw, secret, now }) {
  const parts = Object.fromEntries(String(header ?? '').split(',').map((part) => part.trim().split('=')).filter((pair) => pair.length === 2));
  const { t, v1 } = parts;
  if (!t || !/^\d+$/.test(t) || !v1 || !/^[0-9a-f]+$/i.test(v1)) throw unauthorized('bad_signature', 'The Supplier-Signature header is missing or malformed.');
  if (Math.abs(now() - Number(t) * 1000) > TOLERANCE_MS) throw unauthorized('stale_signature', 'The signature timestamp is more than 5 minutes away from now: a replay, or a clock problem.');
  const expected = createHmac('sha256', secret).update(`${t}.`).update(raw).digest();
  const given = Buffer.from(v1, 'hex');
  // timingSafeEqual throws on different lengths, so check the length first (it is not a secret).
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw unauthorized('bad_signature', 'The signature does not match the body.');
}

/** Applies one stored event. Runs inside a transaction; a throw leaves the event unprocessed. */
function apply(db, event, at) {
  const data = event.data ?? {};
  if (event.type === 'purchase_order.updated') {
    // Events can arrive in any order: a lower sequence than the one stored is older news, so it changes nothing.
    db.prepare(`INSERT INTO purchase_orders (po, status, sequence, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (po) DO UPDATE SET status = excluded.status, sequence = excluded.sequence, updated_at = excluded.updated_at
      WHERE excluded.sequence > purchase_orders.sequence`).run(String(data.po), String(data.status), Number(data.sequence), at);
  } else if (event.type === 'purchase_order.received') {
    const product = findProduct(db, String(data.sku ?? ''));
    const location = findLocation(db, String(data.location ?? ''));
    if (!product || !location || !Number.isInteger(data.qty) || data.qty <= 0) throw new Error(`event ${event.id}: unknown product or location, or a bad qty`);
    insertMovement(db, { productId: product.id, locationId: location.id, kind: 'receive', qty: data.qty, ref: `po:${data.po}`, reason: `supplier event ${event.id}`, at });
  }
  // Other event types are stored and marked processed: the supplier may add types before we use them.
}

/**
 * Processes every stored event that is not processed yet, oldest first, each in its own transaction.
 * A failing event keeps processed_at NULL (with its error) and is tried again on the next run.
 * Returns the number of events processed.
 */
export function processInbox({ db, now }) {
  const waiting = db.prepare('SELECT rowid, event_id, payload FROM webhook_inbox WHERE processed_at IS NULL ORDER BY rowid').all();
  let done = 0;
  for (const row of waiting) {
    const at = now();
    try {
      immediate(db, () => {
        apply(db, JSON.parse(row.payload), at);
        db.prepare('UPDATE webhook_inbox SET processed_at = ?, error = NULL WHERE event_id = ? AND processed_at IS NULL').run(at, row.event_id);
      });
      done++;
    } catch (error) {
      db.prepare('UPDATE webhook_inbox SET error = ? WHERE event_id = ?').run(String(error?.message ?? error).slice(0, 500), row.event_id);
    }
  }
  return done;
}

/**
 * POST /webhooks/supplier. Mounted before express.json(), because the signature is checked against
 * the raw body. Verify, store, answer, and only then process: the supplier gets its 2xx in
 * milliseconds whatever the processing does, and a failure there is retried from the inbox.
 */
export function webhooksRouter({ db, now, secret }) {
  const router = Router();
  router.post('/webhooks/supplier', express.raw({ type: () => true, limit: '100kb' }), (req, res) => {
    if (!secret) throw new ApiError(503, 'not_configured', 'Set SUPPLIER_WEBHOOK_SECRET to receive supplier webhooks.');
    const raw = req.body;
    verifySignature({ header: req.get('supplier-signature'), raw: Buffer.isBuffer(raw) ? raw : Buffer.alloc(0), secret, now });
    let event;
    try { event = JSON.parse(raw.toString('utf8')); } catch { throw new ApiError(400, 'invalid_json', 'The request body is not valid JSON.'); }
    const details = [];
    if (typeof event?.id !== 'string' || !event.id || event.id.length > 200) details.push({ field: 'id', message: 'id must be text of 1 to 200 characters.' });
    if (typeof event?.type !== 'string' || !event.type) details.push({ field: 'type', message: 'type is required.' });
    if (details.length) throw validationFailed(details);
    const stored = db.prepare('INSERT INTO webhook_inbox (event_id, type, payload, received_at) VALUES (?, ?, ?, ?) ON CONFLICT (event_id) DO NOTHING').run(event.id, event.type, JSON.stringify(event), now());
    if (!stored.changes) return res.status(200).json({ received: true, duplicate: true });
    res.status(202).json({ received: true });
    setImmediate(() => { try { processInbox({ db, now }); } catch { /* Kept for the next run. */ } });
  });

  router.get('/purchase-orders/:po', (req, res) => {
    const row = db.prepare('SELECT po, status, sequence FROM purchase_orders WHERE po = ?').get(req.params.po);
    if (!row) throw new ApiError(404, 'not_found', `There is no purchase order ${req.params.po}.`);
    res.json({ po: row.po, status: row.status, sequence: row.sequence });
  });
  return router;
}
