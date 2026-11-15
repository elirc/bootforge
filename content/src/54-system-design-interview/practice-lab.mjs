import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole System Design Interview Practice course, through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Say the answer out loud before you flip.** In a real interview you have to produce numbers and arguments on the spot, with no notes, so out-loud retrieval is the closest practice to the real thing.

After you flip, rate yourself honestly:

- **Again**: you could not produce it, or it was wrong. It comes back soon.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident, the way you would want to say it to an interviewer.

### Worked example

Card: *Roughly how many requests per second is 100 million requests a day?*

1. Commit first: "divide by about 100,000 seconds, so about 1,000; exactly, about 1,160."
2. Flip and compare. The back says about 1,160, and notes that the 100,000 shortcut is fine for speaking.
3. You had both the shortcut and the exact figure, so **Easy** is fair. If you had said 28,000 (dividing by 3,600), that is **Again**, and worth noting which slip you made.

### Common mistakes

- Flipping before committing to an answer. Recognition feels like knowing, but it is not recall.
- Answering in your head with vague words. Say the number and the unit.
- Skipping cards that feel easy. Fast, confident recall is exactly what the interview needs.
`, [
  flashcard({ slug: 'card-lab-phases', front: 'List the seven phases of the interview framework and a minute budget for 45 minutes.', back: 'Requirements 5, estimates 5, API 5, data model 5, high-level design 10, deep dives 10, wrap-up 5.', explanation: 'The budget is a compass: glance at it at each phase boundary and say out loud what you are skipping if you are behind.' }),
  flashcard({ slug: 'card-lab-functional', front: 'What is the difference between functional and non-functional requirements? Give one example of each for a ticket site.', back: 'Functional: what the system does ("users can hold a seat"). Non-functional: how well it does it ("never double-sell", "p99 hold latency under 300 ms", "99.95% available").', explanation: 'Non-functional requirements usually decide the architecture, so write them down with numbers.' }),
  flashcard({ slug: 'card-lab-100m', front: 'Roughly how many requests per second is 100 million requests a day?', back: 'About **1,160 per second** (100,000,000 / 86,400). The 100,000-seconds shortcut gives 1,000, which is fine for speaking.', explanation: 'The classic slip is dividing by 3,600 and getting 28,000.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-lab-storage', front: 'What is the formula for storage per year?', back: 'Items per day x bytes per item x 365 x replication factor (plus 10% to 30% for indexes and metadata).', explanation: 'Always finish with "so...": the result decides between one database, a sharded one, or object storage.' }),
  flashcard({ slug: 'card-lab-servers', front: 'How do you size an app tier from peak QPS?', back: 'ceil(peak / (QPS per server x target utilization)) + 1. Target 60% to 70% utilization, and add one spare for N+1 redundancy. Check Little\'s law too: in-flight requests = QPS x latency.', explanation: 'A slow dependency can make threads, not CPU, the binding limit.', skills: ['capacity-estimation', 'scalability'] }),
  flashcard({ slug: 'card-lab-api-rules', front: 'Name three rules every endpoint on your whiteboard should follow.', back: 'Noun paths with the method as the verb; cursor pagination for lists; an Idempotency-Key for creates that must not happen twice (payments, bookings).', explanation: 'These are the review comments interviewers make most often about API sketches.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-lab-prefix', front: 'Which queries can a composite index on `(tenant_id, status, created_at)` serve with a seek?', back: 'Equality on `tenant_id`; on `tenant_id` and `status` (any order); and those two plus ordering by `created_at`. Not `status` alone, and not "tenant, newest first", because `status` sits in between.', explanation: 'That is the leftmost-prefix rule: equality columns first, ordering column right after them.', skills: ['schema-design'] }),
  flashcard({ slug: 'card-lab-availability', front: 'How do availabilities combine in series and in parallel?', back: 'Series (all needed): multiply, so 99.9% x 99.9% is about 99.8%. Parallel (any one enough): 1 - product of failure chances, so two 99% copies give 99.99%, if failures are independent.', explanation: 'Mention the independence caveat; correlated failures are how redundancy disappoints.', skills: ['reliability'] }),
  flashcard({ slug: 'card-lab-oversell', front: 'Why does read-then-write inventory code oversell, and what is the fix?', back: 'Two buyers can both read "1 left" before either writes, and both succeed. Fix: one atomic conditional update, such as `UPDATE ... SET stock = stock - 1 WHERE id = ? AND stock > 0`, and check that one row changed.', explanation: 'The check and the change must be one indivisible step.', skills: ['consistency'] }),
  flashcard({ slug: 'card-lab-cardinality', front: 'In a metrics system, what is cardinality and why is it dangerous?', back: 'The number of distinct time series: the product of every label\'s distinct values. One high-cardinality label (like `user_id`) multiplies storage and memory by millions, so systems cap series per metric.', explanation: 'Cardinality, not raw request rate, is usually what takes a metrics system down.', skills: ['observability'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you the lines of a correct solution, scrambled. You put them in order. In this course the lines are estimation and simulation code, where order is the logic itself: compute the daily total before the per-second rate, check before you take a seat, expire holds before you confirm them.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: peak QPS from DAU. Scrambled:

\`\`\`js
  return Math.ceil(avg * peakFactor);
function peakQps(dau, actionsPerUser, peakFactor) {
  const avg = dau * actionsPerUser / 86400;
}
\`\`\`

Reasoning: the signature first and the brace last. \`avg\` must exist before the return uses it. Rounding happens once, at the end, so a distractor like \`const avg = Math.ceil(dau * actionsPerUser / 86400);\` (rounding early) would be wrong.

### Common mistakes

- Ignoring indentation, which shows what is inside a loop or block.
- Using a value before the line that computes it.
- Picking a distractor that mixes up units (3,600 vs 86,400, ms vs seconds).
`, [
  parsonsEx({
    slug: 'parsons-lab-phase-at',
    title: 'Which phase now?',
    prompt: 'Arrange the lines into `phaseAt(schedule, minute)`, which returns the phase containing `minute` or `\'overtime\'`.',
    lines: [
      'function phaseAt(schedule, minute) {',
      '  let end = 0;',
      '  for (const s of schedule) {',
      '    end += s.minutes;',
      '    if (minute < end) return s.phase;',
      '  }',
      "  return 'overtime';",
      '}',
    ],
    distractors: ['    if (minute <= end) return s.phase;'],
    hints: ['A phase covers `[start, end)`.'],
    explanation: 'The running end time is updated before the comparison, and a minute equal to `end` already belongs to the next phase. The distractor uses `<=`, which makes every boundary a minute late.',
  }),
  parsonsEx({
    slug: 'parsons-lab-estimate',
    title: 'Peak egress',
    prompt: 'Arrange the lines into `peakEgressMbps(dau, readsPerUser, bytesPerRead, peakFactor)`.',
    lines: [
      'function peakEgressMbps(dau, readsPerUser, bytesPerRead, peakFactor) {',
      '  const avgQps = dau * readsPerUser / 86400;',
      '  const peakQps = avgQps * peakFactor;',
      '  const bytesPerSec = peakQps * bytesPerRead;',
      '  return Math.round(bytesPerSec * 8 / 1e6);',
      '}',
    ],
    distractors: ['  return Math.round(bytesPerSec / 1e6);'],
    hints: ['Network bandwidth is quoted in bits.'],
    explanation: 'Average, then peak, then bytes per second, then megabits. The distractor forgets the factor of 8 and reports megabytes as if they were megabits.',
    skills: ['capacity-estimation'],
  }),
  parsonsEx({
    slug: 'parsons-lab-shards',
    title: 'Shards and the binding constraint',
    prompt: 'Arrange the lines into `shardCount(totalBytes, bytesPerShard, writeQps, writesPerShard)`.',
    lines: [
      'function shardCount(totalBytes, bytesPerShard, writeQps, writesPerShard) {',
      '  const byStorage = Math.ceil(totalBytes / bytesPerShard);',
      '  const byWrites = Math.ceil(writeQps / writesPerShard);',
      "  const boundBy = byWrites > byStorage ? 'writes' : 'storage';",
      '  return { shards: Math.max(byStorage, byWrites), boundBy };',
      '}',
    ],
    hints: ['Both counts must exist before you compare them.'],
    explanation: 'Each resource gives its own shard count, the larger wins, and naming which one binds tells the interviewer what you are really scaling.',
    skills: ['capacity-estimation', 'partitioning'],
  }),
  parsonsEx({
    slug: 'parsons-lab-neighbors',
    title: 'The neighbor ring',
    prompt: 'Arrange the lines into `neighborCells(cell)`, returning the 9 grid cells around `\'row:col\'`.',
    lines: [
      'function neighborCells(cell) {',
      "  const [r, c] = cell.split(':').map(Number);",
      '  const out = [];',
      '  for (let dr = -1; dr <= 1; dr++) {',
      '    for (let dc = -1; dc <= 1; dc++) {',
      "      out.push(r + dr + ':' + (c + dc));",
      '    }',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ["      out.push(r + dr + ':' + c + dc);"],
    hints: ['Watch what `+` does when one side is a string.'],
    explanation: 'Rows on the outside, columns inside, nine keys in all. The distractor drops the parentheses, so `c + dc` becomes string concatenation and produces keys like `0:5-1`.',
  }),
  parsonsEx({
    slug: 'parsons-lab-hold',
    title: 'An expiring hold',
    prompt: 'Arrange the lines into `confirm(userId, now)` for a hold store: a valid hold is sold, an expired one frees its seat.',
    lines: [
      'function confirm(userId, now) {',
      '  const h = holds.get(userId);',
      '  if (!h) return false;',
      '  holds.delete(userId);',
      '  if (now >= h.heldAt + holdTicks) {',
      "    seats.set(h.seat, 'free');",
      '    return false;',
      '  }',
      "  seats.set(h.seat, 'sold');",
      '  return true;',
      '}',
    ],
    hints: ['Handle the missing hold first, then the expired one.'],
    explanation: 'With no hold there is nothing to do. Either way the hold is consumed, so it is deleted once. An expired hold returns its seat to the pool; a valid one marks it sold.',
    skills: ['consistency'],
  }),
  parsonsEx({
    slug: 'parsons-lab-rollup',
    title: 'Roll up into buckets',
    prompt: 'Arrange the lines into the loop body that adds point `p` to its time bucket.',
    lines: [
      'for (const p of points) {',
      '  const start = Math.floor(p.t / bucketSec) * bucketSec;',
      '  const b = buckets.get(start) ?? { t: start, count: 0, sum: 0 };',
      '  b.count++;',
      '  b.sum += p.v;',
      '  buckets.set(start, b);',
      '}',
    ],
    distractors: ['  const start = Math.round(p.t / bucketSec) * bucketSec;'],
    hints: ['A bucket starts at or before the point, never after.'],
    explanation: 'The bucket start is the point time floored to the bucket size, then the bucket is created or reused and updated. Rounding (the distractor) would push the second half of each window into the next bucket.',
    skills: ['observability'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the missing piece

Each problem shows almost-finished code or a sentence with a few blanks. Each blank is **one decision**: an operator, a constant, a status code, or a key word in a trade-off sentence. In an interview these are exactly the details people fumble under pressure: 86,400 or 3,600? \`<\` or \`<=\`? 201 or 200?

Some blanks are prose (text mode, case-insensitive). Code blanks are case-sensitive, and spacing does not matter.

### Worked example

\`\`\`js
function avgQps(perDay) {
  return Math.___(perDay / ___);
}
\`\`\`

Reasoning: capacity must cover the fractional request, so round **up**: \`ceil\`. A day has \`86400\` seconds. Answers: \`ceil\`, \`86400\`.

### Common mistakes

- Filling the blank with a whole expression when one token is asked for.
- Choosing a value that runs but changes the meaning (\`floor\` under-provisions).
- Not reading the surrounding lines, which usually decide the answer.
- Guessing from memory instead of reasoning from units. If a blank sits in a division by time, ask which time unit the result should be in.
`, [
  fillEx({
    slug: 'fill-lab-avg-qps',
    title: 'Average QPS',
    prompt: 'Complete `avgQps` so it rounds up and uses the right number of seconds.',
    template: 'function avgQps(perDay) {\n  return Math.___(perDay / ___);\n}',
    blanks: [['ceil'], ['86400', '86_400', '24 * 60 * 60', '24*60*60']],
    hints: ['Provision for the fractional request too.'],
    explanation: '`Math.ceil` rounds up so capacity covers the partial request, and a day has 86,400 seconds.',
    skills: ['capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-lab-requirements',
    title: 'Name the requirement',
    mode: 'text',
    prompt: 'Fill each blank with the kind of requirement or list.',
    template: '"Riders can request a ride" is a ___ requirement. "Match within 5 seconds at p99" is a ___ requirement. "Scheduled rides" goes on the out-of-___ list.',
    blanks: [['functional'], ['non-functional', 'nonfunctional', 'non functional'], ['scope']],
    hints: ['What versus how well, and what you will not build.'],
    explanation: 'Features are functional, quality targets are non-functional, and an explicit out-of-scope list keeps the 45 minutes focused.',
  }),
  fillEx({
    slug: 'fill-lab-servers',
    title: 'Servers with headroom',
    prompt: 'Complete the server count: usable capacity per server, rounding up, plus one spare.',
    template: 'const usable = qpsPerServer ___ targetUtil;\nconst servers = Math.ceil(peakQps / usable) ___ 1;',
    blanks: [['*'], ['+']],
    hints: ['Usable capacity is less than the benchmark.'],
    explanation: 'Multiplying by a utilization under 1 gives usable capacity, and adding one server gives N+1 redundancy.',
  }),
  fillEx({
    slug: 'fill-lab-littles-law',
    title: 'Little\'s law',
    prompt: 'Complete Little\'s law with latency given in milliseconds.',
    template: 'const inFlight = qps ___ latencyMs / ___;',
    blanks: [['*'], ['1000', '1_000', '1e3']],
    hints: ['In-flight equals throughput times time in the system.'],
    explanation: 'In-flight requests are throughput times latency, and latency must be converted from milliseconds to seconds.',
  }),
  fillEx({
    slug: 'fill-lab-booking-api',
    title: 'The booking endpoint',
    prompt: 'Complete the endpoint sketch.',
    template: '___ /bookings\nIdempotency-Key: 7f3c\n-> ___ Created\n-> ___ Conflict (hold expired)',
    blanks: [['POST'], ['201'], ['409']],
    hints: ['A create; then success and conflict codes.'],
    explanation: 'Creating a booking is a POST answered with 201 Created, and a hold that is no longer valid is a 409 Conflict rather than a malformed request.',
    skills: ['http-semantics', 'idempotency'],
  }),
  fillEx({
    slug: 'fill-lab-tradeoff',
    title: 'The trade-off sentence',
    mode: 'text',
    prompt: 'Fill in the parts of a trade-off sentence.',
    template: '"I\'d read from replicas because reads are 50x writes. The ___ is that replication lag can show stale data. ___ a user must see their own write, I\'d read that from the primary."',
    blanks: [['cost', 'downside', 'tradeoff', 'trade-off'], ['if', 'when']],
    hints: ['Name what it costs, then the switching condition.'],
    explanation: 'A good trade-off names the benefit, the cost, and the condition under which you would choose differently, here read-your-writes from the primary.',
    skills: ['system-design', 'consistency'],
  }),
  fillEx({
    slug: 'fill-lab-parallel',
    title: 'Redundant copies',
    prompt: 'Complete the availability of `n` independent copies, each up with probability `a`.',
    template: 'const allDown = (1 ___ a) ** n;\nconst up = 1 ___ allDown;',
    blanks: [['-'], ['-']],
    hints: ['The system is down only if every copy is down.'],
    explanation: 'Each copy is down with probability `1 - a`, all are down with `(1 - a) ** n`, and the system is up otherwise.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-lab-quiet-hours',
    title: 'Overnight quiet hours',
    prompt: 'Complete `inQuietHours` for a window that may wrap past midnight.',
    template: 'if (start < end) return hour >= start ___ hour < end;\nreturn hour >= start ___ hour < end;',
    blanks: [['&&'], ['||']],
    hints: ['A wrapping window is the union of two ranges.'],
    explanation: 'A normal window needs both conditions, while a window like 22 to 7 is "after 22 or before 7", so it needs `||`.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes the symptom

Each problem gives a symptom (an input and the wrong result) and a short piece of code. Click the line that **causes** the problem. That may not be the line where it shows up.

In this course the bugs are the ones that wreck interview answers and real systems alike: unit slips in estimates, off-by-one boundaries, forgotten fan-out, and check-then-act races.

### Worked example

Symptom: \`storage(1000, 1000, 3)\` should be about 1.1 GB a year but reports 3 MB.

\`\`\`js
function storage(itemsPerDay, bytes, replication) {
  const perDay = itemsPerDay * bytes;
  const perYear = perDay * replication;
  return perYear / 1e9;
}
\`\`\`

Reasoning: 3 MB is exactly one day times three. The year is missing: line 3 should multiply by 365. The return line is fine; the cause is line 3.

### Common mistakes

- Clicking the line where the wrong number appears instead of where it was computed.
- Stopping at the first suspicious line without checking it explains the exact symptom.
- Missing that a computed variable is never used, which is often the clue.
`, [
  spotEx({
    slug: 'spot-lab-time-report',
    title: 'Overruns reported as early',
    prompt: 'A mock where estimates took 12 minutes (5 planned) is reported with status `\'under\'`. Click the buggy line.',
    code: code`
      function status(planned, actual) {
        const delta = planned - actual;
        if (delta > 2) return 'over';
        if (delta < -2) return 'under';
        return 'on-time';
      }`,
    bugLines: [2],
    hints: ['What sign should `delta` have when you overran?'],
    explanation: 'Line 2 subtracts the wrong way, so overruns become negative and land in the `under` branch. With `actual - planned` the comparisons on lines 3 and 4 are correct.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-peak-rounding',
    title: 'Peak too high',
    prompt: '`peakQps(2_000_000, 0.1, 10)` returns 30 instead of 24 (2.31 average x 10 = 23.1, rounded up). Click the buggy line.',
    code: code`
      function peakQps(dau, actionsPerUser, peakFactor) {
        const avg = Math.ceil(dau * actionsPerUser / 86400);
        const peak = avg * peakFactor;
        return Math.ceil(peak);
      }`,
    bugLines: [2],
    hints: ['Where should rounding happen?'],
    explanation: 'Line 2 rounds the average up to 3 before multiplying, so the error is multiplied by the peak factor. Keep the average exact and round once at the end.',
    skills: ['debugging', 'capacity-estimation'],
  }),
  spotEx({
    slug: 'spot-lab-cache-bits',
    title: 'Egress eight times too low',
    prompt: '1,200 photo views per second at 2 MB each should be about 19,200 Mbps, but the report says 2,400. Click the buggy line.',
    code: code`
      function egressMbps(qps, bytesPerResponse) {
        const bytesPerSec = qps * bytesPerResponse;
        const megabits = bytesPerSec / 1e6;
        return Math.round(megabits);
      }`,
    bugLines: [3],
    hints: ['A byte is not a bit.'],
    explanation: 'Line 3 converts bytes to megabytes but labels the result megabits. Multiplying by 8 before dividing gives 19,200 Mbps, which is the number that justifies a CDN.',
    skills: ['debugging', 'capacity-estimation'],
  }),
  spotEx({
    slug: 'spot-lab-list-pagination',
    title: 'A missing lint warning',
    prompt: 'The API linter never reports `\'list endpoint without pagination\'`, even for `{ method: \'GET\', path: \'/rides\', returnsList: true }`. Click the buggy line.',
    code: code`
      function validate(spec) {
        const problems = [];
        if (!spec.path.startsWith('/')) problems.push('path must start with /');
        if (spec.method === 'GET' && spec.body !== undefined) problems.push('GET should not have a body');
        if (spec.returnsList && spec.paginated) problems.push('list endpoint without pagination');
        return problems;
      }`,
    bugLines: [5],
    hints: ['When should the warning fire?'],
    explanation: 'Line 5 warns only when the endpoint **is** paginated, the opposite of the rule. It must check `!spec.paginated`. As written, unpaginated lists pass silently and correctly paginated ones would be flagged.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-lab-serial',
    title: 'Only as weak as the weakest link?',
    prompt: '`serialAvailability([0.9995, 0.9995, 0.999])` returns 0.999 instead of about 0.998, so adding dependencies never seems to cost anything. Click the buggy line.',
    code: code`
      function serialAvailability(parts) {
        let p = 1;
        for (const a of parts) {
          p = Math.min(p, a);
        }
        return p;
      }`,
    bugLines: [4],
    hints: ['Components in series must all be up at once.'],
    explanation: 'Line 4 keeps the weakest component instead of multiplying. Series availability is the product of the parts (`p *= a`), because every part must be up at the same time. Taking the minimum hides the cost of each extra hard dependency.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-lab-driver-move',
    title: 'Drivers in two places',
    prompt: 'After a driver drives across town, `nearby` returns them both at their old location and their new one. Click the buggy line.',
    code: code`
      function update(id, lat, lng) {
        const old = pos.get(id);
        if (old) cells.get(old.cell).add(id);
        const cell = cellKey(lat, lng);
        if (!cells.has(cell)) cells.set(cell, new Set());
        cells.get(cell).add(id);
        pos.set(id, { lat, lng, cell });
      }`,
    bugLines: [3],
    hints: ['What should happen to the old cell\'s entry?'],
    explanation: 'Line 3 adds the driver to the old cell again instead of deleting them from it. It must be `.delete(id)`, so a driver lives in exactly one cell.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-oversell',
    title: 'Two buyers, one seat',
    prompt: 'Under load, the last seat is sold to two buyers. Both requests returned success. Click the line that makes this possible.',
    code: code`
      async function buy(db, seatId, userId) {
        const seat = await db.get('SELECT status FROM seats WHERE id = ?', seatId);
        if (seat.status !== 'free') return false;
        await db.run("UPDATE seats SET status = 'sold', owner = ? WHERE id = ?", userId, seatId);
        return true;
      }`,
    bugLines: [4],
    hints: ['Between the read and the write, can another request run?'],
    explanation: 'The UPDATE on line 4 does not re-check the status, so two requests that both passed the read on line 3 both write. Adding `AND status = \'free\'` to the UPDATE and checking that one row changed makes the check and the write one atomic step.',
    skills: ['debugging', 'consistency'],
  }),
  spotEx({
    slug: 'spot-lab-histogram',
    title: 'p99 one bucket too high',
    prompt: 'With buckets `[{le:50,count:900},{le:100,count:80},{le:250,count:15},{le:1000,count:5}]`, p99 is reported as 1000 ms instead of 250 ms. Click the lines that must change.',
    code: code`
      function histogramPercentile(buckets, p) {
        const total = buckets.reduce((s, b) => s + b.count, 0);
        const rank = Math.ceil((p / 100) * total);
        let running = 0;
        for (const b of buckets) {
          if (running >= rank) return b.le;
          running += b.count;
        }
        return null;
      }`,
    bugLines: [6, 7],
    hints: ['Is the running total updated before or after the comparison?'],
    explanation: 'Lines 6 and 7 are in the wrong order. The comparison runs before the current bucket is added, so the running total reaches the rank (995 >= 990) only on the next iteration, and the function returns the following bucket\'s bound, 1000. Add first, then compare, and the 250 ms bucket is returned.',
    skills: ['debugging', 'observability'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect related ideas

Matching problems pair items from two columns. They train the **associations** you lean on when an interviewer throws a curveball: this requirement points to that mechanism, this number points to that design decision.

### Worked example

Left: "500:1 read/write ratio", "125k writes per second of locations", "must never double-sell".
Right: "atomic conditional update", "cache and CDN on the read path", "in-memory index rebuilt from the stream".

Reasoning: a read-heavy ratio means invest in the read path, a huge loss-tolerant write stream belongs in memory, and a correctness rule needs an atomic write. Start with the pair you are surest of; the rest gets easier.

### Common mistakes

- Matching on a shared word instead of the actual relationship.
- Not rereading the finished set as sentences ("X calls for Y") to check each pair.
- Guessing the last pair by elimination without checking it makes sense. If it reads wrong, one of the earlier pairs is wrong too.
`, [
  matchEx({
    slug: 'match-lab-number-decision',
    title: 'Number to decision',
    prompt: 'Match each estimate with the design decision it supports.',
    pairs: [
      ['500:1 reads to writes', 'Invest in caching and a CDN for reads'],
      ['4 PB of photos per year', 'Object storage with tiering, not a database'],
      ['125k location writes per second', 'In-memory index, history to a log'],
      ['73 GB of bookings per year', 'One relational database is enough'],
      ['Writes need 13 shards, storage needs 1', 'Shard by a key that spreads writes'],
    ],
    hints: ['Each number rules something in or out.'],
    explanation: 'Estimates are only useful when they end in a decision. Saying the decision right after the number shows the interviewer why you computed it.',
    skills: ['capacity-estimation', 'system-design'],
  }),
  matchEx({
    slug: 'match-lab-prompt-mechanism',
    title: 'Prompt to key mechanism',
    prompt: 'Match each prompt with the mechanism its deep dive should cover.',
    pairs: [
      ['Ride matching', 'Grid cells plus an atomic driver claim'],
      ['Flash-sale ticket drop', 'Waiting room and expiring seat holds'],
      ['Web crawler', 'Polite per-host frontier and a seen set'],
      ['Metrics system', 'Rollups and mergeable histograms'],
      ['Notification fan-out', 'Chunked fan-out, dedupe, and per-user caps'],
      ['Live document presence', 'Heartbeats with a TTL and throttled cursors'],
    ],
    hints: ['Where is each prompt hard?'],
    explanation: 'Every prompt has one or two mechanisms where the real difficulty lives. Going straight to them in the deep dive is what separates a strong answer from a tour of generic boxes.',
  }),
  matchEx({
    slug: 'match-lab-availability',
    title: 'Nines to downtime',
    prompt: 'Match each availability target with its allowed downtime per year.',
    pairs: [
      ['99%', 'About 3.7 days'],
      ['99.9%', 'About 8.8 hours'],
      ['99.99%', 'About 53 minutes'],
      ['99.999%', 'About 5 minutes'],
    ],
    hints: ['Each extra nine divides the downtime by 10.'],
    explanation: '1% of a year is about 3.65 days, and each extra nine divides by ten. Five nines leaves about five minutes a year, which one slow rollback can consume.',
    skills: ['reliability'],
  }),
  matchEx({
    slug: 'match-lab-pushback',
    title: 'Interviewer pushback to good response',
    prompt: 'Match each interviewer question with the strongest kind of response.',
    pairs: [
      ['"Why not just use NoSQL?"', 'Tie the choice to a requirement, admit the cost, give a switch condition'],
      ['"What breaks first at 10x?"', 'Compute utilization per component, including fan-out'],
      ['"What if that service goes down?"', 'Trace hard and soft dependencies and name the fallback'],
      ['"We have 10 minutes left."', 'Skip ahead to the deep dive and say what you are skipping'],
    ],
    hints: ['Each question tests a different habit from this course.'],
    explanation: 'Pushback is an invitation to reason out loud. Each question maps to a habit: trade-off articulation, bottleneck math, failure analysis, and time management.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved interview

A worked example walks through a solution one step at a time. At each checkpoint, **predict the next step before you reveal it**, as if you were the candidate. A wrong prediction shows exactly which habit needs work: clarifying, estimating, choosing, or narrating.

### Worked example

Prompt: the interviewer interrupts at minute 12: "Skip the API, tell me how you store the data."

1. Predict: do you argue, or adapt? Adapt, but say what you are skipping: "I'll come back to the API if we have time."
2. Then do the data model from the access patterns you already know.
3. The prediction step is where you rehearse staying calm and structured when the plan changes.

### Common mistakes

- Clicking through without predicting, which turns practice into reading.
- Only checking whether the answer matched, not whether your reasoning did.
- Reading the final step as a summary to skim. It usually holds the wrap-up points (bottlenecks, failures, next steps) that interviewers listen for.
`, [
  stepsEx({
    slug: 'worked-lab-url-preview',
    title: 'A fresh prompt: link previews in chat',
    prompt: 'Prompt: "When a user pastes a link in chat, show a preview card (title, image). Design it." Follow the answer and predict each move.',
    steps: [
      { text: '**Requirements.** Preview appears within 2 s of sending; previews are shared by all chats; must not let users make our servers fetch internal addresses. Out of scope: video embeds. Scale: 50M messages a day, 5% contain a link.',
        question: 'What is the link rate to estimate next?', options: ['About 29 links per second on average', 'About 2,900 links per second', 'About 0.3 links per second'], answer: 0 },
      { text: '50M x 5% = 2.5M links a day, about **29 per second**, maybe 100 at peak. Many links repeat (popular articles), so caching by normalized URL will absorb most of them.',
        question: 'Where should fetching happen?', options: ['In background workers, posting the card when ready', 'Inside the send-message request', 'In the receiving client\'s browser, when the message first renders'], answer: 0 },
      { text: 'The message is sent immediately; a worker fetches the page (with a strict timeout and size cap), extracts title and image, stores the card keyed by normalized URL, and pushes an update to the chat. Repeated links hit the card cache.',
        question: 'Which risk should the deep dive address?', options: ['Server-side request forgery: blocking fetches to private IP ranges and limiting redirects', 'Choosing a font for the card', 'Sharding the chat database'], answer: 0 },
      { text: 'Fetch workers resolve the host, refuse private and link-local ranges, re-check after each redirect, cap redirects and bytes, and run in an isolated network. **Wrap-up**: cards expire after a day so edits show up, and a viral link is fetched once thanks to single-flight on the cache key.' },
    ],
    hints: ['Requirements, rate, async placement, then the risky part.'],
    explanation: 'Even a small fresh prompt follows the framework. The estimate shows the load is light, which frees the deep dive for the real risk (SSRF), and the cache keyed by normalized URL reuses the crawler idea from this course.',
    skills: ['system-design'],
  }),
  stepsEx({
    slug: 'worked-lab-estimate-chain',
    title: 'An estimate chain under pressure',
    prompt: 'Interviewer: "A short-video app has 100M DAU. Each user watches 30 videos a day, each about 5 MB, peak is 3x average. What egress do we need at peak?"',
    steps: [
      { text: 'Daily views: 100M x 30 = **3B views a day**.',
        question: 'Average views per second?', options: ['About 34,700', 'About 3,470', 'About 833,000'], answer: 0 },
      { text: '3,000,000,000 / 86,400 = **34,722 views per second** on average; peak is 3x, about **104,000 per second**.',
        question: 'Peak egress in bytes per second?', options: ['About 520 GB/s', 'About 52 GB/s', 'About 5.2 TB/s'], answer: 0 },
      { text: '104,166 x 5 MB = **about 520 GB per second**.',
        question: 'In bits per second, roughly?', options: ['About 4.2 Tbps', 'About 520 Gbps', 'About 42 Tbps'], answer: 0 },
      { text: '520 GB/s x 8 = **about 4.2 terabits per second**. The "so": this is only possible through CDNs with edge caching, and popular videos must be cached close to users. Origin servers serve only the long tail.' },
    ],
    hints: ['Views per day, per second, peak, bytes, bits.'],
    explanation: 'Doing the chain one unit at a time, out loud, avoids the classic slips (hour versus day, bytes versus bits). The final number has an obvious design consequence, which is the point of estimating.',
    skills: ['capacity-estimation'],
  }),
  stepsEx({
    slug: 'worked-lab-deep-dive-pivot',
    title: 'Choosing and running a deep dive',
    prompt: 'You are at minute 28 of a notification-system interview with a high-level design on the board. The interviewer says: "Pick something to go deeper on."',
    steps: [
      { text: 'Candidates: the preference store, fan-out for huge accounts, provider rate limits, dedupe. Your estimate showed 300k deliveries per second from celebrity posts.',
        question: 'Which is the strongest choice?', options: ['Fan-out for huge accounts', 'The preference store schema', 'The admin UI'], answer: 0 },
      { text: 'Fan-out is where load concentrates and where naive designs fail. You start: "A 2M-follower post is split into chunks of 10,000 followers, each a job on the fan-out queue."',
        question: 'What is the next thing to explain?', options: ['How each chunk applies preferences, dedupe, and caps before enqueueing deliveries', 'Which programming language and framework the workers use, and how they are deployed to hosts', 'How the CDN caches images'], answer: 0 },
      { text: 'Each chunk job filters mutes and quiet hours, dedupes on (user, event), applies per-user caps, then enqueues to per-channel queues. Senders batch to providers within their rate limits.',
        question: 'The interviewer asks what happens if a chunk job crashes halfway. What do you say?', options: ['The job is retried; dedupe keys make already-sent deliveries no-ops', 'The followers in that chunk miss the notification, because chunks are never retried', 'The whole post is re-sent to everyone'], answer: 0 },
      { text: 'Retries are safe because delivery is idempotent per (user, event). You close with a time check: "That is fan-out. In the last minutes I can cover provider failures or invalid device tokens." Picking, explaining, defending, then managing the clock.' },
    ],
    hints: ['Go where the estimate says the load is.'],
    explanation: 'A strong deep dive is chosen by the numbers, explained as a sequence, defended against a failure question with a concrete mechanism (idempotency), and closed with a time check. That is the whole course in four steps.',
    skills: ['system-design', 'idempotency'],
  }),
  stepsEx({
    slug: 'worked-lab-schema-review',
    title: 'Reviewing a schema against the API',
    prompt: 'Your rides table has `pk(ride_id)` and indexes `(status)` and `(city, requested_at)`. The API needs: a rider\'s history newest first, a driver\'s history newest first, and a ride by id.',
    steps: [
      { text: 'Write the access patterns: `WHERE ride_id = ?`, `WHERE rider_id = ? ORDER BY requested_at DESC`, `WHERE driver_id = ? ORDER BY requested_at DESC`.',
        question: 'Which patterns are served by the current keys?', options: ['Only the lookup by ride id', 'All three', 'None of them'], answer: 0 },
      { text: 'The primary key serves the lookup. Neither history pattern can use `(status)` or `(city, requested_at)`, because neither index leads with `rider_id` or `driver_id`.',
        question: 'What indexes should you add?', options: ['(rider_id, requested_at) and (driver_id, requested_at)', '(requested_at, rider_id)', 'One single-column index on every column, so any query can use one'], answer: 0 },
      { text: 'Equality column first, ordering column second, so each history is a seek that reads rows already in order.',
        question: 'What about the existing `(status)` and `(city, requested_at)` indexes?', options: ['Drop them unless another pattern needs them, since every index slows writes', 'Keep them; indexes are free, because the database only touches them when a query reads them', 'Turn them into primary keys'], answer: 0 },
      { text: 'Unused indexes cost space and write throughput. Unless an ops dashboard needs rides by city, they go. The review took one minute and made the schema match the API, which is exactly what the data-model phase should show.' },
    ],
    hints: ['Patterns first, then the leftmost-prefix rule.'],
    explanation: 'Checking each access pattern against the keys catches the most common data-model gap: indexes that look reasonable but serve no actual query. Adding the right composite indexes and dropping dead ones is a quick, high-signal move.',
    skills: ['schema-design'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
