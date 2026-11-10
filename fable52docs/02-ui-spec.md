# 02 — UI and product spec

Each item has: the problem, the change, where to make it, and how to tell it is done. Items are ordered by
value. Read `01-findings.md` for the evidence. Screens referenced are in `screenshots/`.

Conventions that apply to every item:

- Scope new page CSS under the page root class (see README working rules).
- Keep both themes working; colours come from the tokens at the top of `client/src/styles.css`.
- Keep the wave-9 accessibility behaviour: busy buttons use `aria-disabled`, focus moves deliberately,
  motion respects `prefers-reduced-motion`.
- No new client dependencies are needed for anything in this file.

---

## U1. Core set per lesson, extra practice for the rest (highest value)

**Problem.** Finishing a lesson takes a median of 13 exercises and finishing course 1 takes 372 (F2).

**Change.** Every exercise gets a `tier`: `core`, `extra` or `challenge`.

- `core`: the 4–6 exercises that define "lesson done".
- `challenge`: difficulty-3 exercises. Optional, clearly marked, bonus XP as today.
- `extra`: everything else. Still solvable in the lesson, and the pool that reviews, practice and study
  modes draw from.
- The whole `practice-lab` module of every course is `extra` and is presented as optional drills.

Lesson, module, course and track completion count **core only**. Extra and challenge solves still earn XP,
feed skills and reviews, and are shown as a secondary number.

**How tiers are assigned** (no re-authoring of 1,156 lessons):

1. An exercise may carry an explicit `tier` in its spec (add an optional `tier?: 'core' | 'extra' | 'challenge'`
   to `ExerciseBase` in `shared/types.ts`; the helpers in `content/src/_lib.mjs` already pass unknown
   meta through `...meta`/`...rest`, verify for each helper).
2. Otherwise `tools/generate.mjs` assigns it, so the tier is in the build JSON and identical for server,
   validator and tests. Default rule for a lesson outside `practice-lab`, in lesson order:
   - difficulty 3 → `challenge`;
   - pick as `core`: the first quiz, the first output exercise, the first difficulty-1 code exercise, the
     first two difficulty-2 code exercises; if fewer than 4 were picked, fill with the earliest remaining
     difficulty ≤ 2 exercises of any type up to 4;
   - never pick an exercise that has `reviewOf` (those are designated review alternates);
   - everything else → `extra`.
   - Lessons with no code exercises (interview/architecture written lessons, read-* labs): first 5
     exercises with difficulty ≤ 2, preferring distinct types.
3. Every lesson in `practice-lab` → all `extra`.

A simulation of this rule over courses 1–16 gives about 780 core exercises instead of 5,005 (about 3–4 per
lesson because many lessons lack one of the picked kinds; tune the rule to land at 4–6). Print the per-course
core counts from `tools/stats.mjs` and review the first three courses by hand before accepting the rule.

**Where.**

- `shared/types.ts`: `tier` on `ExerciseBase`; `coreTotal`/`coreSolved` next to `total`/`solved` on course
  and lesson summaries (`CourseSummary`, `CourseDetail` in `client/src/api.ts` mirror these).
- `tools/generate.mjs`: assign default tiers. `tools/validate.mjs`: every non-lab lesson has 3–7 core
  exercises, and a core exercise never has `reviewOf`.
- `server/index.ts` `/api/courses`, `/api/courses/:id`, `/api/lessons/...`: return core counts; `toPublic`
  keeps `tier` (it spreads `...rest`, so it should pass through; verify).
- `server/insights.ts`: `courseProgress`, achievements `module-*` and `course-*` use core counts. The
  skill check (`mode=check`) should prefer core probes. `mode=unsolved` practice should prefer extras from
  lessons whose core is done, so practice does not spoil upcoming lessons.
- `server/learning.ts` `reviewCandidate`: add a score bonus for `extra` candidates so reviews use the
  extra pool and leave core exercises for first contact.
- Client:
  - `LessonPage.tsx`: the exercise rail (see U3) shows core steps first, then a collapsed "Extra practice
    (n)" group and a "Challenge" group. `complete` = all core solved. The Next button after the last core
    exercise says "Next lesson →" with a secondary "Keep practising (n extra)".
  - `CoursePage.tsx`: lesson rows show `coreSolved/coreTotal` and a small "+n extra" in muted text. The
    Practice Lab module gets an "Optional drills" label and is collapsed by default.
  - `Dashboard.tsx`, `StatsPage.tsx`: progress bars use core; stats shows "core" and "all exercises" lines.
  - Topbar: replace `✅ solved/total` with today's goal ring (U2) or drop it.

**Done when.** A new learner can finish lesson 1 by solving 4–6 exercises and sees the lesson dot turn
green and the course bar move visibly; `npm test` covers the tier rule (add cases to
`tests/content-schema.test.mjs`: every non-lab lesson has 3–7 core) and core-based course completion (add
to `tests/learning.test.mjs`); existing progress in a seeded DB still displays correctly.

---

## U2. "Today" home and a guided session

**Problem.** The home page is a catalog; nothing tells the learner what to do (F1).

**Change.** Split the dashboard into two routes.

- `/` **Today**. Above the fold, in this order:
  1. Greeting line with streak and a daily-goal ring (XP today / goal). Default the goal to 50 XP for a
     new database instead of Off.
  2. One primary button: **Continue: <lesson title>** (or "Start: <first lesson>" for a new learner), with
     the course name and a "≈ n min, k exercises left" estimate (estimate = 2 min per core quiz/output/
     interactive, 5 min per core code exercise; state it as an estimate).
  3. **Today's plan**, three rows with checkmarks as they complete: "Warm up: n reviews due" (links to
     `/practice?mode=daily&start=1`; hidden when none), "Learn: <next lesson>", "Stretch: one challenge
     from a finished lesson" (optional row).
  4. A small "This week" strip: seven day dots (active or not), XP per day.
  5. Secondary cards: weakest skill with a "Practise this" link; bookmarks (only when there are any); last
     note edited (only when there is one).
- `/courses` **Path**. The current curriculum section moves here (see U5).

Add `GET /api/today` in `server/index.ts` (composed from `learningOverview()`, `stats()`, `activityDays()`
and the next unfinished core lesson after the resume point) so the page needs one request. Shape:

```ts
interface Today {
  streak: number; bestStreak: number; todayXp: number; dailyGoal: number;
  next: (LessonLocation & { coreLeft: number; minutes: number }) | null;   // null = curriculum finished
  isNewLearner: boolean;
  reviewsDue: number;
  stretch: { title: string; url: string } | null;
  week: { date: string; xp: number; active: boolean }[];                    // last 7 local days
  weakest: { id: string; title: string } | null;
}
```

"Next lesson" rule: the resume lesson if its core is unfinished; otherwise the first lesson after it in
course order whose core is unfinished and that is not marked known (U6); otherwise the first such lesson
in the learner's chosen path (U6), falling back to course order.

**Where.** New `client/src/pages/TodayPage.tsx` (+ `today.css` scoped under `.today-page`); move the
catalog JSX from `Dashboard.tsx` to a `CoursesPage` at `/courses` (keep `?track=` and `?q=` behaviour);
routes in `client/src/main.tsx`; nav in `client/src/App.tsx` (see U7). `inCourse` in `App.tsx` must now
mark `/courses` active for `/course/*` and `/lesson/*`.

**Done when.** A learner with history lands on Today and reaches an exercise in one click; a new learner
sees a start button and (after U6) the onboarding; the plan rows tick as work is done (refetch on window
focus, as `Layout` already does for stats).

---

## U3. Lesson workspace

**Problem.** Numbered tabs carry no information; feedback pushes the editor off screen; nested scrolling
(F2, F3; `p-code-fail.png`).

**Change.**

1. **Exercise rail** replaces the number tabs (`.exercise-tabs` in `LessonPage.tsx`). Each step is a pill
   with the method icon (from `METHODS` in `shared/tracks.ts`), a state (new / attempted / solved), and a
   tooltip with the real title. Groups: Core, Challenge, Extra practice (collapsed, "n more"). Keep the
   roving-tabindex keyboard behaviour that exists today. Show a compact text "Step 3 of 5 · Write code".
2. **Workspace for code exercises** inside `ExercisePanel.tsx`: prompt on top (collapsible once read),
   editor in the middle, and a **results dock** directly under the editor with two tabs, "Tests" and
   "Console". Run fills Console, Submit fills Tests. The dock has a fixed max height (about 40% of the
   panel) with its own scroll, so editor and results are visible together at 1280×800. The action bar
   (Run, Submit, Hint, Reveal, Reset, Next) is `position: sticky; bottom: 0` within the panel.
3. **One scroll container.** On desktop make the page itself not scroll on lesson pages: two columns, each
   `height: calc(100vh - var(--topbar-h))` with their own `overflow-y: auto` (today only the right column
   does this, which gives a double scrollbar). Under 1000 px keep the existing Lesson/Exercises switcher.
4. **Resizable split.** A drag handle between lesson text and workspace; persist the ratio in
   `localStorage` (wrap in try/catch as `drafts.ts` does). Default 42/58.
5. **Focus mode** toggle (hides the lesson column and the topbar nav; `F` key when focus is not in an
   input) for longer code exercises.
6. **Keyboard:** `Ctrl+Enter` submit (exists), `Ctrl+Shift+Enter` run, `Alt+→` / `Alt+←` next/previous
   step, `1`–`9` pick a quiz option when focus is in the quiz, `?` opens a shortcuts popover. List the
   shortcuts in that popover and in the README.
7. **Lesson not found** gets the same treatment as `CoursePage`'s not-found block (detect the `404` in
   `LessonPage.tsx` the way `CoursePage.tsx` does) instead of a retry button.

**Where.** `client/src/pages/LessonPage.tsx`, `client/src/pages/lesson.css`, `client/src/components/
ExercisePanel.tsx`, `exercise.css`, and the `.lesson-layout`/`.lesson-right` rules in `styles.css` (lines
~148–151 and the ≤1000 px override near line 399). `PracticePage.tsx` reuses `ExercisePanel`, so check a
practice session after the change.

**Done when.** After a failing code submission at 1280×800 the editor and the first failing test are both
visible without scrolling; there is exactly one vertical scrollbar per column; all existing keyboard paths
still work; phone layout shows no horizontal overflow at 390 px.

---

## U4. Feedback and wins

**Problem.** Pass and fail states are verbose and flat (F3).

**Change.**

1. **Compact failing tests.** One row per check: `✗ doubleThenAddTen(5)` · expected `20` · got
   `undefined`, in a three-column grid that wraps on narrow widths. Multi-line or long values (> 60 chars
   or containing a newline) fall back to the current stacked Expected/Actual blocks, shown as a line diff
   when both are multi-line strings. Rows are expandable to show the message and input. Passing checks
   collapse to a single "n passed" line.
2. **Pass state.** A short banner: "✓ Passed · +10 XP" with the XP counting up into the topbar bar;
   "Why this works" expanded directly under it; then the Next button as the only primary action. Hide
   "Draft saved…" after a pass. Submit becomes a ghost "Run again". Reference solution stays in a
   `<details>`, with a "Compare with yours" side-by-side for code (two read-only panes; no diff library
   needed).
3. **Moments.** Small, dismissible, reduced-motion-safe toasts driven by the grade response:
   - level up (compare `stats.level` before and after the refresh in `ExercisePanel.submit`),
   - daily goal reached (`todayXp` crosses `dailyGoal`),
   - streak extended for the first time today,
   - lesson core complete: an inline summary card in place of the completion banner, with XP earned in the
     lesson, independent versus assisted count, and Next lesson,
   - module and course complete: a full-width card on the course page with what was covered and what the
     path suggests next,
   - badge earned (diff `/api/achievements` earned ids, or have the grade response include
     `newAchievements: string[]`, which is cleaner: compute earned ids before and after in
     `completeSubmission`).
   Add `newAchievements`, `leveledUp`, `goalReached` to `GradeResult` in `shared/types.ts`.
4. **Hints.** Show hint count as steps ("Hint 1 of 3"); a first hint costs mastery as today, and say so
   once per session rather than on every exercise.
5. **Miss-reason picker** stays, but collapse it behind "Tag why (optional)" so the failure panel is
   shorter.

**Where.** `Feedback`, `CheckItem` and the actions block in `ExercisePanel.tsx`; a new small
`client/src/components/Toasts.tsx` mounted in `Layout` (`App.tsx`) with a context like `useStats`;
`server/learning.ts` `completeSubmission` for the extra result fields.

**Done when.** The two reference screenshots (`p-quiz-pass`, `p-code-fail`) retaken show: explanation
visible without scrolling after a pass; three failing checks fit in the dock; a level-up toast appears in
a seeded test (5 XP → 50 XP crosses level 2 because level = floor(sqrt(xp / 50)) + 1).

---

## U5. Path page (replaces the catalog wall)

**Problem.** 69 cards with 61-word median descriptions in 11 sections (F1; `d-dash-full.png`).

**Change.**

1. **Core path as a roadmap** at the top of `/courses`: the 16 core courses as connected nodes in the
   phases from `report/02-learning-path.md` (JS core 1–5, TypeScript 6–7, backend 8–11 and frontend 12–14
   as two parallel lanes, capstone 15–16). Each node: number, title, progress ring, state (done / in
   progress / next / later). Clicking opens the course.
2. **Other tracks as shelves**: one row per track with title, one-line help, course count, progress, and
   a "best after: course N" hint. Expand to see cards. Order the shelves by the learner's goal (U6).
3. **Course cards**: clamp the description to two lines (CSS `-webkit-line-clamp`, full text on the
   course page), show `coreSolved/coreTotal`, estimated hours (core minutes / 60), and the method icons
   only on hover or drop them.
4. Add optional course metadata to specs and builds: `summary` (≤ 20 words, used on cards),
   `prerequisites: string[]` (course ids), `outcomes: string[]` (3–5 "you will be able to" lines, shown
   on the course page). See `03` §C4 for the content side. Until authored, fall back to the first sentence
   of `description`.

**Where.** New `CoursesPage.tsx` (from `Dashboard.tsx`), `browse.css`; `Course` in `shared/types.ts`;
`/api/courses` in `server/index.ts`. Encode the roadmap layout as data in `shared/tracks.ts`
(`CORE_PHASES: { title, lanes: string[][] }[]`) so it is not hardcoded in JSX.

**Done when.** `/courses` fits the core roadmap in one 1280×800 screen; the full page is under ~2,500 px
with shelves collapsed; phone width stacks the lanes without overflow.

---

## U6. Onboarding, goals, and testing out

**Problem.** An experienced learner is treated like a beginner (F7).

**Change.**

1. **First-run setup** (shown on Today when there is no progress and no saved profile; skippable; also
   reachable from a settings link): three questions.
   - Goal: "Ship CRUD features better", "Prepare for interviews", "Read and debug code faster",
     "Learn from the ground up".
   - Experience: "New to JS", "Write JS/TS at work", "Senior, filling gaps".
   - Time per day: 10 / 20 / 40 minutes → daily goal 20 / 50 / 100 XP.
   Store as `learning_state` key `profile` (the table and JSON pattern exist in `server/db.ts`); add
   `GET/POST /api/profile`.
2. **Goal paths.** In `shared/tracks.ts` add `PATHS`: an ordered list of course ids per goal, for example
   "Ship CRUD features" → fullstack-crud prerequisites as needed, crud-updates, crud-lists,
   crud-relations, forms-ux, data-access, testing-quality, read-js, read-react, read-node; "Interviews" →
   interview-coding, interview-concepts, system-design-crud, design-leveling … design-mock-loops;
   "Read and debug" → read-js, read-ts, read-react, read-node, debugging-craft, code-reading. Have the
   user confirm the lists; they are product decisions. Today's "next lesson" and the shelf order follow
   the chosen path.
3. **Test out.** Make the skill check able to mark lessons known:
   - New table `lesson_status (lesson_key TEXT PRIMARY KEY, status TEXT, set_at TEXT)` with status
     `known`.
   - When a check-mode probe is passed without hints or reveal, mark that lesson `known`. The check
     summary gets a button "Mark the n passed lessons as known" rather than doing it silently, plus
     per-lesson undo on the course page.
   - A known lesson counts as complete for path progress and "next lesson", shown with a distinct
     outline dot and the label "Tested out". Its exercises stay unsolved (no XP), so the learner can
     still do them.
   - For "Write JS/TS at work" and "Senior" profiles, Today offers "Test out of <course>" for each
     course before starting it.
   - A course-level check currently samples one probe per lesson; one probe is thin evidence. Use two
     probes per lesson when marking known (the lesson needs both), still capped at 25 lessons per run and
     continuing in a second run for longer courses.

**Where.** `server/db.ts` (table, profile helpers), `server/insights.ts` `practiceSet` check mode,
`server/index.ts` (`/api/profile`, `/api/lesson-status`), `PracticePage.tsx` check summary,
`CoursePage.tsx` dots, new `client/src/components/Onboarding.tsx`.

**Done when.** A scratch-server run as "Senior, read and debug" produces a Today page whose next lesson is
in read-js; testing out of js-fundamentals lesson 1 turns its dot to "Tested out" and moves "next" on;
tests cover known-lesson progress and undo.

---

## U7. Navigation and information architecture

**Problem.** Seven destinations for two jobs (F1).

**Change.** Five nav items: **Today** (`/`), **Path** (`/courses`), **Practice** (`/practice`),
**Progress** (`/progress`), **Playground**.

- **Practice** absorbs Study modes: the builder's "Type" control becomes the row of method cards from
  `StudyPage.tsx` (compact chips with counts). Keep `/study` as a redirect to `/practice`.
- **Progress** merges My learning and Stats into one page with tabs: Overview (level, streak, heatmap,
  this week), Skills (weak skills, skill progress), Reviews (queue, upcoming), Achievements, Library
  (bookmarks, notes, project evidence). Keep `/learning`, `/stats`, `/notes` as redirects to the right
  tab (`/progress?tab=skills`, …) so old links and bookmarks work.
- **Global search**: move the search box into the topbar as a button that opens a command palette
  (`Ctrl+K` or `/`): lessons and exercises from `/api/search`, plus static commands (go to Today, start
  daily review, toggle theme). The existing debounce and "results keyed to their term" logic in
  `Dashboard.tsx` moves with it.
- Bottom tab bar on phones shows the same five items.
- **Icons**: replace emoji in nav, method badges and achievements with inline SVG icons (a small
  hand-written set in `client/src/icons.tsx`, 24 px stroke icons, `currentColor`). Emoji stay acceptable
  inside lesson prose.

**Where.** `App.tsx` (`NAV`), `main.tsx` routes, `StatsPage.tsx`, `LearningPage.tsx`, `NotesPage.tsx`,
`StudyPage.tsx`, `shared/tracks.ts` (`METHODS[].icon` becomes an icon key).

**Done when.** Every old URL still lands somewhere sensible; nav active state is right on all routes at
both widths; no emoji remain in chrome.

---

## U8. Practice and review quality-of-life

1. **Flashcards as a deck.** Schedule flashcards per card rather than through lesson-level reviews: new
   table `card_state (exercise_id PRIMARY KEY, due_at, interval_days, ease, lapses)`, SM-2-style update on
   the existing ratings, a "Cards due (n)" entry on Today and in Practice. Flashcards stop counting toward
   lesson completion (they are `extra` under U1 already) and give XP only on first recall.
2. **Session summary** already exists; add "time spent" (client-side timer per session) and the three
   slowest/missed items with links.
3. **Timed mode** for the interview track (optional toggle in the builder: a visible countdown per
   exercise, no enforcement).
4. **Review queue sizes.** With a real learner the queue can grow without bound (one review per lesson
   and per concept touched). Cap what Today shows at 10, oldest first, and add "snooze all for a day".
5. **Weak-skill drill** from Today (one click into `mode=any&skill=…`), which exists on My learning only.

---

## U9. Data safety and settings

1. **Automatic backup.** On server start, if `progress.db` exists and the newest file in
   `data/backups/` is older than 24 h, back the database up to `data/backups/progress-YYYY-MM-DD.db`; keep the newest
   14. Node 22.16 on this machine exports `backup` from `node:sqlite` (checked: `typeof` is `function`);
   use `await backup(db, path)`. It is an experimental API, so fall back to
   `PRAGMA wal_checkpoint(TRUNCATE)` plus `fs.copyFileSync` if the call throws.
2. **Export / import.** `GET /api/export` returns one JSON document with every table; `POST /api/import`
   replaces the data after validating the shape (require a confirm flag; back up first). Buttons on a new
   Settings section of Progress.
3. **Settings**: daily goal, theme, editor font size, reduced motion override, profile (U6), "reset
   onboarding".

---

## U10. Smaller fixes

- Stats empty state: show one "Solve your first exercise" card instead of two screens of 0% bars.
- My learning: move the project-evidence form behind an "Add evidence" button (it is the largest thing
  on the page for a new learner; `d-learning.png`).
- Unknown `?exercise=` id: show a one-line notice ("That exercise was not found; showing the first open
  one") instead of silently switching.
- Rename the course title "Reading Unfamiliar Code" (id `code-reading`, order 53) to make the difference
  from the "Code reading & bug hunts" track obvious, for example "Timed code reading for interviews". Do
  not change the id (progress rows are keyed by exercise id).
- Server: memoize `located()` and the per-course exercise lists by the `getCourses()` array identity (the
  pattern `server/learning.ts` `build()` already uses).
- Playground: persist the last snippet per language; add a "Send to playground" button on code
  exercises' reference solutions.
- Wide screens: check 1600–1920 px; cap the lesson text column at about 75 characters per line.

## Explicitly not recommended

- More exercise formats. Ten is plenty.
- A service worker / offline mode. The grader needs the local server anyway.
- Leaderboards or social features. Single-user app.
- A framework or design-system dependency. The CSS token setup is small and works.
