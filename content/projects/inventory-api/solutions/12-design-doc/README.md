# Inventory API

Stock across locations: a product catalog, an append-only stock ledger, reservations that expire,
transfers, CSV import, a low-stock report, paged lists, low-stock alerts through an outbox, and
signed supplier webhooks. Express and `node:sqlite`. The decisions
behind it are in [DESIGN.md](DESIGN.md).

## Setup

```sh
npm start        # http://127.0.0.1:3000
npm test         # node --test
```

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port to listen on (127.0.0.1 only) |
| `DATABASE_FILE` | `inventory.db` | SQLite file; created and migrated on start |
| `SUPPLIER_WEBHOOK_URL` | (none) | Where the outbox worker POSTs low-stock alerts; no worker runs without it |
| `SUPPLIER_WEBHOOK_SECRET` | (none) | The secret supplier webhooks are signed with |

## Endpoints

| Route | What it does |
|---|---|
| `GET /health` | `{ status: "ok", time }` |
| `POST /products` | Create a product `{ sku, name, reorderPoint? }` |
| `GET /products` | Products by SKU, paged with `limit` and `cursor` |
| `GET /products/:sku` | One product |
| `POST /locations` | Create a location `{ code, name }` |
| `GET /locations` | Every location by code |
| `POST /movements` | Record `receive`, `ship` or `adjust` (adjust needs a `reason`) |
| `GET /movements` | Movements newest first; filter with `sku` and `location`; paged |
| `GET /stock/:sku` | On-hand, reserved and available, per location and in total |
| `POST /reservations` | Hold stock `{ sku, location, qty, orderRef, ttlSeconds? }` (default 900 s) |
| `GET /reservations/:id` | One reservation; `status` is held, fulfilled, released or expired |
| `POST /reservations/:id/fulfil` | Ship a live hold |
| `DELETE /reservations/:id` | Release a hold (204; releasing twice is fine) |
| `POST /transfers` | Move stock `{ sku, from, to, qty, ref? }` as two movements |
| `POST /imports/products` | CSV upsert (`sku,name,reorder_point`) with an `Idempotency-Key` header |
| `GET /reports/low-stock` | Products at or below their reorder point; `?location=` for one location |
| `GET /jobs/stats` | Outbox counts (pending, sent, dead) and `oldestPendingAgeMs` |
| `POST /webhooks/supplier` | Signed supplier events (`Supplier-Signature`); 202, or 200 for a redelivery |
| `GET /purchase-orders/:po` | A purchase order's newest status from the supplier's events |

```sh
curl -X POST http://127.0.0.1:3000/movements -H "Content-Type: application/json" \
  -d '{"sku":"WID-001","location":"MAIN","kind":"receive","qty":10}'
curl -X POST http://127.0.0.1:3000/imports/products -H "Content-Type: text/csv" \
  -H "Idempotency-Key: catalog-2026-11-12" --data-binary @catalog.csv
```

## Errors

Every error is `{ "error": { "code", "message", "details"? } }`: `validation_failed` (400, with
`details: [{ field, message }]`), `invalid_json` (400), `not_found` (404), `sku_taken` and
`code_taken` (409), `insufficient_stock` (409), `reservation_exists`, `reservation_closed` and
`reservation_expired` (409), `idempotency_key_reused` (422), `bad_signature` and `stale_signature`
(401), `internal` (500).
