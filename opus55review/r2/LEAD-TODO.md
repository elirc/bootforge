# Lead integration to-do (collected while waves ran)

- [ ] Nav: add `/skills` to `client/src/App.tsx` (k3 request).
- [ ] Generated sets: `recode` items need a `starter` (blanked via `recodeStarter`); today a recode opens on the
      exercise's own starter (k3 → k4 contract; k4 finished).
- [ ] `today().weakest` should pass `ideaId` through (k3 → k4).
- [ ] Merge every `opus55review/impl/*.json` and `*-r2.json` (meta, archive, paths, guide, readme, lessonMoves,
      projectKeyIdeas → project owners) into course-meta.json, archive.json, tracks.ts, CONTENT_GUIDE.md, README.md.
- [ ] Drop stale course-meta goals (c03: 3 ts-apps orphans; c04: async-node; c01: stale keys listed).
- [ ] validate.mjs NO_MUTATE false positive on 3 engineering-practice test-writing items (c07r).
- [ ] Regenerate the ~40 builds that predate the batch-1 `_lib.mjs`/`_viz.mjs` changes (repair.md list), one at a time.
- [ ] Orphaned progress ids from cut/moved exercises (sql-data systems-view 12, react-state systems-view 8,
      http-rest lessonMoves 18): decide whether to map them (only matters if the real progress.db has rows).
- [ ] archive.json: project-blog `replacedBy` → auth-flows (c08); apply c08 `ideaRenames` (2).
- [ ] web-a11y-html lessons not ported (landmarks/headings, tables, contrast/auditing): note in final report.
- [ ] Re-run generate + validate for react-ts (a lesson title changed after c06's last validate).
- [ ] Check c08's 2 `ideaRenames` against api-integrations' retrieve of `auth-flows/web-attacks/ssrf-egress`; regenerate
      api-integrations after merging renames. 2 possibly-real survivors in c11 notes.
- [ ] content/key-ideas/background-jobs.json: 3 `laterCourses` lesson refs don't exist; c15.json lists the right ones.
- [ ] c12: apply 4 api-design idea renames + dropped `memoize-only-pure-and-costly` (check references across
      key-ideas files and projects/mocks); settle convention conflicts: express-api 400 vs house 422 for validation,
      fullstack-crud invalid-cursor restart (house conventions lesson is in crud-updates, c19a).
- [ ] c14: apply `stepDocLinks` map (47 links) in content/projects/ship-it step docs, empty the PENDING set in
      tools/validate-project.mjs, update ship-it `skills` + node-core / performance-caching key-ideas laterCourses
      (replacements in c14.json); then validate-project ship-it. Then archive 43/44/45 (c14.json entries).
- [ ] course-meta: courses 58–62 prerequisites `system-design-interview` → `design-leveling` (c17a); archive 54.
- [ ] task-api project.json: add lesson `/lesson/project-task-api/lists-tests/projects-ordering` to step
      `projects-ordering` (c18). 3 real untested gaps in read-codebase (fix-sorted-list, extend-task-sort).
- [ ] Full gate (PLAN.md §6 phase 3), then rv3 reviewers, fixes, README/HANDOFF/memory, final report to the user.
