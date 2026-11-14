# v-grader (wave 15): grader validity, new code formats, mutation smoke test, item analytics

## What changed

### Grader: `server/grade-core.mjs`, `grade-runner.mjs`, `dom-setup.mjs`, `typecheck.mjs`, `typecheck-worker.mjs`

- **`forbid` (D R13, A-04).** A code exercise may declare `forbid: ['any', 'as', 'non-null', 'ts-ignore']`.
  - The worker scans the learner's TypeScript syntax tree for:
    - explicit `any`;
    - `as` and `<T>x` assertions (`as const` is allowed);
    - `x!` non-null assertions;
    - `@ts-ignore`, `@ts-expect-error` and `@ts-nocheck` comments.
  - The scan runs in `analyzeCode` (`typecheck-worker.mjs`), called through `analyzeSource`, so TypeScript stays off the Express thread.
  - The learner gets one result, "Code rules: …", which lists the offending lines and says what to do instead.
- **`structure`.** The rules are `maxFunctionLines`, `maxNesting`, `helpers`, `maxLiteralRepeats` and `allowLiterals`.
  - Each rule gets one result.
  - The rules are checked only after the tests and type checks pass.
- **`env: 'dom'` (B-04).** Tests run in the same jsdom set-up as React grading, with DOM Testing Library and no React.
  - Before every test the grader:
    - resets `document.body` to `html`;
    - removes listeners the learner's code added to `window`/`document`;
    - imports a fresh copy of the learner's module.
  - These are globals: `screen`, `within`, `waitFor`, `fireEvent`, `userEvent`, and every screen query bound to the body.
  - A `ts` file with `env: 'dom'` is type-checked with the DOM lib (new worker option `tsdom`).
  - `BUNDLE_FORMAT` is now 3, because the bundle gained `testingDom`. The grade-env bundle rebuilds once.
- **`suite` (test-writing).** The learner's file is a node:test suite.
  - Its `node:test` imports are rewritten to a shim (`SUITE_SHIM`).
  - `suite.run(source)`, the fifth test argument, imports the suite once per implementation.
  - `suite.expectPass` and `suite.expectFail` produce the per-bug rows.
- **`gradeBatch(codes, …)`.** It grades many versions of one exercise in one runner process, for mutation testing.
  - If the batch times out or crashes, the versions it did not finish are graded one at a time.
- **Isolation (HANDOFF item).**
  - The runner keeps a frozen copy of `node:assert/strict`, so patching the module does nothing.
  - It also keeps private references to `fs.writeFileSync`, `JSON.stringify` and `process.send`.
  - `results.json` must carry a nonce that the parent sends over IPC after setup, and learner code never sees it. A results file forged by learner code is rejected.
  - Grading speed is unchanged.
  - This stops casual tampering, not a determined attacker in the same process (no vm context: that would break module identity, React and express).

### Content helpers (new)

- `content/src/_ts.mjs`:
  - `withRules(ex, { forbid, structure })`: the `_lib.mjs` helpers drop unknown fields, so wrap their result with it.
  - `compileQuiz({ code, answer, line?, choices, … })`: type-checks the snippet at build time and throws if the claim is wrong. Its explanation ends with the real compiler output.
  - `compileSnippet()`.
  - It uses `checkSync` from `server/typecheck-worker.mjs` through `require(esm)`, loaded on first use.
- `content/src/_dom.mjs`: `domEx({ html, … })`.
- `content/src/_testing.mjs`:
  - `testEx({ subject, implementation, alsoCorrect?, bugs: [{ name, source | replace, hidden? }], files? })`;
  - `refactorEx({ starter, solution, tests, structure })`, which adds `refactor: true`;
  - `exportedNames()`.
  - `testEx` generalizes testing-quality's `suiteEx` (`verify(candidate)`). That helper is untouched; new items should use `testEx`.

Usage and one example each are in the `guide` field of `opus55review/impl/v-grader.json`.

### Validator: `tools/validate.mjs`, `tools/tells.mjs`

- New errors:
  - a bad `forbid`/`structure` declaration (`sourceRuleErrors`);
  - an unknown `env`;
  - `html` without `env: 'dom'`;
  - a bad `suite`, or a suite with no buggy implementation;
  - a `refactor` exercise without `structure`, or whose starter fails the tests.
- A reference solution that breaks its own `forbid` fails as "SOLUTION FAILS … Code rules".
- New warnings, each summarized per course:
  - a ts/tsx prompt that rules out casts, `any` or `!` but declares no `forbid`;
  - a "do not mutate / new array / input untouched" prompt whose tests never freeze or re-check the input (`NO_MUTATE_PROMPT`, `INPUT_GUARD`);
  - worked-example checkpoints with only 2 options (`twoOptionCheckpoints`).
- `--mutate` (with `--course`) runs the mutation smoke test and reports survivors that are not `maybeEquivalent` as warnings.
- `tells.mjs` exports `NO_MUTATE_PROMPT` and `twoOptionCheckpoints`.

### Mutation smoke test: `tools/mutate.mjs` (D R5)

- The 14 classes, picked round-robin up to 8 per exercise, in a deterministic order seeded by the exercise id:
  - constant-return (the first case's expected value)
  - mutate-input (only when the prompt promises no mutation)
  - sql-no-order
  - sql-compare-flip
  - sql-drop-condition (the second WHERE condition)
  - no-transaction
  - sql-order-direction
  - guard-order (adjacent guard clauses swapped)
  - compare-flip
  - off-by-one (0/1 in conditions and slices, LIMIT/OFFSET)
  - no-await
  - early-return-first
  - early-return-empty
  - equality-flip
- The reference solution is graded first in the same batch. An exercise whose reference fails goes under `referenceFails`.
- Output:
  - `opus55review/impl/mutants/<course>.json`, with `survivors[id] = [{ class, description, line, diff, maybeEquivalent, equivalentHint }]`;
  - `SUMMARY.md`.
- **D's graded offenders are all caught:**

  | Exercise | Survivor class |
  |---|---|
  | is-undefined | constant-return |
  | add-item-immutable | mutate-input |
  | where-age-over | sql-compare-flip and sql-no-order |
  | never-ordered-products | sql-no-order |
  | release-item | no-transaction |
  | filter-lte | mutate-input (splice) |
  | classify-bulk | guard-order |

- The full run over every course was started in the background (`--all --resume --concurrency 3`). Its log is in my scratch folder. Each course JSON is written as that course finishes, and SUMMARY.md is rewritten after each course. **The run is complete** for all 69 courses: 5,787 exercises, 23,715 mutants and **3,095 survivors (13%)** in 1,808 exercises. 0 reference solutions failed their own tests. If the run stops early, finish it with `node tools/mutate.mjs --all --resume --concurrency 3`.

### Item analytics (D R17)

- `server/analytics.ts`:
  - `itemStats({ courseId? })` returns, per exercise: attempts, occasions, first-try passes and rate, first-ever pass, hints, reveal, median attempts to pass, unresolved occasions and skill-check attempts.
  - It reads only through the exported `db` handle.
  - It also has `flaggedItems()` and `registerItemStats(app)`.
- `GET /api/item-stats[?course=]`: one import and one line in `server/index.ts`.
- `tools/item-report.mjs`: `npx tsx tools/item-report.mjs [--min 10 --high 0.95 --low 0.15 --course x --json]`, or `node tools/item-report.mjs --url http://127.0.0.1:8020`.
- **One-learner method:** an *occasion* (the first contact with an item on one UTC day) stands in for a learner. The first-try rate is the share of occasions whose first submission passed without help. Skill-check probes are left out. The method text is returned with every report.
- "Time on item" is not computed: the db has no item-open timestamp.

## Not done, and why

- **Content fixes are left to the content agents.** These are the survivors, the 7 read-ts `compiler-errors` items that warn "forbids casts … no forbid", and the "do not mutate" warnings. Add `withRules(..., { forbid })` and frozen-input tests.
- **No client changes (not my files).** `domEx` and `testEx` exercises go through the normal `/api/grade`. The client's local **Run** button executes the learner file only:
  - for testEx, it imports `./subject.js`, which does not exist client-side, so Run shows an import error;
  - for domEx, it has no fixture.
  
  Submit works for both. The lead may want Run to hide or explain this for `ex.suite` / `ex.env === 'dom'`.
- `shared/types.ts` has no new optional fields. `CodeExercise` does not declare `forbid`, `structure`, `env`, `html`, `suite` or `refactor`, so typed code reads them as `any` through the mjs grader. Say if a typed field is wanted.
- **Full vm-context isolation**: rejected, see above.
- **Mutating test-writing exercises** (`suiteEx`/`testEx`): skipped by design.

## Contracts

- Exercise fields: `forbid`, `structure`, `env: 'dom'` + `html`, `suite: { subject, files?, perTestMs? }` and `refactor: true`.
  - All of them are visible to the client through `toPublic`; none is an answer key, because buggy sources live inside `tests`.
  - Build them with `withRules`, `domEx`, `testEx` and `refactorEx`.
- Test-body arguments are now `(mod, assert, rtl, http, suite)`.
- The format of `results.json` changed to `{ nonce, results }` (or `{ nonce, batch }`). Only grade-core reads it.
- `opus55review/impl/mutants/<courseId>.json` has the shape above. Rerun one item with `node tools/mutate.mjs --course <id> --only <exercise id>`.

## Verification

- `npm run typecheck` is clean.
- `npx vitest run tests/grade-core.test.mjs`: 29/29 pass after the grader changes.
- `npx vitest run tests/validity.test.mjs` covers forbid, structure, refactorEx, domEx, testEx, compileQuiz, mutant generation, selection and batching, isolation and analytics. On the first run 18 of 20 passed. Two expectations in my tests were fixed:
  - a literal-repeat message;
  - a timeout under load.

  The rerun of those two groups passes: 20/20 overall.
- `validate --course crud-relations --concurrency 2` grades every code exercise: "All content valid. ✓".
- `validate --skip-run` was run on arrays-objects, ts-basics, read-ts, fullstack-crud and ts-apps: "All content valid. ✓", with the new warnings.
- A scratch smoke script checked:
  - forged results;
  - patched assert;
  - forbid;
  - structure;
  - the DOM listener reset;
  - node:test suites, top-level-assert suites and weak suites.
