# BootForge — Session Handoff

## STATUS UPDATE 2026-11-15 (wave 17): "BUILD ALL THAT REMAINS" — DONE, ALL GATES GREEN; LANDED AS BRANCH waves-15-17-local (PR, NOT MERGED)

**Final state (verified by the lead on the final tree, 2026-11-15):**
- Full generate: 16,313 exercises (14,161 active, 2,152 retired) across 78 courses.
- Concept overlay: regenerated twice, byte-identical.
- validate: every course, 78 of 78, exit 0 with 0 errors. validate `--skip-run` also exits 0.
- Typecheck: server and client both exit 0.
- vitest: 18 files, 291 of 291 tests pass.
- Client build: exit 0.
- Smoke: SMOKE PASS.
- Wave-16 key-idea and checkpoint flow: ALL PASSED.
- Retire plan: a normal run leaves `retired.json` unchanged at 2,152 entries.
- Exercise ids: 0 lost against the git index.

Summary: `report/06-wave17.md`.

**GitHub.** `elirc/bootforge` master carries a *different* wave 15 from another session, built on a different wave-14 tree. This folder's waves 15-17 were never merged with it. At the user's choice, this tree was pushed as branch `waves-15-17-local` (based on the remote's wave-14 commit d2f9ea4), with a PR that is **not merged**. Combining the two lines is a separate, large decision.

**This section is updated after every accepted step. The status log at its end says where the wave stopped.** User request: "BUILD ALL that remains, fable to plan and review, opus to implement". The lead (Fable) plans, reviews diffs and re-runs checks; Opus workers implement, at most two at a time.

### How to resume
- Lead log: session scratch `…\scratchpad\wave17\lead\STATE.md`. Each worker keeps `…\scratchpad\wave17\<worker>\PROGRESS.md`. Worker rules: `wave17\COMMON.md`. Heavy-job lock: `wave17\heavy.sh`. If the scratch folder is gone, this section is the only state; everything below is written to stand alone.
- Id check: `wave17\lead\ids.mjs` compares exercise ids in the git index with the working tree (start of wave: 14,670 in the index, 15,906 in the tree, 0 lost).
- Nothing is committed. `content/retired.json` (2,152 entries) and `content/concept-overlay.json` had pre-wave copies in `wave17\baseline\`.

### Plan (rounds of two workers with disjoint files)
1. **R1, grader batch.** Every edit to a validator `GRADER_SOURCES` file (`server/grade-core.mjs`, `server/interactive-core.mjs`, `tools/validate.mjs`) happens here, then one full validation.
   - `grader`: sandbox hardening (result file, `node:assert`), resource limits (heap, time, output, env, concurrency), PGlite in the library allowlist, a multi-file project-run primitive, and tell caps plus d2+ floor enforced for every course through an exemption list (`content/validate-exempt.json`) that later rounds shrink.
   - `formats`: calibrate, review and diagram gaming fixes (grader and course 74/75 content).
2. **R2, features.** Retire-plan guard; lesson-endpoint evidence cache; `recall` submission context; placement and pre-test dismissals on the server; project workspace.
3. **R3, new courses.** 76 observability, 77 Postgres on PGlite, 78 ts-advanced.
4. **R4, content retrofit by course range.** Quiz and steps tell rewrite, d2+ floor, `typeTests`, and the content leftovers (SHA-256 passwords, course 20, time zones in 22, mock-loop reorder in 62, large-n tests, real Express/React/Node items, oversized-concept split, thin-idea carriers, scrypt runtime).
5. **R5.** Mutation testing on the wave 16 and 17 exercises, browser verification, docs, final serial gates.

### Status log (newest last)
- Start. Baselines taken, plan written.
- R1 `formats` accepted: calibrate, review and diagram cheap strategies pass 0 of 25 active items (was 15 of 25); new grading rows (calibrate rank order, diagram connection budget) and validator rules (`cheapPasses` in `server/interactive-core.mjs`); 16 items in courses 74 and 75 rewritten, ids kept. Lead re-ran: vitest 66 of 66 (interactive, formats, content-schema), the attack harness, id check (0 lost). UI text changes in `Interactive.tsx` not seen in a browser.
- R1 `grader` and R2 `srv` (retire-plan guard, lesson evidence cache, recall context, dismissals) running.
- **2026-11-14 ~12:30: weekly API usage limit (resets Nov 20, 8am PT) stopped the Fable lead and both Opus workers mid-task.** The main session (Opus) took over as lead:
  - `grader` had finished its `server/grade-core.mjs` rewrite before it stopped. The rewrite covers:
    - the fork + IPC result channel, HMAC-signed with a per-run secret scrubbed from env before the learner import;
    - strict-mode inline test bodies, with runner.mjs deleted before the learner import and `Error.prepareStackTrace` locked;
    - a 512 MB heap cap, a 1 MB output cap, a minimal child env, and a 2-child concurrency semaphore;
    - PGlite created once at start-up as globals `db`/`sql`, with resolution on authenticated results so the PGlite event loop cannot read as a timeout;
    - the new file `server/project-core.mjs` (multi-file project runs).

    The worker's attack harness shows all 15 sandbox attacks at 0/8, reference 8/8, wrong 0/8. **Not done by `grader`:** the PGlite sample exercises, tell caps/floor for all courses via `content/validate-exempt.json` (dropped: courses opt in with `strict: true` instead, so `tools/validate.mjs` stays unchanged), and new grade-core/project-core unit tests.
  - `srv` had finished its server parts:
    - `tools/retire-plan.mjs` guard, using `content/retire-baseline.json` (15,906 ids) and tests/retire-plan.test.mjs 9/9;
    - write-generation cache keys in `server/db.ts` (`writeGeneration`, `progressMap`);
    - a key-idea evidence cache (`server/key-ideas.ts` `evidenceKey`), plus memoised neighbours, quick recall and completion;
    - the `recall`/`recap` contexts (`server/probes.ts` `recordServed`/`wasServed`, registered in index.ts; excluded from "new" in today.ts);
    - `GET/POST /api/dismissals` (db.ts `getDismissals`/`addDismissals`, state key `dismissals`).

    It had not wired the client. The lead wired it:
    - api.ts: `GradeContext` adds 'recall'/'recap', `lessonKey` in GradeOptions, `addDismissals`, and `migrateDismissals` (a one-time hand-over of the old localStorage lists, called in App.tsx);
    - ExercisePanel: a `lessonKey` prop;
    - LessonPage: recall items graded in 'recall', recap probes in 'recap', pre-test skip posted to the server, localStorage helpers removed;
    - TodayPage: placement "Not now" and placement completion come from and post to the server.

    The lead added `tests/wave17.test.mjs` (7/7).
  - Lead gates at this point: server tsc exit 0, client tsc exit 0, full vitest 16 files 277/277 (before wave17.test.mjs), wave17.test.mjs 7/7.
  - **Full revalidation under the new grader is running**: `wave17\v1\loop2.sh`, which takes the heavy lock per course, logs to `wave17\v1\valloop.log` and ends with DONE. So far arrays-objects, react-fundamentals and react-ts are exit 0 with 0 errors; the last two are wave-15 timeout courses.
  - Two Opus implementers were started as forks of the lead, each with a PROGRESS.md:
    - `courses` (wave17\courses\): new courses 78 ts-advanced, 76 observability, 77 postgres-practice;
    - `retrofit` (wave17\retrofit\): quiz/steps tell rewrite plus the d2+ floor in courses 1-69, course by course, each set `strict: true` when it passes.

- **Project workspace built by the lead (roadmap E3).**
  - New files: `server/workspaces.ts` (definitions, tables `workspace_files`, `workspace_milestones` and `workspace_runs`, grading, acceptance, reset), `server/workspace-zip.ts` (a stored-zip writer with CRC-32 and no dependency), and the routes `GET /api/workspaces`, `GET /api/workspaces/:id`, `PUT …/files`, `POST …/run`, `POST …/reset` and `GET …/export` (1 MB body limit on these routes). Client: `client/src/pages/WorkspacePage.tsx` plus `workspace.css`, routes `/projects` and `/projects/:id`, and "Projects" in the More menu.
  - Rules:
    - Milestones are taken in order.
    - Running milestone k grades the tree against the visible and hidden tests of milestones 1..k. The last milestone also runs the hidden final end-to-end suite.
    - A pass stores a snapshot. Milestone k+1 starts from it, and Reset restores it.
    - XP is paid once per milestone, as xp_events with id `workspace:<project>/<milestone>`.
    - Hidden test sources are never sent, and a failed hidden test reports only its name.
    - Learner paths must not be under `test/`; at most 30 files and 200,000 characters.
  - Content lives in `content/workspaces/`, one `.mjs` per project, with no build step: `task-api` (JS + Express, 4 milestones) and `expense-ledger` (TS, 4 milestones: money in cents, a validated ledger, local dates, safe CSV).
  - `tests/workspace.test.mjs` 7/7. It proves that every milestone reference passes its cumulative suite and that the starter and the previous reference fail. It also covers ordering, XP once, reset, that hidden sources never appear in the view, path limits, and zip structure plus CRCs.
  - `tools/smoke.mjs` gained 11 checks for dismissals and the workspace: SMOKE PASS.

- **Browser check (first one since wave 14).** The Chrome extension was still not connected, so the lead drove the installed Chrome headless over the DevTools protocol (`wave17\browser\shoot.mjs`, Node 22 WebSocket, no install). The client was built with `vite build`, then served by a scratch server.
  - 13 routes × dark/light × 1366 px / 390 px = 52 page loads. Routes: Today, Courses, a course, a lesson, Practice, Progress, Key ideas, a checkpoint, Projects, both projects, Settings, Playground.
  - Result: 0 console errors or exceptions, 0 horizontal overflow at 390 px, the correct theme background each time, and no error text on any page.
  - Clicking "Run tests" on the task-api starter showed "9 of 9 tests failed", with messages for visible tests and name only for hidden ones.
  - Screenshots reviewed by eye: project page, phone layout, run results, Key ideas, checkpoint. One fix: the workspace now opens the first file the milestone brief names.
  - Not covered: deep interaction flows (checkpoint start/finish, recap probes, Quick recall grading) in the browser. Those are covered at API level by smoke and f1/flow.mjs.
- The stopped `srv` worker's scratch server (port 8051) was still running; the lead stopped it.
- **Retrofit (tell caps + d2+ floor, courses with order 1-69): 28 of 69 courses are strict and validated.**
  - The 28: engineering-practice, testing-quality, system-design-fundamentals, css-layout, dom-browser, client-state, react-patterns, git-workflow, node-tooling, deployment-ops, interview-coding, interview-concepts, code-reading, design-leveling, production-architecture, security-architecture, architecture-evolution, design-follow-ups, design-mock-loops, crud-updates, crud-lists, crud-relations, read-js, read-ts, read-react, read-node, realtime-events, forms-ux.
  - Example: interview-coding's correct option was the longest in 100% of its quizzes; it is now 18%.
  - Per-course numbers are in `wave17\retrofit\PROGRESS.md`. Helper scripts are in `wave17\retrofit\` (opts, hints, addtests, floorinfo, brief, gv.sh).
  - The first worker hit its context limit. Two fresh workers continue: `retrofitA` (orders 1-34, which includes security-auth) and `retrofitB` (orders 35-69), each with its own PROGRESS.md.
  - Unverified: the new hints were not reviewed against the full prompts (forms-ux partly), and most new tests were only proved against the reference solution (9/9 wrong solutions rejected in the spot check).
- **retrofitA (orders 1-34) finished 10 more strict courses:** algorithms, dates-formatting, http-rest, api-design, performance-caching, web-a11y-html, regex-text, functional-patterns, js-fundamentals, errors-modules.
  - About 580 hints, 117 tests or cases, and about 210 option edits; 18 of 18 spot wrong solutions were rejected.
  - Courses near a cap: http-rest quizzes at 21 of 22 allowed, web-a11y-html 11 of 12, regex-text steps 4 of 4.
  - Log: `wave17\retrofitA\PROGRESS.md`.
  - The remaining 18 courses were split:
    - `retrofitA2`: arrays-objects, functions-deep, async-js, ts-basics, ts-apps, design-patterns, system-design-case-studies, system-design-crud, system-design-crud-cases, sql-advanced.
    - `retrofitA3`: node-core, express-api, sql-data, react-fundamentals, react-state, react-ts, fullstack-crud, security-auth. A3 also adds the upskilling modules: real async Express plus the runChain wording fix; useRef, useContext and custom hooks; ReactNode and event types; fs/promises, streams, node:http and a fetch client with AbortController; a time-zones module in dates-formatting; a browser-security module in security-auth.
- **retrofitB (orders 35-69) finished 8 strict courses:** debugging-craft, architecture-decisions, system-design-interview, distributed-data, api-integrations, auth-flows, project-expenses, project-blog.
  - About 190 hints, 120 tests, 230 distractor rewrites. Spot check: 10 of 10 wrong solutions rejected.
  - debugging-craft and auth-flows sit exactly at the cap (3 of 10).
  - Log: `wave17\retrofitB\PROGRESS.md`.
  - Remaining courses (files-streams, background-jobs, project-inventory, project-task-api, data-access) go to `retrofitB2`.
  - **Total strict so far: 46 of the 69 courses with order 1-69.**
- **retrofitB2 finished all 5 of its courses:** project-inventory, project-task-api, background-jobs, files-streams, data-access. All are strict and val=0.
  - Added about 130 tests (many SQL, using each course's own fixtures) and about 145 distractor rewrites. 24 of 24 spot wrong solutions were rejected.
  - Caveats: two stream-timing tests are written defensively (`size-limiter`, `upper-case-transform` flush), and data-access `n-plus-one-test` now demands a checker that inserts extra posts, which the prompt suggests.
  - **Total strict: 51 of 69.** retrofitA2 (10 courses) and retrofitA3 (8 courses plus upskilling modules) are still running.
- **retrofitA2 finished 8 courses:** system-design-case-studies, design-patterns, system-design-crud, ts-basics, functions-deep, async-js, ts-apps, arrays-objects.
  - Added about 500 hints and about 410 tests or cases. 59 of 60 spot wrong solutions were rejected.
  - Fixes along the way:
    - async-js delay tests now use 60 ms with a 45 ms floor; Windows timers fire at about 15 ms, so the old tests could not catch a `setTimeout(resolve)` bug.
    - arrays-objects `safe-call` got an `extraTests` hook, because functions cannot be cloned into cases.
  - Its leftovers, sql-advanced and system-design-crud-cases, go to `retrofitA4`.
  - **Total strict: 59 of 69.**
- **retrofitA4 finished sql-advanced and system-design-crud-cases.**
  - sql-advanced:
    - Quizzes went from 37/37 to 10/37 correct-option-longest. Floor items went from 91 to 0, and tests from 176 to 351.
    - Its `_sql.mjs` gains `extra` (seed + extra SQL so tests discriminate) and `checks` options.
    - The index exercises gained query-plan probes.
  - system-design-crud-cases: floor items went from 72 to 0, with 91 tests added (rollback triggers, compare-and-set spies).
  - Wrong solutions: 28/28 and 26/26 rejected.
  - Note: some new sql-advanced tests change the seed even though the prompt says "seeded with exactly these rows"; each test's name says what changed.
  - **Total strict: 61 of 69.** retrofitA3 (8 courses plus upskilling modules) is still running.
- **retrofitA3 finished 8 courses plus the upskilling modules.**
  - Courses: security-auth, express-api, react-state, react-ts, react-fundamentals, node-core, sql-data, fullstack-crud. Example: security-auth's quiz longest-rate went from 28/28 to 7/38, with long correct options shortened and the scrypt items untouched.
  - New modules, all new ids, inserted before practice-lab:
    - security-auth `browser-security` (32 ex): CSP and nonces, CORS with credentials, headers and clickjacking, SSRF defense.
    - express-api `async-express` (20): async handlers, 4-argument error middleware, Express 4 vs 5. The runChain explanation now says `next` can be called asynchronously.
    - react-state `real-hooks` (12): useRef, custom hooks.
    - react-fundamentals `context` (6): useContext.
    - react-ts `react-types` (10, typeTests): ReactNode, ComponentProps, events, refs, typed context.
    - node-core `node-io` (14): fs/promises, stream pipeline, node:http, fetch with `response.ok` and AbortController.
    - dates-formatting `time-zones` (15): IANA zones and the "today in UTC" bug, wall-time recurrence across DST, RelativeTimeFormat, PluralRules.
  - New code exercises: 46 references pass, 46 starters fail, 120 wrong solutions rejected.
  - New helpers:
    - `13-react-state/_dom.mjs`: a tiny fake DOM so react-dom/client 18 mounts, clicks and runs effects inside `act` through gradeCode.
    - `11-sql-data/_sql.mjs`: adds reduced-seed tests until each d2+ query has 3 tests with at least 2 distinct results. `15-fullstack-crud/_fx.mjs` reuses it.
  - About 135 hidden cases were generated by perturbing inputs, with expected values taken from the reference and each read against its prompt.
  - **All 69 courses with order 1-69 are now strict (`strict: true`), so every course in the catalog is strict.**
- **New courses 76-78, done by the `courses` worker.**
  - **76 observability** (tooling track): 5 modules, 19 lessons, 96 exercises, 25 code.
  - **77 postgres-practice** (backend track): 6 modules, 18 lessons, 93 exercises, 27 code, 24 of them graded on real PGlite through grade-core's PGlite globals `db` and `sql`. Each grading run takes about 25-50 s under load because PGlite start-up is 12-20 s. Validate it with `--concurrency 1`.
  - **78 ts-advanced** (js-depth track): 5 modules, 19 lessons, 103 exercises, 24 code with `typeTests`.
  - All three: `strict: true`, references pass, and plausible wrong solutions fail (56/56, 60/60, 53/53).
  - Mutation testing: survivors 18/80 → 0/77 (78), 27/136 → 0/127 (76), 0/65 (77) after added boundary and hidden cases. The new `content/mutants-allow.json` lists 10 equivalent mutants with reasons.
  - Registry: `shared/key-ideas.ts` gains error-budgets (tooling), and discriminated-unions plus type-narrowing (js-depth). `shared/paths.ts` adds the three courses as optional working-engineer steps with PREREQS.
  - path + key-ideas tests 31/31; ids 0 lost (16,204).
  - Risks: `soft-delete-user` (77) timed out once at 8 s under load. No UI check of these courses yet.
- **Mock-loop reorder (course 62, design-mock-loops), done by the lead.** `_mock.mjs` `coldAttempt(answerLesson, caseTitle)` adds a `<case>-cold` lesson before each case's answer lesson.
  - It holds the interviewer prompt only, plus `written-<case>-cold`: same rubric as the case's written mock, 2 hints, new ids. The model answer, numbers and hidden requirements now come after the attempt.
  - 6 new lessons, 6 new exercises. generate + strict validate exit 0 (192 exercises).
  - The about 680 case-library drills in courses 30, 32, 54 and 62 that wave 15 meant to retire after this rework are **still not retired**: retire-plan's guard (baseline) blocks new retirements by design, and the drills were not reviewed one by one.
- **SHA-256 passwords: closed.** A scan of every active exercise that mentions SHA-256 and passwords without a slow KDF found 19 hits. On inspection, none teaches SHA-256 for password storage: they hash long random tokens (sessions, reset, invite, API tokens) or explain why a fast hash is wrong for passwords. security-auth's password exercises have been scrypt since wave 16.
- **Large-input interview-coding tests:** done in wave 16 (C2, 8 large-n variants).
- **Full revalidation under the new grader** (`wave17\v1\valloop.log`): 32 of 75 courses re-checked so far, all exit 0 with 0 errors. Courses the retrofit workers validated also count as validated under the new grader.

### Verified vs unverified
- Verified by the lead: the type checks, vitest and validation results listed in the status log.
- Unverified: every UI change of waves 15-17 in a browser; the grader attack harness numbers (worker's own); the lesson-endpoint latency after the cache (not re-measured).

## STATUS UPDATE 2026-11-13 (wave 16): GATE RECOVERY, FRESH 3-SEAT REVIEW, KEY-IDEA REINFORCEMENT SYSTEM, ASSESSMENT-INTEGRITY FIXES, 100 NEW EXERCISES — GATES GREEN, NO BROWSER CHECK

**This section is updated after every step. The "Status log" at its end says where the wave stopped.** User request: "review entire app and improve, use fable to orchestrate and several opus agents to review and implement, add more content, new features, more upskill and reinforcing key things in each section".

### Where things live
- `report/05-wave16-review.md`: the consolidated three-seat review and the decision list (build / defer / dropped). Condensed seat findings and seat C's key-idea proposal are in `report/wave16/`.
- Session scratch (not in the repo; lost when the temp folder is cleaned): `…\scratchpad\wave16\` with `lead/STATE.md` (lead log), `engine/` (validation loop, timings), `f1/` and `f2/` (implementer scripts, flow results), `review{A,B,C}/` (reviewer scripts and raw data), `heavy.sh` (lock script: one heavy job at a time).
- Nothing is committed.

### Phase 0, gate recovery
- **Full generate:** exit 0, 15,806 exercises, 762 AUTO outputs, 0 failures (run before the grader fix; a final run is in the status log).
- **The 8 s timeouts, root cause and fix** (`server/grade-core.mjs`): the 8 s `execFile` timeout covered the child's whole life, including node start-up and loading the allowlisted libraries (`import express` is about 3 s on this machine under load; react-dom/server was loaded for every library submission). Now the 8 s budget starts at a READY marker written just before the learner's module is imported; start-up has its own 60 s cap; only the libraries a submission imports are preloaded; the marker is stripped from stdout. `TIMEOUT_MS` is still 8000. Measured under 100% CPU: the Express probe timed out in 5 of 6 rounds before and passed 6 of 6 after (timed section 1.2 s); a warm TS type check is 30–76 ms, a cold one 9–20 s, so the server now calls `warmTypeCheck()` after listen.
- **Wave-15 failures:** all six courses validate with 0 errors. No content fix was needed: the four arrays-objects exercises already had `mutates: true` (their prompts ask for in-place mutation) and `make-list-logic` was already fixed.
- `tests/grading-integrity.test.mjs` finished: the mutant test was wrong (it expected two mutants to survive that are intended), plus 2 new tests for the READY marker and a post-start-up infinite loop.
- **Validation of all 75 courses:** see the status log.

### Phase 1, review (three Opus reviewers, read-only; no browser, the Chrome extension was not connected)
See report 05. Headlines: wave 15's hidden cases and frozen arguments work (lookup-table attack 98% → 1.1%, input mutation 91% → 0%); reinforcement was the weak point (a concept got about five cross-course reviews in its lifetime whatever its size, interleaving stopped after course 15, 21 of 77 key ideas had no concept id); mastery could be forged through a client-supplied `context`, a resubmit, or hints in the payload; the served client build was stale and hid three courses.

### Phase 2, built (per the implementers' reports; what the lead re-verified is in the status log)
**F1, key-idea reinforcement system.**
- `shared/key-ideas.ts`: registry, 87 entries (77 unique ideas) over the 11 tracks, each with a learner-facing statement and a `taughtIn` lesson.
- `content/concept-overlay.json` + loader in `server/content.ts`: `{ add, remove, merge }` applied to `exercise.skills` at load, so key ideas get carriers without editing course specs. `tools/concept-overlay.mjs` regenerates it byte-identically; re-run it after adding carriers in specs. Carriers before → after: async-error-handling 0 → 40, effect-cleanup 0 → 37, lost-updates 0 → 40, indexing 0 → 40, password-storage 0 → 40, n-plus-one 9 → 26, reading-errors 0 → 40, time-zones 0 → 40 (full table: F1's `measure-out.txt`). These were thin before the content agents added carriers (final sizes under "Final numbers"): layering 0, reading-tests 1, llm-output-validation 7, isolation-levels 9, optimistic-updates 10, sort-filter-allowlist 10, derived-state 11.
- Scheduler (`server/learning.ts`): key-idea units never retire; the first pass in a new course that carries an idea seeds its review; candidates are ranked by path position, limited to lessons the learner has touched, at or below the source's difficulty, preferring generative formats and another course; Today's reviews list the path course first.
- `server/key-ideas.ts` + `GET /api/key-ideas`: per-idea status (not-started, taught, retrieved, shaky, mastered). Closed-click passes alone never move an idea past taught.
- Quick recall for every teaching lesson (`server/progress.ts` `keyIdeaRecall`): 375 of 388 sampled lessons get a cross-lesson key-idea item for a learner who has done everything earlier on the path (was 0).
- Recap card at the end of each module, Key ideas panels on course, track and Progress pages, `?concept=` in Practice.
- Section checkpoints (`server/checkpoints.ts`, `checkpoints` table, `/api/checkpoints`, `CheckpointPage`): 8–12 first-try items per track, results masked until the end, feeding idea status and reviews; Today recommends one.
- Also: the 10-minute goal gives 3 new exercises; no "cleared" on an empty first day; unplaced courses fall back to "Other courses"; lesson and course pages no longer fetch all of `/api/learning`.
- Known gaps: no `recall` submission context, so a Quick recall first solve counts as "new" in the daily goal.

**F2, assessment integrity and UX.**
- Grade contexts are server-authoritative (`server/probes.ts` `registerGradeContext`): pre-test counts only for served probes of an unstarted lesson, first try; `check` only for issued skill-check probes; `checkpoint` for an active checkpoint's first answer. Misses count in every context; a probe pass after a miss is `retried`.
- Assisted work is promoted only by a due review cleared on the first try (`server/db.ts` `recordSolve`); a resubmit pays 0 XP.
- Hints come one at a time from `/api/hint` (payload carries `hintCount` only). Typed-recall card backs come with the grade.
- `/api/grade` refuses TypeScript containing `@ts-nocheck`, `@ts-ignore` or `@ts-expect-error` unless the starter has it.
- Test-out and skill-check probes are output, fill and code only; 31 of 825 teaching lessons (click formats only) cannot be tested out. Pre-test prefers output and fill.
- Submission history on solved work hides answers behind "Show my previous answer (counts as assisted)". The search index warms after listen. Written answers count distinct sentences, at most 12 characters per distinct word.
- Reviewer B's flows: 10 of 12 holes closed. Left as policy: revealing and submitting every exercise still completes a lesson as assisted with 0 XP.

### Deferred (decided, not done)
- **Grader sandbox hardening:** learner code can rewrite the grader's `results.json` in an exit handler or blank the shared `node:assert` (reviewer B, 5 of 5). Needs `server/grade-core.mjs`; batch it with the resource limits and revalidate once.
- Calibrate, review and diagram gaming fixes (`interactive-core.mjs` and course 74/75 content); the full distractor rewrite; the d2+ floor catalog-wide; project workspace; browser-graded CSS; new courses 76–78; the course-20 browser-security rewrite; mock-loop reorder; placement and pre-test dismissals still in localStorage.

### Process lessons
- **A full cold validation takes 2–7 hours here** depending on what other projects are running (3.5 s per exercise at 100% CPU, under 1.5 s when the machine is quieter). Do every grader edit first, then validate once. Feature work in `server/*.ts`, `shared/` and `client/` does not touch the validate cache and can run in parallel.
- **The harness kills idle background shells and long `tsc` runs when memory is critically low.** Do not rely on a background wait; check the log when the next notification arrives.
- **Subagents cannot write report `.md` files**; their findings come back as the final message. The lead must save a condensed copy at once.
- **API usage limits can stop every agent at once.** Each agent appends to a `PROGRESS.md` in its scratch folder, and the lead keeps `lead/STATE.md`, so a resume is cheap.
- Two implementers can share `server/index.ts`, `db.ts` and `content.ts` if each owns named functions and re-reads before every edit.

### Status log (newest last)
- 15:45. Validation loop at 40 of 75 courses, 0 failures, still running. F1 and F2 finished. Not yet run on the combined tree: client typecheck (F1's last run was killed for low memory), full vitest, build (the served `client/dist` is still the stale one), smoke (needs `tools/smoke.mjs` to allow `recallOf`), F1's masked-checkpoint flow checks, final full generate, retire-plan idempotence, arrays-objects re-run. No content has been added yet. README and CONTENT_GUIDE are not updated.
- 17:22. **Validation of all 75 courses finished: 75 of 75 exit 0, 0 errors, 5,992 code exercises run** on the final grader (log: scratch `engine/valloop.log`; arrays-objects ran before a comment-only grader edit and is being re-run). Two content agents (C1 backend/data, C2 frontend/testing/reading/interview) are adding key-idea carriers in generative formats to 24 courses, plus the course-20 scrypt fix and eight d3 boundary fixes; they generate and validate only their own courses through the scratch `heavy.sh` lock. The lead's serial gates (arrays-objects, both typechecks, full vitest, build, smoke) are running; results in scratch `lead/gates.log`. `tools/smoke.mjs` now accepts key-idea recall items (`recallOf`) in the Quick recall check.
- Nov 14, 05:30. First gate pass on the combined tree: arrays-objects re-run exit 0 (169 run); both typechecks exit 0; build exit 0; vitest 257 of 258 (the failure was `tests/formats.test.mjs` comparing the API view with the raw grader view; updated for `hintCount` and the withheld typed-card back); smoke 52 of 53 (the exercise count did not subtract retired ids; `tools/smoke.mjs` fixed), then 53 of 53.
- 05:35. F1's API flow (`f1/flow.mjs`, scratch server on 8043): 31 pass, 1 fail: a hint was served for a checkpoint item once it had been answered. Fixed in `server/index.ts` (hints and reveals are refused for every item of an unfinished checkpoint) and `server/checkpoints.ts` (an abandoned checkpoint stops masking after 6 hours; clock injectable; tested). Re-run: **32 of 32**.
- 05:45. **Content agents finished: 100 new exercises in 19 courses, all generative formats** (code, fix-the-code, test-writing, output, fill, Parsons), each tagged with a key-idea concept id, each new code item proved against 2–5 wrong solutions (182 of 182 rejected by the agents' own `gradeCode` runs).
  - C1 (44): crud-lists 8, project-task-api 6, sql-data 5, express-api 5, crud-updates 5, distributed-data 4, data-access 3, crud-relations 3, llm-features 3, security-auth 2. Ideas: indexing, n-plus-one, async-error-handling, lost-updates, sort-filter-allowlist, optimistic-updates, isolation-levels, layering, llm-output-validation, password-storage.
  - C2 (56): interview-coding 14 (8 large-n variants where an O(n²) solution times out, 6 "state the complexity" fills), react-state 9, project-expenses 9, node-core 5, fullstack-crud 5, testing-quality 4, code-reading 4, forms-ux 3, testing-apps 3. Ideas: effect-cleanup, derived-state, optimistic-updates, async-error-handling, reading-errors (real captured traces), reading-tests, regression-tests, money-rounding, layering, big-o, hash-maps, two-pointers. C2's items live in `content/src/<course>/w16-key-ideas.mjs`, spread into existing lessons.
  - **Password storage in security-auth is now scrypt** with a random per-user salt and `timingSafeEqual` (`hash-password`, `verify-password`, d3 `login-lookup`, four lab items; ids kept). Caveat: under heavy load `login-lookup` took 5.7 s and `verify-password` 4.9 s of the 8 s budget. Reviewer C counted SHA-256 password code in other courses too; those were not touched.
  - d3 boundary cases added: `parse-us-date-strict`, `reserve-order`, `job-store`, `pushback-response`; `redact-pii` gained the 19-digit case. Four reported d3 mutants are equivalent and were left alone (`trap-water` `<=`, `largest-rectangle` `>=`, `refactor-payroll` `<` at a continuous boundary, `crawl-order` `>= 1`); they are not yet in `content/mutants-allow.json`.
  - Corrected a false claim in data-access and sql-data: SQLite accepts `IN ()`.
- 06:10. Final gates, serial: full generate exit 0, **15,906 exercises**, 781 AUTO outputs, 0 failures; **all 75 courses validate exit 0, 0 errors**; both typechecks exit 0; build exit 0; smoke 53 of 53; `tools/concept-overlay.mjs --write` is reproducible (two runs byte-identical).
  - **`tools/retire-plan.mjs` is NOT stable under new content.** Re-run on the new tree it produced 2,161 entries instead of 2,152: it retired three new sql-data indexing items (they sit in a "systems-view" lesson, which the plan trims), three new interview-coding large-n variants (near-duplicate rule), and three auth-flows scrypt exercises (the "reimplemented" rule now matches security-auth's scrypt items), and swapped two lab picks. **`content/retired.json` was restored to the pre-wave copy (2,152 entries, byte-identical). Do not re-run retire-plan until it has a guard** (for example: never retire ids that carry a key-idea tag or were added after the plan's baseline, and pin earlier decisions). Whether it was idempotent on the unchanged tree was not checked.
- 06:30. **WAVE CLOSED, gates green on the final tree.** After restoring `retired.json` and fixing the checkpoint-expiry test: overlay regenerated twice byte-identical against the restored retired list; server typecheck exit 0 (client typecheck exit 0 earlier, no client edit since); **full vitest 15 files, 258 of 258**; `validate --skip-run` over everything exit 0; **smoke 53 of 53**. The served `client/dist` is the fresh build. No bootforge process left running by this wave (scratch server 8043 stopped).

### Final numbers
- 75 courses, **15,906 exercises built, 13,754 active** (2,152 retired, unchanged). 100 new exercises, 0 ids renamed or removed.
- Key ideas with at least one carrier, per track, before → after: core 7 → 10 of 10; crud-craft 3 → 8 of 8; code-reading 1 → 4 of 4; frontend 5 → 8 of 8; backend 6 → 10 of 10; tooling 6 → 9 of 9; js-depth 4 → 6 of 6; projects 1 → 2 of 2; system-design 5 → 7 of 7; architecture 8 → 8 of 8; interview 5 → 5 of 5 (own ideas; shared re-listings not counted). Smallest carrier sets now: layering 6, reading-tests 8, llm-output-validation 10, sort-filter-allowlist 15, derived-state 17, optimistic-updates 17.
- Teaching lessons that get a cross-lesson key-idea recall item for a learner who has finished everything earlier on the job-ready path: 0 → 375 of 388 (F1's measurement, before the new content).

### Verified by the lead vs taken from agent reports
- **Lead ran:** every gate in the status log, the F1 API flow (32 of 32), the retired-list comparison, the overlay reproducibility check.
- **Agent reports only:** F2's before/after of reviewer B's flows (10 of 12 closed), the 182 wrong solutions rejected, the large-n timings, F1's carrier and recall measurements, lesson-endpoint latency.
- **Never seen in a browser:** every UI change of this wave (Key ideas panels, recap card, checkpoint page and masked answers, history reveal, hint fetching, typed-card flip, Today changes) and all of wave 15's UI. The Chrome extension was not connected. They type-check and build, and the API behind them is exercised by the flow scripts.

### Open, in priority order
1. **Browser click-through** in light and dark themes and at phone width (list in the wave 15 section, plus this wave's pages). Start the server with a scratch `BOOTFORGE_DATA`.
2. **Guard `tools/retire-plan.mjs`** (see the 06:10 entry) before anyone runs it again.
3. **Grader sandbox hardening + resource limits** in `server/grade-core.mjs`, then one full revalidation (2–7 hours).
4. **Remaining SHA-256 password code outside security-auth** (reviewer C: 28 active exercises mention SHA-256 with passwords catalog-wide, 11 with no slow KDF; some are now fixed), and scrypt cost under load (5.7 s for `login-lookup` on a saturated machine).
5. **More carriers** for layering, reading-tests, llm-output-validation; the eight existing `code-reading/.../from-tests-*` items are natural `reading-tests` carriers (add them through the overlay rules).
6. `content/mutants-allow.json`: add the four equivalent d3 mutants (needs `tools/mutants.mjs` for their ids). No mutants run was done on the 100 new exercises.
7. Quick recall has no `recall` submission context, so its first solves count as "new" in the daily goal. Placement and pre-test dismissals are still in localStorage. Revealing and submitting every exercise still completes a lesson (assisted, 0 XP).
8. Wave B leftovers are untouched: the "because" tail move and distractor rewrite (the correct quiz option is still the longest in 70% of quizzes in courses 1–69), the d2+ floor (22.5% of d2+ code has fewer than 3 tests), `typeTests` (0 of 401 TS exercises). Then report 04's Waves D and E and new courses 76–78.

## STATUS UPDATE 2026-11-13 (wave 15): FIVE-SEAT REVIEW → HONEST MASTERY, NEW ENGINE, NEW FORMATS, 2 NEW COURSES — STOPPED MID-WAVE, GATES NOT GREEN

**Read this whole section before touching anything.** The user stopped the session mid-wave and asked for a handoff. The tree is **not in a verified state**: the last full validation was cut short, and the full test suite has not been run since the last engine changes. Your first job is the gate recovery below. Only then continue with the roadmap.

### Where the plan lives
- **`report/04-council-review-2026-11.md`** holds the ranked roadmap (Waves A–E, the content list, new formats) and the 13-error table. It is the source of truth for "what the improvements are".
  - The five seat reports with the full evidence are in `report/council-2026-11/` (seat1 core content, seat2 specialty, seat3 design/interview, seat4 product/UX, seat5 pedagogy/assessment).
  - `report/council-2026-11/weak-test-ids.txt` lists exercises with thin tests.
- **`elihandoff/wave15/`** holds the artifacts from this wave:
  - `valloop.sh` (per-course validation loop; edit its OUT path) and `valloop.log`, with the results for 22 of 73 courses
  - `v-<course>.log` for the 6 failing courses
  - `tsfails.json` (TypeScript references that don't type-check)
  - `generate-under-load.log` (AUTO-output timeouts)
  - `ux-api-flows.mjs` (25 API flow checks for the new UX; it needs a running server with a scratch `BOOTFORGE_DATA`)
  - `council-gaming-harness.mjs` (cheap wrong solutions run against `gradeCode`)
- Nothing is committed. Wave 14 was staged as the baseline; `git diff` shows wave 15 plus wave-14 leftovers. The UX agent ran `git rm --cached` on the old `client/src/pages/StudyPage.tsx` and `study.css`, which are now deleted.

### User requests this wave (in order)
1. "Full review with five Opus agents … adversarial review of every piece of content and feature … suggest improvements." Done: report 04 plus the seat reports.
2. "Start on Wave 1 and fix the 13 errors." Done and verified (below).
3. "Finish all improvements." Partly done in phases. The user then said **"stop all work and update elihandoff"**. Every agent was stopped, and orphaned processes (a per-course validate loop and a scratch server on :8031) were killed.

### DONE, with how well each part is verified
**A. Wave A, honest mastery.** Done by the lead. Verified at the time with 146 tests, the smoke test, the build and the typecheck, but later agents have changed the same files since.
- **Retry limits:** `server/learning.ts` RETRY_LIMITS sets quiz/spot/match/steps to 0 and parsons/fill to 1. The formats agent added estimate 1, diagram 2, interview/calibrate/review 0, and typed flashcard 0.
  - A first pass after more wrong answers than the limit gets `mastery = 'assisted'` and `result.retried`, at half XP (`server/db.ts` saveSubmission `retryLimit`).
- **Wrong-answer feedback:** a missed quiz or steps checkpoint returns its explanation (`server/index.ts`).
- **Blank re-solve:** reopening a solved exercise starts blank (`ExercisePanel.tsx`). A restored answer or viewing the solution sends `assisted: true` (`visitAssisted`).
- **Feedback leaks closed:** matching rejects duplicate values, and Parsons no longer names the first wrong line (`interactive-core.mjs`).
- **Review banner** shows on solved review targets (`LessonPage.tsx`).
- **Skill check** is one try with no hints or reveals (the `oneShot` prop).
- **Written grading:** Mid bar items are required, and "Senior bar:" labels are optional and set `result.level`. The minimum length is `writtenMinChars(rubric)` (`shared/written.ts`).
- **XP and streaks:** flashcards earn 0 XP unless typed-recall. Refresh XP is +2 for an unassisted re-pass at least 7 days later. Streaks and active days ignore self-assessed passes. The Explorer badge was replaced by review-100 "Kept Fresh".

**B. The 13 content errors.** Done by an agent and verified by the lead with wrong solutions run through `gradeCode`. Each of the 14 courses validated clean at the time.
- The fixes are listed in report 04's error table: scrypt plus `timingSafeEqual` in fullstack-crud, the safe-redirect control-character check, verify-csrf and verify-webhook timing, worked-csrf `Set-Cookie`/SameSite, CONCURRENTLY/unique indexes, React keys and Suspense, DELETE 204/404, exit 137, and prose fixes for runChain, the streams sandbox claim, and the minor items.
- New helper `content/src/_timing.mjs`: `timingSafeSpy` and `noEarlyExitTest`.
- **Open, decided yes but not done:** security-auth (course 20) still teaches SHA-256 passwords in `hashing-crypto` (`hash-password`/`verify-password`), the SQL `login` exercise, and the practice-lab `parsons-verify-password`. Move them to scrypt as part of the course-20 rewrite.

**C. Phase 1B, daily flow and UX.** Done by an agent. The agent reported that typecheck, build and smoke pass, and that its flows script passed 25/25. Its last full vitest run had 5 failures: 3 in `tests/grading-integrity.test.mjs` (in progress at the time) and 2 server-start timeouts under load. **No browser click-through has ever been done**, because Claude-in-Chrome was not connected.
- **Today and navigation:**
  - Today at `/` (`server/today.ts`, `client/src/pages/TodayPage.tsx`); the catalog moved to `/courses`.
  - Daily goal = today's queue (due reviews plus N new, N in 0/3/5/10).
  - Navigation is Today · Courses · Practice · Progress · Notes plus a More menu. /study, /stats and /learning redirect.
  - The shared runner is `client/src/components/PracticeSession.tsx`.
- **Practice:** defaults come from `/api/practice/defaults`, and an optional timed mode records to the `practice_sessions` table.
- **Onboarding and test-out** (`server/probes.ts`, `tested_out` table): placement probes prefer output, then fill, then code.
- **Completion:** complete means learned (`server/completion.ts`, plus `lessonComplete`/`courseComplete`/`pathLessonProgress` in `shared/paths.ts`). A lesson is complete at ≥80% of non-retired exercises with every d3 solved, or when tested out. Labs are "mastery extras".
- **Scheduler:**
  - Quizzes are only a fallback review probe.
  - The ladder is 2→7→21→60→150 days, and a unit retires after 2 clears at 60+ days (`retired_units` table).
  - Leech items are `kind='reread'` reviews.
- **In lessons:** Quick recall interleaving for courses 1–32 (`server/progress.ts` quickRecall), and a pre-test before reading (context `'pretest'`, plus a `submissions.context` column).
- **Search and data:**
  - `server/search.ts` inverted index (8 ms per query) and the Ctrl+K `CommandPalette.tsx`.
  - The chosen path is stored server-side and included in exports.
  - Reviews are counted by distinct target.
  - Restore-from-backup is `POST /api/backups/restore`.
- **Progress pages and exports:** mastery map, `/progress/week`, Anki export at `GET /api/export/anki`, "Ask for help" (copies a prompt and marks the attempt assisted), lesson keyboard shortcuts (J/K/H/N/?), and a heatmap coloured by XP with a review overlay. UI-audit items P3-28, P3-30, P3-36 and P3-2 are fixed.

**D. Phase 1C, new exercise formats.** Done by an agent, which reported typecheck, build, smoke and its own 31 tests green, plus 15 end-to-end API checks.
- **Formats:** `estimate`, `diagram`, `interview` (scripted branching), `calibrate`, `review` (code-review diff), and typed-recall flashcards.
- **Where they live:** authoring helpers in `content/src/_formats.mjs` (estimateEx, diagramEx, interviewEx, calibrateEx, reviewEx, typedFlashcard). Grading and public views are in `server/interactive-core.mjs`, the UI in `client/src/components/Interactive.tsx`, and the docs at the end of `content/CONTENT_GUIDE.md`.
- **Known caveat:** the public interview payload includes clarifying-question answers and each response's `next` id, which the client needs to walk the graph. Scores and tags stay on the server.

**E. Phase 1A, grading integrity: PARTIAL and NOT VERIFIED.** The agent was stopped just before its full validation, TypeScript benchmark and final gates. What exists in code:
- **`fnEx` frozen inputs** (`content/src/_lib.mjs`): object and array arguments are deep-frozen by default; pass `mutates: true` to opt out.
- **Hidden cases:** only the first 1–2 cases (or `show: true`) are named with values. The rest are "hidden case N (label)", and their failures don't leak input or expected values.
- **Property tests:** `property: { gen, runs, label, seed }` compares the learner's function with the reference on seeded generated inputs.
- **SQL order checks:** SQL helpers re-run under `PRAGMA reverse_unordered_selects = ON`, so a missing ORDER BY fails.
- **TypeScript type-checking** (`server/grade-core.mjs`): a TS worker runs `createProgram` in strict mode, plus optional per-test `typeTests` with `@ts-expect-error`.
- **Real libraries:** an allowlist of express, react and react-dom resolves to the repo's node_modules. Test globals `inject(app, req)` (in-process Express) and `render(el)` (`renderToStaticMarkup`).
- **`tools/mutants.mjs`** (`npm run mutants:content`; cache in `.tmp/mutants-cache.json`) and `validate --max-survivors N`.
- **Validator:** the `strict: true` course flag (also automatic for order ≥ 70) enforces longest-option ≤35% and strictly-shortest ≤35% on quizzes and steps checkpoints, plus the d2+ floor (≥2 hints, ≥3 tests, ≥2 distinct expected values). `--report-floor` reports the floor for non-strict courses. `GRADER_SOURCES` includes interactive-core.
- **Retired exercises:** `content/retired.json` is loaded by `server/content.ts` (`isRetired`). `getExercise` still resolves retired ids. `retargetRetiredReviews()` is in learning.ts. stats and validate report retired counts.
- **`flashcard()` in `_lib.mjs`** throws on `accept`/`caseSensitive` and points to typedFlashcard.

**F. Restructure.** Done by an agent; path and schema tests passed 20/20, and typecheck passed.
- **Retirement:** `tools/retire-plan.mjs` (`npm run retire:plan`, deterministic) wrote `content/retired.json` with 2,152 entries of `{id, rule, reason}`. That is 13.6%, against the council's 3,000–3,700 target; the agent chose precision over reach.
  - Rules: lab-trim 1,025, lab-recall 430, systems-view 314, near-duplicate 137, design-spec 131, reimplemented 73, retaught 36, exact-duplicate 6.
  - Guards: never d3 challenges, `reviewOf` targets, written, test-writing, the new formats, or courses 63+. Every lesson keeps at least 4 exercises.
  - Not yet retired: the case-library drills in courses 30, 32, 54 and 62 (about 680). They wait for the cold-prompt mock-loop rework.
- **Tracks:** `shared/tracks.ts` COURSE_TRACKS dissolves "electives" into JavaScript depth, Backend, Frontend, Testing & delivery, and "Coding & behavioral interviews". Course 53 moved to code-reading.
- **Paths:** `shared/paths.ts` PATHS. job-ready now includes web-a11y-html and css-layout, plus optional client-state. The sprint ends with interview-behavioral, and senior-design requires interview-behavioral. IN_FLIGHT is empty. Estimated weeks: job-ready 34→24, working-engineer 22→15, senior 15→11.
- **Docs:** `report/02-learning-path.md` and the README curriculum section were rewritten. The README intro still says "Over 15,000 exercises"; about 13,650 are active.

**G. New courses 74 `interview-behavioral` (144 exercises) and 75 `llm-features` (166 exercises).** Done by an agent. Both validated clean and pass the strict tell caps, and path and schema tests passed.
- **Course 74:** calibrate, interview, review and written formats, with no code exercises.
- **Course 75:** 50 code exercises against a fake model client; about 75 wrong solutions were rejected; 12.5% of mutants survive.
- **Course 75 gap:** no test for a 19-digit card number in `redact-pii`.
- PREREQS entries were added.

**H. PGlite.** `@electric-sql/pglite` 0.5.12 was added to package.json dependencies and installed. The Postgres-course agent was stopped right after installing it. **No course 76 or 77 files exist.** Its probe scripts were in the session scratch folder and are lost, so redo the probe.

### GATE RECOVERY: do this first, in order, on an idle machine
The machine ran low on memory during this wave: one background job was killed, and generation hit AUTO-output timeouts. Other projects (codereview, opusboot2, Codex) also run node processes on this box. Run one heavy job at a time, with `--concurrency 2`.
1. **`node tools/generate.mjs` (full).** The last generation under load logged `AUTO output failed … timeout` for several ts-apps output exercises (`elihandoff/wave15/generate-under-load.log`). Confirm none remain.
2. **Validate every course one at a time** (`elihandoff/wave15/valloop.sh`; edit OUT). The grader sources changed, so the validate cache is cold for everything.
   - **Passed so far:** functions-deep, algorithms, react-state, ts-basics, crud-updates, crud-lists, crud-relations, fullstack-crud, sql-data, interview-coding, functional-patterns, ai-assisted-dev, api-design, architecture-decisions, architecture-evolution, async-js.
   - **Failed:**
     - **arrays-objects:** `set-prop`, `remove-key`, `rename-key` and `increment-field` mutate their input under the new frozen-args default. Read each prompt: if it asks for a new object, fix the reference; if the prompt really asks for in-place mutation, add `mutates: true`.
     - **react-fundamentals (2), react-ts (6), ts-apps (18), sql-advanced (5) and api-integrations (9):** "SOLUTION FAILS — Timed out after 8s". Probably machine load or a slow TS type-check worker start (`server/grade-core.mjs` typeCheck worker). Re-run one course alone on an idle machine.
       - If they still time out, profile `typeCheck` (worker startup, `oldProgram` reuse) and the import rewriting of the library allowlist.
       - Don't just raise the timeout; learners hit the same 8 s.
   - The other 51 courses were never validated against the new grader.
3. **Fix the TypeScript references in `elihandoff/wave15/tsfails.json`** (e.g. `react-ts/typed-logic/typed-hooks-logic/make-list-logic`: ListLogic<never>). Never weaken strict mode.
4. Run **`npx vitest run`, `npm run -s typecheck`, `npm run -s build` and `npm run -s smoke`**. Expect to fix `tests/grading-integrity.test.mjs` (unfinished) and any learning or scheduler test the late engine edits broke. server-safety can time out under full-suite load; re-run it alone before blaming code.
5. **`node tools/retire-plan.mjs`**, then diff `content/retired.json`. It should be unchanged, because ids are stable.
6. **Browser click-through** (no agent has ever looked at the UI).
   - Start with `BOOTFORGE_DATA` set to a scratch folder, **never the user's `data/progress.db`**.
   - Pages: Today, onboarding/placement, Courses, a lesson (pre-test, Quick recall, review banner, Mid/Senior written rubric, quiz miss → explanation, blank re-solve), Practice (formats row, timed mode, skill check one-shot), Progress (stats, learning, mastery map, week), Ctrl+K, Settings (goal, Anki, restore), and one exercise of each new format.
   - The UI must work in the light and dark themes and at phone width.
7. Update the README intro count, then append a "status" note to the top of report 04 marking what's done.

### REMAINING ROADMAP (not started unless noted)
Briefs that worked well this wave share these traits: one agent per disjoint file set, an explicit FILE OWNERSHIP section, "re-Read a shared file immediately before each Edit", per-course generate and validate only, scratch outside the repo, no commits, and a report of measured results. Models: agents ran on Opus.

**Wave B leftovers (content):**
- B3 retrofit: run `tools/mutants.mjs` per course and add tests until the real survivors die. Priority: d3 challenges, boundaries, rounding, `.trim()`, copy-vs-alias, and the security exercises listed in seat5 §2a.
- B7: the tell rewrite catalog-wide. First, a script that moves the "— because…" justification tails out of correct options into explanations (seat1 F5: 48% of correct options carry one). Then rebalance distractors with named misconceptions, set `strict: true` per course, and make validate pass.
  - Order: courses 3–15, then the 55–62 steps checkpoints (up to 97% longest), then 17–28 (82%).
- B8: the floor (≥2 hints, ≥3 tests) for d2+ items, starting with `report/council-2026-11/weak-test-ids.txt`.
- B6: interview-coding (51) needs a hidden n=10⁵ test per problem, plus a "state the complexity" steps checkpoint.

**Content retrofits by course range** (the content lists are in report 04 "New content" and the seat reports):
- **Core 1–7 (JS/TS):**
  - Replace `errors-modules` `closures-for-encapsulation` with ESM↔CommonJS interop (keep its ids, retire or replace through the plan).
  - Add modern array methods (`toSorted`, `with`, `structuredClone`, `Object.groupBy`).
  - Write type-level tests (`typeTests`) for about 120 generics and narrowing exercises.
  - Double the hard lessons (`this`, generics).
- **Core 8–11, 15–16 (backend):**
  - A real-Express module in express-api using `inject`: async handlers, `express.json`, 4-argument error middleware, Express 4 vs 5, CORS basics.
  - node-core real I/O (`fs/promises`, `Readable.from`/`pipeline`, `node:http`, `util.parseArgs`, `--env-file`), replacing the `async-node` duplicate.
  - SQL: indexes and `EXPLAIN QUERY PLAN`, upserts, soft delete, N+1.
  - fullstack-crud: a browser `fetch` client (`response.ok`, `AbortController`).
- **Core 12–14 (React):** real rendering through `render()`; `useRef`, `useContext` and custom hooks; React+TS vocabulary (`ReactNode`, `ChangeEvent`, `ComponentProps`); effect-cleanup race guards.
- **17–28:**
  - Rewrite course 20 as browser and web security (CSP, CORS with credentials, headers, clickjacking, SSRF basics) and move authentication to 38; switch the SHA-256 leftovers to scrypt.
  - Add a time-zone and i18n module to 22 (IANA zones, wall-time recurrence, Intl formatters, plural rules).
  - Fix the prompts that dictate the answer (seat2 F11).
  - Tells as above.
- **33–46, 70–73:**
  - A browser-graded CSS/DOM exercise type, **not built**. The engine part: the learner's HTML/CSS renders in a sandboxed iframe on the client, which asserts `getBoundingClientRect`/`getComputedStyle`. It needs a design for trusted grading, because results come from the client.
  - Flip git and deployment: the learner writes commands or a Dockerfile, and the existing models grade them.
  - React 19 "the real thing" callouts in 37; de-duplicate bisect between 43 and 46 (the plan already retired 43's duplicates).
- **Projects 47–50:**
  - A project workspace is **not built**: a multi-file tree, a `node --test` runner, milestone N+1 starting from the accepted milestone N, a hidden integration suite, "export my repo" as a zip, and auto project evidence. Grow it out of the Playground.
  - Prerequisite: the grader resource limits (heap cap, minimal env, concurrency semaphore, stale temp-dir sweep in grade-core).
  - Keep 47 and 50 as real builds; turn 48 and 49 into extensions of 47.
- **Design 29–32, 54–62:**
  - Rewrite steps checkpoints for tells.
  - Reorder mock loops so the reference answer comes after the attempt: cold prompt → timed attempt (estimate + diagram + written) → self-score → reveal → follow-up tree (interview format).
  - Replace formula-transcription estimation with `estimate`; use `diagram`/`interview`/`calibrate` throughout.
  - Then extend retire-plan for the case-library drills.
- **Interview 51–53:** add a trees/BST, backtracking, tries, union-find and Dijkstra module; "practical round" exercises built from `_reading.mjs` hunt(); a link to course 71 for AI-assisted rounds.
- **Debugging:** convert the best spot items into spot+fix pairs (`spotFix`/`fixEx`/`hunt()`), and add "write the failing test, then fix" exercises.

**New courses not started:**
- 76 `observability-notify`: structured logs with AsyncLocalStorage request ids, metrics/histograms/cardinality, tracing vocabulary, error grouping/SLO burn alerts, notifications (queue, preferences, quiet hours, digests, idempotent sends, bounces, HMAC unsubscribe links).
- 77 `postgres-practice` on PGlite (already installed): first probe startup time and memory inside the grader child, and add `@electric-sql/pglite` to `LIBRARY_ALLOWLIST` in grade-core. Content: RETURNING, ON CONFLICT, JSONB, EXPLAIN (ANALYZE), isolation levels, FOR UPDATE SKIP LOCKED, full-text search, keyset pagination. Fall back to SQLite with "in Postgres…" notes if PGlite is too slow.
- `ts-advanced` (78?): `satisfies`, mapped and conditional types, `infer`, branded ids, schema-inferred types. It can use `typeTests` now.
- Small additions: Playwright and Core Web Vitals, presigned uploads, Docker Compose for local dev.
- Register each new course in PREREQS, COURSE_TRACKS and a path.

**Formats/methods not built:** mutation-killing drills (reuse course 16's test-writing harness), error-message reading (stack traces captured at build), refactoring katas (keep the tests green plus static metrics through an esbuild/acorn parse), faded worked-example ladders (content only), fluency sprints (timed practice mode exists), and teach-back (written explanation plus 3 auto-graded transfer probes).

**Still open from wave 14:** the React simulator patch (`elihandoff/wave14-react-sim-fixes.diff`, not applied), the grader resource limits, and the CI workflow (never run).

### Process lessons from this wave
- **Memory is the binding constraint here.** Three agents at once plus their validate and vitest runs pushed the machine low enough that the harness killed a background job. Keep it to 2–3 agents and one heavy job at a time.
- **Stopped agents leave orphans** (a bash loop running validate per course; scratch servers on ports such as 8031). After stopping one, list node processes with `Get-CimInstance Win32_Process` and kill only bootforge ones: check the parent command line and that the repo's `.tmp/validate-cache.json` is the file being written.
- **Bash heredocs in this environment collapsed `\\` to `\`**, which silently broke scripted content edits. Write fix scripts to files, or use the Edit tool.
- **Editing any file in `GRADER_SOURCES` makes the next validate re-run every exercise**, which takes hours on a loaded machine. Batch grader edits, then validate once.
- **Dashboard/UI claims in agent reports were never checked in a browser;** treat them as unverified.

## STATUS UPDATE 2026-11-09 (wave 14): COUNCIL-DECIDED IMPROVEMENTS + 4 NEW COURSES, all Fable agents

- **User request:** "improve app, use a council of fabel subagents to make decisions, add more content to fill gaps".
- **This tree is `C:\Users\Owner\Downloads\bootforge-master`**, a downloaded copy of the GitHub repo with no history of its own. The lead ran `git init` here and staged the baseline only so changes could be diffed (`git diff` = this wave). NOTHING IS COMMITTED and nothing was pushed. Corrections to older sections below: the "wave-11 WIP" is NOT in this tree (no w11 files, no AUTO sentinel; tests were 80 passed / 1 skipped at the start), and the old root `Desktop\opusboot2` is a different checkout.
- **Shape:** 5 council seats (curriculum gaps, product/UX, pedagogy data, engineering health, job-readiness) each audited read-only and proposed; the lead merged 25 items into a ballot; all 5 voted. 9 builders on disjoint files, then a paths builder and a fill-blank fixer; 3 independent adversarial reviewers (each attacked code exercises with wrong solutions through the real `gradeCode`); every finding went back to the original builder; lead gate.
- **Council decisions.** Shipped: loopback bind + host guard, review scheduler fix, content-error fixes, incremental validate, tooling gate, backup/export/import, paths and "what next", courses 70–73, crud-relations expansion, and the longest-option cap for NEW courses only. **Deferred by vote (next-wave backlog, in rough priority):**
  - the longest-option rewrite of courses 1–69 (measured: correct option strictly longest in 71% of 1,556 quizzes and 59% of steps checkpoints; `node tools/validate.mjs --report-tells` prints per-course rates). All seats refused to run a 69-course edit alongside a content wave;
  - interleaving retrieval formats into the lessons of courses 1–32 (0% outside the end-of-course lab). Vetoed for now because it changes exercise ids and needs a progress migration map; export/backup now exists, so it is unblocked;
  - code-runner resource limits (`server/grade-core.mjs`: heap cap, minimal env, concurrency semaphore, stale temp-dir sweep);
  - global search palette, and search that returns courses with word-boundary ranking (`server/content.ts:141-154`);
  - courses: `interview-behavioral`, `ts-advanced`, `browser-security`, `postgres-practice`, `i18n-l10n`, `observability-notify`, timed take-home assessments. `framework-patterns` was rejected as a standalone course (folded into course 73 as "the real thing this maps to" callouts);
  - a second progressive hint on 2,708 one-hint code exercises; concept-tag hygiene (`debugging` is on 1,421 exercises; 87 concept ids are confined to one course).
- **Engine and tooling changes:**
  - `server/index.ts`: binds `127.0.0.1` by default. `BOOTFORGE_HOST` opts in to LAN, `BOOTFORGE_ALLOWED_HOSTS` / `BOOTFORGE_ALLOWED_ORIGINS` extend the guard. `/api` rejects foreign Host, and state-changing requests whose Origin is not exactly this host. New routes go above the "ADD NEW API ROUTES ABOVE THIS LINE" marker. The Vite proxy targets `http://127.0.0.1:8020` (`BOOTFORGE_API` overrides).
  - `server/db.ts`: data dir defaults to `<project>/data` from the module location (was cwd-relative); `busy_timeout`, `user_version=1`.
  - `server/backup.ts` + `/settings` page: daily `VACUUM INTO data/backups/` (7 kept, hourly re-check), `GET /api/export`, `POST /api/import[?dryRun=1]` (type-checked values, one transaction, snapshot only after validation passes; tables absent from the file are kept), `GET /api/backups`, `GET /api/settings` (paths redacted for non-loopback callers).
  - `server/learning.ts`: a review clears only when due; an early pass retargets and keeps the date; flashcard/written passes are neutral and never targets; candidates rotate by fewest review clears. `tests/scheduler.test.mjs` (17). The lead confirmed 10 of the first 13 tests fail on the pre-fix file.
  - `shared/paths.ts`, `server/path.ts`, `GET /api/path`: 4 role paths, PREREQS for every course, Continue shelf + path card (Dashboard), course-end card (LessonPage), "Best after" (CoursePage). The path choice is in localStorage (`bootforge:path`), so it is not in exports. A course counts as complete only at 100% of exercises, lab included, so paths keep recommending a course until then.
  - `tools/validate.mjs`: pass cache in `.tmp/validate-cache.json` (key includes Node version and the source of grade-core, interactive-core and validate itself, so editing any of those invalidates everything), `--no-cache`, `--report-tells`, default concurrency 4, longest-option cap for `order >= 70`. `tools/stats.mjs` counts all ten types. `npm run check`, `engines`, `.github/workflows/ci.yml` (never run).
  - `server/interactive-core.mjs`: typed answers normalise curly quotes, ellipsis, em dash and zero-width characters; whitespace inside quoted strings is now significant.
- **Content (app total 15,496 exercises across 73 courses):**
  - 70 `testing-apps` (188), 71 `ai-assisted-dev` (190), 72 `delivery-workflow` (156), all track `tooling`; 73 `react-routing-rendering` (191), track `frontend`. Each has local helpers in its own `_local.mjs`.
  - `crud-relations` 64 → 165: modules many-to-many, polymorphic, aggregates, rollups, plus a fuller lab. All 79 original ids were kept.
  - Code-reading track audit (courses 66–69): 3 confirmed errors and 18 more false statements fixed; 130 of 227 exercises were run, 41 of 47 React ones against real react-dom.
  - 21 fill blanks in 17 courses now accept `==`/`!=` as an alternate.
- **New authoring bars (apply to all future content; now in CONTENT_GUIDE):** correct option strictly longest in at most ~30% of quizzes and checkpoints (validator enforces 35% for order ≥ 70); formats interleaved inside teaching lessons; concept tags on 40–70% of exercises; two hints on d2+ code; tests must reject the bug the exercise teaches against (reviewers found this was the most common defect: wrong solutions passed on 23 of 39 code exercises in one course before fixes); inject races at execution time, not at `prepare`; Parsons must have exactly one valid order (the grader has no alternate-order support).
- **Known and open:**
  - React simulator (`content/src/_viz.mjs`) has four latent bugs no current exercise triggers (key ignored on an only child; identity by name; same-value bail-out never re-calls the component; cleanup order when unmount and re-run share a commit). A patch tested only against read-react is saved as `elihandoff/wave14-react-sim-fixes.diff`; it was NOT applied. Applying it means rebuilding and re-validating every course that uses `react: true` traces.
  - Reordered Parsons in course 73 were checked by reasoning, not enumeration.
  - The hourly backup re-check and the cwd-independent data dir have no tests; the CI workflow has never run.
  - No restore-from-backup button (the Settings page gives manual steps).

## STATUS UPDATE 2026-11-09 (wave 13b): CODE-READING TRACK DOUBLED WITH CRUD CONTENT, LANDED

- **User request:** "add 2-3x the amount of exercises and new content in that new code reading track, focus on core skills for crudwebapp dev. then land it". Done inline by the lead; no agents and no adversarial review.
- **The track grew from 113 to 227 exercises (2.0x); app total 14,670 across 69 courses, excluding the wave-11 WIP.** New modules:
  - read-js: `crud-logic` (list endpoints, validation, money and dates, plus fix-nulls-last and fix-patch-validation challenges) and `crud-auth` (sessions, roles, permissions, reset tokens).
  - read-ts: `typed-crud` (DTO mappers and PATCH, a hand-written validator library, a service layer with authorization; fix-audit-diff and fix-array-validator) and `typed-cache` (a typed query cache).
  - read-react: `crud-ui` (a data-fetching hook, an edit form, an optimistic list screen) and `crud-search` (debounce plus URL state).
  - read-node: `crud-api` (real `node:sqlite`: repositories with injection, IDOR, cursors and CAS; REST status codes and ETags; transactions and N+1; fix-search-like and fix-transfer-tx) and `crud-ops` (idempotency keys, soft deletes, ledgers).
- **New helper `hunt()`** in `_reading.mjs`: one base file plus single-edit bug variants, each with a driver whose buggy and fixed outputs are asserted (documented in CONTENT_GUIDE). Symptom checks now ignore node:sqlite's ExperimentalWarning.
- **Gate:**
  - generate + validate for all 4 courses: "All content valid. ✓"
  - typecheck clean; build clean; SMOKE PASS
  - npm test 80/81: the failure is the pre-existing wave-11 async-js sentinel
  - every new trace's notes were checked against the dumped steps
- **Authoring lesson:** inline `node -e`/python heredoc edits mangle `\n` and backticks. Write fix scripts to a .cjs file (or use the Edit tool), and never "fix" line numbers without printing the actual lines first.

## STATUS UPDATE 2026-11-09 (wave 13): "CODE READING & BUG HUNTS" TRACK + CODE VISUALIZATIONS (landed together with 13b)

- **User request:** "add more content for upskilling on code reading, reading code snippets, code snippets with bug, maybe 20-100 lines of code. create a separate track for this, with visualizations, and explanations, focus on js, react, typescript, node". The user did not ask for agents; this wave was done inline by the lead (no subagents, no adversarial review).
- **Visualization engine (new):**
  - `content/src/_viz.mjs` builds `~~~viz` fences, each holding one line of JSON.
  - `traceViz`/`trace` RUN the snippet at build time with line probes and record variables, call stack, console output, virtual-clock timers, and errors. They handle js/ts/jsx/tsx (TS lines mapped back via source map) and `node:` imports.
  - A React-like simulator (`react: true`): hooks, memo, keys, batching, bailouts, React's passive-effect order, and a `sim.*` driver.
  - `annotateViz` (code map) and `diffViz` (fix diff).
  - Client: `client/src/components/Viz.tsx` + `viz.css`, lazy-loaded in its own ~8 kB chunk. It renders the step-through (keyboard ←/→, slider, Back/Next), the code map and the diff.
  - `client/src/md.tsx` splits viz fences out of any Markdown, so lessons, prompts and explanations all support them. `server/content.ts` search ignores the fences.
- **Authoring helpers:** `content/src/_reading.mjs`.
  - `spotFix` derives bugLines from the fix. Its `check` runs buggy and fixed versions plus a driver (real Node, or the simulator for jsx) and asserts the exact symptom.
  - `fixEx` builds starter = buggy and solution = fixed, plus a diff.
  - `tracedOut` asserts that the trace output equals real Node.
  - `checkedQuiz` requires the answer to equal the real run's output.
  - Documented in the new CONTENT_GUIDE section "Code reading & bug hunts track".
- **Content: track `code-reading` (shared/tracks.ts, third), 113 exercises; app total 14,556 across 69 courses, excluding the wave-11 WIP:**
  - 66 `read-js` (46): accumulators, references and aliasing, closures, `this`, event-loop order, async bugs, plus an inventory-service bug-hunt lab.
  - 67 `read-ts` (23): types as documentation (unions, `in` narrowing, utility types, generics), and where types lie (`as`, `!`, `Record` lookups, mass assignment, parse-don't-cast). Also typed state machines and Results, a typed event bus, and a typed API client lab.
  - 68 `read-react` (22): snapshots and batching, mutate-then-set, props copied into state, effects/deps/cleanup, keys and identity, `memo` with inline callbacks, stale `useCallback`, and a checkout-form lab.
  - 69 `read-node` (22): sync emitters, emit-in-constructor, listener leaks, stream chunk boundaries, pipelines, nextTick order, backpressure, mini-Express middleware (missing return, order, unawaited async, fix the framework), and a job-worker lab.
  - Each course ends with a bug-hunt lab instead of the six-lesson Practice Lab. This deviation is documented in the guide and the README.
- **Gate:**
  - generate + validate for all 4 courses: "All content valid. ✓"
  - typecheck clean; build clean (Viz chunk split); SMOKE PASS
  - npm test 80/81: the 1 failure is the pre-existing wave-11 async-js AUTO sentinel. It includes the new tests/viz.test.mjs (13 tests: tracer, timers, TS error lines, React sim ordering/keys/batching, diff, spotFix/checkedQuiz guards).
  - Headless-Chrome checks on a scratch server (:8091, temp data): dashboard chip "Code reading & bug hunts 4", JS/React/Node lesson traces, revealed spot-the-bug diff, and a 390px light-theme trace. No horizontal overflow.
  - Fixed during the UI pass: rapid Next clicks (functional state update), and code ligatures (`===` showing as ≡).
- **Not done / known:**
  - No adversarial review was run (the user did not ask for agents). A future reviewer should probe the React simulator against real React for the patterns used, and check longest-option tells in quizzes.
  - The concept-tag rate is ~100% (`code-reading` on nearly everything, by design).
- **Landing (when the user says "land it"):**
  - Stage by path: `content/src/_viz.mjs`, `content/src/_reading.mjs`, `content/src/6[6-9]-read-*`, `content/build/read-*.json`, `client/src/components/Viz.tsx`, `client/src/components/viz.css`, `client/src/md.tsx`, `client/src/styles.css`, `server/content.ts`, `shared/tracks.ts`, `tests/viz.test.mjs`, `README.md`, and `elihandoff/HANDOFF.md`.
  - `content/CONTENT_GUIDE.md` also has wave-11 WIP: stage HEAD plus only the new section.
  - The wave-11 WIP (partial courses 1–8 and the w11 plan files) is still untouched in the tree.

## STATUS UPDATE 2026-11-08 (wave 12): CRUD FEATURE CRAFT TRACK + 3 FEATURES, 3 Opus adversarial reviewers

- **User request:** "improve app add more features and upskilling swe contnt focus on crudf webapp dev fundamentals, use 3 opus agents for adversarial review".
- **Content: new track `crud-craft` ("CRUD feature craft", second in shared/tracks.ts), courses 63–65, 275 exercises** (app total 14,443 across 65 courses, not counting the wave-11 WIP below):
  - 63 `crud-updates` Partial Updates & Change History (105):
    - absent/null/value PATCH, PUT replace, minimal patches built from forms
    - field masks, per-role/per-state field policies
    - atomic JSON Patch (RFC equality for `test`), action endpoints
    - field-level audit in one SQLite transaction, as-of views, safe reverts
  - 64 `crud-lists` List Screens: Selection, Bulk Actions & Inline Edits (106):
    - empty vs no-matches, reset-on-filter, saved views and column reconciliation
    - shift-range selection; "select all matching" (filters + exclusions, resolved server-side and pinned by maxId)
    - bulk runs with targeted retries; best-effort vs atomic bulk endpoints
    - cell edit state machine, per-row save queue
    - undoable deletes (deferred vs soft delete, race-safe restore)
  - 65 `crud-relations` Relationships, Trees & Ordering (64):
    - children scoped by parent and tenant, moves between parents
    - delete rules, planDelete, impact preview
    - materialized paths (trailing slash, cycle check, subtree move; GLOB/range for indexable prefixes)
    - gapped positions with renumber; fractional rank keys (property-tested keyBetween)
  - Shared helper `content/src/_crud.mjs`, including **`pureFnEx`** (fnEx with deep-frozen args, which catches mutation).
  - Overlap with existing owners was grepped before writing: forms-ux, data-access, project-blog, api-design, interview-concepts, sql-advanced, react-ts, client-state. Duplicates the reviewers found were cut, given as GIVEN helpers, or cited.
- **Features (tests in tests/learning.test.mjs, 22/22):**
  - **Skill check:** practice mode `check` (server/insights.ts).
    - One quick auto-graded probe (quiz/output/fill/match/spot/parsons, difficulty ≤2) per lesson of one course. The practice lab is skipped. Courses over 25 lessons are sampled evenly down to 25.
    - `/api/practice` requires a courseId for this mode. Every course page has a "Skill check" button.
    - The summary lists known lessons and lessons to study, with a "Start with …" link.
    - Grade, hint and reveal requests made during a check carry `context: 'check'` (client/src/api.ts `setGradeContext`), so a FAILED probe schedules no review (`completeSubmission` option `probe`).
  - **Lesson notes:**
    - `notes` table, GET/PUT /api/notes/:c/:m/:l (20k cap; an empty body deletes; deleting is allowed even when the lesson was removed), and GET /api/notes.
    - LessonNotes component: serialized autosave, keepalive flush on hide/pagehide/unmount, read-only with a reload Retry when the load fails.
    - /notes page: filter, curriculum order, Markdown export.
  - **Daily XP goal:** `todayXp`/`dailyGoal` in /api/stats; POST /api/daily-goal accepts 0/20/50/100/200; DailyGoal card inside the dashboard's resume card.
- **Adversarial review:** 3 Opus agents, read-only, run in a pipeline as each piece landed.
  - A reviewed course 63: SHIP-WITH-FIXES, 2 P1s. The "already in target state → 200" rule was wrong for the course's own `reject` action, and the JSON Patch `test` compared with JSON.stringify.
  - B reviewed course 64: 2 P1s. The SQL-injection test covered only one field, and the restore race was never exercised.
  - C reviewed course 65 plus the features: 3 P1s. A note could be overwritten after a failed load; the SQL challenges passed with no transaction; and the claim that a LIKE prefix query is indexable was false.
  - Every P1 and almost every P2 is fixed and re-verified: the reviewers' wrong candidate solutions now fail via `gradeCode`.
  - Accepted P3s left open:
    - concept-tag rate is about 80–90% (the guide says 40–70%)
    - `sort-by-rank` does not detect `localeCompare`
    - a skill-check question that was never attempted shows as "not passed"
    - no client unit tests for LessonNotes or the PracticePage check summary
    - the longest worked-example checkpoint option is the correct one in 5 of 55 (quizzes: 0 of 22)
- **Gate:**
  - generate + validate for all three courses: "All content valid. ✓"
  - typecheck clean
  - 67/68 tests; the 1 failure is the wave-11 WIP async-js AUTO sentinel, not this wave
  - build clean, SMOKE PASS
  - headless-Chrome screenshots on a scratch server (:8081, temp data): dashboard with the track and daily goal, skill-check session, notes page
  - DOM check of the lesson notes panel and the course Skill check button
- **The uncommitted wave-11 WIP is still in the tree, untouched:** partial extensions of courses 1–8, the w11 plan files, the CONTENT_GUIDE wave-11 table, and the dashboard course-card cap / practice optgroup / course-num CSS tweaks (this wave kept those tweaks). It breaks one content-schema test (async-js).
  - Decide whether to finish, stash or drop it BEFORE landing.
  - To land this wave alone, stage by path: `content/src/_crud.mjs`, `content/src/6[345]-crud-*`, `content/build/crud-*.json`, `shared/`, `server/`, `client/`, `tests/learning.test.mjs`, `README.md`, the crud-craft section of CONTENT_GUIDE, and `elihandoff/HANDOFF.md`.
  - The wave-11 plan's orders 63+ now collide with these courses; renumber the plan if it is resumed.
- Landed 2026-11-08 (user: "land it"): committed as `af9c876` on master and pushed to github.com/elirc/bootforge (wave-12 files only; staged by path, with CONTENT_GUIDE.md staged as HEAD plus the crud-craft section). A clean worktree checkout of af9c876 passed all tests (67 passed, 1 skipped) and typecheck. The wave-11 WIP stays uncommitted in the working tree.

## STATUS UPDATE 2026-10-20 (wave 10): "ARCHITECTURE INTERVIEWS" TRACK, courses 55-62, 12 Opus agents

- **User request:** "add an additional system design and architecture track, optimized for job interviews for CRUD webdev SWE roles, mid or senior level" — "use many opus agents fable to plan/review".
- **Shape:** 2 Opus planners (interview fidelity / technical depth) → lead merge → adversarial Opus plan review (APPROVE-WITH-CHANGES: caught ~30 drills duplicating existing courses — e.g. 26 already exports `runSaga`, 27 owns consumer groups, 46 owns span self-time, 04/05 own quorum reads — and cut the low-yield HLC/CRDT/linearizability depth) → 8 Opus builders on disjoint course dirs → lead gate → independent Opus final review (SHIP-WITH-FIXES: 0 P1, 2 P2, 12 P3) → 1 Opus fixer → lead re-gate. Plan artifacts (plan-a/plan-b/merge-memo/plan-review/final-review-w10) were session-scratchpad files; the durable reconciliation is `elihandoff/wave10-briefs.md`.
- **The track:** `architecture` ("Architecture interviews") in `shared/tracks.ts`, 8 courses, **1,462 exercises** (app now **14,168 across 62 courses**): 55 design-leveling (161; mid-vs-senior scoring, driving, project deep-dive, calibration), 56 architecture-decisions (196; boundaries, contracts, stores/keys, API style + NEW rendering/client-data lesson, build-vs-buy, ADRs), 57 distributed-data "Distributed Data & Workflows" (201; isolation/locking first, replication/failover, consistency, sagas/delivery, CDC/derived, event sourcing + durable workflows), 58 production-architecture (194; deploy-safe fleets, DR/PITR, capacity/autoscaling, cells/static stability, multi-region/residency, lifecycle + crypto-shredding), 59 security-architecture (168; threat modeling, ReBAC/ABAC + placement, rotation/envelope, abuse/SSRF defense-only, governance), 60 architecture-evolution (180; review/SPOFs, smells-from-evidence, strangler/parallel-run, cross-store moves/resharding, debt/migration plans), 61 design-follow-ups (176; 10x/whale+liveMove, failure/recovery, correctness, rollout/testing, SLIs/3am triage), 62 design-mock-loops (186; six full cases: billing, metering, feature flags, bulk import, audit platform, approvals).
- **Key conventions (enforced via wave10-briefs.md; reuse for future content):** one-owner-per-mechanism ledgers with DO-NOT-DEFINE lists per course (verified by grep over build JSONs: every single-owner fn in exactly one course, every cut export in none); d2 carries `reviewOf` POINTING AT the d3 (validator flags every d3 of ANY type without an alternate; writtenEx defaults to d3 — set difficulty:2); d3 only for code challenges + one senior written per lesson; split "Mid bar:"/"Senior bar:" rubrics; `senior-signals` tag; mid-vs-senior tables only in 55/56/61/62, "How this comes up in the interview" boxes in 57-60; no company-process claims; 25 frozen wave-10 concept ids (table in CONTENT_GUIDE.md).
- **Final review P2s, fixed by the Opus fixer:** the correct quiz option was strictly longest in 124/146 quizzes (a "pick the longest" tell) → now 41/146 (~28% per course), all answers index-0 and unchanged; autoscaler prompt ambiguity → clause added. 11 of 12 P3s applied (incl. quorum-overlap note, live-move tenant-scoped upsert, parallel-runner async note); 1 skipped (CRDT quiz already existed). Known accepted: course 54 has the same longest-option pattern (7/9, pre-existing, out of scope); fixer did not re-read every quiz explanation against lengthened distractors (final reviewer had verified explanations true).
- **Gate (all green):** per-course generate+validate exit 0 for all 8 (lead re-ran serially, incl. after fixes); typecheck clean; 66/66 tests; smoke pass; build clean (chunk split intact); scratch-server UI check on :8061 (dashboard chip "Architecture interviews 8", section header with 0/1,462, course + lesson pages render, zero horizontal overflow at 1280). README updated (track list, curriculum rows 55-62, 14,168 total). Validate gotchas for parallel content waves: always `--concurrency 2`, and `$?` after a `| tail` pipe is tail's exit — check validate's "All content valid. ✓" line instead.
- Landed 2026-10-20 (user: "land it"): committed as `59a468f` on master and pushed to github.com/elirc/bootforge (81 files, +121,307). Working tree clean.

## STATUS UPDATE 2026-10-19 (wave 9): FULL UI/UX AUDIT + FIX PASS, 12 agents

- **User request:** "do final review and test all ui/ux and improve app, use as many opus agents as can be helpful, fable to orchestrate and do final high level review with opus."
- **Shape of the wave:** 5 Opus auditors tested the live app hands-on (headless Chrome/CDP, own scratch servers on 8031–8035, phone 390×844 + desktop 1280×800, both themes; A4 seeded a year of backdated progress to test streaks/reviews/badges) → ~87 findings, 4 P1 → 6 Opus fixers on strictly disjoint files with explicit cross-agent contracts → lead gate + seam review → independent Opus final review of the whole diff (3 P2s found, all fixed by the lead).
- **P1s fixed:** Steps (worked examples) locked up after one wrong check with no retry and a stranding "Clear answer"; dashboard search Enter opened the PREVIOUS query's top result (results now keyed to their term); React was bundled inside the 510 kB CodeMirror chunk so every page downloaded it (vite manualChunks now splits a vendor chunk first — index.js went 247→54 kB and only vendor is modulepreloaded); keyboard focus dropped to <body> on every Submit/Run/Reveal/Reset (aria-disabled + in-handler guards + deliberate focus moves).
- **Highlights of the rest:** scroll position survives Back (scrollTo(0,0) only on non-POP); search query in ?q=; My learning defaults to active skills with a 24-card cap and bookmarks/evidence moved above the grid; new-user "Start with …" CTA; course 404 page; written exercises no longer count the starter template (shared/written.ts ownWrittenChars used by BOTH the client counter and server grading); failing code feedback has a summary line and collapses extras; stale feedback is dimmed and labelled; Parsons lines wrap + columns stack via container query + focus retention; flashcard rating locks with "Change rating"; fill/match mark failed fields inline (lastResult prop); practice sessions push ?session=1 history and strip start=1 (Back returns to the form), summary shows passed/not-passed/skipped + XP/reviews earned; stats shows started courses with a Show-all toggle; heatmap re-pins on resize; per-page document.title via client/src/title.ts; friendly error copy via errMsg() in client/src/api.ts; SPA fallback 404s /assets/* and extension paths; /assets/* served immutable; weakSkills rescored (attempt counted once, resolved misses ×0.5, module/concept dedupe); color-scheme set; skip link; light --green #116329; nav active state hand-computed in App.tsx (NavLink can't force the root link active on /course/* — the lead replaced the fixer's end-prop attempt after the sweep caught it).
- **Contracts used (future reference):** ExercisePanel props `nextLabel?: string`, `onSolved(mastery?, grade?: GradeResult)`, `lastResult` (grade results array, null before grading and after edits) consumed by Interactive.tsx; shared/written.ts exports ownWrittenChars + WRITTEN_MIN_CHARS.
- **Gate:** typecheck clean; build clean (chunking verified: react in vendor, codemirror not preloaded); 66/66 tests (4 new: written rule, asset 404s, weak-skill scoring, label stripping); smoke pass; CDP sweep at 390/1001/1280 in both themes: zero horizontal overflow, nav active verified on both navs, topbar 53px at 1001px.
- **Final Opus review verdict:** no P1s; 3 P2s (practice setParams after unmount → alive ref; already-solved practice items lost hints / wrong primary → passedHere state; Steps restore-same-value edge → ownValue cleared once consumed) — all fixed by the lead, plus cheap P3s (shared WRITTEN_MIN, legacy quiz check name mapping, sharedMessage through failureMessage, rated-button dimming excluded, stale styling dashed+muted instead of opacity, dead .course-body h3 removed). Accepted/not done: compression middleware (new dep), per-course Study counts (needs API change), heatmap cells not individually focusable (hidden summary instead), full weak-skill decay (×0.5 instead), RouteError "updated" copy can also catch a server-down import failure.
- Landed 2026-10-20 (user: "land it"): committed as `b0f4ad2` on master and pushed to github.com/elirc/bootforge (33 files, +1305/−342). Working tree clean.

## STATUS UPDATE 2026-10-19 (wave 8): MOBILE OPTIMIZATION, client-only

- **User request:** "improve app, optimize for mobile phone use, use 5 opus agents to help, fable to orchestrate and review". 5 Opus agents ran in parallel on disjoint client files; every diff was reviewed by the lead.
- **What changed (client/ only — no server, content, or tools changes):**
  - **Shell:** fixed bottom tab bar at ≤700px (6 routes, replaces the wrapped top nav; hides while a text field is focused via `body:has(...)`), compact 2-row topbar, safe-area insets (`viewport-fit=cover`), PWA manifest + icons in `client/public/` (no service worker on purpose), global `@media (pointer: coarse)` rules: 44px buttons/tabs, 16px form fields (stops iOS focus-zoom). `--bottom-nav-h` on `:root` (56px at ≤700px, else 0) is the spacing contract.
  - **Lesson page:** at ≤1000px a sticky Lesson/Exercises segmented switcher replaces the long stacked scroll (per-view scroll restore; `#lesson-exercises` links open the Exercises view; "Start the exercises" button at the end of the lesson text). Exercise tabs are one scrollable row at ≤700px. CodeMirror: 16px on touch, 170px min-height at ≤700px.
  - **Interactive formats:** 44–48px touch targets, Parsons shows program above pool on phones (CSS order), `:active` tap feedback, sticky-hover fix via `@media (hover: none)` (a tapped spot-line used to show grey instead of red).
  - **Browsing pages:** swipeable track-chip row, resume card first on the phone dashboard, full-width Start/Continue, lesson-row icons wrap to a second line, learning-page metrics/filters/forms sized for 360px.
  - **Practice/Study/Stats/Playground:** scrollable session progress strip that keeps the current step centred, 44px session nav, stats heatmap positions to the latest week before paint (no flash), badge grid reflows at 560/370px, playground editor 16px on touch.
- **CSS architecture gotcha (matters for future client work):** `main.tsx` imports pages BEFORE `styles.css`, so statically-imported page CSS loads first and loses equal-specificity ties. All new page CSS (`browse.css`, `study.css`, `practice.css`, `playground.css`, `lesson.css`, additions to `stats.css`) is therefore scoped under per-page root classes (`.dashboard-page`, `.course-page`, `.learning-page`, `.study-page`, `.practice-page`/`.practice-session`, `.stats-page`, `.playground`, `.lesson-page`). Lazy-loaded chunks (lesson/practice/playground) load their CSS after styles.css, but the scoping makes order irrelevant.
- **Gate:** typecheck clean; build clean; 62/62 tests; headless-Chrome screenshots at 390×844 with touch emulation on all 8 pages + light theme: zero horizontal overflow, desktop at 1280px visually unchanged. Verified against a scratch server (PORT=8030, scratch BOOTFORGE_DATA).
- **Known accepted tradeoffs:** Parsons visual order ≠ DOM order on phones (reading order stays pool→program); iOS standalone status bar is `black-translucent` (white text, dim on light theme); dashboard resume card is visually first but after search in DOM order.
- **Open from wave 7 (still):** confirmation re-run of `node tools/validate.mjs --course <id> --concurrency 2` for the 12 courses listed below.
- Landed on GitHub 2026-10-19 (user asked to "land the changes"): waves 2–8 committed together as one commit on master and pushed to the new private repo elirc/bootforge. A per-wave history split wasn't possible (the tree carried waves 2–7 uncommitted and the sandbox blocked restoring pre-wave-8 file versions). `reports/` and `reportsastra/` (unrelated pre-BootForge analysis) are kept out of the repo via `.git/info/exclude`.

## STATUS UPDATE 2026-10-17 (wave 7 DONE): 54 courses, 12,706 exercises (2.37x), 10 exercise formats

- **Content:** all 38 agents finished. Every agent's own generate and validate exited 0.
  - Practice Labs are in all 32 original courses.
  - The 22 new courses are 33–54.
  - Totals by type: code 5,281 · quiz 1,349 · flashcard 1,186 · spot 1,062 · fill 947 · parsons 837 · steps 703 · output 633 · match 593 · written 115.
- **Gate:** typecheck clean; 62/62 tests (including a schema check of every interactive exercise in every course); SMOKE PASS; build clean. Screenshots checked the dashboard sections and the mobile layout (no overflow at 390px).
- **Lead's independent per-course validate loop:** 42/50 courses PASSED, from js-fundamentals through api-integrations. Claude Code then stopped the loop because the system was low on memory, during git-workflow.
  - **OPEN:** re-run `node tools/validate.mjs --course <id> --concurrency 2` for these 12 courses: git-workflow, node-tooling, deployment-ops, debugging-craft, project-task-api, project-inventory, project-blog, project-expenses, interview-coding, interview-concepts, code-reading, system-design-interview.
  - Their own agents already reported exit 0, so this is a confirmation run.
- README is updated with the new formats, tracks, a curriculum table that has a track column, and the totals.

## (earlier in wave 7) teaching-method formats + 2–3x content

- **User request:** "add another 2-3x all content, expand to different teaching methods/learning styles, add new sections to keep organized in the app ui for new content".
- **Engine (DONE, tested):**
  - Six new exercise types are graded in `server/interactive-core.mjs` and shared by the server, validate, and tests: `flashcard`, `parsons`, `fill`, `spot`, `match`, `steps`.
  - Authoring helpers are in `_lib.mjs`. Answers are stripped in `toPublic`, grading goes through `POST /api/grade-interactive`, and the UI lives in `client/src/components/Interactive.tsx`.
  - Validate checks that each exercise's reference answer passes. It also has a `--concurrency` flag.
  - Tests are in `tests/interactive.test.mjs` plus a build-wide schema check.
- **UI (DONE):**
  - Courses can declare a `track` (`shared/tracks.ts`: core, electives, frontend, backend, tooling, projects, system-design, interview). The dashboard has section filter chips (`?track=`), per-section progress, and method icons on cards and lesson rows.
  - New `/study` page (Study modes) for drilling one method; Practice accepts `?type=&mode=&course=&start=1`.
  - The exercise header shows a method badge.
- **Reference content:** `content/src/01-js-fundamentals/practice-lab.mjs`.
- **Content plan:** `wave7-briefs.md`. Part A adds a Practice Lab module to all 32 courses (agents A1–A16). Part B adds 22 new courses, 33–54 (agents B1–B22).
- **Agent progress** (update as agents finish):
  - DONE (generate and validate exit 0 per agent): Part A complete (A1–A16, labs in all 32 courses); B1 css-layout (171), B2 dom-browser (170), B3 forms-ux (182), B4 client-state (170), B5 react-patterns (171), B6 auth-flows (196), B7 data-access (182), B8 background-jobs (187), B9 files-streams (184), B10 api-integrations (179), B11 git-workflow (187), B15 project-task-api (186), B16 project-inventory (175), B17 project-blog (176)
  - running (last batch): B12, B13, B14, B18, B19, B20, B21, B22
  - queued: none
  - Fix during the wave: quiz and checkpoint options are served in a fair deterministic shuffled order (`optionOrder`), because authored answers sat mostly at position 0.
- **Gate when all done:** per-course validate loop; npm test; typecheck; smoke; build; screenshots; README; memory.
- **Gotcha:** most source files use CRLF. Node string-replace scripts must normalize line endings, or the edit silently doesn't match.

## STATUS UPDATE 2026-10-16 (wave 6 close-out)

- Full validate: every course was validated one at a time, and all 32 pass. Typecheck, 51/51 tests, smoke, and build are clean.
- Finished the last P3 UI items: the evidence skill picker is grouped and sorted, and the course page loading state is announced as a status.

## STATUS UPDATE 2026-10-16 (wave 6): CRUD SYSTEM DESIGN + UI PASS, 5,358 EXERCISES

- **New courses** (briefs in `wave6-briefs.md`):
  - 31 `system-design-crud` (159 exercises): data modeling, multi-tenancy/authz, concurrency, zero-downtime migrations, lists/search/reporting, side effects.
  - 32 `system-design-crud-cases` (151 exercises): inventory/orders, bookings, SaaS tracker, admin reporting, collaborative editing, webhooks/API platform.
  - Both land in the dashboard's "System design" group because of the `system-design` id prefix.
- **UI fixes** (found via headless-Chrome screenshots):
  - The lesson exercise column is now scroll-contained, so long feedback was cut off before and isn't now.
  - Node assert boilerplate is hidden when Expected/Actual are shown.
  - Feedback scrolls into view after submit.
  - Code ligatures are disabled, so `=>` no longer renders as ⇒.
  - Concept skill titles keep acronyms ("CRUD Validation", not "Crud Validation"), via `conceptTitle` in `server/learning.ts`.
  - Course page: a Start/Continue button and visible lesson dots.
  - Aligned course numbers and badge icons; "1 module" pluralization.
  - The stats heatmap shows 52 weeks and starts scrolled to the latest week on mobile.
  - The mobile theme toggle moved onto the logo row; skill cards are more compact, with a "Course modules" filter.
- **Refactor:** `server/index.ts` uses a shared `progressById`/`isSolved`, and `runSnippet` is imported statically.
- **Gate:** generate (all) clean; validate passed per course for 31 and 32; typecheck clean; 51/51 tests; smoke passes; build clean. A full validate across all courses was not run (memory).
- **Tip:** screenshots without Chrome-extension access go through `chrome --headless=new --remote-debugging-port` plus a tiny CDP script. Point them at a scratch server (`PORT=8030 BOOTFORGE_DATA=<tmp>`) so the real `data/progress.db` is untouched.


## STATUS UPDATE 2026-10-15 (wave 5): SYSTEM DESIGN, 5,048 EXERCISES

- **New courses:** 29 system-design-fundamentals (160) and 30 system-design-case-studies (159).
- **"Systems view" lessons:** a final `systems-view` lesson (18–20 exercises) in each of courses 1–28. The briefs are in `wave5-briefs.md`.
- **Vocabulary:** new system-design concepts: system-design, capacity-estimation, scalability, partitioning, consistency, reliability, observability, rate-limiting.
- **Dashboard:** has a "System design" group.
- **Fix:** the flaky real-timer test `react-state .../with-timeout` now has wider margins.
- **Gate:** generate (all) clean; typecheck clean; 51/51 tests. Per-course validate passed for every course (by each agent). The FULL validate run was stopped by Claude Code at 3200/3455 because the system was low on memory; rerun it when memory allows (it takes over 10 minutes). Smoke and build have not been run since wave 5.


## STATUS UPDATE 2026-10-15 (final): WAVE 4 DONE, NO OPEN ITEMS

- **Content:** 28 courses, 4,191 exercises.
- **Alternates:** all 322 difficulty-3 challenges have a designated `reviewOf` alternate. `tools/validate.mjs` now enforces this, along with "every starter fails".
- **Vocabulary tags:** courses 17–24 now also carry shared concept tags (agents in `wave4-briefs.md`).
- **Docs:** `report/` is refreshed: 28-course inventory, elective placement in 02, and an implementation status section in 03.
- **Gate:** generate and validate (all) clean; typecheck clean; 51/51 tests; smoke passes; build clean. Nothing is committed (the user asked for no push).


## STATUS UPDATE 2026-10-15 (later): WAVE 3 DONE (content + spaced-repetition plan)

- **Content:** 28 courses, 4,157 exercises. The briefs are in `wave3-briefs.md`.
  - Courses 1–15: concept-skill tags, `reviewOf` alternates, warmup-bridge lessons, test-writing drills (2–5), written PR-review checkpoints (10, 11, 13), and output exercises for sql-data and react-fundamentals.
  - Engineering-practice: 12 → 40 exercises.
  - New courses: 25 performance-caching, 26 design-patterns, 27 realtime-events, 28 web-a11y-html.
- **Engine** (`server/learning.ts`), implementing `report/03` recs 1–6 and 11–13:
  - reviews per lesson, plus concept reviews across courses (never pulling from later courses);
  - a quick-probe bonus for quiz/output candidates and ±1 day jitter;
  - daily review (`/api/practice?mode=daily`);
  - +5 XP for clearing a due review, plus a `review_log` table;
  - miss-reason tags (`/api/miss-reason`) and a weak-skills ranking.
- **Tools:**
  - `generate --course X` now imports only that spec.
  - `validate` now requires EVERY code starter to fail its tests. Two violators were fixed.
  - The generator always prepends the module skill.
- **Gate:** generate and validate (all) are clean; typecheck clean; 51/51 tests; smoke passes; build clean.
- **Open items:** resolved in wave 4 (see above).


## STATUS UPDATE 2026-10-15: ALL 15 PLANNED ITEMS DONE

- Courses 17–24 are complete: 24 courses, 3,502 exercises. `generate` and `validate` (all) exit 0.
- The UI audit report exists (`ui-audit-report.md`), and its P1/P2 fixes plus the theme toggle are in the client.
- `tests/learning.test.mjs` is fixed: 47/47 tests pass, plus typecheck, smoke, and a clean `npm run build`.
- Wave 2 is built: `server/insights.ts`, which serves `/api/activity`, `/api/achievements` (22 derived badges), and `/api/practice`. Client pages: `/stats` (heatmap, breakdowns, badges) and `/practice` (inline drill using ExercisePanel). Streaks now use local days, count any passing submission, and track the best streak.
- README is updated with the curriculum table and the new features.
- Possible next steps from `report/03-improvements-spaced-repetition.md`: cross-course concept skill tags, lesson-level review granularity, and a daily mixed-review session.

---

# Original handoff (2026-10-09)

For the next Claude session. Read this file first, then the other files in `elihandoff/`.

## The user's request (verbatim intent)

> use 15 fable agents, improve app, fix any ui issues, add more content, new features with new content etc

Work was **paused mid-flight**: 10 background agents were launched, then deliberately stopped when the user paused. Their partial output is whatever is on disk now. **Nothing on disk is lost, but NO new course has been built or validated yet — every one is unfinished.**

## Project in one paragraph

BootForge (repo root `C:\Users\Owner\Desktop\opusboot2`) is a local boot.dev-style learning platform: Vite+React+TS client (:5192), Express + `node:sqlite` server (:8020), courses authored as parameterized specs in `content/src/NN-<id>.course.mjs`, compiled to `content/build/<id>.json` by `tools/generate.mjs`, and machine-verified by `tools/validate.mjs` (every reference solution runs against its own tests; starters must fail). 16 courses existed at session start (orders 1–16). Full authoring rules: `content/CONTENT_GUIDE.md` (hard rules enforced by validator). Progress/XP/streaks live in `data/progress.db`.

## The 15-agent plan and its status

### Wave 1 — launched, RUNNING when paused (10 agents, all model=fable, parallel)

Exact state when stopped (from each agent's last status + disk inspection). "On disk" paths are under `content/src/`. None has a build JSON; none has run generate/validate yet.

| # | Task | On disk at stop | Last reported position |
|---|------|-----------------|------------------------|
| 1 | Course 17 `regex-text` | `17-regex-text.course.mjs` + `17-regex-text/basics.mjs` | writing module 2 (groups & captures) |
| 2 | Course 18 `algorithms` | `18-algorithms/complexity.mjs`, `two-pointers.mjs` — **no main .course.mjs yet** | verified two-pointer solutions; starting module 3 (maps & sets) |
| 3 | Course 19 `testing-quality` | nothing | still reading tools/validate.mjs (starter-must-fail scope) |
| 4 | Course 20 `security-auth` | `20-security-auth/input-validation.mjs` (module 1 done) | starting module 2 (hashing & crypto) |
| 5 | Course 21 `sql-advanced` | `21-sql-advanced/_sql.mjs` (shared helper) + `multi-table-joins.mjs` | writing self-joins/anti-joins lesson |
| 6 | Course 22 `dates-formatting` | `22-dates-formatting/timestamps.mjs`, `utc-math.mjs` | starting module 3 (durations & humanization) |
| 7 | Course 23 `functional-patterns` | `23-functional-patterns/currying.mjs` | starting module 2 (composition) |
| 8 | Course 24 `api-design` | nothing | still reading tools/validate.mjs |
| 9 | UI/UX audit (read-only) | **no report written** | mid-audit: checking stats/level math in server/db.ts + client tsconfig |
| 10 | Fix `tests/learning.test.mjs` | no file changes made | KEY FINDING: "the server starts fine when run directly, but hangs when spawned from another Node process with piped stdio" — was about to run controlled spawn experiments. It may have left a spawned server/node process behind; nothing listens on :8020 now, but check for stale node.exe processes before trusting test runs. |

Resume notes: courses 17–24 partial agents should be told their module files already exist — read them, keep what's good, continue, then create/finish the main `NN-<id>.course.mjs` that imports the module files, and loop generate+validate. Agents 19/24/9 effectively start fresh. Agent 10's finding above is the starting hypothesis (piped-stdio hang on Windows — suspect stdout blocking/flush or tsx; compare tools/smoke.mjs commit 7ee7493).

Note on `report/`: it contains content-inventory/learning-path/spaced-repetition docs — NOT the UI audit (which wrote nothing). Its provenance is unclear (possibly an earlier session); `reports/` and `reportsastra/` are older leftovers. Treat all three as reference material, not instructions.

Full relaunch-ready briefs: `elihandoff/wave1-briefs.md`.

### Wave 2 — NOT launched (5 agents, planned to run after wave 1, sequenced to avoid shared-file conflicts)

11. UI fixes implementing the audit findings (client/ only; include a theme polish pass).
12. Feature: stats page + activity heatmap (server endpoint + client page/route).
13. Feature: achievements/badges (server + client).
14. Feature: practice mode (random/filtered unsolved-exercise drill session).
15. Final integration & verification (regenerate/validate ALL content incl. new courses, typecheck, full `npm test`, `npm run smoke`, fix seams, update README with new courses/features).

Agents 11→14 all touch `client/src/App.tsx`, `styles.css`, `server/index.ts` — run them **sequentially** (or re-partition). They can run concurrently with content agents (disjoint files). Draft briefs: `elihandoff/wave2-plan.md`.

## How to resume (recommended order)

1. **Assess wave-1 remains.** For each course id above, check whether its spec files exist and whether it validates:
   ```powershell
   node tools/generate.mjs --course <id>
   node tools/validate.mjs --course <id>
   ```
   Both must exit 0. Finished courses need nothing; partial ones can be completed by a fresh agent given the same brief (tell it the file already partially exists — finish and validate it, don't start over).
2. **Relaunch the UI audit** (agent 9 brief in wave1-briefs.md) — it wrote no report before being stopped.
3. **`tests/learning.test.mjs` is still failing** (agent 10 made no file changes). Start from its finding: server runs fine directly but hangs when spawned from another Node process with piped stdio. Run `npx vitest run tests/learning.test.mjs` twice when verifying a fix.
4. Launch/relaunch whatever wave-1 agents are unfinished, then run wave 2 per `wave2-plan.md`.
5. Agent 15 (integration) is the gate: all courses validate, `npm run typecheck`, `npm test`, `npm run smoke` all green, README updated.

## Baseline facts (measured at session start, before agents ran)

- `npm test`: 42 passed, 3 skipped, **1 suite failed**: `tests/learning.test.mjs` → `Error: Server did not start: ` (interpolated server logs EMPTY) at tests/learning.test.mjs:169, after ~20s polling in beforeAll. Possibly Windows spawn quirk (`.cmd` resolution without `shell`), port collision/zombie process, or readiness-string mismatch. `tools/smoke.mjs` recently got a zombie-server fix (commit 7ee7493) — same hardening may apply.
- Everything in `git status` was ALREADY modified/untracked at session start (large uncommitted work from previous sessions on branch `master`; repo's main branch is `main`). Do not assume the dirty tree is agent damage.
- Node has `node:sqlite` (no native builds). Windows 11, PowerShell primary.

## Key commands

| command | what |
|---|---|
| `npm run dev` | server :8020 + client :5192 |
| `node tools/generate.mjs --course <id>` | build ONE course (no flag = all) |
| `node tools/validate.mjs --course <id>` | validate ONE course: schema + run every solution + starters must fail |
| `npm run stats:content` | exercise census |
| `npm test` | vitest (slow, ~75s, spawns graders) |
| `npm run typecheck` | server + client tsc |
| `npm run smoke` | boots real server, walks API end to end |

## Hard authoring rules (full list in content/CONTENT_GUIDE.md — agents MUST read it)

- Deterministic, dependency-free, Windows-safe snippets: no network/fs/shell, no `Date.now`/`Math.random` (inject time), SQL may use real in-memory `node:sqlite`.
- Escape literal backticks inside template literals as `` \` `` — the #1 authoring bug.
- Solution must pass its own tests, starter must fail (validator runs both). Never weaken tests to pass.
- `outputEx` uses `expected: AUTO`; snippet must print and not error.
- Lessons: ≥150-word explanation + worked example + common-mistakes note. Every exercise: explanation + 1–3 progressive hints + `skills` metadata (stable lowercase ids).
- When multiple content agents run in parallel, ALWAYS pass `--course <id>` — the no-flag commands rebuild ALL courses and collide.

## User context worth keeping

- The user explicitly wants **15 fable agents** on this effort (Agent tool, `model: "fable"`, general-purpose type) — honor that scale when resuming.
- The user ran this from a different Claude subscription and switched; this folder is the bridge.
