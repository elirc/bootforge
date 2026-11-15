import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, DB, SPY, SEED_MD, q, J } from './_da.mjs';

const M = 'n-plus-one';

const NORMALIZE = code`
  function normalizeSql(sql) {
    return sql
      .replace(/'(?:[^']|'')*'/g, '?')
      .replace(/\\s+/g, ' ')
      .trim()
      .replace(/\\b\\d+(?:\\.\\d+)?\\b/g, '?')
      .replace(/\\(\\s*\\?(?:\\s*,\\s*\\?)*\\s*\\)/g, '(?)');
  }
`;

const POSTS_WITH_AUTHORS = q("SELECT p.id, p.title, u.id AS uid, u.display_name FROM posts p JOIN users u ON u.id = p.author_id WHERE p.deleted_at IS NULL ORDER BY p.id")
  .map((r) => ({ id: r.id, title: r.title, author: { id: r.uid, displayName: r.display_name } }));

// ---------- Lesson 1: detecting N+1 ----------

const detecting = lesson('detecting-n-plus-one', 'Spotting N+1 queries', `
## The shape of the problem

You list 20 posts and show each author's name. The code looks innocent:

\`\`\`js
const posts = db.prepare('SELECT * FROM posts LIMIT 20').all();   // 1 query
for (const post of posts) {
  post.author = db.prepare('SELECT * FROM users WHERE id = ?').get(post.author_id); // 20 queries
}
\`\`\`

That is **1 + N** queries: one for the list and one per row. With lazy relations it is even harder to see, because the query hides inside \`post.author\`. Each query may take only a millisecond locally, but against a real database server each one is a network round trip, and the page gets slower as the list grows.

## How to detect it

Log every statement, then look for the same query shape repeated many times. To compare shapes, **normalize** the SQL: replace literals with \`?\`, collapse whitespace, and collapse \`IN (?, ?, ?)\` to \`IN (?)\`.

### Worked example: reading a query log

\`\`\`text
SELECT * FROM posts WHERE deleted_at IS NULL LIMIT ?
SELECT * FROM users WHERE id = ?
SELECT * FROM users WHERE id = ?
SELECT * FROM users WHERE id = ?
... (17 more)
\`\`\`

Group by normalized SQL and count: the posts query appears once, the users query 20 times. A count that **equals the number of parent rows** is the fingerprint of N+1. Run the page with 5 rows and then 50: if the query count changes, the code queries per row.

## Guarding against regressions

The reliable defense is a test that asserts a **query budget**: "listing posts with authors runs at most 2 queries, whatever the page size". Wrap the database in a counter, run the code, and assert the count.

### Common mistakes

- Testing with one or two rows, where N+1 looks like 2 or 3 queries and nobody notices.
- Counting \`prepare\` calls instead of executions. A prepared statement reused in a loop still runs N times.
- Normalizing too little (\`id = 1\` and \`id = 2\` look different) or too much (different tables look the same).
`, [
  quiz({
    slug: 'quiz-count-queries',
    prompt: 'A page lists 25 posts. For each post it reads the lazy `post.author` and the lazy `post.comments`. How many queries run?',
    options: ['51', '26', '3', '25'],
    answer: 0,
    hints: ['One for the list, then two per post.'],
    explanation: 'One query loads the list, then each of the 25 posts triggers an author query and a comments query: 1 + 25 + 25 = 51. With eager loading (one IN query per relation) the same page needs 3 queries.',
  }),
  outputEx({
    slug: 'output-query-log',
    title: 'Counting hidden queries',
    code: code`
      const log = [];
      const users = { 1: 'Ada', 2: 'Grace' };
      const db = {
        posts: () => { log.push('SELECT posts'); return [{ id: 1, a: 1 }, { id: 2, a: 2 }, { id: 3, a: 1 }]; },
        user: (id) => { log.push('SELECT user ' + id); return users[id]; },
      };
      const posts = db.posts();
      const names = posts.map((p) => db.user(p.a));
      console.log(names.join(', '));
      console.log(log.length);
      const unique = [...new Set(posts.map((p) => p.a))];
      console.log(unique.length + 1);
    `,
    hints: ['Count one log entry per call.'],
    explanation: 'The map calls `db.user` once per post, so three posts give 1 + 3 = 4 queries, even though only two distinct users exist. Loading the distinct author ids in one batch would need just 2 queries.',
  }),
  fnEx({
    slug: 'normalize-sql',
    title: 'Normalize SQL for grouping',
    prompt: 'Export `normalizeSql(sql)` that turns a statement into its "shape", in this order:\n\n' +
      '1. replace each single-quoted string literal (where `\'\'` is an escaped quote inside it) with `?`;\n' +
      '2. collapse runs of whitespace to one space and trim;\n' +
      '3. replace standalone numbers (`42`, `10.5`) with `?` (digits inside names like `t1` stay);\n' +
      '4. collapse any parenthesized list made only of placeholders, such as `(?, ?,?)`, to `(?)`.',
    fn: 'normalizeSql',
    cases: [
      { args: ['SELECT * FROM users   WHERE id = 7'], expect: 'SELECT * FROM users WHERE id = ?' },
      { args: ["SELECT * FROM users WHERE email = 'o''brien@x.io'"], expect: 'SELECT * FROM users WHERE email = ?' },
      { args: ['SELECT * FROM t1 WHERE id IN (1, 2, 3)'], expect: 'SELECT * FROM t1 WHERE id IN (?)' },
      { args: ['  SELECT id\n  FROM posts WHERE views > 10.5 AND author_id = ?  '], expect: 'SELECT id FROM posts WHERE views > ? AND author_id = ?' },
      { args: ['SELECT * FROM users WHERE id IN (?,?, ?)'], expect: 'SELECT * FROM users WHERE id IN (?)' },
      { args: ["SELECT * FROM posts WHERE title = 'Top 10 tips' LIMIT 5"], expect: 'SELECT * FROM posts WHERE title = ? LIMIT ?' },
    ],
    starter: S('normalizeSql(sql)'),
    solution: NORMALIZE.replace('function normalizeSql', 'export function normalizeSql'),
    hints: ['Strings first, so digits inside them disappear with them: `/\'(?:[^\']|\'\')*\'/g`.', '`\\b\\d+(?:\\.\\d+)?\\b` matches numbers but not the `1` in `t1`, because there is no word boundary between `t` and `1`.', 'A list of placeholders: `/\\(\\s*\\?(?:\\s*,\\s*\\?)*\\s*\\)/g`.'],
    explanation: 'Normalization turns thousands of concrete statements into a handful of shapes. Removing strings first matters: `\'Top 10 tips\'` must vanish as a whole, not leave a stray `?` from its digits. Collapsing IN lists makes batches of different sizes count as one shape.',
    skills: ['regex-basics', 'observability'],
  }),
  fnEx({
    slug: 'detect-n-plus-one',
    title: 'Find repeated query shapes',
    prompt: 'Export `detectNPlusOne(log, threshold)`. `log` is an array of SQL strings in execution order. Normalize each one exactly as in the previous exercise (include your `normalizeSql` in this file), count each shape, and return `[{ sql, count }]` for shapes with `count >= threshold`, sorted by count descending, then by `sql` ascending.',
    fn: 'detectNPlusOne',
    cases: [
      { args: [['SELECT * FROM posts LIMIT 3', 'SELECT * FROM users WHERE id = 1', 'SELECT * FROM users WHERE id = 2', 'SELECT * FROM users WHERE id = 1'], 3], expect: [{ sql: 'SELECT * FROM users WHERE id = ?', count: 3 }] },
      { args: [['SELECT * FROM posts', 'SELECT * FROM users WHERE id IN (1, 2)', 'SELECT * FROM comments WHERE post_id IN (1, 2, 3)'], 2], expect: [] },
      { args: [["SELECT * FROM tags WHERE name = 'a'", 'SELECT * FROM users WHERE id = 4', "SELECT * FROM tags WHERE name = 'b'", 'SELECT * FROM users WHERE id = 5'], 2],
        expect: [{ sql: 'SELECT * FROM tags WHERE name = ?', count: 2 }, { sql: 'SELECT * FROM users WHERE id = ?', count: 2 }] },
      { args: [['SELECT 1', 'SELECT 2', 'SELECT * FROM a WHERE x = 1', 'SELECT 3'], 2], expect: [{ sql: 'SELECT ?', count: 3 }] },
    ],
    starter: S('detectNPlusOne(log, threshold)'),
    solution: NORMALIZE + '\n\n' + code`
      export function detectNPlusOne(log, threshold) {
        const counts = new Map();
        for (const sql of log) {
          const shape = normalizeSql(sql);
          counts.set(shape, (counts.get(shape) ?? 0) + 1);
        }
        return [...counts]
          .filter(([, count]) => count >= threshold)
          .map(([sql, count]) => ({ sql, count }))
          .sort((a, b) => b.count - a.count || (a.sql < b.sql ? -1 : a.sql > b.sql ? 1 : 0));
      }
    `,
    hints: ['Count shapes in a `Map`.', 'Sort with `b.count - a.count`, falling back to comparing the strings.'],
    explanation: 'Once queries are normalized, N+1 detection is a group-and-count. Batched queries (`IN (...)`) stay at one each regardless of size, while per-row lookups pile up, which is exactly the signal you want.',
    skills: ['data-transformation', 'observability'],
  }),
  stepsEx({
    slug: 'worked-find-the-loop',
    title: 'From log to loop',
    prompt: 'A dashboard is slow. You enable query logging for one page load and investigate.',
    steps: [
      { text: 'The log has 103 statements. Normalized and counted: `SELECT * FROM projects WHERE org_id = ?` x1, `SELECT * FROM users WHERE id = ?` x51, `SELECT COUNT(*) FROM tasks WHERE project_id = ?` x51.',
        question: 'The page shows 51 projects. What does that suggest?', options: ['Two per-project lookups: owner and task count', 'The database is slow', 'The projects query is missing an index on owner_id'], answer: 0 },
      { text: 'Both repeated shapes run exactly once per project. That is two N+1 patterns: the owner (`users WHERE id = ?`) and the task count. Searching the code for the template that renders each project finds `project.owner.name` (a lazy relation) and `countTasks(project.id)`.',
        question: 'How many queries would the page need if both were batched?', options: ['3', '1', '51'], answer: 0 },
      { text: 'Batch the owners with one `IN (...)` query and the counts with one `GROUP BY project_id` query: 1 + 1 + 1 = 3 queries, no matter how many projects there are.',
        question: 'How do you stop this from coming back?', options: ['A test asserting the page runs at most 3 queries with many projects', 'A comment in the template', 'Adding an index on users.id so that each of the per-project lookups gets faster'], answer: 0 },
      { text: 'Add a query-budget test: seed 50+ projects, wrap the database in a counter, render, and assert `count <= 3`. Seeding many rows matters, because with one project the N+1 version also looks cheap.' },
    ],
    hints: ['Compare the repeat counts with the number of rows on the page.'],
    explanation: 'Logs reveal N+1 by repetition that tracks row count. The fix is batching per relation, and the guard is a budget test seeded with enough rows to make per-row querying visible.',
  }),
  spotEx({
    slug: 'spot-loop-query',
    title: 'The page that grows slower',
    prompt: 'The posts page runs 11 queries for 10 posts and 51 for 50 posts. Click the line responsible for the per-row queries.',
    code: code`
      function listPosts(db) {
        const posts = db.prepare('SELECT * FROM posts WHERE deleted_at IS NULL ORDER BY id').all();
        const findUser = db.prepare('SELECT id, display_name FROM users WHERE id = ?');
        return posts.map((p) => ({
          id: p.id,
          title: p.title,
          author: findUser.get(p.author_id),
        }));
      }`,
    bugLines: [7],
    hints: ['Preparing a statement once does not mean it runs once.'],
    explanation: 'Line 7 executes the user query inside `map`, once per post. Preparing it on line 3 only saves parsing; it still runs N times. Load all distinct author ids with one `IN (...)` query (or a JOIN) and look authors up from a Map.',
    skills: ['debugging', 'n-plus-one'],
  }),
  codeEx({
    slug: 'query-counter',
    title: 'A query-counting wrapper',
    prompt: 'Export `createQueryCounter(db)` returning `{ db, count(), log(), reset() }`. The returned `db` wraps the real one: `prepare(sql)` returns a statement whose `all`, `get`, and `run` delegate to the real statement and record `sql` once per **execution**; `exec(sql)` delegates without recording. `count()` is the number of executions, `log()` returns a **copy** of the recorded SQL strings, and `reset()` clears them.',
    starter: S('createQueryCounter(db)'),
    solution: code`
      export function createQueryCounter(db) {
        let entries = [];
        const wrapped = {
          exec: (sql) => db.exec(sql),
          prepare(sql) {
            const stmt = db.prepare(sql);
            const wrap = (method) => (...args) => {
              entries.push(sql);
              return stmt[method](...args);
            };
            return { all: wrap('all'), get: wrap('get'), run: wrap('run') };
          },
        };
        return {
          db: wrapped,
          count: () => entries.length,
          log: () => [...entries],
          reset: () => { entries = []; },
        };
      }
    `,
    tests: [
      t('counts executions, not prepares', `${has('createQueryCounter')}${DB}
        const c = mod.createQueryCounter(db);
        const stmt = c.db.prepare('SELECT display_name FROM users WHERE id = ?');
        assert.equal(c.count(), 0);
        assert.equal(stmt.get(1).display_name, 'Ada Lovelace');
        stmt.get(2);
        assert.equal(c.db.prepare('SELECT COUNT(*) AS n FROM posts').all()[0].n, 6);
        assert.equal(c.count(), 3);
        assert.deepStrictEqual(c.log(), ['SELECT display_name FROM users WHERE id = ?', 'SELECT display_name FROM users WHERE id = ?', 'SELECT COUNT(*) AS n FROM posts']);`),
      t('run, exec, copy, reset', `${has('createQueryCounter')}${DB}
        const c = mod.createQueryCounter(db);
        c.db.exec('BEGIN');
        const info = c.db.prepare('UPDATE posts SET views = views + 1 WHERE id = ?').run(1);
        c.db.exec('COMMIT');
        assert.equal(info.changes, 1);
        assert.equal(c.count(), 1, 'exec is not counted');
        c.log().push('junk');
        assert.equal(c.log().length, 1, 'log() must return a copy');
        c.reset();
        assert.equal(c.count(), 0);
        assert.deepStrictEqual(c.log(), []);`),
      t('statements prepared before reset keep counting into the new log', `${has('createQueryCounter')}${DB}
        const c = mod.createQueryCounter(db);
        const s = c.db.prepare('SELECT 1 AS x');
        s.get();
        c.reset();
        s.all();
        assert.equal(c.count(), 1);
        assert.deepStrictEqual(c.log(), ['SELECT 1 AS x']);
        const other = mod.createQueryCounter(db);
        assert.equal(other.count(), 0, 'counters are independent');`),
    ],
    hints: ['Wrap each statement method in a function that records, then delegates.', 'Store entries in an array you can replace on `reset`.'],
    explanation: 'Counting at execution time catches the common case of a statement prepared once and run in a loop. This tiny wrapper is all a query-budget test needs, and the same idea powers ORM query logs and APM tools.',
    skills: ['observability', 'higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-with-log',
    title: 'Assemble a logging wrapper',
    prompt: 'Arrange the lines into `withLog(db, log)`, which records each statement execution.',
    lines: [
      'function withLog(db, log) {',
      '  return {',
      '    prepare(sql) {',
      '      const stmt = db.prepare(sql);',
      '      const wrap = (method) => (...args) => { log.push(sql); return stmt[method](...args); };',
      "      return { all: wrap('all'), get: wrap('get'), run: wrap('run') };",
      '    },',
      '  };',
      '}',
    ],
    distractors: ['      log.push(sql);'],
    hints: ['Prepare the real statement before wrapping it.', 'Where should logging happen so a reused statement is counted every time?'],
    explanation: 'Logging inside the wrapped method records each execution. The distractor would log at prepare time, so a statement prepared once and run 50 times would be logged once, hiding exactly the N+1 pattern you are looking for.',
    skills: ['higher-order-functions', 'observability'],
  }),
  matchEx({
    slug: 'match-symptoms',
    title: 'Query log symptoms',
    prompt: 'Match each observation with its most likely cause.',
    pairs: [
      ['query count grows with page size', 'a per-row lookup (N+1)'],
      ['same shape repeated with different ids', 'a relation loaded inside a loop'],
      ['constant 2 queries for any page size', 'eager loading with an IN batch'],
      ['one query, parent columns repeated per child', 'a JOIN on a has-many relation'],
      ['a query runs during JSON serialization', 'an enumerable lazy getter'],
    ],
    hints: ['Batched loading does not depend on how many rows there are.'],
    explanation: 'Each fix and bug has a fingerprint in the query log. Learning to read them turns "the page is slow" into a specific line of code to change.',
  }),
  codeEx({
    slug: 'query-budget',
    title: 'Fail fast on a blown budget',
    prompt: 'Export `withQueryBudget(db, max)` returning a wrapped database (`prepare` and `exec`, like the counter) that allows at most `max` statement executions. The execution that would exceed the budget throws `Error("query budget exceeded: <n> > <max>")` (where `n` is the attempted count) **without** running. `exec` is not counted. The wrapper also has `used()` returning the number of executions so far.',
    starter: S('withQueryBudget(db, max)'),
    solution: code`
      export function withQueryBudget(db, max) {
        let n = 0;
        return {
          used: () => n,
          exec: (sql) => db.exec(sql),
          prepare(sql) {
            const stmt = db.prepare(sql);
            const wrap = (method) => (...args) => {
              if (n + 1 > max) throw new Error('query budget exceeded: ' + (n + 1) + ' > ' + max);
              n++;
              return stmt[method](...args);
            };
            return { all: wrap('all'), get: wrap('get'), run: wrap('run') };
          },
        };
      }
    `,
    tests: [
      t('allows up to max, then throws', `${has('withQueryBudget')}${DB}
        const b = mod.withQueryBudget(db, 2);
        const stmt = b.prepare('SELECT display_name FROM users WHERE id = ?');
        stmt.get(1);
        stmt.get(2);
        assert.equal(b.used(), 2);
        assert.throws(() => stmt.get(4), /query budget exceeded: 3 > 2/);
        assert.equal(b.used(), 2);`),
      t('blocked statements do not run', `${has('withQueryBudget')}${DB}
        const b = mod.withQueryBudget(db, 0);
        b.exec('SELECT 1');
        assert.throws(() => b.prepare("UPDATE users SET display_name = 'X' WHERE id = 1").run(), /budget/);
        assert.equal(db.prepare('SELECT display_name FROM users WHERE id = 1').get().display_name, 'Ada Lovelace');`),
      t('the budget is shared and failed attempts do not use it', `${has('withQueryBudget')}${DB}
        const b = mod.withQueryBudget(db, 3);
        const s1 = b.prepare('SELECT 1 AS x');
        const s2 = b.prepare('SELECT 2 AS y');
        s1.get(); s2.all(); s1.get();
        assert.equal(b.used(), 3);
        assert.throws(() => s2.get(), /query budget exceeded: 4 > 3/);
        assert.throws(() => s1.get(), /query budget exceeded: 4 > 3/);
        assert.equal(b.used(), 3);`),
    ],
    hints: ['Check the budget before calling the real method.', "Keep one counter for the whole wrapper, shared by every statement it prepares; check `n + 1 > max` first, and only then increment and run."],
    explanation: 'In development or tests, a hard budget turns an invisible N+1 into an immediate exception pointing at the query that crossed the line. Checking before executing means a blocked write never happens.',
    skills: ['observability'],
  }),
  codeEx({
    slug: 'n-plus-one-test',
    title: 'Challenge: a test that catches N+1',
    difficulty: 3,
    format: 'test-writing',
    prompt: SEED_MD + '\n\nExport an `async` function `checkPostsWithAuthors(candidate, makeDb)`. `makeDb()` returns a fresh database with the seed above. `candidate(db)` should return every **non-deleted** post ordered by id as `{ id, title, author: { id, displayName } }`, using **at most 2 queries no matter how many posts exist**.\n\n' +
      'Your function must throw if the candidate returns wrong data or breaks the query budget, and return normally otherwise. Count executions yourself by wrapping the database (`prepare` returning `all`/`get`/`run` that count; also pass `exec` through). Hint: insert extra posts so per-row querying cannot hide.\n\n' +
      'The grader runs a JOIN version and a batched version (both correct), plus an N+1 version, a version that leaks deleted posts, one with wrong authors, and one that runs 3 queries.',
    starter: "import assert from 'node:assert/strict';\n\nexport async function checkPostsWithAuthors(candidate, makeDb) {\n  // your code here\n}\n",
    solution: code`
      import assert from 'node:assert/strict';

      function counting(db) {
        const state = { n: 0 };
        state.db = {
          exec: (sql) => db.exec(sql),
          prepare(sql) {
            const stmt = db.prepare(sql);
            const wrap = (m) => (...args) => { state.n++; return stmt[m](...args); };
            return { all: wrap('all'), get: wrap('get'), run: wrap('run') };
          },
        };
        return state;
      }

      export async function checkPostsWithAuthors(candidate, makeDb) {
        const db = makeDb();
        const insert = db.prepare("INSERT INTO posts (author_id, title, status, created_at) VALUES (?, ?, 'published', 't')");
        for (let i = 0; i < 20; i++) insert.run((i % 2) + 1, 'Extra ' + i);
        const expected = db.prepare('SELECT p.id, p.title, u.id AS uid, u.display_name FROM posts p JOIN users u ON u.id = p.author_id WHERE p.deleted_at IS NULL ORDER BY p.id').all()
          .map((r) => ({ id: r.id, title: r.title, author: { id: r.uid, displayName: r.display_name } }));
        const c = counting(db);
        const got = await candidate(c.db);
        assert.deepStrictEqual(JSON.parse(JSON.stringify(got)), expected);
        assert.ok(c.n <= 2, 'expected at most 2 queries, saw ' + c.n);
      }
    `,
    tests: [
      t('accepts correct implementations', `${has('checkPostsWithAuthors')}${DB}
        const join = (d) => d.prepare('SELECT p.id, p.title, u.id AS uid, u.display_name FROM posts p JOIN users u ON u.id = p.author_id WHERE p.deleted_at IS NULL ORDER BY p.id').all()
          .map((r) => ({ id: r.id, title: r.title, author: { id: r.uid, displayName: r.display_name } }));
        const batched = (d) => { const posts = d.prepare('SELECT id, title, author_id FROM posts WHERE deleted_at IS NULL ORDER BY id').all();
          const ids = [...new Set(posts.map((p) => p.author_id))];
          const users = new Map(d.prepare('SELECT id, display_name FROM users WHERE id IN (' + ids.map(() => '?').join(',') + ')').all(...ids).map((u) => [u.id, { id: u.id, displayName: u.display_name }]));
          return posts.map((p) => ({ id: p.id, title: p.title, author: users.get(p.author_id) })); };
        await mod.checkPostsWithAuthors(join, () => fresh());
        await mod.checkPostsWithAuthors(batched, () => fresh());`),
      t('rejects broken implementations', `${has('checkPostsWithAuthors')}${DB}
        const nPlusOne = (d) => d.prepare('SELECT id, title, author_id FROM posts WHERE deleted_at IS NULL ORDER BY id').all()
          .map((p) => { const u = d.prepare('SELECT id, display_name FROM users WHERE id = ?').get(p.author_id); return { id: p.id, title: p.title, author: { id: u.id, displayName: u.display_name } }; });
        const leaky = (d) => d.prepare('SELECT p.id, p.title, u.id AS uid, u.display_name FROM posts p JOIN users u ON u.id = p.author_id ORDER BY p.id').all()
          .map((r) => ({ id: r.id, title: r.title, author: { id: r.uid, displayName: r.display_name } }));
        const wrongAuthor = (d) => d.prepare('SELECT p.id, p.title, u.id AS uid, u.display_name FROM posts p JOIN users u ON u.id = p.id WHERE p.deleted_at IS NULL ORDER BY p.id').all()
          .map((r) => ({ id: r.id, title: r.title, author: { id: r.uid, displayName: r.display_name } }));
        const three = (d) => { d.prepare('SELECT COUNT(*) FROM posts').get(); d.prepare('SELECT 1').get();
          return d.prepare('SELECT p.id, p.title, u.id AS uid, u.display_name FROM posts p JOIN users u ON u.id = p.author_id WHERE p.deleted_at IS NULL ORDER BY p.id').all()
            .map((r) => ({ id: r.id, title: r.title, author: { id: r.uid, displayName: r.display_name } })); };
        for (const [name, cand] of [['N+1', nPlusOne], ['leaks deleted posts', leaky], ['wrong authors', wrongAuthor], ['three queries', three]]) {
          let threw = false;
          try { await mod.checkPostsWithAuthors(cand, () => fresh()); } catch { threw = true; }
          assert.ok(threw, 'your check should reject: ' + name);
        }`),
      t('accepts an async correct version; rejects wrong order, missing posts, and raw column names', `${has('checkPostsWithAuthors')}${DB}
        const SQL = 'SELECT p.id, p.title, u.id AS uid, u.display_name FROM posts p JOIN users u ON u.id = p.author_id WHERE p.deleted_at IS NULL ORDER BY p.id';
        const shape = (rows) => rows.map((r) => ({ id: r.id, title: r.title, author: { id: r.uid, displayName: r.display_name } }));
        await mod.checkPostsWithAuthors(async (d) => { await null; return shape(d.prepare(SQL).all()); }, () => fresh());
        const reversed = (d) => shape(d.prepare(SQL.replace('ORDER BY p.id', 'ORDER BY p.id DESC')).all());
        const firstFive = (d) => shape(d.prepare(SQL + ' LIMIT 5').all());
        const rawNames = (d) => d.prepare(SQL).all().map((r) => ({ id: r.id, title: r.title, author: { id: r.uid, display_name: r.display_name } }));
        for (const [name, cand] of [['reversed order', reversed], ['only the first five posts', firstFive], ['raw column names', rawNames]]) {
          let threw = false;
          try { await mod.checkPostsWithAuthors(cand, () => fresh()); } catch { threw = true; }
          assert.ok(threw, 'your check should reject: ' + name);
        }`),
    ],
    hints: ['Compute the expected result yourself with one JOIN on the raw database, before wrapping it.', 'Insert extra posts first: with only 5 posts, an N+1 version runs 6 queries, but you want the failure to be obvious.', 'Compare via `JSON.parse(JSON.stringify(got))` so null-prototype rows do not trip `deepStrictEqual`.'],
    explanation: 'A good N+1 test checks two things: the data is right, and the query count stays within budget at a realistic size. Computing expectations independently and seeding extra rows are what let it fail for the right reasons. The grader proves your test is not vacuous by feeding it broken implementations.',
    skills: ['testing', 'n-plus-one'],
  }),
  codeEx({
    slug: 'identity-cache-test',
    title: 'A test for identity-map caching',
    format: 'test-writing',
    reviewOf: ref(M, 'detecting-n-plus-one', 'n-plus-one-test'),
    prompt: SEED_MD + '\n\nExport `checkUserSession(createSession, makeDb)`. `createSession(db)` returns `{ find(id) }`, which must return the user row (with at least `id` and `display_name`) or `null`, using an identity map: the same id twice runs **one** query and returns the **same object**; different ids run separate queries; a missing id returns `null`.\n\nThrow if a candidate breaks any rule; return normally otherwise. Count queries by wrapping the database as in the challenge. The grader runs a correct session and broken ones (no caching, copies instead of the same object, a cache keyed wrongly so `find(2)` returns user 1, and one returning `undefined` for missing ids).',
    starter: "import assert from 'node:assert/strict';\n\nexport function checkUserSession(createSession, makeDb) {\n  // your code here\n}\n",
    solution: code`
      import assert from 'node:assert/strict';

      export function checkUserSession(createSession, makeDb) {
        const db = makeDb();
        let n = 0;
        const counted = {
          exec: (sql) => db.exec(sql),
          prepare(sql) {
            const stmt = db.prepare(sql);
            const wrap = (m) => (...args) => { n++; return stmt[m](...args); };
            return { all: wrap('all'), get: wrap('get'), run: wrap('run') };
          },
        };
        const session = createSession(counted);
        const a = session.find(1);
        const b = session.find(1);
        assert.equal(a.display_name, 'Ada Lovelace');
        assert.strictEqual(a, b, 'same id must return the same object');
        assert.equal(n, 1, 'second find must not query');
        const g = session.find(2);
        assert.equal(g.id, 2);
        assert.equal(g.display_name, 'Grace Hopper');
        assert.equal(n, 2);
        assert.strictEqual(session.find(404), null);
      }
    `,
    tests: [
      t('accepts a correct session, rejects broken ones', `${has('checkUserSession')}${DB}
        const make = (opts = {}) => (d) => { const map = new Map(); return { find(id) {
          const key = opts.badKey ? 'users' : String(id);
          if (!opts.noCache && map.has(key)) return opts.copies ? { ...map.get(key) } : map.get(key);
          const row = d.prepare('SELECT * FROM users WHERE id = ?').get(id);
          if (!row) return opts.undef ? undefined : null;
          const u = { ...row }; map.set(key, u); return opts.copies ? { ...u } : u; } }; };
        mod.checkUserSession(make(), () => fresh());
        for (const [name, opts] of [['no caching', { noCache: true }], ['copies', { copies: true }], ['bad key', { badKey: true }], ['undefined for missing', { undef: true }]])
          assert.throws(() => mod.checkUserSession(make(opts), () => fresh()), undefined, 'should reject: ' + name);`),
      t('accepts sessions keyed by number or selecting fewer columns', `${has('checkUserSession')}${DB}
        const byNumber = (d) => { const map = new Map(); return { find(id) { if (map.has(id)) return map.get(id); const row = d.prepare('SELECT * FROM users WHERE id = ?').get(id); if (!row) return null; const u = { ...row }; map.set(id, u); return u; } }; };
        const narrow = (d) => { const map = new Map(); return { find(id) { if (map.has(id)) return map.get(id); const row = d.prepare('SELECT id, display_name FROM users WHERE id = ?').get(id); if (!row) return null; const u = { id: row.id, display_name: row.display_name }; map.set(id, u); return u; } }; };
        mod.checkUserSession(byNumber, () => fresh());
        mod.checkUserSession(narrow, () => fresh());`),
      t('rejects one-query-for-all, a query on every call, and an object for missing ids', `${has('checkUserSession')}${DB}
        const make = (o = {}) => (d) => { const map = new Map(); let all = null; return { find(id) {
          if (o.loadAll) { if (!all) all = new Map(d.prepare('SELECT * FROM users').all().map((r) => [r.id, { ...r }])); return all.get(id) ?? null; }
          if (o.alwaysQuery) { const row = d.prepare('SELECT * FROM users WHERE id = ?').get(id); if (!row) return null; if (!map.has(id)) map.set(id, { ...row }); return map.get(id); }
          if (map.has(id)) return map.get(id);
          const row = d.prepare('SELECT * FROM users WHERE id = ?').get(id);
          if (!row) return o.emptyMissing ? {} : null;
          const u = { ...row }; map.set(id, u); return u; } }; };
        mod.checkUserSession(make(), () => fresh());
        for (const [name, opts] of [['loads every user at once', { loadAll: true }], ['queries on every call', { alwaysQuery: true }], ['object for missing ids', { emptyMissing: true }]])
          assert.throws(() => mod.checkUserSession(make(opts), () => fresh()), undefined, 'should reject: ' + name);`),
    ],
    hints: ['Check identity with `assert.strictEqual(a, b)`, not deep equality.', 'Ask for two different ids, so a cache keyed on the wrong thing is caught.'],
    explanation: 'The same testing pattern as the N+1 challenge, applied to caching: count queries through a wrapper and assert the observable contract. Each rule maps to a distinct bug the grader plants, so a test that skips one rule lets that broken session through.',
    skills: ['testing', 'caching'],
  }),
]);

// ---------- Lesson 2: fixing N+1 ----------

const COUNTS_SQL = 'SELECT p.id, p.title, COUNT(c.id) AS commentCount FROM posts p LEFT JOIN comments c ON c.post_id = p.id AND c.deleted_at IS NULL WHERE p.deleted_at IS NULL GROUP BY p.id ORDER BY p.id';

const batching = lesson('batching-eager-loading', 'Fixing N+1: eager loading and batching', `
## Three fixes

**1. JOIN.** One query returns posts and their authors side by side. Perfect for *belongs-to* relations (each post has one author). For *has-many* relations (a post has many comments), a JOIN repeats the post columns once per comment and you must regroup rows in code.

**2. Preload with IN.** Run the parent query, collect the foreign keys, then run **one** query per relation: \`SELECT * FROM users WHERE id IN (?, ?, ?)\`. Stitch the results together in JavaScript with a Map. The count is \`1 + number of relations\`, independent of row count. This is what ORMs do for \`include\` / \`with\` / \`preload\`.

**3. Batching loader (DataLoader).** When code is structured as independent \`await loader.load(id)\` calls (for example, GraphQL resolvers), a batching loader collects all ids requested in the same tick and issues one IN query for them.

### Worked example: preloading comments

\`\`\`js
function preloadComments(db, posts) {
  if (posts.length === 0) return [];
  const ids = posts.map((p) => p.id);
  const rows = db.prepare('SELECT * FROM comments WHERE post_id IN (' + ids.map(() => '?').join(', ') + ') ORDER BY id').all(...ids);
  const byPost = new Map(ids.map((id) => [id, []]));
  for (const c of rows) byPost.get(c.post_id).push(c);
  return posts.map((p) => ({ ...p, comments: byPost.get(p.id) }));
}
\`\`\`

Return early for no posts: there is nothing to load, and an empty \`IN ()\` is a syntax error in PostgreSQL and MySQL (SQLite accepts it and matches nothing). Build one placeholder per id. Pre-fill the Map with an empty array for every post, so posts without comments get \`[]\`, not \`undefined\`. Each comment is appended to its post's array, and the final map attaches arrays without mutating the input posts.

## Aggregates

When you only need a count or sum per parent, do not load children at all: \`LEFT JOIN ... GROUP BY p.id\` with \`COUNT(c.id)\` returns one row per post, including zeros.

### Common mistakes

- Looking children up by the wrong key (\`byId.get(p.id)\` instead of \`p.author_id\`).
- \`COUNT(*)\` with a LEFT JOIN: a post with no comments still counts 1 (the NULL row). Use \`COUNT(c.id)\`.
- Putting the child filter (\`c.deleted_at IS NULL\`) in WHERE instead of the JOIN condition, which silently turns the LEFT JOIN into an inner join and drops posts without comments.
`, [
  flashcard({
    slug: 'card-join-fanout',
    front: 'Why is a JOIN awkward for loading a has-many relation such as a post\'s comments?',
    back: 'The result has one row per comment, so the post\'s columns repeat for each comment (fan-out), posts without comments need a LEFT JOIN, and you must regroup rows into a nested shape in code.',
    explanation: 'For has-many relations, a second query with `IN (...)` is often simpler and moves less data than a fanned-out JOIN.',
  }),
  quiz({
    slug: 'quiz-which-fix',
    prompt: 'A page lists 100 posts with author name, comment list, and tag list (tags in a separate table). Using the preload approach, how many queries run?',
    options: ['4', '301', '101', '1'],
    answer: 0,
    hints: ['One for posts, then one per relation.'],
    explanation: 'Preloading costs one query for the parent list plus one IN query per relation: 1 + 3 = 4, regardless of the number of posts. The lazy version would need 1 + 3 × 100 = 301.',
  }),
  stepsEx({
    slug: 'worked-preload',
    title: 'Preloading authors',
    prompt: 'Rewrite a 1 + N author lookup as a preload.',
    steps: [
      { text: 'Start: `posts` holds 50 rows with `author_id` values, many repeated. First, collect the ids: `const ids = [...new Set(posts.map((p) => p.author_id))]`.',
        question: 'Why the `Set`?', options: ['To send each author id once', 'Because IN requires sorted values', 'To keep the original order'], answer: 0 },
      { text: 'Duplicates would make the IN list longer for no reason. Next build the query: `"SELECT id, display_name FROM users WHERE id IN (" + ids.map(() => "?").join(", ") + ")"` and call `.all(...ids)`.',
        question: 'What must happen when `posts` is empty?', options: ['Return early: nothing to load, and many databases reject `IN ()`', 'Run the query anyway with no params, since SQLite accepts an empty list', 'Nothing special'], answer: 0 },
      { text: 'Guard the empty case. Now index the users: `const byId = new Map(users.map((u) => [u.id, u]))`.',
        question: 'Which key attaches the right author to a post?', options: ['`byId.get(p.author_id)`', '`byId.get(p.id)`', '`users[i]` by position in the list'], answer: 0 },
      { text: 'Finish with `posts.map((p) => ({ ...p, author: byId.get(p.author_id) ?? null }))`. Two queries total, for 5 posts or 5,000.' },
    ],
    hints: ['Dedupe, guard, query, index, stitch.'],
    explanation: 'Preloading is a fixed recipe: collect distinct keys, guard empty input, run one IN query, index results in a Map, and stitch by foreign key. Each step prevents a specific bug.',
  }),
  fnEx({
    slug: 'stitch-has-many',
    title: 'Stitch a has-many relation',
    prompt: 'Export `stitchHasMany(parents, children, fk, as)` returning **new** parent objects, each with property `as` set to the array of children whose `child[fk] === parent.id`, in the children\'s original order. Parents with no children get `[]`. Do not mutate the inputs.',
    fn: 'stitchHasMany',
    cases: [
      { args: [[{ id: 1, title: 'A' }, { id: 2, title: 'B' }, { id: 3, title: 'C' }], [{ id: 10, post_id: 2, body: 'x' }, { id: 11, post_id: 1, body: 'y' }, { id: 12, post_id: 2, body: 'z' }], 'post_id', 'comments'],
        expect: [{ id: 1, title: 'A', comments: [{ id: 11, post_id: 1, body: 'y' }] }, { id: 2, title: 'B', comments: [{ id: 10, post_id: 2, body: 'x' }, { id: 12, post_id: 2, body: 'z' }] }, { id: 3, title: 'C', comments: [] }] },
      { args: [[], [{ id: 1, owner_id: 1 }], 'owner_id', 'items'], expect: [] },
      { args: [[{ id: 7 }], [{ id: 1, owner_id: 8 }], 'owner_id', 'items'], expect: [{ id: 7, items: [] }] },
    ],
    starter: S('stitchHasMany(parents, children, fk, as)'),
    solution: code`
      export function stitchHasMany(parents, children, fk, as) {
        const groups = new Map(parents.map((p) => [p.id, []]));
        for (const c of children) groups.get(c[fk])?.push(c);
        return parents.map((p) => ({ ...p, [as]: groups.get(p.id) }));
      }
    `,
    hints: ['Pre-fill a Map with an empty array for every parent id.', 'Use optional chaining to skip children whose parent is not in the list.'],
    explanation: 'One pass over the children groups them; one pass over the parents attaches the groups. That is O(parents + children) instead of filtering the children once per parent, which would be O(parents × children).',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'stitch-belongs-to',
    title: 'Stitch a belongs-to relation',
    prompt: 'Export `stitchBelongsTo(children, parents, fk, as)` returning **new** child objects, each with property `as` set to the parent whose `id === child[fk]`, or `null` if none.',
    fn: 'stitchBelongsTo',
    cases: [
      { args: [[{ id: 1, author_id: 2 }, { id: 2, author_id: 9 }, { id: 3, author_id: 2 }], [{ id: 2, name: 'Grace' }], 'author_id', 'author'],
        expect: [{ id: 1, author_id: 2, author: { id: 2, name: 'Grace' } }, { id: 2, author_id: 9, author: null }, { id: 3, author_id: 2, author: { id: 2, name: 'Grace' } }] },
      { args: [[{ id: 5, post_id: 1 }], [{ id: 1, title: 'A' }, { id: 5, title: 'E' }], 'post_id', 'post'], expect: [{ id: 5, post_id: 1, post: { id: 1, title: 'A' } }] },
      { args: [[{"id":1,"owner":3},{"id":2,"owner":null},{"id":3,"owner":0}],[{"id":0,"n":"zero"},{"id":3,"n":"c"}],"owner","user"], expect: [{"id":1,"owner":3,"user":{"id":3,"n":"c"}},{"id":2,"owner":null,"user":null},{"id":3,"owner":0,"user":{"id":0,"n":"zero"}}], label: "edge: a parent with id 0 and a null foreign key" },
    ],
    starter: S('stitchBelongsTo(children, parents, fk, as)'),
    solution: code`
      export function stitchBelongsTo(children, parents, fk, as) {
        const byId = new Map(parents.map((p) => [p.id, p]));
        return children.map((c) => ({ ...c, [as]: byId.get(c[fk]) ?? null }));
      }
    `,
    hints: ['Index parents by id in a Map, then look up `child[fk]`.', "Spread each child into a new object so the inputs stay unchanged, and fall back with `?? null` so a missing parent is `null`, not `undefined`."],
    explanation: 'The second case is the classic bug guarded against: child 5 must get parent 1 (its `post_id`), not parent 5 (its own id). Looking up by the foreign key is the whole point.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'posts-with-authors-preload',
    title: 'Posts with authors in two queries',
    prompt: SEED_MD + '\n\nExport `listPostsWithAuthors(db)` returning every non-deleted post ordered by id as `{ id, title, author: { id, displayName } }`, using exactly **two** queries: one for posts and one `IN (...)` query for their distinct authors.',
    starter: S('listPostsWithAuthors(db)'),
    solution: code`
      export function listPostsWithAuthors(db) {
        const posts = db.prepare('SELECT id, title, author_id FROM posts WHERE deleted_at IS NULL ORDER BY id').all();
        if (posts.length === 0) return [];
        const ids = [...new Set(posts.map((p) => p.author_id))];
        const users = db.prepare('SELECT id, display_name FROM users WHERE id IN (' + ids.map(() => '?').join(', ') + ')').all(...ids);
        const byId = new Map(users.map((u) => [u.id, { id: u.id, displayName: u.display_name }]));
        return posts.map((p) => ({ id: p.id, title: p.title, author: byId.get(p.author_id) ?? null }));
      }
    `,
    tests: [
      t('correct data in two queries', `${has('listPostsWithAuthors')}${DB}${SPY}
        const s = spy(db);
        assert.deepStrictEqual(mod.listPostsWithAuthors(s), ${J(POSTS_WITH_AUTHORS)});
        assert.equal(s.log.length, 2);`),
      t('still two queries with many posts', `${has('listPostsWithAuthors')}${DB}${SPY}
        const ins = db.prepare("INSERT INTO posts (author_id, title, created_at) VALUES (?, ?, 't')");
        for (let i = 0; i < 30; i++) ins.run((i % 4) + 1, 'More ' + i);
        const s = spy(db);
        const got = mod.listPostsWithAuthors(s);
        assert.equal(got.length, 35);
        assert.equal(got[34].author.id, 2);
        assert.equal(s.log.length, 2);
        assert.ok(/IN \\(/.test(s.log[1]), 'the second query should use IN');`),
      t('the IN list holds each author once', `${has('listPostsWithAuthors')}${DB}${SPY}
        const s = spy(db);
        const got = mod.listPostsWithAuthors(s);
        assert.equal(s.log[1].split('?').length - 1, 3, 'authors 1, 2 and 4, once each: ' + s.log[1]);
        assert.deepStrictEqual(got.map((p) => p.author.id), [1, 2, 1, 4, 2]);`),
    ],
    hints: ['Collect distinct `author_id` values with a `Set`.', 'Index users by id, then map posts to the output shape.'],
    explanation: 'Two queries regardless of page size, the signature of a correct preload. The second test seeds 35 posts to prove the count does not grow, which is how you should test any N+1 fix.',
    skills: ['n-plus-one', 'data-transformation'],
  }),
  codeEx({
    slug: 'posts-with-comment-counts',
    title: 'Counts without loading children',
    prompt: SEED_MD + '\n\nExport `listPostsWithCommentCounts(db)` returning `[{ id, title, commentCount }]` for every non-deleted post ordered by id, where `commentCount` counts only non-deleted comments (posts with none show `0`). Use **one** query.',
    starter: S('listPostsWithCommentCounts(db)'),
    solution: code`
      export function listPostsWithCommentCounts(db) {
        const sql = 'SELECT p.id, p.title, COUNT(c.id) AS commentCount FROM posts p' +
          ' LEFT JOIN comments c ON c.post_id = p.id AND c.deleted_at IS NULL' +
          ' WHERE p.deleted_at IS NULL GROUP BY p.id ORDER BY p.id';
        return db.prepare(sql).all().map((r) => ({ id: r.id, title: r.title, commentCount: r.commentCount }));
      }
    `,
    tests: [
      t('counts per post in one query', `${has('listPostsWithCommentCounts')}${DB}${SPY}
        const s = spy(db);
        assert.deepStrictEqual(mod.listPostsWithCommentCounts(s), ${J(q(COUNTS_SQL))});
        assert.equal(s.log.length, 1);`),
      t('posts whose comments are all deleted still show 0', `${has('listPostsWithCommentCounts')}${DB}${SPY}
        db.prepare("UPDATE comments SET deleted_at = 't' WHERE post_id = 2").run();
        const s = spy(db);
        const got = mod.listPostsWithCommentCounts(s);
        assert.deepStrictEqual(got.map((p) => p.id), [1, 2, 3, 4, 6]);
        assert.deepStrictEqual(got.map((p) => p.commentCount), [2, 0, 0, 1, 0]);
        assert.equal(s.log.length, 1);`),
      t('many comments, still one query, and the right titles', `${has('listPostsWithCommentCounts')}${DB}${SPY}
        const ins = db.prepare("INSERT INTO comments (post_id, author_id, body) VALUES (3, 1, 'more')");
        for (let i = 0; i < 10; i++) ins.run();
        const s = spy(db);
        const got = mod.listPostsWithCommentCounts(s);
        assert.deepStrictEqual(got.find((p) => p.id === 3), { id: 3, title: 'Draft: Loops', commentCount: 10 });
        assert.equal(got.find((p) => p.id === 6).commentCount, 0);
        assert.equal(s.log.length, 1);`),
    ],
    hints: ['LEFT JOIN keeps posts with no comments.', 'Put `c.deleted_at IS NULL` in the ON clause, and count `c.id`, not `*`.'],
    explanation: 'Aggregating in SQL avoids loading any comment rows. `COUNT(c.id)` ignores the NULL row a LEFT JOIN produces for a post with no comments, and filtering deleted comments in the ON clause keeps those posts in the result with a count of 0. Post 4 shows 1, because its second comment is soft-deleted.',
    skills: ['sql-aggregation', 'sql-joins'],
  }),
  parsonsEx({
    slug: 'parsons-preload',
    title: 'Assemble preloadAuthors',
    prompt: 'Arrange the lines into `preloadAuthors(db, posts)` (assume `posts` is non-empty).',
    lines: [
      'function preloadAuthors(db, posts) {',
      '  const ids = [...new Set(posts.map((p) => p.author_id))];',
      "  const marks = ids.map(() => '?').join(', ');",
      "  const users = db.prepare('SELECT * FROM users WHERE id IN (' + marks + ')').all(...ids);",
      '  const byId = new Map(users.map((u) => [u.id, u]));',
      '  return posts.map((p) => ({ ...p, author: byId.get(p.author_id) ?? null }));',
      '}',
    ],
    distractors: ['  return posts.map((p) => ({ ...p, author: byId.get(p.id) ?? null }));'],
    hints: ['Each line uses a value computed by the line before it.', 'Which key on a post points at its author?'],
    explanation: 'The data flows ids → placeholders → users → index → stitched posts, so the order is forced. The distractor looks authors up by the post\'s own id, which attaches the wrong user whenever the ids differ.',
    skills: ['n-plus-one', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-wrong-stitch-key',
    title: 'Wrong authors on the list',
    prompt: 'After a refactor to preloading, posts 1, 2, and 4 show the right authors, but post 3 (by Ada, `author_id = 1`) and post 6 (by Grace) show **no author**. The query count is a correct 2. Click the buggy line.',
    code: code`
      function listPosts(db) {
        const posts = db.prepare('SELECT * FROM posts WHERE deleted_at IS NULL ORDER BY id').all();
        const ids = [...new Set(posts.map((p) => p.author_id))];
        const users = db.prepare('SELECT * FROM users WHERE id IN (' + ids.map(() => '?').join(', ') + ')').all(...ids);
        const byId = new Map(users.map((u) => [u.id, u]));
        return posts.map((p) => ({ ...p, author: byId.get(p.id) ?? null }));
      }`,
    bugLines: [6],
    hints: ['Which field of a post holds the author\'s id?'],
    explanation: 'Line 6 looks up `p.id`, the post\'s own id. Posts 1, 2, and 4 only look right by coincidence (each id happens to equal its author id); post 3 asks for user 3, who was never loaded, and post 6 for user 6, who does not exist. The lookup must use the foreign key: `byId.get(p.author_id)`.',
    skills: ['debugging', 'n-plus-one'],
  }),
  fillEx({
    slug: 'fill-in-placeholders',
    title: 'Build the IN list',
    prompt: 'Complete the preload so it creates one placeholder per id and passes the ids as parameters.',
    template: "if (ids.length === 0) return [];\nconst marks = ids.map(() => ___).join(___);\nconst rows = db.prepare('SELECT * FROM comments WHERE post_id IN (' + marks + ')').all(___);",
    blanks: [["'?'", '"?"'], ["', '", '","', "','", '", "'], ['...ids']],
    hints: ['Each id becomes a `?`; the list needs commas between them.', 'Spread the array into the call.'],
    explanation: '`ids.map(() => "?").join(", ")` produces `?, ?, ?`, and spreading `...ids` binds one value per placeholder. The early return skips a pointless query whose empty `IN ()` PostgreSQL and MySQL would reject as a syntax error.',
    skills: ['injection-defense', 'n-plus-one'],
  }),
  codeEx({
    slug: 'batch-loader-challenge',
    title: 'Challenge: a DataLoader-style batcher',
    difficulty: 3,
    prompt: 'Export `createBatchLoader(batchFn, { maxBatchSize = Infinity } = {})` returning `{ load(key), clear(key) }`:\n\n' +
      '- `load(key)` returns a Promise. All keys requested before the current microtask queue drains are collected and passed to `batchFn(keys)` in **one** call (split into chunks of at most `maxBatchSize`), with duplicates removed.\n' +
      '- `batchFn(keys)` returns a Promise of an array **aligned with `keys`**. An element that is an `Error` rejects only that key. If the array length differs from `keys.length`, reject every key in that batch with an `Error`. If `batchFn` rejects, every key in the batch rejects.\n' +
      '- Results are cached per key (later `load` calls reuse the same promise); **failed** keys are removed from the cache so they can be retried. `clear(key)` removes a key.\n\n' +
      'Schedule the dispatch with `queueMicrotask` (or `Promise.resolve().then`).',
    starter: S('createBatchLoader(batchFn, { maxBatchSize = Infinity } = {})'),
    solution: code`
      export function createBatchLoader(batchFn, { maxBatchSize = Infinity } = {}) {
        const cache = new Map();
        let queue = [];
        const dispatch = () => {
          const pending = queue;
          queue = [];
          for (let i = 0; i < pending.length; i += maxBatchSize) runBatch(pending.slice(i, i + maxBatchSize));
        };
        const fail = (item, err) => {
          if (cache.get(item.key) === item.promise) cache.delete(item.key);
          item.reject(err);
        };
        const runBatch = async (items) => {
          let values;
          try {
            values = await batchFn(items.map((it) => it.key));
          } catch (err) {
            for (const it of items) fail(it, err);
            return;
          }
          if (!Array.isArray(values) || values.length !== items.length) {
            const err = new Error('batchFn must return an array of length ' + items.length);
            for (const it of items) fail(it, err);
            return;
          }
          items.forEach((it, i) => (values[i] instanceof Error ? fail(it, values[i]) : it.resolve(values[i])));
        };
        return {
          load(key) {
            if (cache.has(key)) return cache.get(key);
            const item = { key };
            item.promise = new Promise((resolve, reject) => { item.resolve = resolve; item.reject = reject; });
            cache.set(key, item.promise);
            if (queue.length === 0) queueMicrotask(dispatch);
            queue.push(item);
            return item.promise;
          },
          clear(key) {
            cache.delete(key);
          },
        };
      }
    `,
    tests: [
      t('batches one tick of loads into one SQL query', `${has('createBatchLoader')}${DB}${SPY}
        const s = spy(db);
        const calls = [];
        const users = mod.createBatchLoader(async (ids) => {
          calls.push(ids);
          const rows = s.prepare('SELECT id, display_name FROM users WHERE id IN (' + ids.map(() => '?').join(', ') + ')').all(...ids);
          const byId = new Map(rows.map((r) => [r.id, r.display_name]));
          return ids.map((id) => byId.get(id) ?? null);
        });
        const posts = db.prepare('SELECT author_id FROM posts ORDER BY id').all();
        const names = await Promise.all(posts.map((p) => users.load(p.author_id)));
        assert.deepStrictEqual(names, ['Ada Lovelace', 'Grace Hopper', 'Ada Lovelace', 'Margaret Hamilton', 'Linus T', 'Grace Hopper']);
        assert.deepStrictEqual(calls, [[1, 2, 4, 3]], 'one batch with distinct keys in first-request order');
        assert.equal(s.log.length, 1);
        assert.equal(await users.load(2), 'Grace Hopper');
        assert.equal(calls.length, 1, 'cached');
        assert.strictEqual(await users.load(99), null);
        assert.equal(calls.length, 2);`),
      t('maxBatchSize splits batches', `${has('createBatchLoader')}
        const calls = [];
        const l = mod.createBatchLoader(async (keys) => { calls.push(keys); return keys.map((k) => k * 10); }, { maxBatchSize: 2 });
        assert.deepStrictEqual(await Promise.all([l.load(1), l.load(2), l.load(3), l.load(1), l.load(4), l.load(5)]), [10, 20, 30, 10, 40, 50]);
        assert.deepStrictEqual(calls, [[1, 2], [3, 4], [5]]);`),
      t('per-key errors, bad lengths, rejections, retries', `${has('createBatchLoader')}
        let attempt = 0;
        const l = mod.createBatchLoader(async (keys) => { attempt++; return keys.map((k) => (k === 'bad' && attempt === 1 ? new Error('not found: ' + k) : k.toUpperCase())); });
        const r = await Promise.allSettled([l.load('a'), l.load('bad')]);
        assert.equal(r[0].value, 'A');
        assert.equal(r[1].status, 'rejected');
        assert.equal(await l.load('bad'), 'BAD', 'failed keys are retried');
        const short = mod.createBatchLoader(async (keys) => keys.slice(1));
        const r2 = await Promise.allSettled([short.load(1), short.load(2)]);
        assert.deepStrictEqual(r2.map((x) => x.status), ['rejected', 'rejected']);
        let down = true;
        const flaky = mod.createBatchLoader(async (keys) => { if (down) throw new Error('db down'); return keys; });
        await assert.rejects(flaky.load('x'), /db down/);
        down = false;
        assert.equal(await flaky.load('x'), 'x');
        const c = mod.createBatchLoader(async (keys) => keys.map(() => ({})));
        const first = await c.load('k');
        c.clear('k');
        assert.notStrictEqual(await c.load('k'), first);`),
    ],
    hints: ['Push each request onto a queue; schedule one dispatch when the queue goes from empty to non-empty.', 'Cache the promise immediately in `load`, so duplicate keys in the same tick share it and never reach `batchFn` twice.', 'On any failure, delete the cache entry (if it is still that promise) before rejecting.'],
    explanation: 'Deferring dispatch to a microtask lets independent `load` calls (one per resolver or per row) coalesce into one IN query, turning N+1 into 1+1 without restructuring the calling code. Caching promises dedupes keys, and evicting failures keeps one bad batch from poisoning the cache.',
    skills: ['n-plus-one', 'async-control-flow'],
  }),
  codeEx({
    slug: 'top-comments-per-post',
    title: 'Eager loading with a per-parent limit',
    reviewOf: ref(M, 'batching-eager-loading', 'batch-loader-challenge'),
    prompt: SEED_MD + '\n\nPreloading "the 2 newest comments for each post" cannot use a plain `LIMIT`, which limits the whole result. Export `newestComments(db, postIds, perPost)` returning an object keyed by post id. Every requested id gets an array (possibly empty) of up to `perPost` non-deleted comments as `{ id, body }`, newest (highest id) first. Use **one** query with `ROW_NUMBER() OVER (PARTITION BY post_id ORDER BY id DESC)`, or none at all when `postIds` is empty (return `{}`).',
    starter: S('newestComments(db, postIds, perPost)'),
    solution: code`
      export function newestComments(db, postIds, perPost) {
        const ids = [...new Set(postIds)];
        if (ids.length === 0) return {};
        const sql = 'SELECT id, post_id, body FROM (' +
          ' SELECT id, post_id, body, ROW_NUMBER() OVER (PARTITION BY post_id ORDER BY id DESC) AS rn' +
          ' FROM comments WHERE deleted_at IS NULL AND post_id IN (' + ids.map(() => '?').join(', ') + ')' +
          ') WHERE rn <= ? ORDER BY post_id, id DESC';
        const out = Object.fromEntries(ids.map((id) => [id, []]));
        for (const r of db.prepare(sql).all(...ids, perPost)) out[r.post_id].push({ id: r.id, body: r.body });
        return out;
      }
    `,
    tests: [
      t('limits per post in one query', `${has('newestComments')}${DB}${SPY}
        db.prepare("INSERT INTO comments (id, post_id, author_id, body) VALUES (7, 1, 1, 'Third!')").run();
        const s = spy(db);
        assert.deepStrictEqual(mod.newestComments(s, [1, 2, 3, 4], 2), {
          1: [{ id: 7, body: 'Third!' }, { id: 2, body: 'Great read' }],
          2: [{ id: 6, body: 'Bookmarked' }, { id: 3, body: 'Agreed' }],
          3: [],
          4: [{ id: 4, body: 'Inspiring' }],
        });
        assert.equal(s.log.length, 1);
        assert.deepStrictEqual(mod.newestComments(s, [1], 1), { 1: [{ id: 7, body: 'Third!' }] });`),
      t('empty input runs no query', `${has('newestComments')}${DB}${SPY}
        const s = spy(db);
        assert.deepStrictEqual(mod.newestComments(s, [], 3), {});
        assert.equal(s.log.length, 0);`),
      t('unknown posts get [], deleted comments are skipped, perPost 0 gives none', `${has('newestComments')}${DB}${SPY}
        const s = spy(db);
        assert.deepStrictEqual(mod.newestComments(s, [4, 4, 99], 5), { 4: [{ id: 4, body: 'Inspiring' }], 99: [] });
        assert.deepStrictEqual(mod.newestComments(s, [1], 0), { 1: [] });
        assert.equal(s.log.length, 2);`),
    ],
    hints: ['Number comments within each post in a subquery, then keep `rn <= ?` outside it.', 'Pre-fill the result with `[]` for every requested id.'],
    explanation: 'Window functions restart numbering for each partition, so `rn <= 2` keeps two comments per post in a single query. This is the preload technique from the challenge applied to a harder relation: still one query for all parents, never one per parent.',
    skills: ['n-plus-one', 'sql-aggregation'],
  }),
]);

export default module_(M, 'N+1 Queries', [detecting, batching]);
