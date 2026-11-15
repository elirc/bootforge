import { lesson, module_, quiz, writtenEx, flashcard, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { hunt, spotFix, fixEx, checkedQuiz, annotateViz, fence } from '../_reading.mjs';
import { ref, rubric, t, has } from './_local.mjs';
import { ASK_ORDERS, ORDERS, ORDERS_PRELUDE, ORDERS_DATA_NOTE, ASK_NOTES, NOTES, NOTES_PRELUDE, NOTES_DATA_NOTE } from './_bases.mjs';

const M = 'reviewing';
const REVIEW = ['code-reading', 'debugging'];

// ---------------------------------------------------------------------------------------------
// Lesson 1: plausible but wrong, and invented APIs
// ---------------------------------------------------------------------------------------------

const logicMd = `
## Reviewing a generated change against the ask

Generated code has a particular failure style. It is rarely nonsense. It is fluent, well named, sensibly commented, and wrong in **one** place: a boundary, a null, a time zone, or a call to a method that sounds right and does not exist. Fluency is not evidence. A reviewer who skims because "it looks like what I would have written" approves exactly these changes.

The general mechanics of tracing code and hunting bugs are taught in *Reading Unfamiliar Code* and the *Reading JavaScript / TypeScript / React / Node.js* courses. This lesson adds the frame that matters when an assistant wrote the diff: **review against the stated ask**. Put the brief next to the diff and tick each sentence off against a line of code, then run the sentences that name a boundary.

Four places to look first:

- **Boundaries.** First page, last partial page, page past the end, zero items, the cap. Off-by-one errors live here.
- **Null and missing.** "Null or missing means no discount" is one sentence in the ask and two different values in JavaScript. \`undefined\` in arithmetic gives \`NaN\`.
- **Time.** "The day of the order" needs a time zone. Slicing an ISO string gives the **UTC** day.
- **APIs that do not exist.** An assistant may produce a method or option that belongs to another language or library, or to no library at all. A missing method throws; an unknown **option** is often silently ignored, which is worse. The only reliable check is to run the code in your runtime and to read the documentation for the version you actually have installed.

### Worked example

The ask is the one used throughout this lesson (paging, totals and shop-local days for an orders list). Here is a correct version, annotated with the sentence of the ask that each region answers.

${annotateViz({
  title: 'orders-list.js, checked against the ask',
  code: ORDERS,
  regions: [
    { lines: [4, 7], kind: 'risk', label: '"not a positive integer falls back to its default"', note: 'Covers "abc", 0, -1 and 2.5 in one place. A looser check such as `n || fallback` lets negative pages through.' },
    { lines: [9, 12], kind: 'risk', label: '"missing or null discount means no discount", "never below 0"', note: '`??` handles both null and undefined; `Math.max(0, …)` handles a discount larger than the subtotal.' },
    { lines: [14, 17], kind: 'risk', label: '"calendar day in the shop\'s time zone"', note: 'The time zone is an input. `toISOString().slice(0, 10)` would silently give the UTC day.' },
    { lines: [21, 21], kind: 'note', label: '"capped at 100"', note: 'A cap is `Math.min`. Swapping it for `Math.max` turns the cap into a floor.' },
    { lines: [25, 26], kind: 'flow', label: '"page is 1-based"', note: 'Page 1 starts at index 0, and `slice` takes an end index, not a length.' },
    { lines: [37, 37], kind: 'flow', label: '"totalPages"', note: '5 orders with pageSize 2 need 3 pages: round **up**.' },
  ],
})}

Reading it this way, each line has a reason from the ask, and each sentence of the ask has a line. A sentence with no line is a missing feature; a line with no sentence is scope the ask did not request.

### Common mistakes

- Reviewing the code for style and "does it look right" instead of checking it against each sentence of the ask.
- Trusting a method because its name is conventional. \`orders.groupBy(...)\` reads perfectly and throws.
- Asking the assistant "are you sure this exists?" and treating the reply as verification. Run it.
- Testing only the example from the happy path, where generated code is at its most reliable.
`;

const orderHunts = await hunt(ORDERS, { prelude: ORDERS_PRELUDE, skills: ['pagination'] }, [
  { slug: 'spot-page-start', title: 'Page 1 skips the newest orders',
    from: 'const start = (page - 1) * pageSize;', to: 'const start = page * pageSize;',
    prompt: ASK_ORDERS + '\n\nIn the generated version below, the first page (`page=1`, `pageSize=2`) shows orders 3 and 2. The two newest orders, 5 and 4, never appear on any page. Click the line that breaks the ask.' + ORDERS_DATA_NOTE,
    driver: "const r = listOrders(DATA, { page: 1, pageSize: 2 }, TZ);\nconsole.log(ids(r), 'page', r.page, 'of', r.totalPages);", buggy: '[3,2] page 1 of 3', fixed: '[5,4] page 1 of 3',
    hints: ['The ask says `page` is 1-based. What index should page 1 start at?', 'Compute `start` by hand for `page = 1`.'],
    explanation: 'With a 1-based page, page 1 must start at index 0, so the offset is `(page - 1) * pageSize`. The generated line is the correct formula for a **0-based** page: plausible, common, and wrong for this ask. The one sentence "page is 1-based" is what lets you call it a bug rather than a style choice.' },
  { slug: 'spot-total-pages', title: 'The last order is unreachable',
    from: 'Math.ceil(matching.length / pageSize)', to: 'Math.floor(matching.length / pageSize)',
    prompt: ASK_ORDERS + '\n\nWith 5 orders and `pageSize=2`, the response says `totalPages: 2`, so the UI disables "Next" on page 2 and the oldest order can never be reached. Requesting page 3 directly still returns it. Click the line that breaks the ask.' + ORDERS_DATA_NOTE,
    driver: "const r = listOrders(DATA, { page: 3, pageSize: 2 }, TZ);\nconsole.log(ids(r), 'totalPages', r.totalPages);", buggy: '[1] totalPages 2', fixed: '[1] totalPages 3',
    hints: ['How many pages of 2 do 5 items need?'],
    explanation: 'A partial last page is still a page, so the count rounds **up**. `Math.floor` is right only when the total divides evenly, which is exactly the case a quick manual test tends to use (10 items, page size 5). Review with a total that leaves a remainder.' },
  { slug: 'spot-missing-discount', title: 'A total of NaN', skills: ['error-handling'],
    from: 'const discount = order.discountCents ?? 0;', to: 'const discount = order.discountCents;',
    prompt: ASK_ORDERS + '\n\nThe list shows `NaN` as the total of order 3. Orders 2 (discount `null`) and 4 (discount `0`) are fine. Click the line that breaks the ask.' + ORDERS_DATA_NOTE,
    driver: "console.log(listOrders(DATA, {}, TZ).items.map((o) => o.id + ':' + o.totalCents).join(' '));", buggy: '5:0 4:800 3:NaN 2:2000 1:4500', fixed: '5:0 4:800 3:1200 2:2000 1:4500',
    hints: ['Order 3 has no `discountCents` property at all. What is `1200 - undefined`?', 'Why does the `null` discount of order 2 still work?'],
    explanation: '`null` converts to 0 in subtraction, so a null discount happens to work, but a **missing** property is `undefined`, and `1200 - undefined` is `NaN`. The ask named both cases ("missing or null"); the generated code handled the one that needs no handling. `?? 0` covers both without turning a real discount of 0 into something else.' },
  { slug: 'spot-utc-day', title: 'Orders filed under tomorrow', skills: ['timestamps'],
    from: "const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });\n  return format.format(new Date(iso));", to: 'return new Date(iso).toISOString().slice(0, 10);',
    prompt: ASK_ORDERS + '\n\nThe shop is in New York. Order 1 was placed at 21:30 on 28 February local time (02:30 UTC on 1 March), but the list files it under **1 March**, so the February revenue report is short by one order. Click the line that breaks the ask.' + ORDERS_DATA_NOTE,
    driver: "console.log(listOrders(DATA, { status: 'paid' }, TZ).items.map((o) => o.id + ':' + o.day).join(' '));", buggy: '5:2026-03-05 4:2026-03-04 2:2026-03-02 1:2026-03-01', fixed: '5:2026-03-05 4:2026-03-04 2:2026-03-02 1:2026-02-28',
    hints: ['The function receives `timeZone`. Does it use it?', 'Which time zone is an ISO string ending in `Z` written in?'],
    explanation: 'Slicing the ISO string gives the **UTC** calendar day and ignores the `timeZone` parameter entirely. An unused parameter is a strong review signal: the ask mentioned the shop\'s time zone, the signature accepts it, and nothing reads it. The correct version formats the instant in the given zone.' },
  { slug: 'spot-cap-max', title: 'pageSize=2 returns everything',
    from: 'Math.min(toInt(query.pageSize, 20), MAX_PAGE_SIZE)', to: 'Math.max(toInt(query.pageSize, 20), MAX_PAGE_SIZE)',
    prompt: ASK_ORDERS + '\n\nA request with `pageSize=2` returns all 5 orders and reports `pageSize: 100`. Click the line that breaks the ask.' + ORDERS_DATA_NOTE,
    driver: "const r = listOrders(DATA, { pageSize: 2 }, TZ);\nconsole.log(r.items.length, 'items, pageSize', r.pageSize);", buggy: '5 items, pageSize 100', fixed: '2 items, pageSize 2',
    hints: ['"Capped at 100" means the result is never **more** than 100. Which of min/max does that?'],
    explanation: '`Math.max(x, 100)` returns at least 100, so the "cap" became a minimum. The line reads naturally ("max page size"), which is why it survives a skim. Check a cap with one value below it and one above it.' },
  { slug: 'spot-loose-int', title: 'page=-1 returns the middle of the list', skills: ['crud-validation'],
    from: 'return Number.isInteger(n) && n > 0 ? n : fallback;', to: 'return n || fallback;',
    prompt: ASK_ORDERS + '\n\nA request with `page=-1&pageSize=2` should fall back to page 1 (orders 5 and 4). Instead the response contains orders 4 and 3 and reports `page: -1`. Click the line that breaks the ask.' + ORDERS_DATA_NOTE,
    driver: "const r = listOrders(DATA, { page: '-1', pageSize: '2' }, TZ);\nconsole.log(ids(r), 'page', r.page);", buggy: '[4,3] page -1', fixed: '[5,4] page 1',
    hints: ['Which values does `n || fallback` replace, and which does it let through?', '`slice` accepts negative indexes.'],
    explanation: '`n || fallback` only replaces falsy values (`NaN` and `0`). A negative number, or `2.5`, passes straight through; the negative offset then makes `slice` count from the end of the array. The ask said "not a positive integer falls back", which needs an explicit integer and sign check.' },
]);

const inventedGroupBy = await spotFix({
  slug: 'spot-invented-groupby', title: 'A method that reads well and does not exist', skills: REVIEW,
  prompt: '**The ask the code was generated for:** *Add `countByStatus(orders)` returning an object that maps each status to the number of orders with that status.*\n\nThe dashboard endpoint that calls this function returns 500 with `TypeError: orders.groupBy is not a function`. Click the line that causes it.',
  code: code`
    // order-stats.js
    function countByStatus(orders) {
      const groups = orders.groupBy((order) => order.status);
      const counts = {};
      for (const [status, list] of Object.entries(groups)) {
        counts[status] = list.length;
      }
      return counts;
    }
  `,
  fixed: code`
    // order-stats.js
    function countByStatus(orders) {
      const groups = Object.groupBy(orders, (order) => order.status);
      const counts = {};
      for (const [status, list] of Object.entries(groups)) {
        counts[status] = list.length;
      }
      return counts;
    }
  `,
  check: { driver: "try {\n  console.log(JSON.stringify(countByStatus([{ status: 'paid' }, { status: 'open' }, { status: 'paid' }])));\n} catch (e) {\n  console.log(e.constructor.name + ': ' + e.message);\n}", buggy: 'TypeError: orders.groupBy is not a function', fixed: '{"paid":2,"open":1}' },
  hints: ['Arrays have `map`, `filter`, `reduce`... Is every method used here one of theirs?'],
  explanation: 'JavaScript arrays have no `groupBy` method. Recent runtimes provide the static `Object.groupBy(items, fn)` instead (check that the Node version you deploy has it; a plain loop works everywhere). The invented call is fluent and well named, and no amount of reading proves it exists. Running the function once does.',
});

const inventedGetOrDefault = await spotFix({
  slug: 'spot-invented-map-method', title: 'Borrowed from another language', skills: REVIEW,
  prompt: '**The ask the code was generated for:** *Add `tallyStock(movements)`: given `[{ sku, delta }]`, return a `Map` from each sku to the sum of its deltas.*\n\nThe nightly stock job crashes on its first movement with `TypeError: stock.getOrDefault is not a function`. Click the line that causes it.',
  code: code`
    // stock.js
    function tallyStock(movements) {
      const stock = new Map();
      for (const { sku, delta } of movements) {
        stock.set(sku, stock.getOrDefault(sku, 0) + delta);
      }
      return stock;
    }
  `,
  fixed: code`
    // stock.js
    function tallyStock(movements) {
      const stock = new Map();
      for (const { sku, delta } of movements) {
        stock.set(sku, (stock.get(sku) ?? 0) + delta);
      }
      return stock;
    }
  `,
  check: { driver: "try {\n  console.log([...tallyStock([{ sku: 'pen', delta: 5 }, { sku: 'ink', delta: 2 }, { sku: 'pen', delta: -3 }])].join(' '));\n} catch (e) {\n  console.log(e.constructor.name + ': ' + e.message);\n}", buggy: 'TypeError: stock.getOrDefault is not a function', fixed: 'pen,2 ink,2' },
  hints: ['Which methods does a JavaScript `Map` have for reading a value?'],
  explanation: 'A JavaScript `Map` has `get`, `set`, `has` and `delete`; `getOrDefault` is a method name from other languages\' map types. Generated code mixes ecosystems easily, because the name is likely even though it is wrong here. `stock.get(sku) ?? 0` is the JavaScript spelling.',
});

const inventedOption = await spotFix({
  slug: 'spot-invented-option', title: 'The option that is silently ignored', skills: [...REVIEW, 'date-math'],
  prompt: '**The ask the code was generated for:** *Add `exportRow(order)` producing one CSV line `id,day,total` where `day` is the UTC date as `YYYY-MM-DD` and `total` is in units with two decimals.*\n\nNothing throws, but the accounting import rejects the file: the exported line for order 7 is `7,3/1/2026,19.99` instead of `7,2026-03-01,19.99`. Click the line that causes it.',
  code: code`
    // export.js
    function exportRow(order) {
      const created = new Date(order.createdAt);
      const day = created.toLocaleDateString('en-US', { timeZone: 'UTC', format: 'YYYY-MM-DD' });
      const total = (order.totalCents / 100).toFixed(2);
      return [order.id, day, total].join(',');
    }
  `,
  fixed: code`
    // export.js
    function exportRow(order) {
      const created = new Date(order.createdAt);
      const day = created.toISOString().slice(0, 10);
      const total = (order.totalCents / 100).toFixed(2);
      return [order.id, day, total].join(',');
    }
  `,
  check: { driver: "console.log(exportRow({ id: 7, createdAt: '2026-03-01T12:00:00Z', totalCents: 1999 }));", buggy: '7,3/1/2026,19.99', fixed: '7,2026-03-01,19.99' },
  hints: ['Does `toLocaleDateString` have an option called `format`?', 'What does JavaScript do with an options property it does not know?'],
  explanation: '`toLocaleDateString` has no `format` option. Unknown properties in an options object are simply ignored, so the call succeeds and returns the locale\'s default `3/1/2026`. An invented **method** fails loudly; an invented **option** fails silently, and only comparing real output with the example in the ask reveals it. Here the ask wanted the UTC date, which is the first ten characters of `toISOString()`.',
});

const inventedSqlite = await spotFix({
  slug: 'spot-invented-db-api', title: 'The right call for a different library', skills: REVIEW,
  prompt: '**The ask the code was generated for:** *Add `findCustomerByEmail(db, email)` for our `node:sqlite` database (`db` is a `DatabaseSync`). Match case-insensitively; return the row or `null`.*\n\nEvery login attempt now fails with `TypeError: db.query is not a function`. Click the line that causes it.',
  code: code`
    // customers-repo.js
    function findCustomerByEmail(db, email) {
      const sql = 'SELECT id, email FROM customers WHERE lower(email) = lower(?)';
      const rows = db.query(sql, [email]);
      return rows[0] ?? null;
    }
  `,
  fixed: code`
    // customers-repo.js
    function findCustomerByEmail(db, email) {
      const sql = 'SELECT id, email FROM customers WHERE lower(email) = lower(?)';
      const rows = db.prepare(sql).all(email);
      return rows[0] ?? null;
    }
  `,
  check: { driver: "const { DatabaseSync } = await import('node:sqlite');\nconst db = new DatabaseSync(':memory:');\ndb.exec(\"CREATE TABLE customers (id INTEGER PRIMARY KEY, email TEXT NOT NULL)\");\ndb.exec(\"INSERT INTO customers (email) VALUES ('Ana@Example.com')\");\ntry {\n  console.log(JSON.stringify(findCustomerByEmail(db, 'ana@example.com')), JSON.stringify(findCustomerByEmail(db, 'nobody@example.com')));\n} catch (e) {\n  console.log(e.constructor.name + ': ' + e.message);\n}", buggy: 'TypeError: db.query is not a function', fixed: '{"id":1,"email":"Ana@Example.com"} null' },
  hints: ['The ask names the library. Which methods does a `node:sqlite` `DatabaseSync` have for running a query with parameters?'],
  explanation: '`query(sql, params)` is how several other database clients work, but `DatabaseSync` from `node:sqlite` has no such method: you `prepare` a statement and call `all`, `get` or `run` on it. The SQL itself was correct and parameterised, which makes the line look finished. The brief named the library; the review has to check the call against that library, not against database code in general.',
});

const tsAssertion = await spotFix({
  slug: 'spot-ts-non-null', title: 'The type error was silenced, not solved', lang: 'ts', skills: [...REVIEW, 'type-narrowing'],
  prompt: '**The ask the code was generated for:** *Add `emailFor(users, id)`: return the user\'s email, or `null` when there is no user with that id.*\n\nThe code compiles, but looking up an id that does not exist crashes with `TypeError: Cannot read properties of undefined (reading \'email\')` instead of returning `null`. Click the **two** lines that must change.',
  code: code`
    type User = { id: number; email: string };

    function emailFor(users: User[], id: number): string | null {
      const user = users.find((u) => u.id === id)!;
      return user.email;
    }
  `,
  fixed: code`
    type User = { id: number; email: string };

    function emailFor(users: User[], id: number): string | null {
      const user = users.find((u) => u.id === id);
      return user ? user.email : null;
    }
  `,
  check: { driver: "const users: User[] = [{ id: 1, email: 'ana@x.com' }, { id: 2, email: 'bo@x.com' }];\ntry {\n  console.log(emailFor(users, 2), emailFor(users, 9));\n} catch (e) {\n  console.log('TypeError: ' + (e as Error).message);\n}", buggy: "TypeError: Cannot read properties of undefined (reading 'email')", fixed: 'bo@x.com null' },
  hints: ['`find` returns `User | undefined`. What does the `!` after it tell the compiler?', 'The return type promises `null` for a missing user. Which line could ever return it?'],
  explanation: '`find` can return `undefined`, and the compiler said so. The generated code answered the compiler with a non-null assertion (`!`), which removes the error message and none of the risk: at run time the value is still `undefined`. In review, treat `!`, `as` and `any` in generated TypeScript as places where a check was skipped, and compare them with the ask: "or `null` when there is no user" has no line implementing it.',
});

const reactFilter = await spotFix({
  slug: 'spot-react-half-lowercase', title: 'Half of "case-insensitive"', lang: 'jsx', skills: [...REVIEW, 'react-rendering'],
  prompt: '**The ask the code was generated for:** *Add a `CustomerList` component with a filter box. Matching is case-insensitive on the name and ignores surrounding spaces. When nothing matches, show the text "No customers match".*\n\nWith customers Ana Lopez, Bo Chen and Joana Silva, typing `ANA` shows only **Joana Silva**. Ana Lopez is missing. Click the line that breaks the ask.\n\n*(The component runs in this platform\'s React simulator.)*',
  code: code`
    import { useState } from 'react';

    function CustomerList({ customers }) {
      const [query, setQuery] = useState('');
      const needle = query.trim().toLowerCase();
      const visible = customers.filter((c) => c.name.includes(needle));
      return (
        <div>
          <input aria-label="Filter customers" value={query} onChange={(e) => setQuery(e.target.value)} />
          {visible.length === 0 ? <p>No customers match</p> : <ul>{visible.map((c) => <li key={c.id}>{c.name} </li>)}</ul>}
        </div>
      );
    }
  `,
  fixed: code`
    import { useState } from 'react';

    function CustomerList({ customers }) {
      const [query, setQuery] = useState('');
      const needle = query.trim().toLowerCase();
      const visible = customers.filter((c) => c.name.toLowerCase().includes(needle));
      return (
        <div>
          <input aria-label="Filter customers" value={query} onChange={(e) => setQuery(e.target.value)} />
          {visible.length === 0 ? <p>No customers match</p> : <ul>{visible.map((c) => <li key={c.id}>{c.name} </li>)}</ul>}
        </div>
      );
    }
  `,
  check: { driver: "sim.render(<CustomerList customers={[{ id: 1, name: 'Ana Lopez' }, { id: 2, name: 'Bo Chen' }, { id: 3, name: 'Joana Silva' }]} />);\nsim.type('Filter customers', 'ANA');\nconsole.log(sim.text().trim());", buggy: 'Joana Silva', fixed: 'Ana Lopez Joana Silva' },
  hints: ['The query is lower-cased. What is it compared with?', 'Why does "Joana" match and "Ana" not?'],
  explanation: 'Only one side of the comparison was lower-cased. `"joana silva"` contains `ana` by luck of spelling, while `"Ana Lopez"` has a capital A that `"ana"` never matches. A quick manual test with a lowercase query and a lowercase match passes, so the bug hides behind a demo. The ask said "case-insensitive on the name": both the needle and the name must be normalised.',
});

const logic = lesson('plausible-but-wrong', 'Plausible but Wrong: Boundaries, Nulls, Dates & Invented APIs', logicMd, [
  quiz({
    slug: 'quiz-fluent-not-correct', title: 'What fluency tells you',
    prompt: 'A generated function is well named, neatly formatted and has a confident doc comment. What does that tell you about whether it meets the ask?',
    options: ['Nothing; it must still be checked against the ask', 'It is very likely correct, so a skim is enough', 'It was probably copied from a trusted library', 'It has most likely been tested already'],
    answer: 0,
    hints: ['Is polish produced by the same process that produces correctness?'],
    explanation: 'An assistant generates likely-looking text, and likely-looking code is polished whether or not its logic matches your requirements. Human reviewers use polish as a signal of care; with generated code that signal is always on, so it carries no information. Check each sentence of the ask instead.',
  }),
  flashcard({
    slug: 'card-review-against-ask', front: 'What does "review against the ask" mean in practice?',
    back: 'Put the brief beside the diff. Every sentence of the ask needs a line that implements it, and every line needs a sentence that asked for it. Then run the sentences that name a boundary.',
    explanation: 'A sentence with no line is a missing requirement; a line with no sentence is unrequested scope.',
    skills: ['code-reading'],
  }),
  ...orderHunts,
  await checkedQuiz({
    slug: 'quiz-run-the-example', title: 'Run the example from the ask', difficulty: 2, skills: ['code-reading', 'pagination'],
    prompt: ASK_ORDERS + '\n\nBefore approving the **correct** version shown in the lesson, you run one more example with the test data: paid orders only, `page=2`, `pageSize=3`. What does this print?\n\n' + fence("const r = listOrders(DATA, { status: 'paid', page: 2, pageSize: 3 }, TZ);\nconsole.log(ids(r), r.total, r.totalPages, r.items[0].day);") + ORDERS_DATA_NOTE,
    run: { title: 'page 2 of the paid orders', code: ORDERS + '\n\n' + ORDERS_PRELUDE + "\nconst r = listOrders(DATA, { status: 'paid', page: 2, pageSize: 3 }, TZ);\nconsole.log(ids(r), r.total, r.totalPages, r.items[0].day);", probes: { 25: ['page', 'pageSize', 'matching.length'] } },
    options: ['[1] 4 2 2026-02-28', '[1] 4 2 2026-03-01', '[2,1] 4 2 2026-03-02', '[1] 5 2 2026-02-28'],
    answer: '[1] 4 2 2026-02-28',
    hints: ['Four orders are paid. Newest first: 5, 4, 2, 1.', 'Order 1 was created at 02:30 UTC. What day is that in New York?'],
    explanation: 'Four of the five orders are paid, so `total` is 4 and three per page gives 2 pages. Page 2 holds the single remaining order, id 1. Its `day` is 28 February, because 02:30 UTC on 1 March is still the previous evening in New York. One run exercised the filter, the last partial page and the time zone at once.',
  }),
  inventedGroupBy,
  inventedGetOrDefault,
  inventedOption,
  inventedSqlite,
  quiz({
    slug: 'quiz-verify-api', title: 'Does this method exist?',
    prompt: 'A generated diff calls `response.json({ pretty: true })` on an object from a library you use but do not know well. What is the reliable way to find out whether that option exists?',
    options: [
      'Ask the assistant to confirm that it is sure',
      'Check that the name follows the library\'s naming style',
      'Run it and read the docs for your installed version',
      'Search the generated diff for a second use of it',
    ],
    answer: 2,
    hints: ['Which of these sources is independent of the thing that produced the claim?'],
    explanation: 'Only the runtime and the documentation for the version you have installed are independent evidence. Asking again produces another likely-sounding answer, which may be a confident "yes". A conventional name is precisely what an invented API has, and a second use in the same diff comes from the same source.',
  }),
  quiz({
    slug: 'quiz-silent-option', title: 'Loud and quiet failures',
    prompt: 'Why is an invented **option** (an unknown property in an options object) usually more dangerous than an invented **method**?',
    options: ['Options objects are slower to evaluate than method calls', 'Linters refuse to analyse options objects at all', 'An unknown option makes the whole call return `undefined`', 'It is typically ignored without any error'],
    answer: 3,
    hints: ['What happened in the CSV export exercise when `format` was passed?'],
    explanation: 'Calling a method that does not exist throws a `TypeError` the first time the line runs. An unknown option is normally just ignored: the call succeeds and behaves as if the option were absent. Nothing fails until someone compares the actual output with what the ask required.',
  }),
  tsAssertion,
  reactFilter,
  matchEx({
    slug: 'match-review-probes', title: 'Sentence of the ask → input to try',
    prompt: 'Match each sentence from an ask to the input that most directly tests it.',
    pairs: [
      ['"`page` is 1-based"', 'page=1 must contain the first item'],
      ['"capped at 100"', 'pageSize=500'],
      ['"a missing discount means no discount"', 'an order without that field'],
      ['"the day in the shop\'s time zone"', 'an order placed just after midnight UTC'],
      ['"returns `null` when not found"', 'an id that does not exist'],
    ],
    hints: ['For each sentence, pick the input sitting exactly on the boundary it describes.'],
    explanation: 'Every requirement suggests the input that would expose its most likely wrong implementation: the first page for a base-0/base-1 mix-up, a value above the cap, an absent field, an instant where UTC and local dates differ, and a lookup that misses. Choosing these inputs is most of the skill of reviewing generated logic.',
    skills: ['testing'],
  }),
  stepsEx({
    slug: 'steps-review-page-count', title: 'Worked example: three inputs, one review',
    prompt: 'The ask: *"Add `pageCount(total, pageSize)`: the number of pages needed to show `total` items. Zero items need zero pages."* The assistant returned one line and a note saying it was tested with 45 items. Review it step by step.',
    steps: [
      { text: 'The generated code:\n\n' + fence('function pageCount(total, pageSize) {\n  return Math.floor(total / pageSize) + 1;\n}') + '\n\nThe note says `pageCount(45, 20)` returns 3, which is correct. You get to choose the next input.',
        question: 'Which input is most likely to expose a problem?', options: ['A total that divides evenly, such as 40', 'Another typical total, such as 47', 'A very large total, such as 4,500,000'], answer: 0 },
      { text: '`pageCount(40, 20)` is `Math.floor(2) + 1`, which is **3**. Forty items fit on 2 pages, so the function reports an empty third page. The tested input, 45, was one where "floor, plus one" happens to equal "round up".\n\nThe ask names one more boundary explicitly.',
        question: 'What does `pageCount(0, 20)` return with this code?', options: ['0', '1', 'NaN'], answer: 1 },
      { text: '`Math.floor(0 / 20) + 1` is **1**, but the ask says zero items need zero pages. Two of three boundary inputs fail, and the one input mentioned in the note passes.',
        question: 'Which replacement satisfies all three inputs?', options: ['`Math.round(total / pageSize)`', '`Math.floor(total / pageSize)`', '`Math.ceil(total / pageSize)`'], answer: 2 },
      { text: '`Math.ceil` gives 3 for 45, 2 for 40 and 0 for 0. The review took three inputs, each chosen from a sentence of the ask or from a boundary. The note "tested with 45 items" was true and proved very little: it described an input chosen where the code was already right.' },
    ],
    hints: ['Even division and zero are the classic boundaries of any "how many pages" formula.'],
    explanation: 'The generated formula is a familiar idiom that is right whenever there is a remainder and wrong when there is none. A report of one passing input is evidence only about that input. Reviewing against the ask means choosing the inputs yourself: the exact multiple, the zero case named in the ask, and a typical value.',
    skills: ['pagination'],
  }),
  fixEx({
    slug: 'fix-cache-key', title: 'Fix the generated cache key', skills: ['debugging', 'caching'],
    reviewOf: ref(M, 'plausible-but-wrong', 'fix-daily-revenue'),
    prompt: '**The ask the code was generated for:** *Add `ordersCacheKey(params)` for the orders list cache. `params` is a flat object of query parameters. The key must be identical for the same parameters regardless of the order in which the keys were added, and different when any value differs. Format: `orders:` followed by the JSON of the parameters with keys in alphabetical order.*\n\nThe cache hit rate is far lower than expected: `{ status: "paid", page: 2 }` and `{ page: 2, status: "paid" }` produce different keys. Find out why the generated code does not do what its author believed, and fix it.',
    buggy: `export function ordersCacheKey(params) {
  // sortKeys makes the output independent of insertion order
  return 'orders:' + JSON.stringify(params, { sortKeys: true });
}
`,
    fixed: `export function ordersCacheKey(params) {
  // An array replacer lists the keys to include, in the order to write them.
  return 'orders:' + JSON.stringify(params, Object.keys(params).sort());
}
`,
    tests: [
      t('same parameters in a different order give the same key', has('ordersCacheKey') + "assert.equal(mod.ordersCacheKey({ status: 'paid', page: 2 }), mod.ordersCacheKey({ page: 2, status: 'paid' }));"),
      t('the key has the documented format', has('ordersCacheKey') + "assert.equal(mod.ordersCacheKey({ status: 'paid', page: 2 }), 'orders:{\"page\":2,\"status\":\"paid\"}');"),
      t('different values give different keys', has('ordersCacheKey') + "assert.notEqual(mod.ordersCacheKey({ page: 1, status: 'paid' }), mod.ordersCacheKey({ page: 2, status: 'paid' }));\nassert.notEqual(mod.ordersCacheKey({ q: 'a' }), mod.ordersCacheKey({ q: 'b' }));"),
      t('three keys, and an empty object', has('ordersCacheKey') + "assert.equal(mod.ordersCacheKey({ sort: 'date', q: 'ink', page: 1 }), 'orders:{\"page\":1,\"q\":\"ink\",\"sort\":\"date\"}');\nassert.equal(mod.ordersCacheKey({}), 'orders:{}');"),
      t('does not modify the params object', has('ordersCacheKey') + "const p = Object.freeze({ b: 1, a: 2 });\nmod.ordersCacheKey(p);\nassert.deepStrictEqual(Object.keys(p), ['b', 'a']);"),
    ],
    hints: ['Run `JSON.stringify({ b: 1, a: 2 }, { sortKeys: true })`. Did the option do anything?', 'The second argument of `JSON.stringify` is a *replacer*: a function, or an **array of key names**. An object is neither.', 'An array replacer also fixes the order: pass the sorted keys.'],
    explanation: '`JSON.stringify` has no `sortKeys` option. Its second parameter is a replacer, which must be a function or an array; any other value is ignored, so the generated call behaves exactly like `JSON.stringify(params)` and keeps insertion order. The confident comment above it describes what the author intended, not what the code does. Passing the sorted key names as an array replacer writes the properties in that order (for a flat object, which is what the ask specified).',
  }),
  fixEx({
    slug: 'fix-daily-revenue', title: 'Review and repair: daily revenue', difficulty: 3, skills: ['debugging', 'date-math'],
    prompt: '**The ask the code was generated for:** *Add `dailyRevenue(orders, from, to)`. `from` and `to` are UTC days as `YYYY-MM-DD` strings, **both inclusive**. Each order is `{ status, paidAt, totalCents }`; `paidAt` is an ISO UTC string for paid orders and `null` otherwise. Return one entry `{ day, cents }` for **every** day in the range, in ascending order, where `cents` is the sum of `totalCents` of the orders with status `"paid"` that were paid on that day (0 when there are none).*\n\nThe generated function below was merged after a skim. Review it against each sentence of the ask and fix everything that does not match. There is more than one defect.',
    buggy: `export function dailyRevenue(orders, from, to) {
  const totals = new Map();
  for (const order of orders) {
    const day = order.paidAt.slice(0, 10);
    totals.set(day, totals.getOrDefault(day, 0) + order.totalCents);
  }
  const days = [];
  const end = new Date(to + 'T00:00:00Z');
  for (let d = new Date(from + 'T00:00:00Z'); d < end; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10);
    days.push({ day, cents: totals.get(day) });
  }
  return days;
}
`,
    fixed: `export function dailyRevenue(orders, from, to) {
  const totals = new Map();
  for (const order of orders) {
    if (order.status !== 'paid') continue;
    const day = order.paidAt.slice(0, 10);
    totals.set(day, (totals.get(day) ?? 0) + order.totalCents);
  }
  const days = [];
  const end = new Date(to + 'T00:00:00Z');
  for (let d = new Date(from + 'T00:00:00Z'); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10);
    days.push({ day, cents: totals.get(day) ?? 0 });
  }
  return days;
}
`,
    tests: [
      t('sums paid orders on the same day', has('dailyRevenue') + "assert.deepStrictEqual(mod.dailyRevenue([{ status: 'paid', paidAt: '2026-03-01T09:00:00Z', totalCents: 500 }, { status: 'paid', paidAt: '2026-03-01T17:30:00Z', totalCents: 250 }], '2026-03-01', '2026-03-01'), [{ day: '2026-03-01', cents: 750 }]);"),
      t('the end day is included', has('dailyRevenue') + "assert.deepStrictEqual(mod.dailyRevenue([{ status: 'paid', paidAt: '2026-03-02T09:00:00Z', totalCents: 100 }, { status: 'paid', paidAt: '2026-03-01T09:00:00Z', totalCents: 40 }], '2026-03-01', '2026-03-02'), [{ day: '2026-03-01', cents: 40 }, { day: '2026-03-02', cents: 100 }]);"),
      t('days without revenue are present with cents 0', has('dailyRevenue') + "assert.deepStrictEqual(mod.dailyRevenue([{ status: 'paid', paidAt: '2026-03-03T09:00:00Z', totalCents: 100 }], '2026-03-01', '2026-03-03'), [{ day: '2026-03-01', cents: 0 }, { day: '2026-03-02', cents: 0 }, { day: '2026-03-03', cents: 100 }]);"),
      t('orders that are not paid are ignored, including a null paidAt', has('dailyRevenue') + "assert.deepStrictEqual(mod.dailyRevenue([{ status: 'open', paidAt: null, totalCents: 999 }, { status: 'refunded', paidAt: '2026-03-01T10:00:00Z', totalCents: 300 }, { status: 'paid', paidAt: '2026-03-01T11:00:00Z', totalCents: 200 }], '2026-03-01', '2026-03-01'), [{ day: '2026-03-01', cents: 200 }]);"),
      t('crosses a month boundary and ignores orders outside the range', has('dailyRevenue') + "assert.deepStrictEqual(mod.dailyRevenue([{ status: 'paid', paidAt: '2026-02-26T10:00:00Z', totalCents: 1 }, { status: 'paid', paidAt: '2026-02-28T23:59:59Z', totalCents: 70 }, { status: 'paid', paidAt: '2026-03-01T00:00:00Z', totalCents: 30 }], '2026-02-27', '2026-03-01'), [{ day: '2026-02-27', cents: 0 }, { day: '2026-02-28', cents: 70 }, { day: '2026-03-01', cents: 30 }]);"),
      t('no orders at all still returns every day', has('dailyRevenue') + "assert.deepStrictEqual(mod.dailyRevenue([], '2026-03-30', '2026-03-31'), [{ day: '2026-03-30', cents: 0 }, { day: '2026-03-31', cents: 0 }]);"),
    ],
    hints: ['Take the ask one sentence at a time: "both inclusive", "status paid", "`paidAt` is null otherwise", "0 when there are none". Find the line for each.', 'One call uses a method that JavaScript `Map` does not have. Run the function once to see which.', 'Four changes: skip orders that are not paid, read the running total with `get` and `?? 0`, make the loop condition include the end day, and default a day without revenue to 0.'],
    explanation: 'Each defect corresponds to one sentence of the ask. `getOrDefault` is not a `Map` method, so the function threw on its first order. Nothing filtered on status, so open orders with `paidAt: null` crashed `slice` and refunded ones were counted. `d < end` made the range exclusive of the last day, and a day without orders produced `undefined` instead of 0. None of these is visible from the shape of the code; each appears as soon as the corresponding sentence is turned into an input.',
  }),
]);

// ---------------------------------------------------------------------------------------------
// Lesson 2: swallowed errors, missing scopes, unsafe SQL, hollow tests, extra code
// ---------------------------------------------------------------------------------------------

const safetyMd = `
## The defects that pass a demo

The bugs in the previous lesson show up when you try the right input. The ones in this lesson survive a demo, because the happy path works. They are also the ones with the highest cost, so a review of a generated change looks for each of them **by name**.

- **Missing authorization or tenant scope.** The query finds the row by id and forgets to ask *whose* row it is. Every statement that touches a tenant's data needs the tenant in its \`WHERE\` clause, and every restricted action needs its role check. (*Web Security & Auth Fundamentals* covers the attack, known as IDOR, in depth. Here you practise noticing its absence in a diff.)
- **SQL built by concatenation.** A value glued into the SQL text instead of bound to a placeholder. It works for \`road\` and breaks, or worse, for \`ana's\`.
- **Swallowed errors and silent fallbacks.** A \`catch\` that returns success, or a default that hides invalid input. Generated code favours "always returns something" because that looks robust.
- **Hollow tests.** A test that asserts nothing meaningful (\`assert.ok(result)\`), or that computes its expected value with the same logic as the implementation. Such a test can only pass.
- **Extra code.** A new dependency for one line of work, configuration nobody asked for, an abstraction with a single user. Each is more to review, own and keep updated.
- **Comments that disagree with the code.** A confident comment is generated as easily as a wrong line. When they differ, the code is what runs.

### Worked example

The ask: *"Members may archive their own projects."* The generated handler and its test:

~~~js
// Archives the project. Only the owner may do this.
function archiveProject(db, user, id) {
  try {
    db.prepare('UPDATE projects SET archived = 1 WHERE id = ?').run(id);
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

function testArchive() {
  const result = archiveProject(db, owner, 1);
  assert.ok(result);
}
~~~

Walk through it with the list above. The comment says "only the owner", but no line mentions \`user\`: the parameter is unused, which is the quickest scope check there is. The \`WHERE\` clause has an id and no owner, so any member can archive any project. The \`catch\` returns the same value as success, so a failed update is reported as done. The test asserts only that an object came back, which is true for both branches, for every user, and for a project that does not exist. Four findings in twelve lines, and the demo ("the owner archives project 1") works perfectly.

### Common mistakes

- Verifying that the right user **can** do the thing and never that the wrong user **cannot**.
- Accepting "tests included" without reading what the tests assert.
- Reading a comment as documentation of behaviour. It documents intent at best.
- Waving through a new dependency because the code using it is short.
`;

const noteHunts = await hunt(NOTES, { prelude: NOTES_PRELUDE }, [
  { slug: 'spot-note-idor', title: 'Reading another organisation\'s note', skills: ['authorization'],
    from: "FROM notes WHERE id = ? AND org_id = ?').get(id, user.orgId);", to: "FROM notes WHERE id = ?').get(id);",
    prompt: ASK_NOTES + '\n\nAna (organisation 1) opens `/notes/3` by changing the number in the URL and sees the "Salaries" note of organisation 2. Click the line that breaks the ask.' + NOTES_DATA_NOTE,
    driver: "show(getNote(db, ana, 3));\nshow(getNote(db, ana, 1).title);", buggy: '{"id":3,"org_id":2,"title":"Salaries","body":"confidential"}\n"Roadmap"', fixed: 'null\n"Roadmap"',
    hints: ['The function receives `user`. Is it used?', 'Compare the comment above the function with its `WHERE` clause.'],
    explanation: 'The lookup is by id alone, so any signed-in user can read any note by guessing ids. The comment still promises "only if it belongs to the caller\'s organisation", and the `user` parameter is accepted and never read. Both are visible without running anything. The happy path (Ana reads her own note) works in both versions, which is why this survives a demo.' },
  { slug: 'spot-note-concat', title: 'Search crashes on an apostrophe', skills: ['injection-defense'],
    from: ".prepare('SELECT id, title FROM notes WHERE org_id = ? AND instr(lower(title), lower(?)) > 0 ORDER BY id')\n    .all(user.orgId, term);", to: ".prepare(\"SELECT id, title FROM notes WHERE org_id = ? AND instr(lower(title), lower('\" + term + \"')) > 0 ORDER BY id\")\n    .all(user.orgId);",
    prompt: ASK_NOTES + '\n\nSearching for `road` works. Searching for `ana\'s` returns a 500 with `near "s": syntax error`. Click the **two** lines that must change.' + NOTES_DATA_NOTE,
    driver: "show(searchNotes(db, ana, 'road').map((n) => n.id));\ntry {\n  show(searchNotes(db, ana, \"ana's\").length);\n} catch (e) {\n  console.log('500: ' + e.message);\n}", buggy: '[1]\n500: near "s": syntax error', fixed: '[1]\n0',
    hints: ['Where does `term` end up: in the SQL text, or in the list of bound values?'],
    explanation: 'The search term is concatenated into the SQL string, so its apostrophe ends the string literal early and the rest is parsed as SQL. The crash is the harmless symptom; the same hole lets a crafted term change the meaning of the `WHERE` clause and escape the organisation filter. The ask said "placeholders for every value", and one value out of two was bound. Check **each** value in a query, not the query as a whole.' },
  { slug: 'spot-note-swallow', title: 'The import that always succeeds', skills: ['error-handling'],
    from: "return { ok: false, status: 400, error: 'import failed: ' + error.message };", to: 'return { ok: true, imported: 0 };',
    prompt: ASK_NOTES + '\n\nA user imports two notes, one of which has no title. The UI shows a green "Import complete" banner, but neither note exists afterwards. Click the line that breaks the ask.' + NOTES_DATA_NOTE,
    driver: "const r = importNotes(db, ana, [{ title: 'Budget' }, { title: null }]);\nconsole.log('ok:', r.ok, '|', r.error ?? 'no error reported');\nshow(searchNotes(db, ana, 'budget').length);", buggy: 'ok: true | no error reported\n0', fixed: 'ok: false | import failed: NOT NULL constraint failed: notes.title\n0',
    hints: ['Follow the path taken when `insert.run` throws.'],
    explanation: 'The rollback is correct, and then the `catch` reports success. The caller cannot distinguish "nothing to import" from "the import failed", so the user is told their data was saved. A `catch` block that returns the success shape is the signature of a swallowed error. The ask said the import "must report a failure".' },
  { slug: 'spot-note-fallback', title: 'A blank title becomes "Untitled"', skills: ['crud-validation'],
    from: "return { ok: false, status: 400, error: 'title is required' };", to: "patch = { ...patch, title: 'Untitled' };",
    prompt: ASK_NOTES + '\n\nA user accidentally clears the title field of the "Roadmap" note and presses Save. Instead of a validation message, the save succeeds and the note is now called "Untitled". Click the line that breaks the ask.' + NOTES_DATA_NOTE,
    driver: "const r = updateNote(db, ana, 1, { title: '   ' });\nconsole.log(r.status, getNote(db, ana, 1).title);", buggy: '200 Untitled', fixed: '400 Roadmap',
    hints: ['What does the ask say should happen for a blank title?', 'The comment above the function still describes the asked-for behaviour.'],
    explanation: 'Instead of rejecting the invalid input, the code quietly substitutes a default and carries on, destroying the real title. Silent fallbacks look friendly ("it never fails") and turn user mistakes into data loss. The comment above the function still says "400 for a blank title": comment and code disagree, and the code is what runs.' },
  { slug: 'spot-note-role', title: 'Members can delete', skills: ['authorization'],
    from: "if (user.role !== 'admin') return { ok: false, status: 403, error: 'admins only' };", to: "if (!user) return { ok: false, status: 401, error: 'sign in first' };",
    prompt: ASK_NOTES + '\n\nAna is a **member**, not an admin, yet her delete request for note 2 returns 204 and the note is gone. Click the line that breaks the ask.' + NOTES_DATA_NOTE,
    driver: "console.log(deleteNote(db, ana, 2).status, getNote(db, bo, 2) === null ? 'note 2 is gone' : 'note 2 still exists');", buggy: '204 note 2 is gone', fixed: '403 note 2 still exists',
    hints: ['The comment says "Admins only". Which line enforces it?'],
    explanation: 'The check verifies that *someone* is signed in (authentication) and never looks at the role (authorization). The organisation scope in the `DELETE` is still correct, so the function looks carefully written. "Admins only" survives only in the comment. When a requirement appears in a comment and in no condition, the requirement is not implemented.' },
]);

const mirrorTest = await spotFix({
  slug: 'spot-mirror-test', title: 'A test that agrees with the bug', format: 'test-writing', skills: ['testing', 'code-reading'],
  prompt: '**The ask the code was generated for:** *Add `slugify(title)`: trim, lower-case, turn every run of characters that are not letters or digits into a single `-`, and never start or end with `-`. Include a test.*\n\nThe assistant reported "test passes", and it does. But `slugify("  Hello,  World! ")` returns `--hello,--world!-`, which is clearly not what was asked. Click the line of the **test** that makes it unable to notice.',
  code: code`
    import assert from 'node:assert/strict';

    function slugify(title) {
      return title.toLowerCase().replace(/ /g, '-');
    }

    function testSlugify() {
      const title = '  Hello,  World! ';
      const expected = title.toLowerCase().replace(/ /g, '-');
      assert.equal(slugify(title), expected);
      return 'slugify test passed';
    }
  `,
  fixed: code`
    import assert from 'node:assert/strict';

    function slugify(title) {
      return title.toLowerCase().replace(/ /g, '-');
    }

    function testSlugify() {
      const title = '  Hello,  World! ';
      const expected = 'hello-world';
      assert.equal(slugify(title), expected);
      return 'slugify test passed';
    }
  `,
  check: { driver: "try {\n  console.log(testSlugify());\n} catch (e) {\n  console.log('FAILED: ' + e.message.split('\\n')[0]);\n}", buggy: 'slugify test passed', fixed: 'FAILED: Expected values to be strictly equal:' },
  fixTitle: 'A test that can fail',
  hints: ['Where does the expected value come from?', 'If `slugify` had a bug, would `expected` have the same bug?'],
  explanation: 'The test computes its expected value with the same expression as the implementation, so it compares the code with itself and passes for any behaviour, including the wrong one. With the expected value written out from the ask (`hello-world`), the test fails, which is the correct result: it has exposed that `slugify` is not finished. A passing test is only evidence if it could have failed.',
});

const emptyAssert = await spotFix({
  slug: 'spot-assert-nothing', title: 'A test that asserts nothing', format: 'test-writing', skills: ['testing', 'code-reading'],
  prompt: '**The ask the code was generated for:** *Add `applyCoupon(cart, coupon, today)`. A valid coupon takes `percent` off the total (never below 0) and returns `applied: true`. An **expired** coupon leaves the total unchanged and returns `applied: false`. Include a test for the expired case.*\n\nCustomers are shown "Coupon applied!" for expired coupons. The generated test for exactly that case passes. Click the line of the test that lets the bug through.',
  code: code`
    import assert from 'node:assert/strict';

    function applyCoupon(cart, coupon, today) {
      if (coupon.expires < today) return { totalCents: cart.totalCents, applied: true };
      const off = Math.round((cart.totalCents * coupon.percent) / 100);
      return { totalCents: Math.max(0, cart.totalCents - off), applied: true };
    }

    function testExpiredCoupon() {
      const coupon = { percent: 20, expires: '2026-01-31' };
      const result = applyCoupon({ totalCents: 1000 }, coupon, '2026-02-01');
      assert.ok(result);
      return 'expired-coupon test passed';
    }
  `,
  fixed: code`
    import assert from 'node:assert/strict';

    function applyCoupon(cart, coupon, today) {
      if (coupon.expires < today) return { totalCents: cart.totalCents, applied: true };
      const off = Math.round((cart.totalCents * coupon.percent) / 100);
      return { totalCents: Math.max(0, cart.totalCents - off), applied: true };
    }

    function testExpiredCoupon() {
      const coupon = { percent: 20, expires: '2026-01-31' };
      const result = applyCoupon({ totalCents: 1000 }, coupon, '2026-02-01');
      assert.deepEqual(result, { totalCents: 1000, applied: false });
      return 'expired-coupon test passed';
    }
  `,
  check: { driver: "try {\n  console.log(testExpiredCoupon());\n} catch (e) {\n  console.log('FAILED: ' + e.message.split('\\n')[0]);\n}", buggy: 'expired-coupon test passed', fixed: 'FAILED: Expected values to be strictly deep-equal:' },
  fixTitle: 'Assert the behaviour from the ask',
  hints: ['What would have to be true for `assert.ok(result)` to fail?', 'The ask states the exact result for an expired coupon.'],
  explanation: '`assert.ok(result)` only checks that something truthy came back, and every branch of `applyCoupon` returns an object. The test has the right name and the right setup and checks none of the behaviour. Asserting the exact result from the ask makes the test fail, pointing at the real bug in line 4 (`applied: true` for an expired coupon). The implementation is deliberately left unfixed here: the exercise is about the test.',
});

const safety = lesson('defects-that-pass-a-demo', 'Swallowed Errors, Missing Scopes, Unsafe SQL & Hollow Tests', safetyMd, [
  quiz({
    slug: 'quiz-unused-param', title: 'The fastest scope check',
    prompt: 'A generated function has the signature `getInvoice(db, user, id)`. Which observation, made without running anything, most strongly suggests a missing authorization check?',
    options: ['The function is shorter than ten lines', 'The SQL statement uses a placeholder for `id`', 'The `user` parameter is never read in the body', 'The function has no doc comment above it'],
    answer: 2,
    hints: ['What would a scope check need to read?'],
    explanation: 'A function that receives the signed-in user and never uses it cannot be checking whose invoice it returns. It is the cheapest authorization review there is: search the body for the parameter. A placeholder for `id` prevents injection, but says nothing about ownership.',
    skills: ['authorization'],
  }),
  ...noteHunts,
  flashcard({
    slug: 'card-negative-case', front: 'When reviewing an access rule in generated code, which case must you try that a demo never shows?',
    back: 'The **wrong** user: someone from another organisation, or without the role, attempting the action. Then check that nothing changed.',
    explanation: 'A missing check does not break the allowed case, so only a denied case can reveal it.',
    skills: ['authorization'],
  }),
  mirrorTest,
  emptyAssert,
  quiz({
    slug: 'quiz-mirror-test', title: 'Why the mirror test passes',
    prompt: 'A generated test computes `const expected = items.reduce((s, i) => s + i.price * i.qty, 0) * 1.2;` and compares it with `orderTotal(items)`, whose body contains the same expression. What can this test detect?',
    options: ['Any error in how tax is applied to the order', 'Only that the two copies of the formula differ', 'Rounding errors in the multiplication by 1.2', 'Whether 20% is the correct tax rate to use'],
    answer: 1,
    hints: ['If the formula is wrong, what value does `expected` have?'],
    explanation: 'Because the expected value is produced by the same formula, a wrong formula yields a matching wrong expectation. The test can only fail if someone later changes one copy and not the other. An expected value must come from an independent source: the ask, a hand calculation, or a known example.',
    skills: ['testing'],
  }),
  spotEx({
    slug: 'spot-needless-dependency', title: 'A package for one line', format: 'pr-review',
    prompt: '**The ask the code was generated for:** *Add `normalizeTags(tags)`: trim and lower-case each tag, drop empty ones, remove duplicates, keep first-seen order. No new packages.*\n\nThe behaviour is right, but the diff also adds `"lodash"` to `package.json`. Click the **two** lines of this file that would have to change to honour the constraint.',
    code: code`
      // tags.js
      import _ from 'lodash';

      export function normalizeTags(tags) {
        const cleaned = tags
          .map((tag) => tag.trim().toLowerCase())
          .filter((tag) => tag !== '');
        return _.uniq(cleaned);
      }
    `,
    bugLines: [2, 8],
    hints: ['Which line brings the package in, and which line uses it?', 'What built-in collection keeps one copy of each value in insertion order?'],
    explanation: 'The import and the single call that uses it are the whole reason for the new dependency. `[...new Set(cleaned)]` removes duplicates and keeps first-seen order with nothing installed. A dependency is not free because its call site is short: it is code your team did not review, must keep updated, and ships to production. The ask also said "no new packages", so this is a constraint violation, not a matter of taste.',
  }),
  quiz({
    slug: 'quiz-over-engineering', title: 'More than was asked',
    prompt: 'You asked for "a function that formats a price in USD". The assistant returned a `CurrencyFormatterFactory`, a plugin registry, and configuration for 12 currencies: 140 lines, all apparently working. What is the best response?',
    options: [
      'Merge it, since extra flexibility cannot do any harm',
      'Merge it, but leave a comment that it is larger than needed',
      'Keep it and write tests for all twelve currencies yourself',
      'Ask for the smallest version that meets the acceptance criteria',
    ],
    answer: 3,
    hints: ['Who has to review, test and maintain the 130 extra lines?'],
    explanation: 'Every line merged is a line you are accountable for, whether or not anyone needed it. Unrequested abstraction multiplies the review surface and the places a bug can hide, and it encodes guesses about future requirements. Sending it back with "only USD, one function, no registry" is cheaper than verifying twelve currencies nobody asked for.',
  }),
  quiz({
    slug: 'quiz-comment-vs-code', title: 'When comment and code disagree',
    prompt: 'A generated function carries the comment `// Retries up to 3 times with backoff`. The body calls `fetchReport()` once inside a `try` and returns `null` from the `catch`. What should the review conclude?',
    options: ['The retry logic must live in `fetchReport` itself', 'The comment is authoritative, so the behaviour is fine', 'There is no retry, and the failure is being swallowed', 'Comments in generated code can always be ignored'],
    answer: 2,
    hints: ['Which of the two, comment or code, is executed?'],
    explanation: 'The code is what runs: one attempt, and a `null` that hides the error. The comment describes an intention that was never implemented. It is still useful to the reviewer, as a statement of what was supposed to be there, which is why ignoring comments entirely is also wrong. Assuming the retry lives elsewhere would need evidence from reading `fetchReport`.',
    skills: ['error-handling'],
  }),
  matchEx({
    slug: 'match-finding-names', title: 'Name the finding',
    prompt: 'Match each line from a generated diff to the review finding it deserves.',
    pairs: [
      ['`catch { return []; }`', 'Swallowed error'],
      ['`"... WHERE name = \'" + name + "\'"`', 'Value concatenated into SQL'],
      ['`WHERE id = ?` in a multi-tenant table', 'Missing tenant scope'],
      ['`assert.ok(result !== undefined)`', 'Assertion that cannot fail usefully'],
      ['`const qty = Number(input) || 1;`', 'Silent fallback for invalid input'],
      ['`import padLeft from "bootforge-pad";`', 'Unnecessary dependency'],
    ],
    hints: ['Ask of each line: what goes wrong, and who finds out?'],
    explanation: 'Having a name for each pattern makes it findable: you can scan a diff for every `catch`, every string concatenation near SQL, every `WHERE` on a tenant table, every assertion, every `||` default and every new import. Each is a place where generated code tends to choose "looks robust" over "is correct".',
    skills: ['code-reading'],
  }),
  stepsEx({
    slug: 'steps-review-order', title: 'Worked example: the order of a review',
    prompt: 'A generated pull request arrives: 6 files, a summary saying "Implements note sharing. Adds tests. All tests pass." Decide how to review it.',
    steps: [
      { text: 'You have the brief you wrote, the summary, and the diff. You have 30 minutes.',
        question: 'What do you read first?', options: ['The summary, to learn what to expect', 'Your own brief, to recall what was asked', 'The largest file, to get it out of the way'], answer: 1 },
      { text: 'Start from the brief: its acceptance criteria are your checklist. The summary is a claim about the diff written by the same process that wrote the diff, so it cannot be your checklist.\n\nThe brief says: "Only the note\'s owner may share it. A share to an unknown email returns 404."',
        question: 'Which part of the diff do you read most carefully?', options: ['The CSS for the share dialog', 'The renamed variables in an unrelated file', 'The handler and SQL that decide who may share'], answer: 2 },
      { text: 'The authorization path gets a line-by-line read: is `user` used, is the owner in the `WHERE` clause, what does the `catch` return. You find the owner check present. Next, the tests.',
        question: 'What do you check in the test file?', options: ['That a non-owner is denied, with a real assertion', 'That there are at least as many tests as functions', 'That the test names are descriptive and consistent'], answer: 0 },
      { text: 'The tests cover "owner shares successfully" twice and never try a non-owner. So the most important criterion has no test. You add one yourself and run the whole suite yourself.',
        question: 'What about the unrelated renamed variables?', options: ['Accept them; they are harmless', 'Ask for them to be removed from this change'], answer: 1 },
      { text: 'Unrequested edits go back out: they were not in the ask, they widen the diff, and they hide the lines that matter. The finished review: brief first, risky path line by line, tests read for what they assert, the missing negative test added and **run by you**, scope trimmed. The summary was read last, and only compared with what you had already seen.' },
    ],
    hints: ['Order the review by risk and by what you can verify independently.'],
    explanation: 'The order is deliberate: your own criteria first, then the code where a mistake costs the most, then the tests as claims to be checked, then scope. The summary is useful as an index but never as evidence. Running the suite yourself, with your added negative test, is what converts "all tests pass" from a statement into an observation.',
    skills: ['authorization', 'testing'],
  }),
  writtenEx({
    slug: 'review-comment-mismatch', title: 'Write the review comment', difficulty: 2, format: 'pr-review', skills: ['error-handling'],
    reviewOf: ref(M, 'defects-that-pass-a-demo', 'review-generated-pr'),
    prompt: '**The ask the code was generated for:** *Add `loadSettings(db, userId)`: return the user\'s saved settings merged over the defaults. If the stored JSON is corrupt, log it and throw, so the user sees an error instead of losing their settings on the next save.*\n\n~~~js\n// Loads settings. Throws on corrupt data so we never overwrite a user\'s settings.\nfunction loadSettings(db, userId) {\n  const row = db.prepare(\'SELECT json FROM settings WHERE user_id = ?\').get(userId);\n  try {\n    return { ...DEFAULTS, ...JSON.parse(row.json) };\n  } catch {\n    return DEFAULTS;\n  }\n}\n~~~\n\nWrite the review comment you would leave. Cover what is wrong, what a user would experience, and what you want changed. Mention anything else you notice.',
    starter: 'Finding:\n\nWhat the user experiences:\n\nRequested change:\n\nAlso noticed:\n',
    solution: 'Finding: The comment and the ask both say corrupt data must throw, but the catch returns DEFAULTS. The error is swallowed and replaced by a silent fallback.\n\nWhat the user experiences: Someone whose stored JSON is corrupt sees the default settings with no error. The next time they save, the defaults overwrite whatever could have been recovered. This is exactly the data loss the ask was written to prevent.\n\nRequested change: In the catch, log the user id and the parse error and rethrow (or throw a SettingsCorruptError). Add a test that stores invalid JSON and asserts that loadSettings throws, and a test that valid JSON is merged over the defaults.\n\nAlso noticed: A user with no settings row at all makes row undefined, so row.json throws a TypeError that the same catch turns into DEFAULTS. That case is legitimate (new user) and should be handled explicitly before the try: if (!row) return { ...DEFAULTS }. Also the fallback returns the shared DEFAULTS object itself, so a caller that mutates the result would change the defaults for everyone; return a copy.',
    rubric: rubric([
      ['mismatch', 'States that the code returns defaults where the ask (and the comment) require a throw.'],
      ['user-impact', 'Describes the consequence for the user: settings silently replaced by defaults and then lost on the next save.'],
      ['requested-fix', 'Asks for a concrete change: log and throw (or rethrow) on corrupt JSON.'],
      ['test', 'Asks for a test that feeds corrupt JSON and asserts the throw.'],
      ['missing-row', 'Notices that a missing row is caught by the same catch and should be handled as a separate, explicit case.'],
    ]),
    hints: ['Compare the comment, the ask and the `catch` block.', 'What happens for a brand-new user with no row in `settings`?'],
    explanation: 'The function looks defensive, and its comment describes the correct behaviour, but the `catch` implements the opposite. A good review comment names the gap, translates it into what a user experiences, and asks for a specific change with a test. Noticing that the missing-row case is hidden inside the same `catch` shows why broad catches are risky: they merge an expected situation with a failure.',
  }),
  writtenEx({
    slug: 'review-generated-pr', title: 'Review a generated pull request', format: 'pr-review', skills: ['authorization', 'injection-defense'],
    prompt: '**The ask the code was generated for:** *Add `transferProject(db, user, projectId, newOwnerEmail)`. Only the current owner may transfer a project. The new owner must be an existing user in the **same organisation**. Use placeholders. Return `{ ok: true }` or `{ ok: false, status, error }` (403 not the owner, 404 unknown project or user). Include tests.*\n\nThe assistant\'s summary: *"Implemented transferProject with full validation and error handling. Added tests. All tests pass."*\n\n~~~js\nfunction transferProject(db, user, projectId, newOwnerEmail) {\n  try {\n    const project = db.prepare(\'SELECT * FROM projects WHERE id = ?\').get(projectId);\n    const target = db.prepare("SELECT id FROM users WHERE email = \'" + newOwnerEmail + "\'").get();\n    // Only the owner can transfer\n    db.prepare(\'UPDATE projects SET owner_id = ? WHERE id = ?\').run(target.id, projectId);\n    return { ok: true };\n  } catch (e) {\n    return { ok: true };\n  }\n}\n\nfunction testTransfer() {\n  const result = transferProject(db, owner, 1, \'bo@x.com\');\n  assert.ok(result.ok);\n}\n~~~\n\nWrite your review: every finding with the line it refers to, its consequence, and what you would ask for. Then say what you think of the summary, and whether you would keep patching this change or ask for it to be redone. This application cannot inspect your answer; assess it against the rubric honestly.',
    starter: 'Findings (line, consequence, requested change):\n\nTests:\n\nAbout the summary:\n\nPatch or redo:\n',
    solution: 'Findings:\n1. No ownership check. The comment says "Only the owner can transfer" but no line compares project.owner_id with user.id; user is never read. Any signed-in user can take over any project. Request: return 403 unless project.owner_id === user.id.\n2. No organisation check on either side. The project is loaded by id alone (could be another organisation\'s project) and the target user is looked up by email alone (could be a user in another organisation). Request: scope the project query by user.orgId and require target.org_id === user.orgId, 404 otherwise.\n3. SQL concatenation: newOwnerEmail is glued into the users query. An apostrophe breaks it and a crafted value changes the query. Request: WHERE email = ? with a bound value.\n4. Swallowed errors: the catch returns { ok: true }. An unknown project or unknown email throws a TypeError (project or target is undefined) and is reported as success. Request: explicit 404 results for the two missing cases, and let unexpected errors propagate (or return a 500 shape), never ok: true.\n5. Missing 404s as real branches: the ask specifies them; today they exist only as accidental exceptions.\n\nTests: one happy-path test, and assert.ok(result.ok) would pass even when the transfer failed, because failure also returns ok: true. Request tests for: non-owner gets 403 and the owner is unchanged; unknown project 404; unknown email 404; user from another organisation 404; an email with an apostrophe; and the happy path asserting the stored owner_id.\n\nAbout the summary: "full validation and error handling" and "all tests pass" are both technically describable and both misleading. There is no validation, the error handling hides errors, and the single test cannot fail. I would not treat the summary as evidence; I ran or read each claim against the diff.\n\nPatch or redo: redo with a tighter brief. Nearly every line changes, and the security requirements were missed entirely, so patching one finding at a time would mean reviewing this function five more times. I would restate the three rules (owner only, same organisation on both sides, explicit 403/404) as acceptance criteria with one test each, and review the result from scratch.',
    rubric: rubric([
      ['owner-check', 'Identifies that the owner check exists only as a comment and that `user` is never used, with the consequence (anyone can take over a project).'],
      ['org-scope', 'Identifies the missing same-organisation check for the project and/or the new owner.'],
      ['sql-concat', 'Identifies the concatenated email in the SQL and asks for a placeholder.'],
      ['swallowed', 'Identifies that the catch returns ok: true, so failures (including unknown project or user) are reported as success.'],
      ['hollow-test', 'Explains that the single test cannot fail meaningfully and lists at least two missing negative tests (for example non-owner, unknown email).'],
      ['summary', 'Treats the summary as a claim to be checked and points out at least one way it does not match the diff.'],
      ['decision', 'Makes and justifies a patch-versus-redo decision.'],
    ]),
    hints: ['Search the body for `user`.', 'Trace what happens when the email does not exist.', 'Would the test fail if the transfer did nothing?'],
    explanation: 'Twelve lines contain most of this lesson: an access rule that exists only as a comment, a missing tenant scope on two queries, a concatenated value, a catch that converts every failure into success, and a test that passes either way. The summary sounds complete because summaries are generated with the same fluency as code. A senior review names each finding with its consequence, asks for specific tests, and also decides whether repair or a restart with a better brief is the cheaper path.',
  }),
]);

export default module_(M, 'Reviewing Generated Diffs', [logic, safety]);
