# Wave 15, round 2: launch order

At most 6 agents at once. Every agent gets `opus55review/impl/BRIEF.md` plus its brief in `opus55review/r2/briefs/`.
A wave starts only when the conditions in its "Before" line hold. If an agent stalls, re-launch it with the same
brief and tell it to read its own partial notes and `git status` for its files first.

## Wave 1: engine base and projects (4 agents)

Before: the repair agent has finished (confirmed by the lead; `impl/repair.md`).

| Agent | Brief | Port | Owns (summary) |
|---|---|---|---|
| x1 | `x1.md` | 8411 | RE fixes: `server/path.ts`, `learning.ts`, `insights.ts`, `db.ts`, smoke, most client pages |
| k1 | `k1.md` | 8412 | `content/key-ideas/_seed`, `server/ideas-core.mjs`, `tools/key-ideas.mjs`, `validate.mjs`, `tells.mjs`, `_lib.mjs` |
| pj1 | `pj1.md` | 8413 | inventory-api, `tools/bf.mjs`, `validate-project.mjs`, `tests/projects.test.mjs`, `server/projects.ts`, Projects page |
| pj2 | `pj2.md` | 8414 | task-api, task-web, ship-it |

Gate after the wave: PLAN.md section 6, phase 1a. pj1 and pj2 may still be validating their second new step when
x1 and k1 finish; wave 2 needs only x1 and k1, so start it and let the project agents take two of its six slots
(launch four wave-2 agents first and the remaining two as the project agents report).

## Wave 2: idea engine and foundations content (6 agents)

Before: x1 and k1 finished and the phase-1a gate is green; `impl/x1.md` and `impl/k1.md` exist.

| Agent | Brief | Port | Owns |
|---|---|---|---|
| k2 | `k2.md` | 8421 | `server/scheduler.ts`, `learning.ts`, `db.ts`, `content.ts`, `ideas.ts`, `mock.ts`, `mock-core.mjs` |
| c01 | `c01.md` | 8441 | courses 1–5 |
| c03 | `c03.md` | 8442 | courses 6–7 |
| c04 | `c04.md` | 8443 | courses 8–9 |
| c05 | `c05.md` | 8444 | courses 10–11 |
| c07r | `c07r.md` | 8445 | courses 15–16 |

## Wave 3: generated sets, client, and backend/frontend electives (6 agents)

Before: k2 finished (`impl/k2.md` with route payloads); wave-2 content agents reported; pj1 finished
(`onStepPassed` exists).

| Agent | Brief | Port | Owns |
|---|---|---|---|
| k4 | `k4.md` | 8432 | `server/path.ts`, `learning-routes.ts`, `db.ts`, `insights.ts`, `ideas.ts`, smoke |
| k3 | `k3.md` | 8431 | client pages, new `KeySkillsPage.tsx`; the only agent that builds the client |
| c06 | `c06.md` | 8446 | courses 12–14, 37; archives 36 |
| c08 | `c08.md` | 8447 | courses 38, 34, 35; archives 20, 28 |
| c11 | `c11.md` | 8448 | courses 40, 41, 42; archives 27 |
| c12 | `c12.md` | 8449 | courses 21, 24, 25, 39 |

Gate after k3 and k4: PLAN.md section 6, phase 1b.

## Wave 4: electives, design core, reading track (6 agents)

Before: wave-3 content agents reported; pj2 finished (c14 takes over the `lessons` arrays of ship-it's
`project.json`).

| Agent | Brief | Port | Owns |
|---|---|---|---|
| c13a | `c13a.md` | 8450 | courses 19, 46 |
| c13b | `c13b.md` | 8451 | courses 22, 17; archives 33 |
| c14 | `c14.md` | 8452 | new course 70 `ship-it-concepts`; archives 43–45; ship-it project links |
| c15 | `c15.md` | 8453 | courses 29, 31 |
| c16a | `c16a.md` | 8454 | course 62 (case library); archives 30, 32 |
| c19b | `c19b.md` | 8455 | courses 66–69, `_reading.mjs` |

## Wave 5: design electives, interview, CRUD craft, AI course (6 agents)

Before: wave-4 agents reported, in particular c16a (for c16b), c19b (for c20), c15 (for c17b), c13b (date idea
ids for c19a).

| Agent | Brief | Port | Owns |
|---|---|---|---|
| c16b | `c16b.md` | 8456 | course 61, `content/mocks/**` |
| c17a | `c17a.md` | 8457 | courses 55, 56, 57; archives 54 |
| c17b | `c17b.md` | 8458 | courses 58, 59, new 71 `critique-design`; archives 60 |
| c18 | `c18.md` | 8459 | courses 51, 52, 47, new 72 `read-codebase`; archives 53, 48, 50 |
| c19a | `c19a.md` | 8460 | courses 63–65, `_crud.mjs` |
| c20 | `c20.md` | 8461 | new course 73 `ai-assisted-dev` |

## Wave 6: lead integration (no agents)

Before: every agent above has written its notes and JSON. Steps and gate: PLAN.md section 2 "Phase 3" and
section 6 "phase 3". One process at a time for the full validate, the full test run and the four
`validate-project` runs.

## Wave 7: adversarial review, then fixes

Before: the phase-3 gate is green.

1. Three read-only reviewers from `rv3.md`: `rv3-engine` (ports 8471, 9571), `rv3-content` (8472),
   `rv3-projects` (8473). Reports go to `opus55review/r3/`.
2. The lead groups P1/P2 findings by file ownership into at most 6 fix agents (BRIEF.md plus the finding ids).
3. Re-run the phase-3 gate. Update README, HANDOFF and memory. Stop and wait for the user's "land".

## File-ownership check across concurrent agents

- Wave 1: x1 (server engine, client pages except Projects), k1 (ideas core, tools, `_lib.mjs`), pj1
  (`server/projects.ts`, Projects page, bf tools, inventory-api), pj2 (three project folders). Additive files:
  `shared/types.ts` and `client/src/api.ts`, each agent in its own commented block.
- Waves 2–3: k2 then k4 hold the server engine files in turn; k3 holds the client; content agents hold only
  their course folders, builds and `content/key-ideas/<course>.json`.
- Waves 4–5: content only. `content/mocks/**` belongs to c16b alone; `_reading.mjs` to c19b, `_crud.mjs` to c19a,
  `11-sql-data/_sql.mjs` to c05. Archived source courses are read-only for everyone.
- Lead-only at all times: `content/course-meta.json`, `content/archive.json`, `content/CONTENT_GUIDE.md`,
  `README.md`, `elihandoff/HANDOFF.md`, `package.json`, and `shared/tracks.ts` apart from x1's METHODS edit.
