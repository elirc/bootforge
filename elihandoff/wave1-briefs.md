# Wave 1 agent briefs (relaunch-ready)

Launch with the Agent tool, `subagent_type: "general-purpose"`, `model: "fable"`. The 8 content agents share a template; per-course assignments follow. If a course file already partially exists on disk, prepend to the brief: "The spec file already partially exists from an interrupted session — read it, keep what's good, finish it, and get it validating. Do not start over."

---

## Shared content-agent template

You are authoring a brand-new course for BootForge, a local boot.dev-style learning platform at C:\Users\Owner\Desktop\opusboot2 (Windows, repo root = that path). Courses are parameterized spec files compiled to JSON and machine-validated: every reference solution is executed against its own tests.

MANDATORY first steps (before writing anything):
1. Read content/CONTENT_GUIDE.md completely — hard rules are enforced by the validator.
2. Read content/src/_lib.mjs to learn the helpers (lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, variants, code, AUTO).
3. Skim an existing course for style/structure (see per-course suggestions). Large courses may use a directory of module files (e.g. content/src/03-functions-deep/) imported by the main .course.mjs — either structure is fine.

SIZE/QUALITY TARGETS:
- 4-6 modules, 2-4 lessons each, 8-20 exercises per lesson via variants(); target ~100-150 total exercises, minimum 80 (70 for testing-quality). Validation-clean quality beats raw count.
- Per lesson: ≥150-word markdown explanation with one worked example walked through line by line + a common-mistakes note; 1-2 warmups (quiz/outputEx), core fnEx/codeEx drills at difficulty 2, one difficulty-3 challenge.
- Every exercise: `explanation` (why the solution works, 2-6 sentences) and 1-3 progressive hints; `skills` metadata with stable lowercase ids reused across exercises practicing the same competency.

HARD CONSTRAINTS:
- Deterministic, dependency-free, Windows-safe: no network, no fs, no shell, no Date.now, no Math.random, no real timers (inject time/randomness as parameters). SQL courses: real in-memory node:sqlite (`new DatabaseSync(':memory:')`) is allowed and is NOT a simulation; Express/HTTP/React concepts are pure-function simulations labeled honestly.
- Escape literal backticks inside template literals as \` (the #1 authoring bug).
- Starters must NOT contain the answer; commented signature/scaffold with a hole. The validator runs both: solution must pass, starter must fail.
- outputEx uses expected: AUTO (build captures real stdout); snippet must print and must not error.
- In codeEx tests[].code, FIRST assert the expected export exists with a helpful message. Prefer fnEx with JSON-serializable cases; exercises returning functions/iterators need codeEx with tests that call the result.

WORKFLOW (from repo root, loop until BOTH exit 0):
  node tools/generate.mjs --course <id>
  node tools/validate.mjs --course <id>
Do not weaken tests to pass. Other agents may be authoring other courses concurrently — ALWAYS pass --course <id>; never run the no-flag generate/validate (they build ALL courses).

STRICT SCOPE: create/modify ONLY your course spec file(s). generate writes content/build/<id>.json automatically. Do not touch _lib.mjs, tools/, server/, client/, tests/, or any other course. Do not run npm test or the dev server.

REPORT BACK: course id, final module/lesson/exercise counts, skill ids used, explicit confirmation generate+validate both exited 0 on the final run.

---

## Per-course assignments

### 17 — regex-text · "Regex & Text Processing"
File `content/src/17-regex-text.course.mjs`, id `regex-text`, order 17. Style refs: 03-functions-deep, 16-engineering-practice.
Modules: (1) regex basics — literals, character classes, quantifiers, anchors, flags; (2) groups & captures — capture groups, named groups, alternation, backreferences, lookahead basics; (3) string methods with regex — match/matchAll/replace/replaceAll/split/test, replacer functions; (4) practical parsing — slugify, parse CSV lines, parse log lines, extract/validate emails-dates-urls, template rendering {placeholders}; (5) text algorithms — camel/snake/kebab conversions, word wrap, truncation, normalization, diff-like counting.
Skills: regex-basics, capture-groups, text-parsing, …

### 18 — algorithms · "Data Structures & Algorithms"
File `content/src/18-algorithms.course.mjs` (+ `18-algorithms/` dir, already started), id `algorithms`, order 18. Style refs: 02-arrays-objects, 16.
Modules: (1) complexity — Big-O quizzes, counting operations, linear vs binary search; (2) arrays & two pointers — reverse/rotate, two-sum sorted, dedupe, merge sorted, sliding window; (3) maps & sets — frequency counting, grouping, anagrams, first-unique, intersection/union; (4) stacks & queues — balanced brackets, min-stack, queue via two stacks, undo history; (5) recursion & trees — memoized fib, flatten nested, traversal over plain-object trees, depth/sum/search; (6) sorting & searching — insertion/merge sort, custom comparators, binary search variants.
Skills: big-o, two-pointers, hash-maps, recursion, …

### 19 — testing-quality · "Testing & Code Quality"
File `content/src/19-testing-quality.course.mjs`, id `testing-quality`, order 19. Style refs: 16-engineering-practice (READ CLOSELY — has test-writing format exercises to match in mechanism), 03.
Modules: (1) assertion fundamentals — node:assert/strict semantics (equal vs deepEqual, throws/rejects), reading failure output, assertion helpers; (2) designing test cases — boundary values, equivalence classes, edge-case enumeration drills, arrange-act-assert; (3) test-writing format drills — learner exports a test function accepting a candidate implementation; run against multiple correct impls and meaningful faulty ones (correct pass, each faulty caught); string utils, array utils, validators, tiny cart/price calculator; (4) testable design — pure functions vs side effects, DI with fake clocks/loggers as arguments, extracting pure cores; (5) quality judgment — writtenEx pr-review exercises on weak test suites + quizzes on coverage myths, flaky tests, test smells.
Special rules: never award a pass because a test function merely exists or always throws. Minimum 70 exercises (test-writing ones are heavier). Skills: testing (existing id), assertions, edge-cases, test-design.

### 20 — security-auth · "Web Security & Auth Fundamentals" (defensive education)
File `content/src/20-security-auth.course.mjs`, id `security-auth`, order 20. Style refs: 10-express-api (simulation patterns), 16.
Modules: (1) input validation & sanitization — allowlist validation, HTML-entity escaping, normalization, rejecting bad payloads; (2) hashing & crypto basics with node:crypto — sha256, HMAC sign/verify, constant-time comparison concept, salted hashes with FIXED provided salts (determinism!), hex/base64/base64url; (3) tokens & sessions — build/parse/verify HMAC-signed JWT-like tokens (no library), expiry vs injected `now`, session-store logic as pure functions; (4) authorization — role/permission checks, ownership scoping, middleware-style simulations with fake req/res; (5) classic vulnerabilities, defense-focused — SQL injection via parameterized queries with real node:sqlite, XSS escaping, CSRF token verification, open-redirect validation, rate-limit window logic with injected timestamps; quizzes.
Crypto must use fixed inputs/salts/keys so digests reproduce. Skills: reuse authorization, crud-validation, data-integrity; add hashing, tokens, injection-defense.

### 21 — sql-advanced · "Advanced SQL & Data Modeling"
File `content/src/21-sql-advanced.course.mjs`, id `sql-advanced`, order 21. MUST read 11-sql-data first — this is its sequel; don't re-teach its topics, match its node:sqlite mechanics.
Modules: (1) joins mastery — inner/left across 3+ tables, self-joins, anti-joins; (2) aggregation deep dive — GROUP BY/HAVING, conditional aggregation (CASE in SUM), reporting queries; (3) subqueries & CTEs — scalar/correlated, WITH, recursive CTE basics (org chart/category tree); (4) window functions — ROW_NUMBER/RANK, running totals, partitioned aggregates, top-N per group; (5) schema design & integrity — normalization, FKs, UNIQUE/CHECK, defensive constraints, indexes (quizzes); (6) transactions & migrations — multi-statement transactions, rollback, upsert ON CONFLICT.
Seed data fixed literals; ORDER BY everything that's asserted. Skills: sql-joins, sql-aggregation, sql-window, schema-design (+ reuse course-11 ids).

### 22 — dates-formatting · "Dates, Time & Formatting"
File `content/src/22-dates-formatting.course.mjs`, id `dates-formatting`, order 22. Style refs: 02, 16.
Modules: (1) timestamps & ISO — epoch millis, Date.parse of ISO strings, Dates from fixed ISO-8601 UTC strings, toISOString round-trips, comparing instants; (2) UTC date math — add days/hours via epoch arithmetic, diff in days, start/end of day UTC, day-of-week, leap years, days-in-month; (3) durations & humanization — format ms as "2h 05m", parse "1h30m", countdowns vs injected now, relative time from two fixed instants; (4) formatting & parsing — zero-padding, token-pattern formatDate (UTC getters), validated parsing, thousands separators / fixed decimals / currency manually or Intl with FIXED 'en-US' + timeZone 'UTC'; (5) calendar logic — ranges, overlap detection, business days, recurring next-occurrence from fixed start.
EXTRA DETERMINISM RULES: never Date.now()/new Date() no-args; ONLY getUTC* accessors (local-tz methods are machine-dependent = flaky validation); if an Intl output seems risky, format manually. Skills: timestamps, date-math, durations, formatting.

### 23 — functional-patterns · "Iterators, Generators & Functional Patterns"
File `content/src/23-functional-patterns.course.mjs`, id `functional-patterns`, order 23. MUST read 03-functions-deep first — build past it, don't re-teach closures/HOF basics.
Modules: (1) currying & partial application — curry2/curry3, partial, flip, curried validators/formatters; (2) composition — compose/pipe implementations, point-free pipelines, record-transform chains; (3) iterators & iterables — iterator protocol by hand, custom iterables (range, bounded cycle), Symbol.iterator, spreading; (4) generators — function*, yield/yield*, lazy take/map/filter over generators, generator pagination/chunking, bounded infinite-sequence patterns (must terminate deterministically); (5) practical FP utilities — memoize (injected cache), once, debounce as pure state-machine steps with injected timestamps, groupBy/partition/zip/unzip from scratch, immutable setIn/updateIn.
Skills: currying, composition, iterators, generators, immutability.

### 24 — api-design · "API Design & Data Contracts"
File `content/src/24-api-design.course.mjs`, id `api-design`, order 24. MUST skim 09-http-rest and 10-express-api — go beyond them; match their honest simulation framing.
Modules: (1) resource modeling — URL/naming quizzes, parse/build resource paths, route-pattern matching ('/users/:id/posts'), query-string parse/stringify with arrays+encoding; (2) pagination/filtering/sorting — offset and cursor pagination over fixed datasets, base64 cursors, multi-field sort comparators from 'sort=-created,name', filter-expression evaluation; (3) validation & contracts — tiny schema-validator engine (required/type/min/max/enum/nested), coercion, field-level error arrays, DTO↔model mapping; (4) error contracts & status codes — status-code quizzes, consistent error envelopes, domain-error → HTTP-shaped mapping with simulated res recorder; (5) evolution & robustness — versioning quizzes + v1→v2 payload migration transforms, idempotency-key logic as pure state transitions, ETag/If-Match concurrency checks, token-bucket rate limiting as pure step function with injected timestamps.
Skills: api-modeling, pagination, request-validation, error-contracts (+ reuse crud-validation).

---

## Agent 9 — UI/UX audit (READ-ONLY)

READ-ONLY AUDIT — must not modify/create/delete any source file. Audit the React client at C:\Users\Owner\Desktop\opusboot2. Stack: Vite + React 18 + TS, react-router 6, CodeMirror, single dark theme, Express API :8020, client dev :5192.

Read ALL of client/src: main.tsx, App.tsx, api.ts, drafts.ts, md.tsx, styles.css, components/ExercisePanel.tsx, components/exercise.css, pages/Dashboard.tsx, pages/CoursePage.tsx, pages/LessonPage.tsx, pages/LearningPage.tsx, pages/Playground.tsx. Skim shared/types.ts and server/index.ts + server/learning.ts route signatures. May run `npm run typecheck` and `npm run build`.

Report, prioritized P1/P2/P3, every finding with file:line + what's wrong + why it matters + concrete fix:
1. BUGS — state bugs, stale closures, fetch races, unhandled rejections, wrong dep arrays, empty error states, drafts/localStorage edge cases, routing dead-ends, API error gaps.
2. UI ISSUES — layout breakage, overflow with long titles/code, scroll problems, inconsistent spacing/typography/colors, missing hover/focus/disabled states, ~700-900px viewport breakage, loading flashes, markdown rendering.
3. ACCESSIBILITY — keyboard-only exercise solving, focus management after submit/next, aria, contrast, button-vs-div.
4. UX FRICTION & POLISH — confusing flows, missing affordances (per-module progress, grading feedback, review-queue clarity), dashboard information scent, empty states.
5. DEAD CODE / INCONSISTENCIES.
End with an APP MAP: every route/page/major component one-liner + CSS architecture facts (theme variables location, style sharing).

(Note: this agent was stopped before writing any report — relaunch it from scratch. The `report/` folder in the repo is unrelated content-inventory material, not this audit.)

---

## Agent 10 — fix tests/learning.test.mjs

SYMPTOM: `npm test` → tests/learning.test.mjs fails in beforeAll: `Error: Server did not start: ` (interpolated server logs EMPTY) at line 169 after ~20s polling. Other 4 suites pass (42 tests). Possibly Windows-specific.

Investigate: (1) read tests/learning.test.mjs — how it spawns the server (command/args/shell/env/port), captures stdout/stderr, polls readiness, tears down; (2) read server/index.ts + server/learning.ts startup path — listen message, env vars honored; (3) compare tools/smoke.mjs which got a zombie-server fix in commit 7ee7493 — same hardening may be needed; (4) check for zombie node processes holding the port (`netstat -ano | findstr :<port>`; may kill clearly-identified stale node processes of this project only); (5) reproduce with `npx vitest run tests/learning.test.mjs`.

Likely culprits: spawn without shell failing to resolve .cmd on Windows; stdout not captured; fixed port colliding (should use ephemeral/distinct port + isolated temp DB); readiness string mismatch; stderr not captured hiding the real error.

Fix the ROOT CAUSE; do not skip/weaken tests; prefer fixing the harness; minimal server changes only for a real startup bug. Verify by running the suite twice in a row. Scope: tests/learning.test.mjs (+ minimal server/*). Don't run full npm test. Report root cause + change + proof.
