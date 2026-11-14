# pj2 (wave 15, round 2): task-api, task-web, ship-it

Status: DONE. All seven tasks of `r2/briefs/pj2.md`, including ship-it step 11. See "Verification" for the gate results.

## What changed

| Project | Change |
|---|---|
| task-api | **Step 8 rotation** (task 1): `POST /sessions` ends the session of any Bearer token the request carries; 2 new checks ("signing in rotates the session ...", "a signed-out token stays dead after the same user signs in again"); reference `solutions/08-auth/src/auth.js` (`bearerOf`, delete before insert), step doc (rule, session-fixation reason, 2 checklist lines, stuck hint), README of solutions 10 and 11. Step 8: 15 checks (was 13). |
| task-api | **Step 11 `projects-ordering`** (task 4), 80 XP, 12 checks. Migration 4 (`projects`, `tasks.project_id`, `tasks.rank`, partial unique index `(project_id, rank)`, `PRAGMA foreign_keys = ON`); `/projects` CRUD-lite; `GET /projects/:id?dryRun=delete` → `{ action, allowed, blockers: { tasks, deletedTasks } }`; `DELETE` → 204 or 409 `project_not_empty` (details = blockers; count + delete in one `BEGIN IMMEDIATE`); nested `POST/GET /projects/:id/tasks[/:taskId]`; `POST /projects/:id/tasks/:taskId/move { after, version }` with fractional keys (`src/rank.js`, the lesson's `keyBetween`). Nested tasks add `projectId` and `rank`; `/tasks` responses are byte-for-byte unchanged (step 3's exact-shape check still passes). Solution snapshot: `src/{db,app,tasks,rank,projects,projectRoutes}.js`, README. Step doc with design rationale. |
| task-api | Step 9: the mutation reference now applies **all** solutions (was 1–8), so a learner suite that grows `/projects` tests still passes when `bf check` re-runs step 9 cumulatively. Mutant patches unchanged (step 11 keeps every patched line). Reference suite fetch timeout 5 s → 20 s (one validate run failed under machine load on the 5 s limit; doc advice updated to match). |
| task-api | Links (task 2): `node-tooling/scripts-config/npm-scripts` → `node-core/workbench/npm-and-scripts` (project.json and step 10 doc). Step 10 doc no longer says "the project is complete". Summary mentions projects. |
| task-web | Links (task 2): the 2 `client-state/mutations-paging/*` links → `react-patterns/server-state/optimistic-updates` and `.../paginated-lists` (project.json and the step 4 and 7 docs). |
| task-web | Rotation consistency (task 7): `checks/_fake-api.mjs` ends the presented session on sign-in like task-api; step 8 doc explains it; reference README notes that every sign-in replaces the token. The step 8 end-to-end check still runs against task-api solutions 1–8 (now with rotation). |
| ship-it | **Step 11 `zero-downtime-migration`** (task 5), 80 XP, 8 checks. New scenario `migration` in `checks/_scenarios.mjs` (notes store at `v2.3.0`: `src/db.js` with exported `migrations`, `src/notes.js`, `test/helpers.js` with the `MIGRATE_WITH` mixed-version seam). Learner tags `v2.4.0` (expand: nullable `content`, dual write, `scripts/backfill-content.js` exporting `backfill(db, { batchSize, maxBatches })`) and `v2.5.0` (contract: read/write `content`, `DROP COLUMN body` in its own migration). Checks: annotated, ordered tags, `v2.3.0` unmoved, main at `v2.5.0`, clean tree; A only adds and keeps earlier migrations; **`v2.3.0`'s tests run with `MIGRATE_WITH=<v2.4.0>/src/db.js`**, plus A's own tests; A dual-writes; backfill fills exactly 20 of 25 with `maxBatches: 2`, resumes (a trigger counts writes: 25, not 45), no-op third run; B drops body in a migration with no ADD/RENAME, B's tests pass; end-to-end rows written by old and A, backfilled, read by B; changelog sections. Backfill runs in a child process (`checks/_backfill-runner.mjs`, 60 s limit) so a non-terminating loop cannot hang the check. Reference = drill `solutions/11-zero-downtime-migration/drills/migration.mjs`. `_helpers.mjs`: `extractTree` exported, `repo.treeAt(rev)`, `runTestsIn(cwd, env)`. Starter README and step 10 doc updated; summary mentions the rename. |
| all three | **keyIdeas** (task 3) on every step, order: ideas whose owner lesson is live first. **"Before you start"** (task 6): every step doc opens with three numbered recall lines (idea sentence + owner-lesson link). Generator: `scratchpad/pj2/keyideas.mjs` (re-runnable; replaces the block in place). |

Counts: task-api 11 steps / 97 checks / 720 XP; task-web 10 steps / 670 XP (unchanged); ship-it 11 steps / 690 XP.

## keyIdeas

- From rv-b's `reinforces` lists, `ext:` entries dropped; project-only ideas mapped (see `pj2.json` `projectIdeas`: 2 mapped, 3 task-web ideas from course 50 left out, none on task-api or ship-it).
- Added ideas, each exercised by the step's checks, so every recall list has three lines (`pj2.json` `addedIdeas`). All 100+ ids exist in `content/key-ideas/_seed` (checked with `scratchpad/pj2/checkseed.mjs`: 0 missing, none in `_moves.json`).
- **task-api step 11 carries 6 crud-relations ideas, not 7.** Exercised: scope-through-parent, delete-policy-per-relation, fractional-rank-keys, move-relative-to-neighbours, gapped-positions (integer collisions fail the checks; gapped integers with renumbering would pass), bounded-ordered-trees (sibling order + index led by the parent key; depth is fixed at one). Not exercised: many-to-many-as-diff, materialized-path-moves, adjacency-plus-recursive-cte; rv-b's "7 of 9" assumed folders ("a subtree cannot be moved under itself if folders are added"), which this step does not add. Step 11 also carries not-yours-is-404, migrations-append-only and versioned-migrations.

## Contracts

- Step ids kept: `projects-ordering` (c18), `zero-downtime-migration` (c14). `project.json` step keys: `id, title, xp, lessons, skills?, keyIdeas?` only.
- task-api API additions are additive; `/tasks` unchanged. Session rotation is a behaviour change to step 8: a learner who passed step 8 before this wave fails the new rotation check on the next cumulative `bf check` until they add the 3-line rotation (the doc says how).
- ship-it `SCENARIOS` now includes `migration`; `npm run scenario -- migration` works through the existing starter script.
- **c14:** ship-it still has 22 project.json lessons and 23 distinct step-doc links into 43–45 (list in `pj2.json` `linksForC14`). The recall lines link 43–45 lessons because the `ship-it-concepts` seed lists only 43–45 lessons. Step 11 links live courses only.
- Recall blocks are generated from `keyIdeas` order; after renames (`ideaRenames`) re-run the generator or edit the lines.

## Not done

- No task-web step for projects/ordering and no task-api attachments step (deferred by the brief).
- No folders/hierarchy in task-api step 11 (see keyIdeas above).
- The "Before you start" list is static text (the plan's reduced form), not generated questions.

## Verification

- `node tools/validate-project.mjs --project task-api --scratch <scratch>/vp` → "Project task-api valid. ✓": 11 steps, 97 checks, step 9 "Your suite catches 10 of 10 bugs" (960 s). An earlier run failed once at step 9 on the reference suite's 5 s fetch limit under load (it passes alone in 138 s); fixed by the 20 s limit, then the full run above passed.
- `--project ship-it` → "Project ship-it valid. ✓": 11 steps, 73 checks (1235 s). It prints "pending" lines for every 43–45 link (pj1's link gate), expected until c14 re-points them.
- `--project task-web` → "Project task-web valid. ✓": 10 steps, 61 checks, step 8 end to end against the task-api reference with rotation, step 9 "10 of 10" (951 s).
- Negative runs by hand (scratch runner `scratchpad/pj2/run.mjs` + patch files), each fails named checks:
  - task-api step 8 without rotation → "signing in rotates the session ..." fails (14/15).
  - step 11 wrong-parent fetch returning 200 (task query not scoped by project) → "a task fetched through the wrong project answers 404 ..." and "a move needs ... the same project" fail.
  - step 11 cascade delete → "deleting a project with tasks answers 409 project_not_empty ..." fails.
  - step 11 integer positions (`after.position + 1`, no unique index) → the move-order, concurrent-moves and 60-moves checks fail (4 checks).
  - ship-it step 11 rename in release A → "release A only adds" and "the old release's tests pass against the schema after release A's migration" fail (6 of 8 fail).
  - ship-it release A with `content NOT NULL DEFAULT ''` → backfill, release B and end-to-end checks fail.
  - ship-it backfill that ignores `content IS NULL` plus a lightweight tag → tag check, backfill check (child process stopped at 60 s) and end-to-end fail.
- `npx vitest run tests/projects.test.mjs` (pj1's file, not edited): 24 passed.
- Every keyIdeas id exists in `content/key-ideas/_seed` (0 missing). Scratch folder emptied; nothing written into the repo outside my three project folders and `opus55review/impl/pj2.*`.
