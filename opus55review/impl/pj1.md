# pj1 (wave 15, round 2): project tooling fixes and inventory-api

Status: done. Tasks 1 to 8 of `r2/briefs/pj1.md`, including step 12 (webhooks), with one deviation
(the design doc moved to the last step; see "Deviations").

## Contracts (for k2, pj2 and the lead)

- **`keyIdeas` on steps.** `readProject` (tools/bf.mjs) accepts an optional per-step `keyIdeas: string[]`:
  distinct ids matching `<course>/<module>/<idea>` (lowercase letters, digits, dashes). Anything else,
  including `ext:` ids, is a readable error. Steps without it get `[]`. Server step objects
  (`GET /api/projects`, `/api/projects/:id`) return `keyIdeas`.
- **`onStepPassed`** (server/projects.ts):
  `export const onStepPassed: Array<(e: { projectId: string; stepId: string; keyIdeas: string[]; at: Date }) => void> = []`.
  Called after the COMMIT of a newly recorded pass, in order; never for a repeated report of a done
  step, never on undo. A throwing listener is logged (`[projects] an onStepPassed listener failed ...`)
  and skipped. `StepPassedEvent` is exported too; `shared/types.ts` block `pj1` has `ProjectStepPassed`.
- **List order and lock.** `GET /api/projects` is sorted by path order and each item gains
  `order` (1-based) and `locked: { after: string[]; courses: { id, title }[] } | null`. `after` holds
  the unlockAfter course ids still unfinished (core lessons solved or tested out, same rule as
  `nextProjectStep`; archived and unknown courses skipped). A started project is never locked. The
  detail route carries `locked` as well. `export inPathOrder(list)`: sort key = latest unlockAfter
  course on the path (CORE_PHASES order, then course order), then the earliest, then id. Result:
  task-api, task-web, inventory-api, ship-it. `nextProjectStep` breaks ties between new projects by the
  same order (it used course order, then id, which put inventory-api before task-web).
- **New bf.mjs exports:** `runGit(dir, args, { timeout = 30000, env })` (sets `GIT_CEILING_DIRECTORIES`
  to the parent of `dir`; on timeout `status` is null and `error.message` says what happened and
  suggests the missing `.gitignore` line); `ensureIgnored(dir, entry = 'node_modules')` (appends the
  line unless `node_modules`, `/node_modules` or `**/node_modules` is there; a folder-only
  `node_modules/` does not count because a link is not a folder everywhere; keeps CRLF). `gitInfo` and
  `bf init` use them.
- **validate-project:** step `lessons` and every `](/lesson/...)` link in step Markdown must open a
  lesson; a link into a course in `content/archive.json` is an error; links into git-workflow,
  node-tooling and deployment-ops print as `pending:` and do not fail. `unlockAfter` ids must be
  courses. New flag `--links-only` (seconds): "Project <id> files and links valid (N pending). ✓".
  Today all four projects pass `--links-only`; ship-it shows its pending links (c14's job in wave 4).

## What changed

| File | Change |
|---|---|
| `tools/bf.mjs` | `runGit`, `ensureIgnored`, `keyIdeas` in `readProject`; `bf init` adds node_modules to `.gitignore` when missing and runs `git init` through `runGit`; `gitInfo` through `runGit` (5 s). |
| `tools/validate-project.mjs` | Link gate (lessons + Markdown links, archive, pending), `unlockAfter` check, `--links-only`. |
| `server/projects.ts` | `onStepPassed`, `keyIdeas` on steps, `order` + `locked` on summaries, path ordering (`inPathOrder`), `nextProjectStep` uses it; the course-finished rule is one function shared by the lock and the gate. |
| `client/src/pages/ProjectsPage.tsx`, `projects.css` | Locked card (dashed border, "Locked" badge, "Unlocks after <course links>. You can read the steps now.", button "Read the steps"); a locked project's page says the same in its header. The list order comes from the server. |
| `shared/types.ts` | Block `pj1`: `ProjectLock`, `ProjectStepPassed`. |
| `tests/projects.test.mjs` | Fixture starter `.gitignore`; git calls with a 30 s timeout, an empty global config and `GIT_CEILING_DIRECTORIES`; `afterAll` rm with retries; new tests: path order, lock/unlock (tested-out lessons, started project), `onStepPassed` (once, not on repeat/undo, broken listener), `ensureIgnored`, `bf init` on a starter without `.gitignore` (+ `git add -A` stays fast), `runGit` timeout and ceiling, `keyIdeas` validation, real project order, the `--links-only` gate. |
| `content/projects/inventory-api/**` | 12 steps (was 10), 770 XP (was 600). Details below. |

### inventory-api

- **Links (task 4):** the 8 links into `project-inventory` and `system-design-crud-cases` now go to
  crud-updates/change-history/field-audit, sql-advanced/window-functions/window-aggregates
  (ledger); system-design-crud/concurrency/races-atomic, .../versions-double-submit,
  data-access/transactions-lifecycle/cross-repo-transactions (reservations);
  crud-lists/bulk-actions/bulk-endpoint (csv-import); sql-advanced/aggregation/group-having,
  system-design-crud/lists-search/search-reporting (low-stock). Same in the step docs. No link points
  into any course the plan archives (checked against the list in PLAN §3, not only archive.json).
- **keyIdeas (task 3):** every step has 3 to 11, from rv-b's `reinforces` lists (no `ext:` entries
  existed). Project-only ideas: 4 mapped to course ideas, 2 left out (`pj1.json` `projectIdeas`).
  Third ideas were added where rv-b listed two, so each recall list has three lines.
- **Step 10 `alerts-outbox`** (90 XP, 9 checks): outbox row in the movement's transaction on a
  reorder-point crossing of the product total (transfers excluded); `src/worker.js`
  `createWorker({ db, now, webhookUrl, timeoutMs, leaseMs, maxAttempts, baseDelayMs, maxDelayMs, random })`
  → `{ runOnce }`; `GET /jobs/stats` `{ pending, sent, dead, oldestPendingAgeMs }`. Checks: crossing
  semantics; rollback both ways (trigger on outbox, trigger on stock_movements); delivery with the
  row's `Idempotency-Key`; two concurrent workers never send a row twice + the claim is one
  `UPDATE outbox ... RETURNING` (or in BEGIN IMMEDIATE); a worker in a child process killed mid-POST,
  lease expiry on the injected clock, takeover with the same key, fake supplier accepts once;
  503/timeout/429 backoff 1 s, 2 s, 4 s with `random = 1`, jitter halves it with `random = 0`; 400
  dead at once, 3 transient failures dead; stats. The only real waits: one 200 ms timeout, 40 ms
  supplier delays, 20 ms polls. Child helper: `checks/_outbox-child.mjs` (not a check).
- **Step 11 `supplier-webhooks`** (80 XP, 7 checks): `POST /webhooks/supplier` with
  `Supplier-Signature: t=..,v1=..` (HMAC-SHA256 of `<t>.<raw body>`), `createApp({ webhookSecret })`;
  `webhook_inbox`, `processInbox({ db, now })`, `purchase_orders` by sequence,
  `GET /purchase-orders/:po`. Checks: valid delivery (body with irregular spacing, so verifying
  `JSON.stringify(req.body)` fails) → 202 then applied; tampered body, wrong secret, missing, short and
  malformed signatures → 401 `bad_signature`, nothing stored; ±301 s → 401 `stale_signature`, 299 s
  accepted, window follows the injected clock; replay and re-signed redelivery → 200, applied once;
  out-of-order sequences; processing failure still acknowledged, event kept, `processInbox` retries
  it once; `timingSafeEqual(` used in `src/` (static).
- **Step 12 `design-doc`** (was 10): also requires outbox, idempotency key, lease and HMAC/signature in
  DESIGN.md, and the README lists 19 endpoints (+ `GET /jobs/stats`, `POST /webhooks/supplier`,
  `GET /purchase-orders/:po`). Reference DESIGN.md 657 words.
- **"Before you start" (task 7):** every step doc opens with three recall questions linking the
  owner lessons of its first three key ideas. Two owner lessons sit in course 54 (to be archived), so
  those lines link the nearest live lesson (listed in `pj1.json`).
- `checks/_helpers.mjs` `withApp(run, { spy, file, options })`: `file` for a database file, `options`
  passed to `createApp` (step 11's `webhookSecret`).

## Deviations

- **Design doc moved from step 10 to step 12**, the new steps are 10 and 11. Task 8 asks the design-doc
  check to require the outbox, the idempotency key and the new endpoints; a step 10 check cannot
  require what steps 11 and 12 build. Step ids are unchanged; only numbers and file slugs changed
  (`12-design-doc.*`). inventory-api is not landed, so no learner has progress on it.
- Step 9's mutation reference still uses solutions 1 to 8 (unchanged).

## RE-03 finding

Reproduced (`scratchpad/pj1/repro.mjs`, git 2.51 on Windows, empty global config, ceiling set): a repo
with a `node_modules` junction to BootForge's packages and **no** node_modules line in `.gitignore`:
`git add -A` was still running at 40 s and was killed (ETIMEDOUT, nothing indexed). With
`node_modules` or `node_modules/` in `.gitignore`: 0.3 s, 2 files. So the trigger is the fixture
starter lacking a `.gitignore`. Likely why the repair agent saw a pass: a global git excludes file
that ignores node_modules (not verified: I did not read the user's global config). Also found: the
test's git helper ran without `GIT_CEILING_DIRECTORIES` in the system temp folder, which sits under
`C:\Users\Owner` (a git repository per p2-projects' incident); it now sets the ceiling and an empty
global config.

## Not done

- `keyIdeas` are not checked against `content/key-ideas/` files (k1's `--audit` covers unknown ids in
  project.json).
- No browser screenshots of the Projects page (no client build this wave; x1 builds). Typecheck
  covers the TSX.
- The link gate only knows archived courses from `content/archive.json`; until the lead merges the
  archive entries, a link into a to-be-archived course passes. inventory-api has none.

## Verification

- `npm run typecheck`: clean.
- `npx vitest run tests/projects.test.mjs`: 23 of 24 passed, no hang and no `EBUSY` (the RE-03 test
  "records the commit..." took about 12 s, down from a 500 s hang). The one failure was mine: the
  task-api starter test expected "Step 1 of 10", and pj2 has added step 11. It now reads the step count
  from the project; that test re-ran green on its own.
- `node tools/validate-project.mjs --project inventory-api --scratch <scratch>/vp` → "Project
  inventory-api valid. ✓": 12 steps, 69 checks, step 9 "7 of 7", every step fails before its own
  solution and passes after (662 s under load). Scratch folder left empty.
- `--links-only`: valid for inventory-api, task-api and task-web; ship-it is valid with its pending
  git-workflow, node-tooling and deployment-ops links.
- Negative runs by hand (`scratchpad/pj1/neg.mjs`, a reference copy with one change each):
  step 10: no lease check in the claim → "two workers never send one row twice" and "a worker that
  dies mid-job" fail; no takeover of expired leases → "dies mid-job" fails; alert written after the
  commit (no shared transaction) → "a rollback leaves neither behind" fails; a new key per attempt →
  3 checks fail; no fetch timeout → the backoff/timeout check fails (cut off by the 5 s guard);
  4xx retried → the dead-letter and stats checks fail. Step 11: `equals` instead of `timingSafeEqual`,
  verifying the re-serialized body, no timestamp window, no event-id dedupe, no sequence guard,
  processing before answering: each fails at least its named check.
- Step skill ids were checked against the skills used in `content/build` (`outbox`, `backoff-retry`,
  `job-queues`, `reliability`, `webhook-security` exist).
