# Wave 10 briefs: "Architecture interviews" track (courses 55-62)

User request: "add an additional system design and architecture track, optimized for job interviews
for CRUD webdev SWE roles, mid or senior level" — plan/review via Opus agents, Fable orchestrating.

Decision trail (session artifacts, in the session scratchpad
`C:\Users\Owner\AppData\Local\Temp\claude\C--Users-Owner-Desktop-opusboot2\34e2ab9d-1100-432d-9476-1aa29e7ae2a1\scratchpad\`):
- `plan-a.md` — Planner A (interview fidelity): full lesson/drill detail for leveling, decisions,
  follow-ups, production, security, review, mock cases.
- `plan-b.md` — Planner B (technical depth): full lesson/drill detail with test-level specs for
  decisions, distributed data, workflows, production, evolution, capstone prompts.
- `merge-memo.md` — the lead's first merge (9 courses).
- `plan-review.md` — adversarial review. VERDICT: APPROVE-WITH-CHANGES. Its R1-R13 and T1-T10 are
  ADOPTED IN FULL and binding. Where this file, the review, the memo, and the plans disagree:
  **this file > plan-review.md > merge-memo.md > plan-a/plan-b.**

## Track (already wired by the lead — builders do NOT touch shared files)

- `shared/tracks.ts`: `{ id: 'architecture', title: 'Architecture interviews', help: 'Mid & senior system design and architecture loops for CRUD web roles: defend decisions, survive follow-ups, and run full mocks.' }` — DONE.
- `content/CONTENT_GUIDE.md`: track list + the frozen wave-10 concept-id table — DONE.
- Every course declares `track: 'architecture'` and states prerequisites 29-32 + 54 in its description.
- Lead-owned, end of wave: README.md (track list, curriculum table, totals), HANDOFF.md, memory.
- Builders may ONLY create/modify `content/src/NN-<id>.course.mjs` and `content/src/NN-<id>/*` for
  their own course. Nothing else. No servers, no data/, no shared files, no sibling course files.

## Final lineup

| # | id | title | approx ex | primary sources |
|---|---|---|---|---|
| 55 | `design-leveling` | Design Interview Leveling: Mid vs Senior | ~158 | plan-a §course-55 + review R4 |
| 56 | `architecture-decisions` | Architecture Decisions & Boundaries | ~190 | plan-b §course-55 + plan-a §course-56 + review R5 |
| 57 | `distributed-data` | Distributed Data & Workflows | ~196 | plan-b §course-56 + §course-57 + review R2 |
| 58 | `production-architecture` | Production Architecture: Deploys, DR & Capacity | ~190 | plan-a §course-58 + plan-b §course-58 + review R6 |
| 59 | `security-architecture` | Security Architecture for Design Interviews | ~170 | plan-a §course-59 + review R7 |
| 60 | `architecture-evolution` | Architecture Review & Legacy Evolution | ~180 | plan-a §course-60 + plan-b §course-59 + review R8 |
| 61 | `design-follow-ups` | The Follow-Up Gauntlet | ~175 | plan-a §course-57 + review R9 |
| 62 | `design-mock-loops` | Full Mock Loops: SaaS Platform Cases | ~186 | plan-a §course-61 + plan-b §course-60 prompts + review R10 |

File names must be exactly `content/src/NN-<id>.course.mjs` (generate matches the `-<id>` suffix),
with module files in `content/src/NN-<id>/` and a `_xx.mjs` helper copying the `_sdi.mjs` pattern.

## House conventions (track-wide)

- **Lesson anatomy**: plan-b's Std-13 mix as the default (quiz 1, flashcard 1, steps 1, code 5-6 incl.
  one d3 challenge, output 1 AUTO, parsons 1, spot 1, match-or-fill 1; "+W" = one written d2 replaces a
  d2 code). 55 and the written-heavy lessons of 60/62 use plan-a's anatomy. 12-15 exercises per lesson.
- **Leveling scheme** (plan-a §4, narrowed by review R11):
  - Every written mock: rubric labels prefixed `Mid bar:` / `Senior bar:` (3-4 + 2-3 items).
  - d3 is used ONLY for (1) the lesson's code challenge and (2) the lesson's senior written. All other
    types (quiz, steps, match, fill, flashcard, spot, output) stay d1-d2, labs stay d1-d2.
  - d3 code is a "challenge" (guide rule 10), NOT labeled "the senior answer" anywhere. Only written
    items carry mid/senior meaning. `senior-signals` concept tag on every senior-bar written.
  - One "Which answer is senior?" quiz per topic lesson in 55/56/61/62 (optional elsewhere): must
    include an over-engineered distractor; options within ~25% length of each other; never
    position-dependent options.
  - "Mid vs senior" table in topic-lesson explanations of 55/56/61/62 ONLY; courses 57-60 use a short
    "How this comes up in the interview" box instead. Never in labs.
  - Interviewer-voice prompts ("Interviewer: ...") for mock/follow-up items.
  - Written items capped at 2 per topic lesson outside course 55; each paired with a steps model answer.
- **reviewOf (validator-enforced, validate.mjs:93-96)**: EVERY d3 exercise of ANY type needs another
  exercise in the SAME course whose `reviewOf` points at it. The **d2 item carries `reviewOf: ref(<d3>)`**
  (course 54 pattern) — putting reviewOf on the d3 itself fails. One reviewOf per exercise, so each d3
  needs its own distinct alternate. Never point reviewOf at another course. `writtenEx` DEFAULTS TO
  difficulty 3 (_lib.mjs:177): set `difficulty: 2` on every written except the lesson's senior written,
  which keeps d3 and gets a d2 alternate pointing at it.
- **Practice Lab**: final module `practice-lab` "Practice Lab", 36-40 items, plan-b split (cards 10,
  parsons 6, fill 8, spot 8, match 4, steps 4-6) or plan-a's; covers every module in course order; d1-2 only.
- **Determinism**: injected `now`/tick indexes only; seeded `mulberry32` for any jitter; `fnv1a` copied
  per course; node:crypto only with injected key+IV (state in prompts that fixed IVs are test-only);
  node:sqlite in-memory via the `_crud.mjs` prelude pattern; no fs/network/shell/Date.now/Math.random.
- **Honesty labeling**: course descriptions + relevant lessons say clusters/regions/brokers/workflow
  engines are simulations and what they simplify; SQLite is real (guide rule 13).
- **Softening rules (review R13)**: no named-company process claims; no numeric leveling thresholds
  presented as real (toy models labeled toy); "SaaS-shaped prompts are common at product companies",
  not "these are what candidates actually get".
- **Concept ids**: ONLY existing vocabulary + the frozen wave-10 table in CONTENT_GUIDE.md. Tag 40-70%
  of exercises with 0-2 concept tags.
- **Topo-sort fatigue (review O3)**: it appears in several courses; in at least 56 and 62, pass a
  given `topo()` helper in the prompt so the mechanism under test is the new part.

## Validator & authoring rules digest (binding; full detail in plan-b §7, plan-a §7, review §5)

1. No `${}` inside `code\`...\`` solutions/tests — concatenate strings. Grep your spec for `${` inside
   code blocks before generating. Escape literal backticks as \\`.
2. Starter-must-fail: every codeEx test asserts a concrete positive value right after `has()`; never
   only "does not throw" / falsy checks. fnEx cases are JSON-serializable: no Infinity/undefined/Map —
   "never converges" returns `null`.
3. AUTO output: never print stacks (Windows paths), no locale/Date-local methods, round floats, map
   sqlite rows to plain objects.
4. 8s grader timeout: bound brute force (schedules ≤ 8 ops, ≤ 6 items / ≤ 3 bins for packing, autoscaler
   ≤ 200 ticks); graph drills need a terminating cycle test + prompt requiring a visited set.
5. Parsons: one valid order forced by data dependencies, 6-10 lines; distractors never equal a solution
   line. Spot: bugLines non-blank, numbered after `code` dedent, symptom in prompt. Fill: one decision
   per blank, spelling variants, `mode:'text'` for prose. Match: right side short unique plain text.
6. Lesson explanations: ≥150 words, worked example walked line by line, "Common mistakes" — the
   validator only checks length, so hold the bar yourself (wave-9 flagged thin explanations).
7. Specific contract fixes from review §5 (T1-T10) are restated in the owning course's section below.
8. Commands (always with your own --course): `node tools/generate.mjs --course <id>` then
   `node tools/validate.mjs --course <id> --concurrency 2`. Eight builders run in parallel: validate
   parses every build JSON, and a sibling's in-flight non-atomic write can throw a SyntaxError —
   re-run once before investigating. Loop generate→validate→fix until both exit 0. Never weaken a test.

## Per-course briefs

Each course section lists: module map (with source sections), the ownership ledger (drills this course
is the single owner of), and a DO-NOT-DEFINE list (mechanisms owned elsewhere — cite the owner in prose
instead; "cite" = name the course/lesson in the explanation, never re-drill).

### 55 `design-leveling` — "Design Interview Leveling: Mid vs Senior" (~158)

Plan-a course 55 with review R4 applied:
- M1 scorecard (2 lessons), M2 driving (2), M3 project-deep-dive (2), M4 tech-leadership (2),
  M5 calibration (2), M6 practice-lab. Per plan-a, but:
- M4-L1 REPLACED: `design-docs-out-loud` — "Presenting alternatives and design docs in the interview".
  No ADR code (56 M6 owns ADRs; cite it). Quiz/steps/match/written only (~10 items).
- M1: scoreRound/levelFor prompts say "a toy model of a common rubric shape; real companies differ".
  No named-company claims anywhere (R13). `talkRatio` returns shares only, no ideal-% threshold.
- Learners can run `lintAnswer` on their own text in the Playground (do NOT claim they can paste into
  a test).
- M2-L1 reworded: "ask the 2-3 questions that change the design, then propose assumptions out loud",
  citing course 54 clarifying-questions.
- M1-L1 explanation gets the "How to use this track" guidance: mid candidates prioritize 55, 56, 61, 62
  (+ depth in 31/32/54); senior candidates add 57-60. Also note (review O1) that many mid loops run a
  lighter product/API/data-model round — point mid candidates at 31/32/54 and 56 M3/M4 first. The
  course description opens with "Finish System Design Interview Practice (54) first."
- M5 calibration mini-cases per plan-a §6B; one of the three may reuse a 54 prompt shape (review O5).
- The FTS-vs-search-cluster ADR written moved OUT (now in 56 M3-L1).
OWNS: scorecard/leveling drills, lintAnswer/talkRatio/probeCoverage/consistencyCheck, calibration.
DO-NOT-DEFINE: ADR lint/log (56), anything from the cut M4-L1.

### 56 `architecture-decisions` — "Architecture Decisions & Boundaries" (~190)

Merged per review R5. Six topic modules + lab; M4 has 3 lessons:
- M1 boundaries: L1 `choosing-structure` = plan-b 55 M1-L1 minus coDeployPairs/sharedTableWriters/
  distributedMonolithReport (moved to 60): code = structureAdvice, networkCost, deployIndependence;
  challenge suggestBoundaries with the specified greedy rule (merge highest-call-count pair, ties
  lexicographic, stop at k). L2 `module-boundaries` = plan-b as designed (boundaryViolations,
  instability, moduleCycles, ownershipViolations; challenge extractionCandidates).
- M2 communication: L1 `sync-async` = plan-b (simulateOutage, classifyCall, pathAvailability; challenge
  planBoundaries). Choreography vs orchestration = one paragraph + forward ref to 57 M4-L2, no drill.
  L2 `contracts` = plan-b minus contractCheck (19 owns it) and removableFields: compatibility,
  safeDeployOrder; challenge expandContractSteps (property-graded, embed reference compat in test).
- M3 data-stores: L1 `sql-or-nosql` = plan-b + plan-a's minimalStoreSet as the d3 (storeFit,
  embedOrReference, unmetRequirements; challenge minimalStoreSet with ≤8 items + stated tie-breaks).
  Include the written: "Postgres FTS vs a search cluster" (moved from 55; review M4 note — the search
  decision lives here). L2 `key-design` = plan-b (compositeKey via concatenation, servesQuery,
  queryItems, hotKeyRisks; challenge auditKeyDesign).
- M4 edges (3 lessons): L1 `api-style` = plan-a minus countQueries (39 owns N+1) — replace with
  `cacheability(endpoints)`; keep bffCompose, queryCost. L2 `rendering-client-data` (NEW, review M1/O2):
  "Rendering and client data architecture" — SSR/SSG/CSR/ISR choice per page type, client cache layers
  and server state, optimistic updates, perf budgets; code: `renderStrategy(pages)`,
  `cacheLayers(reads)`, + one more drill + d3 challenge of builder's design; cite 13/36 client state
  and 50 offline-sync. L3 `gateway-versioning` = plan-a with routeRequest RENAMED `routeByVersion`;
  minSupportedVersion, sunsetImpact (this course owns client-version policy; 60 owns system retirement).
- M5 judgment: L1 `build-vs-buy` = tco, breakevenMonth, exitCost; challenge buildOrBuy.
  L2 `cost-models` = monthlyCost, allocateShared (largest remainder), reservedCount; challenge costReview.
- M6 adrs = plan-b 55 M5 (validateAdrLog, currentDecision, renderAdr — exact string via concatenation,
  escape backticks; challenge decisionsInForce; fitnessReport, revisitDue, reversibility with doorType
  folded in; challenge decisionReview).
OWNS: compatibility()/safeDeployOrder (the track's ONLY schema-compat checker), extractionCandidates
(the only which-module-first drill), minimalStoreSet, key design, ADR drills, build-vs-buy/cost,
client-version policy, rendering/client-data architecture.
DO-NOT-DEFINE: invariant-boundaries/aggregates (57 M4-L2 owns crossingInvariants), contractCheck (19),
countQueries/N+1 (39), coDeployPairs/sharedTableWriters/distributedMonolithReport (60), derived
stores/alias swap (57), anything multi-region (58).

### 57 `distributed-data` — "Distributed Data & Workflows" (~196)

Per review R2 — six topic modules + lab, isolation first:
- M1 `isolation-locking` = plan-b 56 M4 both lessons, with fixes: label the serializable simulator "a
  conservative read/write-conflict checker, stricter than Postgres SSI" (T1: numbered contract in the
  prompt, incl. "a tx reads its own buffered writes", snapshot at first op, buffered writes,
  first-committer-wins; schedules ≤8 ops; fnEx expects from a ref function); on-call doctors for write
  skew; cite 32 booking races + BEGIN IMMEDIATE fixes; DROP the BEGIN IMMEDIATE AUTO output (T6 —
  replace with simulator AUTO or quiz); challenge = `resolveDeadlocks(held, wanted, txns)` composing
  waitForCycles+chooseVictim (T5), NOT simulateLockManager; `transferOrdered` takes a db wrapper that
  records UPDATE ids, tests assert ascending order + balances + CHECK rejection (T7).
- M2 `replication-failover`: L1 = quorumProps, readRepair, challenge simulateLeaderless. CUT
  writeAck/quorumRead (04 `write-quorum`, 05 `quorum-read` — cite). L2 = plan-b failover/leases/fencing
  (createLeases, createFencedStore, promote, splitBrainIntervals; challenge simulateFailover); cite
  40's reservation-token leases.
- M3 `consistency`: L1 session guarantees = pickReplica, monotonicReadViolations, causalViolations,
  updateSession; challenge `routeSession(replicas, session, ops)` (replaces isLinearizable, which
  becomes a quiz + flashcard). L2 CAP/PACELC + clocks-lite = duringPartition, opPolicy,
  strongReadLatency, compareVC, lwwLosers; challenge partitionReport. NO HLC lesson, NO CRDT lesson
  (3-4 lab flashcards + one quiz instead; cite 32 collaborative-editing for LWW/3-way merge).
- M4 `delivery-sagas`: L1 = chainSemantics, crashMatrix, dedupeHorizonOk, keyedProcessor (d2);
  challenge runPipeline. CUT consumeWithCrash (27 commit-timing). NO partitioned-logs lesson (27
  systems-view owns it — cite). L2 sagas+choreography/2PC in one lesson: opener
  `crossingInvariants(invariants, aggregates)` (from plan-a 56 M5-L1 — this course owns it);
  sagaReducer, compensationsFor (pivot rule), twoPhaseCommit, chooseTxnStrategy, traceChoreography;
  challenge `resumeSaga(log, def)`. CUT runSaga (26 `saga-challenge` exports runSaga — cite 26).
- M5 `cdc-derived` = plan-b 57 M4 as designed; SINGLE OWNER of row-image CDC, LSN-guarded
  `applyToIndex`, bucketChecksums/diffBuckets, driftReport, snapshotThenCatchUp, aliasSwapRebuild.
- M6 `event-sourcing-workflows`: L1 = appendEvents, project, projectionLag, upcast; challenge
  createEventStore (sqlite, UNIQUE(stream_id,version), snapshotEvery); foldAccount cites 26/40
  replay-events. L2 durable workflows = createTimerStore (sqlite), orderProcess, nondeterminismCheck;
  challenge `runWorkflow` with T3 contract: it APPENDS to the passed history array in place and
  rethrows; tests inspect the array after assert.rejects; injected activities, no timers.
- Multi-region material (plan-b 56 M5) does NOT live here — moved to 58 M5. CRDT drills cut.
OWNS: isolation/locking, quorums/failover/fencing/leases, session guarantees, CAP/PACELC,
delivery semantics, sagas/2PC/crossingInvariants, CDC + derived-store correctness, event
sourcing/projections, durable timers/replay.
DO-NOT-DEFINE: runSaga (26), partitioned-log/consumer-group drills (27), consumeWithCrash (27),
writeAck/quorumRead (04/05), multi-region routing (58), reconcile-vs-external (30/40 own it; 61 M3
has the invariants/repair angle).

### 58 `production-architecture` — "Production Architecture: Deploys, DR & Capacity" (~190)

Merged per review R6. Six topic modules + lab:
- M1 deploy-safety: L1 mixed-versions = compatMatrix (takes a GIVEN `compatible(a,b)` helper — do not
  redefine 56's compatibility), cacheFormatSafe, + a "months-old mobile clients" drill composing 56's
  version policy. CUT isBackwardCompatible. L2 cross-component = deployOrder (topo + cycle error);
  challenge intermediateStatesValid (alternate: deployOrder). CUT planFieldRename (31 + 56 cover renames).
- M2 backups-dr = plan-b set ONLY: L1 recoverablePoint, restoreChain, restoreMinutes, meetsObjectives;
  challenge pitrRestore (real sqlite, T-fix: transactional rollback on unknown table). L2 drFrontier
  (Pareto), pickDrTier, failoverMinutes, drillGaps; challenge drPlan. Keep "replication is not a
  backup" as prose. No fencing here (57 owns it — cite).
- M3 capacity-autoscaling = plan-b 58 M2: instancesForAzLoss, runwayMonths, startBy; challenge
  capacityReview; targetTrackingDesired, queueDesired, stepPolicy; challenge simulateAutoscaler
  (exact tick contract in prompt, ≤200 ticks, flapping test with cooldown 0 vs 3). SINGLE OWNER of
  runway/lead-time math — 61 cites it.
- M4 fault-isolation = plan-b 58 M3: shuffleShard, overlap, fullOverlapProbability, blastRadius;
  challenge placeTenants (the track's ONLY tenant bin-packing drill); lkgConfig, controlPlaneHazards,
  capacityAfterAzLoss; challenge simulateControlPlaneOutage. Add a tenancy-tiers paragraph
  (pool/bridge/silo) + quiz, citing 31 tenant scoping (review M2).
- M5 multi-region-residency: L1 = `routeRead` (renamed; staleness-aware read routing from plan-b 56
  M5), writeLatency, routeTenant, uniqueClaim; challenge regionFailover (reducer: promote, lostWritesMs
  = lag, block failback until caught up). CUT regionalLatency (dupe of writeLatency). L2 residency =
  residencyAudit, derivedCopies; challenge remediate.
- M6 data-lifecycle: L1 = partitionsToDrop, lifecycleActions, tierCost, archiveBatch (real sqlite,
  idempotent, transactional); challenge runArchival (crash-resume same end state). L2 erasure =
  erasurePlan, `createShredder` (THE crypto-shredding drill — AES-256-GCM, T10 contract: blob
  `{iv, tag, data}` base64, key Buffer.alloc(32,n), IV Buffer.alloc(12,n), tests assert round trip /
  null after forget or tamper / inequality, never exact ciphertext; prompt: IV reuse is test-only),
  overdueSystems; challenge erasureOrchestrator. 59 cites this course for shredding.
OWNS: fleet deploy sequencing, backups/DR/PITR, capacity/runway/autoscaling, cells/shuffle
sharding/static stability, tenant placement, multi-region homing + residency, retention/archival/
erasure + crypto-shredding.
DO-NOT-DEFINE: schema compatibility() (56), fencing (57), cost models (56), secrets rotation/envelope
(59), rename planners (31/56).

### 59 `security-architecture` — "Security Architecture for Design Interviews" (~170)

Plan-a course 59 with review R7. Five topic modules + lab:
- M1 threat-modeling = plan-a as designed (boundaryCrossings, unprotectedFlows; challenge
  attackSurface; strideFor, prioritize; challenge threatModel).
- M2 authorization: L1 models = abacCheck + ONE ReBAC checker: plan-b's `check` (rewrites, visited set,
  cycle test must terminate) + `expand`. CUT rbacCheck/expandRoles (31/20 own them — cite). L2
  placement = filterAuthorized, decisionCache, + `checkAtVersion` (moved here — the "new enemy"
  problem); challenge revocationWindow.
- M3 keys-secrets: L1 rotation = rotationGaps + a DB-credential dual-user rotation d2 drill; challenge
  planRotation (gaps must be empty). CUT pickKey/verifyDuringRotation (20 keyring drills — cite) and
  plan-a's rotationPlan (same as planRotation). L2 envelope+PII = envelopeEncrypt/Decrypt (T10 blob
  contract as in 58), ONE blindIndex (normalize then HMAC-SHA256 hex), createTokenVault, redact
  (nested, non-mutating); challenge rewrapAll (KEK rotation without re-encrypting data). piiAudit →
  lab or dropped. CUT residencyViolations (58 residencyAudit). Cite 58 M6 for crypto-shredding.
- M4 abuse-edge: L1 = riskScore, frictionFor (CUT enumerationSafe — 38 owns it, cite). L2 ssrf =
  isPrivateIp RESTRICTED per T8 (IPv4 dotted quads + listed IPv6 literals `::1`, `fc00::/7`,
  `fe80::/10`, `::ffff:a.b.c.d`; prompt says real code uses net.BlockList), allowedTarget; challenge
  followRedirects (re-resolve + re-check each hop). Cite 54's url-preview steps item.
- M5 governance = plan-a as designed (grantActive, impersonationAllowed; challenge accessReview;
  pciScope, evidenceGaps; challenge scopeAfterChange).
OWNS: threat modeling, ABAC/ReBAC + authz placement/revocation, rotation scheduling + envelope
encryption/tokenization/redaction, abuse scoring, SSRF, operator access/compliance scope.
DO-NOT-DEFINE: crypto-shredding (58), enumeration-safe responses (38), keyring verify (20),
rbac/expandRoles (31/20), residency audit (58).

### 60 `architecture-evolution` — "Architecture Review & Legacy Evolution" (~180)

Merged per review R8. Five topic modules + lab:
- M1 reviewing: L1 = findSpofs (plan-b redundancy-groups version: remove each node/group, BFS
  reachability), unboundedLint, traceRequirements, riskRegister. CUT checklistFindings (61's designLint
  is the rule-table linter). L2 review-feedback = written-heavy per plan-a (triageFindings; challenge
  reviewSummary; pr-review written on a provided 1-page design doc).
- M2 smells: L1 diagnosis-from-evidence = coDeployPairs + sharedTableWriters (MOVED here from 56),
  syncDepth, chattiness; challenge distributedMonolithReport (composes them). CUT lockstepGroups/
  godTables/maxCallDepth/chattyEndpoints (same mechanisms). L2 = crossOwnerJoins, serviceSccs (Tarjan,
  canonical output), fanIn; challenge decouplingPlan. Keep plan-b's note: 56 analyzes compile-time
  imports, this analyzes runtime evidence.
- M3 strangler: L1 routing = strangleRoute/routeFor (longest-prefix + method), aclTranslate,
  migrationCoverage; challenge createStranglerRouter (sticky buckets via given hash; GET-only legacy
  fallback on 5xx; records fallbacks). L2 extraction+parallel-run = syncBack, extractionPlan (CUT
  extractionScore — 56 extractionCandidates), diffResults, THE single `cutoverReady` (N consecutive
  days under threshold + min volume); challenge createParallelRunner with T4 contract: inject
  `timeout(promise)` or model timeouts as rejections with name 'TimeoutError'; no real timers >0ms;
  always returns legacy result; candidate errors never leak.
- M4 live-data: L1 cross-store-move = dualWriteDivergence, `reverseSync` (reverse replication for the
  rollback window); challenge rollbackWindow. Prompts GIVE 57's CDC functions as helpers — CUT
  applyCdc/snapshotPlusLog/chunkChecksums (57 owns applyToIndex/snapshotThenCatchUp/bucketChecksums —
  cite). L2 resharding = splitRange (contiguous ranges or throw), reshardDays; challenge
  reshardPlanValid (dual-write → backfill → verify → read-switch → stop-old, rollback before
  read-switch). Avoid 29's consistent-hashing drills.
- M5 legacy-strategy: L1 debt = wsjf (ties by id), paybackMonths, incidentCost; challenge debtPortfolio
  (mandatory risk items first, then greedy by WSJF, deferred-with-reasons). CUT prioritize/roadmapFit
  (dupes). recurringFactors/actionItemGaps → lab. L2 = validateMigrationPlan, topoOrder (given-helper
  candidate per O3), criticalChain, brownoutSchedule, sunsetReadiness, longTail; challenge
  replanAfterSlip. Cite 24 for API versioning (this course = whole-system retirement).
OWNS: design review/SPOFs/risk registers, runtime smell diagnosis, strangler + parallel run + cutover,
cross-store move + resharding, debt triage + migration plans + sunsetting.
DO-NOT-DEFINE: CDC mechanics (57), extractionCandidates (56), checklist linter (61 designLint),
incident triage (61), 10x/100x scaling plans (61).

### 61 `design-follow-ups` — "The Follow-Up Gauntlet" (~175)

Plan-a course 57 with review R9. Five topic modules + lab:
- M1 scale: L1 growth-stages = nextMove, replicaEligible, poolsNeeded, leverEffect, deltaFor; challenge
  scalingPlan (per-month: find >70% util components, apply cheapest applicable lever; dated plan +
  total cost). CUT runway (58 owns runway/startBy — cite) and whenToStartSharding (= runwayMonths +
  startBy; cite 58). `designLint` goes here IF the lesson stays ≤15 items, else to 62's lab. L2 whale =
  whales, rebalance (T9: ≤6 tenants/≤3 shards OR specified greedy, stated tie-breaks), movePlan,
  freezeWindowMs; challenge liveMove (two real sqlite DBs, interleaved writes from a steps script,
  freeze rejects writes, destination equals source after flip). CUT placeTenants (58) and
  noisyNeighbors (31/32).
- M2 failure: L1 = fmeaRank, timeoutInversions; challenge failureTable. L2 recovery = drainTime
  (returns null when it never drains), reconnectSchedule (mulberry32 jitter), warmupRamp (d3 challenge).
  CUT singleFlight (25/42/04 — cite).
- M3 correctness: L1 = checkInvariants; challenge repairPlan (auto-fix vs human review vs alert).
  CUT reconcile (30/40 — cite). L2 exactly-once = written/steps-heavy "answer under pressure": the
  chooseKeyScope challenge + at most ONE drill composing 57's functions (given in the prompt).
  CUT duplicateEntryPoints/effectCount (57 chainSemantics/dedupeHorizonOk — cite).
- M4 change: L1 rollout-plan = orderCohorts, maxExposure; challenge irreversibleLast. Cite 45 for
  canary mechanics. L2 testing-a-design = loadProfile, chaosResult (+ written/steps). CUT contractCheck
  (19/56 — cite).
- M5 operability: L1 = journeySli, weekOverWeekDrop; challenge alertPlan (page vs ticket). Cite 29 for
  percentiles/burn-rate. L2 three-am = firstDeviation (baseline + k·σ, σ given), diskFullEta
  (least-squares slope → hours or null), mitigationFor; challenge triage (ordered actions with cited
  evidence). CUT selfTime (46 slowestSpans), suspectChange (45 find-bad-deploy), triageOrder (= triage).
OWNS: the six follow-up answer structures, FMEA/timeout inversion, recovery math, invariants/repair,
rollout-plan shape, design-testing shapes, SLI selection, multi-signal triage, whale handling +
liveMove, designLint/deltaFor.
DO-NOT-DEFINE: runway math (58), placeTenants (58), reconcile (30/40), singleFlight (25/42),
chain-semantics drills (57), selfTime (46), find-bad-deploy (45), contract checks (19/56).

### 62 `design-mock-loops` — "Full Mock Loops: SaaS Platform Cases" (~186)

Plan-a course 61 (6 cases + lab = 7 modules; case prompts, hidden requirements, numbers, gauntlets all
in plan-a §6A) with plan-b's drill specs preferred where more concrete, and review R10 cuts:
- Case module structure per plan-a: Lesson A "The 45-minute answer" (the ONLY full-answer ask per
  case), Lesson B "Deep dive and follow-up gauntlet" (never re-asks the 45-minute answer).
- M1 billing: periodKey, invoiceRun, dunningNext, entitlementsAt; challenges buildInvoice +
  renewalSpread (one is the d3; the other d2). CUT prorate (16 test-proration — cite). Soften "none of
  these prompts appear earlier": cite 16 project-billing-portal.
- M2 metering: ONE aggregator = plan-b aggregateUsage (dedupe + late-event adjustments built in);
  rateUsage (graduated vs volume), quotaDecision; challenge localCounterDrift.
- M3 flag-service: ONE applyDelta (version gaps → needFull), prereqOrder (topo + cycles — given-helper
  candidate), createConfigClient (conditional fetch, LKG on error, in-flight coalescing; cite 58
  lkgConfig), propagationTime; challenge simulateRollout (kill-switch propagation + stragglers).
  CUT staleFlags (45 — cite). Never re-drill bucketing (45).
- M4 bulk-io: resumeFrom, planChunks; challenge resumableImport (real sqlite: upsert by external_id +
  checkpoint row in same transaction; crash-resume identical state/counts; merges plan-a importChunk).
  CUT validateRows/importReport (48 csv-io — cite) and fairSchedule (31 fair-order/40 round-robin —
  cite). Exports = written/steps citing 32 run-export-job.
- M5 audit-platform: completenessGaps, merkleRoot, inclusionProof, partitionsForQuery; challenge
  createAuditStore (real sqlite, per-month tables, tenant-scoped query, dropExpired). CUT retentionSweep
  (58 M6 — cite). Never re-drill hash chains (48/20 — cite; Merkle BATCH digests are the new mechanism).
- M6 approvals: route, advance (all-of/any-of, stale-version reject), resolveDelegate (cycle guard),
  approvalReducer; challenge runApprovals or replayInstance. CUT dueEscalations (57 M6 fireDue — cite).
- M7 practice-lab (~36). designLint lands here if 61 M1-L1 is full.
OWNS: the six case designs and their mechanism sims as listed.
DO-NOT-DEFINE: prorate (16), flag bucketing/staleFlags (45), hash chains (48/20), CSV validation (48),
fair scheduling (31/40), durable-timer mechanics (57), retention sweeps (58).

## Builder workflow & report

1. Read: CONTENT_GUIDE.md fully; `content/src/_lib.mjs`; course 54's spec + `_sdi.mjs` +
   `tradeoffs.mjs` + `practice-lab.mjs`; THIS file (your section + everything above it); your source
   sections in plan-a.md / plan-b.md; plan-review.md sections named in your brief (R-section + any
   T-risks naming your drills). Skim the slug lists of courses you must cite (content/build/<id>.json).
2. Write the spec + module files; loop `node tools/generate.mjs --course <id>` and
   `node tools/validate.mjs --course <id> --concurrency 2` until both exit 0 (re-run once on a
   SyntaxError from a sibling's in-flight build write).
3. Self-check before reporting: exercise count in range; every d3 has a d2 alternate pointing AT it;
   written items are d2 except the senior one per lesson; no DO-NOT-DEFINE export; citations present;
   explanations ≥150 words with worked example + common mistakes; no `${}` in code blocks; no
   position-dependent options; honesty labels present.
4. Report: course id, final exercise count by type, module/lesson list, both exit codes, deviations
   from this brief (with one-line justification each), and anything you deliberately left thin.
