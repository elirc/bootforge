import { lesson, quiz } from '../_lib.mjs';
import { scriptEx, SHOP_SEED, SHOP_MD } from './_sql.mjs';

const SUBSCRIBERS_SEED = `
CREATE TABLE subscribers (id INTEGER PRIMARY KEY, email TEXT NOT NULL, plan TEXT NOT NULL);
INSERT INTO subscribers (id, email, plan) VALUES
  (1, 'ada@example.com',   'pro'),
  (2, 'grace@example.com', 'free');
`.trim();

const SUBSCRIPTIONS_SEED = `
CREATE TABLE subscriptions (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, status TEXT NOT NULL);
INSERT INTO subscriptions (id, user_id, status) VALUES
  (1, 1, 'cancelled'),
  (2, 1, 'active'),
  (3, 2, 'cancelled'),
  (4, 2, 'cancelled');
`.trim();

export default lesson(
  'indexes',
  'Indexes: Speed with a Price Tag',
  `
## Why the database reads a million rows to find one

Without an index, \`WHERE email = ?\` is a **full table scan** — every row examined. An index is a sorted side-structure (a B-tree) over chosen columns, letting the engine jump straight to matches:

\`\`\`sql
CREATE INDEX ix_orders_customer ON orders (customer_id);
\`\`\`

Line by line: \`CREATE INDEX\` builds and maintains the structure from now on; \`ix_orders_customer\` is your name for it (a convention like \`ix_<table>_<cols>\` keeps schemas legible); \`ON orders (customer_id)\` says which table and column are sorted. Afterwards, \`WHERE customer_id = 7\` finds its rows in a handful of page reads, and so does the join \`ON o.customer_id = c.id\` — **foreign-key columns are the first thing you index**, because every join walks them.

A **composite** index \`ON (a, b)\` is sorted by \`a\` first, then \`b\` within equal \`a\` — like a phone book sorted by last name, then first. It serves \`WHERE a = ?\` and \`WHERE a = ? AND b = ?\`, but **not** \`WHERE b = ?\` alone (the leftmost-prefix rule: you cannot look up a phone book by first name). A **UNIQUE index** is simultaneously a constraint and a lookup structure. A **partial index** (\`... WHERE status = 'pending'\`) indexes only the rows a hot query touches.

The price: every INSERT/UPDATE/DELETE must also update every index on the table, and each index costs disk. Indexes are bought with write speed.

### Common mistakes

- Indexing every column "to be safe" — writes crawl, and the planner uses one index per table access anyway.
- Expecting \`(a, b)\` to accelerate \`WHERE b = ?\`.
- Benchmarking on 50 dev rows and concluding indexes do nothing — scans beat indexes on tiny tables; the gap appears with scale.
`,
  [
    quiz({
      slug: 'quiz-what-indexes-cost',
      prompt: 'What does an index speed up, and what does it slow down?',
      options: [
        'Speeds up lookups, range scans, and joins on its columns; slows down every write to the table, which must now maintain the index too',
        'Speeds up everything with no downside',
        'Speeds up writes; reads are unaffected',
        'Only speeds up ORDER BY, nothing else',
      ],
      answer: 0,
      skills: ['schema-design'],
      explanation:
        'Reads on the indexed columns drop from scan-everything to tree-descent; the engine can also satisfy matching ORDER BY from the index\'s sort order. The bill arrives at write time — INSERT, UPDATE of indexed columns, and DELETE each maintain every index — which is why tables taking heavy writes carry few, deliberate indexes.',
    }),
    quiz({
      slug: 'quiz-leftmost-prefix',
      prompt: 'You have `CREATE INDEX ix ON logs (app_id, created_at)`. Which WHERE clauses can use it?',
      options: [
        '`WHERE app_id = ?` and `WHERE app_id = ? AND created_at > ?` — but not `WHERE created_at > ?` alone',
        'All three equally',
        'Only the exact two-column equality `WHERE app_id = ? AND created_at = ?`, never a range and never a single-column prefix',
        'Only `WHERE created_at > ?`',
      ],
      answer: 0,
      skills: ['schema-design'],
      explanation:
        'The index is sorted by app_id first; created_at order only exists *within* one app_id. A query fixing app_id can descend the tree (and then range-scan created_at); a query fixing only created_at faces values scattered across all app_ids — the phone book problem of searching by first name. Column order in composite indexes is a design decision, not a style choice.',
    }),
    quiz({
      slug: 'quiz-fk-indexing',
      prompt: 'Why are foreign-key columns (like `orders.customer_id`) the classic first candidates for an index?',
      options: [
        'Every join between the tables matches rows through that column, and parent-side deletes must find child rows there too — both become scans without it',
        'SQLite requires an index on every REFERENCES column or it errors',
        'Foreign keys are stored as text and need indexes to compare',
        'They are not — primary keys need indexes, foreign keys never do',
      ],
      answer: 0,
      skills: ['schema-design'],
      explanation:
        'The parent\'s primary key is indexed automatically, but the child\'s referencing column is not. Yet that column is exactly what `ON o.customer_id = c.id` probes once per customer, and what ON DELETE enforcement searches when a parent dies. SQLite will not force you — it will just scan, quietly, on every join.',
    }),
    quiz({
      slug: 'quiz-tiny-table',
      prompt: 'On a 40-row lookup table, `EXPLAIN QUERY PLAN` shows a full scan despite your new index. Is something broken?',
      options: [
        'No — reading 40 rows is a page or two, and the planner rightly judges a scan cheaper than walking an index',
        'Yes — SQLite needs `ANALYZE` to be run after every single insert, or the planner ignores the new index forever',
        'Yes — the index must be declared UNIQUE to ever be used',
        'No — but only because 40 is below SQLite\'s hard-coded 64-row limit',
      ],
      answer: 0,
      skills: ['schema-design'],
      explanation:
        'Index lookups have fixed overhead; scans cost proportional to size. For tiny tables the scan wins and the planner knows it. This is also why dev-database benchmarks mislead: the crossover appears at production scale. Judge indexes by the query plan on realistic data volumes, not by whether the feature "activates".',
    }),
    quiz({
      slug: 'quiz-unique-index',
      prompt: 'What does `CREATE UNIQUE INDEX ux_users_email ON users (email)` give you that a plain index does not?',
      options: [
        'The same lookup speed plus an enforced rule: any write that creates a duplicate email now throws',
        'Faster reads than a plain index',
        'Automatic NULL rejection on the column, as if email had also been declared NOT NULL in the table',
        'Nothing — UNIQUE is documentation only',
      ],
      answer: 0,
      skills: ['schema-design', 'data-integrity'],
      explanation:
        'Structurally the two indexes are the same tree; UNIQUE adds a rule checked at write time, making the index a constraint. This is in fact how UNIQUE column constraints are implemented under the hood. (NULLs are still allowed — in SQL, NULL ≠ NULL, so multiple NULLs coexist in a unique index.)',
    }),
    scriptEx({
      slug: 'index-fk-column',
      title: 'Index the join column',
      prompt: `The shop's most common query joins orders to customers through \`orders.customer_id\`. Export \`migration\` containing a single statement: create an index named exactly \`ix_orders_customer\` on \`orders (customer_id)\`.\n\n${SHOP_MD}`,
      seed: SHOP_SEED,
      solutionSql: 'CREATE INDEX ix_orders_customer ON orders (customer_id);',
      probes: [
        {
          name: 'ix_orders_customer exists and covers exactly (customer_id)',
          code: `
const cols = db.prepare("SELECT name FROM pragma_index_info('ix_orders_customer') ORDER BY seqno").all().map((r) => r.name);
assert.deepStrictEqual(cols, ['customer_id'], "expected an index named ix_orders_customer on exactly (customer_id)");
`,
        },
        {
          name: 'the data is untouched and the join still answers correctly',
          code: `
const n = db.prepare('SELECT COUNT(*) AS n FROM orders o JOIN customers c ON c.id = o.customer_id').get().n;
assert.equal(n, 6, 'creating an index must not change any rows');
`,
        },
        {
          name: 'a lookup by customer_id now searches the index instead of scanning orders',
          code: `
const plan = db.prepare('EXPLAIN QUERY PLAN SELECT id FROM orders WHERE customer_id = 1').all().map((r) => r.detail).join(' | ');
assert.match(plan, /SEARCH orders USING (COVERING )?INDEX ix_orders_customer/, 'the planner should use ix_orders_customer; plan: ' + plan);
db.prepare("INSERT INTO orders (id, customer_id, placed_at, status) VALUES (7, 1, '2024-03-01', 'pending')").run();
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders WHERE customer_id = 1').get().n, 4, 'a plain index allows many orders per customer');
`,
        },
      ],
      difficulty: 2,
      hints: ['An index is a separate named object you create on a table and a column list; it does not change the table itself.', 'CREATE INDEX <name> ON <table> (<column>);'],
      explanation:
        'One statement, no data movement — the index is pure acceleration structure. The probes introspect it through pragma_index_info, the same way a DBA would verify a migration landed. With it, every orders-per-customer query and FK check stops scanning all orders.',
      skills: ['schema-design'],
    }),
    scriptEx({
      slug: 'index-composite',
      title: 'Composite index, column order matters',
      prompt: `The hottest query is "items of one order, by product": \`WHERE order_id = ? AND product_id = ?\`, plus frequent \`WHERE order_id = ?\` alone. Export \`migration\` creating an index named exactly \`ix_items_order_product\` on \`order_items (order_id, product_id)\` — in that order, so the leftmost prefix serves the order_id-only query too.\n\n${SHOP_MD}`,
      seed: SHOP_SEED,
      solutionSql: 'CREATE INDEX ix_items_order_product ON order_items (order_id, product_id);',
      probes: [
        {
          name: 'the index exists with columns in the required order',
          code: `
const cols = db.prepare("SELECT name FROM pragma_index_info('ix_items_order_product') ORDER BY seqno").all().map((r) => r.name);
assert.deepStrictEqual(cols, ['order_id', 'product_id'], 'column order inside a composite index is significant — order_id must come first');
`,
        },
        {
          name: 'the order_id-only lookup searches the index through its leftmost column',
          code: `
const plan = db.prepare('EXPLAIN QUERY PLAN SELECT id FROM order_items WHERE order_id = 3').all().map((r) => r.detail).join(' | ');
assert.match(plan, /SEARCH order_items USING (COVERING )?INDEX ix_items_order_product \\(order_id=\\?\\)/, 'with order_id first, WHERE order_id = ? can search the index; plan: ' + plan);
`,
        },
        {
          name: 'item data is untouched and a repeated product line still inserts',
          code: `
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM order_items').get().n, 9, 'creating an index must not change any rows');
db.prepare('INSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 1, 1, 1)').run();
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM order_items WHERE order_id = 1 AND product_id = 1').get().n, 2, 'this is a lookup index, not a UNIQUE rule');
`,
        },
      ],
      difficulty: 2,
      hints: [
        'Both queries filter on order_id, and an index can only be searched from its first column onward.',
        'CREATE INDEX ix_items_order_product ON order_items (order_id, product_id); — the parenthesized list order is the sort order.',
      ],
      explanation:
        'Because the index sorts by order_id first, it serves both the two-column lookup and the order_id-only one (leftmost prefix); flipped, it would serve product_id queries instead and the order_id-only query would scan. One composite index chosen well replaces two single-column ones for this workload.',
      skills: ['schema-design'],
    }),
    scriptEx({
      slug: 'unique-index-email',
      title: 'Retrofit uniqueness',
      prompt: `The \`subscribers\` table shipped without a uniqueness rule on \`email\`, and the app has been trusted to never duplicate — time to make the database enforce it. Export \`migration\` creating a UNIQUE index named exactly \`ux_subscribers_email\` on \`subscribers (email)\`.\n\nTable \`subscribers\` — \`id INTEGER PRIMARY KEY, email TEXT NOT NULL, plan TEXT NOT NULL\` (seeded with ids 1–2: ada@example.com/pro, grace@example.com/free).`,
      seed: SUBSCRIBERS_SEED,
      solutionSql: 'CREATE UNIQUE INDEX ux_subscribers_email ON subscribers (email);',
      probes: [
        {
          name: 'duplicate emails now throw a UNIQUE error',
          code: `
assert.throws(() => db.prepare("INSERT INTO subscribers (email, plan) VALUES ('ada@example.com', 'free')").run(), /UNIQUE/, 'the unique index must reject a duplicate email');
`,
        },
        {
          name: 'new distinct emails still insert, and the index is flagged unique',
          code: `
db.prepare("INSERT INTO subscribers (email, plan) VALUES ('linus@example.com', 'pro')").run();
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM subscribers').get().n, 3);
const idx = db.prepare("SELECT * FROM pragma_index_list('subscribers') WHERE name = 'ux_subscribers_email'").get();
assert.ok(idx, 'expected an index named ux_subscribers_email');
assert.equal(idx.unique, 1, 'the index must be created with UNIQUE');
`,
        },
      ],
      difficulty: 2,
      hints: [
        'CREATE UNIQUE INDEX — one keyword turns a lookup structure into a constraint.',
        'This works precisely because the existing rows have no duplicates; on dirty data the CREATE itself would fail, forcing a cleanup first.',
      ],
      explanation:
        'Adding UNIQUE to an existing table is done with a unique index — SQLite cannot ALTER a constraint in. The creation validates all existing rows (it would refuse on dirty data, a feature: migrations should fail loudly), and from then on duplicates die at write time. The pragma probe shows the constraint and the index are literally the same object.',
      skills: ['schema-design', 'data-integrity'],
    }),
    scriptEx({
      slug: 'partial-index-pending',
      title: 'Challenge: partial index',
      prompt: `The dashboard polls \`SELECT ... FROM orders WHERE status = 'pending' ORDER BY placed_at\` constantly, but pending orders are a sliver of an ever-growing table. Export \`migration\` creating a **partial index** named exactly \`ix_orders_pending\` on \`orders (placed_at)\` restricted with \`WHERE status = 'pending'\` — indexing only the rows that query touches.\n\n${SHOP_MD}`,
      seed: SHOP_SEED,
      solutionSql: "CREATE INDEX ix_orders_pending ON orders (placed_at) WHERE status = 'pending';",
      probes: [
        {
          name: 'ix_orders_pending exists, covers (placed_at), and is partial',
          code: `
const idx = db.prepare("SELECT * FROM pragma_index_list('orders') WHERE name = 'ix_orders_pending'").get();
assert.ok(idx, 'expected an index named ix_orders_pending on the orders table');
assert.equal(idx.partial, 1, 'the index must carry a WHERE clause (a partial index)');
const cols = db.prepare("SELECT name FROM pragma_index_info('ix_orders_pending') ORDER BY seqno").all().map((r) => r.name);
assert.deepStrictEqual(cols, ['placed_at']);
`,
        },
        {
          name: 'order data is unchanged',
          code: `
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 6);
`,
        },
        {
          name: 'the pending dashboard query uses the index and other statuses do not',
          code: `
const plan = (q) => db.prepare('EXPLAIN QUERY PLAN ' + q).all().map((r) => r.detail).join(' | ');
const pending = plan("SELECT id FROM orders WHERE status = 'pending' ORDER BY placed_at");
assert.match(pending, /ix_orders_pending/, "the index condition must be exactly status = 'pending' so the dashboard query can use it; plan: " + pending);
const shipped = plan("SELECT id FROM orders WHERE status = 'shipped' ORDER BY placed_at");
assert.doesNotMatch(shipped, /ix_orders_pending/, 'only pending rows belong in this index; plan: ' + shipped);
`,
        },
      ],
      difficulty: 3,
      hints: [
        'A partial index is an ordinary CREATE INDEX with a WHERE clause at the end.',
        "CREATE INDEX ix_orders_pending ON orders (placed_at) WHERE status = 'pending';",
      ],
      explanation:
        "The WHERE clause shrinks the index to just pending rows, so it stays tiny no matter how large the shipped-order history grows, and maintenance costs fall on exactly the rows that change status. The planner applies it when a query's own WHERE implies the index's condition — a precision tool for hot queries over cold tables. pragma_index_list reports it with partial = 1.",
      skills: ['schema-design'],
    }),
    scriptEx({
      slug: 'partial-unique-active-subscription',
      reviewOf: 'sql-advanced/schema-integrity/indexes/partial-index-pending',
      title: 'One active subscription per user',
      prompt: `Billing has a rule: a user may have **any number of cancelled** subscriptions but **at most one active** one. A plain UNIQUE on \`user_id\` is wrong, because it would also forbid the cancelled history. Export \`migration\` creating a **partial unique index** named exactly \`ux_subscriptions_one_active\` on \`subscriptions (user_id)\` that only covers rows \`WHERE status = 'active'\`.\n\nTable \`subscriptions\` — \`id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, status TEXT NOT NULL\` (seeded: user 1 has one cancelled and one active subscription; user 2 has two cancelled).`,
      seed: SUBSCRIPTIONS_SEED,
      solutionSql: "CREATE UNIQUE INDEX ux_subscriptions_one_active ON subscriptions (user_id) WHERE status = 'active';",
      probes: [
        {
          name: 'a second active subscription for user 1 throws a UNIQUE error',
          code: `
assert.throws(() => db.prepare("INSERT INTO subscriptions (user_id, status) VALUES (1, 'active')").run(), /UNIQUE/, 'user 1 already has an active subscription');
`,
        },
        {
          name: 'cancelled rows stay unrestricted, and a user with no active row may activate once',
          code: `
db.prepare("INSERT INTO subscriptions (user_id, status) VALUES (1, 'cancelled')").run();
db.prepare("INSERT INTO subscriptions (user_id, status) VALUES (2, 'active')").run();
assert.throws(() => db.prepare("INSERT INTO subscriptions (user_id, status) VALUES (2, 'active')").run(), /UNIQUE/, 'the second active row for user 2 must be rejected');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM subscriptions').get().n, 6);
`,
        },
        {
          name: 'cancelling the active row frees the slot for a new active one',
          code: `
db.prepare("UPDATE subscriptions SET status = 'cancelled' WHERE id = 2").run();
db.prepare("INSERT INTO subscriptions (user_id, status) VALUES (1, 'active')").run();
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM subscriptions WHERE user_id = 1 AND status = 'active'").get().n, 1);
`,
        },
        {
          name: 'the index is named correctly, unique, partial, and covers (user_id)',
          code: `
const idx = db.prepare("SELECT * FROM pragma_index_list('subscriptions') WHERE name = 'ux_subscriptions_one_active'").get();
assert.ok(idx, 'expected an index named ux_subscriptions_one_active');
assert.equal(idx.unique, 1, 'the index must be UNIQUE');
assert.equal(idx.partial, 1, 'the index must carry a WHERE clause');
const cols = db.prepare("SELECT name FROM pragma_index_info('ux_subscriptions_one_active') ORDER BY seqno").all().map((r) => r.name);
assert.deepStrictEqual(cols, ['user_id']);
`,
        },
      ],
      difficulty: 2,
      hints: [
        'Combine the two index features you have seen: UNIQUE (a constraint) and a trailing WHERE (a partial index).',
        "CREATE UNIQUE INDEX <name> ON subscriptions (user_id) WHERE status = 'active';",
      ],
      explanation:
        "The WHERE clause decides which rows the index contains, and UNIQUE applies only to those rows. Cancelled subscriptions never enter the index, so they can repeat freely, while two active rows for one user collide inside it. In the pending-orders challenge the partial index was for speed; here the same tool enforces a conditional business rule that a plain UNIQUE constraint cannot express.",
      skills: ['schema-design', 'data-integrity'],
    }),
  ]
);
