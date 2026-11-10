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
8. TypeScript exercises: `language: 'ts'`. They are transpiled (not type-checked), so tests must verify **runtime behavior**; use prompts that make the typing itself necessary to writing the code (e.g. generics the solution must use to compile mentally) and verify shapes/behavior.
9. **Backtick warning**: specs are template-literal-heavy. Inside `code\`...\`` blocks and markdown strings, escape literal backticks as \\\` or use indented code blocks. Markdown inline code in plain-quoted strings is fine: `'Use `const` here'` is NOT valid JS — use template literals with escaped backticks, or concatenation.
10. Difficulty: 1 = warmup/recall, 2 = standard application, 3 = challenge/combination. Default XP: 10/20/35 (quiz 5/15/30). Mix per lesson: start with 1-2 warmups (quiz/output), core codeEx drills at difficulty 2 via `variants()`, end with one difficulty-3 challenge.
11. Use `variants(paramList, (p) => fnEx({...}))` to scale drills — each variant must differ meaningfully (different data/operation/edge case), not just renamed. 8-20 exercises per lesson.
12. Starters: give a commented function signature or scaffold with a `// your code here` hole — never the answer.
13. Author short code exercises as deterministic logic or Node-core work, without network, user-file, or npm dependencies. React and Express drills use **simulations** (plain element trees, reducers, fake request/response recorders); label that limitation honestly. SQL exercises may execute **real SQLite** through `node:sqlite` in an in-memory database. Do not call real SQL a simulation. This is an authoring restriction, not a claim that the Node subprocess is a security sandbox. Real browser/server projects use the project workflow below and are completed in the learner's own repository.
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

### Tiers, real React, type-level TypeScript, real HTTP, tickets (2026-11 review pass)

- **Tiers.** Every exercise is `core`, `extra` or `challenge`. The default is derived at load time by
  `server/tiers-core.mjs` (first quiz; first difficulty-2 output or spot; first code exercise; a middle code
  exercise with a different slug prefix; the difficulty-2 `reviewOf` alternate of the lesson's challenge, else
  the last code exercise; filled to 4, capped at 5; never flashcards or written). Mark an exercise
  `tier: 'core'` to make it the lesson's main practice: author-marked core exercises replace the derived code
  picks, with one quiz and one output/spot kept in front. Everything in `practice-lab` and every
  `systems-view` lesson outside the design tracks is optional. The validator fails a lesson with fewer than
  3 core exercises.
- **Titles.** The helper defaults ("Recall", "Quick check", "Predict the output", "Match them up") are replaced
  at load time by a humanised slug, so write slugs that read well and do not give the answer away.
- **Course metadata** (`summary`, `outcomes`, `prerequisites`, lesson `goal`) lives in
  `content/course-meta.json`, merged at load time.
- **`componentEx`** (`jsx`/`tsx`): real React in jsdom. Tests get `rtl` (`render`, `screen`, `within`,
  `waitFor`, `userEvent`, `fireEvent`, `act`, `cleanup`) and a global `React`. Query by role and accessible
  name. Inject timers and fetchers as props. Use `userEvent.setup({ delay: null })`. Never pass a DOM node to
  `assert.equal` (formatting the node for the failure message is slow enough to time out): assert on
  `el === null` or on text.
- **`typeEx`** (`ts`/`tsx`): graded by the compiler. `typeTests` is a separate file that imports the solution
  as `mod`, with `Expect`/`Equal` and `// test: <label>` comments; `// @ts-expect-error` lines assert that
  something must not compile. Learner code containing `@ts-ignore`, `@ts-nocheck` or `@ts-expect-error` is
  rejected. All TypeScript reference solutions must type-check under `strict` (set `typecheck: false` only
  for an exercise that depends on loose typing).
- **Network: loopback via `httpEx` only.** Express exercises export `createApp(deps)`; tests reach it through
  real requests on 127.0.0.1 port 0. No other network; inject `db` and `now`.
- **`format: 'ticket'`**: a working 60–150 line starter plus a ticket; tests cover the new behaviour and the
  existing behaviour.
- **Quiz options.** The correct option must not be identifiable by length. The validator warns when it is
  strictly the longest in more than 40% of a course's quizzes. Keep rationale ("because…") in the
  explanation, not in the option.
- **Projects** live in `content/projects/<id>/` (`project.json`, `starter/`, `steps/`, `checks/`,
  `solutions/NN-<id>/` snapshots). `node tools/validate-project.mjs --project <id>` must print
  `Project <id> valid. ✓`.
