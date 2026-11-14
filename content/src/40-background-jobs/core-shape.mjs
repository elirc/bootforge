import { quiz, codeEx, writtenEx, reviewEx, branchEx, traceStateEx, retrieve, code } from '../_lib.mjs';
import { t, has, S, SA, CLOCK, DEFER } from './_jobs.mjs';

// Wave 15 core shape for Background Work & Live Updates (c11, round 2): one explain-back per core lesson (each
// states a key idea and puts its "why" in the rubric), the retrievals that open lessons whose mechanism an earlier
// course owns, one core new-format item per module, the atomic claim and the circuit breaker as core code, and
// stronger tests for the mutation survivors. The live-updates lessons carry their explain-backs inline.

const SQLITE = "const { DatabaseSync } = await import('node:sqlite');";
const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills = ['background-jobs'] }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

export const EXPLAIN_BACKS = {
  'foundations/request-vs-job': explain({
    slug: 'explain-when-to-background',
    title: 'Explain: what goes into a job',
    prompt: 'In 2–3 sentences, explain which work in a request handler belongs in a background job, what the handler does and returns, and why the job payload carries ids instead of whole records.',
    solution:
      'Work the response does not need, especially slow or failure-prone calls such as email, exports and webhooks, goes into a job enqueued after the row is saved; the handler answers at once (202 with a job id for long work). The payload holds ids so the worker loads current data, because the record may change before the job runs.',
    rubric: [
      { id: 'what', label: 'Moves work the response does not need (slow or failure-prone calls) into a job.' },
      { id: 'order', label: 'Enqueues after the data is saved and responds immediately (202 and a job id for long work).' },
      { id: 'why-ids', label: 'Says payloads carry ids because the record may change (or hold secrets) before the job runs.' },
    ],
    hints: ['What does the user need to see in the response, and what can arrive a few seconds later?'],
    explanation: 'The split is always "what the response depends on" versus "what can happen eventually". Ids keep the worker honest: it acts on the truth at run time, not on a snapshot.',
  }),
  'foundations/job-lifecycle': explain({
    slug: 'explain-job-states',
    title: 'Explain: jobs as a state machine',
    prompt: 'In 2–3 sentences, explain why a job is modelled as explicit states with a table of legal moves, and why attempts are counted when a job starts rather than when it fails.',
    solution:
      'Explicit states (queued, active, scheduled, completed, dead) with one table of legal moves stop a confused worker from restarting a finished job and make "where is my export?" answerable. Attempts go up on start because a worker that crashes never reports a failure, so counting failures would retry a job that kills its worker forever.',
    rubric: [
      { id: 'states', label: 'Names explicit states and one transition table that rejects illegal moves.' },
      { id: 'why-table', label: 'Says this prevents illegal moves (restarting finished jobs) and makes status answerable.' },
      { id: 'why-start', label: 'Says attempts count on start because a crashing worker never reports its failure.' },
    ],
    hints: ['What happens to the attempt counter if the worker process is killed mid-job?'],
    explanation: 'The state machine is the job system\'s source of truth. Every later feature (retries, dead letters, redrive, dashboards) reads or moves these states.',
  }),
  'queues-workers/in-memory-queue': explain({
    slug: 'explain-leases',
    title: 'Explain: leases and reservation tokens',
    prompt: 'In 2–3 sentences, explain what a lease (visibility timeout) does when a worker reserves a job, and why each reservation needs its own token.',
    solution:
      'Reserving hides the job until its lease expires instead of deleting it, so a crashed worker\'s job becomes visible again and runs elsewhere; any job can therefore run twice. A per-reservation token lets ack succeed only for the current holder, so a slow worker whose lease expired cannot delete the redelivered copy.',
    rubric: [
      { id: 'lease', label: 'Says reserving hides the job until the lease expires, then it is redelivered.' },
      { id: 'twice', label: 'Concludes that a job can run twice (handlers must be idempotent).' },
      { id: 'why-token', label: 'Says the token stops a late ack from an expired holder deleting the redelivered job.' },
    ],
    hints: ['What happens if a worker crashes while holding a job?'],
    explanation: 'Leases trade "never lose a job" for "sometimes run it twice". Tokens keep that trade from turning into "sometimes delete the wrong delivery".',
  }),
  'queues-workers/worker-loop': explain({
    slug: 'explain-atomic-claim',
    title: 'Explain: atomic claims and draining workers',
    prompt: 'In 2–3 sentences, explain how a worker claims a job from a database table safely when several workers poll at once, and what it does when the process is told to stop.',
    solution:
      'It claims in one atomic statement, UPDATE … WHERE id = (SELECT … LIMIT 1) RETURNING (plus SKIP LOCKED in Postgres), so two workers can never both take the row they read. On SIGTERM it stops claiming and lets in-flight jobs finish before exiting, because killed jobs stay leased until timeout and then run again.',
    rubric: [
      { id: 'atomic', label: 'Claims with one atomic UPDATE … RETURNING (or SKIP LOCKED), not SELECT then UPDATE.' },
      { id: 'why-race', label: 'Says a separate SELECT and UPDATE lets two workers take the same job.' },
      { id: 'drain', label: 'On shutdown stops claiming and drains in-flight jobs, because killed jobs are redelivered later.' },
    ],
    hints: ['What can happen between a SELECT and the UPDATE that follows it?'],
    explanation: 'The claim and the drain protect the two moments jobs are most often duplicated: when many workers start work, and when one of them is stopped.',
  }),
  'queues-workers/concurrency-limits': explain({
    slug: 'explain-concurrency-limits',
    title: 'Explain: global and per-tenant limits',
    prompt: 'In 2–3 sentences, explain why a worker bounds its concurrency globally and per tenant, and where a semaphore permit must be released.',
    solution:
      'A global limit keeps jobs within shared resources such as the database pool or a provider\'s rate limit, and a per-tenant limit stops one large customer from starving everyone else. The permit is released in finally, because a handler that throws would otherwise leak it until the pool stops starting jobs.',
    rubric: [
      { id: 'global', label: 'Bounds total concurrency to shared resources (pool size, provider limits).' },
      { id: 'fair', label: 'Adds a per-tenant (per-key) limit so one customer cannot starve the rest.' },
      { id: 'why-finally', label: 'Releases the permit in finally, because a throwing handler would leak it.' },
    ],
    hints: ['What happens to the other tenants when one of them enqueues 10,000 exports?'],
    explanation: 'Limits are capacity planning in code. The finally is the detail that keeps the plan from silently shrinking to zero.',
  }),
  'retries-failures/backoff': explain({
    slug: 'explain-retry-storm',
    title: 'Explain: retry policy for jobs',
    prompt: 'In 2–3 sentences, explain where a job\'s next retry is recorded, and why per-job backoff alone cannot protect a provider during an outage.',
    solution:
      'The worker records the failure on the job and reschedules it (status scheduled, runAt = now + backoff) instead of sleeping, so no worker slot is held and a deploy loses nothing. In an outage every job fails and retries, so a retry budget or circuit breaker must cut the total volume; backoff only spreads it out.',
    rubric: [
      { id: 'on-job', label: 'Reschedules the job (scheduled, runAt) instead of sleeping in the worker.' },
      { id: 'storm', label: 'Says in an outage every job retries, so the total volume stays high.' },
      { id: 'why-breaker', label: 'Uses a retry budget or circuit breaker because backoff spreads retries but does not reduce them.' },
    ],
    hints: ['What does a worker slot do while it sleeps?'],
    explanation: 'Per-job policy decides when one job tries again; fleet-wide limits decide whether the fleet should be trying at all.',
  }),
  'retries-failures/dead-letters': explain({
    slug: 'explain-dead-letters',
    title: 'Explain: dead letters and redrive',
    prompt: 'In 2–3 sentences, explain when a job goes to the dead-letter queue, what the entry must keep, and how to redrive safely.',
    solution:
      'A job is dead-lettered when its error is permanent or it has used all its attempts, keeping its payload, error and attempts so someone can see why. After fixing the cause, redrive in batches grouped by error signature with attempts reset, because a blind mass redrive just fails again or overloads the recovering dependency.',
    rubric: [
      { id: 'when', label: 'Dead-letters permanent errors and exhausted jobs.' },
      { id: 'keep', label: 'Keeps payload, error and attempts for inspection.' },
      { id: 'why-batches', label: 'Redrives fixed signatures in batches with attempts reset, because a blind redrive fails again or overloads.' },
    ],
    hints: ['What would happen if you redrove 3,000 jobs at once while the cause is unfixed?'],
    explanation: 'The DLQ is a to-do list for humans. It only works if entries explain themselves and the redrive is as deliberate as the fix.',
  }),
  'retries-failures/idempotent-handlers': explain({
    slug: 'explain-idempotent-handler',
    title: 'Explain: idempotent handlers',
    prompt: 'In 2–3 sentences, explain why job handlers must be idempotent, and give two ways to make one so.',
    solution:
      'Queues deliver at least once: a lease can expire or an ack can be lost after the work ran, so any handler may run twice. Make it safe with a processed-marker or idempotency key committed in the same transaction as the effect, or by making the effect conditional on current state, such as UPDATE … WHERE status = \'pending\'.',
    rubric: [
      { id: 'why-twice', label: 'Says delivery is at least once (expired leases, lost acks), so handlers run twice.' },
      { id: 'marker', label: 'Uses a marker or idempotency key committed with the effect.' },
      { id: 'conditional', label: 'Or makes the effect conditional on current state.' },
    ],
    hints: ['What if the worker crashes right after charging the card but before acking?'],
    explanation: 'Exactly-once delivery is not on offer; exactly-once effects are, if the handler checks before it acts and records in the same transaction.',
  }),
  'scheduling/cron-parsing': explain({
    slug: 'explain-cron',
    title: 'Explain: reading a cron expression',
    prompt: 'In 2–3 sentences, explain how to read the five fields of a cron expression, and the day-of-month / day-of-week rule that surprises people.',
    solution:
      'The fields are minute, hour, day of month, month and day of week, each a value, range, list or */step. When both day fields are restricted, cron fires when either matches, so 0 9 13 * 5 runs every 13th and every Friday, not only on Friday the 13th. Validate expressions when they are saved, because a wrong schedule fails silently.',
    rubric: [
      { id: 'fields', label: 'Names the five fields in order and the value, range, list and step syntax.' },
      { id: 'or-rule', label: 'Says two restricted day fields are combined with OR.' },
      { id: 'why-validate', label: 'Validates on save because a wrong schedule fails silently.' },
    ],
    hints: ['When does 0 9 13 * 5 run?'],
    explanation: 'Cron is compact and unforgiving. The OR rule is the classic surprise, and validation at save time is the cheap defence.',
  }),
  'scheduling/next-run': explain({
    slug: 'explain-reliable-scheduler',
    title: 'Explain: a reliable scheduler',
    prompt: 'In 2–3 sentences, explain what makes a scheduler reliable across restarts and replicas.',
    solution:
      'It stores each schedule\'s next run time instead of relying on in-memory timers, applies an explicit missed-run policy (skip, latest or bounded catch-up) after downtime, and computes times in an explicit zone. Each run is claimed by (schedule, run time) in the database, so two replicas still enqueue one job.',
    rubric: [
      { id: 'persist', label: 'Persists the next run time (in-memory timers vanish on deploy).' },
      { id: 'missed', label: 'Has an explicit missed-run policy and an explicit time zone.' },
      { id: 'why-claim', label: 'Claims each (schedule, run time) so duplicate replicas enqueue one job.' },
    ],
    hints: ['What happens to a setInterval when you deploy?'],
    explanation: 'A scheduler is a tiny database application: its state (next runs, claims) must outlive the process, or deploys and replicas decide what runs.',
  }),
  'outbox-observability/transactional-outbox': explain({
    slug: 'explain-outbox',
    title: 'Explain: the transactional outbox',
    prompt: 'In 2–3 sentences, explain the dual-write problem the transactional outbox solves, and why consumers must still deduplicate.',
    solution:
      'Committing a row and then publishing can lose the event (crash after commit) or invent one (publish, then rollback). The outbox row commits in the same transaction and a relay publishes it later; the relay can crash between publishing and marking, so delivery is at least once and consumers dedupe by event id.',
    rubric: [
      { id: 'dual-write', label: 'Says separate commit and publish can lose or invent events.' },
      { id: 'same-tx', label: 'Writes the outbox row in the same transaction; a relay publishes afterwards.' },
      { id: 'why-dedupe', label: 'Says the relay can publish twice (crash before marking), so consumers dedupe.' },
    ],
    hints: ['What if the process dies between COMMIT and publish?'],
    explanation: 'The outbox moves the event into the database\'s atomicity. What it cannot remove is the relay\'s own at-least-once step, which is why idempotent consumers come with it.',
  }),
  'outbox-observability/job-observability': explain({
    slug: 'explain-queue-age',
    title: 'Explain: queue age, wait time and run time',
    prompt: 'In 2–3 sentences, explain which queue metric tells you users are waiting, and why wait time and run time are reported separately.',
    solution:
      'The age of the oldest waiting job: depth can be high and harmless, but age says how long someone has waited. Wait time (enqueue to start) shows backlog and missing capacity, run time (start to finish) shows slow handlers or dependencies, and mixing them makes a backlog look like slow code.',
    rubric: [
      { id: 'age', label: 'Names the age of the oldest job (lag) as the user-facing signal, not depth.' },
      { id: 'split', label: 'Separates wait time (backlog) from run time (slow handler or dependency).' },
      { id: 'why-split', label: 'Says mixing them hides the cause (a backlog looks like slow code).' },
    ],
    hints: ['A queue holds 5,000 jobs that each take 1 ms. Is anyone waiting?'],
    explanation: 'Good job metrics answer two questions fast: are users waiting, and is it capacity or code? Age and the wait/run split answer both.',
  }),
};

// ---------- New items ----------

const quizTransitionTable = quiz({
  slug: 'quiz-transition-table',
  prompt: 'Three handlers update a job\'s `status` column, each with its own `if` checks, and a bug lets a `completed` job be started again. What fix did the state-modelling lesson in course 7 teach?',
  options: [
    'One table of allowed next states, with every change going through one function',
    'A database trigger that logs every status change so the bad handler can be found',
    'One boolean flag per state (isActive, isDone) so each handler flips only its own',
    'A comment above each handler listing the states it is allowed to move a job from',
  ],
  answer: 0,
  hints: ['Where should the rule "completed is terminal" live so no handler can forget it?'],
  explanation: 'A transition table (Record<Status, readonly Status[]>) and one function that checks it put the rule in one place. Logs find the bug after the damage, flags allow impossible combinations, and comments enforce nothing.',
  skills: ['background-jobs', 'state-machines'],
});

const quizHttpIdempotent = quiz({
  slug: 'quiz-retry-needs-key',
  prompt: 'Course 9 sorted HTTP methods by what happens when a request is repeated. Which request needs an idempotency key before a client may retry it?',
  options: [
    'POST /payments, because repeating it can charge the card a second time',
    'PUT /users/7, because a repeated replace leaves a different final state',
    'DELETE /tasks/3, because the second call returns a 404 instead of a 204',
    'GET /orders, because repeated reads can overload the database server',
  ],
  answer: 0,
  hints: ['Which method is neither safe nor idempotent?'],
  explanation: 'POST is neither safe nor idempotent, so a retry repeats its effect; PUT and DELETE leave the same state however often they run. A job handler is in the POST position: the queue may run it twice, so it needs the same protection, a key or a check on current state.',
  skills: ['background-jobs', 'idempotency'],
});

const quizSigtermWorker = quiz({
  slug: 'quiz-sigterm-worker',
  prompt: 'A deploy sends SIGTERM to a worker that is running three jobs. Course 8 taught graceful shutdown for HTTP servers. What should the worker do first?',
  options: [
    'Stop reserving new jobs, then let the three running jobs finish before it exits',
    'Exit at once, since the queue hands the three jobs to another worker immediately',
    'Nack the three jobs right away so another worker restarts them from the beginning',
    'Keep reserving until the queue is empty, then exit with code 0 to report success',
  ],
  answer: 0,
  hints: ['A server stops accepting connections and lets in-flight requests finish.'],
  explanation: 'Same shape as a server: stop taking new work, drain what is in flight up to a deadline, then exit. Exiting at once leaves the jobs leased until timeout (then they run twice); nacking throws away work that was nearly done.',
  skills: ['background-jobs'],
});

const traceJobEvents = await traceStateEx({
  slug: 'trace-job-events',
  title: 'Trace: attempts on the way to dead',
  prompt: 'Step through a job with `maxAttempts: 3` that fails every time it runs. Give the values at each checkpoint.',
  code: code`
    const events = ['start', 'fail', 'start', 'fail', 'start', 'fail'];
    let status = 'queued';
    let attempts = 0;
    const maxAttempts = 3;
    for (const e of events) {
      if (e === 'start') attempts += 1;
      status = e === 'start' ? 'active' : attempts >= maxAttempts ? 'dead' : 'scheduled';
      console.log(e, status, attempts);
    }
  `,
  probes: { 8: ['e', 'status', 'attempts'] },
  ask: [{ line: 8, visit: 2 }, { line: 8, visit: 3 }, { line: 8, visit: 6 }],
  tier: 'core',
  skills: ['background-jobs', 'state-machines'],
  explanation: 'Attempts go up on start, so the first failure leaves attempts at 1 and the job scheduled for a retry. Only the failure after the third start finds attempts >= maxAttempts and moves the job to dead.',
});

const reviewLeaseQueue = reviewEx({
  slug: 'review-lease-queue',
  title: 'Review: "simplify the lease queue"',
  prompt: 'This PR removes reservation tokens from the lease queue "because ids are unique anyway". Flag every line that can now lose or double-run a job, and tag it.',
  before: code`
    export function createLeaseQueue({ clock, visibilityMs }) {
      const jobs = [];
      let tokens = 0;
      return {
        enqueue(job) { jobs.push({ ...job, leaseUntil: 0, token: null }); },
        reserve() {
          const now = clock.now();
          const job = jobs.find((j) => j.leaseUntil <= now);
          if (!job) return null;
          job.leaseUntil = now + visibilityMs;
          job.token = ++tokens;
          return { id: job.id, token: job.token, payload: job.payload };
        },
        ack(id, token) {
          const i = jobs.findIndex((j) => j.id === id && j.token === token);
          if (i === -1) return false;
          jobs.splice(i, 1);
          return true;
        },
      };
    }
  `,
  after: code`
    export function createLeaseQueue({ clock, visibilityMs }) {
      const jobs = [];
      return {
        enqueue(job) { jobs.push({ ...job, leaseUntil: 0 }); },
        reserve() {
          const now = clock.now();
          const job = jobs.find((j) => j.leaseUntil < now);
          if (!job) return null;
          job.leaseUntil = now + visibilityMs;
          return { id: job.id, payload: job.payload };
        },
        ack(id) {
          const i = jobs.findIndex((j) => j.id === id);
          jobs.splice(i, 1);
          return true;
        },
      };
    }
  `,
  issues: [
    { match: 'j.leaseUntil < now', category: 'bug', note: 'A lease that ends exactly now is over; `<` keeps the job locked for one more tick (and a fresh job with leaseUntil 0 at time 0 is never handed out).' },
    { match: 'return { id: job.id, payload: job.payload }', category: 'bug', note: 'Without a token the holder cannot be told apart from an earlier holder whose lease expired.' },
    { match: 'jobs.findIndex((j) => j.id === id)', category: 'bug', note: 'A slow worker whose lease expired can now ack, and delete, the copy that was redelivered to someone else.' },
    { match: 'jobs.splice(i, 1);', category: 'bug', note: 'When the id is not found, `i` is -1 and `splice(-1, 1)` deletes the last job in the queue.' },
  ],
  tier: 'core',
  hints: ['Follow a job whose lease expired while its first worker was still running.', 'Check what each line does when nothing matches.'],
  explanation: 'Ids identify the job; tokens identify one delivery of it. Leases guarantee redelivery, so the queue must reject acks from deliveries that are no longer current, and never act on a failed lookup.',
  skills: ['background-jobs'],
});

const JOBS_TABLE = "CREATE TABLE jobs (id INTEGER PRIMARY KEY, name TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL, priority INTEGER NOT NULL DEFAULT 0, run_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, locked_by TEXT, lease_until INTEGER)";
const JOBS_SETUP = `${SQLITE}
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(JOBS_TABLE)});
const add = (id, status, priority, runAt) => db.prepare('INSERT INTO jobs (id, name, payload, status, priority, run_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, 'job' + id, JSON.stringify({ n: id }), status, priority, runAt);
const row = (id) => ({ ...db.prepare('SELECT status, locked_by, lease_until, attempts FROM jobs WHERE id = ?').get(id) });`;

const claimNextJob = codeEx({
  slug: 'claim-next-job',
  title: 'Claim the next job atomically (SQLite)',
  prompt:
    'Export `claimNext(db, { workerId, now, leaseMs })` for a real `node:sqlite` database with the table `jobs (id, name, payload, status, priority, run_at, attempts, locked_by, lease_until)`.\n\n' +
    'In **one** `UPDATE … RETURNING` statement, claim the `queued` job with `run_at <= now` that has the highest `priority` (ties: lowest `id`): set `status = \'active\'`, `locked_by = workerId`, `lease_until = now + leaseMs` and `attempts = attempts + 1`.\n\n' +
    'Return `{ id, name, payload, attempts }` with `payload` parsed from JSON, or `null` when no job is due. Do not run a separate `SELECT` first: two workers could both read the same row before either updates it.',
  starter: S('claimNext(db, { workerId, now, leaseMs })'),
  solution: code`
    const CLAIM =
      "UPDATE jobs SET status = 'active', locked_by = ?, lease_until = ?, attempts = attempts + 1 " +
      "WHERE id = (SELECT id FROM jobs WHERE status = 'queued' AND run_at <= ? ORDER BY priority DESC, id LIMIT 1) " +
      'RETURNING id, name, payload, attempts';

    export function claimNext(db, { workerId, now, leaseMs }) {
      const row = db.prepare(CLAIM).get(workerId, now + leaseMs, now);
      if (!row) return null;
      return { id: row.id, name: row.name, payload: JSON.parse(row.payload), attempts: row.attempts };
    }
  `,
  tests: [
    t('claims the highest-priority due job and leases it', `${JOBS_SETUP}\n${has('claimNext')}
      add(1, 'queued', 0, 100); add(2, 'queued', 5, 100); add(3, 'queued', 5, 50); add(4, 'queued', 9, 5000);
      const got = mod.claimNext(db, { workerId: 'w1', now: 1000, leaseMs: 30000 });
      assert.deepStrictEqual(got, { id: 2, name: 'job2', payload: { n: 2 }, attempts: 1 }, 'priority 5 beats 0; id 2 before id 3; job 4 is not due yet');
      assert.deepStrictEqual(row(2), { status: 'active', locked_by: 'w1', lease_until: 31000, attempts: 1 });
      assert.deepStrictEqual(row(3), { status: 'queued', locked_by: null, lease_until: null, attempts: 0 });`),
    t('two claims never take the same job; nothing due returns null', `${JOBS_SETUP}
      add(1, 'queued', 0, 0); add(2, 'queued', 0, 0); add(3, 'active', 9, 0); add(4, 'completed', 9, 0);
      const a = mod.claimNext(db, { workerId: 'A', now: 10, leaseMs: 100 });
      const b = mod.claimNext(db, { workerId: 'B', now: 10, leaseMs: 100 });
      assert.deepStrictEqual([a.id, b.id], [1, 2]);
      assert.equal(mod.claimNext(db, { workerId: 'C', now: 10, leaseMs: 100 }), null, 'active and completed jobs are not claimable');`),
    t('a job due exactly now is claimable; one due later is not', `${JOBS_SETUP}
      add(1, 'queued', 0, 500); add(2, 'queued', 0, 501);
      assert.equal(mod.claimNext(db, { workerId: 'A', now: 500, leaseMs: 1 }).id, 1);
      assert.equal(mod.claimNext(db, { workerId: 'A', now: 500, leaseMs: 1 }), null);`),
    t('claims in one UPDATE statement', `${JOBS_SETUP}
      add(1, 'queued', 0, 0);
      const seen = [];
      const spy = { prepare: (sql) => { seen.push(sql.trim().split(/\\s+/)[0].toUpperCase()); return db.prepare(sql); }, exec: (sql) => { seen.push(sql.trim().split(/\\s+/)[0].toUpperCase()); return db.exec(sql); } };
      mod.claimNext(spy, { workerId: 'A', now: 0, leaseMs: 1 });
      assert.deepStrictEqual(seen, ['UPDATE'], 'one UPDATE ... RETURNING, no SELECT before it');`),
  ],
  hints: ['Put the SELECT inside the UPDATE as a subquery: WHERE id = (SELECT id ... LIMIT 1).', 'RETURNING gives you the claimed row; .get() returns undefined when nothing was updated.'],
  explanation: 'The subquery and the update run as one statement, so no other worker can claim the row in between. SQLite serializes writers, so this is safe as written; in Postgres you add FOR UPDATE SKIP LOCKED to the subquery so concurrent workers skip rows being claimed instead of blocking on them.',
  skills: ['background-jobs', 'sql'],
  tier: 'core',
});

const circuitBreaker = codeEx({
  slug: 'circuit-breaker',
  title: 'A circuit breaker for a provider',
  prompt:
    'Export `createBreaker({ failureThreshold, cooldownMs, clock })` returning `{ call(fn), state() }`. `clock.now()` returns ms.\n\n' +
    '- **closed**: `call(fn)` returns `await fn()`. A success resets the count of consecutive failures. A failure is rethrown and counted; when the count reaches `failureThreshold`, the breaker **opens** at `clock.now()`.\n' +
    '- **open**: `call` rejects with `Error("circuit open")` without calling `fn`, until `cooldownMs` has passed since it opened (exactly `cooldownMs` counts); then it is **half-open**.\n' +
    '- **half-open**: one trial call runs. While it is in flight, other calls reject with `"circuit open"`. Trial success closes the breaker (count 0); trial failure opens it again from now (the error is rethrown).\n' +
    '- `state()` returns `"closed"`, `"open"` or `"half-open"`.',
  starter: S('createBreaker({ failureThreshold, cooldownMs, clock })'),
  solution: code`
    export function createBreaker({ failureThreshold, cooldownMs, clock }) {
      let state = 'closed';
      let failures = 0;
      let openedAt = 0;
      let trial = false;
      const current = () => {
        if (state === 'open' && clock.now() - openedAt >= cooldownMs) state = 'half-open';
        return state;
      };
      return {
        state: current,
        async call(fn) {
          const s = current();
          if (s === 'open' || (s === 'half-open' && trial)) throw new Error('circuit open');
          if (s === 'half-open') trial = true;
          try {
            const value = await fn();
            state = 'closed';
            failures = 0;
            return value;
          } catch (err) {
            failures += 1;
            if (s === 'half-open' || failures >= failureThreshold) {
              state = 'open';
              openedAt = clock.now();
              failures = 0;
            }
            throw err;
          } finally {
            if (s === 'half-open') trial = false;
          }
        },
      };
    }
  `,
  tests: [
    t('opens after consecutive failures; a success resets the count', `${CLOCK}\n${has('createBreaker')}
      const clock = makeClock(0);
      const b = mod.createBreaker({ failureThreshold: 3, cooldownMs: 1000, clock });
      const fail = async () => { throw new Error('503'); };
      const ok = async () => 'ok';
      await assert.rejects(b.call(fail), { message: '503' });
      await assert.rejects(b.call(fail), { message: '503' });
      assert.equal(await b.call(ok), 'ok');
      await assert.rejects(b.call(fail)); await assert.rejects(b.call(fail));
      assert.equal(b.state(), 'closed', 'only two consecutive failures since the success');
      await assert.rejects(b.call(fail));
      assert.equal(b.state(), 'open');`),
    t('open fails fast until the cooldown, then half-open', `${CLOCK}
      const clock = makeClock(0);
      const b = mod.createBreaker({ failureThreshold: 1, cooldownMs: 1000, clock });
      await assert.rejects(b.call(async () => { throw new Error('down'); }));
      let calls = 0;
      clock.advance(999);
      await assert.rejects(b.call(async () => { calls++; }), { message: 'circuit open' });
      assert.equal(calls, 0, 'an open breaker does not call the provider');
      clock.advance(1);
      assert.equal(b.state(), 'half-open', 'exactly cooldownMs later it lets a trial through');
      await b.call(async () => { calls++; });
      assert.equal(calls, 1); assert.equal(b.state(), 'closed');`),
    t('half-open allows one trial; a failed trial reopens from now', `${CLOCK}\n${DEFER}
      const clock = makeClock(0);
      const b = mod.createBreaker({ failureThreshold: 1, cooldownMs: 100, clock });
      await assert.rejects(b.call(async () => { throw new Error('down'); }));
      clock.advance(100);
      const d = defer();
      const trial = b.call(() => d.promise);
      await assert.rejects(b.call(async () => 'second'), { message: 'circuit open' }, 'only one trial while half-open');
      d.reject(new Error('still down'));
      await assert.rejects(trial, { message: 'still down' });
      assert.equal(b.state(), 'open');
      clock.advance(99);
      assert.equal(b.state(), 'open', 'the cooldown restarts from the failed trial');
      clock.advance(1);
      assert.equal(b.state(), 'half-open');`),
  ],
  hints: ['Keep state, the failure count, the time it opened and a trial-in-flight flag in closure variables.', 'Compute half-open lazily: an open breaker whose cooldown has passed reports half-open.', 'Clear the trial flag in finally.'],
  explanation: 'A breaker turns "every job hammers a dead provider" into "one probe per cooldown". The half-open single trial is the important detail: letting every waiting call through on recovery recreates the stampede that took the provider down.',
  skills: ['background-jobs', 'backoff-retry'],
  tier: 'core',
});

const branchDlqSpike = branchEx({
  slug: 'branch-dlq-spike',
  title: 'Debug: the dead-letter queue filled overnight',
  prompt: 'Monday 09:10. The `send-receipt` dead-letter queue went from 0 to **2,400 entries** overnight, and customers are asking where their receipts are.',
  steps: [
    { text: 'Every entry has `deadReason: "exhausted"` and `attempts: 5`.', options: [
      { text: 'Group the entries by error signature first', correct: true, result: 'One signature covers 2,390 entries: `SMTP 421 too many connections`, all between 01:00 and 03:00. The other 10 say `user 0 not found`.' },
      { text: 'Redrive all 2,400 right now', result: 'They hit the same provider limit, burn their fresh attempts in two minutes, and 2,300 are back in the DLQ.' },
      { text: 'Raise maxAttempts to 50 for every job', result: 'The 2,400 are still dead, and tonight\'s failures would hammer a throttled provider for hours.' },
    ] },
    { text: 'The provider\'s status page shows a throttling incident from 01:00 to 03:00, now resolved. The 10 `user 0 not found` jobs come from a producer that enqueues before inserting the user.', question: 'What do you redrive?', options: [
      { text: 'The 2,390 throttled entries, in batches, with attempts reset', correct: true, result: 'Receipts go out over 20 minutes without tripping the provider limit again.' },
      { text: 'All 2,400, including the 10 not-found jobs', result: 'The 10 fail again: they need the producer fix, not a retry.' },
      { text: 'Nothing; clear the DLQ and move on', result: '2,390 customers never get a receipt, and support tickets keep arriving.' },
    ] },
    { text: 'The redrive is running. Why did a two-hour throttling incident kill jobs at all?', options: [
      { text: 'Five attempts with a 30 s cap give up after about two minutes; add a breaker so throttling pauses jobs', correct: true, result: 'Next incident, the breaker opens after 20 failures and jobs wait in the queue instead of dying.' },
      { text: 'The workers were too slow; add more workers', result: 'More workers would hit the throttled provider harder and die faster.' },
      { text: 'Jitter was missing from the backoff', result: 'Jitter spreads retries out; it does not stretch a two-minute retry window over a two-hour outage.' },
    ] },
  ],
  resolution: 'Redrove the 2,390 throttled entries in batches with attempts reset, fixed the producer for the 10 permanent failures, and added a circuit breaker on the mail provider so throttling pauses jobs instead of exhausting them.',
  tier: 'core',
  skills: ['background-jobs', 'debugging'],
  explanation: 'A DLQ spike is triaged by signature: transient causes get a careful redrive once fixed, permanent ones get a code fix. The follow-up is policy: a retry window shorter than a typical incident turns every outage into a pile of dead jobs.',
});

const reviewScheduler = reviewEx({
  slug: 'review-scheduler',
  title: 'Review: a scheduler built on setInterval',
  prompt: 'A teammate wrote the nightly-report scheduler below. It runs on both API replicas. Flag the lines that make it unreliable, and tag them.',
  code: code`
    export function startScheduler({ schedules, queue }) {
      for (const s of schedules) {
        setInterval(async () => {
          const now = new Date();
          if (now.getHours() !== s.hour || now.getMinutes() !== 0) return;
          await queue.enqueue(s.job, { schedule: s.name });
        }, 60_000);
      }
    }
  `,
  issues: [
    { match: 'setInterval(async () => {', category: 'bug', note: 'An in-memory timer: nothing records the next run, so a restart or deploy around the hour silently skips it, and there is no missed-run policy.' },
    { match: 'now.getHours() !== s.hour', category: 'bug', note: 'Server-local time: moving the server or a DST change shifts or skips the run. Compute in an explicit zone (UTC or the schedule\'s IANA zone).' },
    { match: 'await queue.enqueue(s.job, { schedule: s.name });', category: 'bug', note: 'Both replicas run this loop, so both enqueue. Claim the run by (schedule, run time) first, and put that key on the job.' },
  ],
  tier: 'core',
  hints: ['What happens on deploy, on the night the clocks change, and with two replicas?'],
  explanation: 'Each problem is invisible on a laptop: one process, one zone, no deploys. A reliable scheduler stores next-run times, computes them in an explicit zone and claims each run in the database.',
  skills: ['background-jobs'],
});

const branchQueueAge = branchEx({
  slug: 'branch-queue-age-alert',
  title: 'Debug: the email queue is 12 minutes behind',
  prompt: '14:05: an alert fires: **`email` queue, oldest job age > 10 minutes**. It is normally under 10 seconds.',
  steps: [
    { text: 'Queue depth is 4,200 (normally about 50). Enqueue rate is normal: 300 per minute.', options: [
      { text: 'Look at the completion rate and the workers', correct: true, result: 'Completions dropped from 300 to 40 per minute at 13:52. All 8 workers are up and busy.' },
      { text: 'Scale from 8 to 40 workers right away', result: 'Depth keeps growing: every worker is just as slow, and the mail provider starts answering 429.' },
      { text: 'Purge the queue so the alert clears', result: 'The alert clears, and 4,200 people never get their email.' },
    ] },
    { text: '`job_run_ms` p95 jumped from 1.5 s to 12 s at 13:52. Nothing was deployed today.', question: 'Where next?', options: [
      { text: 'Check the handler\'s downstream calls around 13:52', correct: true, result: 'The mail provider\'s API latency went to 11 s at 13:52; their status page says "degraded performance".' },
      { text: 'Roll back the last deploy', result: 'The last deploy was yesterday; nothing changes.' },
      { text: 'Restart the database', result: 'Email jobs barely touch the database; run time stays at 12 s.' },
    ] },
    { text: 'The provider is slow, not down: calls take 11 s and succeed.', options: [
      { text: 'Add a per-call timeout and raise email concurrency within the provider\'s rate limit', correct: true, result: 'Throughput recovers to 280 per minute; the backlog drains in about 20 minutes.' },
      { text: 'Retry every email job immediately', result: 'Each slow call is sent twice and the provider slows down further.' },
      { text: 'Dead-letter the backlog to stop the alert', result: 'The alert stops, and 4,200 emails now need a manual redrive.' },
    ] },
  ],
  resolution: 'Raised email concurrency within the provider\'s limit and added a per-call timeout; the backlog drained by 14:40. Follow-up: alert on run-time p95 per dependency as well as on queue age.',
  tier: 'core',
  skills: ['background-jobs', 'observability', 'debugging'],
  explanation: 'Queue age says users are waiting; the wait/run split says why. Here run time jumped with no deploy, which points at a dependency, and the fix is capacity within the provider\'s limits, not retries or purges.',
});

/** Items appended to a lesson. */
const ADDED = {
  'foundations/job-lifecycle': [traceJobEvents],
  'queues-workers/in-memory-queue': [reviewLeaseQueue],
  'queues-workers/worker-loop': [claimNextJob],
  'retries-failures/backoff': [circuitBreaker],
  'retries-failures/dead-letters': [branchDlqSpike],
  'scheduling/next-run': [reviewScheduler],
  'outbox-observability/job-observability': [branchQueueAge],
};

/** Retrieval items that open a lesson (new items, wrapped and placed first). */
const OPENERS = {
  'foundations/job-lifecycle': [{ ...retrieve('ts-apps/modeling/legal-transitions-only', quizTransitionTable), tier: 'core' }],
  'queues-workers/worker-loop': [retrieve('node-core/node-patterns/graceful-shutdown', quizSigtermWorker)],
  'retries-failures/idempotent-handlers': [retrieve('http-rest/http/safe-and-idempotent', quizHttpIdempotent)],
};

/** Existing items wrapped in retrieve() and moved to the top of their lesson ({ slug: [ideaId, tier?] }). */
const RETRIEVE = {
  'foundations/job-lifecycle': { 'replay-events': ['engineering-practice/code-design/explicit-state-machines'] },
  'outbox-observability/transactional-outbox': { 'parsons-outbox-tx': ['fullstack-crud/data-layer/transactions-and-versions'] },
  'retries-failures/backoff': {
    'quiz-why-jitter': ['async-js/patterns/timeout-retry-backoff', 'core'],
    'output-backoff-schedule': ['async-js/patterns/timeout-retry-backoff'],
    'backoff-delay': ['async-js/patterns/timeout-retry-backoff'],
  },
};

/** Explicit core picks (a retrieval and a prediction item fill the rest of the set). */
const CORE = {
  'foundations/job-lifecycle': ['can-transition'],
  'queues-workers/in-memory-queue': ['lease-queue'],
  'queues-workers/worker-loop': ['graceful-worker'],
  'retries-failures/backoff': ['retry-budget'],
  'retries-failures/dead-letters': ['classify-error'],
  'scheduling/next-run': ['next-run'],
  'outbox-observability/job-observability': ['queue-metrics'],
  'live-updates/sse-streams': ['events-since'],
  'live-updates/presence-ordering': ['sequencer', 'expire-presence'],
};

/** Removed: backoff/jitter re-teach drills (async-js owns them) and the lab's text-mode vocabulary fills. */
const REMOVE = {
  'retries-failures/backoff': ['full-jitter', 'decorrelated-jitter'],
  'practice-lab/fill-in': ['fill-lab-states', 'fill-lab-cron'],
};

// ---------- Stronger tests for mutation survivors ----------

const OUTBOX_SCHEMA = "CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total INTEGER NOT NULL CHECK (total > 0));\nCREATE TABLE outbox (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  aggregate TEXT NOT NULL,\n  type TEXT NOT NULL,\n  payload TEXT NOT NULL,\n  created_at INTEGER NOT NULL,\n  published_at INTEGER,\n  claimed_by TEXT,\n  claimed_until INTEGER,\n  attempts INTEGER NOT NULL DEFAULT 0,\n  last_error TEXT\n);";
const cases = (fn, name, rows) => ({
  name,
  code: rows.map(([args, expect]) => `assert.deepStrictEqual(mod.${fn}(...${JSON.stringify(args)}), ${JSON.stringify(expect)});`).join('\n'),
});
const FROZEN_ACTIVE = "const job = Object.freeze({ id: 'j', status: 'active', attempts: 1, maxAttempts: 3, runAt: 0 });";

const deepFreeze = "const deepFreeze = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; };";

export const EXTRA_TESTS = {
  'live-updates/presence-ordering/apply-presence': [t('leaves a frozen state untouched', `${deepFreeze}
    const s = deepFreeze({ u1: { name: 'Ana', lastSeen: 1 } });
    assert.deepStrictEqual(mod.applyPresence(s, { type: 'heartbeat', id: 'u1', at: 9 }), { u1: { name: 'Ana', lastSeen: 9 } });
    assert.deepStrictEqual(mod.applyPresence(s, { type: 'join', id: 'u2', name: 'Ben', at: 2 }), { u1: { name: 'Ana', lastSeen: 1 }, u2: { name: 'Ben', lastSeen: 2 } });
    assert.deepStrictEqual(mod.applyPresence(s, { type: 'leave', id: 'u1' }), {});`)],
  'live-updates/presence-ordering/sync-client-challenge': [t('never writes into a frozen document', `${deepFreeze}
    const d0 = deepFreeze({ items: { a: { t: 'x' } }, meta: { v: 1 } });
    const c = mod.createSyncClient(d0);
    c.receive({ seq: 1, patch: { op: 'set', path: ['items', 'a', 't'], value: 'y' } });
    c.receive({ seq: 2, patch: { op: 'delete', path: ['meta', 'v'] } });
    assert.deepStrictEqual(c.doc, { items: { a: { t: 'y' } }, meta: {} });
    const c2 = mod.createSyncClient(deepFreeze({ a: { b: 1, c: 2 } }));
    c2.receive({ seq: 1, patch: { op: 'delete', path: ['a', 'b'] } });
    assert.deepStrictEqual(c2.doc, { a: { c: 2 } });`),
    t('a client waiting for a resync ignores even duplicates', `
    const c = mod.createSyncClient({}, { maxBuffered: 1 });
    c.receive({ seq: 1, patch: { op: 'set', path: ['a'], value: 1 } });
    c.receive({ seq: 3, patch: { op: 'set', path: ['b'], value: 1 } });
    assert.equal(c.receive({ seq: 4, patch: { op: 'set', path: ['b'], value: 2 } }), 'resync');
    assert.equal(c.receive({ seq: 1, patch: { op: 'set', path: ['a'], value: 9 } }), 'ignored');`)],
  'live-updates/presence-ordering/ordered-presence': [t('leaves frozen inputs untouched', `${deepFreeze}
    const s = deepFreeze({ a: { status: 'online', ver: 1 } }); const tomb = deepFreeze({ z: 2 });
    const r = mod.applyPresenceUpdates(s, deepFreeze([{ id: 'a', status: 'offline', ver: 2 }, { id: 'z', status: 'online', ver: 3 }]), tomb);
    assert.deepStrictEqual(r, { state: { z: { status: 'online', ver: 3 } }, tombstones: { a: 2 }, ignored: 0 });`),
    t('an update with the same version is stale', `
    const r = mod.applyPresenceUpdates({ a: { status: 'online', ver: 2 } }, [{ id: 'a', status: 'away', ver: 2 }]);
    assert.deepStrictEqual(r, { state: { a: { status: 'online', ver: 2 } }, tombstones: {}, ignored: 1 });`)],
  'live-updates/presence-ordering/seq-decision': [cases('classify', 'a non-integer is invalid even when it is below lastSeq', [[[4, 2.5], 'invalid'], [[4, '3'], 'invalid']])],
  'live-updates/sse-streams/sse-parser': [t('a field line without a colon is a field with an empty value', `
    const p = mod.createSSEParser();
    assert.deepStrictEqual(p.push('data\\n\\n'), [{ event: 'message', data: '', id: null }]);
    assert.deepStrictEqual(p.push('event\\ndata: x\\n\\n'), [{ event: '', data: 'x', id: null }]);`)],
  'live-updates/sse-streams/event-source-client': [t('a field line without a colon is a field with an empty value', `
    const c = mod.createEventSourceClient({ url: '/s' });
    assert.deepStrictEqual(c.receive('data\\n\\n'), [{ event: 'message', data: '', id: '' }]);`)],
  'retries-failures/backoff/circuit-breaker': [t('a later half-open trial runs after an earlier trial succeeded', `${CLOCK}
    const clock = makeClock(0);
    const b = mod.createBreaker({ failureThreshold: 1, cooldownMs: 10, clock });
    const fail = async () => { throw new Error('x'); };
    await assert.rejects(b.call(fail)); clock.advance(10);
    assert.equal(await b.call(async () => 'ok'), 'ok');
    await assert.rejects(b.call(fail)); clock.advance(10);
    assert.equal(b.state(), 'half-open');
    assert.equal(await b.call(async () => 'again'), 'again', 'the trial slot must be free again');`)],
  'live-updates/choosing-transports/coalesce-buffer': [t('leaves a frozen buffer untouched', `${deepFreeze}
    const b = deepFreeze([{ key: 'a', value: 1 }, { key: 'b', value: 1 }]);
    assert.deepStrictEqual(mod.coalesce(b, { key: 'a', value: 2 }), [{ key: 'a', value: 2 }, { key: 'b', value: 1 }]);
    assert.deepStrictEqual(mod.coalesce(b, { key: 'c', value: 3 }), [...b, { key: 'c', value: 3 }]);`)],
  'foundations/request-vs-job/make-job': [cases('makeJob', 'a 1 ms delay already schedules the job', [
    [[{ id: 'j4', name: 'x', payload: {}, now: 10, delayMs: 1 }], { id: 'j4', name: 'x', payload: {}, status: 'scheduled', attempts: 0, maxAttempts: 3, priority: 0, createdAt: 10, runAt: 11 }],
  ])],
  'foundations/request-vs-job/job-registry': [t('a 1 ms delay already schedules the job', `
    const r = mod.createJobRegistry({ now: () => 100 });
    r.define('ping', { validate: () => [] });
    assert.equal(r.enqueue('ping', {}, { delayMs: 1 }).status, 'scheduled');
    assert.equal(r.enqueue('ping', {}, { delayMs: 1 }).runAt, 101);`)],
  'foundations/request-vs-job/signup-handler': [
    t('validates the email before looking it up', `
      let lookups = 0;
      const users = { findByEmail: async () => { lookups++; return { id: 1, email: 'x' }; }, insert: async () => { throw new Error('not called'); } };
      const handle = mod.createSignupHandler({ users, queue: { enqueue: async () => {} } });
      assert.deepStrictEqual(await handle({ body: { email: 'not-an-email' } }), { status: 400, body: { error: 'invalid email' } });
      assert.equal(lookups, 0, 'an invalid email never reaches the database');`),
    t('responds only after the job is enqueued', `
      let enqueued = false;
      const users = { findByEmail: async () => null, insert: async (u) => ({ id: 7, ...u }) };
      const queue = { enqueue: async () => { await new Promise((r) => setImmediate(r)); enqueued = true; } };
      const res = await mod.createSignupHandler({ users, queue })({ body: { email: 'a@b.io' } });
      assert.equal(res.status, 201);
      assert.equal(enqueued, true, 'await the enqueue: a 201 must mean the job exists');`),
  ],
  'foundations/job-lifecycle/apply-event': [t('never writes into a frozen input job', `${FROZEN_ACTIVE}
    assert.deepStrictEqual(mod.applyEvent(job, { type: 'fail', error: 'x', retryAt: 500 }, 100), { ...job, lastError: 'x', status: 'scheduled', runAt: 500 });
    const spent = Object.freeze({ ...job, attempts: 3 });
    assert.equal(mod.applyEvent(spent, { type: 'fail', error: 'y', retryAt: 9 }, 100).status, 'dead');
    assert.equal(mod.applyEvent(job, { type: 'succeed', result: 1 }, 100).status, 'completed');`)],
  'foundations/job-lifecycle/job-store': [t('a retry due exactly now is queued; scheduled jobs can be cancelled, active ones cannot', `
    let now = 100;
    const s = mod.createJobStore({ now: () => now });
    s.add({ id: 'a', status: 'queued', attempts: 0, maxAttempts: 3, runAt: 0 });
    s.apply('a', { type: 'start' });
    assert.equal(s.apply('a', { type: 'fail', error: 'x', retryAt: 100 }).status, 'queued', 'retryAt equal to now is due now');
    s.add({ id: 'b', status: 'scheduled', attempts: 0, maxAttempts: 3, runAt: 500 });
    assert.equal(s.apply('b', { type: 'cancel' }).status, 'cancelled');
    s.add({ id: 'c', status: 'queued', attempts: 0, maxAttempts: 3, runAt: 0 });
    s.apply('c', { type: 'start' });
    assert.throws(() => s.apply('c', { type: 'cancel' }), /cannot cancel a active job/);`)],
  'foundations/job-lifecycle/replay-events': [t('never writes into a frozen initial job', `${FROZEN_ACTIVE}
    assert.deepStrictEqual(mod.replayEvents(job, [{ type: 'succeed', at: 5, result: 'ok' }]), { job: { ...job, status: 'completed', finishedAt: 5, result: 'ok' }, rejected: [] });
    assert.deepStrictEqual(mod.replayEvents(job, [{ type: 'fail', at: 5, error: 'e', retryAt: 50 }]).rejected, []);`)],
  'queues-workers/in-memory-queue/promote-due': [t('leaves a frozen input untouched', `
    const jobs = Object.freeze([Object.freeze({ id: 'a', status: 'scheduled', runAt: 1 }), Object.freeze({ id: 'b', status: 'queued', runAt: 0 })]);
    const got = mod.promoteDue(jobs, 5);
    assert.deepStrictEqual(got, { jobs: [{ id: 'a', status: 'queued', runAt: 1 }, { id: 'b', status: 'queued', runAt: 0 }], promoted: ['a'] });
    assert.equal(got.jobs[1], jobs[1], 'unchanged jobs are reused');`)],
  'queues-workers/worker-loop/run-once': [t('waits for ack and nack to finish', `
    const later = (log, entry) => new Promise((r) => setImmediate(() => { log.push(entry); r(); }));
    for (const [handlers, expect] of [[{ a: async () => {} }, 'ack'], [{ a: async () => { throw new Error('boom'); } }, 'nack:boom'], [{}, 'nack:no handler for a']]) {
      const log = [];
      const queue = { reserve: async () => ({ id: 1, name: 'a', payload: {} }), ack: (id) => later(log, 'ack'), nack: (id, m) => later(log, 'nack:' + m) };
      await mod.runOnce(queue, handlers);
      assert.deepStrictEqual(log, [expect], 'await the queue call before returning');
    }`)],
  'queues-workers/worker-loop/drain': [t('waits for each ack and nack before the next job', `
    const log = [];
    const later = (entry) => new Promise((r) => setImmediate(() => { log.push(entry); r(); }));
    const jobs = [{ id: 1, name: 'ok' }, { id: 2, name: 'bad' }, { id: 3, name: 'zz' }];
    const queue = { reserve: async () => { log.push('reserve'); return jobs.shift() ?? null; }, ack: (id) => later('ack ' + id), nack: (id) => later('nack ' + id) };
    await mod.drain(queue, { ok: async () => {}, bad: async () => { throw new Error('x'); } });
    assert.deepStrictEqual(log, ['reserve', 'ack 1', 'reserve', 'nack 2', 'reserve', 'nack 3', 'reserve']);`)],
  'queues-workers/worker-loop/poll-loop': [t('does not poll again until sleep() has finished', `
    let reserves = 0; let release; let stop = false;
    const p = mod.pollLoop({ reserve: async () => { reserves++; return null; }, handle: async () => {}, sleep: () => new Promise((r) => { release = r; }), isStopping: () => stop });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(reserves, 1, 'await sleep() before the next reserve');
    stop = true; release();
    assert.deepStrictEqual(await p, { processed: 0, failed: 0, idlePolls: 1 });`)],
  'retries-failures/backoff/retry-with-backoff': [t('waits for sleep() to finish before the next try', `
    let tries = 0; let release;
    const p = mod.retryWithBackoff(async () => { tries++; if (tries === 1) throw new Error('t'); return 'ok'; }, { attempts: 3, base: 10, cap: 100, sleep: () => new Promise((r) => { release = r; }) });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(tries, 1, 'await sleep(ms) before calling fn again');
    release();
    assert.equal(await p, 'ok');`)],
  'retries-failures/dead-letters/classify-error': [cases('classifyError', 'the checks run in the stated order; a 500 is transient', [
    [[{ code: 'NOT_FOUND', name: 'ValidationError' }], 'drop'],
    [[{ name: 'ValidationError', code: 'ETIMEDOUT' }], 'dead'],
    [[{ status: 500 }], 'retry'],
  ])],
  'retries-failures/dead-letters/handle-failure': [cases('handleFailure', 'a permanent error on an exhausted job is reported as permanent', [
    [[{ id: 'j', attempts: 3, maxAttempts: 3 }, { message: 'bad', permanent: true }, 9, { base: 1, cap: 10 }], { id: 'j', attempts: 3, maxAttempts: 3, lastError: 'bad', status: 'dead', deadReason: 'permanent', deadAt: 9 }],
  ])],
  'scheduling/cron-parsing/parse-field': [cases('parseField', 'step 1, a one-value range and the maximum value are valid', [
    [['*/1', 0, 3], [0, 1, 2, 3]],
    [['5-5', 0, 9], [5]],
    [['59', 0, 59], [59]],
  ])],
  'outbox-observability/transactional-outbox/place-order-outbox': [t('a failing outbox insert rolls the order back too', `${SQLITE}
    const db = new DatabaseSync(':memory:');
    db.exec(${JSON.stringify(OUTBOX_SCHEMA.replace('payload TEXT NOT NULL,', 'payload TEXT NOT NULL CHECK (length(payload) < 5),'))});
    assert.throws(() => mod.placeOrder(db, { customer: 'ada', total: 500 }, 1));
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 0, 'the order must not exist without its event');`)],
  'outbox-observability/transactional-outbox/relay-once': [t('a claim that expires exactly now can be taken over', `${SQLITE}
    const db = new DatabaseSync(':memory:');
    db.exec(${JSON.stringify(OUTBOX_SCHEMA)});
    db.prepare("INSERT INTO outbox (aggregate, type, payload, created_at, claimed_by, claimed_until) VALUES ('order:1', 'order.placed', '{}', 0, 'B', 1000)").run();
    const sent = [];
    await mod.relayOnce(db, async (e) => { sent.push(e.id); }, { workerId: 'A', now: 1000, leaseMs: 100, limit: 10 });
    assert.deepStrictEqual(sent, [1], 'claimed_until <= now means the lease is over');`)],
  'outbox-observability/job-observability/detect-stuck': [cases('detectStuckJobs', 'a failed job is no longer running', [
    [[[{ type: 'started', id: 'x', at: 0 }, { type: 'failed', id: 'x', at: 100 }], 10000, 1000], []],
  ])],
  'outbox-observability/job-observability/evaluate-alerts': [cases('evaluateAlerts', 'strict operators do not fire at the threshold', [
    [[{ q: { lagMs: 100 } }, [{ name: 'gt', queue: 'q', metric: 'lagMs', op: '>', threshold: 100 }, { name: 'lt', queue: 'q', metric: 'lagMs', op: '<', threshold: 100 }, { name: 'ge', queue: 'q', metric: 'lagMs', op: '>=', threshold: 100 }]], ['ge']],
  ])],
  'outbox-observability/job-observability/job-monitor': [t('a job running exactly stuckAfterMs is not stuck yet', `${CLOCK}
    const clock = makeClock(0);
    const m = mod.createJobMonitor({ clock, windowMs: 60000, stuckAfterMs: 500 });
    m.enqueued('a', 'email'); m.started('a');
    clock.advance(500);
    assert.deepStrictEqual(m.snapshot().email.stuck, []);
    clock.advance(1);
    assert.deepStrictEqual(m.snapshot().email.stuck, ['a']);`)],
};

/** Adds explain-backs and new items, wraps retrievals, marks core picks and removes cut items (mutates). */
export function applyCoreShape(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (REMOVE[key]) {
      for (const slug of REMOVE[key]) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`background-jobs: no exercise ${key}/${slug} to remove`);
      l.exercises = l.exercises.filter((e) => !REMOVE[key].includes(e.id));
    }
    if (ADDED[key]) l.exercises = [...l.exercises, ...ADDED[key]];
    if (EXPLAIN_BACKS[key]) l.exercises = [...l.exercises, EXPLAIN_BACKS[key]];
    for (const slug of CORE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`background-jobs: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    const wraps = RETRIEVE[key];
    if (wraps) {
      for (const slug of Object.keys(wraps)) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`background-jobs: no exercise ${key}/${slug} to wrap`);
      l.exercises = l.exercises.map((e) => {
        if (!wraps[e.id]) return e;
        const [idea, tier] = wraps[e.id];
        return retrieve(idea, tier ? { ...e, tier } : e);
      });
    }
    if (OPENERS[key]) l.exercises = [...OPENERS[key], ...l.exercises];
    if (wraps || OPENERS[key]) l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
  }
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`background-jobs: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  return course;
}
