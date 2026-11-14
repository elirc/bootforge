import { lesson, fnEx, quiz, outputEx, code, retrieve } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';

// Every item retrieves an idea Arrays & Objects owns (the owner rule); this course teaches the SQL side.
const PIPELINES = 'arrays-objects/arrays/small-pipelines';
const QUERY_METHOD = 'arrays-objects/arrays/pick-the-query-method';
const REDUCE = 'arrays-objects/arrays/reduce-with-initial';
const COMPARATOR = 'arrays-objects/arrays/comparator-sort';
const COPYING = 'arrays-objects/arrays/mutating-vs-copying';
const INDEX_BY_ID = 'arrays-objects/data-shaping/index-by-id';

export default lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
## You already know half of SQL

Most of this course is the database version of work you've already done in JavaScript (Arrays & Objects, Functions Deep Dive). Each SQL clause has a JS counterpart you already know:

| SQL | JavaScript you already wrote |
|---|---|
| \`WHERE\` | \`rows.filter(r => ...)\` |
| \`SELECT a, b\` | \`rows.map(r => ({ a: r.a, b: r.b }))\` |
| \`ORDER BY\` | \`[...rows].sort(compare)\` |
| \`GROUP BY\` + \`COUNT/SUM\` | a \`reduce\` into an object keyed by the group |
| \`JOIN\` | building an index by id, then looking rows up in it |

If those JS moves are solid, SQL is mostly new syntax for familiar ideas. This lesson re-tests them: data transformation with map/filter/sort, and grouping with reduce.

### Worked example: GROUP BY, written by hand

\`\`\`js
const orders = [
  { customer: 'ada', total: 50 },
  { customer: 'grace', total: 20 },
  { customer: 'ada', total: 130 },
];
const spent = {};
for (const o of orders) {
  spent[o.customer] = (spent[o.customer] ?? 0) + o.total;   // one bucket per key
}
console.log(spent); // { ada: 180, grace: 20 }
\`\`\`

The loop visits every row once. \`spent[o.customer] ?? 0\` starts a new group the first time a key appears, and then the total is added to it. That is exactly what \`SELECT customer, SUM(total) FROM orders GROUP BY customer\` asks the database to do. The database version runs next to the data and can use indexes.

### Common mistakes

- Calling \`rows.sort(...)\` sorts the original array in place. Copy first (\`[...rows].sort\`), just as an \`ORDER BY\` never rearranges the stored table.
- Mixing up filtering *before* grouping with filtering *after* grouping. In SQL those are \`WHERE\` and \`HAVING\`, and they give different answers.
- Starting a group's sum with \`||\` instead of \`??\`. That works for sums, but the habit breaks when a legitimate value is \`0\` or \`''\`.
`,
  [
    retrieve(PIPELINES, outputEx({
      slug: 'output-filter-map-reduce',
      title: 'WHERE, SELECT and SUM in JavaScript',
      code: code`
        const products = [
          { name: 'Keyboard', category: 'electronics', price: 50, stock: 12 },
          { name: 'Chair', category: 'furniture', price: 90, stock: 0 },
          { name: 'Mouse', category: 'electronics', price: 20, stock: 30 },
          { name: 'Pen', category: 'office', price: 1, stock: 250 },
        ];
        const inStock = products.filter((p) => p.stock > 0);
        console.log(inStock.map((p) => p.name).join(','));
        console.log(inStock.reduce((sum, p) => sum + p.price, 0));
      `,
      skills: ['data-transformation'],
      hints: ['Chair has no stock, so it is filtered out first.'],
      explanation:
        '`filter` keeps Keyboard, Mouse and Pen (the SQL `WHERE stock > 0`). `map` keeps only the names (`SELECT name`), and `reduce` adds their prices: 50 + 20 + 1 = 71 (`SUM(price)`). This lesson\'s SQL versions do the same steps inside the database.',
    })),
    retrieve(QUERY_METHOD, quiz({
      slug: 'quiz-where-is-filter',
      tier: 'core',
      title: 'Which JS step is WHERE?',
      prompt:
        '`SELECT name FROM users WHERE country = \'UK\'` is most like which JavaScript expression?',
      options: [
        "users.filter((u) => u.country === 'UK').map((u) => u.name)",
        "users.map((u) => u.name).filter((u) => u.country === 'UK')",
        "users.find((u) => u.country === 'UK').name",
        "users.sort((a, b) => a.country.localeCompare(b.country))",
      ],
      answer: 0,
      skills: ['data-transformation'],
      hints: ['After the map, do the items still have a country?'],
      explanation:
        'WHERE keeps whole rows that match, then SELECT picks columns, so it is filter followed by map. Mapping first throws away `country`, which makes the filter always false. `find` returns only one row, but WHERE returns every match.',
    })),
    retrieve(REDUCE, fnEx({
      slug: 'count-by',
      tier: 'core',
      title: 'countBy: GROUP BY + COUNT(*)',
      prompt: code`
        Export \`countBy(rows, key)\` returning an object mapping each distinct value of \`row[key]\` to how many rows have it. \`countBy([{ s: 'a' }, { s: 'b' }, { s: 'a' }], 's')\` → \`{ a: 2, b: 1 }\`. An empty array → \`{}\`.
      `,
      fn: 'countBy',
      cases: [
        { args: [[{ status: 'shipped' }, { status: 'pending' }, { status: 'shipped' }], 'status'], expect: { shipped: 2, pending: 1 } },
        { args: [[{ country: 'UK' }, { country: 'US' }, { country: 'US' }, { country: 'FI' }], 'country'], expect: { UK: 1, US: 2, FI: 1 } },
        { args: [[], 'status'], expect: {} },
      ],
      starter: 'export function countBy(rows, key) {\n  // your code here\n}\n',
      solution: code`
        export function countBy(rows, key) {
          const counts = {};
          for (const row of rows) counts[row[key]] = (counts[row[key]] ?? 0) + 1;
          return counts;
        }
      `,
      skills: ['data-transformation'],
      hints: ['Start with {} and add 1 to the bucket for row[key].'],
      explanation:
        'One pass with a bucket per distinct value is exactly what `SELECT status, COUNT(*) FROM orders GROUP BY status` computes. The `?? 0` starts a bucket the first time a value appears.',
    })),
    retrieve(COMPARATOR, fnEx({
      slug: 'totals-by',
      title: 'totalsBy: GROUP BY + SUM, sorted',
      prompt: code`
        Export \`totalsBy(orders)\` where orders are \`{ customer, total }\`. Return an array of \`{ customer, total }\`, one per customer with the summed totals, sorted by total **descending** (ties: customer name ascending). This is \`SELECT customer, SUM(total) AS total ... GROUP BY customer ORDER BY total DESC, customer\`.
      `,
      fn: 'totalsBy',
      cases: [
        {
          args: [[{ customer: 'ada', total: 50 }, { customer: 'grace', total: 20 }, { customer: 'ada', total: 130 }, { customer: 'linus', total: 1 }]],
          expect: [{ customer: 'ada', total: 180 }, { customer: 'grace', total: 20 }, { customer: 'linus', total: 1 }],
        },
        {
          args: [[{ customer: 'zed', total: 10 }, { customer: 'amy', total: 4 }, { customer: 'amy', total: 6 }]],
          expect: [{ customer: 'amy', total: 10 }, { customer: 'zed', total: 10 }],
        },
        { args: [[]], expect: [] },
      ],
      starter: 'export function totalsBy(orders) {\n  // your code here\n}\n',
      solution: code`
        export function totalsBy(orders) {
          const sums = new Map();
          for (const o of orders) sums.set(o.customer, (sums.get(o.customer) ?? 0) + o.total);
          return [...sums]
            .map(([customer, total]) => ({ customer, total }))
            .sort((a, b) => b.total - a.total || (a.customer < b.customer ? -1 : a.customer > b.customer ? 1 : 0));
        }
      `,
      skills: ['data-transformation'],
      hints: ['Group into a Map first, then turn the entries into objects.', 'Compare totals first and fall back to the name only when they are equal.'],
      explanation:
        'Grouping and sorting are separate steps, in SQL and in JS. The Map holds one running sum per customer. Turning its entries into objects is the projection, and the comparator is a two-key ORDER BY: `b.total - a.total` is zero on a tie, so `||` falls through to the name comparison.',
    })),
    retrieve(COPYING, pureFnEx({
      slug: 'sort-by-two-keys',
      title: 'ORDER BY two keys, without mutating',
      prompt: code`
        Export \`sortUsers(users)\` returning a NEW array of the \`{ name, country, age }\` users sorted by \`country\` ascending, then \`age\` descending. Do not change the input array.
      `,
      fn: 'sortUsers',
      cases: [
        {
          args: [[{ name: 'Ada', country: 'UK', age: 36 }, { name: 'Grace', country: 'US', age: 45 }, { name: 'Alan', country: 'UK', age: 41 }, { name: 'Linus', country: 'FI', age: 29 }]],
          expect: [{ name: 'Linus', country: 'FI', age: 29 }, { name: 'Alan', country: 'UK', age: 41 }, { name: 'Ada', country: 'UK', age: 36 }, { name: 'Grace', country: 'US', age: 45 }],
        },
        { args: [[{ name: 'B', country: 'US', age: 1 }, { name: 'A', country: 'US', age: 2 }]], expect: [{ name: 'A', country: 'US', age: 2 }, { name: 'B', country: 'US', age: 1 }] },
        { args: [[]], expect: [] },
      ],
      starter: 'export function sortUsers(users) {\n  // your code here\n}\n',
      solution: code`
        export function sortUsers(users) {
          return [...users].sort((a, b) => {
            if (a.country !== b.country) return a.country < b.country ? -1 : 1;
            return b.age - a.age;
          });
        }
      `,
      skills: ['data-transformation', 'immutability'],
      hints: ['Copy with [...users] before sorting.', 'Compare the first key; only when it ties, compare the second.'],
      explanation:
        '`ORDER BY country, age DESC` is a comparator that decides on the first key and uses the second only to break ties. Copying first matters because `sort` rearranges the array it is called on. A query result never reorders the stored table, and your JS should not reorder the caller\'s data either. The tests freeze the input, so an in-place `sort` fails.',
    })),
    retrieve(INDEX_BY_ID, fnEx({
      slug: 'attach-authors',
      tier: 'core',
      title: 'A JOIN by hand',
      prompt: code`
        Export \`withAuthors(posts, users)\` where posts are \`{ id, userId, title }\` and users are \`{ id, name }\`. Return \`[{ title, author }]\` in post order, where \`author\` is the matching user's name, or \`null\` when no user has that id (like a LEFT JOIN). Build an index of users by id first, rather than searching the users array for every post.
      `,
      fn: 'withAuthors',
      cases: [
        {
          args: [[{ id: 1, userId: 2, title: 'Hello' }, { id: 2, userId: 1, title: 'Intro' }, { id: 3, userId: 9, title: 'Orphan' }], [{ id: 1, name: 'Ada' }, { id: 2, name: 'Grace' }]],
          expect: [{ title: 'Hello', author: 'Grace' }, { title: 'Intro', author: 'Ada' }, { title: 'Orphan', author: null }],
        },
        { args: [[], [{ id: 1, name: 'Ada' }]], expect: [] },
      ],
      starter: 'export function withAuthors(posts, users) {\n  // your code here\n}\n',
      solution: code`
        export function withAuthors(posts, users) {
          const byId = new Map(users.map((u) => [u.id, u]));
          return posts.map((p) => ({ title: p.title, author: byId.get(p.userId)?.name ?? null }));
        }
      `,
      skills: ['data-transformation'],
      hints: ['new Map(users.map(u => [u.id, u])) builds the index.', 'Optional chaining plus ?? null handles a missing author.'],
      explanation:
        'Indexing users by id once and then looking each post up is a hash join: one pass over each list instead of a nested loop. Keeping orphan posts with `author: null` is LEFT JOIN behavior. An inner join would drop them instead. Databases choose between these strategies for you, and that choice is what indexes make fast.',
    })),
    retrieve(REDUCE, outputEx({
      slug: 'output-group-then-filter',
      title: 'Filter before or after grouping?',
      difficulty: 2,
      code: code`
        const orders = [
          { customer: 'ada', status: 'shipped', total: 50 },
          { customer: 'grace', status: 'cancelled', total: 200 },
          { customer: 'ada', status: 'shipped', total: 60 },
          { customer: 'grace', status: 'shipped', total: 30 },
        ];
        const sumBy = (rows) => rows.reduce((acc, o) => ({ ...acc, [o.customer]: (acc[o.customer] ?? 0) + o.total }), {});

        const filterFirst = sumBy(orders.filter((o) => o.status === 'shipped'));
        const groupFirst = sumBy(orders);
        const big = (sums) => Object.keys(sums).filter((c) => sums[c] >= 100).join(',') || 'none';
        console.log(big(filterFirst));
        console.log(big(groupFirst));
      `,
      skills: ['data-transformation'],
      hints: ['Grace has 230 in total, but only 30 of it shipped.'],
      explanation:
        'Filtering rows first (SQL `WHERE status = \'shipped\'`) leaves ada with 110 and grace with 30, so only ada reaches 100. Grouping all rows (no WHERE) gives grace 230 because her cancelled order counts, so both names print. The `>= 100` test on the sums is SQL\'s `HAVING`. Where you filter changes the answer.',
    })),
  ]
);
