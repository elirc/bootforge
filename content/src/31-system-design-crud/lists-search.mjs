import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, S, withSchema, USABLE } from './_crud.mjs';

const M = 'lists-search';

const POSTS_SQL =
  'CREATE TABLE posts(id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, status TEXT NOT NULL, title TEXT NOT NULL, comment_count INTEGER NOT NULL DEFAULT 0); ' +
  'CREATE TABLE comments(id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id), body TEXT NOT NULL);';
const POSTS_SEED =
  "db.exec(\"INSERT INTO posts(id, created_at, status, title) VALUES (1, 100, 'published', 'A'), (2, 200, 'draft', 'B'), (3, 200, 'published', 'C'), (4, 300, 'published', 'D'), (5, 300, 'archived', 'E'), (6, 300, 'published', 'F'), (7, 400, 'draft', 'G'), (8, 500, 'published', 'H'), (9, 500, 'published', 'I'), (10, 600, 'draft', 'J')\");";
const P = `${withSchema(POSTS_SQL)} ${POSTS_SEED}`;
const POSTS_DOC = code`
  \`\`\`sql
  CREATE TABLE posts(id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, status TEXT NOT NULL,
    title TEXT NOT NULL, comment_count INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE comments(id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id), body TEXT NOT NULL);
  -- seed (id, created_at, status, title): (1,100,published,A) (2,200,draft,B) (3,200,published,C)
  -- (4,300,published,D) (5,300,archived,E) (6,300,published,F) (7,400,draft,G)
  -- (8,500,published,H) (9,500,published,I) (10,600,draft,J)
  \`\`\`
`;
const ENC = "const enc = (a, b) => Buffer.from(JSON.stringify([a, b])).toString('base64url');";

// ---------- Lesson 1: keyset pagination and counts ----------

const keysetCounts = lesson(
  'keyset-counts',
  'Keyset pagination, counts and denormalized counters',
  `
## What you already know

- **Full-Stack CRUD Patterns** and **API Design & Data Contracts**: limit/offset and cursor pagination, opaque cursors, and returning \`nextCursor\`.
- **Advanced SQL & Data Modeling**: composite indexes, \`EXPLAIN QUERY PLAN\`, and denormalization tradeoffs.
- **System Design Case Studies** (news feed): cursor pagination over merged timelines.
- **This course, module 3**: relative updates (\`n = n + 1\`) inside a transaction.

## Lists get slow in three places

**1. OFFSET.** \`LIMIT 20 OFFSET 100000\` makes the database walk and discard 100,000 rows; page 5,000 is 5,000 times slower than page 1, and rows inserted meanwhile shift the window (duplicates and gaps). **Keyset pagination** remembers where the last page ended and seeks there through an index.

A "newest first" list sorts by \`created_at\`, which is **not unique**. The cursor must be the composite key \`(created_at, id)\` with \`id\` as a tie-breaker, and the predicate must compare both:

\`\`\`sql
SELECT id, created_at FROM posts
WHERE (created_at, id) < (:createdAt, :id)      -- row-value comparison
ORDER BY created_at DESC, id DESC
LIMIT :limit + 1;                                 -- one extra row = "is there a next page?"
\`\`\`

An index on \`(status, created_at, id)\` serves "filter by status, newest first" without sorting.

**2. COUNT(*).** "Showing 1-20 of 3,481,227" requires counting every matching row on every page load. Options: show "next" without a total (the \`limit + 1\` trick), cache or approximate totals, or keep **denormalized counters** (a \`comment_count\` column, a per-status count table).

**3. Counters drift** unless they change **in the same transaction** as the rows they count, with relative updates. Even then, run a periodic repair job that recomputes and fixes them.

${POSTS_DOC}

### Worked example: one keyset page

\`\`\`js
function pageNewest(db, { limit, cursor }) {
  const rows = cursor
    ? db.prepare('SELECT id, created_at FROM posts WHERE (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT ?')
        .all(cursor.createdAt, cursor.id, limit + 1)
    : db.prepare('SELECT id, created_at FROM posts ORDER BY created_at DESC, id DESC LIMIT ?').all(limit + 1);
  const items = rows.slice(0, limit).map((r) => ({ id: r.id, createdAt: r.created_at }));
  const last = items[items.length - 1];
  return { items, next: rows.length > limit ? { createdAt: last.createdAt, id: last.id } : null };
}
\`\`\`

Line by line: with a cursor, the row-value comparison picks rows strictly "after" the last one in \`(created_at DESC, id DESC)\` order, so ties on \`created_at\` are split by \`id\` and nothing is skipped or repeated. Fetching \`limit + 1\` rows tells us whether a next page exists without counting. The cursor is built from the last item actually returned.

### Common mistakes

- A cursor on \`created_at\` alone: rows sharing a timestamp at a page boundary are skipped.
- \`WHERE created_at < ? OR id < ?\` instead of the proper tuple comparison.
- Sorting in one direction and comparing in the other.
- Counters updated outside the write transaction, or with \`SET n = <value read earlier>\`.
`,
  [
    quiz({
      slug: 'quiz-offset-cost',
      prompt: 'An admin list uses LIMIT 50 OFFSET :n. Page 1 takes 4 ms; page 4,000 takes 3 s. Why?',
      options: [
        'The database must read and discard all n skipped rows before returning 50, so cost grows with the page number',
        'Later pages contain bigger rows',
        'The query cache only stores the first few pages, so later pages always have to be computed again from scratch',
        'OFFSET disables indexes completely',
      ],
      answer: 0,
      hints: ['What does the database do with the first 199,950 rows?'],
      skills: ['pagination', 'scalability'],
      explanation:
        'OFFSET is "skip n rows", and skipping still means walking them. Keyset pagination seeks to the cursor position through the index, so every page costs the same.',
    }),
    quiz({
      slug: 'quiz-tiebreak',
      prompt: 'A feed paginates newest-first with cursor = last created_at and WHERE created_at < :cursor. A bulk import created 300 posts with the same created_at. What goes wrong?',
      options: [
        'Posts sharing the boundary timestamp are skipped, including rows not shown yet. Use (created_at, id) as the cursor',
        'Nothing; timestamps are always unique',
        'The query returns duplicates of the boundary posts on the next page, but it never skips any post that was not shown yet',
        'SQLite throws an error for equal timestamps',
      ],
      answer: 0,
      hints: ['Page size 20, 300 rows with the same timestamp: what does page 2 start with?'],
      skills: ['pagination'],
      explanation:
        'Sort keys used for cursors must be unique. Appending the primary key gives a total order, and the tuple comparison (created_at, id) < (?, ?) resumes exactly after the last row shown.',
    }),
    quiz({
      slug: 'quiz-count-slow',
      prompt: 'An issues page shows "1-25 of 2,904,113 issues" and runs SELECT COUNT(*) ... WHERE tenant_id = ? AND status = ? on each load. It is the slowest query in the app. Which change keeps the UX useful and cheap?',
      options: [
        'Drop the exact total (show Next using limit + 1), show a cached or approximate count, or keep per-status counters',
        'Add more RAM so COUNT(*) is faster',
        'Count in JavaScript after loading all matching rows, which avoids running a separate COUNT(*) query on the database',
        'Run the count in a separate HTTP request',
      ],
      answer: 0,
      hints: ['Does the user need the exact number on every page view?'],
      skills: ['pagination', 'scalability'],
      explanation:
        'COUNT(*) must visit every matching index entry (MVCC databases cannot keep an exact row count for free). Most UIs only need "is there more?", and when a total matters, a counter maintained transactionally or refreshed periodically is cheap to read.',
    }),
    quiz({
      slug: 'quiz-limit-plus-one',
      prompt: 'Why does a keyset endpoint fetch limit + 1 rows but return only limit?',
      options: [
        'The extra row shows whether a next page exists, so the API can return nextCursor or null without a COUNT',
        'To prefetch the first row of the next page so the cache already holds it when the user clicks the Next button',
        'Because LIMIT is off by one in SQL',
        'To detect duplicate rows',
      ],
      answer: 0,
      hints: ['How else would you know that the last page is the last?'],
      skills: ['pagination'],
      explanation:
        'If limit + 1 rows come back, there is at least one more row and nextCursor points at the last returned item. Otherwise nextCursor is null and the client stops.',
    }),
    outputEx({
      slug: 'output-row-values',
      prompt: 'This snippet runs real SQLite in memory. Predict exactly what it prints.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE posts(id INTEGER PRIMARY KEY, created_at INTEGER)');
        db.exec('INSERT INTO posts VALUES (1, 100), (2, 200), (3, 200), (4, 200), (5, 300)');
        const ids = (sql, ...p) => db.prepare(sql).all(...p).map((r) => r.id).join(',');
        console.log(ids('SELECT id FROM posts WHERE created_at < ? ORDER BY created_at DESC, id DESC', 200));
        console.log(ids('SELECT id FROM posts WHERE (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC', 200, 3));
      `,
      difficulty: 2,
      hints: ['The cursor is the last row shown: (200, 3).', '(200, 2) < (200, 3) because the second component breaks the tie.'],
      skills: ['pagination'],
      explanation:
        'Comparing only created_at < 200 jumps straight to post 1 and skips post 2, which shares the timestamp but was never shown. The row-value comparison continues with (200, 2) and then (100, 1).',
    }),
    codeEx({
      slug: 'cursor-codec',
      title: 'Opaque cursors',
      prompt: code`
        Cursors are opaque to clients. Export:
        - \`encodeCursor({ createdAt, id })\` → the base64url encoding of \`JSON.stringify([createdAt, id])\` (use \`Buffer\`);
        - \`decodeCursor(s)\` → \`{ createdAt, id }\`, or \`null\` if \`s\` is not a string, does not decode to JSON, or is not an array of exactly two integers.
        Never let a malformed cursor throw: it comes straight from a query string.
      `,
      starter: S('encodeCursor({ createdAt, id })') + '\n' + S('decodeCursor(s)'),
      solution: code`
        export function encodeCursor({ createdAt, id }) {
          return Buffer.from(JSON.stringify([createdAt, id])).toString('base64url');
        }
        export function decodeCursor(s) {
          if (typeof s !== 'string') return null;
          let v;
          try { v = JSON.parse(Buffer.from(s, 'base64url').toString('utf8')); } catch { return null; }
          if (!Array.isArray(v) || v.length !== 2 || !v.every(Number.isInteger)) return null;
          return { createdAt: v[0], id: v[1] };
        }
      `,
      tests: [
        t('round trips', `${ENC} assert.equal(typeof mod.encodeCursor, 'function', 'export encodeCursor'); assert.equal(typeof mod.decodeCursor, 'function', 'export decodeCursor');
          assert.equal(mod.encodeCursor({ createdAt: 500, id: 8 }), enc(500, 8));
          assert.deepStrictEqual(mod.decodeCursor(enc(500, 8)), { createdAt: 500, id: 8 });
          assert.deepStrictEqual(mod.decodeCursor(mod.encodeCursor({ createdAt: 1760000000000, id: 123456 })), { createdAt: 1760000000000, id: 123456 });
          assert.ok(!/[+/=]/.test(mod.encodeCursor({ createdAt: 1, id: 2 })), 'base64url has no + / =');`),
        t('rejects garbage without throwing', `
          const b = (x) => Buffer.from(x).toString('base64url');
          for (const bad of [null, 42, '', '!!!', b('not json'), b('[1]'), b('[1,2,3]'), b('[1,"2"]'), b('[1.5,2]'), b('{"createdAt":1,"id":2}')])
            assert.equal(mod.decodeCursor(bad), null, 'should reject ' + JSON.stringify(bad));`),
      ],
      hints: ["Buffer.from(str).toString('base64url') and Buffer.from(s, 'base64url').", 'Wrap JSON.parse in try/catch and validate the shape.'],
      skills: ['pagination', 'crud-validation'],
      explanation:
        'Opaque cursors let you change the sort key later without breaking clients, and validating them strictly turns a tampered cursor into a clean 400 instead of a 500 or an unexpected query.',
    }),
    codeEx({
      slug: 'page-newest',
      title: 'Keyset pagination on (created_at, id)',
      reviewOf: ref(M, 'keyset-counts', 'list-api'),
      prompt:
        'The tests create the posts table and seed from the lesson. Export `pageNewest(db, { limit, cursor })` where `cursor` is `null` or `{ createdAt, id }`. Order by `created_at DESC, id DESC`, continue strictly after the cursor with a row-value comparison, fetch `limit + 1` rows, and return `{ items: [{ id, createdAt }], next }` where `next` is `{ createdAt, id }` of the last returned item when more rows exist, else `null`.',
      starter: S('pageNewest(db, { limit, cursor })'),
      solution: code`
        export function pageNewest(db, { limit, cursor }) {
          const rows = cursor
            ? db.prepare('SELECT id, created_at FROM posts WHERE (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT ?').all(cursor.createdAt, cursor.id, limit + 1)
            : db.prepare('SELECT id, created_at FROM posts ORDER BY created_at DESC, id DESC LIMIT ?').all(limit + 1);
          const items = rows.slice(0, limit).map((r) => ({ id: r.id, createdAt: r.created_at }));
          const last = items[items.length - 1];
          return { items, next: rows.length > limit ? { createdAt: last.createdAt, id: last.id } : null };
        }
      `,
      tests: [
        t('walks every page exactly once', `${P} assert.equal(typeof mod.pageNewest, 'function', 'export pageNewest');
          const ids = (p) => p.items.map((i) => i.id);
          let p = plain(mod.pageNewest(db, { limit: 3, cursor: null }));
          assert.deepStrictEqual(p, { items: [{ id: 10, createdAt: 600 }, { id: 9, createdAt: 500 }, { id: 8, createdAt: 500 }], next: { createdAt: 500, id: 8 } });
          p = plain(mod.pageNewest(db, { limit: 3, cursor: p.next })); assert.deepStrictEqual(ids(p), [7, 6, 5]); assert.deepStrictEqual(p.next, { createdAt: 300, id: 5 });
          p = plain(mod.pageNewest(db, { limit: 3, cursor: p.next })); assert.deepStrictEqual(ids(p), [4, 3, 2]);
          p = plain(mod.pageNewest(db, { limit: 3, cursor: p.next })); assert.deepStrictEqual(p, { items: [{ id: 1, createdAt: 100 }], next: null });`),
        t('exact fits and concurrent inserts', `${P}
          assert.equal(plain(mod.pageNewest(db, { limit: 10, cursor: null })).next, null, 'exactly 10 rows: no next page');
          const first = plain(mod.pageNewest(db, { limit: 4, cursor: null }));
          db.exec("INSERT INTO posts(id, created_at, status, title) VALUES (11, 700, 'draft', 'new'), (12, 500, 'draft', 'late')");
          const second = plain(mod.pageNewest(db, { limit: 4, cursor: first.next }));
          assert.deepStrictEqual(second.items.map((i) => i.id), [6, 5, 4, 3], 'new rows before the cursor do not shift the page');
          assert.deepStrictEqual(plain(mod.pageNewest(db, { limit: 2, cursor: { createdAt: 500, id: 12 } })).items.map((i) => i.id), [9, 8]);`),
        t("limit 1 walks through equal timestamps", `${P} let p = plain(mod.pageNewest(db, { limit: 1, cursor: { createdAt: 300, id: 6 } })); assert.deepStrictEqual(p, { items: [{ id: 5, createdAt: 300 }], next: { createdAt: 300, id: 5 } }); p = plain(mod.pageNewest(db, { limit: 1, cursor: p.next })); assert.deepStrictEqual(p.items, [{ id: 4, createdAt: 300 }]); p = plain(mod.pageNewest(db, { limit: 2, cursor: p.next })); assert.deepStrictEqual(p.items.map((i) => i.id), [3, 2]); assert.deepStrictEqual(plain(mod.pageNewest(db, { limit: 5, cursor: { createdAt: 100, id: 1 } })), { items: [], next: null });`),
      ],
      hints: ['Two prepared statements: with and without the cursor predicate.', 'WHERE (created_at, id) < (?, ?) with ORDER BY created_at DESC, id DESC.', 'Slice to limit; next exists when you got limit + 1 rows.'],
      skills: ['pagination'],
      explanation:
        'Keyset pages are stable under inserts: rows added "before" the cursor (newer posts) do not push older rows into the next page. Note post 12 (created_at 500, id 12) sorts before post 9 because ties are broken by id descending.',
    }),
    codeEx({
      slug: 'list-index',
      title: 'An index that serves the list query',
      prompt:
        'The tests create the posts table and seed from the lesson. The admin list runs:\n\n```sql\nSELECT id FROM posts WHERE status = ? ORDER BY created_at DESC, id DESC LIMIT 20;\nSELECT id FROM posts WHERE status = ? AND (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT 20;\n```\n\n' +
        'Export `indexSql`, a single `CREATE INDEX` statement on `posts` such that `EXPLAIN QUERY PLAN` for both queries uses an index and **never** needs a temporary B-tree for sorting (`USE TEMP B-TREE FOR ORDER BY`).',
      starter: "export const indexSql = '';\n",
      solution: "export const indexSql = 'CREATE INDEX posts_status_created ON posts(status, created_at, id)';\n",
      tests: [
        t('the planner uses the index without sorting', `${P} assert.equal(typeof mod.indexSql, 'string', 'export a string named indexSql');
          assert.ok(/^\\s*create\\s+index/i.test(mod.indexSql), 'indexSql must be a CREATE INDEX statement');
          db.exec(mod.indexSql);
          const plan = (sql, ...p) => db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...p).map((r) => r.detail).join(' | ');
          const q1 = plan('SELECT id FROM posts WHERE status = ? ORDER BY created_at DESC, id DESC LIMIT 20', 'published');
          const q2 = plan('SELECT id FROM posts WHERE status = ? AND (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT 20', 'published', 500, 8);
          for (const p of [q1, q2]) {
            assert.ok(/USING (COVERING )?INDEX/.test(p), 'plan should use an index: ' + p);
            assert.ok(!/TEMP B-TREE/.test(p), 'plan should not sort in a temp B-tree: ' + p);
          }
          assert.deepStrictEqual(db.prepare('SELECT id FROM posts WHERE status = ? ORDER BY created_at DESC, id DESC LIMIT 3').all('published').map((r) => r.id), [9, 8, 6]);`),
        t("creates exactly one index, on posts", `${P} db.exec(mod.indexSql); assert.deepStrictEqual(db.prepare("SELECT tbl_name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL").all().map((r) => r.tbl_name), ['posts']);`),
        t("keyset results are unchanged by the index", `${P} db.exec(mod.indexSql); const q = 'SELECT id FROM posts WHERE status = ? AND (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT 20'; assert.deepStrictEqual(db.prepare(q).all('published', 500, 8).map((r) => r.id), [6, 4, 3, 1]); assert.deepStrictEqual(db.prepare(q).all('draft', 600, 10).map((r) => r.id), [7, 2]); const plan = db.prepare('EXPLAIN QUERY PLAN ' + q).all('draft', 600, 10).map((r) => r.detail).join(' | '); assert.ok(!/TEMP B-TREE/.test(plan), plan);`),
      ],
      hints: ['Equality columns first, then the sort columns in order.', 'posts(status, created_at, id)'],
      skills: ['schema-design', 'pagination'],
      explanation:
        'With status first, all rows of one status sit together in the index, already ordered by (created_at, id); SQLite walks that slice backwards and stops after 20 entries. Put the sort columns first and it would have to filter; omit them and it would sort every matching row on each request.',
    }),
    codeEx({
      slug: 'status-counts',
      title: 'Filtered counts in one query',
      prompt:
        "The tests create the posts table and seed from the lesson. A tab bar shows counts per status. Export `statusCounts(db)` returning `{ draft, published, archived }` (always all three keys, 0 when none) using **one** `GROUP BY` query instead of one COUNT per tab.",
      starter: S('statusCounts(db)'),
      solution: code`
        export function statusCounts(db) {
          const out = { draft: 0, published: 0, archived: 0 };
          for (const r of db.prepare('SELECT status, COUNT(*) AS n FROM posts GROUP BY status').all()) {
            if (r.status in out) out[r.status] = r.n;
          }
          return out;
        }
      `,
      tests: [
        t('counts every status', `${P} assert.equal(typeof mod.statusCounts, 'function', 'export statusCounts');
          assert.deepStrictEqual(plain(mod.statusCounts(db)), { draft: 3, published: 6, archived: 1 });
          db.exec("DELETE FROM posts WHERE status = 'archived'");
          assert.deepStrictEqual(plain(mod.statusCounts(db)), { draft: 3, published: 6, archived: 0 });
          db.exec('DELETE FROM posts');
          assert.deepStrictEqual(plain(mod.statusCounts(db)), { draft: 0, published: 0, archived: 0 });`),
        t("unknown statuses are ignored", `${P} db.exec("INSERT INTO posts(id, created_at, status, title) VALUES (20, 1, 'deleted', 'x'), (21, 1, 'deleted', 'y'), (22, 1, 'draft', 'z')"); assert.deepStrictEqual(plain(mod.statusCounts(db)), { draft: 4, published: 6, archived: 1 });`),
        t("one GROUP BY query", `${P} const sqls = []; const spy = { prepare: (s) => { sqls.push(s); return db.prepare(s); }, exec: (s) => db.exec(s) }; assert.deepStrictEqual(plain(mod.statusCounts(spy)), { draft: 3, published: 6, archived: 1 }); assert.equal(sqls.length, 1, 'one query'); assert.match(sqls[0], /group\\s+by/i);`),
      ],
      hints: ['SELECT status, COUNT(*) AS n FROM posts GROUP BY status', 'Start from an object with all three keys set to 0.'],
      skills: ['sql-aggregation'],
      explanation:
        'One grouped query scans the data once instead of three times. When even that is too slow (millions of rows per tenant), the same shape moves into a counters table updated on every write, which is the next exercise.',
    }),
    codeEx({
      slug: 'comment-counter',
      title: 'A denormalized counter kept in sync',
      prompt:
        'The tests create the posts/comments tables and seed from the lesson. Export:\n' +
        "- `addComment(db, postId, body)`: in one transaction bump `posts.comment_count` with a relative update (no row changed → throw `Error('post not found')`) and insert the comment; return the new comment id (a number);\n" +
        '- `deleteComment(db, commentId)`: in one transaction delete the comment (use `RETURNING post_id`) and decrement that post\'s counter; return `true`, or `false` if the comment did not exist.\n' +
        'Roll back on any error.',
      starter: S('addComment(db, postId, body)') + '\n' + S('deleteComment(db, commentId)'),
      solution: code`
        export function addComment(db, postId, body) {
          db.exec('BEGIN');
          try {
            if (db.prepare('UPDATE posts SET comment_count = comment_count + 1 WHERE id = ?').run(postId).changes === 0) throw new Error('post not found');
            const id = Number(db.prepare('INSERT INTO comments(post_id, body) VALUES (?, ?)').run(postId, body).lastInsertRowid);
            db.exec('COMMIT');
            return id;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
        export function deleteComment(db, commentId) {
          db.exec('BEGIN');
          try {
            const row = db.prepare('DELETE FROM comments WHERE id = ? RETURNING post_id').get(commentId);
            if (!row) { db.exec('COMMIT'); return false; }
            db.prepare('UPDATE posts SET comment_count = comment_count - 1 WHERE id = ?').run(row.post_id);
            db.exec('COMMIT');
            return true;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('counts follow the rows', `${P} assert.equal(typeof mod.addComment, 'function', 'export addComment'); assert.equal(typeof mod.deleteComment, 'function', 'export deleteComment');
          const count = (id) => db.prepare('SELECT comment_count AS n FROM posts WHERE id = ?').get(id).n;
          const c1 = mod.addComment(db, 3, 'first'); const c2 = mod.addComment(db, 3, 'second'); mod.addComment(db, 4, 'other');
          assert.equal(typeof c1, 'number');
          assert.equal(count(3), 2); assert.equal(count(4), 1);
          assert.equal(mod.deleteComment(db, c1), true);
          assert.equal(mod.deleteComment(db, c1), false);
          assert.equal(count(3), 1);
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments WHERE post_id = 3').get().n, 1);
          assert.equal(mod.deleteComment(db, c2), true); assert.equal(count(3), 0);`),
        t('failures change nothing', `${P}
          assert.throws(() => mod.addComment(db, 99, 'x'), /post not found/);
          assert.throws(() => mod.addComment(db, 3, null), /NOT NULL/);
          ${USABLE}
          assert.equal(db.prepare('SELECT comment_count AS n FROM posts WHERE id = 3').get().n, 0, 'the bump was rolled back');
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments').get().n, 0);`),
        t("deleting on one post leaves the others; a miss leaves no open transaction", `${P} const count = (id) => db.prepare('SELECT comment_count AS n FROM posts WHERE id = ?').get(id).n; mod.addComment(db, 1, 'x'); const c = mod.addComment(db, 2, 'y'); assert.equal(mod.deleteComment(db, c), true); assert.deepStrictEqual([count(1), count(2)], [1, 0]); assert.equal(mod.deleteComment(db, 9999), false); db.exec('BEGIN'); db.exec('ROLLBACK');`),
      ],
      hints: ['Do the relative UPDATE first so its changes tell you whether the post exists.', 'DELETE ... RETURNING post_id gives you the post to decrement.'],
      skills: ['sql-transactions', 'schema-design'],
      explanation:
        'The counter and the rows it counts commit together, so they cannot disagree after a crash; relative updates keep concurrent comments from losing increments. The NOT NULL test proves the rollback: the counter bump happened first and was undone.',
    }),
    codeEx({
      slug: 'fix-drift',
      title: 'Repair drifted counters',
      prompt:
        'Counters drift anyway: an old code path, a manual SQL fix, a bug. The tests create the posts/comments tables and seed from the lesson, then add comments and corrupt some counters. Export `fixCounterDrift(db)` that sets every wrong `comment_count` to the real number of comments in **one** `UPDATE ... RETURNING id` statement (touch only wrong rows) and returns the fixed ids sorted ascending.',
      starter: S('fixCounterDrift(db)'),
      solution: code`
        export function fixCounterDrift(db) {
          return db.prepare(
            'UPDATE posts SET comment_count = (SELECT COUNT(*) FROM comments c WHERE c.post_id = posts.id) ' +
            'WHERE comment_count <> (SELECT COUNT(*) FROM comments c WHERE c.post_id = posts.id) RETURNING id'
          ).all().map((r) => r.id).sort((a, b) => a - b);
        }
      `,
      tests: [
        t('fixes only the wrong rows', `${P} assert.equal(typeof mod.fixCounterDrift, 'function', 'export fixCounterDrift');
          db.exec("INSERT INTO comments(post_id, body) VALUES (3, 'a'), (3, 'b'), (4, 'c'), (8, 'd'); UPDATE posts SET comment_count = 2 WHERE id = 3; UPDATE posts SET comment_count = 5 WHERE id = 4; UPDATE posts SET comment_count = 7 WHERE id = 1");
          assert.deepStrictEqual(plain(mod.fixCounterDrift(db)), [1, 4, 8]);
          assert.deepStrictEqual(plain(db.prepare('SELECT id, comment_count FROM posts WHERE comment_count > 0 ORDER BY id').all()), [{ id: 3, comment_count: 2 }, { id: 4, comment_count: 1 }, { id: 8, comment_count: 1 }]);
          assert.deepStrictEqual(plain(mod.fixCounterDrift(db)), [], 'a second run finds nothing');`),
        t("counts that are too low are fixed too", `${P} db.exec("INSERT INTO comments(post_id, body) VALUES (10, 'a'), (10, 'b'); UPDATE posts SET comment_count = -1 WHERE id = 2"); assert.deepStrictEqual(plain(mod.fixCounterDrift(db)), [2, 10]); assert.deepStrictEqual(plain(db.prepare('SELECT id, comment_count FROM posts WHERE id IN (2, 10) ORDER BY id').all()), [{ id: 2, comment_count: 0 }, { id: 10, comment_count: 2 }]);`),
        t("one UPDATE ... RETURNING statement", `${P} db.exec("INSERT INTO comments(post_id, body) VALUES (4, 'a'); UPDATE posts SET comment_count = 9 WHERE id = 7"); const sqls = []; const spy = { prepare: (s) => { sqls.push(s); return db.prepare(s); }, exec: (s) => { sqls.push(s); return db.exec(s); } }; assert.deepStrictEqual(plain(mod.fixCounterDrift(spy)), [4, 7]); assert.equal(sqls.length, 1, 'one statement'); assert.match(sqls[0], /^\\s*update/i); assert.match(sqls[0], /returning/i);`),
      ],
      hints: ['A correlated subquery counts comments per post.', 'Repeat it in the WHERE clause so correct rows are not rewritten.'],
      skills: ['sql-aggregation'],
      explanation:
        'A repair job is the safety net for denormalized data: run it nightly, alert if it fixes more than a handful of rows (that signals a bug in a write path), and keep it idempotent. Touching only wrong rows keeps the write volume and lock time small.',
    }),
    codeEx({
      slug: 'list-api',
      title: 'Challenge: a list endpoint with filters and cursors',
      difficulty: 3,
      prompt:
        'The tests create the posts table and seed from the lesson. Export `listPosts(db, query)` where `query` holds raw query-string values (strings or undefined): `{ status, limit, cursor }`.\n' +
        "- `limit`: default 20; otherwise it must be all digits (`/^\\d+$/`), then clamp to 1..100; else return `{ status: 400, body: { error: 'invalid limit' } }`;\n" +
        "- `status`: optional; must be `draft`, `published` or `archived`, else `400` `'invalid status'`;\n" +
        "- `cursor`: optional; base64url of `JSON.stringify([createdAt, id])` with two integers, else `400` `'invalid cursor'`;\n" +
        '- check limit, then status, then cursor. Return `{ status: 200, body: { items: [{ id, title, createdAt }], nextCursor } }`, newest first by `(created_at, id)`, filtered by status when given, with `nextCursor` the encoded cursor of the last item when more rows exist, else `null`. All values are bound parameters.',
      starter: S('listPosts(db, query)'),
      solution: code`
        const STATUSES = ['draft', 'published', 'archived'];
        const enc = (c) => Buffer.from(JSON.stringify([c.createdAt, c.id])).toString('base64url');
        function dec(s) {
          try {
            const v = JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
            return Array.isArray(v) && v.length === 2 && v.every(Number.isInteger) ? { createdAt: v[0], id: v[1] } : null;
          } catch { return null; }
        }
        export function listPosts(db, query) {
          let limit = 20;
          if (query.limit !== undefined) {
            if (!/^\\d+$/.test(query.limit)) return { status: 400, body: { error: 'invalid limit' } };
            limit = Math.min(100, Math.max(1, Number(query.limit)));
          }
          if (query.status !== undefined && !STATUSES.includes(query.status)) return { status: 400, body: { error: 'invalid status' } };
          let cursor = null;
          if (query.cursor !== undefined) {
            cursor = dec(query.cursor);
            if (!cursor) return { status: 400, body: { error: 'invalid cursor' } };
          }
          const where = [];
          const params = [];
          if (query.status !== undefined) { where.push('status = ?'); params.push(query.status); }
          if (cursor) { where.push('(created_at, id) < (?, ?)'); params.push(cursor.createdAt, cursor.id); }
          const sql = 'SELECT id, title, created_at FROM posts' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY created_at DESC, id DESC LIMIT ?';
          const rows = db.prepare(sql).all(...params, limit + 1);
          const items = rows.slice(0, limit).map((r) => ({ id: r.id, title: r.title, createdAt: r.created_at }));
          const nextCursor = rows.length > limit ? enc(items[items.length - 1]) : null;
          return { status: 200, body: { items, nextCursor } };
        }
      `,
      tests: [
        t('filters and pages', `${P} ${ENC} assert.equal(typeof mod.listPosts, 'function', 'export listPosts');
          let r = plain(mod.listPosts(db, { status: 'published', limit: '2' }));
          assert.deepStrictEqual(r, { status: 200, body: { items: [{ id: 9, title: 'I', createdAt: 500 }, { id: 8, title: 'H', createdAt: 500 }], nextCursor: enc(500, 8) } });
          r = plain(mod.listPosts(db, { status: 'published', limit: '2', cursor: r.body.nextCursor }));
          assert.deepStrictEqual(r.body.items.map((i) => i.id), [6, 4]);
          r = plain(mod.listPosts(db, { status: 'published', limit: '2', cursor: r.body.nextCursor }));
          assert.deepStrictEqual(r.body, { items: [{ id: 3, title: 'C', createdAt: 200 }, { id: 1, title: 'A', createdAt: 100 }], nextCursor: null });
          r = plain(mod.listPosts(db, {}));
          assert.equal(r.body.items.length, 10); assert.equal(r.body.nextCursor, null);
          assert.deepStrictEqual(plain(mod.listPosts(db, { status: 'draft', cursor: enc(600, 10) })).body.items.map((i) => i.id), [7, 2]);`),
        t('clamps and rejects bad input', `${P} ${ENC}
          assert.equal(plain(mod.listPosts(db, { limit: '0' })).body.items.length, 1, 'limit 0 clamps to 1');
          assert.equal(plain(mod.listPosts(db, { limit: '500' })).body.items.length, 10, 'limit 500 clamps to 100');
          for (const limit of ['-1', '2.5', 'ten', '']) assert.deepStrictEqual(mod.listPosts(db, { limit }), { status: 400, body: { error: 'invalid limit' } });
          assert.deepStrictEqual(mod.listPosts(db, { status: "published' OR 1=1 --" }), { status: 400, body: { error: 'invalid status' } });
          for (const cursor of ['nope', Buffer.from('[1]').toString('base64url'), Buffer.from('["a",1]').toString('base64url')]) assert.deepStrictEqual(mod.listPosts(db, { cursor }), { status: 400, body: { error: 'invalid cursor' } });
          assert.deepStrictEqual(mod.listPosts(db, { limit: 'x', status: 'bad', cursor: 'bad' }).body.error, 'invalid limit', 'limit is checked first');`),
        t("leading zeros, archived posts and status with a cursor", `${P} ${ENC} assert.equal(plain(mod.listPosts(db, { limit: '007' })).body.items.length, 7); assert.deepStrictEqual(plain(mod.listPosts(db, { status: 'archived' })).body, { items: [{ id: 5, title: 'E', createdAt: 300 }], nextCursor: null }); assert.deepStrictEqual(plain(mod.listPosts(db, { status: 'published', cursor: enc(300, 6) })).body.items.map((i) => i.id), [4, 3, 1]); assert.equal(plain(mod.listPosts(db, { limit: '100' })).body.items.length, 10);`),
      ],
      hints: [
        'Validate limit, status and cursor in that order, returning 400 early.',
        'Build the WHERE clause from optional pieces and a params array; never interpolate values.',
        'Fetch limit + 1 rows; encode the last returned item as the next cursor.',
      ],
      skills: ['pagination', 'crud-validation'],
      explanation:
        'This is the production version of the keyset query: strict validation of every query-string value, optional filters composed safely, clamped page sizes so one client cannot ask for a million rows, and opaque cursors. Paired with the (status, created_at, id) index, every page costs the same no matter how deep the client scrolls.',
    }),
    writtenEx({
      slug: 'review-admin-list',
      title: 'Design review: the admin orders list',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'pagination'],
      prompt: code`
        The admin "Orders" page of a marketplace with 50 million orders (about 400k per day) is timing out. The PR under review "optimizes" it:

        \`\`\`js
        app.get('/admin/orders', async (req, res) => {
          const page = Number(req.query.page ?? 1);
          const size = Number(req.query.size ?? 50);
          const where = req.query.status ? "WHERE status = '" + req.query.status + "'" : '';
          const rows = await db.all('SELECT * FROM orders ' + where + ' ORDER BY created_at DESC LIMIT ' + size + ' OFFSET ' + (page - 1) * size);
          const { total } = await db.get('SELECT COUNT(*) AS total FROM orders ' + where);
          res.json({ rows, total, pages: Math.ceil(total / size) });
        });
        // indexes: orders(created_at)
        \`\`\`

        Support staff mostly look at the newest orders, filter by status, and occasionally jump to "orders from last Tuesday". Write a review: the problems, the API and SQL you would accept (including indexes), and how you would handle totals.
      `,
      starter: 'Problems:\n\nAccepted API and SQL:\n\nIndexes:\n\nTotals:\n',
      solution: code`
        Problems: (1) SQL injection through status (string concatenation), and size/page are unbounded (size=1000000). (2) OFFSET pagination gets linearly slower with depth and shifts as 400k new orders arrive per day, so staff see duplicates and gaps. (3) ORDER BY created_at alone is not a total order; ties make pages nondeterministic. (4) SELECT COUNT(*) over up to 50M rows runs on every page load, often slower than the page itself. (5) The only index is orders(created_at), so status filters scan and then sort. (6) SELECT * returns wide rows the table view does not need.
        Accepted API and SQL: GET /admin/orders?status=&limit=&cursor=&before= with limit clamped to 1..100, status validated against an enum, and an opaque cursor encoding (created_at, id). Query: SELECT id, created_at, status, total_cents, customer_id FROM orders WHERE (:status IS NULL OR status = :status) AND (created_at, id) < (:c, :id) ORDER BY created_at DESC, id DESC LIMIT :limit + 1, all values bound. "Jump to last Tuesday" becomes a before=timestamp parameter that starts the keyset at (ts, max id).
        Indexes: orders(status, created_at, id) for filtered lists and orders(created_at, id) for the unfiltered list, so both are index walks with no sort.
        Totals: drop exact totals from the list response; return nextCursor (limit + 1 trick). Where staff need numbers, show per-status counts from a counters table updated in the order-write transaction (or refreshed every minute) and label them as approximate if refreshed.
      `,
      rubric: rubric([
        ['injection-limits', 'Flags the concatenated status (SQL injection) and unbounded page size, requiring bound parameters, an enum check and a clamp.'],
        ['keyset', 'Replaces OFFSET with keyset pagination on (created_at, id) and explains depth cost and shifting pages.'],
        ['tiebreak', 'Notes that created_at alone is not unique and adds id as a tie-breaker.'],
        ['indexes', 'Proposes composite indexes matching the filter and sort order.'],
        ['totals', 'Removes per-request COUNT(*) in favor of has-more, cached or maintained counters.'],
      ]),
      hints: ["Try page=20000 and status=x' OR 1=1 --.", 'What does COUNT(*) cost on 50 million rows?'],
      explanation:
        'Admin lists are where CRUD apps first feel their size. Every problem in the PR has a fix from this lesson: keyset cursors with tie-breakers, matching composite indexes, validated parameters, and counts that do not scan the table on every request.',
    }),
  ],
);

// ---------- Lesson 2: search and reporting ----------

const TOKENIZE_SOL = code`
  const STOP = ['the', 'and', 'of', 'to', 'in', 'for', 'on', 'with'];
  export function tokenize(text) {
    const out = [];
    for (const w of String(text).toLowerCase().split(/[^a-z0-9]+/)) {
      if (w.length >= 2 && !STOP.includes(w) && !out.includes(w)) out.push(w);
    }
    return out;
  }
`;
const TOKENIZE_RULES =
  'lower-case, split on every run of characters other than `a-z0-9`, drop tokens shorter than 2 characters and the stopwords `the, and, of, to, in, for, on, with`, and remove duplicates keeping the first occurrence';
const SALES_SQL =
  'CREATE TABLE sales(id INTEGER PRIMARY KEY, day TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0)); ' +
  'CREATE TABLE daily_sales(day TEXT PRIMARY KEY, orders INTEGER NOT NULL, revenue INTEGER NOT NULL);';
const SUMMARY_SQL = SALES_SQL + ' CREATE TABLE summary_state(name TEXT PRIMARY KEY, last_id INTEGER NOT NULL);';

const searchReporting = lesson(
  'search-reporting',
  'Search indexes and reporting tables',
  `
## What you already know

- **Regex & Text Processing**: splitting and normalizing text.
- **Arrays & Objects** (Systems view): building an index (a \`Map\` from key to ids) like a database does.
- **Advanced SQL & Data Modeling**: \`GROUP BY\`, upserts with \`ON CONFLICT\`, and materialized aggregates.
- **System Design Case Studies** (autocomplete): prefix matching and top-k ranking.

## Why LIKE does not scale

\`WHERE title LIKE '%invoice%'\` cannot use a B-tree index (the leading wildcard means "could start anywhere"), so every search scans every row. At a few thousand rows nobody notices; at millions it is the slowest query in the app.

An **inverted index** flips the data: instead of "document → words", store "word → documents". Searching for \`red shoes\` means intersecting the posting lists for \`red\` and \`shoes\`, touching only documents that contain the words. Real systems (SQLite FTS5, Postgres \`tsvector\`, Elasticsearch) add stemming, ranking and compression; the core idea is the one you will build here. The index must be **updated on every write**: removing a document's old terms is as important as adding new ones.

## OLTP vs reporting

Your CRUD queries are **OLTP**: small, indexed, many per second. Reports are the opposite: "revenue per day for the last year" reads millions of rows. Running them on the primary at 9:00 when the finance team opens the dashboard slows every user. Options:

- a **summary table** (\`daily_sales\`) updated in the same transaction as each sale (always fresh, adds write cost);
- a summary refreshed **incrementally** from a watermark (\`last processed id\`), so each run processes only new rows;
- a read replica or a warehouse for ad-hoc analysis (System Design Fundamentals).

### Worked example: tokenizing

\`\`\`js
${TOKENIZE_SOL}
tokenize('The Red shoes, red SOCKS & a hat'); // ['red', 'shoes', 'socks', 'hat']
\`\`\`

Lower-casing makes search case-insensitive; splitting on non-alphanumerics handles punctuation; dropping one-letter tokens and stopwords keeps posting lists for words like "the" from containing every document; de-duplicating means each document is posted once per term. The same function must be used for documents and queries, or they will never match.

### Common mistakes

- Updating the document but not removing its old terms (stale search results forever).
- Tokenizing queries differently from documents.
- Running heavy reports on the primary during business hours.
- Incremental refreshes that use a timestamp watermark with clock skew, or that ignore updates and deletes to already-summarized rows.
`,
  [
    quiz({
      slug: 'quiz-like-wildcard',
      prompt: "Why can't an ordinary B-tree index on title speed up WHERE title LIKE '%invoice%'?",
      options: [
        'A B-tree is ordered by the start of the value; a leading wildcard can match anywhere, so every entry must be checked',
        'LIKE is case-sensitive',
        'Indexes only work on numbers',
        'It can; the planner just chooses not to, because scanning the whole table happens to be cheaper for a table this small',
      ],
      answer: 0,
      hints: ['Think of finding every word containing "voice" in a dictionary.'],
      skills: ['scalability'],
      explanation:
        "A B-tree can find 'invoice%' (a prefix range), but not '%invoice%'. Full-text indexes solve this by indexing the individual words.",
    }),
    quiz({
      slug: 'quiz-inverted-index',
      prompt: 'An inverted index maps red → {1, 4, 7} and shoes → {4, 7, 9}. Which documents match the query "red shoes" with AND semantics?',
      options: ['4 and 7', '1, 4, 7 and 9', '1 and 9', 'None'],
      answer: 0,
      hints: ['Intersect the two posting lists.'],
      explanation:
        'AND search is set intersection; OR search is union. Starting from the shortest posting list keeps the intersection cheap, which is why rare words make searches fast.',
    }),
    quiz({
      slug: 'quiz-oltp-olap',
      prompt: 'Finance opens a dashboard that runs SUM/GROUP BY over 2 years of orders on the primary database every morning. Checkout latency spikes at the same time. What is the best first fix?',
      options: [
        'Serve the dashboard from summary tables or a replica, so heavy aggregation does not compete with OLTP traffic on the primary',
        'Add an index on every column the dashboard filters or groups by, so all the aggregation queries on the primary run fast enough',
        'Ask finance to open the dashboard later',
        'Cache checkout pages',
      ],
      answer: 0,
      hints: ['Separate the two workloads.'],
      skills: ['system-design', 'scalability'],
      explanation:
        'OLTP and reporting have opposite shapes. Pre-aggregated summary tables answer the dashboard with a few hundred rows; a replica or warehouse moves ad-hoc analysis off the primary entirely.',
    }),
    quiz({
      slug: 'quiz-incremental-summary',
      prompt: 'A refresh job updates daily_sales by processing sales with id greater than the stored watermark. What is a limitation of this design?',
      options: [
        'It only sees new rows: later updates, refunds or deletes of processed sales are missed unless recorded as new rows',
        'It processes every row on every run',
        'It cannot handle more than one sale per day, because the watermark only stores the date of the last processed row',
        'Watermarks only work with UUID primary keys',
      ],
      answer: 0,
      hints: ['What happens when sale 42 is refunded after it was summarized?'],
      skills: ['consistency'],
      explanation:
        'Append-only facts (like ledger entries in System Design Case Studies) make incremental aggregation exact: a refund is a new negative row. When source rows are mutable, combine incremental refreshes with periodic full recomputes or change capture.',
    }),
    outputEx({
      slug: 'output-tokenize',
      prompt: 'Predict exactly what this prints.',
      code: TOKENIZE_SOL.replace(/^export /m, '') + '\n' + code`
        console.log(tokenize('Fix the login bug in iOS 17 - login fails on iOS!').join('|'));
        console.log(tokenize('A to B').length);
      `,
      difficulty: 1,
      hints: ['"17" is two characters; "a", "to", "b" are all dropped.'],
      explanation:
        'Lower-casing turns iOS into ios, the duplicates of login and ios are dropped, "the", "in" and "on" are stopwords, and "-" and "!" are separators. "A to B" leaves nothing: one-letter tokens and a stopword.',
    }),
    fnEx({
      slug: 'tokenize',
      title: 'Tokenize text for search',
      prompt: 'Export `tokenize(text)`: ' + TOKENIZE_RULES + '. Return the array of tokens.',
      fn: 'tokenize',
      cases: [
        { args: ['The Red shoes, red SOCKS & a hat'], expect: ['red', 'shoes', 'socks', 'hat'] },
        { args: ['Invoice #2024-17 for ACME'], expect: ['invoice', '2024', '17', 'acme'] },
        { args: ['  '], expect: [] },
        { args: ['on and on and on'], expect: [] },
        { args: ['naive cafe: café'], expect: ['naive', 'cafe', 'caf'] },
      ],
      starter: S('tokenize(text)'),
      solution: TOKENIZE_SOL,
      hints: ['split(/[^a-z0-9]+/) after toLowerCase().', 'Filter by length, stopwords and "already added".'],
      skills: ['data-transformation', 'regex-basics'],
      explanation:
        'A tokenizer defines what "matches" means for your product. This one is deliberately ASCII-only, which is why café becomes caf; real systems normalize accents (Unicode NFD plus stripping marks) and may stem words so "shoes" matches "shoe".',
    }),
    codeEx({
      slug: 'inverted-index',
      title: 'An inverted index with updates',
      reviewOf: ref(M, 'search-reporting', 'ranked-search'),
      prompt:
        'Export `createIndex()` returning `{ add(id, text), remove(id), search(query) }`, an in-memory inverted index (a plain-JS simulation of a search index):\n' +
        '- tokenize with the rules from the previous exercise (' + TOKENIZE_RULES + ');\n' +
        '- `add` indexes a document; adding an id that already exists **replaces** its old text;\n' +
        '- `remove` deletes a document from every posting list;\n' +
        '- `search` returns the ids (ascending numbers) of documents containing **all** query tokens; a query with no tokens returns `[]`.',
      starter: S('createIndex()'),
      solution: code`
        const STOP = ['the', 'and', 'of', 'to', 'in', 'for', 'on', 'with'];
        function tokenize(text) {
          const out = [];
          for (const w of String(text).toLowerCase().split(/[^a-z0-9]+/)) if (w.length >= 2 && !STOP.includes(w) && !out.includes(w)) out.push(w);
          return out;
        }
        export function createIndex() {
          const postings = new Map();
          const docs = new Map();
          const remove = (id) => {
            for (const term of docs.get(id) ?? []) {
              const set = postings.get(term);
              set.delete(id);
              if (set.size === 0) postings.delete(term);
            }
            docs.delete(id);
          };
          return {
            add(id, text) {
              remove(id);
              const terms = tokenize(text);
              docs.set(id, terms);
              for (const term of terms) {
                if (!postings.has(term)) postings.set(term, new Set());
                postings.get(term).add(id);
              }
            },
            remove,
            search(query) {
              const terms = tokenize(query);
              if (!terms.length) return [];
              const lists = terms.map((term) => postings.get(term) ?? new Set()).sort((a, b) => a.size - b.size);
              return [...lists[0]].filter((id) => lists.every((s) => s.has(id))).sort((a, b) => a - b);
            },
          };
        }
      `,
      tests: [
        t('AND search', `assert.equal(typeof mod.createIndex, 'function', 'export createIndex');
          const ix = mod.createIndex();
          ix.add(1, 'Red running shoes'); ix.add(4, 'red shoes for kids'); ix.add(7, 'Shoes, red and blue'); ix.add(9, 'blue shoes');
          assert.deepStrictEqual(ix.search('red shoes'), [1, 4, 7]);
          assert.deepStrictEqual(ix.search('SHOES'), [1, 4, 7, 9]);
          assert.deepStrictEqual(ix.search('blue red'), [7]);
          assert.deepStrictEqual(ix.search('green'), []);
          assert.deepStrictEqual(ix.search('the and'), []);`),
        t('updates and removals leave no stale postings', `
          const ix = mod.createIndex();
          ix.add(1, 'quarterly invoice draft'); ix.add(2, 'invoice template');
          ix.add(1, 'annual report');
          assert.deepStrictEqual(ix.search('invoice'), [2], 'old text of doc 1 is gone');
          assert.deepStrictEqual(ix.search('annual'), [1]);
          ix.remove(2);
          assert.deepStrictEqual(ix.search('invoice'), []);
          ix.remove(42);
          ix.add(10, 'invoice'); ix.add(3, 'Invoice!');
          assert.deepStrictEqual(ix.search('invoice'), [3, 10], 'numeric order');`),
        t("punctuation, digits and repeated words", "const ix = mod.createIndex(); ix.add(1, 'go go go'); ix.add(2, 'v2 release-notes'); assert.deepStrictEqual(ix.search('go'), [1]); assert.deepStrictEqual(ix.search('release, NOTES!'), [2]); assert.deepStrictEqual(ix.search('v2'), [2]); ix.remove(1); assert.deepStrictEqual(ix.search('go'), []); assert.deepStrictEqual(ix.search('a b'), []);"),
      ],
      hints: ['Keep two maps: term → Set of ids, and id → its terms (needed for removal).', 'add() should call remove(id) first.', 'Intersect starting from the smallest posting list.'],
      skills: ['data-transformation', 'system-design'],
      explanation:
        'The reverse map (id → terms) is what makes updates correct: without it you cannot find the postings to delete, and edited documents keep matching their old words. Intersecting from the smallest set is the classic optimization search engines use.',
    }),
    codeEx({
      slug: 'sql-search',
      title: 'A search index table in SQLite',
      prompt:
        'The tests create:\n\n```sql\nCREATE TABLE posts(id INTEGER PRIMARY KEY, body TEXT NOT NULL);\nCREATE TABLE search_terms(term TEXT NOT NULL, post_id INTEGER NOT NULL REFERENCES posts(id), PRIMARY KEY(term, post_id));\n```\n\n' +
        'Export (tokenize with: ' + TOKENIZE_RULES + '):\n' +
        '- `indexPost(db, id, body)`: in one transaction upsert the post, delete its old terms and insert one row per token;\n' +
        '- `searchPosts(db, query)`: ids (ascending) of posts containing **all** query tokens, using one query with `term IN (...)`, `GROUP BY post_id` and `HAVING COUNT(*) = <number of tokens>`; `[]` for a query without tokens.',
      starter: S('indexPost(db, id, body)') + '\n' + S('searchPosts(db, query)'),
      solution: code`
        const STOP = ['the', 'and', 'of', 'to', 'in', 'for', 'on', 'with'];
        function tokenize(text) {
          const out = [];
          for (const w of String(text).toLowerCase().split(/[^a-z0-9]+/)) if (w.length >= 2 && !STOP.includes(w) && !out.includes(w)) out.push(w);
          return out;
        }
        export function indexPost(db, id, body) {
          db.exec('BEGIN');
          try {
            db.prepare('INSERT INTO posts(id, body) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET body = excluded.body').run(id, body);
            db.prepare('DELETE FROM search_terms WHERE post_id = ?').run(id);
            const ins = db.prepare('INSERT INTO search_terms(term, post_id) VALUES (?, ?)');
            for (const term of tokenize(body)) ins.run(term, id);
            db.exec('COMMIT');
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
        export function searchPosts(db, query) {
          const terms = tokenize(query);
          if (!terms.length) return [];
          const marks = terms.map(() => '?').join(', ');
          return db.prepare('SELECT post_id FROM search_terms WHERE term IN (' + marks + ') GROUP BY post_id HAVING COUNT(*) = ? ORDER BY post_id')
            .all(...terms, terms.length).map((r) => r.post_id);
        }
      `,
      tests: [
        t('indexes, searches and re-indexes', `${withSchema('CREATE TABLE posts(id INTEGER PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE search_terms(term TEXT NOT NULL, post_id INTEGER NOT NULL REFERENCES posts(id), PRIMARY KEY(term, post_id));')}
          assert.equal(typeof mod.indexPost, 'function', 'export indexPost'); assert.equal(typeof mod.searchPosts, 'function', 'export searchPosts');
          mod.indexPost(db, 1, 'Login fails on iOS'); mod.indexPost(db, 2, 'iOS login button is blue'); mod.indexPost(db, 3, 'Android login');
          assert.deepStrictEqual(plain(mod.searchPosts(db, 'login ios')), [1, 2]);
          assert.deepStrictEqual(plain(mod.searchPosts(db, 'LOGIN')), [1, 2, 3]);
          assert.deepStrictEqual(plain(mod.searchPosts(db, 'login login')), [1, 2, 3], 'duplicate query words count once');
          mod.indexPost(db, 1, 'Fixed: signup works');
          assert.deepStrictEqual(plain(mod.searchPosts(db, 'login ios')), [2]);
          assert.deepStrictEqual(plain(mod.searchPosts(db, 'signup')), [1]);
          assert.deepStrictEqual(plain(mod.searchPosts(db, 'on the')), []);
          assert.deepStrictEqual(plain(mod.searchPosts(db, "x') OR 1=1 --")), []);
          assert.equal(db.prepare('SELECT body FROM posts WHERE id = 1').get().body, 'Fixed: signup works');`),
        t("repeated words in a post", `${withSchema('CREATE TABLE posts(id INTEGER PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE search_terms(term TEXT NOT NULL, post_id INTEGER NOT NULL REFERENCES posts(id), PRIMARY KEY(term, post_id));')} mod.indexPost(db, 1, 'bug bug fix'); mod.indexPost(db, 2, 'fix'); assert.deepStrictEqual(plain(mod.searchPosts(db, 'bug fix')), [1]); assert.deepStrictEqual(plain(mod.searchPosts(db, 'fix')), [1, 2]); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM search_terms WHERE post_id = 1').get().n, 2);`),
        t("a failed re-index keeps the old post and terms", `${withSchema('CREATE TABLE posts(id INTEGER PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE search_terms(term TEXT NOT NULL, post_id INTEGER NOT NULL REFERENCES posts(id), PRIMARY KEY(term, post_id));')} mod.indexPost(db, 1, 'alpha beta'); db.exec("CREATE TRIGGER no_terms BEFORE INSERT ON search_terms BEGIN SELECT RAISE(ABORT, 'terms locked'); END"); assert.throws(() => mod.indexPost(db, 1, 'gamma'), /terms locked/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(db.prepare('SELECT body FROM posts WHERE id = 1').get().body, 'alpha beta'); assert.deepStrictEqual(plain(mod.searchPosts(db, 'alpha')), [1]);`),
      ],
      hints: ['Delete old terms before inserting new ones, inside the transaction.', "Build one '?' placeholder per token; bind the tokens and then the count."],
      skills: ['sql-aggregation', 'injection-defense'],
      explanation:
        'HAVING COUNT(*) = n turns a GROUP BY into set intersection: a post qualifies only if it matched every term. The (term, post_id) primary key doubles as the index the IN lookup needs and prevents duplicate postings. SQLite\'s FTS5 extension does all this (plus ranking) for you in production.',
    }),
    codeEx({
      slug: 'record-sale',
      title: 'A summary table updated in the write transaction',
      prompt:
        'The tests create:\n\n```sql\nCREATE TABLE sales(id INTEGER PRIMARY KEY, day TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0));\nCREATE TABLE daily_sales(day TEXT PRIMARY KEY, orders INTEGER NOT NULL, revenue INTEGER NOT NULL);\n```\n\n' +
        'Export `recordSale(db, { id, day, amount })`: in one transaction insert the sale and upsert `daily_sales` for that day (`orders + 1`, `revenue + amount`) with `INSERT ... ON CONFLICT(day) DO UPDATE`. Roll back on any error and rethrow.',
      starter: S('recordSale(db, { id, day, amount })'),
      solution: code`
        export function recordSale(db, { id, day, amount }) {
          db.exec('BEGIN');
          try {
            db.prepare('INSERT INTO sales(id, day, amount) VALUES (?, ?, ?)').run(id, day, amount);
            db.prepare('INSERT INTO daily_sales(day, orders, revenue) VALUES (?, 1, ?) ON CONFLICT(day) DO UPDATE SET orders = orders + 1, revenue = revenue + excluded.revenue').run(day, amount);
            db.exec('COMMIT');
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('keeps the summary in step', `${withSchema(SALES_SQL)} assert.equal(typeof mod.recordSale, 'function', 'export recordSale');
          mod.recordSale(db, { id: 1, day: '2026-10-01', amount: 1200 });
          mod.recordSale(db, { id: 2, day: '2026-10-01', amount: 800 });
          mod.recordSale(db, { id: 3, day: '2026-10-02', amount: 500 });
          assert.deepStrictEqual(plain(db.prepare('SELECT day, orders, revenue FROM daily_sales ORDER BY day').all()), [{ day: '2026-10-01', orders: 2, revenue: 2000 }, { day: '2026-10-02', orders: 1, revenue: 500 }]);`),
        t('failed sales do not count', `${withSchema(SALES_SQL)}
          mod.recordSale(db, { id: 1, day: '2026-10-01', amount: 100 });
          assert.throws(() => mod.recordSale(db, { id: 1, day: '2026-10-01', amount: 100 }), /UNIQUE|PRIMARY KEY/);
          assert.throws(() => mod.recordSale(db, { id: 2, day: '2026-10-01', amount: 0 }), /CHECK/);
          ${USABLE}
          assert.deepStrictEqual(plain(db.prepare('SELECT orders, revenue FROM daily_sales').get()), { orders: 1, revenue: 100 });`),
        t("revenue and orders add up per day", `${withSchema(SALES_SQL)} for (const [id, day, amount] of [[1, 'd1', 5], [2, 'd2', 7], [3, 'd1', 11], [4, 'd1', 1]]) mod.recordSale(db, { id, day, amount }); assert.deepStrictEqual(plain(db.prepare('SELECT day, orders, revenue FROM daily_sales ORDER BY day').all()), [{ day: 'd1', orders: 3, revenue: 17 }, { day: 'd2', orders: 1, revenue: 7 }]); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sales').get().n, 4);`),
      ],
      hints: ['Insert the sale first so a duplicate id fails before the summary moves.', 'ON CONFLICT(day) DO UPDATE SET orders = orders + 1, revenue = revenue + excluded.revenue'],
      skills: ['sql-transactions', 'sql-aggregation'],
      explanation:
        'A synchronously maintained summary is always exactly right and makes the dashboard query trivial. The cost is extra write work and a hot row per day (every sale updates the same daily_sales row), which can become a contention point at high volume. That is when the incremental refresh in the next exercise wins.',
    }),
    codeEx({
      slug: 'refresh-summary',
      title: 'Incremental refresh from a watermark',
      prompt:
        "The tests create `sales`, `daily_sales` (as above) and `summary_state(name TEXT PRIMARY KEY, last_id INTEGER NOT NULL)`. Sales are inserted by the app without touching the summary. Export `refreshSummary(db)` for the job `'daily_sales'`, in one transaction:\n" +
        '- read the watermark (0 if there is no state row);\n' +
        '- aggregate only sales with `id > last_id`, grouped by day, and add them into `daily_sales` (upsert);\n' +
        '- store the new watermark (the highest id processed) and return the number of sales processed (0 when nothing is new, without changing the watermark).',
      starter: S('refreshSummary(db)'),
      solution: code`
        export function refreshSummary(db) {
          db.exec('BEGIN');
          try {
            const state = db.prepare("SELECT last_id FROM summary_state WHERE name = 'daily_sales'").get();
            const last = state ? state.last_id : 0;
            const groups = db.prepare('SELECT day, COUNT(*) AS n, SUM(amount) AS total, MAX(id) AS max_id FROM sales WHERE id > ? GROUP BY day').all(last);
            let processed = 0;
            let maxId = last;
            const up = db.prepare('INSERT INTO daily_sales(day, orders, revenue) VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET orders = orders + excluded.orders, revenue = revenue + excluded.revenue');
            for (const g of groups) {
              up.run(g.day, g.n, g.total);
              processed += g.n;
              maxId = Math.max(maxId, g.max_id);
            }
            if (processed) db.prepare("INSERT INTO summary_state(name, last_id) VALUES ('daily_sales', ?) ON CONFLICT(name) DO UPDATE SET last_id = excluded.last_id").run(maxId);
            db.exec('COMMIT');
            return processed;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('processes only new sales', `${withSchema(SUMMARY_SQL)} assert.equal(typeof mod.refreshSummary, 'function', 'export refreshSummary');
          const summary = () => plain(db.prepare('SELECT day, orders, revenue FROM daily_sales ORDER BY day').all());
          db.exec("INSERT INTO sales VALUES (1, '2026-10-01', 100), (2, '2026-10-01', 50), (3, '2026-10-02', 70)");
          assert.equal(mod.refreshSummary(db), 3);
          assert.deepStrictEqual(summary(), [{ day: '2026-10-01', orders: 2, revenue: 150 }, { day: '2026-10-02', orders: 1, revenue: 70 }]);
          assert.equal(mod.refreshSummary(db), 0);
          assert.equal(db.prepare('SELECT last_id FROM summary_state').get().last_id, 3);
          db.exec("INSERT INTO sales VALUES (4, '2026-10-02', 30), (5, '2026-10-03', 10)");
          assert.equal(mod.refreshSummary(db), 2);
          assert.deepStrictEqual(summary(), [{ day: '2026-10-01', orders: 2, revenue: 150 }, { day: '2026-10-02', orders: 2, revenue: 100 }, { day: '2026-10-03', orders: 1, revenue: 10 }]);
          assert.equal(db.prepare('SELECT last_id FROM summary_state').get().last_id, 5);`),
        t('empty start and rollback', `${withSchema(SUMMARY_SQL)}
          assert.equal(mod.refreshSummary(db), 0);
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM summary_state').get().n, 0);
          db.exec("INSERT INTO sales VALUES (1, '2026-10-01', 100)");
          db.exec("CREATE TRIGGER no_more BEFORE INSERT ON daily_sales BEGIN SELECT RAISE(ABORT, 'summary locked'); END");
          assert.throws(() => mod.refreshSummary(db), /summary locked/);
          ${USABLE}
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM summary_state').get().n, 0, 'watermark not advanced');
          db.exec('DROP TRIGGER no_more');
          assert.equal(mod.refreshSummary(db), 1);`),
        t("the watermark is the highest id across all days", `${withSchema(SUMMARY_SQL)} db.exec("INSERT INTO sales VALUES (10, 'd1', 5), (4, 'd2', 3), (6, 'd1', 1)"); assert.equal(mod.refreshSummary(db), 3); assert.equal(db.prepare('SELECT last_id FROM summary_state').get().last_id, 10); assert.deepStrictEqual(plain(db.prepare('SELECT day, orders, revenue FROM daily_sales ORDER BY day').all()), [{ day: 'd1', orders: 2, revenue: 6 }, { day: 'd2', orders: 1, revenue: 3 }]);`),
      ],
      hints: ['GROUP BY day with COUNT, SUM and MAX(id).', 'Upsert adding excluded.orders and excluded.revenue.', 'Advance the watermark in the same transaction.'],
      skills: ['sql-aggregation', 'sql-transactions'],
      explanation:
        'Moving the watermark in the same transaction as the aggregates makes the job exactly-once: a crash either applies both or neither. The caveat from the quiz applies: an id watermark assumes ids are committed in increasing order and rows are never updated afterwards, which holds for append-only sales but not for every table.',
    }),
    codeEx({
      slug: 'top-days',
      title: 'Query the summary, not the raw rows',
      prompt:
        'The tests create `daily_sales(day TEXT PRIMARY KEY, orders INTEGER NOT NULL, revenue INTEGER NOT NULL)` with data. Export `topDays(db, n)` returning the `n` best days as `[{ day, revenue, orders, avgOrder }]`, ordered by revenue descending, then day ascending; `avgOrder` is `Math.round(revenue / orders)`.',
      starter: S('topDays(db, n)'),
      solution: code`
        export function topDays(db, n) {
          return db.prepare('SELECT day, revenue, orders FROM daily_sales ORDER BY revenue DESC, day ASC LIMIT ?').all(n)
            .map((r) => ({ day: r.day, revenue: r.revenue, orders: r.orders, avgOrder: Math.round(r.revenue / r.orders) }));
        }
      `,
      tests: [
        t('ranks days with ties', `${withSchema('CREATE TABLE daily_sales(day TEXT PRIMARY KEY, orders INTEGER NOT NULL, revenue INTEGER NOT NULL)')} db.exec("INSERT INTO daily_sales VALUES ('2026-10-01', 3, 1000), ('2026-10-02', 7, 2500), ('2026-10-03', 2, 1000), ('2026-10-04', 6, 2500), ('2026-10-05', 1, 10)");
          assert.equal(typeof mod.topDays, 'function', 'export topDays');
          assert.deepStrictEqual(plain(mod.topDays(db, 3)), [
            { day: '2026-10-02', revenue: 2500, orders: 7, avgOrder: 357 },
            { day: '2026-10-04', revenue: 2500, orders: 6, avgOrder: 417 },
            { day: '2026-10-01', revenue: 1000, orders: 3, avgOrder: 333 },
          ]);
          assert.equal(mod.topDays(db, 10).length, 5);
          assert.deepStrictEqual(plain(mod.topDays(db, 0)), []);`),
        t("average order rounds half up", `${withSchema("CREATE TABLE daily_sales(day TEXT PRIMARY KEY, orders INTEGER NOT NULL, revenue INTEGER NOT NULL)")} db.exec("INSERT INTO daily_sales VALUES ('a', 2, 5), ('b', 2, 7), ('c', 3, 10)"); assert.deepStrictEqual(plain(mod.topDays(db, 3)).map((d) => [d.day, d.avgOrder]), [['c', 3], ['b', 4], ['a', 3]]);`),
        t("ties on revenue go to the earlier day", `${withSchema("CREATE TABLE daily_sales(day TEXT PRIMARY KEY, orders INTEGER NOT NULL, revenue INTEGER NOT NULL)")} db.exec("INSERT INTO daily_sales VALUES ('2026-01-10', 1, 100), ('2026-01-02', 4, 100), ('2026-01-05', 1, 50)"); assert.deepStrictEqual(plain(mod.topDays(db, 2)).map((d) => d.day), ['2026-01-02', '2026-01-10']); assert.equal(mod.topDays(db, 10).length, 3);`),
      ],
      hints: ['ORDER BY revenue DESC, day ASC LIMIT ?', 'Compute avgOrder in JS with Math.round.'],
      skills: ['sql-aggregation'],
      explanation:
        'The dashboard reads at most a few hundred summary rows instead of millions of sales, so it is cheap enough to run on every page load. A deterministic tie-breaker (day) keeps the report stable between refreshes.',
    }),
    codeEx({
      slug: 'ranked-search',
      title: 'Challenge: ranked search-as-you-type',
      difficulty: 3,
      prompt:
        'Export `createRankedIndex()` returning `{ add(id, text), remove(id), search(query, limit = 10) }` (an in-memory simulation):\n' +
        '- documents are split into **terms** like the tokenizer (lower-case, split on non-`a-z0-9`, drop tokens shorter than 2 and the stopwords `the, and, of, to, in, for, on, with`) but **keeping duplicates**, so a term can occur several times; `add` replaces an existing id;\n' +
        '- the query is tokenized **with** de-duplication; every query token but the last must appear exactly in the document; the **last** query token matches as a **prefix** (search-as-you-type: `sho` matches `shoes` and `short`);\n' +
        '- score = for each non-last query token, its number of occurrences in the document, plus the total occurrences of all document terms starting with the last token;\n' +
        '- return `[{ id, score }]` for matching documents, sorted by score descending then id ascending, at most `limit` results; `[]` when the query has no tokens.',
      starter: S('createRankedIndex()'),
      solution: code`
        const STOP = ['the', 'and', 'of', 'to', 'in', 'for', 'on', 'with'];
        const terms = (text) => String(text).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !STOP.includes(w));
        export function createRankedIndex() {
          const docs = new Map();
          return {
            add(id, text) {
              const tf = new Map();
              for (const term of terms(text)) tf.set(term, (tf.get(term) ?? 0) + 1);
              docs.set(id, tf);
            },
            remove(id) { docs.delete(id); },
            search(query, limit = 10) {
              const q = [...new Set(terms(query))];
              if (!q.length) return [];
              const exact = q.slice(0, -1);
              const prefix = q[q.length - 1];
              const out = [];
              for (const [id, tf] of docs) {
                if (!exact.every((term) => tf.has(term))) continue;
                let prefixScore = 0;
                for (const [term, n] of tf) if (term.startsWith(prefix)) prefixScore += n;
                if (prefixScore === 0) continue;
                out.push({ id, score: exact.reduce((s, term) => s + tf.get(term), 0) + prefixScore });
              }
              return out.sort((a, b) => b.score - a.score || a.id - b.id).slice(0, limit);
            },
          };
        }
      `,
      tests: [
        t('prefix matching and ranking', `assert.equal(typeof mod.createRankedIndex, 'function', 'export createRankedIndex');
          const ix = mod.createRankedIndex();
          ix.add(1, 'Red shoes. Red red!');
          ix.add(2, 'red short shorts');
          ix.add(3, 'blue shoes and shoe laces');
          ix.add(4, 'Red hat');
          assert.deepStrictEqual(ix.search('red sho'), [{ id: 1, score: 4 }, { id: 2, score: 3 }]);
          assert.deepStrictEqual(ix.search('sho'), [{ id: 2, score: 2 }, { id: 3, score: 2 }, { id: 1, score: 1 }]);
          assert.deepStrictEqual(ix.search('re'), [{ id: 1, score: 3 }, { id: 2, score: 1 }, { id: 4, score: 1 }]);
          assert.deepStrictEqual(ix.search('re', 2), [{ id: 1, score: 3 }, { id: 2, score: 1 }]);
          assert.deepStrictEqual(ix.search('blue red'), []);
          assert.deepStrictEqual(ix.search('the'), []);`),
        t('updates and removals', `
          const ix = mod.createRankedIndex();
          ix.add(5, 'invoice invoice draft'); ix.add(6, 'invoice final');
          assert.deepStrictEqual(ix.search('inv'), [{ id: 5, score: 2 }, { id: 6, score: 1 }]);
          ix.add(5, 'receipt');
          assert.deepStrictEqual(ix.search('inv'), [{ id: 6, score: 1 }]);
          ix.remove(6);
          assert.deepStrictEqual(ix.search('inv'), []);
          assert.deepStrictEqual(ix.search('rec'), [{ id: 5, score: 1 }]);
          assert.deepStrictEqual(ix.search('final invoice'), []);`),
        t("the last word is a prefix even when it is whole; query words dedupe", "const ix = mod.createRankedIndex(); ix.add(1, 'shoe shoes'); ix.add(2, 'shoe'); assert.deepStrictEqual(ix.search('shoe'), [{ id: 1, score: 2 }, { id: 2, score: 1 }]); assert.deepStrictEqual(ix.search('shoe shoe'), [{ id: 1, score: 2 }, { id: 2, score: 1 }]); assert.deepStrictEqual(ix.search('shoes shoe'), [{ id: 1, score: 3 }]);"),
      ],
      hints: [
        'Store a term-frequency Map per document; add() simply replaces it.',
        'De-duplicate query tokens; split them into exact tokens and the last (prefix) token.',
        'Sort with (b.score - a.score) || (a.id - b.id).',
      ],
      skills: ['data-transformation', 'system-design'],
      explanation:
        'This combines the inverted-index idea with the autocomplete ranking from System Design Case Studies: exact matches filter, the prefix keeps results useful while the user is still typing, and term frequency is the simplest relevance signal. A production index would keep a sorted term dictionary (or a trie) so the prefix lookup does not scan every document.',
    }),
    writtenEx({
      slug: 'review-reporting-plan',
      title: 'Design review: search and dashboards for a help desk',
      format: 'project',
      difficulty: 2,
      skills: ['system-design', 'scalability'],
      prompt: code`
        A help-desk SaaS (shared Postgres, 1,200 tenants, 30 million tickets, 60k new tickets per day) has two complaints:
        1. Ticket search uses \`WHERE tenant_id = $1 AND (subject ILIKE '%' || $2 || '%' OR body ILIKE '%' || $2 || '%')\` and takes 4-9 s for big tenants.
        2. The manager dashboard ("tickets opened/closed per day per agent, last 90 days", "median first-response time") runs GROUP BY queries over raw tickets on the primary every time a manager opens it, and CRUD latency spikes on Monday mornings.

        Write a design note: how you would implement search (indexing, updates when tickets change, tenant isolation, relevance), how you would serve the dashboard (summary tables, refresh strategy, freshness the product can accept), and how you would roll both out safely. The app cannot run your design; this is a written exercise.
      `,
      starter: 'Search:\n\nDashboard:\n\nRollout:\n',
      solution: code`
        Search: replace ILIKE scans with a full-text index. In Postgres: a tsvector column (subject weighted higher than body) maintained on insert/update, with a GIN index; queries use to_tsquery with a mandatory tenant_id filter (a composite index or partitioning by tenant keeps big tenants fast). Updates re-index the ticket in the same transaction (or via a trigger) so edits and deletions never leave stale results. If search outgrows Postgres, ship ticket changes through an outbox to a search service with per-tenant index aliases, accepting a few seconds of lag. Relevance: rank with ts_rank plus recency; prefix match on the last word for search-as-you-type.
        Dashboard: create summary tables such as agent_daily(tenant_id, agent_id, day, opened, closed, first_response_ms_hist) keyed per day. Refresh incrementally every 5 minutes from a watermark on an append-only ticket_events table (opened, assigned, replied, closed), so updates to tickets become new events rather than missed changes; run a nightly full rebuild of the last 7 days to correct late or out-of-order events. Medians come from per-day histograms (or sketches) rather than scanning raw rows. Serve the dashboard only from summaries (or a read replica for drill-downs), never from the primary's raw tables. Product accepts "updated 5 minutes ago", shown on the page.
        Rollout: build summaries and the search index behind flags; backfill with resumable batches; shadow-compare dashboard numbers against the old queries for a week and search results on a sample of queries; enable per tenant (largest tenants first, since they hurt most), with a kill switch back to the old path.
      `,
      rubric: rubric([
        ['fulltext', 'Replaces leading-wildcard ILIKE with a full-text or inverted index and explains why the scan is slow.'],
        ['index-updates', 'Keeps the search index in sync on updates and deletes, transactionally or via an outbox with stated lag.'],
        ['tenant-scope', 'Keeps tenant isolation and performance in search (tenant filter, composite index or per-tenant index).'],
        ['summaries', 'Serves the dashboard from summary tables with an explicit refresh strategy and acceptable freshness.'],
        ['mutable-source', 'Handles changes to already-summarized data (events table, periodic rebuild).'],
        ['safe-rollout', 'Rolls out with backfill, shadow comparison and flags or a kill switch.'],
      ]),
      hints: ['What does each design cost on writes, and how fresh must the result be?', 'Tickets change after creation; what does that mean for an incremental refresh?'],
      explanation:
        'Search and reporting are the two places where CRUD apps outgrow "just query the table". The answer is always a derived structure (an index or a summary) plus a clear plan for keeping it in sync and proving it correct before switching.',
    }),
  ],
);

export default module_(M, 'Lists, search and reporting', [keysetCounts, searchReporting]);
