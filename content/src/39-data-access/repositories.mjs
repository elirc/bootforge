import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, DB, SPY, SEED_MD } from './_da.mjs';

const NL = String.fromCharCode(10);
const M = 'repositories';

const ADA = { id: 1, email: 'ada@example.com', displayName: 'Ada Lovelace', isAdmin: true, createdAt: '2026-01-05T10:00:00Z' };
const GRACE = { id: 2, email: 'grace@example.com', displayName: 'Grace Hopper', isAdmin: false, createdAt: '2026-02-11T09:30:00Z' };
const MARGARET = { id: 4, email: 'margaret@example.com', displayName: 'Margaret Hamilton', isAdmin: false, createdAt: '2026-04-02T08:00:00Z' };

const TO_USER = code`
  const toUser = (row) => ({
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    isAdmin: row.is_admin === 1,
    createdAt: row.created_at,
  });
`;

// ---------- Lesson 1: repository basics ----------

const repositoryBasics = lesson('repository-basics', 'A repository over real SQLite', `
## Where this course starts

In **SQL & Data** you wrote queries, and in **Full-Stack CRUD** you built repositories over plain arrays. This course puts the two together and goes further: real SQLite behind every repository, a query builder you can trust, the ideas inside ORMs (identity map, unit of work, lazy loading), N+1 queries, transactions that span repositories, migrations, and soft deletes.

## What a repository is

A **repository** looks like a collection of domain objects: \`findById\`, \`findByEmail\`, \`create\`, \`rename\`. Callers never see SQL, column names, or the database driver. That gives you one place to fix a query, one place to map rows to objects, and a seam where tests can swap in a fake.

## The node:sqlite API you need

\`\`\`js
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(':memory:');
const stmt = db.prepare('SELECT * FROM users WHERE id = ?');
stmt.get(1);      // one row object, or undefined
stmt.all();       // array of row objects
db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run('Ada', 1);
// run() returns { changes, lastInsertRowid }
\`\`\`

Values always go in as \`?\` parameters, never pasted into the SQL text. Rows come back as objects with a **null prototype** and the column names as keys.

### Worked example: findUserById

\`\`\`js
const toUser = (row) => ({
  id: row.id,
  email: row.email,
  displayName: row.display_name,
  isAdmin: row.is_admin === 1,
  createdAt: row.created_at,
});

export function findUserById(db, id) {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  return row === undefined ? null : toUser(row);
}
\`\`\`

Line by line: \`toUser\` turns a database row into the object the rest of the app expects (camelCase keys, a real boolean). The query uses one \`?\` placeholder and passes \`id\` to \`get\`. \`get\` returns \`undefined\` when nothing matches, and the repository turns that into \`null\`, so callers have one "not found" value to check.

### Common mistakes

- Building SQL with template strings: \`WHERE email = '\${email}'\`. A quote in the value breaks the query, and a crafted value rewrites it.
- Returning raw rows. Callers then depend on column names, and \`assert.deepStrictEqual\` fails because of the null prototype.
- Forgetting that \`lastInsertRowid\` is the new id. Re-read the row with it instead of guessing.
- Copying every input field into the INSERT. A request body with \`isAdmin: true\` should not make anyone an admin.
`, [
  quiz({
    slug: 'quiz-repository-role',
    prompt: 'A route handler calls `users.findByEmail(email)`. Which detail should the handler **not** need to know?',
    options: [
      'The table and column names, and that the query uses a `?` placeholder',
      'That the method returns `null`, not `undefined`, when no user matches the id',
      'That the returned object has a `displayName` property',
      'That the method takes an email address',
    ],
    answer: 0,
    hints: ['A repository is a contract: inputs, outputs, and "not found". Everything else is hidden.'],
    explanation: 'The handler depends on the repository\'s contract: arguments, return shape, and the not-found value. SQL text, table names, and the driver stay inside the repository so they can change without touching callers.',
  }),
  outputEx({
    slug: 'output-rows-to-users',
    title: 'Rows in, users out',
    prompt: 'A Map stands in for the database here (`rows.get` behaves like `stmt.get`: a row object or `undefined`). Predict exactly what this prints.',
    code: code`
      const rows = new Map([[1, { id: 1, display_name: 'Ada', is_admin: 1 }]]);
      const get = (id) => rows.get(id);
      const toUser = (r) => ({ id: r.id, displayName: r.display_name, isAdmin: r.is_admin === 1 });
      const find = (id) => { const r = get(id); return r === undefined ? null : toUser(r); };
      console.log(find(1));
      console.log(find(2));
      console.log(get(2));
    `,
    hints: ['`is_admin` is the number 1.', 'What does `Map#get` return for a missing key, and what does `find` turn it into?'],
    explanation: 'The mapper renames `display_name` and turns the stored 1 into `true`. A missing row comes back from the driver as `undefined`; the repository method converts it to `null`, its single documented not-found value.',
  }),
  stepsEx({
    slug: 'worked-find-by-id',
    title: 'Designing findById',
    prompt: 'Goal: write a repository method that loads one user and hides every database detail from the caller.',
    steps: [
      { text: 'First attempt: `return db.prepare("SELECT * FROM users WHERE id = ?").get(id);`. It works in a quick console test.',
        question: 'What does a caller receive for a missing id?', options: ['`undefined`', '`null`', 'An empty object', 'It throws'], answer: 0 },
      { text: 'A missing row gives `undefined`. Callers would also get keys like `display_name` and `is_admin: 1`, so the column layout leaks into every handler.',
        question: 'Where should `display_name` become `displayName`?', options: ['In one mapping function inside the repository', 'In each route handler', 'In the SQL with `AS` in every query, plus the handlers'], answer: 0 },
      { text: 'Add `toUser(row)` inside the repository: rename keys, turn `is_admin` into `row.is_admin === 1`. Every method that returns users goes through it.',
        question: 'What should the method return when the row is missing?', options: ['`null`, a single documented not-found value', '`undefined`, whatever the driver happens to give back', '`{}` so callers never crash'], answer: 0 },
      { text: 'Final version: `const row = stmt.get(id); return row === undefined ? null : toUser(row);`. The caller sees a clean user object or `null`, nothing else.' },
    ],
    hints: ['Think about what the caller has to know at each step.'],
    explanation: 'A repository method has three jobs: run a parameterized query, map the row to the domain shape, and normalize "not found". Doing all three in one place keeps the rest of the app independent of the schema.',
  }),
  codeEx({
    slug: 'find-user-by-id',
    title: 'findUserById',
    difficulty: 1,
    prompt: SEED_MD + '\n\nExport `findUserById(db, id)` that returns `{ id, email, displayName, isAdmin, createdAt }` for the user (with `isAdmin` a real boolean) or `null` when no row matches. Ignore `deleted_at` for now; a later lesson adds scopes.',
    starter: S('findUserById(db, id)'),
    solution: TO_USER + NL + code`
      export function findUserById(db, id) {
        const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
        return row === undefined ? null : toUser(row);
      }
    `,
    tests: [
      t('maps an admin and a regular user', `${has('findUserById')}${DB}
        assert.deepStrictEqual(mod.findUserById(db, 1), ${JSON.stringify(ADA)});
        assert.deepStrictEqual(mod.findUserById(db, 2), ${JSON.stringify(GRACE)});`),
      t('missing id returns null, not undefined', `${has('findUserById')}${DB}
        assert.strictEqual(mod.findUserById(db, 99), null);`),
    ],
    hints: ['`get(id)` returns one row or `undefined`.', 'Map `display_name`, `is_admin` (compare to 1), and `created_at`.'],
    explanation: 'The query is parameterized, the row goes through one mapping function, and `undefined` becomes `null`. Comparing `is_admin === 1` gives a true boolean, because SQLite has no boolean type.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'create-user',
    title: 'createUser',
    prompt: SEED_MD + '\n\nExport `createUser(db, input, now)` that inserts a user with `input.email`, `input.displayName`, and `created_at = now`, then returns the new user in the same shape as `findUserById` (`{ id, email, displayName, isAdmin, createdAt }`). New users are **never** admins, even if `input.isAdmin` is `true`. Use `?` placeholders: emails and names may contain quotes.',
    starter: S('createUser(db, input, now)'),
    solution: TO_USER + NL + code`
      export function createUser(db, input, now) {
        const info = db.prepare('INSERT INTO users (email, display_name, created_at) VALUES (?, ?, ?)')
          .run(input.email, input.displayName, now);
        const row = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid));
        return toUser(row);
      }
    `,
    tests: [
      t('inserts and returns the mapped user', `${has('createUser')}${DB}
        const u = mod.createUser(db, { email: "o'neil@example.com", displayName: "Shaq O'Neal" }, '2026-07-01T00:00:00Z');
        assert.deepStrictEqual(u, { id: 5, email: "o'neil@example.com", displayName: "Shaq O'Neal", isAdmin: false, createdAt: '2026-07-01T00:00:00Z' });
        assert.equal(plain(db.prepare('SELECT display_name FROM users WHERE id = 5').get()).display_name, "Shaq O'Neal");`),
      t('ignores isAdmin from the input', `${has('createUser')}${DB}
        const u = mod.createUser(db, { email: 'eve@example.com', displayName: 'Eve', isAdmin: true }, '2026-07-02T00:00:00Z');
        assert.equal(u.isAdmin, false);
        assert.equal(plain(db.prepare('SELECT is_admin FROM users WHERE email = ?').get('eve@example.com')).is_admin, 0);`),
      t('each insert gets its own id and stored createdAt', `${has('createUser')}${DB}
        const a = mod.createUser(db, { email: 'a@x.io', displayName: 'A' }, 't1');
        const b = mod.createUser(db, { email: 'b@x.io', displayName: 'B' }, 't2');
        assert.deepStrictEqual([a.id, b.id], [5, 6]);
        assert.equal(typeof b.id, 'number');
        assert.deepStrictEqual(b, { id: 6, email: 'b@x.io', displayName: 'B', isAdmin: false, createdAt: 't2' });
        assert.equal(plain(db.prepare('SELECT created_at FROM users WHERE id = 6').get()).created_at, 't2');`),
    ],
    hints: ['`run(...)` returns `{ lastInsertRowid }`.', 'List only the columns you mean to set; `is_admin` takes its default of 0.'],
    explanation: 'Naming the inserted columns explicitly is the defense against mass assignment: extra input fields simply have nowhere to go. Re-reading the row by `lastInsertRowid` returns exactly what the database stored, including defaults.',
    skills: ['injection-defense', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-create',
    title: 'Assemble createUser',
    prompt: 'Arrange the lines into `createUser(db, input, now)`. Assume `findUserById` is in scope.',
    lines: [
      'function createUser(db, input, now) {',
      "  const sql = 'INSERT INTO users (email, display_name, created_at) VALUES (?, ?, ?)';",
      '  const info = db.prepare(sql).run(input.email, input.displayName, now);',
      '  return findUserById(db, Number(info.lastInsertRowid));',
      '}',
    ],
    distractors: ['  const info = db.exec(sql, input.email, input.displayName, now);'],
    hints: ['You need the SQL text before you can prepare it.', '`exec` runs raw SQL and takes no parameters.'],
    explanation: '`prepare(sql).run(...)` binds the three values to the placeholders and reports `lastInsertRowid`. `db.exec` runs SQL text with no parameters and returns nothing useful, so it cannot do a safe insert.',
    skills: ['injection-defense'],
  }),
  spotEx({
    slug: 'spot-interpolated-email',
    title: 'The apostrophe crash',
    prompt: 'Signing in as `o\'brien@example.com` throws `SqliteError: near "brien": syntax error`. Every other email works. Click the buggy line.',
    code: code`
      const toUser = (row) => ({ id: row.id, email: row.email, displayName: row.display_name });

      export function findUserByEmail(db, email) {
        const normalized = email.trim().toLowerCase();
        const row = db.prepare(\`SELECT * FROM users WHERE email = '\${normalized}'\`).get();
        return row === undefined ? null : toUser(row);
      }`,
    bugLines: [5],
    hints: ['Where does the email end up inside the SQL text?'],
    explanation: 'Line 5 pastes the email into the SQL string. The apostrophe in `o\'brien` closes the string literal early, so SQLite sees garbage. It is also SQL injection: a crafted email can change the query. The fix is `prepare("SELECT * FROM users WHERE email = ?").get(normalized)`.',
    skills: ['debugging', 'injection-defense'],
  }),
  codeEx({
    slug: 'update-display-name',
    title: 'updateDisplayName',
    prompt: SEED_MD + '\n\nExport `updateDisplayName(db, id, name)` that sets the user\'s `display_name` and returns `true` if a row was updated or `false` if no user has that id. Use the `changes` count from `run()`.',
    starter: S('updateDisplayName(db, id, name)'),
    solution: code`
      export function updateDisplayName(db, id, name) {
        const info = db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(name, id);
        return info.changes === 1;
      }
    `,
    tests: [
      t('updates an existing user', `${has('updateDisplayName')}${DB}
        assert.strictEqual(mod.updateDisplayName(db, 2, 'Rear Admiral "Amazing" Grace'), true);
        assert.equal(plain(db.prepare('SELECT display_name FROM users WHERE id = 2').get()).display_name, 'Rear Admiral "Amazing" Grace');
        assert.equal(plain(db.prepare('SELECT display_name FROM users WHERE id = 1').get()).display_name, 'Ada Lovelace', 'only user 2 changes');`),
      t('missing user returns false', `${has('updateDisplayName')}${DB}
        assert.strictEqual(mod.updateDisplayName(db, 99, 'Nobody'), false);`),
      t('soft-deleted users are still rows; only that row changes', `${has('updateDisplayName')}${DB}
        assert.strictEqual(mod.updateDisplayName(db, 3, 'Linus Torvalds'), true);
        assert.deepStrictEqual(db.prepare('SELECT display_name FROM users ORDER BY id').all().map((r) => r.display_name), ['Ada Lovelace', 'Grace Hopper', 'Linus Torvalds', 'Margaret Hamilton']);
        assert.strictEqual(mod.updateDisplayName(db, 1, 'Ada Lovelace'), true, 'an update to the same value still matched a row');`),
    ],
    hints: ['`run()` returns an object with `changes`.', "Pass the name as a `?` parameter (names can contain quotes), and return `info.changes === 1` so a missing id gives `false`."],
    explanation: '`changes` tells you how many rows the statement touched, so the repository can report "not found" without a separate SELECT. One statement also avoids the gap between checking and writing.',
  }),
  fillEx({
    slug: 'fill-find-by-email',
    title: 'Complete findByEmail',
    prompt: 'Complete the method so it uses a placeholder and returns `null` for a missing user.',
    template: "const row = db.prepare('SELECT * FROM users WHERE email = ___').get(email);\nreturn row === ___ ? null : toUser(row);",
    blanks: [['?'], ['undefined']],
    hints: ['What does `get()` return when nothing matches?'],
    explanation: 'The `?` placeholder keeps the value out of the SQL text. `get()` returns `undefined` for no match, and the repository translates that into its documented `null`.',
    skills: ['injection-defense'],
  }),
  codeEx({
    slug: 'find-users-by-ids',
    title: 'findUsersByIds with one query',
    prompt: SEED_MD + '\n\nExport `findUsersByIds(db, ids)` that returns mapped users (`{ id, email, displayName, isAdmin, createdAt }`) using **one** `SELECT ... WHERE id IN (?, ?, ...)` query. Return one user per distinct id, in the order the ids first appear, and skip ids with no row. An empty `ids` array returns `[]` without running any query.',
    starter: S('findUsersByIds(db, ids)'),
    solution: TO_USER + NL + code`
      export function findUsersByIds(db, ids) {
        const unique = [...new Set(ids)];
        if (unique.length === 0) return [];
        const marks = unique.map(() => '?').join(', ');
        const rows = db.prepare('SELECT * FROM users WHERE id IN (' + marks + ')').all(...unique);
        const byId = new Map(rows.map((r) => [r.id, toUser(r)]));
        return unique.filter((id) => byId.has(id)).map((id) => byId.get(id));
      }
    `,
    tests: [
      t('keeps input order, dedupes, skips missing, one query', `${has('findUsersByIds')}${DB}${SPY}
        const s = spy(db);
        const got = mod.findUsersByIds(s, [4, 1, 99, 1]);
        assert.deepStrictEqual(got, ${JSON.stringify([MARGARET, ADA])});
        assert.equal(s.log.length, 1, 'expected exactly one query, saw ' + s.log.length);`),
      t('empty list runs no query', `${has('findUsersByIds')}${DB}${SPY}
        const s = spy(db);
        assert.deepStrictEqual(mod.findUsersByIds(s, []), []);
        assert.equal(s.log.length, 0);`),
      t('soft-deleted users are found too, mapped like the rest', `${has('findUsersByIds')}${DB}${SPY}
        const s = spy(db);
        assert.deepStrictEqual(mod.findUsersByIds(s, [3, 2]), [{ id: 3, email: 'linus@example.com', displayName: 'Linus T', isAdmin: false, createdAt: '2026-03-20T14:15:00Z' }, ${JSON.stringify(GRACE)}]);
        assert.deepStrictEqual(mod.findUsersByIds(s, [98, 99]), []);
        assert.equal(s.log.length, 2);`),
    ],
    hints: ['Build one `?` per distinct id and spread the ids into `all(...)`.', 'SQL returns rows in any order; index them in a `Map` and walk your id list.', 'Return early for no ids: there is nothing to load, and PostgreSQL and MySQL reject an empty `IN ()`.'],
    explanation: 'An `IN` list with one placeholder per id keeps every value parameterized. SQL does not promise any row order, so the repository restores the caller\'s order from a Map. This batch method is the building block for fixing N+1 queries later in the course.',
    skills: ['injection-defense', 'data-transformation'],
  }),
  codeEx({
    slug: 'user-repository',
    title: 'Challenge: a user repository',
    difficulty: 3,
    prompt: SEED_MD + '\n\nExport `createUserRepository(db)` returning an object with:\n\n' +
      '- `findById(id)`: mapped user `{ id, email, displayName, isAdmin, createdAt }` or `null`.\n' +
      '- `findByEmail(email)`: same, matching after trimming and lowercasing the argument.\n' +
      '- `create({ email, displayName }, now)`: trim and lowercase the email; throw a `TypeError` if it has no `@` or if `displayName` is not a non-empty string. Insert (never as admin) and return the mapped user. If the email is already taken (SQLite reports `UNIQUE constraint failed`), throw an `Error` whose `code` property is `\'DUPLICATE_EMAIL\'`. Rethrow any other database error unchanged.\n' +
      '- `rename(id, displayName)`: `true` if a row changed, else `false`.\n' +
      '- `count()`: number of rows in `users`.',
    starter: S('createUserRepository(db)'),
    solution: TO_USER + NL + code`
      export function createUserRepository(db) {
        const byId = db.prepare('SELECT * FROM users WHERE id = ?');
        const byEmail = db.prepare('SELECT * FROM users WHERE email = ?');
        const insert = db.prepare('INSERT INTO users (email, display_name, created_at) VALUES (?, ?, ?)');
        const one = (row) => (row === undefined ? null : toUser(row));
        return {
          findById: (id) => one(byId.get(id)),
          findByEmail: (email) => one(byEmail.get(String(email).trim().toLowerCase())),
          create({ email, displayName }, now) {
            const clean = String(email ?? '').trim().toLowerCase();
            if (!clean.includes('@')) throw new TypeError('invalid email');
            if (typeof displayName !== 'string' || displayName.trim() === '') throw new TypeError('displayName required');
            let info;
            try {
              info = insert.run(clean, displayName, now);
            } catch (err) {
              if (/UNIQUE constraint failed/.test(err.message)) {
                const dup = new Error('email already registered');
                dup.code = 'DUPLICATE_EMAIL';
                throw dup;
              }
              throw err;
            }
            return one(byId.get(Number(info.lastInsertRowid)));
          },
          rename: (id, displayName) => db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(displayName, id).changes === 1,
          count: () => db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
        };
      }
    `,
    tests: [
      t('finds by id and normalized email', `${has('createUserRepository')}${DB}
        const repo = mod.createUserRepository(db);
        assert.deepStrictEqual(repo.findById(1), ${JSON.stringify(ADA)});
        assert.deepStrictEqual(repo.findByEmail('  GRACE@Example.com '), ${JSON.stringify(GRACE)});
        assert.strictEqual(repo.findById(42), null);
        assert.strictEqual(repo.findByEmail('nobody@example.com'), null);`),
      t('create normalizes, validates, and never grants admin', `${has('createUserRepository')}${DB}
        const repo = mod.createUserRepository(db);
        const u = repo.create({ email: ' New@Example.com ', displayName: 'New Person', isAdmin: true }, '2026-08-01T00:00:00Z');
        assert.deepStrictEqual(u, { id: 5, email: 'new@example.com', displayName: 'New Person', isAdmin: false, createdAt: '2026-08-01T00:00:00Z' });
        assert.equal(repo.count(), 5);
        assert.throws(() => repo.create({ email: 'no-at-sign', displayName: 'X' }, 'now'), TypeError);
        assert.throws(() => repo.create({ email: 'x@example.com', displayName: '  ' }, 'now'), TypeError);
        assert.equal(repo.count(), 5, 'invalid input inserts nothing');`),
      t('duplicate email becomes DUPLICATE_EMAIL; other errors pass through', `${has('createUserRepository')}${DB}
        const repo = mod.createUserRepository(db);
        assert.throws(() => repo.create({ email: 'ADA@example.com', displayName: 'Imposter' }, 'now'), (e) => e.code === 'DUPLICATE_EMAIL');
        assert.throws(() => repo.create({ email: 'z@example.com', displayName: 'Z' }, null), (e) => e.code !== 'DUPLICATE_EMAIL' && /NOT NULL/.test(e.message));`),
      t('rename reports whether a row changed', `${has('createUserRepository')}${DB}
        const repo = mod.createUserRepository(db);
        assert.strictEqual(repo.rename(4, 'M. Hamilton'), true);
        assert.equal(repo.findById(4).displayName, 'M. Hamilton');
        assert.strictEqual(repo.rename(77, 'Ghost'), false);`),
    ],
    hints: ['Prepare statements once in the factory and reuse them in each method.', 'Wrap only the insert in `try/catch` and check `err.message` for `UNIQUE constraint failed`.', 'A `NOT NULL` failure is a different error: rethrow it as is.'],
    explanation: 'The repository owns validation of its own invariants, translation of driver errors into domain errors, and mapping. Callers can handle `DUPLICATE_EMAIL` without parsing SQLite messages, while unexpected errors still surface unchanged instead of being disguised.',
    skills: ['design-patterns', 'error-handling'],
  }),
  codeEx({
    slug: 'tag-repository',
    title: 'A tag repository with find-or-create',
    reviewOf: ref(M, 'repository-basics', 'user-repository'),
    prompt: 'The tests create this table in a real SQLite database: `CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)`.\n\nExport `createTagRepository(db)` returning:\n\n' +
      '- `findOrCreate(name)`: normalize the name (trim, lowercase). Return the existing `{ id, name }` if present; otherwise insert it and return the new row. Calling it twice with `" SQL "` and `"sql"` returns the same id.\n' +
      '- `list()`: all tags as `{ id, name }`, sorted by name.\n' +
      '- `rename(id, newName)`: normalize `newName`, then return `\'ok\'`, `\'not-found\'` (no such id), or `\'conflict\'` (another tag already has that name; the database must stay unchanged).',
    starter: S('createTagRepository(db)'),
    solution: code`
      export function createTagRepository(db) {
        const norm = (s) => String(s).trim().toLowerCase();
        const byName = db.prepare('SELECT id, name FROM tags WHERE name = ?');
        const copy = (r) => ({ id: r.id, name: r.name });
        return {
          findOrCreate(name) {
            const n = norm(name);
            const found = byName.get(n);
            if (found) return copy(found);
            const info = db.prepare('INSERT INTO tags (name) VALUES (?)').run(n);
            return { id: Number(info.lastInsertRowid), name: n };
          },
          list: () => db.prepare('SELECT id, name FROM tags ORDER BY name').all().map(copy),
          rename(id, newName) {
            const n = norm(newName);
            const other = byName.get(n);
            if (other && other.id !== id) return 'conflict';
            const info = db.prepare('UPDATE tags SET name = ? WHERE id = ?').run(n, id);
            return info.changes === 1 ? 'ok' : 'not-found';
          },
        };
      }
    `,
    tests: [
      t('findOrCreate normalizes and reuses rows', `${has('createTagRepository')}
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)');
        const repo = mod.createTagRepository(db);
        const a = repo.findOrCreate(' SQL ');
        const b = repo.findOrCreate('sql');
        assert.deepStrictEqual(a, { id: 1, name: 'sql' });
        assert.deepStrictEqual(b, a);
        repo.findOrCreate('Node');
        repo.findOrCreate("o'reilly");
        assert.deepStrictEqual(repo.list(), [{ id: 2, name: 'node' }, { id: 3, name: "o'reilly" }, { id: 1, name: 'sql' }]);`),
      t('rename reports ok, not-found, and conflict', `${has('createTagRepository')}
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)');
        const repo = mod.createTagRepository(db);
        repo.findOrCreate('js'); repo.findOrCreate('ts');
        assert.equal(repo.rename(1, ' JavaScript '), 'ok');
        assert.equal(repo.rename(9, 'x'), 'not-found');
        assert.equal(repo.rename(2, 'javascript'), 'conflict');
        assert.equal(repo.rename(1, 'JAVASCRIPT'), 'ok', 'renaming to its own name is fine');
        assert.deepStrictEqual(repo.list(), [{ id: 1, name: 'javascript' }, { id: 2, name: 'ts' }]);`),
      t('a conflicting rename changes nothing', `${has('createTagRepository')}
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)');
        const repo = mod.createTagRepository(db);
        repo.findOrCreate('a'); repo.findOrCreate('b');
        assert.equal(repo.rename(2, ' A '), 'conflict');
        assert.deepStrictEqual(repo.list(), [{ id: 1, name: 'a' }, { id: 2, name: 'b' }]);
        assert.deepStrictEqual(repo.findOrCreate('B'), { id: 2, name: 'b' });
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tags').get().n, 2);`),
    ],
    hints: ['Look the normalized name up first; insert only when it is missing.', 'For rename, a conflict is a row with the same name but a different id.'],
    explanation: 'This repeats the repository skills from the challenge in a new domain: normalization at the boundary, `lastInsertRowid` for new rows, and translating "unique name taken" into a result the caller understands. Returning a status string instead of throwing is another valid contract, as long as it is documented.',
    skills: ['design-patterns'],
  }),
]);

// ---------- Lesson 2: data mappers and contracts ----------

const dataMappers = lesson('data-mappers', 'Data mappers and repository contracts', `
## Two shapes for the same data

A table row and a domain object are different shapes:

| SQLite row | Domain object |
|---|---|
| \`display_name\` | \`displayName\` |
| \`is_admin\` = 0 or 1 | \`isAdmin\` = false or true |
| \`tags\` = \`'["a","b"]'\` (TEXT) | \`tags\` = \`['a', 'b']\` |
| \`deleted_at\` = NULL | \`deletedAt\` = null |

A **data mapper** is the code that converts between them, in both directions. Keep it in one place per entity: \`fromRow(row)\` for reads and \`toRow(obj)\` (or \`toRowPatch(patch)\`) for writes. When a column is renamed, only the mapper changes.

### Worked example: a mapper pair

\`\`\`js
const COLUMNS = { displayName: 'display_name', isAdmin: 'is_admin', tags: 'tags' };

function toRowPatch(patch) {
  const out = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const column = COLUMNS[key];
    if (!column) throw new Error('unknown field: ' + key);
    out[column] = typeof value === 'boolean' ? (value ? 1 : 0)
      : Array.isArray(value) ? JSON.stringify(value) : value;
  }
  return out;
}
\`\`\`

Line by line: the \`COLUMNS\` map is an allowlist from domain names to column names. Each patch key is looked up there. Unknown keys throw instead of being ignored, so a typo in the caller is caught. Booleans become 0/1 and arrays become JSON text, the two conversions SQLite needs.

## Repository contracts

Your app talks to a repository **interface**. A SQLite implementation runs in production; an **in-memory** implementation keeps unit tests fast. They are only interchangeable if they behave the same, so you write one **contract test** and run it against every implementation: missing ids give \`null\`, returned objects are copies, updates persist.

### Common mistakes

- Comparing \`row.is_admin === true\`. SQLite returns the number 1, so that is always false.
- Letting the in-memory fake return its stored objects. Tests pass, but code that mutates a result silently edits the "database", which SQLite never does.
- Mapping in some methods but not others, so \`displayName\` appears in one response and \`display_name\` in another.
`, [
  quiz({
    slug: 'quiz-sqlite-boolean',
    prompt: 'A column is declared `is_admin INTEGER NOT NULL DEFAULT 0` and you store `1` for admins. What does `db.prepare("SELECT is_admin FROM users WHERE id = 1").get().is_admin` return for an admin?',
    options: ['The number `1`', 'The boolean `true`', 'The string `"1"`', '`null`'],
    answer: 0,
    hints: ['SQLite has no boolean storage class.'],
    explanation: 'SQLite stores booleans as integers, and the driver returns them as numbers. The mapper is where `1` becomes `true`, so the rest of the app never sees the storage detail.',
  }),
  fnEx({
    slug: 'snake-to-camel',
    title: 'snake_case to camelCase',
    difficulty: 1,
    prompt: 'Export `snakeToCamel(key)` that converts a column name such as `display_name` to `displayName`. Keys without underscores are returned unchanged.',
    fn: 'snakeToCamel',
    cases: [
      { args: ['display_name'], expect: 'displayName' },
      { args: ['id'], expect: 'id' },
      { args: ['created_at_utc'], expect: 'createdAtUtc' },
      { args: ['author_id'], expect: 'authorId' },
    ],
    starter: S('snakeToCamel(key)'),
    solution: code`
      export function snakeToCamel(key) {
        return key.replace(/_([a-z0-9])/g, (_, ch) => ch.toUpperCase());
      }
    `,
    hints: ['Replace each `_x` with `X`.', 'A regex with a capture group and a replacer function does it in one call.'],
    explanation: 'The regex finds an underscore followed by one character and replaces the pair with the uppercase character. Generic key conversion is handy for quick mappers, but explicit per-column maps are safer for writes.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'row-to-post',
    title: 'Map a post row',
    prompt: 'Export `rowToPost(row)` that maps a `posts` row `{ id, author_id, title, status, tags, views, created_at, deleted_at }` to `{ id, authorId, title, status, tags, views, createdAt, deletedAt }`. `tags` is JSON text and must become an array; treat `null` or an empty string as `[]`. `deleted_at` stays `null` when NULL.',
    fn: 'rowToPost',
    cases: [
      { args: [{ id: 1, author_id: 1, title: 'Notes on the Engine', status: 'published', tags: '["history","math"]', views: 120, created_at: '2026-01-10T12:00:00Z', deleted_at: null }],
        expect: { id: 1, authorId: 1, title: 'Notes on the Engine', status: 'published', tags: ['history', 'math'], views: 120, createdAt: '2026-01-10T12:00:00Z', deletedAt: null } },
      { args: [{ id: 5, author_id: 3, title: 'Old Kernel Post', status: 'published', tags: '', views: 90, created_at: '2026-05-01T12:00:00Z', deleted_at: '2026-06-01T00:00:00Z' }],
        expect: { id: 5, authorId: 3, title: 'Old Kernel Post', status: 'published', tags: [], views: 90, createdAt: '2026-05-01T12:00:00Z', deletedAt: '2026-06-01T00:00:00Z' } },
      { args: [{ id: 3, author_id: 1, title: 'Draft: Loops', status: 'draft', tags: null, views: 0, created_at: '2026-03-01T12:00:00Z', deleted_at: null }],
        expect: { id: 3, authorId: 1, title: 'Draft: Loops', status: 'draft', tags: [], views: 0, createdAt: '2026-03-01T12:00:00Z', deletedAt: null } },
    ],
    starter: S('rowToPost(row)'),
    solution: code`
      export function rowToPost(row) {
        return {
          id: row.id,
          authorId: row.author_id,
          title: row.title,
          status: row.status,
          tags: row.tags ? JSON.parse(row.tags) : [],
          views: row.views,
          createdAt: row.created_at,
          deletedAt: row.deleted_at,
        };
      }
    `,
    hints: ['`JSON.parse` turns the tags text into an array.', 'Both `null` and `""` are falsy, so one check covers them.'],
    explanation: 'An explicit object literal documents every field the domain exposes. JSON columns are parsed once, here, so no caller ever splits or parses tag text itself.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'to-row-patch',
    title: 'Map a patch to columns',
    prompt: 'Export `toRowPatch(patch, columns)`. `columns` maps domain keys to column names, e.g. `{ displayName: "display_name", isAdmin: "is_admin", tags: "tags" }`. Return a new object keyed by column name. Skip keys whose value is `undefined`. Convert booleans to `1`/`0` and arrays to JSON text; pass other values (including `null`) through. Throw an `Error` with the message `unknown field: <key>` for a key missing from `columns`.',
    starter: S('toRowPatch(patch, columns)'),
    solution: code`
      export function toRowPatch(patch, columns) {
        const out = {};
        for (const [key, value] of Object.entries(patch)) {
          if (value === undefined) continue;
          const column = columns[key];
          if (!Object.hasOwn(columns, key)) throw new Error('unknown field: ' + key);
          out[column] = typeof value === 'boolean' ? (value ? 1 : 0) : Array.isArray(value) ? JSON.stringify(value) : value;
        }
        return out;
      }
    `,
    tests: [
      t('converts names, booleans, arrays', `${has('toRowPatch')}
        const cols = { displayName: 'display_name', isAdmin: 'is_admin', tags: 'tags', deletedAt: 'deleted_at' };
        assert.deepStrictEqual(mod.toRowPatch({ displayName: 'Ada', isAdmin: false, tags: ['a', 'b'] }, cols), { display_name: 'Ada', is_admin: 0, tags: '["a","b"]' });
        assert.deepStrictEqual(mod.toRowPatch({ isAdmin: true, deletedAt: null }, cols), { is_admin: 1, deleted_at: null });`),
      t('skips undefined, rejects unknown keys', `${has('toRowPatch')}
        const cols = { displayName: 'display_name' };
        assert.deepStrictEqual(mod.toRowPatch({ displayName: undefined }, cols), {});
        assert.throws(() => mod.toRowPatch({ displayname: 'typo' }, cols), /unknown field: displayname/);
        assert.throws(() => mod.toRowPatch({ toString: 'x' }, cols), /unknown field: toString/, 'inherited keys are not columns');`),
      t('falsy values are kept; the input is not changed', `${has('toRowPatch')}
        const cols = { displayName: 'display_name', tags: 'tags', views: 'views' };
        const patch = { tags: [], displayName: '', views: 0 };
        assert.deepStrictEqual(mod.toRowPatch(patch, cols), { tags: '[]', display_name: '', views: 0 });
        assert.deepStrictEqual(patch, { tags: [], displayName: '', views: 0 });
        assert.deepStrictEqual(mod.toRowPatch({}, cols), {});`),
    ],
    hints: ['Loop over `Object.entries(patch)`.', 'Use `Object.hasOwn(columns, key)` so inherited names like `toString` are not treated as columns.'],
    explanation: 'The column map doubles as an allowlist, so only known fields can ever reach SQL, and their names come from your code, not from the request. `undefined` means "not provided" while `null` means "clear this column", a distinction PATCH endpoints rely on.',
    skills: ['crud-validation', 'data-transformation'],
  }),
  stepsEx({
    slug: 'worked-contract-test',
    title: 'One contract, two repositories',
    prompt: 'Goal: make an in-memory user repository that can stand in for the SQLite one in unit tests.',
    steps: [
      { text: 'The in-memory version stores users in a `Map`. First draft of `findById`: `return users.get(id);`.',
        question: 'What does it return for a missing id, and how does that compare to the SQLite repository?', options: ['`undefined`, while SQLite returns `null`', '`null`, same as SQLite', 'It throws'], answer: 0 },
      { text: 'Already the fakes differ: `Map#get` gives `undefined`. A test written against the fake (`=== undefined`) would pass, then the real repository returns `null` in production. Fix: `users.get(id) ?? null`.',
        question: 'A caller does `const u = repo.findById(1); u.displayName = "X";` then calls `findById(1)` again. What does the fake return?', options: ['The changed name, because it handed out its stored object', 'The original name', 'null'], answer: 0 },
      { text: 'The fake leaks its internal objects. SQLite always returns fresh objects, so the fake must return copies: `{ ...users.get(id) }`.',
        question: 'How do you catch the next difference before it reaches production?', options: ['Write one contract test and run it against both implementations', 'Test only the fake, since it is faster and SQLite is already well tested', 'Read both implementations carefully'], answer: 0 },
      { text: 'A **contract test** is a function that takes a repository factory and asserts the shared behavior: `null` for missing, copies out, updates persist, admin never set by create. Run it against the SQLite repo and the fake; when both pass, the fake is safe to use.' },
    ],
    hints: ['Compare what `Map#get` and `stmt.get` return, then what each hands back.'],
    explanation: 'Fakes are only useful if they behave like the real thing. A contract test makes "behaves the same" executable, so differences show up as failing tests instead of production bugs.',
  }),
  matchEx({
    slug: 'match-storage-domain',
    title: 'Storage vs domain values',
    prompt: 'Match each SQLite storage form with the domain value a mapper should produce.',
    pairs: [
      ['`is_admin` stored as `1`', 'the boolean true'],
      ['`tags` stored as `\'["a"]\'`', 'an array of strings'],
      ['`deleted_at` stored as NULL', 'null, meaning not deleted'],
      ['`display_name` column', 'a displayName property'],
      ['`created_at` stored as ISO 8601 text', 'an ISO date string, unchanged'],
    ],
    hints: ['SQLite has integers, reals, text, blobs, and NULL. Everything else is a convention.'],
    explanation: 'SQLite has five storage classes, so booleans, arrays, and dates are conventions on top of integers and text. The mapper is where those conventions are applied, in both directions.',
  }),
  codeEx({
    slug: 'update-user-patch',
    title: 'updateUser with a mapped patch',
    prompt: SEED_MD + '\n\nExport `updateUser(db, id, patch)`. Allowed patch keys: `displayName` (column `display_name`), `email`, and `isAdmin` (column `is_admin`, stored as 1/0). Throw an `Error` for any other key. Build one `UPDATE users SET col = ?, ... WHERE id = ?` with column names taken from your own map. Return the updated user `{ id, email, displayName, isAdmin, createdAt }`, or `null` if no user has that id. An empty patch runs **no** UPDATE and just returns the current user (or `null`).',
    starter: S('updateUser(db, id, patch)'),
    solution: TO_USER + NL + code`
      const COLUMNS = { displayName: 'display_name', email: 'email', isAdmin: 'is_admin' };
      export function updateUser(db, id, patch) {
        const sets = [];
        const params = [];
        for (const [key, value] of Object.entries(patch)) {
          if (!Object.hasOwn(COLUMNS, key)) throw new Error('unknown field: ' + key);
          if (value === undefined) continue;
          sets.push(COLUMNS[key] + ' = ?');
          params.push(typeof value === 'boolean' ? (value ? 1 : 0) : value);
        }
        if (sets.length) db.prepare('UPDATE users SET ' + sets.join(', ') + ' WHERE id = ?').run(...params, id);
        const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
        return row === undefined ? null : toUser(row);
      }
    `,
    tests: [
      t('updates mapped columns', `${has('updateUser')}${DB}
        const u = mod.updateUser(db, 2, { displayName: 'Admiral Hopper', isAdmin: true });
        assert.deepStrictEqual(u, { id: 2, email: 'grace@example.com', displayName: 'Admiral Hopper', isAdmin: true, createdAt: '2026-02-11T09:30:00Z' });
        assert.equal(plain(db.prepare('SELECT is_admin FROM users WHERE id = 2').get()).is_admin, 1);`),
      t('empty patch runs no UPDATE', `${has('updateUser')}${DB}${SPY}
        const s = spy(db);
        assert.deepStrictEqual(mod.updateUser(s, 1, {}), ${JSON.stringify(ADA)});
        assert.ok(!s.log.some((sql) => /UPDATE/i.test(sql)), 'no UPDATE statement expected');`),
      t('unknown keys throw and missing users give null', `${has('updateUser')}${DB}
        assert.throws(() => mod.updateUser(db, 1, { created_at: 'x' }));
        assert.throws(() => mod.updateUser(db, 1, { "display_name = 'x', is_admin": 1 }));
        assert.equal(plain(db.prepare('SELECT display_name FROM users WHERE id = 1').get()).display_name, 'Ada Lovelace');
        assert.strictEqual(mod.updateUser(db, 99, { displayName: 'Ghost' }), null);`),
    ],
    hints: ['Collect `"column = ?"` strings and a params array in the same loop.', 'Append `id` as the last parameter for `WHERE id = ?`.', 'Re-read the row after the update to return the stored state.'],
    explanation: 'Column names come only from the allowlist map, and values only travel as parameters, so a hostile key like `"display_name = \'x\', is_admin"` is rejected rather than spliced into SQL. Skipping the UPDATE for an empty patch avoids a syntax error and a wasted write.',
    skills: ['injection-defense', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-boolean-mapper',
    title: 'Admins locked out',
    prompt: 'After a refactor, `requireAdmin(user)` rejects every user, including Ada whose row has `is_admin = 1`. Click the buggy line.',
    code: code`
      function toUser(row) {
        return {
          id: row.id,
          email: row.email,
          displayName: row.display_name,
          isAdmin: row.is_admin === true,
          createdAt: row.created_at,
        };
      }`,
    bugLines: [6],
    hints: ['What JavaScript type does SQLite return for an INTEGER column?'],
    explanation: 'SQLite returns `1`, a number, and `1 === true` is false, so every user maps to `isAdmin: false`. Compare with `row.is_admin === 1` (or use `Boolean(row.is_admin)`). The symptom shows up in `requireAdmin`, but the cause is in the mapper.',
    skills: ['debugging', 'data-transformation'],
  }),
  codeEx({
    slug: 'memory-user-repo',
    title: 'An in-memory repository with copy semantics',
    prompt: 'Export `createMemoryUserRepo()` with the same contract as the SQLite repository:\n\n' +
      '- `create({ email, displayName }, now)` assigns ids 1, 2, 3, ... and returns `{ id, email, displayName, isAdmin: false, createdAt: now }`.\n' +
      '- `findById(id)` and `findByEmail(email)` return the user or `null`.\n' +
      '- `update(id, patch)` applies `displayName`, `email`, or `isAdmin` from the patch and returns the updated user, or `null` if missing.\n\n' +
      'Every returned object must be a **copy**: mutating it, or mutating the input object after `create`, must never change what the repository stores.',
    starter: S('createMemoryUserRepo()'),
    solution: code`
      export function createMemoryUserRepo() {
        const rows = new Map();
        let nextId = 1;
        const out = (u) => (u ? { ...u } : null);
        return {
          create({ email, displayName }, now) {
            const user = { id: nextId++, email, displayName, isAdmin: false, createdAt: now };
            rows.set(user.id, user);
            return out(user);
          },
          findById: (id) => out(rows.get(id)),
          findByEmail: (email) => out([...rows.values()].find((u) => u.email === email)),
          update(id, patch) {
            const u = rows.get(id);
            if (!u) return null;
            for (const key of ['displayName', 'email', 'isAdmin']) if (patch[key] !== undefined) u[key] = patch[key];
            return out(u);
          },
        };
      }
    `,
    tests: [
      t('create and find', `${has('createMemoryUserRepo')}
        const repo = mod.createMemoryUserRepo();
        const a = repo.create({ email: 'a@x.io', displayName: 'A', isAdmin: true }, 't1');
        const b = repo.create({ email: 'b@x.io', displayName: 'B' }, 't2');
        assert.deepStrictEqual(a, { id: 1, email: 'a@x.io', displayName: 'A', isAdmin: false, createdAt: 't1' });
        assert.equal(b.id, 2);
        assert.deepStrictEqual(repo.findByEmail('b@x.io'), b);
        assert.strictEqual(repo.findById(3), null);
        assert.strictEqual(repo.findByEmail('nope@x.io'), null);`),
      t('returned objects and inputs are not aliased', `${has('createMemoryUserRepo')}
        const repo = mod.createMemoryUserRepo();
        const input = { email: 'a@x.io', displayName: 'A' };
        const created = repo.create(input, 't1');
        input.displayName = 'changed input';
        created.displayName = 'changed result';
        repo.findById(1).displayName = 'changed find result';
        assert.equal(repo.findById(1).displayName, 'A');
        const updated = repo.update(1, { displayName: 'A2' });
        updated.email = 'hacked';
        assert.deepStrictEqual(repo.findById(1), { id: 1, email: 'a@x.io', displayName: 'A2', isAdmin: false, createdAt: 't1' });
        assert.strictEqual(repo.update(9, { displayName: 'x' }), null);`),
      t('update only applies the three fields and skips undefined', `${has('createMemoryUserRepo')}
        const repo = mod.createMemoryUserRepo();
        repo.create({ email: 'a@x.io', displayName: 'A' }, 't1');
        repo.create({ email: 'b@x.io', displayName: 'B' }, 't2');
        assert.deepStrictEqual(repo.update(1, { email: undefined, isAdmin: true, createdAt: 'hacked', id: 99 }), { id: 1, email: 'a@x.io', displayName: 'A', isAdmin: true, createdAt: 't1' });
        assert.equal(repo.findByEmail('a@x.io').isAdmin, true);
        assert.strictEqual(repo.findById(99), null);
        assert.equal(repo.create({ email: 'c@x.io', displayName: 'C' }, 't3').id, 3);`),
    ],
    hints: ['Store your own object built from the input fields; never store the input itself.', 'Return `{ ...stored }` from every method.'],
    explanation: 'A real database never shares memory with its callers: every read builds new objects. A fake that hands out its stored objects lets tests pass while hiding mutation bugs, so copying on the way in and the way out is what makes it a faithful stand-in.',
    skills: ['immutability', 'testing'],
  }),
  fillEx({
    slug: 'fill-contract-vocab',
    title: 'Fakes and contracts',
    mode: 'text',
    prompt: 'Fill in the testing vocabulary from this lesson.',
    template: 'An ___ repository keeps rows in a Map so unit tests run fast. A ___ test runs the same assertions against every implementation, so the fake and the SQLite repository cannot drift apart.',
    blanks: [['in-memory', 'in memory', 'fake'], ['contract']],
    hints: ['The second word is also used for agreements between services.'],
    explanation: 'The in-memory fake trades realism for speed. The contract test buys the realism back by proving the fake behaves like the real repository on everything callers depend on.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'repo-contract-test',
    title: 'Challenge: write the repository contract test',
    difficulty: 3,
    format: 'test-writing',
    prompt: 'Export an `async` function `checkUserRepoContract(makeRepo)`. Each call to `makeRepo()` returns a **fresh, empty** user repository with `create(input, now)`, `findById(id)`, `findByEmail(email)`, and `update(id, patch)`. Your function must throw (for example with `node:assert/strict`) if the repository breaks any rule below, and return normally if it follows them all:\n\n' +
      '1. `create({ email, displayName }, now)` returns `{ id, email, displayName, isAdmin: false, createdAt: now }` with a numeric `id`, even when the input says `isAdmin: true`.\n' +
      '2. `findById` and `findByEmail` return an object deep-equal to the created user.\n' +
      '3. Missing ids and emails return exactly `null` (not `undefined`).\n' +
      '4. Returned objects are copies: mutating one does not change the next `findById` result.\n' +
      '5. `update(id, { displayName })` returns the updated user, and the change is visible to `findById`. `update` on a missing id returns `null`.\n\n' +
      'The grader runs your function against two correct repositories (one in memory, one on real SQLite) and several broken ones.',
    starter: "import assert from 'node:assert/strict';\n\nexport async function checkUserRepoContract(makeRepo) {\n  // your code here\n}\n",
    solution: code`
      import assert from 'node:assert/strict';

      export async function checkUserRepoContract(makeRepo) {
        const repo = makeRepo();
        const u = repo.create({ email: 'a@x.io', displayName: 'A', isAdmin: true }, 't1');
        assert.equal(typeof u.id, 'number', 'create returns a numeric id');
        assert.deepStrictEqual(u, { id: u.id, email: 'a@x.io', displayName: 'A', isAdmin: false, createdAt: 't1' });
        assert.deepStrictEqual(repo.findById(u.id), u);
        assert.deepStrictEqual(repo.findByEmail('a@x.io'), u);
        assert.strictEqual(repo.findById(u.id + 1000), null);
        assert.strictEqual(repo.findByEmail('missing@x.io'), null);
        const copy = repo.findById(u.id);
        copy.displayName = 'mutated';
        assert.equal(repo.findById(u.id).displayName, 'A', 'results must be copies');
        const updated = repo.update(u.id, { displayName: 'B' });
        assert.equal(updated.displayName, 'B');
        assert.equal(repo.findById(u.id).displayName, 'B', 'update must persist');
        assert.strictEqual(repo.update(u.id + 1000, { displayName: 'C' }), null);
      }
    `,
    tests: [
      t('passes correct repositories (memory and SQLite)', `${has('checkUserRepoContract')}${DB}
        const goodMemory = () => { const m = new Map(); let n = 1; const o = (u) => (u ? { ...u } : null);
          return { create: ({ email, displayName }, now) => { const u = { id: n++, email, displayName, isAdmin: false, createdAt: now }; m.set(u.id, u); return o(u); },
            findById: (id) => o(m.get(id)), findByEmail: (e) => o([...m.values()].find((u) => u.email === e)),
            update: (id, p) => { const u = m.get(id); if (!u) return null; if (p.displayName !== undefined) u.displayName = p.displayName; return o(u); } }; };
        const goodSql = () => { const d = fresh(false); const map = (r) => (r ? { id: r.id, email: r.email, displayName: r.display_name, isAdmin: r.is_admin === 1, createdAt: r.created_at } : null);
          const byId = (id) => map(d.prepare('SELECT * FROM users WHERE id = ?').get(id));
          return { create: ({ email, displayName }, now) => byId(Number(d.prepare('INSERT INTO users (email, display_name, created_at) VALUES (?, ?, ?)').run(email, displayName, now).lastInsertRowid)),
            findById: byId, findByEmail: (e) => map(d.prepare('SELECT * FROM users WHERE email = ?').get(e)),
            update: (id, p) => { d.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(p.displayName, id); return byId(id); } }; };
        await mod.checkUserRepoContract(goodMemory);
        await mod.checkUserRepoContract(goodSql);`),
      t('rejects broken repositories', `${has('checkUserRepoContract')}
        const base = (opts = {}) => () => { const m = new Map(); let n = 1; const o = opts.alias ? (u) => u ?? null : (u) => (u ? { ...u } : null);
          return { create: ({ email, displayName, isAdmin }, now) => { const u = { id: n++, email, displayName, isAdmin: opts.massAssign ? Boolean(isAdmin) : false, createdAt: now }; m.set(u.id, u); return o(u); },
            findById: (id) => (opts.undef ? m.has(id) ? { ...m.get(id) } : undefined : o(m.get(id))),
            findByEmail: (e) => o([...m.values()].find((u) => u.email === e)),
            update: (id, p) => { const u = m.get(id); if (!u) return opts.updateMissingThrows ? (() => { throw new Error('missing'); })() : null;
              if (opts.noPersist) return { ...u, ...p }; if (p.displayName !== undefined) u.displayName = p.displayName; return o(u); } }; };
        await mod.checkUserRepoContract(base());
        for (const [name, opts] of [['undefined for missing', { undef: true }], ['aliasing', { alias: true }], ['mass assignment', { massAssign: true }], ['update not persisted', { noPersist: true }], ['update missing throws', { updateMissingThrows: true }]]) {
          let threw = false;
          try { await mod.checkUserRepoContract(base(opts)); } catch { threw = true; }
          assert.ok(threw, 'your contract test should fail the "' + name + '" repository');
        }`),
      t('rejects string ids, wrong times, and broken email lookups', `${has('checkUserRepoContract')}
        const make = (o = {}) => () => { const m = new Map(); let n = 1; const c = (u) => (u ? { ...u } : null);
          return { create: ({ email, displayName }, now) => { const id = o.strId ? String(n++) : n++; const u = { id, email, displayName, isAdmin: false, createdAt: o.badTime ? 'now' : now }; m.set(u.id, u); return c(u); },
            findById: (id) => c(m.get(id)),
            findByEmail: (e) => { if (o.emailNever) return null; const u = [...m.values()].find((x) => x.email === e); return o.emailUndef && !u ? undefined : c(u); },
            update: (id, p) => { const u = m.get(id); if (!u) return null; const before = { ...u }; if (p.displayName !== undefined) u.displayName = p.displayName; return o.stale ? before : c(u); } }; };
        await mod.checkUserRepoContract(make());
        for (const [name, opts] of [['string ids', { strId: true }], ['ignores now', { badTime: true }], ['findByEmail never finds', { emailNever: true }], ['undefined for a missing email', { emailUndef: true }], ['update returns the old user', { stale: true }]]) {
          let threw = false;
          try { await mod.checkUserRepoContract(make(opts)); } catch { threw = true; }
          assert.ok(threw, 'your contract test should fail the "' + name + '" repository');
        }`),
    ],
    hints: ['Create one user with `isAdmin: true` in the input, then check every rule against it.', 'Use `assert.strictEqual(x, null)` so `undefined` fails.', 'For copy semantics: mutate a result, then read again.'],
    explanation: 'A contract test asserts observable behavior only, so the same function judges a Map-backed fake and a SQLite repository. Each rule maps to a bug class: `undefined` vs `null`, aliasing, mass assignment, and lost writes. Running it against deliberately broken repositories proves the test can actually fail.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'mapper-roundtrip-test',
    title: 'Write a mapper round-trip test',
    format: 'test-writing',
    reviewOf: ref(M, 'data-mappers', 'repo-contract-test'),
    prompt: 'Export a function `checkUserMapper(mapper)` that throws if `mapper` is wrong and returns normally if it is correct. `mapper.toRow(user)` turns `{ id, email, displayName, isAdmin, createdAt }` into a row `{ id, email, display_name, is_admin, created_at }` where `is_admin` is the **number** 1 or 0. `mapper.fromRow(row)` does the reverse, with `isAdmin` a **boolean**.\n\nCheck at least: the exact row shape for an admin and a non-admin, and that `fromRow(toRow(user))` deep-equals the original user. The grader runs a correct mapper and several broken ones.',
    starter: "import assert from 'node:assert/strict';\n\nexport function checkUserMapper(mapper) {\n  // your code here\n}\n",
    solution: code`
      import assert from 'node:assert/strict';

      export function checkUserMapper(mapper) {
        const admin = { id: 1, email: 'a@x.io', displayName: 'A', isAdmin: true, createdAt: 't1' };
        const regular = { id: 2, email: 'b@x.io', displayName: 'B', isAdmin: false, createdAt: 't2' };
        assert.deepStrictEqual(mapper.toRow(admin), { id: 1, email: 'a@x.io', display_name: 'A', is_admin: 1, created_at: 't1' });
        assert.deepStrictEqual(mapper.toRow(regular), { id: 2, email: 'b@x.io', display_name: 'B', is_admin: 0, created_at: 't2' });
        for (const u of [admin, regular]) assert.deepStrictEqual(mapper.fromRow(mapper.toRow(u)), u);
      }
    `,
    tests: [
      t('accepts a correct mapper and rejects broken ones', `${has('checkUserMapper')}
        const good = { toRow: (u) => ({ id: u.id, email: u.email, display_name: u.displayName, is_admin: u.isAdmin ? 1 : 0, created_at: u.createdAt }),
          fromRow: (r) => ({ id: r.id, email: r.email, displayName: r.display_name, isAdmin: r.is_admin === 1, createdAt: r.created_at }) };
        mod.checkUserMapper(good);
        const broken = {
          'boolean stored as boolean': { ...good, toRow: (u) => ({ ...good.toRow(u), is_admin: u.isAdmin }) },
          'number leaks into domain': { ...good, fromRow: (r) => ({ ...good.fromRow(r), isAdmin: r.is_admin }) },
          'createdAt dropped': { ...good, toRow: (u) => { const r = good.toRow(u); delete r.created_at; return r; } },
          'always false': { ...good, fromRow: (r) => ({ ...good.fromRow(r), isAdmin: r.is_admin === true }) },
        };
        for (const [name, m] of Object.entries(broken)) assert.throws(() => mod.checkUserMapper(m), undefined, 'should reject: ' + name);`),
      t('accepts another correct mapper', `${has('checkUserMapper')}
        const alt = { toRow: (u) => ({ id: u.id, email: u.email, display_name: u.displayName, is_admin: Number(u.isAdmin), created_at: u.createdAt }),
          fromRow: (r) => ({ id: r.id, email: r.email, displayName: r.display_name, isAdmin: Boolean(r.is_admin), createdAt: r.created_at }) };
        mod.checkUserMapper(alt);`),
      t('rejects renamed, leaked, inverted, and dropped fields', `${has('checkUserMapper')}
        const good = { toRow: (u) => ({ id: u.id, email: u.email, display_name: u.displayName, is_admin: u.isAdmin ? 1 : 0, created_at: u.createdAt }),
          fromRow: (r) => ({ id: r.id, email: r.email, displayName: r.display_name, isAdmin: r.is_admin === 1, createdAt: r.created_at }) };
        const broken = {
          'camelCase column': { ...good, toRow: (u) => { const r = good.toRow(u); delete r.display_name; r.displayName = u.displayName; return r; } },
          'extra column': { ...good, toRow: (u) => ({ ...good.toRow(u), deleted_at: null }) },
          'inverted flag': { toRow: (u) => ({ ...good.toRow(u), is_admin: u.isAdmin ? 0 : 1 }), fromRow: (r) => ({ ...good.fromRow(r), isAdmin: r.is_admin === 0 }) },
          'id dropped on read': { ...good, fromRow: (r) => { const u = good.fromRow(r); delete u.id; return u; } },
          'always admin': { ...good, toRow: (u) => ({ ...good.toRow(u), is_admin: 1 }) },
        };
        for (const [name, m] of Object.entries(broken)) assert.throws(() => mod.checkUserMapper(m), undefined, 'should reject: ' + name);`),
    ],
    hints: ['Check both directions with one admin and one non-admin user.', '`deepStrictEqual` treats `1` and `true` as different, which is exactly what you need.'],
    explanation: 'This is the contract-test idea applied to a smaller unit: assert exact output shapes plus the round-trip property. Testing both an admin and a non-admin is what catches the "always false" mapper, which round-trips the non-admin perfectly.',
    skills: ['testing', 'data-transformation'],
  }),
]);

export default module_(M, 'Repositories over SQLite', [repositoryBasics, dataMappers]);
