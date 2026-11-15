import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, SA, CLOCK } from './_jobs.mjs';

const M = 'outbox-observability';

const SCHEMA = `CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total INTEGER NOT NULL CHECK (total > 0));
CREATE TABLE outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  aggregate TEXT NOT NULL,
  type TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  published_at INTEGER,
  claimed_by TEXT,
  claimed_until INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT
);`;

const DB = `const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(SCHEMA)});
const addEvent = (aggregate, type, payload, createdAt = 0) => db.prepare('INSERT INTO outbox (aggregate, type, payload, created_at) VALUES (?, ?, ?, ?)').run(aggregate, type, JSON.stringify(payload), createdAt);
const row = (id) => ({ ...db.prepare('SELECT * FROM outbox WHERE id = ?').get(id) });`;

const SCHEMA_MD = '```sql\n' + SCHEMA + '\n```';

const CLAIM_SQL = 'UPDATE outbox SET claimed_by = ?, claimed_until = ? WHERE id IN (SELECT id FROM outbox WHERE published_at IS NULL AND (claimed_until IS NULL OR claimed_until <= ?) ORDER BY id LIMIT ?) RETURNING id, aggregate, type, payload';

// ---------- Lesson 1: transactional outbox ----------

const outbox = lesson('transactional-outbox', 'Implementing a transactional outbox with SQLite', `
## The dual-write problem

A handler that saves an order and then publishes an \`order.placed\` event writes to **two systems** with no shared transaction. Either write can fail on its own:

- The database commits, then the broker call fails or the process crashes. The order exists but nobody hears about it: no email, no shipping.
- The event is published inside the transaction, then the transaction rolls back. Consumers react to an order that does not exist.

The **transactional outbox** removes the second system from the request. The handler writes the business row **and** an event row into an \`outbox\` table in the **same database transaction**. Either both commit or neither does. A separate **relay** process reads unpublished outbox rows and publishes them, marking each one done afterwards.

Earlier courses showed the idea. This lesson implements a relay you could run: several relay workers claiming rows with leases, ordering per aggregate, recording failures, and cleaning up. Everything runs on real SQLite (\`node:sqlite\`, in memory). The schema used in every exercise:

${SCHEMA_MD}

### Worked example: claiming a batch

\`\`\`sql
UPDATE outbox SET claimed_by = ?, claimed_until = ?
WHERE id IN (
  SELECT id FROM outbox
  WHERE published_at IS NULL AND (claimed_until IS NULL OR claimed_until <= ?)
  ORDER BY id LIMIT ?
)
RETURNING id, aggregate, type, payload;
\`\`\`

The inner \`SELECT\` finds the oldest unpublished rows that nobody holds (or whose lease ran out). The \`UPDATE\` stamps them with this worker's id and a lease deadline, and \`RETURNING\` hands back exactly the rows this worker won, in one atomic statement. A second relay running the same statement gets the *next* rows instead. If a relay crashes, its lease expires and another relay picks the rows up. That makes publishing at-least-once, so consumers must be idempotent.

### Ordering

Events for one aggregate (\`order:12\`) must reach consumers in order: \`placed\` before \`paid\`. Claim in \`id\` order, and when one event for an aggregate fails, hold back that aggregate's later events in the batch instead of publishing them early.

### Common mistakes

- Publishing to the broker inside the database transaction, so a rollback leaves a published event for data that never existed.
- Marking a row published **before** the broker confirmed it.
- Letting a relay whose lease expired still mark rows as published.
- Never deleting published rows, so the outbox grows forever.
`, [
  quiz({
    slug: 'quiz-dual-write',
    prompt: 'A handler commits an order to the database and then calls `broker.publish("order.placed")`. What is the core problem with this design?',
    options: [
      'Two systems are written without a shared transaction, so one write can succeed while the other fails',
      'Publishing is too slow for a request handler',
      'The broker might reorder messages from different customers, so the events reach consumers out of sequence',
      'The order id is not known until after the commit',
    ],
    answer: 0,
    hints: ['What happens if the process crashes between the commit and the publish?'],
    explanation: 'This is the dual-write problem. A crash or broker error after the commit loses the event; publishing before the commit risks announcing data that is then rolled back. The outbox puts both writes in one transaction.',
  }),
  outputEx({
    slug: 'output-dual-write',
    code: code`
      const db = [];
      const broker = [];
      function placeOrder(order, brokerUp) {
        db.push(order);
        if (!brokerUp) throw new Error('broker unavailable');
        broker.push({ type: 'order.placed', id: order.id });
      }
      for (const [id, brokerUp] of [[1, true], [2, false], [3, true]]) {
        try {
          placeOrder({ id }, brokerUp);
          console.log('order', id, 'ok');
        } catch (e) {
          console.log('order', id, 'failed:', e.message);
        }
      }
      console.log('db', db.map((o) => o.id).join(','), '| events', broker.map((e) => e.id).join(','));
    `,
    hints: ['Order 2 is saved before the broker call throws.'],
    explanation: 'Order 2 is stored but its event is never published, and the client was told it failed even though the order exists. That mismatch between the database and the event stream is exactly what the outbox prevents.',
  }),
  stepsEx({
    slug: 'worked-outbox-relay',
    title: 'Designing the relay',
    prompt: 'Two relay workers, A and B, share the outbox. Follow one batch through success, a crash, and a failure.',
    steps: [
      { text: 'The outbox holds rows 1 to 4, all unpublished. A runs the claim statement with `limit 2` and a 30 s lease at t=0.',
        question: 'B runs the same claim statement at t=1 s. Which rows does it get?', options: ['Rows 3 and 4', 'Rows 1 and 2', 'All four'], answer: 0 },
      { text: 'Rows 1 and 2 have a lease until t=30 s, so B skips them and claims 3 and 4. A publishes row 1 and marks it published, then crashes before handling row 2.',
        question: 'What happens to row 2?', options: ['Its lease expires at t=30 s and a relay claims it again', 'It is lost', 'It is marked published, since the broker may have received it'], answer: 0 },
      { text: 'Row 2 is still unpublished, so after the lease runs out the next claim picks it up. Meanwhile B publishes row 3, but the broker rejects row 4 with a timeout.',
        question: 'What should B record for row 4?', options: ['attempts + 1, the error, and release the claim', 'published_at = now, so the relay does not loop on it', 'Delete the row'], answer: 0 },
      { text: 'B increments `attempts`, stores `last_error`, and clears its claim so row 4 is retried soon. Because rows are claimed `ORDER BY id`, row 4 will come before any newer row for the same aggregate. Rows that keep failing can be alerted on by `attempts`.' },
    ],
    hints: ['A lease protects a claim only until its deadline.'],
    explanation: 'Leases let several relays share work and recover from crashes without coordination beyond the database. The price is at-least-once publishing, which consumers absorb by being idempotent.',
  }),
  codeEx({
    slug: 'place-order-outbox',
    title: 'Write the order and its event together',
    prompt:
      `Export \`placeOrder(db, { customer, total }, now)\` for a real \`node:sqlite\` database with the lesson's schema. In **one transaction**, insert the order, then insert an outbox row with \`aggregate = "order:<id>"\`, \`type = "order.placed"\`, \`payload = JSON.stringify({ orderId, customer, total })\`, and \`created_at = now\`. Commit and return the new order id (a number). If anything fails (for example the \`total > 0\` check), roll back so **neither** row exists, and rethrow.`,
    starter: S('placeOrder(db, { customer, total }, now)'),
    solution: code`
      export function placeOrder(db, { customer, total }, now) {
        db.exec('BEGIN');
        try {
          const { lastInsertRowid } = db.prepare('INSERT INTO orders (customer, total) VALUES (?, ?)').run(customer, total);
          const orderId = Number(lastInsertRowid);
          db.prepare('INSERT INTO outbox (aggregate, type, payload, created_at) VALUES (?, ?, ?, ?)')
            .run('order:' + orderId, 'order.placed', JSON.stringify({ orderId, customer, total }), now);
          db.exec('COMMIT');
          return orderId;
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }
    `,
    tests: [
      t('order and event commit together', `${DB}\n${has('placeOrder')}
        assert.equal(mod.placeOrder(db, { customer: 'ada', total: 1999 }, 1000), 1);
        assert.equal(mod.placeOrder(db, { customer: 'grace', total: 500 }, 2000), 2);
        assert.deepStrictEqual({ ...db.prepare('SELECT * FROM orders WHERE id = 2').get() }, { id: 2, customer: 'grace', total: 500 });
        const ev = row(2);
        assert.equal(ev.aggregate, 'order:2'); assert.equal(ev.type, 'order.placed'); assert.equal(ev.created_at, 2000);
        assert.deepStrictEqual(JSON.parse(ev.payload), { orderId: 2, customer: 'grace', total: 500 });
        assert.equal(ev.published_at, null);`),
      t('a failure leaves neither row', `${DB}\n${has('placeOrder')}
        assert.throws(() => mod.placeOrder(db, { customer: 'linus', total: 0 }, 1000), /CHECK/);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 0);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 0);
        assert.equal(mod.placeOrder(db, { customer: 'linus', total: 10 }, 1000), 1, 'the connection is still usable');
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 1);`),
      t('each order gets exactly one event with its own id and time', `${DB} ${has('placeOrder')} const ids = [mod.placeOrder(db, { customer: 'ada', total: 5 }, 10), mod.placeOrder(db, { customer: 'bob', total: 7 }, 20), mod.placeOrder(db, { customer: 'cy', total: 9 }, 30)]; assert.deepStrictEqual(ids, [1, 2, 3]); const evs = db.prepare('SELECT * FROM outbox ORDER BY id').all(); assert.equal(evs.length, 3); assert.deepStrictEqual(evs.map((e) => [e.aggregate, e.created_at, e.attempts, e.claimed_by]), [['order:1', 10, 0, null], ['order:2', 20, 0, null], ['order:3', 30, 0, null]]); assert.deepStrictEqual(JSON.parse(evs[2].payload), { orderId: 3, customer: 'cy', total: 9 });`),
    ],
    hints: ['`run()` returns `{ changes, lastInsertRowid }`.', 'BEGIN, two inserts, COMMIT; ROLLBACK in the `catch`.'],
    explanation: 'Because the event row lives in the same database as the order, one transaction covers both, and the dual-write problem disappears. The broker is not involved at all in the request path; the relay deals with it later.',
    skills: ['background-jobs', 'sql-transactions'],
  }),
  codeEx({
    slug: 'claim-batch',
    title: 'Claim a batch with a lease',
    prompt:
      'Export `claimBatch(db, { workerId, now, leaseMs, limit })`. In one statement, claim up to `limit` of the oldest (`ORDER BY id`) outbox rows that are unpublished and not under an active lease (`claimed_until IS NULL OR claimed_until <= now`), setting `claimed_by = workerId` and `claimed_until = now + leaseMs`. Return the claimed rows as plain objects `{ id, aggregate, type, payload }` sorted by `id`, with `payload` parsed from JSON. (Hint: `UPDATE ... WHERE id IN (SELECT ...) RETURNING ...`.)',
    starter: S('claimBatch(db, { workerId, now, leaseMs, limit })'),
    solution: code`
      const CLAIM = '${CLAIM_SQL}';

      export function claimBatch(db, { workerId, now, leaseMs, limit }) {
        return db.prepare(CLAIM)
          .all(workerId, now + leaseMs, now, limit)
          .map((r) => ({ id: r.id, aggregate: r.aggregate, type: r.type, payload: JSON.parse(r.payload) }))
          .sort((a, b) => a.id - b.id);
      }
    `,
    tests: [
      t('workers get disjoint batches', `${DB}\n${has('claimBatch')}
        addEvent('order:1', 'order.placed', { orderId: 1 });
        addEvent('order:2', 'order.placed', { orderId: 2 });
        addEvent('order:1', 'order.paid', { orderId: 1 });
        addEvent('order:3', 'order.placed', { orderId: 3 });
        db.prepare('UPDATE outbox SET published_at = 5 WHERE id = 2').run();
        const a = mod.claimBatch(db, { workerId: 'A', now: 0, leaseMs: 1000, limit: 2 });
        assert.deepStrictEqual(a, [{ id: 1, aggregate: 'order:1', type: 'order.placed', payload: { orderId: 1 } }, { id: 3, aggregate: 'order:1', type: 'order.paid', payload: { orderId: 1 } }]);
        assert.deepStrictEqual(mod.claimBatch(db, { workerId: 'B', now: 10, leaseMs: 1000, limit: 5 }).map((r) => r.id), [4]);
        assert.deepStrictEqual(mod.claimBatch(db, { workerId: 'B', now: 20, leaseMs: 1000, limit: 5 }), []);
        assert.equal(row(1).claimed_by, 'A'); assert.equal(row(1).claimed_until, 1000);`),
      t('expired leases can be reclaimed', `${DB}\n${has('claimBatch')}
        addEvent('order:1', 'order.placed', { orderId: 1 });
        addEvent('order:2', 'order.placed', { orderId: 2 });
        mod.claimBatch(db, { workerId: 'A', now: 0, leaseMs: 1000, limit: 1 });
        mod.claimBatch(db, { workerId: 'B', now: 500, leaseMs: 1000, limit: 1 });
        assert.deepStrictEqual(mod.claimBatch(db, { workerId: 'C', now: 1000, leaseMs: 1000, limit: 5 }).map((r) => r.id), [1], 'A expired at 1000; B holds row 2 until 1500');
        assert.equal(row(1).claimed_by, 'C'); assert.equal(row(1).claimed_until, 2000);
        assert.deepStrictEqual(mod.claimBatch(db, { workerId: 'C', now: 1500, leaseMs: 1000, limit: 5 }).map((r) => r.id), [2]);`),
      t('the limit counts only claimable rows; a lease ending exactly now is free', `${DB} ${has('claimBatch')} addEvent('order:1', 'order.placed', { n: 1 }); addEvent('order:2', 'order.placed', { n: 2, tags: ['a'] }); addEvent('order:3', 'order.paid', { n: 3 }); addEvent('order:4', 'order.paid', { n: 4 }); db.prepare('UPDATE outbox SET published_at = 5 WHERE id = 1').run(); db.prepare("UPDATE outbox SET claimed_by = 'X', claimed_until = 100 WHERE id = 2").run(); assert.deepStrictEqual(mod.claimBatch(db, { workerId: 'W', now: 100, leaseMs: 50, limit: 2 }), [{ id: 2, aggregate: 'order:2', type: 'order.placed', payload: { n: 2, tags: ['a'] } }, { id: 3, aggregate: 'order:3', type: 'order.paid', payload: { n: 3 } }]); assert.equal(row(2).claimed_by, 'W'); assert.equal(row(2).claimed_until, 150); assert.equal(row(4).claimed_by, null); assert.equal(row(1).claimed_by, null);`),
    ],
    hints: ['Put the lease filter and `ORDER BY id LIMIT ?` in the inner `SELECT`.', 'Use `.all(...)` to read the `RETURNING` rows, then parse each payload.', 'Sort in JavaScript: SQLite does not promise the order of `RETURNING` rows.'],
    explanation: 'A single `UPDATE ... RETURNING` both chooses and stamps the rows, so two relays can never claim the same row. The lease makes a crashed relay\'s rows come back automatically once `claimed_until` passes.',
    skills: ['background-jobs', 'sql-transactions'],
  }),
  codeEx({
    slug: 'mark-published',
    title: 'Mark rows published, only if you still hold them',
    prompt:
      'Export `markPublished(db, ids, workerId, now)`. For each id, set `published_at = now` and clear `claimed_by` and `claimed_until`, but **only** if the row is still claimed by `workerId` and not yet published. Return the total number of rows updated. A relay whose lease expired and whose rows were reclaimed by someone else must update nothing.',
    starter: S('markPublished(db, ids, workerId, now)'),
    solution: code`
      export function markPublished(db, ids, workerId, now) {
        const stmt = db.prepare('UPDATE outbox SET published_at = ?, claimed_by = NULL, claimed_until = NULL WHERE id = ? AND claimed_by = ? AND published_at IS NULL');
        let total = 0;
        for (const id of ids) total += stmt.run(now, id, workerId).changes;
        return total;
      }
    `,
    tests: [
      t('the claim holder can mark its rows', `${DB}\n${has('markPublished')}
        addEvent('order:1', 'order.placed', {}); addEvent('order:2', 'order.placed', {});
        db.prepare("UPDATE outbox SET claimed_by = 'A', claimed_until = 1000").run();
        assert.equal(mod.markPublished(db, [1, 2], 'A', 500), 2);
        assert.equal(row(1).published_at, 500); assert.equal(row(1).claimed_by, null); assert.equal(row(2).claimed_until, null);
        assert.equal(mod.markPublished(db, [1], 'A', 600), 0, 'already published');`),
      t('a stale relay cannot mark reclaimed rows', `${DB}\n${has('markPublished')}
        addEvent('order:3', 'order.placed', {});
        db.prepare("UPDATE outbox SET claimed_by = 'B', claimed_until = 2000 WHERE id = 1").run();
        assert.equal(mod.markPublished(db, [1], 'A', 1100), 0);
        assert.equal(row(1).published_at, null);
        assert.equal(mod.markPublished(db, [1, 99], 'B', 1200), 1);`),
      t('only the listed ids change, and each at most once', `${DB} ${has('markPublished')} addEvent('order:1', 'order.placed', {}); addEvent('order:2', 'order.placed', {}); addEvent('order:3', 'order.placed', {}); db.prepare("UPDATE outbox SET claimed_by = 'A', claimed_until = 1000").run(); assert.equal(mod.markPublished(db, [1, 3], 'A', 7), 2); assert.equal(row(2).published_at, null); assert.equal(row(2).claimed_by, 'A'); assert.equal(row(3).published_at, 7); assert.equal(mod.markPublished(db, [2, 2], 'A', 8), 1); assert.equal(row(2).published_at, 8); assert.equal(mod.markPublished(db, [], 'A', 9), 0);`),
    ],
    hints: ['Put `claimed_by = ?` and `published_at IS NULL` in the `WHERE` clause.', 'Sum `.changes` from each run.'],
    explanation: 'The `claimed_by` condition is a fencing check: it ensures only the current holder finalizes a row. Without it, a slow relay could mark a row published while a second relay is still deciding what to do with it.',
    skills: ['background-jobs', 'sql-transactions'],
  }),
  codeEx({
    slug: 'prune-outbox',
    title: 'Clean up published rows',
    difficulty: 1,
    prompt: 'Export `pruneOutbox(db, now, retentionMs)` that deletes outbox rows published at or before `now - retentionMs` and returns how many were deleted. Unpublished rows must never be deleted, however old they are.',
    starter: S('pruneOutbox(db, now, retentionMs)'),
    solution: code`
      export function pruneOutbox(db, now, retentionMs) {
        return db.prepare('DELETE FROM outbox WHERE published_at IS NOT NULL AND published_at <= ?').run(now - retentionMs).changes;
      }
    `,
    tests: [
      t('deletes only old published rows', `${DB}\n${has('pruneOutbox')}
        addEvent('order:1', 'a', {}, 0); addEvent('order:2', 'b', {}, 0); addEvent('order:3', 'c', {}, 0); addEvent('order:4', 'd', {}, 0);
        db.prepare('UPDATE outbox SET published_at = 100 WHERE id = 1').run();
        db.prepare('UPDATE outbox SET published_at = 5000 WHERE id = 2').run();
        db.prepare('UPDATE outbox SET published_at = 9000 WHERE id = 3').run();
        assert.equal(mod.pruneOutbox(db, 10000, 5000), 2);
        assert.deepStrictEqual(db.prepare('SELECT id FROM outbox ORDER BY id').all().map((r) => r.id), [3, 4]);
        assert.equal(mod.pruneOutbox(db, 10000, 5000), 0);`),
    ],
    hints: ['`published_at IS NOT NULL` protects unpublished rows; `NULL <= x` is not true anyway, but say what you mean.'],
    explanation: 'Retention keeps the outbox small so claim queries stay fast, while keeping recent published rows around for debugging. Unpublished rows are pending work, never garbage.',
    skills: ['background-jobs'],
  }),
  parsonsEx({
    slug: 'parsons-outbox-tx',
    title: 'Order plus outbox in one transaction',
    prompt: 'Arrange the lines so the order row and its outbox event commit together, and any failure rolls back both.',
    lines: [
      'function placeOrder(db, order, now) {',
      "  db.exec('BEGIN');",
      '  try {',
      "    const { lastInsertRowid: id } = db.prepare('INSERT INTO orders (customer, total) VALUES (?, ?)').run(order.customer, order.total);",
      "    db.prepare('INSERT INTO outbox (aggregate, type, payload, created_at) VALUES (?, ?, ?, ?)').run('order:' + id, 'order.placed', JSON.stringify({ orderId: id }), now);",
      "    db.exec('COMMIT');",
      '    return id;',
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ["    broker.publish('order.placed', { orderId: id });"],
    hints: ['The outbox row needs the order id.', 'The handler never talks to the broker.'],
    explanation: 'The order insert produces the id that the outbox row references, then both commit together. The distractor publishes directly, which brings back the dual write: if the commit later failed, the event would already be out.',
    skills: ['background-jobs', 'sql-transactions'],
  }),
  spotEx({
    slug: 'spot-publish-before-commit',
    title: 'Events for orders that never existed',
    prompt: 'When the inventory update fails its CHECK constraint, the order is rolled back and the client sees an error. But the shipping service still receives `order.placed` and tries to ship an order id that does not exist. Click the buggy line.',
    code: code`
      function placeOrder(db, broker, order) {
        db.exec('BEGIN');
        try {
          const { lastInsertRowid: id } = db.prepare('INSERT INTO orders (customer, total) VALUES (?, ?)').run(order.customer, order.total);
          broker.publish('order.placed', { orderId: id });
          db.prepare('UPDATE inventory SET reserved = reserved + 1 WHERE sku = ?').run(order.sku);
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }`,
    bugLines: [5],
    hints: ['Which line has an effect that a ROLLBACK cannot undo?'],
    explanation: 'Line 5 publishes to the broker in the middle of the transaction. The rollback undoes the order insert but cannot unsend the event. Writing an outbox row on line 5 instead puts the event under the same transaction as the order.',
    skills: ['debugging', 'consistency'],
  }),
  fillEx({
    slug: 'fill-claim-sql',
    title: 'Complete the claim query',
    prompt: 'Complete the claim statement so it only takes unpublished rows and always takes the oldest first.',
    template: 'UPDATE outbox\nSET claimed_by = ?, claimed_until = ?\nWHERE id IN (\n  SELECT id FROM outbox\n  WHERE published_at IS ___\n    AND (claimed_until IS NULL OR claimed_until <= ?)\n  ORDER BY ___\n  LIMIT ?\n)\nRETURNING id, aggregate, type, payload;',
    blanks: [['NULL', 'null'], ['id', 'id ASC', 'id asc']],
    hints: ['Unpublished rows have no `published_at` value.', 'The autoincrement key reflects insertion order.'],
    explanation: '`published_at IS NULL` selects pending events (`= NULL` would match nothing). `ORDER BY id` takes them in insertion order, which is what keeps events for the same aggregate in sequence.',
  }),
  codeEx({
    slug: 'relay-once',
    title: 'Challenge: an ordered outbox relay',
    difficulty: 3,
    prompt:
      'Export `async relayOnce(db, publish, { workerId, now, leaseMs, limit })`:\n\n' +
      `1. Claim a batch exactly as in \`claimBatch\` (oldest unpublished, unleased rows; parse payloads; process in \`id\` order).\n` +
      '2. For each row, `await publish({ id, aggregate, type, payload })`.\n' +
      '   - Success: set `published_at = now` and clear the claim (only while `claimed_by = workerId`).\n' +
      '   - Failure: increment `attempts`, store the error message in `last_error`, clear the claim, and **block** that aggregate.\n' +
      '   - A row whose aggregate is blocked is not published in this run: clear its claim and skip it, so later events never overtake an earlier failed one.\n' +
      '3. Return `{ published, failed, skipped }`, each a list of row ids in processing order.',
    starter: SA('relayOnce(db, publish, { workerId, now, leaseMs, limit })'),
    solution: code`
      const CLAIM = '${CLAIM_SQL}';

      export async function relayOnce(db, publish, { workerId, now, leaseMs, limit }) {
        const rows = db.prepare(CLAIM)
          .all(workerId, now + leaseMs, now, limit)
          .map((r) => ({ id: r.id, aggregate: r.aggregate, type: r.type, payload: JSON.parse(r.payload) }))
          .sort((a, b) => a.id - b.id);
        const release = db.prepare('UPDATE outbox SET claimed_by = NULL, claimed_until = NULL WHERE id = ?');
        const markOk = db.prepare('UPDATE outbox SET published_at = ?, claimed_by = NULL, claimed_until = NULL WHERE id = ? AND claimed_by = ?');
        const markFail = db.prepare('UPDATE outbox SET attempts = attempts + 1, last_error = ?, claimed_by = NULL, claimed_until = NULL WHERE id = ?');
        const blocked = new Set();
        const result = { published: [], failed: [], skipped: [] };
        for (const r of rows) {
          if (blocked.has(r.aggregate)) {
            release.run(r.id);
            result.skipped.push(r.id);
            continue;
          }
          try {
            await publish(r);
          } catch (err) {
            markFail.run(String(err?.message ?? err), r.id);
            blocked.add(r.aggregate);
            result.failed.push(r.id);
            continue;
          }
          markOk.run(now, r.id, workerId);
          result.published.push(r.id);
        }
        return result;
      }
    `,
    tests: [
      t('a failure holds back later events of the same aggregate', `${DB}\n${has('relayOnce')}
        addEvent('order:1', 'order.placed', { n: 1 }); addEvent('order:2', 'order.placed', { n: 2 });
        addEvent('order:1', 'order.paid', { n: 3 }); addEvent('order:3', 'order.placed', { n: 4 });
        addEvent('order:2', 'order.paid', { n: 5 });
        const seen = []; let failOnce = true;
        const publish = async (ev) => {
          await null;
          if (ev.id === 2 && failOnce) { failOnce = false; throw new Error('broker timeout'); }
          seen.push(ev.aggregate + ' ' + ev.type + ' ' + ev.payload.n);
        };
        assert.deepStrictEqual(await mod.relayOnce(db, publish, { workerId: 'A', now: 1000, leaseMs: 30000, limit: 10 }), { published: [1, 3, 4], failed: [2], skipped: [5] });
        assert.equal(row(2).attempts, 1); assert.equal(row(2).last_error, 'broker timeout'); assert.equal(row(2).claimed_by, null);
        assert.equal(row(5).published_at, null); assert.equal(row(5).claimed_by, null, 'skipped rows are released, not left leased');
        assert.equal(row(1).published_at, 1000);
        assert.deepStrictEqual(await mod.relayOnce(db, publish, { workerId: 'A', now: 2000, leaseMs: 30000, limit: 10 }), { published: [2, 5], failed: [], skipped: [] });
        assert.deepStrictEqual(seen, ['order:1 order.placed 1', 'order:1 order.paid 3', 'order:3 order.placed 4', 'order:2 order.placed 2', 'order:2 order.paid 5']);`),
      t('respects limit and leases held by other workers', `${DB}\n${has('relayOnce')}
        for (let i = 1; i <= 4; i++) addEvent('order:' + i, 'order.placed', { n: i });
        db.prepare("UPDATE outbox SET claimed_by = 'B', claimed_until = 5000 WHERE id = 1").run();
        const seen = [];
        const out = await mod.relayOnce(db, async (ev) => { seen.push(ev.id); }, { workerId: 'A', now: 1000, leaseMs: 1000, limit: 2 });
        assert.deepStrictEqual(out, { published: [2, 3], failed: [], skipped: [] });
        assert.deepStrictEqual(seen, [2, 3]);
        assert.equal(row(1).claimed_by, 'B', 'B still holds row 1');
        assert.deepStrictEqual(await mod.relayOnce(db, async () => {}, { workerId: 'A', now: 1000, leaseMs: 1000, limit: 5 }), { published: [4], failed: [], skipped: [] });
        assert.deepStrictEqual(await mod.relayOnce(db, async () => {}, { workerId: 'A', now: 1000, leaseMs: 1000, limit: 5 }), { published: [], failed: [], skipped: [] });`),
      t('attempts accumulate across runs while the aggregate stays blocked', `${DB} ${has('relayOnce')} addEvent('order:1', 'order.placed', { n: 1 }); addEvent('order:2', 'order.placed', { n: 2 }); addEvent('order:1', 'order.paid', { n: 3 }); const publish = async (ev) => { if (ev.aggregate === 'order:1') throw new Error('rejected ' + ev.payload.n); }; assert.deepStrictEqual(await mod.relayOnce(db, publish, { workerId: 'A', now: 10, leaseMs: 100, limit: 10 }), { published: [2], failed: [1], skipped: [3] }); assert.deepStrictEqual(await mod.relayOnce(db, publish, { workerId: 'A', now: 20, leaseMs: 100, limit: 10 }), { published: [], failed: [1], skipped: [3] }); assert.equal(row(1).attempts, 2); assert.equal(row(1).last_error, 'rejected 1'); assert.equal(row(3).attempts, 0); assert.equal(row(3).claimed_by, null); assert.equal(row(2).published_at, 10);`),
    ],
    hints: ['Reuse the claim statement, then loop over the rows in id order.', 'Keep a `Set` of blocked aggregates for this run.', 'Prepare the three UPDATE statements (release, success, failure) once, before the loop.'],
    explanation: 'This relay gives at-least-once publishing with per-aggregate ordering: a failed `order.placed` is retried before its `order.paid` can go out. Releasing skipped rows immediately (instead of letting their leases expire) means the next run retries them in the right order without waiting.',
    skills: ['background-jobs', 'sql-transactions'],
  }),
  fnEx({
    slug: 'plan-publish',
    title: 'Plan an ordered publish',
    reviewOf: ref(M, 'transactional-outbox', 'relay-once'),
    prompt: 'Export `planPublish(rows, failingIds)` to dry-run the relay\'s ordering rule. `rows` is an array of `{ id, aggregate }` in any order; `failingIds` lists ids whose publish will fail. Process rows in ascending `id`. A failing row goes to `failed` and blocks its aggregate; any later row of a blocked aggregate goes to `skipped`; everything else goes to `published`. Return `{ published, failed, skipped }`.',
    fn: 'planPublish',
    cases: [
      { args: [[{ id: 5, aggregate: 'order:2' }, { id: 1, aggregate: 'order:1' }, { id: 3, aggregate: 'order:1' }, { id: 2, aggregate: 'order:2' }, { id: 4, aggregate: 'order:3' }], [2]],
        expect: { published: [1, 3, 4], failed: [2], skipped: [5] } },
      { args: [[{ id: 1, aggregate: 'a' }, { id: 2, aggregate: 'a' }, { id: 3, aggregate: 'a' }], [1, 3]], expect: { published: [], failed: [1], skipped: [2, 3] } },
      { args: [[{ id: 1, aggregate: 'a' }, { id: 2, aggregate: 'b' }], [2]], expect: { published: [1], failed: [2], skipped: [] } },
      { args: [[], [1]], expect: { published: [], failed: [], skipped: [] } },
    ],
    starter: S('planPublish(rows, failingIds)'),
    solution: code`
      export function planPublish(rows, failingIds) {
        const failing = new Set(failingIds);
        const blocked = new Set();
        const out = { published: [], failed: [], skipped: [] };
        for (const r of [...rows].sort((a, b) => a.id - b.id)) {
          if (blocked.has(r.aggregate)) out.skipped.push(r.id);
          else if (failing.has(r.id)) {
            out.failed.push(r.id);
            blocked.add(r.aggregate);
          } else out.published.push(r.id);
        }
        return out;
      }
    `,
    hints: ['Sort a copy by id first.', 'Check "blocked" before "failing": a row behind a failure is skipped even if it would also fail.'],
    explanation: 'Separating the ordering rule from the database makes it easy to reason about: one failure for an aggregate holds everything after it, while other aggregates keep flowing. Row 3 in the second case is skipped, not failed, because it is never attempted.',
    skills: ['background-jobs'],
  }),
]);

// ---------- Lesson 2: observability ----------

const PCTL = code`
  function percentile(values, p) {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
    return sorted[rank - 1];
  }
`;

const observability = lesson('job-observability', 'Observing jobs in production', `
## You cannot see a background job fail

When a request fails, a user sees an error. When a job fails, nobody sees anything until a customer asks why their invoice never arrived. Background work needs deliberate **observability**: logs, metrics, and alerts designed for queues.

### The metrics that matter

- **Depth**: how many jobs are waiting. Useful, but a deep queue of fresh jobs can be perfectly healthy.
- **Lag** (age of the oldest waiting job): how late work is running. This is the one users feel, and usually the best alert.
- **Throughput**: completions per minute. If lag rises while throughput is flat, you need more capacity or something got slower.
- **Error rate**: failed attempts as a share of all finished attempts, per job name.
- **Run time percentiles** (p50, p95): how long handlers take. Report wait time (start minus enqueue) and run time (finish minus start) **separately**; mixing them makes a backlog look like slow code.
- **Dead-letter size** and **stuck jobs** (running far longer than normal, often a worker that died holding a lease).

### Worked example: nearest-rank percentile

\`\`\`js
function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1];
}
percentile([120, 90, 5000, 110, 100], 95); // sorted [90, 100, 110, 120, 5000], rank 5 -> 5000
\`\`\`

Copy before sorting (do not reorder the caller's array), sort **numerically** (the default sort compares strings, so 5000 sorts before 90), then pick the value at the nearest rank. The p95 of 5000 ms says one run in twenty is very slow, which an average of 1084 ms would hide.

### Structured logs per run

Log one line when a job starts and one when it finishes, as objects rather than prose: job id, name, attempt, outcome, error message, and duration. With a fake clock, the duration is deterministic and testable. When an alert fires, these lines answer "which jobs, which attempt, which error" without guessing.

### Common mistakes

- Alerting on depth alone, so a harmless burst pages someone at 3 a.m. while a slow trickle of very old jobs goes unnoticed.
- Measuring run time from enqueue time, so a backlog looks like slow handlers.
- Sorting numbers with the default \`sort()\`.
- Logging only failures, so there is no baseline to compare against.
`, [
  quiz({
    slug: 'quiz-lag-vs-depth',
    prompt: 'Which single metric best tells you that users are waiting too long for background work?',
    options: [
      'The age of the oldest waiting job (queue lag)',
      'The number of jobs in the queue (depth)',
      'The number of worker processes',
      'The total number of jobs completed since the last deploy',
    ],
    answer: 0,
    hints: ['10,000 jobs that are 2 seconds old vs 5 jobs that are 2 hours old.'],
    explanation: 'Lag measures lateness directly. Depth depends on traffic: a big burst of fresh jobs is fine, while a small queue that has not moved in an hour is an incident.',
  }),
  flashcard({
    slug: 'card-job-log-fields',
    front: 'Which fields belong in the structured log line written when a job finishes?',
    back: 'Job id, job name, attempt number, outcome (ok or error), error message if any, and duration in ms. A correlation id that links back to the request that enqueued it is a bonus.',
    explanation: 'With those fields you can filter by job name, follow one job across attempts, and compute error rates and percentiles straight from the logs.',
  }),
  matchEx({
    slug: 'match-metrics',
    title: 'Metrics and the questions they answer',
    prompt: 'Match each metric with the question it answers.',
    pairs: [
      ['Queue depth', 'How many jobs are waiting right now?'],
      ['Oldest job age (lag)', 'How late is the most delayed waiting job?'],
      ['Throughput', 'How many jobs finish per minute?'],
      ['Error rate', 'What share of attempts fail?'],
      ['p95 run time', 'How slow are the slowest typical runs?'],
      ['Dead-letter size', 'How many jobs need a human?'],
    ],
    explanation: 'Each metric covers a different failure: backlog (depth, lag), capacity (throughput), correctness (error rate, DLQ), and performance (percentiles).',
  }),
  fnEx({
    slug: 'queue-metrics',
    title: 'Per-queue metrics',
    prompt: 'Export `queueMetrics(jobs, now)`. Each job is `{ queue, status, enqueuedAt }` with status `queued`, `active`, `completed`, or `dead`. Return an object with one entry per queue that appears: `{ depth, inFlight, lagMs, dead }`, where `depth` counts queued jobs, `inFlight` counts active ones, `dead` counts dead ones, and `lagMs` is `now - enqueuedAt` of the oldest queued job (0 when none are queued).',
    fn: 'queueMetrics',
    cases: [
      { args: [[
        { queue: 'email', status: 'queued', enqueuedAt: 1000 }, { queue: 'email', status: 'queued', enqueuedAt: 400 },
        { queue: 'email', status: 'active', enqueuedAt: 100 }, { queue: 'reports', status: 'dead', enqueuedAt: 0 },
        { queue: 'reports', status: 'completed', enqueuedAt: 50 }, { queue: 'email', status: 'dead', enqueuedAt: 10 },
      ], 2000], expect: { email: { depth: 2, inFlight: 1, lagMs: 1600, dead: 1 }, reports: { depth: 0, inFlight: 0, lagMs: 0, dead: 1 } } },
      { args: [[], 10], expect: {} },
      { args: [[{ queue: 'q', status: 'queued', enqueuedAt: 10 }], 10], expect: { q: { depth: 1, inFlight: 0, lagMs: 0, dead: 0 } } },
    ],
    starter: S('queueMetrics(jobs, now)'),
    solution: code`
      export function queueMetrics(jobs, now) {
        const out = {};
        const oldest = {};
        for (const job of jobs) {
          const m = (out[job.queue] ??= { depth: 0, inFlight: 0, lagMs: 0, dead: 0 });
          if (job.status === 'queued') {
            m.depth += 1;
            oldest[job.queue] = Math.min(oldest[job.queue] ?? Infinity, job.enqueuedAt);
          } else if (job.status === 'active') m.inFlight += 1;
          else if (job.status === 'dead') m.dead += 1;
        }
        for (const [queue, at] of Object.entries(oldest)) out[queue].lagMs = now - at;
        return out;
      }
    `,
    hints: ['Create each queue\'s entry the first time you see it, even for completed jobs.', 'Track the smallest `enqueuedAt` among queued jobs per queue.'],
    explanation: 'Splitting metrics per queue is what makes them actionable: "email lag is 27 minutes" points at one set of workers, while a single global number would blur email into reports.',
    skills: ['observability', 'data-transformation'],
  }),
  fnEx({
    slug: 'percentile',
    title: 'Nearest-rank percentile',
    difficulty: 1,
    prompt: 'Export `percentile(values, p)` using the nearest-rank method: sort a **copy** numerically, take `rank = max(1, ceil(p / 100 * n))`, and return the value at position `rank - 1`. Return `null` for an empty array.',
    fn: 'percentile',
    cases: [
      { args: [[5, 1, 3, 2, 4], 50], expect: 3 },
      { args: [[5, 1, 3, 2, 4], 95], expect: 5 },
      { args: [[120, 90, 5000, 110, 100], 50], expect: 110 },
      { args: [[], 50], expect: null },
      { args: [[7], 99], expect: 7 },
      { args: [[10, 20, 30, 40], 25], expect: 10 },
      { args: [[10, 20, 30, 40], 0], expect: 10 },
      { args: [[10, 20, 30, 40], 100], expect: 40 },
      { args: [[9, 100, 25], 50], expect: 25 },
    ],
    starter: S('percentile(values, p)'),
    solution: `export ${PCTL}\n`,
    hints: ['`sort((a, b) => a - b)` sorts numbers; the default sort compares them as strings.'],
    explanation: 'Nearest-rank always returns a value that actually occurred, which makes it easy to explain ("one run took this long"). The last case catches the default string sort, which would put 100 before 25.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'latency-report',
    title: 'Wait time vs run time',
    prompt: 'Export `latencyReport(runs)`. Each run is `{ name, enqueuedAt, startedAt, finishedAt }`. For each job name return `{ count, waitP50, waitP95, runP50, runP95 }`, where wait is `startedAt - enqueuedAt` and run is `finishedAt - startedAt`, using nearest-rank percentiles.',
    fn: 'latencyReport',
    cases: [
      { args: [[
        { name: 'resize', enqueuedAt: 0, startedAt: 10, finishedAt: 110 },
        { name: 'resize', enqueuedAt: 0, startedAt: 20, finishedAt: 140 },
        { name: 'email', enqueuedAt: 0, startedAt: 0, finishedAt: 50 },
        { name: 'resize', enqueuedAt: 5, startedAt: 35, finishedAt: 145 },
        { name: 'resize', enqueuedAt: 10, startedAt: 50, finishedAt: 140 },
        { name: 'resize', enqueuedAt: 0, startedAt: 1000, finishedAt: 6000 },
      ]], expect: {
        resize: { count: 5, waitP50: 30, waitP95: 1000, runP50: 110, runP95: 5000 },
        email: { count: 1, waitP50: 0, waitP95: 0, runP50: 50, runP95: 50 },
      } },
      { args: [[]], expect: {} },
      { args: [[{"name":"thumb","enqueuedAt":0,"startedAt":40,"finishedAt":45},{"name":"thumb","enqueuedAt":0,"startedAt":10,"finishedAt":25},{"name":"pdf","enqueuedAt":100,"startedAt":100,"finishedAt":400},{"name":"thumb","enqueuedAt":5,"startedAt":35,"finishedAt":60},{"name":"thumb","enqueuedAt":0,"startedAt":20,"finishedAt":55}]], expect: {"thumb":{"count":4,"waitP50":20,"waitP95":40,"runP50":15,"runP95":35},"pdf":{"count":1,"waitP50":0,"waitP95":0,"runP50":300,"runP95":300}}, label: "edge: an even count uses nearest rank, not interpolation" },
    ],
    starter: S('latencyReport(runs)', PCTL.replace('function percentile', '// Provided\nfunction percentile')),
    solution: code`
      ${'__PCTL__'}

      export function latencyReport(runs) {
        const groups = {};
        for (const r of runs) {
          const g = (groups[r.name] ??= { waits: [], times: [] });
          g.waits.push(r.startedAt - r.enqueuedAt);
          g.times.push(r.finishedAt - r.startedAt);
        }
        const out = {};
        for (const [name, g] of Object.entries(groups)) {
          out[name] = {
            count: g.waits.length,
            waitP50: percentile(g.waits, 50),
            waitP95: percentile(g.waits, 95),
            runP50: percentile(g.times, 50),
            runP95: percentile(g.times, 95),
          };
        }
        return out;
      }
    `.replace('__PCTL__', () => PCTL),
    hints: ['Group the waits and run times by name first.', '`percentile` is provided in the starter.'],
    explanation: 'Separating wait from run time tells you which fix to reach for: high wait with normal run time means add workers; high run time means a handler or its dependency got slower, and more workers may make it worse.',
    skills: ['observability', 'data-transformation'],
  }),
  codeEx({
    slug: 'instrument',
    title: 'Structured logs around a handler',
    prompt:
      'Export `instrument(name, handler, { clock, log })` returning `async (job) => result`, where `job` is `{ id, attempt, payload }`.\n\n' +
      '- Before running, call `log({ event: "job.start", job: job.id, name, attempt: job.attempt, at: clock.now() })`.\n' +
      '- Run `await handler(job)`. On success call `log({ event: "job.finish", job: job.id, name, attempt, outcome: "ok", durationMs })` and return the result.\n' +
      '- On failure call `log({ event: "job.finish", job: job.id, name, attempt, outcome: "error", error: err.message, durationMs })` and rethrow.\n\n' +
      '`durationMs` is `clock.now()` at the end minus `clock.now()` at the start.',
    starter: S('instrument(name, handler, { clock, log })'),
    solution: code`
      export function instrument(name, handler, { clock, log }) {
        return async (job) => {
          const startedAt = clock.now();
          const base = { job: job.id, name, attempt: job.attempt };
          log({ event: 'job.start', ...base, at: startedAt });
          try {
            const result = await handler(job);
            log({ event: 'job.finish', ...base, outcome: 'ok', durationMs: clock.now() - startedAt });
            return result;
          } catch (err) {
            log({ event: 'job.finish', ...base, outcome: 'error', error: err.message, durationMs: clock.now() - startedAt });
            throw err;
          }
        };
      }
    `,
    tests: [
      t('logs start and finish with a fake-clock duration', `${CLOCK}\n${has('instrument')}
        const clock = makeClock(1000); const lines = [];
        const run = mod.instrument('resize', async (job) => { clock.advance(250); return job.payload.w * 2; }, { clock, log: (l) => lines.push(l) });
        assert.equal(await run({ id: 'j1', attempt: 1, payload: { w: 2 } }), 4);
        assert.deepStrictEqual(lines, [
          { event: 'job.start', job: 'j1', name: 'resize', attempt: 1, at: 1000 },
          { event: 'job.finish', job: 'j1', name: 'resize', attempt: 1, outcome: 'ok', durationMs: 250 },
        ]);`),
      t('logs errors and rethrows', `${CLOCK}\n${has('instrument')}
        const clock = makeClock(0); const lines = [];
        const run = mod.instrument('charge', async () => { clock.advance(40); throw new Error('card declined'); }, { clock, log: (l) => lines.push(l) });
        await assert.rejects(run({ id: 'j2', attempt: 3, payload: {} }), /card declined/);
        assert.deepStrictEqual(lines[1], { event: 'job.finish', job: 'j2', name: 'charge', attempt: 3, outcome: 'error', error: 'card declined', durationMs: 40 });
        assert.equal(lines.length, 2);`),
      t('the handler gets the whole job after start is logged; each call has its own timing', `${CLOCK} ${has('instrument')} const clock = makeClock(50); const lines = []; let seen = null; const run = mod.instrument('sync', async (job) => { seen = job; if (lines.length !== 1) throw new Error('start must be logged first'); clock.advance(5); return 'done'; }, { clock, log: (l) => lines.push(l) }); const job = { id: 'k', attempt: 2, payload: { a: 1 } }; assert.equal(await run(job), 'done'); assert.equal(seen, job); clock.advance(100); lines.length = 0; await run({ id: 'k2', attempt: 1, payload: {} }); assert.deepStrictEqual(lines, [{ event: 'job.start', job: 'k2', name: 'sync', attempt: 1, at: 155 }, { event: 'job.finish', job: 'k2', name: 'sync', attempt: 1, outcome: 'ok', durationMs: 5 }]);`),
    ],
    hints: ['Read the clock once at the start and once in each finish branch.', 'Log inside `try` after the await, and inside `catch` before rethrowing.'],
    explanation: 'Wrapping handlers keeps logging consistent across every job type, and the injected clock makes durations exact in tests. Rethrowing matters: the wrapper observes failures, it must not swallow them, or the worker would ack a failed job.',
    skills: ['observability', 'higher-order-functions'],
  }),
  stepsEx({
    slug: 'worked-lag-alert',
    title: 'Investigating a lag alert',
    prompt: 'At 14:05 an alert fires: `email` queue lag is 12 minutes (normally under 10 seconds). Work through the dashboards.',
    steps: [
      { text: 'Depth is 9,000 and rising. Throughput is flat at 300 per minute, the same as yesterday.',
        question: 'Flat throughput with rising depth suggests what?', options: ['More work is arriving than the workers can finish', 'Workers have crashed completely and nothing is being processed', 'The alert is wrong'], answer: 0 },
      { text: 'Arrivals jumped to 900 per minute at 14:00. Throughput did not change, so the backlog grows by about 600 per minute. Next, the latency report: wait p95 is 11 minutes, run p95 is 180 ms, same as yesterday.',
        question: 'What do normal run times tell you?', options: ['Handlers are healthy; this is a capacity problem', 'The email provider is slow, so every handler is timing out', 'The queue is corrupted'], answer: 0 },
      { text: 'Run time is normal, so the provider is fine and the handlers are not slower. The logs show the 14:00 spike is a marketing batch of 36,000 newsletters on the same queue as password resets.',
        question: 'What is the best fix?', options: ['Move bulk newsletters to their own lower-priority queue and scale that separately', 'Delete the queued newsletters', 'Raise the alert threshold'], answer: 0 },
      { text: 'Separate queues (or priorities) stop a bulk batch from delaying urgent mail, and the lag alert now distinguishes the two. Wait time vs run time, plus throughput vs arrivals, pinned this down in minutes.' },
    ],
    hints: ['Compare arrivals with completions, then wait time with run time.'],
    explanation: 'The investigation follows the metrics in order: lag says users are waiting, throughput vs arrivals says capacity, and wait vs run time rules out slow handlers. Each metric narrows the cause.',
  }),
  parsonsEx({
    slug: 'parsons-log-run',
    title: 'Log the outcome of a run',
    prompt: 'Arrange the lines into `runLogged(job, handler, clock, log)`, which logs one finish line with the outcome and the run duration, and rethrows errors.',
    lines: [
      'async function runLogged(job, handler, clock, log) {',
      '  const startedAt = clock.now();',
      '  try {',
      '    const result = await handler(job.payload);',
      "    log({ event: 'job.finish', job: job.id, outcome: 'ok', durationMs: clock.now() - startedAt });",
      '    return result;',
      '  } catch (err) {',
      "    log({ event: 'job.finish', job: job.id, outcome: 'error', error: err.message, durationMs: clock.now() - startedAt });",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ['  const startedAt = job.enqueuedAt;'],
    hints: ['Run time starts when the handler starts, not when the job was enqueued.'],
    explanation: 'The start time is read just before the handler runs, so the duration is pure run time. The distractor measures from enqueue time, which mixes queue wait into run time and makes a backlog look like slow code.',
    skills: ['observability'],
  }),
  spotEx({
    slug: 'spot-run-time-from-enqueue',
    title: 'Handlers that look slow during a backlog',
    prompt: 'During a backlog, the `job_run_ms` dashboard jumps from 200 ms to 40 s, yet the handler code and its downstream calls are as fast as ever. Click the buggy line.',
    code: code`
      function recordRun(job, metrics, now) {
        const waitMs = job.startedAt - job.enqueuedAt;
        const runMs = now - job.enqueuedAt;
        metrics.observe('job_wait_ms', waitMs);
        metrics.observe('job_run_ms', runMs);
      }`,
    bugLines: [3],
    hints: ['Which timestamp marks the start of the run itself?'],
    explanation: 'Line 3 measures from `enqueuedAt`, so time spent waiting in the queue is counted as run time. It should be `now - job.startedAt`. With the fix, the backlog shows up in `job_wait_ms`, where it belongs.',
    skills: ['debugging', 'observability'],
  }),
  fnEx({
    slug: 'evaluate-alerts',
    title: 'Evaluate alert rules',
    prompt: 'Export `evaluateAlerts(snapshot, rules)`. `snapshot` maps queue names to metric objects (for example `{ email: { lagMs: 120000, errorRate: 0.02 } }`). Each rule is `{ name, queue, metric, op, threshold }` with `op` one of `">"`, `">="`, `"<"`, `"<="`. Return the names of rules that fire, in rule order. A rule whose queue or metric is missing from the snapshot does not fire.',
    fn: 'evaluateAlerts',
    cases: [
      { args: [
        { email: { lagMs: 120000, depth: 50, errorRate: 0.02 }, reports: { lagMs: 1000, depth: 0, errorRate: 0.3 } },
        [
          { name: 'email-lag', queue: 'email', metric: 'lagMs', op: '>', threshold: 60000 },
          { name: 'email-errors', queue: 'email', metric: 'errorRate', op: '>=', threshold: 0.05 },
          { name: 'reports-errors', queue: 'reports', metric: 'errorRate', op: '>=', threshold: 0.3 },
          { name: 'reports-idle', queue: 'reports', metric: 'depth', op: '<=', threshold: 0 },
          { name: 'sms-lag', queue: 'sms', metric: 'lagMs', op: '>', threshold: 1 },
          { name: 'email-dead', queue: 'email', metric: 'dead', op: '>', threshold: 0 },
        ],
      ], expect: ['email-lag', 'reports-errors', 'reports-idle'] },
      { args: [{ q: { lagMs: 0 } }, [{ name: 'low', queue: 'q', metric: 'lagMs', op: '<', threshold: 1 }]], expect: ['low'] },
      { args: [{}, []], expect: [] },
    ],
    starter: S('evaluateAlerts(snapshot, rules)'),
    solution: code`
      const OPS = { '>': (a, b) => a > b, '>=': (a, b) => a >= b, '<': (a, b) => a < b, '<=': (a, b) => a <= b };

      export function evaluateAlerts(snapshot, rules) {
        return rules
          .filter((r) => {
            const value = snapshot[r.queue]?.[r.metric];
            return value !== undefined && OPS[r.op](value, r.threshold);
          })
          .map((r) => r.name);
      }
    `,
    hints: ['A lookup table from operator string to comparison function avoids a long `switch`.', 'Optional chaining handles a missing queue.'],
    explanation: 'Keeping alert rules as data means thresholds can change without code changes, and a pure evaluator is trivial to test. Missing metrics do not fire, which avoids alerts on queues that do not exist; in production you would alert separately on "metric missing", since silence can also mean broken reporting.',
    skills: ['observability'],
  }),
  codeEx({
    slug: 'job-monitor',
    title: 'Challenge: a job monitor',
    difficulty: 3,
    prompt:
      'Export `createJobMonitor({ clock, windowMs, stuckAfterMs })` returning event methods and a `snapshot()`:\n\n' +
      '- `enqueued(id, queue)`: the job starts waiting at `clock.now()`. (A failed job can be enqueued again for its retry.)\n' +
      '- `started(id)`: the waiting job becomes in flight at `clock.now()`. Throw if it is not waiting.\n' +
      '- `completed(id)` / `failed(id)`: the in-flight job finishes now; record `{ queue, at, runMs, ok }`. Throw if it is not in flight.\n' +
      '- `snapshot()` returns an object keyed by every queue seen so far: `{ depth, inFlight, lagMs, completed, failed, errorRate, p95RunMs, stuck }`.\n' +
      '  - `depth` waiting jobs; `inFlight` started but unfinished; `lagMs` = now minus the oldest waiting job\'s enqueue time (0 if none).\n' +
      '  - `completed`, `failed`, `errorRate`, `p95RunMs` only count finishes with `at > now - windowMs`. `errorRate = failed / (completed + failed)` rounded to 3 decimals (0 when there are none). `p95RunMs` is the nearest-rank p95 of their run times, or `null`.\n' +
      '  - `stuck`: ids of in-flight jobs with `now - startedAt > stuckAfterMs`, in the order they started.',
    starter: S('createJobMonitor({ clock, windowMs, stuckAfterMs })'),
    solution: code`
      ${'__PCTL__'}

      export function createJobMonitor({ clock, windowMs, stuckAfterMs }) {
        const waiting = new Map();
        const active = new Map();
        const finished = [];
        const queues = new Set();
        const finish = (id, ok) => {
          const a = active.get(id);
          if (!a) throw new Error('job ' + id + ' is not in flight');
          active.delete(id);
          const now = clock.now();
          finished.push({ queue: a.queue, at: now, runMs: now - a.startedAt, ok });
        };
        return {
          enqueued(id, queue) {
            queues.add(queue);
            waiting.set(id, { queue, enqueuedAt: clock.now() });
          },
          started(id) {
            const w = waiting.get(id);
            if (!w) throw new Error('job ' + id + ' is not waiting');
            waiting.delete(id);
            active.set(id, { queue: w.queue, startedAt: clock.now() });
          },
          completed(id) {
            finish(id, true);
          },
          failed(id) {
            finish(id, false);
          },
          snapshot() {
            const now = clock.now();
            const out = {};
            for (const q of queues) {
              const w = [...waiting.values()].filter((x) => x.queue === q);
              const recent = finished.filter((f) => f.queue === q && f.at > now - windowMs);
              const completed = recent.filter((f) => f.ok).length;
              const failed = recent.length - completed;
              out[q] = {
                depth: w.length,
                inFlight: [...active.values()].filter((a) => a.queue === q).length,
                lagMs: w.length ? now - Math.min(...w.map((x) => x.enqueuedAt)) : 0,
                completed,
                failed,
                errorRate: recent.length ? Math.round((failed / recent.length) * 1000) / 1000 : 0,
                p95RunMs: percentile(recent.map((f) => f.runMs), 95),
                stuck: [...active].filter(([, a]) => a.queue === q && now - a.startedAt > stuckAfterMs).map(([id]) => id),
              };
            }
            return out;
          },
        };
      }
    `.replace('__PCTL__', () => PCTL),
    tests: [
      t('tracks depth, lag, errors, percentiles, and stuck jobs', `${CLOCK}\n${has('createJobMonitor')}
        const clock = makeClock(0);
        const m = mod.createJobMonitor({ clock, windowMs: 60000, stuckAfterMs: 500 });
        m.enqueued('a', 'email'); m.enqueued('b', 'email'); m.enqueued('c', 'email'); m.enqueued('d', 'reports');
        clock.advance(100); m.started('a'); m.started('d');
        clock.advance(200); m.completed('a'); m.started('b');
        clock.advance(1000); m.failed('b');
        assert.deepStrictEqual(m.snapshot(), {
          email: { depth: 1, inFlight: 0, lagMs: 1300, completed: 1, failed: 1, errorRate: 0.5, p95RunMs: 1000, stuck: [] },
          reports: { depth: 0, inFlight: 1, lagMs: 0, completed: 0, failed: 0, errorRate: 0, p95RunMs: null, stuck: ['d'] },
        });`),
      t('old finishes leave the window; retries re-enter the queue', `${CLOCK}\n${has('createJobMonitor')}
        const clock = makeClock(0);
        const m = mod.createJobMonitor({ clock, windowMs: 1000, stuckAfterMs: 10000 });
        m.enqueued('x', 'q'); m.started('x'); clock.advance(10); m.failed('x');
        m.enqueued('y', 'q'); m.started('y'); clock.advance(20); m.completed('y');
        m.enqueued('z', 'q'); m.started('z'); clock.advance(5); m.completed('z');
        let s = m.snapshot().q;
        assert.equal(s.errorRate, 0.333); assert.equal(s.p95RunMs, 20); assert.equal(s.completed, 2);
        clock.set(1010);
        s = m.snapshot().q;
        assert.deepStrictEqual([s.completed, s.failed], [2, 0], 'the failure at t=10 is now outside the window');
        clock.set(1035);
        s = m.snapshot().q;
        assert.deepStrictEqual([s.completed, s.failed, s.errorRate, s.p95RunMs], [0, 0, 0, null]);
        m.enqueued('x', 'q');
        assert.equal(m.snapshot().q.depth, 1, 'a retry is waiting again');
        assert.throws(() => m.completed('x'), Error);
        assert.throws(() => m.started('nope'), Error);`),
      t('lag uses the oldest waiting job; stuck is strict and in start order', `${CLOCK} ${has('createJobMonitor')} const clock = makeClock(0); const m = mod.createJobMonitor({ clock, windowMs: 1000, stuckAfterMs: 100 }); const idle = { completed: 0, failed: 0, errorRate: 0, p95RunMs: null }; m.enqueued('a', 'q'); clock.advance(10); m.enqueued('b', 'q'); m.enqueued('c', 'r'); clock.advance(10); m.started('c'); assert.deepStrictEqual(m.snapshot(), { q: { depth: 2, inFlight: 0, lagMs: 20, ...idle, stuck: [] }, r: { depth: 0, inFlight: 1, lagMs: 0, ...idle, stuck: [] } }); clock.set(120); assert.deepStrictEqual(m.snapshot().r.stuck, [], 'exactly stuckAfterMs is not stuck yet'); m.started('b'); clock.set(121); m.started('a'); clock.set(321); assert.deepStrictEqual(m.snapshot(), { q: { depth: 0, inFlight: 2, lagMs: 0, ...idle, stuck: ['b', 'a'] }, r: { depth: 0, inFlight: 1, lagMs: 0, ...idle, stuck: ['c'] } });`),
    ],
    hints: ['Keep three structures: waiting jobs, in-flight jobs, and a list of finishes.', 'Compute everything in `snapshot()` from those structures at `clock.now()`.', 'A `Map` preserves insertion order, which gives the "order they started" for `stuck`.'],
    explanation: 'This monitor computes the core queue health signals from four lifecycle events: depth and lag for backlog, windowed error rate and p95 for quality and speed, and stuck jobs for dead workers. Feeding it from the worker loop gives you a dashboard and alert input with no extra infrastructure.',
    skills: ['observability', 'background-jobs'],
  }),
  fnEx({
    slug: 'detect-stuck',
    title: 'Find stuck jobs from heartbeats',
    reviewOf: ref(M, 'job-observability', 'job-monitor'),
    prompt:
      'Long jobs send heartbeats while they run. Export `detectStuckJobs(events, now, timeoutMs)`. `events` is a time-ordered list of `{ type, id, at }` with type `started`, `heartbeat`, `completed`, or `failed`. A job is running from `started` until `completed` or `failed` (it may start again later, for a retry). Its last-seen time is its latest `started` or `heartbeat`. Return the ids of running jobs with `now - lastSeen > timeoutMs`, sorted by last-seen time (most overdue first), ties by id.',
    fn: 'detectStuckJobs',
    cases: [
      { args: [[
        { type: 'started', id: 'a', at: 0 }, { type: 'started', id: 'b', at: 100 }, { type: 'completed', id: 'b', at: 200 },
        { type: 'started', id: 'c', at: 300 }, { type: 'started', id: 'e', at: 0 }, { type: 'failed', id: 'e', at: 50 },
        { type: 'heartbeat', id: 'a', at: 5000 }, { type: 'started', id: 'f', at: 300 }, { type: 'started', id: 'e', at: 6000 },
      ], 7000, 3000], expect: ['c', 'f'] },
      { args: [[{ type: 'started', id: 'z', at: 0 }, { type: 'started', id: 'y', at: 10 }], 5000, 1000], expect: ['z', 'y'] },
      { args: [[{ type: 'started', id: 'q', at: 0 }], 1000, 1000], expect: [] },
      { args: [[], 10, 1], expect: [] },
    ],
    starter: S('detectStuckJobs(events, now, timeoutMs)'),
    solution: code`
      export function detectStuckJobs(events, now, timeoutMs) {
        const running = new Map();
        for (const e of events) {
          if (e.type === 'started') running.set(e.id, e.at);
          else if (e.type === 'heartbeat' && running.has(e.id)) running.set(e.id, e.at);
          else if (e.type === 'completed' || e.type === 'failed') running.delete(e.id);
        }
        return [...running]
          .filter(([, seen]) => now - seen > timeoutMs)
          .sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
          .map(([id]) => id);
      }
    `,
    hints: ['Replay the events into a `Map` from id to last-seen time; delete on completed or failed.', 'Ignore heartbeats for jobs that are not running.'],
    explanation: 'Heartbeats separate "slow" from "dead": job `a` has run for 7 seconds but reported in recently, so it is fine, while `c` has been silent for 6.7 seconds. A stuck job usually means a worker died holding a lease; detecting it lets you alert and release the work.',
    skills: ['observability', 'background-jobs'],
  }),
]);

export default module_(M, 'Outbox & Observability', [outbox, observability]);
