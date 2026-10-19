# Wave 4 briefs (2026-10-15): finishing fixes

## COMMON

BootForge is at `C:\Users\Owner\Desktop\opusboot2` (Windows; the Bash tool is Git Bash, and PowerShell is also available). Courses are specs in `content/src/NN-<id>.course.mjs` plus module files in `content/src/NN-<id>/`. They compile with `node tools/generate.mjs --course <id>` and are verified with `node tools/validate.mjs --course <id>`. The validator runs every solution and requires EVERY code starter to fail its tests.

- FIRST read `content/CONTENT_GUIDE.md`, especially the hard rules and the "Concept skills" section at the end (vocabulary and `reviewOf` rules). Read `content/src/_lib.mjs`.
- Other agents edit other courses in parallel. Only edit your own course files. Always pass `--course <id>`.
- Do not edit `tools/`, `server/`, `client/`, `tests/`, `shared/`, `_lib.mjs`, or other courses. No git.
- Use your own subfolder of the scratchpad for helper scripts, because the scratchpad is shared.
- **Main task: designated review alternates.** Every difficulty-3 exercise in your course(s) must have exactly one other exercise in the same course whose `reviewOf` is the challenge's full id (`<courseId>/<moduleId>/<lessonId>/<slug>`).
  - The alternate must change the context, requirements or failure scenario meaningfully while exercising overlapping skills.
  - Prefer an existing distinct d2/d3 exercise in the same lesson that has no `reviewOf` yet. Each exercise can carry only one `reviewOf`.
  - If none fits, author a new exercise (difficulty 2 or 3) following all the rules: tests, a starter that fails, a solution that passes, an explanation, 1–3 hints, and skills.
  - A new d3 exercise needs its own alternate too, so prefer d2 for new alternates.
  - Use this snippet to list the d3 exercises with no alternate:

    ```
    node -e "const c=require('./content/build/<id>.json');const all=c.modules.flatMap(m=>m.lessons.flatMap(l=>l.exercises));const r=new Set(all.map(e=>e.reviewOf).filter(Boolean));console.log(all.filter(e=>e.difficulty===3&&!r.has(e.id)).map(e=>e.id))"
    ```

    The list must be empty when you finish.
- **Secondary task: vocabulary tags (courses 17–24 only).** These courses predate the shared vocabulary. Where an exercise genuinely practices a vocabulary concept, add that id alongside its existing course-specific ids (max 2 vocabulary ids per exercise; keep the existing ids). Examples: `crud-validation`, `data-transformation`, `immutability`, `closures`, `higher-order-functions`, `error-handling`, `sql-joins`, `sql-aggregation`, `sql-transactions`, `schema-design`, `injection-defense`, `authorization`, `tokens`, `testing`, `recursion`, `memoization`, `pagination`, `idempotency`, `error-contracts`, `http-semantics`, `regex-basics`, `timestamps`, `date-math`. Don't over-tag.
- Loop generate and validate for each of your courses until both exit 0. Report: d3 count, alternates added (reused vs new), vocabulary tags added, files changed, and any problems.

## Agent 1 — 17 regex-text (15 missing) + 16 engineering-practice (3 missing)
For engineering-practice, the missing ones are the last exercise of three `reviewOf` chains: `review-payment-webhook`, `investigate-inventory-drift` and `project-knowledge-base`. They are written (`writtenEx`) d3 exercises.
- Give each a new alternate scenario of the same format with an overlapping skill and `reviewOf` pointing at it. Use difficulty 2 so it does not need its own alternate (`writtenEx` defaults to 3, so set `difficulty: 2` explicitly).
- Each needs a real diff or incident timeline, 4–6 rubric items, and a model answer over 100 characters.
- Keep `tests/content-schema.test.mjs` "engineering practice" passing: the first two exercises of each format keep their pairing. Run `npx vitest run tests/content-schema.test.mjs -t "engineering practice"`.

## Agent 2 — 18 algorithms (13 missing)

## Agent 3 — 19 testing-quality (13 missing)

## Agent 4 — 20 security-auth (10 missing) + 22 dates-formatting (10 missing)

## Agent 5 — 21 sql-advanced (12 missing)
Real in-memory `node:sqlite` is allowed. In output snippets, call `process.removeAllListeners('warning')` before `await import('node:sqlite')`; otherwise the experimental warning on stderr fails AUTO capture.

## Agent 6 — 23 functional-patterns (13 missing)

## Agent 7 — 24 api-design (13 missing) + refresh the `report/` docs
After the course work, update `report/README.md`, `report/01-content-inventory.md` and `report/02-learning-path.md` to reflect the current curriculum.
- Measure numbers from `content/build/*.json` with a script; don't guess. Courses 23–28 may be mid-edit by other agents, so measure at the end and say when you measured.
- The current state:
  - 28 courses. 1–16 are the core path; 17–28 are electives: regex-text, algorithms, testing-quality, security-auth, sql-advanced, dates-formatting, functional-patterns, api-design, performance-caching, design-patterns, realtime-events, web-a11y-html.
  - Warmup-bridge lessons open courses 2–15.
  - Concept skills are shared across courses.
  - Engineering-practice has 40 exercises.
- In 02, add an elective section explaining where each of courses 17–28 fits: its prerequisites and when to interleave it.
- In `report/03-improvements-spaced-repetition.md`, add a short "Status (2026-10-15)" section at the top. It should say that recs 1–6 and 11–13 are implemented in `server/learning.ts` and `server/insights.ts` (lesson-level and concept reviews never pulling from later courses, the quiz/output probe bonus, jitter, daily review mode, +5 review XP, miss-reason tags, weak skills), and that recs 7–10 were done as content (test-writing drills in courses 2–5, warmup bridges, Engineering Practice expanded to 40, written checkpoints in 10, 11 and 13). Keep the rest of the doc as history.
- Keep the docs factual and concise.
