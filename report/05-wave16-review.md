# 05: Wave 16 review and decision list (2026-11-13)

Three Opus reviewers audited the app as it stood after wave 15, read-only. This file is the consolidated result: what they measured, and what this wave builds, fixes later, or drops. Report 04 remains the long-range roadmap.

| Seat | Scope | How it checked |
|---|---|---|
| A Product and UX | Every page and endpoint | 25-check API flow script plus its own scripts against a scratch server; code reading. **No browser:** the Chrome extension was not connected |
| B Assessment validity | The wave-15 grading engine, retry limits, new formats, test-out | 177 real grader calls with wrong or cheating solutions, live API flows, exhaustive static counts over 13,654 active exercises |
| C Curriculum and key ideas | 11 tracks, 77 key ideas | Scripts over every active exercise (tags, formats, path order, review eligibility); 31 lessons read by hand; scheduler read in code |

Nothing here was seen in a browser. Keyword counts in seat C are estimates.

## Bottom line

**Wave 15's engine work mostly held, and reinforcement is the weak point.**

- The two worst holes from report 04 are closed: a lookup table of visible cases now passes 1.1% of function exercises (was 98%), and mutating the input passes 0% (was 91%). TypeScript type errors now fail.
- Reinforcement does not happen where the user wants it. A concept gets about five cross-course reviews in its lifetime no matter how many exercises carry it, interleaving stops after course 15, and 21 of 77 key ideas have no concept id at all.
- Mastery records can still be forged or inflated through three server-side holes, none of which needs any knowledge.

## What was measured

### Reinforcement (seat C)

- **Lifetime cap on concept reviews.** `reviews.skill_id` is the primary key, so a concept holds one pending review. The ladder (2, 7, 21, 60, 150 days) then retires the unit after two long clears. `immutability` with 514 carriers gets the same five reviews as a concept with one carrier. Tagging more exercises adds no retrievals.
- **Interleaving stops.** Warm-up bridges exist in 14 core courses only. Quick recall serves courses 1 to 32 and draws only from the same course's lab, so it is never cross-course. Ten of the 30 required job-ready courses have neither.
- **Review candidates are filtered by catalog order, not path position.** This blocks 46 pairs of (source course, earlier path course).
- **Tag hygiene.** Coverage is too high, not too low: 74% of the catalog, 17 courses at 96 to 100%. There are 167 ids; 80 are used by one course and 7 have over 400 carriers. `debugging` is a format tag: 1,111 of 1,177 spot-the-bug items carry it, in one review unit.
- **Key ideas.** Of 77: 17 are adequately reinforced, 34 weak, 21 have no id, 5 are not taught. The worst gaps: effect cleanup and race guards, N+1 (9 carriers against about 134 untagged matches), indexing (taught only in a course that is not on the job-ready path), async error handling, password storage, lost updates, reading stack traces, regression tests, accessibility after its own course.
- **Password storage is taught wrong first.** security-auth (path step 20) still has learners write salted SHA-256 in three code exercises; auth-flows teaches scrypt three courses later.
- **Path gaps.** deployment-ops, background-jobs, api-integrations, performance-caching, node-tooling, sql-advanced and dates-formatting are never required on the job-ready path. data-access lists sql-advanced as "best after", and sql-advanced is not on the path.

### Assessment validity (seat B)

| Attack | Sample | Passes now | Was |
|---|---|---|---|
| Lookup table of visible cases | 56 live, 3,012 static | 1.1% | 98% |
| Mutate the input | 265 | 0% | 91% |
| One-token bug on d3 challenges | 22 | about 36% | 68% |
| One-token bug on security exercises | 22 | about 9% | not measured |
| `// @ts-nocheck` on TypeScript exercises | 15 | 100% | not measured |
| Learner code rewrites the grader's result file or blanks `node:assert` | 5 | 80 to 100% | not measured |
| Longest option on quizzes, courses 1 to 69 | 1,488 | 70.1% | 70.9% |
| Longest option on steps checkpoints, courses 1 to 69 | 1,702 | 60.4% | 54.2% |
| Typed flashcard, answer read from the payload | 27 | 93% | new format |

- **Forged context.** The grade endpoints trust `context` from the request body. A wrong answer sent as `pretest` is not counted, so any number of guesses still ends in an independent pass at full XP.
- **Resubmit promotes.** A second clean submission turns an assisted solve into an independent one.
- **Hints are in the lesson payload**, so reading them there avoids the assisted mark.
- **Test-out by guessing.** 235 of 825 teaching lessons can be tested out through the API with the longest-option heuristic on quiz probes.
- **Thin tests remain.** Of 5,155 d2+ code exercises, 22.5% have fewer than 3 tests and 42.6% fewer than 2 hints. Eight d3 challenges accept a named boundary bug (ids in the seat report).
- **Self-assessed completion.** read-react lessons can be completed with no generative item; interview-behavioral needs 4%.
- The new formats: estimate and interview hold up; calibrate, review and diagram have cheap strategies that pass half or more of their few items.

### Product and UX (seat A)

- **The served client build is stale** and hides three courses (regex-text, dates-formatting, functional-patterns) from the catalog and pickers.
- A 10-minute daily goal gives zero new exercises, so day one reads "Queue cleared".
- Submission history on solved work shows the previous passing answer and the reference without marking the attempt assisted.
- Concept reviews send learners into courses they never opened, including d3 challenges.
- There is no place where a learner sees the key ideas of a track or how solid they are, and no cumulative check.
- Smaller: first search takes 6.6 s (lazy index); first TypeScript submit takes about 11 s with no status; unlabeled hidden cases; the pre-test pushes the lesson text down; lesson and course pages fetch a 118 KB payload for one field; a written answer passes with one sentence pasted twelve times.

## Decisions

### Build this wave

1. **Key-idea reinforcement system** (the user's main request).
   - A registry of 5 to 10 key ideas per track with a statement shown to learners (`shared/key-ideas.ts`).
   - A concept overlay (`content/concept-overlay.json`) that gives untagged key ideas their carriers, merges near-duplicate ids and removes `debugging` from spots that carry a real concept, without editing course specs.
   - Scheduler: key-idea units never retire for good; a new course carrying the idea restarts its review; candidates use path position and stay inside lessons the learner has touched; generative formats are preferred.
   - Per-idea status (not started, taught, retrieved, shaky, mastered). Only first-try passes in generative formats move an idea past "taught".
   - Quick recall in every course, preferring earlier key ideas from other lessons and courses.
   - Recap card at the end of each module; a Key ideas panel on course, track and Progress pages.
   - Section checkpoints per track: 8 to 12 mixed items, first try, no feedback until the end, feeding reviews and idea status.
2. **Assessment-integrity fixes that do not touch the grader files:** server-side context, no promotion by resubmit, hints served only through the hint endpoint, typed-card answers withheld until graded, TypeScript suppression comments rejected, no quiz probes for test-out, the history reveal, written-answer padding.
3. **UX fixes:** rebuild the client, the daily-goal mapping, the unplaced-course fallback, search and type-check warm-up, review ordering.
4. **Content, once every course validates:** in priority order, as far as the wave reaches.
   - Password storage in course 20 moved to scrypt.
   - New retrieval items for the worst key-idea gaps (effect cleanup, N+1, indexing, async error handling, lost updates, reading errors, regression tests).
   - The eight d3 boundary cases.
   - The "because" tail move for the worst tell courses.
   - Path additions as optional steps.

### Defer (recorded in the handoff)

- **Grader sandbox hardening** (result-file rewrite, shared `assert`): it needs `server/grade-core.mjs`, and any edit there forces a multi-hour revalidation of every course. Batch it with the resource limits in the next wave. The app is single-user and local, so this is a learner cheating only themselves.
- Calibrate, review and diagram gaming fixes (a few dozen items in courses 74 and 75).
- The full distractor rewrite and the d2+ test floor catalog-wide.
- The multi-file project workspace, browser-graded CSS, new courses 76 to 78, the course-20 browser-security rewrite, mock-loop reorder.
- Splitting the remaining single-course micro-ids.

### Dropped

- Automatic test-out from checkpoint results. Seat B showed closed-format evidence is too easy to fake; a checkpoint links to the course's skill check instead.

## Evidence

The seat reports were returned as messages. Condensed copies are in `report/wave16/` (`reviewA-findings.md`, `reviewB-findings.md`, `reviewC-findings.md`, plus seat C's `key-ideas.proposal.json` and `summary-table.md`). The reviewers' scripts and raw data stayed in the session scratch folder and are not in the repo. The handoff's wave 16 section lists what was verified after implementation.
