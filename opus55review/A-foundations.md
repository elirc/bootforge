# Reviewer A: Foundations track (courses 1–16) and the wave-11 WIP

Reviewer lens: bootcamp instructor, reviewing for a learner who already codes a little and wants a junior/mid CRUD web job. Date: 2026-11-12. Data is the working tree as served (`content/build/*.json` plus load-time tiers and titles), unless a finding says HEAD.

## 1. Verdict

The wave-14 rebuild helped the foundations. Core sets are small and mostly coherent: about 47 estimated hours of core at HEAD, 53 with the WIP, against about 336 hours of total material. The best wave-14 additions are excellent and should anchor the track: Express exercises over real HTTP, React components tested with Testing Library, `typeTests` in react-ts, and SQL against real SQLite. Three things are still wrong, though.

- **The track contains a harmful teaching error.** The fullstack-crud auth lesson teaches `sha256(salt + ':' + password)` as a "rule you keep forever".
- **The working tree serves a broken async-js build.** Two core exercises in it can only be passed by typing nothing.
- **The path never builds a web app.** No core exercise connects a browser or React client to an API. The track also has no fetch client, no tests written with a runner, no git or npm, and no cookies or CORS. `node-core` never touches `fs`, streams or `http`.

Several wave-14 fixes only half worked:

- The quiz "longest answer" tell moved to "second-longest": in react-fundamentals the second-longest option is correct 82% of the time.
- TypeScript is now type-checked, but explicit `any` and empty interfaces still pass.
- The `task-api` project exists but is not on the guided path.

The wave-11 WIP adds about 80 core exercises of mostly second-order material. Salvage roughly a quarter of it and drop the rest.

| # | Course | Verdict | Core / total ex (WT; HEAD if different) | One-line reason |
|---|---|---|---|---|
| 1 | js-fundamentals | rewrite first module, trim | 90/372 (60/274) | Lesson-1 core needs functions, arrays, loops and `export` before they are taught; the WIP adds 6 lessons |
| 2 | arrays-objects | keep (+salvage) | 63/314 | Solid CRUD-flavoured data shaping; add `toSorted`/`with` from the WIP |
| 3 | functions-deep | trim | 43/305 | Closures taught for the 2nd of 3 times; 83% quiz tell |
| 4 | async-js | keep, fix | 58/366 (43/305) | Strong core; the WT build has 3 empty expected outputs; cancellation core should use AbortController |
| 5 | errors-modules | restructure | 43/302 | Grab-bag: errors + ESM + closures (3rd time) + dates + regex |
| 6 | ts-basics | keep, fix grading | 63/368 (43/301) | `any` loophole; 0 type-level tests |
| 7 | ts-apps | move later, rewrite core | 58/354 (43/302) | DTO/row/API typing taught before HTTP and SQL; signatures are given, so learners only write JS bodies |
| 8 | node-core | rewrite | 43/301 | 0 of 144 code exercises use `fs`, `stream` or `http`; duplicates async-js |
| 9 | http-rest | trim + add | 42/302 | Trivia (status-text table); missing fetch client, CORS, cookies |
| 10 | express-api | keep (upgrade) | 35/322 | Core is real HTTP and very good; Express 4 only |
| 11 | sql-data | keep, fix one lesson | 41/311 | Real SQLite; "schema design" core is DDL dictation |
| 12 | react-fundamentals | keep core, cut extras | 35/323 | Core is real React; ~150 simulation drills behind it |
| 13 | react-state | keep | 35/323 | Excellent effect/fetch-race core; React 18 only |
| 14 | react-ts | keep | 35/328 | Best TS grading in the path (`@ts-expect-error`, `Expect<Equal>`) |
| 15 | fullstack-crud | rewrite | 55/315 | Insecure auth; "simulated" capstone; assembly exercises are optional d3 |
| 16 | engineering-practice | keep, rewire | 18/167 | Debugging/test-writing tickets are great; the "project" core item is a self-graded essay |

## 2. Findings

**A-01 (P1). The working-tree async-js build ships broken core outputs.**
- **Evidence:** in `content/build/async-js.json`, three output exercises have `expected: ""`: `foundations/callbacks-to-promises/output-reject-catch` (core), `foundations/async-await/output-await-interleave` (core) and `foundations/the-event-loop/output-combined-tiers` (the known test sentinel). HEAD has the correct values (`sync\ncaught: boom`, `a\nb\nd\nc\ne`). I graded the first one on a scratch server: the correct answer **fails** ("you wrote 2 lines, the program prints 1") and an empty answer **passes**, with +20 XP. The handoff knows about one sentinel; there are three, and two of them block lesson completion.
- **Why it matters:** the learner is told the right answer is wrong, at the event-loop topic where confidence is fragile.
- **Fix:** restore `content/build/async-js.json` from HEAD now. Then make the generator and validator reject an empty AUTO output.

**A-02 (P1). fullstack-crud teaches insecure password storage.**
- **Evidence:** the `api-patterns/auth-tokens` prose lists among "Two rules you keep forever": "`sha256(salt + ':' + password)`". The `hash-password` and `verify-password` exercises require exactly that, compared with `===`. This contradicts `node-core/.../quiz-password-hash` ("plain sha256 [is] the WRONG tool") and the project solution `content/projects/task-api/solutions/08-auth/src/auth.js` (`scryptSync` + `timingSafeEqual`). The lesson's tokens are also unsigned base64 JSON (the lesson says so honestly), and nothing in the course signs one.
- **Why it matters:** this is the capstone course's whole auth story. A junior who copies it into a job ships crackable hashes.
- **Fix:** rewrite the lesson around `scryptSync(password, salt, 64)` + `timingSafeEqual`, add one HMAC-signed token exercise (`createHmac`), and keep sha256 only as the "why not" contrast.

**A-03 (P2). The quiz length tell was moved, not removed.**
- **Evidence** (the correct option's length rank among the options, per course):

| Courses | Correct option is… |
|---|---|
| react-fundamentals 82%, fullstack-crud 71%, react-state 63%, express-api 56%, js-fundamentals 54% | **second-longest** |
| sql-data 88%, functions-deep 83%, errors-modules 83%, node-core 83%, ts-apps 79%, async-js 78%, ts-basics 73% | **longest** |

  Chance is about 25%. In the core quizzes alone, sql-data is 8/9 and engineering-practice 5/6. Example (`react-fundamentals/.../quiz-props-readonly`): the padded distractor "You can: React passes each component a fresh copy of props, so the change stays local to this render" is the longest option, and the correct answer is second.
- **Why it matters:** test-wise guessing beats knowledge, so retrieval practice and the skill check are both unreliable.
- **Fix:** rewrite distractors to be plausible, not merely long. Add a validator check on the rank distribution: neither the top rank nor the top two ranks should exceed about 40% per course.

**A-04 (P2). TypeScript is type-checked but not taught as types.**
- **Evidence:** I graded `ts-basics/.../interfaces-and-object-types/ts-full-name` four ways.
  - `interface Person {}` with `p: any` **passes**.
  - A wrong return type hidden by `as any` **passes**.
  - An implicit `any` fails (TS7006), and so does a real mismatch (TS2322).
- **More evidence:** ts-basics and ts-apps have 0 `typeTests` across their 364 TS exercises (react-ts has 16). Starters usually hand over the full signature, for example `getProp<T, K extends keyof T>(obj: T, key: K): T[K]` or `keysOf`/`countBy`/`pick` in ts-apps, so the learner writes a JS body. The `built-in-utility-types` core is "write the runtime `pick`/`omit`".
- **Fix:**
  - Reject explicit `any` (an AST scan for `AnyKeyword`) in the TS courses, the same way `@ts-ignore` is already rejected.
  - Add `typeTests` to every core TS code exercise: `Expect<Equal>` plus `@ts-expect-error` for misuse.
  - Write the starters with untyped signatures, so the learner writes the types.

**A-05 (P2). The first hour of course 1 relies on untaught concepts and drills the wrong thing.**
- **Evidence:** lesson 1 (`values/variables`, 197 words, about const and let only) has core code exercises `swap` (an `export function swap(/* ... */)` starter with no parameter names, returning an array), `double-then-add` and `running-totals` (`for...of` + `push`). Functions are taught in lesson 14 of 25 (WT), loops in lesson 10, arrays in course 2, `export` in course 5. None of the lesson-1 code tests checks `const`/`let`, which is the lesson goal. Lesson 2's core contains the near-duplicates `is-string` and `is-boolean`. The first 76 estimated minutes are 20 micro-tasks (`shout`, `isBoolean`, …) with no visible artefact. No screen explains the "export a function, tests import it" format. The `no-shadow-sum` explanation reads "every pass would shadow… actually re-create it".
- **Fix:** add a 10-minute lesson 0, "How exercises work: function, return, export". Make the lesson-1 code exercises predict/fix `const`/`let` bugs. Thread one tiny artefact through the first hour (a cart receipt: cents → label → line → total), and replace `is-boolean` with a different skill.

**A-06 (P2). No exercise in the track builds a full-stack app.**
- **Evidence:**
  - The `fullstack-crud/integration/capstone-drills` prose: "builds a working (simulated) todos API … Requests are plain objects". Its core is `quiz`, `match-route`, `parse-query-string` and `sql-todo-repo`. The real assemblies (`make-api-memory`, `make-api-sqlite`, `final-boss`) are optional d3 challenges.
  - `sql-crud-integration` core repeats sql-data (LIMIT/OFFSET, COUNT, UPDATE).
  - Browser `fetch(` appears in 3 of 5,073 exercises, none of them core. React components only ever receive an injected `fetcher`.
  - `server/path.ts` never references projects, so `task-api` (10 steps, scrypt sessions, written tests) is invisible on the guided path. `task-web` was never built.
- **Fix:** make `task-api` the required ending of the backend lane (after course 11), build `task-web` (React + fetch client against the learner's own API) as the ending of course 15, and demote the current fullstack-crud lessons to supporting material.

**A-07 (P2). The core path lacks 2026 junior essentials.**
- **Evidence** (topic mentions across all foundations exercises and explanations):

| Topic | Coverage |
|---|---|
| git, npm, package.json | 0 exercises; 3–4 mentions in node-core |
| Tests written with a runner | `node:test`/vitest used in 0 solutions; 15 `test-writing` exercises in total |
| Cookies | 9 exercises, 0 lesson explanations |
| CORS | 2 exercises |
| CSRF | 0 |
| React Router | 0 |
| `Intl` | 0 |
| Database indexes | 0 core exercises |
| Postgres | 5 mentions |
| Zod or another validation library | 6 mentions |
| HTML forms, semantic HTML, CSS, DOM | only inside React exercises; the DOM course (34) and forms course (35) come after React in other tracks |

- **Fix:** see ADD CONTENT in section 3. These are the items a junior is asked about in week one.

**A-08 (P2). node-core is not Node.**
- **Evidence:** none of the 144 code exercises imports `node:fs`, `node:stream` or `node:http` (only path, URL, events and crypto, in a few). `streams-concepts` core is `splitIntoChunks`, `batchItems` and `createChunkBuffer` over string arrays. `node-patterns/async-node` duplicates async-js: `async-sum` and `retry` have the same solutions as `async-js/.../async-sum` and `retry-util`.
- **Fix:** rebuild the core around:
  - a JSON file store written with `fs/promises` (atomic write and rename);
  - `stream.pipeline` over a real file with a line splitter;
  - a 20-line `http.createServer` before Express;
  - SIGTERM graceful shutdown;
  - `node --test`.

  Cut `async-node`.

**A-09 (P2). The track is a version behind on React and Express.**
- **Evidence:** the grader runs `react@^18.3.1` and `express@^4.21.2`. A prompt says "In real Express 4…". No React 19 API appears (`useActionState`, `useOptimistic`, form actions, ref as a prop). Express 5's native async error forwarding is mentioned only in an explanation (`quiz-async-errors`).
- **Fix:** upgrade the grader deps and revise `express-api/error-responses` and `react-state/controlled forms`. Add one React-19 forms lesson.

**A-10 (P2). Sequencing: TypeScript is taught early, then dropped.**
- **Evidence:**
  - ts-apps (order 7) `modeling/api-types` maps "database rows, DTOs and API responses, converting snake_case", and `runtime-validation` validates endpoint bodies. HTTP is course 9 and SQL course 11.
  - errors-modules (5) maps errors to HTTP statuses before HTTP is taught.
  - After ts-apps, courses 8–11 and 15–16 are 100% JS (react-ts is the only TS consumer), so TS decays over six courses.
- **Fix:** keep ts-basics at 6. Move ts-apps' modeling module to after sql-data as "TypeScript on the server", and author the express/sql/fullstack core in TS (the type-check engine exists).

**A-11 (P2). Worked examples and fading never reach the guided path.**
- **Evidence:** the core exercise types across the 16 courses are quiz, output, code, spot (2) and written (3). No steps, Parsons, fill or match exercise is ever core. Each course's 12 `worked-examples` steps sit in the optional Practice Lab after the systems-view. Practice Labs are 1,684 exercises (33% of the track): the same six-lesson template sixteen times, all optional, and all blocked by course rather than interleaved.
- **Why it matters:** for novices, worked examples followed by completion problems are the most efficient format, and here they are hidden.
- **Fix:** give each lesson a faded sequence as its core: steps (worked) → fill (partial) → code (full). Pool the lab items into a cross-course interleaved review.

**A-12 (P2). Repetition is unplanned.**
- **Evidence:**
  - 190 exported function names are re-taught in two or more foundations courses.
  - `makeAdder` is core in js-fundamentals, functions-deep and errors-modules.
  - Closures get three lessons; immutable list updates get three (arrays-objects `immutability-patterns`, react-fundamentals `events-and-updates`, react-state `immutable-updates`).
  - `matchRoute` is taught in express-api `routing` and is fullstack-crud core.
  - Duplicate-solution pairs include `once` (functions-deep, errors-modules, express-api) and `toggle-item-immutable` / `toggle-todo`.
- **Fix:** keep one owner lesson per mechanism. Turn later occurrences into explicit "retrieve from course N" warm-ups (spaced retrieval, labelled as such) or cut them.

**A-13 (P2). errors-modules is incoherent, and its ESM exercises are trivia.**
- **Evidence:** module 2 is "Modules, Closures, Dates & Regex". Dates and regex already have electives (17, 22). ESM core includes `export-named-constant`: "Export two named constants `APP_NAME` 'bootforge' and `MAX_USERS` 50". The single-file grader cannot practice importing between files, resolving paths, or `"type": "module"`.
- **Fix:** cut `closures-for-encapsulation`. Move `dates` and `regex-basics` to the electives. Salvage WIP `error-causes` (`new Error(msg, { cause })`). Defer ESM practice until multi-file exercises exist (fable52 E5).

**A-14 (P2). Some core exercises are trivia or transcription.**
- **Evidence:**
  - `http-rest/http/status-codes/status-text` (13-entry lookup table; "Typing this table out once is also the best memorization drill there is") and `is-server-error`. There are also 10 `pick-*` quizzes in that lesson.
  - `sql-data/.../schema-design` core (`create-notes`, `default-zero`, `fk-basic`) dictates every column and constraint ("`balance_cents INTEGER NOT NULL DEFAULT 0`"), so the design lesson never asks for design.
- **Fix:** replace them with "pick the status for these 6 scenarios" and "here is a requirements paragraph; write the schema", graded by behavioural probes (the tests already insert and violate rows).

**A-15 (P2). Cancellation core teaches a bespoke protocol.**
- **Evidence:** `async-js/patterns/cancellation` (WIP) core is `make-cancel-token`, `link-tokens` and `poll-cancellable`, all built on a custom token. `abortable-delay` and `cancellable-fetch` (AbortController) are extras.
- **Why it matters:** the job uses `AbortSignal`, which fetch, Node streams, timers and `AbortSignal.timeout`/`any` all take.
- **Fix:** make AbortController core and the token protocol extra.

**A-16 (P3). Systems-view lessons are beginner-path noise.**
- **Evidence:** 16 lessons of 446–758 words with about 315 optional exercises (consistent hashing in course 1, the outbox pattern in course 15). They are good prose but sit off-goal.
- **Fix:** move them to the system-design track, or collapse them under "Going further". Keep at most 5 exercises each.

**A-17 (P3). Prose and polish.**
- `quiz-const-reassign` says reassignment is "never silently ignored in modules", which implies sloppy mode might ignore it. It throws in both modes.
- react-ts repeats a 60-word "Two kinds of exercises" banner at the top of all 10 lessons, including systems-view.
- 279 output exercises share the prompt "Read the code below and predict exactly what it prints."
- Money is formatted with `toFixed` everywhere; `Intl.NumberFormat` is never shown.

**A-18 (P2). Status of the wave-11 WIP.**
- **Built and served:** 16 lessons and 278 exercises, adding about 80 core exercises (about 6 hours) to courses 1, 4, 6 and 7.
- **Wired into a course but missing from the build:** `06-ts-basics/ext-unions.mjs` (4 lessons). Regenerating ts-basics would add them silently.
- **Not wired:** `arrays-2`, `higher-order-2`, seven `05-errors-modules/ext-*` files (2 of them, `ext-cross-field` and `ext-fingerprinting`, fail to import: "missing title in merge-field-errors" / "normalize-message"), and `runtime-2`.
- **Stubs:** `ext-modeling.mjs` (`[]`) and `practice-lab-2.mjs` (`{}`).
- The CONTENT_GUIDE diff adds 24 concept ids for ~38 courses that will never exist.

Per-file verdicts are in section 3, under CUT.

## 3. Recommendations

### CUT
| Item | Effort | Impact |
|---|---|---|
| WIP, drop: `values-extra` numbers-precision and strings-toolkit (move 2–3 exercises into existing lessons as extra); `control-flow-extra` nested-loops; `promise-anatomy-2` (deferreds and state probes are library-author material); `ext-annotations` tuples-2 and function-overload-thinking; `ext-unions` modeling-small-shapes; `generics-2` generics-2 and typed-transformations; `arrays-2` grids-2d; all of `higher-order-2` except comparator-combinators (callback-contracts, template-tags, and function-tables, which duplicates the dispatch table); `ext-fingerprinting`, `ext-result-pipelines`, `ext-robust-parsing`, `ext-cleanup` (hand-rolled disposers, no `using`); `runtime-2` url-toolkit-2, binary-data-2 and text-encoding-2; the stubs `ext-modeling` and `practice-lab-2` plus their imports in `06-ts-basics.course.mjs`; the 23 unused concept ids in CONTENT_GUIDE; archive `elihandoff/w11*`, `wave11-briefs.md` and `w11a-dump.txt` (formally cancel the 28,400-exercise plan) | S | Keeps the core path from growing by about 6 h of low-value material; restores a clean tree |
| errors-modules `closures-for-encapsulation`; move `dates` and `regex-basics` to electives 22 and 17 | S | Removes the third round of closures; keeps the course coherent |
| node-core `async-node` (duplicate of async-js) | S | −19 redundant exercises |
| http-rest `status-text`, `is-server-error` and the 10 `pick-*` quizzes | S | Less trivia |
| About half of the ~150 react-fundamentals simulation code drills (`make-heading`, `make-link`, … `compile-*`) | M | Less confusion between simulation and real React |
| Practice Lab template: keep recall-deck and worked-examples per course; pool Parsons, fill and match across courses | M | −about 750 blocked drills, better interleaving |

### MERGE / RESTRUCTURE
| Item | Effort | Impact |
|---|---|---|
| WIP salvage, merged into the owning lessons rather than added as new lessons: `conversions` (keep as a lesson; form strings → numbers is core), `accumulator-patterns` + `early-exit` (fold into `loops` as extra), `await-pitfalls` (keep as core; the best WIP lesson), `cancellation` (keep, flip to AbortController core), `ext-annotations` optional-and-readonly (keep), `callback-types` (merge), `ext-unions` unknown-and-any (keep as core) and const-enum-patterns (keep; `as const` beats `enum` under Node type stripping), narrowing-2 (merge into narrowing as extra), `generics-2` branded-types (extra), `arrays-2` modern-array-methods (keep as core; `toSorted`/`with`/`at`/`findLast`) plus sorting-craft merged with `higher-order-2` comparator-combinators into one lesson, flatmap-and-from (merge into array-patterns), `ext-error-causes` (keep), `ext-invariants` (merge into defensive-coding as extra), `ext-cross-field` (finish: fix the missing title, then move to http-rest request-validation), `runtime-2` timers-and-clocks (merge into node-core). Then regenerate and validate courses 1–8 one at a time | M | Gets the WIP's real value (modern APIs, async pitfalls) for about +25 core exercises instead of +80 |
| Move ts-apps `modeling` (discriminated unions stay) to after sql-data as "TypeScript on the server"; author express-api, sql-data and fullstack core in TS | L | TS stays in use through the backend courses |
| Rebuild fullstack-crud around `task-api` + `task-web`: current lessons become support and extra; core = project steps | L | The first real end-to-end app |
| engineering-practice `projects` lesson → link to `bf` projects instead of a self-graded written brief | S | Verifiable evidence |

### FIX
| Item | Effort | Impact |
|---|---|---|
| Restore the HEAD `async-js.json`; validator rejects empty AUTO outputs (A-01) | S | Unblocks 2 core lessons |
| scrypt + `timingSafeEqual` + HMAC in fullstack auth (A-02) | S | Removes a harmful practice |
| Quiz distractor rewrite + rank-distribution validator (A-03) | M | Retrieval and the skill check become honest |
| Reject explicit `any`; add `typeTests` to ts-basics/ts-apps core; untyped starters (A-04) | M | TS courses teach types |
| Lesson 0 and a first-hour rewrite; `const`/`let` predict/fix core (A-05) | S | First impression and retention |
| schema-design: requirements-to-schema core (A-14) | S | Teaches design |
| Prose defects (A-17); remove the react-ts banner repetition | S | Polish |
| Grader to React 19 / Express 5; revise error-responses (A-09) | M | Currency |

### ADD CONTENT
| Topic | Where | Effort |
|---|---|---|
| "Workbench": git init/commit/branch, npm and package.json scripts, `.env`, `node --watch`, `node --inspect` (pull 3 lessons from courses 43–44) | Before course 8, core | M |
| fetch client: `response.ok`, JSON errors, `AbortSignal.timeout`, retry on 429/503 | http-rest, core | S |
| Cookies and sessions (HttpOnly, SameSite), CORS preflight, CSRF in one lesson | http-rest or express-api | M |
| Real Node: fs/promises JSON store, `pipeline`, `http.createServer`, graceful shutdown | node-core (A-08) | M |
| Writing tests: `node:test` + assert in functions-deep; API tests over real HTTP in express-api | Core | M |
| Indexes and `EXPLAIN QUERY PLAN`; a "Postgres differences" note (identity columns, `timestamptz`, `ILIKE`) | sql-data | S |
| React Router basics (routes, params, links); React 19 form actions; a TanStack Query concept lesson | react-state / react-ts | M |
| Semantic HTML forms, labels and `aria-invalid` before React (pull from 28/35) | Before course 12 | M |
| `Intl.NumberFormat`/`DateTimeFormat` for money and dates | js-fundamentals strings | S |

### NEW FEATURES
| Feature | Effort | Impact |
|---|---|---|
| Put projects on the path: Today offers `task-api` after course 11 and `task-web` after 15; course completion requires the project | S | Transfer to real work |
| "Will it compile?" exercise type graded by the existing type-check worker (predict compile / no compile, then see the TS error) | S | Fast TS intuition |
| Multi-file exercises (fable52 E5) to unlock ESM, real Node modules, and API + client | L | Removes the single-pure-function ceiling |
| Validator checks: empty AUTO output, quiz rank distribution, core exercise using an identifier first taught later (a list of first-taught concepts per lesson) | M | Prevents A-01/A-03/A-05 recurring |
| Cross-course interleaved review session (mix core items from 3+ earlier courses) | M | Real spacing and interleaving |

### NEW TEACHING METHODS / LEARNING STYLES
| Method | How, here | Effort | Impact |
|---|---|---|---|
| Worked-example fading as the core shape | steps → fill → code per lesson (A-11) | M | Highest for novices |
| Predict-then-run | Output exercises: after predicting, step through the existing build-time trace viz (`_viz.mjs`); today only 35 lessons app-wide have one | S | Better mental models of the event loop and closures |
| Explain-back | One-sentence "why" after each core code pass, self-checked against a rubric (the written type exists) | S | Self-explanation effect |
| Mini-project per course (60–90 min, CLI-graded): receipt CLI (1), inventory report (2), rate-limited fetcher (4), JSON-file store CLI (8), notes API (10), blog schema (11), todo UI (12–13) | Reuse the `bf` CLI and project format | L | Integration practice every course |
| Bug hunt per course using the `spotFix`/`hunt()` helpers from read-js | 1 hunt lab per foundations course | M | Code-reading skill inside the core |

## 4. Top 10 (ranked)

1. **A-01:** restore the HEAD async-js build; make the validator reject empty outputs. (S)
2. **A-02:** replace sha256 password storage with scrypt in fullstack-crud. (S)
3. **A-06:** put `task-api` on the path, build `task-web`, and rebuild the capstone around them. (L)
4. **A-03:** fix the quiz tell in both directions; add a validator rank check. (M)
5. **A-04:** reject explicit `any`; add `typeTests` and untyped starters in ts-basics/ts-apps. (M)
6. **A-18:** decide the WIP: salvage about 12 lessons into owner lessons, drop the rest, archive the plans. (M)
7. **A-07:** add fetch client, tests, Workbench (git/npm), and cookies/CORS to the core path. (M–L)
8. **A-05:** rewrite the first hour; add lesson 0. (S)
9. **A-08:** make node-core real Node. (M)
10. **A-11:** make faded worked examples the core shape; interleave the labs. (M)

## 5. What works well and must not be cut

- **Real-HTTP Express core** (`http-first-routes`, `http-todo-create-read`, `http-todo-update-delete`, `http-request-id-and-log`, `http-maintenance-gate`). They teach 201 + `Location`, PATCH presence semantics, `finish`-event logging and middleware order, with failure explanations that name the common wrong answer.
- **Real React core:** `email-form-controlled`, `signup-form-touched`, `score-two-updates`, `document-title-hook-restore`, and `user-profile-stale-response` (the per-effect `ignore` flag). Their Testing Library tests query by role and name, so they teach accessibility as a side effect.
- **react-ts typeTests** (`button-or-link-props`, `generic-list-props`, `patch-dto-types`): `@ts-expect-error` plus `Expect<Equal>` is the right model for all the TS courses.
- **SQL on real `node:sqlite`:** `output-left-join-count` (`COUNT(*)` vs `COUNT(p.id)`), `deduct-stock` (a guarded single-statement decrement), `with-transaction`, and `sql-todo-repo` with a hostile title.
- **async-js core:** in-flight counters that prove parallelism deterministically (`parallel-squares`, `fix-load-profiles`). Also the WIP `await-pitfalls`.
- **engineering-practice tickets** (`reopen-task`, `zero-stock`, `invoice-total`) and its review rubrics.
- **CRUD framing from lesson 3 on** (integer cents, `menuLine`, `toNumberStrict`), and the core-tier mechanism itself, which keeps the foundations path to about 47–53 hours.
- **Recall-deck flashcards:** accurate, non-trivial content (for example `card-idempotent`, `card-allow-list`). Keep them as the review pool.

## 6. Coverage statement

- **Scripted (all 16 courses; 280 lessons; 5,073 working-tree exercises, plus the 4,795 HEAD exercises for comparison):** tiers applied with `server/tiers-core.mjs` and titles with `titles-core.mjs`. Checks covered counts by type, tier, difficulty and course; empty expected outputs; missing tests; duplicate prompts and solutions; quiz length rank; outdated or risky terms; topic coverage; real-API usage; function names re-taught across courses; and time estimates. The scripts are in my private scratchpad: `dump.cjs`, `checks.cjs`, `quiztell.cjs`, `apis.cjs`, `topics.cjs`, `dupnames.cjs`, `minutes.cjs` and `wip.mjs`.
- **Read in full:** every lesson title, goal and heading in scope; the opening ~330 characters of every non-lab explanation; the full explanations of `js-fundamentals/values/primitive-types`, `functions/declaring-functions`, `functions/systems-view` and `fullstack-crud/api-patterns/auth-tokens`; HANDOFF wave-14 block, fable52 README/01/06, `tiers-core.mjs`, `titles-core.mjs`, the head of `w11-master-plan.md` and `w11-plan-review.md`, `wave11-briefs.md`, and the WIP source diffs.
- **Deep-read core exercises (50 lessons):**
  - js-fundamentals: variables, primitive-types, numbers-math, strings, conversions, conditionals, accumulator-patterns, scope-basics
  - arrays-objects: iteration-methods, immutability-patterns
  - functions-deep: closures, this-and-methods
  - async-js: the-event-loop, await-pitfalls, cancellation, parallel-vs-sequential
  - errors-modules: custom-errors, esm-imports-exports, dates
  - ts-basics: interfaces-and-object-types, narrowing, function-overload-thinking
  - ts-apps: generic-constraints, runtime-validation, branded-types (plus prompts only for built-in-utility-types, discriminated-unions, api-types)
  - node-core: process-and-env, streams-concepts
  - http-rest: status-codes, request-validation
  - express-api: handler-basics, crud-handlers, middleware-chain
  - sql-data: joins, schema-design
  - react-fundamentals: elements-and-jsx, components-and-props, controlled-forms-logic
  - react-state: usestate-semantics, effects-thinking, fetch-lifecycle
  - react-ts: typing-props, generic-components, forms-typed
  - fullstack-crud: auth-tokens, sql-crud-integration, transactions-and-consistency, capstone-drills
  - engineering-practice: debugging, reviews, projects
- **Sampled:** about 30 practice-lab items (js-fundamentals fill-in, http-rest recall deck); 7 auth and Express quizzes.
- **Executed:**
  - Scratch server on port 8111 with temp data (killed afterwards): 4 TS submissions and 2 output submissions graded through `/api/grade` and `/api/grade-output`.
  - All 20 WIP source files imported to list their lessons; 2 fail to import.
- **Not done:** no full validate or `npm test`; no regeneration; the WIP lessons that are not built were not validated (import only); the UI was not exercised.
