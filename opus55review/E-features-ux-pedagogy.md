# Reviewer E: features, UX and pedagogy

Date 2026-11-12. Scope: every feature, the learning engine and the teaching design. Tested hands-on on a scratch server
(`PORT=8115 HOST=127.0.0.1`, scratch `BOOTFORGE_DATA`) driven by headless Chrome over CDP. Screenshots are in
`C:\Users\Owner\AppData\Local\Temp\claude\4c799ddae4ff082d\f9c4642d-6066-4141-848c-5d10e37ed622\scratchpad\agentE\shots\`
(written below as `shots/<name>.png`). The scripts are in the parent folder (`seed.mjs`, `analyze*.mjs`, `lesson-stats.mjs`, `xprate.mjs`, `sec.mjs`).

## 1. Verdict

Wave 14 fixed the front door. Today now has one button, a lesson has a core set, the workspace is good, and the
`bf` project is real transfer practice. The weak part is now the retention engine behind the front door, and two of
its signals are actively misleading. In a 30-day simulation of a working developer on the "Ship CRUD" path,
8 of the 10 items in the daily review came from courses the learner never opened. 104 reviews were due, and Today
said "10 due". The five "shakiest skills" were all Practice Lab flashcard decks the learner had rated *Easy*.
Flashcards are not scheduled per card, and their ratings are ignored. The "two quick questions per lesson" skill
check is about 95 minutes of work per run, 12 of it code exercises. By the app's own estimates, the median core
lesson takes 23 minutes, not 10–15. Opening any lesson silently replaces the Continue button. The XP gradient pays
three times more per minute for Spot/Parsons/Steps than for writing code. Will the learner come back? Probably,
because the daily loop is pleasant. Will they retain and transfer? Only partly: spacing is per lesson, recognition
is used to review production skills, and reviews pull in material the learner never studied. Fix the engine before
adding anything. Of the candidate new features, an optional LLM written-answer and code-review loop, and blank-editor
re-coding as the review format, have the best return.

## 2. Feature inventory

| Feature / page | Verdict | Reason |
|---|---|---|
| Today (`/`) | Improve | One CTA works (1 click to an exercise); but it skips due reviews, hides the true queue size, and has no "done for today" state |
| Onboarding (3 questions) | Keep | 4 clicks, clear; "time per day" sets only an XP goal, never lesson size |
| Profile / goal paths | Improve | The path order is honoured by Today, but not by "Next lesson", "Stretch" or reviews |
| Path page (roadmap + shelves) | Keep | 1,502 px tall, readable |
| Course page | Keep | Outcomes, prerequisites, core counts, "about 5 h left" |
| Skill check / test-out | Improve (rebuild) | About 95 min per run, mislabelled "quick", needs 2 runs per course |
| Lesson workspace (rail, dock, sticky actions) | Keep | Editor and failing rows visible together at 1280×800 (`shots/s1-06-code-fail.png`) |
| Code / quiz / output formats | Keep | Solid; output never leaks the answer on a miss |
| Parsons / fill / spot / match | Keep, re-weight XP | Good scaffolds; over-rewarded (E-11) |
| Steps (worked examples) | Improve | No fading; only 22 in core |
| Flashcards | Improve (rebuild scheduling) | Self-rated "Easy" counts as assisted; not per card; never on Today |
| Written (self-assessed rubric) | Improve | 80 characters plus ticking your own boxes passes; the natural home for LLM feedback |
| Hints / reveal | Improve | One hint on d1, then the full solution above the editor |
| Focus mode, shortcuts, split handle | Keep | All worked (F hides topbar, `?` popover, split persists) |
| Lesson notes | Keep | Autosaved in about 1 s, shown on Library |
| Lesson-complete card | Improve | No recap or reflection; suppresses level-up and goal moments |
| Bookmarks | Keep (minor) | Cheap, out of the way |
| Practice: Daily review | Improve | The right idea, wrong items (E-01) |
| Practice: Due reviews mode | Merge into Daily | Duplicate |
| Practice: New material / Anything | Remove "Anything"; scope "New material" | Serves random advanced courses to a beginner |
| Practice: Refresh solved work | Merge into Daily | Daily already adds stale items |
| Study by method (chips) | Keep, scope to studied lessons | Counts of 15k items are noise |
| Timed mode | Keep | Cheap and useful for interview prep |
| Spaced-repetition engine | Improve (major) | E-01, E-03, E-04, E-10 |
| Weak-skills ranking | Fix before keeping | E-02 |
| Miss-reason tagging | Keep | Low cost, feeds remediation |
| Progress: Overview / heatmap | Keep, trim | Heatmap good; 30 near-empty course bars |
| Progress: Skills | Improve | Concept denominators like "42/872" give no sense of growth |
| Progress: Reviews | Keep | Shows the real 104; "Snooze all" exists |
| Progress: Achievements | Improve | 17 of 24 earned in 30 days, mostly volume |
| Progress: Library | Keep | Bookmarks, notes, evidence in one place |
| Project evidence form | Merge into Projects | Manual and disconnected; 0 entries even after a passed `bf` step |
| Settings, daily goal | Keep | Goal options fine |
| Streak | Improve | Kept alive by one flashcard tap |
| XP / levels | Keep, re-weight | Level 12 in 30 days; the gradient is wrong (E-11) |
| Backup / export / import | Keep | Export 0.44 s, import validates and backs up first |
| Command palette (Ctrl+K) | Keep | Fast, good result grouping |
| Playground | Keep | Ran in 2.7 s; keeps the last snippet |
| Projects page + `bf` CLI | Keep, expand, connect | Real transfer; only one project; not on Today |
| Visualizations (Viz) | Keep | Code-reading track only (read in code) |
| Phone layout, both themes | Keep | 14 pages at 390×844, no overflow; theme ignores OS preference |

## 3. Findings

**E-01 · P1 · Reviews pull in material the learner never studied, then cascade.**
Evidence: on day 3 the new learner's review was `quiz-nan` from *Numbers, Math, and Floating Point*, the next
lesson, not yet started (`shots/s3-02-review-item1.png`). The seeded "Ship" learner had studied 6 courses. They
had 104 due reviews, 66 of them from courses never opened. 61 of 111 lesson review units belonged to never-studied
courses. The learner had solves in 28 courses. The daily set listed Production Architecture, Distributed Data,
Full-Stack CRUD, API Design, Advanced SQL and Async JS ahead of their own work.
Cause:
- `server/learning.ts:95` only forbids candidates from *later courses*. Later lessons of the same course pass, and
  for a learner who starts at course 63, every course numbered 1–62 passes.
- Passing a review item calls `reviewUnits()` (`learning.ts:65`) for that item's own lesson. That schedules a fresh
  review for a lesson the learner never took, and the spread compounds.

Why it matters: a review that is not of studied material is not spaced retrieval. It spoils future lessons and buries
real reviews under debt.
Fix:
- Candidates must come from lessons that are complete or known, or from the source lesson itself.
- A review item's pass should update only the review unit it was serving.
- Run a one-time cleanup that drops pending reviews whose lesson is not complete.

**E-02 · P1 · Flashcard self-ratings drive the weak-skills ranking.**
Evidence: after 30 days, all five "shakiest skills" were `…: Practice Lab` modules with *0 failed*. For example,
"Partial Updates & Change History: Practice Lab, 0 failed · 10 assisted". Today showed it as "Weakest skill"
(`shots/r-01-today.png`). All 64 recall-deck passes were stored as assisted.
Cause:
- `db.ts:146` marks every `selfAssessed` result as assisted.
- `learning.ts:221` counts assisted as a miss.
- New learners are also flagged after one lesson. "Values & Variables" was shown as weakest right after it was
  completed, because of two corrected misses (`shots/s1-08-today-after-lesson1.png`).

Fix:
- Exclude self-assessed submissions, except "Again", which counts as a miss.
- Rank by first-attempt failure on verified formats.
- Require at least 3 distinct exercises and about 2 days of history before showing anything.

**E-03 · P2 · Flashcards are not a spaced deck.**
Evidence (`shots/s3-05-flashcard-rated.png`, `server/interactive-core.mjs:125-128`):
- "Easy" and "Got it" behave identically.
- Rating "Easy" stored `mastery = assisted` and scheduled a *different* card (`card-and-operator`) for the next day,
  with the reason "Practice without hints after assisted work".
- Cards live in each course's optional Practice Lab "Recall Deck", not with the lesson that taught them.
- Today never shows them.
- The Practice "Flashcards" chip served 10 random cards from 10 courses (TypeScript, Deployment, Production
  Architecture…) to a learner 2 lessons in.

Fix: per-card state (FSRS or SM-2) using the rating; deck = cards from completed lessons only; a "Cards due (n)" row on
Today; first recall earns XP, later ones don't.

**E-04 · P2 · Review debt grows without bound and Today hides it.**
Evidence: 104 due against "Review: 10 due" (`path.ts:118,170` caps the count, not the queue). The 30-day interval
cap (`learning.ts:134`) means every finished lesson and touched concept costs a review roughly monthly, for good.
With the 739 core lessons finished, that is about 25 lesson reviews a day before concepts.
Fix:
- Expanding intervals beyond 30 days (FSRS-style, or ×2.5 with no cap).
- Retire a unit after two consecutive independent long-interval passes.
- Show the true count with a daily cap ("10 of 104 today").
- A load forecast on the Reviews tab.

**E-05 · P2 · The skill check is a ~95-minute exam labelled "two quick questions".**
Evidence (`checkcost.mjs`, using the app's `estimateMinutes`): each run asks 2 items for each of 12 lessons, and the
second item is always the lesson's last core *code* exercise (`insights.ts:169`):

| Course | Items | Code exercises | Estimated minutes |
|---|---|---|---|
| js-fundamentals | 24 | 12 | 96 |
| arrays-objects | 24 | 12 | 93 |
| ts-basics | 24 | 12 | 93 |
| express-api | 18 | 9 | 72 |
| crud-updates | 16 | 8 | 64 |

Course 1 has 16 open lessons, so it needs a second run. Today's copy says "Two quick questions per lesson"
(`TodayPage.tsx:138`). The summary counted 22 *unattempted* items as "not passed" (`shots/s3-09-check-summary.png`).
Why it matters: test-out is the on-ramp for this app's actual user, a working developer.
Fix:
- An adaptive placement check: 1 code probe per *module* (or per 3 lessons), stop early after 2 module failures,
  and mark a module known after one verified code pass plus one quick probe.
- Budget: 15 minutes per course.
- Count unattempted items as "skipped".

**E-06 · P2 · "Finishing a lesson is a 10–15 minute job" is not true by the app's own numbers.**
Evidence (`lesson-stats.mjs`, the server estimate plus reading at 200 wpm, over all 739 core lessons):
- Median 23.3 min, p10 17.2, p90 24.3.
- Only 6% of lessons fall in 10–15 min; 92% are over 15.
- Today's "about 16 min" for lesson 1 leaves out reading. Lesson 3 shows "about 22 min".
- The core path (courses 1–16) is 57 hours by this estimate.
- A learner who picked "10 minutes a day" (goal 20 XP) cannot finish one lesson per day, and nothing adapts.

My hands-on run of lesson 1 suggests the estimate is generous: about 9 human-minutes for a novice and 4–5 for a
working developer (Section 4). But lessons 3+ have d2 code items and 360+ words.
Fix: cap core at 4 with at most 2 code items (one d1 and one capstone); let the time budget pick how much of a
lesson Today asks for ("today: steps 1–3, about 10 min"); include reading time in estimates.

**E-07 · P2 · Opening any lesson replaces the guided path.**
Evidence: every lesson view calls `saveResume` (`LessonPage.tsx:263-272`), and `nextLesson` returns the resume
lesson first (`path.ts:91-93`). Viewing course 1 lesson 1 during the seeding switched the "Ship" learner's Continue
to "let, const, and var" (`shots/m-today-light.png`), and the simulated learner then did 3 JS Fundamentals lessons.
The same happens via "Open lesson ↗" in a review, a Ctrl+K result, or browsing. Related problems:
- "Next lesson →" follows curriculum order (`path.ts:110-115`). After crud-relations (65) it goes to read-js (66),
  while Today says forms-ux.
- "Stretch" picks the first finished lesson in curriculum order (`path.ts:135`). The Ship learner was offered
  "Block scope challenge" from course 1.

Fix: set resume only on a submission, or on a lesson reached from Today/Path; make `nextAfter` and `stretch` use
`pathCourses()`.

**E-08 · P2 · Core sets are chosen mechanically, not by the lesson goal.**
Evidence:
- In *Primitive Types*, core holds both `isString` and `isBoolean`, which are near-identical: the "different slug
  prefix" rule in `tiers-core.mjs:68` fails on `is-`. Meanwhile `isMissing` (null vs undefined, the lesson's real
  trap) is extra.
- Core never includes flashcards or written work (`tiers-core.mjs:49`). Across all 3,465 core exercises: 4 written,
  22 steps, 1 fill. Quiz 733, output 347, spot 377, code 1,965.

Why it matters: self-explanation and worked-example study are absent from the path that 95% of learning time flows
through.
Fix: let authors or an LLM pass mark `tier` against `lesson.goal`; dedupe by solution similarity; reserve one core
slot per lesson for "explain" (see the new teaching methods in Section 6).

**E-09 · P2 · "Independent" mastery and lesson completion accept trial and error and copying.**
Evidence:
- Two wrong attempts followed by a pass are recorded as "5 of 5 core solved independently"
  (`shots/s1-07-lesson-complete.png`). `db.ts:86` sets `independent` unless a hint or reveal was used.
- Quizzes and spots can be brute-forced for full XP and an "independent" mark.
- Lesson 2 "completed" with 2 of 5 core revealed and copied (`shots/s2-05-reveal.png`, the solution is shown directly
  above the editor). The path moves on regardless.

Fix:
- Record `firstTry` and show "3 first try · 2 after retries · 0 assisted".
- Give retried selection items reduced XP.
- Mastery gate: a lesson counts as *mastered* only once every core item has passed without assistance at least once,
  even on a later revisit. Show "complete (2 to redo)" and queue the copied items as a blank-editor redo on day 2.

**E-10 · P2 · Code-writing skills are reviewed with recognition items.**
Evidence: after an independent pass, `reviewCandidate` gives quiz/output +4 (`learning.ts:101`). The variables
lesson's 7-day review was a quiz; code was used only once the quiz pool ran out.
Why it matters: transfer-appropriate processing. Retrieving by recognising an answer does not keep the ability to
write the code.
Fix: for code skills, the default review is to re-code the *same* or an alternate exercise from a blank editor
(Section 6, "spaced re-coding"), with quizzes as a 1-day check only.

**E-11 · P2 · XP pays most for the easiest formats, and the streak is kept alive by one tap.**
Evidence (`xprate.mjs`, XP per estimated minute):

| Format | XP per minute |
|---|---|
| Steps | 9.9 |
| Spot | 9.7 |
| Parsons | 9.4 |
| Output | 6.6 |
| Flashcard | 5.0 |
| Code | 3.2 |
| Written | 3.0 |
| Quiz | 3.0 |

- The 50 XP daily goal is met by three Spot items. One self-rated flashcard counts as an active day.
- The seeded learner earned 17 of 24 badges in 30 days. 13 of them are volume or XP counts.
- Level 12 in a month says nothing about skill.

Fix:
- XP proportional to verified effort (code ≥ 2× interactive), self-rated XP only on first recall.
- A streak day requires a verified pass or a cleared review.
- Replace volume badges with skill milestones (Section 6).

**E-12 · P2 · Today's flow puts new learning before retrieval, and the review flow dead-ends.**
Evidence:
- The primary button always says "Continue: <lesson>" (`TodayPage.tsx:98`); reviews are the second plan row.
- The review summary offers only "Another round / Change filters / View progress" (`PracticePage.tsx:396-398`,
  `shots/s2-03-review-summary.png`). Getting from finishing the reviews to the lesson takes 2 extra clicks.
- After the goal is met, the page looks the same: no "done for today, tomorrow: X".

Fix:
- When reviews are due, the CTA becomes "Start today's session (≈15 min)": up to 5 reviews, then the next lesson
  steps, then a 2-minute recap.
- The review summary gets "Continue: <lesson>".
- A closing state once the session ends.

**E-13 · P2 · Projects, the best transfer feature, sit off the path.**
Evidence:
- I completed task-api step 1 through `bf check` (7.5 s, clear output, +40 XP).
- Today never mentions the project, and the Path shows no "project checkpoint" after express-api or sql-data.
- Skills: "0 shown in a project" (`shots/r-02-progress-skills.png`).
- There is only one project, and its checks are self-reported by design.

Fix:
- Insert project steps into Today when their `lessons` are complete.
- A project step pass records evidence against its skills.
- Ship `task-web` (React client for the same API) next.

**E-14 · P3 · The Practice builder has too many overlapping modes.** Daily, Due, New material, Refresh solved,
Anything and Skill check overlap. The default ("New material, All courses") gave a 2-lesson learner 10 items from
10 courses (Events & Queues, React+TS, Auth Flows…). Fix: Daily (reviews plus cards), Drill (a lesson or skill
you've completed, by method), Check (placement); remove Anything.

**E-15 · P3 · Progress screens give little visible sense of growth.**
- The Overview lists 30 courses, most at "0/59 core · 11/194 all" because of E-01 (`shots/d-progress-light.png`).
- Concepts read like "Data Transformation 42/872".
- Type bars sit at 1–6% of 15k exercises.

Fix: show only courses with lesson progress; describe growth as course outcomes reached ("You can now: index records
by id ✓") and verified skills over time.

**E-16 · P3 · Small UX issues.**
- Rail labels skip numbers ("Code 1, Code 3, Code 5") because numbering counts all exercises
  (`LessonPage.tsx:293`).
- The lesson-complete card swallows the level-up and goal-met moments.
- The skill check shows Hint and Reveal buttons while asking for no help.

**E-17 · P3 · Theme issues.**
- The React preview's heading and paragraph were invisible: white text on a white iframe, because the preview page
  sets `color-scheme: light dark` and follows the OS, not the app theme (`engine-routes.ts:65`,
  `shots/ws-react-preview.png`).
- The app ignores `prefers-color-scheme`: it is dark on first run even on a light OS (`theme.tsx:8`).

**E-18 · P2 (P1 on shared Wi-Fi) · Safety.** Verified against the scratch server with a harmless file:
- `/api/run` executes arbitrary code with the user's environment and filesystem.
- `/api/preview` read and embedded a local `.txt` by absolute path.
- The server binds all interfaces unless `HOST` is set (`index.ts:510`).
- No `Host` or `Origin` check: a request with `Host: evil.example` got 200, so DNS rebinding can reach `/api/run`.
- Mitigated: cross-origin JSON POSTs need a preflight, which gets no `Access-Control-Allow-Origin`, and `text/plain`
  posts 400. So a plain drive-by CSRF fails.
- Learner code also shares the grader process (known).

Fix:
- Default to `127.0.0.1`, with an explicit `--lan` opt-in that prints a warning.
- Allow-list the `Host` header (localhost, 127.0.0.1, an opted-in LAN IP).
- Require a custom header (`X-BootForge: 1`) on all POSTs.
- Restrict preview imports to the virtual modules plus `react`/`react-dom` (an esbuild `onResolve` that rejects
  absolute or relative file paths).

**E-19 · P3 · First contact is open-book.** At ≥1000 px the lesson text sits beside the quiz, and the answer to core
quiz 1 is in the worked example's comment (`shots/s1-03-lesson-open.png`). That is fine for encoding, but it is
recorded as independent retrieval. Fix: for the lesson's last core item, collapse the lesson column ("closed book")
by default.

**E-20 · P3 · The hint ladder is thin.** d1 code has 1 hint, then "Reveal solution" puts the full answer above the
editor. Fix: hint 0 = re-show the failing test with the input highlighted; hint n = the next authored hint; before
the reveal, offer "show the first line" or the Parsons version of the solution (the Parsons data already exists for
many lessons).

Latency observed (machine under load from 5 reviewers):
- Server cold start about 60 s.
- Quiz grade 0.66 s, output 0.1 s, code 3.1–4.2 s, React component 11.3 s.
- `/api/learning` 0.35 s, `/api/today` 0.07 s.

## 4. The learner journey

**New learner, session 1** (profile: ground-up, new, 20 min).
- First load shows the setup card above Today (`shots/s1-01-today-new.png`). 4 clicks to save (goal, level, Save;
  20 min is preselected), then 1 click on "Start: let, const, and var" to reach quiz 1. Total: 5 clicks, no
  confusion.
- The lesson is 187 words plus a worked example. Core: quiz, predict, 3 code items, with a visible rail and
  "Step 1 of 5".
- Interactions to finish: 16. Scripted machine time was 34 s, including two deliberate misses.
- Estimated human time: about 1 min reading, 20 s quiz, 40 s predict, 2 + 2 + 3 min code, so about 9 min for a
  novice. The app said "about 16 min".
- The failing-code view is good: three compact rows with expected/got, the editor still visible
  (`shots/s1-06-code-fail.png`).
- Finishing showed "Lesson complete · +55 XP · 5 of 5 independently". The 50 XP goal and level 2 were reached
  silently.
- Today then showed "Weakest skill: Values & Variables" (E-02), and the stretch challenge.

**Session 2** (+1 day).
- Today: Continue lesson 2; "Review: 1 due" as the second row.
- Review path: Today → Review row → one quiz (const vs push, almost the same as yesterday's core quiz) → Finish →
  summary with no route back. Nav Today → Continue: +2 clicks.
- Lesson 2: I used a hint on `isString` ("Hint 1 of 1", assisted note shown) and revealed `isBoolean`: the solution
  appeared above the editor, I typed it, and it passed with "no new XP". Lesson complete, "3 of 5 independent, 2 with
  assistance", Next lesson. Nothing asked me to redo the copied item later in the session.

**Session 3** (+1 day).
- Today: lesson 3 "about 22 min"; 2 reviews due. One review was a NaN quiz from lesson 3, which I had not started
  (E-01).
- Flashcards: found only via the Practice Lab; rating "Easy" = assisted, next-day review of a different card.
- Skill check on Arrays & Objects: a 24-step strip. Item 2 was a full code exercise. Finishing early produced
  "not passed 22" for items I never saw.
- Confusion moments in sessions 1–3:
  - "Code 1, 3, 5" labels.
  - Why is the module I just aced my weakest skill?
  - Why is a review asking about something I haven't learned?
  - Where are my flashcards?
  - Why is "two quick questions" 24 items?

**Returning learner** (30 simulated days through the real API: Ship / working / 20 min, 26 active days, 532 submissions,
gaps on 3 consecutive days and 1 single day; `seed.mjs`).
- Today (`shots/r-01-today.png`): 13-day streak, Continue "Groups, joins, and writes" (data-access), "Review: 10 due",
  Stretch from course 1, Weakest: a Practice Lab deck.
- 1 click to the lesson.
- Reviews tab: 104 due. The daily set had 8 of 10 items outside the learner's courses.
- Badges 17/24, level 12, 6,125 XP.
- Progress lists 30 courses touched.
- Skills tab: weak list is entirely flashcard decks.
- The Ship path never surfaced the task-api project, though its prerequisites (express-api, sql-data) are exactly
  what a working dev would test out of.

The loop is pleasant. But the signals a returning learner relies on (what to review, what is weak, what is done) are
wrong, and once reviews pile up they will learn to ignore them.

## 5. Pedagogy assessment

**Done well**
- **Feedback timing and quality:**
  - Immediate, specific feedback (compact expected/got rows).
  - "Why this works" elaboration after every pass.
  - Output predictions never reveal the answer on a miss.
  - Real type-checking, React in jsdom, and real HTTP.
- **Varied practice formats:** ten formats including prediction (output), error detection (spot), completion
  (fill/Parsons) and worked examples (steps).
- **Honest assistance tracking for hints and reveals:** a review with a *different* exercise; a failed attempt gives
  a 1-day re-review; probes don't schedule reviews.
- **Interleaving in reviews:** daily review mixes lessons, and concept tags connect courses (the idea is right; the
  execution is E-01).
- **Transfer:** `bf` + task-api is a real multi-file project in the learner's own editor with clear failing checks.
  Code-reading traces are strong for building mental models.
- **Low-friction habit loop:** one CTA, a visible week strip, a daily goal.

**Done weakly**
- **Spacing:**
  - Per lesson, not per item.
  - Capped at 30 days.
  - Contaminated by unstudied items (E-01, E-04).
- **Retrieval:**
  - First contact is open-book (E-19).
  - Reviews of code skills are recognition items (E-10).
- **Mastery learning:**
  - Lessons complete with copied solutions.
  - "Independent" includes trial and error (E-09).
- **Desirable difficulty:**
  - The XP gradient favours low-effort formats (E-11).
  - Selection items can be brute-forced.
- **Calibration:** the app never asks how sure the learner is, so overconfidence is invisible.

**Missing**
- **Self-explanation / elaborative interrogation in the core path:** 4 written items of 3,465 core; flashcards and
  written are excluded by rule.
- **Worked-example fading:** steps exist (882) but there is no completion sequence: worked → partly worked → blank.
- **Per-card scheduling, and graduation of mastered items.**
- **Error-pattern remediation:** miss tags exist but nothing changes the plan.
- **A spaced "re-code from blank" loop**, the single best predictor of being able to write it at work.
- **Session closure:** no recap, no reflection, no "tomorrow you'll start with…".

## 6. Recommendations

### REMOVE
| Item | Effort | Impact |
|---|---|---|
| Practice "Anything" mode; merge "Due reviews" and "Refresh solved" into Daily | S | Less choice paralysis; one review entry point |
| Volume badges (solves-10…1000, xp-1000…20000) | S | Stops rewarding grinding; replace with skill milestones |
| XP for self-rated repeats and retried selection items | S | Removes the grind gradient |
| Project-evidence manual form as a separate feature (fold into Projects / auto-evidence) | S | Less dead weight |
| "Weakest skill" on Today until E-02 is fixed | S | Stops misdirection immediately |
| Concept-level "x/872" skill cards from Progress (keep module/lesson) | S | Removes denominators that discourage |

### IMPROVE
| Item | Effort | Impact | Dependency |
|---|---|---|---|
| E-01 review candidates only from completed lessons; no cascade; cleanup migration | S–M | High retention | Tests in `learning.test.mjs` |
| E-02 weak skills on verified first-try failures | S | High (trust) | |
| E-07 resume only on submit; `nextAfter`/stretch follow `pathCourses()` | S | High (guidance) | |
| E-05 adaptive placement check ≤15 min/course | M | High for working devs | `lesson_status` |
| E-04 uncapped expanding intervals, retirement, true counts | M | High retention, sustainable load | |
| E-09 first-try metric, mastery gate, redo queue for revealed items | M | High retention | |
| E-06 core ≤4 with ≤2 code; time budget slices lessons; include reading | M | High return rate | `tiers-core` |
| E-12 Today session CTA (reviews → lesson → recap), summary → Continue | S–M | Medium–high | |
| E-11 effort-weighted XP; verified streak day | S | Medium | |
| E-13 project steps on Today and the Path; step → skill evidence | M | High transfer | |
| E-18 localhost default, Host allow-list, POST header, preview import guard | S | Safety | |
| E-08 goal-aligned core via an authoring pass (or LLM-assisted, reviewed) | M–L | Medium | Content reviewers |
| E-17 preview `color-scheme` follows app theme; first-run theme from OS | S | Polish | |

### NEW FEATURES (judged for single-user, local-first)
- **Per-card FSRS scheduling (flashcards first, then every reviewable item).**
  - Effort M. Impact high on long-term retention.
  - A local JS FSRS is about 200 lines; no network.
  - Ratings Again/Hard/Good/Easy map directly.
  - Recommended.
- **Daily 15-minute session mode.**
  - Effort M. Impact high on return rate.
  - The server composes a timed playlist from the profile minutes: ≤5 due reviews (FSRS order), 1–3 core steps of the
    next lesson, 1 re-code, recap.
  - Replaces the "plan" list.
  - Recommended. It is the natural home for E-06 and E-12.
- **Spaced re-coding from a blank editor.**
  - Effort S–M. Impact high on transfer.
  - On day 1, 7 and 30 after a code item, present the *same* prompt and tests with an empty starter and no lesson
    text. It counts as a review.
  - All the data exists (`solution`, `tests`). Recommended.
- **Optional LLM tutor (Claude API, opt-in, offline-safe).**
  - Use 1: feedback on written answers against the rubric, replacing self-ticked boxes.
  - Use 2: code review of a passing solution: idiom, naming, edge cases the tests miss.
  - Use 3: a Socratic hint ladder that asks a question about the learner's own code before showing an authored hint.
  - Use 4: mock interviews for the architecture track.
  - Design:
    - A Settings toggle plus an API key read from the environment, never stored in the DB.
    - Send only the prompt, the learner's answer and the rubric. No progress history, no file paths.
    - Show "sent to Anthropic" the first time.
    - Everything degrades to the current behaviour offline.
  - Cost: `claude-opus-5-5` is $4 / $20 per million input/output tokens (cache reads $0.20); `claude-haiku-5-5` is
    $0.10 / $0.50. A written-answer grade is about 1.5k input tokens plus about 0.5–1.5k output tokens including
    thinking. That is roughly $0.01–0.04 per call on Opus 5.5, so under $1/day at 30 calls. Cache the per-exercise
    rubric and system prompt.
  - Never let an LLM verdict mark mastery on its own; treat it as feedback, with the tests remaining the grader.
  - Effort M. Impact high for written/system design, medium for code. Recommended, as optional.
- **Weekly review ritual.**
  - Effort S. Impact medium on metacognition.
  - Every 7 days Today offers a 10-min recap:
    - skills that moved
    - items with repeated misses (from miss tags)
    - one written "what I'd explain to a colleague"
    - next week's plan
  - Uses existing data. Recommended.
- **Error-pattern remediation.**
  - Effort M. Impact medium–high.
  - Two misses tagged "concept" in a lesson queue the lesson's worked example (steps) plus one extra code item on the
    next day.
  - A "syntax" tag queues a Parsons version.
  - Uses the existing miss-reason data.
- **Build log / portfolio.**
  - Effort S–M. Impact medium on motivation and transfer.
  - Auto-generated from project steps (date, step, checks passed, a commit hash if the workspace is a git repo,
    which `bf init` already sets up) plus written answers.
  - Exportable Markdown. Replaces the evidence form.
- **Timed interview mode.** Exists (countdown). Add per-item time recording and a "mock round" summary. Effort S.
  Value only on the interview track.
- **Multi-file editor + task-web / ship-it.**
  - Effort L. Impact high on transfer, but the `bf` approach (the learner's own editor) already covers multi-file
    work better than an in-browser editor would.
  - Prioritise **task-web** content over an in-app multi-file editor.
- **Explain-back / teach-it mode.** See below. It needs no LLM to be useful; the LLM makes it better.

### NEW TEACHING METHODS / LEARNING STYLES
- **Confidence before reveal (calibration).**
  - Before submitting any core item, a single-tap "sure / unsure".
  - Store it; a confident miss schedules an earlier review and shows a "surprised?" explanation.
  - A Progress tile shows calibration over time.
  - Effort S. Strong evidence for the hypercorrection effect.
- **Explain-back as a core step.**
  - After the capstone, a 2–3 sentence prompt: "Explain why `totals` is const but `sum` is let".
  - Self-check against 2 rubric bullets offline, or LLM feedback when enabled.
  - One per lesson, in place of a duplicate code item (E-08).
  - Effort S per lesson via a template, M for authoring.
- **Worked-example fading.**
  - Turn each lesson's worked example into a 3-stage sequence: steps (fully worked) → fill (key lines blank) → code
    (blank editor).
  - Novices start at stage 1. Experienced learners (profile) skip to stage 3, with fallback to stage 2 after a miss
    (the expertise-reversal effect).
  - Effort M. The parts already exist as separate formats.
- **Closed-book capstone + pretest.**
  - A 1-question pretest *before* the lesson text (the pretesting effect).
  - The lesson column auto-collapses for the capstone (E-19).
  - Effort S.
- **Interleaved "mixed bag" drills from completed lessons only**, with the same skill in different surface forms
  (code, spot, output). Effort S once E-01 is fixed.
- **Skill milestones instead of volume badges.** Tie badges to course outcomes demonstrated by a verified code pass
  plus a cleared 30-day review. Effort S–M; this gives the visible sense of growth.

## 7. Top 10, ranked

| # | Item | Severity | Effort |
|---|---|---|---|
| 1 | E-01: reviews only from completed lessons, stop the cascade, clean up | P1 | S–M |
| 2 | E-02: weak skills from verified first-try failures; hide until fixed | P1 | S |
| 3 | Spaced re-coding from a blank editor as the default code review (E-10) | | S–M |
| 4 | Per-card FSRS with true counts, retirement and no 30-day cap (E-03, E-04) | | M |
| 5 | Daily 15-minute session CTA with reviews first, recap at the end (E-06, E-12) | | M |
| 6 | E-07: resume on submit only; Next and Stretch follow the goal path | | S |
| 7 | E-05: adaptive placement check ≤15 min per course | | M |
| 8 | E-09: first-try metric, mastery gate, redo queue for revealed work | | M |
| 9 | Optional Claude feedback for written answers and code review, plus explain-back steps (E-08) | | M |
| 10 | E-18 safety defaults, plus E-11 effort-weighted XP and a verified streak day | | S |

## 8. What works well and must not be cut

- The **Today → one click → exercise** loop, and onboarding in 4 clicks.
- The **lesson workspace**:
  - results dock with compact expected/got rows
  - sticky actions
  - focus mode, shortcuts, persistent split
  - phone switcher with no overflow at 390 px
- **Real grading**: TS type-check, React in jsdom with preview, loopback HTTP; a validator that proves every
  reference solution.
- **Output predictions that never leak the answer**, and "Why this works" after a pass.
- **`bf` + task-api**: real files, a real terminal, real checks, honest messaging that progress is self-reported.
- **Review uses a different exercise**, and probe failures don't schedule reviews.
- **Backup / export / import** (validated, backup-before-import, daily backup), command palette, lesson notes.
- **Code-reading traces/visualizations** and the ten-format bank as raw material for fading and remediation.

## 9. Coverage statement

**Hands-on (scratch server and headless Chrome, or the real API):**
- Today (new, day 2, day 3, returning) and onboarding.
- Path, course page, skill check (start, answer, finish, summary).
- Lesson workspace with quiz, output, code (pass/fail), React component + preview, flashcard (flip, rate), Parsons,
  fill, spot, match, steps, written (UI open + submit), hint, reveal.
- Focus mode, `?` shortcuts, split handle (keyboard), lesson notes autosave, lesson-complete card.
- Daily review sessions and summary.
- Practice builder and method sets (via the API).
- Progress: all 6 tabs, heatmap, badges, settings.
- Export, import validation and reset, manual backup listing.
- Command palette search, playground run, Projects page.
- `bf list/init/status/check/next` including a passing step.
- Phone 390×844 on 7 pages in dark plus the light theme toggle; desktop light.
- Safety probes on `/api/run`, `/api/preview`, Host and Origin handling.
- A 30-day seeded returning learner through the real grading endpoints.

**Read in code only:**
- The visualizations (Viz.tsx) beyond seeing that they are lazy-loaded.
- Timed mode countdown, "Snooze all", bookmarks, mark-known button and per-lesson undo on the course page.
- Typecheck endpoint, project undo route, theme/font settings persistence.
- Behaviour with `HOST` unset (inferred from `index.ts:510`; I ran with `HOST=127.0.0.1`).

**Not done:** `npm test` and validate (per the brief); timing with a real human, so human minutes are estimates from
measured machine latency plus reading speed.
