# Wave 3 content briefs (2026-10-15)

Each content agent gets the COMMON section plus ONE task section.

## COMMON (applies to every task)

BootForge is a local boot.dev-style learning platform at `C:\Users\Owner\Desktop\opusboot2` (Windows; the Bash tool is Git Bash, and PowerShell is also available). Courses are specs in `content/src/NN-<id>.course.mjs`, plus module files in `content/src/NN-<id>/`. `tools/generate.mjs` compiles them and `tools/validate.mjs` machine-verifies them.

- FIRST read `content/CONTENT_GUIDE.md` fully: the hard rules, "Engineering workflows and written responses", and the "Concept skills" section at the end (shared vocabulary and `reviewOf` rules). Read `content/src/_lib.mjs`.
- Other agents are editing OTHER courses in parallel. Only create or edit files for YOUR course(s).
- ALWAYS pass `--course <id>` to generate and validate. Runs without the flag rebuild everything and collide with other agents.
- Do not edit `tools/`, `server/`, `client/`, `tests/`, `shared/`, `content/src/_lib.mjs`, or other courses. If `_lib` seems to need a change, work around it and mention it in your report.
- No git (no commits, no pushes).
- The generator automatically prepends the module skill (`courseId/moduleId`) to every exercise. Only list concept or course-specific skills yourself.
- Every exercise needs an explanation and 1–3 hints. Lessons need at least 150 words with a worked example and a common-mistakes note.
- Code solutions must pass their tests, and starters must fail them. `outputEx` uses `expected: AUTO`.
- Keep everything deterministic: no `Date.now`, `Math.random`, real timers, network, or fs. Inject clocks and random sources.
- Escape literal backticks inside template literals.
- Never weaken tests to get a pass.
- Loop `node tools/generate.mjs --course <id>` and `node tools/validate.mjs --course <id>` until both exit 0.
- Final report: counts (exercises before and after, tagged, d3 challenges with alternates, new lessons and exercises) and any problems.

### Enrichment task template (used by tasks A–E)
Per course:
1. **Concept tags.** Add `skills: [...]` with 0–2 vocabulary concept ids to exercises that genuinely practice them, targeting 40–70% of the course. Inside `variants()`, set `skills` on the generated objects.
2. **Review alternates.** Every difficulty-3 exercise gets one designated alternate: another exercise in the same course with `reviewOf: '<courseId>/<moduleId>/<lessonId>/<slug>'`. The alternate must change the context or requirements meaningfully while exercising overlapping skills. Prefer an existing distinct exercise in the same lesson; author a new one if none fits. Each exercise can have only one `reviewOf`.
3. **Warmup bridge** (where listed). Add a new FIRST lesson to the course's first module, id `warmup-bridge`, titled like "Warmup: what this course builds on". The explanation must be at least 150 words and name the prior skills the course relies on. Add 5–8 short d1/d2 exercises (quiz, output, small `fnEx`) that re-test those prerequisites, tagged with concept skills.

## Task A — courses 01 js-fundamentals, 02 arrays-objects, 03 functions-deep
- Template steps 1–2 for all three courses. Warmup bridge for 02 (re-tests js-fundamentals values, control flow and functions) and 03 (re-tests arrays-objects data shaping and functions).
- **Write-the-test drills (02 and 03).** Add 1–2 exercises each, with `format: 'test-writing'` and `skills` including `testing`, at the end of a fitting late lesson. The learner exports a test function that receives a candidate implementation. The grader runs it against at least 2 correct implementations (must pass) and at least 2 meaningfully faulty ones (must throw). See `content/src/19-testing-quality/test-writing.mjs` and `16-engineering-practice.course.mjs` for examples.

## Task B — courses 04 async-js, 05 errors-modules, 06 ts-basics
- Template steps 1–2 for all three courses. Warmup bridges:
  - 04 re-tests callbacks and closures
  - 05 re-tests async error handling and data shaping
  - 06 re-tests JS values, typeof checks, objects and functions
- **Write-the-test drills (04 and 05).** Same as Task A. For async-js the test function may be async.

## Task C — courses 07 ts-apps, 08 node-core, 09 http-rest
- Template steps 1–2 for all three courses. Warmup bridges:
  - 07 re-tests ts-basics annotations, unions and narrowing
  - 08 re-tests async control flow, modules and error handling
  - 09 re-tests async/await, objects/JSON and strings
- 09: add a lesson-ending difficulty-3 exercise on idempotency and retry semantics, tagged `http-semantics`, if the course lacks one.

## Task D — courses 10 express-api, 11 sql-data, 12 react-fundamentals
- Template steps 1–2 for all three courses. Warmup bridges:
  - 10 re-tests closures, higher-order functions, async error handling and HTTP status semantics
  - 11 re-tests JS data transformation and grouping
  - 12 re-tests immutability, map/filter and objects
- **Written checkpoints (10 and 11).** Add one `writtenEx` with `format: 'pr-review'` at the end of the final lesson:
  - 10: review an Express handler diff (validation, error contract, authorization)
  - 11: review a schema change (constraints, migration safety, indexes)
  
  Each needs a real diff in the prompt, 4–6 concrete rubric items, and a model solution over 100 characters.
- **Output exercises (11 and 12 currently have none).** Add about 6 `outputEx` to each, spread across lessons:
  - sql-data: self-contained snippets running real in-memory `node:sqlite` that print query results (see `11-sql-data/_sql.mjs` for patterns, but snippets cannot import local files).
  - react-fundamentals: inline a minimal element-tree simulation, in the style of `12-react-fundamentals/_react.mjs`, and ask what it renders or prints.

## Task E — courses 13 react-state, 14 react-ts, 15 fullstack-crud
- Template steps 1–2 for all three courses. Especially relevant concept ids: immutability, reducers, async-control-flow, discriminated-unions, generics, pagination, caching, authorization, sql-transactions, error-contracts.
- Warmup bridges:
  - 13 re-tests data shaping, immutable updates and react-fundamentals rendering
  - 14 re-tests discriminated unions, generics and reducers
  - 15 re-tests express middleware/handlers, SQL joins/params and react state
- **Written checkpoint (13).** Add a `writtenEx` with `format: 'pr-review'` at the end of the final lesson: review a component refactor (state mutation, effect dependencies and cleanup, derived state). It needs a real diff, 4–6 rubric items, and a model solution over 100 characters.

## Task F — expand 16 engineering-practice (12 exercises → about 36–48)
- Read the whole course and `tests/content-schema.test.mjs`. The test "engineering practice includes alternate scenarios for every workflow format" must keep passing: within each format, the first two exercises share a skill, and the second has `reviewOf` set to the first.
- Use 4–6 scenarios per format (debugging, test-writing, pr-review, schema-migration, incident, project). Keep existing exercises, ids and order. New scenarios use different domains (inventory, billing, auth sessions, upload metadata, notifications, search) and different failure modes. Each new scenario has `reviewOf` pointing at an earlier exercise of the same format with an overlapping skill.
- You may split into lessons or module files, but keep existing ids stable.
- Add a "pairs with" pointer near the top of each lesson explanation:
  - debugging and test-writing → after Express APIs
  - PR review → after SQL
  - migrations → after SQL and the full-stack data layer
  - incidents → after full-stack CRUD
  - projects → the finish line
- Grading rules by format:
  - test-writing: run the learner's test against at least 2 correct and at least 2 faulty implementations
  - migrations: real in-memory `node:sqlite`, an injected failure, and verified rollback and retry
  - written: concrete rubric and a model answer over 100 characters
- Also run `npx vitest run tests/content-schema.test.mjs -t "engineering practice"`.

## Task G — NEW course 25 `performance-caching` "Performance & Caching"
Model it on `content/src/23-functional-patterns*` and `22-dates-formatting` (injected clocks). Aim for 5 modules, about 110–130 exercises, 8–20 per lesson, mixed per rule 10, with one d3 challenge per lesson. Modules:
1. Measuring cost: accidental O(n²), Map/Set indexing, batching N+1 lookups.
2. Memoization: key functions, size limits, deduplicating in-flight promises, object-key pitfalls.
3. Caches: LRU, TTL with an injected clock, cache-aside and read/write-through, invalidation, stale-while-revalidate decisions.
4. Rate control: debounce and throttle on an injected fake scheduler, request coalescing, bounded-queue backpressure.
5. HTTP caching: ETag/If-None-Match, Cache-Control decisions, Vary and cache keys, 304 responses (simulated request/response objects).

Skills: memoization, caching, data-transformation, async-control-flow, http-semantics, higher-order-functions and closures, plus `lru-cache`, `debounce-throttle`, `complexity`. Every d3 challenge gets a `reviewOf` alternate.

## Task H — NEW course 26 `design-patterns` "Design Patterns for Web Apps"
Aim for 5 modules and about 110–130 exercises, in JS plus some TS (with runtime-verified tests). Modules:
1. Creational and wiring: factories, DI via parameters (repo, clock, logger), config defaults, why module singletons hurt tests.
2. Structural: adapter, facade, decorator (logging, retry, timing with an injected clock), proxy for validation and access control.
3. Behavioral: strategy, observer with unsubscribe, command with undo/redo, chain of responsibility pipelines, order-lifecycle state machine.
4. Data access: repository over an in-memory store or real in-memory `node:sqlite`, unit of work, DTO mapping, specification objects.
5. Refactoring toward patterns: identification quizzes, replacing conditionals with lookup tables or polymorphism, behavior-preserving refactors (an optional written exercise).

Skills: design-patterns, higher-order-functions, closures, event-driven, immutability, sql-transactions, testing and error-handling, plus `strategy-pattern`, `observer-pattern`, `repository-pattern`, `dependency-injection`. Every d3 challenge gets a `reviewOf` alternate.

## Task I — NEW course 27 `realtime-events` "Events, Queues & Real-Time Apps"
Everything is deterministic simulation (no sockets or real timers; label simulations honestly). `node:events` is allowed. Aim for 5 modules and about 110–130 exercises. Modules:
1. Event emitters: on/off/once/emit, ordering, error events, leaks.
2. Pub/sub and message protocols: wildcard topics, envelopes, parsing and validation, versioning, discriminated-union handlers.
3. Real-time client logic: backoff with jitter from an injected random source, heartbeat timeouts on an injected clock, presence, immutable patch application, sequence-number ordering.
4. Job queues: retries, max attempts, dead-letter, at-least-once delivery with idempotent handlers, priority, concurrency limits.
5. SSE and polling: format and parse SSE frames, Last-Event-ID resume, choosing between polling, SSE and WebSockets, fan-out with backpressure.

Skills: event-driven, async-control-flow, immutability, discriminated-unions, error-handling, crud-validation and http-semantics, plus `backoff-retry`, `job-queues`, `message-protocols`, `idempotency`. Every d3 challenge gets a `reviewOf` alternate. Output snippets must finish fast.

## Task J — NEW course 28 `web-a11y-html` "Semantic HTML, Forms & Accessibility"
There is no browser: exercises operate on HTML strings or `{ tag, attrs, children }` trees, and quizzes carry the judgment material. Aim for 5 modules and about 100–125 exercises. Modules:
1. Semantic structure: landmarks, heading-outline audit, lists and tables, buttons vs links.
2. Escaping and safe rendering: text and attribute escaping, rejecting `javascript:` URLs, safe templating.
3. Forms: label/for/id, fieldset/legend, required/aria-invalid/aria-describedby wiring, forms built from a schema.
4. ARIA and keyboard: when not to use ARIA, state consistency validators, roving-tabindex pure functions, live regions.
5. Auditing: mini linters (img alt, empty links, duplicate ids, missing labels), WCAG contrast ratio from hex colors, sorted reports, and a d3 capstone.

Skills: injection-defense, crud-validation, react-rendering, data-transformation, recursion and testing, plus `semantic-html`, `accessible-forms`, `aria`, `a11y-audit`, `html-escaping`. Every d3 challenge gets a `reviewOf` alternate. Put HTML in markdown inside code spans or blocks.
