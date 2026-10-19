# BootForge Content Review (October 2026)

A review of the learning content shipped in this app: what exists, what order to learn it in, and how the review system reinforces it.

| Document | What it covers |
|---|---|
| [01-content-inventory.md](01-content-inventory.md) | Every course with its modules, exercise types and counts, difficulty mix, and how content is built and verified |
| [02-learning-path.md](02-learning-path.md) | Recommended order, prerequisite chains, where each elective fits, pacing estimates, and alternative tracks |
| [03-improvements-spaced-repetition.md](03-improvements-spaced-repetition.md) | Status of the spaced-repetition recommendations, followed by the original review of the system (kept as history) |

## Headline numbers

Measured from `content/build/*.json` on 2026-10-15, at the end of the wave-4 content pass. Courses 17–28 were still being edited by parallel agents, so their counts may move slightly.

- **28 courses · 292 lessons · 4,191 machine-verified exercises.** Courses 1–16 are the core path. Courses 17–28 are electives.
- Exercise mix: **2,921 code** (70%) · **870 quiz** (21%) · **374 output-prediction** (9%) · **26 written** (rubric self-assessment)
- Difficulty mix: **1,150 warmups (d1)** · **2,719 standard drills (d2)** · **322 challenges (d3)**
- **Every d3 challenge has a designated `reviewOf` alternate** (339 `reviewOf` links in total, 0 challenges without one).
- **Concept skills are shared across courses.** 41 skill ids appear in more than one course, and 63% of exercises carry at least one of them. The most widely shared: `crud-validation` (25 courses), `data-transformation` (24), `immutability` (22), `closures` (20).
- Warmup-bridge lessons open courses 2–15. Engineering Practice (course 16) has 43 exercises: 40 core scenarios plus 3 alternates added in this pass.

## Executive summary

**What's here.** A sequenced CRUD-webapp curriculum. The core path runs from the JavaScript core (courses 1–5) through TypeScript (6–7), the backend (Node, HTTP, Express, SQL: 8–11), and React (12–14) to a full-stack capstone (15) and engineering workflows (16). Twelve electives (17–28) deepen specific skills: regex, algorithms, testing, security, advanced SQL, dates, functional patterns, API design, performance, design patterns, real-time events, and semantic HTML/accessibility. Lesson explanations include worked examples and "common mistakes" sections. Grading is checked at build time: reference solutions must pass their own tests, every code starter must fail them, and output predictions are captured from real execution.

**What order.** The `order` field is a sound dependency order for the core path. Courses 1–5 are a strict sequence; the backend (8–11) and React (12–14) branches can interleave after TypeScript; course 16's lessons are best interleaved from course 10 on. Each elective has a short prerequisite list and a natural point to slot in (doc 02).

**What changed since the first review.** All thirteen recommendations in doc 03 are done. Recommendations 1–6 and 11–13 are engine features in `server/learning.ts` and `server/insights.ts`. Recommendations 7–10 were delivered as content: test-writing drills, warmup bridges, the expanded Engineering Practice course, and written checkpoints.
