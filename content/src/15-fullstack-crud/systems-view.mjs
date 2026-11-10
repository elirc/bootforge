// Systems view: the full-stack CRUD request path at scale. Load balancers, caches, replicas, and queues
// are SIMULATED with plain objects; the outbox exercises use real in-memory node:sqlite.
import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

const SD = 'system-design';

const OUTBOX_SCHEMA =
  "db.exec(`CREATE TABLE stock (item TEXT PRIMARY KEY, qty INTEGER NOT NULL);" +
  ' CREATE TABLE orders (id INTEGER PRIMARY KEY, item TEXT NOT NULL, qty INTEGER NOT NULL);' +
  " CREATE TABLE outbox (id INTEGER PRIMARY KEY, topic TEXT NOT NULL, payload TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0);" +
  " INSERT INTO stock VALUES ('pen', 5), ('ink', 1);`);\n";

const OPEN_DB =
  "const { DatabaseSync } = await import('node:sqlite');\n" +
  "const db = new DatabaseSync(':memory:');\n" +
  OUTBOX_SCHEMA +
  'const all = (sql) => db.prepare(sql).all().map((r) => ({ ...r }));\n';

export default lesson(
  'systems-view',
  'Systems view: full-stack CRUD at scale',
  `
## One request, many machines

In this course a request travelled through functions you wrote: route, auth middleware, validation, service, repository,
SQL. In production the same request crosses **machines**, and each hop is a place where latency adds up, data can be
stale, or something can fail:

\`\`\`
browser cache -> CDN -> load balancer -> app instance (one of many) -> cache (e.g. Redis) -> primary DB / read replica
                                                   \\-> outbox table -> queue -> email worker
\`\`\`

Every hop maps to something you have already built:

| Hop | Where you built the core logic |
|---|---|
| Browser cache and CDN | ETags, \`304\`, and \`Cache-Control\` in **Caching & Idempotency** (\`handle-conditional\`) |
| App instance | the handlers and middleware of **Capstone Drills**; at scale there are many identical copies |
| Cache tier | \`make-cache\` and \`get-or-compute\` from **Caching & Idempotency**, moved out of process |
| Primary and replicas | the SQL of **SQL CRUD Integration**; replicas are copies that lag behind |
| Transactions | \`transfer-tx\` and \`place-order-challenge\` in **Transactions & Consistency** |
| Queue consumers | the idempotency store from **Caching & Idempotency**: messages can arrive twice |

> **Honest label:** load balancers, caches, replicas, and queues in this lesson are **simulated** with plain objects and a
> clock you pass in (\`t\`, \`now\`). The outbox exercises use a **real** in-memory SQLite database.

## Stateless app servers

A load balancer may send each request to a different instance. So an instance must not keep anything a later request
needs: no sessions, carts, or rate-limit counters in a module-level variable. The closure-held \`Map\` that worked in
\`make-api-memory\` breaks the moment there are two instances. That state moves to a shared store (database or cache), and
the instances become interchangeable, so you can add more under load or kill a sick one.

## Transactions versus queues

Use a **transaction** for changes that must happen together or not at all *inside your database* (decrement stock, insert
the order). Use a **queue** for work that is slow, external, or allowed to happen a moment later (send the email, update
search). The trap is the gap between them: if you commit and then the process crashes before publishing, the email is lost;
if you publish first and the transaction rolls back, you email about an order that does not exist. The **outbox pattern**
closes the gap by writing the message into an \`outbox\` table *in the same transaction*, and a relay publishes it afterwards.

### Worked example: the outbox

\`\`\`js
db.exec('BEGIN');
try {
  db.prepare('UPDATE stock SET qty = qty - ? WHERE item = ?').run(qty, item);              // 1
  const { lastInsertRowid } = db.prepare('INSERT INTO orders (item, qty) VALUES (?, ?)').run(item, qty); // 2
  db.prepare('INSERT INTO outbox (topic, payload) VALUES (?, ?)')
    .run('order.placed', JSON.stringify({ orderId: Number(lastInsertRowid), item, qty }));  // 3
  db.exec('COMMIT');                                                                         // 4
} catch (err) { db.exec('ROLLBACK'); throw err; }
\`\`\`

Lines 1-3 are one atomic unit: either the stock, the order, *and* the message exist, or none do. Line 4 makes them
durable together. A separate relay later reads unsent outbox rows and publishes them; if it crashes mid-way it publishes
some messages **again**, which is why every consumer must be idempotent (dedupe by message id).

## Common mistakes

- Keeping sessions or counters in process memory behind a load balancer.
- Updating the cache and then the database (a crash leaves the cache lying); write the database, then **delete** the cache key.
- Reading your own write from a lagging replica: the user saves and the page shows the old value.
- Sending email or charging a card inside a database transaction (slow, and not rolled back on failure).
- Consumers that assume each message arrives exactly once.
`,
  [
    quiz({
      slug: 'quiz-stateless',
      title: 'Why stateless instances?',
      skills: [SD, 'scalability'],
      prompt: 'An API stores logged-in sessions in a `Map` inside the Node process. It works on one server. What happens behind a load balancer with four instances?',
      options: [
        'Nothing changes: Node keeps one Map per machine, and all four instances share it',
        'Users are randomly logged out when a request hits another instance',
        'The load balancer copies the Map to every instance',
        'Sessions become faster because they are spread out',
      ],
      answer: 1,
      hints: ['Each instance is a separate process with its own memory.'],
      explanation:
        'Process memory is per instance. Moving sessions to a shared store (or using signed tokens, as in Auth & Tokens) makes instances interchangeable, which is what lets you scale horizontally and replace failed instances.',
    }),
    quiz({
      slug: 'quiz-tx-vs-queue',
      title: 'Transaction or queue?',
      skills: [SD, 'sql-transactions'],
      prompt: 'Placing an order must decrement stock, insert the order, and send a confirmation email. Which design is correct?',
      options: [
        'Do all three inside one database transaction, sending the email before COMMIT',
        'Send the email first, then run the transaction',
        'One transaction writes stock, the order, and an outbox row; a relay emails after commit',
        'Run stock and order in separate transactions, then send the email once both have committed',
      ],
      answer: 2,
      hints: ['Which steps live in your database, and which talk to the outside world?'],
      explanation:
        'Stock and order must be atomic, so they share a transaction. The email is external and cannot be rolled back, so it goes through a queue; writing the outbox row in the same transaction guarantees the message exists if and only if the order does.',
    }),
    quiz({
      slug: 'quiz-cache-write-order',
      title: 'Cache-aside on writes',
      skills: [SD, 'caching'],
      prompt: 'With a cache-aside cache in front of the database, what should a successful `PUT /todos/7` do?',
      options: [
        'Write the new value into the cache, then into the database',
        'Write the database, then delete the cache key `todo:7`',
        'Only write the cache; a background job syncs the database',
        'Write the database and leave the cache alone until its TTL expires',
      ],
      answer: 1,
      hints: ['What happens if the process crashes between the two steps?'],
      explanation:
        'The database is the source of truth, so it is written first. Deleting the cache key makes the next read miss and reload the fresh row, and (unlike writing the key) it avoids races where two writers leave the cache holding the older value. Waiting for the TTL shows stale data to everyone for up to the TTL.',
    }),
    quiz({
      slug: 'quiz-read-your-writes',
      title: 'Saved, but the page shows the old value',
      skills: [SD, 'consistency'],
      prompt: 'Reads go to a read replica that lags the primary by up to 2 seconds. A user saves their profile and is redirected to it, which shows the OLD name. What is the standard fix?',
      options: [
        'Add more replicas',
        'Read from the primary for that user for a short time after a write',
        'Make the redirect wait 2 seconds so the replica has time to catch up',
        'Stop using replicas entirely',
      ],
      answer: 1,
      hints: ['Only the user who just wrote needs to see the new value immediately.'],
      explanation:
        'Read-your-writes routing keeps the scaling benefit of replicas for everyone else while guaranteeing a writer sees their own change. Sleeping is fragile (lag varies) and dropping replicas sacrifices the read capacity you added them for.',
    }),
    outputEx({
      slug: 'output-latency-budget',
      title: 'Predict the output: a request latency budget',
      skills: [SD, 'scalability'],
      code: code`
        const hops = [
          { name: 'cdn', ms: 5 },
          { name: 'lb', ms: 1 },
          { name: 'auth', ms: 3 },
          { parallel: [{ name: 'db', ms: 40 }, { name: 'cache', ms: 2 }, { name: 'flags', ms: 15 }] },
          { name: 'render', ms: 6 },
        ];
        let total = 0;
        const path = [];
        for (const h of hops) {
          if (h.parallel) {
            const slow = h.parallel.reduce((a, b) => (b.ms > a.ms ? b : a));
            total += slow.ms;
            path.push(slow.name);
          } else {
            total += h.ms;
            path.push(h.name);
          }
        }
        console.log(total, path.join(' > '));
      `,
      hints: ['A parallel group costs only its slowest member.'],
      explanation:
        'Sequential hops add up: 5 + 1 + 3 + 6 = 15, and the parallel group costs its slowest member, the 40 ms database query, for 55 ms total. The critical path shows where optimization pays: shaving the cache from 2 ms to 1 ms changes nothing; caching the database query changes everything.',
    }),
    outputEx({
      slug: 'output-outbox-rollback',
      title: 'Predict the output: an outbox inside a transaction',
      skills: [SD, 'sql-transactions'],
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec("CREATE TABLE stock (item TEXT PRIMARY KEY, qty INTEGER NOT NULL CHECK (qty >= 0));");
        db.exec("CREATE TABLE outbox (id INTEGER PRIMARY KEY, topic TEXT NOT NULL);");
        db.exec("INSERT INTO stock VALUES ('pen', 1);");
        function order(qty) {
          db.exec('BEGIN');
          try {
            db.prepare("INSERT INTO outbox (topic) VALUES ('order.placed')").run();
            db.prepare("UPDATE stock SET qty = qty - ? WHERE item = 'pen'").run(qty);
            db.exec('COMMIT');
            return 'ok';
          } catch {
            db.exec('ROLLBACK');
            return 'rolled back';
          }
        }
        console.log(order(2));
        console.log(order(1));
        const count = (sql) => db.prepare(sql).get().n;
        console.log('outbox', count('SELECT COUNT(*) AS n FROM outbox'), 'stock', count("SELECT qty AS n FROM stock"));
      `,
      hints: ['The CHECK constraint rejects a negative quantity; what happens to the outbox row inserted before it?'],
      explanation:
        'The first order inserts an outbox row, then the stock update violates the CHECK constraint, so ROLLBACK removes the outbox row too: no message about an order that never happened. The second order commits both. One message, stock 0: the database guarantees message and state agree.',
    }),
    fnEx({
      slug: 'critical-path',
      title: 'Compute a request\'s critical path',
      skills: [SD, 'scalability'],
      prompt: code`
        Export \`criticalPath(hops)\`. Each hop is either \`{ name, ms }\` (sequential) or \`{ parallel: [{ name, ms }, ...] }\`
        (calls made concurrently, e.g. with \`Promise.all\` from Asynchronous JavaScript). A parallel group costs its slowest member;
        if two tie, the first listed is on the path. Return \`{ total, path }\` where \`path\` is the names along the critical path.
      `,
      fn: 'criticalPath',
      cases: [
        { args: [[{ name: 'lb', ms: 1 }, { name: 'db', ms: 30 }]], expect: { total: 31, path: ['lb', 'db'] } },
        {
          args: [[{ name: 'auth', ms: 4 }, { parallel: [{ name: 'user', ms: 10 }, { name: 'orders', ms: 25 }] }, { name: 'json', ms: 1 }]],
          expect: { total: 30, path: ['auth', 'orders', 'json'] },
        },
        { args: [[{ parallel: [{ name: 'a', ms: 5 }, { name: 'b', ms: 5 }] }]], expect: { total: 5, path: ['a'] } },
        { args: [[]], expect: { total: 0, path: [] } },
      ],
      starter: code`
        export function criticalPath(hops) {
          // your code here
        }
      `,
      solution: code`
        export function criticalPath(hops) {
          let total = 0;
          const path = [];
          for (const h of hops) {
            const step = h.parallel ? h.parallel.reduce((a, b) => (b.ms > a.ms ? b : a)) : h;
            total += step.ms;
            path.push(step.name);
          }
          return { total, path };
        }
      `,
      hints: ['Reduce a parallel group to its slowest member, keeping the first on ties (`>` not `>=`).', 'Then treat every hop as sequential.'],
      explanation:
        'Latency budgets are additive along the critical path and only the slowest branch of a parallel fan-out matters. This is the first calculation in any performance review: before caching anything, find which hop dominates.',
    }),
    fnEx({
      slug: 'read-tiers',
      title: 'Read through a stack of cache tiers',
      skills: [SD, 'caching'],
      prompt: code`
        Export \`readTiers(tiers, key)\`. \`tiers\` is ordered fastest first, e.g. \`[{ name: 'memory', data }, { name: 'redis', data }, { name: 'db', data }]\`,
        where each \`data\` is a plain object. This is \`get-or-compute\` from **Caching & Idempotency** stretched across machines.
        Return \`{ value, source, fill }\`: the value from the FIRST tier that has the key (\`key in data\`), that tier's name,
        and the names of the faster tiers that missed (they should be back-filled). If no tier has it: \`{ value: null, source: null, fill: [] }\`.
      `,
      fn: 'readTiers',
      cases: [
        { args: [[{ name: 'memory', data: { a: 1 } }, { name: 'db', data: { a: 2 } }], 'a'], expect: { value: 1, source: 'memory', fill: [] } },
        { args: [[{ name: 'memory', data: {} }, { name: 'redis', data: {} }, { name: 'db', data: { a: 3 } }], 'a'], expect: { value: 3, source: 'db', fill: ['memory', 'redis'] } },
        { args: [[{ name: 'memory', data: {} }, { name: 'redis', data: { a: 0 } }, { name: 'db', data: { a: 9 } }], 'a'], expect: { value: 0, source: 'redis', fill: ['memory'] } },
        { args: [[{ name: 'memory', data: {} }, { name: 'db', data: {} }], 'z'], expect: { value: null, source: null, fill: [] } },
      ],
      starter: code`
        export function readTiers(tiers, key) {
          // your code here
        }
      `,
      solution: code`
        export function readTiers(tiers, key) {
          for (let i = 0; i < tiers.length; i++) {
            if (key in tiers[i].data) {
              return { value: tiers[i].data[key], source: tiers[i].name, fill: tiers.slice(0, i).map((t) => t.name) };
            }
          }
          return { value: null, source: null, fill: [] };
        }
      `,
      hints: ['Use `key in data`, not truthiness: 0 is a real cached value.', 'The faster tiers that missed are `tiers.slice(0, i)`.'],
      explanation:
        'Each tier trades capacity for speed; a miss falls through to the next one and the result is copied back up so the next read is fast. Using `in` rather than truthiness matters: caching a falsy value (0, empty string) is still a hit.',
    }),
    fnEx({
      slug: 'cache-aside-write',
      title: 'Cache-aside write: database first, then invalidate',
      skills: [SD, 'caching'],
      prompt: code`
        Export \`applyWrite(state, write)\` where \`state = { db, cache }\` (plain objects keyed by id) and \`write = { id, value }\`.
        Return a NEW state where \`db[id]\` is the new value and the cache entry for \`id\` is **removed** (not updated).
        Do not mutate the input state.
      `,
      fn: 'applyWrite',
      cases: [
        { args: [{ db: { 1: 'a' }, cache: { 1: 'a', 2: 'b' } }, { id: 1, value: 'A' }], expect: { db: { 1: 'A' }, cache: { 2: 'b' } } },
        { args: [{ db: {}, cache: {} }, { id: 5, value: 'new' }], expect: { db: { 5: 'new' }, cache: {} } },
        { args: [{ db: { 2: 'b' }, cache: { 2: 'b' } }, { id: 3, value: 'c' }], expect: { db: { 2: 'b', 3: 'c' }, cache: { 2: 'b' } } },
      ],
      starter: code`
        export function applyWrite(state, write) {
          // your code here
          return state;
        }
      `,
      solution: code`
        export function applyWrite(state, { id, value }) {
          const db = { ...state.db, [id]: value };
          const { [id]: _dropped, ...cache } = state.cache;
          return { db, cache };
        }
      `,
      hints: ['Spread db and set the key.', 'Remove a key immutably with rest destructuring: `const { [id]: _, ...rest } = obj`.'],
      explanation:
        'Deleting rather than updating the cache is the safe default: if two writes race, the next read reloads whatever the database committed last, instead of keeping whichever cache write happened to land second.',
    }),
    fnEx({
      slug: 'route-read',
      title: 'Read-your-writes routing',
      skills: [SD, 'consistency'],
      prompt: code`
        Export \`routeRead(req, lastWriteAt, now, lagMs)\` returning \`'primary'\` or \`'replica'\`.
        - \`req = { method, userId }\`. Any method other than GET goes to \`'primary'\`.
        - \`lastWriteAt\` is an object mapping userId to the time of that user's last write (absent if none).
        - A GET from a user who wrote less than \`lagMs\` ago (\`now - lastWriteAt[userId] < lagMs\`) goes to the primary; otherwise the replica.
      `,
      fn: 'routeRead',
      cases: [
        { args: [{ method: 'POST', userId: 'u1' }, {}, 100, 2000], expect: 'primary' },
        { args: [{ method: 'GET', userId: 'u1' }, {}, 100, 2000], expect: 'replica' },
        { args: [{ method: 'GET', userId: 'u1' }, { u1: 9000 }, 10000, 2000], expect: 'primary' },
        { args: [{ method: 'GET', userId: 'u1' }, { u1: 8000 }, 10000, 2000], expect: 'replica' },
        { args: [{ method: 'GET', userId: 'u2' }, { u1: 9999 }, 10000, 2000], expect: 'replica' },
        { args: [{ method: 'DELETE', userId: 'u2' }, {}, 0, 0], expect: 'primary' },
      ],
      starter: code`
        export function routeRead(req, lastWriteAt, now, lagMs) {
          // your code here
          return 'replica';
        }
      `,
      solution: code`
        export function routeRead(req, lastWriteAt, now, lagMs) {
          if (req.method !== 'GET') return 'primary';
          const t = lastWriteAt[req.userId];
          return t !== undefined && now - t < lagMs ? 'primary' : 'replica';
        }
      `,
      hints: ['Writes always go to the primary.', 'Look up the user\'s last write time; absent means replica.'],
      explanation:
        'Replicas add read capacity at the cost of lag. Routing only recent writers to the primary keeps nearly all reads on replicas while making sure nobody sees their own save disappear.',
    }),
    fnEx({
      slug: 'pick-backend',
      title: 'Round-robin over healthy instances',
      skills: [SD, 'scalability'],
      prompt: code`
        Export \`pickBackend(backends, counter)\`: \`backends\` is \`[{ id, healthy }]\`, \`counter\` is the load balancer's position.
        Start at index \`counter % backends.length\` and scan forward (wrapping) for the first healthy backend.
        Return \`{ id, next }\` where \`next\` is the index after the chosen one (not wrapped: \`chosenIndex + 1\`).
        If none are healthy, return \`{ id: null, next: counter }\`.
      `,
      fn: 'pickBackend',
      cases: [
        { args: [[{ id: 'a', healthy: true }, { id: 'b', healthy: true }], 0], expect: { id: 'a', next: 1 } },
        { args: [[{ id: 'a', healthy: true }, { id: 'b', healthy: true }], 3], expect: { id: 'b', next: 2 } },
        { args: [[{ id: 'a', healthy: true }, { id: 'b', healthy: false }, { id: 'c', healthy: true }], 1], expect: { id: 'c', next: 3 } },
        { args: [[{ id: 'a', healthy: true }, { id: 'b', healthy: false }, { id: 'c', healthy: false }], 2], expect: { id: 'a', next: 1 } },
        { args: [[{ id: 'a', healthy: false }], 4], expect: { id: null, next: 4 } },
      ],
      starter: code`
        export function pickBackend(backends, counter) {
          // your code here
        }
      `,
      solution: code`
        export function pickBackend(backends, counter) {
          const n = backends.length;
          for (let step = 0; step < n; step++) {
            const i = (counter + step) % n;
            if (backends[i].healthy) return { id: backends[i].id, next: i + 1 };
          }
          return { id: null, next: counter };
        }
      `,
      hints: ['Try at most n positions: `(counter + step) % n`.', 'Return the chosen index + 1 as the next counter.'],
      explanation:
        'Round robin works only because instances are stateless: any healthy one can serve any request. Skipping unhealthy instances (found by health checks) is what turns many copies into availability rather than many places to fail.',
    }),
    fnEx({
      slug: 'token-bucket',
      title: 'A token-bucket rate limiter',
      skills: [SD, 'rate-limiting'],
      prompt: code`
        Export \`take(bucket, now, opts)\` with \`bucket = { tokens, at }\` (time in ms) and \`opts = { capacity, perSecond }\`.
        First refill: \`tokens = min(capacity, tokens + (now - at) / 1000 * perSecond)\`, \`at = now\`.
        If tokens >= 1, spend one: \`{ allowed: true, bucket: { tokens: tokens - 1, at: now } }\`; else \`{ allowed: false, bucket: { tokens, at: now } }\`.
        (Behind a load balancer this bucket must live in a shared store keyed by user, not in instance memory.)
      `,
      fn: 'take',
      cases: [
        { args: [{ tokens: 2, at: 0 }, 0, { capacity: 2, perSecond: 1 }], expect: { allowed: true, bucket: { tokens: 1, at: 0 } } },
        { args: [{ tokens: 0, at: 0 }, 500, { capacity: 2, perSecond: 1 }], expect: { allowed: false, bucket: { tokens: 0.5, at: 500 } } },
        { args: [{ tokens: 0.5, at: 500 }, 1000, { capacity: 2, perSecond: 1 }], expect: { allowed: true, bucket: { tokens: 0, at: 1000 } } },
        { args: [{ tokens: 1, at: 0 }, 60000, { capacity: 3, perSecond: 2 }], expect: { allowed: true, bucket: { tokens: 2, at: 60000 } } },
      ],
      starter: code`
        export function take(bucket, now, { capacity, perSecond }) {
          // your code here
          return { allowed: true, bucket };
        }
      `,
      solution: code`
        export function take(bucket, now, { capacity, perSecond }) {
          const tokens = Math.min(capacity, bucket.tokens + ((now - bucket.at) / 1000) * perSecond);
          if (tokens >= 1) return { allowed: true, bucket: { tokens: tokens - 1, at: now } };
          return { allowed: false, bucket: { tokens, at: now } };
        }
      `,
      hints: ['Refill from elapsed time first, capped at capacity.', 'Then decide; always return a new bucket with `at: now`.'],
      explanation:
        'A token bucket allows short bursts (up to capacity) while enforcing an average rate. The function is pure over `{ tokens, at }`, which is exactly what makes it easy to store in a shared cache so every app instance enforces the same limit.',
    }),
    fnEx({
      slug: 'idempotent-consumer',
      title: 'An idempotent queue consumer',
      skills: [SD, 'idempotency'],
      prompt: code`
        Queues deliver **at least once**: after a relay crash the same message can arrive twice. Export \`consume(messages, seen)\`:
        \`messages\` is \`[{ id, account, amount }]\` in delivery order, \`seen\` is an array of message ids already processed.
        Apply each message id at most once, adding \`amount\` to \`balances[account]\` (starting at 0).
        Return \`{ balances, seen }\` where \`seen\` is the original ids followed by newly processed ids in order.
        This is the idempotency store from **Caching & Idempotency** applied to a consumer.
      `,
      fn: 'consume',
      cases: [
        { args: [[{ id: 'm1', account: 'a', amount: 5 }, { id: 'm1', account: 'a', amount: 5 }], []], expect: { balances: { a: 5 }, seen: ['m1'] } },
        {
          args: [[{ id: 'm2', account: 'a', amount: 3 }, { id: 'm3', account: 'b', amount: 1 }, { id: 'm2', account: 'a', amount: 3 }], ['m1']],
          expect: { balances: { a: 3, b: 1 }, seen: ['m1', 'm2', 'm3'] },
        },
        { args: [[{ id: 'm1', account: 'a', amount: 9 }], ['m1']], expect: { balances: {}, seen: ['m1'] } },
        { args: [[], []], expect: { balances: {}, seen: [] } },
      ],
      starter: code`
        export function consume(messages, seen) {
          // your code here
        }
      `,
      solution: code`
        export function consume(messages, seen) {
          const done = new Set(seen);
          const out = [...seen];
          const balances = {};
          for (const m of messages) {
            if (done.has(m.id)) continue;
            done.add(m.id);
            out.push(m.id);
            balances[m.account] = (balances[m.account] ?? 0) + m.amount;
          }
          return { balances, seen: out };
        }
      `,
      hints: ['Keep a Set of processed ids, starting from `seen`.', 'Skip a message whose id is already in the set.'],
      explanation:
        'Exactly-once delivery is not something a queue can promise across crashes; exactly-once *effects* come from at-least-once delivery plus an idempotent consumer. In production the seen set lives in the database, updated in the same transaction as the balance.',
    }),
    codeEx({
      slug: 'outbox-order',
      title: 'Place an order with a transactional outbox (real SQLite)',
      skills: [SD, 'sql-transactions'],
      prompt: code`
        Tables (real \`node:sqlite\`): \`stock (item TEXT PRIMARY KEY, qty INTEGER NOT NULL)\`,
        \`orders (id INTEGER PRIMARY KEY, item TEXT NOT NULL, qty INTEGER NOT NULL)\`,
        \`outbox (id INTEGER PRIMARY KEY, topic TEXT NOT NULL, payload TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0)\`.

        1. Export \`placeOrder(db, { item, qty })\`. In ONE transaction: if the item is missing or its stock is below \`qty\`,
           throw \`Error('out of stock')\` and change nothing; otherwise decrement stock, insert the order, and insert an outbox row
           with topic \`'order.placed'\` and payload \`JSON.stringify({ orderId, item, qty })\`. Return \`orderId\` as a number.
           If ANY statement fails, roll back and rethrow (the same rule as \`transfer-tx\` in **Transactions & Consistency**).
        2. Export \`relay(db, publish)\`: read unsent outbox rows in id order and call \`publish(topic, parsedPayload)\` for each.
           Mark a row \`sent = 1\` only AFTER its publish succeeds. If publish throws, stop and leave that row and later rows unsent.
           Return how many rows were published.
      `,
      starter: code`
        export function placeOrder(db, { item, qty }) {
          db.prepare('UPDATE stock SET qty = qty - ? WHERE item = ?').run(qty, item);
          const info = db.prepare('INSERT INTO orders (item, qty) VALUES (?, ?)').run(item, qty);
          // TODO: outbox row, stock check, one transaction
          return Number(info.lastInsertRowid);
        }

        export function relay(db, publish) {
          // your code here
          return 0;
        }
      `,
      solution: code`
        export function placeOrder(db, { item, qty }) {
          db.exec('BEGIN');
          try {
            const row = db.prepare('SELECT qty FROM stock WHERE item = ?').get(item);
            if (!row || row.qty < qty) throw new Error('out of stock');
            db.prepare('UPDATE stock SET qty = qty - ? WHERE item = ?').run(qty, item);
            const orderId = Number(db.prepare('INSERT INTO orders (item, qty) VALUES (?, ?)').run(item, qty).lastInsertRowid);
            db.prepare('INSERT INTO outbox (topic, payload) VALUES (?, ?)').run('order.placed', JSON.stringify({ orderId, item, qty }));
            db.exec('COMMIT');
            return orderId;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }

        export function relay(db, publish) {
          const rows = db.prepare('SELECT id, topic, payload FROM outbox WHERE sent = 0 ORDER BY id').all();
          let published = 0;
          for (const r of rows) {
            try {
              publish(r.topic, JSON.parse(r.payload));
            } catch {
              break;
            }
            db.prepare('UPDATE outbox SET sent = 1 WHERE id = ?').run(r.id);
            published++;
          }
          return published;
        }
      `,
      tests: [
        {
          name: 'a successful order writes stock, order, and outbox together',
          code:
            "assert.equal(typeof mod.placeOrder, 'function', 'export placeOrder');\n" +
            OPEN_DB +
            "const id = mod.placeOrder(db, { item: 'pen', qty: 2 });\n" +
            "assert.equal(id, 1);\n" +
            "assert.deepStrictEqual(all('SELECT item, qty FROM stock ORDER BY item'), [{ item: 'ink', qty: 1 }, { item: 'pen', qty: 3 }]);\n" +
            "assert.deepStrictEqual(all('SELECT id, item, qty FROM orders'), [{ id: 1, item: 'pen', qty: 2 }]);\n" +
            "assert.deepStrictEqual(all('SELECT topic, payload, sent FROM outbox'), [{ topic: 'order.placed', payload: JSON.stringify({ orderId: 1, item: 'pen', qty: 2 }), sent: 0 }]);",
        },
        {
          name: 'insufficient or unknown stock throws and changes nothing',
          code:
            "assert.equal(typeof mod.placeOrder, 'function', 'export placeOrder');\n" +
            OPEN_DB +
            "assert.throws(() => mod.placeOrder(db, { item: 'ink', qty: 2 }), /out of stock/);\n" +
            "assert.throws(() => mod.placeOrder(db, { item: 'cap', qty: 1 }), /out of stock/);\n" +
            "assert.deepStrictEqual(all('SELECT item, qty FROM stock ORDER BY item'), [{ item: 'ink', qty: 1 }, { item: 'pen', qty: 5 }]);\n" +
            "assert.deepStrictEqual(all('SELECT * FROM orders'), []);\n" +
            "assert.deepStrictEqual(all('SELECT * FROM outbox'), []);\n" +
            "db.exec('BEGIN'); db.exec('ROLLBACK');",
        },
        {
          name: 'a failure while writing the outbox rolls back stock and order',
          code:
            "assert.equal(typeof mod.placeOrder, 'function', 'export placeOrder');\n" +
            OPEN_DB +
            "db.exec(\"CREATE TRIGGER fail_outbox BEFORE INSERT ON outbox BEGIN SELECT RAISE(ABORT, 'injected outbox failure'); END\");\n" +
            "assert.throws(() => mod.placeOrder(db, { item: 'pen', qty: 1 }), /injected outbox failure/);\n" +
            "assert.deepStrictEqual(all(\"SELECT qty FROM stock WHERE item = 'pen'\"), [{ qty: 5 }]);\n" +
            "assert.deepStrictEqual(all('SELECT * FROM orders'), []);\n" +
            "db.exec('DROP TRIGGER fail_outbox');\n" +
            "assert.equal(mod.placeOrder(db, { item: 'pen', qty: 1 }), 1, 'the connection must be usable after a rollback');",
        },
        {
          name: 'relay publishes in order and marks rows sent only after success',
          code:
            "assert.equal(typeof mod.relay, 'function', 'export relay');\n" +
            OPEN_DB +
            "mod.placeOrder(db, { item: 'pen', qty: 1 }); mod.placeOrder(db, { item: 'ink', qty: 1 }); mod.placeOrder(db, { item: 'pen', qty: 2 });\n" +
            "const got = [];\n" +
            "let calls = 0;\n" +
            "const flaky = (topic, payload) => { calls++; if (calls === 2) throw new Error('broker down'); got.push([topic, payload.orderId]); };\n" +
            "assert.equal(mod.relay(db, flaky), 1);\n" +
            "assert.deepStrictEqual(got, [['order.placed', 1]]);\n" +
            "assert.deepStrictEqual(all('SELECT id, sent FROM outbox ORDER BY id'), [{ id: 1, sent: 1 }, { id: 2, sent: 0 }, { id: 3, sent: 0 }]);\n" +
            "assert.equal(mod.relay(db, (topic, payload) => got.push([topic, payload.orderId])), 2);\n" +
            "assert.deepStrictEqual(got, [['order.placed', 1], ['order.placed', 2], ['order.placed', 3]]);\n" +
            "assert.equal(mod.relay(db, () => { throw new Error('should not be called'); }), 0);",
        },
      ],
      hints: [
        'Wrap placeOrder in BEGIN / COMMIT with ROLLBACK in a catch that rethrows.',
        'Check stock with a SELECT inside the transaction before any write.',
        'In relay, call publish first and only then run the UPDATE; break out of the loop on the first throw.',
      ],
      explanation:
        'The outbox row is written in the same transaction as the business change, so a message exists exactly when the order does, even if the process crashes right after COMMIT. The relay marks rows sent only after a successful publish; a crash between publish and update re-sends a message, which is safe because consumers are idempotent.',
    }),
    fnEx({
      slug: 'health-aggregate',
      title: 'Aggregate dependency health checks',
      skills: [SD, 'reliability'],
      prompt: code`
        A load balancer polls \`GET /health\` on every instance. Export \`health(checks)\` where \`checks\` is \`[{ name, ok, critical }]\`.
        Return \`{ status, code, failing }\`:
        - any failing critical check: \`status: 'down'\`, \`code: 503\` (take this instance out of rotation)
        - otherwise any failing non-critical check: \`status: 'degraded'\`, \`code: 200\` (keep serving, e.g. without the cache)
        - otherwise \`status: 'up'\`, \`code: 200\`
        \`failing\` lists the names of all failing checks in input order.
      `,
      fn: 'health',
      cases: [
        { args: [[{ name: 'db', ok: true, critical: true }, { name: 'cache', ok: true, critical: false }]], expect: { status: 'up', code: 200, failing: [] } },
        { args: [[{ name: 'db', ok: true, critical: true }, { name: 'cache', ok: false, critical: false }]], expect: { status: 'degraded', code: 200, failing: ['cache'] } },
        { args: [[{ name: 'cache', ok: false, critical: false }, { name: 'db', ok: false, critical: true }]], expect: { status: 'down', code: 503, failing: ['cache', 'db'] } },
        { args: [[]], expect: { status: 'up', code: 200, failing: [] } },
      ],
      starter: code`
        export function health(checks) {
          // your code here
          return { status: 'up', code: 200, failing: [] };
        }
      `,
      solution: code`
        export function health(checks) {
          const bad = checks.filter((c) => !c.ok);
          const failing = bad.map((c) => c.name);
          if (bad.some((c) => c.critical)) return { status: 'down', code: 503, failing };
          if (bad.length) return { status: 'degraded', code: 200, failing };
          return { status: 'up', code: 200, failing };
        }
      `,
      hints: ['Collect failing checks first.', 'Critical failures win over non-critical ones.'],
      explanation:
        'Distinguishing critical from non-critical dependencies is graceful degradation: losing the cache makes an instance slower, not useless, so it should keep serving. Returning 503 only when it truly cannot serve stops the load balancer from pulling every instance at once over a cache blip.',
    }),
    writtenEx({
      slug: 'review-checkout-design',
      title: 'Design review: checkout at 10x traffic',
      format: 'pr-review',
      difficulty: 2,
      skills: [SD, 'sql-transactions'],
      prompt: code`
        Marketing expects 10x traffic for a sale. The checkout service runs on 6 instances behind a round-robin load balancer, with
        a primary database and two read replicas (lag up to 3 s). A design doc proposes:

        1. Keep each user's cart in a \`Map\` inside the instance "for speed".
        2. \`POST /checkout\` opens a transaction, decrements stock, inserts the order, **calls the payment provider and sends the
           confirmation email**, then commits.
        3. After checkout, redirect to \`/orders/:id\`, which reads from a replica.
        4. Product prices are cached for 1 hour; admin price changes update the database only.
        5. The email worker processes "order.placed" messages and assumes each arrives once.

        Review the design: for each point, say what goes wrong at scale and what you would do instead, naming the techniques
        from this course and lesson.
      `,
      starter: 'Carts:\n\nCheckout transaction:\n\nOrder page:\n\nPrices:\n\nEmail worker:\n',
      solution: code`
        1. Carts in instance memory vanish or "switch" when round robin sends the next request to another instance, and are lost on deploy. Store carts in a shared store (database or cache) keyed by user so instances stay stateless.
        2. Calling the payment provider and sending email inside the transaction holds row locks for the duration of slow external calls (lock contention at 10x traffic), and an email sent before a later rollback cannot be unsent. Keep the transaction to stock, order, and an outbox row; publish after commit. Charge with an idempotency key so a retry does not double-charge, and record the payment result in its own short transaction.
        3. The order page reads a replica up to 3 s behind, so the user sees "order not found" right after paying. Route the writer's reads to the primary for a window longer than the lag (read-your-writes).
        4. A 1-hour price cache shows old prices for up to an hour after an admin change. Delete or invalidate the cache key when the database write succeeds (cache-aside), and price the order from the database inside the checkout transaction, not from the cache.
        5. Delivery is at least once (the outbox relay re-sends after a crash), so customers get duplicate emails. Make the worker idempotent: record processed message ids and skip duplicates.
      `,
      rubric: [
        { id: 'stateless', label: 'Explains why carts in instance memory break behind a load balancer and moves them to a shared store.' },
        { id: 'tx-scope', label: 'Removes external calls from the transaction, citing lock duration and non-rollbackable side effects, and uses an outbox.' },
        { id: 'payment-idempotency', label: 'Requires an idempotency key or equivalent so payment retries cannot double-charge.' },
        { id: 'read-your-writes', label: 'Fixes the replica-lag order page with read-your-writes routing to the primary.' },
        { id: 'invalidation', label: 'Fixes stale prices with invalidation on write and takes the charged price from the database, not the cache.' },
        { id: 'idempotent-consumer', label: 'Makes the email worker dedupe by message id because delivery is at least once.' },
      ],
      hints: ['For each point, ask: what happens when the next request hits a different instance, or a step fails halfway?'],
      explanation:
        'Each proposal works on one machine with no failures and breaks at scale in a predictable way. The fixes reuse the course\'s core techniques (transactions, cache-aside, idempotency keys) plus the systems patterns of this lesson (stateless instances, outbox, read-your-writes, idempotent consumers).',
    }),
    fnEx({
      slug: 'cache-aside-log',
      title: 'Trace a cache-aside cache over time',
      skills: [SD, 'caching'],
      prompt: code`
        Export \`cacheAsideLog(requests, opts)\` with \`opts = { ttl, seed }\` (\`seed\`: the initial database, \`{ id: value }\`).
        Requests are sorted by \`t\`:
        - \`{ t, method: 'PUT', id, value }\`: write the database, then delete the cache entry for id.
        - \`{ t, method: 'GET', id }\`: if the cache has id and \`t < expiresAt\`: source \`'cache'\`. Otherwise read the database
          (value \`null\` if absent), source \`'db'\`, and cache it with \`expiresAt = t + ttl\`.
        Return the log of GETs as \`{ t, id, value, source }\`.
      `,
      fn: 'cacheAsideLog',
      cases: [
        {
          args: [
            [
              { t: 0, method: 'GET', id: 'a' },
              { t: 5, method: 'GET', id: 'a' },
              { t: 6, method: 'PUT', id: 'a', value: 2 },
              { t: 7, method: 'GET', id: 'a' },
              { t: 17, method: 'GET', id: 'a' },
            ],
            { ttl: 10, seed: { a: 1 } },
          ],
          expect: [
            { t: 0, id: 'a', value: 1, source: 'db' },
            { t: 5, id: 'a', value: 1, source: 'cache' },
            { t: 7, id: 'a', value: 2, source: 'db' },
            { t: 17, id: 'a', value: 2, source: 'db' },
          ],
        },
        {
          args: [[{ t: 0, method: 'GET', id: 'x' }, { t: 1, method: 'GET', id: 'x' }, { t: 2, method: 'PUT', id: 'x', value: 'v' }, { t: 3, method: 'GET', id: 'x' }], { ttl: 100, seed: {} }],
          expect: [
            { t: 0, id: 'x', value: null, source: 'db' },
            { t: 1, id: 'x', value: null, source: 'cache' },
            { t: 3, id: 'x', value: 'v', source: 'db' },
          ],
        },
        { args: [[], { ttl: 1, seed: {} }], expect: [] },
      ],
      starter: code`
        export function cacheAsideLog(requests, { ttl, seed }) {
          const log = [];
          // your code here
          return log;
        }
      `,
      solution: code`
        export function cacheAsideLog(requests, { ttl, seed }) {
          const db = { ...seed };
          const cache = new Map();
          const log = [];
          for (const r of requests) {
            if (r.method === 'PUT') {
              db[r.id] = r.value;
              cache.delete(r.id);
              continue;
            }
            const hit = cache.get(r.id);
            if (hit && r.t < hit.expiresAt) {
              log.push({ t: r.t, id: r.id, value: hit.value, source: 'cache' });
            } else {
              const value = r.id in db ? db[r.id] : null;
              cache.set(r.id, { value, expiresAt: r.t + ttl });
              log.push({ t: r.t, id: r.id, value, source: 'db' });
            }
          }
          return log;
        }
      `,
      hints: ['Copy the seed so you never mutate the caller\'s object.', 'A cache entry stores `{ value, expiresAt }`; a PUT deletes it.'],
      explanation:
        'This is the read and write halves of cache-aside together. Note the second case: a miss for an absent id caches `null` (negative caching), which protects the database from repeated lookups of missing keys, and the PUT invalidation makes the new value visible immediately.',
    }),
    fnEx({
      slug: 'stack-simulation-challenge',
      title: 'Challenge: cache, replicas, and read-your-writes together',
      difficulty: 3,
      skills: [SD, 'consistency'],
      prompt: code`
        Simulate the read path of a scaled CRUD service. Export \`simulateStack(requests, opts)\` with \`opts = { ttl, lag, seed }\`.
        The primary database starts as \`seed\`; a replica applies each write \`lag\` ms after it happened. Requests are sorted by \`t\`.

        - \`{ t, method: 'PUT', user, id, value }\`: write the primary (record the write time for this id and for this user) and delete the cache entry for id.
        - \`{ t, method: 'GET', user, id }\`, in this order:
          1. **Read-your-writes:** if this user wrote anything less than \`lag\` ms ago (\`t - lastUserWrite < lag\`): read the primary, source \`'primary'\`, do not touch the cache.
          2. **Cache hit:** if the cache has id and \`t < expiresAt\`: source \`'cache'\`.
          3. **Miss:** if id was written less than \`lag\` ms ago (by anyone), the replica may be stale, so read the primary (source \`'primary'\`);
             otherwise read the replica (source \`'replica'\`). Either way, cache the value with \`expiresAt = t + ttl\`.
        The replica's value for id at time t is the latest write with \`writeTime + lag <= t\`, else the seed value; \`null\` if neither exists.

        Return the log of GETs as \`{ t, user, id, value, source }\`.
      `,
      fn: 'simulateStack',
      cases: [
        {
          args: [
            [
              { t: 0, method: 'GET', user: 'u1', id: 'p' },
              { t: 10, method: 'PUT', user: 'u1', id: 'p', value: 'v2' },
              { t: 11, method: 'GET', user: 'u1', id: 'p' },
              { t: 12, method: 'GET', user: 'u2', id: 'p' },
              { t: 13, method: 'GET', user: 'u2', id: 'p' },
              { t: 40, method: 'GET', user: 'u1', id: 'p' },
            ],
            { ttl: 100, lag: 5, seed: { p: 'v1' } },
          ],
          expect: [
            { t: 0, user: 'u1', id: 'p', value: 'v1', source: 'replica' },
            { t: 11, user: 'u1', id: 'p', value: 'v2', source: 'primary' },
            { t: 12, user: 'u2', id: 'p', value: 'v2', source: 'primary' },
            { t: 13, user: 'u2', id: 'p', value: 'v2', source: 'cache' },
            { t: 40, user: 'u1', id: 'p', value: 'v2', source: 'cache' },
          ],
        },
        {
          args: [
            [
              { t: 0, method: 'PUT', user: 'a', id: 'x', value: 1 },
              { t: 0, method: 'PUT', user: 'a', id: 'x', value: 2 },
              { t: 3, method: 'GET', user: 'b', id: 'x' },
              { t: 4, method: 'GET', user: 'b', id: 'y' },
              { t: 9, method: 'GET', user: 'b', id: 'x' },
              { t: 12, method: 'GET', user: 'c', id: 'x' },
              { t: 12, method: 'GET', user: 'c', id: 'y' },
            ],
            { ttl: 6, lag: 5, seed: { y: 'Y' } },
          ],
          expect: [
            { t: 3, user: 'b', id: 'x', value: 2, source: 'primary' },
            { t: 4, user: 'b', id: 'y', value: 'Y', source: 'replica' },
            { t: 9, user: 'b', id: 'x', value: 2, source: 'replica' },
            { t: 12, user: 'c', id: 'x', value: 2, source: 'cache' },
            { t: 12, user: 'c', id: 'y', value: 'Y', source: 'replica' },
          ],
        },
        {
          args: [
            [
              { t: 0, method: 'GET', user: 'u', id: 'q' },
              { t: 1, method: 'PUT', user: 'w', id: 'z', value: 'other' },
              { t: 2, method: 'GET', user: 'w', id: 'q' },
              { t: 3, method: 'GET', user: 'u', id: 'q' },
            ],
            { ttl: 10, lag: 4, seed: {} },
          ],
          expect: [
            { t: 0, user: 'u', id: 'q', value: null, source: 'replica' },
            { t: 2, user: 'w', id: 'q', value: null, source: 'primary' },
            { t: 3, user: 'u', id: 'q', value: null, source: 'cache' },
          ],
        },
        { args: [[], { ttl: 1, lag: 1, seed: {} }], expect: [] },
      ],
      starter: code`
        export function simulateStack(requests, { ttl, lag, seed }) {
          const log = [];
          // primary, write history, cache, and per-user last write time
          // your code here
          return log;
        }
      `,
      solution: code`
        export function simulateStack(requests, { ttl, lag, seed }) {
          const primary = { ...seed };
          const writes = []; // { t, id, value } in time order
          const lastIdWrite = new Map();
          const lastUserWrite = new Map();
          const cache = new Map();
          const log = [];

          const replicaValue = (id, t) => {
            let value = id in seed ? seed[id] : null;
            for (const w of writes) if (w.id === id && w.t + lag <= t) value = w.value;
            return value;
          };
          const primaryValue = (id) => (id in primary ? primary[id] : null);

          for (const r of requests) {
            if (r.method === 'PUT') {
              primary[r.id] = r.value;
              writes.push({ t: r.t, id: r.id, value: r.value });
              lastIdWrite.set(r.id, r.t);
              lastUserWrite.set(r.user, r.t);
              cache.delete(r.id);
              continue;
            }
            const entry = { t: r.t, user: r.user, id: r.id };
            const uw = lastUserWrite.get(r.user);
            if (uw !== undefined && r.t - uw < lag) {
              log.push({ ...entry, value: primaryValue(r.id), source: 'primary' });
              continue;
            }
            const hit = cache.get(r.id);
            if (hit && r.t < hit.expiresAt) {
              log.push({ ...entry, value: hit.value, source: 'cache' });
              continue;
            }
            const iw = lastIdWrite.get(r.id);
            const recent = iw !== undefined && r.t - iw < lag;
            const value = recent ? primaryValue(r.id) : replicaValue(r.id, r.t);
            cache.set(r.id, { value, expiresAt: r.t + ttl });
            log.push({ ...entry, value, source: recent ? 'primary' : 'replica' });
          }
          return log;
        }
      `,
      hints: [
        'Track four things: the primary object, a list of writes (for the replica), the last write time per id, and per user.',
        'Apply the GET rules strictly in order; only the miss path writes the cache.',
        'Case 1, t=12: user u2 never wrote, the cache was invalidated at t=10, and p was written 2 ms ago, so the miss reads the primary instead of the stale replica.',
      ],
      explanation:
        'Rule 3 prevents the classic stale-cache bug: right after an invalidation, a reader that misses would otherwise fetch the lagging replica and cache the OLD value for a full TTL. Combining cache-aside invalidation, read-your-writes routing, and lag-aware fills keeps the cache, replicas, and primary telling the same story while most reads still avoid the primary.',
    }),
  ]
);
