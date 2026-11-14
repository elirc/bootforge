import { Router } from 'express';
import { ApiError, notFound, validationFailed } from './errors.js';
import { page, pageParams } from './cursor.js';

const SKU = /^[A-Z0-9-]{3,32}$/;
const CODE = /^[A-Z0-9-]{2,16}$/;

/** SKUs and location codes are case-insensitive for clients and stored upper-case. */
export const normalizeCode = (value) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

export const toProduct = (row) => ({ id: row.id, sku: row.sku, name: row.name, reorderPoint: row.reorder_point, createdAt: row.created_at });
export const toLocation = (row) => ({ id: row.id, code: row.code, name: row.name, createdAt: row.created_at });

export const findProduct = (db, sku) => db.prepare('SELECT * FROM products WHERE sku = ?').get(normalizeCode(String(sku ?? ''))) ?? null;
export const findLocation = (db, code) => db.prepare('SELECT * FROM locations WHERE code = ?').get(normalizeCode(String(code ?? ''))) ?? null;

/** Checks a product body. Returns { value, details }; `details` lists every problem as { field, message }. */
export function validateProduct(body, fields = { sku: 'sku', name: 'name', reorderPoint: 'reorderPoint' }) {
  const details = [];
  const sku = normalizeCode(body.sku);
  if (typeof sku !== 'string' || !SKU.test(sku)) details.push({ field: fields.sku, message: 'sku must be 3 to 32 letters, digits or dashes.' });
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 120) details.push({ field: fields.name, message: 'name must be 1 to 120 characters.' });
  const reorderPoint = body.reorderPoint ?? 0;
  if (!Number.isInteger(reorderPoint) || reorderPoint < 0) details.push({ field: fields.reorderPoint, message: 'reorderPoint must be a whole number of 0 or more.' });
  return { value: { sku, name, reorderPoint }, details };
}

export function catalogRouter({ db, now }) {
  const router = Router();

  router.post('/products', (req, res) => {
    const { value, details } = validateProduct(req.body ?? {});
    if (details.length) throw validationFailed(details);
    if (findProduct(db, value.sku)) throw new ApiError(409, 'sku_taken', `A product with SKU ${value.sku} already exists.`);
    const row = db.prepare('INSERT INTO products (sku, name, reorder_point, created_at) VALUES (?, ?, ?, ?) RETURNING *').get(value.sku, value.name, value.reorderPoint, now());
    res.status(201).json(toProduct(row));
  });

  // Ordered by SKU, which is unique, so "after this SKU" names exactly one place in the list.
  router.get('/products', (req, res) => {
    const { limit, after } = pageParams(req.query, (key) => typeof key === 'string');
    const rows = db.prepare('SELECT * FROM products WHERE (? IS NULL OR sku > ?) ORDER BY sku LIMIT ?').all(after, after, limit + 1);
    const { items, nextCursor } = page(rows, limit, (row) => row.sku);
    res.json({ items: items.map(toProduct), nextCursor });
  });

  router.get('/products/:sku', (req, res) => {
    const row = findProduct(db, req.params.sku);
    if (!row) throw notFound(`There is no product with SKU ${normalizeCode(req.params.sku)}.`);
    res.json(toProduct(row));
  });

  router.post('/locations', (req, res) => {
    const body = req.body ?? {};
    const details = [];
    const code = normalizeCode(body.code);
    if (typeof code !== 'string' || !CODE.test(code)) details.push({ field: 'code', message: 'code must be 2 to 16 letters, digits or dashes.' });
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 120) details.push({ field: 'name', message: 'name must be 1 to 120 characters.' });
    if (details.length) throw validationFailed(details);
    if (findLocation(db, code)) throw new ApiError(409, 'code_taken', `A location with code ${code} already exists.`);
    const row = db.prepare('INSERT INTO locations (code, name, created_at) VALUES (?, ?, ?) RETURNING *').get(code, name, now());
    res.status(201).json(toLocation(row));
  });

  router.get('/locations', (req, res) => {
    res.json({ items: db.prepare('SELECT * FROM locations ORDER BY code').all().map(toLocation) });
  });

  return router;
}
