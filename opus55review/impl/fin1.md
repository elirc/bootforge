# fin1: house-convention alignment, final merge, phase-3 gate

Agent fin1, 2026-11-14. Only agent running; heavy commands one at a time. Nothing committed; no git that changes refs,
the index or the stash (the "before" snapshot was read with `git archive refs/backups/wave15-phase0 … | tar -x` into
scratch). Scratch: `%TEMP%\claude\…\scratchpad\fin1\` (pre-edit backups in `backup/`, scripts `fix47.mjs`,
`fixweb.mjs`, `totals.mjs`, `validate-all.sh`; logs `val/`, `ideas/`, `proj-*.txt`, `vitest-all.txt`, `tells.txt`).

## 1. House convention: field errors are 422 (xc1 follow-ups)

Rule (crud-updates `house-conventions`): **422 `validation_failed`** when the body was read and a field breaks a rule;
**400** when the request cannot be read (malformed id, query value or cursor that does not parse, a body that is not
an object, bad JSON). Exercise ids unchanged (slugs untouched; only statuses, text, tests and one mutant name).

- **Course 47 `project-task-api`** (54 exact replacements, script `fix47.mjs`, plus 2 edits):
  - handlers: create-read lesson gains one paragraph on 400 vs 422 linking House API Conventions; `worked-create-handler`
    (options swapped to 422 / 400 distractor), `send-error`, `create-task-handler`, `signup-handler`, the patch
    pipeline comment, `worked-patch-order`, `match-task-statuses`, `patch-handler` (validation step → 422; test renamed
    "400, 428, 422 and 404"), `bulk-complete-handler` (ids rule → 422), `quiz-404-vs-405` distractor, `to-http-error`
    table (`validation_failed` 422).
  - shape.mjs explains/rubrics (collect-errors, create-response, unhappy-tests, transition table), the retrieve
    quiz option, and the `make-app` added case (a thrown 4xx now uses `invalid_id`, still 400).
  - practice-lab: `card-result-shape`, `parsons-create-handler`, `spot-leaky-500` table, `match-error-codes`,
    `worked-trace-create`.
  - lists-tests `test-create-handler`: the reference answers 422; the mutant is now `invalid-400`
    ("catches 400 instead of 422").
  - auth-ownership `share-handler`: bad role and sharing with yourself → 422.
  - `content/key-ideas/project-task-api.json`: domain-model/validation ("one 422 response"), api-tests idea
    ("422 field errors").
- **task-web** (14 replacements, `fixweb.mjs`): `checks/_fake-api.mjs` (signup email/password, create title rules,
  PATCH version/title/status → 422; query, cursor and non-object body stay 400), `checks/03-create.test.mjs`
  (test "a 422 from the server is shown on the field it names", failNext status 422),
  `solutions/09-tests/test/fake-api.mjs`, `solutions/03-create/src/NewTaskForm.jsx` comment, `steps/03-create.md`
  (recall line, server-error paragraph, acceptance line) and `steps/05-edit.md`.
- **crud-updates** `conventions.mjs`: removed the "Task API: lesson pack drills, and the fake API of the Task tracker
  web app" row from the deviation table.
- Regenerated: project-task-api (178 ex), crud-updates (132 ex); both "All content valid. ✓", "Key ideas valid. ✓",
  tells clean.

## 2. Merge

`node tools/merge-impl.mjs --write`: 37 sources (all agents incl. c19b, c20, xc1). course-meta: 73 courses, 661 lesson
goals (7 stale ts-basics/ts-apps goals dropped); archive unchanged at 19. CONTENT_GUIDE marker block regenerated.
`--stale`: no stale builds.

- **c20**: `ai-assisted-dev` summary, 5 outcomes, prerequisites (fullstack-crud, testing-quality, auth-flows,
  read-node, read-codebase) and 7 lesson goals are in course-meta.json.
- **shared/tracks.ts** (hand edit from c20's `paths`): PATHS.read = read-js, read-ts, read-react, read-node,
  debugging-craft, read-codebase, **ai-assisted-dev**; help text adds "then reviewing assistant-written code".
- **Archive**: all 16 planned entries present (security-auth 20, design-patterns 26, realtime-events 27,
  web-a11y-html 28, 30, 32, css-layout 33, client-state 36, 43–45, 48, 50, 53, 54, 60) plus the older algorithms,
  functional-patterns, project-blog. Every entry has a reason and a date; css-layout has no `replacedBy` (by design).

GATE_PLACEHOLDER
