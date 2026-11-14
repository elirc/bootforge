## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- Why "is there enough stock?" and the write that depends on it must be one atomic step ([Races, unique constraints and atomic updates](/lesson/system-design-crud/concurrency/races-atomic))
- How a retried create returns the first result instead of making a second one ([Version columns, preconditions and double-submit protection](/lesson/system-design-crud/concurrency/versions-double-submit))
- What makes a "last units" sale a contention problem, and how you serialize it ([Races, unique constraints and atomic updates](/lesson/system-design-crud/concurrency/races-atomic))

## Goal

When a customer starts checkout, the shop holds their items for a few minutes so nobody else can buy
the last one. Holds must expire on their own, a retried request must not hold twice, and stock that
is held must not be shipped to someone else.

## What to build

### Migration 3: `reservations`

`id`, `product_id`, `location_id`, `order_ref`, `qty` (> 0), `status` (`held`, `fulfilled`,
`released` or `expired`, default `held`), `expires_at`, `created_at`, `closed_at`. Add a partial
unique index so an order can have only one live hold per product and location:
`CREATE UNIQUE INDEX ... ON reservations (order_ref, product_id, location_id) WHERE status = 'held'`.

### Available stock

`available = on-hand - SUM(qty of holds with status 'held' AND expires_at > now())`. A held row past
`expires_at` is **expired**, whether or not its status column says so yet: compare with `now()`, the
injected clock, so tests can move time. `GET /stock/:sku` now shows `onHand`, `reserved` and
`available` per location and in total. `POST /movements` with `ship` may only take available stock.

### Endpoints

- `POST /reservations` with `{ sku, location, qty, orderRef, ttlSeconds? }` (default 900, allowed
  60 to 86400). In one `BEGIN IMMEDIATE` transaction:
  1. mark this order's holds that have run out as `expired`;
  2. if the order already has a live hold here: same `qty` → `200` with that hold (a retry);
     different `qty` → `409 reservation_exists`;
  3. if the order was already fulfilled here → `409 reservation_closed`;
  4. if `available < qty` → `409 insufficient_stock`;
  5. insert the hold → `201`.

  Answer `{ id, sku, location, orderRef, qty, status, expiresAt, createdAt }`.
- `GET /reservations/:id`: the hold, with `status: "expired"` once its time is up.
- `POST /reservations/:id/fulfil`: a live hold becomes a `ship` movement (ref `reservation:<id>`) and
  status `fulfilled`, together in one transaction. Expired → `409 reservation_expired`; already
  fulfilled or released → `409 reservation_closed`.
- `DELETE /reservations/:id`: release a hold, `204`. Releasing twice is not an error; a fulfilled
  hold cannot be released (`409 reservation_closed`).

## Acceptance criteria

- [ ] A reservation holds stock for 15 minutes by default; `/stock` shows reserved and available
- [ ] A retried reservation returns the same hold with 200; a different quantity is `reservation_exists`
- [ ] Holds expire with the injected clock and stop counting
- [ ] Fulfilling ships the hold; expired and closed holds cannot be fulfilled
- [ ] `DELETE` releases a hold, and releasing twice is fine
- [ ] A shipment cannot take reserved stock
- [ ] The availability check and the insert run in one `BEGIN IMMEDIATE` transaction
- [ ] Invalid reservations are a 400 naming the bad fields

## If you are stuck

- No background job is needed: expiry is a comparison with `now()` at read time ("lazy expiry").
- Lessons: [Races and atomic updates](/lesson/system-design-crud/concurrency/races-atomic),
  [Double-submit protection](/lesson/system-design-crud/concurrency/versions-double-submit),
  [Transactions across repositories](/lesson/data-access/transactions-lifecycle/cross-repo-transactions).
