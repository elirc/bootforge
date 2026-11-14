import { lesson, codeEx, quiz, outputEx, spotEx, matchEx, writtenEx, reviewEx, estimateEx, traceStateEx, code } from '../_lib.mjs';
import { t, has, DB, SEED_MD, q, J } from './_da.mjs';

// Wave 15 (c12): reading ORM and query-builder output. Prisma, Drizzle, Kysely, Knex and TypeORM appear as code to
// READ (nothing is installed). Runnable items use plain JavaScript stand-ins: a tiny builder in the output/trace
// items, and a small Prisma-shaped client over the real seed database in the code items' tests.

// ---------- A Prisma-shaped client over node:sqlite, for tests (findMany / findUnique / findFirst / count, include, _count) ----------
// Relation loading follows Prisma's default strategy: one extra `IN (...)` query per included relation.
export const PRISMA = `
const MODELS = {
  user: { table: 'users', cols: { id: 'id', email: 'email', displayName: 'display_name', isAdmin: 'is_admin', createdAt: 'created_at', deletedAt: 'deleted_at' },
    rel: { posts: { model: 'post', many: true, fk: 'authorId' } } },
  post: { table: 'posts', cols: { id: 'id', authorId: 'author_id', title: 'title', status: 'status', views: 'views', createdAt: 'created_at', deletedAt: 'deleted_at' },
    rel: { author: { model: 'user', many: false, fk: 'authorId' }, comments: { model: 'comment', many: true, fk: 'postId' } } },
  comment: { table: 'comments', cols: { id: 'id', postId: 'post_id', authorId: 'author_id', body: 'body', deletedAt: 'deleted_at' },
    rel: { post: { model: 'post', many: false, fk: 'postId' }, author: { model: 'user', many: false, fk: 'authorId' } } },
};
const makeClient = (db) => {
  const log = [];
  const run = (sql, params) => { log.push(sql); return db.prepare(sql).all(...params); };
  const col = (m, k) => { const c = MODELS[m].cols[k]; if (!c) throw new Error('Unknown field ' + k + ' on model ' + m); return c; };
  const toObj = (m, row) => { const o = {}; for (const [k, c] of Object.entries(MODELS[m].cols)) o[k] = k === 'isAdmin' ? row[c] === 1 : row[c]; return o; };
  const marks = (xs) => xs.map(() => '?').join(', ');
  const whereOf = (m, where = {}) => {
    const parts = []; const params = [];
    for (const [k, v] of Object.entries(where)) {
      const c = col(m, k);
      if (v === null) parts.push(c + ' IS NULL');
      else if (v && typeof v === 'object' && Array.isArray(v.in)) { if (v.in.length === 0) parts.push('1 = 0'); else { parts.push(c + ' IN (' + marks(v.in) + ')'); params.push(...v.in); } }
      else if (v && typeof v === 'object' && v.not === null) parts.push(c + ' IS NOT NULL');
      else { parts.push(c + ' = ?'); params.push(v); }
    }
    return { parts, params };
  };
  const attach = (m, rows, include = {}) => {
    for (const [name, spec] of Object.entries(include)) {
      if (!spec) continue;
      if (name === '_count') {
        for (const [relName, relSpec] of Object.entries(spec.select ?? {})) {
          const rel = MODELS[m].rel[relName];
          if (!rel || !rel.many) throw new Error('Cannot count ' + relName + ' on model ' + m);
          const ids = rows.map((r) => r.id);
          const extra = whereOf(rel.model, typeof relSpec === 'object' ? relSpec.where : {});
          const counts = new Map();
          if (ids.length) for (const r of run('SELECT ' + col(rel.model, rel.fk) + ' AS k, COUNT(*) AS n FROM ' + MODELS[rel.model].table + ' WHERE ' + [col(rel.model, rel.fk) + ' IN (' + marks(ids) + ')', ...extra.parts].join(' AND ') + ' GROUP BY ' + col(rel.model, rel.fk), [...ids, ...extra.params])) counts.set(r.k, r.n);
          for (const r of rows) r._count = { ...(r._count ?? {}), [relName]: counts.get(r.id) ?? 0 };
        }
        continue;
      }
      const rel = MODELS[m].rel[name];
      if (!rel) throw new Error('Unknown relation ' + name + ' on model ' + m);
      const table = MODELS[rel.model].table;
      if (!rel.many) {
        const ids = [...new Set(rows.map((r) => r[rel.fk]).filter((v) => v !== null && v !== undefined))];
        const found = ids.length ? run('SELECT * FROM ' + table + ' WHERE id IN (' + marks(ids) + ')', ids).map((r) => toObj(rel.model, r)) : [];
        const byId = new Map(found.map((f) => [f.id, f]));
        for (const r of rows) r[name] = byId.get(r[rel.fk]) ?? null;
      } else {
        const ids = rows.map((r) => r.id);
        const extra = whereOf(rel.model, typeof spec === 'object' ? spec.where : {});
        const kids = ids.length ? run('SELECT * FROM ' + table + ' WHERE ' + [col(rel.model, rel.fk) + ' IN (' + marks(ids) + ')', ...extra.parts].join(' AND ') + ' ORDER BY id', [...ids, ...extra.params]).map((r) => toObj(rel.model, r)) : [];
        for (const r of rows) r[name] = kids.filter((k) => k[rel.fk] === r.id);
      }
    }
    return rows;
  };
  const select = (m, { where, orderBy, take, include } = {}) => {
    const w = whereOf(m, where);
    let sql = 'SELECT * FROM ' + MODELS[m].table + (w.parts.length ? ' WHERE ' + w.parts.join(' AND ') : '');
    const params = [...w.params];
    if (orderBy) sql += ' ORDER BY ' + [].concat(orderBy).map((o) => { const [[k, d]] = Object.entries(o); return col(m, k) + (d === 'desc' ? ' DESC' : ' ASC'); }).join(', ');
    if (take !== undefined) { sql += ' LIMIT ?'; params.push(take); }
    return attach(m, run(sql, params).map((r) => toObj(m, r)), include);
  };
  const model = (m) => ({
    findMany: async (args) => select(m, args),
    findFirst: async (args = {}) => select(m, { ...args, take: 1 })[0] ?? null,
    findUnique: async ({ where, include } = {}) => select(m, { where: { id: where.id }, include })[0] ?? null,
    count: async ({ where } = {}) => { const w = whereOf(m, where); return run('SELECT COUNT(*) AS n FROM ' + MODELS[m].table + (w.parts.length ? ' WHERE ' + w.parts.join(' AND ') : ''), w.params)[0].n; },
  });
  return { prisma: { user: model('user'), post: model('post'), comment: model('comment') }, log };
};
`;

const LIVE_POSTS_WITH_AUTHORS = q('SELECT p.id, p.title, u.id AS uid, u.display_name FROM posts p JOIN users u ON u.id = p.author_id WHERE p.deleted_at IS NULL ORDER BY p.id')
  .map((r) => ({ id: r.id, title: r.title, author: { id: r.uid, displayName: r.display_name } }));
const LIVE_COMMENT_COUNTS = q('SELECT p.id, p.title, COUNT(c.id) AS commentCount FROM posts p LEFT JOIN comments c ON c.post_id = p.id AND c.deleted_at IS NULL WHERE p.deleted_at IS NULL GROUP BY p.id ORDER BY p.id');

const POSTS_MODEL = "{ table: 'posts', fields: { id: 'id', authorId: 'author_id', title: 'title', status: 'status', views: 'views', deletedAt: 'deleted_at' } }";
const FM_SQL = 'SELECT id, title, author_id AS authorId FROM posts WHERE status = ? AND deleted_at IS NULL AND views >= ? ORDER BY views DESC, id ASC LIMIT ?';

// ---------- Lesson: reading ORM and query-builder output (query-builders module) ----------

export const readingOrmOutput = lesson('reading-orm-output', 'Reading ORM and query-builder output', `
## Read the call, predict the SQL

On the job you will rarely write a query builder; you will **read** calls to one. Prisma, Drizzle, Kysely, Knex and TypeORM all turn method calls into SQL, and every performance or security review of ORM code comes down to three questions:

1. **How many statements** does this call send? (one, one per relation, or one per row)
2. **What is in the WHERE clause**, and how are AND and OR grouped?
3. **Which parts are bound parameters**, and which are raw text?

Each library can show you the answer: Kysely's \`.compile()\` returns \`{ sql, parameters }\`, Knex's \`.toSQL()\` returns \`{ sql, bindings }\`, Drizzle's \`.toSQL()\` returns \`{ sql, params }\`, and Prisma logs every statement with \`new PrismaClient({ log: ['query'] })\`. The libraries appear here as code to read; nothing is installed, and the SQL is shown in a normalized form (keywords uppercase, identifier quotes dropped, SQLite \`?\` placeholders; Postgres drivers print \`$1, $2\`).

### Worked example: one list, three libraries

\`\`\`js
// Kysely
db.selectFrom('posts')
  .innerJoin('users', 'users.id', 'posts.author_id')
  .select(['posts.id', 'posts.title', 'users.display_name as author'])
  .where('posts.status', '=', 'published')
  .where('posts.deleted_at', 'is', null)
  .orderBy('posts.id', 'desc')
  .limit(10)
\`\`\`

Read it top to bottom: \`selectFrom\` and \`innerJoin\` give \`FROM posts INNER JOIN users ON users.id = posts.author_id\`; the two \`where\` calls are ANDed; \`is null\` needs no parameter; the limit is a bound value. Result: \`SELECT posts.id, posts.title, users.display_name AS author FROM posts INNER JOIN users ON ... WHERE posts.status = ? AND posts.deleted_at IS NULL ORDER BY posts.id DESC LIMIT ?\` with parameters \`['published', 10]\`. **One statement.**

\`\`\`js
// Prisma
prisma.post.findMany({ where: { status: 'published', deletedAt: null }, include: { author: true }, orderBy: { id: 'desc' }, take: 10 });
\`\`\`

With Prisma's default relation strategy, \`include\` is **not** a join: it sends the posts query, then \`SELECT ... FROM users WHERE id IN (...)\` for their authors. **Two statements**, whatever the page size. (Newer versions can fold relations into one query with a join strategy; the log tells you which you have.)

\`\`\`js
// Drizzle relational query
db.query.posts.findMany({ with: { author: true }, limit: 10 });
\`\`\`

Drizzle's relational API always emits **one** SQL statement, loading the author inside it.

## Builders that mutate

Kysely builders are immutable: every call returns a new builder, like the one you wrote in this module. **Knex builders mutate**: \`.where()\` changes the builder and returns the same object, so branching a shared base query needs \`.clone()\`. Knex also appends \`.orWhere()\` at the top level, so \`.where('org_id', 7).where('status', 'draft').orWhere('status', 'review')\` means \`(org_id = 7 AND status = 'draft') OR status = 'review'\`. Group with a callback: \`.where((qb) => qb.where(...).orWhere(...))\`.

### Common mistakes

- Assuming \`include\` (Prisma) or \`relations\` (TypeORM) always means a JOIN. Read the log.
- Reading a chained \`.orWhere()\` as if it were wrapped in parentheses.
- \`findFirst\` or \`take\` without \`orderBy\`: the SQL has a LIMIT but no defined order, so "the latest" is whatever row the database returns first.
- Branching a Knex query without \`.clone()\`, so one branch's filters leak into the other.
- Trusting a raw escape hatch (\`knex.raw\`, \`sql.raw\`, \`$queryRawUnsafe\`) because the rest of the call is parameterized.
`, [
  quiz({
    slug: 'quiz-orwhere-grouping',
    prompt: 'A Knex query reads `knex("docs").where("org_id", 7).where("status", "draft").orWhere("status", "review")`. Which WHERE clause does it send?',
    options: [
      '`org_id = ? AND status = ? OR status = ?`',
      '`org_id = ? AND (status = ? OR status = ?)`',
      '`org_id = ? OR status = ? OR status = ?`',
      '`org_id = ? AND status IN (?, ?)`',
    ],
    answer: 0,
    hints: ['Knex appends each `orWhere` to the clause as it stands, without adding parentheses.'],
    explanation: 'Knex writes the conditions in call order and joins `orWhere` with a bare `OR`. Because AND binds tighter, the clause means `(org 7 AND draft) OR review`, so review documents from every organization match. Wrap the alternatives in a callback, `.where((qb) => qb.where("status", "draft").orWhere("status", "review"))`, to get the parentheses.',
    skills: ['code-reading', 'authorization'],
  }),
  outputEx({
    slug: 'output-compile-chain',
    title: 'Compile a builder chain',
    prompt: 'This is a tiny immutable builder shaped like Kysely (plain JavaScript, no library). Predict exactly what it prints.',
    code: code`
      const select = (table, s = { cols: ['*'], wheres: [], params: [], order: '', limit: null }) => ({
        columns: (...cols) => select(table, { ...s, cols }),
        where: (col, op, value) => value === null
          ? select(table, { ...s, wheres: [...s.wheres, col + (op === '=' ? ' IS NULL' : ' IS NOT NULL')] })
          : select(table, { ...s, wheres: [...s.wheres, col + ' ' + op + ' ?'], params: [...s.params, value] }),
        orderBy: (col, dir) => select(table, { ...s, order: ' ORDER BY ' + col + ' ' + dir.toUpperCase() }),
        limit: (n) => select(table, { ...s, limit: n }),
        compile() {
          const where = s.wheres.length ? ' WHERE ' + s.wheres.join(' AND ') : '';
          const limit = s.limit === null ? '' : ' LIMIT ?';
          const parameters = s.limit === null ? s.params : [...s.params, s.limit];
          return { sql: 'SELECT ' + s.cols.join(', ') + ' FROM ' + table + where + s.order + limit, parameters };
        },
      });
      const base = select('posts').columns('id', 'title').where('deleted_at', '=', null);
      const page = base.where('status', '=', 'published').orderBy('views', 'desc').limit(5);
      console.log(page.compile().sql);
      console.log(JSON.stringify(page.compile().parameters));
      console.log(base.compile().sql);
    `,
    hints: ['A `null` comparison adds SQL text but no parameter.', 'Every method returns a new builder, so `base` keeps only what it had when it was assigned.'],
    explanation: 'The null comparison becomes `deleted_at IS NULL` with no parameter, the status condition adds `?` and pushes `"published"`, and the limit is bound last. Because each call copies the state, `base` still compiles to `SELECT id, title FROM posts WHERE deleted_at IS NULL`: branching from it cannot leak the status filter back.',
    skills: ['code-reading', 'immutability'],
  }),
  await traceStateEx({
    slug: 'trace-mutable-builder',
    title: 'Trace a builder that mutates',
    prompt: 'This builder mutates and returns itself, the way Knex builders do. Work out the values at each checkpoint. Type them as JavaScript literals: `[7]`, `"text"`, `true`.',
    code: code`
      function knexLike(table) {
        const wheres = [];
        const bindings = [];
        const builder = {
          where(column, value) {
            wheres.push(column + ' = ?');
            bindings.push(value);
            return builder;
          },
          toSQL() {
            return { sql: 'select * from ' + table + ' where ' + wheres.join(' and '), bindings: [...bindings] };
          },
        };
        return builder;
      }
      const base = knexLike('posts').where('org_id', 7);
      const drafts = base.where('status', 'draft');
      const live = base.where('status', 'published');
      const { sql, bindings } = live.toSQL();
      console.log(sql);
      console.log(bindings.length, drafts === live);
    `,
    probes: { 17: ['base.toSQL().bindings'], 19: ['base.toSQL().bindings', 'drafts === live'], 20: ['sql', 'bindings'] },
    ask: [{ line: 17 }, { line: 19 }, { line: 20 }],
    tier: 'core',
    explanation: 'Every `where` pushes onto the same two arrays and returns the same object, so `base`, `drafts` and `live` are one builder. The "live" query ends up with both status conditions and can never match. In Knex, branch with `base.clone().where(...)`; in Kysely the builder is immutable and this bug cannot happen.',
    skills: ['code-reading', 'immutability'],
  }),
  quiz({
    slug: 'quiz-include-statements',
    prompt: 'With Prisma\'s default relation strategy, how many SQL statements does `prisma.post.findMany({ take: 20, include: { author: true, comments: true } })` send?',
    options: ['3', '1', '21', '41'],
    answer: 0,
    hints: ['One for the posts, then one `IN (...)` query per included relation.'],
    explanation: 'Prisma loads the 20 posts, then the authors with `WHERE id IN (...)`, then the comments with `WHERE post_id IN (...)`: 3 statements, and still 3 for 200 posts. It is not N+1, but it is not one JOIN either, which matters when you read the query log or reason about consistency between the statements.',
    skills: ['code-reading', 'n-plus-one'],
  }),
  matchEx({
    slug: 'match-orm-statements',
    title: 'What each call sends',
    prompt: 'Match each ORM or builder call with the SQL it sends.',
    pairs: [
      ['Prisma `include: { author: true }` (default strategy)', 'a second query with WHERE id IN (...)'],
      ['Drizzle `db.query.posts.findMany({ with: { author: true } })`', 'a single statement with the author inside'],
      ['TypeORM `find({ relations: { author: true } })`', 'one query with a LEFT JOIN'],
      ['A lazy relation read with `await post.author`', 'one query per post, on first access'],
      ['Knex `.whereIn("id", [])`', 'a condition that matches no rows'],
      ['Prisma `findFirst({ where })` with no `orderBy`', 'LIMIT 1 with no defined order'],
    ],
    hints: ['Only one of these grows with the number of rows.'],
    explanation: 'Relation loading comes in three shapes: a join (TypeORM relations), one batch per relation (Prisma include by default) and one query per row (lazy relations). Only the last is N+1. Knex turns an empty `whereIn` into `1 = 0`, and `findFirst` without `orderBy` returns whichever matching row comes first.',
    skills: ['code-reading'],
  }),
  codeEx({
    slug: 'compile-find-many',
    title: 'Compile a Prisma-style findMany',
    prompt: 'ORMs turn an arguments object into SQL. Export `compileFindMany(model, args = {})` returning `{ sql, params }` for one table. `model` is `{ table, fields }`, where `fields` maps field names to column names, for example `' + POSTS_MODEL + '`.\n\n' +
      '- `select`: `{ field: true, ... }` picks the fields set to `true`, in key order; without it, every field in `fields` order. Emit `column` when it equals the field name, else `column AS field`.\n' +
      '- `where`: conditions in key order, joined with ` AND `. A plain value gives `column = ?`; `null` gives `column IS NULL`; an object holds operators: `{ not: null }` → `IS NOT NULL`, `{ not: v }` → `!= ?`, `{ in: [...] }` → `IN (?, ?, ...)` (an empty list gives `1 = 0`), `{ gt | gte | lt | lte: v }` → `> ? | >= ? | < ? | <= ?`, one condition per operator key.\n' +
      '- `orderBy`: `{ field: "asc" | "desc" }` or an array of them → `ORDER BY col ASC, ...`.\n' +
      '- `take` → `LIMIT ?`; `skip` → `OFFSET ?` (with no `take`, emit SQLite\'s `LIMIT -1` before it).\n\n' +
      'Format: `SELECT id, author_id AS authorId FROM posts WHERE status = ? AND deleted_at IS NULL ORDER BY views DESC LIMIT ? OFFSET ?`. Throw `Error("Unknown field: <name>")` for any field not in `fields` (own keys only), `Error("Unknown operator: <op>")` for other operators, and an `Error` for a direction other than `asc`/`desc`. Values are always parameters.',
    starter: 'export function compileFindMany(model, args = {}) {\n  // your code here\n}\n',
    solution: code`
      const OPS = { gt: '>', gte: '>=', lt: '<', lte: '<=' };

      export function compileFindMany(model, args = {}) {
        const col = (f) => {
          if (!Object.hasOwn(model.fields, f)) throw new Error('Unknown field: ' + f);
          return model.fields[f];
        };
        const picked = args.select ? Object.keys(args.select).filter((f) => args.select[f] === true) : Object.keys(model.fields);
        const cols = picked.map((f) => (col(f) === f ? f : col(f) + ' AS ' + f));
        let sql = 'SELECT ' + cols.join(', ') + ' FROM ' + model.table;
        const params = [];
        const conds = [];
        for (const [f, v] of Object.entries(args.where ?? {})) {
          const c = col(f);
          if (v === null) conds.push(c + ' IS NULL');
          else if (typeof v === 'object') {
            for (const [op, x] of Object.entries(v)) {
              if (op === 'not' && x === null) conds.push(c + ' IS NOT NULL');
              else if (op === 'not') { conds.push(c + ' != ?'); params.push(x); }
              else if (op === 'in') {
                if (x.length === 0) conds.push('1 = 0');
                else { conds.push(c + ' IN (' + x.map(() => '?').join(', ') + ')'); params.push(...x); }
              } else if (Object.hasOwn(OPS, op)) { conds.push(c + ' ' + OPS[op] + ' ?'); params.push(x); }
              else throw new Error('Unknown operator: ' + op);
            }
          } else { conds.push(c + ' = ?'); params.push(v); }
        }
        if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
        const orders = args.orderBy === undefined ? [] : [].concat(args.orderBy);
        if (orders.length) {
          sql += ' ORDER BY ' + orders.map((o) => {
            const [[f, d]] = Object.entries(o);
            if (d !== 'asc' && d !== 'desc') throw new Error('Bad direction: ' + d);
            return col(f) + ' ' + d.toUpperCase();
          }).join(', ');
        }
        if (args.take !== undefined) { sql += ' LIMIT ?'; params.push(args.take); }
        if (args.skip !== undefined) {
          if (args.take === undefined) sql += ' LIMIT -1';
          sql += ' OFFSET ?';
          params.push(args.skip);
        }
        return { sql, params };
      }
    `,
    tests: [
      t('select, where and orderBy compile and run on SQLite', `${has('compileFindMany')}${DB}
        const posts = ${POSTS_MODEL};
        const built = mod.compileFindMany(posts, { select: { id: true, title: true, authorId: true, status: false }, where: { status: 'published', deletedAt: null, views: { gte: 100 } }, orderBy: [{ views: 'desc' }, { id: 'asc' }], take: 2 });
        assert.deepStrictEqual(built, { sql: ${J(FM_SQL)}, params: ['published', 100, 2] });
        assert.deepStrictEqual(db.prepare(built.sql).all(...built.params).map(plain), ${J(q(FM_SQL, ['published', 100, 2]))});
        assert.deepStrictEqual(mod.compileFindMany({ table: 'users', fields: { id: 'id', displayName: 'display_name' } }), { sql: 'SELECT id, display_name AS displayName FROM users', params: [] });`),
      t('in lists, not, ranges, skip', `${has('compileFindMany')}${DB}
        const posts = ${POSTS_MODEL};
        assert.deepStrictEqual(mod.compileFindMany(posts, { select: { id: true }, where: { authorId: { in: [1, 4] }, deletedAt: { not: null } } }), { sql: 'SELECT id FROM posts WHERE author_id IN (?, ?) AND deleted_at IS NOT NULL', params: [1, 4] });
        assert.deepStrictEqual(mod.compileFindMany(posts, { select: { id: true }, where: { id: { in: [] } } }), { sql: 'SELECT id FROM posts WHERE 1 = 0', params: [] });
        assert.deepStrictEqual(mod.compileFindMany(posts, { select: { id: true }, where: { views: { gt: 10, lt: 200 }, status: { not: 'draft' } } }), { sql: 'SELECT id FROM posts WHERE views > ? AND views < ? AND status != ?', params: [10, 200, 'draft'] });
        const skipped = mod.compileFindMany(posts, { select: { id: true }, orderBy: { id: 'asc' }, skip: 4 });
        assert.deepStrictEqual(skipped, { sql: 'SELECT id FROM posts ORDER BY id ASC LIMIT -1 OFFSET ?', params: [4] });
        assert.deepStrictEqual(db.prepare(skipped.sql).all(...skipped.params).map((r) => r.id), [5, 6]);
        assert.deepStrictEqual(mod.compileFindMany(posts, { select: { id: true }, orderBy: { id: 'desc' }, take: 1, skip: 0 }), { sql: 'SELECT id FROM posts ORDER BY id DESC LIMIT ? OFFSET ?', params: [1, 0] });`),
      t('unknown names throw; values never reach the SQL text', `${has('compileFindMany')}
        const posts = ${POSTS_MODEL};
        assert.throws(() => mod.compileFindMany(posts, { where: { password: 'x' } }), /Unknown field: password/);
        assert.throws(() => mod.compileFindMany(posts, { select: { secret: true } }), /Unknown field: secret/);
        assert.throws(() => mod.compileFindMany(posts, { where: { toString: 1 } }), /Unknown field: toString/);
        assert.throws(() => mod.compileFindMany(posts, { where: { views: { like: '%1%' } } }), /Unknown operator: like/);
        assert.throws(() => mod.compileFindMany(posts, { orderBy: { title: 'random()' } }));
        assert.throws(() => mod.compileFindMany(posts, { orderBy: { secret: 'asc' } }), /Unknown field/);
        const evil = mod.compileFindMany(posts, { select: { id: true }, where: { title: "x' OR '1'='1" } });
        assert.deepStrictEqual(evil, { sql: 'SELECT id FROM posts WHERE title = ?', params: ["x' OR '1'='1"] });`),
    ],
    hints: ['Write one `col(field)` helper that checks `Object.hasOwn(model.fields, field)` and returns the column.', 'Walk `where` in key order; a plain value, `null` and an operator object each produce their own SQL.', 'Append clauses in SQL order and push each parameter as you write its `?`.'],
    tier: 'core',
    explanation: 'This is the part of an ORM that turns `findMany` arguments into SQL. Field names map to columns through a schema the code owns, so a request can only choose among known fields; every value is a parameter. Reading ORM calls gets easy once you know these few rules: keys are ANDed, `null` means `IS NULL`, an empty `in` matches nothing, and `skip` without `take` still needs a LIMIT in SQLite.',
    skills: ['code-reading', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-orwhere-tenant',
    title: 'Search results from other organizations',
    prompt: 'A customer in organization 7 searches for "invoice" and sees documents from **other organizations** whose body mentions invoices. Documents whose title matches come back correctly scoped. Click the buggy line or lines.',
    code: code`
      function searchDocs(knex, orgId, term) {
        return knex('docs')
          .select('id', 'title')
          .where('org_id', orgId)
          .where('title', 'like', '%' + term + '%')
          .orWhere('body', 'like', '%' + term + '%')
          .orderBy('id');
      }`,
    bugLines: [5, 6],
    hints: ['Write out the WHERE clause Knex sends and apply AND-before-OR.'],
    explanation: 'Lines 5 and 6 compile to `org_id = ? AND title LIKE ? OR body LIKE ?`, which SQL reads as `(org AND title) OR body`, so any organization\'s document with a matching body leaks. Replace both with one grouped condition: `.where((qb) => qb.where("title", "like", pattern).orWhere("body", "like", pattern))`. (A real search should also escape `%` and `_` in the term.)',
    skills: ['debugging', 'authorization'],
  }),
  quiz({
    slug: 'quiz-find-first-order',
    prompt: 'A handler shows "the latest comment" with `prisma.comment.findFirst({ where: { postId: 1 } })`. What does the SQL it sends guarantee?',
    options: [
      'Some matching comment, in no defined order',
      'The comment with the highest id',
      'The comment that was inserted most recently by anyone',
      'The first comment ever posted on post 1',
    ],
    answer: 0,
    hints: ['Look for an ORDER BY in the statement.'],
    explanation: '`findFirst` adds `LIMIT 1` but no ORDER BY, so the database may return any matching row. It often looks right in development (rowid order) and breaks after an index or a planner change. Say what you mean: `orderBy: { id: "desc" }`.',
    skills: ['code-reading'],
  }),
  writtenEx({
    slug: 'explain-predict-sql',
    title: 'Explain: read the SQL an ORM sends',
    prompt: 'In 2–3 sentences, explain what you check before trusting an ORM or query-builder call in a review, and why you read the generated SQL instead of the method names.',
    solution:
      'I predict the SQL the call sends: how many statements, what the WHERE clause says with AND/OR grouping, and which values are bound, then confirm it in the query log or with .toSQL(). Method names hide the important parts: include may be a second IN query, orWhere is not parenthesized, and raw helpers bypass binding.',
    rubric: [
      { id: 'three-checks', label: 'Checks the number of statements, the WHERE clause (grouping) and which values are bound.' },
      { id: 'confirm', label: 'Confirms the prediction in the query log or with the library\'s toSQL()/compile().' },
      { id: 'why-hidden', label: 'Says method names hide N+1, precedence or injection problems that only the SQL shows.' },
    ],
    hints: ['Think of one call from this lesson whose SQL surprised you.'],
    explanation: 'Most ORM bugs are visible only in the SQL: a per-row query, a top-level OR, a raw string. Making "predict, then read the log" a habit turns ORM code into code you can review.',
    skills: ['code-reading'],
    difficulty: 2,
    tier: 'core',
  }),
]);

// ---------- Lesson: N+1 in ORM code (n-plus-one module) ----------

export const ormNPlusOne = lesson('orm-n-plus-one', 'N+1 in ORM code', `
**Recap.** One query per row is N+1, and one batch or join fixes it ([Performance & Caching](/lesson/performance-caching/measuring-cost/indexing-batching)). This lesson is about recognizing it in ORM code, where each line reads like plain data access.

## The same bug, hidden behind nicer calls

The N+1 queries from the first lesson of this module hide even better in ORM code:

\`\`\`js
// Prisma
const posts = await prisma.post.findMany({ where: { deletedAt: null } });         // 1 statement
for (const post of posts) {
  post.author = await prisma.user.findUnique({ where: { id: post.authorId } });   // 1 per post
}
\`\`\`

Three shapes produce it:

- **A lookup per row** inside a loop or \`map\`: \`findUnique\`, \`findFirst\` or \`count\` called once per item.
- **A lazy relation read in a loop**: TypeORM's \`await post.author\` on a lazy relation, Sequelize's \`post.getAuthor()\`, or the lazy getter you built in ORM concepts. One query per first access.
- **Per-item resolvers**: a GraphQL or serializer function that loads related data for one item at a time.

\`Promise.all\` does not fix any of them: it sends the N queries concurrently, but it still sends N. (Prisma happens to batch \`findUnique\` calls made in the same tick; \`findFirst\`, \`findMany\` and sequential \`await\`s in a loop are not batched.)

### Worked example: from loop to include

Ask the ORM for the relation up front:

\`\`\`js
const posts = await prisma.post.findMany({
  where: { deletedAt: null },
  orderBy: { id: 'asc' },
  include: { author: true },
});
\`\`\`

The log now shows two statements for any page size: the posts query, then \`SELECT * FROM users WHERE id IN (...)\`. When the page shows only a **count**, do not include the children at all: \`include: { _count: { select: { comments: true } } }\` sends one \`GROUP BY\` query and loads no comment rows. Add \`where\` inside the count (\`comments: { where: { deletedAt: null } }\`) when soft-deleted children must not count.

Prove the fix the same way as before: seed many rows, count statements, and assert a budget.

### Common mistakes

- Replacing the loop with \`Promise.all\` and calling it fixed.
- Including a whole relation to call \`.length\` on it.
- Losing a filter in the rewrite: the loop skipped deleted authors or comments, the include does not.
- Testing the fix with two rows, where 3 statements and 2 statements look the same.
`, [
  quiz({
    slug: 'quiz-promise-all-n1',
    prompt: 'A TypeORM service loads 30 orders, then runs `await Promise.all(orders.map((o) => customers.findOneBy({ id: o.customerId })))`. How many customer queries reach the database?',
    options: ['30', '1', '31', '2'],
    answer: 0,
    hints: ['Concurrency changes when the queries run, not how many there are.'],
    explanation: '`Promise.all` starts all 30 lookups at once, so the page waits for the slowest one instead of the sum, but the database still receives 30 queries. One `findBy({ id: In(ids) })` (or a relation load) sends 1.',
    skills: ['n-plus-one', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-lazy-in-loop',
    title: 'The export that slows down',
    prompt: 'A Sequelize export of author names takes 0.2 s for 50 posts and 4 s for 1,000. The query log shows one `SELECT ... FROM users WHERE id = ?` per post. Click the line that sends the per-row queries.',
    code: code`
      async function authorNames(Post) {
        const posts = await Post.findAll({ where: { status: 'published' }, order: [['id', 'ASC']] });
        const names = [];
        for (const post of posts) {
          const author = await post.getAuthor();
          names.push(author.displayName);
        }
        return names;
      }`,
    bugLines: [5],
    hints: ['Which call talks to the database once per iteration?'],
    explanation: 'Line 5 calls the lazy association getter inside the loop, so every post costs one users query. Load the association with the posts instead (`Post.findAll({ ..., include: [{ model: User, as: "author" }] })`) and read `post.author` in the loop; the query count stops depending on the number of posts.',
    skills: ['debugging', 'n-plus-one'],
  }),
  reviewEx({
    slug: 'review-orm-list-endpoint',
    title: 'Review: posts with authors and comment counts',
    prompt: 'This PR adds author names, comment counts and a sort option to the posts list. The code uses Prisma. Flag every problem and tag it.',
    before: code`
      export async function listPosts(prisma, { authorId }) {
        return prisma.post.findMany({
          where: { authorId, deletedAt: null },
          orderBy: { id: 'desc' },
          take: 20,
        });
      }
    `,
    after: code`
      export async function listPosts(prisma, { authorId, sort = 'id' }) {
        const posts = await prisma.post.findMany({
          where: { authorId },
          orderBy: { id: 'desc' },
          take: 20,
        });
        const rows = [];
        for (const post of posts) {
          const author = await prisma.user.findFirst({ where: { id: post.authorId } });
          const comments = await prisma.comment.findMany({ where: { postId: post.id } });
          rows.push({ ...post, author: author.displayName, commentCount: comments.length });
        }
        const ranked = await prisma.$queryRawUnsafe(\`SELECT id FROM posts ORDER BY \${sort}\`);
        return { rows, ranked };
      }
    `,
    issues: [
      { match: 'where: { authorId },', category: 'bug', note: 'The rewrite dropped `deletedAt: null`, so soft-deleted posts are listed again.' },
      { match: 'prisma.user.findFirst', category: 'performance', note: 'One user query per post: N+1. Use `include: { author: true }` on the posts query.' },
      { match: 'prisma.comment.findMany', category: 'performance', note: 'Another query per post, and it loads every comment row only to count them. Use `include: { _count: { select: { comments: { where: { deletedAt: null } } } } }`.' },
      { match: '$queryRawUnsafe', category: 'security', note: '`sort` from the request is pasted into raw SQL: injection. Map it through an allowlist to a Prisma `orderBy`.' },
    ],
    tier: 'core',
    skills: ['code-reading', 'n-plus-one'],
    hints: ['Count the statements for a page of 20 posts.', 'Compare the `where` before and after.'],
    explanation: 'The page went from 1 statement to 1 + 20 + 20 + 1 = 42, lost the soft-delete filter, and gained a raw SQL hole. Each problem is visible only if you read the calls as the SQL they send.',
  }),
  estimateEx({
    slug: 'estimate-resolver-queries',
    title: 'Count the statements',
    prompt: 'An orders page shows 50 orders. For each order the code calls `findFirst` for its customer and `findMany` for its line items (4 per order on average), and for each line item it calls `findFirst` for the product. **Estimate how many SQL statements one page load sends.**',
    unit: 'statements',
    answer: 301,
    tolerance: 1.5,
    chain: '- 1 query for the 50 orders\n- 50 customer lookups (one per order)\n- 50 line-item queries (one per order)\n- 50 × 4 = 200 product lookups (one per line item)\n- 1 + 50 + 50 + 200 = 301',
    decides: 'Whether the page needs batching: with `include` for customer, items and items.product it is 4 statements, so about 300 round trips disappear.',
    skills: ['n-plus-one', 'capacity-estimation'],
  }),
  codeEx({
    slug: 'fix-orm-n-plus-one',
    title: 'Fix the loop with include',
    format: 'debugging',
    prompt: SEED_MD + '\n\nThe tests pass you `prisma`, a small Prisma-shaped client over that database (models `post`, `user`, `comment`; `findMany({ where, orderBy, take, include })`, `findUnique`, `findFirst`, `count`). Like Prisma, it loads each included relation with one `IN (...)` query. Fields are camelCase (`authorId`, `displayName`, `deletedAt`).\n\n' +
      'The starter returns the right data but sends one user query per post. Rewrite `listPostsWithAuthors(prisma)` so it returns every non-deleted post ordered by id as `{ id, title, author: { id, displayName } }` with **at most two statements**, however many posts exist.',
    starter: code`
      export async function listPostsWithAuthors(prisma) {
        const posts = await prisma.post.findMany({ where: { deletedAt: null }, orderBy: { id: 'asc' } });
        const out = [];
        for (const post of posts) {
          const author = await prisma.user.findUnique({ where: { id: post.authorId } });
          out.push({ id: post.id, title: post.title, author: author ? { id: author.id, displayName: author.displayName } : null });
        }
        return out;
      }
    ` + '\n',
    solution: code`
      export async function listPostsWithAuthors(prisma) {
        const posts = await prisma.post.findMany({ where: { deletedAt: null }, orderBy: { id: 'asc' }, include: { author: true } });
        return posts.map((p) => ({ id: p.id, title: p.title, author: p.author ? { id: p.author.id, displayName: p.author.displayName } : null }));
      }
    `,
    tests: [
      t('same data in two statements', `${has('listPostsWithAuthors')}${DB}${PRISMA}
        const { prisma, log } = makeClient(db);
        assert.deepStrictEqual(await mod.listPostsWithAuthors(prisma), ${J(LIVE_POSTS_WITH_AUTHORS)});
        assert.ok(log.length <= 2, 'expected at most 2 statements, saw ' + log.length + ':\\n' + log.join('\\n'));`),
      t('still two statements with 40 posts', `${has('listPostsWithAuthors')}${DB}${PRISMA}
        const ins = db.prepare("INSERT INTO posts (author_id, title, created_at) VALUES (?, ?, 't')");
        for (let i = 0; i < 35; i++) ins.run((i % 4) + 1, 'More ' + i);
        const { prisma, log } = makeClient(db);
        const got = await mod.listPostsWithAuthors(prisma);
        assert.equal(got.length, 40);
        assert.deepStrictEqual(got[39], { id: 41, title: 'More 34', author: { id: 3, displayName: 'Linus T' } });
        assert.ok(log.length <= 2, 'expected at most 2 statements, saw ' + log.length);`),
    ],
    hints: ['The posts query can bring its authors with it.', 'Add `include: { author: true }` and map `p.author` to the output shape.'],
    explanation: '`include` moves the relation into the ORM\'s loader, which sends one `IN (...)` query for all authors. The second test seeds 40 posts: the loop version sends 41 statements, the include version 2. The output shape is mapped explicitly, so the ORM\'s full user object (with `email` and `isAdmin`) never leaks into the response.',
    skills: ['n-plus-one', 'code-reading'],
    tier: 'core',
  }),
  codeEx({
    slug: 'count-without-loading',
    title: 'Comment counts without loading comments',
    prompt: SEED_MD + '\n\nThe tests pass you the same Prisma-shaped `prisma` client. It supports `include: { _count: { select: { comments: true } } }` and, to count only some children, `comments: { where: { ... } }` inside `select`; the counts appear as `post._count.comments`.\n\n' +
      'Export `postSummaries(prisma)` returning every non-deleted post ordered by id as `{ id, title, commentCount }`, where `commentCount` counts only non-deleted comments. Use at most two statements and **load no comment rows**.',
    starter: 'export async function postSummaries(prisma) {\n  // your code here\n}\n',
    solution: code`
      export async function postSummaries(prisma) {
        const posts = await prisma.post.findMany({
          where: { deletedAt: null },
          orderBy: { id: 'asc' },
          include: { _count: { select: { comments: { where: { deletedAt: null } } } } },
        });
        return posts.map((p) => ({ id: p.id, title: p.title, commentCount: p._count.comments }));
      }
    `,
    tests: [
      t('counts live comments in two statements', `${has('postSummaries')}${DB}${PRISMA}
        const { prisma, log } = makeClient(db);
        assert.deepStrictEqual(await mod.postSummaries(prisma), ${J(LIVE_COMMENT_COUNTS)});
        assert.ok(log.length <= 2, 'expected at most 2 statements, saw ' + log.length);
        assert.ok(!log.some((sql) => /^SELECT \\* FROM comments/.test(sql)), 'no comment rows may be loaded:\\n' + log.join('\\n'));`),
    ],
    hints: ['`include: { comments: true }` would load every row just to count it.', 'Put `where: { deletedAt: null }` inside the `_count` select so the soft-deleted comment on post 4 is not counted.'],
    explanation: 'A count is an aggregate, so it belongs in SQL: `_count` sends one `GROUP BY post_id` query and no comment rows travel to the app. Post 4 has two comments but one is soft-deleted, which is why the filter inside `_count` matters.',
    skills: ['n-plus-one', 'sql-aggregation'],
  }),
  quiz({
    slug: 'quiz-count-not-include',
    prompt: 'A Prisma list page shows each post with "12 comments". Which call fits that page best?',
    options: [
      '`include: { _count: { select: { comments: true } } }` on the posts query',
      '`include: { comments: true }`, then `.length`',
      '`prisma.comment.count()` inside the posts loop',
      '`select: { comments: true }`, then `.length`',
    ],
    answer: 0,
    hints: ['The page needs a number, not the comment rows.'],
    explanation: '`_count` sends one grouped count query for all posts and loads no comment rows. Including the comments (with `include` or `select`) loads every row only to count it, and `count()` in the loop is N+1 again.',
    skills: ['n-plus-one', 'sql-aggregation'],
  }),
  writtenEx({
    slug: 'explain-orm-n-plus-one',
    title: 'Explain: N+1 behind ORM calls',
    prompt: 'In 2–3 sentences, explain how N+1 queries appear in ORM code, how you fix them, and why `Promise.all` around the per-row calls is not a fix.',
    solution:
      'N+1 appears when ORM code loads related data per item: a findFirst or lazy relation read inside a loop or resolver sends one query per row. The fix asks for the relation up front with include/with/relations or a count aggregate, so the statement count stays fixed. Promise.all only runs the N queries at once; the database still receives N.',
    rubric: [
      { id: 'where', label: 'Names a per-row lookup or lazy relation read inside a loop or resolver as the cause.' },
      { id: 'fix', label: 'Fixes it by loading the relation up front (include, with, relations, a join) or with an aggregate.' },
      { id: 'why-not-parallel', label: 'Says Promise.all keeps N queries (only concurrent), so load still grows with rows.' },
    ],
    hints: ['Count the statements for 10 rows and for 1,000 rows in each version.'],
    explanation: 'The statement count is the thing to watch, not the elapsed time on a laptop. A fix that keeps the count constant scales; one that only overlaps N queries hits the database just as hard.',
    skills: ['n-plus-one'],
    difficulty: 2,
    tier: 'core',
  }),
]);
