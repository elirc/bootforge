## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- How taking locks in different orders causes a deadlock, and the rule that prevents it ([Row locks, deadlocks and contention](/lesson/distributed-data/isolation-locking/locks-deadlocks))
- Why the use case, not each repository, owns the transaction ([Transactions across repositories](/lesson/data-access/transactions-lifecycle/cross-repo-transactions))
- Why a transaction stays short and never waits on the network ([Transactions & Rollback](/lesson/sql-advanced/transactions-upserts/transactions))

## Goal

Move stock between locations. A transfer is two movements, out of one location and into another,
and they must happen together: if the second write fails after the first succeeded, units vanish.

## What to build

`POST /transfers` with `{ sku, from, to, qty, ref? }`:

- `from` and `to` are location codes and must differ; `qty` is a positive whole number. Validation
  errors name the fields (`sku`, `from`, `to`, `qty`).
- The source must have `qty` **available** (reservations count): otherwise `409 insufficient_stock`.
- In one `BEGIN IMMEDIATE` transaction: check availability, insert a `transfer_out` of `-qty` at
  `from` and a `transfer_in` of `+qty` at `to`, both with the same `ref` (the client's, or one you
  generate, such as `transfer-<uuid>`).
- Answer `201` with `{ ref, sku, from, to, qty, movementIds, createdAt }`.

The check makes the second insert fail inside the database (a trigger) and expects a `500` and no
trace of the first leg; then it removes the trigger and expects the next transfer to work. That last
part fails if an error leaves the connection inside an open transaction: always roll back.

### Lock ordering

In Postgres you would lock the two stock rows with `SELECT ... FOR UPDATE`, and you would lock them
in a fixed order (for example lowest id first). Otherwise a MAIN→EAST and an EAST→MAIN transfer can
each hold one lock and wait for the other: a deadlock. SQLite has a single write lock for the whole
database, and `BEGIN IMMEDIATE` takes it before the first read, so the problem cannot occur here.
Write a sentence about this in the design doc of step 10.

## Acceptance criteria

- [ ] A transfer is a `transfer_out` and a `transfer_in` with one shared ref, and moves the stock
- [ ] A transfer cannot take more than is available at the source, reservations included
- [ ] A transfer that fails half-way leaves no trace, and the next one works
- [ ] Both legs and the availability check run in one `BEGIN IMMEDIATE` transaction
- [ ] Invalid transfers are a 400 naming the bad fields

## If you are stuck

- `randomUUID()` from `node:crypto` makes a ref.
- Reuse the `immediate` helper from step 3; it already rolls back on any throw.
- Lessons: [Locks and deadlocks](/lesson/distributed-data/isolation-locking/locks-deadlocks),
  [Races and atomic updates](/lesson/system-design-crud/concurrency/races-atomic),
  [Reading transactions](/lesson/read-node/crud-api/transactions).
