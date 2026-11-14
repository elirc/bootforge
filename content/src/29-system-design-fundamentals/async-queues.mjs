import { lesson, module_, codeEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { P, t, starter, asyncStarter, CLOCK, drills } from './_sd.mjs';

const C = P('async-queues');

// Test prelude for SQLite exercises: a fresh in-memory database per test.
const SQL = "const { DatabaseSync } = await import('node:sqlite');\n";
const ORDERS_DB =
  SQL +
  "const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE orders (id TEXT PRIMARY KEY, total INTEGER NOT NULL CHECK (total > 0)); CREATE TABLE outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, event TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0);');\n" +
  "const count = (tbl) => db.prepare('SELECT COUNT(*) AS n FROM ' + tbl).get().n;\n";
const BANK_DB =
  SQL +
  "const db = new DatabaseSync(':memory:'); db.exec(\"CREATE TABLE accounts (id TEXT PRIMARY KEY, balance INTEGER NOT NULL); CREATE TABLE processed (message_id TEXT PRIMARY KEY); INSERT INTO accounts VALUES ('alice', 100), ('bob', 20);\");\n" +
  "const bal = (id) => db.prepare('SELECT balance FROM accounts WHERE id = ?').get(id)?.balance;\n" +
  "const nProcessed = () => db.prepare('SELECT COUNT(*) AS n FROM processed').get().n;\n";

// ---------- Lesson: queues-backpressure ----------

const queuesBackpressure = lesson(
  'queues-backpressure',
  'Work Queues and Back-Pressure',
  `
## Why put a queue between two services?

A synchronous call couples the caller to the callee: if the email provider is slow, the checkout request is slow; if it is down, checkout fails. A **work queue** breaks that coupling. The producer (the web handler) writes a small job record and returns at once. One or more **consumers** (workers) pull jobs and do the slow work at their own pace.

A queue buys you three things:

1. **Decoupling.** The producer does not care which worker runs the job, or when.
2. **Burst absorption.** A flash sale producing 5,000 jobs in a second can be drained over a minute by workers that handle 100 per second.
3. **Independent scaling.** You add consumers when the backlog grows, without touching the web tier.

**Background Jobs** (later in the path) builds one queue in depth: leases, workers, retries with backoff and a dead-letter queue. Here we zoom out: what happens to the *queue as a whole* when work arrives faster than it leaves? All queues in this lesson are **simulations**: plain arrays and objects stepping through discrete ticks, standing in for SQS, RabbitMQ or a Redis list.

### The fluid model: depth grows by (arrival - service)

If λ jobs arrive per tick and consumers finish μ per tick, the backlog changes by λ - μ each tick and can never drop below zero:

\`\`\`js
function depthOverTime(arrivals, serviceRate) {
  let depth = 0;
  return arrivals.map((a) => {
    depth = Math.max(0, depth + a - serviceRate); // queue never goes negative
    return depth;
  });
}
depthOverTime([5, 5, 5, 0, 0], 3); // [2, 4, 6, 3, 0]
\`\`\`

Walk through it: tick 0 brings 5 jobs and drains 3, leaving 2. Ticks 1 and 2 add 2 more each (4, then 6). When arrivals stop, the workers drain 3 per tick: 3, then 0. If λ > μ **forever**, depth grows without bound. No queue size is big enough; you need more consumers or less work.

### Little's law: how many jobs are in flight?

**Little's law** says L = λ × W: the average number of items in a system equals the arrival rate times the average time each spends inside. If 200 jobs per second arrive and each takes 50 ms of worker time, then on average 200 × 0.05 = 10 jobs are being worked on at once, so you need at least 10 busy consumers, and more if you want headroom (running consumers at 100% utilization makes waiting time explode).

### Bounded queues and back-pressure

An unbounded queue just moves the failure: memory fills up, or the backlog becomes hours old and every job is useless by the time it runs. A **bounded** queue forces a policy decision when it is full:

- **reject** the new item (the producer gets an error and can slow down or tell the user "try later");
- **drop-oldest**, keeping the freshest data (fine for metrics or live prices, terrible for payments);
- **block** the producer until there is room. In-process this is the high-water-mark behavior of Node streams (course 8) and the backpressure you built in **Performance & Caching** (*coalescing-backpressure*); across a network it usually becomes "reject with 429/503 and let the client retry".

### Acks and visibility timeouts

A consumer can crash halfway through a job. Real queues therefore do not delete a message when it is handed out: they **hide** it for a *visibility timeout*. The consumer must **ack** before the timeout; otherwise the message becomes visible again and another worker gets it. That is why delivery is *at least once*, the topic of the next lesson.

### Common mistakes

- Treating an unbounded in-memory array inside the web process as "a queue": it vanishes on restart and grows until the process dies.
- Sizing consumers for average load instead of peak load plus drain time.
- Running consumers at 100% utilization. Any burst then grows the queue, and waiting time grows sharply as utilization approaches 1.
- A visibility timeout shorter than the slowest job, so healthy jobs are redelivered and run twice.
- Dropping the oldest messages for data where every message matters, such as orders or payments.
`,
  [
    quiz({
      slug: 'quiz-why-queue',
      prompt: 'A checkout handler calls the email provider synchronously and the provider has 2-second stalls. Which benefit does moving the email into a work queue provide?',
      options: [
        'Checkout stops waiting on, or failing with, the provider',
        'Emails are guaranteed to be delivered exactly once, in order',
        'The email provider becomes faster',
        'The queue removes the need for retries',
      ],
      answer: 0,
      hints: ['What does the handler wait for after the change?'],
      explanation:
        'The handler now only writes a job record, so the provider is off the request path: slow or failing sends affect the workers, not the customer. A queue does not make delivery exactly-once (it is at-least-once, so consumers must be idempotent) and the workers still need retries with backoff.',
      skills: ['system-design', 'event-driven'],
    }),
    quiz({
      slug: 'quiz-littles-law',
      prompt: 'Jobs arrive at 120 per second and each job spends on average 0.5 seconds in the system (waiting plus processing). By Little\'s law (L = λ × W), how many jobs are in the system on average?',
      options: ['60', '240', '120', '0.5'],
      answer: 0,
      difficulty: 2,
      hints: ['Multiply the arrival rate by the time each job spends inside.'],
      explanation:
        'L = λ × W = 120 jobs/s × 0.5 s = 60 jobs. Little\'s law holds for any stable system regardless of the arrival pattern, which makes it a quick sanity check: if a dashboard shows 600 jobs in flight at this rate, then jobs must be spending about 5 seconds each, not 0.5.',
      skills: ['capacity-estimation'],
    }),
    quiz({
      slug: 'quiz-full-policy',
      prompt: 'A bounded queue feeds a payment-capture worker. When the queue is full, which policy is appropriate?',
      options: [
        'Reject with a retryable error (back-pressure)',
        'Drop the oldest capture to make room for the newest',
        'Drop the newest capture and log a warning for finance',
        'Grow the queue without limit',
      ],
      answer: 0,
      hints: ['Which policies lose a payment without anyone noticing?'],
      explanation:
        'For payments every message matters, so silently dropping either end is unacceptable, and unbounded growth only delays the crash. Rejecting pushes back on the producer (back-pressure): the caller can retry later or report the failure. Drop-oldest suits data where only the latest value matters, such as live stock prices.',
      skills: ['reliability'],
    }),
    outputEx({
      slug: 'output-depth-growth',
      code: code`
        const arrivals = [4, 4, 4, 4, 0, 0];
        const serviceRate = 3;
        let depth = 0;
        const out = [];
        for (const a of arrivals) {
          depth = Math.max(0, depth + a - serviceRate);
          out.push(depth);
        }
        console.log(out.join(' '));
        console.log('peak', Math.max(...out));
      `,
      hints: ['Each tick adds the arrivals and removes 3, never going below 0.'],
      explanation:
        'Four jobs arrive and three leave each tick, so the backlog grows by 1 per tick: 1, 2, 3, 4. Once arrivals stop, workers drain 3 per tick: 4 - 3 = 1, then 0. The peak backlog equals the total excess (4 ticks × 1 extra job), which is how you size a queue for a known burst.',
      skills: ['capacity-estimation'],
    }),
    outputEx({
      slug: 'output-drop-oldest',
      code: code`
        const capacity = 3;
        const q = [];
        const dropped = [];
        for (const price of [101, 102, 103, 104, 105]) {
          if (q.length === capacity) dropped.push(q.shift());
          q.push(price);
        }
        console.log('queue', q.join(','));
        console.log('dropped', dropped.join(','));
      `,
      hints: ['When full, the front (oldest) item is removed before pushing.'],
      explanation:
        'The first three prices fill the queue. 104 evicts 101 and 105 evicts 102, leaving the three freshest values 103,104,105. For a live price ticker that is exactly what you want; for orders it would silently lose two customers.',
    }),
    ...drills(
      [
        {
          slug: 'bounded-queue',
          title: 'A bounded queue with a full policy',
          reviewOf: `${C}/queues-backpressure/queue-sim-challenge`,
          prompt: code`
            Export \`createBoundedQueue(capacity, policy)\` where \`policy\` is \`'reject'\` or \`'drop-oldest'\` (throw an Error for anything else).
            It returns \`{ offer(item), take(), size() }\`:
            - \`offer\` returns \`{ accepted, dropped }\`. With room: \`{ accepted: true, dropped: null }\`.
            - When full and policy is \`'reject'\`: the item is not added; return \`{ accepted: false, dropped: item }\`.
            - When full and policy is \`'drop-oldest'\`: remove the oldest item, add the new one, return \`{ accepted: true, dropped: oldest }\`.
            - \`take()\` removes and returns the oldest item, or \`undefined\` when empty.
          `,
          starter: starter('createBoundedQueue(capacity, policy)'),
          sol: "export function createBoundedQueue(capacity, policy) {\n  if (policy !== 'reject' && policy !== 'drop-oldest') throw new Error('unknown policy: ' + policy);\n  const items = [];\n  return {\n    offer(item) {\n      if (items.length < capacity) {\n        items.push(item);\n        return { accepted: true, dropped: null };\n      }\n      if (policy === 'reject') return { accepted: false, dropped: item };\n      const oldest = items.shift();\n      items.push(item);\n      return { accepted: true, dropped: oldest };\n    },\n    take: () => items.shift(),\n    size: () => items.length,\n  };\n}",
          tests: [
            t('reject when full', "assert.equal(typeof mod.createBoundedQueue, 'function', 'export createBoundedQueue'); const q = mod.createBoundedQueue(2, 'reject'); assert.deepStrictEqual(q.offer('a'), { accepted: true, dropped: null }); q.offer('b'); assert.deepStrictEqual(q.offer('c'), { accepted: false, dropped: 'c' }); assert.equal(q.size(), 2); assert.equal(q.take(), 'a'); assert.equal(q.take(), 'b'); assert.equal(q.take(), undefined);"),
            t('drop-oldest keeps the freshest', "const q = mod.createBoundedQueue(2, 'drop-oldest'); q.offer(1); q.offer(2); assert.deepStrictEqual(q.offer(3), { accepted: true, dropped: 1 }); assert.equal(q.size(), 2); assert.equal(q.take(), 2); assert.equal(q.take(), 3);"),
            t('room frees up after take', "const q = mod.createBoundedQueue(1, 'reject'); q.offer('x'); q.take(); assert.deepStrictEqual(q.offer('y'), { accepted: true, dropped: null });"),
            t('unknown policy throws', "assert.throws(() => mod.createBoundedQueue(3, 'block'));"),
          ],
          hints: ['Check whether there is room first; only then consult the policy.', 'drop-oldest is shift() then push().'],
          why: 'The full policy is a product decision disguised as a data structure. Returning the dropped item makes the loss visible, so the caller can count it in a metric or return a 503 to the client. Silent loss is the failure mode that hurts most, because nobody notices until customers do.',
          skills: ['reliability', 'queues'],
        },
        {
          slug: 'visibility-queue',
          title: 'Acks and visibility timeouts',
          prompt: code`
            Simulate an SQS-style queue with an injected clock. Export \`createVisibilityQueue({ visibilityMs, now })\` returning \`{ send(id, body), receive(), ack(id), size() }\`.
            - \`receive()\` returns the first **visible** message in send order as \`{ id, body, receiveCount }\`, or \`null\`. It increments that message's \`receiveCount\` and hides it until \`now() + visibilityMs\`.
            - A hidden message becomes visible again once \`now() >= hiddenUntil\` (the consumer crashed or was too slow).
            - \`ack(id)\` deletes the message and returns \`true\`, or \`false\` if it is unknown or already acked.
            - \`size()\` counts all unacked messages, hidden or not.
            This is the queue-level view of the ack step: a job is only removed after its handler succeeded.
          `,
          starter: starter('createVisibilityQueue({ visibilityMs, now })'),
          sol: 'export function createVisibilityQueue({ visibilityMs, now }) {\n  const msgs = [];\n  return {\n    send(id, body) {\n      msgs.push({ id, body, receiveCount: 0, hiddenUntil: 0 });\n    },\n    receive() {\n      const m = msgs.find((x) => now() >= x.hiddenUntil);\n      if (!m) return null;\n      m.receiveCount++;\n      m.hiddenUntil = now() + visibilityMs;\n      return { id: m.id, body: m.body, receiveCount: m.receiveCount };\n    },\n    ack(id) {\n      const i = msgs.findIndex((x) => x.id === id);\n      if (i === -1) return false;\n      msgs.splice(i, 1);\n      return true;\n    },\n    size: () => msgs.length,\n  };\n}',
          tests: [
            t('receive hides, ack deletes', CLOCK + "assert.equal(typeof mod.createVisibilityQueue, 'function', 'export createVisibilityQueue'); const c = makeClock(); const q = mod.createVisibilityQueue({ visibilityMs: 1000, now: c.now }); q.send('a', 'A'); q.send('b', 'B'); assert.deepStrictEqual(q.receive(), { id: 'a', body: 'A', receiveCount: 1 }); assert.deepStrictEqual(q.receive(), { id: 'b', body: 'B', receiveCount: 1 }); assert.equal(q.receive(), null); assert.equal(q.ack('a'), true); assert.equal(q.ack('a'), false); assert.equal(q.size(), 1);"),
            t('unacked message reappears at the timeout', CLOCK + "const c = makeClock(); const q = mod.createVisibilityQueue({ visibilityMs: 500, now: c.now }); q.send('job', 1); q.receive(); c.advance(499); assert.equal(q.receive(), null); c.advance(1); assert.deepStrictEqual(q.receive(), { id: 'job', body: 1, receiveCount: 2 });"),
            t('send order among visible messages', CLOCK + "const c = makeClock(); const q = mod.createVisibilityQueue({ visibilityMs: 100, now: c.now }); q.send('x', 0); q.send('y', 0); q.receive(); c.advance(100); assert.equal(q.receive().id, 'x', 'x is visible again and was sent first'); assert.equal(q.receive().id, 'y'); assert.equal(q.size(), 2);"),
          ],
          hints: ['Store hiddenUntil per message, starting at 0 (visible).', 'receive picks the first message with now() >= hiddenUntil.'],
          why: 'A visibility timeout is how a queue survives consumer crashes without losing work: nothing is deleted until the consumer says so. The cost is that a slow-but-alive consumer can see its message handed to someone else, so the same message may be processed twice. The receiveCount is what real queues use to move poison messages to a dead-letter queue after N tries.',
          skills: ['reliability', 'event-driven'],
        },
        {
          slug: 'admission-hysteresis',
          title: 'Back-pressure with high and low water marks',
          prompt: code`
            A producer should pause when the queue is too deep and resume only once it has drained well below that, so it does not flap on and off. This is the same high-water-mark idea as Node streams (course 8) and the backpressure you built in Performance & Caching.
            Export \`createAdmission({ high, low })\` returning \`{ update(depth), state() }\`. The state starts as \`'accepting'\`.
            \`update(depth)\` switches to \`'paused'\` when \`depth >= high\` and back to \`'accepting'\` only when \`depth <= low\`; between the marks the state does not change. It returns the new state.
          `,
          starter: starter('createAdmission({ high, low })'),
          sol: "export function createAdmission({ high, low }) {\n  let current = 'accepting';\n  return {\n    update(depth) {\n      if (current === 'accepting' && depth >= high) current = 'paused';\n      else if (current === 'paused' && depth <= low) current = 'accepting';\n      return current;\n    },\n    state: () => current,\n  };\n}",
          tests: [
            t('pauses at high, resumes at low', "assert.equal(typeof mod.createAdmission, 'function', 'export createAdmission'); const a = mod.createAdmission({ high: 100, low: 20 }); assert.equal(a.state(), 'accepting'); assert.equal(a.update(99), 'accepting'); assert.equal(a.update(100), 'paused'); assert.equal(a.update(50), 'paused', 'between the marks: stay paused'); assert.equal(a.update(20), 'accepting'); assert.equal(a.update(50), 'accepting', 'between the marks: stay accepting');"),
            t('trace without flapping', "const a = mod.createAdmission({ high: 10, low: 5 }); assert.deepStrictEqual([3, 10, 9, 11, 6, 5, 9, 10].map((d) => a.update(d)), ['accepting', 'paused', 'paused', 'paused', 'paused', 'accepting', 'accepting', 'paused']);"),
          ],
          hints: ['The transition you check depends on the current state.', 'Only two transitions exist: accepting to paused at >= high, paused to accepting at <= low.'],
          why: 'A single threshold makes the producer toggle every tick when the depth hovers around it. Two thresholds (hysteresis) give the consumers room to make real progress before new work is admitted again. Thermostats, TCP congestion control and stream highWaterMark settings all use the same trick.',
          skills: ['queues'],
        },
      ],
      ['queues']
    ),
    writtenEx({
      slug: 'review-ticket-email-queue',
      title: 'Design review: confirmation emails for a ticket sale',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'reliability'],
      prompt: code`
        A ticketing site sends a confirmation email inside the checkout request. During the last on-sale, 6,000 checkouts arrived in the first minute, the email provider throttled the site to 20 sends per second, and checkouts timed out.
        A teammate proposes this fix:

        \`\`\`js
        const pending = []; // module-level array in the web process
        app.post('/checkout', async (req, res) => {
          const order = await saveOrder(req.body);
          pending.push({ to: order.email, orderId: order.id });
          res.status(201).json(order);
        });
        setInterval(async () => {
          while (pending.length) await sendEmail(pending.shift());
        }, 1000);
        \`\`\`

        The site runs 4 web instances behind a load balancer and deploys several times a day. Review the proposal: what it gets right, what can go wrong (with numbers), and what you would build instead.
      `,
      starter: 'What it gets right:\n\nRisks:\n\nCapacity math:\n\nRecommended design:\n',
      solution: code`
        What it gets right: it takes the email provider off the checkout path, so a slow or throttled provider no longer makes checkouts time out. That is the core reason to use a queue.

        Risks:
        1. Durability: the array lives in process memory. Every deploy or crash loses every pending email; with several deploys a day during an on-sale, customers silently never get confirmations.
        2. Unbounded growth: nothing limits the array. 6,000 jobs arriving in a minute against 20 sends/s is a backlog that only grows while arrivals exceed 20/s.
        3. No retries or dead-lettering: if sendEmail throws, shift() has already removed the job and the setInterval callback rejects; the email is lost. A failed send also stops the loop until the next tick.
        4. Four instances each send independently with no shared rate limit, so they can exceed the provider's 20/s and get throttled harder.
        5. Overlapping intervals: if one drain takes longer than 1 s, a second loop starts and both shift from the same array.

        Capacity math: 6,000 emails at 20/s is 300 s, so the last customer waits about 5 minutes. That is acceptable for email if the product says so, but must be a known number. Little's law: if checkouts keep arriving at 100/s for 10 minutes the backlog grows by 80/s to 48,000, which takes 40 minutes to drain.

        Recommended design: write an email job in the same transaction as the order (an outbox row) or to a durable queue; run a separate worker pool that acks only after a successful send, retries with backoff, and dead-letters after N attempts; apply one shared rate limit of 20/s; make the send idempotent by keying on orderId so redeliveries do not send duplicates; alert on queue depth and on the age of the oldest job.
      `,
      rubric: [
        { id: 'credits-decoupling', label: 'States that moving the send off the request path is the right instinct and removes provider latency from checkout.' },
        { id: 'durability', label: 'Identifies that an in-memory array loses pending emails on deploy or crash, and connects this to the multiple daily deploys.' },
        { id: 'backlog-math', label: 'Computes the drain time (about 300 seconds for 6,000 emails at 20/s) or another concrete backlog number.' },
        { id: 'retries-and-acks', label: 'Notes that shift() before a successful send loses failed jobs, and asks for ack-after-success, retries with backoff and a dead-letter path.' },
        { id: 'shared-rate-limit', label: 'Points out that four instances sending independently cannot respect a single 20/s provider limit without a shared limiter or a separate worker tier.' },
        { id: 'durable-design', label: 'Recommends a durable queue or outbox with idempotent sends keyed by order id, plus depth or oldest-job-age alerting.' },
      ],
      hints: ['What happens to the array during a deploy?', 'Divide the burst size by the provider\'s send rate.'],
      explanation:
        'The proposal has the right shape (producer writes, worker sends) but the wrong substrate. A queue only improves reliability if it is durable, bounded or monitored, and drained by consumers that ack after success. The capacity math turns "emails might be slow" into a concrete five-minute delay that the product team can accept or reject.',
    }),
    codeEx({
      slug: 'queue-sim-challenge',
      title: 'Challenge: simulate a bounded worker queue',
      difficulty: 3,
      prompt: code`
        Simulate (in plain JS, on discrete ticks) a bounded FIFO queue drained by a pool of identical workers. Export \`simulateQueue({ arrivals, workers, serviceTicks, capacity })\`.

        Each tick \`t = 0, 1, 2, ...\` does, in order:
        1. **Arrive:** \`arrivals[t]\` jobs arrive (0 when \`t\` is past the end of the array). Each is enqueued, remembering its arrival tick, if the queue holds fewer than \`capacity\` jobs; otherwise it is **rejected**.
        2. **Dispatch:** every worker that is free (its busy-until tick is \`<= t\`) takes the oldest queued job, if any. The job waits \`t - arrivalTick\` ticks and the worker is busy until \`t + serviceTicks\`, which is also when the job completes.
        3. Record the queue length after dispatch.

        Stop once \`t\` has passed the last arrival tick **and** the queue is empty. Return
        \`{ completed, rejected, maxDepth, avgWait, finishedAt }\`: jobs dispatched, jobs rejected, the largest recorded queue length, the mean wait rounded to 2 decimals (0 if no jobs), and the tick the last job completes (0 if no jobs).
      `,
      starter: starter('simulateQueue({ arrivals, workers, serviceTicks, capacity })'),
      solution: code`
        export function simulateQueue({ arrivals, workers, serviceTicks, capacity }) {
          const queue = []; // arrival ticks, oldest first
          const busyUntil = new Array(workers).fill(0);
          let completed = 0;
          let rejected = 0;
          let totalWait = 0;
          let maxDepth = 0;
          let finishedAt = 0;
          for (let t = 0; t < arrivals.length || queue.length > 0; t++) {
            const n = arrivals[t] ?? 0;
            for (let i = 0; i < n; i++) {
              if (queue.length < capacity) queue.push(t);
              else rejected++;
            }
            for (let w = 0; w < workers && queue.length > 0; w++) {
              if (busyUntil[w] <= t) {
                const arrivedAt = queue.shift();
                totalWait += t - arrivedAt;
                completed++;
                busyUntil[w] = t + serviceTicks;
                finishedAt = Math.max(finishedAt, busyUntil[w]);
              }
            }
            maxDepth = Math.max(maxDepth, queue.length);
          }
          const avgWait = completed ? Math.round((totalWait / completed) * 100) / 100 : 0;
          return { completed, rejected, maxDepth, avgWait, finishedAt };
        }
      `,
      tests: [
        t('one worker drains a burst', "assert.equal(typeof mod.simulateQueue, 'function', 'export simulateQueue'); assert.deepStrictEqual(mod.simulateQueue({ arrivals: [3, 0, 0], workers: 1, serviceTicks: 1, capacity: 10 }), { completed: 3, rejected: 0, maxDepth: 2, avgWait: 1, finishedAt: 3 });"),
        t('capacity rejects the overflow', 'assert.deepStrictEqual(mod.simulateQueue({ arrivals: [5], workers: 1, serviceTicks: 2, capacity: 2 }), { completed: 2, rejected: 3, maxDepth: 1, avgWait: 1, finishedAt: 4 });'),
        t('more workers cut the wait', 'const one = mod.simulateQueue({ arrivals: [4, 4], workers: 1, serviceTicks: 1, capacity: 100 }); const four = mod.simulateQueue({ arrivals: [4, 4], workers: 4, serviceTicks: 1, capacity: 100 }); assert.deepStrictEqual(one, { completed: 8, rejected: 0, maxDepth: 6, avgWait: 3, finishedAt: 8 }); assert.deepStrictEqual(four, { completed: 8, rejected: 0, maxDepth: 0, avgWait: 0, finishedAt: 2 });'),
        t('workers stay busy for serviceTicks', 'assert.deepStrictEqual(mod.simulateQueue({ arrivals: [2, 1, 0, 1], workers: 2, serviceTicks: 3, capacity: 5 }), { completed: 4, rejected: 0, maxDepth: 1, avgWait: 0.5, finishedAt: 6 });'),
        t('no arrivals', 'assert.deepStrictEqual(mod.simulateQueue({ arrivals: [0, 0], workers: 3, serviceTicks: 1, capacity: 1 }), { completed: 0, rejected: 0, maxDepth: 0, avgWait: 0, finishedAt: 0 });'),
      ],
      hints: [
        'Keep the queue as an array of arrival ticks and one busy-until number per worker.',
        'Loop while t < arrivals.length or the queue is non-empty; arrive first, then dispatch to free workers.',
        'Rejected jobs never enter the queue, so they do not count toward completed or the wait average.',
      ],
      explanation:
        'This turns the lesson\'s queueing ideas into numbers you can compare: adding workers collapses the wait (third test), a small capacity converts backlog into rejections (second test), and long service times keep workers busy so later jobs wait even when the queue is short (fourth test). The fluid depth model in the alternate drill gives a quick estimate; a tick simulation like this captures worker count, service time and the full policy, which is how you would test a scaling plan before buying servers. Ordering the steps (arrive, then dispatch) is part of the contract: change it and every number shifts.',
      skills: ['capacity-estimation', 'queues'],
    }),
  ]
);

// ---------- Lesson: delivery-outbox ----------

const deliveryOutbox = lesson(
  'delivery-outbox',
  'Reliable Events and Fan-out: the Design View',
  `
## Reliable events: the design view

**Recap.** A handler that saves a row and then publishes an event can crash between the two writes, so the **transactional outbox** writes the event as a row in the same database transaction and a relay publishes it afterwards, at least once, which makes every consumer responsible for being idempotent. You build both halves hands-on in **Background Jobs** ([Transactional outbox](/lesson/background-jobs/outbox-observability/transactional-outbox), [Idempotent handlers](/lesson/background-jobs/retries-failures/idempotent-handlers)); here you place them on a system diagram and put a price on them.

### Where the outbox sits on the diagram

\`\`\`text
client -> Orders API -> Orders DB (order row + outbox row, one transaction)
                          |
                          v  (relay polls unsent rows)
                        Relay -> Broker -> Warehouse worker -> Inventory DB (effect + processed id)
                                       -> Email worker -> Email provider
\`\`\`

Three things to check on any diagram that publishes events:

1. **No arrow from the API to the broker.** The only path from a request to the broker goes through the saved row. An API that publishes directly has the dual-write bug, whatever the code says.
2. **The relay is its own box** (or a worker), so a slow broker never slows a request.
3. **Every consumer that changes state owns a store** where it records processed message ids in the same transaction as the effect.

### What it costs

The outbox is cheap but not free, and an interviewer will ask:

- **One extra insert per business write**, inside a transaction you already have.
- **Lag**: events leave seconds (the relay's poll interval) after the commit, so "send the receipt" is never instant.
- **Table growth**: 500 orders/s is about 43 million outbox rows a day. Delete sent rows in batches or partition the table by day.
- **Duplicates**: the relay can publish a row twice after a crash, so every consumer must be idempotent.
- **Ordering**: one relay keeps commit order; several parallel relays only keep order per key (for example per order id).

### Fan-out on write vs fan-out on read

When one event must reach many readers (a post appearing in followers' timelines), you choose where to pay:

- **Fan-out on write (push):** when someone posts, write the post id into every follower's timeline. Reads are cheap (one list), writes cost one insert per follower.
- **Fan-out on read (pull):** store posts per author; when someone opens their timeline, fetch and merge the recent posts of everyone they follow. Writes are cheap, reads cost one fetch per followee.

The arithmetic decides: 1,000 posts/day × 300 followers = 300,000 timeline writes; a celebrity with 10 million followers makes push painful, so real systems mix both.

### Common mistakes

- Drawing the API publishing straight to the broker "and also" writing the database.
- Forgetting the relay's lag when a requirement says "immediately".
- Letting the outbox table grow forever.
- Assuming "exactly-once delivery" from a broker setting instead of designing idempotent effects.
- Choosing fan-out on write without estimating the follower-count tail.
`,
  [
    quiz({
      slug: 'quiz-dual-write',
      prompt: 'A handler runs `await db.insert(order)` and then `await broker.publish(orderPlaced)`. The process crashes between the two calls. What is the result?',
      options: [
        'The order is saved, but no event is ever sent',
        'The database automatically rolls back the order',
        'The broker publishes the event when the process restarts',
        'Nothing is saved, because the two calls form one transaction',
      ],
      answer: 0,
      hints: ['Is there anything that spans both systems?'],
      explanation:
        'The insert already committed, and nothing remembers that a publish was still owed. This is the dual-write problem. The transactional outbox fixes it by writing the event into the same database transaction as the order, so a relay can publish it later even after a crash.',
      skills: ['system-design', 'event-driven'],
    }),
    quiz({
      slug: 'quiz-idempotent-consumer',
      prompt: 'An outbox relay delivers at least once. Which consumer design makes a "credit the wallet" handler safe against duplicates?',
      options: [
        'One transaction: check the id, apply the credit, record the id',
        'Ask the broker for exactly-once delivery and credit on every message',
        'Keep processed ids in an in-memory Set in the consumer process',
        'Apply the credit, then insert the message id in a separate later transaction',
      ],
      answer: 0,
      difficulty: 2,
      hints: ['What happens to each option if the consumer crashes and the message is redelivered?'],
      explanation:
        'Only the first option keeps "effect applied" and "id remembered" atomic: either both happen or neither does, so a redelivery is either a no-op or a clean retry. An in-memory Set forgets on restart, a separate transaction leaves a crash window that double-credits, and exactly-once delivery across a network is not something a broker setting can guarantee end to end.',
      skills: ['idempotency', 'sql-transactions'],
    }),
    quiz({
      slug: 'quiz-celebrity-fanout',
      prompt: 'Most users have about 200 followers, but a few accounts have 20 million. Which timeline design is common in practice?',
      options: [
        'Push for normal accounts, pull for the very large ones',
        'Fan-out on write for everyone, since reads must be fast',
        'Fan-out on read for everyone, since writes must be cheap',
        'Store one global timeline and filter it per user',
      ],
      answer: 0,
      hints: ['Compute the writes caused by a single celebrity post under fan-out on write.'],
      explanation:
        'One celebrity post under pure push means 20 million timeline inserts, which can delay every other post queued behind it. Pure pull makes every timeline read fetch hundreds of authors. The hybrid pushes for the common case and pulls the few huge accounts at read time, which is the design used by large social feeds.',
      skills: ['system-design', 'scalability'],
    }),
    outputEx({
      slug: 'output-outbox-rollback',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE orders (id TEXT PRIMARY KEY, total INTEGER); CREATE TABLE outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, event TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0);');
        function place(id, total) {
          db.exec('BEGIN');
          try {
            db.prepare('INSERT INTO outbox (event) VALUES (?)').run(JSON.stringify({ type: 'order.placed', id }));
            db.prepare('INSERT INTO orders VALUES (?, ?)').run(id, total);
            db.exec('COMMIT');
            return 'committed';
          } catch (err) {
            db.exec('ROLLBACK');
            return 'rolled back';
          }
        }
        const count = (tbl) => db.prepare('SELECT COUNT(*) AS n FROM ' + tbl).get().n;
        console.log(place('o1', 30));
        console.log(place('o1', 99));
        console.log('orders', count('orders'), 'outbox', count('outbox'));
      `,
      difficulty: 2,
      hints: ['The second call inserts its outbox row first, then fails on the duplicate order id.', 'What does ROLLBACK do to the outbox row inserted earlier in the same transaction?'],
      explanation:
        'The first order commits both rows. The second call writes an outbox row, then the duplicate primary key throws; ROLLBACK discards the outbox row too, so the counts stay at 1 and 1. Without the transaction, the database would hold an order.placed event for an order that was never created, and the relay would happily publish it.',
      skills: ['sql-transactions', 'outbox'],
    }),
    outputEx({
      slug: 'output-duplicate-delivery',
      code: code`
        const deliveries = [
          { id: 'm1', amount: 5 },
          { id: 'm2', amount: 7 },
          { id: 'm1', amount: 5 }, // redelivered after a lost ack
        ];
        let naive = 0;
        let safe = 0;
        const seen = new Set();
        for (const m of deliveries) {
          naive += m.amount;
          if (!seen.has(m.id)) {
            seen.add(m.id);
            safe += m.amount;
          }
        }
        console.log('naive', naive);
        console.log('safe', safe);
        console.log('seen', [...seen].join(','));
      `,
      hints: ['The naive consumer adds every delivery; the safe one skips ids it has seen.'],
      explanation:
        'The naive consumer credits m1 twice (5 + 7 + 5 = 17); the deduplicating one credits 12. The Set here lives in memory, which is fine for a demo but forgets everything on restart. The challenge stores processed ids in the database, in the same transaction as the effect.',
      skills: ['idempotency'],
    }),
    ...drills(
      [
        {
          slug: 'idempotent-consumer',
          title: 'An idempotent consumer wrapper',
          reviewOf: `${C}/delivery-outbox/exactly-once-effects-challenge`,
          prompt: code`
            An idempotent consumer remembers processed message ids and skips repeats. Build the consumer-side wrapper with a reportable outcome.
            Export \`createIdempotentConsumer(handler)\` returning \`{ process(msg), processedIds() }\`. Each \`msg\` has a string \`id\`.
            - \`process\` calls \`handler(msg)\` the first time an id is seen and returns \`{ status: 'processed', result }\` with the handler's return value.
            - For a repeated id it does **not** call the handler and returns \`{ status: 'duplicate' }\`.
            - If the handler throws, the id is **not** remembered (so a redelivery can retry) and the error propagates.
            - \`processedIds()\` returns the remembered ids in first-processed order.
          `,
          starter: starter('createIdempotentConsumer(handler)'),
          sol: "export function createIdempotentConsumer(handler) {\n  const done = new Set();\n  return {\n    process(msg) {\n      if (done.has(msg.id)) return { status: 'duplicate' };\n      const result = handler(msg);\n      done.add(msg.id);\n      return { status: 'processed', result };\n    },\n    processedIds: () => [...done],\n  };\n}",
          tests: [
            t('duplicates skip the handler', "assert.equal(typeof mod.createIdempotentConsumer, 'function', 'export createIdempotentConsumer'); let total = 0; const c = mod.createIdempotentConsumer((m) => (total += m.amount)); assert.deepStrictEqual(c.process({ id: 'a', amount: 5 }), { status: 'processed', result: 5 }); assert.deepStrictEqual(c.process({ id: 'a', amount: 5 }), { status: 'duplicate' }); c.process({ id: 'b', amount: 2 }); assert.equal(total, 7); assert.deepStrictEqual(c.processedIds(), ['a', 'b']);"),
            t('a failure is retried on redelivery', "let calls = 0; const c = mod.createIdempotentConsumer((m) => { calls++; if (calls === 1) throw new Error('db down'); return 'ok'; }); assert.throws(() => c.process({ id: 'x' }), /db down/); assert.deepStrictEqual(c.processedIds(), []); assert.deepStrictEqual(c.process({ id: 'x' }), { status: 'processed', result: 'ok' }); assert.equal(calls, 2);"),
          ],
          hints: ['Check the Set before calling the handler.', 'Add the id only after the handler returns, so a throw leaves it unrecorded.'],
          why: 'Recording the id after success means failures stay retryable while successes become no-ops on redelivery. The weakness is the in-memory Set: it is lost on restart, and the effect and the record are two separate steps. The challenge fixes both by storing the id in the database inside the same transaction as the effect.',
          skills: ['idempotency', 'event-driven'],
        },
        {
          slug: 'place-order-outbox',
          title: 'Write an order and its outbox event atomically',
          prompt: code`
            Use real \`node:sqlite\`. The test creates
            \`orders(id TEXT PRIMARY KEY, total INTEGER NOT NULL CHECK (total > 0))\` and
            \`outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, event TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0)\`.
            Export \`placeOrder(db, order)\` where \`order\` is \`{ id, total }\`. In **one transaction** insert the order and an outbox row whose \`event\` is \`JSON.stringify({ type: 'order.placed', orderId: order.id, total: order.total })\`.
            On any error, roll back (so neither row remains) and rethrow. On success return the new outbox row id as a number.
          `,
          starter: starter('placeOrder(db, order)'),
          sol: "export function placeOrder(db, order) {\n  db.exec('BEGIN');\n  try {\n    db.prepare('INSERT INTO orders (id, total) VALUES (?, ?)').run(order.id, order.total);\n    const r = db.prepare('INSERT INTO outbox (event) VALUES (?)').run(JSON.stringify({ type: 'order.placed', orderId: order.id, total: order.total }));\n    db.exec('COMMIT');\n    return Number(r.lastInsertRowid);\n  } catch (err) {\n    db.exec('ROLLBACK');\n    throw err;\n  }\n}",
          tests: [
            t('writes both rows', ORDERS_DB + "assert.equal(typeof mod.placeOrder, 'function', 'export placeOrder'); assert.equal(mod.placeOrder(db, { id: 'o1', total: 40 }), 1); assert.equal(mod.placeOrder(db, { id: 'o2', total: 15 }), 2); const row = db.prepare('SELECT event, sent FROM outbox WHERE id = 2').get(); assert.deepStrictEqual(JSON.parse(row.event), { type: 'order.placed', orderId: 'o2', total: 15 }); assert.equal(row.sent, 0);"),
            t('a failing order leaves no outbox row', ORDERS_DB + "mod.placeOrder(db, { id: 'o1', total: 40 }); assert.throws(() => mod.placeOrder(db, { id: 'o1', total: 99 })); assert.throws(() => mod.placeOrder(db, { id: 'o3', total: 0 })); assert.equal(count('orders'), 1); assert.equal(count('outbox'), 1);"),
            t('connection usable after a rollback', ORDERS_DB + "assert.throws(() => mod.placeOrder(db, { id: 'bad', total: -1 })); assert.equal(mod.placeOrder(db, { id: 'ok', total: 5 }) > 0, true); assert.equal(count('outbox'), 1);"),
          ],
          hints: ["Wrap both inserts between db.exec('BEGIN') and db.exec('COMMIT').", "In catch, run db.exec('ROLLBACK') before rethrowing.", 'run() returns { lastInsertRowid }, which may be a BigInt: wrap it in Number().'],
          why: 'The outbox turns "save and publish" into a single local transaction. The CHECK constraint failure in the tests shows why the order of inserts does not matter: whichever insert fails, ROLLBACK removes the other. The relay is a separate step, which is the next exercise.',
          skills: ['sql-transactions', 'outbox'],
        },
        {
          slug: 'relay-outbox',
          title: 'An outbox relay',
          prompt: code`
            The relay publishes unsent outbox rows to the broker (here a simulated async \`publish(event)\` function). Tables are as in the previous exercise.
            Export \`async relayOutbox(db, publish, limit)\`:
            - Select up to \`limit\` rows with \`sent = 0\`, in ascending \`id\` order.
            - For each, \`await publish(JSON.parse(row.event))\`, and **only after it resolves** set that row's \`sent = 1\`.
            - If a publish throws, stop immediately (leave that row and later rows unsent) and return the count published so far.
            - Return the number of rows published.
          `,
          starter: asyncStarter('relayOutbox(db, publish, limit)'),
          sol: "export async function relayOutbox(db, publish, limit) {\n  const rows = db.prepare('SELECT id, event FROM outbox WHERE sent = 0 ORDER BY id LIMIT ?').all(limit);\n  const mark = db.prepare('UPDATE outbox SET sent = 1 WHERE id = ?');\n  let published = 0;\n  for (const row of rows) {\n    try {\n      await publish(JSON.parse(row.event));\n    } catch {\n      break;\n    }\n    mark.run(row.id);\n    published++;\n  }\n  return published;\n}",
          tests: [
            t('publishes in order and marks sent', ORDERS_DB + "assert.equal(typeof mod.relayOutbox, 'function', 'export relayOutbox'); const ins = db.prepare('INSERT INTO outbox (event) VALUES (?)'); for (const n of [1, 2, 3]) ins.run(JSON.stringify({ n })); const got = []; assert.equal(await mod.relayOutbox(db, async (e) => { got.push(e.n); }, 2), 2); assert.deepStrictEqual(got, [1, 2]); assert.equal(await mod.relayOutbox(db, async (e) => { got.push(e.n); }, 10), 1); assert.deepStrictEqual(got, [1, 2, 3]); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM outbox WHERE sent = 0').get().n, 0);"),
            t('stops at the first failure', ORDERS_DB + "const ins = db.prepare('INSERT INTO outbox (event) VALUES (?)'); for (const n of [1, 2, 3]) ins.run(JSON.stringify({ n })); const got = []; const flaky = async (e) => { if (e.n === 2) throw new Error('broker down'); got.push(e.n); }; assert.equal(await mod.relayOutbox(db, flaky, 10), 1); assert.deepStrictEqual(got, [1]); const unsent = db.prepare('SELECT id FROM outbox WHERE sent = 0 ORDER BY id').all().map((r) => r.id); assert.deepStrictEqual(unsent, [2, 3]);"),
            t('a row is not marked before publish resolves', ORDERS_DB + "db.prepare('INSERT INTO outbox (event) VALUES (?)').run('{}'); let sentDuring; await mod.relayOutbox(db, async () => { sentDuring = db.prepare('SELECT sent FROM outbox WHERE id = 1').get().sent; }, 1); assert.equal(sentDuring, 0, 'mark sent only after publish'); assert.equal(db.prepare('SELECT sent FROM outbox WHERE id = 1').get().sent, 1);"),
          ],
          hints: ['SELECT ... WHERE sent = 0 ORDER BY id LIMIT ?', 'await publish first, then run the UPDATE.', 'Use try/catch around publish and break on failure.'],
          why: 'Publish-then-mark is what makes the relay at-least-once: a crash after publish but before the UPDATE republishes the row later, which is a duplicate, never a loss. Mark-then-publish would be at-most-once and could lose events. Stopping at the first failure preserves order for the rows that follow.',
          skills: ['event-driven', 'outbox'],
        },
        {
          slug: 'push-feed',
          title: 'Fan-out on write simulation',
          prompt: code`
            Simulate push timelines in memory. Export \`createPushFeed()\` returning \`{ follow(follower, author), post(author, postId, ts), timeline(user, limit) }\`.
            - \`post\` appends \`{ postId, ts }\` to the timeline inbox of **every current follower** of \`author\` and returns the number of inbox writes (the fan-out cost). The author's own inbox is not written.
            - Following someone later does **not** backfill their older posts (that is a property of push).
            - \`timeline(user, limit)\` returns up to \`limit\` post ids from the user's inbox, newest \`ts\` first. Unknown users get \`[]\`.
          `,
          starter: starter('createPushFeed()'),
          sol: 'export function createPushFeed() {\n  const followers = new Map(); // author -> Set of followers\n  const inbox = new Map(); // user -> [{ postId, ts }]\n  return {\n    follow(follower, author) {\n      if (!followers.has(author)) followers.set(author, new Set());\n      followers.get(author).add(follower);\n    },\n    post(author, postId, ts) {\n      const fs = followers.get(author) ?? new Set();\n      for (const f of fs) {\n        if (!inbox.has(f)) inbox.set(f, []);\n        inbox.get(f).push({ postId, ts });\n      }\n      return fs.size;\n    },\n    timeline(user, limit) {\n      return [...(inbox.get(user) ?? [])].sort((a, b) => b.ts - a.ts).slice(0, limit).map((e) => e.postId);\n    },\n  };\n}',
          tests: [
            t('posts land in follower inboxes', "assert.equal(typeof mod.createPushFeed, 'function', 'export createPushFeed'); const f = mod.createPushFeed(); f.follow('ann', 'bo'); f.follow('cy', 'bo'); f.follow('ann', 'di'); assert.equal(f.post('bo', 'p1', 10), 2); assert.equal(f.post('di', 'p2', 20), 1); assert.equal(f.post('bo', 'p3', 30), 2); assert.deepStrictEqual(f.timeline('ann', 10), ['p3', 'p2', 'p1']); assert.deepStrictEqual(f.timeline('cy', 1), ['p3']); assert.deepStrictEqual(f.timeline('bo', 5), []);"),
            t('no backfill on a later follow', "const f = mod.createPushFeed(); f.post('bo', 'old', 1); f.follow('ann', 'bo'); f.post('bo', 'new', 2); assert.deepStrictEqual(f.timeline('ann', 10), ['new']);"),
            t('duplicate follow counts once', "const f = mod.createPushFeed(); f.follow('a', 'b'); f.follow('a', 'b'); assert.equal(f.post('b', 'x', 1), 1); assert.deepStrictEqual(f.timeline('nobody', 3), []);"),
          ],
          hints: ['Keep a Map from author to a Set of followers and a Map from user to an inbox array.', 'Sort a copy of the inbox by ts descending before slicing.'],
          why: 'The returned write count is the cost the feedCost estimate predicted: one insert per follower. The no-backfill test shows a real product consequence of push: a new follower sees nothing until the author posts again, unless you add a backfill job. Reads, on the other hand, touch only one inbox.',
          skills: ['system-design', 'fan-out'],
        },
        {
          slug: 'pull-timeline',
          title: 'Fan-out on read: merge at read time',
          prompt: code`
            Export \`pullTimeline(follows, posts, user, limit)\` where \`follows\` is \`{ [user]: [author, ...] }\` and \`posts\` is an array of \`{ id, author, ts }\` (any order).
            Return \`{ ids, fetchedAuthors }\`: \`ids\` are up to \`limit\` post ids by authors the user follows, newest \`ts\` first; \`fetchedAuthors\` is how many authors had to be read (the length of the user's follow list, 0 if none).
            Unlike push, posts written **before** the follow are included, because nothing is precomputed.
          `,
          starter: starter('pullTimeline(follows, posts, user, limit)'),
          sol: 'export function pullTimeline(follows, posts, user, limit) {\n  const authors = new Set(follows[user] ?? []);\n  const ids = posts\n    .filter((p) => authors.has(p.author))\n    .sort((a, b) => b.ts - a.ts)\n    .slice(0, limit)\n    .map((p) => p.id);\n  return { ids, fetchedAuthors: authors.size };\n}',
          tests: [
            t('merges followed authors newest first', "assert.equal(typeof mod.pullTimeline, 'function', 'export pullTimeline'); const posts = [{ id: 'a1', author: 'a', ts: 5 }, { id: 'b1', author: 'b', ts: 9 }, { id: 'c1', author: 'c', ts: 7 }, { id: 'a2', author: 'a', ts: 8 }]; assert.deepStrictEqual(mod.pullTimeline({ me: ['a', 'b'] }, posts, 'me', 10), { ids: ['b1', 'a2', 'a1'], fetchedAuthors: 2 }); assert.deepStrictEqual(mod.pullTimeline({ me: ['a', 'b', 'c'] }, posts, 'me', 2), { ids: ['b1', 'a2'], fetchedAuthors: 3 });"),
            t('user with no follows', "assert.deepStrictEqual(mod.pullTimeline({}, [{ id: 'x', author: 'y', ts: 1 }], 'loner', 5), { ids: [], fetchedAuthors: 0 });"),
            t('does not mutate input', "const posts = [{ id: 'p', author: 'a', ts: 1 }, { id: 'q', author: 'a', ts: 2 }]; mod.pullTimeline({ u: ['a'] }, posts, 'u', 5); assert.deepStrictEqual(posts.map((p) => p.id), ['p', 'q']);"),
          ],
          hints: ['Turn the follow list into a Set, then filter posts by author.', 'filter() returns a new array, so sorting it does not touch the input.'],
          why: 'Pull does the work at read time: each timeline read touches every followee, which is what fetchedAuthors reports. It needs no backfill and no fan-out storage, which is why it suits celebrity accounts in a hybrid design. In a real system each author fetch is a database or cache call, and merging k sorted per-author lists replaces the full sort.',
          skills: ['data-transformation', 'fan-out'],
        },
      ],
      ['event-driven']
    ),
    writtenEx({
      slug: 'review-wallet-events',
      title: 'Design review: wallet top-up events',
      format: 'pr-review',
      difficulty: 2,
      skills: ['idempotency', 'event-driven'],
      prompt: code`
        A wallet service handles card top-ups. The PR under review:

        \`\`\`js
        app.post('/topups', async (req, res) => {
          const topup = await db.run('INSERT INTO topups (id, user_id, amount) VALUES (?, ?, ?)', [uuid(), req.user.id, req.body.amount]);
          await broker.publish('topup.completed', { userId: req.user.id, amount: req.body.amount });
          res.status(201).json(topup);
        });

        // balance-service consumer
        broker.subscribe('topup.completed', async (msg) => {
          await db.run('UPDATE balances SET amount = amount + ? WHERE user_id = ?', [msg.amount, msg.userId]);
          await sms.send(msg.userId, 'Your wallet was topped up');
        });
        \`\`\`

        The broker delivers at least once. Mobile clients retry POST /topups on network timeouts. Write a review covering every way a user can end up with a wrong balance or duplicate SMS, and the design you would ask for.
      `,
      starter: 'Failure scenarios:\n\nRequested design:\n\nTests:\n',
      solution: code`
        Failure scenarios:
        1. Dual write: if the process crashes after the INSERT and before publish, the top-up is recorded but the balance is never credited. Reversing the order would credit money that was never recorded.
        2. Duplicate delivery: the broker is at-least-once, and the consumer has no dedupe. A redelivered topup.completed credits the balance twice.
        3. The event has no id at all, so even a careful consumer could not dedupe; it needs the topup id as the message id.
        4. Client retries: a POST retried after a timeout creates a second topup row with a fresh uuid(). The server must accept an Idempotency-Key header (as in API Design) and return the original result for a repeat key.
        5. The UPDATE and the SMS are not atomic with any dedupe record; if the SMS call throws after the UPDATE, the message is redelivered and the balance is credited again.

        Requested design: insert the topup and an outbox row in one transaction, keyed by a client-supplied idempotency key (unique constraint). A relay publishes outbox rows with message id = topup id. The consumer, in one transaction, inserts the message id into processed_messages (primary key) and applies the UPDATE; a duplicate key means skip. The SMS is a separate downstream step triggered after commit, deduped by message id at the SMS step too, so a retry cannot double-text.

        Tests: kill the handler between the two writes (outbox row must exist); deliver the same message twice (balance credited once); make the SMS throw then redeliver (balance still credited once); POST twice with the same Idempotency-Key (one topup row).
      `,
      rubric: [
        { id: 'dual-write', label: 'Identifies the crash window between the INSERT and the publish and proposes a transactional outbox.' },
        { id: 'consumer-dedupe', label: 'Explains that at-least-once delivery double-credits the balance and requires a message id recorded atomically with the UPDATE.' },
        { id: 'message-id', label: 'Notes that the published event lacks a stable id (such as the topup id) to deduplicate on.' },
        { id: 'client-retry', label: 'Identifies client retries creating duplicate top-ups and asks for an Idempotency-Key with a unique constraint.' },
        { id: 'side-effects', label: 'Separates the SMS from the balance transaction and makes it safe against redelivery.' },
        { id: 'tests', label: 'Proposes concrete tests that inject a crash or duplicate delivery and assert the balance changes exactly once.' },
      ],
      hints: ['There are two independent sources of duplicates: the client and the broker.', 'For each await, ask what happens if the process dies right after it.'],
      explanation:
        'Money-moving flows combine every lesson in this module: the outbox removes the dual-write gap, idempotency keys stop client retries from creating duplicates, and a processed-messages table written in the same transaction as the effect makes redelivery harmless. External side effects like SMS cannot join the database transaction, so they need their own dedupe.',
    }),
    codeEx({
      slug: 'exactly-once-effects-challenge',
      title: 'Challenge: an exactly-once-effect consumer in SQLite',
      difficulty: 3,
      prompt: code`
        Delivery is at least once, but the **effect** must happen exactly once. Use real \`node:sqlite\`. The test creates
        \`accounts(id TEXT PRIMARY KEY, balance INTEGER NOT NULL)\` with alice = 100 and bob = 20, and \`processed(message_id TEXT PRIMARY KEY)\`.

        Export \`consumeTransfer(db, msg)\` where \`msg\` is \`{ id, from, to, amount }\`. Inside **one transaction**:
        1. If \`processed\` already contains \`msg.id\`, change nothing and return \`'duplicate'\`.
        2. If the \`from\` account is missing or its balance is less than \`amount\`, throw \`Error('insufficient funds')\`.
        3. Debit \`from\`, then credit \`to\`. If \`to\` does not exist, throw \`Error('unknown account')\`; the debit must be undone.
        4. Insert \`msg.id\` into \`processed\` and return \`'applied'\`.

        Any thrown error must roll back the whole transaction (no balance change, no processed row) and propagate, so the broker can redeliver and a later attempt can succeed. The connection must remain usable afterwards.
      `,
      starter: starter('consumeTransfer(db, msg)'),
      solution: code`
        export function consumeTransfer(db, msg) {
          db.exec('BEGIN');
          try {
            const seen = db.prepare('SELECT 1 FROM processed WHERE message_id = ?').get(msg.id);
            if (seen) {
              db.exec('COMMIT');
              return 'duplicate';
            }
            const from = db.prepare('SELECT balance FROM accounts WHERE id = ?').get(msg.from);
            if (!from || from.balance < msg.amount) throw new Error('insufficient funds');
            db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(msg.amount, msg.from);
            const credited = db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(msg.amount, msg.to);
            if (credited.changes === 0) throw new Error('unknown account');
            db.prepare('INSERT INTO processed (message_id) VALUES (?)').run(msg.id);
            db.exec('COMMIT');
            return 'applied';
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('applies once, then reports duplicate', BANK_DB + "assert.equal(typeof mod.consumeTransfer, 'function', 'export consumeTransfer'); const m = { id: 'm1', from: 'alice', to: 'bob', amount: 30 }; assert.equal(mod.consumeTransfer(db, m), 'applied'); assert.equal(mod.consumeTransfer(db, m), 'duplicate'); assert.equal(mod.consumeTransfer(db, m), 'duplicate'); assert.equal(bal('alice'), 70); assert.equal(bal('bob'), 50); assert.equal(nProcessed(), 1);"),
        t('insufficient funds rolls back and stays retryable', BANK_DB + "const m = { id: 'm2', from: 'bob', to: 'alice', amount: 50 }; assert.throws(() => mod.consumeTransfer(db, m), /insufficient funds/); assert.equal(nProcessed(), 0); assert.equal(bal('bob'), 20); db.exec(\"UPDATE accounts SET balance = 60 WHERE id = 'bob'\"); assert.equal(mod.consumeTransfer(db, m), 'applied', 'redelivery succeeds later'); assert.equal(bal('bob'), 10); assert.equal(bal('alice'), 150);"),
        t('unknown destination undoes the debit', BANK_DB + "assert.throws(() => mod.consumeTransfer(db, { id: 'm3', from: 'alice', to: 'zed', amount: 10 }), /unknown account/); assert.equal(bal('alice'), 100, 'debit must be rolled back'); assert.equal(nProcessed(), 0);"),
        t('missing source account', BANK_DB + "assert.throws(() => mod.consumeTransfer(db, { id: 'm4', from: 'ghost', to: 'bob', amount: 1 }), /insufficient funds/); assert.equal(bal('bob'), 20);"),
        t('connection usable after failures', BANK_DB + "assert.throws(() => mod.consumeTransfer(db, { id: 'x', from: 'alice', to: 'nope', amount: 1 })); assert.equal(mod.consumeTransfer(db, { id: 'y', from: 'alice', to: 'bob', amount: 1 }), 'applied'); assert.equal(bal('alice'), 99); assert.equal(nProcessed(), 1);"),
      ],
      hints: [
        "Open with db.exec('BEGIN') and wrap everything in try/catch with ROLLBACK in the catch.",
        'Check processed first; a duplicate is not an error, so commit (or roll back) and return.',
        'The credit UPDATE reports .changes; 0 changes means the destination does not exist.',
      ],
      explanation:
        'This is the database-backed version of the idempotent consumer: the processed-id insert and the balance updates commit together, so a redelivery either finds the id (and does nothing) or finds no trace of an earlier attempt (and runs cleanly). Rolling back on every error keeps failures retryable, which is what at-least-once delivery needs. The unknown-account test proves atomicity: the debit had already run when the error was detected, and ROLLBACK undid it. The transactions are those of SQL & Data Modeling; the idempotency is a message-id dedupe, made crash-safe by storing it in the same transaction.',
      skills: ['idempotency', 'sql-transactions'],
    }),
  ]
);

export default module_('async-queues', 'Async Work & Queues', [queuesBackpressure, deliveryOutbox]);
