import { createHash } from 'node:crypto';
import express, { Router } from 'express';
import { ApiError, validationFailed } from './errors.js';
import { findProduct, validateProduct } from './catalog.js';
import { parseCsv } from './csv.js';
import { immediate } from './tx.js';

const REQUIRED = ['sku', 'name'];

/** Runs one import: every valid row is created or updated, every invalid row is reported with its line. */
function runImport(db, csv, at) {
  let records;
  try { records = parseCsv(csv); } catch (error) { throw validationFailed([{ field: 'body', message: error.message }]); }
  if (!records.length) throw validationFailed([{ field: 'body', message: 'The CSV is empty. The first line must be a header: sku,name,reorder_point.' }]);
  const header = records[0].fields.map((name) => name.trim().toLowerCase());
  const missing = REQUIRED.filter((name) => !header.includes(name));
  if (missing.length) throw validationFailed(missing.map((name) => ({ field: 'header', message: `The header has no ${name} column.` })));
  const column = (name) => header.indexOf(name);

  const result = { created: 0, updated: 0, errors: [] };
  const seen = new Map();
  for (const { line, fields } of records.slice(1)) {
    const cell = (name) => (column(name) >= 0 ? (fields[column(name)] ?? '').trim() : '');
    const pointText = cell('reorder_point');
    const reorderPoint = pointText === '' ? 0 : /^\d+$/.test(pointText) ? Number(pointText) : NaN;
    const { value, details } = validateProduct({ sku: cell('sku'), name: cell('name'), reorderPoint }, { sku: 'sku', name: 'name', reorderPoint: 'reorder_point' });
    if (!details.length && seen.has(value.sku)) details.push({ field: 'sku', message: `${value.sku} already appears on line ${seen.get(value.sku)} of this file.` });
    if (details.length) {
      for (const problem of details) result.errors.push({ row: line, ...problem });
      continue;
    }
    seen.set(value.sku, line);
    const exists = findProduct(db, value.sku);
    db.prepare(`INSERT INTO products (sku, name, reorder_point, created_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (sku) DO UPDATE SET name = excluded.name, reorder_point = excluded.reorder_point`).run(value.sku, value.name, value.reorderPoint, at);
    result[exists ? 'updated' : 'created']++;
  }
  return result;
}

export function importsRouter({ db, now }) {
  const router = Router();

  router.post('/imports/products', express.text({ type: ['text/csv', 'text/plain'], limit: '1mb' }), (req, res) => {
    const key = req.get('Idempotency-Key');
    if (!key || key.length > 200) throw validationFailed([{ field: 'Idempotency-Key', message: 'Send an Idempotency-Key header (1 to 200 characters), so a retried upload is applied once.' }]);
    if (typeof req.body !== 'string') throw validationFailed([{ field: 'body', message: 'Send the CSV as the request body with Content-Type: text/csv.' }]);
    const hash = createHash('sha256').update(req.body).digest('hex');
    const at = now();

    const outcome = immediate(db, () => {
      const stored = db.prepare('SELECT request_hash, status, response FROM idempotency_keys WHERE key = ?').get(key);
      if (stored) {
        if (stored.request_hash !== hash) throw new ApiError(422, 'idempotency_key_reused', 'This Idempotency-Key was already used for a different file. Use a new key for a new upload.');
        return { status: stored.status, body: JSON.parse(stored.response), replayed: true };
      }
      const body = runImport(db, req.body, at);
      // The key is stored in the same transaction as the import, so a crash cannot apply one without the other.
      db.prepare('INSERT INTO idempotency_keys (key, request_hash, status, response, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (key) DO NOTHING').run(key, hash, 200, JSON.stringify(body), at);
      return { status: 200, body, replayed: false };
    });
    if (outcome.replayed) res.set('Idempotent-Replayed', 'true');
    res.status(outcome.status).json(outcome.body);
  });

  return router;
}
