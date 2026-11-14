import { lesson, module_, flashcard, stepsEx } from '../_lib.mjs';
import archivedLab from '../60-architecture-evolution/practice-lab.mjs';

// Practice Lab: the whole Production and evolution course as a recall deck and worked examples (wave 15, c17b).
// The parsons, fill-in, spot-the-bug and matching lab lessons were cut (C R3): each lesson keeps its own items.
// Cards and worked examples for the modules that came from Architecture Review & Legacy Evolution (60, archived)
// are carried from its practice lab, read-only.
const carried = (lessonId, slugs) => {
  const from = archivedLab.lessons.find((l) => l.id === lessonId);
  return slugs.map((slug) => {
    const ex = from?.exercises.find((e) => e.id === slug);
    if (!ex) throw new Error(`production-architecture practice-lab: no ${lessonId}/${slug} in course 60`);
    return structuredClone(ex);
  });
};

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course: deploy safety, backups and DR, capacity and autoscaling, fault isolation, multi-region and residency, data lifecycle, architecture smells, strangling a monolith, moving live data and retiring legacy systems. **Say the answer out loud before you flip**, with the number or the mechanism, the way you would say it to an interviewer. Production questions usually arrive as follow-ups ("and what's your RPO?"), so fast, spoken retrieval is the skill.

After you flip, rate yourself honestly:

- **Again**: you could not produce it, or you missed the mechanism. It comes back soon.
- **Got it**: you produced it with some effort.
- **Easy**: instant, with a number and a reason.

### Worked example

Card: *Why is replication not a backup?*

1. Commit first: "a replica copies every change within seconds, including a bad DELETE or migration, so it cannot take you back in time. Backups plus a WAL archive can."
2. Flip and compare. The back says the same and adds that replicas protect against hardware loss.
3. You had the mechanism and the contrast, so **Easy** is fair. If you only said "replicas can fail too", that is **Again**: it misses why.

### Common mistakes

- Flipping before committing to an answer. Recognition feels like knowing, but it is not recall.
- Answering with a buzzword ("PITR") without the mechanism behind it.
- Skipping the number. In these topics the number (RPO minutes, AZ count, blast radius) is the answer.
`, [
  flashcard({
    slug: 'card-lab-window',
    front: 'Why is "N and N+1 must be compatible" not always enough during a deploy?',
    back: 'Queues, caches, outboxes and event stores keep data written by **older** versions for their whole retention. The compatibility window is the longest retention of any store that holds serialized data, plus old mobile clients.',
    explanation: 'A 14-day queue means readers must parse every format written in the last 14 days, not just the previous release.',
  }),
  flashcard({
    slug: 'card-lab-migration-same-deploy',
    front: 'Why should a schema migration not ship in the same deploy as the code that needs it?',
    back: 'During a rolling deploy, new instances can run before the migration has finished (or old instances run after it), so some state has code and schema out of step. Ship the expand first, then the code that relies on it.',
    explanation: 'The intermediate state, while the rollout is half done, is where this breaks.',
  }),
  flashcard({
    slug: 'card-lab-replica-backup',
    front: 'Why is replication not a backup?',
    back: 'A replica copies every change within seconds, including a bad DELETE or migration, so it cannot take you back in time. Snapshots plus a WAL archive (PITR) can. Replicas protect against hardware loss.',
    explanation: 'Use both: replicas for availability, backups for recovery from mistakes and corruption.',
  }),
  flashcard({
    slug: 'card-lab-pitr',
    front: 'What does a point-in-time restore to 14:32:06 need?',
    back: 'The latest full backup before the target, any incrementals after it, and a **continuous** WAL chain up to 14:32:06. One missing segment makes every later point unreachable.',
    explanation: 'Monitor archive continuity, not just "backups succeeded".',
  }),
  flashcard({
    slug: 'card-lab-dr-tiers',
    front: 'List the four DR tiers from cheapest to most expensive, with what runs in the DR region.',
    back: 'Backup and restore (nothing runs), pilot light (data replicated, compute off), warm standby (scaled-down copy running), active-active (full capacity serving in both).',
    explanation: 'Each step up buys a smaller RTO and RPO with money and complexity.',
  }),
  flashcard({
    slug: 'card-lab-az-loss',
    front: 'How do you size a fleet to survive losing one AZ at peak?',
    back: 'Each AZ carries `peak / (AZs - 1)` at the target utilization: `perAz = ceil(peak / (AZs - 1) / (perInstance x targetUtil))`. Three AZs cost 50% headroom; two AZs cost 100%.',
    explanation: 'More, smaller failure domains are cheaper insurance.',
  }),
  flashcard({
    slug: 'card-lab-worker-signal',
    front: 'What should drive autoscaling for background workers, and why not CPU?',
    back: '**Queue depth** relative to drain rate: `workers = ceil(backlog / (rate per worker x drain seconds))`. I/O-bound workers sit at low CPU while the backlog grows, so a CPU policy never scales them out.',
    explanation: 'Scale on the resource that actually runs out.',
  }),
  flashcard({
    slug: 'card-lab-cells-shuffle',
    front: 'How do cells and shuffle sharding differ?',
    back: '**Cells** split tenants into full, separate stacks: blast radius = tenants per cell. **Shuffle sharding** gives each tenant its own k-of-n nodes inside one pool: a poison tenant only takes down tenants sharing all its nodes (probability 1 / C(n, k)).',
    explanation: 'Cells isolate everything at a high fixed cost; shuffle sharding isolates cheaply within a shared tier.',
  }),
  flashcard({
    slug: 'card-lab-uniqueness',
    front: 'Why does global uniqueness (emails, slugs) need one authority in a multi-region design?',
    back: 'Two regions checking their own tables at the same moment both see "free" and both accept, creating duplicates. One central claim (or a strongly consistent store) decides each key once.',
    explanation: 'Signup is rare, so the cross-region round trip is an acceptable price.',
  }),
  flashcard({
    slug: 'card-lab-shred',
    front: 'How does crypto-shredding erase a user from backups you cannot modify?',
    back: 'Each user\'s data is encrypted with a per-user key. Deleting the key makes every copy, in every backup and event store, unreadable at once. (Fixed IVs appear only in tests; production uses a random IV per message.)',
    explanation: 'It replaces "edit last month\'s backups" with one key deletion.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from solved production follow-ups

A worked example walks through an answer one step at a time. At each checkpoint, **predict the next step before you reveal it**, as if you were the candidate. These examples are the follow-ups that come after a design is on the board: "how do you ship it", "what's your DR", "when does it break", "what if a tenant goes wild", "us-east is down", "delete my data".

### Worked example

Prompt: "Your DR drill measured a 75-minute RTO against a 60-minute objective."

1. Predict: do you rerun the drill and hope? No: break the 75 minutes into parts.
2. The breakdown shows a one-hour DNS TTL. Lowering it ahead of time removes most of the gap.
3. The prediction step is where you rehearse reaching for the arithmetic first.

### Common mistakes

- Clicking through without predicting, which turns practice into reading.
- Checking only whether the answer matched, not whether your reasoning did.
- Skimming the final step: it usually holds the numbers and the trade-off the interviewer is waiting for.
`, [
  stepsEx({
    slug: 'worked-lab-field-removal',
    title: 'Removing a field that old apps read',
    prompt: 'Interviewer: "We want to remove `legacy_price` from the product API. 12% of traffic comes from an iOS version that reads it; the gateway\'s supported-version floor blocks versions below 41, and that iOS version is 41." Predict each step.',
    steps: [
      { text: 'Check who breaks: supported versions that read the field. Version 41 is supported and reads it, so removing the field now breaks 12% of traffic.',
        question: 'What are the options?', options: ['Wait for adoption to drop, or raise the floor to 42', 'Remove it and fix the crashes later', 'Add a second API version for old clients and keep it forever'], answer: 0 },
      { text: 'Either wait until version 41 traffic falls to near zero, or raise the floor so 41 gets an upgrade screen (a product decision: 12% of users interrupted).',
        question: 'Meanwhile, what should the server do?', options: ['Keep sending the field, and stop reading it in all new code', 'Send null in the field', 'Remove it for web clients only, silently'], answer: 0 },
      { text: 'Keep the field populated (removal is the last step), make sure no new client version reads it, and track the share of traffic from versions that do.',
        question: 'What signal tells you it is safe?', options: ['Traffic from versions reading the field is effectively zero, or below the floor', 'A week has passed', 'The web app no longer uses it'], answer: 0 },
      { text: 'When the readers are gone (or blocked by policy), remove the field. The number to say out loud is the share of traffic that would break, and who decides whether to force an upgrade.' },
    ],
    hints: ['Readers first, policy second, removal last.'],
    explanation: 'The removal is driven by the readers that would break, not by the calendar. Separating the engineering fact (who reads it) from the product decision (forcing an upgrade) is the mature part of the answer.',
    skills: ['deployment'],
  }),
  stepsEx({
    slug: 'worked-lab-drill-gap',
    title: 'A DR drill misses the RTO',
    prompt: 'Your quarterly game day measured: detection 8 min, paging 10, promotion 4, scaling 13, smoke tests 5, DNS TTL 35 (at the time of the drill). Total 75 minutes against a 60-minute RTO. Predict each step.',
    steps: [
      { text: 'Break the 75 minutes down. The largest single part is the 35-minute DNS TTL, then scaling.',
        question: 'Which fix removes the most time for the least work?', options: ['Lower the DNS TTL to about a minute, well before any incident', 'Add more smoke tests', 'Buy active-active'], answer: 0 },
      { text: 'Lowering the TTL removes about 34 minutes: 41 minutes in total, inside the objective.',
        question: 'What should change about paging?', options: ['Automate the manual steps so paging leaves the critical path', 'Page two people instead of one', 'Nothing; humans are always needed'], answer: 0 },
      { text: 'Automating promotion and scaling removes the 10-minute page from the critical path (humans still get paged to supervise).',
        question: 'How do you confirm the fixes?', options: ['Rerun the drill and measure again', 'Update the runbook and trust the new numbers', 'Wait for a real incident'], answer: 0 },
      { text: 'Rerun the drill. A drill that missed is the system working: it found a 15-minute gap before a real disaster did. Record the measured RTO in the DR plan so the number you quote is a measurement, not a hope.' },
    ],
    hints: ['Decompose, fix the biggest part, re-measure.'],
    explanation: 'RTO is a sum, so fix the biggest addend first. Re-measuring turns the fix into evidence.',
    skills: ['disaster-recovery'],
  }),
  stepsEx({
    slug: 'worked-lab-checkout-capacity',
    title: 'Capacity for a checkout service',
    prompt: 'Checkout peaks at 6,000 QPS, each instance handles 400 at a 75% target, you run in 3 AZs, and traffic grows 6% a month. The checkout database tops out at 3x today\'s write load. Predict each step.',
    steps: [
      { text: 'AZ loss first: two surviving AZs carry 6,000, so 3,000 each, at 300 usable QPS per instance.',
        question: 'How many instances per AZ?', options: ['10 per AZ, 30 in total', '5 per AZ, 15 in total', '20 per AZ, 60 in total'], answer: 0 },
      { text: '3,000 / 300 = 10 per AZ, 30 in total. The app tier autoscales on CPU or concurrency, with min 30 so the AZ-loss headroom is always there.',
        question: 'When does the database run out at 6% monthly growth?', options: ['About month 19', 'About month 34 (linear)', 'About month 6'], answer: 0 },
      { text: '1.06^m > 3 gives m = ln 3 / ln 1.06 = 18.9, so month 19. Linear growth (6% of today each month) would wrongly give month 34.',
        question: 'The database fix (moving to sharded writes) takes 12 months. When must it start?', options: ['By month 7', 'By month 19', 'Now, because month 19 is close'], answer: 0 },
      { text: 'Start by month 7. The app tier scales itself, so the plan to present is about the database: a dated start, stopgaps with short lead times (a bigger instance, batching), and a monthly re-check of the growth rate.' },
    ],
    hints: ['Headroom, then runway, then start-by.'],
    explanation: 'The two numbers that matter are different in kind: instances (a formula with AZ loss) and a date (compound runway minus lead time). Saying both, with the stateful tier as the long pole, is the full answer.',
    skills: ['capacity-estimation', 'autoscaling'],
  }),
  stepsEx({
    slug: 'worked-lab-noisy-tenant',
    title: 'One tenant takes everyone down',
    prompt: 'Interviewer: "A tenant\'s runaway integration sent 50x its normal traffic and the shared API pool fell over for all 2,000 tenants. Redesign." Predict each step.',
    steps: [
      { text: 'The immediate guard is per-tenant rate limiting at the edge (course 29/30 territory). But the structural problem is a shared pool with no blast-radius limit.',
        question: 'Which structural change bounds the blast radius cheaply inside one pool?', options: ['Shuffle sharding: each tenant gets its own 2 of 16 nodes', 'One node per tenant', 'A bigger pool'], answer: 0 },
      { text: 'With 2 of 16 nodes per tenant there are C(16, 2) = 120 shards. The runaway tenant only exhausts its two nodes; another tenant is fully down only if it has exactly the same pair.',
        question: 'Roughly what share of other tenants share both nodes?', options: ['About 1 in 120', 'About half', 'All of them'], answer: 0 },
      { text: 'About 0.8% of tenants share the exact pair; everyone else keeps at least one healthy node, so they are degraded at worst. Enterprise tenants who want guarantees move to their own cell (silo tier).',
        question: 'What must the routing layer avoid?', options: ['Doing anything beyond a cached tenant-to-shard lookup', 'Hashing', 'Caching'], answer: 0 },
      { text: 'The router stays trivially simple (a deterministic hash or a cached table) so it never becomes the shared failure. Close with numbers: blast radius under 1% for full outage, rate limits as the first line, cells for the biggest tenants.' },
    ],
    hints: ['Rate limit first, then isolate structurally.'],
    explanation: 'Rate limiting reduces the chance of overload; shuffle sharding bounds the damage when it happens anyway. Quoting C(16, 2) turns "isolation" into a number the interviewer can check.',
    skills: ['fault-isolation', 'rate-limiting'],
  }),
  stepsEx({
    slug: 'worked-lab-region-outage',
    title: 'us-east goes down',
    prompt: 'Tenants homed in us-east replicate asynchronously to us-west. At failure the replication lag is 2 seconds; DNS TTL is 60 seconds. Predict each step.',
    steps: [
      { text: 'Decide to fail over (detection plus a human decision, or automated after a threshold). Promote us-west for us-east tenants.',
        question: 'How much data is lost?', options: ['About the 2 seconds of writes that had not replicated', 'Nothing, because replication is continuous and synchronous', 'Everything since the last backup'], answer: 0 },
      { text: 'Asynchronous replication loses the lag at the moment of failure: about 2 seconds of writes. That is the RPO of this design, and it should be in the contract.',
        question: 'What delays clients reaching us-west?', options: ['The DNS TTL, up to about a minute', 'The replica size', 'Nothing'], answer: 0 },
      { text: 'Clients follow within about a minute as DNS caches expire. Writes now land in us-west; us-east tenants\' requests are served there until further notice.',
        question: 'us-east comes back an hour later. When do you fail back?', options: ['After it has caught up to zero lag, in a planned window', 'Immediately', 'Never'], answer: 0 },
      { text: 'us-east first rejoins as a follower (its unreplicated 2 seconds are reconciled or discarded, not silently merged), catches up to zero lag, then a planned switchover returns home with no loss. Say the order: promote, accept the lag as loss, wait, catch up, switch back.' },
    ],
    hints: ['Promote, count the loss, switch traffic, catch up before failback.'],
    explanation: 'The answer is a timeline with numbers: RPO equals the lag, the TTL bounds client switchover, and failback waits for catch-up. Those are the same rules the region-failover reducer in this course encodes.',
    skills: ['multi-region', 'failover'],
  }),
  stepsEx({
    slug: 'worked-lab-chat-lifecycle',
    title: 'Retention and erasure for a chat product',
    prompt: 'A team chat product keeps messages forever. Legal asks for 2-year retention (with legal holds), and users can delete their accounts. EU workspaces must stay in the EU. Predict each step.',
    steps: [
      { text: 'Partition messages by month per region. Retention becomes dropping partitions older than 24 months, unless a hold overlaps them.',
        question: 'A workspace under legal hold has messages in old partitions. What do you do?', options: ['Copy that workspace\'s messages to a hold archive, then drop the partitions', 'Keep all partitions until the hold ends', 'Delete them anyway'], answer: 0 },
      { text: 'The hold archive keeps the held messages (in the workspace\'s region) without blocking retention for everyone else.',
        question: 'A user deletes their account. What happens to their messages in shared channels?', options: ['Follow the product policy (delete or anonymize the author), and record it in the deletion ledger', 'Nothing, channels are shared', 'Delete the whole channel'], answer: 0 },
      { text: 'Messages follow a stated policy (many products anonymize the author in shared spaces), search and caches are purged, the warehouse is anonymized, vendors get deletion requests.',
        question: 'And the backups?', options: ['Shred the user\'s key so every backup copy is unreadable', 'Rewrite the backups', 'Exclude backups from the request, since they expire anyway'], answer: 0 },
      { text: 'Per-user keys make backups compliant at once. Every step is in the ledger with a deadline, and EU workspaces\' archives, backups and logs all stay in EU regions. Name the residue honestly: billing records retained for tax law, in the workspace\'s region.' },
    ],
    hints: ['Partitions for retention, ledger for erasure, keys for backups, regions for residency.'],
    explanation: 'Retention, erasure and residency interact: holds, shared content and backups are where naive designs fail. A complete answer names a mechanism for each and is explicit about what is retained and why.',
    skills: ['data-lifecycle', 'privacy-engineering'],
  }),
]);

recall.exercises.push(...carried('recall-deck', ['card-lab-codeploy', 'card-lab-scc', 'card-lab-get-fallback', 'card-lab-cutover-gate', 'card-lab-catch-up', 'card-lab-reshard-order', 'card-lab-recurring-factors']));
worked.exercises.push(...carried('worked-examples', ['worked-lab-strangler-ramp', 'worked-lab-rollback-window', 'worked-lab-postmortems']));

export default module_('practice-lab', 'Practice Lab', [recall, worked]);
