# BootForge Content Review (October 2026, numbers refreshed November 2026)

A review of the learning content shipped in this app: what exists, what order to learn it in, and how the review system reinforces it.

| Document | What it covers |
|---|---|
| [01-content-inventory.md](01-content-inventory.md) | The catalog by track and course with current lesson and exercise counts, the exercise-type and difficulty mix, and how content is built and verified. The per-type breakdown of courses 1–28 is an October snapshot and is labelled as such. |
| [02-learning-path.md](02-learning-path.md) | The four role-based paths, "best after" hints for every course, where each track slots in, what to skip, and pacing. The same data drives the in-app path picker (`shared/paths.ts`). |
| [03-improvements-spaced-repetition.md](03-improvements-spaced-repetition.md) | Status of the spaced-repetition recommendations, followed by the original review of the system (kept as history) |
| [04-council-review-2026-11.md](04-council-review-2026-11.md) | Five-seat adversarial review (2026-11-12): confirmed content errors, gaming measurements, and a ranked roadmap for cuts, new content, formats and features. The seat reports are in `council-2026-11/`. |
| [05-wave16-review.md](05-wave16-review.md) | Wave 16 three-seat review (curriculum key ideas, assessment gaming, UX) and its decision list; seat findings in `wave16/`. |
| [06-wave17.md](06-wave17.md) | Wave 17: every remaining roadmap item built (grader sandbox, all courses strict, project workspace, courses 76–78, upskilling modules), with the final gate results and what is still unverified. |

## Headline numbers

Measured from `content/build/*.json` on 2026-11-09 (`npm run -s stats:content` prints the per-course table). Other agents were editing content at the time, so individual course counts may move by a few exercises.

- **69 built courses · 1,148 lessons · 14,770 exercises, in 11 tracks.** Four more courses were in flight and are not counted: 70 `testing-apps`, 71 `ai-assisted-dev`, 72 `delivery-workflow` (all Tools & delivery) and 73 `react-routing-rendering` (Frontend craft). With them the catalog is 73 courses.
- By track: core path 16 courses / 4,727 exercises · electives 12 / 2,937 · architecture interviews 8 / 1,462 · system design 5 / 1,244 · backend depth 5 / 928 · frontend craft 5 / 864 · tools & delivery 4 / 733 · guided projects 4 / 709 · interview prep 3 / 564 · CRUD feature craft 3 / 375 · code reading & bug hunts 4 / 227.
- Exercise mix, ten formats: **5,780 code** (39%) · **1,565 quiz** (11%) · **1,398 flashcard** (9%) · **1,345 spot-the-bug** (9%) · **1,071 fill-in** (7%) · **976 Parsons** (7%) · **892 worked-example steps** (6%) · **762 matching** (5%) · **740 output-prediction** (5%) · **241 written** (2%, rubric self-assessment).
- Difficulty mix: **5,474 warmups (d1)** · **8,503 standard drills (d2)** · **793 challenges (d3)**.
- **Every d3 challenge has a designated `reviewOf` alternate** (819 `reviewOf` links in total, 0 challenges without one).
- Concept skills are shared across courses, which is what lets a miss in one course schedule a review from another. The shared-skill counts in doc 01 are from the October measurement and were not re-measured.

For comparison, the October 2026 review covered 28 courses, 292 lessons and 4,191 exercises in three formats.

## Executive summary

**What's here.** A CRUD-webapp curriculum in 11 tracks. The core path runs from the JavaScript core (courses 1–5) through TypeScript (6–7), the backend (Node, HTTP, Express, SQL: 8–11), and React (12–14) to a full-stack capstone (15) and engineering workflows (16). Around it: twelve electives (17–28); frontend craft (33–37, 73), backend depth (38–42) and tools & delivery (43–46, 70–72); four guided projects (47–50); interview preparation (51–53); system design (29–32, 54) and an architecture-interviews track (55–62) that is mostly senior material; and two tracks written for working engineers, CRUD feature craft (63–65) and code reading & bug hunts (66–69). Grading is checked at build time: reference solutions must pass their own tests, every code starter must fail them, and output predictions are captured from real execution.

**What order.** Not 1 to 73. The `order` field is a dependency order only inside the core path and inside each later track. Doc 02 defines four role-based paths: a 28-course main spine to a job-ready mid level, a four-week interview sprint, a route for working engineers that skips the basics, and a senior design loop. It also gives one to three "best after" courses for every course. The app uses the same data: a path picker and Continue shelf on the dashboard, prerequisite hints on course pages, and a course-complete card that recommends the next course on the chosen path.

**What changed since the first review.** All thirteen recommendations in doc 03 are done. Recommendations 1–6 and 11–13 are engine features in `server/learning.ts` and `server/insights.ts`. Recommendations 7–10 were delivered as content: test-writing drills, warmup bridges, the expanded Engineering Practice course, and written checkpoints. Since then the catalog grew from 28 to 69 built courses, the original 32 courses each gained a Practice Lab, and six exercise formats were added.
