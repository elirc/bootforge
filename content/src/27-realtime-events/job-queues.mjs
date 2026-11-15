import { lesson, module_, codeEx, quiz, outputEx, code } from '../_lib.mjs';

const C = 'realtime-events/job-queues';
const t = (name, body) => ({ name, code: body });

// A test helper: an async task that takes `ticks` microtask turns and tracks concurrency.
const TRACKER =
  'const tracker = () => { let inFlight = 0; const st = { max: 0, order: [] }; st.task = (label, ticks, value) => async () => { inFlight++; st.max = Math.max(st.max, inFlight); for (let i = 0; i < ticks; i++) await Promise.resolve(); inFlight--; st.order.push(label); return value; }; return st; };';

// ---------- Lesson: retries-dlq ----------

const retries = lesson(
  'retries-dlq',
  'Retries, attempts & dead letters',
  `
## Work that happens later

A **job queue** decouples asking for work from doing it. An HTTP handler enqueues "send the welcome email" and responds immediately, and a worker picks the job up and runs it. Queues absorb traffic spikes, survive worker restarts, and give failed work a second chance.

> As in the rest of this course, the queues here are in-memory simulations with injected clocks. Real systems (BullMQ, SQS, RabbitMQ, Postgres-backed queues) persist jobs, but their retry logic is exactly this.

### Attempts, backoff and dead letters

Each job records how many **attempts** it has had. On failure, a worker decides:

1. **Is the error retryable?** A timeout or a 503 probably is. A validation error or a 404 never will be, so retrying just wastes work.
2. **Attempts left?** If \`attempts < maxAttempts\`, schedule a retry with backoff.
3. Otherwise move the job to a **dead-letter queue (DLQ)**: a parking lot for jobs that need a human or a code fix. Nothing is silently lost, and a poison message cannot block the queue forever.

\`\`\`js
function onFailure(job, err, { now, maxAttempts, base }) {
  const attempts = job.attempts + 1;
  if (err.retryable === false || attempts >= maxAttempts)
    return { kind: 'dead', job: { ...job, attempts, error: err.message } };
  const delay = base * 2 ** (attempts - 1);       // 1x, 2x, 4x ...
  return { kind: 'retry', job: { ...job, attempts, runAt: now + delay } };
}

onFailure({ id: 'j1', attempts: 0 }, new Error('timeout'), { now: 1000, maxAttempts: 3, base: 500 });
// -> { kind: 'retry', job: { id: 'j1', attempts: 1, runAt: 1500 } }
\`\`\`

Line by line: the attempt that just failed is counted first. A permanent error, or running out of attempts, sends the job to the DLQ **with the error recorded**, which is your debugging evidence. Otherwise the job gets a new \`runAt\`, and the worker skips it until the clock passes that time. The job object is copied, never mutated, so the caller decides where the new version goes.

### Common mistakes

- Retrying permanent errors (bad input, 4xx) until attempts run out, which delays the DLQ and wastes capacity.
- Off-by-one attempt counting: decide whether \`maxAttempts\` counts the first try. Here it does: \`maxAttempts: 3\` means one try plus two retries.
- Dropping failed jobs instead of dead-lettering them, so failures become invisible.
- Retrying immediately in a tight loop instead of with backoff.
`,
  [
    quiz({
      slug: 'quiz-at-least-once',
      prompt: 'A worker finishes charging a card, then crashes **before** acknowledging the job. The queue redelivers it. What delivery guarantee is this queue giving?',
      options: [
        'At-least-once: jobs are never lost but may run more than once',
        'Exactly-once: the queue guarantees a single execution of every job',
        'At-most-once: jobs may be lost but never repeated',
        'No guarantee at all',
      ],
      answer: 0,
      hints: ['The job ran once and will run again.'],
      explanation:
        'Redelivering any job that was not acknowledged means no job is lost, but a crash between doing the work and acknowledging it causes a repeat. That is at-least-once delivery, the default for almost every real queue. Handlers must therefore be idempotent, which is the next lesson.',
    }),
    quiz({
      slug: 'quiz-dead-letter',
      prompt: 'Why move a job that keeps failing to a dead-letter queue instead of retrying it forever?',
      options: [
        'A poison job would waste capacity forever and hide the failure. The DLQ keeps it for inspection and replay',
        'Dead-letter queues process jobs faster',
        'Retrying forever is impossible in JavaScript',
        'So the job is deleted automatically',
      ],
      answer: 0,
      hints: ['What does a job that can never succeed cost you?'],
      explanation:
        'A job that fails for a permanent reason, such as a malformed payload or a deleted user, will never succeed. Endless retries burn worker time and can starve healthy jobs. The DLQ makes the failure visible and lets you fix the cause and redrive the job.',
    }),
    outputEx({
      slug: 'output-drain-log',
      code: code`
        const jobs = [{ id: 'a', attempts: 0 }, { id: 'b', attempts: 0 }];
        const failuresLeft = { a: 1, b: 5 };
        const queue = [...jobs];
        const maxAttempts = 3;
        while (queue.length) {
          const job = queue.shift();
          const attempts = job.attempts + 1;
          if (failuresLeft[job.id]-- > 0) {
            if (attempts >= maxAttempts) console.log(job.id, 'dead after', attempts);
            else { console.log(job.id, 'retry', attempts); queue.push({ ...job, attempts }); }
          } else {
            console.log(job.id, 'done on attempt', attempts);
          }
        }
      `,
      difficulty: 2,
      hints: ['a fails once. b fails every time it is tried.', 'Retries go to the back of the queue.'],
      explanation:
        "a fails on attempt 1 and goes to the back. b fails attempt 1 too. a succeeds on attempt 2. b fails attempt 2, and on attempt 3 it reaches maxAttempts and is dead-lettered. Re-queueing at the back lets other jobs run between retries, a simple form of fairness.",
    }),
    codeEx({
      slug: 'fifo-queue',
      title: 'A FIFO job queue',
      prompt: code`
        Export \`createQueue({ nextId })\`. \`nextId()\` is an injected id generator. Return:
        - \`enqueue(payload)\`: create \`{ id: nextId(), payload, attempts: 0 }\`, add it to the back, and return the job
        - \`dequeue()\`: remove and return the front job, or \`null\` when empty
        - \`size\` (getter)
        - \`peek()\`: the front job without removing it, or \`null\`
      `,
      starter: 'export function createQueue({ nextId }) {\n  // your code here\n}\n',
      solution: code`
        export function createQueue({ nextId }) {
          const items = [];
          return {
            enqueue(payload) {
              const job = { id: nextId(), payload, attempts: 0 };
              items.push(job);
              return job;
            },
            dequeue() {
              return items.length ? items.shift() : null;
            },
            peek() {
              return items.length ? items[0] : null;
            },
            get size() {
              return items.length;
            },
          };
        }
      `,
      tests: [
        t('FIFO order', "assert.equal(typeof mod.createQueue, 'function', 'export createQueue'); let n = 0; const q = mod.createQueue({ nextId: () => 'j' + (++n) }); assert.deepStrictEqual(q.enqueue({ to: 'a' }), { id: 'j1', payload: { to: 'a' }, attempts: 0 }); q.enqueue({ to: 'b' }); assert.equal(q.size, 2); assert.equal(q.peek().id, 'j1'); assert.equal(q.dequeue().id, 'j1'); assert.equal(q.dequeue().id, 'j2'); assert.equal(q.dequeue(), null); assert.equal(q.peek(), null); assert.equal(q.size, 0);"),
      ],
      hints: ['An array with push and shift is enough for a simulation.'],
      explanation:
        'The id generator is injected so that ids are deterministic in tests (real queues use UUIDs or database sequences). Jobs carry their attempt count from the start, because retry logic needs it on every failure.',
    }),
    codeEx({
      slug: 'run-attempt',
      title: 'Run one attempt',
      prompt: code`
        Export \`runAttempt(job, handler, maxAttempts)\`. \`handler(payload)\` is synchronous. Count the attempt, then:
        - success: \`{ status: 'done', job: { ...job, attempts: n }, result }\`
        - failure with attempts left (\`n < maxAttempts\`): \`{ status: 'retry', job: { ...job, attempts: n }, error }\`
        - failure with no attempts left: \`{ status: 'dead', job: { ...job, attempts: n }, error }\`
        Here \`n = job.attempts + 1\` and \`error\` is the thrown error's message. Never mutate \`job\`.
      `,
      starter: 'export function runAttempt(job, handler, maxAttempts) {\n  // your code here\n}\n',
      solution: code`
        export function runAttempt(job, handler, maxAttempts) {
          const next = { ...job, attempts: job.attempts + 1 };
          try {
            const result = handler(job.payload);
            return { status: 'done', job: next, result };
          } catch (err) {
            const error = err instanceof Error ? err.message : String(err);
            return { status: next.attempts < maxAttempts ? 'retry' : 'dead', job: next, error };
          }
        }
      `,
      tests: [
        t('success', "assert.equal(typeof mod.runAttempt, 'function', 'export runAttempt'); const job = { id: 'j', payload: 2, attempts: 0 }; assert.deepStrictEqual(mod.runAttempt(job, (p) => p * 10, 3), { status: 'done', job: { id: 'j', payload: 2, attempts: 1 }, result: 20 }); assert.equal(job.attempts, 0);"),
        t('retry then dead', "const boom = () => { throw new Error('smtp 503'); }; assert.deepStrictEqual(mod.runAttempt({ id: 'j', payload: null, attempts: 1 }, boom, 3), { status: 'retry', job: { id: 'j', payload: null, attempts: 2 }, error: 'smtp 503' }); assert.deepStrictEqual(mod.runAttempt({ id: 'j', payload: null, attempts: 2 }, boom, 3), { status: 'dead', job: { id: 'j', payload: null, attempts: 3 }, error: 'smtp 503' });"),
        t('maxAttempts 1 means no retries', "assert.equal(mod.runAttempt({ id: 'x', payload: 0, attempts: 0 }, () => { throw new Error('no'); }, 1).status, 'dead');"),
      ],
      hints: ['Build the incremented job first with spread.', 'Compare the new attempt count with maxAttempts inside catch.'],
      skills: ['job-queues', 'error-handling'],
      explanation:
        'Counting the attempt before deciding makes maxAttempts mean "total tries including the first", the most common convention (SQS calls it maxReceiveCount). Returning a status union rather than throwing lets the queue route the job without try/catch at every call site.',
    }),
    codeEx({
      slug: 'retry-at',
      title: 'Schedule the next retry',
      prompt: code`
        Export \`retryAt(attempts, now, { base, max })\`, where \`attempts\` is the number of attempts already made (at least 1). Return \`now + min(max, base * 2^(attempts - 1))\`.
        So after the first failure the job waits \`base\`, after the second \`2 * base\`, and so on, capped at \`max\`.
      `,
      starter: 'export function retryAt(attempts, now, { base, max }) {\n  // your code here\n}\n',
      solution: code`
        export function retryAt(attempts, now, { base, max }) {
          return now + Math.min(max, base * 2 ** (attempts - 1));
        }
      `,
      tests: [
        t('doubling schedule', "assert.equal(typeof mod.retryAt, 'function', 'export retryAt'); const o = { base: 1000, max: 60000 }; assert.deepStrictEqual([1, 2, 3, 4].map((a) => mod.retryAt(a, 5000, o)), [6000, 7000, 9000, 13000]);"),
        t('capped', "assert.equal(mod.retryAt(20, 0, { base: 1000, max: 60000 }), 60000);"),
      ],
      hints: ['The exponent is attempts - 1, so the first retry waits exactly base.'],
      skills: ['backoff-retry'],
      explanation:
        'Storing an absolute runAt, rather than a relative delay, lets any worker decide whether a job is due with one comparison against the clock, even after a restart. The cap stops a long outage from pushing retries days into the future.',
    }),
    codeEx({
      slug: 'is-retryable',
      title: 'Retryable or permanent?',
      prompt: code`
        Export \`isRetryable(err)\` applying these rules in order:
        1. \`err.retryable === false\`: false. \`err.retryable === true\`: true.
        2. \`err.code\` is \`'ETIMEDOUT'\`, \`'ECONNRESET'\` or \`'EAI_AGAIN'\`: true.
        3. \`err.status\` is 408 or 429, or is between 500 and 599: true. Any other 4xx status: false.
        4. Otherwise: true (unknown errors get the benefit of the doubt).
      `,
      starter: 'export function isRetryable(err) {\n  // your code here\n}\n',
      solution: code`
        export function isRetryable(err) {
          if (err.retryable === false) return false;
          if (err.retryable === true) return true;
          if (['ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN'].includes(err.code)) return true;
          const s = err.status;
          if (typeof s === 'number') {
            if (s === 408 || s === 429 || (s >= 500 && s <= 599)) return true;
            if (s >= 400 && s <= 499) return false;
          }
          return true;
        }
      `,
      tests: [
        t('explicit flag wins', "assert.equal(typeof mod.isRetryable, 'function', 'export isRetryable'); assert.equal(mod.isRetryable({ retryable: false, status: 503 }), false); assert.equal(mod.isRetryable({ retryable: true, status: 400 }), true);"),
        t('network codes', "assert.equal(mod.isRetryable({ code: 'ECONNRESET' }), true); assert.equal(mod.isRetryable({ code: 'ETIMEDOUT' }), true);"),
        t('http statuses', "assert.deepStrictEqual([408, 429, 500, 503, 599, 400, 401, 404, 422].map((status) => mod.isRetryable({ status })), [true, true, true, true, true, false, false, false, false]);"),
        t('unknown defaults to retryable', "assert.equal(mod.isRetryable(new Error('weird')), true); assert.equal(mod.isRetryable({ status: 302 }), true);"),
      ],
      hints: ['Check the explicit flag first, then the network codes, then the status ranges.'],
      skills: ['job-queues', 'http-semantics'],
      explanation:
        "Status semantics from the HTTP course drive the decision. 408 and 429 mean 'try again later', 5xx means the server failed, and other 4xx codes mean the request itself is wrong, so repeating it cannot help. An explicit retryable flag lets application code override the heuristics when it knows better.",
    }),
    codeEx({
      slug: 'drain-sync',
      title: 'Drain a queue with retries',
      prompt: code`
        Export \`drain(jobs, handler, { maxAttempts })\`. \`jobs\` is an array of \`{ id, payload, attempts }\` and \`handler(payload)\` is synchronous.
        Process jobs FIFO. A failed job with attempts left goes to the **back** of the queue with its attempt count increased. A job out of attempts is dead-lettered.
        Return \`{ done, dead }\`: \`done\` is the ids in completion order, and \`dead\` is \`[{ id, attempts, error }]\` in the order they died. Do not mutate the input array or its jobs.
      `,
      starter: 'export function drain(jobs, handler, { maxAttempts }) {\n  // your code here\n}\n',
      solution: code`
        export function drain(jobs, handler, { maxAttempts }) {
          const queue = [...jobs];
          const done = [];
          const dead = [];
          while (queue.length) {
            const job = queue.shift();
            const attempts = job.attempts + 1;
            try {
              handler(job.payload);
              done.push(job.id);
            } catch (err) {
              const error = err instanceof Error ? err.message : String(err);
              if (attempts < maxAttempts) queue.push({ ...job, attempts });
              else dead.push({ id: job.id, attempts, error });
            }
          }
          return { done, dead };
        }
      `,
      tests: [
        t('retries go to the back', "assert.equal(typeof mod.drain, 'function', 'export drain'); const fails = { a: 1 }; const calls = []; const handler = (p) => { calls.push(p); if (fails[p]-- > 0) throw new Error('flaky'); }; const jobs = [{ id: 1, payload: 'a', attempts: 0 }, { id: 2, payload: 'b', attempts: 0 }]; assert.deepStrictEqual(mod.drain(jobs, handler, { maxAttempts: 3 }), { done: [2, 1], dead: [] }); assert.deepStrictEqual(calls, ['a', 'b', 'a']);"),
        t('dead after max attempts', "const jobs = [{ id: 'x', payload: 0, attempts: 0 }, { id: 'y', payload: 1, attempts: 2 }]; const r = mod.drain(jobs, () => { throw new Error('down'); }, { maxAttempts: 3 }); assert.deepStrictEqual(r, { done: [], dead: [{ id: 'y', attempts: 3, error: 'down' }, { id: 'x', attempts: 3, error: 'down' }] }); assert.equal(jobs[0].attempts, 0);"),
      ],
      hints: ['Copy the jobs into a working queue array.', 'In catch, either push an updated copy to the back or record it as dead.'],
      skills: ['job-queues', 'error-handling'],
      explanation:
        'Putting retries at the back means a flaky job does not monopolize the worker, and every other job gets a turn first. The second test shows why recording attempts matters: a job that was already tried twice before this drain dies after one more failure.',
    }),
    codeEx({
      slug: 'drain-async',
      title: 'Drain with async handlers',
      prompt: code`
        Export \`async drainAsync(jobs, handler, { maxAttempts, isRetryable = () => true })\`. Same as \`drain\`, but \`handler\` returns a promise and is awaited **one job at a time**.
        A rejection where \`isRetryable(err)\` is false dead-letters the job immediately, whatever its attempt count. Return \`{ done, dead, calls }\`, where \`calls\` is the total number of handler invocations.
      `,
      starter: 'export async function drainAsync(jobs, handler, { maxAttempts, isRetryable = () => true }) {\n  // your code here\n}\n',
      solution: code`
        export async function drainAsync(jobs, handler, { maxAttempts, isRetryable = () => true }) {
          const queue = [...jobs];
          const done = [];
          const dead = [];
          let calls = 0;
          while (queue.length) {
            const job = queue.shift();
            const attempts = job.attempts + 1;
            calls++;
            try {
              await handler(job.payload);
              done.push(job.id);
            } catch (err) {
              const error = err instanceof Error ? err.message : String(err);
              if (isRetryable(err) && attempts < maxAttempts) queue.push({ ...job, attempts });
              else dead.push({ id: job.id, attempts, error });
            }
          }
          return { done, dead, calls };
        }
      `,
      tests: [
        t('awaits handlers and retries', "assert.equal(typeof mod.drainAsync, 'function', 'export drainAsync'); let n = 0; const handler = async (p) => { await Promise.resolve(); if (p === 'flaky' && n++ === 0) throw new Error('timeout'); }; const r = await mod.drainAsync([{ id: 1, payload: 'flaky', attempts: 0 }, { id: 2, payload: 'ok', attempts: 0 }], handler, { maxAttempts: 2 }); assert.deepStrictEqual(r, { done: [2, 1], dead: [], calls: 3 });"),
        t('permanent errors dead-letter immediately', "const handler = async () => { const e = new Error('invalid address'); e.permanent = true; throw e; }; const r = await mod.drainAsync([{ id: 'm', payload: {}, attempts: 0 }], handler, { maxAttempts: 5, isRetryable: (e) => !e.permanent }); assert.deepStrictEqual(r, { done: [], dead: [{ id: 'm', attempts: 1, error: 'invalid address' }], calls: 1 });"),
        t('one at a time', "let active = 0, maxActive = 0; const handler = async () => { active++; maxActive = Math.max(maxActive, active); await Promise.resolve(); await Promise.resolve(); active--; }; await mod.drainAsync([1, 2, 3].map((id) => ({ id, payload: id, attempts: 0 })), handler, { maxAttempts: 1 }); assert.equal(maxActive, 1);"),
      ],
      hints: ['Same loop as drain, with await handler(...) inside try.', 'Check isRetryable(err) together with the attempts condition.'],
      skills: ['job-queues', 'async-control-flow'],
      explanation:
        "Awaiting inside the loop serializes the work, so exactly one job is in flight. That is the simplest correct worker, and the baseline the concurrency-limited pool improves on later. The isRetryable hook means a bad email address costs one call instead of five.",
    }),
    codeEx({
      slug: 'redrive',
      title: 'Redrive dead letters',
      prompt: code`
        After fixing a bug, you replay some dead-lettered jobs. Export \`redrive(dlq, shouldRetry)\`. \`dlq\` is an array of \`{ id, payload, attempts, error }\`.
        Return \`{ queue, dlq }\`. \`queue\` holds the jobs where \`shouldRetry(job)\` is true, reset to \`{ id, payload, attempts: 0 }\` with no error field. \`dlq\` holds the rest, unchanged. Keep the original order and never mutate the inputs.
      `,
      starter: 'export function redrive(dlq, shouldRetry) {\n  // your code here\n}\n',
      solution: code`
        export function redrive(dlq, shouldRetry) {
          const queue = [];
          const rest = [];
          for (const job of dlq) {
            if (shouldRetry(job)) queue.push({ id: job.id, payload: job.payload, attempts: 0 });
            else rest.push(job);
          }
          return { queue, dlq: rest };
        }
      `,
      tests: [
        t('splits and resets', "assert.equal(typeof mod.redrive, 'function', 'export redrive'); const dlq = [{ id: 1, payload: 'a', attempts: 3, error: 'smtp 503' }, { id: 2, payload: 'b', attempts: 3, error: 'invalid address' }, { id: 3, payload: 'c', attempts: 5, error: 'smtp 503' }]; const r = mod.redrive(dlq, (j) => j.error.startsWith('smtp')); assert.deepStrictEqual(r.queue, [{ id: 1, payload: 'a', attempts: 0 }, { id: 3, payload: 'c', attempts: 0 }]); assert.deepStrictEqual(r.dlq, [dlq[1]]); assert.equal(r.dlq[0], dlq[1]); assert.equal(dlq.length, 3); assert.equal(dlq[0].attempts, 3);"),
      ],
      hints: ['One pass with two output arrays.', 'Build a fresh object for redriven jobs so the error field is dropped.'],
      skills: ['job-queues', 'immutability'],
      explanation:
        'Redrive is the payoff of dead-lettering: the failed work and its error are kept, so once the cause is fixed you replay exactly the affected jobs. Resetting attempts gives them a full retry budget. Filtering by error lets you leave the truly bad inputs parked.',
    }),
    codeEx({
      slug: 'job-queue-challenge',
      title: 'Challenge: a scheduled job queue',
      difficulty: 3,
      prompt: code`
        Export \`createJobQueue({ handler, now, maxAttempts, base, max })\`. \`handler(payload)\` is async and \`now()\` is an injected clock.
        - \`enqueue(id, payload)\`: add a job that is due immediately (\`runAt = now()\`).
        - \`async tick()\`: process, **one at a time**, every job whose \`runAt <= now()\` at the moment tick starts, ordered by \`runAt\` and then by enqueue order. Return the number of handler calls made.
          - Success: the job is completed.
          - Failure with \`err.retryable === false\`: dead immediately.
          - Other failure: if \`attempts < maxAttempts\`, set \`runAt = now() + min(max, base * 2^(attempts - 1))\` and keep it queued. Otherwise it is dead.
        - \`stats()\`: \`{ queued, completed, dead }\` counts.
        - \`deadLetters()\`: array of \`{ id, attempts, error }\` in the order they died.
        Jobs rescheduled during a tick must not run again in the same tick.
      `,
      starter: 'export function createJobQueue({ handler, now, maxAttempts, base, max }) {\n  // your code here\n}\n',
      solution: code`
        export function createJobQueue({ handler, now, maxAttempts, base, max }) {
          let seq = 0;
          let jobs = [];
          let completed = 0;
          const dead = [];
          return {
            enqueue(id, payload) {
              jobs.push({ id, payload, attempts: 0, runAt: now(), order: seq++ });
            },
            async tick() {
              const start = now();
              const due = jobs.filter((j) => j.runAt <= start).sort((a, b) => a.runAt - b.runAt || a.order - b.order);
              let calls = 0;
              for (const job of due) {
                calls++;
                job.attempts++;
                try {
                  await handler(job.payload);
                  completed++;
                  jobs = jobs.filter((j) => j !== job);
                } catch (err) {
                  const error = err instanceof Error ? err.message : String(err);
                  if (err?.retryable !== false && job.attempts < maxAttempts) {
                    job.runAt = now() + Math.min(max, base * 2 ** (job.attempts - 1));
                  } else {
                    dead.push({ id: job.id, attempts: job.attempts, error });
                    jobs = jobs.filter((j) => j !== job);
                  }
                }
              }
              return calls;
            },
            stats() {
              return { queued: jobs.length, completed, dead: dead.length };
            },
            deadLetters() {
              return dead.map((d) => ({ ...d }));
            },
          };
        }
      `,
      tests: [
        t('runs due jobs in order', "assert.equal(typeof mod.createJobQueue, 'function', 'export createJobQueue'); let clock = 0; const ran = []; const q = mod.createJobQueue({ handler: async (p) => { ran.push(p); }, now: () => clock, maxAttempts: 3, base: 100, max: 1000 }); q.enqueue('a', 'A'); q.enqueue('b', 'B'); assert.equal(await q.tick(), 2); assert.deepStrictEqual(ran, ['A', 'B']); assert.deepStrictEqual(q.stats(), { queued: 0, completed: 2, dead: 0 });"),
        t('failed jobs wait for their backoff', "let clock = 1000; let fails = 2; const q = mod.createJobQueue({ handler: async () => { if (fails-- > 0) throw new Error('503'); }, now: () => clock, maxAttempts: 5, base: 100, max: 1000 }); q.enqueue('j', null); assert.equal(await q.tick(), 1); assert.equal(await q.tick(), 0, 'not due yet'); clock = 1099; assert.equal(await q.tick(), 0); clock = 1100; assert.equal(await q.tick(), 1); clock = 1299; assert.equal(await q.tick(), 0); clock = 1300; assert.equal(await q.tick(), 1); assert.deepStrictEqual(q.stats(), { queued: 0, completed: 1, dead: 0 });"),
        t('dead after maxAttempts with the error', "let clock = 0; const q = mod.createJobQueue({ handler: async () => { throw new Error('smtp down'); }, now: () => clock, maxAttempts: 2, base: 10, max: 10 }); q.enqueue('m', {}); await q.tick(); clock = 10; await q.tick(); assert.deepStrictEqual(q.stats(), { queued: 0, completed: 0, dead: 1 }); assert.deepStrictEqual(q.deadLetters(), [{ id: 'm', attempts: 2, error: 'smtp down' }]);"),
        t('permanent errors skip retries', "let clock = 0; const q = mod.createJobQueue({ handler: async (p) => { if (p === 'bad') { const e = new Error('invalid payload'); e.retryable = false; throw e; } }, now: () => clock, maxAttempts: 9, base: 10, max: 10 }); q.enqueue('x', 'bad'); q.enqueue('y', 'good'); assert.equal(await q.tick(), 2); assert.deepStrictEqual(q.deadLetters(), [{ id: 'x', attempts: 1, error: 'invalid payload' }]); assert.deepStrictEqual(q.stats(), { queued: 0, completed: 1, dead: 1 });"),
        t('ordering by runAt then enqueue order, one at a time', "let clock = 0; const ran = []; let active = 0, maxActive = 0; let failFirst = true; const q = mod.createJobQueue({ handler: async (p) => { active++; maxActive = Math.max(maxActive, active); await Promise.resolve(); active--; ran.push(p); if (p === 'early' && failFirst) { failFirst = false; throw new Error('x'); } }, now: () => clock, maxAttempts: 3, base: 50, max: 50 }); q.enqueue('e', 'early'); await q.tick(); clock = 60; q.enqueue('l', 'late'); await q.tick(); assert.deepStrictEqual(ran, ['early', 'early', 'late'], 'the retried job (runAt 50) runs before the job enqueued at 60'); assert.equal(maxActive, 1);"),
      ],
      hints: [
        'Store jobs as { id, payload, attempts, runAt, order } so they can be sorted by runAt and then order.',
        'In tick, select the due jobs once at the start. Rescheduled jobs then cannot run twice in the same tick.',
        'Remove a job from the list on success or death. On retry just update runAt.',
      ],
      skills: ['job-queues', 'backoff-retry'],
      explanation:
        "This is a miniature BullMQ or SQS consumer: delayed retries via runAt, permanent-error short circuit, a dead-letter list with evidence, and deterministic ordering. Taking the due set once per tick prevents a failing job from spinning in a tight loop within one tick. Ordering by runAt means work that has waited longest goes first. Because the clock is injected, the whole retry timeline is testable without waiting a single real millisecond.",
    }),
    codeEx({
      slug: 'outbox-sender',
      title: 'Send an email outbox with inline retries',
      reviewOf: `${C}/retries-dlq/job-queue-challenge`,
      prompt: code`
        A small app sends its email outbox in a nightly script instead of using a long-running worker. Export \`async sendOutbox(emails, send, { maxAttempts })\`. \`emails\` is an array of \`{ id, to }\` and \`send(email)\` is async.
        Try each email in order, retrying it **immediately** (no scheduling) up to \`maxAttempts\` total tries, before moving to the next email.
        - If a failure has \`err.permanent === true\`, stop retrying that email at once.
        - Return \`{ sent, failed }\`. \`sent\` is an array of \`{ id, attempts }\` and \`failed\` is an array of \`{ id, attempts, reason, permanent }\` with \`permanent\` a boolean.
      `,
      starter: 'export async function sendOutbox(emails, send, { maxAttempts }) {\n  // your code here\n}\n',
      solution: code`
        export async function sendOutbox(emails, send, { maxAttempts }) {
          const sent = [];
          const failed = [];
          for (const email of emails) {
            let attempts = 0;
            while (true) {
              attempts++;
              try {
                await send(email);
                sent.push({ id: email.id, attempts });
                break;
              } catch (err) {
                const permanent = err?.permanent === true;
                if (permanent || attempts >= maxAttempts) {
                  failed.push({ id: email.id, attempts, reason: err instanceof Error ? err.message : String(err), permanent });
                  break;
                }
              }
            }
          }
          return { sent, failed };
        }
      `,
      tests: [
        t('retries flaky sends inline', "assert.equal(typeof mod.sendOutbox, 'function', 'export sendOutbox'); const tries = {}; const send = async (e) => { tries[e.id] = (tries[e.id] ?? 0) + 1; if (e.id === 1 && tries[1] < 3) throw new Error('421 try later'); }; const r = await mod.sendOutbox([{ id: 1, to: 'a@x' }, { id: 2, to: 'b@x' }], send, { maxAttempts: 3 }); assert.deepStrictEqual(r, { sent: [{ id: 1, attempts: 3 }, { id: 2, attempts: 1 }], failed: [] });"),
        t('gives up after max and on permanent errors', "const send = async (e) => { if (e.to === 'bad') { const err = new Error('550 no such user'); err.permanent = true; throw err; } throw new Error('timeout'); }; const r = await mod.sendOutbox([{ id: 'p', to: 'bad' }, { id: 't', to: 'slow' }], send, { maxAttempts: 2 }); assert.deepStrictEqual(r, { sent: [], failed: [{ id: 'p', attempts: 1, reason: '550 no such user', permanent: true }, { id: 't', attempts: 2, reason: 'timeout', permanent: false }] });"),
        t("one failing email does not stop the rest; a thrown string is recorded", "const tries = {}; const send = async (e) => { tries[e.id] = (tries[e.id] ?? 0) + 1; if (e.id === 'b') throw 'smtp down'; }; const r = await mod.sendOutbox([{ id: 'a' }, { id: 'b' }, { id: 'c' }], send, { maxAttempts: 2 }); assert.deepStrictEqual(r, { sent: [{ id: 'a', attempts: 1 }, { id: 'c', attempts: 1 }], failed: [{ id: 'b', attempts: 2, reason: 'smtp down', permanent: false }] }); assert.deepStrictEqual(tries, { a: 1, b: 2, c: 1 });"),
      ],
      hints: ['An inner loop per email counts attempts and breaks on success or final failure.', 'Check err.permanent before deciding to loop again.'],
      skills: ['backoff-retry', 'error-handling'],
      explanation:
        'This review covers the same decisions as the scheduled queue (count attempts, stop on permanent errors, report failures with evidence) but in a batch-script setting with no clock. Inline retries are fine for a nightly batch but would block a request path. The permanent flag mirrors SMTP: 4xx codes are temporary and 5xx codes are permanent.',
    }),
  ]
);

// ---------- Lesson: delivery-guarantees ----------

const delivery = lesson(
  'delivery-guarantees',
  'Idempotency, priority & concurrency',
  `
## Living with at-least-once delivery

Real queues deliver **at least once**. A worker can finish the work and crash before acknowledging it, so the job comes back. Exactly-once delivery across a network is not achievable in general. What you can build is **exactly-once effects**, by making handlers **idempotent**: running them twice has the same effect as running them once.

\`\`\`js
function makeIdempotent(handler) {
  const results = new Map();                // message id -> result
  return (msg) => {
    if (results.has(msg.id)) return results.get(msg.id); // duplicate: replay result
    const result = handler(msg);            // may throw: then nothing is recorded
    results.set(msg.id, result);
    return result;
  };
}

const charge = makeIdempotent((m) => ({ charged: m.amount }));
charge({ id: 'pay-1', amount: 50 });  // runs: { charged: 50 }
charge({ id: 'pay-1', amount: 50 });  // duplicate: same result, no second charge
\`\`\`

Line by line: the **message id** (or an idempotency key supplied by the producer) identifies the logical operation. If it was already processed, the saved result is returned without re-running the side effect. The result is recorded only **after** success, so a failed attempt stays retryable. In production the \`Map\` is a database table, ideally updated in the same transaction as the side effect.

### Priority and concurrency

- A **priority queue** serves urgent work (password resets) before bulk work (newsletters). Within one priority, keep FIFO order so nothing starves unfairly.
- A **concurrency limit** caps how many jobs run at once. Too low wastes throughput. Too high overwhelms the database or a rate-limited API. A limit of N means: start N jobs, and each time one finishes, start the next.
- A **visibility timeout** is how queues like SQS implement at-least-once: a received message is hidden, not deleted. If the worker doesn't acknowledge it in time, it becomes visible again for another worker.

### Common mistakes

- Recording the idempotency key **before** the work succeeds, so a crash loses the job forever.
- Deduplicating by payload content instead of by a stable id. Two legitimate identical payments then collapse into one.
- Implementing a concurrency limit by running batches of N and waiting for the whole batch, which leaves slots idle while the slowest job runs.
- Unbounded priority starvation: low-priority jobs never run while high-priority ones keep arriving.
`,
  [
    quiz({
      slug: 'quiz-idempotency-key',
      prompt: 'A payment worker stores processed message ids. When should it record the id?',
      options: [
        'After the charge succeeds, ideally in the same transaction as the charge record',
        'As soon as the message is received, before charging, so a crash cannot repeat it',
        'Only when the message is a duplicate',
        'Never: the queue guarantees exactly-once delivery',
      ],
      answer: 0,
      hints: ['What happens if the worker crashes right after recording?'],
      explanation:
        'Recording first and crashing before the charge would make the redelivery look like a duplicate, so the payment is silently lost. Recording after success, atomically with the effect, means a redelivery either finds the record (skip it) or doesn\'t (do the work).',
    }),
    quiz({
      slug: 'quiz-concurrency-batches',
      prompt: 'Ten jobs, a concurrency limit of 3. One job in the first group takes 10s and the rest take 1s. Why is "run 3, wait for all 3, run the next 3" worse than a proper limit?',
      options: [
        'Two slots sit idle for 9 seconds waiting on the slow job, while a pool would keep all 3 slots busy',
        'Batches use more memory',
        'Batches run jobs out of order',
        'A proper limit runs more than 3 at once',
      ],
      answer: 0,
      difficulty: 2,
      hints: ['Picture the timeline of each slot.'],
      explanation:
        'Batching waits for the slowest member of each batch, so fast slots idle. A worker pool refills each slot as soon as it frees up. Both respect the limit of 3, but the pool finishes far sooner. Never more than 3 run at once in either approach.',
    }),
    outputEx({
      slug: 'output-priority-order',
      code: code`
        const queue = [];
        let seq = 0;
        const push = (name, priority) => queue.push({ name, priority, seq: seq++ });
        const pop = () => {
          queue.sort((a, b) => b.priority - a.priority || a.seq - b.seq);
          return queue.shift().name;
        };
        push('newsletter-1', 1);
        push('reset-password', 10);
        push('newsletter-2', 1);
        push('invoice', 5);
        push('verify-email', 10);
        const order = [];
        while (queue.length) order.push(pop());
        console.log(order.join(' > '));
      `,
      difficulty: 2,
      hints: ['Higher priority first. Ties are broken by insertion order.'],
      explanation:
        'Priority 10 jobs come first in insertion order (reset-password, then verify-email), then the priority 5 invoice, then both newsletters in insertion order. The seq tie-breaker is what keeps same-priority jobs FIFO. Without it, sort order for ties would depend on the algorithm.',
    }),
    codeEx({
      slug: 'idempotent-handler',
      title: 'Make a handler idempotent',
      prompt: code`
        Export \`makeIdempotent(handler)\` returning a function \`(msg) => result\`, where \`msg\` has a string \`id\`.
        - The first time an id is seen, call \`handler(msg)\`, remember the result, and return it.
        - Later calls with the same id return the remembered result **without** calling handler.
        - If \`handler\` throws, rethrow and remember nothing, so a retry runs the handler again.
        The wrapper also exposes \`processedCount\` (a getter) with the number of ids successfully processed.
      `,
      starter: 'export function makeIdempotent(handler) {\n  // your code here\n}\n',
      solution: code`
        export function makeIdempotent(handler) {
          const results = new Map();
          const wrapped = (msg) => {
            if (results.has(msg.id)) return results.get(msg.id);
            const result = handler(msg);
            results.set(msg.id, result);
            return result;
          };
          Object.defineProperty(wrapped, 'processedCount', { get: () => results.size });
          return wrapped;
        }
      `,
      tests: [
        t('duplicates replay the result', "assert.equal(typeof mod.makeIdempotent, 'function', 'export makeIdempotent'); let calls = 0; const charge = mod.makeIdempotent((m) => { calls++; return { charged: m.amount }; }); assert.deepStrictEqual(charge({ id: 'p1', amount: 50 }), { charged: 50 }); assert.deepStrictEqual(charge({ id: 'p1', amount: 50 }), { charged: 50 }); assert.equal(calls, 1); charge({ id: 'p2', amount: 50 }); assert.equal(calls, 2); assert.equal(charge.processedCount, 2);"),
        t('failures are not remembered', "let calls = 0; const h = mod.makeIdempotent(() => { calls++; if (calls === 1) throw new Error('timeout'); return 'ok'; }); assert.throws(() => h({ id: 'x' }), { message: 'timeout' }); assert.equal(h.processedCount, 0); assert.equal(h({ id: 'x' }), 'ok'); assert.equal(h({ id: 'x' }), 'ok'); assert.equal(calls, 2);"),
        t('falsy results are still remembered', "let calls = 0; const h = mod.makeIdempotent(() => { calls++; return 0; }); h({ id: 'z' }); assert.equal(h({ id: 'z' }), 0); assert.equal(calls, 1);"),
      ],
      hints: ['Use Map.has, not a truthiness check, so results like 0 or undefined still count.', 'Only set the Map entry after handler returns normally.'],
      skills: ['idempotency', 'closures'],
      explanation:
        'The Map is the idempotency store, private to the wrapper\'s closure. Using has() instead of checking the stored value handles handlers that return 0, false or undefined. Setting the entry only after a normal return gives the "failures stay retryable" property at-least-once delivery needs.',
    }),
    codeEx({
      slug: 'apply-payment-once',
      title: 'Idempotent ledger update',
      prompt: code`
        Export \`applyPayment(ledger, msg)\`. \`ledger\` is \`{ balance, applied }\` where \`applied\` is an array of message ids. \`msg\` is \`{ id, amount }\`.
        - If \`msg.id\` is already in \`applied\`, return the **same** ledger.
        - If \`amount\` is not a positive integer, throw \`RangeError('invalid amount')\`.
        - Otherwise return a new ledger with the amount added and the id appended.
        Never mutate the input.
      `,
      starter: 'export function applyPayment(ledger, msg) {\n  // your code here\n}\n',
      solution: code`
        export function applyPayment(ledger, msg) {
          if (ledger.applied.includes(msg.id)) return ledger;
          if (!Number.isInteger(msg.amount) || msg.amount <= 0) throw new RangeError('invalid amount');
          return { balance: ledger.balance + msg.amount, applied: [...ledger.applied, msg.id] };
        }
      `,
      tests: [
        t('applies once', "assert.equal(typeof mod.applyPayment, 'function', 'export applyPayment'); const l0 = { balance: 0, applied: [] }; const msgs = [{ id: 'a', amount: 10 }, { id: 'b', amount: 5 }, { id: 'a', amount: 10 }]; const l = msgs.reduce(mod.applyPayment, l0); assert.deepStrictEqual(l, { balance: 15, applied: ['a', 'b'] }); assert.deepStrictEqual(l0, { balance: 0, applied: [] });"),
        t('duplicate returns same object', "const l = { balance: 10, applied: ['a'] }; assert.equal(mod.applyPayment(l, { id: 'a', amount: 10 }), l);"),
        t('invalid amounts', "const l = { balance: 0, applied: [] }; assert.throws(() => mod.applyPayment(l, { id: 'x', amount: -5 }), RangeError); assert.throws(() => mod.applyPayment(l, { id: 'x', amount: 2.5 }), { message: 'invalid amount' });"),
      ],
      hints: ['Check for a duplicate first, then validate, then build the new ledger.', "`if (ledger.applied.includes(msg.id)) return ledger;` then reject amounts that fail `Number.isInteger(amount) && amount > 0`, and return `{ balance: ledger.balance + msg.amount, applied: [...ledger.applied, msg.id] }`."],
      skills: ['idempotency', 'immutability'],
      explanation:
        'Storing the applied ids next to the balance makes the deduplication atomic with the effect. In SQL this would be a unique constraint on the message id inside the same transaction as the balance update. Reducing over a stream with redeliveries gives the correct balance however many duplicates arrive.',
    }),
    codeEx({
      slug: 'dedupe-window',
      title: 'Deduplicate within a time window',
      prompt: code`
        Remembering every id forever costs unbounded memory, so many systems deduplicate within a window. Export \`createDeduper({ ttlMs, now })\` returning \`{ isDuplicate(id), size() }\`.
        \`isDuplicate(id)\` returns \`true\` if the id was first seen less than or equal to \`ttlMs\` ago. Otherwise it records the id with the current time and returns \`false\`. Expired entries must be removed (at least whenever \`isDuplicate\` runs), so \`size()\` only counts live entries.
      `,
      starter: 'export function createDeduper({ ttlMs, now }) {\n  // your code here\n}\n',
      solution: code`
        export function createDeduper({ ttlMs, now }) {
          const seen = new Map();
          const sweep = (t) => {
            for (const [id, at] of seen) if (t - at > ttlMs) seen.delete(id);
          };
          return {
            isDuplicate(id) {
              const t = now();
              sweep(t);
              if (seen.has(id)) return true;
              seen.set(id, t);
              return false;
            },
            size() {
              sweep(now());
              return seen.size;
            },
          };
        }
      `,
      tests: [
        t('duplicates inside the window', "assert.equal(typeof mod.createDeduper, 'function', 'export createDeduper'); let clock = 0; const d = mod.createDeduper({ ttlMs: 100, now: () => clock }); assert.equal(d.isDuplicate('a'), false); clock = 50; assert.equal(d.isDuplicate('a'), true); clock = 100; assert.equal(d.isDuplicate('a'), true, 'exactly ttl is still inside the window');"),
        t('expired ids are forgotten', "let clock = 0; const d = mod.createDeduper({ ttlMs: 100, now: () => clock }); d.isDuplicate('a'); d.isDuplicate('b'); clock = 101; assert.equal(d.size(), 0); assert.equal(d.isDuplicate('a'), false); assert.equal(d.size(), 1);"),
        t('first-seen time is not refreshed by duplicates', "let clock = 0; const d = mod.createDeduper({ ttlMs: 100, now: () => clock }); d.isDuplicate('a'); clock = 90; d.isDuplicate('a'); clock = 150; assert.equal(d.isDuplicate('a'), false);"),
      ],
      hints: ['A Map of id to first-seen time.', 'Sweep entries older than ttlMs before checking.'],
      skills: ['idempotency', 'closures'],
      explanation:
        'A dedup window trades a little safety (a duplicate arriving after the window is processed again) for bounded memory. SQS FIFO queues use a 5-minute window, for example. Not refreshing the timestamp on duplicates keeps the window anchored to the original delivery, so a steady trickle of redeliveries cannot keep an id alive forever.',
    }),
    codeEx({
      slug: 'priority-queue',
      title: 'A stable priority queue',
      prompt: code`
        Export \`createPriorityQueue()\` with \`push(item, priority)\`, \`pop()\` (returns the item with the **highest** priority, FIFO among equal priorities, or \`undefined\` when empty), and a \`size\` getter.
      `,
      starter: 'export function createPriorityQueue() {\n  // your code here\n}\n',
      solution: code`
        export function createPriorityQueue() {
          const items = [];
          let seq = 0;
          return {
            push(item, priority) {
              const entry = { item, priority, seq: seq++ };
              let i = items.length;
              while (i > 0 && (items[i - 1].priority < priority)) i--;
              items.splice(i, 0, entry);
            },
            pop() {
              return items.length ? items.shift().item : undefined;
            },
            get size() {
              return items.length;
            },
          };
        }
      `,
      tests: [
        t('highest first, FIFO ties', "assert.equal(typeof mod.createPriorityQueue, 'function', 'export createPriorityQueue'); const q = mod.createPriorityQueue(); q.push('news-1', 1); q.push('reset', 10); q.push('news-2', 1); q.push('invoice', 5); q.push('verify', 10); assert.equal(q.size, 5); const out = []; while (q.size) out.push(q.pop()); assert.deepStrictEqual(out, ['reset', 'verify', 'invoice', 'news-1', 'news-2']); assert.equal(q.pop(), undefined);"),
        t('interleaved push and pop', "const q = mod.createPriorityQueue(); q.push('a', 1); q.push('b', 2); assert.equal(q.pop(), 'b'); q.push('c', 1); q.push('d', 3); assert.equal(q.pop(), 'd'); assert.equal(q.pop(), 'a'); assert.equal(q.pop(), 'c');"),
        t('many equal priorities keep order', "const q = mod.createPriorityQueue(); for (let i = 0; i < 20; i++) q.push(i, 0); const out = []; while (q.size) out.push(q.pop()); assert.deepStrictEqual(out, [...Array(20).keys()]);"),
      ],
      hints: ['Keep the array sorted on insert: walk back past lower priorities only.', 'Stopping at equal priorities keeps FIFO order for ties.'],
      skills: ['job-queues'],
      explanation:
        'Sorted insertion makes pop O(1) and push O(n), which is fine for modest queues. A binary heap gives O(log n) for both, but heaps are not stable, so they need a sequence-number tie-breaker to stay FIFO within a priority. Stability matters: without it, two same-priority jobs could run in either order and a burst of new arrivals could starve an older job.',
    }),
    codeEx({
      slug: 'run-with-concurrency',
      title: 'Run tasks with a concurrency limit',
      prompt: code`
        Export \`async runWithConcurrency(tasks, limit)\`. \`tasks\` is an array of functions returning promises. Start at most \`limit\` tasks at once, and start the next task as soon as **any** running task settles (no batching).
        Resolve with the results array in the **input order**. If any task rejects, reject with that error. (You may let already-started tasks finish.)
      `,
      starter: 'export async function runWithConcurrency(tasks, limit) {\n  // your code here\n}\n',
      solution: code`
        export async function runWithConcurrency(tasks, limit) {
          const results = new Array(tasks.length);
          let next = 0;
          const worker = async () => {
            while (next < tasks.length) {
              const i = next++;
              results[i] = await tasks[i]();
            }
          };
          await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
          return results;
        }
      `,
      tests: [
        t('results in input order, limit respected', "assert.equal(typeof mod.runWithConcurrency, 'function', 'export runWithConcurrency'); " + TRACKER + " const st = tracker(); const tasks = [st.task('a', 5, 'A'), st.task('b', 1, 'B'), st.task('c', 1, 'C'), st.task('d', 1, 'D')]; const out = await mod.runWithConcurrency(tasks, 2); assert.deepStrictEqual(out, ['A', 'B', 'C', 'D']); assert.equal(st.max, 2);"),
        t('refills slots instead of batching', TRACKER + " const st = tracker(); await mod.runWithConcurrency([st.task('slow', 30, 1), st.task('f1', 1, 2), st.task('f2', 1, 3), st.task('f3', 1, 4)], 2); assert.deepStrictEqual(st.order, ['f1', 'f2', 'f3', 'slow'], 'fast tasks should keep flowing through the free slot while slow runs');"),
        t('rejects on failure', "await assert.rejects(mod.runWithConcurrency([async () => 1, async () => { throw new Error('nope'); }], 2), { message: 'nope' });"),
        t('empty and large limit', TRACKER + " assert.deepStrictEqual(await mod.runWithConcurrency([], 3), []); const st = tracker(); await mod.runWithConcurrency([st.task('x', 1, 0), st.task('y', 1, 0)], 10); assert.equal(st.max, 2);"),
      ],
      hints: ['Start limit worker loops that each pull the next index from a shared counter.', 'Store each result at its index so the order matches the input.'],
      skills: ['async-control-flow', 'job-queues'],
      explanation:
        "The shared next counter is safe because JavaScript runs one piece of code at a time: next++ happens synchronously between awaits, so two workers can never claim the same index. Each worker immediately pulls another task when its current one finishes, which is exactly the slot-refilling behaviour the second test checks. p-limit and every worker pool are built on this idea.",
    }),
    codeEx({
      slug: 'visibility-queue',
      title: 'Visibility timeouts',
      prompt: code`
        Export \`createVisibilityQueue({ timeoutMs, now })\` simulating SQS-style at-least-once delivery:
        - \`send(id, body)\` adds a visible message.
        - \`receive()\` returns the first visible message in send order as \`{ id, body, receiveCount }\` and hides it until \`now() + timeoutMs\`. It returns \`null\` if nothing is visible. Each receive increments that message's \`receiveCount\`.
        - \`ack(id)\` deletes the message and returns true, or false if it is unknown.
        A hidden message whose timeout has passed (\`now() >= hiddenUntil\`) is visible again.
      `,
      starter: 'export function createVisibilityQueue({ timeoutMs, now }) {\n  // your code here\n}\n',
      solution: code`
        export function createVisibilityQueue({ timeoutMs, now }) {
          const messages = [];
          return {
            send(id, body) {
              messages.push({ id, body, receiveCount: 0, hiddenUntil: -Infinity });
            },
            receive() {
              const t = now();
              const msg = messages.find((m) => t >= m.hiddenUntil);
              if (!msg) return null;
              msg.receiveCount++;
              msg.hiddenUntil = t + timeoutMs;
              return { id: msg.id, body: msg.body, receiveCount: msg.receiveCount };
            },
            ack(id) {
              const i = messages.findIndex((m) => m.id === id);
              if (i === -1) return false;
              messages.splice(i, 1);
              return true;
            },
          };
        }
      `,
      tests: [
        t('receive hides, ack deletes', "assert.equal(typeof mod.createVisibilityQueue, 'function', 'export createVisibilityQueue'); let clock = 0; const q = mod.createVisibilityQueue({ timeoutMs: 30, now: () => clock }); q.send('m1', 'a'); q.send('m2', 'b'); assert.deepStrictEqual(q.receive(), { id: 'm1', body: 'a', receiveCount: 1 }); assert.deepStrictEqual(q.receive(), { id: 'm2', body: 'b', receiveCount: 1 }); assert.equal(q.receive(), null); assert.equal(q.ack('m1'), true); assert.equal(q.ack('m1'), false);"),
        t('unacked messages reappear', "let clock = 0; const q = mod.createVisibilityQueue({ timeoutMs: 30, now: () => clock }); q.send('m1', 'a'); q.receive(); clock = 29; assert.equal(q.receive(), null); clock = 30; assert.deepStrictEqual(q.receive(), { id: 'm1', body: 'a', receiveCount: 2 }); q.ack('m1'); clock = 100; assert.equal(q.receive(), null);"),
        t("empty queue, unknown ack, send order, and the exact timeout", "let t = 0; const q = mod.createVisibilityQueue({ timeoutMs: 10, now: () => t }); assert.equal(q.receive(), null); assert.equal(q.ack('nope'), false); q.send('a', 1); q.send('b', 2); assert.deepStrictEqual(q.receive(), { id: 'a', body: 1, receiveCount: 1 }); assert.deepStrictEqual(q.receive(), { id: 'b', body: 2, receiveCount: 1 }); assert.equal(q.receive(), null); assert.equal(q.ack('a'), true); t = 10; assert.deepStrictEqual(q.receive(), { id: 'b', body: 2, receiveCount: 2 });"),
      ],
      hints: ['Store hiddenUntil per message, starting at -Infinity.', 'receive finds the first message with now() >= hiddenUntil.'],
      skills: ['job-queues', 'idempotency'],
      explanation:
        'Hiding instead of deleting is what makes delivery at-least-once: if the worker crashes, the message comes back when its timeout passes. The receiveCount is how real queues decide when to dead-letter a poison message (maxReceiveCount), and it is a hint to the handler that this could be a redelivery.',
    }),
    codeEx({
      slug: 'worker-pool-challenge',
      title: 'Challenge: a deduplicating priority worker pool',
      difficulty: 3,
      prompt: code`
        Export \`createWorkerPool({ concurrency, handler })\`. \`handler(msg)\` is async. Return:
        - \`add(msg)\` where \`msg\` is \`{ id, priority, body }\`. Return \`false\` and count a duplicate if a message with that id was ever added before (queued, running, finished or failed). Otherwise queue it and return \`true\`.
        - \`async drain()\`: run queued messages with at most \`concurrency\` handlers in flight. Each time a slot frees up, start the **highest-priority** queued message (FIFO among equal priorities). Messages added while draining are picked up too. Resolve when the queue is empty and nothing is running, with:
          \`{ done, failed, duplicates, maxInFlight }\`, where \`done\` is the ids in completion order, \`failed\` is \`[{ id, error }]\` for rejected handlers, \`duplicates\` is the count of rejected adds, and \`maxInFlight\` is the highest number of handlers running at once.
        A failing handler must not stop the pool.
      `,
      starter: 'export function createWorkerPool({ concurrency, handler }) {\n  // your code here\n}\n',
      solution: code`
        export function createWorkerPool({ concurrency, handler }) {
          const seen = new Set();
          const queue = [];
          let seq = 0;
          let duplicates = 0;
          let inFlight = 0;
          let maxInFlight = 0;
          const done = [];
          const failed = [];
          const takeNext = () => {
            let best = 0;
            for (let i = 1; i < queue.length; i++) {
              const a = queue[i], b = queue[best];
              if (a.priority > b.priority || (a.priority === b.priority && a.seq < b.seq)) best = i;
            }
            return queue.splice(best, 1)[0].msg;
          };
          const worker = async () => {
            while (queue.length) {
              const msg = takeNext();
              inFlight++;
              maxInFlight = Math.max(maxInFlight, inFlight);
              try {
                await handler(msg);
                done.push(msg.id);
              } catch (err) {
                failed.push({ id: msg.id, error: err instanceof Error ? err.message : String(err) });
              } finally {
                inFlight--;
              }
            }
          };
          return {
            add(msg) {
              if (seen.has(msg.id)) {
                duplicates++;
                return false;
              }
              seen.add(msg.id);
              queue.push({ msg, priority: msg.priority, seq: seq++ });
              return true;
            },
            async drain() {
              while (queue.length) {
                await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
              }
              return { done: [...done], failed: [...failed], duplicates, maxInFlight };
            },
          };
        }
      `,
      tests: [
        t('priority order with one worker', "assert.equal(typeof mod.createWorkerPool, 'function', 'export createWorkerPool'); const started = []; const pool = mod.createWorkerPool({ concurrency: 1, handler: async (m) => { started.push(m.id); await Promise.resolve(); } }); pool.add({ id: 'n1', priority: 1 }); pool.add({ id: 'r', priority: 9 }); pool.add({ id: 'n2', priority: 1 }); pool.add({ id: 'i', priority: 5 }); const r = await pool.drain(); assert.deepStrictEqual(started, ['r', 'i', 'n1', 'n2']); assert.deepStrictEqual(r, { done: ['r', 'i', 'n1', 'n2'], failed: [], duplicates: 0, maxInFlight: 1 });"),
        t('concurrency limit and slot refilling', "const ticks = { slow: 30, a: 1, b: 1, c: 1 }; let active = 0, peak = 0; const pool = mod.createWorkerPool({ concurrency: 2, handler: async (m) => { active++; peak = Math.max(peak, active); for (let i = 0; i < ticks[m.id]; i++) await Promise.resolve(); active--; } }); for (const id of ['slow', 'a', 'b', 'c']) pool.add({ id, priority: 0 }); const r = await pool.drain(); assert.equal(peak, 2); assert.equal(r.maxInFlight, 2); assert.deepStrictEqual(r.done, ['a', 'b', 'c', 'slow']);"),
        t('duplicates rejected even after completion', "let calls = 0; const pool = mod.createWorkerPool({ concurrency: 2, handler: async () => { calls++; } }); assert.equal(pool.add({ id: 'x', priority: 0 }), true); assert.equal(pool.add({ id: 'x', priority: 5 }), false); await pool.drain(); assert.equal(pool.add({ id: 'x', priority: 0 }), false); const r = await pool.drain(); assert.equal(calls, 1); assert.equal(r.duplicates, 2);"),
        t('failures are isolated', "const pool = mod.createWorkerPool({ concurrency: 2, handler: async (m) => { await Promise.resolve(); if (m.body === 'bad') throw new Error('rejected by API'); } }); pool.add({ id: 1, priority: 0, body: 'bad' }); pool.add({ id: 2, priority: 0, body: 'ok' }); pool.add({ id: 3, priority: 0, body: 'ok' }); const r = await pool.drain(); assert.deepStrictEqual(r.failed, [{ id: 1, error: 'rejected by API' }]); assert.deepStrictEqual([...r.done].sort(), [2, 3]);"),
        t('messages added during drain are processed', "const pool = mod.createWorkerPool({ concurrency: 1, handler: async (m) => { await Promise.resolve(); if (m.id === 'parent') { pool.add({ id: 'child', priority: 0 }); pool.add({ id: 'parent', priority: 0 }); } } }); pool.add({ id: 'parent', priority: 0 }); const r = await pool.drain(); assert.deepStrictEqual(r.done, ['parent', 'child']); assert.equal(r.duplicates, 1);"),
      ],
      hints: [
        'Keep a Set of every id ever added. That is your idempotency guard.',
        'Workers loop while the queue is non-empty, each time removing the best entry (highest priority, then lowest seq).',
        'drain starts min(concurrency, queue.length) workers with Promise.all, then loops in case new messages arrived as the last workers were finishing.',
      ],
      skills: ['idempotency', 'async-control-flow'],
      explanation:
        "This pool combines the lesson's three ideas. The Set of ids makes delivery effectively once, even for redeliveries that arrive while the original is still running. The priority pick keeps urgent work first without starving equal-priority work. The pull-based workers keep every slot busy. JavaScript's single thread makes the shared queue and counters safe without locks: every mutation happens synchronously between awaits.",
    }),
    codeEx({
      slug: 'consume-redeliveries',
      title: 'Consume a stream with redeliveries',
      reviewOf: `${C}/delivery-guarantees/worker-pool-challenge`,
      prompt: code`
        A webhook endpoint receives events from a provider that retries on any non-2xx response, so the same event can arrive several times. Export \`async consume(deliveries, handler, processed)\`. \`deliveries\` is an array of \`{ eventId, data }\`, \`processed\` is a \`Set\` of already-handled event ids (your persistent store, which you may add to), and \`handler(data)\` is async.
        Process deliveries **sequentially**, in order. For each one:
        - already in \`processed\`: skip it and reply 200 (the provider must stop retrying)
        - handler succeeds: add the id to \`processed\` and reply 200
        - handler rejects: reply 500 so the provider retries later, and do **not** mark it processed
        Return \`{ replies, handled, skipped }\`, where \`replies\` is an array of \`{ eventId, status }\`.
      `,
      starter: 'export async function consume(deliveries, handler, processed) {\n  // your code here\n}\n',
      solution: code`
        export async function consume(deliveries, handler, processed) {
          const replies = [];
          let handled = 0;
          let skipped = 0;
          for (const { eventId, data } of deliveries) {
            if (processed.has(eventId)) {
              skipped++;
              replies.push({ eventId, status: 200 });
              continue;
            }
            try {
              await handler(data);
              processed.add(eventId);
              handled++;
              replies.push({ eventId, status: 200 });
            } catch {
              replies.push({ eventId, status: 500 });
            }
          }
          return { replies, handled, skipped };
        }
      `,
      tests: [
        t('duplicates are acknowledged but not re-run', "assert.equal(typeof mod.consume, 'function', 'export consume'); const seen = []; const store = new Set(['evt_0']); const r = await mod.consume([{ eventId: 'evt_0', data: 0 }, { eventId: 'evt_1', data: 1 }, { eventId: 'evt_1', data: 1 }], async (d) => { seen.push(d); }, store); assert.deepStrictEqual(seen, [1]); assert.deepStrictEqual(r, { replies: [{ eventId: 'evt_0', status: 200 }, { eventId: 'evt_1', status: 200 }, { eventId: 'evt_1', status: 200 }], handled: 1, skipped: 2 }); assert.ok(store.has('evt_1'));"),
        t('failures reply 500 and stay retryable', "let first = true; const store = new Set(); const handler = async () => { if (first) { first = false; throw new Error('db locked'); } }; const r = await mod.consume([{ eventId: 'e', data: null }, { eventId: 'e', data: null }], handler, store); assert.deepStrictEqual(r.replies, [{ eventId: 'e', status: 500 }, { eventId: 'e', status: 200 }]); assert.equal(r.handled, 1); assert.equal(r.skipped, 0);"),
        t('sequential processing', "let active = 0, peak = 0; await mod.consume([1, 2, 3].map((n) => ({ eventId: 'e' + n, data: n })), async () => { active++; peak = Math.max(peak, active); await Promise.resolve(); active--; }, new Set()); assert.equal(peak, 1);"),
      ],
      hints: ['Check the Set before calling the handler.', 'Only add to the Set after await handler(...) succeeds.'],
      skills: ['idempotency', 'http-semantics'],
      explanation:
        "This review applies the pool's idempotency guard to an HTTP webhook consumer, where the delivery guarantee is expressed through status codes. Replying 200 to a duplicate matters as much as skipping it, because a non-2xx reply would make the provider keep retrying forever. Leaving failed events unmarked turns the provider's retry schedule into your retry mechanism.",
    }),
  ]
);

export default module_('job-queues', 'Job Queues', [retries, delivery]);
