# e2-daily (wave 15): daily session, lesson size, placement check, practice modes, weekly review, lesson page, theme

Status: DONE (see "Verification" for what was checked and what is left to the lead).

## What changed

### Lesson size (E-06, E-08): `server/tiers-core.mjs`
- Derived core: at most **5 items, at most 2 code** (entry + capstone): first quiz, first code, capstone (d2 `reviewOf`
  alternate, else last code), one prediction (output/spot), filled to 4 with non-code items (new types first,
  prediction before a second quiz). A third code item only when the core would fall below 3.
- **Near-duplicate dedupe** by solution shape (`solutionShape`, `solutionSimilarity`, `NEAR_DUPLICATE = 0.9`):
  identifiers/short strings/numbers become placeholders, long strings (SQL) keep their words. `isString`/`isBoolean`
  are duplicates; `isMissing` is not.
- **Author-marked `tier: 'core'` always wins.** Marked code/quiz/... replace the derived practice (as before). A marked
  `written` (explain-back) or `steps` item is an extra slot: the derived set shrinks so the lesson stays at 5 (always
  keeps quiz + entry code). tierErrors still allows 6.
- `estimateMinutes` (steps now 3 min), new `readingMinutes(lesson)` (200 wpm, half-minute steps), `lessonMinutes`.
  Today's `next.minutes` and the course "time left" include reading for lessons not started.
- **New core totals** (68 active courses, archived excluded): **3,206 → 2,716 core exercises**; code in core
  1,809 → 1,293; exercise time **222 h → 173 h**, plus 22 h reading = **195 h** with reading. Courses 1–16:
  584 core, 41.8 h with reading; median core lesson **17 min** with reading (p10 14, p90 17.5; E measured 23.3).
  `tierErrors` is clean on all build JSON. One near-duplicate pair remains, author-marked:
  `express-api/.../http-todos-list` ~ `http-todos-etag` (content owner c05 may want to look).

### Daily session (E-06, E-12): `server/path.ts`, Today, Practice
- `dueQueue(now)`: reviews (`dueReviews`, e1 order), then `cardsDue`, then `redoQueue` (e1). Review modes
  `recode`/`alternate` → kind `recode`; blank redos carry `reviewMode: 'recode'` + `recodeStarter`.
- `dailySession(now)` (`GET /api/session`): ≤5 due items (reviews, cards, redo), then the next lesson's open core
  steps sliced to the profile minutes (10/20/40; 20 without a profile) after reviews and a 2-min recap (at least
  one step; reading counted if the lesson is unstarted), then one recode item if due. Returns `lesson` (from/to/total,
  text, goal), `tomorrow`, `recapPrompt`.
- `POST /api/session/done {text?, courseId, moduleId, lessonId}`: appends "Session recap (date): …" to the lesson's
  notes and records `sessionDoneOn` in `learning_state` (no schema change).
- Today (`TodayV15`, additive): `session` (present whenever anything is due), `cardsDue`, `redoDue`, `projectStep`
  (p-projects `nextProjectStep`, normalised), `weekly`, `doneForToday`, `tomorrow`. CTA = "Start today's session
  (≈N min)" when something is due, else "Continue: <lesson>"; closing "Done for today · Tomorrow you start with …".
  Plan shows the true review count, "Cards due (n)", Redo, "Learn … today: steps 1–3", Project step, Stretch.
- Practice runs the session as one playlist (lesson text in a "Read first" panel above lesson steps), then a recap
  view (what you did, the one-sentence prompt saved to notes, tomorrow, "Finish for today", "Continue: <lesson>").
  The daily-review summary also gets "Continue: <lesson>".

### Placement check (E-05): `practiceSet` mode `check`
- Units = modules, split into groups of ≤3 open lessons. Per unit: a quick probe from its first lesson (non-quiz
  preferred; quiz/output/fill/match/spot/parsons/trace/estimate) then the quickest core **code** item of its last lesson with code.
- Units are added until the run reaches 15 estimated minutes (≥1 unit); `available` = units left, plus
  `budgetMinutes`/`minutes`. Items carry `unit {key, title, lessons[]}`; "mark known" marks all of a unit's lessons.
- Client: stops early after 2 units missed or skipped; unanswered items count as skipped; `allowHelp={false}`; no
  lesson link during the check. Copy fixed on Today, course page, Practice, onboarding ("about 15 minutes …").

### Practice modes (E-14): `PracticePage.tsx`
- Daily review (reviews + cards + redo + stale refreshes), Drill (`GET /api/drill`: studied lessons only via
  `studiedLessons()`, unsolved core excluded, archived only when chosen; `lesson=` filter), Placement check, Timed
  round (drill + countdown + per-item times and average in the summary). "Anything", "Due reviews", "Refresh solved"
  and "New material" are gone from the UI; old `?mode=` links map (due/solved → daily, any/unsolved → drill).
  Server modes are unchanged for compatibility. Method chip counts: `GET /api/drill/counts`. "Mock interview" card → `/mock`.

### Weekly review (new): `weeklyReview`, `weeklyState`, `finishWeekly`
- Offered on Today every 7 days (since the last one, or since the first submission) when there was activity this week.
  `/?weekly=1` panel: stats, modules that moved (core before → after), exercises missed ≥2 times with miss tags, a
  "what I'd explain to a colleague" note saved to the lesson worked on most, next week's 3 lessons, project step and
  review load (`reviewForecast(7)`). `GET /api/weekly`, `POST /api/weekly/done` (also "Skip this week").

### Lesson page (E-16, E-19)
- Rail labels number within type *and* rail group (no more "Code 1, 3, 5").
- Closed-book capstone: the last open core step (cores of ≥3) hides the lesson column on desktop (`data-closed`), with
  "Show the lesson text".
- Pretest: first visit to an unstarted lesson with an extra quiz/output d≤2 → one question before the text (grades
  with context `check`, so a wrong guess schedules nothing and is not a weakness), "Go to the lesson".
- Lesson-complete card: goal recap ("You can now …"), e1's `lessonSummary` (first try / after retries / assisted,
  "(N to redo)"), level-up / daily goal / streak moments shown in the card, one-line reflection saved to notes
  (`POST /api/lesson-reflection`).
- Course page: all practice-lab (optional) modules collapse into one "Extra practice (review pool)" group at the end;
  "Drill this course"; "Placement check".

### Theme (E-17)
- `theme.tsx`: first run follows `prefers-color-scheme` (and keeps following it until the learner toggles); only a
  toggle is stored. The theme is mirrored in a `bootforge-theme` cookie.
- `engine-routes.ts` preview: explicit light scheme (white background, dark text) by default, dark scheme when the
  cookie says dark. No more `color-scheme: light dark`.

## Not done / for the lead
- **`client/index.html`** (not mine) still applies dark before paint on a light OS first run, then React switches it:
  see `paths` in my JSON for the one-line script change.
- **`shared/tracks.ts` PATHS** (C R9): requested in my JSON `paths`.
- ExercisePanel's toast logic (`else if` after lessonCompleted) still swallows level-up/goal toasts outside lessons'
  card; the lesson card now shows them, so nothing is lost in lessons (e1's file, not changed).
- `server/index.ts` `/api/practice` validation is unchanged; drills use the new `/api/drill` route.

## Contracts
- Additive types (end of `shared/types.ts`, e2-daily block): `SessionItemKind`, `PracticeModeV15`, `PracticeItemV15`,
  `PracticeSetV15`, `DailySession`, `TodayProjectStep`, `TodayV15`, `WeeklyReview`. `/api/today` returns `TodayV15`.
- `client/src/api.ts` `dailyApi`: today, session, finishSession, weekly, finishWeekly, reflect, practice, drill, drillCounts.
- Routes: `GET /api/session`, `POST /api/session/done`, `GET /api/weekly`, `POST /api/weekly/done`,
  `POST /api/lesson-reflection`, `GET /api/drill`, `GET /api/drill/counts`.
- `server/path.ts` exports `dueQueue`, `dailySession`, `finishSession`, `weeklyState`, `weeklyReview`, `finishWeekly`,
  `appendNote`, `drillable`, `drillCounts`, `projectStep`, `lessonReadingMinutes`.
- Content authors (batch 2): the core rules above; one quick d1/d2 item and one core code item per module make the
  placement check work.

## Late changes (after the lead's messages)
- f-formats: quick placement probes = quiz/output/fill/match/spot/parsons, `estimate`, and `trace` only with ≤2
  checkpoints of one variable each (`isQuickProbe` in insights.ts); timed-round budgets trace 120 s, estimate 120 s,
  review 240 s, branch 180 s. Review-candidate choice is e1's (learning.ts), not changed here.
- Placement code probe = the quickest core code item of the unit's last lesson with code (usually the d1 entry), so
  about three units fit 15 minutes (with the capstone, every unit cost 8 min and a run held only one).
- e1: Practice passes `reviewMode` / `recodeStarter` / `allowHelp`; the lesson card shows `grade.lessonSummary`
  (first try / after retries / assisted, "(N to redo)" or "· mastered").
- Session dedupe: a core step already served as a review is not repeated in the lesson slice.

## Verification
- `npm run typecheck`: clean (see final message for the last run). `npx vitest run tests/path.test.mjs`: 24/24
  (new tests: 2-code cap, near-duplicate dedupe incl. SQL strings, explain-back slot, reading time, placement units and
  the 15-min budget, drill scope, daily session composition + recap note + closing state, weekly review + note).
- `npm run build` clean. Scratch server on 8131 (scratch BOOTFORGE_DATA), seeded through the real API plus backdated
  `review_items`; headless Chrome (own profile, port 9431) at 1280×800 and 390×844, dark and light: Today (session CTA,
  closing state), weekly panel, Practice form, session step + "Read first", session recap, course page, pretest,
  closed-book capstone, placement check. **No horizontal overflow on any of the 28+8 shots.** First run follows the
  OS theme (light OS → light, dark OS → dark). Preview HTML: cookie dark → `color-scheme:dark` + dark background,
  otherwise light. Screenshots: scratchpad `e2-daily/shots/`. Server and Chrome stopped by PID.
- Not verified in a browser: the timed-round summary and the placement early stop (logic only; typecheck clean).
