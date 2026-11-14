# p2-projects (wave 15): inventory-api and ship-it

Status: DONE. Both projects pass `node tools/validate-project.mjs` (reference passes every step
cumulatively, the bare starter fails step 1, every step fails before its own solution).

## Needs from p-projects

Nothing blocking. Both projects use what p-projects already shipped in `tools/bf.mjs`: `skills` and
`unlockAfter` in `project.json`, `makeScratch()` and `applyPatch()` (inventory step 9), the
`t.diagnostic` score line and `BOOTFORGE_REQUIRE_ALL_MUTANTS` (inventory step 9 follows task-api's
"bonus" convention exactly), and `BOOTFORGE_SCRATCH` (all temp files of both projects go there, else
the system temp folder; nothing is written into the repo).

## What I built (all new files; no shared file edited)

### `content/projects/inventory-api/` (replaces simulated course 48)

10 steps, 53 checks, 600 XP. Starter: `createApp({ db, now })` with `/health`, a finished `errors.js`
(task-api's error format) and `server.js`.

| # | Step | What the check proves |
|---|---|---|
| 1 | schema | migrations runner with `schema_migrations`, CHECKs (upper-case SKU via GLOB, lengths, reorder_point >= 0), a failing migration leaves nothing behind, foreign keys on |
| 2 | catalog | products/locations endpoints, SKU normalization, 400 details, 409 `sku_taken` / `code_taken` |
| 3 | ledger | `stock_movements` append-only (triggers), sign of qty tied to kind, on-hand derived (check inserts a row behind the API's back), 409 on going below zero, **check + insert in one `BEGIN IMMEDIATE`** (spy db) |
| 4 | reservations | 15-min default TTL, retry returns the same hold (200), expiry on the injected clock, fulfil/release/closed/expired rules, ship cannot take reserved stock, `BEGIN IMMEDIATE` |
| 5 | transfers | two legs with one ref, reservations respected, **fault injection** (a trigger fails the second leg: expects 500, no first leg left, and the next transfer works, i.e. ROLLBACK happened), both legs in one IMMEDIATE tx; lock ordering explained in the step text |
| 6 | csv-import | RFC 4180 parsing (quotes, `""`, CRLF), per-row `{ row, field, message }` by file line, upsert, duplicate SKU in a file, `Idempotency-Key` replay of the stored response (`Idempotent-Replayed: true`), 422 on key reuse, rejected files store nothing |
| 7 | low-stock | index whose first column is `product_id`; `EXPLAIN QUERY PLAN` of the exported `LOW_STOCK_SQL` must read `stock_movements` through a real index (bare SCAN and AUTOMATIC indexes rejected; aliases handled); report ordering and `?location=` |
| 8 | pagination | keyset pages for `/products` (by SKU) and `/movements` (id desc), stable while rows are inserted mid-walk (OFFSET fails), limit/cursor 400s |
| 9 | tests | learner's suite run 9 times in parallel (own, reference, 4 announced mutants that must fail, 3 hidden mutants scored as a bonus) |
| 10 | design-doc | `DESIGN.md` 250-1000 words with Context / Data model / Invariants / Concurrency / Trade-offs, required concepts (append-only, expiry, idempotency, cursor, index, EXPLAIN, BEGIN IMMEDIATE), bullets; README with all 16 endpoints |

### `content/projects/ship-it/` (replaces the practice of courses 43-45; B-09)

10 steps, 65 checks, 610 XP. The workspace is a small Express notes service ("pinboard") with a
teammate's flawed `server.js`, `package.json`, `Dockerfile` and `.github/workflows/ci.yml`.

| # | Step | Real tool | What the check inspects |
|---|---|---|---|
| 1 | commit-hygiene | git | new commits on main; `.env`/`*.log` never committed; `.gitignore` via `git check-ignore`; clean status; no debug line in any commit; fix + test in one commit, README separate; subject rules; tests pass at main |
| 2 | merge-conflict | git | merge commit parents == seeded main/feature tips; no markers (`git grep`); both branches' tests kept and passing |
| 3 | rebase-fixup | git | feature rebased onto seeded main, exactly 2 commits with the right subjects, typo folded into the first commit (file content at that commit), main untouched |
| 4 | reflog-rescue | git | `rescue/csv-export` == the exact lost commit hash; main untouched |
| 5 | bisect | git | tag `first-bad` == culprit; bisect finished; main = seed + one `Revert "..."` naming the culprit; tests pass |
| 6 | package-config | npm, node | package.json hygiene (private, engines, express in dependencies with a 4.x range, scripts), `npm test` passes, `loadConfig` strict parsing (Boolean("false"), `0x10`, `3000abc`, all problems at once), server exits 1 on bad config, HOST/PORT/NOTES_READ_ONLY honoured (spawned server) |
| 7 | ops-endpoints | node | JSON-line logger with levels, `/healthz` 200/503 (db closed), request logs, no console.log in src, spawned server's stdout is JSON only with a `listening` line, **SIGTERM finishes an in-flight request then exits 0**, a stuck request is cut after `SHUTDOWN_TIMEOUT_MS` with exit 1 |
| 8 | dockerfile | parser | pinned node:22+, `package*.json` → `npm ci` → source order, NODE_ENV=production / --omit=dev, non-root USER, exec-form `CMD ["node", ...]`, HOST=0.0.0.0 + EXPOSE 3000, no secret ENV/ARG, `.dockerignore` |
| 9 | ci-workflow | YAML parser | push + pull_request, `permissions: contents: read`, npm ci before npm test, timeout-minutes, pinned actions, setup-node 22 + npm cache, image job `needs` the test job, no `${{ secrets }}` / `${{ github.event }}` in scripts, no echoed secrets |
| 10 | release | git | annotated `v1.2.0` on main (semver judgment: 1.1.1 or 2.0.0 fail with a reason), one release commit touching only package.json + CHANGELOG.md, dated Keep-a-Changelog section with Added/Fixed, chores left out, old tags unmoved |

How the git steps work:
- `checks/_scenarios.mjs` defines six scenarios with a `git fast-import` builder (one git process per
  seed; dates fixed, author fixed, reflog for the `rescue` reset written in git's own format). Seeds are
  deterministic hash-for-hash (checked by seeding twice). Git runs with `GIT_CONFIG_GLOBAL=<empty file>`,
  `GIT_CONFIG_NOSYSTEM=1`, repo-local config only (identity "You", autocrlf off, no signing, no hooks),
  and `GIT_CEILING_DIRECTORIES` = parent of the repo, so it can never act on an outer repository.
  The learner's global git config is never read for seeds and never written.
- The learner seeds `scenarios/<name>/` with `npm run scenario -- <name>` (`--reset` to start over)
  and works by hand; the check inspects that repo. The reference solutions are *drills*
  (`drills/<name>.mjs`, a function receiving `{ git, tryGit, read, write, ... }`): when no hand-made repo
  exists, the check seeds a temp copy and runs the drill there. That is how validate-project (which only
  copies files) can prove every git step; the fixup drill even runs a real `git rebase -i` through a
  scripted `sequence.editor`, and the bisect drill runs `git bisect run`.
- SIGTERM on Windows: a real signal cannot be delivered, so the check starts the server with
  `--import checks/_sigterm-bridge.mjs` and an unref'd IPC channel; the bridge calls
  `process.emit('SIGTERM')`. On POSIX the check sends a real SIGTERM.

## Contracts for others

- `project.json` of both projects: steps carry `lessons` (all ids verified against `content/build`) and
  `skills` (all verified to exist in the skill catalog); `unlockAfter`: inventory-api after
  `fullstack-crud`, ship-it after `engineering-practice`. Change these in my `project.json` files if the
  lead wants different unlock points.
- A few inventory-api steps link lessons of `project-inventory` (course 48), which my JSON proposes to
  archive. Archived courses stay readable, and the links still resolve; replace them when 48's useful
  lessons move elsewhere.
- The `git-workflow`, `node-tooling` and `deployment-ops` archive entries are marked PENDING: the
  later "Ship It" concept-course agent should finalize them (`replacedBy` = the new course id).
  deployment-ops' feature flags and rollout strategies are not covered by ship-it.

## Not done, and why

- No Docker build and no real CI run: both are offline-checked structurally, as the task asked.
- `npm ci` in the Dockerfile needs a `package-lock.json`, which a workspace that links BootForge's
  `node_modules` does not have; the step tells the learner how to create one when online.
- inventory-api has no auth (task-api covers it) and no money/valuation reports (course 48 had them).
- No UI work; the app shows the projects through p-projects' existing project pages.

## Verification

- `node tools/validate-project.mjs --project inventory-api` → "Project inventory-api valid. ✓" (all 10
  steps, 53 checks; ~15 min under heavy machine load).
- `node tools/validate-project.mjs --project ship-it` → "Project ship-it valid. ✓" (all 10 steps, 65
  checks; ~20 min under load, where one `git` or `node` spawn took 1-3 s and importing express took up to 18 s,
  so server-start waits in the checks allow 60 s).
- Negative runs by hand (`npm run scenario`, then wrong git work): "take theirs" conflict resolution fails
  step 2 on the rounding test; one catch-all commit named "stuff" fails step 1 on four checks; a patch
  release with a lightweight tag fails step 10 with the semver explanation. Starter Dockerfile and CI
  drafts fail every structural check with specific messages.
- Incident: one of my scratch shell commands (a failed `cd`, not project code) ran `git add -A` in a
  folder with no repo, so git walked up to the git repository in `C:\Users\Owner` and began staging it.
  I stopped it within seconds. Nothing was committed, `C:\Users\Owner\.git\index` was not changed, and I
  removed the empty `index.lock` it left behind. That repository may now hold a few loose,
  unreferenced blob objects, which `git gc` deletes. After this, every git call in the project code sets
  `GIT_CEILING_DIRECTORIES`.
