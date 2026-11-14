import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { validationFailed } from './errors.js';
import { available, insertMovement, insufficient, resolve } from './stock.js';
import { immediate } from './tx.js';

export function transfersRouter({ db, now }) {
  const router = Router();

  router.post('/transfers', (req, res) => {
    const body = req.body ?? {};
    const details = [];
    if (!Number.isInteger(body.qty) || body.qty <= 0) details.push({ field: 'qty', message: 'qty must be a whole number above 0.' });
    if (body.ref !== undefined && (typeof body.ref !== 'string' || !body.ref.trim() || body.ref.length > 100)) details.push({ field: 'ref', message: 'ref must be text of 1 to 100 characters.' });
    const { product, location: from } = resolve(db, body, details, { sku: 'sku', location: 'from' });
    const { location: to } = resolve(db, body, [], { sku: 'sku', location: 'to' });
    if (!to) details.push({ field: 'to', message: `There is no location with code ${String(body.to ?? '')}.` });
    if (from && to && from.id === to.id) details.push({ field: 'to', message: 'A transfer needs two different locations.' });
    if (details.length) throw validationFailed(details);

    const at = now();
    const ref = body.ref ?? `transfer-${randomUUID()}`;
    // Both legs in one write transaction: the units leave `from` and arrive at `to` together, or not at
    // all. In Postgres you would also lock the two stock rows in a fixed order (lowest id first) so two
    // opposite transfers cannot deadlock; SQLite has one write lock, which BEGIN IMMEDIATE takes up front.
    const ids = immediate(db, () => {
      const free = available(db, product.id, from.id, at);
      if (free < body.qty) throw insufficient(free, body.qty);
      const out = insertMovement(db, { productId: product.id, locationId: from.id, kind: 'transfer_out', qty: -body.qty, ref, at, alert: false });
      const into = insertMovement(db, { productId: product.id, locationId: to.id, kind: 'transfer_in', qty: body.qty, ref, at, alert: false });
      return [out, into];
    });
    res.status(201).json({ ref, sku: product.sku, from: from.code, to: to.code, qty: body.qty, movementIds: ids, createdAt: at });
  });

  return router;
}
