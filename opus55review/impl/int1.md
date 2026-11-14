# int1: phase-3 integration (merge, LEAD-TODO fixes, regenerations, gate)

Agent int1, 2026-11-14. Nothing committed; no git that changes refs, the index or the stash was run. Scratch:
`%TEMP%\claude\…\scratchpad\int1\` (pre-edit backups in `backup/`, run logs in `regen*/`, `proj/`, `ideascheck.txt`).

## The re-runnable merge: `tools/merge-impl.mjs`

`node tools/merge-impl.mjs` (dry run) · `--write` · `--stale` · `--skip a,b` / `--include a`.

- **Finished = `impl/<agent>.md` exists.** Sources merge in a fixed order (batch 1, content agents in wave order,
  unknown files, then `int1.json` last); later wins per field.
- **course-meta.json and archive.json are rebuilt** from `opus55review/impl/int1-baseline/` (the pre-merge files)
  plus every finished source, so a re-run equals one run at the end. Do not hand-edit them: put lead decisions in
  `impl/int1.json` and re-run.
- meta: `meta.courses` field by field, `meta.lessons`, `metaRemove.lessons`, `lessonMoves`; goals for lessons not in
  the current build are dropped (kept and reported while the owner is unfinished); sorted by course and build order.
- archive: field by field (`date` kept, else 2026-11-14); `PENDING` placeholders ignored; an entry for a course owned
  by an unfinished agent waits (OWNERS table in the script; `xc1` owns express-api, fullstack-crud, crud-updates and
  `project:task-api` until `xc1.md` exists).
- guide → `CONTENT_GUIDE.md`, readme → `README.md`: marker blocks `<!-- merge-impl:guide:begin -->` …, regenerated.
- `ideaRenames`/`ideaMoves` → project.json step `keyIdeas`; `projectKeyIdeas`; int1's `projectLessons`,
  `laterCourses` (per idea), `laterCoursesMap` (archived-course entries re-pointed), every source's `lessonMoves`
  applied to laterCourses, `prerequisiteMap`. Files of unfinished owners are never written.
- Prints every `paths` / `requests` text (tracks.ts is a hand edit) and, with `--stale`, builds older than any file
  their spec imports or tools/generate.mjs. `crossCourse` (c19a) is not merged: xc1 handles it.

## Merged (35 sources)

All batch-1 JSONs, c01-r2 … c15, and c16a, c16b, c17a, c17b, c18, c19a, c19b (finished during my run), int1.
xc1.json is skipped until xc1.md exists.

- **course-meta.json**: 72 courses, 654 lesson goals. Dropped 7 stale baseline goals (ts-basics ×4, ts-apps ×3)
  and the metaRemove lists (c01 ×6, c02 ×5, c04 async-node); c04's and c17a's lessonMoves applied.
  testing-quality → `["engineering-practice"]`, debugging-craft → engineering-practice + testing-quality (c13a);
  every `system-design-interview` prerequisite → `design-leveling` (courses 56–61; 62 has c16a's own list);
  system-design-interview (archived) → system-design-fundamentals + system-design-crud.
- **archive.json**: 19 courses. New: security-auth, web-a11y-html, client-state, design-patterns, realtime-events,
  css-layout, git-workflow, node-tooling, deployment-ops, system-design-case-studies, system-design-crud-cases,
  system-design-interview, code-reading, project-inventory, project-expenses, architecture-evolution (60's sources
  stay; 58 imports them). project-blog `replacedBy` = auth-flows, crud-updates, project-task-api (reason updated).
- **CONTENT_GUIDE.md / README.md**: marker blocks with every guide and readme note.
- **Key ideas (laterCourses only)**: node-core ×3 and performance-caching ×1 → ship-it-concepts (c14);
  background-jobs + delivery-outbox / webhooks-jobs (c15); every entry into an archived course re-pointed or dropped
  (dates-formatting, engineering-practice, errors-modules, node-core, react-state, react-ts, sql-advanced, sql-data,
  system-design-crud, system-design-fundamentals, js-fundamentals).
- **ideaRenames**: no retrieve(), mock case or ideas file names an old id (owners kept aliases). Project keyIdeas
  updated: task-web `arrange-act-assert` → `equivalence-classes`; task-api `validate-the-merged-result` →
  `validate-patch-keys` (c19a). api-integrations' `retrieve('auth-flows/web-attacks/ssrf-egress')` is unaffected by
  c08's renames (regenerated and validated anyway). `timeouts-bulkheads-breakers` (c17b drop): no reference outside
  `_seed`.
- **Projects**: c07r's projectKeyIdeas appended (after the first three, so no recall list changes); c18's
  projects-ordering lesson link on task-api (written before the xc1 hand-over; task-api is xc1's now).

## LEAD-TODO and coordinator tasks

- **ship-it**: c14 stepDocLinks applied to all 10 step docs (context rules for snapshots-index and the SIGTERM line,
  new lesson titles as link text, duplicates in "Lessons:" lists merged); step `skills` → ship-it-concepts modules;
  `PENDING` emptied in `tools/validate-project.mjs`; tests/projects.test.mjs updated (a git-workflow link now fails
  as archived).
- **/skills nav**: highlights "Progress" in `client/src/App.tsx` (no seventh tab on phones).
- **Recode starters**: `withRecodeStarters()` in `server/learning-routes.ts` adds `starter: recodeStarter(ex)` to
  recode items on the three set routes and POST generated-runs (never stored with the run); `GeneratedSetItem.starter?`
  (types.ts, int1 block); PracticePage uses it. Test in tests/generated.test.mjs.
- **`today().weakest.ideaId`** (path.ts, `Today.weakest` type); TodayPage matches by id first. Test in ideas.test.mjs.
- **NO_MUTATE**: `format: 'test-writing'` exempt like `suite` (tools/validate.mjs); engineering-practice: no warning.
- **c13a client request**: a jsx/tsx test-writing (suite) item gets no Preview tab (ExercisePanel).
- **Course 62 `MOCK_CASES`**: + the nine Case Library ids (`_mock.mjs`); 62 regenerated, valid.
- **Mid-level mocks**: `mock-core.mjs` `caseMinutes`, `caseOrder`, `MOCK_LEVELS`; `planMock` falls back to the
  case's clock; `validateCase` checks `level`/`minutes` and plans both lengths; `publicCase` and `/api/mock/cases`
  carry `level`/`minutes`; mid rounds listed first; no `?minutes=` runs the case's own clock. MockPage: "The case's
  length" default pill, a "Mid-level round · 25 min" / "Full loop · 45 min" line per card, Start uses the case
  length; the prompt eyebrow says mid-level round. Test added in tests/mock.test.mjs.
- **c17b's 24 mock idea ids**: 13 were already on cases. Added the two clear ones: tracker +
  `security-architecture/authorization/tenant-isolation`, task-sharing + `security-architecture/authorization/rbac-abac-rebac`;
  mocks rebuilt (18 valid). Open (no case covers them clearly): mixed-version-window, expand-migrate-contract,
  rpo-rto-and-restore-tests, zone-loss-headroom, autoscaling-without-flapping, multi-region-has-a-reason,
  home-region-routing, every-copy-counts, reshard-by-range, envelope-encryption.
- **shared/tracks.ts** (hand edit from `paths`): Frontend lane `dom-browser` first; interview path =
  system-design-fundamentals, system-design-crud, design-leveling, design-mock-loops, critique-design,
  interview-coding, interview-concepts; ship + debugging-craft; read: code-reading → read-codebase; frontend/tooling
  help texts. **Core path 74.9 h → 79.9 h** (dom-browser +5.0 h, 4.6 h of exercises). dom-browser needs http-rest
  (backend lane), so the lanes are no longer fully independent.

## Regenerated and validated (one at a time, `--concurrency 2`, each "All content valid. ✓")

react-ts, api-integrations, engineering-practice (validate only), algorithms, functional-patterns, design-patterns,
realtime-events, web-a11y-html, css-layout, client-state, git-workflow, node-tooling, deployment-ops, project-blog,
security-auth, system-design-case-studies, system-design-crud-cases, project-inventory, project-expenses,
code-reading, system-design-interview, design-mock-loops, architecture-evolution, and (c19a's `_crud.mjs` change)
js-fundamentals, arrays-objects, functions-deep, errors-modules, ts-basics, ts-apps, sql-data, dates-formatting,
dom-browser, forms-ux, auth-flows (37 courses in all).

**Overlap with xc1:** before the hand-over reached me my batch regenerated `content/build/express-api.json` from a
source that briefly carried a "House note" line of mine; the source edit (and a fullstack-crud one) is reverted, so
xc1's next generate of express-api replaces that build. Reported to the lead.

## Gate

- `npm run typecheck`: clean (after the last code edit).
- vitest, one file at a time: ideas 15/15, generated 14/14, path 31/31, content-schema 9/9, projects 24/24,
  mock 18/18. (Three files at once hit the 120 s beforeAll timeout under load; alone they pass.)
- `node tools/key-ideas.mjs --check`: "Key ideas valid. ✓" for all 46 live ideas files except crud-updates
  (xc1; c19a reported it valid). Warnings only.
- `validate-project`, one at a time: task-api ✓ (482 s), task-web ✓ (796 s), inventory-api ✓ (488 s), ship-it ✓
  (959 s); `--links-only` valid for all four after the last merge.

## Open

- Re-run `node tools/merge-impl.mjs --write` after xc1 (and c20) finish, then `--stale` and regenerate what it lists,
  then `validate-project --links-only` for all four projects.
- House-convention conflicts: c19a's `crossCourse` list arrived; xc1 owns them.
- c15 order conflict (29/31 cannot retrieve background-jobs ideas); c16a wanted design-follow-ups in the interview
  path (I followed e2/c15/c17a); c17b: 58 cannot retrieve ship-it-concepts (70); c17b's inventory-api step-number note.
- Orphaned progress ids (sql-data systems-view 12, react-state systems-view 8, http-rest 18, c13b 51 exerciseMoves,
  c17a/c17b moves): not mapped; data/progress.db not opened.
- web-a11y-html not ported: landmarks/headings, data tables, contrast and auditing.
- `content/key-ideas/_seed/` not deleted; README curriculum table/totals, HANDOFF and memory not updated.
- p2-projects' optional ship-it `unlockAfter` → node-core: not changed.
