# BootForge ⚒

A personal boot.dev-style learning platform optimized for **CRUD webapp development** with JavaScript, TypeScript, Node, and React. Over 12,000 machine-verified exercises in ten formats with explanations, worked examples, hints, XP, levels, and streaks — all local, no accounts, no network.

## Quick start

```powershell
npm install
npm run build:content   # compile course specs → content/build/*.json
npm run dev             # server :8020 + client :5192
```

Open http://localhost:5192.

## The guided path (start here)

- **Today** (`/`) has one Continue button: the next lesson on your path, with how many exercises are left and
  roughly how long they take. Under it: lessons finished today, reviews due (at most 10), and one optional
  stretch challenge. First run asks three setup questions (goal, experience, time per day); skip them or
  change them later in Progress → Settings.
- **Core sets.** Every lesson has 3–5 **core** exercises that define "lesson done" (a quiz, a
  predict-or-spot item, then code that builds to the lesson's main skill). Everything else is **extra
  practice** or a **challenge**: optional, still worth XP, and the pool that reviews and drills draw from.
  Course and track progress count core only (about 3,500 core exercises of 15,000, roughly 240 hours). The
  Practice Lab of each course and the "Systems view" lessons are optional. The rule lives in
  `server/tiers-core.mjs`; a spec can override it with `tier: 'core'`.
- **Path** (`/courses`) shows the 16 core courses as a roadmap and the other tracks as shelves, ordered by
  your goal.
- **Test out.** The skill check on a course asks two questions per lesson (a quick one and the lesson's last
  core code exercise), 12 lessons per run. Lessons where you pass both can be marked known: the path skips
  them and shows "Tested out". They earn no XP and do not count toward badges.
- **Lesson workspace.** An exercise rail grouped into Core, Challenge and Extra practice; for code, a results
  dock under the editor (Tests, Console, and Preview for React components); compact failing-test rows; a
  lesson-complete card. Keys: Ctrl+Enter submit, Ctrl+Shift+Enter run, Alt+←/→ previous/next step, F focus
  mode, ? shortcuts. A wrong predict-the-output guess no longer shows the answer; Reveal does, and costs the XP.
- **Real code, really checked.** TypeScript answers are type-checked under `strict` (and some exercises are
  graded by the compiler alone). React exercises render real components in jsdom and are tested with Testing
  Library, with a live preview. Express exercises answer real HTTP requests on loopback.
- **Projects** (`/projects`). Build a task-tracker REST API in your own editor, ten steps, checked by a CLI:

  ```powershell
  npm run bf -- init task-api      # copies the starter to workspace/task-api
  npm run bf -- check              # runs the current step's checks and reports to the app
  npm run bf -- next               # prints the next step
  ```

- **Progress** (`/progress`) merges stats, skills, reviews, achievements, bookmarks, notes and settings.
  Settings has backup (also automatic, daily, into `data/backups/`), export and import.
- **Search** is Ctrl+K (or `/`) from anywhere.
- **Go deeper.** Every core lesson has an optional in-depth explanation behind a button under the lesson text: the
  mechanism underneath, edge cases, production practice and misconceptions. The notes live in
  `content/deep/<course>.json` (checked by `node tools/deep.mjs --check`). Case Library deep dives open after you
  submit your mock answer.
- **Bug hunts stay honest.** A code map or trace showing the correct version of a lesson's bug-hunt file stays folded
  until those hunts are solved ("Show it anyway" is available).
- **Archive** (`/archive`, linked at the bottom of the Path page) holds courses cut or merged in a curriculum review.
  They still open and keep your progress; Today, the path and practice drills skip them. The list lives in
  `content/archive.json` (delete an entry to restore a course).
- **Network.** The server runs learner code, so keep it off untrusted networks: `HOST=127.0.0.1 npm run dev`
  binds it to this machine only. Unset, it listens on all interfaces (needed for phone access over Wi-Fi).

## How it works

- **Client**: Vite + React + TS, CodeMirror editor (lazy-loaded), dark/light theme toggle (saved in the browser).
- **Server**: Express + `node:sqlite` (no native builds). Progress/XP/streaks in `data/progress.db`.
- **Grader**: your code runs in a separate `node` process with an 8s timeout (20s for React components). TypeScript is type-checked by the compiler in a worker thread, then transpiled with esbuild. Tests use `node:assert/strict`, Testing Library for components, and real loopback HTTP for Express apps.
- **Content**: courses are authored as parameterized specs in `content/src/*.course.mjs` and compiled to JSON. Ten exercise types, so each skill can be practiced several ways:
  - `code`: write or fix code, graded by tests against your module's exports
  - `quiz`: multiple choice (options are shown in a shuffled order)
  - `output`: predict exactly what a snippet prints
  - `written`: submit a PR review, incident investigation, or project reflection against a self-assessment rubric
  - `flashcard`: recall the answer, flip, and rate yourself (self-rated, so it counts as assisted practice)
  - `parsons`: arrange scrambled lines into a working program, leaving out distractor lines
  - `fill`: fill in the blanks in code or prose
  - `spot`: click the line that causes a described bug
  - `match`: match terms, symptoms, or tools to what they mean
  - `steps`: a worked example revealed step by step, where you predict each next step at a checkpoint

  The six newer formats are graded by `server/interactive-core.mjs`, which the server, the validator, and the tests share.

## Learning workflow

- Search lesson explanations and exercise prompts from the dashboard; exercise results open the exact task.
- Lessons save your current exercise automatically. Resume from the dashboard, bookmark lessons, or use previous/next lesson links across course boundaries.
- Code, quiz, output, and written drafts are saved in this browser. Submitted answers, timestamps, test feedback, and assistance use are stored in `data/progress.db`; submission history lets you restore an earlier answer.
- **My learning** separates independently solved tasks, assisted completions, and self-reported project evidence. Existing completions remain labeled as earlier progress because the old version did not track assistance. Hints, revealed solutions, and expected-answer feedback on failed output predictions count as assistance. Written rubric responses are explicitly self-assessed.
- A failed or assisted attempt schedules a different task for the following day (see the spaced-review notes below). Independent work is reviewed after seven days, with successful independent reviews spaced further apart (up to 30 days). Both due and upcoming reviews are visible; due reviews can be deferred until tomorrow. The original exercise cannot clear its alternate review.
- Project demonstrations require an artifact URL or local path plus an explanation of what you built and verified. They are self-reported, do not award exercise XP, and do not claim automated verification.
- **Engineering Practice**, course 16, adds debugging tickets, test-writing against faulty implementations, real SQLite migration/recovery tasks, written PR reviews, incident investigations, and project checkpoints. Each has an alternate scenario for review.

- **Sections and study modes.** The dashboard groups courses into tracks (Core path, CRUD feature craft, Code reading & bug hunts, Electives, Frontend craft, Backend depth, Tools & delivery, Guided projects, System design, Architecture interviews, Interview & career prep), with filter chips and per-section progress. Each course card and lesson row shows which formats it uses. **Study modes** (`/study`) lets you pick one method, such as flashcards or spot the bug, and drill it across the curriculum or within one course.
- **Code visualizations.** Lessons and exercise explanations can embed three interactive views, all generated at build time by `content/src/_viz.mjs` and rendered by `client/src/components/Viz.tsx`:
  - **Step through:** the snippet is actually run with probes, and you step line by line through its variables, call stack, pending timers (on a simulated clock), console output and, for React, the rendered markup and a render/effect log. React snippets run on a small React-like simulator (hooks, keys, `memo`, batching, effects after commit), which the page labels.
  - **Code map:** numbered, colour-coded regions over a long file, with a clickable legend.
  - **The fix:** a line diff of a buggy snippet and its fix, shown after every bug-hunt exercise.
- **Practice Labs.** Every course ends with a Practice Lab module that reviews the whole course through flashcards, Parsons problems, fill-in-the-blank, spot the bug, matching, and worked examples. (The code-reading courses end with a bug-hunt lab on one longer file instead, since those formats are already the core of every lesson.)
- **Practice** (`/practice`) builds a random drill of 5–25 exercises: new material, due reviews, solved work to refresh, or anything. You can filter by course, difficulty, and type. You solve them inline with the same grader, so XP, assistance tracking, and review scheduling work exactly as they do in lessons.
- **Skill check** (the "Skill check" button on every course page, or `/practice?mode=check&course=<id>`) asks one quick, auto-graded question per lesson. The summary lists the lessons you already know and links the first one to study, so working engineers can skip what they know.
- **Lesson notes.** Every lesson has a private, autosaved **My notes** box under the explanation. `/notes` lists all notes grouped by course, with a filter and **Export as Markdown**.
- **Daily goal.** The dashboard shows today's XP against an optional daily goal (off, 20, 50, 100 or 200 XP).
- **Reviews are spaced per lesson and per concept.** Exercises carry module skills plus shared **concept skills** (such as `immutability`, `async-control-flow`, `crud-validation`; see `content/CONTENT_GUIDE.md`).
  - A failed or assisted attempt schedules a review of its lesson, using a different exercise, plus one review per concept skill. Concept reviews can pick an exercise from the same course or an earlier one, never a later one, so the same idea gets reinforced across courses.
  - After a failure, the review uses the same exercise format. After an independent pass, it prefers a quick quiz or output-prediction probe.
  - Intervals of a week or more get a ±1 day spread.
  - Every difficulty-3 challenge has a designated alternate exercise (`reviewOf`), and the validator enforces this.
- **Daily review** (`/practice?mode=daily`): up to 10 due reviews, most overdue first, plus a few solved exercises you haven't touched in 14 days. Clearing a due review without hints earns **+5 review XP**.
- **Why did I miss it?** After a failed attempt you can tag it: concept gap, misread prompt, syntax slip, or careless mistake. The tag rewrites the reason shown on your pending reviews and feeds into **Your shakiest skills** on My learning. That panel ranks skills by failed attempts, assisted passes and concept-gap tags, with one-click practice.
- **Stats** (`/stats`) shows a 52-week activity heatmap, totals (XP, level, current and best streak, active days), independent/assisted split, completion by difficulty, type, and course, and **achievements**. The 24 badges are computed from your progress on every request, so nothing extra is stored. Badges marked "independent solves only" ignore assisted work.

## Curriculum

| # | course | track | modules | exercises |
|---|---|---|---|---|
| 1 | JavaScript Fundamentals | Core | 4 | 274 |
| 2 | Arrays & Objects | Core | 4 | 314 |
| 3 | Functions Deep Dive | Core | 3 | 305 |
| 4 | Asynchronous JavaScript | Core | 3 | 305 |
| 5 | Errors, Modules & Defensive Code | Core | 3 | 302 |
| 6 | TypeScript Basics | Core | 3 | 301 |
| 7 | TypeScript for Applications | Core | 3 | 302 |
| 8 | Node.js Core | Core | 3 | 301 |
| 9 | HTTP & REST | Core | 3 | 302 |
| 10 | Building APIs (Express Patterns) | Core | 3 | 306 |
| 11 | SQL & Data Modeling | Core | 3 | 311 |
| 12 | React Fundamentals | Core | 3 | 309 |
| 13 | React State & Effects | Core | 3 | 307 |
| 14 | React with TypeScript | Core | 3 | 310 |
| 15 | Full-Stack CRUD Patterns | Core | 4 | 311 |
| 16 | Engineering Practice: Build, Review & Operate | Core | 2 | 167 |
| 17 | Regex & Text Processing | Electives | 6 | 245 |
| 18 | Data Structures & Algorithms | Electives | 7 | 246 |
| 19 | Testing & Code Quality | Electives | 6 | 217 |
| 20 | Web Security & Auth Fundamentals | Electives | 6 | 220 |
| 21 | Advanced SQL & Data Modeling | Electives | 7 | 269 |
| 22 | Dates, Time & Formatting | Electives | 6 | 237 |
| 23 | Iterators, Generators & Functional Patterns | Electives | 6 | 250 |
| 24 | API Design & Data Contracts | Electives | 6 | 263 |
| 25 | Performance & Caching | Electives | 6 | 253 |
| 26 | Design Patterns for Web Apps | Electives | 6 | 251 |
| 27 | Events, Queues & Real-Time Apps | Electives | 6 | 245 |
| 28 | Semantic HTML, Forms & Accessibility | Electives | 6 | 241 |
| 29 | System Design Fundamentals | System design | 7 | 267 |
| 30 | System Design Case Studies | System design | 8 | 264 |
| 31 | System Design for CRUD Apps | System design | 7 | 266 |
| 32 | CRUD System Design Case Studies | System design | 7 | 257 |
| 33 | CSS & Layout | Frontend | 6 | 171 |
| 34 | DOM & Browser APIs | Frontend | 6 | 170 |
| 35 | Forms, Validation & UX | Frontend | 6 | 182 |
| 36 | Client State & Data Fetching | Frontend | 6 | 170 |
| 37 | Advanced React Patterns | Frontend | 6 | 171 |
| 38 | Authentication Flows | Backend | 6 | 196 |
| 39 | Data Access Layers | Backend | 6 | 182 |
| 40 | Background Jobs & Queues | Backend | 6 | 187 |
| 41 | Files, Uploads & Streams | Backend | 6 | 184 |
| 42 | Third-Party API Integration | Backend | 6 | 179 |
| 43 | Git & Collaboration | Tooling | 6 | 187 |
| 44 | The Node Toolchain | Tooling | 6 | 182 |
| 45 | Deployment & Operations | Tooling | 6 | 181 |
| 46 | Debugging Craft | Tooling | 6 | 183 |
| 47 | Project: Task Tracker API | Projects | 6 | 186 |
| 48 | Project: Inventory Manager | Projects | 6 | 175 |
| 49 | Project: Blog & CMS | Projects | 6 | 176 |
| 50 | Project: Expense Tracker (React + API) | Projects | 6 | 172 |
| 51 | Coding Interview Patterns | Interview | 6 | 188 |
| 52 | Web Concepts Interview Drill | Interview | 7 | 187 |
| 53 | Reading Unfamiliar Code | Interview | 6 | 189 |
| 54 | System Design Interview Practice | System design | 6 | 190 |
| 55 | Design Interview Leveling: Mid vs Senior | Architecture interviews | 6 | 161 |
| 56 | Architecture Decisions & Boundaries | Architecture interviews | 7 | 196 |
| 57 | Distributed Data & Workflows | Architecture interviews | 7 | 201 |
| 58 | Production Architecture: Deploys, DR & Capacity | Architecture interviews | 7 | 194 |
| 59 | Security Architecture for Design Interviews | Architecture interviews | 6 | 168 |
| 60 | Architecture Review & Legacy Evolution | Architecture interviews | 6 | 180 |
| 61 | The Follow-Up Gauntlet | Architecture interviews | 6 | 176 |
| 62 | Full Mock Loops: SaaS Platform Cases | Architecture interviews | 7 | 186 |
| 63 | Partial Updates & Change History | CRUD feature craft | 5 | 105 |
| 64 | List Screens: Selection, Bulk Actions & Inline Edits | CRUD feature craft | 5 | 106 |
| 65 | Relationships, Trees & Ordering | CRUD feature craft | 4 | 64 |
| 66 | Reading JavaScript: Traces & Bug Hunts | Code reading & bug hunts | 6 | 80 |
| 67 | Reading TypeScript: Types, Lies & Typed Apps | Code reading & bug hunts | 4 | 50 |
| 68 | Reading React: Renders, Effects & Keys | Code reading & bug hunts | 4 | 47 |
| 69 | Reading Node.js: Events, Streams & Handlers | Code reading & bug hunts | 4 | 50 |

**14,670 exercises** in total across 69 courses. Courses 1–16 form the core CRUD path and 17–28 are electives and deep dives. Courses 29–32 and 54 are **System Design**, from fundamentals and classic case studies to CRUD-focused design and interview practice. Courses 33–53 add the new tracks: **Frontend craft** (CSS, the DOM, forms, client state, React patterns), **Backend depth** (auth flows, data access, background jobs, files and streams, API integrations), **Tools & delivery** (git, the Node toolchain, deployment, debugging), **Guided projects** (task tracker API, inventory manager, blog CMS, expense tracker), and **Interview & career prep** (coding patterns, concept drills, reading unfamiliar code). Courses 55–62 are the **Architecture interviews** track for mid and senior CRUD-webdev interview prep: how design rounds are leveled, architecture decisions and their defense, distributed data and workflows, production architecture, security architecture, legacy evolution, the follow-up gauntlet, and six full mock loops (billing, metering, feature flags, bulk import, audit, approvals). Courses 63–65 are the **CRUD feature craft** track for working engineers: the everyday features of a CRUD app built the way production code needs them (PATCH semantics, field masks and policies, JSON Patch, action endpoints, change history; list-screen states, saved views, selection and "select all matching", bulk actions and endpoints, inline edits, undoable deletes; parent-scoped children, delete rules, materialized-path trees, manual ordering with gapped positions and rank keys). Courses 66–69 are the **Code reading & bug hunts** track: realistic 20–100 line JavaScript, TypeScript, React and Node code to trace, map and debug, with step-through visualizations generated from real runs, symptom-checked spot-the-bug exercises, fix-the-bug code challenges, and the fix shown as a diff (accumulators and aliasing, closures and `this`, async order and races, list endpoints, validation, money and dates, sessions and permissions; types as documentation and where they lie, DTO mappers and PATCH, a validation library, a service layer, a query cache, typed state machines and API clients; renders, effects, keys and identity, data-fetching hooks, edit forms, optimistic list screens, search and URL state; emitters, streams, SQLite repositories, REST status codes and ETags, transactions and N+1, idempotency keys and soft deletes, middleware chains and job workers). Browser, git, deployment, cluster, and multi-region topics use honest plain-JS simulations, which each course description states; SQL drills run real in-memory SQLite.

Database upgrades are additive and run on startup. Back up the `data` directory while the server is stopped if you want to keep an offline copy of your learning history. Browser drafts are separate from that database.

### Content is machine-verified

`npm run validate:content` executes **every reference solution against its own tests**, confirms **every starter still fails them**, and checks every schema rule (including that `reviewOf` targets exist). Output-prediction answers are captured by actually running the snippet at build time (`expected: AUTO`). Nothing ships on vibes.

## Commands

| command | what |
|---|---|
| `npm run dev` | dev server + client |
| `npm run build:content` | compile specs → JSON (fills AUTO outputs) |
| `npm run validate:content` | schema + run all reference solutions |
| `npm run stats:content` | exercise census per course |
| `npm test` | unit tests (grader, lib, API) |
| `npm run smoke` | boots real server, walks the API end to end |
| `npm run typecheck` | server + client `tsc` |
| `npm run bf -- <cmd>` | project CLI: `list`, `init <id>`, `check`, `next`, `status` |
| `node tools/validate-project.mjs --project <id>` | proves a project's steps work in order |
| `npm run build` | production client bundle (served by the server from `client/dist`) |

## Authoring content

See `content/CONTENT_GUIDE.md`. Short version: one `NN-<id>.course.mjs` per course, use `fnEx`/`codeEx`/`quiz`/`outputEx` from `content/src/_lib.mjs`, scale drills with `variants()`, then generate + validate until clean.

## XP system

Solve = XP (10/20/35 by difficulty; quizzes slightly less). Level = `floor(sqrt(xp/50)) + 1`. Streak = consecutive local calendar days with at least one passing submission, reviews and assisted completions included. The best streak is tracked too. Clearing a due review without hints adds 5 XP. Revealing a solution marks assistance; a later correct answer still completes the exercise but earns no XP. Repeated solves do not award additional XP. Written self-assessments are labeled assisted; project evidence does not award XP.

<!-- merge-impl:readme:begin -->
## What changed in wave 15

Merged by `tools/merge-impl.mjs` from the agents' `readme` notes (details in `opus55review/impl/<agent>.md`).

<!-- from opus55review/impl/v-grader.json -->
### Item validity tools (wave 15)

- `node tools/mutate.mjs --course <id>` (or `--all`, `--summary`): the mutation smoke test. It grades up to 8 plausible wrong versions of every code exercise's reference solution and writes the survivors (weak tests) to `opus55review/impl/mutants/<id>.json` and `SUMMARY.md`. `node tools/validate.mjs --course <id> --mutate` runs it together with validation.
- `GET /api/item-stats[?course=<id>]` and `npx tsx tools/item-report.mjs [--min 10]` (or `node tools/item-report.mjs --url http://127.0.0.1:8020`): per-exercise attempts, first-try rate, hints, reveals and median attempts to pass. The report flags items that pass on the first try more than 95% or less than 15% of the time. With one learner, an "occasion" (first contact with the item on one day) stands in for a learner.
- The grader now enforces `forbid` (no `any` / `as` / `!` / `@ts-ignore`, checked on the syntax tree) and `structure` rules (refactor exercises). It also runs plain-DOM exercises in jsdom with Testing Library (`env: 'dom'`) and grades test-writing exercises against correct and buggy modules (`suite`).

<!-- from opus55review/impl/f-formats.json -->
### Notes from f-formats

Wave 15 adds four interactive formats graded in `server/interactive-core.mjs`: **trace** (type the values of variables at checkpoints of a build-time trace), **estimate** (a number within a tolerance, default 3×, with the reference chain revealed), **review** (flag and categorise planted issues in a diff; precision and recall), and **branch** (a debugging session graded on the path taken). Parsons puzzles accept `groups` of interchangeable lines; code fill-ins accept any quote style.

<!-- from opus55review/impl/m-mock.json -->
### Mock interviews and design diagrams

- `/mock`: timed system design mock (45 or 25 minutes) over six SaaS cases. A clarifying-question menu with scripted answers (hidden requirements surface only if you ask), notes per phase with course 54's budgets and gentle over-budget prompts, a box-and-arrow diagram, a redirect and two follow-ups injected at set times (drawn from course 61's six answer structures), then the reveal: hidden requirements found, time per phase, model answer, follow-up models, a Mid/Senior self-grade, and a mid-versus-senior contrasting-cases drill. History is kept in the `mock_sessions` table. Optional per-phase audio recording stays in the browser tab (never uploaded or stored).
- `diagram` exercises: build (draw a design, graded by declarative graph constraints) and critique (flag and tag planted flaws). Author with `diagramEx` (`content/src/_diagram.mjs`); see CONTENT_GUIDE.

<!-- from opus55review/impl/e1-engine.json -->
### Reviews, mastery and XP (wave 15)

- Reviews are scheduled per item with an FSRS-style scheduler (`server/scheduler.ts`): code you learned is re-written from a blank editor on day 1, 7 and 30, then at growing intervals with no cap; flashcards use your Again/Hard/Good/Easy rating; quick formats get one next-day check. An item retires after two passes at long (21+ day) intervals.
- "Sure / Not sure" before submitting is optional; a confident miss comes back sooner and offers "Surprised? Here is why". Progress shows calibration.
- A lesson is *complete* when its core set is solved and *mastered* when every core item also has a pass without help; items solved with help wait in a blank-editor redo queue for the next day.
- XP follows verified effort (code at least twice a quick item, less after wrong tries, flashcards once) and a streak day needs verified work. These rules apply to events from the upgrade on; existing XP totals and earlier streak days are kept. Volume badges are no longer awarded; earned ones show as Legacy.

<!-- from opus55review/impl/e2-daily.json -->
### Notes from e2-daily

- **Today's session** (`/practice?mode=session`): when reviews, flashcards or redo items are due, Today's button becomes "Start today's session (≈N min)": up to 5 due items, then the next core steps of the current lesson sized to the profile's minutes per day ("today: steps 1–3"), one blank-editor re-code if due, and a 2-minute recap whose one-sentence explanation is saved to the lesson notes. Today shows a closing "Done for today" state afterwards.
- **Weekly review** (`/?weekly=1`): every 7 days Today offers a 10-minute recap: modules that moved, items missed twice or more (with miss tags), one "what I'd explain to a colleague" note, and next week's lessons, project step and review load.
- **Practice modes:** Daily review (reviews, cards, redo, stale refreshes), Drill (lessons you studied, by method), Placement check (about 15 minutes per course, one quick and one code probe per module, stops after two failed modules, no hints), Timed round (per-item times). Mock interviews link to `/mock`.

<!-- from opus55review/impl/p-projects.json -->
### Projects (bf)

- Two projects: `task-api` (Express + SQLite, 10 steps) and `task-web` (a React client for your own task-api, 10 steps: fetch client, loading/empty/error states, accessible create form, optimistic toggle with rollback, 409 conflict handling, delete with undo, URL filters and cursor pages, sign-in, component tests, README). Start one with `npm run bf -- init <id>`.
- `bf check` runs the checks of the current step **and every earlier step**; a step is recorded only when all of them pass, otherwise it prints "Regression in step K". Steps whose workspace and check files are unchanged since their last pass are not re-run (cache in `.bootforge.json`).
- Step 9 of each project grades your own tests against announced bugs (must catch) and six unannounced ones (a score: "Your suite catches 7 of 10 bugs").
- `bf log` prints the build log (date, step, checks, git commit) as Markdown; the Projects page has "Export build log". A passed step also records skill evidence for the modules its lessons belong to.
- Today offers the next project step once the project's `unlockAfter` courses are complete (task-api after express-api + sql-data, task-web after react-state + fullstack-crud).
- `node tools/validate-project.mjs --project <id> [--scratch <dir>]` proves a project's steps work in order; all temporary files go to `--scratch` / `BOOTFORGE_SCRATCH` / the system temp folder.

<!-- from opus55review/impl/p2-projects.json -->
### Real projects: inventory-api and ship-it

Two more `bf` projects sit next to task-api on the Projects page (`npm run bf -- list`).

- **inventory-api** (10 steps, replaces the simulated course 48): Express + `node:sqlite`. Migrations, an append-only stock ledger with derived on-hand (triggers forbid UPDATE/DELETE), reservations that expire on the injected clock and cannot be taken twice, atomic transfers (a fault injected into the second leg must leave no trace), CSV import with per-row errors and an `Idempotency-Key`, a low-stock report whose `EXPLAIN QUERY PLAN` must use an index, keyset pagination, a test-writing step graded against 4 announced and 3 hidden bugs, and a one-page `DESIGN.md` checked for structure. The checks watch the SQL the app runs through a spying `db` proxy, so "check and write in one `BEGIN IMMEDIATE` transaction" is verified, not just requested.
- **ship-it** (10 steps, replaces the practice of courses 43-45): real git in small scenario repositories (`npm run scenario -- <name>` in the project folder; seeded deterministically with `git fast-import`, fixed author and dates, an empty global config and no system config, so the learner's own git settings are never read or written): commit hygiene, a merge conflict, rebase with fixup, a reflog rescue, `git bisect` + revert, and an annotated release tag with a CHANGELOG entry. Then the service itself: package.json and strict env config, JSON logs + `/healthz` + graceful SIGTERM shutdown (tested by spawning the server; on Windows a tiny `--import` bridge turns an IPC message into `process.emit('SIGTERM')`), and a Dockerfile and a GitHub Actions workflow that are reviewed and fixed, then checked by small parsers in the project's checks (no Docker, no YAML dependency).

Validate them like task-api: `node tools/validate-project.mjs --project inventory-api` and `--project ship-it` (each takes several minutes; ship-it spawns many git and node processes).

<!-- from opus55review/impl/x1.json -->
### Notes from x1

- **Today's session** takes up to 5 due items (at most 3 blank-editor re-codes), then the next lesson steps that fit the minutes left, then a recap. Due items it leaves out are shown as "N more due: Practice → Daily review"; after the session Today closes the day with the session's own "Tomorrow you start with …" and one optional "Clear N more reviews" link. Every review count (Today, Reviews tab, session) is the true total of the due queue.
- **Placement check:** quick questions for every module and a short coding task for every other one, so a 15-minute run covers about three modules.

<!-- from opus55review/impl/k3.json -->
### Notes from k3

- **Key skills** (`/skills`, also on Progress → Skills and in the command palette): every key idea by track, course and module with its state (not started, learning, verified, mastered, slipping), priority, a *transferred* badge and the next due date; filters for priority and "slipping only"; **Drill these** starts a drill over the visible studied, unmastered ideas (`/practice?mode=drill&ideas=…`, at most 12).
- **Course page**: each module shows "Key ideas (n)" with a state dot per idea and ends with its **checkpoint** row (closed book, 80% to pass; locked, open, passed with score, or not passed with the ideas to revisit); the course ends with its **course review** row. **Lesson page**: a key ideas card above the text (the module's first lesson lists the whole module) and "Why this matters at work" on the lesson-complete card.
- **Generated sets**: `/practice?mode=checkpoint&course=<id>&module=<id>`, `mode=course-review`, `mode=warmup` show an intro card, run the set closed book (warm-ups allow help) and show the server's score and ideas to revisit. Today's session plays the day's set between the reviews and the lesson steps.

<!-- from opus55review/impl/pj1.json -->
### Projects (pj1, wave 15)

- The Projects page lists projects in the order they unlock on the path (Task tracker API, Task tracker web app, Inventory API, Ship it). A project whose `unlockAfter` courses are unfinished shows "Locked: unlocks after <course>" and can still be opened and read.
- Inventory API has 12 steps: the new step 10 sends low-stock alerts through a transactional outbox and a worker (an atomic `UPDATE ... RETURNING` claim with a lease, timeouts, exponential backoff with jitter on an injected clock, dead letters, `GET /jobs/stats`), and step 11 receives signed supplier webhooks (HMAC over the raw body with `timingSafeEqual`, a 5-minute timestamp window, event-id dedupe, out-of-order events, 2xx before processing). The design doc is now step 12 and covers both.
- Every inventory-api step opens with a three-line "Before you start" recall list linking the lessons that own its key ideas, and every project step can carry `keyIdeas` (key idea ids a pass retrieves).
- `node tools/validate-project.mjs --project <id> --links-only` checks a project's files and lesson links in seconds: a link must open a lesson, and a link into an archived course is an error.

<!-- from opus55review/impl/pj2.json -->
### Notes from pj2

**Projects (wave 15, pj2).** task-api has 11 steps: step 8 now also checks session rotation (a sign-in ends the session of any Bearer token the request carries; a signed-out token stays dead), and the new step 11 "Projects and ordered tasks" adds `/projects` and `/projects/:id/tasks` scoped through the parent and owner, a `restrict` delete policy with an impact preview (`GET /projects/:id?dryRun=delete`, 409 `project_not_empty`), and a manual order with fractional rank keys and "move after X" requests (checked with concurrent moves and 60 moves into one gap). ship-it has 11 steps: the new step 11 "Rename a column with expand, backfill, contract" is a seeded git scenario where the learner tags two releases; the check runs the old release's tests against the new release's schema, interrupts and re-runs the backfill, and reads every row with the contract release. Every step of task-api, task-web and ship-it carries `keyIdeas` and opens with a three-line "Before you start" recall list linking the owner lessons.

<!-- from opus55review/impl/c16b.json -->
### Notes from c16b

Mock interview mode (/mock) now has 18 cases: the 15 Case Library cases of course 62 (prompt, numbers, hidden requirements, model answer and rubric extracted from the lessons) and three 25-minute mid-level API and data-model rounds (task tracker with sharing, inventory reservations, comments with moderation) whose clarifying answers reveal the task-api house conventions. Every case carries key ideas that a self-grade credits.

<!-- from opus55review/impl/c18.json -->
### Notes from c18

- **Task API: lesson pack (47)** is the reading list for the real task-api project: every lesson ends with a link to its project step, and its practice lab is gone.
- **Reading a Codebase (72)** replaces Reading Unfamiliar Code (53, archived) in the code-reading track; tracing is in Reading JavaScript.
- **Coding Interview Patterns (51)** has a Timed Mixed Set of 12 unlabelled problems (pick the approach, then code; run it as a Practice timed round) and asks for a spoken plan before each lesson's code.
- **Web Concepts Interview Drill (52)** turns its explain-it questions into 60-second speaking drills.
<!-- merge-impl:readme:end -->
