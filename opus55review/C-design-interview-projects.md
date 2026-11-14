# Reviewer C: system design, architecture, interview and simulated-project courses

Scope: courses 29–32, 47–54 and 55–62 (20 courses, 347 lessons, 3,979 exercises, 1,077 core), plus written grading (`shared/written.ts`, `server/learning.ts` `gradeWritten`, `server/tiers-core.mjs`). Lens: hiring manager and system-design interviewer. Date: 2026-11-12. Read-only; the only repo file written is this report.

## 1. Verdict

The facts are good and the drills are not. I spot-checked isolation levels, quorum math, fencing, CAP/PACELC, 2PC, consistent hashing, Little's law and the exactly-once claims across all 3,979 exercises. Course 57 in particular is accurate and nuanced, and I found one real error (C-01). The wave-10 "one owner per mechanism" discipline worked: text overlap between any two courses is negligible. The problem is what the app asks the learner to *do*. In the 13 design and interview courses, the 705 core exercises are 400 code drills, 149 quizzes and 156 spot/output/other items. None is a written answer, 9 are worked examples, and none involves a diagram, a timer or a follow-up. Most core code drills turn a fully specified formula or rule table from the prompt into a JS loop. They practise JavaScript with design nouns attached and leave out the judgment. The open-ended material that does teach design (170 written mocks with good model answers, the PR design reviews in 29–32, the follow-up gauntlets in 61–62) sits in the optional tier. A filler answer passes it (a probe with 90 characters of nonsense and every box ticked passed and earned 20 XP), while an honest mid-level answer fails it. The 62 mock lessons also print the hidden requirements and the answer outline in the lesson text *before* asking for the mock. So the suspicion is half right: there is little duplicated text, but there is heavy duplicated *structure*. Four courses each run their own case format (25 cases in all), and three teach the 45-minute framework. Recall formats teach the vocabulary, and the design skill gets no practice. The fix is mostly an engine and format change (core written/diagram items, a real mock mode, honest grading) plus consolidation from 20 courses to about 11, not more content.

### Scorecard

| # | Course | Core / total | Decision | Reason |
|---|---|---|---|---|
| 29 | system-design-fundamentals | 60 / 267 | **rewrite core** | Strong prose and correct numbers. Core is formula transcription (`qpsFromDau`, `bandwidth`). Promote its design-review writtens. |
| 30 | system-design-case-studies | 69 / 264 | **merge** → Case library | Classic cases (shortener, limiter, feed, chat, uploads, autocomplete, ledger) in a 4th distinct case format. |
| 31 | system-design-crud | 60 / 266 | **keep** | The most job-relevant design course for CRUD roles, with real SQLite drills (backfill, outbox, tenant scope). |
| 32 | system-design-crud-cases | 60 / 257 | **merge** → Case library | Excellent PR-review writtens. Concept cosine with 31 is 0.76. |
| 47 | project-task-api | 60 / 186 | **demote** to lesson pack | Already the reading list for the real `bf` task-api project (linked from its 10 steps). Not a project. |
| 48 | project-inventory | 50 / 175 | **rewrite** as real `bf` project | Good domain (ledger, reservations, CSV) with no real build. |
| 49 | project-blog | 50 / 176 | **cut** (salvage 3 lessons) | Least job-relevant (markdown renderer, RSS). Concept cosine 0.71 with 48. |
| 50 | project-expenses | 51 / 172 | **rewrite** as real React+API project | Simulates React with element trees although wave 14 added real React grading. |
| 51 | interview-coding | 55 / 188 | **keep**, add timed narrated mode | Solid pattern coverage. Only 2 slugs shared with 18 algorithms. |
| 52 | interview-concepts | 56 / 187 | **trim** | Useful rapid recall. The 12 "explain it" writtens should become a timed speaking drill. |
| 53 | code-reading | 50 / 189 | **merge** into the code-reading track | Tracing module duplicates 66. Strategy modules are unique. Id still collides with the track id. |
| 54 | system-design-interview | 57 / 190 | **merge** with 55 → "Design interview method" | Core drills such as `classifyRequirement` (keyword match) teach nothing. Fresh prompts → Case library. |
| 55 | design-leveling | 40 / 161 | **merge** into the 54 successor | Leveling prose is good. Toy scorer code (`scoreRound`, `lintAnswer`) adds nothing. |
| 56 | architecture-decisions | 54 / 196 | **keep, trim** | Decision content is strong. Rule-table code drills should become decision/critique items. |
| 57 | distributed-data | 60 / 201 | **keep** (senior elective) | Accurate and well caveated. The best depth course. |
| 58 | production-architecture | 59 / 194 | **merge** with 60 M2–M5, demote | Senior elective. Fine content, low interview frequency for CRUD mid roles. |
| 59 | security-architecture | 41 / 168 | **demote, trim** | Senior elective. JSON-diagram analyzers are reusable for a diagram grader. |
| 60 | architecture-evolution | 46 / 180 | **split** | M1 "review a design doc" → Critique course. The rest merges with 58. |
| 61 | design-follow-ups | 44 / 176 | **merge** → mock mode follow-up bank | Six follow-up structures are exactly what a mock should inject. |
| 62 | design-mock-loops | 55 / 186 | **rewrite** as a real mock mode | The best raw material in scope (6 cases, model answers, gauntlets), but it gives the answer away first and the mock is optional. |

## 2. Findings

**C-01 · P1 · Wrong "senior" answer on exactly-once.** `design-follow-ups/correctness/exactly-once/quiz-senior-exactly-once`. The correct option reads: "the sender records email:<userId> **before sending**, so a redelivery is skipped. A crash mid-send can still **duplicate** one email". Recording before sending makes delivery at-most-once: a crash between record and send *loses* the email and cannot duplicate it. The explanation contradicts the option ("the one window that remains (a crash between sending and recording)"), which describes record-*after*-send. This is the most-probed follow-up in the track, and the item is labelled "the strongest senior answer". *Fix* (in `content/src/61-design-follow-ups/correctness.mjs`): either "records email:<userId> after a successful send; a crash between send and record can duplicate one email, which we accept", or keep record-before and say "a crash can drop one email". Add a steps item that contrasts the two orders.

**C-02 · P1 · Written grading passes nonsense and fails honest mid answers.** `gradeWritten` passes when the learner wrote at least 80 characters that are not template text **and** ticked *every* rubric box. Scratch-server probe on `design-mock-loops/billing/billing-answer/written-billing-mock`:
- `"asdf qwer zxcv " × 6` with all 7 boxes ticked returned `pass=true`, `xp=20` and unlocked the model answer.
- A correct mid-level answer with only the 4 "Mid bar" boxes ticked returned `pass=false`, failing on the three Senior items.

Yet 103 written explanations say "Checking every Mid bar item is a solid mid-level answer". The rubric is visible before writing (an answer key), and the model answer appears only after the learner ticks everything. An 80-character floor is meaningless for prompts that ask for "12 to 15 sentences". *Fix*:
- Use a draft → reveal model → grade flow, and hide the rubric until the first draft is saved.
- Pass at the Mid bar, with a separate "senior" mark when the Senior items are ticked.
- Scale the minimum to the prompt (for example 40% of the model answer's word count).
- Store each criterion result so weak skills can use it.

**C-03 · P2 · The skill-building items are never required.** `tiers-core.mjs` excludes `written` and flashcards from core everywhere, including `designTrack` courses. Across the 13 design courses, 0 of 170 writtens and 9 of 705 core items are worked examples. The probe's lesson tier list for `billing-answer` ("Billing: the 45-minute answer") reads `quiz:core … code:core code:core output:core … written:extra`. The lesson completes without anyone giving the 45-minute answer. Estimated time: 76 core hours in scope against 25 hours of written work, all of it optional. *Fix*: in design tracks, make the lesson's mock/written (or the new diagram item, see N-2) core and cap code at 2 core items.

**C-04 · P2 · Core code drills are spec transcription.** A heuristic (≥3 bulleted rules or ≥3 inline formulas in the prompt) flags 75% of code prompts in 55, 66% in 59, 57% in 56 and 61, 52% in 60, and 40–45% in 29, 57, 58 and 62. Median prompt length is 81–122 words, against a median solution of 15 lines. Examples:
- `qpsFromDau`: "`perDay = dau * actionsPerUser`; `avgQps = perDay / 86400` …"
- `renewalLoad`: every output field is defined in the prompt.
- `scoreRound`: a weighted average.
- `strideFor`: the STRIDE table is given in the prompt.
- `classifyRequirement`: a 13-keyword match.
- `prioritize`: `filter`, `map` and `sort` by impact × likelihood.

The decision the interviewer grades (which number matters, which store, where the boundary goes) is made *in the prompt*. These are decent JS drills mislabelled as design. *Fix*: keep the drills that are real engineering (SQLite outbox, backfill, payment webhook, lock-ordered transfer, `liveMove`) and convert the rest to an estimation type (N-3) or a decision/critique item, or cut them.

**C-05 · P2 · Mocks show the answer before asking.** Every `*-answer` lesson in 62 has explanation sections "Hidden requirements to surface | Numbers | The answer in outline". The 54 fresh-prompt lessons have "The prompt | The answer in outline". The learner reads the model and then "mocks" it, which removes the generation effect and the main signal a mock produces: did *you* find the hidden requirement? *Fix*: move hidden requirements and outlines into the post-attempt reveal and leave only the prompt and the interviewer's answers to clarifying questions in the lesson.

**C-06 · P2 · Nothing resembles a real design interview.** 216 prompts open with "Interviewer:", which is cosmetic fidelity:
- **Diagrams:** 5 of 170 written prompts mention a diagram. 8 of 227 non-lab lessons contain any ASCII diagram and none has a visualization. No exercise asks the learner to draw.
- **Time:** timed mode exists only on the Practice page, is not enforced ("Nothing happens when it runs out"), and gives a written item 240 s. "The 45-minute answer" is a 12–15 sentence text box.
- **Interaction:** there is no clarifying-question exchange, no injected follow-up, no redirect, and no spoken answer.

*Fix*: N-1 (mock mode) and N-2 (diagram exercises).

**C-07 · P2 · Structural overlap, not text overlap.** On 4-word shingles of non-lab exercise text, course-pair Jaccard is ≤0.007 everywhere, and no cross-course exercise pair reaches 0.3 similarity (the top pairs at 0.15–0.29 are boilerplate "predict the output" wording). That refutes "massively duplicated". The overlap is in course structure:
- 25 cases in four separate formats: 30 (7), 32 (6), 54 (6), 62 (6).
- The 45-minute framework is taught in 54 M1, re-taught as driving and scoping in 55 M2, and replayed six times in 62.
- Follow-ups are taught in 61 and again in each 62 deep-dive.
- Back-of-envelope/QPS work appears in 8 courses, "tenant" in 8, idempotency in 8.

Concept-tag cosine: 29↔54 0.82, 31↔32 0.76, 30↔54 0.73, 48↔49 0.71, 29↔61 0.69, 55↔56 0.61. Add the ≈530-exercise `systems-view` lessons in courses 1–28 and the learner meets "outbox, idempotency, estimate" in more than 20 places. *Fix*: §4 consolidation.

**C-08 · P2 · "Project" courses are not projects, and 47 is now redundant as a course.** All 5,948 code exercises are single functions. `content/projects/task-api/project.json` steps link to 12 of 47's 12 topic lessons, so 47 already serves as the real project's reading list. 48–50 have no real counterpart. 50 claims "React + API" while rendering `{type, props, children}` trees, although `server/grade-runner.mjs` now runs real React components. 49's markdown renderer and RSS sit far from CRUD hiring signal. *Fix*: §3 CUT/MERGE.

**C-09 · P2 · Course 53 partly duplicates 66–69 and still collides on its id.**
- 53 `tracing` (tracing-state, tracing-async) overlaps 66 `trace-state`, `closures-this` and `async-order`.
- 53 has 0 visualizations, against 62/38/34/37 viz exercises in 66–69.
- The id `code-reading` equals the track id, which fable F9 flagged and nobody fixed.
- Its strategy modules (entry points and call graphs, learning from tests, extending a module, diff review) are unique and valuable.

*Fix*: move those 8 lessons into the code-reading track as `read-codebase`, drop the tracing module, and rename the id.

**C-10 · P2 · Mid/senior calibration is plausible in rubrics but weak elsewhere.**
- **Strawman mid answers:** some "mid" columns are simply wrong answers. In the 61 exactly-once table, "Yes, we use Kafka exactly-once" is labelled the mid answer. A mid candidate who says that fails, so the table teaches "mid = wrong, senior = right" and not the real delta (scope, quantification, operations).
- **Path order:** the interview goal path (`shared/tracks.ts` `PATHS.interview`) runs 51 → 52 → 31 → 54 → 55 → 56 → 61 → 62 and skips 29, 30 and 32. The course descriptions of 54–62 name those as prerequisites, and 54 assumes 29's estimation and SLO math.
- **Leveling is self-graded only:** there is no external signal at all. The toy scorer is honestly labelled, but coding it does not calibrate anyone.

*Fix*: make every mid answer a passing answer that lacks the senior deltas, put 29 (core only) into the interview path, and add calibration by grading anonymous sample answers against a hidden reference grade (55 M5 already has the transcripts).

**C-11 · P2 · The longest-option tell survives in checkpoints and older courses.** In steps checkpoints the correct option is strictly the longest in 84% of 55, 85% of 56–57, 80% of 58, 95% of 59, 89% of 60, 93% of 61 and **97% of 62**. Wave 10 fixed quizzes only. In `worked-billing-answer` it is 5 of 5. Quizzes are still 71–100% in 29, 30, 32 and 47–51 (100% in 49, 50 and 51) and 78% in 54. "Which answer is senior?" quizzes are clean at 8 of 50. *Fix*: rebalance option lengths and add a validator warning above 40% per course.

**C-12 · P3 · Practice labs inflate the scope.** 1,050 of 3,979 exercises (26%) sit in 120 lab lessons, about 107 per course in 29–32. Parsons and fill-in on design simulator code train syntax recall. *Fix*: keep the flashcards as the review pool and drop the lab parsons, fill, spot and match items in the design courses.

**C-13 · P3 · No lesson goals.** 0 of the 154 lesson goals in `content/course-meta.json` cover the 347 lessons in scope.

**C-14 · P3 · Factual nuances.** The claims scan matched 600+ sentences on consistency, quorum, isolation, 2PC, delivery, hashing and availability. Apart from C-01, these need fixing:
1. 29 `slos-availability` says "two 99% servers together give 99.99%" without stating the independence assumption. Only 54's flashcard adds "if failures are independent".
2. 57 `isolation-anomalies` places "MySQL InnoDB defaults to REPEATABLE READ" next to "snapshot isolation fixes the lost update". InnoDB REPEATABLE READ does not abort a read-modify-write lost update the way Postgres does, so add one line.
3. 57 `strong-read-latency` defines a strong read as "majority-th RTT", while the quorum lesson rightly says quorums are not linearizable. Call it a "majority-quorum read".

**C-15 · P3 · Written UX.**
- All written exercises share the label "Your findings, evidence, and proposed changes", which is PR-review wording, including design mocks.
- All 170 writtens ship a heading template, so the structure is given and never faded.
- The design-review items in 29–32 have no Mid/Senior split, while 55–62 do.

## 3. Recommendations

### CUT
- **R1 · S.** Cut 49 project-blog as a course. Move `inline-rendering` (escaping), `moderation` and `roles` into the security and CRUD-craft electives. *Impact:* −176 exercises with little loss.
- **R2 · S.** Cut the code drills in 54 and 55 that encode rubric heuristics (`classifyRequirement`, `coverage`, `scoreRound`, `levelFor`, `lintAnswer`, `talkRatio`, `phasePlan`, about 30 items). *Impact:* removes the clearest false signal of learning.
- **R3 · M.** Drop the parsons, fill, spot and match lab lessons from the 13 design courses (about 650 items) and keep the flashcards as the review deck. *Impact:* shorter catalog, nothing core lost.

### MERGE / RESTRUCTURE
- **R4 · L.** Build one **Case library** from 30, 32, 54 M5 and 62 with a single template per case: prompt → clarifying Q&A (scripted answers) → estimate → diagram → API and data model → one deep dive → three follow-ups from 61's six structures → reveal and grade. Prune the 25 cases to about 18, favouring CRUD/SaaS (billing, import, approvals, bookings, orders, tracker, webhooks, audit, flags, metering, feed, shortener, rate limiter, uploads, ledger, notifications, search, chat). *Impact:* one practice loop learned once and repeated.
- **R5 · M.** Merge 54 M1–M4 and 55 into **"The design interview: method and scoring"** (≈10 lessons).
- **R6 · M.** Turn 61 into the follow-up bank that mock mode draws from, and keep its lesson prose as the "answer structures" reference.
- **R7 · M.** Split 60. M1 (review lens, feedback) plus the 29–32 PR-review writtens become **"Critique this design"**. M2–M5 merge into 58 as the senior elective "Production and evolution".
- **R8 · S.** Demote 47 to the task-api project's lesson pack and remove its "Project:" title. Rename 53 and move its non-tracing modules to the code-reading track.
- **R9 · S.** Fix `PATHS.interview`: 29 (core) → 31 → method course → Case library → Critique → 51 and 52 interleaved, then senior electives 56 and 57 on request.

### FIX
- **R10 · S.** C-01 quiz text.
- **R11 · S–M.** C-02 grading: pass at the Mid bar, reveal the model before self-grading, scale the minimum length, store per-criterion results.
- **R12 · S.** C-03: let `defaultCore` take one `written` or diagram item per lesson in design tracks (an explicit `tier: 'core'` already wins, so a content-only patch works).
- **R13 · M.** C-05: move hidden requirements and outlines out of the 12 lesson texts in 54 and 62 into the reveal.
- **R14 · M.** C-11 checkpoint and quiz length rebalance, plus a validator warning.
- **R15 · S.** C-14 wording, C-13 goals, C-15 label.

### ADD CONTENT
- **R16 · M.** Estimation sets: 30 prompts where the learner chooses assumptions and gives a number, graded by order-of-magnitude tolerance (N-3), each followed by "so what does this number decide?".
- **R17 · M.** 12 "critique this design" diagrams with 3–6 planted flaws each (SPOF, sync call to a third party on the hot path, missing idempotency key, cache without invalidation, cross-tenant query, unbounded queue). 59's `boundaryCrossings` and 60's `findSpofs` already exist as analyzers.
- **R18 · M.** A past-project deep-dive builder: the learner writes their own project story into a template, and 55 M3's drill-down probes are then asked one at a time on a timer.
- **R19 · S.** For mid targets, a "product/API round" mini-track: 6 API and data-model design items (endpoints, status codes, pagination, schema, indexes) graded structurally. This is the round most mid CRUD candidates actually get, and 55's own text says so.

### NEW FEATURES
- **N-1 · L · Mock interview mode.** A 45-minute clock with phase budgets taken from 54's framework. Clarifying questions are picked from a menu, with scripted answers revealing hidden requirements only if asked, which makes navigation scoreable. Two follow-ups are injected at fixed times from the 61 bank, plus a redirect ("skip that"). The answer is captured as notes plus a diagram, then the model answer and the Mid/Senior rubric are revealed. A score history records which hidden requirements were found. *Impact:* the single largest gain in interview readiness.
- **N-2 · L · Diagram exercise type.** A small box-and-arrow canvas (component palette, sync or async edge, data store) saved as the same JSON graph shape 59 and 60 already analyze. It is graded deterministically by graph constraints: "write path persists before publish", "no sync edge from checkout to email", "every store has an owner", "a cache on the read path has an invalidation edge". It is reusable for critique (click the planted flaw) and for mock answers.
- **N-3 · M · Estimate exercise type.** Free numeric answer with stated assumptions. It passes within 2–3× of the reference and shows the reference chain afterwards. This replaces formula transcription.
- **N-4 · M · Optional LLM feedback** on writtens and mocks. It runs only with a user-supplied API key, off by default. Each rubric criterion gets a verdict plus a quoted sentence from the answer, and self-assessment stays the record of truth. This turns self-grading into calibration: the learner compares their own ticks with the model's.
- **N-5 · S · Speak-aloud mode.** For 52 "explain it", 55 stories and mock deep dives: a timer, an optional `MediaRecorder` recording kept locally, playback, and then the rubric.

### NEW TEACHING METHODS / LEARNING STYLES
- **Generate-then-compare** everywhere in design: attempt cold, then reveal, then self-grade, then re-attempt a variant two days later as a spaced item.
- **Worked example → faded example → independent attempt** for the case template: the first 3 cases fully worked, the next 3 with half the steps blank, the rest cold.
- **Contrasting cases:** a mid and a senior answer side by side to the same prompt, both passing, with the learner marking the deltas. This replaces "mid = wrong" strawmen.
- **Critique and spot-the-flaw** on diagrams and docs: the format closest to a "review this design" round.
- **Interleaved follow-up drills:** a random follow-up against a random earlier case design in 5-minute bursts, so the six answer structures transfer.
- **Real repos for projects:** each `bf` project ends with a 1-page design doc (`DESIGN.md`) graded by structure checks like the task-api README checks, connecting building to design talk.

## 4. Proposed lean structure

| Before (20 courses, 3,979 ex, 1,077 core, ≈76 core h) | After (≈11 courses + 3 real projects, ≈2,000 ex, ≈550 core of which ≈150 written/diagram/mock) |
|---|---|
| 29 Fundamentals | **SD1 Fundamentals** (29, core = estimation + critique) |
| 31 CRUD system design, 32 CRUD cases | **SD2 System design for CRUD apps** (31, with 32's two best cases as worked examples) |
| 54 Interview practice, 55 Leveling | **SD3 The design interview: method and scoring** |
| 30, 32, 54 M5, 62, 61 | **SD4 Case library + Mock mode** (≈18 cases, 61 as the follow-up bank) |
| 60 M1 + 29–32 PR reviews | **SD5 Critique this design** |
| 56, 57 | Senior electives: **Architecture decisions**, **Distributed data** (unchanged, trimmed labs) |
| 58 + 60 M2–M5 | Senior elective: **Production and evolution** |
| 59 | Senior elective: **Security architecture** (trimmed) |
| 51, 52 | **Coding interview** (timed and narrated), **Concepts drill** (trimmed, spoken) |
| 47 | Lesson pack for the `bf` **task-api** project |
| 48, 50 | Real `bf` projects **inventory-api** and **expenses-web** (React + API, the planned task-web) |
| 49 | Cut (3 lessons salvaged into electives) |
| 53 | Moved into the code-reading track as **read-codebase** (tracing module dropped) |

## 5. Top 10, ranked

1. **Make the open-ended item core** in every design lesson (C-03, R12). S effort, largest change in what "done" means.
2. **Fix written grading** (C-02, R11): pass at the Mid bar, reveal before self-grading, minimum length scaled to the prompt.
3. **Mock interview mode** (N-1) built on 62 and 61 content.
4. **Stop giving away mock answers** in lesson text (C-05, R13).
5. **Fix the exactly-once "senior" quiz** (C-01, R10).
6. **Diagram exercise type** (N-2), reusing the 59 and 60 analyzers, for mocks and critique.
7. **Consolidate the cases** into one library and template (C-07, R4); merge 54 and 55 (R5).
8. **Replace transcription drills** with estimation (N-3) and decision items; cut the rubric-heuristic code (C-04, R2).
9. **Convert 48 and 50 into real `bf` projects**, demote 47, cut 49 (C-08).
10. **Rebalance checkpoint and quiz tells** and add the validator warning (C-11, R14).

## 6. What works well and must not be cut

- **Technical accuracy:** 57 on isolation, quorums with the sloppy-quorum caveat, fencing over leases, CAP-per-operation, 2PC blocking, and exactly-once as effects. It is interview-grade and honest about simplifications.
- **The one-owner ledger:** near-zero text duplication across 20 large courses.
- **The model answers and rubrics in 55–62:** realistic, CRUD/SaaS-shaped, with second-order effects (provider outage drain math, bounded entitlement staleness, revocation windows). This is the most valuable asset in scope.
- **The PR design reviews in 29–32** (`review-shortener-pr`, `review-checkout-pr`, `review-dashboard-pr`, `review-wallet-events`): already the right "critique this design" format.
- **Real SQLite engineering drills:** outbox in one transaction, resumable backfill with the cursor in the same transaction, idempotent payment webhook, lock-ordered transfer, tenant-scoped repositories, `liveMove`.
- **31 System Design for CRUD Apps:** keep whole.
- **"Which answer is senior?" quizzes** with over-engineered distractors (only 8 of 50 show the length tell).
- **Honesty labels** on simulations and toy scorers.
- **The `bf` task-api project:** the template for the real-project rewrite.

## 7. Coverage statement

**Scripted over everything in scope** (20 courses, 347 lessons, 3,979 exercises; scripts in my private scratch folder `agentC\`):
- `inventory.cjs`: per-course and per-lesson counts, load-time tiers via `server/tiers-core.mjs`, core composition, every lesson title, and course description, summary, outcomes and prerequisites.
- `overlap.cjs`: 4-word shingles of all exercise text across all 69 courses, course-pair Jaccard, near-duplicate exercise pairs at thresholds 0.3 and 0.12, concept-tag cosine, exported-function collisions, topic spread.
- `claims.cjs`: sentence-level scan of every lesson explanation, prompt, option, explanation and written solution for 14 distributed-systems claim patterns.
- `pedagogy.cjs`: quiz and checkpoint longest-option rates, spec-transcription heuristic, prompt and solution length, written rubric structure, interviewer-voice count.
- `hours.cjs`: estimated hours.
- `skim.cjs`: headings and opening sentence of all 227 non-lab lesson explanations, plus feature flags.
- `cr.cjs`: 53 compared with 66–69.

**Read in full:**
- All 347 lesson titles and all 20 course descriptions, summaries and outcomes. Lesson goals: none exist.
- The heading and opening skim of all 227 non-lab explanations. The 120 lab lesson explanations were covered by script only.
- Full lesson explanations: 57 `isolation-anomalies`, `quorums-repair`, `cap-pacelc-clocks`, `failover-fencing`; 55 `the-scorecard`; 61 `exactly-once`.
- All claim-scan hits for exactly-once, linearizable, quorum, 2PC, HTTP idempotency, Little's law and hashing.
- `shared/written.ts`, `gradeWritten`, `/api/grade-written`, `tiers-core.mjs`, the written UI in `ExercisePanel.tsx`, Practice timed mode, `task-api/project.json` and the README check.

**Deep-read core exercises (stratified, 2 lessons per course, 40 lessons):** the 2nd lesson and the lesson about 60% through each course, with every core item's prompt, options, solution head and explanation, and every written's prompt, rubric and starter. On top of that: the whole of `62 billing-answer` (all 12 items), the 62 billing writtens, 55 `the-scorecard` core code, 53 `extending-modules` core, and the 61 senior exactly-once quiz.

**Verified live:** the scratch server on :8113 with temp data (since stopped). Grade probes are reproducible with `gradeprobe.cjs`.

**Not done:** I did not read every exercise individually beyond the scripted passes. I did not run the validator or `npm test`. I did not hands-on test the UI.
