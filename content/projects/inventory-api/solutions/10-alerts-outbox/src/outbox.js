import { randomUUID } from 'node:crypto';
import { Router } from 'express';

/** On-hand of a product across every location (the low-stock report's definition). */
export function productTotal(db, productId) {
  return db.prepare('SELECT COALESCE(SUM(qty), 0) AS n FROM stock_movements WHERE product_id = ?').get(productId).n;
}

/**
 * Writes a low-stock alert to the outbox when a change took the product from above its reorder point
 * to at or below it. Call it inside the transaction that wrote the movement: if that transaction rolls
 * back, the alert goes with it, and an alert is never written for stock that did not change.
 */
export function alertIfCrossed(db, { productId, before, at }) {
  const product = db.prepare('SELECT id, sku, reorder_point FROM products WHERE id = ?').get(productId);
  if (!product || product.reorder_point <= 0) return null;
  const after = productTotal(db, productId);
  if (!(before > product.reorder_point && after <= product.reorder_point)) return null;
  const payload = { type: 'low_stock', sku: product.sku, onHand: after, reorderPoint: product.reorder_point, at };
  return db.prepare('INSERT INTO outbox (topic, payload, idempotency_key, available_at, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id')
    .get('low_stock', JSON.stringify(payload), `low-stock-${randomUUID()}`, at, at).id;
}

/** pending counts rows still to be delivered (waiting or being sent); oldestPendingAgeMs is null when there are none. */
export function jobStats(db, at) {
  const count = (where) => db.prepare(`SELECT COUNT(*) AS n FROM outbox WHERE ${where}`).get().n;
  const oldest = db.prepare("SELECT MIN(created_at) AS t FROM outbox WHERE status IN ('pending', 'sending')").get().t;
  return {
    pending: count("status IN ('pending', 'sending')"),
    sending: count("status = 'sending'"),
    sent: count("status = 'sent'"),
    dead: count("status = 'dead'"),
    oldestPendingAgeMs: oldest === null ? null : at - oldest,
  };
}

export function jobsRouter({ db, now }) {
  const router = Router();
  router.get('/jobs/stats', (req, res) => res.json(jobStats(db, now())));
  return router;
}
