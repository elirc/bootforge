# 06 — Build notes (implementation in progress)

Read this before touching code. It records where the implementation deliberately differs from the specs
in `02`–`05`, the contracts between workstreams, and who owns which files.

## Rules for everyone

- Windows 11, Node 22.16, Git Bash and PowerShell. Most source files use CRLF: use the Edit tool, not
  scripted string replacement, or normalise line endings yourself.
- Do NOT commit, stash, reset or revert anything. Do not touch the wave-11 work in progress: every file
  under `content/src/0[1-8]-*`, `content/build/{async-js,js-fundamentals,ts-apps,ts-basics}.json`,
  `elihandoff/w11*`, `elihandoff/wave11-briefs.md` and `content/CONTENT_GUIDE.md` edits that predate you
  (you may append a new section to the guide).
- Never use port 8020 or the real `data/` folder. Scratch server:
  `PORT=<your port> BOOTFORGE_DATA=<temp dir> npx tsx server/index.ts` (serves `client/dist`, so run
  `npm run build` first). Kill what you start.
- Only edit the files your brief lists as yours. If you need a change in someone else's file, say so in
  your final report instead of making it.
- Page CSS must be scoped under the page root class (`.today-page …`): `main.tsx` imports pages before
  `styles.css`, so unscoped rules lose ties. Use the colour tokens at the top of `client/src/styles.css`;
  both themes must work. No horizontal overflow at 390 px.
- Keep the accessibility behaviour: busy buttons use `aria-disabled`, focus moves deliberately, motion
  respects `prefers-reduced-motion`.
- Finish with `npx tsc --noEmit -p tsconfig.json` and `npx tsc --noEmit -p client/tsconfig.json` clean for
  your files, and report what you verified and what you did not.
- Write plainly in UI copy. No em-dash chains, no hype.

## Where the build differs from the specs

1. **Tiers are assigned at load time, not in the generator.** `server/tiers-core.mjs` `assignTiers(course)`
   runs in `server/content.ts` `loadContent()`, and the validator and tests call the same function. Build
   JSON is not regenerated. An explicit `tier` in a spec wins.
2. **The core-set rule** (in `tiers-core.mjs`, from the product review): first quiz; first d2 output/spot;
   first code exercise; a middle code exercise with a different slug prefix; capstone = the d2 `reviewOf`
   alternate of the lesson's challenge, else the last code exercise; fill to 4; cap 5; never flashcards or
   written. About 3,500 core exercises of 14,948.
3. **Lesson kinds**: `lesson`, `warmup` (`warmup-bridge`, max 3 core), `enrichment` (`systems-view`
   outside the design tracks, no core, optional), `drill` (everything in `practice-lab`, no core,
   optional). A lesson with no core set is `optional` and is never "complete" and never blocks the path.
4. **Titles are derived at load time** (`server/titles-core.mjs`) for the generic "Recall", "Quick check",
   "Predict the output", "Match them up": humanised slug (flashcards: the question). A slug can hint at the
   answer, so UI lists show the real title only for solved exercises and "Quiz 2"-style labels otherwise.
5. **Course metadata** (`summary`, `outcomes`, `prerequisites`, lesson `goal`) comes from
   `content/course-meta.json`, merged at load time. No spec edits, no regeneration.
6. **Test-out** uses two probes per lesson (one quick non-quiz item plus the lesson's last core code
   exercise), 12 lessons per run. "Known" lessons are skipped by the path and shown as "Tested out"; they
   do not count toward achievements or XP.
7. **One celebration per submission**, in priority order: lesson complete, level up, daily goal. Badges
   earned are listed on the lesson-complete card or in the same toast, not as separate toasts.
8. **Navigation**: Today `/`, Path `/courses`, Practice, Projects `/projects`, Progress `/progress`,
   Playground. `/learning`, `/stats`, `/notes`, `/study` redirect.
9. Daily goal defaults to 50 XP until the learner chooses.
10. Server bind address: `HOST` env var (unset = all interfaces, as before).

## Server contract (implemented; see `client/src/api.ts` for the exact types)

- `GET /api/today` → `Today` (`shared/types.ts`).
- `GET /api/courses` → adds `summary`, `prerequisites`, `coreTotal`, `coreSolved`, `lessons`,
  `lessonsDone`, `minutesLeft`. `total`/`solved` still mean all exercises.
- `GET /api/courses/:id` → adds `order`, `track`, `outcomes`, `prerequisites: {id,title}[]`, `coreTotal`,
  `coreSolved`, `minutesLeft`; each module has `optional`; each lesson is a `LessonRow` (`coreTotal`,
  `coreSolved`, `extraTotal`, `challengeTotal`, `kind`, `optional`, `known`, `complete`).
- `GET /api/lessons/...` → adds `kind`, `known`, `lesson.goal`; every exercise has `tier`.
- Grade responses add `leveledUp?`, `goalReached?`, `streakExtended?`, `newAchievements?`,
  `lessonCompleted?`.
- `GET/POST/DELETE /api/profile`; `POST /api/lesson-status { lessons: [{courseId,moduleId,lessonId}], known }`.
- `GET /api/backups`, `POST /api/backup`, `GET /api/export` (download), `POST /api/import { confirm: true, data }`.
- `GET /api/practice?mode=check&courseId=` → up to two items per lesson; each item has `courseId`,
  `moduleId`, `lessonId`.
- `GET /api/activity` courses have `coreTotal`/`coreSolved`.
- Placeholders to be filled: `server/projects.ts` (`registerProjects(app)`), `server/engine-routes.ts`
  (`registerEngineRoutes(app)`).

## Technical review findings that the engine and projects work must honour

- `_lib.mjs` `metadata()` and `base()` drop unknown fields: add validated pass-through for `tier`,
  `typecheck`, `typeTests`, `previewEntry` and test it in `tests/lib.test.mjs`.
- The generator writes a course JSON even when the build had failures: write to a temp file and rename
  only on success.
- TypeScript compiler API: `lib` needs file names (`lib.es2023.d.ts`) or
  `ts.convertCompilerOptionsFromJson`; always include `types: ['node']`; add the DOM lib for tsx. A warm
  check is ~400 ms and synchronous: run it in a worker thread with a persistent cache, never on the
  Express thread. Do not type-check starters. Only 2 of 532 reference solutions fail strict.
- Strict mode does not reject explicit `any`. `// @ts-nocheck` and `@ts-ignore` in learner code must be
  rejected. Type tests go in a separate virtual file that imports the solution; strip `typeTests` in
  `toPublic` (it spreads `...rest`).
- `gradeCode(code, language, tests)` has no exercise flags and the runner requires
  `results.length === tests.length`: pass an options object and add the type-check result outside the runner.
- jsdom on Node 22: `navigator` is getter-only (`Object.defineProperty`); override Node's `Event`,
  `EventTarget`, `CustomEvent`, `AbortController` with jsdom's or use `global-jsdom`; import react-dom and
  Testing Library dynamically AFTER the DOM is set up. Set `NODE_ENV` and
  `--disable-warning=ExperimentalWarning` in the child.
- Grade directories under `<repo>/.tmp/grade`: only sweep folders older than ~10 minutes (a validator may
  be running).
- Real HTTP: await the `listening` event, call `closeAllConnections()` before `close()`, and give each
  request an `AbortSignal.timeout`.
- `bf` CLI: must work from the workspace directory (run `node <repo>/tools/bf.mjs`, record the repo path
  in `.bootforge.json`), say clearly what to do when the server is down, and bind learner servers to
  127.0.0.1.

## File ownership

| Workstream | Owns |
|---|---|
| Lead | `server/index.ts`, `server/path.ts`, `server/db.ts`, `server/learning.ts`, `server/insights.ts`, `server/content.ts`, `server/tiers-core.mjs`, `server/titles-core.mjs`, `shared/*`, `client/src/api.ts`, `client/src/main.tsx`, `tests/learning.test.mjs`, `tests/content-schema.test.mjs`, docs |
| Lesson workspace | `client/src/pages/LessonPage.tsx`, `lesson.css`, `client/src/components/ExercisePanel.tsx`, `exercise.css`, `Toasts.tsx` (+ its css), the `.lesson-*`, `.ex-*`, `.grade-result`, `.exercise-tabs` rules in `styles.css` |
| Today and Path | `client/src/pages/TodayPage.tsx`, `CoursesPage.tsx`, `CoursePage.tsx`, `Dashboard.tsx` (may delete), `browse.css`, new `today.css`, `client/src/components/Onboarding.tsx`, `DailyGoal.tsx` |
| Shell and Progress | `client/src/App.tsx`, `client/src/icons.tsx`, `ProgressPage.tsx`, `StatsPage.tsx`, `LearningPage.tsx`, `NotesPage.tsx`, `StudyPage.tsx`, `PracticePage.tsx`, `Playground.tsx`, their css, new `Settings`/`CommandPalette` components, the shell rules in `styles.css` |
| Engine | `server/grade-core.mjs`, new worker files under `server/`, `server/engine-routes.ts`, `tools/validate.mjs`, `tools/generate.mjs`, `tools/stats.mjs`, `content/src/_lib.mjs`, `tests/grade-core.test.mjs`, `tests/lib.test.mjs`, `package.json` dependencies |
| Projects | `server/projects.ts`, `tools/bf.mjs`, `tools/validate-project.mjs`, `content/projects/**`, `client/src/pages/ProjectsPage.tsx` (+ css), `.gitignore` (`workspace/`), the `bf` script in `package.json` (add with one small Edit at the end, after re-reading the file) |
