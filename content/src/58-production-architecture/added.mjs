import { quiz, codeEx, estimateEx, reviewEx, branchEx, retrieve, code } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { t, has, S } from './_pa.mjs';

// Wave 15 (c17b): new practice for Production and evolution. Estimates, diff reviews, a debugging session and
// diagrams replace the second code item in each lesson's core (C-03, C-04); retrieval quizzes open the lessons
// that build on a mechanism owned by an earlier course.

// ---------------------------------------------------------------- estimates

export const EST = {
  restoreRto: estimateEx({
    slug: 'est-restore-rto', title: 'Estimate: how long the restore really takes', tier: 'core', unit: 'minutes', answer: 132, tolerance: { rel: 0.1 },
    prompt: 'The orders database is lost at 14:00. The plan: restore last night\'s **2 TB** base backup (it restores at **500 MB/s**), then replay **300 GB** of WAL (replay runs at **100 MB/s**). Detecting the failure and deciding to restore takes about **10 minutes**; promoting the restored instance and switching DNS takes **5 minutes**. Use 1 TB = 1,000,000 MB.\n\n**What RTO does this plan actually deliver, in minutes?**',
    chain: '- Base backup: 2,000,000 MB / 500 MB/s = 4,000 s ≈ 67 min\n- WAL replay: 300,000 MB / 100 MB/s = 3,000 s = 50 min\n- Plus detection 10 and cut-over 5: 67 + 50 + 15 ≈ **132 minutes**',
    decides: 'Against a 60-minute RTO this plan fails by more than 2×: take base backups more often (less WAL to replay), restore from a pilot-light replica, or split the data so each restore is smaller. The drill is what finds this number.',
    hints: ['Convert each step to seconds, then add the human steps.', 'WAL replay is often slower than the base restore.'],
    skills: ['disaster-recovery'],
  }),
  azHeadroom: estimateEx({
    slug: 'est-az-headroom', title: 'Estimate: instances that survive a zone loss', tier: 'core', unit: 'instances', answer: 60, tolerance: { rel: 0.05 },
    prompt: 'An API peaks at **12,000 requests/s**. One instance handles **300 requests/s** at its target utilization. The fleet is spread evenly over **3 availability zones**, and losing one zone at peak must not overload the rest.\n\n**How many instances do you run in total?**',
    chain: '- Needed at peak: 12,000 / 300 = 40 instances\n- After losing one zone only 2 of 3 remain, so those 2 zones must hold all 40: 20 per zone\n- 3 zones × 20 = **60 instances** (40 / (2/3)); with 4 zones it would be 40 / (3/4) ≈ 54',
    decides: 'The fleet runs at most 66% busy at peak on purpose. That spare third is the price of an AZ outage not becoming yours, and it is why a fourth zone, or cheaper instances for the headroom, can pay for itself.',
    hints: ['The zones that survive must carry the whole peak.', 'Divide the needed count by the share of zones that remain.'],
    skills: ['capacity-planning'],
  }),
  shuffleOverlap: estimateEx({
    slug: 'est-shuffle-overlap', title: 'Estimate: tenants that share a poisoned shuffle shard', tier: 'core', unit: 'tenants', answer: 0.88, tolerance: { abs: 0.35 },
    prompt: 'A pool of **20 nodes** serves **1,000 tenants**. With shuffle sharding each tenant gets its own **3 nodes**, chosen deterministically from all 20. One tenant sends a poison request that crashes its 3 nodes.\n\n**On average, how many other tenants lose all three of their nodes?**',
    chain: '- Distinct 3-node sets: C(20, 3) = 20 × 19 × 18 / 6 = 1,140\n- Each other tenant has the same set with chance 1/1,140\n- 999 / 1,140 ≈ **0.9 tenants**: usually nobody else is fully down. With 6 fixed groups of about 3 nodes, about 166 tenants would share the crash',
    decides: 'Shuffle sharding turns one poison tenant from a group outage into, on average, less than one other full outage (plenty of tenants lose one node and run degraded). It is cheap insurance inside a single pool, before paying for full cells.',
    hints: ['Count the possible 3-node sets first.', 'C(n, k) = n! / (k! (n - k)!).'],
    skills: ['fault-isolation'],
  }),
  tierSavings: estimateEx({
    slug: 'est-tier-savings', title: 'Estimate: what tiering old events saves', tier: 'core', unit: 'dollars/month', answer: 3420, tolerance: { rel: 0.1 },
    prompt: 'An `events` table holds **40 TB**; only the last **30 days (2 TB)** are queried by the product. Database storage costs **$0.10 per GB-month**; object storage for archived partitions costs **$0.01 per GB-month**. Use 1 TB = 1,000 GB.\n\n**How much does moving everything older than 30 days to object storage save per month?**',
    chain: '- Data to move: 40 - 2 = 38 TB = 38,000 GB\n- Saving per GB: 0.10 - 0.01 = $0.09\n- 38,000 × 0.09 = **$3,420 per month**',
    decides: 'One archival job pays for itself in the first month, and the database also shrinks to 2 TB, which cuts the base-backup restore time (the RTO) by about 20×. Set the retention per data class, then enforce it with the job.',
    hints: ['Only the old data moves.', 'Multiply the gigabytes by the difference in price.'],
    skills: ['data-lifecycle'],
  }),
  reshardCopy: estimateEx({
    slug: 'est-reshard-copy', title: 'Estimate: how long the range copy runs', tier: 'core', unit: 'hours', answer: 33.3, tolerance: { rel: 0.15 },
    prompt: 'You split a hot key range onto a new shard. The range holds **6 TB**. To protect production latency, the backfill copy is throttled to **50 MB/s**. Use 1 TB = 1,000,000 MB.\n\n**How many hours does the backfill take?**',
    chain: '- 6,000,000 MB / 50 MB/s = 120,000 s\n- 120,000 / 3,600 ≈ **33 hours**, about a day and a half',
    decides: 'Dual-writing must start before the copy and run for at least a day and a half, so the plan needs that much write headroom on both shards, and the verify step comes after. Doubling the throttle halves the copy but costs production latency: that trade-off is the decision.',
    hints: ['Seconds first, then hours.'],
    skills: ['partitioning'],
  }),
  costOfDelay: estimateEx({
    slug: 'est-cost-of-delay', title: 'Estimate: what the flaky job system costs a quarter', tier: 'core', unit: 'dollars/quarter', answer: 22600, tolerance: { rel: 0.1 },
    prompt: 'The job system caused **6 incidents** last quarter. Each one kept **2 engineers** busy for **3 hours** and cost about **$1,000** in refunds. On top of that, the team spends **10 engineer-hours a week** on manual retries and workarounds. Count engineer time at **$100/hour** and a quarter as **13 weeks**.\n\n**What does not fixing it cost per quarter?**',
    chain: '- Incidents: 6 × (2 × 3 h × $100 + $1,000) = 6 × $1,600 = $9,600\n- Workarounds: 10 h × 13 weeks × $100 = $13,000\n- Total ≈ **$22,600 per quarter**',
    decides: 'A fix of 2 engineers for 3 weeks (240 hours, about $24,000) pays back in about one quarter. That sentence, with the incident list behind it, is what gets debt work funded; "the code is old" is not.',
    hints: ['Add the incident cost and the weekly workaround cost.'],
    skills: ['tech-debt'],
  }),
};

// ---------------------------------------------------------------- diff reviews

export const REVIEW = {
  cartFormat: reviewEx({
    slug: 'review-cart-format-pr', title: 'Review: a new cart format during a rolling deploy', tier: 'core',
    prompt: 'This PR ships with a rolling deploy: v41 and v42 instances run together for about 20 minutes and share the cart cache (24-hour TTL) and the order event queue (3-day retention). A rollback to v41 must stay possible. Flag each line that breaks during the mixed-version window and tag it.',
    before: [
      'export async function saveCart(cache, userId, items) {',
      "  await cache.set(`cart:${userId}`, JSON.stringify({ v: 1, items }), { ttlSec: 86400 });",
      '}',
      '',
      'export function readCart(raw) {',
      '  const data = JSON.parse(raw);',
      '  return data.items;',
      '}',
      '',
      'export function onOrderPlaced(event) {',
      '  const currency = event.currency ?? accountCurrency(event.accountId);',
      '  return bill(event.total, currency);',
      '}',
    ].join('\n'),
    after: [
      'export async function saveCart(cache, userId, items, currency) {',
      '  const lines = items.map((i) => ({ sku: i.sku, qty: i.qty, priceCents: i.priceCents }));',
      "  await cache.set(`cart:${userId}`, JSON.stringify({ v: 2, lines, currency }), { ttlSec: 86400 });",
      '}',
      '',
      'export function readCart(raw) {',
      '  const data = JSON.parse(raw);',
      "  if (data.v !== 2) throw new Error('unknown cart format ' + data.v);",
      '  return data.lines;',
      '}',
      '',
      'export function onOrderPlaced(event) {',
      "  if (!event.currency) throw new Error('OrderPlaced without currency');",
      '  return bill(event.total, event.currency);',
      '}',
    ].join('\n'),
    issues: [
      { match: 'JSON.stringify({ v: 2, lines, currency })', category: 'bug', note: 'v2 entries go under the same `cart:<id>` key that v41 instances still read during the rollout and after a rollback, and v41 expects `items`. Version the key (`cart:v2:<id>`) or keep writing a shape old readers accept until v41 is gone.' },
      { match: "throw new Error('unknown cart format", category: 'bug', note: 'An unknown format crashes the request instead of counting as a cache miss: for the next 24 hours every v1 entry breaks v42. Treat an unknown format as a miss and reload from the database.' },
      { match: "throw new Error('OrderPlaced without currency')", category: 'bug', note: 'v42 consumers now reject events from v41 producers that have not been replaced yet, and the 3 days of events already queued. Keep defaulting the currency until every producer writes it and the old events have aged out.' },
    ],
    hints: ['For each line, ask: what happens when v41 reads what v42 wrote, and the other way round?', 'Stored data (cache entries, queued events) outlives the rollout.'],
    explanation: 'Every change here is correct for a fleet that is entirely v42. The bugs only exist in the mixed-version window, which is why they pass review and tests and then break production during the deploy.',
    skills: ['deployment'],
  }),
  erasureJob: reviewEx({
    slug: 'review-erasure-job', title: 'Review: the account erasure job', tier: 'core',
    prompt: 'This job runs when a user asks to be erased under GDPR (30-day deadline). Users exist in the database, the search index, the analytics warehouse and 35 days of nightly backups; the audit log is append-only and must be kept for 7 years. Flag each problem and tag it.',
    code: [
      'export async function eraseUser(db, search, logger, userId) {',
      "  const user = await db.get('SELECT * FROM users WHERE id = ?', userId);",
      "  logger.info('erasing user', { id: userId, email: user.email, phone: user.phone });",
      "  await db.run('UPDATE users SET deleted_at = ? WHERE id = ?', Date.now(), userId);",
      "  await db.run('DELETE FROM sessions WHERE user_id = ?', userId);",
      "  await db.run('DELETE FROM audit_log WHERE actor_id = ?', userId);",
      '  return { erased: true };',
      '}',
    ].join('\n'),
    issues: [
      { match: "logger.info('erasing user'", category: 'security', note: 'The job copies the email and phone it is erasing into the logs, which live for the log retention period (often in another region). Log the user id and the request id only.' },
      { match: 'SET deleted_at', category: 'bug', note: 'Soft delete hides the row but keeps every personal field. Erasure must remove or anonymize name, email and phone within the deadline.' },
      { match: 'DELETE FROM audit_log', category: 'bug', note: 'Deleting audit history destroys a record you must keep for 7 years. Keep the rows and erase the personal data inside them: pseudonymous actor ids, or a per-user key that is shredded.' },
      { match: 'return { erased: true }', category: 'bug', note: 'It reports success while copies remain in the search index (passed in, never used), the warehouse and the backups. Record each system in an erasure ledger and report done only when each one confirms; backups are covered by crypto-shredding or by waiting out their 35-day retention inside the deadline.' },
    ],
    hints: ['List every place the user\'s data lives, then check which ones the job touches.', 'Is hiding a row the same as erasing it?'],
    explanation: 'An erasure job is a distributed plan, not one UPDATE: an inventory of systems, an action per system (delete, anonymize, shred, wait), a ledger and a deadline. Logs and audit tables are the copies people forget in both directions: one gains data, the other loses records it must keep.',
    skills: ['data-lifecycle', 'privacy-engineering'],
  }),
  parallelRunner: reviewEx({
    slug: 'review-parallel-runner', title: 'Review: a parallel runner for the billing rewrite', tier: 'core',
    prompt: 'The new billing service runs beside legacy billing before cutover. This middleware wraps every billing request. Flag each line that makes the parallel run unsafe or useless and tag it.',
    code: [
      'export function createParallelRun({ legacy, candidate, record }) {',
      '  return async function handle(req) {',
      '    const old = await legacy(req);',
      '    const fresh = await candidate(req);',
      '    if (JSON.stringify(old) !== JSON.stringify(fresh)) {',
      '      record({ path: req.path, body: req.body, old, fresh });',
      '    }',
      "    return req.method === 'GET' ? fresh : old;",
      '  };',
      '}',
    ].join('\n'),
    issues: [
      { match: 'const fresh = await candidate(req);', category: 'bug', note: 'Every request reaches the candidate, so POSTs charge and email twice, and a candidate error or timeout fails the user\'s request. Mirror only safe reads (or run writes against the candidate\'s own store in dry-run), in the background, with a timeout and a catch.' },
      { match: 'JSON.stringify(old) !== JSON.stringify(fresh)', category: 'bug', note: 'Whole-object string comparison reports nearly every request: key order, generated ids and timestamps always differ. Compare field by field with an ignore list and a tolerance for money, so the mismatch rate means something.' },
      { match: 'record({ path: req.path, body: req.body, old, fresh })', category: 'security', note: 'The mismatch log copies request bodies and both full responses, with customer and payment data, into a new store. Record the request id and the differing field paths.' },
      { match: "return req.method === 'GET' ? fresh : old;", category: 'bug', note: 'During a parallel run users must get the legacy result. Serving the candidate for reads is a cutover, made before the gates said it is safe.' },
    ],
    hints: ['Who sees the candidate\'s result, and what happens when it throws?', 'What would the mismatch rate be on day one?'],
    explanation: 'A parallel run is an experiment that must be invisible to users: legacy answers, the candidate is compared off the request path, and the comparison rules are tuned until mismatches are real differences. Only then do the cutover gates mean anything.',
    skills: ['migrations'],
  }),
};

// ---------------------------------------------------------------- debugging session

export const DEBUG_AUTOSCALE = branchEx({
  slug: 'debug-autoscaling-storm', title: 'Debugging session: the autoscaler makes it worse', tier: 'core',
  prompt: 'At **18:00** the product API\'s p99 went from 300 ms to **4 s** and errors rose to 2%. The autoscaler has grown the app tier from **10 to 40 instances** in 15 minutes and is still adding.',
  steps: [
    { text: 'App CPU per instance is 20%. The Postgres primary is at **100% CPU** with 480 of 500 connections in use.', options: [
      { text: 'Raise the autoscaler maximum to 80 instances', result: 'New instances open more connections; the database hits its limit and errors jump to 15%.' },
      { text: 'Pin the app tier at its current size and look at what the database is running', correct: true, result: 'The database shows a nightly export query running 40 times in parallel: one per instance\'s job runner.' },
      { text: 'Restart the database', result: 'Every in-flight checkout fails, and the exports start again as soon as it is back.' }] },
    { text: 'Every app instance runs a job runner, so each new instance started another copy of the export. Checkout and browsing share the same primary.', question: 'What do you do first?', options: [
      { text: 'Shed the low-priority work: pause the export jobs and answer new export requests with 503 and Retry-After', correct: true, result: 'Database CPU falls to 55% within two minutes and p99 is back to 350 ms.' },
      { text: 'Build a read replica and point the exports at it', result: 'Right direction for later, but the replica takes 40 minutes to build while users keep waiting.' },
      { text: 'Kill the running export queries and change nothing else', result: 'They are back within a minute: every instance\'s job runner restarts them.' }] },
    { text: 'Load is normal again. Over the evening the tier went 10 → 40 → 12 → 30 → 11 instances in an hour; every scale-in was followed by a latency spike.', options: [
      { text: 'Scale the app tier on database CPU instead', result: 'More app instances never lower database CPU, so the policy scales out forever.' },
      { text: 'Add a 10-minute scale-in cooldown and a smaller scale-in step, and run exports on one worker against a replica', correct: true, result: 'The next evening the tier moves 10 → 16 → 12 smoothly, and exports no longer touch the primary.' },
      { text: 'Remove the autoscaler and run 40 instances all day', result: 'Stable, but the bill quadruples and the next database bottleneck hides the same way.' }] },
  ],
  resolution: 'Pinned the tier, shed exports with 503 and Retry-After, moved exports to a single worker reading a replica, and added a scale-in cooldown. The autoscaler could not fix a saturated database: each instance it added brought more connections and another export.',
  explanation: 'Autoscaling helps only when the scaled tier is the bottleneck. Check the dependency first, shed low-priority load early instead of letting everything slow down, and give scale-in a cooldown so the fleet does not flap.',
  skills: ['autoscaling', 'resilience'],
});

// ---------------------------------------------------------------- diagrams

export const DIAG = {
  euResidency: diagramEx({
    slug: 'diagram-eu-residency', title: 'Draw where an EU tenant\'s data goes', tier: 'core',
    prompt: 'An EU tenant\'s contract says its data, **and every copy of it**, stays in the EU. Draw the data flows: users reach the EU app; the app writes the EU primary, which replicates to an EU replica; the search index is fed from the EU database by an indexer; application logs go to the EU log store; and the US analytics warehouse may receive only the output of the EU aggregates job (counts, no rows). Not every part belongs.',
    parts: [['web', 'client', 'EU users'], ['app', 'service', 'EU app', 2], ['db', 'db', 'EU primary DB'], ['replica', 'db', 'EU replica'], ['indexer', 'worker', 'Search indexer (EU)'],
      ['search', 'db', 'EU search index'], ['logs', 'db', 'EU log store'], ['uslogs', 'db', 'US log store'], ['agg', 'worker', 'Aggregates job (EU)'], ['uswh', 'db', 'US analytics warehouse']],
    constraints: [
      { rule: 'edge', from: 'web', to: 'app', label: 'Users reach the EU app' },
      { rule: 'edge', from: 'app', to: 'db', mode: 'sync', label: 'The app writes the EU primary' },
      { rule: 'edge', from: 'db', to: 'replica', mode: 'async', label: 'The primary replicates to the EU replica asynchronously' },
      { rule: 'path', from: 'db', to: 'search', label: 'The search index is fed from the EU database' },
      { rule: 'edge', from: 'app', to: 'logs', label: 'Application logs go to the EU log store' },
      { rule: 'absent', node: 'uslogs', label: 'No log line leaves the EU' },
      { rule: 'edge', from: 'db', to: 'agg', label: 'The aggregates job reads the EU database' },
      { rule: 'edge', from: 'agg', to: 'uswh', label: 'Only the aggregates job sends anything to the US warehouse' },
      { rule: 'noEdge', from: 'db', to: 'uswh', label: 'Raw rows never go straight to the US warehouse' },
      { rule: 'noEdge', from: 'app', to: 'uswh', label: 'The app never sends rows to the US warehouse' },
    ],
    reference: { elements: ['web', 'app', 'db', 'replica', 'indexer', 'search', 'logs', 'agg', 'uswh'], flows: [
      ['web', 'app', 'sync', 'HTTPS'], ['app', 'db', 'sync', 'write'], ['db', 'replica', 'async', 'replication'], ['db', 'indexer', 'async', 'change feed'],
      ['indexer', 'search', 'async', 'index'], ['app', 'logs', 'async', 'redacted logs'], ['db', 'agg', 'async', 'nightly read'], ['agg', 'uswh', 'async', 'counts per country']] },
    hints: ['Arrows mean "sends data to": follow every copy.', 'Which box may send anything to the US warehouse?'],
    explanation: 'The diagram is the data inventory: every arrow out of the primary is a copy with a region. Residency audits fail on the arrows nobody drew (logs, error reports, analytics exports), so a design that names each copy and its region is the senior answer.',
    skills: ['data-residency'],
  }),
  sharedOrders: diagramEx({
    slug: 'critique-shared-orders', task: 'critique', title: 'Critique: orders, payments and search', tier: 'core',
    prompt: 'Orders, payments and search were split out of a monolith last year, but releases still go out together. Flag each box or arrow that couples the services and tag the problem. Leave the parts that are fine alone: a flag on a healthy part counts against you.',
    given: { elements: [['web', 'client', 'Shop'], ['orders', 'service', 'Orders service', 2], ['payments', 'service', 'Payments service', 2], ['search', 'service', 'Search service', 2],
      ['odb', 'db', 'Orders DB', 2], ['pdb', 'db', 'Payments DB', 2], ['events', 'queue', 'Order events', 2], ['sdb', 'db', 'Search index', 2]],
      flows: [['web', 'orders', 'sync'], ['orders', 'odb', 'sync', 'read/write orders'], ['payments', 'odb', 'sync', 'UPDATE orders SET paid = 1'], ['orders', 'payments', 'sync', 'charge'],
        ['payments', 'orders', 'sync', 'GET /orders/:id for the amount'], ['payments', 'pdb', 'sync'], ['orders', 'events', 'async', 'order.placed'], ['events', 'search', 'async'], ['search', 'sdb', 'sync', 'index']] },
    flaws: [
      { target: 'odb', tag: 'shared-db', why: 'Payments writes the orders table directly, so the orders schema can only change when both teams ship together, and the orders service no longer owns the rules for a paid order. Payments should tell orders (an API call or an event) and orders writes its own table.' },
      { target: 'f5', tag: 'sync-cycle', why: 'Orders waits on payments while payments calls back into orders for the amount: under load both pools fill with requests waiting on each other, and neither can deploy alone. Send the amount in the charge request.' },
    ],
    hints: ['Which store has more than one writer?', 'Which arrow points back the way the request came?'],
    explanation: 'Both flaws are distributed-monolith evidence you can see on the diagram: a shared table and a synchronous cycle. Search is fine: it consumes events and keeps its own copy, accepting a little lag, which is exactly the remedy for the other two readers of the orders table.',
    skills: ['architecture-smells'],
  }),
};

// ---------------------------------------------------------------- code: verify a move with checksums

export const BUCKET_CHECKSUMS = codeEx({
  slug: 'bucket-checksums', title: 'Find the buckets that differ', tier: 'core',
  prompt:
    'Before cutting over a data move, you compare the old and new copies **per bucket** instead of row by row. Export `mismatchedBuckets(oldRows, newRows, buckets, hash)`.\n\n' +
    '- Rows look like `{ id, ...fields }` with integer ids; a row belongs to bucket `id % buckets`.\n' +
    '- `hash(row)` is **given**: it returns an unsigned 32-bit integer for a row.\n' +
    '- A bucket\'s summary is its row count and the sum of its rows\' hashes modulo 2^32 (4294967296), so row order does not matter.\n\n' +
    'Return the bucket numbers whose summaries differ between the two copies, in ascending order (`[]` when the copies match). Do not change the inputs.',
  starter: S('mismatchedBuckets(oldRows, newRows, buckets, hash)'),
  solution: code`
    export function mismatchedBuckets(oldRows, newRows, buckets, hash) {
      const summarize = (rows) => {
        const count = new Array(buckets).fill(0);
        const sum = new Array(buckets).fill(0);
        for (const row of rows) {
          const b = row.id % buckets;
          count[b] += 1;
          sum[b] = (sum[b] + hash(row)) % 4294967296;
        }
        return { count, sum };
      };
      const a = summarize(oldRows);
      const b = summarize(newRows);
      const out = [];
      for (let i = 0; i < buckets; i++) {
        if (a.count[i] !== b.count[i] || a.sum[i] !== b.sum[i]) out.push(i);
      }
      return out;
    }
  `,
  tests: [
    t('identical copies in a different order match', `${has('mismatchedBuckets')}
      const hash = (r) => { const s = JSON.stringify(r); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
      const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({ id, email: 'u' + id + '@x.test' }));
      assert.deepStrictEqual(mod.mismatchedBuckets(rows, [...rows].reverse(), 4, hash), []);`),
    t('a changed row flags only its bucket', `${has('mismatchedBuckets')}
      const hash = (r) => { const s = JSON.stringify(r); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
      const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({ id, email: 'u' + id + '@x.test' }));
      const moved = rows.map((r) => (r.id === 7 ? { ...r, email: 'U7@x.test' } : r));
      assert.deepStrictEqual(mod.mismatchedBuckets(rows, moved, 4, hash), [3]);`),
    t('a missing row and an extra row', `${has('mismatchedBuckets')}
      const hash = (r) => { const s = JSON.stringify(r); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
      const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({ id, email: 'u' + id + '@x.test' }));
      const moved = [...rows.filter((r) => r.id !== 2), { id: 9, email: 'u9@x.test' }];
      assert.deepStrictEqual(mod.mismatchedBuckets(rows, moved, 4, hash), [1, 2]);`),
    t('the count catches a row whose hash is 0', `${has('mismatchedBuckets')}
      const hash = (r) => (r.zero ? 0 : 7);
      assert.deepStrictEqual(mod.mismatchedBuckets([{ id: 1 }], [{ id: 1 }, { id: 5, zero: true }], 4, hash), [1]);`),
    t('sums wrap at 2^32 and the inputs are not changed', `${has('mismatchedBuckets')}
      const hash = (r) => r.h;
      const a = Object.freeze([Object.freeze({ id: 0, h: 4294967295 }), Object.freeze({ id: 2, h: 1 })]);
      const b = Object.freeze([Object.freeze({ id: 0, h: 0 })]);
      assert.deepStrictEqual(mod.mismatchedBuckets(a, b, 2, hash), [0], 'one row against two rows is a mismatch even when the wrapped sums agree');
      const wrapped = Object.freeze([Object.freeze({ id: 0, h: 4294967295 }), Object.freeze({ id: 2, h: 2 })]);
      assert.deepStrictEqual(mod.mismatchedBuckets(wrapped, [{ id: 0, h: 1 }, { id: 2, h: 0 }], 2, hash), [], 'the sums are compared modulo 2^32');`),
  ],
  hints: ['Summarize each copy into two arrays of length `buckets`: counts and sums.', 'Compare both arrays index by index.'],
  explanation: 'Counts catch missing and extra rows; the hash sums catch changed rows, independent of order, so the check runs per bucket in parallel and only the mismatched buckets need a row-by-row comparison. That is how a move is verified before cutover without diffing billions of rows.',
  skills: ['migrations', 'data-integrity'],
});

// ---------------------------------------------------------------- quizzes (retrieval and extra)

export const QUIZ = {
  appliedMigration: retrieve('fullstack-crud/data-layer/versioned-migrations', quiz({
    slug: 'quiz-applied-migration', title: 'A migration that already ran',
    prompt: 'A migration file that already ran in production sets the wrong default for a column. What do you do?',
    options: ['Write a new migration that changes the default', 'Edit the applied file and rerun the migration runner', 'Delete its ledger row so the file runs once more', 'Change the default by hand in production'],
    answer: 0,
    hints: ['What does the ledger promise about applied files?'],
    explanation: 'Applied migrations are history: every environment must reach the same schema by running the same files in order. A fix is a new migration; editing or re-running an old one makes environments disagree.',
    skills: ['migrations'],
  })),
  renameFirst: retrieve('system-design-crud/schema-evolution/expand-contract', quiz({
    slug: 'quiz-rename-first-step', title: 'Renaming a column without downtime',
    prompt: 'You must rename `title` to `name` on a busy table with no downtime. What ships first?',
    options: ['Add a `name` column and write both', '`ALTER TABLE ... RENAME COLUMN` in one deploy', 'Drop `title` and backfill `name` from a backup', 'Stop the app, rename the column, and restart'],
    answer: 0,
    hints: ['Which step is purely additive?'],
    explanation: 'Expand first: an additive column and dual writes break nothing. Backfill, switch reads, stop writing the old column, and drop it last, each in its own deploy. This lesson applies the same order to services and clients.',
    skills: ['migrations', 'deployment'],
  })),
  bulkhead: retrieve('system-design-fundamentals/reliability/isolate-failure', quiz({
    slug: 'quiz-bulkhead-scope', title: 'Which fix is a bulkhead?',
    prompt: 'A slow recommendations call fills the shared worker pool, and checkout stalls with it. Which fix is a bulkhead?',
    options: ['A separate capped pool for that call', 'A longer timeout on the recommendations call', 'More app servers behind the load balancer', 'Retrying the recommendations call twice with backoff'],
    answer: 0,
    hints: ['A bulkhead limits how much of the shared resource one dependency can take.'],
    explanation: 'A bulkhead gives one dependency its own capped pool, so its slowness cannot take the slots everything else needs. Cells apply the same idea to a whole stack: a capped share of the system per group of tenants.',
    skills: ['fault-isolation'],
  })),
  peakHeadroom: retrieve('system-design-fundamentals/requirements-estimation/design-for-peak', quiz({
    slug: 'quiz-peak-headroom', title: 'Peak, then headroom',
    prompt: 'A service averages 2,000 requests/s, peaks at 3× the average, and the team keeps 25% of capacity free. What capacity do you plan for?',
    options: ['8,000 requests/s', '7,500 requests/s', '6,000 requests/s', '2,500 requests/s'],
    answer: 0,
    hints: ['Keeping 25% free means the peak may use only 75%.'],
    explanation: 'Peak 2,000 × 3 = 6,000/s, and headroom divides: 6,000 / 0.75 = 8,000/s (multiplying by 1.25 gives 7,500, too little). This lesson adds the headroom a zone loss needs on top.',
    skills: ['capacity-planning'],
  })),
  backupControls: quiz({
    slug: 'quiz-backup-controls', title: 'Backups are production data',
    prompt: 'Nightly Postgres backups land in an object bucket. Which setup treats them like production data?',
    options: [
      'Encrypted with their own key, write-once retention, read only by the restore role, stored in the tenant\'s region',
      'Readable by every engineer, so anyone can restore quickly at 3 a.m.',
      'Kept forever in one central region, because more history is always safer',
      'Unencrypted, because the bucket itself is private',
    ],
    answer: 0,
    hints: ['A backup holds every row of the database.'],
    explanation: 'A backup is a full copy of production: it needs encryption, least-privilege access, retention (so erasure and storage cost are bounded), protection from deletion by an attacker, and the same residency rules as the primary.',
    skills: ['disaster-recovery', 'security'],
  }),
};
