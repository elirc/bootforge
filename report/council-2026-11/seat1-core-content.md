# Seat 1: Core path content, courses 1–16

Scope: 16 courses, 266 lessons, **4,727 exercises** (2,090 code, 640 quiz, 1,684 Practice Lab items, 309 systems-view items). I read every teaching lesson's explanation (168 lessons outside the labs) and deep-read a stratified sample of 160 exercises (10 per course, all formats). I also ran four scans through the real `gradeCode`: 1,274 operator mutants against code solutions, 166 SQL mutants, ~15 hand-written wrong solutions, and quiz option-length statistics. Scripts and outputs are in `scratchpad\seat1\`. Nothing in the repo was modified.

## 1. Verdict

The prose is better than mass generation usually gives: explanations are accurate, short and practical, and the "common mistakes" sections are the best part of the spine. The weak point is **what the grader checks**. The backend and React halves never touch the real tools. Not one exercise in 1–16 calls `express()`, `node:fs`, `node:http` or a real stream, renders a real React component, or uses `useContext`, `useRef`, `ReactNode` or `ChangeEvent<HTMLInputElement>`. The 410 TypeScript code exercises are never type-checked, so plain JavaScript passes them. Roughly a third of the tests miss the exact bug the lesson warns about: missing ORDER BY, LEFT JOIN zero rows, boundaries, input mutation. On top of that sit mechanical padding (Practice Labs are 36% of the spine, with an identical template in every course), answer tells in quizzes, and one real security error in the capstone. Fix the grading before writing more content.

## 2. What works

- **Lesson explanations are correct and focused on CRUD work.** I read 168 of them and found no real mistakes in the core mechanics (truthiness, `??`, sort comparators, shallow spread, promise combinators, NULL semantics, ON vs WHERE in LEFT JOIN). Each one has a worked example and a common-mistakes list.
- **The output exercises can't be wrong.** Expected output is captured from real execution. I also re-ran every quiz whose code ends in `console.log`, and all matched.
- **The SQL runs on real `node:sqlite`.** DDL exercises check that constraints actually fire. The transfer exercise checks that the transaction was closed.
- **Engineering-practice (course 16) is the strongest course in the spine.** Its "write the test" drills run each learner suite against correct and mutant implementations. Its written reviews have concrete rubrics.
- **Parsons problems are clean.** I scanned all 240 for adjacent independent lines that could be swapped. Only one was flagged, and in that one the order matters for meaning.
- **Spot-the-bug prompts describe a symptom.** The sampled `bugLines` were correct.

## 3. Findings, ranked by impact

### F1. The backend and React spine is a simulation and never meets the real APIs. RESTRUCTURE. Impact H. Effort L.
- **Evidence (lessons plus exercises, courses 1–16):**
  - `express()`, `app.get`, `express.json`, `Router`, 4-arg error middleware: 0.
  - `node:fs`, `node:http`, `node:stream`: 0 in node-core's 144 code exercises. The "Streams" lesson works on arrays of strings.
  - `useContext`, `useRef`, React Router, `createRoot`: 0 lessons.
  - `ReactNode`, `ChangeEvent<…>`, `ComponentProps`, `FormEvent`: 0 in react-ts.
  - Across the whole 73-course catalog, `useContext` appears only in interview-concepts, `react-router` and `ReactNode` appear nowhere, and `express()` appears only in node-tooling.
- **Express exercises are all synchronous.** Only 1 of express-api's 125 code exercises is async. Real handlers await a database.
- **Two lesson claims are wrong:**
  - `express-api/handlers/handler-basics` says the simulation "is faithful enough that everything you write here is real Express muscle memory". But the lesson's own `runChain` model ("if `next` wasn't called, the middleware responded") breaks on any async middleware. I ran it: an `async (req,res,next)=>{await …; next()}` never reaches the handler under `runChain`, while real Express 4.22.3 (installed) returns 200.
  - `node-core/node-patterns/streams-concepts` says "the grading sandbox has no filesystem". That is false: a `gradeCode` probe using `writeFileSync` and `Readable.from` passed.
- **Recommendation:**
  - Grade against the real libraries that are already in `node_modules`: express 4.22.3, react and react-dom 18.3.1, typescript.
    - React: render with `react-dom/server` `renderToStaticMarkup` (pure and deterministic).
    - Express: drive the app in-process with a mocked `IncomingMessage`/`ServerResponse`, or a small inject helper, so no network is needed.
    - Node: use real `fs/promises` in the temp dir and `Readable.from` and `pipeline` for streams.
  - Keep the plain-object models as a first lesson ("what JSX compiles to"), then switch to the real thing.
  - Add a real-API lesson to express-api (async handlers, `express.json()`, error middleware, Express 4 vs 5 rejection handling), to react-state (`useRef`, `useContext`), to react-ts (`ReactNode`, event types, `ComponentProps<'button'>`) and to node-core (fs, real streams, `node:http`).
  - The grader must resolve `react` and `express` from the temp dir, through `NODE_PATH` or absolute imports. That is the one engine change this needs.

### F2. TypeScript is never type-checked, so 410 "TypeScript" code exercises accept untyped or wrongly typed code. FIX. Impact H. Effort M.
- **Evidence:** `gradeCode` only runs `esbuild.transform`. None of the 410 TS tests contain any type-level assertion. Verified passes:
  - `ts-apps/generics/generic-functions/pluck` with `items: any, key: any`.
  - `ts-basics/.../ts-pair-distance` as plain JS.
  - `ts-basics/.../ts-apply-discount` with deliberately wrong types (`priceCents: string, percent: boolean`).
- The generics, narrowing and utility-type lessons teach things the grader cannot observe. A learner can finish ts-basics, ts-apps and react-ts without ever seeing a compiler error.
- **Recommendation:** when `language==='ts'`, run `typescript`'s `createProgram` with `strict` over the solution plus an optional per-exercise `typeTests` file of `// @ts-expect-error` lines, for example `pluck(items, 'nope')` must error. Start with the ~120 generics, narrowing and discriminated-union exercises. This is not in the backlog.

### F3. Tests miss the bug the lesson teaches against. FIX. Impact H. Effort M, mostly through shared helpers.
- **Operator mutants:** 446 of 1,274 survived, in 310 exercises. Many are equivalent (for example `(x ?? 0) + 1` behaves the same as `||`), but these are real gaps:
  - `copy-sort→in-place` survives in **14 of 24** "return a new array" solutions: `arrays-objects/arrays/reduce-and-sort/sort-asc`, `sort-desc`, `sort-by-key`, `sort-strings`, `ts-apps/generics/generic-constraints/sort-by`, `react-ts/.../move-sort-keys` and others. The tests never check that the input was left unchanged.
  - **Rounding:** 45 of 92 `Math.round`/`floor`/`ceil` swaps survive, including pagination `totalPages` in 8 exercises.
  - **Boundaries:** about 95 survivors where the prompt names a limit: maxLength 50/100, age 13–120, priority 1–5, `exp <= now`, password length 8, perPage 1.
- **Hand-written wrong solutions that pass:**
  - `http-rest/rest-and-urls/request-validation/validate-new-user` with the maxLength branch deleted entirely (no test sends a long name).
  - `fullstack-crud/data-layer/transactions-and-consistency/transfer-tx` refusing a transfer of exactly the balance.
  - `http-rest/http/status-codes/is-server-error` excluding 599.
- **SQL:** 100 of 166 mutants survived.
  - **Dropping `ORDER BY` passes in ~60 query exercises.** The seeds are inserted in id order and SQLite returns rows in that order, so the lesson's own "forgetting ORDER BY" warning is never enforced. Example: `select-basics/limit-offset-page`, pagination with no ORDER BY.
  - Dropping `NOT NULL` passes in 25 DDL exercises whose prompt specifies it, for example `schema-design/unique-email`.
  - `INNER JOIN` + `COUNT(*)` passes `joins/comments-written-per-user` ("0 included") and `fullstack-crud/.../sql-open-per-user` ("include users with zero"). In both, the seed contains no zero-count user.
- **Thin tests generally:** 707 of 2,090 code exercises have at most 2 tests.
- **Recommendation:**
  - Insert SQL seeds in shuffled id order, or add a second test that re-seeds in reverse. This is one helper change and fixes about 60 exercises.
  - Add a zero-child parent to every join seed.
  - Add an insert-NULL test for every NOT NULL in a prompt.
  - Wrap every "do not mutate" prompt in courses 2, 3, 6, 7, 12–14 with `pureFnEx` (deep-freeze).
  - Add exact-boundary cases wherever a prompt names a limit.
  - Re-run my `mutate.mjs` as a validator report (`--report-mutants`).
- The wave-14 rule "tests must reject the bug" was applied only to new courses. It needs a retrofit on 1–16.

### F4. The capstone teaches a fast hash for passwords. FIX. Impact H. Effort S.
- **Evidence:**
  - The `fullstack-crud/api-patterns/auth-tokens` lesson lists, under "Two rules you keep forever", "store salted hashes. `sha256(salt + ':' + password)`".
  - `hash-password` and `verify-password` drill exactly that, with `===` comparison.
  - `practice-lab/parsons/parsons-verify-password` and `spot-the-bug/spot-verify-new-salt` repeat it.
- This contradicts node-core's own warning (`node-core/node-patterns/crypto-and-ids`: "Using sha256 for passwords… attackers love fast"). It is corrected only 5 courses later, in auth-flows. Details in §4.

### F5. Quiz answer tells: the correct option carries the justification. FIX. Impact M-H. Effort M.
- **Evidence:**
  - Over the 640 core quizzes, the correct option is strictly the longest in **77%**.
  - Median length of the correct option relative to the longest distractor: express-api 3.18×, react-ts 2.80×, node-core 2.39×, react-fundamentals 2.32×.
  - New tell: **48% of correct options contain a "— …", "because" or ";" justification clause, against 15% of distractors.** Examples:
    - `functions-deep/.../quiz-foreach-return`: "*`undefined` — forEach discards callback results; use map…"
    - `sql-data/.../quiz-returning`
    - `react-fundamentals/.../quiz-purity`
- **Recommendation:** this is the deferred backlog item #1, and I endorse it. Start with the clause rule: move every "— reason" tail from the correct option into `explanation`. That can be done largely by script, and it removes most of the length gap without rewriting distractors. Then apply the 30% cap.

### F6. Padding: near-identical drills, one-liners labelled d2, one-test exercises. MERGE / CUT / relabel. Impact M. Effort S-M.
- **Evidence:** a structural-similarity scan found 124 code exercises with a near-twin in the same lesson. Clusters:
  - `express-api/handlers/handler-basics`: `handler-health`, `-version`, `-teapot`, `-not-found`, `-ping`, `-unauthorized`, `-rate-limited` are seven one-line `res.status(N).json({...})` exercises with **one test each**.
  - `http-rest/http/status-codes`: `is-success`, `is-client-error`, `is-server-error` are identical.
  - `sql-data/.../schema-design`: `unique-email`, `default-zero`, `default-status`.
  - `sql-data/queries/filtering-and-functions`: `like-prefix`, `like-suffix`, `like-contains`, `not-like`.
  - `react-state/.../fetch-lifecycle`: six one-action reducer drills (`fetch-request`, `-success`, `-failure`, `-reset`, `-unknown`, `-retry`).
  - `react-fundamentals`: about 40 "write this object literal" drills (`make-link`, `make-image`, `container`, `section-heading`, `panel-slots`, …), mostly 1–2 tests.
- **Difficulty labels:** 497 code exercises labelled d2 or above have a one-statement body, for example `functions-deep/.../apply-fn` (`return fn(x)`) and `node-core/.../dir-of` (`return posix.dirname(p)`). Labels and XP overstate difficulty.
- **Recommendation:**
  - Merge each cluster into one table-driven exercise.
  - Relabel one-liners to d1.
  - Progress is keyed by id, so retire the extras behind a hidden flag and keep their ids rather than deleting them.

### F7. The same material is taught several times across courses. RESTRUCTURE. Impact M. Effort M.
- **Closures get three full lessons:**
  - `js-fundamentals/functions/scope-basics`
  - `functions-deep/higher-order/closures`
  - `errors-modules/modules-and-data/closures-for-encapsulation`
  - plus the async-js and express-api warmups.
  - `output-two-counters` is byte-identical in three courses (similarity 1.00). `once`/`make-once` and the `var`/`let` loop exercises also repeat.
- **Other repeats:**
  - Promisification and microtask order: `async-js/foundations/*` and again `node-core/node-patterns/async-node`.
  - The return-without-await spot-the-bug is in both the errors-modules and node-core labs.
  - errors-modules' module "Modules, Closures, Dates & Regex" is a grab-bag that overlaps dates-formatting (22) and regex-text (17).
- **Recommendation:**
  - Replace `closures-for-encapsulation` with **ESM ↔ CommonJS interop**. Today `require`, `module.exports`, `package.json "type"` and `import.meta` have 0 lessons, yet every legacy codebase and error message uses them.
  - Replace node-core `async-node` with real `fs/promises` and streams.
  - Shrink dates and regex to a single bridge lesson.

### F8. Practice Labs are oversized and identical, and teaching lessons use only three formats. RESTRUCTURE. Impact M. Effort M-L.
- **Evidence:**
  - Labs hold 1,684 of 4,727 core exercises (36%).
  - All 16 have the same counts: 25 flashcard / 15 Parsons / 20 fill / 20 spot / 12 match / 12 steps.
  - The 3,043 teaching-lesson exercises are code, quiz or output except **about 1 per course**.
- **Recommendation:** endorse backlog item #2 (interleaving), and rank it as #2 after the test retrofits (F3 and F2), ahead of the tells. Move about 40% of each lab into the lessons it reviews (the export/import exists, so the id migration map is unblocked). Cut flashcards from 25 to about 12 per course, since they are neutral in the scheduler.

### F9. Systems-view lessons are the longest lessons in beginner courses. CUT / RESTRUCTURE. Impact M. Effort S.
- **Evidence:**
  - 309 exercises cover load balancers, burn rates, replica reads and hedged requests across courses 1–16.
  - Systems-view lessons run 470–713 words, against a median of about 240 for the core teaching lessons. JS Fundamentals spends more words on feature-flag rollouts than on loops.
- **Recommendation:** keep one systems-view lesson per course, but trim to about 8 exercises each (saves about 180). Move the ops-heavy ones (burn rate, least-connections, error budgets) to the system-design track.

### F10. Lesson length does not follow topic weight. FIX. Impact M. Effort M.
- **Evidence:** teaching lessons cluster at 200–300 words whatever the topic. "The Event Loop" is 222 words, "Effects" 290, "INNER and LEFT JOIN" 272, "Annotating Primitives" 231. Each is followed by about 20 drills.
- **Recommendation:** double the hard lessons: event loop, effects and deps, joins, `this`, generics constraints, the middleware chain. Add a second worked example that shows the failure case. Fund this from the F6 and F9 cuts.

### F11. Hints. FIX. Impact L. Effort M.
1,305 d2+ code exercises in 1–16 have fewer than 2 hints. This is part of backlog item "second progressive hint" and I endorse it, but at low priority. A correct test matters more than a second hint.

## 4. Confirmed factual errors

1. **Security: SHA-256 taught as password storage.**
   - **Where:** the lesson `fullstack-crud/api-patterns/auth-tokens` ("Never store passwords; store salted hashes. `sha256(salt + ':' + password)`") and the exercises `fullstack-crud/api-patterns/auth-tokens/hash-password` and `/verify-password`, plus `practice-lab/parsons/parsons-verify-password` and `practice-lab/spot-the-bug/spot-verify-new-salt`.
   - **What is wrong:** a fast general-purpose hash plus `===` comparison is not acceptable password storage.
   - **Correct:** use a slow, salted KDF. `crypto.scryptSync(password, salt, 64)` is built in and deterministic for a fixed salt, so it is still testable. Compare with `crypto.timingSafeEqual`.
2. **React: "the key is just a prop".**
   - **Where:** the lesson `react-fundamentals/lists-and-state-concepts/rendering-lists` ("**the key is just a prop**", modelled as `props: { key: u.id }`), and exercises such as `.../rendering-lists/render-users`.
   - **Verified** with installed React 18.3.1: `createElement('li',{key:'a',id:1},'x')` gives `element.key === 'a'` and `props = {id:1, children:'x'}`.
   - **Correct:** `key` is a reserved attribute that React consumes. It is not passed to the component.
   - **Related:** the course convention that `children` is always an array is not React's behaviour either. A single child is not an array (verified). The lesson should say that this is the model's convention only.
3. **"The grading sandbox has no filesystem."**
   - **Where:** `node-core/node-patterns/streams-concepts`.
   - **Verified:** a `gradeCode` run with `writeFileSync`/`readFileSync` and `Readable.from` passed.
   - **Correct:** this was an authoring choice, not a sandbox limit.
4. **The `runChain` mental model.**
   - **Where:** `express-api/middleware-and-routing/middleware-chain` ("If the flag never flipped, the middleware must have responded"), as the lesson's model of Express.
   - **Verified:** with async middleware the handler never runs under `runChain`, while real Express 4.22.3 returns 200.
   - **Correct:** `next` may be called asynchronously. "Did not call `next` synchronously" does not mean "responded".
5. **Two misleading statements (stated, not executable):**
   - **`js-fundamentals/values/variables/quiz-const-reassign`:** "never silently ignored in modules (which run in strict mode)" implies sloppy mode differs. Verified: a sloppy-mode script also throws `TypeError: Assignment to constant variable`.
   - **`js-fundamentals/functions/systems-view`:** calls deterministic user bucketing "consistent hashing". It is just stable hashing. Consistent hashing is about minimising remapping when the node count changes.
   - **`functions-deep/higher-order/function-factories`:** "React's `useCallback` … [is a] factory under the hood". `useCallback` memoises a function's identity across renders. It does not partially apply anything.

## 5. Content to remove or consolidate (about 600 exercises)

- **express-api `handler-basics`:** merge the 7 one-test `handler-*` exercises into 1 table-driven exercise. −6.
- **http-rest `status-codes`:** merge `is-success`, `is-client-error`, `is-server-error` into `status-class`. −2. Also merge duplicates with `express-api/handlers/warmup-bridge/status-class`.
- **sql-data:** merge the 4 LIKE drills into 1, the 3 schema drills into 1, and the select-basics drills that differ only in WHERE literal (`where-country`, `where-age-over`, `where-not-equal`, …) into 2 or 3. About −15.
- **react-fundamentals:** cut the ~40 element-builder and wrapper drills in `elements-and-jsx`, `components-and-props` and `composition-and-children` to about 12. About −28.
- **react-state `fetch-lifecycle`:** merge the six single-action reducer drills into one reducer exercise. −5.
- **Closures:** retire `errors-modules/modules-and-data/closures-for-encapsulation` (21 exercises) and turn the lesson into ESM/CJS interop. Retire the triplicate `output-two-counters` and the `once` and `var`/`let` duplicates. About −25.
- **node-core `async-node`:** repurpose its 19 exercises (duplicate of async-js) to real `fs/promises` and streams.
- **Systems-view:** trim from about 20 to about 8 per course. About −180.
- **Practice Labs:** cut flashcards from 25 to 12 per course (−208) and move about 40% of the remaining lab items into lessons (about 590 moved, net 0).
- **Difficulty:** relabel the ~497 one-statement d2 code exercises to d1.
- **Mechanism:** retire through a hidden or retired flag so saved progress keys survive.

## 6. Content to add (where it slots in)

1. **Real Express**, in express-api, a new module after `error-responses`: `express()`, `express.json()`, `Router`, 4-arg error middleware, async handlers and the Express 4 vs 5 rejection difference, plus a CORS basics lesson (preflight, `Access-Control-Allow-Origin`). CORS has 0 lessons in 1–16.
2. **Browser `fetch` client**, in fullstack-crud, next to `optimistic-ui-sync`: `response.ok` (fetch does not reject on 404; 0 lessons today), JSON error envelopes, `AbortController`/`AbortSignal.timeout` for cancellation (0 lessons, although async-js says "race never cancels"), and retry with abort.
3. **ESM/CommonJS interop and packages**, in errors-modules, replacing closures-for-encapsulation: `require` vs `import`, `"type": "module"`, `import.meta.dirname`, default-export interop, `package.json` scripts and dependency ranges.
4. **Node real I/O**, in node-core: `fs/promises` (read, write, mkdir in the temp dir), `Readable.from`/`pipeline`/`Transform`, a minimal `node:http` server shape, `util.parseArgs`, `--env-file`.
5. **React hooks the spine omits**, in react-state, a new module: `useRef` (DOM refs, mutable boxes), `useContext` (theme or auth provider), custom hooks, and effect-cleanup race guards (`let ignore = true`) as the idiomatic version of the request-id guard. Rendered for real per F1.
6. **React + TS vocabulary**, in react-ts: `ReactNode`, `PropsWithChildren`, `ChangeEvent<HTMLInputElement>`, `FormEvent`, `ComponentProps<'button'>`, `useState<T | null>`.
7. **SQL for CRUD**, in sql-data, a new lesson after `joins`: `CREATE INDEX` and `EXPLAIN QUERY PLAN` (no lesson today), `ON CONFLICT … DO UPDATE` upserts, `created_at`/`updated_at` columns, soft delete (`deleted_at`, 0 coverage) and N+1 (0 lessons in 1–16).
8. **Modern immutable array methods**, in arrays-objects `immutability-patterns`: `toSorted`, `toSpliced`, `with`, `structuredClone` (instead of JSON round-trip deep clone) and `Object.groupBy`. They currently appear only in passing.
9. **Type-level tests**, in ts-apps and react-ts. Depends on F2: `@ts-expect-error` assertions that make generics and narrowing observable.

**Backlog positions (HANDOFF wave 14):**
- Endorse #1 (longest-option rewrite), with the justification-clause refinement from F5.
- Endorse #2 (interleaving), re-ranked to directly after F3 and F2.
- Endorse the second-hint item at low priority.
- The new top items (F1 to F4) are not in the backlog.
