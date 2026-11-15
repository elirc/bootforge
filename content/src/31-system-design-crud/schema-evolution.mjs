import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, S, DB, withSchema, USABLE } from './_crud.mjs';

const M = 'schema-evolution';

// FNV-1a 32-bit reference (computes expected values at build time).
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}
const bucketRef = (flagKey, userId) => fnv1a(flagKey + ':' + userId) % 100;

// ---------- Lesson 1: expand/contract ----------

const PLAN_STEP_RULES = code`
  - \`{ op: 'addColumn', column, notNull, hasDefault }\`: unsafe if \`notNull\` and not \`hasDefault\` (old code's INSERTs omit the column);
  - \`{ op: 'dropColumn', column }\` and \`{ op: 'renameColumn', from, to }\`: unsafe if live code reads or writes the column;
  - \`{ op: 'addNotNull', column }\`: unsafe unless live code writes the column;
`;

const expandContract = lesson(
  'expand-contract',
  'Expand/contract migrations and safe plans',
  `
## What you already know

- **Engineering Practice** (schema migrations): ordered migration files, a ledger table, and running each migration in a transaction so a failure leaves nothing half-applied.
- **SQL & Data Modeling**: \`ALTER TABLE\`, \`NOT NULL\`, defaults.
- **System Design Fundamentals**: rolling deploys behind a load balancer, where old and new app servers run **at the same time** for minutes.

## The deploy window

With one server you could stop the app, migrate and start the new code. With several servers and no downtime, every schema change must work with **both** the code that is running now and the code you are about to deploy. That rules out a one-step rename: the moment \`name\` becomes \`full_name\`, every old server still selecting \`name\` starts throwing.

## Expand, migrate, contract

The fix is to split one breaking change into several compatible ones:

1. **Expand**: add the new thing (nullable column, new table, new non-unique index). Old code ignores it.
2. **Dual-write**: deploy code that writes both old and new columns (and still reads the old one).
3. **Backfill**: copy existing rows into the new column in batches (next lesson).
4. **Switch reads**: deploy code that reads the new column (falling back to the old one if needed).
5. **Stop writing the old column**: deploy code that only uses the new column.
6. **Contract**: drop the old column once no running code touches it.

Each step is a separate deploy or migration, and between any two steps every running version of the code works with the schema. Rules of thumb for a single step while old code is live:

- adding a nullable column or a table is safe;
- adding a \`NOT NULL\` column is safe only with a default (old INSERTs omit it);
- dropping or renaming a column is safe only when no live code reads or writes it;
- tightening a column to \`NOT NULL\` is safe only when live code always writes it;
- a **non-unique index** is code-compatible (no query changes its result), but building it is not free. A plain \`CREATE INDEX\` in Postgres blocks writes to the table for the whole build, which on a large table is an outage. Use \`CREATE INDEX CONCURRENTLY\` (slower, cannot run inside a transaction, and leaves an invalid index to drop and retry if it fails). Other databases have their own online options;
- a **unique index** is a constraint change, not just an index: the build fails if duplicates exist, and once it exists old code's INSERTs that create duplicates start failing. Clean the data and make sure live code cannot write duplicates first, then build it concurrently.

### Worked example: is this step safe?

\`\`\`js
function isStepSafe(step, live) {           // live = { reads: [...], writes: [...] }
  const used = (c) => live.reads.includes(c) || live.writes.includes(c);
  switch (step.op) {
    case 'addColumn':   return !(step.notNull && !step.hasDefault);
    case 'dropColumn':  return !used(step.column);
    case 'renameColumn':return !used(step.from);
    case 'addNotNull':  return live.writes.includes(step.column);
    case 'addIndex':    return step.concurrently === true && !step.unique;
    default:            return false;      // unknown operations are not presumed safe
  }
}
\`\`\`

Each case asks one question: "would the code that is running right now break, or stall?" A \`NOT NULL\` column without a default breaks old INSERTs; a drop or rename breaks any query that names the column; \`addNotNull\` breaks old INSERTs that never set the column. An index never changes what a query returns, but a non-concurrent build blocks writes and a unique index adds a rule old writes can break, so only a concurrent, non-unique build passes this check; a unique index needs its own plan (clean up, then build). Unknown operations default to unsafe, the same deny-by-default instinct as authorization.

### Common mistakes

- Renaming a column in one migration during a rolling deploy.
- Adding \`NOT NULL\` without a default "because the new code always sets it" (the old code does not).
- Dropping the old column in the same release that stops reading it, before every server has the new code (and before you are sure you will not roll back).
- Migrations that fail when re-run because they assume the column does not exist yet.
`,
  [
    quiz({
      slug: 'quiz-rename-breaks',
      prompt: 'During a rolling deploy, a migration runs ALTER TABLE users RENAME COLUMN name TO full_name. Half the servers still run the old code. What happens?',
      options: [
        'Old servers fail on every query that mentions name until they are replaced, so the deploy errors and a rollback breaks',
        'Nothing; the database keeps the old column name as an alias, so old and new servers both keep working during the deploy',
        'The new servers fail instead',
        'The rename waits until all servers are updated',
      ],
      answer: 0,
      hints: ['What does SELECT name FROM users return after the rename?'],
      skills: ['system-design'],
      explanation:
        'A rename is a drop plus an add from the old code\'s point of view. Expand/contract replaces it with add new column, dual-write, backfill, switch reads, stop old writes, drop old column.',
    }),
    quiz({
      slug: 'quiz-expand-order',
      prompt: 'What is the correct order to replace column name with full_name without downtime?',
      options: [
        'Add full_name, dual-write, backfill, read full_name, stop writing name, drop name',
        'Drop name, add full_name, backfill, deploy',
        'Add full_name, drop name right away, deploy the code that uses full_name, then backfill',
        'Deploy code that reads full_name, then add the column',
      ],
      answer: 0,
      hints: ['Every step must work with the code running before and after it.'],
      skills: ['system-design'],
      explanation:
        'Expanding first means old code is unaffected; dual-writing before the backfill means new rows are never missed; switching reads after the backfill means readers never see empty values; dropping last means nothing still uses the old column.',
    }),
    quiz({
      slug: 'quiz-add-not-null',
      prompt: 'Which migration is safe to run while the previous app version (which knows nothing about plan) is still serving traffic?',
      options: [
        "ALTER TABLE accounts ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'",
        'ALTER TABLE accounts ADD COLUMN plan TEXT NOT NULL',
        'ALTER TABLE accounts DROP COLUMN legacy_plan (the old version reads legacy_plan)',
        'ALTER TABLE accounts RENAME COLUMN legacy_plan TO plan',
      ],
      answer: 0,
      hints: ['Old INSERTs do not mention plan at all.'],
      skills: ['schema-design'],
      explanation:
        'With a default, old INSERTs that omit plan still succeed. Without one, every old INSERT fails the NOT NULL check (and SQLite refuses to add such a column to a non-empty table at all). Dropping or renaming a column the old code reads breaks it immediately.',
    }),
    quiz({
      slug: 'quiz-drop-when',
      prompt: 'Release 41 stopped reading and writing the old column. When is it reasonable to drop it?',
      options: [
        'After release 41 is fully rolled out everywhere (workers and cron jobs too) and you will not roll back to release 40',
        'In the same migration that ships with release 41, so the schema and the code that stops using the column change together',
        'Before release 41, to force the new code path',
        'Never; old columns must be kept forever',
      ],
      answer: 0,
      hints: ['What would happen if you rolled back to release 40 after the drop?'],
      skills: ['system-design', 'reliability'],
      explanation:
        'The contract step is the only irreversible one, so it waits until nothing (servers, background workers, reports) uses the column and rollback is off the table. Many teams wait a full release cycle.',
    }),
    outputEx({
      slug: 'output-compat-table',
      prompt: 'Predict exactly what this prints.',
      code: code`
        const schemas = [
          { name: 'before', cols: ['name'] },
          { name: 'expanded', cols: ['name', 'full_name'] },
          { name: 'contracted', cols: ['full_name'] },
        ];
        const versions = { v1: ['name'], v2: ['name', 'full_name'], v3: ['full_name'] };
        for (const s of schemas) {
          const ok = Object.entries(versions).filter(([, uses]) => uses.every((c) => s.cols.includes(c))).map(([v]) => v);
          console.log(s.name + ':', ok.join(',') || 'none');
        }
      `,
      difficulty: 2,
      hints: ['A version works if every column it uses exists.'],
      skills: ['system-design'],
      explanation:
        'Only the expanded schema works with all three versions, which is why every deploy happens while the schema is expanded. Before expansion only v1 works; after contraction only v3 does, so v1 and v2 must be gone first.',
    }),
    fnEx({
      slug: 'plan-rename',
      title: 'Turn a rename into expand/contract steps',
      prompt: code`
        Export \`planRename(table, from, to)\` returning the six steps of a zero-downtime column rename (\`null\` if any identifier does not match \`/^[a-z_][a-z0-9_]*$/\` or \`from === to\`):
        \`\`\`js
        [
          { phase: 'expand',   sql: 'ALTER TABLE <table> ADD COLUMN <to>' },
          { phase: 'deploy',   code: 'write <from> and <to>' },
          { phase: 'backfill', sql: 'UPDATE <table> SET <to> = <from> WHERE <to> IS NULL' },
          { phase: 'deploy',   code: 'read <to>' },
          { phase: 'deploy',   code: 'write <to> only' },
          { phase: 'contract', sql: 'ALTER TABLE <table> DROP COLUMN <from>' },
        ]
        \`\`\`
      `,
      fn: 'planRename',
      cases: [
        {
          args: ['users', 'name', 'full_name'],
          expect: [
            { phase: 'expand', sql: 'ALTER TABLE users ADD COLUMN full_name' },
            { phase: 'deploy', code: 'write name and full_name' },
            { phase: 'backfill', sql: 'UPDATE users SET full_name = name WHERE full_name IS NULL' },
            { phase: 'deploy', code: 'read full_name' },
            { phase: 'deploy', code: 'write full_name only' },
            { phase: 'contract', sql: 'ALTER TABLE users DROP COLUMN name' },
          ],
        },
        { args: ['orders', 'amt', 'amount_cents'], expect: [
          { phase: 'expand', sql: 'ALTER TABLE orders ADD COLUMN amount_cents' },
          { phase: 'deploy', code: 'write amt and amount_cents' },
          { phase: 'backfill', sql: 'UPDATE orders SET amount_cents = amt WHERE amount_cents IS NULL' },
          { phase: 'deploy', code: 'read amount_cents' },
          { phase: 'deploy', code: 'write amount_cents only' },
          { phase: 'contract', sql: 'ALTER TABLE orders DROP COLUMN amt' },
        ] },
        { args: ['users', 'name', 'name'], expect: null },
        { args: ['users; DROP TABLE x', 'a', 'b'], expect: null },
        { args: ['users', 'Name', 'b'], expect: null },
      ],
      starter: S('planRename(table, from, to)'),
      solution: code`
        export function planRename(table, from, to) {
          const ok = (s) => typeof s === 'string' && /^[a-z_][a-z0-9_]*$/.test(s);
          if (!ok(table) || !ok(from) || !ok(to) || from === to) return null;
          return [
            { phase: 'expand', sql: 'ALTER TABLE ' + table + ' ADD COLUMN ' + to },
            { phase: 'deploy', code: 'write ' + from + ' and ' + to },
            { phase: 'backfill', sql: 'UPDATE ' + table + ' SET ' + to + ' = ' + from + ' WHERE ' + to + ' IS NULL' },
            { phase: 'deploy', code: 'read ' + to },
            { phase: 'deploy', code: 'write ' + to + ' only' },
            { phase: 'contract', sql: 'ALTER TABLE ' + table + ' DROP COLUMN ' + from },
          ];
        }
      `,
      hints: ['Validate all three identifiers first.', 'Build the six objects with string concatenation.'],
      skills: ['schema-design'],
      explanation:
        'Writing the plan down as data makes it reviewable and automatable: a tool can run the SQL phases and pause for the deploy phases. Validating identifiers matters because DDL cannot use bound parameters.',
    }),
    fnEx({
      slug: 'step-safe',
      title: 'Is this migration step safe while old code is live?',
      reviewOf: ref(M, 'expand-contract', 'validate-plan'),
      prompt:
        'Export `isStepSafe(step, live)` where `live` is `{ reads: [...], writes: [...] }`, the columns used by the code currently running. Return `true` or `false`:\n' +
        PLAN_STEP_RULES +
        "- `{ op: 'addIndex', column, concurrently, unique }`: safe only when `concurrently` is `true` and the index is not `unique`. A plain build blocks writes on a large Postgres table, and a unique index is a constraint change that old writes can violate;\n- `{ op: 'createTable' }` is safe;\n- any other op is unsafe.",
      fn: 'isStepSafe',
      cases: (() => {
        const live = { reads: ['id', 'name', 'email'], writes: ['name', 'email'] };
        return [
          { args: [{ op: 'addColumn', column: 'plan', notNull: true, hasDefault: true }, live], expect: true },
          { args: [{ op: 'addColumn', column: 'plan', notNull: true, hasDefault: false }, live], expect: false },
          { args: [{ op: 'addColumn', column: 'bio', notNull: false, hasDefault: false }, live], expect: true },
          { args: [{ op: 'dropColumn', column: 'name' }, live], expect: false },
          { args: [{ op: 'dropColumn', column: 'legacy' }, live], expect: true },
          { args: [{ op: 'dropColumn', column: 'id' }, live], expect: false },
          { args: [{ op: 'renameColumn', from: 'email', to: 'mail' }, live], expect: false },
          { args: [{ op: 'renameColumn', from: 'nick', to: 'handle' }, live], expect: true },
          { args: [{ op: 'addNotNull', column: 'email' }, live], expect: true },
          { args: [{ op: 'addNotNull', column: 'id' }, live], expect: false },
          { args: [{ op: 'addIndex', column: 'email', concurrently: true }, live], expect: true },
          { args: [{ op: 'addIndex', column: 'email' }, live], expect: false },
          { args: [{ op: 'addIndex', column: 'email', concurrently: false }, live], expect: false },
          { args: [{ op: 'addIndex', column: 'email', concurrently: true, unique: true }, live], expect: false },
          { args: [{ op: 'createTable', table: 'teams' }, live], expect: true },
          { args: [{ op: 'truncate' }, live], expect: false },
        ];
      })(),
      starter: S('isStepSafe(step, live)'),
      solution: code`
        export function isStepSafe(step, live) {
          const used = (c) => live.reads.includes(c) || live.writes.includes(c);
          switch (step.op) {
            case 'addColumn': return !(step.notNull && !step.hasDefault);
            case 'dropColumn': return !used(step.column);
            case 'renameColumn': return !used(step.from);
            case 'addNotNull': return live.writes.includes(step.column);
            case 'addIndex': return step.concurrently === true && !step.unique;
            case 'createTable': return true;
            default: return false;
          }
        }
      `,
      hints: ['One switch on step.op.', 'A helper used(c) checks reads and writes.'],
      skills: ['schema-design', 'system-design'],
      explanation:
        'These rules catch most migration outages. Note addNotNull on id: the code reads id but never writes it (the database assigns it), so a naive "is it used?" check would be wrong; the question is whether old INSERTs provide a value. The index cases are the other classic trap: an index changes no query result, so it looks harmless, but a plain CREATE INDEX on a big Postgres table blocks writes until the build finishes, and a unique index is a new constraint that fails on existing duplicates and rejects old code\'s duplicate INSERTs.',
    }),
    codeEx({
      slug: 'run-migrations',
      title: 'A migration runner with a ledger',
      prompt:
        "As in Engineering Practice, migrations are `[{ id, up }]` where `up` is SQL. Export `migrate(db, migrations)`:\n" +
        '- create `schema_migrations(id INTEGER PRIMARY KEY)` if it does not exist;\n' +
        '- apply the migrations whose id is not in the ledger, in ascending id order (the input may be unordered), each in its own transaction together with its ledger row;\n' +
        "- if one fails, roll it back and throw `Error('migration <id> failed: <original message>')`; earlier migrations stay applied;\n" +
        '- return the ids applied by this call.',
      starter: S('migrate(db, migrations)'),
      solution: code`
        export function migrate(db, migrations) {
          db.exec('CREATE TABLE IF NOT EXISTS schema_migrations(id INTEGER PRIMARY KEY)');
          const done = new Set(db.prepare('SELECT id FROM schema_migrations').all().map((r) => r.id));
          const applied = [];
          for (const m of [...migrations].sort((a, b) => a.id - b.id)) {
            if (done.has(m.id)) continue;
            db.exec('BEGIN');
            try {
              db.exec(m.up);
              db.prepare('INSERT INTO schema_migrations(id) VALUES (?)').run(m.id);
              db.exec('COMMIT');
              applied.push(m.id);
            } catch (err) {
              db.exec('ROLLBACK');
              throw new Error('migration ' + m.id + ' failed: ' + err.message);
            }
          }
          return applied;
        }
      `,
      tests: [
        t('applies pending migrations in order', `${DB} assert.equal(typeof mod.migrate, 'function', 'export migrate');
          const ms = [
            { id: 2, up: 'ALTER TABLE users ADD COLUMN full_name TEXT' },
            { id: 1, up: 'CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT)' },
          ];
          assert.deepStrictEqual(mod.migrate(db, ms), [1, 2]);
          assert.deepStrictEqual(mod.migrate(db, ms), [], 're-running is a no-op');
          ms.push({ id: 3, up: 'CREATE INDEX users_full_name ON users(full_name)' });
          assert.deepStrictEqual(mod.migrate(db, ms), [3]);
          assert.deepStrictEqual(db.prepare('SELECT id FROM schema_migrations ORDER BY id').all().map((r) => r.id), [1, 2, 3]);`),
        t('a failing migration leaves no trace', `${DB}
          const ms = [
            { id: 1, up: 'CREATE TABLE users(id INTEGER PRIMARY KEY)' },
            { id: 2, up: 'CREATE TABLE teams(id INTEGER PRIMARY KEY); INSERT INTO nowhere VALUES (1)' },
            { id: 3, up: 'CREATE TABLE never(id INTEGER)' },
          ];
          assert.throws(() => mod.migrate(db, ms), /migration 2 failed: .*nowhere/);
          ${USABLE}
          assert.deepStrictEqual(db.prepare('SELECT id FROM schema_migrations').all().map((r) => r.id), [1]);
          assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('teams', 'never')").get().n, 0);
          ms[1].up = 'CREATE TABLE teams(id INTEGER PRIMARY KEY)';
          assert.deepStrictEqual(mod.migrate(db, ms), [2, 3], 'retry after the fix');`),
        t("ids are ordered as numbers", `${DB} const ms = [{ id: 10, up: 'ALTER TABLE t9 ADD COLUMN extra TEXT' }, { id: 9, up: 'CREATE TABLE t9(id INTEGER)' }, { id: 2, up: 'CREATE TABLE t2(id INTEGER)' }]; assert.deepStrictEqual(mod.migrate(db, ms), [2, 9, 10], 'numeric order, not string order'); assert.deepStrictEqual(mod.migrate(db, [{ id: 1, up: 'CREATE TABLE late(id INTEGER)' }]), [1], 'a missing lower id still runs'); assert.deepStrictEqual(mod.migrate(db, []), []);`),
      ],
      hints: ['Read the applied ids into a Set first.', 'Sort a copy of the migrations by id.', 'Wrap each migration and its ledger insert in BEGIN/COMMIT.'],
      skills: ['schema-design', 'sql-transactions'],
      explanation:
        'The ledger makes the runner idempotent, and per-migration transactions mean a failure stops at a clean boundary. SQLite\'s DDL is transactional, so even the CREATE TABLE inside the failed migration rolls back; MySQL, for example, commits DDL implicitly, which is one more reason to keep each migration small.',
    }),
    codeEx({
      slug: 'ensure-column',
      title: 'Re-runnable expand steps',
      prompt:
        'Expand steps should be safe to run twice (a deploy may be retried). Export `ensureColumn(db, table, column, type)`:\n' +
        "- throw `Error('bad identifier')` unless `table` and `column` match `/^[a-z_][a-z0-9_]*$/`, and `Error('bad type')` unless `type` is `TEXT`, `INTEGER` or `REAL`;\n" +
        "- look up existing columns with `SELECT name FROM pragma_table_info(?)`; throw `Error('no such table')` if there are none;\n" +
        '- add the column (nullable, no default) only if it is missing. Return `true` if it was added, `false` if it already existed.',
      starter: S('ensureColumn(db, table, column, type)'),
      solution: code`
        export function ensureColumn(db, table, column, type) {
          const ident = /^[a-z_][a-z0-9_]*$/;
          if (!ident.test(table) || !ident.test(column)) throw new Error('bad identifier');
          if (!['TEXT', 'INTEGER', 'REAL'].includes(type)) throw new Error('bad type');
          const cols = db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map((r) => r.name);
          if (cols.length === 0) throw new Error('no such table');
          if (cols.includes(column)) return false;
          db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + column + ' ' + type);
          return true;
        }
      `,
      tests: [
        t('adds once', `${withSchema("CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT); INSERT INTO users VALUES (1, 'Ana')")} assert.equal(typeof mod.ensureColumn, 'function', 'export ensureColumn');
          assert.equal(mod.ensureColumn(db, 'users', 'full_name', 'TEXT'), true);
          assert.equal(mod.ensureColumn(db, 'users', 'full_name', 'TEXT'), false);
          assert.equal(mod.ensureColumn(db, 'users', 'name', 'TEXT'), false);
          assert.deepStrictEqual(plain(db.prepare('SELECT id, name, full_name FROM users').all()), [{ id: 1, name: 'Ana', full_name: null }]);
          assert.equal(mod.ensureColumn(db, 'users', 'score', 'REAL'), true);`),
        t('validates input', `${withSchema('CREATE TABLE users(id INTEGER PRIMARY KEY)')}
          assert.throws(() => mod.ensureColumn(db, 'users; DROP TABLE users', 'x', 'TEXT'), /bad identifier/);
          assert.throws(() => mod.ensureColumn(db, 'users', 'x y', 'TEXT'), /bad identifier/);
          assert.throws(() => mod.ensureColumn(db, 'users', 'x', 'TEXT NOT NULL'), /bad type/);
          assert.throws(() => mod.ensureColumn(db, 'ghosts', 'x', 'TEXT'), /no such table/);
          assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'users'").get().n, 1);`),
        t("nullable INTEGER columns and strict identifier rules", `${withSchema("CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT); INSERT INTO users VALUES (1, 'Ana')")} assert.equal(mod.ensureColumn(db, 'users', 'age', 'INTEGER'), true); assert.equal(db.prepare('SELECT age FROM users WHERE id = 1').get().age, null); db.exec('INSERT INTO users(id) VALUES (2)'); assert.throws(() => mod.ensureColumn(db, 'Users', 'x', 'TEXT'), /bad identifier/); assert.throws(() => mod.ensureColumn(db, 'users', '1x', 'TEXT'), /bad identifier/); assert.throws(() => mod.ensureColumn(db, 'users', 'x', 'text'), /bad type/);`),
      ],
      hints: ['pragma_table_info(?) is a table-valued function, so the table name can be bound.', 'DDL cannot bind identifiers: validate them with the regex before concatenating.'],
      skills: ['schema-design', 'injection-defense'],
      explanation:
        'Idempotent expand steps turn "the deploy died halfway, can we re-run it?" into a non-event. Restricting the type to a whitelist also blocks sneaking NOT NULL (unsafe while old code is live) into a step that is supposed to be additive.',
    }),
    codeEx({
      slug: 'dual-write',
      title: 'Dual-write and dual-read phases',
      prompt:
        'The tests create `users(id INTEGER PRIMARY KEY, name TEXT, full_name TEXT)`: mid-migration from `name` to `full_name`. Export:\n' +
        "- `saveUser(db, phase, { id, fullName })`: an upsert by id that writes `name` only in phase `'old'`, **both** columns in `'dual'`, and `full_name` only in `'new'` (leave the other column untouched on update);\n" +
        "- `readUser(db, phase, id)` → `{ id, fullName }` or `null`: phase `'old'` reads `name`, `'dual'` reads `full_name` falling back to `name` when it is NULL, `'new'` reads `full_name`;\n" +
        "- both throw `Error('unknown phase')` for any other phase.",
      starter: S('saveUser(db, phase, { id, fullName })') + '\n' + S('readUser(db, phase, id)'),
      solution: code`
        const PHASES = ['old', 'dual', 'new'];
        export function saveUser(db, phase, { id, fullName }) {
          if (!PHASES.includes(phase)) throw new Error('unknown phase');
          if (phase === 'old') db.prepare('INSERT INTO users(id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name').run(id, fullName);
          if (phase === 'dual') db.prepare('INSERT INTO users(id, name, full_name) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, full_name = excluded.full_name').run(id, fullName, fullName);
          if (phase === 'new') db.prepare('INSERT INTO users(id, full_name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET full_name = excluded.full_name').run(id, fullName);
        }
        export function readUser(db, phase, id) {
          if (!PHASES.includes(phase)) throw new Error('unknown phase');
          const r = db.prepare('SELECT id, name, full_name FROM users WHERE id = ?').get(id);
          if (!r) return null;
          const fullName = phase === 'old' ? r.name : phase === 'dual' ? (r.full_name ?? r.name) : r.full_name;
          return { id: r.id, fullName };
        }
      `,
      tests: [
        t('each phase writes and reads the right columns', `${withSchema('CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT, full_name TEXT)')} assert.equal(typeof mod.saveUser, 'function', 'export saveUser'); assert.equal(typeof mod.readUser, 'function', 'export readUser');
          const row = (id) => plain(db.prepare('SELECT name, full_name FROM users WHERE id = ?').get(id));
          mod.saveUser(db, 'old', { id: 1, fullName: 'Ana Old' });
          assert.deepStrictEqual(row(1), { name: 'Ana Old', full_name: null });
          assert.deepStrictEqual(mod.readUser(db, 'dual', 1), { id: 1, fullName: 'Ana Old' }, 'dual read falls back before the backfill');
          mod.saveUser(db, 'dual', { id: 1, fullName: 'Ana Dual' });
          assert.deepStrictEqual(row(1), { name: 'Ana Dual', full_name: 'Ana Dual' });
          mod.saveUser(db, 'new', { id: 1, fullName: 'Ana New' });
          assert.deepStrictEqual(row(1), { name: 'Ana Dual', full_name: 'Ana New' }, 'new phase leaves name alone');
          assert.deepStrictEqual(mod.readUser(db, 'old', 1), { id: 1, fullName: 'Ana Dual' });
          assert.deepStrictEqual(mod.readUser(db, 'new', 1), { id: 1, fullName: 'Ana New' });
          mod.saveUser(db, 'new', { id: 2, fullName: 'Ben' });
          assert.deepStrictEqual(row(2), { name: null, full_name: 'Ben' });
          assert.equal(mod.readUser(db, 'old', 9), null);`),
        t('unknown phases', `${withSchema('CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT, full_name TEXT)')}
          assert.throws(() => mod.saveUser(db, 'both', { id: 1, fullName: 'x' }), /unknown phase/);
          assert.throws(() => mod.readUser(db, 'later', 1), /unknown phase/);
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 0);`),
        t("dual writes fill both columns; new reads never fall back", `${withSchema("CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT, full_name TEXT)")} mod.saveUser(db, 'dual', { id: 7, fullName: 'Cy' }); assert.deepStrictEqual(plain(db.prepare('SELECT name, full_name FROM users WHERE id = 7').get()), { name: 'Cy', full_name: 'Cy' }); mod.saveUser(db, 'old', { id: 8, fullName: 'Dee' }); assert.deepStrictEqual(mod.readUser(db, 'new', 8), { id: 8, fullName: null }, 'the new phase reads only full_name'); mod.saveUser(db, 'old', { id: 7, fullName: 'Cy Old' }); assert.deepStrictEqual(mod.readUser(db, 'dual', 7), { id: 7, fullName: 'Cy' }, 'dual prefers full_name');`),
      ],
      hints: ['ON CONFLICT(id) DO UPDATE SET only the columns this phase owns.', 'Dual read: r.full_name ?? r.name.'],
      skills: ['schema-design'],
      explanation:
        'Dual-writing keeps the old column correct for servers that still read it, while the dual read lets new servers go live before the backfill finishes. In the "new" phase the old column goes stale, which is exactly why the contract step waits until nothing reads it.',
    }),
    fnEx({
      slug: 'live-breakage',
      title: 'Which running versions break?',
      prompt: code`
        Export \`liveBreakage(columns, versions)\`: \`columns\` lists the columns that exist after a migration; \`versions\` is \`[{ name, uses: [...] }]\` for every version still running (web servers, workers, cron jobs). Return the sorted names of versions that use at least one missing column.
      `,
      fn: 'liveBreakage',
      cases: [
        { args: [['id', 'full_name'], [{ name: 'web-v41', uses: ['id', 'full_name'] }, { name: 'worker-v40', uses: ['id', 'name'] }, { name: 'cron-v38', uses: ['name'] }]], expect: ['cron-v38', 'worker-v40'] },
        { args: [['id', 'name', 'full_name'], [{ name: 'web-v41', uses: ['full_name'] }, { name: 'web-v40', uses: ['name'] }]], expect: [] },
        { args: [['id'], []], expect: [] },
        { args: [[], [{ name: 'b', uses: ['x'] }, { name: 'a', uses: [] }]], expect: ['b'] },
      ],
      starter: S('liveBreakage(columns, versions)'),
      solution: code`
        export function liveBreakage(columns, versions) {
          const have = new Set(columns);
          return versions.filter((v) => v.uses.some((c) => !have.has(c))).map((v) => v.name).sort();
        }
      `,
      hints: ['Put the columns in a Set.', 'filter + some + map + sort.'],
      skills: ['system-design'],
      explanation:
        'The forgotten consumer is the usual culprit: the web tier was upgraded, but a nightly cron job built from an old release still selects the dropped column. Listing every running version (and what it touches) before a contract step is cheap insurance.',
    }),
    fnEx({
      slug: 'validate-plan',
      title: 'Challenge: validate a whole migration plan',
      difficulty: 3,
      prompt:
        'Export `validatePlan(plan, live)` that simulates a multi-step plan and returns a list of problems (`[]` if the plan is safe). `live` is `{ columns, reads, writes }`: the schema columns and the columns used by the code running now. Steps are numbered from 1. Process them in order, tracking the current columns and the current live code:\n' +
        "- `{ op: 'deploy', reads, writes }`: every column the new code uses must exist, else for each missing column (sorted) push `'step N: deployed code uses missing column C'`; then the new code becomes the live code;\n" +
        "- `{ op: 'addColumn', column, notNull, hasDefault }`: if the column exists push `'step N: column C already exists'`; else if `notNull` and not `hasDefault` push `'step N: NOT NULL column C needs a default while old code is live'`; add it to the columns;\n" +
        "- `{ op: 'dropColumn', column }`: if missing push `'step N: column C does not exist'`; else if live code uses it push `'step N: dropping C while live code uses it'`; remove it;\n" +
        "- `{ op: 'renameColumn', from, to }`: if live code uses `from` push `'step N: renaming C breaks live code'`; replace `from` with `to` in the columns;\n" +
        "- `{ op: 'addNotNull', column }`: if live code does not write it push `'step N: NOT NULL on C while live code does not write it'`;\n" +
        "- `{ op: 'backfill', column }`: if missing push `'step N: column C does not exist'`.",
      fn: 'validatePlan',
      cases: (() => {
        const live = { columns: ['id', 'name'], reads: ['id', 'name'], writes: ['name'] };
        const good = [
          { op: 'addColumn', column: 'full_name', notNull: false, hasDefault: false },
          { op: 'deploy', reads: ['id', 'name'], writes: ['name', 'full_name'] },
          { op: 'backfill', column: 'full_name' },
          { op: 'deploy', reads: ['id', 'full_name'], writes: ['name', 'full_name'] },
          { op: 'deploy', reads: ['id', 'full_name'], writes: ['full_name'] },
          { op: 'addNotNull', column: 'full_name' },
          { op: 'dropColumn', column: 'name' },
        ];
        return [
          { args: [good, live], expect: [] },
          { args: [[{ op: 'renameColumn', from: 'name', to: 'full_name' }, { op: 'deploy', reads: ['id', 'full_name'], writes: ['full_name'] }], live], expect: ['step 1: renaming name breaks live code'] },
          {
            args: [[
              { op: 'deploy', reads: ['id', 'full_name'], writes: ['full_name', 'nick'] },
              { op: 'addColumn', column: 'full_name', notNull: true, hasDefault: false },
              { op: 'dropColumn', column: 'name' },
              { op: 'addColumn', column: 'id', notNull: false, hasDefault: false },
            ], live],
            expect: [
              'step 1: deployed code uses missing column full_name',
              'step 1: deployed code uses missing column nick',
              'step 2: NOT NULL column full_name needs a default while old code is live',
            ].concat(['step 4: column id already exists']),
          },
          {
            args: [[
              { op: 'addNotNull', column: 'id' },
              { op: 'dropColumn', column: 'name' },
              { op: 'dropColumn', column: 'ghost' },
              { op: 'backfill', column: 'ghost' },
            ], live],
            expect: ['step 1: NOT NULL on id while live code does not write it', 'step 2: dropping name while live code uses it', 'step 3: column ghost does not exist', 'step 4: column ghost does not exist'],
          },
          { args: [[{ op: 'addColumn', column: 'plan', notNull: true, hasDefault: true }], live], expect: [] },
        ];
      })(),
      starter: S('validatePlan(plan, live)'),
      solution: code`
        export function validatePlan(plan, live) {
          const cols = new Set(live.columns);
          let code = { reads: live.reads, writes: live.writes };
          const used = (c) => code.reads.includes(c) || code.writes.includes(c);
          const problems = [];
          plan.forEach((step, i) => {
            const n = 'step ' + (i + 1) + ': ';
            if (step.op === 'deploy') {
              const missing = [...new Set([...step.reads, ...step.writes])].filter((c) => !cols.has(c)).sort();
              for (const c of missing) problems.push(n + 'deployed code uses missing column ' + c);
              code = { reads: step.reads, writes: step.writes };
            } else if (step.op === 'addColumn') {
              if (cols.has(step.column)) problems.push(n + 'column ' + step.column + ' already exists');
              else if (step.notNull && !step.hasDefault) problems.push(n + 'NOT NULL column ' + step.column + ' needs a default while old code is live');
              cols.add(step.column);
            } else if (step.op === 'dropColumn') {
              if (!cols.has(step.column)) problems.push(n + 'column ' + step.column + ' does not exist');
              else if (used(step.column)) problems.push(n + 'dropping ' + step.column + ' while live code uses it');
              cols.delete(step.column);
            } else if (step.op === 'renameColumn') {
              if (used(step.from)) problems.push(n + 'renaming ' + step.from + ' breaks live code');
              cols.delete(step.from);
              cols.add(step.to);
            } else if (step.op === 'addNotNull') {
              if (!code.writes.includes(step.column)) problems.push(n + 'NOT NULL on ' + step.column + ' while live code does not write it');
            } else if (step.op === 'backfill') {
              if (!cols.has(step.column)) problems.push(n + 'column ' + step.column + ' does not exist');
            }
          });
          return problems;
        }
      `,
      hints: [
        'Track the columns in a Set and the live code in a variable that deploy steps replace.',
        'Build the "step N: " prefix once per step.',
        'For deploy, collect missing columns from reads and writes, de-duplicate and sort.',
      ],
      skills: ['system-design', 'schema-design'],
      explanation:
        'A plan validator turns the expand/contract rules into a CI check: paste the plan into a PR and the tool proves that every step is compatible with whatever code is live at that moment. The good plan passes because each risky step (addNotNull, dropColumn) happens only after a deploy has made it safe.',
    }),
    writtenEx({
      slug: 'review-migration-pr',
      title: 'Design review: a one-step migration PR',
      format: 'schema-migration',
      difficulty: 2,
      skills: ['system-design', 'schema-design'],
      prompt: code`
        A PR for an app with 6 web servers (rolling deploys), 2 background workers and a nightly billing cron job contains one migration and the code that uses it:

        \`\`\`sql
        -- 0042_customer_email.sql (runs before the new code is deployed)
        ALTER TABLE customers RENAME COLUMN email TO billing_email;
        ALTER TABLE customers ADD COLUMN plan TEXT NOT NULL;
        CREATE UNIQUE INDEX customers_billing_email ON customers(billing_email);
        \`\`\`

        The table has 9 million rows, and production has a few duplicate emails differing only in case. The billing cron job is deployed separately and still reads \`email\`.
        Write a review: explain what breaks and when, then rewrite the change as a safe sequence of migrations and deploys.
      `,
      starter: 'What breaks:\n\nSafe sequence:\n\nChecks before each step:\n',
      solution: code`
        What breaks: (1) the rename breaks every old web server and both workers the moment the migration runs, and the billing cron (which still reads email) breaks on its next run. (2) ADD COLUMN plan TEXT NOT NULL without a default fails outright on a non-empty table in SQLite, and in databases that allow it every old INSERT fails. (3) The unique index fails on the existing case-variant duplicates, and building it on 9M rows can lock writes. Because all three statements are in one migration, a failure partway leaves an unclear state unless the runner wraps it in a transaction.
        Safe sequence:
        1. Migration: add billing_email TEXT (nullable) and plan TEXT NOT NULL DEFAULT 'free'.
        2. Deploy web + workers that write both email and billing_email, still reading email.
        3. Backfill billing_email = email in batches with a cursor (resumable, throttled).
        4. Clean up duplicates (decide merge rules with the business), then build the unique index on lower(billing_email) (concurrently where the database supports it).
        5. Deploy code that reads billing_email (falling back to email while verifying), and update the billing cron.
        6. Deploy code that stops writing email.
        7. After every consumer (including cron) is on the new code and rollback is no longer expected, drop email.
        Checks before each step: list every running version and the columns it uses; verify the backfill (no rows where billing_email IS NULL or differs); duplicate query returns zero rows before the index; the migration runner records each step in the ledger.
      `,
      rubric: rubric([
        ['rename-breakage', 'Explains that the rename breaks old servers, workers and the separately deployed cron job.'],
        ['not-null-default', 'Flags the NOT NULL column without a default and fixes it with a default or a nullable expand step.'],
        ['unique-index', 'Flags the duplicate emails and the cost of indexing 9M rows, with cleanup before the index.'],
        ['sequence', 'Rewrites the change as expand, dual-write, batched backfill, switch reads, stop old writes, contract.'],
        ['consumers', 'Checks every consumer (web, workers, cron) before the contract step and considers rollback.'],
      ]),
      hints: ['Walk through the moment the migration runs while old servers are still up.', 'Who else reads customers.email?'],
      explanation:
        'One-step migrations work on a laptop and fail in a fleet. The rewrite applies every rule from this lesson; the next lesson covers the batched backfill and verification in step 3.',
    }),
  ],
);

// ---------- Lesson 2: backfills, dual reads and feature flags ----------

const BF_SQL = 'CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL, email_norm TEXT);';
const BF_SEED = `db.exec("INSERT INTO users(id, email) VALUES (1, ' Ana@X.com'), (2, 'ben@x.com'), (3, 'CY@x.com '), (5, 'Dee@x.com'), (6, 'eve@X.COM'), (8, 'Fay@x.com'), (9, 'gus@x.com')");`;
const BF = `${withSchema(BF_SQL)} ${BF_SEED}`;
const STATE_SQL = 'CREATE TABLE backfill_state(name TEXT PRIMARY KEY, cursor INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0);';

const BUCKET_SOL = code`
  export function bucket(flagKey, userId) {
    const s = flagKey + ':' + userId;
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h % 100;
  }
`;

const backfillsFlags = lesson(
  'backfills-flags',
  'Backfills, dual reads and feature flags',
  `
## What you already know

- **Advanced SQL & Data Modeling** and **API Design & Data Contracts**: keyset (cursor) pagination with \`WHERE id > ? ORDER BY id LIMIT ?\`.
- **Data Structures & Algorithms** and **Web Security & Auth Fundamentals**: hash functions map any string to a well-spread number.
- **JavaScript Fundamentals** (Systems view): feature flags as config.
- **System Design Fundamentals** (reliability): error budgets, and rolling back when the error rate climbs.

## Backfills

Step 3 of expand/contract copies millions of existing rows into the new column. One giant \`UPDATE users SET email_norm = lower(email)\` holds a write lock for minutes and, if it fails at 90%, rolls everything back. Instead:

- process **batches** of a few hundred to a few thousand rows, each in its own short transaction;
- walk the table with a **cursor** (\`WHERE id > :last ORDER BY id LIMIT :n\`), never \`OFFSET\` (which rescans skipped rows and shifts when rows are inserted);
- **persist the cursor** in a state table in the same transaction as the batch, so a crash or deploy resumes where it stopped;
- only touch rows that still need it (\`WHERE email_norm IS NULL\`), so re-running is harmless;
- **verify** at the end: count rows that are missing or disagree, before switching reads or adding a unique index.

## Dual reads and shadow reads

Before switching reads to a new column or a new table, run **shadow reads**: serve the old result, also compute the new one, and record mismatches. Zero mismatches over real traffic is the evidence that the switch is safe.

## Feature flags and percentage rollouts

A flag decouples deploy from release: the new code ships dark and a flag turns it on for 1%, 5%, 25%... of users. Bucketing must be **deterministic and sticky**: hash \`flagKey + ':' + userId\` to a number 0-99 and enable the flag when the bucket is below the percentage. The same user always lands in the same bucket, raising the percentage only adds users, and different flags (different keys) pick different users. In this lesson the hash is FNV-1a, a small, fast, non-cryptographic hash.

### Worked example: FNV-1a bucketing

\`\`\`js
${BUCKET_SOL}
bucket('new-search', 'user-42'); // ${bucketRef('new-search', 'user-42')}
\`\`\`

Line by line: start from the FNV offset basis; for each character, XOR its code into the hash, then multiply by the FNV prime. \`Math.imul\` does 32-bit multiplication (a plain \`*\` would lose precision past 2^53), and \`>>> 0\` keeps the result an unsigned 32-bit integer. The final \`% 100\` maps it to a bucket. No randomness and no stored state: any server computes the same answer.

### Common mistakes

- \`OFFSET\`-based backfills that get slower every batch and skip rows when the table changes.
- Keeping the cursor only in memory, so a crash restarts from zero.
- Bucketing with \`Math.random()\` on each request, so users flicker between old and new behavior.
- Using the same bucket for every flag (hashing only the user id), so the same 5% of users get every experiment.
`,
  [
    quiz({
      slug: 'quiz-batch-size',
      prompt: 'A backfill over 40 million rows can run as one UPDATE or in batches of 1,000 rows, each in its own transaction. Why choose batches?',
      options: [
        'Each short transaction holds locks briefly, progress survives failures, and the job can be throttled or paused; one huge UPDATE locks for a long time and loses everything on failure',
        'Batches use less disk space in the final table',
        'A single UPDATE is not allowed on large tables',
        'Batches make the data more consistent',
      ],
      answer: 0,
      hints: ['Think about what live traffic experiences during the backfill.'],
      skills: ['scalability'],
      explanation:
        'Backfills run alongside production traffic. Small batches keep each lock short, let you watch replication lag and back off, and make the job resumable. The tradeoff is that the backfill is not atomic, which is why dual-writes and a final verification exist.',
    }),
    quiz({
      slug: 'quiz-cursor-not-offset',
      prompt: 'Why does a backfill walk the table with WHERE id > :last ORDER BY id LIMIT 1000 instead of LIMIT 1000 OFFSET :n?',
      options: [
        'OFFSET makes the database step over n rows every batch (slower and slower) and shifts when rows are inserted or deleted; the id cursor uses the index and never skips or repeats rows',
        'OFFSET is not supported in UPDATE statements',
        'The id cursor returns rows in random order, which spreads load',
        'There is no difference',
      ],
      answer: 0,
      hints: ['Recall keyset pagination from API Design & Data Contracts.'],
      skills: ['pagination', 'scalability'],
      explanation:
        'It is the same reason APIs use keyset pagination: the cursor seeks straight to the next row through the primary-key index, so batch 40,000 is as fast as batch 1, and concurrent inserts cannot shift the window.',
    }),
    quiz({
      slug: 'quiz-sticky-bucket',
      prompt: 'A flag is at 10%. You raise it to 25%. With hash-based bucketing (enabled when bucket < percent), what happens to the users who already had the feature?',
      options: [
        'They keep it: their buckets are below 10, which is also below 25; 15% more users are added',
        'They are reshuffled randomly',
        'They lose it and a new 25% gets it',
        'Only users who sign up after the change get it, and the original 10% lose it on their next request',
      ],
      answer: 0,
      hints: ['The bucket depends only on the flag key and user id.'],
      skills: ['system-design'],
      explanation:
        'Deterministic bucketing makes rollouts monotonic: raising the percentage only adds users, and lowering it removes the most recently added ones first. Users never flicker between versions as long as the flag key stays the same.',
    }),
    quiz({
      slug: 'quiz-shadow-read',
      prompt: 'You moved order totals into a new summary table. Before switching the API to read from it, what gives the strongest evidence that it is correct?',
      options: [
        'Shadow reads: keep serving the old computation, also compute from the new table, and log mismatches until they reach zero',
        'Checking that the new table has the same number of rows',
        'Reading the migration code carefully',
        'Switching 100% of reads to the new table at once and closely watching the support queue and error logs for any user complaints',
      ],
      answer: 0,
      hints: ['Compare on real traffic without affecting users.'],
      skills: ['observability'],
      explanation:
        'Shadow reads exercise the new path with production data and access patterns while users still get the trusted result. Row counts can match while values differ; complaints are a slow and expensive detector.',
    }),
    outputEx({
      slug: 'output-bucket',
      prompt: 'You do not need to compute any hash by hand: reason about the properties of deterministic bucketing. Predict exactly what this prints.',
      code: BUCKET_SOL.replace(/^export /m, '') + '\n' + code`
        const users = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9'];
        const at10 = users.filter((u) => bucket('dark-mode', u) < 10);
        const at50 = users.filter((u) => bucket('dark-mode', u) < 50);
        console.log('sticky:', bucket('dark-mode', 'u1') === bucket('dark-mode', 'u1'));
        console.log('monotonic:', at10.every((u) => at50.includes(u)));
        console.log('in range:', users.every((u) => bucket('dark-mode', u) >= 0 && bucket('dark-mode', u) < 100));
        console.log('0% and 100%:', users.filter((u) => bucket('dark-mode', u) < 0).length, users.filter((u) => bucket('dark-mode', u) < 100).length);
      `,
      difficulty: 2,
      hints: ['The same input always produces the same bucket.', 'Every user under 10 is also under 50; buckets are 0-99.'],
      skills: ['system-design'],
      explanation:
        'These are the properties that make hash bucketing safe for rollouts: the same user always gets the same answer, raising the percentage only adds users, and 0% and 100% mean exactly nobody and everybody (0 and 9 of the 9 users).',
    }),
    fnEx({
      slug: 'bucket',
      title: 'Deterministic percentage bucketing',
      prompt: code`
        Export \`bucket(flagKey, userId)\`: compute the 32-bit FNV-1a hash of the string \`flagKey + ':' + userId\` (start from \`0x811c9dc5\`; for each character code, XOR it in, then multiply by \`0x01000193\` with \`Math.imul\` and \`>>> 0\`) and return it modulo 100. Inputs are ASCII.
      `,
      fn: 'bucket',
      cases: [['new-search', 'user-42'], ['new-search', 'user-43'], ['dark-mode', 'u1'], ['dark-mode', ''], ['', ''], ['checkout-v2', '9f1c']].map((args) => ({ args, expect: bucketRef(...args) })),
      starter: S('bucket(flagKey, userId)'),
      solution: BUCKET_SOL,
      hints: ['h starts at 0x811c9dc5.', 'h ^= code; h = Math.imul(h, 0x01000193) >>> 0;'],
      skills: ['system-design'],
      explanation:
        'Math.imul keeps the multiplication in 32-bit integer arithmetic, so the result matches FNV-1a implementations in other languages, which matters when a mobile client and a server must agree on who is in a rollout.',
    }),
    fnEx({
      slug: 'is-enabled',
      title: 'Evaluate a feature flag',
      prompt: code`
        Export \`isEnabled(flag, userId)\` where \`flag\` is \`{ key, enabled, percent, allow, deny }\` (\`allow\`/\`deny\` may be missing). In order: a user in \`deny\` → \`false\`; a user in \`allow\` → \`true\`; \`enabled\` false → \`false\`; otherwise \`bucket(flag.key, userId) < flag.percent\`.
        Use the same FNV-1a \`bucket\` as the previous exercise: hash \`key + ':' + userId\` from \`0x811c9dc5\`, XOR each character code, multiply by \`0x01000193\` via \`Math.imul\` and \`>>> 0\`, then \`% 100\`.
      `,
      fn: 'isEnabled',
      cases: (() => {
        const f = { key: 'new-search', enabled: true, percent: 30, allow: ['qa-1'], deny: ['vip-9'] };
        const users = ['user-1', 'user-2', 'user-3', 'user-4', 'user-5', 'user-6'];
        return users
          .map((u) => ({ args: [f, u], expect: bucketRef('new-search', u) < 30 }))
          .concat([
            { args: [f, 'qa-1'], expect: true },
            { args: [{ ...f, deny: ['vip-9', 'qa-1'] }, 'qa-1'], expect: false },
            { args: [{ ...f, enabled: false }, 'qa-1'], expect: true },
            { args: [{ key: 'x', enabled: false, percent: 100 }, 'user-1'], expect: false },
            { args: [{ key: 'x', enabled: true, percent: 100 }, 'anyone'], expect: true },
            { args: [{ key: 'x', enabled: true, percent: 0 }, 'anyone'], expect: false },
          ]);
      })(),
      starter: S('isEnabled(flag, userId)'),
      solution: code`
        function bucket(flagKey, userId) {
          const s = flagKey + ':' + userId;
          let h = 0x811c9dc5;
          for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
          return h % 100;
        }
        export function isEnabled(flag, userId) {
          if ((flag.deny ?? []).includes(userId)) return false;
          if ((flag.allow ?? []).includes(userId)) return true;
          if (!flag.enabled) return false;
          return bucket(flag.key, userId) < flag.percent;
        }
      `,
      hints: ['Default allow/deny to [] with ??.', 'The allow list works even when the flag is globally disabled (internal testers).'],
      skills: ['system-design'],
      explanation:
        'The evaluation order encodes operational needs: deny wins so a problematic account can be excluded instantly; allow lets QA test a disabled feature in production; percent 0 and 100 behave exactly as expected because buckets are 0-99.',
    }),
    codeEx({
      slug: 'backfill-batch',
      title: 'One backfill batch with a cursor',
      reviewOf: ref(M, 'backfills-flags', 'migrate-emails'),
      prompt:
        'The tests create `users(id INTEGER PRIMARY KEY, email TEXT NOT NULL, email_norm TEXT)` with ids 1, 2, 3, 5, 6, 8, 9 (note the gaps).\n\n' +
        'Export `backfillBatch(db, afterId, size)`: in one transaction, take the next `size` ids greater than `afterId` (ordered by id), set `email_norm = lower(trim(email))` for those of them where `email_norm IS NULL`, and return `{ updated, lastId, done }`: `updated` = rows changed, `lastId` = the last id fetched (or `afterId` if none), `done` = fewer than `size` ids were fetched.',
      starter: S('backfillBatch(db, afterId, size)'),
      solution: code`
        export function backfillBatch(db, afterId, size) {
          db.exec('BEGIN');
          try {
            const ids = db.prepare('SELECT id FROM users WHERE id > ? ORDER BY id LIMIT ?').all(afterId, size).map((r) => r.id);
            let updated = 0;
            if (ids.length) {
              updated = db.prepare('UPDATE users SET email_norm = lower(trim(email)) WHERE id > ? AND id <= ? AND email_norm IS NULL').run(afterId, ids[ids.length - 1]).changes;
            }
            db.exec('COMMIT');
            return { updated, lastId: ids.length ? ids[ids.length - 1] : afterId, done: ids.length < size };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('walks the table in batches', `${BF} assert.equal(typeof mod.backfillBatch, 'function', 'export backfillBatch');
          assert.deepStrictEqual(mod.backfillBatch(db, 0, 3), { updated: 3, lastId: 3, done: false });
          assert.deepStrictEqual(plain(db.prepare('SELECT email_norm FROM users WHERE id <= 3 ORDER BY id').all().map((r) => r.email_norm)), ['ana@x.com', 'ben@x.com', 'cy@x.com']);
          assert.equal(db.prepare('SELECT email_norm FROM users WHERE id = 5').get().email_norm, null, 'only the batch is touched');
          assert.deepStrictEqual(mod.backfillBatch(db, 3, 3), { updated: 3, lastId: 8, done: false });
          assert.deepStrictEqual(mod.backfillBatch(db, 8, 3), { updated: 1, lastId: 9, done: true });
          assert.deepStrictEqual(mod.backfillBatch(db, 9, 3), { updated: 0, lastId: 9, done: true });`),
        t('skips rows that are already done', `${BF} db.exec("UPDATE users SET email_norm = 'kept' WHERE id IN (2, 3)");
          assert.deepStrictEqual(mod.backfillBatch(db, 0, 4), { updated: 2, lastId: 5, done: false });
          assert.equal(db.prepare('SELECT email_norm FROM users WHERE id = 2').get().email_norm, 'kept');
          assert.deepStrictEqual(mod.backfillBatch(db, 0, 10), { updated: 3, lastId: 9, done: true }, 're-running from 0 only fixes what is missing');`),
        t("a cursor inside a gap, and size 1", `${BF} assert.deepStrictEqual(mod.backfillBatch(db, 3, 1), { updated: 1, lastId: 5, done: false }); assert.deepStrictEqual(mod.backfillBatch(db, 4, 2), { updated: 1, lastId: 6, done: false }, 'id 5 is already done'); assert.deepStrictEqual(mod.backfillBatch(db, 100, 2), { updated: 0, lastId: 100, done: true }); assert.equal(db.prepare('SELECT email_norm FROM users WHERE id = 6').get().email_norm, 'eve@x.com');`),
      ],
      hints: ['Fetch the ids first: SELECT id ... WHERE id > ? ORDER BY id LIMIT ?', 'Update the id range (afterId, lastId] with AND email_norm IS NULL.'],
      skills: ['pagination', 'schema-design'],
      explanation:
        'The cursor is an id, not a row count, so gaps and concurrent inserts do not matter. The IS NULL guard makes batches idempotent: re-running from any cursor fixes only what is missing, which is what lets you resume after a crash without fear.',
    }),
    codeEx({
      slug: 'run-backfill',
      title: 'A resumable backfill',
      prompt:
        "The tests create the users table above plus `backfill_state(name TEXT PRIMARY KEY, cursor INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0)`. Export `runBackfill(db, { size, onBatch })` for the job named `'email_norm'`:\n" +
        '- read its state (insert `{ cursor: 0, done: 0 }` if missing); if `done` is 1 return `{ batches: 0, done: true }`;\n' +
        '- loop: in **one transaction per batch**, fetch the next `size` ids after the cursor, set `email_norm = lower(trim(email))` where it is NULL, save the new cursor (and `done = 1` if fewer than `size` ids were fetched), then call `onBatch(n)` (n = 1, 2, ... within this call; `onBatch` may be missing) **before** COMMIT. If anything throws, roll back that batch and rethrow;\n' +
        '- return `{ batches, done: true }` once a batch marks the job done (count every batch, including a final empty one).',
      starter: S('runBackfill(db, { size, onBatch })'),
      solution: code`
        export function runBackfill(db, { size, onBatch }) {
          db.prepare("INSERT OR IGNORE INTO backfill_state(name, cursor, done) VALUES ('email_norm', 0, 0)").run();
          let batches = 0;
          for (;;) {
            const state = db.prepare("SELECT cursor, done FROM backfill_state WHERE name = 'email_norm'").get();
            if (state.done) return { batches, done: true };
            db.exec('BEGIN');
            try {
              const ids = db.prepare('SELECT id FROM users WHERE id > ? ORDER BY id LIMIT ?').all(state.cursor, size).map((r) => r.id);
              const last = ids.length ? ids[ids.length - 1] : state.cursor;
              if (ids.length) db.prepare('UPDATE users SET email_norm = lower(trim(email)) WHERE id > ? AND id <= ? AND email_norm IS NULL').run(state.cursor, last);
              db.prepare("UPDATE backfill_state SET cursor = ?, done = ? WHERE name = 'email_norm'").run(last, ids.length < size ? 1 : 0);
              batches++;
              if (onBatch) onBatch(batches);
              db.exec('COMMIT');
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
          }
        }
      `,
      tests: [
        t('resumes after a crash', `${withSchema(BF_SQL + ' ' + STATE_SQL)} ${BF_SEED} assert.equal(typeof mod.runBackfill, 'function', 'export runBackfill');
          assert.throws(() => mod.runBackfill(db, { size: 3, onBatch: (n) => { if (n === 2) throw new Error('deploy killed the job'); } }), /deploy killed/);
          ${USABLE}
          assert.deepStrictEqual(plain(db.prepare("SELECT cursor, done FROM backfill_state WHERE name = 'email_norm'").get()), { cursor: 3, done: 0 }, 'batch 1 committed, batch 2 rolled back');
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE email_norm IS NOT NULL').get().n, 3);
          const seen = [];
          assert.deepStrictEqual(mod.runBackfill(db, { size: 3, onBatch: (n) => seen.push(n) }), { batches: 2, done: true });
          assert.deepStrictEqual(seen, [1, 2]);
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE email_norm IS NULL').get().n, 0);
          assert.deepStrictEqual(mod.runBackfill(db, { size: 3 }), { batches: 0, done: true });`),
        t('counts a final empty batch', `${withSchema(BF_SQL + ' ' + STATE_SQL)} db.exec("INSERT INTO users(id, email) VALUES (1, 'A@x'), (2, 'B@x')");
          assert.deepStrictEqual(mod.runBackfill(db, { size: 2 }), { batches: 2, done: true });
          assert.deepStrictEqual(plain(db.prepare('SELECT email_norm FROM users ORDER BY id').all().map((r) => r.email_norm)), ['a@x', 'b@x']);
          assert.deepStrictEqual(plain(db.prepare('SELECT cursor, done FROM backfill_state').get()), { cursor: 2, done: 1 });`),
        t("one big batch, then a finished job stays finished", `${withSchema(BF_SQL + ' ' + STATE_SQL)} ${BF_SEED} assert.deepStrictEqual(mod.runBackfill(db, { size: 100 }), { batches: 1, done: true }); assert.deepStrictEqual(plain(db.prepare('SELECT cursor, done FROM backfill_state').get()), { cursor: 9, done: 1 }); db.exec("INSERT INTO users(id, email) VALUES (10, 'New@x.com')"); assert.deepStrictEqual(mod.runBackfill(db, { size: 100, onBatch: () => { throw new Error('must not run'); } }), { batches: 0, done: true });`),
      ],
      hints: ['INSERT OR IGNORE creates the state row only the first time.', 'Save the cursor inside the same transaction as the batch.', 'Call onBatch before COMMIT so a throw rolls the batch back.'],
      skills: ['sql-transactions', 'reliability'],
      explanation:
        'Persisting the cursor in the same transaction as the batch is what makes resumption exact: either both the rows and the cursor moved, or neither did. Deploys, crashes and manual pauses all become "run it again".',
    }),
    codeEx({
      slug: 'shadow-compare',
      title: 'Shadow reads before switching',
      prompt: code`
        Export \`shadowCompare(ids, oldRead, newRead)\`: for each id call \`oldRead(id)\` (trusted) and \`newRead(id)\` (candidate). Compare with \`JSON.stringify\`. If \`newRead\` throws, record the id in \`errors\` instead (never let it break the comparison). Return \`{ checked, mismatches, errors }\` where \`checked\` is the number of ids and the two lists keep input order.
        (In production the old result is what users get; here both readers are plain functions.)
      `,
      starter: S('shadowCompare(ids, oldRead, newRead)'),
      solution: code`
        export function shadowCompare(ids, oldRead, newRead) {
          const mismatches = [];
          const errors = [];
          for (const id of ids) {
            const expected = oldRead(id);
            let actual;
            try { actual = newRead(id); } catch { errors.push(id); continue; }
            if (JSON.stringify(expected) !== JSON.stringify(actual)) mismatches.push(id);
          }
          return { checked: ids.length, mismatches, errors };
        }
      `,
      tests: [
        t('finds mismatches and errors', `assert.equal(typeof mod.shadowCompare, 'function', 'export shadowCompare');
          const oldData = { 1: { total: 500 }, 2: { total: 120 }, 3: { total: 0 }, 4: { total: 75 } };
          const newData = { 1: { total: 500 }, 2: { total: 121 }, 3: { total: 0 } };
          const oldRead = (id) => oldData[id];
          const newRead = (id) => { if (!(id in newData)) throw new Error('missing summary row'); return newData[id]; };
          assert.deepStrictEqual(mod.shadowCompare([1, 2, 3, 4], oldRead, newRead), { checked: 4, mismatches: [2], errors: [4] });
          assert.deepStrictEqual(mod.shadowCompare([], oldRead, newRead), { checked: 0, mismatches: [], errors: [] });`),
        t('compares structure, not identity', `
          const r = mod.shadowCompare(['a', 'b'], (id) => ({ id, tags: ['x'] }), (id) => (id === 'a' ? { id, tags: ['x'] } : { id, tags: [] }));
          assert.deepStrictEqual(r, { checked: 2, mismatches: ['b'], errors: [] });`),
        t("the trusted reader always runs; undefined differs from null", "let oldCalls = 0; const r = mod.shadowCompare([1, 2, 3], () => { oldCalls++; return 1; }, () => { throw new Error('down'); }); assert.deepStrictEqual(r, { checked: 3, mismatches: [], errors: [1, 2, 3] }); assert.equal(oldCalls, 3); assert.deepStrictEqual(mod.shadowCompare([5, 6], (id) => (id === 5 ? undefined : 'x'), (id) => (id === 5 ? null : 'x')), { checked: 2, mismatches: [5], errors: [] });"),
      ],
      hints: ['Wrap only newRead in try/catch.', 'JSON.stringify both results to compare by content.'],
      skills: ['observability'],
      explanation:
        'Shadow comparison turns "I think the new path is right" into a measurable mismatch rate. Isolating errors from the candidate path matters: in production a buggy shadow read must never break the response the user is waiting for.',
    }),
    fnEx({
      slug: 'next-rollout',
      title: 'Advance or roll back a rollout',
      prompt: code`
        Rollouts step through \`[0, 1, 5, 25, 50, 100]\` percent. Export \`nextRollout(current, errorRate, threshold)\`: if \`errorRate > threshold\` return \`0\` (kill switch); if \`current >= 100\` return \`100\`; otherwise return the smallest step strictly greater than \`current\`.
      `,
      fn: 'nextRollout',
      cases: [
        { args: [0, 0.001, 0.01], expect: 1 },
        { args: [1, 0.002, 0.01], expect: 5 },
        { args: [5, 0.0, 0.01], expect: 25 },
        { args: [25, 0.05, 0.01], expect: 0 },
        { args: [50, 0.01, 0.01], expect: 100 },
        { args: [100, 0, 0.01], expect: 100 },
        { args: [10, 0, 0.01], expect: 25 },
        { args: [100, 0.2, 0.01], expect: 0 },
      ],
      starter: S('nextRollout(current, errorRate, threshold)'),
      solution: code`
        const STEPS = [0, 1, 5, 25, 50, 100];
        export function nextRollout(current, errorRate, threshold) {
          if (errorRate > threshold) return 0;
          if (current >= 100) return 100;
          return STEPS.find((s) => s > current);
        }
      `,
      hints: ['Check the error rate first: rollback beats everything.', 'Array.prototype.find returns the first step greater than current.'],
      skills: ['reliability'],
      explanation:
        'Automated rollouts tie releases to the error budget from System Design Fundamentals: each step widens exposure only while the new code behaves, and a breach drops straight to 0% without a deploy. Equal to the threshold still advances; only exceeding it rolls back.',
    }),
    codeEx({
      slug: 'migrate-emails',
      title: 'Challenge: expand, backfill, verify, constrain',
      difficulty: 3,
      prompt:
        'The tests create `users(id INTEGER PRIMARY KEY, email TEXT NOT NULL)`: no `email_norm` column yet. Export `migrateEmails(db, { size, onBatch })` that performs the whole expand + backfill + constrain sequence and can be re-run after a crash:\n' +
        '1. if `users` has no `email_norm` column, add it (`TEXT`, nullable); create `backfill_state(name TEXT PRIMARY KEY, cursor INTEGER NOT NULL)` if it does not exist;\n' +
        "2. backfill in batches of `size` ids after the stored cursor (job name `'email_norm'`, starting at 0), setting `email_norm = lower(trim(email))` where it is NULL; each batch is one transaction that also saves the cursor and calls `onBatch(n)` (n counts batches in this call; may be missing) before COMMIT; stop after a batch that fetched fewer than `size` ids;\n" +
        "3. verify: count rows where `email_norm IS NULL OR email_norm <> lower(trim(email))`; if any, throw `Error('verification failed: <count> rows')`;\n" +
        "4. find duplicate `email_norm` values; if any, throw `Error('duplicate emails: <values sorted, comma-separated>')`;\n" +
        '5. create `UNIQUE INDEX IF NOT EXISTS users_email_norm ON users(email_norm)` and return `{ batches, verified: true }`.',
      starter: S('migrateEmails(db, { size, onBatch })'),
      solution: code`
        export function migrateEmails(db, { size, onBatch }) {
          const cols = db.prepare("SELECT name FROM pragma_table_info('users')").all().map((r) => r.name);
          if (!cols.includes('email_norm')) db.exec('ALTER TABLE users ADD COLUMN email_norm TEXT');
          db.exec('CREATE TABLE IF NOT EXISTS backfill_state(name TEXT PRIMARY KEY, cursor INTEGER NOT NULL)');
          db.prepare("INSERT OR IGNORE INTO backfill_state(name, cursor) VALUES ('email_norm', 0)").run();
          let batches = 0;
          for (;;) {
            const { cursor } = db.prepare("SELECT cursor FROM backfill_state WHERE name = 'email_norm'").get();
            let fetched;
            db.exec('BEGIN');
            try {
              const ids = db.prepare('SELECT id FROM users WHERE id > ? ORDER BY id LIMIT ?').all(cursor, size).map((r) => r.id);
              fetched = ids.length;
              const last = ids.length ? ids[ids.length - 1] : cursor;
              if (ids.length) db.prepare('UPDATE users SET email_norm = lower(trim(email)) WHERE id > ? AND id <= ? AND email_norm IS NULL').run(cursor, last);
              db.prepare("UPDATE backfill_state SET cursor = ? WHERE name = 'email_norm'").run(last);
              batches++;
              if (onBatch) onBatch(batches);
              db.exec('COMMIT');
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
            if (fetched < size) break;
          }
          const bad = db.prepare('SELECT COUNT(*) AS n FROM users WHERE email_norm IS NULL OR email_norm <> lower(trim(email))').get().n;
          if (bad > 0) throw new Error('verification failed: ' + bad + ' rows');
          const dups = db.prepare('SELECT email_norm FROM users GROUP BY email_norm HAVING COUNT(*) > 1 ORDER BY email_norm').all().map((r) => r.email_norm);
          if (dups.length) throw new Error('duplicate emails: ' + dups.join(','));
          db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_email_norm ON users(email_norm)');
          return { batches, verified: true };
        }
      `,
      tests: [
        t('crash, resume, constrain', `${withSchema('CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL)')} db.exec("INSERT INTO users VALUES (1, ' Ana@X.com'), (2, 'ben@x.com'), (3, 'CY@x.com'), (4, 'dee@x.com'), (5, 'Eve@X.com ')");
          assert.equal(typeof mod.migrateEmails, 'function', 'export migrateEmails');
          assert.throws(() => mod.migrateEmails(db, { size: 2, onBatch: (n) => { if (n === 2) throw new Error('crash'); } }), /crash/);
          ${USABLE}
          assert.equal(db.prepare("SELECT cursor FROM backfill_state WHERE name = 'email_norm'").get().cursor, 2);
          assert.deepStrictEqual(mod.migrateEmails(db, { size: 2 }), { batches: 2, verified: true });
          assert.deepStrictEqual(plain(db.prepare('SELECT email_norm FROM users ORDER BY id').all().map((r) => r.email_norm)), ['ana@x.com', 'ben@x.com', 'cy@x.com', 'dee@x.com', 'eve@x.com']);
          assert.throws(() => db.exec("INSERT INTO users(email, email_norm) VALUES ('ANA@x.com', 'ana@x.com')"), /UNIQUE/, 'the unique index exists');
          assert.deepStrictEqual(mod.migrateEmails(db, { size: 2 }), { batches: 1, verified: true }, 're-running is safe');`),
        t('refuses to constrain duplicates', `${withSchema('CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL)')} db.exec("INSERT INTO users VALUES (1, 'b@x.com'), (2, 'a@x.com'), (3, ' A@X.com'), (4, 'B@x.com'), (5, 'c@x.com')");
          assert.throws(() => mod.migrateEmails(db, { size: 10 }), /duplicate emails: a@x\\.com,b@x\\.com/);
          assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'users_email_norm'").get().n, 0);`),
        t('verification catches writes from old code', `${withSchema('CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL)')} db.exec("INSERT INTO users VALUES (1, 'a@x.com'), (2, 'b@x.com'), (3, 'c@x.com')");
          const oldCodeWrite = (n) => { if (n === 2) db.exec("UPDATE users SET email = 'New@x.com' WHERE id = 1"); };
          assert.throws(() => mod.migrateEmails(db, { size: 2, onBatch: oldCodeWrite }), /verification failed: 1 rows/);
          assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'users_email_norm'").get().n, 0);`),
      ],
      hints: [
        "Check columns with SELECT name FROM pragma_table_info('users') before ALTER TABLE.",
        'Reuse your resumable batch loop; INSERT OR IGNORE the state row.',
        'Verification and the duplicate check both run after the loop and before CREATE UNIQUE INDEX.',
      ],
      skills: ['schema-design', 'sql-transactions'],
      explanation:
        'This is a real migration in miniature: every step is idempotent, progress survives a crash, and the constraint is only added after the data is proven clean. The third test shows why verification is not optional: old code that does not dual-write changed a row behind the cursor, and adding the index or switching reads at that point would have served stale data.',
    }),
    writtenEx({
      slug: 'plan-split-name',
      title: 'Plan: split name into first and last name',
      format: 'project',
      difficulty: 2,
      skills: ['system-design', 'schema-design'],
      prompt: code`
        Product wants \`users.name\` split into \`first_name\` and \`last_name\` for a CRM integration. Facts: 25 million users; 8 web servers with rolling deploys; a mobile app that reads \`name\` from the API and updates slowly (old app versions stay in use for months); a data warehouse export that reads \`users.name\` nightly; some names have no space, some have several.

        Write a migration and rollout plan: the schema steps, the code deploys (including a feature flag), the backfill (batch size, cursor, verification), how the API stays compatible with old mobile clients, and the point at which \`name\` can be dropped (if ever). The app cannot run your plan; this is a written exercise.
      `,
      starter: 'Schema steps:\n\nDeploys and flag:\n\nBackfill:\n\nAPI compatibility:\n\nContract step:\n',
      solution: code`
        Schema steps: add nullable first_name and last_name columns (expand). No NOT NULL until every writer sets them.
        Deploys and flag: deploy 1 dual-writes: every write of name also writes first/last using a split rule (first token = first_name, rest = last_name; no space means last_name NULL), and every write of first/last also writes name = first + ' ' + last. A flag "split-name-read" (deterministic percentage bucketing on user id) controls whether the API and the web UI read first/last; shadow reads compare name with the joined parts and log mismatches. Roll out 1% -> 5% -> 25% -> 100% while the mismatch and error rates stay under threshold, with the flag as a kill switch.
        Backfill: batches of about 2,000 ids via WHERE id > :cursor ORDER BY id LIMIT 2000, each in its own transaction that also stores the cursor in a backfill_state table; only rows where first_name IS NULL; throttle on replication lag; resumable after deploys. Verify at the end: zero rows where name is set but first_name is NULL, and a sample of edge cases (single-word names, multiple spaces, non-Latin scripts) reviewed by hand.
        API compatibility: keep returning name in API responses (derived if necessary) for as long as old mobile versions are supported; add first_name/last_name as new fields; accept writes of either shape. Version or deprecate name in the API contract with a timeline.
        Contract step: drop users.name only after the warehouse export and every server read first/last, the minimum supported mobile version no longer needs name from the database (the API can derive it), and a release cycle has passed without rollback. Because names do not always split cleanly, it may be reasonable to keep name permanently as the display name and treat first/last as optional structured fields.
      `,
      rubric: rubric([
        ['expand', 'Adds nullable columns first and defers NOT NULL and drops.'],
        ['dual-write-flag', 'Dual-writes both shapes and gates reads behind a deterministic percentage flag with shadow comparison.'],
        ['backfill', 'Specifies batched, cursor-based, resumable backfill with verification and edge cases.'],
        ['compatibility', 'Keeps the API compatible with old mobile clients and the warehouse export.'],
        ['contract', 'States concrete conditions for dropping name, or argues for keeping it.'],
      ]),
      hints: ['List every consumer of users.name first.', 'Splitting names is lossy; decide what happens to "Prince" and "Mary Ann van der Berg".'],
      explanation:
        'Real migrations are mostly about consumers and evidence: who still reads the old shape, and how you prove the new one is correct before switching. This plan uses every tool from the module: expand/contract, dual-writes, batched resumable backfills, flags with sticky bucketing and shadow reads.',
    }),
  ],
);

export default module_(M, 'Schema evolution without downtime', [expandContract, backfillsFlags]);
