# rv-reinforce-b: key ideas and reinforcement, courses 36–69 + planned 70–73 + the four projects

Reviewer `rv-reinforce-b`, 2026-11-13. I did not change anything in the repo except my two output files. Data: `opus55review/r2/key-ideas-b.json`. Scripts (in my scratch folder `rv-reinforce-b/`): `build.cjs` rebuilds the JSON from `ideas-*.cjs` and `proj-map.cjs`, and `report.cjs` / `retr.cjs` / `formats.cjs` / `links.cjs` produce the numbers below. Other agents are editing courses 37, 38 and 42 right now. **Re-run `node build.cjs --out <repo>/opus55review/r2/key-ideas-b.json` after batch 2 lands**, so the exercise ids and the retrieval counts are refreshed.

## 1. What the JSON holds

- **477 key ideas**: 466 across 28 surviving or planned courses (152 modules, 3–5 ideas each), plus 11 on the real projects. Each has `id`, `idea`, `why`, `lessons`, `exercises`, `laterCourses`. There are also extra fields:
  - `senior`: the senior delta, on every idea in courses 51–62 and 71;
  - `from`: the source course, for merged courses;
  - `retrieved`: keyword hits in each named later place;
  - `status`: set on the 15 AI-course ideas, which are planned and have no lessons yet.
- **Archived or merging courses are mapped onto their survivor:**
  - 36 → `react-patterns/state-kinds` and `server-state`.
  - 43/44/45 → `ship-it-concepts`, a proposed id for the order-70 course. It must not reuse the project id `ship-it`; this is the same collision as 53.
  - 53 → `read-codebase` (72).
  - 54 M1–4 → `design-leveling` (the merged "method and scoring" course). 54 M5 → `design-mock-loops/fresh-prompts`.
  - 60 M1 → `critique-design` (71). 60 M2–5 → `production-architecture` (smells, strangler, live-data, legacy-strategy).
  - 48 → `projects.inventory-api.keyIdeas`. 50 → `projects.task-web.keyIdeas`.
  - 49 → four ideas in auth-flows, crud-updates and crud-relations: markdown escaping, publish as an action endpoint, tags as a diff, threaded comments as paths.
  - AI-assisted development is `ai-assisted-dev` (73).
- **`exercises`:** up to 6 ids from the teaching lessons whose text matches the idea's keywords, listed core first and code first. One idea had no keyword hit and lists the lesson's core items instead (`exerciseMatch`).
- **`projects.<id>.steps.<step>.reinforces`:** for each real `bf` step, the key ideas its checks exercise. 107 links in total.
- **`mocks.<case>`:** the ideas each mock case should carry, and whether the case text already covers them.

**Method limits.** "Retrieved" means the idea's keywords appear in the title or prompt of a non-lab exercise in the named course, in the project step doc or check, or in the mock case JSON. It is a strong hint, not proof. A 0 almost always means the retrieval does not exist. A hit can be a lookalike, so section 2 uses tighter probes for counting.

## 2. Reinforcement audit

### 2a. Taught once, never retrieved (78 ideas)

These ideas name later places where they should come back, and none of those places contains them today. Grouped by job weight:

- **Auth, 8 ideas.** The whole of OAuth/OIDC (PKCE, state, verifying `iss`/`aud`/`nonce`, linking by `sub`), MFA recovery and re-auth, passkeys, session-id rotation, rehash-on-login, prototype pollution, markdown escaping. After auth-flows nothing asks for these again. Session rotation is not even checked by task-api step 8.
- **Architecture, 20 ideas.** The main ones:
  - In 57: anomaly-to-fix, quorum overlap, sagas, derived-is-rebuildable, event-sourcing-rarely.
  - In 58: RPO/RTO with restore tests, AZ headroom, autoscaling, static stability, strangler seam, parallel run.
  - In 59: trust boundaries on the diagram, RBAC/ABAC/ReBAC, enforcing where the data lives, envelope encryption, progressive friction.

  These are the senior-delta ideas. Today they live only in their own course: the six mock cases retrieve 57's exactly-once but none of 58's or 59's.
- **Interview coding, 9 of its 15 ideas.** Each pattern is drilled only in its own lesson, with the pattern named in the lesson title. Nothing interleaves them, so learners never practise recognising which pattern a problem needs, and that recognition is what interviews test.
- **Craft and reading:**
  - aliasing and shallow copies (read-js) and the async bug shapes (read-js) never reappear in read-node or read-react;
  - JSON Patch atomicity, delete policy per relation and gapped positions are never retrieved;
  - read-codebase's contract summary, house-style extension and refactor-under-green are retrieved nowhere.
- **Frontend:** the rules of hooks (call order), compound components, measure-then-memo, pure reducers and the RSC client boundary are each taught once.

Full list: `node report.cjs notfound`.

Two smaller signals from the same data:
- **26 key ideas appear only in extra items, never in core.** Examples: the atomic job claim (`SKIP LOCKED`/`RETURNING`), graceful shutdown, one error middleware, vulnerability-defence pairs, clocks-are-not-order, timeouts with bulkheads and circuit breakers, alerting on absence, billing's immutable invoices and entitlement snapshot, flag bucketing and all three planted-flaw critiques. A key idea with no core item is optional in practice. List: `node report.cjs nocore`.
- **No course in 36–69 contains one explicit retrieval item** ("from course N" or "warm-up"): 0 hits in 5,604 items. Every repetition is a re-teach.

### 2b. Over-drilled: re-taught instead of retrieved

Tight probes, counted on the title and prompt of non-lab items in active courses only:

| Mechanism | Courses | Items | Core | Comment |
|---|---|---|---|---|
| timeouts / AbortSignal | 30 | 86 | 16 | async-js owns it (22 items); 29 other courses explain it again |
| rate limit / 429 | 23 | 65 | 13 | api-integrations (17) and auth-flows should be the only owners |
| transactions | 22 | 124 | 36 | spread across 22 courses, but most are real uses; acceptable |
| retry / backoff | 21 | 61 | **8** | widely re-explained but rarely core: lots of exposure, little verified practice |
| idempotency | 21 | 68 | 21 | split between api-integrations (9), http-rest (7) and api-design (6), with no owner |
| offset + cursor pagination | 16 + 15 | 102 | 25 | taught as new in fullstack-crud, api-design, system-design-crud, react-patterns and api-integrations |
| replica lag | 15 | 67 | 15 | 57 owns it; 14 others re-explain it |
| audit log | 19 | 64 | 23 | fine as a theme, but 62 and 63 should share one model |

The B-06/C-07 counts (retry 50, idempotency 29) used broad terms. With strict probes the spread is smaller but the shape is the same: **many courses, few core items, no retrieval link.**

**Recommendation:** give each mechanism one owner lesson. Everywhere else, its first appearance in a lesson is a labelled retrieval item drawn from the owner's item pool, plus one new twist ("now with a webhook"). The explanation is not copied. Proposed owners in my range:

| Mechanism | Owner lesson |
|---|---|
| Retrying a provider call (HTTP outcome classes) | `api-integrations/errors-retries` |
| Backoff and dead letters for jobs | `background-jobs/retries-failures` |
| Idempotent consumers | `background-jobs/retries-failures/idempotent-handlers` |
| Idempotency keys, outbound | `api-integrations/errors-retries/timeouts-retries` |
| Idempotency keys, server side | `read-node/crud-ops` (as reading practice); the teaching lesson stays in api-design (rv-reinforce-a) |
| Exactly-once in design rounds | `distributed-data/delivery-sagas`, with `design-follow-ups/correctness` as its retrieval format |
| Cursor pagination | api-design (rv-a); react-patterns and crud-lists retrieve it on the client side |

### 2c. Holes opened by the consolidation itself

- **Health and readiness checks have 0 active exercises in 36–69, and Dockerfile and semver have 0 in the whole active catalogue,** once 43–45 are archived. Canary and blue-green deploys drop to 2 items.

  p2-projects already marks those archive entries PENDING. Keep them pending until `ship-it-concepts` exists, and do not merge the archive JSON early.
- **33 of the 108 lesson links in the four `project.json` files point at archived or merging courses:**
  - ship-it: 22 of 25;
  - inventory-api: 8 (into project-inventory and system-design-crud-cases);
  - task-web: 2 (into client-state);
  - task-api: 1 (into node-tooling).

  The c14/c16/c10 agents must re-point these at the surviving lessons when they merge. Otherwise the Projects page sends learners into the Archive.
- **No open-format items in 36–69:** there are 0 `diagram`, `review`, `estimate`, `trace` and `branch` items, even though batch 1 built all five formats.
- **No written core in the design courses:** 55–62 hold 113 written items, but none is core. Only 37 and 38, which c08/c10 have just edited, carry written core. The batch 2 groups c15–c17 plan written core for the design courses; this audit confirms the starting point is zero.

### 2d. Projects as checkpoints: coverage by course

These are the shares of a course's key ideas that at least one real project step checks:

| Course | Ideas checked by a project |
|---|---|
| ship-it-concepts | 19/24 |
| project-task-api | 10/15 |
| read-react | 6/12 |
| inventory-api (48) | 5/6 |
| auth-flows | 9/27 |
| react-patterns | 7/27 |
| data-access | 5/15 |
| crud-updates, crud-lists | 4 of 12 each |
| **background-jobs** | **0/15** |
| **files-streams** | **1/15** |
| **api-integrations** | **2/15** |
| **crud-relations** | **0/9** |
| production-architecture (30), security-architecture (15), design-follow-ups (15), interview-coding (15), read-codebase (12) | 0 |

The backend depth electives that the review called "must keep" (§7) have no real project at all. No project runs a worker, receives a webhook, stores an upload, or has a parent/child resource.

### 2e. Mocks

The six cases carry 66 of 73 named idea retrievals. Their coverage is narrow, though: they are all senior SaaS-platform cases, and they retrieve 57 and 61 well but almost nothing from 58, 59 or the CRUD craft track. Approvals touches only 5 of its 7 named ideas, and flag-service 5 of 6.

## 3. Gaps beyond BATCH2 (weighted to real jobs)

Each gap names its place and the key ideas it retrieves. The ids are in the JSON.

1. **inventory-api step 11, "Alerts via outbox and a worker".** When a movement crosses the reorder point, write an outbox row in the same transaction. A worker claims rows with a lease and `UPDATE…RETURNING`, POSTs to a fake supplier webhook with a timeout and backoff, dead-letters after N tries, and exposes `GET /jobs/stats` (oldest age).

   Checks: kill the worker mid-job and prove there is no duplicate send, using a fake that counts idempotency keys. This retrieves 9 background-jobs and api-integrations ideas that have no checkpoint today. It is the highest-value addition in my range.
2. **inventory-api step 12, "Receive supplier webhooks".** Verify an HMAC over the raw body with `timingSafeEqual`, reject stale timestamps, dedupe event ids, return 2xx quickly and process afterwards.

   Checks: tampered body, replay, reordered events. Retrieves `api-integrations/webhooks/*` and `auth-flows/mfa-totp/totp-window-no-reuse` (HMAC).
3. **task-api step 11, "Projects and ordered tasks"**, plus a matching task-web step 11.
   - Routes: `/projects/:id/tasks` scoped through the parent and the owner; delete policy `restrict` with an impact preview (`GET …?dryRun`); manual order with fractional rank keys and a "move after X" request.
   - Checks: a child fetched through the wrong parent gets 404; concurrent moves; a subtree cannot be moved under itself if folders are added.

   Retrieves 7 of the 9 crud-relations ideas, which have no checkpoint today.
4. **task-api step 12, "Attachments".** Streaming upload with a size cap enforced mid-stream, magic-byte sniffing, a content-addressed store (temp file then rename) and a `Range` download (206/416).

   Retrieves 6 files-streams ideas. The "every upload goes into memory" bug is a common interview take-home failure.
5. **ship-it step 11, "Zero-downtime migration".** Rename a column with expand → backfill → contract across two tagged releases, while the running old server keeps passing its tests against the new schema.

   Expand/contract has 3 items in the whole app, yet it is the most common real deploy incident. Retrieves `production-architecture/deploy-safety/*`, `data-access/transactions-lifecycle/migrations-append-only` and `ship-it-concepts/config-scripts/build-once-promote`.
6. **Multi-tenancy lesson, in crud-relations or security-architecture/authorization.** Tenant id on every row; tenant scoping in one repository layer, with Postgres RLS as a concept; a read-node hunt for a missing tenant filter in a report query; tenant-aware unique indexes.

   B2B SaaS is the commonest CRUD job, and today tenancy appears only as the "whale" follow-up (2 courses, 4 items).
7. **Mid-level mock cases (3).** "Task tracker with sharing", "Inventory reservations" and "Comments with moderation", each a 30-minute API and data model round. The clarifying Q&A reveals the house conventions: 404-not-yours, 409 on version, cursor shape.

   The `/mock` cases today are all senior platform designs. These would carry the crud-updates, crud-lists and crud-relations ideas and the `project-task-api` ideas into interview form. README §6 lists "an API and data-model round for mid-level roles", but BATCH2 c16's case list is SaaS-platform only.
8. **critique-design: "Review your own design".** The learner's inventory-api `DESIGN.md` (step 10) is graded against the review-lens checklist as a written item. One planted-flaw diagram is generated from their own endpoint list. Retrieves `critique-design/review-lens/*` with transfer to the learner's own work.
9. **Incident replay `branch` session in debugging-craft.** The learner's ship-it service is slow after a deploy. Steps: JSON logs → deploy marker → the request-id trail → the flag that changed → roll back.

   Retrieves `design-follow-ups/operability/debug-the-design-live`, `ship-it-concepts/deploys-ops/*` and `debugging-craft/*`. SLO/SLI has 1 item in 36–69, so add one SLI/burn `estimate` item here as well.
10. **`new:timed-mixed-set` in interview-coding.** 12 unlabelled problems drawn across the five pattern modules. The learner first picks the pattern (a quiz), then codes under a timer (Practice "Timed" mode exists). The narrate-first written step comes from BATCH2 c18. This turns 9 never-retrieved ideas into interleaved practice.
11. **Project-story builder from `bf log`** (design-leveling/project-deep-dive). A written item pre-filled with the learner's own build log: steps, mutation score, commit count. They answer the story shape (context, constraint, decision, alternative, result) with their own numbers. The README calls this "a project-story builder"; with the build log, the stories are the learner's real work, not invented ones.

## 4. On the reinforcement design: proposals for the joint spec

`rv-reinforce-a.md` did not exist when I finished, so these are my own proposals for the joint spec.

**Key ideas as data, not prose.**
- Add an optional `keyIdeas: [id]` to lesson specs (teaching) and `retrieves: [id]` to lessons, project steps and mock cases (retrieval). Seed both from the two `key-ideas-*.json` files.
- Add a `tools/key-ideas.mjs` gate next to `tells.mjs` with three rules:
  - every key idea has at least 1 core item in a teaching lesson;
  - every key idea has at least 2 retrieval sites after it, and at least one of them is a project step or a mock;
  - no mechanism is taught (not retrieved) in more than 2 courses.

  The section 2a and 2b lists become its first failures.

**Retrieval served from the existing item pool.**
- A lesson's `retrieves` makes the daily session (e2-daily `dailySession`) serve one item from the idea's pool before the lesson slice. The pool is the core and extra items of the teaching lesson, and the scheduler's `check`/`recode` modes already exist.
- That costs no new content and replaces the re-teaching in 21 to 30 courses: the later lesson's text shrinks to "You met X in course N; here is the twist."
- Key-idea strength can be the minimum FSRS retrievability of its items. "Weakest skills" on Today becomes "weakest key ideas", ranked by verified first-try misses, which fixes the E #8 complaint at the right grain.

**Transfer gate.**
- A key idea counts as *held* only after a pass in a different context from the one that taught it: a later course's retrieval item, a project check, or a mock rubric item.
- e1's per-lesson mastery stays as it is. The key-idea view adds "held, practised once, not yet transferred".
- This is what makes projects into checkpoints and not just extra work.

**Projects as reinforcement checkpoints.**
- Put `proj-map.cjs`'s `reinforces` lists into each `project.json` step as `keyIdeas`; p-projects' `skills` field already exists alongside it. A step pass then records evidence per key idea and resets each idea's review clock, so it counts as a spaced retrieval.
- Each step doc opens with a 3-question "Before you start" recall drawn from those ideas, in the pretest style: a wrong answer schedules nothing.
- `nextProjectStep` should unlock a step once its key ideas are taught, not only when whole courses are done.
- Fix the 33 archived-course links first.

**Interview and design tracks: carry key ideas into mocks and case reviews.**
- **Case files.** Add `keyIdeas` to every `content/mocks/cases/*.json`. Give each `followUps[]` and each `contrast.deltas[]` an `idea` id; m-mock's deltas already map almost one-to-one to the `senior` fields in my JSON.
- **The reveal** groups the result by key idea, showing three things for each: the mid evidence you gave, the senior delta you gave or missed, and a link to the teaching lesson.
- **Missed senior deltas** go to remediation (e1's `remediation` table) as that idea's written or diagram item.
- **The spaced re-attempt** listed as not done in m-mock should be scheduled per missed idea: a variant follow-up on the same idea in 3 days, not the whole case again.
- **Critique items.** Each graph flaw tag maps to a key idea:

  | Flaw tag | Key idea |
  |---|---|
  | `sync-third-party` | `critique-design/planted-flaws/sync-third-party-in-request` |
  | `publish-before-persist` | `…/publish-before-persist` |
  | `cache-no-invalidation` | `…/cache-without-invalidation` |
  | `shared-db`, `sync-cycle` | `…/shared-db-and-sync-cycles` |
  | `spof` | `critique-design/review-lens/review-checklist` |

  A critique miss then schedules the idea and not only the item.
- **The senior delta as an exercise.**
  - Format: a written "upgrade this answer" item for each key idea in 55–62. The prompt is a passing mid answer, and the rubric is the idea's `senior` line plus one shared bullet.
  - It reuses `design-leveling/calibration` and gives every architecture idea a cheap retrieval that is also interview practice.
  - In mixed design drills, interleave ideas across 57/58/59/61 so that "RPO/RTO" turns up inside a billing follow-up, not only in 58.
- **Follow-up reference (61) as the hub.** Each of 61's six structures (scale, whale, failure, correctness, change, operability) should list the key ideas it retrieves from 40, 42, 57, 58 and 59. The mock planner already picks follow-ups by structure (`planMock`), so it can rotate them to cover the learner's weakest ideas in that structure instead of rotating by seed.

**Guardrails.**
- Keep key ideas at 3–6 per module. My JSON has 3–5, average 3.1, because I kept only what a working developer must hold. Do not pad modules to 6.
- The `why` line should appear on the lesson-complete card as "Why this matters at work". It is cheap and motivating.
- Do not let key ideas become a second, coarser skill taxonomy competing with `skills`: key ideas are the review and transfer unit, skills stay for search and filters.
