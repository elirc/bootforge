# 04: Five-seat adversarial review (2026-11-12)

> **Status 2026-11-13:** Wave A, all 13 content errors, most of Wave C, the new formats, the retirement plan, track and path changes, and courses 74–75 are implemented. Wave B is partly in code but not yet validated. Waves D and E content and the project workspace are not started. See the wave 15 section of `elihandoff/HANDOFF.md` for exactly what is done, how well each part is verified, and the gate-recovery steps.

Five independent reviewers each took one seat and audited it read-only. All of them used scripts over every exercise in `content/build`, and three ran deliberately wrong answers through the real graders. The lead then re-checked the headline claims against the code before writing this summary. The full seat reports are in `report/council-2026-11/`.

| Seat | Scope | How it checked |
|---|---|---|
| 1 Core content | Courses 1–16 (4,727 exercises) | Read all 168 teaching lessons; deep-read 160 exercises; ran 1,274 operator mutants and 166 SQL mutants through `gradeCode` |
| 2 Specialty content | 41 courses: electives, frontend, backend, tooling, projects, CRUD craft, code reading (7,499) | Read 164 exercises and 387 claims; TF-IDF overlap between courses; ran wrong solutions through the grader |
| 3 Design and interviews | 16 courses: 29–32, 51–62 (3,270) | Read about 190 exercises; checked about 200 numeric and technology claims; ran brute-force solutions against the interview tests |
| 4 Product and UX | Every feature, client and server | Read the code; probed a scratch server whose data was kept apart from the real `progress.db` |
| 5 Pedagogy and assessment | Whole catalog (15,496) | Gamed 288 code exercises and every interactive exercise with a zero-knowledge attacker; measured answer tells and the format mix |

## Bottom line

**The prose is accurate. The measurement layer on top of it is not trustworthy.**

All five seats arrived at this separately. The lesson text is good: across roughly 800 claims checked by hand, only a handful were wrong. What a green check means is the problem:

- **Code tests are beatable.**
  - About 18% of plausible one-token bugs pass. About 35–40% of code exercises accept at least one wrong solution, and d3 challenges are the worst (68%).
  - 91% of "return a new value" exercises accept a solution that mutates its input.
  - 56% of code exercises show every input and expected output before the first submit, so a lookup table passes 98% of sampled `fnEx` exercises.
  - TypeScript is never type-checked.
- **Every click-based format can be solved blind** from the grader's feedback: quiz, spot the bug, matching, steps, Parsons. These 7,000 exercises are still recorded as *independent* with full XP.
- **Multiple choice can be gamed.** The correct option is strictly the longest in **70.9%** of quizzes in courses 1–69. In design checkpoints it is up to 97%.
- **Reviews hand you the answer.** Reopening a solved exercise pre-fills your last passing answer, so one click clears a review and pays +5 XP.

**Fix measurement before adding any more content.** A catalog of 15,500 exercises whose checks can't be trusted is worth less than 10,000 whose checks can.

The second theme is **too much, in the wrong shape**:

- **Padding.** Practice Labs are 27–43% of every track, built from one template. "Systems view" lessons repeat the design track in beginner courses. Near-identical drills sit in the same lesson.
- **Fragmentation.** There are 16 design and interview courses, which seat 3 would cut to 9.
- **Thin where it matters.** The job-ready path has no CSS, DOM or accessibility course. The guided projects are drills, and the tool courses build JavaScript *models* of the tools instead of using the real ones (Express, React, the DOM, CSS) that are already installed.

## Verified by the lead

These were re-checked directly before this report was written:

- **Last answer restored on reopen:** `client/src/components/ExercisePanel.tsx:226-229` restores the last submission's answer and result into the editor.
- **Review banner hidden on solved exercises:** `client/src/pages/LessonPage.tsx:173` shows the review banner only when `status !== 'solved'`.
- **Attempts ignored:** `server/db.ts:95`, `recordSolve`, sets mastery from hints and reveals only.
- **Wrong quiz answers explain nothing:** `server/index.ts:259` returns "That answer does not satisfy the prompt. Try again."; the explanation is sent only on a pass.
- **Written grading needs every box:** `server/learning.ts:349`, `gradeWritten`, requires every rubric box, Senior-bar items included.
- **No type checking:** `server/grade-core.mjs:57,124` runs only `esbuild.transform`, so no type check ever happens.
- **Longest-option tell:** recomputed at 1,110 of 1,565 quizzes, 70.9%.
- **Open redirect:** `new URL('/\t/evil.example', 'https://app.example/login')` gives `https://evil.example/`, and the `safe-redirect` reference solution accepts that input.
- **Password hashing:** the `fullstack-crud` `auth-tokens` lesson teaches `sha256(salt + ':' + password)`.

## Confirmed content errors (fix now; each is a small edit)

| # | Where | Problem | Fix |
|---|---|---|---|
| 1 | `fullstack-crud/api-patterns/auth-tokens` lesson, plus `hash-password`, `verify-password`, `parsons-verify-password`, `spot-verify-new-salt` | Teaches salted SHA-256 with `===` for password storage. This contradicts node-core's own warning. | `crypto.scryptSync` plus `timingSafeEqual` |
| 2 | `security-auth/.../safe-redirect` (plus its flashcard and Parsons) | `"/\t/evil.example"` passes the check and is an open redirect, yet the explanation calls it "the whole fix" | Reject control characters, or resolve with `new URL` and compare origins |
| 3 | `security-auth/.../verify-csrf` | The reference uses `===` on the HMAC token | Length check, then `timingSafeEqual` |
| 4 | `security-auth/.../constant-time-equal`, `api-integrations/.../verify-webhook` | Accept `a === b`, the exact bug they teach against | Add a source check for `timingSafeEqual` or for no early return |
| 5 | `interview-concepts/.../worked-csrf` | Says the server sets `Cookie:` | `Set-Cookie:`. Also note that Chromium has defaulted cookies to `SameSite=Lax` since 2020. |
| 6 | `system-design-crud/schema-evolution/expand-contract`, `step-safe`, `match-step-safety` | "Adding an index is safe". Course 55 uses exactly this as an outage story. | A plain index is code-compatible but needs `CONCURRENTLY` on a large Postgres table; a unique index is a constraint change |
| 7 | `react-fundamentals/.../rendering-lists` | "The key is just a prop" | `key` is reserved and React consumes it; components never receive it |
| 8 | `react-patterns/boundaries-suspense/suspense-loading`, `card-throw-promise` | Teaches throwing a promise as the way app code suspends | `use(promise)` in React 19 or a Suspense-enabled library; error boundaries are class components |
| 9 | `read-node/.../quiz-status-script` and the `rest-handlers` lesson | "204 because DELETE is idempotent". http-rest says the opposite. | Idempotency is about state, not the status code; 204 and 404 are both valid |
| 10 | `deployment-ops/.../card-exit-137` | Leaves out OOM kills | 137 = SIGKILL: usually an OOM kill or a grace-period overrun |
| 11 | `express-api/.../middleware-chain` (`runChain`) | The model breaks on async middleware, but the lesson calls it "real Express muscle memory" | Say that `next` can be called asynchronously; see roadmap B4 |
| 12 | `node-core/.../streams-concepts` | "The sandbox has no filesystem". That is false. | Remove the claim and use real `fs` |
| 13 | Minor | The const-reassign quiz implies sloppy mode differs; "consistent hashing" is used for stable bucketing; `useCallback` is called a "factory"; "disk seek ~10 ms" with no NVMe figure | Reword |

## Roadmap, in priority order

Effort: S is about a day, M is days, L is weeks. Retire exercises with a hidden flag rather than deleting them, because progress is keyed by exercise id.

### Wave A: honest mastery. Mostly engine work; highest return.

| # | Change | Seats | Effort |
|---|---|---|---|
| A1 | **Reopening a solved exercise shows the starter, not your last answer.** Keep the old answer in history behind "show my previous answer (counts as assistance)". | 4 | S |
| A2 | **First try required for "independent" on closed formats** (quiz, spot, match, steps; at most 2 submissions for Parsons and fill). Otherwise a new `retried` mastery: half XP, plus a 1-day review. Code keeps unlimited runs. | 4, 5 | S–M |
| A3 | **Stop the grader feedback leaks:** match rejects duplicate values and gives no per-row result until every row is filled; no line index in Parsons after attempt 2; spot says "you selected N, the bug count is K". | 5 | S |
| A4 | **Explain wrong answers.** Show the explanation after the first miss, marked as assistance. Then add per-option `why[]` to quizzes and checkpoints. | 4, 5 | S, then M |
| A5 | **Fix the review banner condition, and hide Hint and Reveal in Skill check.** Today a reveal there permanently caps the exercise at assisted. Lock the check after one submission. | 4, 5 | S |
| A6 | **Written grading:** pass when every Mid-bar item is ticked and report Senior as a level. Scale the minimum length to the requested answer size. Show the reference only after submission. | 3 | S |
| A7 | **Incentives:** flashcards pay 0–1 XP; refresh passes pay +2; the daily goal becomes "clear today's queue" or minutes instead of XP; a streak day needs a gradable pass; drop the Explorer-5 badge and add retention badges. | 4, 5 | S |

### Wave B: tests that pin the contract

| # | Change | Seats | Effort |
|---|---|---|---|
| B1 | **`fnEx` deep-freezes its arguments by default** (opt out with `mutates: true`). Closes the 214 of 235 mutation passes with no change to exercise ids. | 1, 5 | S |
| B2 | **Hidden held-out cases plus property tests.** Show 1–2 example cases and name the rest by property, not values. Add seeded random inputs compared against the reference solution. | 5 | M |
| B3 | **Mutation gate in the build** (`tools/mutants.mjs`): new or edited exercises need 0 surviving mutants that aren't allow-listed; old courses get a per-course report. Then retrofit boundaries, rounding, `.trim()` and copy checks, starting with the d3 challenges. | 1, 5 | M |
| B4 | **SQL seeds:** insert rows in shuffled order (fixes about 60 ORDER BY gaps); give every join seed a parent with zero children; add an insert-NULL test for every NOT NULL constraint. | 1 | S |
| B5 | **Type-check TypeScript exercises** with `createProgram` in strict mode, plus optional `@ts-expect-error` type tests. Start with about 120 generics and narrowing exercises. | 1 | M |
| B6 | **Interview coding:** add a hidden n=10⁵ test per problem, plus a graded "state the complexity" checkpoint. | 3 | S–M |
| B7 | **Answer tells:** script-move the "— because…" clauses out of correct options and into explanations; that fixes most of the gap. Then extend the validator cap to every course and to steps checkpoints, also cap "strictly shortest" (courses 70–73 overcorrected to 32%), and replace strawman distractors with named misconceptions. Order: courses 3–15, then the 55–62 checkpoints, then 17–28. | 1, 2, 3, 5 | M–L |
| B8 | **Validator floor for d2+ exercises:** at least 2 hints, at least 3 tests, at least 2 distinct expected values. The id lists are in `council-2026-11/weak-test-ids.txt`. | 5 | M |

### Wave C: one clear daily flow

| # | Change | Seats | Effort |
|---|---|---|---|
| C1 | **"Today" as the home screen:** deduped due reviews, then one shakiest-skill mini-drill, then the next lesson on your path. Absorbs Daily review, the Due mode, the dashboard links and the daily goal. Built from existing data. | 4 | M |
| C2 | **Navigation becomes Today · Courses · Practice · Progress · Notes.** Merge Study modes into Practice as a format filter, and Stats with My learning into Progress. Cut the "Due" and "Anything" practice modes; move Playground and Settings to an overflow menu. | 4 | M |
| C3 | **Placement and test-out:** an onboarding Skill check (two first-try probes per lesson, fill and output included) marks lessons `tested_out`; paths skip them and the scheduler seeds refresh reviews. | 4, 5 | M |
| C4 | **"Complete" means learned:** teaching lessons at ≥80% with the d3 challenge solved; labs and variants become "mastery extras"; path progress is counted in lessons. Today the job-ready path needs 6,981 exercises at 100%. | 4, 5 | M |
| C5 | **Scheduler:** stop preferring quizzes as review probes (prefer output, fill, code); use an interval ladder of 2→7→21→60→150 days and retire a unit after two long clears; after 3 misses on a unit, send the learner back to the lesson. Today's 30-day cap means about 45 reviews a day for someone who finishes the catalog. | 5 | M |
| C6 | **Interleaving without migrating ids:** the lesson view injects 2–3 lab items tagged to that lesson. This replaces the earlier plan to move lab exercises (an id migration), which wave 14 vetoed. | 5 (over 1) | M |
| C7 | **Search:** build the index once, score on word boundaries, return courses first, collapse variants, and open it with Ctrl+K. Store the chosen path server-side so it survives export. Count reviews by target exercise. Add a restore-from-backup button. | 4 | S–M |

### Wave D: restructure and cut (roughly 3,000–3,700 exercises hidden, none deleted)

- **Spine (seat 1):**
  - Merge the near-identical drill clusters into table-driven exercises (for example 7 one-test `handler-*` exercises, 6 single-action reducers, about 40 element-builder drills).
  - Relabel about 500 one-line "d2" exercises as d1.
  - Cut systems-view lessons from about 20 exercises to about 8 per course.
  - Cut lab flashcards from 25 to 12 per course.
  - Replace `closures-for-encapsulation` (closures is taught three times) with **ESM ↔ CommonJS interop**.
  - Spend the freed space doubling the hard lessons: event loop, effects, joins, `this`, generics, middleware.
- **Specialty (seat 2):**
  - Dissolve the "Electives" track.
  - Merge authentication from security-auth into auth-flows, and rewrite 20 as **browser and web security** (CSP, CORS, headers, clickjacking, SSRF).
  - Move realtime-events' job-queue module into background-jobs, and design-patterns' data-access module into data-access.
  - Remove sql-advanced's GROUP BY re-teach and the bisect taught twice.
  - Move code-reading (53) into the code-reading track.
  - Add **web-a11y-html and css-layout to the job-ready path**.
  - Make project-inventory and project-blog extensions of the task API project, or cut them.
- **Design (seat 3):** 16 courses become 9:
  - D1 Building Blocks
  - D2 Interview Method
  - D3 Case Library (24 cases in the shape cold prompt → attempt → reveal → follow-ups)
  - D4 Distributed Data
  - D5 Decisions & Evolution
  - D6 Production & Security
  - I1 Coding
  - I2 Concepts
  - I3 Behavioral (new)

  Delete about 400 exercises where the learner just transcribes a rule or formula from the prompt. Reorder the mock loops so the reference answer comes *after* the attempt.

### Wave E: use the real tools, and build things

| # | Change | Seats | Effort |
|---|---|---|---|
| E1 | **Grade against real libraries already in `node_modules`:** Express (in-process injection), `react-dom/server`, real `fs/promises` and streams. One resolver change in the grader. Keep the plain models as the first lesson only. | 1, 2 | M |
| E2 | **Browser-graded CSS and DOM:** render the learner's HTML and CSS in a sandboxed iframe and check layout with `getBoundingClientRect` and `getComputedStyle`. Flip the git and Docker courses so the learner writes commands and the existing models grade them. | 2 | M–L |
| E3 | **Cumulative project workspace:** multi-file tree, a `node --test` runner, milestone N+1 starts from your accepted milestone N, a hidden integration suite at the end, and "export my repo" as a zip. This grows out of the Playground. It needs the deferred grader resource limits first. | 2, 4, 5 | L |
| E4 | **Spot + fix, and write the failing test, then fix:** convert the best of the 1,411 click-only debugging items using the existing `spotFix`, `fixEx` and `hunt()` helpers. | 5 | M |

## New content, ranked across seats

1. **Browser and web security** (the rewrite of course 20). CSP appears in 3 exercises, CORS has no lesson, and SSRF is senior-only.
2. **Behavioral interviews** (new course I3): a story bank, leveling signals, follow-up trees, timed spoken answers recorded locally.
3. **Real Express, React hooks and Node I/O in the spine:** async handlers, error middleware, Express 4 vs 5; `useRef`, `useContext`, custom hooks; `ReactNode` and event types; `fs/promises`, streams, `node:http`; a browser `fetch` client with `response.ok` and `AbortController`.
4. **Postgres hands-on through PGlite** (Postgres in WASM, runs in the grader): `RETURNING`, JSONB, `EXPLAIN ANALYZE`, isolation levels, `FOR UPDATE SKIP LOCKED`, full-text search. In SQLite: indexes and `EXPLAIN QUERY PLAN`, upserts, soft delete, N+1.
5. **Shipping LLM features in a CRUD app** (not in the old backlog): calling a model from the backend, streaming to the UI, schema-validated structured output, prompt-injection boundaries, cost and latency budgets.
6. **Time zones and i18n:** IANA zones, wall-time recurrence, `Intl` formatters, plural rules. The dates course is UTC-only today.
7. **Advanced TypeScript:** `satisfies`, mapped and conditional types, `infer`, branded ids, types inferred from schemas.
8. **Interview-coding gaps:** trees and BSTs, backtracking, tries, union-find, Dijkstra; "practical round" exercises built from `hunt()`; a link to course 71 for AI-assisted rounds.
9. **Observability and notifications:** structured logs, request ids, OpenTelemetry basics, alerts; email delivery, preferences, bounces.
10. **Smaller additions:** modern immutable array methods (`toSorted`, `with`, `structuredClone`, `Object.groupBy`), Playwright and Core Web Vitals, presigned uploads, Docker Compose for local dev, React 19 callouts in course 37.

## New teaching methods and formats

Every format below can be graded locally and deterministically unless noted.

- **Estimate** (`type: 'estimate'`): a timed Fermi estimate. Free-text assumptions, then a number and a unit. Pass within 2x; "right order of magnitude" within 10x.
- **Diagram** (`type: 'diagram'`): a design canvas. The learner places fixed-palette nodes and sync or async edges, and assertions check the graph (writes reach the primary, the slow call is behind a queue). The existing `serialAvailability`, `criticalPath` and `findBottleneck` functions score the learner's own diagram.
- **Interview** (`type: 'interview'`): a scripted interviewer. The learner picks clarifying questions, and only the right ones reveal the numbers. Pushback branches have equal-length options, and constraints change mid-session. Scored on course 55's dimensions. The content in courses 61 and 62 maps onto it almost directly.
- **Calibration:** grade three pre-scored sample answers to the same prompt, and pass within ±1 per dimension of the reference. This turns self-assessment into a measurable skill.
- **Mutation-killing drill:** add tests until a listed set of mutants dies (for testing-quality and testing-apps).
- **Error-message reading:** read a real stack trace or TS error captured at build time, and name the file, the line and the value that was undefined.
- **Refactoring kata with a behaviour lock:** keep the hidden characterization tests green and meet static metrics checked by parsing the code.
- **Faded worked-example ladder:** steps, then 1, then 2, then all lines blanked, then a blank-slate code exercise, generated from existing solutions.
- **Pre-test before reading:** two probes before the lesson text, with no penalty. Uses the existing probe path.
- **Typed-recall flashcards:** type the answer before the flip and grade it with `blankMatches`. Converts 1,489 self-rated cards.
- **Timed fluency sprints, and a timed mock loop session:** a design case, a follow-up tree, a behavioral answer and a coding problem, ending in one scorecard.
- **Code review of a diff:** select the lines that need comments and classify each issue.
- **Teach-back, done honestly:** the learner writes the explanation, but only three auto-graded transfer probes count toward mastery.
- **Other features:** a mastery map (modules × lessons, coloured by state), a weekly review page, Anki export, and an "Ask for help" button that builds a prompt and copies it to the clipboard (counted as assistance; no network).

## Where the seats disagreed, and the call

- **Interleaving.** Seat 1 wanted to move lab exercises into lessons, which needs an id migration. Seat 5 wanted the lesson view to inject them by id. **Go with seat 5:** the same learning benefit with no migration.
- **How much to cut.** Seat 1 proposed about 600 exercises, seat 2 about 1,500 and seat 3 about 1,640. These don't overlap, so the total is about 3,700, roughly 24% of the catalog. **Hide them, don't delete them,** and do it *after* Wave A. Otherwise the cut removes evidence of what learners actually solved.
- **The tell rewrite versus test retrofits.** Seat 1 ranks the test fixes (B1–B5) ahead of the tell rewrite. Seats 2 and 5 rank the tells as high. **B1 and B7's clause-move script are both cheap, so do them together.** The full distractor rewrite can follow.
- **Self-assessed formats.** Seat 3 wants written exercises made more central to design; seats 4 and 5 want self-rated work to stop paying. These are compatible: keep written work, keep it out of streaks and "verified" counts, and make calibration (graded) the part that counts. (Wave 15 stopped paying XP for flashcards, which take one click. Written answers keep their XP, because they need real writing and a minimum length that now grows with the rubric.)

## What the council did not cover

- **The reviews used no browser**, so UI claims come from reading the code.
- **About 3% of exercises were read by hand.** The rest of the coverage was scripted.
- **The open React-simulator patch** (`elihandoff/wave14-react-sim-fixes.diff`) and the **grader resource limits** are still open from wave 14. The resource limits are a prerequisite for E1 and E3.
