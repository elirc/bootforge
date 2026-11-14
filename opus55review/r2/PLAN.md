# Wave 15, round 2: plan

Orchestrator plan, 2026-11-13. Inputs: `elihandoff/HANDOFF.md` (wave-15 block), `opus55review/README.md`,
`impl/BRIEF.md`, `impl/BATCH2.md`, the batch-1 notes, `impl/repair.md`, and the three round-2 reviews
(`rv-engine.md`, `rv-reinforce-a.md` with `key-ideas-a.json`, `rv-reinforce-b.md` with `key-ideas-b.json`).
Briefs are in `r2/briefs/`; launch order is in `r2/WAVES.md`. Nothing here edits app code or content.

## 1. Verdict

The batch-1 pieces work one by one, and the repair agent left every changed course valid. Three things stand
between the tree and a landing:

1. **The daily loop does not hold together.** The guided session serves one re-code a day against about six
   created, then says "done" over the backlog; the full test suite and the smoke check are red (RE-01 to RE-05).
2. **Reinforcement is accidental.** Only 2% of the key ideas in courses 1–35 get a spaced non-code check, 78
   ideas in 36–69 are never asked for again, and the popular mechanisms (retry, idempotency, cursor pagination)
   are re-taught in 15–30 courses and retrieved in none. The fix is mostly engine and data, not more items.
3. **Batch 2 is half done.** Eighteen content groups are open, none of the interrupted ones wrote goals or
   archive entries, and three merges have no archive entry.

So the order is: fix the loop and build the reinforcement engine first, then run the content groups with the
key-idea work folded into each, then integrate, gate, and review adversarially. Nothing is committed until the
user says "land".

## 2. Phases

| Phase | Wave | Agents | Contents |
|---|---|---|---|
| 1a | 1 | x1, k1, pj1, pj2 | RE fixes; key ideas as data, pure core, tool, validator gate; project fixes and new steps |
| 1b | 2–3 | k2, then k3 + k4 | Idea FSRS items and credit; `/skills` page and cards; checkpoint, course-review and warm-up generation and the session slot |
| 2 | 2–5 | 21 content agents | BATCH2 leftovers + key ideas, checkpoints and warm-ups per course + the gap lessons |
| 3 | 6 | lead | Merge shared data, regenerate, full gates, screenshots |
| 4 | 7 | rv3 (3 reviewers), then fix agents | Adversarial review, fixes, re-gate |

### Phase 1: engine

**RE fixes (x1, pj1).** x1 takes RE-01, RE-02, RE-04 to RE-15 except the Projects page; pj1 takes RE-03 (the
`bf init` / `.gitignore` hang, which repair did not see and rv-engine did, so pj1 reproduces it first) and the
Projects order and locked state from RE-15.

**Reinforcement engine (k1 → k2 → k3 + k4).** The joint spec in `rv-reinforce-a.md` section 4 is the design. I
changed four things to make it buildable by parallel agents:

- **One data file per course**, `content/key-ideas/<courseId>.json`, not one 400 KB file. Twenty-one content
  agents can then author ideas without ever sharing a file. k1 writes machine-cleaned seeds from the reviewers'
  JSON to `content/key-ideas/_seed/`; the loader ignores names that start with `_`; a content agent promotes a
  seed to a live file once it is true for the course.
- **No `--sync` step.** Retrieval sites are derived at load time from `retrieves` on exercises and `keyIdeas` on
  project steps and mock cases. An agent never writes into another course's ideas file.
- **Generated sets are not lessons.** Checkpoints, course reviews and warm-ups are built on request by pure
  functions and played through the existing session playlist. The build JSON and `lessonKind` do not change.
- **A course without an ideas file behaves exactly as today.** The feature switches on course by course as
  content agents deliver, so the engine can land before the content and nothing breaks in between.

Split of work: k1 builds everything pure and shared (shapes in `shared/types.ts`, `server/ideas-core.mjs` with
`indexIdeas`, `ideaErrors`, `serveIdea`, `checkpointSet`, `courseReviewSet`, `warmupSet`, `ideaStateOf`;
`tools/key-ideas.mjs`; the validator hook; `retrieve()` in `_lib.mjs`; the low-side tell flag repair asked for).
k2 puts ideas into the scheduler (kind `'idea'`, retention and retirement by priority, rotation, suppression of
the `check-once` items that ideas replace, credit from projects and mocks, states, the skills API, weakest key
ideas). k4 adds the runs table, the three set routes, the pass rules, the session slot and the new
`skill-<course>` milestone. k3 builds the client: idea cards on course and lesson pages, `/skills`, the
generated-set playlists, the Today line.

### Phase 2: content

Each brief is one agent-session and owns a disjoint set of course folders. Foundations go first (wave 2),
because every later course retrieves their ideas.

| Wave | Brief | Courses | From BATCH2 |
|---|---|---|---|
| 2 | c01 | 1–5 | c01 + reinforcement for c02's finished 4–5 |
| 2 | c03 | 6–7 | c03 |
| 2 | c04 | 8–9 | c04 |
| 2 | c05 | 10–11 | c05 |
| 2 | c07r | 15–16 | new round on c07's finished courses |
| 3 | c06 | 12–14, 37 (archive 36) | c06 + c10 |
| 3 | c08 | 38, 34, 35 (archive 20, 28) | c08 + c09 |
| 3 | c11 | 40, 41, 42 (archive 27) | c11 |
| 3 | c12 | 21, 24, 25, 39 | c12 |
| 4 | c13a | 19, 46 | c13, first half |
| 4 | c13b | 22, 17 (archive 33) | c13, second half |
| 4 | c14 | new 70 `ship-it-concepts` (archive 43–45) | c14 |
| 4 | c15 | 29, 31 | c15 |
| 4 | c16a | 62 case library (archive 30, 32) | c16, courses |
| 4 | c19b | 66–69, `_reading.mjs` | c19, reading track |
| 5 | c16b | 61, `content/mocks/**` | c16, follow-ups and mock cases |
| 5 | c17a | 55 (absorbs 54), 56, 57 | c17, first half |
| 5 | c17b | 58 (absorbs 60), 59, new 71 | c17, second half |
| 5 | c18 | 51, 52, 47, new 72 (archive 53, 48, 50) | c18 |
| 5 | c19a | 63–65, `_crud.mjs` | c19, CRUD craft |
| 5 | c20 | new 73 `ai-assisted-dev` | c20 |

Why the merges and splits: repair shows c06, c08, c09 and c10 are mostly done, so they pair up (React; security
with browser and forms). c13, c16, c17 and c19 were each two sessions of work even before the reinforcement
tasks, so they split along file boundaries. c02 and c07 are done but still need key ideas, hub-owner coverage
and gap lessons, hence c01's wider range and the new c07r.

### Phase 3: lead integration

1. Merge every `impl/*.json`: `meta` → `course-meta.json`; `archive` → `archive.json` (expect entries for
   security-auth, web-a11y-html, client-state, design-patterns, realtime-events, css-layout, 30, 32, 43–45, 48,
   50, 53, 54, 60); `paths` → `shared/tracks.ts`; `guide` → `CONTENT_GUIDE.md`; `readme` → `README.md`;
   apply `ideaRenames` across the ideas files and `project.json` / mock `keyIdeas`.
2. `shared/tracks.ts`: tracks for new courses 70–73; the interview path (C R9); **Browser & DOM first in the
   frontend lane** of `CORE_PHASES` (spec 4.9). That adds a course to the core path: report the new core hours
   to the user with the landing summary.
3. Delete `content/key-ideas/_seed/` once `--audit` shows no live file points into it.
4. Regenerate every course (about 40 builds still predate the batch-1 helpers), then run the gates in section 6.
5. Update `README.md` (features, curriculum table, totals), `elihandoff/HANDOFF.md` and memory.

### Phase 4: adversarial review

Three read-only Opus reviewers from `briefs/rv3.md` (engine hands-on with a moved clock; key-idea truth and
content sampling; projects, mocks and design track). The lead groups P1/P2 findings by file ownership into at
most six fix agents, re-runs the phase-3 gate, and stops for the user's "land".

## 3. Dependencies

- **x1 → k2 → k4**: all three edit `server/learning.ts`, `path.ts` or `db.ts`, so they run in consecutive waves,
  never together.
- **k1 → every content agent**: the file shape, `retrieve()`, the seeds and the gate tool. Content does not
  depend on k2, k3 or k4.
- **k1 → k2, k3, k4**: the shared types and the pure set builders. **k2 → k3, k4**: routes and exports.
  k3 and k4 run together against a contract frozen in their briefs.
- **pj1 → k2** through one decoupled hook (`onStepPassed` in `server/projects.ts`); k2 never edits that file.
- **Wave 2 content → later content**: owner ideas of courses 1–16. Cross-wave references use seed ids, which
  agents may not rename without recording it, so a later agent is never blocked by an unfinished earlier one.
- **pj2 → c14** (hand-over of the `lessons` field of ship-it's `project.json`) and **pj2 → c18** (step ids).
- **c16a → c16b** (the mock build extracts fields from course 62) and **k2 → c16b** (`keyIdeas` on cases).
- **c19b → c20** (`_reading.mjs`), **c15 → c17b** (PR-review prompts of 29 and 31).
- Archived source courses (20, 26, 27, 28, 30, 32, 33, 36, 43–45, 48, 50, 53, 54, 60) are read-only for
  everyone: merges copy from them, nobody edits them.

## 4. How the content groups change

Every content brief now carries two standard passes and a group section.

**Standard course pass** (BATCH2's list, tightened): findings, tells with no OVER and no LOW, mutation
survivors and NO_MUTATE warnings, the core shape with an explain-back, lab cleanup, and at least one new-format
item marked core per module (rv-engine found that none of the new formats is core anywhere).

**Standard reinforcement pass**, new:

1. **Key ideas as data.** Promote the seed to `content/key-ideas/<course>.json`: 3–5 ideas per teaching module,
   real exercise ids with a core item first, priority-1 exercises checked by eye.
2. **Checkpoints.** Not authored as lessons: the agent makes them buildable. Every priority-1 idea has a core
   item (core code for patterns), every idea has two servable non-written items, every module has four, and
   `tools/key-ideas.mjs --checkpoint` must print five items for each module, `--course-review` eight to ten.
3. **Warm-ups and the owner rule.** Each mechanism has one owner lesson (table in every brief). A later lesson
   opens with one or two `retrieve('<ideaId>', exercise)` items and a two-sentence recap, then teaches only the
   new angle. Existing `warmup-bridge` items are wrapped the same way. Each brief has a "Retrieve here" list
   drawn from the reviewers' per-course tables.
4. **Explain-backs name an idea**, and their rubric includes its `why`, which makes them reviewable as
   self-check cards.

**Gap work** from the two reinforce reviews is assigned to the owning brief: all 16 lessons of rv-a section 3
(c01, c03, c04, c05, c06, c07r, c08, c12, c15), and from rv-b section 3 the multi-tenancy lesson (c19a, with
a short section in c17b), the three mid-level mock cases (c16b), "Review your own design" (c17b), the incident
replay (c13a), the timed mixed set (c18) and the project-story builder (c17a). The project gaps go to pj1
(inventory-api `alerts-outbox`, `supplier-webhooks`) and pj2 (task-api session-rotation check and
`projects-ordering`, ship-it `zero-downtime-migration`), together with the 33 stale lesson links (pj1: 8,
pj2: 3, c14: 22 once course 70 exists) and a link gate in `validate-project`.

## 5. Cut or deferred

| Item | Decision | Why |
|---|---|---|
| Any LLM feature in the app (README §6 item 7) | Cut | User decision. The LLM-features lessons in c11 and the AI course in c20 are content against deterministic fakes. |
| React 19 / Express 5 grader, new packages | Cut | User decision; taught as concepts. |
| Server bind change (README §1 item 10) | Not done | User decision. |
| task-api "Attachments" step, task-web step for projects | Deferred | Each new step costs one to two validate-project cycles of 8–20 minutes; pj2 already has three. files-streams keeps a gap in project coverage. |
| expenses-web project | Deferred | task-web replaces course 50; a second web project adds little reinforcement per hour. |
| Ideas whose only home is a project (11 in rv-b) | Mapped or dropped | They have no owner lesson or servable item, so they cannot be scheduled; pj agents map each to the closest course idea and list the rest. |
| Mock reveal grouped by idea, missed senior deltas into remediation, per-idea spaced re-attempts, follow-ups rotated by weakest idea | Deferred | Needs the idea data on all cases first (c16b delivers it in the last content wave). Mock rubric ticks do credit ideas now. |
| "Before you start" recall as generated questions on project steps; step unlock by ideas taught | Reduced | Step docs get a static three-line recall list with owner-lesson links; the generated version needs UI on the Projects page. |
| Project-story builder pre-filled from `bf log`; a planted-flaw diagram generated from the learner's endpoints | Reduced | Written items where the learner pastes or grades their own artefact; no engine work. |
| `outcomes` mapping on ideas; transfer as a gate for the `skill-<course>` milestone | Deferred | Marked open in the spec; transfer is shown as a badge. |
| `tools/key-ideas.mjs --suggest`, `--sync` | Cut | The seeds are a one-off; sites are derived at load time. |
| Aliases for renamed ideas | Supported, not populated | No learner has idea items yet; renames are applied by the lead from `ideaRenames`. |
| Courses deleted | Never | Cut and merged courses get archive entries only. |

## 6. Gates

| Phase | Gate |
|---|---|
| 1a (after wave 1) | `npm run typecheck` clean. `npx vitest run tests/path.test.mjs tests/learning.test.mjs tests/ideas-core.test.mjs` all pass. `npm run build` and `npm run smoke` with no ✗ (RE-04). x1's notes show RE-01, RE-02, RE-05 with a named test each. Seeds exist for every active and planned course; `node tools/key-ideas.mjs --check --course async-js` prints "Key ideas valid. ✓". **Wave 2 does not start until the x1 and k1 parts are green.** The project parts (`tests/projects.test.mjs`, `validate-project` valid for every changed project) may finish during wave 2 and must be green before wave 3. |
| 1b (after wave 3) | Typecheck; `npx vitest run tests/ideas.test.mjs tests/generated.test.mjs tests/learning.test.mjs tests/path.test.mjs tests/mock.test.mjs`; with no ideas files the app behaves as before (k3's acceptance); a checkpoint run works end to end on a scratch server for a wave-2 course. |
| 2 (each content agent) | Per owned course: generate → "All content valid. ✓" → tells with no OVER/LOW → mutation survivors recorded → "Key ideas valid. ✓" → a checkpoint builds for every module. Notes and JSON written. The lead does not start a wave until the previous wave's agents have reported, and re-launches a stalled agent with its own brief plus its partial notes. |
| 3 (lead) | Typecheck; the full `npx vitest run`; `npm run build`; `npm run smoke`; full `node tools/validate.mjs --strict-tells --strict-ideas`; `node tools/tells.mjs` with no OVER; `node tools/key-ideas.mjs --audit --strict` with zero unknown ids and every priority-1 idea holding a core item and a later retrieval site; `node tools/validate-project.mjs` for all four projects; no project link into an archived course; scratch-server screenshots of Today, a lesson with an ideas card, `/skills`, a checkpoint run, `/mock`, `/archive`, Projects and Progress at 1280×800 and 390×844 in both themes with no horizontal overflow. |
| 4 (review) | Each rv3 report says "land" or "land after fixes"; every P1 fixed and re-verified; the phase-3 gate re-run. Then wait for the user's "land". |

## 7. Risks

- **k3 and k4 in the same wave.** They share a contract, not files. If k4 has to change a shape it must write
  it at the top of its notes at once; the lead relays it.
- **Seed drift.** Exercise ids in courses 1–14, 20, 34, 35 changed after the reviewers built their JSON. The
  content agent, not k1, makes each file true; the per-course gate catches unknown ids.
- **Core-path time.** Generated sets add about 12 hours gross to 195; removing `check-once` items and turning
  about 60 re-teach lessons into retrieval openers gives most of it back. rv3-engine measures the real daily load.
