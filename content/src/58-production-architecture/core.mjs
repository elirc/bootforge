import { writtenEx } from '../_lib.mjs';
import { t, has, withSchema, USABLE } from './_pa.mjs';
import { EST, REVIEW, DEBUG_AUTOSCALE, DIAG, BUCKET_CHECKSUMS, QUIZ } from './added.mjs';
import { UPGRADES } from './senior.mjs';

// Wave 15 core shape for Production and evolution (c17b). Each core lesson's core set: the lesson's quiz (retrieval),
// one code item, one design item (an estimate, a diff review, a diagram, a debugging session or the lesson's written
// mock answer) and an explain-back that states one key idea and its "why"; the derived prediction item (spot or
// output) fills the fifth slot. applyCore(course) adds the new items, marks the core picks, opens two lessons with
// retrievals of earlier courses' ideas, adds the senior "upgrade this answer" items and the mutation-test cases.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) => {
  if (solution.length < 200 || solution.length > 350) throw new Error(`production-architecture ${slug}: model answer is ${solution.length} characters (200-350)`);
  if (rubric.length < 2 || rubric.length > 3) throw new Error(`production-architecture ${slug}: 2-3 rubric bullets`);
  return writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });
};
const r = (id, label) => ({ id, label });

export const EXPLAIN_BACKS = {
  'deploy-safety/mixed-versions': explain({
    slug: 'explain-mixed-versions', title: 'Explain: the mixed-version window',
    prompt: 'In 2–3 sentences, explain why every change must work in both directions during a deploy, and what stretches the mixed-version window beyond the rollout itself.',
    solution: 'During a rolling deploy old and new code share rows, queues and caches, so new code must read old data and old code must read new data. Rollbacks, queued messages, long cache TTLs and old mobile apps keep old formats alive for days, so the window is far longer than the rollout.',
    rubric: [r('both-directions', 'Says new code must read old data and old code must read new data while both run.'),
      r('window', 'Names what stretches the window: a rollback, queues or caches holding old formats, old mobile clients.'),
      r('why-incidents', 'Says most deploy incidents are compatibility breaks, so checking one direction is not enough.')],
    hints: ['What happens on rollback?'], explanation: 'Name both directions and the stored data out loud whenever you propose a change; it is the first thing a deploy-safety follow-up probes.', skills: ['deployment'],
  }),
  'deploy-safety/cross-component': explain({
    slug: 'explain-expand-contract-stack', title: 'Explain: expand and contract across the stack',
    prompt: 'In 2–3 sentences, explain how expand, migrate, contract orders one change across the database, services and clients, and why it takes several deploys.',
    solution: 'Expand first: an additive column or a tolerant reader that nothing depends on yet. Then move writers and readers one release at a time, and contract only after every component and stored message uses the new shape. Each step rolls back alone; a one-deploy rename breaks whoever still uses the old name.',
    rubric: [r('order', 'Orders the steps: additive expand, then writers and readers, contract last.'),
      r('separate-deploys', 'Says each step is its own deploy that can roll back alone.'),
      r('why-rename', 'Says a single-deploy rename or drop breaks components still on the old shape.')],
    hints: ['Which component can you not upgrade on your schedule?'], explanation: 'The order is the answer: say it per component, and say which step is the point where old clients must be gone.', skills: ['deployment', 'migrations'],
  }),
  'backups-dr/rpo-rto': explain({
    slug: 'explain-rpo-rto', title: 'Explain: RPO, RTO and restore drills',
    prompt: 'In 2–3 sentences, explain what RPO and RTO each bound, what sets each one in a backup plan, and why a backup nobody has restored does not count.',
    solution: 'RPO bounds how much data you can lose and is set by how often changes leave the primary (WAL shipping or snapshots). RTO bounds downtime: detection plus restore plus cut-over. Only a timed restore drill proves either number; an untested backup may be incomplete or far too slow.',
    rubric: [r('definitions', 'Defines RPO as data loss and RTO as downtime.'),
      r('drivers', 'Names what drives each: the shipping interval for RPO; detection, restore and cut-over time for RTO.'),
      r('why-drill', 'Says only a restore drill proves the numbers, because untested backups fail or are slow.')],
    hints: ['Which number does WAL shipping change?'], explanation: 'Interviewers want the two numbers and the mechanism behind each, then the drill that proves them.', skills: ['disaster-recovery'],
  }),
  'backups-dr/dr-tiers': explain({
    slug: 'explain-dr-tier', title: 'Explain: choosing a DR tier',
    prompt: 'In 2–3 sentences, explain how you pick a disaster-recovery tier, and why the cheapest tier that meets the objectives is the right answer.',
    solution: 'List the tiers (backup and restore, pilot light, warm standby, active-active) with their RTO, RPO and monthly cost, drop any that miss the objectives or are dominated, and take the cheapest that is left. A faster tier than the business pays for wastes money that real risks need.',
    rubric: [r('method', 'Filters tiers by the RTO and RPO objectives, then picks by cost.'),
      r('dominated', 'Drops options that are worse on every axis than another (dominated).'),
      r('why-cost', 'Says over-engineering DR wastes money and under-engineering fails the objective.')],
    hints: ['What does the business pay for?'], explanation: 'DR is a cost decision with a floor set by the objectives.', skills: ['disaster-recovery'],
  }),
  'capacity-autoscaling/headroom': explain({
    slug: 'explain-az-headroom', title: 'Explain: headroom for a zone loss',
    prompt: 'In 2–3 sentences, explain how you size a fleet so that losing one availability zone at peak is not an outage, and give the ceiling per zone with three zones.',
    solution: 'The zones left after one fails must carry the whole peak, so with three zones each runs at most two thirds of its capacity: 12,000 requests per second needs 6,000 of capacity in each zone. Do not count on autoscaling, because new capacity is slowest when a whole zone fails.',
    rubric: [r('n-minus-one', 'Says the surviving zones must carry the full peak.'),
      r('arithmetic', 'Gives the arithmetic: at most 66% per zone with three zones (peak / (n - 1) per zone).'),
      r('why-autoscale', 'Says autoscaling cannot be the plan because capacity is scarce and slow during a zone failure.')],
    hints: ['How many zones are left after one fails?'], explanation: 'N-1 sizing turns a zone outage into a non-event; the number is what makes the answer senior.', skills: ['capacity-planning'],
  }),
  'capacity-autoscaling/autoscaling': explain({
    slug: 'explain-autoscaling', title: 'Explain: autoscaling without flapping',
    prompt: 'In 2–3 sentences, explain what a good autoscaling signal and policy look like, and why autoscaling cannot fix a saturated database.',
    solution: 'Scale on a signal that leads the load, CPU for compute-bound servers or queue depth per worker, with a minimum size and a scale-in cooldown so the fleet does not flap. More app instances add no database capacity: they add connections and queries, so a saturated database gets worse.',
    rubric: [r('signal', 'Names a leading signal that fits the workload (CPU, concurrency, queue depth per worker).'),
      r('policy', 'Adds a minimum size and a cooldown or slower scale-in against flapping.'),
      r('why-database', 'Says scaling the app tier does not help, and can hurt, a saturated database.')],
    hints: ['What does each new instance open to the database?'], explanation: 'Autoscaling scales one tier; find the bottleneck before adding instances.', skills: ['autoscaling'],
  }),
  'fault-isolation/cells': explain({
    slug: 'explain-cells', title: 'Explain: cells and shuffle sharding',
    prompt: 'In 2–3 sentences, explain how cells and shuffle sharding limit blast radius, and what the routing layer must not do.',
    solution: 'A cell is a full copy of the stack for a subset of tenants, so a bad deploy or a poison tenant takes down one cell, not everyone. Shuffle sharding gives each tenant its own set of nodes, so two tenants rarely share all of them. The router only reads a cached tenant-to-cell map.',
    rubric: [r('cells', 'Says a cell is a full stack for a subset of tenants, so failures stay in one cell.'),
      r('shuffle', 'Says shuffle sharding makes it rare for two tenants to share all their nodes.'),
      r('why-router', 'Says the routing layer stays thin (a cached lookup, no calls into cells), or it becomes the shared failure.')],
    hints: ['What do all tenants still share?'], explanation: 'Blast radius is a design choice: cells cap it per stack, shuffle sharding per pool.', skills: ['fault-isolation'],
  }),
  'fault-isolation/static-stability': explain({
    slug: 'explain-static-stability', title: 'Explain: static stability',
    prompt: 'In 2–3 sentences, explain static stability and what the data plane does when the control plane is down.',
    solution: 'A statically stable data plane keeps serving with what it already has, its last-known-good config and the capacity already running, when the control plane for config, flags or scaling fails. It reports staleness instead of stopping, so capacity for a zone loss must already be provisioned.',
    rubric: [r('last-known-good', 'Says the data plane keeps serving with its last-known-good config and existing capacity.'),
      r('no-hard-dependency', 'Says requests never hard-depend on the control plane; staleness is reported, not fatal.'),
      r('why-pre-provision', 'Says nothing can change during the outage, so needed capacity must already exist.')],
    hints: ['What can and cannot happen while the control plane is down?'], explanation: 'Config, flag and auth systems fail; static stability keeps their failure from becoming yours.', skills: ['fault-isolation'],
  }),
  'multi-region-residency/regional-design': explain({
    slug: 'explain-home-region', title: 'Explain: multi-region with home regions',
    prompt: 'In 2–3 sentences, explain why a CRUD SaaS goes multi-region only for a named reason, and how a home region keeps writes simple.',
    solution: 'Multi-region costs consistency, money and complexity, so name the reason: latency for distant users, residency, or a DR objective one region cannot meet. Give each tenant a home region that takes all its writes, route requests there at the edge, and serve reads that tolerate lag locally.',
    rubric: [r('reason', 'Names a concrete reason: latency, residency or a DR objective.'),
      r('home-region', 'Gives each tenant a home region for writes, routed at the edge.'),
      r('why-writes', 'Says cross-region writes and id collisions are the hard part, which a single write home avoids.')],
    hints: ['Where do a tenant\'s writes go?'], explanation: 'One writer per tenant keeps multi-region a routing problem instead of a consistency problem.', skills: ['multi-region'],
  }),
  'multi-region-residency/data-residency': explain({
    slug: 'explain-every-copy', title: 'Explain: residency means every copy',
    prompt: 'In 2–3 sentences, explain why data residency is about every copy of the data, and name four copies teams forget.',
    solution: 'A residency promise covers every place the data lands, not just the primary. Teams forget backups, logs and error reports, caches and search indexes, analytics exports and vendors such as the support tool. Audits fail on those copies, so the design keeps an inventory of each copy with its region.',
    rubric: [r('every-copy', 'Says residency covers every copy, not only the primary database.'),
      r('examples', 'Names at least four forgotten copies (backups, logs or error reports, caches or search, analytics, vendors).'),
      r('why-inventory', 'Says audits fail on forgotten copies, so the design keeps a data inventory with regions.')],
    hints: ['Follow a support ticket through every system.'], explanation: 'Residency is an inventory problem first and a region problem second.', skills: ['data-residency'],
  }),
  'data-lifecycle/retention-archival': explain({
    slug: 'explain-retention', title: 'Explain: retention by data class',
    prompt: 'In 2–3 sentences, explain how you enforce retention per data class, and why dropping partitions beats a nightly DELETE.',
    solution: 'Each data class gets a rule (move to cold storage or delete after N days) and a scheduled job that enforces it, skipping anything under legal hold. Dropping a whole expired partition is instant and leaves no bloat, while a nightly DELETE scans and locks millions of rows on the primary.',
    rubric: [r('per-class', 'Sets retention per data class, enforced by a scheduled job rather than intentions.'),
      r('legal-hold', 'Respects legal holds.'),
      r('why-partitions', 'Says partition drops are cheap while big DELETEs scan, lock and bloat.')],
    hints: ['What does a DELETE of 50 million rows do to the primary?'], explanation: 'Retention is a policy plus a job; storage cost and compliance both depend on the job running.', skills: ['data-lifecycle'],
  }),
  'data-lifecycle/erasure': explain({
    slug: 'explain-erasure', title: 'Explain: erasure and crypto-shredding',
    prompt: 'In 2–3 sentences, explain why soft delete is not erasure, and how crypto-shredding handles backups and append-only logs.',
    solution: 'Soft delete only hides a row; the personal data stays in it and in every copy. Erasure removes or anonymizes it in each system within the deadline, tracked in a ledger. For copies you cannot edit, such as backups or an event log, encrypt each user\'s data with their own key and delete the key.',
    rubric: [r('soft-vs-erase', 'Says soft delete hides data while erasure removes it everywhere within the deadline.'),
      r('shred', 'Explains crypto-shredding: a per-user key, deleted, makes immutable copies unreadable.'),
      r('why-deadline', 'Says legal deadlines and immutable copies (backups, audit logs) are why this needs a plan.')],
    hints: ['Which copies can you not edit?'], explanation: 'Erasure versus an immutable log is a classic follow-up; crypto-shredding is the standard answer.', skills: ['data-lifecycle', 'privacy-engineering'],
  }),
  'smells/distributed-monolith': explain({
    slug: 'explain-distributed-monolith', title: 'Explain: evidence of a distributed monolith',
    prompt: 'In 2–3 sentences, explain what evidence shows that services form a distributed monolith, and why you diagnose it from data.',
    solution: 'Services that deploy in lockstep, call each other synchronously in deep chains and share tables behave like one deployable split over the network. Measure it with co-deploy ratios, call depth per request and writers per table: numbers settle the argument and show whether a fix worked.',
    rubric: [r('evidence', 'Names the evidence: lockstep deploys, deep or chatty synchronous calls, shared tables.'),
      r('measure', 'Measures it (co-deploy ratio, call depth, writers per table).'),
      r('why-data', 'Says evidence beats opinion in reviews and shows whether a fix helped.')],
    hints: ['What would you count?'], explanation: 'Architecture arguments end faster with three numbers than with any diagram.', skills: ['architecture-smells'],
  }),
  'smells/data-smells': explain({
    slug: 'explain-one-owner', title: 'Explain: one owner per table',
    prompt: 'In 2–3 sentences, explain why each table needs exactly one owning service, and what services that need the data do instead.',
    solution: 'A table written by two services couples them through its schema: neither can migrate it alone, and neither owns the rules for its rows. One service owns and writes it; the others call its API, or keep their own copy fed by its change events and accept a little lag.',
    rubric: [r('coupling', 'Says a shared table couples services through the schema and the rules for its rows.'),
      r('alternatives', 'Gives the alternatives: the owner\'s API, or a copy fed by change events.'),
      r('why-deploys', 'Says shared tables block independent deploys and migrations.')],
    hints: ['Who can change the table\'s schema?'], explanation: 'Data ownership is the boundary that matters; services that share tables are not separate.', skills: ['architecture-smells'],
  }),
  'strangler/strangler-routing': explain({
    slug: 'explain-strangler-seam', title: 'Explain: the strangler fig and its seam',
    prompt: 'In 2–3 sentences, explain the strangler fig pattern and the job of the routing seam.',
    solution: 'Put a routing facade in front of the monolith, then move one capability at a time behind it: the facade sends that path to the new service and everything else to the old one. Ramp by stable user buckets, start with reads and keep a fallback to legacy, so each step is small and reversible.',
    rubric: [r('facade', 'Describes a routing facade that sends each path to the old or new side.'),
      r('incremental', 'Moves one capability at a time with a ramp and a fallback.'),
      r('why-rewrites', 'Says big-bang rewrites fail while incremental extraction ships.')],
    hints: ['Why not rewrite it all and switch on one day?'], explanation: 'The seam turns a rewrite into a series of small, reversible routing changes.', skills: ['migrations'],
  }),
  'strangler/parallel-run': explain({
    slug: 'explain-parallel-run', title: 'Explain: parallel runs before cutover',
    prompt: 'In 2–3 sentences, explain what a parallel run proves and what must be true before cutover.',
    solution: 'Send real requests to both systems, serve the legacy result, and compare the candidate\'s result field by field with rules for ids, timestamps and rounding. Cut over only after several days under the mismatch threshold with enough traffic each day: it is the only real evidence of equivalence.',
    rubric: [r('legacy-serves', 'Says legacy serves users while the candidate\'s result is only compared.'),
      r('gates', 'States gates: several days under a mismatch rate, with a minimum volume per day.'),
      r('why-evidence', 'Says it is the only real evidence that the rewrite behaves the same.')],
    hints: ['Does a quiet holiday count?'], explanation: 'Gates make the cutover decision mechanical; rules make the mismatch rate meaningful.', skills: ['migrations'],
  }),
  'live-data/cross-store-move': explain({
    slug: 'explain-live-move', title: 'Explain: moving live data',
    prompt: 'In 2–3 sentences, explain the phases of moving live data to a new store, and what keeps a rollback possible.',
    solution: 'Copy a snapshot, stream changes until the copy catches up, verify per-bucket counts and checksums, then cut reads and writes over. Start reverse replication at cutover so the old store stays current and rollback stays possible until the window closes. Silent loss shows up months later.',
    rubric: [r('phases', 'Orders the phases: snapshot, catch-up, verify, cutover.'),
      r('rollback', 'Keeps rollback possible with reverse replication and a stated window.'),
      r('why-risk', 'Says data moves are the riskiest migrations because loss is silent and found late.')],
    hints: ['What happens to writes after cutover if you need to go back?'], explanation: 'Verification and reverse sync are what make a data move reversible.', skills: ['migrations'],
  }),
  'live-data/resharding': explain({
    slug: 'explain-reshard', title: 'Explain: resharding by range',
    prompt: 'In 2–3 sentences, explain how you split a key range onto a new shard while traffic continues, and where the point of no return is.',
    solution: 'Dual-write the range to the old and new shards, backfill the existing rows, verify, then switch reads by changing the routing table in one step. Up to the read switch, rollback is a routing change; stopping writes to the old shard after a bake period is the point of no return.',
    rubric: [r('phases', 'Orders dual-write, backfill, verify, read switch, stop-old.'),
      r('switch', 'Switches reads atomically in the routing table.'),
      r('why-no-return', 'Names stop-old as the point of no return, after a bake period.')],
    hints: ['Which step cannot be undone by routing?'], explanation: 'Growth forces resharding eventually; the phases keep it reversible until the last one.', skills: ['partitioning'],
  }),
  'legacy-strategy/debt-triage': explain({
    slug: 'explain-cost-of-delay', title: 'Explain: getting debt work funded',
    prompt: 'In 2–3 sentences, explain how you prioritize architecture work so that it gets funded.',
    solution: 'State the cost of not fixing it in business terms (incident hours, refunds, slower delivery) and the size of the fix, then rank items by cost of delay divided by size, as WSJF does. A small first step with a measurable checkpoint gets funded; an argument that the code is old does not.',
    rubric: [r('cost-of-delay', 'Expresses the cost of delay in business terms.'),
      r('rank', 'Ranks by cost of delay over size (WSJF).'),
      r('why-funding', 'Says framing it this way, with a small first step, is what gets it funded.')],
    hints: ['What does the product manager compare it with?'], explanation: 'Debt competes with features; it wins only in the same currency.', skills: ['tech-debt'],
  }),
  'legacy-strategy/migration-sunset': explain({
    slug: 'explain-sunset', title: 'Explain: a migration that ends',
    prompt: 'In 2–3 sentences, explain what a migration plan needs so that the old system actually gets turned off.',
    solution: 'Usage metrics per caller, owners, milestones and a sunset date. Migrate the big callers with their teams, chase the long tail one by one, and run announced brownouts that grow each week so forgotten callers fail while there is still time. Without a date and metrics, migrations run forever.',
    rubric: [r('elements', 'Names usage metrics, owners, milestones and a sunset date.'),
      r('tail', 'Handles the long tail and uses growing, announced brownouts.'),
      r('why-forever', 'Says migrations without a sunset date run forever.')],
    hints: ['How do you find the callers nobody remembers?'], explanation: 'The sunset date and the brownouts are what turn a migration into a finished one.', skills: ['migrations'],
  }),
};

// New items, inserted before the lesson's first written item.
const ADDED = {
  'deploy-safety/mixed-versions': [REVIEW.cartFormat],
  'backups-dr/rpo-rto': [EST.restoreRto, QUIZ.backupControls],
  'capacity-autoscaling/headroom': [EST.azHeadroom],
  'capacity-autoscaling/autoscaling': [DEBUG_AUTOSCALE],
  'fault-isolation/cells': [EST.shuffleOverlap],
  'multi-region-residency/data-residency': [DIAG.euResidency],
  'data-lifecycle/retention-archival': [EST.tierSavings],
  'data-lifecycle/erasure': [REVIEW.erasureJob],
  'smells/data-smells': [DIAG.sharedOrders],
  'strangler/parallel-run': [REVIEW.parallelRunner],
  'live-data/cross-store-move': [BUCKET_CHECKSUMS],
  'live-data/resharding': [EST.reshardCopy],
  'legacy-strategy/debt-triage': [EST.costOfDelay],
};

// Retrievals of ideas owned by earlier courses: the lesson opens with them, after a recap of two sentences.
const OPENERS = {
  'deploy-safety/cross-component': {
    items: [QUIZ.appliedMigration, QUIZ.renameFirst],
    recap: '**What you already know.** Migrations are versioned files that run once, in order, and a fix is a new migration ([Full-Stack CRUD: migrations](/lesson/fullstack-crud/data-layer/migrations-thinking)); one table changes shape through expand, backfill, switch and contract ([System Design for CRUD Apps: expand/contract](/lesson/system-design-crud/schema-evolution/expand-contract)). This lesson applies that order to services and clients that deploy separately.\n\n',
  },
  'capacity-autoscaling/headroom': {
    items: [QUIZ.peakHeadroom],
    recap: '**What you already know.** Size for the peak, with growth and headroom, and remember that headroom divides ([System Design Fundamentals: requirements](/lesson/system-design-fundamentals/requirements-estimation/requirements)). This lesson asks how much of that headroom one lost availability zone needs.\n\n',
  },
  'fault-isolation/cells': {
    items: [QUIZ.bulkhead],
    recap: '**What you already know.** A bulkhead gives one dependency its own capped pool so its slowness cannot starve everything else ([System Design Fundamentals: failure handling](/lesson/system-design-fundamentals/reliability/failure-handling)). Cells apply the same cap to a whole stack, per group of tenants.\n\n',
  },
};

// Core picks: one code item, plus the lesson's written mock answer where that is the design item.
const CORE = {
  'deploy-safety/mixed-versions': ['compat-matrix'],
  'deploy-safety/cross-component': ['derive-edges', 'written-cross-stack'],
  'backups-dr/rpo-rto': ['restore-chain'],
  'backups-dr/dr-tiers': ['pick-dr-tier', 'written-dr-proposal'],
  'capacity-autoscaling/headroom': ['instances-for-az-loss'],
  'capacity-autoscaling/autoscaling': ['queue-desired'],
  'fault-isolation/cells': ['shuffle-shard'],
  'fault-isolation/static-stability': ['lkg-config', 'written-config-outage'],
  'multi-region-residency/regional-design': ['route-tenant', 'written-eu-us'],
  'multi-region-residency/data-residency': ['derived-copies'],
  'data-lifecycle/retention-archival': ['archive-batch'],
  'data-lifecycle/erasure': ['erasure-plan'],
  'smells/distributed-monolith': ['co-deploy-pairs', 'written-lockstep-services'],
  'smells/data-smells': ['cross-owner-joins'],
  'strangler/strangler-routing': ['route-for', 'written-strangle-plan'],
  'strangler/parallel-run': ['cutover-ready'],
  'live-data/cross-store-move': ['reverse-sync', 'written-zero-downtime-move'],
  'live-data/resharding': ['split-range'],
  'legacy-strategy/debt-triage': ['wsjf'],
  'legacy-strategy/migration-sunset': ['sunset-readiness', 'written-migration-rfc'],
};

// Extra test cases for weak tests found by tools/mutate.mjs (key: module/lesson/slug).
const EVENTS = 'CREATE TABLE events(id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, payload TEXT); CREATE TABLE archive_events(id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, payload TEXT);';
const EXTRA_TESTS = {
  'deploy-safety/mixed-versions/must-read': [
    t('a release made exactly now is still live', `${has('mustRead')} assert.deepStrictEqual(mod.mustRead([{ version: 'v1', at: 0 }, { version: 'v2', at: 30 }], 30, 7), ['v1', 'v2']);`)],
  'backups-dr/rpo-rto/meets-objectives': [
    t('meeting an objective exactly is ok', `${has('meetsObjectives')} assert.deepStrictEqual(mod.meetsObjectives({ snapshotEveryMin: 60, walShipEveryMin: 5, detectMin: 10, restoreMin: 50, restoreTested: true }, 5, 60), { ok: true, worstRpoMin: 5, rtoMin: 60, reasons: [] });`)],
  'backups-dr/rpo-rto/pitr-restore': [
    t('a change at exactly the target time is replayed', `${has('pitrRestore')} ${withSchema('CREATE TABLE orders(id INTEGER PRIMARY KEY, status TEXT, total INTEGER);')}
      const applied = mod.pitrRestore(db, { orders: [{ id: 1, status: 'new', total: 5 }] }, [{ ts: 10, op: 'update', table: 'orders', row: { id: 1, status: 'paid' } }, { ts: 11, op: 'delete', table: 'orders', row: { id: 1 } }], 10);
      assert.equal(applied, 1);
      assert.deepStrictEqual(plain(db.prepare('SELECT * FROM orders').all()), [{ id: 1, status: 'paid', total: 5 }]); ${USABLE}`)],
  'backups-dr/dr-tiers/pick-dr-tier': [
    t('an equal-cost later option does not replace the earlier name', `${has('pickDrTier')} assert.equal(mod.pickDrTier([{ name: 'a', cost: 5, rtoMin: 1, rpoMin: 1 }, { name: 'b', cost: 5, rtoMin: 1, rpoMin: 1 }], { rtoMin: 1, rpoMin: 1 }), 'a');`)],
  'backups-dr/dr-tiers/drill-gaps': [
    t('a drill that meets the RPO exactly has no rpo gap', `${has('drillGaps')} assert.deepStrictEqual(mod.drillGaps({ rtoMin: 30, rpoMin: 5, failedSteps: [], runbookAgeDays: 10 }, { rtoMin: 60, rpoMin: 5, maxRunbookAgeDays: 180 }), []);`)],
  'backups-dr/dr-tiers/dr-plan': [
    t('cheaper with the same RTO and RPO dominates', `${has('drPlan')} assert.deepStrictEqual(mod.drPlan([{ name: 'x', cost: 10, rtoMin: 5, rpoMin: 5 }, { name: 'y', cost: 20, rtoMin: 5, rpoMin: 5 }], { rtoMin: 60, rpoMin: 60 }, 100), { choice: 'x', rejected: [{ name: 'y', reasons: ['dominated'] }] });`)],
  'capacity-autoscaling/autoscaling/queue-desired': [
    t('one queued job needs one worker', `${has('queueDesired')} assert.equal(mod.queueDesired(1, 5, 300), 1);`)],
  'capacity-autoscaling/headroom/runway-months': [
    t('over capacity with no growth is 0, not null', `${has('runwayMonths')} assert.equal(mod.runwayMonths(200, 100, 0), 0);`),
    t('exactly at capacity is not over; landing exactly on it is not over either', `${has('runwayMonths')} assert.equal(mod.runwayMonths(100, 100, 0.1), 1); assert.equal(mod.runwayMonths(25, 100, 1), 3);`),
    t('a crossing in month 120 still counts', `${has('runwayMonths')} assert.equal(mod.runwayMonths(1, 2 ** 119, 1), 120);`)],
  'capacity-autoscaling/headroom/disk-runway': [
    t('over the fill limit with no growth is 0', `${has('diskRunway')} assert.equal(mod.diskRunway(1700, 2000, 0, 0.8), 0);`),
    t('exactly at the fill limit is not over', `${has('diskRunway')} assert.equal(mod.diskRunway(1600, 2000, 50, 0.8), 1);`),
    t('a crossing in month 1200 still counts', `${has('diskRunway')} assert.equal(mod.diskRunway(1, 2400, 1, 0.5), 1200);`)],
  'capacity-autoscaling/headroom/capacity-review': [
    t('over capacity with no growth is late now; equal is not over', `${has('capacityReview')} assert.deepStrictEqual(mod.capacityReview([{ name: 'x', kind: 'k', load: 200, capacity: 100, growth: 0 }], 0.1, {}), [{ name: 'x', runway: 0, startIn: 0, status: 'now' }]);
      assert.deepStrictEqual(mod.capacityReview([{ name: 'eq', kind: 'k', load: 100, capacity: 100 }, { name: 'g', kind: 'k', load: 25, capacity: 100, growth: 1 }], 0.1, {}), [{ name: 'eq', runway: 1, startIn: 1, status: 'ok' }, { name: 'g', runway: 3, startIn: 3, status: 'ok' }]);`)],
  'fault-isolation/cells/full-overlap-probability': [
    t('a shard size of 0 has one combination', `${has('fullOverlapProbability')} assert.deepStrictEqual(mod.fullOverlapProbability(5, 0), { combos: 1, percent: 100 });`)],
  'fault-isolation/static-stability/capacity-after-az-loss': [
    t('a shortfall of 1 QPS still needs recovery', `${has('capacityAfterAzLoss')} assert.deepStrictEqual(mod.capacityAfterAzLoss({ azs: 2, perAz: 1, perInstanceQps: 100, peakQps: 101, mode: 'reactive', bootMin: 8, controlPlaneUp: true }), { survivingQps: 100, shortfallQps: 1, recoversInMin: 8 });`)],
  'fault-isolation/static-stability/lkg-config': [
    t('a fetch made exactly now counts, and an age equal to the limit is fresh', `${has('lkgConfig')} assert.deepStrictEqual(mod.lkgConfig([{ at: 10, ok: true, version: 'v1' }], 10, 5), { version: 'v1', ageMs: 0, mode: 'fresh' });
      assert.deepStrictEqual(mod.lkgConfig([{ at: 0, ok: true, version: 'v1' }], 60, 60), { version: 'v1', ageMs: 60, mode: 'fresh' });`)],
  'multi-region-residency/regional-design/route-read': [
    t('lag equal to the staleness budget is fresh enough', `${has('routeRead')} assert.deepStrictEqual(mod.routeRead({ region: 'eu-west', maxStalenessMs: 400 }, { home: 'us-east', secondary: null }, { 'us-east': { up: true, lagMs: 0 }, 'eu-west': { up: true, lagMs: 400 } }), { region: 'eu-west', reason: 'local-fresh' });`)],
  'multi-region-residency/regional-design/route-tenant': [
    t('home down comes before tenant moving', `${has('routeTenant')} assert.deepStrictEqual(mod.routeTenant({ tenants: { g: { home: 'us-west', status: 'moving' } }, regions: { 'us-west': { up: false } } }, { tenantId: 'g', kind: 'write', region: 'us-east' }), { action: 'reject', region: null, reason: 'home-down' });`)],
  'multi-region-residency/data-residency/split-record': [
    t('does not mutate the record', `${has('splitRecord')} const rec = Object.freeze({ id: 'u1', name: 'Ana', plan: 'pro' }); assert.deepStrictEqual(mod.splitRecord(rec, Object.freeze({ plan: 'global' })), { global: { id: 'u1', plan: 'pro' }, regional: { id: 'u1', name: 'Ana' } });`)],
  'multi-region-residency/regional-design/region-failover': [
    t('a pure reducer: frozen state works', `${has('regionFailover')} const s = Object.freeze({ home: 'us-east', primary: 'us-east', standby: 'us-west', standbyUp: true, lagMs: 200, lostWritesMs: 0, rejected: 'x' }); assert.deepStrictEqual(mod.regionFailover(s, { type: 'primary-down' }), { home: 'us-east', primary: 'us-west', standby: 'us-east', standbyUp: false, lagMs: null, lostWritesMs: 200 });`),
    t('failback at home is rejected as at-home even with the standby down', `${has('regionFailover')} const s = { home: 'us-east', primary: 'us-east', standby: 'us-west', standbyUp: false, lagMs: null, lostWritesMs: 0 }; assert.deepStrictEqual(mod.regionFailover(s, { type: 'failback' }), { ...s, rejected: 'at-home' });`)],
  'data-lifecycle/retention-archival/partitions-to-drop': [
    t('a hold that ends exactly where a partition starts does not hold it', `${has('partitionsToDrop')} assert.deepStrictEqual(mod.partitionsToDrop([{ name: 'p02', start: 100, end: 200 }], 200 + 86400000, 1, [{ from: 50, to: 100 }]), ['p02']);`)],
  'data-lifecycle/retention-archival/lifecycle-actions': [
    t('a second data set', `${has('lifecycleActions')} assert.deepStrictEqual(mod.lifecycleActions([{ id: 'z', dataClass: 'session', createdAt: 0, legalHold: false }, { id: 'y', dataClass: 'session', createdAt: 0, legalHold: true }], { session: { warmAfterDays: null, coldAfterDays: null, deleteAfterDays: 30 } }, 31 * 86400000), { z: 'delete', y: 'keep' });`)],
  'data-lifecycle/retention-archival/archive-batch': [
    t('the batch takes the lowest ids even when an index returns another order', `${has('archiveBatch')} ${withSchema(EVENTS)}
      db.exec('CREATE INDEX events_created ON events (created_at)');
      const ins = db.prepare('INSERT INTO events (id, created_at, payload) VALUES (?, ?, ?)');
      ins.run(1, 30, 'a'); ins.run(2, 20, 'b'); ins.run(3, 10, 'c');
      assert.equal(mod.archiveBatch(db, 100, 2), 2);
      assert.deepStrictEqual(plain(db.prepare('SELECT id FROM archive_events ORDER BY id').all()).map((r) => r.id), [1, 2]);`),
    t('a failed delete leaves nothing half-moved', `${has('archiveBatch')} ${withSchema(EVENTS)}
      db.exec("CREATE TRIGGER keep_two BEFORE DELETE ON events WHEN OLD.id = 2 BEGIN SELECT RAISE(ABORT, 'delete blocked'); END;");
      const ins = db.prepare('INSERT INTO events (id, created_at, payload) VALUES (?, ?, ?)');
      ins.run(1, 10, 'a'); ins.run(2, 20, 'b');
      assert.throws(() => mod.archiveBatch(db, 100, 10), /delete blocked/);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM archive_events').get().n, 0, 'the copy must roll back with the failed delete');
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events').get().n, 2); ${USABLE}`)],
  'data-lifecycle/retention-archival/run-archival': [
    t('lowest ids first under an index, and a row at the cutover stays', `${has('runArchival')} ${withSchema(EVENTS)}
      db.exec('CREATE INDEX events_created ON events (created_at)');
      const ins = db.prepare('INSERT INTO events (id, created_at, payload) VALUES (?, ?, ?)');
      ins.run(1, 30, 'a'); ins.run(2, 20, 'b'); ins.run(3, 10, 'c'); ins.run(4, 100, 'd');
      assert.throws(() => mod.runArchival(db, { cutoff: 100, batchSize: 2, crash: { phase: 'between', afterBatches: 1 } }), /simulated crash/);
      assert.deepStrictEqual(plain(db.prepare('SELECT id FROM archive_events ORDER BY id').all()).map((r) => r.id), [1, 2]);
      const res = mod.runArchival(db, { cutoff: 100, batchSize: 2 });
      assert.equal(res.done, true); assert.equal(res.moved, 3);
      assert.deepStrictEqual(plain(db.prepare('SELECT id FROM events ORDER BY id').all()).map((r) => r.id), [4], 'created_at equal to the cutoff is not older than it'); ${USABLE}`)],
  'data-lifecycle/erasure/backup-expiry': [
    t('a backup taken at the moment of erasure does not contain the user', `${has('backupExpiry')} assert.deepStrictEqual(mod.backupExpiry([{ id: 'b1', takenAt: 100 }], 100, 35), { containing: [], allGoneAt: null });`)],
  'smells/distributed-monolith/sync-depth': [
    t('on a tie the chain through the first edge wins', `${has('syncDepth')} assert.deepStrictEqual(mod.syncDepth({ a: [{ to: 'b', mode: 'sync' }, { to: 'c', mode: 'sync' }] }, 'a'), { depth: 1, path: ['a', 'b'] });`)],
  'strangler/strangler-routing/route-for': [
    t('a longer wildcard rule beats a shorter exact one; duplicates keep the first', `${has('routeFor')} assert.deepStrictEqual(mod.routeFor({ method: 'GET', path: '/orders/1' }, [{ method: '*', prefix: '/orders', pct: 25 }, { method: 'GET', prefix: '/', pct: 0 }]), { method: '*', prefix: '/orders', pct: 25 });
      assert.equal(mod.routeFor({ method: 'GET', path: '/orders' }, [{ method: 'GET', prefix: '/orders', pct: 100 }, { method: 'GET', prefix: '/orders', pct: 50 }]).pct, 100);
      assert.equal(mod.routeFor({ method: 'GET', path: '/orders' }, [{ method: '*', prefix: '/orders', pct: 25 }, { method: '*', prefix: '/orders', pct: 75 }]).pct, 25);`)],
  'strangler/strangler-routing/migration-coverage': [
    t('one request left on legacy is still the next target', `${has('migrationCoverage')} assert.deepStrictEqual(mod.migrationCoverage([{ method: '*', prefix: '/', pct: 100 }, { method: 'GET', prefix: '/a', pct: 0 }], [{ method: 'GET', path: '/a', count: 1 }, { method: 'GET', path: '/b', count: 10 }]), { total: 11, onNew: 10, percent: 90.9, nextTarget: 'GET /a' });`)],
  'strangler/strangler-routing/strangler-router': [
    t('a bucket equal to the percentage stays on legacy; a 500 falls back', `${has('createStranglerRouter')}
      const table = [{ method: '*', prefix: '/orders', pct: 50 }];
      const legacy = async () => ({ status: 200, body: 'old' });
      const r1 = mod.createStranglerRouter(table, { bucket: () => 50, callLegacy: legacy, callNew: async () => ({ status: 200, body: 'new' }) });
      assert.equal((await r1.handle({ method: 'GET', path: '/orders/1', userId: 'u' })).servedBy, 'legacy');
      const r2 = mod.createStranglerRouter(table, { bucket: () => 49, callLegacy: legacy, callNew: async () => ({ status: 500 }) });
      assert.equal((await r2.handle({ method: 'GET', path: '/orders/1', userId: 'u' })).servedBy, 'legacy-fallback');
      assert.deepStrictEqual(r2.fallbacks(), [{ path: '/orders/1', status: 500 }]);
      const dup = [{ method: 'GET', prefix: '/orders', pct: 100 }, { method: 'GET', prefix: '/orders', pct: 0 }];
      const r3 = mod.createStranglerRouter(dup, { bucket: () => 50, callLegacy: legacy, callNew: async () => ({ status: 200, body: 'new' }) });
      assert.equal((await r3.handle({ method: 'GET', path: '/orders', userId: 'u' })).servedBy, 'new', 'among equal rules the earlier one wins');`)],
  'strangler/parallel-run/cutover-ready': [
    t('a day exactly at both gates passes', `${has('cutoverReady')} assert.deepStrictEqual(mod.cutoverReady([{ day: 1, requests: 1000, mismatches: 1 }], { days: 1, maxMismatchRate: 0.001, minRequests: 1000 }), { ready: true, streak: 1, blockingDay: null });`)],
  'strangler/parallel-run/diff-results': [
    t('a difference equal to the tolerance is not a mismatch', `${has('diffResults')} assert.deepStrictEqual(mod.diffResults({ t: 1, same: 2 }, { t: 1.5, same: 2 }, { tolerance: 0.5 }), []);`)],
  'strangler/parallel-run/extraction-plan': [
    t('works on frozen input', `${has('extractionPlan')} const m = Object.freeze({ name: 'n', callers: Object.freeze(['b', 'a']), tables: Object.freeze(['t2', 't1']) }); const d = Object.freeze({ calls: Object.freeze(['y', 'x']), sharedTables: Object.freeze(['t2']) });
      assert.deepStrictEqual(mod.extractionPlan(m, d), ['abstract n', 'redirect a', 'redirect b', 'stub-api x', 'stub-api y', 'split t2', 'sync t1', 'sync t2', 'parallel-run n', 'flip n', 'remove-legacy n']);`)],
  'live-data/cross-store-move/rollback-window': [
    t('reverse sync started at the cutover minute counts; events at the cutover minute do not close it', `${has('rollbackWindow')}
      const res = mod.rollbackWindow([{ at: 100, type: 'reverse-sync-start' }, { at: 100, type: 'cutover' }, { at: 100, type: 'decommission' }], { minWindowMin: 0, checkAt: [] });
      assert.equal(res.reason, 'open'); assert.equal(res.closesAt, null);`)],
  'live-data/resharding/reshard-plan-valid': [
    t('a bake time of exactly one day is enough', `${has('reshardPlanValid')} const plan = ['dual-write', 'backfill', 'verify', 'read-switch'].map((name) => ({ name, rollback: 'route back' })).concat([{ name: 'stop-old', bakeDays: 1 }]);
      assert.deepStrictEqual(mod.reshardPlanValid(plan), { valid: true, errors: [] });`)],
  'legacy-strategy/debt-triage/wsjf': [
    t('works on frozen input', `${has('wsjf')} const items = Object.freeze([Object.freeze({ id: 'b', value: 1, timeCrit: 0, riskReduction: 0, size: 1 }), Object.freeze({ id: 'a', value: 4, timeCrit: 0, riskReduction: 0, size: 1 })]);
      assert.deepStrictEqual(mod.wsjf(items), [{ id: 'a', score: 4 }, { id: 'b', score: 1 }]);`)],
  'legacy-strategy/debt-triage/payback-months': [
    t('one saved hour a month still pays back', `${has('paybackMonths')} assert.equal(mod.paybackMonths({ effortDays: 1, hoursSavedPerMonth: 1 }), 8);`)],
  'legacy-strategy/debt-triage/debt-portfolio': [
    t('an item that exactly fits is planned; mandatory work equal to capacity is not over', `${has('debtPortfolio')}
      assert.deepStrictEqual(mod.debtPortfolio([{ id: 'm', mandatory: true, size: 5, value: 1, timeCrit: 0, riskReduction: 0 }, { id: 'x', size: 3, value: 5, timeCrit: 0, riskReduction: 0 }], 8), { plan: ['m', 'x'], used: 8, deferred: [], overCommitted: false });
      assert.equal(mod.debtPortfolio([{ id: 'm', mandatory: true, size: 8, value: 1, timeCrit: 0, riskReduction: 0 }], 8).overCommitted, false);`)],
  'legacy-strategy/migration-sunset/replan-after-slip': [
    t('a rescue that lands exactly on the deadline counts, and the input is not changed', `${has('replanAfterSlip')}
      function topo(phases) {
        const ids = phases.map((p) => p.id).sort();
        const indeg = new Map(ids.map((id) => [id, 0]));
        for (const p of phases) for (const d of p.after) if (indeg.has(d)) indeg.set(p.id, indeg.get(p.id) + 1);
        const ready = ids.filter((id) => indeg.get(id) === 0);
        const order = [];
        while (ready.length) {
          ready.sort();
          const id = ready.shift();
          order.push(id);
          for (const p of phases) if (p.after.includes(id)) { indeg.set(p.id, indeg.get(p.id) - 1); if (indeg.get(p.id) === 0) ready.push(p.id); }
        }
        return order.length === phases.length ? order : null;
      }
      const freeze = (p) => Object.freeze({ ...p, after: Object.freeze([...p.after]) });
      const phases = Object.freeze([
        { id: 'facade', weeks: 2, after: [], team: 'platform' },
        { id: 'web-login', weeks: 3, after: ['facade'], team: 'web' },
        { id: 'admin-login', weeks: 2, after: ['facade'], team: 'web', optional: true },
        { id: 'sso-polish', weeks: 2, after: ['facade'], team: 'platform', optional: true },
        { id: 'cutover', weeks: 1, after: ['web-login', 'admin-login', 'sso-polish'], team: 'platform' },
      ].map(freeze));
      assert.deepStrictEqual(mod.replanAfterSlip(phases, Object.freeze({ id: 'web-login', extraWeeks: 2 }), 8, topo), {
        oldEnd: 8, newEnd: 10, delayed: [{ id: 'web-login', byWeeks: 2 }, { id: 'cutover', byWeeks: 2 }], missesDeadline: true, rescue: ['admin-login'] });`)],
  'legacy-strategy/migration-sunset/sunset-readiness': [
    t('exactly the quiet period counts as quiet', `${has('sunsetReadiness')} assert.deepStrictEqual(mod.sunsetReadiness([{ id: 'a', lastCallDay: 10, migrated: false }], 40, { quietDays: 30 }), { ready: true, active: [], exempt: [], unowned: [], quiet: ['a'] });`)],
};

export function applyCore(course) {
  const used = new Set();
  const seen = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    const added = ADDED[key] ?? [];
    if (added.length) {
      const at = l.exercises.findIndex((e) => e.type === 'written');
      const i = at < 0 ? l.exercises.length : at;
      l.exercises = [...l.exercises.slice(0, i), ...added, ...l.exercises.slice(i)];
    }
    if (EXPLAIN_BACKS[key]) l.exercises = [...l.exercises, EXPLAIN_BACKS[key]];
    l.exercises = [...l.exercises, ...(UPGRADES[key] ?? [])];
    for (const slug of CORE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`production-architecture: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    const opener = OPENERS[key];
    if (opener) {
      l.exercises = [...opener.items, ...l.exercises];
      l.explanation = opener.recap + l.explanation.replace(/^\s+/, '');
    }
    const ids = new Set();
    for (const ex of l.exercises) { if (ids.has(ex.id)) throw new Error(`production-architecture: duplicate ${key}/${ex.id}`); ids.add(ex.id); }
    seen.add(key);
  }
  for (const key of [...Object.keys(ADDED), ...Object.keys(CORE), ...Object.keys(EXPLAIN_BACKS), ...Object.keys(OPENERS), ...Object.keys(UPGRADES)])
    if (!seen.has(key)) throw new Error(`production-architecture: unknown lesson ${key}`);
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`production-architecture: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  return course;
}
