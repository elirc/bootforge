# 02 — Learning Path: Routes Through the 75-Course Catalog

The catalog has 75 built courses in 11 tracks. Nobody should take them in `order` from 1 to 75: the order field is a sound dependency order only inside the core path (1–16) and inside each later track. This document gives the routes, the prerequisite chains, where each track slots in, what to skip, and how to pace it.

The same data drives the app. `shared/paths.ts` holds the four paths (`PATHS`) and the "best after" hints (`PREREQS`); `shared/tracks.ts` holds the dashboard tracks (`TRACKS`, and `trackFor`, which places each course). The dashboard shows a path picker, a "Next up" card and a Continue shelf; each course page shows its "Best after" hints and the paths it is on; the last lesson of a course ends with a course-complete card that recommends the next course on the chosen path. Nothing is locked: every hint is advice. `tests/path.test.mjs` checks that every id below exists, that the prerequisite graph has no cycles, and that no path lists a required course before a required course it builds on.

## What changed in the 2026-11 restructure

- **Completion means learned.** A teaching lesson is complete at 80% of its exercises solved with every d3 challenge solved (or when tested out); a course is complete when all its teaching lessons are. Practice Labs are mastery extras and do not count. Path progress is counted in lessons.
- **2,152 exercises are retired** (13.6% of 15,806), by `npm run retire:plan` (`tools/retire-plan.mjs`, which writes `content/retired.json`). Retired exercises leave lessons, practice, search, counts and completion, but old progress on them still resolves. Nothing was deleted or moved. See "Retired material" below.
- **The "Electives & deep dives" track is gone.** Its twelve courses moved to where they are used (see the track table). Code reading (53) moved to the code-reading track, and the system design courses (29–32, 54) form one track.
- **Paths:** web-a11y-html and css-layout are now required on the job-ready path; the interview sprint drops code-reading and ends with the new behavioral course; the senior design loop adds it too.

## The four paths

| Path | For | Required courses | Teaching lessons / exercises to complete (of live exercises) | Rough length |
|---|---|---|---|---|
| **Job-ready mid-level CRUD developer** (`job-ready`) | New to web development, or self-taught and filling gaps. The default. | 30 + 6 optional | 324 / 3,748 (of 4,507) | ~24 weeks at two lessons a day |
| **Interview sprint** (`interview-sprint`) | Can already build CRUD apps; interviews are coming. | 7 + 6 optional | 81 / 803 (of 957) | ~4 weeks at three lessons a day |
| **Working engineer: skip the basics** (`working-engineer`) | Employed and upskilling toward a stronger mid level. | 20 + 7 optional | 209 / 1,973 (of 2,351) | ~15 weeks at two lessons a day |
| **Senior design loop** (`senior-design`) | Experienced engineers preparing senior design and architecture rounds. | 13 + 1 optional | 149 / 1,481 (of 1,771) | ~11 weeks at two lessons a day |

Measured from `content/build` and `content/retired.json` on 2026-11-12. "To complete" is the sum over teaching lessons of 80% of the live exercises (rounded up, and never fewer than the lesson's d3 challenges). Before the restructure the same four paths were estimated at 34, 4, 22 and 15 weeks, because completion meant every exercise, Practice Lab included: 6,981 exercises on the job-ready path, 1,448 on the sprint, 3,232 for working engineers and 2,442 on the senior loop. Courses 74 and 75 were still being extended when these counts were taken.

### 1. Job-ready mid-level CRUD developer (the main spine)

In order. Optional steps are suggested only after every required step is done.

| Phase | Courses |
|---|---|
| JavaScript core | 1 js-fundamentals → 2 arrays-objects → 3 functions-deep → 4 async-js → 5 errors-modules |
| TypeScript, plus Git | 6 ts-basics → 7 ts-apps → 43 git-workflow |
| Backend | 8 node-core → 9 http-rest → 10 express-api → 11 sql-data → 19 testing-quality |
| Frontend | 12 react-fundamentals → 28 web-a11y-html → 33 css-layout → 13 react-state (36 client-state optional) → 14 react-ts |
| Capstone | 15 fullstack-crud |
| Production depth | 20 security-auth → 24 api-design → 35 forms-ux → 38 auth-flows → 39 data-access → 70 testing-apps |
| Guided projects | 47 project-task-api → 50 project-expenses |
| Working like an employee | 63 crud-updates → 16 engineering-practice → 72 delivery-workflow |
| Optional | 36 client-state · 64 crud-lists · 46 debugging-craft · 73 react-routing-rendering · 52 interview-concepts · 31 system-design-crud |

Why accessibility and layout are now required: a "job-ready" developer who finishes the spine should have written accessible markup and a responsive layout, not only React state logic (seat 2, finding F1). Everything else that is not listed (regex, algorithms, dates, functional patterns, performance, design patterns, real-time, the system design and architecture tracks) deepens skills the spine already introduces, or is interview preparation. Add them from the track notes below when you need them.

### 2. Interview sprint (about four weeks)

52 interview-concepts → 51 interview-coding → 29 system-design-fundamentals → 31 system-design-crud → 54 system-design-interview → 55 design-leveling → 74 interview-behavioral.

Optional: 18 algorithms (take it before 51 if the patterns feel unfamiliar), 66 read-js and 71 ai-assisted-dev (for practical and AI-assisted coding rounds), 21 sql-advanced, 4 async-js, and 61 design-follow-ups for senior loops.

The seven required courses hold 81 teaching lessons: about three a day for four weeks. To go faster, start each course with its **Skill check** (one probe per lesson), work only the lessons you miss, and rely on the daily review session for the rest. Start with interview-concepts, because its misses tell you which refreshers are worth the time. Code reading (53) is no longer on the sprint: it teaches a method for reading unfamiliar code, which is useful long before an interview and now opens the code-reading track.

### 3. Working engineer: skip the basics

24 api-design → 63 crud-updates → 64 crud-lists → 66 read-js → 67 read-ts → 68 read-react → 69 read-node → 53 code-reading → 46 debugging-craft → 70 testing-apps → 71 ai-assisted-dev → 72 delivery-workflow → 45 deployment-ops → 21 sql-advanced → 65 crud-relations → 39 data-access → 38 auth-flows → 40 background-jobs → 42 api-integrations → 31 system-design-crud.

Optional: 43 git-workflow, 44 node-tooling, 19 testing-quality (take it before testing-apps if test design is new to you), 41 files-streams, 25 performance-caching, 73 react-routing-rendering, 75 llm-features.

No syntax courses. The app will still show "Best after" hints pointing back into the core path (for example HTTP & REST before api-design); for this audience they are reminders of assumed knowledge, not homework.

### 4. Senior design loop

29 system-design-fundamentals → 31 system-design-crud → 32 system-design-crud-cases → 54 system-design-interview → 55 design-leveling → 56 architecture-decisions → 57 distributed-data → 58 production-architecture → 59 security-architecture → 60 architecture-evolution → 61 design-follow-ups → 62 design-mock-loops → 74 interview-behavioral. Optional: 30 system-design-case-studies (classic non-CRUD prompts: feeds, chat, autocomplete).

**Courses 55–62 are mostly senior material.** Their rubrics split a "Mid bar" from a "Senior bar", and their hard exercises are trade-off defence, failure analysis and full mock loops. A mid-level candidate needs 55 design-leveling (to know what is scored) and at most 56 and 61; the rest pay off only when the interview loop actually includes an architecture round. If you have one week, read 55 first. Senior loops weigh the behavioral and project deep-dive rounds about as heavily as design, so 74 closes the path.

## Prerequisite chains

### Core path (1–16)

```
1 js-fundamentals
        │
2 arrays-objects  ◄─── "Data Shaping" module is the explicit React prerequisite
        │
3 functions-deep  ◄─── closures/callbacks power Express middleware AND React hooks
        │
4 async-js        ◄─── required before anything that talks to a server
        │
5 errors-modules
        │
6 ts-basics ──► 7 ts-apps
        │             │
   ┌────┴─────────────┴────┐
   ▼                       ▼
BACKEND branch         FRONTEND branch
8 node-core            12 react-fundamentals
9 http-rest            13 react-state
10 express-api         14 react-ts (needs 7)
11 sql-data                │
   └───────────┬───────────┘
               ▼
       15 fullstack-crud  (needs both branches)
               ▼
       16 engineering-practice (better: interleave from course 10 on)
```

Courses 1–5 are a strict sequence. After TypeScript the backend branch (8→9→10→11) and the frontend branch (12→13→14) are independent and can interleave; alternating them is the retention-friendly choice, because HTTP semantics (9) explain React's fetch lessons (13) and immutable updates (13) are the same discipline as pure handlers (10). Courses 2–15 each open with a warmup bridge lesson that re-tests the earlier skills the course builds on: if a bridge feels hard, revisit the course it draws from.

Engineering practice (16) is listed last but its lessons unlock earlier: debugging tickets, test-writing and PR reviews after 10–11; migrations after 11 and the data-layer module of 15; incidents and project milestones after 15.

### "Best after" hints for every course

These are the `PREREQS` entries, grouped by the track each course now belongs to. One to three courses each; the course a hint names has its own hints, so chains are implied.

| # | Course | Best after |
|---|---|---|
| | **Core path** | |
| 2 | arrays-objects | js-fundamentals |
| 3 | functions-deep | arrays-objects |
| 4 | async-js | functions-deep |
| 5 | errors-modules | async-js |
| 6 | ts-basics | errors-modules |
| 7 | ts-apps | ts-basics |
| 8 | node-core | async-js, errors-modules |
| 9 | http-rest | node-core |
| 10 | express-api | functions-deep, http-rest |
| 11 | sql-data | errors-modules, node-core |
| 12 | react-fundamentals | arrays-objects, functions-deep |
| 13 | react-state | async-js, react-fundamentals |
| 14 | react-ts | ts-apps, react-state |
| 15 | fullstack-crud | express-api, sql-data, react-state |
| 16 | engineering-practice | express-api, sql-data, fullstack-crud |
| | **CRUD feature craft** | |
| 63 | crud-updates | fullstack-crud, api-design |
| 64 | crud-lists | react-state, crud-updates |
| 65 | crud-relations | sql-advanced, crud-updates |
| | **Code reading & bug hunts** | |
| 53 | code-reading | functions-deep, testing-quality |
| 66 | read-js | functions-deep, async-js |
| 67 | read-ts | ts-apps, read-js |
| 68 | read-react | react-state, read-js |
| 69 | read-node | express-api, read-js |
| | **Frontend craft** | |
| 28 | web-a11y-html | arrays-objects, react-fundamentals |
| 33 | css-layout | web-a11y-html |
| 34 | dom-browser | functions-deep, async-js |
| 35 | forms-ux | react-state, web-a11y-html |
| 36 | client-state | http-rest, react-state |
| 37 | react-patterns | react-state, react-ts |
| 73 | react-routing-rendering | react-state, client-state |
| | **Backend depth** | |
| 20 | security-auth | express-api, sql-data |
| 21 | sql-advanced | sql-data |
| 24 | api-design | http-rest, express-api |
| 25 | performance-caching | async-js, http-rest, fullstack-crud |
| 26 | design-patterns | functions-deep, express-api, sql-data |
| 27 | realtime-events | async-js, node-core, http-rest |
| 38 | auth-flows | express-api, security-auth |
| 39 | data-access | sql-data, sql-advanced |
| 40 | background-jobs | node-core, realtime-events |
| 41 | files-streams | node-core, http-rest |
| 42 | api-integrations | async-js, http-rest, api-design |
| 75 | llm-features | api-integrations, security-auth |
| | **Testing & delivery** | |
| 19 | testing-quality | errors-modules |
| 43 | git-workflow | js-fundamentals |
| 44 | node-tooling | errors-modules, node-core |
| 45 | deployment-ops | express-api, node-tooling |
| 46 | debugging-craft | async-js, node-core |
| 70 | testing-apps | testing-quality, express-api, react-state |
| 71 | ai-assisted-dev | testing-quality, code-reading |
| 72 | delivery-workflow | git-workflow, engineering-practice |
| | **JavaScript depth** | |
| 17 | regex-text | arrays-objects, errors-modules |
| 22 | dates-formatting | errors-modules |
| 23 | functional-patterns | functions-deep, async-js |
| | **Guided projects** | |
| 47 | project-task-api | express-api, sql-data, security-auth |
| 48 | project-inventory | sql-advanced, project-task-api |
| 49 | project-blog | regex-text, project-task-api |
| 50 | project-expenses | react-ts, fullstack-crud, forms-ux |
| | **System design** | |
| 29 | system-design-fundamentals | fullstack-crud, performance-caching, realtime-events |
| 30 | system-design-case-studies | system-design-fundamentals |
| 31 | system-design-crud | fullstack-crud, sql-advanced |
| 32 | system-design-crud-cases | system-design-crud |
| 54 | system-design-interview | system-design-fundamentals, system-design-crud |
| | **Architecture interviews (mostly senior)** | |
| 55 | design-leveling | system-design-interview |
| 56 | architecture-decisions | system-design-crud, design-leveling |
| 57 | distributed-data | sql-advanced, system-design-fundamentals, architecture-decisions |
| 58 | production-architecture | deployment-ops, architecture-decisions |
| 59 | security-architecture | security-auth, auth-flows, architecture-decisions |
| 60 | architecture-evolution | architecture-decisions, distributed-data |
| 61 | design-follow-ups | distributed-data, production-architecture |
| 62 | design-mock-loops | system-design-crud-cases, design-follow-ups |
| | **Coding & behavioral interviews** | |
| 18 | algorithms | functions-deep |
| 51 | interview-coding | algorithms |
| 52 | interview-concepts | sql-data, react-state, fullstack-crud |
| 74 | interview-behavioral | delivery-workflow, system-design-crud |

## Where each track slots in

The dashboard shows the tracks in this order. Courses 1–32 carry no `track` in their specs, so `trackFor` places them (and code-reading, 53) from one map in `shared/tracks.ts`; courses 33 and later declare their track in the spec.

| Track | Courses | Earliest sensible point | Notes |
|---|---|---|---|
| Core path | 1–16 | Start | The spine of the main path. |
| CRUD feature craft | 63–65 | After 15 and 24 | Written for working engineers; also the best post-capstone material on the main path. |
| Code reading & bug hunts | 53, 66–69 | After 4 async-js | 53 teaches the method (entry points, tracing, contracts, reading tests); 66–69 apply it to longer files. read-js first, then the one matching the stack you read at work. |
| Frontend craft | 28, 33–37, 73 | 28 and 33 right after 12 react-fundamentals | Accessibility (28) and layout (33) are on the job-ready path. dom-browser needs little React; forms-ux and client-state extend 13; react-patterns wants 14. |
| Backend depth | 20, 21, 24–27, 38–42, 75 | After 10–11 | 20, 21, 24, 26 and 27 fit between 10–11 and 15; 25 after 15. auth-flows after 20; data-access after 21; background-jobs after 27; api-integrations after 24; llm-features after 42. |
| Testing & delivery | 19, 43–46, 70–72 | git-workflow from week one | testing-quality before the capstone; node-tooling and debugging-craft after 8; deployment-ops after 10; testing-apps after 19; ai-assisted-dev after 53; delivery-workflow after 16. |
| JavaScript depth | 17, 22, 23 | One at a time from course 5 on | Off every path. regex-text and dates-formatting go deeper than the bridge lessons in errors-modules; functional-patterns after 3 and 4. |
| Guided projects | 47–50 | After 15 and 20 | project-task-api first: inventory and blog build on its shape. project-expenses needs the React branch and forms-ux. |
| System design | 29–32, 54 | After 15 | 31 and 32 (CRUD-flavoured) are the relevant ones at mid level; 29 and 30 cover the classic prompts; 54 is interview practice. |
| Architecture interviews | 55–62 | After 54 | Mostly senior material; see the senior design loop above. |
| Coding & behavioral interviews | 18, 51, 52, 74 | After 15 | interview-coding wants 18 algorithms. interview-behavioral needs real delivery stories, so it comes last. |

Rules of thumb:

- **Take at most one side course at a time**, interleaved with the spine at roughly one side lesson per two or three spine lessons.
- **Concept skills are shared across courses**, so any course you take also feeds the review scheduler. Concept reviews only draw from the same or earlier courses, so a side course never pushes you into material you have not reached.
- **The Continue shelf on the dashboard lists every started course**, so interleaving does not lose your place in any of them.

## What to skip

- **Already write JavaScript daily?** Run the skill check on 1–5 and work only the lessons you miss. The d3 challenge at the end of each lesson is the quick test.
- **On the main path**, the JavaScript depth track, the system design track (except optional 31) and the whole architecture track can wait until you have a reason.
- **Mid-level interview loop?** Skip 57–60 and 62. Take 55, then 56 and 61 if time allows.
- **Backend-only or frontend-only role?** Drop the other side's craft track (33–37 and 73, or 38–42) but keep the core branch for it: fullstack-crud needs both.
- **Safe to skim if experienced:** the js-fundamentals values module, the dates and regex lessons in errors-modules (17 and 22 cover them properly), and node-core buffers and streams (needed mainly for caching, ETags and 41 files-streams).
- **Practice Labs are optional.** They review the whole course and feed the review scheduler, but no longer count toward completion.

**Load-bearing lessons**, the ones most other content depends on:

1. *Update Without Mutating* (arrays-objects) and *The Immutable Update Catalog* (react-state): the same discipline taught twice.
2. *Closures* and *Function Factories* (functions-deep): middleware, hooks and the repository pattern all apply them.
3. *Promise Chaining* and *Async Error Handling* (async-js).
4. *Discriminated Unions* (ts-apps) and *Discriminated-Union Reducers* (react-ts).
5. *The Middleware Chain* (express-api) and *INNER/LEFT JOIN* (sql-data).
6. *Status Codes* and *Method Safety & Idempotency* (http-rest): ideal spaced-repetition material.

## Retired material

`tools/retire-plan.mjs` decides from the built content alone, so it gives the same list on every run; re-run it (`npm run retire:plan`) after `npm run build:content`. Each entry in `content/retired.json` is `{ id, rule, reason }`. Counts on 2026-11-12:

| Rule | Retired | What it hides |
|---|---|---|
| lab-trim | 1,025 | Practice Labs in courses 17–32 and 54–62 keep one review deck (the recall deck); their other lab lessons keep only their 4 most varied items |
| lab-recall | 430 | Recall decks over 12 cards in courses 1–32: typed-recall cards and cards on ideas the rest of the lab does not cover are kept |
| systems-view | 314 | "Systems view" lessons in courses 1–28 trimmed from about 19 to 8 items (d3, its alternate, the closing written review, then the most varied); the design track teaches this material |
| near-duplicate | 137 | Code drills in one lesson whose learner-written code is structurally the same (handler-* one-liners, status classifiers, LIKE drills, single-action reducers, element builders) |
| design-spec | 131 | Design and architecture code exercises whose prompt lists the decision rule or gives the formula to transcribe; mechanism simulators stay |
| reimplemented | 73 | A function rebuilt in a later course whose learners have already taken the earlier one (a "best after" ancestor) |
| retaught | 36 | sql-advanced's GROUP BY/HAVING re-teach, git-workflow's bisect lesson (debugging-craft keeps it), realtime-events' job-queue module (background-jobs keeps it), errors-modules' closures-for-encapsulation |
| exact-duplicate | 6 | The same exercise in two courses: the earlier course keeps it |

Never retired: d3 challenges and their alternates, `reviewOf` targets, written and test-writing exercises, the newer graded formats, courses 63–75, and the last exercise of any lesson. Every lesson keeps at least 4 exercises and at least one code exercise if it had one, so no lesson disappears.

The council estimated 3,000–3,700. The rest of that estimate needs new content first: seat 3's case library (about 680 case drills in 30, 32, 54 and 62 replaced by cold-prompt cases) and merging the 16 design courses into 9. The lesson floor of 4 also keeps about 500 lab items that a whole-lesson cut would hide.

## Pacing

Most exercises take about 2–4 minutes; challenges and written exercises take longer. A teaching lesson now averages about 14 live exercises, of which about 12 are needed to complete it.

| Scope | Courses | Teaching lessons | Live exercises in teaching lessons | To complete |
|---|---|---|---|---|
| Core path (1–16) | 16 | 168 | 2,714 (4,182 with labs) | 2,240 |
| Main path, required steps | 30 | 324 | 4,507 | 3,748 |
| Whole catalog | 75 | 1,251 lessons, labs included | 13,654 live, labs included | n/a |

| Cadence | Daily effort | Main path | Senior loop |
|---|---|---|---|
| 1 lesson/day | ~40–60 min | ~11 months | ~5 months |
| 2 lessons/day | ~1.5–2 h | ~24 weeks | ~11 weeks |

The whole catalog is not a goal: pick a path. The rest of each lesson (about 20%), the Practice Labs and the variants are mastery extras: the review scheduler brings back what you miss, and Practice can draw on them whenever you want more drilling.

The streak XP system and the review scheduler both reward steady daily work over bingeing, because reviews need day-scale gaps. One lesson per day plus that day's due reviews (or the daily review session) is the retention-friendly setting.
