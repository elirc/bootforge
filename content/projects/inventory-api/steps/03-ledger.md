## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- Why a number you can derive (on-hand) is not stored, and what a stored copy would need ([Normalization & Defensive Constraints](/lesson/sql-advanced/schema-integrity/schema-integrity))
- Which anomaly two concurrent "check stock, then ship" requests can cause, and the fixes for it ([Isolation levels and their anomalies](/lesson/distributed-data/isolation-locking/isolation-anomalies))
- Why a finished record is corrected with a new entry instead of an edit ([Billing: the 45-minute answer](/lesson/design-mock-loops/billing/billing-answer))

## Goal

Record every change of stock as a row in a ledger, and derive on-hand from it. A stored "quantity"
column that code updates in place can drift from reality, and then nobody can say why it says 7. A
ledger always can: the current number is the sum of its history.

## What to build

### Migration 2: `stock_movements`

`id`, `product_id` (references `products`), `location_id` (references `locations`), `kind`, `qty`,
`reason`, `ref`, `created_at`, with:

- `kind` one of `receive`, `ship`, `adjust`, `transfer_out`, `transfer_in`;
- `qty` a non-zero whole number whose **sign** matches the kind: positive for `receive` and
  `transfer_in`, negative for `ship` and `transfer_out`, either for `adjust`;
- **append-only**: `BEFORE UPDATE` and `BEFORE DELETE` triggers that `RAISE(ABORT, ...)`. A mistake is
  corrected by another movement, so history is never rewritten.

### POST /movements

Body `{ sku, location, kind, qty, reason?, ref? }`, where `kind` is `receive`, `ship` or `adjust`.
The client sends a positive `qty` for receive and ship; you store a shipment as negative. An adjust
takes a signed `qty` and needs a `reason` ("cycle count", "damaged"). Unknown SKUs or locations are
validation errors on those fields.

A movement that takes stock away must not take on-hand below zero: answer
`409 insufficient_stock` and record nothing. **The check and the insert run in one
`BEGIN IMMEDIATE` transaction.** Otherwise two requests can both read "10 on hand" and both ship 8.
`IMMEDIATE` matters: a plain `BEGIN` takes SQLite's write lock only at the first write, after both
requests have already read. A small helper helps every later step:

```js
export function immediate(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = work(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
```

Answer `201` with the movement as stored, plus `onHand` at that location afterwards:
`{ id, sku, location, kind, qty, reason, ref, createdAt, onHand }`.

### GET /stock/:sku

`{ sku, onHand, locations: [{ location, onHand }] }`, locations ordered by code, every number a
`SUM(qty)` of the ledger. The check writes a movement straight into the table and expects to see it.

## Acceptance criteria

- [ ] Migration 2 adds `stock_movements`; updates and deletes fail; 0, a wrongly signed qty, an unknown kind and an unknown product are rejected by the database
- [ ] `POST /movements` records receipts and shipments and answers with the new on-hand
- [ ] On-hand is derived from the ledger, not stored
- [ ] Shipping (or adjusting) below zero is `409 insufficient_stock` and records nothing
- [ ] The check and the insert run in one `BEGIN IMMEDIATE` transaction
- [ ] Invalid movements are a 400 naming the bad fields; an unknown SKU on `/stock` is 404

## If you are stuck

- `SELECT COALESCE(SUM(qty), 0) AS n FROM stock_movements WHERE product_id = ? AND location_id = ?`
- The check watches the statements your app runs: it needs the `db` passed to `createApp` for every
  query, so do not open a second connection.
- Lessons: [Field-level audit entries](/lesson/crud-updates/change-history/field-audit),
  [Running totals](/lesson/sql-advanced/window-functions/window-aggregates),
  [Transactions](/lesson/sql-advanced/transactions-upserts/transactions).
