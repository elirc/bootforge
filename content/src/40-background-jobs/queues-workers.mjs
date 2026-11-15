import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, SA, CLOCK, DEFER } from './_jobs.mjs';

const M = 'queues-workers';

// ---------- Lesson 1: an in-memory queue ----------

const inMemoryQueue = lesson('in-memory-queue', 'Building an in-memory queue', `
## What a job queue has to do

A plain FIFO queue only needs two operations: add to the back, take from the front. A **job** queue needs more, because jobs have timing and because workers fail:

1. **Delays.** A job with \`runAt\` in the future must not be handed out yet.
2. **Priority.** A password-reset email should jump ahead of a nightly report.
3. **Leases.** When a worker takes a job, the job must not disappear. It is *leased* (also called *reserved* or made *invisible*) for a visibility timeout. If the worker **acks** in time, the job is deleted. If the worker crashes, the lease expires and the job becomes available again.

Leases are how real brokers (SQS, BullMQ, Sidekiq's reliable fetch) give **at-least-once** delivery. The cost is that a slow worker whose lease expires may see its job handed to someone else, so a late ack must be rejected. A per-delivery **token** solves that: each reservation gets a new token, and only the current token can ack.

### Worked example: reserve with a lease

\`\`\`js
function reserve(jobs, now, visibilityMs) {
  const job = jobs.find((j) => j.runAt <= now && (j.leaseUntil === null || j.leaseUntil <= now));
  if (!job) return null;
  job.attempt += 1;
  job.token = job.id + ':' + job.attempt;
  job.leaseUntil = now + visibilityMs;
  return { id: job.id, token: job.token };
}
\`\`\`

Line by line: find the first job that is due and not currently leased (an expired lease counts as free). Bump its attempt counter and mint a token from it, so a second delivery gets a different token. Set the lease deadline. The worker later calls \`ack(token)\`; the queue deletes the job only if that token is still the current one and the lease has not expired.

Time comes from an injected clock. Every queue in this course takes \`clock.now()\` instead of calling \`Date.now()\`, so tests can jump forward 30 seconds instantly and get the same result every run.

### Common mistakes

- Using \`array.shift()\` on a huge array. Each call moves every remaining element. Keep a head index instead.
- Deleting a job when it is handed out. A crash then loses it.
- Accepting an ack from a worker whose lease already expired. The job may be running somewhere else, and the late ack deletes it out from under that worker.
- Sorting by priority with an unstable rule, so equal-priority jobs run out of order.
`, [
  quiz({
    slug: 'quiz-shift-cost',
    prompt: 'A queue stores jobs in an array and takes from the front with `jobs.shift()`. It holds 1,000,000 jobs. What is the problem?',
    options: [
      'Each `shift()` moves every remaining element, so draining the queue is quadratic',
      '`shift()` takes from the back of the array, so the queue silently behaves like a stack',
      '`shift()` does not return the removed element',
      'Arrays cannot hold a million objects',
    ],
    answer: 0,
    hints: ['After removing index 0, where does the old index 1 live?'],
    explanation: '`shift()` re-indexes the whole array, so it costs O(n) per call. A head index that moves forward (and an occasional compaction) makes dequeue O(1).',
  }),
  outputEx({
    slug: 'output-priority-order',
    code: code`
      const jobs = [];
      let seq = 0;
      const add = (name, priority) => jobs.push({ name, priority, seq: seq++ });
      add('email', 0);
      add('charge', 10);
      add('report', 0);
      add('refund', 10);
      jobs.sort((a, b) => b.priority - a.priority || a.seq - b.seq);
      console.log(jobs.map((j) => j.name).join(' '));
    `,
    hints: ['Higher priority first. What breaks a tie?'],
    explanation: 'The comparator sorts by priority descending, then by insertion sequence ascending. Both priority-10 jobs come first in the order they were added, then the two priority-0 jobs, also in order.',
  }),
  stepsEx({
    slug: 'worked-lease-tokens',
    title: 'Why leases need tokens',
    prompt: 'Follow one job through a slow worker and a lease expiry. Predict what the queue should do.',
    steps: [
      { text: 'The visibility timeout is 30 s. Worker A reserves job 7 at t=0 and gets token `7:1`. The lease lasts until t=30 s.',
        question: 'Worker A is stuck in a slow API call. What happens at t=30 s?', options: ['The lease expires and job 7 becomes available again', 'Job 7 is deleted', 'Worker A is killed by the queue so the job can move on'], answer: 0 },
      { text: 'At t=30 s the lease expires. At t=31 s worker B reserves job 7 and gets token `7:2`, with a lease until t=61 s.',
        question: 'At t=40 s worker A finally finishes and calls `ack("7:1")`. What should the queue do?', options: ['Reject it: token 7:1 is no longer current', 'Delete job 7', 'Extend worker B\'s lease to cover worker A\'s ack'], answer: 0 },
      { text: 'If the queue accepted A\'s ack, it would delete job 7 while B is still running it. If B then failed, its retry would be lost. The token check rejects the stale ack.',
        question: 'What does this scenario mean for the handler code?', options: ['It can run twice, so it must be idempotent', 'It always runs exactly once', 'It must finish within 1 second or it is dropped'], answer: 0 },
      { text: 'Workers A and B each ran job 7. Leases give **at-least-once** delivery, never exactly-once. That is why a later lesson makes handlers idempotent, and why the visibility timeout should comfortably exceed a normal run.' },
    ],
    hints: ['A lease is a time-limited claim, not ownership forever.'],
    explanation: 'Tokens tie an ack to one specific delivery. Without them, a slow worker can delete work that has already been handed to someone else.',
  }),
  codeEx({
    slug: 'fifo-queue',
    title: 'A FIFO queue with a head index',
    difficulty: 1,
    prompt:
      'Export `createQueue()` returning `{ enqueue(item), dequeue(), peek(), size() }`. `enqueue` adds to the back and returns the new size. `dequeue` removes and returns the front item, or `undefined` when empty. `peek` returns the front item without removing it. Do not use `shift()`: keep a head index so dequeue does not move the other elements.',
    starter: S('createQueue()'),
    solution: code`
      export function createQueue() {
        let items = [];
        let head = 0;
        return {
          enqueue(item) {
            items.push(item);
            return items.length - head;
          },
          dequeue() {
            if (head === items.length) return undefined;
            const item = items[head];
            items[head] = undefined;
            head += 1;
            if (head > 1024 && head * 2 > items.length) {
              items = items.slice(head);
              head = 0;
            }
            return item;
          },
          peek() {
            return head < items.length ? items[head] : undefined;
          },
          size() {
            return items.length - head;
          },
        };
      }
    `,
    tests: [
      t('first in, first out', `${has('createQueue')}
        const q = mod.createQueue();
        assert.equal(q.enqueue('a'), 1); assert.equal(q.enqueue('b'), 2); assert.equal(q.enqueue('c'), 3);
        assert.equal(q.peek(), 'a'); assert.equal(q.size(), 3);
        assert.equal(q.dequeue(), 'a'); assert.equal(q.dequeue(), 'b');
        assert.equal(q.enqueue('d'), 2);
        assert.equal(q.dequeue(), 'c'); assert.equal(q.dequeue(), 'd');
        assert.equal(q.dequeue(), undefined); assert.equal(q.peek(), undefined); assert.equal(q.size(), 0);`),
      t('handles many items and falsy values', `${has('createQueue')}
        const q = mod.createQueue();
        q.enqueue(0); q.enqueue(''); q.enqueue(null);
        assert.equal(q.dequeue(), 0); assert.equal(q.dequeue(), ''); assert.equal(q.dequeue(), null);
        for (let i = 0; i < 5000; i++) q.enqueue(i);
        for (let i = 0; i < 4000; i++) assert.equal(q.dequeue(), i);
        assert.equal(q.size(), 1000); assert.equal(q.peek(), 4000);`),
    ],
    hints: ['Store items in an array and a `head` number that points at the front.', 'Size is `items.length - head`.'],
    explanation: 'Moving a head index instead of shifting makes dequeue constant time. The occasional `slice` compaction stops the array from growing forever as the head advances.',
    skills: ['background-jobs'],
  }),
  fnEx({
    slug: 'promote-due',
    title: 'Promote due jobs',
    difficulty: 1,
    prompt: 'Export `promoteDue(jobs, now)` returning `{ jobs, promoted }`. `jobs` is a new array where every `scheduled` job with `runAt <= now` becomes `{ ...job, status: "queued" }` and every other job is unchanged. `promoted` lists the ids that changed, in order.',
    fn: 'promoteDue',
    cases: [
      { args: [[{ id: 'a', status: 'scheduled', runAt: 100 }, { id: 'b', status: 'scheduled', runAt: 500 }, { id: 'c', status: 'queued', runAt: 0 }], 100],
        expect: { jobs: [{ id: 'a', status: 'queued', runAt: 100 }, { id: 'b', status: 'scheduled', runAt: 500 }, { id: 'c', status: 'queued', runAt: 0 }], promoted: ['a'] } },
      { args: [[{ id: 'x', status: 'active', runAt: 0 }, { id: 'y', status: 'scheduled', runAt: 10 }, { id: 'z', status: 'scheduled', runAt: 20 }], 1000],
        expect: { jobs: [{ id: 'x', status: 'active', runAt: 0 }, { id: 'y', status: 'queued', runAt: 10 }, { id: 'z', status: 'queued', runAt: 20 }], promoted: ['y', 'z'] } },
      { args: [[], 5], expect: { jobs: [], promoted: [] } },
    ],
    starter: S('promoteDue(jobs, now)'),
    solution: code`
      export function promoteDue(jobs, now) {
        const promoted = [];
        const next = jobs.map((job) => {
          if (job.status !== 'scheduled' || job.runAt > now) return job;
          promoted.push(job.id);
          return { ...job, status: 'queued' };
        });
        return { jobs: next, promoted };
      }
    `,
    hints: ['`map` over the jobs and collect ids as you change them.'],
    explanation: 'Many queues keep delayed jobs in a separate sorted set and move them into the ready list when they come due. Doing it as a pure function makes the promotion step easy to test with any `now`.',
    skills: ['background-jobs', 'immutability'],
  }),
  codeEx({
    slug: 'delayed-queue',
    title: 'A queue with delays',
    prompt:
      'Export `createDelayedQueue(clock)`, where `clock.now()` returns the current time in ms. Return:\n\n' +
      '- `enqueue(job, { delayMs = 0 } = {})`: the job becomes ready at `clock.now() + delayMs`.\n' +
      '- `dequeue()`: remove and return the ready job (ready time `<= now`) with the **earliest** ready time; ties go to the job enqueued first. Return `null` when nothing is ready.\n' +
      '- `nextRunAt()`: the earliest ready time among all stored jobs, or `null` when empty.\n' +
      '- `size()`: the number of stored jobs, ready or not.',
    starter: S('createDelayedQueue(clock)'),
    solution: code`
      export function createDelayedQueue(clock) {
        const entries = [];
        return {
          enqueue(job, { delayMs = 0 } = {}) {
            entries.push({ job, runAt: clock.now() + delayMs });
          },
          dequeue() {
            const now = clock.now();
            let best = -1;
            for (let i = 0; i < entries.length; i++) {
              if (entries[i].runAt > now) continue;
              if (best < 0 || entries[i].runAt < entries[best].runAt) best = i;
            }
            return best < 0 ? null : entries.splice(best, 1)[0].job;
          },
          nextRunAt() {
            return entries.length ? Math.min(...entries.map((e) => e.runAt)) : null;
          },
          size() {
            return entries.length;
          },
        };
      }
    `,
    tests: [
      t('delayed jobs wait for the clock', `${CLOCK}\n${has('createDelayedQueue')}
        const clock = makeClock(1000);
        const q = mod.createDelayedQueue(clock);
        q.enqueue({ id: 'later' }, { delayMs: 5000 });
        q.enqueue({ id: 'now' });
        assert.deepStrictEqual(q.dequeue(), { id: 'now' });
        assert.equal(q.dequeue(), null, 'later is not ready yet');
        assert.equal(q.nextRunAt(), 6000); assert.equal(q.size(), 1);
        clock.advance(4999); assert.equal(q.dequeue(), null);
        clock.advance(1); assert.deepStrictEqual(q.dequeue(), { id: 'later' });
        assert.equal(q.nextRunAt(), null); assert.equal(q.size(), 0);`),
      t('oldest ready time first, ties in insertion order', `${CLOCK}\n${has('createDelayedQueue')}
        const clock = makeClock(0);
        const q = mod.createDelayedQueue(clock);
        q.enqueue({ id: 'c' }, { delayMs: 300 });
        q.enqueue({ id: 'a' }, { delayMs: 100 });
        q.enqueue({ id: 'b' }, { delayMs: 100 });
        q.enqueue({ id: 'd' }, { delayMs: 900 });
        clock.set(1000);
        assert.deepStrictEqual([q.dequeue(), q.dequeue(), q.dequeue(), q.dequeue(), q.dequeue()].map((j) => j && j.id), ['a', 'b', 'c', 'd', null]);`),
      t('delays count from enqueue time; nextRunAt includes jobs not yet ready', `${CLOCK} ${has('createDelayedQueue')} const clock = makeClock(100); const q = mod.createDelayedQueue(clock); q.enqueue({ id: 'a' }, { delayMs: 50 }); clock.advance(100); q.enqueue({ id: 'b' }, { delayMs: 10 }); assert.equal(q.nextRunAt(), 150); assert.deepStrictEqual(q.dequeue(), { id: 'a' }); assert.equal(q.nextRunAt(), 210); assert.equal(q.dequeue(), null); assert.equal(q.size(), 1); clock.advance(10); assert.deepStrictEqual(q.dequeue(), { id: 'b' }, 'ready exactly at its run time');`),
    ],
    hints: ['Store `{ job, runAt }` entries.', 'In `dequeue`, skip entries with `runAt > now` and keep the smallest `runAt`; a strict `<` keeps the earlier insertion on ties.'],
    explanation: 'Picking the oldest due job first prevents starvation: a job that has been ready for a minute should not wait behind one that became ready a second ago. Production queues keep delayed jobs in a sorted structure so this is O(log n), but the rule is the same.',
    skills: ['background-jobs'],
  }),
  codeEx({
    slug: 'priority-queue',
    title: 'A stable priority queue',
    prompt: 'Export `createPriorityQueue()` returning `{ push(item, priority = 0), pop(), size() }`. `pop` returns the item with the **highest** priority, and among equal priorities the one pushed first. It returns `undefined` when empty.',
    starter: S('createPriorityQueue()'),
    solution: code`
      export function createPriorityQueue() {
        const list = [];
        let seq = 0;
        const before = (a, b) => a.priority > b.priority || (a.priority === b.priority && a.seq < b.seq);
        return {
          push(item, priority = 0) {
            const entry = { item, priority, seq: seq++ };
            let lo = 0;
            let hi = list.length;
            while (lo < hi) {
              const mid = (lo + hi) >> 1;
              if (before(list[mid], entry)) lo = mid + 1;
              else hi = mid;
            }
            list.splice(lo, 0, entry);
          },
          pop() {
            return list.length ? list.shift().item : undefined;
          },
          size() {
            return list.length;
          },
        };
      }
    `,
    tests: [
      t('highest priority first, FIFO within a priority', `${has('createPriorityQueue')}
        const q = mod.createPriorityQueue();
        q.push('report'); q.push('reset-email', 10); q.push('thumbnail', 5); q.push('invoice'); q.push('2fa-sms', 10);
        assert.equal(q.size(), 5);
        assert.deepStrictEqual([q.pop(), q.pop(), q.pop(), q.pop(), q.pop(), q.pop()], ['reset-email', '2fa-sms', 'thumbnail', 'report', 'invoice', undefined]);
        assert.equal(q.size(), 0);`),
      t('interleaved pushes and pops, negative priorities', `${has('createPriorityQueue')}
        const q = mod.createPriorityQueue();
        q.push('a', 1); q.push('b', 1);
        assert.equal(q.pop(), 'a');
        q.push('c', 2); q.push('d', -1); q.push('e', 1);
        assert.deepStrictEqual([q.pop(), q.pop(), q.pop(), q.pop()], ['c', 'b', 'e', 'd']);`),
      t('the default priority is 0, above negative priorities', `${has('createPriorityQueue')} const q = mod.createPriorityQueue(); assert.equal(q.pop(), undefined); q.push('neg', -1); q.push('dflt'); q.push('neg2', -1); q.push('zero', 0); assert.equal(q.size(), 4); assert.deepStrictEqual([q.pop(), q.pop(), q.pop(), q.pop(), q.pop()], ['dflt', 'zero', 'neg', 'neg2', undefined]);`),
    ],
    hints: ['Give each entry an increasing sequence number to break ties.', 'Keep the list sorted on insert, or use a binary heap ordered by (priority desc, seq asc).'],
    explanation: 'A sequence number makes the order stable, so equal-priority jobs keep FIFO fairness. A binary heap gives O(log n) for both operations; the sorted-insert version here is simpler and fine for small queues.',
    skills: ['background-jobs'],
  }),
  parsonsEx({
    slug: 'parsons-reserve',
    title: 'Reserve a job with a lease',
    prompt: 'Arrange the lines into `reserve(jobs, now, visibilityMs)`. It returns the first due job that is not currently leased (an expired lease counts as free), leases it, and returns its id and a fresh token.',
    lines: [
      'function reserve(jobs, now, visibilityMs) {',
      '  const job = jobs.find((j) => j.runAt <= now && (j.leaseUntil === null || j.leaseUntil <= now));',
      '  if (!job) return null;',
      '  job.attempt += 1;',
      "  job.token = job.id + ':' + job.attempt;",
      '  job.leaseUntil = now + visibilityMs;',
      '  return { id: job.id, token: job.token };',
      '}',
    ],
    distractors: ['  const job = jobs.find((j) => j.runAt <= now);'],
    hints: ['The token is built from the attempt number, so the attempt must be bumped first.', 'One of the `find` lines would hand out a job another worker is still running.'],
    explanation: 'The search must skip jobs under an active lease; the distractor would give the same job to two workers at once. Incrementing the attempt before building the token guarantees each delivery gets a new token.',
    skills: ['background-jobs'],
  }),
  spotEx({
    slug: 'spot-newest-first',
    title: 'Old jobs starve',
    prompt: 'Jobs became ready at t=100 and t=900. At t=1000, `nextReady(jobs, 1000)` returns the t=900 job, and under steady load the t=100 job waits for hours. Click the buggy line.',
    code: code`
      function nextReady(jobs, now) {
        let best = null;
        for (const job of jobs) {
          if (job.runAt > now) continue;
          if (!best || job.runAt > best.runAt) best = job;
        }
        return best;
      }`,
    bugLines: [5],
    hints: ['Which ready job should win: the one with the smaller or the larger `runAt`?'],
    explanation: 'Line 5 keeps the job with the **largest** ready time, so the most recently due job always wins and old jobs starve. Comparing with `<` picks the job that has waited longest.',
    skills: ['debugging', 'background-jobs'],
  }),
  fillEx({
    slug: 'fill-ack-nack',
    title: 'Acknowledge or release',
    prompt: 'Complete the worker step: on success the job is deleted from the queue; on failure its lease is released so it can run again after 5 seconds.',
    template: 'const job = queue.reserve();\ntry {\n  await handlers[job.name](job.payload);\n  queue.___(job.token);\n} catch (err) {\n  queue.___(job.token, { delayMs: 5000 });\n}',
    blanks: [['ack'], ['nack', 'release']],
    hints: ['One word means "done, delete it"; its negative means "give it back".'],
    explanation: '`ack` confirms success and removes the job. `nack` (negative acknowledgement) releases the lease early with a delay, so the retry does not wait for the whole visibility timeout to expire.',
  }),
  codeEx({
    slug: 'job-queue',
    title: 'Challenge: delays, priorities, and leases',
    difficulty: 3,
    prompt:
      'Export `createJobQueue({ clock, visibilityMs })` combining everything in this lesson:\n\n' +
      '- `enqueue(name, payload, { priority = 0, delayMs = 0 } = {})` returns an id `job-<n>` (n from 1) and makes the job ready at `now + delayMs`.\n' +
      '- `reserve()` picks a job that is ready (`runAt <= now`) and not under an active lease (a lease is active while `now < leaseUntil`). Choose the highest priority, then the earliest `runAt`, then the earliest enqueued. Increment its attempt, set the token to `<id>:<attempt>`, lease it until `now + visibilityMs`, and return `{ id, name, payload, token, attempt }`. Return `null` when nothing qualifies.\n' +
      '- `ack(token)`: if the token is the job\'s current token and its lease is still active, delete the job and return `true`; otherwise return `false`.\n' +
      '- `nack(token, { delayMs = 0 } = {})`: same token check; release the lease and set `runAt = now + delayMs`; return `true`, otherwise `false`.\n' +
      '- `stats()` returns `{ ready, delayed, leased }`: leased = active lease; delayed = not leased and `runAt > now`; ready = everything else.',
    starter: S('createJobQueue({ clock, visibilityMs })'),
    solution: code`
      export function createJobQueue({ clock, visibilityMs }) {
        const jobs = [];
        let n = 0;
        const leased = (j, now) => j.leaseUntil !== null && now < j.leaseUntil;
        const current = (token) => {
          const j = jobs.find((x) => x.token === token);
          return j && leased(j, clock.now()) ? j : null;
        };
        return {
          enqueue(name, payload, { priority = 0, delayMs = 0 } = {}) {
            n += 1;
            const id = 'job-' + n;
            jobs.push({ id, name, payload, priority, runAt: clock.now() + delayMs, seq: n, attempt: 0, token: null, leaseUntil: null });
            return id;
          },
          reserve() {
            const now = clock.now();
            let best = null;
            for (const j of jobs) {
              if (leased(j, now) || j.runAt > now) continue;
              if (!best || j.priority > best.priority ||
                (j.priority === best.priority && (j.runAt < best.runAt || (j.runAt === best.runAt && j.seq < best.seq)))) best = j;
            }
            if (!best) return null;
            best.attempt += 1;
            best.token = best.id + ':' + best.attempt;
            best.leaseUntil = now + visibilityMs;
            return { id: best.id, name: best.name, payload: best.payload, token: best.token, attempt: best.attempt };
          },
          ack(token) {
            const j = current(token);
            if (!j) return false;
            jobs.splice(jobs.indexOf(j), 1);
            return true;
          },
          nack(token, { delayMs = 0 } = {}) {
            const j = current(token);
            if (!j) return false;
            j.leaseUntil = null;
            j.token = null;
            j.runAt = clock.now() + delayMs;
            return true;
          },
          stats() {
            const now = clock.now();
            const s = { ready: 0, delayed: 0, leased: 0 };
            for (const j of jobs) {
              if (leased(j, now)) s.leased += 1;
              else if (j.runAt > now) s.delayed += 1;
              else s.ready += 1;
            }
            return s;
          },
        };
      }
    `,
    tests: [
      t('priority, then ready time, then insertion order', `${CLOCK}\n${has('createJobQueue')}
        const clock = makeClock(0);
        const q = mod.createJobQueue({ clock, visibilityMs: 1000 });
        assert.equal(q.enqueue('email', { u: 1 }), 'job-1');
        assert.equal(q.enqueue('report', { r: 1 }, { delayMs: 500 }), 'job-2');
        assert.equal(q.enqueue('charge', { o: 1 }, { priority: 5 }), 'job-3');
        assert.equal(q.enqueue('email', { u: 2 }), 'job-4');
        assert.deepStrictEqual(q.stats(), { ready: 3, delayed: 1, leased: 0 });
        const a = q.reserve();
        assert.deepStrictEqual(a, { id: 'job-3', name: 'charge', payload: { o: 1 }, token: 'job-3:1', attempt: 1 });
        assert.equal(q.reserve().id, 'job-1');
        assert.deepStrictEqual(q.stats(), { ready: 1, delayed: 1, leased: 2 });
        assert.equal(q.ack(a.token), true);
        assert.equal(q.ack(a.token), false, 'a job can only be acked once');
        clock.advance(500);
        assert.equal(q.reserve().id, 'job-4', 'job-4 has waited longer than job-2');
        assert.equal(q.reserve().id, 'job-2');
        assert.equal(q.reserve(), null);`),
      t('expired leases redeliver with a new token; stale tokens are rejected', `${CLOCK}\n${has('createJobQueue')}
        const clock = makeClock(0);
        const q = mod.createJobQueue({ clock, visibilityMs: 1000 });
        q.enqueue('sync', {});
        const first = q.reserve();
        assert.equal(q.reserve(), null, 'leased jobs are invisible');
        clock.advance(1000);
        assert.deepStrictEqual(q.stats(), { ready: 1, delayed: 0, leased: 0 }, 'the lease ends at leaseUntil');
        const second = q.reserve();
        assert.equal(second.attempt, 2); assert.equal(second.token, 'job-1:2');
        assert.equal(q.ack(first.token), false, 'stale ack');
        assert.equal(q.nack(first.token), false, 'stale nack');
        assert.equal(q.nack(second.token, { delayMs: 300 }), true);
        assert.deepStrictEqual(q.stats(), { ready: 0, delayed: 1, leased: 0 });
        assert.equal(q.reserve(), null);
        clock.advance(300);
        const third = q.reserve();
        assert.equal(third.attempt, 3);
        clock.advance(999);
        assert.equal(q.ack(third.token), true);
        assert.deepStrictEqual(q.stats(), { ready: 0, delayed: 0, leased: 0 });`),
      t('an ack after the lease expired fails even without redelivery', `${CLOCK}\n${has('createJobQueue')}
        const clock = makeClock(0);
        const q = mod.createJobQueue({ clock, visibilityMs: 50 });
        q.enqueue('x', 1);
        const r = q.reserve();
        clock.advance(60);
        assert.equal(q.ack(r.token), false);
        assert.equal(q.reserve().attempt, 2);`),
    ],
    hints: ['Store per job: priority, runAt, a sequence number, attempt, token, and leaseUntil.', 'Write one helper that finds the job for a token only if its lease is still active; use it for both ack and nack.', 'An expired lease does not need cleanup: `reserve` just treats it as free.'],
    explanation: 'This is the core of a real broker in about forty lines. Priority and ready time decide who runs next. The lease keeps a job safe while a worker runs it. The token makes sure only the current delivery can finish it, which turns a slow worker\'s late ack into a harmless `false` instead of lost work.',
    skills: ['background-jobs', 'closures'],
  }),
  codeEx({
    slug: 'lease-queue',
    title: 'Visibility timeouts and redelivery',
    reviewOf: ref(M, 'in-memory-queue', 'job-queue'),
    prompt:
      'Export `createLeaseQueue({ clock, visibilityMs })` returning `{ enqueue(job), reserve(), ack(id), size() }`. Jobs have an `id`.\n\n' +
      '- `reserve()` returns the first enqueued job that is not under an active lease, as `{ ...job, deliveries }` where `deliveries` counts how many times it has been handed out. It leases the job until `now + visibilityMs`. Return `null` when every job is leased or the queue is empty.\n' +
      '- A lease is active while `now < leaseUntil`. Once it expires, the job can be reserved again.\n' +
      '- `ack(id)` deletes the job and returns `true` only while its lease is active; otherwise it returns `false` and keeps the job.\n' +
      '- `size()` counts all jobs not yet acked.',
    starter: S('createLeaseQueue({ clock, visibilityMs })'),
    solution: code`
      export function createLeaseQueue({ clock, visibilityMs }) {
        const entries = [];
        const free = (e, now) => e.leaseUntil === null || e.leaseUntil <= now;
        return {
          enqueue(job) {
            entries.push({ job, leaseUntil: null, deliveries: 0 });
          },
          reserve() {
            const now = clock.now();
            const e = entries.find((x) => free(x, now));
            if (!e) return null;
            e.leaseUntil = now + visibilityMs;
            e.deliveries += 1;
            return { ...e.job, deliveries: e.deliveries };
          },
          ack(id) {
            const i = entries.findIndex((x) => x.job.id === id);
            if (i < 0 || free(entries[i], clock.now())) return false;
            entries.splice(i, 1);
            return true;
          },
          size() {
            return entries.length;
          },
        };
      }
    `,
    tests: [
      t('leased jobs are invisible until acked or expired', `${CLOCK}\n${has('createLeaseQueue')}
        const clock = makeClock(0);
        const q = mod.createLeaseQueue({ clock, visibilityMs: 30000 });
        q.enqueue({ id: 'a' }); q.enqueue({ id: 'b' });
        assert.deepStrictEqual(q.reserve(), { id: 'a', deliveries: 1 });
        assert.deepStrictEqual(q.reserve(), { id: 'b', deliveries: 1 });
        assert.equal(q.reserve(), null);
        assert.equal(q.ack('b'), true);
        assert.equal(q.size(), 1);
        clock.advance(30000);
        assert.equal(q.ack('a'), false, 'too late: the lease expired');
        assert.deepStrictEqual(q.reserve(), { id: 'a', deliveries: 2 }, 'redelivered');
        clock.advance(10);
        assert.equal(q.ack('a'), true);
        assert.equal(q.size(), 0); assert.equal(q.reserve(), null);
        assert.equal(q.ack('zzz'), false);`),
      t('an unreserved job cannot be acked', `${CLOCK}\n${has('createLeaseQueue')}
        const clock = makeClock(0);
        const q = mod.createLeaseQueue({ clock, visibilityMs: 100 });
        q.enqueue({ id: 'x', payload: 1 });
        assert.equal(q.ack('x'), false);
        assert.deepStrictEqual(q.reserve(), { id: 'x', payload: 1, deliveries: 1 });`),
      t('each job counts its own deliveries', `${CLOCK} ${has('createLeaseQueue')} const clock = makeClock(0); const q = mod.createLeaseQueue({ clock, visibilityMs: 100 }); q.enqueue({ id: 'a' }); q.enqueue({ id: 'b' }); assert.deepStrictEqual(q.reserve(), { id: 'a', deliveries: 1 }); clock.advance(99); assert.deepStrictEqual(q.reserve(), { id: 'b', deliveries: 1 }); clock.advance(1); assert.deepStrictEqual(q.reserve(), { id: 'a', deliveries: 2 }); assert.equal(q.reserve(), null, 'b is leased until 199'); assert.equal(q.ack('b'), true); assert.equal(q.size(), 1);`),
    ],
    hints: ['Track `leaseUntil` and a delivery count per entry.', 'A job is free when it was never leased or `leaseUntil <= now`.'],
    explanation: 'The visibility timeout trades latency for safety: a crashed worker\'s job comes back after the timeout. The delivery counter is the signal a later lesson uses to send repeatedly failing jobs to a dead-letter queue.',
    skills: ['background-jobs'],
  }),
]);

// ---------- Lesson 2: workers ----------

const QUEUE_FAKE = `const makeQueue = (jobs) => { const log = []; return { log, reserve: async () => jobs.shift() ?? null, ack: async (id) => { log.push(['ack', id]); }, nack: async (id, msg) => { log.push(['nack', id, msg]); } }; };`;

const workerLoop = lesson('worker-loop', 'Workers and the run loop', `
## The worker loop

A worker is a long-running process with a simple loop:

1. **Reserve** a job. If there is none, wait a little (poll interval) and try again.
2. Look up the **handler** for the job's name.
3. **Run** it and \`await\` the result.
4. **Ack** on success, **nack** (or record a failure) on error.
5. Repeat until told to stop.

Everything interesting is in the details. The \`await\` in step 3 is critical. Without it, the worker acks the job immediately and the handler's error becomes an unhandled rejection that nobody retries. Errors must be caught **per job**, so one bad job does not kill the loop. An unknown job name is a failure, not a crash.

### Worked example: one step of the loop

\`\`\`js
async function runOnce(queue, handlers) {
  const job = await queue.reserve();
  if (!job) return 'idle';
  const handler = handlers[job.name];
  if (!handler) { await queue.nack(job.id, 'no handler for ' + job.name); return 'unknown'; }
  try {
    await handler(job.payload, job);
  } catch (err) {
    await queue.nack(job.id, err.message);
    return 'failed';
  }
  await queue.ack(job.id);
  return 'done';
}
\`\`\`

Note that \`ack\` sits **after** the \`try/catch\`, not inside it. If the ack itself fails (the queue is unreachable), you do not want to nack a job that actually succeeded.

### Polling and shutdown

When the queue is empty the worker sleeps before asking again. A short interval gives low latency but more empty polls; a long one is cheaper but adds delay. Tests inject the \`sleep\` function so no real time passes.

**Graceful shutdown** means: stop reserving new jobs, let in-flight jobs finish (up to a deadline), then exit. Anything still running when the process dies will be redelivered after its lease expires, which is safe only because handlers are idempotent.

### Common mistakes

- Calling the handler without \`await\`, so failures are acked and lost.
- Letting a handler error escape the loop, so one bad job stops the whole worker.
- Exiting the loop the first time the queue is empty.
- Killing the process on deploy without draining, so every in-flight job runs twice.
`, [
  quiz({
    slug: 'quiz-poll-interval',
    prompt: 'An idle worker polls the queue every 5 seconds. A job is enqueued just after a poll found nothing. Ignoring run time, how long can that job wait before it starts?',
    options: ['Up to about 5 seconds', 'Exactly 0 seconds', 'Up to 10 seconds', 'Until the next deploy'],
    answer: 0,
    hints: ['When is the next time the worker looks?'],
    explanation: 'The worst case is a full poll interval. Shorter intervals cut latency but multiply empty polls; brokers with blocking reads (long polling) give the best of both.',
  }),
  flashcard({
    slug: 'card-graceful-shutdown',
    front: 'What does a graceful shutdown mean for a job worker?',
    back: 'Stop reserving new jobs, let in-flight jobs finish (up to a deadline), then exit. Jobs still unfinished at the deadline are redelivered when their leases expire.',
    explanation: 'Draining on deploy avoids running every in-flight job twice. A deadline keeps a stuck handler from blocking the deploy forever.',
  }),
  outputEx({
    slug: 'output-missing-await',
    code: code`
      const log = [];
      async function handler(name) {
        log.push('start ' + name);
        await null;
        log.push('end ' + name);
      }
      async function runAll(names) {
        for (const n of names) handler(n);
        log.push('loop done');
      }
      await runAll(['a', 'b']);
      console.log(log.join(', '));
    `,
    hints: ['`handler(n)` is called without `await`. How far does each call get before it pauses?'],
    explanation: 'Each handler runs synchronously until its first `await`, then yields. Without `await` in the loop, `runAll` finishes ("loop done") before either handler ends. A worker written like this would ack jobs before they finish.',
  }),
  stepsEx({
    slug: 'worked-worker-trace',
    title: 'Tracing a worker over three jobs',
    prompt: 'A worker runs `runOnce` repeatedly. The queue holds `[welcome, resize, welcome]`, and `resize` throws "out of memory". Predict each outcome.',
    steps: [
      { text: 'Call 1 reserves `welcome`, runs its handler, which resolves.',
        question: 'What does the queue receive after call 1?', options: ['ack for welcome', 'nack for welcome', 'nothing yet'], answer: 0 },
      { text: 'The handler resolved, so the worker acks and returns `"done"`. Call 2 reserves `resize`, and its handler rejects with "out of memory".',
        question: 'What happens to the loop?', options: ['The error is caught, the job is nacked, and the loop continues', 'The worker process crashes and restarts, and the job is retried later', 'The job is acked'], answer: 0 },
      { text: 'The `try/catch` around the handler turns the rejection into `nack(id, "out of memory")` and returns `"failed"`. Call 3 runs the second `welcome` successfully. Call 4 finds nothing.',
        question: 'What does call 4 return?', options: ['"idle"', '"failed"', 'It throws'], answer: 0 },
      { text: 'An empty queue is a normal state, so `runOnce` returns `"idle"` and the loop sleeps before polling again. Final tally: done 2, failed 1.' },
    ],
    hints: ['Errors are caught per job.'],
    explanation: 'Isolating failures per job is what lets a worker run for weeks: one bad job costs one nack, not the whole process.',
  }),
  codeEx({
    slug: 'run-once',
    title: 'One step of the worker loop',
    prompt:
      'Export `async runOnce(queue, handlers)`. `queue` has async `reserve()` (a job `{ id, name, payload }` or `null`), `ack(id)`, and `nack(id, message)`. `handlers` is a plain object mapping names to async functions; only its **own** properties count.\n\n' +
      '- Nothing reserved: return `"idle"`.\n' +
      '- No handler: `nack(id, "no handler for <name>")` and return `"unknown"`.\n' +
      '- Otherwise `await handler(payload, job)`. If it throws or rejects: `nack(id, err.message)`, return `"failed"`. If it succeeds: `ack(id)`, return `"done"`.',
    starter: SA('runOnce(queue, handlers)'),
    solution: code`
      export async function runOnce(queue, handlers) {
        const job = await queue.reserve();
        if (!job) return 'idle';
        const handler = Object.hasOwn(handlers, job.name) ? handlers[job.name] : null;
        if (!handler) {
          await queue.nack(job.id, 'no handler for ' + job.name);
          return 'unknown';
        }
        try {
          await handler(job.payload, job);
        } catch (err) {
          await queue.nack(job.id, err.message);
          return 'failed';
        }
        await queue.ack(job.id);
        return 'done';
      }
    `,
    tests: [
      t('acks success and nacks failure', `${QUEUE_FAKE}\n${has('runOnce')}
        const seen = [];
        const handlers = { welcome: async (p, job) => { seen.push([p.userId, job.id]); }, resize: async () => { await null; throw new Error('out of memory'); } };
        const q = makeQueue([{ id: 1, name: 'welcome', payload: { userId: 7 } }, { id: 2, name: 'resize', payload: {} }]);
        assert.equal(await mod.runOnce(q, handlers), 'done');
        assert.equal(await mod.runOnce(q, handlers), 'failed');
        assert.equal(await mod.runOnce(q, handlers), 'idle');
        assert.deepStrictEqual(seen, [[7, 1]]);
        assert.deepStrictEqual(q.log, [['ack', 1], ['nack', 2, 'out of memory']]);`),
      t('unknown job names are nacked, including inherited names', `${QUEUE_FAKE}\n${has('runOnce')}
        const q = makeQueue([{ id: 3, name: 'sned-email', payload: {} }, { id: 4, name: 'toString', payload: {} }]);
        assert.equal(await mod.runOnce(q, {}), 'unknown');
        assert.equal(await mod.runOnce(q, {}), 'unknown');
        assert.deepStrictEqual(q.log, [['nack', 3, 'no handler for sned-email'], ['nack', 4, 'no handler for toString']]);`),
      t('waits for the handler before acking', `${QUEUE_FAKE}\n${has('runOnce')}
        let finished = false;
        const q = makeQueue([{ id: 5, name: 'slow', payload: {} }]);
        const handlers = { slow: async () => { for (let i = 0; i < 5; i++) await null; finished = true; } };
        const origAck = q.ack; q.ack = async (id) => { assert.equal(finished, true, 'acked before the handler finished'); return origAck(id); };
        assert.equal(await mod.runOnce(q, handlers), 'done');`),
    ],
    hints: ['`Object.hasOwn(handlers, job.name)` ignores inherited names such as `toString`.', 'Put only the handler call inside `try`; ack after the `catch`.'],
    explanation: 'This is the heart of every worker. Awaiting the handler is what makes ack mean "it really finished". Keeping ack outside the `try` avoids nacking a job that succeeded when the ack call itself fails.',
    skills: ['background-jobs', 'error-handling'],
  }),
  codeEx({
    slug: 'drain',
    title: 'Drain the queue',
    prompt:
      'Export `async drain(queue, handlers, { maxJobs = 1000 } = {})`. Process jobs **one at a time** with the same rules as `runOnce` (ack on success, nack with the error message on failure, nack `"no handler for <name>"` for unknown names) until `reserve()` returns `null` or `maxJobs` jobs have been processed. Return `{ done, failed, unknown }` counts.',
    starter: SA('drain(queue, handlers, { maxJobs = 1000 } = {})'),
    solution: code`
      export async function drain(queue, handlers, { maxJobs = 1000 } = {}) {
        const counts = { done: 0, failed: 0, unknown: 0 };
        for (let i = 0; i < maxJobs; i++) {
          const job = await queue.reserve();
          if (!job) break;
          const handler = Object.hasOwn(handlers, job.name) ? handlers[job.name] : null;
          if (!handler) {
            await queue.nack(job.id, 'no handler for ' + job.name);
            counts.unknown += 1;
            continue;
          }
          try {
            await handler(job.payload, job);
          } catch (err) {
            await queue.nack(job.id, err.message);
            counts.failed += 1;
            continue;
          }
          await queue.ack(job.id);
          counts.done += 1;
        }
        return counts;
      }
    `,
    tests: [
      t('processes everything sequentially', `${QUEUE_FAKE}\n${has('drain')}
        let running = 0, maxRunning = 0;
        const work = (fail) => async () => { running++; maxRunning = Math.max(maxRunning, running); await null; await null; running--; if (fail) throw new Error('bad'); };
        const q = makeQueue([{ id: 1, name: 'ok', payload: {} }, { id: 2, name: 'bad', payload: {} }, { id: 3, name: 'ok', payload: {} }, { id: 4, name: 'nope', payload: {} }]);
        const counts = await mod.drain(q, { ok: work(false), bad: work(true) });
        assert.deepStrictEqual(counts, { done: 2, failed: 1, unknown: 1 });
        assert.equal(maxRunning, 1, 'one job at a time');
        assert.deepStrictEqual(q.log, [['ack', 1], ['nack', 2, 'bad'], ['ack', 3], ['nack', 4, 'no handler for nope']]);`),
      t('stops at maxJobs even if the queue never empties', `${has('drain')}
        let n = 0; const log = [];
        const q = { reserve: async () => ({ id: ++n, name: 'poison', payload: {} }), ack: async (id) => log.push(id), nack: async (id) => log.push(-id) };
        const counts = await mod.drain(q, { poison: async () => { throw new Error('always'); } }, { maxJobs: 5 });
        assert.deepStrictEqual(counts, { done: 0, failed: 5, unknown: 0 });
        assert.equal(n, 5, 'reserve is not called again after the limit');`),
      t('an empty queue returns zeros', `${QUEUE_FAKE}\n${has('drain')}
        assert.deepStrictEqual(await mod.drain(makeQueue([]), {}), { done: 0, failed: 0, unknown: 0 });`),
    ],
    hints: ['A `for` loop up to `maxJobs` with a `break` when `reserve` returns `null`.', 'Await each handler before reserving the next job.'],
    explanation: 'A drain helper is how tests, scripts, and one-off backfills run a queue to completion. The `maxJobs` cap protects against a queue that refills itself forever, for example a poison job that keeps getting nacked straight back.',
    skills: ['background-jobs', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-poll-loop',
    title: 'The polling loop',
    prompt: 'Arrange the lines into a worker loop that keeps running until `isStopping()` returns true, sleeping when the queue is empty.',
    lines: [
      'async function pollLoop({ reserve, handle, sleep, isStopping }) {',
      '  while (!isStopping()) {',
      '    const job = await reserve();',
      '    if (!job) {',
      '      await sleep();',
      '      continue;',
      '    }',
      '    await handle(job);',
      '  }',
      '}',
    ],
    distractors: ['    if (!job) return;'],
    hints: ['An empty queue is not a reason to exit.', 'After sleeping, go back to the top of the loop.'],
    explanation: 'The loop checks the stop flag on every iteration, sleeps when idle, and uses `continue` to poll again. The distractor would end the worker the first time the queue happened to be empty.',
    skills: ['background-jobs', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-missing-await',
    title: 'Failures that never retry',
    prompt: 'Jobs whose async handler rejects are still acked and never retried. The logs show `UnhandledPromiseRejection` warnings instead of nacks. Click the buggy line.',
    code: code`
      async function runOnce(queue, handlers) {
        const job = await queue.reserve();
        if (!job) return 'idle';
        try {
          handlers[job.name](job.payload);
          await queue.ack(job.id);
          return 'done';
        } catch (err) {
          await queue.nack(job.id, err.message);
          return 'failed';
        }
      }`,
    bugLines: [5],
    hints: ['A `try/catch` can only catch a rejection that is awaited inside it.'],
    explanation: 'Line 5 calls the async handler without `await`, so it returns a pending promise immediately and the worker acks. When the promise later rejects, nothing is listening. Adding `await` makes the rejection land in the `catch`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  codeEx({
    slug: 'poll-loop',
    title: 'A polling loop with stats',
    prompt:
      'Export `async pollLoop({ reserve, handle, sleep, isStopping })`. While `isStopping()` is false: `await reserve()`. If it returns nothing, count an idle poll, `await sleep()`, and loop. Otherwise `await handle(job)`, counting `processed` on success and `failed` if it throws (the loop keeps going). Return `{ processed, failed, idlePolls }` once `isStopping()` is true. All waiting goes through the injected `sleep`, so tests run instantly.',
    starter: SA('pollLoop({ reserve, handle, sleep, isStopping })'),
    solution: code`
      export async function pollLoop({ reserve, handle, sleep, isStopping }) {
        const stats = { processed: 0, failed: 0, idlePolls: 0 };
        while (!isStopping()) {
          const job = await reserve();
          if (!job) {
            stats.idlePolls += 1;
            await sleep();
            continue;
          }
          try {
            await handle(job);
            stats.processed += 1;
          } catch {
            stats.failed += 1;
          }
        }
        return stats;
      }
    `,
    tests: [
      t('runs jobs, survives failures, sleeps when idle', `${has('pollLoop')}
        const jobs = [1, 2, 3]; let sleeps = 0; const handled = [];
        const stats = await mod.pollLoop({
          reserve: async () => jobs.shift() ?? null,
          handle: async (j) => { handled.push(j); if (j === 2) throw new Error('bad'); },
          sleep: async () => { sleeps++; },
          isStopping: () => sleeps >= 2,
        });
        assert.deepStrictEqual(stats, { processed: 2, failed: 1, idlePolls: 2 });
        assert.deepStrictEqual(handled, [1, 2, 3]);
        assert.equal(sleeps, 2);`),
      t('checks the stop flag before every reserve', `${has('pollLoop')}
        let reserves = 0;
        const stats = await mod.pollLoop({ reserve: async () => { reserves++; return null; }, handle: async () => {}, sleep: async () => {}, isStopping: () => true });
        assert.deepStrictEqual(stats, { processed: 0, failed: 0, idlePolls: 0 });
        assert.equal(reserves, 0);`),
      t('stopping mid-stream leaves remaining jobs alone', `${has('pollLoop')}
        const jobs = ['a', 'b', 'c', 'd']; let done = 0;
        const stats = await mod.pollLoop({ reserve: async () => jobs.shift() ?? null, handle: async () => { done++; }, sleep: async () => { throw new Error('should not sleep'); }, isStopping: () => done >= 2 });
        assert.deepStrictEqual(stats, { processed: 2, failed: 0, idlePolls: 0 });
        assert.deepStrictEqual(jobs, ['c', 'd']);`),
    ],
    hints: ['Use `continue` after sleeping.', 'Wrap only `await handle(job)` and the success count in `try`.'],
    explanation: 'Injecting `sleep` and `isStopping` makes an infinite loop testable: the test decides when time passes and when to stop. The same shape runs in production with a real timer-based sleep and a flag set by a SIGTERM handler.',
    skills: ['background-jobs', 'async-control-flow'],
  }),
  codeEx({
    slug: 'graceful-worker',
    title: 'Graceful shutdown',
    prompt:
      'Export `createGracefulWorker(handle)` returning `{ run(job), inFlight(), shutdown() }`.\n\n' +
      '- `run(job)` calls `handle(job)` and returns a promise of its result. It counts as in flight until that promise settles.\n' +
      '- `inFlight()` returns how many runs are still in flight.\n' +
      '- `shutdown()` stops accepting work: every later `run` returns a promise rejected with `Error("shutting down")` without calling `handle`. `shutdown` returns a promise that resolves, once every in-flight run has settled (resolved **or** rejected), to the number of runs that were in flight when it was called.',
    starter: S('createGracefulWorker(handle)'),
    solution: code`
      export function createGracefulWorker(handle) {
        const inflight = new Set();
        let closed = false;
        return {
          run(job) {
            if (closed) return Promise.reject(new Error('shutting down'));
            const p = Promise.resolve().then(() => handle(job));
            inflight.add(p);
            const done = () => inflight.delete(p);
            p.then(done, done);
            return p;
          },
          inFlight() {
            return inflight.size;
          },
          async shutdown() {
            closed = true;
            const count = inflight.size;
            await Promise.allSettled([...inflight]);
            return count;
          },
        };
      }
    `,
    tests: [
      t('waits for in-flight jobs and refuses new ones', `${DEFER}\n${has('createGracefulWorker')}
        const ds = []; const calls = [];
        const w = mod.createGracefulWorker((job) => { calls.push(job.id); const d = defer(); ds.push(d); return d.promise; });
        const p1 = w.run({ id: 1 });
        const r2 = w.run({ id: 2 }).catch((e) => 'rejected: ' + e.message);
        await flush();
        assert.deepStrictEqual(calls, [1, 2]); assert.equal(w.inFlight(), 2);
        let finished = null;
        const sd = w.shutdown().then((n) => { finished = n; });
        await flush();
        assert.equal(finished, null, 'shutdown must wait');
        await assert.rejects(w.run({ id: 3 }), /shutting down/);
        assert.deepStrictEqual(calls, [1, 2], 'handle is not called after shutdown');
        ds[0].resolve('ok'); await flush();
        assert.equal(await p1, 'ok'); assert.equal(finished, null); assert.equal(w.inFlight(), 1);
        ds[1].reject(new Error('fail')); await flush(); await sd;
        assert.equal(finished, 2); assert.equal(await r2, 'rejected: fail'); assert.equal(w.inFlight(), 0);`),
      t('shutdown with nothing running resolves to 0', `${has('createGracefulWorker')}
        const w = mod.createGracefulWorker(async (job) => job.id * 2);
        assert.equal(await w.run({ id: 21 }), 42);
        assert.equal(w.inFlight(), 0);
        assert.equal(await w.shutdown(), 0);`),
      t('shutdown resolves to the count in flight at the call', `${DEFER} ${has('createGracefulWorker')} const ds = []; const w = mod.createGracefulWorker(() => { const d = defer(); ds.push(d); return d.promise; }); const ps = [w.run({ id: 1 }), w.run({ id: 2 }), w.run({ id: 3 })]; await flush(); assert.equal(w.inFlight(), 3); ds[0].resolve('a'); await flush(); assert.equal(w.inFlight(), 2); const sd = w.shutdown(); ds[1].resolve('b'); ds[2].resolve('c'); assert.equal(await sd, 2); assert.deepStrictEqual(await Promise.all(ps), ['a', 'b', 'c']); assert.equal(w.inFlight(), 0);`),
    ],
    hints: ['Keep in-flight promises in a `Set` and delete each one when it settles.', '`Promise.allSettled` waits for both fulfilled and rejected promises.'],
    explanation: 'This is what a SIGTERM handler calls during a deploy: close the door, wait for the people already inside. `allSettled` matters because one failing job must not end the wait early while others are still running.',
    skills: ['background-jobs', 'async-control-flow'],
  }),
  fnEx({
    slug: 'simulate-workers',
    title: 'Challenge: simulate a worker pool',
    difficulty: 3,
    prompt:
      'Before buying more workers, you want to know how long jobs will wait. Export `simulateWorkers(jobs, workerCount)`. Each job is `{ id, arriveAt, durationMs }`. Jobs are taken in FIFO order (by `arriveAt`, ties in input order). Each job goes to the worker that can **start it earliest** (`start = max(arriveAt, workerFreeAt)`); ties go to the lowest worker index. Workers start free at time 0.\n\n' +
      'Return `{ runs, makespan, maxWaitMs }`: `runs` is `[{ id, worker, start, end, waitMs }]` in FIFO order (`waitMs = start - arriveAt`), `makespan` is the latest `end` (0 with no jobs), and `maxWaitMs` the largest wait (0 with no jobs).',
    fn: 'simulateWorkers',
    cases: [
      { args: [[
        { id: 'a', arriveAt: 0, durationMs: 100 }, { id: 'b', arriveAt: 0, durationMs: 50 }, { id: 'c', arriveAt: 10, durationMs: 30 },
        { id: 'd', arriveAt: 200, durationMs: 10 }, { id: 'e', arriveAt: 60, durationMs: 100 },
      ], 2], expect: { runs: [
        { id: 'a', worker: 0, start: 0, end: 100, waitMs: 0 },
        { id: 'b', worker: 1, start: 0, end: 50, waitMs: 0 },
        { id: 'c', worker: 1, start: 50, end: 80, waitMs: 40 },
        { id: 'e', worker: 1, start: 80, end: 180, waitMs: 20 },
        { id: 'd', worker: 0, start: 200, end: 210, waitMs: 0 },
      ], makespan: 210, maxWaitMs: 40 } },
      { args: [[{ id: 'x', arriveAt: 5, durationMs: 10 }, { id: 'y', arriveAt: 5, durationMs: 10 }, { id: 'z', arriveAt: 5, durationMs: 10 }], 1],
        expect: { runs: [
          { id: 'x', worker: 0, start: 5, end: 15, waitMs: 0 },
          { id: 'y', worker: 0, start: 15, end: 25, waitMs: 10 },
          { id: 'z', worker: 0, start: 25, end: 35, waitMs: 20 },
        ], makespan: 35, maxWaitMs: 20 } },
      { args: [[{ id: 'p', arriveAt: 0, durationMs: 10 }, { id: 'q', arriveAt: 0, durationMs: 10 }], 3],
        expect: { runs: [{ id: 'p', worker: 0, start: 0, end: 10, waitMs: 0 }, { id: 'q', worker: 1, start: 0, end: 10, waitMs: 0 }], makespan: 10, maxWaitMs: 0 } },
      { args: [[], 2], expect: { runs: [], makespan: 0, maxWaitMs: 0 } },
    ],
    starter: S('simulateWorkers(jobs, workerCount)'),
    solution: code`
      export function simulateWorkers(jobs, workerCount) {
        const order = jobs.map((j, i) => ({ ...j, i })).sort((a, b) => a.arriveAt - b.arriveAt || a.i - b.i);
        const free = new Array(workerCount).fill(0);
        const runs = [];
        for (const job of order) {
          let best = 0;
          for (let w = 1; w < workerCount; w++) {
            if (Math.max(job.arriveAt, free[w]) < Math.max(job.arriveAt, free[best])) best = w;
          }
          const start = Math.max(job.arriveAt, free[best]);
          const end = start + job.durationMs;
          free[best] = end;
          runs.push({ id: job.id, worker: best, start, end, waitMs: start - job.arriveAt });
        }
        return {
          runs,
          makespan: runs.reduce((m, r) => Math.max(m, r.end), 0),
          maxWaitMs: runs.reduce((m, r) => Math.max(m, r.waitMs), 0),
        };
      }
    `,
    hints: ['Sort a copy of the jobs by `arriveAt`, keeping the input index to break ties.', 'Track one "free at" time per worker.', 'For each job, pick the worker with the smallest `max(arriveAt, freeAt)`; use strict `<` so ties keep the lower index.'],
    explanation: 'A tiny discrete simulation answers capacity questions without running anything: with two workers, job `c` waits 40 ms. Doubling workers or shortening job time changes those numbers predictably, which is the same reasoning as queueing math, just done by hand.',
    skills: ['background-jobs', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'simulate-priority',
    title: 'Simulate a pool with priorities',
    reviewOf: ref(M, 'worker-loop', 'simulate-workers'),
    prompt:
      'Export `simulatePriority(jobs, workerCount)`. Each job is `{ id, arriveAt, durationMs, priority }`. Workers start free at 0. Repeat until every job has started:\n\n' +
      '1. Take the worker that has been free the longest (smallest free time; ties: lowest index). Call its free time `now`.\n' +
      '2. If no job has arrived by `now`, move `now` forward to the next arrival.\n' +
      '3. Among the jobs that have arrived by `now` and not started, start the one with the highest `priority` (ties: earliest `arriveAt`, then input order) on that worker.\n\n' +
      'Return `[{ id, start, worker }]` in the order jobs started.',
    fn: 'simulatePriority',
    cases: [
      { args: [[
        { id: 'a', arriveAt: 0, durationMs: 100, priority: 0 }, { id: 'b', arriveAt: 0, durationMs: 100, priority: 0 },
        { id: 'c', arriveAt: 10, durationMs: 10, priority: 0 }, { id: 'd', arriveAt: 20, durationMs: 10, priority: 5 },
        { id: 'e', arriveAt: 20, durationMs: 10, priority: 5 }, { id: 'f', arriveAt: 150, durationMs: 5, priority: 1 },
      ], 2], expect: [
        { id: 'a', start: 0, worker: 0 }, { id: 'b', start: 0, worker: 1 }, { id: 'd', start: 100, worker: 0 },
        { id: 'e', start: 100, worker: 1 }, { id: 'c', start: 110, worker: 0 }, { id: 'f', start: 150, worker: 1 },
      ] },
      { args: [[
        { id: 'low', arriveAt: 0, durationMs: 50, priority: 1 }, { id: 'mid', arriveAt: 10, durationMs: 5, priority: 2 },
        { id: 'high', arriveAt: 20, durationMs: 5, priority: 9 },
      ], 1], expect: [{ id: 'low', start: 0, worker: 0 }, { id: 'high', start: 50, worker: 0 }, { id: 'mid', start: 55, worker: 0 }] },
      { args: [[], 3], expect: [] },
    ],
    starter: S('simulatePriority(jobs, workerCount)'),
    solution: code`
      export function simulatePriority(jobs, workerCount) {
        const pending = jobs.map((j, i) => ({ ...j, i })).sort((a, b) => a.arriveAt - b.arriveAt || a.i - b.i);
        const free = new Array(workerCount).fill(0);
        const waiting = [];
        const out = [];
        let p = 0;
        while (out.length < jobs.length) {
          let w = 0;
          for (let k = 1; k < workerCount; k++) if (free[k] < free[w]) w = k;
          let now = free[w];
          if (!waiting.length && pending[p].arriveAt > now) now = pending[p].arriveAt;
          while (p < pending.length && pending[p].arriveAt <= now) waiting.push(pending[p++]);
          waiting.sort((a, b) => b.priority - a.priority || a.arriveAt - b.arriveAt || a.i - b.i);
          const job = waiting.shift();
          out.push({ id: job.id, start: now, worker: w });
          free[w] = now + job.durationMs;
        }
        return out;
      }
    `,
    hints: ['Keep arrivals sorted and move them into a waiting list as `now` passes them.', 'Sort the waiting list by priority before each pick.'],
    explanation: 'Priority only matters when jobs actually wait: `high` arrives after `low` started, so it cannot preempt it, but it jumps ahead of `mid` the moment the worker frees up. Simulations like this show both the benefit (urgent work waits less) and the cost (low-priority work can starve under steady load).',
    skills: ['background-jobs'],
  }),
]);

// ---------- Lesson 3: concurrency limits ----------

const concurrency = lesson('concurrency-limits', 'Concurrency limits and fairness', `
## Why limit concurrency

A single Node worker can start thousands of async jobs at once. That is rarely what you want. Each job uses something scarce: a database connection from a pool of 20, an API that allows 10 requests per second, memory for an image being resized. Past that limit, extra concurrency does not add throughput. It adds queueing inside the resource, timeouts, and memory pressure.

A **concurrency limit** caps how many jobs run at the same time. The classic tool is a **semaphore**: a counter of permits. \`acquire()\` takes a permit or waits in line; \`release()\` gives it back, handing it straight to the next waiter.

### Worked example: a permit around every job

\`\`\`js
async function withPermit(semaphore, task) {
  const release = await semaphore.acquire();
  try {
    return await task();
  } finally {
    release();
  }
}
\`\`\`

Line by line: wait for a permit. Run the task and **await** it inside \`try\`, so the permit is held for the whole run. Release in \`finally\`, so the permit comes back whether the task resolved or threw. Forgetting \`finally\` is the most common semaphore bug: every failed job leaks a permit until the pool is stuck at zero.

### Fairness: per-key limits

A global limit is not enough when many tenants share one queue. If one customer enqueues 50,000 exports, a FIFO pool spends hours on them while everyone else waits. Two fixes:

- **Per-key limits**: at most N running jobs per tenant (or per API host). When a slot frees, start the earliest waiting job whose key is under its limit, skipping past the busy tenant. This avoids **head-of-line blocking**.
- **Round-robin**: take one job from each tenant in turn.

### Common mistakes

- Releasing outside \`finally\`, so errors leak permits.
- Returning \`task()\` without \`await\` inside \`try\`, so \`finally\` releases before the task finishes.
- A strict FIFO pool with per-key limits that **waits** on the first blocked job instead of skipping it.
- Setting the limit far above the pool size of the resource the jobs share.
`, [
  quiz({
    slug: 'quiz-why-limit',
    prompt: 'Your worker could run 500 jobs at once, but each job needs a database connection and the pool has 20. What is the best concurrency limit to start with?',
    options: [
      'About 20, matching the connection pool',
      '500, to maximize throughput',
      '1, to be safe',
      'No limit; the connection pool will sort it out',
    ],
    answer: 0,
    hints: ['What do jobs 21 to 500 do while they wait for a connection?'],
    explanation: 'Beyond the pool size, extra jobs only wait for connections (and may time out while holding memory). Matching the limit to the bottleneck gives full throughput with no hidden queue.',
  }),
  outputEx({
    slug: 'output-limit-trace',
    code: code`
      const limit = 2;
      let active = 0;
      const waiting = [];
      const log = [];
      function start(name) {
        if (active < limit) { active++; log.push('run ' + name); }
        else { waiting.push(name); log.push('wait ' + name); }
      }
      function finish(name) {
        active--;
        log.push('done ' + name);
        const next = waiting.shift();
        if (next) start(next);
      }
      start('a'); start('b'); start('c'); finish('a'); start('d'); finish('b');
      for (const line of log) console.log(line);
    `,
    hints: ['When `a` finishes, who gets its slot?', 'Is `d` allowed to run immediately when it arrives?'],
    explanation: 'Two slots: `a` and `b` run, `c` waits. When `a` finishes, `c` takes its slot, so `d` arrives to a full pool and waits. When `b` finishes, `d` runs. Waiters are served in FIFO order.',
  }),
  matchEx({
    slug: 'match-limits',
    title: 'Limits and fairness terms',
    prompt: 'Match each term with its meaning.',
    pairs: [
      ['Concurrency limit', 'Maximum number of jobs running at the same moment'],
      ['Rate limit', 'Maximum number of operations per unit of time'],
      ['Per-key limit', 'A cap on running jobs for each tenant or host'],
      ['Head-of-line blocking', 'One stuck item at the front delays everything behind it'],
      ['Round-robin', 'Take one item from each group in turn'],
      ['Semaphore', 'A counter of permits that tasks acquire and release'],
    ],
    explanation: 'A concurrency limit counts what is running now; a rate limit counts what started recently. Per-key limits and round-robin both exist to stop one tenant from monopolizing shared workers.',
  }),
  stepsEx({
    slug: 'worked-pool-timing',
    title: 'Timing a limited pool',
    prompt: 'Four jobs start at t=0 in a pool with concurrency 2: A takes 300 ms, B 100 ms, C 100 ms, D 200 ms. Predict the timeline.',
    steps: [
      { text: 'At t=0 the two permits go to A and B. C and D wait in FIFO order.',
        question: 'When does C start?', options: ['t=100, when B finishes', 't=300, when A finishes', 't=0'], answer: 0 },
      { text: 'B finishes at 100 and hands its permit to C, which runs 100 to 200.',
        question: 'When does D start?', options: ['t=200, when C finishes', 't=300', 't=100'], answer: 0 },
      { text: 'C finishes at 200 and D runs 200 to 400. A finishes at 300.',
        question: 'When is all the work done?', options: ['t=400', 't=300', 't=700'], answer: 0 },
      { text: 'Total 400 ms for 700 ms of work: concurrency 2 roughly halves the wall time. With concurrency 4 it would be 300 ms (bounded by A), so the third and fourth permits buy only 100 ms more.' },
    ],
    hints: ['A freed permit goes to the next waiter immediately.'],
    explanation: 'Tracing a limited pool by hand shows diminishing returns: past a point, the longest job dominates and more concurrency only adds load on shared resources.',
  }),
  codeEx({
    slug: 'semaphore',
    title: 'A semaphore',
    prompt:
      'Export `createSemaphore(max)` returning `{ acquire(), active(), waiting() }`.\n\n' +
      '- `acquire()` returns a promise that resolves to a `release` function as soon as a permit is available. Waiters are served in FIFO order.\n' +
      '- Calling `release()` returns the permit; if someone is waiting, the permit passes directly to the first waiter. Calling the same `release` twice does nothing the second time.\n' +
      '- `active()` is the number of permits held; `waiting()` is the number of pending acquires.',
    starter: S('createSemaphore(max)'),
    solution: code`
      export function createSemaphore(max) {
        let active = 0;
        const queue = [];
        const makeRelease = () => {
          let used = false;
          return () => {
            if (used) return;
            used = true;
            const next = queue.shift();
            if (next) next(makeRelease());
            else active -= 1;
          };
        };
        return {
          acquire() {
            if (active < max) {
              active += 1;
              return Promise.resolve(makeRelease());
            }
            return new Promise((resolve) => queue.push(resolve));
          },
          active: () => active,
          waiting: () => queue.length,
        };
      }
    `,
    tests: [
      t('permits are limited and handed over in FIFO order', `${DEFER}\n${has('createSemaphore')}
        const sem = mod.createSemaphore(2);
        const r1 = await sem.acquire(); const r2 = await sem.acquire();
        assert.equal(sem.active(), 2);
        let got3 = null, got4 = null;
        sem.acquire().then((r) => { got3 = r; });
        sem.acquire().then((r) => { got4 = r; });
        await flush();
        assert.equal(got3, null); assert.equal(sem.waiting(), 2);
        r1(); await flush();
        assert.equal(typeof got3, 'function', 'first waiter gets the permit'); assert.equal(got4, null);
        assert.equal(sem.active(), 2); assert.equal(sem.waiting(), 1);
        r1(); await flush();
        assert.equal(got4, null, 'a second call to the same release does nothing');
        r2(); await flush();
        assert.equal(typeof got4, 'function');
        got3(); got4();
        assert.equal(sem.active(), 0); assert.equal(sem.waiting(), 0);`),
      t('never more than max holders', `${DEFER}\n${has('createSemaphore')}
        const sem = mod.createSemaphore(3);
        let running = 0, peak = 0;
        const task = async (n) => { const release = await sem.acquire(); running++; peak = Math.max(peak, running); for (let i = 0; i < n; i++) await null; running--; release(); };
        await Promise.all([5, 1, 3, 2, 8, 1, 4].map(task));
        assert.equal(peak, 3); assert.equal(sem.active(), 0);`),
      t('a mutex serves three waiters in FIFO order', `${DEFER} ${has('createSemaphore')} const sem = mod.createSemaphore(1); const order = []; const r0 = await sem.acquire(); assert.equal(sem.active(), 1); const ws = ['a', 'b', 'c'].map((name) => sem.acquire().then((release) => { order.push(name); return release; })); await flush(); assert.equal(sem.waiting(), 3); assert.deepStrictEqual(order, []); r0(); const ra = await ws[0]; assert.deepStrictEqual(order, ['a']); assert.equal(sem.active(), 1); ra(); const rb = await ws[1]; rb(); const rc = await ws[2]; assert.deepStrictEqual(order, ['a', 'b', 'c']); rc(); assert.equal(sem.active(), 0); const again = await sem.acquire(); assert.equal(sem.active(), 1); again();`),
    ],
    hints: ['Keep a count of held permits and a queue of `resolve` functions for waiters.', 'On release, if a waiter exists, resolve it with a new release function instead of decrementing the count.', 'Guard each release with a `used` flag.'],
    explanation: 'Handing the permit straight to the next waiter (instead of decrementing and letting anyone grab it) keeps the order fair. The one-shot guard matters in real code, where a release can accidentally be called from both a `catch` and a `finally`.',
    skills: ['background-jobs', 'async-control-flow'],
  }),
  codeEx({
    slug: 'map-limit',
    title: 'Map with a concurrency limit',
    prompt: 'Export `async mapLimit(items, limit, fn)` that calls `await fn(item, index)` for every item with at most `limit` calls running at once, and resolves to the results **in input order**. If any call rejects, `mapLimit` rejects with that error.',
    starter: SA('mapLimit(items, limit, fn)'),
    solution: code`
      export async function mapLimit(items, limit, fn) {
        const results = new Array(items.length);
        let next = 0;
        async function lane() {
          while (next < items.length) {
            const i = next++;
            results[i] = await fn(items[i], i);
          }
        }
        const lanes = Array.from({ length: Math.min(limit, items.length) }, lane);
        await Promise.all(lanes);
        return results;
      }
    `,
    tests: [
      t('respects the limit and keeps order', `${has('mapLimit')}
        let running = 0, peak = 0;
        const ticks = [6, 1, 4, 1, 2, 7, 1];
        const out = await mod.mapLimit(ticks, 3, async (n, i) => { running++; peak = Math.max(peak, running); for (let k = 0; k < n; k++) await null; running--; return n * 10 + i; });
        assert.deepStrictEqual(out, [60, 11, 42, 13, 24, 75, 16]);
        assert.equal(peak, 3);`),
      t('small inputs and errors', `${has('mapLimit')}
        assert.deepStrictEqual(await mod.mapLimit([], 4, async (x) => x), []);
        assert.deepStrictEqual(await mod.mapLimit([1, 2], 10, async (x) => x + 1), [2, 3]);
        await assert.rejects(mod.mapLimit([1, 2, 3], 2, async (x) => { await null; if (x === 2) throw new Error('job 2 failed'); return x; }), /job 2 failed/);`),
      t('a freed slot is reused at once, not after the whole batch', `${has('mapLimit')} const log = []; const out = await mod.mapLimit([6, 1, 1, 1], 2, async (n, i) => { log.push('start' + i); for (let k = 0; k < n; k++) await null; log.push('end' + i); return n + i; }); assert.deepStrictEqual(out, [6, 2, 3, 4]); assert.ok(log.indexOf('start2') < log.indexOf('end0'), 'item 2 starts while item 0 is still running: ' + log.join(' '));`),
    ],
    hints: ['Start `limit` "lanes"; each lane loops, taking the next unclaimed index.', 'Write each result into `results[i]` so order does not depend on finish time.'],
    explanation: 'The lane pattern needs no explicit semaphore: exactly `limit` loops exist, so at most `limit` calls run. Writing by index keeps results in input order even though calls finish in any order.',
    skills: ['async-control-flow', 'background-jobs'],
  }),
  fnEx({
    slug: 'pick-next-per-key',
    title: 'Skip past a busy tenant',
    prompt: 'Export `pickNext(waiting, running, maxPerKey)`. `waiting` is a FIFO array of `{ id, key }`, and `running` lists the jobs currently running as `{ id, key }`. Return the `id` of the **first** waiting job whose key has fewer than `maxPerKey` running jobs, or `null` if none qualifies.',
    fn: 'pickNext',
    cases: [
      { args: [[{ id: 1, key: 'acme' }, { id: 2, key: 'acme' }, { id: 3, key: 'globex' }], [{ id: 9, key: 'acme' }], 1], expect: 3 },
      { args: [[{ id: 1, key: 'acme' }, { id: 2, key: 'globex' }], [{ id: 9, key: 'acme' }], 2], expect: 1 },
      { args: [[{ id: 1, key: 'acme' }], [{ id: 8, key: 'acme' }, { id: 9, key: 'acme' }], 2], expect: null },
      { args: [[], [], 1], expect: null },
      { args: [[{ id: 4, key: 'b' }, { id: 5, key: 'c' }], [{ id: 1, key: 'a' }, { id: 2, key: 'b' }], 1], expect: 5 },
    ],
    starter: S('pickNext(waiting, running, maxPerKey)'),
    solution: code`
      export function pickNext(waiting, running, maxPerKey) {
        const counts = new Map();
        for (const r of running) counts.set(r.key, (counts.get(r.key) ?? 0) + 1);
        const job = waiting.find((w) => (counts.get(w.key) ?? 0) < maxPerKey);
        return job ? job.id : null;
      }
    `,
    hints: ['Count running jobs per key first.', 'Then `find` the first waiting job under its limit.'],
    explanation: 'Skipping ahead to the first eligible job is what prevents head-of-line blocking: one tenant at its limit no longer stalls everyone queued behind it. Within each key, order is still FIFO.',
    skills: ['background-jobs'],
  }),
  fnEx({
    slug: 'round-robin',
    title: 'Round-robin across tenants',
    prompt: 'Export `roundRobin(jobs)`. `jobs` is an array of `{ id, tenant }` in arrival order. Return the ids in a fair order: one job from each tenant in turn (tenants ordered by their first appearance), keeping each tenant\'s own jobs in arrival order, until all jobs are used.',
    fn: 'roundRobin',
    cases: [
      { args: [[{ id: 1, tenant: 'a' }, { id: 2, tenant: 'a' }, { id: 3, tenant: 'a' }, { id: 4, tenant: 'b' }, { id: 5, tenant: 'c' }, { id: 6, tenant: 'b' }]], expect: [1, 4, 5, 2, 6, 3] },
      { args: [[{ id: 'x', tenant: 't1' }]], expect: ['x'] },
      { args: [[]], expect: [] },
      { args: [[{ id: 1, tenant: 'b' }, { id: 2, tenant: 'a' }, { id: 3, tenant: 'b' }, { id: 4, tenant: 'b' }]], expect: [1, 2, 3, 4] },
    ],
    starter: S('roundRobin(jobs)'),
    solution: code`
      export function roundRobin(jobs) {
        const queues = new Map();
        for (const job of jobs) {
          if (!queues.has(job.tenant)) queues.set(job.tenant, []);
          queues.get(job.tenant).push(job.id);
        }
        const out = [];
        while (out.length < jobs.length) {
          for (const q of queues.values()) if (q.length) out.push(q.shift());
        }
        return out;
      }
    `,
    hints: ['A `Map` keeps keys in insertion order, which is first appearance.', 'Loop over the tenant queues repeatedly, taking one from each non-empty queue.'],
    explanation: 'Round-robin bounds how long any tenant waits by the number of active tenants, not by how much work the biggest tenant enqueued. Tenant `a` dumped three jobs first, but `b` and `c` still go second and third.',
    skills: ['background-jobs', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-with-permit',
    title: 'Hold a permit for the whole task',
    prompt: 'Arrange the lines into `withPermit(semaphore, task)`, which runs `task` while holding a permit and always gives the permit back.',
    lines: [
      'async function withPermit(semaphore, task) {',
      '  const release = await semaphore.acquire();',
      '  try {',
      '    return await task();',
      '  } finally {',
      '    release();',
      '  }',
      '}',
    ],
    distractors: ['    return task();'],
    hints: ['When does `finally` run if the `try` returns a promise without awaiting it?'],
    explanation: '`return await task()` keeps execution inside the `try` until the task settles, so `finally` releases afterwards. The distractor returns the pending promise at once and `finally` releases while the task is still running, quietly breaking the limit.',
    skills: ['async-control-flow', 'background-jobs'],
  }),
  spotEx({
    slug: 'spot-release-not-finally',
    title: 'The pool stops after three errors',
    prompt: 'With a semaphore of 3, the worker runs fine until three handlers throw. After that it never starts another job, although the queue is full. Click the lines that must change.',
    code: code`
      async function runLimited(sem, job, handler) {
        const release = await sem.acquire();
        const result = await handler(job);
        release();
        return result;
      }`,
    bugLines: [3, 4],
    hints: ['What happens to the permit when `handler` throws?', 'The call and the release need to be wrapped so release always runs.'],
    explanation: 'When line 3 throws, line 4 never runs and the permit is leaked. After three leaks all permits are gone. Wrapping lines 3 and 4 as `try { return await handler(job); } finally { release(); }` returns the permit on every path.',
    skills: ['debugging', 'error-handling'],
  }),
  codeEx({
    slug: 'keyed-pool',
    title: 'Challenge: a pool with global and per-key limits',
    difficulty: 3,
    prompt:
      'Export `createPool({ concurrency, perKey })` returning `{ run(key, task), stats() }`.\n\n' +
      '- `run(key, task)` returns a promise for the result of `task()` (an async function). At most `concurrency` tasks run in total and at most `perKey` per key.\n' +
      '- When a slot frees, start the **earliest waiting task whose key is under its limit**, skipping past tasks whose key is at its limit (no head-of-line blocking). Keep starting tasks while slots and eligible tasks remain.\n' +
      '- A task that rejects frees its slot, and its `run` promise rejects with the same error.\n' +
      '- `stats()` returns `{ running, waiting }`.',
    starter: S('createPool({ concurrency, perKey })'),
    solution: code`
      export function createPool({ concurrency, perKey }) {
        const waiting = [];
        const byKey = new Map();
        let running = 0;
        function pump() {
          for (let i = 0; i < waiting.length && running < concurrency; ) {
            const item = waiting[i];
            if ((byKey.get(item.key) ?? 0) >= perKey) {
              i += 1;
              continue;
            }
            waiting.splice(i, 1);
            start(item);
          }
        }
        function start({ key, task, resolve, reject }) {
          running += 1;
          byKey.set(key, (byKey.get(key) ?? 0) + 1);
          Promise.resolve()
            .then(task)
            .then(resolve, reject)
            .finally(() => {
              running -= 1;
              byKey.set(key, byKey.get(key) - 1);
              pump();
            });
        }
        return {
          run(key, task) {
            return new Promise((resolve, reject) => {
              waiting.push({ key, task, resolve, reject });
              pump();
            });
          },
          stats() {
            return { running, waiting: waiting.length };
          },
        };
      }
    `,
    tests: [
      t('per-key limits skip ahead without breaking the global limit', `${DEFER}\n${has('createPool')}
        const pool = mod.createPool({ concurrency: 2, perKey: 1 });
        const ds = {}; const started = [];
        const task = (name) => () => { started.push(name); ds[name] = defer(); return ds[name].promise; };
        const pa1 = pool.run('a', task('a1'));
        const pa2 = pool.run('a', task('a2'));
        const pb1 = pool.run('b', task('b1')).then(() => 'ok', (e) => e.message);
        const pc1 = pool.run('c', task('c1'));
        await flush();
        assert.deepStrictEqual(started, ['a1', 'b1'], 'a2 waits for its key; b1 skips ahead; c1 waits for a global slot');
        assert.deepStrictEqual(pool.stats(), { running: 2, waiting: 2 });
        ds.a1.resolve('A1'); await flush();
        assert.equal(await pa1, 'A1');
        assert.deepStrictEqual(started, ['a1', 'b1', 'a2'], 'a2 is the earliest eligible waiter');
        ds.b1.reject(new Error('b failed')); await flush();
        assert.equal(await pb1, 'b failed');
        assert.deepStrictEqual(started, ['a1', 'b1', 'a2', 'c1'], 'a rejected task frees its slot');
        ds.a2.resolve(2); ds.c1.resolve(3);
        assert.equal(await pa2, 2); assert.equal(await pc1, 3);
        await flush();
        assert.deepStrictEqual(pool.stats(), { running: 0, waiting: 0 });`),
      t('peaks never exceed either limit', `${has('createPool')}
        const pool = mod.createPool({ concurrency: 3, perKey: 2 });
        let running = 0, peak = 0; const perKeyNow = {}; let perKeyPeak = 0;
        const make = (key, n) => async () => {
          running++; perKeyNow[key] = (perKeyNow[key] ?? 0) + 1;
          peak = Math.max(peak, running); perKeyPeak = Math.max(perKeyPeak, perKeyNow[key]);
          for (let i = 0; i < n; i++) await null;
          running--; perKeyNow[key]--;
          return key + n;
        };
        const keys = ['x', 'x', 'x', 'x', 'y', 'z', 'y', 'x', 'z', 'y'];
        const out = await Promise.all(keys.map((k, i) => pool.run(k, make(k, (i % 4) + 1))));
        assert.deepStrictEqual(out, keys.map((k, i) => k + ((i % 4) + 1)));
        assert.equal(peak, 3); assert.equal(perKeyPeak, 2);`),
      t('one slot runs tasks in FIFO order and stats count only waiting tasks', `${has('createPool')} const pool = mod.createPool({ concurrency: 1, perKey: 1 }); const started = []; const p1 = pool.run('a', async () => { started.push('a1'); return 'one'; }); const p2 = pool.run('b', async () => { started.push('b1'); return 'two'; }); const p3 = pool.run('a', async () => { started.push('a2'); throw new Error('three'); }); assert.deepStrictEqual(pool.stats(), { running: 1, waiting: 2 }); assert.equal(await p1, 'one'); assert.equal(await p2, 'two'); await assert.rejects(p3, /three/); assert.deepStrictEqual(started, ['a1', 'b1', 'a2']); for (let i = 0; i < 20; i++) await Promise.resolve(); assert.deepStrictEqual(pool.stats(), { running: 0, waiting: 0 });`),
    ],
    hints: ['Keep a waiting array plus a running count per key.', 'Write a `pump()` that scans the waiting list from the front, starting every eligible task while global slots remain.', 'Call `pump()` after enqueueing and after every task settles (use `finally`).'],
    explanation: 'This is a fair worker pool: the global limit protects shared resources and the per-key limit stops one tenant from taking every slot. Scanning past ineligible tasks is the key detail; a pool that waited on the first blocked task would idle while other tenants\' work sat in the queue.',
    skills: ['background-jobs', 'async-control-flow'],
  }),
  fnEx({
    slug: 'schedule-with-limits',
    title: 'Plan a run with global and per-key limits',
    reviewOf: ref(M, 'concurrency-limits', 'keyed-pool'),
    prompt:
      'Export `scheduleWithLimits(jobs, { concurrency, perKey })`. Every job `{ id, key, durationMs }` is waiting at time 0, in FIFO order. At time 0 and at every moment a job finishes, first remove all jobs that finished at that moment, then scan the waiting jobs from the front and start each one whose key is under `perKey`, while fewer than `concurrency` are running.\n\n' +
      'Return `[{ id, start, end }]` in **input** order.',
    fn: 'scheduleWithLimits',
    cases: [
      { args: [[
        { id: 'a', key: 't1', durationMs: 100 }, { id: 'b', key: 't1', durationMs: 50 }, { id: 'c', key: 't2', durationMs: 30 },
        { id: 'd', key: 't1', durationMs: 10 }, { id: 'e', key: 't3', durationMs: 40 },
      ], { concurrency: 2, perKey: 1 }], expect: [
        { id: 'a', start: 0, end: 100 }, { id: 'b', start: 100, end: 150 }, { id: 'c', start: 0, end: 30 },
        { id: 'd', start: 150, end: 160 }, { id: 'e', start: 30, end: 70 },
      ] },
      { args: [[
        { id: 1, key: 'k', durationMs: 10 }, { id: 2, key: 'k', durationMs: 10 }, { id: 3, key: 'k', durationMs: 10 },
      ], { concurrency: 5, perKey: 2 }], expect: [{ id: 1, start: 0, end: 10 }, { id: 2, start: 0, end: 10 }, { id: 3, start: 10, end: 20 }] },
      { args: [[], { concurrency: 1, perKey: 1 }], expect: [] },
    ],
    starter: S('scheduleWithLimits(jobs, { concurrency, perKey })'),
    solution: code`
      export function scheduleWithLimits(jobs, { concurrency, perKey }) {
        const waiting = jobs.map((j, i) => ({ ...j, i }));
        const running = [];
        const result = new Array(jobs.length);
        let now = 0;
        while (waiting.length || running.length) {
          for (let k = running.length - 1; k >= 0; k--) if (running[k].end <= now) running.splice(k, 1);
          for (let k = 0; k < waiting.length && running.length < concurrency; ) {
            const job = waiting[k];
            const sameKey = running.filter((r) => r.key === job.key).length;
            if (sameKey >= perKey) {
              k += 1;
              continue;
            }
            const end = now + job.durationMs;
            running.push({ key: job.key, end });
            result[job.i] = { id: job.id, start: now, end };
            waiting.splice(k, 1);
          }
          if (!running.length) break;
          now = Math.min(...running.map((r) => r.end));
        }
        return result;
      }
    `,
    hints: ['Jump `now` straight to the next finish time instead of stepping by 1.', 'At each moment, drop finished jobs before starting new ones.'],
    explanation: 'Planning on paper shows the same behavior as the live pool: `e` (tenant t3) starts at 30 even though `b` and `d` are ahead of it, because t1 is at its limit. Without skip-ahead, `e` would wait until 160.',
    skills: ['background-jobs'],
  }),
]);

export default module_(M, 'Queues & Workers', [inMemoryQueue, workerLoop, concurrency]);
