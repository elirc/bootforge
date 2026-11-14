# BootForge council review (2026-11-12): synthesis and plan

Five Opus reviewers each reviewed one slice of the app. The slices did not overlap, and together they covered all 69 courses, 1,157 lessons, 15,037 exercises and every feature. Each reviewer took an adversarial lens. This file merges their reports, settles the points where they disagree, and orders the work. The individual reports hold the evidence (ids, counts, file:line references, and wrong answers that were graded on scratch servers):

| Report | Lens | Scope |
|---|---|---|
| `A-foundations.md` | Bootcamp instructor | Courses 1–16, plus the wave-11 work in progress |
| `B-electives.md` | Senior engineer hiring for 2026 CRUD roles | Courses 17–28 and 33–46 |
| `C-design-interview-projects.md` | Hiring manager and system-design interviewer | Courses 29–32 and 47–62, plus written grading |
| `D-crud-reading-and-bank-audit.md` | Assessment designer | Courses 63–69, the `bf` project, the visualization engine, and a scripted census of all 15,037 exercises |
| `E-features-ux-pedagogy.md` | Learning scientist and product designer | Every feature, tested hands-on in headless Chrome; a new learner's first three sessions; a 30-day returning learner |

Nothing in the app was changed. The lead re-checked every P1 below against the source before writing this.

## The verdict

All five reviewers reached the same conclusion from different directions. **The app's problem is no longer volume or the front door. It is validity.** Some of the content teaches things that are wrong. Many items can be passed without the skill they claim to measure. The retention engine reviews the wrong material and reports the wrong weak spots. And a large share of the core asks learners to transcribe or rebuild tools rather than make the judgments the job requires.

Wave 14 fixed the guided path, and its real React, TypeScript and HTTP grading is the best thing in the app. But 26 of the 69 courses never use that grading, and the one real project is not on the path. **The recommendation is to fix correctness, then the grading, then the engine, then consolidate. Add new content last, and mostly in new formats rather than more of the same.**

## 1. Things that are wrong today (P1, all verified by the lead)

| # | Problem | Where | Found by |
|---|---|---|---|
| 1 | The working-tree `async-js.json` has 3 output exercises with an empty expected value, 2 of them core. On these, the correct answer fails and an empty answer passes. | `content/build/async-js.json` (wave-11 WIP); HEAD is correct | A, D |
| 2 | Password storage is taught as `sha256(salt + ':' + password)` compared with `===`, and listed among the "rules you keep forever". | `15-fullstack-crud/api-patterns.mjs:1233`, `practice-lab.mjs`, `20-security-auth` hmac-and-salts | A, B |
| 3 | The core `safeRedirect` reference can be bypassed: `"/\t/evil.example"` is kept, and browsers resolve it to evil.example. The same guard appears in 4 courses. | `20-security-auth/classic-vulns.mjs:630` (+ interview-concepts, project-blog, crud-lists) | B |
| 4 | `deleteTask` answers 404 for another user's task and 204 for a missing one, so callers can tell which ids exist (an existence oracle). The quiz marks the project's own convention wrong. | `69-read-node/crud-api.mjs:231-236`, `quiz-status-script`, `spot-delete-unscoped` | D |
| 5 | The "strongest senior answer" on exactly-once says "record before send… a crash can duplicate". Recording first means a crash loses the email; it cannot duplicate it. | `61-design-follow-ups/correctness.mjs:708` | C |
| 6 | Written exercises pass on 90 characters of filler with every rubric box ticked, and fail an honest Mid-bar answer, even though 103 explanations say the Mid bar is a solid answer. | `gradeWritten`, `shared/written.ts` | C (E agrees) |
| 7 | Reviews pull in lessons the learner never studied, and each pass schedules more of them. One 30-day learner had 104 reviews due, 66 from unopened courses; Today said "10 due". | `server/learning.ts:93-95`, `:65` | E |
| 8 | Every flashcard rating, including "Easy", counts as assisted, and assisted counts as a miss. The "weakest skills" list is therefore all flashcard decks. | `server/db.ts:146`, `learning.ts:221` | E |
| 9 | Weak tests: 9 of 10 plausible wrong answers passed when graded (a constant `false`, mutating the input, `>=` for `>`, SQL without `ORDER BY` or with hard-coded ids, a missing transaction, a forbidden `as`). 24% of code exercises have ≤2 real tests. | Census in D §3, "Worst offenders" | D (A: `any` passes TS) |
| 10 | Safety: the server listens on all interfaces, there is no Host-header check (so DNS rebinding can reach `/api/run`), and `/api/preview` reads local files by absolute path. | `server/index.ts:510`, `engine-routes.ts` | E (known since wave 14) |

Smaller correctness items:
- The React simulator ignores the `key` on a lone child (`_viz.mjs:127`), which is a pattern the course recommends.
- One bug hunt claims a React warning that React 18 no longer prints.
- The checkout `<select>` has no options.
- C-14 lists three distributed-systems wording fixes.
- D-12: the CRUD material contradicts itself on API conventions (400 vs 422, 409 vs 412, 404 vs 204).

## 2. Findings more than one reviewer reached independently

- **The "longest option is correct" tell survived the last fix** (A, B, C, D). Picking the longest option scores 52.5% on quizzes (chance is 25%) and 67% on worked-example checkpoints (chance is 38%). Where it was "fixed", it moved: the second-longest option is correct 82% of the time in react-fundamentals. Fifteen-plus courses are at 80–100%. **The validator must check rank distribution, not just the longest option.**
- **Real projects sit off the path** (A, C, D, E). `task-api` is never offered by Today, `task-web` and `ship-it` were never built, and course 47 is now just the project's reading list.
- **Simulated where the real thing exists** (A, B, C). React patterns, client state, DOM, a11y, forms and the expenses project all use fake element trees. Git, Docker, CI and CSS are taught as pure functions.
- **The core trains transcription or tool-building, not judgment** (B, C). 60% of the elective core rebuilds tools (curry2, semver and cron parsers, a Dockerfile parser, git cherry-pick). 40–75% of the design-course core turns a formula given in the prompt into a loop.
- **The open-ended items are never core** (C, D, E). Of 3,465 core exercises: 4 written, 22 worked examples, 1 fill, 0 flashcards. "Billing: the 45-minute answer" completes without anyone giving the answer.
- **Practice labs and recall formats are filler as built** (A, C, D, E). There are 4,629 lab items (31% of the bank), mostly reformatted lesson content, that are self-rated or brute-forceable. 744 checkpoints have only two options.
- **Topics are rebuilt from scratch, not reused** (A, B, C). Retry appears in 50 courses, idempotency in 29 and backoff in 26. Closures and immutable updates are each taught three times, and the 45-minute framework three times. Text overlap is low; the duplication is structural.

## 3. Where the reviewers disagreed, and the call

| Question | Positions | Decision |
|---|---|---|
| Flashcards, fills and match: cut or keep? | D: cut back hard. E: keep as scaffolds, re-weight XP. A: keep the recall decks as a review pool. | **Keep flashcards, but only as a per-card FSRS deck drawn from completed lessons.** Delete text-mode vocabulary fills and two-option checkpoints. Keep one match exercise per lesson only where discrimination is the skill. |
| What a lesson's core should be | E: ≤4 items, ≤2 code. A: faded steps → fill → code. C: the written/mock answer is core in design tracks. E: add an explain-back slot. | **One core template: one worked or faded step, one retrieval item (quiz or output), 1–2 code items, one explain-back.** In design tracks, a written, diagram or mock item replaces the second code item. Make room by dropping duplicate code items, so the median lesson gets shorter, not longer. |
| Course count | B: 26 electives → 14 + 2 references. C: 20 → 11 + 3 projects. A: keep 16, restructure inside them. | **Accept B's and C's maps.** The catalog goes from 69 to about 50 courses, 3 reference modules and 4 real projects. The bigger change is the core: B estimates the elective core falls from 1,402 to about 800, and C estimates the design core falls from 1,077 to about 550, with about 150 of those becoming written, diagram or mock items. |
| An LLM in a local-first app? | C and E: optional feedback on written answers, code review and mocks. | **Yes, strictly opt-in.** The API key comes from an environment variable. Send only the prompt, the answer and the rubric. The LLM never marks mastery on its own; tests and self-assessment remain the record. Everything must work offline without it. Confirm current model pricing before building (E's estimate is in its report). |
| Course 53 code-reading | C: move it into the reading track. D: the reading track needs more production. | Move 53's strategy modules into the track as `read-codebase`, drop its tracing module (66 covers it), and rename the id, which collides with the track id. |
| The wave-11 work in progress | A gives a per-file verdict. | **Restore `async-js.json` from HEAD now.** Salvage about 12 lessons into their owning lessons: await-pitfalls, AbortController cancellation, conversions, modern array methods, unknown-and-any, `as const`, error causes, and a few others listed in A §3. Drop the rest and archive the w11 plans. *This needs your go-ahead.* |

## 4. What to remove

**Courses**
- Cut: functional-patterns (23) and project-blog (49). Fold design-patterns (26) into a "Code design" module.
- Merge:
  - security-auth + auth-flows → Web Security & Auth
  - realtime-events → background-jobs
  - client-state + react-patterns → React App Architecture
  - dom-browser, web-a11y-html and forms-ux → Browser & DOM, and Accessible Forms
  - node-tooling + deployment-ops → Ship It
  - algorithms → interview-coding
  - 30, 32, 54 M5 and 62 → one Case library, with 61 as its follow-up bank
  - 54 + 55 → Design interview method
  - Split 60: M1 becomes "Critique this design"; the rest merges with 58.
- Demote to reference: regex-text, css-layout, git-workflow (git gets a real-git lab instead).
- Course 47 becomes the task-api project's lesson pack.

**Bulk content**
- Move the practice labs (4,629 items) out of the course outline into the review pool.
- Collapse the 28 systems-view lessons (about 530 items) under "Going further"; the system-design track owns that topic.
- Remove two-option checkpoints, text-mode vocabulary fills, cross-course copies (D lists them), and trivia cores such as the http-rest status-text table and DDL dictation.

**Features**
- Practice "Anything" mode. Fold "Due reviews" and "Refresh solved" into Daily.
- Volume badges (solves and XP counts).
- The manual project-evidence form (project steps record evidence instead).
- Concept "42/872" skill cards.
- "Weakest skill" on Today, until #8 is fixed.

## 5. What to fix (beyond §1)

**Validator gates** (each stops a class of bug from coming back):
- empty AUTO outputs;
- option-length rank: correct option strictly longest ≤35%, and in the top two by length ≤65%, per course, for both quizzes and checkpoints;
- **a mutation smoke test**: auto-generated wrong answers (a constant return, mutated frozen inputs, flipped comparisons, SQL without `ORDER BY`, a removed transaction) must fail;
- `any`, `as` and `!` rejected from the syntax tree when an exercise declares `forbid`;
- a "core uses a concept first taught later" check;
- Parsons `groups` for independent lines;
- quote-style equivalence for fill answers.

**Engine** (E):
- Review candidates only from completed lessons, with no cascade, plus a one-time cleanup of the existing queue.
- Weak skills ranked by verified first-try failures.
- Resume is set on submit only, and "Next" and "Stretch" follow the goal path.
- Uncapped expanding intervals, retirement of mastered units, and true due counts.
- A first-try metric and a mastery gate: copied or revealed items are queued as blank-editor redos.
- XP weighted by effort (code ≥ 2× interactive formats), and a streak day requires a verified pass.
- The skill check becomes an adaptive placement check of about 15 minutes per course (today it is about 95 minutes).

**Content sweeps:**
- Rewrite the tells in about 2,400 items, batched per course.
- Fix the survivors of the mutation test.
- Add decoy edits to `hunt()`, and show the code map only after the hunts, so the 85 hunts that can be solved by diffing need reasoning again.
- Write a house API-conventions page, linked from every CRUD lesson.
- Rewrite the first hour of course 1 and add a "how exercises work" lesson 0.
- Make node-core use real `fs`, `stream` and `http`.
- Add `typeTests` and untyped starters to ts-basics and ts-apps.
- Re-tier the elective core toward diagnose, decide and use-correctly.

**Projects:**
- `bf check` re-runs all earlier steps.
- Step 9 adds unannounced mutants and reports a score.

## 6. What to add

### New features (ranked)

1. **A per-item FSRS scheduler** for flashcards first, then every reviewable item. About 200 lines of local JS.
2. **A daily ~15-minute session as Today's main button:** due reviews, then a slice of the next lesson, one blank-editor re-code, then a recap and "tomorrow you start with…".
3. **Spaced re-coding:** the same prompt and tests in an empty editor on day 1, 7 and 30, as the default review for code skills. All the data already exists.
4. **Projects on the path:** Today offers task-api after courses 10–11. Then build **task-web** (a React client for the learner's own API, the first place frontend meets backend), **inventory-api** (from 48), **expenses-web** (from 50), and **ship-it** (real git, Dockerfile and CI files, replacing simulated 43–45).
5. **Mock interview mode:** a 45-minute clock with phase budgets, clarifying questions whose scripted answers reveal hidden requirements only when asked, follow-ups injected from course 61, then reveal and rubric. Lessons stop printing the answer outline before the mock.
6. **A diagram exercise type:** boxes and arrows saved as the JSON graph shape that 59 and 60 already analyze, graded by graph rules. Used for mocks and for "critique this design".
7. **Optional Claude feedback:** on written answers against the rubric, as a review of passing code, as a Socratic hint ladder, and as a mock interviewer. Opt-in, offline-safe.
8. **Item analytics:** first-try pass rate, time and hint use per item, flagging items nearly everyone passes or nearly nobody passes. Build it before real use begins.
9. **`domEx`** (HTML plus script in jsdom with Testing Library), so the browser, a11y and forms courses become real.
10. **A weekly review ritual, error-pattern remediation driven by the miss tags, and a build log** generated from project steps and git commits.

### New exercise formats and teaching methods

Most of these reuse machinery that already exists:
- **Trace the state:** hide variables at 2–3 steps of an existing trace and grade what the learner types.
- **Write the test that catches this bug:** every `hunt()` variant already has a buggy and a fixed version.
- **Fix what you spotted:** a `fixEx` twin for each hunt, graded in real React or Node. read-react currently has 0 code exercises.
- **Review a diff with inline flags,** graded on precision and recall against planted issues. This is the AI-era review skill.
- **Estimate:** a number within a tolerance band, followed by "what does this number decide?". Replaces formula transcription.
- **Refactor while keeping the tests green, ordering a debugging session (branching), and "will it compile?"** (graded by the type checker).
- **Confidence before reveal:** a confident miss schedules an earlier review.
- **Explain-back** as a core step, with an optional pretest and a closed-book capstone.
- **Worked-example fading** (steps → fill → code), with experienced learners skipping ahead.
- **Generate, then compare, then contrast mid and senior answers** in design.
- **Interleaved mixed drills**, drawn only from completed lessons.

### New content (gaps for 2026)

- **AI-assisted development** (new course in the code-reading track): review plausible generated diffs with seeded bugs, write precise task briefs, verify with tests, catch hallucinated APIs. There are 0 exercises on this today, and every reviewer who looked at relevance ranked it first.
- **LLM features in CRUD apps** (in api-integrations): streaming parsers, structured-output validation, timeouts and cost caps, prompt-injection boundaries, all against a deterministic fake model.
- **Foundations gaps:**
  - a "Workbench" lesson (git, npm, `.env`, `--watch`, `--inspect`);
  - a fetch client;
  - cookies, CORS and CSRF;
  - writing tests with `node:test`;
  - indexes and `EXPLAIN`;
  - React Router;
  - React 19 forms and `useOptimistic`;
  - `Intl`;
  - semantic HTML forms before React.
- **Electives:**
  - Postgres in practice;
  - reading ORM-generated SQL;
  - zone-aware dates (Intl output was verified deterministic on Node 22);
  - CSP, SSRF and prototype pollution;
  - Playwright and RTL test-writing.
- **Interview:**
  - an API and data-model design round for mid-level roles;
  - estimation sets;
  - "critique this design" diagrams;
  - a project-story builder.
- **Upgrades:** the grader moves to React 19 and Express 5.

## 7. Must not be cut (consensus)

- **The CRUD craft track (63–65).** Every reviewer who looked at it rated it the best content in the app.
- **Real grading:** Express over loopback HTTP, React with Testing Library, react-ts `typeTests`, SQL on real `node:sqlite`, and compiler-graded TS fixes.
- **The `bf` + task-api project,** including step 9's mutation testing of the learner's own tests.
- **The backend electives:** background-jobs, api-integrations, data-access, sql-advanced, files-streams and auth-flows.
- **57 Distributed Data** (accurate, interview-grade), **31 System Design for CRUD**, the model answers and rubrics in 55–62, and the PR design reviews in 29–32.
- **Build-time traces and the `spotFix`/`hunt` guarantee** that every stated symptom is backed by a real run. The simulator matched real React in 57 of 68 runs; no difference contradicted a claim learners can observe.
- **The Today → one click → exercise loop,** the lesson workspace, `optionOrder` (served answer positions are unbiased), backup, export and import, and the command palette.

## 8. Order of work

| Phase | Contents | Size |
|---|---|---|
| **0. Hotfixes** | §1 items 1–8 and 10, the simulator key fix, the wording fixes, the conventions page. Decide on the wave-11 work. | Small; about a day |
| **1. Assessment validity** | Validator gates (§5), then the tell rewrite and the mutation-survivor sweep course by course; hunt decoys; TS `forbid` enforcement | Medium; the sweep is about 2,400 item edits |
| **2. Retention engine and daily loop** | FSRS, blank-editor re-coding, the daily session, mastery gate, effort XP, placement check, labs into the review pool | Medium |
| **3. Structure** | Catalog consolidation (§4), the core template with explain-back and fading, the elective re-tier, projects on the path | Large |
| **4. New capability** | task-web, ship-it, inventory-api; mock mode, diagram and estimate types; new formats; optional Claude feedback; AI-assisted development and LLM courses; foundations gaps | Large |

Phases 0 and 1 make the numbers trustworthy, and the item analytics feature (§6) should land before real use starts, so Phase 3's cuts can later be checked against data.

## Decisions for you

1. **Wave-11 work:** accept reviewer A's salvage list and drop the rest? (Restoring `async-js.json` from HEAD is the urgent part.)
2. **Catalog consolidation:** about 69 → 50 courses. Should cut and merged courses be deleted, or archived as reference?
3. **An optional Claude API integration:** yes or no, and which uses (written feedback, code review, hints, mock interviewer).
4. **Server default:** bind to `127.0.0.1` unless `--lan` is passed? This drops phone access over Wi-Fi unless you opt in.
5. **New dependencies:** a YAML parser for ship-it config grading, and React 19 / Express 5 grader upgrades.
