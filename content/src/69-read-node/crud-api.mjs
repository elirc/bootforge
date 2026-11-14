import { lesson, module_, quiz, matchEx, stepsEx, retrieve, code } from '../_lib.mjs';
import { hunt, huntFix, huntTest, fixEx, checkedQuiz, traceViz, annotateViz, fence, has, t } from '../_reading.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

const C = 'read-node';
const M = 'crud-api';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// ---------------------------------------------------------------- lesson: repositories (real SQLite)
const REPO = code`
  import { DatabaseSync } from 'node:sqlite';

  function openDb() {
    const db = new DatabaseSync(':memory:');
    db.exec(\`CREATE TABLE tasks (
      id INTEGER PRIMARY KEY,
      owner_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      version INTEGER NOT NULL DEFAULT 1
    )\`);
    return db;
  }

  function createRepo(db) {
    return {
      create(ownerId, title) {
        const r = db.prepare('INSERT INTO tasks (owner_id, title) VALUES (?, ?)').run(ownerId, title);
        return Number(r.lastInsertRowid);
      },
      list(ownerId, { status, after = 0, limit = 2 } = {}) {
        const where = ['owner_id = ?', 'id > ?'];
        const params = [ownerId, after];
        if (status) { where.push('status = ?'); params.push(status); }
        const sql = \`SELECT id, title, status FROM tasks WHERE \${where.join(' AND ')} ORDER BY id LIMIT ?\`;
        const rows = db.prepare(sql).all(...params, limit + 1);
        const items = rows.slice(0, limit).map((r) => ({ ...r }));
        return { items, next: rows.length > limit ? items[items.length - 1].id : null };
      },
      get(ownerId, id) {
        const row = db.prepare('SELECT id, title, status, version FROM tasks WHERE id = ? AND owner_id = ?').get(id, ownerId);
        return row ? { ...row } : null;
      },
      rename(ownerId, id, title, version) {
        const r = db.prepare('UPDATE tasks SET title = ?, version = version + 1 WHERE id = ? AND owner_id = ? AND version = ?').run(title, id, ownerId, version);
        return r.changes === 1;
      },
    };
  }
`;
const SEED = `const db = openDb();
const repo = createRepo(db);
for (const [owner, title] of [[1, 'Write spec'], [1, 'Fix login'], [2, 'Payroll export'], [1, 'Deploy'], [1, 'Retro']]) repo.create(owner, title);
db.prepare("UPDATE tasks SET status = 'done' WHERE id = 2").run();
const show = (x) => console.log(JSON.stringify(x));
const all = (owner, opts = {}) => { const ids = []; let after = 0; for (let i = 0; i < 10 && after !== null; i++) { const page = repo.list(owner, { ...opts, after }); ids.push(...page.items.map((t) => t.id)); after = page.next; } return ids; };`;

const repoMd = `
## Repository code: the SQL behind every CRUD screen

> **Recap** from [Owner-scoped SQL](/lesson/fullstack-crud/data-layer/sql-crud-integration) and [Pagination](/lesson/fullstack-crud/api-patterns/pagination): every query is scoped to its owner, and a list pages by cursor (\`id > ?\`) rather than by offset. This lesson reads those rules in real repository code and hunts for the lines that break them.

A repository wraps the database so the rest of the app never writes SQL. It is short code with high stakes: one line decides whether users can see each other's data. When you read one, check every statement against four rules:

1. **Every value is a bound parameter (\`?\`).** Values never go into the SQL string by concatenation or template literals. Only *trusted* fragments (column names from a whitelist, \`AND\`) may be joined in.
2. **Every query is scoped to the caller:** \`WHERE ... AND owner_id = ?\` on reads, updates **and** deletes.
3. **Writes report what happened:** \`changes === 1\` tells "updated" apart from "nothing matched" (wrong id, wrong owner, or a stale version).
4. **Pagination is stable:** keyset pagination (\`id > ?\` with \`ORDER BY id\`), fetching **one extra row** to know whether a next page exists.

The snippets in this lesson run against a real in-memory SQLite database (\`node:sqlite\`).

### Worked example

${annotateViz({
  title: 'tasks/repo.js',
  code: REPO,
  regions: [
    { lines: [3, 13], kind: 'state', label: 'Schema', note: 'Every task has an owner and a version for optimistic concurrency.' },
    { lines: [17, 20], kind: 'io', label: 'create', note: 'Bound parameters; returns the new id.' },
    { lines: [21, 29], kind: 'flow', label: 'Keyset pagination', note: 'Only trusted fragments are joined into the SQL; every value is a parameter. It fetches `limit + 1` rows to find out whether another page exists.' },
    { lines: [30, 33], kind: 'risk', label: 'Scoped read', note: 'Another owner\'s id returns `null`, just like a missing id.' },
    { lines: [34, 37], kind: 'state', label: 'Compare-and-set update', note: 'Matches id, owner **and** version. `changes === 1` means it really happened.' },
  ],
})}

${await traceViz({
  title: 'Paging through owner 1\'s tasks, two at a time',
  code: REPO + '\n\n' + SEED + '\nshow(all(1));',
  probes: { 26: ['params', 'sql'], 28: ['rows.map((r) => r.id)', 'limit'] },
  notes: {
    26: ['Page 1: everything after id 0, for owner 1 only.', 'Page 2: after id 2, the last id the client saw.'],
    28: ['Three rows came back for a limit of 2, so there is a next page, starting after id 2.', 'Only two rows (4 and 5) came back for a limit of 2, so this is the last page: `next` is `null`.'],
  },
  maxSteps: 30,
})}

Notice that the second page ends the loop by itself: it asked for three rows, got two, and so knows there is nothing after id 5. Without the extra row, the client would have to request an empty third page to find out.

### Common mistakes

- \`WHERE status = '\${status}'\`: SQL injection, whatever the type annotations say.
- Scoping the \`SELECT\` by owner but not the \`UPDATE\` or \`DELETE\`.
- Ignoring \`changes\`, so a stale or foreign write is reported as success.
- Building the next cursor from the *extra* row instead of the last returned row, which skips one record per page.
`;

// Decoys (D-02): harmless edits, a different set per hunt variant, so a hunt can't be solved by diffing.
const REPO_DECOYS = [
  { from: "const where = ['owner_id = ?', 'id > ?'];\n      const params = [ownerId, after];", to: "const params = [ownerId, after];\n      const where = ['owner_id = ?', 'id > ?'];" },
  { from: "INSERT INTO tasks (owner_id, title) VALUES (?, ?)').run(ownerId, title)", to: "INSERT INTO tasks (title, owner_id) VALUES (?, ?)').run(title, ownerId)" },
  { from: 'return row ? { ...row } : null;', to: 'return row === undefined ? null : { ...row };' },
  { from: 'rows.slice(0, limit).map((r) => ({ ...r }))', to: 'rows.slice(0, limit).map((row) => ({ ...row }))' },
];

const repoHunts = await hunt(REPO, { prelude: SEED, skills: ['injection-defense'], decoys: REPO_DECOYS }, [
  { slug: 'spot-sql-injection', title: 'A status filter that leaks other users\' tasks',
    from: "if (status) { where.push('status = ?'); params.push(status); }", to: "if (status) where.push(`status = '${status}'`);",
    prompt: 'A security researcher calls the list endpoint as user 1 with `?status=x\' OR owner_id = 2 OR \'a\'=\'b` and gets back user 2\'s "Payroll export" task. Click the line that causes it.',
    driver: "show(repo.list(1, { status: \"x' OR owner_id = 2 OR 'a'='b\", limit: 5 }).items.map((t) => t.title));\nshow(repo.list(1, { status: 'done' }).items.map((t) => t.id));", buggy: '["Payroll export"]\n[2]', fixed: '[]\n[2]',
    hints: ['Which value ends up inside the SQL text itself instead of being bound?'],
    explanation: 'The status is pasted into the SQL string, so the attacker\'s quote ends the string literal and the rest becomes SQL: `... AND status = \'x\' OR owner_id = 2 OR ...`. Since `AND` binds tighter than `OR`, the owner scope no longer applies. Bind every value with `?`. Joining fixed fragments like `status = ?` is safe; joining values never is.' },
  { slug: 'spot-update-unscoped', title: 'Users can rename other users\' tasks', skills: ['authorization'],
    from: "WHERE id = ? AND owner_id = ? AND version = ?').run(title, id, ownerId, version);", to: "WHERE id = ? AND version = ?').run(title, id, version);",
    prompt: 'User 1 renamed user 2\'s task 3 by guessing its id. `GET` correctly returns 404 for it, but the rename went through. Click the line that causes it.',
    driver: "show([repo.get(1, 3), repo.rename(1, 3, 'pwned', 1), repo.get(2, 3).title]);", buggy: '[null,true,"pwned"]', fixed: '[null,false,"Payroll export"]',
    hints: ['Compare the `WHERE` clause of `get` with the one in `rename`.'],
    explanation: 'The `SELECT` is scoped to the owner, but the `UPDATE` is not, so any user who knows (or guesses) an id can write to it. This is an "insecure direct object reference" (IDOR). Every statement needs its own scope, because handlers do not always read before they write.' },
  { slug: 'spot-cursor-from-extra', title: 'Every page skips a task', skills: ['pagination'],
    from: 'next: rows.length > limit ? items[items.length - 1].id : null', to: 'next: rows.length > limit ? rows[rows.length - 1].id : null',
    prompt: 'Paging through owner 1\'s tasks (ids 1, 2, 4, 5) two at a time returns **1, 2, 5**. Task 4 never appears. Click the line that causes it.',
    driver: 'show(all(1));', buggy: '[1,2,5]', fixed: '[1,2,4,5]',
    hints: ['The query fetches one extra row. Should that row become the cursor?'],
    explanation: 'The extra row exists only to answer "is there more?". It was not returned to the client. Using it as the cursor (`id > 4`) means the next page starts after a row nobody saw, so one record per page is skipped. The cursor must be the last row actually returned.' },
  { slug: 'spot-limit-plus-one', title: 'There is never a second page', skills: ['pagination'],
    from: '.all(...params, limit + 1);', to: '.all(...params, limit);',
    prompt: 'The task list shows the first two tasks and no "Load more" button, even though owner 1 has four tasks. Click the line that causes it.',
    driver: 'show(repo.list(1));\nshow(all(1));', buggy: '{"items":[{"id":1,"title":"Write spec","status":"open"},{"id":2,"title":"Fix login","status":"done"}],"next":null}\n[1,2]', fixed: '{"items":[{"id":1,"title":"Write spec","status":"open"},{"id":2,"title":"Fix login","status":"done"}],"next":2}\n[1,2,4,5]',
    hints: ['How can `rows.length > limit` ever be true?'],
    explanation: 'The "is there more?" check needs one more row than the page size. With `LIMIT limit`, `rows.length > limit` is never true, so `next` is always `null`. The two lines (`limit + 1` in the query, `> limit` in the check) only work as a pair. Read them together.' },
  { slug: 'spot-ignore-changes', title: '"Saved", but nothing changed', skills: ['consistency'],
    from: 'return r.changes === 1;', to: 'return true;',
    prompt: 'Two tabs edit the same task. The second tab\'s save (sent with the old version) shows "Saved", but the title doesn\'t change. The user loses their edit without knowing. Click the line that causes it.',
    driver: "show([repo.rename(1, 1, 'A', 1), repo.rename(1, 1, 'B', 1), repo.get(1, 1)]);", buggy: '[true,true,{"id":1,"title":"A","status":"open","version":2}]', fixed: '[true,false,{"id":1,"title":"A","status":"open","version":2}]',
    hints: ['The `UPDATE` matched no rows the second time. Who checks that?'],
    explanation: 'The version check in the `WHERE` clause did its job: the stale update matched zero rows. But the repository ignores `changes` and reports success, so the handler returns 200 instead of 409/412. Compare-and-set only works if someone reads the result.' },
]);

const repoHunt = Object.fromEntries(repoHunts.map((e) => [e.id, e]));

const repos = lesson('repositories', 'Reading Repository Code (SQLite)', repoMd, [
  retrieve('fullstack-crud/api-patterns/cursor-over-offset', repoHunt['spot-cursor-from-extra']),
  retrieve('fullstack-crud/data-layer/owner-scoped-sql', repoHunt['spot-update-unscoped']),
  repoHunt['spot-sql-injection'],
  repoHunt['spot-limit-plus-one'],
  repoHunt['spot-ignore-changes'],
  huntFix(repoHunts, 'spot-update-unscoped', {
    slug: 'fix-update-unscoped', title: 'Fix: users can rename other users\' tasks', difficulty: 2, tier: 'core', exports: ['openDb', 'createRepo'], regression: true,
    skills: ['code-reading', 'debugging', 'authorization'],
    prompt: 'This is the repository from the hunt "Users can rename other users\' tasks" (it exports `openDb` and `createRepo`). Fix `rename` so a user can only rename their own task. Keep the version check and the `true`/`false` result: `true` only when a row really changed.',
    extraTests: [
      { name: 'the owner can still rename with the current version', code: `
        const repo = mod.createRepo(mod.openDb());
        const id = repo.create(1, 'Draft');
        assert.equal(repo.rename(1, id, 'Final', 1), true);
        assert.equal(repo.rename(1, id, 'Again', 1), false);
        assert.deepStrictEqual(repo.get(1, id), { id, title: 'Final', status: 'open', version: 2 });` },
      { name: 'a list exactly one page long has no next page', code: `
        const repo = mod.createRepo(mod.openDb());
        repo.create(1, 'a'); repo.create(1, 'b');
        assert.equal(repo.list(1, { limit: 2 }).next, null);` },
    ],
    hints: ['Compare the `WHERE` clause of `get` with the one in `rename`.', 'The scope is one more condition and one more bound value, in the right position.'],
    explanation: 'The fix is one condition and one parameter: `AND owner_id = ?` bound to `ownerId`, in the same order as the placeholders. The extra test keeps the rest of the contract honest: the owner can still rename, and a stale version still reports `false`, so the fix scoped the write without breaking compare-and-set.',
  }),
  await huntTest(repoHunts, {
    slug: 'test-repo-pagination', title: 'Write the tests: keyset pagination', difficulty: 2, tier: 'core', subject: 'repo.js', exports: ['openDb', 'createRepo'],
    retrieves: 'testing-quality/test-design/test-boundaries',
    bugs: [
      { variant: 'spot-cursor-from-extra', name: 'builds the cursor from the extra row' },
      { variant: 'spot-limit-plus-one', name: 'never reports a next page' },
      { name: 'repeats the last row of each page', replace: ["'id > ?'", "'id >= ?'"], hidden: true },
    ],
    prompt: 'Pagination bugs hide at the page boundary. Write tests for `repo.list` with seeded data: a list exactly one page long, a list one row longer than a page, and a full walk through every page. Each test can open its own database (`createRepo(openDb())`) and create the tasks it needs. Bound any paging loop (at most 10 pages) so a broken cursor cannot loop forever.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { openDb, createRepo } from './repo.js';

      function seeded(n) {
        const repo = createRepo(openDb());
        for (let i = 1; i <= n; i++) repo.create(1, 'task ' + i);
        return repo;
      }

      function allIds(repo, limit) {
        const ids = [];
        let after = 0;
        for (let page = 0; page < 10 && after !== null; page++) {
          const res = repo.list(1, { after, limit });
          ids.push(...res.items.map((t) => t.id));
          after = res.next;
        }
        return ids;
      }

      test('exactly one page: no next page', () => {
        assert.equal(seeded(2).list(1, { limit: 2 }).next, null);
      });

      test('one row more than a page: next is the last returned id', () => {
        assert.equal(seeded(3).list(1, { limit: 2 }).next, 2);
      });

      test('walking the pages visits every row once', () => {
        assert.deepEqual(allIds(seeded(5), 2), [1, 2, 3, 4, 5]);
      });
    `,
    hints: ['Which list lengths sit on the boundary for a page size of 2?', 'Walk all pages and compare the ids you collected with the ids you created.'],
    explanation: 'The three sizes are the boundary values for a page of 2: exactly full (2 rows, no next page), one over (3 rows, `next` is the last **returned** id), and a full walk (every row exactly once). Each bug fails a different one: the extra-row cursor skips a row, `LIMIT limit` never reports a next page, and `>=` repeats rows. A walk over 5 rows alone would catch two of them; the exact `next` values catch the third.',
  }),
  await huntTest(repoHunts, {
    slug: 'test-repo-scoping', title: 'Write the tests: scoping and stale writes', difficulty: 2, subject: 'repo.js', exports: ['openDb', 'createRepo'],
    retrieves: 'testing-quality/test-writing/suites-judged-by-bugs-caught',
    bugs: [
      { variant: 'spot-update-unscoped', name: 'lets anyone rename any task' },
      { variant: 'spot-ignore-changes', name: 'reports stale renames as success' },
      { variant: 'spot-sql-injection', name: 'pastes the status filter into the SQL' },
      { name: 'reads any task by id', replace: ["WHERE id = ? AND owner_id = ?').get(id, ownerId);", "WHERE id = ?').get(id);"], hidden: true },
    ],
    prompt: 'Write the security and consistency tests for this repository: what another owner can read or change, what a stale version does, and whether a status filter can change the query. Each bug that slips through is a real incident, so the grader counts them.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { openDb, createRepo } from './repo.js';

      function setup() {
        const repo = createRepo(openDb());
        repo.create(1, 'mine');
        repo.create(2, 'theirs');
        return repo;
      }

      test('another owner can neither read nor rename my task', () => {
        const repo = setup();
        assert.equal(repo.get(2, 1), null);
        assert.equal(repo.rename(2, 1, 'hacked', 1), false);
        assert.equal(repo.get(1, 1).title, 'mine');
      });

      test('a stale version is reported as not renamed', () => {
        const repo = setup();
        assert.equal(repo.rename(1, 1, 'A', 1), true);
        assert.equal(repo.rename(1, 1, 'B', 1), false);
        assert.equal(repo.get(1, 1).title, 'A');
      });

      test('a status filter is a value, not SQL', () => {
        const repo = setup();
        assert.deepEqual(repo.list(1, { status: "x' OR owner_id = 2 OR 'a'='b", limit: 5 }).items, []);
      });
    `,
    hints: ['Seed two owners. For each method, ask what owner 2 must not be able to do with owner 1\'s task.', 'Rename twice with the same version. What should the second call return?', 'Try a status that contains a quote and an `OR`.'],
    explanation: 'A suite is judged by the bugs it catches, so each test aims at one plausible bug: a foreign read and a foreign write (the hidden bug and the unscoped `UPDATE`), a stale compare-and-set, and an injected filter. Notice that none of them needs a mock: a real in-memory database makes the test fail for the same reason production would.',
  }),
  fixEx({
    slug: 'fix-search-like', title: 'Fix: search is injectable and treats % as a wildcard', difficulty: 3, skills: ['code-reading', 'injection-defense', 'sql-transactions'],
    prompt: '`searchTasks(db, ownerId, q)` powers the search box. It must return `{ id, title }` rows of **that owner** whose title contains `q` literally (case-insensitive for ASCII, as SQLite\'s `LIKE` is), ordered by id. Today it pastes `q` into the SQL, so `\' OR 1=1 --` returns everyone\'s tasks, and searching for `100%` matches every title containing "100". Fix it with bound parameters and escaped `LIKE` wildcards (`%`, `_` and the escape character itself). The table is `tasks(id, owner_id, title)`.',
    buggy: code`
      export function searchTasks(db, ownerId, q) {
        const sql = \`SELECT id, title FROM tasks WHERE owner_id = \${ownerId} AND title LIKE '%\${q}%' ORDER BY id\`;
        return db.prepare(sql).all().map((r) => ({ ...r }));
      }
    `,
    fixed: code`
      export function searchTasks(db, ownerId, q) {
        const escaped = String(q).replace(/[\\\\%_]/g, (c) => '\\\\' + c);
        const sql = "SELECT id, title FROM tasks WHERE owner_id = ? AND title LIKE ? ESCAPE '\\\\' ORDER BY id";
        return db.prepare(sql).all(ownerId, '%' + escaped + '%').map((r) => ({ ...r }));
      }
    `,
    tests: [
      t('setup + plain search', has('searchTasks') + `
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE tasks (id INTEGER PRIMARY KEY, owner_id INTEGER, title TEXT)');
        for (const [o, t] of [[1, 'Write spec'], [1, 'Hit 100% coverage'], [1, 'Hit 1000 users'], [2, 'Secret spec'], [1, 'snake_case cleanup'], [1, 'snakeXcase'], [1, 'path\\\\to']]) db.prepare('INSERT INTO tasks (owner_id, title) VALUES (?, ?)').run(o, t);
        globalThis.__db = db;
        assert.deepStrictEqual(mod.searchTasks(db, 1, 'SPEC'), [{ id: 1, title: 'Write spec' }]);`),
      t('injection attempt finds nothing', `assert.deepStrictEqual(mod.searchTasks(globalThis.__db, 1, "' OR 1=1 --"), []);`),
      t('several matches come back ordered by id', `assert.deepStrictEqual(mod.searchTasks(globalThis.__db, 1, 'hit').map((r) => r.id), [2, 3]);`),
      t('% is literal', `assert.deepStrictEqual(mod.searchTasks(globalThis.__db, 1, '100%').map((r) => r.id), [2]);`),
      t('_ is literal', `assert.deepStrictEqual(mod.searchTasks(globalThis.__db, 1, 'snake_case').map((r) => r.id), [5]);`),
      t('backslash is literal and owner scope holds', `assert.deepStrictEqual(mod.searchTasks(globalThis.__db, 1, 'h\\\\t').map((r) => r.id), [7]); assert.deepStrictEqual(mod.searchTasks(globalThis.__db, 2, 'spec').map((r) => r.id), [4]);`),
    ],
    hints: ['Use `?` for both the owner id and the pattern.', 'A bound value is safe from injection, but `LIKE` still interprets `%` and `_` inside it.', 'Escape `\\`, `%` and `_` with a backslash, and add `ESCAPE \'\\\'` to the `LIKE`.'],
    explanation: 'Binding parameters stops injection, but `LIKE` patterns have their own mini-language: `%` and `_` are wildcards even in a bound value. So user input needs escaping **for LIKE** (with an `ESCAPE` clause), on top of binding **for SQL**. Reading search code, check both layers.',
  }),
  quiz({
    slug: 'quiz-bound-like', title: 'Is binding enough?', difficulty: 2, skills: ['code-reading', 'injection-defense'],
    reviewOf: ref('repositories', 'fix-search-like'),
    prompt: '`db.prepare("SELECT * FROM tasks WHERE owner_id = ? AND title LIKE ?").all(userId, "%" + q + "%")`. A user searches for `_`. What happens?',
    options: ['Every title with at least one character matches', 'Only titles that contain a literal underscore match', 'SQLite raises an error until the `_` is escaped', 'Nothing matches, because the `_` is bound as plain text'],
    answer: 0,
    hints: ['Binding protects the SQL. Does it change what LIKE does with the pattern?'],
    explanation: 'The value is bound, so there is no injection, but `LIKE` still treats `_` as "any single character" and `%` as "anything". The query is safe yet wrong. Escape wildcards and add an `ESCAPE` clause.',
  }),
  await checkedQuiz({
    slug: 'quiz-repo-results', title: 'What does the repository return?', difficulty: 2, skills: ['code-reading', 'authorization'],
    prompt: 'Using the lesson\'s **original** repository and seed data (owner 1 has tasks 1, 2, 4, 5; owner 2 has task 3; task 2 is done), what does this print?\n\n' + fence(code`
      show([
        repo.get(2, 1),
        repo.list(1, { status: 'done' }).items.map((t) => t.id),
        repo.rename(1, 4, 'Ship it', 1),
        repo.rename(1, 4, 'Ship it again', 1),
        repo.list(1, { after: 2 }).next,
      ]);
    `),
    run: { title: 'five calls', code: REPO + '\n\n' + SEED + "\nshow([repo.get(2, 1), repo.list(1, { status: 'done' }).items.map((t) => t.id), repo.rename(1, 4, 'Ship it', 1), repo.rename(1, 4, 'Ship it again', 1), repo.list(1, { after: 2 }).next]);", probes: { 36: ['r.changes'] } },
    options: ['[null,[2],true,false,null]', '[null,[2],true,true,null]', '[{"id":1,"title":"Write spec"},[2],true,false,null]', '[null,[2],true,false,4]'],
    answer: '[null,[2],true,false,null]',
    hints: ['After id 2, owner 1 has exactly two tasks, and the page size is 2.'],
    explanation: 'Owner 2 can\'t see task 1 (`null`). Only task 2 is done. The first rename matches version 1; the second uses the now-stale version 1 and changes nothing (`false`). After id 2 there are exactly two rows (4 and 5), no extra row, so `next` is `null`.',
  }),
  EXPLAIN_BACKS['crud-api/repositories'],
]);

// ---------------------------------------------------------------- lesson: REST handlers
const HANDLERS = code`
  // tasks/routes.js: handlers return { status, headers, body }; the framework sends them
  const store = new Map([[1, { id: 1, ownerId: 7, title: 'Write spec', version: 3 }]]);
  let nextId = 2;
  const send = (status, body, headers = {}) => ({ status, headers, body });

  function createTask(req) {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) return send(422, { errors: { title: 'required' } });
    const task = { id: nextId++, ownerId: req.user.id, title, version: 1 };
    store.set(task.id, task);
    return send(201, task, { location: \`/tasks/\${task.id}\` });
  }

  function getTask(req) {
    const task = store.get(Number(req.params.id));
    if (!task || task.ownerId !== req.user.id) return send(404, { error: 'not found' });
    return send(200, task, { etag: \`"\${task.version}"\` });
  }

  function updateTask(req) {
    const task = store.get(Number(req.params.id));
    if (!task || task.ownerId !== req.user.id) return send(404, { error: 'not found' });
    if (req.headers['if-match'] !== \`"\${task.version}"\`) return send(412, { error: 'stale version', current: task.version });
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : task.title;
    if (!title) return send(422, { errors: { title: 'required' } });
    const next = { ...task, title, version: task.version + 1 };
    store.set(task.id, next);
    return send(200, next, { etag: \`"\${next.version}"\` });
  }

  function deleteTask(req) {
    const task = store.get(Number(req.params.id));
    if (!task || task.ownerId !== req.user.id) return send(404, { error: 'not found' });
    store.delete(Number(req.params.id));
    return send(204, null);
  }
`;
const REQS = `const kim = { id: 7 };
const lee = { id: 8 };
const req = (user, params = {}, body, headers = {}) => ({ user, params, body, headers });
const status = (res) => res.status;`;

const restMd = `
## REST handlers: the status code is part of the answer

> **Recap** from [Status codes](/lesson/http-rest/http/status-codes) and [Caching & idempotency](/lesson/fullstack-crud/api-patterns/caching-idempotency): each outcome has one status code (201, 404, 412, 422 …), and an \`If-Match\` ETag turns a stale write into a 412. Here you read handlers against those rules and look for the line where a handler breaks them.

A CRUD API is a contract, and the status codes are half of it. Clients branch on them: 201 means "created, here is where", 404 means "not there, for you", 412 means "reload, someone else changed it", 401 means "log in again". Reading a handler, check each \`return\` against the convention:

| situation | status |
|---|---|
| created | **201** + \`Location\` header |
| read / updated | **200** (or **204** with no body) |
| validation failed | **422** (or 400) with field errors |
| not found, **or not yours** | **404**: never reveal that someone else's record exists |
| stale write (\`If-Match\` doesn't match the current \`ETag\`) | **412** (or 409) |
| deleted | **204** |
| delete of a missing record | **404**, the same answer as "not yours", so a caller cannot probe which ids exist |

DELETE is still idempotent when the second call answers 404: idempotency is about the effect on the server (the record stays gone), not about returning the same status code.

### Worked example

${annotateViz({
  title: 'tasks/routes.js',
  code: HANDLERS,
  regions: [
    { lines: [6, 12], kind: 'io', label: 'POST /tasks', note: 'Validate, then create with the **server-chosen** id and owner. 201 + Location.' },
    { lines: [14, 18], kind: 'risk', label: 'GET /tasks/:id', note: 'Path params are strings: `Number(...)` before the Map lookup. Not yours → 404. The ETag carries the version.' },
    { lines: [20, 29], kind: 'flow', label: 'PATCH /tasks/:id', note: 'Owner check → version check against `If-Match` → validate → write a new object and return the new ETag.' },
    { lines: [31, 36], kind: 'state', label: 'DELETE /tasks/:id', note: 'Missing or someone else\'s → the same 404, so the response never reveals which ids exist. Deleted → 204.' },
  ],
})}

${await traceViz({
  title: 'Two tabs edit the same task',
  code: HANDLERS + '\n\n' + REQS + `
const tabA = getTask(req(kim, { id: '1' }));
const tabB = getTask(req(kim, { id: '1' }));
console.log(status(updateTask(req(kim, { id: '1' }, { title: 'Spec v2' }, { 'if-match': tabA.headers.etag }))));
console.log(status(updateTask(req(kim, { id: '1' }, { title: 'Spec v3' }, { 'if-match': tabB.headers.etag }))));
console.log(status(deleteTask(req(lee, { id: '1' }))), status(deleteTask(req(kim, { id: '1' }))), status(deleteTask(req(kim, { id: '1' }))));`,
  probes: { 23: ["req.headers['if-match']", 'task.version'], 33: ['req.user.id', 'task?.ownerId'] },
  notes: {
    23: ['Tab A sends `"3"`, the current version: accepted, and the version becomes 4.', 'Tab B still has `"3"`, but the task is at version 4 now, so 412: tab B must reload instead of overwriting tab A.'],
    33: ['Lee is not the owner: 404, the same as if it did not exist.', 'Kim deletes it: 204.', 'Kim deletes it again: it is already gone, so 404, the same answer anyone gets for a missing id. Nothing changes on the server, so the delete is still idempotent.'],
  },
})}

### Common mistakes

- \`store.get(req.params.id)\`: path params are strings, so a Map keyed by numbers never matches.
- Comparing the \`If-Match\` header (a quoted string) with a number.
- Taking \`ownerId\` (or \`id\`, \`role\`, \`version\`) from the request body.
- Checking ownership only when the record exists and is not yours, but not when deciding whether to delete.
- Answering "missing" and "not yours" differently (204 vs 404, or 404 vs 403): the difference tells a caller which ids exist.
- Treating "invalid value" as "no change" (silently ignoring a bad field instead of returning 422).
`;

const HANDLER_DECOYS = [
  { from: "const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';", to: "const title = typeof req.body?.title !== 'string' ? '' : req.body.title.trim();" },
  { rename: ['next', 'updated'] },
  { from: 'store.delete(Number(req.params.id));', to: 'store.delete(task.id);' },
  { from: 'const send = (status, body, headers = {}) => ({ status, headers, body });', to: 'const send = (status, body, headers = {}) => ({ status, body, headers });' },
];

const restHunts = await hunt(HANDLERS, { prelude: REQS, skills: ['http-semantics'], decoys: HANDLER_DECOYS }, [
  { slug: 'spot-string-param', title: 'GET /tasks/1 is always 404',
    from: "function getTask(req) {\n  const task = store.get(Number(req.params.id));", to: "function getTask(req) {\n  const task = store.get(req.params.id);",
    prompt: 'Creating and updating tasks works, but `GET /tasks/1` returns 404 for its owner. Click the line that causes it.',
    driver: "console.log(status(getTask(req(kim, { id: '1' }))), status(updateTask(req(kim, { id: '1' }, { title: 'x' }, { 'if-match': '\"3\"' }))));", buggy: '404 200', fixed: '200 200',
    hints: ['What type is `req.params.id`, and what type are the Map\'s keys?'],
    explanation: 'Path parameters are always strings. `Map` keys compare with SameValueZero, so `"1"` and `1` are different keys and the lookup misses. The other handlers convert with `Number(...)`, and this one forgot. When one handler of a set misbehaves, diff it against its siblings.' },
  { slug: 'spot-etag-compare', title: 'Every update fails with 412', skills: ['consistency'],
    from: "if (req.headers['if-match'] !== `\"${task.version}\"`)", to: "if (req.headers['if-match'] != task.version)",
    prompt: 'The client copies the ETag from `GET` into `If-Match`, exactly as documented, yet every `PATCH` returns **412 stale version**. Click the line that causes it.',
    driver: "const etag = getTask(req(kim, { id: '1' })).headers.etag;\nconsole.log(etag, status(updateTask(req(kim, { id: '1' }, { title: 'x' }, { 'if-match': etag }))));", buggy: '"3" 412', fixed: '"3" 200',
    hints: ['ETags are quoted strings. What is `\'"3"\' != 3`?'],
    explanation: 'The ETag is the quoted string `"3"` (quotes included, per HTTP). Even loose `!=` converts `"\\"3\\""` to `NaN`, not 3, so the comparison always says "stale". Compare the header with exactly the format you sent in the ETag.' },
  { slug: 'spot-owner-from-body', title: 'Creating tasks in someone else\'s account', skills: ['authorization', 'crud-validation'],
    from: 'ownerId: req.user.id, title, version: 1', to: 'ownerId: req.body.ownerId ?? req.user.id, title, version: 1',
    prompt: 'A user created a task that appeared in **another user\'s** list, by adding `"ownerId": 8` to the request body. Click the line that causes it.',
    driver: "const res = createTask(req(kim, {}, { title: 'Phish', ownerId: 8 }));\nconsole.log(res.status, res.body.ownerId, res.headers.location);", buggy: '201 8 /tasks/2', fixed: '201 7 /tasks/2',
    hints: ['Where should the owner of a new record come from?'],
    explanation: 'The owner comes from the authenticated session (`req.user`), never from the body. Fields like `ownerId`, `id`, `role` and `version` are the server\'s to decide. Accepting them from clients is mass assignment, the same class of bug as copying a whole body into the stored record.' },
  { slug: 'spot-delete-unscoped', title: 'Any user can delete any task', skills: ['authorization'],
    from: "if (!task || task.ownerId !== req.user.id) return send(404, { error: 'not found' });\n  store.delete", to: "if (!task) return send(404, { error: 'not found' });\n  store.delete",
    prompt: 'Lee called `DELETE /tasks/1` on Kim\'s task. It answered 204, and Kim\'s task is gone. Click the line that causes it.',
    driver: "console.log(status(deleteTask(req(lee, { id: '1' }))), store.has(1), status(deleteTask(req(kim, { id: '1' }))));", buggy: '204 false 404', fixed: '404 true 204',
    hints: ['Which question does the guard ask: "does it exist?" or "is it yours?"'],
    explanation: 'The guard only asks "does it exist?", not "is it yours?", so anyone can delete anything. The original asks both in one condition: missing or not yours → the same 404 (the response never reveals that someone else\'s task exists), otherwise delete → 204. Scope every write by owner, not just reads.' },
  { slug: 'spot-silent-ignore', title: 'Blank titles are silently ignored', skills: ['crud-validation'],
    from: "const title = typeof req.body?.title === 'string' ? req.body.title.trim() : task.title;", to: 'const title = req.body?.title?.trim() || task.title;',
    prompt: 'Sending `{ "title": "   " }` to `PATCH /tasks/1` returns **200**, and the title is unchanged. The client thinks the edit worked. The API contract says a blank title is a 422. Click the line that causes it.',
    driver: "const r = updateTask(req(kim, { id: '1' }, { title: '   ' }, { 'if-match': '\"3\"' }));\nconsole.log(r.status, JSON.stringify(r.body));", buggy: '200 {"id":1,"ownerId":7,"title":"Write spec","version":4}', fixed: '422 {"errors":{"title":"required"}}',
    hints: ['What does `"" || task.title` evaluate to?'],
    explanation: 'The `||` fallback turns "present but blank" into "absent", so invalid input silently becomes a no-op that still bumps the version. The original distinguishes the two: absent → keep the title; present → must be a non-blank string. Silent fallbacks hide client bugs; a 422 surfaces them.' },
]);

const restHunt = Object.fromEntries(restHunts.map((e) => [e.id, e]));

const rest = lesson('rest-handlers', 'REST Handlers: Status Codes & Contracts', restMd, [
  retrieve('http-rest/http/status-by-scenario', matchEx({
    slug: 'match-status-codes', title: 'Status code → meaning for the client', skills: ['code-reading', 'http-semantics'],
    prompt: 'Match each status code to what a well-behaved client does when it receives it.',
    pairs: [
      ['201 Created', 'Read the Location header for the new URL'],
      ['401 Unauthorized', 'Send the user to log in again'],
      ['404 Not Found', 'Show "not found" and stop'],
      ['412 Precondition Failed', 'Reload the record and reapply the edit'],
      ['422 Unprocessable', 'Show field errors next to the inputs'],
      ['503 Service Unavailable', 'Retry later with backoff'],
    ],
    explanation: 'Status codes drive client behavior. A wrong code is a functional bug, even when the body looks right.',
  })),
  retrieve('fullstack-crud/api-patterns/etags-and-idempotency-keys', restHunt['spot-etag-compare']),
  restHunt['spot-string-param'],
  restHunt['spot-owner-from-body'],
  restHunt['spot-delete-unscoped'],
  restHunt['spot-silent-ignore'],
  huntFix(restHunts, 'spot-delete-unscoped', {
    slug: 'fix-delete-unscoped', title: 'Fix: any user can delete any task', difficulty: 2, tier: 'core', exports: ['deleteTask', 'getTask', 'createTask', 'updateTask', 'store'],
    skills: ['code-reading', 'debugging', 'authorization', 'http-semantics'],
    prompt: 'This is the handler module from the hunt "Any user can delete any task" (it exports `deleteTask`, `getTask` and `store`). Fix `deleteTask` so that a missing task and someone else\'s task get the **same** 404, and only the owner\'s delete removes the task (204).',
    extraTests: [
      { name: 'missing and not-yours answer identically', code: `
        const req = (user, id) => ({ user, params: { id }, headers: {} });
        assert.deepStrictEqual(mod.deleteTask(req({ id: 8 }, '1')), mod.deleteTask(req({ id: 8 }, '42')));
        assert.equal(mod.deleteTask(req({ id: 8 }, '1')).status, 404);` },
      { name: 'the other handlers still keep the contract', code: `
        const kim = { id: 7 }; const lee = { id: 8 };
        const req = (user, params = {}, body, headers = {}) => ({ user, params, body, headers });
        const created = mod.createTask(req(kim, {}, { title: '  Plan  ' }));
        assert.equal(created.status, 201); assert.equal(created.body.title, 'Plan'); assert.equal(created.headers.location, '/tasks/' + created.body.id);
        assert.equal(mod.createTask(req(kim, {}, { title: 42 })).status, 422);
        const id = String(created.body.id);
        assert.equal(mod.getTask(req(kim, { id })).headers.etag, '"1"');
        assert.equal(mod.getTask(req(lee, { id })).status, 404);
        assert.equal(mod.updateTask(req(lee, { id }, { title: 'x' }, { 'if-match': '"1"' })).status, 404);
        assert.equal(mod.updateTask(req(lee, { id }, { title: 'x' }, {})).status, 404);
        const ok = mod.updateTask(req(kim, { id }, { notes: 'no title field' }, { 'if-match': '"1"' }));
        assert.equal(ok.status, 200); assert.equal(ok.body.title, 'Plan'); assert.equal(ok.headers.etag, '"2"');
        assert.deepStrictEqual(mod.updateTask(req(kim, { id }, { title: 'y' }, { 'if-match': '"1"' })).body, { error: 'stale version', current: 2 });
        assert.equal(mod.updateTask(req(kim, { id }, { title: ' ' }, { 'if-match': '"2"' })).status, 422);
        assert.equal(mod.deleteTask(req(kim, { id })).status, 204);
        assert.equal(mod.getTask(req(kim, { id })).status, 404);` },
    ],
    hints: ['The guard asks only "does it exist?". What else must it ask before deleting?'],
    explanation: 'One condition, `task.ownerId !== req.user.id`, joins the existence check, and both cases share one response. The extra test compares the two 404 responses as whole objects: if they differed in any field, a caller could still tell "someone else\'s" from "missing", which is the existence oracle this course warns about.',
  }),
  await huntTest(restHunts, {
    slug: 'test-handler-statuses', title: 'Write the tests: status codes and error bodies', difficulty: 2, tier: 'core', subject: 'routes.js', exports: ['createTask', 'getTask', 'updateTask', 'deleteTask'],
    retrieves: 'testing-quality/assertions/assert-the-error',
    bugs: [
      { variant: 'spot-string-param', name: 'looks tasks up by the string id' },
      { variant: 'spot-delete-unscoped', name: 'deletes other users\' tasks' },
      { variant: 'spot-silent-ignore', name: 'ignores a blank title' },
      { name: 'answers 403 for someone else\'s task', replace: ["function getTask(req) {\n  const task = store.get(Number(req.params.id));\n  if (!task || task.ownerId !== req.user.id) return send(404, { error: 'not found' });", "function getTask(req) {\n  const task = store.get(Number(req.params.id));\n  if (!task) return send(404, { error: 'not found' });\n  if (task.ownerId !== req.user.id) return send(403, { error: 'forbidden' });"], hidden: true },
    ],
    prompt: 'The module keeps its tasks in a module-level `Map` that starts with task 1 (owner 7, title "Write spec", version 3); every test in your file shares it, so order your tests or create the records you need. Write tests that pin the **error** answers exactly: the status **and** the body. A test that only checks "it failed" passes against most of these bugs.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { getTask, updateTask, deleteTask } from './routes.js';

      const kim = { id: 7 };
      const lee = { id: 8 };
      const req = (user, params = {}, body, headers = {}) => ({ user, params, body, headers });

      test('the owner reads task 1 by its string id', () => {
        const res = getTask(req(kim, { id: '1' }));
        assert.equal(res.status, 200);
        assert.equal(res.body.title, 'Write spec');
      });

      test('someone else gets exactly the answer for a missing id', () => {
        const notYours = getTask(req(lee, { id: '1' }));
        assert.equal(notYours.status, 404);
        assert.deepEqual(notYours, getTask(req(lee, { id: '999' })));
      });

      test('deleting someone else\\'s task is a 404 and deletes nothing', () => {
        assert.deepEqual(deleteTask(req(lee, { id: '1' })).body, { error: 'not found' });
        assert.equal(getTask(req(kim, { id: '1' })).status, 200);
      });

      test('a blank title is a 422 with the field error', () => {
        const res = updateTask(req(kim, { id: '1' }, { title: '   ' }, { 'if-match': '"3"' }));
        assert.equal(res.status, 422);
        assert.deepEqual(res.body, { errors: { title: 'required' } });
      });
    `,
    hints: ['For each error, assert the status and the exact body (`assert.deepEqual`).', 'Compare the answer for someone else\'s task with the answer for an id that does not exist.', 'What should a title of three spaces produce?'],
    explanation: 'Asserting the error precisely is what catches these bugs: "not 200" would accept a 403, a 404 from the wrong lookup, or a 200 that silently ignored the title. Comparing the not-yours response with the missing-id response as whole objects is the strongest form: it pins the house rule (404 for missing or not yours) rather than one status code.',
  }),
  await huntTest(restHunts, {
    slug: 'test-etag-flow', title: 'Write the tests: ETags and owners', difficulty: 2, subject: 'routes.js', exports: ['createTask', 'getTask', 'updateTask'],
    retrieves: 'testing-quality/test-writing/suites-judged-by-bugs-caught',
    bugs: [
      { variant: 'spot-etag-compare', name: 'rejects the ETag it issued' },
      { variant: 'spot-owner-from-body', name: 'takes the owner from the body' },
      { name: 'does not bump the version on update', replace: ['const next = { ...task, title, version: task.version + 1 };', 'const next = { ...task, title };'], hidden: true },
    ],
    prompt: 'Write tests for the concurrency and ownership contract: an ETag from `GET` is accepted once by `PATCH` and is stale afterwards (412 with the current version), and a new task always belongs to the signed-in user, whatever the body says. The module starts with task 1 (owner 7, version 3).',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { createTask, getTask, updateTask } from './routes.js';

      const kim = { id: 7 };
      const req = (user, params = {}, body, headers = {}) => ({ user, params, body, headers });

      test('an ETag is accepted once, then it is stale', () => {
        const etag = getTask(req(kim, { id: '1' })).headers.etag;
        assert.equal(updateTask(req(kim, { id: '1' }, { title: 'v2' }, { 'if-match': etag })).status, 200);
        const again = updateTask(req(kim, { id: '1' }, { title: 'v3' }, { 'if-match': etag }));
        assert.equal(again.status, 412);
        assert.deepEqual(again.body, { error: 'stale version', current: 4 });
      });

      test('the owner of a new task is the signed-in user', () => {
        const res = createTask(req(kim, {}, { title: 'Mine', ownerId: 8 }));
        assert.equal(res.status, 201);
        assert.equal(res.body.ownerId, 7);
        assert.equal(res.headers.location, '/tasks/' + res.body.id);
      });
    `,
    hints: ['Use the ETag exactly as `GET` returned it, twice.', 'Send an `ownerId` in the body and check who owns the result.'],
    explanation: 'Two short scenarios catch all three bugs: a reused ETag must work once and then fail with the current version (catching both a broken comparison and a version that never moves), and a forged `ownerId` must be ignored. Each assertion is about the contract a client relies on, not about how the handler is written.',
  }),
  await checkedQuiz({
    slug: 'quiz-status-script', title: 'Predict the status codes', difficulty: 2, skills: ['code-reading', 'http-semantics'],
    prompt: 'Using the lesson\'s **original** handlers, what does this client script print?\n\n' + fence(code`
      const created = createTask(req(lee, {}, { title: ' Plan ' }));
      console.log([
        created.status,
        status(createTask(req(lee, {}, { title: '' }))),
        status(getTask(req(kim, { id: String(created.body.id) }))),
        status(updateTask(req(lee, { id: '2' }, { title: 'x' }, {}))),
        status(deleteTask(req(lee, { id: '99' }))),
      ].join(' '));
    `),
    run: { title: 'a client script', code: HANDLERS + '\n\n' + REQS + "\nconst created = createTask(req(lee, {}, { title: ' Plan ' }));\nconsole.log([created.status, status(createTask(req(lee, {}, { title: '' }))), status(getTask(req(kim, { id: String(created.body.id) }))), status(updateTask(req(lee, { id: '2' }, { title: 'x' }, {}))), status(deleteTask(req(lee, { id: '99' })))].join(' '));", probes: { 7: ['req.body'] } },
    options: ['201 422 404 412 404', '201 422 403 412 404', '200 422 404 200 404', '201 422 404 412 204'],
    answer: '201 422 404 412 404',
    hints: ['Kim is not the owner of Lee\'s new task.', 'The update has no `If-Match` header at all.'],
    explanation: 'Create → 201. A blank title → 422. Kim reading Lee\'s task → 404 (not 403, which would confirm it exists). The update without `If-Match` fails the version check → 412. Deleting a task that doesn\'t exist → 404, the same answer as for someone else\'s task, so ids cannot be probed.',
  }),
  stepsEx({
    slug: 'walk-404-vs-403', title: '404 or 403 for someone else\'s record?', skills: ['code-reading', 'authorization'],
    prompt: 'A teammate wants `getTask` to return **403** when the task exists but belongs to someone else, "because it is more accurate". Evaluate the change.',
    steps: [
      { text: 'With the change, a user who requests `/tasks/1`, `/tasks/2`, … gets 403 for ids that exist and 404 for ids that don\'t.',
        question: 'What can an attacker learn from that?', options: ['Which ids exist, and so how fast records grow', 'Nothing, since both answers carry no record data', 'The full contents of the other users\' records', 'Which fields of a record the caller may edit'], answer: 0 },
      { text: 'Enumerating ids reveals which records exist, how many customers or orders there are, and how fast they grow. With 404 for both cases, the responses are indistinguishable.',
        question: 'When is 403 the right code?', options: ['When the caller may see the record but not do this action', 'Never: a 404 is always the safer answer, for every record', 'For every authorization failure, whoever owns the record', 'Only on admin-only routes such as `/admin/stats` or `/admin/export`'], answer: 0 },
      { text: '403 fits when the caller can already see the record but may not change it (a team member viewing a task they can\'t edit). For records the caller should not know about at all, 404 is the safer answer. Tenant- and owner-scoped lookups give you that behavior for free.' },
    ],
    explanation: 'Status codes leak information. Choosing between 403 and 404 is a security decision about what a caller is allowed to learn.',
  }),
  EXPLAIN_BACKS['crud-api/rest-handlers'],
]);

// ---------------------------------------------------------------- lesson: transactions and N+1
const ORDERS = code`
  import { DatabaseSync } from 'node:sqlite';

  const db = new DatabaseSync(':memory:');
  db.exec(\`
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, stock INTEGER NOT NULL CHECK (stock >= 0));
    CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL);
    CREATE TABLE order_items (order_id INTEGER, product_id INTEGER, qty INTEGER);
    INSERT INTO products (id, name, stock) VALUES (1, 'Pen', 10), (2, 'Ink', 1), (3, 'Pad', 5);
  \`);

  let statements = 0;
  const run = (sql, ...args) => { statements++; return db.prepare(sql).run(...args); };
  const all = (sql, ...args) => { statements++; return db.prepare(sql).all(...args).map((r) => ({ ...r })); };

  function placeOrder(userId, items) {
    db.exec('BEGIN');
    try {
      const orderId = Number(run('INSERT INTO orders (user_id) VALUES (?)', userId).lastInsertRowid);
      for (const { productId, qty } of items) {
        run('UPDATE products SET stock = stock - ? WHERE id = ?', qty, productId);
        run('INSERT INTO order_items (order_id, product_id, qty) VALUES (?, ?, ?)', orderId, productId, qty);
      }
      db.exec('COMMIT');
      return { ok: true, orderId };
    } catch (err) {
      db.exec('ROLLBACK');
      return { ok: false, error: err.message };
    }
  }

  function ordersWithItems(userId) {
    const orders = all('SELECT id FROM orders WHERE user_id = ? ORDER BY id', userId);
    const ids = orders.map((o) => o.id);
    const items = ids.length ? all(\`SELECT order_id, product_id, qty FROM order_items WHERE order_id IN (\${ids.map(() => '?').join(',')})\`, ...ids) : [];
    return orders.map((o) => ({ id: o.id, items: items.filter((i) => i.order_id === o.id).map((i) => \`\${i.qty}x\${i.product_id}\`) }));
  }

  const stock = () => all('SELECT stock FROM products ORDER BY id').map((r) => r.stock).join(',');
`;

const txMd = `
## Transactions and N+1: reading for "all or nothing" and "how many queries?"

> **Recap** from [Transactions & consistency](/lesson/fullstack-crud/data-layer/transactions-and-consistency): writes that must succeed together go in one transaction, and any failure rolls all of them back. This lesson reads multi-statement code for the failure path that forgets to, and for queries hidden inside loops.

Two questions catch most data bugs in CRUD backends.

**1. If this fails halfway, what is left behind?** Placing an order touches several rows: the order, its items, and the stock of each product. If the second product is out of stock, the whole order must disappear, including the stock already taken from the first product. That is what \`BEGIN … COMMIT\` with \`ROLLBACK\` on error guarantees. When you read multi-statement writes, find the transaction boundary and check that **every** failure path rolls back.

**2. How many queries does this run for N records?** A loop that runs a query per record (an "N+1") is fine for 3 records and terrible for 3,000. The usual fix is one query that loads all children at once (\`WHERE order_id IN (?, ?, …)\`) and groups them in memory.

### Worked example

${await traceViz({
  title: 'Order 2 runs out of ink',
  code: ORDERS + `
console.log(JSON.stringify(placeOrder(42, [{ productId: 1, qty: 2 }])), stock());
console.log(JSON.stringify(placeOrder(42, [{ productId: 1, qty: 3 }, { productId: 2, qty: 2 }])), stock());
statements = 0;
console.log(JSON.stringify(ordersWithItems(42)), statements);`,
  probes: { 20: ['productId', 'qty'], 26: ['err.message'], 34: ['ids'] },
  notes: {
    20: ['Order 1: take 2 pens.', 'Order 2: take 3 pens; this succeeds for now…', '…then 2 inks, but only 1 is in stock. The CHECK constraint fails.'],
    26: 'ROLLBACK undoes the 3 pens and the half-inserted order as well.',
    34: 'One query for the orders, one for all their items, whatever the number of orders.',
  },
})}

Stock reads \`8,1,5\` after order 1 and **still** \`8,1,5\` after the failed order 2. Listing the orders took 2 statements, and it would still take 2 for a thousand orders.

### Common mistakes

- No transaction: a failure leaves an order without items, or stock taken for an order that doesn't exist.
- \`ROLLBACK\` in only one of the error paths, or an early \`return\` between \`BEGIN\` and \`COMMIT\`.
- Checking stock with a \`SELECT\` and *then* updating (a race). Let a constraint or a conditional \`UPDATE … WHERE stock >= ?\` do the check.
- A query inside a \`for\`/\`map\` over parent rows (N+1).
`;

const ORDER_DECOYS = [
  { from: 'const ids = orders.map((o) => o.id);', to: 'const ids = orders.map(({ id }) => id);' },
  { from: 'for (const { productId, qty } of items) {', to: 'for (const { qty, productId } of items) {' },
  { from: 'const run = (sql, ...args) => { statements++;', to: 'const run = (sql, ...args) => { statements += 1;' },
];

const txHunts = await hunt(ORDERS, { decoys: ORDER_DECOYS }, [
  { slug: 'spot-no-rollback', title: 'Failed orders still take stock', skills: ['sql-transactions'],
    from: "    db.exec('ROLLBACK');\n", to: "    db.exec('COMMIT');\n",
    prompt: 'After a failed order (not enough ink), the pens from that order are gone from stock and an empty order row exists. Click the line that causes it.',
    driver: "console.log(JSON.stringify(placeOrder(7, [{ productId: 1, qty: 3 }, { productId: 2, qty: 2 }])), stock(), all('SELECT COUNT(*) AS n FROM orders')[0].n);", buggy: '{"ok":false,"error":"CHECK constraint failed: stock >= 0"} 7,1,5 1', fixed: '{"ok":false,"error":"CHECK constraint failed: stock >= 0"} 10,1,5 0',
    hints: ['What does the catch block do with the work done so far?'],
    explanation: 'The catch block **commits** the partial work instead of rolling it back: the order row and the pen decrement stay. Inside a transaction, every failure path must `ROLLBACK`. Read the `catch` of a transaction as carefully as the happy path.' },
  { slug: 'spot-wrong-order-id', title: 'Items attached to the wrong order', skills: ['sql-transactions'],
    from: "const orderId = Number(run('INSERT INTO orders (user_id) VALUES (?)', userId).lastInsertRowid);", to: "const orderId = Number(run('INSERT INTO orders (user_id) VALUES (?)', userId).changes);",
    prompt: 'Every order\'s items show up under order 1. User 42\'s second order looks empty, and order 1 lists items from both. Click the line that causes it.',
    driver: "placeOrder(42, [{ productId: 1, qty: 1 }]);\nplaceOrder(42, [{ productId: 3, qty: 2 }]);\nconsole.log(JSON.stringify(ordersWithItems(42)));", buggy: '[{"id":1,"items":["1x1","2x3"]},{"id":2,"items":[]}]', fixed: '[{"id":1,"items":["1x1"]},{"id":2,"items":["2x3"]}]',
    hints: ['What does the result of `run()` contain: the new id, or the number of changed rows?'],
    explanation: '`changes` is the number of rows affected, always 1 for a single insert. The new row\'s id is `lastInsertRowid`. Both are numbers, so nothing fails loudly: the items are attached to order 1. When a value is "always the same" in the data, look for a counter mistaken for an id.' },
  { slug: 'spot-n-plus-one', title: 'The order history page is slow',     from: "  const items = ids.length ? all(`SELECT order_id, product_id, qty FROM order_items WHERE order_id IN (${ids.map(() => '?').join(',')})`, ...ids) : [];\n  return orders.map((o) => ({ id: o.id, items: items.filter((i) => i.order_id === o.id).map((i) => `${i.qty}x${i.product_id}`) }));",
    to: "  return orders.map((o) => ({ id: o.id, items: all('SELECT order_id, product_id, qty FROM order_items WHERE order_id = ?', o.id).map((i) => `${i.qty}x${i.product_id}`) }));",
    prompt: 'A customer with 300 orders waits seconds for their order history. The results are correct, but the statement counter shows **one query per order**. For 3 orders it should be 2 statements; it is 4. Click the line that causes it.',
    driver: "for (let i = 0; i < 3; i++) placeOrder(5, [{ productId: 3, qty: 1 }]);\nstatements = 0;\nconsole.log(JSON.stringify(ordersWithItems(5)), statements);", buggy: '[{"id":1,"items":["1x3"]},{"id":2,"items":["1x3"]},{"id":3,"items":["1x3"]}] 4', fixed: '[{"id":1,"items":["1x3"]},{"id":2,"items":["1x3"]},{"id":3,"items":["1x3"]}] 2',
    hints: ['Count the queries: one for the orders, then how many inside the `map`?'],
    explanation: 'A query inside `orders.map` runs once per order: 1 + N statements. The original loads every item in **one** `IN (...)` query and groups in memory: 2 statements, whatever N is. The data is identical, so tests that only check results never catch an N+1. Reading for "a query inside a loop" does.' },
]);

const txHunt = Object.fromEntries(txHunts.map((e) => [e.id, e]));

const tx = lesson('transactions', 'Transactions & N+1 Queries', txMd, [
  retrieve('fullstack-crud/data-layer/transactions-and-versions', txHunt['spot-no-rollback']),
  txHunt['spot-wrong-order-id'],
  retrieve('performance-caching/measuring-cost/n-plus-one', txHunt['spot-n-plus-one']),
  huntFix(txHunts, 'spot-wrong-order-id', {
    slug: 'fix-wrong-order-id', title: 'Fix: items attached to the wrong order', difficulty: 2, tier: 'core', exports: ['placeOrder', 'ordersWithItems', 'stock'],
    skills: ['code-reading', 'debugging', 'sql-transactions'],
    prompt: 'This is the orders module from the hunt "Items attached to the wrong order" (it exports `placeOrder` and `ordersWithItems`). Fix it so each order\'s items are stored under that order\'s own id.',
    extraTests: [
      { name: 'placeOrder returns the new order\'s id', code: `
        const a = mod.placeOrder(9, [{ productId: 1, qty: 1 }]);
        const b = mod.placeOrder(9, [{ productId: 1, qty: 1 }]);
        assert.equal(a.ok, true); assert.equal(b.orderId, a.orderId + 1);
        assert.deepStrictEqual(mod.ordersWithItems(9).map((o) => o.id), [a.orderId, b.orderId]);` },
      { name: 'a failed order still rolls back, and the last unit can be sold', code: `
        const before = mod.stock();
        const r = mod.placeOrder(10, [{ productId: 3, qty: 1 }, { productId: 2, qty: 5 }]);
        assert.equal(r.ok, false);
        assert.equal(mod.stock(), before);
        assert.deepStrictEqual(mod.ordersWithItems(10), []);
        const ink = Number(before.split(',')[1]);
        assert.equal(mod.placeOrder(10, [{ productId: 2, qty: ink }]).ok, true);
        // products 1, 2, 3 in id order: the earlier tests took 3 pens and 2 pads
        assert.equal(mod.stock(), '7,0,3');` },
    ],
    hints: ['What does `run()` return, and which of its fields is the new row\'s id?'],
    explanation: '`changes` counts affected rows (always 1 here); `lastInsertRowid` is the id SQLite assigned. Both are numbers, so the bug type-checks and runs. The extra test asserts the returned id directly, which is the cheapest place to catch "a counter mistaken for an id".',
  }),
  await huntTest(txHunts, {
    slug: 'test-order-writes', title: 'Write the tests: all or nothing, and two queries', difficulty: 2, tier: 'core', subject: 'orders.js', exports: ['placeOrder', 'ordersWithItems', 'stock', 'statements'],
    retrieves: 'testing-quality/test-writing/suites-judged-by-bugs-caught',
    bugs: [
      { variant: 'spot-no-rollback', name: 'keeps half of a failed order' },
      { variant: 'spot-wrong-order-id', name: 'attaches items to the wrong order' },
      { variant: 'spot-n-plus-one', name: 'runs one query per order' },
    ],
    prompt: 'The module opens its own in-memory database (stock starts at `10,1,5` for products 1, 2, 3) and counts every statement in the exported `statements` (an ES module live binding: read it before and after a call). Write tests that catch a half-saved failed order, items stored under the wrong order, and an N+1 query in `ordersWithItems`. The last one returns the right data, so only a query count can catch it.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { placeOrder, ordersWithItems, stock, statements } from './orders.js';

      test('a failed order leaves stock and orders untouched', () => {
        const r = placeOrder(1, [{ productId: 1, qty: 3 }, { productId: 2, qty: 2 }]);
        assert.equal(r.ok, false);
        assert.equal(stock(), '10,1,5');
        assert.deepEqual(ordersWithItems(1), []);
      });

      test('each order keeps its own items', () => {
        const a = placeOrder(2, [{ productId: 1, qty: 1 }]);
        const b = placeOrder(2, [{ productId: 3, qty: 2 }]);
        assert.deepEqual(ordersWithItems(2), [{ id: a.orderId, items: ['1x1'] }, { id: b.orderId, items: ['2x3'] }]);
      });

      test('listing orders takes two queries, however many orders', () => {
        for (let i = 0; i < 3; i++) placeOrder(3, [{ productId: 3, qty: 1 }]);
        const before = statements;
        ordersWithItems(3);
        assert.equal(statements - before, 2);
      });
    `,
    hints: ['After a failed order, check both the stock and whether an order row exists.', 'Place two orders for one user and compare the whole result of `ordersWithItems`.', 'Results cannot reveal an N+1. What can?'],
    explanation: 'Each test checks a different kind of evidence: what a failure left behind (stock and order rows), which parent each child belongs to (the whole nested result, not just counts), and how much work a read did (statements). The N+1 is the lesson of the suite: identical data, so any test that looks only at results passes against it.',
  }),
  fixEx({
    slug: 'fix-transfer-tx', title: 'Fix: a failed transfer loses stock', difficulty: 2, skills: ['code-reading', 'sql-transactions'],
    prompt: '`transferStock(db, fromId, toId, qty)` moves stock between two warehouses (`warehouses(id, stock CHECK (stock >= 0))`). When the source doesn\'t have enough, the second update fails, but the first already ran, so stock is created out of thin air. Make it all-or-nothing:\n\n- run both updates in one transaction;\n- on any error, roll back and return `{ ok: false, error: <message> }`;\n- on success, return `{ ok: true }`;\n- a non-positive or non-integer `qty` returns `{ ok: false, error: "bad qty" }` without touching the database;\n- the connection must be usable afterwards (no transaction left open).',
    buggy: code`
      export function transferStock(db, fromId, toId, qty) {
        try {
          db.prepare('UPDATE warehouses SET stock = stock + ? WHERE id = ?').run(qty, toId);
          db.prepare('UPDATE warehouses SET stock = stock - ? WHERE id = ?').run(qty, fromId);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: err.message };
        }
      }
    `,
    fixed: code`
      export function transferStock(db, fromId, toId, qty) {
        if (!Number.isInteger(qty) || qty <= 0) return { ok: false, error: 'bad qty' };
        db.exec('BEGIN');
        try {
          db.prepare('UPDATE warehouses SET stock = stock + ? WHERE id = ?').run(qty, toId);
          db.prepare('UPDATE warehouses SET stock = stock - ? WHERE id = ?').run(qty, fromId);
          db.exec('COMMIT');
          return { ok: true };
        } catch (err) {
          db.exec('ROLLBACK');
          return { ok: false, error: err.message };
        }
      }
    `,
    tests: [
      t('setup and a valid transfer', has('transferStock') + `
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE warehouses (id INTEGER PRIMARY KEY, stock INTEGER NOT NULL CHECK (stock >= 0)); INSERT INTO warehouses VALUES (1, 5), (2, 0);');
        globalThis.__wh = db;
        const stock = () => db.prepare('SELECT stock FROM warehouses ORDER BY id').all().map((r) => r.stock);
        globalThis.__stock = stock;
        assert.deepStrictEqual(mod.transferStock(db, 1, 2, 3), { ok: true }); assert.deepStrictEqual(stock(), [2, 3]);`),
      t('not enough stock rolls everything back', `
        const r = mod.transferStock(globalThis.__wh, 1, 2, 4);
        assert.equal(r.ok, false); assert.match(r.error, /CHECK constraint failed/);
        assert.deepStrictEqual(globalThis.__stock(), [2, 3]);`),
      t('no transaction is left open', `
        mod.transferStock(globalThis.__wh, 1, 2, 99);
        assert.equal(globalThis.__wh.isTransaction, false);
        assert.deepStrictEqual(mod.transferStock(globalThis.__wh, 2, 1, 1), { ok: true }); assert.deepStrictEqual(globalThis.__stock(), [3, 2]);`),
      t('bad qty is rejected without writes', `
        for (const q of [0, -2, 1.5, '2']) assert.deepStrictEqual(mod.transferStock(globalThis.__wh, 1, 2, q), { ok: false, error: 'bad qty' });
        assert.deepStrictEqual(globalThis.__stock(), [3, 2]);`),
    ],
    hints: ['Trace the failing case: which update has already run when the second one throws?', 'Wrap both updates in `BEGIN` … `COMMIT`, and `ROLLBACK` in the `catch`.', 'Validate `qty` before opening the transaction.'],
    explanation: 'Without a transaction, each statement commits on its own, so the "+qty" survives even though the "−qty" failed: the transfer created stock. One transaction makes both updates succeed or neither. Notice that the buggy version even *returned* the right error, which is why reading for "what was left behind?" matters more than the return value.',
  }),
  quiz({
    slug: 'quiz-check-then-update', title: 'Check, then update?', difficulty: 2, skills: ['code-reading', 'sql-transactions', 'consistency'],
    reviewOf: ref('transactions', 'fix-transfer-tx'),
    prompt: 'A reviewer sees this in an async web handler backed by a shared database:\n\n' + fence(code`
      const { stock } = await db.get('SELECT stock FROM products WHERE id = ?', id);
      if (stock < qty) return res.status(409).json({ error: 'out of stock' });
      await db.run('UPDATE products SET stock = stock - ? WHERE id = ?', qty, id);
    `) + '\n\nWhat is the problem?',
    options: ['Two requests can both pass the check, so stock is oversold', '409 is the wrong status: out of stock should be a 422', 'The comparison should be `<=`, or the last unit is never sold', 'Nothing: the check already prevents stock from going negative'],
    answer: 0,
    hints: ['What can another request do between the `SELECT` and the `UPDATE`?'],
    explanation: 'Check-then-act across two statements is a race: concurrent requests both read the same stock and both update. Make the database enforce it atomically: `UPDATE … SET stock = stock - ? WHERE id = ? AND stock >= ?` and check `changes`, or rely on a `CHECK` constraint inside a transaction.',
  }),
  EXPLAIN_BACKS['crud-api/transactions'],
]);

export default module_(M, 'CRUD APIs: Repositories, Handlers & Transactions', [repos, rest, tx]);
