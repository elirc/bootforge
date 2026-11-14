# rv3: final adversarial review (three reviewers, read-only)

Read `opus55review/impl/BRIEF.md` first (user decisions and the scratch-server rules; the editing rules do not
apply, because you edit nothing). Launch three Opus reviewers from this brief after the lead's integration gate is
green (wave 6 in `WAVES.md`). Each writes one report, `opus55review/r3/<id>.md`, and nothing else in the repo.

| Id | Lens | Scratch ports |
|---|---|---|
| `rv3-engine` | Hands-on learner: the daily loop with key ideas | 8471 (server), 9571 (Chrome) |
| `rv3-content` | Assessment designer: are the key ideas true and tested | 8472 |
| `rv3-projects` | Hiring manager: projects, mocks, design track | 8473 |

## Inputs for all three
- `opus55review/r2/PLAN.md` (what was promised, what was cut), `rv-engine.md` (the previous findings and the
  method: scratch server, a `Date` offset preloaded with `--import`, state seeded only through the real API).
- `opus55review/impl/*.md` of this wave: x1, k1, k2, k3, k4, pj1, pj2 and every content agent.

## rv3-engine
1. Repeat rv-engine's returning-learner run (day 0, 1, 8, 35) on the real content. Confirm RE-01 to RE-05 are
   fixed by observation, not by reading the tests.
2. Key ideas end to end: an idea item appears the day after its owner lesson; two reviews of one idea serve
   different exercises; mapped quizzes leave no `check-once` rows; a module checkpoint is offered the next day,
   holds 5 items of three kinds, fails at 3/5 and re-queues the failed ideas; a course review after 3 days;
   a warm-up skip when everything is mastered; `/skills` states agree with the queue; one project step pass and
   one mock rubric tick set "transferred".
3. Load: after 30 simulated days at one lesson a day, how many items are due per day, and does the session
   still fit the profile minutes? Report the numbers.
4. A database from before this wave and an old export both open with nothing lost.
5. Every new screen at 1280×800 and 390×844, dark and light: no horizontal overflow, keyboard reachable.
6. `npm run typecheck`, the full `npx vitest run`, `npm run build`, `npm run smoke`: report exact counts.

## rv3-content
1. `node tools/key-ideas.mjs --audit --strict`: report the table, and compare it with section 2 of
   `rv-reinforce-a.md` and `rv-reinforce-b.md` (never retrieved, optional-only, no core test, re-taught).
2. Sample 60 priority-1 ideas across all tracks (at least 3 per content agent). For each: does `exercises[0]`
   test the idea as worded; can the item be passed without the idea; do the retrieval items retrieve or re-teach?
3. Print 20 checkpoints and 6 course reviews with the tool. Judge them as a learner would: variety, leaks of
   later material, items that are trivia.
4. The owner rule: for retry, idempotency, cursor pagination, rows → DTO, state machines and validation, list
   every lesson that still teaches the mechanism from scratch.
5. Tells (`node tools/tells.mjs`, OVER and LOW), mutation survivors (`impl/mutants/SUMMARY.md`), and whether the
   new formats are core anywhere.
6. Merged and archived courses: is anything lost that the archive reason claims is covered? Check security-auth,
   web-a11y-html, client-state, realtime-events and 43–45 item by item at lesson level.
7. Grade 15 new-lesson items wrong and then right on a scratch server (the gap lessons of rv-a section 3).

## rv3-projects
1. `node tools/validate-project.mjs --project <id> --scratch <dir>` for all four; report times and step-9 scores.
2. Work the new steps as a learner would, from the step doc alone (inventory-api `alerts-outbox` and
   `supplier-webhooks`, task-api `projects-ordering`, ship-it `zero-downtime-migration`): is the doc enough, are
   the failures readable, can a plausible wrong solution pass? Try three wrong solutions per step.
3. Every lesson link in the four `project.json` files resolves to a live, non-archived lesson; every `keyIdeas`
   id exists.
4. Mock mode: run one senior case and one of the three mid-level cases at 25 minutes; check that hidden
   requirements stay hidden, that key ideas are credited, and that the mid-level cases use the house conventions.
5. The case library and the design courses: is a written, diagram or mock item core in every lesson; are
   answer outlines out of the lesson text (C-05)?
6. The four new courses (ship-it-concepts, critique-design, read-codebase, ai-assisted-dev): one module each,
   read as a hiring manager. What would you cut?

## Report format (each reviewer)
- A verdict of five lines or fewer: land, land after fixes, or do not land.
- Findings with an id (`R3E-01`, `R3C-01`, `R3P-01`), priority P1–P3, evidence (file:line, command output,
  screenshot path), and a fix with a size (S/M/L) and the owning files.
- A ranked fix list at the end. P1 = wrong content, a red gate, lost learner data, or a broken daily loop.

## After the reports
The lead groups P1 and P2 findings by file ownership into at most 6 fix agents, each with BRIEF.md plus its
finding ids as the task list, then re-runs the phase-4 gate. P3 findings go into `elihandoff/HANDOFF.md`.

## Rules
- Stop every server and browser by PID. Never touch `data/progress.db`. Never run git outside the repo.
- Final message to the lead: at most 200 words: verdict, counts of P1/P2/P3, the top three fixes.
