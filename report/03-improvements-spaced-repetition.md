# 03 — Improvements: Spaced Repetition & Reinforcing What Matters

## Status (2026-10-15)

All thirteen recommendations below have been implemented.

- **Recs 1–6 and 11–13 are engine features** in `server/learning.ts` and `server/insights.ts`:
  - Reviews work at lesson level, and concept reviews (shared skill ids such as `immutability` or `pagination`) never pull from courses later than the source exercise.
  - Quiz and output exercises get a candidate bonus as quick retrieval probes.
  - Due dates are jittered so reviews do not pile up on one day.
  - A daily review mode mixes due items with older solved work.
  - Clearing a review awards +5 review XP.
  - Failed submissions can carry miss-reason tags.
  - The dashboard ranks weak skills.
- **Recs 7–10 were delivered as content**:
  - Test-writing drills in courses 2–5.
  - Warmup-bridge lessons opening courses 2–15.
  - Engineering Practice expanded to 40 core scenarios (43 exercises with this wave's alternates).
  - Written checkpoints in courses 10, 11 and 13.
- **Rec 3 now holds in every course.** Each of the 322 d3 challenges across all 28 courses has exactly one designated `reviewOf` alternate (measured 2026-10-15).

The rest of this document is the original review, kept as history. Its numbers (39 skills, 0 cross-course skills, 165 challenges) describe the curriculum as it was then.

---

This document reviews the existing review system (`server/learning.ts`), then lists concrete improvements, ordered by leverage.

## What the app already does (and does well)

The current scheduler is genuinely good in its mechanics:

- **Transfer, not re-recitation.** A review is always a *different* exercise in the same skill; the original exercise can never clear its own review (`scheduleReview`, the `reviewCandidate` filter). This forces transfer instead of answer-memorization — better than most commercial SRS implementations.
- **Sane intervals.** Fail or assisted → due in 1 day. Independent pass → 7 days, then interval ×2 capped at 30 days (floor 3). Failing a review resets it to 1 day. This is a reasonable SM-2-shaped curve.
- **Assistance tracking is honest.** Hints, revealed solutions, and expected-answer feedback all mark assistance; assisted completions schedule a "practice without hints" review rather than counting as mastery.
- **Candidate selection has good instincts**: prefers a designated `reviewOf` alternate (+100), an unsolved exercise (+20), same type (+3), equal-or-higher difficulty (+1).
- Due and upcoming reviews are visible; due reviews can be deferred to tomorrow.

## The core weakness: skill resolution

The scheduler's unit is the **skill**, and 33 of the 39 skills are `course/module` fallbacks covering **~85 exercises each**. Two consequences:

1. **Reviews can miss the concept.** Fail a `useReducer` exercise in react-state's `state-mechanics` module and the scheduled review could be a `useState` batching drill — same "skill", different concept. The signal ("you're shaky on reducers") is diluted into a module-sized bucket.
2. **One review slot per module.** `scheduleReview` keeps a single pending review per skill. A module with 4 lessons' worth of distinct concepts gets one review at a time, so most of what you learned this week is never scheduled at all.

And a structural gap on top: **zero skills span courses.** The curriculum deliberately re-teaches its most important ideas in multiple places — immutability (arrays-objects → react-fundamentals → react-state), closures (js-fundamentals → functions-deep → hooks), async error handling (async-js → express-api → fullstack-crud), validation (http-rest → fullstack-crud → engineering-practice) — but the review system can't see any of these threads. Passing a React immutability drill can't refresh (or be refreshed by) the arrays-objects version of the same skill.

## Recommendations

### Tier 1 — highest leverage, mostly metadata work

**1. Add concept-level skill tags shared across courses.** The infrastructure already exists — `skills` arrays, the catalog builder in `skillCatalog()`, the content-guide rule "keep the same ids across exercises that practice the same competency" — only engineering-practice uses it. Tag the big cross-course threads first:

| Proposed skill id | Appears in courses |
|---|---|
| `immutability` | 2 (data-shaping), 12, 13, 15 (optimistic UI) |
| `closures-hof` | 1, 3, 10 (middleware), 13 (hooks) |
| `async-control-flow` | 4, 8, 10, 13 (fetch races), 15 |
| `error-handling` | 5, 10 (error responses), 15 (results/services) |
| `validation` | 5 (guards), 9 (request bodies), 15, 16 |
| `discriminated-unions` | 7, 14 (reducers), 15 |
| `sql-safety` | 11 (safe SQL), 15 (repositories/transactions), 16 (migrations) |
| `http-semantics` | 9, 10, 15 (ETags/idempotency) |
| `auth` | 9 (headers), 10 (auth middleware), 15 (bearer/hashing), 16 |
| `testing` | 16 (already exists — extend backward, see rec 7) |

An exercise keeps its module skill *and* gains concept tags (the schema already supports multiple). Reviews then naturally interleave across courses: failing an optimistic-UI exercise in course 15 can schedule an immutability drill from course 2 — cheap, fast, and exactly the retrieval that strengthens the shared concept. ~Estimated effort: tagging passes over the 15 course spec files, no engine changes.

**2. Move review granularity from module to lesson.** Either make the fallback skill `courseId/moduleId/lessonId`, or allow N concurrent reviews per module-skill (one per lesson is a decent proxy). This single change makes the "review the thing you actually got wrong" property hold, and multiplies review coverage of a week's work without any new content.

**3. Designate `reviewOf` alternates for every d3 challenge.** Challenges are where failure is most diagnostic, and there are only 165 of them. Giving each one a designated alternate (the content guide already defines the semantics: "change the context, requirements, or failure scenario meaningfully") makes the +100 candidate preference actually fire outside course 16.

### Tier 2 — engine refinements

**4. A daily mixed-review session.** Right now reviews are a list on the dashboard. Package the due items (plus 2–3 random *solved* items from older courses when the due queue is short) as a "Daily Review" of ~5–10 exercises. Interleaving old solved material — not just failures — is what spaced repetition classically adds; the current system only ever reviews skills that had a recent submission, so anything finished months ago silently decays with no scheduled touch.

**5. Prefer cheap retrieval formats as review candidates.** Output-prediction and quiz exercises are 30-second retrieval probes — ideal for reviews, where the goal is memory activation, not a 10-minute coding session. Add a small candidate-score bonus for `output`/`quiz` types when the source exercise was passed independently (keep same-type preference when it was failed, since failure wants full re-practice). Note two courses (sql-data, react-fundamentals) have *zero* output exercises — worth backfilling a handful, e.g. "what does this query return" and "what does this element tree render".

**6. Interval-quality details**: add ±1 day jitter so reviews don't pile up on the same future day; cap the daily due queue and carry overflow with overdue-first priority; consider a per-skill ease factor (shrink growth to ×1.5 for skills with repeated review failures). All small, all standard SRS hygiene.

### Tier 3 — content additions that reinforce the important concepts

**7. Teach testing before course 16 needs it.** The learner consumes `node:assert` output from lesson one but never writes an assertion until course 16's 4 test-writing exercises. Add a "write the test" variant drill to late lessons in courses 2–5 (the harness for running learner tests against faulty implementations already exists in the course-16 format). Writing tests *is* retrieval practice for the contract being tested — this doubles as reinforcement.

**8. Start-of-course warmup bridges.** Give each course a short "retrieval warmup" lesson: 5–8 d1/d2 exercises re-testing the specific prior skills the course builds on (react-state would re-test data-shaping; express-api would re-test closures and async error handling). This operationalizes the prerequisite graph and primes exactly the memories the new material will attach to. With concept tags (rec 1), these bridge exercises also feed the review scheduler.

**9. Expand engineering-practice.** Its six formats are the most transfer-rich content in the app, but at 12 exercises it's one afternoon. Two scenarios per format → four or five, and consider interleaving pointers from earlier courses ("you can now take 16's debugging-tickets lesson") rather than presenting it purely as course 16 — the learning-path doc (02) proposes the mapping.

**10. Written-format checkpoints earlier.** The rubric/self-assessment machinery (`gradeWritten`) only runs in course 16. One written exercise at the end of each branch — "review this Express handler diff" after course 10, "review this schema change" after course 11, "review this component refactor" after course 13 — builds the judgment habit while the material is fresh.

### Tier 4 — motivation & measurement

**11. Give reviews XP.** Reviews mostly target unsolved exercises (the +20 scoring bias), which do award XP — but once a module is fully solved, reviews re-serve solved exercises for zero XP, and clearing the due queue never shows up in the streak story. A small flat review XP (e.g. 5) or a "reviews cleared" streak multiplier aligns the incentive with the retention behavior the app is built around.

**12. Surface weak skills.** The data already exists (per-exercise mastery, assistance, review failures). A dashboard panel ranking skills by failure/assistance rate — "your 3 shakiest skills" with one-click practice — turns the learning overview from a record into a recommendation.

**13. "Why did I miss it?"** On a failed submission, offer an optional one-tap tag (misread prompt / didn't know concept / syntax slip). Feed it into review reasons ("You tagged this as a concept gap") and into the weak-skill ranking. Cheap metadata, large diagnostic value — and it nudges the metacognition that self-regulated learners need.

## Suggested sequence

1. Recs **2** then **1** (lesson-level granularity, then concept tags — engine property first so tags land on good mechanics).
2. Rec **4** (daily mixed review) — the user-facing payoff of 1+2.
3. Recs **3, 5, 6** opportunistically.
4. Content work (**7–10**) course by course, starting with the warmup bridges for the React branch since immutability is the single most-reinforced concept in the app.
5. **11–13** whenever UI work is on the table.
