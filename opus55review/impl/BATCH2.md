# Batch 2: content groups (read BRIEF.md first)

Batch 1 built the new tools and formats. Before starting, read the batch-1 notes in `opus55review/impl/`:
`v-grader.md/.json` (`domEx`, `testEx`, `compileQuiz`, `forbid`, `structure`, `tools/mutate.mjs`; survivors in
`impl/mutants/<course>.json`), `f-formats.md/.json` (`trace`, `estimate`, `review`, `branch`, Parsons `groups`, fill
quotes), `m-mock.md/.json` (`diagramEx`, `/mock`), `e2-daily.md` (core-set rules in `tiers-core.mjs`), `p-projects.md`
and `p2-projects.md` (task-web, inventory-api, ship-it). If a tool you need is missing or broken, work around it and
note it; do not edit files outside your group.

## Every group does this for every course it owns
1. **Course-specific findings** from the reviewer reports (ids listed per group below). Fix every P1/P2; P3 where cheap.
2. **Answer tells**: `node tools/tells.mjs --course <id> --list` → rewrite until the course is within limits.
   Worked-example checkpoints get 3+ options.
3. **Weak tests**: fix every real survivor in `impl/mutants/<id>.json` by adding the missing test case (or freezing
   inputs with `pureFnEx`-style deep-freeze where the prompt says "do not mutate"). Re-run
   `node tools/mutate.mjs --course <id>` and record before/after counts. Mark true equivalent mutants in your notes.
4. **Core shape** (README §3 decision): per core lesson, the core is one retrieval item (quiz/output), 1–2 code items,
   and **one explain-back**: a short `written` item ("In 2–3 sentences, explain …", 2–3 rubric bullets, a model
   answer of about 200–350 characters), marked `tier: 'core'`. Where the lesson has a worked example (`steps`), mark it
   core too and keep the core at 5 items or fewer. Remove duplicate core items (near-identical solutions). Design and
   interview courses: the lesson's written/diagram/mock item is core instead of a second code item (C-03).
5. **Practice labs and optional mass**: delete text-mode vocabulary fills and cross-course copies (D §3 lists),
   fix Parsons puzzles with several valid orders (`impl/parsons-swappable.txt`; use `groups` or merge lines),
   trim each `systems-view` lesson to at most 8 exercises (keep the best), keep flashcards (they become the FSRS deck).
6. **New formats where they fit** (prefer them over adding more of the same): `trace` after a tricky output item,
   `review` for PR-review style items, `testEx` where the skill is testing, `estimate` for numbers, `diagram` for
   design, `domEx` for browser code, `compileQuiz` / `forbid` for TypeScript, `branch` for debugging.
7. **Lesson goals** for every core lesson, plus course `summary`/`outcomes`/`prerequisites` for new or changed courses,
   in your JSON `meta`. Set `track` in specs of courses 17–28 (B-14) if you own them.
8. Gate per course: generate → validate "All content valid. ✓" → `tells.mjs` no OVER → `mutate.mjs` survivors
   recorded. Report per-course before/after: exercises, core count, tells, survivors.

Archiving: list archived courses in your JSON `archive` (reason, replacedBy). Do not edit `content/archive.json`.
Reserved new course orders are given per group; a new course needs `id`, `order`, `track`, `title`, `description`.

## Groups

**c01: courses 1–3** (js-fundamentals, arrays-objects, functions-deep). A-05 (lesson 0 "How exercises work",
first-hour rewrite, const/let predict-and-fix core, a thread artefact such as a cart receipt), A-12 (one owner per
mechanism: closures, makeAdder, once, immutable updates; later repeats become labelled "retrieve from course N"
warm-ups or are cut), A-17, `Intl.NumberFormat` for money in strings, `node:test` + assert test-writing lesson in
functions-deep (A-07), generators/iterators from functional-patterns (B CUT) as extras in functions-deep.

**c02: courses 4–5** (async-js, errors-modules). A-13 (errors-modules: cut closures-for-encapsulation; keep dates and
regex basics short as extra, the electives own depth; error causes `new Error(msg, { cause })`; ESM exercises
that are not trivia), AbortController/`AbortSignal.timeout`/`AbortSignal.any` as core cancellation (A-15; the wave-11
draft is gone, write fresh), an "await pitfalls" lesson (floating promise, forEach+async, sequential awaits in a loop).

**c03: courses 6–7** (ts-basics, ts-apps). A-04 (`forbid: ['any','as']` on core TS items, `typeTests` with
`Expect<Equal>` and `@ts-expect-error` on every core code item, untyped starters so learners write the types),
A-10 (ts-apps modeling: keep discriminated unions here; make runtime-validation/api-types lessons self-contained or
mark them "after course 9/11" in goals; do not move files across courses), `compileQuiz` items, `unknown` vs `any`,
`as const` vs enum, `satisfies`.

**c04: courses 8–9** (node-core, http-rest). A-08 (node-core rewritten around real Node: `fs/promises` JSON store with
atomic write+rename in a temp dir, `stream.pipeline` over a real file with a line splitter, `http.createServer` before
Express, SIGTERM graceful shutdown, `node --test`; cut `async-node`), a **Workbench** module in node-core (git basics as
concepts, npm and package.json scripts, `.env`, `node --watch`, `node --inspect`), A-14 (http-rest: cut status-text
table and pick-* trivia, add "pick the status for these scenarios"), A-07 (http-rest: fetch client with `response.ok`,
JSON errors, `AbortSignal.timeout`, retry on 429/503; cookies HttpOnly/SameSite; CORS preflight; CSRF).
Note: exercises must stay deterministic and Windows-safe; `fs` work goes in `os.tmpdir()` subfolders created and
removed by the test.

**c05: courses 10–11** (express-api, sql-data). A-09 (Express 5 async error forwarding as a concept item; grader stays
Express 4), A-14 (sql-data schema-design: requirements paragraph → schema, graded by behavioural probes), indexes and
`EXPLAIN QUERY PLAN`, a "Postgres differences" note (identity columns, `timestamptz`, `ILIKE`, `RETURNING`), API tests
over real HTTP the learner writes (`testEx` where possible), D worst offender `where-age-over`.

**c06: courses 12–14** (react-fundamentals, react-state, react-ts). A-03 (react-fundamentals second-longest tell), cut
about half of the ~150 simulated element-tree drills in react-fundamentals (keep the real-React core), React Router
basics as real components where the grader allows (MemoryRouter is in react-router-dom, installed), React 19 APIs
(`useActionState`, `useOptimistic`, form actions, ref as prop) as concept/quiz items only (grader is React 18),
TanStack Query concept lesson, the react-ts banner repetition (A-17).

**c07: courses 15–16 + design-patterns (26)**. A-02 is done (scrypt); A-06 (fullstack-crud capstone: point the core at
the real projects: task-api and task-web steps via lesson text and links; demote the "simulated" capstone drills to
extra; real assemblies `make-api-sqlite`/`final-boss` become core challenges), add one HMAC-signed token exercise,
engineering-practice: link its "projects" lesson to `bf` projects; add a **Code design** module (DI, adapter,
strategy, state machine) taken from design-patterns (26); archive design-patterns (its repository/UoW goes to c12).

**c08: Web Security & Auth** (security-auth 20 + auth-flows 38). B-07 merge: extend auth-flows in place (best
content, real scrypt/OIDC) with security-auth's validation/escaping, CSRF/redirects/rate limits, authz/IDOR; archive
security-auth. Add CSP (as second layer after escaping), CORS, SSRF in webhooks/uploads, prototype pollution, passkeys
concept (B-12). Keep the phase-0 fixes (scrypt, timingSafeEqual, control-character redirect rule). B-16 nits.

**c09: Browser & forms** (web-a11y-html 28, dom-browser 34, forms-ux 35). B-04/B merge: dom-browser becomes
**Browser & DOM** on real jsdom (`domEx`: events, delegation, safe rendering, fetch/abort, history routing) and absorbs
a11y escaping/keyboard; forms-ux becomes **Accessible Forms & UX** graded with `getByRole`/`getByLabelText` and absorbs
a11y forms/ARIA/labels; archive web-a11y-html. Keep forms-ux's UX judgement content (B §6). Fix
`spot-guard-never-released` (B-16).

**c10: React App Architecture** (client-state 36, react-patterns 37). Merge into react-patterns in place on real
components (componentEx/jsdom): custom hooks, context, compound/controlled components, server-state cache, optimistic
UI, error boundaries, Suspense concepts, React Compiler notes (B-13: reframe manual memo drills as "why the compiler
memoizes and when it bails out"), an RSC/server-actions concept module; archive client-state.

**c11: Background work & integrations** (realtime-events 27, background-jobs 40, files-streams 41,
api-integrations 42). Merge realtime into background-jobs in place (drop realtime's job-queue rebuild, keep SSE,
reconnect/backoff, presence; B-07); archive realtime-events. files-streams: trim image-metadata trivia. api-integrations:
fix the "fetch waits forever" claim (B-16), add **LLM features in CRUD apps** (4 lessons against a deterministic fake
model transport: streaming response parser, structured-output validation, timeouts/retries/cost caps, prompt-injection
boundaries: model output never picks SQL, URLs or permissions). SSRF defence for user-supplied webhook URLs.

**c12: Data & performance** (sql-advanced 21, api-design 24, performance-caching 25, data-access 39; plus big-O,
indexing and accidental-quadratic items rescued from algorithms 18, already archived). sql-advanced: **Postgres in
practice** module (`RETURNING`, JSONB, `ON CONFLICT`, partial indexes, reading `EXPLAIN`, SQLite differences; taught as
reading/prediction since the sandbox is SQLite). data-access: **reading ORM / query-builder output** (predict the SQL
Drizzle/Kysely/Prisma would emit, spot N+1 in ORM code) and absorb repository/unit-of-work from design-patterns 26.
api-design: trim the 12 slugs duplicated with fullstack-crud and the 6 with http-rest; drop the fifth hand-built
validator. performance-caching: drop LRU/shared-cache implementations to extra; fix `is-storable` (B-16). D worst
offender `never-ordered-products`.

**c13: Testing, debugging, dates, regex, CSS** (testing-quality 19, debugging-craft 46, dates-formatting 22,
regex-text 17, css-layout 33). testing-quality rewrite (B-10): `node:test` (describe/it, `mock.fn`, `mock.timers`),
RTL test-writing against components (`testEx`), HTTP + SQLite integration tests, Playwright as concepts; keep
mutation-graded test writing. debugging-craft: keep tickets, cut the stack-frame parser to extra, add `branch`
debugging sessions and log/incident replays. dates-formatting rewrite to zone-aware `Intl` with explicit `timeZone`
(B-08 verified deterministic on Node 22; 6–8 lessons: user's "today" in their zone, DST-safe recurring events,
date-only vs instant fields, storing an IANA zone, `RelativeTimeFormat`, Temporal preview as concept). regex-text: trim
in place to a 4-lesson reference module (validate, extract, replacer functions, anchors/ReDoS review). css-layout:
archive (reason: layout cannot be practised honestly with pure functions; concepts remain readable there).

**c14: Ship It concept course** (git-workflow 43, node-tooling 44, deployment-ops 45). Build one course
**Ship It** (reserved order 70, track `tooling`) from the strongest concept/spot/quiz items of all three (B-09: keep
mental-model quizzes like `spot-copy-before-install`, `spot-boolean-env`, `spot-caret-zero`,
`quiz-which-steps-rebuild`), each module ending with a pointer to the matching step of the real `ship-it` project
(p2-projects). Tool-building cores (semver/dotenv/Dockerfile parsers, cherry-pick simulators) are not carried over.
Archive 43, 44, 45.

**c15: System design core** (system-design-fundamentals 29, system-design-crud 31). C-04 (replace spec-transcription
code drills with `estimate` items and decision/critique items; keep real engineering drills), C-14 #1 already fixed,
make the PR design-review writtens core (C §6), add diagram items (`diagramEx`) and 6–8 "critique this design" diagram
items with planted flaws (C R17) to 29. Course 31: keep whole; add written/diagram core per lesson; fix tells.

**c16: Case library** (system-design-case-studies 30, system-design-crud-cases 32, design-mock-loops 62, plus
system-design-interview 54 module 5 fresh prompts, and design-follow-ups 61 as the follow-up reference). C R4: extend
design-mock-loops (62) in place into the **Case library**: one template per case (prompt → clarifying Q&A → estimate
→ diagram → API/data model → one deep dive → three follow-ups from 61 → reveal and grade), about 18 cases favouring
CRUD/SaaS (list in C R4). C-05: hidden requirements and outlines move OUT of lesson text into post-attempt reveals.
Link each case to `/mock` (m-mock case files). Course 61 stays as the follow-up reference (fix tells, C-10 strawman
mid answers become passing-but-shallower answers). Archive 30 and 32.

**c17: Design method & senior electives** (54, 55, 56, 57, 58, 59, 60). C R5: merge 54 modules 1–4 and 55 into
55 in place → **The design interview: method and scoring** (cut rubric-heuristic code drills, C R2); archive 54.
C R7: split 60: module 1 + the 29–32 PR-review prompts become a new course **Critique this design** (reserved order
71, track `architecture`, using `review` and diagram-critique items); 60 modules 2–5 merge into 58 in place →
**Production and evolution**; archive 60. 56, 57, 59: trim labs (C R3), written core, tells (C-11), C-14 wording
items #2–3 already fixed, C-10 contrasting mid/senior answers.

**c18: Interview & projects courses** (interview-coding 51, interview-concepts 52, code-reading 53,
project-task-api 47, project-inventory 48, project-expenses 50). 51: absorb the algorithms (18) patterns that 51 lacks;
timed and narrated framing (explain your approach before coding as a short written step). 52: trim; "explain it" items
become timed speaking drills (written prompt + "say it aloud in 60 seconds, then self-check" rubric). 53: move its
strategy modules (entry points/call graphs, learning from tests, extending a module, diff review) into a new course
**read-codebase** (reserved order 72, track `code-reading`), drop its tracing module, archive code-reading (53) (C-09).
47: rename to "Task API: lesson pack" (no "Project:"), cut its practice lab, link each lesson to the task-api project
step. Archive 48 (replaced by project inventory-api) and 50 (replaced by project task-web).

**c19: CRUD craft + code-reading track** (crud-updates 63, crud-lists 64, crud-relations 65, read-js 66, read-ts 67,
read-react 68, read-node 69; you own `content/src/_reading.mjs` and `_crud.mjs`). D-02 decoys in `hunt()` (one or two
harmless edits per variant) and code maps revealed only after the lesson's hunts; D-07 `fixEx` twins graded in real
React (componentEx) for read-react hunts and in Node for read-node; ~10 "write the failing test" items per read-*
course (`testEx`); D-13 items (`fix-untyped-accumulator` gets `forbid`, `classify-bulk` test, trace notes);
D-12 **house API conventions**: a short lesson at the start of crud-updates ("House API conventions": 400 vs 422,
409 vs 412, 404 for missing-or-not-yours, 201 + Location, cursor shape) that the other CRUD lessons cite, and note
deviations. Keep 63–65's quality (D §6).

**c20: AI-assisted development** (new course, reserved order 73, track `code-reading`, B-11 highest priority).
6–8 lessons: reviewing a plausible generated diff (`review` and `hunt`/`spotFix` with seeded bugs such as a missing
ownership check, pagination off-by-one, unawaited promise, SQL injection via string building, hallucinated API),
writing a precise task brief (written + rubric), verifying generated code with tests first (`testEx`), catching
hallucinated library APIs (`compileQuiz`/output items), refactoring generated code under green tests (`structure`),
security review of generated auth code, deciding what not to delegate. Everything deterministic; no LLM calls.
