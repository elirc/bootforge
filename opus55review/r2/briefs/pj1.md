# pj1: project tooling fixes and inventory-api (links, outbox step, webhook step)

Read `opus55review/impl/BRIEF.md` first. Agent id `pj1`. Wave 1. Scratch port 8413. Runs beside x1, k1 and pj2
(pj2 owns the other three projects).

## Inputs
- `opus55review/r2/rv-engine.md`: RE-03 (suite red) and RE-15 (Projects order, no locked state).
- `opus55review/r2/rv-reinforce-b.md`: 2c (stale lesson links), 2d (coverage), 3.1 and 3.2 (the two new steps),
  section 4 "Projects as reinforcement checkpoints".
- `opus55review/r2/key-ideas-b.json`: `projects.inventory-api.steps.<step>.reinforces`.
- `opus55review/impl/p-projects.md`, `p2-projects.md` (how checks, scratch dirs, mutants and `bf` work).

## Files you own
`content/projects/inventory-api/**`, `tools/bf.mjs`, `tools/validate-project.mjs`, `tests/projects.test.mjs`,
`server/projects.ts`, `client/src/pages/ProjectsPage.tsx`, `client/src/pages/projects.css`.
Additive: `shared/types.ts` (block `pj1`), `client/src/api.ts`. Do not run `npm run build` (x1 builds in this wave).

## Tasks, in this order

1. **RE-03 (blocks landing).** The repair agent saw this file pass 16/16 while rv-engine saw it hang for 500 s, so
   first reproduce the hang with rv-engine's steps (`bf init` on a starter with no `.gitignore`, then
   `git add -A`) and record which condition triggers it.
   - The test fixture writes `starter/.gitignore` (`node_modules`, `.bootforge.json`).
   - `bf init` appends `node_modules` to `.gitignore` when the starter does not ignore it.
   - The `git()` helper gets a timeout (30 s) and a clear error.
   - Accepted when `npx vitest run tests/projects.test.mjs` passes in full, with no `EBUSY` in `afterAll`.
2. **RE-15 (Projects page).** The projects list is ordered by unlock point on the path (task-api, task-web,
   inventory-api, ship-it), and a project whose `unlockAfter` courses are not complete shows a locked state
   ("Unlocks after <course>"), still openable. Server: the list response gains `order` and
   `locked: { after: string[] } | null`.
3. **Key ideas on steps (contract with k2).**
   - `readProject` (bf.mjs) and the server accept an optional `keyIdeas: string[]` per step and return it on step objects.
   - `server/projects.ts` exports
     `export const onStepPassed: Array<(e: { projectId: string; stepId: string; keyIdeas: string[]; at: Date }) => void> = []`
     and calls every listener when a step pass is recorded (not on undo). k2 registers its listener in wave 2; you
     import nothing from k2.
   - Fill `keyIdeas` for every inventory-api step from the `reinforces` lists (drop entries starting with `ext:`).
     Ids of ideas that live only under `projects.*.keyIdeas` are not scheduled this wave: map each to the closest
     course idea or leave it out, and list them in your notes.
4. **Stale links.** Re-point inventory-api's 8 lesson links that go to `project-inventory` and
   `system-design-crud-cases` at surviving lessons (crud-updates/lists/relations, sql-advanced, data-access,
   system-design-crud). Add a gate to `tools/validate-project.mjs`: every step lesson link must resolve to an
   existing lesson; a link into a course listed in `content/archive.json` is an error. (ship-it's links stay
   red until c14 re-points them in wave 4; print them as "pending" when the target course is git-workflow,
   node-tooling or deployment-ops.)
5. **Step 11 `alerts-outbox`: "Alerts via outbox and a worker"** (the highest-value addition in rv-b).
   - Learner builds: when a movement takes a product through its reorder point, an outbox row is written in the
     same transaction; a worker claims rows with a lease (`UPDATE … RETURNING`), POSTs to a supplier webhook with
     a timeout and backoff on an injected clock, dead-letters after N tries, and `GET /jobs/stats` reports
     pending, dead and oldest age.
   - Checks: rollback leaves no outbox row; two workers never send one row twice; a worker killed mid-job
     (lease expiry on the injected clock) leads to exactly one accepted delivery, proven by a fake supplier that
     counts idempotency keys; 5xx and timeouts back off; a permanent 4xx dead-letters at once; stats are correct.
   - Deliverables: check file, step doc, reference solution snapshot, `project.json` entry with `lessons`
     (background-jobs, api-integrations), `skills`, `keyIdeas`, XP in line with steps 5–8. Everything runs on
     loopback with injected time; nothing sleeps for real longer than 200 ms.
6. **Step 12 `supplier-webhooks`: "Receive supplier webhooks"** (do it only after step 11 validates; if the
   session is running out, skip it and say so).
   - HMAC over the raw body compared with `timingSafeEqual`, stale timestamps rejected, event ids deduplicated,
     2xx returned before processing.
   - Checks: tampered body, replay, stale timestamp, reordered events, duplicate id processed once.
7. **"Before you start".** Each inventory-api step doc opens with a three-line recall list ("Before you start,
   can you explain…") that links the owner lessons of the step's first three key ideas.
8. The step 10 design-doc check and the README endpoint count must still pass after steps 11–12 (update the
   endpoint list and the required-concept list, adding outbox and idempotency key).

## Contracts
- `onStepPassed` and the `keyIdeas` field as written above. pj2 authors `keyIdeas` in its three projects against
  your `readProject`; tell the lead as soon as tasks 1 and 3 are done.
- New helpers pj2 or later agents may use go in `tools/bf.mjs` exports and are listed in your notes.
- Old `.bootforge.json` files and projects without `keyIdeas` keep working.

## Verification
- `npx vitest run tests/projects.test.mjs`; `npm run typecheck`.
- `node tools/validate-project.mjs --project inventory-api --scratch <your scratch>/vp` → "Project inventory-api
  valid. ✓" (about 10–15 minutes; run it once per finished step, not per edit). The reference must fail each new
  step before its solution and pass after.
- Negative runs by hand for step 11: remove the lease check and the transaction in turn; each must fail a named check.
- Every git call in checks or tools sets `GIT_CEILING_DIRECTORIES`; never run git outside the repo or a scratch folder.

## Finish
`opus55review/impl/pj1.md` and `pj1.json` (`readme` text, `meta` for nothing, unmapped project ideas); final
message of at most 200 words.
