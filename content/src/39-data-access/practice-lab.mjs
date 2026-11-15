import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Data Access Layers course, practiced through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice; rereading notes feels productive but builds much weaker memories.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong. The card comes back soon.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why must a unit of work snapshot be a deep copy?*

1. Commit to an answer first, for example: "because the snapshot is what commit compares against, and a shallow copy shares arrays with the entity."
2. Flip and compare. The back adds the concrete failure: \`entity.tags.push("x")\` also changes a shallow snapshot, so the change is never detected or saved.
3. You had the reason but not the consequence, so **Got it** is honest. If you only recognized the answer after flipping, rate it **Again**.

### Common mistakes

- Flipping immediately. With no committed answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized. Recognition is not recall.
- Rushing the deck. Ten honest cards beat forty skimmed ones.
`, [
  flashcard({ slug: 'card-get-undefined', front: 'What does `stmt.get()` return in `node:sqlite` when no row matches, and what should a repository return instead?', back: 'It returns `undefined`. A repository converts that to one documented not-found value, usually `null`, and maps found rows to domain objects.', explanation: 'Normalizing "not found" inside the repository gives every caller a single value to check, whatever driver sits underneath.' }),
  flashcard({ slug: 'card-mapper-boolean', front: 'SQLite stores `is_admin` as an INTEGER. How should the data mapper convert it?', back: '`isAdmin: row.is_admin === 1` when reading, and `isAdmin ? 1 : 0` when writing. Comparing with `=== true` is always false.', explanation: 'SQLite has no boolean type. The mapper is the one place where storage conventions become real JavaScript types.' }),
  flashcard({ slug: 'card-builder-immutable', front: 'Why should every query-builder method return a new builder?', back: 'So a base query can be branched safely. If methods push onto shared state and return `this`, every branch inherits every other branch\'s conditions.', explanation: 'Copying state on each call (`{ ...state, wheres: [...state.wheres, next] }`) is cheap and removes a whole class of aliasing bugs.' }),
  flashcard({ slug: 'card-identifiers', front: 'Placeholders protect values. How do you protect table names, column names, sort directions, and operators?', back: 'With allowlists (or at least strict patterns) checked in code. A `?` cannot stand in for an identifier: `ORDER BY ?` sorts by a constant.', explanation: 'Everything in a SQL string is either a parameterized value or text your code chose from a fixed set. Nothing else should get in.' }),
  flashcard({ slug: 'card-identity-map', front: 'What is an identity map keyed by, and how long should it live?', back: 'By **table plus id** (with ids normalized, so `1` and `"1"` match). It lives for one unit of work, usually one request, never the whole process.', explanation: 'A request-scoped map gives one object per row and fewer queries without becoming a stale global cache.' }),
  flashcard({ slug: 'card-deep-snapshot', front: 'Why must a unit-of-work snapshot be a deep copy?', back: 'Commit compares each entity with its snapshot. A shallow copy shares nested arrays, so `entity.tags.push("x")` changes the snapshot too and the change is never saved.', explanation: '`structuredClone` gives an independent baseline, so in-place mutations are detected as changes.' }),
  flashcard({ slug: 'card-n-plus-one-fingerprint', front: 'What is the fingerprint of an N+1 problem in a query log?', back: 'One query shape repeated once per parent row, so the total query count grows with page size. A correct preload stays constant: 1 + one query per relation.', explanation: 'Test with many rows. With one or two parents, N+1 looks like two or three harmless queries.' }),
  flashcard({ slug: 'card-dataloader', front: 'How does a DataLoader-style batcher turn many `load(id)` calls into one query?', back: 'It queues every key requested before the microtask queue drains, then calls `batchFn(keys)` once with the distinct keys and distributes the aligned results. Promises are cached per key.', explanation: 'Batching works without restructuring callers, which is why it is popular for GraphQL resolvers.' }),
  flashcard({ slug: 'card-tx-owner', front: 'Should repository methods start their own transactions?', back: 'No. The use case (service) owns the transaction and calls several repositories inside it. Repositories just run statements on the shared connection.', explanation: 'Self-committing repositories cannot be composed: a later failure leaves earlier steps committed, and nesting BEGIN throws in SQLite.' }),
  flashcard({ slug: 'card-partial-unique', front: 'With soft deletes, how do you keep emails unique but reusable after an account is deleted?', back: 'Use a partial unique index: `CREATE UNIQUE INDEX ... ON users (lower(email)) WHERE deleted_at IS NULL`.', explanation: 'Uniqueness then applies only to live rows, and the database enforces it for every code path.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled, and you put them in order. It isolates **program structure**: what has to happen first, what belongs inside a block, and where values are returned. In data access code, order often decides correctness: validate before you build SQL, run the DDL before you record the migration, guard the empty list before you write \`IN (...)\`.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: \`findById(db, id)\` for a repository. Scrambled:

\`\`\`js
  return row === undefined ? null : toUser(row);
function findById(db, id) {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}
\`\`\`

Distractor: \`const row = db.prepare('SELECT * FROM users WHERE id = ' + id).get();\`

Reasoning: the signature comes first and the brace last. The query must run before its result is mapped, so the \`row\` line is second. The distractor concatenates the id into the SQL, which is exactly what placeholders exist to prevent.

### Common mistakes

- Ignoring indentation, which shows nesting.
- Putting a guard after the code it is supposed to protect.
- Choosing a distractor that "works" on the happy path but skips a check or a transaction.
`, [
  parsonsEx({
    slug: 'parsons-find-by-email',
    title: 'A repository lookup',
    prompt: 'Arrange the lines into `findByEmail(db, email)`, which normalizes the email, queries with a placeholder, and maps the row.',
    lines: [
      'function findByEmail(db, email) {',
      '  const normalized = email.trim().toLowerCase();',
      "  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(normalized);",
      '  return row === undefined ? null : toUser(row);',
      '}',
    ],
    distractors: ["  const row = db.prepare(\"SELECT * FROM users WHERE email = '\" + normalized + \"'\").get();"],
    hints: ['Normalize before querying.', 'Values travel as parameters.'],
    explanation: 'Normalization, then a parameterized query, then mapping with a single not-found value. The distractor concatenates the email into SQL, which breaks on apostrophes and allows injection.',
    skills: ['injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-builder-where',
    title: 'An immutable where()',
    prompt: 'Arrange the lines into a builder `where(col, op, value)` that validates and returns a new builder.',
    lines: [
      'where(col, op, value) {',
      "  if (!COLUMNS.has(col) || !OPS.has(op)) throw new Error('bad condition');",
      "  const next = { sql: col + ' ' + op + ' ?', params: [value] };",
      '  return make({ ...state, wheres: [...state.wheres, next] });',
      '}',
    ],
    distractors: ['  state.wheres.push(next); return this;'],
    hints: ['Check first, build second, copy third.'],
    explanation: 'Validation happens before anything is built, and the new condition goes into a copied state wrapped in a new builder. The distractor mutates shared state, which leaks conditions between branches.',
    skills: ['immutability', 'injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-changes',
    title: 'Compute dirty fields',
    prompt: 'Arrange the lines into `changes(entity)`, which returns the fields that differ from the stored snapshot.',
    lines: [
      'function changes(entity) {',
      '  const before = snapshots.get(entity);',
      "  if (!before) throw new Error('entity is not tracked');",
      '  return Object.keys(entity)',
      '    .filter((key) => JSON.stringify(entity[key]) !== JSON.stringify(before[key]))',
      '    .reduce((out, key) => ({ ...out, [key]: entity[key] }), {});',
      '}',
    ],
    hints: ['You must have the snapshot before you can compare against it.', 'Filter the keys before building the result object.'],
    explanation: 'Fetch the snapshot, guard untracked entities, keep only changed keys, and fold them into an object. Comparing JSON strings makes arrays compare by content.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-preload-comments',
    title: 'Preload comments in one query',
    prompt: 'Arrange the lines into `preloadComments(db, posts)`, which attaches each post\'s comments using one IN query.',
    lines: [
      'function preloadComments(db, posts) {',
      '  if (posts.length === 0) return [];',
      '  const ids = posts.map((p) => p.id);',
      "  const rows = db.prepare('SELECT * FROM comments WHERE post_id IN (' + ids.map(() => '?').join(', ') + ')').all(...ids);",
      '  const byPost = Map.groupBy(rows, (c) => c.post_id);',
      '  return posts.map((p) => ({ ...p, comments: byPost.get(p.id) ?? [] }));',
      '}',
    ],
    distractors: ["  const rows = posts.map((p) => db.prepare('SELECT * FROM comments WHERE post_id = ?').all(p.id));"],
    hints: ['The empty guard comes before any SQL.', 'The distractor is the N+1 version.'],
    explanation: 'Guard, collect ids, one IN query, group by foreign key, attach with a default of `[]`. The distractor runs one query per post, the exact N+1 pattern this preload replaces.',
    skills: ['n-plus-one'],
  }),
  parsonsEx({
    slug: 'parsons-async-tx',
    title: 'An async transaction helper',
    prompt: 'Arrange the lines into `withTransaction(db, fn)` that works with async callbacks.',
    lines: [
      'async function withTransaction(db, fn) {',
      "  db.exec('BEGIN');",
      '  try {',
      '    const result = await fn();',
      "    db.exec('COMMIT');",
      '    return result;',
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ['    const result = fn();'],
    hints: ['COMMIT must wait until the callback has fully finished.'],
    explanation: 'Awaiting `fn()` keeps COMMIT from running while the callback is still in flight, and routes a rejection into the catch block. Without `await` (the distractor), the transaction commits early and later failures are never rolled back.',
    skills: ['sql-transactions', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-soft-delete',
    title: 'A guarded soft delete',
    prompt: 'Arrange the lines into `softDelete(db, id, now)`, which returns `true` only if a live post was deleted.',
    lines: [
      'function softDelete(db, id, now) {',
      "  const sql = 'UPDATE posts SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL';",
      '  const info = db.prepare(sql).run(now, id);',
      '  return info.changes === 1;',
      '}',
    ],
    distractors: ["  const sql = 'DELETE FROM posts WHERE id = ?';"],
    hints: ['A soft delete is an UPDATE.'],
    explanation: 'The guarded UPDATE keeps the original deletion time if the post is deleted twice, and `changes` reports whether anything happened. The distractor is a hard delete.',
    skills: ['schema-design', 'idempotency'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

A fill-in-the-blank exercise shows a nearly finished snippet with a few tokens missing. Each blank is one decision: a placeholder, an operator, a method name, a keyword. Because everything around the blank is given, you practice the **exact detail** that tends to go wrong in real code.

Some exercises use \`mode: 'text'\`: the blanks are words in a sentence, and case does not matter.

### Worked example

\`\`\`js
const row = db.prepare('SELECT * FROM users WHERE id = ___').___(id);
\`\`\`

1. Read the whole snippet first. The value \`id\` is passed to a method, so the SQL needs a placeholder: the first blank is \`?\`.
2. The method returns one row (or \`undefined\`) for a lookup by primary key, so the second blank is \`get\`, not \`all\`.
3. Check the result reads naturally: "prepare the statement, get one row with this id".

### Common mistakes

- Filling a blank with a whole expression when one token is asked for.
- Choosing \`all\` where one row is expected, then indexing \`[0]\` everywhere.
- Mixing up SQL keywords that look alike, such as \`ROLLBACK\` and \`ROLLBACK TO\`.
`, [
  fillEx({
    slug: 'fill-get-by-id',
    title: 'One row by id',
    prompt: 'Complete the lookup so it uses a placeholder and returns a single row.',
    template: "const row = db.prepare('SELECT * FROM users WHERE id = ___').___(id);",
    blanks: [['?'], ['get']],
    hints: ['Which statement method returns one row?'],
    explanation: '`?` keeps the value out of the SQL text, and `get` returns one row or `undefined`.',
  }),
  fillEx({
    slug: 'fill-mapper-flag',
    title: 'Map a stored flag',
    prompt: 'Complete the mapper so `isAdmin` is a real boolean.',
    template: 'const toUser = (row) => ({ id: row.id, displayName: row.display_name, isAdmin: row.is_admin ___ 1 });',
    blanks: [['===', '==']],
    hints: ['SQLite stores the flag as a number.'],
    explanation: 'Comparing the stored integer with `=== 1` yields `true` or `false`, so callers never see SQLite\'s storage convention.',
  }),
  fillEx({
    slug: 'fill-builder-copy',
    title: 'Copy the builder state',
    prompt: 'Complete the method so it returns a new builder without changing the old one.',
    template: 'orderBy(col, dir) {\n  return make({ ...state, orders: [___state.orders, col + " " + dir] });\n}',
    blanks: [['...']],
    hints: ['Spread the old array into a new one.'],
    explanation: 'Spreading the existing array into a new array literal copies it, so the old builder keeps its own `orders`.',
  }),
  fillEx({
    slug: 'fill-null-condition',
    title: 'Equality with null',
    prompt: 'Complete the condition compiler for a `null` value with the `=` operator.',
    template: "if (value === null && op === '=') return { sql: col + ' ___', params: [] };",
    blanks: [['IS NULL']],
    hints: ['`col = NULL` is never true in SQL.'],
    explanation: 'NULL compares as unknown, so `= NULL` matches nothing. `IS NULL` is the SQL test for missing values, and it needs no parameter.',
  }),
  fillEx({
    slug: 'fill-orm-vocab',
    title: 'ORM vocabulary',
    mode: 'text',
    prompt: 'Fill in the names of the two ORM patterns.',
    template: 'An ___ map returns the same object every time a request loads the same row. A unit of ___ collects inserts, updates, and deletes and writes them in one transaction.',
    blanks: [['identity'], ['work']],
    hints: ['Both names appear in Martin Fowler\'s catalog of enterprise patterns.'],
    explanation: 'The identity map gives one object per row per session; the unit of work turns all pending changes into one atomic commit.',
  }),
  fillEx({
    slug: 'fill-count-left-join',
    title: 'Counts including zero',
    prompt: 'Complete the query so posts with no comments are listed with a count of 0.',
    template: 'SELECT p.id, COUNT(___) AS n\nFROM posts p\n___ JOIN comments c ON c.post_id = p.id\nGROUP BY p.id;',
    blanks: [['c.id'], ['LEFT', 'LEFT OUTER']],
    hints: ['Which join keeps parents without children?', 'COUNT of a column skips NULLs.'],
    explanation: 'A LEFT JOIN keeps every post, producing a NULL row for posts without comments. `COUNT(c.id)` skips that NULL, giving 0, while `COUNT(*)` would count it as 1.',
  }),
  fillEx({
    slug: 'fill-checksum',
    title: 'Checksum a migration',
    prompt: 'Complete the checksum function used by the migration ledger.',
    template: "const checksum = (sql) => createHash('___').update(sql.replace(/\\r\\n/g, '\\n').trim()).digest('___');",
    blanks: [['sha256'], ['hex']],
    hints: ['A 256-bit SHA hash, printed as hexadecimal.'],
    explanation: 'SHA-256 over the normalized text, printed as hex, gives a stable fingerprint that changes whenever the migration SQL changes.',
  }),
  fillEx({
    slug: 'fill-soft-delete-vocab',
    title: 'Soft delete rules',
    mode: 'text',
    prompt: 'Fill in the soft-delete vocabulary.',
    template: 'The repository adds deleted_at IS NULL to every query as a ___ scope. To let a deleted user\'s email be reused, replace the UNIQUE constraint with a ___ unique index that covers only live rows.',
    blanks: [['default', 'global'], ['partial']],
    hints: ['The second index type has a WHERE clause.'],
    explanation: 'A default scope makes the safe filter automatic, and a partial unique index applies uniqueness only where `deleted_at IS NULL`.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each exercise shows working-looking code and a **symptom**: what a user or a test observed. Your job is to click the line (or lines) that cause it. This trains the core debugging move: reason backward from an observable failure to its cause.

### Worked example

Symptom: *a search for \`100%\` returns every title containing "100".*

\`\`\`js
function search(db, q) {
  const sql = "SELECT id FROM posts WHERE title LIKE ? ESCAPE '!'";
  return db.prepare(sql).all('%' + q + '%');
}
\`\`\`

1. The query declares \`!\` as the escape character, so the SQL is fine.
2. The parameter wraps the raw text in \`%\`. A \`%\` typed by the user stays a wildcard, so \`100%\` behaves like \`100\`.
3. The bug is on line 3: the value needs \`q.replace(/[!%_]/g, (c) => '!' + c)\` before wrapping.

The symptom shows up in the results, but the cause is where the parameter is built.

### Common mistakes

- Clicking the line where the error surfaces instead of where it is caused.
- Fixing a symptom (filtering in JavaScript) instead of the faulty query.
- Missing the second line when the same mistake was copied into two methods.
`, [
  spotEx({
    slug: 'spot-mass-assignment',
    title: 'Everyone is an admin',
    prompt: 'A signup request body of `{ "email": "eve@x.io", "display_name": "Eve", "is_admin": 1 }` creates an **admin** account. Click the buggy line.',
    code: code`
      function createUser(db, input, now) {
        const row = { ...input, created_at: now };
        const cols = Object.keys(row);
        const sql = 'INSERT INTO users (' + cols.join(', ') + ') VALUES (' + cols.map(() => '?').join(', ') + ')';
        const info = db.prepare(sql).run(...cols.map((c) => row[c]));
        return Number(info.lastInsertRowid);
      }`,
    bugLines: [2],
    hints: ['Where do the column names come from?'],
    explanation: 'Line 2 copies every request field into the row, so `is_admin` (and any other column, also used as raw SQL identifiers on line 4) comes from the client. Build the row from an explicit list: `{ email: input.email, display_name: input.display_name, created_at: now }`.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-builder-mutation',
    title: 'Drafts that are also published',
    prompt: '`const mine = q.where("author_id", "=", 1); const drafts = mine.where("status", "=", "draft"); const live = mine.where("status", "=", "published");` and `live.toSQL()` contains **both** status conditions. Click the buggy line.',
    code: code`
      function make(state) {
        return {
          where(col, op, value) {
            check(col, op);
            state.wheres.push({ sql: col + ' ' + op + ' ?', value });
            return make(state);
          },
          toSQL() {
            return compile(state);
          },
        };
      }`,
    bugLines: [5],
    hints: ['`make(state)` creates a new object, but what about `state`?'],
    explanation: 'Line 5 pushes onto the shared `wheres` array. Line 6 wraps the same state in a new object, which looks immutable but is not. Copy instead: `make({ ...state, wheres: [...state.wheres, next] })`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-like-escape',
    title: 'Searching for 100%',
    prompt: 'Searching titles for `100%` returns every title containing "100", and searching for `_` returns everything. Click the buggy line.',
    code: code`
      function searchTitles(db, q) {
        const sql = "SELECT id, title FROM posts WHERE title LIKE ? ESCAPE '!' ORDER BY id";
        const pattern = '%' + q + '%';
        return db.prepare(sql).all(pattern).map((r) => ({ ...r }));
      }`,
    bugLines: [3],
    hints: ['Which characters are wildcards in LIKE?'],
    explanation: 'Line 3 leaves the user\'s `%` and `_` as wildcards. Escape them (and the escape character) first: `"%" + q.replace(/[!%_]/g, (c) => "!" + c) + "%"`. The `ESCAPE` clause on line 2 is already correct.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-uow-snapshot-values',
    title: 'Updates that write old values',
    prompt: 'The unit of work issues `UPDATE posts SET title = ? WHERE id = ?` for a renamed post (so dirty tracking works), but the title in the database never changes. Click the buggy line.',
    code: code`
      function flushUpdates(db, tracked) {
        for (const [entity, { table, snapshot }] of tracked) {
          const cols = Object.keys(entity).filter((c) => entity[c] !== snapshot[c]);
          if (cols.length === 0) continue;
          const sql = 'UPDATE ' + table + ' SET ' + cols.map((c) => c + ' = ?').join(', ') + ' WHERE id = ?';
          db.prepare(sql).run(...cols.map((c) => snapshot[c]), entity.id);
        }
      }`,
    bugLines: [6],
    hints: ['Which object holds the new values?'],
    explanation: 'Line 6 binds the snapshot values, which are the old ones, so each UPDATE rewrites what was already there. It must bind `entity[c]`. The changed columns on line 3 are computed correctly.',
    skills: ['debugging', 'sql-transactions'],
  }),
  spotEx({
    slug: 'spot-count-star',
    title: 'Every post has a comment',
    prompt: 'The posts list shows "1 comment" for posts that have **no** comments. Posts with comments show the right number. Click the buggy line.',
    code: code`
      function postsWithCounts(db) {
        const sql = 'SELECT p.id, p.title, COUNT(*) AS commentCount' +
          ' FROM posts p LEFT JOIN comments c ON c.post_id = p.id' +
          ' WHERE p.deleted_at IS NULL' +
          ' GROUP BY p.id ORDER BY p.id';
        return db.prepare(sql).all().map((r) => ({ ...r }));
      }`,
    bugLines: [2],
    hints: ['What row does a LEFT JOIN produce for a post with no comments?'],
    explanation: 'For a post with no comments, the LEFT JOIN produces one row with NULL comment columns, and `COUNT(*)` on line 2 counts that row. `COUNT(c.id)` skips NULLs and reports 0.',
    skills: ['debugging', 'sql-aggregation'],
  }),
  spotEx({
    slug: 'spot-two-missing-scopes',
    title: 'Deleted posts on two pages',
    prompt: 'Soft-deleted posts still appear on the post **detail** page and in the **list**, but not in search. Click every buggy line.',
    code: code`
      const postsRepo = (db) => ({
        findById(id) {
          return db.prepare('SELECT * FROM posts WHERE id = ?').get(id) ?? null;
        },
        list(limit) {
          return db.prepare('SELECT * FROM posts ORDER BY id DESC LIMIT ?').all(limit);
        },
        search(q) {
          return db.prepare("SELECT * FROM posts WHERE deleted_at IS NULL AND title LIKE ? ESCAPE '!'").all(q);
        },
      });`,
    bugLines: [3, 6],
    hints: ['Compare each query with the one that works.'],
    explanation: 'Lines 3 and 6 omit `deleted_at IS NULL`, while search on line 9 has it. Copy-pasted filters drift like this, which is why the default scope belongs in one shared query path.',
    skills: ['debugging', 'schema-design'],
  }),
  spotEx({
    slug: 'spot-checksum-id',
    title: 'Edited history slips through',
    prompt: 'A developer edited migration `001_users` after it ran in production. The migrator should have refused to run, but it reported "no changes" and continued. Click the buggy line.',
    code: code`
      function verifyHistory(db, migrations) {
        const applied = new Map(db.prepare('SELECT id, checksum FROM schema_migrations').all().map((r) => [r.id, r.checksum]));
        for (const m of migrations) {
          if (!applied.has(m.id)) continue;
          const current = checksum(m.id);
          if (current !== applied.get(m.id)) throw new Error('checksum mismatch: ' + m.id);
        }
      }`,
    bugLines: [5],
    hints: ['What should the checksum be computed from?'],
    explanation: 'Line 5 hashes the migration id, which never changes, instead of the SQL text. The stored checksum was presumably computed the same wrong way, so it always matches. It must be `checksum(m.up)` (and the ledger must store the same).',
    skills: ['debugging', 'schema-design'],
  }),
  spotEx({
    slug: 'spot-scope-parens',
    title: 'The OR that escapes',
    prompt: 'With the scope `{ sql: "tags LIKE ? OR tags LIKE ?" }`, both the list and the count include **soft-deleted** posts. Scopes without OR work fine. Click the buggy line.',
    code: code`
      function scoped(db, scope) {
        const where = 'deleted_at IS NULL AND ' + scope.sql;
        return {
          all: () => db.prepare('SELECT * FROM posts WHERE ' + where).all(...scope.params),
          count: () => db.prepare('SELECT COUNT(*) AS n FROM posts WHERE ' + where).get(...scope.params).n,
          countAll: () => db.prepare('SELECT COUNT(*) AS n FROM posts').get().n,
        };
      }`,
    bugLines: [2],
    hints: ['Both methods share one string. Where is it built?'],
    explanation: 'Line 2 joins the scope without parentheses, producing `deleted_at IS NULL AND a OR b`, which AND-before-OR reads as `(live AND a) OR b`. Both `all` and `count` use that string, so one fix covers both: `"deleted_at IS NULL AND (" + scope.sql + ")"`. `countAll` intentionally counts everything.',
    skills: ['debugging', 'injection-defense'],
  }),
]);

const match = lesson('matching', 'Matching', `
## Connect the concepts

A matching exercise gives you a column of terms and a shuffled column of descriptions. Pair each term with the description that fits. Matching builds **discrimination**: telling apart ideas that are easy to blur together, such as an identity map and a unit of work, or a JOIN and a preload.

### Worked example

Terms: \`get()\`, \`all()\`, \`run()\`. Descriptions: "array of rows", "{ changes, lastInsertRowid }", "one row or undefined".

1. Start with the term you are surest about. \`run()\` executes a write and reports what happened: \`{ changes, lastInsertRowid }\`.
2. \`all()\` returns every row, so it is the array.
3. By elimination, \`get()\` is "one row or undefined", which you can confirm from memory.

### Common mistakes

- Matching on a shared keyword instead of the meaning ("rows" appears in two descriptions).
- Not using elimination: the last pairs should be checks, not guesses.
- Leaving a pair you are unsure of without coming back to verify it after the others are placed.
`, [
  matchEx({
    slug: 'match-orm-patterns',
    title: 'ORM patterns',
    prompt: 'Match each pattern with the problem it solves.',
    pairs: [
      ['Repository', 'callers never see SQL or table names'],
      ['Data mapper', 'rows and domain objects have different shapes'],
      ['Identity map', 'two copies of one row drift apart in a request'],
      ['Unit of work', 'many changes must commit atomically and minimally'],
      ['Lazy loading', 'a relation is often not needed at all'],
      ['Eager loading', 'a relation is always rendered for every row'],
    ],
    hints: ['Two of these are opposite answers to the same question.'],
    explanation: 'Each pattern targets a specific problem. Lazy and eager loading answer "when do related rows load?" in opposite ways, and choosing between them is how you prevent N+1 queries.',
  }),
  matchEx({
    slug: 'match-sqlite-api',
    title: 'node:sqlite API',
    prompt: 'Match each call with what it returns or does.',
    pairs: [
      ['`stmt.get(...params)`', 'one row object or undefined'],
      ['`stmt.all(...params)`', 'an array of row objects'],
      ['`stmt.run(...params)`', 'an object with changes and lastInsertRowid'],
      ['`db.exec(sql)`', 'runs SQL text with no parameters'],
      ['`db.prepare(sql)`', 'compiles a statement for repeated use'],
    ],
    hints: ['Only one of these accepts no parameters at all.'],
    explanation: 'Reads use `get` or `all`, writes use `run` (which reports `changes` and the new row id), and `exec` is for parameterless SQL such as DDL or BEGIN/COMMIT.',
  }),
  matchEx({
    slug: 'match-n-plus-one-fixes',
    title: 'Fixes for N+1',
    prompt: 'Match each technique with the situation it fits best.',
    pairs: [
      ['JOIN', 'each post needs its single author'],
      ['Preload with IN', 'each post needs its list of comments'],
      ['Batching loader', 'independent resolvers each call load(id)'],
      ['GROUP BY aggregate', 'only a count per post is shown'],
      ['Window function', 'only the newest two comments per post are shown'],
    ],
    hints: ['Has-many relations fan out in a JOIN.'],
    explanation: 'Belongs-to relations join cleanly; has-many relations are usually preloaded; batching helps when callers are independent; aggregates and window functions avoid loading rows you will not display.',
  }),
  matchEx({
    slug: 'match-tx-statements',
    title: 'Transaction statements',
    prompt: 'Match each SQLite statement with its effect.',
    pairs: [
      ['BEGIN', 'opens a transaction'],
      ['COMMIT', 'makes the transaction permanent'],
      ['ROLLBACK', 'discards the whole transaction'],
      ['SAVEPOINT sp', 'marks a nested checkpoint'],
      ['ROLLBACK TO sp', 'undoes work since the checkpoint only'],
      ['RELEASE sp', 'keeps the work and drops the checkpoint'],
    ],
    hints: ['Two statements start with ROLLBACK and differ in scope.'],
    explanation: 'BEGIN, COMMIT, and ROLLBACK manage the outer transaction. SAVEPOINT, ROLLBACK TO, and RELEASE manage nested checkpoints inside it, which is how nested transaction blocks are implemented.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solution, one step at a time

A worked example walks through a complete solution in steps. Before each step is revealed, a checkpoint asks you to **predict** what comes next. Predicting forces you to use what you know, and the reveal gives immediate feedback. This is one of the most efficient ways to learn a new kind of problem.

### Worked example (about worked examples)

Problem: *a list page runs 21 queries for 20 posts.*

- Checkpoint: "What do you look at first?" You predict: the query log, grouped by normalized SQL.
- Reveal: the log shows \`SELECT * FROM users WHERE id = ?\` repeated 20 times.
- Checkpoint: "What is the fix?" You predict: preload authors with one IN query.
- Reveal: two queries total, confirmed by a query-counter test seeded with many posts.

Each prediction was answerable from the steps before it. When you get one wrong, reread the previous step before moving on.

### Common mistakes

- Clicking through checkpoints without committing to an answer.
- Reading the final solution first, which turns the exercise into passive reading.
- Skipping the explanation after a wrong prediction.
`, [
  stepsEx({
    slug: 'worked-repo-method',
    title: 'From SQL to a repository method',
    prompt: 'Build `users.findByEmail(email)` for the course schema, step by step.',
    steps: [
      { text: 'Requirement: emails are stored lowercase. Callers pass whatever the user typed, like `"  Ada@Example.com "`.',
        question: 'What should happen to the input first?', options: ['Trim and lowercase it', 'Pass it to SQL unchanged', 'Reject it'], answer: 0 },
      { text: 'Normalize at the boundary: `const e = email.trim().toLowerCase();`. Then query with a placeholder: `db.prepare("SELECT * FROM users WHERE email = ?").get(e)`.',
        question: 'The row comes back as `{ display_name: "Ada Lovelace", is_admin: 1, ... }`. What does the caller receive?', options: ['A mapped object: displayName and isAdmin: true', 'The raw row', 'The row with is_admin: 1 and only its keys renamed'], answer: 0 },
      { text: 'Map through the shared `toUser(row)`: camelCase keys and a real boolean.',
        question: 'Should this method exclude soft-deleted users?', options: ['Yes, through the default scope: AND deleted_at IS NULL', 'No, deleted users should still be able to log in until purged', 'Only for admins'], answer: 0 },
      { text: 'Final: `SELECT * FROM users WHERE email = ? AND deleted_at IS NULL`, `get(normalized)`, then `row === undefined ? null : toUser(row)`. Four concerns in four lines: normalization, parameterization, scoping, mapping.' },
    ],
    hints: ['Think input, query, scope, output.'],
    explanation: 'A good repository method handles the same checklist every time: normalize input, parameterize values, apply the default scope, and map the result with one not-found value.',
  }),
  stepsEx({
    slug: 'worked-compile-spec',
    title: 'Compiling a JSON query spec',
    prompt: 'Compile `{ table: "posts", select: ["id"], where: { or: [["status","=","draft"], ["deleted_at","!=",null]] }, limit: 10 }` with schema `{ posts: ["id","status","deleted_at"] }`.',
    steps: [
      { text: 'Check the table and every column against the schema: `posts` exists; `id`, `status`, `deleted_at` are allowed.',
        question: 'How does the leaf `["deleted_at", "!=", null]` compile?', options: ['`deleted_at IS NOT NULL` with no params', '`deleted_at != ?` with params [null] bound once', 'It throws'], answer: 0 },
      { text: 'Null with `!=` becomes `IS NOT NULL` and adds no parameter. The other leaf is `status = ?` with `["draft"]`. The OR joins them: `status = ? OR deleted_at IS NOT NULL`.',
        question: 'Does the top-level OR need parentheses here?', options: ['No, it is the whole WHERE clause', 'Yes, every OR needs them', 'Only if it has more than three parts'], answer: 0 },
      { text: 'Parentheses are added around groups nested inside other groups; the top level stands alone. The WHERE clause is `status = ? OR deleted_at IS NOT NULL`.',
        question: 'What is the final params array?', options: ['`["draft", 10]`', '`["draft", null, 10]`', '`[10, "draft"]`'], answer: 0 },
      { text: 'Result: `SELECT id FROM posts WHERE status = ? OR deleted_at IS NOT NULL LIMIT ?` with `["draft", 10]`. Every identifier came from the schema, and every value is a parameter.' },
    ],
    hints: ['Null leaves produce no parameter.'],
    explanation: 'Compiling a spec is mechanical once the rules are fixed: validate identifiers against the schema, compile leaves (with null special cases), parenthesize nested groups, and emit params in placeholder order.',
  }),
  stepsEx({
    slug: 'worked-fix-n-plus-one',
    title: 'Fixing an N+1 list end to end',
    prompt: 'The posts page renders `post.author.displayName` and `post.comments.length` through lazy relations.',
    steps: [
      { text: 'A query counter shows 11 queries for 5 posts.',
        question: 'Where do the 11 come from?', options: ['1 list + 5 authors + 5 comment lists', '11 different tables', 'A missing index'], answer: 0 },
      { text: 'Two lazy relations per post: 1 + 5 + 5. With 50 posts it would be 101.',
        question: 'The page only shows the number of comments. What is the cheapest fix for that part?', options: ['A LEFT JOIN + GROUP BY count in the list query', 'Preload every comment row with IN', 'Cache comments in memory'], answer: 0 },
      { text: 'Counting in SQL avoids loading comment rows at all: `COUNT(c.id)` with `LEFT JOIN ... GROUP BY p.id`. Authors are preloaded with one `IN (...)` query and stitched by `author_id`.',
        question: 'How many queries now, for 5 posts and for 50?', options: ['2 and 2', '2 and 51', '6 and 51'], answer: 0 },
      { text: 'Two queries regardless of page size. Lock it in with a test: seed 50 posts, wrap the database in a counter, render, assert `count <= 2`, and compare the data with an independent JOIN.' },
    ],
    hints: ['Count queries per post, then pick a fix per relation.'],
    explanation: 'Each relation gets its own fix: an aggregate for counts and a preload for rows. A budget test seeded with many rows keeps the fix from regressing silently.',
  }),
  stepsEx({
    slug: 'worked-soft-delete-rollout',
    title: 'Rolling out soft deletes',
    prompt: 'Users currently have `email TEXT UNIQUE` and hard deletes. Plan the change to soft deletes.',
    steps: [
      { text: 'Migration 1 adds the column: `ALTER TABLE users ADD COLUMN deleted_at TEXT;`, applied atomically with its ledger row.',
        question: 'What must change about the email constraint?', options: ['Replace UNIQUE with a partial unique index WHERE deleted_at IS NULL', 'Nothing', 'Drop uniqueness entirely'], answer: 0 },
      { text: 'Migration 2 rebuilds the table without the column-level UNIQUE (SQLite cannot drop it in place) and adds `CREATE UNIQUE INDEX users_email_live ON users (lower(email)) WHERE deleted_at IS NULL`. Both migrations get new ids; nobody edits old ones.',
        question: 'Where does `deleted_at IS NULL` go in the code?', options: ['In the repository\'s default scope, used by every query', 'In each route handler', 'Only in the login query'], answer: 0 },
      { text: 'The repository adds the default scope automatically and exposes `withTrashed()` for admin screens. `remove(id, now)` becomes a guarded UPDATE.',
        question: 'Deleted accounts hold personal data. What else is needed?', options: ['A purge job that hard-deletes trashed rows after the retention period', 'Nothing, soft deletes are enough', 'Encrypting the deleted_at column'], answer: 0 },
      { text: 'A scheduled `purge(before)` hard-deletes rows trashed longer than the retention window. Soft delete becomes a grace period with undo, not permanent storage.' },
    ],
    hints: ['Schema, code, and data lifecycle all change.'],
    explanation: 'Soft deletes touch every layer: migrations (column and partial index), the repository (default scope and guarded updates), and operations (a purge for retention). Missing any one of them creates a bug or a compliance problem.',
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, match, worked]);
