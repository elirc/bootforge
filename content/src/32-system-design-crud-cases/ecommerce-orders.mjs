import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, DB, USABLE, schema, S } from './_cc.mjs';

const M = 'ecommerce-orders';

const INV_SQL =
  'CREATE TABLE products(sku TEXT PRIMARY KEY, name TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK(price_cents >= 0), stock INTEGER NOT NULL CHECK(stock >= 0)); ' +
  'CREATE TABLE reservations(id INTEGER PRIMARY KEY AUTOINCREMENT, cart_id TEXT NOT NULL, sku TEXT NOT NULL REFERENCES products(sku), qty INTEGER NOT NULL CHECK(qty > 0), expires_at INTEGER NOT NULL, UNIQUE(cart_id, sku));';
const ORDER_SQL =
  INV_SQL +
  " CREATE TABLE orders(id TEXT PRIMARY KEY, cart_id TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','shipped','cancelled')), total_cents INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL); " +
  'CREATE TABLE order_lines(order_id TEXT NOT NULL REFERENCES orders(id), sku TEXT NOT NULL REFERENCES products(sku), qty INTEGER NOT NULL CHECK(qty > 0), price_cents INTEGER NOT NULL, PRIMARY KEY(order_id, sku)); ' +
  'CREATE TABLE order_events(id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES orders(id), from_status TEXT NOT NULL, to_status TEXT NOT NULL, at INTEGER NOT NULL);';

const INV_DOC = code`
  \`\`\`sql
  CREATE TABLE products(sku TEXT PRIMARY KEY, name TEXT NOT NULL,
    price_cents INTEGER NOT NULL CHECK(price_cents >= 0),
    stock INTEGER NOT NULL CHECK(stock >= 0));          -- units still available to sell
  CREATE TABLE reservations(id INTEGER PRIMARY KEY AUTOINCREMENT,
    cart_id TEXT NOT NULL, sku TEXT NOT NULL REFERENCES products(sku),
    qty INTEGER NOT NULL CHECK(qty > 0), expires_at INTEGER NOT NULL,
    UNIQUE(cart_id, sku));                               -- one row per cart line
  \`\`\`
`;
const ORDER_DOC = code`
  \`\`\`sql
  CREATE TABLE orders(id TEXT PRIMARY KEY, cart_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK(status IN ('pending','paid','shipped','cancelled')),
    total_cents INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
  CREATE TABLE order_lines(order_id TEXT NOT NULL REFERENCES orders(id),
    sku TEXT NOT NULL REFERENCES products(sku), qty INTEGER NOT NULL CHECK(qty > 0),
    price_cents INTEGER NOT NULL, PRIMARY KEY(order_id, sku));   -- price snapshot
  CREATE TABLE order_events(id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL REFERENCES orders(id),
    from_status TEXT NOT NULL, to_status TEXT NOT NULL, at INTEGER NOT NULL);
  \`\`\`
`;

const SEED = "db.exec(\"INSERT INTO products VALUES ('tee', 'T-shirt', 2000, 5), ('mug', 'Mug', 1200, 2), ('cap', 'Cap', 1500, 0)\");";
const INV = `${DB} ${schema(INV_SQL)} ${SEED}`;
const ORD = `${DB} ${schema(ORDER_SQL)} ${SEED}`;
const STOCK = "const stock = (sku) => db.prepare('SELECT stock FROM products WHERE sku = ?').get(sku).stock;";

const TRANSITIONS_DOC = code`
  | from | event | to |
  |---|---|---|
  | pending | pay | paid |
  | pending | cancel | cancelled |
  | pending | expire | cancelled |
  | paid | ship | shipped |
  | paid | cancel | cancelled |
  | shipped, cancelled | (anything) | rejected |
`;

// ---------- Lesson 1 ----------

const inventory = lesson(
  'inventory-reservations',
  'Stock, reservations and overselling',
  `
## What you already know

- **Full-Stack CRUD Patterns**: "Guarded decrement" and "Challenge: placeOrder" in *Transactions & Optimistic Concurrency*. The guarded decrement becomes the heart of overselling prevention here.
- **Advanced SQL & Data Modeling**: *Transactions & Rollback* ("An atomic transfer", "All-or-nothing batch insert") and *UPSERT: ON CONFLICT Done Right*.
- **System Design Case Studies**: the payments ledger stored money as **integer cents** and wrapped every write path in one transaction. The same discipline applies to stock.
- **System Design Fundamentals**: back-of-envelope estimation (QPS from a traffic burst).

## The system

A small shop grows into a store that runs flash sales. The product catalog is a classic CRUD app, but checkout has one rule that cannot bend.

**Functional:** browse products, add to cart, reserve stock while the customer pays, place orders, cancel, ship.
**Non-functional:** **never sell more units than exist**, even when hundreds of customers press "Buy" in the same second. Cart reads can be slightly stale; stock writes cannot.

### Estimate

A flash sale with 60,000 orders in 10 minutes is 100 orders per second; at 3 lines per order that is about 300 stock decrements per second, all hitting a handful of hot SKUs. One SQLite or Postgres primary handles that easily, **if** each decrement is a single short statement instead of a read-think-write round trip.

### Reservations

Stock is reserved when an item goes into the cart (or at checkout start) and released if the cart expires. In this module \`products.stock\` means **units still available to sell**: reserving decrements it, releasing gives units back.

> These exercises run **real SQLite** (\`node:sqlite\`, in memory). The schema:

${INV_DOC}

### Worked example: the atomic conditional decrement

\`\`\`js
function takeStock(db, sku, qty) {
  const r = db
    .prepare('UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?')
    .run(qty, sku, qty);
  return r.changes === 1;
}
\`\`\`

Line by line: the \`WHERE stock >= ?\` makes the check and the write **one statement**. The database evaluates the condition and applies the update atomically, so two concurrent buyers of the last unit cannot both succeed: the second one's \`WHERE\` no longer matches and \`changes\` is 0. The \`CHECK(stock >= 0)\` on the table is a second line of defense: even a buggy code path that forgets the \`WHERE\` cannot push stock negative.

### Common mistakes

- **Check-then-act:** \`SELECT stock\`, compare in JavaScript, then \`UPDATE\`. Two requests read the same value and both pass.
- Writing an absolute value (\`SET stock = ?\` with a number computed in JS): the second writer silently overwrites the first (a lost update).
- Reserving several SKUs one by one without a transaction, so a failure on the third leaves the first two reserved forever.
- Trusting prices or totals sent by the client instead of reading them from \`products\`.
`,
  [
    quiz({
      slug: 'quiz-oversell-requirement',
      prompt: 'For flash-sale checkout, which requirement is the non-negotiable one that shapes the data layer?',
      options: [
        'Never sell more units than exist, even under many concurrent checkouts',
        'Product pages must render in under 50 ms',
        'The cart icon must update instantly, without a full page reload, on every add',
        'Order ids must be human-readable',
      ],
      answer: 0,
      hints: ['Which failure costs real money and customer trust?'],
      skills: ['system-design'],
      explanation:
        'Overselling means refunds, angry customers and sometimes legal trouble. Latency and UX matter, but they can be traded off; stock correctness cannot. That is why stock writes go through atomic conditional updates while catalog reads can come from a cache.',
    }),
    quiz({
      slug: 'quiz-flash-sale-qps',
      prompt: 'A flash sale expects 60,000 orders in its first 10 minutes, each with about 3 order lines. Roughly how many stock decrements per second is that at the average peak rate?',
      options: ['About 300 per second', 'About 30 per second', 'About 3,000 per second', 'About 100,000 per second'],
      answer: 0,
      hints: ['60,000 / 600 seconds, then multiply by the lines per order.'],
      skills: ['capacity-estimation'],
      explanation:
        '60,000 / 600 s = 100 orders per second, times 3 lines = 300 decrements per second. That is well within one database primary, provided each decrement is one short statement. Real peaks are burstier, so you would also plan for several times the average.',
    }),
    quiz({
      slug: 'quiz-check-then-act',
      prompt: code`
        Stock for "mug" is 1. Two requests run this code at the same time:

        \`\`\`js
        const { stock } = db.prepare('SELECT stock FROM products WHERE sku = ?').get('mug');
        if (stock >= 1) db.prepare('UPDATE products SET stock = stock - 1 WHERE sku = ?').run('mug');
        \`\`\`

        Without a transaction, what can happen?
      `,
      options: [
        'Both read 1, both pass the check, and stock ends at -1 (two mugs sold, one exists)',
        'The database automatically rejects the second request',
        'Exactly one request succeeds, because JavaScript runs on a single thread and never interleaves',
        'Both requests fail',
      ],
      answer: 0,
      hints: ['The two requests may come from two server processes.'],
      skills: ['consistency'],
      explanation:
        'The read and the write are separate statements, so another request can slip in between them. With several server processes, single-threaded JavaScript does not help. Moving the condition into the UPDATE (WHERE stock >= 1), or adding a CHECK constraint, closes the gap.',
    }),
    outputEx({
      slug: 'output-conditional-update',
      prompt: 'This snippet runs real SQLite in memory. Predict exactly what it prints.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE products(sku TEXT PRIMARY KEY, stock INTEGER NOT NULL CHECK(stock >= 0))');
        db.exec("INSERT INTO products VALUES ('mug', 2)");
        const take = db.prepare('UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?');
        for (const qty of [1, 2, 1]) console.log(qty, take.run(qty, 'mug', qty).changes);
        console.log('left', db.prepare('SELECT stock FROM products').get().stock);
      `,
      difficulty: 2,
      hints: ['After the first take, 1 mug is left.', 'changes is 0 when the WHERE does not match.'],
      skills: ['consistency'],
      explanation:
        'The first request takes 1 (1 left). The second asks for 2, the WHERE fails, so changes is 0 and nothing is written. The third takes the last unit. The caller learns success or failure from changes without ever reading stock first.',
    }),
    fnEx({
      slug: 'race-outcome',
      title: 'Simulate the overselling race',
      prompt: code`
        A deterministic simulation (no real concurrency). Export \`raceOutcome(stock, qtys)\` where buyer \`i\` wants \`qtys[i]\` units. Return:

        - \`naive\`: every buyer first **reads** the starting stock, then each buyer whose qty is at most the value it read runs \`stock = stock - qty\`. Report \`{ accepted, finalStock }\` (accepted = buyer indices, finalStock may go negative).
        - \`atomic\`: buyers run one at a time with the conditional update \`WHERE stock >= qty\`. Report \`{ accepted, finalStock }\`.
      `,
      fn: 'raceOutcome',
      cases: [
        { args: [2, [1, 1, 1]], expect: { naive: { accepted: [0, 1, 2], finalStock: -1 }, atomic: { accepted: [0, 1], finalStock: 0 } } },
        { args: [5, [3, 3]], expect: { naive: { accepted: [0, 1], finalStock: -1 }, atomic: { accepted: [0], finalStock: 2 } } },
        { args: [5, [2, 4, 1]], expect: { naive: { accepted: [0, 1, 2], finalStock: -2 }, atomic: { accepted: [0, 2], finalStock: 2 } } },
        { args: [0, [1]], expect: { naive: { accepted: [], finalStock: 0 }, atomic: { accepted: [], finalStock: 0 } } },
        { args: [10, []], expect: { naive: { accepted: [], finalStock: 10 }, atomic: { accepted: [], finalStock: 10 } } },
      ],
      starter: S('raceOutcome(stock, qtys)'),
      solution: code`
        export function raceOutcome(stock, qtys) {
          const naiveAccepted = [];
          let naiveStock = stock;
          qtys.forEach((q, i) => {
            if (q <= stock) {
              naiveAccepted.push(i);
              naiveStock -= q;
            }
          });
          const atomicAccepted = [];
          let s = stock;
          qtys.forEach((q, i) => {
            if (s >= q) {
              atomicAccepted.push(i);
              s -= q;
            }
          });
          return { naive: { accepted: naiveAccepted, finalStock: naiveStock }, atomic: { accepted: atomicAccepted, finalStock: s } };
        }
      `,
      hints: ['In the naive run every buyer compares against the starting stock.', 'In the atomic run the check uses the current stock.'],
      skills: ['consistency'],
      explanation:
        'The naive interleaving is the worst case of check-then-act: every check sees the same stale value. The atomic version evaluates each check against the current value, which is exactly what a single UPDATE ... WHERE stock >= ? gives you inside the database.',
    }),
    codeEx({
      slug: 'inventory-schema',
      title: 'Create the inventory schema',
      prompt:
        'Export `createInventorySchema(db)` that creates the `products` and `reservations` tables on a `node:sqlite` database (foreign keys are already on):\n\n' +
        INV_DOC +
        '\n\nThe tests check behavior: negative stock, non-positive reservation quantities, unknown SKUs and a second row for the same cart and SKU must all be rejected.',
      starter: S('createInventorySchema(db)'),
      solution: code`
        export function createInventorySchema(db) {
          db.exec(
            'CREATE TABLE products(sku TEXT PRIMARY KEY, name TEXT NOT NULL, ' +
              'price_cents INTEGER NOT NULL CHECK(price_cents >= 0), stock INTEGER NOT NULL CHECK(stock >= 0)); ' +
              'CREATE TABLE reservations(id INTEGER PRIMARY KEY AUTOINCREMENT, cart_id TEXT NOT NULL, ' +
              'sku TEXT NOT NULL REFERENCES products(sku), qty INTEGER NOT NULL CHECK(qty > 0), ' +
              'expires_at INTEGER NOT NULL, UNIQUE(cart_id, sku));',
          );
        }
      `,
      tests: [
        t('accepts valid rows', `${DB} assert.equal(typeof mod.createInventorySchema, 'function', 'export createInventorySchema'); mod.createInventorySchema(db); ${SEED} db.exec("INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'tee', 2, 100), ('c2', 'tee', 1, 100)"); assert.equal(count('reservations'), 2);`),
        t('rejects invalid rows', `${DB} mod.createInventorySchema(db); ${SEED} assert.throws(() => db.exec("UPDATE products SET stock = -1 WHERE sku = 'mug'"), /CHECK/); assert.throws(() => db.exec("INSERT INTO products VALUES ('x', 'X', -5, 1)"), /CHECK/); const ins = db.prepare('INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES (?, ?, ?, ?)'); assert.throws(() => ins.run('c1', 'tee', 0, 1), /CHECK/); assert.throws(() => ins.run('c1', 'ghost', 1, 1), /FOREIGN KEY/); ins.run('c1', 'tee', 1, 1); assert.throws(() => ins.run('c1', 'tee', 1, 1), /UNIQUE/); assert.throws(() => db.exec("INSERT INTO reservations(cart_id, sku, qty) VALUES ('c9', 'mug', 1)"), /NOT NULL/);`),
        t("free products, one cart with several SKUs, and the product key", `${DB} mod.createInventorySchema(db); db.exec("INSERT INTO products VALUES ('free', 'Sticker', 0, 0), ('mug', 'Mug', 100, 3)"); assert.throws(() => db.exec("INSERT INTO products VALUES ('free', 'Dup', 1, 1)"), /UNIQUE|PRIMARY KEY/); assert.throws(() => db.exec("INSERT INTO products(sku, price_cents, stock) VALUES ('n', 1, 1)"), /NOT NULL/); const ins = db.prepare('INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES (?, ?, ?, ?)'); ins.run('c1', 'free', 1, 5); ins.run('c1', 'mug', 2, 5); assert.equal(count('reservations', "cart_id = 'c1'"), 2, 'one cart may hold several SKUs'); assert.throws(() => ins.run('c2', 'mug', -1, 5), /CHECK/); assert.throws(() => db.exec("INSERT INTO reservations(sku, qty, expires_at) VALUES ('mug', 1, 5)"), /NOT NULL/);`),
      ],
      hints: ['Two CREATE TABLE statements in one db.exec.', 'UNIQUE(cart_id, sku) is a table constraint after the columns.'],
      skills: ['schema-design'],
      explanation:
        'The constraints encode the business rules where no code path can skip them: stock never negative, reservations always positive, always for a real product, one row per cart line (so adding the same item again updates the row instead of duplicating it).',
    }),
    codeEx({
      slug: 'take-stock',
      title: 'Atomic conditional decrement',
      prompt:
        'The tests create the inventory schema and seed `tee` (stock 5), `mug` (stock 2) and `cap` (stock 0).\n\n' +
        "Export `takeStock(db, sku, qty)`: throw `Error('invalid quantity')` unless `qty` is a positive integer. Otherwise decrement stock with **one** conditional `UPDATE` and return `true` if it applied, `false` if there was not enough stock (or no such SKU). Do not read stock first.",
      starter: S('takeStock(db, sku, qty)'),
      solution: code`
        export function takeStock(db, sku, qty) {
          if (!Number.isInteger(qty) || qty <= 0) throw new Error('invalid quantity');
          const r = db.prepare('UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?').run(qty, sku, qty);
          return r.changes === 1;
        }
      `,
      tests: [
        t('decrements when enough stock', `${INV} ${STOCK} assert.equal(typeof mod.takeStock, 'function', 'export takeStock'); assert.equal(mod.takeStock(db, 'tee', 2), true); assert.equal(stock('tee'), 3); assert.equal(mod.takeStock(db, 'tee', 3), true); assert.equal(stock('tee'), 0); assert.equal(mod.takeStock(db, 'tee', 1), false); assert.equal(stock('tee'), 0);`),
        t('refuses without writing', `${INV} ${STOCK} assert.equal(mod.takeStock(db, 'mug', 3), false); assert.equal(stock('mug'), 2); assert.equal(mod.takeStock(db, 'cap', 1), false); assert.equal(mod.takeStock(db, 'ghost', 1), false); for (const q of [0, -1, 1.5, '2']) assert.throws(() => mod.takeStock(db, 'mug', q), /invalid quantity/); assert.equal(stock('mug'), 2);`),
        t("the last units, other SKUs untouched, and no read before the write", `${INV} ${STOCK} assert.equal(mod.takeStock(db, 'mug', 2), true); assert.deepStrictEqual([stock('mug'), stock('tee'), stock('cap')], [0, 5, 0]); assert.equal(mod.takeStock(db, 'tee', 6), false); assert.equal(stock('tee'), 5); const sqls = []; const spy = { prepare: (s) => { sqls.push(s); return db.prepare(s); }, exec: (s) => { sqls.push(s); return db.exec(s); } }; assert.equal(mod.takeStock(spy, 'tee', 5), true); assert.equal(stock('tee'), 0); assert.ok(sqls.every((s) => !/^\\s*select/i.test(s)), 'do not read stock first: ' + sqls.join(' | '));`),
      ],
      hints: ['UPDATE ... SET stock = stock - ? WHERE sku = ? AND stock >= ?', 'run() returns { changes }.'],
      skills: ['consistency', 'crud-validation'],
      explanation:
        'This is the "Guarded decrement" from Full-Stack CRUD Patterns promoted to the critical path of checkout. Validating qty matters: a negative quantity would turn the decrement into an increment and mint stock out of thin air.',
    }),
    codeEx({
      slug: 'reserve-item',
      title: 'Reserve stock for a cart',
      prompt:
        'The tests create the inventory schema and seed data described above.\n\n' +
        'Export `reserve(db, { cartId, sku, qty, now, ttlMs })`, all in one transaction:\n' +
        "- throw `Error('invalid quantity')` unless `qty` is a positive integer;\n" +
        "- decrement stock with a conditional UPDATE. If it did not apply, throw `Error('unknown sku')` when the product does not exist, else `Error('out of stock')`;\n" +
        '- upsert the reservation: a new row with `expires_at = now + ttlMs`, or if the cart already holds that SKU, add `qty` to the row and refresh `expires_at`;\n' +
        '- roll back on any error and rethrow. Return `{ expiresAt }`.',
      starter: S('reserve(db, { cartId, sku, qty, now, ttlMs })'),
      solution: code`
        export function reserve(db, { cartId, sku, qty, now, ttlMs }) {
          if (!Number.isInteger(qty) || qty <= 0) throw new Error('invalid quantity');
          const expiresAt = now + ttlMs;
          db.exec('BEGIN');
          try {
            const r = db.prepare('UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?').run(qty, sku, qty);
            if (r.changes === 0) {
              const exists = db.prepare('SELECT 1 FROM products WHERE sku = ?').get(sku);
              throw new Error(exists ? 'out of stock' : 'unknown sku');
            }
            db.prepare(
              'INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES (?, ?, ?, ?) ' +
                'ON CONFLICT(cart_id, sku) DO UPDATE SET qty = qty + excluded.qty, expires_at = excluded.expires_at',
            ).run(cartId, sku, qty, expiresAt);
            db.exec('COMMIT');
            return { expiresAt };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('reserves and merges lines', `${INV} ${STOCK} assert.equal(typeof mod.reserve, 'function', 'export reserve'); assert.deepStrictEqual(mod.reserve(db, { cartId: 'c1', sku: 'tee', qty: 2, now: 1000, ttlMs: 500 }), { expiresAt: 1500 }); assert.equal(stock('tee'), 3); assert.deepStrictEqual(mod.reserve(db, { cartId: 'c1', sku: 'tee', qty: 1, now: 1200, ttlMs: 500 }), { expiresAt: 1700 }); assert.deepStrictEqual(plain(db.prepare('SELECT cart_id, sku, qty, expires_at FROM reservations').all()), [{ cart_id: 'c1', sku: 'tee', qty: 3, expires_at: 1700 }]); assert.equal(stock('tee'), 2); mod.reserve(db, { cartId: 'c2', sku: 'tee', qty: 2, now: 1, ttlMs: 1 }); assert.equal(stock('tee'), 0); assert.equal(count('reservations'), 2);`),
        t('refuses without partial writes', `${INV} ${STOCK} assert.throws(() => mod.reserve(db, { cartId: 'c1', sku: 'mug', qty: 3, now: 0, ttlMs: 10 }), /out of stock/); assert.throws(() => mod.reserve(db, { cartId: 'c1', sku: 'cap', qty: 1, now: 0, ttlMs: 10 }), /out of stock/); assert.throws(() => mod.reserve(db, { cartId: 'c1', sku: 'ghost', qty: 1, now: 0, ttlMs: 10 }), /unknown sku/); assert.throws(() => mod.reserve(db, { cartId: 'c1', sku: 'mug', qty: 0, now: 0, ttlMs: 10 }), /invalid quantity/); ${USABLE} assert.equal(stock('mug'), 2); assert.equal(count('reservations'), 0); mod.reserve(db, { cartId: 'c1', sku: 'mug', qty: 2, now: 0, ttlMs: 10 }); assert.equal(stock('mug'), 0);`),
        t("carts are separate rows and a refused reserve leaves the old hold alone", `${INV} ${STOCK} mod.reserve(db, { cartId: 'c1', sku: 'mug', qty: 1, now: 10, ttlMs: 5 }); mod.reserve(db, { cartId: 'c2', sku: 'mug', qty: 1, now: 20, ttlMs: 5 }); assert.deepStrictEqual(plain(db.prepare('SELECT cart_id, qty, expires_at FROM reservations ORDER BY cart_id').all()), [{ cart_id: 'c1', qty: 1, expires_at: 15 }, { cart_id: 'c2', qty: 1, expires_at: 25 }]); assert.throws(() => mod.reserve(db, { cartId: 'c1', sku: 'mug', qty: 1, now: 30, ttlMs: 5 }), /out of stock/); assert.equal(db.prepare("SELECT expires_at FROM reservations WHERE cart_id = 'c1'").get().expires_at, 15, 'a refused reserve does not refresh the old hold'); assert.equal(stock('mug'), 0); for (const q of [1.5, '1']) assert.throws(() => mod.reserve(db, { cartId: 'c3', sku: 'tee', qty: q, now: 0, ttlMs: 1 }), /invalid quantity/); assert.equal(stock('tee'), 5);`),
      ],
      hints: ['Decrement first; only then write the reservation.', 'INSERT ... ON CONFLICT(cart_id, sku) DO UPDATE SET qty = qty + excluded.qty, ...', 'Rollback in catch, then rethrow.'],
      skills: ['sql-transactions', 'consistency'],
      explanation:
        'The decrement and the reservation row must commit together: a reservation without a decrement oversells, and a decrement without a reservation leaks stock that no sweeper can ever give back. The upsert reuses the ON CONFLICT pattern from Advanced SQL so adding the same item twice is one row.',
    }),
    codeEx({
      slug: 'release-item',
      title: 'Release a reservation',
      prompt:
        'The tests create the inventory schema and seed data described above.\n\n' +
        'Export `release(db, cartId, sku)`: in one transaction, delete the cart\'s reservation for that SKU and add its quantity back to `products.stock`. Return the number of units released (0 if there was no reservation, with nothing changed).',
      starter: S('release(db, cartId, sku)'),
      solution: code`
        export function release(db, cartId, sku) {
          db.exec('BEGIN');
          try {
            const row = db.prepare('SELECT qty FROM reservations WHERE cart_id = ? AND sku = ?').get(cartId, sku);
            if (!row) {
              db.exec('COMMIT');
              return 0;
            }
            db.prepare('DELETE FROM reservations WHERE cart_id = ? AND sku = ?').run(cartId, sku);
            db.prepare('UPDATE products SET stock = stock + ? WHERE sku = ?').run(row.qty, sku);
            db.exec('COMMIT');
            return row.qty;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('gives units back once', `${INV} ${STOCK} assert.equal(typeof mod.release, 'function', 'export release'); db.exec("UPDATE products SET stock = 2 WHERE sku = 'tee'; INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'tee', 3, 9), ('c2', 'tee', 1, 9)"); assert.equal(mod.release(db, 'c1', 'tee'), 3); assert.equal(stock('tee'), 5); assert.equal(mod.release(db, 'c1', 'tee'), 0, 'second release is a no-op'); assert.equal(stock('tee'), 5); assert.equal(count('reservations'), 1); assert.equal(mod.release(db, 'nobody', 'mug'), 0); assert.equal(stock('mug'), 2); ${USABLE}`),
        t("only the named SKU of the named cart is released", `${INV} ${STOCK} db.exec("UPDATE products SET stock = 3 WHERE sku = 'tee'; UPDATE products SET stock = 0 WHERE sku = 'mug'; INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'tee', 2, 9), ('c1', 'mug', 1, 9), ('c2', 'mug', 1, 9)"); assert.equal(mod.release(db, 'c1', 'mug'), 1); assert.deepStrictEqual([stock('tee'), stock('mug')], [3, 1]); assert.deepStrictEqual(plain(db.prepare('SELECT cart_id, sku FROM reservations ORDER BY cart_id, sku').all()), [{ cart_id: 'c1', sku: 'tee' }, { cart_id: 'c2', sku: 'mug' }]); assert.equal(mod.release(db, 'c2', 'mug'), 1); assert.equal(stock('mug'), 2); db.exec('BEGIN'); db.exec('ROLLBACK');`),
        t("a failed restock keeps the reservation", `${INV} ${STOCK} db.exec("INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'tee', 2, 9)"); db.exec("CREATE TRIGGER no_restock BEFORE UPDATE ON products BEGIN SELECT RAISE(ABORT, 'restock blocked'); END"); assert.throws(() => mod.release(db, 'c1', 'tee'), /restock blocked/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(count('reservations'), 1, 'the delete must be rolled back with the failed restock'); db.exec('DROP TRIGGER no_restock'); assert.equal(mod.release(db, 'c1', 'tee'), 2); assert.equal(stock('tee'), 7);`),
      ],
      hints: ['Read the reservation qty inside the transaction.', 'Delete the row, then add qty back to stock.'],
      skills: ['sql-transactions'],
      explanation:
        'Releasing is the inverse of reserving, and it must be safe to call twice (a user removing an item while the expiry sweeper runs). Because the row is deleted in the same transaction that restores stock, the second call finds nothing and gives nothing back.',
    }),
    fnEx({
      slug: 'merge-cart-lines',
      title: 'Normalize cart lines',
      prompt: code`
        Before reserving a whole cart, normalize its lines. Export \`mergeCartLines(items)\` where \`items\` is \`[{ sku, qty }]\`:
        - return \`null\` if any \`qty\` is not a positive integer;
        - otherwise combine duplicate SKUs by summing qty and return the lines **sorted by sku**.

        Sorting gives every request the same lock order, which avoids deadlocks when two carts reserve the same SKUs on a database with row locks.
      `,
      fn: 'mergeCartLines',
      cases: [
        { args: [[{ sku: 'tee', qty: 1 }, { sku: 'mug', qty: 2 }, { sku: 'tee', qty: 2 }]], expect: [{ sku: 'mug', qty: 2 }, { sku: 'tee', qty: 3 }] },
        { args: [[{ sku: 'b', qty: 1 }, { sku: 'a', qty: 1 }]], expect: [{ sku: 'a', qty: 1 }, { sku: 'b', qty: 1 }] },
        { args: [[{ sku: 'a', qty: 0 }]], expect: null },
        { args: [[{ sku: 'a', qty: 2 }, { sku: 'b', qty: -1 }]], expect: null },
        { args: [[{ sku: 'a', qty: 1.5 }]], expect: null },
        { args: [[]], expect: [] },
      ],
      starter: S('mergeCartLines(items)'),
      solution: code`
        export function mergeCartLines(items) {
          const totals = new Map();
          for (const { sku, qty } of items) {
            if (!Number.isInteger(qty) || qty <= 0) return null;
            totals.set(sku, (totals.get(sku) ?? 0) + qty);
          }
          return [...totals]
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
            .map(([sku, qty]) => ({ sku, qty }));
        }
      `,
      hints: ['A Map from sku to total qty.', 'Validate while you accumulate; sort the entries at the end.'],
      skills: ['crud-validation', 'data-transformation'],
      explanation:
        'Merging duplicates means one conditional UPDATE per SKU, so a cart with the same item twice cannot pass two separate checks that together exceed stock. A consistent sort order is the classic deadlock-avoidance rule: if every transaction locks rows in the same order, no two can wait on each other in a cycle.',
    }),
    codeEx({
      slug: 'reserve-cart',
      title: 'All-or-nothing cart reservation',
      prompt:
        'The tests create the inventory schema and seed data described above.\n\n' +
        'Export `reserveCart(db, { cartId, items, now, ttlMs })`:\n' +
        "- normalize `items` as in the previous exercise (combine duplicate SKUs, sort by sku); throw `Error('invalid quantity')` if any qty is not a positive integer;\n" +
        "- in **one** transaction, for each line run the conditional decrement; if any line fails throw `Error('out of stock: ' + sku)` and roll back **every** line;\n" +
        '- upsert each reservation as in `reserve` (add qty, refresh `expires_at = now + ttlMs`).\n' +
        'Return `{ units }`, the total units reserved.',
      starter: S('reserveCart(db, { cartId, items, now, ttlMs })'),
      solution: code`
        export function reserveCart(db, { cartId, items, now, ttlMs }) {
          const totals = new Map();
          for (const { sku, qty } of items) {
            if (!Number.isInteger(qty) || qty <= 0) throw new Error('invalid quantity');
            totals.set(sku, (totals.get(sku) ?? 0) + qty);
          }
          const lines = [...totals].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
          const take = db.prepare('UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?');
          const upsert = db.prepare(
            'INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES (?, ?, ?, ?) ' +
              'ON CONFLICT(cart_id, sku) DO UPDATE SET qty = qty + excluded.qty, expires_at = excluded.expires_at',
          );
          db.exec('BEGIN');
          try {
            let units = 0;
            for (const [sku, qty] of lines) {
              if (take.run(qty, sku, qty).changes === 0) throw new Error('out of stock: ' + sku);
              upsert.run(cartId, sku, qty, now + ttlMs);
              units += qty;
            }
            db.exec('COMMIT');
            return { units };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('reserves every line', `${INV} ${STOCK} assert.equal(typeof mod.reserveCart, 'function', 'export reserveCart'); assert.deepStrictEqual(mod.reserveCart(db, { cartId: 'c1', items: [{ sku: 'tee', qty: 1 }, { sku: 'mug', qty: 1 }, { sku: 'tee', qty: 2 }], now: 100, ttlMs: 50 }), { units: 4 }); assert.equal(stock('tee'), 2); assert.equal(stock('mug'), 1); assert.deepStrictEqual(plain(db.prepare('SELECT sku, qty, expires_at FROM reservations ORDER BY sku').all()), [{ sku: 'mug', qty: 1, expires_at: 150 }, { sku: 'tee', qty: 3, expires_at: 150 }]);`),
        t('one short line rolls back the whole cart', `${INV} ${STOCK} assert.throws(() => mod.reserveCart(db, { cartId: 'c1', items: [{ sku: 'tee', qty: 2 }, { sku: 'mug', qty: 2 }, { sku: 'mug', qty: 1 }], now: 0, ttlMs: 9 }), /out of stock: mug/); ${USABLE} assert.equal(stock('tee'), 5); assert.equal(stock('mug'), 2); assert.equal(count('reservations'), 0); assert.throws(() => mod.reserveCart(db, { cartId: 'c1', items: [{ sku: 'tee', qty: 1 }, { sku: 'cap', qty: 1 }], now: 0, ttlMs: 9 }), /out of stock: cap/); assert.throws(() => mod.reserveCart(db, { cartId: 'c1', items: [{ sku: 'tee', qty: -1 }], now: 0, ttlMs: 9 }), /invalid quantity/); ${USABLE} assert.equal(stock('tee'), 5);`),
        t("lines merge with an existing hold, and SKUs are tried in sorted order", `${INV} ${STOCK} db.exec("UPDATE products SET stock = 10 WHERE sku = 'cap'; INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'mug', 1, 5)"); assert.deepStrictEqual(mod.reserveCart(db, { cartId: 'c1', items: [{ sku: 'mug', qty: 1 }, { sku: 'cap', qty: 4 }], now: 10, ttlMs: 10 }), { units: 5 }); assert.deepStrictEqual(plain(db.prepare('SELECT sku, qty, expires_at FROM reservations ORDER BY sku').all()), [{ sku: 'cap', qty: 4, expires_at: 20 }, { sku: 'mug', qty: 2, expires_at: 20 }]); assert.deepStrictEqual([stock('cap'), stock('mug')], [6, 1]); db.exec("UPDATE products SET stock = 0 WHERE sku = 'cap'"); assert.throws(() => mod.reserveCart(db, { cartId: 'c2', items: [{ sku: 'tee', qty: 9 }, { sku: 'cap', qty: 1 }], now: 0, ttlMs: 1 }), /out of stock: cap/, 'cap sorts before tee, so it is tried first');`),
      ],
      hints: ['Normalize the lines first, outside the transaction.', 'Loop the conditional decrement inside BEGIN; throw on the first failure.', 'The catch block rolls back the lines that already succeeded.'],
      skills: ['sql-transactions', 'consistency'],
      explanation:
        'A cart is reserved as a unit: either every line has stock or none is held. Merging duplicates first matters (two lines of 2 and 1 mugs must be checked as 3), and the transaction makes the earlier successful decrements disappear when a later line fails.',
    }),
    codeEx({
      slug: 'availability-report',
      title: 'Stock, held and expired units',
      prompt:
        'The tests create the inventory schema and seed data described above.\n\n' +
        'Export `availability(db, now)` returning one row per product, ordered by sku: `{ sku, stock, reserved, expired }` where `reserved` sums quantities of reservations with `expires_at > now` and `expired` sums those with `expires_at <= now` (still holding stock until a sweeper releases them). Use 0 when there are none. Return plain objects.',
      starter: S('availability(db, now)'),
      solution: code`
        export function availability(db, now) {
          return db
            .prepare(
              'SELECT p.sku AS sku, p.stock AS stock, ' +
                'COALESCE(SUM(CASE WHEN r.expires_at > ? THEN r.qty END), 0) AS reserved, ' +
                'COALESCE(SUM(CASE WHEN r.expires_at <= ? THEN r.qty END), 0) AS expired ' +
                'FROM products p LEFT JOIN reservations r ON r.sku = p.sku GROUP BY p.sku ORDER BY p.sku',
            )
            .all(now, now)
            .map((r) => ({ sku: r.sku, stock: r.stock, reserved: r.reserved, expired: r.expired }));
        }
      `,
      tests: [
        t('splits active and expired holds', `${INV} assert.equal(typeof mod.availability, 'function', 'export availability'); db.exec("INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'tee', 2, 100), ('c2', 'tee', 1, 50), ('c3', 'tee', 4, 200), ('c1', 'mug', 1, 50)"); assert.deepStrictEqual(plain(mod.availability(db, 50)), [{ sku: 'cap', stock: 0, reserved: 0, expired: 0 }, { sku: 'mug', stock: 2, reserved: 0, expired: 1 }, { sku: 'tee', stock: 5, reserved: 6, expired: 1 }]); assert.deepStrictEqual(plain(mod.availability(db, 0)).find((r) => r.sku === 'tee'), { sku: 'tee', stock: 5, reserved: 7, expired: 0 });`),
        t("a hold expiring exactly at now counts as expired", `${INV} db.exec("INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'cap', 3, 70), ('c2', 'cap', 2, 71)"); assert.deepStrictEqual(plain(mod.availability(db, 70)), [{ sku: 'cap', stock: 0, reserved: 2, expired: 3 }, { sku: 'mug', stock: 2, reserved: 0, expired: 0 }, { sku: 'tee', stock: 5, reserved: 0, expired: 0 }]);`),
        t("new products and stock changes appear in sku order", `${INV} db.exec("INSERT INTO products VALUES ('bag', 'Bag', 900, 4); UPDATE products SET stock = 1 WHERE sku = 'tee'; INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'bag', 1, 10), ('c2', 'bag', 2, 10)"); assert.deepStrictEqual(plain(mod.availability(db, 0)), [{ sku: 'bag', stock: 4, reserved: 3, expired: 0 }, { sku: 'cap', stock: 0, reserved: 0, expired: 0 }, { sku: 'mug', stock: 2, reserved: 0, expired: 0 }, { sku: 'tee', stock: 1, reserved: 0, expired: 0 }]);`),
      ],
      hints: ['LEFT JOIN keeps products with no reservations.', 'SUM(CASE WHEN ... THEN qty END) is conditional aggregation; wrap it in COALESCE.'],
      skills: ['sql-aggregation', 'sql-joins'],
      explanation:
        'This is the operations view of the store: how much can still be sold, how much is held by live carts, and how much is stuck in expired carts waiting for the sweeper. A growing expired column is an early alert that the sweeper job is not running.',
    }),
    fnEx({
      slug: 'order-total',
      title: 'Price an order from the catalog',
      prompt: code`
        Export \`orderTotal(lines, catalog, taxBps)\`: \`lines\` is \`[{ sku, qty }]\`, \`catalog\` maps sku to price in integer cents, \`taxBps\` is the tax rate in basis points (825 = 8.25%).
        Return \`{ subtotal, tax, total }\` in cents with \`tax = Math.round(subtotal * taxBps / 10000)\`, or \`null\` if any sku is not in the catalog. Never use prices sent by the client.
      `,
      fn: 'orderTotal',
      cases: [
        { args: [[{ sku: 'tee', qty: 2 }, { sku: 'mug', qty: 1 }], { tee: 2000, mug: 1200 }, 825], expect: { subtotal: 5200, tax: 429, total: 5629 } },
        { args: [[{ sku: 'a', qty: 1 }], { a: 1999 }, 875], expect: { subtotal: 1999, tax: 175, total: 2174 } },
        { args: [[{ sku: 'a', qty: 3 }], { a: 333 }, 0], expect: { subtotal: 999, tax: 0, total: 999 } },
        { args: [[{ sku: 'a', qty: 1 }, { sku: 'zzz', qty: 1 }], { a: 100 }, 500], expect: null },
        { args: [[], { a: 100 }, 500], expect: { subtotal: 0, tax: 0, total: 0 } },
      ],
      starter: S('orderTotal(lines, catalog, taxBps)'),
      solution: code`
        export function orderTotal(lines, catalog, taxBps) {
          let subtotal = 0;
          for (const { sku, qty } of lines) {
            if (!Object.hasOwn(catalog, sku)) return null;
            subtotal += catalog[sku] * qty;
          }
          const tax = Math.round((subtotal * taxBps) / 10000);
          return { subtotal, tax, total: subtotal + tax };
        }
      `,
      hints: ['Object.hasOwn(catalog, sku) detects unknown SKUs.', 'Round the tax once, on the subtotal.'],
      skills: ['crud-validation'],
      explanation:
        'Prices come from the server-side catalog, never the request body, and everything stays in integer cents (the rule from the payments ledger case study). Rounding once on the subtotal avoids the drift you get from rounding tax per line.',
    }),
  ],
);

// ---------- Lesson 2 ----------

const lifecycle = lesson(
  'order-lifecycle',
  'Order state machine and cart expiry',
  `
## What you already know

- **React State & Effects**: *Thinking in Reducers*. An order's status is a reducer: \`(status, event) -> status\`, and illegal events are rejected instead of applied.
- **Dates, Time & Formatting**: "A TTL cache with an injected clock" in *Systems view: time at scale*. Cart expiry uses the same injected \`now\`.
- **System Design Fundamentals**: "Write an order and its outbox event atomically". Here every status change writes an \`order_events\` row in the same transaction.
- **Lesson 1**: atomic conditional decrements and reservations.

## The order state machine

${TRANSITIONS_DOC}

Writing the allowed transitions as **data** gives you one place to read the rules, one function to test, and a clear error for everything else ("you cannot cancel a shipped order; start a return").

The full schema adds orders to lesson 1's tables:

${ORDER_DOC}

### Compare-and-set in SQL

A status change must not be applied on top of a status that changed in the meantime (a "cancel" racing a "ship"). Include the expected old status in the \`WHERE\`:

\`\`\`js
const r = db
  .prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status = ?')
  .run('shipped', now, orderId, 'paid');
if (r.changes === 0) throw new Error('concurrent update');
\`\`\`

Line by line: the update only applies if the order is still \`paid\`. If a cancel won the race, \`changes\` is 0 and the ship request fails loudly instead of shipping a cancelled order. It is the same idea as the version column from Full-Stack CRUD's optimistic concurrency, using the status itself as the version.

### Cart expiry

Reservations carry \`expires_at\`. A **sweeper** job (run every minute by a scheduler; here, a function you call with \`now\`) releases expired rows and gives their stock back. Checkout must refuse an expired cart even if the sweeper has not run yet: correctness cannot depend on a background job's timing.

### Common mistakes

- Status updates without the old status in the WHERE (last writer wins between ship and cancel).
- Restocking on cancel in a separate transaction from the status change (a crash restocks twice or never).
- Trusting the sweeper: an expired reservation is still in the table until it runs.
- Using real \`Date.now()\` inside the logic, which makes expiry untestable.
`,
  [
    quiz({
      slug: 'quiz-illegal-transition',
      prompt: 'Which status change should the order service reject?',
      options: ['pending -> paid', 'paid -> shipped', 'shipped -> cancelled', 'pending -> cancelled'],
      answer: 2,
      hints: ['Once the parcel left the warehouse, what flow handles a change of mind?'],
      skills: ['reducers'],
      explanation:
        'A shipped order cannot be un-shipped by flipping a column; it needs a return and refund flow with its own states. Encoding transitions as a table makes the rejection explicit and testable instead of an if-statement scattered across handlers.',
    }),
    outputEx({
      slug: 'output-replay-events',
      code: code`
        const T = { pending: { pay: 'paid', cancel: 'cancelled' }, paid: { ship: 'shipped', cancel: 'cancelled' } };
        let status = 'pending';
        for (const ev of ['ship', 'pay', 'pay', 'ship', 'cancel']) {
          const next = T[status]?.[ev];
          console.log(ev, next ? status + '->' + next : 'rejected');
          if (next) status = next;
        }
      `,
      hints: ['You cannot ship a pending order.', 'shipped has no entry in T.'],
      skills: ['reducers'],
      explanation:
        'ship is rejected while pending, pay moves to paid, a second pay is rejected (paid has no pay event), ship moves to shipped, and cancel is rejected because shipped has no outgoing transitions. Rejected events leave the status unchanged.',
    }),
    fnEx({
      slug: 'next-status',
      title: 'The transition table',
      prompt: 'Export `nextStatus(status, event)` implementing exactly this table, returning the new status or `null` when the event is not allowed (including unknown statuses or events):\n\n' + TRANSITIONS_DOC,
      fn: 'nextStatus',
      cases: [
        { args: ['pending', 'pay'], expect: 'paid' },
        { args: ['pending', 'cancel'], expect: 'cancelled' },
        { args: ['pending', 'expire'], expect: 'cancelled' },
        { args: ['paid', 'ship'], expect: 'shipped' },
        { args: ['paid', 'cancel'], expect: 'cancelled' },
        { args: ['paid', 'pay'], expect: null },
        { args: ['paid', 'expire'], expect: null },
        { args: ['pending', 'ship'], expect: null },
        { args: ['shipped', 'cancel'], expect: null },
        { args: ['cancelled', 'pay'], expect: null },
        { args: ['refunded', 'pay'], expect: null },
        { args: ['pending', 'toString'], expect: null },
      ],
      starter: S('nextStatus(status, event)'),
      solution: code`
        const TRANSITIONS = {
          pending: { pay: 'paid', cancel: 'cancelled', expire: 'cancelled' },
          paid: { ship: 'shipped', cancel: 'cancelled' },
        };
        export function nextStatus(status, event) {
          const row = Object.hasOwn(TRANSITIONS, status) ? TRANSITIONS[status] : null;
          return row && Object.hasOwn(row, event) ? row[event] : null;
        }
      `,
      hints: ['A nested object: status -> event -> next status.', 'Object.hasOwn avoids matching inherited keys like "toString".'],
      skills: ['reducers', 'discriminated-unions'],
      explanation:
        'Keeping the rules in a data table means the API, the admin tool and the webhook handler all share one definition. The hasOwn checks matter: a plain lookup would treat "toString" as a valid event because every object inherits it.',
    }),
    fnEx({
      slug: 'replay-order',
      title: 'Replay an order event log',
      prompt: code`
        Export \`replayOrder(events)\`: start at \`'pending'\`, apply each event with the transition table from the previous exercise, skip events that are not allowed, and return \`{ status, rejected }\` where \`rejected\` lists the indices of skipped events.
      `,
      fn: 'replayOrder',
      cases: [
        { args: [['pay', 'ship']], expect: { status: 'shipped', rejected: [] } },
        { args: [['ship', 'pay', 'pay', 'ship', 'cancel']], expect: { status: 'shipped', rejected: [0, 2, 4] } },
        { args: [['expire', 'pay']], expect: { status: 'cancelled', rejected: [1] } },
        { args: [['pay', 'cancel', 'ship']], expect: { status: 'cancelled', rejected: [2] } },
        { args: [[]], expect: { status: 'pending', rejected: [] } },
      ],
      starter: S('replayOrder(events)'),
      solution: code`
        const TRANSITIONS = {
          pending: { pay: 'paid', cancel: 'cancelled', expire: 'cancelled' },
          paid: { ship: 'shipped', cancel: 'cancelled' },
        };
        export function replayOrder(events) {
          let status = 'pending';
          const rejected = [];
          events.forEach((ev, i) => {
            const row = TRANSITIONS[status];
            if (row && Object.hasOwn(row, ev)) status = row[ev];
            else rejected.push(i);
          });
          return { status, rejected };
        }
      `,
      hints: ["Keep the current status in a variable and walk the events in order; an event either moves the status or is recorded as rejected.", 'This is "Replay an action log" from React State, with the order reducer.'],
      skills: ['reducers'],
      explanation:
        'Replaying an event log is how you rebuild or audit an order\'s state, and how support explains "why is this order cancelled?". Listing the rejected events shows exactly which requests arrived out of order, such as a ship that raced ahead of the payment.',
    }),
    codeEx({
      slug: 'transition-order',
      title: 'Compare-and-set status changes',
      prompt:
        'The tests create the full module schema (lesson 1 tables plus `orders`, `order_lines`, `order_events`) and seed products.\n\n' +
        'Export `transition(db, { orderId, event, at })` using the transition table from this lesson, in one transaction:\n' +
        "- throw `Error('not found')` if the order does not exist and `Error('invalid transition')` if the event is not allowed from its status;\n" +
        "- update with a compare-and-set (`WHERE id = ? AND status = ?` with the status you read), setting `updated_at = at`; if no row changed throw `Error('concurrent update')`;\n" +
        '- insert an `order_events` row `(order_id, from_status, to_status, at)`.\n' +
        'Roll back on error. Return `{ from, to }`.',
      starter: S('transition(db, { orderId, event, at })'),
      solution: code`
        const TRANSITIONS = {
          pending: { pay: 'paid', cancel: 'cancelled', expire: 'cancelled' },
          paid: { ship: 'shipped', cancel: 'cancelled' },
        };
        export function transition(db, { orderId, event, at }) {
          db.exec('BEGIN');
          try {
            const order = db.prepare('SELECT status FROM orders WHERE id = ?').get(orderId);
            if (!order) throw new Error('not found');
            const from = order.status;
            const row = TRANSITIONS[from];
            if (!row || !Object.hasOwn(row, event)) throw new Error('invalid transition');
            const to = row[event];
            const r = db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status = ?').run(to, at, orderId, from);
            if (r.changes !== 1) throw new Error('concurrent update');
            db.prepare('INSERT INTO order_events(order_id, from_status, to_status, at) VALUES (?, ?, ?, ?)').run(orderId, from, to, at);
            db.exec('COMMIT');
            return { from, to };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('moves through the lifecycle with an event trail', `${ORD} assert.equal(typeof mod.transition, 'function', 'export transition'); db.exec("INSERT INTO orders(id, total_cents, created_at, updated_at) VALUES ('o1', 4000, 0, 0)"); assert.deepStrictEqual(mod.transition(db, { orderId: 'o1', event: 'pay', at: 10 }), { from: 'pending', to: 'paid' }); assert.deepStrictEqual(mod.transition(db, { orderId: 'o1', event: 'ship', at: 20 }), { from: 'paid', to: 'shipped' }); assert.deepStrictEqual(plain(db.prepare("SELECT status, updated_at FROM orders WHERE id = 'o1'").get()), { status: 'shipped', updated_at: 20 }); assert.deepStrictEqual(plain(db.prepare('SELECT from_status, to_status, at FROM order_events ORDER BY id').all()), [{ from_status: 'pending', to_status: 'paid', at: 10 }, { from_status: 'paid', to_status: 'shipped', at: 20 }]);`),
        t('rejects without writing', `${ORD} db.exec("INSERT INTO orders(id, status, total_cents, created_at, updated_at) VALUES ('o1', 'shipped', 1, 0, 0), ('o2', 'pending', 1, 0, 0)"); assert.throws(() => mod.transition(db, { orderId: 'o1', event: 'cancel', at: 5 }), /invalid transition/); assert.throws(() => mod.transition(db, { orderId: 'o2', event: 'ship', at: 5 }), /invalid transition/); assert.throws(() => mod.transition(db, { orderId: 'zz', event: 'pay', at: 5 }), /not found/); ${USABLE} assert.equal(count('order_events'), 0); assert.equal(db.prepare("SELECT updated_at FROM orders WHERE id = 'o2'").get().updated_at, 0); assert.deepStrictEqual(mod.transition(db, { orderId: 'o2', event: 'expire', at: 6 }), { from: 'pending', to: 'cancelled' });`),
        t("a status changed under the transaction is a concurrent update", `${ORD} db.exec("INSERT INTO orders(id, total_cents, created_at, updated_at) VALUES ('o1', 100, 0, 0)"); let sneaked = false; const spy = { exec: (s) => db.exec(s), prepare: (s) => { if (/^\\s*update\\s+orders/i.test(s) && !sneaked) { sneaked = true; db.exec("UPDATE orders SET status = 'cancelled' WHERE id = 'o1'"); } return db.prepare(s); } }; assert.throws(() => mod.transition(spy, { orderId: 'o1', event: 'pay', at: 5 }), /concurrent update/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(count('order_events'), 0, 'no event row for a lost race');`),
      ],
      hints: ['Read the current status inside the transaction.', 'UPDATE ... WHERE id = ? AND status = ? and check changes.', 'Insert the event row before COMMIT.'],
      skills: ['sql-transactions', 'reducers'],
      explanation:
        'The status column acts as an optimistic version: the write only lands if nobody moved the order since you read it. Writing the event row in the same transaction gives an audit trail that can never disagree with the order (the outbox idea from System Design Fundamentals, applied to history).',
    }),
    codeEx({
      slug: 'sweep-expired',
      title: 'The cart expiry sweeper',
      prompt:
        'The tests create the inventory schema and seed data described in lesson 1.\n\n' +
        'Export `sweepExpired(db, now)`: in one transaction, release every reservation with `expires_at <= now` (add its qty back to the product\'s stock and delete the row). Return `{ released, units }` (rows and total units released). Reservations expiring after `now` are untouched.',
      starter: S('sweepExpired(db, now)'),
      solution: code`
        export function sweepExpired(db, now) {
          db.exec('BEGIN');
          try {
            const rows = db.prepare('SELECT id, sku, qty FROM reservations WHERE expires_at <= ?').all(now);
            const restock = db.prepare('UPDATE products SET stock = stock + ? WHERE sku = ?');
            const del = db.prepare('DELETE FROM reservations WHERE id = ?');
            let units = 0;
            for (const r of rows) {
              restock.run(r.qty, r.sku);
              del.run(r.id);
              units += r.qty;
            }
            db.exec('COMMIT');
            return { released: rows.length, units };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('releases only expired holds', `${INV} ${STOCK} assert.equal(typeof mod.sweepExpired, 'function', 'export sweepExpired'); db.exec("UPDATE products SET stock = 0; INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'tee', 2, 100), ('c2', 'tee', 1, 150), ('c1', 'mug', 2, 100), ('c3', 'cap', 1, 300)"); assert.deepStrictEqual(mod.sweepExpired(db, 100), { released: 2, units: 4 }); assert.deepStrictEqual([stock('tee'), stock('mug'), stock('cap')], [2, 2, 0]); assert.deepStrictEqual(mod.sweepExpired(db, 100), { released: 0, units: 0 }, 'idempotent'); assert.deepStrictEqual(mod.sweepExpired(db, 1000), { released: 2, units: 2 }); assert.deepStrictEqual([stock('tee'), stock('cap')], [3, 1]); assert.equal(count('reservations'), 0); ${USABLE}`),
        t("several expired holds on one SKU add up", `${INV} ${STOCK} db.exec("UPDATE products SET stock = 1 WHERE sku = 'mug'; INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('a', 'mug', 2, 10), ('b', 'mug', 3, 20), ('c', 'mug', 1, 21)"); assert.deepStrictEqual(mod.sweepExpired(db, 20), { released: 2, units: 5 }); assert.equal(stock('mug'), 6); assert.deepStrictEqual(plain(db.prepare('SELECT cart_id FROM reservations').all()), [{ cart_id: 'c' }]);`),
        t("a failure part way keeps every hold", `${INV} ${STOCK} db.exec("INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('a', 'tee', 2, 10), ('b', 'mug', 1, 10)"); db.exec("CREATE TRIGGER no_mug BEFORE UPDATE ON products WHEN NEW.sku = 'mug' BEGIN SELECT RAISE(ABORT, 'mug locked'); END"); assert.throws(() => mod.sweepExpired(db, 10), /mug locked/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(count('reservations'), 2, 'all or nothing'); assert.equal(stock('tee'), 5, 'the tee restock is rolled back too');`),
      ],
      hints: ['SELECT the expired rows first, then restock and delete each one.', 'expires_at <= now counts as expired.'],
      skills: ['sql-transactions', 'date-math'],
      explanation:
        'The sweeper turns abandoned carts back into sellable stock. Running it twice is harmless because released rows are gone, which matters when two scheduler instances overlap. Injecting now (instead of reading the real clock) is what makes the boundary at exactly expires_at testable.',
    }),
    codeEx({
      slug: 'touch-cart',
      title: 'Sliding expiry for active carts',
      prompt:
        'The tests create the inventory schema and seed data described in lesson 1.\n\n' +
        'Export `touchCart(db, cartId, now, ttlMs)`: extend `expires_at` to `now + ttlMs` for that cart\'s reservations that are **still active** (`expires_at > now`). Expired rows must not be revived: their stock may already belong to another customer once the sweeper runs. Return the number of rows extended.',
      starter: S('touchCart(db, cartId, now, ttlMs)'),
      solution: code`
        export function touchCart(db, cartId, now, ttlMs) {
          return db.prepare('UPDATE reservations SET expires_at = ? WHERE cart_id = ? AND expires_at > ?').run(now + ttlMs, cartId, now).changes;
        }
      `,
      tests: [
        t('extends only active rows of that cart', `${INV} assert.equal(typeof mod.touchCart, 'function', 'export touchCart'); db.exec("INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'tee', 1, 100), ('c1', 'mug', 1, 50), ('c2', 'tee', 1, 100)"); assert.equal(mod.touchCart(db, 'c1', 50, 500), 1); assert.deepStrictEqual(plain(db.prepare('SELECT cart_id, sku, expires_at FROM reservations ORDER BY id').all()), [{ cart_id: 'c1', sku: 'tee', expires_at: 550 }, { cart_id: 'c1', sku: 'mug', expires_at: 50 }, { cart_id: 'c2', sku: 'tee', expires_at: 100 }]); assert.equal(mod.touchCart(db, 'nobody', 0, 5), 0);`),
        t("a hold expiring exactly at now is not revived", `${INV} db.exec("INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'tee', 1, 100), ('c1', 'mug', 1, 101)"); assert.equal(mod.touchCart(db, 'c1', 100, 50), 1); assert.deepStrictEqual(plain(db.prepare('SELECT sku, expires_at FROM reservations ORDER BY id').all()), [{ sku: 'tee', expires_at: 100 }, { sku: 'mug', expires_at: 150 }]); assert.equal(mod.touchCart(db, 'c1', 120, 50), 1); assert.equal(db.prepare("SELECT expires_at FROM reservations WHERE sku = 'mug'").get().expires_at, 170); assert.equal(mod.touchCart(db, 'c1', 200, 50), 0);`),
        t("every active line of the cart moves to the same new expiry", `${INV} db.exec("INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'tee', 1, 30), ('c1', 'mug', 2, 80), ('c1', 'cap', 1, 5)"); assert.equal(mod.touchCart(db, 'c1', 10, 90), 2); assert.deepStrictEqual(plain(db.prepare('SELECT sku, expires_at FROM reservations ORDER BY id').all()), [{ sku: 'tee', expires_at: 100 }, { sku: 'mug', expires_at: 100 }, { sku: 'cap', expires_at: 5 }]);`),
      ],
      hints: ["Only rows of this cart that have not expired yet may change, and the new expiry is computed once from now.", 'One UPDATE with both the cart and the expiry in the WHERE.'],
      skills: ['date-math', 'consistency'],
      explanation:
        'Sliding expiration keeps an active shopper\'s items held while they browse. The expires_at > now guard is the important part: an expired row is logically released already, and reviving it would hand the same unit to two carts once the sweeper and a new reservation interleave.',
    }),
    codeEx({
      slug: 'place-order',
      title: 'Turn a cart into an order',
      prompt:
        'The tests create the full module schema and seed products.\n\n' +
        'Export `placeOrder(db, { orderId, cartId, now })`, in one transaction:\n' +
        "- load the cart's reservations; throw `Error('empty cart')` if there are none and `Error('cart expired')` if any has `expires_at <= now`;\n" +
        "- insert the order (`status 'pending'`, `cart_id`, `total_cents` = sum of qty x current product price, `created_at = updated_at = now`) and one `order_lines` row per reservation with the price snapshot;\n" +
        '- delete the reservations (their stock was already taken when they were reserved).\n' +
        'Roll back on error. Return `{ orderId, total }`.',
      starter: S('placeOrder(db, { orderId, cartId, now })'),
      solution: code`
        export function placeOrder(db, { orderId, cartId, now }) {
          db.exec('BEGIN');
          try {
            const rows = db
              .prepare('SELECT r.sku AS sku, r.qty AS qty, r.expires_at AS expires_at, p.price_cents AS price FROM reservations r JOIN products p ON p.sku = r.sku WHERE r.cart_id = ? ORDER BY r.sku')
              .all(cartId);
            if (rows.length === 0) throw new Error('empty cart');
            if (rows.some((r) => r.expires_at <= now)) throw new Error('cart expired');
            const total = rows.reduce((s, r) => s + r.qty * r.price, 0);
            db.prepare("INSERT INTO orders(id, cart_id, status, total_cents, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?, ?)").run(orderId, cartId, total, now, now);
            const line = db.prepare('INSERT INTO order_lines(order_id, sku, qty, price_cents) VALUES (?, ?, ?, ?)');
            for (const r of rows) line.run(orderId, r.sku, r.qty, r.price);
            db.prepare('DELETE FROM reservations WHERE cart_id = ?').run(cartId);
            db.exec('COMMIT');
            return { orderId, total };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('creates order, lines and clears the cart', `${ORD} ${STOCK} assert.equal(typeof mod.placeOrder, 'function', 'export placeOrder'); db.exec("UPDATE products SET stock = stock - 2 WHERE sku = 'tee'; UPDATE products SET stock = stock - 1 WHERE sku = 'mug'; INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'tee', 2, 500), ('c1', 'mug', 1, 500), ('c2', 'mug', 1, 500)"); assert.deepStrictEqual(mod.placeOrder(db, { orderId: 'o1', cartId: 'c1', now: 100 }), { orderId: 'o1', total: 5200 }); assert.deepStrictEqual(plain(db.prepare('SELECT id, cart_id, status, total_cents, created_at, updated_at FROM orders').get()), { id: 'o1', cart_id: 'c1', status: 'pending', total_cents: 5200, created_at: 100, updated_at: 100 }); assert.deepStrictEqual(plain(db.prepare('SELECT sku, qty, price_cents FROM order_lines ORDER BY sku').all()), [{ sku: 'mug', qty: 1, price_cents: 1200 }, { sku: 'tee', qty: 2, price_cents: 2000 }]); assert.equal(count('reservations', "cart_id = 'c1'"), 0); assert.equal(count('reservations'), 1); assert.equal(stock('tee'), 3, 'stock is not taken twice');`),
        t('refuses empty and expired carts', `${ORD} db.exec("INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c1', 'tee', 1, 500), ('c1', 'mug', 1, 100)"); assert.throws(() => mod.placeOrder(db, { orderId: 'o1', cartId: 'c1', now: 100 }), /cart expired/); assert.throws(() => mod.placeOrder(db, { orderId: 'o2', cartId: 'zz', now: 1 }), /empty cart/); ${USABLE} assert.equal(count('orders'), 0); assert.equal(count('reservations'), 2); assert.equal(mod.placeOrder(db, { orderId: 'o3', cartId: 'c1', now: 99 }).total, 3200);`),
        t("current prices are snapshotted and a failed insert keeps the cart", `${ORD} db.exec("UPDATE products SET price_cents = 2500 WHERE sku = 'tee'; INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES ('c9', 'tee', 3, 50), ('c8', 'mug', 1, 500)"); assert.deepStrictEqual(mod.placeOrder(db, { orderId: 'o9', cartId: 'c9', now: 49 }), { orderId: 'o9', total: 7500 }); db.exec("UPDATE products SET price_cents = 1 WHERE sku = 'tee'"); assert.deepStrictEqual(plain(db.prepare("SELECT sku, qty, price_cents FROM order_lines WHERE order_id = 'o9'").all()), [{ sku: 'tee', qty: 3, price_cents: 2500 }]); assert.throws(() => mod.placeOrder(db, { orderId: 'o9', cartId: 'c8', now: 1 }), /UNIQUE|PRIMARY KEY/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(count('reservations', "cart_id = 'c8'"), 1, 'a failed order keeps the reservations'); assert.equal(count('orders'), 1);`),
      ],
      hints: ['JOIN reservations to products to get the current price.', 'Check expiry against the injected now, not the sweeper.', 'Insert order, lines, then delete the reservations, all before COMMIT.'],
      skills: ['sql-transactions', 'sql-joins'],
      explanation:
        'Checkout converts held stock into an order without touching stock again. Snapshotting the price on each line means a later price change does not rewrite history. Refusing expired carts here, rather than trusting the sweeper, keeps correctness independent of background-job timing.',
    }),
    codeEx({
      slug: 'cancel-order',
      title: 'Cancel and restock atomically',
      prompt:
        'The tests create the full module schema and seed products.\n\n' +
        'Export `cancelOrder(db, { orderId, at })`, in one transaction:\n' +
        "- throw `Error('not found')` for an unknown order and `Error('invalid transition')` unless the status is `pending` or `paid`;\n" +
        '- add every order line\'s qty back to stock, set the status to `cancelled` with `updated_at = at` (compare-and-set on the old status), and insert an `order_events` row;\n' +
        'Roll back on error. Return the number of units restocked.',
      starter: S('cancelOrder(db, { orderId, at })'),
      solution: code`
        export function cancelOrder(db, { orderId, at }) {
          db.exec('BEGIN');
          try {
            const order = db.prepare('SELECT status FROM orders WHERE id = ?').get(orderId);
            if (!order) throw new Error('not found');
            if (order.status !== 'pending' && order.status !== 'paid') throw new Error('invalid transition');
            const lines = db.prepare('SELECT sku, qty FROM order_lines WHERE order_id = ?').all(orderId);
            const restock = db.prepare('UPDATE products SET stock = stock + ? WHERE sku = ?');
            let units = 0;
            for (const l of lines) {
              restock.run(l.qty, l.sku);
              units += l.qty;
            }
            const r = db.prepare("UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ? AND status = ?").run(at, orderId, order.status);
            if (r.changes !== 1) throw new Error('concurrent update');
            db.prepare("INSERT INTO order_events(order_id, from_status, to_status, at) VALUES (?, ?, 'cancelled', ?)").run(orderId, order.status, at);
            db.exec('COMMIT');
            return units;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('restocks once', `${ORD} ${STOCK} assert.equal(typeof mod.cancelOrder, 'function', 'export cancelOrder'); db.exec("UPDATE products SET stock = 0 WHERE sku IN ('tee', 'mug'); INSERT INTO orders(id, status, total_cents, created_at, updated_at) VALUES ('o1', 'paid', 5200, 0, 0); INSERT INTO order_lines VALUES ('o1', 'tee', 2, 2000), ('o1', 'mug', 1, 1200)"); assert.equal(mod.cancelOrder(db, { orderId: 'o1', at: 30 }), 3); assert.deepStrictEqual([stock('tee'), stock('mug')], [2, 1]); assert.deepStrictEqual(plain(db.prepare("SELECT status, updated_at FROM orders WHERE id = 'o1'").get()), { status: 'cancelled', updated_at: 30 }); assert.deepStrictEqual(plain(db.prepare('SELECT from_status, to_status, at FROM order_events').all()), [{ from_status: 'paid', to_status: 'cancelled', at: 30 }]); assert.throws(() => mod.cancelOrder(db, { orderId: 'o1', at: 31 }), /invalid transition/); ${USABLE} assert.equal(stock('tee'), 2, 'a second cancel does not restock again');`),
        t('refuses shipped and unknown orders', `${ORD} ${STOCK} db.exec("INSERT INTO orders(id, status, total_cents, created_at, updated_at) VALUES ('o2', 'shipped', 2000, 0, 0); INSERT INTO order_lines VALUES ('o2', 'tee', 1, 2000)"); assert.throws(() => mod.cancelOrder(db, { orderId: 'o2', at: 1 }), /invalid transition/); assert.throws(() => mod.cancelOrder(db, { orderId: 'nope', at: 1 }), /not found/); ${USABLE} assert.equal(stock('tee'), 5); assert.equal(count('order_events'), 0);`),
        t("an order without lines restocks 0, and a failed restock changes nothing", `${ORD} ${STOCK} db.exec("INSERT INTO orders(id, total_cents, created_at, updated_at) VALUES ('o5', 0, 0, 0)"); assert.equal(mod.cancelOrder(db, { orderId: 'o5', at: 9 }), 0); assert.deepStrictEqual(plain(db.prepare('SELECT from_status, to_status, at FROM order_events').all()), [{ from_status: 'pending', to_status: 'cancelled', at: 9 }]); db.exec("INSERT INTO orders(id, total_cents, created_at, updated_at) VALUES ('o6', 0, 0, 0); INSERT INTO order_lines VALUES ('o6', 'tee', 1, 2000), ('o6', 'mug', 2, 1200)"); db.exec("CREATE TRIGGER no_mug BEFORE UPDATE ON products WHEN NEW.sku = 'mug' BEGIN SELECT RAISE(ABORT, 'mug locked'); END"); assert.throws(() => mod.cancelOrder(db, { orderId: 'o6', at: 10 }), /mug locked/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(stock('tee'), 5, 'the tee restock is rolled back too'); assert.equal(db.prepare("SELECT status FROM orders WHERE id = 'o6'").get().status, 'pending'); assert.equal(count('order_events'), 1);`),
      ],
      hints: ['Check the status before restocking.', 'Restock, CAS the status, and insert the event inside one BEGIN/COMMIT.'],
      skills: ['sql-transactions', 'consistency'],
      explanation:
        'Restocking and the status change are one fact ("this order no longer holds stock") and must commit together. Because the status check and the CAS run in the same transaction, a second cancel (a double-clicked button or a retried request) fails instead of restocking the same units twice.',
    }),
    codeEx({
      slug: 'shop-challenge',
      title: 'Challenge: the shop service',
      difficulty: 3,
      prompt:
        'Export `createShop(db, { now })` for an empty `node:sqlite` database with foreign keys on (`now()` is an injected clock). Every mutating method runs in **one** transaction and rolls back on error.\n\n' +
        '- `init()`: create the five tables of this module exactly as documented (`products`, `reservations`, `orders`, `order_lines`, `order_events`).\n' +
        '- `addProduct(sku, name, priceCents, stock)`.\n' +
        "- `reserve(cartId, sku, qty, ttlMs = 900000)`: as in the `reserve` exercise (`'invalid quantity'`, `'unknown sku'`, `'out of stock'`; upsert adds qty and refreshes expiry). Returns `{ expiresAt }`.\n" +
        "- `checkout(cartId, orderId)`: as in `placeOrder` (`'empty cart'`, `'cart expired'`). Returns `{ orderId, total }`.\n" +
        "- `pay(orderId)`, `ship(orderId)`, `cancel(orderId)`: apply the transition table with compare-and-set and an `order_events` row (`'not found'`, `'invalid transition'`). `cancel` also restocks the order lines. Each returns the new status.\n" +
        '- `sweep()`: release reservations with `expires_at <= now()`; return the units released.\n' +
        '- `stock(sku)`: current stock.\n' +
        '- `order(orderId)`: `{ id, status, total, lines: [{ sku, qty }] }` with lines ordered by sku, or `null`.',
      starter: S('createShop(db, { now })'),
      solution: code`
        const TRANSITIONS = {
          pending: { pay: 'paid', cancel: 'cancelled', expire: 'cancelled' },
          paid: { ship: 'shipped', cancel: 'cancelled' },
        };
        export function createShop(db, { now }) {
          const tx = (fn) => {
            db.exec('BEGIN');
            try {
              const result = fn();
              db.exec('COMMIT');
              return result;
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
          };
          const move = (orderId, event, onMove) =>
            tx(() => {
              const order = db.prepare('SELECT status FROM orders WHERE id = ?').get(orderId);
              if (!order) throw new Error('not found');
              const row = TRANSITIONS[order.status];
              if (!row || !Object.hasOwn(row, event)) throw new Error('invalid transition');
              const to = row[event];
              if (onMove) onMove();
              const at = now();
              const r = db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status = ?').run(to, at, orderId, order.status);
              if (r.changes !== 1) throw new Error('concurrent update');
              db.prepare('INSERT INTO order_events(order_id, from_status, to_status, at) VALUES (?, ?, ?, ?)').run(orderId, order.status, to, at);
              return to;
            });
          return {
            init() {
              db.exec(
                'CREATE TABLE products(sku TEXT PRIMARY KEY, name TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK(price_cents >= 0), stock INTEGER NOT NULL CHECK(stock >= 0)); ' +
                  'CREATE TABLE reservations(id INTEGER PRIMARY KEY AUTOINCREMENT, cart_id TEXT NOT NULL, sku TEXT NOT NULL REFERENCES products(sku), qty INTEGER NOT NULL CHECK(qty > 0), expires_at INTEGER NOT NULL, UNIQUE(cart_id, sku)); ' +
                  "CREATE TABLE orders(id TEXT PRIMARY KEY, cart_id TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','shipped','cancelled')), total_cents INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL); " +
                  'CREATE TABLE order_lines(order_id TEXT NOT NULL REFERENCES orders(id), sku TEXT NOT NULL REFERENCES products(sku), qty INTEGER NOT NULL CHECK(qty > 0), price_cents INTEGER NOT NULL, PRIMARY KEY(order_id, sku)); ' +
                  'CREATE TABLE order_events(id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES orders(id), from_status TEXT NOT NULL, to_status TEXT NOT NULL, at INTEGER NOT NULL);',
              );
            },
            addProduct(sku, name, priceCents, stock) {
              db.prepare('INSERT INTO products VALUES (?, ?, ?, ?)').run(sku, name, priceCents, stock);
            },
            reserve(cartId, sku, qty, ttlMs = 900000) {
              if (!Number.isInteger(qty) || qty <= 0) throw new Error('invalid quantity');
              return tx(() => {
                const r = db.prepare('UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?').run(qty, sku, qty);
                if (r.changes === 0) throw new Error(db.prepare('SELECT 1 FROM products WHERE sku = ?').get(sku) ? 'out of stock' : 'unknown sku');
                const expiresAt = now() + ttlMs;
                db.prepare(
                  'INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES (?, ?, ?, ?) ON CONFLICT(cart_id, sku) DO UPDATE SET qty = qty + excluded.qty, expires_at = excluded.expires_at',
                ).run(cartId, sku, qty, expiresAt);
                return { expiresAt };
              });
            },
            checkout(cartId, orderId) {
              return tx(() => {
                const at = now();
                const rows = db
                  .prepare('SELECT r.sku AS sku, r.qty AS qty, r.expires_at AS expires_at, p.price_cents AS price FROM reservations r JOIN products p ON p.sku = r.sku WHERE r.cart_id = ? ORDER BY r.sku')
                  .all(cartId);
                if (rows.length === 0) throw new Error('empty cart');
                if (rows.some((r) => r.expires_at <= at)) throw new Error('cart expired');
                const total = rows.reduce((s, r) => s + r.qty * r.price, 0);
                db.prepare("INSERT INTO orders(id, cart_id, status, total_cents, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?, ?)").run(orderId, cartId, total, at, at);
                const line = db.prepare('INSERT INTO order_lines VALUES (?, ?, ?, ?)');
                for (const r of rows) line.run(orderId, r.sku, r.qty, r.price);
                db.prepare('DELETE FROM reservations WHERE cart_id = ?').run(cartId);
                return { orderId, total };
              });
            },
            pay: (orderId) => move(orderId, 'pay'),
            ship: (orderId) => move(orderId, 'ship'),
            cancel: (orderId) =>
              move(orderId, 'cancel', () => {
                const restock = db.prepare('UPDATE products SET stock = stock + ? WHERE sku = ?');
                for (const l of db.prepare('SELECT sku, qty FROM order_lines WHERE order_id = ?').all(orderId)) restock.run(l.qty, l.sku);
              }),
            sweep() {
              return tx(() => {
                const rows = db.prepare('SELECT id, sku, qty FROM reservations WHERE expires_at <= ?').all(now());
                let units = 0;
                for (const r of rows) {
                  db.prepare('UPDATE products SET stock = stock + ? WHERE sku = ?').run(r.qty, r.sku);
                  db.prepare('DELETE FROM reservations WHERE id = ?').run(r.id);
                  units += r.qty;
                }
                return units;
              });
            },
            stock: (sku) => db.prepare('SELECT stock FROM products WHERE sku = ?').get(sku).stock,
            order(orderId) {
              const o = db.prepare('SELECT id, status, total_cents FROM orders WHERE id = ?').get(orderId);
              if (!o) return null;
              const lines = db.prepare('SELECT sku, qty FROM order_lines WHERE order_id = ? ORDER BY sku').all(orderId).map((l) => ({ sku: l.sku, qty: l.qty }));
              return { id: o.id, status: o.status, total: o.total_cents, lines };
            },
          };
        }
      `,
      tests: [
        t('reserve, checkout, pay, ship', `${DB} assert.equal(typeof mod.createShop, 'function', 'export createShop'); let clock = 0; const s = mod.createShop(db, { now: () => clock }); s.init(); s.addProduct('tee', 'T-shirt', 2000, 3); s.addProduct('mug', 'Mug', 1200, 1); assert.deepStrictEqual(s.reserve('c1', 'tee', 2, 1000), { expiresAt: 1000 }); s.reserve('c1', 'mug', 1); assert.throws(() => s.reserve('c2', 'mug', 1), /out of stock/); assert.throws(() => s.reserve('c2', 'hat', 1), /unknown sku/); assert.equal(s.stock('tee'), 1); clock = 500; assert.deepStrictEqual(s.checkout('c1', 'o1'), { orderId: 'o1', total: 5200 }); assert.equal(s.pay('o1'), 'paid'); assert.equal(s.ship('o1'), 'shipped'); assert.throws(() => s.cancel('o1'), /invalid transition/); assert.deepStrictEqual(plain(s.order('o1')), { id: 'o1', status: 'shipped', total: 5200, lines: [{ sku: 'mug', qty: 1 }, { sku: 'tee', qty: 2 }] }); assert.equal(s.order('zz'), null); assert.equal(count('order_events'), 2); assert.equal(s.stock('tee'), 1);`),
        t('expiry, sweeper and cancel restock', `${DB} let clock = 0; const s = mod.createShop(db, { now: () => clock }); s.init(); s.addProduct('tee', 'T-shirt', 2000, 3); s.reserve('c1', 'tee', 2, 100); clock = 100; assert.throws(() => s.checkout('c1', 'o1'), /cart expired/); assert.equal(count('orders'), 0); assert.equal(s.sweep(), 2); assert.equal(s.stock('tee'), 3); assert.equal(s.sweep(), 0); assert.throws(() => s.checkout('c1', 'o1'), /empty cart/); s.reserve('c2', 'tee', 3, 100); s.checkout('c2', 'o2'); assert.equal(s.stock('tee'), 0); assert.equal(s.cancel('o2'), 'cancelled'); assert.equal(s.stock('tee'), 3); assert.throws(() => s.cancel('o2'), /invalid transition/); assert.equal(s.stock('tee'), 3); assert.throws(() => s.pay('nope'), /not found/); assert.throws(() => s.reserve('c3', 'tee', 0), /invalid quantity/); ${USABLE} assert.deepStrictEqual(plain(db.prepare('SELECT from_status, to_status, at FROM order_events').all()), [{ from_status: 'pending', to_status: 'cancelled', at: 100 }]);`),
        t('a failed checkout leaves the cart intact', `${DB} let clock = 0; const s = mod.createShop(db, { now: () => clock }); s.init(); s.addProduct('tee', 'T-shirt', 2000, 5); s.reserve('c1', 'tee', 1); s.reserve('c2', 'tee', 1); s.checkout('c1', 'o1'); assert.throws(() => s.checkout('c2', 'o1'), /UNIQUE|PRIMARY/); ${USABLE} assert.equal(count('reservations', "cart_id = 'c2'"), 1); assert.equal(s.checkout('c2', 'o2').total, 2000); assert.equal(s.stock('tee'), 3);`),
      ],
      hints: [
        'Write a tx(fn) helper wrapping BEGIN/COMMIT/ROLLBACK, as in the payments ledger.',
        'pay, ship and cancel share one move(orderId, event) helper; cancel adds a restock step.',
        'Read now() once per operation and reuse it.',
      ],
      skills: ['system-design', 'sql-transactions'],
      explanation:
        'This is the core of a real checkout backend: atomic conditional decrements prevent overselling, reservations with expiry stop abandoned carts from hoarding stock, a transition table guards the lifecycle, and every status change is a compare-and-set with an event trail. One transaction helper makes all-or-nothing the default for every write path.',
    }),
    codeEx({
      slug: 'payment-webhook',
      title: 'Idempotent payment confirmation',
      reviewOf: ref(M, 'order-lifecycle', 'shop-challenge'),
      prompt:
        'The payment provider confirms payments with a webhook, delivered **at least once** and sometimes after the order was cancelled by the expiry job. The tests create the full module schema plus `processed_events(event_id TEXT PRIMARY KEY, at INTEGER NOT NULL)` and seed products.\n\n' +
        'Export `handlePaymentWebhook(db, { eventId, orderId, at })`, in one transaction:\n' +
        "- if `eventId` was already processed return `'duplicate'` (change nothing);\n" +
        "- throw `Error('not found')` for an unknown order (roll back so the event is not recorded);\n" +
        "- `pending`: move to `paid` (compare-and-set, `updated_at = at`, an `order_events` row) and return `'paid'`;\n" +
        "- `paid` or `shipped`: return `'already-paid'`; `cancelled`: return `'refund-needed'` (money arrived for a cancelled order);\n" +
        '- record the event in `processed_events` for every non-throwing outcome.',
      starter: S('handlePaymentWebhook(db, { eventId, orderId, at })'),
      solution: code`
        export function handlePaymentWebhook(db, { eventId, orderId, at }) {
          db.exec('BEGIN');
          try {
            if (db.prepare('SELECT 1 FROM processed_events WHERE event_id = ?').get(eventId)) {
              db.exec('COMMIT');
              return 'duplicate';
            }
            const order = db.prepare('SELECT status FROM orders WHERE id = ?').get(orderId);
            if (!order) throw new Error('not found');
            let outcome;
            if (order.status === 'pending') {
              const r = db.prepare("UPDATE orders SET status = 'paid', updated_at = ? WHERE id = ? AND status = 'pending'").run(at, orderId);
              if (r.changes !== 1) throw new Error('concurrent update');
              db.prepare("INSERT INTO order_events(order_id, from_status, to_status, at) VALUES (?, 'pending', 'paid', ?)").run(orderId, at);
              outcome = 'paid';
            } else if (order.status === 'cancelled') outcome = 'refund-needed';
            else outcome = 'already-paid';
            db.prepare('INSERT INTO processed_events(event_id, at) VALUES (?, ?)').run(eventId, at);
            db.exec('COMMIT');
            return outcome;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('pays once, dedupes redeliveries', `${ORD} db.exec('CREATE TABLE processed_events(event_id TEXT PRIMARY KEY, at INTEGER NOT NULL)'); assert.equal(typeof mod.handlePaymentWebhook, 'function', 'export handlePaymentWebhook'); db.exec("INSERT INTO orders(id, total_cents, created_at, updated_at) VALUES ('o1', 100, 0, 0)"); assert.equal(mod.handlePaymentWebhook(db, { eventId: 'e1', orderId: 'o1', at: 5 }), 'paid'); assert.equal(mod.handlePaymentWebhook(db, { eventId: 'e1', orderId: 'o1', at: 6 }), 'duplicate'); assert.equal(mod.handlePaymentWebhook(db, { eventId: 'e2', orderId: 'o1', at: 7 }), 'already-paid'); assert.deepStrictEqual(plain(db.prepare("SELECT status, updated_at FROM orders WHERE id = 'o1'").get()), { status: 'paid', updated_at: 5 }); assert.equal(count('order_events'), 1); assert.equal(count('processed_events'), 2);`),
        t('cancelled and unknown orders', `${ORD} db.exec('CREATE TABLE processed_events(event_id TEXT PRIMARY KEY, at INTEGER NOT NULL)'); db.exec("INSERT INTO orders(id, status, total_cents, created_at, updated_at) VALUES ('o2', 'cancelled', 100, 0, 0), ('o3', 'shipped', 1, 0, 0)"); assert.equal(mod.handlePaymentWebhook(db, { eventId: 'e3', orderId: 'o2', at: 1 }), 'refund-needed'); assert.equal(db.prepare("SELECT status FROM orders WHERE id = 'o2'").get().status, 'cancelled'); assert.equal(mod.handlePaymentWebhook(db, { eventId: 'e4', orderId: 'o3', at: 1 }), 'already-paid'); assert.throws(() => mod.handlePaymentWebhook(db, { eventId: 'e5', orderId: 'ghost', at: 1 }), /not found/); ${USABLE} assert.equal(count('processed_events', "event_id = 'e5'"), 0, 'a failed event can be retried'); assert.equal(count('order_events'), 0);`),
        t("the event id alone decides duplicates, and each event is recorded with its time", `${ORD} db.exec('CREATE TABLE processed_events(event_id TEXT PRIMARY KEY, at INTEGER NOT NULL)'); db.exec("INSERT INTO orders(id, total_cents, created_at, updated_at) VALUES ('a', 1, 0, 0), ('b', 1, 0, 0)"); assert.equal(mod.handlePaymentWebhook(db, { eventId: 'x', orderId: 'a', at: 3 }), 'paid'); assert.equal(mod.handlePaymentWebhook(db, { eventId: 'x', orderId: 'b', at: 4 }), 'duplicate'); assert.equal(db.prepare("SELECT status FROM orders WHERE id = 'b'").get().status, 'pending'); assert.equal(mod.handlePaymentWebhook(db, { eventId: 'y', orderId: 'b', at: 8 }), 'paid'); assert.deepStrictEqual(plain(db.prepare('SELECT event_id, at FROM processed_events ORDER BY event_id').all()), [{ event_id: 'x', at: 3 }, { event_id: 'y', at: 8 }]); assert.deepStrictEqual(plain(db.prepare('SELECT order_id, from_status, to_status, at FROM order_events ORDER BY id').all()), [{ order_id: 'a', from_status: 'pending', to_status: 'paid', at: 3 }, { order_id: 'b', from_status: 'pending', to_status: 'paid', at: 8 }]);`),
      ],
      hints: ['Check processed_events first.', 'Record the event id in the same transaction as the status change.', 'A throw must roll back, leaving the event unrecorded.'],
      skills: ['idempotency', 'sql-transactions'],
      explanation:
        'Provider webhooks are at-least-once, exactly like the outbox relay in System Design Fundamentals, so the receiver must dedupe by event id in the same transaction as its effect. The race with the expiry job is real: money can arrive for an order that was already cancelled, and the honest response is to flag a refund rather than silently resurrect the order.',
    }),
    writtenEx({
      slug: 'review-checkout-pr',
      title: 'Design review: flash-sale checkout PR',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'consistency'],
      prompt: code`
        A PR adds checkout for next week's flash sale (expected 300 stock writes per second on 20 SKUs):

        \`\`\`js
        app.post('/checkout', async (req, res) => {
          for (const item of req.body.items) {
            const p = await db.get('SELECT stock FROM products WHERE sku = ?', item.sku);
            if (p.stock < item.qty) return res.status(409).json({ error: 'out of stock' });
          }
          const orderId = await db.insert('orders', { status: 'paid', total: req.body.total });
          for (const item of req.body.items) {
            const p = await db.get('SELECT stock FROM products WHERE sku = ?', item.sku);
            await db.run('UPDATE products SET stock = ? WHERE sku = ?', p.stock - item.qty, item.sku);
          }
          await chargeCard(req.body.cardToken, req.body.total);
          res.json({ orderId });
        });
        \`\`\`

        The mobile app retries on timeout and users double-tap the Buy button. Write a review: list the defects with a concrete failure scenario for each, and describe the design you would accept.
      `,
      starter: 'Defects:\n\nAccepted design:\n\nTests I would require:\n',
      solution: code`
        Defects:
        1. Check-then-act: the stock check and the write are separate statements with no transaction. Two buyers of the last unit both pass the check. Use UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ? and check changes, plus CHECK(stock >= 0).
        2. Absolute writes (SET stock = <value computed in JS>): two concurrent requests read 10, both write 9, and one sale disappears (lost update) - the counter is wrong even without overselling.
        3. No transaction across lines: if the third UPDATE fails or the process crashes, the order exists with only some stock taken. All lines must be reserved in one transaction, with lines merged and sorted by SKU for a consistent lock order.
        4. The total comes from the client. Price every line from the products table in integer cents and snapshot the price on order_lines.
        5. The order is inserted as 'paid' before the card is charged; if chargeCard fails the order stays paid and stock is gone. Orders start 'pending' and move to 'paid' only through a transition table with compare-and-set, ideally driven by the provider's webhook.
        6. Retries and double taps create duplicate orders and duplicate charges. Require an idempotency key per checkout (stored with the order in the same transaction, replayed on retry) and pass it to the payment provider.
        7. No reservation/expiry: stock is taken permanently at checkout even if payment never completes. Reserve with expires_at, sweep expired reservations, and refuse checkout of expired carts.
        Accepted design: POST /carts/:id/checkout with Idempotency-Key -> one transaction: verify unexpired reservations, insert pending order + lines with server prices, delete reservations, store the idempotency key -> charge with the provider using the same key -> webhook handler (deduped by event id) moves pending -> paid; expiry job cancels unpaid orders and restocks; a cancelled order that later receives a payment is flagged for refund.
        Tests: two concurrent buyers of the last unit (exactly one succeeds); a failure on line 3 leaves stock unchanged; a retried request returns the same order; a forged total is ignored; an expired cart cannot check out; ship after cancel is rejected.
      `,
      rubric: rubric([
        ['atomic-decrement', 'Identifies check-then-act and absolute writes, and requires a conditional UPDATE (plus a CHECK constraint) with a concrete two-buyer scenario.'],
        ['transaction', 'Requires all lines in one transaction (merged, consistently ordered) so a mid-cart failure leaves no partial state.'],
        ['server-prices', 'Rejects the client-supplied total and prices from the catalog in integer cents with snapshots.'],
        ['state-machine', 'Orders start pending and move to paid only after payment, via guarded transitions.'],
        ['idempotency', 'Handles retries and double taps with an idempotency key stored atomically with the order and reused with the payment provider.'],
        ['tests', 'Names concrete tests for concurrency, rollback, replay and expiry.'],
      ]),
      hints: ['Run two copies of the handler concurrently for the last unit.', 'What happens when chargeCard throws?'],
      explanation:
        'Every defect in this PR maps to an exercise in this module: conditional decrements, all-or-nothing cart reservation, server-side pricing, the order state machine, idempotent webhook handling and cart expiry. A good review ties each defect to a failure a customer would actually see.',
    }),
  ],
);

export default module_(M, 'Case study: e-commerce inventory and orders', [inventory, lifecycle]);
