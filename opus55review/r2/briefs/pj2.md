# pj2: task-api, task-web and ship-it (gap checks, new steps, links, key ideas)

Read `opus55review/impl/BRIEF.md` first. Agent id `pj2`. Wave 1. Scratch port 8414. Runs beside x1, k1 and pj1
(pj1 owns inventory-api, `tools/bf.mjs`, `tools/validate-project.mjs`, `tests/projects.test.mjs`,
`server/projects.ts` and the Projects page).

## Inputs
- `opus55review/r2/rv-reinforce-b.md`: 2a (session rotation is not checked by task-api step 8), 2c (stale links),
  2d (coverage: crud-relations 0/9), 3.3 and 3.5 (the new steps), section 4 "Projects as reinforcement checkpoints".
- `opus55review/r2/key-ideas-b.json`: `projects.task-api`, `projects.task-web`, `projects.ship-it` (`steps.<step>.reinforces`).
- `opus55review/impl/p-projects.md`, `p2-projects.md` (check helpers, scenarios, drills, the SIGTERM bridge).

## Files you own
`content/projects/task-api/**`, `content/projects/task-web/**`, `content/projects/ship-it/**`.
Hand-over: c14 edits the `lessons` arrays of `content/projects/ship-it/project.json` in wave 4, after you finish.
You own no tool, server, client or test file. If a helper is missing from `tools/bf.mjs`, write it inside the
project's `checks/` folder and note the request for pj1.

## Tasks, in this order

1. **Gap check: session rotation (task-api step 8).** Add checks that a successful login issues a new session
   token and that the token presented before login (or an older token of the same user after logout) is no longer
   accepted. Update the reference solution, the step doc, and the step-9 mutant list if a mutant now overlaps.
   Accepted when the reference passes and a solution that reuses the old token fails a named check.
2. **Stale links.** task-web's 2 links into `client-state` → the matching `react-patterns` server-state lessons;
   task-api's link into `node-tooling` → `node-core/workbench`. Leave ship-it's 22 links to c14.
3. **Key ideas on steps.** Add `keyIdeas: string[]` to every step of the three projects from the `reinforces`
   lists (drop entries starting with `ext:`; ids under `projects.*.keyIdeas` are not scheduled this wave: map each
   to the closest course idea or leave it out, and list them). ship-it's ids use the course id `ship-it-concepts`
   (seeded by k1; the course itself arrives in wave 4). The field is read by pj1's `readProject`; until pj1 reports
   that it is in, `validate-project` ignores it, which is fine.
4. **task-api step 11 `projects-ordering`: "Projects and ordered tasks".**
   - Learner builds: `/projects` and `/projects/:id/tasks`, scoped through the parent and the owner; delete policy
     `restrict` with an impact preview (`GET /projects/:id?dryRun=delete` returns the counts that block the
     delete); manual order with fractional rank keys and a "move after X" request; migration for the new tables.
   - Checks: a task fetched through the wrong project answers 404; another user's project answers 404; deleting
     a project with tasks answers 409 and the preview matches; moves land in the requested order, two concurrent
     moves both survive, and after 50 moves between the same neighbours ranks are still distinct; existing
     `/tasks` routes behave as before (steps 1–10 still pass cumulatively).
   - Deliverables: check file, step doc, solution snapshot, `project.json` entry with `lessons` (crud-relations,
     fullstack-crud), `skills`, `keyIdeas` (7 of the 9 crud-relations ideas), XP in line with steps 6–8.
   - Follow the project's house conventions (404 for missing or not yours, `version` in the body with 409).
5. **ship-it step 11 `zero-downtime-migration`: "Rename a column with expand, backfill, contract".**
   - Learner works across two tagged releases: release A adds the new column and writes both; a backfill script
     is idempotent and resumable; release B reads the new column and drops the old one.
   - Checks: the **old** server's tests pass against the schema after release A's migration (the check runs the
     tagged old code against the new database); the backfill can be interrupted and re-run; no release both drops
     and renames in one migration; tags are annotated and ordered; the changelog names the migration.
   - Reuse `_scenarios.mjs` and a drill for validate-project, as steps 1–5 and 10 do.
   - Do this step only after step 11 of task-api validates. If the session is running out, skip it and say so.
6. **"Before you start".** Each step doc of the three projects opens with a three-line recall list linking the
   owner lessons of the step's first three key ideas (for ship-it use lesson ids c14 will create only if they are
   already in the seed; otherwise link the current 43–45 lessons and list them for c14).
7. task-api's and task-web's README/design text and `task-web`'s fake API (`checks/_fake-api.mjs`) stay
   consistent with step 8's rotation rule (task-web step 8 runs against the real task-api reference: re-validate it).

## Not in scope (deferred, see PLAN.md)
task-api "Attachments" (rv-b 3.4) and a task-web step for projects/ordering.

## Contracts
- `project.json` step shape: `{ id, title, xp, lessons, skills?, keyIdeas? }`. Do not add other fields.
- c18 links course 47's lessons to task-api steps, including `projects-ordering`: keep that step id.
- c14 points the Ship It concept course at ship-it steps, including `zero-downtime-migration`: keep that id.
- Every git call sets `GIT_CEILING_DIRECTORIES` (as `_scenarios.mjs` does); never run git outside a scratch folder.

## Verification
- `node tools/validate-project.mjs --project task-api --scratch <your scratch>/vp` → "Project task-api valid. ✓"
  with step 9 still "10 of 10"; the same for `task-web` (step 8 end-to-end) and `ship-it`. Runs take 8–20
  minutes each: run one at a time, once per finished step.
- Negative runs by hand: wrong-parent fetch returning 200, cascade delete, integer positions that collide;
  each must fail a named check.
- pj1 owns `tests/projects.test.mjs`; do not edit it. Run it once at the end and report the result.

## Finish
`opus55review/impl/pj2.md` and `pj2.json` (`readme` text; unmapped project ideas; links left for c14); final
message of at most 200 words.
