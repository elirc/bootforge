# Wave 5 briefs (2026-10-15): system design, toward 5,000 exercises

The starting total is 4,191. The goal is 5,000+: about 300 from two new system-design courses and about 560 from 28 "Systems view" lessons.

## COMMON

BootForge is at `C:\Users\Owner\Desktop\opusboot2` (Windows; the Bash tool is Git Bash, and PowerShell is also available). Courses are specs in `content/src/NN-<id>.course.mjs` plus module files in `content/src/NN-<id>/`. Compile with `node tools/generate.mjs --course <id>` and verify with `node tools/validate.mjs --course <id>`.

The validator:
- runs every solution;
- requires EVERY code starter to fail its tests;
- requires EVERY difficulty-3 exercise to have exactly one designated alternate: another exercise in the same course whose `reviewOf` is the challenge's full id `<courseId>/<moduleId>/<lessonId>/<slug>`. New alternates are best at difficulty 2, so they don't need their own.

Before starting:
- Read `content/CONTENT_GUIDE.md` fully, including the hard rules and the "Concept skills" vocabulary at the end, which now includes the system-design concepts: `system-design`, `capacity-estimation`, `scalability`, `partitioning`, `consistency`, `reliability`, `observability`, `rate-limiting`.
- Read `content/src/_lib.mjs`.
- Look at how the course(s) you touch are structured. Some use local helpers (`_meta.mjs`/`_tags.mjs` tables, `_sql.mjs`, `_react.mjs`, `_suite.mjs`); reuse them where sensible.

Rules:
- Other agents edit other courses in parallel. Only edit your own course files and always pass `--course <id>`.
- Do not edit `tools/`, `server/`, `client/`, `tests/`, `shared/`, `_lib.mjs`, or `CONTENT_GUIDE.md`. No git.
- Keep your helper scripts in your own scratchpad subfolder; the scratchpad is shared.
- Everything must be deterministic: no network, fs, real timers, `Date.now` or `Math.random`. Inject clocks and random sources. Real in-memory `node:sqlite` is allowed. In AUTO output snippets, call `process.removeAllListeners('warning')` before `await import('node:sqlite')`.
- Systems are SIMULATED in plain JS (load balancers, caches, queues, replicas, shards as objects and functions). Label simulations honestly in lesson text.
- Judgment material goes in quizzes and `writtenEx` design reviews. A written exercise needs a concrete scenario, 4–6 rubric items and a model answer over 100 characters. `writtenEx` defaults to difficulty 3, so set `difficulty: 2` unless you also give it an alternate.
- Every lesson: at least 150 words of explanation, a worked example, and common mistakes.
- Every exercise: an explanation, 1–3 hints, and skills (0–2 vocabulary concept ids, plus course-specific ids if useful).
- **Relate to past teachings.** System-design material must explicitly connect to earlier exercises in lesson text and prompts. For example: "In Performance & Caching you built an LRU; here it becomes a cache tier in front of a database"; "the idempotency keys from API Design make this payment retry safe"; "the reducer pattern from React State is how this replica applies a change log". Name the course and concept being reused. Where a past exercise's function is reused, restate its contract in the prompt; snippets cannot import other courses.
- Loop generate and validate until both exit 0. Report: exercises added, lessons added, d3 count and alternates, tags, files, and problems.

## S1 — NEW course 29 `system-design-fundamentals`, "System Design Fundamentals"
Aim for about 150 exercises in 5–6 modules, 8–20 per lesson. Model it on recent courses (`content/src/25-performance-caching*`, `27-realtime-events*`). Modules:
1. Requirements and estimation: functional vs non-functional requirements, back-of-envelope functions (QPS from DAU, storage growth, bandwidth, fan-out cost), latency numbers quizzes, read/write ratios.
2. Scaling reads: load-balancer strategies (round robin, least connections, weighted, sticky sessions) as pure functions, stateless services, read replicas with replication lag and read-your-writes routing, cache tiers (reusing LRU/TTL ideas from course 25), CDN cache keys.
3. Scaling writes and data: partitioning (hash and range), consistent hashing with virtual nodes, hot keys, secondary indexes on shards, choosing SQL vs key-value (quizzes), denormalization tradeoffs (link to courses 11 and 21).
4. Async and queues: work queues and back-pressure (link to course 27), the outbox pattern, at-least-once delivery with idempotent consumers, fan-out on write vs read.
5. Reliability: timeouts, retries with backoff and jitter, circuit breakers, bulkheads, graceful degradation, SLO/SLI/error-budget math, availability composition (serial vs parallel).
6. Observability: structured logs, metrics aggregation, percentile computation (p50/p95/p99), trace spans as trees (critical path), alert rules.

Skills: the system-design vocabulary plus `caching`, `idempotency`, `event-driven`, `sql-transactions`. Every d3 gets an alternate.

## S2 — NEW course 30 `system-design-case-studies`, "System Design Case Studies"
Aim for about 150 exercises. Each module is one classic system, built incrementally:
1. Quizzes on requirements and estimates.
2. Small code exercises building the core components as simulations.
3. A d3 challenge integrating them.
4. A written design review (`writtenEx` pr-review or project).

Case studies (6–7 modules):
1. URL shortener: base62 ids, collision handling, redirect cache, analytics counters.
2. Rate-limiter service: token bucket and sliding window per key, distributed counters across nodes, fail-open vs fail-closed.
3. News feed: fan-out on write vs read, a hybrid for celebrity accounts, merging k sorted timelines, cursor pagination (link to courses 15 and 24).
4. Chat and notifications: message ordering with sequence numbers, presence, delivery receipts, offline queues (link to course 27).
5. File uploads and storage metadata: chunked upload state machine, dedupe by content hash (link to course 20 hashing), metadata DB schema.
6. Search autocomplete: a trie with top-k, prefix caching, ranking updates.
7. Payments ledger: double-entry ledger in real `node:sqlite`, idempotency keys (link to 24), reconciliation, an outbox.

Each module's lesson text should open with "What you already know", listing the earlier courses and exercises it builds on. Skills: system-design vocabulary plus relevant shared ids. Every d3 gets an alternate.

## A–G — "Systems view" lessons in existing courses
For EACH assigned course, add ONE new final lesson to the course's LAST module:
- id `systems-view`, titled "Systems view: <course topic> at scale".
- 18–20 exercises: about 4 quiz, 2–3 output, about 10–12 code, 1 written design review (difficulty 2), and 1 d3 challenge with a d2 alternate in the same lesson.
- The lesson explains how this course's core skills show up in real system design, using that course's own techniques. Exercises use the course's language and level; early courses get gentle, concrete systems examples.
- Tag with `system-design` plus one more relevant vocabulary concept where it genuinely fits.

Idea seeds per course (adapt freely):
- **01 js-fundamentals:** config parsing and validation for a service, feature flags, simple request-log summaries.
- **02 arrays-objects:** denormalizing records, building indexes like a database does, merging paginated results.
- **03 functions-deep:** middleware pipelines, retry wrappers, memoizing service calls.
- **04 async-js:** timeouts, concurrency limits, `Promise.allSettled` fan-out to replicas, hedged requests.
- **05 errors-modules:** error budgets, error classification for retries, module boundaries as service boundaries.
- **06 ts-basics:** typed service contracts, discriminated health states.
- **07 ts-apps:** typed message envelopes, versioned DTOs between services.
- **08 node-core:** event loop and throughput, backpressure in streams, worker pools (simulated).
- **09 http-rest:** cache headers at CDNs, idempotent retries through proxies, API gateways.
- **10 express-api:** stateless handlers behind a load balancer, rate-limit middleware, health checks.
- **11 sql-data:** indexes and query plans, read replicas, schema choices for scale.
- **12 react-fundamentals:** rendering lists from paginated APIs, client-side caching layers (pure logic).
- **13 react-state:** optimistic updates and server reconciliation, stale-while-revalidate client cache.
- **14 react-ts:** typed API clients, discriminated loading states over flaky networks.
- **15 fullstack-crud:** end-to-end request path, caching layers, transactions vs queues.
- **16 engineering-practice:** design docs, incident postmortems with SLO math, capacity reviews (more written and code mixed).
- **17 regex-text:** log parsing at scale, routing by URL patterns.
- **18 algorithms:** consistent hashing, top-k with heaps, bloom-filter logic, merge-k-sorted.
- **19 testing-quality:** load and contract testing logic, testing retry and timeouts with fake clocks.
- **20 security-auth:** token validation at gateways, secrets rotation, multi-tenant isolation.
- **21 sql-advanced:** partitioned tables, materialized aggregates, window queries for dashboards.
- **22 dates-formatting:** time zones across regions, clock skew, TTL expiry, time-bucketed metrics.
- **23 functional-patterns:** stream processing pipelines, pure event handlers, generators for paging.
- **24 api-design:** API gateways, versioning across services, pagination at scale.
- **25 performance-caching:** multi-tier caches, cache stampede protection, CDN design.
- **26 design-patterns:** patterns at service level (adapter for third-party APIs, saga/strategy, repository behind a cache).
- **27 realtime-events:** pub/sub brokers, partitions and consumer groups, exactly-once myths.
- **28 web-a11y-html:** server-rendered HTML caching, progressive enhancement under failure, audit pipelines at scale.

Assignments:
- **A:** 01 js-fundamentals, 02 arrays-objects, 03 functions-deep, 04 async-js
- **B:** 05 errors-modules, 06 ts-basics, 07 ts-apps, 08 node-core
- **C:** 09 http-rest, 10 express-api, 11 sql-data, 12 react-fundamentals
- **D:** 13 react-state, 14 react-ts, 15 fullstack-crud, 16 engineering-practice. For 16, keep `tests/content-schema.test.mjs` "engineering practice" passing: don't add format exercises before existing ones; append in the new lesson only.
- **E:** 17 regex-text, 18 algorithms, 19 testing-quality, 20 security-auth
- **F:** 21 sql-advanced, 22 dates-formatting, 23 functional-patterns, 24 api-design
- **G:** 25 performance-caching, 26 design-patterns, 27 realtime-events, 28 web-a11y-html
