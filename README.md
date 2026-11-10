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
