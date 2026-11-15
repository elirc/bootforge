import { lesson, quiz, fnEx, codeEx, writtenEx, variants, code } from '../_lib.mjs';
import { TASKS_SEED, TASKS_MD } from './_sql.mjs';

export default lesson(
  'query-building-js',
  'Building Safe SQL in JavaScript',
  `
## The query-builder layer

Real apps rarely write one static query per screen — filters, sorts and pages arrive at run time. The temptation is string interpolation:

\`\`\`js
// NEVER DO THIS
const sql = "SELECT * FROM tasks WHERE status = '" + userInput + "'";
\`\`\`

If \`userInput\` is \`todo' OR '1'='1\`, your WHERE clause just evaporated; with \`'; DROP TABLE tasks; --\` it gets worse. **SQL injection is simply user data being promoted to SQL code.** The fix is structural, not cosmetic: values travel as \`?\` parameters, always. A query builder returns the two parts separately:

\`\`\`js
function buildWhere(filters) {
  const keys = Object.keys(filters);
  if (keys.length === 0) return { sql: '', params: [] };
  const sql = 'WHERE ' + keys.map((k) => k + ' = ?').join(' AND ');
  return { sql, params: Object.values(filters) };
}
buildWhere({ status: 'todo', priority: 2 })
// → { sql: 'WHERE status = ? AND priority = ?', params: ['todo', 2] }
\`\`\`

Walking through it: the **keys** (column names) come from *your code*, never from the user, so they may appear in the SQL text. The **values** never touch the text — they ride in \`params\` and get bound by the driver. One invariant to burn in: *every value a user can influence ends up in \`params\`; the \`sql\` string contains only code you wrote.*

Column and table names **cannot** be parameters (the database must know the query's shape to plan it), so dynamic identifiers — a user-chosen sort column, say — must be validated against a **whitelist** instead.

### Common mistakes

- Escaping quotes by hand and calling it safe. Parameterize instead; escaping is a losing game.
- Letting a "sort=" query-string value flow into ORDER BY unchecked — injection via identifier position.
- Forgetting that LIKE wildcards (\`%\`, \`_\`) in user input are not injection, but still corrupt your search results until escaped.
`,
  [
    quiz({
      slug: 'quiz-injection-why',
      prompt:
        "Why is `\"SELECT * FROM users WHERE name = '\" + input + \"'\"` dangerous, while `'SELECT * FROM users WHERE name = ?'` with `[input]` is safe?",
      options: [
        'Interpolated input can rewrite the SQL; a bound value is only data',
        'Interpolation is only dangerous for numbers; strings are fine',
        'Both are equally safe if you remember to trim the input',
        'The ? version is merely faster; security is identical',
      ],
      answer: 0,
      explanation:
        "With interpolation, the input participates in *parsing*: a single quote closes your literal and whatever follows — `OR '1'='1`, a second statement, a comment marker — becomes live SQL. A placeholder is bound after parsing; the engine already knows the query's structure, and the value can only ever be a value.",
    }),
    quiz({
      slug: 'quiz-identifiers-not-params',
      prompt:
        'A user can pick the sort column from a dropdown. Why can\'t you write `ORDER BY ?` and pass the column name as a parameter?',
      options: [
        "Parameters stand for values only; a column name needs an allowlist check",
        'You can — ORDER BY ? works fine in every database',
        'Because column names contain letters, and parameters only accept numbers',
        'Because ORDER BY runs before WHERE',
      ],
      answer: 0,
      explanation:
        "Binding `'priority'` to `ORDER BY ?` sorts every row by the constant string 'priority' — i.e. it does nothing. Identifiers are structure, not data. The safe pattern: `allowed.includes(requested) ? requested : fallback`, with `allowed` hard-coded in your source.",
    }),
    quiz({
      slug: 'quiz-like-user-wildcards',
      prompt:
        "Your search uses `LIKE '%' || ? || '%'`. A user searches for `100%`. What goes wrong, and is it injection?",
      options: [
        'The % acts as a wildcard and matches too much, but it is not injection',
        'It is full SQL injection — % can execute statements',
        'Nothing — parameters neutralize wildcards automatically',
        'The query throws a syntax error',
      ],
      answer: 0,
      explanation:
        'The parameter keeps the input out of the SQL text, so injection is impossible — but LIKE itself interprets % and _ inside the *value*. "100%" matches "100", "1000", "100 ways to…". The fix is an ESCAPE clause plus escaping those two characters in the input, which you will build below.',
    }),
    quiz({
      slug: 'quiz-param-count',
      prompt:
        'Your built query has 3 `?` placeholders but the params array has 2 values. What happens when you run it?',
      options: [
        'The driver throws: placeholders and values must match',
        'The last placeholder silently becomes NULL and the query runs with it as a value',
        'The query runs using the first value twice',
        'SQLite fills it with the empty string',
      ],
      answer: 0,
      explanation:
        'Mismatched arity is a hard error (node:sqlite throws a RangeError-style bind failure). This is why builders return `{ sql, params }` as one unit — assembling the two halves in parallel, clause by clause, keeps the counts aligned by construction.',
    }),
    quiz({
      slug: 'quiz-builder-value',
      prompt:
        'Beyond safety, what is the main engineering reason to centralize SQL assembly in small builder functions (buildWhere, buildLimitOffset, …)?',
      options: [
        'Dynamic SQL goes through a few tested functions, not ad-hoc strings',
        'Builders make queries run faster than hand-written SQL, because they are cached',
        'It lets you avoid learning SQL',
        'Databases require queries to be built by functions',
      ],
      answer: 0,
      explanation:
        'Safety by construction: if the only way to make a WHERE clause is a function that forces values into params, nobody can get it wrong in handler #47 at 2am. The builders are also unit-testable as pure functions — exactly what this lesson does to them.',
    }),
    ...variants(
      [
        {
          slug: 'make-placeholders',
          fn: 'makePlaceholders',
          desc: 'takes a count `n` and returns a string of `n` placeholders joined by commas: `makePlaceholders(3)` → `"?, ?, ?"`. Return `""` for 0.',
          cases: [
            { args: [3], expect: '?, ?, ?' },
            { args: [1], expect: '?' },
            { args: [0], expect: '' },
          ],
          sol: "export function makePlaceholders(n) {\n  return Array(n).fill('?').join(', ');\n}",
          nudge: "n question marks, separated by a comma and a space.",
          hint: "Array(n).fill('?').join(', ') — or a loop.",
          why: 'Generating placeholders from a count (instead of typing them) keeps the `?` count mechanically tied to the data that will fill them — the first brick of arity-safe query building.',
        },
        {
          slug: 'tuple-placeholders',
          fn: 'tuplePlaceholders',
          desc: 'takes `rowCount` and `colCount` and returns the VALUES placeholder tuples for a multi-row insert: `tuplePlaceholders(2, 2)` → `"(?, ?), (?, ?)"`. Return `""` when rowCount is 0.',
          cases: [
            { args: [2, 2], expect: '(?, ?), (?, ?)' },
            { args: [1, 3], expect: '(?, ?, ?)' },
            { args: [0, 2], expect: '' },
          ],
          sol: "export function tuplePlaceholders(rowCount, colCount) {\n  const tuple = '(' + Array(colCount).fill('?').join(', ') + ')';\n  return Array(rowCount).fill(tuple).join(', ');\n}",
          nudge: "First build one row's tuple, then repeat it once per row.",
          hint: 'Build one (?, ?, …) tuple, then repeat and join it rowCount times.',
          why: 'Two nested joins: columns inside each tuple, tuples across rows. This powers batch inserts — 50 rows × 4 columns becomes one statement with 200 placeholders, generated, never typed.',
        },
        {
          slug: 'build-conditions',
          fn: 'buildConditions',
          desc: 'takes a filters object and returns `{ sql, params }` where sql is the `col = ?` tests joined with `" AND "` (no WHERE keyword) and params holds the values in key order. Empty object → `{ sql: "", params: [] }`. Example: `buildConditions({ status: "todo", priority: 2 })` → `{ sql: "status = ? AND priority = ?", params: ["todo", 2] }`.',
          cases: [
            { args: [{ status: 'todo', priority: 2 }], expect: { sql: 'status = ? AND priority = ?', params: ['todo', 2] } },
            { args: [{ status: 'done' }], expect: { sql: 'status = ?', params: ['done'] } },
            { args: [{}], expect: { sql: '', params: [] } },
          ],
          sol: code`
            export function buildConditions(filters) {
              const keys = Object.keys(filters);
              return {
                sql: keys.map((k) => k + ' = ?').join(' AND '),
                params: keys.map((k) => filters[k]),
              };
            }
          `,
          nudge: "The SQL text and the params array must list the keys in the same order.",
          hint: 'Map the keys to "key = ?" and join with " AND "; the values become params in the same order.',
          why: 'The core invariant made executable: keys (trusted, from your code) go into the text; values go into params, in matching order. Deriving both arrays from the same `keys` list is what keeps them aligned.',
        },
        {
          slug: 'build-where',
          fn: 'buildWhere',
          desc: 'like `buildConditions`, but prefixes `"WHERE "` when there are any filters, and returns `{ sql: "", params: [] }` for an empty object. Example: `buildWhere({ status: "todo" })` → `{ sql: "WHERE status = ?", params: ["todo"] }`.',
          cases: [
            { args: [{ status: 'todo' }], expect: { sql: 'WHERE status = ?', params: ['todo'] } },
            { args: [{ status: 'todo', priority: 2 }], expect: { sql: 'WHERE status = ? AND priority = ?', params: ['todo', 2] } },
            { args: [{}], expect: { sql: '', params: [] } },
          ],
          sol: code`
            export function buildWhere(filters) {
              const keys = Object.keys(filters);
              if (keys.length === 0) return { sql: '', params: [] };
              return {
                sql: 'WHERE ' + keys.map((k) => k + ' = ?').join(' AND '),
                params: keys.map((k) => filters[k]),
              };
            }
          `,
          hint: 'Guard the empty case first — "WHERE" with nothing after it is a syntax error.',
          hint2: "return keys.length ? { sql: 'WHERE ' + keys.map((k) => k + ' = ?').join(' AND '), params: keys.map((k) => filters[k]) } : { sql: '', params: [] };",
          why: 'The empty-filters guard matters: `SELECT * FROM t WHERE` is invalid SQL, so "no filters" must produce no clause at all. Callers can then always concatenate the result, clause present or not.',
        },
        {
          slug: 'build-in',
          fn: 'buildIn',
          desc: 'takes a (trusted) column name and an array of values, returning `{ sql, params }` with one placeholder per value: `buildIn("status", ["todo", "doing"])` → `{ sql: "status IN (?, ?)", params: ["todo", "doing"] }`. For an **empty** array return `{ sql: "1 = 0", params: [] }` — a condition matching nothing.',
          cases: [
            { args: ['status', ['todo', 'doing']], expect: { sql: 'status IN (?, ?)', params: ['todo', 'doing'] } },
            { args: ['id', [1, 2, 3]], expect: { sql: 'id IN (?, ?, ?)', params: [1, 2, 3] } },
            { args: ['id', []], expect: { sql: '1 = 0', params: [] } },
          ],
          sol: code`
            export function buildIn(column, values) {
              if (values.length === 0) return { sql: '1 = 0', params: [] };
              return {
                sql: column + ' IN (' + values.map(() => '?').join(', ') + ')',
                params: [...values],
              };
            }
          `,
          hint: 'One ? per value inside the parentheses; handle [] specially: an empty IN () matches nothing in SQLite and is a syntax error in PostgreSQL and MySQL.',
          hint2: "if (!values.length) return { sql: '1 = 0', params: [] }; return { sql: column + ' IN (' + values.map(() => '?').join(', ') + ')', params: [...values] };",
          why: '`IN ()` is invalid in PostgreSQL and MySQL (SQLite accepts it as an extension) and "empty allow-list" should logically match nothing, so `1 = 0` (always false) is the correct degenerate form. Returning a *copy* of values keeps the builder free of aliasing surprises.',
        },
        {
          slug: 'build-between',
          fn: 'buildBetween',
          desc: 'takes a (trusted) column, a min and a max, returning `{ sql: "<column> BETWEEN ? AND ?", params: [min, max] }`.',
          cases: [
            { args: ['price_cents', 1000, 5000], expect: { sql: 'price_cents BETWEEN ? AND ?', params: [1000, 5000] } },
            { args: ['age', 18, 65], expect: { sql: 'age BETWEEN ? AND ?', params: [18, 65] } },
            { args: ['stock', 5, 50], expect: { sql: 'stock BETWEEN ? AND ?', params: [5, 50] }, label: 'another column and range' },
          ],
          sol: "export function buildBetween(column, min, max) {\n  return { sql: column + ' BETWEEN ? AND ?', params: [min, max] };\n}",
          hint: 'Two placeholders, params [min, max] in that order.',
          hint2: "return { sql: column + ' BETWEEN ? AND ?', params: [min, max] };",
          why: 'Tiny, but it encodes the positional contract: BETWEEN consumes its parameters low-then-high, so the builder fixes `[min, max]` order once, and no call site can flip them into a never-matching range unnoticed.',
        },
        {
          slug: 'escape-like',
          fn: 'escapeLike',
          desc: 'escapes a user search term for use inside a LIKE pattern with `ESCAPE "\\\\"`: prefix each backslash, `%`, and `_` in the input with a backslash. `escapeLike("100%")` → `"100\\\\%"` (a backslash then the percent).',
          cases: [
            { args: ['100%'], expect: '100\\%' },
            { args: ['user_name'], expect: 'user\\_name' },
            { args: ['plain'], expect: 'plain' },
            { args: ['a\\b'], expect: 'a\\\\b' },
          ],
          sol: code`
            export function escapeLike(term) {
              return term
                .replaceAll('\\\\', '\\\\\\\\')
                .replaceAll('%', '\\\\%')
                .replaceAll('_', '\\\\_');
            }
          `,
          hint: 'Three replaceAll calls — and escape the backslash itself FIRST, or you will double-escape your own escapes.',
          hint2: "term.replaceAll('\\\\', '\\\\\\\\').replaceAll('%', '\\\\%').replaceAll('_', '\\\\_')",
          why: 'Order is the trick: backslashes must be doubled before you start adding new ones, otherwise the backslash you just inserted before % gets doubled again. With this, "100%" searches for a literal percent instead of a prefix.',
        },
        {
          slug: 'build-search',
          fn: 'buildSearch',
          desc: `takes an already-escaped term and returns the search clause \`{ sql: "title LIKE '%' || ? || '%' ESCAPE '\\\\'", params: [term] }\` — wildcards in the SQL, term in the params, ESCAPE declaring backslash as the escape character.`,
          cases: [
            { args: ['launch'], expect: { sql: "title LIKE '%' || ? || '%' ESCAPE '\\'", params: ['launch'] } },
            { args: ['100\\%'], expect: { sql: "title LIKE '%' || ? || '%' ESCAPE '\\'", params: ['100\\%'] } },
            { args: ["100\\% b"], expect: {"sql":"title LIKE '%' || ? || '%' ESCAPE '\\'","params":["100\\% b"]}, label: 'another input' },
          ],
          sol: "export function buildSearch(term) {\n  return { sql: \"title LIKE '%' || ? || '%' ESCAPE '\\\\'\", params: [term] };\n}",
          nudge: "The term is a parameter; the % wildcards are glued on in SQL with ||, so the term itself is never pasted into the text.",
          hint: "The SQL is a fixed string; only the term varies. In a JS string literal, the SQL text ESCAPE '\\' is written as \"ESCAPE '\\\\'\".",
          why: 'The finished safe-search clause: your %s concatenate inside SQL, the user term binds as a parameter, and ESCAPE makes the escapes from escapeLike meaningful. SQL structure fixed, data bound — the lesson in one line.',
        },
        {
          slug: 'safe-order-by',
          fn: 'safeOrderBy',
          desc: 'takes a requested column, an array of allowed columns, and a fallback column; returns `"ORDER BY <column>"` using the requested column only if it is in the allowed list, otherwise the fallback. `safeOrderBy("priority", ["id", "priority"], "id")` → `"ORDER BY priority"`.',
          cases: [
            { args: ['priority', ['id', 'priority', 'title'], 'id'], expect: 'ORDER BY priority' },
            { args: ['password; --', ['id', 'priority'], 'id'], expect: 'ORDER BY id' },
            { args: ['title', ['id', 'priority'], 'id'], expect: 'ORDER BY id' },
          ],
          sol: code`
            export function safeOrderBy(requested, allowed, fallback) {
              const column = allowed.includes(requested) ? requested : fallback;
              return 'ORDER BY ' + column;
            }
          `,
          hint: 'allowed.includes(requested) decides; anything unrecognized gets the fallback.',
          hint2: "const column = allowed.includes(requested) ? requested : fallback; return 'ORDER BY ' + column;",
          why: "Identifiers can't be parameterized, so the whitelist IS the defense: whatever hostile string arrives, the only characters that can ever reach the SQL are from your hard-coded `allowed` list or the fallback. Note the third case — 'title' was simply not allowed, same path as an attack.",
        },
        {
          slug: 'parse-sort',
          fn: 'parseSort',
          desc: 'parses a `"column:direction"` spec (e.g. `"priority:desc"`) against an allowed-columns array, returning `{ column, dir }` where dir is `"ASC"` or `"DESC"`. Any unknown column or direction falls back to `{ column: "id", dir: "ASC" }`.',
          cases: [
            { args: ['priority:desc', ['id', 'priority']], expect: { column: 'priority', dir: 'DESC' } },
            { args: ['priority:asc', ['id', 'priority']], expect: { column: 'priority', dir: 'ASC' } },
            { args: ['evil:desc', ['id', 'priority']], expect: { column: 'id', dir: 'ASC' } },
            { args: ['priority:sideways', ['id', 'priority']], expect: { column: 'id', dir: 'ASC' } },
          ],
          sol: code`
            export function parseSort(spec, allowed) {
              const [column, dirRaw] = String(spec).split(':');
              const dir = dirRaw === 'asc' ? 'ASC' : dirRaw === 'desc' ? 'DESC' : null;
              if (!allowed.includes(column) || dir === null) return { column: 'id', dir: 'ASC' };
              return { column, dir };
            }
          `,
          nudge: "Both the column and the direction must be valid, or the whole spec falls back.",
          hint: 'Split on ":", validate both halves independently, and fall back whole — not half.',
          why: 'Both halves are identifier-position data, so both get whitelisted (the direction against exactly two spellings). Falling back *as a pair* avoids weird hybrids like a valid column with an invalid direction leaking through half-sanitized.',
        },
        {
          slug: 'build-limit-offset',
          fn: 'buildLimitOffset',
          desc: 'takes a 1-based page and a pageSize, returning `{ sql: "LIMIT ? OFFSET ?", params: [pageSize, (page - 1) * pageSize] }`. Treat any page below 1 as page 1.',
          cases: [
            { args: [1, 10], expect: { sql: 'LIMIT ? OFFSET ?', params: [10, 0] } },
            { args: [3, 10], expect: { sql: 'LIMIT ? OFFSET ?', params: [10, 20] } },
            { args: [0, 25], expect: { sql: 'LIMIT ? OFFSET ?', params: [25, 0] } },
            { args: [-5, 25], expect: { sql: 'LIMIT ? OFFSET ?', params: [25, 0] } },
          ],
          sol: code`
            export function buildLimitOffset(page, pageSize) {
              const p = Math.max(1, page);
              return { sql: 'LIMIT ? OFFSET ?', params: [pageSize, (p - 1) * pageSize] };
            }
          `,
          hint: 'Clamp the page with Math.max(1, page) before computing the offset.',
          hint2: "const p = Math.max(1, page); return { sql: 'LIMIT ? OFFSET ?', params: [pageSize, (p - 1) * pageSize] };",
          why: 'Page numbers come from URLs, and URLs lie: ?page=0, ?page=-3. Clamping before the offset math turns every nonsense page into page 1 instead of a negative OFFSET error. The values ride as params even though they are numbers — uniformity is the policy.',
        },
        {
          slug: 'build-insert',
          fn: 'buildInsert',
          desc: 'takes a (trusted) table name and a row object, returning `{ sql, params }`: `buildInsert("tasks", { title: "Ship", status: "todo" })` → `{ sql: "INSERT INTO tasks (title, status) VALUES (?, ?)", params: ["Ship", "todo"] }`.',
          cases: [
            { args: ['tasks', { title: 'Ship', status: 'todo' }], expect: { sql: 'INSERT INTO tasks (title, status) VALUES (?, ?)', params: ['Ship', 'todo'] } },
            { args: ['users', { email: 'a@b.c' }], expect: { sql: 'INSERT INTO users (email) VALUES (?)', params: ['a@b.c'] } },
            { args: ["tasks",{"title":"Ken","status":"todo"}], expect: {"sql":"INSERT INTO tasks (title, status) VALUES (?, ?)","params":["Ken","todo"]}, label: 'another input' },
          ],
          sol: code`
            export function buildInsert(table, row) {
              const keys = Object.keys(row);
              return {
                sql: 'INSERT INTO ' + table + ' (' + keys.join(', ') + ') VALUES (' + keys.map(() => '?').join(', ') + ')',
                params: keys.map((k) => row[k]),
              };
            }
          `,
          hint: 'Object.keys gives the column list AND drives the placeholders AND orders the params — one source of truth.',
          hint2: "sql: 'INSERT INTO ' + table + ' (' + keys.join(', ') + ') VALUES (' + keys.map(() => '?').join(', ') + ')', params: keys.map((k) => row[k])",
          why: 'Column list, placeholder count and param order all derive from the same `keys` array, so they cannot drift apart. The table name is a code-supplied constant; if it ever came from users you would whitelist it like a sort column.',
        },
        {
          slug: 'build-set',
          fn: 'buildSet',
          desc: 'takes a changes object and returns the SET clause: `buildSet({ title: "New", status: "done" })` → `{ sql: "SET title = ?, status = ?", params: ["New", "done"] }`. Empty object → `{ sql: "", params: [] }`.',
          cases: [
            { args: [{ title: 'New', status: 'done' }], expect: { sql: 'SET title = ?, status = ?', params: ['New', 'done'] } },
            { args: [{ priority: 5 }], expect: { sql: 'SET priority = ?', params: [5] } },
            { args: [{}], expect: { sql: '', params: [] } },
          ],
          sol: code`
            export function buildSet(changes) {
              const keys = Object.keys(changes);
              if (keys.length === 0) return { sql: '', params: [] };
              return {
                sql: 'SET ' + keys.map((k) => k + ' = ?').join(', '),
                params: keys.map((k) => changes[k]),
              };
            }
          `,
          hint: 'Like buildConditions but joined with ", " and prefixed SET.',
          why: 'Same derive-everything-from-keys pattern with a different separator — SET lists are comma-joined where WHERE conditions are AND-joined. The empty guard lets callers detect "nothing to update" and skip the statement entirely.',
        },
        {
          slug: 'build-update',
          fn: 'buildUpdate',
          desc: 'takes a (trusted) table, a changes object, and an id; returns the full UPDATE: `buildUpdate("tasks", { status: "done" }, 7)` → `{ sql: "UPDATE tasks SET status = ? WHERE id = ?", params: ["done", 7] }`. The id is always the **last** param.',
          cases: [
            { args: ['tasks', { status: 'done' }, 7], expect: { sql: 'UPDATE tasks SET status = ? WHERE id = ?', params: ['done', 7] } },
            { args: ['tasks', { title: 'X', priority: 1 }, 2], expect: { sql: 'UPDATE tasks SET title = ?, priority = ? WHERE id = ?', params: ['X', 1, 2] } },
            { args: ["tasks",{"status":"done"},13], expect: {"sql":"UPDATE tasks SET status = ? WHERE id = ?","params":["done",13]}, label: 'another input' },
          ],
          sol: code`
            export function buildUpdate(table, changes, id) {
              const keys = Object.keys(changes);
              return {
                sql: 'UPDATE ' + table + ' SET ' + keys.map((k) => k + ' = ?').join(', ') + ' WHERE id = ?',
                params: [...keys.map((k) => changes[k]), id],
              };
            }
          `,
          hint: 'SET params first, then push the id — it must line up with the final ? in the WHERE.',
          hint2: "sql: 'UPDATE ' + table + ' SET ' + keys.map((k) => k + ' = ?').join(', ') + ' WHERE id = ?', params: [...keys.map((k) => changes[k]), id]",
          why: 'Placeholders bind in textual order, so params must be [set values…, id] — exactly the order the ?s appear. Appending the id last is the whole function; getting it wrong would quietly update the wrong row, which is why this builder earns a unit test.',
        },
        {
          slug: 'build-delete',
          fn: 'buildDelete',
          desc: 'takes a (trusted) table and a filters object, returning a DELETE with a WHERE built like `buildWhere`. **Safety rule:** for an empty filters object, return `{ sql: "DELETE FROM <table> WHERE 1 = 0", params: [] }` — a builder should refuse to generate an unscoped mass delete.',
          cases: [
            { args: ['tasks', { status: 'done' }], expect: { sql: 'DELETE FROM tasks WHERE status = ?', params: ['done'] } },
            { args: ['tasks', { status: 'done', priority: 0 }], expect: { sql: 'DELETE FROM tasks WHERE status = ? AND priority = ?', params: ['done', 0] } },
            { args: ['tasks', {}], expect: { sql: 'DELETE FROM tasks WHERE 1 = 0', params: [] } },
          ],
          sol: code`
            export function buildDelete(table, filters) {
              const keys = Object.keys(filters);
              if (keys.length === 0) return { sql: 'DELETE FROM ' + table + ' WHERE 1 = 0', params: [] };
              return {
                sql: 'DELETE FROM ' + table + ' WHERE ' + keys.map((k) => k + ' = ?').join(' AND '),
                params: keys.map((k) => filters[k]),
              };
            }
          `,
          nudge: "An empty filter must never delete everything; it should delete nothing.",
          hint: 'Same WHERE assembly as before, but the empty case emits an impossible condition instead of no condition.',
          why: "An empty filter on SELECT means 'everything' — fine. On DELETE it means catastrophe, so this builder makes the degenerate case inert (`WHERE 1 = 0` deletes nothing) and forces callers who truly want a full wipe to write that statement explicitly, by hand, on purpose.",
        },
        {
          slug: 'is-safe-identifier',
          fn: 'isSafeIdentifier',
          desc: 'returns `true` only if the string is a safe bare SQL identifier: starts with a letter or underscore, then letters, digits or underscores (regex `^[A-Za-z_][A-Za-z0-9_]*$`).',
          cases: [
            { args: ['created_at'], expect: true },
            { args: ['_private'], expect: true },
            { args: ['1col'], expect: false },
            { args: ['name; DROP TABLE users'], expect: false },
            { args: [''], expect: false },
          ],
          sol: "export function isSafeIdentifier(name) {\n  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);\n}",
          hint: 'One regex with ^ and $ anchors does it.',
          hint2: "return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);",
          why: 'A strict shape check is the backstop for identifier positions when a fixed whitelist is impractical (say, user-defined report columns). The anchors are load-bearing: without ^ and $, "name; DROP TABLE users" contains a valid identifier and would pass.',
        },
        {
          slug: 'quote-ident',
          fn: 'quoteIdent',
          desc: 'double-quotes an identifier for SQL, doubling any embedded double quotes: `quoteIdent("order")` → `"\\"order\\""` (so reserved words become usable as column names).',
          cases: [
            { args: ['order'], expect: '"order"' },
            { args: ['weird"name'], expect: '"weird""name"' },
            { args: ['plain'], expect: '"plain"' },
          ],
          sol: 'export function quoteIdent(name) {\n  return \'"\' + String(name).replaceAll(\'"\', \'""\') + \'"\';\n}',
          hint: "Wrap in double quotes; an inner double quote is escaped by doubling it: \" → \"\".",
          hint2: "return '\"' + String(name).replaceAll('\"', '\"\"') + '\"';",
          why: 'Standard SQL quotes identifiers with double quotes and escapes an embedded quote by doubling it — the mirror image of the single-quote rule for strings. Quoting also lets reserved words like `order` serve as column names. Belt-and-suspenders: validate with isSafeIdentifier *and* quote.',
        },
        {
          slug: 'pick-allowed',
          fn: 'pickAllowed',
          desc: 'takes an object and an array of allowed keys; returns a new object containing only the allowed keys that were present. `pickAllowed({ status: "todo", admin: true }, ["status", "priority"])` → `{ status: "todo" }`.',
          cases: [
            { args: [{ status: 'todo', admin: true }, ['status', 'priority']], expect: { status: 'todo' } },
            { args: [{ a: 1, b: 2 }, ['b']], expect: { b: 2 } },
            { args: [{ a: 1 }, []], expect: {} },
          ],
          sol: code`
            export function pickAllowed(obj, allowed) {
              const out = {};
              for (const key of allowed) {
                if (key in obj) out[key] = obj[key];
              }
              return out;
            }
          `,
          hint: 'Iterate the ALLOWED list, not the object — copy only what is both allowed and present.',
          hint2: "const out = {}; for (const key of allowed) if (key in obj) out[key] = obj[key]; return out;",
          why: 'This is the filter whitelist for buildWhere: req.query goes in, only known columns come out, and the hostile `admin` key never reaches the SQL text. Iterating the allowed list (not the input) means unknown keys are not even inspected.',
        },
        {
          slug: 'count-placeholders',
          fn: 'countPlaceholders',
          desc: 'counts the `?` characters in a SQL string: `countPlaceholders("a = ? AND b = ?")` → 2.',
          cases: [
            { args: ['a = ? AND b = ?'], expect: 2 },
            { args: ['SELECT 1'], expect: 0 },
            { args: ['IN (?, ?, ?)'], expect: 3 },
          ],
          sol: "export function countPlaceholders(sql) {\n  return sql.split('?').length - 1;\n}",
          hint: "Splitting on a character yields one more piece than there are occurrences.",
          hint2: "return sql.split('?').length - 1;",
          why: 'A one-liner that enables a priceless sanity check: `countPlaceholders(sql) === params.length` asserted before every execution catches builder bugs at the door instead of as a cryptic bind error in production. (A full SQL tokenizer would also skip ?s inside literals — overkill here.)',
        },
        {
          slug: 'join-clauses',
          fn: 'joinClauses',
          desc: 'takes an array of clause strings, drops the empty ones, and joins the rest with single spaces: `joinClauses(["SELECT * FROM t", "", "ORDER BY id"])` → `"SELECT * FROM t ORDER BY id"`.',
          cases: [
            { args: [['SELECT * FROM t', '', 'ORDER BY id']], expect: 'SELECT * FROM t ORDER BY id' },
            { args: [['SELECT 1', 'WHERE a = ?', 'LIMIT ?']], expect: 'SELECT 1 WHERE a = ? LIMIT ?' },
            { args: [['', '']], expect: '' },
          ],
          sol: "export function joinClauses(parts) {\n  return parts.filter((p) => p !== '').join(' ');\n}",
          hint: 'filter out empty strings, then join with a space.',
          hint2: "return parts.filter((p) => p !== '').join(' ');",
          why: 'Builders that return "" for absent clauses (buildWhere with no filters) need an assembler that tolerates the gaps — filter-then-join produces clean SQL with no double spaces or dangling keywords either way.',
        },
        {
          slug: 'merge-built',
          fn: 'mergeBuilt',
          desc: 'takes an array of `{ sql, params }` pieces and merges them: sql joined with spaces (skipping empty sqls), params concatenated in the same order. `mergeBuilt([{ sql: "WHERE a = ?", params: [1] }, { sql: "LIMIT ?", params: [10] }])` → `{ sql: "WHERE a = ? LIMIT ?", params: [1, 10] }`.',
          cases: [
            { args: [[{ sql: 'WHERE a = ?', params: [1] }, { sql: 'LIMIT ?', params: [10] }]], expect: { sql: 'WHERE a = ? LIMIT ?', params: [1, 10] } },
            { args: [[{ sql: '', params: [] }, { sql: 'ORDER BY id', params: [] }]], expect: { sql: 'ORDER BY id', params: [] } },
            { args: [[]], expect: { sql: '', params: [] } },
          ],
          sol: code`
            export function mergeBuilt(pieces) {
              return {
                sql: pieces.map((p) => p.sql).filter((s) => s !== '').join(' '),
                params: pieces.flatMap((p) => p.params),
              };
            }
          `,
          hint: 'Join the non-empty sqls; flatMap the params arrays.',
          hint2: "return { sql: pieces.map((p) => p.sql).filter(Boolean).join(' '), params: pieces.flatMap((p) => p.params) };",
          why: 'Because each piece carries its own params, concatenating pieces in SQL order automatically concatenates params in bind order — the arity and ordering guarantees survive composition. This is the combinator that turns small builders into whole queries.',
        },
        {
          slug: 'page-meta',
          fn: 'pageMeta',
          desc: 'takes totalRows, page (1-based), and pageSize; returns `{ pageCount, hasPrev, hasNext }`. pageCount is `ceil(total / size)` but at least 1. `pageMeta(45, 2, 10)` → `{ pageCount: 5, hasPrev: true, hasNext: true }`.',
          cases: [
            { args: [45, 2, 10], expect: { pageCount: 5, hasPrev: true, hasNext: true } },
            { args: [45, 5, 10], expect: { pageCount: 5, hasPrev: true, hasNext: false } },
            { args: [0, 1, 10], expect: { pageCount: 1, hasPrev: false, hasNext: false } },
            { args: [10, 1, 10], expect: { pageCount: 1, hasPrev: false, hasNext: false } },
          ],
          sol: code`
            export function pageMeta(totalRows, page, pageSize) {
              const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
              return {
                pageCount,
                hasPrev: page > 1,
                hasNext: page < pageCount,
              };
            }
          `,
          nudge: "Even zero rows has one page; next and previous depend on where page sits between 1 and pageCount.",
          hint: 'Math.ceil for the page count, clamped to a minimum of 1; compare page against 1 and pageCount.',
          why: 'The companion math to LIMIT/OFFSET: the API returns these three fields next to the rows so the UI can render pagination without guessing. The Math.max(1, …) keeps an empty table at "page 1 of 1" rather than a nonsensical page 0.',
        },
        {
          slug: 'build-count',
          fn: 'buildCount',
          desc: 'takes a (trusted) table and a filters object; returns the matching count query reusing the WHERE pattern: `buildCount("tasks", { status: "todo" })` → `{ sql: "SELECT COUNT(*) AS n FROM tasks WHERE status = ?", params: ["todo"] }`. Empty filters → no WHERE clause.',
          cases: [
            { args: ['tasks', { status: 'todo' }], expect: { sql: 'SELECT COUNT(*) AS n FROM tasks WHERE status = ?', params: ['todo'] } },
            { args: ['tasks', {}], expect: { sql: 'SELECT COUNT(*) AS n FROM tasks', params: [] } },
            { args: ['users', { country: 'UK', age: 41 }], expect: { sql: 'SELECT COUNT(*) AS n FROM users WHERE country = ? AND age = ?', params: ['UK', 41] } },
          ],
          sol: code`
            export function buildCount(table, filters) {
              const keys = Object.keys(filters);
              const base = 'SELECT COUNT(*) AS n FROM ' + table;
              if (keys.length === 0) return { sql: base, params: [] };
              return {
                sql: base + ' WHERE ' + keys.map((k) => k + ' = ?').join(' AND '),
                params: keys.map((k) => filters[k]),
              };
            }
          `,
          nudge: "The count query has the same WHERE as the list query, so build it the same way.",
          hint: 'Same WHERE assembly as buildWhere, glued to a COUNT(*) SELECT.',
          why: 'Every paginated endpoint runs this twin query: identical filters, COUNT instead of columns, feeding pageMeta. Sharing the WHERE-building logic between the row query and the count query guarantees the two can never disagree about what "matching" means.',
        },
        {
          slug: 'compact-filters',
          fn: 'compactFilters',
          desc: 'returns a new object with all `null` and `undefined` values removed (but keeping legitimate falsy values like `0`, `""`, and `false`). `compactFilters({ status: "todo", priority: null })` → `{ status: "todo" }`.',
          cases: [
            { args: [{ status: 'todo', priority: null }], expect: { status: 'todo' } },
            { args: [{ priority: 0, done: false }], expect: { priority: 0, done: false } },
            { args: [{}], expect: {} },
          ],
          sol: code`
            export function compactFilters(obj) {
              const out = {};
              for (const key of Object.keys(obj)) {
                if (obj[key] !== null && obj[key] !== undefined) out[key] = obj[key];
              }
              return out;
            }
          `,
          hint: 'Check !== null and !== undefined explicitly — a truthiness check would wrongly drop 0 and false.',
          hint2: "for (const key of Object.keys(obj)) if (obj[key] !== null && obj[key] !== undefined) out[key] = obj[key];",
          why: 'Query-string parsing produces objects full of undefineds for absent filters; feeding those to buildWhere would generate `priority = ?` bound to NULL, which matches nothing (remember: NULL needs IS NULL). Stripping only null/undefined — not all falsy values — keeps priority=0 a real, working filter.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'challenge-build-task-query',
      title: 'Challenge: a real query, run against a real database',
      prompt: `Export \`buildTaskQuery(filters, page, pageSize)\` returning \`{ sql, params }\` for a complete, safe listing query:

- base: \`SELECT id, title, status, priority FROM tasks\`
- a WHERE clause built from the filters object (\`col = ?\` joined with \` AND \`; no WHERE when empty)
- then \`ORDER BY id\`
- then \`LIMIT ? OFFSET ?\` with the page clamped to at least 1 (offset = (page - 1) * pageSize)
- single spaces between clauses; **no user value may ever appear in the sql string** — the tests actually execute your query against a seeded SQLite database AND assert the sql text contains no quoted literals.

Example: \`buildTaskQuery({ status: 'todo' }, 1, 2)\` → \`{ sql: "SELECT id, title, status, priority FROM tasks WHERE status = ? ORDER BY id LIMIT ? OFFSET ?", params: ['todo', 2, 0] }\`

${TASKS_MD}`,
      difficulty: 3,
      starter: code`
        export function buildTaskQuery(filters, page, pageSize) {
          // build { sql, params } — values go in params, never in the sql text
        }
      `,
      solution: code`
        export function buildTaskQuery(filters, page, pageSize) {
          const keys = Object.keys(filters);
          const parts = ['SELECT id, title, status, priority FROM tasks'];
          const params = [];
          if (keys.length > 0) {
            parts.push('WHERE ' + keys.map((k) => k + ' = ?').join(' AND '));
            params.push(...keys.map((k) => filters[k]));
          }
          parts.push('ORDER BY id');
          parts.push('LIMIT ? OFFSET ?');
          const p = Math.max(1, page);
          params.push(pageSize, (p - 1) * pageSize);
          return { sql: parts.join(' '), params };
        }
      `,
      tests: [
        {
          name: 'shape: WHERE + pagination, values only in params',
          code: `
assert.equal(typeof mod.buildTaskQuery, 'function', 'export buildTaskQuery');
const q = mod.buildTaskQuery({ status: 'todo' }, 1, 2);
assert.deepStrictEqual(q, {
  sql: 'SELECT id, title, status, priority FROM tasks WHERE status = ? ORDER BY id LIMIT ? OFFSET ?',
  params: ['todo', 2, 0],
});
assert.ok(!q.sql.includes("'"), 'no quoted literals may appear in the sql text');
`,
        },
        {
          name: 'it actually runs: page 1 of todo tasks',
          code: `
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(TASKS_SEED)});
const q = mod.buildTaskQuery({ status: 'todo' }, 1, 2);
const rows = db.prepare(q.sql).all(...q.params).map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [
  { id: 3, title: 'Add tests', status: 'todo', priority: 1 },
  { id: 4, title: 'Deploy', status: 'todo', priority: 2 },
]);
`,
        },
        {
          name: 'page 2 continues where page 1 stopped',
          code: `
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(TASKS_SEED)});
const q = mod.buildTaskQuery({ status: 'todo' }, 2, 2);
const rows = db.prepare(q.sql).all(...q.params).map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [
  { id: 5, title: 'Write docs', status: 'todo', priority: 0 },
]);
`,
        },
        {
          name: 'no filters and a clamped page still produce valid SQL',
          code: `
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(TASKS_SEED)});
const q = mod.buildTaskQuery({}, 0, 3);
const rows = db.prepare(q.sql).all(...q.params).map((r) => ({ ...r }));
assert.deepStrictEqual(rows.map((r) => r.id), [1, 2, 3]);
`,
        },
        {
          name: 'two filters combine with AND',
          code: `
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(TASKS_SEED)});
const q = mod.buildTaskQuery({ status: 'todo', priority: 2 }, 1, 10);
const rows = db.prepare(q.sql).all(...q.params).map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [ { id: 4, title: 'Deploy', status: 'todo', priority: 2 } ]);
`,
        },
      ],
      hints: [
        'Assemble clause strings in an array and push params alongside as you go — join with single spaces at the end.',
        'Clamp the page (Math.max(1, page)) before computing the offset.',
        'Check the exact example in the prompt — your sql string must match that shape character for character.',
      ],
      explanation:
        'The whole module in one function: filters become a parameterized WHERE, pagination becomes LIMIT ? OFFSET ? with clamped math, and the sql/params pair is built in lockstep so arity can never drift. The tests close the loop by executing your built query against a real SQLite database — the proof that a string you assembled in JavaScript is also correct SQL.',
    }),
    writtenEx({
      slug: 'review-schema-change',
      title: 'Checkpoint: review a schema migration',
      format: 'pr-review',
      prompt: code`
        PR #88, "Link orders to customers", adds one migration file and one query. Current production schema (SQLite, and the app always runs \`PRAGMA foreign_keys = ON\`):

        \`\`\`sql
        CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE);
        CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total_cents INTEGER NOT NULL CHECK (total_cents >= 0), placed_at TEXT NOT NULL);
        \`\`\`

        The migration runner executes each file with \`db.exec(sql)\` (no transaction) and then records the file name in a \`migrations\` ledger table. The currently deployed app version still reads \`orders.customer\`. \`orders\` has about 2 million rows. Two different customers can share a name.

        \`\`\`diff
        +++ b/migrations/0012_orders_customer_fk.sql
        +ALTER TABLE orders ADD COLUMN customer_id INTEGER REFERENCES customers(id);
        +UPDATE orders SET customer_id = (SELECT id FROM customers WHERE customers.name = orders.customer);
        +ALTER TABLE orders DROP COLUMN customer;
        +
        +-- tidy up customers while we are here
        +CREATE TABLE customers_new (id INTEGER PRIMARY KEY, name TEXT, email TEXT);
        +INSERT INTO customers_new (id, name, email) SELECT id, name, email FROM customers;
        +DROP TABLE customers;
        +ALTER TABLE customers_new RENAME TO customers;

        +++ b/src/orders/repo.js
        +export const recentOrdersFor = (db, customerId) =>
        +  db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY placed_at DESC LIMIT 20').all(customerId);
        \`\`\`

        **PR description:** "Ran it against a fresh empty database and it worked."

        Write the review: a merge recommendation, each blocking finding tied to a statement in the diff (with what actually happens to production data), a corrected rollout plan, and the checks or tests you would require.
      `,
      starter: 'Recommendation:\n\nFindings (statement → what happens):\n\nCorrected rollout:\n\nChecks / tests before merging:\n',
      solution: code`
        Request changes. Testing on an empty database hides every problem here, because all of them depend on existing rows.

        1. The backfill matches on name, which is not unique. When two customers are both called Sam, the subquery picks one of them, so orders get attributed to the wrong customer. Names with no matching customer get NULL without any error. Backfill on a real unique key (customer email, or a mapping table), then run SELECT COUNT(*) FROM orders WHERE customer_id IS NULL and stop if it is not 0. Only then make the column NOT NULL. In SQLite that requires a table rebuild.
        2. DROP COLUMN customer in the same release is destructive and breaks the running app, which still reads orders.customer. Use expand/contract: add and backfill customer_id, deploy code that writes both columns and reads customer_id, verify, and drop the old column in a later migration once nothing reads it. The drop also cannot be undone without a backup.
        3. The customers rebuild silently removes NOT NULL on name and email and UNIQUE on email, so duplicate or empty emails become possible. Copy the constraints exactly, or better, leave this "tidy up" out of the PR because it is unrelated.
        4. With foreign_keys = ON, DROP TABLE customers fails with "FOREIGN KEY constraint failed", because orders rows now reference it. The runner has no transaction, so the ADD COLUMN, UPDATE and DROP COLUMN are already applied, the ledger row is not written, and a retry fails with "duplicate column name: customer_id". Wrap the whole file in a transaction (SQLite supports transactional DDL). For a table rebuild, follow SQLite's documented procedure: foreign_keys OFF before the transaction, rebuild, PRAGMA foreign_key_check, commit, foreign_keys back ON.
        5. There is no index on orders(customer_id). recentOrdersFor scans 2 million rows for every call, and every delete or update of a customer's id scans orders to check the foreign key. Add CREATE INDEX orders_customer_placed ON orders(customer_id, placed_at), which also serves the ORDER BY. Also select explicit columns rather than *.

        Checks: run the migration on a production-sized copy that includes duplicate names and an orphan name; assert zero NULL customer_id values and correct attribution for the duplicate-name case; inject a failure midway and confirm the schema and ledger are unchanged and a rerun succeeds; check that EXPLAIN QUERY PLAN for recentOrdersFor uses the index; confirm customers still rejects a duplicate email.
      `,
      rubric: [
        { id: 'ambiguous-backfill', label: 'Explains that matching on the non-unique name misattributes orders and leaves unmatched rows NULL, and requires a unique key plus a zero-NULL check before enforcing NOT NULL.' },
        { id: 'expand-contract', label: 'Flags DROP COLUMN customer as destructive and incompatible with the deployed app version, and proposes an expand/contract rollout across separate releases.' },
        { id: 'constraint-loss', label: 'Notices that customers_new drops the NOT NULL and UNIQUE constraints on email/name, and asks to preserve them or remove the unrelated rebuild.' },
        { id: 'atomicity', label: 'Explains that the DROP TABLE fails under foreign_keys = ON and, without a transaction, leaves a half-applied schema with no ledger entry that cannot be rerun; requires a transaction and SQLite\'s rebuild procedure.' },
        { id: 'index', label: 'Requires an index on orders(customer_id), ideally (customer_id, placed_at), for the new query and for foreign-key checks, with a way to verify it is used.' },
        { id: 'evidence', label: 'Lists concrete pre-merge checks on realistic data (duplicates, orphans, injected failure and rerun) and gives an explicit request-changes recommendation.' },
      ],
      hints: [
        'Run the migration in your head against rows that already exist: two customers named Sam, and an order for a name with no customer.',
        'What is the state of the database if statement 6 fails, given the runner has no transaction?',
        'Compare the constraints on customers_new with the original customers table.',
      ],
      explanation:
        'Schema reviews are about existing data and the time while a migration is running. The checkpoint pulls together the course\'s constraint lessons: a constraint dropped during a rebuild is lost without warning, a backfill is only as good as the key it joins on, and a missing index turns a foreign key into a full table scan. On top of that are the operational rules: keep each migration atomic, and never remove something the running code still uses in the same release. You can check these claims yourself with node:sqlite: the DROP TABLE really does fail with a foreign key error once orders reference customers.',
    }),
  ]
);
