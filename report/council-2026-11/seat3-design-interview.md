# Seat 3: System design, architecture and interview prep (courses 29–32, 51–62)

Scope note: the seat is **16 courses, 3,270 exercises, 280 lessons**, not 17 and about 3,800. The scan covered all 3,270. I deep-read about 190 (at least 8 from every course, all 6 mock-loop cases, the full metering module, plus 40 random design code prompts), and checked about 200 numeric or technology claims by hand. Scripts are in `scratchpad/seat3/` (`s3*.cjs`). Nothing in the repo was touched.

## 1. Verdict

The content is accurate and well written, and the cross-references between courses are careful. It still does not train the thing a design interview grades: producing a design from a cold prompt, under time, and defending it while someone pushes back. About 0.4% of the 2,706 exercises in the 13 design courses ask for a whole design from a prompt. In every one of those cases, the lesson above the exercise has already handed over the hidden requirements, the numbers and (5 of 6 times) the answer outline. The multiple-choice layer can be gamed: always picking the longest option scores **76% across 1,064 items, against 32% for chance**. The "mock loops" are six annotated case studies, not loops. Coding-interview tests accept O(n²) brute force on every problem tried, there is no timer anywhere in the app, and there is no behavioral content at all. I would cut the 16 courses to about 8, delete roughly a third of the exercises, and spend that effort on three or four new formats.

## 2. What works

- **Accuracy is high.** I found 1 factual error and 2 misleading statements in about 200 checked claims (section 4). All the estimation arithmetic I recomputed (QPS, storage, dedupe-window memory, nines, burn rates, series and parallel availability, Little's law, drain times, base-62 capacity, ULID range) is correct.
- **Courses 55–62 deliberately avoid overlap.** They cite other courses by course and exercise id ("course 57 owns the theory; here..."). I checked every course-number reference plus the backticked slugs that look ambiguous, and none was wrong.
- **The written exercises in 29–32 are good material.** All 31 of them are "critique a flawed design doc or PR" with 5–7 concrete rubric items. That is close to real senior work and is the best format in the seat.
- **The written rubrics in 55–62 separate a Mid bar from a Senior bar.** That is the right idea; the grader undermines it (finding 4).
- **Some code exercises build real intuition.** Real `node:sqlite` exercises (oversell, outbox, idempotent consumer, ledger), consistent hashing, token buckets, fencing tokens, the isolation-anomaly simulator, crash matrices. About 45% of the 40 sampled design code exercises were of this kind.
- **Quiz option lengths in 55–62 were already rebalanced** to 25–31% longest-correct.

## 3. Findings, ranked by impact

### F1. Design is almost never produced, only recognised or transcribed. RESTRUCTURE · H · L
- **Type mix for the 13 design courses (2,706 exercises):**
  - recognition formats (quiz, flashcard, match, fill, steps, parsons, spot): 1,557 (58%)
  - code: 856 (32%)
  - output: 138 (5%)
  - written: 155 (5.7%)
- **End-to-end "design X" prompts: about a dozen.** These are the six `design-mock-loops/*/…-answer/written-*-mock`, plus `system-design-interview` ride-matching, flash-sale, presence and clarify-delivery, plus 2–3 short "mock answer" items in 55, 56 and 59.
- **About half the design code is "decision-as-spec".** The design rule is written into the prompt as numbered steps and the learner transcribes it into JavaScript. Examples:
  - `distributed-data/.../chooseTxnStrategy`: "First matching rule… 1. one database and one service → local-transaction"
  - `production-architecture/.../drPlan`
  - `design-follow-ups/.../fmeaRank`
  - `system-design-interview/.../classifyRequirement`: keyword match on "latency", "p99"
  - `cellOf`: the formula is given verbatim
- **Estimation is never practised as estimation.** 49 of the 76 `capacity-estimation` code exercises spell out the formula (`perDay = dau * actionsPerUser; avgQps = perDay / 86400`), and the tests demand exact `Math.ceil` results. Real estimation means choosing assumptions, rounding aggressively and sanity-checking. That skill never appears.
- **Recommendation.** Keep the mechanism simulators. Delete the rule-transcription and formula-transcription code (about 400 exercises). Replace them with the formats in section 6.

### F2. Multiple choice is gameable; steps checkpoints are the worst. FIX · H · M
- **A pick-the-longest solver over all quizzes and steps checkpoints scores 76.3% (chance 31.9%).**
- **Steps checkpoints:** the correct option is strictly longest in 582 of 736 (79%). By course:
  - `design-mock-loops`: 61/63 (97%)
  - `security-architecture`: 40/42 (95%)
  - `design-follow-ups`: 43/46 (93%)
- **Quizzes in 29–54:**
  - `system-design-crud`: 44/48 (92%)
  - `interview-coding`: 11/11
  - `system-design-interview`: 7/9
- **The earlier fix stopped at quizzes.** Someone rebalanced the 55–62 quizzes (25–31%) and left the steps checkpoints alone.
- **A second tell: caricature distractors.** In 55–62, absolutist or over-building words ("Kafka", "multi-region", "always", "best practice", "any future scale") are 2–3x more common in wrong options than in right ones. Correct options contain a digit about twice as often. The learner learns "pick the measured option with a number in it".
- **Recommendation:**
  - Extend the validator's `tellErrors` to every course, for both quiz and steps.
  - Rewrite steps checkpoints first, starting with 62, 59, 61 and 56.
  - Replace "senior vs strawman" items with two plausible senior answers that differ in one trade-off.

### F3. Mock loops are pre-answered case studies, not mocks. RESTRUCTURE · H · M
- **Every "answer" lesson in 62 gives the answers before the attempt.** The explanation opens with "Hidden requirements", "Numbers" and (in 5 of 6) "The answer in outline / in one paragraph".
- **The written mock comes last.** It sits at exercise position 10–11, after a `steps` "A complete X answer" walkthrough at position 2. By the time the learner writes "Mock: the full metering answer", they have read the answer three times.
- **The prompts hand over the numbers.** Example: "Assume 200k subscriptions, 60% renewing on the 1st…". Asking for those numbers is a scored behaviour (55 teaches it).
- **The scale is wrong.** The "45-minute answer" is 12–15 sentences, with no timer, no diagram and no interviewer.
- **54's "Fresh Prompts" are not fresh either:** the ride-matching and flash-sale lessons give the answer in the explanation.
- **A real loop is 4–6 different interviews** (coding, design, behavioral, sometimes practical or domain). Nothing here simulates one.
- **Recommendation.** Reorder every case to **cold prompt → timed attempt (written plus diagram) → self-score → reveal reference → deep dives → follow-up tree**. Strip requirements and numbers from the mock prompt and make them answers to clarifying questions (section 6, format C).

### F4. Written grading rewards dishonesty and contradicts its own levels. FIX · H · S
- **The grader requires every rubric box to be ticked.** `server/learning.ts` `gradeWritten` passes only when every criterion is checked, and 113 of 170 written exercises include "Senior bar" items.
- **The text says otherwise.** Explanations state "Checking every Mid bar item is a solid mid-level answer", but a mid-level learner who self-scores honestly can never pass.
- **That breaks course completion.** Paths treat a course as complete only at 100%, so an honest learner never completes 55–62.
- **The bar is trivially low otherwise.** The 80-character minimum (`shared/written.ts`) lets a "45-minute answer" pass in one sentence.
- **Recommendation:**
  - Pass when all Mid-bar items are ticked.
  - Report a level (Mid, Senior) from the ticked Senior items.
  - Scale the minimum length to the requested sentence count.
  - Show the reference only after submission, side by side, then ask the learner to re-score.

### F5. Fragmentation and repeated drills across 16 courses. MERGE · H · M
- **Lexical overlap is low.** TF-IDF over lesson text gives mean best-match cosine ≤ 0.13 for every course pair. So this is not copy-paste.
- **The overlap is structural.** Measured three ways:
  - **Repeated practice labs.** The 6-lesson practice lab repeats in all 16 courses: 890 exercises (27% of the seat), and 105–107 per course in 29–32.
  - **Re-implemented drills.** The same exported function is rebuilt across seat courses 21 times. Pairs: 29↔54 ×9 (`peakQps`, `bandwidth`, `serversNeeded`, `serialAvailability`, `parallelAvailability`, `histogramPercentile`, `criticalPath`…), 31↔32 ×6, 29↔30 ×3, `placeOrder` in 29/31/32. Across the whole catalogue: `buildRing`/`ringLookup`/`movedKeys` in 18 and 29; `percentile` in 19, 29 and 40; outbox `placeOrder` in 15, 29, 31, 32 and 40.
  - **Concepts re-taught as lesson topics.** Outbox in 12 courses; idempotency keys in 22.
- **Highest similarity pairs:** 31 "Webhooks, jobs, outbox" ↔ 32 "Webhook delivery, DLQ" (0.44), and 29 "Back-of-Envelope" ↔ 54 "Traffic and storage drills" (0.40).
- **The paths are too heavy.** The senior path is 12 courses and 2,442 exercises ("15 weeks"). The 4-week interview sprint is 1,448 exercises, about 50 a day.
- **Recommendation:** the consolidation map in section 5.

### F6. Interview-coding tests do not enforce complexity; no timer; topic gaps. FIX/ADD · H · M
- **Test inputs are tiny.** Largest input per problem: median 5 elements, p90 12, max 24. Only 2 of 80 problems use large values.
- **I ran brute-force O(n²) solutions through the exercises' own tests.** All passed in full: `trap-water` 6/6, `max-area` 6/6, `subarray-sum-k` 6/6, `largest-rectangle` 6/6, `longest-consecutive` 5/5.
- **The lesson teaches the right process but grades none of it.** It teaches clarify, brute force, optimise, test, complexity. The optimise and complexity steps are never graded.
- **There is no timed mode** anywhere in `client/src` or `server/`.
- **Topics are classic 2020s LeetCode** (hashing, two pointers, windows, stacks, binary search, intervals, grids and graphs, heaps, DP). Absent: binary trees/BST, linked lists, backtracking (subsets, permutations), tries, union-find, Dijkstra. `algorithms` (18) has a single "Trees as plain objects" lesson.
- **2026 loops have moved too.** Many have added practical rounds (extend a small codebase, debug, integrate an API), and some allow AI assistance. Neither appears here; course 71 (`ai-assisted-dev`) exists but is not linked from the interview path.
- **Recommendation:**
  - Add a hidden large-input test per problem (n = 10⁵) under the existing runner timeout.
  - Add a graded "state the complexity" checkpoint to each challenge.
  - Add a timed session mode.
  - Add a trees/backtracking/union-find module.
  - Add 4–6 "practical round" exercises built from the `_reading.mjs` hunt and fix infrastructure.

### F7. Behavioral interview is missing. ADD · H · M
- **Zero exercises** mention behavioral, STAR or "tell me about a time".
- **Course 55 comes closest:** "Past-Project Deep Dive" and "Disagreement, influence" are behavioral-adjacent, but framed as design.
- **Recommendation.** Add an `interview-behavioral` course (already on the wave-14 backlog), and move 55's project-deep-dive and tech-leadership modules into it. Contents: a story bank, leveling signals per story, follow-up drill trees, and a timed 2-minute spoken answer with a self-review checklist.

### F8. Concept-tag inflation. FIX · L · S
- **Courses 29–32 tag 95–99% of exercises.** The guide's target is 40–70%.
- **Every Spot-the-Bug exercise in the seat is tagged `debugging`** (9–22 per course).
- **Recommendation.** Trim as part of the wave-14 tag-hygiene item.

### F9. Course 53 `code-reading` is misfiled. MERGE · M · S
- It is not interview-shaped, and it duplicates the 66–69 code-reading track. Move it there and take it off the interview sprint.

## 4. Confirmed factual errors and misleading statements

1. **`interview-concepts/security-perf/security/worked-csrf`, step 1.**
   - **Wrong:** "The server sets `Cookie: session=abc`".
   - **Correct:** servers set cookies with the `Set-Cookie` response header; `Cookie` is the request header the browser sends back. Change to `Set-Cookie: session=abc`.
2. **Same exercise, step 2 and the first checkpoint's correct answer: dated.**
   - **Says:** "Without `SameSite`, the browser attaches cookies… to any request", and the correct option reads "Yes, cookies go to bank.example regardless…".
   - **Correct for 2026:** Chromium browsers (Chrome, Edge) have treated a cookie with no `SameSite` as `Lax` since 2020. They make a 2-minute exception for top-level POSTs right after the cookie is set. Firefox and Safari do not default to Lax. Reword as "in browsers that do not default to Lax (Firefox, Safari), or within two minutes of login in Chrome…", and keep the lesson "always set SameSite explicitly".
3. **`system-design-crud/schema-evolution/expand-contract` contradicts course 55.**
   - **Where:** the lesson text ("adding a nullable column, a table or an index is safe"), the `step-safe` solution (`case 'addIndex': return true`) and `practice-lab/matching/match-step-safety` ("Add an index → Safe: no query changes behavior").
   - **Why it misleads:** the module is titled "Schema evolution without downtime". In Postgres a plain `CREATE INDEX` holds a lock that blocks writes for the whole build; only `CREATE INDEX CONCURRENTLY` is online. A `UNIQUE` index also changes behavior: inserts start failing, and the build fails if duplicates exist.
   - **The contradiction:** course 55's own failure story (`design-leveling/.../written-*`) is "I shipped a migration that created an index … without CONCURRENTLY" and caused an outage.
   - **Fix:** "Adding a non-unique index is code-compatible; on a large Postgres table build it with CONCURRENTLY, and treat a unique index as a constraint change."

Minor and dated, not wrong:
- `system-design-fundamentals/.../estimation` lists "disk seek ~10 ms" in its latency table, which is spinning-disk era. Add an NVMe figure (~10–20 µs) and note that a cross-AZ round trip (~0.5–2 ms) is worse than same-AZ (~0.1–0.3 ms).
- 29 uses ~150 ms for an ocean round trip and 58 uses ~80 ms transatlantic. Both are defensible (California–Europe vs New York–London), but say which route.

## 5. Proposed consolidation map

| New course | Built from | What happens to the old material | Target size |
|---|---|---|---|
| **D1 Design Building Blocks** | 29 + the generic half of 31 (data modeling, concurrency, cache invalidation) | Merge the duplicate outbox and caching lessons; keep one practice lab; drop the decision-as-spec code | ~14 lessons, ~200 ex (from 533) |
| **D2 Design Interview Method** | 54 framework/estimation/API/trade-offs + 55 scorecard/driving/calibration + 61 follow-ups as drill trees | One home for estimation (delete the 29↔54 duplicates); the follow-up gauntlet becomes format C | ~14 lessons, ~180 ex (from 527) |
| **D3 Case Library** | 30 (7 classic cases) + 32 (6 CRUD cases) + 54 fresh prompts (5) + 62 (6 SaaS cases) | 24 cases, each in the cold → attempt → reveal → follow-up shape; tag each Mid or Senior; the drills go | 24 cases × ~6 ex ≈ 150 (from ~830) |
| **D4 Distributed Data** | 57, plus 31's Postgres-isolation material | Mostly as is; rebalance steps checkpoints | ~180 |
| **D5 Architecture Decisions & Evolution** | 56 + 60 (shared `service-boundaries` and `architecture-review` tags, and the same senior audience) | Merge the review and smells content with boundaries | ~220 (from 376) |
| **D6 Production & Security Architecture** | 58 + 59 | Keep both modules; one practice lab | ~250 (from 362) |
| **I1 Coding Interview** | 51 + a new trees/backtracking/union-find module | Complexity-enforcing tests, timed mode, practical round | ~200 |
| **I2 Web Concepts Interview** | 52 | As is; fix section 4 items 1–2 | ~150 |
| **I3 Behavioral & Project Deep Dive (new)** | 55's project-deep-dive and tech-leadership modules + new content | Story bank, follow-up trees, timed spoken answers | ~100 |
| *(moved)* | 53 code-reading | To the code-reading track, alongside 66–69 | n/a |

The result is 16 courses becoming 9 (8 in this seat plus the new behavioral course), and about 3,270 exercises becoming about 1,630. It needs an id migration map: export and import exist, so the wave-14 interleaving veto no longer blocks this. The paths change too:
- **Interview sprint:** I2 → I1 → D2 → five Mid cases from D3 → I3 (about 600 exercises).
- **Senior design loop:** D1 → D2 → D4/D5/D6 as needed → all Senior cases in D3 → I3.

## 6. New formats, and how to grade each one locally

**A. Timed Fermi estimate (`type: 'estimate'`).**
- **Learner input:** assumptions in free text (stored only), then a final number with a unit picker (req/s, GB, Gbps, servers).
- **Grading:** pass if `|log10(answer / ref)| ≤ log10(2)` (within 2x), with an exact unit match. A second tier is within 10x ("right order of magnitude"). A 3-minute countdown is recorded alongside.
- **Reuse:** a learner's speed and accuracy history goes to the review scheduler. This replaces the formula-transcription code; the existing `qpsFromDau` and similar functions become the reference calculators. Fully local.

**B. Design canvas with graph assertions (`type: 'diagram'`).**
- **Learner input:** a fixed palette (client, CDN, LB, app, cache, primary, replica, queue, worker, object store, search index, external provider). The learner places nodes and draws directed edges labelled sync or async, read or write.
- **Grading:** the exercise declares assertions over the graph, for example:
  - every write path from client reaches `primary` and never `replica`
  - the read path for X passes `cache` before `primary`
  - the slow external call is reachable only through an `async` edge
  - no single node on the critical path lacks a parallel peer, unless the exercise says it may
- **Reuse:** the seat's existing functions (`serialAvailability`, `parallelAvailability`, `criticalPath`, `blastRadius`, `findBottleneck`) compute the availability, latency and bottleneck of the learner's diagram and show it ("your design: 99.93%, p50 42 ms, bottleneck primary"). That turns about 50 toy exercises into the grader. Fully local.

**C. Scripted interviewer, a branching follow-up tree (`type: 'interview'`).**
- **What it is:** a state machine of interviewer turns.
- **Clarifying phase:** the prompt is cold, and the learner picks up to N questions from a list of 8–10. Only the questions that matter reveal numbers and hidden requirements. Picking colour or team-size questions costs time and score.
- **Pushback phase:** each node offers 3–4 responses of equal length, each plausible. Choices branch: over-building leads to "that's a lot of infrastructure for 17 rps; justify it"; vagueness leads to "give me a number". Mid-session constraint changes ("traffic is actually 10x", "the region is gone") force a re-plan.
- **Grading:** per-dimension points along the path, using 55's scorecard dimensions, plus a transcript the learner can review.
- **Fit:** deterministic, no LLM. Authoring cost is the price, but the 61 and 62 gauntlet content already maps onto it almost one to one.

**D. Free-form design doc, reference revealed after commit, then calibration.**
- **Flow:**
  1. A timed written answer in the sectioned starter (the existing `written` type), submitted before any reference is visible.
  2. Self-score against the Mid and Senior items.
  3. Grade three pre-scored sample answers to the same prompt (one weak Mid, one strong Mid, one Senior).
- **Grading:** step 3 is graded locally. The learner's per-dimension scores must be within ±1 of the reference, which builds 55's "calibration" as a measurable skill. Re-present the same cold prompt 2–4 weeks later through the scheduler and plot the self-scores.
- **What this cannot do:** judge the quality of an arbitrary free-form design. That genuinely needs a human or an LLM, and the app should say so plainly.

**E. Trade-off defense with a falsifiable trigger.**
- **Learner input:** after a decision, "argue against your own choice" (written), plus a required structured field: "I would switch when ___ (metric) crosses ___ (number, unit)".
- **Grading:** the trigger field is checked for the right metric family (from a picker) and a number within tolerance of the reference threshold. The prose is self-scored.

**F. Timed mock loop session.**
- **What it is:** a session runner, not a new exercise type. It runs 45 minutes of a D3 case (A, then B, then D), a 10-minute C follow-up tree, a 2-minute I3 spoken answer, and a 30-minute I1 problem with complexity-enforcing tests.
- **Output:** a single scorecard (55's dimensions) and an "interviewer packet" of the reference answers.
- **Optional speaking practice:** local microphone recording (MediaRecorder, stored in the browser) for spoken answers, with a playback-and-rubric self-review. No network needed.

**G. Coding: complexity is graded.**
- A hidden large-n test runs under the existing runner timeout.
- A "state time and space" checkpoint (a choice among Big-O options) runs after a pass.
- An optional operation-count harness gives deterministic budgets on slow machines.
