import { createHash } from 'node:crypto';
import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, sol, solWith, withSchema } from './_dd.mjs';

const M = 'cdc-derived';

// ---------- build-time references (also shipped as solutions) ----------

function rowChangesToEvents(changes) {
  const out = [];
  for (const c of changes) {
    const id = (c.after ?? c.before).id;
    if (!c.before) {
      out.push({ type: 'created', table: c.table, id, lsn: c.lsn, data: c.after });
    } else if (!c.after) {
      out.push({ type: 'deleted', table: c.table, id, lsn: c.lsn });
    } else {
      const changed = {};
      for (const k of Object.keys(c.after).sort()) {
        if (JSON.stringify(c.after[k]) !== JSON.stringify(c.before[k])) changed[k] = c.after[k];
      }
      if (Object.keys(changed).length > 0) out.push({ type: 'updated', table: c.table, id, lsn: c.lsn, changed });
    }
  }
  return out;
}

function pollChanges(db, cursor, limit) {
  const c = cursor ?? { updatedAt: -1, id: -1 };
  const rows = db
    .prepare('SELECT id, name, updated_at FROM items WHERE updated_at > ? OR (updated_at = ? AND id > ?) ORDER BY updated_at, id LIMIT ?')
    .all(c.updatedAt, c.updatedAt, c.id, limit)
    .map((r) => ({ id: r.id, name: r.name, updated_at: r.updated_at }));
  const last = rows[rows.length - 1];
  return { rows, cursor: last ? { updatedAt: last.updated_at, id: last.id } : (cursor ?? null) };
}

function toDomainEvent(change, mapping) {
  const m = mapping[change.table];
  if (!m) return null;
  const type = { insert: m.created, update: m.updated, delete: m.deleted }[change.op];
  if (!type) return null;
  const data = {};
  for (const [col, name] of Object.entries(m.fields)) {
    if (col in change.row) data[name] = change.row[col];
  }
  return { type, data };
}

function chooseCapture({ canChangeApp, legacyWriters, hasLogAccess }) {
  if (canChangeApp && !legacyWriters) {
    if (hasLogAccess) return { approach: 'outbox+cdc', reason: 'events commit with the data and CDC relays them without polling' };
    return { approach: 'outbox', reason: 'events commit with the data and a relay polls the outbox table' };
  }
  if (hasLogAccess) return { approach: 'log-cdc', reason: 'the log sees every committed change, including writers you cannot change' };
  return { approach: 'polling', reason: 'only an (updated_at, id) cursor is available; hard deletes need tombstone rows' };
}

function slotAlerts(slots, freeBytes, ratio) {
  const out = [];
  for (const s of slots) {
    if (s.retainedBytes > freeBytes * ratio) out.push({ name: s.name, retainedBytes: s.retainedBytes, reason: 'retained WAL near disk limit' });
    else if (!s.active && s.retainedBytes > 0) out.push({ name: s.name, retainedBytes: s.retainedBytes, reason: 'inactive slot retaining WAL' });
  }
  return out.sort((a, b) => b.retainedBytes - a.retainedBytes || (a.name < b.name ? -1 : 1));
}

function applyToIndex(index, changes) {
  const next = { ...index };
  const applied = [];
  const skipped = [];
  for (const c of changes) {
    const cur = next[c.id];
    if (cur && c.lsn <= cur.lsn) {
      skipped.push(c.lsn);
      continue;
    }
    next[c.id] = c.op === 'delete' ? { lsn: c.lsn, deleted: true } : { lsn: c.lsn, doc: c.doc };
    applied.push(c.lsn);
  }
  const visible = Object.keys(next).filter((id) => !next[id].deleted).sort();
  return { index: next, applied, skipped, visible };
}

function bucketChecksums(rows, nBuckets) {
  const canon = (r) => JSON.stringify(r, Object.keys(r).sort());
  const out = [];
  for (let b = 0; b < nBuckets; b++) {
    const inBucket = rows.filter((r) => r.id % nBuckets === b).sort((x, y) => x.id - y.id);
    const hash = createHash('sha256').update('[' + inBucket.map(canon).join(',') + ']').digest('hex').slice(0, 16);
    out.push({ bucket: b, count: inBucket.length, hash });
  }
  return out;
}

function diffBuckets(a, b) {
  const out = [];
  for (const x of a) {
    const y = b.find((z) => z.bucket === x.bucket);
    if (!y || y.count !== x.count || y.hash !== x.hash) out.push(x.bucket);
  }
  for (const y of b) if (!a.some((x) => x.bucket === y.bucket)) out.push(y.bucket);
  return out.sort((p, q) => p - q);
}

function driftReport(source, derived) {
  const want = new Map(source.map((r) => [r.id, r.version]));
  const have = new Map(derived.map((r) => [r.id, r.version]));
  const missing = [...want.keys()].filter((id) => !have.has(id)).sort((a, b) => a - b);
  const extra = [...have.keys()].filter((id) => !want.has(id)).sort((a, b) => a - b);
  const stale = [...want.keys()].filter((id) => have.has(id) && have.get(id) < want.get(id)).sort((a, b) => a - b);
  return { missing, extra, stale };
}

function snapshotThenCatchUp(snapshot, snapLsn, changes) {
  const rows = new Map(snapshot.map((r) => [r.id, r]));
  const tail = changes.filter((c) => c.lsn > snapLsn).sort((a, b) => a.lsn - b.lsn);
  for (const c of tail) {
    if (c.op === 'delete') rows.delete(c.id);
    else rows.set(c.id, c.row);
  }
  return [...rows.values()].sort((a, b) => a.id - b.id);
}

function chooseRepair(drift, { targetedMax, replayable }) {
  const ids = [...new Set([...drift.missing, ...drift.extra, ...drift.stale])].sort((a, b) => a - b);
  if (ids.length === 0) return { action: 'none', ids: [] };
  if (ids.length <= targetedMax) return { action: 'targeted-reindex', ids };
  if (replayable) return { action: 'replay-from-checkpoint', ids: [] };
  return { action: 'full-rebuild-with-alias-swap', ids: [] };
}

function aliasSwapRebuild(state, event) {
  const ok = (patch) => ({ ...state, ...patch, lastError: null });
  const fail = (msg) => ({ ...state, lastError: msg });
  const b = state.build;
  switch (event.type) {
    case 'write':
      return ok({ headLsn: Math.max(state.headLsn, event.lsn) });
    case 'start':
      if (b) return fail('build in progress');
      return ok({ build: { name: event.name, phase: 'loading', appliedLsn: event.snapshotLsn } });
    case 'snapshot-loaded':
      if (!b || b.phase !== 'loading') return fail('no build loading');
      return ok({ build: { ...b, phase: 'catching-up' } });
    case 'applied':
      if (!b || b.phase !== 'catching-up') return fail('not catching up');
      return ok({ build: { ...b, appliedLsn: Math.max(b.appliedLsn, event.lsn) } });
    case 'swap':
      if (!b || b.phase !== 'catching-up' || b.appliedLsn < state.headLsn) return fail('not caught up');
      return ok({ alias: b.name, previous: state.alias, build: null });
    case 'rollback':
      if (!state.previous) return fail('nothing to roll back');
      return ok({ alias: state.previous, previous: state.alias });
    case 'abort':
      return ok({ build: null });
    default:
      return fail('unknown event');
  }
}

// ---------- data ----------
const CHANGES = [
  { lsn: 10, table: 'products', before: null, after: { id: 7, name: 'Mug', price: 900, internal_cost: 300 } },
  { lsn: 11, table: 'products', before: { id: 7, name: 'Mug', price: 900, internal_cost: 300 }, after: { id: 7, name: 'Mug', price: 1200, internal_cost: 300 } },
  { lsn: 12, table: 'products', before: { id: 7, name: 'Mug', price: 1200, internal_cost: 300 }, after: { id: 7, name: 'Mug', price: 1200, internal_cost: 300 } },
  { lsn: 13, table: 'products', before: { id: 7, name: 'Mug', price: 1200, internal_cost: 300 }, after: null },
];
const ITEMS_SQL = 'CREATE TABLE items(id INTEGER PRIMARY KEY, name TEXT NOT NULL, updated_at INTEGER NOT NULL); CREATE INDEX items_cursor ON items(updated_at, id);';
const INDEX_CHANGES = [
  { lsn: 5, op: 'upsert', id: 'p1', doc: { title: 'Mug' } },
  { lsn: 8, op: 'upsert', id: 'p2', doc: { title: 'Tee' } },
  { lsn: 7, op: 'upsert', id: 'p1', doc: { title: 'Mug v2' } },
  { lsn: 6, op: 'upsert', id: 'p1', doc: { title: 'Mug old' } },
  { lsn: 9, op: 'delete', id: 'p2' },
  { lsn: 8, op: 'upsert', id: 'p2', doc: { title: 'Tee' } },
];
const SRC_ROWS = [{ id: 1, sku: 'mug', version: 3 }, { id: 2, sku: 'tee', version: 1 }, { id: 3, sku: 'cap', version: 2 }, { id: 4, sku: 'pen', version: 5 }];
const DST_ROWS = [{ version: 3, sku: 'mug', id: 1 }, { id: 3, sku: 'cap', version: 1 }, { id: 2, sku: 'tee', version: 1 }, { id: 4, sku: 'pen', version: 5 }];
const ALIAS0 = { alias: 'products_v1', previous: null, build: null, headLsn: 100, lastError: null };

// ---------- Lesson 1: CDC vs outbox vs dual writes ----------

const capture = lesson('cdc-vs-outbox', 'CDC vs outbox vs dual writes', `
## Getting changes out of the database

A search index, a cache, an analytics warehouse and other services all need to know when rows change. There are four ways to get the changes out, and only some are correct:

- **Dual write** (write the row, then publish to a broker in application code): a crash between the two either loses the event or publishes one for a write that rolled back. Courses 29 and 40 showed this failure; it is the wrong answer in an interview unless you say why it is acceptable.
- **Transactional outbox**: insert the event into an \`outbox\` table in the same transaction as the row; a relay publishes it. Correct, and the event is a deliberate *domain event* (\`OrderPlaced\`), not a row dump. Courses 29, 31 and 40 built it.
- **Log-based CDC** (Debezium on the Postgres WAL or MySQL binlog): read the database's own replication log and turn every committed change into a **row image**: \`before\` and \`after\`. It sees every writer, including scripts and legacy apps you cannot change. Postgres keeps WAL for a **replication slot** until the consumer confirms it, so a stalled consumer can fill the disk.
- **Polling** a table by \`updated_at\`: simplest, but a cursor on \`updated_at > ?\` alone **skips rows that share a timestamp** with the last row of a page, and hard deletes are invisible. Use an \`(updated_at, id)\` tuple cursor and soft-delete tombstones.

**Outbox + CDC** is a common combination: the outbox gives explicit domain events, and CDC relays the outbox table without a polling loop. Whatever you choose, do not leak the internal schema: translate row changes into public events with only the fields consumers should see.

Downstream, a derived store must apply changes **idempotently and in order per key**. Changes arrive at least once and can be reordered across partitions, so each document remembers the LSN that produced it, ignores anything older or equal, and keeps a **tombstone** after a delete so a late, older upsert cannot resurrect the document.

> **How this comes up in the interview**
> - "How does your search index stay in sync with Postgres?" Outbox or CDC, never a dual write; an LSN-guarded, idempotent indexer; a rebuild path.
> - "What if events arrive out of order?" Compare the stored LSN; keep tombstones.

### Worked example: turning row images into events

\`\`\`js
if (!c.before) out.push({ type: 'created', id, lsn: c.lsn, data: c.after });   // insert
else if (!c.after) out.push({ type: 'deleted', id, lsn: c.lsn });             // delete: a tombstone
else {
  const changed = {};
  for (const k of Object.keys(c.after).sort())
    if (JSON.stringify(c.after[k]) !== JSON.stringify(c.before[k])) changed[k] = c.after[k];
  if (Object.keys(changed).length > 0) out.push({ type: 'updated', id, lsn: c.lsn, changed });
}
\`\`\`

No \`before\` image means an insert; no \`after\` image means a delete. For an update, only the fields whose values differ are emitted, and an update that changed nothing (a no-op \`UPDATE\`, which still produces a WAL record) is skipped. The WAL, connector and index here are **simulations** over plain objects; the polling drill uses real SQLite.

### Common mistakes

- Dual writes "with a retry".
- Polling with \`updated_at > ?\` and losing tied rows.
- Publishing raw row images (including \`internal_cost\` or \`password_hash\`) as the public contract.
- Deleting the document on a delete event, so a delayed older upsert brings it back.
- Leaving an abandoned replication slot until the primary's disk fills.
`, [
  quiz({
    slug: 'quiz-dual-write-cdc',
    prompt: 'An order service commits the order row and then, in the next line of code, publishes `OrderPlaced` to the broker. Which failure can this cause that an outbox or CDC cannot?',
    options: [
      'A crash between the commit and the publish loses the event forever',
      'Events arrive with too much latency',
      'The broker rejects messages larger than 1 MB',
      'Consumers see events in strict global order',
    ],
    answer: 0,
    hints: ['What if the process dies on the line between the two calls?'],
    explanation: 'The commit and the publish are two separate actions with no atomicity between them. An outbox commits the event with the row, and CDC reads the committed log, so neither can lose a committed change. (Publishing before the commit has the opposite bug: events for rolled-back writes.)',
  }),
  flashcard({
    slug: 'card-row-image',
    front: 'What is a row image in log-based CDC, and how do you tell an insert, update and delete apart?',
    back: 'Each change carries the row\'s `before` and `after` values. No `before` = insert; no `after` = delete; both = update (diff them to find the changed fields).',
    explanation: 'Postgres needs `REPLICA IDENTITY FULL` for complete before images; by default it only logs the key for updates and deletes.',
  }),
  stepsEx({
    slug: 'worked-polling-cursor',
    title: 'Why `updated_at > ?` loses rows',
    prompt: 'Rows 1, 2 and 3 were all updated at timestamp 100; row 4 at 200. A poller reads pages of 2 rows, ordered by `updated_at`, with cursor "last `updated_at` seen".',
    steps: [
      { text: 'Page 1: `WHERE updated_at > -1 ORDER BY updated_at LIMIT 2` returns rows 1 and 2. The cursor becomes 100.',
        question: 'What does page 2 (`WHERE updated_at > 100`) return?', options: ['Only row 4: row 3 is skipped', 'Rows 3 and 4', 'Rows 2 and 3'], answer: 0 },
      { text: 'Row 3 shares timestamp 100 with the last row of page 1, so `> 100` skips it forever. Using `>= 100` instead re-reads rows 1 and 2 and can loop when a page is all ties.',
        question: 'What cursor fixes it?', options: ['A tuple cursor: (updated_at, id) > (100, 2)', 'Larger pages', 'Sorting by id only, without looking at the timestamp'], answer: 0 },
      { text: 'With `WHERE updated_at > ? OR (updated_at = ? AND id > ?) ORDER BY updated_at, id`, page 2 starts after (100, 2): rows 3 and 4. An index on `(updated_at, id)` makes it a seek.',
        question: 'What can polling still never see?', options: ['Hard deletes: the row is gone, so no query returns it', 'Inserts', 'Updates to the name column that keep the same timestamp'], answer: 0 },
      { text: 'Deleted rows vanish from the table, so polling needs soft deletes (a `deleted_at` column that bumps `updated_at`) or a separate tombstone table. Log-based CDC sees deletes natively, which is one reason to prefer it when you can get log access.' },
    ],
    hints: ['Ties at the page boundary are the trap.'],
    explanation: 'Polling is a fine starting point if the cursor is a strict total order over (timestamp, id) and deletes are soft. Saying both caveats is what makes the polling answer acceptable.',
    skills: ['change-data-capture', 'pagination'],
  }),
  fnEx({
    slug: 'row-changes-to-events',
    title: 'Row images to change events',
    prompt:
      'Export `rowChangesToEvents(changes)`. Each change is `{ lsn, table, before, after }` (`before` is `null` for an insert, `after` is `null` for a delete; rows have an `id`). Return events in order:\n\n' +
      '- insert -> `{ type: \'created\', table, id, lsn, data: after }`\n' +
      '- delete -> `{ type: \'deleted\', table, id, lsn }` (a tombstone)\n' +
      '- update -> `{ type: \'updated\', table, id, lsn, changed }` where `changed` holds only fields of `after` whose value differs from `before` (compare with `JSON.stringify`); skip the update entirely if nothing changed.',
    fn: 'rowChangesToEvents',
    cases: [
      [CHANGES],
      [[{ lsn: 1, table: 'users', before: { id: 'u1', email: 'a@x.io', tags: ['a'] }, after: { id: 'u1', email: 'a@x.io', tags: ['a', 'b'] } }]],
      [[]],
    ].map((args) => ({ args, expect: rowChangesToEvents(...args) })),
    starter: S('rowChangesToEvents(changes)'),
    solution: sol(rowChangesToEvents),
    hints: ['Take the id from `after ?? before`.', 'A no-op update (LSN 12 in the first case) produces no event.'],
    explanation: 'Emitting only changed fields keeps consumers cheap and makes "what changed?" explicit, and skipping no-op updates avoids reindexing storms from `UPDATE ... SET x = x`. Deletes become tombstone events, which downstream stores must keep for a while to defeat late, older updates.',
    skills: ['change-data-capture'],
    reviewOf: ref(M, 'cdc-vs-outbox', 'apply-to-index'),
  }),
  codeEx({
    slug: 'poll-changes',
    title: 'A tuple-cursor poller on real SQLite',
    prompt:
      'Export `pollChanges(db, cursor, limit)` for a real node:sqlite table `items(id INTEGER PRIMARY KEY, name TEXT, updated_at INTEGER)` (ids and timestamps are non-negative). `cursor` is `null` (start) or `{ updatedAt, id }`. Return the next `limit` rows after the cursor in `(updated_at, id)` order, as plain objects `{ id, name, updated_at }`, plus the new cursor (the last row\'s `{ updatedAt, id }`, or the old cursor when the page is empty): `{ rows, cursor }`. Use a parameterized query with `updated_at > ? OR (updated_at = ? AND id > ?)`.',
    starter: S('pollChanges(db, cursor, limit)'),
    solution: sol(pollChanges),
    tests: [
      t('ties at a page boundary are not lost', withSchema(ITEMS_SQL) + has('pollChanges') + `
        db.exec("INSERT INTO items VALUES (1, 'mug', 100), (2, 'tee', 100), (3, 'cap', 100), (4, 'pen', 200)");
        const p1 = mod.pollChanges(db, null, 2);
        assert.deepStrictEqual(p1, { rows: [{ id: 1, name: 'mug', updated_at: 100 }, { id: 2, name: 'tee', updated_at: 100 }], cursor: { updatedAt: 100, id: 2 } });
        const p2 = mod.pollChanges(db, p1.cursor, 2);
        assert.deepStrictEqual(p2.rows.map((r) => r.id), [3, 4]);
        assert.deepStrictEqual(p2.cursor, { updatedAt: 200, id: 4 });
        const p3 = mod.pollChanges(db, p2.cursor, 2);
        assert.deepStrictEqual(p3, { rows: [], cursor: { updatedAt: 200, id: 4 } });`),
      t('an update moves a row to the end of the stream', withSchema(ITEMS_SQL) + has('pollChanges') + `
        db.exec("INSERT INTO items VALUES (1, 'mug', 100), (2, 'tee', 150)");
        const p1 = mod.pollChanges(db, null, 10);
        assert.equal(p1.rows.length, 2);
        db.exec("UPDATE items SET name = 'mug v2', updated_at = 300 WHERE id = 1");
        const p2 = mod.pollChanges(db, p1.cursor, 10);
        assert.deepStrictEqual(p2, { rows: [{ id: 1, name: 'mug v2', updated_at: 300 }], cursor: { updatedAt: 300, id: 1 } });
        assert.deepStrictEqual(mod.pollChanges(db, null, 0), { rows: [], cursor: null });`),
      { name: "a null cursor includes id 0 at time 0; empty pages keep the cursor", code: "process.removeAllListeners('warning');\nconst { DatabaseSync } = await import('node:sqlite');\nconst db = new DatabaseSync(':memory:');\ndb.exec('CREATE TABLE items(id INTEGER PRIMARY KEY, name TEXT NOT NULL, updated_at INTEGER NOT NULL)');\nassert.equal(typeof mod.pollChanges, 'function', 'export a function named pollChanges');\ndb.exec(\"INSERT INTO items VALUES (0, 'zero', 0), (5, 'five', 0), (2, 'two', 7)\");\nassert.deepStrictEqual(mod.pollChanges(db, null, 10), { rows: [{ id: 0, name: 'zero', updated_at: 0 }, { id: 5, name: 'five', updated_at: 0 }, { id: 2, name: 'two', updated_at: 7 }], cursor: { updatedAt: 7, id: 2 } });\nassert.deepStrictEqual(mod.pollChanges(db, { updatedAt: 7, id: 2 }, 10), { rows: [], cursor: { updatedAt: 7, id: 2 } });\nassert.deepStrictEqual(mod.pollChanges(db, { updatedAt: 0, id: 0 }, 1), { rows: [{ id: 5, name: 'five', updated_at: 0 }], cursor: { updatedAt: 0, id: 5 } });" },
    ],
    hints: ['Treat a `null` cursor as `{ updatedAt: -1, id: -1 }`.', 'Map each row to a fresh plain object; SQLite rows have a null prototype.'],
    explanation: 'The tuple comparison makes `(updated_at, id)` a strict total order, so every row is returned exactly once per change even when many share a timestamp. A real poller must still handle clock skew between writers (a row committed late with an older `updated_at` can slip behind the cursor), which is one more reason log-based CDC is preferred when available.',
    skills: ['change-data-capture', 'pagination'],
  }),
  fnEx({
    slug: 'to-domain-event',
    title: 'Translate, do not leak the schema',
    prompt:
      'Export `toDomainEvent(change, mapping)`. `change` is `{ table, op: \'insert\'|\'update\'|\'delete\', row }`. `mapping[table]` is `{ created, updated, deleted, fields }` where the first three are public event type names (any may be missing) and `fields` maps internal column -> public field name. Return `{ type, data }` with only the mapped columns present in `row`, renamed. Return `null` for an unmapped table or an op with no event type.',
    fn: 'toDomainEvent',
    cases: [
      [{ table: 'orders', op: 'insert', row: { id: 9, customer_id: 4, total_cents: 2500, fraud_score: 0.7 } }, { orders: { created: 'OrderPlaced', updated: 'OrderUpdated', deleted: 'OrderCancelled', fields: { id: 'orderId', customer_id: 'customerId', total_cents: 'totalCents' } } }],
      [{ table: 'orders', op: 'delete', row: { id: 9 } }, { orders: { created: 'OrderPlaced', deleted: 'OrderCancelled', fields: { id: 'orderId', customer_id: 'customerId' } } }],
      [{ table: 'audit_log', op: 'insert', row: { id: 1 } }, { orders: { created: 'OrderPlaced', fields: {} } }],
      [{ table: 'orders', op: 'update', row: { id: 9 } }, { orders: { created: 'OrderPlaced', fields: { id: 'orderId' } } }],
    ].map((args) => ({ args, expect: toDomainEvent(...args) })),
    starter: S('toDomainEvent(change, mapping)'),
    solution: sol(toDomainEvent),
    hints: ['Iterate the mapping\'s fields, not the row\'s columns: unmapped columns must never leak.', "Pick the type with `{ insert: 'created', update: 'updated', delete: 'deleted' }[change.op]`; return `null` if the mapping or that type is missing, and copy a column only when `col in row`."],
    explanation: 'Consumers couple to whatever you publish. Mapping columns explicitly keeps `fraud_score` and internal names out of the contract, so you can refactor tables without breaking other teams. Unmapped tables publish nothing by default, which is the safe failure.',
    skills: ['change-data-capture', 'service-boundaries'],
  }),
  fnEx({
    slug: 'choose-capture',
    title: 'Outbox, CDC or polling?',
    prompt:
      'Export `chooseCapture({ canChangeApp, legacyWriters, hasLogAccess })`. Return `{ approach, reason }` by the first matching rule:\n\n' +
      '1. `canChangeApp` and no `legacyWriters`: `\'outbox+cdc\'` with `\'events commit with the data and CDC relays them without polling\'` if `hasLogAccess`, else `\'outbox\'` with `\'events commit with the data and a relay polls the outbox table\'`.\n' +
      '2. `hasLogAccess` -> `\'log-cdc\'`, `\'the log sees every committed change, including writers you cannot change\'`.\n' +
      '3. otherwise -> `\'polling\'`, `\'only an (updated_at, id) cursor is available; hard deletes need tombstone rows\'`.',
    fn: 'chooseCapture',
    cases: [
      { canChangeApp: true, legacyWriters: false, hasLogAccess: true },
      { canChangeApp: true, legacyWriters: false, hasLogAccess: false },
      { canChangeApp: true, legacyWriters: true, hasLogAccess: true },
      { canChangeApp: false, legacyWriters: true, hasLogAccess: false },
    ].map((s) => ({ args: [s], expect: chooseCapture(s) })),
    starter: S('chooseCapture({ canChangeApp, legacyWriters, hasLogAccess })'),
    solution: sol(chooseCapture),
    hints: ['Legacy writers bypass any outbox you add to your own code.'],
    explanation: 'If you own every writer, the outbox makes events explicit domain facts. If other systems also write the tables (a nightly import, an admin script), only the log sees their changes. Polling is the fallback with known gaps, and it is fine to propose it if you state them.',
    skills: ['change-data-capture', 'architecture-decisions'],
  }),
  fnEx({
    slug: 'slot-alerts',
    title: 'Replication slots that can fill the disk',
    prompt: 'Export `slotAlerts(slots, freeBytes, ratio)`. Each slot is `{ name, retainedBytes, active }`. Alert with reason `\'retained WAL near disk limit\'` when `retainedBytes > freeBytes * ratio`; otherwise with `\'inactive slot retaining WAL\'` when the slot is inactive and retains anything. Return `[{ name, retainedBytes, reason }]` sorted by `retainedBytes` descending, then name.',
    fn: 'slotAlerts',
    cases: [
      [[{ name: 'search_indexer', retainedBytes: 4e9, active: true }, { name: 'old_debezium', retainedBytes: 2e9, active: false }, { name: 'warehouse', retainedBytes: 1e8, active: true }], 10e9, 0.3],
      [[{ name: 'a', retainedBytes: 0, active: false }, { name: 'b', retainedBytes: 5, active: false }, { name: 'c', retainedBytes: 5, active: false }], 100, 0.5],
      [[{"name":"a","retainedBytes":500,"active":false},{"name":"b","retainedBytes":0,"active":false},{"name":"c","retainedBytes":800,"active":true},{"name":"d","retainedBytes":500,"active":true},{"name":"e","retainedBytes":501,"active":true}],1000,0.5],
    ].map((args) => ({ args, expect: slotAlerts(...args) })),
    starter: S('slotAlerts(slots, freeBytes, ratio)'),
    solution: sol(slotAlerts),
    hints: ['Check the disk rule first; an inactive slot near the limit gets the disk reason.', "A slot that triggers neither rule is left out. Sort with `b.retainedBytes - a.retainedBytes`, then compare names."],
    explanation: 'A replication slot pins WAL until its consumer confirms it, so a stalled or abandoned CDC connector silently grows the primary\'s disk usage until writes stop. Alerting on retained bytes per slot (and dropping slots for decommissioned consumers) is the operational half of choosing CDC.',
    skills: ['change-data-capture', 'observability'],
  }),
  outputEx({
    slug: 'output-cursor-ties',
    title: 'Two cursors over the same rows',
    code: code`
      const rows = [{ id: 1, t: 100 }, { id: 2, t: 100 }, { id: 3, t: 100 }, { id: 4, t: 200 }];
      const byT = (after, n) => rows.filter((r) => r.t > after).slice(0, n);
      const byTuple = (c, n) => rows.filter((r) => r.t > c.t || (r.t === c.t && r.id > c.id)).slice(0, n);
      let a = byT(-1, 2);
      console.log('t-only page 1:', a.map((r) => r.id).join(','));
      a = byT(a[a.length - 1].t, 2);
      console.log('t-only page 2:', a.map((r) => r.id).join(','));
      let b = byTuple({ t: -1, id: -1 }, 2);
      console.log('tuple page 1:', b.map((r) => r.id).join(','));
      const last = b[b.length - 1];
      b = byTuple({ t: last.t, id: last.id }, 2);
      console.log('tuple page 2:', b.map((r) => r.id).join(','));`,
    hints: ['Page 1 ends at a row with t = 100.'],
    explanation: 'The timestamp-only cursor jumps from 100 straight to 200 and loses row 3. The tuple cursor resumes after (100, 2) and returns rows 3 and 4.',
  }),
  parsonsEx({
    slug: 'parsons-diff-row',
    title: 'Diff an update',
    prompt: 'Arrange the lines into `diffRow(before, after)`, which returns an updated event with only the changed fields, or `null` for a no-op update.',
    lines: [
      'function diffRow(before, after) {',
      '  const changed = {};',
      '  for (const key of Object.keys(after)) {',
      '    if (after[key] !== before[key]) changed[key] = after[key];',
      '  }',
      '  if (Object.keys(changed).length === 0) return null;',
      "  return { type: 'updated', id: after.id, changed };",
      '}',
    ],
    distractors: ['    if (after[key] === before[key]) changed[key] = after[key];'],
    hints: ['The no-op check needs the finished `changed` object.'],
    explanation: 'Collect only differing fields, then drop the event when nothing changed. The distractor collects the unchanged fields instead, so consumers would see every field except the one that changed.',
    skills: ['change-data-capture'],
  }),
  spotEx({
    slug: 'spot-resurrected-doc',
    title: 'A deleted product comes back',
    prompt: 'A product is deleted at LSN 9. A delayed upsert from LSN 7 arrives afterwards, and the product reappears in search. The indexer should ignore it. Click the buggy line.',
    code: code`
      function apply(index, c) {
        const cur = index[c.id];
        if (cur && c.lsn <= cur.lsn) return index;
        const next = { ...index };
        if (c.op === 'delete') delete next[c.id];
        else next[c.id] = { lsn: c.lsn, doc: c.doc };
        return next;
      }`,
    bugLines: [5],
    hints: ['After the delete, what LSN does the index remember for this id?'],
    explanation: 'Line 5 removes the entry entirely, so the index forgets that LSN 9 happened; the late LSN 7 upsert then finds no entry and is applied. Keeping a tombstone (`next[c.id] = { lsn: c.lsn, deleted: true }`) preserves the LSN guard. Tombstones can be purged after the maximum reordering window.',
    skills: ['change-data-capture', 'debugging'],
  }),
  matchEx({
    slug: 'match-capture',
    title: 'Ways to get changes out',
    prompt: 'Match each approach with its defining property.',
    pairs: [
      ['Dual write from app code', 'A crash between the two writes loses or invents an event'],
      ['Transactional outbox', 'The event commits atomically with the row'],
      ['Log-based CDC', 'Sees every committed change, even from other writers'],
      ['Polling on updated_at', 'Misses hard deletes; needs a tie-breaking cursor'],
      ['Replication slot', 'Holds WAL until the consumer confirms it'],
    ],
    hints: ['One of these is the anti-pattern.'],
    explanation: 'The dual write is the anti-pattern. The outbox and CDC are both correct, with different strengths (explicit domain events vs capturing every writer). Polling works with caveats, and a replication slot is the operational cost of log-based CDC.',
  }),
  codeEx({
    slug: 'apply-to-index',
    title: 'Challenge: an LSN-guarded search indexer',
    difficulty: 3,
    prompt:
      'Export `applyToIndex(index, changes)`. This is a **simulation** of a search-index maintainer fed by CDC. `index` maps document id to `{ lsn, doc }` or a tombstone `{ lsn, deleted: true }`. `changes` arrive at least once and possibly out of order: `{ lsn, op: \'upsert\'|\'delete\', id, doc? }`. For each change in arrival order:\n\n' +
      '1. If the index already has an entry (document or tombstone) for `id` with `lsn >=` the change\'s LSN, skip it (record its LSN in `skipped`).\n' +
      '2. Otherwise apply it: upsert stores `{ lsn, doc }`; delete stores the tombstone `{ lsn, deleted: true }`. Record its LSN in `applied`.\n\n' +
      'Do not mutate `index`. Return `{ index, applied, skipped, visible }` where `visible` is the sorted ids of non-deleted documents.',
    starter: S('applyToIndex(index, changes)'),
    solution: sol(applyToIndex),
    tests: [
      t('out-of-order and duplicate changes', has('applyToIndex') + `
        const changes = ${JSON.stringify(INDEX_CHANGES)};
        const r = mod.applyToIndex({}, changes);
        assert.deepStrictEqual(r, ${JSON.stringify(applyToIndex({}, INDEX_CHANGES))});
        assert.deepStrictEqual(r.index.p1, { lsn: 7, doc: { title: 'Mug v2' } });
        assert.deepStrictEqual(r.visible, ['p1'], 'p2 stays deleted despite the late duplicate upsert');`),
      t('replaying the same batch changes nothing', has('applyToIndex') + `
        const changes = ${JSON.stringify(INDEX_CHANGES)};
        const once = mod.applyToIndex({}, changes);
        const twice = mod.applyToIndex(once.index, changes);
        assert.deepStrictEqual(twice.index, once.index);
        assert.deepStrictEqual(twice.applied, []);
        assert.equal(twice.skipped.length, changes.length);`),
      t('starts from an existing index without mutating it', has('applyToIndex') + `
        const index = { a: { lsn: 3, doc: { n: 1 } }, b: { lsn: 4, deleted: true } };
        const copy = JSON.parse(JSON.stringify(index));
        const r = mod.applyToIndex(index, [{ lsn: 2, op: 'delete', id: 'a' }, { lsn: 5, op: 'upsert', id: 'b', doc: { n: 2 } }, { lsn: 1, op: 'upsert', id: 'c', doc: { n: 3 } }]);
        assert.deepStrictEqual(r.visible, ['a', 'b', 'c']);
        assert.deepStrictEqual(r.applied, [5, 1]);
        assert.deepStrictEqual(r.skipped, [2]);
        assert.deepStrictEqual(index, copy);`),
    ],
    hints: ['Copy the index with a spread, then update the copy.', 'A tombstone is an entry like any other: it carries the LSN that guards later changes.'],
    explanation: 'Comparing against the stored LSN makes the indexer idempotent (duplicates are skipped) and order-insensitive per key (older changes lose). Tombstones are what make deletes safe under reordering. This is the property that lets you replay a CDC stream from any earlier offset during a repair without corrupting the index.',
    skills: ['change-data-capture', 'idempotency'],
  }),
]);

// ---------- Lesson 2: keeping derived stores correct ----------

const derived = lesson('derived-correctness', 'Keeping derived stores correct', `
## Derived data drifts; plan for it

Even with CDC, derived stores (a search index, a cache table, a warehouse) drift: a consumer bug, a skipped partition, a manual fix applied to one side, a mapping change. The senior answer has three parts:

1. **Name the source of truth.** Postgres is the truth; the index is derived and disposable. That decides which side "wins" every repair.
2. **Detect drift cheaply.** Comparing every row across stores is expensive, so compare **counts and checksums per bucket** (for example \`id % 64\`): only buckets whose hashes differ are scanned row by row. Then a **drift report** lists missing, extra and stale ids.
3. **Repair proportionally**: re-index a handful of ids, replay the change stream from a known-good checkpoint, or rebuild from scratch.

A full rebuild must not show users a half-built index. Build into a **new** index (\`products_v2\`), load a **snapshot taken at a known LSN**, apply every change **after** that LSN until caught up with the head, then atomically switch the **alias** that readers use. Keep the old index for a quick rollback. The same snapshot-then-catch-up recipe backfills any new derived store while writes keep flowing.

Course 32 built summary tables and a \`summary-drift\` check inside one database; this is the cross-store version. (Reconciling against an *external* system such as a payment provider is courses 30 and 40.)

> **How this comes up in the interview**
> - "The index shows a product that was deleted. How do you find and fix all such cases?" Bucket checksums, drift report, targeted reindex, alert on drift rate.
> - "You changed the index mapping. How do you reindex 50 million documents with no downtime?" New index, snapshot at LSN, catch up, alias swap, keep the old one.

### Worked example: snapshot, then catch up

\`\`\`js
function snapshotThenCatchUp(snapshot, snapLsn, changes) {
  const rows = new Map(snapshot.map((r) => [r.id, r]));               // state as of snapLsn
  const tail = changes.filter((c) => c.lsn > snapLsn)                 // only what came after
                      .sort((a, b) => a.lsn - b.lsn);                 // in log order
  for (const c of tail) {
    if (c.op === 'delete') rows.delete(c.id);
    else rows.set(c.id, c.row);
  }
  return [...rows.values()].sort((a, b) => a.id - b.id);
}
\`\`\`

The snapshot already contains every change up to and including \`snapLsn\`, so only later changes are applied, in LSN order. Taking the snapshot *and* recording its LSN in one consistent read (Postgres exports a snapshot with the replication slot's position) is what makes the hand-off gapless. Stores and LSNs here are **simulations**; hashing uses real SHA-256 from \`node:crypto\`.

### Common mistakes

- Repairing in both directions with no declared source of truth.
- Hashing rows in whatever order the store returns them, so identical stores "differ".
- Starting the catch-up from "now" instead of from the snapshot's LSN, losing the changes in between.
- Rebuilding in place, so users search a half-empty index for an hour.
- Swapping the alias before the new index has caught up to the head.
`, [
  quiz({
    slug: 'quiz-catch-up-from',
    prompt: 'You backfill a new search index from a snapshot taken at LSN 5,000 while writes continue. Which changes must the catch-up phase apply?',
    options: [
      'Every change with LSN above 5,000, in LSN order',
      'Only changes made after the backfill finished',
      'Every change since the table was created',
      'None: the snapshot is already complete',
    ],
    answer: 0,
    hints: ['What does the snapshot already include, and what happened while it loaded?'],
    explanation: 'The snapshot reflects everything up to LSN 5,000. Writes during the (possibly hours-long) load are only in the log, so catch-up starts exactly after 5,000. Starting later loses changes; starting from zero redoes work (harmless if idempotent, but slow).',
  }),
  flashcard({
    slug: 'card-alias-swap',
    front: 'How do you rebuild a search index without users seeing a half-built one?',
    back: 'Build a new index next to the old one, load a snapshot at a known LSN, apply changes after that LSN until caught up, then atomically point the read **alias** at the new index. Keep the old index for rollback.',
    explanation: 'Readers only ever see an alias that points at a complete index.',
  }),
  stepsEx({
    slug: 'worked-drift-repair',
    title: 'Find and fix drift between Postgres and the index',
    prompt: 'Support reports that some products show old prices in search. Postgres has 2 million products; the index should mirror them.',
    steps: [
      { text: 'Declare the truth: Postgres. Split ids into 64 buckets (`id % 64`) and compute a count and a hash of the sorted, canonical rows per bucket on both sides.',
        question: 'Three buckets have different hashes. What next?', options: ['Compare only those buckets row by row (id and version)', 'Rebuild the whole index immediately', 'Delete the three buckets from Postgres so both stores match again'], answer: 0 },
      { text: 'Row-level comparison inside the three buckets yields a drift report: 0 missing, 1 extra (a deleted product), 41 stale (older versions).',
        question: '42 ids out of 2 million are wrong. Which repair?', options: ['Re-index those 42 ids from Postgres', 'Full rebuild with an alias swap', 'Replay the whole change log since launch'], answer: 0 },
      { text: 'A targeted reindex fixes 42 documents in seconds. Then find the cause: the stale ones all changed during a consumer deploy, so a batch was acknowledged before being applied.',
        question: 'If drift had been in 60 of 64 buckets, what would you do?', options: ['Rebuild into a new index and swap the alias', 'Re-index ids one by one across the whole table', 'Ignore it'], answer: 0 },
      { text: 'Widespread drift means the derived store is untrustworthy: rebuild into `products_v2` from a snapshot at a known LSN, catch up, swap the alias, keep v1 for rollback. Finally, run the bucket comparison on a schedule and alert on the drift rate, so the next incident is caught by monitoring rather than by support.' },
    ],
    hints: ['Cheap detection first, then repair proportional to the damage.'],
    explanation: 'Checksums narrow millions of rows to a few buckets; the drift report names the ids; the repair size follows from the count. Ending with the root cause and a scheduled check is what makes the answer complete.',
    skills: ['change-data-capture', 'observability'],
  }),
  fnEx({
    slug: 'bucket-checksums',
    title: 'Bucket checksums',
    prompt:
      'Export `bucketChecksums(rows, nBuckets)`. Rows are flat objects with an integer `id`. For each bucket `b` from 0 to `nBuckets - 1`, take the rows with `id % nBuckets === b`, sort them by id, serialize each with its keys sorted (`JSON.stringify(r, Object.keys(r).sort())`), join with commas inside `[` `]`, and hash the string with SHA-256 from `node:crypto` (hex, **first 16 characters**). Return `[{ bucket, count, hash }]`.',
    fn: 'bucketChecksums',
    cases: [
      [SRC_ROWS, 2],
      [DST_ROWS, 2],
      [[], 3],
    ].map((args) => ({ args, expect: bucketChecksums(...args) })),
    starter: S('bucketChecksums(rows, nBuckets)'),
    solution: solWith("import { createHash } from 'node:crypto';", bucketChecksums),
    hints: ['`createHash(\'sha256\').update(text).digest(\'hex\').slice(0, 16)`', 'Sort rows by id and keys by name so the hash depends only on content.'],
    explanation: 'Canonical ordering (rows by id, keys by name) makes the hash a function of content alone: the second store returns rows in a different order with keys in a different order, and only bucket 1 differs, because row 3 there is at version 1. Comparing 64 small hashes instead of millions of rows is what makes drift detection cheap enough to run hourly.',
    skills: ['change-data-capture', 'data-transformation'],
  }),
  fnEx({
    slug: 'diff-buckets',
    title: 'Which buckets differ?',
    prompt: 'Export `diffBuckets(a, b)`. Each argument is a list of `{ bucket, count, hash }`. Return the sorted bucket numbers whose count or hash differs, including buckets present on only one side.',
    fn: 'diffBuckets',
    cases: [
      [bucketChecksums(SRC_ROWS, 2), bucketChecksums(DST_ROWS, 2)],
      [[{ bucket: 0, count: 1, hash: 'aa' }, { bucket: 1, count: 2, hash: 'bb' }], [{ bucket: 1, count: 3, hash: 'bb' }, { bucket: 2, count: 0, hash: 'cc' }]],
      [[{ bucket: 0, count: 0, hash: 'x' }], [{ bucket: 0, count: 0, hash: 'x' }]],
    ].map((args) => ({ args, expect: diffBuckets(...args) })),
    starter: S('diffBuckets(a, b)'),
    solution: sol(diffBuckets),
    hints: ['Match buckets by their `bucket` number, not by array position.', "Build a Map from bucket number to `{ count, hash }` for each side, then check the union of bucket numbers and sort the result numerically."],
    explanation: 'Only the differing buckets are scanned row by row next. Counts catch missing or extra rows quickly; hashes catch same-count drift such as stale versions.',
    skills: ['change-data-capture'],
  }),
  fnEx({
    slug: 'drift-report',
    title: 'A drift report',
    prompt: 'Export `driftReport(source, derived)`. Both are lists of `{ id, version }` (numeric ids). Return `{ missing, extra, stale }`: ids in the source but not the derived store, ids in the derived store but not the source, and ids present in both whose derived version is lower. Each list sorted ascending.',
    fn: 'driftReport',
    cases: [
      [[{ id: 1, version: 3 }, { id: 2, version: 1 }, { id: 3, version: 2 }, { id: 5, version: 1 }], [{ id: 1, version: 3 }, { id: 3, version: 1 }, { id: 4, version: 2 }, { id: 5, version: 2 }]],
      [[{ id: 10, version: 1 }], [{ id: 10, version: 1 }]],
      [[], [{ id: 2, version: 1 }, { id: 1, version: 1 }]],
    ].map((args) => ({ args, expect: driftReport(...args) })),
    starter: S('driftReport(source, derived)'),
    solution: sol(driftReport),
    hints: ['Build a Map from id to version for each side.', "`missing`: source ids absent from derived; `extra`: derived ids absent from source; `stale`: ids in both with a lower derived version. Sort each with `(a, b) => a - b`."],
    explanation: 'Each category has a different cause and fix: missing means a lost create (index it), extra means a lost delete (remove it), stale means a lost update (re-index it). A derived version *higher* than the source (id 5 in the first case) is not "stale"; it usually means the source was restored from a backup, which is worth its own alert.',
    skills: ['change-data-capture'],
  }),
  fnEx({
    slug: 'snapshot-then-catch-up',
    title: 'Snapshot, then catch up',
    prompt: 'Export `snapshotThenCatchUp(snapshot, snapLsn, changes)`. `snapshot` is a list of rows `{ id, ... }` as of `snapLsn`. `changes` are `{ lsn, op: \'upsert\'|\'delete\', id, row? }` in any order and may include changes at or before `snapLsn` (already in the snapshot). Apply only changes with `lsn > snapLsn`, in ascending LSN order (upsert replaces the row, delete removes it). Return the final rows sorted by id.',
    fn: 'snapshotThenCatchUp',
    cases: [
      [[{ id: 1, name: 'mug' }, { id: 2, name: 'tee' }], 100, [{ lsn: 99, op: 'upsert', id: 1, row: { id: 1, name: 'MUG?' } }, { lsn: 103, op: 'delete', id: 2 }, { lsn: 101, op: 'upsert', id: 3, row: { id: 3, name: 'cap' } }, { lsn: 102, op: 'upsert', id: 2, row: { id: 2, name: 'tee v2' } }]],
      [[{ id: 5, n: 1 }], 10, [{ lsn: 12, op: 'upsert', id: 5, row: { id: 5, n: 3 } }, { lsn: 11, op: 'upsert', id: 5, row: { id: 5, n: 2 } }]],
      [[], 0, []],
    ].map((args) => ({ args, expect: snapshotThenCatchUp(...args) })),
    starter: S('snapshotThenCatchUp(snapshot, snapLsn, changes)'),
    solution: sol(snapshotThenCatchUp),
    hints: ['Filter by LSN first, then sort by LSN before applying.', "Load the snapshot into a Map by id, apply each later change (`set` for upsert, `delete` for delete), and return the Map's values sorted by id."],
    explanation: 'Ordering matters: in the second case applying in arrival order would leave `n: 2`, the older value. Filtering at the snapshot LSN avoids double-applying changes the snapshot already includes, which matters when an operation is not idempotent (an increment, for example).',
    skills: ['change-data-capture'],
    reviewOf: ref(M, 'derived-correctness', 'alias-swap-rebuild'),
  }),
  fnEx({
    slug: 'choose-repair',
    title: 'Repair proportionally',
    prompt: 'Export `chooseRepair(drift, { targetedMax, replayable })`. `drift` is `{ missing, extra, stale }` (id lists). Let `ids` be their sorted distinct union. Return `{ action, ids }`: `\'none\'` with `[]` if empty; `\'targeted-reindex\'` with the ids if there are at most `targetedMax`; else `\'replay-from-checkpoint\'` with `[]` if `replayable` (the log is retained from a known-good checkpoint); else `\'full-rebuild-with-alias-swap\'` with `[]`.',
    fn: 'chooseRepair',
    cases: [
      [{ missing: [], extra: [], stale: [] }, { targetedMax: 100, replayable: true }],
      [{ missing: [9], extra: [4], stale: [9, 2] }, { targetedMax: 100, replayable: false }],
      [{ missing: [1, 2, 3], extra: [], stale: [4] }, { targetedMax: 3, replayable: true }],
      [{ missing: [1, 2, 3], extra: [], stale: [4] }, { targetedMax: 3, replayable: false }],
    ].map((args) => ({ args, expect: chooseRepair(...args) })),
    starter: S('chooseRepair(drift, { targetedMax, replayable })'),
    solution: sol(chooseRepair),
    hints: ['A Set dedupes ids that appear in two lists.'],
    explanation: 'Small drift gets surgery, medium drift gets a replay through the idempotent indexer, and drift you cannot bound gets a rebuild behind an alias. Stating the thresholds turns "we would fix it" into an operational plan.',
    skills: ['change-data-capture', 'reliability'],
  }),
  outputEx({
    slug: 'output-bucket-diff',
    title: 'Which bucket drifted?',
    code: code`
      import { createHash } from 'node:crypto';
      const h = (rows) => createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 8);
      const source = [{ id: 1, v: 3 }, { id: 2, v: 1 }, { id: 3, v: 2 }, { id: 4, v: 5 }];
      const index = [{ id: 1, v: 3 }, { id: 2, v: 1 }, { id: 3, v: 1 }, { id: 4, v: 5 }];
      for (let b = 0; b < 2; b++) {
        const s = source.filter((r) => r.id % 2 === b);
        const d = index.filter((r) => r.id % 2 === b);
        console.log('bucket', b, s.length === d.length && h(s) === h(d) ? 'match' : 'DRIFT', '(' + s.length + ' vs ' + d.length + ' rows)');
      }`,
    hints: ['Row 3 has a different version in the index.'],
    explanation: 'Bucket 0 (ids 2 and 4) hashes the same on both sides. Bucket 1 (ids 1 and 3) has the same count but a different hash, because row 3 is stale in the index. Counts alone would have missed it.',
  }),
  parsonsEx({
    slug: 'parsons-catch-up',
    title: 'Catch up after a snapshot',
    prompt: 'Arrange the lines into `catchUp(rows, snapLsn, changes)`, where `rows` is a Map loaded from the snapshot.',
    lines: [
      'function catchUp(rows, snapLsn, changes) {',
      '  const tail = changes.filter((c) => c.lsn > snapLsn);',
      '  const ordered = [...tail].sort((a, b) => a.lsn - b.lsn);',
      '  for (const c of ordered) {',
      "    if (c.op === 'delete') rows.delete(c.id);",
      '    else rows.set(c.id, c.row);',
      '  }',
      '  return rows;',
      '}',
    ],
    distractors: ['  const ordered = tail;'],
    hints: ['Changes can arrive out of order.'],
    explanation: 'Keep only post-snapshot changes, sort them into log order, then apply. The distractor applies them in arrival order, so an older update arriving late overwrites a newer one.',
    skills: ['change-data-capture'],
  }),
  spotEx({
    slug: 'spot-unsorted-hash',
    title: 'Identical stores report drift',
    prompt: 'Two stores hold exactly the same rows, but the index returns them in a different order. The checker reports drift in every bucket. Click the buggy line.',
    code: code`
      function bucketHash(rows, bucket, n) {
        const inBucket = rows.filter((r) => r.id % n === bucket);
        const canonical = inBucket.map((r) => JSON.stringify(r, Object.keys(r).sort()));
        return sha256('[' + canonical.join(',') + ']');
      }`,
    bugLines: [2],
    hints: ['Keys are canonical. Are the rows?'],
    explanation: 'Line 2 keeps the rows in whatever order the store returned them, so the same content hashes differently. Sorting by id (`.sort((a, b) => a.id - b.id)`) makes the hash depend only on content. Line 3 already canonicalizes key order.',
    skills: ['change-data-capture', 'debugging'],
  }),
  fillEx({
    slug: 'fill-derived-rules',
    title: 'Derived-store rules',
    mode: 'text',
    prompt: 'Fill in the rules for keeping a derived store correct.',
    template: 'First name the source of ___. Detect drift by comparing counts and ___ per bucket. Rebuild into a new index, catch up from the snapshot\'s LSN, then switch the read ___.',
    blanks: [['truth'], ['checksums', 'hashes', 'checksum', 'hash'], ['alias']],
    hints: ['Who wins a disagreement? How do readers move to the new index?'],
    explanation: 'The source of truth decides every repair direction, bucket checksums make detection cheap, and the alias swap makes a rebuild invisible to readers.',
  }),
  codeEx({
    slug: 'alias-swap-rebuild',
    title: 'Challenge: an alias-swap rebuild reducer',
    difficulty: 3,
    prompt:
      'Export `aliasSwapRebuild(state, event)`, a pure reducer for rebuilding a derived index while writes continue. `state` is `{ alias, previous, build, headLsn, lastError }`; `build` is `null` or `{ name, phase: \'loading\'|\'catching-up\', appliedLsn }`. Readers always use `alias`, which must only ever point at a complete index. Return a new state (never mutate). Every successful event sets `lastError: null`; a rejected one returns the state unchanged except `lastError`:\n\n' +
      '1. `{ type: \'write\', lsn }`: `headLsn = max(headLsn, lsn)`.\n' +
      '2. `{ type: \'start\', name, snapshotLsn }`: rejected with `\'build in progress\'` if a build exists; else build = `{ name, phase: \'loading\', appliedLsn: snapshotLsn }`.\n' +
      '3. `{ type: \'snapshot-loaded\' }`: needs a build in `loading` (else `\'no build loading\'`); phase becomes `\'catching-up\'`.\n' +
      '4. `{ type: \'applied\', lsn }`: needs `catching-up` (else `\'not catching up\'`); `appliedLsn = max(appliedLsn, lsn)`.\n' +
      '5. `{ type: \'swap\' }`: needs `catching-up` and `appliedLsn >= headLsn` (else `\'not caught up\'`); then `previous = alias`, `alias = build.name`, `build = null`.\n' +
      '6. `{ type: \'rollback\' }`: needs `previous` (else `\'nothing to roll back\'`); swaps `alias` and `previous`.\n' +
      '7. `{ type: \'abort\' }`: `build = null`.',
    starter: S('aliasSwapRebuild(state, event)'),
    solution: sol(aliasSwapRebuild),
    tests: [
      t('a rebuild while writes continue', has('aliasSwapRebuild') + `
        let s = ${JSON.stringify(ALIAS0)};
        const step = (e) => { s = mod.aliasSwapRebuild(s, e); return s; };
        step({ type: 'start', name: 'products_v2', snapshotLsn: 100 });
        assert.equal(s.alias, 'products_v1');
        step({ type: 'write', lsn: 120 });
        step({ type: 'snapshot-loaded' });
        step({ type: 'applied', lsn: 110 });
        step({ type: 'swap' });
        assert.equal(s.lastError, 'not caught up');
        assert.equal(s.alias, 'products_v1', 'readers never see a lagging index');
        step({ type: 'applied', lsn: 120 });
        step({ type: 'swap' });
        assert.deepStrictEqual(s, { alias: 'products_v2', previous: 'products_v1', build: null, headLsn: 120, lastError: null });
        step({ type: 'rollback' });
        assert.deepStrictEqual([s.alias, s.previous], ['products_v1', 'products_v2']);`),
      t('phase rules are enforced', has('aliasSwapRebuild') + `
        const s0 = ${JSON.stringify(ALIAS0)};
        assert.equal(mod.aliasSwapRebuild(s0, { type: 'swap' }).lastError, 'not caught up');
        assert.equal(mod.aliasSwapRebuild(s0, { type: 'rollback' }).lastError, 'nothing to roll back');
        assert.equal(mod.aliasSwapRebuild(s0, { type: 'applied', lsn: 5 }).lastError, 'not catching up');
        const s1 = mod.aliasSwapRebuild(s0, { type: 'start', name: 'v2', snapshotLsn: 100 });
        assert.deepStrictEqual(s1.build, { name: 'v2', phase: 'loading', appliedLsn: 100 });
        assert.equal(mod.aliasSwapRebuild(s1, { type: 'start', name: 'v3', snapshotLsn: 1 }).lastError, 'build in progress');
        assert.equal(mod.aliasSwapRebuild(s1, { type: 'swap' }).lastError, 'not caught up', 'cannot swap while still loading');
        assert.equal(mod.aliasSwapRebuild(s1, { type: 'abort' }).build, null);
        assert.deepStrictEqual(s0, ${JSON.stringify(ALIAS0)}, 'never mutates');`),
      t('a snapshot already at the head can swap right after loading', has('aliasSwapRebuild') + `
        let s = { alias: 'a', previous: null, build: null, headLsn: 50, lastError: null };
        for (const e of [{ type: 'start', name: 'b', snapshotLsn: 50 }, { type: 'snapshot-loaded' }, { type: 'swap' }]) s = mod.aliasSwapRebuild(s, e);
        assert.deepStrictEqual(s, { alias: 'b', previous: 'a', build: null, headLsn: 50, lastError: null });
        s = mod.aliasSwapRebuild(s, { type: 'snapshot-loaded' });
        assert.equal(s.lastError, 'no build loading');
        assert.equal(s.alias, 'b');`),
    ],
    hints: ['Write two tiny helpers: `ok(patch)` and `fail(message)`.', 'A `switch` on `event.type` keeps each rule separate.', 'The swap guard combines phase and LSN.'],
    explanation: 'Encoding the rebuild as a reducer makes the safety property checkable: the only transition that moves `alias` is a swap from a fully caught-up build, so readers can never land on an incomplete index. Rollback is one event because the previous index is kept. Real systems (Elasticsearch aliases, a view that points at a table, a feature flag naming the index) implement the same state machine.',
    skills: ['change-data-capture', 'reducers'],
  }),
]);

export default module_(M, 'Change Data Capture & Derived Data', [capture, derived]);
