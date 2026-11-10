# 01 — Findings

How this was reviewed: read the client, server, shared types, tools and handoff docs; ran the content audit
script over `content/build/*.json`; ran typecheck and the test suite; ran the built app on a scratch server
and captured desktop and phone screenshots, including a passing quiz and a failing code submission.
Not done: a line-by-line read of lesson prose across all 69 courses (a sample of five lessons was read),
and no hands-on test of every exercise format.

## What is good (keep it)

- **Grading is trustworthy.** Learner code runs in a child Node process with an 8 s timeout; the validator
  runs every reference solution and requires every starter to fail.
- **Mastery is honest.** Hints and reveals mark a solve as assisted; reviews use a *different* exercise;
  output exercises count a shown expected value as assistance.
- **Ten formats** (code, quiz, output, flashcard, Parsons, fill, spot, match, steps, written) with one panel.
- **Trace visualizations** (`content/src/_viz.mjs`, `client/src/components/Viz.tsx`) built from real runs.
- **Accessibility and mobile basics** are in place: focus management, skip link, ARIA, bottom tab bar, a
  Lesson/Exercises switcher under 1000 px, both themes.
- **Lesson prose is competent**: explanation, worked example, common mistakes (median 349 words).
- Skill check, lesson notes, bookmarks, daily goal, miss-reason tagging and weak-skill ranking all exist.

## The numbers

From `node fable52docs/content-audit.cjs` (includes the uncommitted wave-11 builds):

| Measure | Value |
|---|---|
| Courses / lessons / exercises | 69 / 1,156 / 14,948 |
| Exercises per non-lab lesson (p10 / median / p90 / max) | 8 / 13 / 20 / 31 |
| Practice Lab lessons / exercises | 390 / 4,629 (31% of everything) |
| Core path (courses 1–16) exercises | 5,005, of which 1,684 are Practice Lab |
| First course (js-fundamentals) | 25 lessons, 372 exercises |
| Lesson text length (p10 / median / p90 words) | 251 / 349 / 548 |
| Difficulty 1 / 2 / 3 | 5,502 / 8,644 / 802 (5% challenges) |
| Code exercises | 5,948 (JS 5,416, TS 532) |
| Reference solution length (median / p90 / max lines) | 9 / 24 / 135 |
| Code starters that are an empty stub | 84% |
| Code exercises with JSX in the solution | 8 |
| Quizzes where the correct option is strictly the longest | 1,121 of 1,603 (70%) |
| Exercises titled "Recall", "Quick check" or "Predict the output" | 1,363 + 1,355 + 514 = 3,232 |
| Lessons containing a visualization | 35 of 1,156 |
| Course description length (median / max words) | 61 / 167 |
| Total XP available | 237,265 |
| Real `data/progress.db` | 0 submissions, 0 solved, no `notes` table (not opened since before wave 12) |

Courses where 90–100% of quizzes have the longest-answer tell: security-auth, sql-advanced, project-blog,
project-expenses, interview-coding (all 100%), react-ts, functional-patterns, react-fundamentals,
express-api, fullstack-crud, system-design-crud, project-task-api, regex-text, api-design, react-patterns.
(Wave 10 fixed this for the architecture track only; the guide says "no more than about a third" but the
validator does not check it.)

## Findings

### F1. There is no guided path; the home page is a catalog

`screenshots/d-dash.png`, `d-dash-full.png`. The dashboard opens with a search box, a resume card and an
empty bookmarks card, then eleven track sections holding 69 course cards with long descriptions. The full
page is over 6,000 px tall. Nothing says "do this next" beyond a Resume button, nothing shows today's plan,
and due reviews are a text link. The learning path that explains the order (`report/02-learning-path.md`,
with a dependency graph) is not in the app at all. Six top-level nav items (Courses, My learning, Practice,
Study modes, Stats, Playground) plus a hidden Notes page split one job (decide what to do, see how I am
doing) across four screens.

### F2. Lessons are too big to finish

`screenshots/d-course.png`, `d-lesson.png`. A lesson is one page of text plus a row of numbered tabs
(median 13, up to 31). Course progress counts every exercise, so the first lesson needs 9 solves, the first
course 372, and each course ends with a ~105-exercise Practice Lab that also counts. boot.dev's unit is one
concept, one task, Next. Here the unit of completion is so large that the progress bars barely move, which
is the opposite of what keeps a learner going. The numbered tabs carry no information (type, difficulty,
core versus drill), and 3,232 exercises have titles that say nothing ("Quick check").

### F3. The exercise loop works but does not feel good

`screenshots/p-quiz-pass.png`, `p-code-fail.png`.

- After a pass the explanation ("Why this works") is below the fold of a nested scroll area; "Draft saved in
  this browser…" still shows; Submit is still there next to Next and View solution.
- After a code failure the feedback fills the column with stacked Input / Expected / Actual blocks per test,
  and the editor scrolls out of view. Fixing the code means scrolling up, re-submitting, scrolling down.
- The right column is its own scroll container inside the page, so there are two scrollbars.
- A pass is a green box with "+5 XP". No level-up, lesson-complete, streak or goal moment anywhere.
- The topbar shows `✅ 1/14948`, a number that can only discourage.

### F4. Everything is a single pure function

All 5,948 code exercises are one file exporting functions, graded by assertions. React courses practice
immutable updates and a hand-built simulator; only 8 solutions contain JSX. Express handlers run against a
fake `req`/`res` recorder. The four "guided project" courses are sequences of the same small functions
(median solution 9 lines). Nothing is ever run in a browser, served over HTTP, or assembled into an app the
learner can open. For a working developer this is the weakest part of the curriculum: it drills pieces well
and never practices integration, tooling, or reading a real codebase.

### F5. TypeScript is not type-checked

`server/grade-core.mjs` transforms TS with `esbuild.transform`, which strips types without checking them.
In the 532 TS exercises (ts-basics 168, ts-apps 192, react-ts 139, others 33), a solution with wrong or
missing types passes as long as it behaves correctly at run time. There are no "make this compile" or
"this must not compile" exercises, which are the natural way to teach types.

### F6. Quiz and title quality issues at scale

See the numbers above: 70% of quizzes can be answered by picking the longest option, and a fifth of all
exercises share three generic titles, which makes the exercise tabs, search results, review queue and
practice strip uninformative.

### F7. Nothing meets an experienced learner where they are

The user is upskilling. The only placement tool is the per-course Skill check, whose result is advice
("start with lesson X"); it does not mark anything as known, so progress bars still demand let/const.
There is no onboarding, no goal ("ship CRUD features faster", "interview in 6 weeks", "read code better"),
and no recommended route through the eleven tracks for each goal.

### F8. Smaller UI issues observed

- A missing lesson shows a bare red line with a "Try again" button (`/lesson/read-js/tracing/accumulators`);
  courses got a proper not-found page in wave 9, lessons did not.
- Emoji are used as icons for nav, methods and badges; they render inconsistently across platforms and look
  low-fidelity (`d-stats.png`, `d-study.png`).
- Search exists only on the dashboard.
- Daily goal defaults to Off and lives at the bottom of the resume card.
- Stats for a new learner is two screens of zero-value bars before the badges.
- My learning puts a large project-evidence form above skill progress.
- Flashcards (1,387) are self-rated, worth XP, and counted as course exercises; they are scheduled by the
  lesson-level review system rather than per card.
- Progress has no backup or export.
- Several endpoints rebuild whole-curriculum arrays per request (`located()`, `allProgress()` maps,
  `/api/learning` returns all 537 skills). Fine for one user today; worth caching when touching them.

### F9. Repo state

- Typecheck is clean. Tests: 80 pass, 1 fails (wave-11 WIP, empty expected output in
  `async-js/foundations/the-event-loop/output-combined-tiers`).
- The wave-11 plan aims at ~28,400 exercises and 120+ courses. Given F1–F4 this review recommends stopping it.
- The course id `code-reading` (order 53, "Reading Unfamiliar Code", interview track) collides in name with
  the newer track id `code-reading`. Harmless in code, confusing in URLs and filters.
