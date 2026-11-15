# Seat 5: pedagogy, teaching methods and assessment validity

Read-only audit of `content/build/*.json` (73 courses, 15,496 exercises) using the real `server/grade-core.mjs` and `server/interactive-core.mjs`. The grader's temp dirs were pointed at the scratchpad (`TEMP`/`TMP`), and the repo was not touched. Scripts and raw results are in the scratchpad: `game.mjs` (code cheats and mutants), `mutate.mjs` (mutate-instead-of-copy), `brute.mjs` (zero-knowledge attacker per interactive format), `analyze.mjs` / `bands.mjs` (tells and structure), `summarize.mjs`, `survdiff.mjs`, and the result files `game4.json`, `mutate.json`, `analysis.json`, `survivors.json`.

## 1. Verdict

A green check in BootForge mostly means "you produced the visible expected outputs", not "you learned the contract". 56% of code exercises print every input and expected output in the "N checks" list before the first submission. About 4 in 10 sampled code exercises accept at least one plausible one-token bug. 91% of the "return a NEW value" exercises accept a solution that mutates its input, including 45 of 45 in the immutability course. Every click-based format (spot, match, steps, parsons, quiz) can be solved blind from the grader's own feedback in a handful of submissions, and the result is still recorded as **independent** mastery with full XP. The review scheduler is the strongest part of the system: a review clears only on a first-try pass on its due day. But its preferred probe is the quiz, and in courses 1–69 the quiz can be beaten by "pick the longest option" 71% of the time. The content volume is real. The measurement layer on top of it needs fixing before more content is worth adding.

## 2. Measured results

### 2a. Code-exercise gaming (real `gradeCode`)

**Sample:** 288 code exercises, 4 per course, seeded random, from the 72 courses that have code. 149 of them are `fnEx`-style. 1,425 graded runs.

| Cheat | Scope | Passes |
|---|---|---|
| Lookup table of the visible cases (inputs and expected values are in the test names the client shows) | 149 fnEx in sample | **146 (98%)** |
| Same, catalog-wide exposure | 3,330 of 5,942 code exercises use the fnEx pattern; 3,538 test names contain `→ expected` | 56–60% of all code |
| Return the first test's expected value | sample / catalog | 2 of 149 / **33 exercises** |
| Return the first argument unchanged | catalog | 5 (two are legitimate identity tasks) |
| Mutate the input in place and return it, on prompts that promise a new value or no mutation (catalog-wide, where the mutation actually applies) | 235 | **214 (91%)**. The 16 tested with `pureFnEx`: 0 pass |
| Single-token mutants of the reference solution, excluding `===`→`==` (162 of 163 equivalent) | 778 valid | 227 survive (29%) |
| Same, also excluding `??`→`||` (40 of 40 survived, about 90% equivalent) | 738 | 187 survive (25%); 105 of 218 exercises (48%) have at least one survivor |

**Equivalent-mutant correction.** I hand-classified 60 surviving non-nullish mutants: 42 are genuine untested bugs, 14 are equivalent and 4 are uncertain. That gives **about 18% of plausible one-edit bugs passing**, and **roughly 35–40% of code exercises accepting at least one wrong solution**.

**Survival by operator** (raw): boundary `<`/`<=`/`>`/`>=` 39–46%; `Math.round`↔`floor` 43–57%; copy removal (`[...x]`→`x`, `{...x}`→`x`) 40–78%; dropped `.trim()` 41%; `&&`→`||` 8%; dropped single-line guard 13%; `±1` 2–10%. Off-by-one in arithmetic is well tested. Boundaries, rounding, aliasing and normalisation are not.

**By track** (share of exercises with at least one survivor, raw): architecture 77%, crud-craft 67% (n=9), interview 64%, tooling 58%, projects 53%, core 47%, frontend 43%, backend 35%, code-reading 33%.

**By difficulty:** d3 challenges 68% vs d2 drills 48%. The capstone problems are the least well tested.

**Verified concrete cases** (re-run individually):
- `js-fundamentals/values/primitive-types/is-undefined`: `() => false` passes, because `undefined` is never tested.
- `arrays-objects/objects/json/deep-clone`: `x => x` passes. Identity is never checked.
- `arrays-objects/data-shaping/nested-data/nested-update-two`: `state.settings.theme = theme; return state` passes a prompt that says "returns a NEW state".
- The 6 drills in `react-state/effects-and-data/fetch-lifecycle/*` and 13 in `react-fundamentals` (`composition-and-children/*`, `rendering-lists/*`) have one test or identical expectations, so a constant passes. 270 code exercises have exactly one test, and 53% have three or fewer.

**Worst sampled exercises** (surviving/valid mutants):
- `project-expenses/contract/dto-types/parse-list-query` 8/10
- `read-ts/typed-apps/client-hunt/fix-network-throw` 6/13
- `architecture-evolution/legacy-strategy/debt-triage/debt-portfolio` 5/5
- `http-rest/http/status-codes/status-summary` 5/8 (400 and 599 boundaries, rounding)
- `auth-flows/sessions-cookies/cookie-headers/parse-cookies` 5/8 (whitespace)
- `system-design-crud/side-effects/webhooks-jobs/verify-signature` 5/9
- `node-tooling/module-resolution/resolution/resolve-exports` 5/12
- `algorithms/sorting/sorting/merge-sort` 4/8

Security-relevant survivors:
- `security-auth/tokens-sessions/signed-tokens/verify-token` passes without its part-count guard.
- `security-auth/classic-vulns/systems-view/rotate-keyring` passes without its duplicate-kid guard.
- `auth-flows/mfa-totp/hotp-totp/base32-decode` passes with `idx <= 0`, which rejects the letter "A".
- `system-design-crud-cases/.../webhook-challenge` passes with `.some`→`.every` and with a 2xx range that admits 300.

**Mutation cheat by course** (mutating passes / applicable): arrays-objects 45/45, algorithms 17/17, http-rest 13/13, ts-apps 13/13, fullstack-crud 12/12, react-state 10/10.

### 2b. Interactive formats: zero-knowledge attacker (all exercises, real grader, only public view + feedback)

| Format | n | Blind solve rate | Submissions median / p90 | Leak used |
|---|---|---|---|---|
| quiz | 1,666 | 100% | 2.5 mean (blind); **1 for 71%** with "longest first" | no attempt limit |
| spot | 1,435 | 100% | **4 / 5** | binary search on "1 buggy line not selected" |
| match | 819 | 100% | 6 / 7 | same right value on every row is accepted; per-row pass/fail |
| steps | 954 | 100% | 3 / 3 | per-checkpoint pass/fail |
| parsons | 1,029 | 100% | 19 / 35 | "first problem is at line N" |
| flashcard | 1,489 | 100% | 1 | self-rated; still pays 5 XP |
| fill | 1,135 | (not attacked) | — | typed answers, the only robust format |

Wrong attempts never change mastery: `recordSolve` marks a pass `independent` unless a hint or reveal was used (`server/db.ts:95`), and full XP is paid. The XP economy rewards guessing:

| Format | Avg XP | Blind-solvable? |
|---|---|---|
| spot | 19.5 | yes, about 4 clicks |
| steps | 19.8 | yes |
| parsons | 18.9 | yes |
| code | 21.4 | no |

The **Skill check** (`client/src/pages/PracticePage.tsx:198`) marks a lesson "known" after a pass on any attempt, so the placement test can be retried until it passes.

### 2c. Multiple-choice tells (all courses; items with 3+ options)

| Set | n | Chance | Correct strictly longest | "Longest, then prompt overlap" heuristic | Correct strictly shortest |
|---|---|---|---|---|---|
| Quizzes, courses 1–69 | 1,565 | 25% | **70.9%** | **74.1%** | 3.8% |
| Quizzes, courses 70–73 | 101 | 25% | 5.9% | 11.9% | **31.7%** (overcorrected) |
| Steps checkpoints, all | 2,074 | 33% | 54.2% | 65.1% | 7.4% |
| Steps checkpoints, 70–73 | 190 | 27% | 12.1% | 18.4% | 12.6% |

**Second tell: hedging.** The correct option contains a hedge word ("usually", "depends", "when", "unless") 15.0% of the time, against 5.4% for distractors. **No position bias:** authors put the answer first 58% of the time, but the public shuffle is uniform (452/396/430/388). Only one position-dependent option remains ("All/none of the above").

**Worst quiz rates:** security-auth 100%, sql-advanced 100%, react-ts 97.6%, functional-patterns 96%, react-fundamentals 94.9%, express-api 94.2%, fullstack-crud 92.7%, system-design-crud 91.7%, async-js 90.7%, regex-text 90.6%. Courses 47 and 49–51 have small n but sit at 92–100%.

**Worst checkpoint rates:** the architecture track is 80–97% (design-mock-loops 96.8%, security-architecture 95.2%, design-follow-ups 93.5%, architecture-evolution 88.6%). read-ts, read-react and read-node are 75–88%. The distractors there are often strawmen ("Alphabetically", "A CAPTCHA", "Webhooks should be disabled"), so these checkpoints measure reading, not judgment.

### 2d. Passive vs generative work by track (share of exercises)

"Recognize" = quiz, match, steps, spot. "Produce" = code. Partial = fill, output. Self-graded = written, flashcard.

| Track | Produce (code) | Partial | Arrange (parsons) | Recognize | Self-graded |
|---|---|---|---|---|---|
| core (1–16) | 44% | 13% | 5% | 29% | 9% |
| electives | 40% | 14% | 6% | 30% | 11% |
| frontend | 40% | 12% | 9% | 31% | 9% |
| backend | 40% | 11% | 9% | 30% | 9% |
| projects | 42% | 13% | 9% | 28% | 8% |
| tooling | 32% | 11% | 8% | 36% | 13% |
| architecture | 26% | 12% | 8% | 36% | 19% |
| crud-craft | 27% | 10% | 7% | 41% | 15% |
| code-reading | **8%** | 8% | 0% | **81%** | 3% |

**Structure:**
- **Courses 1–32:** 0 of 368 teaching lessons contain any retrieval format. All 3,385 of their parsons, fill, spot, match, flashcard and steps items sit in the end-of-course lab, blocked by format (a recall deck of 10 flashcards, then 6 parsons in a row, and so on).
- **Courses 33–73:** every teaching lesson interleaves formats, and 282 of 393 lessons with a worked example follow steps → fill/parsons → code, which is real faded guidance.
- **Difficulty mix:** 38% d1, 57% d2, 5% d3.
- **Exercise size:** median code solution 9 lines (p90 24). The "project" courses (47–50) are the same 9-line functions, with no multi-file or blank-repo work.
- **Format counts:**
  - Debugging is 1,411 click-only spot items, against 56 fix-the-code items.
  - Test-writing is 75 exercises (1.3% of code).
  - Written self-explanation is 267 items (1.7%).
- **Hints:** 2,717 of 5,942 code exercises have a single hint, including 2,516 at d2. Only 54% of multi-hint sets get longer from first to last, a weak proxy for progressive hints.
- **Wrong-answer feedback is generic everywhere except code and output:**

  | Format | Message on a wrong answer |
  |---|---|
  | quiz | "That answer does not satisfy the prompt." |
  | steps | "Re-read this step and predict again." |
  | fill | "Not quite." |
  | match | "Not a match." |

  Quiz explanations often do name the tempting distractor ("`save(onDone())` calls it immediately…"), but they are shown **only after a pass**, so a learner who picked the misconception never sees why it was wrong.

## 3. Findings ranked by impact

**F1. Code tests do not pin the contract they teach** (FIX, impact H, effort M–L)
- **Evidence:** about 18% of plausible bugs pass, and about 35–40% of exercises accept at least one. Boundaries, rounding, aliasing and `.trim()` are the dominant gaps. d3 challenges are the weakest.
- **Recommendation:** make mutation testing part of the build. Add `tools/mutants.mjs` with the operator set from `game.mjs` (drop the `===`→`==` and `??`→`||` classes, or require an author allow-list to mark them equivalent). Gate new and edited exercises at **0 surviving non-allow-listed mutants**, and print a per-course report for old courses. It costs about 0.4 s per mutant and caches like validate.

**F2. "Return a new value" is unenforced** (FIX, impact H, effort S)
- **Evidence:** 214 of 235 mutate-in-place solutions pass, against 0 of 16 when `pureFnEx` is used.
- **Recommendation:** in `fnEx` itself, deep-freeze args by default (opt out with `mutates: true`) and add one identity case where it matters. Ids stay stable, so no migration is needed.

**F3. Expected outputs are shown before the attempt** (RESTRUCTURE, impact H, effort M)
- **Evidence:** fnEx test names (`f(1,2) → [2,1]`) give away a lookup-table solution for 98% of fnEx exercises, and all tests are fixed.
- **Recommendation:**
  - (a) Show 1–2 example cases as "examples" and name the rest by property ("handles empty input", "boundary at 65535") without values.
  - (b) Add **hidden held-out cases**: 2–3 extra cases per exercise that the server never names. On failure, report "a hidden case failed" plus its category, not the values.
  - (c) For drills where it is cheap, add a **property/random case**: seeded random inputs compared against the reference solution inside the test. Learners could still read failure diffs, but a table can no longer pass.

**F4. Retries are free and still count as "independent"** (FIX, impact H, effort S)
- **Evidence:** every click format is blind-solvable (spot median 4 submissions, match 6, steps 3, parsons 19), and mastery stays `independent` with full XP. The Skill check also counts retries as known.
- **Recommendation:**
  - Record `first_try` on progress. Make `independent` require a first-try pass for quiz, spot, match and steps, and at most 2 submissions for parsons and fill. Code keeps unlimited runs but counts submissions.
  - Halve XP after the first wrong submission on MC-like formats.
  - In check mode, lock the result after the first submission.
  - Stop leaking: no per-row results for match until all rows are filled with **distinct** values (reject duplicates), no line index in parsons feedback after attempt 2, and spot feedback reduced to pass/fail plus "you selected N lines; the bug count is K".

**F5. Longest-option tell in courses 1–69** (FIX, impact H, effort L, but mechanical)
- **Evidence:** 70.9% of quizzes and 54% of checkpoints; 74% with a two-step heuristic; architecture checkpoints up to 97% with strawman distractors.
- **Recommendation:** the deferred rewrite, plus three additions:
  - (i) also cap "correct is strictly shortest" (courses 70–73 overcorrected to 31.7%);
  - (ii) flag hedge-word asymmetry;
  - (iii) for checkpoints, require each distractor to be a *named misconception* (see F7).
- **Order:** do it in priority order by rate × traffic: courses 3–15 first, then 55–62 checkpoints. Option rewrites keep ids, so no progress migration is needed.

**F6. Courses 1–32 are blocked practice** (RESTRUCTURE, impact H, effort M)
- **Evidence:** 0% of the retrieval formats are in teaching lessons, and the labs are blocked by format.
- **Recommendation:** do not move ids. Leave the lab exercises where they are, and make the **lesson view inject** the 2–3 lab items tagged to that lesson's module after the lesson's code drills (a client/server view change, keyed by existing ids). Then reorder each lab into a mixed sequence. This avoids the progress-migration problem that blocked wave 14.

**F7. Wrong-answer feedback is not diagnostic** (ADD, impact M–H, effort M)
- **Recommendation:**
  - Add optional `why: string[]` per option (quiz and checkpoints) and per distractor line (parsons), and show the chosen option's `why` on a miss, marking the attempt assisted.
  - Backfill cheaply from existing explanations, which already name the main distractor in most samples.
  - For spot, show the symptom-to-cause hint on the second miss.

**F8. "Debugging" and "projects" are mostly recognition** (RESTRUCTURE / ADD, impact H, effort L)
- **Evidence:** 1,411 click-a-line items vs 56 fix-the-code items; median project solution 9 lines; no multi-file work.
- **Recommendation:** convert the best spot items into **spot + fix** pairs (the `spotFix`/`fixEx` helpers already exist; `hunt()` variants are one-line edits with proven symptoms). See §4 for multi-file projects.

**F9. Code-reading track is 81% recognition** (ADD, impact M, effort M)
- **Recommendation:** add a produce step to each hunt: write the failing test, which `fixEx` can grade by running the learner's test against the buggy and fixed bases, and then the fix.

**F10. Single-hint d2 code and thin tests** (FIX, impact M, effort M)
- **Evidence:** 2,516 single-hint d2 exercises; 270 single-test exercises; 33 constant-passable.
- **Recommendation:** a validator rule that d2+ needs at least 2 hints, at least 3 tests and at least 2 distinct expected values. Both id lists are in the scratchpad file `weak-test-ids.txt`.

**F11. Self-rated formats pay XP** (FIX, impact L–M, effort S)
- **Evidence:** flashcards pay 5 XP per "good" click (7,445 XP catalog-wide), which feeds the daily goal.
- **Recommendation:** pay flashcard XP only through a typed-recall variant (see §4), or cap it per day.

## 4. New teaching methods and formats, ranked

Each is local and deterministic, with no LLM, unless noted.

1. **Write-the-failing-test, then fix** (debugging + TDD loop). The learner submits a test against a buggy module, which must fail on the bug variant and pass on the fixed base and on 2+ alternative correct implementations. Then they submit the fix. **Grading:** the existing test-writing harness plus `hunt()` bases. **Fits:** every spot exercise in courses 33–73, the code-reading labs, and 16/19/46.
2. **Mutation-killing drill.** The learner is given an implementation and a weak test suite and must add tests until a listed set of mutants dies. **Grading:** run the suite against the mutants (the `game.mjs` operator set) and pass when all die and the original passes. **Fits:** 19 testing-quality and 70 testing-apps.
3. **Multi-file repo tasks (fake fs).** A 4–8 file mini-app (router, service, repo with `node:sqlite`) delivered as a virtual tree. The learner edits several files to add a feature or fix a bug. **Grading:** write the tree into the temp dir, run a hidden integration suite, and cap the run with the deferred resource limits. **Fits:** replace the "project" courses' capstones; reuse the `hunt()` base files.
4. **Pre-test before reading (retrieval first).** Show 2 lesson probes *before* the explanation and record them as `probe` (no review, no penalty). This uses the existing `context: 'check'` path. It is pure UI.
5. **Typed recall flashcards.** The learner types the answer before the flip. Grading reuses `blankMatches` with an author list of accepted forms, falling back to self-rating for prose. This converts 1,489 self-rated cards to partly graded ones.
6. **Error-message reading drill.** Show a real captured stack trace or TS error (generated at build time by running a broken snippet). The learner answers "which file and line, and what value was undefined?" through a fill blank or line select. **Grading:** deterministic. Both the snippet and the error come from `runSnippet`, so the answer is proven.
7. **Refactoring kata with a behaviour lock.** A messy function plus a hidden characterization suite. The learner must keep every test green **and** meet a static metric: no function over N lines, cyclomatic complexity ≤ K, and no duplicated literal, checked by parsing with esbuild/acorn. Deterministic.
8. **Faded worked-example ladders** (courses 1–32). A steps exercise, then the same problem with 1, then 2, then all lines blanked (fill), then a blank-slate code exercise. This is authorable from existing solutions by blanking lines and is graded by existing fill/code.
9. **Timed fluency sprints.** 10 tiny produce items (output prediction or fill) against a clock, scored on first-try accuracy and latency. Grading exists; only timing is new.
10. **Placement / mastery gating.** Make the Skill check first-try only, include fill/output items (not just recognize formats), and let a passed module skip-unlock with a "tested out" mastery state that the scheduler then reviews.
11. **Code review of peer-like code.** A diff plus comment anchors. The learner selects the lines that need comments **and** picks the issue category per line (match). Deterministic. The prose part stays written and self-assessed.
12. **Explain-to-a-junior / Feynman teach-back.** This cannot be validly graded locally. The honest local version: the learner writes the explanation, then answers 3 auto-graded "would your explanation predict this?" transfer probes. Only the probes count toward mastery; the text is kept as evidence. An optional local LLM grader would be a separate opt-in.

## 5. Scheduler and progression changes

The scheduler (`server/learning.ts`) is sound in its core rules:
- a review is always a different task;
- it clears only when due and passed independently;
- a failed attempt on a target pushes it a day, so blind retries cannot clear a review;
- concept reviews never reach forward;
- self-rated work is neutral.

Keep all of that. Changes:

1. **Do not prefer quizzes as the retrieval probe** (`fit()` gives quiz/output +4). Prefer `output`, `fill`, then `code`. Allow `quiz` only from courses whose longest-option rate is under the cap. Today about three in four quiz-probe reviews in courses 1–69 can be cleared by test-wiseness alone.
2. **Interval ladder.** The first interval after an independent pass is 7 days and the cap is 30.
   - Use 2 → 7 → 21 → 60 → 150 days.
   - Retire a unit after 2 clears at 60+ days, and resurrect it on any later miss.
   - With about 1,380 review units (1,214 lessons + 166 concepts), a 30-day cap means about 45 reviews a day for a learner who finishes the catalog. That workload will make them abandon reviews.
3. **Leech handling.** After 3 consecutive misses on one unit, stop scheduling exercises and schedule "re-read lesson + worked example" with a one-click pre-test on return.
4. **Concept-tag hygiene feeds review quality.** `debugging` spans 1,517 exercises and `system-design` 780, so those concept reviews are effectively random. Cap concept units at about 150 exercises, or split them (`debugging-async`, `debugging-sql`…).
5. **Mastery = first-try evidence** (see F4).
   - Make lesson and course "complete" mean: all code solved, plus a delayed check (≥1 day later) of 3 lesson probes passed first-try.
   - Display "solved" and "retained" separately. The current definition, 100% of exercises including the lab, rewards volume over retention.
6. **Hints and reveals**: no change. Treating a hint as a failure for scheduling is right. Also record the *number* of submissions on code so the weak-skills ranking can use it.
