import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, DB, SEED_MD, q, J } from './_da.mjs';

const M = 'query-builders';

// ---------- Lesson 1: fluent, immutable builders ----------

const SEL_SQL = 'SELECT id, title FROM posts WHERE status = ? AND views > ? ORDER BY views DESC LIMIT ?';
const SEL_ROWS = q(SEL_SQL, ['published', 100, 2]);
const FEED_SQL = "SELECT id, title FROM posts WHERE author_id = ? AND status = 'published' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT ?";
const FP = (where, params, limit = 10) => q('SELECT id, title FROM posts WHERE deleted_at IS NULL' + where + ' ORDER BY id LIMIT ?', [...params, limit]);

const builderCore = lesson('builder-core', 'Fluent, immutable query builders', `
## Why a builder

In **SQL & Data** you wrote helper functions that return \`{ sql, params }\` pieces. A **query builder** packages those pieces behind a fluent API:

\`\`\`js
const { sql, params } = select('posts', ['id', 'title'])
  .where('status', '=', 'published')
  .orderBy('views', 'desc')
  .limit(10)
  .toSQL();
// sql:    SELECT id, title FROM posts WHERE status = ? ORDER BY views DESC LIMIT ?
// params: ['published', 10]
\`\`\`

Two rules make a builder safe:

1. **Values are always parameters.** \`where\` stores the value in \`params\` and writes a \`?\` into the SQL.
2. **Everything that is not a value is checked.** Table and column names must match an identifier pattern or, better, an allowlist. Operators come from a fixed set. Sort direction is exactly \`ASC\` or \`DESC\`. Placeholders cannot stand in for identifiers, so these checks are the only defense for that part of the query.

## Immutability

Each method returns a **new** builder and leaves the old one alone. That lets you build a base query once and branch from it:

### Worked example: branching safely

\`\`\`js
function make(state) {
  return {
    where(col, op, value) {
      return make({ ...state, wheres: [...state.wheres, { sql: col + ' ' + op + ' ?', value }] });
    },
    toSQL() {
      const where = state.wheres.length ? ' WHERE ' + state.wheres.map((w) => w.sql).join(' AND ') : '';
      return { sql: 'SELECT * FROM ' + state.table + where, params: state.wheres.map((w) => w.value) };
    },
  };
}
const mine = make({ table: 'posts', wheres: [] }).where('author_id', '=', 1);
const drafts = mine.where('status', '=', 'draft');
const live = mine.where('status', '=', 'published');
\`\`\`

\`make\` closes over a state object. \`where\` copies the state with one more condition and wraps it in a new builder. \`mine\`, \`drafts\`, and \`live\` each hold their own state, so \`live\` never picks up the draft filter.

### Common mistakes

- Pushing into a shared array and returning \`this\`. Every branch then sees every other branch's conditions.
- Checking the column but not the direction: \`ORDER BY title \${dir}\` lets \`dir\` carry SQL.
- Using a placeholder for a column name (\`ORDER BY ?\`). SQLite sorts by the constant string, so the order silently does nothing.
- Forgetting that \`= NULL\` is never true in SQL. Equality with \`null\` must become \`IS NULL\`.

## The SQL a builder emits still needs an index

A builder makes queries safe, not fast. A list query such as \`WHERE author_id = ? AND status = ? ORDER BY created_at DESC LIMIT 20\` reads every row of \`posts\` unless an index matches it, so check the plan of the SQL your layer actually emits:

\`\`\`js
const { sql, params } = feedQuery(authorId).toSQL();
db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...params).map((r) => r.detail);
// before: [ 'SCAN posts', 'USE TEMP B-TREE FOR ORDER BY' ]
db.exec('CREATE INDEX IF NOT EXISTS posts_author_status_created ON posts (author_id, status, created_at)');
// after:  [ 'SEARCH posts USING INDEX posts_author_status_created (author_id=? AND status=?)' ]
\`\`\`

The index lists the equality columns first and the sort column last, so SQLite jumps to one author's published posts and reads them already in order. Two rules for the SQL you generate: wrapping an indexed column in a function (\`date(created_at) = ?\`, \`lower(email) = ?\`) hides it from an ordinary index, so compare the bare column against a computed range instead; and a migration that adds an index should use \`IF NOT EXISTS\` so it can run twice.
`, [
  quiz({
    slug: 'quiz-why-immutable',
    prompt: 'A builder\'s `where()` pushes onto its own array and returns `this`. You write `const base = select("posts").where("author_id", "=", 1); const a = base.where("status", "=", "draft"); const b = base.where("status", "=", "published");`. What SQL does `b.toSQL()` produce?',
    options: [
      'All three conditions, so it can never match a row',
      'author_id and the published condition only, since drafts was a copy',
      'Only the published condition',
      'It throws because `base` was already used',
    ],
    answer: 0,
    hints: ['`a`, `b`, and `base` are all the same object.'],
    explanation: 'Returning `this` means every variable points at one builder, and each `where` adds to the same array. `status = draft AND status = published` matches nothing. Returning a new builder per call is what makes branching from a base query safe.',
  }),
  outputEx({
    slug: 'output-shared-builder',
    title: 'The leaking base query',
    code: code`
      function query(table) {
        const state = { table, wheres: [] };
        return {
          where(sql) { state.wheres.push(sql); return this; },
          toSQL() { return 'SELECT * FROM ' + state.table + ' WHERE ' + state.wheres.join(' AND '); },
        };
      }
      const posts = query('posts').where('deleted_at IS NULL');
      const drafts = posts.where("status = 'draft'");
      const live = posts.where("status = 'published'");
      console.log(drafts.toSQL());
      console.log(live === drafts);
    `,
    hints: ['How many `state` objects exist?'],
    explanation: 'There is only one `state` and one builder object. By the time `drafts.toSQL()` runs, both status conditions have been pushed, and `live` is the very same object as `drafts`.',
  }),
  stepsEx({
    slug: 'worked-build-select',
    title: 'Tracing a builder chain',
    prompt: 'Trace `select("posts", ["id", "title"]).where("status", "=", "published").where("views", ">", 100).limit(5).toSQL()`.',
    steps: [
      { text: '`select` validates the table and both columns against the identifier pattern and returns a builder with state `{ table: "posts", columns: ["id","title"], wheres: [], limit: null }`.',
        question: 'What does the first `where` add to the state?', options: ['`{ sql: "status = ?", value: "published" }`', '`{ sql: "status = \'published\'" }`', 'Nothing until toSQL runs and reads the arguments'], answer: 0 },
      { text: 'The value is kept separately and the SQL gets a placeholder. The second `where` adds `{ sql: "views > ?", value: 100 }`. Each call returned a new builder.',
        question: 'How does `limit(5)` appear in the final SQL?', options: ['`LIMIT ?` with 5 appended to params', '`LIMIT 5` written into the SQL', 'It is applied in JavaScript after the query'], answer: 0 },
      { text: 'Treat the limit like any value: `LIMIT ?`, and push 5 **after** the where values, because placeholders bind left to right.',
        question: 'What is the final params array?', options: ['`["published", 100, 5]`', '`[5, "published", 100]`', '`["published", 100]`'], answer: 0 },
      { text: 'Result: `{ sql: "SELECT id, title FROM posts WHERE status = ? AND views > ? LIMIT ?", params: ["published", 100, 5] }`. The parameter order follows the order of the `?` marks in the SQL text.' },
    ],
    hints: ['Placeholders are filled strictly left to right.'],
    explanation: 'A builder is just state plus a compiler. Keeping values out of the SQL text, and emitting params in the same order as the placeholders, is all that `toSQL` has to get right.',
  }),
  codeEx({
    slug: 'compile-condition',
    title: 'Compile one condition',
    prompt: 'Export `compileCondition(col, op, value)` returning `{ sql, params }`.\n\n' +
      '- `col` must match `/^[A-Za-z_][A-Za-z0-9_]*(\\.[A-Za-z_][A-Za-z0-9_]*)?$/` (a column, optionally `alias.column`), else throw.\n' +
      '- `op` must be one of `=`, `!=`, `<`, `<=`, `>`, `>=`, `LIKE`, else throw.\n' +
      '- Normally return `{ sql: col + " " + op + " ?", params: [value] }`.\n' +
      '- When `value` is `null`: `=` becomes `col IS NULL` and `!=` becomes `col IS NOT NULL`, both with no params. Any other operator with `null` throws.',
    starter: S('compileCondition(col, op, value)'),
    solution: code`
      const COL = /^[A-Za-z_][A-Za-z0-9_]*(\\.[A-Za-z_][A-Za-z0-9_]*)?$/;
      const OPS = new Set(['=', '!=', '<', '<=', '>', '>=', 'LIKE']);

      export function compileCondition(col, op, value) {
        if (typeof col !== 'string' || !COL.test(col)) throw new Error('bad column: ' + col);
        if (!OPS.has(op)) throw new Error('bad operator: ' + op);
        if (value === null) {
          if (op === '=') return { sql: col + ' IS NULL', params: [] };
          if (op === '!=') return { sql: col + ' IS NOT NULL', params: [] };
          throw new Error('cannot compare null with ' + op);
        }
        return { sql: col + ' ' + op + ' ?', params: [value] };
      }
    `,
    tests: [
      t('values become parameters', `${has('compileCondition')}
        assert.deepStrictEqual(mod.compileCondition('status', '=', 'draft'), { sql: 'status = ?', params: ['draft'] });
        assert.deepStrictEqual(mod.compileCondition('p.views', '>=', 100), { sql: 'p.views >= ?', params: [100] });
        assert.deepStrictEqual(mod.compileCondition('title', 'LIKE', "%o'brien%"), { sql: 'title LIKE ?', params: ["%o'brien%"] });`),
      t('null becomes IS NULL / IS NOT NULL', `${has('compileCondition')}
        assert.deepStrictEqual(mod.compileCondition('deleted_at', '=', null), { sql: 'deleted_at IS NULL', params: [] });
        assert.deepStrictEqual(mod.compileCondition('deleted_at', '!=', null), { sql: 'deleted_at IS NOT NULL', params: [] });
        assert.throws(() => mod.compileCondition('views', '>', null));`),
      t('bad identifiers and operators throw', `${has('compileCondition')}
        for (const [c, o] of [['title OR 1=1 --', '='], ['1abc', '='], ['a.b.c', '='], ['title', '= 1 OR 1 ='], ['title', 'IN'], ['title', 'like']])
          assert.throws(() => mod.compileCondition(c, o, 'x'), undefined, c + ' ' + o);`),
    ],
    hints: ['Check the column and operator before anything else.', 'Handle `value === null` before the normal case.', 'Use a `Set` for the operator allowlist.'],
    explanation: 'Columns and operators cannot be parameters, so they are validated against a pattern and a fixed set. `col = NULL` is never true in SQL (NULL compares as unknown), which is why the builder rewrites null equality to `IS NULL`.',
    skills: ['injection-defense'],
  }),
  codeEx({
    slug: 'select-builder',
    title: 'An immutable select builder',
    prompt: 'Export `select(table, columns = [])` that returns an **immutable** builder (each method returns a new builder; the old one is unchanged):\n\n' +
      '- `where(col, op, value)`: op in `=`, `!=`, `<`, `<=`, `>`, `>=`, `LIKE`.\n' +
      '- `orderBy(col, dir = "ASC")`: `dir` is case-insensitive `asc`/`desc`, emitted uppercase. Multiple calls append.\n' +
      '- `limit(n)`: `n` must be an integer of at least 1.\n' +
      '- `toSQL()`: `{ sql, params }` in the form `SELECT id, title FROM posts WHERE a = ? AND b > ? ORDER BY views DESC, id ASC LIMIT ?`. No columns means `*`. Omit empty clauses.\n\n' +
      'Every table and column name must match `/^[A-Za-z_][A-Za-z0-9_]*$/`. Throw an `Error` on any invalid identifier, operator, direction, or limit.',
    starter: S('select(table, columns = [])'),
    solution: code`
      const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
      const OPS = new Set(['=', '!=', '<', '<=', '>', '>=', 'LIKE']);
      const ident = (name) => {
        if (typeof name !== 'string' || !IDENT.test(name)) throw new Error('bad identifier: ' + name);
        return name;
      };

      function make(state) {
        return {
          where(col, op, value) {
            ident(col);
            if (!OPS.has(op)) throw new Error('bad operator: ' + op);
            return make({ ...state, wheres: [...state.wheres, { sql: col + ' ' + op + ' ?', value }] });
          },
          orderBy(col, dir = 'ASC') {
            ident(col);
            const d = String(dir).toUpperCase();
            if (d !== 'ASC' && d !== 'DESC') throw new Error('bad direction: ' + dir);
            return make({ ...state, orders: [...state.orders, col + ' ' + d] });
          },
          limit(n) {
            if (!Number.isInteger(n) || n < 1) throw new Error('bad limit: ' + n);
            return make({ ...state, limit: n });
          },
          toSQL() {
            let sql = 'SELECT ' + (state.columns.length ? state.columns.join(', ') : '*') + ' FROM ' + state.table;
            const params = state.wheres.map((w) => w.value);
            if (state.wheres.length) sql += ' WHERE ' + state.wheres.map((w) => w.sql).join(' AND ');
            if (state.orders.length) sql += ' ORDER BY ' + state.orders.join(', ');
            if (state.limit !== null) { sql += ' LIMIT ?'; params.push(state.limit); }
            return { sql, params };
          },
        };
      }

      export function select(table, columns = []) {
        ident(table);
        columns.forEach(ident);
        return make({ table, columns: [...columns], wheres: [], orders: [], limit: null });
      }
    `,
    tests: [
      t('compiles a full query that runs on SQLite', `${has('select')}${DB}
        const built = mod.select('posts', ['id', 'title']).where('status', '=', 'published').where('views', '>', 100).orderBy('views', 'desc').limit(2).toSQL();
        assert.deepStrictEqual(built, { sql: ${J(SEL_SQL)}, params: ['published', 100, 2] });
        assert.deepStrictEqual(db.prepare(built.sql).all(...built.params).map(plain), ${J(SEL_ROWS)});
        assert.deepStrictEqual(mod.select('users').toSQL(), { sql: 'SELECT * FROM users', params: [] });
        assert.equal(mod.select('posts').orderBy('views', 'DESC').orderBy('id').toSQL().sql, 'SELECT * FROM posts ORDER BY views DESC, id ASC');`),
      t('every method returns a new builder', `${has('select')}
        const base = mod.select('posts', ['id']).where('author_id', '=', 1);
        const a = base.where('status', '=', 'draft');
        const b = base.where('status', '=', 'published').limit(3);
        assert.deepStrictEqual(base.toSQL(), { sql: 'SELECT id FROM posts WHERE author_id = ?', params: [1] });
        assert.deepStrictEqual(a.toSQL(), { sql: 'SELECT id FROM posts WHERE author_id = ? AND status = ?', params: [1, 'draft'] });
        assert.deepStrictEqual(b.toSQL(), { sql: 'SELECT id FROM posts WHERE author_id = ? AND status = ? LIMIT ?', params: [1, 'published', 3] });`),
      t('rejects anything that is not a checked identifier or value', `${has('select')}
        assert.throws(() => mod.select('posts; DROP TABLE posts'));
        assert.throws(() => mod.select('posts', ['id', 'title FROM users --']));
        const b = mod.select('posts');
        assert.throws(() => b.where('title OR 1', '=', 'x'));
        assert.throws(() => b.where('title', '= 1 OR 1 =', 'x'));
        assert.throws(() => b.orderBy('views', 'DESC; DROP TABLE posts'));
        assert.throws(() => b.limit(0));
        assert.throws(() => b.limit('5'));`),
    ],
    hints: ['Write a `make(state)` function that returns the builder, and have each method call `make` with a copied state.', 'Collect where values in order, then push the limit value last.', 'Validate in the methods so a bad call fails immediately, not at `toSQL()`.'],
    explanation: 'Copying state on every call (`{ ...state, wheres: [...state.wheres, next] }`) is what makes branching safe. Values only ever reach SQL as `?`, and everything else passes an allowlist or pattern. Validating eagerly gives a stack trace pointing at the bad call.',
    skills: ['immutability', 'injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-to-sql',
    title: 'Assemble toSQL',
    prompt: 'Arrange the lines into a `toSQL()` method. Clauses must appear in SQL order, and the limit value must be the last parameter.',
    lines: [
      'toSQL() {',
      "  let sql = 'SELECT ' + this.cols.join(', ') + ' FROM ' + this.table;",
      '  const params = this.wheres.map((w) => w.value);',
      "  if (this.wheres.length) sql += ' WHERE ' + this.wheres.map((w) => w.sql).join(' AND ');",
      "  if (this.order) sql += ' ORDER BY ' + this.order;",
      "  if (this.lim !== null) { sql += ' LIMIT ?'; params.push(this.lim); }",
      '  return { sql, params };',
      '}',
    ],
    distractors: ["  if (this.order) sql += ' ORDER BY ?';"],
    hints: ['SQL order: SELECT, FROM, WHERE, ORDER BY, LIMIT.', 'Can a placeholder stand for a column name?'],
    explanation: 'SQL requires WHERE before ORDER BY before LIMIT, and the params array must follow the same left-to-right order. `ORDER BY ?` binds a constant string, so every row ties and the sort silently does nothing.',
    skills: ['injection-defense'],
  }),
  spotEx({
    slug: 'spot-order-direction',
    title: 'The sort parameter',
    prompt: 'A security scan sends `GET /posts?sort=title&dir=ASC,(SELECT 1/0)` and the query runs with the injected expression. `sort` values outside the allowlist are rejected correctly. Click the buggy line.',
    code: code`
      const SORTABLE = new Set(['title', 'views', 'created_at']);

      function orderClause(query) {
        const col = SORTABLE.has(query.sort) ? query.sort : 'id';
        const dir = query.dir || 'ASC';
        return ' ORDER BY ' + col + ' ' + dir;
      }`,
    bugLines: [5],
    hints: ['Two values reach the SQL text. Only one is checked.'],
    explanation: 'Line 5 passes any `dir` string through, so it lands in the SQL verbatim on line 6. Directions need an allowlist too: `const dir = String(query.dir).toUpperCase() === "DESC" ? "DESC" : "ASC";`. The text is built on line 6, but the missing check is on line 5.',
    skills: ['debugging', 'injection-defense'],
  }),
  fillEx({
    slug: 'fill-operator-check',
    title: 'Complete the where() method',
    prompt: 'Complete `where` so the operator is checked against the allowlist and the value travels as a parameter.',
    template: "const OPS = new Set(['=', '<', '>', 'LIKE']);\nif (!OPS.___(op)) throw new Error('bad operator');\nreturn { sql: col + ' ' + op + ' ___', params: [___] };",
    blanks: [['has'], ['?'], ['value']],
    hints: ['Which `Set` method tests membership?'],
    explanation: '`Set#has` checks the operator against a fixed list. The SQL gets a `?` and the value goes into `params`, so no input value ever becomes SQL text.',
    skills: ['injection-defense'],
  }),
  codeEx({
    slug: 'compile-filters',
    title: 'URL filters to SQL',
    prompt: 'Query strings arrive as strings. Export `compileFilters(query, schema)` that turns them into `{ sql, params }`. `schema` maps public filter names to rules, for example:\n\n' +
      '```js\n{ status: { column: "status", op: "=" },\n  author: { column: "author_id", op: "=", type: "int" },\n  minViews: { column: "views", op: ">=", type: "int" },\n  q: { column: "title", op: "LIKE", type: "contains" } }\n```\n\n' +
      'Rules: emit conditions in **schema** key order, joined with ` AND `, prefixed with `WHERE ` (or return `sql: ""` when none apply). Skip keys missing from `query` or equal to `""`; ignore query keys not in the schema. `type: "int"` values must match `/^-?\\d+$/` and become numbers, otherwise throw `Error("invalid <key>")`. `type: "contains"` wraps the value as `%value%` after escaping `!`, `%`, and `_` with `!`, and adds ` ESCAPE \'!\'` after its `?`.',
    starter: S('compileFilters(query, schema)'),
    solution: code`
      export function compileFilters(query, schema) {
        const parts = [];
        const params = [];
        for (const [key, rule] of Object.entries(schema)) {
          const raw = query[key];
          if (raw === undefined || raw === '') continue;
          let value = raw;
          let suffix = '';
          if (rule.type === 'int') {
            if (!/^-?\\d+$/.test(String(raw))) throw new Error('invalid ' + key);
            value = Number(raw);
          } else if (rule.type === 'contains') {
            value = '%' + String(raw).replace(/[!%_]/g, (c) => '!' + c) + '%';
            suffix = " ESCAPE '!'";
          }
          parts.push(rule.column + ' ' + rule.op + ' ?' + suffix);
          params.push(value);
        }
        return { sql: parts.length ? 'WHERE ' + parts.join(' AND ') : '', params };
      }
    `,
    tests: [
      t('compiles in schema order with types', `${has('compileFilters')}
        const schema = { status: { column: 'status', op: '=' }, author: { column: 'author_id', op: '=', type: 'int' }, minViews: { column: 'views', op: '>=', type: 'int' }, q: { column: 'title', op: 'LIKE', type: 'contains' } };
        const got = mod.compileFilters({ q: '50%_off!', extra: 'ignored', author: '', minViews: '100', status: 'published' }, schema);
        assert.deepStrictEqual(got, { sql: "WHERE status = ? AND views >= ? AND title LIKE ? ESCAPE '!'", params: ['published', 100, '%50!%!_off!!%'] });
        assert.deepStrictEqual(mod.compileFilters({}, schema), { sql: '', params: [] });`),
      t('runs against SQLite and rejects bad integers', `${has('compileFilters')}${DB}
        const schema = { status: { column: 'status', op: '=' }, minViews: { column: 'views', op: '>=', type: 'int' }, q: { column: 'title', op: 'LIKE', type: 'contains' } };
        const f = mod.compileFilters({ q: 'en', status: 'published', minViews: '100' }, schema);
        assert.deepStrictEqual(db.prepare('SELECT id FROM posts ' + f.sql + ' ORDER BY id').all(...f.params).map(plain), ${J(q("SELECT id FROM posts WHERE status = ? AND views >= ? AND title LIKE ? ESCAPE '!' ORDER BY id", ['published', 100, '%en%']))});
        const pct = mod.compileFilters({ q: '%' }, schema);
        assert.deepStrictEqual(db.prepare('SELECT id FROM posts ' + pct.sql).all(...pct.params), [], 'a literal % matches nothing in these titles');
        assert.throws(() => mod.compileFilters({ minViews: '10 OR 1=1' }, schema), /invalid minViews/);
        assert.throws(() => mod.compileFilters({ minViews: '1.5' }, schema), /invalid minViews/);`),
      t('negative and zero ints; partial numbers rejected; ESCAPE always added', `${has('compileFilters')}
        const schema = { status: { column: 'status', op: '=' }, author: { column: 'author_id', op: '=', type: 'int' }, minViews: { column: 'views', op: '>=', type: 'int' }, q: { column: 'title', op: 'LIKE', type: 'contains' } };
        assert.deepStrictEqual(mod.compileFilters({ minViews: '-5', author: '0', status: 'draft' }, schema), { sql: 'WHERE status = ? AND author_id = ? AND views >= ?', params: ['draft', 0, -5] });
        assert.deepStrictEqual(mod.compileFilters({ q: 'plain' }, schema), { sql: "WHERE title LIKE ? ESCAPE '!'", params: ['%plain%'] });
        assert.throws(() => mod.compileFilters({ author: '12abc' }, schema), /invalid author/);`),
    ],
    hints: ['Loop over `Object.entries(schema)`, not over the query.', "Escape with `replace(/[!%_]/g, (c) => '!' + c)`: the escape character itself must be escaped too."],
    explanation: 'The schema is an allowlist: public names map to real columns and operators chosen by you, so a URL can only supply values. Escaping LIKE wildcards makes `%` in a search box mean a literal percent sign, and strict integer parsing rejects `"10 OR 1=1"` instead of letting `Number()` or SQLite coerce it.',
    skills: ['crud-validation', 'injection-defense'],
  }),
  codeEx({
    slug: 'find-posts',
    title: 'findPosts with optional filters',
    prompt: SEED_MD + '\n\nExport `findPosts(db, { status, authorId, minViews, limit = 10 } = {})` returning `[{ id, title }]` (plain objects). Always exclude soft-deleted posts (`deleted_at IS NULL`). Add `status = ?`, `author_id = ?`, and `views >= ?` only for filters that are not `undefined`. Order by `id` and apply `LIMIT ?`.',
    starter: S('findPosts(db, { status, authorId, minViews, limit = 10 } = {})'),
    solution: code`
      export function findPosts(db, { status, authorId, minViews, limit = 10 } = {}) {
        const where = ['deleted_at IS NULL'];
        const params = [];
        if (status !== undefined) { where.push('status = ?'); params.push(status); }
        if (authorId !== undefined) { where.push('author_id = ?'); params.push(authorId); }
        if (minViews !== undefined) { where.push('views >= ?'); params.push(minViews); }
        const sql = 'SELECT id, title FROM posts WHERE ' + where.join(' AND ') + ' ORDER BY id LIMIT ?';
        return db.prepare(sql).all(...params, limit).map((r) => ({ id: r.id, title: r.title }));
      }
    `,
    tests: [
      t('filters combine', `${has('findPosts')}${DB}
        assert.deepStrictEqual(mod.findPosts(db), ${J(FP('', []))});
        assert.deepStrictEqual(mod.findPosts(db, { status: 'published' }), ${J(FP(' AND status = ?', ['published']))});
        assert.deepStrictEqual(mod.findPosts(db, { authorId: 1, minViews: 0 }), ${J(FP(' AND author_id = ? AND views >= ?', [1, 0]))});
        assert.deepStrictEqual(mod.findPosts(db, { status: 'published', limit: 1 }), ${J(FP(' AND status = ?', ['published'], 1))});`),
      t('soft-deleted posts never appear, and values cannot inject', `${has('findPosts')}${DB}
        assert.ok(!mod.findPosts(db, { authorId: 3 }).length, 'post 5 is soft-deleted');
        assert.deepStrictEqual(mod.findPosts(db, { status: "published' OR '1'='1" }), []);`),
      t('an empty status and a zero limit are real values', `${has('findPosts')}${DB}
        assert.deepStrictEqual(mod.findPosts(db, { status: '' }), []);
        assert.deepStrictEqual(mod.findPosts(db, { limit: 0 }), []);
        assert.deepStrictEqual(mod.findPosts(db, { authorId: 2, status: 'draft' }), ${J(FP(' AND status = ? AND author_id = ?', ['draft', 2]))});`),
    ],
    hints: ['Start the conditions array with the soft-delete filter so the WHERE is never empty.', 'Push each param in the same order as its condition, and the limit last.'],
    explanation: 'Starting from a fixed condition keeps the code simple and guarantees the soft-delete rule is never forgotten. Note the check is `!== undefined`, so `minViews: 0` still filters; a truthiness check would silently drop it.',
    skills: ['injection-defense', 'crud-validation'],
  }),
  codeEx({
    slug: 'add-feed-index',
    title: 'A migration that indexes the feed query',
    prompt: SEED_MD + `\n\nThe author page runs this query, generated by the builder:\n\n\`\`\`sql\n${FEED_SQL}\n\`\`\`\n\nExport \`addFeedIndex(db)\`, a migration step that creates exactly ONE index on \`posts\` (run it with \`db.exec\`) so that \`EXPLAIN QUERY PLAN\` for the feed query:\n\n- is a \`SEARCH posts USING INDEX\` (or \`USING COVERING INDEX\`) on \`author_id=?\`;\n- has no \`SCAN\` and no \`USE TEMP B-TREE FOR ORDER BY\`.\n\nMigrations get re-run, so calling \`addFeedIndex\` twice must not throw or create a second index. The query must return the same rows as before.`,
    starter: S('addFeedIndex(db)'),
    solution: code`
      export function addFeedIndex(db) {
        db.exec('CREATE INDEX IF NOT EXISTS posts_author_status_created ON posts (author_id, status, created_at)');
      }
    `,
    tests: [
      t('the feed query searches the index on author_id and needs no sort', `${has('addFeedIndex')}${DB}
        mod.addFeedIndex(db);
        const p = db.prepare('EXPLAIN QUERY PLAN ' + ${J(FEED_SQL)}).all(1, 20).map((r) => r.detail).join(' | ');
        assert.ok(/SEARCH posts USING (COVERING )?INDEX/.test(p) && p.includes('author_id=?') && !p.includes('SCAN'), 'expected an index SEARCH on author_id=?, got: ' + p);
        assert.ok(!p.includes('TEMP B-TREE'), 'SQLite still sorts the rows itself: put created_at after the equality columns, got: ' + p);`),
      t('edge: running the migration twice is safe and leaves one index', `${has('addFeedIndex')}${DB}
        mod.addFeedIndex(db);
        mod.addFeedIndex(db);
        const n = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND tbl_name = 'posts' AND name NOT LIKE 'sqlite_%'").get().n;
        assert.equal(n, 1, 'create exactly one index, and make the statement safe to re-run with IF NOT EXISTS');`),
      t('the feed returns the same rows', `${has('addFeedIndex')}${DB}
        mod.addFeedIndex(db);
        const feed = (a) => db.prepare(${J(FEED_SQL)}).all(a, 20).map((r) => r.id);
        assert.deepStrictEqual([feed(1), feed(2), feed(4)], ${J([1, 2, 4].map((a) => q(FEED_SQL, [a, 20]).map((r) => r.id)))});`),
    ],
    hints: ['List the equality columns of the WHERE first, then the ORDER BY column.', '`CREATE INDEX IF NOT EXISTS name ON posts (...)` makes the migration re-runnable.'],
    explanation: 'An index on `(author_id, status, created_at)` lets SQLite jump to one author\'s published rows and read them already in time order, so the LIMIT stops after 20 entries; `(author_id, created_at)` also works and filters status per row. An index on `author_id` alone still leaves a sort, and one on `created_at` alone walks the whole index. `IF NOT EXISTS` matters because migration runners and deploy scripts retry, and a second run must be a no-op.',
    skills: ['indexing'],
  }),
  codeEx({
    slug: 'fix-date-function-query',
    title: 'Fix the query that hides its column from the index',
    prompt: SEED_MD + `\n\nThe "posts created on a day" endpoint is slow. There is an index on \`posts (created_at)\`, but the current query wraps the column in a function, so SQLite cannot search the index:\n\n\`\`\`js\ndb.prepare("SELECT id, title FROM posts WHERE date(created_at) = ? AND deleted_at IS NULL ORDER BY created_at, id").all(day);\n\`\`\`\n\nExport \`postsCreatedOn(db, day)\` (\`day\` is \`'YYYY-MM-DD'\`, UTC) that returns the same result, \`[{ id, title }]\` plain objects for live posts created that day ordered by \`created_at, id\`, using a RANGE on the bare column: \`created_at >= ?\` (the day) \`AND created_at < ?\` (the next day). Compute the next day in JavaScript so month ends work (\`'2026-01-31'\` is followed by \`'2026-02-01'\`). \`created_at\` values are ISO strings like \`'2026-05-20T12:00:00Z'\`, so string comparison is chronological.`,
    starter: code`
      export function postsCreatedOn(db, day) {
        // slow: date(created_at) cannot use the index on created_at. Rewrite as a range.
        return db.prepare('SELECT id, title FROM posts WHERE date(created_at) = ? AND deleted_at IS NULL ORDER BY created_at, id')
          .all(day).map((r) => ({ id: r.id, title: r.title }));
      }
    `,
    solution: code`
      export function postsCreatedOn(db, day) {
        const next = new Date(Date.parse(day + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
        return db.prepare('SELECT id, title FROM posts WHERE created_at >= ? AND created_at < ? AND deleted_at IS NULL ORDER BY created_at, id')
          .all(day, next).map((r) => ({ id: r.id, title: r.title }));
      }
    `,
    tests: [
      t('the query the function runs searches the created_at index', `${has('postsCreatedOn')}${DB}
        db.exec('CREATE INDEX posts_created ON posts (created_at)');
        const seen = [];
        const watched = { prepare(sql) { const st = db.prepare(sql); const rec = (m) => (...a) => { seen.push({ sql, a }); return st[m](...a); }; return { all: rec('all'), get: rec('get'), iterate: rec('iterate'), run: rec('run') }; } };
        mod.postsCreatedOn(watched, '2026-05-20');
        assert.ok(seen.length >= 1, 'run the query through db.prepare(...).all(...)');
        for (const { sql, a } of seen) {
          const p = db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...a).map((r) => r.detail).join(' | ');
          assert.ok(p.includes('SEARCH posts USING INDEX posts_created') && !p.includes('SCAN posts'), 'a function around created_at (or LIKE on it) forces a full scan; compare the bare column with a range. Plan: ' + p);
        }`),
      t('edge: midnight belongs to its own day, not the day before', `${has('postsCreatedOn')}${DB}
        db.exec("INSERT INTO posts (id, author_id, title, created_at) VALUES (7, 1, 'Midnight Start', '2026-05-20T00:00:00Z'), (8, 1, 'Next Day', '2026-05-21T00:00:00Z')");
        assert.deepStrictEqual(mod.postsCreatedOn(db, '2026-05-20').map(plain), [{ id: 7, title: 'Midnight Start' }, { id: 6, title: 'Debugging Moths' }]);
        assert.deepStrictEqual(mod.postsCreatedOn(db, '2026-05-21').map(plain), [{ id: 8, title: 'Next Day' }]);`),
      t('edge: the last day of a month and soft-deleted posts', `${has('postsCreatedOn')}${DB}
        db.exec("INSERT INTO posts (id, author_id, title, created_at) VALUES (9, 2, 'Last Second', '2026-01-31T23:59:59Z'), (10, 2, 'February', '2026-02-01T00:00:00Z')");
        assert.deepStrictEqual(mod.postsCreatedOn(db, '2026-01-31').map((r) => r.id), [9]);
        assert.deepStrictEqual(mod.postsCreatedOn(db, '2026-02-01').map((r) => r.id), [10]);
        assert.deepStrictEqual(mod.postsCreatedOn(db, '2026-05-01'), [], 'post 5 is soft-deleted');`),
    ],
    hints: ['Keep `created_at` bare on one side of the comparison: `created_at >= ? AND created_at < ?`.', "Next day: `new Date(Date.parse(day + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10)`; the end is exclusive (`<`), so the next midnight is left out."],
    explanation: 'An index stores the column values in sorted order, so SQLite can search it for a range of `created_at` but not for `date(created_at)`, a value it would have to compute for every row. The half-open range `[day, next day)` selects exactly the same rows, including a post at 00:00:00 and excluding the next midnight. `LIKE \'2026-05-20%\'` and `substr(created_at, 1, 10)` look like range queries but are also computed per row, so they scan too.',
    skills: ['indexing', 'timestamps'],
  }),
  outputEx({
    slug: 'output-function-defeats-index',
    title: 'Which lookups can search an index?',
    code: code`
      process.removeAllListeners('warning');
      const { DatabaseSync } = await import('node:sqlite');
      const db = new DatabaseSync(':memory:');
      db.exec('CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL)');
      db.exec('CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT NOT NULL, created_at TEXT NOT NULL)');
      db.exec('CREATE INDEX posts_created ON posts (created_at)');
      const plan = (sql) => db.prepare('EXPLAIN QUERY PLAN ' + sql).all().map((r) => r.detail).join(' | ');
      console.log(plan("SELECT display_name FROM users WHERE email = 'ada@example.com'"));
      console.log(plan("SELECT display_name FROM users WHERE lower(email) = 'ada@example.com'"));
      console.log(plan("SELECT title FROM posts WHERE date(created_at) = '2026-05-20'"));
      console.log(plan("SELECT title FROM posts WHERE created_at >= '2026-05-20' AND created_at < '2026-05-21'"));
    `,
    difficulty: 2,
    hints: ['`UNIQUE` on a column creates an index named sqlite_autoindex_users_1.', 'An index holds the column values, not the results of functions applied to them.'],
    explanation: 'The UNIQUE constraint on email created an automatic index, so the plain equality is a SEARCH. `lower(email)` and `date(created_at)` are computed per row, so neither index helps and SQLite scans. The range on the bare `created_at` column searches the index. Fix such queries by comparing the bare column, or create an index on the exact expression the query uses.',
    skills: ['indexing'],
  }),
  codeEx({
    slug: 'query-builder-allowlist',
    title: 'Challenge: an allowlisted query builder',
    difficulty: 3,
    prompt: 'Export `createQuery(table, { columns })`. `columns` is the allowlist of selectable and filterable columns for that table. Return an **immutable** builder:\n\n' +
      '- `select(...cols)`: choose columns. Without it, `toSQL` lists **all allowlisted columns** explicitly (never `*`, so a new secret column cannot leak).\n' +
      '- `where(col, op, value)`: ops `=`, `!=`, `<`, `<=`, `>`, `>=`, `LIKE`. `null` with `=`/`!=` becomes `IS NULL`/`IS NOT NULL`; `null` with other ops throws.\n' +
      '- `orderBy(col, dir = "ASC")`, appendable, `dir` case-insensitive.\n' +
      '- `limit(n)` (integer >= 1) and `offset(n)` (integer >= 0). `toSQL` throws if an offset is set without a limit.\n' +
      '- `toSQL()`: `SELECT a, b FROM t WHERE x = ? AND y IS NULL ORDER BY a DESC LIMIT ? OFFSET ?` with params in placeholder order.\n\n' +
      'Every column used anywhere must be in `columns`; throw `Error("unknown column: <name>")` otherwise. The table name must match `/^[A-Za-z_][A-Za-z0-9_]*$/`.',
    starter: S('createQuery(table, { columns })'),
    solution: code`
      const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
      const OPS = new Set(['=', '!=', '<', '<=', '>', '>=', 'LIKE']);

      export function createQuery(table, { columns }) {
        if (!IDENT.test(table)) throw new Error('bad table: ' + table);
        const allowed = new Set(columns);
        const col = (c) => {
          if (!allowed.has(c)) throw new Error('unknown column: ' + c);
          return c;
        };
        const make = (s) => ({
          select: (...cols) => make({ ...s, cols: cols.map(col) }),
          where(c, op, value) {
            col(c);
            if (!OPS.has(op)) throw new Error('bad operator: ' + op);
            let w;
            if (value === null) {
              if (op === '=') w = { sql: c + ' IS NULL', params: [] };
              else if (op === '!=') w = { sql: c + ' IS NOT NULL', params: [] };
              else throw new Error('cannot compare null with ' + op);
            } else w = { sql: c + ' ' + op + ' ?', params: [value] };
            return make({ ...s, wheres: [...s.wheres, w] });
          },
          orderBy(c, dir = 'ASC') {
            col(c);
            const d = String(dir).toUpperCase();
            if (d !== 'ASC' && d !== 'DESC') throw new Error('bad direction: ' + dir);
            return make({ ...s, orders: [...s.orders, c + ' ' + d] });
          },
          limit(n) {
            if (!Number.isInteger(n) || n < 1) throw new Error('bad limit');
            return make({ ...s, limit: n });
          },
          offset(n) {
            if (!Number.isInteger(n) || n < 0) throw new Error('bad offset');
            return make({ ...s, offset: n });
          },
          toSQL() {
            if (s.offset !== null && s.limit === null) throw new Error('offset requires limit');
            let sql = 'SELECT ' + (s.cols ?? columns).join(', ') + ' FROM ' + table;
            const params = s.wheres.flatMap((w) => w.params);
            if (s.wheres.length) sql += ' WHERE ' + s.wheres.map((w) => w.sql).join(' AND ');
            if (s.orders.length) sql += ' ORDER BY ' + s.orders.join(', ');
            if (s.limit !== null) { sql += ' LIMIT ?'; params.push(s.limit); }
            if (s.offset !== null) { sql += ' OFFSET ?'; params.push(s.offset); }
            return { sql, params };
          },
        });
        return make({ cols: null, wheres: [], orders: [], limit: null, offset: null });
      }
    `,
    tests: [
      t('default select lists allowlisted columns', `${has('createQuery')}
        const users = mod.createQuery('users', { columns: ['id', 'email', 'display_name', 'deleted_at'] });
        assert.deepStrictEqual(users.toSQL(), { sql: 'SELECT id, email, display_name, deleted_at FROM users', params: [] });`),
      t('compiles and runs a paged, filtered query', `${has('createQuery')}${DB}
        const posts = mod.createQuery('posts', { columns: ['id', 'title', 'status', 'views', 'deleted_at'] });
        const live = posts.select('id', 'title').where('deleted_at', '=', null).where('status', '=', 'published');
        const page2 = live.orderBy('views', 'desc').orderBy('id').limit(2).offset(1);
        const built = page2.toSQL();
        assert.deepStrictEqual(built, { sql: 'SELECT id, title FROM posts WHERE deleted_at IS NULL AND status = ? ORDER BY views DESC, id ASC LIMIT ? OFFSET ?', params: ['published', 2, 1] });
        assert.deepStrictEqual(db.prepare(built.sql).all(...built.params).map(plain), ${J(q("SELECT id, title FROM posts WHERE deleted_at IS NULL AND status = ? ORDER BY views DESC, id ASC LIMIT ? OFFSET ?", ['published', 2, 1]))});
        assert.deepStrictEqual(live.toSQL(), { sql: 'SELECT id, title FROM posts WHERE deleted_at IS NULL AND status = ?', params: ['published'] }, 'branches stay independent');
        const trashed = posts.where('deleted_at', '!=', null).toSQL();
        assert.deepStrictEqual(db.prepare(trashed.sql).all(...trashed.params).map((r) => r.id), [5]);`),
      t('rejects unknown columns and bad clauses', `${has('createQuery')}
        const posts = mod.createQuery('posts', { columns: ['id', 'title'] });
        assert.throws(() => posts.select('id', 'author_id'), /unknown column: author_id/);
        assert.throws(() => posts.where('author_id', '=', 1), /unknown column/);
        assert.throws(() => posts.orderBy('views'), /unknown column/);
        assert.throws(() => posts.where('title', '>', null));
        assert.throws(() => posts.where('title', 'GLOB', 'x'));
        assert.throws(() => posts.orderBy('id', 'up'));
        assert.throws(() => posts.offset(5).toSQL(), /offset requires limit/);
        assert.throws(() => mod.createQuery('posts p; --', { columns: ['id'] }));`),
    ],
    hints: ['Reuse the `make(state)` pattern and store each where as `{ sql, params }` so null conditions carry no params.', 'One `col()` helper that checks the allowlist keeps every method honest.', 'Build params from wheres first, then push limit, then offset.'],
    explanation: 'An allowlist per table is stronger than an identifier regex: it blocks real-but-private columns, not just malformed names. Explicit column lists stop `SELECT *` from leaking columns added later. Storing each condition with its own params lets `IS NULL` coexist with parameterized conditions without breaking placeholder order.',
    skills: ['injection-defense', 'immutability'],
  }),
  codeEx({
    slug: 'update-builder',
    title: 'A guarded update builder',
    reviewOf: ref(M, 'builder-core', 'query-builder-allowlist'),
    prompt: 'Export `updateQuery(table, { columns })` returning an **immutable** builder for UPDATE statements:\n\n' +
      '- `set(col, value)`: add an assignment (later `set` calls for the same column replace the earlier value, keeping its position).\n' +
      '- `where(col, value)`: add an equality condition; `null` becomes `col IS NULL`.\n' +
      '- `all()`: explicitly allow an update with no `where`.\n' +
      '- `toSQL()`: `UPDATE posts SET status = ?, views = ? WHERE id = ? AND deleted_at IS NULL`. Throw if there are no assignments. Throw if there is no `where` and `all()` was not called (an accidental full-table update is the classic data-loss bug).\n\n' +
      'Every column must be in the `columns` allowlist (throw `Error("unknown column: <name>")`).',
    starter: S('updateQuery(table, { columns })'),
    solution: code`
      export function updateQuery(table, { columns }) {
        const allowed = new Set(columns);
        const col = (c) => {
          if (!allowed.has(c)) throw new Error('unknown column: ' + c);
          return c;
        };
        const make = (s) => ({
          set(c, value) {
            col(c);
            const sets = s.sets.some((x) => x.col === c) ? s.sets.map((x) => (x.col === c ? { col: c, value } : x)) : [...s.sets, { col: c, value }];
            return make({ ...s, sets });
          },
          where(c, value) {
            col(c);
            const w = value === null ? { sql: c + ' IS NULL', params: [] } : { sql: c + ' = ?', params: [value] };
            return make({ ...s, wheres: [...s.wheres, w] });
          },
          all: () => make({ ...s, all: true }),
          toSQL() {
            if (!s.sets.length) throw new Error('nothing to update');
            if (!s.wheres.length && !s.all) throw new Error('refusing to update every row without all()');
            let sql = 'UPDATE ' + table + ' SET ' + s.sets.map((x) => x.col + ' = ?').join(', ');
            const params = s.sets.map((x) => x.value);
            if (s.wheres.length) {
              sql += ' WHERE ' + s.wheres.map((w) => w.sql).join(' AND ');
              params.push(...s.wheres.flatMap((w) => w.params));
            }
            return { sql, params };
          },
        });
        return make({ sets: [], wheres: [], all: false });
      }
    `,
    tests: [
      t('compiles and runs', `${has('updateQuery')}${DB}
        const posts = mod.updateQuery('posts', { columns: ['id', 'status', 'views', 'deleted_at'] });
        const u = posts.set('status', 'archived').set('views', 0).set('status', 'published').where('id', 3).where('deleted_at', null).toSQL();
        assert.deepStrictEqual(u, { sql: 'UPDATE posts SET status = ?, views = ? WHERE id = ? AND deleted_at IS NULL', params: ['published', 0, 3] });
        assert.equal(db.prepare(u.sql).run(...u.params).changes, 1);
        assert.deepStrictEqual(plain(db.prepare('SELECT status, views FROM posts WHERE id = 3').get()), { status: 'published', views: 0 });`),
      t('guards against full-table and empty updates', `${has('updateQuery')}${DB}
        const posts = mod.updateQuery('posts', { columns: ['id', 'views'] });
        const base = posts.set('views', 1);
        assert.throws(() => base.toSQL());
        assert.throws(() => posts.where('id', 1).toSQL());
        const everything = base.all().toSQL();
        assert.deepStrictEqual(everything, { sql: 'UPDATE posts SET views = ?', params: [1] });
        assert.throws(() => base.toSQL(), undefined, 'all() must not modify the original builder');
        assert.throws(() => posts.set('title', 'x'), /unknown column: title/);
        assert.throws(() => posts.where('author_id', 1), /unknown column/);`),
      t('branches from one builder stay independent; zero is a value, not NULL', `${has('updateQuery')}
        const posts = mod.updateQuery('posts', { columns: ['id', 'status', 'views', 'author_id'] });
        const base = posts.set('views', 5);
        const a = base.where('id', 1);
        const b = base.set('status', 'draft').where('author_id', 2);
        assert.deepStrictEqual(b.toSQL(), { sql: 'UPDATE posts SET views = ?, status = ? WHERE author_id = ?', params: [5, 'draft', 2] });
        assert.deepStrictEqual(a.toSQL(), { sql: 'UPDATE posts SET views = ? WHERE id = ?', params: [5, 1] });
        assert.deepStrictEqual(base.where('views', 0).toSQL(), { sql: 'UPDATE posts SET views = ? WHERE views = ?', params: [5, 0] });`),
    ],
    hints: ['Keep `sets` and `wheres` as arrays in the state and copy them on every call.', 'Assignment params come before where params, matching the order of `?` marks.'],
    explanation: 'The same ideas as the select builder (immutable state, allowlisted columns, values as parameters) applied to writes, plus one guard that matters more for writes: an UPDATE without WHERE needs an explicit opt-in. Many teams add exactly this guard to their data layer after one bad night.',
    skills: ['injection-defense', 'immutability'],
  }),
]);

// ---------- Lesson 2: groups, joins, and writes ----------

const UPSERT_DDL = 'CREATE TABLE settings (user_id INTEGER NOT NULL, key TEXT NOT NULL, value TEXT, updated_at TEXT, PRIMARY KEY (user_id, key))';
const SEARCH = (where, params) => q('SELECT p.id FROM posts p WHERE p.deleted_at IS NULL' + where + ' ORDER BY p.id', params).map((r) => r.id);

const builderAdvanced = lesson('builder-advanced', 'Groups, joins, and writes', `
## AND binds tighter than OR

SQL evaluates \`AND\` before \`OR\`, just like \`*\` before \`+\`:

\`\`\`sql
WHERE status = 'draft' OR author_id = 1 AND views > 100
-- means: status = 'draft' OR (author_id = 1 AND views > 100)
\`\`\`

A builder that glues strings together will eventually produce the wrong grouping. The fix is to represent conditions as a **tree** and let the compiler add parentheses:

\`\`\`js
{ or: [
  ['status', '=', 'draft'],
  { and: [['author_id', '=', 1], ['views', '>', 100]] },
] }
\`\`\`

### Worked example: compiling a tree

\`\`\`js
function compile(node) {
  if (Array.isArray(node)) {                 // leaf: [col, op, value]
    const [col, op, value] = node;
    return { sql: col + ' ' + op + ' ?', params: [value] };
  }
  const [kind, kids] = node.and ? ['AND', node.and] : ['OR', node.or];
  const parts = kids.map((kid) => {
    const c = compile(kid);
    const group = !Array.isArray(kid) && (kid.and ?? kid.or)?.length > 1;
    return { sql: group ? '(' + c.sql + ')' : c.sql, params: c.params };
  });
  return { sql: parts.map((p) => p.sql).join(' ' + kind + ' '), params: parts.flatMap((p) => p.params) };
}
\`\`\`

A leaf becomes \`col op ?\`. A group compiles each child recursively and wraps any child that is itself a multi-part group in parentheses. Params are concatenated in child order, which is also placeholder order. The example tree compiles to \`status = ? OR (author_id = ? AND views > ?)\`.

## Joins and multi-row writes

Join clauses contain identifiers and \`ON\` conditions, so the builder takes them from a **relation registry** defined in code (\`author\` means \`LEFT JOIN users u ON u.id = p.author_id\`), never from input. Multi-row inserts compile to one statement: \`INSERT INTO t (a, b) VALUES (?, ?), (?, ?)\`.

### Common mistakes

- Appending a security condition to a user-built filter without parentheses: \`a OR b AND org_id = ?\` leaks rows from other tenants.
- Emitting \`IN ()\` or an empty \`WHERE\` for an empty group. Decide what empty means: an empty AND matches everything (\`1 = 1\`), an empty OR matches nothing (\`1 = 0\`).
- Building a multi-row insert from rows with different keys, so values land in the wrong columns.
`, [
  quiz({
    slug: 'quiz-precedence',
    prompt: 'Which rows does `WHERE status = \'draft\' OR author_id = 1 AND views > 100` return?',
    options: [
      'All drafts, plus posts by author 1 with more than 100 views',
      'Drafts or posts by author 1, but only those with more than 100 views',
      'Only drafts by author 1 with more than 100 views',
      'It is a syntax error without parentheses',
    ],
    answer: 0,
    hints: ['AND is evaluated first, like multiplication.'],
    explanation: 'The query parses as `status = \'draft\' OR (author_id = 1 AND views > 100)`. To get the second reading you must write `(status = \'draft\' OR author_id = 1) AND views > 100`, which is why builders add parentheses around groups.',
  }),
  stepsEx({
    slug: 'worked-compile-tree',
    title: 'Compiling a condition tree',
    prompt: 'Compile `{ and: [{ or: [["status","=","draft"], ["status","=","review"]] }, ["author_id","=",7]] }`.',
    steps: [
      { text: 'The root is an AND with two children. Compile the first child: an OR of two leaves gives `status = ? OR status = ?` with params `["draft", "review"]`.',
        question: 'The OR child has two parts and sits inside an AND. How is it emitted?', options: ['`(status = ? OR status = ?)`', '`status = ? OR status = ?`', '`NOT (status = ? OR status = ?)`'], answer: 0 },
      { text: 'Multi-part groups inside another group get parentheses, so the OR keeps its meaning. The second child is a leaf: `author_id = ?` with params `[7]`.',
        question: 'What are the final params?', options: ['`["draft", "review", 7]`', '`[7, "draft", "review"]`', '`["draft", 7, "review"]`'], answer: 0 },
      { text: 'Params concatenate in child order: `["draft", "review", 7]`. Final SQL: `(status = ? OR status = ?) AND author_id = ?`.',
        question: 'Without the parentheses, which rows would match?', options: ['Every draft, plus review posts by author 7', 'Draft or review posts, but only those written by author 7', 'No rows'], answer: 0 },
      { text: 'Without parentheses, `status = ? OR status = ? AND author_id = ?` means `draft OR (review AND author 7)`, so drafts by every author leak through. The tree plus automatic parentheses makes that bug impossible to write.' },
    ],
    hints: ['AND binds tighter than OR.'],
    explanation: 'Representing conditions as data and compiling recursively removes the whole class of precedence bugs. Parameters are collected in exactly the order their placeholders appear.',
  }),
  fnEx({
    slug: 'compile-expr',
    title: 'Compile a condition tree',
    prompt: 'Export `compileExpr(node)` returning `{ sql, params }`. Nodes are:\n\n' +
      '- a leaf `[col, op, value]` → `col op ?` with params `[value]`;\n' +
      '- `{ and: [...] }` / `{ or: [...] }` → children joined with ` AND ` / ` OR `. Wrap a child in parentheses when it is itself an `and`/`or` with **two or more** children. A group with exactly one child compiles to that child. An empty `and` is `1 = 1`; an empty `or` is `1 = 0`;\n' +
      '- `{ not: node }` → `NOT (` + inner sql + `)`.\n\n' +
      'Params follow placeholder order. (Identifier checks are not required here.)',
    fn: 'compileExpr',
    cases: [
      { args: [['status', '=', 'draft']], expect: { sql: 'status = ?', params: ['draft'] } },
      { args: [{ and: [['status', '=', 'published'], ['views', '>', 100]] }], expect: { sql: 'status = ? AND views > ?', params: ['published', 100] } },
      { args: [{ or: [['status', '=', 'draft'], { and: [['author_id', '=', 1], ['views', '>=', 100]] }] }], expect: { sql: 'status = ? OR (author_id = ? AND views >= ?)', params: ['draft', 1, 100] } },
      { args: [{ and: [{ or: [['a', '=', 1], ['b', '=', 2]] }, ['c', '<', 3]] }], expect: { sql: '(a = ? OR b = ?) AND c < ?', params: [1, 2, 3] } },
      { args: [{ not: { or: [['a', '=', 1], ['b', '=', 2]] } }], expect: { sql: 'NOT (a = ? OR b = ?)', params: [1, 2] } },
      { args: [{ and: [{ or: [['a', '=', 1]] }, { not: ['b', '=', 2] }] }], expect: { sql: 'a = ? AND NOT (b = ?)', params: [1, 2] } },
      { args: [{ and: [] }], expect: { sql: '1 = 1', params: [] } },
      { args: [{ or: [] }], expect: { sql: '1 = 0', params: [] } },
    ],
    starter: S('compileExpr(node)'),
    solution: code`
      const isGroup = (n) => !Array.isArray(n) && (n.and ?? n.or ?? []).length > 1;

      export function compileExpr(node) {
        if (Array.isArray(node)) {
          const [col, op, value] = node;
          return { sql: col + ' ' + op + ' ?', params: [value] };
        }
        if (node.not) {
          const inner = compileExpr(node.not);
          return { sql: 'NOT (' + inner.sql + ')', params: inner.params };
        }
        const kind = node.and ? 'AND' : 'OR';
        const kids = node.and ?? node.or;
        if (kids.length === 0) return { sql: kind === 'AND' ? '1 = 1' : '1 = 0', params: [] };
        const parts = kids.map((kid) => {
          const c = compileExpr(kid);
          return { sql: isGroup(kid) ? '(' + c.sql + ')' : c.sql, params: c.params };
        });
        return { sql: parts.map((p) => p.sql).join(' ' + kind + ' '), params: parts.flatMap((p) => p.params) };
      }
    `,
    hints: ['Handle the three node kinds separately: array, `not`, and `and`/`or`.', 'Decide on parentheses from the child node, not from the compiled SQL text.', 'Use `flatMap` to concatenate child params in order.'],
    explanation: 'The recursion mirrors the tree. Parentheses are added exactly where a nested multi-part group could otherwise be re-associated by SQL precedence, and params are collected depth-first, left to right, which is the order of the `?` marks.',
    skills: ['recursion', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-tenant-precedence',
    title: 'Cross-tenant search results',
    prompt: 'A customer searches with the filter `status = draft OR status = review` (compiled by the app into `{ sql: "status = ? OR status = ?", params: [...] }`) and sees **draft documents from other organizations**. Click the buggy line.',
    code: code`
      function searchSql(userFilter, orgId) {
        const parts = [];
        const params = [];
        if (userFilter) { parts.push(userFilter.sql); params.push(...userFilter.params); }
        parts.push('org_id = ?');
        params.push(orgId);
        return { sql: 'SELECT * FROM docs WHERE ' + parts.join(' AND '), params };
      }`,
    bugLines: [4],
    hints: ['Write out the final WHERE clause and apply AND-before-OR.'],
    explanation: 'Line 4 inserts the user filter without parentheses, producing `status = ? OR status = ? AND org_id = ?`, which means `draft OR (review AND my org)`. Every draft in the database matches. Wrapping it as `"(" + userFilter.sql + ")"` keeps the tenant condition applied to the whole filter.',
    skills: ['debugging', 'authorization'],
  }),
  codeEx({
    slug: 'insert-many',
    title: 'One statement, many rows',
    prompt: 'Export `insertMany(table, rows)` returning `{ sql, params }` for a single multi-row insert, or `null` when `rows` is empty. Columns come from the first row\'s keys, in order: `INSERT INTO posts (title, author_id) VALUES (?, ?), (?, ?)`. Every row must have exactly the same set of keys (in any order); params follow the column order. Throw if key sets differ, or if the table or any column fails `/^[A-Za-z_][A-Za-z0-9_]*$/`.',
    starter: S('insertMany(table, rows)'),
    solution: code`
      const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

      export function insertMany(table, rows) {
        if (rows.length === 0) return null;
        const cols = Object.keys(rows[0]);
        for (const name of [table, ...cols]) if (!IDENT.test(name)) throw new Error('bad identifier: ' + name);
        const key = (r) => Object.keys(r).sort().join(',');
        const expected = key(rows[0]);
        for (const r of rows) if (key(r) !== expected) throw new Error('rows have different columns');
        const tuple = '(' + cols.map(() => '?').join(', ') + ')';
        const sql = 'INSERT INTO ' + table + ' (' + cols.join(', ') + ') VALUES ' + rows.map(() => tuple).join(', ');
        return { sql, params: rows.flatMap((r) => cols.map((c) => r[c])) };
      }
    `,
    tests: [
      t('compiles and runs', `${has('insertMany')}${DB}
        const rows = [
          { author_id: 2, title: 'Nanoseconds', created_at: '2026-07-01T00:00:00Z' },
          { title: "COBOL's Legacy", created_at: '2026-07-02T00:00:00Z', author_id: 2 },
        ];
        const built = mod.insertMany('posts', rows);
        assert.deepStrictEqual(built, { sql: 'INSERT INTO posts (author_id, title, created_at) VALUES (?, ?, ?), (?, ?, ?)', params: [2, 'Nanoseconds', '2026-07-01T00:00:00Z', 2, "COBOL's Legacy", '2026-07-02T00:00:00Z'] });
        assert.equal(db.prepare(built.sql).run(...built.params).changes, 2);
        assert.deepStrictEqual(db.prepare('SELECT title FROM posts WHERE id > 6 ORDER BY id').all().map((r) => r.title), ['Nanoseconds', "COBOL's Legacy"]);`),
      t('empty, mismatched, and unsafe input', `${has('insertMany')}
        assert.strictEqual(mod.insertMany('posts', []), null);
        assert.throws(() => mod.insertMany('posts', [{ a: 1, b: 2 }, { a: 1 }]));
        assert.throws(() => mod.insertMany('posts', [{ a: 1 }, { a: 1, c: 3 }]));
        assert.throws(() => mod.insertMany('posts', [{ 'title) VALUES (1); --': 'x' }]));
        assert.throws(() => mod.insertMany('posts p', [{ a: 1 }]));`),
      t('first row sets the column order; nulls stay; identifiers are checked', `${has('insertMany')}
        assert.deepStrictEqual(mod.insertMany('t', [{ b: null, a: 1 }]), { sql: 'INSERT INTO t (b, a) VALUES (?, ?)', params: [null, 1] });
        assert.deepStrictEqual(mod.insertMany('t', [{ a: 1, b: 2 }, { b: 3, a: 4 }]).params, [1, 2, 4, 3]);
        assert.deepStrictEqual(mod.insertMany('_t', [{ _x: 1 }]), { sql: 'INSERT INTO _t (_x) VALUES (?)', params: [1] });
        assert.throws(() => mod.insertMany('t', [{ '1a': 1 }]));`),
    ],
    hints: ['Compare sorted key lists to check that every row has the same columns.', 'Build one `(?, ?, ...)` tuple and repeat it once per row.', 'Map each row through the **column list** so params line up even when key order differs.'],
    explanation: 'One multi-row statement is far faster than N single inserts and is atomic on its own. Reading values through the column list, not `Object.values(row)`, is what keeps a row with a different key order from writing titles into the author column.',
    skills: ['injection-defense', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-join',
    title: 'Assemble a join query',
    prompt: 'Arrange the lines into a function that returns posts with their author names for one status.',
    lines: [
      'function postsWithAuthors(db, status) {',
      "  const sql = 'SELECT p.id, p.title, u.display_name AS author' +",
      "    ' FROM posts p JOIN users u ON u.id = p.author_id' +",
      "    ' WHERE p.status = ? ORDER BY p.id';",
      '  return db.prepare(sql).all(status).map((r) => ({ ...r }));',
      '}',
    ],
    distractors: ["    ' WHERE p.status = ' + status + ' ORDER BY p.id';"],
    hints: ['SQL clause order: SELECT, FROM ... JOIN, WHERE, ORDER BY.'],
    explanation: 'The string pieces must follow SQL clause order, and the status travels as the `?` parameter in `all(status)`. The distractor splices the value into the SQL, which is both a syntax error for unquoted text and an injection hole.',
    skills: ['sql-joins', 'injection-defense'],
  }),
  codeEx({
    slug: 'compile-joins',
    title: 'Joins from a relation registry',
    prompt: 'Export `compileJoins(includes, relations)` that returns the JOIN clauses for the requested relation names as one string. `relations` is defined in code, e.g. `{ author: { table: "users", alias: "u", on: "u.id = p.author_id" }, comments: { table: "comments", alias: "c", on: "c.post_id = p.id", type: "INNER" } }`. Each clause is `<TYPE> JOIN <table> <alias> ON <on>` where type defaults to `LEFT`. Clauses are joined with a single space, in the order names first appear; repeated names are included once. Unknown names throw `Error("unknown relation: <name>")`. No includes returns `""`.',
    starter: S('compileJoins(includes, relations)'),
    solution: code`
      export function compileJoins(includes, relations) {
        const out = [];
        for (const name of new Set(includes)) {
          if (!Object.hasOwn(relations, name)) throw new Error('unknown relation: ' + name);
          const r = relations[name];
          out.push((r.type ?? 'LEFT') + ' JOIN ' + r.table + ' ' + r.alias + ' ON ' + r.on);
        }
        return out.join(' ');
      }
    `,
    tests: [
      t('builds clauses from the registry', `${has('compileJoins')}${DB}
        const rel = { author: { table: 'users', alias: 'u', on: 'u.id = p.author_id' }, comments: { table: 'comments', alias: 'c', on: 'c.post_id = p.id', type: 'INNER' } };
        assert.equal(mod.compileJoins([], rel), '');
        assert.equal(mod.compileJoins(['author', 'comments', 'author'], rel), 'LEFT JOIN users u ON u.id = p.author_id INNER JOIN comments c ON c.post_id = p.id');
        const sql = 'SELECT p.id, u.display_name FROM posts p ' + mod.compileJoins(['author'], rel) + ' WHERE p.id = ?';
        assert.deepStrictEqual(plain(db.prepare(sql).get(2)), { id: 2, display_name: 'Grace Hopper' });`),
      t('unknown names throw', `${has('compileJoins')}
        const rel = { author: { table: 'users', alias: 'u', on: 'u.id = p.author_id' } };
        assert.throws(() => mod.compileJoins(['author', 'users u ON 1=1 --'], rel), /unknown relation/);
        assert.throws(() => mod.compileJoins(['constructor'], rel), /unknown relation/);`),
      t('order follows the includes, not the registry', `${has('compileJoins')}
        const rel = { a: { table: 't1', alias: 'x', on: 'x.id = p.a' }, b: { table: 't2', alias: 'y', on: 'y.id = p.b', type: 'INNER' } };
        assert.equal(mod.compileJoins(['b', 'a', 'b'], rel), 'INNER JOIN t2 y ON y.id = p.b LEFT JOIN t1 x ON x.id = p.a');
        assert.equal(mod.compileJoins(['a'], rel), 'LEFT JOIN t1 x ON x.id = p.a');`),
    ],
    hints: ['A `Set` keeps first-appearance order and drops repeats.', 'Use `Object.hasOwn` so names like `constructor` are not found on the prototype.'],
    explanation: 'Clients pick relation **names**; the SQL for each join lives in code. That is how ORMs implement `include: ["author"]` safely: the request chooses among prepared options and never writes join conditions itself.',
    skills: ['sql-joins', 'injection-defense'],
  }),
  codeEx({
    slug: 'search-posts-json',
    title: 'Search with LIKE and JSON tags',
    prompt: SEED_MD + '\n\nExport `searchPosts(db, { q, tag, status } = {})` returning the matching post **ids** sorted ascending. Always exclude soft-deleted posts. Optional filters (skip when `undefined` or `""`):\n\n' +
      '- `q`: title contains the text, case-insensitively: `title LIKE ? ESCAPE \'!\'` with `!`, `%`, `_` escaped by `!`.\n' +
      '- `tag`: the JSON `tags` array contains the tag: `EXISTS (SELECT 1 FROM json_each(p.tags) WHERE json_each.value = ?)`.\n' +
      '- `status`: exact match.',
    starter: S('searchPosts(db, { q, tag, status } = {})'),
    solution: code`
      export function searchPosts(db, { q, tag, status } = {}) {
        const where = ['p.deleted_at IS NULL'];
        const params = [];
        const given = (v) => v !== undefined && v !== '';
        if (given(q)) {
          where.push("p.title LIKE ? ESCAPE '!'");
          params.push('%' + String(q).replace(/[!%_]/g, (c) => '!' + c) + '%');
        }
        if (given(tag)) {
          where.push('EXISTS (SELECT 1 FROM json_each(p.tags) WHERE json_each.value = ?)');
          params.push(tag);
        }
        if (given(status)) {
          where.push('p.status = ?');
          params.push(status);
        }
        const sql = 'SELECT p.id FROM posts p WHERE ' + where.join(' AND ') + ' ORDER BY p.id';
        return db.prepare(sql).all(...params).map((r) => r.id);
      }
    `,
    tests: [
      t('tag and status filters', `${has('searchPosts')}${DB}
        assert.deepStrictEqual(mod.searchPosts(db, { tag: 'history' }), ${J(SEARCH(' AND EXISTS (SELECT 1 FROM json_each(p.tags) WHERE json_each.value = ?)', ['history']))});
        assert.deepStrictEqual(mod.searchPosts(db, { tag: 'history', status: 'published' }), ${J(SEARCH(' AND EXISTS (SELECT 1 FROM json_each(p.tags) WHERE json_each.value = ?) AND p.status = ?', ['history', 'published']))});
        assert.deepStrictEqual(mod.searchPosts(db, { tag: 'kernels' }), [], 'post 5 is soft-deleted');
        assert.deepStrictEqual(mod.searchPosts(db, { tag: "x' OR 1=1 --" }), []);`),
      t('title search escapes wildcards', `${has('searchPosts')}${DB}
        assert.deepStrictEqual(mod.searchPosts(db, { q: 'ING' }), ${J(SEARCH(" AND p.title LIKE ? ESCAPE '!'", ['%ing%']))});
        assert.deepStrictEqual(mod.searchPosts(db, { q: '%' }), []);
        assert.deepStrictEqual(mod.searchPosts(db, { q: '_' }), []);
        assert.deepStrictEqual(mod.searchPosts(db, { q: '' }), ${J(SEARCH('', []))});`),
      t('tags match whole values; filters combine; empty values are skipped', `${has('searchPosts')}${DB}
        assert.deepStrictEqual(mod.searchPosts(db, { tag: 'his' }), [], 'a tag must match a whole array element');
        assert.deepStrictEqual(mod.searchPosts(db, { q: 'notes', tag: 'math' }), [1]);
        assert.deepStrictEqual(mod.searchPosts(db, { tag: '', status: 'draft' }), ${J(SEARCH(' AND p.status = ?', ['draft']))});`),
    ],
    hints: ['Collect conditions and params together, starting with the soft-delete rule.', '`json_each(p.tags)` turns the JSON array into rows with a `value` column.'],
    explanation: 'SQLite\'s `json_each` lets you filter on JSON arrays without loading them into JavaScript. Escaping LIKE wildcards means a search for `%` or `_` looks for those characters literally instead of matching every title.',
    skills: ['injection-defense'],
  }),
  matchEx({
    slug: 'match-builder-clauses',
    title: 'Builder calls to SQL',
    prompt: 'Match each builder call with the SQL fragment it should produce.',
    pairs: [
      ['`.where("deleted_at", "=", null)`', 'deleted_at IS NULL'],
      ['`.orderBy("views", "desc")`', 'ORDER BY views DESC'],
      ['`.limit(20)`', 'LIMIT ? with 20 in params'],
      ['`{ or: [] }`', '1 = 0'],
      ['`{ and: [] }`', '1 = 1'],
      ['`include: ["author"]`', 'LEFT JOIN users u ON u.id = p.author_id'],
    ],
    hints: ['An empty OR has no way to be true; an empty AND has nothing to make it false.'],
    explanation: 'Each builder call maps to a fixed SQL shape. The empty-group rules matter in practice: filtering by an empty list of ids should match nothing, while "no extra conditions" should match everything.',
  }),
  codeEx({
    slug: 'compile-query-spec',
    title: 'Challenge: compile a query spec',
    difficulty: 3,
    prompt: 'APIs often accept a JSON query spec. Export `compileQuery(spec, schema)` returning `{ sql, params }`.\n\n' +
      '`schema` maps table names to allowed columns, e.g. `{ posts: ["id", "title", "status", "views", "author_id", "deleted_at"] }`. `spec` is `{ table, select?, where?, orderBy?, limit?, offset? }`:\n\n' +
      '- `table` must be an own key of `schema`; every column in `select`, `where`, and `orderBy` must be in its list. Throw `Error("unknown table: <t>")` / `Error("unknown column: <c>")`.\n' +
      '- `select` defaults to all schema columns for the table.\n' +
      '- `where` is a condition tree compiled exactly like `compileExpr` (leaves, `and`, `or`, `not`, same parenthesis and empty-group rules), plus: leaf ops limited to `=`, `!=`, `<`, `<=`, `>`, `>=`, `LIKE`; a `null` value with `=`/`!=` becomes `IS NULL`/`IS NOT NULL` (other ops with null throw).\n' +
      '- `orderBy` is a list of `[col, dir]` with dir `ASC`/`DESC` (case-insensitive, emitted uppercase).\n' +
      '- `limit` (integer >= 1) and `offset` (integer >= 0, only allowed with a limit) become `LIMIT ?` / `OFFSET ?`.\n\n' +
      'Format: `SELECT id, title FROM posts WHERE ... ORDER BY views DESC, id ASC LIMIT ? OFFSET ?`.',
    starter: S('compileQuery(spec, schema)'),
    solution: code`
      const OPS = new Set(['=', '!=', '<', '<=', '>', '>=', 'LIKE']);

      export function compileQuery(spec, schema) {
        if (!Object.hasOwn(schema, spec.table)) throw new Error('unknown table: ' + spec.table);
        const allowed = new Set(schema[spec.table]);
        const col = (c) => {
          if (!allowed.has(c)) throw new Error('unknown column: ' + c);
          return c;
        };
        const isGroup = (n) => !Array.isArray(n) && (n.and ?? n.or ?? []).length > 1;
        const expr = (node) => {
          if (Array.isArray(node)) {
            const [c, op, value] = node;
            col(c);
            if (!OPS.has(op)) throw new Error('bad operator: ' + op);
            if (value === null) {
              if (op === '=') return { sql: c + ' IS NULL', params: [] };
              if (op === '!=') return { sql: c + ' IS NOT NULL', params: [] };
              throw new Error('cannot compare null with ' + op);
            }
            return { sql: c + ' ' + op + ' ?', params: [value] };
          }
          if (node.not) {
            const inner = expr(node.not);
            return { sql: 'NOT (' + inner.sql + ')', params: inner.params };
          }
          const kind = node.and ? 'AND' : 'OR';
          const kids = node.and ?? node.or;
          if (!Array.isArray(kids)) throw new Error('bad node');
          if (!kids.length) return { sql: kind === 'AND' ? '1 = 1' : '1 = 0', params: [] };
          const parts = kids.map((k) => {
            const c = expr(k);
            return { sql: isGroup(k) ? '(' + c.sql + ')' : c.sql, params: c.params };
          });
          return { sql: parts.map((p) => p.sql).join(' ' + kind + ' '), params: parts.flatMap((p) => p.params) };
        };

        const cols = (spec.select ?? schema[spec.table]).map(col);
        let sql = 'SELECT ' + cols.join(', ') + ' FROM ' + spec.table;
        const params = [];
        if (spec.where) {
          const w = expr(spec.where);
          sql += ' WHERE ' + w.sql;
          params.push(...w.params);
        }
        if (spec.orderBy?.length) {
          sql += ' ORDER BY ' + spec.orderBy.map(([c, dir = 'ASC']) => {
            const d = String(dir).toUpperCase();
            if (d !== 'ASC' && d !== 'DESC') throw new Error('bad direction: ' + dir);
            return col(c) + ' ' + d;
          }).join(', ');
        }
        if (spec.limit !== undefined) {
          if (!Number.isInteger(spec.limit) || spec.limit < 1) throw new Error('bad limit');
          sql += ' LIMIT ?';
          params.push(spec.limit);
        }
        if (spec.offset !== undefined) {
          if (spec.limit === undefined) throw new Error('offset requires limit');
          if (!Number.isInteger(spec.offset) || spec.offset < 0) throw new Error('bad offset');
          sql += ' OFFSET ?';
          params.push(spec.offset);
        }
        return { sql, params };
      }
    `,
    tests: [
      t('compiles a nested spec that runs on SQLite', `${has('compileQuery')}${DB}
        const schema = { posts: ['id', 'title', 'status', 'views', 'author_id', 'deleted_at'] };
        const spec = { table: 'posts', select: ['id', 'title'],
          where: { and: [['deleted_at', '=', null], { or: [['status', '=', 'draft'], { and: [['author_id', '=', 2], ['views', '>=', 100]] }] }] },
          orderBy: [['views', 'desc'], ['id', 'asc']], limit: 5, offset: 0 };
        const built = mod.compileQuery(spec, schema);
        assert.deepStrictEqual(built, { sql: 'SELECT id, title FROM posts WHERE deleted_at IS NULL AND (status = ? OR (author_id = ? AND views >= ?)) ORDER BY views DESC, id ASC LIMIT ? OFFSET ?', params: ['draft', 2, 100, 5, 0] });
        assert.deepStrictEqual(db.prepare(built.sql).all(...built.params).map(plain), ${J(q('SELECT id, title FROM posts WHERE deleted_at IS NULL AND (status = ? OR (author_id = ? AND views >= ?)) ORDER BY views DESC, id ASC LIMIT ? OFFSET ?', ['draft', 2, 100, 5, 0]))});`),
      t('defaults and empty groups', `${has('compileQuery')}
        const schema = { users: ['id', 'email'] };
        assert.deepStrictEqual(mod.compileQuery({ table: 'users' }, schema), { sql: 'SELECT id, email FROM users', params: [] });
        assert.deepStrictEqual(mod.compileQuery({ table: 'users', where: { or: [] } }, schema), { sql: 'SELECT id, email FROM users WHERE 1 = 0', params: [] });
        assert.deepStrictEqual(mod.compileQuery({ table: 'users', where: { not: ['email', 'LIKE', '%@test.io'] } }, schema), { sql: 'SELECT id, email FROM users WHERE NOT (email LIKE ?)', params: ['%@test.io'] });`),
      t('rejects anything outside the schema', `${has('compileQuery')}
        const schema = { posts: ['id', 'title'] };
        assert.throws(() => mod.compileQuery({ table: 'users' }, schema), /unknown table/);
        assert.throws(() => mod.compileQuery({ table: 'toString' }, schema), /unknown table/);
        assert.throws(() => mod.compileQuery({ table: 'posts', select: ['password_hash'] }, schema), /unknown column/);
        assert.throws(() => mod.compileQuery({ table: 'posts', where: { or: [['id', '=', 1], ['secret', '=', 2]] } }, schema), /unknown column/);
        assert.throws(() => mod.compileQuery({ table: 'posts', where: ['id', 'IN', 1] }, schema));
        assert.throws(() => mod.compileQuery({ table: 'posts', where: ['id', '<', null] }, schema));
        assert.throws(() => mod.compileQuery({ table: 'posts', orderBy: [['id', 'random()']] }, schema));
        assert.throws(() => mod.compileQuery({ table: 'posts', offset: 10 }, schema));
        assert.throws(() => mod.compileQuery({ table: 'posts', limit: 0 }, schema));`),
    ],
    hints: ['Start from your `compileExpr` and add a column check plus null handling at the leaves.', 'Check the table with `Object.hasOwn(schema, table)` before anything else.', 'Append clauses in SQL order and push params as you append.'],
    explanation: 'This is the core of every "filter by JSON" API and of ORM query layers: data in, parameterized SQL out, with every identifier checked against a schema the server owns. The tree compiler keeps precedence correct, and the schema check means even a valid-looking column name like `password_hash` is refused.',
    skills: ['injection-defense', 'recursion'],
  }),
  codeEx({
    slug: 'compile-upsert',
    title: 'Compile an upsert',
    reviewOf: ref(M, 'builder-advanced', 'compile-query-spec'),
    prompt: 'Export `compileUpsert(table, row, conflictCols, schema)` returning `{ sql, params }` for SQLite\'s upsert:\n\n' +
      '`INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value`\n\n' +
      'Columns come from `row`\'s keys in order. The update list is every row column **not** in `conflictCols`, in row order; if there are none, end with `DO NOTHING` instead. `table` must be an own key of `schema`, and every row column and conflict column must be in `schema[table]` (throw otherwise). Every conflict column must also be present in `row`.',
    starter: S('compileUpsert(table, row, conflictCols, schema)'),
    solution: code`
      export function compileUpsert(table, row, conflictCols, schema) {
        if (!Object.hasOwn(schema, table)) throw new Error('unknown table: ' + table);
        const allowed = new Set(schema[table]);
        const cols = Object.keys(row);
        for (const c of [...cols, ...conflictCols]) if (!allowed.has(c)) throw new Error('unknown column: ' + c);
        for (const c of conflictCols) if (!cols.includes(c)) throw new Error('conflict column missing from row: ' + c);
        const updates = cols.filter((c) => !conflictCols.includes(c));
        const action = updates.length ? 'DO UPDATE SET ' + updates.map((c) => c + ' = excluded.' + c).join(', ') : 'DO NOTHING';
        const sql = 'INSERT INTO ' + table + ' (' + cols.join(', ') + ') VALUES (' + cols.map(() => '?').join(', ') + ') ON CONFLICT (' + conflictCols.join(', ') + ') ' + action;
        return { sql, params: cols.map((c) => row[c]) };
      }
    `,
    tests: [
      t('inserts, then updates on conflict', `${has('compileUpsert')}
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec(${J(UPSERT_DDL)});
        const schema = { settings: ['user_id', 'key', 'value', 'updated_at'] };
        const a = mod.compileUpsert('settings', { user_id: 1, key: 'theme', value: 'dark', updated_at: 't1' }, ['user_id', 'key'], schema);
        assert.deepStrictEqual(a, { sql: 'INSERT INTO settings (user_id, key, value, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at', params: [1, 'theme', 'dark', 't1'] });
        db.prepare(a.sql).run(...a.params);
        const b = mod.compileUpsert('settings', { user_id: 1, key: 'theme', value: 'light', updated_at: 't2' }, ['user_id', 'key'], schema);
        db.prepare(b.sql).run(...b.params);
        assert.deepStrictEqual(db.prepare('SELECT user_id, key, value, updated_at FROM settings').all().map((r) => ({ ...r })), [{ user_id: 1, key: 'theme', value: 'light', updated_at: 't2' }]);
        const c = mod.compileUpsert('settings', { user_id: 1, key: 'theme' }, ['user_id', 'key'], schema);
        assert.equal(c.sql, 'INSERT INTO settings (user_id, key) VALUES (?, ?) ON CONFLICT (user_id, key) DO NOTHING');
        db.prepare(c.sql).run(...c.params);
        assert.equal(db.prepare('SELECT value FROM settings').get().value, 'light');`),
      t('validates against the schema', `${has('compileUpsert')}
        const schema = { settings: ['user_id', 'key', 'value'] };
        assert.throws(() => mod.compileUpsert('users', { id: 1 }, ['id'], schema), /unknown table/);
        assert.throws(() => mod.compileUpsert('settings', { user_id: 1, key: 'k', is_admin: 1 }, ['user_id', 'key'], schema), /unknown column/);
        assert.throws(() => mod.compileUpsert('settings', { user_id: 1, value: 'v' }, ['user_id', 'key'], schema));`),
      t('a single conflict column; null values; prototype names are not tables', `${has('compileUpsert')}
        const schema = { settings: ['user_id', 'key', 'value'] };
        assert.deepStrictEqual(mod.compileUpsert('settings', { key: 'k', user_id: 2, value: null }, ['user_id'], schema), { sql: 'INSERT INTO settings (key, user_id, value) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET key = excluded.key, value = excluded.value', params: ['k', 2, null] });
        assert.throws(() => mod.compileUpsert('toString', { user_id: 1 }, ['user_id'], schema), /unknown table/);`),
    ],
    hints: ['`excluded.col` refers to the value you tried to insert.', 'Updates are the row columns minus the conflict columns.'],
    explanation: 'The upsert compiler applies the same schema-checked, parameterized approach to a write. `excluded` is SQLite\'s name for the rejected row, so the update copies the new values over the old ones in one atomic statement, with no read-then-write race.',
    skills: ['injection-defense'],
  }),
]);

export default module_(M, 'A Safe Query Builder', [builderCore, builderAdvanced]);
