# BootForge ⚒

A personal boot.dev-style learning platform optimized for **CRUD webapp development** with JavaScript, TypeScript, Node, and React. About 13,750 active, machine-verified exercises in 16 formats with explanations, worked examples, hints, XP, levels, and streaks — all local, no accounts, no network.

## Quick start

```powershell
npm install
npm run build:content   # compile course specs → content/build/*.json
npm run dev             # server :8020 + client :5192
```

Open http://localhost:5192. Requires Node 22.5 or later (`node:sqlite`).

### Network access and safety

The grader runs your code as a normal local process, so the server only listens on **127.0.0.1** by default and rejects `/api` requests whose `Host` or `Origin` is not this machine.

- To use the built app from a phone on your LAN: start the server with `BOOTFORGE_HOST=0.0.0.0` and open `http://<pc-ip>:8020`. Only do this on a network you trust: anyone who can reach the port can run code on your machine.
- `BOOTFORGE_ALLOWED_HOSTS` (comma list) adds extra host names or IPs; `BOOTFORGE_ALLOWED_ORIGINS` adds extra full origins.
- `BOOTFORGE_DATA` overrides the data directory, which otherwise is always `<project>/data` no matter where you start the server from.

## How it works

- **Client**: Vite + React + TS, CodeMirror editor (lazy-loaded), dark/light theme toggle (saved in the browser).
- **Server**: Express + `node:sqlite` (no native builds). Progress/XP/streaks in `data/progress.db`.
- **Grader**: your code runs in a separate `node` process with an 8s timeout; TS is transpiled with esbuild. Tests use `node:assert/strict`.
- **Content**: courses are authored as parameterized specs in `content/src/*.course.mjs` and compiled to JSON. Ten exercise types, so each skill can be practiced several ways:
  - `code`: write or fix code, graded by tests against your module's exports
  - `quiz`: multiple choice (options are shown in a shuffled order)
  - `output`: predict exactly what a snippet prints
  - `written`: submit a PR review, incident investigation, or project reflection against a self-assessment rubric
  - `flashcard`: recall the answer, flip, and rate yourself (self-rated, so it counts as assisted practice and earns no XP)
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
- **My learning** separates independently solved tasks, assisted completions, and self-reported project evidence. Existing completions remain labeled as earlier progress because the old version did not track assistance. Hints, revealed solutions, and expected-answer feedback on failed output predictions count as assistance. So does passing a closed-answer exercise only after wrong answers: a quiz, spot-the-bug, matching or worked-example checkpoint must pass on the first try to count as independent (Parsons and fill-in get one miss), because their feedback is precise enough to guess from. A missed quiz or checkpoint shows its explanation straight away. Reopening work you already solved starts from a blank answer; restoring an earlier passing answer or viewing the solution counts as assistance for that attempt. Written rubric responses are explicitly self-assessed: Mid bar items are required, Senior bar items are optional and set the level you report, and the minimum length grows with the rubric.
- A failed or assisted attempt schedules a different task for the following day (see the spaced-review notes below). Independent work is reviewed after seven days, with successful independent reviews spaced further apart (up to 30 days). Both due and upcoming reviews are visible; due reviews can be deferred until tomorrow. The original exercise cannot clear its alternate review. A review only clears once it is due: passing its target early (for example while working through the lesson in order) moves the review to a different exercise and keeps its date. Flashcards and written responses are self-assessed, so passing one neither schedules nor moves a review, and they are never chosen as review targets. Successive reviews of a lesson rotate through its exercises.
- Project demonstrations require an artifact URL or local path plus an explanation of what you built and verified. They are self-reported, do not award exercise XP, and do not claim automated verification.
- **Engineering Practice**, course 16, adds debugging tickets, test-writing against faulty implementations, real SQLite migration/recovery tasks, written PR reviews, incident investigations, and project checkpoints. Each has an alternate scenario for review.

- **Learning paths and "what next".** The dashboard has a **Continue** shelf (every course you have started, each with its next lesson) and a path card. Pick one of four paths (job-ready mid-level CRUD developer, interview sprint, working engineer, senior design loop) and it shows your progress and the next course; the choice is saved in this browser. Course pages show "Best after" prerequisites and which paths include the course. Finishing a course's last lesson shows what is still open and the recommended next course, rather than rolling into the next course by number. Paths and prerequisites live in `shared/paths.ts`; `report/02-learning-path.md` explains them.
- **Settings and backups** (`/settings`, the gear in the top bar). The server copies `progress.db` to `data/backups/` once a day (seven kept). You can export all progress as one JSON file and import it again: the import shows a per-table summary first, validates every value, takes a snapshot, and writes in one transaction. Tables that are not in the file are left as they are.
- **Sections and study modes.** The dashboard groups courses into tracks (Core path, CRUD feature craft, Code reading & bug hunts, Frontend craft, Backend depth, Testing & delivery, JavaScript depth, Guided projects, System design, Architecture interviews, Coding & behavioral interviews; see Curriculum below), with filter chips and per-section progress. Each course card and lesson row shows which formats it uses. **Study modes** (`/study`) lets you pick one method, such as flashcards or spot the bug, and drill it across the curriculum or within one course.
- **Code visualizations.** Lessons and exercise explanations can embed three interactive views, all generated at build time by `content/src/_viz.mjs` and rendered by `client/src/components/Viz.tsx`:
  - **Step through:** the snippet is actually run with probes, and you step line by line through its variables, call stack, pending timers (on a simulated clock), console output and, for React, the rendered markup and a render/effect log. React snippets run on a small React-like simulator (hooks, keys, `memo`, batching, effects after commit), which the page labels.
  - **Code map:** numbered, colour-coded regions over a long file, with a clickable legend.
  - **The fix:** a line diff of a buggy snippet and its fix, shown after every bug-hunt exercise.
- **Key ideas, recall and checkpoints (wave 16).** Each track declares 5 to 10 key ideas (`shared/key-ideas.ts`), such as immutability, async error handling, authorization on every query, indexing, lost updates and effect cleanup. The app keeps bringing them back:
  - **Recap card:** the last lesson of a module ends with the key ideas that module taught, each with a one-paragraph statement, its status and a "practice this idea" link.
  - **Quick recall:** every teaching lesson ends with up to three exercises, two of them carriers of key ideas from earlier lessons and courses, preferring ideas that are shaky.
  - **Section checkpoints** (`/checkpoint/<track>`, suggested on Today): 8 to 12 mixed items across a track's key ideas, first try only, with results shown only at the end. A miss marks the idea shaky and schedules its review.
  - **Status per idea:** not started, taught, retrieved, shaky or mastered, shown on course pages, on each track section of Courses, and under Progress. Only first-try, unassisted passes in generative formats (code, output, fill, Parsons, estimate, diagram) move an idea past "taught"; multiple choice alone never does.
  - **Reviews:** a key-idea review never retires, restarts when you begin a new course that uses the idea, and stays inside lessons you have worked in.
  - Concept tags for key ideas come from the course specs plus `content/concept-overlay.json` (regenerate with `node tools/concept-overlay.mjs --write`).
- **Honest records (wave 16).** The server, not the client, decides whether a submission is a pre-test, skill-check or checkpoint answer. Wrong answers count in every context. Resubmitting does not turn an assisted solve into an independent one; only a due review cleared on the first try does. Hints are fetched one at a time and each counts as assistance. TypeScript suppression comments (`@ts-nocheck`, `@ts-ignore`, `@ts-expect-error`) fail grading. Skill checks and test-out use only output, fill and code exercises. On solved work, your previous answer is behind "Show my previous answer (counts as assisted)".
- **Practice Labs.** Every course ends with a Practice Lab module that reviews the whole course through flashcards, Parsons problems, fill-in-the-blank, spot the bug, matching, and worked examples. (The code-reading courses end with a bug-hunt lab on one longer file instead, since those formats are already the core of every lesson.)
- **Practice** (`/practice`) builds a random drill of 5–25 exercises: new material, due reviews, solved work to refresh, or anything. You can filter by course, difficulty, and type. You solve them inline with the same grader, so XP, assistance tracking, and review scheduling work exactly as they do in lessons.
- **Projects (wave 17)** (More → Projects, `/projects`): multi-file projects built milestone by milestone in a file tree and editor. Two ship today: a JavaScript **Task API** (store, Express routes, safe updates with filter and sort, error handling against an async store) and a TypeScript **Expense ledger** (money in cents, a validated ledger, local dates, safe CSV export). Each milestone runs its own tests plus every earlier milestone's, some hidden; the last adds a hidden end-to-end suite. A pass locks in your files and pays XP once, Reset returns to your last accepted milestone, and Export downloads the project as a zip. Authoring: `content/workspaces/*.mjs`, see CONTENT_GUIDE.
- **Attempt first in mock loops (wave 17).** Each case in course 62 opens with a "try it cold" lesson: the interviewer prompt and a written answer graded on the case rubric, before the model answer.
- **Skill check** (the "Skill check" button on every course page, or `/practice?mode=check&course=<id>`) asks one quick, auto-graded question per lesson, with one try and no hints or reveals. The summary lists the lessons you already know and links the first one to study, so working engineers can skip what they know.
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

| # | course | track | modules | exercises | retired |
|---|---|---|---|---|---|
| 1 | JavaScript Fundamentals | Core path | 4 | 245 | 29 |
| 2 | Arrays & Objects | Core path | 4 | 283 | 31 |
| 3 | Functions Deep Dive | Core path | 3 | 265 | 40 |
| 4 | Asynchronous JavaScript | Core path | 3 | 275 | 30 |
| 5 | Errors, Modules & Defensive Code | Core path | 3 | 263 | 39 |
| 6 | TypeScript Basics | Core path | 3 | 272 | 29 |
| 7 | TypeScript for Applications | Core path | 3 | 271 | 31 |
| 8 | Node.js Core | Core path | 3 | 262 | 39 |
| 9 | HTTP & REST | Core path | 3 | 269 | 33 |
| 10 | Building APIs (Express Patterns) | Core path | 3 | 273 | 33 |
| 11 | SQL & Data Modeling | Core path | 3 | 270 | 41 |
| 12 | React Fundamentals | Core path | 3 | 270 | 39 |
| 13 | React State & Effects | Core path | 3 | 267 | 40 |
| 14 | React with TypeScript | Core path | 3 | 275 | 35 |
| 15 | Full-Stack CRUD Patterns | Core path | 4 | 280 | 31 |
| 16 | Engineering Practice: Build, Review & Operate | Core path | 2 | 142 | 25 |
| 17 | Regex & Text Processing | JavaScript depth | 6 | 161 | 84 |
| 18 | Data Structures & Algorithms | Coding & behavioral interviews | 7 | 154 | 92 |
| 19 | Testing & Code Quality | Testing & delivery | 6 | 133 | 84 |
| 20 | Web Security & Auth Fundamentals | Backend depth | 6 | 134 | 86 |
| 21 | Advanced SQL & Data Modeling | Backend depth | 7 | 168 | 101 |
| 22 | Dates, Time & Formatting | JavaScript depth | 6 | 145 | 92 |
| 23 | Iterators, Generators & Functional Patterns | JavaScript depth | 6 | 160 | 90 |
| 24 | API Design & Data Contracts | Backend depth | 6 | 175 | 88 |
| 25 | Performance & Caching | Backend depth | 6 | 163 | 90 |
| 26 | Design Patterns for Web Apps | Backend depth | 6 | 166 | 85 |
| 27 | Events, Queues & Real-Time Apps | Backend depth | 6 | 151 | 94 |
| 28 | Semantic HTML, Forms & Accessibility | Frontend craft | 6 | 155 | 86 |
| 29 | System Design Fundamentals | System design | 7 | 174 | 93 |
| 30 | System Design Case Studies | System design | 8 | 175 | 89 |
| 31 | System Design for CRUD Apps | System design | 7 | 185 | 81 |
| 32 | CRUD System Design Case Studies | System design | 7 | 176 | 81 |
| 33 | CSS & Layout | Frontend craft | 6 | 170 | 1 |
| 34 | DOM & Browser APIs | Frontend craft | 6 | 170 |  |
| 35 | Forms, Validation & UX | Frontend craft | 6 | 182 |  |
| 36 | Client State & Data Fetching | Frontend craft | 6 | 169 | 1 |
| 37 | Advanced React Patterns | Frontend craft | 6 | 171 |  |
| 38 | Authentication Flows | Backend depth | 6 | 196 |  |
| 39 | Data Access Layers | Backend depth | 6 | 182 |  |
| 40 | Background Jobs & Queues | Backend depth | 6 | 186 | 1 |
| 41 | Files, Uploads & Streams | Backend depth | 6 | 180 | 4 |
| 42 | Third-Party API Integration | Backend depth | 6 | 178 | 1 |
| 43 | Git & Collaboration | Testing & delivery | 6 | 180 | 7 |
| 44 | The Node Toolchain | Testing & delivery | 6 | 180 | 2 |
| 45 | Deployment & Operations | Testing & delivery | 6 | 181 |  |
| 46 | Debugging Craft | Testing & delivery | 6 | 183 |  |
| 47 | Project: Task Tracker API | Guided projects | 6 | 186 |  |
| 48 | Project: Inventory Manager | Guided projects | 6 | 175 |  |
| 49 | Project: Blog & CMS | Guided projects | 6 | 176 |  |
| 50 | Project: Expense Tracker (React + API) | Guided projects | 6 | 171 | 1 |
| 51 | Coding Interview Patterns | Coding & behavioral interviews | 6 | 186 | 2 |
| 52 | Web Concepts Interview Drill | Coding & behavioral interviews | 7 | 187 |  |
| 53 | Reading Unfamiliar Code | Code reading & bug hunts | 6 | 189 |  |
| 54 | System Design Interview Practice | System design | 6 | 160 | 30 |
| 55 | Design Interview Leveling: Mid vs Senior | Architecture interviews | 6 | 152 | 9 |
| 56 | Architecture Decisions & Boundaries | Architecture interviews | 7 | 176 | 20 |
| 57 | Distributed Data & Workflows | Architecture interviews | 7 | 177 | 24 |
| 58 | Production Architecture: Deploys, DR & Capacity | Architecture interviews | 7 | 174 | 20 |
| 59 | Security Architecture for Design Interviews | Architecture interviews | 6 | 153 | 15 |
| 60 | Architecture Review & Legacy Evolution | Architecture interviews | 6 | 162 | 18 |
| 61 | The Follow-Up Gauntlet | Architecture interviews | 6 | 159 | 17 |
| 62 | Full Mock Loops: SaaS Platform Cases | Architecture interviews | 7 | 168 | 18 |
| 63 | Partial Updates & Change History | CRUD feature craft | 5 | 105 |  |
| 64 | List Screens: Selection, Bulk Actions & Inline Edits | CRUD feature craft | 5 | 106 |  |
| 65 | Relationships, Trees & Ordering | CRUD feature craft | 8 | 165 |  |
| 66 | Reading JavaScript: Traces & Bug Hunts | Code reading & bug hunts | 6 | 80 |  |
| 67 | Reading TypeScript: Types, Lies & Typed Apps | Code reading & bug hunts | 4 | 50 |  |
| 68 | Reading React: Renders, Effects & Keys | Code reading & bug hunts | 4 | 47 |  |
| 69 | Reading Node.js: Events, Streams & Handlers | Code reading & bug hunts | 4 | 50 |  |
| 70 | Testing Real Apps: Doubles, HTTP, Databases & UI | Testing & delivery | 6 | 188 |  |
| 71 | Working with AI Coding Assistants | Testing & delivery | 6 | 190 |  |
| 72 | Ticket to Merged PR: Delivering in an Existing Codebase | Testing & delivery | 6 | 156 |  |
| 73 | Routing, Data Loading & Rendering Modes | Frontend craft | 7 | 191 |  |
| 74 | Behavioral & Project Deep-Dive Interviews | Coding & behavioral interviews | 7 | 144 |  |
| 75 | Shipping LLM Features in a CRUD App | Backend depth | 7 | 166 |  |
| 76 | Observability: Logs, Metrics, Traces and SLOs | Testing & delivery | 5 | 96 |  |
| 77 | Postgres in Practice | Backend depth | 6 | 93 |  |
| 78 | Advanced TypeScript: Types That Catch Bugs | JavaScript depth | 5 | 103 |  |

**14,161 active exercises** across 78 courses (16,313 built; 2,152 retired, see below), grouped into 11 tracks on the dashboard:

| Track | Courses |
|---|---|
| **Core path** | 1–16: JavaScript to full-stack CRUD, in order |
| **CRUD feature craft** | 63–65 |
| **Code reading & bug hunts** | 53 (the reading method), 66–69 |
| **Frontend craft** | 28 accessible HTML, 33–37, 73 |
| **Backend depth** | 20 web security, 21 advanced SQL, 24 API design, 25 performance, 26 code structure, 27 real-time, 38–42, 75 LLM features, 77 Postgres |
| **Testing & delivery** | 19 testing, 43–46, 70–72, 76 observability |
| **JavaScript depth** | 17 regex, 22 dates, 23 functional patterns, 78 advanced TypeScript |
| **Guided projects** | 47–50 |
| **System design** | 29–32, 54 |
| **Architecture interviews** | 55–62 (mostly senior) |
| **Coding & behavioral interviews** | 18 algorithms, 51, 52, 74 |

The old "Electives" bucket is gone: each of its courses now sits in the track where it is used. Courses 1–32 carry no `track` field, so `trackFor` in `shared/tracks.ts` places them (and course 53) from one map; courses 33 and later declare their track in the spec. `report/02-learning-path.md` explains the tracks, the four learning paths and the prerequisites.

What the tracks cover: **System design** goes from fundamentals and classic case studies to CRUD-focused design and interview practice. **Architecture interviews** cover how design rounds are leveled, architecture decisions and their defense, distributed data and workflows, production architecture, security architecture, legacy evolution, the follow-up gauntlet, and six full mock loops (billing, metering, feature flags, bulk import, audit, approvals). **CRUD feature craft** builds the everyday features of a CRUD app the way production code needs them (PATCH semantics, field masks and policies, JSON Patch, action endpoints, change history; list-screen states, saved views, selection and "select all matching", bulk actions, inline edits, undoable deletes; parent-scoped children, delete rules, materialized-path trees, manual ordering, many-to-many junctions with payload, polymorphic associations, nested aggregate saves, counter caches). **Code reading & bug hunts** starts with a method for reading unfamiliar code (53), then realistic 20–100 line JavaScript, TypeScript, React and Node code to trace, map and debug, with step-through visualizations generated from real runs, symptom-checked spot-the-bug exercises, fix-the-bug code challenges, and the fix shown as a diff. Courses 70–75 fill gaps review councils found: **Testing Real Apps** (test doubles, HTTP handler tests through a hand-rolled `inject`, database integration tests on real SQLite, component tests, test strategy and flake triage, with "write the test" drills graded against mutant implementations), **Working with AI Coding Assistants**, **Ticket to Merged PR**, **Routing, Data Loading & Rendering Modes**, **Behavioral & Project Deep-Dive Interviews**, and **Shipping LLM Features in a CRUD App**. Browser, git, deployment, cluster, and multi-region topics use honest plain-JS simulations, which each course description states; SQL drills run real in-memory SQLite.

**Retired exercises.** `npm run retire:plan` (`tools/retire-plan.mjs`) writes `content/retired.json`, one `{ id, rule, reason }` per exercise. Retired exercises leave lessons, practice, search, counts and completion, but stay resolvable by id, so old progress, history and reviews keep working. The plan is computed from the built content alone and gives the same file on every run; re-run it after `npm run build:content`. Current counts: 1,025 Practice Lab items beyond one review deck in courses 17–32 and 54–62, 430 recall-deck cards over 12 per course, 314 "systems view" items over about 8 per lesson in courses 1–28, 137 near-duplicate drills within a lesson, 131 design exercises that only transcribe a rule or formula given in the prompt, 73 functions rebuilt from a prerequisite course, 36 re-taught items (GROUP BY, bisect, the job-queue module, closures) and 6 exact duplicates. d3 challenges and their alternates, `reviewOf` targets, written and test-writing exercises, the newer formats and courses 63–75 are never retired, and every lesson keeps at least 4 exercises.

Database upgrades are additive and run on startup. Daily backups and JSON export/import are on the Settings page (see above). Browser drafts are separate from that database.

### Content is machine-verified

`npm run validate:content` caches passing results in `.tmp/validate-cache.json`, so a re-run only executes exercises that changed (`--no-cache` forces everything; `--course <id>` limits it to one course). Every course is **strict** (wave 17): validation fails a course where the correct quiz or checkpoint option is the longest, or the shortest, more than 35% of the time, or where a difficulty-2+ exercise has fewer than 2 hints (code: fewer than 3 tests). Learner code is graded in a hardened child process (signed result channel, 512 MB heap cap, 1 MB output cap, 8 s for the learner's own code), so it cannot forge its own verdict. It executes **every reference solution against its own tests**, confirms **every starter still fails them**, and checks every schema rule (including that `reviewOf` targets exist). Output-prediction answers are captured by actually running the snippet at build time (`expected: AUTO`). Nothing ships on vibes.

## Commands

| command | what |
|---|---|
| `npm run dev` | dev server + client |
| `npm run build:content` | compile specs → JSON (fills AUTO outputs) |
| `npm run validate:content` | schema + run all reference solutions |
| `npm run stats:content` | exercise census per course |
| `npm run retire:plan` | recompute `content/retired.json` (exercises hidden from lessons and practice) |
| `npm test` | unit tests (grader, lib, API) |
| `npm run smoke` | boots real server, walks the API end to end |
| `npm run typecheck` | server + client `tsc` |
| `npm run build` | production client bundle (served by the server from `client/dist`) |
| `npm run check` | the whole gate: typecheck, build, tests, smoke |

## Authoring content

See `content/CONTENT_GUIDE.md`. Short version: one `NN-<id>.course.mjs` per course, use `fnEx`/`codeEx`/`quiz`/`outputEx` from `content/src/_lib.mjs`, scale drills with `variants()`, then generate + validate until clean.

## XP system

Solve = XP (10/20/35 by difficulty; quizzes slightly less). Level = `floor(sqrt(xp/50)) + 1`. Streak = consecutive local calendar days with at least one passing submission that was graded, not self-rated (reviews and assisted completions included; flashcards and written self-assessments alone do not keep a streak). The best streak is tracked too. Clearing a due review without hints adds 5 XP. Passing solved work again, unassisted, a week or more after its last pass adds 2 refresh XP. A closed-answer pass after wrong answers earns half XP. Flashcards earn no XP. Revealing a solution marks assistance; a later correct answer still completes the exercise but earns no XP. Repeated solves do not award additional XP. Written self-assessments are labeled assisted; project evidence does not award XP.
