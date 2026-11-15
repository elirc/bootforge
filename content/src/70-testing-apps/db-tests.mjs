import { DatabaseSync } from 'node:sqlite';
import { lesson, module_, codeEx, quiz, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { ref, t, has, S, testEx, ranQuiz, DB, SQL_NOTE } from './_local.mjs';

const M = 'db-tests';

const SCHEMA_SQL = [
  'CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL);',
  'CREATE TABLE projects (id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id), name TEXT NOT NULL);',
  "CREATE TABLE tasks (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, title TEXT NOT NULL CHECK (length(title) > 0), status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')), position INTEGER NOT NULL);",
].join('\n');
const SCHEMA_MD = '~~~sql\n' + SCHEMA_SQL.replace(/, (?=[a-z_]+ (INTEGER|TEXT))/g, ',\n  ').replace(/\((?=id INTEGER)/g, '(\n  ').replace(/\);/g, '\n);') + '\n~~~';
const WITH_SCHEMA = DB + 'const SCHEMA = ' + JSON.stringify(SCHEMA_SQL) + ';\n';
const ACCOUNTS_SQL = 'CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INTEGER NOT NULL CHECK (balance >= 0));';
const WITH_ACCOUNTS = DB + 'const ACCOUNTS = ' + JSON.stringify(ACCOUNTS_SQL) + ';\n';
const ROWS_NOTE = 'Rows returned by `node:sqlite` are objects without a prototype, so `assert.deepEqual(row, { ... })` fails under strict assert even when the fields match. Copy a row with `{ ...row }` before comparing it, or compare individual fields.';

// ---- schema candidates (strings of SQL)
const schemaWith = (from, to) => {
  if (!SCHEMA_SQL.includes(from)) throw new Error('schema mutant not applied: ' + from);
  return JSON.stringify(SCHEMA_SQL.replace(from, to));
};

// ---- listOpenTasks candidates
const listOpen = (where, order) => `(db, projectId) => db.prepare("SELECT id, title, position FROM tasks WHERE ${where} ORDER BY ${order}").all(${where.includes('?') ? 'projectId' : ''}).map((r) => ({ ...r }))`;

// ---- transfer candidates
const transferSrc = (o = {}) => `(db, fromId, toId, amount) => {
    ${o.noAmountCheck ? '' : "if (!Number.isInteger(amount) || amount <= 0) throw new Error('invalid amount');"}
    const balance = (id) => db.prepare('SELECT balance FROM accounts WHERE id = ?').get(id);
    const add = (id, n) => db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(n, id);
    ${o.noTx ? '' : "db.exec('BEGIN');"}
    try {
      ${o.creditFirst ? 'add(toId, amount);' : ''}
      const from = balance(fromId);
      ${o.debitEarly ? 'if (from) add(fromId, -Math.min(amount, from.balance));' : ''}
      const to = balance(toId);
      if (!from || !to) throw new Error('account not found');
      if (${o.creditFirst || o.debitEarly ? 'false' : o.strict ? 'from.balance <= amount' : 'from.balance < amount'}) throw new Error('insufficient funds');
      ${o.creditFirst ? "if (from.balance < amount) throw new Error('insufficient funds');" : ''}
      ${o.debitEarly ? "if (from.balance < amount) throw new Error('insufficient funds');" : 'add(fromId, -amount);'}
      ${o.creditFirst || o.noCredit ? '' : 'add(toId, amount);'}
      ${o.noTx ? '' : "db.exec('COMMIT');"}
    } catch (error) {
      ${o.noTx || o.leaveOpen ? '' : "db.exec('ROLLBACK');"}
      throw error;
    }
  }`;

// ---- createProjectWithTasks candidates
const createProjectSrc = (o = {}) => `(db, ownerId, name, titles) => {
    ${o.noTx ? '' : "db.exec('BEGIN');"}
    try {
      const projectId = Number(db.prepare('INSERT INTO projects (owner_id, name) VALUES (?, ?)').run(ownerId, name).lastInsertRowid);
      const insert = db.prepare(${o.doneStatus ? `"INSERT INTO tasks (project_id, title, position, status) VALUES (?, ?, ?, 'done')"` : "'INSERT INTO tasks (project_id, title, position) VALUES (?, ?, ?)'"});
      titles.forEach((title, i) => { ${o.swallow ? 'try { ' : ''}insert.run(projectId, title, ${o.zeroBased ? 'i' : o.reversed ? 'titles.length - i' : 'i + 1'});${o.swallow ? ' } catch {}' : ''} });
      ${o.noTx ? '' : "db.exec('COMMIT');"}
      return projectId;
    } catch (error) {
      ${o.noTx || o.leaveOpen ? '' : "db.exec('ROLLBACK');"}
      throw error;
    }
  }`;
const createProjectAlt = `(db, ownerId, name, titles) => {
    db.exec('BEGIN IMMEDIATE');
    let projectId;
    try {
      projectId = Number(db.prepare('INSERT INTO projects (name, owner_id) VALUES (?, ?)').run(name, ownerId).lastInsertRowid);
      let position = 0;
      for (const title of titles) db.prepare("INSERT INTO tasks (project_id, title, status, position) VALUES (?, ?, 'open', ?)").run(projectId, title, ++position);
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    db.exec('COMMIT');
    return projectId;
  }`;
const transferAlt = `(db, fromId, toId, amount) => {
    if (typeof amount !== 'number' || amount % 1 !== 0 || amount < 1) throw new Error('invalid amount');
    db.exec('BEGIN IMMEDIATE');
    let problem = null;
    const known = db.prepare('SELECT COUNT(*) AS n FROM accounts WHERE id IN (?, ?)').get(fromId, toId).n;
    if (known < 2) problem = 'account not found';
    else if (db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?').run(amount, fromId, amount).changes === 0) problem = 'insufficient funds';
    else db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(amount, toId);
    db.exec(problem ? 'ROLLBACK' : 'COMMIT');
    if (problem) throw new Error(problem);
  }`;

const sqlRun = (fn) => async () => {
  const db = new DatabaseSync(':memory:');
  try {
    return fn(db);
  } finally {
    db.close();
  }
};

// ---------------------------------------------------------------- Lesson 1
const fixturesFactories = lesson('fixtures-factories', 'Fixtures, Factories and Real Constraints', `
## The database is part of the behaviour

A stubbed repository cannot tell you whether a query is right, whether a constraint exists, or whether a transaction rolls back. Those behaviours live in the database, so their tests run against a database. In this module that is **real SQLite**, in memory, opened fresh by \`newDb()\`: fast enough to create one per test.

The schema used throughout:

${SCHEMA_MD}

### Getting data in: fixtures and factories

A **fixture** is a fixed, named data set loaded before tests ("the standard seed"). It is convenient until fifty tests depend on row 7 having status \`done\`, and nobody can change it. A **factory** is a function that inserts one valid row with sensible defaults and lets the test override only what it cares about. *Project: Task Tracker API* built an in-memory task builder; a database factory adds two duties: it **inserts**, and it creates required **parent rows** (a task needs a project, a project needs an owner).

### Worked example: minimal data that separates right from wrong

~~~js
test('listOpenTasks returns only open tasks of that project, by position', () => {
  const db = newDb(SCHEMA);
  const make = makeFactory(db);
  const project = make.project();
  const other = make.project();
  make.task({ project_id: project.id, title: 'second', position: 2 });
  make.task({ project_id: project.id, title: 'first', position: 1 });
  make.task({ project_id: project.id, title: 'finished', status: 'done', position: 3 });
  make.task({ project_id: other.id, title: 'elsewhere', position: 1 });

  assert.deepEqual(listOpenTasks(db, project.id).map((t) => t.title), ['first', 'second']);
});
~~~

Line by line: each test opens its own database, so nothing leaks between tests. The four tasks are not arbitrary. \`second\` is inserted before \`first\`, so a query that forgets \`ORDER BY position\` returns them in the wrong order. \`finished\` is there to be excluded by the status filter, and \`elsewhere\` to be excluded by the project filter. Remove any row and one bug becomes invisible. That is **minimal seeding**: one row per rule, each chosen because some wrong query would treat it differently.

${ROWS_NOTE}

> **The real thing this maps to.** Projects use libraries such as fishery or factory_bot-style helpers for factories, and run these tests against the same engine as production (often a disposable Postgres container). In-memory SQLite is a fine teacher, but an app that runs on Postgres should run its integration tests on Postgres, because constraint and type behaviour differs between engines.

### Common mistakes

- Seeding rows in an order that happens to match the expected output, which hides a missing \`ORDER BY\`.
- Factories with a fixed default for a unique column: the second call fails.
- Asserting on generated ids (\`id === 1\`) instead of on relationships.
- Testing a constraint with \`try/catch\` and no failure when nothing is thrown. Use \`assert.throws\`.
`, [
  quiz({
    slug: 'quiz-why-real-db',
    title: 'What only a database can tell you',
    prompt: 'Which of these can a test with a hand-written fake repository **not** verify?',
    options: [
      'That a handler answers 404 when the repo finds nothing',
      'That the SQL query filters by the right column',
      'That a service sends one email per overdue invoice',
      'That an email is lowercased before the repo is called',
    ],
    answer: 1,
    hints: ['Which one is about code that the fake replaces?'],
    explanation: 'A fake replaces the query, so the query is the one thing it cannot test. The other three are behaviour of the code around the repository and are tested well with doubles. This split, logic against fakes and queries against a real database, is the usual division of labour.',
    skills: ['testing', 'test-design'],
  }),
  flashcard({
    slug: 'card-fixture-vs-factory',
    front: 'Fixture vs factory: what is each, and when does a shared fixture start to hurt?',
    back: 'A **fixture** is a fixed data set loaded up front; a **factory** is a function that inserts one valid row with defaults and per-test overrides. A shared fixture hurts once many tests depend on its details: changing one row breaks unrelated tests, and no test shows which rows it actually needs.',
    explanation: 'With a factory, the data a test relies on is written in the test, which is what makes the test readable and safe to change.',
    skills: ['testing'],
  }),
  await ranQuiz({
    slug: 'quiz-fk-pragma',
    title: 'SQLite and foreign keys',
    prompt: 'A test helper opens a SQLite connection on which foreign-key enforcement is off (`PRAGMA foreign_keys = OFF`), then creates the schema above. A test inserts a task whose `project_id` is 999 (no such project). What happens?',
    options: ['The insert succeeds', 'FOREIGN KEY constraint failed', 'NOT NULL constraint failed', 'The table is locked'],
    answer: 0,
    run: sqlRun((db) => {
      db.exec('PRAGMA foreign_keys = OFF');
      db.exec(SCHEMA_SQL);
      try {
        db.prepare("INSERT INTO tasks (project_id, title, position) VALUES (999, 'orphan', 1)").run();
        return 'The insert succeeds';
      } catch (error) {
        return error.message;
      }
    }),
    hints: ['In SQLite, foreign-key enforcement is a per-connection setting.'],
    explanation: 'SQLite enforces foreign keys per connection, so with enforcement off the orphan row is inserted without complaint. Whether it is on by default depends on the driver (the SQLite library\'s own default is off; `node:sqlite` turns it on unless told otherwise). A test database must be configured like production, or constraint tests prove nothing; `newDb()` in this module sets the pragma explicitly for that reason.',
    skills: ['schema-design', 'data-integrity'],
  }),
  codeEx({
    slug: 'make-factory',
    title: 'A database factory',
    prompt: 'Export `makeFactory(db)` for the schema in this lesson. It returns `{ user, project, task }`, three functions that each take an optional `overrides` object, **insert one row** and return it as a plain object.\n\n- `user(overrides)`: defaults `email: "userN@example.test"`, `name: "User N"`, where N counts the users this factory has made (1, 2, ...). Returns `{ id, email, name }`.\n- `project(overrides)`: default `name: "Project N"` (N counts projects). If `owner_id` is not given, create a user with `user()` and use its id. Returns `{ id, owner_id, name }`.\n- `task(overrides)`: defaults `title: "Task N"`, `status: "open"`, `position: N` (N counts tasks). If `project_id` is not given, create a project with `project()`. Returns `{ id, project_id, title, status, position }`.\n\nOverrides always win. The factory must not hide constraint errors: an invalid override throws whatever SQLite throws.\n\n' + SQL_NOTE,
    starter: S('makeFactory(db)'),
    solution: code`
      export function makeFactory(db) {
        const count = { user: 0, project: 0, task: 0 };
        const factory = {
          user(overrides = {}) {
            const n = ++count.user;
            const row = { email: 'user' + n + '@example.test', name: 'User ' + n, ...overrides };
            const result = db.prepare('INSERT INTO users (email, name) VALUES (?, ?)').run(row.email, row.name);
            return { id: Number(result.lastInsertRowid), email: row.email, name: row.name };
          },
          project(overrides = {}) {
            const n = ++count.project;
            const row = { name: 'Project ' + n, ...overrides };
            if (row.owner_id === undefined) row.owner_id = factory.user().id;
            const result = db.prepare('INSERT INTO projects (owner_id, name) VALUES (?, ?)').run(row.owner_id, row.name);
            return { id: Number(result.lastInsertRowid), owner_id: row.owner_id, name: row.name };
          },
          task(overrides = {}) {
            const n = ++count.task;
            const row = { title: 'Task ' + n, status: 'open', position: n, ...overrides };
            if (row.project_id === undefined) row.project_id = factory.project().id;
            const result = db
              .prepare('INSERT INTO tasks (project_id, title, status, position) VALUES (?, ?, ?, ?)')
              .run(row.project_id, row.title, row.status, row.position);
            return { id: Number(result.lastInsertRowid), project_id: row.project_id, title: row.title, status: row.status, position: row.position };
          },
        };
        return factory;
      }
    `,
    tests: [
      t('user() inserts rows with unique defaults', has('makeFactory') + WITH_SCHEMA + "const db = newDb(SCHEMA); const make = mod.makeFactory(db); const a = make.user(); const b = make.user(); assert.deepEqual({ ...a, id: 0 }, { id: 0, email: 'user1@example.test', name: 'User 1' }); assert.equal(b.email, 'user2@example.test'); assert.notEqual(a.id, b.id); assert.deepEqual(plain(db.prepare('SELECT id, email, name FROM users ORDER BY id').all()), [a, b]);"),
      t('overrides win', WITH_SCHEMA + "const db = newDb(SCHEMA); const make = mod.makeFactory(db); const u = make.user({ name: 'Ana' }); assert.equal(u.name, 'Ana'); assert.equal(u.email, 'user1@example.test'); assert.equal(db.prepare('SELECT name FROM users WHERE id = ?').get(u.id).name, 'Ana');"),
      t('project() creates its owner when none is given', WITH_SCHEMA + "const db = newDb(SCHEMA); const make = mod.makeFactory(db); const p = make.project(); assert.equal(p.name, 'Project 1'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1); assert.equal(db.prepare('SELECT id FROM users').get().id, p.owner_id); assert.deepEqual(plain(db.prepare('SELECT id, owner_id, name FROM projects').all()), [p]);"),
      t('project() uses a given owner without creating another', WITH_SCHEMA + "const db = newDb(SCHEMA); const make = mod.makeFactory(db); const u = make.user(); const p = make.project({ owner_id: u.id, name: 'Site' }); assert.equal(p.owner_id, u.id); assert.equal(p.name, 'Site'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);"),
      t('task() builds the whole parent chain', WITH_SCHEMA + "const db = newDb(SCHEMA); const make = mod.makeFactory(db); const task = make.task(); assert.deepEqual({ ...task, id: 0, project_id: 0 }, { id: 0, project_id: 0, title: 'Task 1', status: 'open', position: 1 }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projects').get().n, 1); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1); assert.deepEqual(plain(db.prepare('SELECT id, project_id, title, status, position FROM tasks').all()), [task]);"),
      t('task() in a given project, with overrides', WITH_SCHEMA + "const db = newDb(SCHEMA); const make = mod.makeFactory(db); const p = make.project(); make.task({ project_id: p.id }); const second = make.task({ project_id: p.id, status: 'done', position: 9 }); assert.equal(second.title, 'Task 2'); assert.equal(second.status, 'done'); assert.equal(second.position, 9); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projects').get().n, 1); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE project_id = ?').get(p.id).n, 2);"),
      t('constraint errors are not hidden', WITH_SCHEMA + "const db = newDb(SCHEMA); const make = mod.makeFactory(db); assert.throws(() => make.task({ status: 'bogus' }), /CHECK/); make.user({ email: 'same@example.test' }); assert.throws(() => make.user({ email: 'same@example.test' }), /UNIQUE/); assert.throws(() => make.project({ owner_id: 999 }), /FOREIGN KEY/);"),
      t('factories on different databases are independent', WITH_SCHEMA + "const a = mod.makeFactory(newDb(SCHEMA)); const b = mod.makeFactory(newDb(SCHEMA)); a.user(); a.user(); assert.equal(b.user().email, 'user1@example.test');"),
    ],
    hints: ['Keep three counters in the closure; build each row as `{ ...defaults, ...overrides }`.', 'Create the parent only when the foreign key is `undefined` after merging the overrides.', '`db.prepare(sql).run(...values).lastInsertRowid` is the new id; wrap it in `Number(...)`.'],
    explanation: 'The counter gives every unique column a fresh default, so the tenth `user()` call works as well as the first. Building parents on demand lets a test say `make.task()` when it only needs "some task", and pass `project_id` when the relationship matters. Letting constraint errors through keeps the factory honest: it produces only rows the real schema accepts.',
    skills: ['closures', 'schema-design'],
  }),
  fillEx({
    slug: 'fill-factory-overrides',
    title: 'Say only what the test cares about',
    prompt: 'This test is about the status filter. Complete it so both tasks are in the same project and only one is done.',
    template: code`
      const project = make.project();
      make.task({ ___: project.id });
      make.task({ project_id: project.id, status: '___' });
      assert.equal(countOpen(db, project.id), ___);
    `,
    blanks: ['project_id', 'done', '1'],
    hints: ['The status column accepts two values.'],
    explanation: 'Each override is a fact the test depends on: same project, one task done. Titles and positions are left to the defaults because this test does not care about them. A reader can see the whole scenario in three lines.',
  }),
  spotEx({
    slug: 'spot-factory-fixed-email',
    title: 'The factory that works once',
    prompt: 'The first `make.user()` call works. The second throws `UNIQUE constraint failed: users.email`. Click the line that causes it.',
    code: code`
      function makeFactory(db) {
        let n = 0;
        return {
          user(overrides = {}) {
            n++;
            const row = { email: 'user@example.test', name: 'User ' + n, ...overrides };
            const insert = db.prepare('INSERT INTO users (email, name) VALUES (?, ?)');
            const result = insert.run(row.email, row.name);
            return { id: Number(result.lastInsertRowid), ...row };
          },
        };
      }
    `,
    bugLines: [6],
    hints: ['Which column is UNIQUE, and what is its default here?'],
    explanation: 'The default email on line 6 is the same for every call, and `users.email` is unique. Including the counter (`"user" + n + "@example.test"`) gives each row its own value. Every unique column needs a sequence in its factory default.',
    skills: ['debugging', 'schema-design'],
  }),
  quiz({
    slug: 'quiz-minimal-seed',
    title: 'Which rows does the test need?',
    prompt: 'You are testing `countOpen(db, projectId)`: the number of open tasks in one project. Project A has one open task. Which additional rows make the test able to catch both a missing status filter and a missing project filter?',
    options: [
      'A second open task in project A',
      'A done task in project A and an open task in project B',
      'A done task in project B',
      'Ten more open tasks in project A, to be thorough about counting',
    ],
    answer: 1,
    hints: ['One extra row per rule, placed so that ignoring the rule changes the count.'],
    explanation: 'With a done task in A, a query without the status filter counts 2. With an open task in B, a query without the project filter counts 2. A single done task in B would be excluded by either filter alone, so it cannot show that both exist.',
    skills: ['test-design'],
  }),
  parsonsEx({
    slug: 'parsons-unique-constraint-test',
    title: 'Test a constraint',
    prompt: 'Arrange the lines into a test that proves emails are unique.',
    lines: [
      "test('two users cannot share an email', () => {",
      '  const db = newDb(SCHEMA);',
      '  const make = makeFactory(db);',
      "  make.user({ email: 'kai@example.test' });",
      "  assert.throws(() => make.user({ email: 'kai@example.test' }), /UNIQUE/);",
      '});',
    ],
    distractors: ["  try { make.user({ email: 'kai@example.test' }); } catch {}"],
    hints: ['The first insert must succeed before the second can collide.'],
    explanation: '`assert.throws` fails the test when nothing is thrown, which is the case that matters: the constraint is missing. The distractor swallows the error and equally swallows its absence, so that test could never fail.',
    skills: ['testing', 'schema-design'],
  }),
  testEx({
    slug: 'test-list-open-tasks',
    title: 'Write the test: listOpenTasks',
    reviewOf: ref(M, 'fixtures-factories', 'test-schema-constraints'),
    prelude: WITH_SCHEMA,
    call: 'mod.verify(candidate, newDb(SCHEMA))',
    signature: 'verify(listOpenTasks, db)',
    prompt: 'Candidate: `listOpenTasks(db, projectId)` returns the **open** tasks of **that project** as plain objects `{ id, title, position }`, ordered by `position` ascending, and `[]` when there are none.\n\nExport `verify(listOpenTasks, db)`. `db` is a fresh, empty database with this lesson\'s schema already created (users, projects, tasks). Seed the minimum data with SQL, then call the candidate.\n\n' + SQL_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(listOpenTasks, db) {
        db.exec("INSERT INTO users (id, email, name) VALUES (1, 'a@example.test', 'A')");
        db.exec("INSERT INTO projects (id, owner_id, name) VALUES (10, 1, 'Mine'), (20, 1, 'Other'), (30, 1, 'Empty')");
        db.exec(
          "INSERT INTO tasks (id, project_id, title, status, position) VALUES " +
            "(1, 10, 'second', 'open', 2), (2, 10, 'first', 'open', 1), (3, 10, 'finished', 'done', 3), (4, 20, 'elsewhere', 'open', 1)"
        );

        assert.deepEqual(listOpenTasks(db, 10), [
          { id: 2, title: 'first', position: 1 },
          { id: 1, title: 'second', position: 2 },
        ]);
        assert.deepEqual(listOpenTasks(db, 20), [{ id: 4, title: 'elsewhere', position: 1 }]);
        assert.deepEqual(listOpenTasks(db, 30), []);
      }
    `,
    candidates: [
      ['accepts the SQL implementation', listOpen("project_id = ? AND status = 'open'", 'position'), true],
      ['accepts filtering in JavaScript', "(db, projectId) => db.prepare('SELECT id, title, position, status, project_id FROM tasks').all().filter((r) => r.project_id === projectId && r.status === 'open').sort((a, b) => a.position - b.position).map((r) => ({ id: r.id, title: r.title, position: r.position }))", true],
      ['detects a missing status filter', listOpen('project_id = ?', 'position'), false],
      ['detects a missing project filter', listOpen("status = 'open'", 'position'), false],
      ['detects ordering by id', listOpen("project_id = ? AND status = 'open'", 'id'), false],
      ['detects descending order', listOpen("project_id = ? AND status = 'open'", 'position DESC'), false],
      ['detects done tasks returned in place of open ones', listOpen("project_id = ? AND status = 'done'", 'position'), false],
    ],
    hints: [
      'You need parents first: one user, then the projects, then the tasks.',
      'Insert the open tasks so that id order and position order disagree.',
      'Add one done task in the project and one open task in another project, then compare the whole result array.',
    ],
    explanation: 'Each seeded row exists to make one wrong query visible: the out-of-order positions for `ORDER BY`, the done task for the status filter, the other project for the project filter. Comparing the whole array checks membership and order in one assertion. The same suite accepts a JavaScript implementation, because it only looks at results.',
    skills: ['testing', 'test-design'],
  }),
  matchEx({
    slug: 'match-test-data-terms',
    title: 'Test data vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [
      ['Fixture', 'Fixed data set loaded up front'],
      ['Factory', 'Inserts one valid row with defaults'],
      ['Override', 'The field a test sets on purpose'],
      ['Minimal seed', 'One row per rule under test'],
      ['Sequence', 'Counter behind unique defaults'],
    ],
    hints: ['Two of these are about where data comes from; three are about how a factory is used.'],
    explanation: 'The vocabulary describes one idea from several sides: each test should state the data it depends on, and get everything else for free. Factories with sequences and overrides are the mechanism; minimal seeding is the discipline.',
  }),
  testEx({
    slug: 'test-schema-constraints',
    title: 'Challenge: write the tests for a schema',
    difficulty: 3,
    prelude: DB,
    call: 'mod.verify(candidate, newDb)',
    signature: 'verify(schema, newDb)',
    prompt: 'A schema is code, and its constraints are behaviour. Here the candidate is a **schema** (a string of SQL). Create a database from it with `const db = newDb(schema)` (foreign keys are on) and test these rules:\n\n1. `users.email` is unique.\n2. `projects.owner_id` must reference an existing user.\n3. `tasks.project_id` must reference an existing project, and deleting a project **deletes its tasks**.\n4. `tasks.title` cannot be the empty string.\n5. `tasks.status` accepts only `open` and `done`, and is `open` when not given.\n\nTables and columns are as in this lesson: `users(id, email, name)`, `projects(id, owner_id, name)`, `tasks(id, project_id, title, status, position)`.\n\nExport `verify(schema, newDb)`. Statements that must fail go in `assert.throws`. Statements that must succeed but might be rejected by a broken schema go in `assert.doesNotThrow`, so a wrong schema fails an assertion and does not crash your suite.\n\n' + SQL_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(schema, newDb) {
        const db = newDb(schema);
        db.exec("INSERT INTO users (id, email, name) VALUES (1, 'a@example.test', 'A')");
        assert.throws(() => db.exec("INSERT INTO users (id, email, name) VALUES (2, 'a@example.test', 'Twin')"));

        assert.throws(() => db.exec("INSERT INTO projects (id, owner_id, name) VALUES (9, 999, 'Orphan')"));
        db.exec("INSERT INTO projects (id, owner_id, name) VALUES (10, 1, 'Site')");

        assert.throws(() => db.exec("INSERT INTO tasks (project_id, title, position) VALUES (999, 'orphan', 1)"));
        assert.throws(() => db.exec("INSERT INTO tasks (project_id, title, position) VALUES (10, '', 1)"));
        assert.throws(() => db.exec("INSERT INTO tasks (project_id, title, status, position) VALUES (10, 'x', 'archived', 1)"));

        db.exec("INSERT INTO tasks (id, project_id, title, position) VALUES (1, 10, 'default status', 1)");
        assert.equal(db.prepare('SELECT status FROM tasks WHERE id = 1').get().status, 'open');
        db.exec("INSERT INTO tasks (id, project_id, title, status, position) VALUES (2, 10, 'finished', 'done', 2)");

        assert.doesNotThrow(() => db.exec('DELETE FROM projects WHERE id = 10'));
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 0);
      }
    `,
    candidates: [
      ['accepts the reference schema', JSON.stringify(SCHEMA_SQL), true],
      ['accepts an equivalent schema with table-level constraints', JSON.stringify("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, UNIQUE (email)); CREATE TABLE projects (id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL, name TEXT NOT NULL, FOREIGN KEY (owner_id) REFERENCES users(id)); CREATE TABLE tasks (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', position INTEGER NOT NULL, CHECK (title <> ''), CHECK (status = 'open' OR status = 'done'), FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE);"), true],
      ['detects emails that are not unique', schemaWith('email TEXT NOT NULL UNIQUE', 'email TEXT NOT NULL'), false],
      ['detects a project owner that is not a foreign key', schemaWith('owner_id INTEGER NOT NULL REFERENCES users(id)', 'owner_id INTEGER NOT NULL'), false],
      ['detects tasks without a foreign key to projects', schemaWith('project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE', 'project_id INTEGER NOT NULL'), false],
      ['detects a missing ON DELETE CASCADE', schemaWith(' ON DELETE CASCADE', ''), false],
      ['detects empty titles being accepted', schemaWith(' CHECK (length(title) > 0)', ''), false],
      ['detects any status being accepted', schemaWith(" CHECK (status IN ('open', 'done'))", ''), false],
      ['detects the wrong default status', schemaWith("DEFAULT 'open'", "DEFAULT 'done'"), false],
    ],
    hints: [
      'Go rule by rule: one statement that must be rejected (`assert.throws`) and, where it matters, one that must be accepted.',
      'For the default, insert a task without a status and read the column back.',
      'For the cascade: wrap the `DELETE FROM projects` in `assert.doesNotThrow`, then count the tasks.',
    ],
    explanation: 'Constraints are the last line of defence for data integrity, and they disappear silently in a careless migration. One rejected statement per rule proves each constraint exists. The second correct candidate spells the same rules differently, which shows the suite tests behaviour and not the text of the schema.',
    skills: ['testing', 'schema-design'],
  }),
  stepsEx({
    slug: 'steps-seed-for-query',
    title: 'Worked example: seed data for an "overdue" query',
    prompt: 'Design the seed for `overdueInvoices(db, today)`: unpaid invoices whose due date is before today, oldest first.',
    steps: [
      {
        text: 'List the rules hidden in the sentence: (1) unpaid only, (2) due date **before** today, (3) ordered oldest first. Each rule needs at least one row that a wrong query would treat differently.\n\nStart with rule 2 and `today = "2025-03-10"`.',
        question: 'Which due dates test the "before today" rule best?',
        options: ['2025-01-01 and 2025-12-31', '2025-03-09 and 2025-03-10', '2025-03-10 only', 'Any two past dates'],
        answer: 1,
      },
      {
        text: 'The boundary pair: **03-09** is overdue, **03-10** (due today) is not. A query written with `<=` returns both and fails.\n\nRule 1: unpaid only.',
        question: 'Which extra row tests rule 1?',
        options: ['An unpaid invoice due next year', 'A paid invoice due 2025-03-01', 'A second unpaid invoice due 03-09', 'No row is needed'],
        answer: 1,
      },
      {
        text: 'A **paid** invoice that would otherwise qualify (due 03-01). If the query forgets `paid = 0`, it shows up.\n\nRule 3: oldest first. We have one overdue row so far (03-09), so ordering cannot be observed yet.',
        question: 'What makes the ordering observable?',
        options: ['A later-inserted row that is due earlier', 'A second overdue row with the same due date', 'Sorting the result in the test', 'A larger table'],
        answer: 0,
      },
      {
        text: 'Insert an unpaid invoice due **02-20** *after* the 03-09 one. Insertion order now disagrees with due-date order, so a missing `ORDER BY` returns the wrong sequence.\n\nFinal seed, four rows: unpaid 03-09, unpaid 03-10, paid 03-01, unpaid 02-20. Expected result: the 02-20 invoice, then the 03-09 one.',
      },
    ],
    hints: ['For every rule, ask which single row would expose a query that ignores it.'],
    explanation: 'Four rows cover three rules and a boundary, and every row has a reason to exist. This is equivalence classes and boundary values from *Testing & Code Quality*, applied to table rows. When a seed row has no reason, delete it: it only makes the test harder to read.',
    skills: ['test-design'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2
const isolation = lesson('isolation', 'Isolation, Transactions and Order Dependence', `
## Every test starts from a known state

A test that depends on what another test left behind is not testing your code; it is testing the order of the suite. There are two standard ways to give each test a clean database.

**A fresh database per test.** Create it, apply the schema, seed, run, throw it away. Nothing can leak. With in-memory SQLite this costs almost nothing; with a server database it is slower, so suites often use the second way.

**Roll back after each test.** Open a transaction before the test and roll it back afterwards, so the schema is created once and each test's writes vanish. Its limits: the code under test must use the **same connection**, and it must not manage transactions itself. If it runs its own \`BEGIN\`/\`COMMIT\`, the wrapper breaks. Code like that needs a fresh database (or savepoints).

### Worked example: rollback isolation

~~~js
function withRollback(db, fn) {
  db.exec('BEGIN');
  try {
    return fn(db);
  } finally {
    db.exec('ROLLBACK');
  }
}

test('archiving hides the task', () => withRollback(db, (db) => {
  const task = make.task();
  archive(db, task.id);
  assert.deepEqual(listOpenTasks(db, task.project_id), []);
}));
~~~

Line by line: \`BEGIN\` starts a transaction; everything \`fn\` writes is visible to \`fn\` on that connection. \`finally\` runs whether the test passed or threw, so a failing test still cleans up. \`ROLLBACK\` discards the writes, and the next test sees the database as it was. This helper is for a **synchronous** body, which is all \`node:sqlite\` needs. With an async body, \`finally\` would run as soon as the promise is returned, before the body has finished, and late writes would leak; an async version has to \`await fn(db)\` inside the \`try\`.

### The test that passes alone and fails in the suite

Order dependence has a few classic causes: a shared database or module-level variable that an earlier test changed (the **polluter**), assertions on generated ids or on \`COUNT(*)\` of a whole table, and tests that rely on rows an earlier test inserted. The mirror image is a test that **fails alone** and passes in the suite: it depends on an earlier test's leftovers. *Testing & Code Quality* showed the effect with a shared fixture object; with a database the cure is the same, a known state per test.

> **The real thing this maps to.** Test runners give you \`beforeEach\` / \`afterEach\` hooks for the create-or-rollback step, and many can randomise test order (often with a printed seed) to flush these dependencies out.

### Common mistakes

- Opening the database once at the top of the file and never cleaning it.
- Cleaning up in the test body after the assertions: a failing assertion skips the cleanup.
- Rollback isolation around code that commits on its own.
- Testing a transaction's success path only. The reason a transaction exists is the failure path.
`, [
  quiz({
    slug: 'quiz-fresh-vs-rollback',
    title: 'Pick the isolation strategy',
    prompt: 'The function under test runs its own `BEGIN ... COMMIT` and, on failure, `ROLLBACK`. Which isolation strategy suits its tests?',
    options: [
      'Wrap each test in an outer transaction and roll it back',
      'A fresh database per test',
      'One shared database, with tests run in a fixed order',
      'No isolation is needed for functions that use transactions',
    ],
    answer: 1,
    hints: ['What happens to an outer transaction when the code inside commits?'],
    explanation: 'Code that manages its own transaction cannot be wrapped in another plain transaction: the inner `BEGIN` fails, or its `COMMIT` would end the wrapper. A fresh database per test has no such limit. Rollback isolation is for code that leaves transaction control to its caller.',
    skills: ['sql-transactions', 'test-design'],
  }),
  await ranQuiz({
    slug: 'quiz-nested-begin',
    title: 'BEGIN inside BEGIN',
    prompt: 'A test runs `db.exec("BEGIN")` for rollback isolation and then calls code that runs `db.exec("BEGIN")` again on the same SQLite connection. What does the second `BEGIN` do?',
    options: ['It throws an error', 'It starts a nested transaction', 'It silently does nothing', 'It commits the first transaction'],
    answer: 0,
    run: sqlRun((db) => {
      db.exec('BEGIN');
      try {
        db.exec('BEGIN');
        return 'It starts a nested transaction';
      } catch {
        return 'It throws an error';
      }
    }),
    hints: ['Plain SQLite transactions do not nest.'],
    explanation: 'SQLite refuses to start a transaction within a transaction, so the code under test fails for a reason that has nothing to do with its logic. Nesting needs `SAVEPOINT`, which is how some test tools implement rollback isolation around transactional code.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'with-rollback',
    title: 'Rollback isolation',
    prompt: 'Export `withRollback(db, fn)`:\n\n- start a transaction, call `fn(db)`, and **always** roll the transaction back, whether `fn` returned or threw;\n- return what `fn` returned;\n- if `fn` threw, rethrow the same error after rolling back.\n\nAfterwards the connection must be usable for a new transaction. `fn` is a synchronous function (an async body would need an awaiting version of this helper).\n\n' + SQL_NOTE,
    starter: S('withRollback(db, fn)'),
    solution: code`
      export function withRollback(db, fn) {
        db.exec('BEGIN');
        try {
          return fn(db);
        } finally {
          db.exec('ROLLBACK');
        }
      }
    `,
    tests: [
      t('writes made inside are gone afterwards', has('withRollback') + DB + "const db = newDb('CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT)'); db.exec(\"INSERT INTO notes (text) VALUES ('kept')\"); mod.withRollback(db, (d) => { d.exec(\"INSERT INTO notes (text) VALUES ('temp')\"); d.exec(\"DELETE FROM notes WHERE text = 'kept'\"); }); assert.deepEqual(plain(db.prepare('SELECT text FROM notes').all()), [{ text: 'kept' }]);"),
      t('fn sees its own writes and its result is returned', DB + "const db = newDb('CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT)'); const n = mod.withRollback(db, (d) => { d.exec(\"INSERT INTO notes (text) VALUES ('a'), ('b')\"); return d.prepare('SELECT COUNT(*) AS n FROM notes').get().n; }); assert.equal(n, 2); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n, 0);"),
      t('fn receives the same connection', DB + "const db = newDb(); let seen; mod.withRollback(db, (d) => { seen = d; }); assert.equal(seen, db);"),
      t('an error is rethrown after rolling back', DB + "const db = newDb('CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT)'); const boom = new Error('assertion failed in test'); assert.throws(() => mod.withRollback(db, (d) => { d.exec(\"INSERT INTO notes (text) VALUES ('temp')\"); throw boom; }), (e) => e === boom); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n, 0);"),
      t('the connection is usable afterwards', DB + "const db = newDb('CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT)'); mod.withRollback(db, () => {}); assert.throws(() => mod.withRollback(db, () => { throw new Error('x'); })); db.exec('BEGIN'); db.exec(\"INSERT INTO notes (text) VALUES ('real')\"); db.exec('COMMIT'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n, 1);"),
      t('two uses in a row do not see each other', DB + "const db = newDb('CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT)'); const count = (d) => { d.exec(\"INSERT INTO notes (text) VALUES ('t')\"); return d.prepare('SELECT COUNT(*) AS n FROM notes').get().n; }; assert.equal(mod.withRollback(db, count), 1); assert.equal(mod.withRollback(db, count), 1);"),
    ],
    hints: ['`db.exec("BEGIN")` before, `db.exec("ROLLBACK")` after.', '`try { return fn(db); } finally { ... }` runs the cleanup on both paths and keeps the return value and the error.'],
    explanation: '`finally` is the whole trick: it runs after a return and after a throw, so the rollback cannot be skipped by a failing assertion. Returning from inside `try` still passes the value out, and an error keeps propagating after the cleanup. Test runners\' `afterEach` hooks give the same guarantee.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-shared-db',
    title: 'Passes alone, fails in the suite',
    prompt: 'Run alone, the second test passes. Run after the first, it fails with `2 !== 1`. Click the line that lets the tests affect each other.',
    code: code`
      const db = newDb(SCHEMA);
      const make = makeFactory(db);

      test('a new task is open', () => {
        const task = make.task();
        assert.equal(task.status, 'open');
      });

      test('countTasks counts tasks', () => {
        make.task();
        assert.equal(countTasks(db), 1);
      });
    `,
    bugLines: [1],
    hints: ['Where does the first test\'s task go when the first test ends?'],
    explanation: 'Line 1 opens one database for the whole file, so the task from the first test is still there when the second one counts. Creating the database inside each test (or in a `beforeEach` hook, or wrapping each test in a rollback) gives every test its own starting state. The failing assertion is on line 11, but the cause is the shared connection.',
    skills: ['debugging', 'testing'],
  }),
  fillEx({
    slug: 'fill-before-each',
    title: 'A known state per test',
    prompt: 'Complete the hooks so every test gets its own database and factory.',
    template: code`
      let db;
      let make;
      ___(() => {
        db = ___(SCHEMA);
        make = makeFactory(db);
      });
    `,
    blanks: ['beforeEach', 'newDb'],
    hints: ['The hook that runs before every single test.'],
    explanation: '`beforeEach` runs before each test, so reassigning `db` there replaces the previous test\'s database with an empty one. `beforeAll` would create it once and bring the sharing problem back.',
  }),
  codeEx({
    slug: 'find-polluters',
    title: 'Find the polluter',
    prompt: 'A test passes alone and fails in the suite. Some earlier test changes shared state: the **polluter**. Find it mechanically.\n\nExport `findPolluters(makeState, tests, targetName)`. `tests` is an array of `{ name, run }`; `run(state)` throws when the test fails. `makeState()` returns a fresh shared state.\n\n1. Run the target alone on a fresh state. If it fails, return `null` (it is simply broken; there is no polluter to find).\n2. Otherwise, for each **other** test, in order: make a fresh state, run that test (ignore whether it passes), then run the target on the **same** state. If the target fails, that test is a polluter.\n\nReturn the polluters\' names in order.',
    starter: S('findPolluters(makeState, tests, targetName)'),
    solution: code`
      export function findPolluters(makeState, tests, targetName) {
        const target = tests.find((test) => test.name === targetName);
        const passes = (state) => {
          try {
            target.run(state);
            return true;
          } catch {
            return false;
          }
        };
        if (!passes(makeState())) return null;
        const polluters = [];
        for (const test of tests) {
          if (test === target) continue;
          const state = makeState();
          try {
            test.run(state);
          } catch {
            // a failing test can still pollute
          }
          if (!passes(state)) polluters.push(test.name);
        }
        return polluters;
      }
    `,
    tests: [
      t('finds the test that leaves a row behind', has('findPolluters') + "const fail = () => { throw new Error('fail'); }; const tests = [{ name: 'adds', run: (s) => { s.rows.push('x'); } }, { name: 'reads', run: (s) => { s.rows.length; } }, { name: 'expects empty', run: (s) => { if (s.rows.length !== 0) fail(); } }]; assert.deepEqual(mod.findPolluters(() => ({ rows: [] }), tests, 'expects empty'), ['adds']);"),
      t('returns every polluter in order', "const tests = [{ name: 'a', run: (s) => { s.n += 1; } }, { name: 'target', run: (s) => { if (s.n !== 0) throw new Error('n'); } }, { name: 'b', run: () => {} }, { name: 'c', run: (s) => { s.n = 5; } }]; assert.deepEqual(mod.findPolluters(() => ({ n: 0 }), tests, 'target'), ['a', 'c']);"),
      t('no polluters gives an empty array', "const tests = [{ name: 'a', run: () => {} }, { name: 'target', run: () => {} }]; assert.deepEqual(mod.findPolluters(() => ({}), tests, 'target'), []);"),
      t('a target that fails alone gives null', "const tests = [{ name: 'a', run: () => {} }, { name: 'target', run: () => { throw new Error('always'); } }]; assert.equal(mod.findPolluters(() => ({}), tests, 'target'), null);"),
      t('a polluter that itself fails still counts', "const tests = [{ name: 'breaks and pollutes', run: (s) => { s.dirty = true; throw new Error('own failure'); } }, { name: 'target', run: (s) => { if (s.dirty) throw new Error('dirty'); } }]; assert.deepEqual(mod.findPolluters(() => ({ dirty: false }), tests, 'target'), ['breaks and pollutes']);"),
      t('each candidate is tried on its own fresh state', "const tests = [{ name: 'a', run: (s) => { s.n += 1; } }, { name: 'b', run: (s) => { s.n += 1; } }, { name: 'target', run: (s) => { if (s.n >= 2) throw new Error('two'); } }]; assert.deepEqual(mod.findPolluters(() => ({ n: 0 }), tests, 'target'), []);"),
      t('the target is not paired with itself', "const tests = [{ name: 'target', run: (s) => { if (s.ran) throw new Error('twice'); s.ran = true; } }, { name: 'other', run: () => {} }]; assert.deepEqual(mod.findPolluters(() => ({ ran: false }), tests, 'target'), []);"),
    ],
    hints: ['Write a small `passes(state)` helper that runs the target in a try/catch and returns a boolean.', 'Every pairing starts from `makeState()`; never reuse a state between candidates.', 'Wrap the candidate\'s own run in try/catch: a failing test can still leave state behind.'],
    explanation: 'Order-dependent failures feel random until you reduce them to pairs: one suspect, then the victim, on a fresh state. That is a deterministic experiment, and it names the polluter. Real suites do the same thing by bisecting the list of tests that ran before the victim.',
    skills: ['debugging', 'testing'],
  }),
  flashcard({
    slug: 'card-passes-alone',
    front: 'A test passes alone and fails in the full suite. Name three likely causes.',
    back: '1. An earlier test left rows in a shared database (or changed a module-level variable).\n2. The test asserts on something global: a generated id, or a `COUNT(*)` over a whole table.\n3. An earlier test replaced something shared (a stubbed clock, config, a spy) and never restored it.',
    explanation: 'All three are shared state. The fix is a known state per test, plus assertions that only talk about rows the test itself created.',
    skills: ['debugging'],
  }),
  quiz({
    slug: 'quiz-generated-id-assertion',
    title: 'Asserting on generated ids',
    prompt: 'A test creates a user and asserts `assert.equal(user.id, 1)`. It passes today. What is the strongest reason to change it?',
    options: [
      'Ids should always be compared with deepEqual',
      'It depends on what was inserted earlier',
      'SQLite ids are strings',
      'Ids start at 0 in most databases',
    ],
    answer: 1,
    hints: ['What happens to the id when a seed row is added, or tests share a database?'],
    explanation: 'A generated id is a fact about history, not about the behaviour under test. Assert what matters instead: the id is a positive integer, it is different for two users, and reading by that id returns the same user. Such assertions hold in any order and with any seed.',
    skills: ['test-design'],
  }),
  testEx({
    slug: 'test-create-project-with-tasks',
    title: 'Write the test: all or nothing',
    reviewOf: ref(M, 'isolation', 'test-transfer'),
    prelude: WITH_SCHEMA,
    call: 'mod.verify(candidate, newDb(SCHEMA))',
    signature: 'verify(createProjectWithTasks, db)',
    prompt: 'Candidate: `createProjectWithTasks(db, ownerId, name, titles)` creates a project and one task per title, in one transaction.\n\nContract:\n\n- On success it returns the new project id. The tasks have `status` `open` and `position` 1, 2, 3, ... in the order of `titles`.\n- If any insert fails (an empty title violates a CHECK constraint), the error is thrown to the caller and **nothing** is left behind: no project row and no task rows.\n- After a failure the connection is usable: a later call succeeds.\n\nExport `verify(createProjectWithTasks, db)`. `db` is a fresh database with this module\'s schema (users, projects, tasks) and no rows. Insert the owner first.\n\n' + SQL_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(createProjectWithTasks, db) {
        db.exec("INSERT INTO users (id, email, name) VALUES (1, 'a@example.test', 'A')");
        const count = (table) => db.prepare('SELECT COUNT(*) AS n FROM ' + table).get().n;

        assert.throws(() => createProjectWithTasks(db, 1, 'Broken', ['fine', '', 'never']));
        assert.equal(count('projects'), 0);
        assert.equal(count('tasks'), 0);

        let id;
        assert.doesNotThrow(() => {
          id = createProjectWithTasks(db, 1, 'Site', ['design', 'build', 'ship']);
        });
        assert.equal(db.prepare('SELECT name FROM projects WHERE id = ?').get(id).name, 'Site');
        const tasks = db.prepare('SELECT title, status, position FROM tasks WHERE project_id = ? ORDER BY position').all(id);
        assert.deepEqual(tasks.map((row) => ({ ...row })), [
          { title: 'design', status: 'open', position: 1 },
          { title: 'build', status: 'open', position: 2 },
          { title: 'ship', status: 'open', position: 3 },
        ]);
        assert.equal(count('projects'), 1);
      }
    `,
    candidates: [
      ['accepts the transactional implementation', createProjectSrc(), true],
      ['accepts a loop-based implementation with explicit statuses', createProjectAlt, true],
      ['detects a missing transaction (project left behind)', createProjectSrc({ noTx: true }), false],
      ['detects failures that are swallowed', createProjectSrc({ swallow: true }), false],
      ['detects a transaction left open after a failure', createProjectSrc({ leaveOpen: true }), false],
      ['detects tasks created with the wrong status', createProjectSrc({ doneStatus: true }), false],
      ['detects positions starting at 0', createProjectSrc({ zeroBased: true }), false],
      ['detects positions in reverse order', createProjectSrc({ reversed: true }), false],
    ],
    hints: [
      'Put the bad title in the middle of the list, so a version without a transaction has already inserted the project and one task.',
      'After the failing call, count the rows in both tables.',
      'Then make a successful call and read the tasks back ordered by position, with all three columns.',
    ],
    explanation: 'The failure path is the reason the transaction exists, so it gets the first test: an error in the middle, then proof that the tables are empty. The successful call afterwards doubles as the "connection still usable" check. Reading the tasks back with their positions catches off-by-one and ordering mistakes that a row count would miss.',
    skills: ['testing', 'sql-transactions'],
  }),
  parsonsEx({
    slug: 'parsons-rollback-failure-test',
    title: 'Test the failure path',
    prompt: 'Arrange the lines into a test proving that a failed import leaves no rows.',
    lines: [
      "test('a failed import stores nothing', () => {",
      '  const db = newDb(SCHEMA);',
      "  assert.throws(() => importUsers(db, [{ name: 'A', email: 'a@x.test' }, { name: 'B', email: null }]));",
      "  const { n } = db.prepare('SELECT COUNT(*) AS n FROM users').get();",
      '  assert.equal(n, 0);',
      '});',
    ],
    hints: ['Arrange the database, act inside `assert.throws`, then inspect the table.'],
    explanation: 'The second row violates `NOT NULL`, after the first was already inserted. `assert.throws` covers the "error reaches the caller" half, and the count covers the "nothing was kept" half. Without a transaction in `importUsers`, the count would be 1.',
    skills: ['sql-transactions', 'testing'],
  }),
  testEx({
    slug: 'test-transfer',
    title: 'Challenge: write the tests for a money transfer',
    difficulty: 3,
    prelude: WITH_ACCOUNTS,
    call: 'mod.verify(candidate, newDb(ACCOUNTS))',
    signature: 'verify(transfer, db)',
    prompt: 'Candidate: `transfer(db, fromId, toId, amount)` moves money between rows of `accounts(id INTEGER PRIMARY KEY, balance INTEGER NOT NULL CHECK (balance >= 0))`.\n\nContract:\n\n- `amount` must be a positive integer, otherwise it throws `Error("invalid amount")`.\n- If either account does not exist it throws `Error("account not found")`.\n- If the source balance is less than `amount` it throws `Error("insufficient funds")`. Moving the **entire** balance is allowed.\n- On success the source is debited and the destination credited by `amount`.\n- Whenever it throws, **no balance has changed**, and the connection is not left inside a transaction (a later `BEGIN` works).\n\nExport `verify(transfer, db)`. `db` is a fresh database with the empty `accounts` table. Insert your own accounts. After every failing call, check the balances.\n\n' + SQL_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(transfer, db) {
        db.exec('INSERT INTO accounts (id, balance) VALUES (1, 100), (2, 50)');
        const balances = () => db.prepare('SELECT id, balance FROM accounts ORDER BY id').all().map((row) => [row.id, row.balance]);
        const idle = () => assert.doesNotThrow(() => { db.exec('BEGIN'); db.exec('ROLLBACK'); });

        assert.doesNotThrow(() => transfer(db, 1, 2, 30));
        assert.deepEqual(balances(), [[1, 70], [2, 80]]);

        const refusals = [
          [[1, 2, 71], 'insufficient funds'],
          [[1, 999, 10], 'account not found'],
          [[999, 2, 10], 'account not found'],
          [[1, 2, 0], 'invalid amount'],
          [[1, 2, -5], 'invalid amount'],
          [[1, 2, 1.5], 'invalid amount'],
        ];
        for (const [args, message] of refusals) {
          assert.throws(() => transfer(db, ...args), { message });
          assert.deepEqual(balances(), [[1, 70], [2, 80]]);
          idle();
        }

        assert.doesNotThrow(() => transfer(db, 1, 2, 70));
        assert.deepEqual(balances(), [[1, 0], [2, 150]]);
        idle();
      }
    `,
    candidates: [
      ['accepts the transactional implementation', transferSrc(), true],
      ['accepts a guarded-UPDATE implementation', transferAlt, true],
      ['detects a credit applied before a failed balance check', transferSrc({ noTx: true, creditFirst: true }), false],
      ['detects a debit kept when the destination is missing', transferSrc({ noTx: true, debitEarly: true }), false],
      ['detects a transaction left open after a failure', transferSrc({ leaveOpen: true }), false],
      ['detects negative amounts moving money backwards', transferSrc({ noAmountCheck: true }), false],
      ['detects a refusal to move the entire balance', transferSrc({ strict: true }), false],
      ['detects a debit with no matching credit', transferSrc({ noCredit: true }), false],
    ],
    hints: [
      'Write a `balances()` helper that reads every account, and call it after each transfer, successful or not.',
      'Cover each refusal: too much money, a missing source, a missing destination, zero, negative and fractional amounts. Use `assert.throws(fn, { message })`.',
      'After each refusal, prove the connection is idle with `assert.doesNotThrow(() => { db.exec("BEGIN"); db.exec("ROLLBACK"); })`. Finish by moving the exact remaining balance, also inside `assert.doesNotThrow`.',
    ],
    explanation: 'Every refusal is tested twice: the right error, and unchanged balances. The broken versions all throw the right error; they differ only in what they leave behind, which is exactly what an atomicity test has to look at. The exact-balance transfer is the boundary case, and the idle check catches a transaction that was opened and never closed.',
    skills: ['testing', 'sql-transactions'],
  }),
  matchEx({
    slug: 'match-isolation-tradeoffs',
    title: 'Isolation strategies',
    prompt: 'Match each strategy with its main limitation.',
    pairs: [
      ['Fresh database per test', 'Slower on server databases'],
      ['Rollback after each test', 'Breaks if the code commits'],
      ['Delete all rows after each test', 'Easy to miss a new table'],
      ['Shared database, fixed order', 'Tests cannot run alone'],
    ],
    hints: ['One of these is not isolation at all.'],
    explanation: 'Each real strategy trades speed against generality: fresh databases always work but cost setup time, rollbacks are fast but need cooperative code, and truncation depends on a table list someone must maintain. A fixed order only hides the dependency until someone runs one test by itself.',
    skills: ['test-design'],
  }),
  stepsEx({
    slug: 'steps-order-dependent-failure',
    title: 'Worked example: a test that fails only in the suite',
    prompt: 'Diagnose an order-dependent failure step by step.',
    steps: [
      {
        text: 'CI reports: `"lists newest users first" expected ["ben", "ana"], got ["ben", "ana", "zed"]`. You run that one test locally and it **passes**.',
        question: 'What does "passes alone, fails in the suite" point to first?',
        options: ['A typo in the assertion', 'State left by another test', 'A slow machine', 'A wrong Node version'],
        answer: 1,
      },
      {
        text: 'Shared state. The extra row `zed` was never created by this test, so some other test inserted it into a database both tests use.\n\nThe file opens its database once, at the top.',
        question: 'What is the quickest way to find which test creates "zed"?',
        options: ['Read every test in the repository', 'Run the suite again and hope', 'Search the tests for "zed"', 'Delete the failing test'],
        answer: 2,
      },
      {
        text: 'Searching finds `test("rejects a duplicate email")`, which inserts `zed` and never removes it. Running that test and then the victim reproduces the failure every time: the polluter is confirmed.',
        question: 'Which fix removes the whole class of problem?',
        options: ['Delete "zed" at the end of the polluting test', 'A fresh database (or rollback) for every test', 'Move the victim test to the top of the file', 'Filter "zed" out in the assertion'],
        answer: 1,
      },
      {
        text: 'A known state per test. Cleaning up inside the polluter would fix this pair only, and its cleanup would be skipped whenever one of its assertions failed.\n\nWith `beforeEach(() => { db = newDb(SCHEMA); })` both tests pass in any order, alone or together.',
      },
    ],
    hints: ['The unexpected data in the failure message is evidence: ask where it came from.'],
    explanation: 'The diagnosis has a fixed shape: notice the alone/suite difference, treat the unexpected data as a clue, confirm the polluter with a two-test run, then fix isolation instead of the symptom. Reordering tests or filtering assertions only moves the problem.',
    skills: ['debugging', 'test-design'],
  }),
]);

export default module_(M, 'Database Integration Tests', [fixturesFactories, isolation]);
