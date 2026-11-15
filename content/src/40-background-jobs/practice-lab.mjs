import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Background Jobs & Queues course, reviewed through six teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head, or out loud, before you flip.** Pulling the answer out of memory is the exercise. Rereading feels productive, but retrieval builds much stronger memories.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why should a worker's ack be rejected if its lease has already expired?*

1. Commit to an answer first, for example "because the job might be finished".
2. Flip: the job may already have been handed to another worker. Accepting the late ack would delete it while that worker is still running it, and a failure there would be lost.
3. Your answer named the wrong reason, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn it.

### Common mistakes

- Flipping immediately. Without committing to an answer, there was no retrieval.
- Rating "Got it" when you only recognized the answer after flipping. Recognition is not recall.
- Skipping cards you find boring. The dull facts (attempts on start, \`<=\` at boundaries) are the ones that cause real bugs.
`, [
  flashcard({ slug: 'card-attempts-on-start', front: 'Why should a job\'s attempt counter go up when it **starts**, not when it fails?', back: 'A worker that crashes mid-run never reports a failure. Counting on start means even crashed runs use up an attempt, so a job that kills its worker cannot retry forever.', explanation: 'Every run begins with a start event; not every run ends with a failure event.' }),
  flashcard({ slug: 'card-lease', front: 'What is a lease (visibility timeout) on a reserved job?', back: 'A time-limited claim. The job stays in the queue but is hidden from other workers until the lease ends. An ack before then deletes it; if the worker dies, the lease expires and the job is redelivered.', explanation: 'Leases are how queues give at-least-once delivery without losing work on a crash.', skills: ['background-jobs'] }),
  flashcard({ slug: 'card-reservation-token', front: 'Why does each reservation of a job get a new token?', back: 'So only the current delivery can ack or nack. A slow worker whose lease expired holds an old token, and its late ack is rejected instead of deleting a job someone else is running.', explanation: 'The token is a fencing value tied to one specific delivery.' }),
  flashcard({ slug: 'card-release-finally', front: 'Where must a semaphore permit be released, and why?', back: 'In a `finally` block after `await`ing the task. Otherwise a thrown error skips the release, the permit leaks, and after enough errors the pool stops starting jobs.', explanation: '`return await task()` inside `try` keeps the permit held until the task actually settles.', skills: ['async-control-flow'] }),
  flashcard({ slug: 'card-backoff-formula', front: 'Write the capped exponential backoff formula used in this course.', back: '`delay = min(cap, base * factor ** (attempts - 1))`, where `attempts` counts failed tries. The first retry waits exactly `base`.', explanation: 'The `- 1` and the cap are the two details that are most often wrong.', skills: ['reliability'] }),
  flashcard({ slug: 'card-redrive-reset', front: 'What must a redrive from the dead-letter queue reset?', back: 'The attempt count (back to 0), the status (queued), and the run time (now). Otherwise a job that died at 5 of 5 attempts dies again on its first failure.', explanation: 'Redrive is only useful after the cause is fixed, and only if the job gets a full retry budget.' }),
  flashcard({ slug: 'card-marker-same-tx', front: 'Why must a "processed" marker commit in the same transaction as the handler\'s writes?', back: 'So they succeed or fail together. A marker written first would make a failed run look done (no retry); work written without the marker would be repeated on redelivery.', explanation: 'A unique key on the marker also stops two concurrent workers from both passing the check.', skills: ['idempotency'] }),
  flashcard({ slug: 'card-cron-or', front: 'When does `0 9 13 * 5` run?', back: 'At 09:00 on the 13th of every month **and** at 09:00 every Friday. When both day-of-month and day-of-week are restricted, cron matches either one.', explanation: 'If either day field is `*`, the two day fields combine with AND instead.' }),
  flashcard({ slug: 'card-outbox', front: 'What problem does the transactional outbox solve, and how?', back: 'The dual write: saving data and publishing an event to two systems with no shared transaction. The handler writes the event as a row in the same database transaction; a relay publishes it later.', explanation: 'Publishing becomes at-least-once, so consumers must be idempotent.', skills: ['consistency'] }),
  flashcard({ slug: 'card-wait-vs-run', front: 'Why report job wait time and run time separately?', back: 'Wait time (start minus enqueue) shows backlog and capacity problems; run time (finish minus start) shows slow handlers or dependencies. Mixing them makes a backlog look like slow code.', explanation: 'The two point to different fixes: more workers versus a faster handler.', skills: ['observability'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. You put them in order. It isolates **structure**: what must happen first, what belongs inside a \`try\`, and where a value is returned, without recalling syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: release a lease-held job back to the queue with a delay. Scrambled:

\`\`\`js
  job.leaseUntil = null;
function nack(job, now, delayMs) {
  job.runAt = now + delayMs;
}
  if (job.leaseUntil === null || job.leaseUntil <= now) return false;
  return true;
\`\`\`

Reasoning: the signature first and the brace last. The guard must run before anything changes, because a nack from a worker whose lease expired must be refused. Then clear the lease and set the new run time (either order works for these two, which is why real problems avoid pairs like this). \`return true\` comes last.

### Common mistakes

- Ignoring indentation. Deeper lines live inside blocks.
- Putting state changes before the guard that should have prevented them.
- Picking the distractor that looks shorter. Distractors in this course usually differ by one operator or one missing \`await\`.
`, [
  parsonsEx({
    slug: 'parsons-lab-dequeue', title: 'Dequeue with a head index', difficulty: 1,
    prompt: 'Arrange the lines into `dequeue(state)` for a queue stored as `{ items, head }`. Return `undefined` when empty; never shift the array.',
    lines: [
      'function dequeue(state) {',
      '  if (state.head === state.items.length) return undefined;',
      '  const item = state.items[state.head];',
      '  state.items[state.head] = undefined;',
      '  state.head += 1;',
      '  return item;',
      '}',
    ],
    distractors: ['  const item = state.items.shift();'],
    hints: ['Read the item before clearing its slot, and clear the slot before moving the head.'],
    explanation: 'The empty check comes first. The item is read, its slot cleared (so the array does not keep a reference), and only then the head moves forward. `shift()` would re-index the whole array on every call.',
  }),
  parsonsEx({
    slug: 'parsons-lab-worker-step', title: 'One worker step',
    prompt: 'Arrange the lines into `step(queue, handlers)`: reserve a job, run its handler, nack with the error message on failure, and ack only after the handler finished successfully.',
    lines: [
      'async function step(queue, handlers) {',
      '  const job = await queue.reserve();',
      "  if (!job) return 'idle';",
      '  try {',
      '    await handlers[job.name](job.payload);',
      '  } catch (err) {',
      '    await queue.nack(job.token, err.message);',
      "    return 'failed';",
      '  }',
      '  await queue.ack(job.token);',
      "  return 'done';",
      '}',
    ],
    distractors: ['    handlers[job.name](job.payload);'],
    hints: ['A rejection can only reach the `catch` if it is awaited inside the `try`.'],
    explanation: 'The handler call is awaited inside `try`, so failures become nacks. The ack sits after the `try/catch`, so it only runs after success and an ack error is not mistaken for a handler error. The distractor drops `await` and would ack before the handler finishes.',
    skills: ['background-jobs', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-lab-retries', title: 'Retry with backoff',
    prompt: 'Arrange the lines into `withRetries(fn, attempts, base, sleep)`: try up to `attempts` times, waiting `base`, then `2 * base`, then `4 * base` between tries, and rethrow the last error.',
    lines: [
      'async function withRetries(fn, attempts, base, sleep) {',
      '  for (let n = 1; ; n++) {',
      '    try {',
      '      return await fn();',
      '    } catch (err) {',
      '      if (n >= attempts) throw err;',
      '      await sleep(base * 2 ** (n - 1));',
      '    }',
      '  }',
      '}',
    ],
    distractors: ['      await sleep(base * 2 ** n);'],
    hints: ['Decide whether to give up before you sleep.', 'After the first failure the wait is exactly `base`.'],
    explanation: 'Each failed try either rethrows (out of attempts) or sleeps and loops. The exponent `n - 1` makes the first wait `base`; the distractor doubles every delay.',
    skills: ['reliability'],
  }),
  parsonsEx({
    slug: 'parsons-lab-redrive', title: 'Redrive dead letters',
    prompt: 'Arrange the lines into `redrive(entries, now)`, which turns dead-letter entries back into runnable jobs with a fresh attempt count and no stale `lastError`.',
    lines: [
      'function redrive(entries, now) {',
      '  return entries.map((entry) => {',
      '    const { lastError, ...job } = entry.job;',
      "    return { ...job, status: 'queued', attempts: 0, runAt: now };",
      '  });',
      '}',
    ],
    distractors: ["    return { ...entry.job, status: 'queued', runAt: now };"],
    hints: ['Which fields would make a redriven job die again immediately or look like it just failed?'],
    explanation: 'Rest destructuring drops `lastError`, and the return resets status, attempts, and run time. The distractor keeps the old attempt count, so the job would be dead again after one failure.',
  }),
  parsonsEx({
    slug: 'parsons-lab-day-of-week', title: 'Normalize day of week', difficulty: 1,
    prompt: 'Arrange the lines into `parseDayOfWeek(field)`, which expands a cron day-of-week field (0 to 7) and reports Sunday only as 0, sorted, with no duplicates. `parseField` is available.',
    lines: [
      'function parseDayOfWeek(field) {',
      '  const days = parseField(field, 0, 7);',
      '  const normalized = days.map((d) => (d === 7 ? 0 : d));',
      '  return [...new Set(normalized)].sort((a, b) => a - b);',
      '}',
    ],
    hints: ['Expand, then map 7 to 0, then remove duplicates.'],
    explanation: 'Each line uses the previous one\'s result, so the order is forced. The `Set` removes the duplicate 0 that `0,7` would produce, and the numeric sort puts Sunday first.',
  }),
  parsonsEx({
    slug: 'parsons-lab-relay', title: 'A minimal outbox relay',
    prompt: 'Arrange the lines into `relay(db, publish, workerId, now)`: claim a batch with a lease, publish each row, and mark each row published only after the broker accepted it.',
    lines: [
      'async function relay(db, publish, workerId, now) {',
      '  const rows = claimBatch(db, { workerId, now, leaseMs: 30000, limit: 10 });',
      '  for (const row of rows) {',
      '    await publish(row);',
      '    markPublished(db, [row.id], workerId, now);',
      '  }',
      '}',
    ],
    distractors: ["  const rows = db.prepare('SELECT * FROM outbox WHERE published_at IS NULL').all();"],
    hints: ['Two relays must never work on the same row at the same time.'],
    explanation: 'Claiming stamps the rows with this worker and a lease, so a second relay takes different rows. Publishing comes before marking, so a broker failure leaves the row pending. The plain `SELECT` distractor would let every relay publish every row.',
    skills: ['background-jobs'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. Each blank is one decision: an operator, a keyword, a column, a term. You focus on that decision instead of the surrounding boilerplate.

Type exactly what belongs in each blank. Extra spaces do not matter. Code blanks are case-sensitive; prose blanks are not.

### Worked example

\`\`\`js
const free = job.leaseUntil === null || job.leaseUntil ___ now;
\`\`\`

A lease is active while \`now < leaseUntil\`, so it has ended once \`leaseUntil <= now\`. The blank is \`<=\`. With \`<\`, a lease ending at exactly \`now\` would still block the job for one more tick, and the boundary tests in this course would catch it.

### Common mistakes

- Typing a whole expression when the blank is one token.
- Getting a boundary wrong by one: \`<\` versus \`<=\` decides whether something due *exactly now* runs now.
- Mixing up similar names, such as \`startedAt\` and \`enqueuedAt\`.
`, [
  fillEx({
    slug: 'fill-lab-states', title: 'Job states', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A job a worker is currently running is ___. A job that has used all its attempts and waits for a human is ___. A job waiting for its runAt time to arrive is ___.',
    blanks: [['active'], ['dead'], ['scheduled']],
    hints: ['These are the state names used throughout the course.'],
    explanation: 'Active jobs are leased and running, dead jobs sit in the dead-letter queue, and scheduled jobs are delayed until `runAt`.',
  }),
  fillEx({
    slug: 'fill-lab-lease', title: 'Is the lease over?',
    prompt: 'Complete the check so a job whose lease ends exactly at `now` counts as free.',
    template: 'const free = job.leaseUntil === null || job.leaseUntil ___ now;',
    blanks: [['<=']],
    hints: ['The lease is active while `now < leaseUntil`.'],
    explanation: 'The lease is active strictly before `leaseUntil`, so it is over when `leaseUntil <= now`.',
    skills: ['background-jobs'],
  }),
  fillEx({
    slug: 'fill-lab-await', title: 'Catch handler failures',
    prompt: 'Complete the worker so an async handler\'s rejection is caught and nacked instead of being acked.',
    template: "try {\n  ___ handler(job.payload);\n} catch (err) {\n  await queue.nack(job.token, err.message);\n  return 'failed';\n}\nawait queue.ack(job.token);",
    blanks: [['await']],
    hints: ['A `try` only catches a rejection that is awaited inside it.'],
    explanation: 'Without `await` the handler returns a pending promise, the worker acks immediately, and the later rejection is unhandled.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-lab-finally', title: 'Never leak a permit',
    prompt: 'Complete the code so the permit is returned whether the task resolves or throws.',
    template: 'const release = await semaphore.acquire();\ntry {\n  return await task();\n} ___ {\n  release();\n}',
    blanks: [['finally']],
    hints: ['Which block runs on every exit path?'],
    explanation: '`finally` runs after success, after a throw, and after a return, which is exactly when a permit must come back.',
  }),
  fillEx({
    slug: 'fill-lab-backoff', title: 'Capped backoff',
    prompt: 'Complete the delay so it never exceeds `cap` and the first retry (attempts = 1) waits exactly `base`.',
    template: 'const delay = Math.___(cap, base * 2 ** (attempts - ___));',
    blanks: [['min'], ['1']],
    hints: ['A cap is an upper bound.', 'What exponent gives `2 ** 0`?'],
    explanation: '`Math.min` enforces the cap, and `attempts - 1` makes the first exponent 0, so the first delay is `base`.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-lab-insert-ignore', title: 'Process once',
    prompt: 'Complete the duplicate check: insert the marker without failing on duplicates, and detect when nothing was inserted.',
    template: "const { changes } = db.prepare('INSERT OR ___ INTO processed_jobs (job_id) VALUES (?)').run(jobId);\nif (changes === ___) return 'duplicate';",
    blanks: [['IGNORE'], ['0']],
    hints: ['SQLite has an `INSERT OR ...` form that skips rows violating a unique key.'],
    explanation: '`INSERT OR IGNORE` skips the row when the primary key already exists and reports `changes === 0`, which marks the job as already processed.',
    skills: ['idempotency'],
  }),
  fillEx({
    slug: 'fill-lab-cron', title: 'Cron fields', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'In a five-field cron expression the first field is the minute and the second is the ___. The last field is the day of the ___, where both 0 and 7 mean ___.',
    blanks: [['hour'], ['week'], ['sunday']],
    hints: ['minute, hour, day of month, month, day of week.'],
    explanation: 'The fields go minute, hour, day of month, month, day of week, and day of week accepts 0 or 7 for Sunday.',
  }),
  fillEx({
    slug: 'fill-lab-timings', title: 'Wait and run time',
    prompt: 'Complete the two measurements so backlog shows up as wait time, not run time.',
    template: 'const runMs = finishedAt - ___;\nconst waitMs = startedAt - ___;',
    blanks: [['startedAt'], ['enqueuedAt']],
    hints: ['Run time is the handler alone; wait time is time spent in the queue.'],
    explanation: 'Run time spans start to finish, and wait time spans enqueue to start. Measuring run time from `enqueuedAt` would blame queue backlog on the handler.',
    skills: ['observability'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves. Read the code, trace the example in your head, and click the line that **causes** the bug. That is not always where the wrong value shows up.

Job systems fail quietly, so this skill matters: a missing \`await\` or a \`<\` instead of \`<=\` does not crash anything. It makes jobs run late, twice, or never.

### Worked example

\`\`\`js
function nextDelay(attempts, base, cap) {
  const exp = base * 2 ** attempts;
  return Math.min(cap, exp);
}
\`\`\`

Symptom: with \`base = 1000\`, the first retry waits 2000 ms. Trace it: after the first failure \`attempts\` is 1, so line 2 computes \`1000 * 2\`. The cap on line 3 is fine. The bug is the exponent on line 2: it should be \`attempts - 1\`.

### Common mistakes

- Clicking the line where the symptom appears (a \`return\`, a log) instead of where the wrong value was created.
- Stopping at the first suspicious line. Some items here need two lines that must trade places.
- Forgetting async: if a promise is not awaited, the line that "handles the error" never sees it.
`, [
  spotEx({
    slug: 'spot-lab-mutating-start', title: 'History that lies', difficulty: 1,
    prompt: 'The job store logs each job before and after `startJob`. The "before" snapshot already shows `status: "active"`, because the caller\'s original object was changed. Click the buggy line.',
    code: code`
      function startJob(job, now) {
        if (job.status !== 'queued') throw new Error('cannot start a ' + job.status + ' job');
        job.status = 'active';
        return { ...job, attempts: job.attempts + 1, startedAt: now };
      }`,
    bugLines: [3],
    hints: ['Which line writes to the object that was passed in?'],
    explanation: 'Line 3 mutates the input job. The status belongs in the returned copy: `return { ...job, status: "active", ... }`. Pure transitions keep history and logs truthful.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-lab-late-ack', title: 'A late ack deletes a redelivered job',
    prompt: 'A worker\'s lease on job 7 expired at t=30 s. At t=31 s the job was made available again, and at t=40 s the slow worker calls `ack(jobs, token, 40000)`. The ack returns `true` and deletes the job, so it is never retried. Click the line that must change.',
    code: code`
      function ack(jobs, token, now) {
        const job = jobs.find((j) => j.token === token);
        if (!job) return false;
        jobs.splice(jobs.indexOf(job), 1);
        return true;
      }`,
    bugLines: [3],
    hints: ['The token still matches. What else must be true for the ack to count?'],
    explanation: 'Line 3 only checks that the token exists. It must also refuse an expired lease: `if (!job || job.leaseUntil <= now) return false;`. Otherwise a worker that lost its claim can still delete the job.',
    skills: ['debugging', 'background-jobs'],
  }),
  spotEx({
    slug: 'spot-lab-exit-when-idle', title: 'The worker quits overnight', difficulty: 1,
    prompt: 'The worker runs fine during the day, but jobs enqueued in the morning are never processed. Logs show the worker process exited at 02:13, the first time the queue was empty. Click the buggy line.',
    code: code`
      async function pollLoop({ reserve, handle, sleep, isStopping }) {
        while (!isStopping()) {
          const job = await reserve();
          if (!job) return;
          await handle(job);
        }
      }`,
    bugLines: [4],
    hints: ['What should a worker do when the queue is empty?'],
    explanation: 'Line 4 returns when the queue is empty, ending the loop. An idle worker should `await sleep()` and `continue` polling until it is told to stop.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-uncapped-jitter', title: 'Six-day retry delays',
    prompt: '`fullJitter(20, 1000, 60000, 0.5)` returns about 262 million ms (three days), although the policy says delays are capped at 60 s. Click the buggy line.',
    code: code`
      function fullJitter(attempts, base, cap, rand) {
        const exp = base * 2 ** (attempts - 1);
        return Math.floor(rand * exp);
      }`,
    bugLines: [2],
    hints: ['Where is `cap` used?'],
    explanation: 'Line 2 never applies the cap, so the exponential keeps growing. It should be `Math.min(cap, base * 2 ** (attempts - 1))`, which keeps every jittered delay below the cap.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-lab-classification', title: 'Outages go straight to the DLQ',
    prompt: 'During a provider outage, jobs failing with HTTP 503 land in the dead-letter queue after one try, while jobs failing validation with HTTP 400 are retried five times. Click the buggy line.',
    code: code`
      function decide(job, err) {
        if (job.attempts >= job.maxAttempts) return 'dead';
        if (err.status >= 400 && err.status < 500) return 'retry';
        return 'dead';
      }`,
    bugLines: [3],
    hints: ['Which range of status codes is transient?'],
    explanation: 'Line 3 retries 4xx (client errors that will fail the same way again) and sends 5xx to the dead branch. Retry 429 and 5xx instead: `if (err.status === 429 || err.status >= 500) return "retry";`.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-lab-cron-and', title: 'Only on Friday the 13th',
    prompt: 'A job scheduled with `0 9 13 * 5` should run on every 13th and on every Friday, but it only runs when the 13th is a Friday. (`domStar` and `dowStar` say whether each field was `*`.) Click the buggy line.',
    code: code`
      function dayMatches(c, d) {
        const domOk = c.dom.has(d.getUTCDate());
        const dowOk = c.dow.has(d.getUTCDay());
        return domOk && dowOk;
      }`,
    bugLines: [4],
    hints: ['Cron combines the two day fields differently when both are restricted.'],
    explanation: 'Line 4 always uses AND. Standard cron uses OR when both day fields are restricted: `return !c.domStar && !c.dowStar ? domOk || dowOk : domOk && dowOk;`.',
    skills: ['debugging', 'background-jobs'],
  }),
  spotEx({
    slug: 'spot-lab-mark-before-publish', title: 'Events lost in a broker outage',
    prompt: 'During a 10-minute broker outage, every event the relay handled vanished: the outbox shows them as published, but no consumer received them. Click the two lines that must change.',
    code: code`
      async function relayRow(db, publish, row, workerId, now) {
        markPublished(db, [row.id], workerId, now);
        await publish(row);
      }`,
    bugLines: [2, 3],
    hints: ['What state is the row in if `publish` throws?', 'Two lines need to trade places.'],
    explanation: 'Line 2 marks the row published before line 3 has delivered it. When the publish throws, the row is already marked and never retried. Publishing first and marking after success keeps failed rows pending.',
    skills: ['debugging', 'consistency'],
  }),
  spotEx({
    slug: 'spot-lab-string-sort', title: 'A p95 smaller than the median',
    prompt: '`p95([90, 100, 5000, 110, 120])` returns `90`, the fastest run, instead of `5000`. Click the buggy line.',
    code: code`
      function p95(values) {
        const sorted = [...values].sort();
        const rank = Math.max(1, Math.ceil(0.95 * sorted.length));
        return sorted[rank - 1];
      }`,
    bugLines: [2],
    hints: ['How does `sort()` compare numbers when given no comparator?'],
    explanation: 'Line 2 sorts as strings, giving `[100, 110, 120, 5000, 90]`, so the last element is 90. A numeric comparator, `sort((a, b) => a - b)`, fixes it.',
    skills: ['debugging', 'observability'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the concepts

Matching asks you to pair each term with its meaning. It is quick, but it tests whether you can tell **neighboring** ideas apart: at-least-once versus exactly-once effect, backoff versus jitter, a lease versus a claim.

Work through the left column one item at a time. For each one, say the definition to yourself first, then find it on the right. If two right-hand options both seem to fit, name the difference between them before you choose.

### Worked example

Left: **Retry budget**. Right options include "Wait longer after each failure" and "Caps retries to a fraction of recent traffic".

Both are about retries, but backoff spaces out one job's retries in time, while a budget limits how many retries the whole system makes. A budget is what stops a full outage from doubling load, so it pairs with the second option.

### Common mistakes

- Matching by a shared keyword ("retry" appears in several options) instead of by meaning.
- Leaving the hardest pair for last and then taking whatever is left without checking it.
- Confusing a mechanism (lease) with the guarantee it provides (at-least-once delivery).
`, [
  matchEx({
    slug: 'match-lab-delivery', title: 'Delivery guarantees',
    prompt: 'Match each term with what it means for a job.',
    pairs: [
      ['At-most-once delivery', 'Deleted on pickup, so a crash loses the job'],
      ['At-least-once delivery', 'Kept until acked, so a crash causes a rerun'],
      ['Exactly-once effect', 'Reruns happen but idempotent handlers make them harmless'],
      ['Visibility timeout', 'How long a reserved job stays hidden from other workers'],
    ],
    explanation: 'Queues choose between losing work (at-most-once) and repeating it (at-least-once). Leases implement at-least-once; idempotent handlers turn it into an exactly-once effect.',
    skills: ['idempotency'],
  }),
  matchEx({
    slug: 'match-lab-failure-tools', title: 'Failure handling tools',
    prompt: 'Match each tool with its purpose.',
    pairs: [
      ['Exponential backoff', 'Wait longer after each failure'],
      ['Jitter', 'Randomize delays so retries do not arrive in waves'],
      ['Dead-letter queue', 'A parking place for jobs that cannot succeed'],
      ['Retry budget', 'Caps retries to a fraction of recent traffic'],
      ['Redrive', 'Moves fixed dead jobs back to the main queue'],
    ],
    explanation: 'Backoff and jitter shape when one job retries; a budget limits retries across the system; the DLQ and redrive handle jobs that retries cannot fix.',
  }),
  matchEx({
    slug: 'match-lab-cron', title: 'Cron syntax',
    prompt: 'Match each piece of cron syntax with its meaning.',
    pairs: [
      ['`*/10` in the minute field', 'Every tenth minute starting at 0'],
      ['`1-5` in the day-of-week field', 'Monday through Friday'],
      ['`@daily`', 'Midnight every day'],
      ['`0 */6 * * *`', 'At 00:00, 06:00, 12:00 and 18:00'],
    ],
    explanation: 'Steps start from the field minimum, ranges include both ends, `@daily` is shorthand for `0 0 * * *`, and `*/6` in the hour field gives four runs a day.',
  }),
  matchEx({
    slug: 'match-lab-outbox-obs', title: 'Outbox and observability terms',
    prompt: 'Match each term with its role.',
    pairs: [
      ['Outbox table', 'Events stored in the same transaction as the data'],
      ['Relay', 'Publishes pending outbox rows to the broker'],
      ['`claimed_until`', 'Lease deadline for a row a relay is working on'],
      ['Queue lag', 'Age of the oldest waiting job'],
      ['Heartbeat', 'Signal that a long-running job is still alive'],
    ],
    explanation: 'The outbox and relay replace a dual write; `claimed_until` lets several relays share work safely. Lag and heartbeats are the signals that show late work and dead workers.',
    skills: ['background-jobs'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Study a solution step by step

A worked example walks through a complete problem. At each checkpoint, **predict the next step before you reveal it**. Prediction turns reading into practice: you find out right away whether your mental model of queues, retries, schedules, and relays matches what actually happens.

### Worked example

Problem: a job with \`maxAttempts: 2\` fails twice. Where does it end up?

1. Start: attempts 0, queued. Predict: after the first start, attempts is 1, because attempts count on start.
2. First failure: 1 < 2, so it is scheduled with backoff. Predict: the second start makes attempts 2.
3. Second failure: 2 >= 2, so it moves to the dead-letter queue with its last error.

If you predicted "it retries a third time", you found the off-by-one in your model: \`maxAttempts\` counts total runs, not retries.

### Common mistakes

- Revealing the next step before committing to a prediction.
- Reading the final answer first, which removes the chance to discover a wrong assumption.
- Skipping arithmetic (sums of backoff delays, lease deadlines). The numbers are where the surprises are.
`, [
  stepsEx({
    slug: 'worked-lab-retry-to-dlq', title: 'From first failure to redrive',
    prompt: 'A `send-invoice` job has `maxAttempts: 3`, backoff `base 1000`, cap 60 s. The provider is down from t=0 to t=10 min. Predict each step.',
    steps: [
      { text: 'Try 1 starts at t=0 (attempts 1) and fails with 503. The policy classifies 503 as transient.',
        question: 'When is try 2?', options: ['t=1 s', 't=2 s', 't=0'], answer: 0 },
      { text: 'The first retry waits `base` = 1 s. Try 2 (attempts 2) fails at t=1 s.',
        question: 'When is try 3?', options: ['t=3 s (1 s + 2 s)', 't=2 s', 't=5 s'], answer: 0 },
      { text: 'The second wait is 2 s, so try 3 runs at t=3 s and fails. Attempts 3 >= maxAttempts 3.',
        question: 'What happens now?', options: ['The job goes to the DLQ with reason "exhausted"', 'It retries after 4 s', 'It is marked completed so the queue can move on to new jobs'], answer: 0 },
      { text: 'The job is dead after only 3 seconds of a 10-minute outage. After the provider recovers, an operator groups the DLQ by signature, finds "503 Service Unavailable" with reason exhausted, and redrives those jobs with attempts reset to 0. The lesson: size `maxAttempts` and the cap so the retry window covers typical outages.' },
    ],
    hints: ['Delays are `base * 2 ** (attempts - 1)`.'],
    explanation: 'Summing the delays shows the retry window (here about 3 s), which you compare with how long real outages last. A window that is too short floods the DLQ; redrive is the recovery path.',
    skills: ['reliability'],
  }),
  stepsEx({
    slug: 'worked-lab-fair-pool', title: 'A fair pool under one noisy tenant',
    prompt: 'A pool has `concurrency: 3` and `perKey: 2`. Tenant `acme` enqueues 100 export jobs, then `globex` enqueues 1. Predict how the pool behaves.',
    steps: [
      { text: 'The waiting list starts with acme-1 to acme-100, then globex-1. The pool scans from the front.',
        question: 'Which jobs start first?', options: ['acme-1, acme-2, then globex-1', 'acme-1, acme-2, acme-3', 'globex-1 alone'], answer: 0 },
      { text: 'acme reaches its per-key limit of 2, so the scan skips acme-3 to acme-100 and starts globex-1 in the third slot.',
        question: 'globex-1 finishes. What starts in its slot?', options: ['Nothing; acme is still at its limit of 2', 'acme-3', 'globex-1 again'], answer: 0 },
      { text: 'With two acme jobs running, acme is at its limit, and no other tenant is waiting, so one slot stays idle. When acme-1 finishes, acme-3 starts.',
        question: 'What trade-off does the per-key limit make here?', options: ['Fairness for other tenants at the cost of some idle capacity', 'More throughput for acme, since its jobs never have to wait for a slot', 'No trade-off'], answer: 0 },
      { text: 'Per-key limits protect small tenants from a noisy one, but can leave slots idle when only one tenant has work. Many systems raise `perKey` when the queue has a single active tenant, or use weighted round-robin instead.' },
    ],
    hints: ['A skipped job is not started even if a global slot is free.'],
    explanation: 'Tracing the scan shows both the benefit of skip-ahead (globex is not stuck behind 100 exports) and its cost (unused capacity when only acme has work).',
    skills: ['background-jobs'],
  }),
  stepsEx({
    slug: 'worked-lab-replicas', title: 'Two scheduler replicas and a restart',
    prompt: 'Schedulers A and B both run `billing` (`0 * * * *`, catch-up, maxCatchUp 3) and share a claims table. Predict each step.',
    steps: [
      { text: 'At 09:00:00 both tick. Each computes the run key `billing@2026-10-19T09:00:00.000Z`.',
        question: 'How many billing jobs are enqueued for 09:00?', options: ['One: whichever replica claims the key first', 'Two, one per replica, because each has its own clock', 'None'], answer: 0 },
      { text: 'A inserts the claim first; B\'s `INSERT OR IGNORE` changes nothing and it reads back owner A, so B does not enqueue. Then both replicas go down from 09:30 to 15:10 during a bad deploy.',
        question: 'Which runs does catch-up fire when A restarts at 15:10?', options: ['13:00, 14:00, 15:00', '10:00 through 15:00', 'Only 15:00'], answer: 0 },
      { text: 'Six runs (10:00 to 15:00) were missed; catch-up keeps the most recent 3. The 10:00 to 12:00 runs are skipped by policy.',
        question: 'What should the team do about 10:00 to 12:00 billing?', options: ['Backfill them deliberately, using the same run keys so nothing is billed twice', 'Ignore them', 'Raise maxCatchUp to 1000 permanently'], answer: 0 },
      { text: 'Because run keys are deterministic, a manual backfill of 10:00 to 12:00 is safe: any key that already exists is skipped. The cap protected the system from a burst, and the preview made the gap visible.' },
    ],
    hints: ['Claims are keyed by schedule and run time.'],
    explanation: 'Deterministic run keys make replicas, restarts, and backfills all safe for the same reason: a run can only be claimed once.',
    skills: ['idempotency'],
  }),
  stepsEx({
    slug: 'worked-lab-outbox-outage', title: 'The outbox during a broker outage',
    prompt: 'Orders keep arriving while the message broker is down for 20 minutes. Follow the outbox and relay.',
    steps: [
      { text: 'Each order request inserts the order and its outbox row in one transaction. The broker is not involved.',
        question: 'Do order requests fail during the outage?', options: ['No; they only touch the database', 'Yes, every one', 'Only half of them, the ones that hit the broker'], answer: 0 },
      { text: 'Requests succeed. The relay claims rows, and every publish fails: it records `attempts + 1` and `last_error`, releases the claim, and blocks that aggregate for the rest of the batch. Outbox depth grows to 4,800.',
        question: 'Which alert should fire?', options: ['Oldest unpublished outbox row age (lag) is rising', 'Order error rate', 'CPU usage'], answer: 0 },
      { text: 'Lag on the outbox grows steadily, so the lag alert fires even though no request failed. When the broker returns, the relay claims rows in `id` order again.',
        question: 'Will `order.paid` for order 12 be published before its `order.placed`?', options: ['No; rows are claimed in id order and a failed earlier row blocks later ones', 'Possibly; order is random', 'Yes, always'], answer: 0 },
      { text: 'The backlog drains oldest first with per-aggregate order preserved. Some events may be published twice (a relay crashed mid-batch), so consumers deduplicate by event id. Later, `pruneOutbox` deletes published rows past the retention window.' },
    ],
    hints: ['The request path never talks to the broker.'],
    explanation: 'The outbox turns a broker outage from failed requests into a delayed, ordered backlog that drains on recovery. Observability (outbox lag) is what makes that delay visible.',
    skills: ['consistency'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
