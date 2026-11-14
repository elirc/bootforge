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

<!-- merge-impl:guide:begin -->
## Wave 15 additions (merged from the agents' notes)

Merged by `tools/merge-impl.mjs` from each agent's `guide` field; the details and contracts are in `opus55review/impl/<agent>.md`. Edit the source JSON and re-run the script rather than editing this block.

<!-- from opus55review/impl/v-grader.json -->
### Grader rules and new code formats (wave 15)

New helpers: `content/src/_ts.mjs` (`withRules`, `compileQuiz`), `content/src/_dom.mjs` (`domEx`), `content/src/_testing.mjs` (`testEx`, `refactorEx`). The `_lib.mjs` helpers keep only the fields they know, so `forbid` and `structure` are attached by wrapping the helper's result with `withRules`.

#### `forbid`: rules the prompt states, enforced from the syntax tree

When a prompt says "no `any`, no `as` casts, no `!`", declare it, or nothing enforces it:

```js
import { withRules } from '../_ts.mjs';
withRules(codeEx({ slug: 'fix-untyped-accumulator', language: 'ts', /* ... */ }), { forbid: ['any', 'as', 'non-null', 'ts-ignore'] })
```

- `any`: an explicit `any` type anywhere.
- `as`: `x as T` and `<T>x`. `as const` is allowed.
- `non-null`: `x!`.
- `ts-ignore`: `@ts-ignore`, `@ts-expect-error` or `@ts-nocheck` in a comment. This is the only rule a `js` exercise may use. Type tests are a separate file and are not scanned.

The learner sees one result, "Code rules: no `any`, no `as` casts, …", which lists each offending line and says what to do instead. The validator fails a reference solution that breaks its own `forbid`. It also warns about ts/tsx prompts that rule out casts or `any` but declare no `forbid`.

#### `structure`: refactor while keeping the tests green

`withRules(ex, { structure })` (any language) adds one result per rule. These results appear only after every test passes:

| Rule | What it checks |
|---|---|
| `maxFunctionLines: n` | No function, arrow or method is longer than n lines. |
| `maxNesting: n` | `if`, `for`, `while`, `switch` and `try` nest at most n deep within one function. `else if` does not add a level. |
| `helpers: ['money']` | The named function exists and is used outside its own body. |
| `maxLiteralRepeats: n` | No string or number literal appears more than n times. Exempt: 0, 1, -1, `''`, import paths, types and object keys. |
| `allowLiterals: [...]` | Literals exempt from `maxLiteralRepeats`. |

`refactorEx` is a ready-made form of this. It needs `starter` (working but tangled code that already passes the tests), `solution` and `structure`. The validator checks that the starter passes the tests and breaks at least one rule.

```js
import { refactorEx } from '../_testing.mjs';
refactorEx({ slug: 'refactor-receipt', title: 'Untangle the receipt', prompt: 'Keep the output identical; extract `money(n)`; no function over 8 lines.',
  starter: tangled, solution: clean, tests, structure: { helpers: ['money'], maxFunctionLines: 8, maxLiteralRepeats: 1 }, explanation: '…' })
```

#### `domEx`: a real DOM in jsdom with Testing Library

Before **each** test the grader resets the page:

- `document.body.innerHTML = html`;
- listeners that the learner's code added to `window` or `document` are removed;
- a fresh copy of the learner's module is imported.

So a script that wires up the page when it loads works, and so does a module that exports `mount(root)`.

Test bodies get these as globals, and also on `rtl`:

- `screen`, `within`, `waitFor`, `fireEvent`, `userEvent`, `prettyDOM`;
- every screen query bound to the body: `getByRole`, `getByLabelText`, `getByText`, `queryBy…`, `findBy…` and the rest.

Query by role and label: they compute the accessible name, so they test the markup a screen reader sees. Use language `js`, or `ts` (type-checked with the DOM lib). There is no time and no network: inject them.

```js
import { domEx } from '../_dom.mjs';
domEx({ slug: 'greet-form', title: 'Greet on submit',
  html: '<form id="greet"><label>Name <input name="name"></label><button>Greet</button></form><p role="status"></p>',
  prompt: 'On submit, show "Hello, <name>!" in the status paragraph without reloading.',
  solution: code`
    const form = document.querySelector('#greet');
    const status = document.querySelector('[role="status"]');
    form.addEventListener('submit', (event) => { event.preventDefault(); status.textContent = 'Hello, ' + form.elements.name.value + '!'; });
  `,
  tests: [{ name: 'greets by name', code: `
    await userEvent.type(getByLabelText('Name'), 'Ada');
    await userEvent.click(getByRole('button', { name: 'Greet' }));
    assert.equal(getByRole('status').textContent, 'Hello, Ada!');` }],
  explanation: '…' })
```

#### `testEx`: write the test that catches this bug

The learner writes `node:test` and `node:assert/strict` tests that import `./<subject>`. The grader runs the learner's file:

- against the correct `implementation`, and any `alsoCorrect` versions: every test must pass;
- against each of the `bugs`: at least one test must fail.

There is one result row per implementation: "passes against the correct implementation", then "catches: ignores quantity" (or "catches hidden bug 3" when the bug has `hidden: true`). The learner sees which bugs slipped through.

Each bug is either `source` (a whole module) or `replace: [from, to]`, a single exact edit of the implementation. `hunt()` variants map onto `replace` directly.

The node:test subset that works:

- `test`/`it` (with `{ skip }`);
- `describe`/`suite` with synchronous bodies;
- `beforeEach`/`afterEach` (scoped to their `describe`) and `before`;
- `test.skip`/`test.todo`;
- the real `mock`.

Each test has 2 s.

The prompt shows the correct module unless `showSource: false`. The default starter imports every export. `files` adds shared modules. testEx generalizes testing-quality's `suiteEx` (`verify(candidate)` with function candidates): prefer `testEx` for new items. The mutation tool skips both.

```js
import { testEx } from '../_testing.mjs';
testEx({ slug: 'test-cart-total', title: 'Test the cart total', subject: 'cart.js',
  implementation: 'export function total(items) {\n  return items.reduce((sum, i) => sum + i.price * i.qty, 0);\n}\n',
  bugs: [{ name: 'ignores quantity', replace: ['i.price * i.qty', 'i.price'] },
         { name: 'skips the first item', replace: ['items.reduce', 'items.slice(1).reduce'] }],
  prompt: 'Two regressions shipped last month. Write tests that would have caught both.',
  solution: code`
    import { test } from 'node:test';
    import assert from 'node:assert/strict';
    import { total } from './cart.js';
    test('empty cart', () => assert.equal(total([]), 0));
    test('price times quantity on every line', () => assert.equal(total([{ price: 2, qty: 3 }, { price: 5, qty: 1 }]), 11));
  `, explanation: '…' })
```

#### `compileQuiz`: "Will it compile?", confirmed by the compiler

`compileQuiz({ code, answer, choices, explanation })` type-checks the snippet when the course is built. Set `answer` to `'compiles'` or to the TS code of the **first** error; `line` is optional. The build fails if the compiler disagrees. Each choice is `{ code, text }`. "It compiles without errors." is added unless one choice has `code: 'compiles'`; give 3–4 choices of similar length. The prompt shows the snippet. The explanation ends with the real compiler output. Options: `language` `ts`/`tsx`, `dom` for browser globals, plus any quiz field.

```js
import { compileQuiz } from '../_ts.mjs';
compileQuiz({ slug: 'compile-optional-length',
  code: code`
    type User = { nickname?: string };
    export function nickLength(u: User): number {
      return u.nickname.length;
    }
  `,
  answer: 18048, line: 3,
  choices: [{ code: 18048, text: "Error: 'u.nickname' is possibly 'undefined'." },
            { code: 2339, text: "Error: Property 'length' does not exist on type 'string'." },
            { code: 2322, text: "Error: Type 'number | undefined' is not assignable to 'number'." }],
  explanation: 'Under strictNullChecks an optional property is `string | undefined`; read it with `?.` and a default.' })
```

#### Mutation smoke test: `tools/mutate.mjs` and `opus55review/impl/mutants/*.json`

`node tools/mutate.mjs --course <id>` grades up to 8 plausible wrong versions of every code exercise's reference solution. It uses the validator's machinery, with all mutants of one exercise in one runner process. A mutant that passes every test is a **survivor**: the tests do not pin that behaviour.

The mutant classes:

- `constant-return`: returns the first case's expected value.
- `mutate-input`: an in-place `push`/`sort`/`filter`/`splice` or `Object.assign` on an argument. Only generated when the prompt promises the input stays unchanged.
- `sql-no-order`, `sql-compare-flip`, `sql-drop-condition` (the second `WHERE` condition) and `sql-order-direction`.
- `no-transaction`: removes BEGIN, COMMIT and ROLLBACK.
- `guard-order`: swaps two adjacent guard clauses.
- `compare-flip`: `<`↔`<=`, `>`↔`>=`.
- `equality-flip`.
- `off-by-one`: 0/1 in conditions and slices, LIMIT/OFFSET n+1.
- `no-await`.
- `early-return-first` and `early-return-empty`.

`node tools/validate.mjs --course <id> --mutate` runs it too, and reports the survivors as warnings.

Each `opus55review/impl/mutants/<courseId>.json` has `survivors[exerciseId]` = `[{ class, description, line, diff, maybeEquivalent, equivalentHint }]`, plus `referenceFails`, `byClass` and totals. `SUMMARY.md` has the counts per course.

To fix a survivor, add the one case its hint names:

- a row exactly on the boundary;
- seed rows inserted out of order;
- an `Object.freeze`d input, or a before/after comparison;
- a failure injected between two writes, followed by a check that nothing persisted;
- a second case with a different answer.

Mutants marked `maybeEquivalent` are often harmless: ties in sort comparators, `return await` outside `try`, single-row results. Rerun `--course <id> --only <exercise id>` after fixing.

<!-- from opus55review/impl/f-formats.json -->
### Wave-15 formats: trace, estimate, review, branch (and Parsons groups, fill quotes)

Four interactive types, graded by `server/interactive-core.mjs` like the other teaching formats. The validator proves each one passes with its own reference answer. Import the helpers from `_lib.mjs`. Defaults for all four: **difficulty 2, XP 20** (difficulty 1 → 10, 3 → 35). None is core unless you set `tier: 'core'`.

**`trace`: trace the state.** `await traceStateEx({ slug, code, lang = 'js', probes, end?, react?, notes?, ask, explanation?, title?, prompt?, traceTitle?, ...meta })`. It is async (use top-level `await`). The code runs at build time through `traceViz`, and every value comes from the recorded steps, so you never write an answer. `ask` holds 2–4 checkpoints:
- `{ line, visit = 1, vars? }`: the `visit`-th time the probe on `line` fires;
- `{ step, vars? }`: a 1-based index into the recorded steps;
- `{ end: true, vars? }`: needs `end: ['expr']`.

`vars` defaults to every probed expression at that step. The values must be plain data: a function, a `[Object]`, or a truncated value throws. The learner types JS or JSON literals. Grading ignores quote style, whitespace, quoted keys, trailing commas and `Map(n)` sizes, and accepts a bare string (`hello` for `'hello'`), but `2` is not `'2'`. After solving, the explanation shows the recorded values and the full step-through viz.
```js
await traceStateEx({ slug: 'trace-cart-total', explanation: 'Each pass adds qty × 5.',
  code: code`
    const cart = [{ sku: 'a', qty: 2 }, { sku: 'b', qty: 1 }];
    let total = 0;
    for (const item of cart) {
      total += item.qty * 5;
    }
    console.log(total);`,
  probes: { 4: ['total', 'item.sku'], 6: ['total'] },
  ask: [{ line: 4, visit: 2 }, { line: 6 }] })
```

**`estimate`: a number with a tolerance.** `estimateEx({ slug, prompt, unit, answer, tolerance?, chain, decides, assumptions?, explanation?, title?, ...meta })`.
- `tolerance` is a number (a factor) or `{ factor } | { abs } | { rel }`. The default is factor 3: anything from answer/3 to answer×3 passes.
- The learner may type `1200`, `1.2k`, `3e5`, `4M` or `4 × 10^6`. The suffixes k, m, b and t mean thousand, million, billion and trillion.
- An optional assumptions box is shown and stored but not graded (`assumptions: false` hides it).
- `chain` is markdown for the reference reasoning; `decides` is one line saying what the number decides. After solving, both are shown with the reference value.
- Use it instead of formula-transcription drills (C-04).
```js
estimateEx({ slug: 'est-peak-writes', unit: 'writes/s', answer: 1160,
  prompt: 'A notes app has 2M daily users, each writing 5 notes a day; peak is 10× average. **Estimate peak writes per second.**',
  chain: '- 2M × 5 = 10M writes/day\n- 10M / 86,400 s ≈ 116/s average\n- × 10 at peak ≈ 1,160/s',
  decides: 'One Postgres primary is plenty; no sharding or write queue yet.' })
```

**`review`: a diff review with inline flags.** `reviewEx({ slug, before+after | diff | code, lang = 'js', issues, maxFalse = 1, explanation?, title?, prompt?, ...meta })`.
- `before`/`after` builds a unified diff for you. `diff` takes raw unified-diff text. `code` takes a whole file.
- `issues` holds 2–5 entries `{ line | lines: [from, to] | match: 'unique substring', category, note }`. In a diff, `match` prefers `+` lines.
- `category` is one of `bug | security | performance | naming | test-gap`.
- The learner flags lines and tags each one. It passes when every issue is flagged with its category and at most `maxFalse` other lines are flagged. Feedback names the category of each missed issue (never its line).
- `format` defaults to `'pr-review'`. The notes are listed in the explanation after solving.
```js
reviewEx({ slug: 'review-note-handler',
  before: 'const note = await db.get("SELECT * FROM notes WHERE id = ?", id);\nres.json(note);',
  after: 'const note = await db.get(`SELECT * FROM notes WHERE id = ${id}`);\nif (!note) return res.status(200).json({});\nres.json(note);',
  issues: [
    { match: 'WHERE id = ${', category: 'security', note: 'String-built SQL: injection. Keep the placeholder.' },
    { match: 'status(200)', category: 'bug', note: 'A missing note is a 404, not an empty 200.' },
  ] })
```

**`branch`: a debugging-session path.** `branchEx({ slug, prompt, steps, resolution, maxDetours = 1, explanation?, title?, ...meta })`.
- `prompt` is the scenario. `steps` holds 2–6 entries `{ text, question?, options, answer? }`. `text` is the observations (markdown).
- Each step has 3–4 options `{ text, result, correct?, id? }`. Mark the right move with `correct: true`, or give the step `answer` (an index or the exact text).
- Every wrong option needs a `result`, its consequence. The learner sees it and chooses again.
- It passes when the path reaches the fix with at most `maxDetours` wrong picks. `resolution` is shown at the end. `format` defaults to `'debugging'`.
- Write consequences that teach ("the error rate stays at 5%: it is not load"), not just "wrong".
```js
branchEx({ slug: 'debug-checkout-500', prompt: 'Since 14:02, **checkout returns 500** for 5% of requests.',
  resolution: 'Rolled back 4.12, then shipped the null check with a regression test.',
  steps: [
    { text: 'The error rate jumped at 14:02.', options: [
      { text: 'Check what deployed around 14:00', correct: true, result: 'Release 4.12 went out at 14:00.' },
      { text: 'Restart the database', result: 'Nothing changes, and open transactions are lost.' },
      { text: 'Add two app servers', result: 'Still 5%: it is not load.' }] },
    { text: 'Release 4.12 changed how `cart.coupon` is read.', answer: 1, options: [
      { text: 'Rewrite the coupon module', result: 'Hours of work while users keep failing.' },
      { text: 'Roll back to 4.11', result: 'Errors drop to zero within a minute.' },
      { text: 'Wait for more data', result: 'Another 300 checkouts fail.' }] },
  ] })
```

**Parsons `groups`.** `parsonsEx({ ..., groups: [[2, 3]] })` marks solution lines that may appear in any order among themselves. Give 1-based line numbers or the exact line strings. Groups must be disjoint, with 2+ lines each. Fix every puzzle listed in `opus55review/impl/parsons-swappable.txt` with `groups`, or by merging the independent lines (entries marked CHECK may really be order-dependent).

**Fill tolerance.** Code blanks accept a string literal in any quote style (`'A%'` = `"A%"` = `` `A%` ``, except templates with `${}`). Whitespace is ignored where it cannot change meaning (`a=>a*2` = `a => a * 2`, but `typeof x` ≠ `typeofx`, and `'a b'` ≠ `'ab'`). List other real alternatives per blank as before. Text-mode blanks are unchanged.

**React simulator.** `traceViz({ react: true })` now throws an authoring error on `useLayoutEffect` and on setState during render: React re-renders in those cases and the simulator would silently diverge. Use `useEffect`, an event handler, or derive the value during render.

**Grader options on code exercises.** `codeEx`, `fnEx`, `typeEx`, `componentEx` and `httpEx` now keep these fields unchanged: `forbid`, `structure`, `env`, `html`, `suite` and `refactor` (`CODE_PASSTHROUGH` in `_lib.mjs`). So `fnEx({ ..., language: 'ts', forbid: ['any', 'as'] })` works directly. `withRules(ex, { forbid, structure })` from `_ts.mjs`, which also validates the rules at build time, `domEx` and `testEx`/`refactorEx` keep working as before. `tools/validate.mjs` checks the values either way.

<!-- from opus55review/impl/m-mock.json -->
### Diagram exercises (`diagramEx`, wave 15)

Import from `content/src/_diagram.mjs`: `import { diagramEx, graph } from '../_diagram.mjs';`. Graded by `server/diagram-core.mjs` (through `interactive-core.mjs`, type `diagram`). `diagramEx` throws at build time when the item fails `diagramErrors`, and the validator re-checks it, so the reference answer is always proven to pass.

**The graph** is the course 59 shape: `{ elements: [{ id, kind, label, replicas? }], flows: [{ id, from, to, mode, label? }] }`. Kinds: `client`, `cdn`, `service`, `worker`, `queue`, `cache`, `db`, `third-party`. Modes: `sync` (solid arrow) and `async` (dashed). Arrows mean "calls / sends data to". Shorthand: boxes `['id', 'kind', 'Label']` (4th item = replicas), arrows `['from', 'to', 'sync', 'label?']` (ids default to f1, f2, …). `toDfd(graph)` and `toTopology(graph)` adapt a graph to course 59's `boundaryCrossings` and course 60's `findSpofs`.

**Two tasks.**
- `task: 'build'` (default): the learner draws. Give `parts` (named components in the palette; their ids are kept when placed, so constraints can name them; add 1–2 decoys), an optional `start` graph, 2+ `constraints`, and a `reference` graph (`elements` may list bare part ids). Every constraint is one named check in the feedback; all must pass. Give each constraint a `label` written as the requirement ("The order is saved before the event is published"), never as the fix. The validator rejects a reference that fails, a starting diagram that already passes, and "place every part, draw no arrows" passing.
- `task: 'critique'`: the learner flags boxes/arrows in a drawn design and tags each. Give `given` (ids unique across boxes and arrows), `flaws: [{ target, tag, why }]` (why 20+ chars, shown after solving) and optional `tags` (the menu; default every tag). Grading: found every flaw, named each correctly, no false alarms. Tags: `spof`, `sync-third-party`, `missing-idempotency`, `cache-no-invalidation`, `cross-tenant`, `unbounded-queue`, `shared-db`, `sync-cycle`, `publish-before-persist`, `no-auth`. The validator proves the tags a graph can show: `sync-third-party` must be a sync arrow into a third party, `sync-cycle` a sync arrow on a sync cycle, `spof` a box `findSpofs` reports (clients are entries, databases are sinks; give redundant boxes `replicas: 2`), `cache-no-invalidation` a cache nothing invalidates, `shared-db` a db linked to 2+ services, `publish-before-persist` an arrow into a queue. The other tags are checked by review only, so say why in `why`.

**Selectors** (any box argument): a string is a box id (a part id or a `start` box id); an object filters `{ kind: 'db' | [...], label: 'word' | [...], id }` (label words match case-insensitively as substrings). A rule passes for multi-box selectors when any matching pair satisfies it (`edge`, `path`) or no pair violates it (`noEdge`, `noPath`).

**Constraint vocabulary** (`{ rule, ...args, label? }`):

| rule | args | passes when |
|---|---|---|
| `exists` | `node`, `min?` (1), `max?` | between min and max boxes match ("a node of kind X exists") |
| `absent` | `node` | no box matches (use for decoy parts) |
| `edge` | `from`, `to`, `mode?` | a direct arrow from→to (of that mode) exists |
| `noEdge` | `from`, `to`, `mode?` | no such direct arrow ("no sync edge from checkout to email") |
| `path` | `from`, `to`, `mode?` | a chain of arrows (all of that mode, if given) connects them |
| `noPath` | `from`, `to`, `mode?` | no such chain ("no sync call chain from checkout to the provider") |
| `before` | `from`, `first`, `then` | `then` is reachable from `from`, and only through `first` ("write path persists before publish") |
| `singleOwner` | `store?` ({kind:'db'}), `owner?` ({kind:'service'}) | every store is linked (either direction) to exactly one owner ("every store has one owning service") |
| `cacheInvalidated` | `cache?` ({kind:'cache'}) | every cache has an incoming arrow labelled like invalidate/evict/purge/bust/delete/refresh/update, or from a worker |
| `acyclicSync` | (none) | no cycle among sync arrows |

**Example (build).**

```js
diagramEx({
  slug: 'diagram-checkout', title: 'Draw checkout', difficulty: 2, tier: 'core',
  prompt: 'Checkout must save the order, tell the warehouse, and email a receipt. The email provider is slow and sometimes down; checkout must not wait for it, and no event may be published for an order that was not saved. Draw it with the parts below (not every part belongs).',
  parts: [['web', 'client', 'Web app'], ['checkout', 'service', 'Checkout API'], ['orders', 'db', 'Orders DB'],
          ['events', 'queue', 'Order events'], ['mailer', 'worker', 'Email worker'], ['email', 'third-party', 'Email provider'], ['cache', 'cache', 'Product cache']],
  constraints: [
    { rule: 'edge', from: 'checkout', to: 'orders', mode: 'sync', label: 'Checkout saves the order' },
    { rule: 'before', from: 'checkout', first: 'orders', then: 'events', label: 'The order is saved before the event is published' },
    { rule: 'noPath', from: 'checkout', to: 'email', mode: 'sync', label: 'Checkout never waits on the email provider' },
    { rule: 'path', from: 'checkout', to: 'email', label: 'The receipt still reaches the email provider' },
    { rule: 'absent', node: 'cache', label: 'No cache is needed on this write path' },
    { rule: 'acyclicSync' },
  ],
  reference: { elements: ['web', 'checkout', 'orders', 'events', 'mailer', 'email'], flows: [
    ['web', 'checkout', 'sync', 'POST /orders'], ['checkout', 'orders', 'sync', 'insert order + outbox row'],
    ['orders', 'events', 'async', 'relay publishes'], ['events', 'mailer', 'async', 'consume'], ['mailer', 'email', 'sync', 'send receipt']] },
  explanation: 'The outbox row is written in the order transaction, so an event exists only for a saved order; the worker owns the slow provider call.',
})
```

Prefer part ids in constraints for build items (deterministic); use kind/label selectors when the learner may add their own generic boxes. Diagram items are the design track's core item in place of a second code item (C-03): mark them `tier: 'core'`.

### Mock interview cases (`/mock`)

Case files live in `content/mocks/cases/<id>.json`, built by `node content/mocks/build.mjs` (`--check` validates only) from authored sources in `content/mocks/src/<id>.mjs` plus fields extracted from course 62's build. Format and rules: `opus55review/impl/m-mock.md`. The phase budgets and the six follow-up structures are in `content/mocks/src/framework.mjs`. A course lesson links to a case with `/mock` (the page lists every case).

<!-- from opus55review/impl/e1-engine.json -->
### Review twins and Parsons versions (wave 15 engine)

- A code exercise's `reviewOf` twin (tier extra) is served on the day-7 re-code and after an assisted pass; keep it a different task with the same skill.
- A Parsons item with `reviewOf: <code exercise id>` is offered as the "Parsons version" in the hint ladder and queued after a "syntax slip" tag.
- A lesson's `steps` worked example is queued after two "concept gap" tags, together with one optional code item that is not a review twin.

<!-- from opus55review/impl/e2-daily.json -->
### Core sets (server/tiers-core.mjs, wave 15)

- A derived core set has at most **5** items and at most **2 code** items: one retrieval item (the first quiz), an entry code item (the first code exercise), a capstone (the d2 `reviewOf` alternate, else the last code exercise) and one prediction (output/spot), filled to 4 with non-code items (new types first, prediction formats before a second quiz). A third code item is added only when the lesson would otherwise have fewer than 3 core items.
- Near-identical code items are never both core: solutions are compared by shape (identifiers, short strings and numbers become placeholders; long strings such as SQL keep their words). `isString`/`isBoolean` count as the same item.
- **Author-marked `tier: 'core'` always wins.** Marked code/quiz/output/... items replace the derived practice (a retrieval and a prediction item are added in front while there is room under 5). A marked **explain-back (`written`) or worked example (`steps`)** is added on top of the derived set, which shrinks to keep the lesson at 5 (it always keeps the quiz and an entry code item). An author may mark one item beyond 5 (tierErrors allows 6).
- `estimateMinutes(ex)` per item (code 3/6/12 by difficulty, written 8, steps 3, flashcard 1, others 2) and `readingMinutes(lesson)` at 200 words a minute; `lessonMinutes(lesson)` = reading + core. Today and the course page count reading time for lessons not started yet.
- The placement check (Practice > Placement check) uses one quick probe (quiz/output/fill/match/spot/parsons, estimate, or a trace with at most 2 one-variable checkpoints) from the first lesson of each module unit and the quickest core **code** item of its last lesson, so every module should have at least one core code item and one quick d1/d2 item.

<!-- from opus55review/impl/p-projects.json -->
### Projects (`content/projects/<id>/`)

- `project.json`: `id`, `title`, `summary`, `prerequisites` (course ids shown on the page), optional `unlockAfter` (course ids whose core must be complete before Today offers the project; defaults to `prerequisites`), `steps[]` with `id`, `title`, `xp`, `lessons` (`/lesson/<course>/<module>/<lesson>`; their modules become the skills a pass is evidence for) and optional `skills` (extra skill ids).
- Folders: `starter/`, `steps/NN-<id>.md` (needs a `- [ ] ` checklist and an "If you are stuck" section), `checks/NN-<id>.test.mjs` (node:test; read the workspace from `BOOTFORGE_WORKSPACE`), `solutions/NN-<id>/` (files that change in that step; applied cumulatively).
- Checks must pass cumulatively (validate-project proves it) because `bf check` re-runs every earlier step.
- Temporary files in checks: `makeScratch(prefix)` from `tools/bf.mjs` (outside the repo, with a node_modules link). Mutation testing of learner tests: `applyPatch`, `runTestSuite`, `mapLimit` from `tools/bf.mjs`; report a score with `t.diagnostic(...)` (bf prints diagnostics under the step) and honour `BOOTFORGE_REQUIRE_ALL_MUTANTS=1` (set by validate-project) by failing unless the reference suite catches every mutant.
- In jsdom checks, never pass DOM nodes to `assert.equal` (printing a node can take minutes); task-web's `_helpers.mjs` also gives nodes a short inspect form.

<!-- from opus55review/impl/p2-projects.json -->
### bf projects: inventory-api and ship-it conventions

- Both follow task-api's layout: `project.json` (steps with `lessons`, `skills`, and `unlockAfter`), `steps/NN-<id>.md` (acceptance checklist + "If you are stuck"), `checks/NN-<id>.test.mjs` plus `_helpers.mjs`, `starter/`, and cumulative `solutions/NN-<id>/` snapshots.
- inventory-api `checks/_helpers.mjs`: `withApp(run, { spy: true })` passes the app a Proxy over `DatabaseSync` that logs every statement with its transaction number and mode; `assertCheckedWrite(log, writeRe, readRe, what)` asserts the write ran inside `BEGIN IMMEDIATE` after a read in the same transaction. Step 9 mutants are text patches on the reference (`applyPatch` from `tools/bf.mjs`), arenas live in `makeScratch()`.
- ship-it git steps: scenarios are defined once in `checks/_scenarios.mjs` (a fast-import builder: `commit`, `branch`, `switchTo`, `tag`, `lose(n)` for a reflogged reset, `write` for uncommitted changes) and seeded by both the starter's `scripts/scenario.mjs` and the checks. A check inspects `scenarios/<name>/` when it exists (work by hand), else seeds a temp copy and runs `drills/<name>.mjs` (the scripted form the reference solutions use). Every git call sets `GIT_CEILING_DIRECTORIES` to the repo's parent so git can never act on a repository above it.
- ship-it parsers: `checks/_yaml.mjs` (workflow YAML subset; anchors, tags and multi-line flow/quoted scalars are reported as errors with a line number) and `checks/_dockerfile.mjs` (continuations, flags, exec vs shell form, stages).

<!-- from opus55review/impl/x1.json -->
### Daily session and review serves (x1, wave 15 round 2)

- A daily session takes at most 5 due items, at most 3 of them re-codes, interleaved with the quick items; their minutes count against the profile budget, so a heavy review day shrinks the lesson slice (never below one step). Due items it does not take are reported as "N more due: Practice → Daily review".
- Quick checks are served by a sibling chosen when the item comes due (not when it was learned): the review twin, the same format, unseen optional practice, or a core item solved by then; never an unsolved core item, unique within the due set. A lesson whose checks are all core therefore still gets real sibling checks. An item serves itself only when its lesson has nothing else, so give every lesson at least two non-code items.
- The placement check alternates code units (a quick probe + a short coding task) with quick-only units (two quick items of different formats), so a 15-minute run covers about three modules. Every module still needs one quick d1/d2 item and one core code item.

<!-- from opus55review/impl/k1.json -->
### Key ideas (wave 15)

Key ideas are the review and transfer unit: 3-6 per teaching module, each one sentence a working developer must hold. They live beside the course, not in it: `content/key-ideas/<courseId>.json` (env `BOOTFORGE_KEY_IDEAS` overrides the folder). Files and folders whose name starts with `_` are not live; `content/key-ideas/_seed/` holds machine-cleaned reviewer seeds that you promote into a live file once they are true for your course. A course without a live file behaves exactly as before.

**File shape** (`KeyIdeaFile` in `shared/types.ts`):

```json
{ "course": "async-js", "modules": { "patterns": [
  { "id": "async-js/patterns/abort-signal", "idea": "One sentence, at most 200 characters.", "why": "One line on why it matters on the job.",
    "priority": 1, "kind": "pattern", "lessons": ["async-js/patterns/cancellation"],
    "exercises": ["async-js/patterns/cancellation/abortable-sleep", "..."], "laterCourses": ["dom-browser/network-routing/fetch-abort"],
    "aliases": [], "sig": "AbortController|AbortSignal" } ] } }
```

- `id` is `<course>/<module>/<slug>` and must match where the idea sits. Ids are stable: never rename one without recording it as `ideaRenames` in your impl JSON (the lead applies renames); an old id goes into `aliases`.
- `priority`: 1 must keep (the core path's hard reviews), 2 standard, 3 reference. `kind`: `pattern` (you write it: needs core code at priority 1), `concept`, `judgement` (choose between options).
- `lessons`: the owner lessons, in this course. `exercises`: items that really test the idea, a **core item first**, code before checks; check the top 2-3 by eye. Allowed fields only: `id, idea, why, priority, kind, lessons, exercises, laterCourses, retrieves, aliases, senior, sig`.
- `laterCourses` is authored intent (`course[/module[/lesson]]`, `project:<id>/<step>`, `mock:<case>`). Real retrieval sites are derived when the app loads: exercises with `retrieves`, project steps' `keyIdeas`, mock cases' `keyIdeas` and the `idea` on their follow-ups and contrast deltas. Never write into another course's ideas file.
- `sig`: a regex (matched case-insensitively against later lesson titles and goals) for the re-teach detector.

**The owner rule.** Each mechanism has one owner lesson. A later lesson that needs it opens with 1-2 retrieval items and a recap of two sentences or fewer that links the owner, then teaches only the new angle. Mark a retrieval item with `retrieve(ideaId, exercise)` from `_lib.mjs`: it sets `retrieves`, prefixes the title with "Retrieve: " and makes the item `tier: 'extra'` unless you set a tier. Every `_lib.mjs` helper also accepts `retrieves: '<ideaId>'` directly (`diagramEx` does not: wrap it in `retrieve()`). Wrap existing `warmup-bridge` items the same way, pointing at prerequisite-course ideas. A `retrieves` must name an idea taught earlier in the path (a live file or a seed), never one owned by the same lesson.

**Checkpoints, course reviews and warm-ups are generated**, not authored: make them buildable. Every priority-1 idea has a core item in its owner lesson (core code for patterns), every idea has at least 2 servable non-written items (not written, not flashcard), every module at least 4, and explain-backs name an idea and put its `why` in the rubric.

**The gate** (after generate and validate):

```
node tools/key-ideas.mjs --check --course <id>          # "Key ideas valid. ✓" (exit 1 on errors); --use-seed checks the seed instead
node tools/key-ideas.mjs --checkpoint <id>              # every module: 5 items (6 with 5+ priority-1 ideas), code + prediction + judgement
node tools/key-ideas.mjs --course-review <id>           # 8-10 items, 2+ code, one explain-back
node tools/key-ideas.mjs --warmup <id>                  # up to 4 items from prerequisite and laterCourses ideas
node tools/key-ideas.mjs --audit [--strict]             # all live files (lead gate)
```

`tools/validate.mjs --course <id>` runs the same rules (errors fail; no ideas file is a warning, an error with `--strict-ideas`) and checks every exercise's `retrieves`. Errors: schema and enums, duplicate ids or aliases, an id prefix that does not match its place, unknown course/module/lesson/exercise/laterCourses target, a `retrieves` that is missing or not earlier, a module with fewer than 3 or more than 6 ideas (or a teaching module with none), a priority-1 idea without a core item (pattern: core code), a module with fewer than 4 distinct servable non-written items. Warnings: an all-written idea, an idea with fewer than 2 servable items, `exercises[0]` not core, a priority-1 idea with no retrieval site yet, a priority-2 idea without a core item, an archived `laterCourses` target, an exercise mapped to more than 3 ideas, an idea over 200 characters, a checkpoint or course review that does not build fully, an unmapped warm-up item, and the re-teach detector (a later course's lesson whose title or goal matches an idea's `sig` with no `retrieve()` item for it).

**Tells, low side.** `tools/tells.mjs` now also flags `LOW` when the correct option is strictly the longest in under 8% of 20 or more items of a kind ("never pick the longest" beats chance). Fix it like OVER: let some correct answers be the longest, with real content.

<!-- from opus55review/impl/pj1.json -->
### Project steps: `keyIdeas` and lesson links (pj1)

- A step in `content/projects/<id>/project.json` may list `keyIdeas`: distinct key idea ids (`<course>/<module>/<idea>`, lowercase letters, digits and dashes) that a pass of the step retrieves. `readProject` rejects anything else; `ext:` ids are not allowed. When a step pass is recorded, `server/projects.ts` calls every `onStepPassed` listener with `{ projectId, stepId, keyIdeas, at }`.
- `tools/validate-project.mjs` fails a project whose step `lessons`, or `/lesson/...` links inside the step Markdown, do not open a lesson, or point into a course listed in `content/archive.json`. Links into git-workflow, node-tooling and deployment-ops print as "pending" until their replacement exists. `--links-only` runs only this part.

<!-- from opus55review/impl/c02.json -->
### Explain-back items (c02 pattern)

Courses 4 and 5 add one short `written` explain-back per core lesson from a per-course `explain.mjs` (`EXPLAIN[lessonId]` + `withExplain(lesson)`), marked `tier: 'core'`, difficulty 2, 2–3 rubric bullets and a 200–350 character model answer. Wrap the lesson where the module is assembled: `withExplain(lesson)`. The derived core then shrinks to keep the lesson at five items.

### Optional reference lessons

A non-drill lesson must have at least 3 core items, so a short "reference" lesson that should be entirely optional goes into the course's `practice-lab` module (see `05-errors-modules/reference.mjs`). The course page shows it under "Extra practice".

<!-- from opus55review/impl/c07.json -->
### Course-local core helpers (wave 15, c07)

fullstack-crud and engineering-practice each have a `core.mjs` with `withCore(module)`. It appends, per lesson id: the lesson's explain-back (`written`, `tier: 'core'`, 'In 2–3 sentences, explain …', 2–3 rubric items, model answer of about 200–350 characters), extra exercises (new formats), explicit `tier` marks, and extra tests for variant-built exercises; in fullstack-crud it also appends a '### Build it for real' section linking the matching task-api / task-web step (`/projects/<id>?step=<stepId>`). Unknown lesson or exercise ids throw.

**SQL order tests.** fullstack-crud's `queryEx` (`15-fullstack-crud/_fx.mjs`) now adds one test per ordered query that runs it under `PRAGMA reverse_unordered_selects = ON`, so a query that relies on scan order instead of `ORDER BY` fails. The same pragma kills `sql-no-order` mutants in hand-written SQLite tests: SQLite returns rows of a rowid table in rowid order, so inserting seed rows out of order does not help; reversing unordered selects does.

<!-- from opus55review/impl/c01-r2.json -->
### Retrieval items inside courses 1–5 (c01)

- Warm-up bridges in courses 2–5 wrap every item in `retrieve('<prerequisite idea>', …)` through a small block at the end of each `warmup.mjs` (`RETRIEVES` map plus a `CORE` set that keeps the warm-up core). Copy that block for other warm-ups.
- A lesson that builds on an earlier course's idea opens with a labelled item: `functions-deep/finish.mjs` (`finishLesson(lesson, { explain, core, prepend, append, retrieves })` marks core slugs, wraps existing re-taught drills with `retrieve()`, and adds openers and the explain-back), `async-js/retrievals.mjs` and `errors-modules/retrievals.mjs` (`withOpeners(lesson)`). The lesson text starts with a two-sentence "Retrieve from course N" note linking the owner lesson (`/lesson/<course>/<module>/<lesson>`).
- When a lesson gains a new-format core item (trace, review, testEx), mark its one or two code items `tier: 'core'` as well: explicit core items replace the derived code picks, so marking only the new item drops the code from the core.
- `variants()` mappers must pass `tier: p.tier` for a `tier` in the parameter list to reach the exercise.
- Output snippets run as ES modules in a temporary folder, so an output item may write a module next to itself and `import()` it (see `errors-modules` `output-import-twice`), as long as it deletes the file.

<!-- from opus55review/impl/c03-r2.json -->
### TypeScript core items (ts-basics, ts-apps)

Every core TypeScript code item has an untyped starter (the learner writes the types), `typeTests` (`Expect<Equal<…>>` plus `// @ts-expect-error` lines for misuse, each under a `// test:` label) and `forbid: ['any', 'as']`. Course-local helpers in `content/src/07-ts-apps/_core.mjs`: `NO_ESCAPE`, `tsVariant({ difficulty, noun })` (the `variants()` mapper; params may carry `tier`, `typeTests`, `forbid`, `pure` (frozen inputs), `extraTests`), and `openWith(lesson, { slug: ideaId })` (moves the listed items to the front wrapped in `retrieve()`). `content/src/07-ts-apps/explain.mjs` `withCore(lesson)` prepends the lesson's `compileQuiz` (from `compile.mjs`) and appends its explain-back, both core. Narrow `unknown` with `typeof`/`in` (`'id' in obj && typeof obj.id === 'number'`) or `const rec: Record<string, unknown> = { ...obj }`; never `obj as Record<string, unknown>` in a core solution.

Warm-up bridges map every item to a prerequisite idea with a `RETRIEVES` table in the lesson file (`{ slug: [ideaId, 'core'?] }`), so the short warm-up core is kept explicitly.

<!-- from opus55review/impl/c05-r2.json -->
### sql-data helpers (c05, round 2)

- `11-sql-data/_sql.mjs`: `ddlEx` and `returningEx` now keep `tier`, `skills` and `format` like the other helpers (additive; fields were silently dropped before). `queryEx` and `mutationEx` take `extraRows`: a second, hidden dataset with boundary values and out-of-order rows. Use it whenever a prompt states a boundary (`> 40`, `>= ?`, a half-open period) or an order, so `>` vs `>=` and a missing ORDER BY are caught (review D: `where-age-over`).
- **Schema design from requirements** (A-14): give a requirements paragraph and only the table and column names the probes write through; grade with behavioural probes that insert valid rows and expect every forbidden write to throw (`assert.throws` without a message pattern, so any correct constraint passes). Never dictate types or constraint keywords. Example: `11-sql-data/wave15.mjs` `designEx`.
- **Query plans**: grade an index exercise on real `EXPLAIN QUERY PLAN` output (`db.prepare('EXPLAIN QUERY PLAN ' + sql).all().map((r) => r.detail)`): assert no `SCAN <table>`, a `SEARCH <table> USING (COVERING )?INDEX`, and no `TEMP B-TREE` when the index should also serve the ORDER BY; also re-check the query's rows. Example: `11-sql-data/indexes-and-plans.mjs`.
- `11-sql-data/wave15.mjs` `withWave15(lesson)` appends the explain-backs, marks the code items that must stay core when an author-marked item (review, branch) joins the core, and trims systems-view to a keep list.

### express-api (c05, round 2)

- `10-express-api/http-labs.mjs` `withHttpLabs` now also **prepends** retrieval openers (`openers` in `wave15.mjs`): the owner rule's "open with 1–2 retrieve() items".
- New lessons in `10-express-api/production.mjs` (structured logs; production middleware) show two raw-test preludes worth copying: an injected clock (`deps.clock`) that moves a fixed step per call, so `durationMs` is exact, and a `deps.write(line)` sink whose lines the test parses as JSON.

<!-- from opus55review/impl/c07r.json -->
### Notes from c07r

Key ideas, owner rule in practice (c07r): fullstack-crud and engineering-practice wrap their changes in a per-course `reinforce.mjs` (`withReinforce(module)`, applied after `withCore`). A lesson spec there takes `recap` (a `> **Retrieve from course N.**` paragraph inserted under the first `##` heading), `openers` (retrieve() items placed first), `wrap` (slug → [ideaId, tier] for warm-up items that become retrievals while keeping their core tier), `tiers`, `add` (items inserted before the core explain-back), `section` ({ before: '<heading>', md }) and `project` (markdown appended at the end). Note that `retrieve()` defaults to tier extra, so wrapping a warm-up item that was derived core needs an explicit `tier: 'core'`, or the warm-up loses its core set.

<!-- from opus55review/impl/c11-r2.json -->
### Notes from c11-r2

LLM features without network (api-integrations/llm-features, c11): model calls are always an injected function. Tests script replies with a fakeModel(replies) helper (records each request in .calls; a reply may be a string, an Error to throw, or a function of the request) and streams as arrays of SSE text chunks or async generators of parsed events. Never import an SDK or read an API key in exercises.

<!-- from opus55review/impl/c12-r2.json -->
### Notes from c12-r2

<!-- c12 sql-advanced -->
sql-advanced `_sql.mjs` (course-local): `queryEx` now runs learner SELECTs under `PRAGMA reverse_unordered_selects` (like sql-data's helper), requires a top-level ORDER BY whenever the reference result has more than one row (`hasTopLevelOrderBy`, string literals and parentheses ignored, so a window's ORDER BY does not count), and takes `extraRows` (a hidden second dataset; per-slug defaults in `EXTRA_ROWS`) for boundary values and ids a query could have copied from the shown table. `mutationEx` also takes `extraRows`. All its helpers now pass `tier`, `format` and other metadata through.

<!-- c12 api-design -->
### House API conventions (api-design 24, proposal for the D-12 conventions page)

api-design now states one table for the ambiguous cases and uses it everywhere: 400 for a request that cannot be read (bad JSON, a body that is not an object, an unknown query parameter, a bad cursor or sort field); 422 for a body that parses but breaks a schema rule; 409 for a state conflict (taken username, illegal transition, idempotency key in flight); 412 for a stale If-Match and 428 for a missing required one; 404 for missing-or-not-yours and for DELETE of a row already gone; 200 with the resource for a successful PATCH; 202 for accepted async work; 429 with Retry-After (rounded up) per API key. Page/limit parsing follows fullstack-crud (fall back to the default, clamp to the maximum). Error `details.fields` entries are `{ field, code }` where `field` is a path such as `items[2].qty`. The express-api crud-outcome-statuses idea says "invalid 400"; the lead may want one note there that the house uses 422 for rule violations.

<!-- c12 performance-caching -->
performance-caching uses a per-course plan helper, `content/src/25-performance-caching/reinforce.mjs` (`finish('<module>/<lesson>', exercises)`): it moves `retrieve()` items to the front of a lesson, marks the author-chosen core items, appends new items and the core explain-back, and throws on an unknown slug. New course-specific skill id: `frontend-performance` (LCP, INP, CLS, route splitting, lazy images, virtualization).

<!-- c12 data-access -->
Mutation tip (data-access, wave 15): a dropped ORDER BY survives tests because SQLite returns rows in scan order. In a test, run `db.exec('PRAGMA reverse_unordered_selects = ON')` and compare with the normal run (or with the expected order): any query without ORDER BY then comes back reversed. It does not change GROUP BY output, which SQLite already sorts.

<!-- from opus55review/impl/c13a.json -->
### Test-writing items in testing-quality (c13a)

- `suiteEx` in `content/src/19-testing-quality/_suite.mjs` now builds a real `node:test` exercise on top of `testEx`: the contract names the function (`Candidate signature: fn(...)`), candidates become `implementation` / `alsoCorrect` / `bugs`, and `showSource: false` keeps it black-box. Its `solution` must be a node:test file.
- React component test-writing: build with `testEx` and override `language: 'jsx'` (`{ ...testEx({...}), language: 'jsx' }`). The subject is plain JS (`createElement`), the learner writes JSX and imports `render`, `screen`, `cleanup`, `fireEvent` from `@testing-library/react`. Do **not** import `@testing-library/user-event` in a learner suite: loading it from node_modules takes about 10 s per grade on Windows. Set `perTestMs: 5000`.
- `mock.timers` works in learner suites (enable in beforeEach, reset in afterEach); avoid it in `outputEx` (its ExperimentalWarning goes to stderr and fails the build). `node:sqlite` works in testEx subjects.

<!-- from opus55review/impl/c13b.json -->
### Notes from c13b

Dates content (course 22): every Intl call passes a locale and an explicit timeZone, every item injects its instants, and date-only arithmetic uses Date.UTC/getUTC* as a plain calendar. Check a dates item by generating and validating with TZ set to America/New_York and to Asia/Tokyo (PowerShell: $env:TZ=...; Git Bash on Windows drops TZ before node sees it): the build JSON must hash the same.

<!-- from opus55review/impl/c15.json -->
### Design courses: core shape (c15, wave 15)

In system-design courses the lesson's design item replaces the second code item: one retrieval quiz, at most one engineering code item, one design item (an `estimateEx`, a `diagramEx` build or critique, a `reviewEx` diff review or the lesson's PR/incident `writtenEx`) and an explain-back, all `tier: 'core'` except the derived quiz. Courses 29 and 31 keep these picks in `<course>/design-core.mjs` (`ADDED`, `CORE`, `RETRIEVE`, `EXTRA_TESTS`, `EXPLAIN_BACKS`) applied by `applyDesignCore(course)` in the course spec.

**Critique diagrams:** give every box that is not a planted flaw `replicas: 2` (clients excepted) and say in the prompt which shared parts are intended, because a flag on a healthy part counts as a false alarm. A sync cycle has two arrows; plant the one that points back and hint at it.

**SQLite tests that kill mutants:** to prove a multi-statement write is one transaction, add a trigger that aborts the second statement (`CREATE TRIGGER t BEFORE INSERT ON outbox WHEN ... BEGIN SELECT RAISE(ABORT, 'down'); END;`) and assert the first write is gone. To prove an `ORDER BY` matters, add an index whose order differs from the rowid order (for example `CREATE INDEX ON projects(tenant_id, name)` with names in reverse id order); a plain table scan returns rowid order and hides the missing `ORDER BY`.

<!-- from opus55review/impl/c16a.json -->
### Case library lessons (course 62, c16a)

A case lesson follows one template, in this exercise order: `clarify-<case>` (a `stepsEx` built with `clarifySteps(intro, asks, wrap)` from `62-design-mock-loops/_mock.mjs`: each checkpoint asks which question to ask next, and the interviewer's scripted answer appears only in the next step), 1-2 `retrieve()` items of course 29/31 ideas, `est-<case>` (`estimateEx`), `diagram-<case>` (`diagramEx`), an API/data-model quiz, the deep-dive drills, `followups-<case>` (a `stepsEx` of three follow-ups in the course 61 structures, wrapped in `retrieve()` of a 61 idea), the mock written (`written-<case>-mock`, Mid/Senior bars) and a short core explain-back. The lesson text holds only the prompt, a two-sentence recap of retrieved ideas, the interviewer's answer about scale (`### Numbers`, raw inputs only) and `${workTheCase(id)}`. Hidden requirements, outlines, mid/senior tables and common mistakes live only in the mock written's explanation (C-05). `take(module, slug, { schema, note, ...overrides })` reuses a tested drill from an archived case course by slug (`schema: true` prints the tests' CREATE TABLE statements in the prompt).

<!-- from opus55review/impl/c19b.json -->
### Code-reading helpers (`content/src/_reading.mjs`, wave 15)

Everything that existed before is unchanged: `spotFix`, `hunt` without `decoys`, `fixEx`, `tracedOut`, `checkedQuiz`, `swapOnce`, `fence`, `src`, `has`, `t` and the viz re-exports keep their signatures and behaviour. New, all optional:

**Decoys (review D-02).** A hunt built from one base file used to give variants that differ from each other, and from the lesson's code map, only in the bug line, so a learner could find the bug by diffing. Pass harmless edits and every variant gets a different set of one or two of them, applied to the buggy and the fixed version alike (the fix diff still shows only the bug, and the driver still runs the exact code the learner reads, so every stated symptom stays a real run):

```js
const DECOYS = [
  { from: "const where = ['owner_id = ?', 'id > ?'];\n  const params = [ownerId, after];", to: "const params = [ownerId, after];\n  const where = ['owner_id = ?', 'id > ?'];" }, // reorder independent lines
  { rename: ['rows', 'fetched'] },                                                                  // rename a local (word boundaries)
  { from: 'return row ? { ...row } : null;', to: 'return row === undefined ? null : { ...row };' },  // reflow an expression
];
const hunts = await hunt(BASE, { prelude, decoys: DECOYS, mapDecoys: [] }, variants);
```

- `{ from, to }` must occur exactly once; `{ rename: [a, b] }` needs `a` present and `b` absent. A decoy that overlaps a variant's bug edit (or a rename whose count the bug changes) is skipped for that variant.
- Sets are taken in a fixed order (`[0]`, `[0,1]`, `[1]`, `[0,2]`, …); 3 decoys give 6 sets, 4 give 10. `variant.decoys: [i, j]` picks a set by hand. `opts.mapDecoys` names the set the lesson's code map uses (build that map with `decoyed(BASE, DECOYS, mapDecoys)`); no variant gets exactly that set. With no map decoys the map shows the base, which already differs from every variant by its decoys.
- Keep decoys line-count neutral when the file is also shown as an `annotateViz` map or `traceViz` (regions and probes are line numbers). Make them plausible: a decoy that looks like a candidate bug (a swapped column list with matching arguments) is better than an obviously cosmetic one.
- Helpers: `applyDecoy(source, decoy)`, `decoyed(base, decoys, indices?)`.
- The result array also carries non-enumerable `base`, `lang`, `decoys` and `sources[slug] = { code, fixed, from, to, driver, buggyOut, fixedOut, decoys }`.
- Check: a scratch metric (c19b `leaks.mjs`) counts spot items whose differing lines against a same-lesson sibling, or against code shown in the lesson body, are exactly the bug lines. 66–69 are at 0.

**`huntFix(hunts, slug, { exports, tests?, extraTests?, regression?, transform?, language?, ...codeEx })` (D-07).** A "now fix it" twin of one variant: the starter is the exact hunted code plus `export { ...exports }`, the solution its fixed version. For Node hunts the default test is `logTest` on the variant's own driver (the same real run that proved the symptom). `regression: true` adds every sibling variant's driver as a test, so the fix cannot break what the other hunts proved; use it only when drivers build fresh state (`createRepo(openDb())`, `createWorker(...)`), because the grader imports the module once per run. React (`jsx`/`tsx`) twins need `tests` written for real React with Testing Library; that also cross-checks the simulator. Default slug `fix-<slug without spot->`.

**`logTest(name, { uses, driver, expect })`.** A test that runs a driver against `mod` (destructuring `uses`) and compares everything it logs (formatted like console.log) with `expect`.

**`huntTest(hunts | null, { slug, subject, exports, bugs, prompt, solution, retrieves?, base?, lang?, ...testEx })`.** "Write the failing test" from a hunt: the subject is the hunt's base plus an export line, and `bugs` are `{ variant: '<slug>', name, hidden? }` (the variant's own edit) or `{ name, replace: [from, to], hidden? }`. For a `ts` base the subject and each buggy version are stripped to JavaScript (`stripTypes`, esbuild) and the TypeScript source is shown in the prompt. `retrieves` wraps the result in `retrieve()`; the read-* courses map every one to `testing-quality/test-writing/suites-judged-by-bugs-caught`, `testing-quality/assertions/assert-the-error` or `testing-quality/test-design/test-boundaries`. Pass `base` (and `lang`) instead of a hunt for a file that has none. Remember that a subject with module-level state is shared by all of the learner's tests in one run: say so in the prompt.

**`stripTypes(source, loader = 'ts')`** (async): TypeScript to JavaScript for test subjects.

<!-- from opus55review/impl/c16b.json -->
### Mock cases (content/mocks)

A case source is `content/mocks/src/<id>.mjs`. A Case Library case sets `source: { module, answerLesson, written }`; the build extracts the prompt and raw numbers from the lesson text and the hidden requirements (`#### Hidden requirements ...`), the mid/senior table (`#### Mid vs senior`) and the mistakes (`#### Common mistakes`) from the written mock's explanation, plus the model answer and rubric from that written. The `hidden` ids in the source must match the extracted bullets in order and count. A case without `source` authors `prompt`, `hidden[].text`, `numbers`, `modelAnswer`, `rubric`, `midSenior` and `mistakes` and names its study lesson in `lesson: { course, module, lesson }`; mid-level rounds add `level: 'mid'` and `minutes: 25`. `keyIdeas` lists every idea the case retrieves, each follow-up and delta carries an `idea`, and `rubricIdeas: { <rubric id>: <idea id> }` tags extracted rubric items; every id must exist in a live key-ideas file (or the seed of a course without one) and every `idea` must appear in `keyIdeas`. Contrast `mid` answers are passing but shallower, never wrong. Run `node content/mocks/build.mjs` (`--check`, `--check --only <id> --print`).

<!-- from opus55review/impl/c17a.json -->
### Senior delta as an exercise ("upgrade this answer")

Courses 55-57 keep a small `_w15.mjs` helper per course directory: `explain()` builds a core explain-back (2-3 rubric rows, a model answer of 200-350 characters, checked at build time) and `upgrade({ slug, ideaId, title, question, mid, solution })` builds an extra-tier written item whose prompt is a passing mid-level answer and whose rubric is the key idea's `senior` line (read from `content/key-ideas/<course>.json`, so they cannot drift) plus one shared row ("keeps what the mid answer got right, tied to this system"). Write the mid answer as a correct, passing answer that lacks only the senior delta (C-10), never as a wrong answer. Add the item id to the idea's `exercises`.

`shape(module, plan)` applies a per-lesson plan in `wave15.mjs` (`first` retrieval items, `recap` text, `cut`, `add`, `patch`, and `core`, the lesson's whole core set) so a lesson file's own items keep their ids while the core shape is set in one place.

<!-- from opus55review/impl/c17b.json -->
### Senior delta items (`upgradeEx`, wave 15)

`upgradeEx({ slug, title, ask, mid, model, senior, keep, hint, why })` in `content/src/58-production-architecture/senior.mjs` builds a written "upgrade this answer" item: the prompt quotes an interviewer question and a passing mid-level answer; the rubric is the key idea's `senior` line plus one bullet that keeps the mid content; `model` (200-600 characters) is the upgraded answer. Put one in the idea's owner lesson (extra tier, difficulty 2) and list it in the idea's `exercises`. Courses 58 and 59 have one per key idea.

### Critique items for the course 71 flaw tags

Each graph flaw tag maps to a key idea: `sync-third-party` → `critique-design/planted-flaws/sync-third-party-in-request`, `publish-before-persist` → `.../publish-before-persist`, `cache-no-invalidation` → `.../cache-without-invalidation`, `shared-db` and `sync-cycle` → `.../shared-db-and-sync-cycles`, `spof` → `critique-design/review-lens/review-checklist`. A critique item that plants one of these tags belongs in that idea's `exercises`, so a missed critique schedules the idea. For `shared-db`, both linked boxes must be of kind `service` (a `worker` writer is not counted by the validator's proof).

<!-- from opus55review/impl/c19a.json -->
### Notes from c19a

<!-- c19a crud craft -->
### House API conventions (CRUD craft track 63-65)

The track's single status page is the lesson `crud-updates/patch-semantics/house-conventions` (`content/src/63-crud-updates/conventions.mjs`). Cite it with `HOUSE_LINK` from `content/src/_crud.mjs`. Rule: 400 only for a request that cannot be read (not JSON, a body that is not an object, an unparseable query value or cursor); 422 `validation_failed` for field rules; 404 for missing or not yours; 403 `forbidden_fields`; 409 for a stale body version, a disallowed transition, blocked deletes and expired undo windows; 412 stale If-Match; 428 missing If-Match; 201 + Location; lists `{ items, nextCursor }`. A lesson or ticket that follows another rule says so in one line starting with `**House note:**`; the conventions lesson keeps the cross-course deviation table (remove a row when that course is fixed).

<!-- from opus55review/impl/c20.json -->
### AI-assisted development (course 73, c20)

The course teaches working **with** an assistant and never calls one: every "generated" snippet is hand-written to look like assistant output, every symptom a prompt states is proven by `hunt()`/`spotFix` checks at build time, and every API claim is confirmed by `compileQuiz` (the real compiler against the installed `@types/node` 22, `@types/react` 18 and `@types/express` 4) or by real Node output. Useful facts for authors, all checked at build time: `'a, b'.split(',', { trim: true })` returns `[]` (the object is read as a limit of 0), `structuredClone(x, { omit })` ignores `omit`, `new Date('2026-02-30')` rolls over to 2 March, TypeScript's excess-property check (TS2353) turns invented options into compile errors, and an async Express 4 handler compiles even though Express 4 does not forward its rejection. Hunt and testEx subjects from module 1 (`SERVICE`, `serviceHunts`) and module 5 (`AUTH`, `authHunts`) are exported from their files for reuse.
<!-- merge-impl:guide:end -->
