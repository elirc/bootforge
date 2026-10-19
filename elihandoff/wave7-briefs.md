# Wave 7 briefs: 2–3x content, teaching-method formats, new sections

The goal is to grow BootForge from about 5,400 to about 12,500 exercises. New content uses six teaching-method formats (flashcards, Parsons problems, fill-in-the-blank, spot the bug, matching, worked examples) alongside code, quiz, predict-the-output, and written exercises. It is organized into new dashboard sections ("tracks").

The engine, UI, and tooling are already built. Agents only write content.

## Read first (every agent)

1. `content/CONTENT_GUIDE.md`, all of it, especially **"Teaching-method formats (wave 7)"** and **"Practice Lab module"**.
2. `content/src/01-js-fundamentals/practice-lab.mjs`: the reference implementation of every new format. Match its quality and tone.
3. `content/src/_lib.mjs`: the helpers (`flashcard`, `parsonsEx`, `fillEx`, `spotEx`, `matchEx`, `stepsEx`, plus `codeEx`, `fnEx`, `quiz`, `outputEx`, `writtenEx`).
4. The existing course(s) you are working on or next to: `content/src/NN-<id>.course.mjs`, its module folder, and `content/build/<id>.json`. Know what the course already teaches, and don't duplicate existing lessons in other courses.

## Hard rules (every agent)

- **Only touch your own files.** Lab agents edit their course's `.course.mjs` (one import plus one `modules` entry) and create `content/src/NN-<id>/practice-lab.mjs`. New-course agents create `content/src/NN-<id>.course.mjs` and `content/src/NN-<id>/*.mjs`. Never edit `_lib.mjs`, tools, server, client, tests, other courses, or docs.
- **Memory is tight on this machine.** Only ever run, for your own course:
  - `node tools/generate.mjs --course <id> --concurrency 2`
  - `node tools/validate.mjs --course <id> --concurrency 2`

  Never run full generate/validate (without `--course`), `npm test`, `npm run build`, `npm run dev`, or any server. Iterate until both commands exit 0.
- No git commands (the user asked for no commits or pushes).
- Every difficulty-3 exercise needs an alternate: another exercise in the same course with `reviewOf: '<course>/<module>/<lesson>/<slug>'` (the full id).
- Escape backticks inside template literals (`\``) and `${` as `\${` where you mean literal text. Regex in template-literal markdown needs doubled backslashes.
- Writing style: clear, plain, and concrete. Use short sentences, no hype, and no em-dash chains. Address the learner as "you".
- When done, reply with: course id(s), exercise counts per module, counts per type, and anything you could not finish.

## Part A: Practice Lab modules for the 32 existing courses

Add a `practice-lab` module (title "Practice Lab") as the **last** module of each course, following the guide's "Practice Lab module" section. Target about **105 exercises per course**:

| lesson id | title | count |
|---|---|---|
| `recall-deck` | Recall Deck | 25 flashcards |
| `parsons` | Parsons Problems | 15 (at least 5 with distractors) |
| `fill-in` | Fill in the Blanks | 20 (about 4 in `mode: 'text'`) |
| `spot-the-bug` | Spot the Bug | 20 (a few with 2 bug lines) |
| `matching` | Matching | 12 |
| `worked-examples` | Worked Examples | 12 (3–6 steps each, 2+ checkpoints each) |

- Cover the whole course, in roughly course order. Use the course's own language: TypeScript courses use TS syntax in snippets, SQL courses use SQL in Parsons/fill/spot (SQL text is fine; nothing is executed), and React courses use the course's element-tree/JSX conventions.
- Difficulty mix: mostly 1–2. Worked examples and harder spot-the-bug items can be 2–3. Remember the `reviewOf` rule for any 3.
- Tag concept skills from the guide's vocabulary where they genuinely apply. Tag most spot-the-bug items `debugging` plus the topic concept.
- `js-fundamentals` already has a starter lab (25 exercises). Its agent expands every lesson to the targets, keeping the existing exercises.
- Wire it up: `import practiceLab from './NN-<id>/practice-lab.mjs';` and append `practiceLab` to `modules`.

| agent | courses |
|---|---|
| A1 | 01 js-fundamentals (extend), 02 arrays-objects |
| A2 | 03 functions-deep, 04 async-js |
| A3 | 05 errors-modules, 06 ts-basics |
| A4 | 07 ts-apps, 08 node-core |
| A5 | 09 http-rest, 10 express-api |
| A6 | 11 sql-data, 12 react-fundamentals |
| A7 | 13 react-state, 14 react-ts |
| A8 | 15 fullstack-crud, 16 engineering-practice |
| A9 | 17 regex-text, 18 algorithms |
| A10 | 19 testing-quality, 20 security-auth |
| A11 | 21 sql-advanced, 22 dates-formatting |
| A12 | 23 functional-patterns, 24 api-design |
| A13 | 25 performance-caching, 26 design-patterns |
| A14 | 27 realtime-events, 28 web-a11y-html |
| A15 | 29 system-design-fundamentals, 30 system-design-case-studies |
| A16 | 31 system-design-crud, 32 system-design-crud-cases |

## Part B: 22 new courses in new tracks

Each new course has **about 170 exercises**: 5 teaching modules of 2–4 lessons, plus a final `practice-lab` module of about 40 (recall-deck 10, parsons 6, fill-in 8, spot-the-bug 8, matching 4, worked-examples 4).

Within the teaching modules, **mix the methods inside every lesson**:
- open with 1–2 warmups (quiz, output, or flashcard);
- make the core drills code (`fnEx`/`codeEx`, at least 40% of the course's exercises are code);
- add at least 3 of the new formats per lesson (e.g. a worked example before the first code drill, a Parsons problem, a spot-the-bug);
- end with a difficulty-3 challenge plus its `reviewOf` alternate.

Lesson explanations follow guide rule 3 (≥150 words, a worked example, common mistakes).

Set `track` in the course spec. Code exercises must be deterministic Node with no network or npm packages. Browser, CSS, git, and deployment topics use honest **simulations** in plain JS (e.g. a tiny DOM-node object model, a CSS specificity calculator, a commit-graph model, a config loader). Say so in the course description. SQL may use real `node:sqlite` in memory.

Avoid re-teaching what existing courses already cover in depth. Skim the overlapping courses named below and go further or come at it from a new angle.

| agent | order · id · track | title | scope (suggested modules) | overlaps to check |
|---|---|---|---|---|
| B1 | 33 · `css-layout` · frontend | CSS & Layout | selectors & specificity (calculator), cascade & inheritance, box model math, flexbox (simulate main/cross axis sizing), grid tracks & areas, responsive design & media queries, design tokens | 28 web-a11y-html |
| B2 | 34 · `dom-browser` · frontend | DOM & Browser APIs | DOM tree model & traversal, events: capture/bubble/delegation (simulated dispatcher), rendering a list safely, storage APIs (localStorage semantics, quotas, JSON), fetch & AbortController (fake fetch), URL/History routing | 27 realtime-events, 28 |
| B3 | 35 · `forms-ux` · frontend | Forms, Validation & UX | form state models, field validation rules & schemas, error message design, async/server validation, multi-step wizards, submission states (idle/submitting/error/success), double-submit prevention, accessible errors | 12, 13, 28 |
| B4 | 36 · `client-state` · frontend | Client State & Data Fetching | local vs shared vs server state, stores & selectors (build a mini store), derived state & memoized selectors, server-cache (stale-while-revalidate, query keys, invalidation), optimistic updates & rollback, pagination/infinite lists client side | 13, 25 |
| B5 | 37 · `react-patterns` · frontend | Advanced React Patterns | custom hooks (simulated hook runtime), context & provider patterns, compound components, controlled vs uncontrolled, render performance (memo rules, referential equality), error boundaries, suspense-style data loading concepts | 12, 13, 14 |
| B6 | 38 · `auth-flows` · backend | Authentication Flows | password hashing with `node:crypto` scrypt, sessions & cookies (attributes, rotation), login/logout/remember-me, password reset tokens, email verification, OAuth2/OIDC authorization-code flow (simulated), MFA/TOTP (implement TOTP with crypto) | 20 security-auth |
| B7 | 39 · `data-access` · backend | Data Access Layers | repository pattern over real SQLite, query builders (build a safe one), ORM concepts (identity map, unit of work, lazy loading), N+1 detection and fixes, transactions across repositories, migrations & seeding, soft deletes & scopes | 11, 21, 31 |
| B8 | 40 · `background-jobs` · backend | Background Jobs & Queues | why async work, in-memory queue implementation, workers & concurrency limits, retries with backoff & dead-letter queues, idempotent handlers, scheduled/cron jobs (parse simple cron), transactional outbox with SQLite, job observability | 27, 29, 31 |
| B9 | 41 · `files-streams` · backend | Files, Uploads & Streams | Node streams & backpressure (`node:stream` in memory), transforms (CSV line parser), multipart concepts (parse a simple multipart body), upload validation (size, type sniffing by magic bytes), content-addressed storage with hashing, range requests, image metadata parsing from buffers | 08 node-core |
| B10 | 42 · `api-integrations` · backend | Third-Party API Integration | designing API clients (fake transport), auth headers & API keys, pagination clients (cursor/link header), rate-limit handling (429, Retry-After), retries & timeouts, webhooks (signature verification with HMAC, replay protection), mapping external DTOs, sandbox vs production config | 09, 24, 32 |
| B11 | 43 · `git-workflow` · tooling | Git & Collaboration | commits as snapshots (model a commit DAG), branches & HEAD, merges (fast-forward vs 3-way, find merge base), rebase concepts, conflict markers (parse & resolve), PR workflow & review etiquette, commit message conventions, bisect (implement binary search over commits) | 16 engineering-practice |
| B12 | 44 · `node-tooling` · tooling | The Node Toolchain | package.json anatomy, semver (implement compare & range satisfies), dependency trees & lockfiles, npm scripts & lifecycle, env config loading & validation (dotenv-style parser), ESM vs CJS resolution rules, linting/formatting concepts (write a tiny lint rule over tokens), monorepo basics | 05, 08 |
| B13 | 45 · `deployment-ops` · tooling | Deployment & Operations | 12-factor config, build artifacts & environments, containers conceptually (Dockerfile layers, simulated cache), CI pipelines (model a pipeline DAG), health/readiness checks, zero-downtime deploys (blue-green, rolling — simulate), feature flags (implement percentage rollout with hashing), structured logging & incident basics | 16, 29 |
| B14 | 46 · `debugging-craft` · tooling | Debugging Craft | the scientific debugging loop, reading stack traces (parse them), minimal reproductions, logging strategies, binary search/bisection, debugging async bugs (races, unhandled rejections), memory & performance clues, rubber-ducking & writing bug reports. Spot-the-bug heavy, but still 40% code (fix-the-bug codeEx with failing tests) | 16, 19 |
| B15 | 47 · `project-task-api` · projects | Project: Task Tracker API | build a task tracker backend incrementally: domain model & validation → SQLite schema & repository → route handlers as pure functions over a fake req/res → auth & ownership → filtering/sorting/pagination → tests. Each lesson builds on the previous (worked examples recap the code so far) | 10, 15 |
| B16 | 48 · `project-inventory` · projects | Project: Inventory Manager | products, stock movements ledger, reservations & oversell prevention with transactions, low-stock alerts, CSV import/export, reports (valuation, turnover), audit log | 15, 32 |
| B17 | 49 · `project-blog` · projects | Project: Blog & CMS | posts with drafts/publishing workflow (state machine), slugs, markdown rendering pipeline (tiny safe subset renderer), tags & search, comments & moderation, roles (author/editor/admin), RSS/sitemap generation | 15, 20 |
| B18 | 50 · `project-expenses` · projects | Project: Expense Tracker (React + API) | API contract first (types/DTOs), reducer-driven UI state (simulated components), forms & validation, money math in integer cents & currency formatting, categories & budgets, monthly reports/charts data shaping, offline drafts & sync conflicts | 12–15, 22 |
| B19 | 51 · `interview-coding` · interview | Coding Interview Patterns | hashing, two pointers, sliding window, stack/queue, binary search, BFS/DFS on grids & graphs, intervals, heaps (implement), dynamic programming basics; how to talk through a solution (worked examples model the narration) | 18 algorithms |
| B20 | 52 · `interview-concepts` · interview | Web Concepts Interview Drill | rapid recall + explanation across JS, async, TS, HTTP, REST, SQL, React, security, performance. Flashcard/quiz/matching heavy but still ≥30% code ("implement debounce/deepEqual/promise.all/LRU" style), plus written "explain it to an interviewer" items | all core |
| B21 | 53 · `code-reading` · interview | Reading Unfamiliar Code | strategies (entry points, data flow, naming), tracing (output exercises), summarizing a function, finding invariants, reading tests to learn code, refactoring safely (codeEx: refactor while tests stay green), reviewing diffs (spot/written) | 16, 19 |
| B22 | 54 · `system-design-interview` · system-design | System Design Interview Practice | the interview framework (requirements → estimates → API → data model → high-level design → deep dives → trade-offs), estimation drills (fnEx), classic prompts: URL shortener, news feed, chat, rate limiter, file storage, search autocomplete; worked examples walk complete answers; written mock answers with rubrics | 29–32 |
