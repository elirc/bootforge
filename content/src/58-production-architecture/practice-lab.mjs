import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Production Architecture course, through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course: deploy safety, backups and DR, capacity and autoscaling, fault isolation, multi-region and residency, and data lifecycle. **Say the answer out loud before you flip**, with the number or the mechanism, the way you would say it to an interviewer. Production questions usually arrive as follow-ups ("and what's your RPO?"), so fast, spoken retrieval is the skill.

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

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you the lines of a correct solution, scrambled. In this course the lines are small production calculators and checks, where the order is the logic: find the surviving AZs before dividing the peak, take the latest release before the cutoff, sort claims before granting them.

Some problems include **distractors**: plausible lines that do not belong. They usually encode a classic production mistake (dividing by all AZs, forgetting detection time, processing claims out of order). Leave them out.

### Worked example

Goal: the RTO of a restore. Scrambled:

\`\`\`js
  return Math.ceil(rto);
  const restoreMin = fetchMin + plan.walMb / plan.replayMbPerMin;
function rtoMinutes(plan) {
  const fetchMin = plan.sizeMb / plan.fetchMbPerMin;
  const rto = plan.detectMin + restoreMin;
}
\`\`\`

Reasoning: the signature first and the brace last. \`restoreMin\` uses \`fetchMin\`, \`rto\` uses \`restoreMin\`, and the return uses \`rto\`, so the data dependencies force one order. A distractor like \`const rto = restoreMin;\` would forget that the clock starts at the failure, not when someone notices.

### Common mistakes

- Placing a line before the value it uses has been computed.
- Picking the distractor that "looks simpler", which is usually the production bug.
- Ignoring indentation, which shows what is inside a loop.
`, [
  parsonsEx({
    slug: 'parsons-lab-live-at',
    title: 'Which version was live?',
    prompt: 'Arrange the lines into `liveAt(releases, t)`: `releases` is sorted by `at`; return the version live at time `t` (or `null` before the first release).',
    lines: [
      'function liveAt(releases, t) {',
      '  let live = null;',
      '  for (const r of releases) {',
      '    if (r.at > t) break;',
      '    live = r.version;',
      '  }',
      '  return live;',
      '}',
    ],
    distractors: ['    if (r.at >= t) break;'],
    hints: ['A release that happens exactly at `t` is already live.'],
    explanation: 'Walk the releases in time order and stop at the first one after `t`; the last one seen is live. The distractor stops at a release that happens exactly at `t`, reporting the previous version.',
    skills: ['deployment'],
  }),
  parsonsEx({
    slug: 'parsons-lab-rto',
    title: 'RTO of a restore',
    prompt: 'Arrange the lines into `rtoMinutes(plan)`: detection, plus fetching the backup, plus replaying the WAL, rounded up.',
    lines: [
      'function rtoMinutes(plan) {',
      '  const fetchMin = plan.sizeMb / plan.fetchMbPerMin;',
      '  const restoreMin = fetchMin + plan.walMb / plan.replayMbPerMin;',
      '  const rto = plan.detectMin + restoreMin;',
      '  return Math.ceil(rto);',
      '}',
    ],
    distractors: ['  const rto = restoreMin;'],
    hints: ['When does the RTO clock start?'],
    explanation: 'Fetch time, then restore time including replay, then detection on top. The distractor drops detection, which is often a large part of the real outage.',
    skills: ['disaster-recovery'],
  }),
  parsonsEx({
    slug: 'parsons-lab-az',
    title: 'Instances for an AZ loss',
    prompt: 'Arrange the lines into `instancesForAzLoss(peakQps, perInstance, azs, targetUtil)`.',
    lines: [
      'function instancesForAzLoss(peakQps, perInstance, azs, targetUtil) {',
      '  const survivors = azs - 1;',
      '  const perSurvivor = peakQps / survivors;',
      '  const perAz = Math.ceil(perSurvivor / (perInstance * targetUtil));',
      '  return { perAz, total: perAz * azs };',
      '}',
    ],
    distractors: ['  const survivors = azs;'],
    hints: ['How many AZs are left after one fails?'],
    explanation: 'Survivors, load per survivor, instances per AZ at the target utilization, then the total. The distractor sizes for all AZs being healthy, which fails at exactly the moment the capacity is needed.',
    skills: ['capacity-estimation', 'reliability'],
  }),
  parsonsEx({
    slug: 'parsons-lab-overlap',
    title: 'Full-overlap probability',
    prompt: 'Arrange the lines into `fullOverlapPercent(n, k)`: 100 / C(n, k), rounded to 4 decimals.',
    lines: [
      'function fullOverlapPercent(n, k) {',
      '  let combos = 1;',
      '  for (let i = 1; i <= k; i++) {',
      '    combos = (combos * (n - k + i)) / i;',
      '  }',
      '  return Math.round((100 / combos) * 1e4) / 1e4;',
      '}',
    ],
    distractors: ['    combos = (combos * (n - i)) / i;'],
    hints: ['C(8, 2) must come out as 28.'],
    explanation: 'The multiplicative form builds C(n, k) one factor at a time and stays an integer after each step. The distractor uses the wrong numerator and gives C(8, 2) = 21.',
    skills: ['fault-isolation'],
  }),
  parsonsEx({
    slug: 'parsons-lab-central-claims',
    title: 'Central uniqueness claims',
    prompt: 'Arrange the lines into `centralClaims(claims)`: claims `{ seq, region, key }` are decided in global `seq` order; the first claim of a key wins. Return `{ key: region }`.',
    lines: [
      'function centralClaims(claims) {',
      '  const owner = {};',
      '  for (const c of [...claims].sort((a, b) => a.seq - b.seq)) {',
      '    if (owner[c.key] !== undefined) continue;',
      '    owner[c.key] = c.region;',
      '  }',
      '  return owner;',
      '}',
    ],
    distractors: ['  for (const c of claims) {'],
    hints: ['Which claim was first is decided by `seq`, not by array position.'],
    explanation: 'Sort by the global sequence, then grant each key once. The distractor processes claims in arrival order, so a later claim can win whenever the input is not already sorted.',
    skills: ['multi-region', 'consistency'],
  }),
  parsonsEx({
    slug: 'parsons-lab-backups-gone',
    title: 'When the last backup copy expires',
    prompt: 'Arrange the lines into `allGoneAt(backups, erasedAt, retentionDays)`: the time the last backup containing an erased user expires, or `null`.',
    lines: [
      'function allGoneAt(backups, erasedAt, retentionDays) {',
      '  const containing = backups.filter((b) => b.takenAt < erasedAt);',
      '  const expiries = containing.map((b) => b.takenAt + retentionDays * 86400000);',
      '  if (!expiries.length) return null;',
      '  return Math.max(...expiries);',
      '}',
    ],
    distractors: ['  const containing = backups.filter((b) => b.takenAt > erasedAt);'],
    hints: ['Which backups were taken while the user still existed?'],
    explanation: 'Backups taken before the erasure contain the user; each expires after the retention period; the latest expiry is when the last copy disappears. The distractor looks at backups taken after the erasure, which never contained the user.',
    skills: ['data-lifecycle', 'disaster-recovery'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the missing piece

Each problem shows almost-finished code or a sentence with a few blanks. Each blank is **one decision**: an operator, a function name, a term. In production answers these are the details that carry the meaning: \`floor\` or \`ceil\` for a recoverable point, "AZs minus one" for headroom, "lag" versus "latency" for read routing.

Prose blanks are case-insensitive (text mode). Code blanks are case-sensitive, and spacing does not matter.

### Worked example

\`\`\`js
const snap = Math.___(failureAt / every) * every;
const point = Math.___(snap, wal);
\`\`\`

Reasoning: a backup that has not completed yet cannot be restored, so round the failure time **down** to the last completed interval: \`floor\`. Between the last snapshot and the last WAL segment, you can restore to whichever is **later**: \`max\`. Answers: \`floor\`, \`max\`.

### Common mistakes

- Writing a whole expression where one token is asked for.
- Choosing a value that runs but changes the meaning (\`ceil\` here "restores" from the future).
- Not reading the surrounding lines, which usually decide the answer.
`, [
  fillEx({
    slug: 'fill-lab-compat',
    title: 'Compatibility directions',
    mode: 'text',
    prompt: 'Fill in the missing words.',
    template: 'A change is backward compatible when ___ code can read data written by ___ code. A rollback needs ___ compatibility.',
    blanks: [['new'], ['old'], ['forward', 'forwards']],
    hints: ['Backward looks back at old data.'],
    explanation: 'Backward: new code reads old data. Forward: old code reads new data, which is what a rollback (and every old client) needs.',
  }),
  fillEx({
    slug: 'fill-lab-recoverable',
    title: 'The recoverable point',
    prompt: 'Complete the recoverable point: the last completed snapshot or WAL segment, whichever is later.',
    template: 'const snap = Math.___(failureAt / snapEvery) * snapEvery;\nconst wal = Math.floor(failureAt / walEvery) * walEvery;\nconst point = Math.___(snap, wal);',
    blanks: [['floor'], ['max']],
    hints: ['Round down to completed backups; take the later one.'],
    explanation: 'Only completed backups can be restored, so round down, and the later of the two points loses the least data.',
  }),
  fillEx({
    slug: 'fill-lab-runway',
    title: 'Headroom and runway',
    mode: 'text',
    prompt: 'Fill in the missing words or numbers.',
    template: 'Size each AZ for the peak divided by the number of AZs minus ___. Start a capacity fix at the runway minus its ___ time. The primary database is scaled by planned changes, not by an ___.',
    blanks: [['1', 'one'], ['lead'], ['autoscaler', 'autoscaling policy', 'auto-scaler']],
    hints: ['One AZ fails; fixes take time; stateful tiers are special.'],
    explanation: 'AZ-loss headroom divides by the surviving AZs, the start-by date subtracts the lead time, and stateful tiers change through planned operations.',
  }),
  fillEx({
    slug: 'fill-lab-shuffle',
    title: 'Shuffle shard scoring',
    prompt: 'Complete the shuffle shard: hash the tenant with each node, then keep `k` nodes.',
    template: "const scored = nodes.map((node) => ({ node, score: fnv1a(tenantId + ':' + ___) }));\nscored.sort((a, b) => a.score - b.score);\nreturn scored.slice(0, ___).map((s) => s.node).sort();",
    blanks: [['node'], ['k']],
    hints: ['The hash mixes tenant and node; the slice keeps the shard size.'],
    explanation: 'Mixing the node into the tenant\'s hash gives each tenant its own ranking, and the first `k` of that ranking are its shard.',
  }),
  fillEx({
    slug: 'fill-lab-read-routing',
    title: 'Read local, write home',
    mode: 'text',
    prompt: 'Fill in the missing words.',
    template: 'A read can go to the nearest replica when its replication ___ is within the request\'s staleness budget. Writes go to the tenant\'s ___ region. After a region failover you must not fail back until the old region has ___ up.',
    blanks: [['lag'], ['home'], ['caught']],
    hints: ['Freshness, ownership, and catching up.'],
    explanation: 'Replica lag decides read routing, the home region owns writes, and failing back before catch-up would lose data a second time.',
  }),
  fillEx({
    slug: 'fill-lab-gcm',
    title: 'AES-GCM pieces',
    prompt: 'Complete the encryption call and the tag read (test code with an injected IV).',
    template: "const cipher = createCipheriv('aes-256-___', key, iv);\nconst data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);\nconst tag = cipher.getAuth___();",
    blanks: [['gcm'], ['Tag']],
    hints: ['The mode that authenticates; the method that returns its check value.'],
    explanation: 'GCM is the authenticated mode, and `getAuthTag()` (after `final()`) returns the tag that decryption verifies.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes the symptom

Each problem gives a production symptom (an input and the wrong result, or an incident) and a short piece of code. Click the line that **causes** it, which may not be where it shows up.

The bugs in this lab are the ones behind real incidents: rolling back in the wrong order, RTO estimates without detection, linear forecasts for compounding growth, config that fails closed, failback before catch-up, and retries that start late.

### Worked example

Symptom: an RTO check says a plan with 15 minutes of detection and 50 minutes of restore meets a 60-minute RTO.

\`\`\`js
function meets(plan, rtoMin) {
  const rto = plan.restoreMin;
  return rto <= rtoMin;
}
\`\`\`

Reasoning: 50 is under 60, but the real outage is 65 minutes. Line 2 leaves out detection; it must be \`plan.detectMin + plan.restoreMin\`. The comparison on line 3 is fine.

### Common mistakes

- Clicking the line where the wrong number is returned instead of where it was computed.
- Stopping at the first suspicious line without checking that it explains the exact symptom.
- Missing a boundary: \`>=\` versus \`>\` often is the whole bug.
`, [
  spotEx({
    slug: 'spot-lab-rollback-order',
    title: 'Rolled back in the wrong order',
    prompt: 'Applied changes are `[\'db\', \'api\', \'web\']` (web depends on api). `rollbackOrder(applied, changes, \'api\')` returns `[\'api\', \'web\']`, so the API is rolled back while the web release that needs it is still live. It should return `[\'web\', \'api\']`. Click the buggy line.',
    code: code`
      function rollbackOrder(applied, changes, target) {
        const doomed = new Set([target]);
        for (const id of applied) {
          const c = changes.find((x) => x.id === id);
          if (c.after.some((d) => doomed.has(d))) doomed.add(id);
        }
        return applied.filter((id) => doomed.has(id));
      }`,
    bugLines: [7],
    hints: ['Which should be undone first: the oldest change or the newest?'],
    explanation: 'Line 7 keeps deploy order, but rollback must run newest first so nothing is left depending on a change that is already undone. `[...applied].reverse().filter(...)` gives web, then api.',
    skills: ['debugging', 'deployment'],
  }),
  spotEx({
    slug: 'spot-lab-rto-detect',
    title: 'An RTO that ignores detection',
    prompt: 'A plan with 15 minutes of detection and 50 minutes of restore is reported as meeting a 60-minute RTO. Click the buggy line.',
    code: code`
      function meets(plan, rpoMin, rtoMin) {
        const worstRpo = plan.walShipEveryMin ?? plan.snapshotEveryMin;
        const rto = plan.restoreMin;
        return worstRpo <= rpoMin && rto <= rtoMin;
      }`,
    bugLines: [3],
    hints: ['When does the outage clock start?'],
    explanation: 'Line 3 counts only the restore. The outage starts at the failure, so the RTO is `detectMin + restoreMin`, 65 minutes here, which misses the objective.',
    skills: ['debugging', 'disaster-recovery'],
  }),
  spotEx({
    slug: 'spot-lab-linear-runway',
    title: 'Seven extra months of runway',
    prompt: '`runwayMonths(4000, 10000, 0.08)` should be 12 (8% compound monthly growth), but it returns 19, and the sharding project starts too late. Click the buggy line.',
    code: code`
      function runwayMonths(load, capacity, growth) {
        if (load > capacity) return 0;
        for (let m = 1; m <= 120; m++) {
          if (load * (1 + growth * m) > capacity) return m;
        }
        return null;
      }`,
    bugLines: [4],
    hints: ['Does 8% a month add the same amount each month?'],
    explanation: 'Line 4 grows the load linearly (`1 + growth * m`). Compound growth is `(1 + growth) ** m`, which crosses 10,000 in month 12 instead of 19.',
    skills: ['debugging', 'capacity-estimation'],
  }),
  spotEx({
    slug: 'spot-lab-fail-closed',
    title: 'A fleet that stops when config is stale',
    prompt: 'During a two-hour config-service outage, every instance stops serving about a minute in, even though each still holds a valid last-known-good config. Click the buggy line.',
    code: code`
      function serve(fetches, now, maxStaleMs) {
        const good = fetches.filter((f) => f.ok && f.at <= now);
        if (!good.length) return null;
        const latest = good.reduce((a, b) => (b.at > a.at ? b : a));
        if (now - latest.at > maxStaleMs) return null;
        return latest.version;
      }`,
    bugLines: [5],
    hints: ['Is stale config worse than no service?'],
    explanation: 'Line 5 fails closed once the config is older than the freshness limit. A statically stable instance keeps serving its last-known-good version and reports the staleness through a metric instead. Only line 3 (no config at all) should stop serving.',
    skills: ['debugging', 'fault-isolation'],
  }),
  spotEx({
    slug: 'spot-lab-failback-lag',
    title: 'Failback that loses data',
    prompt: 'A failback is allowed while the old home region is still 30 seconds behind, and 30 seconds of writes disappear. Click the buggy line.',
    code: code`
      function failback(s) {
        if (s.primary === s.home) return { ...s, rejected: 'at-home' };
        if (!s.standbyUp) return { ...s, rejected: 'standby-down' };
        if (s.lagMs > 60000) return { ...s, rejected: 'not-caught-up' };
        return { ...s, primary: s.standby, standby: s.primary, lagMs: 0 };
      }`,
    bugLines: [4],
    hints: ['How much lag is acceptable for a planned switch?'],
    explanation: 'Line 4 tolerates up to a minute of lag, but a planned failback should lose nothing: it must wait until `lagMs === 0`. Any lag at the moment of the switch is data the new primary never received.',
    skills: ['debugging', 'multi-region'],
  }),
  spotEx({
    slug: 'spot-lab-backoff-start',
    title: 'Erasure retries start late',
    prompt: '`attemptTimes(1000, 60000, 3)` should be `[1000, 61000, 181000]` (first attempt immediately, then exponential backoff), but it returns `[61000, 121000, 241000]`. Click the buggy line.',
    code: code`
      function attemptTimes(start, backoffMs, maxAttempts) {
        const times = [];
        for (let k = 0; k < maxAttempts; k++) {
          times.push(start + backoffMs * 2 ** k);
        }
        return times;
      }`,
    bugLines: [4],
    hints: ['When should attempt 0 happen?'],
    explanation: 'Line 4 waits `backoffMs * 2 ** k`, which is already one full backoff for the first attempt. The offset is `backoffMs * (2 ** k - 1)`: 0, 1 and 3 backoffs.',
    skills: ['debugging', 'data-lifecycle'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect related ideas

Matching problems pair items from two columns. They train the **associations** that production follow-ups lean on: this failure calls for that protection, this number is bounded by that mechanism, this copy of the data gets that fix.

### Worked example

Left: "RPO", "RTO", "blast radius". Right: "detection plus restore plus DNS", "WAL shipping interval or replication lag", "share of tenants one failure reaches".

Reasoning: RPO is about data lost, so it is bounded by how often changes leave the box: the WAL or replication interval. RTO is about time down, so it adds up detection, recovery and traffic switching. Blast radius is about who is affected. Start with the pair you are surest of and check the rest as sentences: "RPO is bounded by the WAL shipping interval."

### Common mistakes

- Matching on a shared word instead of the actual relationship.
- Not rereading the finished set as sentences.
- Guessing the last pair by elimination without checking that it makes sense.
`, [
  matchEx({
    slug: 'match-lab-first-step',
    title: 'Change to its first step',
    prompt: 'Match each change with the step that must ship first.',
    pairs: [
      ['Add a required event field', 'Ship readers that tolerate its absence'],
      ['Drop a database column', 'Stop every read and write of it'],
      ['Change a cached value format', 'Put the format version in the cache key'],
      ['Remove an API field old apps use', 'Raise the supported-version floor'],
    ],
    hints: ['The side that would break changes first.'],
    explanation: 'Each first step protects whoever would otherwise break: old producers, remaining readers, old instances sharing the cache, and old app versions.',
  }),
  matchEx({
    slug: 'match-lab-number-mechanism',
    title: 'Number to what bounds it',
    prompt: 'Match each number with what determines it.',
    pairs: [
      ['RPO', 'WAL shipping interval or replication lag'],
      ['RTO', 'Detection plus recovery plus DNS'],
      ['Runway', 'First month load exceeds capacity'],
      ['Blast radius', 'Share of tenants one failure reaches'],
      ['Majority write latency', 'Client round trip plus quorum wait'],
    ],
    hints: ['Data lost, time down, time left, who is hit, how long a write takes.'],
    explanation: 'Every production number has a mechanism behind it. Naming the mechanism is what lets you change the number.',
  }),
  matchEx({
    slug: 'match-lab-failure-protection',
    title: 'Failure to protection',
    prompt: 'Match each failure with the design that protects against it.',
    pairs: [
      ['A migration deletes rows by mistake', 'Point-in-time restore to just before it'],
      ['An AZ is lost at peak', 'Pre-provisioned headroom in the other AZs'],
      ['One tenant\'s traffic overloads everyone', 'Cells or shuffle sharding'],
      ['The config service is down', 'Serve last-known-good config'],
      ['A whole region is lost', 'Promote the standby region'],
    ],
    hints: ['Mistakes, zones, tenants, control planes, regions.'],
    explanation: 'Each failure has a different scope and therefore a different defense. Replicas would not have helped with the bad migration, and autoscaling may not help when an AZ (and the launch API) is impaired.',
  }),
  matchEx({
    slug: 'match-lab-copy-fix',
    title: 'Copy of the data to its fix',
    prompt: 'Match each copy of customer data with the usual fix for residency or erasure.',
    pairs: [
      ['Analytics warehouse', 'Aggregate or anonymize the rows'],
      ['US-hosted support tool', 'Use the vendor\'s EU data region'],
      ['Application logs', 'Redact request bodies at the edge'],
      ['Immutable nightly backups', 'Crypto-shred the per-user key'],
    ],
    hints: ['What does each consumer actually need?'],
    explanation: 'Reporting needs aggregates, support needs records in an allowed region, logs rarely need payloads at all, and immutable copies can only be made unreadable.',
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
        question: 'What are the options?', options: ['Wait for adoption to drop, or raise the floor to 42', 'Remove it and fix the crashes later', 'Add a second API for old clients and keep it forever'], answer: 0 },
      { text: 'Either wait until version 41 traffic falls to near zero, or raise the floor so 41 gets an upgrade screen (a product decision: 12% of users interrupted).',
        question: 'Meanwhile, what should the server do?', options: ['Keep sending the field, and stop reading it in all new code', 'Send null in the field', 'Remove it for web clients only, silently, and keep it for mobile'], answer: 0 },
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
        question: 'What should change about paging?', options: ['Automate the manual steps so paging leaves the critical path', 'Page two people instead of one', 'Nothing; humans are always needed to restore a database after a regional failure'], answer: 0 },
      { text: 'Automating promotion and scaling removes the 10-minute page from the critical path (humans still get paged to supervise).',
        question: 'How do you confirm the fixes?', options: ['Rerun the drill and measure again', 'Update the runbook and trust it now', 'Wait for a real incident'], answer: 0 },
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
        question: 'How much data is lost?', options: ['About the 2 seconds of writes that had not replicated', 'Nothing, replication is continuous, so no writes are ever lost', 'Everything since the last backup'], answer: 0 },
      { text: 'Asynchronous replication loses the lag at the moment of failure: about 2 seconds of writes. That is the RPO of this design, and it should be in the contract.',
        question: 'What delays clients reaching us-west?', options: ['The DNS TTL, up to about a minute', 'The replica size and its instance class', 'Nothing'], answer: 0 },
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
        question: 'A workspace under legal hold has messages in old partitions. What do you do?', options: ['Copy that workspace\'s messages to a hold archive, then drop the partitions', 'Keep all partitions until the hold ends, including the ones it does not cover', 'Delete them anyway'], answer: 0 },
      { text: 'The hold archive keeps the held messages (in the workspace\'s region) without blocking retention for everyone else.',
        question: 'A user deletes their account. What happens to their messages in shared channels?', options: ['Follow the product policy (delete or anonymize the author), and record it in the deletion ledger', 'Nothing, channels are shared', 'Delete the whole channel'], answer: 0 },
      { text: 'Messages follow a stated policy (many products anonymize the author in shared spaces), search and caches are purged, the warehouse is anonymized, vendors get deletion requests.',
        question: 'And the backups?', options: ['Shred the user\'s key so every backup copy is unreadable', 'Rewrite the backups', 'Exclude backups from the request, and do not tell the user about them'], answer: 0 },
      { text: 'Per-user keys make backups compliant at once. Every step is in the ledger with a deadline, and EU workspaces\' archives, backups and logs all stay in EU regions. Name the residue honestly: billing records retained for tax law, in the workspace\'s region.' },
    ],
    hints: ['Partitions for retention, ledger for erasure, keys for backups, regions for residency.'],
    explanation: 'Retention, erasure and residency interact: holds, shared content and backups are where naive designs fail. A complete answer names a mechanism for each and is explicit about what is retained and why.',
    skills: ['data-lifecycle', 'privacy-engineering'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
