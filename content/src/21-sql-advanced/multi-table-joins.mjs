import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, SHOP_SEED, SHOP_MD } from './_sql.mjs';

export default lesson(
  'multi-table-joins',
  'Joins Across Three and Four Tables',
  `
## The full shape of a normalized schema

Real schemas rarely stop at two tables. An online shop needs four just to answer "what did Ada buy?": \`customers\`, \`orders\`, \`order_items\`, \`products\`. Joins chain left to right, each ON clause following one foreign key:

\`\`\`sql
SELECT o.id AS order_id, SUM(oi.qty * p.price_cents) AS total_cents
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
JOIN products p     ON p.id = oi.product_id
GROUP BY o.id
ORDER BY o.id;
\`\`\`

Walking through it line by line: \`FROM orders o\` starts with one row per order. \`JOIN order_items oi ON oi.order_id = o.id\` **fans out** — an order with three items now occupies three rows. \`JOIN products p ON p.id = oi.product_id\` fans *in*: each item matches exactly one product, so the row count stays put but every row gains a price. \`oi.qty * p.price_cents\` multiplies columns from two different tables — after the join they live on the same row, so this is ordinary arithmetic. Finally \`GROUP BY o.id\` folds each order's item rows back into one row with its total.

That fan-out is the thing to respect. After joining through a one-to-many relationship, **row counts mean "items", not "orders"** — \`COUNT(*)\` counts the multiplied rows, and summing an order-level column (like a shipping fee) would add it once per item. When you need to count the *parent* side after a fan-out, reach for \`COUNT(DISTINCT o.id)\`.

### Common mistakes

- Counting or summing after a fan-out without thinking about which grain the number should be on.
- Joining two tables that have no direct key path and hoping — always walk the foreign keys: customers → orders → order_items → products.
- Forgetting an ON clause in a chain: one missing condition cross-products the whole pipeline.
`,
  [
    quiz({
      slug: 'quiz-fanout',
      prompt:
        'An order has 3 rows in `order_items`. After `orders o JOIN order_items oi ON oi.order_id = o.id`, how many result rows does that order occupy?',
      options: [
        '3 — one per matching item; the one-to-many join fans the order out',
        '1 — joins never change row counts',
        '4 — the order row itself, plus one more row for each of its three items',
        '0 — orders without a WHERE clause are dropped',
      ],
      answer: 0,
      skills: ['sql-joins'],
      explanation:
        'A join emits one row per matching pair. One order × three items = three combined rows, each repeating the order columns next to a different item. That multiplication is what makes per-item arithmetic possible — and what makes naive COUNT(*) misleading afterwards.',
    }),
    quiz({
      slug: 'quiz-double-count',
      prompt:
        'You join `orders` to `order_items` and run `COUNT(*)`. You wanted the number of orders, but you get a bigger number. What is the correct fix?',
      options: [
        'COUNT(DISTINCT o.id) — the join repeated each order once per item, so count distinct order keys',
        'Switch to a LEFT JOIN, which keeps exactly one row per order and so can never inflate the count',
        'Move the join condition into WHERE',
        'Use SUM(1) instead of COUNT(*)',
      ],
      answer: 0,
      skills: ['sql-joins'],
      explanation:
        'After the fan-out, COUNT(*) counts item rows. COUNT(DISTINCT o.id) collapses the duplicates back to one per order. LEFT vs INNER changes which rows survive, not how many copies a matched parent gets, and WHERE vs ON placement does not undo multiplication either.',
    }),
    ...variants(
      [
        {
          slug: 'items-resolved',
          title: 'Line items with product names',
          task: 'Export `query` returning every order item as `order_id`, the product name as `product`, and `qty` — join order_items to products — ordered by item `id`.',
          sql: 'SELECT oi.order_id, p.name AS product, oi.qty FROM order_items oi JOIN products p ON p.id = oi.product_id ORDER BY oi.id',
          hint: 'order_items carries product_id; JOIN products ON p.id = oi.product_id resolves it to a name.',
          nudge: "Start FROM order_items: each item row needs one more table to turn its product_id into a name.",
          extra: [
            { name: "a renamed product shows its new name", sql: "UPDATE products SET name = 'Trackball' WHERE id = 2;" },
            { name: "a late item for order 1 sorts by item id, not order id", sql: "INSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 1, 6, 3);" },
          ],
          why: 'order_items stores only foreign keys; the join swaps the opaque product_id for a human-readable name. Nine item rows in, nine resolved rows out — a one-to-one match in this direction, so no fan-out happens.',
        },
        {
          slug: 'line-totals',
          title: 'Per-line totals',
          task: 'Export `query` returning each order item as `item_id` (the item\'s `id`), product name as `product`, and `line_total_cents` = `qty * price_cents`, ordered by `item_id`.',
          sql: 'SELECT oi.id AS item_id, p.name AS product, oi.qty * p.price_cents AS line_total_cents FROM order_items oi JOIN products p ON p.id = oi.product_id ORDER BY item_id',
          hint: 'qty lives on order_items, price_cents on products — after the join both sit on the same row.',
          nudge: "The two factors of the line total live in different tables, so a join has to bring them together first.",
          extra: [
            { name: "a price change flows into every line", sql: "UPDATE products SET price_cents = 2500 WHERE id = 2;" },
            { name: "a new line multiplies its own qty", sql: "INSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 2, 4, 3);" },
          ],
          why: 'The multiplication crosses table boundaries: qty comes from order_items, price_cents from products, and the join is what puts them on one row so `*` can see both. This per-line total is the atom every revenue number in the course is built from.',
        },
        {
          slug: 'four-table-flat',
          title: 'The fully-resolved view',
          task: 'Export `query` returning one row per order item with the customer name as `customer`, the order `id` as `order_id`, the product name as `product`, and `qty` — all four tables joined — ordered by `order_id`, then item `id`.',
          sql: 'SELECT c.name AS customer, o.id AS order_id, p.name AS product, oi.qty FROM orders o JOIN customers c ON c.id = o.customer_id JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id ORDER BY o.id, oi.id',
          hint: 'Chain three JOINs off orders: customers (via customer_id), order_items (via order_id), products (via oi.product_id).',
          nudge: "Follow each foreign key once: one JOIN per arrow in customers <- orders <- order_items -> products.",
          extra: [
            { name: "a new item in order 1 sorts inside order 1", sql: "INSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 1, 6, 4);" },
            { name: "an order moved to another customer shows that customer", sql: "UPDATE orders SET customer_id = 4 WHERE id = 5;" },
          ],
          why: 'This denormalizes the whole schema back into the spreadsheet a human would recognize: each of the 9 item rows carries its customer, order, and product. Every ON clause walks exactly one foreign key — that discipline is what keeps four-table joins from becoming guesswork.',
        },
        {
          slug: 'order-totals',
          title: 'Order totals',
          task: 'Export `query` returning each order\'s `id` as `order_id` and `total_cents` — the sum of `qty * price_cents` over its items — ordered by `order_id`.',
          sql: 'SELECT o.id AS order_id, SUM(oi.qty * p.price_cents) AS total_cents FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id GROUP BY o.id ORDER BY order_id',
          hint: 'Join orders → order_items → products, then GROUP BY o.id and SUM the line totals.',
          nudge: "Compute a total per item row first, then fold the rows of each order into one.",
          extra: [
            { name: "a second line on order 5 adds to its total", sql: "INSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 5, 4, 2);" },
            { name: "qty multiplies the price", sql: "UPDATE order_items SET qty = 3 WHERE id = 3;" },
          ],
          why: 'Fan out, compute, fold back: the join multiplies each order by its items, the SUM per group collapses them again. Order 1 becomes 1×4999 + 2×1999 = 8997. Notice the orders table itself stores no total — it is derived, so it can never go stale.',
        },
        {
          slug: 'customer-shipped-spend',
          title: 'Spend per customer (shipped only)',
          task: "Export `query` returning each customer's `name` and `spent_cents` — the sum of `qty * price_cents` across their **shipped** orders — ordered by `name`. Customers with no shipped orders are absent.",
          sql: "SELECT c.name, SUM(oi.qty * p.price_cents) AS spent_cents FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.status = 'shipped' GROUP BY c.id ORDER BY c.name",
          hint: "Four tables, WHERE o.status = 'shipped' before grouping, GROUP BY c.id.",
          why: "WHERE prunes pending and cancelled orders before the grouping, so Grace's pending order 3 contributes nothing: Ada 21996, Grace 1999, Linus 6494. Grouping by c.id (not c.name) is the safe habit — two customers could share a name.",
        },
        {
          slug: 'category-revenue',
          title: 'Revenue per category',
          task: "Export `query` returning each product `category` with `revenue_cents` — the sum of `qty * price_cents` over items belonging to **non-cancelled** orders — ordered by `category`.",
          sql: "SELECT p.category, SUM(oi.qty * p.price_cents) AS revenue_cents FROM order_items oi JOIN products p ON p.id = oi.product_id JOIN orders o ON o.id = oi.order_id WHERE o.status <> 'cancelled' GROUP BY p.category ORDER BY p.category",
          hint: 'Start FROM order_items (the money grain), join out to products for category/price and to orders for status.',
          nudge: "The quantities, the prices and the status sit in three different tables; join all three before grouping.",
          extra: [
            { name: "a newly cancelled order drops out", sql: "UPDATE orders SET status = 'cancelled' WHERE id = 3;" },
            { name: "a new furniture line adds to its category", sql: "INSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 2, 4, 1);" },
          ],
          why: "You can start the join chain from any table — starting at order_items is natural because that is where the quantities live. The orders join exists only to supply the status filter: the cancelled desk order (6) is excluded, leaving electronics 17994, furniture 12999, office 4485.",
        },
        {
          slug: 'buyers-per-product',
          title: 'Distinct buyers per product',
          task: 'Export `query` returning each **ordered** product\'s `name` and `buyers` — how many distinct customers have ever ordered it (any status) — ordered by product `id`.',
          sql: 'SELECT p.name, COUNT(DISTINCT o.customer_id) AS buyers FROM products p JOIN order_items oi ON oi.product_id = p.id JOIN orders o ON o.id = oi.order_id GROUP BY p.id ORDER BY p.id',
          hint: 'Grace bought the Mouse twice — plain COUNT would say 3 buyers. DISTINCT the customer ids.',
          nudge: "After the join each row is an order item, so count customers, not rows.",
          extra: [
            { name: "a product bought for the first time appears", sql: "INSERT INTO orders (id, customer_id, placed_at, status) VALUES (7, 4, '2024-03-01', 'pending'); INSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 7, 6, 1);" },
            { name: "one customer buying twice still counts once", sql: "INSERT INTO orders (id, customer_id, placed_at, status) VALUES (7, 3, '2024-03-02', 'shipped'); INSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 7, 2, 1), (11, 4, 2, 3);" },
          ],
          why: 'The Mouse appears in three orders but two belong to Grace, so COUNT(DISTINCT o.customer_id) reports 2 while COUNT(*) would report 3. After any fan-out, DISTINCT inside the aggregate is how you count entities instead of rows.',
        },
        {
          slug: 'electronics-buyers',
          title: 'Who buys electronics?',
          task: "Export `query` returning the **distinct** `name`s of customers who have ordered at least one product in the `'electronics'` category, ordered by `name`.",
          sql: "SELECT DISTINCT c.name FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE p.category = 'electronics' ORDER BY c.name",
          hint: 'Join all four tables, filter on p.category, DISTINCT the names.',
          nudge: "The category is on products and the name is on customers, so the query walks all four tables.",
          extra: [
            { name: "a customer whose only electronics item is gone drops out", sql: "DELETE FROM order_items WHERE product_id = 1;" },
            { name: "any status counts, even cancelled", sql: "INSERT INTO orders (id, customer_id, placed_at, status) VALUES (7, 4, '2024-03-01', 'cancelled'); INSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 7, 2, 1);" },
          ],
          why: 'The filter lives four joins away from the customer — that is normal. Ada and Linus bought keyboards, Grace bought mice; DISTINCT collapses Ada\'s two qualifying orders into one row. "Find X related to Y through a chain" is the everyday shape of segment queries.',
        },
        {
          slug: 'city-revenue',
          title: 'Revenue by city',
          task: "Export `query` returning each customer `city` and `revenue_cents` — the sum of `qty * price_cents` over **shipped** orders placed by customers in that city — ordered by `city`.",
          sql: "SELECT c.city, SUM(oi.qty * p.price_cents) AS revenue_cents FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.status = 'shipped' GROUP BY c.city ORDER BY c.city",
          hint: 'Same four-table chain as spend-per-customer; just group by c.city instead.',
          nudge: "The report has one row per city, so the city is what you group by.",
          extra: [
            { name: "two customers in one city share a row", sql: "UPDATE customers SET city = 'London' WHERE id = 3;" },
            { name: "a newly shipped order counts", sql: "UPDATE orders SET status = 'shipped' WHERE id = 3;" },
          ],
          why: 'Changing one GROUP BY column re-aims the whole report: Helsinki 6494, London 21996, New York 1999. The join pipeline is reusable infrastructure — grouping decides the question, the joins just assemble the row.',
        },
        {
          slug: 'items-per-order-including-empty',
          reviewOf: 'sql-advanced/joins-mastery/multi-table-joins/challenge-spend-including-zero',
          title: 'Line counts, cancelled included',
          task: 'Export `query` returning every order\'s `id` as `order_id`, its `status`, and `lines` — how many item rows it has — ordered by `order_id`. Every order must appear, including order 7: a draft with no items yet, which must show `lines = 0`.',
          // The extra empty order makes an INNER JOIN (which drops it) fail.
          seed: `${SHOP_SEED}\nINSERT INTO orders (id, customer_id, placed_at, status) VALUES (7, 2, '2024-03-01', 'draft');`,
          sql: 'SELECT o.id AS order_id, o.status, COUNT(oi.id) AS lines FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id GROUP BY o.id ORDER BY order_id',
          hint: 'An INNER JOIN drops order 7 entirely. LEFT JOIN keeps it, and COUNT(oi.id) counts its missing items as 0.',
          nudge: "Every order must survive the join, even one with no items, so think about which join keeps it.",
          extra: [
            { name: "a second empty order also shows 0", sql: "INSERT INTO orders (id, customer_id, placed_at, status) VALUES (8, 4, '2024-03-02', 'draft');" },
            { name: "an order whose items were deleted shows 0", sql: "DELETE FROM order_items WHERE order_id = 1;" },
          ],
          why: 'The LEFT JOIN + COUNT(child.id) idiom from the joins course, applied inside a bigger schema: the empty draft order still shows up with 0 instead of vanishing. COUNT(*) would wrongly report 1 for it, because the LEFT JOIN produces one NULL-filled row.',
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${SHOP_MD}`,
          seed: p.seed ?? SHOP_SEED,
          sql: p.sql,
          difficulty: 2,
          hints: [p.nudge, p.hint].filter(Boolean),
          extra: p.extra,
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['sql-joins'],
        })
    ),
    queryEx({
      slug: 'param-status-revenue',
      title: 'Parameterized spend report',
      prompt: `Export \`query\` returning each customer's \`name\` and \`revenue_cents\` — the sum of \`qty * price_cents\` over their orders whose \`status\` equals a \`?\` parameter — ordered by \`name\`. Tests run it with \`["shipped"]\` and \`["pending"]\`.\n\n${SHOP_MD}`,
      seed: SHOP_SEED,
      sql: 'SELECT c.name, SUM(oi.qty * p.price_cents) AS revenue_cents FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.status = ? GROUP BY c.id ORDER BY c.name',
      paramSets: [['shipped'], ['pending']],
      difficulty: 2,
      extra: [
        { name: "query with params [\"cancelled\"] returns the expected rows", sql: "", params: ["cancelled"] },
      ],
      hints: ["Write the shipped-only report first, then swap the literal status for a ? placeholder.", 'The placeholder filters orders in WHERE; the four-table join and grouping are unchanged.'],
      explanation:
        'Placeholders bind the same way however many tables the query spans. With "pending" only Grace appears (order 3: ten notebooks and a mouse, 4989) — groups are built from surviving rows, so customers with no matching orders produce no row at all.',
      skills: ['sql-joins', 'injection-defense'],
    }),
    queryEx({
      slug: 'challenge-spend-including-zero',
      title: 'Challenge: every customer, cancelled excluded, zeros included',
      prompt: `Export \`query\` returning **every** customer's \`name\` and \`spent_cents\` — the sum of \`qty * price_cents\` over their **non-cancelled** orders, with \`0\` (not NULL) for customers who have none — ordered by customer \`id\`. Margaret must appear with 0, and Ada's cancelled order 6 must not count. You will need LEFT JOINs, a condition placed in the right clause, and \`COALESCE\`.\n\n${SHOP_MD}`,
      seed: SHOP_SEED,
      sql: "SELECT c.name, COALESCE(SUM(oi.qty * p.price_cents), 0) AS spent_cents FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled' LEFT JOIN order_items oi ON oi.order_id = o.id LEFT JOIN products p ON p.id = oi.product_id GROUP BY c.id ORDER BY c.id",
      difficulty: 3,
      extra: [
        { name: "a customer whose orders are all cancelled shows 0", sql: "UPDATE orders SET status = 'cancelled' WHERE customer_id = 3;" },
        { name: "a customer with an empty draft order shows 0", sql: "INSERT INTO customers (id, name, city) VALUES (5, 'Alan', 'Paris'); INSERT INTO orders (id, customer_id, placed_at, status) VALUES (7, 5, '2024-03-01', 'draft');" },
      ],
      hints: [
        'Margaret must survive every join — once you go LEFT, stay LEFT for the rest of the chain.',
        "Putting o.status <> 'cancelled' in WHERE would delete Margaret's NULL-padded row. Where else can the condition live?",
        'SUM over an all-NULL group is NULL, not 0 — wrap it in COALESCE(..., 0).',
      ],
      explanation:
        "Three ideas have to cooperate: LEFT JOINs keep Margaret alive through the whole chain (one INNER join anywhere would drop her); the status test sits in the ON clause so it only restricts which orders pair up rather than filtering out the padded row; and COALESCE turns the NULL sum of an empty group into a reportable 0. Expected: Ada 21996, Grace 6988, Linus 6494, Margaret 0.",
      skills: ['sql-joins'],
    }),
  ]
);
