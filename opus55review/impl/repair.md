# repair (wave 15): re-gating the courses the stopped content agents left behind

Status: DONE. Every course with changed sources (vs `refs/backups/wave15-phase0`) generates and prints
**"All content valid. ✓"**. Nothing was reverted: every interrupted group's half-done work turned out to be
either complete enough to keep or small enough to finish. The four projects validate and
`tests/projects.test.mjs` passes (see the end).

## What I found and did

The diff against the snapshot (`git diff --ignore-cr-at-eol refs/backups/wave15-phase0 -- content/src` plus the
untracked files) changes the content of 20 courses (1–6, 8–16, 34, 35, 37, 38, 42). Courses 20, 29, 52, 57, 61, 68
and 69 differ **only in line endings**
(the working copy is LF where the snapshot blob is CRLF-normalised); their content is unchanged since phase 0. I
regenerated and validated them anyway, because the batch-1 helper changes in `_lib.mjs` / `_viz.mjs` (f-formats,
v-grader) change every build. I also gated **sql-advanced** (not on the list): c05 changed `11-sql-data/_sql.mjs`
(queries now run under `PRAGMA reverse_unordered_selects`, plus `extraRows`), and sql-advanced imports that helper,
so its build was stale against its source.

First, I import-checked every spec in its own process (`scratchpad/repair/importcheck.mjs`). Two failed to load:

| course | problem | fix (finished, not reverted) |
|---|---|---|
| ts-basics | two new `compileQuiz` items claimed the wrong compiler error: `compile-satisfies-typo` (claimed TS1360 on line 6; tsc reports TS2561 "Object literal may only specify known properties… did you mean 'review'?" on line 4) and `compile-intersection-missing` (claimed TS2741; tsc reports TS2322 with the missing `level`) | corrected `answer`/`line`, the correct choice's code and text, and the explanation; distractors kept their lengths |
| http-rest | c04 replaced the ten `pick-*` status quizzes, `status-text`, `is-server-error` and `pick-status` in `http.mjs` with two `matchEx` scenario sets and `status-for-create` (A-14), but the course spec's TAGS still named the deleted slugs; c04's new `client-and-browser.mjs` (A-07: fetch client, cookies/CORS/CSRF, two complete lessons) was written but never imported | TAGS updated (the new items carry their own skills); `fetchLesson` and `browserRulesLesson` wired into `rest-and-urls` before `systems-view` |

Then generate + validate per course. One real error came out of that:

- http-rest `fetch-client/fetch-with-timeout`: **SOLUTION FAILS** ("unsettled top-level await"). `AbortSignal.timeout`
  uses an unref'd timer, so the grader process emptied its event loop while the hang test waited. The test now races
  the call against a ref'd 2 s guard timer (which also fails a version that never times out instead of crashing the
  runner) and clears it in `finally`.

Small finish (tells): functions-deep's worked-example checkpoints were OVER (12/24 correct-longest, limit 45%). Two
distractors lengthened with real content (`worked-my-map#1`, `worked-once#1`): now 42%, within limits.

All other courses were coherent: every spec loads, every new file is imported by its course, and every other
validator run was clean on the first pass. Courses 1, 2, 4, 5, 8, 10–16, 34, 35, 37, 38 and
42 needed no source change (4–5 and 15–16 were verify-only). I read the diffs of the groups the handoff flagged as "mid-edit" (c01 arrays-objects
quizzes/explain-backs, c04 http-rest variants, c05 express-api, c06 react specs, c08 merge, c09 forms-ux, c10
render-performance, c11 api-integrations) and found no half-written lesson: the agents stopped between finished
units of work.

## Per-course table

Tells: `q` = quiz correct-longest / among-two-longest (limits 35% / 65%), `cp` = worked-example checkpoint
correct-longest (limit 45%), `2-opt` = checkpoints with only two options. Survivors: before = the mutants JSON
present before my run (batch-1 baseline; for c02/c07 courses it is already their after-fix run) → now, from
`node tools/mutate.mjs --course <id> --concurrency 2` (`opus55review/impl/mutants/<id>.json`). Explain-back counts
include the warm-up bridge lesson, which never gets one, so "12/13" means every real core lesson has one.

| course | group | state | finished by repair | reverted | tells | survivors (before → now/mutants) |
|---|---|---|---|---|---|---|
| js-fundamentals | c01 | valid | – | – | q 24%/48% · cp 29% | 49 → 19/396 (13 ex, 6 maybe-eq) |
| arrays-objects | c01 | valid | – | – | q 10%/40% · cp 25% | 61 → 28/552 (23 ex, 1 maybe-eq) |
| functions-deep | c01 | valid | 2 checkpoint distractors (tells) | – | q 18%/50% · cp 42% | 15 → 15/260 (11 ex, 1 maybe-eq) |
| async-js | c02 (done) | valid | – (verify only) | – | q 18%/54% · cp 25% | 12 → 12/229 (10 ex, 1 maybe-eq) |
| errors-modules | c02 (done) | valid | – (verify only) | – | q 19%/45% · cp 30% | 5 → 5/271 (5 ex) |
| ts-basics | c03 | valid | 2 `compileQuiz` claims corrected | – | q 10%/23% · cp 67% · 24 two-opt · **OVER** | 19 → 15/330 (12 ex) |
| ts-apps | c03 | valid (unchanged) | – | – | q 76%/91% · cp 89% · 23 two-opt · **OVER** | 31 → 31/528 (25 ex) |
| node-core | c04 | valid | – | – | q 21%/57% · cp 29% | 19 → 4/468 (4 ex, 1 maybe-eq) |
| http-rest | c04 | valid | TAGS for the status-code rework; client-and-browser lessons wired in; `fetch-with-timeout` test fixed | – | q 50%/78% · cp 24% · 5 two-opt · **OVER** | 39 → 36/462 (25 ex, 1 maybe-eq) |
| express-api | c05 | valid | – (regenerated; c05 stopped before that) | – | q 0%/52% · cp 0% | 76 → 24/485 (16 ex, 6 maybe-eq) |
| sql-data | c05 | valid | – | – | q 78%/100% · cp 62% · 24 two-opt · **OVER** | 73 → 42/270 (34 ex, 22 maybe-eq) |
| react-fundamentals | c06 | valid | – | – | q 24%/43% · cp 29% | 42 → 5/333 (4 ex, 3 maybe-eq) |
| react-state | c06 | valid | – | – | q 26%/46% · cp 27% | 29 → 7/382 (7 ex) |
| react-ts | c06 | valid | – | – | q 13%/45% · cp 25% | 43 → 21/353 (13 ex, 3 maybe-eq) |
| fullstack-crud | c07 (done) | valid | – (verify only) | – | q 3%/41% · cp 0% | 18 → 18/680 (15 ex, 3 maybe-eq) |
| engineering-practice | c07 (done) | valid | – (verify only) | – | q 13%/13% · cp 3% | 24 → 11/149 (7 ex, 2 maybe-eq) |
| security-auth | c08 | valid (line endings only) | – | – | q 14%/43% · cp 78% · 32 two-opt · **OVER** | 28 → 28/303 (19 ex) |
| auth-flows | c08 | valid | – | – | q 17%/50% · cp 24% | 57 → 36/564 (24 ex) |
| dom-browser | c09 | valid | – | – | q 23%/46% · cp 20% | 14 → 14/375 (11 ex) |
| forms-ux | c09 | valid | – | – | q 23%/54% · cp 27% | 51 → 18/465 (10 ex) |
| react-patterns | c10 | valid | – | – | q 0%/17% · cp 14% | 18 → 19/341 (14 ex) |
| api-integrations | c11 | valid | – | – | q 80%/90% · cp 76% · 2 two-opt · **OVER** | 54 → 54/349 (28 ex) |
| interview-concepts | c18 (not started) | valid (line endings only) | – | – | q 58%/75% · cp 72% · **OVER** | 25 → 25/258 (18 ex, 2 maybe-eq) |
| system-design-fundamentals | c15 (not started) | valid (line endings only) | – | – | q 71%/90% · cp 47% · 24 two-opt · **OVER** | 69 → 69/429 (37 ex, 18 maybe-eq) |
| distributed-data | c17 (not started) | valid (line endings only) | – | – | q 31%/85% · cp 85% · **OVER** | 69 → 69/411 (38 ex, 11 maybe-eq) |
| design-follow-ups | c16 (not started) | valid (line endings only) | – | – | q 30%/100% · cp 93% · **OVER** | 55 → 55/244 (25 ex, 7 maybe-eq) |
| read-react | c19 (not started) | valid (line endings only) | – | – | q 27%/73% · cp 82% · **OVER** | 0 → 0/0 (no mutable code items) |
| read-node | c19 (not started) | valid (line endings only) | – | – | q 56%/100% · cp 88% · **OVER** | 6 → 6/21 (3 ex) |
| sql-advanced | c12 (not started) | valid (stale build: `_sql.mjs` helper) | – | – | q 16%/46% · cp 41% · 11 two-opt | 100 → 100/230 (85 ex, 41 maybe-eq) |

Exercise and core counts (current build vs snapshot build, core after `assignTiers`): js-fundamentals 274 → 271
(core 48 → 64), arrays-objects 314 → 310 (51 → 63), functions-deep 305 → 293 (35), async-js 305 → 324 (35 → 53),
errors-modules 302 → 249 (35 → 33), ts-basics 301 → 318 (35 → 48), node-core 301 → 312 (35 → 69), http-rest
302 → 308 (35 → 45), express-api 322 → 318 (35 → 43), react-fundamentals 323 → 249 (35 → 43), react-state
323 → 295 (35 → 56), react-ts 328 → 263 (34), fullstack-crud 315 → 316 (51 → 61), engineering-practice 167 → 196
(15 → 41), auth-flows 196 → 301 (48 → 105), dom-browser 170 → 200 (40 → 60), forms-ux 182 → 210 (40 → 63),
react-patterns 171 → 220 (40 → 75); the unchanged courses keep their counts.

## Remaining BATCH2 work per course (what the next content agents should pick up)

None of the interrupted groups (c01, c03–c06, c08–c11) wrote notes or a `<group>.json`, so **no lesson goals,
course summaries/outcomes or archive entries exist for their new lessons and merges**; that is open for every one of
them. Survivor fixing (BATCH2 step 3) was not done by any interrupted group unless a survivor count dropped below.
"NO_MUTATE" = the validator's "says do not mutate but no test freezes the input" warning.

**c01**
- **js-fundamentals**: done: lesson 0 `how-exercises-work`, first-hour rewrite with explain-backs in every core
  lesson, `Intl.NumberFormat` money and the receipt thread, `scope-basics` trimmed (A-12 closure ownership moves to
  functions-deep), systems-view at 8, fill-in lab trimmed. Open: goals (new lesson), survivors.
- **arrays-objects**: done: explain-backs, `pureFnEx` on "new array" drills plus frozen-input tests, quiz tell sweep,
  systems-view at 8. Open: 1 NO_MUTATE (`test-toggle-todo`), survivors, goals.
- **functions-deep**: done: quiz tell sweep, systems-view at 8, (repair) checkpoint tells. Open: **explain-backs
  (0/8)**, the `node:test` + assert test-writing lesson (A-07), generators/iterators extras from functional-patterns,
  A-12 "retrieve from course N" labels, 17 NO_MUTATE, 4 text-mode fills in the lab.

**c03**
- **ts-basics**: done: `unknown-and-any` lesson, explain-backs, `forbid` on 19 and `typeTests` on 18 core items,
  11 `compileQuiz` items, `satisfies` / `as const`. Open: **tells OVER** (practice-lab worked examples: 67%
  correct-longest, 24 two-option checkpoints), 4 text fills, 3 NO_MUTATE.
- **ts-apps**: **untouched by c03.** Open: everything in c03's spec (A-04 forbid/typeTests/untyped starters, A-10,
  compileQuiz, explain-backs, systems-view 19 → 8), tells OVER (quiz 76%/91%, checkpoints 89%, 23 two-option).

**c04**
- **node-core**: done: rewritten around real Node (atomic JSON store, `stream.pipeline`, `node:http` server, graceful
  shutdown), Workbench module (npm scripts, dev loop, `node --test`, git basics), `async-node` cut, explain-backs,
  systems-view at 8. Open: 2 NO_MUTATE, survivors, goals.
- **http-rest**: done: status-scenario rework (A-14), fetch client + cookies/CORS/CSRF lessons (A-07, wired by
  repair). Open: **tells OVER** (quiz 50%/78%, 5 two-option), explain-backs for the 9 older lessons, systems-view
  20 → 8, 4 text fills, 10 NO_MUTATE.

**c05**
- **express-api**: done: explain-backs, `wave15.mjs` items (review, branch, trace, a test-writing suite, Express 5
  async-errors concept), systems-view at 8. Open: tells read 0% correct-longest (the opposite tell; c02 noted the
  report does not measure the full rank distribution), survivors, goals.
- **sql-data**: only the helper changed (`_sql.mjs`: unordered-scan pragma in tests, `extraRows` support, unused so
  far). Open: everything in c05's spec (schema-design probes, `EXPLAIN QUERY PLAN`, Postgres differences note,
  `where-age-over`), explain-backs, systems-view 20 → 8, tells OVER (quiz 78%/100%, cp 62%, 24 two-option).

**c06**
- **react-fundamentals**: done: simulated drills cut 323 → 249, explain-backs, systems-view at 8. Open: survivors,
  goals. (React Router / TanStack Query / React 19 landed in react-state instead.)
- **react-state**: done: `app-patterns` module (routing basics, server-state queries, React 19 actions), explain-backs,
  drill trims. Open: 1 swappable Parsons, 2 NO_MUTATE, goals. Note: systems-view moved from `effects-and-data` to
  `app-patterns`, so its 8 exercise ids changed (optional lesson; any progress on it is orphaned).
- **react-ts**: done: drill trims (328 → 263), tell sweep. Open: **explain-backs (0/8)**, `forbid` on the 11 items
  whose prompts rule out casts (validator warnings), A-17 banner repetition, 5 NO_MUTATE.

**c08**
- **auth-flows** (now "Web Security & Auth"): done: merge of security-auth's material in place (untrusted input,
  authorization/IDOR, SQL injection, CSRF/CORS, redirects/rate limits, SSRF, CSP, passkeys), explain-backs everywhere.
  Open: the practice-lab fixes c08 had pending, 3 swappable Parsons, 4 NO_MUTATE, **the security-auth archive entry**
  (see notes), goals/summary.
- **security-auth**: unchanged (line endings only). Becomes archivable once the lead accepts the merge; tells OVER
  (cp 78%, 32 two-option) only matters if it stays live.

**c09**
- **dom-browser** ("Browser & DOM"): done: real-jsdom core items in every lesson (13 `env: 'dom'`), keyboard/focus
  and escaping-by-context lessons, explain-backs. Open: web-a11y-html archive entry, goals/summary.
- **forms-ux** ("Accessible Forms & UX"): done: `form-markup` module (labels/groups, ARIA state and live regions),
  native validation lesson, 11 real-DOM items, `spot-guard-never-released` fixed (B-16). Open: 1 swappable Parsons,
  2 NO_MUTATE, web-a11y-html archive entry, goals/summary.

**c10**
- **react-patterns** ("React App Architecture"): done: real-React core items per lesson (`real.mjs`), worked examples
  made core, server-state module (query cache, optimistic updates, cursor pages), React 19 / RSC concept module,
  Compiler reframing in render-performance. Open: 3 NO_MUTATE, the client-state archive entry, goals/summary.

**c11**
- **api-integrations**: done: the "fetch waits forever" claim (B-16) only. Open: LLM-features lessons, SSRF for
  webhook URLs, explain-backs, tells OVER (quiz 80%/90%, cp 76%); realtime/background-jobs/files-streams untouched.

**Unchanged courses regenerated for the helper changes** (no content work by anyone yet): system-design-fundamentals
(OVER), interview-concepts (OVER), distributed-data (OVER), design-follow-ups (OVER), read-react (OVER), read-node,
security-auth (OVER), sql-advanced. Their BATCH2 groups (c15, c18, c17, c16, c19, c08, c12) have not started.

## Notes for the lead

- **Merges that landed but have no archive entry yet** (no group JSON was written). For the lead to decide, then
  add to `content/archive.json`:
  - `security-auth`: its material is now in auth-flows (`untrusted-input`, `authorization`, `web-attacks`,
    `passkeys`). Suggested reason: "Merged into Web Security & Auth (auth-flows), which keeps the real scrypt/OIDC
    flows and adds validation, escaping/CSP, authorization/IDOR, CSRF/CORS, redirects, rate limits and SSRF";
    replacedBy `["auth-flows"]`. Course 20 still contains material the merge did not port verbatim; I did not
    compare them item by item.
  - `web-a11y-html`: partly absorbed (dom-browser keyboard/focus and escaping-contexts; forms-ux form-markup). c09
    did not finish, so check coverage before archiving.
  - `client-state`: react-patterns' description already says "Absorbs the archived Client State & Data Fetching
    course" and the server-state module exists, but the archive entry is missing. Archive it or fix the description.
- **Builds outside this list are stale against the batch-1 helpers.** `_lib.mjs` (passthrough fields, new helpers)
  and `_viz.mjs` (simulator guards) changed for every course; only the courses in this table were regenerated. The
  other ~40 builds still come from phase-0 sources and helpers. They should be regenerated when their groups run
  (or by the lead before the full gate).
- **Id change:** react-state's systems-view lesson moved module (`effects-and-data` → `app-patterns`), so its 8
  exercise ids changed. Everything else kept its ids; removed lessons are listed in the outline runs (errors-modules
  closures/dates/regex moved to the lab or cut, node-core `async-node` cut, react-state `systems-view` moved).
- **tells.mjs blind spot:** express-api now reads 0% correct-longest, which is a tell of its own (the correct option
  is never the longest). `tools/tells.mjs` only flags the high side.
- **mutate.mjs overwrites** `impl/mutants/<course>.json` and `SUMMARY.md`. The batch-1 baselines for the courses
  I re-ran are preserved in my scratch folder (`scratchpad/repair/mutants-before/`), and the "before" column above
  reads from there.
- Untracked new files: every one is imported by its course spec (checked); `content/archive.json` is untracked, so
  `git diff <snapshot>` reports it as deleted although it exists and is unchanged.
- I did not edit engine, client, tool or shared files, and nothing outside `content/src/06-ts-basics`,
  `content/src/09-http-rest*`, `content/src/03-functions-deep/practice-lab.mjs` and the regenerated
  `content/build/*.json` of the listed courses.

## Verification

- Per course: `node tools/generate.mjs --course <id> --concurrency 2`, `node tools/validate.mjs --course <id>
  --concurrency 2` ("All content valid. ✓" for all 29), `node tools/tells.mjs --course <id>`,
  `node tools/mutate.mjs --course <id> --concurrency 2`. Logs per course in
  `scratchpad/repair/logs/<id>.{gen,val,tells,mut}.log`; the driver scripts are `gate.sh`, `mut.sh`, `mutfollow.sh`;
  `outline.mjs` (lessons added/removed, exercise and core counts vs the snapshot build) and `checklist.mjs`
  (explain-backs, goals, systems-view size, text fills, swappable Parsons, new formats) produced the remaining-work
  lists. ts-basics, http-rest and functions-deep were re-gated after the fixes.
- Projects (temp workspaces under `BOOTFORGE_SCRATCH` = my scratch folder; nothing written into the repo, checked
  with `find -newer`):
  - `node tools/validate-project.mjs --project task-api`: "Project task-api valid. ✓" (449 s; step 9 suite catches
    10/10 bugs, 4 announced + 6 hidden);
  - `--project task-web`: "Project task-web valid. ✓" (853 s; 61 checks across steps 1–10);
  - `--project inventory-api`: valid ✓ (524 s);
  - `--project ship-it`: valid ✓ (1,186 s);
  - `npx vitest run tests/projects.test.mjs`: 16/16 pass.
  No project content needed changes; no engine issue found.
- Not run (not mine): `npm run typecheck`, the full vitest suite, build, smoke.
