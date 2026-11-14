## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- Why the alert row goes into the outbox in the same transaction as the movement, and what goes wrong
  if you send the alert directly from the handler ([Transactional outbox](/lesson/background-jobs/outbox-observability/transactional-outbox))
- Why a worker claims a job with one `UPDATE ... RETURNING` instead of a `SELECT` followed by an
  `UPDATE` ([Workers and the run loop](/lesson/background-jobs/queues-workers/worker-loop))
- Why a lease means every job can run twice, and what the receiver needs because of it
  ([Building an in-memory queue](/lesson/background-jobs/queues-workers/in-memory-queue))

## Goal

Tell the supplier when a product runs low, without ever losing an alert and without ever sending
one for stock that did not move. The request that ships the last units must not wait for the
supplier, and must not fail because the supplier is down: it writes the alert to an **outbox**
table, and a **worker** delivers it later, with retries.

## What to build

### The outbox row (migration 6)

A table named `outbox` with at least these columns (add what your worker needs, such as
`attempts`, `available_at`, `lease_until`, `last_error`, `created_at`, `sent_at`):

| Column | What it holds |
|---|---|
| `payload` | the alert as JSON text: `{ "type": "low_stock", "sku", "onHand", "reorderPoint" }` |
| `idempotency_key` | a unique key made when the row is written; every attempt sends the same one |
| `status` | `pending` (waiting), `sending` (claimed by a worker), `sent`, or `dead` |

Write one row when a movement takes a product's **total** on-hand (all locations, as in the
low-stock report) from above its reorder point to at or below it. Only the crossing counts: a
second shipment while the product is already low writes nothing, and a transfer writes nothing
because the total does not change. Write the row **inside the transaction that writes the
movement**: if either insert fails, both are rolled back.

### The worker: `src/worker.js`

`createWorker({ db, now, webhookUrl, timeoutMs, leaseMs, maxAttempts, baseDelayMs, maxDelayMs, random })`
returns `{ runOnce }`. `runOnce()` claims at most one due row, delivers it, records the outcome
and resolves to something truthy; with nothing due it resolves to `null`.

- **Claim** with one statement, so two workers can never take the same row:
  `UPDATE outbox SET status = 'sending', attempts = attempts + 1, lease_until = :now + leaseMs ... WHERE id = (SELECT id FROM outbox WHERE ... ORDER BY id LIMIT 1) RETURNING ...`.
  A row is due when it is `pending` and its backoff is over, or when it is `sending` and its lease
  has run out (the worker that held it died).
- **Deliver**: `POST webhookUrl` with the payload as the JSON body and the row's key in an
  `Idempotency-Key` header, with a timeout: `signal: AbortSignal.timeout(timeoutMs)`.
- **Record**: a 2xx means `sent`. A 5xx, a 408, a 429, a timeout or a network error is
  transient: back to `pending`, due again after
  `min(maxDelayMs, baseDelayMs * 2^(attempts - 1)) * (0.5 + random() / 2)` on the injected clock
  (with `random() = 1` that is 1 s, 2 s, 4 s...). Any other 4xx will never work: `dead` at once.
  After `maxAttempts` transient failures the row is `dead` too.
- Use `now()` for every time; never `Date.now()` or real timers.

### `GET /jobs/stats`

`{ pending, sent, dead, oldestPendingAgeMs }`: `pending` counts rows not delivered yet
(`pending` or `sending`), and `oldestPendingAgeMs` is `now()` minus the creation time of the oldest
of them, or `null` when there are none. On a dashboard, the age is the number that tells you
customers are waiting; a count of 10 can be fine or a disaster.

`src/server.js` can start the worker when `SUPPLIER_WEBHOOK_URL` is set (the reference solution
runs `drain()` every second); the check does not look at that.

## Acceptance criteria

- [ ] Crossing the reorder point writes one outbox row with the payload, a key and status `pending`
- [ ] A rollback of either insert leaves neither the movement nor the alert behind
- [ ] `runOnce()` POSTs the payload with the row's `Idempotency-Key` and marks the row `sent`
- [ ] Two workers running at once never send one row twice (one atomic claim with a lease)
- [ ] A worker killed mid-job: after the lease runs out another worker sends the same key again, and the supplier accepts the alert once
- [ ] 5xx, 429 and timeouts back off exponentially, with jitter, on the injected clock
- [ ] A permanent 4xx is `dead` at once; transient failures are `dead` after `maxAttempts`
- [ ] `GET /jobs/stats` reports pending, sent, dead and the age of the oldest pending row

## If you are stuck

- Put the alert logic next to `insertMovement`: read the product total before the insert and
  after it, and compare both with the reorder point. Give the transfer legs a way to skip it.
- `randomUUID()` from `node:crypto` makes a key. Make it once, when the row is written.
- A row that `runOnce()` finished should only be updated by the worker that still holds it: keep a
  token from the claim and add `AND lease_token = ?` to the final `UPDATE`.
- The supplier deduplicates by `Idempotency-Key`. That is what makes "at least once" safe: the
  worker cannot know whether a timed-out POST arrived, so it sends the same key again.
- Lessons: [Retries with backoff and jitter](/lesson/background-jobs/retries-failures/backoff),
  [Dead-letter queues](/lesson/background-jobs/retries-failures/dead-letters),
  [Timeouts, retries and idempotency keys](/lesson/api-integrations/errors-retries/timeouts-retries),
  [Observing jobs](/lesson/background-jobs/outbox-observability/job-observability).
