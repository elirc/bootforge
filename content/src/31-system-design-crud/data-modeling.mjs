import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, S, DB, withSchema, USABLE, CLOCK, SEQ } from './_crud.mjs';

const M = 'data-modeling';

const USERS_SQL =
  'CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER); ' +
  'CREATE UNIQUE INDEX users_email_active ON users(email) WHERE deleted_at IS NULL; ' +
  'CREATE TABLE audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, entity_id INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, changes TEXT NOT NULL, at INTEGER NOT NULL);';

const USERS_DOC = code`
  \`\`\`sql
  CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE UNIQUE INDEX users_email_active ON users(email) WHERE deleted_at IS NULL;
  CREATE TABLE audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL,
    entity_id INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
    changes TEXT NOT NULL,   -- JSON: { field: { from, to } }
    at INTEGER NOT NULL);
  \`\`\`
`;

const SEED_USERS =
  "db.exec(\"INSERT INTO users(id, email, name, created_at, updated_at) VALUES (1, 'ana@x.com', 'Ana', 1, 1), (2, 'ben@x.com', 'Ben', 1, 1)\");";
const U = `${withSchema(USERS_SQL)} ${SEED_USERS}`;

// ---------- Crockford base32 reference (computes expected values at build time) ----------
const ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function encodeTimeRef(ms) {
  if (!Number.isInteger(ms) || ms < 0 || ms >= 2 ** 48) return null;
  let out = '';
  for (let i = 0; i < 10; i++) {
    out = ALPH[ms % 32] + out;
    ms = Math.floor(ms / 32);
  }
  return out;
}

// ---------- Lesson 1: soft deletes, audit history, timestamps ----------

const deletesHistory = lesson(
  'deletes-history',
  'Soft deletes, audit history and timestamps',
  `
## What you already know

- **SQL & Data Modeling**: tables, \`UNIQUE\`, \`NOT NULL\`, \`UPDATE ... WHERE\`, and checking \`changes\` after a write.
- **Full-Stack CRUD Patterns**: the repository layer that wraps every query for a resource, and transactions around multi-statement writes.
- **Testing & Code Quality** and **System Design Fundamentals**: injecting a fake clock instead of calling \`Date.now()\`, so time-dependent code is testable and deterministic.

This course is about what happens to that CRUD app as it grows from one Express + SQLite box into a product with many customers, many writers and long-lived data. These exercises run **real SQLite** (\`node:sqlite\`, in memory); anything that stands in for another server is a plain-JS simulation and is labeled that way.

## Deleting is a product decision

A **hard delete** (\`DELETE FROM users WHERE id = ?\`) removes the row forever. A **soft delete** sets \`deleted_at\` and every read filters \`WHERE deleted_at IS NULL\`. Soft deletes give you undo, support investigations and referential safety (orders still point at a real user row). They cost you: every query must remember the filter, the table keeps growing, and privacy law may still require a real erasure later (a purge job that hard-deletes after N days).

The classic trap is uniqueness. \`UNIQUE(email)\` blocks a user from signing up again after deleting their account, because the dead row still holds the email. The fix is a **partial unique index** that only covers live rows:

\`\`\`sql
CREATE UNIQUE INDEX users_email_active ON users(email) WHERE deleted_at IS NULL;
\`\`\`

## Who changed what, and when

An **audit log** is an append-only table: entity, id, actor, action, the changed fields as \`{ field: { from, to } }\`, and a timestamp. It is written **in the same transaction** as the change, so the history can never disagree with the data. Timestamps come from an **injected clock**, never from \`Date.now()\` scattered through the code.

${USERS_DOC}

### Worked example: a soft delete

\`\`\`js
function softDelete(db, clock, id) {
  const now = clock.now();
  const r = db.prepare(
    'UPDATE users SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL'
  ).run(now, now, id);
  return r.changes === 1;
}
\`\`\`

Line by line: one timestamp is read from the injected clock and used for both columns, so they agree exactly. The \`AND deleted_at IS NULL\` guard makes the operation idempotent: deleting an already-deleted user changes nothing and returns \`false\` instead of overwriting the original deletion time. \`changes\` tells us whether a live row existed.

### Common mistakes

- A plain \`UNIQUE(email)\` on a soft-deleted table: deleted users block new signups.
- Forgetting \`deleted_at IS NULL\` in one query (a list, a count, a login lookup) and showing "deleted" data.
- Writing the audit row outside the transaction, so a failed update still leaves a history entry (or vice versa).
- Trusting \`createdAt\` from the request body, or calling \`Date.now()\` inline so tests cannot control time.
`,
  [
    quiz({
      slug: 'quiz-soft-vs-hard',
      prompt: 'A support team often needs to "undo" accidental deletions of projects within 30 days. Legal requires erasing personal data on request. What design fits both?',
      options: [
        'Soft delete with deleted_at and a restore action, plus a purge job that hard-deletes (or erases personal fields) after the retention window',
        'Hard delete immediately, then restore the whole account from the nightly database backups whenever support asks for it',
        'Soft delete forever and never hard-delete anything',
        'Copy deleted rows to a CSV file on the web server',
      ],
      answer: 0,
      hints: ['Two requirements pull in opposite directions: keep for undo, remove for privacy.'],
      skills: ['schema-design'],
      explanation:
        'Soft deletes make undo a cheap UPDATE, while a scheduled purge (or an erasure job) honors retention and privacy rules. Restoring single rows from backups is slow and error-prone, and keeping personal data forever conflicts with erasure requests.',
    }),
    quiz({
      slug: 'quiz-partial-unique',
      prompt: 'users has UNIQUE(email) and soft deletes. Ana deletes her account, then tries to sign up again with the same email. What happens, and what fixes it?',
      options: [
        'It fails: the soft-deleted row still holds the email. Use a unique index WHERE deleted_at IS NULL instead',
        'The insert succeeds, because UNIQUE constraints automatically skip rows whose deleted_at column holds a timestamp',
        'The insert fails; the fix is to remove the uniqueness rule entirely',
        'The insert succeeds but overwrites the deleted row',
      ],
      answer: 0,
      hints: ['A soft-deleted row is still a row as far as the constraint is concerned.'],
      skills: ['schema-design'],
      explanation:
        'Constraints know nothing about your deleted_at convention. A partial unique index (supported by SQLite and Postgres) enforces "at most one live row per email" while letting any number of deleted rows share it.',
    }),
    quiz({
      slug: 'quiz-audit-fields',
      prompt: 'Which audit_log row is most useful when a customer asks "who changed our billing email last Tuesday?"',
      options: [
        "{ entity: 'account', entity_id: 42, actor: 'user:17', action: 'update', changes: { billing_email: { from: 'a@x.com', to: 'b@x.com' } }, at: 1760000000000 }",
        "{ message: 'account updated' }",
        "{ entity_id: 42, at: 1760000000000 }",
        'A copy of the whole HTTP request body including the session cookie',
      ],
      answer: 0,
      hints: ['You need who, what, which fields, old and new values, and when.'],
      explanation:
        'A good audit entry answers who (actor), what (entity + id + action), how (field-level from/to) and when. Storing raw request bodies leaks secrets and still does not show the old value.',
    }),
    quiz({
      slug: 'quiz-injected-clock',
      prompt: 'Why does a repository take a clock object (clock.now()) instead of calling Date.now() itself?',
      options: [
        'Tests can control time exactly (fixed, or advancing by known amounts), and the whole operation shares one "now"',
        'Date.now() is slower than a function call',
        'Date.now() does not work inside SQLite transactions, so every timestamp written during the operation would come out empty',
        'The clock object makes timestamps timezone-aware',
      ],
      answer: 0,
      hints: ['Recall fake clocks from Testing & Code Quality.'],
      explanation:
        'Injected time makes behavior deterministic: a test can create a record at 100, advance to 150 and assert updated_at = 150. Reading the clock once per operation also keeps created_at, updated_at and the audit row consistent.',
    }),
    outputEx({
      slug: 'output-partial-index',
      prompt: 'This snippet runs real SQLite in memory. Predict exactly what it prints.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL, deleted_at INTEGER)');
        db.exec('CREATE UNIQUE INDEX one_active_email ON users(email) WHERE deleted_at IS NULL');
        const add = db.prepare('INSERT INTO users(email) VALUES (?)');
        add.run('ana@x.com');
        try { add.run('ana@x.com'); } catch (e) { console.log('second insert:', e.message.includes('UNIQUE') ? 'rejected' : 'other'); }
        db.exec("UPDATE users SET deleted_at = 10 WHERE email = 'ana@x.com'");
        add.run('ana@x.com');
        console.log('rows:', db.prepare('SELECT COUNT(*) AS n FROM users').get().n);
        console.log('active:', db.prepare('SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL').get().n);
      `,
      difficulty: 2,
      hints: ['The index only covers rows where deleted_at IS NULL.'],
      skills: ['schema-design'],
      explanation:
        'The second live insert collides with the first, so it is rejected. After the soft delete, the old row leaves the partial index, so a new live row with the same email is allowed: 2 rows in total, 1 active.',
    }),
    codeEx({
      slug: 'create-users-schema',
      title: 'Schema with a partial unique index',
      prompt:
        'Export `createUsersSchema(db)` that creates the `users` table and the `users_email_active` partial unique index from the lesson (you do not need `audit_log` here):\n\n' +
        USERS_DOC +
        '\n\nThe tests check behavior: two live rows with the same email are rejected, a soft-deleted row does not block a new one, and restoring a row whose email is now taken fails.',
      starter: S('createUsersSchema(db)'),
      solution: code`
        export function createUsersSchema(db) {
          db.exec(
            'CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, ' +
            'created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER); ' +
            'CREATE UNIQUE INDEX users_email_active ON users(email) WHERE deleted_at IS NULL;'
          );
        }
      `,
      tests: [
        t('one live row per email, deleted rows ignored', `${DB} assert.equal(typeof mod.createUsersSchema, 'function', 'export createUsersSchema'); mod.createUsersSchema(db);
          const ins = db.prepare('INSERT INTO users(email, name, created_at, updated_at) VALUES (?, ?, 1, 1)');
          ins.run('a@x.com', 'Ana');
          assert.throws(() => ins.run('a@x.com', 'Ana 2'), /UNIQUE/, 'two live rows with one email must fail');
          db.exec("UPDATE users SET deleted_at = 5 WHERE name = 'Ana'");
          ins.run('a@x.com', 'Ana again');
          ins.run('b@x.com', 'Ben');
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 3);
          assert.throws(() => db.exec("UPDATE users SET deleted_at = NULL WHERE name = 'Ana'"), /UNIQUE/, 'restoring into a taken email must fail');`),
        t('required columns', `${DB} mod.createUsersSchema(db);
          assert.throws(() => db.exec("INSERT INTO users(email, created_at, updated_at) VALUES ('x@x.com', 1, 1)"), /NOT NULL/);
          assert.throws(() => db.exec("INSERT INTO users(email, name, updated_at) VALUES ('x@x.com', 'X', 1)"), /NOT NULL/);
          db.exec("INSERT INTO users(email, name, created_at, updated_at) VALUES ('x@x.com', 'X', 1, 1)");
          assert.equal(db.prepare('SELECT deleted_at FROM users').get().deleted_at, null);`),
        t("several deleted rows may share an email", `${DB} mod.createUsersSchema(db); const ins = db.prepare('INSERT INTO users(email, name, created_at, updated_at, deleted_at) VALUES (?, ?, 1, 1, ?)'); ins.run('a@x.com', 'A1', 10); ins.run('a@x.com', 'A2', 20); ins.run('a@x.com', 'A3', null); assert.deepStrictEqual(db.prepare('SELECT id FROM users ORDER BY id').all().map((r) => r.id), [1, 2, 3]); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND name = 'users_email_active'").get().n, 1, 'name the index users_email_active');`),
      ],
      hints: ['One db.exec with a CREATE TABLE and a CREATE UNIQUE INDEX.', 'The index ends with WHERE deleted_at IS NULL.'],
      skills: ['schema-design'],
      explanation:
        'The partial index moves the soft-delete rule into the database, where every code path (including a future admin tool) must respect it. The restore test shows the flip side: un-deleting is itself a write that can violate uniqueness and must be handled.',
    }),
    fnEx({
      slug: 'stamp-record',
      title: 'Server-owned timestamps',
      prompt: code`
        Export \`stampRecord(input, existing, now)\` returning a new object:
        - copy the fields of \`input\` **except** the server-owned keys \`id\`, \`createdAt\`, \`updatedAt\`, \`deletedAt\` (clients may not set them);
        - if \`existing\` is \`null\` (a create): add \`createdAt: now\` and \`updatedAt: now\`;
        - otherwise (an update): start from \`existing\`, apply the copied fields, keep \`existing.createdAt\` and set \`updatedAt: now\`.
        Do not mutate either argument. \`now\` comes from an injected clock.
      `,
      fn: 'stampRecord',
      cases: [
        { args: [{ title: 'Plan' }, null, 100], expect: { title: 'Plan', createdAt: 100, updatedAt: 100 } },
        { args: [{ title: 'Plan', id: 9, createdAt: 1, updatedAt: 2, deletedAt: 3 }, null, 100], expect: { title: 'Plan', createdAt: 100, updatedAt: 100 } },
        { args: [{ title: 'B', createdAt: 1 }, { id: 1, title: 'A', done: false, createdAt: 100, updatedAt: 100 }, 250], expect: { id: 1, title: 'B', done: false, createdAt: 100, updatedAt: 250 } },
        { args: [{}, { id: 2, title: 'A', createdAt: 5, updatedAt: 5 }, 6], expect: { id: 2, title: 'A', createdAt: 5, updatedAt: 6 } },
        { args: [{ id: 99, done: true }, { id: 3, done: false, createdAt: 1, updatedAt: 1 }, 7], expect: { id: 3, done: true, createdAt: 1, updatedAt: 7 } },
      ],
      starter: S('stampRecord(input, existing, now)'),
      solution: code`
        const SERVER_OWNED = ['id', 'createdAt', 'updatedAt', 'deletedAt'];
        export function stampRecord(input, existing, now) {
          const fields = {};
          for (const [k, v] of Object.entries(input)) if (!SERVER_OWNED.includes(k)) fields[k] = v;
          if (existing === null) return { ...fields, createdAt: now, updatedAt: now };
          return { ...existing, ...fields, createdAt: existing.createdAt, updatedAt: now };
        }
      `,
      hints: ['Filter the input keys first.', 'Spread existing, then the filtered fields, then the timestamps.'],
      skills: ['crud-validation', 'immutability'],
      explanation:
        'Timestamps are facts the server records, not data the client supplies. Stripping server-owned keys stops a client from back-dating a record or "un-deleting" it through a PATCH, and the injected now makes the result deterministic.',
    }),
    codeEx({
      slug: 'soft-delete-restore',
      title: 'Soft delete and restore',
      prompt:
        'The tests create the schema from the lesson and two live users (ids 1 and 2). Export:\n' +
        '- `softDelete(db, clock, id)`: set `deleted_at` and `updated_at` to `clock.now()` only if the user is live; return `true` if a row was deleted, `false` otherwise (missing or already deleted).\n' +
        "- `restore(db, clock, id)`: clear `deleted_at` and set `updated_at` only if the user is deleted; return `true`/`false` the same way. If another live user now holds the email, throw `Error('email taken')` (catch the UNIQUE error).",
      starter: S('softDelete(db, clock, id)') + '\n' + S('restore(db, clock, id)'),
      solution: code`
        export function softDelete(db, clock, id) {
          const now = clock.now();
          return db.prepare('UPDATE users SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL').run(now, now, id).changes === 1;
        }
        export function restore(db, clock, id) {
          try {
            return db.prepare('UPDATE users SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL').run(clock.now(), id).changes === 1;
          } catch (err) {
            if (String(err.message).includes('UNIQUE')) throw new Error('email taken');
            throw err;
          }
        }
      `,
      tests: [
        t('delete once, restore once', `${U} ${CLOCK} assert.equal(typeof mod.softDelete, 'function', 'export softDelete'); assert.equal(typeof mod.restore, 'function', 'export restore');
          const clock = makeClock(100);
          assert.equal(mod.softDelete(db, clock, 1), true);
          assert.deepStrictEqual(plain(db.prepare('SELECT deleted_at, updated_at FROM users WHERE id = 1').get()), { deleted_at: 100, updated_at: 100 });
          clock.advance(10);
          assert.equal(mod.softDelete(db, clock, 1), false, 'already deleted');
          assert.equal(db.prepare('SELECT deleted_at FROM users WHERE id = 1').get().deleted_at, 100, 'keep the original deletion time');
          assert.equal(mod.softDelete(db, clock, 99), false, 'missing');
          clock.advance(40);
          assert.equal(mod.restore(db, clock, 1), true);
          assert.deepStrictEqual(plain(db.prepare('SELECT deleted_at, updated_at FROM users WHERE id = 1').get()), { deleted_at: null, updated_at: 150 });
          assert.equal(mod.restore(db, clock, 1), false, 'not deleted');
          assert.equal(mod.restore(db, clock, 2), false);`),
        t('restore into a taken email', `${U} ${CLOCK} const clock = makeClock(5);
          mod.softDelete(db, clock, 1);
          db.exec("INSERT INTO users(id, email, name, created_at, updated_at) VALUES (3, 'ana@x.com', 'New Ana', 6, 6)");
          assert.throws(() => mod.restore(db, clock, 1), /email taken/);
          assert.equal(db.prepare('SELECT deleted_at FROM users WHERE id = 1').get().deleted_at, 5);`),
        t("only the target row changes", `${U} ${CLOCK} const clock = makeClock(50); assert.equal(mod.softDelete(db, clock, 2), true); assert.deepStrictEqual(plain(db.prepare('SELECT id, deleted_at, updated_at FROM users ORDER BY id').all()), [{ id: 1, deleted_at: null, updated_at: 1 }, { id: 2, deleted_at: 50, updated_at: 50 }]); clock.advance(10); assert.equal(mod.restore(db, clock, 1), false); assert.equal(db.prepare('SELECT updated_at FROM users WHERE id = 1').get().updated_at, 1, 'a refused restore changes nothing'); assert.equal(mod.restore(db, clock, 2), true); assert.equal(db.prepare('SELECT updated_at FROM users WHERE id = 2').get().updated_at, 60);`),
      ],
      hints: ['Put the state check in the WHERE clause and read .changes.', 'Wrap the restore UPDATE in try/catch and look for UNIQUE in the message.'],
      skills: ['schema-design'],
      explanation:
        'Guarding on the current state in the WHERE clause makes both operations idempotent and race-safe: two concurrent deletes cannot both "win". Translating the UNIQUE error into a domain error gives the API a clean 409 instead of a 500.',
    }),
    fnEx({
      slug: 'diff-fields',
      title: 'Field-level diff for the audit log',
      prompt: code`
        Export \`diffFields(before, after)\`: for every key present in either object (except \`updatedAt\`), if the values differ (compare with \`JSON.stringify\` so arrays and objects compare by content), include \`key: { from, to }\`, using \`null\` for a missing side. Return an object whose keys are in sorted order (\`{}\` if nothing changed).
      `,
      fn: 'diffFields',
      cases: [
        { args: [{ name: 'Ana', email: 'a@x.com' }, { name: 'Ana', email: 'b@x.com' }], expect: { email: { from: 'a@x.com', to: 'b@x.com' } } },
        { args: [{ title: 'A', tags: ['x'] }, { title: 'A', tags: ['x'] }], expect: {} },
        { args: [{ title: 'A', tags: ['x'], updatedAt: 1 }, { title: 'B', tags: ['x', 'y'], updatedAt: 2 }], expect: { tags: { from: ['x'], to: ['x', 'y'] }, title: { from: 'A', to: 'B' } } },
        { args: [{ a: 1 }, { b: 2 }], expect: { a: { from: 1, to: null }, b: { from: null, to: 2 } } },
        { args: [{ done: false }, { done: 0 }], expect: { done: { from: false, to: 0 } } },
      ],
      starter: S('diffFields(before, after)'),
      solution: code`
        export function diffFields(before, after) {
          const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => k !== 'updatedAt').sort();
          const out = {};
          for (const k of keys) {
            const from = k in before ? before[k] : null;
            const to = k in after ? after[k] : null;
            if (JSON.stringify(from) !== JSON.stringify(to)) out[k] = { from, to };
          }
          return out;
        }
      `,
      hints: ['Union the keys with a Set, drop updatedAt, sort.', 'JSON.stringify compares arrays by content.'],
      skills: ['data-transformation'],
      explanation:
        'Storing only changed fields keeps audit rows small and makes "who changed the email?" a direct lookup. Ignoring updatedAt avoids an entry that always "changes"; the stringify comparison treats false and 0 as different, which a loose == would not.',
    }),
    codeEx({
      slug: 'audited-update',
      title: 'Update with an audit row in one transaction',
      reviewOf: ref(M, 'deletes-history', 'user-repo'),
      prompt:
        'The tests create the full schema from the lesson (users + audit_log) and two live users. Export `auditedUpdate(db, clock, actor, id, patch)`, all in one transaction:\n' +
        "- read the **live** user; throw `Error('not found')` if missing or deleted;\n" +
        '- compute changes for `email` and `name` only (other patch keys are ignored), as `{ field: { from, to } }` with keys in that order, skipping values that did not change;\n' +
        '- if nothing changed, write nothing and return `{ changed: false }`;\n' +
        "- otherwise update the row (`updated_at = clock.now()`), insert an audit row (`entity 'user'`, `action 'update'`, `changes` as JSON, `at` = the same time) and return `{ changed: true, changes }`;\n" +
        '- roll back on any error (for example a UNIQUE violation on email) and rethrow.',
      starter: S('auditedUpdate(db, clock, actor, id, patch)'),
      solution: code`
        export function auditedUpdate(db, clock, actor, id, patch) {
          db.exec('BEGIN');
          try {
            const row = db.prepare('SELECT email, name FROM users WHERE id = ? AND deleted_at IS NULL').get(id);
            if (!row) throw new Error('not found');
            const changes = {};
            for (const key of ['email', 'name']) {
              if (key in patch && patch[key] !== row[key]) changes[key] = { from: row[key], to: patch[key] };
            }
            if (Object.keys(changes).length === 0) {
              db.exec('COMMIT');
              return { changed: false };
            }
            const now = clock.now();
            const email = changes.email ? changes.email.to : row.email;
            const name = changes.name ? changes.name.to : row.name;
            db.prepare('UPDATE users SET email = ?, name = ?, updated_at = ? WHERE id = ?').run(email, name, now, id);
            db.prepare("INSERT INTO audit_log(entity, entity_id, actor, action, changes, at) VALUES ('user', ?, ?, 'update', ?, ?)").run(id, actor, JSON.stringify(changes), now);
            db.exec('COMMIT');
            return { changed: true, changes };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('records exactly the changed fields', `${U} ${CLOCK} assert.equal(typeof mod.auditedUpdate, 'function', 'export auditedUpdate');
          const clock = makeClock(500);
          assert.deepStrictEqual(mod.auditedUpdate(db, clock, 'admin:1', 1, { name: 'Ana B', email: 'ana@x.com', role: 'owner' }), { changed: true, changes: { name: { from: 'Ana', to: 'Ana B' } } });
          assert.deepStrictEqual(plain(db.prepare('SELECT name, updated_at FROM users WHERE id = 1').get()), { name: 'Ana B', updated_at: 500 });
          assert.deepStrictEqual(plain(db.prepare('SELECT entity, entity_id, actor, action, changes, at FROM audit_log').all()), [{ entity: 'user', entity_id: 1, actor: 'admin:1', action: 'update', changes: '{"name":{"from":"Ana","to":"Ana B"}}', at: 500 }]);
          clock.advance(5);
          assert.deepStrictEqual(mod.auditedUpdate(db, clock, 'user:2', 2, { email: 'b2@x.com', name: 'Benny' }), { changed: true, changes: { email: { from: 'ben@x.com', to: 'b2@x.com' }, name: { from: 'Ben', to: 'Benny' } } });
          assert.equal(db.prepare('SELECT changes FROM audit_log WHERE entity_id = 2').get().changes, '{"email":{"from":"ben@x.com","to":"b2@x.com"},"name":{"from":"Ben","to":"Benny"}}');`),
        t('no-op, missing, deleted and rollback', `${U} ${CLOCK} const clock = makeClock(9);
          assert.deepStrictEqual(mod.auditedUpdate(db, clock, 'a', 1, { name: 'Ana' }), { changed: false });
          assert.equal(db.prepare('SELECT updated_at FROM users WHERE id = 1').get().updated_at, 1, 'no-op must not touch updated_at');
          assert.throws(() => mod.auditedUpdate(db, clock, 'a', 99, { name: 'X' }), /not found/);
          db.exec('UPDATE users SET deleted_at = 3 WHERE id = 2');
          assert.throws(() => mod.auditedUpdate(db, clock, 'a', 2, { name: 'X' }), /not found/);
          db.exec('UPDATE users SET deleted_at = NULL WHERE id = 2');
          assert.throws(() => mod.auditedUpdate(db, clock, 'a', 2, { email: 'ana@x.com', name: 'Clash' }), /UNIQUE/);
          ${USABLE}
          assert.equal(db.prepare('SELECT name FROM users WHERE id = 2').get().name, 'Ben');
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n, 0);`),
        t("an email-only change keeps the name; ignored keys alone are a no-op", `${U} ${CLOCK} const clock = makeClock(70); assert.deepStrictEqual(mod.auditedUpdate(db, clock, 'u', 2, { email: 'ben2@x.com' }), { changed: true, changes: { email: { from: 'ben@x.com', to: 'ben2@x.com' } } }); assert.deepStrictEqual(plain(db.prepare('SELECT email, name, updated_at FROM users WHERE id = 2').get()), { email: 'ben2@x.com', name: 'Ben', updated_at: 70 }); assert.deepStrictEqual(mod.auditedUpdate(db, clock, 'u', 1, { role: 'admin' }), { changed: false }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n, 1);`),
      ],
      hints: ['Read the row and compute the diff inside BEGIN.', 'Use one clock.now() for updated_at and the audit row.', 'ROLLBACK in catch, then rethrow.'],
      skills: ['sql-transactions', 'schema-design'],
      explanation:
        'Writing the change and its audit row in one transaction guarantees the history matches the data: a UNIQUE failure rolls back both. Diffing against the row read inside the transaction (not a copy the client sent) means the "from" values are the real previous state.',
    }),
    fnEx({
      slug: 'state-at',
      title: 'Reconstruct a record from its history',
      prompt: code`
        An audit history lets you answer "what did this record look like at time T?". Export \`stateAt(entries, at)\`. \`entries\` is chronological: \`[{ action, changes, at }]\` where \`action\` is \`'create' | 'update' | 'delete' | 'restore'\` and \`changes\` is \`{ field: { from, to } }\`.
        Apply every entry with \`entry.at <= at\`: \`create\` starts a fresh \`{}\` and applies its changes, \`update\` applies its changes (\`state[field] = to\`), \`delete\` marks the record deleted, \`restore\` un-marks it. Return the fields object, or \`null\` if the record did not exist yet or was deleted at that time.
      `,
      fn: 'stateAt',
      cases: (() => {
        const h = [
          { action: 'create', changes: { name: { from: null, to: 'Ana' }, plan: { from: null, to: 'free' } }, at: 10 },
          { action: 'update', changes: { plan: { from: 'free', to: 'pro' } }, at: 20 },
          { action: 'delete', changes: {}, at: 30 },
          { action: 'restore', changes: {}, at: 40 },
          { action: 'update', changes: { name: { from: 'Ana', to: 'Ana B' } }, at: 50 },
        ];
        return [
          { args: [h, 5], expect: null },
          { args: [h, 10], expect: { name: 'Ana', plan: 'free' } },
          { args: [h, 25], expect: { name: 'Ana', plan: 'pro' } },
          { args: [h, 35], expect: null },
          { args: [h, 45], expect: { name: 'Ana', plan: 'pro' } },
          { args: [h, 99], expect: { name: 'Ana B', plan: 'pro' } },
          { args: [[], 99], expect: null },
        ];
      })(),
      starter: S('stateAt(entries, at)'),
      solution: code`
        export function stateAt(entries, at) {
          let state = null;
          let deleted = false;
          for (const e of entries) {
            if (e.at > at) break;
            if (e.action === 'create') { state = {}; deleted = false; }
            if (e.action === 'delete') deleted = true;
            if (e.action === 'restore') deleted = false;
            if (state && (e.action === 'create' || e.action === 'update'))
              for (const [field, c] of Object.entries(e.changes)) state[field] = c.to;
          }
          return deleted ? null : state;
        }
      `,
      hints: ['Walk the entries in order and stop at the first one after `at`.', 'Track deleted as a separate flag so restore brings the old fields back.'],
      skills: ['reducers', 'data-transformation'],
      explanation:
        'This is the reducer pattern from React State applied to history: the current record is a fold over its change events. Field-level from/to entries are what make the replay possible; an audit log that only says "updated" cannot reconstruct anything.',
    }),
    codeEx({
      slug: 'user-repo',
      title: 'Challenge: an audited, soft-deleting user repository',
      difficulty: 3,
      prompt:
        'The tests create the full schema from the lesson (empty tables). Export `createUserRepo(db, clock)` returning an object. Every mutating method runs in **one transaction** with its audit row (`entity \'user\'`, `at = clock.now()`, `changes` as JSON) and rolls back on error:\n' +
        "- `create(actor, { email, name })` → the new id (a number). Sets created_at = updated_at = now. Audit `action 'create'`, changes `{ email: { from: null, to }, name: { from: null, to } }`. A live duplicate email throws `Error('email taken')`.\n" +
        "- `update(actor, id, patch)` → `true` if `email`/`name` changed, `false` if nothing changed (no audit row). Throws `Error('not found')` for missing or deleted users and `Error('email taken')` on a duplicate. Audit `action 'update'` with only the changed fields (email before name).\n" +
        "- `remove(actor, id)` → `true` if a live user was soft-deleted, else `false`. Audit `action 'delete'`, changes `{}`.\n" +
        "- `restore(actor, id)` → `true` if a deleted user was restored, else `false`; `Error('email taken')` if the email is held by a live user. Audit `action 'restore'`, changes `{}`.\n" +
        '- `get(id)` → `{ id, email, name, createdAt, updatedAt }` for live users, else `null`.\n' +
        '- `history(id)` → `[{ action, actor, at, changes }]` in insertion order with `changes` parsed.',
      starter: S('createUserRepo(db, clock)'),
      solution: code`
        export function createUserRepo(db, clock) {
          const tx = (fn) => {
            db.exec('BEGIN');
            try {
              const out = fn();
              db.exec('COMMIT');
              return out;
            } catch (err) {
              db.exec('ROLLBACK');
              if (String(err.message).includes('UNIQUE')) throw new Error('email taken');
              throw err;
            }
          };
          const audit = (id, actor, action, changes, at) =>
            db.prepare("INSERT INTO audit_log(entity, entity_id, actor, action, changes, at) VALUES ('user', ?, ?, ?, ?, ?)").run(id, actor, action, JSON.stringify(changes), at);
          return {
            create(actor, { email, name }) {
              return tx(() => {
                const now = clock.now();
                const id = Number(db.prepare('INSERT INTO users(email, name, created_at, updated_at) VALUES (?, ?, ?, ?)').run(email, name, now, now).lastInsertRowid);
                audit(id, actor, 'create', { email: { from: null, to: email }, name: { from: null, to: name } }, now);
                return id;
              });
            },
            update(actor, id, patch) {
              return tx(() => {
                const row = db.prepare('SELECT email, name FROM users WHERE id = ? AND deleted_at IS NULL').get(id);
                if (!row) throw new Error('not found');
                const changes = {};
                for (const k of ['email', 'name']) if (k in patch && patch[k] !== row[k]) changes[k] = { from: row[k], to: patch[k] };
                if (!Object.keys(changes).length) return false;
                const now = clock.now();
                db.prepare('UPDATE users SET email = ?, name = ?, updated_at = ? WHERE id = ?').run(changes.email ? changes.email.to : row.email, changes.name ? changes.name.to : row.name, now, id);
                audit(id, actor, 'update', changes, now);
                return true;
              });
            },
            remove(actor, id) {
              return tx(() => {
                const now = clock.now();
                const ok = db.prepare('UPDATE users SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL').run(now, now, id).changes === 1;
                if (ok) audit(id, actor, 'delete', {}, now);
                return ok;
              });
            },
            restore(actor, id) {
              return tx(() => {
                const now = clock.now();
                const ok = db.prepare('UPDATE users SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL').run(now, id).changes === 1;
                if (ok) audit(id, actor, 'restore', {}, now);
                return ok;
              });
            },
            get(id) {
              const r = db.prepare('SELECT id, email, name, created_at, updated_at FROM users WHERE id = ? AND deleted_at IS NULL').get(id);
              return r ? { id: r.id, email: r.email, name: r.name, createdAt: r.created_at, updatedAt: r.updated_at } : null;
            },
            history(id) {
              return db.prepare("SELECT action, actor, at, changes FROM audit_log WHERE entity = 'user' AND entity_id = ? ORDER BY id").all(id)
                .map((r) => ({ action: r.action, actor: r.actor, at: r.at, changes: JSON.parse(r.changes) }));
            },
          };
        }
      `,
      tests: [
        t('full lifecycle with history', `${withSchema(USERS_SQL)} ${CLOCK} assert.equal(typeof mod.createUserRepo, 'function', 'export createUserRepo');
          const clock = makeClock(100); const repo = mod.createUserRepo(db, clock);
          const id = repo.create('admin', { email: 'ana@x.com', name: 'Ana' });
          assert.equal(typeof id, 'number');
          assert.deepStrictEqual(plain(repo.get(id)), { id, email: 'ana@x.com', name: 'Ana', createdAt: 100, updatedAt: 100 });
          clock.advance(10); assert.equal(repo.update('ana', id, { name: 'Ana B' }), true);
          assert.equal(repo.update('ana', id, { name: 'Ana B' }), false);
          clock.advance(10); assert.equal(repo.remove('admin', id), true);
          assert.equal(repo.remove('admin', id), false);
          assert.equal(repo.get(id), null);
          clock.advance(10); assert.equal(repo.restore('support', id), true);
          assert.equal(repo.restore('support', id), false);
          assert.deepStrictEqual(plain(repo.get(id)), { id, email: 'ana@x.com', name: 'Ana B', createdAt: 100, updatedAt: 130 });
          assert.deepStrictEqual(plain(repo.history(id)), [
            { action: 'create', actor: 'admin', at: 100, changes: { email: { from: null, to: 'ana@x.com' }, name: { from: null, to: 'Ana' } } },
            { action: 'update', actor: 'ana', at: 110, changes: { name: { from: 'Ana', to: 'Ana B' } } },
            { action: 'delete', actor: 'admin', at: 120, changes: {} },
            { action: 'restore', actor: 'support', at: 130, changes: {} },
          ]);`),
        t('uniqueness, not found and rollback', `${withSchema(USERS_SQL)} ${CLOCK}
          const clock = makeClock(1); const repo = mod.createUserRepo(db, clock);
          const a = repo.create('x', { email: 'a@x.com', name: 'A' });
          const b = repo.create('x', { email: 'b@x.com', name: 'B' });
          assert.throws(() => repo.create('x', { email: 'a@x.com', name: 'A2' }), /email taken/);
          ${USABLE}
          assert.throws(() => repo.update('x', b, { email: 'a@x.com' }), /email taken/);
          assert.throws(() => repo.update('x', 999, { name: 'Z' }), /not found/);
          repo.remove('x', a);
          assert.throws(() => repo.update('x', a, { name: 'Z' }), /not found/);
          const a2 = repo.create('x', { email: 'a@x.com', name: 'A again' });
          assert.notEqual(a2, a);
          assert.throws(() => repo.restore('x', a), /email taken/);
          ${USABLE}
          assert.equal(repo.get(a), null);
          assert.deepStrictEqual(plain(repo.history(a)).map((h) => h.action), ['create', 'delete']);
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n, 4);
          assert.deepStrictEqual(plain(repo.history(12345)), []);`),
        t("ids increase, email changes are audited, missing ids are false", `${withSchema(USERS_SQL)} ${CLOCK} const clock = makeClock(10); const repo = mod.createUserRepo(db, clock); const a = repo.create('x', { email: 'a@x.com', name: 'A' }); const b = repo.create('x', { email: 'b@x.com', name: 'B' }); assert.ok(b > a); clock.advance(5); assert.equal(repo.update('me', a, { email: 'new@x.com' }), true); assert.deepStrictEqual(plain(repo.get(a)), { id: a, email: 'new@x.com', name: 'A', createdAt: 10, updatedAt: 15 }); assert.deepStrictEqual(plain(repo.history(a))[1], { action: 'update', actor: 'me', at: 15, changes: { email: { from: 'a@x.com', to: 'new@x.com' } } }); assert.equal(repo.remove('x', 999), false); assert.equal(repo.restore('x', 999), false); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n, 3);`),
      ],
      hints: [
        'Write a small tx(fn) helper: BEGIN, run fn, COMMIT; ROLLBACK and translate UNIQUE errors in catch.',
        'Guard state changes in the WHERE clause (deleted_at IS NULL / IS NOT NULL) and only audit when changes === 1.',
        'lastInsertRowid gives the new id; wrap it in Number().',
      ],
      skills: ['sql-transactions', 'schema-design'],
      explanation:
        'The repository is the one place that knows the soft-delete convention, the timestamp rules and the audit format, so no caller can forget them. Every state change and its audit row commit together, and the partial unique index plus error translation turn races on email into clean domain errors.',
    }),
    writtenEx({
      slug: 'review-delete-pr',
      title: 'Design review: account deletion PR',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'schema-design'],
      prompt: code`
        A PR adds "delete my account" to a SaaS app with 400k users:

        \`\`\`js
        // schema: users(id, email TEXT UNIQUE, name, updated_at)
        app.delete('/me', async (req, res) => {
          await db.run('DELETE FROM users WHERE id = ?', req.user.id);
          await db.run('INSERT INTO audit(msg) VALUES (?)', 'user deleted');
          res.status(204).end();
        });
        app.patch('/me', async (req, res) => {
          await db.run('UPDATE users SET name = ?, updated_at = ? WHERE id = ?', req.body.name, req.body.updated_at ?? Date.now(), req.user.id);
          res.json({ ok: true });
        });
        \`\`\`

        Product wants a 14-day undo window, support wants to know who changed what, and orders reference users by id.
        Write a review: list the defects with a concrete failure scenario for each and describe the schema and code you would accept.
      `,
      starter: 'Defects:\n\nAccepted design:\n\nTests I would require:\n',
      solution: code`
        Defects:
        1. Hard DELETE: there is no undo window, and orders that reference the user either block the delete (FK) or are orphaned. Use deleted_at with a restore action and a purge job after 14 days (or on an erasure request).
        2. UNIQUE(email) with soft deletes would block re-signup; use a partial unique index WHERE deleted_at IS NULL.
        3. The audit row says "user deleted" with no actor, entity id, fields or time, and it is written outside a transaction, so it can exist without the delete (or the reverse). Write { entity, entity_id, actor, action, changes: {field:{from,to}}, at } in the same transaction.
        4. updated_at comes from the request body: a client can back-date edits. Timestamps are server-owned and come from an injected clock (one now per operation), which also makes tests deterministic.
        5. Every read path must filter deleted_at IS NULL; centralize that in the repository so login, lists and counts cannot leak deleted accounts.
        Accepted design: users(..., deleted_at) + partial unique index; repository methods remove/restore/update that guard state in the WHERE clause, write audit rows in the same transaction, strip server-owned fields from input, and use clock.now(); a daily purge job hard-deletes or anonymizes accounts deleted more than 14 days ago.
        Tests: delete then restore within the window; re-signup with the same email after delete; restore blocked when the email is taken; audit row rolled back with a failing update; client-supplied updated_at ignored.
      `,
      rubric: rubric([
        ['soft-delete', 'Replaces the hard delete with deleted_at, restore and a retention purge, citing the undo window and order references.'],
        ['partial-unique', 'Identifies that UNIQUE(email) blocks re-signup and proposes a partial unique index on live rows.'],
        ['audit-tx', 'Requires a field-level audit row (actor, entity, from/to, time) written in the same transaction as the change.'],
        ['server-timestamps', 'Rejects client-supplied updated_at and requires server timestamps from an injected clock.'],
        ['read-filter', 'Centralizes the deleted_at filter in a repository so no read path leaks deleted users.'],
        ['tests', 'Names concrete tests for restore, re-signup, rollback and timestamp handling.'],
      ]),
      hints: ['What happens to orders.user_id after the DELETE?', 'Who controls updated_at in the PATCH?'],
      explanation:
        'Deletion, history and timestamps look like small CRUD details, but each is a data-model decision that is expensive to change after launch. Every defect in this PR is prevented by one exercise in this lesson.',
    }),
  ],
);

// ---------- Lesson 2: ids and JSON columns ----------

const idsJson = lesson(
  'ids-json',
  'Choosing ids and JSON columns',
  `
## What you already know

- **SQL & Data Modeling**: \`INTEGER PRIMARY KEY\` autoincrement ids, normalized tables, joins.
- **Advanced SQL & Data Modeling**: indexes as B-trees, and when denormalizing is worth it.
- **Web Security & Auth Fundamentals**: guessable identifiers invite enumeration (IDOR), and random values must come from a real source of randomness.
- **System Design Fundamentals** (scaling writes): ids that must be generated on many machines without coordination.

## Three kinds of id

| Kind | Pros | Cons |
|---|---|---|
| Autoincrement integer | small, fast, ordered | leaks volume (\`/invoices/1042\`), enumerable, needs one central counter |
| Random UUID (v4) | unguessable, made anywhere | 16 random bytes scatter inserts across the index (poor locality), not time-ordered |
| Sortable id (ULID / UUIDv7 style) | made anywhere, time-ordered, index-friendly | reveals creation time, slightly longer |

A **ULID-style** id is 48 bits of milliseconds followed by 80 random bits, written in Crockford base32 (\`0123456789ABCDEFGHJKMNPQRSTVWXYZ\`, no I, L, O, U). The time comes first, so **string order equals creation order** and new rows land at the end of the index like an autoincrement. In this course the time and randomness are **injected** (\`clock.now()\`, \`rng()\`), so ids are deterministic in tests; production code would use \`crypto.getRandomValues\`.

## JSON columns vs tables

A JSON column (\`prefs TEXT\` holding \`{"theme":"dark"}\`) is great for small, schemaless, read-together data: user preferences, integration settings. It is a poor fit when you **filter, join, aggregate or enforce constraints** on the values. Tags stored as a JSON array cannot have a foreign key, cannot be renamed in one place and need \`json_each\` scans to search. SQLite can still query JSON with \`json_extract\`, and the database will not validate the shape, so **your code must**.

### Worked example: encoding the time part

\`\`\`js
const ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function encodeTime(ms) {
  let out = '';
  for (let i = 0; i < 10; i++) {
    out = ALPH[ms % 32] + out;   // lowest 5 bits become the rightmost char
    ms = Math.floor(ms / 32);    // shift right by 5 bits
  }
  return out;
}
encodeTime(1760000000000); // '${encodeTimeRef(1760000000000)}'
\`\`\`

Ten base32 characters hold 50 bits, enough for 48 bits of milliseconds (good until the year 10889). The loop peels off 5 bits at a time from the right and pads with \`0\`, so every timestamp has the same width and string comparison matches numeric comparison.

### Common mistakes

- Exposing autoincrement ids in public URLs and relying on them being hard to guess.
- Random v4 UUIDs as the clustered primary key of a hot, append-heavy table.
- Two ids made in the same millisecond that sort in the wrong order (fixed by a monotonic generator).
- Storing a list you need to filter by (tags, assignees) in a JSON column, then writing \`LIKE '%"urgent"%'\`.
- Interpolating a user-supplied JSON path into SQL instead of binding it as a parameter.
`,
  [
    quiz({
      slug: 'quiz-autoinc-leak',
      prompt: 'Your public invoice URLs look like /invoices/1042. A competitor creates an invoice on Monday (id 1042) and another on Friday (id 1342). What have you leaked, and what is the usual fix?',
      options: [
        'Your invoice volume (about 300 a week); expose a non-sequential public id and keep the integer internally',
        'Nothing, ids are meaningless',
        'Customer passwords',
        'The address and port of the database server; fix it by serving every invoice page and API over HTTPS only',
      ],
      answer: 0,
      hints: ['Subtract the two ids.'],
      explanation:
        'Sequential ids are a business-intelligence leak (the "German tank problem") and make enumeration attacks trivial if authorization is ever missing. Many apps keep an integer primary key for joins and add a unique public id column for URLs.',
    }),
    quiz({
      slug: 'quiz-uuid-locality',
      prompt: 'An events table receives 5,000 inserts per second with a random UUIDv4 primary key. Write latency grows as the table gets large. Why?',
      options: [
        'Random keys land all over the B-tree, so each insert touches a different, possibly uncached page; time-ordered ids append',
        'UUIDs are strings, and databases cannot index strings',
        'UUIDv4 generation is slow',
        'Random ids collide so often at this volume that inserts hit UNIQUE violations every few seconds and must be retried by the app',
      ],
      answer: 0,
      hints: ['Think about where each new key goes in a sorted index.'],
      skills: ['scalability'],
      explanation:
        'Index locality matters at scale. Sequential or time-prefixed keys keep the "hot" part of the index small and cached; random keys spread writes over the whole tree, causing page splits and cache misses. UUIDv7 and ULID exist for exactly this reason.',
    }),
    quiz({
      slug: 'quiz-ulid-sort',
      prompt: "Two ULID-style ids are '01JAB3XK2F...' and '01JAB3XK2G...' (same first 9 characters). What can you conclude without decoding them?",
      options: [
        'The second was created at the same time or later: the timestamp prefix compares in creation order',
        'Nothing, the characters are random',
        'They were created on different machines',
        'The first was created later, because F sorts before G and ULIDs compare the random part before the time',
      ],
      answer: 0,
      hints: ['The first 10 characters are the timestamp, most significant first.'],
      explanation:
        'Fixed-width, big-endian base32 makes lexicographic order equal numeric order of the timestamp. That is what lets you use these ids as a keyset pagination cursor or a natural "newest first" sort.',
    }),
    quiz({
      slug: 'quiz-json-vs-table',
      prompt: 'Which data belongs in a JSON column rather than a separate table?',
      options: [
        'A per-user UI preferences blob (theme, density, collapsed panels) that is always read and written as a whole',
        'Task assignees that you filter by ("my tasks") and that must always reference real user rows in the database',
        'Order line items that reports sum by product',
        'Tags that admins rename across the whole workspace',
      ],
      answer: 0,
      hints: ['Ask: will you ever filter, join, aggregate or constrain on the values?'],
      skills: ['schema-design'],
      explanation:
        'Preferences are opaque to the rest of the system, so a JSON column keeps them simple. The other three are queried, aggregated or referenced; a normalized table gives you indexes, foreign keys and one place to rename.',
    }),
    outputEx({
      slug: 'output-crockford-order',
      prompt: 'Predict exactly what this prints.',
      code: code`
        const ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
        function encodeTime(ms) {
          let out = '';
          for (let i = 0; i < 10; i++) { out = ALPH[ms % 32] + out; ms = Math.floor(ms / 32); }
          return out;
        }
        console.log(encodeTime(31), encodeTime(32), encodeTime(1023));
        const ids = [1000, 99, 1024].map(encodeTime).sort();
        console.log(ids.join(' '));
      `,
      difficulty: 2,
      hints: ['31 is the last single-digit value; 32 rolls over to "10".', '1023 = 31 * 32 + 31.'],
      explanation:
        '31 is "Z", 32 is "10" and 1023 is "ZZ", each left-padded with zeros to 10 characters. Because the width is fixed, the default string sort orders the ids exactly by their numeric timestamps: 99, 1000, 1024.',
    }),
    fnEx({
      slug: 'encode-time',
      title: 'Encode a timestamp in Crockford base32',
      prompt: code`
        Export \`encodeTime(ms)\`: encode a millisecond timestamp as exactly 10 Crockford base32 characters (\`0123456789ABCDEFGHJKMNPQRSTVWXYZ\`), most significant first, left-padded with \`0\`. Return \`null\` unless \`ms\` is an integer with \`0 <= ms < 2 ** 48\`.
      `,
      fn: 'encodeTime',
      cases: [0, 1, 31, 32, 1760000000000, 2 ** 48 - 1].map((ms) => ({ args: [ms], expect: encodeTimeRef(ms) }))
        .concat([{ args: [-1], expect: null }, { args: [1.5], expect: null }, { args: [2 ** 48], expect: null }]),
      starter: S('encodeTime(ms)'),
      solution: code`
        const ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
        export function encodeTime(ms) {
          if (!Number.isInteger(ms) || ms < 0 || ms >= 2 ** 48) return null;
          let out = '';
          for (let i = 0; i < 10; i++) {
            out = ALPH[ms % 32] + out;
            ms = Math.floor(ms / 32);
          }
          return out;
        }
      `,
      hints: ['Take ms % 32 for the rightmost character, then divide by 32.', 'Loop exactly 10 times so the result is padded.'],
      explanation:
        'Math.floor division keeps this exact for 48-bit numbers (well within Number.MAX_SAFE_INTEGER), while bitwise operators would truncate to 32 bits. Fixed width is the property that makes the ids sortable as strings.',
    }),
    fnEx({
      slug: 'decode-time',
      title: 'Decode the time from a sortable id',
      prompt: code`
        Export \`decodeTime(id)\`: read the first 10 characters of a ULID-style id as Crockford base32 (case-insensitive) and return the millisecond timestamp. Return \`null\` if \`id\` is not a string, is shorter than 10 characters, or has a character outside the alphabet in those 10.
      `,
      fn: 'decodeTime',
      cases: [
        { args: [encodeTimeRef(1760000000000) + 'ABCDEFGHJKMNPQRS'], expect: 1760000000000 },
        { args: [encodeTimeRef(0)], expect: 0 },
        { args: [encodeTimeRef(123456789).toLowerCase() + 'zz'], expect: 123456789 },
        { args: ['01JAB'], expect: null },
        { args: ['01JAB3XK2U00000000'], expect: null },
        { args: [42], expect: null },
      ],
      starter: S('decodeTime(id)'),
      solution: code`
        const ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
        export function decodeTime(id) {
          if (typeof id !== 'string' || id.length < 10) return null;
          let ms = 0;
          for (const ch of id.slice(0, 10).toUpperCase()) {
            const v = ALPH.indexOf(ch);
            if (v < 0) return null;
            ms = ms * 32 + v;
          }
          return ms;
        }
      `,
      hints: ['Upper-case the first 10 characters.', 'ms = ms * 32 + ALPH.indexOf(ch); bail out on -1.'],
      explanation:
        'Decoding lets support tools and logs show when a record was created straight from its id. It also shows the privacy tradeoff: anyone holding a sortable id knows its creation time, which is fine for orders but maybe not for anonymous reports.',
    }),
    codeEx({
      slug: 'make-ulid',
      title: 'Generate sortable ids from an injected clock and rng',
      reviewOf: ref(M, 'ids-json', 'monotonic-ulid'),
      prompt: code`
        Export \`makeUlid(clock, rng)\` returning a function \`next()\` that builds a 26-character id: the 10-character Crockford base32 encoding of \`clock.now()\` followed by 16 random characters, each \`ALPH[Math.floor(rng() * 32)]\` (call \`rng\` 16 times per id, left to right).
        \`clock.now()\` returns integer ms; \`rng()\` returns a number in [0, 1). Both are injected so tests are deterministic.
      `,
      starter: S('makeUlid(clock, rng)'),
      solution: code`
        const ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
        function encodeTime(ms) {
          let out = '';
          for (let i = 0; i < 10; i++) { out = ALPH[ms % 32] + out; ms = Math.floor(ms / 32); }
          return out;
        }
        export function makeUlid(clock, rng) {
          return function next() {
            let rand = '';
            for (let i = 0; i < 16; i++) rand += ALPH[Math.floor(rng() * 32)];
            return encodeTime(clock.now()) + rand;
          };
        }
      `,
      tests: [
        t('time prefix and random suffix', `${CLOCK} ${SEQ} assert.equal(typeof mod.makeUlid, 'function', 'export makeUlid');
          const clock = makeClock(1760000000000); const next = mod.makeUlid(clock, seqRandom([0, 0.5, 0.99]));
          const id = next();
          assert.equal(id.length, 26);
          assert.equal(id, ${JSON.stringify(encodeTimeRef(1760000000000) + '0GZ0GZ0GZ0GZ0GZ0')});
          clock.advance(1);
          const id2 = next();
          assert.equal(id2, ${JSON.stringify(encodeTimeRef(1760000000001) + 'GZ0GZ0GZ0GZ0GZ0G')});
          assert.ok(id2 > id, 'later ids sort after earlier ids');`),
        t('ids from different times sort by time', `${CLOCK} ${SEQ}
          const clock = makeClock(0); const next = mod.makeUlid(clock, seqRandom([0.999, 0.001]));
          const out = [];
          for (const ms of [5, 1023, 32, 1700000000000]) { clock.set(ms); out.push(next()); }
          assert.deepStrictEqual(out.map((s) => s.slice(0, 10)), ${JSON.stringify([5, 1023, 32, 1700000000000].map(encodeTimeRef))});
          assert.deepStrictEqual([...out].sort(), [out[0], out[2], out[1], out[3]]);
          assert.ok(out.every((s) => /^[0-9A-HJKMNP-TV-Z]{26}$/.test(s)), 'only Crockford characters');`),
        t("rng is read 16 times per id, left to right", `${CLOCK} let calls = 0; const rng = () => (calls++ % 32) / 32; const next = mod.makeUlid(makeClock(0), rng); assert.equal(next(), '0000000000' + '0123456789ABCDEF'); assert.equal(calls, 16); assert.equal(next(), '0000000000' + 'GHJKMNPQRSTVWXYZ'); assert.equal(calls, 32);`),
      ],
      hints: ['Reuse encodeTime from the previous exercise.', 'Math.floor(rng() * 32) is an index from 0 to 31.'],
      skills: ['schema-design'],
      explanation:
        'Any server can mint these ids without a central counter, and they still insert at the end of the index. Injecting the clock and the random source is what makes the exact output testable; production would pass a crypto-backed rng.',
    }),
    codeEx({
      slug: 'json-pref-query',
      title: 'Query a JSON column safely',
      prompt:
        'The tests create `users(id INTEGER PRIMARY KEY, prefs TEXT NOT NULL)` where `prefs` holds JSON such as `{"theme":"dark","pageSize":50}`.\n\n' +
        "Export `usersWithPref(db, key, value)` returning the ids (ascending) of users whose `prefs.<key>` equals `value` (a string or number). Use SQLite's `json_extract(prefs, ?)` with the path `'$.' + key` **bound as a parameter**. Throw `Error('bad key')` unless `key` matches `/^[A-Za-z_]+$/`.",
      starter: S('usersWithPref(db, key, value)'),
      solution: code`
        export function usersWithPref(db, key, value) {
          if (typeof key !== 'string' || !/^[A-Za-z_]+$/.test(key)) throw new Error('bad key');
          return db.prepare('SELECT id FROM users WHERE json_extract(prefs, ?) = ? ORDER BY id').all('$.' + key, value).map((r) => r.id);
        }
      `,
      tests: [
        t('matches by JSON field', `${withSchema('CREATE TABLE users(id INTEGER PRIMARY KEY, prefs TEXT NOT NULL)')} db.exec(${JSON.stringify("INSERT INTO users VALUES (1, '{\"theme\":\"dark\",\"pageSize\":50}'), (2, '{\"theme\":\"light\"}'), (3, '{\"theme\":\"dark\",\"pageSize\":20}'), (4, '{}')")});
          assert.equal(typeof mod.usersWithPref, 'function', 'export usersWithPref');
          assert.deepStrictEqual(plain(mod.usersWithPref(db, 'theme', 'dark')), [1, 3]);
          assert.deepStrictEqual(plain(mod.usersWithPref(db, 'theme', 'light')), [2]);
          assert.deepStrictEqual(plain(mod.usersWithPref(db, 'pageSize', 20)), [3]);
          assert.deepStrictEqual(plain(mod.usersWithPref(db, 'missing', 'x')), []);`),
        t('rejects unsafe keys', `${withSchema('CREATE TABLE users(id INTEGER PRIMARY KEY, prefs TEXT NOT NULL)')} db.exec(${JSON.stringify("INSERT INTO users VALUES (1, '{\"theme\":\"dark\"}')")});
          for (const k of ["theme') OR 1=1 --", 'a.b', '', 'th3me']) assert.throws(() => mod.usersWithPref(db, k, 'dark'), /bad key/);`),
        t("ids come back ascending and keys may contain underscores", `${withSchema("CREATE TABLE users(id INTEGER PRIMARY KEY, prefs TEXT NOT NULL)")} const ins = db.prepare('INSERT INTO users VALUES (?, ?)'); for (const [id, p] of [[9, '{"dark_mode":1}'], [2, '{"dark_mode":1}'], [5, '{"dark_mode":0}'], [7, '{"dark_mode":1,"x":2}']]) ins.run(id, p); assert.deepStrictEqual(plain(mod.usersWithPref(db, 'dark_mode', 1)), [2, 7, 9]); assert.deepStrictEqual(plain(mod.usersWithPref(db, 'dark_mode', 0)), [5]); assert.throws(() => mod.usersWithPref(db, 'dark-mode', 1), /bad key/);`),
      ],
      hints: ['Validate the key with the regex first.', "Bind '$.' + key as the first parameter of json_extract."],
      skills: ['injection-defense', 'schema-design'],
      explanation:
        'json_extract makes ad-hoc queries on JSON possible, but each one scans every row unless you add an expression index. If you find yourself filtering on a JSON field often, that is the signal to promote it to a real column. Whitelisting the key and binding the path keeps the query injection-proof.',
    }),
    fnEx({
      slug: 'validate-prefs',
      title: 'Validate a JSON column the database will not check',
      prompt: code`
        SQLite stores whatever JSON you give it, so the app validates the shape. Export \`validatePrefs(prefs)\` returning a sorted array of error strings (\`[]\` when valid). All fields are optional:
        - \`theme\` must be \`'light'\` or \`'dark'\` → \`'theme: must be light or dark'\`
        - \`pageSize\` must be an integer from 10 to 100 → \`'pageSize: must be an integer from 10 to 100'\`
        - \`emailDigest\` must be a boolean → \`'emailDigest: must be a boolean'\`
        - any other key → \`'<key>: unknown field'\`
        If \`prefs\` is not a plain object (null, an array, a string), return \`['prefs: must be an object']\`.
      `,
      fn: 'validatePrefs',
      cases: [
        { args: [{ theme: 'dark', pageSize: 50, emailDigest: false }], expect: [] },
        { args: [{}], expect: [] },
        { args: [{ theme: 'blue', pageSize: 5 }], expect: ['pageSize: must be an integer from 10 to 100', 'theme: must be light or dark'] },
        { args: [{ pageSize: 25.5, emailDigest: 'yes', admin: true }], expect: ['admin: unknown field', 'emailDigest: must be a boolean', 'pageSize: must be an integer from 10 to 100'] },
        { args: [{ pageSize: 100, theme: 'light' }], expect: [] },
        { args: [null], expect: ['prefs: must be an object'] },
        { args: [['dark']], expect: ['prefs: must be an object'] },
      ],
      starter: S('validatePrefs(prefs)'),
      solution: code`
        export function validatePrefs(prefs) {
          if (prefs === null || typeof prefs !== 'object' || Array.isArray(prefs)) return ['prefs: must be an object'];
          const errors = [];
          for (const [k, v] of Object.entries(prefs)) {
            if (k === 'theme') { if (v !== 'light' && v !== 'dark') errors.push('theme: must be light or dark'); }
            else if (k === 'pageSize') { if (!Number.isInteger(v) || v < 10 || v > 100) errors.push('pageSize: must be an integer from 10 to 100'); }
            else if (k === 'emailDigest') { if (typeof v !== 'boolean') errors.push('emailDigest: must be a boolean'); }
            else errors.push(k + ': unknown field');
          }
          return errors.sort();
        }
      `,
      hints: ['Check for a plain object first (null and arrays are typeof "object").', 'Loop over entries with one branch per known key, then sort.'],
      skills: ['crud-validation'],
      explanation:
        'A JSON column moves schema enforcement from the database into your code, so validation must run on every write path. Rejecting unknown fields stops clients from smuggling data (like "admin": true) into a blob that some other code might later trust.',
    }),
    codeEx({
      slug: 'normalize-tags',
      title: 'Normalize a JSON tags column into tables',
      prompt:
        "The tests create `posts(id INTEGER PRIMARY KEY, title TEXT, tags TEXT NOT NULL DEFAULT '[]')` where `tags` is a JSON array of strings. Admins now need to rename tags and filter by them, so normalize. Export:\n" +
        '- `normalizeTags(db)`: in one transaction create `tags(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)` and `post_tags(post_id INTEGER NOT NULL REFERENCES posts(id), tag_id INTEGER NOT NULL REFERENCES tags(id), PRIMARY KEY(post_id, tag_id))`, then fill them from every post: tag names are trimmed and lower-cased, empty names skipped, duplicates ignored. Return the number of `post_tags` rows.\n' +
        '- `postsWithTag(db, name)`: ids (ascending) of posts having that tag (the name is trimmed and lower-cased first), using a join.',
      starter: S('normalizeTags(db)') + '\n' + S('postsWithTag(db, name)'),
      solution: code`
        export function normalizeTags(db) {
          db.exec('BEGIN');
          try {
            db.exec('CREATE TABLE tags(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE); CREATE TABLE post_tags(post_id INTEGER NOT NULL REFERENCES posts(id), tag_id INTEGER NOT NULL REFERENCES tags(id), PRIMARY KEY(post_id, tag_id));');
            const addTag = db.prepare('INSERT OR IGNORE INTO tags(name) VALUES (?)');
            const tagId = db.prepare('SELECT id FROM tags WHERE name = ?');
            const link = db.prepare('INSERT OR IGNORE INTO post_tags(post_id, tag_id) VALUES (?, ?)');
            for (const p of db.prepare('SELECT id, tags FROM posts ORDER BY id').all()) {
              for (const raw of JSON.parse(p.tags)) {
                const name = String(raw).trim().toLowerCase();
                if (!name) continue;
                addTag.run(name);
                link.run(p.id, tagId.get(name).id);
              }
            }
            const n = db.prepare('SELECT COUNT(*) AS n FROM post_tags').get().n;
            db.exec('COMMIT');
            return n;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
        export function postsWithTag(db, name) {
          return db.prepare('SELECT pt.post_id AS id FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE t.name = ? ORDER BY pt.post_id')
            .all(String(name).trim().toLowerCase()).map((r) => r.id);
        }
      `,
      tests: [
        t('builds the tables and dedupes', `${withSchema("CREATE TABLE posts(id INTEGER PRIMARY KEY, title TEXT, tags TEXT NOT NULL DEFAULT '[]')")} db.exec(${JSON.stringify("INSERT INTO posts VALUES (1, 'a', '[\"Urgent\",\"bug\"]'), (2, 'b', '[\" bug \",\"BUG\",\"\"]'), (3, 'c', '[]'), (4, 'd', '[\"ux\",\"urgent\"]')")});
          assert.equal(typeof mod.normalizeTags, 'function', 'export normalizeTags');
          assert.equal(mod.normalizeTags(db), 5);
          assert.deepStrictEqual(plain(db.prepare('SELECT name FROM tags ORDER BY name').all().map((r) => r.name)), ['bug', 'urgent', 'ux']);
          assert.deepStrictEqual(plain(mod.postsWithTag(db, 'bug')), [1, 2]);
          assert.deepStrictEqual(plain(mod.postsWithTag(db, ' URGENT ')), [1, 4]);
          assert.deepStrictEqual(plain(mod.postsWithTag(db, 'nope')), []);
          assert.throws(() => db.exec("INSERT INTO tags(name) VALUES ('bug')"), /UNIQUE/);
          assert.throws(() => db.exec('INSERT INTO post_tags VALUES (99, 1)'), /FOREIGN KEY/);`),
        t('rolls back on bad data', `${withSchema("CREATE TABLE posts(id INTEGER PRIMARY KEY, title TEXT, tags TEXT NOT NULL DEFAULT '[]')")} db.exec(${JSON.stringify("INSERT INTO posts VALUES (1, 'a', '[\"ok\"]'), (2, 'b', 'not json')")});
          assert.throws(() => mod.normalizeTags(db));
          ${USABLE}
          assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('tags', 'post_tags')").get().n, 0, 'DDL rolled back too');`),
        t("tags are shared across posts and the count is of links", `${withSchema("CREATE TABLE posts(id INTEGER PRIMARY KEY, title TEXT, tags TEXT NOT NULL DEFAULT '[]')")} const ins = db.prepare('INSERT INTO posts(id, title, tags) VALUES (?, ?, ?)'); ins.run(9, 'a', '["a","A"," a "]'); ins.run(3, 'b', '["a","b"]'); assert.equal(mod.normalizeTags(db), 3); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tags').get().n, 2); assert.deepStrictEqual(plain(mod.postsWithTag(db, 'A')), [3, 9]); assert.deepStrictEqual(plain(mod.postsWithTag(db, 'b')), [3]);`),
      ],
      hints: ['INSERT OR IGNORE handles duplicate tag names and duplicate links.', 'SQLite DDL is transactional, so CREATE TABLE inside BEGIN rolls back too.'],
      skills: ['schema-design', 'sql-joins'],
      explanation:
        'Moving tags into tables gives each tag one row (rename in one place), real foreign keys, a primary key that prevents duplicate links, and indexable lookups. Doing the conversion in one transaction means a malformed JSON value leaves the database exactly as it was.',
    }),
    codeEx({
      slug: 'monotonic-ulid',
      title: 'Challenge: monotonic sortable ids',
      difficulty: 3,
      prompt: code`
        Plain ULIDs made in the same millisecond sort randomly relative to each other, and a clock that steps backwards (NTP correction) breaks ordering. Export \`makeMonotonicUlid(clock, rng)\` returning \`next()\` such that every id is **strictly greater** than the previous one:
        - if \`clock.now()\` is greater than the last time used, use it and draw 16 fresh random characters (\`ALPH[Math.floor(rng() * 32)]\`, left to right);
        - otherwise (same millisecond **or** the clock went backwards) keep the last time and **increment** the 16-character random part as a base32 number (rightmost character first, carrying into the left);
        - if the random part is already all \`Z\`, throw \`Error('overflow')\`.
        Ids are 26 characters: 10 time characters (Crockford base32 of the time, padded) plus the random part.
      `,
      starter: S('makeMonotonicUlid(clock, rng)'),
      solution: code`
        const ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
        function encodeTime(ms) {
          let out = '';
          for (let i = 0; i < 10; i++) { out = ALPH[ms % 32] + out; ms = Math.floor(ms / 32); }
          return out;
        }
        export function makeMonotonicUlid(clock, rng) {
          let lastTime = -1;
          let rand = [];
          return function next() {
            const now = clock.now();
            if (now > lastTime) {
              lastTime = now;
              rand = [];
              for (let i = 0; i < 16; i++) rand.push(Math.floor(rng() * 32));
            } else {
              let i = 15;
              while (i >= 0 && rand[i] === 31) i--;
              if (i < 0) throw new Error('overflow');
              rand[i]++;
              for (let j = i + 1; j < 16; j++) rand[j] = 0;
            }
            return encodeTime(lastTime) + rand.map((v) => ALPH[v]).join('');
          };
        }
      `,
      tests: [
        t('same millisecond increments', `${CLOCK} ${SEQ} assert.equal(typeof mod.makeMonotonicUlid, 'function', 'export makeMonotonicUlid');
          const T = ${JSON.stringify(encodeTimeRef(1000))};
          const clock = makeClock(1000); const next = mod.makeMonotonicUlid(clock, seqRandom([0]));
          assert.equal(next(), T + '0000000000000000');
          assert.equal(next(), T + '0000000000000001');
          assert.equal(next(), T + '0000000000000002');
          clock.advance(1);
          assert.equal(next(), ${JSON.stringify(encodeTimeRef(1001))} + '0000000000000000');`),
        t('carries and survives a clock step backwards', `${CLOCK} ${SEQ}
          const clock = makeClock(2000);
          const next = mod.makeMonotonicUlid(clock, seqRandom([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.99, 0.99]));
          const a = next();
          assert.equal(a.slice(10), '00000000000000ZZ');
          clock.set(1500);
          const b = next();
          assert.equal(b, ${JSON.stringify(encodeTimeRef(2000))} + '0000000000000100', 'keep the last time, carry two places');
          assert.ok(b > a);
          const ids = [a, b];
          for (const ms of [1500, 2000, 2000, 2001, 2001, 1999]) { clock.set(ms); ids.push(next()); }
          for (let i = 1; i < ids.length; i++) assert.ok(ids[i] > ids[i - 1], 'strictly increasing at ' + i);
          assert.ok(ids.every((s) => s.length === 26));`),
        t('overflow', `${CLOCK} ${SEQ}
          const clock = makeClock(7); const next = mod.makeMonotonicUlid(clock, seqRandom([0.999]));
          assert.equal(next().slice(10), 'ZZZZZZZZZZZZZZZZ');
          assert.throws(() => next(), /overflow/);`),
      ],
      hints: [
        'Keep lastTime and the random part as an array of 16 numbers (0-31).',
        'Use the new time only when now > lastTime; otherwise increment.',
        'To increment: find the rightmost digit below 31, add 1, zero everything to its right.',
      ],
      skills: ['schema-design'],
      explanation:
        'Monotonic generation gives you the ordering guarantee of an autoincrement column without a central counter, as long as each process keeps its own state. Treating a backwards clock like "same millisecond" is the safe choice: ordering is preserved and the embedded time is at most slightly early. With 80 random bits, overflow within one millisecond is practically impossible, but the check keeps the invariant honest.',
    }),
    writtenEx({
      slug: 'design-ids-and-json',
      title: 'Design review: ids and settings for an invoicing API',
      format: 'project',
      difficulty: 2,
      skills: ['system-design', 'schema-design'],
      prompt: code`
        You are designing the data model for a multi-customer invoicing API. Facts:
        - invoices are created at up to 300 per second across 6 API servers;
        - invoice URLs are shared with end customers by email (\`/i/<id>\`);
        - the list view is "newest first" and paginates with a cursor;
        - each customer has integration settings (webhook URL, PDF template options, about 20 optional keys) that the app reads as a whole;
        - finance asks for "total invoiced per line-item product per month".

        Write a short design note: which id scheme you would use for the primary key and for public URLs, how you would store the integration settings and the line items, and what validation or indexes you would add. Justify each choice with the facts above. The app cannot run your design; this is a written exercise.
      `,
      starter: 'Ids:\n\nSettings storage:\n\nLine items:\n\nValidation and indexes:\n',
      solution: code`
        Ids: use a time-ordered, randomly suffixed id (ULID or UUIDv7) generated in the API process. Six servers can mint ids without a central counter, inserts append to the end of the primary-key index at 300/s, and "newest first" can sort or paginate by id directly (cursor = last id). Public URLs must not be guessable or reveal volume, so autoincrement integers are out; the 80 random bits of a ULID make guessing impractical, but authorization still checks the viewer on every request. If revealing the creation time in the URL matters, add a separate random public token column with a unique index.
        Settings: a JSON column on customers (settings TEXT) is a good fit: optional keys, read and written as a whole, never filtered by in queries. Validate the shape in code on every write (known keys, types, https webhook URL) because SQLite will not, and reject unknown keys.
        Line items: a normalized invoice_items table (invoice_id FK, product_id FK, quantity, unit_amount_cents) because finance aggregates by product and month; a JSON array would need json_each scans and could not reference products. Index (product_id, created_month) or feed a summary table.
        Indexes and checks: primary key on id; index (customer_id, id) for the tenant-scoped newest-first list; CHECK quantity > 0 and integer cents.
      `,
      rubric: rubric([
        ['id-scheme', 'Chooses a coordination-free, time-ordered id and explains index locality at 300 inserts/s.'],
        ['public-id', 'Rejects sequential ids for shared URLs (enumeration and volume leak) and still requires authorization.'],
        ['json-settings', 'Stores the optional, read-as-a-whole settings in a JSON column with application-side validation.'],
        ['normalize-items', 'Normalizes line items into a table because they are aggregated by product and month.'],
        ['indexes', 'Names indexes that serve the newest-first tenant list and the finance query.'],
      ]),
      hints: ['Map each fact to the property it requires: ordering, unguessability, coordination-free generation, aggregation.'],
      explanation:
        'Id and storage choices are hard to change once URLs are in customers\' inboxes and reports depend on the schema. The right answer comes from matching each requirement to a property (sortable, unguessable, queryable), which is the core skill this lesson practices.',
    }),
  ],
);

export default module_(M, 'Data modeling that scales', [deletesHistory, idsJson]);
