# 03 — Content spec

The curriculum does not need more exercises. It needs a smaller required path, cleaner items, and work
that looks like the job. Items are ordered by value. Authoring rules in `content/CONTENT_GUIDE.md` still
apply to everything; add a section there for each new convention introduced below.

Standing rule for every content change: regenerate and validate only the touched course
(`node tools/generate.mjs --course <id>` then `node tools/validate.mjs --course <id> --concurrency 2`,
look for `All content valid. ✓`), and never change an existing exercise **id** (progress, submissions,
reviews and drafts are keyed by it). Changing a title, prompt, options or hints is safe.

---

## C1. Core sets (pairs with UI spec U1)

The default tier rule in the generator gets a learner most of the way. Then hand-tune the courses people
actually start with:

1. For courses 1–16, 63–65 and 66–69, review each lesson's generated core set and override with explicit
   `tier: 'core'` where the default is wrong. A good core set for a concept lesson:
   - one retrieval item on the key idea (quiz),
   - one read-and-predict item (output or spot),
   - two or three code exercises that build on each other and end at the lesson's main skill,
   - together doable in 10–15 minutes.
2. The `warmup-bridge` lesson that opens courses 2–15 is a prerequisite check. Mark it so the UI can
   present it as "Warm-up: check you are ready" (2–3 core items), not as a normal lesson.
3. The `systems-view` lesson that closes each course (18–20 exercises, system-design flavoured) is
   enrichment for most learners. Make its exercises `extra` and label the lesson "Going further" on the
   course page, except in the system-design and architecture tracks.
4. `practice-lab` modules stay as they are and become optional drills.
5. Record the resulting numbers in the handoff: core exercises and estimated hours per course.

---

## C2. Fix the quiz length tell (1,121 of 1,603 quizzes)

The correct option is strictly the longest in 70% of quizzes; in fifteen courses it is 90–100% (list in
`01-findings.md`). The guide's own rule is "no more than about a third".

Method, per course (`content/src/NN-<id>…`):

1. List offenders with a script (logic is in `fable52docs/content-audit.cjs`; extend it to print ids).
2. For each offending quiz, edit the **distractors**, not the answer: make at least one wrong option as
   long and as specific as the right one (a plausible mechanism stated in full, a correct statement
   about a different API, the right idea with the wrong condition). Do not pad with filler words, and do
   not shorten a correct answer in a way that makes it less precise.
3. Re-read the quiz explanation afterwards; it must still be true and must not refer to option length or
   position.
4. Target ≤ 35% per course. Do not touch `answerIndex` (options are shuffled at serve time by
   `optionOrder`, so position is not a tell).
5. The same check applies to the `options` inside `steps` checkpoints (wave 12 measured 5 of 55 in the
   CRUD track; measure the rest).
6. Turn on the validator rule from `04` §E6 when done.

This is mechanical and parallelizes by course. It is a good job for cheaper agents with a strict brief
and a reviewer sampling 10%.

---

## C3. Real titles for 3,232 exercises

"Recall" (1,363), "Quick check" (1,355) and "Predict the output" (514) are helper defaults. They make the
exercise rail, search, review queue and practice strip useless.

1. In `content/src/_lib.mjs`, change the default for `quiz`, `outputEx` and `flashcard` when no title is
   given: derive one from the content.
   - flashcard: the front, trimmed to its first clause, max 60 characters ("What does Big-O describe?").
   - quiz: the first sentence of the prompt without code fences, max 60 characters; if the prompt opens
     with boilerplate ("What happens when you run:"), use the slug humanized ("quiz-const-reassign" →
     "Const reassign").
   - output: the slug humanized, prefixed "Predict: " ("Predict: combined tiers").
2. Regenerate everything course by course and check that titles within a lesson are unique (validator
   rule in `04` §E6).
3. Hand-fix the worst results in courses 1–16 (the derived titles will be serviceable, not good).

Related: 577 output exercises share the prompt "Read the code below and predict exactly what it prints."
That is fine as a prompt; the title carries the identity.

---

## C4. Lesson and course framing

1. **Course metadata** (shown on the Path page and course page): for each of the 69 courses add
   - `summary`: ≤ 20 words for the card (today's descriptions run to a median of 61 words, max 167);
   - `outcomes`: 3–5 lines starting with a verb ("Paginate a list endpoint with a stable cursor");
   - `prerequisites`: course ids. Take the core graph from `report/02-learning-path.md`; for other tracks
     use the "take after" notes in that report and in `shared/tracks.ts` help text.
2. **Lesson openers.** Add one line under each lesson title: "After this lesson you can …". Store it as
   an optional `goal` string on the lesson (`lesson(id, title, explanation, exercises)` in `_lib.mjs`
   takes positional args; add an options object as a fifth argument rather than changing the order).
   Start with courses 1–16.
3. **"Where you will see this"** box in core lessons: two or three sentences tying the concept to CRUD
   work (the handler, query, or component where it shows up). Many lessons already do this in prose; make
   it a consistent, skimmable block. Courses 1–7 first, since those are the most abstract.

---

## C5. Real React content (needs engine E2)

Rewrite the practice in the React courses around real components. Keep the existing plain-JS exercises as
`extra`.

| Course | New core exercises (`componentEx`, queried by role/label) |
|---|---|
| 12 react-fundamentals | elements-and-jsx: render a profile card from props. components-and-props: `Badge` with a default prop. composition-and-children: `Card` with a title and children. conditional-rendering: loading / empty / list states. rendering-lists: a list with stable keys and a filter prop. events-and-updates: counter, toggle. controlled-forms-logic: a controlled input with validation message and disabled submit. |
| 13 react-state | usestate-semantics: two updates in one handler (functional update). immutable-updates: toggle and remove in a todo list. reducers: a `useReducer` cart. derived-state: a filtered, sorted list with no duplicated state. effects-thinking: sync `document.title`. cleanup-and-lifecycle: an interval that is cleared on unmount (injected timer). fetch-lifecycle: load data from an injected `fetcher`, show loading and error, ignore a stale response. lifting-state: two inputs sharing state through a parent. |
| 14 react-ts (`tsx`, with type checking from E1) | typed props with a discriminated union; a generic `List<T>`; typed event handlers; a typed reducer. |
| 37 react-patterns | a custom hook (`useToggle`, `useDebouncedValue` with injected timer) tested through a tiny host component; compound components; an error boundary. |
| 68 read-react | bug-hunt fixes graded against real React in addition to the simulator-based traces. |

Each lesson gets two to four of these as its core code exercises. Add a "Preview" for every one. Also add
a test-writing variant in course 19 (testing-quality): the learner writes Testing Library assertions for a
given component, graded against a correct and a broken implementation (the pattern the existing
test-writing drills use).

Check the React simulator used for traces against real React for each pattern touched (the handoff lists
this as never done).

---

## C6. TypeScript content that uses the type checker (needs engine E1)

1. After the rollout in E1, the 360 exercises in ts-basics and ts-apps start enforcing types. Re-read the
   prompts of the core ones: where a prompt says "typed" or names a signature, the tests should now
   actually require it. Add `typeTests` lines that pin the exported signature where it matters.
2. Add type-level exercises (`typeEx`), two or three per lesson as core or challenge, in:
   - ts-basics: annotate a function so given calls compile and a bad call does not; narrow a union so a
     function body compiles; model a record with optional and readonly fields.
   - ts-apps: write a generic `pick`; a discriminated union with an exhaustive `switch`
     (`never` check); `Partial`/`Pick`/`Omit` for a PATCH DTO; infer a type from a validator; branded ids.
   - react-ts: props that forbid invalid combinations.
3. Add "fix the type error" debugging exercises: given code with a real compiler error message in the
   prompt, change the code (not add `any` or `as`) so it compiles. Use `typeTests` to reject `any`
   (`Expect<Equal<…>>` on the result type).

---

## C7. Real projects (needs engine E4)

Three projects, built in order, replacing the role the four simulated "Guided project" courses play
today. Keep those courses as optional drill material and link each project step to the lessons that
teach it.

1. **`task-api`: Task tracker REST API.** Express + `node:sqlite`, about 10 steps: project setup and a
   health route; schema and migrations; create and read; validation and error format; update with PATCH
   semantics and optimistic concurrency (`version`); delete and soft delete; list with filters, sorting
   and cursor pagination; auth with sessions and ownership checks; tests the learner writes with
   `node:test`; a README with curl examples. The domain model in course 47 (project-task-api) is the
   blueprint.
2. **`task-web`: React front end for it.** Vite + React + TypeScript, about 10 steps: scaffold and
   fetch the list; loading, empty and error states; create form with validation; edit with optimistic
   update and rollback; delete with undo; filters in the URL; pagination; login; component tests with
   Testing Library; production build served by the API. Checks run the learner's component tests and a
   few jsdom checks of their own.
3. **`ship-it`: make it production-shaped.** Structured logging and request ids; config from the
   environment with validation; a Dockerfile (check: file lints and the image definition has the required
   stages; do not require Docker to be installed); a CI workflow file that runs lint, typecheck and
   tests; a seed script; rate limiting on login. Checks are static where the tool may be missing.

Authoring rules for steps: each step states the goal, the acceptance criteria as a checklist (mirroring
the check file), and "if you are stuck" pointers to specific lessons. Steps take 20–45 minutes. The
reference `solution/` must pass every check; the validator proves it.

These projects are also where topics that cannot run in the sandbox get covered: package scripts, Vite,
environment files, real HTTP clients, git workflow (ask for a commit per step; the check can read
`git log` in the workspace).

---

## C8. "Work in an existing codebase" tickets

For a working developer the common task is changing code someone else wrote. 84% of code exercises start
from an empty stub and the median solution is 9 lines.

Add a ticket format: the starter is a working 60–150 line module (or several files with engine E5), the
prompt is a ticket ("Add `archivedAt` filtering to `listTasks`; archived tasks are hidden unless
`includeArchived` is true; do not change the response shape"), and the tests cover the new behaviour
**and** the existing behaviour (regressions fail). Variants: add a field end to end; fix a reported bug
from a failing test and a log excerpt; refactor without behaviour change (tests stay green, plus a
structural check such as "no function longer than 30 lines" computed from the source); review a diff and
then fix what the review found.

Where: 3–4 per course in the CRUD feature craft track (63–65) and fullstack-crud (15), as `challenge` or
core-final exercises; `format: 'project'` or a new `format: 'ticket'` (add to `EXERCISE_FORMATS` in
`_lib.mjs`, `ExerciseFormat` in `shared/types.ts`, and `FORMATS` in `ExercisePanel.tsx`).

The existing `hunt()` helper in `content/src/_reading.mjs` (one base file plus single-edit bug variants)
is a good base for the bug-fix variant.

---

## C9. Visualizations where they teach the most

Only 35 of 1,156 lessons have a visualization, all in the code-reading track, although the trace engine
works for any JS/TS snippet. Add a `traceViz` (and where useful an `annotateViz`) to the worked example of
these core lessons, where watching state change is the lesson:

- js-fundamentals: `scope-basics` (closures over a loop variable), `accumulator-patterns`.
- arrays-objects: `reduce-and-sort` (accumulator per step), `immutability-patterns` (aliasing versus
  copy), `nested-data`.
- functions-deep: `closures`, `function-factories`, `recursion` (call stack), `this-and-methods`.
- async-js: `the-event-loop` (microtask versus timer order), `promise-chaining`, `async-await`,
  `parallel-vs-sequential` (virtual clock), `error-handling-async`.
- errors-modules: `throwing-and-catching` (unwinding), `closures-for-encapsulation`.
- node-core: `events`, `streams-concepts`.
- express-api: `middleware-chain` (order of `next()` calls).
- react-state: `usestate-semantics`, `effects-thinking`, `cleanup-and-lifecycle` (with `react: true`).

`traceViz` is async and runs the snippet at build time; lesson modules that use it must `await` it (see
the header comment in `content/src/_viz.mjs` and the read-* courses for the pattern). Every note in a
trace must be checked against the recorded steps, as wave 13 did.

---

## C10. Hints and explanations

- 2,819 code exercises have exactly one hint. For core and challenge code exercises give two or three
  progressive hints: (1) restate the approach, (2) name the method or structure, (3) show the shape of the
  key line without the full answer. Extras can stay at one.
- 690 quizzes have no hints. That is acceptable for quizzes; for core quizzes add one hint that points
  back to the relevant paragraph of the lesson.
- Explanations for code exercises say why the reference works. For core exercises add one sentence on the
  most common wrong approach and why it fails (many tests already target it).

---

## C11. Gaps in topic coverage (decide with the user; projects cover several)

Not present, or present only as simulations, and relevant to a CRUD web developer in 2026:

| Topic | Suggested vehicle |
|---|---|
| A full-stack React framework (routing, server rendering, server actions, data loading) | A short conceptual course plus a fourth project; cannot run in the sandbox |
| An ORM / query builder and real migrations tooling | Project step in `task-api` (optional branch) plus read-and-predict lessons on generated SQL |
| PostgreSQL specifics (the courses use SQLite): types, `RETURNING`, JSONB, indexes, `EXPLAIN` | Conceptual lessons with output/quiz items; note the SQLite differences explicitly in sql-data and sql-advanced |
| Component and end-to-end testing in practice | C5 test-writing items; project `task-web` |
| CSS in practice (the css-layout course is plain-JS simulations) | Preview-based exercises once E2's iframe exists: the same sandbox can render HTML/CSS and check computed layout with jsdom only loosely, so prefer visual self-check plus a rubric |
| Working with AI coding tools: reviewing generated code, writing a precise task brief, verifying a change | A module in the code-reading track: "review this plausible generated diff" using `spotFix`/`hunt`, with subtle bugs (off-by-one in pagination, missing ownership check, unhandled rejection) |
| Git in practice | Project steps (commit per step, a rebase exercise in the workspace) |

Do not start these before phases 1–4 of the plan are done.

---

## C12. Housekeeping

- **Wave-11 WIP**: user decision (see README). If salvaging, a lesson is kept only if its course
  validates with it and it fits the core/extra scheme; the unfinished rest goes.
- Rename course 53's title (see UI spec U10).
- `content/CONTENT_GUIDE.md` says concept tags should be on 40–70% of exercises; recent tracks are at
  80–100%. Either relax the guide or stop tagging everything; a tag on everything carries no information
  for cross-course reviews.
- The practice-lab "Recall Deck" flashcards move to per-card scheduling (UI spec U8); no content change
  needed beyond titles (C3).
- Update `README.md` curriculum table and totals to state core versus total counts.
