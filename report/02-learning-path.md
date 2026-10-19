# 02 — Learning Path: What to Learn First, What Can Wait

The course `order` field (1–16) encodes a sound dependency order for the core path. Courses 17–28 are electives that branch off it. This document explains why the core order works, where it can flex, where each elective fits, and how to pace the whole thing.

## The dependency graph (core path)

```
1 js-fundamentals
        │
2 arrays-objects  ◄─── "Data Shaping" module is the explicit React prerequisite
        │
3 functions-deep  ◄─── closures/callbacks power Express middleware AND React hooks
        │
4 async-js        ◄─── required before anything that talks to a server
        │
5 errors-modules
        │
6 ts-basics ──► 7 ts-apps
        │             │
   ┌────┴─────────────┴────┐
   ▼                       ▼
BACKEND branch         FRONTEND branch
8 node-core            12 react-fundamentals
9 http-rest            13 react-state
10 express-api         14 react-ts (needs 7)
11 sql-data                │
   └───────────┬───────────┘
               ▼
       15 fullstack-crud  (needs both branches)
               ▼
       16 engineering-practice (better: interleave from course 10 on, see below)
```

Courses 2–15 each open with a **warmup bridge** lesson that re-tests the specific earlier skills the course builds on. If a bridge feels hard, revisit the course it draws from before going on.

## Phase 1 — JavaScript core (courses 1–5): strict order

1. **js-fundamentals** is the only optional course, and only if you already write JS daily. If the d3 challenges at the end of each lesson are easy, move on.
2. **arrays-objects** matters most for CRUD work. Its Data Shaping module (indexing by id, grouping, reshaping records, *Update Without Mutating*) is what every later handler, SQL mapper and React reducer does. Do not rush it.
3. **functions-deep** (closures, callbacks, factories, composition) is the prerequisite for both branches: middleware chains are higher-order functions and hooks are closures.
4. **async-js**: promises and async/await must be automatic before HTTP (9), Express (10) or React data fetching (13).
5. **errors-modules**: throw-vs-result objects and fail-fast guards are the error-handling vocabulary courses 10 and 15 assume.

Courses 2–5 also contain the first **test-writing drills**, where you write a test function that must pass correct implementations and catch faulty ones.

## Phase 2 — TypeScript (courses 6–7)

Take **ts-basics** right after the JS core while the JS is fresh. **ts-apps** (generics, discriminated unions, runtime validation, DTO mapping) can follow immediately or wait until just before **react-ts (14)**, which consumes most of it.

## Phase 3 — Two branches that can interleave

After TypeScript, the backend branch (8→9→10→11) and the frontend branch (12→13→14) are independent. Within each branch the order is strict.

- **Backend first (the default order).** Best if you want the whole request lifecycle before touching UI.
- **Frontend first (12–13, then 8–11, then 14).** Best if visible results keep you motivated. react-ts (14) wants ts-apps (7) fresh.
- **Interleaved (recommended for retention).** Alternate courses, e.g. node-core, react-fundamentals, http-rest, react-state, express-api, sql-data, react-ts. The branches reinforce each other: HTTP semantics (9) explain React's fetch lessons (13), and immutable updates (13) are the same discipline as pure handlers (10).

Courses 10, 11 and 13 each end with a **written checkpoint** (review a handler diff, a schema change, a component refactor), assessed against a rubric.

## Phase 4 — Capstone and practice (courses 15–16)

- **fullstack-crud (15)** requires both branches and will surface forgotten material. Treat failures as review triggers.
- **engineering-practice (16)** is listed last but works best interleaved once each lesson's prerequisites are met. Each lesson now has six to eight scenarios, so it can be spread across weeks:

  | Course 16 lesson | Take it after |
  |---|---|
  | Debugging tickets | 10 (express-api) |
  | Write tests that detect meaningful defects | 10 (or 19 if you take it) |
  | PR reviews | 10–11 |
  | Migrations: recoverable failures | 11 + 15's data-layer module |
  | Incident investigations | 15 |
  | Project milestones | after 15, as the finish line |

## Electives (courses 17–28)

Nothing in the core path requires an elective. Each one deepens a skill the core path introduces, so it is most useful taken soon after that skill, while the related core material is still fresh enough to build on and old enough to benefit from retrieval. The table gives the minimum prerequisites and the best point to interleave.

| # | Elective | Prerequisites | When to interleave |
|---|---|---|---|
| 17 | Regex & Text Processing | 1–2; the regex lesson in 5 | Right after 5, extending its regex lesson. Useful before 9–10, where query strings and request parsing appear. |
| 18 | Data Structures & Algorithms | 1–3 (array methods, comparators, closures, recursion) | One lesson between core courses as short, self-contained review material, or as a block after 15 for interview prep. Its recursion and comparator lessons reinforce 3. |
| 19 | Testing & Code Quality | 1–5 (assertions, errors, async rejections) | After 5, before the backend branch. It builds on the test-writing drills in 2–5 and prepares for course 16's test-writing lesson. |
| 20 | Web Security & Auth Fundamentals | 8 (crypto, buffers), 9 (headers), 10 (middleware), 11 (parameterized SQL) | After 11 and before 15, whose bearer-token and password-hash lesson it deepens. |
| 21 | Advanced SQL & Data Modeling | 11 | Directly after 11, or between 15's data-layer and integration modules. Its transactions and upserts lessons support course 16's migration scenarios. |
| 22 | Dates, Time & Formatting | 1–2; the dates lesson in 5 | Any time after 5. A good light course to interleave during the TypeScript phase. Its timestamp skills reappear in TTL caches (15, 25). |
| 23 | Iterators, Generators & Functional Patterns | 3 (closures, higher-order functions); 4 for the debounce/throttle lessons | After 7, or alongside the React branch: its immutable deep updates and state-machine utilities mirror 13's reducers. |
| 24 | API Design & Data Contracts | 9 (status codes, methods), 10 (handlers, the fake `res` recorder); 7 helps for validation and DTOs | After 10, before 15. It previews 15's pagination, idempotency and ETag lessons. It also works after 15, as a second pass on the same skills. |
| 25 | Performance & Caching | 3 (memoization), 4 (async), 9 (HTTP caching headers); 18 helps for Big-O | After 15, whose caching lesson it extends. Its N+1 batching lesson pairs well with 21. |
| 26 | Design Patterns for Web Apps | 3, 10, 11 (its repositories run on real SQLite) | Alongside 15's data-layer and services lessons, which use the repository and dependency-injection patterns it names. |
| 27 | Events, Queues & Real-Time Apps | 4 (async), 8 (EventEmitter), 9 (HTTP, for SSE) | After 10. Its job-queue idempotency lessons connect to 24 and 15. |
| 28 | Semantic HTML, Forms & Accessibility | 1–2 (strings, arrays); 12 helps for element trees | Alongside the React branch (12–14). Its escaping lessons pair with 20. |

Rules of thumb:

- **Take at most one elective at a time**, interleaved with core courses at roughly one elective lesson per two or three core lessons.
- **Backend-leaning electives** (20, 21, 24, 26, 27) fit between 10–11 and 15. **General-skill electives** (17, 18, 19, 22, 23) fit anywhere after their prerequisites. **Late electives** (25) come after 15.
- Because concept skills are shared across courses, an elective you take also feeds the review scheduler. A miss in 24's pagination lesson can schedule a review from 15. Concept reviews only draw from the same or earlier courses, so an elective never pushes you into material you have not reached.

## What to prioritize if time is short

**Load-bearing lessons**, the ones most other content depends on:

1. *Update Without Mutating* (arrays-objects) and *The Immutable Update Catalog* (react-state): the same discipline taught twice; `immutability` is shared by 22 courses.
2. *Closures* and *Function Factories* (functions-deep): middleware, hooks and the repository pattern all apply them.
3. *Promise Chaining* and *Async Error Handling* (async-js).
4. *Discriminated Unions* (ts-apps) and *Discriminated-Union Reducers* (react-ts).
5. *The Middleware Chain* (express-api) and *INNER/LEFT JOIN* (sql-data).
6. *Status Codes* and *Method Safety & Idempotency* (http-rest): ideal spaced-repetition material.

**Safe to defer or skim** if experienced: the js-fundamentals values module, the dates/regex lessons in errors-modules (17 and 22 cover them properly), and node-core buffers/streams (needed mainly for 15's caching and ETag work).

## Pacing estimates

Most exercises take about 2–4 minutes; challenges and written exercises take longer.

| Scope | Exercises | Rough volume |
|---|---|---|
| Core path (1–16) | 2,734 | 90–180 hours |
| All electives (17–28) | 1,457 | 50–100 hours |
| Everything | 4,191 | 140–280 hours |

| Cadence | Daily effort | Core path | Core + all electives |
|---|---|---|---|
| 1 lesson/day | ~45–75 min | ~5 months | ~9.5 months |
| 2 lessons/day | ~1.5–2.5 h | ~11 weeks | ~21 weeks |

The streak XP system and the review scheduler both reward steady daily work over bingeing, because reviews need day-scale gaps. One lesson per day plus that day's due reviews (or the daily review session) is the retention-friendly setting.
