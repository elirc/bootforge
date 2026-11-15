import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, DB, USABLE, WITH_SCHEMA, INS, SCHEMA_DOC, TASK, CLOCK } from './_task.mjs';

const M = 'persistence';

const USERS_ONLY = `${DB} db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL); INSERT INTO users(id, email, name) VALUES (1, 'ana@x.com', 'Ana')");`;

// ---------- Lesson 1: schema ----------

const schema = lesson('schema', 'Schema & Constraints', `
## From domain object to tables

The domain task from the last module now needs a home. These exercises use **real SQLite** (\`node:sqlite\`, an in-memory database), the same engine you met in *SQL & Data Modeling*. Here is the project schema:

${SCHEMA_DOC}

Three mapping decisions are worth calling out:

1. **Names change case.** SQL columns are \`snake_case\` (\`owner_id\`, \`due_date\`), JavaScript fields are \`camelCase\` (\`ownerId\`, \`dueDate\`). One mapping function at the repository edge does the translation, so neither side has to adopt the other's style.
2. **Tags get their own table.** An array has no column type. A \`task_tags\` table with one row per tag can be indexed and filtered with plain SQL, and its composite primary key forbids the same tag twice on one task.
3. **The database double-checks the rules.** The validator from the last module is the first line of defense. \`CHECK\` constraints are the last: a buggy script or a future endpoint that skips validation still cannot store \`status = 'archived'\`.

### Worked example: mapping a row

\`\`\`js
function rowToTask(row, tags) {
  return {
    id: row.id, ownerId: row.owner_id,
    title: row.title, description: row.description,
    status: row.status, priority: row.priority,
    dueDate: row.due_date, tags,
    version: row.version,
    createdAt: row.created_at, updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}
\`\`\`

Every field is listed by hand. That is deliberate: if a column is added later, nothing leaks to API clients until you choose to map it. SQLite returns \`NULL\` as \`null\`, which is exactly what the domain uses for "no due date".

### Schema changes over time

A real project changes its schema many times. A **migration runner** applies numbered SQL scripts in order and records the current version. SQLite has a built-in slot for that number: \`PRAGMA user_version\`. Each migration runs inside a transaction together with the version bump, so a failing migration leaves no half-applied change.

### Common mistakes

- Storing tags as a comma-separated string. Filtering by tag then needs \`LIKE '%work%'\`, which also matches \`homework\`.
- Forgetting \`PRAGMA foreign_keys = ON\`. SQLite ignores \`REFERENCES\` without it, on every new connection.
- \`ON DELETE CASCADE\` missing on child tables, so deleting a task fails or leaves orphan tags.
- Spreading a row into the API response, which exposes \`snake_case\` names and any internal column.
`, [
  quiz({
    slug: 'quiz-defense-in-depth',
    prompt: 'The validator already rejects bad statuses. Why also add `CHECK(status IN (\'todo\',\'doing\',\'done\'))` to the table?',
    options: [
      'Code paths that skip the validator (scripts, future endpoints, bugs) still cannot store invalid data',
      'SQLite needs a CHECK constraint on a column before it can build an index over that column',
      'CHECK constraints make inserts faster, because SQLite can then skip type conversion for the checked columns',
      'Without it, SQLite would store the status text as a number and lose the original value',
    ],
    answer: 0,
    hints: ['The validator only protects requests that go through it.'],
    explanation: 'Constraints protect the data itself, no matter which code writes it. The validator gives friendly messages; the constraint is the guarantee.',
  }),
  flashcard({
    slug: 'card-cascade',
    front: 'What does `REFERENCES tasks(id) ON DELETE CASCADE` do on `task_tags.task_id`?',
    back: 'Deleting a task automatically deletes its tag rows. In SQLite it only works when `PRAGMA foreign_keys = ON` is set on the connection.',
    explanation: 'Cascades keep child rows from outliving their parent, so you never have orphan tags pointing at a missing task.',
  }),
  stepsEx({
    slug: 'worked-tags-table',
    title: 'Where do tags live?',
    prompt: 'Goal: decide how to store a task\'s `tags: ["work", "urgent"]` in SQLite so that "list my tasks tagged work" is easy and correct.',
    steps: [
      { text: 'Option A: a `tags TEXT` column holding `"work,urgent"`. Filtering would use `WHERE tags LIKE \'%work%\'`.',
        question: 'Which task would that filter wrongly include?', options: ['A task tagged "homework"', 'A task tagged "WORK"', 'None; LIKE only matches whole words'], answer: 0 },
      { text: '`LIKE \'%work%\'` matches any tag containing "work", including "homework". Option B: a separate table, one row per tag: `task_tags(task_id, tag)`. The filter becomes an exact match on `tag = ?`.',
        question: 'What should the primary key of `task_tags` be?', options: ['`tag` alone', '`(task_id, tag)` together', 'An autoincrement `id` only'], answer: 1 },
      { text: 'A composite key `(task_id, tag)` allows the same tag on many tasks but never twice on one task. `tag` alone would allow only one task per tag. Finally, the foreign key.',
        question: 'What should happen to tag rows when their task is deleted?', options: ['They should stay for history', 'They should be deleted with it'], answer: 1 },
      { text: 'Final table:\n\n```sql\nCREATE TABLE task_tags(\n  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,\n  tag     TEXT NOT NULL,\n  PRIMARY KEY(task_id, tag)\n);\n```\n\nExact-match filters, no duplicates per task, and no orphans.' },
    ],
    hints: ['Think about the filter query first.'],
    explanation: 'A child table turns a list into rows that SQL can match exactly, constrain, and index. The composite key and cascade encode the rules "unique per task" and "lives and dies with its task".',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'create-tasks-table',
    title: 'Create the tasks table',
    prompt: `Export \`createTasksTable(db)\`. The \`users\` table already exists. Create \`tasks\` with these columns and rules:

- \`id INTEGER PRIMARY KEY\`
- \`owner_id\` integer, required, references \`users(id)\` with \`ON DELETE CASCADE\`
- \`title\` text, required, length 1 to 200 (\`CHECK\`)
- \`description\` text, required, default \`''\`
- \`status\` text, required, default \`'todo'\`, one of todo/doing/done
- \`priority\` text, required, default \`'medium'\`, one of low/medium/high
- \`due_date\` text, nullable
- \`version\` integer, required, default 1
- \`created_at\`, \`updated_at\` integers, required; \`completed_at\` integer, nullable`,
    starter: S('createTasksTable(db)'),
    solution: `export function createTasksTable(db) {
  db.exec(\`CREATE TABLE tasks(
    id INTEGER PRIMARY KEY,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','doing','done')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low','medium','high')),
    due_date TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    completed_at INTEGER
  )\`);
}`,
    tests: [
      t('defaults apply', `${has('createTasksTable')} ${USERS_ONLY} mod.createTasksTable(db); db.prepare('INSERT INTO tasks(owner_id, title, created_at, updated_at) VALUES (1, ?, 5, 5)').run('A'); assert.deepStrictEqual(plain(db.prepare('SELECT description, status, priority, due_date, version, completed_at FROM tasks').get()), { description: '', status: 'todo', priority: 'medium', due_date: null, version: 1, completed_at: null });`),
      t('rejects bad status and priority', `${has('createTasksTable')} ${USERS_ONLY} mod.createTasksTable(db); assert.throws(() => db.prepare("INSERT INTO tasks(owner_id, title, status, created_at, updated_at) VALUES (1, 'A', 'archived', 1, 1)").run()); assert.throws(() => db.prepare("INSERT INTO tasks(owner_id, title, priority, created_at, updated_at) VALUES (1, 'A', 'urgent', 1, 1)").run());`),
      t('rejects empty or long titles and missing timestamps', `${has('createTasksTable')} ${USERS_ONLY} mod.createTasksTable(db); assert.throws(() => db.prepare("INSERT INTO tasks(owner_id, title, created_at, updated_at) VALUES (1, '', 1, 1)").run()); assert.throws(() => db.prepare('INSERT INTO tasks(owner_id, title, created_at, updated_at) VALUES (1, ?, 1, 1)').run('x'.repeat(201))); assert.throws(() => db.prepare("INSERT INTO tasks(owner_id, title, updated_at) VALUES (1, 'A', 1)").run());`),
      t('foreign key and cascade', `${has('createTasksTable')} ${USERS_ONLY} mod.createTasksTable(db); assert.throws(() => db.prepare("INSERT INTO tasks(owner_id, title, created_at, updated_at) VALUES (99, 'A', 1, 1)").run()); db.prepare("INSERT INTO tasks(owner_id, title, created_at, updated_at) VALUES (1, 'A', 1, 1)").run(); db.exec('DELETE FROM users WHERE id = 1'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 0);`),
    ],
    hints: ['One `CREATE TABLE` statement inside `db.exec`.', '`CHECK(status IN (...))` restricts a column to a list.', '`REFERENCES users(id) ON DELETE CASCADE` goes on the `owner_id` column.'],
    explanation: 'Each rule in the domain model now has a database twin: `NOT NULL` for required fields, `DEFAULT` for defaults, `CHECK` for allowed values and lengths, and a cascading foreign key for ownership. Even code that skips validation cannot store an invalid task.',
    skills: ['schema-design'],
  }),
  fnEx({
    slug: 'row-to-task',
    title: 'Map a row to a task',
    prompt: 'Export `rowToTask(row, tags)`. Turn a `tasks` row (snake_case columns) and an array of tag strings into a domain task with exactly these fields: `id, ownerId, title, description, status, priority, dueDate, tags, version, createdAt, updatedAt, completedAt`. Ignore any other columns in the row.',
    fn: 'rowToTask',
    starter: S('rowToTask(row, tags)'),
    solution: 'export function rowToTask(row, tags) {\n  return {\n    id: row.id, ownerId: row.owner_id,\n    title: row.title, description: row.description,\n    status: row.status, priority: row.priority,\n    dueDate: row.due_date, tags: [...tags],\n    version: row.version,\n    createdAt: row.created_at, updatedAt: row.updated_at,\n    completedAt: row.completed_at,\n  };\n}',
    cases: [
      { args: [{ id: 3, owner_id: 1, title: 'A', description: '', status: 'todo', priority: 'high', due_date: '2026-11-01', version: 2, created_at: 10, updated_at: 20, completed_at: null }, ['work']],
        expect: { id: 3, ownerId: 1, title: 'A', description: '', status: 'todo', priority: 'high', dueDate: '2026-11-01', tags: ['work'], version: 2, createdAt: 10, updatedAt: 20, completedAt: null } },
      { args: [{ id: 4, owner_id: 2, title: 'B', description: 'd', status: 'done', priority: 'low', due_date: null, version: 5, created_at: 1, updated_at: 9, completed_at: 9, internal_score: 77 }, []],
        expect: { id: 4, ownerId: 2, title: 'B', description: 'd', status: 'done', priority: 'low', dueDate: null, tags: [], version: 5, createdAt: 1, updatedAt: 9, completedAt: 9 } },
      { args: [{"id":12,"owner_id":2,"title":"Ship it","description":"release notes","status":"doing","priority":"medium","due_date":"2026-12-31","version":7,"created_at":30,"updated_at":45,"completed_at":null},["release","urgent"]], expect: {"id":12,"ownerId":2,"title":"Ship it","description":"release notes","status":"doing","priority":"medium","dueDate":"2026-12-31","tags":["release","urgent"],"version":7,"createdAt":30,"updatedAt":45,"completedAt":null}, label: "edge: every field distinct, two tags" },
    ],
    hints: ['List every field explicitly; do not spread the row.', "Map each snake_case column to its camelCase field (`owner_id` to `ownerId`, `due_date` to `dueDate`, ...) and copy the `tags` array instead of reusing it."],
    explanation: 'Explicit mapping is the boundary between storage and API. The unknown `internal_score` column is dropped, which is exactly why you never spread a row into a response.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'table-columns',
    title: 'Inspect a table',
    prompt: 'Export `tableColumns(db, table)`. Return the column names of `table` in their defined order, using `PRAGMA table_info(...)`. Only allow table names matching `/^[a-z_]+$/`; otherwise throw an `Error` with message `"bad table name"` (a PRAGMA cannot take a `?` parameter, so the name must be checked before it is put into SQL).',
    starter: S('tableColumns(db, table)'),
    solution: "export function tableColumns(db, table) {\n  if (!/^[a-z_]+$/.test(table)) throw new Error('bad table name');\n  return db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);\n}",
    tests: [
      t('lists columns in order', `${has('tableColumns')} ${WITH_SCHEMA} assert.deepStrictEqual(mod.tableColumns(db, 'task_tags'), ['task_id', 'tag']); assert.deepStrictEqual(mod.tableColumns(db, 'users'), ['id', 'email', 'name']);`),
      t('tasks table', `${has('tableColumns')} ${WITH_SCHEMA} assert.equal(mod.tableColumns(db, 'tasks').length, 11); assert.equal(mod.tableColumns(db, 'tasks')[1], 'owner_id');`),
      t('rejects unsafe names', `${has('tableColumns')} ${WITH_SCHEMA} assert.throws(() => mod.tableColumns(db, 'users); DROP TABLE users; --'), /bad table name/); assert.throws(() => mod.tableColumns(db, 'Users'), /bad table name/);`),
    ],
    hints: ['`PRAGMA table_info(tasks)` returns one row per column with a `name` field.', 'Validate the name with the regex before building the SQL string.'],
    explanation: 'Identifiers (table and column names) cannot be bound with `?`, only values can. When an identifier must go into SQL text, check it against a strict pattern or an allow-list first. Here that also makes the helper safe for migration tests.',
    skills: ['injection-defense', 'schema-design'],
  }),
  parsonsEx({
    slug: 'parsons-task-tags-sql',
    title: 'The task_tags table',
    prompt: 'Arrange the SQL into the `task_tags` table definition: one row per tag, unique per task, deleted with its task.',
    lines: [
      'CREATE TABLE task_tags(',
      '  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,',
      '  tag TEXT NOT NULL,',
      '  PRIMARY KEY(task_id, tag)',
      ');',
    ],
    distractors: ['  PRIMARY KEY(tag)'],
    hints: ['Table constraints come after the column definitions.'],
    explanation: 'Columns come first, then the composite primary key. A key on `tag` alone would let only one task in the whole database use each tag.',
    skills: ['schema-design'],
  }),
  fnEx({
    slug: 'task-to-params',
    title: 'Task to insert parameters',
    prompt: 'Export `taskToParams(task)`. Return the values for `INSERT INTO tasks(owner_id, title, description, status, priority, due_date, version, created_at, updated_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` as an array in that column order.',
    fn: 'taskToParams',
    starter: S('taskToParams(task)'),
    solution: 'export function taskToParams(task) {\n  return [task.ownerId, task.title, task.description, task.status, task.priority, task.dueDate, task.version, task.createdAt, task.updatedAt, task.completedAt];\n}',
    cases: [
      { args: [{ id: 1, ownerId: 2, title: 'A', description: '', status: 'todo', priority: 'low', dueDate: null, tags: ['x'], version: 1, createdAt: 5, updatedAt: 5, completedAt: null }], expect: [2, 'A', '', 'todo', 'low', null, 1, 5, 5, null] },
      { args: [{ id: 9, ownerId: 1, title: 'B', description: 'd', status: 'done', priority: 'high', dueDate: '2026-01-02', tags: [], version: 4, createdAt: 1, updatedAt: 8, completedAt: 8 }], expect: [1, 'B', 'd', 'done', 'high', '2026-01-02', 4, 1, 8, 8] },
      { args: [{"id":3,"ownerId":5,"title":"C","description":"x","status":"doing","priority":"medium","dueDate":"2026-12-31","tags":["a","b"],"version":9,"createdAt":3,"updatedAt":7,"completedAt":null}], expect: [5,"C","x","doing","medium","2026-12-31",9,3,7,null], label: "edge: distinct timestamps and version" },
    ],
    hints: ['Follow the column list exactly; tags and id are not in it.', "Ten values, ten placeholders: `[task.ownerId, task.title, ..., task.completedAt]`, with `null` passed through unchanged."],
    explanation: 'This is the inverse of `rowToTask`. The `id` is left out because SQLite assigns it, and tags go to their own table, so neither appears in the parameter list.',
    skills: ['data-transformation'],
  }),
  spotEx({
    slug: 'spot-missing-cascade',
    title: 'Delete fails',
    prompt: 'With `PRAGMA foreign_keys = ON`, deleting a task that has tags fails with `FOREIGN KEY constraint failed`. Click the line in the schema that causes it.',
    code: code`
      CREATE TABLE tasks(
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL
      );
      CREATE TABLE task_tags(
        task_id INTEGER NOT NULL REFERENCES tasks(id),
        tag TEXT NOT NULL,
        PRIMARY KEY(task_id, tag)
      );`,
    bugLines: [6],
    hints: ['What should happen to child rows when the parent goes away?'],
    explanation: 'Line 6 declares the foreign key without `ON DELETE CASCADE`, so SQLite refuses to delete a task that still has tag rows. Adding the cascade makes the tags disappear with the task.',
    skills: ['schema-design', 'debugging'],
  }),
  fillEx({
    slug: 'fill-check-constraints',
    title: 'Constraint syntax',
    prompt: 'Complete the column definitions so priority is limited to three values with a default, and the due date may be missing.',
    template: "priority TEXT NOT NULL ___ 'medium' ___(priority IN ('low','medium','high')),\ndue_date TEXT,\nowner_id INTEGER NOT NULL ___ users(id) ON DELETE CASCADE",
    blanks: [['DEFAULT', 'default'], ['CHECK', 'check'], ['REFERENCES', 'references']],
    hints: ['Three SQL keywords: one for a default value, one for a rule, one for a foreign key.'],
    explanation: '`DEFAULT` supplies a value when the insert omits the column, `CHECK` enforces a rule on every write, and `REFERENCES` declares the foreign key. `due_date TEXT` without `NOT NULL` allows `NULL`.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'migrate',
    title: 'Challenge: a migration runner',
    difficulty: 3,
    format: 'schema-migration',
    prompt: `Export \`migrate(db, migrations)\`. \`migrations\` is an array of \`{ version, sql }\` with versions 1, 2, 3... in order.

- Read the current version with \`PRAGMA user_version\`.
- Apply each migration whose \`version\` is greater than the current one, in order. Run each one in its own transaction: \`BEGIN\`, the migration SQL, \`PRAGMA user_version = <version>\`, \`COMMIT\`.
- If a migration fails, \`ROLLBACK\` that migration (earlier ones stay applied) and rethrow the error.
- Return the array of versions applied by this call (\`[]\` when up to date).

Running it twice must be safe.`,
    starter: S('migrate(db, migrations)'),
    solution: `export function migrate(db, migrations) {
  const current = db.prepare('PRAGMA user_version').get().user_version;
  const applied = [];
  for (const m of migrations) {
    if (m.version <= current) continue;
    db.exec('BEGIN');
    try {
      db.exec(m.sql);
      db.exec(\`PRAGMA user_version = \${Number(m.version)}\`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    applied.push(m.version);
  }
  return applied;
}`,
    tests: [
      t('applies pending migrations once', `${has('migrate')} ${DB} const ms = [{ version: 1, sql: 'CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL)' }, { version: 2, sql: "ALTER TABLE users ADD COLUMN name TEXT NOT NULL DEFAULT ''" }]; assert.deepStrictEqual(mod.migrate(db, ms), [1, 2]); assert.equal(db.prepare('PRAGMA user_version').get().user_version, 2); assert.deepStrictEqual(mod.migrate(db, ms), []); db.prepare("INSERT INTO users(email, name) VALUES ('a', 'b')").run();`),
      t('only runs newer versions', `${has('migrate')} ${DB} db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY)'); db.exec('PRAGMA user_version = 1'); const ms = [{ version: 1, sql: 'CREATE TABLE users(id INTEGER PRIMARY KEY)' }, { version: 2, sql: 'CREATE TABLE tasks(id INTEGER PRIMARY KEY)' }]; assert.deepStrictEqual(mod.migrate(db, ms), [2]);`),
      t('failed migration rolls back and rethrows', `${has('migrate')} ${DB} const ms = [{ version: 1, sql: 'CREATE TABLE a(id INTEGER)' }, { version: 2, sql: 'CREATE TABLE b(id INTEGER); INSERT INTO nope VALUES (1)' }]; assert.throws(() => mod.migrate(db, ms)); assert.equal(db.prepare('PRAGMA user_version').get().user_version, 1); const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((r) => r.name); assert.deepStrictEqual(names, ['a']); ${USABLE}`),
      t('retry after fixing the migration', `${has('migrate')} ${DB} const bad = [{ version: 1, sql: 'CREATE TABLE a(id INTEGER); SELECT * FROM missing' }]; assert.throws(() => mod.migrate(db, bad)); const good = [{ version: 1, sql: 'CREATE TABLE a(id INTEGER)' }]; assert.deepStrictEqual(mod.migrate(db, good), [1]); assert.equal(db.prepare('PRAGMA user_version').get().user_version, 1);`),
    ],
    hints: ['`db.prepare("PRAGMA user_version").get().user_version` reads the version.', 'Put the version bump inside the same transaction as the migration SQL.', 'In the catch block, roll back before rethrowing.'],
    explanation: 'Each migration and its version bump commit together or not at all, so the recorded version always matches the real schema. SQLite runs DDL like `CREATE TABLE` transactionally, which is what makes the rollback clean. A failed run leaves earlier migrations applied and a usable connection, so fixing the script and rerunning just continues.',
    skills: ['schema-design', 'sql-transactions'],
  }),
  codeEx({
    slug: 'seed-database',
    title: 'Seed all or nothing',
    prompt: `Export \`seed(db, { users, tasks })\` for test fixtures. The full project schema exists (\`users\`, \`tasks\`, \`task_tags\`).

- Insert each user \`{ id, email, name }\`, then each task \`{ id, ownerId, title, tags }\` with \`created_at\` and \`updated_at\` set to 0 and the other columns left to their defaults, plus one \`task_tags\` row per tag.
- Do it in **one** transaction. If anything fails, roll back everything and rethrow.
- Return \`{ users: <count>, tasks: <count>, tags: <count> }\`.`,
    starter: S('seed(db, { users, tasks })'),
    solution: `export function seed(db, { users, tasks }) {
  const counts = { users: 0, tasks: 0, tags: 0 };
  db.exec('BEGIN');
  try {
    for (const u of users) {
      db.prepare('INSERT INTO users(id, email, name) VALUES (?, ?, ?)').run(u.id, u.email, u.name);
      counts.users++;
    }
    for (const tk of tasks) {
      db.prepare('INSERT INTO tasks(id, owner_id, title, created_at, updated_at) VALUES (?, ?, ?, 0, 0)').run(tk.id, tk.ownerId, tk.title);
      counts.tasks++;
      for (const tag of tk.tags ?? []) {
        db.prepare('INSERT INTO task_tags(task_id, tag) VALUES (?, ?)').run(tk.id, tag);
        counts.tags++;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return counts;
}`,
    tests: [
      t('seeds and counts', `${has('seed')} ${WITH_SCHEMA} db.exec('DELETE FROM users'); const r = mod.seed(db, { users: [{ id: 1, email: 'a@x', name: 'A' }], tasks: [{ id: 1, ownerId: 1, title: 'T1', tags: ['x', 'y'] }, { id: 2, ownerId: 1, title: 'T2' }] }); assert.deepStrictEqual(r, { users: 1, tasks: 2, tags: 2 }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM task_tags').get().n, 2); assert.equal(db.prepare('SELECT status FROM tasks WHERE id = 2').get().status, 'todo');`),
      t('failure rolls back everything', `${has('seed')} ${WITH_SCHEMA} db.exec('DELETE FROM users'); assert.throws(() => mod.seed(db, { users: [{ id: 1, email: 'a@x', name: 'A' }], tasks: [{ id: 1, ownerId: 1, title: 'T1', tags: ['x', 'x'] }] })); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 0); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 0); ${USABLE}`),
      t('tasks get zero timestamps and the schema defaults', `${has('seed')} ${WITH_SCHEMA} db.exec('DELETE FROM users'); assert.deepStrictEqual(mod.seed(db, { users: [{ id: 1, email: 'a@x', name: 'A' }, { id: 2, email: 'b@x', name: 'B' }], tasks: [{ id: 5, ownerId: 2, title: 'Z', tags: [] }] }), { users: 2, tasks: 1, tags: 0 }); assert.deepStrictEqual(plain(db.prepare('SELECT owner_id, title, description, status, priority, due_date, version, created_at, updated_at, completed_at FROM tasks').all()), [{ owner_id: 2, title: 'Z', description: '', status: 'todo', priority: 'medium', due_date: null, version: 1, created_at: 0, updated_at: 0, completed_at: null }]); ${USABLE}`),
    ],
    hints: ['Wrap all inserts between `BEGIN` and `COMMIT`.', 'A duplicate tag on one task breaks the primary key; that is the failure to roll back.'],
    explanation: 'The same all-or-nothing shape as the migration runner, applied to data instead of schema. A half-seeded database makes tests fail in confusing ways, so one transaction around the whole seed is the safe default.',
    skills: ['sql-transactions'],
    reviewOf: ref(M, 'schema', 'migrate'),
  }),
]);

// ---------- Lesson 2: repository ----------

const repository = lesson('repository', 'The Task Repository', `
## One module owns the SQL

A **repository** is the only code that talks to the \`tasks\` and \`task_tags\` tables. Handlers call \`repo.get(id)\` and get a domain task back. They never see SQL, rows, or \`snake_case\`. This is the pattern from *Full-Stack CRUD Patterns*; here you build the real one for this project, with tags in their own table and versioned updates.

Four rules for this repository:

1. **Every query is parameterized.** Values go in \`?\` placeholders, never into the SQL string. That rules out SQL injection.
2. **Multi-table writes run in a transaction.** Inserting a task and its tags is one unit: either both land or neither does.
3. **Return domain objects.** Map rows with \`rowToTask\`, load tags with a second query, and sort them so results are stable.
4. **Updates check the version.** \`UPDATE ... WHERE id = ? AND version = ?\` only succeeds if nobody changed the task since you read it. If \`changes\` is 0, someone else won. This is **optimistic concurrency**.

### Worked example: insert with tags

\`\`\`js
function insertTask(db, task) {
  db.exec('BEGIN');
  try {
    const r = db.prepare(
      'INSERT INTO tasks(owner_id, title, created_at, updated_at) VALUES (?, ?, ?, ?)'
    ).run(task.ownerId, task.title, task.createdAt, task.updatedAt);
    const id = Number(r.lastInsertRowid);
    const addTag = db.prepare('INSERT INTO task_tags(task_id, tag) VALUES (?, ?)');
    for (const tag of task.tags) addTag.run(id, tag);
    db.exec('COMMIT');
    return id;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
\`\`\`

Line by line: \`BEGIN\` opens the transaction. \`run\` returns \`lastInsertRowid\`, the id SQLite assigned; \`Number(...)\` makes sure it is a plain number. One prepared statement is reused for every tag. If any tag insert fails (say, a duplicate), the \`catch\` rolls back the task row too, then rethrows so the caller knows.

### Common mistakes

- Pasting values into SQL text, like \`WHERE title = '\${title}'\`. A title containing a quote breaks the query or worse.
- Forgetting \`ROLLBACK\` in the error path, which leaves the connection stuck inside a transaction.
- Returning the task without its tags, or with tags in random order.
- Treating "0 rows changed" as success on an update.
`, [
  quiz({
    slug: 'quiz-repo-boundary',
    prompt: 'A handler needs the task with id 7. What should it receive from the repository?',
    options: [
      'A domain task object like `{ id: 7, ownerId, dueDate, tags: [...] }`, or `null` if it does not exist',
      'The raw SQLite row with `owner_id` and `due_date`, so callers see exactly what is stored',
      'A SQL string the handler can run itself, so it can add its own filters when needed',
      'An array of rows from tasks joined with task_tags, one row per tag, for the caller to merge into one task',
    ],
    answer: 0,
    hints: ['What should a handler have to know about the database?'],
    explanation: 'The repository hides storage details. Handlers work with the same domain objects the validator and the status rules use, so changing the schema never ripples into HTTP code.',
  }),
  outputEx({
    slug: 'output-group-tags',
    prompt: 'A repository loads tag rows for several tasks at once and groups them. Predict the output.',
    code: code`
      const rows = [
        { task_id: 2, tag: 'home' },
        { task_id: 1, tag: 'work' },
        { task_id: 2, tag: 'errand' },
      ];
      const byTask = new Map();
      for (const r of rows) {
        if (!byTask.has(r.task_id)) byTask.set(r.task_id, []);
        byTask.get(r.task_id).push(r.tag);
      }
      console.log(JSON.stringify([...byTask]));
      console.log(byTask.get(3) ?? []);
    `,
    hints: ['A Map remembers insertion order of its keys.'],
    explanation: 'Keys appear in first-seen order (2, then 1) and each task collects its tags in row order. A task with no tag rows is missing from the map, so the `?? []` fallback matters.',
  }),
  stepsEx({
    slug: 'worked-versioned-update',
    title: 'A versioned update',
    prompt: 'Goal: `updateTask(db, task, expectedVersion)` saves a task only if nobody else changed it since it was read.',
    steps: [
      { text: 'Recap: `applyPatch` (domain module) returns a new task with `version + 1`. The repository now has to save it. Naive version: `UPDATE tasks SET title = ?, ... WHERE id = ?`.',
        question: 'Ana and Ben both load version 3 and both save. What happens with the naive update?',
        options: ['The second save fails', 'The second save silently overwrites the first'], answer: 1 },
      { text: 'The last write wins and the first change is lost without anyone noticing. Fix: add the version you read to the WHERE clause: `WHERE id = ? AND version = ?` with `expectedVersion = 3`.',
        question: 'After Ana\'s save sets version to 4, how many rows does Ben\'s update (expecting 3) change?',
        options: ['1', '0'], answer: 1 },
      { text: 'Ben\'s update matches no row, so `changes` is 0. The repository returns `false` and the handler answers `409 Conflict`; Ben reloads and retries. Tags are replaced in the same transaction, but only when the update matched.',
        question: 'When should the tag rows be replaced?',
        options: ['Always, before the UPDATE', 'Only if the UPDATE changed one row'], answer: 1 },
      { text: 'Final shape:\n\n```js\ndb.exec(\'BEGIN\');\nconst r = db.prepare(\'UPDATE tasks SET title = ?, ..., version = ? WHERE id = ? AND version = ?\')\n  .run(task.title, ..., task.version, task.id, expectedVersion);\nif (r.changes === 1) { /* delete + reinsert tags */ }\ndb.exec(\'COMMIT\');\nreturn r.changes === 1;\n```' },
    ],
    hints: ['The WHERE clause can check more than the id.'],
    explanation: 'Putting the expected version in the WHERE clause makes the check and the write one atomic statement. A 0-row result is the conflict signal, and gating the tag rewrite on it keeps a losing writer from touching tags.',
    skills: ['sql-transactions', 'consistency'],
  }),
  codeEx({
    slug: 'insert-task',
    title: 'Insert a task with tags',
    prompt: 'Export `insertTask(db, task)`. Insert the task (all columns except `id`: owner_id, title, description, status, priority, due_date, version, created_at, updated_at, completed_at) and one `task_tags` row per tag, in **one transaction**. Return the new id as a number. On any error, roll back and rethrow.',
    starter: S('insertTask(db, task)'),
    solution: `export function insertTask(db, task) {
  db.exec('BEGIN');
  try {
    const r = db.prepare('INSERT INTO tasks(owner_id, title, description, status, priority, due_date, version, created_at, updated_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(task.ownerId, task.title, task.description, task.status, task.priority, task.dueDate, task.version, task.createdAt, task.updatedAt, task.completedAt);
    const id = Number(r.lastInsertRowid);
    const addTag = db.prepare('INSERT INTO task_tags(task_id, tag) VALUES (?, ?)');
    for (const tag of task.tags) addTag.run(id, tag);
    db.exec('COMMIT');
    return id;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('inserts row and tags', `${has('insertTask')} ${WITH_SCHEMA} ${TASK} const id = mod.insertTask(db, task({ id: undefined, priority: 'high', dueDate: '2026-12-01', tags: ['work', 'q4'] })); assert.equal(typeof id, 'number'); assert.deepStrictEqual(plain(db.prepare('SELECT owner_id, title, priority, due_date, version, created_at FROM tasks WHERE id = ?').get(id)), { owner_id: 1, title: 'Write report', priority: 'high', due_date: '2026-12-01', version: 1, created_at: 100 }); assert.deepStrictEqual(db.prepare('SELECT tag FROM task_tags WHERE task_id = ? ORDER BY tag').all(id).map((r) => r.tag), ['q4', 'work']);`),
      t('returns increasing ids', `${has('insertTask')} ${WITH_SCHEMA} ${TASK} const a = mod.insertTask(db, task()); const b = mod.insertTask(db, task({ ownerId: 2 })); assert.equal(b, a + 1);`),
      t('rolls back the task when a tag fails', `${has('insertTask')} ${WITH_SCHEMA} ${TASK} assert.throws(() => mod.insertTask(db, task({ tags: ['x', 'x'] }))); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 0); ${USABLE}`),
      t('parameterized: quotes are data', `${has('insertTask')} ${WITH_SCHEMA} ${TASK} const id = mod.insertTask(db, task({ title: "Bob's \\"big\\" task'); --" })); assert.equal(db.prepare('SELECT title FROM tasks WHERE id = ?').get(id).title, "Bob's \\"big\\" task'); --");`),
    ],
    hints: ['`run()` returns `{ changes, lastInsertRowid }`.', 'Prepare the tag insert once and reuse it in the loop.', 'BEGIN before the first insert; COMMIT after the last; ROLLBACK in catch.'],
    explanation: 'The transaction makes "task plus tags" one unit, so a bad tag cannot leave a tagless task behind. Placeholders keep quotes in titles as plain data. `Number(lastInsertRowid)` gives callers a normal number id to put in the `Location` header later.',
    skills: ['sql-transactions', 'injection-defense'],
  }),
  codeEx({
    slug: 'find-task',
    title: 'Find a task by id',
    prompt: 'Export `findTask(db, id)`. Return the domain task (fields `id, ownerId, title, description, status, priority, dueDate, tags, version, createdAt, updatedAt, completedAt`) with `tags` sorted alphabetically, or `null` when no task has that id.',
    starter: S('findTask(db, id)'),
    solution: `export function findTask(db, id) {
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!row) return null;
  const tags = db.prepare('SELECT tag FROM task_tags WHERE task_id = ? ORDER BY tag').all(id).map((r) => r.tag);
  return {
    id: row.id, ownerId: row.owner_id, title: row.title, description: row.description,
    status: row.status, priority: row.priority, dueDate: row.due_date, tags,
    version: row.version, createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at,
  };
}`,
    tests: [
      t('maps row and sorted tags', `${has('findTask')} ${WITH_SCHEMA} ${INS} ins(5, 1, 'Plan', { priority: 'low', dueDate: '2026-11-01', tags: ['zeta', 'alpha'] }); assert.deepStrictEqual(mod.findTask(db, 5), { id: 5, ownerId: 1, title: 'Plan', description: '', status: 'todo', priority: 'low', dueDate: '2026-11-01', tags: ['alpha', 'zeta'], version: 1, createdAt: 50, updatedAt: 50, completedAt: null });`),
      t('no tags gives []', `${has('findTask')} ${WITH_SCHEMA} ${INS} ins(1, 2, 'Solo'); assert.deepStrictEqual(mod.findTask(db, 1).tags, []); assert.equal(mod.findTask(db, 1).ownerId, 2);`),
      t('missing id gives null', `${has('findTask')} ${WITH_SCHEMA} assert.equal(mod.findTask(db, 404), null);`),
    ],
    hints: ['`get()` returns `undefined` when no row matches.', 'Load tags with a second parameterized query ordered by tag.'],
    explanation: 'Two simple queries (row, then tags) are clearer than a join that returns one row per tag. Sorting tags in SQL makes the output stable for clients and tests. Returning `null` for a missing id is what lets the handler answer 404.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-transaction',
    title: 'The transaction shape',
    prompt: 'Arrange the lines into `inTransaction(db, work)`, which runs `work()` inside a transaction and returns its result.',
    lines: [
      'function inTransaction(db, work) {',
      '  db.exec("BEGIN");',
      '  try {',
      '    const result = work();',
      '    db.exec("COMMIT");',
      '    return result;',
      '  } catch (err) {',
      '    db.exec("ROLLBACK");',
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ['    return null;'],
    hints: ['COMMIT only after the work succeeded. The error must still reach the caller.'],
    explanation: '`BEGIN` comes before `try` so a failing `BEGIN` is not followed by a `ROLLBACK` with no transaction open. On error the catch block rolls back and rethrows; returning `null` instead would hide the failure.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  codeEx({
    slug: 'delete-task',
    title: 'Delete a task',
    prompt: 'Export `deleteTask(db, id)`. Delete the task and return `true` if a row was deleted, `false` if none existed. Its tags must disappear too (the schema cascades; foreign keys are on).',
    starter: S('deleteTask(db, id)'),
    solution: "export function deleteTask(db, id) {\n  return db.prepare('DELETE FROM tasks WHERE id = ?').run(id).changes === 1;\n}",
    tests: [
      t('deletes and cascades tags', `${has('deleteTask')} ${WITH_SCHEMA} ${INS} ins(1, 1, 'A', { tags: ['x'] }); ins(2, 1, 'B', { tags: ['y'] }); assert.equal(mod.deleteTask(db, 1), true); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 1); assert.deepStrictEqual(db.prepare('SELECT tag FROM task_tags').all().map((r) => r.tag), ['y']);`),
      t('missing id returns false', `${has('deleteTask')} ${WITH_SCHEMA} assert.equal(mod.deleteTask(db, 9), false);`),
      t('deletes by task id only, twice is false', `${has('deleteTask')} ${WITH_SCHEMA} ${INS} ins(1, 2, 'A', { tags: ['x'] }); ins(2, 1, 'B', { tags: ['z'] }); assert.strictEqual(mod.deleteTask(db, 2), true); assert.strictEqual(mod.deleteTask(db, 2), false); assert.deepStrictEqual(db.prepare('SELECT id FROM tasks').all().map((r) => r.id), [1]); assert.deepStrictEqual(db.prepare('SELECT tag FROM task_tags').all().map((r) => r.tag), ['x']);`),
    ],
    hints: ['`run()` reports how many rows changed.', "`DELETE FROM tasks WHERE id = ?` is enough: with foreign keys on, `ON DELETE CASCADE` removes the tag rows. Compare `changes` with 1 to get a boolean."],
    explanation: '`changes` tells you whether the row existed, which the handler needs to choose between 204 and 404. The cascade in the schema removes the tags, so the repository stays a single statement.',
  }),
  spotEx({
    slug: 'spot-sql-injection',
    title: 'Search returns everything',
    prompt: 'Searching for the title `x\' OR \'1\'=\'1` returns every task in the database, including other users\' tasks. Click the line that causes it.',
    code: code`
      function findByTitle(db, ownerId, title) {
        const sql = "SELECT * FROM tasks WHERE owner_id = " + Number(ownerId) +
          " AND title = '" + title + "'";
        return db.prepare(sql).all();
      }`,
    bugLines: [3],
    hints: ['Which value comes straight from the user and goes into the SQL text?'],
    explanation: 'Line 3 pastes the user\'s title into the SQL string, so the quote ends the literal and `OR \'1\'=\'1\'` becomes part of the query. The owner id is forced to a number on line 2, so it is safe. Fix it with placeholders: `"... WHERE owner_id = ? AND title = ?"` and `.all(ownerId, title)`.',
    skills: ['injection-defense', 'debugging'],
  }),
  codeEx({
    slug: 'update-task',
    title: 'Versioned update',
    prompt: `Export \`updateTask(db, task, expectedVersion)\`. In one transaction:

- \`UPDATE tasks SET title, description, status, priority, due_date, version, updated_at, completed_at\` from \`task\`, \`WHERE id = task.id AND version = expectedVersion\`.
- If exactly one row changed, replace the task's tags: delete its \`task_tags\` rows and insert \`task.tags\`.
- Commit and return \`true\`; if no row matched, change nothing and return \`false\`.
- On error, roll back and rethrow.`,
    starter: S('updateTask(db, task, expectedVersion)'),
    solution: `export function updateTask(db, task, expectedVersion) {
  db.exec('BEGIN');
  try {
    const r = db.prepare('UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ?, version = ?, updated_at = ?, completed_at = ? WHERE id = ? AND version = ?')
      .run(task.title, task.description, task.status, task.priority, task.dueDate, task.version, task.updatedAt, task.completedAt, task.id, expectedVersion);
    if (r.changes === 1) {
      db.prepare('DELETE FROM task_tags WHERE task_id = ?').run(task.id);
      const add = db.prepare('INSERT INTO task_tags(task_id, tag) VALUES (?, ?)');
      for (const tag of task.tags) add.run(task.id, tag);
    }
    db.exec('COMMIT');
    return r.changes === 1;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('updates when version matches', `${has('updateTask')} ${WITH_SCHEMA} ${INS} ${TASK} ins(1, 1, 'Old', { tags: ['a'] }); const ok = mod.updateTask(db, task({ title: 'New', status: 'done', version: 2, updatedAt: 500, completedAt: 500, tags: ['b', 'c'] }), 1); assert.equal(ok, true); assert.deepStrictEqual(plain(db.prepare('SELECT title, status, version, updated_at, completed_at FROM tasks WHERE id = 1').get()), { title: 'New', status: 'done', version: 2, updated_at: 500, completed_at: 500 }); assert.deepStrictEqual(db.prepare('SELECT tag FROM task_tags WHERE task_id = 1 ORDER BY tag').all().map((r) => r.tag), ['b', 'c']);`),
      t('stale version changes nothing', `${has('updateTask')} ${WITH_SCHEMA} ${INS} ${TASK} ins(1, 1, 'Old', { tags: ['a'] }); db.exec('UPDATE tasks SET version = 3 WHERE id = 1'); const ok = mod.updateTask(db, task({ title: 'New', version: 3, tags: [] }), 2); assert.equal(ok, false); assert.equal(db.prepare('SELECT title FROM tasks WHERE id = 1').get().title, 'Old'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM task_tags').get().n, 1); ${USABLE}`),
      t('missing task returns false', `${has('updateTask')} ${WITH_SCHEMA} ${TASK} assert.equal(mod.updateTask(db, task({ id: 77, version: 2 }), 1), false); ${USABLE}`),
      t('bad data rolls back', `${has('updateTask')} ${WITH_SCHEMA} ${INS} ${TASK} ins(1, 1, 'Old', { tags: ['a'] }); assert.throws(() => mod.updateTask(db, task({ title: 'New', version: 2, tags: ['x', 'x'] }), 1)); assert.equal(db.prepare('SELECT title FROM tasks WHERE id = 1').get().title, 'Old'); assert.deepStrictEqual(db.prepare('SELECT tag FROM task_tags').all().map((r) => r.tag), ['a']); ${USABLE}`),
    ],
    hints: ['Put `AND version = ?` in the WHERE clause.', 'Check `changes` before touching tags.', 'A duplicate tag in the new list must undo the whole update.'],
    explanation: 'The version check and the write happen in one statement, so two writers cannot both succeed. Replacing tags only after a successful update, inside the same transaction, keeps a losing writer from changing anything and makes a bad tag list undo the row change too.',
    skills: ['sql-transactions', 'consistency'],
  }),
  matchEx({
    slug: 'match-sqlite-api',
    title: 'node:sqlite methods',
    prompt: 'Match each `node:sqlite` call with what it does.',
    pairs: [
      ['`db.exec(sql)`', 'Runs SQL text with no parameters or results'],
      ['`stmt.run(...params)`', 'Writes and reports changes and lastInsertRowid'],
      ['`stmt.get(...params)`', 'Returns the first row or undefined'],
      ['`stmt.all(...params)`', 'Returns every matching row as an array'],
      ['`db.prepare(sql)`', 'Compiles SQL with placeholders into a statement'],
    ],
    hints: ['Only one of these takes no parameters at all.'],
    explanation: '`exec` suits schema and `BEGIN`/`COMMIT`. Everything with user values goes through `prepare` plus `run`, `get`, or `all`, which bind the `?` placeholders safely.',
  }),
  codeEx({
    slug: 'task-repo',
    title: 'Challenge: the task repository',
    difficulty: 3,
    prompt: `Export \`makeTaskRepo(db, clock)\` returning an object with four methods. The full schema exists. \`clock.now()\` gives the current time.

- \`create(ownerId, input)\`: \`input\` is validated (\`title\`, optional \`description\`, \`priority\`, \`dueDate\`, \`tags\`). Insert a task with defaults (\`description ''\`, \`status 'todo'\`, \`priority 'medium'\`, \`dueDate null\`, \`version 1\`, \`createdAt = updatedAt = now\`, \`completedAt null\`) and its tags, in one transaction. Return the stored task (as \`get\` would).
- \`get(id)\`: the domain task with tags sorted alphabetically, or \`null\`.
- \`update(id, changes, expectedVersion)\`: \`changes\` may contain \`title\`, \`description\`, \`status\`, \`priority\`, \`dueDate\`, \`completedAt\`, \`tags\`. If the task does not exist return \`{ ok: false, reason: 'not_found' }\`. If its version is not \`expectedVersion\` return \`{ ok: false, reason: 'conflict' }\`. Otherwise apply the changes, set \`version\` + 1 and \`updatedAt = now\`, replace tags if given, and return \`{ ok: true, task }\`.
- \`remove(id)\`: \`true\` if deleted, else \`false\`.`,
    starter: S('makeTaskRepo(db, clock)'),
    solution: `const toTask = (row, tags) => ({
  id: row.id, ownerId: row.owner_id, title: row.title, description: row.description,
  status: row.status, priority: row.priority, dueDate: row.due_date, tags,
  version: row.version, createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at,
});
function tx(db, work) {
  db.exec('BEGIN');
  try { const r = work(); db.exec('COMMIT'); return r; } catch (err) { db.exec('ROLLBACK'); throw err; }
}
export function makeTaskRepo(db, clock) {
  const setTags = (id, tags) => {
    db.prepare('DELETE FROM task_tags WHERE task_id = ?').run(id);
    const add = db.prepare('INSERT INTO task_tags(task_id, tag) VALUES (?, ?)');
    for (const tag of tags) add.run(id, tag);
  };
  const repo = {
    get(id) {
      const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
      if (!row) return null;
      return toTask(row, db.prepare('SELECT tag FROM task_tags WHERE task_id = ? ORDER BY tag').all(id).map((r) => r.tag));
    },
    create(ownerId, input) {
      const now = clock.now();
      const id = tx(db, () => {
        const r = db.prepare('INSERT INTO tasks(owner_id, title, description, priority, due_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(ownerId, input.title, input.description ?? '', input.priority ?? 'medium', input.dueDate ?? null, now, now);
        const newId = Number(r.lastInsertRowid);
        setTags(newId, input.tags ?? []);
        return newId;
      });
      return repo.get(id);
    },
    update(id, changes, expectedVersion) {
      const current = repo.get(id);
      if (!current) return { ok: false, reason: 'not_found' };
      if (current.version !== expectedVersion) return { ok: false, reason: 'conflict' };
      const next = { ...current, ...changes, version: current.version + 1, updatedAt: clock.now() };
      const ok = tx(db, () => {
        const r = db.prepare('UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ?, completed_at = ?, version = ?, updated_at = ? WHERE id = ? AND version = ?')
          .run(next.title, next.description, next.status, next.priority, next.dueDate, next.completedAt, next.version, next.updatedAt, id, expectedVersion);
        if (r.changes === 1 && changes.tags) setTags(id, changes.tags);
        return r.changes === 1;
      });
      if (!ok) return { ok: false, reason: 'conflict' };
      return { ok: true, task: repo.get(id) };
    },
    remove(id) {
      return db.prepare('DELETE FROM tasks WHERE id = ?').run(id).changes === 1;
    },
  };
  return repo;
}`,
    tests: [
      t('create applies defaults and returns the stored task', `${has('makeTaskRepo')} ${WITH_SCHEMA} ${CLOCK} const repo = mod.makeTaskRepo(db, makeClock(1000)); const created = repo.create(2, { title: 'Plan', tags: ['work', 'a'] }); assert.deepStrictEqual(created, { id: created.id, ownerId: 2, title: 'Plan', description: '', status: 'todo', priority: 'medium', dueDate: null, tags: ['a', 'work'], version: 1, createdAt: 1000, updatedAt: 1000, completedAt: null }); assert.deepStrictEqual(repo.get(created.id), created);`),
      t('get missing is null; remove reports', `${has('makeTaskRepo')} ${WITH_SCHEMA} ${CLOCK} const repo = mod.makeTaskRepo(db, makeClock()); assert.equal(repo.get(5), null); const c = repo.create(1, { title: 'A' }); assert.equal(repo.remove(c.id), true); assert.equal(repo.remove(c.id), false);`),
      t('update applies changes and bumps version', `${has('makeTaskRepo')} ${WITH_SCHEMA} ${CLOCK} const clock = makeClock(10); const repo = mod.makeTaskRepo(db, clock); const c = repo.create(1, { title: 'A', tags: ['x'] }); clock.advance(5); const r = repo.update(c.id, { status: 'done', completedAt: 15, tags: ['y'] }, 1); assert.equal(r.ok, true); assert.equal(r.task.status, 'done'); assert.equal(r.task.version, 2); assert.equal(r.task.updatedAt, 15); assert.equal(r.task.completedAt, 15); assert.deepStrictEqual(r.task.tags, ['y']); assert.equal(r.task.title, 'A');`),
      t('update without tags keeps tags', `${has('makeTaskRepo')} ${WITH_SCHEMA} ${CLOCK} const repo = mod.makeTaskRepo(db, makeClock()); const c = repo.create(1, { title: 'A', tags: ['x'] }); assert.deepStrictEqual(repo.update(c.id, { title: 'B' }, 1).task.tags, ['x']);`),
      t('not_found and conflict', `${has('makeTaskRepo')} ${WITH_SCHEMA} ${CLOCK} const repo = mod.makeTaskRepo(db, makeClock()); assert.deepStrictEqual(repo.update(99, { title: 'x' }, 1), { ok: false, reason: 'not_found' }); const c = repo.create(1, { title: 'A' }); repo.update(c.id, { title: 'B' }, 1); assert.deepStrictEqual(repo.update(c.id, { title: 'C' }, 1), { ok: false, reason: 'conflict' }); assert.equal(repo.get(c.id).title, 'B');`),
      t('create rolls back on bad tags', `${has('makeTaskRepo')} ${WITH_SCHEMA} ${CLOCK} const repo = mod.makeTaskRepo(db, makeClock()); assert.throws(() => repo.create(1, { title: 'A', tags: ['x', 'x'] })); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 0); ${USABLE}`),
    ],
    hints: ['Write a small `tx(db, work)` helper and a row mapper first.', '`create` can insert, then return `get(newId)`, so both paths share one mapping.', 'In `update`, read the current task to tell `not_found` from `conflict`, but still keep `AND version = ?` in the UPDATE.'],
    explanation: 'The repository combines everything in this module: parameterized queries, a transaction helper, one row mapper, tags in their own table, and versioned updates. Reading first gives precise error reasons, while the version check inside the UPDATE still guards against a writer sneaking in between the read and the write. Handlers in the next module depend only on these four methods.',
    skills: ['sql-transactions', 'consistency'],
  }),
  codeEx({
    slug: 'user-repo',
    title: 'The user repository',
    prompt: `Export \`makeUserRepo(db)\` for the \`users\` table (\`id\`, \`email UNIQUE\`, \`name\`) with:

- \`create({ email, name })\`: insert and return \`{ ok: true, user: { id, email, name } }\`. If the email is already taken, return \`{ ok: false, reason: 'email_taken' }\` (catch the UNIQUE constraint error; do not check first with a SELECT).
- \`findByEmail(email)\`: the user object or \`null\`.
- \`get(id)\`: the user object or \`null\`.`,
    starter: S('makeUserRepo(db)'),
    solution: `export function makeUserRepo(db) {
  const toUser = (row) => (row ? { id: row.id, email: row.email, name: row.name } : null);
  return {
    create({ email, name }) {
      try {
        const r = db.prepare('INSERT INTO users(email, name) VALUES (?, ?)').run(email, name);
        return { ok: true, user: { id: Number(r.lastInsertRowid), email, name } };
      } catch (err) {
        if (/UNIQUE/.test(String(err.message))) return { ok: false, reason: 'email_taken' };
        throw err;
      }
    },
    findByEmail(email) {
      return toUser(db.prepare('SELECT * FROM users WHERE email = ?').get(email));
    },
    get(id) {
      return toUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
    },
  };
}`,
    tests: [
      t('create and find', `${has('makeUserRepo')} ${WITH_SCHEMA} const repo = mod.makeUserRepo(db); const r = repo.create({ email: 'cy@x.com', name: 'Cy' }); assert.deepStrictEqual(r, { ok: true, user: { id: 3, email: 'cy@x.com', name: 'Cy' } }); assert.deepStrictEqual(repo.findByEmail('cy@x.com'), { id: 3, email: 'cy@x.com', name: 'Cy' }); assert.deepStrictEqual(repo.get(1), { id: 1, email: 'ana@x.com', name: 'Ana' });`),
      t('missing gives null', `${has('makeUserRepo')} ${WITH_SCHEMA} const repo = mod.makeUserRepo(db); assert.equal(repo.findByEmail('no@x.com'), null); assert.equal(repo.get(9), null);`),
      t('duplicate email', `${has('makeUserRepo')} ${WITH_SCHEMA} const repo = mod.makeUserRepo(db); assert.deepStrictEqual(repo.create({ email: 'ana@x.com', name: 'Other' }), { ok: false, reason: 'email_taken' }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 2);`),
      t('other errors still throw', `${has('makeUserRepo')} ${WITH_SCHEMA} const repo = mod.makeUserRepo(db); assert.throws(() => repo.create({ email: 'z@x.com', name: null }));`),
    ],
    hints: ['Let the UNIQUE constraint decide; inspect the error message in a catch.', 'Rethrow errors that are not about uniqueness.'],
    explanation: 'Checking with a SELECT before inserting has a race: two signups can both see "free" and both insert. Letting the constraint decide and translating its error into a domain reason is atomic. Rethrowing other errors (like the NOT NULL failure) keeps real bugs visible.',
    skills: ['error-handling', 'schema-design'],
    reviewOf: ref(M, 'repository', 'task-repo'),
  }),
]);

export default module_(M, 'SQLite Schema & Repository', [schema, repository]);
