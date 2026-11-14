import { Router } from 'express';
import { conflict, notFound, validationFailed } from './errors.js';
import { findLocation, findProduct, normalizeCode } from './catalog.js';
import { immediate } from './tx.js';
import { page, pageParams } from './cursor.js';
import { alertIfCrossed, productTotal } from './outbox.js';

/** On-hand is derived from the ledger every time: the sum of all movements, never a stored number. */
export function onHand(db, productId, locationId) {
  return db.prepare('SELECT COALESCE(SUM(qty), 0) AS n FROM stock_movements WHERE product_id = ? AND location_id = ?').get(productId, locationId).n;
}

/** Units held by reservations that have not expired at time `at`. */
export function reservedQty(db, productId, locationId, at) {
  return db.prepare("SELECT COALESCE(SUM(qty), 0) AS n FROM reservations WHERE product_id = ? AND location_id = ? AND status = 'held' AND expires_at > ?").get(productId, locationId, at).n;
}

/** What can still be promised: on hand minus live holds. */
export const available = (db, productId, locationId, at) => onHand(db, productId, locationId) - reservedQty(db, productId, locationId, at);

export const insufficient =(available, wanted) => conflict('insufficient_stock', `Only ${available} available, ${wanted} requested.`, { available, requested: wanted });

export const toMovement = (row) => ({ id: row.id, sku: row.sku, location: row.location, kind: row.kind, qty: row.qty, reason: row.reason, ref: row.ref, createdAt: row.created_at });

/**
 * Appends one movement. Call it inside the use case's transaction: when the movement takes the product
 * through its reorder point, the low-stock alert goes into the outbox in that same transaction.
 * A transfer passes alert: false, because its two legs leave the product's total unchanged.
 */
export function insertMovement(db, { productId, locationId, kind, qty, reason = null, ref = null, at, alert = true }) {
  const before = alert ? productTotal(db, productId) : 0;
  const id = db.prepare('INSERT INTO stock_movements (product_id, location_id, kind, qty, reason, ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id').get(productId, locationId, kind, qty, reason, ref, at).id;
  if (alert) alertIfCrossed(db, { productId, before, at });
  return id;
}

/** Looks up the product and location named in a body; adds a problem for each one that does not exist. */
export function resolve(db, body, details, fields = { sku: 'sku', location: 'location' }) {
  const product = typeof body[fields.sku] === 'string' ? findProduct(db, body[fields.sku]) : null;
  if (!product) details.push({ field: fields.sku, message: `There is no product with SKU ${normalizeCode(String(body[fields.sku] ?? ''))}.` });
  const location = typeof body[fields.location] === 'string' ? findLocation(db, body[fields.location]) : null;
  if (!location) details.push({ field: fields.location, message: `There is no location with code ${normalizeCode(String(body[fields.location] ?? ''))}.` });
  return { product, location };
}

const KINDS = ['receive', 'ship', 'adjust'];

export function stockRouter({ db, now }) {
  const router = Router();

  router.post('/movements', (req, res) => {
    const body = req.body ?? {};
    const details = [];
    if (!KINDS.includes(body.kind)) details.push({ field: 'kind', message: `kind must be one of ${KINDS.join(', ')}.` });
    const qty = body.qty;
    if (!Number.isInteger(qty) || qty === 0 || (body.kind !== 'adjust' && qty < 0)) details.push({ field: 'qty', message: body.kind === 'adjust' ? 'qty must be a whole number other than 0.' : 'qty must be a whole number above 0.' });
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (body.kind === 'adjust' && !reason) details.push({ field: 'reason', message: 'An adjustment needs a reason, such as "cycle count" or "damaged".' });
    if (body.ref !== undefined && (typeof body.ref !== 'string' || body.ref.length > 100)) details.push({ field: 'ref', message: 'ref must be text of at most 100 characters.' });
    const { product, location } = resolve(db, body, details);
    if (details.length) throw validationFailed(details);

    const signed = body.kind === 'ship' ? -qty : qty;
    const at = now();
    const id = immediate(db, () => {
      // The check and the write are in one transaction, so no other request can ship the same units in between.
      // A shipment may not take units that are reserved for someone else; an adjustment only keeps on-hand >= 0.
      const have = body.kind === 'ship' ? available(db, product.id, location.id, at) : onHand(db, product.id, location.id);
      if (signed < 0 && have + signed < 0) throw insufficient(have, -signed);
      return insertMovement(db, { productId: product.id, locationId: location.id, kind: body.kind, qty: signed, reason: reason || null, ref: body.ref ?? null, at });
    });
    res.status(201).json({ id, sku: product.sku, location: location.code, kind: body.kind, qty: signed, reason: reason || null, ref: body.ref ?? null, createdAt: at, onHand: onHand(db, product.id, location.id) });
  });

  // Newest first. The id only grows, so "older than id X" is stable while new movements arrive.
  router.get('/movements', (req, res) => {
    const { limit, after } = pageParams(req.query, (key) => Number.isInteger(key));
    const where = ['(? IS NULL OR m.id < ?)'];
    const params = [after, after];
    const details = [];
    if (req.query.sku !== undefined) {
      const product = typeof req.query.sku === 'string' ? findProduct(db, req.query.sku) : null;
      if (!product) details.push({ field: 'sku', message: `There is no product with SKU ${String(req.query.sku)}.` });
      else { where.push('m.product_id = ?'); params.push(product.id); }
    }
    if (req.query.location !== undefined) {
      const location = typeof req.query.location === 'string' ? findLocation(db, req.query.location) : null;
      if (!location) details.push({ field: 'location', message: `There is no location with code ${String(req.query.location)}.` });
      else { where.push('m.location_id = ?'); params.push(location.id); }
    }
    if (details.length) throw validationFailed(details);
    const rows = db.prepare(`
      SELECT m.*, p.sku, l.code AS location FROM stock_movements m
      JOIN products p ON p.id = m.product_id JOIN locations l ON l.id = m.location_id
      WHERE ${where.join(' AND ')} ORDER BY m.id DESC LIMIT ?`).all(...params, limit + 1);
    const { items, nextCursor } = page(rows, limit, (row) => row.id);
    res.json({ items: items.map(toMovement), nextCursor });
  });

  router.get('/stock/:sku', (req, res) => {
    const product = findProduct(db, req.params.sku);
    if (!product) throw notFound(`There is no product with SKU ${normalizeCode(req.params.sku)}.`);
    const locations = db.prepare(`
      SELECT l.code AS location, l.id AS locationId, SUM(m.qty) AS onHand
      FROM stock_movements m JOIN locations l ON l.id = m.location_id
      WHERE m.product_id = ?
      GROUP BY l.id ORDER BY l.code`).all(product.id).map((row) => ({ location: row.location, locationId: row.locationId, onHand: row.onHand }));
    const at = now();
    const rows = locations.map(({ location, locationId, onHand: units }) => {
      const reserved = reservedQty(db, product.id, locationId, at);
      return { location, onHand: units, reserved, available: units - reserved };
    });
    const total = (key) => rows.reduce((sum, row) => sum + row[key], 0);
    res.json({ sku: product.sku, onHand: total('onHand'), reserved: total('reserved'), available: total('available'), locations: rows });
  });

  return router;
}
