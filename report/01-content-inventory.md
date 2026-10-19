# 01 — Content Inventory

What is actually in the app, course by course. Source: `content/build/*.json` (compiled from `content/src/NN-<id>.course.mjs` and the module files beside it). Counts were measured with a script on 2026-10-15. Courses 17–28 were still being edited by parallel agents at that time, so their counts may move slightly.

## The curriculum at a glance

### Core path (courses 1–16)

| # | Course | Lessons | Code | Quiz | Output | Written | Total | Theme |
|---|--------|---------|------|------|--------|---------|-------|-------|
| 1 | JavaScript Fundamentals | 12 | 118 | 18 | 13 | 0 | 149 | Variables, types, control flow, functions |
| 2 | Arrays & Objects | 13 | 157 | 18 | 15 | 0 | 190 | Collections and the data shaping CRUD runs on |
| 3 | Functions Deep Dive | 9 | 120 | 36 | 25 | 0 | 181 | Higher-order functions, closures, composition |
| 4 | Asynchronous JavaScript | 9 | 87 | 50 | 44 | 0 | 181 | Event loop, promises, async/await, combinators |
| 5 | Errors, Modules & Defensive Code | 9 | 115 | 44 | 20 | 0 | 179 | throw/try/catch, custom errors, modules, dates, regex |
| 6 | TypeScript Basics | 9 | 112 | 46 | 20 | 0 | 178 | Annotations, interfaces, unions, narrowing |
| 7 | TypeScript for Applications | 9 | 139 | 30 | 9 | 0 | 178 | Generics, discriminated unions, runtime validation, DTOs |
| 8 | Node.js Core | 9 | 132 | 36 | 10 | 0 | 178 | process/env, paths, buffers, events, crypto, streams |
| 9 | HTTP & REST | 9 | 108 | 59 | 11 | 0 | 178 | Methods, status codes, headers, URLs, REST design |
| 10 | Building APIs (Express Patterns) | 9 | 113 | 48 | 20 | 1 | 182 | Handlers, middleware, routing, a full /todos API |
| 11 | SQL & Data Modeling | 9 | 148 | 28 | 8 | 1 | 185 | Real SQLite: queries, joins, schema, constraints, safe SQL |
| 12 | React Fundamentals | 9 | 141 | 35 | 9 | 0 | 185 | Elements, pure components, lists/keys, minimal state |
| 13 | React State & Effects | 9 | 119 | 47 | 14 | 1 | 181 | useState semantics, immutable updates, reducers, effects |
| 14 | React with TypeScript | 9 | 128 | 38 | 11 | 0 | 177 | Typed props/events, generic components, typed forms |
| 15 | Full-Stack CRUD Patterns | 13 | 147 | 37 | 5 | 0 | 189 | Pagination, auth, caching, repositories, transactions, capstone |
| 16 | Engineering Practice | 6 | 18 | 6 | 0 | 19 | 43 | Debugging, test-writing, migrations, PR reviews, incidents, projects |
| | **Core subtotal** | **152** | **1,902** | **576** | **234** | **22** | **2,734** | |

### Electives (courses 17–28)

| # | Course | Lessons | Code | Quiz | Output | Written | Total | Theme |
|---|--------|---------|------|------|--------|---------|-------|-------|
| 17 | Regex & Text Processing | 15 | 80 | 28 | 15 | 0 | 123 | Patterns, groups, lookahead, parsing pipelines, text algorithms |
| 18 | Data Structures & Algorithms | 13 | 90 | 20 | 12 | 0 | 122 | Big-O, two pointers, sliding windows, maps/sets, stacks/queues, trees, binary search |
| 19 | Testing & Code Quality | 13 | 53 | 30 | 8 | 3 | 94 | Assertions, test-case design, graded test-writing, testable design |
| 20 | Web Security & Auth Fundamentals | 10 | 65 | 24 | 8 | 0 | 97 | Allowlists, escaping, hashing/HMAC, tokens, sessions, authorization, classic attacks |
| 21 | Advanced SQL & Data Modeling | 12 | 113 | 33 | 0 | 0 | 146 | Multi-table joins, conditional aggregation, CTEs, window functions, upserts |
| 22 | Dates, Time & Formatting | 10 | 94 | 10 | 10 | 0 | 114 | UTC epoch math, durations, strict parsing, formatting, calendar logic |
| 23 | Iterators, Generators & Functional Patterns | 13 | 90 | 21 | 15 | 0 | 126 | Currying, point-free pipelines, iterators, generators, FP utilities |
| 24 | API Design & Data Contracts | 13 | 98 | 29 | 13 | 0 | 140 | Resource modeling, pagination, validation/DTOs, error contracts, versioning, idempotency, rate limits |
| 25 | Performance & Caching | 10 | 87 | 21 | 20 | 0 | 128 | Hidden O(n²), N+1 batching, memoization, LRU/TTL/SWR caches, HTTP caching |
| 26 | Design Patterns for Web Apps | 11 | 85 | 26 | 16 | 1 | 128 | Factories/DI, adapters, decorators, strategy/observer/state, repositories |
| 27 | Events, Queues & Real-Time Apps | 10 | 87 | 21 | 13 | 0 | 121 | Emitters, pub/sub, message protocols, reconnects, job queues, SSE |
| 28 | Semantic HTML, Forms & Accessibility | 10 | 77 | 31 | 10 | 0 | 118 | Landmarks, escaping, accessible forms, ARIA/keyboard, audits and contrast math |
| | **Elective subtotal** | **140** | **1,019** | **294** | **140** | **4** | **1,457** | |
| | **Total** | **292** | **2,921** | **870** | **374** | **26** | **4,191** | |

## Module/lesson structure

Courses 1, 2 and 15 have three modules; course 16 has one; courses 3–14 have two. The electives have five or six modules of two or three lessons each. Courses 2–15 open with a seven- or eight-exercise **warmup bridge** lesson that re-tests the prior skills the course builds on.

- **01 js-fundamentals**: Values & Variables · Control Flow · Functions (declarations, defaults/rest, arrows, scope & closures)
- **02 arrays-objects**: Arrays · Objects · **Data Shaping** (indexing by id, grouping, reshaping records, *Update Without Mutating*, safe access and nested updates)
- **03 functions-deep**: Higher-Order Functions (functions as values, callbacks, closures, factories) · Applied Patterns (pure functions, recursion, pipe/compose, `this`)
- **04 async-js**: Foundations (event loop, callbacks to promises, chaining, async/await) · Patterns (parallel vs sequential, error handling, combinators, utilities)
- **05 errors-modules**: Errors & Defensive Code · Modules, Closures, Dates & Regex
- **06 ts-basics**: Type Annotations · Unions & Narrowing
- **07 ts-apps**: Generics · Modeling Data (discriminated unions, state machines, runtime validation, DTO mapping)
- **08 node-core**: The Runtime (process/env, paths & URLs, buffers, EventEmitter) · Node Patterns (hashing & IDs, config, streams, scheduling)
- **09 http-rest**: Speaking HTTP (anatomy, method safety & idempotency, status codes, headers) · REST & URLs (query strings, resource URLs, envelopes, body validation)
- **10 express-api**: Handlers (fake `res`, params & query, CRUD over a store, error responses) · Middleware & Routing (chains, auth middleware, routing, a /todos API). Includes a written PR-review checkpoint.
- **11 sql-data**: Queries (SELECT through JOIN) · Mutations & Modeling (INSERT/UPDATE/DELETE, CREATE TABLE, constraints, safe SQL). Includes a written schema-review checkpoint.
- **12 react-fundamentals**: Components · Lists & State Concepts
- **13 react-state**: State Mechanics (useState, the Immutable Update Catalog, reducers, derived state) · Effects & Data. Includes a written component-review checkpoint.
- **14 react-ts**: Typed Components · Typed Logic (hook logic, discriminated-union reducers, DTOs/`Page<T>`, typed forms)
- **15 fullstack-crud**: API Patterns (pagination, filtering, bearer tokens, ETags/idempotency) · Data Layer (repositories, SQL, transactions, migrations) · Integration (validation, services/DI, optimistic UI, **capstone**)
- **16 engineering-practice**: one module of six workflow lessons with six to eight scenarios each: debugging tickets, test-writing, recoverable migrations, written PR reviews, written incident investigations, and evidence-based project milestones. Scenarios are chained by `reviewOf`.
- **17 regex-text**: Regex Basics · Groups & Captures · Strings Meet Regex · Practical Parsing · Text Algorithms
- **18 algorithms**: Complexity & Search · Arrays & Two Pointers · Maps, Sets & Hashing · Stacks & Queues · Recursion & Trees · Sorting & Searching
- **19 testing-quality**: Assertion Fundamentals · Designing Test Cases · Test-Writing Drills (graded against correct and faulty implementations) · Testable Design · Quality Judgment (includes written test-suite reviews)
- **20 security-auth**: Input Validation & Sanitization · Hashing & Crypto · Tokens & Sessions · Authorization · Classic Vulnerabilities (SQL injection, CSRF, open redirects, brute force)
- **21 sql-advanced**: Joins Mastery · Aggregation · Subqueries & CTEs · Window Functions · Schema Design & Integrity · Transactions, Upserts & Migrations (real SQLite throughout)
- **22 dates-formatting**: Timestamps & ISO-8601 · UTC Date Math · Durations & Humanization · Formatting & Parsing · Calendar Logic
- **23 functional-patterns**: Currying · Composition & Point-Free · Iterators & Iterables · Generators & Lazy Sequences · Practical FP Utilities
- **24 api-design**: Modeling Resources · Pagination, Filtering & Sorting · Validation & Data Contracts · Error Contracts & Status Codes · Evolution & Robustness (versioning, idempotency/ETags, rate limiting)
- **25 performance-caching**: Measuring Cost · Memoization · Caches · Rate Control · HTTP Caching
- **26 design-patterns**: Creational & Wiring · Structural · Behavioral · Data Access · Refactoring Toward Patterns
- **27 realtime-events**: Event Emitters · Pub/Sub & Message Protocols · Real-Time Client Logic · Job Queues · SSE, Polling & Fan-Out (deterministic simulations, no real sockets)
- **28 web-a11y-html**: Semantic Structure · Escaping & Safe Rendering · Accessible Forms · ARIA & Keyboard · Auditing & Reports (plain HTML strings and element trees)

## Exercise anatomy and quality

A typical lesson has one or two warmups (quiz or output prediction), then a run of difficulty-2 code drills, then one difficulty-3 challenge that combines the lesson's ideas. The content guide (`content/CONTENT_GUIDE.md`) mandates this shape, and the validator enforces most rules.

- **Lesson explanations are teaching material**, with worked examples walked line by line and "common mistakes" notes.
- **Tests enforce the discipline, not just the output.** Immutability drills assert the input was not mutated and that a new object was returned.
- **Hints are progressive** (nudge, approach, near-spoiler): 4,831 hints across 4,191 exercises, about 1.2 per exercise. Every exercise also has a post-solve explanation.
- **Honesty about simulation.** React drills use plain element trees and reducers; Express drills use fake request/response recorders; real-time drills use injected clocks and schedulers. SQL runs against **real SQLite** (`node:sqlite`, in memory). Output predictions are captured by executing the snippet at build time.
- **Verification**: `node tools/validate.mjs --course <id>` runs every reference solution against its tests and requires every code starter to fail them.
- **Engineering formats**: 32 test-writing exercises (courses 2–5, 16, 19, 26, 28), 14 PR reviews, 8 debugging tickets, 7 incidents, 6 schema migrations and 5 projects.

## Metrics worth knowing

| Metric | Value | Note |
|---|---|---|
| Difficulty 1 / 2 / 3 | 1,150 / 2,719 / 322 | d3 challenges are about 8% of exercises |
| XP per solve | 10 / 20 / 35 (quiz 5/15/30) | Cleared reviews add +5 review XP |
| `reviewOf` alternates | 339 | Every d3 challenge in every course has exactly one designated alternate |
| Distinct skill ids | 198 | Module fallbacks (`course/module`), course-specific ids, and shared concept ids |
| Cross-course skills | 41 | 63% of exercises carry at least one |
| Most shared concepts | `crud-validation` 25 courses · `data-transformation` 24 · `immutability` 22 · `closures` 20 · `higher-order-functions` 16 · `error-handling` 15 · `pagination` 15 · `reducers` 14 | |
| Written exercises | 26 | 19 in course 16; checkpoints in 10, 11, 13; reviews in 19 and 26 |

## Remaining scope boundaries

- **HTML and accessibility** are covered only by elective 28, on HTML strings and element trees. There is no CSS or live-DOM content.
- **No git, deployment or tooling content** beyond the self-reported project milestones in course 16.
- **Output prediction is thin** in sql-data (8), fullstack-crud (5) and sql-advanced (0), where "what does this query return" probes would be cheap to add.
