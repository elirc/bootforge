# BootForge — Session Handoff

## LANDED 2026-11-14: commit e043e8a on master, pushed to github.com/elirc/bootforge (user: "push to github all changes")
- This also includes:
  - the bug-hunt spoiler fix: code maps fold until the hunts are solved;
  - "Go deeper" notes for all 664 core lessons (`content/deep/`, `tools/deep.mjs`).
- The final gate re-run was killed by low system memory during typecheck, and the user chose to push anyway. The previous full gate was green; targeted checks after the last changes passed.
- **First thing next session:** run `npm run typecheck`, `npx vitest run`, `npm run build` and `npm run smoke`, one at a time, on a machine with free memory. Then run the rv3 adversarial review (Opus agents are limited until 2026-11-20).

## STATUS UPDATE 2026-11-14 (wave 15 round 2): ALL PLANNED WORK BUILT AND GATED

- **Start with `opus55review/FINAL-REPORT.md`.** It has the overview of every change, before/after numbers, the gate results and the open items.
- The plan was `opus55review/r2/PLAN.md` + `WAVES.md` + `briefs/`. Per-agent notes are in `opus55review/impl/*.md`.
- The merge of agents' shared data is re-runnable: `node tools/merge-impl.mjs --write`. It rebuilds course-meta.json and archive.json from `impl/int1-baseline/`, plus every finished agent's JSON, plus `impl/int1.json` for lead decisions. It also regenerates the marker blocks in CONTENT_GUIDE and README.
- **Gate at the end** (one process at a time):
  - typecheck;
  - vitest 300/300;
  - build;
  - SMOKE PASS;
  - all 73 course builds validate;
  - 54 key-ideas files valid;
  - tells: 0 active courses over;
  - four `validate-project` runs: results in FINAL-REPORT.
- **Next steps, in order:**
  1. Run the final adversarial review from `opus55review/r2/briefs/rv3.md` (three read-only reviewers: engine, content, projects). It was skipped because Opus agents hit the weekly limit (resets 2026-11-20).
  2. Fix its P1/P2 findings.
  3. Re-run the gate.
  4. Commit only when the user says "land". Stage by path, and exclude `opus55review/impl/int1-baseline` if it is large.
- The real `data/progress.db` has 0 rows, so cut or moved exercise ids orphan nothing.
- **Lessons learned:**
  - Keep about 6–10 concurrent agents. 12 or more caused stream stalls and memory kills.
  - A stalled agent resumes fine through SendMessage.
  - Run full validate, vitest and validate-project one at a time.

## STATUS UPDATE 2026-11-13 (wave 15, "finish all improvements"): STOPPED BY USER MID-WAVE, NOTHING COMMITTED

**Read this block, then `opus55review/README.md` (the plan), `opus55review/impl/BRIEF.md` (working rules used by
the agents) and `opus55review/impl/BATCH2.md` (the per-course-group content spec). Every finished agent wrote
`opus55review/impl/<agent>.md` (what changed, contracts, verification) and `<agent>.json` (shared data for the lead).**

### Safety nets
- Snapshot of the tree after phase 0 (before any wave-15 agent ran): `git show refs/backups/wave15-phase0`
  (a local commit object, not a branch, not pushed). Diff the current tree against it to see all agent work.
- Wave-11 WIP: `git stash list` → "wave-11 WIP (dropped by user …)". The user chose to drop it; do not re-apply.
- `npm run typecheck` was clean at the moment work stopped (2026-11-13). Nothing else was re-gated after the stop.
- Another interactive Claude session ("bootforge-master-4b") was busy at the same time; check `git status` for
  edits that are not described here before trusting this list.

### User decisions in force (2026-11-12)
No Claude/LLM API features in the app (content *about* LLM APIs is fine). Cut/merged courses go to the Archive
(`content/archive.json`, `/archive` page), never deleted. Keep the server's default bind address. No new npm deps;
React 18 / Express 4 stay (React 19 / Express 5 taught as concepts). Commit only when the user says "land".

### Batch 1 (engine, tooling, projects): ALL DONE, each gated by its agent
| agent | delivered (details in `opus55review/impl/<agent>.md`) |
|---|---|
| v-grader | `tools/mutate.mjs` (mutation smoke test; full run done: 3,095 survivors of 23,715 mutants in 1,808 exercises, per course in `impl/mutants/<course>.json` + `SUMMARY.md`); `forbid` (any/as/non-null/ts-ignore via AST); `domEx` (`content/src/_dom.mjs`, `env: 'dom'`); `testEx` (`_testing.mjs`, learner writes tests graded against buggy variants); `structure` refactor rules; `compileQuiz` (`_ts.mjs`); validator warnings; `server/analytics.ts` + `/api/item-stats` + `tools/item-report.mjs`; learner-code isolation hardening |
| f-formats | interactive types `trace` (`traceStateEx`, async), `estimate`, `review` (diff review with tagged flags), `branch` (debugging path); Parsons `groups`; fill quote/whitespace tolerance; Viz keyboard; simulator throws on `useLayoutEffect`/setState-in-render; `_lib.mjs` passes `forbid/structure/env/html/suite/refactor` through; `impl/parsons-swappable.txt` (50 flagged) |
| m-mock | `diagram` type (`server/diagram-core.mjs`, `content/src/_diagram.mjs` `diagramEx`, `DiagramEditor.tsx`, critique mode); mock interview mode `/mock` (`MockPage.tsx`, `server/mock.ts`, `server/mock-core.mjs`, `content/mocks/*.json` six cases, `mock_sessions` table) |
| e1-engine | per-item FSRS scheduler (`server/scheduler.ts`), recode reviews, per-card flashcards, confidence (Sure/Not sure), first-try + mastery gate + redo queue, effort XP + verified streak, skill-milestone badges (old = legacy), remediation, Progress growth/forecast, auto project evidence, hint ladder + `allowHelp`, export of new tables; `server/learning-routes.ts` |
| e2-daily | daily session CTA + recap + done state, weekly ritual, core-set rules in `tiers-core.mjs` (≤5 core, ≤2 code, dedupe; core 3,206 → 2,716, ~173 h), reading time in estimates, adaptive placement check (~15 min), Practice modes Daily/Drill/Check/Timed, lesson page (closed-book capstone, pretest, recap card), course page "Extra practice", theme follows OS |
| p2-projects | real projects `content/projects/inventory-api` (10 steps, 53 checks) and `ship-it` (10 steps, 65 checks: real git scenarios, Dockerfile/CI structural parsers); both pass `validate-project` |
| p-projects | `bf check` cumulative + cache, hidden mutants in task-api step 9, `bf log` build log, `nextProjectStep()`, auto evidence, new `content/projects/task-web`. Its notes say done, but the agent **stalled while its final test run was going**: re-run `node tools/validate-project.mjs --project task-web` and `--project task-api`, and `npx vitest run tests/projects.test.mjs` |

### Batch 2 (content, per course group, spec in `impl/BATCH2.md`): INTERRUPTED
| group | courses | state when stopped |
|---|---|---|
| c02 | 4 async-js, 5 errors-modules | **done** (notes `impl/c02.md`: tells within limits, survivors only equivalents) |
| c07 | 15 fullstack-crud, 16 engineering-practice, archive 26 | **done** (`impl/c07.md`) |
| c01 | 1–3 | stopped mid-edit (was on arrays-objects quizzes/explain-backs); no notes |
| c03 | 6 ts-basics, 7 ts-apps | stopped mid-edit (ts-basics edited; ts-apps likely untouched); no notes |
| c04 | 8 node-core, 9 http-rest | stalled mid-edit (http-rest variants block being replaced); no notes |
| c05 | 10 express-api, 11 sql-data | stopped before regenerating express-api; no notes |
| c06 | 12–14 react | stopped mid-edit; its helper finished the **react-ts tell sweep** (within limits); no notes |
| c08 | 20 security-auth + 38 auth-flows merge | stopped mid-merge (practice-lab fixes pending); no notes |
| c09 | 28/34/35 browser & forms | stalled mid-edit (forms-ux real-DOM items); no notes |
| c10 | 36/37 react architecture | stopped mid-edit (render-performance edits); no notes |
| c11 | 27/40/41/42 | stopped early (api-integrations fetch-claim fix); no notes |
| c12 | 21/24/25/39 | stalled before writing anything |
| c13 | 17/19/22/33/46 | stalled before writing anything |
| c14–c20 | Ship It course, system design 29/31, case library, design method + senior electives, interview + 47/48/50/53, CRUD craft + reading track 63–69, AI-assisted development course | **not started** |

### What the next session should do, in order
1. **Re-gate the interrupted courses** one at a time: `node tools/generate.mjs --course <id>` then
   `node tools/validate.mjs --course <id> --concurrency 2` (look for "All content valid. ✓"). Interrupted groups may
   have half-written module files or a course spec that imports a file that does not exist yet: read the group's
   sources (`git diff refs/backups/wave15-phase0 -- content/src/NN-*`), finish or revert the half-done lesson, then
   regenerate. Courses with changed sources: 01–06, 08–16, 20, 29, 34, 35, 37, 38, 42, 52, 57, 61, 68, 69.
2. **Finish batch 2** groups c01, c03–c06, c08–c20 per `impl/BATCH2.md` (each group: course findings from the
   reviewer reports, tell sweep with `tools/tells.mjs`, mutation survivors from `impl/mutants/`, core shape with an
   explain-back per core lesson, lab cleanup, new formats where they fit, lesson goals, merges + archive entries).
   Run at most ~6 content agents at once: 12+ concurrent agents caused stream stalls ("no progress for 600s") and
   memory pressure. Give each agent the BRIEF + its BATCH2 group; tell it never to run git outside the repo (one
   agent ran `git add -A` in `C:\Users\Owner`; verified harmless: that repo has no commits and an empty index).
3. **Lead integration** (nobody has done these yet):
   - Merge every `opus55review/impl/*.json` into the shared files: `meta` → `content/course-meta.json`, `archive` →
     `content/archive.json` (c07 archives design-patterns; p2-projects lists project-inventory and three PENDING
     entries for 43/44/45 that become real once the Ship It course exists), `paths` → `shared/tracks.ts`
     (C R9 interview path; f-formats METHODS entries for the new types), `guide` → `content/CONTENT_GUIDE.md`,
     `readme` → `README.md`.
   - `client/index.html` pre-paint theme script: first run should follow `prefers-color-scheme` (e2-daily's
     `paths` field has the exact fix).
   - `tools/smoke.mjs` check "alternate review is scheduled with a different exercise" may now fail by design
     (an item without a twin is reviewed as itself, recode mode); adjust it.
   - Then the full gate: `npm run typecheck`, `npx vitest run` (all), `npm run build`, `npm run smoke`,
     `node tools/tells.mjs` (target: no OVER), scratch-server screenshots of Today, a lesson with each new format,
     /mock, /archive, Projects, Progress at 1280×800 and 390×844, both themes, no horizontal overflow.
   - An adversarial review of the result (the user's pattern: a few Opus reviewers), then fixes.
   - Update README (features, curriculum table, totals), this handoff, and memory. Commit only on "land".

## STATUS UPDATE 2026-11-12 (wave 15, phase 0): COUNCIL REVIEW + HOTFIXES + ARCHIVE, NOT COMMITTED

- **Review:** five Opus reviewers audited every course and feature; reports and the merged plan are in `opus55review/`
  (`README.md` = synthesis, conflict calls, phased plan). Start there for any further work.
- **User decisions (2026-11-12):** drop the wave-11 WIP; cut/merged courses go to an in-app **Archive** (not deleted);
  **no Claude API feedback**; the server default bind address stays as is (no localhost-only change); "begin".
- **Wave-11 WIP dropped:** stashed, not deleted: `git stash list` → "wave-11 WIP (dropped by user 2026-11-12…)".
  This restored the HEAD `async-js.json` (its 3 empty expected outputs are gone) and the CONTENT_GUIDE wave-11 table.
- **Engine fixes (server/learning.ts, path.ts, db unchanged):**
  - `studiedLessons()`: reviews only draw from lessons the learner worked in (a submission on an exercise not served
    as a review, or tested out), plus the source's own lesson. Answering a review only moves that review's units
    (`scheduleReview(..., onlyUnits)`). `cleanupReviews()` runs at server start after the backup and removes or
    re-targets old reviews that point into unstudied lessons.
  - Weak skills: self-rated passes (flashcard, written) are attempts, not misses; nothing ranks as weak during the
    learner's first 24 h (`weakSkills(limit, now)`). A self-rated pass also schedules/clears reviews like a recall.
  - Today: `reviewsQueued` (true due count; UI shows "10 of 104 due"). Resume only steers Continue once the learner
    attempted something in that lesson; Next lesson and the stretch follow the goal path / most recent lesson.
  - Written grading (`shared/written.ts`): pass at the Mid bar ("Senior bar:" items optional, one summary row);
    minimum own text = 30% of the model answer (80–600 chars), served as `minChars`; answer label is "Your answer".
- **Archive feature:** `content/archive.json` (reason, replacedBy, date) → `course.archived` at load. Archived
  courses stay loaded and usable; Today/Path/Next/stretch/practice skip them (explicit `courseId` drills still work,
  touched archived courses still count in stats). `/archive` page (CoursesPage.tsx `ArchivePage`), Path page footer
  link, course-page banner, search label "(archived)". Archived now: functional-patterns, project-blog, algorithms.
  To archive more as merges land (phase 3), add entries; delete an entry to restore.
- **Content P1 fixes (generated + validated, "All content valid ✓" each):** scrypt + timingSafeEqual passwords and
  HMAC verify in fullstack-crud and security-auth; redirect guards reject control characters (tab/newline bypass) in
  security-auth (3 items) and interview-concepts (project-blog's `safeUrl` already did); read-node DELETE answers 404
  for missing and not-yours (quiz, hunt, trace, table rewritten); course 61 exactly-once quiz; C-14 wording in 29/57;
  read-react stale React-18 warning claim and the option-less `<select>`; simulator keys a lone child
  (`_viz.mjs`, new test in tests/viz.test.mjs). Courses regenerated: fullstack-crud, security-auth,
  interview-concepts, design-follow-ups, distributed-data, system-design-fundamentals, read-js/ts/react/node.
- **Phase 1 started:** `tools/tells.mjs` measures answer-length tells (correct option strictly longest, and among
  the two longest) for quizzes and worked-example checkpoints; `validate` now warns per course (errors with
  `--strict-tells`). Baseline: 65 of 69 courses over the limits; only sql-advanced and crud-updates/lists/relations
  pass. `node tools/tells.mjs --list` prints the offending items for the sweep.
- **Gate:** typecheck clean; `npx vitest run` 144/144 (new tests: review scoping and cleanup, self-rated weak
  skills, Mid-bar written grading, resume rule, archive, simulator key); build clean; SMOKE PASS (smoke now expects
  untouched archived courses to be absent from activity); scratch-server screenshots of /archive (1280 and 390),
  the Path footer link and an archived course banner, no horizontal overflow.
- **Not done (next phases, see opus55review/README.md §8):** validator gates (empty AUTO, length rank, mutation
  smoke, `forbid`), the tell sweep, weak-test sweep incl. D's 9 graded offenders, conventions page, FSRS, re-coding
  reviews, daily session, placement check, consolidation/merges, new projects and formats. Safety items in E-18 were
  left alone per the user's "server default is fine".

## STATUS UPDATE 2026-11-09 (wave 14): REVIEW-DRIVEN REBUILD (fable52docs), LANDED

- **User request:** "review fable52docs and implement changes, do all improvements. use a few fable and opus
  agents and subagents for council/adversarial review". The review and specs are in `fable52docs/`
  (`01`–`05`); what was actually built, and where it differs from the specs, is in
  `fable52docs/06-build-notes.md`. Content rules for the new exercise kinds: `fable52docs/07-content-brief.md`
  and a new section at the end of `content/CONTENT_GUIDE.md`.
- **Shape:** 2 adversarial plan reviewers (Opus technical, Fable product) before any code; lead built the
  server foundation; 5 parallel builders on disjoint files (lesson workspace, Today/Path, shell/Progress,
  grader engine, projects) + 1 metadata author; 4 content authors; 2 adversarial reviewers of the result
  (Opus code, Fable hands-on UI); 1 client fixer; lead fixed the server findings.
- **What changed**
  - **Core sets.** `server/tiers-core.mjs` assigns `core` / `extra` / `challenge` at LOAD time (no build
    regeneration). Lesson, course and badge completion count core only: 3,465 core of 15,037 exercises,
    about 241 estimated hours. Practice labs and `systems-view` lessons are optional.
  - **Titles** for "Recall" / "Quick check" / "Predict the output" are derived at load time
    (`server/titles-core.mjs`, `titleDerived` flag; lists show them only once solved).
  - **Course metadata** in `content/course-meta.json` (69 summaries/outcomes/prerequisites, 154 lesson goals).
  - **Path and Today:** `server/path.ts` (`/api/today`, next-lesson rule, goal paths in `shared/tracks.ts`),
    profile/onboarding, test-out (`lesson_status` table, two-probe skill check), daily goal default 50.
  - **UI:** Today `/`, Path `/courses`, Progress `/progress` (tabs incl. Settings), Projects `/projects`;
    `/learning`, `/stats`, `/notes`, `/study` redirect. Lesson workspace (rail, results dock, compact
    feedback, toasts, lesson-complete card, split handle, focus mode, shortcuts), command palette (Ctrl+K),
    SVG icons (`client/src/icons.tsx`). Dashboard.tsx and StudyPage.tsx are deleted.
  - **Grader:** TypeScript is type-checked (worker thread, `server/typecheck*.mjs`; opt-out file is empty);
    React components run in jsdom with Testing Library (`server/grade-runner.mjs`, `dom-setup.mjs`; new deps
    jsdom + @testing-library/*); real loopback HTTP for Express (`httpEx`); `/api/preview`, `/api/typecheck`.
    Grade dirs moved to `.tmp/grade`. Generator no longer writes a build that had failures.
  - **Projects:** `tools/bf.mjs` CLI, `server/projects.ts`, `content/projects/task-api` (10 steps, 82 checks,
    `node tools/validate-project.mjs --project task-api`).
  - **Data:** daily backup to `data/backups/`, export/import, `HOST` env var for the bind address.
  - **Content:** 30 real React component exercises (courses 12, 13), 19 `typeEx` + 6 tsx components
    (14, 67), 16 `httpEx` + a middleware trace (10), 16 ticket exercises (15, 63–65), hints in 63–65,
    quiz length tell fixed in 15 courses (overall 70% → 50% of quizzes; the untouched courses remain).
- **Gate (final):** typecheck clean; `npm test` 137 passed / 2 failed on the full run: the known wave-11
  async-js sentinel, and one `tests/viz.test.mjs` timeout under load that passes alone (13/13); build clean;
  SMOKE PASS; lead screenshots of Today, Path, course, lesson (pass state), React lesson, Progress, project
  page, phone Today and lesson (no overflow at 390). Every touched course printed "All content valid. ✓" in
  its author's run; react-state was regenerated once more afterwards for a prose fix (schema pass only).
- **Not done / known**
  - Projects `task-web` and `ship-it`; type-level exercises for ts-basics/ts-apps (wave-11 files there);
    visualizations beyond the middleware trace; flashcard per-card scheduling (U8.1); multi-file editor (E5);
    topic gaps (C11); quiz tell in the ~54 courses not listed above, and in `steps` checkpoints.
  - Server still listens on all interfaces unless `HOST=127.0.0.1`; `/api/preview` can bundle (read)
    `.js`/`.json`/`.txt` files by absolute path. Fine on a trusted machine; decide before using on shared Wi-Fi.
  - Learner code shares a process with the test harness (it could patch `assert`); predates this wave.
  - React component grading takes several seconds per submit and has a 20 s limit.
  - Backups run only at server start. Export size is unbounded (stdout is stored per submission).
  - The wave-11 WIP is still untouched in the tree (see wave 13 notes). Nothing is committed.
- **Landed 2026-11-09** (user: "land all on its github"): committed as `06f8ec8` on master and pushed to github.com/elirc/bootforge (276 files; wave-11 files excluded, CONTENT_GUIDE.md staged as HEAD plus the new section). A clean worktree of 06f8ec8 passed typecheck and 73 tests (content-schema, path, lib, learning).
- **How it was staged:** stage by path, everything EXCEPT the wave-11 files
  (`content/src/0[1-8]-*` changes, `content/build/{async-js,js-fundamentals,ts-apps,ts-basics}.json`,
  `elihandoff/w11*`, `elihandoff/wave11-briefs.md`). `content/CONTENT_GUIDE.md` holds both wave-11 edits and
  this wave's appended section: stage HEAD plus the new section only.
- **Authoring lessons:** agents sharing one scratch folder overwrote each other's scripts; give each agent a
  private temp folder. Bash heredocs halve backslashes; write scripts with the Write tool.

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
