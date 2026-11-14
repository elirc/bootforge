# BootForge: wave 15 final report (2026-11-12 → 11-14)

Nothing is committed. Say "land" to commit. A pre-wave snapshot is at `refs/backups/wave15-phase0`.
Details per agent are in `opus55review/impl/*.md`. The plans are in `opus55review/README.md` and `opus55review/r2/PLAN.md`.

## How it was done
1. **Council review** (5 Opus reviewers, `opus55review/A–E`): content, assessment validity, features, pedagogy.
2. **Phase 0 hotfixes** by the lead.
3. **Batch 1:** 7 engine/tooling/project agents.
4. **Second review:** 4 Opus agents. One reviewed the engine hands-on; two mapped the key ideas of every module; one repaired interrupted work.
5. **Planning:** a Fable orchestrator turned the reviews into 29 briefs.
6. **Build:** ~30 Opus implementer runs in waves, then 3 integration agents.

## Numbers (pre-wave snapshot → now)
| | before | after |
|---|---|---|
| Courses on the path / archived | 66 / 3 | 54 / 19 (archived courses still open from `/archive`) |
| Lessons (active) | 1,085 | 938 |
| Exercises (active / archived) | 14,087 / 672 | 12,447 / 3,947 |
| Core exercises (active) | 3,206 | 3,188, now with an explain-back per core lesson |
| Core path (17 courses) core exercises / hours incl. reading | 677 / 53 h | 929 / 80 h (Browser & DOM joined the path; more explain-backs and design items) |
| Key ideas (reinforced, scheduled) | 0 | 881 in 54 per-course files |
| Real projects / steps | 1 / 10 | 4 / 44 (task-api, task-web, inventory-api, ship-it) |
| Answer-length tells over limit | 65 of 69 courses | 0 active courses (the 19 over are all archived) |
| Weak tests (mutation survivors) | 3,095 found | real survivors fixed course by course; the rest are documented as equivalent |

## What changed

### Correctness and security fixes
- Passwords: scrypt with `timingSafeEqual`, replacing salted SHA-256 compared with `===`.
- Redirect guard: no longer bypassable with tab/newline.
- DELETE handler: no longer reveals which ids exist.
- Exactly-once "senior" answer: corrected.
- The broken async-js build: fixed.
- Written grading:
  - a Mid-bar pass is enough;
  - the minimum length scales with the model answer;
  - nonsense no longer passes.
- React simulator: keys on a lone child now behave as in React.
- All courses now follow one house API convention: 400 only for an unreadable request, 422 for field errors, 404 for missing or not yours, 409/412, `{ items, nextCursor }`.

### Learning engine
- **Review scheduling:**
  - FSRS-style scheduling per item and per flashcard, with no 30-day cap and with retirement;
  - code skills are reviewed by re-coding from a blank editor;
  - reviews come only from lessons you studied;
  - one answer clears one item.
- **Key ideas (the new reinforcement layer):** 3–6 key ideas per module, each with a "why it matters at work" line.
  - Each idea is a scheduled review item of its own.
  - Ideas are credited from exercises, project steps and mock interviews.
  - Generated end-of-module checkpoints (pass at 80%), end-of-course reviews, and "retrieve from course N" warm-ups appear in the daily session.
  - New `/skills` page: which ideas are verified, mastered or slipping, with "Drill these".
- **Today:** a daily ~15-minute session (reviews → lesson slice → re-code → recap), "done for today", a weekly review ritual, and project steps.
- **Mastery and motivation:**
  - Sure/Not sure confidence before submitting;
  - a first-try metric, mastery gate and redo queue;
  - effort-weighted XP and a streak that needs verified work;
  - skill-milestone badges (old ones kept as legacy);
  - remediation driven by miss tags.
- **Skill check and practice:** a ~15-minute adaptive placement check, and Practice modes Daily/Drill/Check/Timed.
- **Lesson page:** closed-book capstone, pretest, recap card, hint ladder.
- **Progress:** growth shown as outcomes, a review forecast, and automatic project evidence.
- **Archive:** cut or merged courses stay usable at `/archive`; the path, Today and drills skip them.

### New exercise formats and tools
- **Formats:**
  - trace the state, estimate, diff review with tagged flags, debugging-session paths, diagrams (box-and-arrow editor plus critique mode);
  - real DOM exercises (`domEx`), "write the test that catches the bug" (`testEx`), refactor-under-green (`structure` rules), "will it compile?" (`compileQuiz`), TypeScript `forbid` rules (no `any`/`as`/`!`);
  - Parsons groups for lines whose order doesn't matter, and quote-tolerant fills.
- **Mock interview mode** (`/mock`): 18 cases, clarifying-question menu, phase clock, injected follow-ups, reveal plus Mid/Senior rubric, mid-level 25-minute rounds, optional local audio.
- **Tools:**
  - `tools/mutate.mjs` (mutation smoke test), `tools/tells.mjs` (answer-length tells, both ranks plus LOW), `tools/key-ideas.mjs`, and `tools/merge-impl.mjs`;
  - item analytics and learner-code isolation;
  - validator gates for ideas, forbids and mutation hints.

### Projects (real, checked by `bf`)
- **task-api:** cumulative checks, hidden mutants, session rotation, a projects-ordering step.
- **task-web** (new): a React client for your own API.
- **inventory-api** (new): ledger, reservations, transfers, CSV import, outbox alerts, supplier webhooks, design doc.
- **ship-it** (new): real git scenarios, env config, logs and shutdown, Dockerfile and CI checks, a zero-downtime migration.
- `bf log` build log; projects in path order, linked from Today.

### Content, course by course (each course: tells fixed, weak tests fixed, an explain-back per core lesson, key ideas plus checkpoints, lesson goals)
- **Foundations (1–16):**
  - lesson 0 and a first-hour rewrite, plus testing with `node:test`;
  - AbortController cancellation;
  - TypeScript graded as types (untyped starters, typeTests, forbid);
  - node-core rebuilt on real fs/stream/http plus a Workbench module;
  - http-rest: fetch client, cookies, CORS and CSRF;
  - express-api: logging and production middleware;
  - sql-data: indexes with EXPLAIN, Postgres differences, schema design from requirements;
  - React: refs and focus, a typed API client;
  - fullstack-crud: cookie sessions and env config;
  - engineering-practice: Code design and Delivery modules.
- **Electives:**
  - auth-flows absorbed security-auth;
  - Browser & DOM and Accessible Forms moved onto a real DOM;
  - React App Architecture absorbed client-state;
  - Background Work & Live Updates absorbed realtime;
  - Third-Party & LLM APIs (deterministic fake models);
  - Postgres and ORM-output lessons;
  - testing-quality rewritten on `node:test` and Testing Library;
  - debugging sessions;
  - zone-aware dates;
  - regex trimmed to a reference;
  - **Ship It: concepts** (new, replaces 43–45).
- **Design and interview:**
  - system design with estimates, diagrams and critiques in place of formula drills;
  - **Case Library** (15 cases, hints revealed after the attempt);
  - design-follow-ups as the follow-up bank;
  - design method (55 absorbed 54);
  - Production & Evolution (58 absorbed 60);
  - **Critique this design** (new);
  - 46 "senior upgrade" items;
  - Timed Mixed Set and speaking drills;
  - **read-codebase** (new, from 53).
- **CRUD craft and reading:**
  - House API conventions lesson, multi-tenancy, date filters;
  - bug hunts no longer solvable by diffing, with fix-it twins in real React and Node, plus 43 "write the failing test" items;
  - **AI-assisted development** (new course: reviewing generated code, task briefs, test-first verification, invented APIs).

### Added 2026-11-14 (after the wave)
- **Bug hunts:** the reading-track code map no longer gives the bugs away. A code map or trace whose code mostly matches an unsolved spot-the-bug item (60% or more of its lines) stays folded until those hunts are solved, with a "Show it anyway" option (`client/src/md.tsx` `HuntSpoilers`/`spoilsHunt`, `Viz.tsx`).
- **Go deeper:** every one of the 664 core lessons in the 54 active courses has an in-depth explanation (250–700 words: the mechanism, edge cases, production practice, misconceptions, connections) behind a button under the lesson text.
  - Written by 9 Fable agents and checked by `tools/deep.mjs`.
  - Stored in `content/deep/<course>.json` and served as `lesson.deep`.
  - Case Library dives stay locked until you submit your mock answer, so they don't spoil the case.
  - New tests are in `tests/deep-spoilers.test.mjs`.

## Gate (2026-11-14, run one process at a time)
- `npm run typecheck`: clean.
- `npx vitest run`: 14 files, **300/300** pass.
- `npm run build`: clean.
- `npm run smoke`: **SMOKE PASS**.
- `validate --course <id>` for all 73 course builds: all "All content valid. ✓".
- `key-ideas --check` for all 54 idea files: valid.
- tells: 0 active courses over.
- `validate-project` for the four projects: see below.

Project validation (each run proves the reference passes every step cumulatively and the starter fails):
- task-api: valid ✓.
- task-web: valid ✓.
- inventory-api: valid ✓.
- ship-it: valid ✓.

Logs: `scratchpad\fin1\proj-*.txt`.

## Not done / open
- **Final adversarial review** (`opus55review/r2/briefs/rv3.md`, three reviewers) was not run: Opus agents hit the weekly usage limit (resets 2026-11-20). Run it before landing.
- **web-a11y-html:** the landmarks, tables and contrast lessons were not ported; they remain readable in the Archive.
- **Course order:** the order 29/31 → background-jobs (40) and 46/58 → ship-it-concepts (70) prevents some planned retrievals, so those lessons link instead.
- **Course length:** the core path is longer than before (≈80 h with reading). Consider trimming if it feels heavy.
- **Docs:** README totals, curriculum table and HANDOFF were updated only through the merge marker blocks; review the wording.
