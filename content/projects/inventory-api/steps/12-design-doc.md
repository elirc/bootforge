## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- The parts of a decision record: context, decision, alternatives, consequences ([Architecture Decision Records](/lesson/architecture-decisions/adrs/writing-adrs))
- The shape of a project story: context, constraints, decision, alternatives, outcome with numbers ([Structuring an architecture story](/lesson/design-leveling/project-deep-dive/project-story))
- How to state a trade-off: A against B, the cost of each, what decides it here, what would change your mind ([Presenting alternatives and design docs](/lesson/design-leveling/tech-leadership/design-docs-out-loud))

## Goal

Write the one-page design document a reviewer (or an interviewer asking "tell me about something you
built") needs: what the service does, the decisions that shape it, and what they cost. Then replace
the placeholder README.

## What to build

### DESIGN.md (300 to 900 words is about right; the check allows 250 to 1000)

Five `##` sections:

1. **Context**: who uses the service and how much load to expect.
2. **Data model**: the tables, and why on-hand is derived from an append-only ledger.
3. **Invariants**: at least three rules, one per bullet, that must always hold. Include that on-hand
   never goes below zero and how reservations relate to available stock.
4. **Concurrency**: which operations run in `BEGIN IMMEDIATE` transactions and why; how expiry uses
   the injected clock; what lock ordering would mean in Postgres; how the outbox worker claims a row
   with a lease, and why delivery is at least once.
5. **Trade-offs**: at least two bullets, each naming the option you did not take and what your
   choice costs (for example: derived on-hand instead of a stored counter; lazy expiry rather than a
   sweeper; cursors over OFFSET; partial import over all-or-nothing; an outbox instead of calling the
   supplier inside the request).

Somewhere in the document, also explain the CSV import's idempotency key, the cursors, the index
behind the low-stock report and how `EXPLAIN QUERY PLAN` showed it is used, the outbox and the
idempotency key the supplier deduplicates alerts by, the worker's lease, and how supplier webhooks are
verified (the HMAC signature).

### README.md

How to run it (`npm start`, `npm test`, `PORT`, `DATABASE_FILE`), a link to `DESIGN.md`, and every
endpoint as `METHOD /path`: `GET /health`, `POST /products`, `GET /products`, `GET /products/:sku`,
`POST /locations`, `GET /locations`, `POST /movements`, `GET /movements`, `GET /stock/:sku`,
`POST /reservations`, `GET /reservations/:id`, `POST /reservations/:id/fulfil`,
`DELETE /reservations/:id`, `POST /transfers`, `POST /imports/products`, `GET /reports/low-stock`,
`GET /jobs/stats`, `POST /webhooks/supplier`, `GET /purchase-orders/:po`. Document
`SUPPLIER_WEBHOOK_URL` and `SUPPLIER_WEBHOOK_SECRET` too.

## Acceptance criteria

- [ ] `DESIGN.md` exists and is one page (250 to 1000 words)
- [ ] It has Context, Data model, Invariants, Concurrency and Trade-offs sections with real content
- [ ] Invariants are bullets and cover on-hand and reservations
- [ ] It explains the append-only ledger, expiry, the idempotency keys, cursors, the index and `EXPLAIN`,
  the outbox and its lease, and the webhook signature
- [ ] Trade-offs are bullets that name the alternative not taken
- [ ] `README.md` covers setup, links `DESIGN.md` and lists all nineteen endpoints

When this passes, the project is complete.

## If you are stuck

- Write for a colleague who has not seen the code: decisions and reasons, not a tour of the files.
- A trade-off has two sides: "X instead of Y: we gain A, we pay B".
- Lessons: [Writing ADRs](/lesson/architecture-decisions/adrs/writing-adrs),
  [Choosing status codes](/lesson/api-design/error-contracts/choosing-status-codes),
  [Structuring an architecture story](/lesson/design-leveling/project-deep-dive/project-story).
