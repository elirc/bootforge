# e1-engine (wave 15): notes and contracts

Status: DONE. Gates: `npm run typecheck` clean; `npx vitest run tests/learning.test.mjs tests/drafts.test.mjs` (see the end).

## Contract for e2-daily (server/learning.ts), unchanged since first published

```ts
import type { Exercise, ReviewItem, ReviewMode, RedoItem, ReviewForecastDay, LessonMastery } from '../shared/types.ts';

/** 'recode' = same exercise from a blank editor; 'alternate' = its reviewOf twin (blank editor);
 *  'card' = flashcard (Again/Hard/Good/Easy); 'check' = a quick verified item (quiz/output/spot/…). */
export type ReviewMode = 'recode' | 'alternate' | 'card' | 'check';   // also exported from shared/types.ts

/** Due review items (NOT flashcards), most overdue first. Only items from studied lessons. Items that are also in
 *  redoQueue(now) are left out (the redo answers both). The full queue, uncapped: cap it yourself. */
export function dueReviews(now?: Date): ReviewItem[];
/** Due flashcards (mode 'card'), most overdue first, then up to NEW_CARDS_PER_DAY (10) never-rated cards from the
 *  deck (reason 'New card in your deck', intervalDays 0). Deck = cards of completed lessons + the practice-lab
 *  Recall Deck of a course once all its core lessons are complete/tested out. */
export function cardsDue(now?: Date): ReviewItem[];
/** One row per local day, day 0 = today (includes everything overdue). */
export function reviewForecast(days?: number /* default 14 */, now?: Date): ReviewForecastDay[];
/** Blank-editor starter: imports + exported signatures with empty bodies (the original starter's signature line
 *  wins, so hidden params stay hidden); debugging/ticket/pr-review/test-writing or a starter with real code and no
 *  placeholder restart from the original starter. Never contains solution bodies. */
export function recodeStarter(ex: Exercise): string;
/** Core items passed only with help from a previous local day (kind 'redo', blank: true, starter for code), plus
 *  remediation items queued by miss tags (kind 'remediation', blank: false). Oldest first. */
export function redoQueue(now?: Date): RedoItem[];
export function lessonMastery(lessonKey: string): LessonMastery | null;
export function lessonMasteryAll(): Map<string, LessonMastery>;
export function effortXp(ex: Exercise, priorFails?: number): number;
```

Types are in the `e1-engine` block at the end of `shared/types.ts` (ReviewItem additions: `mode`, `itemId`,
`intervalDays`, `exerciseType`, course/module/lesson ids and titles, `starter?`; `RedoItem`, `ReviewForecastDay`,
`LessonMastery`, `Confidence`, `CourseGrowth`, `Calibration`; GradeResult additions below).

### Grading requests

Every grade route accepts `context: 'review'` and `confidence: 'sure' | 'unsure'` (read in `recordGrade`).
- `context: 'review'` = answered from a blank editor (review session / redo). A `recode` or a redo only counts with
  it (the lesson page pre-fills the last answer, so a resubmission there is practice). Card, check and alternate
  reviews count with or without it. A pass with it and no fresh help upgrades an assisted item to independent.
- Client: `setGradeExtras(...)` in `client/src/api.ts`; ExercisePanel sets it itself from its props.
- GradeResult adds `firstTry`, `confidence`, `confidentMiss`, `reviewRating` (1–4), `nextReviewAt`, and
  `lessonSummary: LessonMastery` on the pass that completes a lesson's core set.

### Routes (server/learning-routes.ts, registered from index.ts)

- `GET /api/reviews/queue` → `{ reviews, cards, redo, forecast }`.
- `GET /api/lesson-mastery/:c/:m/:l` → `LessonMastery`.
- `POST /api/explain-miss { exerciseId }` → `{ explanation }` after a confident miss (records help).
- `GET /api/help-options?exerciseId=` → `{ firstLine: boolean, parsons: { url, title } | null }` (records nothing).
- `POST /api/first-line { exerciseId }` → `{ line }` (records help, like a hint).
- `/api/learning` adds `redo`, `newCards`, `forecast`; `skills[]` (modules) add `lessons`, `lessonsComplete`, `lessonsMastered`.
- `/api/activity` adds `growth` (courses with lesson progress, outcomes reached), `calibration`, `evidence`;
  `courses[]` add `lessonsStudied` (all courses still returned; smoke counts them).

### ExercisePanel props (new, all optional)

`reviewMode`, `recodeStarter`, `allowHelp` (default true; false hides the whole help ladder and Reveal, for the
skill check), `lessonUrl` ("Open lesson ↗", hidden for recode/alternate), `askConfidence` (default: core items and
any reviewMode; never for flashcards/written). With `reviewMode` the panel uses its own draft slot
(`<id>#review`), restores no history/hints/reveal, counts hints from zero, and treats a solved item as re-solvable.

## What changed

- **`server/scheduler.ts` (new, ~190 lines):** FSRS-4.5 (default weights) stability/difficulty, `learn`, `review`,
  `ratingFor`, `cardRating`. Code ladder day 1/7/30 (exact dates, no jitter), then FSRS; no 30-day cap; retire
  after 2 consecutive passed reviews at ≥21-day intervals; Again = next day (6 h after a confident miss).
- **Item kinds:** core code → `code` (ladder); flashcard → `card`; written → not scheduled; other verified formats
  (incl. new f-formats types and non-core code) → `check-once` in a lesson with core code (one next-day check),
  else `check` (FSRS). Checks are served by a sibling of the same lesson (its review twin, same format, optional,
  never an unsolved core item); code by itself, or its `reviewOf` twin on odd rungs/after an assisted pass.
- **Ratings (verified):** miss or helped pass → Again; pass after misses or "Not sure" → Hard; clean → Good.
  Flashcards use their own rating ("Easy" now schedules much later than "Good").
- **Studied-only:** items are only created from the learner's own (non-review) submissions; answering a review
  moves only that item and never creates an item for the served exercise. Probes create nothing.
  `cleanupReviews()` (server start) removes items of unstudied lessons and re-targets missing/unstudied serves.
- **db.ts (additive):** `submissions.confidence/verified/review`, `progress.first_try/help_at`, `review_log.rating/
  mode/age_days`, tables `review_items` and `remediation`, `learning_state.engineV2At`. `migrateLegacyReviews()`
  copies old `reviews` rows into items once (old table kept untouched); an import of a pre-wave-15 export
  rebuilds items from its `reviews`. `allReviews()/saveReview()/removeReview()` are a compatibility view over
  `review_items` (skill_id = item id). Export adds `review_items`, `remediation`, `mock_sessions` (skipped if absent).
- **Assistance:** help (hint, reveal, first line, "here is why") is timestamped (`help_at`); help newer than the
  last pass makes the next pass assisted; earlier help also does unless the pass is a blank-editor redo.
- **Mastery gate:** a lesson is mastered when every core item has an unassisted pass (legacy solves and tested-out
  lessons count; self-rated core items count when passed without help). Assisted core items are in `redoQueue`
  from the next local day. Path progress is not blocked (completion is unchanged).
- **XP (E-11), from the switch on only:** code and written = authored XP; flashcards 2 XP on the first recall;
  every other format ≤ 5/10/15 by difficulty (half a code item or less), ×0.5 after one wrong try, ×0.25 after
  two+. Review bonus (5) not for cards. **Streak:** since `engineV2At`, a day needs an auto-graded pass, a cleared
  non-card review or a passed project step; days before the switch keep the old rule. Existing XP totals untouched.
- **Badges:** volume badges (solves-*, xp-*, independent-*, challenges-10, typescript-50, explorer-5) are no longer
  awarded; ones already announced (or earned, if nothing was ever recorded) show as `legacy: true`. New:
  `mastered-1/10`, `recode-1`, `review-30d`, and `skill-<course>` milestones (all core lessons mastered + one code
  item re-coded ≥28 days after learning) for courses the learner works in.
- **Remediation:** two concept-tagged misses in a lesson queue its worked example (steps) + one optional code item
  (not a review twin); a syntax tag queues the lesson's Parsons version (reviewOf first). Done on pass.
- **Progress UI:** Overview lists only courses with studied lessons, "What you can do now" (outcomes reached when
  every core lesson is mastered — coarse rule, documented in `courseGrowth`), calibration tile; Skills shows module
  cards by lessons mastered (concept cards removed); Reviews shows the whole queue (reviews/cards/redos), a 14-day
  forecast, the redo list, mode tags; Library drops the manual evidence form and shows evidence rows (grouped per
  project step, older manual rows marked self-reported). Achievements: skill milestones and a Legacy group.
- **ExercisePanel:** Re-code banner, Sure/Not sure chips (sessionStorage), "Surprised? Here is why", review result
  line, hint ladder (failing case → authored hints → first line → Parsons link → reveal), `allowHelp`, effort XP
  badge, and (v-grader request) Run hidden with a note for `suite` (testEx) and `env: 'dom'` exercises.
- `shared/types.ts` also gained `CodeExercise` optional `forbid`, `structure`, `env`, `html`, `suite`, `refactor`
  (v-grader request); `client/src/api.ts` `PublicExercise` gained `env`, `suite`, `forbid`, `refactor`.

## Edits outside my list (small, for the lead)

- `server/index.ts`: the `options` line in `recordGrade` (passes `context`/`confidence`), one import and
  `registerEngineV2Routes(app)`. `client/src/api.ts`: the `withContext` line now merges `gradeExtras`.
- New files: `server/scheduler.ts`, `server/learning-routes.ts`.

## For the lead / other owners

- **tools/smoke.mjs** check "alternate review is scheduled with a different exercise" (after reveal + solve of a
  code item): items now record the item itself; with a `reviewOf` twin the assisted item is served by the twin, else
  it is a `recode` of the same exercise (`exerciseId === sourceExerciseId`). Relax to "a review item exists for
  pub.id" if the smoke exercise has no twin.
- **LessonPage** (not mine): `activeReview` banner says "Solve this without hints to clear it"; for `mode` recode
  that only counts from a blank editor. Pass `reviewMode={activeReview.mode} recodeStarter={activeReview.starter}`
  to ExercisePanel, or change the banner. The lesson-complete card can read `grade.lessonSummary`
  ("N first try · N after retries · N assisted", "complete (N to redo)"). CoursePage can use
  `GET /api/lesson-mastery/...` for "complete (2 to redo)" per lesson.
- PracticePage "Open lesson ↗": pass `lessonUrl` to the panel instead, so recode items hide it.
- `README`/guide text: XP/streak rule switch (above) should be mentioned in README ("Existing totals stay").
- Weak-skill link on Progress uses `/practice?mode=any&skill=…`; if e2 removes `any`, point it at the drill.

## Not done

- No server-side proof that a recode was typed from blank (the client sends `context: 'review'`); acceptable for a
  single-user app. Written answers are not scheduled. Outcome→lesson mapping is course-level only.
- Did not touch NotesPage/Settings (nothing needed). No browser screenshots (lead builds at the end).

## Verification

- `tests/learning.test.mjs`: new describes "upgrading a pre-wave-15 database in place" (legacy reviews → items, old
  rows kept, first_try/help_at backfill, export/import of an old export) and "wave-15 engine" (FSRS model, ladder +
  retirement + un-retire, check-once with sibling, confidence + surprise + calibration, first-try/after-retries/
  assisted + mastery gate + redo, XP rules, per-card flashcards + deck opening, remediation, recodeStarter shapes,
  streak rule). Old tests updated where the per-lesson scheduler was asserted.
- A copy of `data/progress.db` (it is empty) opened and upgraded with no lost rows (scratch script).
- Final run: typecheck clean; learning + drafts 38/39. The one failure, "serves the app shell for deep links", is
  a race with another agent rebuilding `client/dist` during the run (index.html rewritten at 18:00). On a scratch
  server (port 8132) the same deep link returns 200 and a missing asset 404; `/api/reviews/queue` 200.
- Lead requests: `byType` in activityStats is built from every type present (covers trace/estimate/review/branch/
  diagram); `mock_sessions` is in EXPORT_TABLES (skipped while absent).
