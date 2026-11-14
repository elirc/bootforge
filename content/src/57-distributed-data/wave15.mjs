// Wave 15 (c17a): the core shape, retrievals, new formats and senior-delta items for Distributed Data & Workflows.
// Every teaching lesson gets: one quiz (retrieval), 1–2 core code items, a core explain-back, and either its worked
// example or a new-format item (branch, estimate, diagram); one new-format item per module is core. Each key idea
// gets an "upgrade this answer" item built from its senior line. Lessons whose mechanism an earlier course owns open
// with a retrieve() item and a two-sentence recap. The practice lab keeps its recall deck and worked examples.
import { quiz, fnEx, estimateEx, branchEx, retrieve } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { explain, upgrade, shape } from './_w15.mjs';
import { S, sol } from './_dd.mjs';

const I = (m, slug) => `distributed-data/${m}/${slug}`;

// ---------- isolation-locking ----------

const isolationLocking = {
  lessons: {
    'isolation-anomalies': {
      recap: '**Retrieve from courses 11 and 21.** A transaction makes its statements all-or-nothing ([Transactions](/lesson/sql-advanced/transactions-upserts/transactions)), and constraints reject bad rows even under concurrency ([Constraints and integrity](/lesson/sql-data/mutations-and-modeling/constraints-and-integrity)). Neither stops two transactions from reading the same rows and deciding on stale values, which is what this lesson names.',
      first: [
        retrieve('sql-advanced/transactions-upserts/short-atomic-transactions', quiz({
          slug: 'retrieve-transaction-guarantee',
          title: 'What a transaction guarantees',
          prompt: 'From course 21: two requests each run `SELECT stock FROM products WHERE id = 7` (both see 10), then `UPDATE products SET stock = 9 WHERE id = 7`, each inside `BEGIN … COMMIT` at READ COMMITTED. What does the transaction give you here?',
          options: [
            'The second request blocks on its SELECT until the first one has committed',
            'Both decrements are applied in commit order, so the stock ends at 8',
            'Each request is all-or-nothing, yet both read 10 and both write 9',
            'The database spots the conflict and aborts the second COMMIT',
          ],
          answer: 2,
          hints: ['Atomicity is about one transaction\'s own statements. Does it say anything about what another transaction read?'],
          explanation: 'A transaction makes its own statements commit or roll back together. At READ COMMITTED a plain SELECT takes no lock, so both read 10 and both write 9: one sale is lost. Plain reads never block, and nothing merges or aborts at this level.',
        })),
        retrieve('sql-data/mutations-and-modeling/constraints-guard-integrity', quiz({
          slug: 'retrieve-constraint-not-check',
          title: 'Constraint or check in code',
          prompt: 'From course 11: a signup handler runs `SELECT 1 FROM users WHERE email = ?` and inserts only when no row comes back. Under load, duplicate accounts appear. What is the race-free fix?',
          options: [
            'Run the SELECT and the INSERT inside one transaction at the default level',
            'Add a UNIQUE index on email and map its violation to a 409',
            'Retry the SELECT a second time just before the INSERT runs',
            'Cache recent emails in memory and reject any repeat within a minute',
          ],
          answer: 1,
          hints: ['Which option still works when two requests run the check at the same instant?'],
          explanation: 'Two requests can both run the SELECT before either inserts, so any check in code races. A UNIQUE index makes the second INSERT fail inside the database, and the handler maps that error to 409. A transaction at READ COMMITTED does not lock rows that do not exist yet.',
        })),
      ],
      add: [
        explain({
          slug: 'explain-isolation-fix',
          title: 'Explain: why "check, then write" breaks inside transactions',
          prompt: 'In 2–3 sentences, explain why two concurrent "check, then write" transactions can break an invariant even though each runs in a transaction, and name the fixes in order of preference.',
          solution: 'At READ COMMITTED both read the same old value, decide, and write, so one update is lost; when they write different rows the result is write skew, which snapshot isolation allows too. Prefer a constraint or an atomic UPDATE, then FOR UPDATE on the rows the decision read, then SERIALIZABLE with a retry loop.',
          rubric: [
            ['anomaly', 'Names the anomaly (lost update or write skew) and why the transaction alone does not prevent it.'],
            ['fixes', 'Gives the fixes in order: constraint or atomic update, lock what you read, SERIALIZABLE plus retry.'],
            ['why', 'Says read-modify-write races are the most common data corruption in CRUD apps, so the fix is chosen deliberately.'],
          ],
          hints: ['What did each transaction read, and what did it write?'],
          explanation: 'Naming the anomaly first and then the cheapest fix that makes it impossible is the answer shape interviewers listen for.',
          skills: ['isolation-levels'],
        }),
        upgrade({
          slug: 'upgrade-anomaly-fix',
          ideaId: I('isolation-locking', 'anomaly-to-fix'),
          title: 'the last seat',
          question: 'Two users try to book the last seat for a concert at the same moment. How do you stop a double booking?',
          mid: 'I would put the availability check and the insert in one transaction and add a unique constraint on (event_id, seat_no), so the second insert fails and we return a 409 to that user.',
          solution: 'The race is a lost update on the seat: both requests read "free" before either writes. A unique constraint on (event_id, seat_no) makes the double booking impossible and costs no extra locking; the loser gets a 409. I would not add FOR UPDATE or SERIALIZABLE on top, because they only add contention on a hot event. If seats were a count instead of rows, I would use UPDATE … SET remaining = remaining - 1 WHERE remaining > 0, which serializes buyers on one row: that row is the hot spot to watch when the sale opens.',
        }),
      ],
      core: ['quiz-doctors', 'worked-doctors', 'retry-serializable', 'output-doctors-snapshot', 'explain-isolation-fix'],
    },
    'locks-deadlocks': {
      add: [
        branchEx({
          slug: 'branch-deadlock-alerts',
          title: 'Debugging session: transfers that deadlock',
          prompt: 'Since the payday promotion, **about 2% of `POST /transfers` requests fail** with `ERROR: deadlock detected` (SQLSTATE 40P01). Everything else is healthy.',
          resolution: 'Rows are now locked in one fixed order (lowest account id first) on every path, the deadlock victim is retried as a whole transaction, and a retry counter with an alert makes a new code path that breaks the order visible within a day.',
          steps: [
            { text: 'The errors started with the promotion, when transfer volume tripled.', question: 'What do you look at first?', options: [
              { text: 'The deadlock entries in the Postgres log for those requests', correct: true, result: 'Each entry shows two transactions: one holds the row lock on account 17 and waits for 42, the other holds 42 and waits for 17.' },
              { text: 'Raise `deadlock_timeout` so Postgres waits longer before it checks', result: 'Deadlocks still happen; Postgres only checks later, so the failing requests now also hang for longer first.' },
              { text: 'Add two more API servers to absorb the extra volume', result: 'More transfers run at once, and the deadlock rate climbs to 3%.' },
            ] },
            { text: 'The handler runs `UPDATE accounts … WHERE id = $from`, then `UPDATE accounts … WHERE id = $to`. A transfer 17→42 and a transfer 42→17 run at the same moment.', question: 'Which change removes the cycle?', options: [
              { text: 'Switch the transaction to SERIALIZABLE isolation', result: 'The deadlocks become serialization failures, and with no retry loop the same 2% still fail.' },
              { text: 'Lock both rows in id order first (`… WHERE id IN ($a, $b) ORDER BY id FOR UPDATE`)', correct: true, result: 'Opposite transfers now queue on the lower id. A load test at three times the promotion volume shows no deadlocks.' },
              { text: 'Drop the transaction and run the two updates as autocommit statements', result: 'No deadlocks, but a crash between the two updates creates or destroys money, and the ledger stops balancing.' },
            ] },
            { text: 'The ordering fix ships. A few 40P01 errors still appear at night, from a batch job that walks accounts in a different order.', question: 'What do you do about the rest?', options: [
              { text: 'Retry the failed statement only, inside the same transaction', result: 'Postgres has already rolled the transaction back; the retry applies half a transfer on a fresh one.' },
              { text: 'Ignore them: three a night is noise', result: 'The batch silently skips three accounts a night, and reconciliation finds the gap a week later.' },
              { text: 'Retry the victim transaction from the start and count retries with an alert', correct: true, result: 'The batch retries its one victim per night; the counter sits at 3 and would page if it climbed.' },
            ] },
          ],
          explanation: 'A deadlock is a cycle in the wait-for graph. Ordering removes the cycle; retrying the whole victim transaction absorbs the cases ordering misses; the metric is how you notice when a new path breaks the order.',
          skills: ['db-locking', 'debugging'],
        }),
        explain({
          slug: 'explain-lock-order',
          title: 'Explain: how transfers deadlock',
          prompt: 'In 2–3 sentences, explain how two money transfers can deadlock and the two rules that prevent and absorb it.',
          solution: 'A transfer A→B locks A and waits for B while a transfer B→A holds B and waits for A: a cycle, so the database kills one as the victim. Lock rows in one fixed order (lowest id first) so no cycle can form, and retry the victim\'s whole transaction, counting retries so a path that breaks the order shows up.',
          rubric: [
            ['cycle', 'Describes the opposite lock orders that form a cycle, and the database aborting one transaction as the victim.'],
            ['rules', 'Gives both rules: lock in a fixed order, and retry the whole victim transaction.'],
            ['why', 'Says transfers and multi-row updates deadlock under load, so the retry is watched with a metric.'],
          ],
          hints: ['Draw who holds which row and who is waiting for which.'],
          explanation: 'Ordering is prevention and retrying is recovery; a senior answer gives both and says how production would show a regression.',
          skills: ['db-locking'],
        }),
        upgrade({
          slug: 'upgrade-lock-ordering',
          ideaId: I('isolation-locking', 'lock-ordering'),
          title: 'deadlocked transfers',
          question: 'Your transfer endpoint sometimes fails with a deadlock error. What do you do?',
          mid: 'Deadlocks happen when two transactions lock the same rows in opposite orders. I would always lock the two accounts in id order, and retry the transaction when the database still picks it as the victim.',
          solution: 'Deadlocks come from two transactions locking the same rows in opposite orders, so I lock both accounts in id order and retry a victim transaction from the start. First I would confirm the cycle from the Postgres deadlock log, which prints both statements and the locks they held. Then I add a metric for 40P01 retries per endpoint with an alert, so a new code path that locks in a different order shows up within a day instead of as rare user errors.',
        }),
        upgrade({
          slug: 'upgrade-constraints',
          ideaId: I('isolation-locking', 'constraints-beat-checks'),
          title: 'unique and capped',
          question: 'How do you make sure usernames stay unique, and that a free account has at most 3 active projects?',
          mid: 'I would not rely on a check in code, since two requests can both pass it. A UNIQUE index on lower(username) does it, and I map the unique-violation error to a 409 for the client.',
          solution: 'Usernames: a UNIQUE index on lower(username), with the violation mapped to a 409, because a check in code races. The project cap cannot be a plain constraint because it spans rows, so I would lock the account row (SELECT … FOR UPDATE) before counting, or keep an active_projects counter on the account with CHECK (active_projects <= 3) updated in the same transaction. Rules that cross services, such as "a refund never exceeds the charge", are enforced by the owning service and checked by a reconciliation job.',
        }),
      ],
      core: ['quiz-skip-locked', 'worked-transfer-deadlock', 'transfer-ordered', 'branch-deadlock-alerts', 'explain-lock-order'],
    },
  },
};

// ---------- replication-failover ----------

function readTarget(req, policies, now) {
  const policy = policies[req.endpoint] ?? 'replica';
  if (policy === 'primary') return 'primary';
  if (typeof policy === 'object' && req.lastWriteAt !== null && now - req.lastWriteAt < policy.pinMs) return 'primary';
  return 'replica';
}

const POLICIES = { '/me/profile': { pinMs: 2000 }, '/me/settings': { pinMs: 2000 }, '/checkout/total': 'primary', '/users/:id': 'replica' };

const replicationFailover = {
  lessons: {
    'quorums-repair': {
      add: [
        fnEx({
          slug: 'read-target',
          title: 'Route reads for read-your-writes',
          prompt:
            'Export `readTarget(req, policies, now)`, the per-endpoint read routing from the "Replica lag" section. `req` is `{ endpoint, lastWriteAt }` (`lastWriteAt` is the time of this user\'s last write in ms, or `null`); `policies` maps an endpoint to `\'primary\'`, `\'replica\'` or `{ pinMs }`; `now` is the current time in ms.\n\n' +
            '- `\'primary\'` → always `\'primary\'`.\n- `{ pinMs }` → `\'primary\'` while the user wrote **less than** `pinMs` ago, else `\'replica\'`.\n- `\'replica\'`, or an endpoint missing from `policies` → `\'replica\'`.',
          fn: 'readTarget',
          cases: [
            [{ endpoint: '/me/profile', lastWriteAt: 10_000 }, POLICIES, 10_500],
            [{ endpoint: '/me/profile', lastWriteAt: 10_000 }, POLICIES, 11_999],
            [{ endpoint: '/me/profile', lastWriteAt: 10_000 }, POLICIES, 12_000],
            [{ endpoint: '/me/settings', lastWriteAt: null }, POLICIES, 5_000],
            [{ endpoint: '/checkout/total', lastWriteAt: null }, POLICIES, 5_000],
            [{ endpoint: '/users/:id', lastWriteAt: 4_999 }, POLICIES, 5_000],
            [{ endpoint: '/search', lastWriteAt: 4_999 }, POLICIES, 5_000],
          ].map((args) => ({ args, expect: readTarget(...args) })),
          starter: S('readTarget(req, policies, now)'),
          solution: sol(readTarget),
          hints: ['Look the policy up first and default to `\'replica\'`.', 'The pin is open while `now - lastWriteAt < pinMs`; a user who never wrote has nothing to see.'],
          explanation: 'Only the endpoints that show a user their own data pay for read-your-writes, and only for a window sized from the measured lag. Public pages keep reading replicas, and the checkout total, where a stale read costs money, always reads the primary.',
          skills: ['replication', 'consistency-models'],
        }),
        estimateEx({
          slug: 'est-ryw-primary-load',
          title: 'Estimate: the cost of pinning reads',
          prompt: 'Profile saves arrive at **300 writes/s**. Replica lag p99 is 1 s, so each writer\'s reads go to the primary for **2 s** after a save. In that window a writer reloads about **2 times**. **Estimate the extra reads per second the primary serves because of pinning.**',
          unit: 'reads/s',
          answer: 600,
          chain: '- At any moment, the writers of the last 2 s are pinned.\n- Each save brings about 2 pinned reads: 300 writes/s × 2 reads = 600 reads/s.',
          decides: 'About 600 reads/s is small next to what the replicas serve, so per-user pinning is cheap here and global strong reads are not needed.',
          skills: ['replication', 'estimation'],
        }),
        explain({
          slug: 'explain-replica-lag',
          title: 'Explain: the edit that disappears',
          prompt: 'In 2–3 sentences, explain why a user can save a change and then not see it, and how to route reads so they always see their own writes.',
          solution: 'With asynchronous replication a replica applies the write milliseconds to seconds later, so a read routed there right after the save shows the old row. Route that user\'s reads to the primary for a window longer than the measured lag, or to a replica past the write\'s position, only on endpoints that show their own data.',
          rubric: [
            ['lag', 'Says asynchronous replicas apply writes later, so a read routed there right after the save is stale.'],
            ['routing', 'Routes that user\'s reads to the primary for a window longer than the lag (or to a caught-up replica), per endpoint.'],
            ['why', 'Says "I saved it and it disappeared" is replica lag, the consistency bug users actually report.'],
          ],
          hints: ['Which machine answered the reload?'],
          explanation: 'The fix is narrow on purpose: one user, a few endpoints, a window sized from a measured number.',
          skills: ['replication'],
        }),
        upgrade({
          slug: 'upgrade-replica-lag',
          ideaId: I('replication-failover', 'replica-lag-read-your-writes'),
          title: 'the profile that reverts',
          question: 'Users say they edit their profile and the old value comes back on reload. Why, and what do you do?',
          mid: 'That is replica lag: the reload goes to an asynchronous replica that has not applied the write yet. I would send each user\'s reads to the primary for a few seconds after they write.',
          solution: 'It is replica lag: the reload hits an asynchronous replica that has not applied the save. I would measure the lag (p99 about 1 s here) and pin for twice that, about 2 s, and only on endpoints that show the user\'s own data, such as profile and settings; the public profile and feeds stay on replicas. At 300 writes/s that adds roughly 600 reads/s to the primary, which it can take. If lag spikes past the window, the fallback is to wait for the write\'s log position instead.',
        }),
        upgrade({
          slug: 'upgrade-quorum-overlap',
          ideaId: I('replication-failover', 'quorum-overlap'),
          title: 'N = 3, W = 2, R = 2',
          question: 'With N = 3, W = 2, R = 2, are reads always up to date?',
          mid: 'In the normal case, yes: R + W > N means every read set overlaps every write set, so at least one replica I read has the latest version, and I return the highest version among the replies.',
          solution: 'R + W > N means every read set overlaps every successful write set, so the newest acknowledged version is among the replies. Overlap is not linearizability, though: a write still in flight can be seen by one reader and missed by the next, and concurrent writes need versions or a merge rule. With sloppy quorums, when home replicas are down the write lands on stand-ins with hinted handoff, so a read can miss it entirely until the hints are delivered: you trade the overlap guarantee for write availability.',
        }),
      ],
      core: ['quiz-quorum-overlap', 'worked-stale-read', 'read-target', 'est-ryw-primary-load', 'explain-replica-lag'],
    },
    'failover-fencing': {
      add: [
        explain({
          slug: 'explain-fencing',
          title: 'Explain: why a lease needs a fencing token',
          prompt: 'In 2–3 sentences, explain why a lease alone does not prevent split brain, and what a fencing token adds.',
          solution: 'A paused or partitioned leader can wake after its lease expired and still believe it holds it, so two nodes write. Each new lease carries a higher token, and storage rejects any write whose token is lower than the highest it has seen, so the stale leader\'s writes fail loudly instead of silently corrupting data.',
          rubric: [
            ['stale-leader', 'Explains that a paused or partitioned holder can keep acting after its lease expired.'],
            ['token', 'Says each lease gets a higher token and storage rejects writes with an older token.'],
            ['why', 'Says split brain corrupts data silently, so the check must sit where the data is written.'],
          ],
          hints: ['Who checks the token: the node or the storage?'],
          explanation: 'The lease decides who should act; the token, checked by storage, stops whoever should not.',
          skills: ['replication', 'reliability'],
        }),
        upgrade({
          slug: 'upgrade-fencing',
          ideaId: I('replication-failover', 'fencing-tokens'),
          title: 'one billing runner',
          question: 'Your nightly billing job must run on one node at a time, so it takes a lease. What can still go wrong?',
          mid: 'If the node pauses, for example in a long GC, its lease can expire and another node takes over, so both run. I would add a fencing token: each lease gets a higher number and the database rejects writes with an older token.',
          solution: 'A paused node can outlive its lease and run alongside the new holder, so each lease carries a higher fencing token and the database rejects writes with an older one. The same rule applies everywhere we elect a single runner: queue job claims carry the lease token in UPDATE … WHERE token = ?, the cron leader passes its token to every write, and an old primary after failover is fenced by revoking its access. I would also make billing writes idempotent per invoice, so a doubled run is harmless.',
        }),
      ],
      core: ['quiz-fencing', 'worked-failover-timeline', 'fenced-store', 'spot-promote-priority', 'explain-fencing'],
    },
  },
};

// ---------- consistency ----------

const consistency = {
  lessons: {
    'session-guarantees': {
      add: [
        explain({
          slug: 'explain-ryw',
          title: 'Explain: read-your-writes',
          prompt: 'In 2–3 sentences, explain read-your-writes and why it is usually the consistency a user complaint actually needs.',
          solution: 'Read-your-writes promises that a user sees their own changes on later reads, even if other users see them a little later. The session keeps the log position of its last write and reads only from replicas that have applied it, or the primary, which fixes "my edit vanished" far more cheaply than strong reads for everyone.',
          rubric: [
            ['definition', 'Defines read-your-writes as a per-session promise about the user\'s own writes.'],
            ['mechanism', 'Describes the session token (last write position) and routing to a caught-up replica or the primary.'],
            ['why', 'Says it is far cheaper than global strong consistency and fixes the complaint users actually make.'],
          ],
          hints: ['Whose writes does the user need to see immediately?'],
          explanation: 'Most "the data is wrong" complaints are one user missing their own change. A session guarantee fixes exactly that.',
          skills: ['consistency-models'],
        }),
        upgrade({
          slug: 'upgrade-ryw',
          ideaId: I('consistency', 'read-your-writes-as-ux'),
          title: 'the missing comment',
          question: 'After posting a comment, a user sometimes does not see it in the thread. Fix it without making everything strongly consistent.',
          mid: 'I would give the session a token holding the log position (LSN) of the user\'s last write, and read from a replica only if it has applied that LSN, otherwise from the primary.',
          solution: 'The session carries the LSN of the user\'s last write, and reads go to a replica only once it has applied that LSN, else to the primary. On the client I would also insert the comment into the thread optimistically from the POST response, keyed by its id, and reconcile when the next fetch returns it, so it appears instantly. The LSN token covers the reload and a second tab, where the optimistic copy is gone.',
        }),
      ],
      core: ['quiz-linearizable-vs-serializable', 'worked-lsn-token', 'pick-replica', 'spot-write-lsn-only', 'explain-ryw'],
    },
    'cap-pacelc-clocks': {
      add: [
        estimateEx({
          slug: 'est-majority-read',
          title: 'Estimate: a majority-quorum read across regions',
          prompt: 'A database keeps one replica in each of three regions. From **us-east**, the round trip to **us-west is 70 ms** and to **eu-west is 80 ms**; a local read takes 1 ms. A majority-quorum read from us-east needs 2 of the 3 replicas to answer. **Estimate its latency in milliseconds.**',
          unit: 'ms',
          answer: 70,
          tolerance: { factor: 2 },
          chain: '- A majority of 3 is 2: the local replica plus the nearest other one.\n- The local answer arrives in 1 ms; the read waits for us-west at 70 ms.\n- The slower eu-west reply is not needed, so the read takes about 70 ms.',
          decides: 'About 70 ms per read is fine for a balance or stock check at checkout but far too slow for a feed that makes 20 reads, so only money and uniqueness reads pay for majority reads.',
          skills: ['consistency-models', 'estimation'],
        }),
        explain({
          slug: 'explain-per-op',
          title: 'Explain: consistency per operation',
          prompt: 'In 2–3 sentences, explain why you choose consistency per operation instead of calling the whole system CP or AP, with one example of each.',
          solution: 'CAP only bites during a partition, and each operation pays a different price for being wrong. Checkout\'s stock decrement and unique usernames stay consistent and refuse writes on the minority side, while the feed or a like counter stays available and merges later. A blanket answer down-levels because it ignores that.',
          rubric: [
            ['framing', 'Says the choice matters during a partition (and latency otherwise), per operation.'],
            ['examples', 'Gives a strong operation (money, stock, uniqueness) and an available one (feed, counter, cart).'],
            ['why', 'Says a blanket "CP" or "AP" for the whole system is the answer that down-levels.'],
          ],
          hints: ['Which operation costs money when it is wrong for a minute?'],
          explanation: 'Interviewers ask "CP or AP?" to see whether you break the system into operations. The answer is a short table, not a label.',
          skills: ['consistency-models'],
        }),
        upgrade({
          slug: 'upgrade-per-operation',
          ideaId: I('consistency', 'consistency-per-operation'),
          title: 'CP or AP?',
          question: 'Is your design CP or AP?',
          mid: 'It depends on the operation. Checkout must be consistent, so it refuses writes if it cannot reach the primary; the product catalog can be served stale from replicas and caches.',
          solution: 'Per operation, as a table: checkout stock and payments strong (majority writes, about 70 ms cross-region); username uniqueness strong; the cart available and merged by union; the feed and like counts eventual, with seconds of staleness. The strong rows pay a cross-region round trip on every write, so I keep them to the few operations where being wrong costs money, and everything else stays fast and available during a partition.',
        }),
        upgrade({
          slug: 'upgrade-clocks',
          ideaId: I('consistency', 'clocks-are-not-order'),
          title: 'offline edits',
          question: 'Two devices edit the same note while offline. How do you merge the edits when they sync?',
          mid: 'Device clocks drift, so I would not use last-write-wins on timestamps. Each note gets a version counter, or a hybrid logical clock, and concurrent edits are detected and shown to the user to merge.',
          solution: 'Device clocks drift, so ordering comes from versions (or a hybrid logical clock), never timestamps, and concurrent edits are detected and shown to the user to merge. Skew also bites elsewhere in this design: the "edits after midnight count toward tomorrow\'s streak" cutoff and share-link expiry both use time. I would take time from the server at sync, never from the device, and give expiry a small tolerance window.',
        }),
      ],
      core: ['quiz-cap-when', 'worked-per-operation', 'op-policy', 'est-majority-read', 'explain-per-op'],
    },
  },
};

// ---------- delivery-sagas ----------

const deliverySagas = {
  lessons: {
    'end-to-end-semantics': {
      recap: '**Retrieve from course 40.** Queues deliver at least once, so every handler dedupes on a stable key or makes its effect conditional ([Idempotent handlers](/lesson/background-jobs/retries-failures/idempotent-handlers)). This lesson follows that rule across a whole chain of hops.',
      first: [
        retrieve('background-jobs/retries-failures/idempotent-handlers', quiz({
          slug: 'retrieve-idempotent-handler',
          title: 'The redelivered email job',
          prompt: 'From course 40: a `send-welcome-email` job is redelivered because the worker crashed right after the send, before it acknowledged the job. What makes the handler safe to run twice?',
          options: [
            'Record the job\'s key after sending and skip keys already recorded',
            'Lower the visibility timeout so the redelivery arrives sooner',
            'Catch every error inside the handler so the job is never retried',
            'Run a single worker thread so that two jobs never overlap in time',
          ],
          answer: 0,
          hints: ['The second run happens after the first one finished. What would let it notice?'],
          explanation: 'At-least-once delivery means the same job can run twice, even sequentially. A dedupe record keyed by the job (or user) lets the second run skip; a crash between send and record can still repeat one email, which a welcome email can tolerate. Timeouts, swallowed errors and single threads do not stop a redelivery.',
        })),
      ],
      add: [
        diagramEx({
          slug: 'diagram-receipt-pipeline',
          title: 'Draw: one receipt per order',
          difficulty: 2,
          prompt: 'Checkout saves the order and must send **one receipt email per order**. The queue delivers at least once, the email provider is slow and sometimes down, and checkout must never wait for it. No event may exist for an order that was not saved. Draw the flow with the parts below (not every part belongs).',
          parts: [['web', 'client', 'Web app'], ['checkout', 'service', 'Checkout API'], ['orders', 'db', 'Orders DB'], ['events', 'queue', 'Order events'],
            ['mailer', 'worker', 'Receipt worker'], ['sent', 'db', 'Sent receipts (dedupe)'], ['email', 'third-party', 'Email provider'], ['cache', 'cache', 'Session cache']],
          constraints: [
            { rule: 'edge', from: 'checkout', to: 'orders', mode: 'sync', label: 'Checkout saves the order' },
            { rule: 'before', from: 'checkout', first: 'orders', then: 'events', label: 'The order is saved before its event is published' },
            { rule: 'noPath', from: 'checkout', to: 'email', mode: 'sync', label: 'Checkout never waits on the email provider' },
            { rule: 'edge', from: 'mailer', to: 'sent', label: 'The worker records each order\'s receipt in the dedupe table' },
            { rule: 'path', from: 'events', to: 'email', label: 'The receipt still reaches the email provider' },
            { rule: 'absent', node: 'cache', label: 'No cache belongs on this write path' },
            { rule: 'acyclicSync' },
          ],
          reference: { elements: ['web', 'checkout', 'orders', 'events', 'mailer', 'sent', 'email'], flows: [
            ['web', 'checkout', 'sync', 'POST /orders'], ['checkout', 'orders', 'sync', 'insert order + outbox row'], ['orders', 'events', 'async', 'relay publishes'],
            ['events', 'mailer', 'async', 'consume'], ['mailer', 'sent', 'sync', 'claim order id'], ['mailer', 'email', 'sync', 'send receipt']] },
          explanation: 'The outbox row commits with the order, so an event exists only for a saved order. The worker owns the slow provider call and dedupes by order id, so a redelivered event does not send a second receipt (a crash between send and record can still repeat one, which a reconciliation job catches).',
          skills: ['delivery-semantics', 'system-design'],
        }),
        explain({
          slug: 'explain-effectively-once',
          title: 'Explain: what "exactly once" can mean',
          prompt: 'In 2–3 sentences, explain what "exactly once" can honestly mean in a pipeline that charges a card, and where the deduplication must live.',
          solution: 'Delivery cannot be exactly once, but effects can: every hop retries, so delivery is at least once, and the receiver of each side effect dedupes on a stable key, such as an idempotency key on the charge. Recording before sending can lose a message and sending before recording can duplicate it, so you choose which risk to accept.',
          rubric: [
            ['effects', 'Says delivery is at least once and only the effect can be made once, by idempotent receivers.'],
            ['where', 'Puts the dedupe at the receiver of each side effect (e.g. an idempotency key on the charge).'],
            ['why', 'Says record-then-send risks loss and send-then-record risks a duplicate, so the order is a business choice.'],
          ],
          hints: ['Which hop leaves the system you control?'],
          explanation: 'This is the most probed senior follow-up. The honest answer names the hop, the key and the remaining window.',
          skills: ['delivery-semantics'],
        }),
        upgrade({
          slug: 'upgrade-exactly-once',
          ideaId: I('delivery-sagas', 'exactly-once-is-dedupe'),
          title: 'one welcome email',
          question: 'Can you guarantee each new customer gets exactly one welcome email?',
          mid: 'Delivery is at least once, so the handler dedupes: after a successful send it records email:<userId>, and it skips the job when that key already exists. That gives effectively-once in normal operation.',
          solution: 'Delivery is at least once, so the handler records email:<userId> after a successful send and skips keys it has seen. A crash between send and record can still duplicate one email; for a welcome email that is the right side to err on (a duplicate is harmless, a missing one costs activation), so I keep send-then-record and pass the job id as the provider\'s idempotency key where it supports one. A nightly reconciliation compares signups with the sent table and re-sends any that are missing.',
        }),
        upgrade({
          slug: 'upgrade-order-per-key',
          ideaId: I('delivery-sagas', 'order-per-key-only'),
          title: 'out-of-order status events',
          question: 'Order status events sometimes reach the search indexer out of order. What do you do?',
          mid: 'The broker only orders events within a partition, so I would partition by order id. Then all events for one order arrive in order at one consumer.',
          solution: 'Ordering only holds per partition, so I partition by order id. That still breaks on retries, re-partitioning and replays, so each event carries the order\'s version and the indexer applies it only if the version is newer than the stored one (UPDATE … WHERE version < ?); an older event is dropped and counted as stale. The consumer is then correct even when ordering fails.',
        }),
      ],
      core: ['quiz-exactly-once-effects', 'crash-matrix', 'keyed-processor', 'diagram-receipt-pipeline', 'explain-effectively-once'],
    },
    'sagas-2pc': {
      recap: '**Retrieve from course 40.** An outbox relay publishes at least once, so every saga step that consumes its events dedupes on the saga or order id ([The transactional outbox](/lesson/background-jobs/outbox-observability/transactional-outbox)). Here the question is what to undo when a later step fails.',
      first: [
        retrieve('background-jobs/outbox-observability/relay-is-at-least-once', quiz({
          slug: 'retrieve-relay-at-least-once',
          title: 'The relay that crashed',
          prompt: 'From course 40: the order service writes an outbox row with each order, and a relay publishes the rows. The relay crashed after publishing `OrderPlaced` for order 81 but before marking the row sent. What happens next?',
          options: [
            'The event is lost, because the outbox row was already read',
            'The broker rejects the second copy because its body is identical',
            'It publishes again, so the payment step dedupes on order id',
            'The order transaction rolls back, because the publish failed after commit',
          ],
          answer: 2,
          hints: ['After a restart, what does the relay see in the outbox table?'],
          explanation: 'The row is still unmarked, so the restarted relay publishes it again: the outbox removes lost events, not duplicates. The order committed long ago and stays; brokers do not compare bodies. Every consumer, including the saga\'s payment step, dedupes on the order id.',
        })),
      ],
      add: [
        explain({
          slug: 'explain-saga',
          title: 'Explain: a saga instead of 2PC',
          prompt: 'In 2–3 sentences, explain how a saga keeps a multi-service checkout consistent and why web stacks usually choose it over two-phase commit.',
          solution: 'A saga runs each step as a local transaction and, when a later step fails, runs compensating actions in reverse order (refund, release stock) back from the pivot step that cannot be undone. 2PC holds locks across services and blocks if the coordinator dies, and most HTTP services cannot take part.',
          rubric: [
            ['saga', 'Describes local transactions with compensations run in reverse order.'],
            ['pivot', 'Names the pivot: steps after it only retry forward.'],
            ['why', 'Says 2PC blocks when the coordinator fails and does not fit HTTP services, so it is rare in web stacks.'],
          ],
          hints: ['What happens to locks in 2PC when the coordinator crashes?'],
          explanation: 'Multi-service checkouts need one or the other; knowing why the saga wins, and where its pivot is, is the interview answer.',
          skills: ['sagas'],
        }),
        upgrade({
          slug: 'upgrade-sagas',
          ideaId: I('delivery-sagas', 'sagas-with-compensation'),
          title: 'the checkout saga',
          question: 'Checkout reserves stock, charges the card and emails a receipt, across three services. How do you keep it consistent?',
          mid: 'A saga: reserve stock, charge, then email. If the charge fails, compensate by releasing the stock. Each step is idempotent on the order id, so retries are safe.',
          solution: 'A saga, idempotent on the order id: reserve, charge, email, releasing the stock if the charge fails. The charge is the pivot, so steps after it only retry forward. The email cannot be unsent, so it goes last, after the charge succeeded; if a later step still fails (fulfilment rejects the order), the compensation is a refund plus a correction email, not a silent undo. A saga stuck in one state for more than 15 minutes pages someone.',
        }),
      ],
      core: ['quiz-pivot', 'worked-order-saga', 'compensations-for', 'spot-duplicate-event', 'explain-saga'],
    },
  },
};

// ---------- cdc-derived ----------

const cdcDerived = {
  lessons: {
    'cdc-vs-outbox': {
      add: [
        diagramEx({
          slug: 'diagram-search-sync',
          title: 'Draw: keep search in sync without dual writes',
          difficulty: 2,
          prompt: 'Products are edited through the catalog service, which stores them in Postgres. Search must reflect each edit within seconds and must never miss one, and the catalog service must not write to two stores. The search team wants to be able to replay changes. Draw how edits reach the search index (not every part belongs).',
          parts: [['admin', 'client', 'Admin app'], ['catalog', 'service', 'Catalog service'], ['pg', 'db', 'Catalog DB'], ['cdc', 'worker', 'CDC connector'],
            ['topic', 'queue', 'Change topic'], ['indexer', 'worker', 'Indexer'], ['search', 'db', 'Search index'], ['cache', 'cache', 'Product cache']],
          constraints: [
            { rule: 'edge', from: 'catalog', to: 'pg', mode: 'sync', label: 'The catalog service saves each edit' },
            { rule: 'noEdge', from: 'catalog', to: 'search', label: 'The catalog service never writes the search index itself' },
            { rule: 'path', from: 'pg', to: 'search', label: 'Committed changes flow from the database to the search index' },
            { rule: 'before', from: 'pg', first: 'topic', then: 'search', label: 'Changes pass through a replayable topic before indexing' },
            { rule: 'absent', node: 'cache', label: 'No cache is needed on this sync path' },
            { rule: 'acyclicSync' },
          ],
          reference: { elements: ['admin', 'catalog', 'pg', 'cdc', 'topic', 'indexer', 'search'], flows: [
            ['admin', 'catalog', 'sync', 'PATCH /products/:id'], ['catalog', 'pg', 'sync', 'UPDATE products'], ['pg', 'cdc', 'async', 'read the WAL'],
            ['cdc', 'topic', 'async', 'row changes'], ['topic', 'indexer', 'async', 'consume'], ['indexer', 'search', 'sync', 'upsert by version']] },
          explanation: 'CDC reads only committed changes from the log, so the index can never see an edit that rolled back, and a crash cannot drop one. The topic keeps changes for replay; the indexer upserts by version, so redelivered or reordered changes do no harm.',
          skills: ['cdc', 'system-design'],
        }),
        explain({
          slug: 'explain-no-dual-writes',
          title: 'Explain: why dual writes drift',
          prompt: 'In 2–3 sentences, explain why writing the database and then the broker (or search index) from the same request drifts, and the two safe alternatives.',
          solution: 'The two writes are not atomic: a crash or timeout between them leaves the database changed and the broker or index unaware, or the reverse, and nothing reports it. Write an outbox row in the same transaction and relay it, or read committed changes from the log with CDC; both publish only what committed.',
          rubric: [
            ['not-atomic', 'Says the two writes cannot commit together, so a failure between them leaves the stores disagreeing.'],
            ['alternatives', 'Names the outbox (same transaction) and change data capture (read the log).'],
            ['why', 'Says the drift is silent: nothing fails loudly, so it is found late, by users or reconciliation.'],
          ],
          hints: ['What if the process dies between the two writes?'],
          explanation: 'Any design with two stores gets this follow-up. The answer is an outbox or CDC, never a retry around two writes.',
          skills: ['cdc'],
        }),
        upgrade({
          slug: 'upgrade-no-dual-writes',
          ideaId: I('cdc-derived', 'no-dual-writes'),
          title: 'publishing OrderPlaced',
          question: 'When an order is placed, other services need an OrderPlaced event. How do you publish it?',
          mid: 'Not by writing the database and then the broker. I write an outbox row in the same transaction as the order, and a relay publishes it, so an event exists only for a committed order.',
          solution: 'An outbox row in the order\'s transaction, published by a relay, so an event exists only for a committed order. I choose the outbox here because the order service owns the event: consumers get a stable OrderPlaced contract, not our column names. CDC on the orders table would couple every consumer to our schema; I would use CDC where we do not own the writer (a legacy app) or for search and analytics copies that want whole rows anyway.',
        }),
        upgrade({
          slug: 'upgrade-backfill-then-stream',
          ideaId: I('cdc-derived', 'backfill-then-stream'),
          title: 'loading a new reporting store',
          question: 'You add a reporting store fed from the orders change stream. How do you load the orders that already exist?',
          mid: 'Take a snapshot of the orders table and record its position in the log, load the snapshot, then start consuming changes from that position, so nothing falls into the gap.',
          solution: 'Snapshot the table, record its log position, load it, then consume changes from that position so nothing falls into the gap. Before any dashboard reads from the new store, I compare row counts and per-day checksums of order totals between the source and the store, and keep comparing for a week. Reads switch only when they match, and the mismatch alert stays on afterwards.',
        }),
      ],
      core: ['quiz-dual-write-cdc', 'worked-polling-cursor', 'poll-changes', 'diagram-search-sync', 'explain-no-dual-writes'],
    },
    'derived-correctness': {
      add: [
        explain({
          slug: 'explain-rebuild',
          title: 'Explain: derived data is rebuildable',
          prompt: 'In 2–3 sentences, explain why a search index or read model should be treated as rebuildable, and how a rebuild avoids a gap.',
          solution: 'The database stays the source of truth, so a drifted index is recomputed rather than patched by hand. Build a new copy from a snapshot, replay changes from the snapshot\'s position applying them by version, verify with counts or checksums, then swap the alias so reads move at once.',
          rubric: [
            ['source', 'Says the source of truth stays in the database, so the derived store can be rebuilt from it.'],
            ['no-gap', 'Describes snapshot plus catch-up from the snapshot position, applied by version, then an alias swap.'],
            ['why', 'Says rebuilding lets you repair drift instead of hand-patching documents.'],
          ],
          hints: ['Which position does the catch-up start from?'],
          explanation: 'A derived store you cannot rebuild becomes a second source of truth. Planning the rebuild is what makes drift a routine repair.',
          skills: ['cdc'],
        }),
        upgrade({
          slug: 'upgrade-rebuildable',
          ideaId: I('cdc-derived', 'derived-is-rebuildable'),
          title: 'the drifted index',
          question: 'The search index has drifted from the database. What do you do?',
          mid: 'I treat the index as derived: rebuild it from the database instead of patching documents, and apply updates by version so reordering cannot make it stale again.',
          solution: 'Rebuild it from the database rather than patch it, and apply updates by version from then on. To do it without downtime, I build a new index from a snapshot while the old one keeps serving, replay changes from the snapshot\'s position into it, and run both side by side while I compare bucket checksums. When they match, I swap the alias so reads move at once, and keep the old index for a day so I can roll back.',
        }),
      ],
      core: ['quiz-catch-up-from', 'worked-drift-repair', 'snapshot-then-catch-up', 'spot-unsorted-hash', 'explain-rebuild'],
    },
  },
};

// ---------- event-sourcing-workflows ----------

const eventSourcingWorkflows = {
  lessons: {
    'event-sourcing-cqrs': {
      add: [
        explain({
          slug: 'explain-es-rarely',
          title: 'Explain: when not to event-source',
          prompt: 'In 2–3 sentences, explain what event sourcing gives and costs, and what most CRUD apps should use instead.',
          solution: 'Event sourcing stores every change as an immutable event and rebuilds state by folding them, which gives audit and replay but makes schema changes, data deletion and every read model harder. Most CRUD apps get the history they need from an audit table written in the same transaction, plus an outbox for read models.',
          rubric: [
            ['gives', 'Says it stores changes as events and rebuilds state by folding them, giving audit and replay.'],
            ['costs', 'Names concrete costs: event versioning, deletion, read models, eventual consistency.'],
            ['why', 'Says knowing when not to use it (an audit table instead) is the senior answer.'],
          ],
          hints: ['What do you have to do to every old event when its shape changes?'],
          explanation: 'Interviewers raise event sourcing to see whether you will adopt a whole architecture for an audit trail.',
          skills: ['event-sourcing'],
        }),
        upgrade({
          slug: 'upgrade-es-rarely',
          ideaId: I('event-sourcing-workflows', 'event-sourcing-rarely'),
          title: 'event-sourced invoices?',
          question: 'Should we event-source our invoicing system?',
          mid: 'Probably not. Event sourcing gives audit and replay but makes schema changes and read models harder. An audit table written in the same transaction as each invoice change gives us the history we need.',
          solution: 'Probably not: an audit table written in the same transaction, plus credit notes instead of edits, gives invoices their history and immutability without event versioning and rebuilt read models. I would change my answer for a specific requirement: temporal queries such as "what did this account owe on 3 March, as we knew it then", or a regulator who can ask us to replay past decisions. Then the event log is the product, and its costs are worth paying.',
        }),
        upgrade({
          slug: 'upgrade-cqrs',
          ideaId: I('event-sourcing-workflows', 'cqrs-without-event-sourcing'),
          title: 'the slow dashboard',
          question: 'The dashboard query joins six tables and is slow. Someone proposes CQRS with event sourcing. Your view?',
          mid: 'Use CQRS without event sourcing: keep the tables as the source of truth, and maintain a denormalized dashboard table, fed by outbox events, that the dashboard reads.',
          solution: 'CQRS without event sourcing: the tables stay the source of truth and an outbox-fed, denormalized dashboard table serves the reads. That read model lags the writes by the relay and consumer delay, usually under a second and minutes during an incident, so the dashboard shows "updated 5 s ago", and screens that must show a user\'s own action at once read from the source tables.',
        }),
      ],
      core: ['quiz-when-not-es', 'worked-read-after-write', 'append-events', 'spot-projection-replay', 'explain-es-rarely'],
    },
    'durable-workflows': {
      add: [
        branchEx({
          slug: 'branch-stale-timer',
          title: 'Debugging session: paid customers downgraded',
          prompt: 'A trial workflow sets a durable 14-day timer that downgrades the account when it fires. **Support reports that customers who paid on day 10 were downgraded on day 14.**',
          resolution: 'The timer handler now re-reads the workflow and acts only if it is still in the state the timer was set for; paying also cancels the timer, and the wrongly downgraded accounts were restored with an idempotent repair.',
          steps: [
            { text: 'The downgrade job ran on schedule for every affected account.', question: 'Where do you look first?', options: [
              { text: 'Restart the scheduler process', result: 'Nothing changes: the next batch of paying customers is downgraded too.' },
              { text: 'Compare each account\'s workflow history with the timer that fired', correct: true, result: 'Every affected account moved from trial to paid on day 10, yet its day-14 timer was still pending and fired anyway.' },
              { text: 'Check the servers for clock skew', result: 'The clocks agree within 20 ms: the timer fired at the right time, for the wrong state.' },
            ] },
            { text: 'The timer handler calls `downgrade(accountId)` without looking at the workflow\'s current state.', question: 'What is the fix?', options: [
              { text: 'In the handler, act only if the workflow is still in the state the timer was set for', correct: true, result: 'A day-14 timer for a paid account is now a no-op, logged as a stale timer.' },
              { text: 'Delete the timer when payment succeeds and keep the handler as it is', result: 'Better, but a payment that commits while the timer is already firing still downgrades: the race remains.' },
              { text: 'Move the timers into in-process `setTimeout` calls', result: 'The next deploy restarts the process and every pending timer is lost.' },
            ] },
            { text: 'About 140 accounts are paid but on the free plan.', question: 'How do you repair them?', options: [
              { text: 'Ask the affected customers to pay again', result: 'They paid already; refunds and angry tickets follow.' },
              { text: 'Upgrade each paid-but-downgraded account with an idempotent job keyed by account id', correct: true, result: 'The job restores all 140 accounts, and a second run changes nothing.' },
              { text: 'Edit the rows by hand in production', result: 'Two accounts are missed and one is upgraded twice, and nothing records who changed what.' },
            ] },
          ],
          explanation: 'Durable timers are at-least-once and outlive the state that created them. The handler must check current state (or a state version) before acting; cancelling the timer helps but does not close the race.',
          skills: ['workflows', 'debugging'],
        }),
        explain({
          slug: 'explain-durable',
          title: 'Explain: how a durable workflow survives a crash',
          prompt: 'In 2–3 sentences, explain how a durable workflow survives a crash in the middle of a 14-day process, and the rule its code must follow.',
          solution: 'The engine persists the workflow\'s history and timers in a database, so after a crash or deploy it replays the history to rebuild state and resumes at the next step. Replay re-runs the code, so workflow code must be deterministic (no wall clock, randomness or live config) and side effects go through idempotent activities.',
          rubric: [
            ['persisted', 'Says history and timers are stored, and replay rebuilds the state after a crash.'],
            ['deterministic', 'Says workflow code must be deterministic and side effects go through idempotent activities.'],
            ['why', 'Says approval and onboarding flows run for days, longer than any process lives.'],
          ],
          hints: ['What runs again when the workflow resumes?'],
          explanation: 'Long business processes outlive requests and deploys; persistence plus deterministic replay is what lets them resume.',
          skills: ['workflows'],
        }),
        upgrade({
          slug: 'upgrade-durable-timers',
          ideaId: I('event-sourcing-workflows', 'durable-timers-and-replay'),
          title: 'expiring trials',
          question: 'How do you expire free trials after 14 days?',
          mid: 'A durable workflow per trial with a 14-day timer persisted in a timer table. A worker claims due timers and downgrades the account, and after a crash the workflow resumes where it left off.',
          solution: 'A durable workflow per trial with a persisted 14-day timer that a worker claims and fires, resuming after crashes. The timer can fire after the state moved on (the user paid on day 10, or the timer was claimed twice), so the handler re-reads the trial and downgrades only if it is still a trial and the timer\'s version matches; otherwise it logs a stale timer and does nothing. Paying also cancels the timer, but the check is what makes the race safe.',
        }),
      ],
      core: ['quiz-determinism', 'worked-deploy-mid-flight', 'create-timer-store', 'branch-stale-timer', 'explain-durable'],
    },
  },
};

const LAB = { lessons: {}, drop: ['parsons', 'fill-in', 'spot-the-bug', 'matching'] };

export const PLANS = {
  'isolation-locking': isolationLocking,
  'replication-failover': replicationFailover,
  consistency,
  'delivery-sagas': deliverySagas,
  'cdc-derived': cdcDerived,
  'event-sourcing-workflows': eventSourcingWorkflows,
  'practice-lab': LAB,
};

/** Shape one module with its plan. */
export const wave15 = (mod) => (PLANS[mod.id] ? shape(mod, PLANS[mod.id]) : mod);
