# p-projects (wave 15): notes and contracts

Status: done. Items D-09, D-10, D-11 (task-web), D-13 (XP comment), A-06 (task-web), E-13 (projects on the path,
automatic evidence), E build log.

## What changed

| File | Change |
|---|---|
| `tools/bf.mjs` | `bf check` is cumulative with a per-step cache; `bf log [--out]`; git commit recorded with each pass; new exports `makeScratch`, `treeHash`, `gitInfo`, `buildLogMarkdown`, `applyPatch`, `runTestSuite`, `mapLimit`; `runChecks` results gain `notes` (the check's `t.diagnostic` lines, printed under the step); `readProject` accepts `unlockAfter` (project) and `skills` (step); server request timeout 4 s → 30 s (a refused connection still fails at once). Backwards compatible: old projects and `.bootforge.json` files work unchanged. |
| `tools/validate-project.mjs` | `--scratch <dir>` (or `BOOTFORGE_SCRATCH`); all temp output goes there or to the system temp folder; sets `BOOTFORGE_REQUIRE_ALL_MUTANTS=1`; prints step notes (mutation score). |
| `server/projects.ts` | `nextProjectStep()`, `stepSkills()`, `projectStepEvidence()`, `buildLog()`; `project_steps.summary_json` column (added by ALTER if missing); a pass writes automatic evidence rows, undo deletes them; routes `GET /api/projects/next`, `/evidence`, `/log` (Markdown, `?project=`); step objects gain `log` and `skills`; `commands.log`; the misleading XP comment (D-13) is fixed. |
| `content/projects/task-api` | `unlockAfter: [express-api, sql-data]`; step 9 check: 6 unannounced mutants (cursor skips a row, `null` ignored in PATCH, version not bumped, 403 instead of 404, deleted task readable by id, expired session accepted), all 12 suite runs in parallel (4 at a time), score via `t.diagnostic`, temp files via `makeScratch` (no more `.tmp/bf-check` in the repo); step 9 doc explains the hidden bugs; reference suite gained 2 tests so it catches 10/10. |
| `content/projects/task-web/**` (new) | 10 steps, 61 checks, starter (serve.mjs dev server with esbuild + `/api` proxy, `testing/harness.mjs`), step docs, reference solutions, a fake task-api (`checks/_fake-api.mjs`), the step 8 end-to-end check against the real task-api reference, step 9 mutation grading (4 announced + 6 hidden). |
| `client/src/pages/ProjectsPage.tsx`, `projects.css` | "Export build log" on /projects (all projects) and on each project page; done steps show checks + commit; "Recorded as evidence for: …" per step; how-it-works text mentions cumulative checks and evidence. |
| `shared/types.ts` (appended) | `NextProjectStep`, `ProjectStepEvidence`. |
| `client/src/api.ts` (appended) | `projectsApi.next()`, `.evidence()`, `.buildLog(projectId?)`. |
| `tests/projects.test.mjs` | Cumulative checks, regression output, recording missing earlier steps, cache, commit + `bf log`, `nextProjectStep` (gate, tested-out lessons, in-progress), evidence write/undo (manual rows untouched), Markdown log route, mutation helpers. |

## task-web

- Steps: 1 fetch client (`response.ok`, non-JSON errors, network → status 0, AbortError passed through) and list with
  AbortController; 2 loading/empty/error + Try again; 3 "New task" form with `aria-invalid`/`aria-describedby`, server
  400 details on the field, no double submit; 4 optimistic toggle with rollback, server version reused; 5 edit with
  409 handling (refetch, show current title, keep text, next save uses new version); 6 delete without confirm, Undo via
  restore; 7 status filter in the URL (pushState + popstate), Load more with cursors, stale answer aborted; 8 sign-in
  (bearer token in memory; 401 anywhere shows the form; sign-out forgets the token) + end-to-end against the real
  task-api reference over loopback; 9 learner's component tests graded against mutants; 10 README.
- **Deviation from the brief:** task-api uses `version` in the body + 409 (not If-Match/412) and bearer tokens (not
  cookies). task-web follows task-api's real contract, so it works against the learner's own API; the step docs
  explain If-Match/412 and the cookie trade-off (HttpOnly + CSRF) as concepts. Changing task-api's contract would
  break learners mid-project and contradict the project's house conventions (D-12).
- Checks compile the learner's `src/App.jsx` + `src/api.js` with esbuild (React external) and run them in jsdom with
  the app's prebuilt DOM bundle (`server/dom-setup.mjs`, same as React grading). AbortController stays Node's so
  real fetch works. DOM nodes get a short `util.inspect` form: a failed `assert.equal(node, …)` otherwise hangs for
  minutes while Node prints the node.
- Reference solutions were generated from annotated sources (my scratch `gen-task-web.mjs` + `tw-src/`); the
  committed per-step snapshots are plain files. Edit them directly from now on.

## Contracts

### `nextProjectStep` (used by e2-daily in `server/path.ts`)

```ts
export interface NextProjectStep { projectId: string; title: string; step: { id: string; number: number; title: string; xp: number; total: number }; url: string; why: string }
export function nextProjectStep(progress?: Map<string, { status: string }>, known?: Set<string>): NextProjectStep | null;
```
Unlocks when every core lesson of `unlockAfter` (default: `prerequisites`) is solved or tested out; archived/unknown
courses are skipped. Returns the current step; in-progress projects win (most recent pass first), then the project
whose courses come first. `projects.ts` does not import `path.ts`.

### Automatic evidence (e1-engine shows it)

A recorded pass inserts one `project_evidence` row per skill: `skill_id` = module of each step lesson
(`<course>/<module>`) plus `skills`, only ids in `skillCatalog()`; `title` = "<Project>, step N: <title>";
`artifact` = `project:<projectId>/<stepId>` (tell automatic from manual rows by this prefix); `note` = "<n> checks
passed in steps 1-N (bf check)[, commit <hash>]." Undo deletes them. `allProjectEvidence()` returns them unchanged.
`GET /api/projects/evidence` returns only the automatic rows.

### Build log

`GET /api/projects/log[?project=id]` → `text/markdown` (table: date, step, checks passed, commit + subject, plus
"Skills shown"). `bf log [--out file]` prints the same from the server, or from `.bootforge.json` history offline.
Commit is recorded only when the workspace is the top of its own git repo (bf init runs `git init`).

### For p2-projects / future projects

`project.json` may use `unlockAfter` and per-step `skills`. Check helpers in `tools/bf.mjs`: `makeScratch(prefix)`
(temp dir with node_modules link, outside the repo), `applyPatch`, `runTestSuite`, `mapLimit`; print a score with
`t.diagnostic` and fail under `BOOTFORGE_REQUIRE_ALL_MUTANTS=1` unless the reference catches everything.

## Not done

- Build log does not include written answers (E mentions them); only project steps.
- No browser screenshots of the Projects page (no client build per the brief); typecheck covers the TSX.
- `bf check` hashes the whole workspace, so any edit re-runs every step (correct, slower); the cache only helps when
  nothing changed (re-checks, `bf check <earlier step>`, the CLI after an offline pass).
- Course 47 was not turned into the task-api lesson pack (content ownership is elsewhere).

## Verification

- `npm run typecheck`: clean.
- `node tools/validate-project.mjs --project task-api --scratch <scratch>`: valid, 83 checks, step 9 "10 of 10" (502 s
  on a loaded machine). `--project task-web`: valid, 61 checks, starter fails step 1, every step fails before and
  passes after cumulatively, step 9 "10 of 10" (994 s under load). Scratch folder left empty; nothing written to `.tmp/bf-check`.
- `npx vitest run tests/projects.test.mjs`: see the final message for the count.
