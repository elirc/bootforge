## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- Why a webhook signature is checked over the raw body bytes, with a constant-time compare, before
  the JSON is parsed or used ([Verifying webhook signatures](/lesson/api-integrations/webhooks/signatures))
- Why a receiver rejects old timestamps, deduplicates event ids, and answers 2xx before it does the
  work ([Replay protection and safe processing](/lesson/api-integrations/webhooks/replay-processing))
- What makes a handler safe to run twice for the same event ([Idempotent handlers](/lesson/background-jobs/retries-failures/idempotent-handlers))

## Goal

Your supplier now calls you back: when a purchase order changes status, and when its goods arrive
at a warehouse. Anyone on the internet can POST to a public URL, so you accept only deliveries the
supplier signed. Suppliers also retry, redeliver, and send events out of order, so the receiver has
to be idempotent and order-aware, and it must answer fast.

## What to build

`createApp({ db, now, webhookSecret })`: the secret defaults to `process.env.SUPPLIER_WEBHOOK_SECRET`.

### `POST /webhooks/supplier`

Every delivery carries `Supplier-Signature: t=<unix seconds>,v1=<hex>`, where `v1` is
HMAC-SHA256 with the secret over the string `<t>.<raw body>`.

1. **Verify first.** Compute the HMAC over the body bytes exactly as they arrived and compare with
   `crypto.timingSafeEqual` (check that the lengths match first: it throws otherwise). A missing,
   malformed or wrong signature is `401 bad_signature`. `express.json()` consumes the body, so give
   this route `express.raw({ type: () => true })` and register it **before** `app.use(express.json())`.
2. **Reject stale deliveries.** If `t` is more than 5 minutes before or after `now()` (the injected
   clock), answer `401 stale_signature`. A captured delivery cannot be replayed later.
3. **Store, then answer.** Parse the JSON (`{ id, type, data }`; a missing `id` or `type` is a 400)
   and insert it into `webhook_inbox` keyed by the event `id`. A new event is answered `202`; an id
   you already have is answered `200` and stored nothing new. Answer before you process.
4. **Process after the answer** (for example in `setImmediate`): export
   `processInbox({ db, now })` from `src/webhooks.js`. It applies every stored event whose
   `processed_at` is still `NULL`, oldest first, each in its own transaction, and sets
   `processed_at`. An event that fails stays unprocessed and is tried again on the next run.

`webhook_inbox` needs at least `event_id` (primary key), `payload` and `processed_at`.

### The two event types

| `type` | `data` | Effect |
|---|---|---|
| `purchase_order.updated` | `{ po, status, sequence }` | store the status of `po`, but only when `sequence` is higher than the stored one |
| `purchase_order.received` | `{ po, sku, location, qty }` | a `receive` movement of `qty` with ref `po:<po>` |

Other types are stored and marked processed without an effect. `GET /purchase-orders/:po`
answers `{ po, status, sequence }`, or 404.

## Acceptance criteria

- [ ] A correctly signed event is answered 202 and then applied
- [ ] A tampered body, a wrong secret, or a missing or malformed signature is a 401 and stores nothing
- [ ] A timestamp more than 5 minutes from `now()` is a 401
- [ ] A replayed delivery and a redelivered event id are answered 200 and applied once
- [ ] Events that arrive out of order never undo newer purchase-order state
- [ ] The 2xx does not wait for processing; a failed event stays in the inbox and `processInbox` applies it later
- [ ] The signature is compared with `timingSafeEqual`

## If you are stuck

- ``createHmac('sha256', secret).update(`${t}.`).update(rawBuffer).digest()`` gives a Buffer;
  `Buffer.from(v1, 'hex')` turns the header into one.
- The check sends bodies with extra spaces on purpose. If your verification only passes for
  `JSON.stringify` output, you are signing the wrong bytes.
- `INSERT ... ON CONFLICT (event_id) DO NOTHING` and the statement's `changes` tell you whether the
  event is new.
- `INSERT ... ON CONFLICT (po) DO UPDATE SET ... WHERE excluded.sequence > purchase_orders.sequence`
  keeps the newest state in one statement.
- Lessons: [Verifying webhook signatures](/lesson/api-integrations/webhooks/signatures),
  [Replay protection](/lesson/api-integrations/webhooks/replay-processing),
  [Webhooks, jobs and the outbox](/lesson/system-design-crud/side-effects/webhooks-jobs),
  [HOTP and TOTP](/lesson/auth-flows/mfa-totp/hotp-totp) (the same HMAC, with a time window).
