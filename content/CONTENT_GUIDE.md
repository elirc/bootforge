# BootForge content authoring guide

One file per course: `content/src/NN-<course-id>.course.mjs` (NN = order, zero-padded).
Import helpers from `./_lib.mjs`. Default-export the course object.

## Shape

```js
import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code, AUTO } from './_lib.mjs';

export default {
  id: 'js-fundamentals',      // kebab-case, stable
  order: 1,
  title: 'JavaScript Fundamentals',
  description: 'One sentence.',
  modules: [
    module_('values', 'Values & Variables', [
      lesson('variables', 'Declaring Variables', EXPLANATION_MD, [ ...exercises ]),
    ]),
  ],
};
```

## Hard rules (the validator enforces most of these)

1. **Every `codeEx`/`fnEx` solution MUST pass its own tests** — `node tools/validate.mjs --course <id>` runs them for real. Build → validate → fix until clean.
2. **`outputEx` should use `expected: AUTO`** (the default) — the build runs the code and captures real stdout. The snippet must print something and must not error. Keep snippets dependency-free, deterministic (no Date.now/Math.random), and fast.
3. Lesson `explanation` is real teaching material: ≥ 150 words of markdown with **at least one worked example** (code block walked through line by line) and a "common mistakes" note where it fits.
4. Every exercise has `explanation` (shown after solving: WHY the solution works, 2-6 sentences) and 1-3 `hints` (progressive: nudge → approach → near-spoiler).
5. Exercise `slug` unique within its lesson. Lesson/module ids kebab-case, stable.
6. Tests run as `new Function('mod', 'assert', code)` where `mod` is the learner's module (their file's exports) and `assert` is `node:assert/strict`. Async test code may use `await`. Prefer `fnEx` (cases must be JSON-serializable; add `await: true` on a case to await the call).
7. In codeEx `tests[].code`, FIRST assert the expected export exists with a helpful message.
8. TypeScript exercises: `language: 'ts'`. The grader **type-checks** the learner's module in strict mode before running it (see "Grading integrity" below), so the reference solution must compile under `strict`. Tests still verify runtime behavior; add `typeTests` when the lesson is about the types themselves.
9. **Backtick warning**: specs are template-literal-heavy. Inside `code\`...\`` blocks and markdown strings, escape literal backticks as \\\` or use indented code blocks. Markdown inline code in plain-quoted strings is fine: `'Use `const` here'` is NOT valid JS — use template literals with escaped backticks, or concatenation.
10. Difficulty: 1 = warmup/recall, 2 = standard application, 3 = challenge/combination. Default XP: 10/20/35 (quiz 5/15/30). Mix per lesson: start with 1-2 warmups (quiz/output), core codeEx drills at difficulty 2 via `variants()`, end with one difficulty-3 challenge.
11. Use `variants(paramList, (p) => fnEx({...}))` to scale drills — each variant must differ meaningfully (different data/operation/edge case), not just renamed. 8-20 exercises per lesson.
12. Starters: give a commented function signature or scaffold with a `// your code here` hole — never the answer.
13. Author short code exercises as deterministic logic or Node-core work, without network, user-file, or npm dependencies. React and Express drills either use **simulations** (plain element trees, reducers, fake request/response recorders; label that limitation honestly) or the **real libraries** through the grader's allowlist (see "Real libraries" below). SQL exercises may execute **real SQLite** through `node:sqlite` in an in-memory database. Do not call real SQL a simulation. This is an authoring restriction, not a claim that the Node subprocess is a security sandbox. Real browser/server projects use the project workflow below and are completed in the learner's own repository.
14. Keep every snippet Windows-safe: no shell, no paths.

## Workflow for each course

1. Write the spec file.
2. `node tools/generate.mjs --course <id>` — must exit 0.
3. `node tools/validate.mjs --course <id>` — must exit 0 (runs every solution).
4. Iterate until clean. Do not weaken tests to pass; fix the solution or the test.

## Engineering workflows and written responses

Exercises may declare `format`: `debugging`, `test-writing`, `pr-review`, `schema-migration`, `incident`, or `project`.
Format describes the work; `type` selects the answer/grading mechanism. Debugging, test-writing, and migration exercises normally use `code`.
Reviews, incident investigations, and project evidence journals use `written` when they require judgment rather than a deterministic executable answer.

Use `writtenEx` from `_lib.mjs`:

```js
writtenEx({
  slug: 'review-tenant-update',
  title: 'Review tenant authorization',
  type: 'written', // writtenEx supplies this; shown here only for the resulting shape
  format: 'pr-review',
  skills: ['authorization', 'data-integrity'],
  prompt: 'Include the actual diff, product contract, and evidence to assess.',
  starter: 'Findings:\n\nCorrection:\n\nRegression tests:\n',
  solution: 'A reasoned model response, including evidence and acceptable alternatives.',
  rubric: [
    { id: 'tenant-scope', label: 'Names the cross-tenant scenario and scopes both read and update using authenticated organization identity.' },
  ],
  hints: ['Trace who controls each field.'],
  explanation: 'Explain the underlying engineering judgment after reflection.',
})
```

Each rubric item has a stable kebab-case `id` and a concrete, observable `label`. Rubric ids must be unique within the exercise. Written responses have a model answer in `solution`, not executable tests. Learners write their own response and then assess it against the checklist. **Self-assessment is not automatic independent mastery or proof that a repository was tested.** A project prompt must explicitly say when the application cannot inspect or run the external project; require actual evidence and allow incomplete criteria to remain unchecked.

All exercise helpers preserve optional `format`, `skills`, and `reviewOf` metadata. Skills are nonempty arrays of unique stable lowercase ids (for example `crud-validation`, `authorization`, `data-integrity`, `testing`, `operations`). Keep the same ids across exercises that practice the same competency. Existing content without explicit skills uses `courseId/moduleId` as its module skill; the generator adds this fallback when regenerating a course. Runtime consumers must also support old built JSON without metadata.

`reviewOf` is an optional **full exercise id** pointing to another existing exercise. An alternate review must change the context, requirements, or failure scenario meaningfully while exercising an overlapping skill. Do not duplicate a solution with different literals and describe it as a new competency. `engineering-practice` supplies 4–6 distinct scenarios per format, chained by `reviewOf`. Longer workflow lessons can have fewer than the 8–20 short drills in rule 11.

For test-writing exercises, have the learner export a test function accepting a candidate implementation. Run it against multiple correct implementations and meaningful faulty implementations. Correct candidates must pass; defective ones must trigger learner-authored assertions. Never award a pass simply because a test function exists or because it always throws. Test observable behavior, not function source text or implementation identity.

For migrations, use actual `node:sqlite` state and inject a failure after at least one change. Verify both data/schema and migration ledger rollback, successful retry, and a usable connection afterward. State any database-specific transactional assumptions and rollout limitations.

For every code exercise, the validator runs both the reference solution and the starter: **the solution must pass and the starter must fail**. Add edge cases that check the complete contract, not only one branch. `CodeTest.input` may optionally hold JSON-serializable input for structured grader feedback; keep it free of secrets and preserve it through generation.

Build and validate only the course being edited:

```powershell
node tools/generate.mjs --course engineering-practice
node tools/validate.mjs --course engineering-practice
```

## Concept skills (cross-course review threads)

The generator always gives each exercise its module skill (`courseId/moduleId`) first. Exercises may also list **concept skills**. These are ids shared across courses, so the review scheduler can reinforce a concept with an exercise from another course. Add 0–2 concept tags to an exercise only when it genuinely practices that concept, not just because it mentions it. Aim to tag roughly 40–70% of a course's exercises. Prefer ids from this vocabulary, and do not invent near-duplicates (`immutable-updates`, `immutability-2`, ...). A course-specific id is fine for a competency no other course will practice (e.g. `capture-groups`).

| id | practices | typical courses |
|---|---|---|
| `immutability` | non-mutating updates of arrays, objects, state | 2, 12, 13, 14, 15, 23 |
| `data-transformation` | map/filter/reduce, grouping, indexing, reshaping records | 1, 2, 3, 15, 23 |
| `closures` | captured state, factories, private variables | 1, 3, 10, 13, 23 |
| `higher-order-functions` | callbacks, functions returning functions, middleware chains, composition | 3, 10, 23 |
| `async-control-flow` | promises, async/await, sequential vs parallel, races, cancellation | 4, 8, 10, 13, 15, 27 |
| `error-handling` | throw/catch, result objects, propagation, cleanup | 4, 5, 8, 10, 15 |
| `crud-validation` | validating input, request bodies, guards, coercion | 5, 9, 10, 15, 16, 20, 24 |
| `type-narrowing` | typeof/in/instanceof checks, type guards, unknown handling | 6, 7, 14 |
| `discriminated-unions` | tagged unions, exhaustive switches | 7, 14, 15 |
| `generics` | generic functions, types, components | 7, 14 |
| `reducers` | reducer/state-transition functions | 13, 14, 15, 23 |
| `http-semantics` | methods, status codes, headers, caching semantics | 9, 10, 15, 24 |
| `error-contracts` | consistent API error shapes and status mapping | 10, 15, 24 |
| `pagination` | limit/offset/cursor paging | 15, 24 |
| `injection-defense` | parameterized SQL, escaping, untrusted input in queries/markup | 11, 15, 20, 28 |
| `sql-joins` / `sql-aggregation` / `sql-transactions` / `schema-design` | the named SQL competency | 11, 15, 16, 21 |
| `authorization` / `tokens` | access checks / bearer tokens, sessions | 10, 15, 16, 20 |
| `testing` | writing assertions or tests against implementations | 2–5, 16, 19 |
| `memoization` | caching function results | 3, 18, 23, 25 |
| `recursion` | recursive decomposition | 3, 18 |
| `modules` | import/export, module boundaries | 5, 8 |
| `regex-basics` / `timestamps` / `date-math` | the named competency | 5, 17, 22 |
| `react-rendering` | element trees, props, lists/keys, conditional rendering | 12, 13, 14 |
| `event-driven` | event emitters, pub/sub, listeners | 8, 27 |
| `design-patterns` | strategy, observer, factory, adapter, DI | 3, 26 |
| `caching` | cache keys, invalidation, TTL, LRU | 15, 25 |
| `idempotency` | idempotency keys, safe retries, dedupe by id | 9, 16, 24, 27 |
| `system-design` | reasoning about a whole system: components, data flow, tradeoffs | 29, 30, every "Systems view" lesson |
| `capacity-estimation` | back-of-envelope math: QPS, storage, bandwidth, fan-out | 29, 30 |
| `scalability` | horizontal scaling, load balancing, stateless services, read replicas | 8, 10, 29, 30 |
| `partitioning` | sharding, hash/range partitioning, consistent hashing, hot keys | 21, 29, 30 |
| `consistency` | replication lag, read-your-writes, eventual vs strong, conflict resolution | 13, 15, 21, 29, 30 |
| `reliability` | timeouts, retries with backoff, circuit breakers, graceful degradation, SLOs | 4, 27, 29, 30 |
| `observability` | logs, metrics, traces, percentiles, alerting | 16, 29, 30 |
| `rate-limiting` | token bucket, sliding window, quotas | 24, 25, 29, 30 |

`reviewOf` must point to an exercise **in the same course** (the validator checks one course at a time). Every difficulty-3 challenge must have one designated alternate (the validator enforces this): another exercise whose `reviewOf` is the challenge's full id. Prefer an existing, meaningfully different exercise in the same lesson. Write a new one if none fits.

## Teaching-method formats (wave 7)

Besides `code`, `quiz`, `output`, and `written`, six formats practice the same skills in different ways. They are graded by `server/interactive-core.mjs`, and the validator proves each one is solvable with its own reference answer. Import the helpers from `_lib.mjs`. **Reference implementation: `content/src/01-js-fundamentals/practice-lab.mjs`.** Copy its style.

| helper | type | method | key fields |
|---|---|---|---|
| `flashcard({ slug, front, back, explanation })` | `flashcard` | retrieval practice; learner flips and self-rates (counts as assisted) | `front`, `back` are markdown |
| `parsonsEx({ slug, prompt, lines, distractors?, ... })` | `parsons` | arrange scrambled lines | `lines`: correct program, one string per line, **indentation included**. 3–12 lines. Optional 1–2 `distractors` (plausible wrong lines; must not equal a solution line) |
| `fillEx({ slug, prompt, template, blanks, mode? })` | `fill` | completion problem | `template` marks each blank with `___` (three underscores); `blanks` = one entry per blank, either a string or an array of accepted answers. `mode: 'text'` for prose (case-insensitive); default `'code'` (case-sensitive; whitespace and a trailing `;` are ignored) |
| `spotEx({ slug, prompt, code, bugLines })` | `spot` | find the faulty line | `code` (use the `code` tag to dedent), `bugLines`: 1-based line number(s). The prompt must describe the observable symptom (input → wrong output/error). Defaults `format: 'debugging'` |
| `matchEx({ slug, prompt, pairs })` | `match` | concept mapping | 3–8 `[left, right]` pairs; both sides unique. The right column is shuffled for the learner. Left items render as markdown; right items are plain text in a dropdown, so keep them short and free of markdown |
| `stepsEx({ slug, prompt, steps })` | `steps` | worked example with predictions | 3–6 steps; each `{ text }` (markdown), and most add a checkpoint `{ question, options, answer }` asking what the **next** step will show. The final step usually shows the finished solution with no checkpoint |

Rules for these formats:

- Every exercise still needs a real `explanation` (2–6 sentences, shown after solving), and 1–2 `hints` where they help (flashcards usually need none).
- Spot-the-bug: exactly the lines that must change. Never a blank line. Put the bug where it is *caused*, not where it surfaces, and say so in the explanation when they differ.
- Parsons: the line set must have one valid order. Avoid two interchangeable lines (e.g. two independent `const` declarations) unless their order is forced by use. The validator rejects a Parsons problem whose shuffle happens to come out already solved; if that happens, reorder or add a line.
- Fill-in: list every reasonable spelling as an accepted answer (`['===']`, `['falsy', 'falsey']`, `["'GET'", '"GET"']`). Each blank should be one decision (a token or a short expression), not a whole line.
- Flashcards: one fact or idea per card; the back answers in 1–3 sentences and may include a tiny code sample. Avoid yes/no fronts.
- Matching right-hand items must be distinguishable without the left side. Don't reuse the same wording across options.
- Worked examples: each checkpoint must be answerable from what has been shown so far, and the next step's text must reveal and explain the answer.

### Practice Lab module

Every course ends with a `practice-lab` module titled "Practice Lab", after its systems-view lesson. It reviews the **whole course** through these formats, one lesson per method, in this order:

`recall-deck` (Recall Deck: flashcards) → `parsons` (Parsons Problems) → `fill-in` (Fill in the Blanks) → `spot-the-bug` (Spot the Bug) → `matching` (Matching) → `worked-examples` (Worked Examples)

Each lesson explanation (≥150 words) teaches how to study with that method, with a worked example from **this course's** domain and a "Common mistakes" section. Exercises draw on every module of the course, ordered roughly as the course is. Add concept skill tags as usual. Difficulty-3 items are optional here; if you use any, each still needs a `reviewOf` alternate.

### Course tracks

A course may declare `track` (see `shared/tracks.ts`): `core`, `crud-craft`, `electives`, `frontend`, `backend`, `tooling`, `projects`, `system-design`, `architecture`, or `interview`. Courses without one fall back to core (orders 1–16), system-design (id prefix), or electives.

### CRUD feature craft track (courses 63–65) and `_crud.mjs`

The `crud-craft` track uses shared helpers in `content/src/_crud.mjs`: `crudHelpers(courseId)` (gives `t`, `ref`, `S`, `has`), the `DB`/`USABLE`/`RES` test preludes, and **`pureFnEx`**. `pureFnEx` is `fnEx` with every case's arguments deep-frozen, so a solution that mutates its inputs fails with a clear message. Use it whenever a prompt says "return a new ..." or "do not modify". A plain `fnEx` cannot detect mutation. Lessons learned from that wave's three adversarial reviews, which apply to all future content: prove SQL-injection safety by binding hostile strings for EVERY client-supplied value (not just one field) and asserting the SQL text never contains them; test races by mutating the row inside a wrapped `db.prepare` just before the conditional write; count statement *executions*, not `prepare` calls, when testing for N+1; spot-the-bug `bugLines` must list every line that has to change; Parsons lines must have exactly one valid order (merge independent declarations into one line); and the correct option must not be the longest one (check worked-example checkpoints too, not just quizzes).

### Additional concept ids (wave 7)

| id | practices |
|---|---|
| `debugging` | locating and explaining a fault from a symptom (spot-the-bug, debugging tickets) |
| `dom-events` | DOM trees, event propagation, delegation, listeners |
| `css-layout` | box model, flexbox, grid, specificity, responsive rules |
| `forms` | form state, validation messages, submission flows |
| `state-management` | client stores, selectors, cache/server state, optimistic updates |
| `authentication` | sessions, cookies, password hashing, login/logout flows, OAuth concepts |
| `background-jobs` | queues, workers, retries, scheduling, outbox |
| `streams` | Node streams, backpressure, chunked processing, uploads |
| `version-control` | git commits, branches, merges, rebases, conflict resolution |
| `deployment` | environments, config, builds, CI/CD, health checks, rollbacks |
| `problem-solving` | algorithmic patterns: two pointers, hashing, sliding window, BFS/DFS |
| `code-reading` | tracing and explaining unfamiliar code |

**Option order:** the server shows quiz options and worked-example checkpoint options in a deterministic shuffled order (`optionOrder` in `server/interactive-core.mjs`), so authors don't need to vary where the correct answer sits. Because of this, never write options that depend on their position ("All of the above", "Both A and B").

### Additional concept ids (wave 10, Architecture interviews track)

| id | practices |
|---|---|
| `architecture-decisions` | choosing system shape, build vs buy, ADRs, revisit triggers |
| `service-boundaries` | module/service boundaries, coupling metrics, data ownership |
| `cost-modeling` | TCO, unit economics, reserved vs on-demand, cost allocation |
| `replication` | topologies, quorums, read repair, promotion |
| `failover` | leases, fencing tokens, split brain, failover data loss |
| `isolation-levels` | anomalies, snapshot vs serializable, write skew |
| `db-locking` | row locks, SKIP LOCKED, deadlocks, lock ordering |
| `multi-region` | home regions, cross-region latency, region failover, residency |
| `delivery-semantics` | at-most/at-least/effectively-once, crash points |
| `distributed-transactions` | sagas, compensation, 2PC |
| `event-sourcing` | event stores, projections, CQRS |
| `change-data-capture` | CDC, derived-store sync, reconciliation |
| `durable-workflows` | timers, process managers, deterministic replay |
| `disaster-recovery` | backups, PITR, RPO/RTO, DR tiers |
| `autoscaling` | scaling policies, warm-up/cooldown, signals |
| `fault-isolation` | cells, shuffle sharding, static stability |
| `data-lifecycle` | retention, archival tiers, erasure |
| `privacy-engineering` | PII classification, tokenization, blind index, redaction |
| `secrets-management` | KMS, envelope encryption, rotation |
| `legacy-migration` | strangler fig, branch by abstraction, parallel runs, cutover |
| `architecture-review` | SPOFs, risk registers, coupling review, scorecards |
| `tech-debt` | cost of delay, WSJF, debt portfolios |
| `senior-signals` | what upgrades a mid answer to a senior one (every senior-bar written) |
| `threat-modeling` | trust boundaries, STRIDE, attack surface, mitigations |
| `failure-analysis` | failure-mode walks, FMEA ranking, recovery math |

Wave-10 authors use ONLY these new ids plus the existing vocabulary above; do not invent further track-wide ids.

### Code reading & bug hunts track (courses 66–69), `_viz.mjs` and `_reading.mjs`

Track id `code-reading` ("Code reading & bug hunts"): `read-js` (66), `read-ts` (67), `read-react` (68), `read-node` (69). Snippets are long (20–100 lines) on purpose. Each course ends with a **bug-hunt lab** (one longer file, several bug variants) instead of the six-lesson Practice Lab, because spot-the-bug, worked examples, matching and recall are already the core of every lesson. Nearly every exercise carries the `code-reading` concept tag, which is the track's whole subject; other tags come from the existing vocabulary only.

**Visualizations** (`content/src/_viz.mjs`, rendered by `client/src/components/Viz.tsx`). Each helper returns a markdown fence, `~~~viz` + one line of JSON + `~~~`, that can go in any lesson explanation, exercise prompt or explanation. `md.tsx` splits it out; server search ignores it.

- `await traceViz({ title, code, lang, probes, notes, marks, end, endNote, caption, react, maxSteps })`: **runs** the snippet at build time. `probes: { [line]: ['expr', ...] }` records a step just *before* that line runs, with each expression's value (`util.inspect`), the call stack, console output so far, pending timers on a **virtual clock** (`setTimeout`/`setInterval` never really wait), and, with `react: true`, the rendered markup and a render/effect log. `notes[line]` is a string or an array indexed by hit count. A probe line must start a statement (not `}`, `else`, `case`, `.`). `lang` may be `js`, `ts`, `jsx` or `tsx`; TS/JSX errors map back to source lines through a source map. Only `node:` builtins and `react` can be imported. A snippet that never settles, or an interval that never stops, fails the build. Use `trace()` for `{ md, output, steps, error }`.
- **React simulator** (`react: true`): function components, `useState`/`useReducer`/`useRef`/`useMemo`/`useCallback`/`useEffect`, `memo`, keys (state follows key, else position), batching, bail-out on `Object.is`-equal state, React's bailout for unchanged elements, and the passive-effect order (every cleanup in a commit before any effect body; children before parents). Drive it with `sim.render(<App />)`, `sim.click(textOrLabel)`, `sim.type(placeholder|aria-label|name, value)`, `sim.submit(formAriaLabel)`, `sim.act(fn)` and `sim.text()`; `sim.render(null)` unmounts. Event helpers flush synchronously, like discrete browser events; updates after an `await` flush in a microtask. It is **not** React: no context, refs to DOM nodes, portals or concurrent features. The page labels it.
- `annotateViz({ title, code, lang, regions })`: a numbered code map. Each region is `{ lines: [from, to] | n, kind, label, note }`, with `kind` one of note, flow, io, state, bug, fix, risk.
- `diffViz({ title, before, after, lang })`: a line diff (removals before additions).

**Exercise helpers** (`content/src/_reading.mjs`) make long snippets safe to author:

- `await spotFix({ code, fixed, check, ... })`: spot-the-bug whose `bugLines` are **derived** from the lines the fix changes (an explicit `bugLines` must match them; a fix that only *adds* lines needs explicit `bugLines`). `check: { driver, buggy, fixed }` runs both versions plus a driver (real Node; the React simulator for `jsx`/`tsx`) and fails the build unless each prints exactly what you claim. **Every symptom stated in a prompt should be backed by a `check`.** The explanation automatically gets the fix as a diff.
- `fixEx({ buggy, fixed, tests, ... })`: a code exercise whose starter is the buggy module; the validator proves the fix passes and the buggy starter fails. Adds the diff.
- `await tracedOut({ code, trace: {...} })`: predict-the-output with a step-through of the same code in the explanation. It fails the build if the trace's output differs from real Node. Real `process.nextTick`-vs-promise ordering can't be traced faithfully inside the build's async context, so use a plain `outputEx` for those.
- `await checkedQuiz({ run, answer, sep })`: a quiz whose correct option must equal the output of `run` (lines joined with `sep`, default `' / '`), and exactly one option may equal it.

**Many bugs, one file** (`hunt` in `_reading.mjs`, added in the CRUD expansion): `await hunt(base, { lang, prelude, skills }, variants)` turns one correct base file into one spot-the-bug exercise per variant. Each variant is `{ slug, title, from, to, prompt, driver, buggy, fixed, hints, explanation }`: the learner sees the base with `from` replaced by `to` (exactly one occurrence, or the build fails), the fix is the base itself, and the driver's output in both versions must equal `buggy`/`fixed`. `prelude` is shared setup prepended to every driver. This is the cheapest way to author realistic bugs: the base file is reviewed once, and each variant is a one-line change with a proven symptom. SQL variants run real `node:sqlite` (its ExperimentalWarning on stderr is ignored by the checks), but avoid `outputEx` with `node:sqlite`, because the generator treats any stderr as a failure; use `checkedQuiz` instead, which runs in-process.

Lessons learned while authoring: probes on blank or closing lines fail fast; count probe *hits* before writing note arrays (inspect the built JSON); a variant built with `BASE.replace(...)` must throw if the replacement did not apply; a fix that swaps two lines "removes" only one of them under a line diff; tests for a starter that leaks unhandled rejections must install `process.on('unhandledRejection', () => {})` so learners see per-test failures instead of a crashed runner.

## Quality bars added in wave 14 (apply to all new content)

A review council measured the catalog and three adversarial reviewers attacked the wave-14 courses. These rules come from what they found.

- **No "longest option" tell.** In quizzes and in steps checkpoints, the correct option may be strictly the longest in at most about 30% of items per course. Keep options similar in length and put the "because…" reasoning in the explanation. The validator fails a strict course (`order >= 70` or `strict: true`) above 35% (items with 3+ options, at least 10 such items), and also when the correct option is strictly the *shortest* in more than 35%; `node tools/validate.mjs --report-tells` prints the rate for older courses, most of which are far above it.
- **Tests must reject the bug the exercise teaches against.** The most common defect found: a plausible wrong solution passed. Before finishing a code exercise, write the two or three wrong solutions a learner would actually write and run them through `gradeCode`. Typical gaps: mutation of inputs (`fnEx` deep-freezes arguments by default), a missing transaction, check order, rounding (`ceil` vs `round`), `JSON.stringify` used as deep-equal (add a key-order case), prefix checks on paths and URLs.
- **"Write the test" drills** need several correct candidate implementations (so over-specified tests fail) and mutants for every clause of the contract, and must reject a suite that skips a whole clause. Wrap candidates so `String(candidate)` reveals nothing.
- **Races and transactions.** Inject a race when the statement executes, not when it is prepared, or a solution that prepares early dodges it. To require a transaction around reads, assert on a statement log, without ruling out `BEGIN IMMEDIATE`.
- **Parsons problems must have exactly one valid order.** The grader has no alternate-order support; make lines depend on each other (reuse a variable) until only one order works.
- **Fill blanks** accept every correct spelling (`==` where it is equivalent to `===`, either quote style where both work), and a blank must not be a free choice such as a variable name.
- **Spot the bug:** exactly one defensible line unless the prompt says otherwise; if the fix touches two lines, accept both.
- **Interleave formats inside teaching lessons**, not only in the Practice Lab; **concept tags on 40–70%** of a course's exercises; **two progressive hints** on every d2+ code exercise.
- **Simplified models of real tools** (a mini router, renderer, test library) say so in the lesson and name the real thing they map to. State what the model does separately from what the real tool does, and avoid version-specific claims.
- **Never present a real package, product or company as malicious or as an example of bad practice.** Invented names say they are invented.
- **Adding to an existing course:** never rename, move or delete an existing module, lesson or exercise id. Saved progress is keyed by id.

## Grading integrity (waves B and E)

These are enforced by the shared helpers and the grader, so most of it costs nothing per exercise.

### `fnEx`: frozen inputs, hidden cases, property tests

- **Arguments are deep-frozen by default.** A solution that mutates an object/array argument throws in strict-mode ESM, and the check says "`fn` must not modify its inputs". Pass `mutates: true` only when the prompt asks for in-place mutation (a `push`-style helper, an in-place sort drill). `pureFnEx` (`_crud.mjs`, react-state), `immutEx` and `tsPureFnEx` are now thin wrappers over `fnEx`.
- **Only the first cases are shown with values.** The first case (the first two when there are 4+ cases, or `examples: n`) is named `fn(args) → expected`; a case with `show: true` is also named. Every other case is a **hidden case**, named `hidden case N`, or `hidden case N (label)` from an optional `label` on the case. Give edge cases a label that names the rule, not the value: `{ args: [[]], expect: [], label: 'edge: empty input' }`. A failing hidden case shows its label and never its input, expected or actual value, so a lookup table of the visible names fails. Put every required behaviour in the prompt: the visible examples illustrate, the hidden cases verify.
- **Property tests** compare the learner's function with the reference `solution` on seeded generated inputs:

  ```js
  fnEx({
    slug: 'clamp', fn: 'clamp', solution, cases: [/* ... */],
    property: { gen: '[int(-50, 50), int(-10, 0), int(1, 10)]', runs: 50 },
  });
  ```

  `gen` is a JS expression that returns the args array. It can use `rng()`, `int(lo, hi)`, `pick(list)`, `bool()`, `array(n, (i) => ...)` and `string(n, chars?)`; the seed comes from the slug (or `seed`). The reference is inlined into the test as a private `data:` module (a TS reference is transpiled at build time), so it may only import Node built-ins. A failure names the generated input and the learner's result, but not the expected value. Use it where a table of cases cannot cover the space: sorting, rounding, parsing, ranges.
- `check: (c, i) => code` adds per-case assertions that can use `args` (the frozen arguments) and `got`.

### TypeScript is type-checked

For `language: 'ts'` the grader runs the TypeScript compiler on the learner's module first: `strict`, `noEmit`, target ES2022, module ESNext, `moduleResolution: bundler`, lib `es2022` + `dom`, plus `@types/node`. Type errors fail the submission with a "TypeScript type-checks (strict mode)" row that lists the first five diagnostics with line numbers; the runtime tests still run and report. The compiler host lives in one worker thread per process and caches the lib files, so a warm check costs tens of milliseconds; the first check in a process takes a few seconds.

`typeTests` (on `codeEx` or `fnEx`, TS only) is TypeScript that imports the learner's module from `'./solution'`. It is checked in the same program and becomes one extra check, "type-level checks". Use `// @ts-expect-error` for calls that must not compile; an unused directive means the learner's types are too loose:

```js
fnEx({
  slug: 'pluck', fn: 'pluck', language: 'ts', solution, cases: [/* ... */],
  typeTests: [
    "import { pluck } from './solution';",
    "const names: string[] = pluck([{ name: 'a' }], 'name');",
    '// @ts-expect-error: not a key of the item type',
    "pluck([{ name: 'a' }], 'nope');",
  ].join('\n'),
});
```

### Real libraries: express, react, react-dom

Learner and test code can import `express`, `react`, `react-dom` and `react-dom/server` (also `react/jsx-runtime` and `react-dom/client`) from the repo's `node_modules`. Nothing else outside Node's built-ins resolves. Tests get two globals:

- `await inject(app, { method, url, headers, body })` drives an Express app (or a Router, or a plain `(req, res)` handler) in-process, through a real `IncomingMessage`/`ServerResponse` pair with no socket or port. It resolves to `{ status, headers, body, json }`: `headers` are lower-cased and `json` is the parsed body when it is JSON. An object `body` is sent as JSON with `content-type: application/json`.
- `render(element)` is react-dom/server's `renderToStaticMarkup`.

```js
codeEx({
  slug: 'create-item-route', title: 'POST /items', prompt: '...',
  solution: `import express from 'express';
export function makeApp() {
  const app = express();
  app.use(express.json());
  app.post('/items', async (req, res) => {
    if (typeof req.body?.title !== 'string') return res.status(400).json({ error: 'title is required' });
    res.status(201).json({ id: 1, title: req.body.title });
  });
  return app;
}`,
  tests: [
    { name: 'creates an item', code: "const r = await inject(mod.makeApp(), { method: 'POST', url: '/items', body: { title: 'a' } }); assert.equal(r.status, 201); assert.deepStrictEqual(r.json, { id: 1, title: 'a' });" },
    { name: 'rejects a missing title', code: "const r = await inject(mod.makeApp(), { method: 'POST', url: '/items', body: {} }); assert.equal(r.status, 400);" },
  ],
});

codeEx({
  slug: 'badge', title: 'Badge', prompt: '...',
  solution: `import React from 'react';
export function Badge({ count }) {
  return React.createElement('span', { className: 'badge' }, count > 99 ? '99+' : String(count));
}`,
  tests: [
    { name: 'caps at 99+', code: "const React = await import('react'); assert.equal(render(React.createElement(mod.Badge, { count: 120 })), '<span class=\"badge\">99+</span>');" },
  ],
});
```

Both examples run in `tests/grading-integrity.test.mjs`. Learner code is plain JS/TS (no JSX), so components use `React.createElement`. The simulated courses keep their models; a real-library lesson should say what the model simplified.

### SQL helpers

- `queryEx` (sql-data, sql-advanced, fullstack-crud) and interview-concepts' `sqlEx` compare rows with `sqlRowsCheck` from `_lib.mjs`. A reference **with** `ORDER BY` must match row for row twice: once normally and once with `PRAGMA reverse_unordered_selects = ON`. So a query that forgets `ORDER BY` fails, even though seed rows come back in id order. A reference **without** `ORDER BY` is compared ignoring row order. If the prompt asks for an order, the reference must have the `ORDER BY`.
- `ddlEx` adds an automatic probe for each NOT NULL column (no default, not the primary key) when the prompt says "NOT NULL" and names the column: inserting NULL there must fail with SQLite's NOT NULL error.

### Mutation testing: `tools/mutants.mjs`

`npm run mutants:content -- --course <id>` grades single-edit mutants of every reference solution and prints the surviving mutants per exercise plus a per-course survival rate. The JS operators: `<`↔`<=`, `>`↔`>=`, `Math.round/floor/ceil` swaps, `[...x]`→`x`, `{ ...x }`→`x`, `.slice()`/`structuredClone` copies removed, `toSorted`→`sort`, dropped `.trim()`/`.toLowerCase()`, `&&`↔`||`, `.every`↔`.some`, ±1 on numeric literals, and a dropped one-line guard. The SQL operators drop `ORDER BY`, `DESC`, `DISTINCT`, `NOT NULL`, `UNIQUE`, `CHECK` and `ON DELETE CASCADE`, and turn `LEFT JOIN` into `JOIN` and `COUNT(col)` into `COUNT(*)`, among others. `--json out.json` writes everything; `--id <exercise id>` checks one exercise. Known-equivalent classes (`===`→`==`, `??`→`||`) are never generated. Once you have checked that a survivor really is equivalent, list it in `content/mutants-allow.json` as `{ "<exercise id>": ["<mutant id>"] }` (ids look like `ge->gt@0`). Results are cached in `.tmp/mutants-cache.json`. It costs about one grader run per mutant, so run it per course.

For new or edited exercises, aim for zero survivors: `node tools/validate.mjs --course <id> --max-survivors 0` fails any exercise with more surviving mutants than the limit. Old courses are not gated.

### Strict courses: `strict: true`

Courses with `order >= 70`, and any course whose spec sets `strict: true` (next to `id`, `order` and `title`), get these as hard validator errors:

- answer tells, counted separately for quizzes and for steps checkpoints with 3+ options (at least 10 items): the correct option strictly the **longest** in more than 35% of items, or strictly the **shortest** in more than 35%;
- the d2+ code floor: at least 2 hints, at least 3 tests, and at least 2 distinct expected values when the expected values can be read (fnEx and SQL row tests).

Other courses get both as reports: `node tools/validate.mjs --skip-run --report-tells --report-floor`. Set `strict: true` on an older course once it has been retrofitted, so it cannot regress.

### Retiring exercises: `content/retired.json`

To take an exercise out of circulation without breaking saved progress, add its id to `content/retired.json`: a JSON array of ids, or of `{ "id": "...", "reason": "..." }` objects. Do not delete it from the spec. At load the server removes retired exercises from their lessons (a lesson or module left empty disappears), so practice pools, search, counts and path or course completion skip them, while `getExercise(id)` still resolves them for history and old reviews. A pending review whose task is retired moves to another task of the same unit, or is dropped when there is none. Retired exercises are still validated. `tools/stats.mjs` and the validator report the retired count, and the validator rejects ids that do not exist.


## Newer formats: estimate, diagram, interview, calibrate, review, typed recall

Six more formats, all graded locally and deterministically by `server/interactive-core.mjs`. Import the helpers from **`content/src/_formats.mjs`** (not `_lib.mjs`). Each helper runs the validator's schema check and its reference-answer check, so a broken spec fails the build with the slug in the message. The validator proves each reference answer passes, as for the wave 7 formats. Worked samples of every format are in `tests/formats.test.mjs`. Copy their shape.

Every exercise still needs a real `explanation`, which is shown after a pass. All the helpers accept the usual `slug`, `title`, `prompt`, `difficulty`, `hints`, `xp`, `format`, `skills` and `reviewOf`. An unknown field is an error, so a typo such as `tolerence` cannot be silently ignored.

| helper | type | retries before a pass counts as assisted | what the learner does |
|---|---|---|---|
| `estimateEx` | `estimate` | 1 | writes assumptions (stored, not graded), then a number and a unit |
| `diagramEx` | `diagram` | 2 | places palette components and labelled connections; assertions check the graph |
| `interviewEx` | `interview` | 0 (a walk is one attempt) | asks up to N clarifying questions, then answers each interviewer turn |
| `calibrateEx` | `calibrate` | 0 | scores pre-written sample answers 0–3 on each rubric dimension |
| `reviewEx` | `review` | 0 | flags diff lines that need a comment and picks a category for each |
| `typedFlashcard` | `flashcard` + `accept` | 0 | types the answer before the flip |

### Estimate (`estimateEx`)

```js
estimateEx({ slug: 'write-qps', prompt: 'A URL shortener creates **100 million** links a month. Estimate the average write rate.',
  givens: ['1 month ≈ 2.6 million seconds'], units: ['req/s', 'req/min', 'req/day'], answer: [40, 'req/s'],
  tolerance: 2, suggestedSeconds: 180, assumptionsPrompt: 'How many writes per second does 100M a month make?',
  solution: '100M / 2.6M s ≈ 38/s, so about 40 req/s on average.', explanation: '...' })
```

- **Pass:** the exact unit, and `|log10(answer / reference)| ≤ log10(tolerance)`. The tolerance defaults to 2 and may be at most 10.
- **Second tier:** within 10× is reported as "Right order of magnitude", but it does not pass.
- **Feedback on a miss:** says whether the estimate is too high or too low, and whether it is within 10×. It never prints the reference.
- **Timer:** `suggestedSeconds` shows a countdown (10–3600 s) that the learner can hide. The time is stored with the answer and reported, and it never blocks.
- **Input:** the learner can type `1200`, `1.2e3`, `1.2k`, `3M`, `2B` or `3×10^12`.
- **Authoring rules:**
  - List units in a natural order (KB, MB, GB, TB), and don't always put the right unit first.
  - Make the reference the number a careful engineer gets from the givens.
  - Explain the arithmetic in `solution`, which is shown after a pass and on reveal.

### Diagram (`diagramEx`)

```js
diagramEx({ slug: 'read-heavy', prompt: 'Writes go to one primary; reads come from a cache in front of a replica.',
  palette: ['client', { kind: 'lb', availability: 0.9999, latencyMs: 1 }, { kind: 'app', availability: 0.999, latencyMs: 20 },
    'cache', 'primary', 'replica'],
  assertions: [
    { kind: 'path', from: 'client', to: 'primary', mode: 'write', message: 'Writes from the client reach the primary' },
    { kind: 'noPath', from: 'client', to: 'replica', mode: ['sync', 'write'], message: 'No synchronous write lands on a replica' },
    { kind: 'pathPasses', from: 'client', to: 'replica', through: 'cache', mode: 'read', message: 'Reads pass through the cache first' },
    { kind: 'redundant', nodeKind: 'app', message: 'No single app server' },
    { kind: 'maxNodes', n: 9, message: 'No more than 9 components' },
  ],
  reference: { nodes: ['client', 'lb', 'app#1', 'app#2', 'cache', 'primary', 'replica'],
    edges: ['client -> lb sync both', 'lb -> app#1 sync both', 'lb -> app#2 sync both', 'app#1 -> cache sync read', /* … */ 'primary -> replica async write'] },
  starter: { nodes: ['client'] }, explanation: '...' })
```

**Palette.** A palette entry is a built-in kind name or `{ kind, label?, availability?, latencyMs? }`. The built-in kinds are `client`, `cdn`, `lb`, `app`, `cache`, `primary`, `replica`, `queue`, `worker`, `object-store`, `search` and `external`. A custom kind needs a `label`.

**The graph.** Each connection is `sync` or `async` and carries `read`, `write` or `both`. In the `graph()` shorthand, a node is `'kind'` or `'kind#id'`, and an edge is `'from -> to sync|async read|write|both'`.

**Assertions** name node *kinds*, never learner ids. `mode` (alias `edgeMode`) restricts the edges a path may use. It takes `sync`, `async`, `read` or `write`, or a list of them that must all hold. `both` counts as read and as write.

| kind | passes when |
|---|---|
| `{ kind: 'path', from, to, via?, mode? }` | some walk goes from a `from` node, through each `via` kind in order, to a `to` node |
| `{ kind: 'noPath', from, to, mode? }` | no such walk exists |
| `{ kind: 'pathPasses', from, to, through, mode? }` | a path exists, and removing every `through` node breaks all of them |
| `{ kind: 'onlyAsync', from = 'client', to }` | `to` is reachable, but not over sync edges alone |
| `{ kind: 'redundant', nodeKind }` | there are 2+ nodes of the kind, and everything that calls one of them can call at least two |
| `{ kind: 'maxNodes', n, nodeKind? }` | at most `n` nodes (of that kind) |

**Feedback.** Each assertion's `message` is the row the learner sees after submitting, so write it as the requirement ("Writes reach the primary"), not as a hint. The assertions are hidden before submission.

**Availability and latency (not graded).** When the palette gives numbers, the learner sees the slowest synchronous request path, its latency and its serial availability. Parallel peers called by the same hop count as `1 - (1 - a)^n`.

**Rules:**
- The pre-placed `starter` graph may not already pass.
- At most `nodeLimit` components (default 16, maximum 30).
- Keep it to 3–6 assertions that test the lesson's point, not the layout.

### Interview (`interviewEx`)

```js
interviewEx({ slug: 'shortener', prompt: 'The interviewer says: "Design a URL shortener."',
  dimensions: [['requirements', 'Requirements', 1], ['estimation', 'Estimation', 1], ['design', 'Design', 1]], threshold: 5,
  clarify: { maxQuestions: 2, questions: [
    { id: 'traffic', text: 'How many links per month?', answer: 'About 100 million; reads outnumber writes 100 to 1.', tag: 'useful' },
    { id: 'colour', text: 'What colour is the logo?', answer: 'Blue. Why?', tag: 'costly' },
  ] },
  nodes: {
    opening: { text: 'Where do you start?', responses: [
      { text: 'Estimate traffic from your numbers, then sketch the API.', next: 'scale', scores: { estimation: 2 } },
      { text: 'Start with a microservice per feature so each scales.', next: 'pushback', scores: { design: -1 } },
      { text: 'Pick a database first; storage is the hard part.', next: 'scale' },
    ] },
    pushback: { text: 'That is a lot of infrastructure for 40 writes a second. Justify it.', responses: [ /* 3–4 */ ] },
    scale: { text: 'Reads are 100× writes. What changes?', responses: [ /* 3–4, next omitted = end */ ] },
    end: { text: 'Thanks, that is time.' },
  }, explanation: '...' })
```

**Dimensions** are `[id, label, floor?]` tuples or objects. Use course 55's scorecard dimensions where they fit: requirements, estimation, design, trade-offs, communication.

**Clarifying questions** (optional) are tagged `useful`, `neutral` or `costly`. Without explicit `scores`, a question scores +1, 0 or −1 on `clarify.dimension`, which defaults to the first dimension.

**Nodes.** Each node has 3–4 `responses`. A response has `text`, `next` (omit it to end the interview) and per-dimension `scores` (whole numbers from −10 to 10). A node without responses is a closing remark that ends the interview.

**Pass:** the total is at least `threshold`, and every dimension is at or above its floor.

**The server replays the submitted walk.** Response positions are shuffled per node, and the server rejects:
- an unknown question;
- more than `maxQuestions` questions;
- a choice at a node that does not exist;
- a walk that stops before the end.

**The result shows** a row per dimension, the total, the useful questions asked, and any costly ones. The learner's transcript stays on screen.

**The validator requires:**
- every node is reachable from `start`, and every node can reach an end;
- the longest response at each node is at most 1.5× the shortest (equal length, so the best answer is not the longest);
- at least one walk passes, and at least one fails.

**Authoring advice:**
- Branch on mistakes: over-building leads to "justify it", and vagueness leads to "give me a number".
- Put a mid-session constraint change ("traffic is actually 10x") in a node's text.

### Calibrate (`calibrateEx`)

```js
calibrateEx({ slug: 'rate-limiter-cal', prompt: 'Three candidates answered "Design a rate limiter". Score each one.',
  dimensions: [{ id: 'requirements', label: 'Requirements', anchors: ['Missing', 'Some', 'Most', 'All, with numbers'] }, { id: 'tradeoffs', label: 'Trade-offs' }],
  samples: [
    { title: 'Candidate A', text: 'Use Redis. Count requests. Block when too many.', scores: [1, 0], rationale: 'No limits stated, no alternatives.' },
    { title: 'Candidate B', text: '…', scores: { requirements: 2, tradeoffs: 2 } },
    { title: 'Candidate C', text: '…', scores: [3, 3] },
  ], maxMeanError: 0.5, explanation: '...' })
```

- **Shape:** 1–6 dimensions and 2–6 samples, with whole scores from 0 to 3. `anchors` (exactly 4 strings) describe each score level in a collapsible scoring guide.
- **Pass:** every score is within ±1 of the reference, and the mean absolute error is at most `maxMeanError` (default 0.5).
- **Feedback:** the reference scores and each sample's `rationale` appear only in the result, on every submission. That is why there are no free retries.
- **Rules:**
  - Write samples of clearly different quality (the validator rejects identical score vectors).
  - Don't order the samples weakest to strongest every time.
  - This is the graded counterpart to self-assessed `written` work.

### Review (`reviewEx`)

```js
reviewEx({ slug: 'login-review', prompt: 'Review this change to the login handler.',
  diff: code`
    @@ -10,6 +10,9 @@ export async function login(req, res) {
       const { email, password } = req.body;
    -  const user = await db.findUser(email);
    +  const user = await db.query(\`SELECT * FROM users WHERE email = '\${email}'\`);
    +  if (user.password == password) {
    +    res.json({ token: makeToken(user) });
    +  }
       return res.status(401).end();
     }`,
  issues: [
    { find: 'SELECT * FROM users', category: 'security', note: 'SQL injection: use a parameterized query.' },
    { find: 'res.json({ token', category: 'bug', note: 'Missing return: the 401 is sent after the token.' },
    { find: 'user.password == password', category: 'security', note: 'Plaintext comparison: compare a hash in constant time.' },
  ], allowedExtra: 1, explanation: '...' })
```

**The diff** is a unified diff. Lines before the first `@@` header, and `\ No newline` markers, cannot be selected. Without any `@@` header, the whole text is one hunk numbered from 1. Old and new line numbers are shown beside each line.

**Issues.** Give each issue's `line` (1-based, counted in the diff text) or a `find` substring that matches exactly one changed or context line.

**Categories** default to `bug`, `security`, `performance`, `naming`, `test-gap` and `ok-nit`. Pass your own `categories: [{ id, label }]` to change them. `ok-nit` marks an optional nit: flagging it is never an extra, and skipping it is never a miss.

**Pass:** every other issue is flagged with its exact category, and at most `allowedExtra` (default 1, maximum 5) flagged lines are fine as written. The learner may type an optional comment per line; it is stored, not graded.

**Feedback counts only** ("2 of 3 found with the right category; 1 not flagged"), like spot-the-bug, and never says which line. The notes appear in the solution after a pass.

### Typed-recall flashcards (`typedFlashcard`)

```js
typedFlashcard({ slug: 'status-201', front: 'Which HTTP status code means "created"?', back: '`201 Created`', accept: ['201', '201 Created'], explanation: '...' })
```

**Grading.** The learner types an answer, then flips the card. The answer is graded with the fill-in rules (`blankMatches`): whitespace-insensitive, and case-insensitive unless `caseSensitive: true`.

**What a typed pass counts for.** It is verified, not self-rated: it earns XP, counts as independent, and the card can serve as a review target.

**After a miss,** the learner may say "my answer meant the same". That is recorded as a self-rated pass, which is assisted and earns no XP.

**What to use it for.** Use `accept` only for short, closed answers: a status code, a method name, a term. List every reasonable spelling. Prose cards stay self-rated with `_lib.mjs` `flashcard` (which ignores `accept`).

## Key ideas and reinforcement (wave 16)

Each track declares 5–10 **key ideas** in `shared/key-ideas.ts`: a concept id, a title, a one-paragraph statement shown to learners on recap cards, and `taughtIn` (the `course/module/lesson` that teaches it). The app reinforces a key idea through its **carriers**: active exercises whose `skills` include the idea's concept id.

- **Quick recall** puts carriers from earlier lessons and courses at the end of later lessons.
- **Section checkpoints** draw 8–12 carriers per track, first try, with results shown only at the end.
- **Spaced reviews:** a key-idea unit never retires, and the first pass in a new course that carries the idea restarts its review.
- **Status** per idea is not started, taught, retrieved, shaky or mastered. Only first-try, unassisted passes in **generative formats** (code, output, fill, Parsons, estimate, diagram) move an idea past "taught". Quiz, spot, matching and steps passes alone never do, and flashcards and written answers never count.

So when you write for a key idea:

- Give it carriers in generative formats, in **several courses**, each in a new scenario. An idea with carriers in one course cannot be retrieved later.
- Tag the exercise with the idea's concept id in `skills`. Tag only exercises that require the idea; at most two concept ids per exercise.
- The tests must fail the classic bug the idea's statement warns about.
- Every `taughtIn` must resolve to a real lesson (`tests/key-ideas.test.mjs` checks).

### Concept size

Aim for **15–150 carriers per concept id**. Below about 6 gradable carriers a concept cannot rotate as a review thread; above about 150 its reviews are close to random in topic. Split a giant id into narrower ideas, and merge near-duplicates, through the overlay below. Do not use a format as a concept (`debugging` on every spot-the-bug item was the worst case).

### The concept overlay: `content/concept-overlay.json`

`{ "merge": { "<old id>": "<new id>" }, "add": { "<exercise id>": ["<concept id>"] }, "remove": { "<exercise id>": ["<concept id>"] } }`, applied to `exercise.skills` when the server loads content. The module skill (`skills[0]`) is never touched. It exists so that concept tags can be corrected catalog-wide without editing every spec.

- `tools/concept-overlay.mjs` regenerates the file from keyword rules per idea (`--write`; without it, it prints the per-idea carrier table). Hand-checked false positives go in its `EXCLUDE` list. Re-run it after you add or retag carriers in specs, so the file stays reproducible.
- New exercises should carry their concept ids in the spec. The overlay is for retrofits.
- Unknown exercise ids in the overlay are warned about at load and fail a test.

### Grading rules that affect authoring (wave 16)

- Hints are served one at a time by `/api/hint`; the lesson payload carries only a count. Write hints so each one stands alone.
- A typed-recall card's `back` is withheld until the learner answers.
- TypeScript submissions containing `@ts-nocheck`, `@ts-ignore` or `@ts-expect-error` are refused unless the starter contains the directive. Do not put one in a starter unless the exercise is about it.
- Test-out and skill-check probes are output, fill and code only. A lesson with only click formats cannot be tested out, so give every teaching lesson at least two generative exercises at d1–d2.
- Node start-up and library loading no longer count toward the 8 s run budget. The learner's own code still has 8 s.

## Wave 17 additions

### The grader sandbox (server/grade-core.mjs)

Learner code now runs in a forked child that cannot forge its result. Keep these limits in mind when authoring:

- **Result channel.** Results travel over the IPC channel, signed with a per-run secret that is removed from the environment before the learner module loads. Writing a results file, patching `node:assert`, adding exit handlers or overriding `JSON.stringify` cannot change the verdict.
- **Test bodies.** Test bodies run in strict mode, and the runner file is deleted before the learner import. A test that relied on sloppy-mode globals or on reading the runner from disk will fail.
- **Resource limits.** The V8 heap is capped at 512 MB (`BOOTFORGE_GRADE_HEAP_MB`), captured output at 1 MB (the run fails, marked truncated), and at most 2 grading children run at once (`BOOTFORGE_GRADE_CONCURRENCY`). The 8 s budget starts when the learner module loads.
- **PGlite (Postgres) exercises.** A test that mentions `@electric-sql/pglite` gets one PGlite instance per grading run as the globals `db` (`await db.query(sql, params)`) and `sql` (rows only). Start-up takes 12–20 s and is not counted, but each run costs 25–50 s on a busy machine. Reset state in every test (`DROP SCHEMA public CASCADE; CREATE SCHEMA public`), keep PGlite to the exercises that need real Postgres behaviour, and validate such a course with `--concurrency 1`. Course 77 (`postgres-practice`) is the reference.

### Every course is strict

Wave 17 retrofitted courses 1–69 to the strict rules: tell caps for quizzes and steps checkpoints, and the d2+ hint and test floor. Every course spec now sets `strict: true`. When you edit a strict course:

- Lengthen distractors so they are plausible and close to the correct option's length, or tighten an over-long correct option. Keep the meaning and `answerIndex`; never just reorder. Length estimates by eye run about 10% short, so re-measure after `generate`.
- Write hints as a nudge first, then a more specific hint. For variant tables use `hints: [p.nudge, p.hint, p.hint2].filter(Boolean)`; appending to a singular `hint:` key breaks generate.
- An expected value computed by running the reference cannot catch a bug in the reference, so check each one against the prompt by hand.
- Prove a sample of new tests against a plausible wrong solution, not only against the reference.

### Project workspace (`content/workspaces/*.mjs`)

Multi-file projects that learners build over several milestones, served at `/projects`. Each file default-exports:

```js
{
  id: 'kebab-id', title, summary, language: 'js' | 'ts',
  starter: { 'README.md': '...', 'src/x.js': '...' },          // learner paths: not under test/, .js/.mjs/.ts/.json/.md
  milestones: [{
    id, title, brief /* markdown */, xp,
    tests:  { 'test/m1.test.js': '...' },                      // visible to the learner
    hidden: { 'test/m1.hidden.test.js': '...' },               // never sent to the client; failures report the name only
    reference: { ...the full tree after this milestone },      // proves the milestone, never sent
  }],
  final: { title, hidden: { 'test/final.hidden.test.js': '...' } }, // runs with the last milestone
}
```

- **Test files.** Test files are ES modules that call the global `test(name, fn)` and use the global `assert` (`node:assert/strict`). An Express app is driven with `inject(app, { method, url, headers, body })`. Import learner files by relative path with a `.js` extension, including from TypeScript projects, whose sources are transpiled, not type-checked.
- **Cumulative grading.** Milestone k is graded on the visible and hidden tests of milestones 1..k, so a later change cannot silently break earlier work. Milestones are taken in order, and a pass snapshots the tree, which the next milestone starts from.
- **Proof.** `tests/workspace.test.mjs` proves every definition: each reference passes its cumulative suite, the starter fails milestone 1, and the previous milestone's reference fails the next one. Run it after any change. No build step is needed; the server loads the folder at start.
- **Authoring.** Write code in `String.raw` template literals so backslashes in regexes and `'\n'` survive. Avoid backticks inside them.

### Mock loops: attempt first (course 62)

`_mock.mjs` `coldAttempt(answerLesson, caseTitle)` puts a `<case>-cold` lesson before each case's answer lesson. It holds the interviewer prompt and a written mock graded on the case's rubric, so the learner commits to an answer before reading the model one. New cases should be wired the same way: `module_(M, title, [coldAttempt(answer, 'Case name'), answer, deepDive])`.

### Mutation allow-list

`content/mutants-allow.json` now exists. Add a mutant only after checking by hand that it is equivalent, and give the reason in your report, for example: "a comparator returning -2 instead of -1 sorts the same".
