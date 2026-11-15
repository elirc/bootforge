# Seat 4: Product features and whole-app UX

Reviewer: seat 4 (product lead + learner who has used boot.dev, Exercism, Anki, Duolingo, LeetCode).
Method: read README, HANDOFF wave 14, ui-audit-report, report/03; read every client page/component and server/index.ts, learning.ts, insights.ts, db.ts, content.ts, interactive-core.mjs. Ran the server on :8095 with `BOOTFORGE_DATA` in the scratchpad, so the real `data/progress.db` was never touched, and probed the endpoints with scripts. The browser extension was not connected, so there are no screenshots. UI claims come from the code. Both scratch processes were stopped.

---

## 1. Verdict

The engineering is careful and the old UI audit is almost fully paid down. The product, though, has grown by accretion. It has six top-level destinations, six practice modes and a separate Study modes page, plus a Skill check, a Daily review link, a review queue and "shakiest skills". Each one starts a session differently, and nothing says "do this now". Worse, the integrity of the core loop is weak. Revisiting a solved exercise (which is exactly what reviews and refreshes do) pre-fills your old passing answer and shows its explanation. Every closed format (quiz, match, parsons, spot, steps, fill: about 7,000 exercises) can be guessed until it passes and still be recorded as "Solved independently" with full XP. Incentives point the wrong way: the daily goal is XP, XP comes almost entirely from *new* solves, and self-rated flashcards pay XP. The fix is not more features. It is one "Today" queue, honest mastery, and cutting or merging four entry points.

---

## 2. Feature-by-feature

| Feature | Verdict | Reason |
|---|---|---|
| Dashboard | **Rework** | Seven blocks above the catalog, and three "what next" sources that can disagree (resume, Continue shelf, path recommendation). |
| Track chips / filters | Keep | Clear, URL-synced, per-track progress. |
| Learning paths + "what next" | Keep, rework | Good idea. The "complete = 100% of every exercise" rule makes the path bar useless for months. The choice lives in localStorage, so it is lost on export. |
| Course page | Keep | Module rollups, "Best after", Skill check button. Solid. |
| Lesson page | Keep | Well built (view switcher, tabs, course-end card). The review banner is hidden in the most common review case (F3). |
| Exercise panel / grader feedback | Keep, rework | Excellent test diffs for code. Quiz and steps misses teach nothing. Old answers auto-restore on solved items (F1). |
| Hints | Keep | Honest assistance tracking. |
| Solution reveal | Keep | Correct "view after solve = reference" rule. Leaks in skill check (F7). |
| Drafts | Keep | Fixed per the audit (only after an edit; removed on pass). |
| Submission history | Keep, rework | Keep it collapsed. Do not auto-load the latest answer into the editor for solved items. |
| Practice builder | **Merge** | Becomes "Custom drill" under Today/Practice. Defaults are wrong (F5). |
| Practice modes: Due reviews, Anything | **Cut** | "Due" duplicates Daily review. "Anything" is a random 15k-item pool with no learning rationale. |
| Study modes page | **Merge** | It is only a launcher for `/practice?type=X`. Make it a format filter row in Practice and free the nav slot. |
| Skill check | **Rework** | Measures, but does not place (F8). Leaks assistance (F7). One 4-option item per lesson is a weak signal. |
| Daily review | Keep, **promote** | The best feature. It should be the home screen, not a link in a card. |
| Spaced review scheduler | Keep, fix | The mechanics are sound (transfer, lesson + concept units, retarget-not-clear). Undermined by F1 and F2. |
| Miss-reason tags | Keep | Cheap and useful. |
| Shakiest skills | Keep, move | Belongs in Today, not buried mid-way down My learning. |
| Project evidence | Keep, demote | Fine as self-report. Surface it at course end of the Guided projects, not as a big form on My learning. |
| Bookmarks | Keep | Duplicated on Dashboard and My learning; fine. |
| Stats / heatmap | Keep | Good. Heatmap counts flashcard flips the same as d3 challenges. |
| Badges | Rework | Volume badges (Explorer-5, solves-1000) reward hopping and quantity. Add mastery and review badges. |
| XP / levels | Rework | XP for flashcards; 0 XP for refresh; +5 for reviews. The economy pays for novelty, not retention. |
| Streaks | Rework | Any pass, including one self-rated flashcard, keeps the streak. |
| Daily goal | **Rework** | It is in XP, so it pushes away from review (F6). |
| Notes | Keep | Good autosave and export. Not in the nav. |
| Playground | Keep, demote | Useful, but does not deserve a bottom-nav tab. It should grow into a project workspace (new feature 6). |
| Settings / backup / export / import | Keep | Careful design. Missing a one-click restore. |
| Search | **Rework** | Slow, substring-only, never returns courses, dashboard-only (F12). |
| Visualizations | Keep | Distinctive. A genuine differentiator vs boot.dev. |
| PWA / mobile | Keep | Manifest, icons, bottom nav, 44px targets. Bottom nav slots are spent on the wrong destinations. |

---

## 3. Findings ranked by impact

**F1. Reviews and refreshes hand you the answer. Impact H, effort S.**
Evidence: `client/src/components/ExercisePanel.tsx:226-229` sets the result *and* the answer from `submissions[0]` whenever there is no draft, and drafts are deleted on pass (line 285). After an independent pass, the scheduler *prefers already-solved* candidates (`server/learning.ts:128-132`, the +20 tier when `cheapRetrieval`). Daily review also adds "refresh" items that are solved by definition (`server/insights.ts:180-183`).
So when a learner opens a review target, the editor already holds the previous passing code, or the quiz option is pre-selected. The panel shows "Passed", "Why this works" and the reference solution in a `<details>`. Clicking Submit clears the review for +5 XP (`learning.ts:211-217`).
Verified on the scratch server: `GET /api/exercise-state` for a solved quiz returns `answer: "3"`, `pass: true`, plus the explanation.
Recommendation: when `exercise.status === 'solved'`, mount with the starter (or blank) and no restored result. Keep the old submission only inside Submission history, behind a "Show my previous answer (counts as assistance)" control. In review and refresh contexts, also collapse the "Solved independently" badge.

**F2. Guess-until-pass counts as "independent". Impact H, effort S–M.**
Evidence, verified: three wrong quiz answers, then the right one, gave `mastery: independent` and +5 XP. The scheduler does book a review, but the mastery and XP are already granted.
`saveSubmission` only checks hints and reveals (`server/db.ts:155`). `recordSolve` (`db.ts:95`) ignores `attempts`. Match gives per-pair right/wrong, parsons gives "first problem at line N", spot gives missed vs extra counts, fill gives per-blank and steps per-checkpoint (`server/interactive-core.mjs:113-160`). All of them converge by iteration.
These formats total 7,038 exercises (quiz 1,666 + fill 1,135 + spot 1,435 + parsons 1,029 + steps 954 + match 819). With the measured 71% longest-option tell in quizzes, guessing is cheap. The "No Training Wheels", "Self-Reliant" and "Challenge Accepted" badges, plus the independent bars on My learning and Stats, are therefore inflated.
Recommendation: for closed formats, `independent` only if passed on the first graded attempt. Otherwise use a new `retried` mastery: half XP, shown as assisted-ish, and it schedules a 1-day review. Code exercises keep iterate-against-tests, since that is legitimate. `progress.attempts` already exists.

**F3. The lesson-page review banner disappears for solved targets. Impact H, effort S.**
Evidence: `client/src/pages/LessonPage.tsx:173` shows `activeReview` only when `active.status !== 'solved'`. Per F1, most "keep fresh" reviews target solved exercises.
The review card's "Practice this skill →" (`LearningPage.tsx:152`) deep-links into the lesson. The learner lands on an exercise marked "Solved independently", with the old answer filled in and no hint that this is a review.
Recommendation: drop the status condition. Better, route review links into the Today/daily session rather than the lesson page.

**F4. Too many overlapping ways in. Impact H, effort M.**
The ways to start practicing:
- `/practice` with six modes (daily, unsolved, due, solved, any, check)
- `/study`, nine format cards that each link to `/practice?type=…&mode=unsolved|any`
- the course-page Skill check
- the Dashboard "Daily review (N)" link
- My learning "Start daily review"
- per-review "Practice this skill →", which goes to the lesson page, not a session
- Shakiest skills "Practice this skill →" (`mode=any&skill=`, which mixes solved and unsolved)

Top nav (`client/src/App.tsx:105-112`) spends six slots on Courses / My learning / Practice / Study modes / Stats / Playground. Notes has no slot. "Daily review" vs "Due reviews" differ only by the refresh items.
A learner coming from Duolingo or Anki expects one button. Recommendation:
- Nav becomes **Today · Courses · Practice · Progress · Notes**, with Playground and Settings in an overflow menu.
- Today = due reviews + shakiest-skill drill + next lesson on your path.
- Practice = custom drill, with the formats as a filter row (absorbs Study modes).
- Progress = Stats + My learning merged; they already share `learning-metrics` cards.
- Skill check stays a course-page action plus onboarding.

**F5. Practice defaults to random new material from all 73 courses. Impact H for new users, effort S.**
Evidence: `PracticePage.tsx:45` defaults to `unsolved` with `courseId = ''`. A fresh-database probe of `/api/practice?mode=unsolved` returned Blog & CMS, Design Interview Leveling, Full Mock Loops, Auth Flows, System Design for CRUD… for a learner who has solved one JS quiz. Stats also says "Start a practice drill" (`StatsPage.tsx:163`), and the daily goal says "A quick practice drill usually covers it" (`DailyGoal.tsx:45`).
Recommendation: default to `daily` when anything is due. Otherwise scope to the chosen path's current course, or to the started courses (`pathOverview().inProgress`).

**F6. The incentive economy rewards novelty and self-rating, not retention. Impact M–H, effort S.**
Evidence: XP is only for first solves (`db.ts:100`). Refresh re-solves earn 0 (verified). Clearing a review earns +5. A self-rated flashcard "good" earns 5 XP and counts as solved (verified: `xp 5, mastery assisted`). The streak is any passing submission, flashcards included (`db.ts:312-327`). The daily goal is XP (`db.ts:244`). Flipping all 1,489 flashcards would yield about 7,400 XP and badges with no verified recall.
Net effect: on a day with 10 due reviews, doing the reviews earns about 50 XP, while 10 new quizzes earn more. The goal bar nudges you away from the reviews.
Recommendation:
- Daily goal options become "clear today's queue" (reviews due + N new) or minutes; XP stays as flavor.
- Flashcards earn 0–1 XP.
- A streak day requires either the due queue cleared or one gradable pass.
- Refresh passes earn +2.
- "Explorer: touch 5 courses" goes; "Spaced Out 100" and "Kept 50 skills fresh" come in.

**F7. Skill check leaks permanent assistance. Impact M, effort S.**
Evidence: `server/index.ts:319-322` skips only `scheduleReview` for probes. `recordReveal` still runs. Verified: revealing a probe with `context: 'check'` sets `revealed=true`, which permanently caps that exercise at assisted and 0 XP (`db.ts:100`). The check banner says "Answer without hints or reveals", but the ExercisePanel still renders both buttons (`ExercisePanel.tsx:406-407`).
Recommendation: hide Hint and Reveal in check sessions and show only Submit / Skip ("I don't know this yet").

**F8. Skill check measures but never places. Impact M, effort M.**
Evidence: the summary (`PracticePage.tsx:223-233`) only links lessons. Nothing is stored, and paths count a course complete only at 100% of exercises (HANDOFF wave 14). The signal is also weak: one random item per lesson, and quizzes have four options (1,659 of 1,666), so there is a 25% guess rate (`insights.ts:159-161`). Stated aim (README): "so working engineers can skip what they know". They cannot.
Recommendation: two probes per lesson; pass both → store `tested_out` for the lesson (new `learning_state` key or a small table). The path, Continue shelf and course CTA then treat it as done. Its exercises are seeded as 7-day refresh reviews rather than "new".

**F9. Completion thresholds make progress invisible. Impact M, effort M.**
Evidence: median lesson has 12 exercises, p90 is 20, max 31 (1,214 lessons). A lesson is "complete" only at 100% (`LessonPage.tsx:172`). The job-ready path requires 28 courses = **6,981 exercises** in "about 34 weeks", roughly 29 a day. The path bar reads 0/28 courses for the first month.
Recommendation: show path progress in lessons, not courses. Define course "complete" as all teaching lessons ≥80% with the d3 challenge solved, and make the lab and the remaining variants optional "mastery" extras. boot.dev and Exercism both separate "done" from "100%".

**F10. A wrong quiz or checkpoint answer teaches nothing. Impact M, effort S (engine) / M (content).**
Evidence: `server/index.ts:259` returns "That answer does not satisfy the prompt. Try again." The explanation arrives only on a pass (`index.ts:262-264`), so the loop is: guess, then guess again. Steps behaves the same way ("Re-read this step and predict again.").
Recommendation: after the first miss, show the explanation, marked as assistance (or show per-option rationales where content has them), and lock in `retried` mastery (F2). This turns a miss into a teaching moment instead of a lottery.

**F11. The dashboard is a wall of "what next". Impact M, effort S.**
Evidence: `client/src/pages/Dashboard.tsx:117-175` stacks search, a resume card with four links and a daily goal, bookmarks, the Continue shelf, the path card, and a Study modes link, all before the catalog.
"Pick up where you left off" is really "last opened" (the resume is posted on every lesson view, `LessonPage.tsx:158-167`; audit P3-28). It can disagree with Continue's "next lesson" and with the path's "Next up". A new user sees "Choose a path" and "Start with JavaScript Fundamentals" as two different CTAs.
Recommendation: one primary CTA, computed in this order: due reviews → in-progress path course next lesson → path next course. Show the others as small secondary links.

**F12. Search is slow, crude and dashboard-only. Impact M, effort S–M.**
Evidence: `server/content.ts:133-154` re-lowercases every lesson and prompt per query. Measured 156–1,113 ms per request ("map" 1,113 ms, "idempotency" 740 ms), on top of a 250 ms debounce.
Matching is substring-only, so "map" hits "sitemap". Courses are never results: the query "React Fundamentals" returned 60 lessons and exercises, but not the course. Exercise titles outrank lessons (score 4 vs 3), so results drown in drill variants: "Reimplement map" appears twice in the top 6. The deferred backlog already lists this.
Recommendation: build a lowercased index once at `loadContent`, use word-boundary scoring, put courses first and then lessons, collapse variants, and expose it as a global Ctrl+K palette.

**F13. Review counts disagree across the app. Impact M, effort S.**
Evidence: the Dashboard and My learning count review *skills* (`learning.reviews.length`). Daily review dedupes by exercise (`insights.ts:172-176`). One failed spot or fill attempt in my probe created a lesson review plus several concept reviews ("Debugging", "Idempotency", "Outbox", "SQL Transactions"). The queue lists each as a separate card, so "12 due" can become a 7-item session.
Recommendation: count and list by distinct target exercise, and group concept labels under one card ("Covers: Debugging, Outbox").

**F14. The nav spends space on the wrong things. Impact L–M, effort S.**
Notes is reachable only via text links (Dashboard, My learning). The phone bottom nav (fixed six columns) gives tabs to Study and Playground but none to reviews. See F4 for the proposed set.

**F15. Path choice is not portable. Impact L, effort S.**
`bootforge:path` is stored in localStorage (`Dashboard.tsx:224`), so it is absent from exports and differs per device. Since progress is server-side, store it in `learning_state`.

**F16. No restore button. Impact L, effort S.**
Settings documents a manual stop/copy/delete-WAL procedure (`SettingsPage.tsx:164`). For a single-user local app, "Restore this backup" (snapshot first, then reload) is the expected affordance.

**F17. Assisted is permanent per exercise, and the UI never says how to recover. Impact L, effort S.**
`db.ts:95` never upgrades assisted to independent; that is correct by design, since the review uses another exercise. But the badge "Completed with assistance" gives no next step. Add a line: "Your review of this skill will use a different exercise to confirm it."

**F18. Heatmap and streak weigh everything equally. Impact L, effort S.**
A flashcard flip counts the same as a d3 challenge. Use XP (or weighted passes) for heatmap intensity, and add a "reviews cleared" overlay.

---

## 4. New features, ranked

1. **Today queue as the home route** (`/today`; the Dashboard becomes `/courses`). Effort M (mostly client; one aggregate endpoint).
   - Sections: due reviews (deduped, from `dueReviews()`), then one "shakiest skill" mini-drill (`weakSkills()[0]` → `practiceSet({skill})`, unsolved only), then "next lesson on your path" (`pathOverview().recommendation`).
   - The progress ring reads "queue cleared", not XP.
   - Uses only existing data. It absorbs the Daily review mode, the Due mode, the dashboard links and the DailyGoal card.

2. **Honest mastery** (F1 + F2 + F10 as one change). Effort S–M.
   - New `retried` mastery for closed formats.
   - Blank editor on re-solve.
   - Explanation after the first miss counts as assistance.
   - Data: `progress.attempts`, `submissions`. Needs a mastery migration rule for old rows (leave them as-is).

3. **Placement onboarding plus test-out.** Effort M.
   - First run asks three questions: role/path, prior experience, minutes per day.
   - Then it offers a Skill check of the path's first two or three courses.
   - Passed lessons are stored as `tested_out`; the path skips them and seeds refresh reviews.
   - Reuses `practiceSet({mode:'check'})`, `PATHS` and `pathOverview`.

4. **Command palette and keyboard-first flow.** Effort M.
   - Ctrl+K: search courses, lessons and exercises, plus actions ("Start daily review", "Open notes for this lesson", "Toggle theme").
   - In a lesson: `J`/`K` move between exercises, `H` hint, `N` next, `Esc` back to the lesson text, `?` shortcut sheet. Ctrl+Enter submit already exists.
   - Backed by an indexed `searchContent`.

5. **Mastery map** (in Progress, per course). Effort M.
   - A grid of modules × lessons; each cell is coloured by independent / assisted / retried / tested-out / review-due, with click-through.
   - Data already exists: `/api/courses/:id` per-lesson counts plus `allProgress().mastery` and `allReviews()`.
   - Replaces the 24-card skill grid as the main view; the 166 concept skills become a filterable list underneath.

6. **Project workspace** (grows out of the Playground). Effort L.
   - Multi-file tree (in-memory files written to the grader temp dir), a `node --test` runner with per-test results reusing the `CheckItem` UI, and saved projects in a `projects` table.
   - Attach it to Guided projects 47–50 and 72 ("Ticket to Merged PR"), and auto-create project evidence from passing suites.
   - This is the biggest gap vs boot.dev's guided projects and Exercism's local CLI, but depends on the deferred runner limits (heap cap, semaphore).

7. **Weekly review page** (`/progress/week`, no email). Effort S.
   - Last 7 days of activity (`activityDays`), reviews cleared (`review_log`), new vs retried vs independent, miss-reason breakdown, shakiest skills now vs last week, and notes written.
   - "Copy as Markdown" for a journal.

8. **Export to Anki.** Effort S.
   - TSV of flashcards (front = prompt, back = `back`) plus missed quizzes and outputs as cards, filterable by course or "my misses".
   - Data comes from content plus `submissions`. A good fit for flashcards, which are self-rated anyway; Anki does that loop better.

9. **AI tutor hook, local-first.** Effort S.
   - An "Ask for help" button on a failed code submission builds a prompt from the exercise prompt, the learner code, the failing checks and the miss tag. It copies to the clipboard and counts as assistance.
   - An optional user-configured endpoint can come later. Course 71 already teaches working with assistants, so this closes the loop without adding network dependence.

10. **Restore from backup** button (F16). Effort S.

**Remove or merge, summary:**
- Merge Study modes into Practice, and Stats with My learning into Progress.
- Cut the Due reviews and Anything practice modes.
- Move the Playground off the primary nav.
- Remove the Explorer-5 badge.
- Flashcards stop paying meaningful XP.
- Skill check stays only as a course action and in onboarding.

---

## 5. Unresolved items from the earlier UI audit (2026-10-09)

The audit is almost entirely resolved. Verified in code:
- P1-1 errorElement and catch-all
- P1-2 blocked = busy-only
- P1-3 empty output guard
- P2-1 memoized Markdown
- P2-2 draft only after an edit, plus removeDraft
- P2-3 reset button
- P2-4 reveal after solve has no assistance
- P2-5 module and course rollups
- P2-6 panel focus
- P2-7 tablist with roving tabindex
- P2-8 editor focus ring and label
- P2-9 defer uses setRetry
- P2-10 review banner (but see F3)
- P3-1 focus refresh
- P3-3 restoredLatest ref
- P3-5 quiz drafts store option text
- P3-6 replace navigation
- P3-7 view switcher
- P3-12 favicon, theme-color and pre-paint background
- P3-14 chunk split
- P3-17 hints aria-live
- P3-20 Ctrl+Enter
- P3-21 written character counter
- P3-22 playground initializer
- P3-23 course order
- P3-24 Enter navigates
- P3-26 course empty/error states
- P3-27 optgrouped, sorted evidence select
- P3-29 loading placeholder
- P3-32 shared run.ts
- P3-33 moduleCount shown

Still open or only partly addressed:
- **P3-28**: "Pick up where you left off" is still "last opened" on the Dashboard. CoursePage now labels it "Last visited", but the Dashboard does not (feeds F11).
- **P3-30**: rubric criteria are still not stored with submissions. Restore clears them; a comment was added instead of a fix.
- **P3-36**: the Playground language still rides in `Draft.criteria[0]` (`Playground.tsx:17-18`). It is now documented in a comment.
- **P3-2**: `toggleBookmark` still sends `!data.bookmarked` from the render closure (`LessonPage.tsx:229`). This is harmless because the button is disabled while busy.
- **P3-35**: not verified in this pass.
- **New regression of P2-10's intent**: F3. The banner exists but is suppressed for solved review targets, which are the majority after independent passes.
- **Deferred wave-14 backlog item in my seat**: the global search palette and course-returning search (F12, feature 4) are still open.
