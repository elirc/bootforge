# Wave 6 briefs (2026-10-16): system design for CRUD web apps

The COMMON section of `wave5-briefs.md` applies unchanged: same validator rules, same determinism, "relate to past teachings", file ownership, and no git. Read it first.

Courses 29 and 30 already cover generic system design: estimation, load balancers, replicas, sharding, queues, outbox, reliability, observability, and the classic case studies (URL shortener, rate limiter, feed, chat, file uploads, autocomplete, payments ledger). Do NOT repeat those topics. Reference them ("in System Design Fundamentals you built…") where you build on them.

The new courses focus on the systems problems a CRUD web app developer actually hits as an app grows from one Express+SQLite box to a multi-tenant product. Prefer real in-memory `node:sqlite` for data-layer exercises (see `content/src/30-system-design-case-studies/_cs.mjs` and `21-sql-advanced/_sql.mjs` for helpers), and plain JS simulations for everything else.

## C1: NEW course 31 `system-design-crud`, "System Design for CRUD Apps"
Aim for about 150 exercises in 6 modules with 2 lessons each, and 10–15 exercises per lesson. Mix per lesson: about 3–4 quiz, 1–2 output, 6–8 code, and 1 written design review (d2). Every d3 needs an alternate.
1. **Data modeling that scales:** soft deletes vs hard deletes (and unique constraints that ignore deleted rows: partial indexes), audit/history tables and who-changed-what, created/updated timestamps from an injected clock, UUID vs autoincrement vs sortable ids (ULID-like from injected clock+rng), JSON columns vs normalized tables.
2. **Multi-tenancy and authorization:** tenant_id scoping enforced in a repository layer (every query scoped, so tests catch a leak), shared-schema vs schema-per-tenant tradeoffs (quiz), RBAC and ownership policy functions (`can(user, action, resource)`), per-tenant quotas, the noisy-neighbor problem.
3. **Concurrency and integrity in CRUD:** check-then-insert races vs unique constraints (simulate interleavings deterministically), lost updates and version columns (build on 15's optimistic concurrency), transaction boundaries, SELECT…then UPDATE vs atomic `UPDATE … SET n = n - 1 WHERE n > 0`, double-submit protection.
4. **Schema evolution without downtime:** expand/contract migrations as ordered steps, batched backfills with a cursor and resumability, dual-write/dual-read phases, feature-flagged rollouts (deterministic percentage bucketing by hash), plus a validator for "is this migration plan safe to run while old code is live?"
5. **Lists, search and reporting:** keyset pagination on composite (created_at, id) keys in SQL, filtered counts and why COUNT(*) gets slow, denormalized counters kept in sync in a transaction, a tiny inverted index for search, and OLTP vs reporting queries (summary tables refreshed incrementally).
6. **Side effects and integrations:** cache invalidation on writes for resource and list keys (versioned/generation keys), read-your-writes after a write, webhook delivery (HMAC signatures via node:crypto, retries with backoff schedule, dedupe on the receiver), background jobs for exports/emails triggered from CRUD events, and the transactional outbox applied to a CRUD create (reference 29, don't re-teach).

Skills: the system-design vocabulary plus shared ids from the CONTENT_GUIDE vocabulary, e.g. `sql-transactions`, `schema-design`, `caching`, `idempotency`, `authorization`, `crud-validation`, `pagination` (only use ids that exist there).

## C2: NEW course 32 `system-design-crud-cases`, "CRUD System Design Case Studies"
Aim for about 150 exercises. There are 6 modules, each a realistic CRUD product built incrementally, with 2 lessons each. The order within each module is: requirements/estimate quizzes, then code building the core pieces (in real `node:sqlite` where it's data), then a d3 integration challenge (with an alternate), then a written design review (writtenEx, `project` or `pr-review` format, d2). Each module's first lesson opens with "What you already know", which names the earlier courses and exercises it builds on.
1. **E-commerce inventory and orders:** stock reservations, overselling prevention with atomic conditional updates, an order state machine (pending→paid→shipped/cancelled), and cart expiry with an injected clock.
2. **Booking and reservations (hotel rooms or appointment slots):** overlap detection in SQL, temporary holds that expire, double-booking races, and time zones (reference 22 dates-formatting).
3. **Multi-tenant project tracker (SaaS):** tenant-scoped schema, roles per workspace, activity feed from an audit table, invite flow tokens, and per-plan limits.
4. **Admin dashboard and reporting:** heavy aggregate queries vs incremental summary tables, CSV export as a background job with chunking, and slow-query detection from a log.
5. **Collaborative editing of records:** conflict detection with versions, field-level merge (3-way merge of JSON records), last-writer-wins vs merge tradeoffs, and edit history/undo.
6. **Webhooks and public API platform:** API keys (hash storage, prefix lookup), per-key rate limits (reuse the token bucket from 30, restated), webhook subscriptions with delivery log, retries and DLQ, and versioned payloads.

Skills: the system-design vocabulary plus relevant shared ids. Every d3 needs an alternate.
