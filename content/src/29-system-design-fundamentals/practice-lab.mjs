import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for System Design Fundamentals: requirements and estimation, scaling reads,
// partitioning and data models, queues and the outbox, reliability and SLO math, and
// observability, practiced through recall, Parsons problems, completion, spot-the-bug,
// matching, and worked examples. All snippets are the course's plain-JS simulations.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course: requirements and back-of-envelope numbers, load balancers, replicas and caches, partitioning, queues and the outbox, reliability patterns and SLOs, and logs, metrics and traces. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *10 million daily users each do 5 actions. Roughly what is the average QPS?*

1. Commit to an answer first, for example "about 5,000".
2. Flip: 50 million actions per day divided by 86,400 seconds is about **579 per second**. A quick check: a day is about 10^5 seconds, so 5 x 10^7 / 10^5 = 500.
3. You were off by about 10x, so press **Again**. The mental shortcut (a day is about 100,000 seconds) is exactly what the card trains.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Skipping the number cards. Estimation is a skill of remembered conversions, and it fades fast without practice.
`, [
  flashcard({ slug: 'card-functional-nonfunctional', front: 'What separates a functional requirement from a non-functional one?', back: 'A **functional** requirement says *what* the system does ("users can shorten a URL"). A **non-functional** one says *how well*, and it always carries a number ("p99 redirect under 50 ms", "99.9% monthly availability").', explanation: 'A requirement without a number, such as "fast" or "scalable", is a wish. You cannot test it or size servers for it.', skills: ['system-design'] }),
  flashcard({ slug: 'card-read-write-ratio', front: 'Why is the read/write ratio the first traffic number to measure?', back: 'It tells you which way the system leans. **Read-heavy** systems scale with caches and read replicas. **Write-heavy** systems need partitioning and queues.', explanation: 'Break the ratio down per endpoint too: one hot endpoint can hide behind a system-wide average.', skills: ['system-design'] }),
  flashcard({ slug: 'card-peak-factor', front: 'What is a peak factor, and which load do you size servers for?', back: '`peakFactor = peakQps / averageQps`. Size for the **peak**, plus headroom so one failed server does not tip the rest over. Without data, assume a peak factor of 2 to 3.', explanation: 'A fleet sized for the daily average falls over every lunchtime.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-qps-from-dau', front: 'How do you turn daily active users into average and peak QPS?', back: '`avgQps = dau * actionsPerUser / 86400`, then `peakQps = avgQps * peakFactor`. For 10M users x 5 actions: about 579 average, about 1,737 at a peak factor of 3.', explanation: 'Round capacity estimates up. They should err toward surviving the load.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-bits-bytes', front: 'A service sends 1,000 responses per second of 50 KB each. What bandwidth is that in megabits per second?', back: '**400 Mbps**: 1,000 x 50,000 bytes = 50 MB/s, and x 8 bits per byte = 400,000,000 bits per second.', explanation: 'Network links are quoted in bits per second and storage in bytes. Forgetting the x 8 understates bandwidth by 8x.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-latency-orders', front: 'Give the rough latency of a memory read, an SSD read, a round trip inside a data center, and a round trip across an ocean.', back: 'Memory about **100 ns**, SSD random read about **100 us**, same data center about **0.5 ms**, across an ocean about **150 ms**.', explanation: 'Network hops and disks dominate. Five sequential cross-region calls cannot meet a 100 ms target, whatever the code does.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-storage-growth', front: 'Which factors go into a storage estimate, and which one does not belong there?', back: '`writesPerDay * bytesPerWrite * days * replication` (plus any overhead). The **peak factor does not belong**: storage grows with totals, not with peaks.', explanation: 'Forgetting replication is the other classic slip: three copies triple the bill.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-least-connections', front: 'When does least connections beat round robin?', back: 'When request durations vary a lot, for example slow reports mixed with fast lookups. Round robin keeps handing work to a server that is still busy with slow requests.', explanation: 'Round robin is fair only when requests cost about the same.', skills: ['scalability'] }),
  flashcard({ slug: 'card-stateless', front: 'Why does a stateless service tier make load balancing easy?', back: 'Any instance can answer any request. If an instance keeps carts or sessions in its own memory, users must be pinned to it, load spreads unevenly, and a restart logs everyone on that box out. Move that state to a **shared store**.', explanation: 'Sticky sessions hide the problem until a server restarts or is removed.', skills: ['scalability'] }),
  flashcard({ slug: 'card-replication-lag', front: 'A user saves a new name, gets 200, and the next page still shows the old name. What happened, and what is the fix?', back: 'The page read from a **replica** that had not applied the write yet (replication lag). Fix with **read-your-writes** routing: send that user\'s reads to the primary for a window after their own write.', explanation: 'Everyone else keeps reading from replicas, so the replicas still carry most of the load.', skills: ['consistency'] }),
  flashcard({ slug: 'card-cache-aside-write', front: 'In cache-aside, what does a write do to the cache, and why not update it instead?', back: 'Write the database, then **delete** the cached key. Updating the cache races with concurrent writers and can leave an older value cached after a newer one was written.', explanation: 'The next read misses, loads the fresh value from the source and fills the cache.', skills: ['caching', 'consistency'] }),
  flashcard({ slug: 'card-cdn-key', front: 'How should a CDN build its cache key from a URL?', back: 'Host + path + the query parameters that change the response, **sorted**, with tracking parameters like `utm_*` dropped. Add the request headers listed in `Vary`.', explanation: 'Without normalization, every tracking id becomes its own cache entry. Without Vary, a client can receive the wrong variant.', skills: ['caching'] }),
  flashcard({ slug: 'card-range-vs-hash', front: 'What does range partitioning give you that hash partitioning does not, and what is its risk?', back: 'Range scans ("all events between 09:00 and 10:00") touch only one or two shards. The risk: sequential keys such as timestamps all land on the **last** shard, a write hot spot.', explanation: 'Hash partitioning spreads keys evenly, but a range query must ask every shard (scatter-gather).', skills: ['partitioning'] }),
  flashcard({ slug: 'card-mod-n', front: 'A cluster routes with `hash % N` and grows from 4 to 5 nodes. About how many keys move? How many would move with consistent hashing?', back: 'About **80%** with `hash % N`. With consistent hashing, the new node takes only the keys just before its points, about **1/5 (20%)**.', explanation: 'Virtual nodes give each node many small ring segments, so the moved keys come evenly from every existing node.', skills: ['partitioning'] }),
  flashcard({ slug: 'card-hot-key', front: 'One viral post\'s like-counter overloads its shard. How do you split it, and what does that cost on reads?', back: 'Write to one of several **salted sub-keys** (`post:7#0` ... `post:7#3`) so the writes spread over shards. Every read must now **gather and sum** all the sub-keys.', explanation: 'Hashing spreads keys evenly, not traffic. A hot key needs its own fix, or a cache tier in front.', skills: ['partitioning'] }),
  flashcard({ slug: 'card-local-global-index', front: 'Orders are partitioned by orderId. How do a local and a global index on customerId differ?', back: 'A **local** index lives on each shard, so a query by customer asks **every** shard. A **global** index is partitioned by customerId, so a lookup touches the index plus only the shards with matches, at the cost of an extra write on every insert and update.', explanation: 'Local indexes make writes cheap and reads expensive; global indexes do the opposite.', skills: ['partitioning'] }),
  flashcard({ slug: 'card-littles-law', front: 'What does Little\'s law say, and how many consumers do 200 jobs per second at 50 ms each keep busy?', back: '`L = lambda x W`: items in the system equal arrival rate times time spent inside. 200/s x 0.05 s = **10** busy consumers on average, so you need more than 10 for headroom.', explanation: 'Running consumers near 100% utilization makes waiting time explode on any burst.', skills: ['capacity-estimation', 'background-jobs'] }),
  flashcard({ slug: 'card-bounded-queue', front: 'Name three policies for a full bounded queue and one good use of each.', back: '**Reject** (payments: the producer retries or tells the user), **drop-oldest** (live prices or metrics, where fresh data matters most), **block** the producer (in-process streams; over a network it becomes 429/503 plus retry).', explanation: 'An unbounded queue only moves the failure: memory fills up or every job is hours old when it runs.', skills: ['background-jobs'] }),
  flashcard({ slug: 'card-outbox', front: 'What is the dual-write problem, and how does the transactional outbox solve it?', back: 'Saving to the database and publishing to a broker are two writes to two systems; a crash between them loses or invents an event. The outbox inserts the event row **in the same database transaction** as the data; a relay publishes it later.', explanation: 'The relay can publish and crash before marking the row, so the outbox gives at-least-once delivery, never exactly-once.', skills: ['background-jobs', 'sql-transactions'] }),
  flashcard({ slug: 'card-idempotent-consumer', front: 'Delivery is at least once. How does a "credit the wallet" consumer stay correct?', back: 'Record the message id **in the same transaction as the effect**, and skip ids already recorded. Then "applied" and "remembered" can never disagree.', explanation: 'Remembering ids in memory, or in a separate write, leaves a crash window for a double or lost effect.', skills: ['idempotency'] }),
  flashcard({ slug: 'card-retry-layers', front: 'The browser, the gateway and the service each retry 3 times. How many calls can one click send to a struggling database?', back: '**64**: each layer makes up to 4 attempts, and 4 x 4 x 4 = 64. Retry at one layer only, and give the others timeouts.', explanation: 'Retries multiply load exactly when the dependency is already struggling.', skills: ['reliability'] }),
  flashcard({ slug: 'card-jitter', front: 'Why add jitter to exponential backoff?', back: 'Without jitter, thousands of clients that failed together retry together, in synchronized waves. **Full jitter** waits a random time in `[0, exp)`, spreading the retries out.', explanation: 'Equal jitter (`exp / 2 + random() * exp / 2`) is a middle ground that keeps a guaranteed minimum wait.', skills: ['reliability'] }),
  flashcard({ slug: 'card-breaker-states', front: 'What are the three states of a circuit breaker and what moves it between them?', back: '**Closed** (calls flow) to **open** after N consecutive failures; open blocks calls for a cooldown; then **half-open** lets one trial through: success closes it, failure opens it again.', explanation: 'A breaker that never lets a trial through stays open after the dependency recovers.', skills: ['reliability'] }),
  flashcard({ slug: 'card-availability-compose', front: 'How does availability combine in series and in parallel?', back: '**Series** (all needed): multiply, so 99.9% x 99.9% is about 99.8%. **Parallel** (any one is enough): `1 - product of failure chances`, so two 99% servers give 99.99%.', explanation: 'Both formulas assume independent failures, which shared racks, deploys and config often break.', skills: ['reliability', 'system-design'] }),
  flashcard({ slug: 'card-error-budget', front: 'A 99.9% SLO over 30 days allows how much full downtime, and what is a burn rate of 10?', back: '`(1 - 0.999) x 30 x 24 x 60` = **43.2 minutes**. A burn rate of 10 means errors arrive 10 times faster than the budget allows, so the 30-day budget is gone in 3 days.', explanation: 'Burn rate = observed error rate / allowed error rate (1 - SLO).', skills: ['reliability', 'observability'] }),
  flashcard({ slug: 'card-percentiles', front: 'Ten requests take 12 ms and one takes 900 ms. Why report p50 and p99 rather than the mean?', back: 'The mean is about 92 ms, which describes **no** real request. p50 shows the typical request (12 ms) and p99 shows the tail users feel (900 ms).', explanation: 'Never average percentiles across servers either: merge the raw samples or histograms, then compute.', skills: ['observability'] }),
  flashcard({ slug: 'card-critical-path', front: 'How do you find the critical path of a trace?', back: 'Start at the root and repeatedly follow the child that **finished last**: the parent could not end before it. Speeding up a span off the critical path does not make the request faster.', explanation: 'The slowest span is not always the bottleneck, if it runs in parallel with a longer chain.', skills: ['observability'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **structure**: which value must be computed first, which line belongs inside a loop, and where the function returns. In system design code, order is often the whole point: publishing before marking an outbox row sent, or recording a message id only after its effect succeeded.

Some problems include **distractors**: plausible lines that do not belong, usually a mistake from the course's "common mistakes" lists. Leave them out.

### Worked example

Goal: \`depthOverTime(arrivals, serviceRate)\` returns the backlog after each tick, never below zero. Scrambled:

\`\`\`js
    return depth;
function depthOverTime(arrivals, serviceRate) {
  return arrivals.map((a) => {
  let depth = 0;
    depth = Math.max(0, depth + a - serviceRate);
  });
}
\`\`\`

Reasoning: the signature first and the brace last. \`depth\` must exist before the \`map\` callback uses it, so \`let depth = 0\` comes right after the signature. Inside the callback, update the depth before returning it. \`});\` closes the callback and the \`map\` call.

### Common mistakes

- Ignoring dependencies. A line that uses a variable must come after the line that defines it.
- Picking a distractor because it is shorter. Ask which failure from the course it would cause.
- Forgetting that nothing after a \`return\` runs.
`, [
  parsonsEx({
    slug: 'parsons-read-write-counts', title: 'Count reads and writes', difficulty: 1,
    prompt: 'Arrange the lines into `readWriteCounts(log)`: GET and HEAD count as reads, every other method counts as a write. Return `{ reads, writes }`.',
    lines: ['function readWriteCounts(log) {', '  const counts = { reads: 0, writes: 0 };', '  for (const req of log) {', "    if (req.method === 'GET' || req.method === 'HEAD') counts.reads++;", '    else counts.writes++;', '  }', '  return counts;', '}'],
    hints: ['The counters must exist before the loop.', 'The `else` line belongs right after its `if`.'],
    explanation: 'The counters start at zero, the loop classifies each request, and the function returns after the loop ends. GET and HEAD are the safe read methods from HTTP & REST.',
    skills: ['system-design', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-qps-from-dau', title: 'QPS from daily users', difficulty: 1,
    prompt: 'Arrange the lines into `qpsFromDau({ dau, actionsPerUser, peakFactor })` returning `{ perDay, avgQps, peakQps }`.',
    lines: ['function qpsFromDau({ dau, actionsPerUser, peakFactor }) {', '  const perDay = dau * actionsPerUser;', '  const avgQps = perDay / 86400;', '  const peakQps = avgQps * peakFactor;', '  return { perDay, avgQps, peakQps };', '}'],
    distractors: ['  const avgQps = perDay / 3600;'],
    hints: ['Each value depends on the one before it.', 'How many seconds are in a day?'],
    explanation: 'Actions per day come first, then the average over 86,400 seconds, then the peak. Dividing by 3,600 (seconds in an hour) would overstate the average QPS by 24 times.',
    skills: ['capacity-estimation'],
  }),
  parsonsEx({
    slug: 'parsons-round-robin', title: 'A round-robin balancer', difficulty: 1,
    prompt: 'Arrange the lines into `createRoundRobin(servers)`. `next()` returns the servers in order, starting with the first one and wrapping around after the last.',
    lines: ['function createRoundRobin(servers) {', '  let i = 0;', '  return {', '    next() {', '      const server = servers[i % servers.length];', '      i++;', '      return server;', '    },', '  };', '}'],
    hints: ['The counter lives in the closure, outside the returned object.', 'Pick the server before you advance the counter, or the first call skips the first server.'],
    explanation: 'The closure holds one counter. Each call picks `servers[i % servers.length]`, then advances `i`, so the index wraps back to 0 after the last server and the first call returns the first server.',
    skills: ['scalability', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-read-replica', title: 'A lagging replica read',
    prompt: 'Arrange the lines into `readReplica(log, key, now, lagMs)`. `log` maps a key to its versions `[{ value, at }]` in write order. The replica sees only versions at least `lagMs` old; return the newest visible value, or `undefined`.',
    lines: ['function readReplica(log, key, now, lagMs) {', '  const versions = log.get(key) ?? [];', '  const visible = versions.filter((v) => now - v.at >= lagMs);', '  return visible.at(-1)?.value;', '}'],
    distractors: ['  const visible = versions.filter((v) => now - v.at < lagMs);'],
    hints: ['A version becomes visible once its age reaches the lag.', 'The versions are in write order, so the newest visible one is last.'],
    explanation: 'Versions whose age is at least `lagMs` have been applied on the replica. The last of them is the newest value the replica can return. The distractor keeps only the fresh versions, which is the opposite of lag.',
    skills: ['consistency'],
  }),
  parsonsEx({
    slug: 'parsons-cache-aside-read', title: 'Cache-aside read', difficulty: 1,
    prompt: 'Arrange the lines into `read(cache, db, key)`: return a cached value if there is one; otherwise load from the database, fill the cache, and return the value.',
    lines: ['function read(cache, db, key) {', '  const hit = cache.get(key);', '  if (hit !== undefined) return hit;', '  const value = db.get(key);', '  cache.set(key, value);', '  return value;', '}'],
    distractors: ['  db.set(key, hit);'],
    hints: ['Check the cache first and return early on a hit.', 'The cache can only be filled after the database read.'],
    explanation: 'A hit returns at once. On a miss the database is the source of truth, and its value fills the cache for the next reader. A read never writes the database.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-fnv1a', title: 'The FNV-1a routing hash',
    prompt: 'Arrange the lines into 32-bit FNV-1a: start from the offset basis, and for each character XOR it in **first**, then multiply by the FNV prime and keep 32 unsigned bits.',
    lines: ['function fnv1a(str) {', '  let h = 0x811c9dc5;', '  for (let i = 0; i < str.length; i++) {', '    h ^= str.charCodeAt(i);', '    h = Math.imul(h, 0x01000193) >>> 0;', '  }', '  return h >>> 0;', '}'],
    hints: ['The "1a" variant mixes the character in before multiplying.'],
    explanation: 'FNV-1a XORs each character into the hash and then multiplies by the prime with `Math.imul`, a 32-bit multiply. `>>> 0` keeps the value an unsigned 32-bit integer, so every machine computes the same route for the same key.',
    skills: ['partitioning'],
  }),
  parsonsEx({
    slug: 'parsons-ring-lookup', title: 'Find a key\'s node on the ring',
    prompt: 'Arrange the lines into `ringLookup(ring, h)`. `ring` is sorted by `point`. Return the node of the first point at or after hash `h`, wrapping around to the first point when `h` is larger than every point.',
    lines: ['function ringLookup(ring, h) {', '  let lo = 0, hi = ring.length;', '  while (lo < hi) {', '    const mid = (lo + hi) >> 1;', '    if (ring[mid].point < h) lo = mid + 1;', '    else hi = mid;', '  }', '  return ring[lo % ring.length].node;', '}'],
    distractors: ['  return ring[lo].node;'],
    hints: ['This is a lower-bound binary search.', 'What is `lo` when `h` is larger than every point?'],
    explanation: 'The loop finds the first index whose point is not less than `h`. If `h` is past every point, `lo` equals `ring.length`, and `% ring.length` wraps to index 0. The distractor reads past the end of the array for those keys.',
    skills: ['partitioning'],
  }),
  parsonsEx({
    slug: 'parsons-depth-over-time', title: 'Backlog depth per tick', difficulty: 1,
    prompt: 'Arrange the lines into `depthOverTime(arrivals, serviceRate)`: after each tick the backlog grows by the arrivals, shrinks by the service rate, and never drops below zero.',
    lines: ['function depthOverTime(arrivals, serviceRate) {', '  let depth = 0;', '  return arrivals.map((a) => {', '    depth = Math.max(0, depth + a - serviceRate);', '    return depth;', '  });', '}'],
    distractors: ['    depth = depth + a - serviceRate;'],
    hints: ['A queue cannot hold a negative number of jobs.'],
    explanation: 'This is the fluid queue model: depth changes by arrivals minus service each tick, clamped at zero. Without the clamp, idle ticks bank negative depth that hides the next burst.',
    skills: ['background-jobs'],
  }),
  parsonsEx({
    slug: 'parsons-relay-outbox', title: 'An outbox relay',
    prompt: 'Arrange the lines into `relayOutbox(db, publish)`: read unsent rows in id order, publish each one, and only then mark it sent. Return how many rows were relayed.',
    lines: ['async function relayOutbox(db, publish) {', "  const rows = db.prepare('SELECT id, event FROM outbox WHERE sent = 0 ORDER BY id').all();", '  for (const row of rows) {', '    await publish(JSON.parse(row.event));', "    db.prepare('UPDATE outbox SET sent = 1 WHERE id = ?').run(row.id);", '  }', '  return rows.length;', '}'],
    hints: ['What happens to an event if the relay marks the row sent and then crashes before publishing?'],
    explanation: 'Publishing first means a crash can only cause a duplicate (the row is still unsent and is published again), which idempotent consumers absorb. Marking first would lose the event for good.',
    skills: ['background-jobs', 'idempotency'],
  }),
  parsonsEx({
    slug: 'parsons-idempotent-consumer', title: 'An idempotent consumer wrapper',
    prompt: 'Arrange the lines into `makeConsumer(handler)`. It returns a function that skips message ids it has already processed (returning `"duplicate"`). If the handler throws, the message must **not** be marked processed, so a redelivery retries it.',
    lines: ['function makeConsumer(handler) {', '  const processed = new Set();', '  return (msg) => {', "    if (processed.has(msg.id)) return 'duplicate';", '    handler(msg);', '    processed.add(msg.id);', "    return 'applied';", '  };', '}'],
    hints: ['Check for a duplicate before doing any work.', 'Record the id only after the handler finished without throwing.'],
    explanation: 'The duplicate check comes first. The id is recorded after `handler(msg)` returns, so a handler that throws leaves the id unrecorded and the redelivered message is processed again. In production the record and the effect share one transaction.',
    skills: ['idempotency'],
  }),
  parsonsEx({
    slug: 'parsons-retry-jitter', title: 'Retry with full jitter',
    prompt: 'Arrange the lines into `retry(fn, opts)`: return on success; rethrow when out of retries or the error is not retryable; otherwise wait a full-jitter delay in `[0, exp)` where `exp = min(cap, base * 2^attempt)`.',
    lines: ['async function retry(fn, { retries, base, cap, random, sleep, isRetryable }) {', '  for (let attempt = 0; ; attempt++) {', '    try {', '      return await fn();', '    } catch (err) {', '      if (attempt >= retries || !isRetryable(err)) throw err;', '      const exp = Math.min(cap, base * 2 ** attempt);', '      await sleep(Math.floor(random() * exp));', '    }', '  }', '}'],
    distractors: ['      await sleep(exp);'],
    hints: ['Decide whether to give up before computing any delay.', 'Full jitter picks a random point inside the window.'],
    explanation: 'Giving up is checked first, and the original error is rethrown so the caller sees the real cause. The window doubles up to `cap`, and full jitter spreads clients across it. Sleeping exactly `exp` (the distractor) keeps every client in lockstep.',
    skills: ['reliability', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-system-availability', title: 'Two regions in parallel',
    prompt: 'Arrange the lines into `systemAvailability(region)`. One region is a series of `region.lb`, an app tier of redundant servers `region.apps` (any one is enough), and `region.db`. The system runs two identical, independent regions in parallel.',
    lines: ['function systemAvailability(region) {', '  const appTier = 1 - region.apps.reduce((p, a) => p * (1 - a), 1);', '  const oneRegion = region.lb * appTier * region.db;', '  return 1 - (1 - oneRegion) ** 2;', '}'],
    distractors: ['  const appTier = region.apps.reduce((p, a) => p * a, 1);'],
    hints: ['Redundant parts multiply their failure chances; required parts multiply their availabilities.'],
    explanation: 'The app tier fails only if every server fails, so its availability is 1 minus the product of failure chances. The region needs all three parts, so they multiply. Two regions in parallel fail only together: `1 - (1 - oneRegion)^2`. The distractor treats the redundant servers as if all were required.',
    skills: ['reliability', 'system-design'],
  }),
  parsonsEx({
    slug: 'parsons-percentile', title: 'Nearest-rank percentile',
    prompt: 'Arrange the lines into `percentile(values, p)`: `null` for an empty array; otherwise sort a **copy** numerically and return the element at rank `max(1, ceil(p * n / 100))` (ranks are 1-based).',
    lines: ['function percentile(values, p) {', '  if (values.length === 0) return null;', '  const sorted = [...values].sort((a, b) => a - b);', '  const rank = Math.max(1, Math.ceil((p * sorted.length) / 100));', '  return sorted[rank - 1];', '}'],
    distractors: ['  const sorted = values.sort();'],
    hints: ['Guard the empty case first.', 'Which sort leaves the caller\'s array alone and orders numbers correctly?'],
    explanation: 'The guard handles an empty sample. Sorting a copy with a numeric comparator protects the caller and orders 9 before 100. The distractor mutates the input and sorts as strings.',
    skills: ['observability'],
  }),
  parsonsEx({
    slug: 'parsons-critical-path', title: 'Walk the critical path',
    prompt: 'Arrange the lines into `criticalPath(node)`: starting at the root, repeatedly move to the child that **finished last**, collecting names, until a node has no children.',
    lines: ['function criticalPath(node) {', '  let current = node;', '  const path = [current.name];', '  while (current.children.length > 0) {', '    current = current.children.reduce((a, b) => (b.end > a.end ? b : a));', '    path.push(current.name);', '  }', '  return path;', '}'],
    distractors: ['    current = current.children.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a));'],
    hints: ['The path starts from `current`, so `current` must exist first.', 'The parent cannot end before its last child ends.'],
    explanation: 'The child that ended last determined when its parent could finish, so it is on the critical path. The distractor picks the longest child, which can be a parallel span that finished early.',
    skills: ['observability'],
  }),
  parsonsEx({
    slug: 'parsons-threshold-alert', title: 'Fire after consecutive bad windows',
    prompt: 'Arrange the lines into `thresholdAlert(values, { threshold, forWindows })`: return `"firing"` for each window that ends a run of at least `forWindows` consecutive values above `threshold`, otherwise `"ok"`. A good window resets the run.',
    lines: ['function thresholdAlert(values, { threshold, forWindows }) {', '  let bad = 0;', '  return values.map((v) => {', '    bad = v > threshold ? bad + 1 : 0;', "    return bad >= forWindows ? 'firing' : 'ok';", '  });', '}'],
    distractors: ['    if (v > threshold) bad++;'],
    hints: ['A good window must reset the counter.'],
    explanation: 'The run length grows on each bad window and drops to 0 on a good one, so only sustained problems fire. The distractor never resets, so scattered noisy windows eventually page someone.',
    skills: ['observability'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the single decision each blank represents. In system design code those decisions are small but expensive: \`/ 86400\` versus \`/ 3600\`, \`>=\` versus \`>\` at a lag boundary, \`Math.ceil\` versus \`Math.floor\` when counting servers.

Type exactly what belongs in each blank. Extra spaces do not matter, and a trailing semicolon is ignored. Code blanks are case-sensitive; the vocabulary blanks at the end are not.

### Worked example

\`\`\`js
// each server may run at most at targetUtilization of its capacity
const needed = Math.___(peakQps / (qpsPerServer * targetUtilization));
\`\`\`

Try the candidates on numbers: 1,000 peak QPS, 300 QPS per server, 60% target. Usable capacity is 180 per server, and 1,000 / 180 = 5.56. \`Math.floor\` gives 5 servers, which run above the target. \`Math.round\` also gives 6 here but would give 5 for 5.4. Only \`Math.ceil\` always rounds toward surviving, so the answer is \`ceil\`.

### Common mistakes

- Typing a whole line when the blank is one token.
- Choosing the operator you usually write instead of the one the comment requires.
- Skipping the boundary check. Test each blank mentally with 0, the exact boundary, and a value just past it.
`, [
  fillEx({
    slug: 'fill-peak-factor', title: 'Peak factor and provisioning', difficulty: 1,
    prompt: 'Complete the peak factor and the provisioning target, which adds headroom on top of the peak.',
    template: 'const peakFactor = ___ / avgQps;\nconst target = peakQps * (1 + ___);',
    blanks: [['peakQps'], ['headroom']],
    hints: ['A factor compares the busiest moment with the average.'],
    explanation: 'The peak factor is peak over average. Provisioning starts from the peak and adds headroom, so one failed server does not push the rest past their limit.',
    skills: ['capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-qps-from-dau', title: 'QPS from daily users', difficulty: 1,
    prompt: 'Complete the average and peak QPS for `dau` users doing `actionsPerUser` actions per day.',
    template: 'const avgQps = (dau * actionsPerUser) / ___;\nconst peakQps = avgQps * ___;',
    blanks: [['86400', '86_400', '24 * 60 * 60', '24 * 3600'], ['peakFactor']],
    hints: ['How many seconds are in a day?'],
    explanation: 'A day has 86,400 seconds, so daily actions divided by 86,400 is the average rate. Multiplying by the peak factor gives the rate servers must survive.',
    skills: ['capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-bandwidth', title: 'Bandwidth in megabits', difficulty: 1,
    prompt: 'Complete the egress bandwidth in megabits per second.',
    template: 'const egressMbps = (qps * bytesPerResponse * ___) / ___;',
    blanks: [['8'], ['1e6', '1000000', '1_000_000', '10 ** 6']],
    hints: ['Links are quoted in bits. Mega means a million in this course.'],
    explanation: 'Multiplying by 8 turns bytes into bits, and dividing by one million turns bits per second into megabits per second. Forgetting the 8 understates the link you need by 8 times.',
    skills: ['capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-storage-growth', title: 'Storage over the years',
    prompt: 'Complete the storage estimate: raw bytes over the years, then copies for replication. Use 365 days per year.',
    template: 'const raw = writesPerDay * bytesPerWrite * ___ * years;\nconst total = raw * ___;',
    blanks: [['365'], ['replication']],
    hints: ['Storage grows with daily totals, not with peaks.'],
    explanation: 'Daily write volume times 365 times the number of years gives the raw bytes. Every replica stores a full copy, so the total is multiplied by the replication factor. The peak factor does not appear.',
    skills: ['capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-sticky-hash', title: 'Sticky sessions by hashing',
    prompt: 'Complete the string hash (keep it an unsigned 32-bit integer) and the server pick.',
    template: "let h = 0;\nfor (const ch of sessionId) h = (h * 31 + ch.charCodeAt(0)) ___ 0;\nconst server = servers[h ___ servers.length];",
    blanks: [['>>>'], ['%']],
    hints: ['Which shift operator produces an unsigned 32-bit result?', 'Map the hash onto a valid index.'],
    explanation: '`>>> 0` truncates to an unsigned 32-bit integer on every step, so the hash never loses precision or goes negative. `%` maps it onto an index. Remember that `% servers.length` remaps most sessions when the server count changes.',
    skills: ['scalability'],
  }),
  fillEx({
    slug: 'fill-replica-visible', title: 'When a replica sees a write',
    prompt: 'A version written at `v.at` becomes visible on the replica once it is **at least** `lagMs` old. Complete the filter and return the newest visible value.',
    template: 'const visible = versions.filter((v) => now() - v.at ___ lagMs);\nreturn visible.at(___)?.value;',
    blanks: [['>='], ['-1']],
    hints: ['"At least" includes the boundary.', 'Versions are stored in write order.'],
    explanation: 'With `>=`, a write made at t = 0 with 100 ms lag is visible at exactly t = 100. `at(-1)` takes the last, newest visible version.',
    skills: ['consistency'],
  }),
  fillEx({
    slug: 'fill-read-your-writes', title: 'Read-your-writes routing',
    prompt: 'Send a user to the primary if they wrote less than `windowMs` ago; everyone else reads from a replica.',
    template: "const t = lastWrite.get(userId);\nif (t !== undefined && now() - t ___ windowMs) return '___';\nreturn 'replica';",
    blanks: [['<'], ['primary']],
    hints: ['The window is open while the elapsed time is still below it.'],
    explanation: 'For `windowMs` after their own write, the user reads from the primary and sees the change. After that, the replicas have almost certainly caught up, so their reads go back to replicas.',
    skills: ['consistency'],
  }),
  fillEx({
    slug: 'fill-cache-aside-write', title: 'Cache-aside write', difficulty: 1,
    prompt: 'Complete the write path of cache-aside.',
    template: 'function write(key, value) {\n  db.set(key, value);\n  cache.___(key);\n}',
    blanks: [['delete']],
    hints: ['The write does not put the new value in the cache.'],
    explanation: 'Cache-aside deletes the cached key after writing the source. The next read misses and loads the fresh value. Writing the value into the cache instead races with concurrent writers.',
    skills: ['caching'],
  }),
  fillEx({
    slug: 'fill-ttl-expiry', title: 'TTL expiry at the boundary',
    prompt: 'An entry set at time `s` has expired once `now() - s >= ttlMs`. Complete the freshness check used on read.',
    template: 'const fresh = entry !== undefined && now() - entry.setAt ___ ttlMs;',
    blanks: [['<']],
    hints: ['Fresh is the opposite of expired.'],
    explanation: 'Expired means `>= ttlMs`, so fresh means `< ttlMs`. At exactly `ttlMs` the entry is already expired, matching the TTL caches from Performance & Caching.',
    skills: ['caching'],
  }),
  fillEx({
    slug: 'fill-ring-lookup', title: 'Lower bound with wrap-around',
    prompt: 'Complete the binary search for the first ring point at or after `h`, and the wrap-around at the end.',
    template: 'if (ring[mid].point ___ h) lo = mid + 1;\nelse hi = mid;\n// after the loop\nreturn ring[lo ___ ring.length].node;',
    blanks: [['<'], ['%']],
    hints: ['A point equal to `h` is a valid answer, so do not skip past it.', 'What if `lo` equals `ring.length`?'],
    explanation: 'Moving right only while the point is less than `h` finds the first point at or after `h`. When `h` is past every point, `lo` is `ring.length`, and `%` wraps it to the first point on the ring.',
    skills: ['partitioning'],
  }),
  fillEx({
    slug: 'fill-range-shard', title: 'Range shard boundaries',
    prompt: "With `splits = ['g', 'n', 't']`, keys `< 'g'` go to shard 0, `'g' <= key < 'n'` to shard 1, and so on. Complete the comparison and the fallback shard.",
    template: 'for (let i = 0; i < splits.length; i++) {\n  if (key ___ splits[i]) return i;\n}\nreturn ___;',
    blanks: [['<'], ['splits.length']],
    hints: ['A key equal to a boundary belongs to the shard that starts there.'],
    explanation: 'A key belongs to shard i if it sorts before boundary i, so the test is strictly `<`, and `"g"` itself goes to shard 1. Keys at or after the last boundary go to the last shard, index `splits.length`.',
    skills: ['partitioning'],
  }),
  fillEx({
    slug: 'fill-salted-key', title: 'Salted sub-keys for a hot counter',
    prompt: 'Writes spread a hot counter over `buckets` sub-keys; reads must sum all of them. Complete both.',
    template: "const writeKey = key + '#' + (seq ___ buckets);\nlet total = 0;\nfor (let i = 0; i < ___; i++) total += store.get(key + '#' + i) ?? 0;",
    blanks: [['%'], ['buckets']],
    hints: ['Sub-keys are numbered 0 to buckets - 1.'],
    explanation: '`seq % buckets` spreads successive writes across the sub-keys. The read loops over every sub-key from 0 to `buckets - 1`, because each one holds part of the count.',
    skills: ['partitioning'],
  }),
  fillEx({
    slug: 'fill-littles-law', title: 'Consumers from Little\'s law',
    prompt: 'Jobs arrive at `arrivalPerSec`, each takes `serviceMs`. Complete the number of busy consumers and the consumers to run at `targetUtilization`.',
    template: 'const busy = (arrivalPerSec * serviceMs) / ___;\nconst consumers = Math.___(busy / targetUtilization);',
    blanks: [['1000', '1e3', '1_000'], ['ceil']],
    hints: ['Convert milliseconds to seconds.', 'Round toward having enough consumers.'],
    explanation: 'L = lambda x W, with W in seconds, gives the average number of busy consumers. Dividing by the target utilization adds headroom, and `Math.ceil` makes sure the result never falls short.',
    skills: ['capacity-estimation', 'background-jobs'],
  }),
  fillEx({
    slug: 'fill-drop-oldest', title: 'Drop-oldest when full',
    prompt: 'A bounded FIFO queue keeps the **freshest** items when it is full. Complete `offer`.',
    template: "offer(item) {\n  if (items.length === capacity) items.___();\n  items.___(item);\n}",
    blanks: [['shift'], ['push']],
    hints: ['The oldest item is at the front of a FIFO array.'],
    explanation: '`shift` removes the oldest item at the front, and `push` appends the new one at the back. Using `pop` would throw away the newest item instead.',
    skills: ['background-jobs'],
  }),
  fillEx({
    slug: 'fill-backoff', title: 'Capped backoff with full jitter',
    prompt: 'Complete the capped exponential window and the full-jitter delay inside it.',
    template: 'const exp = Math.___(cap, base * 2 ** attempt);\nconst delay = Math.floor(___() * exp);',
    blanks: [['min'], ['random']],
    hints: ['The cap is an upper limit.', 'The random source is injected so tests are deterministic.'],
    explanation: '`Math.min` caps the window so delays stop growing. Multiplying by `random()` (a number in [0, 1)) picks a delay anywhere in the window, which spreads out clients that failed at the same moment.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-burn-rate', title: 'Burn rate',
    prompt: 'Complete the burn rate: the observed error rate divided by the error rate the SLO allows.',
    template: 'const burn = (failures / requests) / (___ - slo);',
    blanks: [['1']],
    hints: ['With a 99.9% SLO, what fraction of requests may fail?'],
    explanation: 'The SLO allows a fraction `1 - slo` of requests to fail. Dividing the observed error rate by that gives the burn rate: 1 spends the budget exactly over the window, 10 spends it ten times faster.',
    skills: ['reliability', 'observability'],
  }),
  fillEx({
    slug: 'fill-percentile-rank', title: 'Nearest rank',
    prompt: 'Complete the nearest-rank percentile on an already sorted copy.',
    template: 'const rank = Math.max(1, Math.___((p * sorted.length) / 100));\nreturn sorted[rank ___ 1];',
    blanks: [['ceil'], ['-']],
    hints: ['Nearest rank rounds up.', 'Ranks are 1-based, array indexes are 0-based.'],
    explanation: 'The nearest-rank method rounds `p * n / 100` up, clamped to at least 1. Ranks start at 1, so the element sits at index `rank - 1`.',
    skills: ['observability'],
  }),
  fillEx({
    slug: 'fill-vocab-estimation', title: 'Requirements and estimation vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A requirement that states how well the system works, with a number, is a ___ requirement. Busiest load divided by average load is the peak ___. Spare capacity kept so one failed server does not overload the rest is called ___.',
    blanks: [['non-functional', 'nonfunctional'], ['factor'], ['headroom']],
    hints: ['These terms come from the requirements lesson.'],
    explanation: 'Non-functional requirements carry targets such as latency and availability. The peak factor scales the average up to the load you must survive, and headroom adds spare capacity on top.',
    skills: ['capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-vocab-scaling', title: 'Scaling vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A replica returns old data because of replication ___. A query that must ask every shard and merge the answers is a scatter-___ query. Placing each node at many points on a hash ring uses ___ nodes.',
    blanks: [['lag'], ['gather'], ['virtual']],
    hints: ['These terms come from the scaling reads and partitioning lessons.'],
    explanation: 'Replicas apply the primary\'s change log behind by some lag. Local indexes force scatter-gather queries across shards. Virtual nodes make ring segments even, so keys spread fairly and move evenly when nodes change.',
    skills: ['partitioning', 'consistency'],
  }),
  fillEx({
    slug: 'fill-vocab-reliability', title: 'Delivery and reliability vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word or hyphenated word.',
    template: 'An outbox relay gives at-least-___ delivery. A queue hides a handed-out message for a visibility ___ until the consumer acks it. After its cooldown, an open circuit breaker moves to the ___ state and lets one trial request through.',
    blanks: [['once'], ['timeout'], ['half-open', 'half open', 'halfopen']],
    hints: ['These terms come from the queue and failure-handling lessons.'],
    explanation: 'The relay may publish an event twice, so delivery is at least once and consumers must be idempotent. The visibility timeout redelivers messages whose consumer crashed. The half-open state tests whether the dependency has recovered.',
    skills: ['reliability', 'background-jobs'],
  }),
  fillEx({
    slug: 'fill-vocab-observability', title: 'Observability vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A metric that only ever goes up, such as requests served, is a ___. A metric that holds a current value, such as queue depth, is a ___. One unit of work in a distributed trace, with a parent pointer, is a ___.',
    blanks: [['counter'], ['gauge'], ['span']],
    hints: ['These terms come from the observability module.'],
    explanation: 'Counters are summed, gauges keep their latest reading, and histograms record distributions. A trace is a tree of spans linked by `parentId`.',
    skills: ['observability'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet is one of the course's simulations with a defect, plus a symptom written the way a capacity review, a design review or an incident note would describe it: the input, what happened, and what should have happened. Read the code, trace the example through it, and click the line that **causes** the failure. Some snippets have two faulty lines; the prompt says so.

System design bugs are often one token wide: \`Math.round\` instead of \`Math.floor\` when bucketing time, \`>\` instead of \`>=\` at a lag boundary, a missing \`% length\` on a ring, or two correct lines in the wrong order. They matter because the simulation is the model you size a real system with.

### Worked example

\`\`\`js
function depthOverTime(arrivals, serviceRate) {
  let depth = 0;
  return arrivals.map((a) => {
    depth = depth + a - serviceRate;
    return depth;
  });
}
\`\`\`

Review note: "\`depthOverTime([1, 5, 0], 3)\` reports \`[-2, 0, -3]\`; the queue cannot hold negative jobs." Trace it. Tick 0: 0 + 1 - 3 = -2. A real queue would be empty (0), and tick 1 would then hold 0 + 5 - 3 = 2. The negative depth on line 4 banks idle capacity that does not exist. The fix is \`depth = Math.max(0, depth + a - serviceRate)\` on line 4.

### Common mistakes

- Clicking where the wrong number **shows up** (the \`return\`) instead of where it is **created**.
- Trusting the familiar shape of the code. Read each operator and each argument, especially at boundaries.
- In two-line bugs, picking only one of the lines that must change.
`, [
  spotEx({
    slug: 'spot-read-methods', title: 'The ratio looks too read-heavy', difficulty: 1,
    prompt: 'Capacity review: for the log `[GET, GET, POST, PUT]` the function reports `{ reads: 3, writes: 1 }`. The expected result is 2 reads and 2 writes. Click the buggy line.',
    code: code`
      const READS = new Set(['GET', 'POST']);
      function readWriteRatio(log) {
        let reads = 0, writes = 0;
        for (const req of log) {
          if (READS.has(req.method)) reads++;
          else writes++;
        }
        return { reads, writes };
      }`,
    bugLines: [1],
    hints: ['Which HTTP methods are safe reads?'],
    explanation: 'Line 1 lists POST as a read. The safe read methods are GET and HEAD, so the set should be `new Set(["GET", "HEAD"])`. The counting loop is correct; it only trusts the wrong set.',
    skills: ['debugging', 'system-design'],
  }),
  spotEx({
    slug: 'spot-peak-bucket', title: 'Peak QPS too low',
    prompt: 'Four requests arrive at 0, 400, 600 and 900 ms, all inside the first second, so peak QPS should be 4. The function returns 2. Click the buggy line.',
    code: code`
      function peakQps(timestampsMs) {
        const perSecond = new Map();
        for (const ms of timestampsMs) {
          const second = Math.round(ms / 1000);
          perSecond.set(second, (perSecond.get(second) ?? 0) + 1);
        }
        return Math.max(0, ...perSecond.values());
      }`,
    bugLines: [4],
    hints: ['Which second does 600 ms belong to?'],
    explanation: 'Line 4 rounds, so 600 and 900 ms land in second 1 while they really belong to second 0. Whole-second buckets need `Math.floor(ms / 1000)`, which puts all four requests in second 0.',
    skills: ['debugging', 'capacity-estimation'],
  }),
  spotEx({
    slug: 'spot-bandwidth-bits', title: 'Egress 8 times too small', difficulty: 1,
    prompt: 'At 1,000 QPS with 125,000-byte responses, egress should be 1,000 Mbps. The estimate says 125 Mbps, and the team nearly ordered a link that is too small. Click the buggy line.',
    code: code`
      function bandwidth({ qps, bytesPerRequest, bytesPerResponse }) {
        const ingressMbps = (qps * bytesPerRequest * 8) / 1e6;
        const egressMbps = (qps * bytesPerResponse) / 1e6;
        return { ingressMbps, egressMbps };
      }`,
    bugLines: [3],
    hints: ['Compare the two formulas.'],
    explanation: 'Line 3 forgets to multiply by 8, so it reports megabytes per second labeled as megabits. Line 2 shows the correct formula. Network links are quoted in bits.',
    skills: ['debugging', 'capacity-estimation'],
  }),
  spotEx({
    slug: 'spot-round-robin-wrap', title: 'Every fourth request goes nowhere', difficulty: 1,
    prompt: 'With servers `["a", "b", "c"]`, `next()` returns `a, b, c, undefined, a, ...`. It should return `a, b, c, a, b, ...`. Click the buggy line.',
    code: code`
      function createRoundRobin(servers) {
        let i = 0;
        return {
          next() {
            if (i > servers.length) i = 0;
            return servers[i++];
          },
        };
      }`,
    bugLines: [5],
    hints: ['What is `i` on the fourth call, and is index 3 valid?'],
    explanation: 'On the fourth call `i` is 3, which equals `servers.length`, so `3 > 3` is false and line 6 reads `servers[3]`, which is undefined. The reset must happen when `i >= servers.length`. Using `servers[i++ % servers.length]` avoids the check entirely.',
    skills: ['debugging', 'scalability'],
  }),
  spotEx({
    slug: 'spot-replica-boundary', title: 'Replica one tick behind',
    prompt: 'With `lagMs: 100`, a value written at t = 0 should be readable from the replica at t = 100. `readReplica` still returns `undefined` at t = 100 and only shows the value at t = 101. Click the buggy line.',
    code: code`
      function createReplicatedStore({ lagMs, now }) {
        const log = new Map();
        return {
          write(key, value) {
            if (!log.has(key)) log.set(key, []);
            log.get(key).push({ value, at: now() });
          },
          readReplica(key) {
            const visible = (log.get(key) ?? []).filter((v) => now() - v.at > lagMs);
            return visible.at(-1)?.value;
          },
        };
      }`,
    bugLines: [9],
    hints: ['At t = 100 the version is exactly 100 ms old.'],
    explanation: 'Line 9 uses `>`, so a version exactly `lagMs` old is still hidden. The model says the replica applies the log `lagMs` behind, so the version becomes visible at `now() - v.at >= lagMs`.',
    skills: ['debugging', 'consistency'],
  }),
  spotEx({
    slug: 'spot-cdn-key-order', title: 'The same page cached twice',
    prompt: 'The CDN hit ratio is low. `https://shop.example/p?id=1&lang=en` and `https://shop.example/p?lang=en&id=1` produce two different cache keys, although they return the same page. Click the buggy line.',
    code: code`
      function cdnCacheKey(url, ignoreParams) {
        const u = new URL(url);
        const params = [...u.searchParams].filter(([k]) => !ignoreParams.includes(k));
        const query = params.map(([k, v]) => k + '=' + v).join('&');
        return u.host + u.pathname + (query ? '?' + query : '');
      }`,
    bugLines: [3],
    hints: ['Two equivalent URLs must produce identical keys. What differs between them?'],
    explanation: 'Line 3 drops the ignored parameters but keeps the remaining ones in request order. Sorting them there (for example `.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))`) makes both URLs produce `shop.example/p?id=1&lang=en`.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-ring-no-wrap', title: 'Some keys crash the router',
    prompt: 'The ring has points 100, 200 and 300. Keys with hash 50, 150 and 300 route fine, but a key with hash 350 throws `TypeError: Cannot read properties of undefined`. It should go to the node at point 100. Click the buggy line.',
    code: code`
      function ringLookup(ring, h) {
        let lo = 0, hi = ring.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (ring[mid].point < h) lo = mid + 1;
          else hi = mid;
        }
        return ring[lo].node;
      }`,
    bugLines: [8],
    hints: ['What is `lo` after the loop when `h` is larger than every point?'],
    explanation: 'For h = 350 the search ends with `lo === ring.length` (3), and `ring[3]` is undefined. A ring wraps around: line 8 should read `ring[lo % ring.length].node`, which sends the key to the first point.',
    skills: ['debugging', 'partitioning'],
  }),
  spotEx({
    slug: 'spot-salted-read', title: 'A quarter of the likes missing',
    prompt: 'A viral post received 40 likes, written with `saltedWriteKey(key, 4, seq)` for seq 0 to 39. `saltedRead(store, key, 4)` reports 30 likes. Click the buggy line.',
    code: code`
      function saltedWriteKey(key, buckets, seq) {
        return key + '#' + (seq % buckets);
      }
      function saltedRead(store, key, buckets) {
        let total = 0;
        for (let i = 1; i < buckets; i++) total += store.get(key + '#' + i) ?? 0;
        return total;
      }`,
    bugLines: [6],
    hints: ['Which sub-key numbers does the write side produce?'],
    explanation: 'Writes use sub-keys `#0` to `#3`, 10 likes each. The read loop on line 6 starts at 1, so it skips `#0`. Starting at `i = 0` sums all four sub-keys and returns 40.',
    skills: ['debugging', 'partitioning'],
  }),
  spotEx({
    slug: 'spot-drop-oldest', title: 'The newest price disappears', difficulty: 1,
    prompt: 'A drop-oldest queue with capacity 3 receives prices 1, 2, 3, 4. It should hold `[2, 3, 4]`, but `snapshot()` returns `[1, 2, 4]`. Click the buggy line.',
    code: code`
      function createBoundedQueue(capacity) {
        const items = [];
        return {
          offer(item) {
            if (items.length === capacity) items.pop();
            items.push(item);
          },
          take: () => items.shift(),
          snapshot: () => [...items],
        };
      }`,
    bugLines: [5],
    hints: ['In a FIFO array, where is the oldest item?'],
    explanation: 'Line 5 calls `pop`, which removes the newest item (3) at the back. The oldest item is at the front, so drop-oldest needs `items.shift()` before pushing the new item.',
    skills: ['debugging', 'background-jobs'],
  }),
  spotEx({
    slug: 'spot-visibility-delete', title: 'A crashed job is lost', difficulty: 2,
    prompt: 'With `visibilityMs: 30000`, a worker receives job `j1` at t = 0 and crashes without acking. At t = 30001 the job should be visible again, but `receive()` returns `null` and the job is gone. Click the buggy line.',
    code: code`
      function createVisibilityQueue({ visibilityMs, now }) {
        const msgs = [];
        return {
          send(id, body) { msgs.push({ id, body, visibleAt: 0 }); },
          receive() {
            const m = msgs.find((x) => x.visibleAt <= now());
            if (!m) return null;
            msgs.splice(msgs.indexOf(m), 1);
            return m;
          },
          ack(id) {
            const i = msgs.findIndex((x) => x.id === id);
            if (i >= 0) msgs.splice(i, 1);
          },
        };
      }`,
    bugLines: [8],
    hints: ['Which method is supposed to remove a message for good?'],
    explanation: 'Line 8 deletes the message when it is handed out, so only an ack-free crash is needed to lose it. A visibility queue **hides** it instead: `m.visibleAt = now() + visibilityMs`. Only `ack` removes it, and an unacked message reappears after the timeout.',
    skills: ['debugging', 'background-jobs'],
  }),
  spotEx({
    slug: 'spot-relay-order', title: 'An event that never arrives', difficulty: 2,
    prompt: 'The broker rejected outbox row 7 with a network error and the relay crashed. After the restart, row 7 is never published, so the warehouse never hears about that order. **Two lines** are at fault. Click both.',
    code: code`
      async function relayOutbox(db, publish) {
        const rows = db.prepare('SELECT id, event FROM outbox WHERE sent = 0 ORDER BY id').all();
        for (const row of rows) {
          db.prepare('UPDATE outbox SET sent = 1 WHERE id = ?').run(row.id);
          await publish(JSON.parse(row.event));
        }
        return rows.length;
      }`,
    bugLines: [4, 5],
    hints: ['What state is row 7 in when `publish` throws?'],
    explanation: 'Lines 4 and 5 are in the wrong order: the row is marked sent before the publish that failed, so the next run skips it. Publish first, then mark it sent. A crash between them then causes a duplicate, which idempotent consumers handle, instead of a lost event.',
    skills: ['debugging', 'background-jobs'],
  }),
  spotEx({
    slug: 'spot-consumer-order', title: 'A credit skipped as a duplicate', difficulty: 2,
    prompt: 'The first delivery of message `m1` fails because the wallet handler times out. The broker redelivers `m1`, and the consumer returns `"duplicate"`, so the wallet is never credited. **Two lines** are at fault. Click both.',
    code: code`
      function makeConsumer(handler) {
        const processed = new Set();
        return (msg) => {
          if (processed.has(msg.id)) return 'duplicate';
          processed.add(msg.id);
          handler(msg);
          return 'applied';
        };
      }`,
    bugLines: [5, 6],
    hints: ['When is it safe to say a message was processed?'],
    explanation: 'Lines 5 and 6 are swapped: the id is recorded before the handler runs, so a handler that throws still leaves the id marked as processed. Run the handler first and record the id after it succeeds. In production, record it in the same transaction as the effect.',
    skills: ['debugging', 'idempotency'],
  }),
  spotEx({
    slug: 'spot-retry-4xx', title: 'Validation errors retried',
    prompt: 'Logs show every `400 Bad Request` from the inventory API retried three times, tripling the load from broken clients. A 503, 429 or `ECONNRESET` should be retried; a 400 should fail at once. Click the buggy line.',
    code: code`
      function isRetryable(err) {
        if (err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT') return true;
        if (err.status === 429) return true;
        return err.status >= 400;
      }`,
    bugLines: [4],
    hints: ['Which status codes can succeed on a later attempt?'],
    explanation: 'Line 4 treats every 4xx as retryable. A 400 fails the same way forever. Only server errors (`>= 500`) and the explicit 429 handled on line 3 are worth retrying.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-breaker-inverted', title: 'The breaker blocks at the wrong time', difficulty: 2,
    prompt: 'Threshold 3, cooldown 1000 ms. After three failures at t = 0, `canCall()` at t = 10 returns `true` (calls keep hammering the dead dependency), and at t = 1000 it returns `false` (no trial request is ever let through). Click the buggy line.',
    code: code`
      function createBreaker({ threshold, cooldownMs, now }) {
        let failures = 0, openedAt = null;
        return {
          canCall() {
            if (openedAt === null) return true;
            return now() - openedAt < cooldownMs;
          },
          record(ok) {
            if (ok) { failures = 0; openedAt = null; return; }
            failures++;
            if (failures >= threshold) openedAt = now();
          },
        };
      }`,
    bugLines: [6],
    hints: ['While the breaker is open and the cooldown is running, should calls go through?'],
    explanation: 'Line 6 has the comparison inverted. During the cooldown the breaker is open and must block calls; once the cooldown has passed it is half-open and lets a trial through. The line should be `return now() - openedAt >= cooldownMs;`.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-parallel-availability', title: 'Redundancy makes it worse?', difficulty: 1,
    prompt: 'Two redundant app servers at 99% each should give 99.99% availability. `parallelAvailability([0.99, 0.99])` returns about 0.0199. Click the buggy line.',
    code: code`
      function parallelAvailability(parts) {
        return 1 - parts.reduce((p, a) => p * a, 1);
      }`,
    bugLines: [2],
    hints: ['In parallel, the group fails only if every part fails. What is each part\'s chance of failing?'],
    explanation: 'Line 2 multiplies the availabilities and subtracts from 1, which is the chance that at least one part is down. Redundancy needs the product of the failure chances: `1 - parts.reduce((p, a) => p * (1 - a), 1)`, which is 1 - 0.01 x 0.01 = 0.9999.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-percentile-string-sort', title: 'The max latency is 9 ms?', difficulty: 1,
    prompt: 'For latencies `[9, 20, 100]`, `percentile(values, 100)` should return 100 ms. It returns 9. Click the buggy line.',
    code: code`
      function percentile(values, p) {
        if (values.length === 0) return null;
        const sorted = [...values].sort();
        const rank = Math.max(1, Math.ceil((p * sorted.length) / 100));
        return sorted[rank - 1];
      }`,
    bugLines: [3],
    hints: ['How does `sort()` compare numbers without a comparator?'],
    explanation: 'Without a comparator, `sort` compares values as strings, giving `[100, 20, 9]`. Line 3 needs `.sort((a, b) => a - b)`. Copying with the spread was correct: it keeps the caller\'s array unchanged.',
    skills: ['debugging', 'observability'],
  }),
  spotEx({
    slug: 'spot-self-time-sum', title: 'Negative self time', difficulty: 2,
    prompt: 'A handler span runs 0-100 ms with two parallel children at 10-90 and 20-80. Its self time should be 20 ms (the children together cover 10-90). `selfTime` returns -40. Click the buggy line.',
    code: code`
      function selfTime(span, children) {
        const duration = span.end - span.start;
        const childTotal = children.reduce((sum, c) => sum + (c.end - c.start), 0);
        return duration - childTotal;
      }`,
    bugLines: [3],
    hints: ['The children overlap. What should be subtracted: the sum of their durations, or the time they cover?'],
    explanation: 'Line 3 sums the durations (80 + 60 = 140), counting the overlap twice. Self time subtracts the **union** of the child intervals, which you get by merging overlapping intervals first: 10-90 covers 80 ms, so 100 - 80 = 20.',
    skills: ['debugging', 'observability'],
  }),
  spotEx({
    slug: 'spot-critical-longest', title: 'Optimizing the wrong span', difficulty: 2,
    prompt: 'A 300 ms request has two parallel children: `cache` from 0 to 200 ms and `search` from 150 to 300 ms. The critical path should be `["request", "search"]`, but the function returns `["request", "cache"]`, and the team spent a week speeding up the cache. Click the buggy line.',
    code: code`
      function criticalPath(node) {
        let current = node;
        const path = [current.name];
        while (current.children.length > 0) {
          current = current.children.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a));
          path.push(current.name);
        }
        return path;
      }`,
    bugLines: [5],
    hints: ['Which child kept the parent from finishing earlier?'],
    explanation: 'Line 5 follows the child with the longest duration. The parent could not end before its last child ended, so the walk must follow the child that **finished last**: `b.end > a.end ? b : a`. Here that is `search`, which ends at 300 ms.',
    skills: ['debugging', 'observability'],
  }),
  spotEx({
    slug: 'spot-multiwindow-or', title: 'Paged after the incident ended', difficulty: 2,
    prompt: 'SLO 99.9%, factor 10. In the last hour 1.44% of requests failed (burn rate 14.4), but the last 5 minutes are back to 0.1% (burn rate 1). The on-call engineer was paged anyway, for a problem that had already stopped. Click the buggy line.',
    code: code`
      function burnRateAlert({ long, short }, slo, factor) {
        const allowed = 1 - slo;
        const longBurn = long.errors / long.total / allowed;
        const shortBurn = short.errors / short.total / allowed;
        return longBurn >= factor || shortBurn >= factor;
      }`,
    bugLines: [5],
    hints: ['What does each window prove? Should one of them be enough?'],
    explanation: 'Line 5 pages when **either** window burns fast. A multi-window rule pages only when **both** do: the long window proves the problem is big enough to matter, and the short window proves it is still happening. Use `&&`.',
    skills: ['debugging', 'observability'],
  }),
  spotEx({
    slug: 'spot-storage-peak', title: 'Storage estimate three times too big',
    prompt: 'Inputs: 1,000,000 writes per day, 1,000 bytes each, 1 year, replication 3, peak factor 3. Total storage should be 1.095 TB (1.095e12 bytes). The estimate says 3.285 TB. Click the buggy line.',
    code: code`
      function storageGrowth({ writesPerDay, bytesPerWrite, years, replication, peakFactor }) {
        const raw = writesPerDay * bytesPerWrite * 365 * years;
        const total = raw * replication * peakFactor;
        return { raw, total };
      }`,
    bugLines: [3],
    hints: ['Does a busy lunchtime change how many bytes are stored by the end of the year?'],
    explanation: 'Line 3 multiplies by the peak factor. Storage grows with the total number of writes, not with the peak rate, so the peak factor belongs in QPS and bandwidth estimates only. Without it the total is 365e9 x 3 = 1.095e12 bytes.',
    skills: ['debugging', 'capacity-estimation'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a symptom and the pattern that fixes it, a component and its purpose, an estimate and its formula. System design is largely pattern recognition. When a review says "the primary is at 85% CPU from reads", you want "replicas and a cache tier" to come to mind at once, and you want to tell it apart from "one product is hot", which needs a different fix.

### Worked example

Match each problem with a read-scaling tool: *a user does not see their own edit* goes with **read-your-writes routing**, *the same product page is read 1,000 times per second* goes with **a cache tier**, and *users on every continent download the same images* goes with **a CDN**.

Place the pairs you are sure of first. For the rest, ask what each right-hand item actually changes: which requests it takes away from which component.

### Common mistakes

- Matching on a shared word instead of the mechanism. "Cache" appears in several rows with different jobs.
- Guessing early. Place the certain pairs first, then reason about what is left.
- Not reading the whole right-hand column before starting.
`, [
  matchEx({
    slug: 'match-latency-orders', title: 'Latency numbers', difficulty: 1,
    prompt: 'Match each operation with its rough latency.',
    pairs: [['read 1 KB from main memory', 'about 100 nanoseconds'], ['SATA SSD random read', 'about 100 microseconds'], ['round trip inside one data center', 'about half a millisecond'], ['local NVMe SSD read', 'about 10 to 20 microseconds'], ['spinning-disk (HDD) seek', 'about 10 milliseconds'], ['round trip California to Europe', 'about 150 milliseconds']],
    explanation: 'Each step is roughly an order of magnitude or more. Network hops and disks dominate latency budgets, so a design is judged first by how many sequential hops it makes.',
    skills: ['capacity-estimation'],
  }),
  matchEx({
    slug: 'match-estimate-formulas', title: 'Estimate to formula', difficulty: 1,
    prompt: 'Match each estimate with the formula that computes it.',
    pairs: [['average QPS', 'daily actions / 86,400'], ['storage', 'writes x bytes x days x replicas'], ['bandwidth in bits', 'QPS x bytes per response x 8'], ['fan-out on write cost', 'posts x followers per post'], ['servers needed', 'ceil(peak QPS / usable QPS per server)'], ['peak QPS', 'average QPS x peak factor']],
    explanation: 'These six formulas cover most back-of-envelope estimates. Note which inputs each one leaves out: storage has no peak factor, and server counts round up.',
    skills: ['capacity-estimation'],
  }),
  matchEx({
    slug: 'match-lb-strategy', title: 'Workload to balancing strategy', difficulty: 1,
    prompt: 'Match each situation with the load-balancing strategy that fits it best.',
    pairs: [['requests all cost about the same', 'round robin'], ['slow reports mixed with fast lookups', 'least connections'], ['big and small machines in one pool', 'weighted round robin'], ['5% of traffic to a canary build', 'weights of 95 and 5'], ['legacy app keeps carts in instance memory', 'sticky sessions by hashing']],
    explanation: 'Round robin assumes equal costs; least connections adapts to uneven durations; weights express machine size or a traffic split. Sticky sessions work around in-memory state rather than fixing it.',
    skills: ['scalability'],
  }),
  matchEx({
    slug: 'match-read-tools', title: 'Read problem to tool', difficulty: 2,
    prompt: 'Match each read-path problem with the tool that addresses it.',
    pairs: [['primary at 85% CPU from reads', 'add read replicas'], ['one product page read 1,000 times a second', 'shared cache tier'], ['the same images downloaded worldwide', 'CDN edge caching'], ['user does not see their own edit', 'read-your-writes routing'], ['slow reader fills the cache after a newer write', 'versioned cache fills'], ['one tracking id per cache entry', 'drop utm parameters from the key']],
    hints: ['Ask which component each tool takes load away from, or which stale result it prevents.'],
    explanation: 'Replicas and caches take read load off the primary, a CDN moves responses close to users, and read-your-writes, versioned fills and key normalization fix the correctness and efficiency problems those layers introduce.',
    skills: ['caching', 'consistency'],
  }),
  matchEx({
    slug: 'match-partitioning', title: 'Partitioning scheme to property', difficulty: 2,
    prompt: 'Match each partitioning technique with its defining property.',
    pairs: [['range partitioning', 'range scans touch one or two shards'], ['hash partitioning', 'even spread, but range queries ask every shard'], ['hash mod N', 'about 80% of keys move from 4 to 5 nodes'], ['consistent hashing', 'a new node takes about 1/N of the keys'], ['virtual nodes', 'many points per node even out segments'], ['rendezvous hashing', 'every node bids and the highest bid wins']],
    explanation: 'Range and hash partitioning trade scan locality for even spread. Consistent hashing, virtual nodes and rendezvous hashing all aim at the same goal: moving few keys when the cluster changes size.',
    skills: ['partitioning'],
  }),
  matchEx({
    slug: 'match-data-model', title: 'Data-model choice to cost', difficulty: 2,
    prompt: 'Match each data-model choice with the cost or trade-off it brings.',
    pairs: [['salted sub-keys for a hot counter', 'every read gathers all sub-keys'], ['local secondary index', 'queries by that field ask every shard'], ['global secondary index', 'an extra index write on every insert'], ['denormalized author name in posts', 'a rename rewrites many rows'], ['key-value store', 'no transactions across several keys'], ['relational database', 'harder to spread writes across machines']],
    explanation: 'Every choice moves cost somewhere. Name where it goes before you choose: to reads, to writes, to renames, or to lost transactional guarantees.',
    skills: ['partitioning', 'schema-design'],
  }),
  matchEx({
    slug: 'match-queue-policy', title: 'Full-queue policy to workload', difficulty: 2,
    prompt: 'Match each workload with the right behavior when its bounded queue is full.',
    pairs: [['payment capture jobs', 'reject and let the producer retry'], ['live stock price updates', 'drop the oldest item'], ['an in-process file stream', 'pause the producer until there is room'], ['public HTTP clients', 'respond 429 with Retry-After'], ['dashboard metric samples', 'keep only the latest values']],
    explanation: 'Losing a payment is unacceptable, so the producer must hear about the rejection. Prices and metrics are only useful fresh, so old ones can go. Blocking is natural in-process, and over a network it becomes a 429 the client can retry.',
    skills: ['background-jobs'],
  }),
  matchEx({
    slug: 'match-delivery-failures', title: 'Delivery failure to mitigation', difficulty: 2,
    prompt: 'Match each delivery failure with the mitigation from the course.',
    pairs: [['crash between saving an order and publishing its event', 'transactional outbox'], ['relay publishes, then crashes before marking the row', 'idempotent consumer'], ['worker crashes halfway through a job', 'visibility timeout with acks'], ['effect applied, id remembered in a separate write', 'record the id in the same transaction'], ['celebrity post to 20 million followers', 'pull celebrity posts at read time']],
    hints: ['Several of these are about duplicates, and each fix addresses a different place a duplicate or loss can occur.'],
    explanation: 'The outbox removes the dual write, idempotent consumers absorb at-least-once duplicates, visibility timeouts recover crashed jobs, and one transaction keeps "applied" and "remembered" in step. The hybrid feed avoids the celebrity write storm.',
    skills: ['background-jobs', 'idempotency'],
  }),
  matchEx({
    slug: 'match-reliability-patterns', title: 'Symptom to reliability pattern', difficulty: 2,
    prompt: 'Match each symptom with the reliability pattern that prevents it.',
    pairs: [['threads stuck waiting on a hung dependency', 'timeout'], ['10,000 clients retry at the same instant', 'jitter'], ['retries double the load during an outage', 'retry budget'], ['calls keep hitting a dependency that is down', 'circuit breaker'], ['a slow payment provider starves search', 'bulkhead'], ['the dependency is down but old data is fine', 'serve stale data']],
    explanation: 'Each pattern is a small rule aimed at one failure mode. Together they keep one sick dependency from taking down the rest of the system.',
    skills: ['reliability'],
  }),
  matchEx({
    slug: 'match-slo-terms', title: 'SLO vocabulary and numbers', difficulty: 2,
    prompt: 'Match each term or calculation with its meaning or value.',
    pairs: [['SLI', 'measured fraction of good requests'], ['SLO', 'target for an SLI over a window'], ['error budget', 'failures the SLO still allows'], ['burn rate', 'observed error rate over allowed rate'], ['99.9% over 30 days', '43.2 minutes of downtime'], ['99.99% over 30 days', '4.32 minutes of downtime']],
    explanation: 'An SLI is a measurement, an SLO a target, and the error budget the gap between 100% and the target. Each extra nine divides the allowed downtime by ten.',
    skills: ['reliability', 'observability'],
  }),
  matchEx({
    slug: 'match-telemetry', title: 'Telemetry type to example', difficulty: 1,
    prompt: 'Match each kind of telemetry with an example of it.',
    pairs: [['counter', 'total requests served'], ['gauge', 'current queue depth'], ['histogram', 'latency counts per bucket'], ['structured log', 'one JSON object per event'], ['span', 'one unit of work with a parent id'], ['percentile', 'the p99 latency of a route']],
    explanation: 'Counters are summed, gauges keep their latest reading, and histograms keep distributions. Logs record individual events, spans record the path of one request, and percentiles summarize the tail.',
    skills: ['observability'],
  }),
  matchEx({
    slug: 'match-alert-rules', title: 'Alerting problem to rule', difficulty: 2,
    prompt: 'Match each alerting problem with the rule that fixes it.',
    pairs: [['one noisy minute pages the on-call', 'require N consecutive bad windows'], ['errors jump 300% but stay under the threshold', 'rate-of-change rule'], ['page only when the SLO is at real risk', 'multi-window burn-rate rule'], ['the same alert notifies every minute', 'dedupe with a quiet period'], ['pages for 80% CPU while users are fine', 'alert on user-facing symptoms']],
    explanation: 'Good alerts are sustained, relative where needed, tied to the SLO, deduplicated, and based on symptoms users feel rather than internal causes.',
    skills: ['observability'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active. At each checkpoint, **predict the next step before you reveal it**.

The examples here walk through the decisions this course trains: turning a vague requirement into a target, a complete back-of-envelope estimate, routing reads around replication lag, resharding, splitting a hot key, sizing a queue, making delivery reliable, stopping a retry storm, composing availability, reading a burn rate, and reading percentiles and traces.

### Worked example

How to work each one:

1. Read the goal and the step.
2. Answer the checkpoint: what should the next step show? Use the numbers given, and do the arithmetic roughly before choosing.
3. Lock in your answer, then compare it with the next step. If you were wrong, find the sentence that explains why before you continue.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you will not learn much from the example.
- Doing exact arithmetic when an order of magnitude decides the question. Round first (a day is about 10^5 seconds), then check.
- Treating design steps as opinion. Each checkpoint has a reason grounded in a number or a failure scenario.
`, [
  stepsEx({
    slug: 'worked-requirements', title: 'From wishes to targets', difficulty: 1,
    prompt: 'Goal: review a photo-sharing requirements list: (1) users upload photos, (2) followers see new photos, (3) the app must be fast, (4) it must be reliable, (5) photos are kept forever.',
    steps: [
      { text: 'Sort the list first. Uploading and seeing photos say *what* the system does.',
        question: 'Which items are functional requirements?', options: ['1 and 2', '3 and 4', '1, 2 and 5'], answer: 0 },
      { text: 'Items 1 and 2 are functional. Items 3, 4 and 5 are about *how well*, so they are non-functional, but "fast" and "reliable" carry no number.',
        question: 'Which rewrite of "fast" can you test?', options: ['"Feels snappy on mobile"', '"p99 feed load under 300 ms at peak"'], answer: 1 },
      { text: 'A target names a percentile, a threshold and a condition. "Reliable" becomes "99.9% of feed requests succeed over 30 days". Next, measure the traffic shape: a day of logs shows 50 million feed views and 500,000 uploads.',
        question: 'What read/write ratio is that, and where does it point?', options: ['100:1, toward caches and replicas', '1:100, toward partitioning and queues'], answer: 0 },
      { text: 'At 100 reads per write the system is read-heavy, so the design will lean on caches, replicas and a CDN for the photos. "Kept forever" also becomes a number for the storage estimate, for example 10 years with 3 replicas.' },
    ],
    hints: ['A requirement you cannot test is a wish.'],
    explanation: 'Functional requirements say what the system does; non-functional ones need numbers before they can guide sizing. The read/write ratio then points to the main scaling tools.',
    skills: ['system-design'],
  }),
  stepsEx({
    slug: 'worked-full-estimate', title: 'A complete back-of-envelope estimate',
    prompt: 'Goal: estimate a service with 20 million DAU, 2 writes and 50 reads per user per day, a peak factor of 3, 1 KB per write, 5 years of retention and 3 replicas.',
    steps: [
      { text: 'Writes per day: 20M x 2 = 40 million. Divide by 86,400 seconds.',
        question: 'About how many writes per second on average?', options: ['About 46', 'About 463', 'About 4,630'], answer: 1 },
      { text: '40,000,000 / 86,400 = 463 writes/s on average (rounded up), and about 1,389 at a peak factor of 3. Reads: 20M x 50 = 1 billion per day.',
        question: 'About how many reads per second at peak?', options: ['About 11,600', 'About 34,700', 'About 104,000'], answer: 1 },
      { text: '1,000,000,000 / 86,400 = 11,575 reads/s on average, and x 3 = about 34,723 at peak. The read/write ratio is 25:1, so reads deserve caching. Now storage: 40 million writes x 1 KB = 40 GB per day.',
        question: 'Total storage over 5 years with 3 replicas?', options: ['About 73 TB', 'About 219 TB', 'About 657 TB'], answer: 1 },
      { text: '40 GB x 365 x 5 = 73 TB of raw data, and x 3 replicas = **219 TB**. The peak factor stays out of storage. Summary: about 1,400 writes/s and 35,000 reads/s at peak, 219 TB over five years. Reads need a cache tier and replicas; writes still fit on one primary for now.' },
    ],
    hints: ['A day is about 10^5 seconds, which gives a quick sanity check.'],
    explanation: 'QPS comes from daily volume divided by 86,400 and scaled by the peak factor. Storage comes from daily volume times days times replicas, without a peak factor. The summary numbers decide which components the design needs.',
    skills: ['capacity-estimation'],
  }),
  stepsEx({
    slug: 'worked-read-your-writes', title: 'The vanishing profile edit',
    prompt: 'Goal: fix "I changed my display name, the page still shows the old one, and a refresh a second later shows the new one." Reads go to replicas with about 100 ms of lag.',
    steps: [
      { text: 'The write succeeded on the primary. The redirect after saving reads the profile 30 ms later.',
        question: 'Where does that read go, and what does it see?', options: ['The primary, the new name', 'A replica, the old name'], answer: 1 },
      { text: 'The replica has not applied the write yet, because 30 ms is less than the 100 ms lag. Routing **all** reads to the primary would fix it.',
        question: 'Why is routing all reads to the primary a bad fix?', options: ['It removes the read capacity the replicas exist for', 'The primary may return stale data'], answer: 0 },
      { text: 'Instead, use **read-your-writes** routing: remember when each user last wrote, and send that user\'s reads to the primary for a window after it.',
        question: 'Which window makes sense with 100 ms typical lag?', options: ['10 ms', 'A few seconds, comfortably above the normal lag'], answer: 1 },
      { text: 'A window of a few seconds covers lag spikes while sending only recent writers to the primary. Everyone else keeps reading replicas. Also check the cache: if a miss right after the write fills the cache from the lagging replica, the stale name is cached for a whole TTL.' },
    ],
    hints: ['Who needs to see this write right away?'],
    explanation: 'Replication lag is expected. Read-your-writes routing gives the writer a consistent view without moving everyone\'s reads to the primary, and the cache fill path needs the same care.',
    skills: ['consistency'],
  }),
  stepsEx({
    slug: 'worked-resharding', title: 'Growing a cache cluster',
    prompt: 'Goal: grow a cache cluster from 4 to 5 nodes. Keys are routed with `fnv1a(key) % N` today.',
    steps: [
      { text: 'A key stays put only if `h % 4 === h % 5`. Over any run of 20 consecutive hash values, that is true only for h % 20 in 0, 1, 2 and 3.',
        question: 'What fraction of keys move?', options: ['About 20%', 'About 50%', 'About 80%'], answer: 2 },
      { text: '4 of every 20 hashes stay, so about **80%** of keys move. In a cache, that means an 80% miss storm hitting the database at once.',
        question: 'With consistent hashing and virtual nodes, about what fraction moves when the fifth node joins?', options: ['About 20%', 'About 80%'], answer: 0 },
      { text: 'The new node takes over only the ring segments just before its points, about 1/5 of the keys. With many virtual nodes per node, those keys come evenly from all four old nodes.',
        question: 'What happens to a key whose hash is larger than every point on the ring?', options: ['It has no node', 'It wraps around to the first point'], answer: 1 },
      { text: 'The ring wraps: `ring[lo % ring.length]`. The plan: build a ring with about 100 virtual nodes per node, look keys up with a lower-bound binary search, and expect about 20% of keys to move per added node.' },
    ],
    hints: ['Try a few hash values by hand: 0 to 7.'],
    explanation: 'Mod-N routing remaps most keys whenever N changes. Consistent hashing moves about 1/N, which keeps a cache warm and limits data movement during growth.',
    skills: ['partitioning'],
  }),
  stepsEx({
    slug: 'worked-hot-key', title: 'Splitting a viral counter',
    prompt: 'Goal: a request log shows `like:post:7` receiving 30% of all writes to a 16-shard counter store. Fix the hot shard.',
    steps: [
      { text: 'Hashing places keys evenly, but this one key carries 30% of the traffic.',
        question: 'Would adding more shards help?', options: ['Yes, load spreads automatically', 'No, one key always lives on exactly one shard'], answer: 1 },
      { text: 'One key maps to one shard however many there are. So split the key: write to `like:post:7#0` ... `like:post:7#7`, choosing the sub-key with `seq % 8`.',
        question: 'What must a read of the like count do now?', options: ['Read sub-key #0', 'Read all 8 sub-keys and sum them'], answer: 1 },
      { text: 'Each sub-key holds part of the count, so reads gather all 8. That costs 8 reads per view.',
        question: 'Views far outnumber likes. How do you keep reads cheap?', options: ['Cache the summed count for a few seconds', 'Go back to one key'], answer: 0 },
      { text: 'A short-TTL cache in front of the summed count serves the views. Apply salting only to keys the log shows as hot; salting every key would multiply reads for no gain.' },
    ],
    hints: ['Even spread of keys is not even spread of traffic.'],
    explanation: 'A hot key is fixed by spreading its writes over salted sub-keys and paying for it on reads, which a short cache then absorbs. Measure first, and salt only the keys that are actually hot.',
    skills: ['partitioning'],
  }),
  stepsEx({
    slug: 'worked-queue-sizing', title: 'Sizing consumers and drain time',
    prompt: 'Goal: an email queue receives 200 jobs per second; each takes 50 ms of worker time. Size the consumers at 70% target utilization, then work out the drain time after an outage leaves 36,000 jobs queued.',
    steps: [
      { text: 'Little\'s law: busy consumers = arrival rate x time per job = 200/s x 0.05 s.',
        question: 'How many consumers are busy on average?', options: ['4', '10', '40'], answer: 1 },
      { text: '10 consumers are busy on average. Running them at 100% would make any burst grow the queue, so divide by the 70% target: 10 / 0.7 = 14.3.',
        question: 'How many consumers do you run?', options: ['14', '15'], answer: 1 },
      { text: 'Round up to **15**. Each consumer finishes 1000 / 50 = 20 jobs per second, so together they do 300 per second, while 200 per second keep arriving.',
        question: 'How long does a 36,000-job backlog take to drain?', options: ['120 seconds', '180 seconds', '360 seconds'], answer: 2 },
      { text: 'The backlog shrinks by 300 - 200 = 100 jobs per second, so it takes 36,000 / 100 = **360 seconds**. If six minutes of delay is too long, add consumers temporarily: with 25 consumers (500/s) the drain takes 120 seconds.' },
    ],
    hints: ['Drain speed is service rate minus arrival rate, not the service rate alone.'],
    explanation: 'Little\'s law gives the average busy consumers, utilization headroom gives the fleet size, and the net drain rate (service minus arrivals) gives the recovery time after an outage.',
    skills: ['capacity-estimation', 'background-jobs'],
  }),
  stepsEx({
    slug: 'worked-reliable-delivery', title: 'Making order events reliable',
    prompt: 'Goal: a handler runs `await db.insert(order)` and then `await broker.publish(orderPlaced)`. Some orders never get a confirmation email. Make delivery reliable.',
    steps: [
      { text: 'The process can crash between the two calls.',
        question: 'What is the state after such a crash?', options: ['No order and no event', 'An order exists, but no event was published'], answer: 1 },
      { text: 'That is the dual-write problem: no transaction spans a database and a broker. The fix is to write the event as an `outbox` row in the same transaction as the order, and let a relay publish it.',
        question: 'The relay publishes row 42 and crashes before marking it sent. What happens after the restart?', options: ['Row 42 is lost', 'Row 42 is published again'], answer: 1 },
      { text: 'The row is still unsent, so it is published a second time. The outbox gives **at-least-once** delivery.',
        question: 'How should the email consumer handle that duplicate?', options: ['Trust the broker\'s exactly-once setting', 'Skip message ids it already recorded, recorded together with the effect'], answer: 1 },
      { text: 'An idempotent consumer records each processed id together with its effect and skips repeats. Now crashes on either side cause at most a skipped duplicate, never a lost or doubled email.' },
    ],
    hints: ['List every place the process can crash.'],
    explanation: 'The outbox turns two writes into one transaction, the relay makes delivery at-least-once, and idempotent consumers turn at-least-once into an exactly-once effect.',
    skills: ['background-jobs', 'idempotency'],
  }),
  stepsEx({
    slug: 'worked-retry-storm', title: 'Untangling a retry storm',
    prompt: 'Goal: the payment provider slowed from 300 ms to 20 s for ten minutes and the whole shop went down. The browser, the gateway and the checkout service each retry failures 3 times with no jitter and no timeout.',
    steps: [
      { text: 'Count the worst case for one click. Each layer makes up to 4 attempts (1 + 3 retries).',
        question: 'How many calls can reach the provider from one click?', options: ['12', '64'], answer: 1 },
      { text: '4 x 4 x 4 = **64**. Retry at **one** layer only (the checkout service), and give the other layers timeouts.',
        question: 'Why did search and product pages go down too?', options: ['They share the worker pool, which filled with hung payment calls', 'They call the payment provider'], answer: 0 },
      { text: 'Without timeouts, every slot waited 20 s on payments, so nothing was left for other routes. Add a timeout below the client\'s own, and a **bulkhead**: a separate concurrency limit for payment calls.',
        question: 'What stops retries from piling onto a provider that is clearly down?', options: ['A circuit breaker plus a retry budget', 'Longer timeouts'], answer: 0 },
      { text: 'The breaker opens after consecutive failures and blocks calls for a cooldown; the retry budget caps retries at a fraction of normal traffic. Add **jitter** to the remaining retries. Result: one slow dependency degrades checkout only, and the rest of the shop stays up.' },
    ],
    hints: ['Look for multiplication across layers and for shared resources.'],
    explanation: 'Retries at several layers multiply load, missing timeouts let a slow dependency consume shared capacity, and breakers, budgets and jitter keep retries from making an outage worse.',
    skills: ['reliability'],
  }),
  stepsEx({
    slug: 'worked-availability', title: 'Where to add redundancy',
    prompt: 'Goal: a request path is a load balancer (99.99%), two app servers in parallel (99% each) and one database (99.95%). Estimate the downtime per 30-day month and pick the best improvement.',
    steps: [
      { text: 'The app tier fails only if both servers fail: 1 - 0.01 x 0.01.',
        question: 'What is the app tier\'s availability?', options: ['98.01%', '99%', '99.99%'], answer: 2 },
      { text: 'The tier is 99.99%. The path needs all three parts, so multiply: 0.9999 x 0.9999 x 0.9995.',
        question: 'About how much downtime per 30-day month?', options: ['About 4 minutes', 'About 30 minutes', 'About 5 hours'], answer: 1 },
      { text: 'The product is about 0.99930, and (1 - 0.99930) x 43,200 minutes is about **30 minutes**. Two options: a third app server, or a database replica with failover.',
        question: 'Which improvement helps more?', options: ['A third app server', 'A database replica with failover'], answer: 1 },
      { text: 'A third app server lifts the tier to 99.9999%, and the path to about 99.940% (about 26 minutes). A database pair at 99.95% each is 99.999975%, and the path rises to about 99.980% (about **8.7 minutes**). The weakest non-redundant part dominates, so redundancy belongs there, assuming the replicas really fail independently.' },
    ],
    hints: ['In series, multiply availabilities. In parallel, multiply failure chances.'],
    explanation: 'Composing availability shows where the downtime comes from. The single database dominates, so a replica with failover cuts downtime far more than another app server would.',
    skills: ['reliability', 'system-design'],
  }),
  stepsEx({
    slug: 'worked-burn-rate', title: 'Should this page someone?',
    prompt: 'Goal: the payments API has a 99.9% availability SLO over 30 days. In the last hour 1.44% of requests failed; in the last 5 minutes 0.1% failed. The paging rule needs a burn rate of at least 10 in both windows.',
    steps: [
      { text: 'The SLO allows 0.1% of requests to fail. Burn rate = observed error rate / allowed error rate.',
        question: 'What is the one-hour burn rate?', options: ['1.44', '14.4', '144'], answer: 1 },
      { text: '1.44% / 0.1% = **14.4**. At that pace the 30-day budget would be gone in 30 / 14.4, about 2 days.',
        question: 'What is the 5-minute burn rate?', options: ['1', '10'], answer: 0 },
      { text: '0.1% / 0.1% = 1: the last five minutes spend budget exactly at the sustainable rate.',
        question: 'Does the multi-window rule page?', options: ['Yes, the hour burned at 14.4', 'No, the short window shows it already stopped'], answer: 1 },
      { text: 'No page. The long window proves the problem was big enough to matter; the short window proves it is no longer happening. The burned budget still shows on the SLO dashboard and in the weekly review, where the team decides whether reliability work comes first.' },
    ],
    hints: ['Burn rate compares the error rate with what the SLO allows.'],
    explanation: 'Burn rate turns an error percentage into "how fast are we spending the budget". Requiring both windows to burn fast pages for real, ongoing problems and ignores ones that already ended.',
    skills: ['observability', 'reliability'],
  }),
  stepsEx({
    slug: 'worked-percentiles', title: 'What the average hides', difficulty: 1,
    prompt: 'Goal: summarize ten checkout latencies in ms: `[12, 15, 11, 14, 13, 12, 16, 11, 13, 900]` using nearest rank (rank = ceil(p x n / 100)).',
    steps: [
      { text: 'Start with the mean: the sum is 1,017 ms over 10 requests.',
        question: 'What is the mean?', options: ['About 13 ms', 'About 102 ms', 'About 900 ms'], answer: 1 },
      { text: 'The mean is 101.7 ms, which describes no real request. Sort a copy: `[11, 11, 12, 12, 13, 13, 14, 15, 16, 900]`. For p50 the rank is ceil(50 x 10 / 100) = 5.',
        question: 'What is p50?', options: ['12 ms', '13 ms', '14 ms'], answer: 1 },
      { text: 'The 5th value is **13 ms**: the typical request is fast. For p99 the rank is ceil(99 x 10 / 100) = ceil(9.9) = 10.',
        question: 'What is p99?', options: ['16 ms', '900 ms'], answer: 1 },
      { text: 'p99 is **900 ms**, the tail users actually complain about. Report p50, p95/p99 and the max, never the mean alone. And if you have several servers, merge their samples before computing percentiles rather than averaging each server\'s p99.' },
    ],
    hints: ['Ranks are 1-based and rounded up.'],
    explanation: 'One slow outlier pulls the mean far from every real request. Percentiles show both the typical case and the tail, which is why latency targets are written as percentiles.',
    skills: ['observability'],
  }),
  stepsEx({
    slug: 'worked-trace', title: 'Reading a checkout trace',
    prompt: 'Goal: a checkout request takes 300 ms. Its spans: `auth` 0-40 ms, then in parallel `cart` 40-120 ms and `pricing` 40-260 ms, then `respond` 260-300 ms. Find what to optimize.',
    steps: [
      { text: 'The root runs 0-300 ms. Its children are auth, cart, pricing and respond.',
        question: 'Which child finished last?', options: ['pricing', 'respond'], answer: 1 },
      { text: '`respond` ends at 300 ms, so it is on the critical path. It started at 260 ms, the moment `pricing` finished, so the path runs back through pricing and auth.',
        question: 'Would making `cart` twice as fast shorten the request?', options: ['Yes, by 40 ms', 'No, it runs in parallel with the longer pricing span'], answer: 1 },
      { text: 'Cart finishes at 120 ms but respond still waits for pricing at 260 ms, so speeding up cart saves nothing. Now the root\'s self time: the children cover 0-300 ms without gaps.',
        question: 'What is the root\'s self time?', options: ['0 ms', '40 ms'], answer: 0 },
      { text: 'The union of the children covers the whole 300 ms, so the root\'s own self time is 0 (summing child durations, 40 + 80 + 220 + 40 = 380, would wrongly give -80). The target is `pricing`: 220 of the 300 ms, on the critical path.' },
    ],
    hints: ['Follow the span whose end determined when its parent could finish.'],
    explanation: 'The critical path shows which spans actually determine latency. Work off the path, however slow it looks, does not shorten the request, and self time must subtract the union of child intervals.',
    skills: ['observability'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
