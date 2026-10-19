import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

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
        'Both get about 10,000× slower',
        'The scan does about 10,000× more work; the index lookup costs roughly the same',
        'The index gets slower and the scan stays the same',
        'Both stay the same because JavaScript is fast',
      ],
      answer: 1,
      explanation:
        'A scan checks rows one by one, so its work grows with the row count. A keyed lookup jumps straight to the entry. This is why databases build indexes, and why the `indexById` pattern from the lookup-tables lesson matters more as data grows. The index costs memory and must be updated on every write. That cost is the tradeoff.',
      hints: ['How many rows might find have to check?'],
    }),
    quiz({
      slug: 'quiz-denormalize-tradeoff',
      skills: [SD, 'consistency'],
      prompt: 'A blog copies `authorName` into every post document so the feed loads without a join. What is the main cost?',
      options: [
        'Posts can no longer be sorted',
        'When an author renames themselves, every copied post must be updated, or the feed shows the stale old name',
        'Reads become slower',
        'Nothing, denormalization is free',
      ],
      answer: 1,
      explanation:
        'Denormalizing trades write work and staleness risk for faster reads. The read is one lookup, but the same fact now lives in many places. Every change must fan out to all the copies, and until it does, readers see old data. This is the flattened `orderLines` idea from the transformations lesson, viewed as a design decision.',
      hints: ['How many places hold the author name after the copy?'],
    }),
    quiz({
      slug: 'quiz-offset-drift',
      skills: [SD, 'pagination'],
      prompt: 'A client fetches page 1 (rows 0–2) of a newest-first list. Before it fetches page 2 (rows 3–5), a new row is inserted at the top. What does the client see?',
      options: [
        'Exactly the right rows',
        'The last row of page 1 shows up again as the first row of page 2, a duplicate',
        'Page 2 is empty',
        'An error from the server',
      ],
      answer: 1,
      explanation:
        'The insert shifted everything down by one, so offset 3 now points to the row that used to be at offset 2. Merging pages therefore needs deduplication by id, as in `dedupeById`. Even better is *keyset* pagination ("rows after id X"), which does not drift when rows are inserted.',
      hints: ['After the insert, which row sits at position 3?'],
    }),
    quiz({
      slug: 'quiz-secondary-index-shape',
      skills: [SD, 'data-transformation'],
      prompt: 'Which structure is right for an index on `status`, where many orders share the same status?',
      options: [
        '`{ open: order }`, one order per status, like indexById',
        '`{ open: ["o1", "o4"], done: ["o2"] }`, an array of ids per status, like groupBy',
        'An array sorted by status',
        'A single string of all statuses',
      ],
      answer: 1,
      explanation:
        'A non-unique field needs a bucket per value, which is `groupBy`. The indexById shape would keep only one order per status and silently lose the rest. Holding ids instead of whole orders keeps each order stored in one place, so updates never leave an index pointing at an outdated copy.',
      hints: ['What happens to the second "open" order in the first option?'],
    }),
    outputEx({
      slug: 'output-unique-index-collision',
      skills: [SD, 'data-transformation'],
      prompt: 'An import file accidentally contains a duplicate id. Predict the output.',
      code: code`
        const rows = [
          { id: 'a', v: 1 },
          { id: 'b', v: 2 },
          { id: 'a', v: 3 },
        ];
        const byId = {};
        for (const r of rows) byId[r.id] = r;
        console.log(rows.length);
        console.log(Object.keys(byId).length);
        console.log(byId.a.v);
      `,
      explanation:
        'Three rows go in but only two keys come out. The second `a` overwrote the first, so `byId.a.v` is 3. A database with a unique constraint would *reject* the duplicate instead. A plain object loop silently keeps the last one, so an import pipeline should detect duplicates explicitly.',
      hints: ['Writing to the same key twice keeps which value?'],
    }),
    outputEx({
      slug: 'output-shallow-snapshot',
      skills: [SD, 'immutability'],
      prompt: 'A post stores a denormalized copy of its author. Predict the output.',
      code: code`
        const user = { id: 1, name: 'Ada', address: { city: 'Paris' } };
        const post = { id: 9, author: { ...user } };
        user.name = 'Ada L.';
        user.address.city = 'Lyon';
        console.log(post.author.name);
        console.log(post.author.address.city);
        console.log(post.author.address === user.address);
      `,
      explanation:
        'The spread copies the top level, so `name` was copied as a value and stays `Ada`. `address` is an object, and only its **reference** was copied, so the city change shows through. The copy is half a snapshot and half a live link. From the destructuring-and-spread lesson: spreads are shallow. A real denormalized copy must deep-copy, or store only primitive fields.',
      hints: ['Spread copies one level deep.', 'Which property holds an object?'],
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
    fnEx({
      slug: 'unique-index-first-wins',
      skills: [SD, 'data-transformation'],
      title: 'Primary index with a unique rule',
      prompt:
        "In the lookup-tables lesson `indexBy(records, key)` let later duplicates overwrite earlier ones. A database's unique index keeps the row that was inserted first and rejects the rest. Export `uniqueIndex(rows, key)`, which returns an object mapping `row[key]` to the row and keeps the **first** row for each key.",
      fn: 'uniqueIndex',
      starter: 'export function uniqueIndex(rows, key) {\n  // your code here\n}\n',
      solution: code`
        export function uniqueIndex(rows, key) {
          const index = {};
          for (const row of rows) {
            if (!Object.hasOwn(index, row[key])) index[row[key]] = row;
          }
          return index;
        }
      `,
      cases: [
        { args: [[{ id: 'a', v: 1 }, { id: 'b', v: 2 }], 'id'], expect: { a: { id: 'a', v: 1 }, b: { id: 'b', v: 2 } } },
        { args: [[{ email: 'x@y', n: 1 }, { email: 'x@y', n: 2 }], 'email'], expect: { 'x@y': { email: 'x@y', n: 1 } } },
        { args: [[{ k: 0, n: 1 }, { k: 0, n: 2 }], 'k'], expect: { 0: { k: 0, n: 1 } } },
        { args: [[], 'id'], expect: {} },
      ],
      hints: ['Only write when the key is not in the index yet.', 'Use Object.hasOwn, not a truthiness check, because a key value can be 0.'],
      explanation:
        'Writing only when the key is absent turns last-wins into first-wins, matching how a unique constraint keeps the original row. `Object.hasOwn` is the right presence test. A truthiness check would also work here because stored rows are objects, but `hasOwn` states the intent and survives if the stored values ever change.',
    }),
    fnEx({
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
    fnEx({
      slug: 'batch-get',
      skills: [SD, 'data-transformation'],
      title: 'Batch get by ids',
      prompt:
        'Key-value stores offer a "multi-get": give it many keys and get many rows back in one round trip. Export `batchGet(byId, ids)`, which returns the rows for `ids` **in the order of `ids`** and skips ids that are not in the index.',
      fn: 'batchGet',
      starter: 'export function batchGet(byId, ids) {\n  // your code here\n}\n',
      solution: code`
        export function batchGet(byId, ids) {
          const out = [];
          for (const id of ids) {
            if (Object.hasOwn(byId, id)) out.push(byId[id]);
          }
          return out;
        }
      `,
      cases: [
        { args: [{ a: { id: 'a' }, b: { id: 'b' }, c: { id: 'c' } }, ['c', 'a']], expect: [{ id: 'c' }, { id: 'a' }] },
        { args: [{ a: { id: 'a' } }, ['a', 'zz', 'a']], expect: [{ id: 'a' }, { id: 'a' }] },
        { args: [{}, ['x']], expect: [] },
      ],
      hints: ['Loop over ids, not over the index, so the order follows the request.'],
      explanation:
        'Iterating the requested ids, not the index, keeps the output aligned with what the caller asked for. Skipping missing keys handles rows deleted since the id list was built, which is common when a secondary index lags behind the primary. Together with `secondaryIndex` this is the two-step "index lookup, then fetch" behind most database queries.',
    }),
    codeEx({
      slug: 'denormalize-author',
      skills: [SD, 'immutability'],
      title: 'Denormalize author names into posts',
      prompt:
        "To serve a feed without joins, a job copies the author's name into each post. Export `denormalize(posts, usersById)`. It returns a **new** array in which each post is a new object with every original field plus `authorName`, which is `usersById[post.authorId].name`, or `'unknown'` when the user is missing. Do not mutate the posts.",
      starter: 'export function denormalize(posts, usersById) {\n  // your code here\n}\n',
      solution: code`
        export function denormalize(posts, usersById) {
          return posts.map((p) => ({ ...p, authorName: usersById[p.authorId]?.name ?? 'unknown' }));
        }
      `,
      tests: [
        { name: 'adds author names', code: "assert.equal(typeof mod.denormalize, 'function', 'export denormalize'); const out = mod.denormalize([{ id: 1, authorId: 'u1', title: 'Hi' }], { u1: { name: 'Ada' } }); assert.deepStrictEqual(out, [{ id: 1, authorId: 'u1', title: 'Hi', authorName: 'Ada' }]);" },
        { name: 'missing user → unknown', code: "assert.deepStrictEqual(mod.denormalize([{ id: 2, authorId: 'ghost' }], {}), [{ id: 2, authorId: 'ghost', authorName: 'unknown' }]);" },
        { name: 'does not mutate posts', code: "const posts = [{ id: 1, authorId: 'u1' }]; const out = mod.denormalize(posts, { u1: { name: 'Ada' } }); assert.deepStrictEqual(posts, [{ id: 1, authorId: 'u1' }]); assert.notStrictEqual(out[0], posts[0]);" },
      ],
      hints: ['map + spread + one new field.', 'Use ?. and ?? from the nested-data lesson for the missing user.'],
      explanation:
        'Spread-and-add builds the denormalized copy without touching the source, so the job can be rerun safely. Safe access with `?.` and `??` handles dangling foreign keys. The result is fast to read, but it is now a snapshot: if Ada renames herself, this job must run again, and that write fan-out is the price of denormalization.',
    }),
    fnEx({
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
    fnEx({
      slug: 'merge-pages-dedupe',
      skills: [SD, 'pagination'],
      title: 'Merge pages without duplicates',
      prompt:
        'An infinite-scroll client keeps every page it has fetched. Export `mergePages(pages)`, where `pages` is an array of arrays of `{ id, ... }`. Return one flat array in page order, keeping only the **first** occurrence of each id, as in `dedupeById` from the transformations lesson.',
      fn: 'mergePages',
      starter: 'export function mergePages(pages) {\n  // your code here\n}\n',
      solution: code`
        export function mergePages(pages) {
          const seen = {};
          const out = [];
          for (const row of pages.flat()) {
            if (!seen[row.id]) {
              seen[row.id] = true;
              out.push(row);
            }
          }
          return out;
        }
      `,
      cases: [
        { args: [[[{ id: 3 }, { id: 2 }], [{ id: 2 }, { id: 1 }]]], expect: [{ id: 3 }, { id: 2 }, { id: 1 }] },
        { args: [[[{ id: 'a', v: 1 }], [{ id: 'a', v: 2 }], [{ id: 'b', v: 3 }]]], expect: [{ id: 'a', v: 1 }, { id: 'b', v: 3 }] },
        { args: [[[], []]], expect: [] },
      ],
      hints: ['flat() turns the pages into one list.', 'A seen object gates the push.'],
      explanation:
        'Flattening keeps page order, and the seen-object turns overlapping pages into a clean list. Keeping the first copy means a row does not jump around in the UI when it reappears on a later page. Offset pagination makes this overlap normal whenever data changes between requests.',
    }),
    fnEx({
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
    fnEx({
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
    codeEx({
      slug: 'apply-change-log',
      skills: [SD, 'immutability'],
      title: 'Replica applies a change log',
      prompt:
        "A read replica keeps a table as an object `id → row` and applies changes from the primary. Export `applyChange(table, change)`. It returns a **new** table and never mutates the input. `{ op: 'upsert', row }` sets `table[row.id] = row`. `{ op: 'delete', id }` removes that id; deleting a missing id is a no-op that still returns a table. Any other op throws `Error('unknown op')`. Rows that did not change must keep their identity: the same object references.",
      starter: 'export function applyChange(table, change) {\n  // your code here\n}\n',
      solution: code`
        export function applyChange(table, change) {
          if (change.op === 'upsert') return { ...table, [change.row.id]: change.row };
          if (change.op === 'delete') {
            const { [change.id]: removed, ...rest } = table;
            return rest;
          }
          throw new Error('unknown op');
        }
      `,
      tests: [
        { name: 'upsert inserts and replaces', code: "assert.equal(typeof mod.applyChange, 'function', 'export applyChange'); const t1 = mod.applyChange({}, { op: 'upsert', row: { id: 'a', v: 1 } }); const t2 = mod.applyChange(t1, { op: 'upsert', row: { id: 'a', v: 2 } }); assert.deepStrictEqual(t1, { a: { id: 'a', v: 1 } }); assert.deepStrictEqual(t2, { a: { id: 'a', v: 2 } });" },
        { name: 'delete removes the key', code: "assert.deepStrictEqual(mod.applyChange({ a: { id: 'a' }, b: { id: 'b' } }, { op: 'delete', id: 'a' }), { b: { id: 'b' } });" },
        { name: 'input never mutated, untouched rows shared', code: "const table = { a: { id: 'a' }, b: { id: 'b' } }; const out = mod.applyChange(table, { op: 'upsert', row: { id: 'c' } }); assert.deepStrictEqual(Object.keys(table), ['a', 'b']); assert.notStrictEqual(out, table); assert.strictEqual(out.a, table.a); const out2 = mod.applyChange(table, { op: 'delete', id: 'b' }); assert.ok('b' in table); assert.strictEqual(out2.a, table.a);" },
        { name: 'deleting a missing id is a no-op', code: "assert.deepStrictEqual(mod.applyChange({ a: { id: 'a' } }, { op: 'delete', id: 'zz' }), { a: { id: 'a' } });" },
        { name: 'unknown op throws', code: "assert.throws(() => mod.applyChange({}, { op: 'truncate' }), /unknown op/);" },
      ],
      hints: ['Upsert is spread plus a computed key.', 'Delete is rest destructuring with a computed key, the dropField recipe.', 'Throw for anything else.'],
      explanation:
        'These are the `setField` and `dropField` recipes from the immutability lesson, applied to a whole table. Because each change returns a new table and shares untouched rows, a replica can keep serving reads from the old version while it builds the next one. Comparing old and new tables is a cheap reference check. Replaying the same log on any copy always produces the same table.',
    }),
    fnEx({
      slug: 'diff-snapshots',
      skills: [SD, 'consistency'],
      title: 'Diff two table snapshots',
      prompt:
        'To resync a cache, a job compares an old snapshot with a new one. Export `diffSnapshots(oldById, newById)`. Return `{ added, removed, changed }`, each an array of ids **sorted alphabetically**. `added` is in new but not old, `removed` is in old but not new, and `changed` is in both with a different `JSON.stringify` of the row.',
      fn: 'diffSnapshots',
      starter: 'export function diffSnapshots(oldById, newById) {\n  // your code here\n}\n',
      solution: code`
        export function diffSnapshots(oldById, newById) {
          const added = [];
          const removed = [];
          const changed = [];
          for (const id of Object.keys(newById)) {
            if (!Object.hasOwn(oldById, id)) added.push(id);
            else if (JSON.stringify(oldById[id]) !== JSON.stringify(newById[id])) changed.push(id);
          }
          for (const id of Object.keys(oldById)) {
            if (!Object.hasOwn(newById, id)) removed.push(id);
          }
          return { added: added.sort(), removed: removed.sort(), changed: changed.sort() };
        }
      `,
      cases: [
        {
          args: [{ a: { v: 1 }, b: { v: 2 }, c: { v: 3 } }, { b: { v: 2 }, c: { v: 30 }, d: { v: 4 } }],
          expect: { added: ['d'], removed: ['a'], changed: ['c'] },
        },
        { args: [{ x: { v: 1 } }, { x: { v: 1 } }], expect: { added: [], removed: [], changed: [] } },
        { args: [{}, { z: {}, y: {} }], expect: { added: ['y', 'z'], removed: [], changed: [] } },
      ],
      hints: ['Walk the new keys for added and changed, then the old keys for removed.', 'JSON.stringify compares row contents, not references.'],
      explanation:
        'Two passes over the key lists classify every id. Comparing serialized contents catches rows that were rebuilt with the same data, which a reference check would wrongly flag as changed. Sorting the output makes the diff deterministic, so two machines computing it agree. Syncing only the diff instead of the whole table is how caches and search indexes stay fresh cheaply.',
    }),
    fnEx({
      slug: 'merge-shards-challenge',
      skills: [SD, 'partitioning'],
      title: 'Challenge: merge top results from shards',
      difficulty: 3,
      prompt: code`
        A search index is split across shards, and each shard returns its own best matches as \`{ id, score }\`, sorted by score from high to low. Because of replication, the same document can come back from more than one shard, possibly with different scores.

        Export \`mergeShards(shards, limit)\`, where \`shards\` is an array of arrays:
        - Keep one entry per \`id\`, the one with the **highest** score.
        - Sort by \`score\` descending, and break ties by \`id\` ascending with \`localeCompare\`.
        - Return at most \`limit\` entries.
        - Do not mutate the input arrays.
      `,
      fn: 'mergeShards',
      starter: 'export function mergeShards(shards, limit) {\n  // your code here\n}\n',
      solution: code`
        export function mergeShards(shards, limit) {
          const best = {};
          for (const hit of shards.flat()) {
            if (!Object.hasOwn(best, hit.id) || hit.score > best[hit.id].score) best[hit.id] = hit;
          }
          return Object.values(best)
            .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
            .slice(0, limit);
        }
      `,
      cases: [
        {
          args: [[[{ id: 'a', score: 9 }, { id: 'b', score: 5 }], [{ id: 'c', score: 7 }, { id: 'd', score: 1 }]], 3],
          expect: [{ id: 'a', score: 9 }, { id: 'c', score: 7 }, { id: 'b', score: 5 }],
        },
        {
          args: [[[{ id: 'x', score: 4 }], [{ id: 'x', score: 8 }, { id: 'y', score: 6 }]], 5],
          expect: [{ id: 'x', score: 8 }, { id: 'y', score: 6 }],
        },
        {
          args: [[[{ id: 'm', score: 3 }], [{ id: 'k', score: 3 }], [{ id: 'z', score: 3 }]], 2],
          expect: [{ id: 'k', score: 3 }, { id: 'm', score: 3 }],
        },
        { args: [[[], []], 4], expect: [] },
        { args: [[[{ id: 'a', score: 2 }, { id: 'a', score: 1 }]], 1], expect: [{ id: 'a', score: 2 }] },
      ],
      hints: [
        'First flatten and keep the best entry per id in an object, like the cheapest-by-category champion pattern.',
        'Then turn the object into an array with Object.values and sort it with a two-key comparator.',
        '`b.score - a.score || a.id.localeCompare(b.id)` falls back to the id when scores tie.',
      ],
      explanation:
        'Three course skills combine here. Flattening gathers every shard\'s results. A champion-per-key object, like `cheapestByCategory` but keeping the maximum, removes replicated duplicates. A two-key comparator then gives one global order that every run reproduces. Each shard was only sorted on its own, so the global sort, followed by the `limit` slice, is what makes the combined page correct. Scatter-gather search engines do exactly this.',
    }),
    fnEx({
      slug: 'merge-timelines',
      reviewOf: 'arrays-objects/data-shaping/systems-view/merge-shards-challenge',
      skills: [SD, 'data-transformation'],
      title: 'Merge two activity timelines',
      prompt:
        'A profile page shows activity stored in two services: posts and comments. Each returns `{ id, ts }` entries sorted by `ts` ascending. A retry bug sometimes returns the same entry from both. Export `mergeTimelines(a, b)`, which returns one array sorted by `ts` ascending (ties by `id` ascending with `localeCompare`), with each `id` appearing once (keep the first one seen, scanning `a` before `b`). Do not mutate `a` or `b`.',
      fn: 'mergeTimelines',
      starter: 'export function mergeTimelines(a, b) {\n  // your code here\n}\n',
      solution: code`
        export function mergeTimelines(a, b) {
          const seen = {};
          const out = [];
          for (const e of [...a, ...b]) {
            if (!seen[e.id]) {
              seen[e.id] = true;
              out.push(e);
            }
          }
          return out.sort((x, y) => x.ts - y.ts || x.id.localeCompare(y.id));
        }
      `,
      cases: [
        { args: [[{ id: 'p1', ts: 1 }, { id: 'p2', ts: 5 }], [{ id: 'c1', ts: 3 }]], expect: [{ id: 'p1', ts: 1 }, { id: 'c1', ts: 3 }, { id: 'p2', ts: 5 }] },
        { args: [[{ id: 'p1', ts: 2, src: 'a' }], [{ id: 'p1', ts: 2, src: 'b' }, { id: 'c9', ts: 2 }]], expect: [{ id: 'c9', ts: 2 }, { id: 'p1', ts: 2, src: 'a' }] },
        { args: [[], []], expect: [] },
      ],
      hints: ['Concatenate, dedupe by id with a seen object, then sort.', 'The comparator needs a tie-breaker on id.'],
      explanation:
        'This is the same scatter-gather shape as merging shards, in a different setting. Each source is sorted only on its own, so the combined list needs a global sort with a deterministic tie-breaker. Duplicates from retries are removed by id. The dedupe runs first, over the copied concatenation, so the inputs stay untouched while the output is new.',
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
