import { codeEx, quiz, code } from '../_lib.mjs';
import { ref, database, failLedger, usable } from './_shared.mjs';

export const scenarios = `
### More migrations, different failure modes

Four more migrations follow. A billing column split where truncation silently loses a cent. An auth sessions table rebuild that adds a foreign key and drops orphaned rows, but only under an explicit contract that reports how many. A search backfill that is too large for one transaction, so it commits in batches with a checkpoint and resumes after a failure instead of starting over. And a notification-preferences move from a JSON column to a real table, where one malformed row must abort the whole change. Every exercise injects a failure partway through, using a trigger that aborts the ledger insert or bad data in a later row. The tests then check rollback, a successful retry, and a connection that still works.
`;

export const warmup = quiz({
  slug: 'quiz-ledger-boundary',
  title: 'Where does the ledger write go?',
  prompt: 'A runner executes migration SQL, then inserts the migration id into _migrations. The process crashes between the two steps. With no transaction, what does the next startup see?',
  options: [
    'Nothing changed on disk, so the migration simply runs again from a clean schema',
    'The schema change is there but the ledger row is not, so the runner repeats it',
    'The ledger row was written first, so the runner skips the migration as already applied',
    'SQLite rolls back the half-finished schema change automatically when it next opens',
  ],
  answer: 1,
  skills: ['schema-migrations', 'sql-transactions'],
  hints: ['Each statement outside a transaction commits on its own.'],
  explanation: 'Outside an explicit transaction, each statement commits immediately. The migration SQL is durable but the ledger row was never written, so the next run repeats the migration and typically fails differently (for example "duplicate column"). Putting both writes in one transaction makes them a single outcome.',
});

const docs = (ids) => ids.map((id) => `(${id},'Doc ${id}','Body Text ${id}')`).join(',');

export const exercises = [
  codeEx({
    slug: 'money-to-cents', title: 'Split a REAL money column into integer cents', format: 'schema-migration', skills: ['schema-migrations', 'data-integrity', 'sql-transactions'], reviewOf: ref('migrations', 'atomic-runner'),
    prompt: code`
      Existing schema: invoices(id INTEGER PRIMARY KEY, amount REAL NOT NULL) and _migrations(id TEXT PRIMARY KEY).
      Export migrateMoney(db). The migration id is '003-amount-cents'. If it is already recorded, return false and change nothing.
      Otherwise, in ONE SQLite transaction:
        1. Precondition: if any row has a sub-cent amount, meaning abs(amount * 100 - round(amount * 100)) > 0.000001, throw Error. Do not round it away.
        2. ALTER TABLE invoices ADD COLUMN amount_cents INTEGER.
        3. Backfill amount_cents = CAST(round(amount * 100) AS INTEGER). Truncating instead loses a cent, because 0.29 * 100 is 28.999999999999996.
        4. Insert the ledger row, commit, and return true.
      On any error, roll back and rethrow. Keep the old amount column; dropping it is a later contract step, after every reader has moved.
      No transaction is open when the function is called. Do not close db.
    `,
    starter: code`
      export function migrateMoney(db) {
        db.exec('ALTER TABLE invoices ADD COLUMN amount_cents INTEGER');
        db.exec('UPDATE invoices SET amount_cents = CAST(amount * 100 AS INTEGER)');
        db.prepare('INSERT INTO _migrations(id) VALUES (?)').run('003-amount-cents');
        return true;
      }
    `,
    solution: code`
      export function migrateMoney(db) {
        const id = '003-amount-cents';
        if (db.prepare('SELECT id FROM _migrations WHERE id = ?').get(id)) return false;
        db.exec('BEGIN');
        try {
          const bad = db.prepare('SELECT id FROM invoices WHERE abs(amount * 100 - round(amount * 100)) > 0.000001 LIMIT 1').get();
          if (bad) throw new Error('invoice ' + bad.id + ' has a sub-cent amount');
          db.exec('ALTER TABLE invoices ADD COLUMN amount_cents INTEGER');
          db.exec('UPDATE invoices SET amount_cents = CAST(round(amount * 100) AS INTEGER)');
          db.prepare('INSERT INTO _migrations(id) VALUES (?)').run(id);
          db.exec('COMMIT');
          return true;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }
    `,
    tests: [
      { name: 'backfill rounds correctly and reruns are no-ops', input: {"amounts":[19.99,0.29,1050,0],"expectedCents":[1999,29,105000,0]}, code: `${database} assert.equal(typeof mod.migrateMoney,'function','export migrateMoney'); db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY); CREATE TABLE invoices(id INTEGER PRIMARY KEY, amount REAL NOT NULL); INSERT INTO invoices VALUES (1,19.99),(2,0.29),(3,1050),(4,0)"); assert.equal(mod.migrateMoney(db),true); assert.equal(mod.migrateMoney(db),false); assert.deepStrictEqual(db.prepare('SELECT amount, amount_cents FROM invoices ORDER BY id').all().map(r=>({...r})),[{amount:19.99,amount_cents:1999},{amount:0.29,amount_cents:29},{amount:1050,amount_cents:105000},{amount:0,amount_cents:0}]); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM _migrations').get().n,1); db.close();` },
      { name: 'injected ledger failure rolls back, then retry succeeds', input: {"amounts":[12.5],"injectedFailure":"trigger aborts INSERT INTO _migrations","thenRetry":"drop trigger and migrate again"}, code: `${database} db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY); CREATE TABLE invoices(id INTEGER PRIMARY KEY, amount REAL NOT NULL); INSERT INTO invoices VALUES (1,12.5)"); ${failLedger} assert.throws(()=>mod.migrateMoney(db), /injected/); assert.equal(db.prepare('PRAGMA table_info(invoices)').all().some(c=>c.name==='amount_cents'),false,'column must be rolled back'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM _migrations').get().n,0); ${usable} db.exec('DROP TRIGGER fail_ledger'); assert.equal(mod.migrateMoney(db),true); assert.equal(db.prepare('SELECT amount_cents FROM invoices').get().amount_cents,1250); db.close();` },
      { name: 'sub-cent data aborts without changes', input: {"amounts":[10,10.005]}, code: `${database} db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY); CREATE TABLE invoices(id INTEGER PRIMARY KEY, amount REAL NOT NULL); INSERT INTO invoices VALUES (1,10),(2,10.005)"); assert.throws(()=>mod.migrateMoney(db)); assert.equal(db.prepare('PRAGMA table_info(invoices)').all().some(c=>c.name==='amount_cents'),false); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM _migrations').get().n,0); ${usable} db.close();` },
    ],
    hints: ['CAST truncates toward zero. Round first, then cast.', 'Run the sub-cent check inside the same transaction, before the ALTER.', 'The ledger insert can fail too, so it belongs inside the try block.'],
    explanation: 'Floating-point money hides its errors until a conversion truncates them, so the backfill must round explicitly and refuse data that cannot be represented in cents. Keeping the old column follows expand and contract: readers move first, and the drop comes later. The trigger-based failure proves that the ALTER, the backfill, and the ledger row commit or vanish together.',
  }),
  codeEx({
    slug: 'sessions-fk-rebuild', title: 'Rebuild the sessions table to enforce a foreign key', format: 'schema-migration', skills: ['schema-migrations', 'schema-design', 'tokens'], reviewOf: ref('migrations', 'atomic-runner'),
    prompt: code`
      Existing schema: users(id INTEGER PRIMARY KEY, email TEXT), sessions(id TEXT PRIMARY KEY, user_id INTEGER, expires_at INTEGER NOT NULL),
      and _migrations(id TEXT PRIMARY KEY). SQLite cannot add a foreign key with ALTER TABLE, so the table must be rebuilt.
      Export migrateSessions(db). The migration id is '004-sessions-fk'. If it is already recorded, return { applied: false, droppedOrphans: 0 }.
      Otherwise, in ONE transaction:
        1. Count orphan sessions: user_id is NULL or has no matching users row.
        2. CREATE TABLE sessions_new(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL).
        3. Copy every non-orphan row. Orphan sessions are unusable credentials, and this contract explicitly allows dropping them as long as the count is reported.
        4. DROP TABLE sessions, rename sessions_new to sessions, then CREATE INDEX sessions_user_id_idx ON sessions(user_id).
        5. Record the ledger row, commit, and return { applied: true, droppedOrphans: <count> }.
      On any error, roll back and rethrow. The original table and all of its rows must survive a failure. Foreign keys are ON for the connection.
    `,
    starter: code`
      export function migrateSessions(db) {
        db.exec('CREATE TABLE sessions_new(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL)');
        db.exec('INSERT INTO sessions_new SELECT id, user_id, expires_at FROM sessions WHERE user_id IN (SELECT id FROM users)');
        db.exec('DROP TABLE sessions');
        db.exec('ALTER TABLE sessions_new RENAME TO sessions');
        db.prepare('INSERT INTO _migrations(id) VALUES (?)').run('004-sessions-fk');
        return { applied: true, droppedOrphans: 0 };
      }
    `,
    solution: code`
      export function migrateSessions(db) {
        const id = '004-sessions-fk';
        if (db.prepare('SELECT id FROM _migrations WHERE id = ?').get(id)) return { applied: false, droppedOrphans: 0 };
        db.exec('BEGIN');
        try {
          const { n } = db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id IS NULL OR user_id NOT IN (SELECT id FROM users)').get();
          db.exec('CREATE TABLE sessions_new(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL)');
          db.exec('INSERT INTO sessions_new(id, user_id, expires_at) SELECT id, user_id, expires_at FROM sessions WHERE user_id IN (SELECT id FROM users)');
          db.exec('DROP TABLE sessions');
          db.exec('ALTER TABLE sessions_new RENAME TO sessions');
          db.exec('CREATE INDEX sessions_user_id_idx ON sessions(user_id)');
          db.prepare('INSERT INTO _migrations(id) VALUES (?)').run(id);
          db.exec('COMMIT');
          return { applied: true, droppedOrphans: n };
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }
    `,
    tests: [
      { name: 'rebuild enforces the foreign key and reports orphans', input: {"users":[1,2],"sessions":[["s1",1],["s2",2],["s3",99],["s4",null]]}, code: `${database} assert.equal(typeof mod.migrateSessions,'function','export migrateSessions'); db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY); CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT); CREATE TABLE sessions(id TEXT PRIMARY KEY, user_id INTEGER, expires_at INTEGER NOT NULL); INSERT INTO users VALUES (1,'a@x.test'),(2,'b@x.test'); INSERT INTO sessions VALUES ('s1',1,100),('s2',2,200),('s3',99,300),('s4',NULL,400)"); assert.deepStrictEqual(mod.migrateSessions(db),{applied:true,droppedOrphans:2}); assert.deepStrictEqual(mod.migrateSessions(db),{applied:false,droppedOrphans:0}); assert.deepStrictEqual(db.prepare('SELECT id,user_id,expires_at FROM sessions ORDER BY id').all().map(r=>({...r})),[{id:'s1',user_id:1,expires_at:100},{id:'s2',user_id:2,expires_at:200}]); assert.throws(()=>db.prepare('INSERT INTO sessions VALUES (?,?,?)').run('s5',99,1),'foreign key must be enforced'); db.exec('DELETE FROM users WHERE id = 1'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n,1,'ON DELETE CASCADE'); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='index' AND name='sessions_user_id_idx'").get().n,1); db.close();` },
      { name: 'injected failure keeps the original table and rows, then retry works', input: {"injectedFailure":"trigger aborts INSERT INTO _migrations","sessionsBefore":3}, code: `${database} db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY); CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT); CREATE TABLE sessions(id TEXT PRIMARY KEY, user_id INTEGER, expires_at INTEGER NOT NULL); INSERT INTO users VALUES (1,'a@x.test'); INSERT INTO sessions VALUES ('s1',1,100),('s2',7,200),('s3',NULL,300)"); ${failLedger} assert.throws(()=>mod.migrateSessions(db), /injected/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n,3,'all original rows survive'); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('sessions_new','sessions_user_id_idx')").get().n,0); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM _migrations').get().n,0); db.prepare('INSERT INTO sessions VALUES (?,?,?)').run('s9',42,1); ${usable} db.exec("DROP TRIGGER fail_ledger; DELETE FROM sessions WHERE id = 's9'"); assert.deepStrictEqual(mod.migrateSessions(db),{applied:true,droppedOrphans:2}); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n,1); db.close();` },
    ],
    hints: ['Count orphans with user_id IS NULL OR user_id NOT IN (SELECT id FROM users). NOT IN alone skips NULLs.', 'Every step of the rebuild, including DROP and RENAME, goes between BEGIN and COMMIT.', 'Create the index after the rename so it attaches to the final table name.'],
    explanation: 'A table rebuild is the standard way to add constraints that SQLite cannot ALTER in, and it is only safe when the copy, drop, rename, and index run as one transaction. The orphan count turns a deliberate data loss into a reported, reviewable outcome; the contract allows it only because orphan sessions cannot authenticate anyone. The failure test proves that the old table and all of its rows, orphans included, survive an abort.',
  }),
  codeEx({
    slug: 'search-backfill-resume', title: 'Batch a search backfill with a resumable checkpoint', format: 'schema-migration', skills: ['schema-migrations', 'data-integrity', 'sql-transactions'], reviewOf: ref('migrations', 'normalized-email'),
    prompt: code`
      Existing schema: docs(id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, search_text TEXT) and
      _backfill(name TEXT PRIMARY KEY, last_id INTEGER NOT NULL). The table is too large for one transaction, so the backfill runs in batches.
      Export backfillSearch(db, batchSize). batchSize must be a positive safe integer, or throw Error before writing anything.
      Use the checkpoint name 'docs-search-text'; a missing checkpoint means last_id = 0. Repeat:
        - Select the next ids greater than last_id, ORDER BY id, LIMIT batchSize. Stop when there are none.
        - In ONE transaction: set search_text = lower(title || ' ' || body) for exactly those ids, and upsert the checkpoint to the batch's largest id.
        - On error, roll back THAT batch and rethrow. Earlier batches stay committed.
      Return the number of docs updated by this call. A retry after a failure must resume after the checkpoint, never redoing committed batches.
      Ids may have gaps.
    `,
    starter: code`
      export function backfillSearch(db, batchSize) {
        const rows = db.prepare('SELECT id FROM docs').all();
        for (const row of rows) {
          db.prepare("UPDATE docs SET search_text = lower(title || ' ' || body) WHERE id = ?").run(row.id);
        }
        return rows.length;
      }
    `,
    solution: code`
      export function backfillSearch(db, batchSize) {
        if (!Number.isSafeInteger(batchSize) || batchSize < 1) throw new Error('batchSize must be a positive integer');
        const name = 'docs-search-text';
        const readCheckpoint = db.prepare('SELECT last_id FROM _backfill WHERE name = ?');
        const nextIds = db.prepare('SELECT id FROM docs WHERE id > ? ORDER BY id LIMIT ?');
        const update = db.prepare("UPDATE docs SET search_text = lower(title || ' ' || body) WHERE id > ? AND id <= ?");
        const save = db.prepare('INSERT INTO _backfill(name, last_id) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET last_id = excluded.last_id');
        let updated = 0;
        for (;;) {
          const last = readCheckpoint.get(name)?.last_id ?? 0;
          const ids = nextIds.all(last, batchSize).map((r) => r.id);
          if (!ids.length) return updated;
          const max = ids[ids.length - 1];
          db.exec('BEGIN');
          try {
            update.run(last, max);
            save.run(name, max);
            db.exec('COMMIT');
          } catch (error) {
            db.exec('ROLLBACK');
            throw error;
          }
          updated += ids.length;
        }
      }
    `,
    tests: [
      { name: 'backfills every doc in batches, with gaps, and reruns update nothing', input: {"ids":[1,2,5,8,9,13,21],"batchSize":3}, code: `${database} assert.equal(typeof mod.backfillSearch,'function','export backfillSearch'); db.exec("CREATE TABLE docs(id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, search_text TEXT); CREATE TABLE _backfill(name TEXT PRIMARY KEY, last_id INTEGER NOT NULL); INSERT INTO docs(id,title,body) VALUES ${docs([1, 2, 5, 8, 9, 13, 21])}"); db.exec('PRAGMA reverse_unordered_selects = ON;'); assert.equal(mod.backfillSearch(db,3),7); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM docs WHERE search_text IS NULL').get().n,0); assert.equal(db.prepare('SELECT search_text FROM docs WHERE id = 13').get().search_text,'doc 13 body text 13'); assert.equal(db.prepare("SELECT last_id FROM _backfill WHERE name='docs-search-text'").get().last_id,21); assert.equal(mod.backfillSearch(db,3),0); db.close();` },
      { name: 'a failing batch rolls back alone; retry resumes from the checkpoint', input: {"ids":"1..10","batchSize":3,"injectedFailure":"trigger aborts the UPDATE of doc 8"}, code: `${database} db.exec("CREATE TABLE docs(id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, search_text TEXT); CREATE TABLE _backfill(name TEXT PRIMARY KEY, last_id INTEGER NOT NULL); INSERT INTO docs(id,title,body) VALUES ${docs([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])}"); db.exec("CREATE TRIGGER boom BEFORE UPDATE ON docs WHEN NEW.id = 8 BEGIN SELECT RAISE(ABORT, 'injected backfill failure'); END"); assert.throws(()=>mod.backfillSearch(db,3), /injected/); assert.deepStrictEqual(db.prepare('SELECT id FROM docs WHERE search_text IS NULL ORDER BY id').all().map(r=>r.id),[7,8,9,10],'batches 1-3 and 4-6 stay committed; 7-9 rolls back'); assert.equal(db.prepare("SELECT last_id FROM _backfill WHERE name='docs-search-text'").get().last_id,6); ${usable} db.exec("DROP TRIGGER boom; UPDATE docs SET title = 'Changed' WHERE id IN (1, 6)"); assert.equal(mod.backfillSearch(db,3),4); assert.equal(db.prepare('SELECT search_text FROM docs WHERE id = 1').get().search_text,'doc 1 body text 1','committed batches are not redone'); assert.equal(db.prepare('SELECT search_text FROM docs WHERE id = 6').get().search_text,'doc 6 body text 6','the checkpoint row itself was already done: resume strictly after it'); assert.equal(db.prepare('SELECT search_text FROM docs WHERE id = 8').get().search_text,'doc 8 body text 8'); db.close();` },
      { name: 'a failing checkpoint write rolls back that batch\'s updates too', input: {"ids":[1,2,3,4,5],"batchSize":2,"injectedFailure":"trigger aborts the checkpoint write for last_id 4"}, code: `${database} db.exec("CREATE TABLE docs(id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, search_text TEXT); CREATE TABLE _backfill(name TEXT PRIMARY KEY, last_id INTEGER NOT NULL); INSERT INTO docs(id,title,body) VALUES ${docs([1, 2, 3, 4, 5])}"); db.exec("CREATE TRIGGER no_ckpt BEFORE UPDATE ON _backfill WHEN NEW.last_id = 4 BEGIN SELECT RAISE(ABORT, 'injected checkpoint failure'); END"); assert.throws(()=>mod.backfillSearch(db,2), /injected/); assert.deepStrictEqual(db.prepare('SELECT id FROM docs WHERE search_text IS NULL ORDER BY id').all().map(r=>r.id),[3,4,5],'the updates of the failed batch roll back with its checkpoint'); db.exec('DROP TRIGGER no_ckpt'); assert.equal(mod.backfillSearch(db,1),3,'a batch size of 1 is valid'); db.close();` },
      { name: 'invalid batch sizes write nothing', input: {"batchSizes":[0,-1,1.5,"3"]}, code: `${database} db.exec("CREATE TABLE docs(id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, search_text TEXT); CREATE TABLE _backfill(name TEXT PRIMARY KEY, last_id INTEGER NOT NULL); INSERT INTO docs(id,title,body) VALUES ${docs([1, 2])}"); for (const size of [0,-1,1.5,'3']) assert.throws(()=>mod.backfillSearch(db,size)); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM _backfill').get().n,0); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM docs WHERE search_text IS NOT NULL').get().n,0); db.close();` },
    ],
    hints: ['Page by id (id > last_id ORDER BY id LIMIT n), not by OFFSET, so gaps and resumes work.', 'Each batch commits its updates AND its checkpoint together.', 'Read the checkpoint at the start of every loop iteration, including the first iteration of a retry.'],
    explanation: 'Large backfills trade one all-or-nothing transaction for many small ones, so the checkpoint becomes the ledger: it must commit in the same transaction as the rows it describes. A failure then loses only the batch in progress, and a retry resumes where the last commit left off. The stale title on doc 1 after the retry shows that committed work was not redone, which matters when each batch is expensive or locks rows.',
  }),
  codeEx({
    slug: 'notification-prefs-table', title: 'Move notification preferences from JSON into a table', format: 'schema-migration', skills: ['schema-migrations', 'data-integrity', 'schema-design'], reviewOf: ref('migrations', 'normalized-email'),
    prompt: code`
      Existing schema: users(id INTEGER PRIMARY KEY, prefs TEXT) and _migrations(id TEXT PRIMARY KEY). prefs is NULL or a JSON object such as {"email":false,"sms":true}.
      Export migratePrefs(db). The migration id is '005-notification-prefs'. If it is already recorded, return { applied: false, users: 0 }.
      Otherwise, in ONE transaction:
        1. CREATE TABLE notification_prefs(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
           channel TEXT NOT NULL CHECK(channel IN ('email','sms','push')), enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), PRIMARY KEY(user_id, channel)).
        2. For each user in id order, insert exactly three rows (email, sms, push). The defaults are email=1, sms=0, push=1.
           NULL prefs means all defaults. Otherwise the JSON must parse to a plain object (not an array or null). Its keys must be channel names,
           and its values must be booleans; supplied values override the defaults.
           Any violation throws an Error whose message contains "user <id>". Do not skip bad rows.
        3. Record the ledger row, commit, and return { applied: true, users: <number of users> }.
      On any error, roll back and rethrow. Do NOT drop or modify users.prefs; readers still use it until a later contract step.
    `,
    starter: code`
      export function migratePrefs(db) {
        db.exec("CREATE TABLE notification_prefs(user_id INTEGER, channel TEXT, enabled INTEGER)");
        for (const user of db.prepare('SELECT id, prefs FROM users').all()) {
          const prefs = JSON.parse(user.prefs || '{}');
          for (const channel of Object.keys(prefs)) {
            db.prepare('INSERT INTO notification_prefs VALUES (?, ?, ?)').run(user.id, channel, prefs[channel] ? 1 : 0);
          }
        }
        return { applied: true, users: 0 };
      }
    `,
    solution: code`
      const DEFAULTS = { email: true, sms: false, push: true };

      function parsePrefs(user) {
        if (user.prefs === null) return { ...DEFAULTS };
        let raw;
        try { raw = JSON.parse(user.prefs); } catch { throw new Error('user ' + user.id + ': prefs is not valid JSON'); }
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error('user ' + user.id + ': prefs must be an object');
        const merged = { ...DEFAULTS };
        for (const [key, value] of Object.entries(raw)) {
          if (!Object.hasOwn(DEFAULTS, key)) throw new Error('user ' + user.id + ': unknown channel ' + key);
          if (typeof value !== 'boolean') throw new Error('user ' + user.id + ': ' + key + ' must be boolean');
          merged[key] = value;
        }
        return merged;
      }

      export function migratePrefs(db) {
        const id = '005-notification-prefs';
        if (db.prepare('SELECT id FROM _migrations WHERE id = ?').get(id)) return { applied: false, users: 0 };
        db.exec('BEGIN');
        try {
          db.exec("CREATE TABLE notification_prefs(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, channel TEXT NOT NULL CHECK(channel IN ('email','sms','push')), enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), PRIMARY KEY(user_id, channel))");
          const insert = db.prepare('INSERT INTO notification_prefs(user_id, channel, enabled) VALUES (?, ?, ?)');
          const users = db.prepare('SELECT id, prefs FROM users ORDER BY id').all();
          for (const user of users) {
            const prefs = parsePrefs(user);
            for (const channel of ['email', 'sms', 'push']) insert.run(user.id, channel, prefs[channel] ? 1 : 0);
          }
          db.prepare('INSERT INTO _migrations(id) VALUES (?)').run(id);
          db.exec('COMMIT');
          return { applied: true, users: users.length };
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }
    `,
    tests: [
      { name: 'defaults merge with stored prefs; original column survives', input: {"users":[[1,"{\"email\":false,\"sms\":true}"],[2,null],[3,"{}"],[4,"{\"push\":false}"]]}, code: `${database} assert.equal(typeof mod.migratePrefs,'function','export migratePrefs'); db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY); CREATE TABLE users(id INTEGER PRIMARY KEY, prefs TEXT)"); const ins=db.prepare('INSERT INTO users VALUES (?,?)'); for (const [id,p] of [[1,'{"email":false,"sms":true}'],[2,null],[3,'{}'],[4,'{"push":false}']]) ins.run(id,p); assert.deepStrictEqual(mod.migratePrefs(db),{applied:true,users:4}); assert.deepStrictEqual(mod.migratePrefs(db),{applied:false,users:0}); const rows=db.prepare('SELECT user_id||channel||enabled AS r FROM notification_prefs ORDER BY user_id, channel').all().map(r=>r.r); assert.deepStrictEqual(rows,['1email0','1push1','1sms1','2email1','2push1','2sms0','3email1','3push1','3sms0','4email1','4push0','4sms0']); assert.equal(db.prepare('SELECT prefs FROM users WHERE id = 1').get().prefs,'{"email":false,"sms":true}'); db.exec('DELETE FROM users WHERE id = 2'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notification_prefs WHERE user_id = 2').get().n,0); assert.throws(()=>db.prepare('INSERT INTO notification_prefs VALUES (?,?,?)').run(1,'fax',1)); db.close();` },
      { name: 'a bad later row aborts everything; fixing data allows a retry', input: {"users":[[1,"{\"sms\":true}"],[2,null],[3,"{\"email\":\"yes\"}"],[4,"{oops"]]}, code: `${database} db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY); CREATE TABLE users(id INTEGER PRIMARY KEY, prefs TEXT)"); const ins=db.prepare('INSERT INTO users VALUES (?,?)'); for (const [id,p] of [[1,'{"sms":true}'],[2,null],[3,'{"email":"yes"}'],[4,'{oops']]) ins.run(id,p); db.exec('PRAGMA reverse_unordered_selects = ON;'); assert.throws(()=>mod.migratePrefs(db), /user 3/, 'process users in id order: the first bad row is user 3'); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='notification_prefs'").get().n,0,'rows for users 1-2 and the table must roll back'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM _migrations').get().n,0); ${usable} db.exec("UPDATE users SET prefs = '{\\"email\\":true}' WHERE id = 3"); assert.throws(()=>mod.migratePrefs(db), /user 4/); db.exec("UPDATE users SET prefs = '{}' WHERE id = 4"); assert.deepStrictEqual(mod.migratePrefs(db),{applied:true,users:4}); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notification_prefs').get().n,12); db.close();` },
      { name: 'unknown channels, arrays, and ledger failures roll back', input: {"cases":["{\"fax\":true}","[]","null JSON literal","ledger trigger"]}, code: `${database} db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY); CREATE TABLE users(id INTEGER PRIMARY KEY, prefs TEXT)"); const set=(p)=>{db.exec('DELETE FROM users'); db.prepare('INSERT INTO users VALUES (?,?)').run(9,p);}; for (const p of ['{"fax":true}','[]','null']) { set(p); assert.throws(()=>mod.migratePrefs(db), /user 9/, p); } set('{"sms":true}'); ${failLedger} assert.throws(()=>mod.migratePrefs(db), /injected/); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='notification_prefs'").get().n,0); db.exec('DROP TRIGGER fail_ledger'); assert.deepStrictEqual(mod.migratePrefs(db),{applied:true,users:1}); db.close();` },
    ],
    hints: ['Parse and validate each row in JavaScript inside the transaction; throw with the user id.', 'JSON.parse("null") and JSON.parse("[]") both succeed, so check for a plain object explicitly.', 'Merge supplied booleans over the defaults, then always insert three rows.'],
    explanation: 'Moving data out of a JSON column is where years of loosely validated writes surface, so the migration must validate every row and fail loudly with the offending id rather than guess. One transaction means a bad row near the end also undoes the inserts for earlier users. Keeping the old column lets the rollout switch readers gradually, and the failed attempt leaves a clean slate for the retry after the data is fixed.',
  }),
];
