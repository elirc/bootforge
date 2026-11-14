# Reviewer B: electives and specialist courses (orders 17–28, 33–46)

Reviewer lens: a senior web engineer hiring for 2026 CRUD product roles. Date: 2026-11-12. Read-only review. The only file written in the repo is this report. Scripts and outputs are in my private scratch folder (`…\scratchpad\agentB\`).

## 1. Verdict

There are 26 courses in scope: 455 lessons, 5,462 exercises and 1,402 core exercises (about 100 h of core). That is 36% of all exercises and **40% of the app's core hours** (3,465 core in total). The backend electives are the best content in this range. background-jobs, api-integrations, data-access, sql-advanced, files-streams and auth-flows run real `node:sqlite`, `node:crypto` and `node:stream` code against realistic production bugs, and they should stay. The rest of the range has three structural problems:

- **60% of the elective core is "implement the tool from scratch"**: 847 of 1,402 core items are code, with a median of 9 lines and p10 of 3. Learners write curry2, pad2, a specificity calculator, a flex algorithm, semver, dotenv, Dockerfile and cron parsers, BuildKit cache keys, an EventSource client and git's cherry-pick. An AI assistant writes these instantly, and working developers use libraries for them.
- **The frontend and tooling courses never touch the real thing.** Wave 14 built real React, jsdom, Testing Library, typed and HTTP grading, but none of the 26 courses uses it: 0 jsx/tsx exercises, 0 httpEx and 0 typeEx.
- **The same topics are rebuilt from zero course after course** with no cross-reference. Examples: backoff appears in 26 courses, idempotency in 29 and cursor pagination in 26. background-jobs and realtime-events share 8 identical exercise slugs.

I also found two P1 security defects in core reference solutions. The overall recommendation is to cut or merge 26 courses down to about 16 (14 courses plus 2 references), re-tier the core toward review, diagnosis and correct use of real tools, and spend the freed budget on what AI made *more* valuable: reviewing generated code, testing, security judgment, and integrating LLM APIs.

### Scorecard

| # | Course | Decision | Reason (one line) | Core / total |
|---|---|---|---|---|
| 17 | regex-text | **demote** | Real but narrow; core is mostly one-liners whose starters give the answer away; quiz tell 91% | 74 / 245 |
| 18 | algorithms | **merge** → interview-coding | Covers the same two-pointer, window, binary-search and hash-map material as course 51; keep big-O and indexing for perf | 64 / 246 |
| 19 | testing-quality | **keep + rewrite** | Mutation-graded test writing is excellent, but there is no node:test, RTL, integration or e2e | 50 / 217 |
| 20 | security-auth | **merge** with 38 | Overlaps auth-flows (sessions, HMAC, passwords); contains both P1 bugs | 48 / 220 |
| 21 | sql-advanced | **keep** | Real SQL on SQLite (124 ex); add Postgres and EXPLAIN | 48 / 269 |
| 22 | dates-formatting | **rewrite** (shorter) | UTC-only, hand-built formatting; avoids the zone bugs CRUD apps actually have | 50 / 237 |
| 23 | functional-patterns | **cut** | Currying and point-free code are niche; memoize, debounce and immutable updates are duplicated elsewhere; move generators | 65 / 250 |
| 24 | api-design | **trim** | Core value is real, but it shares 12 slugs with fullstack-crud and 6 with http-rest | 65 / 263 |
| 25 | performance-caching | **trim** | Keep N+1, quadratics, dedupe and HTTP headers; drop the LRU and shared-cache implementations | 50 / 253 |
| 26 | design-patterns | **cut / split** | Repository and UoW duplicate data-access; the rest folds into one module | 54 / 251 |
| 27 | realtime-events | **merge** → background-jobs | Its job-queue module duplicates course 40; keep SSE and reconnect | 50 / 245 |
| 28 | web-a11y-html | **merge + rewrite** | Fake `{tag, attrs}` trees; should be real DOM with getByRole; overlaps forms-ux | 50 / 241 |
| 33 | css-layout | **demote** to reference | Computing flex arithmetic in JS doesn't transfer to building layouts | 50 / 171 |
| 34 | dom-browser | **rewrite** on jsdom | Simulated DOM, although jsdom now exists in the grader | 50 / 170 |
| 35 | forms-ux | **keep + port** | Strong UX judgment; port to real components | 50 / 182 |
| 36 | client-state | **merge** with 37 | TanStack-Query internals; SWR also appears in 13, 25 and 67 | 50 / 170 |
| 37 | react-patterns | **merge + rewrite** | React via an injected `hooks` arg; nothing on React 19 or the Compiler | 50 / 171 |
| 38 | auth-flows | **keep** (base of the merged course) | Real scrypt, OIDC, TOTP; best security content | 60 / 196 |
| 39 | data-access | **keep** | Real SQLite repositories and N+1 work; add reading ORM-generated SQL | 60 / 182 |
| 40 | background-jobs | **keep** | Outbox, idempotency and retry budgets are production-grade | 59 / 187 |
| 41 | files-streams | **trim** | Streams and uploads are good; image-metadata parsing is trivia | 50 / 184 |
| 42 | api-integrations | **keep + extend** | The most job-relevant elective; add LLM APIs | 50 / 179 |
| 43 | git-workflow | **demote** + real-git lab | Git internals simulated as data; learners never run git | 55 / 187 |
| 44 | node-tooling | **merge** with 45 → "Ship it" | Parsers for semver, dotenv and lint tokens | 50 / 182 |
| 45 | deployment-ops | **merge** with 44 → "Ship it" | Dockerfile parser, CI DAG; no YAML, no image, no pipeline file | 50 / 181 |
| 46 | debugging-craft | **keep + trim** | Ticket fixes are great; a stack-frame parser is tool-building | 50 / 183 |

## 2. Findings

**B-01 (P1). The open-redirect guard taught as the defense can be bypassed.** In `security-auth/classic-vulns/csrf-redirects-ratelimit/safe-redirect` (core), the reference solution rejects only a leading `//` and backslashes. I ran the reference against WHATWG URL resolution:

- `"/\t/evil.example" → kept → https://evil.example/`
- the same happens with `\n` and `\r`

Browsers strip ASCII tab and newline from URLs, and `%2F%09%2Fevil.example` in `?next=` decodes to exactly this input. None of the 7 tests covers it. The same `startsWith('//')` pattern appears in interview-concepts, project-blog and crud-lists.
- *Why it matters:* this teaches a known-bypassable control as "the fix". It is exactly the kind of code an AI produces and a reviewer must catch.
- *Fix:* resolve with `new URL(target, origin)` and require the same origin plus a path-only result, or reject any control character. Add tests for tab, newline and `%09`. Add a spot exercise on the bypass.

**B-02 (P1). Password storage is practiced the production-wrong way.**

- `security-auth/hashing-crypto/hmac-and-salts`: the core `verify-password` uses `sha256(salt+':'+password)` compared with `===`, and the core `hmac-verify` also compares with `===`. The caveat ("real systems… use a slow KDF", "production comparisons use timingSafeEqual") appears only in parentheses and explanations.
- fullstack-crud repeats `hash-password` and `verify-password` (shared slugs).
- auth-flows shows that deterministic `scryptSync` plus `timingSafeEqual` grade fine.
- *Why it matters:* the hands-on drill builds the reflex the prose warns against.
- *Fix:* switch these exercises to `scryptSync` with a fixed salt and a small N, plus `timingSafeEqual`. Turn the SHA-256 version into a spot-the-bug item.

**B-03 (P2). The elective core is dominated by building tools rather than using them.** The core in scope is 847 code / 289 quiz / 147 spot / 118 output / 1 written. Code solutions have a median of 9 lines, p10 of 3 and p90 of 22. Read in full:

- `curry2`, `partial`, `partialRight` (3 lines each)
- `pad2`, `formatLongDate` with a month array
- `specificity()` and `flexSizes()`
- `parseSemver`, `maxSatisfying`, `parseDotenv`
- `parseDockerfile` and sha256 `layerKeys` ("a faithful model of how BuildKit decides")
- cron `parseField` and `validateCron` (36–52 lines)
- `createEventSourceClient`, `cherryPickAll`, `commitAll`
- V8 `parseFrame`
- shared-cache `isStorable` and `selectVariant`

*Why it matters:* these items train recall of algorithms nobody hand-writes at work. The same lessons already contain the high-transfer items, as extras or quizzes: `spot-copy-before-install`, `spot-boolean-env` (`Boolean("false")`), `spot-caret-zero`, `quiz-which-steps-rebuild`, `spot-floating-promise`.

*Fix:* re-tier. Make the core "decide, diagnose, use correctly" (spot, output, decision quizzes, plus 1–2 code items that *use* the real API). Demote tool-building to challenge or extra.

**B-04 (P2). The wave-14 engine is unused in scope.** Across the 26 courses: 0 jsx or tsx exercises, 0 httpEx, 0 typeEx, and only 10 TypeScript code exercises (9 of them in design-patterns).

- react-patterns: 71 JS exercises that receive a fake `hooks` object.
- dom-browser: the DOM is `{tag, attrs, parent}`.
- web-a11y-html: `{tag, attrs, children}` trees, plus a hand-written `accessibleName()`.

Fable spec C5 explicitly listed react-patterns components and testing-quality Testing Library suites. Neither was done. *Fix:* port the core sets (see FIX). jsdom plus Testing Library's `getByRole` *is* real accessible-name computation, so the a11y course gets more truthful by porting, not less.

**B-05 (P2). The quiz length tell is still present in scope.**

- 58% of 488 quizzes and **60% of 289 core quizzes**: the correct option is strictly the longest.
- regex-text 91%, react-patterns, api-integrations and debugging-craft 90%, design-patterns and auth-flows 83%, background-jobs and git-workflow 82%, forms-ux and web-a11y 80%.
- In courses 33–46 every quiz is core (10–12 per course).
- `steps` checkpoints: 57% of 1,040.
- regex-text and react-patterns were on Fable's worst-15 list and were not fixed. The courses that were fixed did drop: security-auth 14%, sql-advanced 16%, api-design 18%, functional-patterns 20%.
- Example: in react-patterns `quiz-children-memo`, the correct option is 104 characters and the distractors are 39, 26 and 32.

*Fix:* run the 07-content-brief method on these courses, then turn the validator's >40% warning into an error.

**B-06 (P2). Topics are re-taught from scratch rather than reused.** Concept recurrence outside labs (concepts.cjs):

| Concept | Exercises | Courses |
|---|---|---|
| retry | 285 | 50 |
| idempotency | 135 | 29 |
| rate limit | 118 | 24 |
| cursor/keyset pagination | 106 | 26 |
| backoff/jitter | 67 | 26 |
| ETag | 60 | 17 |
| debounce/throttle | 44 | 15 |

Exercise-slug collisions:

| Course pair | Shared slugs |
|---|---|
| api-design ~ fullstack-crud | 12 |
| background-jobs ~ realtime-events | 8 (`quiz-why-jitter`, `decorrelated-jitter`, `quiz-at-least-once`, `fifo-queue`, `priority-queue`) |
| api-design ~ http-rest | 6 |
| regex-text ~ ts-apps | 5 (the case converters) |
| forms-ux ~ project-expenses | 4 |
| dates ~ errors-modules | 4 |

Textual overlap is low: the maximum course-level shingle containment is 4.8% (sql-advanced → sql-data), and only 90 exercise pairs have Jaccard ≥0.30. So this is re-derivation, not copy-paste. Each course rebuilds the helper with no "you built this in X" link, which costs hours without giving spaced retrieval. *Fix:* the merges in §3, plus an explicit cross-course concept graph that turns repeats into interleaved review.

**B-07 (P2). Verdicts on the suspected overlaps, with evidence.**

- **security-auth vs auth-flows: overlap confirmed.**
  - Session exercises: 10 vs 9. HMAC: 19 vs 10. Password hashing: 6 vs 21.
  - security-auth "Sessions as Pure Functions" core is object spread (`createSession`, `destroySession`).
  - fullstack-crud `auth-tokens` (18 exercises) covers the same ground a third time.
  - security-architecture (59) is distinct: threat models, authz placement, SSRF, envelope encryption. Keep it separate.
- **realtime-events vs background-jobs: overlap confirmed.** realtime's `job-queues` module (23 exercises: retries, DLQ, idempotent handler, priority queue) duplicates background-jobs' retries module. Dead-letter exercises: 13 vs 12.
- **design-patterns vs data-access: overlap confirmed.** Unit of work is in both (`uow-dto-specs`, `orm-concepts/unit-of-work`). Repository exercises: 14 in 26, 28 in 39, 17 in 15.
- **api-design vs http-rest and express-api: partial overlap.** It shares 12 slugs with fullstack-crud, 6 with http-rest and 3 with express-api. Its core `typeOf`/`checkType` validator is the fifth hand-built schema validator in the app (also in forms-ux, ts-apps, fullstack-crud and web-a11y).
- **client-state vs react-state and react-patterns: overlap confirmed.**
  - 2.0% shingle containment with react-patterns, and the same `bind-actions` exercise.
  - The slug `swr-cache` appears in both 25 and 36; react-state's systems-view also teaches SWR, and read-ts has a typed query cache.
- **dom-browser vs web-a11y-html vs forms-ux: partial overlap.** forms-ux `accessible-errors` and a11y `validation-schema` both drill `aria-describedby`/`aria-invalid` wiring and error summaries. dom-browser and a11y share escaping and safe-rendering material.
- **algorithms vs interview-coding vs functions-deep: overlap confirmed.**
  - algorithms and interview-coding share the same pattern families.
  - The recursion lesson has the highest lesson-text Jaccard in scope (0.10) against functions-deep, with `sum-to` and `factorial` in both.
  - algorithms' systems-view shares `build-ring` and `ring-lookup` with system-design-fundamentals.
- **design-patterns vs functional-patterns: weak overlap.** Their skill tags are not mutual top neighbours. The real overlap is decorators and memoize against performance-caching (25 memoize exercises) and functions-deep.
- **dates vs errors-modules: smaller than suspected.** It is one 21-exercise lesson ("Dates Without Tears") and 4 shared slugs. Not a reason to merge.
- **sql-advanced vs sql-data vs data-access: complementary, keep all.** The language/layer split is healthy (4.8% containment). data-access reuses `ROW_NUMBER` for per-parent limits, which is good reuse.

**B-08 (P2). dates-formatting avoids the bugs CRUD apps actually have.** The course is "Deterministic… in UTC":

- `toRegionLocal(iso, offsetMinutes)` is labelled "a simulation: real zones also change offset".
- Intl appears 5 times, RelativeTimeFormat 0, Temporal 0.
- Core items include `pad2` and a hand-built `formatLongDate`.

Missing: the user's "today" in their own zone, DST-safe recurring events, date-only vs instant fields, and storing an IANA zone. I checked that Node 22.16's full-ICU Intl with an explicit `timeZone` is deterministic: New York 2024-03-10 goes 1:30 AM → 3:30 AM across the DST jump, and 22:30Z is already 2024-04-01 in Berlin. So the sandbox does not force the UTC-only design. *Fix:* rewrite as 6–8 lessons on zone-aware display and storage.

**B-09 (P2). Pure functions can't teach git, delivery or layout.**

- git-workflow: "Git is simulated: code exercises never run real git." The core is to implement `commitAll`/`cherryPickAll`.
- deployment-ops: parse a Dockerfile and compute layer keys. There is no YAML, image or pipeline file anywhere.
- node-tooling: semver and dotenv parsers.
- css-layout: flex and grid sizing arithmetic.

The mental-model quizzes are worth keeping. The practice should be real:

- The `bf` project CLI already runs `git init` and node:test checks on the learner's workspace (`tools/bf.mjs:327-334`).
- The planned `ship-it` project (Fable C7) is still "Not done".
- Headless Chrome is installed and driven by `fable52docs/screenshot-tool.mjs`, so a local layout grader is feasible.

**B-10 (P2). testing-quality lacks the tools teams use.** Across the whole app: `node:test` 0 mentions, Playwright 0, MSW 0. Testing Library appears only in react-ts.

- The `injected-dependencies` lesson is about testing with fakes, yet its core code asks for production one-liners (`isExpired`, `retryDelays`, `processOrder`) and no test.
- Quizzes carry the tell: `quiz-why-inject` correct option is 109 characters vs 32–56; `quiz-flaky-cause` is 105 vs 25–52.

*Fix:* add node:test (describe/it, `mock.fn`, `mock.timers`), RTL test-writing against componentEx, httpEx plus SQLite integration tests, and Playwright as concept plus project.

**B-11 (P2). Gaps for 2026, and whether each belongs.**

| Gap | Current coverage | Belongs? |
|---|---|---|
| AI-assisted development | 0 of 15,037 exercises (the two "LLM" hits are the word "embedding") | **Yes**, highest priority |
| Integrating LLM APIs into CRUD apps | 0 | **Yes**, as lessons in api-integrations |
| Postgres specifics | 346 mentions, mostly in architecture interview courses; JSONB 3; scope SQL is SQLite-only | **Yes**, one module in sql-advanced |
| ORMs / query builders | Prisma, Drizzle, Knex, Kysely named 0 times | **Yes**, as read-the-generated-SQL lessons in data-access |
| Docker and CI | Simulated only | **Yes**, via the ship-it project |
| Playwright / component testing | 0 | **Yes**, in testing |
| OAuth / OIDC | Covered well (auth-flows, 98 OIDC mentions) | Already present |
| Observability (OpenTelemetry) | 72 mentions, all in system-design-crud-cases | Light: structured logs and traces in debugging/ship-it |
| Next.js / Server Components | 0 | **Concept module only.** It can't run in the sandbox; teach the server/client boundary, caching and actions conceptually inside React architecture, plus an optional project |

**B-12 (P2). Security staples are missing from security-auth and web-a11y.**

- CSP: 0 in scope (3 mentions in the whole app, all in interview-concepts). Escaping lessons never mention CSP as the second layer.
- CORS: 0 in security-auth and api-design.
- SSRF: only in the architecture track, although api-integrations fetches user-supplied URLs (webhooks) and files-streams handles uploads.
- Prototype pollution: 0. Passkeys/WebAuthn: 3 mentions.

**B-13 (P2). react-patterns is dated for 2026.** There are 0 mentions of the React Compiler, `useActionState`, `useOptimistic`, Server Components or Server Actions. The `memo-rules` and `referential-equality` core sets drill manual memoization (`create-memo`, `simulate-renders`), which the Compiler now largely automates. *Fix:* reframe them as "why the Compiler memoizes and when it bails out", and add React 19 form actions and optimistic UI on real components.

**B-14 (P3). Information architecture.**

- Courses 17–28 have no `track`, so they fall into "Electives & deep dives" while 33–46 are sorted into frontend, backend and tooling.
- 0 of 455 in-scope lessons have a `goal` (all 154 goals are in courses 1–16).
- In course descriptions, "honest plain-JS simulations" is disclosed in 33–46. That honesty is good, but it signals the problem.

**B-15 (P3). Optional mass and duplication with the system-design track.**

- In scope there are 1,808 practice-lab exercises (12 courses × 104 + 14 × 40) and about 228 systems-view exercises: 37% of the scope.
- The electives' systems-view lessons re-teach system design: `build-ring` and `ring-lookup` (algorithms) and `moved-keys` (performance) also exist in system-design-fundamentals.
- *Fix:* drop systems-view from the electives, and cap the labs at the 40-exercise format used in 33–46.

**B-16 (P3). Accuracy and polish.**

- **api-integrations:** the lesson says fetch "waits forever". Node's undici defaults are a 300 s headers and body timeout; it is browsers that have no limit. The advice to use `AbortSignal.timeout` is still right.
- **performance-caching `is-storable`:** the status list is the old heuristic set (it is missing 206, 308, 405, 414 and 501). The explanation says "a 500… should not enter the cache at all", but RFC 9111 allows any status with explicit freshness.
- **regex-text:** core starters contain the answer ("anchors + a counted quantifier"); 0% stub starters; 43 of 44 core code exercises have at most one hint.
- **forms-ux `spot-guard-never-released`:** the marked line is 5 while the fix is a try/finally around lines 5–6. Acceptable, but allow both lines.

**Wave-14 fixes, verified in scope.**

- Core sets work: all 287 non-optional lessons have 3–5 core items, and the 168 lab and systems-view lessons carry no core.
- Derived titles work.
- The quiz tell is fixed only in the courses that were edited (see B-05).
- Course summaries and outcomes exist; lesson goals don't (see B-14).

## 3. Recommendations

### CUT
| Item | Effort | Impact |
|---|---|---|
| functional-patterns: drop currying and point-free; move iterators/generators (4 lessons) to functions-deep/async-js extras | S | −65 core items (~4.8 h) with little lost |
| design-patterns as a course: keep DI, adapter, strategy and state machine as one "Code design" module in engineering-practice; move repository/UoW to data-access | M | −54 core items; removes a 3-way repository overlap |
| systems-view lessons in electives (~228 exercises) | S | Less noise; system-design owns the topic |
| Tool-building cores: cron parser, Dockerfile parser, semver resolver, EventSource client, image-dimension parsing, shared-cache implementation, LRU → challenge/extra | S | Core time goes to transferable skills |

### MERGE / RESTRUCTURE
| Item | Effort | Impact |
|---|---|---|
| security-auth + auth-flows → **Web Security & Auth**: validation/escaping + CSP, CSRF/CORS, authz/IDOR, scrypt passwords, sessions, reset/verify tokens, OAuth/OIDC, MFA as extra | M | One authoritative course; fixes B-01, B-02 and B-12 together |
| background-jobs + realtime-events → **Background Work & Live Updates**: drop realtime's job-queue and emitter rebuild; keep SSE, reconnect/backoff, presence | M | −~45 duplicate core items |
| client-state + react-patterns → **React App Architecture** on componentEx: custom hooks, context, compound/controlled components, server state, optimistic UI with `useOptimistic`, boundaries/Suspense, Compiler notes, an RSC concept module | L | Real React in the most-hired frontend skill |
| web-a11y-html + dom-browser + forms-ux → **Browser & DOM** (jsdom: events, delegation, safe rendering, fetch/abort, routing) and **Accessible Forms & UX** (forms-ux + a11y forms/ARIA/keyboard, graded with `getByRole`/`getByLabelText`) | L | 3 simulated courses become 2 real ones |
| node-tooling + deployment-ops → **Ship It**: a short concept course (keep the strong spot/quiz items) plus the `ship-it` project | L | Docker, CI and env config practiced as files |
| algorithms → interview-coding; big-O, Map indexing and accidental-quadratic → performance-caching | S | Removes a parallel DSA course |
| regex-text → a 4-lesson reference module (validate, extract, replacer functions, anchors/ReDoS review) | S | −~55 core items |
| Give 17–28 a `track` (backend, frontend or tooling) | S | Clearer Path page |

### FIX
| Item | Effort | Impact |
|---|---|---|
| B-01 redirect guard in 4 courses, with bypass tests | S | Removes a taught vulnerability |
| B-02 scrypt + timingSafeEqual in security-auth and fullstack-crud | S | Correct reflexes |
| Re-tier core in scope: 1 retrieval + 1–2 spot/output + 1–2 "use it correctly" code items; tool-building → challenge | M | Same content, better core; roughly −30% core time |
| Quiz and steps tell sweep in the 16 courses above 50%; make the validator error at >40% | M | Quizzes measure knowledge again |
| dates-formatting rewrite to zone-aware Intl (and a Temporal preview) | M | Teaches the real bugs |
| B-16 accuracy nits; lesson goals for the kept courses | S | Polish |

### ADD CONTENT
| What | Where | Effort | Impact |
|---|---|---|---|
| **AI-assisted Development** (6–8 lessons): review a plausible generated diff (`hunt`/`spotFix` with seeded bugs such as a missing ownership check, a pagination off-by-one, an unawaited promise), write a precise task brief (written + rubric), verify with tests, catch hallucinated APIs, prompt for tests first | New course in the code-reading track | M | Highest-value 2026 skill |
| **LLM features in CRUD apps** (4 lessons): a streaming response parser, structured-output validation, retries/timeouts/cost caps, prompt-injection boundaries (never let model output pick SQL or URLs), all against a deterministic fake model transport | api-integrations | M | Now a common CRUD ticket |
| Postgres in practice: `RETURNING`, JSONB, `ON CONFLICT`, partial indexes, reading `EXPLAIN`, SQLite differences | sql-advanced module | M | Closes the dialect gap |
| Reading ORM/query-builder output: predict the SQL Drizzle/Kysely/Prisma emit, spot N+1 in ORM code | data-access | M | What job code looks like |
| CSP, CORS, SSRF in webhooks/uploads, prototype pollution, passkeys (concept) | merged security course | M | Security judgment |
| node:test, RTL test-writing, HTTP + SQLite integration tests, Playwright concepts | testing-quality | M | Tools teams use |

### NEW FEATURES
| Feature | Effort | Impact |
|---|---|---|
| `domEx`: HTML + script run in jsdom with Testing Library queries; same runner as componentEx | M | Unlocks 34, 35 and 28 |
| Real-git scenario exercises: a seeded temp repo, learner runs git commands in the `bf` workspace, checks inspect refs, graph and files (conflict, interactive rebase, reflog recovery, bisect) | M–L | git becomes real practice |
| Config-artifact exercises: Dockerfile, GitHub Actions YAML and package.json graded structurally (needs a YAML parser dependency) | M | Delivery skills |
| Layout grader through local headless Chrome (CDP, `getBoundingClientRect`) with a self-check fallback | L | Honest CSS practice |
| Cross-course concept graph: "you built backoff in X" callbacks, plus interleaved reviews that pull a variant from another course | M | Turns repetition into spacing |
| Fake LLM transport helper for exercises (deterministic tokens, tool calls, errors) | S | Enables the LLM lessons |

### NEW TEACHING METHODS / LEARNING STYLES
- **Review-first:** critique an AI-style diff, then fix it. Reuses `spot`/`hunt`. Effort M, impact high.
- **Mutation-graded test writing**, extended to components and HTTP. It exists today as `verify(candidate)`. Effort M.
- **Decision drills:** pick a design for a scenario and justify it against a rubric, for example offset vs cursor, session vs token, or optimistic vs pessimistic updates. Effort S.
- **Incident and log replays:** read real logs and traces, choose the next action. This extends `logs-incidents`. Effort S.
- **Spec-to-brief:** write the task brief an AI or a teammate needs, self-assessed against a checklist. Effort S.
- **Project labs over drills** for the tooling courses. Effort L.

## 4. Lean elective map

| Before (26 courses, 1,402 core, ~100 h) | After (14 courses + 2 references, ~800 core, ~55–60 h) |
|---|---|
| 24 api-design | **API Design & Contracts** (trimmed) |
| 20 security-auth, 38 auth-flows | **Web Security & Auth** |
| 21 sql-advanced | **Advanced SQL & Postgres** |
| 39 data-access, 26 (repository/UoW) | **Data Access & ORMs** |
| 40 background-jobs, 27 realtime-events | **Background Work & Live Updates** |
| 42 api-integrations | **Third-party & LLM APIs** |
| 41 files-streams | **Files & Streams** (trimmed) |
| 25 performance-caching, 18 (big-O) | **Performance & Caching** (trimmed) |
| 22 dates-formatting | **Dates & Time Zones** (rewritten, ~7 lessons) |
| 34 dom-browser, 28 (escaping/keyboard) | **Browser & DOM** (jsdom) |
| 35 forms-ux, 28 (forms/ARIA) | **Accessible Forms & UX** |
| 36 client-state, 37 react-patterns | **React App Architecture** (real components, React 19) |
| 19 testing-quality | **Testing in Practice** |
| 46 debugging-craft | **Debugging Craft** |
| 44 node-tooling, 45 deployment-ops | **Ship It** (concepts + project) |
| 43 git-workflow | Reference + real-git lab |
| 33 css-layout | Reference + visual labs |
| 17 regex-text | 4-lesson reference module |
| 18 algorithms | → interview-coding (51) |
| 23 functional-patterns | cut (generators → foundations extras) |
| 26 design-patterns (rest) | "Code design" module in engineering-practice |
| — | **New: AI-assisted Development** (code-reading track) |

## 5. Top 10, ranked

1. **Fix the bypassable redirect guard (B-01)** in 4 courses. P1, S.
2. **Fix the password/HMAC drills (B-02).** P1, S.
3. **Re-tier the elective core** from tool-building to diagnose/decide/use. P2, M. The biggest win for the effort.
4. **Add the AI-assisted Development course and the LLM API lessons.** M. The largest relevance gap: 0 exercises today.
5. **Port the frontend electives to real React and jsdom** (componentEx/domEx): react-patterns, client-state, dom, a11y, forms. L.
6. **Do the merges:** security pair, jobs + realtime, React pair; cut functional-patterns and design-patterns; algorithms → interview-coding. M.
7. **Teach tooling through projects:** `ship-it` plus a real-git lab through `bf`. L.
8. **Upgrade testing-quality:** node:test, RTL, integration tests, Playwright concepts. M.
9. **Rewrite dates as zone-aware.** M.
10. **Run the quiz/steps tell sweep and enforce it in the validator.** S–M.

## 6. What works well and must not be cut

- **Mutation-graded test writing** (`verify(candidate)` against correct and defective implementations, 16 in testing-quality). This is the AI-era "is this output right?" skill.
- **Realistic spot-the-bug symptoms:** `spot-new-key-each-attempt` (double charges), `spot-link-by-email` (OIDC account takeover), `spot-parsed-body` (webhook raw body), `spot-pipe-hang`, `spot-floating-promise`, `spot-copy-before-install`, `spot-mark-before-effect`.
- **Real runtimes:** sql-advanced (124 real-SQL exercises), data-access (49 node:sqlite), auth-flows (33 node:crypto with real scrypt and OIDC), files-streams (32 real node:stream with backpressure).
- **Production-grade backend judgment:** the outbox over SQLite, `processOnce` with `INSERT OR IGNORE`, `reconcile(jobs, providerCharges)`, retry budgets, the provider-error taxonomy.
- **Debugging tickets** (debugging-craft, 48 debugging-format items) and deterministic injected clocks everywhere.
- **forms-ux UX content:** actionable messages, latest-wins async checks, idempotent submit. Keep the content; change the medium.

## 7. Coverage statement

- **Scripted, all in scope (26 courses, 455 lessons, 5,462 exercises):**
  - `inv.mjs`: tiers through the real `assignTiers`; every lesson's kind and core composition.
  - `metrics.mjs`: tells, hints, starters, real-API use, formats.
  - `totals.mjs`: core minutes, core quiz tell, steps tell.
  - `tech.cjs`: 2026 term counts.
  - `concepts.cjs`: concept recurrence.
  - `slugs.cjs`: slug collisions.
- **Scripted across all 69 courses and 15,037 exercises:** `sim.cjs` (exported-name overlap, skill-tag Jaccard, 4-gram prompt/solution shingles with near-duplicate pairs, course containment, lesson-text Jaccard), plus `concepts.cjs` and `slugs.cjs`.
- **Read:** every lesson title and core-set composition in scope (455). For every non-lab lesson in scope (287), I skimmed the headings and first ~55 words of the explanation. Lab-lesson explanations I only scripted. I read in full the hmac-and-salts lesson explanation and the api-integrations timeouts section.
- **Deep-read core exercises** (prompt, options, solution, tests, explanation) in 55 lessons, about 270 core items. That is at least 2 lessons per course; 3–4 for security-auth and testing-quality.
  - **Backend and security:** security-auth session-stores, hmac-and-salts, csrf-redirects-ratelimit, escape-normalize; auth-flows session-store, pkce-oidc; api-design cursor-pagination, schema-validation; sql-advanced ranking-windows, transactions; data-access batching-eager-loading, builder-core; background-jobs idempotent-handlers, cron-parsing; files-streams backpressure, upload-validation; api-integrations signatures, timeouts-retries; performance-caching lru-ttl, cache-control-vary; realtime-events connection-resilience, sse-frames.
  - **Frontend:** client-state query-cache, optimistic-updates; react-patterns custom-hooks, memo-rules; dom-browser delegation, fetch-abort; forms-ux submission-states, async-checks; web-a11y labels-groups, contrast-reports; css-layout specificity, flex-sizing.
  - **Tooling and other:** git snapshots-index, rebase-replay; deployment-ops dockerfile-layers, pipeline-dag; node-tooling semver, env-config; debugging-craft stack-traces, rejections-hangs; testing-quality validator-suites, smells-and-myths, injected-dependencies; regex-text quantifiers-anchors, structured-lines; algorithms sliding-window, search-variants; dates-formatting date-patterns, business-days-recurrence; functional-patterns curry-and-partial, lazy-sequences; design-patterns decorator-proxy, identify-patterns.
  - **Title-level only**, to evidence overlap: realtime job-queues ×2, background-jobs backoff and dead-letters, a11y validation-schema, forms-ux accessible-errors, design-patterns uow-dto-specs, data-access unit-of-work, security-auth signed-tokens, auth-flows email-verification, fullstack-crud auth-tokens.
- **Executed:**
  - the security-auth `safeRedirect` reference against WHATWG URL resolution (`redirect.mjs`);
  - zone-aware `Intl` determinism on Node 22.16 (`intl.mjs`).
- **Not done:** I did not run the scratch server or the grade API (not needed), `npm test`, or a validate. I did not read lab exercises beyond scripts, did not check the React simulator against real React, and did not deep-read the remaining ~400 lessons' core items.
