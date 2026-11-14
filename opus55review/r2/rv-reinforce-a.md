# rv-reinforce-a: key ideas, reinforcement audit and the reinforcement spec (courses 1–35)

Reviewer `rv-reinforce-a`, 2026-11-13. Only this file and `key-ideas-a.json` were written. I own the joint spec (section 4). `rv-reinforce-b.md` was finished first; its proposals are folded in, with a decision on each.

## 1. The data

`opus55review/r2/key-ideas-a.json` holds **434 key ideas** in 33 courses (18 and 23 are archived and skipped) and 129 modules, at 3–5 ideas per module. Labs and systems-view lessons are excluded. The shape is the requested one: `courses.<id>.modules.<id>[]`.

**Fields on each idea:**

| Field | Meaning |
|---|---|
| `id` | Stable id. |
| `idea` | One sentence. |
| `why` | One line on why it matters on the job. |
| `lessons` | The teaching lessons. |
| `exercises` | Up to 8 ids, core and code first. Matched by keyword over the exercise slug, title, prompt, code and solution. 9 ideas fall back to the lesson core (`audit.matchedBy`). |
| `laterCourses` | Authored "reinforce with" targets. All references resolve. |
| `priority` | 1 = must keep (167), 2 = standard (194), 3 = reference (73: regex, design-patterns, a11y, css, plus retrievals and duplicates). |
| `kind` | Derived: `pattern` (268), `judgement` (82), `concept` (84). |
| `sig` | The regex used to find the idea in later courses. The validator reuses it. |
| `audit` | The measured numbers below. |

**Relation fields** (18 + 24 ideas):
- `retrieves` (13 ideas): a planned retrieval of an earlier owner.
- `duplicateOf` (5): a re-teach that should be cut.
- `mergeInto` (24): the same idea as an id in `key-ideas-b.json`, mostly security-auth → auth-flows, realtime → background-jobs and the outbox. The pair shares one scheduled item, and the survivor id wins.

Course-level `home` says where a merging course's ideas end up. b's file uses the same base fields; I checked that the ids are unique and do not collide.

**Rebuild** with `build.cjs` in `C:\Users\Owner\AppData\Local\Temp\claude\4c799ddae4ff082d\f9c4642d-6066-4141-848c-5d10e37ed622\scratchpad\rv-reinforce-a\`. It reads the authored `ideas-*.cjs`, the signatures `sig*.cjs` and the hand-checked `clusters.cjs`. Re-run it after batch 2 lands: ids in 01–06, 08–14, 20, 34 and 35 may change.

**Method limits.**
- Someone should check the top 2–3 `exercises` of each priority-1 idea by eye.
- "Later retrieval" means a later active exercise whose slug, prompt or code matches the idea's signature: a strong hint, not proof that it tests the idea. Planned-archive courses do not count.
- Re-teaching comes from hand-checked lesson clusters. Regex was too noisy for it: "snapshot" matches git, "boundary" matches error boundaries.

## 2. Reinforcement audit

The base is 416 new ideas (the 18 retrievals and duplicates are excluded).

| Measure | Result |
|---|---|
| Have a core code item, so the re-code ladder applies (day 1/7/30, then FSRS) | 316 (76%) |
| Only non-code core items, in a lesson with core code: e1 gives these **one next-day check, then nothing** | 48 |
| Get any FSRS-scheduled non-code check | **8 (2%)** |
| Whose only spaced review is a self-rated flashcard | 74 (18%) |
| Matched by an explain-back, which is never scheduled | 186 |
| No durable review at all | 20 (5%) |
| Never retrieved in a later active course | 43 (10%) |
| Retrieved later, but only by optional items | 41 (10%) |
| Retrieved later by at least one core item | 332 (80%) |
| No retrieval later in the same course | 58 (14%) |
| Re-taught from scratch later (hand-checked) | 26, **13 of them in 3 or more lessons** |

| Band | Ideas | Never later | Optional only | No durable | Re-taught | Median later hits |
|---|---|---|---|---|---|---|
| JS 1–5 | 52 | 0 | 0 | 3 | 6 | 51 |
| TS 6–7 | 17 | 2 | 0 | 1 | 1 | 49 |
| Backend 8–11 | 38 | 1 | 1 | 0 | 8 | 62 |
| React 12–14 | 27 | 4 | 2 | 0 | 1 | 15 |
| Full stack 15–16 | 21 | 0 | 3 | 1 | 7 | 19 |
| Electives 17–28 | 142 | 18 | 15 | 7 | 2 | 12 |
| System design 29–32 | 70 | 5 | 16 | 6 | 1 | 7 |
| 33–35 | 49 | 13 | 4 | 2 | 0 | 6 |

**Findings.**

1. **The engine is the biggest reinforcement gap.** `itemKind()` (`server/learning.ts:194`) makes every non-code item in a lesson with core code `check-once`, and almost every lesson has core code. So concept and judgement ideas (`??` vs `||`, 401 vs 403, WHERE vs HAVING, `response.ok`) are checked once on day 2. After that they come back only through a self-rated card or a lucky later use. Explain-backs are never scheduled. A key-idea item (4.5) fixes this without adding items.
2. **The core path spirals by accident.** `??` appears in 588 later items, `.find`/`.some` in 314, cents math in 266, ORDER BY in 223. This is real "ambient" retrieval, but it is never labelled or measured per idea.
3. **Over-drilled means re-taught, not used.** The 13 ideas taught from scratch in 3 or more later lessons:

   | Idea | Later lessons that re-teach it |
   |---|---|
   | timeout/retry/backoff | api-integrations, background-jobs, realtime, 29 |
   | idempotency | 6 lessons |
   | cursor pagination | 6 |
   | rows → DTO | 6 |
   | state machines | 5 |
   | request validation | 4 (the "fifth validator") |
   | closures/memoize | 4 |
   | authn/authz, repository, escaping by context, rate limiting, outbox, passwords and tokens | 3 each |

   http-rest and fullstack-crud are the hubs: 5 of 8 and 6 of 12 of their ideas are re-taught. b's tight probes agree.
4. **There are no explicit retrievals.** b found 0 "from course N" items in 36–69. In 1–35, the 14 authored `warmup-bridge` lessons (courses 2–15) are the only labelled retrieval, and they are not driven by what the learner has forgotten.
5. **Under-retrieval sits in four places.**
   - **react-ts:** 4 of 8 ideas are never retrieved, because no later course writes typed components.
   - **testing-quality:** 4 ideas never retrieved and 2 optional-only. Only the projects ask for tests later.
   - **sql-advanced and dates:** 6 each are never or only optionally retrieved.
   - **Archive-bound courses** (css, web-a11y, the case studies): expected.
6. **Path order works against reinforcement.** Browser & DOM (34) teaches history routing, escaping and `response.ok` after React (12–14) has used them.
7. **37 ideas (9%) have no core test.** Examples: `rows-to-dto` (only an explain-back), `legal-transitions-only`, `layers-tested-at-seams`, `module-runs-once`, `safe-redirects`.

## 3. Gaps in 1–35, beyond BATCH2

1. **arrays-objects, "Modern array and object methods":** `toSorted`/`with`, `findLast`, `Object.groupBy`, `structuredClone`, `Set` union and intersection (Node 22).
2. **express-api, "Structured logs and request ids":** a JSON log per request, an id propagated to errors, redacting tokens and PII.
3. **express-api, "Production middleware":** body limits (413), CORS configuration, security headers, compression.
4. **ts-apps, "Schema-first types":** one runtime schema gives the parser and `Infer<typeof schema>` (Zod-style, built by hand). This ends the drift between two validators.
5. **http-rest, "Read an OpenAPI document";** api-design adds contract-first types.
6. **sql-data, "Money, dates and booleans in SQL":** cents, ISO text vs `timestamptz`, timestamp defaults.
7. **sql-data or sql-advanced, "Search a list":** escaped `LIKE`, collation, SQLite FTS5, when to use a search index.
8. **react-state, "Refs and focus":** `useRef`, focus after delete or submit, ref-as-prop (React 19 as a concept). There is no refs lesson today.
9. **react-ts, "Typed API client and query hooks sharing DTO types with the server".** This is also the later home for react-ts ideas.
10. **fullstack-crud, "Cookie sessions end to end":** login → `Set-Cookie` → protected API → client 401 handling → logout, plus the dev proxy vs CORS. The course teaches bearer tokens only.
11. **fullstack-crud, "Environment config across client and server":** `VITE_*` variables are public; secrets stay server-side.
12. **engineering-practice, "Ticket → vertical slices" and "Authoring a PR":** the course teaches reviewing, never authoring.
13. **performance-caching, "Frontend performance":** LCP and INP, route splitting, lazy images, list virtualization.
14. **dom-browser, "File inputs on the client":** checks, previews, progress, abort.
15. **forms-ux, "Unsaved changes and autosave":** dirty tracking, `beforeunload`, versioned autosave (409).
16. **system-design-crud, "Direct-to-storage uploads":** presigned URLs, metadata row first, scan job, orphan cleanup.

## 4. The reinforcement spec (joint; decisions are final unless marked open)

### 4.1 Data model

**New file `content/key-ideas.json`.** It merges a and b, minus the `audit`, `retrieved` and `exerciseMatch` fields. `server/content.ts` loads it beside `course-meta.json` (env `BOOTFORGE_KEY_IDEAS`), with no regeneration.

It is not stored in course-meta: about 900 ideas and roughly 400 KB, with its own validator and tool. course-meta keeps the summary, outcomes and goals.

```ts
interface KeyIdea {
  id: string; idea: string; why: string; priority: 1 | 2 | 3; kind: 'pattern' | 'concept' | 'judgement';
  lessons: string[];       // owner lessons
  exercises: string[];     // items that test it, preference order; [0] should be core
  laterCourses: string[];  // course[/module[/lesson]] | project:<id>/<step> | mock:<case>
  retrieves?: string; duplicateOf?: string; aliases?: string[];  // aliases = merged ids (mergeInto resolved at merge time)
  senior?: string; sig?: string; outcomes?: number[];            // outcomes: open, phase 3
}
```

**Retrieval sites** (b's proposal, accepted):
- Exercises get `retrieves: <id>` through a `_lib.mjs` helper.
- `project.json` steps get `keyIdeas`.
- Mock cases get `keyIdeas`, plus an `idea` field on each follow-up and delta.

`tools/key-ideas.mjs --sync` folds these into `exercises` and `laterCourses`. On a course merge, `cleanupReviews()` re-targets `idea:<alias>` rows.

### 4.2 Key ideas card

- **CoursePage:** each module header shows "Key ideas (n)" with a state dot per idea. The module ends with a row: "Checkpoint · 5 items · about 9 min".
- **LessonPage:** a card above the text shows the lesson's ideas (at most 3, `why` behind a toggle). The module's first lesson shows the whole list ("In this module you will keep…").
- **Lesson-complete card:** "You can now…" plus "Why this matters at work" (b).

### 4.3 Module checkpoint (virtual lesson, generated)

`checkpointSet` lives in the new pure module `server/ideas-core.mjs`.

**Composition:**
- One item per idea, up to 4: priority 1 first, then the lowest stability.
- Plus 1 interleaved item from an earlier module or a prerequisite course.
- 5 items; a 6th only when the module has 5 or more priority-1 ideas.

**Formats:**
- At least 1 blank-editor code item: the `reviewOf` twin, an unsolved extra, or a recode of the core item.
- At least 1 prediction item (output, trace or spot).
- At least 1 judgement item (quiz, review or branch).
- No flashcards and no written items.

**Rules:**
- Prefer unseen extras of the same idea (transfer). Never leak an unsolved core item of a later lesson.
- Closed book. An assisted pass does not count (e1 rule).
- Pass mark: 80% unassisted. Each failed idea's item becomes due tomorrow, and the module card shows "2 ideas to revisit" with links to the owners.
- It opens when the module's core lessons are complete. The daily session offers it **at least 1 local day later**.
- It does not block path progress; the module's "mastered" state needs it.
- `lessonKind()` gains `'checkpoint'` and `'course-review'`, which `tierErrors` skips.

### 4.4 Course review and warm-ups

**Course review:**
- 8–10 items: one per priority-1 idea (rotating), at least 2 blank-editor code items, 1 self-graded explain-back (the only written item in any generated set), and 2 items interleaved from prerequisite courses.
- About 20 minutes. Due at least 3 days after the course's last core lesson; a failed review can be retaken after 7 days.
- The `skill-<course>` milestone becomes: core mastered + review passed + at least one idea item cleared at 28 days or more.

**Warm-up ("Retrieve from course N"):**
- Up to 4 items from ideas whose `laterCourses` name this course, or from its prerequisites. It picks ideas that are not mastered or have the lowest retrievability.
- It is skipped when all source ideas are mastered ("You're set: 6/6 ideas from courses 3–5 are mastered").
- The authored `warmup-bridge` lessons stay as the fallback for learners with no history. Their items must map to prerequisite-course ideas.
- The same generator feeds b's "Before you start" recall for project steps, in pretest style: a wrong answer schedules nothing.

### 4.5 Key ideas as a first-class FSRS item

**Item:**
- `ItemKind` (`server/scheduler.ts`) gains `'idea'`: one row per idea, with id `idea:<id>`.
- It is created when the core of the first owner lesson is complete (the studied-only rule), and is first due the next day.

**Serving** (`serveIdea`, `learning.ts`) rotates through `exercises`:
- It skips the last item served and any unsolved core item.
- Step 0 is a non-code check; step 1 is a blank-editor code item, for pattern ideas.
- Later steps prefer an item from a studied course in `laterCourses`, which gives spiral credit.
- An idea whose items are all written is served as a self-check card ("Explain …", reveal the model answer, Again/Good). That makes explain-backs reviewable.

**Priority:**

| Priority | Target retention | Retires after | Due-order weight |
|---|---|---|---|
| 1 | 0.90 | 2 passes at intervals of 60 days or more | 1.5 |
| 2 | 0.85 | 2 passes at 21 days or more | 1.0 |
| 3 | 0.80 | 1 pass at 21 days or more | 0.6 |

Due order is overdue ratio × weight.

**No double review:**
- An exercise mapped to an idea no longer creates its own `check` or `check-once` item. Core code keeps its `code` ladder.
- A pass of a mapped code item, project check or mock rubric item also credits the idea item (Good). A confident miss counts as Again for both.
- Most `check-once` items disappear, so the review load does not grow.

**Strength:** "Weakest skills" on Today becomes **weakest key ideas**: verified ideas by first-try misses, then lowest retrievability (b's proposal; it fixes E #8).

### 4.6 Key skills page

- **Location:** `/skills` (`KeySkillsPage.tsx`). It also replaces the module cards on the Progress Skills tab.
- **Grouping:** by track (the CORE_PHASES lanes, then TRACKS), then course, then module. Priority and "slipping" filters; "Drill these" opens a Practice drill with `ideas=`.
- **States:**

  | State | Rule |
  |---|---|
  | not started | — |
  | learning | the idea item exists |
  | verified | an unassisted pass of a mapped item; for pattern ideas it must be a code item |
  | **mastered** | verified + a cleared idea review at an interval of **30 days or more** |
  | transferred | b's gate, shown as a badge on mastered: a pass in a different context (a later course, a project check or a mock) |
  | slipping | the last review was Again, or it is overdue by more than 2× its interval |

- **Header:** "Core path: 41/167 must-keep ideas mastered".

### 4.7 Core-set rules and the daily session

- **Lesson cores are unchanged:** at most 5, at most 2 code, explain-back slot.
- **Coverage rules:**
  - every priority-1 idea has a core item in its owner lesson;
  - priority-1 pattern ideas have core code;
  - the core explain-back states one of the lesson's ideas, and its rubric includes the `why`.
- **Generated sets stay outside lesson cores:** checkpoint 5 items (about 9 min), course review 10 or fewer (about 20 min), warm-up 4 or fewer (about 6 min).
- **Time cost:**
  - Core path: about 37 × 9 + 16 × 20 + 13 × 6 min ≈ 12 h on 195 h.
  - Offsets: the removed `check-once` items, and about 60 re-teach lessons that shrink to a retrieval opener plus the new angle.
  - Net: about 6–8 h.
- **`dailySession`** (`server/path.ts`):
  1. At most 5 due items (idea items compete inside this cap, by weight).
  2. Then **one** of checkpoint, course review or warm-up, if due. It takes the lesson-slice slot, and the slice shrinks to fit (at least one step).
  3. Then one recode.

  Never two generated sets on one day. The weekly ritual lists the ideas that slipped.

### 4.8 Content pattern (the owner rule, A-12)

- **One owner lesson per idea.** A later lesson that needs the idea opens with 1–2 items labelled "Retrieve from course N" (`retrieves`). It recaps in 2 sentences or fewer with a link to the owner, then teaches only the new angle (Retry-After, DLQ, breakers…).
- **Owners:**

  | Idea | Owner | Notes |
  |---|---|---|
  | retry and backoff | async-js | — |
  | status codes, method semantics, resource URLs, error envelope | http-rest | — |
  | validation | http-rest (concept + one validator) | ts-apps: type guards; fullstack-crud: the only full pipeline; api-design and forms-ux reuse that schema and build no new validator |
  | cursor pagination, ETag/If-Match, server-side idempotency keys, repository, migrations | fullstack-crud | api-design keeps the contract view. b left the cursor owner to me: it is fullstack-crud, because it is on the core path |
  | rows → DTO | arrays-objects | — |
  | state machines | ts-apps (types), engineering-practice (table) | — |
  | closures and memoize | functions-deep | — |
  | ownership | express-api (shape), auth-flows (depth) | — |
  | outbox | background-jobs | 29 and 31 are `mergeInto` the same item |

- **Every idea needs at least 2 servable non-written items**, so its reviews can vary.
- **Helper:** `_lib.mjs` `retrieve(ideaId, spec)` sets `retrieves`, adds the title prefix "Retrieve:", and defaults the tier to extra.

### 4.9 Files

| Layer | Change |
|---|---|
| Data | `content/key-ideas.json`; `content/CONTENT_GUIDE.md` (owner rule) |
| Pure core | `server/ideas-core.mjs`: `indexIdeas`, `checkpointSet`, `courseReviewSet`, `warmupSet`, `ideaStateOf`, `ideaErrors` (shared with the validator and tool) |
| Server | `content.ts` (load, `keyIdeas` on course and module, aliases); new `ideas.ts`; `scheduler.ts` (`'idea'`, retention by priority); `learning.ts` (`itemKind`, credit in `learnItem`/`answerItem`, `serveIdea`, `dueReviews` weights, `weakSkills`); `path.ts` (`dailySession`, `nextStep`); `learning-routes.ts` (`GET /api/key-ideas/:course`, `/api/key-skills`, `/api/checkpoint/:c/:m`, `/api/course-review/:c`, `/api/warmup/:c`); `db.ts` (additive `submissions.origin`, table `checkpoint_runs (kind, course_id, module_id, started_at, finished_at, passed, score, items)`, added to EXPORT_TABLES); `projects.ts`, `mock.ts` (credit) |
| Shared | `shared/types.ts`: `KeyIdea`, `KeyIdeaState`, `CheckpointSet`, `KeySkillsView` |
| Client | `CoursePage.tsx`, `LessonPage.tsx`, new `KeySkillsPage.tsx`, `ProgressPage.tsx`, `PracticePage.tsx` (playlist kinds checkpoint, course-review and warm-up, reusing the session playlist), `TodayPage.tsx` (plan line), `api.ts`; `shared/tracks.ts` `CORE_PHASES` (Browser & DOM first in the frontend lane) |
| Tools | new `tools/key-ideas.mjs`: `--suggest` (the `build.cjs` prototype), `--audit` (the section 2 table), `--checkpoint <c>/<m>`, `--sync`; `tools/validate.mjs` calls `ideaErrors`; `tools/smoke.mjs` checks the checkpoint route |
| Tests | `tests/ideas.test.mjs`: checkpoint composition and leak guard; idea item create, rotate, credit and retire; skill states; warm-up skip; validator rules |

### 4.10 Validator (`ideaErrors`)

**Errors:**
- schema or enum violations; duplicate ids or aliases;
- an id prefix that does not match its location;
- an unknown course, module, lesson or exercise;
- a relation target that is missing or not earlier in order;
- a lesson module with fewer than 3 or more than 6 ideas;
- a priority-1 idea without a core item, or a priority-1 pattern idea without core code;
- fewer than 4 distinct servable non-written items in a module, so no checkpoint can be built.

**Warnings:**
- an idea whose items are all written;
- a priority-1 idea with no later retrieval site (b's rule of 2 or more sites including a project or mock, required at priority 1);
- a `laterCourses` entry pointing at an archived course;
- an exercise mapped to more than 3 ideas;
- the **re-teach detector:** a later lesson whose title or goal matches an idea's `sig` with no `retrieves` item in it (b's "taught in more than 2 courses" rule, per lesson);
- a `warmup-bridge` item not mapped to a prerequisite idea;
- an idea longer than 200 characters.

b's "every idea has a core item" rule is an error at priority 1, a warning at priority 2, and off at priority 3.

### 4.11 Rollout

1. Data, validator, tool, idea item kind and `check-once` suppression. No UI change; this alone closes finding 1.
2. Cards and the key skills page.
3. Checkpoints, course reviews, warm-ups and session integration.
4. Content passes (section 5), each run by the BATCH2 group that owns the course.

**Open:** the `outcomes` mapping, and whether the transfer badge gates the `skill-<course>` milestone.

## 5. Per-course list

Every lesson module gets a checkpoint and every course gets a course review. "Owner" means the course's later re-teach lessons convert to retrieval openers.

| # | Course | Add or change |
|---|---|---|
| 1 | js-fundamentals | `scope-basics` keeps block scope and only previews closures (owner: 3). |
| 2 | arrays-objects | Core code item for `rows-to-dto` (pick, rename, drop `password_hash`). Owner of immutable recipes: react-fundamentals and react-state open with retrieval, then teach "same reference = no render" and updaters. Gap 1. |
| 3 | functions-deep | Owner of closures and memoize. testing-quality `pure-functions` becomes retrieval plus its test angle. |
| 4 | async-js | Owner of timeout, retry and AbortSignal (api-integrations, background-jobs, realtime and 29 retrieve). Map `warmup-bridge` items to ideas. |
| 5 | errors-modules | Core items for `module-runs-once` and `no-side-effects-on-import`. |
| 6 | ts-basics | `type-vs-interface` → priority 2, extra. `unknown-not-any` retrieved in ts-apps with `forbid`. |
| 7 | ts-apps | Core code item for `legal-transitions-only`; `typed-containers` → extra. Gap 4. |
| 8 | node-core | `scripts-and-lockfile` retrieved in ship-it-concepts (70) and engineering-practice `projects`. |
| 9 | http-rest | **Hub owner.** api-design's status, resource and envelope lessons become "decide the ambiguous cases" against the house conventions, after a retrieval. Gap 5. |
| 10 | express-api | Owner of the auth middleware shape. Gaps 2–3. |
| 11 | sql-data | auth-flows `sql-injection` keeps only the new cases (ORDER BY, second-order). Gaps 6–7. |
| 12 | react-fundamentals | Comes after Browser & DOM in the frontend lane. |
| 13 | react-state | Core retrieval of `lift-shared-state` (react-patterns `provider-design`) and `url-holds-navigable-state` (read-react `search-url`). Gap 8. |
| 14 | react-ts | Typed twins for some react-patterns and crud-lists component items; the course review carries the rest. Gap 9. |
| 15 | fullstack-crud | **Hub owner** (cursor, ETag, idempotency keys, repository, migrations). Core quiz "which layer owns this bug?". Gaps 10–11. |
| 16 | engineering-practice | Retrieve `tests-that-catch-defects` in the testing-quality warm-up; `adapter-for-third-parties` in api-integrations `transport-seam`. Gap 12. |
| 17 | regex-text | One module after the trim, priority 3. |
| 19 | testing-quality | Map c19's read-* "write the failing test" items to `suites-judged-by-bugs-caught`, `assert-the-error` and `test-boundaries`. Merge equivalence and AAA into one idea. |
| 20 | security-auth | Merges into auth-flows: 11 `mergeInto`, 5 move as "(new)". Core item for `safe-redirects`. |
| 21 | sql-advanced | Retrieve CTEs, windows and anti-joins in the admin-reporting case, data-access `builder-advanced` and crud-lists counts. |
| 22 | dates-formatting | The c13 rewrite keeps the surviving ids (`store-utc-instants`, `half-open-overlap`, `date-only-fields`). Retrieve in the booking case and crud-lists date filters. |
| 24 | api-design | Contract angle only. `evolve-additively` gets core retrieval in architecture-decisions `gateway-versioning`. |
| 25 | performance-caching | Drop `memoize-only-pure-and-costly`. Gap 13. |
| 26 | design-patterns | Archived: 4 `duplicateOf`; unit-of-work → data-access. |
| 27 | realtime-events | Merges into background-jobs: 3 `mergeInto`, plus a real-time module there. |
| 28 | web-a11y-html | Archived into 34/35. |
| 29 | system-design-fundamentals | Outbox and idempotent consumers are `mergeInto` background-jobs. Retrieve `slo-error-budget` in design-follow-ups `operability`. |
| 30 | system-design-case-studies | Case library. Map the case items to 29/31 ideas; `fanout` → b's `fan-out-choice`. |
| 31 | system-design-crud | `noisy-neighbours` → b's `whale-tenant`. Expand/contract retrieved by b's ship-it step 11. Gap 16. |
| 32 | system-design-crud-cases | 7 optional-only ideas: the case library's follow-ups retrieve them (61 as the hub). |
| 33 | css-layout | Archived reference; no checkpoints. |
| 34 | dom-browser | Moves before React. Owner of escaping by DOM context. Gap 14. |
| 35 | forms-ux | Retrieve `native-validation-first` and `compose-rules` in read-react `edit-forms` and crud-updates. Gap 15. |

## 6. For rv-reinforce-b

Please add `retrieves` on three of your ideas:

| Your idea | Owner |
|---|---|
| `data-access/repositories/repository-hides-sql` | `fullstack-crud/data-layer/repository-boundary` |
| `data-access/repositories/one-mapper-per-shape` | `arrays-objects/data-shaping/rows-to-dto` |
| `background-jobs/foundations/job-state-machine` | `ts-apps/modeling/legal-transitions-only` |

Your transfer gate, project-step and mock `keyIdeas`, the "Before you start" recall and "weakest key ideas" are all in the spec.
