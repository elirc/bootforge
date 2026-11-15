import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for System Design for CRUD Apps: the whole course reviewed through the
// teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").
// Nothing here is executed by the grader; SQL and JS snippets are read, ordered or completed.

const SCHEMA = 'schema-design';
const TXN = 'sql-transactions';
const AUTHZ = 'authorization';
const CONS = 'consistency';
const BUG = 'debugging';

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course: soft deletes and audit history, id schemes and JSON columns, tenant scoping and authorization, races and version columns, expand/contract migrations and backfills, keyset lists and search, and side effects like cache invalidation, webhooks and the outbox. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why does \`UNIQUE(email)\` break once you add soft deletes?*

1. Commit to an answer first, for example: "because deleted rows still exist".
2. Flip: the deleted row still holds the email, so a user who deletes their account can never sign up again. The fix is a **partial unique index**, \`CREATE UNIQUE INDEX ... ON users(email) WHERE deleted_at IS NULL\`.
3. You had the cause but not the fix. That is a partial answer, so press **Again**. Next time, push yourself to name the fix too, because the fix is what you will need in a design review.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Stopping at the definition. For a design course, a good answer names the failure *and* the mitigation.
`, [
  flashcard({ slug: 'card-soft-delete', front: 'What does a soft delete do, and what must every read do afterwards?', back: 'It sets `deleted_at` instead of removing the row. Every read must filter `WHERE deleted_at IS NULL`, and a purge job may still hard-delete old rows when privacy law requires real erasure.', explanation: 'Soft deletes buy undo, investigations and referential safety, at the cost of a filter every query must remember.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-partial-unique', front: 'How do you keep emails unique among live users while still letting a deleted user sign up again?', back: 'Use a partial unique index: `CREATE UNIQUE INDEX users_email_active ON users(email) WHERE deleted_at IS NULL;`. Dead rows are outside the index, so they no longer block the email.', explanation: 'A plain `UNIQUE(email)` counts soft-deleted rows too, which blocks re-signup forever.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-audit-same-txn', front: 'Why is the audit row written in the same transaction as the change it describes?', back: 'So the history can never disagree with the data. If the update rolls back, the audit row rolls back with it, and an audit row can never exist for a change that did not happen.', explanation: 'An audit log written outside the transaction drifts: failed updates leave history entries, and crashes leave changes with no history.', skills: [TXN] }),
  flashcard({ slug: 'card-autoinc-leak', front: 'Name two problems with exposing autoincrement ids in public URLs.', back: 'They leak volume (`/invoices/1042` tells a competitor how many invoices you have) and they are enumerable (try 1041, 1043...). They also need one central counter.', explanation: 'Autoincrement ids are fine internally; public ids should be unguessable or at least not rely on secrecy.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-uuid-locality', front: 'Why are random v4 UUIDs a poor primary key for a hot, append-heavy table?', back: 'Their 16 random bytes scatter inserts all over the index (poor locality), and they are not time-ordered. Sortable ids such as ULIDs or UUIDv7 land at the end of the index like an autoincrement.', explanation: 'Index locality matters for write-heavy tables: appending at one end keeps pages hot in memory.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-ulid-layout', front: 'What is inside a ULID-style id, and why does string order equal creation order?', back: '48 bits of milliseconds followed by 80 random bits, written in Crockford base32. The time comes first and is zero-padded to a fixed width, so comparing strings compares timestamps.', explanation: 'Fixed width plus time-first layout is what makes lexicographic order match numeric time order.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-json-column', front: 'When is a JSON column a poor fit?', back: 'When you need to filter, join, aggregate or enforce constraints on the values, such as tags you search by. JSON fits small, read-together, schemaless data like user preferences. The database will not validate its shape, so your code must.', explanation: 'Tags stored in JSON cannot have foreign keys and end up searched with slow `LIKE` or `json_each` scans.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-tenant-source', front: 'Where must the tenant id for a request come from?', back: 'From the authenticated session, resolved once per request. Never from the request body, a query string or a client-controlled header.', explanation: 'If the client chooses the tenant, any user can act inside any other customer account.', skills: [AUTHZ] }),
  flashcard({ slug: 'card-scoped-repo', front: 'What is a tenant-scoped repository?', back: 'A repository built per request with the tenant bound in, such as `projectRepo(db, tenantId)`. Every method adds `WHERE tenant_id = ?`, so route code cannot forget the filter.', explanation: 'Structural defenses beat remembering: the unscoped query simply cannot be written from a handler.', skills: [AUTHZ] }),
  flashcard({ slug: 'card-404-not-403', front: 'Why return 404, not 403, for a record that belongs to another tenant?', back: 'A 403 confirms the id exists. A 404 looks exactly like a record that does not exist, so it leaks nothing about other customers.', explanation: 'The scoped query finds nothing for another tenant id, so 404 also falls out of the code naturally.', skills: [AUTHZ] }),
  flashcard({ slug: 'card-composite-fk', front: 'What does `FOREIGN KEY(tenant_id, project_id) REFERENCES projects(tenant_id, id)` prevent?', back: 'A task in one tenant pointing at a project in another tenant. A foreign key on `project_id` alone would accept any project id.', explanation: 'Composite keys push the tenant rule into the schema, so even buggy code cannot cross tenants.', skills: [SCHEMA, AUTHZ] }),
  flashcard({ slug: 'card-deny-default', front: 'What does "deny by default" mean for a `can(user, action, resource)` policy?', back: 'Anything not explicitly allowed returns `false`: unknown roles, new actions and typos. A mistake locks someone out instead of granting access.', explanation: 'Allow-by-default policies quietly permit every new action until someone remembers to forbid it.', skills: [AUTHZ] }),
  flashcard({ slug: 'card-noisy-neighbor', front: 'What is a noisy neighbor, and name two defenses.', back: 'One tenant whose load (a bulk import, a runaway integration) slows everyone on shared infrastructure. Defenses: per-tenant quotas, fair (round-robin) job scheduling, outlier detection, and moving the biggest tenants to dedicated capacity.', explanation: 'Isolation is not only about data. Shared capacity needs fairness too.', skills: ['rate-limiting'] }),
  flashcard({ slug: 'card-check-then-act', front: 'What is the shape of a check-then-act race, and what are the two usual fixes?', back: 'Read, decide in code, then write: another request can change the data between the read and the write. Fix it by letting a constraint be the lock (`UNIQUE`), or by making the write conditional and atomic (`UPDATE ... WHERE remaining > 0`, then check `changes`).', explanation: 'Once several app servers run, two requests for the same row really do run at the same time.', skills: [CONS] }),
  flashcard({ slug: 'card-unique-lock', front: 'If a `UNIQUE` index is your lock, what must the application code still do?', back: 'Catch the constraint error, check that it really is that constraint, and turn it into a 409. Any other database error must be rethrown, not reported as "already exists".', explanation: 'The pre-check is only for friendly messages; the insert can still fail, so the error path is part of the design.', skills: [CONS] }),
  flashcard({ slug: 'card-412-428', front: 'For a PUT that requires `If-Match`, when does the server answer 412 and when 428?', back: '**428 Precondition Required** when the header is missing. **412 Precondition Failed** when the header names a version that is no longer current. Success returns 200 with the new `ETag`.', explanation: 'The ETag carries the version, so the precondition check is the HTTP face of `WHERE version = ?`.', skills: ['http-semantics', CONS] }),
  flashcard({ slug: 'card-expand-contract', front: 'List the six steps of an expand/contract change, such as renaming a column.', back: '1. Expand (add the new column). 2. Dual-write. 3. Backfill. 4. Switch reads. 5. Stop writing the old column. 6. Contract (drop it). Every running code version works between any two steps.', explanation: 'During a rolling deploy old and new servers run together, so one breaking change is split into several compatible ones.', skills: ['deployment'] }),
  flashcard({ slug: 'card-not-null-default', front: 'When is adding a `NOT NULL` column safe while old code is still running?', back: 'Only when it has a default. Old code omits the column in its INSERTs, so without a default those inserts fail the moment the migration runs.', explanation: '"The new code always sets it" is not enough: the old code is still live during the deploy window.', skills: ['deployment', SCHEMA] }),
  flashcard({ slug: 'card-backfill-rules', front: 'Name four rules for a safe backfill of millions of rows.', back: 'Small batches in short transactions; walk with a keyset cursor (`WHERE id > ?`), never OFFSET; persist the cursor in the same transaction as each batch; only touch rows that still need it; verify at the end.', explanation: 'These rules make a backfill cheap per batch, resumable after a crash and harmless to re-run.', skills: ['deployment'] }),
  flashcard({ slug: 'card-sticky-bucket', front: 'How do you assign users to a 10% feature-flag rollout so the choice is sticky?', back: 'Hash `flagKey + ":" + userId` to a bucket 0-99 and enable the flag when the bucket is below 10. The same user always gets the same bucket, raising the percentage only adds users, and each flag picks different users.', explanation: '`Math.random()` per request makes users flicker; hashing only the user id gives every experiment the same users.', skills: ['deployment'] }),
  flashcard({ slug: 'card-keyset-tiebreak', front: 'Why must a "newest first" cursor include `id` and not just `created_at`?', back: '`created_at` is not unique. Rows that share a timestamp at a page boundary would be skipped or repeated. The cursor is `(created_at, id)` compared as a tuple: `WHERE (created_at, id) < (?, ?)`.', explanation: 'The tie-breaker turns the sort key into a unique key, so "after the last row" is well defined.', skills: ['pagination'] }),
  flashcard({ slug: 'card-inverted-index', front: 'What is an inverted index, and why does it beat `LIKE \'%word%\'`?', back: 'A map from each word to the documents that contain it (posting lists). A search intersects the lists for its words. `LIKE` with a leading wildcard cannot use a B-tree index, so it scans every row.', explanation: 'The index must be updated on every write, including removing a document\'s old terms.' }),
  flashcard({ slug: 'card-summary-table', front: 'What are the two ways to keep a reporting summary table fresh?', back: 'Update it in the same transaction as each write (always exact, adds write cost), or refresh it incrementally from a watermark such as the last processed id (cheap writes, slightly stale). Keep a rebuild path either way.', explanation: 'Reports read millions of rows; summaries keep that work off the OLTP request path.', skills: [TXN] }),
  flashcard({ slug: 'card-generation-keys', front: 'How does a generation number in list cache keys solve list invalidation?', back: 'List keys include the scope generation, such as `list:project:7:g12:status=open`. Any write to project 7 bumps the generation to 13, so every old list key becomes unreachable at once and ages out by TTL or LRU.', explanation: 'You cannot enumerate every filtered list that contains an item, but you can change the namespace they all live in.', skills: ['caching'] }),
  flashcard({ slug: 'card-invalidate-after-commit', front: 'Why delete a cache entry after the commit and not before it?', back: 'If you delete first, a reader can miss, load the old row from the database and put it back in the cache before your transaction commits. The cache then holds stale data until the TTL.', explanation: 'Delete-on-write after commit is the simple rule that keeps cache-aside correct.', skills: ['caching', CONS] }),
  flashcard({ slug: 'card-outbox', front: 'What does the transactional outbox guarantee for a CRUD create?', back: 'The event row (`task.created`) is inserted in the same transaction as the task, so either both exist or neither does. A relay publishes outbox rows afterwards, at least once, and consumers dedupe by event id.', explanation: 'Sending the webhook inside the transaction can announce rows that roll back; sending after commit can be lost on a crash.', skills: ['background-jobs', 'idempotency'] }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. In this course the order usually *is* the design: guard before query, write before audit, commit before side effect, expand before contract.

Some problems include **distractors**: plausible lines that do not belong. They are usually the unsafe version of a correct line, such as an unscoped query or a hard delete. Leave them out.

### Worked example

Goal: create a task and its outbox event atomically. Scrambled:

\`\`\`js
    db.exec('COMMIT');
  db.exec('BEGIN');
    const { lastInsertRowid: id } = db.prepare('INSERT INTO tasks(title) VALUES (?)').run(title);
    db.prepare('INSERT INTO outbox(topic, payload) VALUES (?, ?)').run('task.created', JSON.stringify({ id: Number(id) }));
\`\`\`

Reasoning: the transaction opens first. The outbox payload uses \`id\`, so the task insert must come before it. \`COMMIT\` closes the transaction last. A distractor such as \`await sendWebhook(...)\` inside the transaction would be the classic mistake: it announces a task that might still roll back.

### Common mistakes

- Ignoring data dependencies. If a line uses a variable, the line that creates it must come earlier.
- Picking the shorter, unsafe distractor. In this course the correct line usually carries an extra condition such as \`AND tenant_id = ?\` or \`AND deleted_at IS NULL\`.
`, [
  parsonsEx({
    slug: 'parsons-soft-delete', title: 'An idempotent soft delete', difficulty: 1,
    prompt: 'Arrange the lines into `softDelete(db, clock, id)`. It stamps `deleted_at` and `updated_at` with one clock reading, never overwrites an earlier deletion, and returns whether a live row was deleted.',
    lines: ['function softDelete(db, clock, id) {', '  const now = clock.now();', "  const r = db.prepare('UPDATE users SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL').run(now, now, id);", '  return r.changes === 1;', '}'],
    distractors: ["  const r = db.prepare('DELETE FROM users WHERE id = ?').run(id);"],
    hints: ['A soft delete is an UPDATE, not a DELETE.', 'The `now` variable is used by the update, so it must exist first.'],
    explanation: 'One clock reading feeds both timestamps so they agree. The `AND deleted_at IS NULL` guard makes the call idempotent: a second delete changes nothing and returns `false`. The `DELETE` distractor is a hard delete, which loses the row and its history.',
    skills: [SCHEMA],
  }),
  parsonsEx({
    slug: 'parsons-audited-rename', title: 'Change plus audit row, atomically',
    prompt: 'Arrange the lines into `auditedRename`. The rename and its audit row must commit together, a missing user must throw `not found` and leave no audit row, and any error must roll back and be rethrown.',
    lines: [
      'function auditedRename(db, clock, actor, id, name) {',
      "  db.exec('BEGIN');",
      '  try {',
      "    const r = db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, id);",
      "    if (r.changes !== 1) throw new Error('not found');",
      "    db.prepare('INSERT INTO audit_log(entity_id, actor, changes, at) VALUES (?, ?, ?, ?)').run(id, actor, JSON.stringify({ name: { to: name } }), clock.now());",
      "    db.exec('COMMIT');",
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    hints: ['The audit row should only be written once you know the update changed a row.', 'ROLLBACK belongs in the catch block, followed by rethrowing.'],
    explanation: 'The update runs first so its `changes` can be checked; throwing on zero skips the audit insert and lands in the catch, which rolls back. Because both writes sit between `BEGIN` and `COMMIT`, the audit log can never disagree with the data.',
    skills: [TXN],
  }),
  parsonsEx({
    slug: 'parsons-encode-time', title: 'Encode the time part of a ULID',
    prompt: 'Arrange the lines into `encodeTime(ms)`: 10 Crockford base32 characters, most significant first, zero-padded, so string order matches time order. `ALPH` is the 32-character alphabet.',
    lines: ['function encodeTime(ms) {', "  let out = '';", '  for (let i = 0; i < 10; i++) {', '    out = ALPH[ms % 32] + out;', '    ms = Math.floor(ms / 32);', '  }', '  return out;', '}'],
    distractors: ['    out = out + ALPH[ms % 32];'],
    hints: ['The lowest 5 bits are the rightmost character, so each new character goes on the left.', 'Read `ms % 32` before you shift `ms` right.'],
    explanation: 'Each iteration peels the lowest 5 bits off `ms` and prepends their character, then shifts right by dividing by 32. Ten iterations always produce 10 characters, padding with `0`. The distractor appends instead, which reverses the digits and breaks sort order.',
    skills: [SCHEMA],
  }),
  parsonsEx({
    slug: 'parsons-project-repo', title: 'A tenant-scoped repository',
    prompt: 'Arrange the lines into `projectRepo(db, tenantId)`. It refuses to build without a tenant, and `get(id)` returns `null` for a project in another tenant.',
    lines: [
      'function projectRepo(db, tenantId) {',
      "  if (!tenantId) throw new Error('tenant required');",
      '  return {',
      '    get(id) {',
      "      return db.prepare('SELECT id, name FROM projects WHERE tenant_id = ? AND id = ?').get(tenantId, id) ?? null;",
      '    },',
      '  };',
      '}',
    ],
    distractors: ["      return db.prepare('SELECT id, name FROM projects WHERE id = ?').get(id) ?? null;"],
    hints: ['Which query can never return another tenant\'s row?'],
    explanation: 'The guard stops anyone from building an unscoped repository. Inside `get`, the query filters on both tenant and id, so another tenant\'s id finds nothing and the API answers 404. The distractor is the classic IDOR: any guessed id would load.',
    skills: [AUTHZ],
  }),
  parsonsEx({
    slug: 'parsons-can', title: 'A deny-by-default policy',
    prompt: 'Arrange the lines into `can(user, action, resource)`. Users from another tenant can do nothing. Any member can read. Viewers can do nothing else. Editors can update, and can delete only what they own.',
    lines: [
      'function can(user, action, resource) {',
      '  if (!user || user.tenantId !== resource.tenantId) return false;',
      "  if (action === 'read') return true;",
      "  if (user.role === 'viewer') return false;",
      "  if (action === 'update') return true;",
      "  return action === 'delete' && resource.ownerId === user.id;",
      '}',
    ],
    hints: ['The tenant rule comes before every role rule.', 'If the viewer check came before the read check, could a viewer still read?'],
    explanation: 'The tenant check short-circuits everything. Reads are allowed next, so viewers keep read access, and only then are viewers refused everything else. Editors pass the update check, and the final line allows delete only for the owner. Any other action falls to `false`: deny by default.',
    skills: [AUTHZ],
  }),
  parsonsEx({
    slug: 'parsons-quota-insert', title: 'A quota check that cannot race', difficulty: 1,
    prompt: 'Arrange the SQL into one statement that inserts a project only while the tenant has fewer than the plan limit. Parameters: tenant id, name, tenant id, limit.',
    lines: ['INSERT INTO projects(tenant_id, name)', 'SELECT ?, ?', 'WHERE (SELECT COUNT(*) FROM projects', '       WHERE tenant_id = ?) < ?;'],
    distractors: ['SELECT COUNT(*) AS n FROM projects WHERE tenant_id = ?;'],
    hints: ['`INSERT ... SELECT` inserts zero rows when the `WHERE` is false.'],
    explanation: 'The count and the insert are one statement, so two parallel requests cannot both see "2 of 3" and both insert. The application checks `changes`: 0 means the tenant is at its limit. The distractor is the separate count query that makes count-then-insert race.',
    skills: [CONS, 'rate-limiting'],
  }),
  parsonsEx({
    slug: 'parsons-take-seat', title: 'Reserve the last seat atomically', difficulty: 1,
    prompt: 'Arrange the lines into `takeSeat(db, eventId)`, which returns `true` when a seat was taken and `false` when the event is sold out. Two buyers for the last seat must never both succeed.',
    lines: ['function takeSeat(db, eventId) {', "  const r = db.prepare('UPDATE events SET remaining = remaining - 1 WHERE id = ? AND remaining > 0').run(eventId);", '  return r.changes === 1;', '}'],
    distractors: ["  const { remaining } = db.prepare('SELECT remaining FROM events WHERE id = ?').get(eventId);"],
    hints: ['There is no SELECT in the safe version.'],
    explanation: 'The guard `remaining > 0` and the decrement run as one statement, so the database decides atomically. The loser of the race changes zero rows. The distractor starts a check-then-act sequence that two requests can both pass.',
    skills: [CONS],
  }),
  parsonsEx({
    slug: 'parsons-claim-username', title: 'Let the constraint decide',
    prompt: 'Arrange the lines into `claimUsername`. A UNIQUE index on `usernames(name)` is the lock: a duplicate returns 409, and any other database error is rethrown.',
    lines: [
      'function claimUsername(db, userId, name) {',
      '  try {',
      "    db.prepare('INSERT INTO usernames(name, user_id) VALUES (?, ?)').run(name, userId);",
      '    return { status: 201 };',
      '  } catch (err) {',
      '    if (!/UNIQUE/.test(err.message)) throw err;',
      '    return { status: 409 };',
      '  }',
      '}',
    ],
    distractors: ['    if (/UNIQUE/.test(err.message)) throw err;'],
    hints: ['Only the uniqueness failure means "taken".'],
    explanation: 'The insert either succeeds (201) or the UNIQUE index rejects it, however the requests interleave. The catch block rethrows anything that is not the uniqueness error, so a foreign key or disk error is not misreported as "taken". The distractor inverts that test.',
    skills: [CONS, 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-versioned-update', title: 'A versioned update with a useful conflict',
    prompt: 'Arrange the lines into `updateTitle(db, id, title, expected)`. It succeeds only if the doc is still at `expected`, and on failure tells "not found" apart from "conflict".',
    lines: [
      'function updateTitle(db, id, title, expected) {',
      "  const r = db.prepare('UPDATE docs SET title = ?, version = version + 1 WHERE id = ? AND version = ?').run(title, id, expected);",
      '  if (r.changes === 1) return { ok: true, version: expected + 1 };',
      "  const cur = db.prepare('SELECT version FROM docs WHERE id = ?').get(id);",
      "  if (!cur) return { ok: false, reason: 'not found' };",
      "  return { ok: false, reason: 'conflict', version: cur.version };",
      '}',
    ],
    distractors: ["  const r = db.prepare('UPDATE docs SET title = ?, version = version + 1 WHERE id = ?').run(title, id);"],
    hints: ['The version check belongs inside the UPDATE itself.', 'Only read the row when the update failed.'],
    explanation: 'The conditional update is race-free because the check and the write are one statement. Only on failure do we read the row: missing means 404, present means someone saved first, and the current version goes back to the client. The distractor bumps the version but never checks it.',
    skills: [CONS],
  }),
  parsonsEx({
    slug: 'parsons-rename-plan', title: 'Rename a column with expand/contract',
    prompt: 'Arrange the steps that rename `users.name` to `full_name` with no downtime during rolling deploys.',
    lines: [
      'ALTER TABLE users ADD COLUMN full_name TEXT;',
      '-- deploy: write name and full_name, keep reading name',
      'UPDATE users SET full_name = name WHERE full_name IS NULL;  -- in batches',
      '-- deploy: read full_name, keep writing both',
      '-- deploy: read and write only full_name',
      'ALTER TABLE users DROP COLUMN name;',
    ],
    distractors: ['ALTER TABLE users RENAME COLUMN name TO full_name;'],
    hints: ['Dual-write must start before the backfill, or rows written during the backfill are missed.', 'The old column is dropped only when no running code touches it.'],
    explanation: 'Expand adds the column, dual-write keeps new rows complete, the backfill fills old rows, reads switch, writes to the old column stop, and only then is it dropped. The one-step rename is the distractor: every old server still selecting `name` would start failing.',
    skills: ['deployment', SCHEMA],
  }),
  parsonsEx({
    slug: 'parsons-fnv-bucket', title: 'Deterministic rollout bucket',
    prompt: 'Arrange the lines into `bucket(key)`, an FNV-1a hash of `key` mapped to 0-99. FNV-1a XORs each character in, then multiplies by the prime.',
    lines: ['function bucket(key) {', '  let h = 0x811c9dc5;', '  for (let i = 0; i < key.length; i++) {', '    h ^= key.charCodeAt(i);', '    h = Math.imul(h, 0x01000193) >>> 0;', '  }', '  return h % 100;', '}'],
    distractors: ['  return Math.floor(Math.random() * 100);'],
    hints: ['FNV-1a: XOR first, then multiply.', 'A rollout bucket must give the same user the same answer on every server.'],
    explanation: 'The hash starts from the offset basis, XORs each character code in, then multiplies with 32-bit `Math.imul` and keeps it unsigned with `>>> 0`. `% 100` maps it to a bucket. The random distractor would make users flicker between old and new behavior.',
    skills: ['deployment'],
  }),
  parsonsEx({
    slug: 'parsons-keyset-sql', title: 'One keyset page with a filter',
    prompt: 'Arrange the SQL for "published posts, newest first, after the cursor". The cursor is `(created_at, id)`.',
    lines: ['SELECT id, created_at FROM posts', "WHERE status = 'published'", '  AND (created_at, id) < (?, ?)', 'ORDER BY created_at DESC, id DESC', 'LIMIT ?;'],
    distractors: ['  AND created_at < ?'],
    hints: ['`created_at` alone is not unique.'],
    explanation: 'The row-value comparison picks rows strictly after the last one in `(created_at DESC, id DESC)` order, so ties at a page boundary are neither skipped nor repeated. The distractor compares only `created_at` and skips rows that share the boundary timestamp. An index on `(status, created_at, id)` serves this query without sorting.',
    skills: ['pagination'],
  }),
  parsonsEx({
    slug: 'parsons-cache-aside', title: 'Cache-aside read',
    prompt: 'Arrange the lines into `getItem(id)`: serve hits from `cache`, load misses from `repo`, and never cache "not found" so a later create is visible.',
    lines: ['function getItem(id) {', "  const key = 'item:' + id;", '  if (cache.has(key)) return cache.get(key);', '  const item = repo.get(id);', '  if (item != null) cache.set(key, item);', '  return item ?? null;', '}'],
    distractors: ['  cache.set(key, item);'],
    hints: ['What happens if a missing item is cached and then created?'],
    explanation: 'A hit returns immediately; a miss loads from the database and fills the cache only for real items. The unconditional `cache.set` distractor would cache `null`, so a record created later would stay invisible until the entry expired.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-outbox-create', title: 'The outbox applied to a create',
    prompt: 'Arrange the lines into `createTask`. The task and its `task.created` outbox row commit together; nothing leaves the process inside the transaction.',
    lines: [
      'function createTask(db, clock, title) {',
      "  db.exec('BEGIN');",
      '  try {',
      "    const { lastInsertRowid } = db.prepare('INSERT INTO tasks(title) VALUES (?)').run(title);",
      "    db.prepare('INSERT INTO outbox(topic, payload, created_at) VALUES (?, ?, ?)').run('task.created', JSON.stringify({ id: Number(lastInsertRowid), title }), clock.now());",
      "    db.exec('COMMIT');",
      '    return Number(lastInsertRowid);',
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ["    sendWebhook({ type: 'task.created', id: Number(lastInsertRowid), title });"],
    hints: ['The outbox payload needs the new id.', 'Which line would announce a task that might still roll back?'],
    explanation: 'The outbox row uses the id from the task insert, and both commit together, so an event exists exactly when the task does. A relay publishes the row later. The `sendWebhook` distractor inside the transaction could announce a task that then rolls back.',
    skills: ['background-jobs', TXN],
  }),
  parsonsEx({
    slug: 'parsons-sign-payload', title: 'Sign a webhook payload',
    prompt: 'Arrange the lines into `signPayload(secret, timestamp, body)`, returning `t=<ts>,v1=<hex>` where the HMAC covers `timestamp + "." + body` exactly as sent.',
    lines: ["import { createHmac } from 'node:crypto';", 'function signPayload(secret, timestamp, body) {', "  const mac = createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex');", "  return 't=' + timestamp + ',v1=' + mac;", '}'],
    distractors: ["  const mac = createHmac('sha256', secret).update(body).digest('hex');"],
    hints: ['Replay protection only works if the timestamp is inside the signed message.'],
    explanation: 'Signing `timestamp.body` binds the time to the payload, so an attacker cannot replay an old body with a fresh timestamp. The raw body is signed exactly as sent. The distractor signs only the body, so the timestamp could be swapped freely.',
  }),
]);

// ---------------------------------------------------------------- fill in the blanks
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished query or function with a few blanks. Each blank is one design decision: the filter that keeps a tenant isolated, the condition that makes a write atomic, the status code a precondition returns.

Type exactly what belongs in each blank. Spacing does not matter. Code blanks are case-sensitive, so type SQL keywords in capitals as the snippet does. Text blanks (prose) ignore case.

### Worked example

\`\`\`sql
UPDATE events SET remaining = remaining - 1
WHERE id = ? AND remaining ___ 0;
\`\`\`

The statement must refuse to sell a seat that does not exist. The guard has to be true only while at least one seat is left, so the blank is \`>\`. With \`>=\`, the last decrement would take \`remaining\` from 0 to -1. The code then checks \`changes\`: 1 means a seat was taken, 0 means sold out.

### Common mistakes

- Typing a whole clause when the blank is one token.
- Lowercase keywords in a code blank: \`is null\` is not the same answer as \`IS NULL\` here.
- Forgetting the *direction* of a comparison. Newest-first lists compare with \`<\`, oldest-first with \`>\`.
`, [
  fillEx({
    slug: 'fill-soft-delete-filter', title: 'Hide soft-deleted rows',
    prompt: 'Complete the login lookup so a soft-deleted user cannot log in.',
    template: 'SELECT id, password_hash FROM users\nWHERE email = ? AND deleted_at ___;',
    blanks: [['IS NULL', 'is null']],
    hints: ['A live row has no deletion time. How does SQL test for "no value"?'],
    explanation: 'Live rows have `deleted_at` set to NULL, and SQL tests that with `IS NULL` (`= NULL` is never true). Forgetting this filter in one query, such as login, is the classic soft-delete bug.',
    skills: [SCHEMA],
  }),
  fillEx({
    slug: 'fill-partial-index', title: 'A partial unique index',
    prompt: 'Make emails unique among live users only, so a deleted user can sign up again.',
    template: 'CREATE ___ INDEX users_email_active ON users(email)\n___ deleted_at IS NULL;',
    blanks: [['UNIQUE', 'unique'], ['WHERE', 'where']],
    hints: ['A partial index has a condition, written like a query filter.'],
    explanation: '`CREATE UNIQUE INDEX ... WHERE deleted_at IS NULL` enforces uniqueness only for rows that match the condition. Soft-deleted rows fall outside the index, so they stop blocking the email.',
    skills: [SCHEMA],
  }),
  fillEx({
    slug: 'fill-stamp', title: 'Server-owned timestamps',
    prompt: 'Complete `stamp`: a new record gets `createdAt = now`, an existing one keeps its original `createdAt`, and `updatedAt` is always `now`. Values in `input` must not override them.',
    template: 'function stamp(input, existing, now) {\n  return {\n    ...input,\n    createdAt: existing ? existing.___ : now,\n    updatedAt: ___,\n  };\n}',
    blanks: [['createdAt'], ['now']],
    hints: ['The spread comes first, so the fields after it win.'],
    explanation: 'Placing the timestamps after `...input` means a client-sent `createdAt` is overwritten. Existing records keep their original creation time, and `now` comes from an injected clock rather than `Date.now()`.',
  }),
  fillEx({
    slug: 'fill-json-extract', title: 'Query a JSON column',
    prompt: 'Find users whose preferences JSON has `theme` set to the bound value.',
    template: "SELECT id FROM users\nWHERE ___(prefs, '$.theme') = ?;",
    blanks: [['json_extract']],
    hints: ['SQLite has a function that pulls one value out of a JSON document by path.'],
    explanation: '`json_extract(prefs, \'$.theme\')` reads one value from the JSON column. It works for occasional lookups, but values you filter on often belong in real columns or tables. The compared value stays a bound parameter.',
    skills: [SCHEMA],
  }),
  fillEx({
    slug: 'fill-tenant-update', title: 'Scope the write, not just the read',
    prompt: 'Complete the rename so it can never change another tenant\'s project.',
    template: 'UPDATE projects SET name = ?\nWHERE ___ = ? AND id = ?;',
    blanks: [['tenant_id']],
    hints: ['Reads are usually scoped. Updates and deletes are where the filter gets forgotten.'],
    explanation: 'With `tenant_id = ?` in the WHERE, a request for another tenant\'s id changes zero rows and the API returns 404. Without it, `UPDATE ... WHERE id = ?` edits any customer\'s row.',
    skills: [AUTHZ],
  }),
  fillEx({
    slug: 'fill-composite-fk', title: 'A composite foreign key',
    prompt: 'Make the database refuse a task that points at another tenant\'s project. `projects` has `UNIQUE(tenant_id, id)`.',
    template: 'CREATE TABLE tasks(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL,\n  project_id INTEGER NOT NULL, title TEXT NOT NULL,\n  FOREIGN KEY(tenant_id, project_id) REFERENCES projects(___, ___));',
    blanks: [['tenant_id'], ['id']],
    hints: ['The referenced columns pair up with `(tenant_id, project_id)` in order.'],
    explanation: 'The pair `(tenant_id, project_id)` must match a project\'s `(tenant_id, id)`, so the task and its project always share a tenant. A foreign key on `project_id` alone would accept any tenant\'s project.',
    skills: [SCHEMA, AUTHZ],
  }),
  fillEx({
    slug: 'fill-authz-status', title: 'Authorization status codes', mode: 'text',
    prompt: 'Fill each blank with an HTTP status code.',
    template: 'A request with no valid session gets ___. A request for a record in another tenant gets ___, so it does not confirm the record exists. A visible record the user\'s role may not change gets ___.',
    blanks: [['401'], ['404'], ['403']],
    hints: ['Unauthenticated, invisible, forbidden.'],
    explanation: '401 means "who are you?". Another tenant\'s record is invisible, so it is 404 exactly like a missing one. 403 is for records the user can see but may not act on.',
    skills: [AUTHZ, 'http-semantics'],
  }),
  fillEx({
    slug: 'fill-atomic-decrement', title: 'Atomic conditional decrement',
    prompt: 'Complete `takeSeat` so two buyers for the last seat cannot both succeed.',
    template: "function takeSeat(db, eventId) {\n  const r = db.prepare('UPDATE events SET remaining = remaining - 1 WHERE id = ? AND remaining ___ 0').run(eventId);\n  return r.___ === 1;\n}",
    blanks: [['>'], ['changes']],
    hints: ['The guard must be false once no seats remain.', 'The result object reports how many rows the statement modified.'],
    explanation: 'The guard `remaining > 0` and the decrement are evaluated together, so only one of two racing statements matches the last seat. `r.changes` tells the caller whether this request got it.',
    skills: [CONS],
  }),
  fillEx({
    slug: 'fill-version-where', title: 'Optimistic concurrency',
    prompt: 'Complete the update so a save based on a stale version changes nothing.',
    template: 'UPDATE docs SET title = ?, version = version ___ 1\nWHERE id = ? AND ___ = ?;',
    blanks: [['+'], ['version']],
    hints: ['Every successful write moves the version forward.', 'The expected version must be part of the condition.'],
    explanation: 'Each successful save bumps the version, and the WHERE accepts only the version the client based its edit on. A stale save matches no row, `changes` is 0, and the server answers 409 or 412 with the current state.',
    skills: [CONS],
  }),
  fillEx({
    slug: 'fill-precondition-codes', title: 'If-Match status codes',
    prompt: 'Complete the precondition check for a PUT that requires `If-Match`.',
    template: "function precondition(ifMatch, currentVersion) {\n  if (ifMatch === undefined) return ___;\n  if (ifMatch !== '\"' + currentVersion + '\"') return ___;\n  return 200;\n}",
    blanks: [['428'], ['412']],
    hints: ['One code means "you must send the header", the other "your header is stale".'],
    explanation: '428 Precondition Required tells the client it must send `If-Match`. 412 Precondition Failed means the ETag it sent is no longer current, so its edit was based on an old version.',
    skills: ['http-semantics', CONS],
  }),
  fillEx({
    slug: 'fill-vocab-concurrency', title: 'Concurrency vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Reading a value, deciding in code and then writing it is the check-then-___ race. When a stale save silently erases a newer one, that is a lost ___. A client-generated key stored with the first response, so a retried POST replays it, is an ___ key.',
    blanks: [['act'], ['update'], ['idempotency']],
    hints: ['These terms come from the concurrency module.'],
    explanation: 'Check-then-act is the shape of most CRUD races. Lost updates are the same race between people over minutes. Idempotency keys turn retries and double submits into replays instead of duplicates.',
    skills: [CONS, 'idempotency'],
  }),
  fillEx({
    slug: 'fill-not-null-default', title: 'A NOT NULL column old code can live with',
    prompt: 'Add a `plan` column that old servers (which do not know about it) can keep inserting into during the rolling deploy.',
    template: "ALTER TABLE accounts ADD COLUMN plan TEXT NOT NULL ___ 'free';",
    blanks: [['DEFAULT', 'default']],
    hints: ['Old INSERT statements omit the column entirely.'],
    explanation: 'Old code inserts rows without `plan`. With `DEFAULT \'free\'`, those inserts still satisfy `NOT NULL`. Without a default they would fail the moment the migration ran.',
    skills: ['deployment', SCHEMA],
  }),
  fillEx({
    slug: 'fill-vocab-migrations', title: 'Migration vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Adding the new column is the ___ step, and dropping the old column at the very end is the ___ step. Copying existing rows into the new column in small batches is called a ___.',
    blanks: [['expand'], ['contract'], ['backfill']],
    hints: ['The pattern is named after its first and last steps.'],
    explanation: 'Expand/contract splits a breaking change into compatible steps. The backfill sits in the middle, after dual-writes begin and before reads switch.',
    skills: ['deployment'],
  }),
  fillEx({
    slug: 'fill-backfill-cursor', title: 'A backfill cursor',
    prompt: 'Complete the batch query so each batch starts right after the last processed id, whatever rows were inserted or deleted meanwhile.',
    template: 'SELECT id, email FROM users\nWHERE id ___ ? AND email_norm IS NULL\nORDER BY id\n___ ?;',
    blanks: [['>'], ['LIMIT', 'limit']],
    hints: ['Seek past the cursor instead of skipping a count of rows.'],
    explanation: '`WHERE id > ?` seeks through the primary key index, so every batch costs the same and inserts or deletes cannot shift the window. `email_norm IS NULL` makes re-running harmless, and `LIMIT` keeps each transaction short.',
    skills: ['deployment', 'pagination'],
  }),
  fillEx({
    slug: 'fill-flag-enabled', title: 'Evaluate a percentage rollout',
    prompt: 'Complete `isEnabled` so a 10% rollout enables buckets 0-9, and each flag picks its own users.',
    template: "function isEnabled(flagKey, userId, percent) {\n  return bucket(___ + ':' + userId) ___ percent;\n}",
    blanks: [['flagKey'], ['<']],
    hints: ['Hashing only the user id would give every flag the same users.', 'Buckets run from 0 to 99.'],
    explanation: 'Including the flag key in the hashed string spreads different flags over different users. `bucket < percent` enables exactly `percent` of the 100 buckets, and raising the percentage only adds users.',
    skills: ['deployment'],
  }),
  fillEx({
    slug: 'fill-limit-plus-one', title: 'Next page without counting',
    prompt: 'Fetch one extra row to learn whether another page exists, then return only `limit` items.',
    template: 'const rows = stmt.all(cursor.createdAt, cursor.id, limit ___ 1);\nconst items = rows.slice(0, limit);\nconst hasNext = rows.length ___ limit;',
    blanks: [['+'], ['>']],
    hints: ['If the extra row came back, there is more.'],
    explanation: 'Asking for `limit + 1` rows costs almost nothing and replaces a `COUNT(*)` over every matching row. If more than `limit` rows came back, there is a next page, and its cursor is built from the last item actually returned.',
    skills: ['pagination'],
  }),
  fillEx({
    slug: 'fill-summary-upsert', title: 'Maintain a summary row on write',
    prompt: 'Inside the same transaction as the sale, add it to its day\'s summary row, creating the row on the first sale of the day.',
    template: 'INSERT INTO daily_sales(day, orders, revenue_cents) VALUES (?, 1, ?)\nON ___(day) DO UPDATE SET orders = orders + 1,\n  revenue_cents = revenue_cents + ___.revenue_cents;',
    blanks: [['CONFLICT', 'conflict'], ['excluded']],
    hints: ['SQLite upserts are written `ON CONFLICT(...) DO UPDATE`.', 'The row you tried to insert is available under a special table name.'],
    explanation: '`ON CONFLICT(day) DO UPDATE` turns the insert into an increment once the day\'s row exists, and `excluded` refers to the values from the attempted insert. Doing it in the sale\'s transaction keeps the summary exact.',
    skills: [TXN, 'sql-aggregation'],
  }),
  fillEx({
    slug: 'fill-delete-on-write', title: 'Invalidate after commit',
    prompt: 'Complete the write path of a cache-aside repository: commit first, then make the next read reload the fresh row.',
    template: "update(id, patch) {\n  const updated = repo.update(id, patch);\n  cache.___('item:' + id);\n  return updated;\n}",
    blanks: [['delete']],
    hints: ['The rule is "delete, do not update, on write".'],
    explanation: 'Deleting the key after the commit means the next read misses and loads the committed row. Writing the new value into the cache from the write path races with concurrent readers and other writers.',
    skills: ['caching'],
  }),
  fillEx({
    slug: 'fill-timing-safe', title: 'Compare signatures safely',
    prompt: 'Complete the webhook receiver\'s comparison so its timing does not reveal how many characters matched.',
    template: "const a = Buffer.from(expectedHex, 'hex');\nconst b = Buffer.from(givenHex, 'hex');\nreturn a.length === b.length && crypto.___(a, b);",
    blanks: [['timingSafeEqual']],
    hints: ['`node:crypto` has a constant-time comparison for buffers of equal length.'],
    explanation: '`timingSafeEqual` takes the same time whatever the contents, so an attacker cannot learn the signature byte by byte. It throws on different lengths, which is why the length check comes first.',
  }),
  fillEx({
    slug: 'fill-vocab-side-effects', title: 'Side-effect vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Writing the event row in the same transaction as the CRUD change is the transactional ___ pattern. Delivery is at least ___, so receivers dedupe by event id. After too many failed attempts a delivery moves to a ___-letter state.',
    blanks: [['outbox'], ['once'], ['dead']],
    hints: ['These terms come from the webhooks and jobs lesson.'],
    explanation: 'The outbox ties events to commits. Because relays and retries can repeat a delivery, it is at least once, and idempotent receivers make that safe. Dead-lettered deliveries wait for a fix and a redrive instead of retrying forever.',
    skills: ['background-jobs', 'idempotency'],
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input, an interleaving of two requests, or a report from a user. Trace the code with that scenario and click the line that **causes** the failure. Some snippets need two lines changed; the prompt says so.

Most CRUD design bugs in this course are not crashes. They are a missing filter, a check that runs in a separate statement from the write, or a side effect in the wrong place. The code runs fine with one user and fails with two.

### Worked example

\`\`\`js
function removeProject(db, tenantId, id) {
  const r = db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  return r.changes === 1 ? 204 : 404;
}
\`\`\`

Symptom: a user in tenant A sends \`DELETE /projects/7\`, and project 7, which belongs to tenant B, disappears. Trace it: \`tenantId\` arrives as a parameter but is never used. The DELETE on line 2 matches any row with id 7, whoever owns it. The fix is on line 2: \`WHERE tenant_id = ? AND id = ?\`, binding \`tenantId\`. Then a request for another tenant's id changes zero rows and returns 404. An unused parameter is often the clue that a filter went missing.

### Common mistakes

- Clicking where the wrong value shows up (the return, the response) instead of where it is created.
- Trusting a check that runs in a different statement from the write. Under concurrency, the world changes in between.
`, [
  spotEx({
    slug: 'spot-unique-soft-delete', title: 'Deleted users cannot come back',
    prompt: 'Emails must be unique among live users, and a user who deleted their account must be able to sign up again. Instead, re-signup fails with `UNIQUE constraint failed: users.email`. Click the two lines that must change.',
    code: code`
      CREATE TABLE users(
        id INTEGER PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        deleted_at INTEGER
      );
      CREATE INDEX users_email ON users(email) WHERE deleted_at IS NULL;`,
    bugLines: [3, 6],
    hints: ['Which constraint still counts the soft-deleted row?', 'The partial index is the right idea, but it does not enforce anything yet.'],
    explanation: 'Line 3 makes email unique across all rows, dead or alive, so the deleted row blocks re-signup. Dropping `UNIQUE` there is not enough on its own: line 6 must become `CREATE UNIQUE INDEX ...` so uniqueness is still enforced among live rows.',
    skills: [BUG, SCHEMA],
  }),
  spotEx({
    slug: 'spot-list-missing-filter', title: 'Deleted users in the admin list', difficulty: 1,
    prompt: 'After a user is soft-deleted, `repo.get(id)` returns `null` as expected, but the user still shows up in `repo.list()`. Click the buggy line.',
    code: code`
      function userRepo(db) {
        return {
          get(id) {
            return db.prepare('SELECT id, email FROM users WHERE id = ? AND deleted_at IS NULL').get(id) ?? null;
          },
          list() {
            return db.prepare('SELECT id, email FROM users ORDER BY id').all();
          },
        };
      }`,
    bugLines: [7],
    hints: ['Compare the WHERE clauses of the two queries.'],
    explanation: 'Line 7 forgets `WHERE deleted_at IS NULL`. Every read of a soft-deleting table needs the filter, which is why it belongs in the repository and not in each caller.',
    skills: [BUG, SCHEMA],
  }),
  spotEx({
    slug: 'spot-audit-outside-txn', title: 'History for a change that never happened',
    prompt: '`rename(db, clock, "ana", 999, "x")` throws `not found` because user 999 does not exist, yet `audit_log` now has a row for entity 999. Click the buggy line.',
    code: code`
      function rename(db, clock, actor, id, name) {
        db.prepare('INSERT INTO audit_log(entity_id, actor, changes, at) VALUES (?, ?, ?, ?)').run(id, actor, JSON.stringify({ name }), clock.now());
        db.exec('BEGIN');
        try {
          const r = db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, id);
          if (r.changes !== 1) throw new Error('not found');
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }`,
    bugLines: [2],
    hints: ['Which writes does the ROLLBACK undo?'],
    explanation: 'The audit insert on line 2 runs before `BEGIN`, so the rollback cannot undo it. It belongs inside the transaction, after the update has confirmed `changes === 1`, so history and data always agree.',
    skills: [BUG, TXN],
  }),
  spotEx({
    slug: 'spot-stamp-trusts-body', title: 'Client-controlled createdAt',
    prompt: '`stamp({ title: "A", createdAt: 1 }, null, 100)` returns `{ createdAt: 1, updatedAt: 100, title: "A" }`. The server should own timestamps, so `createdAt` should be 100. Click the buggy line.',
    code: code`
      function stamp(input, existing, now) {
        const createdAt = existing ? existing.createdAt : now;
        return { createdAt, updatedAt: now, ...input };
      }`,
    bugLines: [3],
    hints: ['In an object literal, later properties overwrite earlier ones.'],
    explanation: 'The spread of `input` comes last on line 3, so a `createdAt` sent by the client overwrites the server value. Spread first, then set the timestamps: `{ ...input, createdAt, updatedAt: now }`.',
    skills: [BUG, 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-encode-time-reversed', title: 'Ids that sort backwards',
    prompt: '`encodeTime(32)` returns `"0100000000"` instead of `"0000000010"`, and an id made at ms 1 sorts after one made at ms 32. Click the buggy line.',
    code: code`
      const ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
      function encodeTime(ms) {
        let out = '';
        for (let i = 0; i < 10; i++) {
          out = out + ALPH[ms % 32];
          ms = Math.floor(ms / 32);
        }
        return out;
      }`,
    bugLines: [5],
    hints: ['The first character computed is the least significant digit. Where should it end up?'],
    explanation: 'The loop produces digits from least to most significant, so each new character must be prepended: `out = ALPH[ms % 32] + out`. Line 5 appends, which writes the number backwards and breaks the "string order equals time order" property.',
    skills: [BUG, SCHEMA],
  }),
  spotEx({
    slug: 'spot-tenant-from-body', title: 'Projects created in the wrong account', difficulty: 1,
    prompt: 'A user logged in to tenant `acme` posts `{ "tenantId": "globex", "name": "Spy" }` and a project appears in globex. Click the buggy line.',
    code: code`
      function createProject(req, db) {
        const tenantId = req.body.tenantId;
        const name = String(req.body.name ?? '').trim();
        if (!name) return { status: 400 };
        db.prepare('INSERT INTO projects(tenant_id, name) VALUES (?, ?)').run(tenantId, name);
        return { status: 201 };
      }`,
    bugLines: [2],
    hints: ['Who controls `req.body`?'],
    explanation: 'Line 2 lets the client choose the tenant. The tenant must come from the authenticated session (`req.session.tenantId`), resolved once per request, so the body can never move data into another account.',
    skills: [BUG, AUTHZ],
  }),
  spotEx({
    slug: 'spot-fk-id-only', title: 'Task attached to another tenant\'s project',
    prompt: 'An acme task is inserted with `project_id = 3`, which belongs to globex, and the database accepts it. Click the buggy line.',
    code: code`
      CREATE TABLE projects(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL,
        name TEXT NOT NULL, UNIQUE(tenant_id, id));
      CREATE TABLE tasks(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL,
        project_id INTEGER NOT NULL, title TEXT NOT NULL,
        FOREIGN KEY(project_id) REFERENCES projects(id));`,
    bugLines: [5],
    hints: ['The foreign key checks that the project exists. Does it check whose project it is?'],
    explanation: 'Line 5 references `projects(id)` alone, so any existing project is accepted. `FOREIGN KEY(tenant_id, project_id) REFERENCES projects(tenant_id, id)` uses the `UNIQUE(tenant_id, id)` already on line 2 and makes the database refuse cross-tenant links.',
    skills: [BUG, SCHEMA],
  }),
  spotEx({
    slug: 'spot-policy-no-tenant', title: 'Admins of every company',
    prompt: '`can(acmeAdmin, "delete", globexDoc)` returns `true`. An admin should only manage their own tenant. Click the buggy line.',
    code: code`
      function can(user, action, resource) {
        if (!user || !resource) return false;
        if (user.role === 'admin') return true;
        if (user.role === 'editor') return action !== 'delete' || resource.ownerId === user.id;
        if (user.role === 'viewer') return action === 'read';
        return false;
      }`,
    bugLines: [2],
    hints: ['Which rule must come before every role rule in a multi-tenant app?'],
    explanation: 'The first guard on line 2 checks that both exist but never compares `user.tenantId` with `resource.tenantId`. Adding that comparison there makes every role rule apply only inside the user\'s own tenant.',
    skills: [BUG, AUTHZ],
  }),
  spotEx({
    slug: 'spot-stock-absolute-write', title: 'Two sales, one unit gone',
    prompt: 'Stock is 5. Two requests each buy 1 unit: A reads 5, B reads 5, A writes, B writes. Both return `true`, but stock ends at 4 instead of 3. Click the buggy line.',
    code: code`
      function takeStock(db, sku, qty) {
        const { stock } = db.prepare('SELECT stock FROM products WHERE sku = ?').get(sku);
        const r = db.prepare('UPDATE products SET stock = ? WHERE sku = ? AND stock >= ?').run(stock - qty, sku, qty);
        return r.changes === 1;
      }`,
    bugLines: [3],
    hints: ['The guard is in the WHERE. What about the value being written?'],
    explanation: 'Line 3 writes an absolute number computed from a read that may be stale, so B overwrites A\'s write with the same 4 (a lost update). A relative update, `SET stock = stock - ?`, lets the database apply each decrement to the current value; the SELECT on line 2 then becomes unnecessary.',
    skills: [BUG, CONS],
  }),
  spotEx({
    slug: 'spot-catch-all-taken', title: 'Every error means "taken"',
    prompt: '`claim(db, 999, "ana")`, where user 999 does not exist, returns `{ status: 409, error: "taken" }`. The database actually raised `FOREIGN KEY constraint failed`. Click the buggy line.',
    code: code`
      function claim(db, userId, name) {
        try {
          db.prepare('INSERT INTO usernames(name, user_id) VALUES (?, ?)').run(name, userId);
          return { status: 201 };
        } catch (err) {
          return { status: 409, error: 'taken' };
        }
      }`,
    bugLines: [6],
    hints: ['Only one kind of constraint error means the name is taken.'],
    explanation: 'Line 6 turns every database error into "taken". It should return 409 only when the error is the uniqueness violation (for example `/UNIQUE/.test(err.message)`) and rethrow anything else, so a foreign key failure or disk error surfaces honestly.',
    skills: [BUG, 'error-handling'],
  }),
  spotEx({
    slug: 'spot-version-not-checked', title: 'A stale save that wins',
    prompt: 'The doc is at version 2 with Bob\'s title. Alice saves a title based on version 1: `updateTitle(db, 1, "Alice", 1)` returns `{ ok: true }` and Bob\'s change is gone. Click the buggy line.',
    code: code`
      function updateTitle(db, id, title, expected) {
        const r = db.prepare('UPDATE docs SET title = ?, version = version + 1 WHERE id = ?').run(title, id);
        if (r.changes === 1) return { ok: true, version: expected + 1 };
        return { ok: false, reason: 'conflict' };
      }`,
    bugLines: [2],
    hints: ['The version is bumped. Is it ever compared?'],
    explanation: 'Line 2 increments `version` but never puts the expected version in the WHERE, so every save succeeds: last writer wins. `WHERE id = ? AND version = ?` with `expected` bound makes Alice\'s stale save change zero rows.',
    skills: [BUG, CONS],
  }),
  spotEx({
    slug: 'spot-428-vs-412', title: 'Missing header, wrong status', difficulty: 1,
    prompt: 'A PUT with no `If-Match` header gets 412 Precondition Failed. The API requires the header, so it should get 428 Precondition Required. Click the buggy line.',
    code: code`
      function precondition(ifMatch, currentVersion) {
        if (ifMatch === undefined) return 412;
        if (ifMatch === '*') return 200;
        if (ifMatch !== '"' + currentVersion + '"') return 412;
        return 200;
      }`,
    bugLines: [2],
    hints: ['Which line handles the missing header?'],
    explanation: 'Line 2 handles the missing header and should return 428, telling the client it must send `If-Match`. 412 on line 4 is correct for a header that names an old version.',
    skills: [BUG, 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-step-safe-add-column', title: 'A migration step marked safe that breaks inserts',
    prompt: '`isStepSafe({ op: "addColumn", column: "plan", notNull: true, hasDefault: false }, live)` returns `true`, but old servers that INSERT without `plan` start failing. Click the buggy line.',
    code: code`
      function isStepSafe(step, live) {
        const used = (c) => live.reads.includes(c) || live.writes.includes(c);
        switch (step.op) {
          case 'addColumn': return true;
          case 'dropColumn': return !used(step.column);
          case 'addIndex': return step.concurrently === true && !step.unique;
          default: return false;
        }
      }`,
    bugLines: [4],
    hints: ['When is adding a column unsafe while old code is live?'],
    explanation: 'Line 4 treats every new column as safe. A `NOT NULL` column without a default breaks old INSERTs that omit it, so the case should return `!(step.notNull && !step.hasDefault)`.',
    skills: [BUG, 'deployment'],
  }),
  spotEx({
    slug: 'spot-backfill-offset', title: 'A backfill that skips a row',
    prompt: 'Users 1-6, batch size 2. After the first batch, user 1 is deleted. When the backfill finishes, user 3 still has `email_norm` NULL. Click the two buggy lines.',
    code: code`
      function backfillBatch(db, state, size) {
        const rows = db.prepare('SELECT id, email FROM users ORDER BY id LIMIT ? OFFSET ?').all(size, state.done);
        for (const r of rows) db.prepare('UPDATE users SET email_norm = lower(email) WHERE id = ?').run(r.id);
        state.done += rows.length;
        return rows.length;
      }`,
    bugLines: [2, 4],
    hints: ['After the delete, which row is at offset 2?', 'The cursor should remember a position in the key space, not a count.'],
    explanation: 'OFFSET counts rows, so deleting user 1 shifts everything left and offset 2 now lands on user 4, skipping user 3. Line 2 should seek with `WHERE id > ? ORDER BY id LIMIT ?`, and line 4 should store `state.lastId = rows.at(-1).id` instead of a count.',
    skills: [BUG, 'pagination'],
  }),
  spotEx({
    slug: 'spot-bucket-same-users', title: 'The same 10% in every experiment',
    prompt: 'The users in the 10% rollout of `new-search` are exactly the users in the 10% rollout of `dark-mode`. Each flag should pick its own users. Click the buggy line.',
    code: code`
      function isEnabled(flagKey, userId, percent) {
        const b = bucket(String(userId));
        return b < percent;
      }`,
    bugLines: [2],
    hints: ['What does the hash input depend on?'],
    explanation: 'Line 2 hashes only the user id, so a user gets the same bucket for every flag. Hashing `flagKey + ":" + userId` keeps each flag sticky per user while spreading different flags over different users.',
    skills: [BUG, 'deployment'],
  }),
  spotEx({
    slug: 'spot-keyset-no-tiebreak', title: 'Post 8 never appears',
    prompt: 'Posts (id, created_at): (10, 600), (9, 500), (8, 500), (7, 400), ... With `limit = 2`, page 1 is [10, 9] and page 2 is [7, 6]. Post 8 is skipped. Click the buggy line.',
    code: code`
      function pageNewest(db, limit, cursor) {
        const rows = cursor
          ? db.prepare('SELECT id, created_at FROM posts WHERE created_at < ? ORDER BY created_at DESC, id DESC LIMIT ?').all(cursor.createdAt, limit + 1)
          : db.prepare('SELECT id, created_at FROM posts ORDER BY created_at DESC, id DESC LIMIT ?').all(limit + 1);
        const items = rows.slice(0, limit);
        const last = items[items.length - 1];
        return { items, next: rows.length > limit ? { createdAt: last.created_at, id: last.id } : null };
      }`,
    bugLines: [3],
    hints: ['Post 8 shares its timestamp with the last item on page 1.'],
    explanation: 'The cursor query on line 3 compares only `created_at < 500`, so post 8 (also at 500) is excluded. It should compare the tuple, `WHERE (created_at, id) < (?, ?)`, binding `cursor.id` too. Line 7 already builds the full cursor.',
    skills: [BUG, 'pagination'],
  }),
  spotEx({
    slug: 'spot-index-old-terms', title: 'Search finds words that were removed',
    prompt: 'Doc 1 is updated from `"red shoes"` to `"blue shoes"`. Searching for `red` still returns doc 1. Click the buggy line.',
    code: code`
      function updateDoc(index, docs, id, text) {
        const old = docs.get(id) ?? '';
        for (const term of tokenize(text)) index.get(term)?.delete(id);
        docs.set(id, text);
        for (const term of tokenize(text)) {
          if (!index.has(term)) index.set(term, new Set());
          index.get(term).add(id);
        }
      }`,
    bugLines: [3],
    hints: ['Which text\'s terms should be removed from the index?'],
    explanation: 'Line 3 removes the terms of the **new** text, not the old one, so `red` keeps pointing at doc 1. It should tokenize `old`. Removing a document\'s old terms on every update is as important as adding its new ones.',
    skills: [BUG],
  }),
  spotEx({
    slug: 'spot-delete-before-commit', title: 'A cache that keeps the old row',
    prompt: 'Under load, some edits never show up: a reader that runs between the two writes caches the old row, and it stays until the TTL expires. Click the two lines that must swap.',
    code: code`
      function update(id, patch) {
        cache.delete('item:' + id);
        const updated = repo.update(id, patch);
        return updated;
      }`,
    bugLines: [2, 3],
    hints: ['A reader that misses after line 2 loads which version of the row?'],
    explanation: 'Deleting the key before the commit leaves a window where a reader misses, loads the old row and re-caches it. Swapping lines 2 and 3 commits first and invalidates after, so the next miss loads the committed row.',
    skills: [BUG, 'caching'],
  }),
  spotEx({
    slug: 'spot-list-key-order', title: 'Two keys for the same list',
    prompt: '`listKey(7, 3, { status: "open", owner: "ana" })` and `listKey(7, 3, { owner: "ana", status: "open" })` return different keys, so the same list is cached twice. Click the buggy line.',
    code: code`
      function listKey(projectId, gen, filters) {
        const parts = Object.keys(filters).map((k) => k + '=' + filters[k]);
        return 'list:project:' + projectId + ':g' + gen + ':' + parts.join('&');
      }`,
    bugLines: [2],
    hints: ['Object key order follows insertion order.'],
    explanation: 'Line 2 keeps the filter keys in insertion order. Sorting them first, `Object.keys(filters).sort()`, makes equal filter sets produce the same key.',
    skills: [BUG, 'caching'],
  }),
  spotEx({
    slug: 'spot-verify-reserialized', title: 'Valid webhooks rejected',
    prompt: 'The sender signs the raw body `{"id": "evt_1"}` (with a space after the colon). The receiver rejects it even though the secret and signature are correct. Click the buggy line.',
    code: code`
      function verify(secret, header, rawBody) {
        const { t, v1 } = parseSignatureHeader(header);
        const body = JSON.stringify(JSON.parse(rawBody));
        const expected = createHmac('sha256', secret).update(t + '.' + body).digest('hex');
        return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(v1, 'hex'));
      }`,
    bugLines: [3],
    hints: ['Does `JSON.stringify(JSON.parse(s))` always give back `s`?'],
    explanation: 'Line 3 re-serializes the body, which drops the space, so the bytes no longer match what was signed. Verify the raw body exactly as received (`update(t + "." + rawBody)`) and parse it only after verification succeeds.',
    skills: [BUG],
  }),
  spotEx({
    slug: 'spot-receiver-handles-duplicates', title: 'Two emails for one event',
    prompt: 'The sender redelivers `evt_1` after a timeout. The receiver returns `"duplicate"` the second time, yet the customer gets the email twice. Click the two lines that must swap.',
    code: code`
      function receive(seen, event, handle) {
        handle(event);
        if (seen.has(event.id)) return 'duplicate';
        seen.add(event.id);
        return 'processed';
      }`,
    bugLines: [2, 3],
    hints: ['The dedupe check only helps if it runs before the work.'],
    explanation: 'The handler on line 2 runs before the duplicate check on line 3, so every delivery is processed. Swapping them checks first, handles only new events, then records the id. Delivery is at least once, so receivers must dedupe before doing work.',
    skills: [BUG, 'idempotency'],
  }),
  spotEx({
    slug: 'spot-webhook-in-txn', title: 'Announcing a task that does not exist',
    prompt: 'The project counter update fails its CHECK constraint, the transaction rolls back, and no task row exists. Subscribers still received `task.created` for it. Click the buggy line.',
    code: code`
      function createTask(db, send, projectId, title) {
        db.exec('BEGIN');
        try {
          const { lastInsertRowid: id } = db.prepare('INSERT INTO tasks(project_id, title) VALUES (?, ?)').run(projectId, title);
          send({ type: 'task.created', id: Number(id), title });
          db.prepare('UPDATE projects SET open_tasks = open_tasks + 1 WHERE id = ?').run(projectId);
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }`,
    bugLines: [5],
    hints: ['Which line has an effect that ROLLBACK cannot undo?'],
    explanation: 'Line 5 sends the webhook inside the transaction, before the commit, and a rollback cannot unsend it. Replace it with an outbox insert (`INSERT INTO outbox ...`) in the same transaction; a relay delivers the event only once it has committed.',
    skills: [BUG, 'background-jobs'],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect failures to mitigations

Most matching sets in this lab pair a **failure** (what goes wrong as the app grows) with the **mitigation** that prevents it. That is the core skill of a design review: hear a symptom, name the cause, reach for the right tool. Other sets pair terms with meanings, or migration steps with whether they are safe while old code runs.

### Worked example

Match: *duplicate account from two parallel signups*, *last seat sold twice*, *Bob's edit erased by Alice's stale save*.

- Duplicate signups are a check-then-insert race on a value that must be unique, so the mitigation is a **UNIQUE constraint** (plus catching the error as a 409).
- The last seat is a counter, so it needs a **conditional atomic UPDATE** (\`WHERE remaining > 0\`).
- Two people editing over minutes is a lost update, so it needs a **version column** checked in the UPDATE (\`If-Match\` over HTTP).

Each mitigation fits one shape of problem. A version column would not stop duplicate signups, and a UNIQUE constraint does nothing for Alice and Bob.

### Common mistakes

- Matching on a shared word ("cache", "retry") instead of the actual mechanism.
- Guessing early. Place the pairs you are sure of first, then reason about the rest.
`, [
  matchEx({
    slug: 'match-delete-history', title: 'Deletes and history',
    prompt: 'Match each technique with what it gives you.',
    pairs: [['Hard delete', 'The row is gone forever'], ['Soft delete (`deleted_at`)', 'Undo and investigations, but every read must filter'], ['Purge job', 'Real erasure of rows deleted N days ago'], ['Partial unique index', 'Uniqueness among live rows only'], ['Audit log in the same transaction', 'History that never disagrees with the data']],
    explanation: 'Soft deletes trade a filter on every query for undo and referential safety; a purge job still provides real erasure when privacy law needs it. The partial unique index fixes re-signup, and writing audit rows in the change\'s transaction keeps history honest.',
    skills: [SCHEMA],
  }),
  matchEx({
    slug: 'match-id-kinds', title: 'Choosing an id', difficulty: 2,
    prompt: 'Match each id scheme with its main tradeoff.',
    pairs: [['Autoincrement integer', 'Small and ordered, but leaks volume and is enumerable'], ['Random UUID v4', 'Unguessable, but scatters inserts across the index'], ['ULID / UUIDv7', 'Made anywhere and time-ordered, but reveals creation time'], ['Monotonic ULID generator', 'Keeps ids from the same millisecond in order']],
    hints: ['Think about index locality and what an id reveals.'],
    explanation: 'Autoincrement ids are cheap but leak information in public URLs. v4 UUIDs hide everything but hurt write locality. Sortable ids combine distributed generation with append-friendly order, and a monotonic generator fixes ties within one millisecond.',
    skills: [SCHEMA],
  }),
  matchEx({
    slug: 'match-tenancy-layouts', title: 'Tenancy layouts',
    prompt: 'Match each multi-tenant layout with its profile.',
    pairs: [['Shared schema with tenant_id', 'Cheapest; one forgotten filter leaks data'], ['Schema or database per tenant', 'Strong isolation; migrations run once per tenant'], ['Hybrid', 'Shared for most, dedicated for the biggest customers']],
    explanation: 'Most SaaS apps start with a shared schema and defend it structurally with scoped repositories and composite keys. Per-tenant schemas isolate by the database at an operational cost, and hybrids move large or regulated tenants to dedicated capacity.',
    skills: [AUTHZ],
  }),
  matchEx({
    slug: 'match-status-codes', title: 'Which status code?', difficulty: 2,
    prompt: 'Match each situation with the status code this course recommends.',
    pairs: [['No valid session', '401'], ['Record belongs to another tenant', '404'], ['Visible, but the role may not do this', '403'], ['Allowed, but over the plan quota', '429'], ['`If-Match` names an old version', '412'], ['`If-Match` header missing where required', '428'], ['Duplicate username on insert', '409']],
    hints: ['Another tenant\'s record should look exactly like a missing one.'],
    explanation: 'Authentication failures are 401, invisible records 404, forbidden actions 403. Quotas map to 429 (or a product-specific upgrade message). Preconditions use 412 and 428, and a uniqueness conflict is 409.',
    skills: [AUTHZ, 'http-semantics'],
  }),
  matchEx({
    slug: 'match-race-mitigations', title: 'Races and their fixes', difficulty: 2,
    prompt: 'Match each failure with the mitigation that prevents it.',
    pairs: [['Two parallel signups create duplicate accounts', 'UNIQUE constraint, caught as a 409'], ['The last seat is sold twice', 'Conditional UPDATE with remaining > 0'], ['A stale save erases a colleague\'s edit', 'Version column checked in the WHERE'], ['A double-click creates two orders', 'Idempotency key with a stored response'], ['Two requests both squeeze under a plan limit', 'One INSERT ... SELECT with the count in its WHERE'], ['A view counter loses increments', 'Relative update: views = views + 1']],
    hints: ['Each fix moves the decision into one database statement or one stored key.'],
    explanation: 'Every fix removes a gap between a read and a write: a constraint, a conditional statement, or a version check makes the database decide atomically. Double submits need a key that turns the retry into a replay.',
    skills: [CONS],
  }),
  matchEx({
    slug: 'match-step-safety', title: 'Is this step safe during a rolling deploy?', difficulty: 2,
    prompt: 'Old code is still running. Match each migration step with its effect.',
    pairs: [['Add a nullable column', 'Safe: old code ignores it'], ['Add a NOT NULL column with no default', 'Old INSERTs start failing'], ['Rename a column old code reads', 'Old SELECTs start failing'], ['Add a non-unique index with CREATE INDEX CONCURRENTLY', 'Safe: results unchanged, writes keep flowing'], ['Plain CREATE INDEX on a 50M-row Postgres table', 'Writes queue until the build finishes'], ['Add a unique index', 'A new rule old duplicate writes break'], ['Tighten to NOT NULL a column old code never writes', 'Old INSERTs leave it empty and fail'], ['Drop a column no running code touches', 'Safe: this is the contract step']],
    hints: ['Ask: would the code that is running right now break, or stall?'],
    explanation: 'Each step is judged against the code that is live while it runs. Additive changes are safe; anything that removes, renames or tightens what old code uses must wait until that code is gone. Indexes are the subtle case: no query result changes, but a plain build blocks writes on a large Postgres table (use CONCURRENTLY), and a unique index is a constraint change that fails on existing duplicates and rejects old code\'s duplicate INSERTs.',
    skills: ['deployment', SCHEMA],
  }),
  matchEx({
    slug: 'match-backfill-practices', title: 'Backfill problems and practices',
    prompt: 'Match each backfill problem with the practice that prevents it.',
    pairs: [['A crash restarts the job from zero', 'Persist the cursor with each batch'], ['Each batch gets slower than the last', 'Seek with WHERE id > cursor, not OFFSET'], ['A re-run processes rows twice', 'Only select rows that still need it'], ['One giant UPDATE locks the table for minutes', 'Small batches in short transactions'], ['Reads switch while rows still disagree', 'Verify counts and run shadow reads first']],
    explanation: 'Batches keep locks short, keyset cursors keep every batch cheap and stable, persisted cursors make the job resumable, and filtering on the target column makes it idempotent. Verification and shadow reads provide the evidence that switching is safe.',
    skills: ['deployment'],
  }),
  matchEx({
    slug: 'match-rollout-terms', title: 'Rollout vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [['Feature flag', 'Ships code dark and turns it on separately'], ['Sticky bucketing', 'The same user always gets the same answer'], ['Shadow read', 'Serve the old result, compare the new one'], ['Dual-write', 'Write both old and new columns during a change'], ['FNV-1a', 'A small, fast, non-cryptographic hash']],
    explanation: 'Flags decouple deploy from release, sticky hashing keeps each user on one side, and shadow reads plus dual-writes let a schema change be verified before anyone depends on it.',
    skills: ['deployment'],
  }),
  matchEx({
    slug: 'match-list-fixes', title: 'Slow lists and reports', difficulty: 2,
    prompt: 'Match each problem with its fix.',
    pairs: [['Page 5,000 is 5,000 times slower than page 1', 'Keyset pagination'], ['Rows sharing a timestamp vanish at page edges', 'Add id as a tie-breaker to the cursor'], ['Every page load counts millions of rows', 'Fetch limit + 1 or keep a counter'], ['A denormalized count slowly drifts', 'Same-transaction updates plus a repair job'], ['Searching with a leading wildcard scans the table', 'An inverted index of terms'], ['The finance dashboard slows checkout', 'A summary table off the request path']],
    explanation: 'OFFSET, COUNT(*) and LIKE all do work proportional to the table size. Keyset cursors, limit + 1, counters, inverted indexes and summary tables replace that with work proportional to the page or the change.',
    skills: ['pagination'],
  }),
  matchEx({
    slug: 'match-cache-failures', title: 'Cache failures and fixes', difficulty: 2,
    prompt: 'Match each cache symptom with its fix.',
    pairs: [['An edited item shows its old value', 'Delete the item key after commit'], ['Filtered lists still show old data', 'Bump the scope generation in list keys'], ['A user saves, reloads and sees the old value', 'Route their reads by the version they wrote'], ['A newly created record stays invisible', 'Do not cache "not found"'], ['A moved task still appears in its old project', 'Invalidate both the old and new scopes'], ['The same list is cached under two keys', 'Sort filter keys before building the key']],
    explanation: 'Each symptom points at one rule of the write path: invalidate after commit, invalidate lists by generation, remember what the user wrote for read-your-writes, avoid negative caching, handle moves as two scopes, and canonicalize keys.',
    skills: ['caching', CONS],
  }),
  matchEx({
    slug: 'match-webhook-defenses', title: 'Webhook threats and defenses', difficulty: 2,
    prompt: 'Match each webhook failure or threat with its defense.',
    pairs: [['A forged request claims to be from you', 'HMAC signature with a shared secret'], ['An old request is replayed hours later', 'Signed timestamp with a tolerance window'], ['A timed-out delivery arrives twice', 'Receiver dedupes by event id'], ['The receiver is down for hours', 'Exponential backoff, then dead letter'], ['The process crashes right after commit', 'Transactional outbox'], ['An attacker measures comparison timing', 'Constant-time comparison']],
    explanation: 'Signatures prove origin, signed timestamps stop replays, dedupe makes at-least-once delivery safe, backoff with a dead-letter state survives long outages, the outbox ties events to commits, and constant-time comparison closes the timing side channel.',
    skills: ['background-jobs', 'reliability'],
  }),
  matchEx({
    slug: 'match-course-terms', title: 'Course vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [['Noisy neighbor', 'One tenant degrades shared capacity for all'], ['Fair scheduling', 'Round-robin jobs across tenants'], ['Watermark', 'The last processed id for incremental refresh'], ['Posting list', 'The documents that contain one term'], ['Dead letter', 'A delivery that gave up after N attempts'], ['Read-your-writes', 'A user always sees their own latest save']],
    explanation: 'These terms come from every module of the course: multi-tenancy (noisy neighbors, fair scheduling), reporting (watermarks), search (posting lists), integrations (dead letters) and caching with replicas (read-your-writes).',
    skills: ['system-design'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved design problem

A worked example walks through an expert solution one step at a time. Here each one is a small design decision from this course: a schema choice, a race, a migration plan, a cache or webhook flow. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively. When your prediction is wrong, stop and find the fact you were missing; that fact is the lesson.

### Worked example

This lesson's exercises *are* the worked examples. Try this routine on each one:

1. Read the scenario and say out loud what could go wrong (the failure).
2. At each checkpoint, commit to an answer before you look.
3. At the end, name the mitigation in one sentence, such as "the conditional UPDATE makes check and write one step".

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Remembering the final code but not *why* each step was needed. In a design review you will be asked for the why.
`, [
  stepsEx({
    slug: 'worked-account-deletion', title: 'Designing account deletion',
    prompt: 'Goal: users can delete their account, support can undo it for 30 days, the email can be reused for a new signup, and data is truly erased after 30 days.',
    steps: [
      { text: 'Start with a hard delete: `DELETE FROM users WHERE id = ?`. Orders still reference the user, and support wants an undo button.',
        question: 'What replaces the hard delete?', options: ['Setting `deleted_at` (a soft delete)', 'Moving the row to a CSV file', 'Deleting the user\'s orders and sessions first'], answer: 0 },
      { text: 'A soft delete sets `deleted_at = clock.now()` with `AND deleted_at IS NULL` so repeating it is harmless. Every read now filters `deleted_at IS NULL`. The table still has `UNIQUE(email)`.',
        question: 'The user signs up again with the same email. What happens?', options: ['It works', 'The insert fails on UNIQUE(email)', 'The old row is restored automatically'], answer: 1 },
      { text: 'The dead row still holds the email. Replace the constraint with a partial unique index: `CREATE UNIQUE INDEX users_email_active ON users(email) WHERE deleted_at IS NULL;`.',
        question: 'How is the "erased after 30 days" requirement met?', options: ['The soft delete already erases the personal data, so nothing else is needed', 'A purge job hard-deletes rows whose deleted_at is older than 30 days', 'Clear the email column on delete'], answer: 1 },
      { text: 'Final design:\n\n- soft delete with an idempotent `UPDATE ... WHERE deleted_at IS NULL`;\n- a partial unique index so emails are unique among live users only;\n- every repository read filters `deleted_at IS NULL`;\n- a scheduled purge job hard-deletes after 30 days;\n- an audit row for delete, restore and purge, written in the same transaction.' },
    ],
    hints: ['Each requirement maps to one mechanism.'],
    explanation: 'Soft deletes provide the undo window and keep references valid, the partial unique index fixes re-signup, and a purge job delivers real erasure. Audit rows in the same transaction record who did what.',
    skills: [SCHEMA],
  }),
  stepsEx({
    slug: 'worked-public-ids', title: 'Choosing ids for a public invoicing API',
    prompt: 'Goal: invoices appear in public URLs, are created on several app servers, and the `invoices` table takes thousands of inserts per minute.',
    steps: [
      { text: 'The current schema uses `INTEGER PRIMARY KEY` and URLs like `/invoices/1042`.',
        question: 'What does a customer learn from two invoice URLs a month apart?', options: ['Nothing useful', 'Roughly how many invoices you issued that month', 'The customer\'s account number in your billing system'], answer: 1 },
      { text: 'Autoincrement ids leak volume and are enumerable. Random v4 UUIDs fix both and can be made on any server.',
        question: 'What is the cost of v4 UUIDs as the primary key of this hot table?', options: ['Inserts scatter across the index', 'They cannot be generated in Node', 'They collide often'], answer: 0 },
      { text: 'Random keys land all over the B-tree, so pages must be loaded and split everywhere. A ULID-style id puts 48 bits of milliseconds first, so new rows append at the end.',
        question: 'Two invoices are created in the same millisecond on one server. What keeps them in creation order?', options: ['Nothing; order is random', 'A monotonic generator that increments the random part', 'Sorting ids that share a timestamp by their random part'], answer: 1 },
      { text: 'Final choice: a monotonic ULID per invoice, with time and randomness injected (`clock.now()`, `rng()`) so tests are deterministic. It is unguessable enough for URLs, generated anywhere, and append-friendly. The tradeoff to note in review: the id reveals creation time.' },
    ],
    hints: ['Weigh what an id reveals against how it behaves in an index.'],
    explanation: 'Sortable ids combine the distributed generation and secrecy of UUIDs with the index locality of autoincrement keys. A monotonic generator handles ties within a millisecond.',
    skills: [SCHEMA],
  }),
  stepsEx({
    slug: 'worked-tenant-review', title: 'Reviewing an invoice endpoint for leaks',
    prompt: 'Review this handler in a shared-schema multi-tenant app:\n\n```js\napp.patch(\'/invoices/:id\', (req, res) => {\n  const tenantId = req.body.tenantId;\n  const inv = db.prepare(\'SELECT * FROM invoices WHERE tenant_id = ? AND id = ?\').get(tenantId, req.params.id);\n  if (!inv) return res.status(403).end();\n  db.prepare(\'UPDATE invoices SET status = ? WHERE id = ?\').run(req.body.status, req.params.id);\n  res.status(200).end();\n});\n```',
    steps: [
      { text: 'Start with where the tenant comes from: line 2 reads it from `req.body`.',
        question: 'Why is that a leak?', options: ['The client can name any tenant', 'Bodies are slower to parse', 'It is fine because the SELECT filters on it'], answer: 0 },
      { text: 'Whatever the SELECT checks, the attacker chose the tenant. It must come from the session: `req.session.tenantId`. Next, look at the UPDATE.',
        question: 'What is wrong with the UPDATE?', options: ['Nothing, the SELECT already checked access', 'It filters on id only, so it is not scoped', 'It should be a DELETE'], answer: 1 },
      { text: 'Check and write are separate statements and only the check is scoped. The UPDATE should be `WHERE tenant_id = ? AND id = ?` and its `changes` tells you whether the invoice was found. Now the status code.',
        question: 'What should a request for another tenant\'s invoice return?', options: ['403', '404', '200 with an empty body'], answer: 1 },
      { text: 'A 403 confirms the invoice exists. A 404 is indistinguishable from a missing invoice. Fixed handler:\n\n```js\napp.patch(\'/invoices/:id\', (req, res) => {\n  const repo = invoiceRepo(db, req.session.tenantId);\n  const ok = repo.setStatus(req.params.id, req.body.status);\n  res.status(ok ? 200 : 404).end();\n});\n```\n\nThe scoped repository adds `tenant_id = ?` to every statement, and a leak test calls it as tenant B on tenant A\'s data.' },
    ],
    hints: ['Check three things: where the tenant comes from, whether every statement is scoped, and what the error reveals.'],
    explanation: 'The tenant must come from the session, every statement (not just the read) must be scoped, and cross-tenant access should return 404. A scoped repository makes all three structural rather than something each handler must remember.',
    skills: [AUTHZ],
  }),
  stepsEx({
    slug: 'worked-quota-race', title: 'A plan limit under concurrency',
    prompt: 'Goal: the Free plan allows 3 projects per tenant. A tenant with 2 projects sends two "create project" requests at the same moment.',
    steps: [
      { text: 'The current code counts, then inserts:\n\n```js\nconst { n } = db.prepare(\'SELECT COUNT(*) AS n FROM projects WHERE tenant_id = ?\').get(t);\nif (n >= 3) return 429;\ndb.prepare(\'INSERT INTO projects(tenant_id, name) VALUES (?, ?)\').run(t, name);\n```',
        question: 'Both requests run the COUNT before either inserts. How many projects does the tenant end with?', options: ['3', '4', '2'], answer: 1 },
      { text: 'Both see `n = 2`, both pass the check, both insert: 4 projects. This is check-then-act. The fix is to make the count part of the write.',
        question: 'Which statement does that?', options: ['`INSERT INTO projects(tenant_id, name) SELECT ?, ? WHERE (SELECT COUNT(*) FROM projects WHERE tenant_id = ?) < ?`', '`SELECT COUNT(*) ... FOR UPDATE` in a separate request', 'A `setTimeout` between the count and the insert'], answer: 0 },
      { text: 'With `INSERT ... SELECT ... WHERE count < limit`, the database evaluates the condition and inserts in one step (SQLite runs one writer at a time). The second request inserts zero rows.',
        question: 'How does the code know it hit the limit?', options: ['It catches a UNIQUE error', '`changes` is 0', 'The COUNT query returns 3'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction createProject(db, tenantId, name, limit) {\n  const r = db.prepare(\'INSERT INTO projects(tenant_id, name) SELECT ?, ? WHERE (SELECT COUNT(*) FROM projects WHERE tenant_id = ?) < ?\').run(tenantId, name, tenantId, limit);\n  return r.changes === 1 ? { status: 201 } : { status: 429, error: \'plan limit\' };\n}\n```' },
    ],
    hints: ['Look for the gap between reading the count and writing the row.'],
    explanation: 'Count-then-insert leaves a window in which a parallel request can pass the same check. Folding the count into the INSERT makes the decision atomic, and `changes` tells the caller which outcome happened.',
    skills: [CONS, 'rate-limiting'],
  }),
  stepsEx({
    slug: 'worked-last-seat', title: 'Tracing the last-seat race',
    prompt: 'Goal: an event has `remaining = 1`. Two buyers click at once. Trace the naive code, then fix it.\n\n```js\nconst { remaining } = db.prepare(\'SELECT remaining FROM events WHERE id = ?\').get(id);\nif (remaining < 1) return false;\ndb.prepare(\'UPDATE events SET remaining = ? WHERE id = ?\').run(remaining - 1, id);\nreturn true;\n```',
    steps: [
      { text: 'Interleave them: A reads 1, B reads 1, A writes 0, B writes 0.',
        question: 'What do the two calls return, and what is `remaining` afterwards?', options: ['true and false; 0', 'true and true; 0', 'true and true; -1'], answer: 1 },
      { text: 'Both buyers got the seat, and `remaining` is 0 rather than -1 because each wrote an absolute value. One seat was sold twice and the counter hides it.',
        question: 'Which single statement replaces all three lines?', options: ['`UPDATE events SET remaining = remaining - 1 WHERE id = ? AND remaining > 0`', '`UPDATE events SET remaining = 0 WHERE id = ?`', '`SELECT remaining FROM events WHERE id = ? FOR UPDATE`, then decrement it in JS'], answer: 0 },
      { text: 'The guard and the relative decrement run as one statement. A changes one row; B finds `remaining = 0`, matches nothing and gets `changes = 0`.',
        question: 'What is a good backstop if some other code path forgets the guard?', options: ['A `CHECK(remaining >= 0)` constraint', 'A comment in the code above the UPDATE', 'Retrying the request'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction takeSeat(db, id) {\n  const r = db.prepare(\'UPDATE events SET remaining = remaining - 1 WHERE id = ? AND remaining > 0\').run(id);\n  return r.changes === 1;\n}\n```\n\nPlus `CHECK(remaining >= 0)` on the table, so even buggy code cannot oversell.' },
    ],
    hints: ['Write the interleaving down step by step.'],
    explanation: 'The naive version is check-then-act with an absolute write, so both buyers pass and the second write hides the first. A conditional relative UPDATE makes the database decide, and a CHECK constraint guards other code paths.',
    skills: [CONS],
  }),
  stepsEx({
    slug: 'worked-etag-lost-update', title: 'Stopping a lost update over HTTP',
    prompt: 'Goal: Alice and Bob both open doc 7 at version 3. Bob saves first. Then Alice saves her copy. Make sure Alice cannot silently erase Bob\'s change.',
    steps: [
      { text: 'GET returns the version as an ETag: `ETag: "3"`. Bob sends `PUT /docs/7` with `If-Match: "3"`. The server runs `UPDATE docs SET ..., version = version + 1 WHERE id = 7 AND version = 3`.',
        question: 'What does Bob receive?', options: ['200 with `ETag: "4"`', '412', '428'], answer: 0 },
      { text: 'Bob\'s update matched, so the doc is at version 4. Alice now sends `If-Match: "3"`.',
        question: 'What does Alice receive?', options: ['200 with `ETag: "5"`', '412 with the current state', '404'], answer: 1 },
      { text: 'Her UPDATE matches no row. The server reads the doc, finds it exists at version 4, and answers 412 with the current title so her UI can show a merge or reload prompt.',
        question: 'Alice\'s client wants to retry. What is the correct retry?', options: ['Resend the same body unchanged, now with `If-Match: "4"` in the headers', 'Re-read version 4, reapply her change to it, then send `If-Match: "4"`', 'Send the PUT with no If-Match'], answer: 1 },
      { text: 'Resending the same body with the new version would erase Bob\'s change after all. A correct retry re-reads, reapplies the user\'s intent and sends the new precondition. Missing `If-Match` on an API that requires it gets 428, so clients cannot skip the check.' },
    ],
    hints: ['The version check is only useful if retries respect it.'],
    explanation: 'ETags carry the version and `If-Match` turns it into a conditional UPDATE. A conflict returns 412 with current state, and a correct retry re-reads and reapplies the change rather than resending stale data.',
    skills: [CONS, 'http-semantics'],
  }),
  stepsEx({
    slug: 'worked-double-submit', title: 'Duplicate orders after a slow deploy',
    prompt: 'Incident: during a slow deploy, checkout requests took 20 seconds. Mobile clients timed out and retried `POST /orders`, and 140 customers were charged twice. Design the fix.',
    steps: [
      { text: 'The client does not know whether its first request succeeded, so retrying is reasonable. The server treated each retry as a new order.',
        question: 'Would disabling the Buy button have prevented this incident?', options: ['Yes, completely', 'No, the retries came from the client\'s timeout logic, not from clicks'], answer: 1 },
      { text: 'The button helps with double clicks, but automatic retries need server-side protection. The client generates an idempotency key once per checkout and sends it with every attempt.',
        question: 'What does the server store with the key?', options: ['Only the key and the exact time the first request arrived at the server', 'The key, a hash of the request body, and the response it returned', 'The customer\'s password'], answer: 1 },
      { text: 'On a retry with the same key and body, the server replays the stored response instead of creating an order. If the same key arrives with a different body, it rejects the request.',
        question: 'Where should the key be enforced so two simultaneous retries cannot both create an order?', options: ['A UNIQUE constraint on the key column, inserted in the order\'s transaction', 'An in-memory Set of seen keys on the app server that handled the first request', 'A check in the mobile app'], answer: 0 },
      { text: 'Final design: `idempotency_keys(key PRIMARY KEY, request_hash, response, created_at)`, inserted in the same transaction as the order. A duplicate key hits the constraint, and the handler replays the stored response. The payment call happens after commit, keyed by the order id so the provider dedupes too.' },
    ],
    hints: ['Think about who retries and what the server can remember.'],
    explanation: 'Clients must be allowed to retry, so the server makes retries safe: a stored idempotency key with the original response turns duplicates into replays. A UNIQUE constraint on the key handles simultaneous retries across servers.',
    skills: ['idempotency', CONS],
  }),
  stepsEx({
    slug: 'worked-rename-plan', title: 'Planning a zero-downtime rename',
    prompt: 'Goal: rename `users.name` to `full_name` while three app servers are updated one at a time behind a load balancer.',
    steps: [
      { text: 'The one-step plan is `ALTER TABLE users RENAME COLUMN name TO full_name` in the same release as the new code.',
        question: 'What happens during the rolling deploy?', options: ['Nothing; the rename is instant', 'Old servers still selecting `name` start failing', 'The new servers fail until the rename migration runs'], answer: 1 },
      { text: 'Old and new code run together for minutes. Split the change. Step 1, expand: `ALTER TABLE users ADD COLUMN full_name TEXT;` (nullable, so old INSERTs still work).',
        question: 'What must the next deploy do before any backfill starts?', options: ['Read only `full_name` from here on', 'Write both `name` and `full_name`', 'Drop `name`'], answer: 1 },
      { text: 'Dual-writes keep new and updated rows complete, so the backfill only has to catch up on old rows: `UPDATE users SET full_name = name WHERE full_name IS NULL` in keyset batches, then verify that zero rows disagree.',
        question: 'After the backfill is verified, what is the next deploy?', options: ['Read `full_name` (still writing both)', 'Drop `name` immediately', 'Stop writing `full_name` and read `name`'], answer: 0 },
      { text: 'Switching reads while still writing both means a rollback is harmless. Then deploy code that only uses `full_name`.',
        question: 'When is it safe to drop `name`?', options: ['As soon as all reads switch to `full_name`, even while the writes still go to both columns', 'Once no running code reads or writes it and you will not roll back past that point', 'Never'], answer: 1 },
      { text: 'Final plan: expand → dual-write → backfill and verify → switch reads → stop writing `name` → contract (`DROP COLUMN name`). Between any two steps, every running version works with the schema.' },
    ],
    hints: ['Every step must work with both the code running now and the code about to ship.'],
    explanation: 'Expand/contract turns one breaking change into a sequence of compatible ones. Dual-writes start before the backfill so no rows are missed, reads switch only after verification, and the old column is dropped last.',
    skills: ['deployment', SCHEMA],
  }),
  stepsEx({
    slug: 'worked-backfill-rollout', title: 'Backfill, verify, then roll out',
    prompt: 'Goal: add `email_norm` (lowercased email) to 5 million users, then switch login lookups to it behind a feature flag.',
    steps: [
      { text: 'A single `UPDATE users SET email_norm = lower(email)` would hold a write lock for minutes and roll everything back if it fails at 90%.',
        question: 'How should rows be selected for each batch?', options: ['`LIMIT 1000 OFFSET n`', '`WHERE id > :lastId AND email_norm IS NULL ORDER BY id LIMIT 1000`', '`ORDER BY random() LIMIT 1000`'], answer: 1 },
      { text: 'The keyset cursor keeps every batch equally cheap, and `email_norm IS NULL` makes re-runs harmless. Each batch runs in its own short transaction.',
        question: 'Where is `lastId` stored so a crash resumes where it stopped?', options: ['In a JS variable in the job process, updated after each batch commits', 'In a state table, updated in the same transaction as the batch', 'In a log file'], answer: 1 },
      { text: 'With the cursor saved alongside each batch, a crash or deploy resumes at the last committed batch. When the job ends, count rows where `email_norm IS NULL OR email_norm <> lower(email)`; it must be 0 before adding a unique index.',
        question: 'Login is switched behind the `email-norm-login` flag at 5%. How is a user assigned?', options: ['`Math.random() < 0.05` checked on every request', '`bucket("email-norm-login:" + userId) < 5`', 'Every fifth request'], answer: 1 },
      { text: 'Hashing the flag key plus user id is sticky and per-flag. Raise the percentage while comparing results with shadow reads; on errors, roll back by lowering it. At 100% with zero mismatches, remove the flag and the old code path.' },
    ],
    hints: ['A backfill must be cheap per batch, resumable and idempotent.'],
    explanation: 'Keyset batches with a persisted cursor make the backfill safe to stop and re-run, verification proves the data is complete, and a sticky percentage rollout turns the read switch into a gradual, reversible release.',
    skills: ['deployment'],
  }),
  stepsEx({
    slug: 'worked-keyset-trace', title: 'Tracing keyset pages over ties',
    prompt: 'Posts (id, created_at): (10, 600), (9, 500), (8, 500), (7, 400), (6, 300), (5, 300), (4, 300). List newest first with `limit = 2`, ordering by `created_at DESC, id DESC`.',
    steps: [
      { text: 'Page 1 has no cursor: the query fetches `limit + 1 = 3` rows: 10, 9, 8.',
        question: 'What does page 1 return, and what is the next cursor?', options: ['Items [10, 9]; cursor (500, 9)', 'Items [10, 9, 8]; cursor (500, 8)', 'Items [10, 9]; cursor (600, 10)'], answer: 0 },
      { text: 'Only `limit` items are returned. The third row proves a next page exists, and the cursor comes from the last returned item: `(500, 9)`.',
        question: 'Page 2 uses `WHERE (created_at, id) < (500, 9)`. Which rows come back (up to 3)?', options: ['7, 6, 5', '8, 7, 6', '9, 8, 7'], answer: 1 },
      { text: '`(500, 8) < (500, 9)` is true because the tie on `created_at` is broken by `id`. So page 2 is [8, 7] with cursor `(400, 7)`.',
        question: 'If the cursor had used only `created_at < 500`, which post would be lost?', options: ['Post 8', 'Post 7', 'None'], answer: 0 },
      { text: 'A `created_at`-only cursor skips every row that shares the boundary timestamp, here post 8. The tuple comparison with `id` as tie-breaker never skips or repeats a row, and an index on `(created_at, id)` lets the database seek straight to the cursor.' },
    ],
    hints: ['Compare tuples left to right: the second column only matters when the first is equal.'],
    explanation: 'Keyset pagination needs a unique sort key, so `id` breaks ties on `created_at`. Fetching `limit + 1` rows reveals whether a next page exists without counting.',
    skills: ['pagination'],
  }),
  stepsEx({
    slug: 'worked-cache-move', title: 'Caching tasks that move between projects',
    prompt: 'Goal: cache single tasks (`task:<id>`) and per-project lists (`list:project:<id>:g<gen>:<filters>`). Then move task 5 from project 7 to project 9.',
    steps: [
      { text: 'The write path commits the move, then deletes `task:5` so the next read reloads it.',
        question: 'Which list caches are now wrong?', options: ['None', 'Project 7\'s lists (still contain task 5) and project 9\'s lists (missing it)', 'Only project 9\'s lists, since they are the only ones that are now missing task 5'], answer: 1 },
      { text: 'A move touches two scopes. Enumerating every filtered list key for both projects is impossible, so list keys include a generation per project.',
        question: 'What does the write path do to the generations?', options: ['Bump project 7 and project 9', 'Bump only project 9\'s generation', 'Reset both to 0'], answer: 0 },
      { text: 'After both bumps, readers build keys like `list:project:7:g13:...`, which miss and reload from the database. The old keys are unreachable and expire through TTL or LRU.',
        question: 'Should the invalidation run before or after the database commit?', options: ['Before, to be safe', 'After, so a reader cannot re-cache the old state'], answer: 1 },
      { text: 'Final write path for an update:\n\n```js\nconst before = repo.get(id);\nconst after = repo.update(id, patch);      // commit\ncache.delete(\'task:\' + id);\nbumpGeneration(before.projectId);\nif (after.projectId !== before.projectId) bumpGeneration(after.projectId);\n```' },
    ],
    hints: ['A move is a delete from one list and an insert into another.'],
    explanation: 'Item keys are deleted after commit, and list keys are invalidated by bumping a per-scope generation. A move changes two scopes, so both generations are bumped.',
    skills: ['caching', CONS],
  }),
  stepsEx({
    slug: 'worked-outbox-webhook', title: 'From a create to a delivered webhook',
    prompt: 'Goal: when a task is created, every subscriber gets a signed `task.created` webhook, even if the process crashes or a receiver is down for hours.',
    steps: [
      { text: 'Calling `send()` inside the request transaction would announce tasks that roll back, and calling it after commit loses the event if the process dies in between.',
        question: 'What goes in the create transaction instead?', options: ['An outbox row with the topic and payload', 'A `setTimeout` that sends later', 'Nothing; have the client send the webhook itself'], answer: 0 },
      { text: 'The outbox row commits with the task. A relay reads unpublished rows in order, creates deliveries, and marks the rows published.',
        question: 'How does the receiver know the request really came from you?', options: ['It checks that the source IP belongs to the sender\'s published list of address ranges', 'It recomputes `HMAC-SHA256(secret, t + "." + body)` and compares in constant time', 'It trusts the `User-Agent`'], answer: 1 },
      { text: 'The signature covers the timestamp and the raw body, so it also blocks replays outside the tolerance window. Now the receiver returns 503 for an hour.',
        question: 'How should the sender retry?', options: ['Immediately, in a tight loop, until the receiver finally answers 200', 'Exponential backoff with a cap, then dead-letter after N attempts', 'Never; drop the event'], answer: 1 },
      { text: 'Backoff spaces out attempts (`base * 2^attempt`, capped, with jitter in production). A delivery that timed out may already have been processed.',
        question: 'What must the receiver do about that?', options: ['Nothing', 'Dedupe by event id before doing any work', 'Ask the sender to stop retrying failed deliveries'], answer: 1 },
      { text: 'Full flow: task + outbox row in one transaction → relay publishes → signed delivery with event id → retries with backoff → dead letter after N attempts (redrive once fixed) → receiver verifies the raw body, dedupes by event id, then acts. Each piece covers one failure: rollback, crash, forgery, replay, outage and duplicate.' },
    ],
    hints: ['List the failures first: rollback, crash, forgery, replay, outage, duplicate.'],
    explanation: 'The outbox ties the event to the commit, signatures with timestamps prove origin and block replays, backoff with a dead-letter state survives outages, and receiver-side dedupe makes at-least-once delivery safe.',
    skills: ['background-jobs', 'reliability'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
