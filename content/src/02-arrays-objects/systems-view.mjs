import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';

// ---------- Lesson: systems-view (Wave 5) ----------
// Arrays and objects as the building blocks of databases and services:
// indexes, denormalized copies, joins, change logs, and merging pages from
// many sources. All in-memory, deterministic JS.

const SD = 'system-design';

export default lesson(
  'systems-view',
  'Systems view: arrays and objects at scale',
  `
## A database is arrays and objects with rules

Every database you will use, from SQL to key-value stores to search engines, stores data and builds lookup structures over it. Those structures are made from the same ideas this course covered with arrays and objects. Seeing the connection helps you predict how real systems behave when the data grows from 50 records to 50 million.

- **Indexes.** In **Indexing by id, Grouping** you wrote \`indexById\` so that \`byId[id]\` replaced a \`find\` scan. That *is* a primary-key index. A scan does work proportional to the number of rows, while an index lookup does roughly the same work at any size. A **secondary index** on a non-unique field, such as \`city\`, is your \`groupBy\`. Real databases store the matching **ids** in it rather than whole rows, then fetch the rows by primary key.
- **Joins and denormalization.** \`lookup-join\` attached a related record through an index; databases call this a *hash join*. **Denormalizing** copies data, such as an author's name, into every post. Reads get faster because there is no join, but every copy must be updated when the source changes, or it goes **stale**.
- **Change logs.** Replicas, caches and search indexes stay in sync by applying a stream of changes (\`upsert\`, \`delete\`) to their own copy. The immutable update recipes from **Update Without Mutating** make each step safe and easy to compare.
- **Merging pages and shards.** Big datasets are split across machines (*shards*) and returned in pages. Combining the pieces means flattening, **deduplicating by id** (your \`dedupeById\`) and **re-sorting**, because each source was only sorted on its own.

The code here works on in-memory arrays. It simulates what database engines do internally; it is not a real database.

### Worked example: a secondary index of ids

\`\`\`js
const users = [
  { id: 'u1', city: 'Paris' },
  { id: 'u2', city: 'Oslo' },
  { id: 'u3', city: 'Paris' },
];

const byCity = {};
for (const u of users) {
  if (!byCity[u.city]) byCity[u.city] = [];  // bucket per value (groupBy)
  byCity[u.city].push(u.id);                 // store the key, not the row
}
// byCity → { Paris: ['u1', 'u3'], Oslo: ['u2'] }

const byId = {};
for (const u of users) byId[u.id] = u;       // primary index

const parisians = byCity.Paris.map((id) => byId[id]);
\`\`\`

Line by line: the first loop is \`groupBy\`, except each bucket holds ids instead of whole records. The second loop is the primary index. The query "users in Paris" becomes two cheap lookups instead of a scan. Storing ids means a user's record lives in exactly **one** place: renaming \`u1\` updates one object, and every index still points to the current version.

### Common mistakes

- Building a "unique" index over data that has duplicates. A plain loop keeps the **last** row and silently drops the others. Decide on purpose whether the first or the last wins, or use a grouping.
- Treating a shallow copy as a snapshot. \`{ ...user }\` copies nested objects **by reference**, so a later change to \`user.address\` shows up in the "copy".
- Concatenating pages without deduplicating. If rows are inserted while someone is paging, offset pagination returns the same row twice, or skips one.
- Sorting each shard and then just concatenating them. The combined result must be sorted again, or merged.
- Mutating a shared index in place while other code is still reading it.
`,
  [
    quiz({
      slug: 'quiz-index-scale',
      skills: [SD, 'data-transformation'],
      prompt: 'A users table grows from 1,000 rows to 10,000,000. How does the work of `users.find((u) => u.id === id)` compare with `byId[id]` on a prebuilt index?',
      options: [
        'Both get about 10,000× slower, because both have to read the whole table',
        'The scan does about 10,000× more work; the lookup stays cheap',
        'The index lookup slows down as the index grows, while the scan stays the same',
        'Both stay the same because JavaScript is fast',
      ],
      answer: 1,
      explanation:
        'A scan checks rows one by one, so its work grows with the row count. A keyed lookup jumps straight to the entry. This is why databases build indexes, and why the `indexById` pattern from the lookup-tables lesson matters more as data grows. The index costs memory and must be updated on every write. That cost is the tradeoff.',
      hints: ['How many rows might find have to check?'],
    }),
    quiz({
      slug: 'quiz-offset-drift',
      skills: [SD, 'pagination'],
      prompt: 'A client fetches page 1 (rows 0–2) of a newest-first list. Before it fetches page 2 (rows 3–5), a new row is inserted at the top. What does the client see?',
      options: [
        'Exactly the right rows, because the offset is fixed',
        'A duplicate: page 1\'s last row repeats',
        'One row is skipped and never shown on either page',
        'An error from the server, because the page changed',
      ],
      answer: 1,
      explanation:
        'The insert shifted everything down by one, so offset 3 now points to the row that used to be at offset 2. Merging pages therefore needs deduplication by id, as in `dedupeById`. Even better is *keyset* pagination ("rows after id X"), which does not drift when rows are inserted.',
      hints: ['After the insert, which row sits at position 3?'],
    }),
    outputEx({
      slug: 'output-page-merge',
      skills: [SD, 'pagination'],
      prompt: 'An insert shifted the rows between two page fetches. Predict the output.',
      code: code`
        const page1 = [{ id: 7 }, { id: 6 }, { id: 5 }];
        const page2 = [{ id: 5 }, { id: 4 }, { id: 3 }];
        const naive = [...page1, ...page2].map((r) => r.id);
        const seen = {};
        const merged = [];
        for (const r of [...page1, ...page2]) {
          if (!seen[r.id]) {
            seen[r.id] = true;
            merged.push(r.id);
          }
        }
        console.log(naive.join(','));
        console.log(merged.join(','));
      `,
      explanation:
        'The naive concat shows row 5 twice, because the insert pushed it from the end of page 1 onto the start of page 2. The seen-object filter is `dedupeById` and keeps the first occurrence, so the UI shows each row once. Infinite-scroll feeds that skip this step show duplicate cards.',
      hints: ['Which id is on both pages?'],
    }),
    pureFnEx({
      slug: 'secondary-index-ids',
      skills: [SD, 'data-transformation'],
      title: 'Secondary index of ids',
      prompt:
        'Export `secondaryIndex(rows, field)`. It maps each distinct `row[field]` value to an **array of the rows\' `id`s**, in input order. This is `groupBy` from the lookup-tables lesson, but storing keys instead of whole rows, the way a database secondary index points back at primary keys.',
      fn: 'secondaryIndex',
      starter: 'export function secondaryIndex(rows, field) {\n  // your code here\n}\n',
      solution: code`
        export function secondaryIndex(rows, field) {
          const index = {};
          for (const row of rows) {
            const value = row[field];
            if (!index[value]) index[value] = [];
            index[value].push(row.id);
          }
          return index;
        }
      `,
      cases: [
        { args: [[{ id: 'u1', city: 'Paris' }, { id: 'u2', city: 'Oslo' }, { id: 'u3', city: 'Paris' }], 'city'], expect: { Paris: ['u1', 'u3'], Oslo: ['u2'] } },
        { args: [[{ id: 1, status: 'open' }, { id: 2, status: 'open' }], 'status'], expect: { open: [1, 2] } },
        { args: [[], 'city'], expect: {} },
      ],
      hints: ['Create the bucket if missing, then push row.id.'],
      explanation:
        'Each bucket lists keys, not copies, so each record still lives in one place. Updating a user never leaves a stale copy inside the index. The cost is a second lookup to fetch the rows, which is the tradeoff databases make, and which the next exercise implements.',
    }),
    pureFnEx({
      slug: 'hash-join',
      skills: [SD, 'data-transformation'],
      title: 'Hash join orders to customers',
      prompt:
        'Databases join two tables by building an index (a hash table) on one side and probing it from the other. Export `hashJoin(orders, customers)`. Index `customers` by `id`, then return `{ orderId, total, customer }` for each order, where `customer` is the matching customer\'s `name`. Drop orders whose `customerId` has no match (an *inner* join). Keep the order of `orders`.',
      fn: 'hashJoin',
      starter: 'export function hashJoin(orders, customers) {\n  // your code here\n}\n',
      solution: code`
        export function hashJoin(orders, customers) {
          const byId = {};
          for (const c of customers) byId[c.id] = c;
          const out = [];
          for (const o of orders) {
            const c = byId[o.customerId];
            if (c) out.push({ orderId: o.id, total: o.total, customer: c.name });
          }
          return out;
        }
      `,
      cases: [
        {
          args: [[{ id: 'o1', customerId: 'c2', total: 30 }, { id: 'o2', customerId: 'c1', total: 10 }], [{ id: 'c1', name: 'Ada' }, { id: 'c2', name: 'Bob' }]],
          expect: [{ orderId: 'o1', total: 30, customer: 'Bob' }, { orderId: 'o2', total: 10, customer: 'Ada' }],
        },
        { args: [[{ id: 'o3', customerId: 'zz', total: 5 }], [{ id: 'c1', name: 'Ada' }]], expect: [] },
        { args: [[], [{ id: 'c1', name: 'Ada' }]], expect: [] },
      ],
      hints: ['Build the customer index once, before the loop over orders.', 'Skip an order when the lookup returns undefined.'],
      explanation:
        'Building the index once, then doing one lookup per order, keeps the join proportional to the row counts. A nested `find` would compare every order with every customer. This is exactly the plan a database picks for a hash join, and it is the `lookup-join` exercise from earlier, now with inner-join semantics.',
    }),
    pureFnEx({
      slug: 'keyset-page',
      skills: [SD, 'pagination'],
      title: 'Keyset pagination',
      prompt:
        'Keyset pagination asks for "rows after id X" instead of "skip N", so inserts cannot shift the pages. Export `keysetPage(rows, after, limit)`. `rows` is sorted by numeric `id` ascending, and `after` is an id or `null` for the first page. Return `{ items, nextCursor }`: `items` are the first `limit` rows with `id > after`. `nextCursor` is the last item\'s id **if more rows exist after it**, otherwise `null`.',
      fn: 'keysetPage',
      starter: 'export function keysetPage(rows, after, limit) {\n  // your code here\n}\n',
      solution: code`
        export function keysetPage(rows, after, limit) {
          const rest = after === null ? rows : rows.filter((r) => r.id > after);
          const items = rest.slice(0, limit);
          const nextCursor = rest.length > limit ? items[items.length - 1].id : null;
          return { items, nextCursor };
        }
      `,
      cases: [
        { args: [[{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }], null, 2], expect: { items: [{ id: 1 }, { id: 2 }], nextCursor: 2 } },
        { args: [[{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }], 2, 2], expect: { items: [{ id: 3 }, { id: 4 }], nextCursor: 4 } },
        { args: [[{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }], 4, 2], expect: { items: [{ id: 5 }], nextCursor: null } },
        { args: [[{ id: 1 }, { id: 2 }], null, 2], expect: { items: [{ id: 1 }, { id: 2 }], nextCursor: null } },
        { args: [[{ id: 10 }, { id: 20 }, { id: 30 }], 15, 1], expect: { items: [{ id: 20 }], nextCursor: 20 } },
      ],
      hints: ['Filter to rows after the cursor, then slice.', 'There are more rows exactly when the filtered list is longer than limit.'],
      explanation:
        'The cursor is a value from the data, not a position, so a new row inserted elsewhere cannot shift what "after id 2" means. Comparing the remaining length with `limit` avoids the classic bug of handing out a cursor that leads to an empty last page. A database answers "id > X LIMIT n" with an index seek, so every page costs about the same however deep you go.',
    }),
    pureFnEx({
      slug: 'materialized-counts',
      skills: [SD, 'data-transformation'],
      title: 'Materialized status counts',
      prompt:
        'Dashboards cannot count millions of rows on every page view, so systems keep a *materialized* summary that is updated as events arrive. Export `applyCounts(counts, events)`. `counts` is an object of status → number, and each event is `{ from, to }`, an order moving between statuses. `from` may be `null` for a newly created order. Return a **new** counts object with the moves applied; drop a status whose count reaches 0. Do not mutate `counts`.',
      fn: 'applyCounts',
      starter: 'export function applyCounts(counts, events) {\n  // your code here\n}\n',
      solution: code`
        export function applyCounts(counts, events) {
          const out = { ...counts };
          for (const e of events) {
            if (e.from !== null) {
              out[e.from] = (out[e.from] ?? 0) - 1;
              if (out[e.from] === 0) delete out[e.from];
            }
            out[e.to] = (out[e.to] ?? 0) + 1;
          }
          return out;
        }
      `,
      cases: [
        { args: [{}, [{ from: null, to: 'open' }, { from: null, to: 'open' }]], expect: { open: 2 } },
        { args: [{ open: 2 }, [{ from: 'open', to: 'shipped' }]], expect: { open: 1, shipped: 1 } },
        { args: [{ open: 1, shipped: 3 }, [{ from: 'open', to: 'shipped' }]], expect: { shipped: 4 } },
        { args: [{ done: 5 }, []], expect: { done: 5 } },
      ],
      hints: ['Copy counts with a spread first, then you may change the copy freely.', 'Decrement `from` (unless null), increment `to`, and delete keys that hit 0.'],
      explanation:
        'Applying deltas means the summary never has to be recomputed from scratch. Each event costs constant work, however many orders exist. Copying first keeps the previous summary intact for readers that still hold it. This is `countBy` turned into an incremental, event-driven aggregate, the idea behind materialized views.',
    }),
    writtenEx({
      slug: 'review-order-document',
      title: 'Design review: what to copy into an order',
      format: 'pr-review',
      difficulty: 2,
      skills: [SD, 'consistency'],
      prompt: code`
        A teammate proposes storing each order as one denormalized document so the "My orders" page needs no joins:

        \`\`\`js
        const order = {
          id: 'o-981',
          customer: { ...customers[customerId] },          // full copy: name, email, address, loyaltyTier
          items: cart.map((line) => ({ ...products[line.sku], qty: line.qty })), // full product copies incl. price, stock
          createdAt: '2026-10-15T10:00:00Z',
        };
        \`\`\`

        Customers edit their email and address often. Product prices change weekly, and \`stock\` changes every minute. Support staff look up "all orders for customer X".

        Review the design. For each copied field, decide whether a copy is **correct** (a historical fact), **risky** (it will go stale), or **wrong**. Note any shallow-copy problems, and say which indexes the support lookup needs.
      `,
      starter: 'Fields that SHOULD be snapshotted:\n\nFields that will go stale:\n\nCopy/reference problems:\n\nIndexes needed:\n',
      solution: code`
        Snapshot on purpose: the unit price and product name at purchase time are historical facts. The invoice must show what the customer actually paid, even after next week's price change, so copying them is correct. The shipping address used for this order is also a fact of the order.

        Will go stale: the customer's email and loyaltyTier are current-state facts. Copying them means a customer who changes their email still gets order emails at the old address unless every order is rewritten, a large write fan-out. Store customerId, and look up current contact details at read time (or keep only the name for display, and accept staleness). Copying stock is wrong: it is meaningless after a minute and misleads anyone reading the order.

        Copy problems: the spread is shallow, so customer.address is shared by reference with the live customers object. Editing the customer's address in memory would silently rewrite the address on every order document built in this process. Deep-copy the address, or copy the primitive fields explicitly.

        Indexes: keep customerId on the order, and build a secondary index customerId -> [orderIds] (a groupBy of ids) so support can find all orders for customer X without scanning every order. Order ids are the primary index.
      `,
      rubric: [
        { id: 'snapshot-price', label: 'Says price and product name at purchase time SHOULD be copied because they are historical facts of the order.' },
        { id: 'stale-contact', label: 'Identifies email/loyaltyTier as current-state data that goes stale, and proposes keeping customerId and looking it up instead.' },
        { id: 'stock-wrong', label: 'Calls out copying stock as wrong or meaningless in an order document.' },
        { id: 'shallow-address', label: 'Notices the shallow spread shares the nested address object by reference and suggests a deep copy or explicit fields.' },
        { id: 'customer-index', label: 'Proposes a secondary index from customerId to order ids (groupBy-style) for the support lookup.' },
      ],
      hints: ['Ask of each field: should the order show the value as of the purchase, or the value now?', 'Which copied field holds a nested object?'],
      explanation:
        'Denormalization is not good or bad as a whole. It is correct for facts frozen at a moment, such as the price paid, and harmful for facts that keep changing, such as contact details and stock. The shallow-spread trap from this course makes the problem subtler. A secondary index of ids then gives fast lookups without copying the data.',
    }),
  ]
);
