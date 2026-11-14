import { lesson, module_, quiz, matchEx, stepsEx, code } from '../_lib.mjs';
import { hunt, fixEx, tracedOut, checkedQuiz, traceViz, annotateViz, fence, has, t } from '../_reading.mjs';
import { finishLesson } from './finish.mjs';

const C = 'read-js';
const M = 'crud-logic';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// ---------------------------------------------------------------- lesson: list endpoints
const LIST = code`
  // tasks/list.js: GET /tasks?status=&assignee=&q=&sort=&page=&pageSize=
  const SORTABLE = ['title', 'due', 'priority'];

  function parseQuery(query) {
    const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(query.pageSize, 10) || 20));
    const [field, dir] = String(query.sort ?? 'due:asc').split(':');
    return {
      status: query.status ?? null,
      assignee: query.assignee === undefined ? null : Number(query.assignee),
      q: (query.q ?? '').trim().toLowerCase(),
      sort: SORTABLE.includes(field) ? field : 'due',
      dir: dir === 'desc' ? -1 : 1,
      page,
      pageSize,
    };
  }

  function compare(a, b, field) {
    if (a[field] === b[field]) return a.id - b.id;
    if (a[field] === null) return 1;
    if (b[field] === null) return -1;
    return a[field] < b[field] ? -1 : 1;
  }

  function listTasks(rows, query) {
    const p = parseQuery(query);
    const matching = rows.filter((t) =>
      (p.status === null || t.status === p.status) &&
      (p.assignee === null || t.assignee === p.assignee) &&
      (!p.q || t.title.toLowerCase().includes(p.q)));
    const sorted = [...matching].sort((a, b) => p.dir * compare(a, b, p.sort));
    const start = (p.page - 1) * p.pageSize;
    return {
      items: sorted.slice(start, start + p.pageSize).map((t) => t.id),
      total: matching.length,
      page: p.page,
      pages: Math.max(1, Math.ceil(matching.length / p.pageSize)),
    };
  }
`;
const ROWS = `const rows = [
  { id: 1, title: 'Write spec', status: 'open', assignee: 0, due: '2026-03-02', priority: 2 },
  { id: 2, title: 'Fix login bug', status: 'open', assignee: 7, due: '2026-03-01', priority: 1 },
  { id: 3, title: 'Deploy', status: 'done', assignee: 7, due: null, priority: 3 },
  { id: 4, title: 'Review spec', status: 'open', assignee: 7, due: '2026-03-05', priority: 2 },
  { id: 5, title: 'Plan sprint', status: 'open', assignee: 3, due: '2026-03-01', priority: 1 },
];
const show = (q) => console.log(JSON.stringify(listTasks(rows, q)));`;

const listMd = `
## Every list screen has the same backend function

> **Recap** from [Filtering & sorting](/lesson/fullstack-crud/api-patterns/filtering-sorting): a list endpoint accepts only allow-listed sort and filter fields and clamps every number from the query. This lesson reads one such endpoint line by line for the boundary bugs.

Almost every CRUD app has an endpoint like \`GET /tasks?status=open&sort=due:desc&page=2\`. Underneath, it is always the same pipeline: **parse the query string → filter → sort → paginate → return items plus totals.** Because query strings are untrusted text, half of the function is defensive parsing. When you read one, check each stage separately:

- **Parse:** every parameter has a default, numbers are parsed and clamped, and sort fields are **whitelisted**. \`parseInt('abc')\` is \`NaN\`, so look for the \`|| default\` after it.
- **Filter:** a missing filter must mean "don't filter". Watch for truthiness checks on values that can be \`0\` or \`''\`.
- **Sort:** a tie-breaker (usually \`id\`) keeps the order stable between pages, and null handling is deliberate.
- **Paginate:** \`start = (page - 1) * pageSize\`. \`total\` counts *all* matches, not just the page, and \`pages\` rounds **up**.

### Worked example

${annotateViz({
  title: 'tasks/list.js',
  code: LIST,
  regions: [
    { lines: [4, 17], kind: 'io', label: 'Parse and clamp', note: 'Defaults for everything; page ≥ 1; 1 ≤ pageSize ≤ 100; sort field whitelisted; direction is `1` or `-1`.' },
    { lines: [19, 24], kind: 'note', label: 'Comparator', note: 'Ties broken by `id`. Nulls sort after values, but only in ascending order (the direction multiplies the whole result).' },
    { lines: [28, 31], kind: 'flow', label: 'Filters', note: 'Each one is skipped when its parameter is `null`/empty. `=== null`, not truthiness, so assignee `0` still filters.' },
    { lines: [32, 33], kind: 'state', label: 'Sort, then page', note: 'Sorting a copy keeps the input untouched.' },
    { lines: [34, 39], kind: 'io', label: 'Response', note: '`total` is all matches; `pages` rounds up and is at least 1.' },
  ],
})}

${await traceViz({
  title: 'GET /tasks?status=open&sort=due:desc&pageSize=2&page=2',
  code: LIST + '\n\n' + ROWS + "\nshow({ status: 'open', sort: 'due:desc', pageSize: '2', page: '2' });",
  probes: { 7: ['query'], 32: ['p.sort', 'p.dir', 'matching.map((t) => t.id)'], 34: ['sorted.map((t) => t.id)', 'start'] },
  notes: {
    7: 'Everything arrives as strings. `page` and `pageSize` are parsed and clamped above.',
    32: 'Four open tasks match; task 3 is `done`, so it is filtered out.',
    34: 'Descending by due date: 2026-03-05, 03-02, then the two 03-01 tasks. Their tie is broken by id, but the direction flips it too: 5 before 2.',
  },
})}

The second page holds tasks 5 and 2. Notice the subtle consequence of multiplying the whole comparison by \`dir\`: in descending order, the **id tie-break** and the **null placement** flip as well. That may or may not be what the product wants. Reading carefully is how you find out the question exists.

### Common mistakes

- \`page * pageSize\` instead of \`(page - 1) * pageSize\`, so page 1 skips the first results.
- \`Math.floor\` for the page count, so the last partial page is unreachable.
- \`if (query.assignee)\` style checks, which ignore the legitimate value \`0\`.
- Passing the sort field straight from the URL into the comparator (or into SQL).
- No upper bound on \`pageSize\`.
`;

// Decoys (D-02): harmless edits, a different set per hunt variant, so a hunt can't be solved by diffing.
const LIST_DECOYS = [
  { from: "const SORTABLE = ['title', 'due', 'priority'];", to: "const SORTABLE = ['due', 'priority', 'title'];" },
  { from: '    page,\n    pageSize,', to: '    pageSize,\n    page,' },
  { from: 'const sorted = [...matching].sort(', to: 'const sorted = matching.slice().sort(' },
  { rename: ['matching', 'filtered'] },
  { from: 'return a[field] < b[field] ? -1 : 1;', to: 'return a[field] > b[field] ? 1 : -1;' },
];

const listHunts = await hunt(LIST, { prelude: ROWS, skills: ['pagination'], decoys: LIST_DECOYS }, [
  { slug: 'spot-page-offset', title: 'Page 1 skips the most urgent tasks',
    from: 'const start = (p.page - 1) * p.pageSize;', to: 'const start = p.page * p.pageSize;',
    prompt: 'With `pageSize=2`, the first page shows tasks **1 and 4**. Tasks 2 and 5 (due first) never appear on any page. Click the line that causes it.',
    driver: "show({ pageSize: '2' });", buggy: '{"items":[1,4],"total":5,"page":1,"pages":3}', fixed: '{"items":[2,5],"total":5,"page":1,"pages":3}',
    hints: ['Pages are numbered from 1. What index should page 1 start at?'],
    explanation: 'Pages are 1-based, so page 1 must start at index 0: `(page - 1) * pageSize`. With `page * pageSize`, every page shows the *next* page\'s items, and the first `pageSize` results are unreachable. Always trace page 1 and the last page by hand when reading pagination code.' },
  { slug: 'spot-page-count', title: 'The last task is unreachable', difficulty: 1,
    from: 'pages: Math.max(1, Math.ceil(matching.length / p.pageSize)),', to: 'pages: Math.max(1, Math.floor(matching.length / p.pageSize)),',
    prompt: 'Five tasks, two per page: the pager shows "Page 1 of 2", and task 3 (on page 3) can only be reached by editing the URL. Click the line that causes it.',
    driver: "show({ pageSize: '2', page: '3' });", buggy: '{"items":[3],"total":5,"page":3,"pages":2}', fixed: '{"items":[3],"total":5,"page":3,"pages":3}',
    hints: ['5 items at 2 per page: how many pages, and which rounding gives that?'],
    explanation: 'A partial last page still counts, so the page count rounds **up**: `ceil(5 / 2) = 3`. `floor` gives 2 and hides the remainder. The data on page 3 is still served (the line above is correct), which is why only the pager looks wrong.' },
  { slug: 'spot-assignee-zero', title: 'The triage bot\'s filter shows everything',
    from: '(p.assignee === null || t.assignee === p.assignee)', to: '(!p.assignee || t.assignee === p.assignee)',
    prompt: 'User id `0` is the triage bot. `?assignee=0` should return only task 1, but it returns **all five** tasks, while `?assignee=7` works. Click the line that causes it.',
    driver: "show({ assignee: '0' });\nshow({ assignee: '7' });", buggy: '{"items":[2,5,1,4,3],"total":5,"page":1,"pages":1}\n{"items":[2,4,3],"total":3,"page":1,"pages":1}', fixed: '{"items":[1],"total":1,"page":1,"pages":1}\n{"items":[2,4,3],"total":3,"page":1,"pages":1}',
    hints: ['Which values make `!p.assignee` true?'],
    explanation: '`!p.assignee` treats the parsed id `0` like "no filter". "Absent" was already encoded as `null` by `parseQuery`, so the filter must test exactly that: `p.assignee === null`. Truthiness checks on ids, counts and prices are a classic reading red flag.' },
  { slug: 'spot-search-case', title: 'Search is case-sensitive by accident',
    from: "q: (query.q ?? '').trim().toLowerCase(),", to: "q: (query.q ?? '').trim(),",
    prompt: 'Searching for `spec` finds two tasks, but searching for `Spec` finds **none**, even though both titles contain "Spec". Click the line that causes it.',
    driver: "show({ q: 'spec' });\nshow({ q: 'Spec' });", buggy: '{"items":[1,4],"total":2,"page":1,"pages":1}\n{"items":[],"total":0,"page":1,"pages":1}', fixed: '{"items":[1,4],"total":2,"page":1,"pages":1}\n{"items":[1,4],"total":2,"page":1,"pages":1}',
    hints: ['The filter lowercases the title. What about the search term?'],
    explanation: 'A case-insensitive match needs **both** sides normalized. The filter lowercases the title (line 31), so the term must be lowercased when it is parsed. When a comparison normalizes one side, find where the other side is normalized.' },
  { slug: 'spot-sort-whitelist', title: 'Unknown sort fields scramble the list', skills: ['crud-validation'],
    from: "sort: SORTABLE.includes(field) ? field : 'due',", to: 'sort: field,',
    prompt: 'An old bookmark uses `?sort=owner`, a field that no longer exists. The list should fall back to due-date order, but it comes back in plain id order. (A security reviewer also worries about `?sort=passwordHash`.) Click the line that causes it.',
    driver: "show({ sort: 'owner' });", buggy: '{"items":[1,2,3,4,5],"total":5,"page":1,"pages":1}', fixed: '{"items":[2,5,1,4,3],"total":5,"page":1,"pages":1}',
    hints: ['Where should an unknown sort field be rejected or replaced?'],
    explanation: 'The URL\'s sort field must be checked against a whitelist. Without it, an unknown field compares `undefined` with `undefined` for every row, so only the id tie-break runs. Worse, any property becomes sortable, which can leak information (sorting by a secret field reveals its order). In SQL it would be an injection point.' },
  { slug: 'spot-page-size-cap', title: '?pageSize=100000', skills: ['crud-validation'],
    from: 'const pageSize = Math.min(100, Math.max(1, Number.parseInt(query.pageSize, 10) || 20));', to: 'const pageSize = Math.max(1, Number.parseInt(query.pageSize, 10) || 20);',
    prompt: 'A scraper sends `?pageSize=100000`, and the database server spikes while the endpoint tries to return a hundred thousand rows. The endpoint is supposed to cap pages at 100. Click the line that causes it.',
    driver: "console.log(parseQuery({ pageSize: '100000' }).pageSize, parseQuery({ pageSize: 'abc' }).pageSize, parseQuery({ pageSize: '-5' }).pageSize);", buggy: '100000 20 1', fixed: '100 20 1',
    hints: ['Find the lower and upper bounds on `pageSize`. One of them is missing.'],
    explanation: '`Math.max(1, …)` clamps the bottom but nothing clamps the top. `Math.min(100, Math.max(1, x))` is the usual "clamp" idiom: read it inside out. Every number that comes from a query string needs both bounds.' },
]);

const lists = lesson('list-endpoints', 'List Endpoints: Filters, Sorting & Pagination', listMd, [
  await tracedOut({
    slug: 'trace-parse-query', title: 'What does the parser make of this?', difficulty: 2, skills: ['code-reading', 'crud-validation', 'pagination'],
    prompt: 'Predict how `parseQuery` normalizes four messy query strings.',
    code: code`
      const SORTABLE = ['title', 'due', 'priority'];
      function parseQuery(query) {
        const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
        const pageSize = Math.min(100, Math.max(1, Number.parseInt(query.pageSize, 10) || 20));
        const [field, dir] = String(query.sort ?? 'due:asc').split(':');
        return { page, pageSize, sort: SORTABLE.includes(field) ? field : 'due', dir: dir === 'desc' ? -1 : 1 };
      }
      const cases = [{}, { page: '-3', pageSize: '0' }, { page: '2.9', pageSize: '250', sort: 'priority:DESC' }, { page: 'two', sort: 'title' }];
      for (const q of cases) console.log(JSON.stringify(parseQuery(q)));
    `,
    trace: { title: 'parseQuery', probes: { 6: ['query', 'page', 'pageSize', 'field', 'dir'] } },
    hints: ['`parseInt("0")` is 0, which is falsy, so `|| 20` replaces it.', '`parseInt("2.9")` is 2. The direction check is case-sensitive.'],
    explanation: 'Empty input gets every default. `page: "-3"` parses to −3 and is clamped to 1, while `pageSize: "0"` parses to 0, which is falsy, so it becomes the default 20 (not 1!). `"2.9"` truncates to 2, `250` is capped at 100, and `"DESC"` is not `"desc"`, so the direction stays ascending. `"two"` is NaN → page 1, and `sort: "title"` has no direction part (`dir` is `undefined`) → ascending. Each line is an edge case worth knowing before you call this endpoint from a client.',
  }),
  ...listHunts,
  fixEx({
    slug: 'fix-nulls-last', title: 'Fix: undated tasks jump to the top', difficulty: 3, skills: ['code-reading', 'pagination', 'data-transformation'],
    prompt: 'Product\'s rule for the task list: **tasks without a value in the sort field always go last**, in both directions, and **ties are always broken by ascending id**, so paging is stable. Today, sorting by `due:desc` puts undated tasks *first* and reverses the tie order. Fix the module (it exports `listTasks`) so every sort follows the rule; nothing else should change.',
    buggy: LIST.replace('function listTasks', 'export function listTasks'),
    fixed: LIST.replace('function listTasks', 'export function listTasks')
      .replace('function compare(a, b, field) {', 'function compare(a, b, field, dir) {')
      .replace('return a[field] < b[field] ? -1 : 1;', 'return (a[field] < b[field] ? -1 : 1) * dir;')
      .replace('const sorted = [...matching].sort((a, b) => p.dir * compare(a, b, p.sort));', 'const sorted = [...matching].sort((a, b) => compare(a, b, p.sort, p.dir));'),
    tests: [
      t('due desc: undated last, ties by id', has('listTasks') + `${ROWS.split('\nconst show')[0]}\nassert.deepStrictEqual(mod.listTasks(rows, { sort: 'due:desc' }).items, [4, 1, 2, 5, 3]);`),
      t('due asc unchanged', `${ROWS.split('\nconst show')[0]}\nassert.deepStrictEqual(mod.listTasks(rows, { sort: 'due:asc' }).items, [2, 5, 1, 4, 3]);`),
      t('priority desc with ties', `${ROWS.split('\nconst show')[0]}\nassert.deepStrictEqual(mod.listTasks(rows, { sort: 'priority:desc' }).items, [3, 1, 4, 2, 5]);`),
      t('title desc', `${ROWS.split('\nconst show')[0]}\nassert.deepStrictEqual(mod.listTasks(rows, { sort: 'title:desc' }).items, [1, 4, 5, 2, 3]);`),
      t('two undated tasks stay last, by id, in both directions; filters still apply', `${ROWS.split('\nconst show')[0]}\nconst more = [{ id: 6, title: 'Retro', status: 'open', assignee: 7, due: null, priority: 1 }, ...rows];\nassert.deepStrictEqual(mod.listTasks(more, { sort: 'due:asc' }).items, [2, 5, 1, 4, 3, 6]);\nassert.deepStrictEqual(mod.listTasks(more, { sort: 'due:desc' }).items, [4, 1, 2, 5, 3, 6]);\nassert.deepStrictEqual(mod.listTasks(more, { status: 'done', sort: 'due:desc' }).items, [3]);`),
      t('paging stays stable across directions', `${ROWS.split('\nconst show')[0]}\nconst p1 = mod.listTasks(rows, { sort: 'due:desc', pageSize: '2' }).items; const p2 = mod.listTasks(rows, { sort: 'due:desc', pageSize: '2', page: '2' }).items; const p3 = mod.listTasks(rows, { sort: 'due:desc', pageSize: '2', page: '3' }).items; assert.deepStrictEqual([...p1, ...p2, ...p3], [4, 1, 2, 5, 3]);`),
    ],
    hints: ['Multiplying the whole comparison by the direction also flips the null rule and the tie-break.', 'Apply the direction **only** to the value comparison: pass `dir` into `compare`.'],
    explanation: '`p.dir * compare(...)` flips every branch of the comparator, including "nulls last" and "ties by id". Moving the direction inside, onto the value comparison only, keeps the invariant branches fixed. Reading a comparator means asking, for each `return`, "should this flip when the user reverses the sort?".',
  }),
  quiz({
    slug: 'quiz-desc-nulls', title: 'Where do the undated tasks go?', difficulty: 2, skills: ['code-reading', 'pagination'],
    reviewOf: ref('list-endpoints', 'fix-nulls-last'),
    prompt: 'In the **original** `listTasks`, the comparator puts `null` after values and is multiplied by `dir`. With `sort=due:desc`, where does task 3 (no due date) appear?',
    options: ['First: the −1 also flips the null rule', 'Last: the null branch does not depend on `dir`', 'It is filtered out, since null fails the comparison', 'Among the others, ordered by its id'],
    answer: 0,
    hints: ['`compare` returns 1 for "a is null". What is `-1 * 1`?'],
    explanation: 'The null branch returns `1` ("a after b"), and the direction turns it into `-1`, so in descending order nulls come **first**. This is exactly what the challenge fixes.',
  }),
  stepsEx({
    slug: 'walk-total-vs-page', title: 'Total, page and pages', skills: ['code-reading', 'pagination'],
    prompt: 'A client shows "Showing 3–4 of N, page X of Y". Work out the response for `?status=open&pageSize=2&page=2` from the original code.',
    steps: [
      { text: 'Filtering keeps the four `open` tasks (1, 2, 4, 5). Sorting by due ascending gives 2, 5, 1, 4.',
        question: 'What is `total`?', options: ['4: every match, not just this page', '2: the items on this page', '5: every task', '3'], answer: 0 },
      { text: '`total` is `matching.length`, so 4. That is what lets the client say "of 4".',
        question: 'Which ids are on page 2?', options: ['1 and 4', '2 and 5', '4 only', '5 and 1'], answer: 0 },
      { text: '`start = (2 - 1) * 2 = 2`, so `slice(2, 4)` gives tasks 1 and 4.',
        question: 'What is `pages`?', options: ['2', '1', '3', '4'], answer: 0 },
      { text: '`ceil(4 / 2) = 2`. So the response is `{ items: [1, 4], total: 4, page: 2, pages: 2 }`, and the client can render "Showing 3–4 of 4, page 2 of 2" without another request.' },
    ],
    explanation: 'A list response that carries `total` and `pages` lets the UI render a pager without guessing. Reading one means checking that each number counts the right thing.',
  }),
]);
await finishLesson(lists, 'crud-logic/list-endpoints', { hunts: listHunts, retrieves: { 'spot-sort-whitelist': 'fullstack-crud/api-patterns/allowlist-sort-filter' } });

// ---------------------------------------------------------------- lesson: validation
const SIGNUP = code`
  // signup.js: validate and normalize a signup form body (all values arrive as strings)
  const USERNAME = /^[a-z0-9_]{3,20}$/;
  const EMAIL = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;

  function validateSignup(body) {
    const errors = {};
    const username = String(body.username ?? '').trim().toLowerCase();
    const email = String(body.email ?? '').trim().toLowerCase();
    const age = body.age === '' || body.age === undefined ? null : Number(body.age);
    const seats = Number(body.seats ?? 1);

    if (!USERNAME.test(username)) errors.username = '3-20 letters, digits or _';
    if (!EMAIL.test(email)) errors.email = 'Enter a valid email';
    if (age !== null && (!Number.isInteger(age) || age < 13 || age > 120)) errors.age = 'Age must be 13-120';
    if (!Number.isInteger(seats) || seats < 1 || seats > 50) errors.seats = '1 to 50 seats';
    if (body.password !== body.confirm) errors.confirm = 'Passwords do not match';
    else if (String(body.password ?? '').length < 10) errors.password = 'At least 10 characters';

    if (Object.keys(errors).length) return { ok: false, errors };
    return { ok: true, value: { username, email, age, seats, newsletter: body.newsletter === 'on' } };
  }
`;
const GOOD = `const GOOD = { username: ' Ada_L ', email: 'ADA@x.io ', age: '36', seats: '2', password: 'correct horse', confirm: 'correct horse', newsletter: 'on' };
const check = (patch) => console.log(JSON.stringify(validateSignup({ ...GOOD, ...patch })));`;

const validationMd = `
## Validation code: normalize, check, then build a clean value

> **Recap** from [The validation pipeline](/lesson/fullstack-crud/integration/validation-pipeline): input is parsed and validated at the edge, and only the normalized value travels further. This lesson reads validation code for the conversions and checks that quietly get it wrong.

Request bodies and form posts are untrusted, and in HTML forms **every value is a string** (or missing). Good validation code has three visible phases, and reading it means checking each one:

1. **Normalize** each field into the type you want: trim, lowercase, \`Number(...)\`, and decide what an *empty* field means (\`''\` → \`null\` for optional fields).
2. **Check** the normalized values: patterns **anchored** with \`^…$\`, ranges that also reject \`NaN\`, cross-field rules (password = confirm).
3. **Build** a new, clean object from the normalized values, and never return the raw body.

### Worked example

${annotateViz({
  title: 'signup.js',
  code: SIGNUP,
  regions: [
    { lines: [2, 3], kind: 'note', label: 'Anchored patterns', note: '`^` and `$` make the regex match the **whole** string, not just a part of it.' },
    { lines: [7, 10], kind: 'state', label: 'Normalize', note: 'Trim and lowercase before checking. An empty optional age becomes `null`, not `Number("") = 0`.' },
    { lines: [12, 17], kind: 'flow', label: 'Check', note: '`Number.isInteger` rejects NaN and decimals; a range check alone does not.' },
    { lines: [19, 20], kind: 'io', label: 'Build', note: 'A fresh object with only known fields; the checkbox becomes a boolean.' },
  ],
})}

${await traceViz({
  title: 'A messy but valid signup',
  code: SIGNUP + '\n\n' + GOOD + "\ncheck({ age: '', seats: '3' });",
  probes: { 12: ['username', 'email', 'age', 'seats'], 19: ['errors'] },
  notes: { 12: 'After normalizing: spaces and capitals are gone, and the blank optional age is `null`.', 19: 'No errors, so a clean object is built from the normalized values.' },
})}

### Common mistakes

- An unanchored pattern: \`/\\S+@\\S+/.test('call me: a@b.co')\` is \`true\`.
- Checking a range without checking the type: \`NaN < 1 || NaN > 50\` is \`false\`, so NaN passes.
- \`Number('')\` is \`0\`, so a blank optional number becomes a real (invalid) value.
- Testing before trimming or lowercasing, so harmless typing differences fail.
- \`Boolean('false')\` is \`true\`.
`;

const SIGNUP_DECOYS = [
  { from: "const username = String(body.username ?? '').trim().toLowerCase();\n  const email = String(body.email ?? '').trim().toLowerCase();", to: "const email = String(body.email ?? '').trim().toLowerCase();\n  const username = String(body.username ?? '').trim().toLowerCase();" },
  { from: 'if (Object.keys(errors).length) return', to: 'if (Object.keys(errors).length > 0) return' },
  { from: 'const USERNAME = /^[a-z0-9_]{3,20}$/;', to: 'const USERNAME = /^[a-z\\d_]{3,20}$/;' },
  { from: 'age < 13 || age > 120', to: 'age > 120 || age < 13' },
  { from: 'const seats = Number(body.seats ?? 1);', to: "const seats = Number(body.seats ?? '1');" },
];

const signupHunts = await hunt(SIGNUP, { prelude: GOOD, skills: ['crud-validation'], decoys: SIGNUP_DECOYS }, [
  { slug: 'spot-unanchored-email', title: 'Junk emails pass validation',
    from: 'const EMAIL = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;', to: 'const EMAIL = /[^\\s@]+@[^\\s@]+\\.[^\\s@]+/;',
    prompt: 'The user table contains emails like `call me: ada@x.io` and `ada@x.io, bob@y.io`. Click the line that lets them through.',
    driver: "console.log(validateSignup({ ...GOOD, email: 'call me: ada@x.io' }).ok, validateSignup({ ...GOOD, email: 'ada@x.io, bob@y.io' }).ok);", buggy: 'true true', fixed: 'false false',
    hints: ['`.test` returns true if the pattern matches **anywhere** in the string, unless something forces it to cover the whole string.'],
    explanation: 'Without `^` and `$`, the pattern only needs to match *somewhere* inside the input, so any string that contains an email-shaped part passes. Anchors make it describe the whole value. Read every validation regex for its anchors first.' },
  { slug: 'spot-normalize-before-test', title: '"Ada_L " is rejected',
    from: "const username = String(body.username ?? '').trim().toLowerCase();", to: "const username = String(body.username ?? '');",
    prompt: 'Support tickets: people who type their username as `Ada_L` (capitals) or with a trailing space get "3-20 letters, digits or _", although usernames are meant to be case-insensitive. Click the line that causes it.',
    driver: "check({});\ncheck({ username: 'ada_l' });", buggy: '{"ok":false,"errors":{"username":"3-20 letters, digits or _"}}\n{"ok":true,"value":{"username":"ada_l","email":"ada@x.io","age":36,"seats":2,"newsletter":true}}', fixed: '{"ok":true,"value":{"username":"ada_l","email":"ada@x.io","age":36,"seats":2,"newsletter":true}}\n{"ok":true,"value":{"username":"ada_l","email":"ada@x.io","age":36,"seats":2,"newsletter":true}}',
    hints: ['The pattern only allows lowercase and no spaces. Is the value normalized before it is tested?'],
    explanation: 'The username is tested raw, so a capital letter or a stray space fails the lowercase-only pattern. Normalizing first (trim, lowercase) means the check and the stored value agree. Compare the `email` line just below: it does it right.' },
  { slug: 'spot-nan-range', title: 'Orders with NaN seats',
    from: 'if (!Number.isInteger(seats) || seats < 1 || seats > 50)', to: 'if (seats < 1 || seats > 50)',
    prompt: 'Billing found accounts with `seats: null` in the database. They came from signups where someone typed "two" in the seats box. Click the line that lets them through.',
    driver: "const r = validateSignup({ ...GOOD, seats: 'two' });\nconsole.log(r.ok, r.ok && Number.isNaN(r.value.seats));\ncheck({ seats: '2.5' });", buggy: 'true true\n{"ok":true,"value":{"username":"ada_l","email":"ada@x.io","age":36,"seats":2.5,"newsletter":true}}', fixed: 'false false\n{"ok":false,"errors":{"seats":"1 to 50 seats"}}',
    hints: ['Evaluate `NaN < 1 || NaN > 50`.'],
    explanation: 'Every comparison with `NaN` is false, so a range check alone lets `NaN` through, and decimals like 2.5 pass too. `JSON.stringify(NaN)` is `null`, which is how it reached the database. `Number.isInteger` rejects both.' },
  { slug: 'spot-blank-optional', title: 'The optional age is required',
    from: "const age = body.age === '' || body.age === undefined ? null : Number(body.age);", to: 'const age = Number(body.age);',
    prompt: 'Age is optional, but submitting the form with the age box empty fails with "Age must be 13-120". Click the line that causes it.',
    driver: "check({ age: '' });", buggy: '{"ok":false,"errors":{"age":"Age must be 13-120"}}', fixed: '{"ok":true,"value":{"username":"ada_l","email":"ada@x.io","age":null,"seats":2,"newsletter":true}}',
    hints: ['What is `Number("")`?'],
    explanation: '`Number("")` is `0`, not `NaN` and not `null`, so an empty box becomes age 0, which fails the range check. Optional fields need an explicit "empty means absent" rule before conversion.' },
  { slug: 'spot-string-false', title: 'Everyone gets the newsletter',
    from: "newsletter: body.newsletter === 'on'", to: 'newsletter: Boolean(body.newsletter)',
    prompt: 'The mobile app sends `newsletter: "false"` when the box is unchecked, and those users are still subscribed. Click the line that causes it.',
    driver: "console.log(validateSignup({ ...GOOD, newsletter: 'false' }).value.newsletter, validateSignup({ ...GOOD, newsletter: undefined }).value.newsletter);", buggy: 'true false', fixed: 'false false',
    hints: ['Which strings are truthy?'],
    explanation: 'Every non-empty string is truthy, including `"false"` and `"0"`. Booleans from forms or query strings must be compared with an explicit value (`=== "on"`, `=== "true"`). This is a GDPR problem waiting to happen.' },
]);

const validation = lesson('validation', 'Validation & Normalization Code', validationMd, [
  ...signupHunts,
  fixEx({
    slug: 'fix-patch-validation', title: 'Fix: PATCH rejects partial updates', difficulty: 3, skills: ['code-reading', 'crud-validation'],
    prompt: 'The edit endpoint receives a JSON **PATCH** body. Absent fields mean "leave unchanged". Users report that changing only the priority fails with "title is required", and clearing a due date is impossible. Fix `validateTaskPatch(patch)` to return `{ ok: true, value }` or `{ ok: false, errors }`, following these rules:\n\n- `title`: absent → unchanged; otherwise must be a string that is non-blank after trimming, stored trimmed (`null` → error `"title can\'t be empty"`).\n- `due`: absent → unchanged; `null` → clear it (keep `due: null` in `value`); otherwise a `"YYYY-MM-DD"` string.\n- `priority`: absent → unchanged; otherwise an integer 1–3.\n- any other field → error `"unknown field"` under that key.\n- `value` contains **only** the fields present in the patch. An empty patch is `{ ok: true, value: {} }`.\n\nError messages: `title can\'t be empty`, `due must be YYYY-MM-DD or null`, `priority must be 1-3`, `unknown field`.',
    buggy: code`
      export function validateTaskPatch(patch) {
        const errors = {};
        const value = {};
        if (!patch.title || !patch.title.trim()) errors.title = "title can't be empty";
        else value.title = patch.title.trim();
        if (patch.due && !/^\\d{4}-\\d{2}-\\d{2}$/.test(patch.due)) errors.due = 'due must be YYYY-MM-DD or null';
        else value.due = patch.due || null;
        if (patch.priority !== undefined && ![1, 2, 3].includes(patch.priority)) errors.priority = 'priority must be 1-3';
        else value.priority = patch.priority;
        return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
      }
    `,
    fixed: code`
      const ALLOWED = ['title', 'due', 'priority'];

      export function validateTaskPatch(patch) {
        const errors = {};
        const value = {};
        for (const key of Object.keys(patch)) if (!ALLOWED.includes(key)) errors[key] = 'unknown field';
        if ('title' in patch) {
          if (typeof patch.title !== 'string' || !patch.title.trim()) errors.title = "title can't be empty";
          else value.title = patch.title.trim();
        }
        if ('due' in patch) {
          if (patch.due === null) value.due = null;
          else if (typeof patch.due === 'string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(patch.due)) value.due = patch.due;
          else errors.due = 'due must be YYYY-MM-DD or null';
        }
        if ('priority' in patch) {
          if (Number.isInteger(patch.priority) && patch.priority >= 1 && patch.priority <= 3) value.priority = patch.priority;
          else errors.priority = 'priority must be 1-3';
        }
        return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
      }
    `,
    tests: [
      t('a priority-only patch', has('validateTaskPatch') + `assert.deepStrictEqual(mod.validateTaskPatch({ priority: 2 }), { ok: true, value: { priority: 2 } });`),
      t('null clears due; absent fields stay out of value', `assert.deepStrictEqual(mod.validateTaskPatch({ due: null }), { ok: true, value: { due: null } }); assert.deepStrictEqual(mod.validateTaskPatch({}), { ok: true, value: {} });`),
      t('title is trimmed, blank or null is rejected', `assert.deepStrictEqual(mod.validateTaskPatch({ title: '  Ship it ' }), { ok: true, value: { title: 'Ship it' } }); assert.deepStrictEqual(mod.validateTaskPatch({ title: '   ' }), { ok: false, errors: { title: "title can't be empty" } }); assert.deepStrictEqual(mod.validateTaskPatch({ title: null }), { ok: false, errors: { title: "title can't be empty" } });`),
      t('bad due and priority', `assert.deepStrictEqual(mod.validateTaskPatch({ due: '3/1/2026', priority: 4 }), { ok: false, errors: { due: 'due must be YYYY-MM-DD or null', priority: 'priority must be 1-3' } }); assert.deepStrictEqual(mod.validateTaskPatch({ due: '' }).ok, false); assert.deepStrictEqual(mod.validateTaskPatch({ priority: '2' }).ok, false);`),
      t('unknown fields are rejected', `assert.deepStrictEqual(mod.validateTaskPatch({ title: 'x', ownerId: 9 }), { ok: false, errors: { ownerId: 'unknown field' } });`),
      t('priority 1 and 3 are the limits; a valid due date is kept', `assert.deepStrictEqual(mod.validateTaskPatch({ priority: 1 }), { ok: true, value: { priority: 1 } }); assert.deepStrictEqual(mod.validateTaskPatch({ priority: 3 }), { ok: true, value: { priority: 3 } }); assert.equal(mod.validateTaskPatch({ priority: 0 }).ok, false); assert.deepStrictEqual(mod.validateTaskPatch({ due: '2026-03-01' }), { ok: true, value: { due: '2026-03-01' } });`),
    ],
    hints: ['Distinguish "absent" (`!("title" in patch)`) from "present but empty/null". The buggy code treats them the same.', 'Only add a key to `value` when it was in the patch.', 'Check the whole set of keys against an allow-list for unknown fields.'],
    explanation: 'PATCH validation is all about **presence**: `"key" in patch` (or `hasOwnProperty`) separates "not sent" from "sent as null/empty", and each has a different meaning. The buggy version used truthiness, so absent titles failed, `null` dates could not be sent, absent priorities became `priority: undefined`, and extra fields were silently ignored instead of rejected.',
  }),
  quiz({
    slug: 'quiz-absent-vs-null', title: 'Absent, null or empty?', difficulty: 2, skills: ['code-reading', 'crud-validation'],
    reviewOf: ref('validation', 'fix-patch-validation'),
    prompt: 'In a JSON PATCH body for a task, what is the conventional meaning of `{ "due": null }` compared with `{}`?',
    options: ['`null` clears it; `{}` leaves it unchanged', 'Both leave the due date unchanged', 'Both clear the due date, since neither sends one', '`null` is rejected as invalid; `{}` clears it'],
    answer: 0,
    hints: ['A patch describes changes. Which of the two bodies mentions the field?'],
    explanation: 'In PATCH, a field that is **absent** is not changed, and a field set to **`null`** is explicitly cleared. Code that uses `if (patch.due)` can\'t tell the two apart, which is the bug the challenge fixes.',
  }),
  matchEx({
    slug: 'match-validation-smells', title: 'Validation smells', skills: ['code-reading', 'crud-validation'],
    prompt: 'Match each line of validation code to what it lets through.',
    pairs: [
      ['`/\\S+@\\S+/.test(email)`', 'Strings that merely contain an email'],
      ['`if (n < 1 || n > 50)`', 'NaN and decimals'],
      ['`const age = Number(body.age)`', 'A blank field as 0'],
      ['`flag = Boolean(body.flag)`', 'The string "false" as true'],
      ['`return { ok: true, value: body }`', 'Every unexpected extra field'],
    ],
    explanation: 'Each smell is a single line, and each is easy to spot once you know it. That is why reading validation code line by line pays off in review.',
  }),
]);
await finishLesson(validation, 'crud-logic/validation', { hunts: signupHunts, retrieves: { 'spot-unanchored-email': 'fullstack-crud/integration/validate-at-the-edge' } });

// ---------------------------------------------------------------- lesson: money and dates
const INVOICE = code`
  // invoice.js: amounts are integer cents; dates are ISO calendar dates ('YYYY-MM-DD')
  const TAX_RATE = 0.0825;

  function invoiceTotals(lines, { discountPct = 0 } = {}) {
    const subtotal = lines.reduce((sum, l) => sum + l.unitCents * l.qty, 0);
    const discount = Math.round((subtotal * discountPct) / 100);
    const taxable = subtotal - discount;
    const tax = Math.round(taxable * TAX_RATE);
    return { subtotal, discount, tax, total: taxable + tax };
  }

  function formatCents(cents) {
    const sign = cents < 0 ? '-' : '';
    const abs = Math.abs(cents);
    return \`\${sign}$\${Math.floor(abs / 100)}.\${String(abs % 100).padStart(2, '0')}\`;
  }

  function addDays(isoDate, days) {
    const d = new Date(isoDate + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function isOverdue(invoice, today) {
    return invoice.status !== 'paid' && invoice.dueDate < today;
  }

  function dueSoon(invoices, today, days) {
    const limit = addDays(today, days);
    return invoices.filter((i) => i.status !== 'paid' && i.dueDate >= today && i.dueDate <= limit).map((i) => i.id);
  }
`;
const INV_DATA = `const lines = [{ unitCents: 1999, qty: 3 }, { unitCents: 250, qty: 2 }];
const invoices = [
  { id: 'A', status: 'open', dueDate: '2026-03-01' },
  { id: 'B', status: 'open', dueDate: '2026-03-05' },
  { id: 'C', status: 'paid', dueDate: '2026-03-03' },
  { id: 'D', status: 'open', dueDate: '2026-03-20' },
];`;

const moneyMd = `
## Money and dates: the two kinds of data that look simple

> **Recap** from [Numbers & math](/lesson/js-fundamentals/values/numbers-math) and [Date-only fields](/lesson/dates-formatting/calendar-logic/date-only-fields): money is integer cents, and a calendar date is a \`YYYY-MM-DD\` string, not an instant. This lesson reads invoice code for the rounding, formatting and comparison mistakes around both.

CRUD apps are full of totals and due dates, and both have well-known traps. Reading code that handles them, look for two conventions:

- **Money as integer cents.** \`0.1 + 0.2\` is \`0.30000000000000004\`, so serious code stores and adds **whole cents** and rounds once, at clearly defined points (after a percentage). Then it formats for display at the very end.
- **Calendar dates as \`YYYY-MM-DD\` strings.** Zero-padded ISO dates sort and compare correctly **as strings**, and they have no time zone to go wrong. Date arithmetic goes through \`Date\` in **UTC** (\`T00:00:00Z\`, \`getUTCDate\`), then back to the string form.

### Worked example

${await traceViz({
  title: 'Totals with a 10% discount',
  code: INVOICE + '\n\n' + INV_DATA + "\nconst t = invoiceTotals(lines, { discountPct: 10 });\nconsole.log(t, formatCents(t.total));\nconsole.log(dueSoon(invoices, '2026-03-01', 7), invoices.filter((i) => isOverdue(i, '2026-03-04')).map((i) => i.id));",
  probes: { 6: ['subtotal'], 8: ['discount', 'taxable'], 9: ['tax'], 15: ['cents', 'sign', 'abs'], 30: ['today', 'limit'] },
  notes: {
    6: '3 × 1999 + 2 × 250 = 6497 cents. Integer math, exact.',
    8: '10% of 6497 is 649.7 → rounded once to 650. Tax applies to what is left.',
    9: '5847 × 0.0825 = 482.3775 → 482 cents.',
    15: 'Display only at the edge: whole dollars, then the cents padded to two digits.',
    30: 'Date math goes through UTC and comes back as a padded ISO string, so string comparison stays correct.',
  },
})}

### Common mistakes

- Adding floating-point dollars and fixing it with \`toFixed(2)\` at the end (which rounds 1.005 *down*).
- Rounding in the wrong place (every line vs. once) without a rule. Two parts of a system then disagree by a cent.
- Formatting \`305\` cents as \`$3.5\` (forgot to pad), or negative amounts as \`-$-3.-50\`.
- Building date strings by hand without zero padding: \`'2026-3-9' > '2026-10-01'\` as strings.
- \`<\` vs \`<=\` on due dates: is an invoice due *today* overdue?
`;

const INVOICE_DECOYS = [
  { from: '(sum, l) => sum + l.unitCents * l.qty', to: '(sum, l) => sum + l.qty * l.unitCents' },
  { from: 'return { subtotal, discount, tax, total: taxable + tax };', to: 'return { subtotal, discount, tax, total: tax + taxable };' },
  { rename: ['abs', 'magnitude'] },
  { from: "const d = new Date(isoDate + 'T00:00:00Z');", to: 'const d = new Date(`${isoDate}T00:00:00Z`);' },
  { from: "i.status !== 'paid' && i.dueDate >= today && i.dueDate <= limit", to: "i.dueDate >= today && i.dueDate <= limit && i.status !== 'paid'" },
];

const invoiceHunts = await hunt(INVOICE, { prelude: INV_DATA, decoys: INVOICE_DECOYS }, [
  { slug: 'spot-cents-padding', title: '$3.5 for three dollars five',
    from: "String(abs % 100).padStart(2, '0')", to: 'abs % 100',
    prompt: 'A refund of 305 cents shows as **$3.5** on the receipt, which customers read as three dollars fifty. Click the line that causes it.',
    driver: 'console.log(formatCents(305), formatCents(1200), formatCents(99));', buggy: '$3.5 $12.0 $0.99', fixed: '$3.05 $12.00 $0.99',
    hints: ['How many digits does `305 % 100` have?'],
    explanation: '`305 % 100` is `5`, which must be shown as `05`. Without `padStart(2, "0")`, single-digit cents lose their leading zero, so the amount reads as fifty cents. Integer cents are only half the story: formatting must be exact too.' },
  { slug: 'spot-negative-format', title: 'Refunds print as -$-3.-50',
    from: 'const abs = Math.abs(cents);', to: 'const abs = cents;',
    prompt: 'Credit notes are negative amounts. `formatCents(-350)` should print `-$3.50`, but the PDF shows `-$-4.-50`. Click the line that causes it.',
    driver: 'console.log(formatCents(-350), formatCents(350));', buggy: '-$-4.-50 $3.50', fixed: '-$3.50 $3.50',
    hints: ['The sign is handled separately. What should the rest of the function work with?'],
    explanation: 'The sign is printed once, so the arithmetic must use the absolute value. With the raw negative number, `Math.floor(-3.5)` is −4 and `-350 % 100` is −50. Reading tip: when a function splits "sign" from "magnitude", check that every later line uses the magnitude.' },
  { slug: 'spot-tax-base', title: 'Customers pay tax on the discount', skills: ['data-transformation'],
    from: 'const tax = Math.round(taxable * TAX_RATE);', to: 'const tax = Math.round(subtotal * TAX_RATE);',
    prompt: 'An accountant notices that with a 10% coupon, the tax line is too high: tax is charged on the full price instead of the discounted price. For the sample invoice, tax should be 482 cents. Click the line that causes it.',
    driver: 'console.log(JSON.stringify(invoiceTotals(lines, { discountPct: 10 })));', buggy: '{"subtotal":6497,"discount":650,"tax":536,"total":6383}', fixed: '{"subtotal":6497,"discount":650,"tax":482,"total":6329}',
    hints: ['The function computes `taxable`. Which line ignores it?'],
    explanation: 'The code even names the right base (`taxable`) on the line before, but the tax uses `subtotal`. When a function computes an intermediate value, each later line should either use it or have a reason not to. An unused intermediate is a strong bug signal.' },
  { slug: 'spot-percent-rounding', title: 'Fractional cents in the database',
    from: 'const discount = Math.round((subtotal * discountPct) / 100);', to: 'const discount = Math.round(subtotal * discountPct) / 100;',
    prompt: 'The `discount` column, an integer number of cents, has started rejecting inserts with values like `649.7`. Click the line that causes it.',
    driver: 'console.log(JSON.stringify(invoiceTotals(lines, { discountPct: 10 })));', buggy: '{"subtotal":6497,"discount":649.7,"tax":482,"total":6329.3}', fixed: '{"subtotal":6497,"discount":650,"tax":482,"total":6329}',
    hints: ['Look at where the parentheses put `Math.round`: before or after the division?'],
    explanation: 'Rounding must happen **after** the division by 100. Here `Math.round` rounds the product (already a whole number) and then divides, producing fractional cents that flow into the total. Read the parentheses around every rounding call.' },
  { slug: 'spot-unpadded-date', title: '"Due soon" includes next month', skills: ['date-math'],
    from: 'return d.toISOString().slice(0, 10);', to: 'return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;',
    prompt: 'The "due in the next 7 days" widget for 1 March shows invoices A and B, which is right, and also **D**, which is due on 20 March. Click the line that causes it.',
    driver: "console.log(addDays('2026-03-01', 7), dueSoon(invoices, '2026-03-01', 7).join(','));", buggy: '2026-3-8 A,B,D', fixed: '2026-03-08 A,B',
    hints: ['The filter compares dates as strings. Is `limit` in the same format as `dueDate`?'],
    explanation: 'String comparison works for dates only when every part is zero-padded. `"2026-03-20" <= "2026-3-8"` compares `"0"` with `"3"` at the first difference, so it is `true`. Any hand-built date string must pad months and days, or use `toISOString().slice(0, 10)`.' },
  { slug: 'spot-overdue-today', title: 'Due today is flagged overdue', skills: ['date-math'],
    from: 'invoice.dueDate < today', to: 'invoice.dueDate <= today',
    prompt: 'Customers get "Your invoice is overdue" emails on the morning of the due date. On 4 March, invoice B (due 5 March) is fine, but an invoice due on 4 March is flagged. Click the line that causes it.',
    driver: "console.log(isOverdue({ status: 'open', dueDate: '2026-03-04' }, '2026-03-04'), isOverdue({ status: 'open', dueDate: '2026-03-03' }, '2026-03-04'));", buggy: 'true true', fixed: 'false true',
    hints: ['On its due date, is an invoice overdue?'],
    explanation: 'An invoice is overdue only **after** its due date, so the comparison is strictly less-than. Boundary operators on dates encode a business rule. When you read one, say the rule out loud with the boundary date.' },
]);

const money = lesson('money-dates', 'Money, Dates & Totals', moneyMd, [
  await checkedQuiz({
    slug: 'quiz-float-money', title: 'Why cents?', difficulty: 2, skills: ['code-reading'],
    prompt: 'A legacy cart adds prices as floating-point dollars. What does this print?\n\n' + fence(code`
      const prices = [0.1, 0.2, 0.3];
      const total = prices.reduce((a, b) => a + b, 0);
      console.log(total === 0.6, total.toFixed(2), (1.005).toFixed(2));
    `),
    run: { title: 'floating point dollars', code: code`
      const prices = [0.1, 0.2, 0.3];
      const total = prices.reduce((a, b) => a + b, 0);
      console.log(total === 0.6, total.toFixed(2), (1.005).toFixed(2));
    `, probes: { 3: ['total'] } },
    options: ['false 0.60 1.00', 'true 0.60 1.01', 'false 0.60 1.01', 'true 0.60 1.00'],
    answer: 'false 0.60 1.00',
    hints: ['`0.1 + 0.2` is not exactly `0.3`. And `1.005` is stored as slightly *less* than 1.005.'],
    explanation: 'The float sum is `0.6000000000000001`, so the equality check fails, although `toFixed(2)` hides it. `1.005` is really `1.00499999999999989…`, so it rounds **down** to `1.00`. This is why money code works in integer cents and rounds explicitly.',
  }),
  ...invoiceHunts,
  await tracedOut({
    slug: 'trace-invoice-totals', title: 'Trace three invoices', difficulty: 2, skills: ['code-reading', 'data-transformation'],
    prompt: 'Using the lesson\'s `invoiceTotals` and `formatCents`, predict the three formatted totals.',
    code: code`
      const TAX_RATE = 0.0825;
      function invoiceTotals(lines, { discountPct = 0 } = {}) {
        const subtotal = lines.reduce((sum, l) => sum + l.unitCents * l.qty, 0);
        const discount = Math.round((subtotal * discountPct) / 100);
        const taxable = subtotal - discount;
        const tax = Math.round(taxable * TAX_RATE);
        return { subtotal, discount, tax, total: taxable + tax };
      }
      function formatCents(cents) {
        const sign = cents < 0 ? '-' : '';
        const abs = Math.abs(cents);
        return \`\${sign}$\${Math.floor(abs / 100)}.\${String(abs % 100).padStart(2, '0')}\`;
      }
      const carts = [
        [[{ unitCents: 1000, qty: 1 }], 0],
        [[{ unitCents: 400, qty: 5 }], 50],
        [[{ unitCents: 99, qty: 1 }], 100],
      ];
      for (const [lines, pct] of carts) console.log(formatCents(invoiceTotals(lines, { discountPct: pct }).total));
    `,
    trace: { title: 'three carts', probes: { 6: ['subtotal', 'discount', 'taxable'] } },
    hints: ['Tax on 1000 cents is 82.5 → `Math.round` gives 83.', 'A 100% discount leaves nothing to tax.'],
    explanation: '1000 + round(82.5) = 1083 → `$10.83` (`Math.round` rounds .5 up). 5 × 400 = 2000, half off → 1000, plus 83 tax → `$10.83` again. 99 with a 100% discount → 0 taxable, 0 tax → `$0.00`. Tracing money code with small round numbers is the fastest way to check the order of discount, tax and rounding.',
  }),
  stepsEx({
    slug: 'walk-date-math', title: 'Read UTC date arithmetic', skills: ['code-reading', 'date-math'],
    prompt: 'Read `addDays` from the lesson.\n\n' + fence(code`
      function addDays(isoDate, days) {
        const d = new Date(isoDate + 'T00:00:00Z');
        d.setUTCDate(d.getUTCDate() + days);
        return d.toISOString().slice(0, 10);
      }
    `),
    steps: [
      { text: 'Line 2 builds midnight **UTC** for the calendar date: the trailing `Z` means UTC, so the server\'s time zone cannot shift the day.',
        question: 'What does `addDays("2026-01-30", 3)` return?', options: ['"2026-02-02"', '"2026-01-33"', '"2026-02-01"', 'It throws'], answer: 0 },
      { text: '`setUTCDate(33)` rolls over into February automatically: 30 Jan + 3 days = 2 Feb. `Date` handles month lengths and leap years.',
        question: 'Why is `getUTCDate` used instead of `getDate`?', options: ['`getDate` reads the local time zone, maybe another day', '`getUTCDate` also handles leap years correctly', '`getDate` returns the day of the week, not of the month', 'There is no difference for ISO date strings'], answer: 0 },
      { text: 'Local getters interpret the instant in the server\'s time zone, so midnight UTC is still "yesterday" in New York. Mixing UTC construction with local getters is a classic off-by-one-day bug. Line 4 turns the result back into a padded ISO date string that compares correctly.' },
    ],
    explanation: 'Calendar-date code that stays in UTC from construction to output never depends on where the server runs. When you read date code, check that the construction, the arithmetic and the output all use the same zone.',
  }),
]);
await finishLesson(money, 'crud-logic/money-dates', { hunts: invoiceHunts, retrieves: { 'quiz-float-money': 'js-fundamentals/values/integer-cents', 'spot-unpadded-date': 'dates-formatting/calendar-logic/date-only-fields' } });

export default module_(M, 'Reading CRUD Business Logic', [lists, validation, money]);
