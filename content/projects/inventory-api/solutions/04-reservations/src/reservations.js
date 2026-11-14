import { Router } from 'express';
import { conflict, notFound, validationFailed } from './errors.js';
import { available, insertMovement, insufficient, onHand, resolve } from './stock.js';
import { immediate } from './tx.js';

const DEFAULT_TTL_SECONDS = 900;

const SELECT = `SELECT r.*, p.sku, l.code AS location FROM reservations r
  JOIN products p ON p.id = r.product_id JOIN locations l ON l.id = r.location_id`;

/** A 'held' row whose time is up is expired, whether or not anyone has written that down yet. */
const statusAt = (row, at) => (row.status === 'held' && row.expires_at <= at ? 'expired' : row.status);

const toReservation = (row, at) => ({
  id: row.id, sku: row.sku, location: row.location, orderRef: row.order_ref, qty: row.qty,
  status: statusAt(row, at), expiresAt: row.expires_at, createdAt: row.created_at,
});

export function reservationsRouter({ db, now }) {
  const router = Router();
  const byId = (id) => (/^\d+$/.test(id) ? db.prepare(`${SELECT} WHERE r.id = ?`).get(Number(id)) : null) ?? null;

  router.post('/reservations', (req, res) => {
    const body = req.body ?? {};
    const details = [];
    if (!Number.isInteger(body.qty) || body.qty <= 0) details.push({ field: 'qty', message: 'qty must be a whole number above 0.' });
    const orderRef = typeof body.orderRef === 'string' ? body.orderRef.trim() : '';
    if (!orderRef || orderRef.length > 100) details.push({ field: 'orderRef', message: 'orderRef must be 1 to 100 characters.' });
    const ttl = body.ttlSeconds ?? DEFAULT_TTL_SECONDS;
    if (!Number.isInteger(ttl) || ttl < 60 || ttl > 86400) details.push({ field: 'ttlSeconds', message: 'ttlSeconds must be a whole number from 60 to 86400.' });
    const { product, location } = resolve(db, body, details);
    if (details.length) throw validationFailed(details);

    const at = now();
    const key = [orderRef, product.id, location.id];
    const result = immediate(db, () => {
      // Write down holds of this order that have run out, so they no longer block a new one.
      db.prepare("UPDATE reservations SET status = 'expired', closed_at = ? WHERE order_ref = ? AND product_id = ? AND location_id = ? AND status = 'held' AND expires_at <= ?").run(at, ...key, at);
      const existing = db.prepare("SELECT id, qty FROM reservations WHERE order_ref = ? AND product_id = ? AND location_id = ? AND status = 'held'").get(...key);
      if (existing) {
        // A retry of the same request (a timeout, a double click) gets the hold it already has.
        if (existing.qty !== body.qty) throw conflict('reservation_exists', `Order ${orderRef} already holds ${existing.qty} of ${product.sku} here. Release it first to change the quantity.`);
        return { status: 200, id: existing.id };
      }
      if (db.prepare("SELECT 1 FROM reservations WHERE order_ref = ? AND product_id = ? AND location_id = ? AND status = 'fulfilled'").get(...key)) {
        throw conflict('reservation_closed', `Order ${orderRef} was already fulfilled for ${product.sku} here.`);
      }
      const free = available(db, product.id, location.id, at);
      if (free < body.qty) throw insufficient(free, body.qty);
      const { id } = db.prepare('INSERT INTO reservations (product_id, location_id, order_ref, qty, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id').get(product.id, location.id, orderRef, body.qty, at + ttl * 1000, at);
      return { status: 201, id };
    });
    res.status(result.status).json(toReservation(byId(String(result.id)), at));
  });

  router.get('/reservations/:id', (req, res) => {
    const row = byId(req.params.id);
    if (!row) throw notFound(`There is no reservation ${req.params.id}.`);
    res.json(toReservation(row, now()));
  });

  router.post('/reservations/:id/fulfil', (req, res) => {
    const at = now();
    const id = immediate(db, () => {
      const row = byId(req.params.id);
      if (!row) throw notFound(`There is no reservation ${req.params.id}.`);
      const status = statusAt(row, at);
      if (status === 'expired') throw conflict('reservation_expired', `Reservation ${row.id} expired; reserve again.`);
      if (status !== 'held') throw conflict('reservation_closed', `Reservation ${row.id} is already ${status}.`);
      const have = onHand(db, row.product_id, row.location_id);
      if (have < row.qty) throw insufficient(have, row.qty);
      // The shipment and the status change commit together, or neither does.
      insertMovement(db, { productId: row.product_id, locationId: row.location_id, kind: 'ship', qty: -row.qty, ref: `reservation:${row.id}`, at });
      db.prepare("UPDATE reservations SET status = 'fulfilled', closed_at = ? WHERE id = ?").run(at, row.id);
      return row.id;
    });
    res.json(toReservation(byId(String(id)), at));
  });

  router.delete('/reservations/:id', (req, res) => {
    const row = byId(req.params.id);
    if (!row) throw notFound(`There is no reservation ${req.params.id}.`);
    if (row.status === 'fulfilled') throw conflict('reservation_closed', `Reservation ${row.id} was fulfilled; it cannot be released.`);
    // Releasing twice, or releasing an expired hold, is not an error: the result is the same.
    if (row.status === 'held') db.prepare("UPDATE reservations SET status = 'released', closed_at = ? WHERE id = ?").run(now(), row.id);
    res.status(204).end();
  });

  return router;
}
