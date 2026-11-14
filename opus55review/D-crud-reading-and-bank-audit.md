# Reviewer D: CRUD craft and code-reading tracks, projects and visualizations, and a census of the whole exercise bank

Reviewer D (assessment design). Written 2026-11-12. Read-only review: no repo files changed except this report.
Scripts and their raw outputs are in my private scratch folder (`…/scratchpad/agentD/`, listed in section 7).

## 1. Verdict

The CRUD craft track (63–65) is the best content in the app. Its claims are accurate, the tickets are realistic and the tests are strong: 3% of its code exercises have two or fewer tests, against 24% across the bank. The 2026-11 fixes held: quiz length tells there are at 0–13%. The code-reading track (66–69) has excellent machinery, and its traces are honest: I checked every note against the recorded steps. Its assessment is weaker than it looks, in three ways:

- 85 of its 112 spot-the-bug items can be solved by comparing the snippet with a sibling item, or with the lesson's own code map. Each differs from the correct base file by exactly the buggy line.
- The read-react course asks for no code at all.
- One read-node lesson teaches, as correct, a DELETE handler that tells callers whether a record exists (P1).

The React simulator agrees with real React 18.3.1 on every pattern the course actually uses: 57 of 68 runs are identical, and none of the other 11 contradicts a claim learners can observe. It does diverge on patterns the course *recommends* but never traces, such as a keyed lone child or `useLayoutEffect`.

Across all 15,037 exercises, the bank's main weakness is assessment validity, not volume:

- Picking the longest option scores 52.5% on quizzes (chance is 25%) and 67% on worked-example checkpoints (chance is 38%).
- 24% of code exercises have two or fewer real tests. Nine of the ten plausible wrong answers I graded passed.
- About 5,000 flashcard, fill, match, Parsons and steps items contribute 39 of the 3,465 core exercises.

My recommendation: fix how items are graded and remove the answer tells before adding anything, and turn the passive formats into formats where the learner produces something.

## 2. Part 1: courses 63–69, projects and visualizations

### Findings

**D-01 · P1 · read-node teaches an "existence oracle" as correct REST behaviour.**
Evidence: `content/src/69-read-node/crud-api.mjs:231-236`. `deleteTask` returns 404 when the task belongs to someone else and 204 when it does not exist (the lesson's own trace prints `404 204 204`). An attacker can therefore enumerate ids: 404 means "exists, not yours", 204 means "free". The same lesson's table says "not found, **or not yours** → 404: never reveal that someone else's record exists".

Three exercises present this as correct:
- `read-node/crud-api/rest-handlers/quiz-status-script`. Its correct answer is `201 422 404 412 204`. The option `201 400 404 412 404`, which is exactly the convention of the real task-api project (step 6: "a second DELETE answers 404") and of courses 63/65, is marked wrong.
- `spot-delete-unscoped`. Its prompt calls "deleting twice returns 404" a bug that "breaks the client's retry logic".
- The trace note "DELETE is idempotent, so 204 again". RFC 9110 defines idempotency by its effect on the server, not by returning the same status code, so a repeat 404 is still idempotent.

Why it matters: this is a security misconception, taught in the one course meant to train judgement by reading code. It also contradicts the project the learner builds.

Fix: answer 404 for both missing and not-yours (matching the project), or 204 for both. Rewrite the quiz, the hunt's prompt and explanation, and the trace note. Add one sentence saying that idempotent does not mean "same status code". Effort S.

**D-02 · P2 · Bug hunts can be solved by "spot the difference".**
Evidence: `scratchpad/agentD/siblings.cjs`. For 85 of the 112 spot items in 66–69 (read-js 25/35, read-ts 20/24, read-react 20/26, read-node 20/27), a sibling in the same lesson has the same length and differs in at most 2 lines, and those lines include the bug. This is how `hunt()` works: one base file plus single-line edits. Worse, the lesson explanation shows the *correct* base file as a code map (for example `inventory.js` and `tasks/repo.js`), and the exercise panel sits next to it, so the learner can compare line 12 with line 12.

Why it matters: the track's whole claim is "find the bug from the symptom". As built, the fastest strategy needs no reasoning.

Fix:
- Give every variant one or two harmless decoy edits: a renamed local, reordered independent lines, or a reflowed expression. `hunt()` can apply them from a list of `decoys`.
- Show the code map only after the lesson's hunts are solved, or show a different but equivalent version of the file.
- Spread variants over review sessions instead of putting them side by side.

Effort M. The decoys can be scripted in `_reading.mjs`.

**D-03 · P2 · The simulator ignores the key of an element that is not in an array.**
Evidence: `content/src/_viz.mjs:127`. The instance path is `${path}/${name}` unless the element sits in an array. My probe (`probe.mjs`) changes the key on `<Editor key={note.id} />` as the only child: the simulator prints `Editing: A`, real React prints `Editing: B`. The course *recommends* this pattern twice (`identity.mjs:70` "`<Editor key={doc.id} />` resets all of the editor's state", and `crud-ui.mjs:283` "`key={task.version}`"). It also uses keys inside a parent that has siblings, which is why the current `spot-prop-copied-to-state` happens to work.

Why it matters: the next trace an author writes of the recommended pattern will build cleanly and show the opposite of what React does, and nothing in the pipeline will catch it.

Fix: include the key in every element's path, and add the probe to `tests/viz.test.mjs`. Effort S.

**D-04 · P2 · Other gaps between the simulator and React (latent today).**
Real React 18.3.1 in jsdom versus the simulator, on my probes:
- `useLayoutEffect` is an alias of `useEffect`. Real React runs every layout effect before any passive effect; the simulator interleaves them.
- A setState call during render (the documented "adjust state when a prop changes" pattern) loses its re-render. `inst.dirty` is reset after the render, so the component bails out with stale state.
- Reducers and updaters run at dispatch time; React runs them during the render, so the log order differs.
- Updates after an `await` are flushed in a microtask. React 18 flushes them in a later task, so text read right after `await null` is still the old text in real React.
- React's extra render when the same value is set again after a change (`render 5` appears twice) is not modelled.

None of these is used by current content. The guide lists only "no context, DOM refs, portals, concurrent features".

Fix: make the simulator throw on `useLayoutEffect` and on setState during render, and list the timing caveats in the guide. Better, since the grader already runs real React in jsdom, run the `spotFix` checks of jsx/tsx snippets through real React (my harness `realreact.mjs` is about 120 lines) and keep the simulator only to produce the render-log panel. Effort M.

**D-05 · P2 · A bug hunt states a symptom that React 18 does not produce.**
`read-react/render-model/effects/spot-missing-cleanup`: "each update logs a warning about updating an unmounted component." React 18 removed that warning, and the real run logs nothing.

Fix: state the observable symptom instead, "`feed.size` stays 1, and every remount adds another listener". Effort S.

**D-06 · P3 · A snippet that no browser can run as described.**
`read-react/identity/checkout-hunt` uses `<select name="plan" … />` with no `<option>`s. In real React `sim.type('plan','pro')` leaves `plan` as `""`; the real run sends `{"plan":"","total":null}`, while the simulator sends `"pro", 7830`. The trace note "Plan changed: 2900" describes an impossible UI.

Fix: add the options. Effort S.

**D-07 · P2 · The reading track almost never asks for code.**
Code exercises: read-js 8 of 80, read-ts 13 of 59 (seven of them are graded by the compiler, which is excellent), read-react **0 of 47**, read-node 4 of 50. Spot items make up 47% of the track. Recognizing a bug is not the same as fixing it, and the engine already grades real React components (`componentEx`).

Fix: give each hunt an optional `fixEx` twin (starter = buggy file, real tests), graded in jsdom for jsx. This also cross-checks every simulator claim against real React. Effort M.

**D-08 · P2 · The length tell is still present in 66–69.**
- Worked-example checkpoints where the correct option is strictly longest: read-ts 75%, read-react 82%, read-node 88%.
- Quizzes: read-js 45%, read-node 56%. The validator only warns above 40%.
- Example: `read-node/crud-api/rest-handlers/walk-404-vs-403`, where the correct option is "Which ids exist, and so how many records there are and how fast they grow" and a distractor is "Nothing new".
- Courses 63–65 are clean (checkpoints at 5/10/14%).

Fix: the same bulk fix as section 4.

**D-09 · P2 · `bf check` never re-runs earlier steps.**
`tools/bf.mjs:355` runs `runChecks([step])`. `validate-project` proves that the reference solutions pass every check cumulatively, but the learner never runs the earlier checks again, so a step-8 change that breaks step-3 behaviour goes unreported.

Fix: run the checks of steps 1..N; record the pass only if all of them pass, and print "regression in step 3" otherwise. Effort S.

**D-10 · P3 · Step 9 names its mutants.**
Step 9 grades the learner's tests against four bugs and also lists the four behaviours. The idea is excellent (mutation testing of learner tests), but the learner can test exactly those four and stop.

Fix: add 4–6 mutants that are not announced (cursor skips a row, `null` ignored in PATCH, version not bumped, 403 instead of 404) and print a score such as "your suite catches 7 of 10", passing at the announced four. Effort S.

**D-11 · P2 · One real project, alongside a simulated duplicate of it.**
`content/projects/` holds only task-api; `task-web` and `ship-it` were never built. Course 47 `project-task-api` (186 small function drills) covers the same subject, and the project merely links to its lessons.

Fix: make course 47 the "study" side of the project (keep the lessons, cut its practice lab), then build `task-web` (a React client for the same API, checked with Testing Library through `bf`). That would be the first place the curriculum joins the frontend and the backend. Effort L.

**D-12 · P3 · Contradictory API conventions across the CRUD material.**
- Validation failures: 400 in courses 63 and 65 and the project, 422 in read-node.
- Stale writes: 409 in 63 and the project, 412 in read-node.
- DELETE of a missing record: 404 in the project, 204 in read-node.

Each is defensible on its own; together they mark a learner wrong for using the project's own rule (see D-01).

Fix: write a one-page "house API conventions" note, link it from every lesson, and when a lesson deviates, say so. Effort S.

**D-13 · P3 · Smaller issues.**
- `read-ts/types-as-docs/compiler-errors/fix-untyped-accumulator` forbids `as`, but `{} as Record<string, number>` passes (I graded it). 18 TS prompts forbid casts or `any` without enforcing it.
- `crud-lists/bulk-actions/bulk-endpoint/classify-bulk` states "an archived row reports unchanged even if it is locked", yet the reversed check passes (graded).
- In the code-map visualization, clicking a line works only with a mouse (`Viz.tsx:181`, a `div` with `onClick`); the legend buttons do work from the keyboard.
- The trace note "the next line throws" (read-js `this-binding`, step 4) refers to the line that is about to run.
- `trace-stock-events` repeats one generic note on six steps.
- A comment in `server/projects.ts:145` says XP is kept after an undo, but the DELETE route removes it.

### What I verified as correct

**Traces.** I read every trace step and note in 66–69 (about 70 traces) against the variables, timers and output recorded at build time. The notes match the steps; I found no misdescription of a step.

**React fidelity.** Every `react: true` run in read-react (68 traces, checked quizzes and spotFix drivers) was re-run in real React 18.3.1 with react-dom, jsdom and `act`:

| Result | Runs |
|---|---|
| Identical output | 57 |
| Differ only because jsdom's `textContent` includes a textarea's value (harness artifact) | 9 |
| Buggy debounce, typed with zero gaps: React batches two of the three timer callbacks (2 navigations), the simulator shows 3; with human typing gaps React also shows 3 | 1 |
| The `<select>` without options (D-06) | 1 |

**Course 63–65 fixes from wave 12.** JSON Patch `test` now uses order-insensitive equality, the LIKE index note is in the lesson, and restore races are tested.

### Scorecard for courses 63–69

Grades A–D. "Assessment" combines answer tells, test strength and how easy items are to game. "Production" is how much the learner writes rather than recognizes.

| Course | Accuracy | Realism / transfer | Assessment | Production | Overall |
|---|---|---|---|---|---|
| 63 crud-updates | A | A (tickets, PR reviews, real SQLite) | A− (tells 0%/5%, 3% weak code) | B+ (31% code) | **A−** |
| 64 crud-lists | A | A− | B+ (classify-bulk gap) | B+ (34% code) | **A−** |
| 65 crud-relations | A | A− | A (property-based tests for keyBetween) | B (29% code) | **A−** |
| 66 read-js | A | B+ | C+ (25/35 hunts diffable, quiz tell 45%) | C (10%) | **B** |
| 67 read-ts | A− | B+ | B− (20/24 diffable, checkpoint tell 75%; compiler grading is strong) | B− | **B** |
| 68 read-react | B (simulator caveats, D-05, D-06) | B− (a simulator, not React) | C (20/26 diffable, 82% tell) | D (0 code) | **C+** |
| 69 read-node | C+ (D-01) | B+ (real node:sqlite) | C (20/27 diffable, 88%/56% tells) | C (8%) | **C+** |

## 3. Part 2: census of all 15,037 exercises

Method: `census.cjs` loads every build JSON and applies the server's load-time tiers and derived titles. Option positions are computed through `optionOrder`, so they are what the learner actually sees. The census touched 15,037 of 15,037 exercises.

Near-duplicates were found with MinHash: 4-word shingles, 48 hashes, 12 bands, then exact Jaccard similarity of at least 0.8 on candidate pairs.

`census2`, `tells`, `posbias`, `mix`, `siblings` and `fills` add targeted measures. In 12 gradings through a scratch server on port 8114, 9 of my 10 plausible wrong answers passed; the other 2 submissions turned out to be correct answers and passed as expected.

The build includes the wave-11 work in progress. Three items in it are served with an **empty expected output**: `async-js/foundations/the-event-loop/output-combined-tiers`, `…/callbacks-to-promises/output-reject-catch` and `…/async-await/output-await-interleave` (P1 for those items).

### Per-course table

Column notes:
- **quiz / ckpt longest %**: share of quizzes or worked-example checkpoints whose correct option is strictly the longest; the count is in brackets.
- **no-hint %**: excludes flashcards.
- **code ≤2 tests %**: share of code exercises with two or fewer tests besides the "export exists" check; the median test count is in brackets.
- **near-dup items**: in the SQL courses these are mostly prompts that embed the same seed tables (an artifact); in 66–69 they are hunt variants.

| # | course | ex | d1/d2/d3 % | core | quiz longest % | ckpt longest % | no-hint % | code ≤2 tests % | parsons swappable | flash restates % | near-dup |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | js-fundamentals | 372 | 34/61/5 | 90 | 23 (39) | 59 (34) | 15 | 9 (4) | 0/15 | 0 | 0 |
| 2 | arrays-objects | 314 | 30/66/4 | 63 | 32 (22) | 64 (36) | 9 | 49 (3) | 0/15 | 0 | 1 |
| 3 | functions-deep | 305 | 37/60/3 | 43 | 83 (40) | 50 (24) | 17 | 46 (3) | 0/15 | 0 | 2 |
| 4 | async-js | 366 | 40/57/4 | 58 | 77 (64) | 63 (24) | 19 | 48 (3) | 0/15 | 0 | 1 |
| 5 | errors-modules | 302 | 37/60/3 | 43 | 79 (48) | 69 (36) | 23 | 18 (3) | 0/15 | 0 | 1 |
| 6 | ts-basics | 368 | 35/62/4 | 63 | 71 (62) | 67 (36) | 25 | 28 (3) | 0/15 | 0 | 0 |
| 7 | ts-apps | 354 | 34/63/4 | 58 | 69 (42) | 89 (35) | 10 | 9 (4) | 1/15 | 4 | 0 |
| 8 | node-core | 301 | 35/62/3 | 43 | 80 (40) | 77 (35) | 14 | 17 (3) | 0/15 | 20 | 0 |
| 9 | http-rest | 302 | 46/49/4 | 42 | 46 (63) | 24 (38) | 26 | 16 (4) | 0/15 | 4 | 0 |
| 10 | express-api | 322 | 46/47/7 | 35 | 2 (52) | 0 (36) | 22 | 23 (3) | 0/15 | 0 | 0 |
| 11 | sql-data | 311 | 32/64/3 | 41 | 78 (32) | 62 (34) | 12 | 81 (1) | 0/15 | 0 | 11 |
| 12 | react-fundamentals | 323 | 33/64/3 | 35 | 8 (39) | 68 (34) | 15 | 66 (2) | 0/15 | 0 | 0 |
| 13 | react-state | 323 | 45/52/3 | 35 | 16 (51) | 46 (37) | 18 | 26 (3) | 1/15 | 7 | 6 |
| 14 | react-ts | 328 | 42/55/3 | 35 | 21 (42) | 67 (36) | 16 | 31 (3) | 0/15 | 4 | 0 |
| 15 | fullstack-crud | 315 | 33/60/7 | 55 | 2 (41) | 31 (35) | 14 | 19 (3) | 0/15 | 0 | 1 |
| 16 | engineering-practice | 167 | 39/51/10 | 18 | 70 (10) | 69 (36) | 6 | 7 (4) | 0/15 | 4 | 0 |
| 17 | regex-text | 245 | 45/48/7 | 74 | 91 (32) | 47 (36) | 2 | 0 (4) | 0/15 | 4 | 0 |
| 18 | algorithms | 246 | 40/54/6 | 64 | 50 (24) | 28 (36) | 3 | 0 (4) | 0/15 | 8 | 0 |
| 19 | testing-quality | 217 | 45/48/7 | 50 | 74 (34) | 64 (36) | 3 | 0 (4) | 0/15 | 0 | 0 |
| 20 | security-auth | 220 | 44/51/5 | 48 | 14 (28) | 78 (36) | 16 | 3 (4) | 0/15 | 0 | 0 |
| 21 | sql-advanced | 269 | 36/59/5 | 48 | 16 (37) | 41 (37) | 16 | 90 (1) | 0/15 | 4 | 21 |
| 22 | dates-formatting | 237 | 36/59/5 | 50 | 50 (14) | 28 (36) | 7 | 2 (3) | 0/15 | 0 | 0 |
| 23 | functional-patterns | 250 | 37/56/7 | 65 | 20 (25) | 50 (36) | 11 | 16 (3) | 1/16 | 4 | 1 |
| 24 | api-design | 263 | 41/53/6 | 65 | 18 (33) | 64 (36) | 12 | 10 (4) | 0/15 | 4 | 0 |
| 25 | performance-caching | 253 | 38/57/4 | 50 | 72 (25) | 53 (36) | 0 | 26 (3) | 1/15 | 8 | 0 |
| 26 | design-patterns | 251 | 37/58/5 | 54 | 83 (30) | 64 (36) | 0 | 19 (3) | 0/15 | 0 | 1 |
| 27 | realtime-events | 245 | 34/61/5 | 50 | 64 (25) | 39 (36) | 3 | 20 (3) | 0/15 | 12 | 0 |
| 28 | web-a11y-html | 241 | 39/56/5 | 50 | 80 (35) | 47 (36) | 3 | 25 (3) | 0/15 | 4 | 0 |
| 29 | system-design-fundamentals | 267 | 39/57/4 | 60 | 71 (31) | 47 (36) | 4 | 14 (3) | 0/15 | 15 | 0 |
| 30 | system-design-case-studies | 264 | 40/57/3 | 69 | 76 (34) | 64 (36) | 5 | 30 (3) | 0/15 | 8 | 0 |
| 31 | system-design-crud | 266 | 41/54/5 | 60 | 21 (48) | 71 (38) | 3 | 56 (2) | 0/15 | 12 | 0 |
| 32 | system-design-crud-cases | 257 | 33/65/2 | 60 | 71 (24) | 73 (37) | 3 | 64 (2) | 0/15 | 19 | 0 |
| 33 | css-layout | 171 | 36/58/6 | 50 | 30 (10) | 23 (39) | 4 | 0 (5) | 0/16 | 0 | 0 |
| 34 | dom-browser | 170 | 38/56/6 | 50 | 70 (10) | 53 (43) | 3 | 0 (5) | 0/16 | 23 | 0 |
| 35 | forms-ux | 182 | 35/59/5 | 50 | 80 (10) | 67 (42) | 0 | 1 (4) | 2/16 | 0 | 0 |
| 36 | client-state | 170 | 38/56/6 | 50 | 50 (10) | 63 (43) | 0 | 1 (4) | 2/16 | 0 | 0 |
| 37 | react-patterns | 171 | 35/59/6 | 50 | 90 (10) | 50 (42) | 0 | 3 (4) | 2/16 | 0 | 2 |
| 38 | auth-flows | 196 | 38/56/6 | 60 | 83 (12) | 77 (48) | 2 | 19 (3) | 3/18 | 0 | 0 |
| 39 | data-access | 182 | 33/60/7 | 60 | 67 (12) | 67 (48) | 0 | 73 (2) | 1/17 | 0 | 0 |
| 40 | background-jobs | 187 | 38/56/6 | 59 | 82 (11) | 71 (48) | 5 | 32 (3) | 1/18 | 17 | 0 |
| 41 | files-streams | 184 | 33/61/5 | 50 | 50 (10) | 76 (42) | 0 | 46 (3) | 2/16 | 0 | 0 |
| 42 | api-integrations | 179 | 33/61/6 | 50 | 90 (10) | 76 (42) | 0 | 18 (3) | 1/15 | 10 | 0 |
| 43 | git-workflow | 187 | 40/54/6 | 55 | 82 (11) | 49 (45) | 0 | 1 (4) | 6/17 | 6 | 0 |
| 44 | node-tooling | 182 | 35/60/5 | 50 | 50 (10) | 52 (42) | 0 | 1 (4) | 3/16 | 0 | 0 |
| 45 | deployment-ops | 181 | 41/54/6 | 50 | 70 (10) | 60 (42) | 2 | 16 (3) | 0/16 | 5 | 0 |
| 46 | debugging-craft | 183 | 32/62/5 | 50 | 90 (10) | 80 (41) | 0 | 20 (3) | 8/16 | 0 | 0 |
| 47 | project-task-api | 186 | 30/64/6 | 60 | 92 (12) | 56 (48) | 0 | 19 (4) | 1/18 | 0 | 0 |
| 48 | project-inventory | 175 | 30/64/6 | 50 | 80 (10) | 40 (43) | 0 | 26 (3) | 1/16 | 7 | 0 |
| 49 | project-blog | 176 | 31/64/6 | 50 | 100 (10) | 45 (42) | 0 | 12 (4) | 1/16 | 0 | 0 |
| 50 | project-expenses | 172 | 26/67/6 | 51 | 100 (7) | 36 (45) | 0 | 8 (4) | 4/17 | 10 | 0 |
| 51 | interview-coding | 188 | 36/59/6 | 55 | 100 (11) | 67 (43) | 0 | 0 (5) | 0/17 | 0 | 2 |
| 52 | interview-concepts | 187 | 41/52/6 | 56 | 58 (12) | 72 (36) | 0 | 10 (4) | 2/12 | 0 | 1 |
| 53 | code-reading | 189 | 29/66/5 | 50 | 54 (13) | 62 (42) | 0 | 5 (4) | 1/16 | 0 | 0 |
| 54 | system-design-interview | 190 | 31/63/6 | 57 | 78 (9) | 75 (48) | 0 | 18 (3) | 3/15 | 0 | 0 |
| 55 | design-leveling | 161 | 39/50/12 | 40 | 27 (26) | 84 (69) | 0 | 4 (4) | 1/7 | 0 | 0 |
| 56 | architecture-decisions | 196 | 36/55/9 | 54 | 26 (27) | 85 (54) | 0 | 28 (4) | 1/10 | 0 | 0 |
| 57 | distributed-data | 201 | 36/57/7 | 60 | 31 (13) | 85 (48) | 0 | 17 (3) | 1/18 | 0 | 0 |
| 58 | production-architecture | 194 | 39/55/7 | 59 | 29 (14) | 80 (54) | 0 | 3 (4) | 0/18 | 0 | 0 |
| 59 | security-architecture | 168 | 39/52/9 | 41 | 30 (10) | 95 (42) | 0 | 17 (3) | 0/16 | 5 | 0 |
| 60 | architecture-evolution | 180 | 39/54/7 | 46 | 31 (13) | 89 (44) | 0 | 13 (3) | 3/16 | 0 | 0 |
| 61 | design-follow-ups | 176 | 34/56/11 | 44 | 25 (20) | 93 (46) | 0 | 2 (4) | 0/14 | 5 | 0 |
| 62 | design-mock-loops | 186 | 39/55/6 | 55 | 30 (23) | 97 (63) | 0 | 2 (4) | 3/12 | 0 | 0 |
| 63 | crud-updates | 109 | 38/55/7 | 33 | 0 (9) | 5 (20) | 0 | 3 (6) | 1/8 | 0 | 0 |
| 64 | crud-lists | 110 | 36/57/6 | 34 | 13 (8) | 10 (21) | 0 | 3 (5) | 0/7 | 0 | 0 |
| 65 | crud-relations | 68 | 40/54/6 | 19 | 0 (5) | 14 (14) | 0 | 0 (6) | 0/5 | 0 | 0 |
| 66 | read-js | 80 | 19/75/6 | 44 | 45 (11) | 38 (16) | 15 | 0 (5) | 0/0 | 0 | 25 |
| 67 | read-ts | 59 | 12/83/5 | 35 | 0 (9) | 75 (8) | 14 | 23 (4) | 0/0 | 0 | 20 |
| 68 | read-react | 47 | 9/89/2 | 32 | 27 (11) | 82 (11) | 15 | – | 0/0 | 0 | 20 |
| 69 | read-node | 50 | 6/88/6 | 32 | 56 (9) | 88 (8) | 14 | 0 (5) | 0/0 | – | 21 |

### Per-type table

| type | n | in lessons / practice labs / systems-view | core | difficulty | main problem found |
|---|---|---|---|---|---|
| code | 6,035 | 5,706 / 0 / 329 | 1,965 | 84% d2 | 1,436 (24%) have ≤2 real tests. 249 assert one expected value everywhere. 294 say "do not mutate" without freezing inputs. 176 SQL items check one fixed result set. 19+ require a transaction that nothing tests. |
| quiz | 1,604 | 1,492 / 0 / 112 | 733 | 91% d1 | 806 (50%) longest is correct. 691 (43%) have no hint. Other tells: only option with an explanatory colon (183), only option with code (81), two or more absolute-word distractors (197). |
| flashcard | 1,387 | 264 / 1,123 / 0 | 0 | 100% d1 | Self-rated, never core. Only 51 copy the lesson verbatim; the problem is that recall is never verified. 19 yes/no fronts; 5 exact duplicate fronts across courses. |
| spot | 1,341 | 446 / 895 / 0 | 377 | 94% d2 | 139 need several lines (by design; the UI shows the count). 85 of the 112 in 66–69 can be solved by diffing. |
| fill | 1,062 | 172 / 890 / 0 | 1 | 100% d1 | 250 are vocabulary cloze in text mode (193 accept one spelling only). 620 of 812 code blanks accept a single spelling. 7 accept one quote style only (`sql-data/practice-lab/fill-in/fill-like-prefix` accepts `'A%'` but not `"A%"`). |
| parsons | 968 | 293 / 675 / 0 | 0 | 88% d2 | About 45–58 have adjacent independent lines, and the grader rejects the equally correct swapped order. 3 are copied verbatim across 2–3 courses. |
| steps | 882 | 359 / 523 / 0 | 22 | 97% d2 | Picking the longest checkpoint option wins 67% of the time. 744 of 2,598 checkpoints (29%) have only two options. |
| output | 767 | 699 / 0 / 68 | 347 | 68% d1 | Strong format. Three wave-11 items have an empty expected output. |
| match | 752 | 229 / 523 / 0 | 16 | 79% d1 | 3–8 pairs, so the last match is forced by elimination. 219 have no hint. Low discrimination. |
| written | 239 | 210 / 0 / 29 | 4 | d2–d3 | The most authentic format (PR reviews, incidents), but self-assessed and almost never core. |

Position bias as served is fine:

| Item type | Shown position of the correct option | Chi-squared |
|---|---|---|
| 4-option quizzes | 430 / 371 / 419 / 377 | 6.6, not significant at .05 |
| 3-option checkpoints | 591 / 607 / 611 | 0.4 |

Authors put the answer first in 61% of quizzes and 75% of checkpoints, and the shuffle neutralises that.

Difficulty is set by exercise type rather than calibrated per item: d1 37%, d2 58%, d3 5% overall.

### Worst offenders by id

**Grading accepts wrong answers** (verified by grading through the scratch server):

| Exercise | Wrong answer that passed |
|---|---|
| `js-fundamentals/values/primitive-types/is-undefined` | `() => false` (both tests expect `false`) |
| `arrays-objects/data-shaping/immutability-patterns/add-item-immutable` | mutates the input with `push`, despite "input untouched" |
| `sql-data/queries/select-basics/where-age-over` | `age >= 40` (no row has age 40) |
| `sql-advanced/joins-mastery/self-and-anti-joins/never-ordered-products` | the query without `ORDER BY` |
| `sql-advanced/joins-mastery/self-and-anti-joins/never-ordered-products` | `WHERE id IN (4,6)`, ids copied from the seed table |
| `system-design-crud-cases/ecommerce-orders/inventory-reservations/release-item` | no transaction, despite "in one transaction" |
| `fullstack-crud/api-patterns/filtering-sorting/filter-lte` | mutates the input with `splice`, despite "do not mutate" |
| `crud-lists/bulk-actions/bulk-endpoint/classify-bulk` | the archived and locked checks in the wrong order |
| `read-ts/types-as-docs/compiler-errors/fix-untyped-accumulator` | an `as` cast, which the prompt forbids |

**Teaches something wrong:**
- `read-node/crud-api/rest-handlers/quiz-status-script`, `spot-delete-unscoped` and the lesson trace (D-01).
- `read-react/render-model/effects/spot-missing-cleanup` (D-05).
- The three empty-expected-output async-js items listed above.

**Courses with the worst answer tells:**
- Quizzes: project-blog, project-expenses and interview-coding (100%), project-task-api (92%), regex-text (91%), react-patterns, api-integrations and debugging-craft (90%).
- Checkpoints: design-mock-loops (97%), security-architecture (95%), design-follow-ups (93%), ts-apps and architecture-evolution (89%), read-node (88%).

**Parsons puzzles with more than one valid order:**
- `git-workflow/collaboration/bisect/parsons-bisect-loop` (`let lo = 0;` / `let hi = n - 1;`)
- `files-streams/ranges-metadata/binary-metadata/parsons-png-size` (width / height)
- `system-design-interview/framework/clarifying-questions/parsons-read-write-ratio`
- `performance-caching/practice-lab/parsons/parsons-unique-ordered`
- `crud-updates/practice-lab/parsons/parsons-action-order`
- debugging-craft has 8 of these.

**Copied across courses:**
- `parsons-with-transaction` in sql-advanced, fullstack-crud and interview-concepts.
- `parsons-promisify` in async-js and design-patterns.
- `parsons-set-city` in arrays-objects and react-state.
- `output-two-counters` in functions-deep and errors-modules.
- `fill-pipe-compose` in functions-deep and functional-patterns.
- 6 exact duplicate fronts, for example "What is the difference between PUT and PATCH?" in http-rest and interview-concepts.

**Generic duplicate titles.** "Which answer is senior?" appears 45 times across courses 55, 56, 61 and 62, and "Pick the status code" 10 times in http-rest. In all, 521 exercises share a visible title with another exercise in the same course.

### Verdict on the format mix

**Formats that earn their place:**
- **Code**, especially tickets, `fixEx`, `typeEx`, `componentEx` and `httpEx`, which are real production work.
- **Output with a trace in the explanation**, a prediction followed by feedback you can step through.
- **Spot the bug**, when the symptom comes first and the item cannot be diffed.
- **Worked examples (steps)**, once the length tell is gone.
- **Written PR reviews and incidents**, the most authentic tasks in the app, which deserve a core slot per course.
- **Quizzes**, in moderation and with the tells removed.

**Filler to cut back:**
- **Flashcards.** 1,387 self-rated cards, never core, 81% of them in labs. The app cannot verify recall, and the lesson-level scheduler does not schedule individual cards.
- **Vocabulary fills.** 250 text-mode cloze items test a word ("temporal dead ___"), not a decision.
- **Matching.** 752 items with a forced last match; keep one per lesson only where telling things apart is the actual skill.
- **The six-lesson practice lab in every course** (4,629 items, 31% of the bank). It mostly reformats the course's own lessons; its items belong in the review pool, not in the course outline.
- **Two-option checkpoints** (744). They are coin flips.

**Formats that are missing, all buildable on this engine:**

1. **Trace the state.** Hide the variables at two or three chosen steps of an existing `traceViz` and grade the values the learner types. The steps already record every value.
2. **Write the test that catches this bug.** Every `hunt()` variant already has a buggy and a fixed version. Grade a test that fails on the buggy one and passes on the fixed one, using the mutation machinery of project step 9 inside the app.
3. **Fix what you spotted.** A `fixEx` twin for each hunt (D-07).
4. **Refactor while keeping the tests green.** Generalise `ticket-path-helpers`: the starter passes the tests, and grading adds structural rules (no literal outside a helper, no function over N lines, a duplication count).
5. **Review a diff with inline comments.** Show a diff with 2–4 planted issues. The learner flags lines and tags each one bug, security, performance or naming. Grade precision and recall against the planted issues; free text stays optional.
6. **Order a debugging session.** A branching scenario: given the observations, choose the next action (reproduce, bisect, add a log, check the deploy), and grade the path taken.
7. **Explain this code.** A written answer with a key-point checklist, revealed after submitting.
8. **Estimate.** A numeric answer with a tolerance band: queries for N rows, renders per click, storage per year, p99 under load.
9. **Rate your confidence before the reveal.** Store it and feed calibration into review scheduling.

## 4. Recommendations

| # | Group | Recommendation | Effort | Expected impact |
|---|---|---|---|---|
| R1 | CUT | Practice labs: stop counting them as lessons and move their 4,629 items into the review and practice pool. Cut the Recall Deck and Fill lessons to about 5 items per course, and delete text-mode vocabulary fills. | M | The course outline shrinks by about 30%, and nothing the path needs is lost. |
| R2 | CUT | Delete or merge the cross-course copies (above) and two-option checkpoints. Turn two-option checkpoints into three options or into prose steps. | S | Removes coin flips and déjà vu. |
| R3 | MERGE | Course 47 becomes the study companion of the task-api project: keep its lessons, drop its lab. | M | One coherent backend capstone. |
| R4 | MERGE | Add a house API conventions page, linked from 9, 10, 15, 24, 63–65, 69 and the project, so the material stops contradicting itself (D-12, D-01). | S | Removes cross-course contradictions. |
| R5 | FIX (scriptable) | **A mutation smoke test in the validator.** For every code exercise, auto-generate wrong answers and require each to fail: a constant return taken from the first case, mutated inputs (freeze the arguments when the prompt says "new" or "do not mutate"), SQL without `ORDER BY`, comparisons flipped (`<`/`<=`, `>`/`>=`), and a transaction removed (wrap `db.exec('BEGIN')` and inject a failure). Report the survivors per course, then fix them. | M | Addresses the 24% of exercises with weak tests. Expect several hundred real fixes, most needing one extra case. |
| R6 | FIX (scriptable) | **Answer tells.** Make it a validator error when more than 35% of a course's quizzes *or* checkpoints have the longest option correct. Add a script that prints the offending items with the other options' lengths, then rewrite them (move the rationale into the explanation and lengthen distractors). | M (detection S; rewriting about 2,400 items, best batched per course) | The longest-option strategy drops from 52%/67% towards chance. |
| R7 | FIX | Fix the five P1/P2 content errors: D-01, D-05, D-06, the three empty expected outputs, and `classify-bulk` (D-13). | S | Correctness. |
| R8 | FIX (scriptable) | Parsons: add `groups` (lines that may be in any order) to the grader, or merge independent declarations. Detection script: `census.cjs`'s `parsonsSwap`. | S | Correct orders stop failing. |
| R9 | FIX (scriptable) | Fill: accept both quote styles automatically when the answer is a string literal; accept `==`/`===` only where they are equivalent. | S | Fewer false failures. |
| R10 | FIX | Hunts: decoy edits in `hunt()`, and reveal the code map after the hunt (D-02). | M | 85 items start measuring reasoning again. |
| R11 | FIX | Simulator: include the key in every instance path, make unsupported hooks and setState during render throw, and add real-React differential tests (D-03, D-04). Optionally run jsx `spotFix` checks in real React. | S–M | Future traces cannot silently diverge from React. |
| R12 | FIX | `bf check`: re-run all previous steps (D-09). Add unannounced mutants with a score in step 9 (D-10). | S | Real regression discipline. |
| R13 | FIX | TS "no `as`/`!`/`any`" rules enforced from the compiler's syntax tree when the exercise declares `forbid` (18 items). | S | The prompts mean what they say. |
| R14 | ADD CONTENT | `fixEx` twins for every hunt in read-react (jsdom) and read-node. Plus about 10 "write the failing test" items per read-* course. | M | The reading track starts producing code. |
| R15 | ADD CONTENT | The `task-web` project: a React client for the task-api, checked with Testing Library through `bf`. | L | The first place the frontend and backend meet. |
| R16 | ADD CONTENT | One core written PR review per crud and reading course, using the new diff-review format. | M | Practises the most job-relevant skill. |
| R17 | NEW FEATURE | **Item analytics.** Per item, track first-attempt pass rate, time, hint use and reveals, and flag items that almost everyone passes (over 95% first try) or almost nobody passes (under 15%) after 10 or more attempts. The real `progress.db` has no data yet, so build it before use begins. | M | The bank calibrates itself. |
| R18 | NEW FEATURE | Confidence ratings (format 9 above) stored with each submission and fed into review scheduling. | S–M | Better reviews, and calibration as a skill. |
| R19 | NEW TEACHING METHOD | Trace-the-state items built from existing traces (format 1). | M | Turns 70+ passive traces into graded practice. |
| R20 | NEW TEACHING METHOD | Diff review with inline flags (format 5), refactor-under-green (format 4), debugging-session paths (format 6), numeric estimates (format 8). | M each | Fills the gaps between "recognize" and "build". |

## 5. Top 10, ranked

1. **D-01**: fix the DELETE existence oracle and its quiz and hunt (P1, S).
2. **R5**: a mutation smoke test in the validator, then fix the survivors. 9 of my 10 plausible wrong answers passed (M).
3. **R6**: remove the length tells in quizzes and checkpoints and gate them in the validator. The longest-option strategy scores 52% and 67% (M).
4. **R10/D-02**: de-leak the bug hunts. 85 of 112 can be diffed against a sibling or the code map (M).
5. **R14/D-07**: "fix it" code exercises for read-react (0 code today) and read-node, graded in real React and Node (M).
6. **R11/D-03/D-04**: fix the simulator's key bug and add real-React differential tests (S–M).
7. **R1**: move the practice labs and most flashcards, fills and matches out of the course outline (M).
8. **R19**: trace-the-state exercises from existing traces (M).
9. **R12 + R15**: cumulative `bf check`, hidden mutants, then `task-web` (S, then L).
10. **R7 + R4**: the remaining wrong symptoms, empty outputs, broken `<select>`, and one conventions page (S).

## 6. What works well and must not be cut

- **The CRUD craft track (63–65).** Tickets that change working 60–150-line modules and test old and new behaviour; PR-review tickets with explicit team rules; `pureFnEx` freezing inputs; property-based `keyBetween` tests; real SQLite with tests for injection, owner scope and query counts.
- **The `spotFix`/`hunt`/`checkedQuiz`/`tracedOut` guarantees.** Every stated symptom is backed by a real run, which is why I found only one wrong React symptom in 236 items. Keep the rule "every symptom in a prompt is backed by a check".
- **Build-time traces.** They are honest, cannot drift from the code, and give step-through feedback after a prediction. They are the best explanation device in the app.
- **Compiler-graded TypeScript fixes** (read-ts compiler-errors, react-ts `typeTests`). This is real "make it compile" practice.
- **The task-api project.** Check messages that say exactly what is wrong, a helper that keeps earlier checks passing once sign-in arrives, and step 9's mutation testing of the learner's own tests. It is the best transfer task in the app.
- **`optionOrder`.** It works: served positions are unbiased.
- **The core-tier design.** Mostly code, quiz, output and spot items is the right core. Keep it, and make the items in it valid.

## 7. Coverage statement

**Read in full:**
- Docs: HANDOFF.md (the wave 14, 13b, 13 and 12 blocks and the gotchas), fable52docs README, 01-findings and 06-build-notes, all of CONTENT_GUIDE.md.
- Engine and tools: `content/src/_viz.mjs`, `content/src/_reading.mjs`, `client/src/components/Viz.tsx`, `tools/bf.mjs`, `tools/validate-project.mjs`, `server/projects.ts`, `server/tiers-core.mjs`, `server/titles-core.mjs`, `server/interactive-core.mjs`, and the relevant parts of `server/grade-core.mjs` and `server/content.ts`.
- task-api project: checks `_helpers`, 05, 09 and 10; steps 05 and 09; the starter.
- Course sources: `68-read-react/render-model.mjs` in full; `crud-search.mjs` lines 1–158; parts of `identity.mjs` and `69-read-node/crud-api.mjs`.

**Every lesson title and explanation of the 75 lessons in courses 63–69.** Visualization fences were replaced by summaries, and every code-map note was read. Separately, I read every trace step and note of the courses (about 1,060 lines).

**Core exercises deep-read: 3 lessons per course, 21 lessons in all.**
- 63: absent-null-value, json-patch-ops, as-of-and-revert
- 64: view-states, all-matching, undo-delete
- 65: scoped-children, tree-paths, rank-keys
- 66: references, list-endpoints, inventory-hunt
- 67: type-lies, validators, client-hunt
- 68: renders-and-state, data-hooks, checkout-hunt
- 69: repositories, rest-handlers, worker-hunt

**Scripted (every one of the 15,037 exercises):** `census.cjs`, `census2.cjs`, `tells.cjs`, `posbias.cjs`, `mix.cjs`, `siblings.cjs` and `fills.cjs`, all in `C:\Users\Owner\AppData\Local\Temp\claude\4c799ddae4ff082d\f9c4642d-6066-4141-848c-5d10e37ed622\scratchpad\agentD\`. Results are in `census.json` and `tables.txt` there.

**React check:** all 68 simulator runs in read-react, plus 12 targeted probes, re-run in real React 18.3.1 (`realreact.mjs`, `rr68c.txt`, `rrprobe.txt`).

**Sampled:**
- 12 gradings via the scratch server on port 8114 (`wrong.cjs`); the server was stopped afterwards.
- Spot checks of about 30 flagged Parsons, fill and spot items.

**Not done:**
- `validate-project` was not run: its step-9 check writes to `<repo>/.tmp/bf-check`, and the brief allowed the run only if it wrote nothing into the repo.
- No lesson prose of courses 1–62 was read.
- No UI was exercised.
- Exercises in 63–69 outside the 21 sampled lessons were checked by script only.
