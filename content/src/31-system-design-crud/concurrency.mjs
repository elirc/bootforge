import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, S, withSchema, USABLE, CLOCK } from './_crud.mjs';

const M = 'concurrency';

// A database wrapper whose standalone SELECTs return stale answers: a plain-JS simulation of
// another request committing between your check and your write.
const STALE = (n) =>
  `const staleRow = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : ${n}) }); const stale = { exec: (s) => db.exec(s), prepare: (sql) => (/^\\s*select/i.test(sql) ? { get: () => staleRow, all: () => [staleRow] } : db.prepare(sql)) };`;

const USERS_SQL = 'CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT UNIQUE);';
const EVENTS_SQL =
  'CREATE TABLE events(id INTEGER PRIMARY KEY, remaining INTEGER NOT NULL CHECK(remaining >= 0)); ' +
  'CREATE TABLE reservations(event_id INTEGER NOT NULL REFERENCES events(id), user_id TEXT NOT NULL, PRIMARY KEY(event_id, user_id));';
const STOCK_SQL = 'CREATE TABLE stock(sku TEXT NOT NULL, warehouse TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty >= 0), PRIMARY KEY(sku, warehouse));';
const ORDER_SQL =
  'CREATE TABLE products(sku TEXT PRIMARY KEY, stock INTEGER NOT NULL CHECK(stock >= 0)); ' +
  'CREATE TABLE orders(id TEXT PRIMARY KEY, total_items INTEGER NOT NULL); ' +
  'CREATE TABLE order_items(order_id TEXT NOT NULL REFERENCES orders(id), sku TEXT NOT NULL REFERENCES products(sku), qty INTEGER NOT NULL, PRIMARY KEY(order_id, sku));';
const ORD = `${withSchema(ORDER_SQL)} db.exec("INSERT INTO products VALUES ('mug', 3), ('tee', 1), ('cap', 0)");`;

// ---------- Lesson 1: races, unique constraints, atomic updates ----------

const racesAtomic = lesson(
  'races-atomic',
  'Races, unique constraints and atomic updates',
  `
## What you already know

- **Asynchronous JavaScript**: two async operations can interleave at every \`await\`.
- **SQL & Data Modeling** and **Full-Stack CRUD Patterns**: \`UNIQUE\` constraints, transactions, and \`changes\` after an \`UPDATE\`.
- **Full-Stack CRUD Patterns** (data layer): optimistic concurrency with a \`version\` column, which the next lesson builds on.
- **System Design Fundamentals**: once you run several app servers behind a load balancer, requests for the same row really do run at the same time.

## Check-then-act is a race

Most CRUD bugs under load have the same shape: **read something, decide, then write**. Between the read and the write another request can change the world.

\`\`\`text
Request A: SELECT ... WHERE email = 'x'   -> none
Request B: SELECT ... WHERE email = 'x'   -> none
Request A: INSERT 'x'                      -> ok
Request B: INSERT 'x'                      -> ok   (duplicate account!)
\`\`\`

Two tools fix nearly all of them:

1. **Let a constraint be the lock.** A \`UNIQUE\` index makes the second insert fail no matter how the requests interleave. The app-level check becomes a nicety for good error messages; the code must still **catch the constraint error** and turn it into a 409.
2. **Make the write conditional and atomic.** Instead of reading a counter and writing \`n - 1\`, write \`UPDATE events SET remaining = remaining - 1 WHERE id = ? AND remaining > 0\` and look at \`changes\`. The database evaluates the condition and the change as one step.

**Transaction boundaries** group several statements so they commit or roll back together (order + order items + stock). Keep them short and never wait on the network inside one. SQLite allows one writer at a time, so a write transaction is effectively serialized; Postgres at the default READ COMMITTED level is not, and a read-modify-write inside a transaction can still lose updates unless the write is conditional or the row is locked (\`SELECT ... FOR UPDATE\`).

In this lesson SQL runs for real; interleavings between "requests" are simulated deterministically in plain JS (including a database wrapper that returns stale reads to mimic a concurrent commit).

### Worked example: an atomic seat reservation

\`\`\`js
function takeSeat(db, eventId) {
  const r = db.prepare(
    'UPDATE events SET remaining = remaining - 1 WHERE id = ? AND remaining > 0'
  ).run(eventId);
  return r.changes === 1;   // false: sold out (or no such event)
}
\`\`\`

Line by line: there is no SELECT. The \`WHERE remaining > 0\` guard and the decrement happen in the same statement, so two buyers for the last seat cannot both succeed: one statement changes a row, the other finds \`remaining = 0\` and changes nothing. A \`CHECK(remaining >= 0)\` constraint is the backstop if some other code path forgets the guard.

### Common mistakes

- Pre-checking uniqueness and assuming the insert cannot fail.
- \`SELECT stock\` in JS, compute \`stock - qty\`, then \`UPDATE ... SET stock = ?\` (a lost update waiting to happen).
- Transactions that span an HTTP call to a payment provider, holding locks for seconds.
- Swallowing every database error as "already exists" instead of matching the constraint.
`,
  [
    quiz({
      slug: 'quiz-check-then-insert',
      prompt: 'Signup code does: if (await findUserByEmail(email)) return 409; await insertUser(email). There is no unique index. Under load you find duplicate accounts. Why?',
      options: [
        'Two requests can both run the lookup before either inserts, so both see "no user" and both insert',
        'The lookup is case-sensitive',
        'JavaScript runs both requests on different threads, so their lookups and inserts interleave freely',
        'The insert ignores the email column',
      ],
      answer: 0,
      hints: ['Draw the timeline of two requests with an await between check and insert.'],
      skills: ['consistency'],
      explanation:
        'Every await is a point where another request can run. Without a constraint, nothing stops the interleaving check A, check B, insert A, insert B. The fix is a UNIQUE index (normalized email) plus catching its error.',
    }),
    quiz({
      slug: 'quiz-atomic-decrement',
      prompt: 'Which statement safely sells one ticket when many buyers race for the last few seats?',
      options: [
        'UPDATE events SET remaining = remaining - 1 WHERE id = ? AND remaining > 0, then check changes',
        'SELECT remaining, then UPDATE events SET remaining = <value - 1> if value > 0',
        'UPDATE events SET remaining = remaining - 1 WHERE id = ?, then check if remaining went negative and fix it',
        'Cache remaining in memory on each app server and decrement there',
      ],
      answer: 0,
      hints: ['The condition and the change must happen in one statement.'],
      skills: ['consistency', 'sql-transactions'],
      explanation:
        'The conditional UPDATE is atomic: the database checks remaining > 0 and decrements in one step, so exactly as many buyers succeed as there were seats. Per-server memory breaks as soon as you run two servers.',
    }),
    quiz({
      slug: 'quiz-unique-is-the-lock',
      prompt: 'With a UNIQUE index on usernames, is the "is this name taken?" SELECT before INSERT still useful?',
      options: [
        'Yes, for a friendly early error, but the INSERT must still catch the UNIQUE violation because the check can be stale',
        'No, it must be removed or it causes deadlocks',
        'Yes, and it makes catching the UNIQUE error unnecessary',
        'No: a SELECT cannot see rows that other transactions have not committed yet, so the check is always wrong and must go',
      ],
      answer: 0,
      hints: ['What happens if another request inserts between the SELECT and the INSERT?'],
      skills: ['consistency'],
      explanation:
        'The constraint is the source of truth; the pre-check is an optimization for UX (live "name available" hints). Code that relies only on the pre-check returns 500s, or worse, under concurrency.',
    }),
    quiz({
      slug: 'quiz-postgres-lost-update',
      prompt: 'On Postgres (READ COMMITTED), a handler runs BEGIN; SELECT balance; UPDATE accounts SET balance = <balance - 10>; COMMIT. Two run concurrently on the same row. What can happen?',
      options: [
        'Both read the same balance and the second UPDATE overwrites the first. Use balance = balance - 10 with a guard, or FOR UPDATE',
        'Nothing: being inside a transaction already makes the two transfers serializable, so Postgres applies them one after another',
        'The second transaction always fails with a UNIQUE violation',
        'Postgres merges both updates automatically',
      ],
      answer: 0,
      hints: ['A transaction groups statements; it does not by default stop others from reading the same row.'],
      skills: ['consistency', 'sql-transactions'],
      explanation:
        'Transactions give atomicity, but the isolation level decides what concurrent readers see. Under READ COMMITTED both transactions read the old value. Conditional or relative updates, row locks or SERIALIZABLE (with retries) fix it. SQLite serializes writers, which hides this bug until you migrate.',
    }),
    outputEx({
      slug: 'output-lost-update',
      prompt: 'This plain-JS simulation interleaves two "requests" step by step. Predict exactly what it prints.',
      code: code`
        let likes = 10;
        // read-modify-write, interleaved
        const seenByA = likes;
        const seenByB = likes;
        likes = seenByA + 1;
        likes = seenByB + 1;
        console.log('read-modify-write:', likes);
        // relative (atomic) update, same interleaving
        let atomic = 10;
        const incA = () => { atomic = atomic + 1; };
        const incB = () => { atomic = atomic + 1; };
        incA();
        incB();
        console.log('atomic:', atomic);
      `,
      difficulty: 1,
      hints: ['Both requests read 10 before either writes.'],
      skills: ['consistency'],
      explanation:
        'Both requests computed 10 + 1 from the same stale read, so one like vanished: 11 instead of 12. The relative update reads and writes in one step (like SET likes = likes + 1 in SQL), so both increments survive.',
    }),
    fnEx({
      slug: 'run-schedule',
      title: 'Simulate a check-then-insert interleaving',
      prompt: code`
        Simulate requests that sign up the **same** email. Export \`runSchedule(schedule, unique)\`. \`schedule\` is a list like \`['A:check', 'B:check', 'A:insert', 'B:insert']\`. Start with 0 rows.
        - \`R:check\` records whether request R saw an existing row (\`rows > 0\`).
        - \`R:insert\`: if R's check saw a row, R's outcome is \`'rejected'\` (the app-level check said "taken"); otherwise, if \`unique\` is true and a row already exists, the outcome is \`'conflict'\` (the constraint fired); otherwise insert (\`rows += 1\`) with outcome \`'inserted'\`. A request that never checked behaves as if it saw nothing.
        Return \`{ rows, outcomes }\` where \`outcomes\` maps each request to its outcome.
      `,
      fn: 'runSchedule',
      cases: [
        { args: [['A:check', 'A:insert', 'B:check', 'B:insert'], false], expect: { rows: 1, outcomes: { A: 'inserted', B: 'rejected' } } },
        { args: [['A:check', 'B:check', 'A:insert', 'B:insert'], false], expect: { rows: 2, outcomes: { A: 'inserted', B: 'inserted' } } },
        { args: [['A:check', 'B:check', 'A:insert', 'B:insert'], true], expect: { rows: 1, outcomes: { A: 'inserted', B: 'conflict' } } },
        { args: [['A:check', 'B:check', 'C:check', 'B:insert', 'A:insert', 'C:insert'], true], expect: { rows: 1, outcomes: { A: 'conflict', B: 'inserted', C: 'conflict' } } },
        { args: [['A:insert', 'B:insert'], true], expect: { rows: 1, outcomes: { A: 'inserted', B: 'conflict' } } },
      ],
      starter: S('runSchedule(schedule, unique)'),
      solution: code`
        export function runSchedule(schedule, unique) {
          let rows = 0;
          const saw = {};
          const outcomes = {};
          for (const step of schedule) {
            const [req, op] = step.split(':');
            if (op === 'check') saw[req] = rows > 0;
            else if (saw[req]) outcomes[req] = 'rejected';
            else if (unique && rows > 0) outcomes[req] = 'conflict';
            else { rows += 1; outcomes[req] = 'inserted'; }
          }
          return { rows, outcomes };
        }
      `,
      hints: ['Keep rows and a saw map; split each step on ":".', 'Order of the insert checks: saw first, then the constraint.'],
      skills: ['consistency'],
      explanation:
        'The simulation shows that the app-level check only helps when the schedule happens to be sequential. With unique = true every interleaving ends with exactly one row; the losers get "conflict", which the API maps to 409.',
    }),
    codeEx({
      slug: 'claim-username',
      title: 'Let the UNIQUE constraint decide',
      prompt:
        'The tests create `users(id INTEGER PRIMARY KEY, username TEXT UNIQUE)` with user 1 named `ana` and users 2 and 3 without names.\n\n' +
        'Export `claimUsername(db, userId, name)`:\n' +
        "- normalize: trim and lower-case; if the result does not match `/^[a-z0-9_]{3,20}$/` return `{ ok: false, error: 'invalid' }`;\n" +
        "- set the user's username; if the UNIQUE constraint fires return `{ ok: false, error: 'taken' }`; if no user row changed return `{ ok: false, error: 'no user' }`; otherwise `{ ok: true, username }`;\n" +
        '- rethrow any other database error.\n\n' +
        'Some tests pass a wrapper whose `SELECT`s are stale (a simulated concurrent request), so a pre-check alone cannot be trusted.',
      starter: S('claimUsername(db, userId, name)'),
      solution: code`
        export function claimUsername(db, userId, name) {
          const username = String(name).trim().toLowerCase();
          if (!/^[a-z0-9_]{3,20}$/.test(username)) return { ok: false, error: 'invalid' };
          try {
            const r = db.prepare('UPDATE users SET username = ? WHERE id = ?').run(username, userId);
            if (r.changes === 0) return { ok: false, error: 'no user' };
            return { ok: true, username };
          } catch (err) {
            if (String(err.message).includes('UNIQUE')) return { ok: false, error: 'taken' };
            throw err;
          }
        }
      `,
      tests: [
        t('claims and normalizes', `${withSchema(USERS_SQL)} db.exec("INSERT INTO users VALUES (1, 'ana'), (2, NULL), (3, NULL)"); assert.equal(typeof mod.claimUsername, 'function', 'export claimUsername');
          assert.deepStrictEqual(mod.claimUsername(db, 2, '  Bob_99 '), { ok: true, username: 'bob_99' });
          assert.equal(db.prepare('SELECT username FROM users WHERE id = 2').get().username, 'bob_99');
          assert.deepStrictEqual(mod.claimUsername(db, 3, 'ANA'), { ok: false, error: 'taken' });
          assert.deepStrictEqual(mod.claimUsername(db, 99, 'zed'), { ok: false, error: 'no user' });
          for (const bad of ['ab', 'a!b', 'x'.repeat(21), '']) assert.deepStrictEqual(mod.claimUsername(db, 3, bad), { ok: false, error: 'invalid' });`),
        t('a stale pre-check cannot cause a duplicate or a crash', `${withSchema(USERS_SQL)} db.exec("INSERT INTO users VALUES (1, 'ana'), (2, NULL), (3, NULL)"); ${STALE(0)}
          assert.deepStrictEqual(mod.claimUsername(stale, 3, 'ana'), { ok: false, error: 'taken' });
          assert.equal(db.prepare("SELECT COUNT(*) AS n FROM users WHERE username = 'ana'").get().n, 1);
          assert.deepStrictEqual(mod.claimUsername(stale, 3, 'cleo'), { ok: true, username: 'cleo' });`),
        t('other errors are not swallowed', `${withSchema(USERS_SQL)} db.exec("INSERT INTO users VALUES (1, 'ana')");
          const broken = { exec: (s) => db.exec(s), prepare: (sql) => (/^\\s*update/i.test(sql) ? { run: () => { throw new Error('disk I/O error'); } } : db.prepare(sql)) };
          assert.throws(() => mod.claimUsername(broken, 1, 'anna'), /disk I\\/O error/);`),
      ],
      hints: ['Validate first, then run the UPDATE inside try/catch.', "Only translate errors whose message contains 'UNIQUE'; rethrow the rest."],
      skills: ['consistency', 'error-handling'],
      explanation:
        'Treating the constraint as the decision point makes the code correct under any interleaving. Matching the specific error matters: swallowing a disk or connection error as "taken" would hide an outage behind a misleading message.',
    }),
    codeEx({
      slug: 'reserve-seat',
      title: 'Reserve a seat atomically',
      reviewOf: ref(M, 'races-atomic', 'place-order'),
      prompt:
        'The tests create:\n\n```sql\n' +
        'CREATE TABLE events(id INTEGER PRIMARY KEY, remaining INTEGER NOT NULL CHECK(remaining >= 0));\n' +
        'CREATE TABLE reservations(event_id INTEGER NOT NULL REFERENCES events(id), user_id TEXT NOT NULL, PRIMARY KEY(event_id, user_id));\n```\n\n' +
        "Export `reserveSeat(db, eventId, userId)` returning `'reserved'`, `'duplicate'` (this user already holds a seat) or `'sold out'`, in one transaction:\n" +
        "- insert the reservation (a primary-key violation means `'duplicate'`);\n" +
        "- decrement with `UPDATE ... SET remaining = remaining - 1 WHERE id = ? AND remaining > 0`; if no row changed, roll back and return `'sold out'`;\n" +
        '- roll back on anything else and rethrow (an unknown event fails the foreign key).\n\n' +
        'One test uses a wrapper whose SELECTs claim 5 seats remain (a simulated stale read).',
      starter: S('reserveSeat(db, eventId, userId)'),
      solution: code`
        export function reserveSeat(db, eventId, userId) {
          db.exec('BEGIN');
          try {
            try {
              db.prepare('INSERT INTO reservations(event_id, user_id) VALUES (?, ?)').run(eventId, userId);
            } catch (err) {
              if (/UNIQUE|PRIMARY KEY/.test(String(err.message))) { db.exec('ROLLBACK'); return 'duplicate'; }
              throw err;
            }
            const r = db.prepare('UPDATE events SET remaining = remaining - 1 WHERE id = ? AND remaining > 0').run(eventId);
            if (r.changes === 0) { db.exec('ROLLBACK'); return 'sold out'; }
            db.exec('COMMIT');
            return 'reserved';
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('sells exactly the available seats', `${withSchema(EVENTS_SQL)} db.exec('INSERT INTO events VALUES (1, 2), (2, 0)'); assert.equal(typeof mod.reserveSeat, 'function', 'export reserveSeat');
          assert.equal(mod.reserveSeat(db, 1, 'ana'), 'reserved');
          assert.equal(mod.reserveSeat(db, 1, 'ana'), 'duplicate');
          assert.equal(mod.reserveSeat(db, 1, 'ben'), 'reserved');
          assert.equal(mod.reserveSeat(db, 1, 'cy'), 'sold out');
          assert.equal(mod.reserveSeat(db, 2, 'ana'), 'sold out');
          ${USABLE}
          assert.equal(db.prepare('SELECT remaining FROM events WHERE id = 1').get().remaining, 0);
          assert.deepStrictEqual(plain(db.prepare('SELECT event_id, user_id FROM reservations ORDER BY user_id').all()), [{ event_id: 1, user_id: 'ana' }, { event_id: 1, user_id: 'ben' }]);`),
        t('stale reads and unknown events', `${withSchema(EVENTS_SQL)} db.exec('INSERT INTO events VALUES (1, 0)'); ${STALE(5)}
          assert.equal(mod.reserveSeat(stale, 1, 'ana'), 'sold out');
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM reservations').get().n, 0, 'the reservation row was rolled back');
          assert.throws(() => mod.reserveSeat(db, 42, 'ana'), /FOREIGN KEY/);
          ${USABLE}`),
        t("a duplicate does not use a seat; one user, two events", `${withSchema(EVENTS_SQL)} db.exec('INSERT INTO events VALUES (1, 3), (2, 1)'); assert.equal(mod.reserveSeat(db, 1, 'ana'), 'reserved'); assert.equal(mod.reserveSeat(db, 2, 'ana'), 'reserved'); assert.equal(mod.reserveSeat(db, 1, 'ana'), 'duplicate'); assert.equal(db.prepare('SELECT remaining FROM events WHERE id = 1').get().remaining, 2); assert.equal(mod.reserveSeat(db, 2, 'ben'), 'sold out'); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM reservations').get().n, 2);`),
      ],
      hints: ['Two failure modes, two different statements: the INSERT (duplicate) and the conditional UPDATE (sold out).', 'Roll back before returning a failure so the reservation row disappears.'],
      skills: ['sql-transactions', 'consistency'],
      explanation:
        'The primary key stops one user from holding two seats, and the conditional decrement stops overselling; the transaction ties them together so a sold-out attempt leaves no orphan reservation. Neither guard depends on a prior SELECT, so stale reads cannot fool it.',
    }),
    codeEx({
      slug: 'bump-views',
      title: 'Relative updates with RETURNING',
      prompt:
        'The tests create `posts(id INTEGER PRIMARY KEY, views INTEGER NOT NULL DEFAULT 0)`.\n\n' +
        "Export `bumpViews(db, id, n = 1)` that adds `n` to the counter in **one** statement (`SET views = views + ?`) and returns the new value using SQLite's `RETURNING views`, or `null` if the post does not exist. Throw `Error('invalid n')` unless `n` is a positive integer.\n\n" +
        'One test uses a wrapper whose SELECTs always report 0 views (a simulated stale read).',
      starter: S('bumpViews(db, id, n = 1)'),
      solution: code`
        export function bumpViews(db, id, n = 1) {
          if (!Number.isInteger(n) || n <= 0) throw new Error('invalid n');
          const row = db.prepare('UPDATE posts SET views = views + ? WHERE id = ? RETURNING views').get(n, id);
          return row ? row.views : null;
        }
      `,
      tests: [
        t('increments and returns the new value', `${withSchema('CREATE TABLE posts(id INTEGER PRIMARY KEY, views INTEGER NOT NULL DEFAULT 0)')} db.exec('INSERT INTO posts VALUES (1, 41), (2, 0)'); assert.equal(typeof mod.bumpViews, 'function', 'export bumpViews');
          assert.equal(mod.bumpViews(db, 1), 42);
          assert.equal(mod.bumpViews(db, 1, 8), 50);
          assert.equal(mod.bumpViews(db, 2), 1);
          assert.equal(mod.bumpViews(db, 3), null);
          for (const n of [0, -1, 1.5, '2']) assert.throws(() => mod.bumpViews(db, 1, n), /invalid n/);`),
        t('a stale read does not lose increments', `${withSchema('CREATE TABLE posts(id INTEGER PRIMARY KEY, views INTEGER NOT NULL DEFAULT 0)')} db.exec('INSERT INTO posts VALUES (1, 41)'); ${STALE(0)}
          assert.equal(mod.bumpViews(stale, 1), 42);
          assert.equal(mod.bumpViews(stale, 1), 43);
          assert.equal(db.prepare('SELECT views FROM posts WHERE id = 1').get().views, 43);`),
        t("default step, large steps and missing posts", `${withSchema("CREATE TABLE posts(id INTEGER PRIMARY KEY, views INTEGER NOT NULL DEFAULT 0)")} db.exec('INSERT INTO posts VALUES (5, 0)'); assert.equal(mod.bumpViews(db, 5), 1); assert.equal(mod.bumpViews(db, 5, 1000), 1001); assert.equal(mod.bumpViews(db, 6, 3), null); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM posts').get().n, 1, 'no row is created for a missing post');`),
      ],
      hints: ['UPDATE posts SET views = views + ? WHERE id = ? RETURNING views', 'Use .get() to read the returned row; undefined means no post.'],
      skills: ['consistency'],
      explanation:
        'A relative update cannot lose increments, and RETURNING gives you the new value without a second query (which could already be out of date). Postgres supports RETURNING too; with older databases you would read the value inside the same transaction.',
    }),
    codeEx({
      slug: 'move-stock',
      title: 'Move stock between warehouses',
      prompt:
        'The tests create `stock(sku TEXT NOT NULL, warehouse TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty >= 0), PRIMARY KEY(sku, warehouse))`.\n\n' +
        'Export `moveStock(db, sku, from, to, qty)`:\n' +
        "- throw `Error('invalid qty')` unless `qty` is a positive integer and `Error('same warehouse')` if `from === to`;\n" +
        "- in one transaction: decrement the source with a guarded `UPDATE ... WHERE ... AND qty >= ?` (no row changed → throw `Error('insufficient stock')`), then add to the destination with `INSERT ... ON CONFLICT(sku, warehouse) DO UPDATE SET qty = qty + excluded.qty`;\n" +
        '- roll back on any error and rethrow. Return `true`.',
      starter: S('moveStock(db, sku, from, to, qty)'),
      solution: code`
        export function moveStock(db, sku, from, to, qty) {
          if (!Number.isInteger(qty) || qty <= 0) throw new Error('invalid qty');
          if (from === to) throw new Error('same warehouse');
          db.exec('BEGIN');
          try {
            const r = db.prepare('UPDATE stock SET qty = qty - ? WHERE sku = ? AND warehouse = ? AND qty >= ?').run(qty, sku, from, qty);
            if (r.changes === 0) throw new Error('insufficient stock');
            db.prepare('INSERT INTO stock(sku, warehouse, qty) VALUES (?, ?, ?) ON CONFLICT(sku, warehouse) DO UPDATE SET qty = qty + excluded.qty').run(sku, to, qty);
            db.exec('COMMIT');
            return true;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('moves and upserts', `${withSchema(STOCK_SQL)} db.exec("INSERT INTO stock VALUES ('mug', 'east', 10), ('mug', 'west', 2)"); assert.equal(typeof mod.moveStock, 'function', 'export moveStock');
          const q = () => plain(db.prepare('SELECT warehouse, qty FROM stock ORDER BY warehouse').all());
          assert.equal(mod.moveStock(db, 'mug', 'east', 'west', 4), true);
          assert.deepStrictEqual(q(), [{ warehouse: 'east', qty: 6 }, { warehouse: 'west', qty: 6 }]);
          mod.moveStock(db, 'mug', 'east', 'north', 6);
          assert.deepStrictEqual(q(), [{ warehouse: 'east', qty: 0 }, { warehouse: 'north', qty: 6 }, { warehouse: 'west', qty: 6 }]);`),
        t('refuses overdrafts without partial writes', `${withSchema(STOCK_SQL)} db.exec("INSERT INTO stock VALUES ('mug', 'east', 3)"); ${STALE(1000)}
          assert.throws(() => mod.moveStock(stale, 'mug', 'east', 'west', 5), /insufficient stock/);
          assert.throws(() => mod.moveStock(db, 'tee', 'east', 'west', 1), /insufficient stock/);
          ${USABLE}
          assert.deepStrictEqual(plain(db.prepare('SELECT warehouse, qty FROM stock').all()), [{ warehouse: 'east', qty: 3 }]);
          for (const n of [0, -2, 1.5]) assert.throws(() => mod.moveStock(db, 'mug', 'east', 'west', n), /invalid qty/);
          assert.throws(() => mod.moveStock(db, 'mug', 'east', 'east', 1), /same warehouse/);`),
        t("other skus are untouched and stock can move back", `${withSchema(STOCK_SQL)} db.exec("INSERT INTO stock VALUES ('mug', 'east', 5), ('tee', 'east', 7)"); assert.equal(mod.moveStock(db, 'mug', 'east', 'west', 5), true); assert.equal(mod.moveStock(db, 'mug', 'west', 'east', 2), true); const q = (sku, w) => db.prepare('SELECT qty FROM stock WHERE sku = ? AND warehouse = ?').get(sku, w)?.qty; assert.deepStrictEqual([q('mug', 'east'), q('mug', 'west'), q('tee', 'east'), q('tee', 'west')], [2, 3, 7, undefined]);`),
      ],
      hints: ['Guard the decrement in the WHERE clause and check changes.', 'ON CONFLICT ... DO UPDATE handles a destination row that may not exist yet.'],
      skills: ['sql-transactions', 'consistency'],
      explanation:
        'The transaction boundary covers exactly the statements that must agree: the debit and the credit. The guarded decrement replaces a read-then-write, and the upsert avoids a "does the destination row exist?" race of its own.',
    }),
    codeEx({
      slug: 'with-transaction',
      title: 'A nestable transaction helper',
      prompt: code`
        Repositories call each other, so a helper must support nesting. Export \`withTransaction(db, fn)\`:
        - at depth 0: \`BEGIN\`, run \`fn()\`, \`COMMIT\`; on a throw \`ROLLBACK\` and rethrow;
        - when already inside \`withTransaction\` for the **same** \`db\`: use a savepoint (\`SAVEPOINT sp<depth>\`, then \`RELEASE sp<depth>\`; on a throw \`ROLLBACK TO sp<depth>\` and \`RELEASE sp<depth>\`, then rethrow), so an inner failure the caller catches undoes only the inner work;
        - return \`fn()\`'s value. Track depth per database object (a \`WeakMap\` works).
      `,
      starter: S('withTransaction(db, fn)'),
      solution: code`
        const depths = new WeakMap();
        export function withTransaction(db, fn) {
          const depth = depths.get(db) ?? 0;
          const sp = 'sp' + depth;
          db.exec(depth === 0 ? 'BEGIN' : 'SAVEPOINT ' + sp);
          depths.set(db, depth + 1);
          try {
            const out = fn();
            db.exec(depth === 0 ? 'COMMIT' : 'RELEASE ' + sp);
            return out;
          } catch (err) {
            db.exec(depth === 0 ? 'ROLLBACK' : 'ROLLBACK TO ' + sp + '; RELEASE ' + sp);
            throw err;
          } finally {
            depths.set(db, depth);
          }
        }
      `,
      tests: [
        t('commits, returns and rolls back', `${withSchema('CREATE TABLE log(msg TEXT NOT NULL)')} assert.equal(typeof mod.withTransaction, 'function', 'export withTransaction');
          const add = (m) => db.prepare('INSERT INTO log VALUES (?)').run(m);
          const all = () => db.prepare('SELECT msg FROM log ORDER BY rowid').all().map((r) => r.msg);
          assert.equal(mod.withTransaction(db, () => { add('a'); return 42; }), 42);
          assert.throws(() => mod.withTransaction(db, () => { add('b'); throw new Error('boom'); }), /boom/);
          assert.deepStrictEqual(all(), ['a']);
          ${USABLE}`),
        t('nested work', `${withSchema('CREATE TABLE log(msg TEXT NOT NULL)')}
          const add = (m) => db.prepare('INSERT INTO log VALUES (?)').run(m);
          const all = () => db.prepare('SELECT msg FROM log ORDER BY rowid').all().map((r) => r.msg);
          mod.withTransaction(db, () => {
            add('outer');
            try { mod.withTransaction(db, () => { add('inner-bad'); throw new Error('inner'); }); } catch {}
            mod.withTransaction(db, () => add('inner-ok'));
          });
          assert.deepStrictEqual(all(), ['outer', 'inner-ok'], 'a caught inner failure undoes only the inner work');
          assert.throws(() => mod.withTransaction(db, () => { add('x'); mod.withTransaction(db, () => add('y')); throw new Error('outer fails'); }), /outer fails/);
          assert.deepStrictEqual(all(), ['outer', 'inner-ok'], 'an outer failure undoes committed inner savepoints');
          ${USABLE}
          mod.withTransaction(db, () => add('after'));
          assert.equal(all().length, 3);`),
        t("statements per database, and depth resets after a failure", `${withSchema('CREATE TABLE log(msg TEXT NOT NULL)')} const db2 = new DatabaseSync(':memory:'); const log = []; const rec = (d, tag) => ({ exec: (s) => { log.push(tag + ':' + s); return d.exec(s); }, prepare: (s) => d.prepare(s) }); const A = rec(db, 'a'); const B = rec(db2, 'b'); assert.equal(mod.withTransaction(A, () => mod.withTransaction(A, () => mod.withTransaction(B, () => 'deep'))), 'deep'); assert.deepStrictEqual(log, ['a:BEGIN', 'a:SAVEPOINT sp1', 'b:BEGIN', 'b:COMMIT', 'a:RELEASE sp1', 'a:COMMIT'], 'depth is tracked per database'); assert.throws(() => mod.withTransaction(A, () => { throw new Error('x'); }), /x/); log.length = 0; mod.withTransaction(A, () => 1); assert.deepStrictEqual(log, ['a:BEGIN', 'a:COMMIT'], 'depth resets after a failure');`),
      ],
      hints: ['Read the depth before starting; use BEGIN at 0, SAVEPOINT otherwise.', 'Restore the depth in finally so a throw does not leave it wrong.'],
      skills: ['sql-transactions', 'closures'],
      explanation:
        'Composable transactions let a createOrder repository method call reserveStock without either one caring who opened the transaction. Savepoints give nested blocks their own rollback, while only the outermost COMMIT makes anything durable.',
    }),
    codeEx({
      slug: 'place-order',
      title: 'Challenge: place an order without overselling',
      difficulty: 3,
      prompt:
        'The tests create:\n\n```sql\n' +
        'CREATE TABLE products(sku TEXT PRIMARY KEY, stock INTEGER NOT NULL CHECK(stock >= 0));\n' +
        'CREATE TABLE orders(id TEXT PRIMARY KEY, total_items INTEGER NOT NULL);\n' +
        'CREATE TABLE order_items(order_id TEXT NOT NULL REFERENCES orders(id), sku TEXT NOT NULL REFERENCES products(sku), qty INTEGER NOT NULL, PRIMARY KEY(order_id, sku));\n```\n\n' +
        "with products `mug` (3), `tee` (1), `cap` (0). Export `placeOrder(db, { orderId, items })` where `items` is `[{ sku, qty }]`:\n" +
        "- throw `Error('invalid order')` if `items` is empty, any `qty` is not a positive integer, or a sku repeats;\n" +
        "- in one transaction: if the order id already exists, return `{ orderId, status: 'existing' }` (a double-submitted form must not order twice);\n" +
        "- insert the order with `total_items` = the sum of quantities, then for each item decrement stock with a guarded UPDATE (`stock >= qty`); if no row changes, throw `Error('out of stock: <sku>')`; insert each order item;\n" +
        "- commit and return `{ orderId, status: 'created' }`; roll back on any error and rethrow.",
      starter: S('placeOrder(db, { orderId, items })'),
      solution: code`
        export function placeOrder(db, { orderId, items }) {
          if (!Array.isArray(items) || items.length === 0 || items.some((i) => !Number.isInteger(i.qty) || i.qty <= 0) || new Set(items.map((i) => i.sku)).size !== items.length)
            throw new Error('invalid order');
          db.exec('BEGIN');
          try {
            if (db.prepare('SELECT 1 FROM orders WHERE id = ?').get(orderId)) {
              db.exec('COMMIT');
              return { orderId, status: 'existing' };
            }
            db.prepare('INSERT INTO orders(id, total_items) VALUES (?, ?)').run(orderId, items.reduce((s, i) => s + i.qty, 0));
            const take = db.prepare('UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?');
            const line = db.prepare('INSERT INTO order_items(order_id, sku, qty) VALUES (?, ?, ?)');
            for (const { sku, qty } of items) {
              if (take.run(qty, sku, qty).changes === 0) throw new Error('out of stock: ' + sku);
              line.run(orderId, sku, qty);
            }
            db.exec('COMMIT');
            return { orderId, status: 'created' };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('creates orders and decrements stock', `${ORD} assert.equal(typeof mod.placeOrder, 'function', 'export placeOrder');
          const stock = () => plain(db.prepare('SELECT sku, stock FROM products ORDER BY sku').all());
          assert.deepStrictEqual(mod.placeOrder(db, { orderId: 'o1', items: [{ sku: 'mug', qty: 2 }, { sku: 'tee', qty: 1 }] }), { orderId: 'o1', status: 'created' });
          assert.deepStrictEqual(stock(), [{ sku: 'cap', stock: 0 }, { sku: 'mug', stock: 1 }, { sku: 'tee', stock: 0 }]);
          assert.equal(db.prepare("SELECT total_items FROM orders WHERE id = 'o1'").get().total_items, 3);
          assert.deepStrictEqual(plain(db.prepare("SELECT sku, qty FROM order_items WHERE order_id = 'o1' ORDER BY sku").all()), [{ sku: 'mug', qty: 2 }, { sku: 'tee', qty: 1 }]);
          assert.deepStrictEqual(mod.placeOrder(db, { orderId: 'o1', items: [{ sku: 'mug', qty: 2 }, { sku: 'tee', qty: 1 }] }), { orderId: 'o1', status: 'existing' });
          assert.deepStrictEqual(stock()[1], { sku: 'mug', stock: 1 }, 'a double submit does not take stock twice');`),
        t('all or nothing when an item is short', `${ORD}
          assert.throws(() => mod.placeOrder(db, { orderId: 'o2', items: [{ sku: 'mug', qty: 1 }, { sku: 'cap', qty: 1 }] }), /out of stock: cap/);
          ${USABLE}
          assert.equal(db.prepare("SELECT stock FROM products WHERE sku = 'mug'").get().stock, 3, 'mug decrement rolled back');
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 0);
          assert.equal(mod.placeOrder(db, { orderId: 'o3', items: [{ sku: 'tee', qty: 1 }] }).status, 'created');
          assert.throws(() => mod.placeOrder(db, { orderId: 'o4', items: [{ sku: 'tee', qty: 1 }] }), /out of stock: tee/, 'the last tee was sold');
          assert.throws(() => mod.placeOrder(db, { orderId: 'o5', items: [{ sku: 'ghost', qty: 1 }] }), /out of stock: ghost/);
          ${USABLE}`),
        t('validates input', `${ORD}
          for (const items of [[], [{ sku: 'mug', qty: 0 }], [{ sku: 'mug', qty: 1.5 }], [{ sku: 'mug', qty: 1 }, { sku: 'mug', qty: 1 }]])
            assert.throws(() => mod.placeOrder(db, { orderId: 'x', items }), /invalid order/);
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 0);`),
      ],
      hints: [
        'Validate in plain JS before BEGIN.',
        'The order-exists check returns early but must still COMMIT (or ROLLBACK) the open transaction.',
        'Guarded UPDATE per item; any throw goes to the single catch that rolls back.',
      ],
      skills: ['sql-transactions', 'idempotency'],
      explanation:
        'Three ideas from this lesson combine: guarded decrements prevent overselling, one transaction makes the order and every stock change commit together, and the order id acts as a natural idempotency key so a double submit returns the existing order instead of buying twice.',
    }),
    writtenEx({
      slug: 'review-likes-pr',
      title: 'Design review: likes and follows',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'consistency'],
      prompt: code`
        A PR adds likes to a social CRUD app that runs on 4 app servers behind a load balancer (Postgres, READ COMMITTED):

        \`\`\`js
        app.post('/posts/:id/like', auth, async (req, res) => {
          const existing = await db.get('SELECT 1 FROM likes WHERE post_id = $1 AND user_id = $2', [req.params.id, req.user.id]);
          if (existing) return res.status(409).end();
          await db.run('INSERT INTO likes(post_id, user_id) VALUES ($1, $2)', [req.params.id, req.user.id]);
          const post = await db.get('SELECT like_count FROM posts WHERE id = $1', [req.params.id]);
          await db.run('UPDATE posts SET like_count = $1 WHERE id = $2', [post.like_count + 1, req.params.id]);
          res.status(201).end();
        });
        // likes(post_id, user_id) has no constraints
        \`\`\`

        Write a review: list each defect with a concrete interleaving that breaks it, and describe the schema and code you would accept.
      `,
      starter: 'Defects:\n\nAccepted design:\n\nTests I would require:\n',
      solution: code`
        Defects:
        1. Check-then-insert without a constraint: a double-tap sends two requests that both see no like and both insert, so one user likes twice. Add PRIMARY KEY(post_id, user_id) (or UNIQUE) and catch the violation as 409 (or treat it as success: liking is idempotent).
        2. Lost update on like_count: two users like at the same time, both read 10, both write 11. Use UPDATE posts SET like_count = like_count + 1 WHERE id = $1.
        3. No transaction: if the process dies after the INSERT, the like exists but the counter never moves, so counts drift forever. Insert the like and bump the counter in one transaction.
        4. Unknown post ids are not handled: post is undefined and the handler crashes with a 500 after inserting a like for a non-existent post. Add a foreign key and return 404.
        5. Being on 4 servers means these interleavings are routine, not theoretical.
        Accepted design: likes(post_id REFERENCES posts, user_id REFERENCES users, PRIMARY KEY(post_id, user_id)); in one transaction INSERT ... ON CONFLICT DO NOTHING, and only if a row was inserted run UPDATE posts SET like_count = like_count + 1; return 201 or 200 for a repeat. Unlike mirrors it with like_count - 1 guarded by the delete's row count. A nightly job compares like_count with COUNT(*) and repairs drift.
        Tests: two concurrent likes by the same user leave one row and count 1; likes from 50 different users in parallel leave count 50; a crash injected between the insert and the update leaves neither; liking a missing post returns 404.
      `,
      rubric: rubric([
        ['unique-like', 'Requires a primary key or unique constraint on (post_id, user_id) and handling of its violation.'],
        ['relative-update', 'Identifies the lost update on like_count and replaces it with like_count = like_count + 1.'],
        ['transaction', 'Puts the like row and the counter change in one transaction so they cannot drift.'],
        ['missing-post', 'Handles unknown posts with a foreign key and a 404 instead of a crash.'],
        ['interleavings', 'Gives concrete interleavings (double tap, two users at once) rather than generic warnings.'],
        ['tests', 'Names concurrency tests for duplicates, lost updates and partial failure.'],
      ]),
      hints: ['Run the handler twice, interleaved, for the same user; then for two different users.'],
      explanation:
        'This handler has every race in the lesson in eight lines. The accepted design shows the pattern to reach for by default: constraints as locks, relative updates, one short transaction, and a repair job for derived counters.',
    }),
  ],
);

// ---------- Lesson 2: versions, transaction boundaries, double-submit ----------

const DOCS_SQL = 'CREATE TABLE docs(id INTEGER PRIMARY KEY, title TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);';
const DOCS = `${withSchema(DOCS_SQL)} db.exec("INSERT INTO docs VALUES (1, 'Draft', 1), (2, 'Spec', 7)");`;
const DRAFT_SQL =
  'CREATE TABLE docs(id INTEGER PRIMARY KEY, body TEXT NOT NULL, version INTEGER NOT NULL, updated_at INTEGER NOT NULL); ' +
  'CREATE TABLE doc_history(doc_id INTEGER NOT NULL, version INTEGER NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(doc_id, version)); ' +
  'CREATE TABLE submissions(submit_id TEXT PRIMARY KEY, response TEXT NOT NULL);';
const DRAFT = `${withSchema(DRAFT_SQL)} db.exec("INSERT INTO docs VALUES (1, 'hello', 1, 0)");`;
const IDEM_SQL =
  'CREATE TABLE orders(id INTEGER PRIMARY KEY, item TEXT NOT NULL, qty INTEGER NOT NULL); ' +
  'CREATE TABLE requests(request_id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, response TEXT NOT NULL);';

const versionsSubmit = lesson(
  'versions-double-submit',
  'Version columns, preconditions and double-submit protection',
  `
## What you already know

- **Full-Stack CRUD Patterns** (data layer): \`updateIfVersion\`, an \`UPDATE ... WHERE id = ? AND version = ?\` that returns \`changes\`, and a 409 when it is 0.
- **HTTP & REST**: \`ETag\`, \`If-Match\`, \`412 Precondition Failed\` and \`428 Precondition Required\`.
- **API Design & Data Contracts**: idempotency keys that make a retried POST safe.
- **React State & Effects**: optimistic UI, where the client may resend a request it believes failed.

## Lost updates between people

The previous lesson's races were between machines in the same millisecond. **Lost updates** also happen between people over minutes: Alice and Bob both open a document at version 3, Bob saves (version 4), then Alice saves her stale copy and silently erases Bob's change. Optimistic concurrency fixes it: every write says which version it was based on, and the database refuses a stale base.

Over HTTP the version travels as an **ETag**. GET returns \`ETag: "3"\`; the client sends \`PUT\` with \`If-Match: "3"\`. The server answers \`412\` if the version moved on, \`428\` if the header is missing (when the API requires it), and \`200\` with the new ETag on success. When a conflict happens, the server should return the **current** state so the client can show a merge or "reload" prompt.

## Transaction boundaries

A transaction should contain only the statements that must agree, and **no network calls**: an email, webhook or payment API inside a transaction holds locks while you wait, and if the transaction rolls back after the email was sent you cannot unsend it. Do database work, commit, then trigger side effects (module 6 does this properly with an outbox).

## Double submits

Users double-click, mobile clients retry on timeouts, and load balancers retry idempotent-looking requests. Disabling the button helps but is not protection. Server-side defenses:

- a **natural key** (order id generated by the client, unique in the database);
- an **idempotency key / submit id** stored with the response, replayed on retry, rejected if reused with a different body;
- a short **duplicate window** for identical submissions from the same user.

### Worked example: a versioned update

\`\`\`js
function updateTitle(db, id, title, expectedVersion) {
  const r = db.prepare(
    'UPDATE docs SET title = ?, version = version + 1 WHERE id = ? AND version = ?'
  ).run(title, id, expectedVersion);
  if (r.changes === 1) return { ok: true, version: expectedVersion + 1 };
  const cur = db.prepare('SELECT title, version FROM docs WHERE id = ?').get(id);
  if (!cur) return { ok: false, reason: 'not found' };
  return { ok: false, reason: 'conflict', current: { title: cur.title, version: cur.version } };
}
\`\`\`

The version check and the write are one statement, so it is race-free. Only when it fails do we read the row, to tell "gone" (404) apart from "someone else saved first" (409/412) and to hand back the current state.

### Common mistakes

- Bumping \`version\` but forgetting it in the \`WHERE\` clause.
- Retrying a conflicting write automatically with the same stale data (that is the lost update again); retry only by re-reading and re-applying the change.
- Treating a double-submitted save as a conflict: the second identical request should replay the first response, not show "someone else edited this".
- Sending emails or calling payment APIs inside the database transaction.
`,
  [
    quiz({
      slug: 'quiz-409-meaning',
      prompt: 'An UPDATE ... WHERE id = ? AND version = ? reports changes: 0, and a follow-up SELECT shows the row exists at a higher version. What should the API do?',
      options: [
        'Return 409 (or 412 with If-Match) with the current state, so the client can reload or merge',
        'Retry the same UPDATE with the new version number automatically, so the user never sees a conflict',
        'Return 404',
        'Return 200; the user will notice eventually',
      ],
      answer: 0,
      hints: ['Retrying with the same data would overwrite the other person\'s change.'],
      skills: ['consistency', 'http-semantics'],
      explanation:
        'A version mismatch means the client edited a stale copy. Only a human (or a merge function that understands the data) can decide how to combine the changes. Returning the current state makes that decision possible without another round trip.',
    }),
    quiz({
      slug: 'quiz-if-match',
      prompt: 'GET /docs/9 returned ETag: "4". The client sends PUT /docs/9 with If-Match: "4", but the document is now at version 5. Which response is correct?',
      options: ['412 Precondition Failed', '428 Precondition Required', '304 Not Modified', '201 Created'],
      answer: 0,
      hints: ['The precondition was sent, and it is false.'],
      skills: ['http-semantics'],
      explanation:
        '412 means "your If-Match condition did not hold". 428 is for a missing precondition when the server requires one; 304 belongs to conditional GETs with If-None-Match.',
    }),
    quiz({
      slug: 'quiz-disable-button',
      prompt: 'The checkout button is disabled after the first click. Is the server now safe from duplicate orders?',
      options: [
        'No: network retries, a second tab or a script can still send it twice; the server needs an idempotency key or a natural unique key',
        'Yes, the browser guarantees one request per click',
        'Yes, as long as the request uses POST',
        'No, but nothing can be done about it on the server, because every duplicate request looks exactly like a brand new real one',
      ],
      answer: 0,
      hints: ['List all the ways a request can be sent twice without a second click.'],
      skills: ['idempotency'],
      explanation:
        'Client-side guards improve UX but are not a guarantee. A timeout after the server committed is the classic case: the client cannot know the order succeeded and retries. A stored idempotency key turns that retry into a replay of the original response.',
    }),
    quiz({
      slug: 'quiz-http-in-txn',
      prompt: 'A createInvoice handler opens a transaction, inserts the invoice, calls the email provider\'s HTTP API (p99 2 s), then commits. What is the main problem?',
      options: [
        'The transaction holds locks during a slow network call, and if the commit then fails the customer gets an email for no invoice',
        'Email APIs cannot be called from Node',
        'Transactions automatically retry HTTP calls',
        'There is no problem as long as the email provider responds quickly, since the transaction then only waits a few milliseconds longer',
      ],
      answer: 0,
      hints: ['Can you roll back an email?'],
      skills: ['sql-transactions', 'reliability'],
      explanation:
        'Side effects outside the database cannot be rolled back, and slow calls inside transactions reduce throughput for everyone waiting on those locks. Commit first, then trigger the side effect, ideally through an outbox (module 6).',
    }),
    outputEx({
      slug: 'output-version-race',
      prompt: 'This snippet runs real SQLite in memory. Alice and Bob both loaded version 1. Predict exactly what it prints.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec("CREATE TABLE docs(id INTEGER PRIMARY KEY, title TEXT, version INTEGER); INSERT INTO docs VALUES (1, 'Draft', 1)");
        const save = db.prepare('UPDATE docs SET title = ?, version = version + 1 WHERE id = ? AND version = ?');
        const alice = save.run('Alice title', 1, 1).changes;
        const bob = save.run('Bob title', 1, 1).changes;
        console.log(alice, bob);
        const row = db.prepare('SELECT title, version FROM docs WHERE id = 1').get();
        console.log(row.title, row.version);
      `,
      difficulty: 1,
      hints: ['After Alice saves, the version is no longer 1.'],
      skills: ['consistency'],
      explanation:
        "Alice's update matches version 1 and bumps it to 2. Bob's update still says version 1, matches nothing and changes 0 rows, so his stale save cannot erase Alice's title. The API turns Bob's 0 into a 409.",
    }),
    codeEx({
      slug: 'update-title',
      title: 'Versioned update with a useful conflict',
      reviewOf: ref(M, 'versions-double-submit', 'save-draft'),
      prompt:
        'The tests create `docs(id INTEGER PRIMARY KEY, title TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1)` with doc 1 (`Draft`, v1) and doc 2 (`Spec`, v7).\n\n' +
        'Export `updateTitle(db, id, title, expectedVersion)`:\n' +
        '- one `UPDATE` that sets the title and bumps the version only where id **and** version match → `{ ok: true, version }` (the new version);\n' +
        "- otherwise, if the doc does not exist → `{ ok: false, reason: 'not found' }`;\n" +
        "- otherwise → `{ ok: false, reason: 'conflict', current: { title, version } }`.",
      starter: S('updateTitle(db, id, title, expectedVersion)'),
      solution: code`
        export function updateTitle(db, id, title, expectedVersion) {
          const r = db.prepare('UPDATE docs SET title = ?, version = version + 1 WHERE id = ? AND version = ?').run(title, id, expectedVersion);
          if (r.changes === 1) return { ok: true, version: expectedVersion + 1 };
          const cur = db.prepare('SELECT title, version FROM docs WHERE id = ?').get(id);
          if (!cur) return { ok: false, reason: 'not found' };
          return { ok: false, reason: 'conflict', current: { title: cur.title, version: cur.version } };
        }
      `,
      tests: [
        t('wins, conflicts and missing docs', `${DOCS} assert.equal(typeof mod.updateTitle, 'function', 'export updateTitle');
          assert.deepStrictEqual(mod.updateTitle(db, 1, 'Alice', 1), { ok: true, version: 2 });
          assert.deepStrictEqual(plain(mod.updateTitle(db, 1, 'Bob', 1)), { ok: false, reason: 'conflict', current: { title: 'Alice', version: 2 } });
          assert.deepStrictEqual(mod.updateTitle(db, 1, 'Bob', 2), { ok: true, version: 3 });
          assert.deepStrictEqual(mod.updateTitle(db, 2, 'Spec v8', 7), { ok: true, version: 8 });
          assert.deepStrictEqual(mod.updateTitle(db, 9, 'x', 1), { ok: false, reason: 'not found' });
          assert.deepStrictEqual(plain(db.prepare('SELECT title, version FROM docs ORDER BY id').all()), [{ title: 'Bob', version: 3 }, { title: 'Spec v8', version: 8 }]);`),
        t('a stale read cannot sneak past the version check', `${DOCS} ${STALE(1)}
          const r = plain(mod.updateTitle(stale, 2, 'Overwrite', 1));
          assert.equal(r.ok, false);
          assert.equal(db.prepare('SELECT title FROM docs WHERE id = 2').get().title, 'Spec');`),
        t("the version must match exactly", `${DOCS} assert.equal(mod.updateTitle(db, 2, 'X', 8).reason, 'conflict'); assert.equal(mod.updateTitle(db, 2, 'X', 6).reason, 'conflict'); assert.deepStrictEqual(mod.updateTitle(db, 2, 'New', 7), { ok: true, version: 8 }); assert.deepStrictEqual(plain(db.prepare('SELECT title, version FROM docs WHERE id = 2').get()), { title: 'New', version: 8 }); assert.equal(db.prepare('SELECT version FROM docs WHERE id = 1').get().version, 1);`),
      ],
      hints: ['Put the version in the WHERE clause and check changes.', 'Only read the row after a failed update, to choose between not found and conflict.'],
      skills: ['consistency', 'sql-transactions'],
      explanation:
        'This is Full-Stack CRUD\'s optimistic concurrency with a better failure: returning the current title and version lets the UI say "Alice changed the title to X; keep yours or theirs?" instead of a dead-end error.',
    }),
    fnEx({
      slug: 'parse-if-match',
      title: 'Parse an If-Match header',
      prompt: code`
        Export \`parseIfMatch(header)\`:
        - \`null\`, \`undefined\` or a blank string → \`null\`;
        - \`'*'\` (after trimming) → \`'*'\`;
        - otherwise split on commas, trim each entry, and keep the value inside the quotes of entries shaped \`"v"\` or \`W/"v"\` (weak); skip anything else. Return the array of values, or \`null\` if none were valid.
      `,
      fn: 'parseIfMatch',
      cases: [
        { args: ['"3"'], expect: ['3'] },
        { args: ['W/"3"'], expect: ['3'] },
        { args: ['"3", W/"4" ,"x"'], expect: ['3', '4', 'x'] },
        { args: [' * '], expect: '*' },
        { args: ['"a", bad, "b"'], expect: ['a', 'b'] },
        { args: ['3'], expect: null },
        { args: ['   '], expect: null },
        { args: [null], expect: null },
      ],
      starter: S('parseIfMatch(header)'),
      solution: code`
        export function parseIfMatch(header) {
          if (typeof header !== 'string' || !header.trim()) return null;
          if (header.trim() === '*') return '*';
          const out = [];
          for (const part of header.split(',')) {
            const m = /^(?:W\\/)?"([^"]*)"$/.exec(part.trim());
            if (m) out.push(m[1]);
          }
          return out.length ? out : null;
        }
      `,
      hints: ['Handle null/blank and "*" first.', 'A regex like /^(?:W\\/)?"([^"]*)"$/ captures the quoted value.'],
      skills: ['http-semantics', 'regex-basics'],
      explanation:
        'Real clients send lists and weak validators, and a server that only understands one exact format will reject valid requests. Returning null for garbage lets the handler answer 428 (no usable precondition) rather than guessing.',
    }),
    codeEx({
      slug: 'handle-put',
      title: 'A PUT handler with If-Match',
      prompt:
        'The tests create the `docs` table from the lesson (doc 1 `Draft` v1, doc 2 `Spec` v7). Export `handlePut(db, req)` where `req` is `{ params: { id }, headers, body: { title } }` (`id` is a string). Return `{ status, headers?, body }`, checking in order:\n' +
        "1. no `if-match` header → `428`, body `{ error: 'if-match required' }`;\n" +
        "2. `title` not a non-empty string → `400`, `{ error: 'invalid title' }`;\n" +
        "3. doc missing → `404`, `{ error: 'not found' }`;\n" +
        '4. the header is `*` or lists the current version (ETags look like `"7"` or `W/"7"`) → run the versioned UPDATE (based on the current version); success → `200`, headers `{ etag: \'"<new version>"\' }`, body `{ id, title, version }`;\n' +
        "5. otherwise (or if the UPDATE changed nothing) → `412`, `{ error: 'precondition failed', currentVersion }`.",
      starter: S('handlePut(db, req)'),
      solution: code`
        function parseIfMatch(h) {
          if (typeof h !== 'string' || !h.trim()) return null;
          if (h.trim() === '*') return '*';
          const out = [];
          for (const p of h.split(',')) { const m = /^(?:W\\/)?"([^"]*)"$/.exec(p.trim()); if (m) out.push(m[1]); }
          return out.length ? out : null;
        }
        export function handlePut(db, req) {
          const header = req.headers['if-match'];
          if (header === undefined) return { status: 428, body: { error: 'if-match required' } };
          const title = req.body && req.body.title;
          if (typeof title !== 'string' || !title.trim()) return { status: 400, body: { error: 'invalid title' } };
          const id = Number(req.params.id);
          const row = db.prepare('SELECT version FROM docs WHERE id = ?').get(id);
          if (!row) return { status: 404, body: { error: 'not found' } };
          const tags = parseIfMatch(header);
          const fail = () => ({ status: 412, body: { error: 'precondition failed', currentVersion: row.version } });
          if (tags !== '*' && !(tags && tags.includes(String(row.version)))) return fail();
          const r = db.prepare('UPDATE docs SET title = ?, version = version + 1 WHERE id = ? AND version = ?').run(title, id, row.version);
          if (r.changes !== 1) return fail();
          const version = row.version + 1;
          return { status: 200, headers: { etag: '"' + version + '"' }, body: { id, title, version } };
        }
      `,
      tests: [
        t('happy path and ETags', `${DOCS} assert.equal(typeof mod.handlePut, 'function', 'export handlePut');
          assert.deepStrictEqual(mod.handlePut(db, { params: { id: '1' }, headers: { 'if-match': '"1"' }, body: { title: 'New' } }), { status: 200, headers: { etag: '"2"' }, body: { id: 1, title: 'New', version: 2 } });
          assert.deepStrictEqual(mod.handlePut(db, { params: { id: '2' }, headers: { 'if-match': 'W/"6", W/"7"' }, body: { title: 'Spec 8' } }).status, 200);
          assert.deepStrictEqual(mod.handlePut(db, { params: { id: '2' }, headers: { 'if-match': '*' }, body: { title: 'Spec 9' } }).headers, { etag: '"9"' });
          assert.deepStrictEqual(plain(db.prepare('SELECT title, version FROM docs WHERE id = 2').get()), { title: 'Spec 9', version: 9 });`),
        t('preconditions and errors', `${DOCS}
          assert.deepStrictEqual(mod.handlePut(db, { params: { id: '1' }, headers: {}, body: { title: 'x' } }), { status: 428, body: { error: 'if-match required' } });
          assert.deepStrictEqual(mod.handlePut(db, { params: { id: '1' }, headers: { 'if-match': '"1"' }, body: { title: '  ' } }), { status: 400, body: { error: 'invalid title' } });
          assert.deepStrictEqual(mod.handlePut(db, { params: { id: '1' }, headers: { 'if-match': '"1"' }, body: {} }).status, 400);
          assert.deepStrictEqual(mod.handlePut(db, { params: { id: '9' }, headers: { 'if-match': '"1"' }, body: { title: 'x' } }), { status: 404, body: { error: 'not found' } });
          assert.deepStrictEqual(mod.handlePut(db, { params: { id: '2' }, headers: { 'if-match': '"6"' }, body: { title: 'stale' } }), { status: 412, body: { error: 'precondition failed', currentVersion: 7 } });
          assert.deepStrictEqual(mod.handlePut(db, { params: { id: '2' }, headers: { 'if-match': 'garbage' }, body: { title: 'stale' } }).status, 412);
          assert.equal(db.prepare('SELECT title FROM docs WHERE id = 2').get().title, 'Spec');`),
        t("checks run in order; weak and listed ETags", `${DOCS} assert.equal(mod.handlePut(db, { params: { id: '9' }, headers: {}, body: {} }).status, 428); assert.equal(mod.handlePut(db, { params: { id: '9' }, headers: { 'if-match': '"1"' }, body: { title: 5 } }).status, 400); assert.deepStrictEqual(mod.handlePut(db, { params: { id: '1' }, headers: { 'if-match': 'W/"1"' }, body: { title: 'Weak' } }), { status: 200, headers: { etag: '"2"' }, body: { id: 1, title: 'Weak', version: 2 } }); assert.deepStrictEqual(mod.handlePut(db, { params: { id: '1' }, headers: { 'if-match': '"1", "3"' }, body: { title: 'Old' } }), { status: 412, body: { error: 'precondition failed', currentVersion: 2 } });`),
      ],
      hints: ['Follow the numbered order; each check returns early.', 'Compare String(row.version) with the parsed ETag values.', 'Still use AND version = ? in the UPDATE in case another write landed after your SELECT.'],
      skills: ['http-semantics', 'consistency'],
      explanation:
        'HTTP preconditions are optimistic concurrency spoken over the wire: the ETag is the version, If-Match is the expected version, 412 is the conflict. The UPDATE keeps its own version guard because the SELECT that produced row.version may already be stale.',
    }),
    codeEx({
      slug: 'update-with-retry',
      title: 'Retry by re-reading, not by resending',
      prompt: code`
        Some updates can be safely re-applied to fresh data (incrementing a counter, adding a tag). Export \`updateWithRetry(store, id, mutate, maxAttempts)\`. \`store.read(id)\` returns \`{ value, version }\` (or \`null\`); \`store.write(id, value, expectedVersion)\` returns \`true\` if the version still matched.
        Each attempt: read, compute \`next = mutate(value)\`, try to write with the version you read. On success return \`{ ok: true, attempts, value: next }\`. If the record is missing return \`{ ok: false, attempts, reason: 'not found' }\`. After \`maxAttempts\` failed writes return \`{ ok: false, attempts: maxAttempts, reason: 'conflict' }\`.
        The tests use an in-memory store that simulates other writers sneaking in before some of your writes.
      `,
      starter: S('updateWithRetry(store, id, mutate, maxAttempts)'),
      solution: code`
        export function updateWithRetry(store, id, mutate, maxAttempts) {
          for (let attempts = 1; attempts <= maxAttempts; attempts++) {
            const cur = store.read(id);
            if (!cur) return { ok: false, attempts, reason: 'not found' };
            const next = mutate(cur.value);
            if (store.write(id, next, cur.version)) return { ok: true, attempts, value: next };
          }
          return { ok: false, attempts: maxAttempts, reason: 'conflict' };
        }
      `,
      tests: (() => {
        const STORE = `const makeStore = (value, interfere) => {
            let rec = { value, version: 1 }; let writes = 0;
            return {
              read: (id) => (id === 'x' ? { ...rec } : null),
              write(id, v, expected) {
                writes++;
                if (writes <= interfere) rec = { value: rec.value + 10, version: rec.version + 1 };
                if (rec.version !== expected) return false;
                rec = { value: v, version: rec.version + 1 };
                return true;
              },
              get rec() { return rec; },
            };
          };`;
        return [
          t('succeeds after other writers', `${STORE} assert.equal(typeof mod.updateWithRetry, 'function', 'export updateWithRetry');
            const s = makeStore(5, 2);
            assert.deepStrictEqual(mod.updateWithRetry(s, 'x', (v) => v + 1, 5), { ok: true, attempts: 3, value: 26 });
            assert.equal(s.rec.value, 26, 'both concurrent +10s and our +1 survive');
            const quiet = makeStore(1, 0);
            assert.deepStrictEqual(mod.updateWithRetry(quiet, 'x', (v) => v * 2, 3), { ok: true, attempts: 1, value: 2 });`),
          t('gives up and handles missing records', `${STORE}
            const s = makeStore(0, 10);
            let calls = 0;
            assert.deepStrictEqual(mod.updateWithRetry(s, 'x', (v) => { calls++; return v + 1; }, 3), { ok: false, attempts: 3, reason: 'conflict' });
            assert.equal(calls, 3, 'mutate runs once per attempt, on fresh data');
            assert.deepStrictEqual(mod.updateWithRetry(s, 'nope', (v) => v, 3), { ok: false, attempts: 1, reason: 'not found' });`),
          t('one attempt, then mutate sees the latest value', `${STORE}
            const s = makeStore(5, 1); const seen = [];
            const inc = (v) => { seen.push(v); return v + 1; };
            assert.deepStrictEqual(mod.updateWithRetry(s, 'x', inc, 1), { ok: false, attempts: 1, reason: 'conflict' });
            assert.deepStrictEqual(mod.updateWithRetry(s, 'x', inc, 2), { ok: true, attempts: 1, value: 16 });
            assert.deepStrictEqual(seen, [5, 15]);`),
        ];
      })(),
      hints: ['Loop attempts from 1 to maxAttempts.', 'Re-read inside the loop so mutate sees the latest value.'],
      skills: ['consistency', 'higher-order-functions'],
      explanation:
        'Automatic retries are safe only when the change is expressed as a function of the current value. Re-reading each time means the other writers\' +10s are kept; resending a precomputed value would silently discard them.',
    }),
    codeEx({
      slug: 'submit-guard',
      title: 'A duplicate-submission window',
      prompt: code`
        Export \`makeSubmitGuard(clock, windowMs)\` returning \`{ check(userId, body) }\`. It returns \`'duplicate'\` when the same user submitted an equal body (deep-equal regardless of object key order; array order matters) within \`windowMs\` of the first accepted submission, otherwise it records the submission at \`clock.now()\` and returns \`'accept'\`.
        Build the comparison key with a stable JSON encoding that sorts object keys recursively. (This is an in-memory simulation; a real deployment would keep the keys in a shared store with a TTL.)
      `,
      starter: S('makeSubmitGuard(clock, windowMs)'),
      solution: code`
        function stable(v) {
          if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
          if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
          return JSON.stringify(v);
        }
        export function makeSubmitGuard(clock, windowMs) {
          const seen = new Map();
          return {
            check(userId, body) {
              const key = JSON.stringify(userId) + '|' + stable(body);
              const first = seen.get(key);
              const now = clock.now();
              if (first !== undefined && now - first < windowMs) return 'duplicate';
              seen.set(key, now);
              return 'accept';
            },
          };
        }
      `,
      tests: [
        t('blocks identical submissions in the window', `${CLOCK} assert.equal(typeof mod.makeSubmitGuard, 'function', 'export makeSubmitGuard');
          const clock = makeClock(0); const g = mod.makeSubmitGuard(clock, 5000);
          assert.equal(g.check('u1', { item: 'mug', qty: 1, meta: { a: 1, b: 2 } }), 'accept');
          clock.advance(300);
          assert.equal(g.check('u1', { meta: { b: 2, a: 1 }, qty: 1, item: 'mug' }), 'duplicate', 'key order does not matter');
          assert.equal(g.check('u2', { item: 'mug', qty: 1, meta: { a: 1, b: 2 } }), 'accept', 'other users are independent');
          assert.equal(g.check('u1', { item: 'mug', qty: 2, meta: { a: 1, b: 2 } }), 'accept', 'different body');`),
        t('window expiry and arrays', `${CLOCK}
          const clock = makeClock(1000); const g = mod.makeSubmitGuard(clock, 2000);
          assert.equal(g.check('u1', { tags: ['a', 'b'] }), 'accept');
          assert.equal(g.check('u1', { tags: ['b', 'a'] }), 'accept', 'array order matters');
          clock.advance(1999);
          assert.equal(g.check('u1', { tags: ['a', 'b'] }), 'duplicate');
          clock.advance(1);
          assert.equal(g.check('u1', { tags: ['a', 'b'] }), 'accept', 'the window is measured from the first accepted submission');
          assert.equal(g.check('u1', { tags: ['a', 'b'] }), 'duplicate');`),
        t("nested objects inside arrays, and a zero window", `${CLOCK} const clock = makeClock(0); const g0 = mod.makeSubmitGuard(clock, 0); assert.equal(g0.check('u', { a: 1 }), 'accept'); assert.equal(g0.check('u', { a: 1 }), 'accept', 'a zero window never blocks'); const g = mod.makeSubmitGuard(clock, 100); assert.equal(g.check('u', [{ b: 1, a: 2 }]), 'accept'); assert.equal(g.check('u', [{ a: 2, b: 1 }]), 'duplicate', 'keys are sorted at every depth'); assert.equal(g.check('u', { x: null }), 'accept'); assert.equal(g.check('u', {}), 'accept');`),
      ],
      hints: ['Write a stable(v) encoder that sorts object keys and recurses.', 'Store the time of the accepted submission per user+body key.'],
      skills: ['idempotency', 'closures'],
      explanation:
        'A duplicate window catches double-clicks and impatient retries even when the client sends no idempotency key. It is a heuristic (two genuinely identical orders within 5 s would be merged), which is why explicit keys are preferred for payments and orders.',
    }),
    codeEx({
      slug: 'create-once',
      title: 'Idempotent create with a stored response',
      prompt:
        'The tests create:\n\n```sql\nCREATE TABLE orders(id INTEGER PRIMARY KEY, item TEXT NOT NULL, qty INTEGER NOT NULL);\nCREATE TABLE requests(request_id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, response TEXT NOT NULL);\n```\n\n' +
        'As in API Design & Data Contracts, a client sends an idempotency key (`requestId`) with each create. Export `createOnce(db, requestId, payload)` where `payload` is `{ item, qty }`, in one transaction:\n' +
        "- fingerprint = `JSON.stringify([payload.item, payload.qty])`;\n" +
        "- if the request id exists: a different fingerprint throws `Error('request id reused')`; otherwise return the stored response plus `replayed: true`;\n" +
        '- otherwise insert the order, store the response `{ orderId }` as JSON with the fingerprint, and return `{ orderId, replayed: false }`;\n' +
        '- roll back on any error and rethrow.',
      starter: S('createOnce(db, requestId, payload)'),
      solution: code`
        export function createOnce(db, requestId, payload) {
          const fingerprint = JSON.stringify([payload.item, payload.qty]);
          db.exec('BEGIN');
          try {
            const prior = db.prepare('SELECT fingerprint, response FROM requests WHERE request_id = ?').get(requestId);
            if (prior) {
              if (prior.fingerprint !== fingerprint) throw new Error('request id reused');
              db.exec('COMMIT');
              return { ...JSON.parse(prior.response), replayed: true };
            }
            const orderId = Number(db.prepare('INSERT INTO orders(item, qty) VALUES (?, ?)').run(payload.item, payload.qty).lastInsertRowid);
            db.prepare('INSERT INTO requests(request_id, fingerprint, response) VALUES (?, ?, ?)').run(requestId, fingerprint, JSON.stringify({ orderId }));
            db.exec('COMMIT');
            return { orderId, replayed: false };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('replays retries', `${withSchema(IDEM_SQL)} assert.equal(typeof mod.createOnce, 'function', 'export createOnce');
          const first = mod.createOnce(db, 'req-1', { item: 'mug', qty: 2 });
          assert.equal(first.replayed, false);
          assert.equal(typeof first.orderId, 'number');
          assert.deepStrictEqual(mod.createOnce(db, 'req-1', { item: 'mug', qty: 2 }), { orderId: first.orderId, replayed: true });
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 1);
          const second = mod.createOnce(db, 'req-2', { item: 'mug', qty: 2 });
          assert.notEqual(second.orderId, first.orderId, 'a new key is a new order even with the same body');`),
        t('rejects reuse and rolls back failures', `${withSchema(IDEM_SQL)}
          mod.createOnce(db, 'k', { item: 'mug', qty: 1 });
          assert.throws(() => mod.createOnce(db, 'k', { item: 'mug', qty: 5 }), /request id reused/);
          ${USABLE}
          assert.throws(() => mod.createOnce(db, 'k2', { item: null, qty: 1 }), /NOT NULL/);
          ${USABLE}
          assert.equal(db.prepare("SELECT COUNT(*) AS n FROM requests WHERE request_id = 'k2'").get().n, 0);
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 1);`),
        t("the fingerprint covers item and qty, not key order", `${withSchema(IDEM_SQL)} const first = mod.createOnce(db, 'a', { item: 'mug', qty: 1 }); assert.deepStrictEqual(first, { orderId: 1, replayed: false }); assert.throws(() => mod.createOnce(db, 'a', { item: 'cup', qty: 1 }), /request id reused/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.deepStrictEqual(mod.createOnce(db, 'a', { qty: 1, item: 'mug' }), { orderId: 1, replayed: true }); assert.deepStrictEqual(plain(db.prepare('SELECT fingerprint, response FROM requests').get()), { fingerprint: '["mug",1]', response: '{"orderId":1}' });`),
      ],
      hints: ['Look up the key, the order insert and the key insert all inside one BEGIN/COMMIT.', 'Compare fingerprints before replaying.'],
      skills: ['idempotency', 'sql-transactions'],
      explanation:
        'Storing the key and the response in the same transaction as the order means a crash can never leave "order created but key missing" (which would double-order on retry). The fingerprint check stops a buggy client from reusing a key for a different request and silently receiving the wrong response.',
    }),
    codeEx({
      slug: 'save-draft',
      title: 'Challenge: save a draft safely under retries and conflicts',
      difficulty: 3,
      prompt:
        'The tests create:\n\n```sql\n' +
        'CREATE TABLE docs(id INTEGER PRIMARY KEY, body TEXT NOT NULL, version INTEGER NOT NULL, updated_at INTEGER NOT NULL);\n' +
        'CREATE TABLE doc_history(doc_id INTEGER NOT NULL, version INTEGER NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(doc_id, version));\n' +
        'CREATE TABLE submissions(submit_id TEXT PRIMARY KEY, response TEXT NOT NULL);\n```\n\n' +
        "with doc 1 (`'hello'`, version 1). Export `saveDraft(db, clock, { docId, body, baseVersion, submitId })`, all in one transaction:\n" +
        '1. if `submitId` was already processed, return its stored response plus `replayed: true` (a retried save must not turn into a conflict);\n' +
        '2. doc missing → `{ status: 404, replayed: false }` (not stored);\n' +
        '3. `baseVersion` differs from the current version → `{ status: 409, current: { version, body }, replayed: false }` (not stored);\n' +
        '4. otherwise update body, version + 1 and `updated_at = clock.now()` (guarded by the version), insert a history row for the **new** version, store the response `{ status: 200, version }` under `submitId`, and return it plus `replayed: false`;\n' +
        '5. roll back on any error and rethrow.',
      starter: S('saveDraft(db, clock, { docId, body, baseVersion, submitId })'),
      solution: code`
        export function saveDraft(db, clock, { docId, body, baseVersion, submitId }) {
          db.exec('BEGIN');
          try {
            const prior = db.prepare('SELECT response FROM submissions WHERE submit_id = ?').get(submitId);
            if (prior) {
              db.exec('COMMIT');
              return { ...JSON.parse(prior.response), replayed: true };
            }
            const doc = db.prepare('SELECT body, version FROM docs WHERE id = ?').get(docId);
            if (!doc) { db.exec('COMMIT'); return { status: 404, replayed: false }; }
            if (doc.version !== baseVersion) {
              db.exec('COMMIT');
              return { status: 409, current: { version: doc.version, body: doc.body }, replayed: false };
            }
            const now = clock.now();
            const version = baseVersion + 1;
            const r = db.prepare('UPDATE docs SET body = ?, version = ?, updated_at = ? WHERE id = ? AND version = ?').run(body, version, now, docId, baseVersion);
            if (r.changes !== 1) throw new Error('concurrent update');
            db.prepare('INSERT INTO doc_history(doc_id, version, body, at) VALUES (?, ?, ?, ?)').run(docId, version, body, now);
            const response = { status: 200, version };
            db.prepare('INSERT INTO submissions(submit_id, response) VALUES (?, ?)').run(submitId, JSON.stringify(response));
            db.exec('COMMIT');
            return { ...response, replayed: false };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('saves, replays and conflicts', `${DRAFT} ${CLOCK} assert.equal(typeof mod.saveDraft, 'function', 'export saveDraft');
          const clock = makeClock(100);
          assert.deepStrictEqual(mod.saveDraft(db, clock, { docId: 1, body: 'hello world', baseVersion: 1, submitId: 's1' }), { status: 200, version: 2, replayed: false });
          clock.advance(5);
          assert.deepStrictEqual(mod.saveDraft(db, clock, { docId: 1, body: 'hello world', baseVersion: 1, submitId: 's1' }), { status: 200, version: 2, replayed: true }, 'a retry replays instead of conflicting');
          assert.deepStrictEqual(plain(mod.saveDraft(db, clock, { docId: 1, body: 'stale edit', baseVersion: 1, submitId: 's2' })), { status: 409, current: { version: 2, body: 'hello world' }, replayed: false });
          assert.deepStrictEqual(mod.saveDraft(db, clock, { docId: 1, body: 'merged', baseVersion: 2, submitId: 's2' }), { status: 200, version: 3, replayed: false }, 'conflicts are not stored, so the same submit id can retry after a merge');
          assert.deepStrictEqual(plain(db.prepare('SELECT body, version, updated_at FROM docs WHERE id = 1').get()), { body: 'merged', version: 3, updated_at: 105 });
          assert.deepStrictEqual(plain(db.prepare('SELECT version, body, at FROM doc_history ORDER BY version').all()), [{ version: 2, body: 'hello world', at: 100 }, { version: 3, body: 'merged', at: 105 }]);`),
        t('missing docs and rollback', `${DRAFT} ${CLOCK}
          const clock = makeClock(1);
          assert.deepStrictEqual(mod.saveDraft(db, clock, { docId: 9, body: 'x', baseVersion: 1, submitId: 'a' }), { status: 404, replayed: false });
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM submissions').get().n, 0);
          db.exec("INSERT INTO doc_history VALUES (1, 2, 'pre-existing', 0)");
          assert.throws(() => mod.saveDraft(db, clock, { docId: 1, body: 'boom', baseVersion: 1, submitId: 'b' }), /UNIQUE|PRIMARY KEY/);
          ${USABLE}
          assert.deepStrictEqual(plain(db.prepare('SELECT body, version FROM docs').get()), { body: 'hello', version: 1 });
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM submissions').get().n, 0);`),
        t("a replay ignores the new body; a conflict changes nothing", `${DRAFT} ${CLOCK} const clock = makeClock(10); assert.deepStrictEqual(mod.saveDraft(db, clock, { docId: 1, body: 'a', baseVersion: 1, submitId: 's1' }), { status: 200, version: 2, replayed: false }); clock.advance(10); assert.deepStrictEqual(mod.saveDraft(db, clock, { docId: 1, body: 'b', baseVersion: 1, submitId: 's1' }), { status: 200, version: 2, replayed: true }); assert.deepStrictEqual(plain(db.prepare('SELECT body, updated_at FROM docs').get()), { body: 'a', updated_at: 10 }); assert.equal(mod.saveDraft(db, clock, { docId: 1, body: 'c', baseVersion: 1, submitId: 's3' }).status, 409); assert.equal(db.prepare('SELECT updated_at FROM docs').get().updated_at, 10); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM doc_history').get().n, 1);`),
      ],
      hints: [
        'Check the submission first: replays win over everything else.',
        'Early returns inside the transaction still need COMMIT (or ROLLBACK).',
        'Store only successful responses so a conflicted submit id can be retried after a merge.',
      ],
      skills: ['consistency', 'idempotency'],
      explanation:
        'Versions and idempotency keys solve different problems and you need both: the version stops a stale edit from erasing someone else\'s, and the submit id stops a network retry of your own successful save from being reported as a conflict with yourself. History rows written in the same transaction give an undo trail that always matches the document.',
    }),
    writtenEx({
      slug: 'incident-duplicate-orders',
      title: 'Incident review: duplicate orders after a slow deploy',
      format: 'incident',
      difficulty: 2,
      skills: ['system-design', 'idempotency'],
      prompt: code`
        During a deploy, database latency rose and p99 for POST /orders reached 12 s. The mobile app retries any request that takes more than 8 s. The load balancer also retries a request once if the upstream connection resets. Over 30 minutes, 214 customers were charged twice and received two confirmation emails. The handler:

        \`\`\`js
        app.post('/orders', auth, async (req, res) => {
          await db.run('BEGIN');
          const id = await db.insert('INSERT INTO orders(user_id, items) VALUES (?, ?)', req.user.id, req.body.items);
          await payments.charge(req.user.id, total(req.body.items));   // HTTP call to the payment provider
          await mailer.send(req.user.email, 'Order confirmed', id);
          await db.run('COMMIT');
          res.status(201).json({ id });
        });
        \`\`\`

        Write the incident review: the root causes, why retries turned slowness into double charges, and the changes you would make to the API contract, the handler and the clients.
      `,
      starter: 'Root causes:\n\nWhy retries caused duplicates:\n\nChanges:\n\nVerification:\n',
      solution: code`
        Root causes: POST /orders is not idempotent; nothing identifies "the same order" across retries. The payment charge and email run inside the database transaction, so a slow request holds locks and, on a retry, both attempts charge. Client and load balancer retries were configured without any server-side deduplication.
        Why retries caused duplicates: the first request was still running (or had committed) when the client gave up at 8 s and resent. The server could not tell the retry from a new order, so it created a second order and charged again. A load-balancer retry after a reset does the same.
        Changes: (1) API contract: require an Idempotency-Key header (generated once per checkout by the client and reused on every retry); store key + request fingerprint + response in the same transaction as the order; replay the stored response on retry, return 409 if the key is reused with a different body, and 409/425 "in progress" while the first attempt is still running. (2) Handler: commit the order first, then charge using the same key as the payment provider's idempotency key, then send the email from an outbox/background job keyed by order id so it is sent once. No HTTP calls inside the transaction. (3) Clients: keep the key across retries, back off with jitter, and raise the timeout above the server's p99. (4) The load balancer must not retry non-idempotent POSTs unless they carry an idempotency key.
        Verification: a test that sends the same request twice concurrently and after a simulated timeout and asserts one order, one charge, one email; refund the 214 duplicates using the order/charge pairs; alert on duplicate charges per user within 1 minute.
      `,
      rubric: rubric([
        ['root-cause', 'Identifies the lack of an idempotency key or natural key as the root cause, not just the slowness.'],
        ['retry-mechanics', 'Explains how client timeouts and load-balancer retries produce a second request the server cannot distinguish.'],
        ['idempotency-contract', 'Specifies a stored idempotency key with fingerprint and replayed response, written atomically with the order.'],
        ['side-effects', 'Moves the charge and email out of the transaction and makes them idempotent (provider key, outbox or job keyed by order).'],
        ['clients', 'Fixes client and load-balancer retry behavior (reuse the key, backoff, no blind POST retries).'],
        ['verification', 'Proposes tests or alerts that would prove the fix and catch a recurrence.'],
      ]),
      hints: ['What does the server know about the second request that would let it recognize a retry?', 'Which steps in the handler cannot be rolled back?'],
      explanation:
        'Slowness is the trigger, but the defect is a non-idempotent create with side effects inside the transaction. The fix combines this lesson\'s idempotency keys with the side-effect patterns in module 6.',
    }),
  ],
);

export default module_(M, 'Concurrency and integrity in CRUD', [racesAtomic, versionsSubmit]);
