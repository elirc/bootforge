import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, RES, REPO, CLOCK, TASK, WITH_SCHEMA, INS } from './_task.mjs';

const M = 'lists-tests';

// ---------- Lesson 1: list queries ----------

const B64 = "const enc = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');";

const listQueries = lesson('list-queries', 'Filtering, Sorting & Pagination', `
## GET /tasks grows up

A real task list needs \`GET /tasks?status=todo&tag=work&q=report&sort=dueDate&limit=20\`. *Full-Stack CRUD Patterns* introduced offset and cursor paging and sort whitelists in isolation. Here you wire them into this project's schema, where tags live in their own table and every query is scoped to the signed-in owner.

The pipeline has three stages:

1. **Parse** the query string into a validated object (every value arrives as a string).
2. **Build** a parameterized \`WHERE\` clause from the filters, and an \`ORDER BY\` from a **whitelist**. Column names cannot be bound with \`?\`, so user input must never be pasted into \`ORDER BY\`.
3. **Page** with a keyset cursor: "give me the next 20 after the last task I saw".

### Worked example: building WHERE safely

\`\`\`js
function buildWhere(ownerId, f) {
  const parts = ['owner_id = ?'];
  const params = [ownerId];
  if (f.status) { parts.push('status = ?'); params.push(f.status); }
  if (f.tag) {
    parts.push('EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = tasks.id AND tt.tag = ?)');
    params.push(f.tag);
  }
  return { sql: parts.join(' AND '), params };
}
\`\`\`

Line by line: the owner condition is always first, so no filter combination can escape the user's own tasks. Each optional filter adds a SQL fragment **with a placeholder** and pushes its value onto \`params\` in the same order. The tag filter uses \`EXISTS\` against \`task_tags\`, which matches exactly and never duplicates a task with several tags (a plain \`JOIN\` would).

## Why a keyset cursor?

With \`LIMIT 20 OFFSET 40\`, a task created while the user scrolls shifts every row, so page 3 repeats one task or skips one. A **keyset cursor** remembers the sort key of the last row, here \`(created_at, id)\`, and asks for rows strictly after it:

\`\`\`sql
WHERE owner_id = ? AND (created_at > ? OR (created_at = ? AND id > ?))
ORDER BY created_at, id
LIMIT 21
\`\`\`

The \`id\` breaks ties between tasks created in the same millisecond. Fetching \`limit + 1\` rows tells you whether a next page exists without a second query. The cursor itself is the last row's key, JSON-encoded and base64url'd, so clients treat it as an opaque string.

### Common mistakes

- \`ORDER BY \${req.query.sort}\`: SQL injection through a column name.
- Filtering by tag with \`JOIN task_tags\`, which returns a task once per matching tag row.
- Forgetting to escape \`%\` and \`_\` in a search term used with \`LIKE\`.
- Keyset paging on a non-unique key (\`created_at\` alone), which skips rows that tie.
`, [
  quiz({
    slug: 'quiz-keyset-why',
    prompt: 'A user scrolls their task list with `LIMIT 20 OFFSET n` while a teammate keeps adding tasks. What goes wrong, and what fixes it?',
    options: [
      'New rows shift the offsets, so pages repeat or skip tasks; a keyset cursor on (created_at, id) fixes it',
      'Nothing goes wrong; OFFSET is stable under inserts because SQLite sorts by rowid first',
      'The query gets slower as pages grow, so the fix is to add an index on the title column',
      'SQLite rejects OFFSET values above 100, so the client has to switch to a bigger LIMIT and filter the extra rows',
    ],
    answer: 0,
    hints: ['OFFSET counts rows, and the rows before the offset can change.'],
    explanation: 'OFFSET means "skip n rows", and inserts change which rows those are. A keyset cursor says "rows after this exact key", which inserts elsewhere cannot disturb.',
  }),
  flashcard({
    slug: 'card-sort-whitelist',
    front: 'Why must the `sort` query parameter go through a whitelist instead of a `?` placeholder?',
    back: 'Placeholders bind **values**, not identifiers. `ORDER BY ?` sorts by a constant. So map allowed names (`dueDate`) to known SQL (`due_date`) and reject everything else.',
    explanation: 'A whitelist turns user input into one of a few SQL strings you wrote yourself, so nothing the user types reaches the SQL text.',
  }),
  stepsEx({
    slug: 'worked-next-page',
    title: 'Computing the next page',
    prompt: 'Goal: return 2 tasks per page ordered by `(created_at, id)` with a `nextCursor`. Rows (created_at, id): (10, 1), (20, 2), (20, 3), (30, 4).',
    steps: [
      { text: 'Recap: `GET /tasks` from the handlers module returned everything as `{ data, count }`. Now page it. First request, no cursor: `ORDER BY created_at, id LIMIT 3` (limit + 1).',
        question: 'Which rows come back?', options: ['(10,1), (20,2), (20,3)', '(10,1), (20,2)', 'All four'], answer: 0 },
      { text: 'Three rows came back for a limit of 2, so a next page exists. Return the first two, and build the cursor from the **last returned** row: `(20, 2)`.',
        question: 'With cursor (20, 2), which condition selects the next page?', options: ['`created_at > 20`', '`created_at > 20 OR (created_at = 20 AND id > 2)`', '`id > 2`'], answer: 1 },
      { text: '`created_at > 20` alone would skip (20, 3), which ties on time. The tie-breaker on `id` keeps it. Second page: (20, 3), (30, 4), and no third row.',
        question: 'What is `nextCursor` on the second page?', options: ['A cursor for (30, 4)', '`null`'], answer: 1 },
      { text: 'Only 2 rows came back for limit 2 (no extra row), so this is the last page: `nextCursor: null`. The client stops when it sees `null`.\n\n```js\nconst rows = stmt.all(...params, limit + 1);\nconst data = rows.slice(0, limit);\nconst last = data.at(-1);\nconst nextCursor = rows.length > limit ? encode([last.created_at, last.id]) : null;\n```' },
    ],
    hints: ['The extra row only tells you a next page exists; it is never returned.'],
    explanation: 'Keyset paging needs a unique, ordered key, an "after this key" condition that handles ties, and the limit + 1 trick to know when to stop. Each page is computed from the previous page\'s last row, so inserts elsewhere never shift it.',
    skills: ['pagination'],
  }),
  fnEx({
    slug: 'parse-list-query',
    title: 'Parse the list query',
    prompt: `Export \`parseListQuery(query)\`. \`query\` maps names to strings. Allowed: \`status\`, \`tag\`, \`q\`, \`sort\`, \`order\`, \`limit\`, \`cursor\`. Collect all errors:

- unknown key → \`'unknown parameter'\`
- \`status\`: todo, doing or done → else \`'invalid status'\`
- \`tag\`: matches \`/^[a-z0-9-]{1,20}$/\` → else \`'invalid tag'\`
- \`q\`: 1-100 chars after trimming → else \`'q must be 1-100 characters'\`; store trimmed
- \`sort\`: createdAt, dueDate, priority or title; default \`'createdAt'\` → else \`'invalid sort'\`
- \`order\`: asc or desc; default \`'asc'\` → else \`'invalid order'\`
- \`limit\`: digits only, 1-100, stored as a number; default \`20\` → else \`'limit must be 1-100'\`
- \`cursor\`: any non-empty string, kept as is → else \`'invalid cursor'\`

Return \`{ ok: true, value }\` (only present filters, plus \`sort\`, \`order\`, \`limit\`) or \`{ ok: false, errors }\`.`,
    fn: 'parseListQuery',
    starter: S('parseListQuery(query)'),
    solution: `const ALLOWED = ['status', 'tag', 'q', 'sort', 'order', 'limit', 'cursor'];
export function parseListQuery(query) {
  const errors = {};
  const value = { sort: 'createdAt', order: 'asc', limit: 20 };
  for (const key of Object.keys(query)) if (!ALLOWED.includes(key)) errors[key] = 'unknown parameter';
  if ('status' in query) {
    if (['todo', 'doing', 'done'].includes(query.status)) value.status = query.status; else errors.status = 'invalid status';
  }
  if ('tag' in query) {
    if (typeof query.tag === 'string' && /^[a-z0-9-]{1,20}$/.test(query.tag)) value.tag = query.tag; else errors.tag = 'invalid tag';
  }
  if ('q' in query) {
    const q = typeof query.q === 'string' ? query.q.trim() : '';
    if (q.length >= 1 && q.length <= 100) value.q = q; else errors.q = 'q must be 1-100 characters';
  }
  if ('sort' in query) {
    if (['createdAt', 'dueDate', 'priority', 'title'].includes(query.sort)) value.sort = query.sort; else errors.sort = 'invalid sort';
  }
  if ('order' in query) {
    if (query.order === 'asc' || query.order === 'desc') value.order = query.order; else errors.order = 'invalid order';
  }
  if ('limit' in query) {
    const n = /^\\d+$/.test(String(query.limit)) ? Number(query.limit) : NaN;
    if (n >= 1 && n <= 100) value.limit = n; else errors.limit = 'limit must be 1-100';
  }
  if ('cursor' in query) {
    if (typeof query.cursor === 'string' && query.cursor !== '') value.cursor = query.cursor; else errors.cursor = 'invalid cursor';
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}`,
    cases: [
      { args: [{}], expect: { ok: true, value: { sort: 'createdAt', order: 'asc', limit: 20 } } },
      { args: [{ status: 'todo', tag: 'work', q: '  report ', sort: 'dueDate', order: 'desc', limit: '5', cursor: 'abc' }], expect: { ok: true, value: { sort: 'dueDate', order: 'desc', limit: 5, status: 'todo', tag: 'work', q: 'report', cursor: 'abc' } } },
      { args: [{ status: 'open', sort: 'owner_id', limit: '0', page: '2' }], expect: { ok: false, errors: { page: 'unknown parameter', status: 'invalid status', sort: 'invalid sort', limit: 'limit must be 1-100' } } },
      { args: [{ limit: '20abc', order: 'DESC', q: '   ' }], expect: { ok: false, errors: { q: 'q must be 1-100 characters', order: 'invalid order', limit: 'limit must be 1-100' } } },
      { args: [{ limit: '100', tag: 'Work' }], expect: { ok: false, errors: { tag: 'invalid tag' } } },
      { args: [{ limit: '101' }], expect: { ok: false, errors: { limit: 'limit must be 1-100' } } },
    ],
    hints: ['Start `value` with the defaults and overwrite them.', 'Use a digits-only regex before `Number()` so `"20abc"` fails.'],
    explanation: 'Query strings are untrusted strings, so every parameter is checked against a closed set or a strict pattern and converted on the way in. The rest of the list pipeline (SQL builder, pager) can then trust `value` completely, including that `sort` is one of four known names.',
    skills: ['crud-validation', 'pagination'],
  }),
  fnEx({
    slug: 'escape-like',
    title: 'Escape a LIKE pattern',
    prompt: 'Export `escapeLike(term)`. For a search with `title LIKE ? ESCAPE \'\\\'`, put a backslash in front of every `\\`, `%` and `_` in `term`, so they match literally.',
    fn: 'escapeLike',
    starter: S('escapeLike(term)'),
    solution: "export function escapeLike(term) {\n  return term.replace(/[\\\\%_]/g, (ch) => '\\\\' + ch);\n}",
    cases: [
      { args: ['report'], expect: 'report' },
      { args: ['100%'], expect: '100\\%' },
      { args: ['snake_case'], expect: 'snake\\_case' },
      { args: ['a\\b'], expect: 'a\\\\b' },
      { args: ['%_%'], expect: '\\%\\_\\%' },
    ],
    hints: ['One regex character class with the three special characters.', 'Escape the backslash first, or do all three in one pass.'],
    explanation: 'In `LIKE`, `%` matches any run of characters and `_` matches one character. Without escaping, searching for "100%" would match "1000 tasks". Doing it in one regex pass avoids double-escaping the backslashes you add.',
    skills: ['injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-build-where',
    title: 'Build the WHERE clause',
    prompt: 'Arrange the lines into `buildWhere(ownerId, f)` so the owner check is always present and values stay in placeholders.',
    lines: [
      'function buildWhere(ownerId, f) {',
      '  const parts = ["owner_id = ?"];',
      '  const params = [ownerId];',
      '  if (f.status) {',
      '    parts.push("status = ?");',
      '    params.push(f.status);',
      '  }',
      '  return { sql: parts.join(" AND "), params };',
      '}',
    ],
    distractors: ['    parts.push(`status = \'${f.status}\'`);'],
    hints: ['Every fragment pushed into `parts` must have a matching value pushed into `params`.'],
    explanation: 'The owner condition is the starting point, and each filter adds a placeholder fragment plus its value in the same order. The distractor pastes the value into SQL text, which reopens SQL injection.',
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'build-where',
    title: 'Filters to SQL',
    prompt: `Export \`buildWhere(ownerId, f)\` returning \`{ sql, params }\`. Fragments, in this order, joined by \`' AND '\`:

1. always \`owner_id = ?\` (param \`ownerId\`)
2. if \`f.status\`: \`status = ?\`
3. if \`f.tag\`: \`EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = tasks.id AND tt.tag = ?)\`
4. if \`f.q\`: \`title LIKE ? ESCAPE '\\'\` with param \`'%' + escaped + '%'\`, where \`\\\`, \`%\` and \`_\` in \`q\` are each prefixed with a backslash`,
    fn: 'buildWhere',
    starter: S('buildWhere(ownerId, f)'),
    solution: `export function buildWhere(ownerId, f) {
  const parts = ['owner_id = ?'];
  const params = [ownerId];
  if (f.status) { parts.push('status = ?'); params.push(f.status); }
  if (f.tag) { parts.push('EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = tasks.id AND tt.tag = ?)'); params.push(f.tag); }
  if (f.q) { parts.push("title LIKE ? ESCAPE '\\\\'"); params.push('%' + f.q.replace(/[\\\\%_]/g, (c) => '\\\\' + c) + '%'); }
  return { sql: parts.join(' AND '), params };
}`,
    cases: [
      { args: [1, {}], expect: { sql: 'owner_id = ?', params: [1] } },
      { args: [2, { status: 'done' }], expect: { sql: 'owner_id = ? AND status = ?', params: [2, 'done'] } },
      { args: [1, { tag: 'work', q: '50%' }], expect: { sql: "owner_id = ? AND EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = tasks.id AND tt.tag = ?) AND title LIKE ? ESCAPE '\\'", params: [1, 'work', '%50\\%%'] } },
      { args: [3, { status: 'todo', tag: 'a', q: 'x' }], expect: { sql: "owner_id = ? AND status = ? AND EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = tasks.id AND tt.tag = ?) AND title LIKE ? ESCAPE '\\'", params: [3, 'todo', 'a', '%x%'] } },
    ],
    hints: ['Keep `parts` and `params` in lockstep.', 'The search value wraps the escaped term in `%` on both sides.'],
    explanation: 'Every user value ends up in `params`, never in `sql`, so no filter can change the query\'s structure. The owner condition is unconditional, and the `EXISTS` subquery filters by tag without duplicating tasks.',
    skills: ['injection-defense', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-order-by-injection',
    title: 'Sorting runs arbitrary SQL',
    prompt: 'A security scan finds that `GET /tasks?sort=(CASE WHEN (SELECT 1) THEN title END)` is accepted and executed, and `?sort=owner_id` exposes an internal column ordering. Click the buggy line.',
    code: code`
      function listTasks(db, ownerId, query) {
        const where = buildWhere(ownerId, query);
        const order = query.order === 'desc' ? 'DESC' : 'ASC';
        const sql = 'SELECT id, title FROM tasks WHERE ' + where.sql +
          ' ORDER BY ' + (query.sort ?? 'created_at') + ' ' + order + ', id';
        return db.prepare(sql).all(...where.params);
      }`,
    bugLines: [5],
    hints: ['Line 3 is safe: `order` can only be one of two strings. What about `sort`?'],
    explanation: 'Line 5 pastes `query.sort` straight into the SQL text. Placeholders cannot fix this (they bind values, not column names), so map the parameter through a whitelist such as `{ createdAt: "created_at", title: "title" }` and reject anything else. Line 3 already does the right thing for `order`.',
    skills: ['injection-defense', 'debugging'],
  }),
  codeEx({
    slug: 'cursor-codec',
    title: 'Encode and decode cursors',
    prompt: `Export two functions:

- \`encodeCursor(createdAt, id)\`: JSON-encode the array \`[createdAt, id]\` and return it as a base64url string (\`Buffer.from(json).toString('base64url')\`).
- \`decodeCursor(cursor)\`: reverse it. Return \`{ createdAt, id }\`, or \`null\` if the string is not valid base64url JSON of an array of exactly two safe integers with \`id > 0\`. Never throw.`,
    starter: 'export function encodeCursor(createdAt, id) {\n  // your code here\n}\n\nexport function decodeCursor(cursor) {\n  // your code here\n}\n',
    solution: `export function encodeCursor(createdAt, id) {
  return Buffer.from(JSON.stringify([createdAt, id])).toString('base64url');
}
export function decodeCursor(cursor) {
  try {
    const v = JSON.parse(Buffer.from(String(cursor), 'base64url').toString('utf8'));
    if (!Array.isArray(v) || v.length !== 2 || !v.every(Number.isSafeInteger) || v[1] <= 0) return null;
    return { createdAt: v[0], id: v[1] };
  } catch {
    return null;
  }
}`,
    tests: [
      t('round trip', `${has('encodeCursor')} ${has('decodeCursor')} const c = mod.encodeCursor(1700000000000, 42); assert.match(c, /^[A-Za-z0-9_-]+$/); assert.deepStrictEqual(mod.decodeCursor(c), { createdAt: 1700000000000, id: 42 }); assert.equal(c, Buffer.from('[1700000000000,42]').toString('base64url'));`),
      t('garbage gives null', `${has('decodeCursor')} ${B64} for (const bad of ['', 'not-base64!', enc({ createdAt: 1, id: 2 }), enc([1]), enc([1, 2, 3]), enc(['1', 2]), enc([1, 0]), enc([1.5, 2]), Buffer.from('{oops').toString('base64url')]) assert.equal(mod.decodeCursor(bad), null, bad);`),
      t('zero and negative createdAt are valid; unsafe numbers are not', `${has('encodeCursor')} ${has('decodeCursor')} ${B64} assert.deepStrictEqual(mod.decodeCursor(mod.encodeCursor(0, 1)), { createdAt: 0, id: 1 }); assert.deepStrictEqual(mod.decodeCursor(mod.encodeCursor(-5, 3)), { createdAt: -5, id: 3 }); for (const bad of [undefined, null, enc([1, -2]), enc([2 ** 53, 1]), enc([1, 2 ** 53])]) assert.equal(mod.decodeCursor(bad), null, String(bad));`),
    ],
    hints: ['Wrap decoding in try/catch; `JSON.parse` throws on junk.', 'Check the decoded shape before trusting it.'],
    explanation: 'Cursors come back from clients, so they are untrusted input like any other. Base64url keeps them URL-safe and opaque, and strict shape checks after decoding mean a tampered cursor becomes a clean `400 invalid_cursor` instead of a crash or a weird query.',
    skills: ['pagination', 'crud-validation'],
  }),
  codeEx({
    slug: 'list-filtered',
    title: 'Filtered, sorted list',
    prompt: `Export \`listFiltered(db, ownerId, f)\`. The full schema exists. \`f\` is a parsed query (\`status?\`, \`tag?\`, \`q?\`, \`sort\`, \`order\`). Return \`[{ id, title }]\` for the owner's tasks matching every filter (\`tag\` via \`task_tags\`, \`q\` as a case-insensitive substring of \`title\` with \`%\` and \`_\` matched literally).

Sorting, via a whitelist: \`createdAt\` → \`created_at\`; \`title\` → \`title\`; \`priority\` → high, medium, low for \`asc\`; \`dueDate\` → \`due_date\` with \`NULL\` due dates **last in both orders**. \`order: 'desc'\` reverses the key. Always break ties with \`id\` ascending. All values must be bound with placeholders.`,
    starter: S('listFiltered(db, ownerId, f)'),
    solution: `const SORTS = {
  createdAt: (dir) => \`created_at \${dir}\`,
  title: (dir) => \`title \${dir}\`,
  priority: (dir) => \`CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END \${dir}\`,
  dueDate: (dir) => \`due_date IS NULL, due_date \${dir}\`,
};
export function listFiltered(db, ownerId, f) {
  const parts = ['owner_id = ?'];
  const params = [ownerId];
  if (f.status) { parts.push('status = ?'); params.push(f.status); }
  if (f.tag) { parts.push('EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = tasks.id AND tt.tag = ?)'); params.push(f.tag); }
  if (f.q) { parts.push("title LIKE ? ESCAPE '\\\\'"); params.push('%' + f.q.replace(/[\\\\%_]/g, (c) => '\\\\' + c) + '%'); }
  const dir = f.order === 'desc' ? 'DESC' : 'ASC';
  const orderBy = (SORTS[f.sort] ?? SORTS.createdAt)(dir);
  const sql = \`SELECT id, title FROM tasks WHERE \${parts.join(' AND ')} ORDER BY \${orderBy}, id ASC\`;
  return db.prepare(sql).all(...params).map((r) => ({ id: r.id, title: r.title }));
}`,
    tests: [
      t('filters by status, tag and owner', `${has('listFiltered')} ${WITH_SCHEMA} ${INS} ins(1, 1, 'Write report', { tags: ['work'] }); ins(2, 1, 'Buy milk', { tags: ['home'], status: 'done' }); ins(3, 1, 'Plan sprint', { tags: ['work', 'q4'] }); ins(4, 2, 'Bens work', { tags: ['work'] }); assert.deepStrictEqual(mod.listFiltered(db, 1, { tag: 'work', sort: 'createdAt', order: 'asc' }), [{ id: 1, title: 'Write report' }, { id: 3, title: 'Plan sprint' }]); assert.deepStrictEqual(mod.listFiltered(db, 1, { status: 'done', sort: 'createdAt', order: 'asc' }), [{ id: 2, title: 'Buy milk' }]);`),
      t('search is literal and case-insensitive', `${has('listFiltered')} ${WITH_SCHEMA} ${INS} ins(1, 1, 'Raise to 100%'); ins(2, 1, 'Raise to 1000'); ins(3, 1, 'REPORT draft'); assert.deepStrictEqual(mod.listFiltered(db, 1, { q: '100%', sort: 'createdAt', order: 'asc' }).map((r) => r.id), [1]); assert.deepStrictEqual(mod.listFiltered(db, 1, { q: 'report', sort: 'createdAt', order: 'asc' }).map((r) => r.id), [3]); assert.deepStrictEqual(mod.listFiltered(db, 1, { q: "' OR 1=1 --", sort: 'createdAt', order: 'asc' }), []);`),
      t('priority sort with id tie-break', `${has('listFiltered')} ${WITH_SCHEMA} ${INS} ins(1, 1, 'a', { priority: 'low' }); ins(2, 1, 'b', { priority: 'high' }); ins(3, 1, 'c', { priority: 'medium' }); ins(4, 1, 'd', { priority: 'high' }); assert.deepStrictEqual(mod.listFiltered(db, 1, { sort: 'priority', order: 'asc' }).map((r) => r.id), [2, 4, 3, 1]); assert.deepStrictEqual(mod.listFiltered(db, 1, { sort: 'priority', order: 'desc' }).map((r) => r.id), [1, 3, 2, 4]);`),
      t('due dates with nulls last both ways', `${has('listFiltered')} ${WITH_SCHEMA} ${INS} ins(1, 1, 'a'); ins(2, 1, 'b', { dueDate: '2026-11-02' }); ins(3, 1, 'c', { dueDate: '2026-11-01' }); ins(4, 1, 'd'); assert.deepStrictEqual(mod.listFiltered(db, 1, { sort: 'dueDate', order: 'asc' }).map((r) => r.id), [3, 2, 1, 4]); assert.deepStrictEqual(mod.listFiltered(db, 1, { sort: 'dueDate', order: 'desc' }).map((r) => r.id), [2, 3, 1, 4]);`),
      t('title sort desc', `${has('listFiltered')} ${WITH_SCHEMA} ${INS} ins(1, 1, 'b'); ins(2, 1, 'c'); ins(3, 1, 'a'); assert.deepStrictEqual(mod.listFiltered(db, 1, { sort: 'title', order: 'desc' }).map((r) => r.title), ['c', 'b', 'a']);`),
    ],
    hints: ['Reuse `buildWhere` logic for the filters.', 'A map from sort name to an ORDER BY fragment is your whitelist.', '`due_date IS NULL` sorts 0 before 1, which pushes NULLs last regardless of direction.'],
    explanation: 'The query text is built only from fragments you wrote (the whitelist and the filter templates), while every user value travels as a parameter. Two small tricks complete it: a `CASE` gives priorities a meaningful order, and sorting on `due_date IS NULL` first keeps undated tasks at the bottom in both directions.',
    skills: ['injection-defense', 'data-transformation'],
  }),
  matchEx({
    slug: 'match-query-to-sql',
    title: 'Query parameters to SQL',
    prompt: 'Match each query parameter with the SQL it produces in this project.',
    pairs: [
      ['`status=done`', 'status = ? with "done"'],
      ['`tag=work`', 'EXISTS subquery on task_tags'],
      ['`q=50%`', 'title LIKE ? with an escaped pattern'],
      ['`sort=dueDate`', 'due_date IS NULL, due_date ASC'],
      ['`cursor=...`', 'created_at > ? OR (created_at = ? AND id > ?)'],
    ],
    hints: ['Only one of these becomes part of ORDER BY.'],
    explanation: 'Filters become placeholder conditions, `sort` becomes a whitelisted ORDER BY fragment, and the cursor becomes the keyset condition. Seeing them side by side shows that none of them put user text into SQL.',
  }),
  codeEx({
    slug: 'attach-tags-batched',
    title: 'Tags for a whole page in one query',
    prompt: `\`listFiltered\` returns a page of \`[{ id, title }]\`, but the list screen also shows each task's tags. The first version called \`SELECT tag FROM task_tags WHERE task_id = ?\` once per task: 1 + N statements per request. Export \`withTags(db, page)\` (full schema) that returns a NEW array \`[{ id, title, tags }]\`:

- same tasks, same order as \`page\`; \`tags\` sorted alphabetically, \`[]\` for a task without tags;
- ONE statement for the whole page (\`WHERE task_id IN (?, ?, ...)\`), and no statement at all for an empty page;
- bind the ids (only the \`?\` list is built dynamically) and do not modify \`page\` or its objects.`,
    starter: S('withTags(db, page)'),
    solution: `export function withTags(db, page) {
  if (page.length === 0) return [];
  const ids = page.map((t) => t.id);
  const rows = db.prepare('SELECT task_id, tag FROM task_tags WHERE task_id IN (' + ids.map(() => '?').join(', ') + ') ORDER BY tag').all(...ids);
  const byTask = new Map(ids.map((id) => [id, []]));
  for (const row of rows) byTask.get(row.task_id).push(row.tag);
  return page.map((t) => ({ ...t, tags: byTask.get(t.id) }));
}`,
    tests: [
      t('tags sorted per task, page order kept', `${has('withTags')} ${WITH_SCHEMA} ${INS} ins(1, 1, 'a', { tags: ['work', 'q4'] }); ins(2, 1, 'b'); ins(3, 1, 'c', { tags: ['home'] }); ins(4, 2, 'd', { tags: ['secret'] }); assert.deepStrictEqual(mod.withTags(db, [{ id: 3, title: 'c' }, { id: 1, title: 'a' }, { id: 2, title: 'b' }]), [{ id: 3, title: 'c', tags: ['home'] }, { id: 1, title: 'a', tags: ['q4', 'work'] }, { id: 2, title: 'b', tags: [] }]);`),
      t('edge: one statement for 40 tasks, none for an empty page', `${has('withTags')} ${WITH_SCHEMA} ${INS} for (let i = 100; i < 140; i++) ins(i, 1, 't' + i, { tags: ['x' + (i % 3), 'all'] }); let execs = 0; const sqls = []; const prep0 = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); const st = prep0(sql); return { all: (...a) => { execs++; return st.all(...a); }, get: (...a) => { execs++; return st.get(...a); }, iterate: (...a) => { execs++; return st.iterate(...a); }, run: (...a) => { execs++; return st.run(...a); } }; }; const page = Array.from({ length: 40 }, (_, k) => ({ id: 100 + k, title: 't' + (100 + k) })); const out = mod.withTags(db, page); assert.equal(out.length, 40); assert.deepStrictEqual(out[0].tags, ['all', 'x1']); assert.equal(execs, 1, 'ran ' + execs + ' statements for 40 tasks: load every tag of the page in one IN query'); assert.ok(sqls.every((s) => !/\\b1[0-3]\\d\\b/.test(s)), 'bind the ids: ' + sqls.join(' | ')); execs = 0; assert.deepStrictEqual(mod.withTags(db, []), []); assert.equal(execs, 0, 'an empty page needs no query');`),
      t('the page is not modified', `${has('withTags')} ${WITH_SCHEMA} ${INS} ins(1, 1, 'a', { tags: ['x'] }); const page = Object.freeze([Object.freeze({ id: 1, title: 'a' })]); assert.deepStrictEqual(mod.withTags(db, page), [{ id: 1, title: 'a', tags: ['x'] }]);`),
    ],
    hints: ['Build one `?` per task id and pass the ids as parameters; `ORDER BY tag` gives sorted tags.', 'Start a Map with an empty list for every id, push each row into its task\'s list, then map the page to new objects.'],
    explanation: 'One query loads the tags of the whole page, so the request costs 2 statements (the page and its tags) whatever the page size, instead of 1 + N. The Map pre-filled with empty lists keeps tagless tasks, and mapping the page in its own order preserves the sort the user asked for, which the IN query does not. Returning new objects keeps the input untouched for callers that reuse it.',
    skills: ['n-plus-one', 'immutability'],
  }),
  fillEx({
    slug: 'fill-count-statements',
    title: 'Count the statements',
    mode: 'text',
    prompt: 'A request lists a page of 50 tasks with `listFiltered` (one statement) and then loads their tags. Fill in the total number of statements the request executes.',
    template: 'Loading tags with one query per task: ___ statements. Loading tags with one `WHERE task_id IN (...)` query: ___ statements. With the batched version and an empty page (no tag query is needed): ___ statement(s).',
    blanks: [['51'], ['2', 'two'], ['1', 'one']],
    hints: ['Count the list query too.', 'In the loop version the count grows by one for every task on the page.'],
    explanation: 'The loop costs 1 + N, so 51 for a page of 50, and doubling the page size doubles the queries. The batched version is 1 + 1 for any non-empty page and 1 when there is nothing to load. A count that grows with the number of rows is the signature of N+1.',
    skills: ['n-plus-one'],
  }),
  codeEx({
    slug: 'list-page',
    title: 'Challenge: keyset pagination',
    difficulty: 3,
    prompt: `Export \`listPage(db, ownerId, { status, limit = 20, cursor })\`. The full schema exists.

- Order the owner's tasks (optionally filtered by \`status\`) by \`created_at\` then \`id\`, ascending.
- \`cursor\` (optional) is base64url of the JSON array \`[createdAt, id]\` of the last task on the previous page. Return only tasks strictly after it. If it does not decode to two safe integers with \`id > 0\`, return \`{ error: 'invalid_cursor' }\`.
- Return \`{ data, nextCursor }\` where \`data\` is up to \`limit\` items \`{ id, title, createdAt }\` and \`nextCursor\` encodes the last item of \`data\` when more tasks follow, else \`null\`. Use a single query that fetches \`limit + 1\` rows.`,
    starter: S('listPage(db, ownerId, { status, limit = 20, cursor })'),
    solution: `const encode = (createdAt, id) => Buffer.from(JSON.stringify([createdAt, id])).toString('base64url');
function decode(cursor) {
  try {
    const v = JSON.parse(Buffer.from(String(cursor), 'base64url').toString('utf8'));
    if (!Array.isArray(v) || v.length !== 2 || !v.every(Number.isSafeInteger) || v[1] <= 0) return null;
    return v;
  } catch {
    return null;
  }
}
export function listPage(db, ownerId, { status, limit = 20, cursor } = {}) {
  const parts = ['owner_id = ?'];
  const params = [ownerId];
  if (status) { parts.push('status = ?'); params.push(status); }
  if (cursor !== undefined) {
    const key = decode(cursor);
    if (!key) return { error: 'invalid_cursor' };
    parts.push('(created_at > ? OR (created_at = ? AND id > ?))');
    params.push(key[0], key[0], key[1]);
  }
  const rows = db.prepare(\`SELECT id, title, created_at FROM tasks WHERE \${parts.join(' AND ')} ORDER BY created_at, id LIMIT ?\`).all(...params, limit + 1);
  const data = rows.slice(0, limit).map((r) => ({ id: r.id, title: r.title, createdAt: r.created_at }));
  const last = data.at(-1);
  return { data, nextCursor: rows.length > limit ? encode(last.createdAt, last.id) : null };
}`,
    tests: [
      t('walks all pages without gaps or repeats', `${has('listPage')} ${WITH_SCHEMA} ${INS} ins(1, 1, 'a', { createdAt: 10 }); ins(2, 1, 'b', { createdAt: 20 }); ins(3, 1, 'c', { createdAt: 20 }); ins(4, 1, 'd', { createdAt: 30 }); ins(5, 2, 'bens', { createdAt: 15 }); ins(6, 1, 'e', { createdAt: 40 }); const seen = []; let cursor; let pages = 0; do { const p = mod.listPage(db, 1, { limit: 2, cursor }); assert.ok(p.data.length <= 2); seen.push(...p.data.map((x) => x.id)); cursor = p.nextCursor ?? undefined; pages++; } while (cursor && pages < 10); assert.deepStrictEqual(seen, [1, 2, 3, 4, 6]); assert.equal(pages, 3);`),
      t('first page shape and cursor', `${has('listPage')} ${WITH_SCHEMA} ${INS} ${B64} ins(1, 1, 'a', { createdAt: 10 }); ins(2, 1, 'b', { createdAt: 20 }); ins(3, 1, 'c', { createdAt: 20 }); const p = mod.listPage(db, 1, { limit: 2 }); assert.deepStrictEqual(p, { data: [{ id: 1, title: 'a', createdAt: 10 }, { id: 2, title: 'b', createdAt: 20 }], nextCursor: enc([20, 2]) }); const last = mod.listPage(db, 1, { limit: 5 }); assert.equal(last.nextCursor, null); assert.equal(last.data.length, 3);`),
      t('exact multiple of limit ends with null cursor', `${has('listPage')} ${WITH_SCHEMA} ${INS} ins(1, 1, 'a', { createdAt: 10 }); ins(2, 1, 'b', { createdAt: 20 }); const p = mod.listPage(db, 1, { limit: 2 }); assert.equal(p.nextCursor, null); assert.equal(p.data.length, 2);`),
      t('status filter and default limit', `${has('listPage')} ${WITH_SCHEMA} ${INS} for (let i = 1; i <= 25; i++) ins(i, 1, 't' + i, { status: i % 5 === 0 ? 'done' : 'todo' }); const p = mod.listPage(db, 1, {}); assert.equal(p.data.length, 20); assert.notEqual(p.nextCursor, null); const d = mod.listPage(db, 1, { status: 'done' }); assert.deepStrictEqual(d.data.map((x) => x.id), [5, 10, 15, 20, 25]); assert.equal(d.nextCursor, null);`),
      t('bad cursors', `${has('listPage')} ${WITH_SCHEMA} ${B64} for (const cursor of ['junk!', enc([1]), enc(['x', 1]), enc([5, -1])]) assert.deepStrictEqual(mod.listPage(db, 1, { cursor }), { error: 'invalid_cursor' });`),
    ],
    hints: ['Decode and validate the cursor before building SQL.', 'The keyset condition needs the time twice and the id once.', 'Fetch `limit + 1`; the extra row only signals that more exist.'],
    explanation: 'The pager combines the module\'s ideas: a validated opaque cursor, a parameterized keyset condition with an `id` tie-breaker, and the limit + 1 probe. The walk test proves the property that matters to users: every task appears exactly once across pages, even when two tasks share a timestamp.',
    skills: ['pagination', 'injection-defense'],
  }),
  fnEx({
    slug: 'page-by-due-date',
    title: 'Keyset paging in memory',
    prompt: 'The mobile app caches tasks and pages them locally. Export `pageByDueDate(tasks, { limit, after })`. Sort a copy of `tasks` (every task has a `dueDate` string and an `id`) by `dueDate` then `id`, ascending. If `after` (`{ dueDate, id }`) is given, keep only tasks strictly after that key. Return `{ ids, next }`: the ids of up to `limit` tasks, and `next` = `{ dueDate, id }` of the last returned task when more remain, else `null`.',
    fn: 'pageByDueDate',
    starter: S('pageByDueDate(tasks, { limit, after })'),
    solution: `export function pageByDueDate(tasks, { limit, after }) {
  const sorted = [...tasks].sort((a, b) => (a.dueDate === b.dueDate ? a.id - b.id : a.dueDate < b.dueDate ? -1 : 1));
  const rest = after ? sorted.filter((t) => t.dueDate > after.dueDate || (t.dueDate === after.dueDate && t.id > after.id)) : sorted;
  const page = rest.slice(0, limit);
  const last = page.at(-1);
  return { ids: page.map((t) => t.id), next: rest.length > limit ? { dueDate: last.dueDate, id: last.id } : null };
}`,
    cases: [
      { args: [[{ id: 3, dueDate: '2026-11-02' }, { id: 1, dueDate: '2026-11-01' }, { id: 2, dueDate: '2026-11-02' }], { limit: 2 }], expect: { ids: [1, 2], next: { dueDate: '2026-11-02', id: 2 } } },
      { args: [[{ id: 3, dueDate: '2026-11-02' }, { id: 1, dueDate: '2026-11-01' }, { id: 2, dueDate: '2026-11-02' }], { limit: 2, after: { dueDate: '2026-11-02', id: 2 } }], expect: { ids: [3], next: null } },
      { args: [[{ id: 1, dueDate: '2026-01-01' }, { id: 2, dueDate: '2026-01-02' }], { limit: 2 }], expect: { ids: [1, 2], next: null } },
      { args: [[], { limit: 5 }], expect: { ids: [], next: null } },
    ],
    hints: ['Same keyset condition as the SQL version, written as a filter.', 'Compare `rest.length` with `limit` to know whether more remain.'],
    explanation: 'Keyset paging is not tied to SQL: any ordered collection with a unique composite key can be paged with "strictly after this key". The id tie-breaker again keeps two tasks due the same day from being skipped or repeated.',
    skills: ['pagination', 'data-transformation'],
    reviewOf: ref(M, 'list-queries', 'list-page'),
  }),
]);

// ---------- Lesson 2: testing the API ----------

const CORRECT_PARSE_ID = "const good1 = (raw) => (typeof raw === 'string' && /^[1-9]\\d*$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : null); const good2 = (raw) => { if (typeof raw !== 'string' || raw === '' || raw[0] === '0') return null; for (const ch of raw) if (ch < '0' || ch > '9') return null; const n = Number(raw); return Number.isSafeInteger(n) ? n : null; };";
const CORRECT_TRANSITION = "const T = { todo: ['doing', 'done'], doing: ['todo', 'done'], done: ['todo'] }; const good1 = (a, b) => Object.hasOwn(T, a) && T[a].includes(b); const good2 = (a, b) => ['todo>doing', 'todo>done', 'doing>todo', 'doing>done', 'done>todo'].includes(a + '>' + b);";

// reference create handler + faulty variants, as source text for tests
const CREATE_IMPL = (variant) => `(({ repo, clock, validate }) => (req, res) => {
  const r = validate(req.body);
  if (!r.ok) { ${variant === 'writes-invalid' ? 'repo.create({ ownerId: req.user.id, title: "" }); ' : ''}return res.status(${variant === 'invalid-422' ? 422 : 400}).json({ error: { code: 'validation_failed', message: 'invalid task', fields: r.errors } }); }
  const now = clock.now();
  const v = r.value;
  const created = repo.create({ ownerId: ${variant === 'owner-from-body' ? 'req.body.ownerId ?? req.user.id' : 'req.user.id'}, title: v.title, description: v.description ?? '', status: 'todo', priority: v.priority ?? 'medium', dueDate: v.dueDate ?? null, tags: v.tags ?? [], version: 1, createdAt: ${variant === 'wall-clock' ? '123456789' : 'now'}, updatedAt: now, completedAt: null });
  ${variant === 'no-location' ? 'res.status(201)' : `res.status(${variant === 'status-200' ? 200 : 201}).set('Location', '/tasks/' + created.id)`}.json(created);
})`;
const DELETE_IMPL = (variant) => `(({ repo }) => (req, res) => {
  const raw = req.params.id;
  const id = ${variant === 'no-id-check' ? 'Number(raw)' : "typeof raw === 'string' && /^[1-9]\\d*$/.test(raw) ? Number(raw) : null"};
  if (id === null || Number.isNaN(id)) return res.status(400).json({ error: { code: 'invalid_id', message: 'bad id' } });
  const removed = repo.remove(id);
  if (${variant === 'inverted' ? 'removed' : '!removed'}) return res.status(404).json({ error: { code: 'not_found', message: 'task not found' } });
  ${variant === 'body-200' ? "res.status(200).json({ deleted: true });" : 'res.status(204).end();'}
})`;

const apiTests = lesson('api-tests', 'Testing the API', `
## Tests are part of the project

The project is now big enough that a change in one layer can break another. Tests are how you change it with confidence. This lesson writes tests the way the rest of the project is built: small pieces, each testing **observable behavior** through the same fakes the handlers already use.

Three kinds of helpers make API tests short:

- **A request helper** that runs a handler with a fresh \`res\` recorder and returns \`{ status, body, headers }\`.
- **A data builder** that makes valid tasks with unique ids, so each test only spells out the fields it cares about.
- **Fakes** for the repo and clock (you have used these in every handler exercise).

## How these exercises are graded

In the test-writing exercises you export a test function that receives an implementation, such as \`testParseId(parseId)\`. The grader calls it with several **correct** implementations, which must pass, and several **broken** ones, which your assertions must catch (by throwing). A test that always throws, or never throws, fails the grading. This is a good model of what a test is for: telling working code from broken code.

### Worked example: testing a validator

\`\`\`js
import assert from 'node:assert/strict';

export function testValidateTitle(validateTitle) {
  assert.equal(validateTitle('Write report'), null);           // valid
  assert.equal(validateTitle('   '), 'title is required');      // blank
  assert.equal(validateTitle(42), 'title must be a string');    // wrong type
  assert.equal(validateTitle('x'.repeat(200)), null);           // boundary: allowed
  assert.equal(validateTitle('x'.repeat(201)), 'title must be at most 200 characters');
}
\`\`\`

Line by line: one valid case proves the happy path, then one case per rule. The two length cases sit **on either side of the boundary**, which is where off-by-one bugs live. Each assertion checks an exact output, not just "something truthy".

### Common mistakes

- Only testing the happy path. Most bugs live in the error branches.
- A \`try/catch\` that swallows the assertion error, so the test can never fail.
- Forgetting \`await\` on an async handler or \`assert.rejects\`, so the test finishes before the check runs.
- Asserting on implementation details (which helper was called) instead of the response.
`, [
  quiz({
    slug: 'quiz-what-to-test',
    prompt: 'Which test gives the most confidence that `DELETE /tasks/:id` works?',
    options: [
      'Use a fake repo: an existing id gives 204 and is gone; a missing id gives 404; a bad id gives 400 and the repo is untouched',
      'Check that the handler function exists, takes two parameters, and returns without throwing for any id',
      'Call the handler once with an existing id, then check that no error was thrown and that some status code was set on the res object',
      'Read the handler source and check it contains the string "204"',
    ],
    answer: 0,
    hints: ['A good test fails when the behavior is wrong.'],
    explanation: 'The first option checks observable results for each branch, so any regression in status codes, body, or side effects fails it. The others would pass for many broken implementations.',
  }),
  outputEx({
    slug: 'output-mini-runner',
    prompt: 'A tiny test runner. Predict the output.',
    code: code`
      const results = [];
      function test(name, fn) {
        try { fn(); results.push('ok ' + name); }
        catch (e) { results.push('FAIL ' + name + ': ' + e.message); }
      }
      const parseId = (raw) => (/^[1-9]\\d*$/.test(raw) ? Number(raw) : null);
      test('parses digits', () => { if (parseId('7') !== 7) throw new Error('expected 7'); });
      test('rejects zero', () => { if (parseId('0') !== null) throw new Error('expected null'); });
      test('rejects padding', () => { if (parseId(' 7') !== null) throw new Error('expected null'); });
      test('rejects huge', () => { if (parseId('9'.repeat(20)) !== null) throw new Error('expected null'); });
      console.log(results.join('\\n'));
    `,
    hints: ['This `parseId` has no safe-integer check.'],
    explanation: 'The first three tests pass. The last fails: twenty 9s match the regex, so this `parseId` returns a huge, imprecise number instead of `null`. That is exactly the kind of edge case a test suite exists to catch.',
  }),
  stepsEx({
    slug: 'worked-test-design',
    title: 'Designing a test for canTransition',
    prompt: 'Goal: write `testCanTransition(canTransition)` that passes for correct implementations and fails for broken ones.',
    steps: [
      { text: 'Recap: the domain module defined `todo → doing|done`, `doing → todo|done`, `done → todo`. Start with the allowed moves: assert each of the five returns `true`.',
        question: 'A broken version returns `true` for everything. Do the five allowed-move assertions catch it?', options: ['Yes', 'No'], answer: 1 },
      { text: 'An "always true" implementation passes every allowed-move check. You also need **forbidden** moves: `done → doing`, and staying put (`todo → todo`).',
        question: 'Another broken version uses `TRANSITIONS[from].includes(to)` without checking `from`. Which input exposes it?', options: ['`canTransition("todo", "doing")`', '`canTransition("archived", "todo")`'], answer: 1 },
      { text: 'With an unknown `from`, `TRANSITIONS[from]` is `undefined` and `.includes` throws. Asserting that `canTransition("archived", "todo")` returns `false` catches it.',
        question: 'Which assertion style is right for these checks?', options: ['`assert.ok(canTransition(a, b))`', '`assert.equal(canTransition(a, b), true)`'], answer: 1 },
      { text: '`assert.ok` accepts any truthy value, such as the string `"yes"`. `assert.equal(..., true)` pins the exact contract. Final test:\n\n```js\nfor (const [a, b] of [[\'todo\',\'doing\'], [\'todo\',\'done\'], [\'doing\',\'todo\'], [\'doing\',\'done\'], [\'done\',\'todo\']])\n  assert.equal(canTransition(a, b), true);\nfor (const [a, b] of [[\'done\',\'doing\'], [\'todo\',\'todo\'], [\'archived\',\'todo\']])\n  assert.equal(canTransition(a, b), false);\n```' },
    ],
    hints: ['Test both sides of a rule: what it allows and what it forbids.'],
    explanation: 'A useful test covers allowed cases, forbidden cases, and odd inputs, and asserts exact values. Each new case should be there because it catches some plausible broken implementation.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'test-parse-id',
    title: 'Test parseId',
    format: 'test-writing',
    prompt: `Export \`testParseId(parseId)\`. It must **throw** (for example via \`assert\` from \`node:assert/strict\`) when \`parseId\` is wrong, and return normally when it is right.

The contract: \`parseId(raw)\` returns the number for a string of plain digits without a leading zero (\`"7"\` → \`7\`), and \`null\` for everything else: \`"0"\`, \`"007"\`, \`"-1"\`, \`"1.5"\`, \`"abc"\`, \`""\`, \`" 7"\`, non-strings, and values above \`Number.MAX_SAFE_INTEGER\`.

The grader runs your test against two correct implementations and several broken ones.`,
    starter: "import assert from 'node:assert/strict';\n\nexport function testParseId(parseId) {\n  // your assertions here\n}\n",
    solution: `import assert from 'node:assert/strict';
export function testParseId(parseId) {
  assert.equal(parseId('7'), 7);
  assert.equal(parseId('1024'), 1024);
  for (const bad of ['0', '007', '-1', '1.5', 'abc', '', ' 7', '1e3', '99999999999999999999', undefined, 7]) {
    assert.equal(parseId(bad), null, String(bad));
  }
}`,
    tests: [
      t('passes correct implementations', `${has('testParseId')} ${CORRECT_PARSE_ID} await assert.doesNotReject(async () => mod.testParseId(good1)); await assert.doesNotReject(async () => mod.testParseId(good2));`),
      t('catches Number() without checks', `${has('testParseId')} const bad = (raw) => { const n = Number(raw); return Number.isInteger(n) && n > 0 ? n : null; }; await assert.rejects(async () => mod.testParseId(bad));`),
      t('catches parseInt', `${has('testParseId')} const bad = (raw) => { const n = parseInt(raw, 10); return n > 0 ? n : null; }; await assert.rejects(async () => mod.testParseId(bad));`),
      t('catches strings returned instead of numbers', `${has('testParseId')} const bad = (raw) => (typeof raw === 'string' && /^[1-9]\\d*$/.test(raw) ? raw : null); await assert.rejects(async () => mod.testParseId(bad));`),
      t('catches a missing safe-integer check', `${has('testParseId')} const bad = (raw) => (typeof raw === 'string' && /^[1-9]\\d*$/.test(raw) ? Number(raw) : null); await assert.rejects(async () => mod.testParseId(bad));`),
      t('catches accepting leading zeros', `${has('testParseId')} const bad = (raw) => (typeof raw === 'string' && /^\\d+$/.test(raw) && Number(raw) > 0 && Number.isSafeInteger(Number(raw)) ? Number(raw) : null); await assert.rejects(async () => mod.testParseId(bad));`),
    ],
    hints: ['Check exact values with `assert.equal`.', 'Each broken implementation fails a different input: think `"1.5"`, `"7abc"`-style input, `"007"`, and a 20-digit string.', 'Also check that the result is a number, not the string `"7"`.'],
    explanation: 'Each assertion targets a specific way to get `parseId` wrong: `Number()` accepts `"1e3"` and `" 7"`, `parseInt` accepts `"1.5"`, returning the string fails `assert.equal(..., 7)` under strict equality, and a 20-digit id exposes the missing safe-integer check. A test suite is strong when every plausible bug trips at least one assertion.',
    skills: ['testing', 'crud-validation'],
  }),
  codeEx({
    slug: 'call-helper',
    title: 'A request helper',
    prompt: `Export \`call(handler, req)\` (async). Create a fresh recorder \`res\` (\`statusCode\` 200, \`body\` undefined, \`headers\` {}; methods \`status\`, \`json\`, \`set\` (lowercases the header name), \`end\`, each returning \`res\`). Fill in missing \`req\` fields with defaults: \`method: 'GET'\`, \`params: {}\`, \`query: {}\`, \`headers: {}\`, \`body: undefined\`. \`await handler(req, res)\`, then return \`{ status, body, headers }\`.`,
    starter: S('call(handler, req)'),
    solution: `export async function call(handler, req = {}) {
  const res = {
    statusCode: 200, body: undefined, headers: {},
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    set(k, v) { this.headers[String(k).toLowerCase()] = v; return this; },
    end() { return this; },
  };
  const fullReq = { method: 'GET', params: {}, query: {}, headers: {}, body: undefined, ...req };
  await handler(fullReq, res);
  return { status: res.statusCode, body: res.body, headers: res.headers };
}`,
    tests: [
      t('records status, body, headers', `${has('call')} const r = await mod.call((req, res) => res.status(201).set('Location', '/tasks/1').json({ id: 1 }), { method: 'POST', body: {} }); assert.deepStrictEqual(r, { status: 201, body: { id: 1 }, headers: { location: '/tasks/1' } });`),
      t('defaults and async handlers', `${has('call')} const r = await mod.call(async (req, res) => { await null; res.json({ method: req.method, params: req.params, query: req.query, headers: req.headers }); }, {}); assert.deepStrictEqual(r, { status: 200, body: { method: 'GET', params: {}, query: {}, headers: {} }, headers: {} });`),
      t('204 with end', `${has('call')} const r = await mod.call((req, res) => res.status(204).end(), { params: { id: '1' } }); assert.equal(r.status, 204); assert.equal(r.body, undefined);`),
      t('fresh recorder each call', `${has('call')} const h = (req, res) => { if (req.query.x) res.status(400).set('X-A', '1'); res.json(null); }; await mod.call(h, { query: { x: '1' } }); const r = await mod.call(h, {}); assert.equal(r.status, 200); assert.deepStrictEqual(r.headers, {});`),
    ],
    hints: ['Spread `req` over an object of defaults.', 'Build a new recorder inside `call`, not at module level.'],
    explanation: 'With `call`, every handler test becomes one line of setup and plain assertions on `{ status, body, headers }`. Creating the recorder inside the function keeps tests independent, which matters as soon as two tests run in the same file.',
    skills: ['testing'],
  }),
  parsonsEx({
    slug: 'parsons-handler-test',
    title: 'Arrange, act, assert',
    prompt: 'Arrange the lines into a test for "GET a missing task returns 404". Setup first, then the call, then the checks.',
    lines: [
      'async function testGetMissing(makeGetTask) {',
      '  const repo = mkRepo([]);',
      '  const handler = makeGetTask({ repo });',
      '  const r = await call(handler, { params: { id: "9" } });',
      '  assert.equal(r.status, 404);',
      '  assert.equal(r.body.error.code, "not_found");',
      '}',
    ],
    distractors: ['  const r = call(handler, { params: { id: "9" } });'],
    hints: ['`call` is async.'],
    explanation: 'Arrange (fake repo, handler), act (one call), assert (status and error code). Without `await`, `r` would be a promise, `r.status` would be `undefined`, and the test would fail for the wrong reason or, with weaker assertions, pass by accident.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'test-can-transition',
    title: 'Test canTransition',
    format: 'test-writing',
    prompt: `Export \`testCanTransition(canTransition)\`. Throw when the implementation is wrong; return normally when it is right.

Contract: returns \`true\` exactly for \`todo → doing\`, \`todo → done\`, \`doing → todo\`, \`doing → done\`, \`done → todo\`. Every other pair returns \`false\`, including same-status pairs and unknown statuses (it must not throw for them).`,
    starter: "import assert from 'node:assert/strict';\n\nexport function testCanTransition(canTransition) {\n  // your assertions here\n}\n",
    solution: `import assert from 'node:assert/strict';
export function testCanTransition(canTransition) {
  for (const [a, b] of [['todo', 'doing'], ['todo', 'done'], ['doing', 'todo'], ['doing', 'done'], ['done', 'todo']]) {
    assert.equal(canTransition(a, b), true, a + ' -> ' + b);
  }
  for (const [a, b] of [['done', 'doing'], ['todo', 'todo'], ['done', 'done'], ['archived', 'todo'], ['todo', 'archived']]) {
    assert.equal(canTransition(a, b), false, a + ' -> ' + b);
  }
}`,
    tests: [
      t('passes correct implementations', `${has('testCanTransition')} ${CORRECT_TRANSITION} await assert.doesNotReject(async () => mod.testCanTransition(good1)); await assert.doesNotReject(async () => mod.testCanTransition(good2));`),
      t('catches always-true', `${has('testCanTransition')} await assert.rejects(async () => mod.testCanTransition(() => true));`),
      t('catches done -> doing allowed', `${has('testCanTransition')} const T = { todo: ['doing', 'done'], doing: ['todo', 'done'], done: ['todo', 'doing'] }; await assert.rejects(async () => mod.testCanTransition((a, b) => Object.hasOwn(T, a) && T[a].includes(b)));`),
      t('catches crashing on unknown status', `${has('testCanTransition')} const T = { todo: ['doing', 'done'], doing: ['todo', 'done'], done: ['todo'] }; const bad = (a, b) => T[a].includes(b); let threw = false; try { await mod.testCanTransition(bad); } catch { threw = true; } assert.equal(threw, true);`),
      t('catches missing todo -> done', `${has('testCanTransition')} const T = { todo: ['doing'], doing: ['todo', 'done'], done: ['todo'] }; await assert.rejects(async () => mod.testCanTransition((a, b) => Object.hasOwn(T, a) && T[a].includes(b)));`),
      t('catches truthy non-boolean results', `${has('testCanTransition')} const T = { todo: ['doing', 'done'], doing: ['todo', 'done'], done: ['todo'] }; await assert.rejects(async () => mod.testCanTransition((a, b) => (Object.hasOwn(T, a) && T[a].includes(b) ? 'yes' : '')));`),
    ],
    hints: ['Loop over the five allowed pairs, then over some forbidden ones.', 'Include an unknown status as `from`.', 'Compare with `true`/`false` exactly.'],
    explanation: 'Positive cases catch rules that are too strict, negative cases catch rules that are too loose, the unknown status catches a crash, and exact `true`/`false` comparisons catch sloppy return values. Together they pin down the whole transition table.',
    skills: ['testing', 'reducers'],
  }),
  spotEx({
    slug: 'spot-swallowed-assert',
    title: 'A test that cannot fail',
    prompt: 'This test should fail when `validateNewTask` accepts a missing title, but it passes even for an implementation that always returns `{ ok: true }`. Click the buggy line.',
    code: code`
      function testRejectsMissingTitle(validateNewTask) {
        try {
          const r = validateNewTask({ priority: 'low' });
          assert.equal(r.ok, false);
          assert.equal(r.errors.title, 'title must be a string');
        } catch {
          // validation errors are expected here
        }
      }`,
    bugLines: [6],
    hints: ['What happens to the error thrown by a failing `assert.equal`?'],
    explanation: 'The `catch` on line 6 catches every error, including the `AssertionError` thrown when `r.ok` is `true`, so the test can never fail. The validator returns a result object rather than throwing, so the try/catch is not needed at all: remove it and let assertion errors propagate.',
    skills: ['testing', 'debugging'],
  }),
  codeEx({
    slug: 'task-builder',
    title: 'A test data builder',
    prompt: `Export \`makeTaskBuilder()\`. It returns a function \`build(overrides = {})\` that returns a valid task: \`{ id, ownerId: 1, title: 'Task <id>', description: '', status: 'todo', priority: 'medium', dueDate: null, tags: [], version: 1, createdAt: <id * 1000>, updatedAt: <same>, completedAt: null }\` with \`id\` starting at 1 and increasing per call, then \`overrides\` applied on top. If \`overrides.status\` is \`'done'\` and \`completedAt\` is not overridden, set \`completedAt\` to \`updatedAt\`. Each builder has its own counter, and every task gets its own \`tags\` array.`,
    starter: S('makeTaskBuilder()'),
    solution: `export function makeTaskBuilder() {
  let next = 1;
  return function build(overrides = {}) {
    const id = next++;
    const task = { id, ownerId: 1, title: \`Task \${id}\`, description: '', status: 'todo', priority: 'medium', dueDate: null, tags: [], version: 1, createdAt: id * 1000, updatedAt: id * 1000, completedAt: null, ...overrides };
    if (task.status === 'done' && !('completedAt' in overrides)) task.completedAt = task.updatedAt;
    return task;
  };
}`,
    tests: [
      t('sequential defaults', `${has('makeTaskBuilder')} const build = mod.makeTaskBuilder(); assert.deepStrictEqual(build(), { id: 1, ownerId: 1, title: 'Task 1', description: '', status: 'todo', priority: 'medium', dueDate: null, tags: [], version: 1, createdAt: 1000, updatedAt: 1000, completedAt: null }); assert.equal(build().id, 2); assert.equal(build({ title: 'X' }).title, 'X');`),
      t('done tasks get completedAt', `${has('makeTaskBuilder')} const build = mod.makeTaskBuilder(); const a = build({ status: 'done' }); assert.equal(a.completedAt, 1000); const b = build({ status: 'done', completedAt: 5 }); assert.equal(b.completedAt, 5); const c = build({ status: 'done', updatedAt: 9000 }); assert.equal(c.completedAt, 9000);`),
      t('independent builders and arrays', `${has('makeTaskBuilder')} const b1 = mod.makeTaskBuilder(); const b2 = mod.makeTaskBuilder(); b1(); b1(); assert.equal(b2().id, 1); const x = b1(); const y = b1(); x.tags.push('z'); assert.deepStrictEqual(y.tags, []);`),
    ],
    hints: ['A closure holds the counter.', 'Create the default object (with a new `[]`) inside `build` on every call.'],
    explanation: 'Builders keep tests focused: each test states only the fields that matter to it (`build({ status: "done" })`) and still gets a fully valid task with unique ids. The per-builder counter and fresh arrays keep tests independent of each other.',
    skills: ['testing', 'closures'],
  }),
  codeEx({
    slug: 'fake-clock',
    title: 'A fake clock',
    prompt: `Export \`makeFakeClock(start = 0)\` returning \`{ now(), advance(ms), set(ms) }\`. \`now()\` returns the current fake time. \`advance(ms)\` adds \`ms\`; \`set(ms)\` jumps to \`ms\`. Time must never go backwards: \`advance\` with a negative number, or \`set\` to a value below the current time, throws a \`RangeError\`. Both also throw a \`RangeError\` for non-integers.`,
    starter: S('makeFakeClock(start = 0)'),
    solution: `export function makeFakeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance(ms) {
      if (!Number.isInteger(ms) || ms < 0) throw new RangeError('advance needs a non-negative integer');
      t += ms;
    },
    set(ms) {
      if (!Number.isInteger(ms) || ms < t) throw new RangeError('time cannot go backwards');
      t = ms;
    },
  };
}`,
    tests: [
      t('now, advance, set', `${has('makeFakeClock')} const c = mod.makeFakeClock(100); assert.equal(c.now(), 100); c.advance(50); assert.equal(c.now(), 150); c.set(1000); assert.equal(c.now(), 1000); c.advance(0); assert.equal(c.now(), 1000); assert.equal(mod.makeFakeClock().now(), 0);`),
      t('never goes backwards', `${has('makeFakeClock')} const c = mod.makeFakeClock(100); assert.throws(() => c.advance(-1), RangeError); assert.throws(() => c.set(99), RangeError); assert.throws(() => c.advance(1.5), RangeError); assert.throws(() => c.set('200'), RangeError); assert.equal(c.now(), 100);`),
      t('independent clocks', `${has('makeFakeClock')} const a = mod.makeFakeClock(); const b = mod.makeFakeClock(); a.advance(10); assert.equal(b.now(), 0);`),
    ],
    hints: ['Keep the time in a closure variable.', 'Validate before changing the time, so a bad call leaves it unchanged.'],
    explanation: 'Every timestamp in the project comes from an injected clock, and this is the fake one tests use. Refusing to go backwards catches test mistakes early: real time never decreases, so code like session expiry and `updatedAt` never has to handle it.',
    skills: ['testing', 'closures'],
  }),
  fillEx({
    slug: 'fill-assert-methods',
    title: 'Pick the assertion',
    prompt: 'Fill in the `node:assert/strict` method each line needs.',
    template: "assert.___(r.status, 201);\nassert.___(r.body.tags, ['work']);\nassert.___(() => applyStatus(null, 'done', 1));\nawait assert.___(async () => repo.mustGet(99));",
    blanks: [['equal', 'strictEqual'], ['deepStrictEqual', 'deepEqual'], ['throws'], ['rejects']],
    hints: ['Arrays need a deep comparison. Async failures need a different method than sync ones.'],
    explanation: '`equal` compares primitives with `===` in strict mode, `deepStrictEqual` compares structure (two different arrays with the same items), `throws` expects a synchronous error, and `rejects` (awaited) expects a promise to reject.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'test-create-handler',
    title: 'Challenge: test POST /tasks',
    difficulty: 3,
    format: 'test-writing',
    prompt: `Export \`testCreateHandler(makeCreateTask)\` (may be async). Throw when the factory is wrong; finish normally when it is right. Build your own fakes inside the test.

The contract of \`makeCreateTask({ repo, clock, validate })\` (from the handlers module):

- It calls \`validate(req.body)\`, which returns \`{ ok: true, value }\` or \`{ ok: false, errors }\`.
- Invalid → \`400\`, body \`{ error: { code: 'validation_failed', message: <any>, fields: errors } }\`, and \`repo.create\` is **not** called.
- Valid → \`repo.create(task)\` where \`task.ownerId === req.user.id\` (never from the body), \`status: 'todo'\`, \`version: 1\`, \`createdAt\` and \`updatedAt\` from \`clock.now()\`; the response is \`201\` with header \`Location: /tasks/<id>\` and the stored task as the body.

Your fake \`repo.create(task)\` should return \`{ ...task, id: <new id> }\`. The handler sets headers with \`res.set(name, value)\`; lowercase the name in your recorder. The grader runs your test against a correct factory and against broken ones (wrong status code, no Location header, owner taken from the body, a hard-coded timestamp, a write on invalid input).`,
    starter: "import assert from 'node:assert/strict';\n\nexport async function testCreateHandler(makeCreateTask) {\n  // your fakes and assertions here\n}\n",
    solution: `import assert from 'node:assert/strict';
export async function testCreateHandler(makeCreateTask) {
  const mkRes = () => ({ statusCode: 200, body: undefined, headers: {},
    status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; },
    set(k, v) { this.headers[String(k).toLowerCase()] = v; return this; }, end() { return this; } });
  const created = [];
  const repo = { create(task) { const stored = { ...task, id: 40 + created.length }; created.push(stored); return stored; } };
  const clock = { now: () => 5000 };
  const validate = (b) => (b && typeof b.title === 'string' && b.title.trim() ? { ok: true, value: { ...b, title: b.title.trim() } } : { ok: false, errors: { title: 'title is required' } });
  const handler = makeCreateTask({ repo, clock, validate });

  const res = mkRes();
  await handler({ method: 'POST', params: {}, query: {}, headers: {}, user: { id: 7 }, body: { title: 'Plan', ownerId: 99 } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.headers.location, '/tasks/40');
  assert.equal(created.length, 1);
  assert.equal(created[0].ownerId, 7);
  assert.equal(created[0].status, 'todo');
  assert.equal(created[0].version, 1);
  assert.equal(created[0].createdAt, 5000);
  assert.equal(created[0].updatedAt, 5000);
  assert.deepStrictEqual(res.body, created[0]);

  const bad = mkRes();
  await handler({ method: 'POST', params: {}, query: {}, headers: {}, user: { id: 7 }, body: { title: '  ' } }, bad);
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.body.error.code, 'validation_failed');
  assert.deepStrictEqual(bad.body.error.fields, { title: 'title is required' });
  assert.equal(created.length, 1);
}`,
    tests: [
      t('passes the correct factory', `${has('testCreateHandler')} const impl = ${CREATE_IMPL('ok')}; await assert.doesNotReject(async () => mod.testCreateHandler(impl));`),
      t('catches 200 instead of 201', `${has('testCreateHandler')} const impl = ${CREATE_IMPL('status-200')}; await assert.rejects(async () => mod.testCreateHandler(impl));`),
      t('catches a missing Location header', `${has('testCreateHandler')} const impl = ${CREATE_IMPL('no-location')}; await assert.rejects(async () => mod.testCreateHandler(impl));`),
      t('catches ownerId taken from the body', `${has('testCreateHandler')} const impl = ${CREATE_IMPL('owner-from-body')}; await assert.rejects(async () => mod.testCreateHandler(impl));`),
      t('catches a hard-coded timestamp', `${has('testCreateHandler')} const impl = ${CREATE_IMPL('wall-clock')}; await assert.rejects(async () => mod.testCreateHandler(impl));`),
      t('catches a write on invalid input', `${has('testCreateHandler')} const impl = ${CREATE_IMPL('writes-invalid')}; await assert.rejects(async () => mod.testCreateHandler(impl));`),
      t('catches 422 instead of 400', `${has('testCreateHandler')} const impl = ${CREATE_IMPL('invalid-422')}; await assert.rejects(async () => mod.testCreateHandler(impl));`),
    ],
    hints: ['Record every `repo.create` call in an array so you can inspect what was stored and count writes.', 'Send a body that includes `ownerId: 99` while `req.user.id` is something else.', 'Use a fake clock with a distinctive value and check both timestamps.'],
    explanation: 'Each assertion exists because some plausible bug would slip past without it: the status and `Location` checks catch response mistakes, the hostile `ownerId` in the body catches mass assignment, the distinctive fake time catches a handler that ignores the injected clock, and counting `repo.create` calls catches a write on invalid input. That is how you decide what a test needs: list the ways the code could be wrong.',
    skills: ['testing', 'http-semantics'],
  }),
  codeEx({
    slug: 'test-delete-handler',
    title: 'Test DELETE /tasks/:id',
    format: 'test-writing',
    prompt: `Export \`testDeleteHandler(makeDeleteTask)\` (may be async). Throw when the factory is wrong; finish normally when it is right.

Contract of \`makeDeleteTask({ repo })\`: \`repo.remove(id)\` returns \`true\` if it deleted the task, else \`false\`.

- \`req.params.id\` not a positive integer string (e.g. \`"abc"\`, \`"0"\`, \`"1.5"\`) → \`400\` with \`error.code === 'invalid_id'\`, and \`repo.remove\` is not called.
- missing task → \`404\` with \`error.code === 'not_found'\`.
- deleted → \`204\` with **no body** (\`res.end()\`, so \`body\` stays \`undefined\`).

Build your own fake repo and recorder. The grader runs your test against a correct factory and broken ones (inverted 404 logic, a JSON body with 200, no id validation).`,
    starter: "import assert from 'node:assert/strict';\n\nexport async function testDeleteHandler(makeDeleteTask) {\n  // your fakes and assertions here\n}\n",
    solution: `import assert from 'node:assert/strict';
export async function testDeleteHandler(makeDeleteTask) {
  const mkRes = () => ({ statusCode: 200, body: undefined, headers: {},
    status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; },
    set(k, v) { this.headers[String(k).toLowerCase()] = v; return this; }, end() { return this; } });
  const ids = new Set([1, 2]);
  const removed = [];
  const repo = { remove(id) { removed.push(id); return ids.delete(id); } };
  const handler = makeDeleteTask({ repo });
  const run = async (id) => { const res = mkRes(); await handler({ method: 'DELETE', params: { id }, query: {}, headers: {}, user: { id: 1 } }, res); return res; };

  const ok = await run('1');
  assert.equal(ok.statusCode, 204);
  assert.equal(ok.body, undefined);
  assert.equal(ids.has(1), false);

  const missing = await run('1');
  assert.equal(missing.statusCode, 404);
  assert.equal(missing.body.error.code, 'not_found');

  const before = removed.length;
  for (const id of ['abc', '0', '1.5']) {
    const bad = await run(id);
    assert.equal(bad.statusCode, 400, id);
    assert.equal(bad.body.error.code, 'invalid_id');
  }
  assert.equal(removed.length, before);
}`,
    tests: [
      t('passes the correct factory', `${has('testDeleteHandler')} const impl = ${DELETE_IMPL('ok')}; await assert.doesNotReject(async () => mod.testDeleteHandler(impl));`),
      t('catches inverted 404 logic', `${has('testDeleteHandler')} const impl = ${DELETE_IMPL('inverted')}; await assert.rejects(async () => mod.testDeleteHandler(impl));`),
      t('catches a body with 200', `${has('testDeleteHandler')} const impl = ${DELETE_IMPL('body-200')}; await assert.rejects(async () => mod.testDeleteHandler(impl));`),
      t('catches missing id validation', `${has('testDeleteHandler')} const impl = ${DELETE_IMPL('no-id-check')}; await assert.rejects(async () => mod.testDeleteHandler(impl));`),
    ],
    hints: ['Delete the same id twice: the second call must be a 404.', 'Count `repo.remove` calls around the bad-id requests.', '`"0"` and `"1.5"` are numbers to `Number()` but not valid ids.'],
    explanation: 'Deleting the same id twice covers both the success and the not-found branch with one fake. Checking `body === undefined` catches a JSON body on success, and the bad ids plus the call counter catch a handler that skips validation and lets `Number("1.5")` through.',
    skills: ['testing', 'http-semantics'],
    reviewOf: ref(M, 'api-tests', 'test-create-handler'),
  }),
]);

export default module_(M, 'Lists & Tests', [listQueries, apiTests]);
