# rv-engine: wave-15 integration review (engine, daily flow, formats, projects)

Reviewer: rv-engine, 2026-11-13. Hands-on testing on scratch servers (8301 for the returning learner, real content; 8302 for the old-format DB, then a scratch content dir with a throwaway course for `diagram`/`structure`/`compileQuiz`). I moved the clock by preloading a `Date` offset into the server (`--import fakedate.mjs`, day 0 → 1.05 → 8.1). All learner state was seeded through the real API. Headless Chrome ran on port 9501. Scratch folder: `C:\Users\Owner\AppData\Local\Temp\claude\4c799ddae4ff082d\f9c4642d-6066-4141-848c-5d10e37ed622\scratchpad\rv-engine\` (abbreviated `$S` below). Screenshots are in `$S/shots/`, and the scripts (`day0.mjs`, `day1.mjs`, `peek.mjs`, `sess.mjs`, `olddb.mjs`, `formats.mjs`, `bfrepro.mjs`) are in `$S`.

## Verdict

**The pieces work; the daily loop around them does not hold together yet.**

What works:
- Every engine feature, format and project I exercised works on its own:
  - FSRS and the re-code ladder, redo and remediation, the mastery gate, confidence, effort XP, the verified streak, legacy badges;
  - the old-DB migration and import of an old export;
  - all ten new formats, which grade right and wrong with no answer-key leaks;
  - `/mock` end to end, including the export;
  - `bf check`/`bf log` with commits, automatic evidence, `nextProjectStep` on Today;
  - no horizontal overflow at 1280 or 390 in either theme.

What does not:
- The guided path (Today → session → "Done for today") serves **one re-code per day** while the ladder creates about six per lesson, then declares the day done over the backlog (RE-01, RE-02).
- The full test suite is red (RE-03) and the smoke check still fails (RE-04).
- Several seams named in the notes are not wired: METHODS, LessonPage `reviewMode`, the index.html theme.

Fix RE-01 to RE-05 before landing.

## Findings

### RE-01 · P2 (rank 1) · The daily session serves at most one re-code a day; code reviews pile up behind it
**Evidence:**
- `server/path.ts:267-268`:
  - `const recode = queue.find(kind === 'recode')`, so exactly one re-code;
  - `reviews = queue.filter(kind !== 'recode').slice(0, 5)`.
- e1's ladder creates code items for every core code item (≤2 per lesson) at day 1, 7 and 30, so they are almost all `recode`.
- Steps (`$S/day0.mjs`, then `$S/peek.mjs` at offset 8.1):
  - 3 lessons studied;
  - day 8: `reviews/queue` has 8 due, 6 of them re-codes;
  - `/api/session` serves 1 check and 1 re-code (`$S/shots/today-1280-light.png`: "Review: 8 due · today's session takes 2").
- After finishing the session through the API (`$S/sess.mjs`), 5 re-codes are still due and Today shows "DONE FOR TODAY".
- At one lesson a day the steady state is about 6 re-codes a day against 1 served, so E-10 ("spaced re-coding") quietly moves out of the guided path. Practice → Daily review does serve them (`/practice?mode=daily&start=1` starts with a re-code), but nothing on Today sends the learner there.

**Fix (M):**
- Take re-codes into the ≤5 review slots: interleave, e.g. at most 3 re-codes and 2 checks or cards. Count their minutes against the budget, so a heavy review day shrinks the lesson slice and the review load is not cut.
- Show "N more due: Practice → Daily review" when the queue is longer than the session.
- Add a path test: a 3-lesson learner on day 8 gets ≥3 re-codes in the session.

### RE-02 · P2 · "Done for today" hides the remaining due queue, and the closing state contradicts itself
**Evidence:**
- `server/path.ts:511`: `doneForToday = sessionDoneOn === day || …`, regardless of what is still due.
- `$S/shots/today-done-1280-dark.png` shows all of these on one screen:
  - "That's today's work done";
  - "Tomorrow you start with Numbers, Math, and Floating Point";
  - "Review: 5 due (not done yet)";
  - "Learn: Primitive Types & typeof (not done yet) · today: step 5";
  - "Keep going: Primitive Types & typeof".
- The "tomorrow" line is recomputed after the session from the remaining open steps (`path.ts:296-301`). Step 5 of the current lesson (the written explain-back) is still open, so the tomorrow line is wrong.

**Fix (S):**
- When done, keep the session's tomorrow: store it with `sessionDoneOn`, or use the first open core step of `next`.
- Show the remaining due count as an optional "Clear N more reviews" link instead of "(not done yet)" rows.

### RE-03 · P1 (suite red) · `tests/projects.test.mjs` "records the commit…" hangs: `git add -A` walks the `node_modules` junction
**Evidence:**
- The full `npx vitest run`: **216/217 pass, 1 fail.** The failing test timed out at 180 s; it ran for 500 s.
- The test alone failed the same way (476 s; then `EBUSY rmdir …\logged` in `afterAll`, `tests/projects.test.mjs:92`).
- Repro `$S/bfrepro.mjs`: `bf init` → `git add -A` took **116 s** and was killed, then `git commit` failed with "index.lock exists".
- Cause:
  - `bf init` links `node_modules` → BootForge's `node_modules` (`tools/bf.mjs:97-100`, a junction);
  - the test fixture's starter has no `.gitignore` (`tests/projects.test.mjs:14-33`), so git indexes the whole app's packages.
- The four real projects ship a `.gitignore` with `node_modules` (verified: `ws-task-api` committed cleanly; `bf check` "Recorded at commit dfe1e3404d").

**Fix (S):**
- The fixture writes `starter/.gitignore` (`node_modules\n.bootforge.json\n`).
- As a safety net, `bf init` appends `node_modules` to `.gitignore` when the starter has none. Its own tip at `tools/bf.mjs:600` says `git add -A`.
- Give the `git()` helper a `timeout`.

### RE-04 · P2 · Smoke still fails "alternate review is scheduled with a different exercise"
**Evidence:**
- `npm run smoke`: **35 ✓, 1 ✗** (`SMOKE FAIL (1)`, exit 1).
- `tools/smoke.mjs:134-135` still requires `exerciseId !== pub.id`. The smoke item (first code item of course 1) has no `reviewOf` twin, so by design it becomes a `recode` of itself.

**Fix (S):** Assert that a review item exists with `sourceExerciseId === pub.id`. If `pub` has a twin, `exerciseId !== pub.id`; otherwise `mode === 'recode'`. Also assert that `learning.redo` contains `pub.id` the next day: it was a reveal, so it is assisted.

### RE-05 · P2 · Check items can be served by the very question just answered, and two items can share one served exercise
**Evidence:**
- On day 1 the queue had:
  - `check quiz-which-version-passes ← quiz-which-version-passes`: served by itself;
  - `check quiz-which-version-passes ← output-return-vs-print`;
  - two items both served by `variables/quiz-const-mutate`.
- Cause: `serveFor` runs at learn time (`server/learning.ts:383-385`), before any sibling is solved. In an all-core lesson the first item answered has no usable sibling and falls back to itself, and the choice is never revisited.
- Effects:
  - the Reviews tab shows duplicate cards ("Quiz: let, const, and var" twice: `$S/shots/reviews-1280-light.png`);
  - one quiz answer cleared both items (`$S/day1.mjs`: due 8 → 6);
  - the session dedupes by exercise, so the counts differ again.

**Fix (M):**
- Pick the serve when the item comes due (in `dueReviews`/`toReviewItem`), using the solved siblings at that time.
- Prefer a serve that no other due item uses.
- Fall back to the item itself only when the lesson has nothing else, and then mark it `check` with a different presentation (e.g. option order reshuffled).

### RE-06 · P2 · Placement check covers one module per run (8 of 15 minutes)
**Evidence:**
- `GET /api/practice?mode=check&courseId=<c>` returns `minutes 8, budgetMinutes 15, available 4-5` with exactly 2 items (`output:2 + code:6`) for js-fundamentals, express-api, react-fundamentals, ts-basics and sql-data.
- `server/insights.ts:286-291` stops when the next unit would exceed 15 minutes, and every unit costs 8.
- A working developer needs about 5 runs per course, against e2's "about three units fit 15 minutes".
- The Practice copy ("About 15 minutes … one quick question and one short coding task per module", `$S/shots/practice-390-dark.png`) overstates a run.

**Fix (S):** Use the code probe on every other unit, and a quick-only probe on the others. Alternatively, allow ≤20 minutes or let the last unit overflow by ≤3 minutes. Add a test: express-api gives ≥3 units.

### RE-07 · P2 · METHODS has no entries for the new types; drills and labels cannot see them
**Evidence:**
- `shared/tracks.ts:28-39` lists 10 types: none of trace, estimate, review, branch, diagram.
- Consumers:
  - `PracticePage.tsx:565` builds the Drill method chips from METHODS, so these formats cannot be drilled by method (the server accepts `/api/drill?type=trace`: 200);
  - `StatsPage.tsx:12` shows raw type ids;
  - `ExercisePanel.tsx:660` `methodFor()` returns undefined, so there is no method blurb;
  - `CourseBits.tsx:7` drops them from course method lists.
- f-formats' JSON `paths` has the entries ready.

**Fix (S):** Merge them from `opus55review/impl/f-formats.json`. Also add `estimate`, `review` and `branch` to `TEXT_CHECKS` (`ExercisePanel.tsx:35`).

### RE-08 · P3 · Import of an older export keeps the current learner's newer tables
**Evidence:**
- `server/db.ts:639-641` skips any table missing from the file ("never empties data the file does not describe").
- Steps: on 8302, import `export-day1.json` (1 remediation row), then import an export with the old phase-0 shape (`$S/old-export.json`). Result: `remediation:1` survives (`$S/imp.mjs` output). `mock_sessions` behaves the same way.

**Fix (S):** For the wave-15 tables (`review_items`, `remediation`, `mock_sessions`), a file without them means "empty". Clear them, then rebuild `review_items` as now.

### RE-09 · P3 · Review-related counts disagree across screens
**Evidence:**
- Today "Review: 9 due" while the queue had 8 reviews plus 2 redos (day 1). On the migrated DB: Today 1, queue 2 plus 1 redo.
- `path.ts:466` counts the `allReviews()` compatibility view, while the Reviews tab uses `dueReviews` (redo excluded, deduped differently).
- `reviewsDue` is still capped (`TODAY_REVIEW_CAP`, `path.ts:528`); E-04 asked for "10 of 104".

**Fix (S):** Derive every count from `dueQueue(now)` (reviews/cards/redo) and show the true total.

### RE-10 · P3 · `review-1`/`review-25` badges count self-rated flashcard ratings
**Evidence:** `reviewsCleared()` (`db.ts:531`) counts every `review_log` row, including `mode = 'card'`. XP (`learning.ts`: no review bonus for cards) and the streak (`db.ts:503`, `mode != 'card'`) both exclude cards. A "Spaced Out" volume badge earned by tapping Good on 25 cards contradicts E-11.

**Fix (S):** Add `WHERE mode IS NULL OR mode != 'card'`.

### RE-11 · P3 · XP badge shows authored XP after a solve
**Evidence:** `ExercisePanel.tsx:721` shows `{solved ? exercise.xp : xpNow}`. Trace, estimate, review, branch and diagram (d2) show "20 XP" after solving, while the server paid 5 or 10 (`$S/shots/fmt-*-1280-dark.png`; grades in `$S/formats.mjs` output).

**Fix (S):** After a solve, show the XP actually awarded (from history), or the effort value.

### RE-12 · P3 · Re-code banner says "the editor starts blank" when it does not
**Evidence:**
- The daily review re-code of `fix-stale-footer`: the editor contains the full original buggy starter (`$S/shots/daily-recode-1280-dark.png`; `recodeStarter` restarts debugging items from the starter by design).
- Copy: `ExercisePanel.tsx:730`.

**Fix (S):** When the starter has real code, the banner says "Fix it again from the original code, without the lesson open".

### RE-13 · P3 · LessonPage is not wired for review modes
**Evidence:**
- `LessonPage.tsx:614-617`:
  - the banner says "Solve this exercise without hints to clear it";
  - no `reviewMode`/`recodeStarter` is passed, so a self-served check reached through the Reviews tab "Practice" link (`LearningPage.tsx:205` → `review.url`) is never cleared;
  - `activeReview` only exists for unsolved items.
- Re-codes are routed to Practice, so the gap is limited to checks.

**Fix (S):** Route every review card to `/practice?mode=daily&start=1` (or a single-item review URL), or pass `reviewMode="check"` when `?review=1`.

### RE-14 · P3 · "Weakest skill: Type Narrowing" after one JavaScript exercise
**Evidence:**
- Day 1 Today and Skills (`$S/shots/skills-1280-dark.png`): "Cross-course concept · Type Narrowing · 2 failed · 4 attempts", all from `is-string` (2 concept-tagged misses, then a pass).
- `learning.ts:739-760` requires ≥3 attempts, not E-02's "≥3 distinct exercises". This is unchanged since phase 0.

**Fix (S):** Require ≥2 distinct missed exercises and ≥3 distinct exercises attempted.

### RE-15 · P3 · Not done from the lead list (confirmed)
- `client/index.html:18`: the pre-paint script still forces dark unless `localStorage` says light, so a light-OS first run flashes dark. e2's one-line fix is in its JSON.
- Projects page order is alphabetical: Inventory API (unlocks after fullstack-crud) appears before Task tracker API. No locked state is shown (`$S/shots/projects-1280-dark.png`).

## Wired vs not wired (cross-agent contracts)

| Contract | State | Evidence |
|---|---|---|
| `recodeStarter`/`reviewMode`/`allowHelp` → PracticePage | **wired** | `PracticePage.tsx:536-538`; daily re-code starts from the starter, Sure/Not sure chips shown |
| `reviewMode` → LessonPage | **not wired** | RE-13 |
| `lessonSummary` → lesson-complete card | wired (code-read) | `LessonPage` card; API returns it on the completing pass (`day0.log`) |
| `nextProjectStep` → Today | **wired** | Today `projectStep` "task-api step 2" after `bf check` step 1; plan row "Project: … (optional)" |
| Automatic evidence → Progress Library | wired | `/api/projects/evidence` 2 rows (express-api/handlers, testing-quality/testable-design) |
| `mock_sessions` in export | **wired** | export after a UI mock: `mock_sessions rows 1` |
| `mock_sessions`/`remediation` on import of older files | partial | RE-08 |
| `byType` (insights) covers new types | wired | built from present types (`insights.ts:70`) |
| METHODS entries for new types | **not wired** | RE-07 |
| Skill-check quick probes (`trace` ≤2 checkpoints, `estimate`) | wired | `insights.ts:206-211` |
| Timed-round budgets for new types | wired | `PracticePage.tsx:29` |
| `TEXT_CHECKS` for estimate/review/branch | not wired (cosmetic) | `ExercisePanel.tsx:35` |
| Run hidden for `suite`/`env:'dom'` | wired | `run:false` on testEx/domEx panels |
| `_lib.mjs` passthrough of forbid/structure/env/suite | wired | the forbid cast fails with "Code rules…"; the structure starter fails 2 named rules |
| Smoke "alternate review" check | **not adjusted** | RE-04 |
| index.html first-run theme | **not wired** | RE-15 |
| Mock link on Practice | wired | Practice card → `/mock` |

## Scheduler / XP / badges / streak agreement

**Agree:**
- miss or helped pass → Again;
- retries or "Not sure" → Hard;
- clean → Good;
- the re-code ladder runs day 1 → 7 (`line-cents` next due +6 to 7 days);
- a hint pass is assisted → redo next day → cleared from blank → the lesson flips to mastered (`mastered: true`, `toRedo: 0`);
- `recode-1` fires on the first blank-editor clear;
- the streak excludes card-only days after the switch and keeps the old rule before it (old DB: streak 6 kept, including a flashcard-only day);
- the review XP bonus skips cards.

**Disagree:** RE-10 (badge counts cards), RE-11 (badge display), RE-09 (counts). Also, the hint-assisted first pass of a code item pays full XP (10). That is intended ("Hints keep the XP"), but it sits oddly beside quick formats being cut ×0.5 after one wrong try.

## Data migration (old-format DB)

`$S/olddb.mjs` builds the phase-0 schema (`git show refs/backups/wave15-phase0:server/db.ts`) with:
- 8 solves: legacy, independent and assisted;
- a flashcard-only day;
- 3 old `reviews`: one served by a sibling, one by a `react-state` (unstudied) exercise;
- `review_log`, `badgesSeen`, a project step, a manual evidence row, notes, `lesson_status`.

On startup:
- backup written;
- `[reviews] cleaned up: 0 removed, 1 re-targeted`;
- 3 `review_items`, the unstudied serve re-targeted to `quiz-const-mutate`;
- the assisted solve is in `redo`;
- XP 135 and level 2 unchanged;
- streak 6 kept;
- `solves-10` shown as **legacy**;
- the manual evidence row is marked `selfReported`;
- `projectStep` = task-api step 2.

Importing the phase-0-shape export into a populated DB rebuilt `review_items` (3) and set `engineV2At`. The only defect is RE-08.

## New formats (built examples + scratch course)

Graded wrong, then right, through the real routes. Every result was correct and no public payload carried an answer field.

| Format | Item |
|---|---|
| trace | async-js/…/trace-peak-in-flight |
| estimate | auth-flows/…/est-scrypt-memory |
| review | errors-modules/…/review-error-wrapping |
| branch | async-js/…/debug-import-job |
| domEx | dom-browser/…/dom-summarize-list |
| testEx | async-js/…/test-load-names |
| forbid | ts-basics/…/ts-apply-discount, plus `0 as any` → "Code rules: no `any`, no `as` casts … Line 2" |
| diagram build and critique | scratch |
| compileQuiz | scratch, TS2339 |
| structure | scratch `refactorEx`: the starter fails "nest at most 1" and "helper `money`" |

Every lesson panel rendered at 1280 dark and 390 light with `scrollWidth == innerWidth` (`$S/shots/fmt-*.png`).

**Content note (P3, for the batch-2 lead):** every built trace, estimate, review and branch item is `tier: extra`, and no built course has a `diagram` item yet. The new formats are therefore invisible on the core path and in sessions.

## Other hands-on results

- **New learner:** Today CTA "Continue"; `/api/session` returns 5 lesson steps, 14 minutes; nothing due; profile saved; the weekly ritual is not offered until 7 days after the first submission.
- **Daily session done:** the recap note is appended ("Session recap (2026-11-21): …"), and `sessionDoneOn` is set (RE-02).
- **Mock:** start → ask → Finish (confirm) → reveal page (hidden requirements, time per phase), history row; 390 light shows no overflow (`$S/shots/mock-reveal-1280.png`).
- **Lesson page:**
  - closed-book capstone on the last open core step ("Closed book … Show the lesson text", `$S/shots/capstone-*.png`);
  - pretest on the first visit (`$S/shots/pretest-*.png`; note: it shows "5 XP" and solves the extra item);
  - course page "Extra practice (review pool) · Optional · 0/100" (`$S/shots/course-1280-light-b.png`).
- **Layout:** Today, Progress (all tabs), Practice, Projects, Mock, Archive, course and lesson at 1280×800 and 390×844, dark and light. `scrollWidth ≤ innerWidth` everywhere (a 1265 vs 1280 difference is the vertical scrollbar).
- **`bf`:** `init` → copy the step-1 solution → `git add -A` + commit → `bf check`: 4/4, "+40 XP, Recorded at commit dfe1e3404d" (25 s); `bf log` prints the Markdown table with commit and skills.

## Test, smoke, typecheck, validate-project

- `npm run typecheck`: **clean** (1 min 43 s).
- `npx vitest run` (full, once): **Test Files 1 failed | 10 passed (11); Tests 1 failed | 216 passed (217)**, 650 s. The failure is `projects.test.mjs > records the commit with the pass and prints the build log` (timeout; RE-03). Re-running that test alone: the same timeout plus `EBUSY` in `afterAll`.
- `npm run smoke`: **35 passed, 1 failed** ("alternate review is scheduled with a different exercise"); exit 1. All 69 courses walked (379 lessons), 14,805 exercises loaded.
- `npm run build`: clean (45 s).
- `node tools/validate-project.mjs --scratch $S/vp/<p>`:
  - inventory-api: **valid ✓** (7 min 18 s; step 9 "7 of 7 bugs");
  - ship-it: **valid ✓** (20 min 53 s);
  - task-api: **valid ✓** (8 min 20 s; step 9 "10 of 10 bugs: 4 announced, 6 unannounced");
  - task-web: **valid ✓** (12 min 44 s; step 9 "10 of 10 bugs"). All four projects pass. Temp output went only to `$S/vp/`.
- Processes: scratch servers (8301, 8302) and Chrome (9501) were stopped by PID afterwards.

## Ranked fix list

| # | Id | Fix | Size |
|---|---|---|---|
| 1 | RE-03 | Fixture `.gitignore`; `bf init` ensures `node_modules` is ignored; git helper timeout | S |
| 2 | RE-04 | Relax the smoke check to "item exists; twin ⇒ different id, else `recode`" | S |
| 3 | RE-01 | Session takes up to 3 re-codes within the 5 review slots; "N more due → Daily review" link; path test | M |
| 4 | RE-02 | Done state keeps the session's tomorrow; remaining due shown as optional | S |
| 5 | RE-05 | Choose the check serve at due time, unique per due set; no self-serve while a sibling exists | M |
| 6 | RE-07 | Merge the METHODS entries for trace/estimate/review/branch/diagram; `TEXT_CHECKS` | S |
| 7 | RE-06 | Placement budget: alternate code/quick probes per unit (≥3 units per run); copy | S |
| 8 | RE-15 | index.html pre-paint follows `prefers-color-scheme`; Projects ordered by path with a locked state | S |
| 9 | RE-08 | Import clears wave-15 tables absent from the file | S |
| 10 | RE-09 | All counts from `dueQueue`; uncapped true total | S |
| 11 | RE-13 | Review cards route to Practice (or pass `reviewMode` on lesson deep links) | S |
| 12 | RE-10 | Exclude card rows from `reviewsCleared` | S |
| 13 | RE-11 | XP badge shows earned XP after a solve | S |
| 14 | RE-12 | Re-code banner copy for starter-based items | S |
| 15 | RE-14 | Weak-skill threshold: distinct exercises | S |
