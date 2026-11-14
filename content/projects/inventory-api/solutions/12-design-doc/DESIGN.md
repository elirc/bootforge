# Inventory API: design

## Context

A small shop sells from two or three locations (a warehouse and stores). The checkout service reserves
stock while a customer pays, the warehouse team receives and ships goods, and a buyer runs a weekly
low-stock report and imports the supplier's catalog as CSV. One Node process and one SQLite file serve
all of them; the expected load is tens of writes per minute, not thousands per second.

## Data model

- `products` and `locations`: the catalog. SKUs and location codes are stored upper-case and unique.
- `stock_movements`: the ledger. Every receipt, shipment, adjustment and transfer leg is one row with a
  signed `qty`. Triggers make it append-only: a mistake is fixed with a correcting movement.
- On-hand is derived, `SUM(qty)` per product and location. There is no stored counter.
- `reservations`: holds with an `expires_at`; a held row past its time counts as expired.
- `idempotency_keys`: the stored response of each CSV import, keyed by its Idempotency-Key.
- `outbox`: low-stock alerts waiting for delivery, each with its own idempotency key, a status
  (pending, sending, sent, dead), attempts, the next due time and a lease.
- `webhook_inbox` and `purchase_orders`: every verified supplier event once, by its event id, and the
  newest purchase-order status by the supplier's sequence number.

## Invariants

- On-hand at a location never goes below zero: every movement that takes stock checks first.
- Available = on-hand minus live holds, and a shipment or transfer never takes reserved units.
- One live hold per order, product and location; a retried reservation returns the same hold.
- The ledger explains every number: no movement is updated or deleted.
- A transfer's two legs share one ref and exist together or not at all.
- An alert exists exactly when its movement does: both are written in one transaction.

## Concurrency

Every write that depends on a read (ship, adjust, reserve, fulfil, transfer, import) runs in one
`BEGIN IMMEDIATE` transaction. It takes SQLite's single write lock before the read, so two requests
cannot both see "10 available" and both take 8. A plain `BEGIN` would only take the lock at the first
write, and the second request would fail with SQLITE_BUSY halfway. Expiry uses the injected clock
`now()`, so tests can move time instead of waiting.

The outbox worker claims a row with one `UPDATE ... RETURNING` that also sets a lease, so two workers
never take the same row; a row whose lease ran out (its worker died) is taken over. Delivery is
therefore at least once, and the supplier deduplicates by the row's idempotency key, which every
attempt resends. Transient failures (5xx, 429, timeouts) back off exponentially with jitter; a 4xx
or too many attempts dead-letters the row, and `GET /jobs/stats` shows the oldest pending age.
Supplier webhooks are verified with an HMAC over the raw body (constant-time compare, a 5-minute
timestamp window), stored, answered, and only then processed.

## Trade-offs

- Derived on-hand instead of a stored counter: every read costs a `SUM`, but the counter and the
  ledger can never disagree. The index on `stock_movements (product_id, location_id, qty)` makes the
  sum an index search; `EXPLAIN QUERY PLAN` confirms the low-stock report never scans the ledger.
- Lazy expiry instead of a background sweeper: no job to run or monitor, at the cost of `expired`
  rows being written down only when someone touches them.
- Keyset cursors instead of OFFSET: pages stay correct while rows are added, but clients cannot jump
  to "page 7".
- SQLite rather than Postgres: one file and no server. Postgres would need row locks taken in a fixed
  order (lowest id first) for transfers to avoid deadlocks; SQLite's one write lock avoids that.
- An outbox and a worker rather than calling the supplier inside the request: a shipment never waits
  for or fails because of the supplier, at the cost of a table, a worker and alerts that arrive
  seconds late.
- Partial import over all-or-nothing: valid rows are applied and bad rows are reported by line, so a
  buyer fixes three lines instead of re-sending ten thousand.
