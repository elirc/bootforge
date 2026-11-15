import { lesson, module_, codeEx, quiz, outputEx, flashcard, spotEx, matchEx, stepsEx, parsonsEx, fillEx, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB, USABLE } from '../_crud.mjs';
import { COUNT_EXECS, TX_LOG, txWrapped, raceBefore, TEAM_SQL, TAG_SQL } from './_local.mjs';

const { t, ref, S, has } = crudHelpers('crud-relations');
const M = 'many-to-many';

const MEMBER_ROWS = "plain(db.prepare('SELECT team_id, user_id, role, joined_at FROM memberships ORDER BY team_id, user_id').all())";
const TAG_ROWS = "plain(db.prepare('SELECT id, post_id, tag_id, added_at, added_by FROM post_tags ORDER BY id').all())";
const TAG_ROWS_SEED = "[{ id: 1, post_id: 1, tag_id: 1, added_at: 'd1', added_by: 'ana' }, { id: 2, post_id: 1, tag_id: 2, added_at: 'd1', added_by: 'ana' }, { id: 3, post_id: 2, tag_id: 1, added_at: 'd2', added_by: 'ben' }]";
const AUDIT = "plain(db.prepare('SELECT post_id, tag_id, action, actor, at FROM tag_audit ORDER BY action, tag_id').all())";
const N_AUDIT = "db.prepare('SELECT COUNT(*) AS n FROM tag_audit').get().n";
const N_WLOG = "db.prepare('SELECT COUNT(*) AS n FROM wlog').get().n";

// A bare junction as an early version of the app left it: no key, no payload, duplicate rows.
const BARE_SQL = "db.exec(\"CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT NOT NULL); CREATE TABLE teams(id INTEGER PRIMARY KEY, name TEXT NOT NULL); CREATE TABLE memberships(team_id INTEGER, user_id INTEGER); INSERT INTO users VALUES (1,'Ana'),(2,'Ben'); INSERT INTO teams VALUES (10,'Web'),(20,'Ops'); INSERT INTO memberships VALUES (10,1),(10,1),(10,2),(20,1),(10,2);\");";

// ---------- Lesson 1: junction tables with payload ----------

const junctions = lesson('junction-tables', 'Junction Tables with Payload', `
## The link is a record too

A user can be in many teams and a team has many users. Neither table can hold the other's id, so the relationship gets its own table, a **junction table** (also called a join or link table). *Advanced SQL & Data Modeling* builds a plain two-column junction and queries through it with multi-table joins; this lesson starts where that one stops.

Real features soon need facts about the link itself: the member's **role**, when they **joined**, who invited them. Those facts belong to neither the user nor the team. They are the junction's **payload**, and once a junction has payload it is a small entity with its own rules.

### Worked example: memberships

\`\`\`sql
CREATE TABLE memberships(
  team_id   INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      TEXT NOT NULL CHECK (role IN ('owner','editor','viewer')),
  joined_at TEXT NOT NULL,
  PRIMARY KEY (team_id, user_id)
);
\`\`\`

Line by line: both foreign keys cascade, because a membership means nothing without its team or its user. \`role\` and \`joined_at\` are the payload. The **composite primary key** says "one membership per (team, user) pair", so the database refuses a duplicate even when two requests race.

Two \`NOT NULL\`s here are easy to leave out and both matter:

- **On the key columns.** In an ordinary SQLite table, \`PRIMARY KEY\` does not imply \`NOT NULL\` (a one-column \`INTEGER PRIMARY KEY\` is a special case: a NULL there is replaced by a generated id). Without the explicit \`NOT NULL\`, this composite key would accept \`(NULL, 1)\` any number of times, because NULLs never count as equal. Most other databases reject NULL in a primary key on their own.
- **On \`role\`.** A \`CHECK\` passes when its expression is NULL, so \`CHECK (role IN (...))\` alone lets a NULL role through.

The key's index starts with \`team_id\`, which serves "members of team 10". "Teams of user 2" needs a second index on \`user_id\`.

### Upgrading a junction that already has rows

Early versions of an app often have the bare table with no key, and by now it contains duplicates. You cannot add a primary key to an existing SQLite table, so the upgrade builds a new table, copies \`SELECT DISTINCT\` pairs with default payload, drops the old table and renames the new one. Do it in **one transaction**: in SQLite (and PostgreSQL) schema changes roll back like data changes, so a failed copy leaves the old table untouched. MySQL commits implicitly at each schema statement, so there the same steps need a different recovery plan.

### Idempotent attach and detach

Adding a member is "make this pair exist"; removing is "make it not exist". Both are naturally **idempotent**, so let retries be harmless:

\`\`\`sql
INSERT INTO memberships(team_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)
ON CONFLICT(team_id, user_id) DO NOTHING;
\`\`\`

A repeat changes nothing and keeps the original \`joined_at\`. Name the conflict target as shown: SQLite's shorter \`INSERT OR IGNORE\` also skips rows that violate a CHECK or NOT NULL constraint, so an invalid role would disappear without an error. In HTTP terms \`PUT /teams/10/members/3\` answers 201 the first time and 200 after that; \`DELETE\` answers 204 whether or not the row was there. Checking with a \`SELECT\` first and inserting second is a race: two requests both see "not a member" and one of them crashes on the key. (*Advanced SQL & Data Modeling* covers upserts in general.)

### Authorization goes through the junction

"May Ana read document 100?" is answered by the chain document → team → membership: join the document to \`memberships\` on the **document's own** \`team_id\` and the session's user id. The earlier lesson *Scoping Children to Parents* checked a tenant column; here the tenant link is a row that can appear and disappear, and it carries the role that decides what the user may do.

### Common mistakes

- No uniqueness on the pair, so a double click creates two memberships and counts double.
- Payload on the wrong table (a \`role\` column on \`users\` cannot differ per team).
- Relying on \`PRIMARY KEY\` or \`CHECK\` to reject NULL.
- Check-then-insert instead of one conflict-tolerant statement.
- Checking membership of a team id sent by the client rather than the team the record belongs to.
- Removing the last owner, leaving a team nobody can administer.
`, [
  quiz({
    slug: 'quiz-junction-payload',
    prompt: 'Ana is an **owner** of team Web and a **viewer** of team Ops. Where does the `role` column belong?',
    options: [
      'On `users`, because a role describes what a person may do',
      'On `memberships`, one row per user and team',
      'On `teams`, as a list of user ids per role',
      'In the session token, set once at login',
    ],
    answer: 1,
    hints: ['Which table has exactly one row per (user, team) pair?'],
    explanation: 'The role is a fact about the pair, not about the user or the team alone, so it lives on the junction row. A column on `users` could only hold one role for every team.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'memberships-ddl',
    title: 'Upgrade a bare junction (real SQLite)',
    format: 'schema-migration',
    prompt: `An early version of the app created \`memberships(team_id INTEGER, user_id INTEGER)\` with no key and no constraints, and it now contains duplicate rows. \`users(id)\` and \`teams(id)\` exist and foreign keys are on. Export \`upgradeMemberships(db, now)\` that, in ONE transaction, replaces it with a proper junction that is still called \`memberships\`:

- columns \`team_id\`, \`user_id\`, \`role\`, \`joined_at\`;
- a (team, user) pair can exist only once (composite primary key), and neither key column accepts NULL;
- both columns reference their tables, and deleting a team or a user deletes its memberships;
- \`role\` is required and must be \`'owner'\`, \`'editor'\` or \`'viewer'\`; \`joined_at\` is required text;
- every distinct existing pair is kept once, with role \`'viewer'\` and \`joined_at = now\` (bound, not concatenated);
- "teams of user ?" can be answered by an index lookup (add an index on \`user_id\`).

If any step throws (an old row may point at a team that no longer exists), roll back so the old table is exactly as it was, then rethrow. A later retry must work.`,
    starter: S('upgradeMemberships(db, now)'),
    solution: `export function upgradeMemberships(db, now) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec("CREATE TABLE memberships_new(team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK (role IN ('owner','editor','viewer')), joined_at TEXT NOT NULL, PRIMARY KEY (team_id, user_id))");
    db.prepare("INSERT INTO memberships_new(team_id, user_id, role, joined_at) SELECT DISTINCT team_id, user_id, 'viewer', ? FROM memberships").run(now);
    db.exec('DROP TABLE memberships');
    db.exec('ALTER TABLE memberships_new RENAME TO memberships');
    db.exec('CREATE INDEX memberships_user ON memberships(user_id)');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: (() => {
      const INS = 'INSERT INTO memberships(team_id, user_id, role, joined_at) VALUES';
      const TABLES = "plain(db.prepare(\"SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'memberships%' ORDER BY name\").all()).map((r) => r.name)";
      return [
        t('keeps each distinct pair once, with default payload', `${has('upgradeMemberships')} ${DB} ${BARE_SQL} mod.upgradeMemberships(db, '2026-05-01'); assert.deepStrictEqual(${MEMBER_ROWS}, [{ team_id: 10, user_id: 1, role: 'viewer', joined_at: '2026-05-01' }, { team_id: 10, user_id: 2, role: 'viewer', joined_at: '2026-05-01' }, { team_id: 20, user_id: 1, role: 'viewer', joined_at: '2026-05-01' }]); assert.deepStrictEqual(${TABLES}, ['memberships'], 'no helper table may be left behind'); ${USABLE}`),
        t('the pair is unique and its columns reject NULL', `${has('upgradeMemberships')} ${DB} ${BARE_SQL} mod.upgradeMemberships(db, 'd'); assert.throws(() => db.exec("${INS} (10,1,'owner','x')"), /UNIQUE|PRIMARY/i); assert.throws(() => db.exec("${INS} (NULL,2,'viewer','x')"), /NOT NULL/i); assert.throws(() => db.exec("${INS} (20,NULL,'viewer','x')"), /NOT NULL/i); db.exec("${INS} (20,2,'editor','x')"); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships').get().n, 4);`),
        t('the payload is validated, including NULL', `${has('upgradeMemberships')} ${DB} ${BARE_SQL} mod.upgradeMemberships(db, 'd'); assert.throws(() => db.exec("${INS} (20,2,'admin','x')"), /CHECK/i); assert.throws(() => db.exec("${INS} (20,2,NULL,'x')"), /NOT NULL/i, 'a CHECK passes on NULL, so role also needs NOT NULL'); assert.throws(() => db.exec("${INS} (20,2,'viewer',NULL)"), /NOT NULL/i);`),
        t('references are enforced and cascade', `${has('upgradeMemberships')} ${DB} ${BARE_SQL} mod.upgradeMemberships(db, 'd'); assert.throws(() => db.exec("${INS} (99,2,'viewer','x')"), /FOREIGN KEY/i); assert.throws(() => db.exec("${INS} (20,99,'viewer','x')"), /FOREIGN KEY/i); db.exec('DELETE FROM teams WHERE id = 10'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships').get().n, 1); db.exec('DELETE FROM users WHERE id = 1'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships').get().n, 0);`),
        t('a failed copy leaves the old table untouched, and a retry works', `${has('upgradeMemberships')} ${DB} ${BARE_SQL} db.exec('INSERT INTO memberships VALUES (99, 1)'); assert.throws(() => mod.upgradeMemberships(db, 'd'), /FOREIGN KEY/i); assert.deepStrictEqual(${TABLES}, ['memberships'], 'the half-built table must be rolled back'); assert.deepStrictEqual(plain(db.prepare('SELECT team_id, user_id FROM memberships ORDER BY rowid').all()), [{ team_id: 10, user_id: 1 }, { team_id: 10, user_id: 1 }, { team_id: 10, user_id: 2 }, { team_id: 20, user_id: 1 }, { team_id: 10, user_id: 2 }, { team_id: 99, user_id: 1 }], 'the old rows, duplicates included, must still be there'); ${USABLE} db.exec('DELETE FROM memberships WHERE team_id = 99'); mod.upgradeMemberships(db, 'd2'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships').get().n, 3); assert.equal(db.prepare('SELECT joined_at FROM memberships LIMIT 1').get().joined_at, 'd2');`),
        t('now is bound; teams of a user use an index', `${has('upgradeMemberships')} ${DB} ${BARE_SQL} const hostile = "d'; DELETE FROM users; --"; mod.upgradeMemberships(db, hostile); assert.equal(db.prepare('SELECT joined_at FROM memberships LIMIT 1').get().joined_at, hostile); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 2); const plan = db.prepare('EXPLAIN QUERY PLAN SELECT team_id FROM memberships WHERE user_id = ?').all(1).map((r) => r.detail).join(' | '); assert.match(plan, /SEARCH/, 'expected an index lookup on user_id, got: ' + plan);`),
      ];
    })(),
    hints: ['Create the new table under a temporary name, copy with `INSERT INTO ... SELECT DISTINCT team_id, user_id, \'viewer\', ? FROM memberships`, then `DROP TABLE` the old one and `ALTER TABLE ... RENAME TO memberships`.', '`role` needs both `NOT NULL` and the `CHECK`; the key columns need `NOT NULL` as well as the composite `PRIMARY KEY`.', 'Wrap every step in BEGIN ... COMMIT with a ROLLBACK in the `catch`: SQLite rolls back CREATE, DROP and RENAME too.'],
    explanation: 'The composite key is what makes "one membership per pair" true under concurrency, and `SELECT DISTINCT` is what lets the existing duplicates through it. Because SQLite schema changes are transactional, a copy that trips a foreign key undoes the new table as well, so the upgrade can simply be retried after the bad row is fixed. The explicit NOT NULLs matter twice: SQLite primary key columns may otherwise hold NULL, and a CHECK does not reject NULL.',
    skills: ['schema-design', 'sql-transactions'],
  }),
  codeEx({
    slug: 'add-member',
    title: 'Idempotent attach (real SQLite)',
    prompt: `Export \`addMember(db, teamId, userId, role, now)\` for \`memberships(team_id, user_id, role, joined_at)\` with primary key \`(team_id, user_id)\`.

- When the pair is new, insert it with \`role\` and \`joined_at = now\`.
- When the pair already exists, change **nothing** (the existing role and join date stay).
- Either way return \`{ created, role, joinedAt }\` describing the row as stored; \`created\` is \`true\` only when this call inserted it.

It must stay correct if another request inserts the same pair at the last moment, so do not check with a SELECT before inserting. Use placeholders. Every other error (an unknown team, an invalid role) must still propagate: skip only the conflict on the pair. \`INSERT OR IGNORE\` is too blunt for that, because it also swallows CHECK and NOT NULL violations.`,
    starter: S('addMember(db, teamId, userId, role, now)'),
    solution: `export function addMember(db, teamId, userId, role, now) {
  const { changes } = db.prepare('INSERT INTO memberships(team_id, user_id, role, joined_at) VALUES (?, ?, ?, ?) ON CONFLICT(team_id, user_id) DO NOTHING').run(teamId, userId, role, now);
  const row = db.prepare('SELECT role, joined_at FROM memberships WHERE team_id = ? AND user_id = ?').get(teamId, userId);
  return { created: Number(changes) === 1, role: row.role, joinedAt: row.joined_at };
}`,
    tests: [
      t('inserts a new pair', `${has('addMember')} ${DB} ${TEAM_SQL} assert.deepStrictEqual(mod.addMember(db, 10, 3, 'viewer', '2026-02-01'), { created: true, role: 'viewer', joinedAt: '2026-02-01' }); assert.deepStrictEqual(plain(db.prepare('SELECT role, joined_at FROM memberships WHERE team_id = 10 AND user_id = 3').get()), { role: 'viewer', joined_at: '2026-02-01' });`),
      t('a repeat changes nothing', `${has('addMember')} ${DB} ${TEAM_SQL} mod.addMember(db, 10, 3, 'viewer', '2026-02-01'); assert.deepStrictEqual(mod.addMember(db, 10, 3, 'owner', '2026-03-01'), { created: false, role: 'viewer', joinedAt: '2026-02-01' }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships').get().n, 5);`),
      t('the same user can join another team', `${has('addMember')} ${DB} ${TEAM_SQL} assert.deepStrictEqual(mod.addMember(db, 20, 1, 'editor', '2026-02-02'), { created: true, role: 'editor', joinedAt: '2026-02-02' }); assert.equal(db.prepare('SELECT role FROM memberships WHERE team_id = 10 AND user_id = 1').get().role, 'owner');`),
      t('survives a concurrent insert of the same pair', `${has('addMember')} ${DB} ${TEAM_SQL} ${raceBefore('/INSERT/i', "INSERT INTO memberships VALUES (10,4,'editor','2026-01-09')")} let got; try { got = mod.addMember(db, 10, 4, 'viewer', '2026-02-01'); } catch (error) { assert.fail('another request inserted the pair just before your INSERT ran, and addMember threw: ' + error.message); } assert.ok(raced(), 'insert the row with an INSERT statement'); assert.deepStrictEqual(got, { created: false, role: 'editor', joinedAt: '2026-01-09' }, 'the other request won: report its row, and do not overwrite it'); assert.deepStrictEqual(plain(raceRaw('SELECT role, joined_at FROM memberships WHERE team_id = 10 AND user_id = 4').get()), { role: 'editor', joined_at: '2026-01-09' });`),
      t('values are bound, not concatenated', `${has('addMember')} ${DB} ${TEAM_SQL} const hostile = "2026'); DELETE FROM memberships; --"; assert.deepStrictEqual(mod.addMember(db, 10, 3, 'viewer', hostile), { created: true, role: 'viewer', joinedAt: hostile }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships').get().n, 5);`),
      t('unknown team is still an error', `${has('addMember')} ${DB} ${TEAM_SQL} assert.throws(() => mod.addMember(db, 99, 1, 'viewer', '2026-02-01'), /FOREIGN KEY/i);`),
      t('an invalid role is still an error', `${has('addMember')} ${DB} ${TEAM_SQL} let error = null; try { mod.addMember(db, 10, 3, 'boss', '2026-02-01'); } catch (e) { error = e; } assert.ok(error, 'an invalid role was accepted or silently skipped'); assert.match(error.message, /CHECK/i, 'an invalid role must surface as the CHECK constraint error (INSERT OR IGNORE swallows it, and the call then fails later or returns nonsense); got: ' + error.message); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships').get().n, 4);`),
    ],
    hints: ['`INSERT ... ON CONFLICT(team_id, user_id) DO NOTHING` inserts, or skips only when that pair already exists.', 'The `run()` result has `changes`: 1 when a row was inserted, 0 when it was skipped.', 'Read the row back afterwards so the answer describes what is actually stored.'],
    explanation: 'One conflict-tolerant INSERT lets the primary key decide, so there is no window between "check" and "insert" for another request to slip into. `changes` tells you whether this call created the row, and reading the row back reports the stored role and join date instead of the ones this caller happened to send.',
    skills: ['idempotency', 'data-integrity'],
  }),
  codeEx({
    slug: 'remove-member',
    title: 'Detach, but never the last owner (real SQLite)',
    prompt: `Export \`removeMember(db, teamId, userId)\` for the same \`memberships\` table. In ONE transaction that contains every read and write of the call:

- No such membership → \`{ ok: true, removed: false }\` (detach is idempotent).
- The member is an \`'owner'\` and the team has no other owner → \`{ ok: false, error: 'last_owner' }\`, nothing deleted.
- Otherwise delete exactly that membership and return \`{ ok: true, removed: true }\`.

Roll back on every path that does not commit. If a statement throws, roll back and rethrow, so the connection is not left inside a transaction. Use placeholders.`,
    starter: S('removeMember(db, teamId, userId)'),
    solution: `export function removeMember(db, teamId, userId) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT role FROM memberships WHERE team_id = ? AND user_id = ?').get(teamId, userId);
    if (!row) { db.exec('ROLLBACK'); return { ok: true, removed: false }; }
    if (row.role === 'owner') {
      const { n } = db.prepare("SELECT COUNT(*) AS n FROM memberships WHERE team_id = ? AND role = 'owner'").get(teamId);
      if (n === 1) { db.exec('ROLLBACK'); return { ok: false, error: 'last_owner' }; }
    }
    db.prepare('DELETE FROM memberships WHERE team_id = ? AND user_id = ?').run(teamId, userId);
    db.exec('COMMIT');
    return { ok: true, removed: true };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: [
      t('removes exactly one pair', `${has('removeMember')} ${DB} ${TEAM_SQL} assert.deepStrictEqual(mod.removeMember(db, 10, 2), { ok: true, removed: true }); assert.deepStrictEqual(${MEMBER_ROWS}.map((r) => r.team_id + ':' + r.user_id), ['10:1', '20:2', '20:3']); ${USABLE}`),
      t('removing a non-member is a quiet success', `${has('removeMember')} ${DB} ${TEAM_SQL} assert.deepStrictEqual(mod.removeMember(db, 10, 3), { ok: true, removed: false }); mod.removeMember(db, 10, 2); assert.deepStrictEqual(mod.removeMember(db, 10, 2), { ok: true, removed: false }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships').get().n, 3); ${USABLE}`),
      t('the last owner stays', `${has('removeMember')} ${DB} ${TEAM_SQL} assert.deepStrictEqual(mod.removeMember(db, 10, 1), { ok: false, error: 'last_owner' }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships WHERE team_id = 10 AND user_id = 1').get().n, 1); ${USABLE}`),
      t('owners of other teams do not count', `${has('removeMember')} ${DB} ${TEAM_SQL} assert.deepStrictEqual(mod.removeMember(db, 20, 2), { ok: false, error: 'last_owner' }, 'team 20 has one owner; the owner of team 10 is irrelevant'); ${USABLE}`),
      t('an owner can leave when another owner remains', `${has('removeMember')} ${DB} ${TEAM_SQL} db.exec("INSERT INTO memberships VALUES (10,3,'owner','2026-02-01')"); assert.deepStrictEqual(mod.removeMember(db, 10, 1), { ok: true, removed: true }); assert.deepStrictEqual(mod.removeMember(db, 10, 3), { ok: false, error: 'last_owner' }); ${USABLE}`),
      t('every read and write is inside one transaction', `${has('removeMember')} ${DB} ${TEAM_SQL} ${TX_LOG} mod.removeMember(db, 10, 2); ${txWrapped('COMMIT')} mod.removeMember(db, 10, 1); ${txWrapped('ROLLBACK')} mod.removeMember(db, 10, 4); ${txWrapped('ROLLBACK')}`),
      t('a failing delete rolls back and frees the connection', `${has('removeMember')} ${DB} ${TEAM_SQL} db.exec("CREATE TRIGGER boom BEFORE DELETE ON memberships BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.removeMember(db, 10, 2), /disk/); try { ${USABLE} } catch (error) { assert.fail('after the failed delete the connection is still inside a transaction (' + error.message + '): roll back in a catch before rethrowing'); } db.exec('DROP TRIGGER boom'); assert.deepStrictEqual(mod.removeMember(db, 10, 2), { ok: true, removed: true });`),
    ],
    hints: ['Open the transaction before reading the role.', 'Count owners with `WHERE team_id = ? AND role = \'owner\'`: the team filter matters.', 'Every early return needs its own `ROLLBACK`, and so does the `catch`.'],
    explanation: '"A team always has an owner" is a rule about the whole set of memberships, so it cannot be a column constraint. Counting owners and deleting inside one immediate transaction stops two owners from removing each other at the same moment, each seeing the other as "the remaining owner". The `catch` matters as much as the happy path: without its ROLLBACK, one failed delete leaves the connection stuck in an open transaction.',
    skills: ['sql-transactions', 'data-integrity'],
  }),
  codeEx({
    slug: 'get-document',
    title: 'Challenge: authorize through the junction (real SQLite)',
    difficulty: 3,
    prompt: `Export \`getDocument(db, userId, docId)\` for \`documents(id, team_id, title)\` and \`memberships(team_id, user_id, role, joined_at)\`.

Return \`{ id, title, canEdit }\` only when \`userId\` has a membership in the **document's** team; otherwise \`null\` (also for a missing document, so the two cases cannot be told apart). \`canEdit\` is \`true\` for the roles \`owner\` and \`editor\`, \`false\` for \`viewer\`.

Use ONE query with placeholders. Access must be decided by the rows as they are now, not by anything cached.`,
    starter: S('getDocument(db, userId, docId)'),
    solution: `export function getDocument(db, userId, docId) {
  const row = db.prepare('SELECT d.id, d.title, m.role FROM documents d JOIN memberships m ON m.team_id = d.team_id AND m.user_id = ? WHERE d.id = ?').get(userId, docId);
  return row ? { id: row.id, title: row.title, canEdit: row.role === 'owner' || row.role === 'editor' } : null;
}`,
    tests: [
      t('members read; the role decides editing', `${has('getDocument')} ${DB} ${TEAM_SQL} assert.deepStrictEqual(mod.getDocument(db, 1, 100), { id: 100, title: 'Roadmap', canEdit: true }); assert.deepStrictEqual(mod.getDocument(db, 2, 100), { id: 100, title: 'Roadmap', canEdit: true }); assert.deepStrictEqual(mod.getDocument(db, 3, 200), { id: 200, title: 'Runbook', canEdit: false });`),
      t('the role comes from the document\'s team, not any team', `${has('getDocument')} ${DB} ${TEAM_SQL} db.exec("INSERT INTO memberships VALUES (10,3,'owner','2026-02-01')"); assert.deepStrictEqual(mod.getDocument(db, 3, 200), { id: 200, title: 'Runbook', canEdit: false }, 'Cy owns team 10 but is only a viewer of team 20'); assert.deepStrictEqual(mod.getDocument(db, 3, 100), { id: 100, title: 'Roadmap', canEdit: true });`),
      t('non-members and missing documents look the same', `${has('getDocument')} ${DB} ${TEAM_SQL} assert.equal(mod.getDocument(db, 1, 200), null); assert.equal(mod.getDocument(db, 4, 100), null); assert.equal(mod.getDocument(db, 1, 999), null);`),
      t('access follows the membership row', `${has('getDocument')} ${DB} ${TEAM_SQL} assert.ok(mod.getDocument(db, 2, 100)); db.exec('DELETE FROM memberships WHERE team_id = 10 AND user_id = 2'); assert.equal(mod.getDocument(db, 2, 100), null); assert.ok(mod.getDocument(db, 2, 200), 'the other membership is unaffected');`),
      t('one bound query', `${has('getDocument')} ${DB} ${TEAM_SQL} ${COUNT_EXECS} mod.getDocument(db, 2, 100); assert.equal(execs(), 1, 'check the chain in a single query'); assert.ok(sqlLog.every((s) => !/\\b(100|2)\\b/.test(s)), 'use placeholders: ' + sqlLog.join(' | '));`),
    ],
    hints: ['Start from the document and JOIN `memberships` on the document\'s `team_id`.', 'Put the user id in the JOIN condition (or the WHERE): no matching membership means no row at all.', 'Derive `canEdit` from the joined role.'],
    explanation: 'The join walks document → team → membership in one statement, so the team is never taken from the caller and there is no gap between the permission check and the read. Returning `null` for both "no such document" and "not a member" keeps document ids from being probed, and the role on the junction row decides what the caller may do.',
    skills: ['authorization', 'sql-joins'],
  }),
  spotEx({
    slug: 'spot-team-from-body',
    title: 'A viewer renamed another team\'s document',
    prompt: 'Ben is an owner of team Ops (20) and has no membership in team Web (10). He sends `PATCH /documents/100` with `{ "teamId": 20, "title": "Mine" }`. Document 100 belongs to team 10, yet the rename succeeds. Click the faulty line.',
    code: code`
      function updateDocument(db, userId, docId, body) {
        const member = db.prepare('SELECT role FROM memberships WHERE team_id = ? AND user_id = ?').get(body.teamId, userId);
        if (!member || member.role === 'viewer') return { status: 404 };
        db.prepare('UPDATE documents SET title = ? WHERE id = ?').run(body.title, docId);
        return { status: 200 };
      }
    `,
    bugLines: [2],
    hints: ['Whose team is being checked?'],
    explanation: 'Line 2 checks membership of whichever team the client names, so any team the caller owns unlocks every document. Derive the team from the document: `SELECT m.role FROM documents d JOIN memberships m ON m.team_id = d.team_id WHERE d.id = ? AND m.user_id = ?` with `docId` and `userId`.',
    skills: ['authorization', 'debugging'],
    reviewOf: ref(M, 'junction-tables', 'get-document'),
  }),
  fillEx({
    slug: 'fill-attach',
    title: 'The conflict-tolerant insert',
    prompt: 'Complete the idempotent attach statement for `memberships` with primary key `(team_id, user_id)`.',
    template: 'INSERT INTO memberships(team_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)\nON ___(team_id, user_id) DO ___',
    caseSensitive: false,
    blanks: [['CONFLICT'], ['NOTHING']],
    hints: ['The clause names the unique columns, then says what to do when they collide.'],
    explanation: '`ON CONFLICT(...) DO NOTHING` turns a duplicate-key error into a skipped insert, so the statement means "make sure this pair exists". SQLite and PostgreSQL share this syntax; the nearest MySQL equivalent is `INSERT IGNORE`.',
  }),
  flashcard({
    slug: 'card-junction-payload',
    front: 'What is "payload" on a junction table, and what does having it change?',
    back: 'Columns that describe the link itself (role, joined_at, invited_by). With payload the junction is an entity of its own: it needs validation, an update path (change role) and rules such as "keep one owner".',
    explanation: 'A bare two-column junction can be rewritten freely. One with payload holds facts that exist nowhere else, so rows must be preserved and edited, not regenerated.',
  }),
  matchEx({
    slug: 'match-junction-rules',
    title: 'Requirement → mechanism',
    prompt: 'Match each membership requirement to the mechanism that enforces it.',
    pairs: [
      ['A user is in a team at most once', 'composite primary key on the pair'],
      ['Memberships vanish with their team', 'ON DELETE CASCADE on team_id'],
      ['Only three role names are valid', 'CHECK constraint on role'],
      ['A team keeps at least one owner', 'count inside the removing transaction'],
      ['A retried invite does not fail', 'ON CONFLICT DO NOTHING'],
      ['A role is never missing', 'NOT NULL on role'],
    ],
    hints: ['Five are declared or written per row; one spans several rows.'],
    explanation: 'Single-row and pair rules fit in the schema, where every write path obeys them. "At least one owner" depends on other rows, so the application checks it, inside the same transaction as the delete. The CHECK and the NOT NULL are separate rules, because a CHECK does not reject NULL.',
  }),
]);

// ---------- Lesson 2: syncing a set, listing with counts ----------

const setSync = lesson('set-sync', 'Syncing a Set and Counting Links', `
## "Here are the tags now"

An edit form rarely sends "add css, remove sql". It sends the whole set the user sees: \`{ "tagIds": [2, 3, 4] }\`. The server's job is to make the junction rows match.

*Project: Blog & CMS* already does this for a **bare** junction: its tag lesson diffs two tag lists and its \`setPostTags\` deletes the links that are no longer wanted and inserts the rest with \`INSERT OR IGNORE\`. That is enough when a link is only a pair of ids. This lesson is about what changes once the link has **payload and history**: here each \`post_tags\` row has its own id, \`added_at\` and \`added_by\`, and every change to a post's tags is recorded in an audit table.

With payload, the lazy implementation, **delete all then insert all**, does real damage:

- **Lost payload.** Every link gets a new id, date and author, even the ones the user did not touch.
- **Useless audit.** The history says "removed 3, added 3" when one tag changed. (*Partial Updates & Change History* builds audit trails that depend on recording only real changes.)
- **Wider races.** Two people saving at once each wipe the other's set, and anything referencing a link id is broken in between.
- **Wasted writes** and index churn for the common case where nothing changed.

### Worked example: sync by diff, audited

\`\`\`js
const current = [1, 2];          // tag ids linked now, read INSIDE the transaction
const desired = [2, 3, 4];       // what the form sent, de-duplicated
const added   = desired.filter((id) => !current.includes(id)); // [3, 4]
const removed = current.filter((id) => !desired.includes(id)); // [1]
// for each added id:   INSERT the link (added_at, added_by) + INSERT an 'attach' audit row
// for each removed id: DELETE the link                      + INSERT a 'detach' audit row
\`\`\`

Line by line: \`added\` is what the user wants and the table lacks; \`removed\` is what the table has and the user dropped. Tag 2 is in neither list, so its row is never touched and keeps its id, date and author, and no audit row claims it changed. The read of \`current\`, the link writes and the audit rows all sit in **one transaction**: if one insert fails (an unknown tag id trips the foreign key), everything rolls back, including audit rows already written, so the history never describes a change that did not happen. Reading \`current\` before \`BEGIN\` would let another save slip in between the read and the writes.

When the payload itself can be edited (a member's role), the diff has a third bucket: pairs present on both sides whose payload differs are **updates**, not a remove plus an add.

### Counting through a junction

*Data Access Layers* shows how to list parents with a child count in one \`LEFT JOIN ... GROUP BY\` instead of N+1 queries, and why \`COUNT(child.id)\` is used rather than \`COUNT(*)\`. A junction adds two twists:

- **The list itself is scoped by the junction.** "My teams, each with its member count" joins \`memberships\` twice: once as *my* row (which also carries my role) and once as *all* rows of that team.
- **Two junctions fan out.** Join a team to its members *and* to its documents and every member row is repeated once per document: 3 members and 2 documents give 6 rows, and both counts say 6. Use \`COUNT(DISTINCT ...)\` or count each relation in its own subquery.

### Common mistakes

- Delete-all-insert-all on a junction that has ids, dates or other payload.
- Diffing in the client and trusting its "toRemove" list. The server reads \`current\` itself.
- Forgetting to de-duplicate \`desired\`, so \`[3, 3]\` hits the unique constraint.
- Reading the current set outside the transaction that writes the difference.
- Writing audit rows for links that did not change, or outside the transaction.
- Counting two joined relations with plain \`COUNT\`.
`, [
  quiz({
    slug: 'quiz-why-diff',
    prompt: 'A post has tags linked through `post_tags(id, post_id, tag_id, added_at, added_by)`. The user changes one tag out of five and saves. Compared with delete-all-insert-all, what does syncing by diff preserve?',
    options: [
      'Nothing visible; it is only a little faster',
      'The post\'s own `updated_at` timestamp',
      'The ids, dates and authors of the four untouched links',
      'The order in which the tags are displayed on the page of the post',
    ],
    answer: 2,
    hints: ['Which rows does a diff never write?'],
    explanation: 'A diff writes only the link that was removed and the one that was added. The other four rows keep their identity and payload, and an audit log sees one real change instead of ten writes.',
  }),
  outputEx({
    slug: 'output-diff',
    title: 'What gets written, and what gets audited?',
    prompt: 'What does this print?',
    code: code`
      const current = [1, 2, 5];
      const desired = [5, 2, 7, 7];
      const wanted = [...new Set(desired)];
      const added = wanted.filter((id) => !current.includes(id));
      const removed = current.filter((id) => !wanted.includes(id));
      const audit = [...added.map((id) => 'attach ' + id), ...removed.map((id) => 'detach ' + id)];
      console.log('link writes', added.length + removed.length);
      console.log('audit', audit.join(', '));
      console.log('untouched', current.filter((id) => wanted.includes(id)).join(','));
    `,
    hints: ['The duplicate 7 is dropped before diffing.'],
    explanation: 'Only 7 is new and only 1 is gone, so there are two link writes and two audit rows. Tags 2 and 5 appear on both sides: no statement runs for them and the history says nothing about them, whatever order the form sent them in.',
  }),
  pureFnEx({
    slug: 'diff-set',
    title: 'Diff links that carry payload',
    prompt: `*Project: Blog & CMS* diffs two lists of tag names into add/remove. A junction with payload needs a third bucket. Export \`diffLinks(current, desired)\` where both are lists of \`{ userId, role }\` (a team's members now, and the list an admin saved). If \`desired\` names a user more than once, the **first** entry counts. Return:

\`\`\`js
{ toAdd,     // desired entries whose userId is not in current, as { userId, role }, in desired order
  toUpdate,  // desired entries whose userId is in current with a DIFFERENT role, as { userId, role }
  toRemove } // userIds in current that are not in desired, in current order
\`\`\`

Members whose role is unchanged appear nowhere. Return new arrays and objects; do not modify the inputs.`,
    fn: 'diffLinks',
    starter: S('diffLinks(current, desired)'),
    solution: `export function diffLinks(current, desired) {
  const have = new Map(current.map((m) => [m.userId, m.role]));
  const want = new Map();
  for (const m of desired) if (!want.has(m.userId)) want.set(m.userId, m.role);
  const toAdd = [], toUpdate = [];
  for (const [userId, role] of want) {
    if (!have.has(userId)) toAdd.push({ userId, role });
    else if (have.get(userId) !== role) toUpdate.push({ userId, role });
  }
  return { toAdd, toUpdate, toRemove: current.filter((m) => !want.has(m.userId)).map((m) => m.userId) };
}`,
    cases: [
      { args: [[{ userId: 1, role: 'owner' }, { userId: 2, role: 'editor' }, { userId: 3, role: 'viewer' }], [{ userId: 2, role: 'viewer' }, { userId: 4, role: 'editor' }, { userId: 1, role: 'owner' }]],
        expect: { toAdd: [{ userId: 4, role: 'editor' }], toUpdate: [{ userId: 2, role: 'viewer' }], toRemove: [3] } },
      { args: [[{ userId: 1, role: 'owner' }, { userId: 2, role: 'editor' }], [{ userId: 2, role: 'editor' }, { userId: 1, role: 'owner' }]],
        expect: { toAdd: [], toUpdate: [], toRemove: [] } },
      { args: [[], [{ userId: 7, role: 'viewer' }, { userId: 7, role: 'owner' }, { userId: 5, role: 'editor' }]],
        expect: { toAdd: [{ userId: 7, role: 'viewer' }, { userId: 5, role: 'editor' }], toUpdate: [], toRemove: [] } },
      { args: [[{ userId: 4, role: 'viewer' }, { userId: 9, role: 'owner' }], []],
        expect: { toAdd: [], toUpdate: [], toRemove: [4, 9] } },
      { args: [[{ userId: 1, role: 'viewer' }], [{ userId: 1, role: 'editor' }, { userId: 1, role: 'viewer' }]],
        expect: { toAdd: [], toUpdate: [{ userId: 1, role: 'editor' }], toRemove: [] } },
      { args: [[{ userId: 1, role: 'viewer' }, { userId: 2, role: 'viewer' }], [{ userId: 3, role: 'viewer' }, { userId: 2, role: 'owner' }]],
        expect: { toAdd: [{ userId: 3, role: 'viewer' }], toUpdate: [{ userId: 2, role: 'owner' }], toRemove: [1] } },
    ],
    hints: ['Index `current` by userId (a `Map` from userId to role).', 'Build the desired map so the first entry for a user wins, then walk it once: missing in current → add; present with another role → update.', 'Whatever is in `current` but not in the desired map goes to `toRemove`.'],
    explanation: 'A pair that exists on both sides is the same link, so a changed role is an update of that row: its `joined_at` survives and the audit trail says "role changed", not "left and rejoined". Unchanged members produce no work at all, which keeps a no-op save free of writes.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'set-sync', 'sync-post-tags'),
  }),
  codeEx({
    slug: 'sync-post-tags',
    title: 'Challenge: an audited sync that preserves payload (real SQLite)',
    difficulty: 3,
    prompt: `*Project: Blog & CMS* syncs a bare \`post_tags(post_id, tag_id)\`. Here the links have identity and history:

\`\`\`sql
post_tags(id AUTOINCREMENT, post_id, tag_id, added_at, added_by, UNIQUE(post_id, tag_id))
tag_audit(id AUTOINCREMENT, post_id, tag_id, action 'attach'|'detach', actor, at)
\`\`\`

Export \`syncPostTags(db, postId, tagIds, actor, now)\` that makes the post's links equal the set \`tagIds\` (duplicates allowed in the input). ONE transaction contains every read and write of the call:

- Missing post → \`{ ok: false, error: 'not_found' }\`.
- Insert only the missing links (\`added_at = now\`, \`added_by = actor\`) and delete only the links that are no longer wanted. **Links that stay must not be written at all**: they keep their id, date and author.
- Write exactly one \`tag_audit\` row per link really added (\`'attach'\`) or removed (\`'detach'\`), with \`actor\` and \`at = now\`. A save that changes nothing writes no audit rows.
- Return \`{ ok: true, added, removed }\`: \`added\` in the order given (each id once), \`removed\` in ascending tag id.
- If any statement throws (an unknown tag id violates the foreign key), roll back links **and** audit rows, then rethrow.

Use placeholders and leave the connection usable.`,
    starter: S('syncPostTags(db, postId, tagIds, actor, now)'),
    solution: `export function syncPostTags(db, postId, tagIds, actor, now) {
  db.exec('BEGIN IMMEDIATE');
  try {
    if (!db.prepare('SELECT id FROM posts WHERE id = ?').get(postId)) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }
    const current = db.prepare('SELECT tag_id FROM post_tags WHERE post_id = ? ORDER BY tag_id').all(postId).map((r) => r.tag_id);
    const desired = [...new Set(tagIds)];
    const added = desired.filter((id) => !current.includes(id));
    const removed = current.filter((id) => !desired.includes(id));
    const audit = db.prepare('INSERT INTO tag_audit(post_id, tag_id, action, actor, at) VALUES (?, ?, ?, ?, ?)');
    const ins = db.prepare('INSERT INTO post_tags(post_id, tag_id, added_at, added_by) VALUES (?, ?, ?, ?)');
    for (const id of added) { ins.run(postId, id, now, actor); audit.run(postId, id, 'attach', actor, now); }
    const del = db.prepare('DELETE FROM post_tags WHERE post_id = ? AND tag_id = ?');
    for (const id of removed) { del.run(postId, id); audit.run(postId, id, 'detach', actor, now); }
    db.exec('COMMIT');
    return { ok: true, added, removed };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: [
      t('writes only the difference and audits exactly that', `${has('syncPostTags')} ${DB} ${TAG_SQL} assert.deepStrictEqual(mod.syncPostTags(db, 1, [2, 3, 3, 4], 'cy', 'd9'), { ok: true, added: [3, 4], removed: [1] }); assert.deepStrictEqual(${TAG_ROWS}, [{ id: 2, post_id: 1, tag_id: 2, added_at: 'd1', added_by: 'ana' }, { id: 3, post_id: 2, tag_id: 1, added_at: 'd2', added_by: 'ben' }, { id: 4, post_id: 1, tag_id: 3, added_at: 'd9', added_by: 'cy' }, { id: 5, post_id: 1, tag_id: 4, added_at: 'd9', added_by: 'cy' }], 'the untouched link keeps its id, date and author; other posts are not affected'); assert.equal(${N_WLOG}, 3, 'exactly 2 inserts and 1 delete on post_tags, and no updates'); assert.deepStrictEqual(${AUDIT}, [{ post_id: 1, tag_id: 3, action: 'attach', actor: 'cy', at: 'd9' }, { post_id: 1, tag_id: 4, action: 'attach', actor: 'cy', at: 'd9' }, { post_id: 1, tag_id: 1, action: 'detach', actor: 'cy', at: 'd9' }]); ${USABLE}`),
      t('an unchanged set writes no links and no audit rows', `${has('syncPostTags')} ${DB} ${TAG_SQL} assert.deepStrictEqual(mod.syncPostTags(db, 1, [2, 1, 2], 'cy', 'd9'), { ok: true, added: [], removed: [] }); assert.equal(${N_WLOG}, 0, 'no insert, delete or update may touch post_tags when the set is already right'); assert.equal(${N_AUDIT}, 0, 'nothing changed, so nothing is audited'); assert.deepStrictEqual(${TAG_ROWS}, ${TAG_ROWS_SEED}); ${USABLE}`),
      t('an unknown tag rolls back links and audit rows', `${has('syncPostTags')} ${DB} ${TAG_SQL} assert.throws(() => mod.syncPostTags(db, 1, [3, 999], 'cy', 'd9'), /FOREIGN KEY/i); assert.deepStrictEqual(${TAG_ROWS}, ${TAG_ROWS_SEED}, 'the post must keep exactly its old links after a failed sync'); assert.equal(${N_AUDIT}, 0, 'the audit must not describe a change that was rolled back'); ${USABLE}`),
      t('a failure late in the removals rolls back the earlier writes', `${has('syncPostTags')} ${DB} ${TAG_SQL} db.exec("CREATE TRIGGER boom BEFORE DELETE ON post_tags WHEN old.tag_id = 2 BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.syncPostTags(db, 1, [4], 'cy', 'd9'), /disk/); assert.deepStrictEqual(${TAG_ROWS}, ${TAG_ROWS_SEED}); assert.equal(${N_AUDIT}, 0); ${USABLE}`),
      t('a failing audit write rolls back the link change', `${has('syncPostTags')} ${DB} ${TAG_SQL} db.exec("CREATE TRIGGER boom BEFORE INSERT ON tag_audit BEGIN SELECT RAISE(ABORT, 'audit down'); END;"); assert.throws(() => mod.syncPostTags(db, 1, [1, 2, 3], 'cy', 'd9'), /audit down/); assert.deepStrictEqual(${TAG_ROWS}, ${TAG_ROWS_SEED}, 'a link change without its audit row must not survive'); ${USABLE}`),
      t('every read and write is inside one transaction', `${has('syncPostTags')} ${DB} ${TAG_SQL} ${TX_LOG} mod.syncPostTags(db, 1, [2, 3], 'cy', 'd9'); ${txWrapped('COMMIT')} mod.syncPostTags(db, 77, [1], 'cy', 'd9'); ${txWrapped('ROLLBACK')}`),
      t('an empty list removes every link of that post only', `${has('syncPostTags')} ${DB} ${TAG_SQL} assert.deepStrictEqual(mod.syncPostTags(db, 1, [], 'cy', 'd9'), { ok: true, added: [], removed: [1, 2] }); assert.deepStrictEqual(${TAG_ROWS}, [{ id: 3, post_id: 2, tag_id: 1, added_at: 'd2', added_by: 'ben' }]); assert.equal(${N_AUDIT}, 2); assert.deepStrictEqual(mod.syncPostTags(db, 3, [4, 1], 'cy', 'd9'), { ok: true, added: [4, 1], removed: [] });`),
      t('missing post; actor and now are bound', `${has('syncPostTags')} ${DB} ${TAG_SQL} assert.deepStrictEqual(mod.syncPostTags(db, 77, [1], 'cy', 'd9'), { ok: false, error: 'not_found' }); assert.equal(${N_WLOG}, 0); const hostile = "x'); DELETE FROM post_tags; --"; mod.syncPostTags(db, 3, [2], hostile, hostile); assert.deepStrictEqual(plain(db.prepare('SELECT added_at, added_by FROM post_tags WHERE post_id = 3').get()), { added_at: hostile, added_by: hostile }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM post_tags').get().n, 4); ${USABLE}`),
    ],
    hints: ['BEGIN first; read the current tag ids inside the transaction, ordered by tag id.', 'De-duplicate `tagIds`, then two filters give `added` and `removed`.', 'For each added id run the link INSERT and an `attach` audit INSERT; for each removed id the link DELETE (by post and tag) and a `detach` audit INSERT. COMMIT at the end, ROLLBACK in the `catch`.'],
    explanation: 'Because untouched links are never written, their ids, dates and authors survive, and a no-op save produces no writes and no history. Putting the read of the current set, the link writes and the audit rows in one transaction gives all-or-nothing behaviour in both directions: a bad tag id cannot leave the post half edited, and the audit can never record a change that was rolled back or miss one that was committed.',
    skills: ['sql-transactions', 'data-integrity'],
  }),
  codeEx({
    slug: 'my-teams-with-counts',
    title: 'A junction-scoped list with counts (real SQLite)',
    prompt: `*Data Access Layers* lists posts with their comment counts in one query. Here the list is scoped **through** the junction as well. Export \`listMyTeams(db, userId)\` for \`teams(id, name)\` and \`memberships(team_id, user_id, role, joined_at)\`. Return one row per team that \`userId\` is a member of, as \`{ id, name, role, memberCount }\`, ordered by name:

- \`role\` is the caller's own role in that team;
- \`memberCount\` is the number of **all** members of that team.

Teams the user does not belong to must not appear. Run ONE statement however many teams there are, and bind the user id.`,
    starter: S('listMyTeams(db, userId)'),
    solution: `export function listMyTeams(db, userId) {
  return db.prepare('SELECT t.id, t.name, mine.role, COUNT(*) AS memberCount FROM memberships mine JOIN teams t ON t.id = mine.team_id JOIN memberships m ON m.team_id = t.id WHERE mine.user_id = ? GROUP BY t.id ORDER BY t.name').all(userId).map((r) => ({ id: r.id, name: r.name, role: r.role, memberCount: r.memberCount }));
}`,
    tests: [
      t('my teams, my role, everyone counted', `${has('listMyTeams')} ${DB} ${TEAM_SQL} assert.deepStrictEqual(plain(mod.listMyTeams(db, 2)), [{ id: 20, name: 'Ops', role: 'owner', memberCount: 2 }, { id: 10, name: 'Web', role: 'editor', memberCount: 2 }]); assert.deepStrictEqual(plain(mod.listMyTeams(db, 1)), [{ id: 10, name: 'Web', role: 'owner', memberCount: 2 }]);`),
      t('counts follow the junction; other teams stay hidden', `${has('listMyTeams')} ${DB} ${TEAM_SQL} db.exec("INSERT INTO teams VALUES (30,'Data'); INSERT INTO memberships VALUES (30,4,'owner','2026-02-01'),(10,3,'viewer','2026-02-02'),(10,4,'viewer','2026-02-03')"); assert.deepStrictEqual(plain(mod.listMyTeams(db, 3)), [{ id: 20, name: 'Ops', role: 'viewer', memberCount: 2 }, { id: 10, name: 'Web', role: 'viewer', memberCount: 4 }], 'team Data must not be listed for Cy'); assert.deepStrictEqual(plain(mod.listMyTeams(db, 4)), [{ id: 30, name: 'Data', role: 'owner', memberCount: 1 }, { id: 10, name: 'Web', role: 'viewer', memberCount: 4 }]);`),
      t('no memberships, no teams', `${has('listMyTeams')} ${DB} ${TEAM_SQL} assert.deepStrictEqual(plain(mod.listMyTeams(db, 4)), []); assert.deepStrictEqual(plain(mod.listMyTeams(db, 999)), []);`),
      t('one bound statement, however many teams', `${has('listMyTeams')} ${DB} ${TEAM_SQL} for (let i = 100; i < 140; i++) { db.prepare('INSERT INTO teams VALUES (?, ?)').run(i, 'team' + i); db.prepare("INSERT INTO memberships VALUES (?, 4, 'viewer', 'd'), (?, 1, 'owner', 'd')").run(i, i); } ${COUNT_EXECS} const rows = mod.listMyTeams(db, 4); assert.equal(rows.length, 40); assert.ok(rows.every((r) => r.memberCount === 2 && r.role === 'viewer')); assert.equal(execs(), 1, 'ran ' + execs() + ' statements for 40 teams: count in SQL with a join, not one query per team'); assert.ok(sqlLog.every((s) => !/\\b4\\b/.test(s)), 'bind the user id: ' + sqlLog.join(' | '));`),
    ],
    hints: ['Join `memberships` twice with different aliases: one row is "mine" (filtered by the user id), the other alias stands for every member of the same team.', '`GROUP BY` the team and count the rows of the second alias; the first alias supplies `role`.'],
    explanation: 'The first use of `memberships` both scopes the list to the caller and carries the caller\'s role; the second counts everyone in the team. One grouped statement replaces a query per team, and because the caller\'s own row is always among the counted ones, an inner join is correct here: a team with no members cannot be "my team".',
    skills: ['sql-aggregation', 'authorization'],
  }),
  spotEx({
    slug: 'spot-join-fanout',
    title: 'Three members and two documents show as six of each',
    prompt: 'Team Web has 3 members and 2 documents, but the admin list shows "6 members, 6 documents". Teams with at most one document show correct member counts. Click **every** line that has to change.',
    code: code`
      SELECT t.id, t.name,
             COUNT(m.user_id) AS memberCount,
             COUNT(d.id) AS documentCount
      FROM teams t
      LEFT JOIN memberships m ON m.team_id = t.id
      LEFT JOIN documents d ON d.team_id = t.id
      GROUP BY t.id;
    `,
    bugLines: [2, 3],
    hints: ['How many joined rows does one team with 3 members and 2 documents produce?'],
    explanation: 'The two joins multiply: each of the 3 membership rows is paired with each of the 2 documents, giving 6 rows, and both plain counts on lines 2 and 3 count all of them. `COUNT(DISTINCT m.user_id)` and `COUNT(DISTINCT d.id)` count each member and document once. The joins themselves are right; LEFT keeps teams with no members or no documents.',
    skills: ['sql-aggregation', 'debugging'],
  }),
  parsonsEx({
    slug: 'parsons-sync',
    title: 'An audited sync in one transaction',
    prompt: 'Arrange the body of `syncPostTags(db, postId, tagIds, actor, now)` (the missing-post check and the `catch` are omitted). `attach(id)` inserts a link and its audit row; `detach(id)` deletes a link and writes its audit row.',
    lines: [
      "db.exec('BEGIN IMMEDIATE');",
      "const current = db.prepare('SELECT tag_id FROM post_tags WHERE post_id = ? ORDER BY tag_id').all(postId).map((r) => r.tag_id), desired = [...new Set(tagIds)];",
      'const added = desired.filter((id) => !current.includes(id)), removed = current.filter((id) => !desired.includes(id));',
      'added.forEach(attach); removed.forEach(detach);',
      "db.exec('COMMIT');",
      'return { ok: true, added, removed };',
    ],
    distractors: ["db.prepare('DELETE FROM post_tags WHERE post_id = ?').run(postId); desired.forEach(attach);"],
    hints: ['The read belongs inside the transaction.', 'Only the difference is written.'],
    explanation: 'Begin, read the current set, compute the difference, write only the difference, commit, report. The distractor is the delete-all shortcut: it would give every link a new id and author and audit attaches that never happened.',
  }),
  flashcard({
    slug: 'card-delete-all-insert-all',
    front: 'Name three costs of syncing a junction that has payload by "delete all, insert all".',
    back: 'Untouched links lose their ids and payload (`added_at`, `added_by`); the audit trail records writes that were not real changes; and concurrent saves overwrite each other more widely. It also writes rows when nothing changed.',
    explanation: 'The shortcut is only harmless for a payload-free junction that nothing references and nobody audits.',
  }),
  stepsEx({
    slug: 'worked-sync-race',
    title: 'Two editors save tags at once',
    prompt: 'A post has tags {sql, node}. Ana adds css and saves `[sql, node, css]`. At the same moment Ben adds react and saves `[sql, node, react]`. Each request reads the current set inside its own transaction.',
    steps: [
      { text: 'Ana\'s transaction runs first: current is {sql, node}, so `added = [css]` and `removed = []`. It commits.',
        question: 'Ben\'s transaction runs next and reads the current set. What is his `removed`?',
        options: ['Nothing, because he only added a tag', '[css]', '[sql, node]'], answer: 1 },
      { text: 'Ben\'s form was loaded before css existed, so his desired set does not contain it. Current is now {sql, node, css}: `added = [react]`, `removed = [css]`. A full-set save means "exactly these", so Ana\'s tag is removed, and the audit correctly says Ben detached it.',
        question: 'Which API shape lets both additions survive?',
        options: ['Sending the same full set a second time', 'Delete-all-insert-all', 'Separate attach and detach requests'], answer: 2 },
      { text: 'With `PUT /posts/1/tags/3` and `DELETE /posts/1/tags/3`, each request states one intention, and both links end up present. If the form must send the whole set, protect it with the version check from *Partial Updates & Change History*: Ben\'s stale version gets a 409 and he re-applies his change on fresh data.' },
    ],
    hints: ['A whole-set save says "exactly these".'],
    explanation: 'Diffing fixes payload loss and wasted writes, but a whole-set save still carries stale intent. Either send single attach/detach operations or guard the set with a version.',
  }),
  quiz({
    slug: 'quiz-n-plus-one-counts',
    prompt: 'A page lists the 50 teams a user belongs to, with member counts. The code loads the user\'s memberships in one query, then runs `SELECT COUNT(*) FROM memberships WHERE team_id = ?` for each team. How many statements does a single page view execute?',
    options: ['1', '2', '50', '51'],
    answer: 3,
    hints: ['One for the list, then one per row.'],
    explanation: 'One query loads the list and fifty more count members, the N+1 pattern from *Data Access Layers*. Joining `memberships` a second time and grouping returns every team with its count in a single statement.',
  }),
]);

export default module_(M, 'Many-to-Many Done Properly', [junctions, setSync]);
