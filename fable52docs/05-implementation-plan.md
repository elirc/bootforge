# 05 — Implementation plan

Six phases. Each ends with the same gate and a handoff note. Phases 1–3 need no new dependencies and no
user decisions beyond those in the README; do them first and in order. Phases 4–6 are independent of each
other once phase 1 is in.

**Gate after every phase**

1. `npm run typecheck` clean.
2. `npm test`: everything passes except the known wave-11 failure (or everything, once the user has
   decided what to do with wave 11).
3. `node tools/generate.mjs --course <id>` + `node tools/validate.mjs --course <id> --concurrency 2` for
   every course whose spec or build changed; if the generator itself changed, every course, one at a time.
4. `npm run build`, `npm run smoke`.
5. Screenshots on a scratch server at 1280×800 and 390×844, dark and light, of every changed screen; no
   horizontal overflow (`document.documentElement.scrollWidth <= innerWidth`).
6. A status block at the top of `elihandoff/HANDOFF.md`; `README.md` updated if features changed.
7. No commit unless the user says "land it". Stage by path; leave wave-11 files alone.

Sizes: S = under half a day of focused work, M = about a day, L = several days.

---

## Phase 0 — Decisions and a clean baseline (S)

1. Ask the user the questions in the README ("Decisions the user has to make"), plus: should the server
   bind to localhost only (`04`, safety note)?
2. Act on the wave-11 answer. If the answer is "park it": create a branch or stash holding the WIP,
   restore the tree to `HEAD` (that also restores the four modified builds: `async-js`,
   `js-fundamentals`, `ts-apps`, `ts-basics`), and confirm `npm test` is fully green. Only with explicit
   approval.
3. Run `node fable52docs/content-audit.cjs` and save the output as the "before" numbers in the handoff.

## Phase 1 — Make the path finishable (M–L)

The biggest change in how the app feels, with no content rewritten.

| Order | Task | Spec | Size |
|---|---|---|---|
| 1.1 | `tier` in types, generator default rule, validator and schema-test rules, stats output | U1, E6.3 | M |
| 1.2 | Server: core counts in course/lesson payloads, achievements and course progress on core, review candidates prefer extras | U1 | M |
| 1.3 | Client: course page, lesson completion, progress bars, optional Practice Lab | U1 | M |
| 1.4 | Hand-tune core sets for courses 1–5; mark warm-up and systems-view lessons | C1 | M |
| 1.5 | Generator error for empty expected output | E6.4 | S |

Check: a scratch learner finishes lesson 1 of course 1 in 4–6 solves; the course bar reads "n" out of
roughly 80–130 core exercises rather than "n / 372"; a database seeded under the old scheme still renders.

## Phase 2 — The loop feels good (L)

| Order | Task | Spec | Size |
|---|---|---|---|
| 2.1 | Exercise rail with tiers, real titles in tooltips | U3.1 | M |
| 2.2 | Workspace: results dock, sticky actions, single scroll per column, resizable split | U3.2–U3.4 | L |
| 2.3 | Compact failing tests; pass banner with explanation up front | U4.1–U4.2 | M |
| 2.4 | Grade-response extras and toasts (level, goal, streak, badge), lesson-complete card | U4.3 | M |
| 2.5 | Keyboard shortcuts, focus mode, lesson 404 | U3.5–U3.7 | S |
| 2.6 | Title defaults in `_lib.mjs`, regenerate, uniqueness rule | C3, E6.2 | M |

Check: retake `p-quiz-pass` and `p-code-fail`; the criteria in U3 and U4 hold; a practice session still
works end to end.

## Phase 3 — Know what to do next (L)

| Order | Task | Spec | Size |
|---|---|---|---|
| 3.1 | `/api/today`, Today page, daily goal default and ring | U2 | M |
| 3.2 | Path page with core roadmap and track shelves; course `summary` fallback | U5 | M |
| 3.3 | Navigation merge, redirects, command-palette search, SVG icons | U7 | L |
| 3.4 | Profile, goal paths, onboarding | U6.1–U6.2 | M |
| 3.5 | Test-out: `lesson_status`, two-probe check, UI | U6.3 | M |
| 3.6 | Backup on start, export/import, settings | U9 | M |
| 3.7 | Course metadata (`summary`, `outcomes`, `prerequisites`) for all 69 courses | C4.1, E6.5 | M |

Check: the three scenarios in U2 and U6 "Done when"; every old URL redirects; a backup file appears on
first start of the day.

## Phase 4 — Content quality sweep (M–L, parallelizable by course)

Can run alongside phases 2–3 because it touches only `content/`.

| Order | Task | Spec | Size |
|---|---|---|---|
| 4.1 | Quiz length-tell fix, worst fifteen courses first, then the rest; turn the validator rule on | C2, E6.1 | L |
| 4.2 | Hand-tune core sets for the remaining core courses and tracks 63–69 | C1 | M |
| 4.3 | Lesson goals and "where you will see this" for courses 1–7 | C4.2–C4.3 | M |
| 4.4 | Trace visualizations in the ~20 listed core lessons | C9 | L |
| 4.5 | Hints for core code exercises | C10 | M |

If agents are used: one agent per course, `--course` on every command, `--concurrency 2`, at most eight
at once (memory), and an independent reviewer sampling each course. Brief them with the exact rules in C2;
"lengthen distractors meaningfully" needs examples or it produces padding.

## Phase 5 — Real TypeScript and real React (L)

Needs the dependency decision for React.

| Order | Task | Spec | Size |
|---|---|---|---|
| 5.1 | Type checker in the grader; report-only validator pass; fix or opt out; default on | E1.1–E1.3 | L |
| 5.2 | `typeEx` and type-level exercises in ts-basics, ts-apps | E1.4, C6 | L |
| 5.3 | Grade directories under `.tmp/grade`; `jsx`/`tsx` languages; jsdom + Testing Library runner | E2.1–E2.5 | L |
| 5.4 | Preview endpoint and iframe tab | E2.6 | M |
| 5.5 | React core exercises for courses 12, 13, then 14, 37, 68 | C5 | L |
| 5.6 | `httpEx` and real-HTTP core exercises for express-api | E3 | M |

Check: the "Done when" lists in E1–E3; grading latency before and after recorded in the handoff;
`tests/grade-core.test.mjs` extended.

## Phase 6 — Real projects (L)

| Order | Task | Spec | Size |
|---|---|---|---|
| 6.1 | Project format, `tools/bf.mjs`, tables, endpoints, validator `--project` | E4 | L |
| 6.2 | Projects UI | E4 | M |
| 6.3 | `task-api` project (10 steps, checks, solution) | C7.1 | L |
| 6.4 | `task-web` project | C7.2 | L |
| 6.5 | `ship-it` project | C7.3 | M |
| 6.6 | Ticket-format exercises in courses 15, 63–65 | C8 (E5 optional) | L |

Check: the clean-clone walkthrough in E4 "Done when"; each project's validator run passes.

## After that

Practice improvements (U8), remaining small fixes (U10), topic gaps (C11). Re-run the audit script and
record the "after" numbers.

---

## Risks and how to avoid them

- **Changing what "complete" means** (phase 1) silently changes achievements and stats for existing
  data. The real database is empty today, so the migration risk is low, but keep the old totals visible
  as "all exercises" and cover both in tests.
- **Regenerating every course** after a generator change is slow and memory-hungry. Do it one course at a
  time and diff the build JSON for a sample course to confirm only the intended fields changed.
- **Exercise ids are identity.** Title, tier and metadata changes are safe; id or slug changes orphan
  progress.
- **Type checking will fail some reference solutions.** That is expected; do the report-only pass first
  (E1.3) rather than discovering it in the validator gate.
- **jsdom in the grader** makes React grades slower and uses more memory; keep validator concurrency at 2
  and do not enable jsdom for non-React exercises.
- **Layout work in `ExercisePanel`** affects lessons, practice sessions and skill checks at once; test
  all three, at both widths.
- **Scope.** Phases 1–3 are the product. If time is short, stop after phase 3 and the quiz fix (4.1);
  that alone changes the app from an exercise bank into something to open every day.
