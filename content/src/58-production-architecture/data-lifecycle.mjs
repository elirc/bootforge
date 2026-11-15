import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, withSchema, USABLE, DAY } from './_pa.mjs';

const M = 'data-lifecycle';

// ---------- build-time references ----------
function dropRef(parts, now, days, holds) {
  const cutoff = now - days * DAY;
  return parts
    .filter((p) => p.end <= cutoff && !holds.some((h) => h.from < p.end && h.to > p.start))
    .sort((a, b) => a.start - b.start)
    .map((p) => p.name);
}
function lifecycleRef(records, rules, now) {
  const out = {};
  for (const r of records) {
    const rule = rules[r.dataClass];
    if (!rule) { out[r.id] = 'keep'; continue; }
    const age = (now - r.createdAt) / DAY;
    const past = (d) => d !== null && age >= d;
    if (past(rule.deleteAfterDays) && !r.legalHold) out[r.id] = 'delete';
    else if (past(rule.coldAfterDays)) out[r.id] = 'cold';
    else if (past(rule.warmAfterDays)) out[r.id] = 'warm';
    else out[r.id] = 'keep';
  }
  return out;
}
const r2 = (x) => Math.round(x * 100) / 100;
function tierCostRef(sizesGb, prices, retrievalsGb) {
  let storage = 0;
  let retrieval = 0;
  for (const tier of Object.keys(sizesGb)) storage += sizesGb[tier] * prices[tier].gbMonth;
  for (const tier of Object.keys(retrievalsGb)) retrieval += retrievalsGb[tier] * prices[tier].retrievalPerGb;
  return { storage: r2(storage), retrieval: r2(retrieval), total: r2(storage + retrieval) };
}
function planRef(dataMap, subject) {
  const out = [];
  for (const e of dataMap) {
    if (e.subjects !== '*' && !e.subjects.includes(subject)) continue;
    if (e.retainReason) { out.push({ system: e.system, action: 'retain', reason: e.retainReason }); continue; }
    let action = 'delete';
    if (e.kind === 'backup' || e.kind === 'event-store') action = 'shred';
    else if (e.kind === 'warehouse' || e.kind === 'logs') action = 'anonymize';
    else if (e.kind === 'replica') action = 'follows-primary';
    else if (e.kind === 'cache') action = 'evict';
    else if (e.kind === 'vendor') action = 'vendor-request';
    out.push({ system: e.system, action });
  }
  return out.sort((a, b) => (a.system < b.system ? -1 : 1));
}
function overdueRef(ledger, now, slaMs) {
  const deadline = ledger.requestedAt + slaMs;
  const notDone = ledger.systems.filter((s) => s.status !== 'done').map((s) => s.system);
  return { deadline, msLeft: deadline - now, overdue: now > deadline ? notDone : [], complete: notDone.length === 0 };
}
function backupExpiryRef(backups, erasedAt, retentionDays) {
  const containing = backups.filter((b) => b.takenAt < erasedAt);
  return {
    containing: containing.map((b) => b.id),
    allGoneAt: containing.length ? Math.max(...containing.map((b) => b.takenAt + retentionDays * DAY)) : null,
  };
}
function orchestratorRef(systems, outcomes, now, backoffMs) {
  const result = [];
  const byName = {};
  for (const s of systems) {
    const deps = (s.after ?? []).map((n) => byName[n]);
    if (deps.some((d) => !d || d.status !== 'done')) {
      const r = { name: s.name, status: 'blocked', attempts: 0, finishedAt: null };
      result.push(r);
      byName[s.name] = r;
      continue;
    }
    const start = Math.max(now, ...deps.map((d) => d.finishedAt));
    let r = null;
    for (let k = 0; k < s.maxAttempts; k++) {
      const at = start + backoffMs * (2 ** k - 1);
      const outcome = outcomes[s.name]?.[k] ?? 'fail';
      if (outcome === 'ok') { r = { name: s.name, status: 'done', attempts: k + 1, finishedAt: at }; break; }
      r = { name: s.name, status: 'failed', attempts: k + 1, finishedAt: at };
    }
    if (!r) r = { name: s.name, status: 'failed', attempts: 0, finishedAt: start };
    result.push(r);
    byName[s.name] = r;
  }
  const complete = result.every((r) => r.status === 'done');
  return { systems: result, complete, finishedAt: complete && result.length ? Math.max(...result.map((r) => r.finishedAt)) : null };
}

const NOW = 4000 * DAY;
const ago = (days) => NOW - days * DAY;
const RULES = {
  'audit-log': { warmAfterDays: 30, coldAfterDays: 365, deleteAfterDays: 2555 },
  session: { warmAfterDays: null, coldAfterDays: null, deleteAfterDays: 30 },
  invoice: { warmAfterDays: 90, coldAfterDays: 730, deleteAfterDays: 3650 },
};
const DATA_MAP = [
  { system: 'users-db', kind: 'primary', subjects: '*' },
  { system: 'users-replica', kind: 'replica', subjects: '*' },
  { system: 'search-index', kind: 'search', subjects: '*' },
  { system: 'session-cache', kind: 'cache', subjects: ['u-42', 'u-7'] },
  { system: 'warehouse', kind: 'warehouse', subjects: '*' },
  { system: 'app-logs', kind: 'logs', subjects: '*' },
  { system: 'nightly-backups', kind: 'backup', subjects: '*' },
  { system: 'event-store', kind: 'event-store', subjects: ['u-42'] },
  { system: 'invoices', kind: 'primary', subjects: '*', retainReason: 'tax law: 10 years' },
  { system: 'email-vendor', kind: 'vendor', subjects: ['u-42'] },
];
const ARCH_SQL = 'CREATE TABLE events(id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, payload TEXT); CREATE TABLE archive_events(id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, payload TEXT);';
const SEED7 = "INSERT INTO events VALUES (1, 100, 'a'), (2, 200, 'b'), (3, 300, 'c'), (4, 400, 'd'), (5, 500, 'e'), (6, 600, 'f'), (7, 700, 'g'), (8, 900, 'h'), (9, 950, 'i');";

// ---------- Lesson 1: retention and archival ----------

const retentionArchival = lesson('retention-archival', 'Retention, archival and storage tiers', `
## Data has a lifespan; design it

Every table that grows forever eventually becomes the slowest, most expensive part of the system. A **retention policy** says, per data class, how long data stays and where:

- **Hot** (the main database): recent, frequently queried.
- **Warm** (cheaper storage, still queryable): older data that support and reports occasionally touch.
- **Cold** (archive storage): kept for compliance, restored rarely and slowly, often with a per-GB retrieval fee.
- **Delete** when the retention period ends.

A **legal hold** (litigation, an investigation) overrides deletion for the records it covers: they may move to a colder tier but must not be deleted. Holds are why retention code checks two things, not one.

**How you delete matters.** A batched \`DELETE ... WHERE created_at < ?\` on a huge table churns indexes, bloats the table and floods replication. **Time partitioning** (one partition per month) turns retention into dropping a whole partition, which is nearly free. Archival that copies rows somewhere else must be **idempotent and transactional**: copy and delete in one transaction per batch, so a crash between batches leaves a clean state and a re-run picks up where it left off. The archival drills run on **real** in-memory SQLite.

### Worked example: which partitions can go?

\`\`\`js
function partitionsToDrop(parts, now, days, holds) {
  const cutoff = now - days * DAY;                             // older than this may go
  return parts
    .filter((p) => p.end <= cutoff)                            // the whole partition is old enough
    .filter((p) => !holds.some((h) => h.from < p.end && h.to > p.start))  // no hold overlaps it
    .sort((a, b) => a.start - b.start)
    .map((p) => p.name);
}
\`\`\`

Line by line: a partition may be dropped only when its **end** is past the cutoff (its newest row is old enough), and only when no legal hold interval overlaps it. One overlapping hold keeps the whole partition, so holds also argue for small partitions.

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "This table grows 50 GB a month. Forever?" | Retention per data class, tiers, partition drops |
| "Legal wants everything for a lawsuit." | Holds override deletion, scoped as narrowly as possible |

### Common mistakes

- One retention period for every data class.
- Deleting from a huge table in one statement, locking it and flooding replicas.
- Archival that copies then deletes outside a transaction, so a crash duplicates or loses rows.
- Archiving to a format or tier nobody has ever restored from.
`, [
  quiz({
    slug: 'quiz-partition-drop',
    prompt: 'An `events` table is partitioned by month and keeps 13 months. What is the cheapest correct way to enforce retention?',
    options: [
      'Drop the oldest monthly partition once all its rows are past retention',
      'Run DELETE FROM events WHERE created_at < cutoff every night in one statement',
      'Mark old rows with a deleted flag',
      'Truncate the whole table once a year',
    ],
    answer: 0,
    hints: ['Which option touches the fewest rows individually?'],
    explanation: 'Dropping a partition removes its files without touching rows one by one, so there is no index churn, table bloat or replication flood. A giant DELETE does all of those. A deleted flag keeps the data, which does not meet retention at all.',
    skills: ['data-lifecycle', 'partitioning'],
  }),
  flashcard({
    slug: 'card-legal-hold',
    front: 'What does a legal hold change in a retention system?',
    back: 'Records under hold must **not be deleted** when their retention ends, even if they move to a colder tier. The hold has a scope (tenant, user, date range) and is lifted explicitly.',
    explanation: 'Retention code needs both checks: "is it old enough?" and "is it held?". Forgetting the second is a legal problem, not just a bug.',
  }),
  stepsEx({
    slug: 'worked-events-retention',
    title: 'Retention for an events table',
    prompt: 'Interviewer: "Our activity `events` table grows 50 GB a month and is 2 TB now. Product shows the last 90 days; compliance wants a year; one tenant is under a legal hold. Design retention." Predict each step.',
    steps: [
      { text: 'Classify by use: the app reads the last 90 days often; compliance reads anything up to a year, rarely.',
        question: 'How should the table be laid out?', options: ['Partitioned by month on created_at', 'One big table with an index on created_at', 'One table per tenant'], answer: 0 },
      { text: 'Monthly partitions make each lifecycle step a partition operation. Hot: the last 3 months in the database. Warm: months 4 to 12 exported to a cheaper queryable store.',
        question: 'What happens to a partition older than 12 months?', options: ['It is dropped, unless a legal hold overlaps it', 'It is deleted row by row', 'It stays forever in the database as cold storage'], answer: 0 },
      { text: 'Drop it after its warm export is verified, unless it overlaps the held tenant\'s hold interval.',
        question: 'The held tenant\'s rows sit in the same partitions as everyone else\'s. What do you do?', options: ['Copy that tenant\'s rows to a hold archive, then drop the partition', 'Keep every partition until the hold ends, even ones the hold does not cover', 'Ignore the hold for old data'], answer: 0 },
      { text: 'Copy the held tenant\'s rows to a separate hold archive (verified), then drop as normal, so one tenant\'s lawsuit does not keep 2 TB alive. The database stays at about 150 GB of hot data. Last: run a restore drill from the warm and hold archives, because an archive never restored is a guess.' },
    ],
    hints: ['Partition, tier by use, drop, and isolate the hold.'],
    explanation: 'Partitioning turns retention into cheap whole-partition operations, tiers match how often data is read, and a narrowly scoped hold archive keeps a single legal hold from blocking retention for everyone.',
    skills: ['data-lifecycle', 'partitioning'],
  }),
  fnEx({
    slug: 'partitions-to-drop',
    title: 'Which partitions can be dropped?',
    prompt: 'Export `partitionsToDrop(parts, now, days, holds)`. `parts` is `[{ name, start, end }]` in ms (`end` exclusive); the cutoff is `now - days * 86400000`. A partition may be dropped when `end <= cutoff` and no hold `{ from, to }` overlaps it (`from < end && to > start`). Return the names sorted by `start`.',
    fn: 'partitionsToDrop',
    cases: [
      [[{ name: 'p03', start: 60 * DAY, end: 90 * DAY }, { name: 'p01', start: 0, end: 30 * DAY }, { name: 'p02', start: 30 * DAY, end: 60 * DAY }, { name: 'p04', start: 90 * DAY, end: 120 * DAY }], 150 * DAY, 60, []],
      [[{ name: 'p03', start: 60 * DAY, end: 90 * DAY }, { name: 'p01', start: 0, end: 30 * DAY }, { name: 'p02', start: 30 * DAY, end: 60 * DAY }, { name: 'p04', start: 90 * DAY, end: 120 * DAY }], 150 * DAY, 60, [{ from: 45 * DAY, to: 50 * DAY }]],
      [[{ name: 'p01', start: 0, end: 30 * DAY }, { name: 'p02', start: 30 * DAY, end: 60 * DAY }], 150 * DAY, 60, [{ from: 30 * DAY, to: 31 * DAY }]],
      [[{ name: 'p01', start: 0, end: 30 * DAY }], 50 * DAY, 30, []],
    ].map((args) => ({ args, expect: dropRef(...args) })),
    starter: S('partitionsToDrop(parts, now, days, holds)'),
    solution: code`
      export function partitionsToDrop(parts, now, days, holds) {
        const cutoff = now - days * 86400000;
        return parts
          .filter((p) => p.end <= cutoff && !holds.some((h) => h.from < p.end && h.to > p.start))
          .sort((a, b) => a.start - b.start)
          .map((p) => p.name);
      }
    `,
    hints: ['A partition is old enough only when its end is past the cutoff.', 'Two intervals overlap when each starts before the other ends.'],
    explanation: 'Partition p03 ends exactly at the cutoff and may go, p04 still holds recent rows. A hold touching day 45 keeps p02 alive. A hold that starts exactly at p01\'s end does not overlap it, because the end is exclusive.',
    skills: ['data-lifecycle', 'partitioning'],
  }),
  fnEx({
    slug: 'lifecycle-actions',
    title: 'Tier or delete each record',
    prompt:
      "Export `lifecycleActions(records, rules, now)`. Records are `{ id, dataClass, createdAt, legalHold }`; `rules[dataClass]` is `{ warmAfterDays, coldAfterDays, deleteAfterDays }` (each may be `null`, meaning never). Age in days is `(now - createdAt) / 86400000`; a threshold applies when `age >= days`.\n\n" +
      "Return `{ [id]: action }`: `'delete'` if the delete threshold applies and there is no legal hold; otherwise `'cold'`, `'warm'` or `'keep'` by the highest tier threshold that applies. A record whose class has no rule is `'keep'` (never delete unclassified data).",
    fn: 'lifecycleActions',
    cases: [
      [[
        { id: 'a1', dataClass: 'audit-log', createdAt: ago(10), legalHold: false },
        { id: 'a2', dataClass: 'audit-log', createdAt: ago(400), legalHold: false },
        { id: 'a3', dataClass: 'audit-log', createdAt: ago(3000), legalHold: false },
        { id: 'a4', dataClass: 'audit-log', createdAt: ago(3000), legalHold: true },
        { id: 's1', dataClass: 'session', createdAt: ago(31), legalHold: false },
        { id: 's2', dataClass: 'session', createdAt: ago(31), legalHold: true },
        { id: 'i1', dataClass: 'invoice', createdAt: ago(90), legalHold: false },
        { id: 'x1', dataClass: 'mystery', createdAt: ago(9999), legalHold: false },
      ], RULES, NOW],
      [[
        { id: 'b1', dataClass: 'audit-log', createdAt: ago(1), legalHold: true },
        { id: 'b2', dataClass: 'session', createdAt: ago(29), legalHold: false },
        { id: 'b3', dataClass: 'invoice', createdAt: ago(5000), legalHold: false },
      ], RULES, NOW],
      [[{ id: 'z1', dataClass: 'x', createdAt: 0, legalHold: false }, { id: 'z2', dataClass: 'x', createdAt: 0, legalHold: true }], { x: { warmAfterDays: null, coldAfterDays: 0, deleteAfterDays: 0 } }, NOW],
    ].map((args) => ({ args, expect: lifecycleRef(...args) })),
    starter: S('lifecycleActions(records, rules, now)'),
    solution: code`
      export function lifecycleActions(records, rules, now) {
        const out = {};
        for (const r of records) {
          const rule = rules[r.dataClass];
          if (!rule) { out[r.id] = 'keep'; continue; }
          const age = (now - r.createdAt) / 86400000;
          const past = (days) => days !== null && age >= days;
          if (past(rule.deleteAfterDays) && !r.legalHold) out[r.id] = 'delete';
          else if (past(rule.coldAfterDays)) out[r.id] = 'cold';
          else if (past(rule.warmAfterDays)) out[r.id] = 'warm';
          else out[r.id] = 'keep';
        }
        return out;
      }
    `,
    hints: ['Check delete first, but only without a hold.', 'A held record still falls through to the tier checks.'],
    explanation: 'The held audit log past its delete threshold goes cold instead of being deleted, and the held session (a class with no tiers) is kept. Falling through to the tier rules is the subtle part: a hold blocks deletion, not tiering. Unclassified data is kept and should show up on a report, because silently deleting it is irreversible.',
    skills: ['data-lifecycle'],
  }),
  fnEx({
    slug: 'tier-cost',
    title: 'Monthly cost of a tiering plan',
    prompt: 'Export `tierCost(sizesGb, prices, retrievalsGb)`. `sizesGb` maps tier to stored GB, `prices[tier]` is `{ gbMonth, retrievalPerGb }`, and `retrievalsGb` maps tier to GB read back this month. `storage` is the sum of size times `gbMonth`; `retrieval` the sum of retrieved GB times `retrievalPerGb`. Return `{ storage, retrieval, total }`, each rounded to cents (`Math.round(x * 100) / 100`), with `total` computed from the unrounded parts.',
    fn: 'tierCost',
    cases: [
      [{ hot: 150, warm: 450, cold: 1400 }, { hot: { gbMonth: 0.25, retrievalPerGb: 0 }, warm: { gbMonth: 0.05, retrievalPerGb: 0.01 }, cold: { gbMonth: 0.004, retrievalPerGb: 0.03 } }, { cold: 200 }],
      [{ hot: 2000 }, { hot: { gbMonth: 0.25, retrievalPerGb: 0 } }, {}],
      [{ hot: 150, cold: 1850 }, { hot: { gbMonth: 0.25, retrievalPerGb: 0 }, cold: { gbMonth: 0.004, retrievalPerGb: 0.03 } }, { cold: 1850 }],
    ].map((args) => ({ args, expect: tierCostRef(...args) })),
    starter: S('tierCost(sizesGb, prices, retrievalsGb)'),
    solution: code`
      export function tierCost(sizesGb, prices, retrievalsGb) {
        let storage = 0;
        let retrieval = 0;
        for (const tier of Object.keys(sizesGb)) storage += sizesGb[tier] * prices[tier].gbMonth;
        for (const tier of Object.keys(retrievalsGb)) retrieval += retrievalsGb[tier] * prices[tier].retrievalPerGb;
        const cents = (x) => Math.round(x * 100) / 100;
        return { storage: cents(storage), retrieval: cents(retrieval), total: cents(storage + retrieval) };
      }
    `,
    hints: ['Loop over the tiers each map actually has.', "Storage sums `sizesGb[tier] * prices[tier].gbMonth` over the tiers in `sizesGb`; retrieval sums `retrievalsGb[tier] * prices[tier].retrievalPerGb` over the tiers in `retrievalsGb`."],
    explanation: 'The same 2 TB costs $500 a month all hot and about $66 tiered ($71.60 with a 200 GB restore from cold). But restoring the entire cold tier in one month adds $55 of retrieval fees: cold storage is cheap to keep and expensive to read, so put data there only if you rarely need it back. These prices are illustrative, not any provider\'s list price.',
    skills: ['data-lifecycle', 'cost-modeling'],
  }),
  codeEx({
    slug: 'archive-batch',
    title: 'One archival batch on real SQLite',
    prompt:
      'Export `archiveBatch(db, cutoff, batchSize)`. `db` is a real `node:sqlite` database with `events(id, created_at, payload)` and an identical `archive_events` table. In **one transaction**:\n\n' +
      '1. Select up to `batchSize` ids from `events` with `created_at < cutoff`, ordered by id.\n' +
      '2. Copy those rows into `archive_events` with `INSERT OR IGNORE` (so a row already archived by an earlier interrupted run is not an error or a duplicate).\n' +
      '3. Delete them from `events`.\n\n' +
      'Pass every value as a `?` parameter. On error, `ROLLBACK` and rethrow. Return the number of rows moved (0 when nothing is left).',
    starter: S('archiveBatch(db, cutoff, batchSize)'),
    solution: code`
      export function archiveBatch(db, cutoff, batchSize) {
        db.exec('BEGIN');
        try {
          const ids = db.prepare('SELECT id FROM events WHERE created_at < ? ORDER BY id LIMIT ?').all(cutoff, batchSize).map((r) => r.id);
          if (ids.length) {
            const marks = ids.map(() => '?').join(', ');
            db.prepare('INSERT OR IGNORE INTO archive_events (id, created_at, payload) SELECT id, created_at, payload FROM events WHERE id IN (' + marks + ')').run(...ids);
            db.prepare('DELETE FROM events WHERE id IN (' + marks + ')').run(...ids);
          }
          db.exec('COMMIT');
          return ids.length;
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }
    `,
    tests: [
      t('moves old rows in batches', `${withSchema(ARCH_SQL)} ${has('archiveBatch')}
        db.exec(${JSON.stringify(SEED7)});
        assert.deepStrictEqual([mod.archiveBatch(db, 800, 3), mod.archiveBatch(db, 800, 3), mod.archiveBatch(db, 800, 3), mod.archiveBatch(db, 800, 3)], [3, 3, 1, 0]);
        assert.deepStrictEqual(plain(db.prepare('SELECT id FROM events ORDER BY id').all()), [{ id: 8 }, { id: 9 }]);
        assert.deepStrictEqual(plain(db.prepare('SELECT * FROM archive_events ORDER BY id').all()).map((r) => r.payload).join(''), 'abcdefg');`),
      t('oldest first, and the cutoff is exclusive', `${withSchema(ARCH_SQL)} ${has('archiveBatch')}
        db.exec(${JSON.stringify(SEED7)});
        assert.equal(mod.archiveBatch(db, 300, 10), 2);
        assert.deepStrictEqual(plain(db.prepare('SELECT id FROM archive_events ORDER BY id').all()), [{ id: 1 }, { id: 2 }]);`),
      t('a row already archived is not duplicated', `${withSchema(ARCH_SQL)} ${has('archiveBatch')}
        db.exec(${JSON.stringify(SEED7)});
        db.exec("INSERT INTO archive_events VALUES (1, 100, 'a')");
        assert.equal(mod.archiveBatch(db, 250, 10), 2);
        ${USABLE}
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM archive_events').get().n, 2);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events WHERE created_at < 250').get().n, 0);`),
    ],
    hints: ['Collect the ids first, then reuse them for both statements.', 'Build `?, ?, ?` placeholders from the id count.', 'Commit even when there is nothing to move.'],
    explanation: 'Copy and delete in the same transaction means a crash leaves either the whole batch moved or none of it, and `INSERT OR IGNORE` makes the copy safe to repeat if an older, non-transactional job left partial copies behind. Small batches keep each transaction short, so live traffic on the table is not blocked.',
    skills: ['data-lifecycle', 'sql-transactions'],
    reviewOf: ref(M, 'retention-archival', 'run-archival'),
  }),
  outputEx({
    slug: 'output-lifecycle-table',
    title: 'Tiers by age',
    code: code`
      const rule = { warm: 30, cold: 365, del: 2555 };
      const action = (age, hold) => {
        if (age >= rule.del && !hold) return 'delete';
        if (age >= rule.cold) return 'cold';
        if (age >= rule.warm) return 'warm';
        return 'keep';
      };
      for (const [age, hold] of [[10, false], [30, false], [400, false], [3000, false], [3000, true]]) {
        console.log(age, hold ? 'hold' : '-', action(age, hold));
      }`,
    hints: ['Thresholds apply at `age >= days`.'],
    explanation: 'Day 30 is already warm because the comparison is inclusive. The two 3,000-day records differ only by the hold: one is deleted, the other goes cold and stays.',
  }),
  parsonsEx({
    slug: 'parsons-partitions',
    title: 'Partitions past retention',
    prompt: 'Arrange the lines into `partitionsToDrop(parts, now, days, holds)`.',
    lines: [
      'function partitionsToDrop(parts, now, days, holds) {',
      '  const cutoff = now - days * 86400000;',
      '  const old = parts.filter((p) => p.end <= cutoff);',
      '  const free = old.filter((p) => !holds.some((h) => h.from < p.end && h.to > p.start));',
      '  const ordered = free.sort((a, b) => a.start - b.start);',
      '  return ordered.map((p) => p.name);',
      '}',
    ],
    distractors: ['  const old = parts.filter((p) => p.start <= cutoff);'],
    hints: ['A partition is old only when its newest row is.'],
    explanation: 'Cutoff, then old-enough partitions, then those without an overlapping hold, then order and names. The distractor tests the partition\'s start, which would drop a partition that still contains rows inside the retention period.',
    skills: ['data-lifecycle'],
  }),
  spotEx({
    slug: 'spot-hold-ignored',
    title: 'Held records deleted',
    prompt: 'Every record under legal hold is scheduled for `delete`, even a 10-day-old audit log whose retention is 7 years, and legal finds out. Click the buggy line.',
    code: code`
      function action(record, rule, now) {
        const age = (now - record.createdAt) / 86400000;
        const old = (days) => days !== null && age >= days;
        if (old(rule.deleteAfterDays) || record.legalHold) return 'delete';
        if (old(rule.coldAfterDays)) return 'cold';
        if (old(rule.warmAfterDays)) return 'warm';
        return 'keep';
      }`,
    bugLines: [4],
    hints: ['How should a hold combine with the age check?'],
    explanation: 'Line 4 turns the hold into a reason to delete: `|| record.legalHold` schedules every held record for deletion, even one created yesterday. A hold must block deletion, so the condition is `old(rule.deleteAfterDays) && !record.legalHold`, and held records fall through to the tier checks.',
    skills: ['debugging', 'data-lifecycle'],
  }),
  matchEx({
    slug: 'match-tiers',
    title: 'Storage tiers',
    prompt: 'Match each tier with its typical trade-off.',
    pairs: [
      ['Hot (primary database)', 'Fast queries, most expensive per GB'],
      ['Warm (cheaper queryable store)', 'Slower queries, much cheaper'],
      ['Cold (archive storage)', 'Very cheap to keep, slow and costly to read'],
      ['Partition drop', 'Near-free deletion of a whole period'],
    ],
    hints: ['Cost per GB falls as access gets slower.'],
    explanation: 'Each tier trades access speed for storage cost, and cold storage adds retrieval fees. Partition drops are the deletion mechanism that keeps the hot tier small.',
  }),
  fillEx({
    slug: 'fill-archive-sql',
    title: 'The archival batch',
    prompt: 'Complete the archival batch so it is safe to repeat and atomic.',
    template: "db.exec('___');\ndb.prepare('INSERT OR ___ INTO archive_events SELECT * FROM events WHERE id IN (?, ?)').run(1, 2);\ndb.prepare('___ FROM events WHERE id IN (?, ?)').run(1, 2);\ndb.exec('COMMIT');",
    blanks: [['BEGIN', 'BEGIN TRANSACTION'], ['IGNORE'], ['DELETE']],
    hints: ['Open a transaction, tolerate already-archived rows, then remove the originals.'],
    explanation: 'The transaction makes copy-and-delete atomic, `OR IGNORE` makes a repeated copy harmless, and the delete removes the originals only together with the copy.',
  }),
  codeEx({
    slug: 'run-archival',
    title: 'Challenge: crash-safe archival with progress',
    difficulty: 3,
    prompt:
      'Export `runArchival(db, options)` where `options` is `{ cutoff, batchSize, crash }`. The database has `events` and `archive_events` as in `archiveBatch`.\n\n' +
      '1. `CREATE TABLE IF NOT EXISTS archive_progress(cutoff INTEGER PRIMARY KEY, moved INTEGER NOT NULL, done INTEGER NOT NULL)` and `INSERT OR IGNORE` a row `(cutoff, 0, 0)`.\n' +
      '2. If that row already has `done = 1`, return `{ moved, batches: 0, done: true }` without touching anything.\n' +
      '3. Otherwise loop. Each batch is **one transaction**: select up to `batchSize` ids with `created_at < cutoff` (by id); if there are none, set `done = 1` and return `{ moved, batches, done: true }`; else `INSERT OR IGNORE` them into the archive, delete them from `events`, and add the count to `moved` in `archive_progress`, then commit.\n' +
      '4. Crash simulation (tests only), counting `batches` committed **in this call**: with `crash: { afterBatches: n, phase: \'between\' }`, throw `Error(\'simulated crash\')` right after the n-th commit. With `phase: \'mid\'`, when `n` batches have been committed, the next batch throws `Error(\'simulated crash\')` after its INSERT and before its DELETE, and must be rolled back.\n\n' +
      '`moved` in the result is the value stored in `archive_progress`; `batches` counts this call\'s committed batches.',
    starter: S('runArchival(db, options)'),
    solution: code`
      export function runArchival(db, options) {
        const { cutoff, batchSize, crash } = options;
        db.exec('CREATE TABLE IF NOT EXISTS archive_progress(cutoff INTEGER PRIMARY KEY, moved INTEGER NOT NULL, done INTEGER NOT NULL)');
        db.prepare('INSERT OR IGNORE INTO archive_progress(cutoff, moved, done) VALUES (?, 0, 0)').run(cutoff);
        const progress = () => db.prepare('SELECT moved, done FROM archive_progress WHERE cutoff = ?').get(cutoff);
        if (progress().done === 1) return { moved: progress().moved, batches: 0, done: true };
        let batches = 0;
        while (true) {
          db.exec('BEGIN');
          try {
            const ids = db.prepare('SELECT id FROM events WHERE created_at < ? ORDER BY id LIMIT ?').all(cutoff, batchSize).map((r) => r.id);
            if (!ids.length) {
              db.prepare('UPDATE archive_progress SET done = 1 WHERE cutoff = ?').run(cutoff);
              db.exec('COMMIT');
              return { moved: progress().moved, batches, done: true };
            }
            const marks = ids.map(() => '?').join(', ');
            db.prepare('INSERT OR IGNORE INTO archive_events (id, created_at, payload) SELECT id, created_at, payload FROM events WHERE id IN (' + marks + ')').run(...ids);
            if (crash && crash.phase === 'mid' && batches === crash.afterBatches) throw new Error('simulated crash');
            db.prepare('DELETE FROM events WHERE id IN (' + marks + ')').run(...ids);
            db.prepare('UPDATE archive_progress SET moved = moved + ? WHERE cutoff = ?').run(ids.length, cutoff);
            db.exec('COMMIT');
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
          batches++;
          if (crash && crash.phase === 'between' && batches === crash.afterBatches) throw new Error('simulated crash');
        }
      }
    `,
    tests: [
      t('a clean run', `${withSchema(ARCH_SQL)} ${has('runArchival')}
        db.exec(${JSON.stringify(SEED7)});
        assert.deepStrictEqual(mod.runArchival(db, { cutoff: 800, batchSize: 3 }), { moved: 7, batches: 3, done: true });
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events').get().n, 2);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM archive_events').get().n, 7);
        assert.deepStrictEqual(mod.runArchival(db, { cutoff: 800, batchSize: 3 }), { moved: 7, batches: 0, done: true }, 'a finished run is a no-op');`),
      t('a crash in the middle of a batch rolls that batch back and resumes', `${withSchema(ARCH_SQL)} ${has('runArchival')}
        db.exec(${JSON.stringify(SEED7)});
        assert.throws(() => mod.runArchival(db, { cutoff: 800, batchSize: 3, crash: { afterBatches: 1, phase: 'mid' } }), /simulated crash/);
        ${USABLE}
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM archive_events').get().n, 3, 'only the committed batch is archived');
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events').get().n, 6);
        assert.equal(db.prepare('SELECT moved FROM archive_progress WHERE cutoff = 800').get().moved, 3);
        assert.deepStrictEqual(mod.runArchival(db, { cutoff: 800, batchSize: 3 }), { moved: 7, batches: 2, done: true });
        const clean = new DatabaseSync(':memory:');
        clean.exec(${JSON.stringify(ARCH_SQL)});
        clean.exec(${JSON.stringify(SEED7)});
        mod.runArchival(clean, { cutoff: 800, batchSize: 3 });
        assert.deepStrictEqual(plain(db.prepare('SELECT * FROM archive_events ORDER BY id').all()), plain(clean.prepare('SELECT * FROM archive_events ORDER BY id').all()));
        assert.deepStrictEqual(plain(db.prepare('SELECT * FROM events ORDER BY id').all()), plain(clean.prepare('SELECT * FROM events ORDER BY id').all()));`),
      t('a crash between batches keeps committed progress', `${withSchema(ARCH_SQL)} ${has('runArchival')}
        db.exec(${JSON.stringify(SEED7)});
        assert.throws(() => mod.runArchival(db, { cutoff: 800, batchSize: 3, crash: { afterBatches: 2, phase: 'between' } }), /simulated crash/);
        assert.equal(db.prepare('SELECT moved FROM archive_progress WHERE cutoff = 800').get().moved, 6);
        assert.deepStrictEqual(mod.runArchival(db, { cutoff: 800, batchSize: 3 }), { moved: 7, batches: 1, done: true });
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM archive_events').get().n, 7);`),
      t('a crash before anything is committed', `${withSchema(ARCH_SQL)} ${has('runArchival')}
        db.exec(${JSON.stringify(SEED7)});
        assert.throws(() => mod.runArchival(db, { cutoff: 800, batchSize: 10, crash: { afterBatches: 0, phase: 'mid' } }), /simulated crash/);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM archive_events').get().n, 0);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events').get().n, 9);
        assert.deepStrictEqual(mod.runArchival(db, { cutoff: 800, batchSize: 10 }), { moved: 7, batches: 1, done: true });`),
    ],
    hints: ['Keep the progress update inside the same transaction as the batch.', 'Check for the mid-batch crash between the INSERT and the DELETE.', 'A finished run must return immediately on the next call.'],
    explanation: 'Because the archive copy, the delete and the progress counter commit together, every crash leaves a state where the counter matches what was actually moved, and a re-run converges on exactly the same end state as a clean run. That property, "same end state no matter where it crashed", is what to claim (and test) for any background data job.',
    skills: ['data-lifecycle', 'sql-transactions'],
  }),
]);

// ---------- Lesson 2: erasure ----------

const erasure = lesson('erasure', 'Erasure requests across systems', `
## "Delete my account" touches every system

A privacy-law erasure request (for example under GDPR) obliges you to remove one person's data from **every** system within a deadline, typically about a month. Course 31 offboarded a whole tenant from one database; this lesson erases one subject across many systems:

- **Primary database and search index**: delete.
- **Replicas**: follow the primary automatically, but verify.
- **Caches**: evict, or they will serve (and re-populate) old data.
- **Warehouse and logs**: anonymize rows, because rewriting history piecemeal is expensive and aggregates still have value.
- **Vendors** (email, CRM, support): send a deletion request through their API and record the response.
- **Backups and event stores**: these are immutable. You cannot edit last week's backup. The usual answer is **crypto-shredding**: encrypt each person's data with a per-person key, and erase the person by destroying the key, which makes every copy, in every backup, unreadable.
- **Legal retention** beats erasure where a law requires the record (invoices for tax): retain it, minimized, and say why.

A **deletion ledger** records each system's status, so the deadline can be tracked and proven.

### Worked example: crypto-shredding with AES-256-GCM

\`\`\`js
import { createCipheriv, createDecipheriv } from 'node:crypto';
const keys = new Map([['u1', Buffer.alloc(32, 1)]]);      // per-user 256-bit keys (test values)
const iv = Buffer.alloc(12, 7);                            // FIXED IV: test-only determinism
const c = createCipheriv('aes-256-gcm', keys.get('u1'), iv);
const data = Buffer.concat([c.update('ana@example.com', 'utf8'), c.final()]);
const blob = { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
keys.delete('u1');                                         // "forget" u1: every copy of blob is now noise
\`\`\`

Line by line: the key is per user, GCM produces ciphertext plus an authentication **tag**, and the stored blob carries the IV, tag and data as base64. Deleting the key is the erasure. On decrypt, GCM checks the tag, so a tampered blob throws, which your code turns into \`null\`. **Never reuse an IV with the same key in production**: GCM with a repeated IV leaks plaintext relationships and allows forgeries. Real code uses \`randomBytes(12)\` per message; the fixed IVs here exist only so tests are deterministic. Course 59 builds envelope encryption (keys wrapped by a key-encryption key) on top of this and cites it here.

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "A user asks to be deleted. Walk me through it." | Every system, the right action per system, a ledger and a deadline |
| "What about backups?" | Crypto-shredding, or backup expiry within the deadline |

### Common mistakes

- Deleting from the primary and forgetting caches, search, the warehouse and vendors.
- Promising to edit backups.
- Hashing an email and calling it anonymized.
- Deleting invoices that tax law requires you to keep.
`, [
  quiz({
    slug: 'quiz-shred-backups',
    prompt: 'A user requests erasure. Their data is in 35 days of nightly backups that cannot be modified. What lets you meet a 30-day deadline?',
    options: [
      'Crypto-shredding: their data was encrypted with a per-user key, and you delete the key',
      'Restore each backup, delete the user, and take a new backup',
      'Wait for the backups to expire on day 35',
      'Exclude backups, because backups are exempt from erasure',
    ],
    answer: 0,
    hints: ['Which option finishes before day 30 without editing backups?'],
    explanation: 'Destroying the per-user key makes every encrypted copy unreadable at once, including backups. Rewriting backups is slow and risky, waiting for expiry misses the deadline here, and backups are not automatically exempt.',
    skills: ['data-lifecycle', 'privacy-engineering'],
  }),
  flashcard({
    slug: 'card-anonymize-vs-delete',
    front: 'When do you anonymize instead of delete, and what does "anonymous" require?',
    back: 'Anonymize where rows feed aggregates you still need (warehouse, analytics, logs). Anonymous means the person can no longer be identified by any reasonable means; a hash or token of their email is only **pseudonymous**.',
    explanation: 'Overclaiming anonymity is a classic compliance finding. Remove or generalize identifying fields, not just rename them.',
  }),
  stepsEx({
    slug: 'worked-erase-user',
    title: 'Erase user u-42 everywhere',
    prompt: 'User u-42 asks to be deleted. Your data map lists: users-db, a replica, the search index, a session cache, the warehouse, app logs, nightly backups, an event store, invoices, and an email vendor. Predict each step.',
    steps: [
      { text: 'Start from the data map, not from memory. Every system that holds u-42 gets a row in a deletion ledger with a status and the deadline (request date + 30 days).',
        question: 'What happens to the invoices?', options: ['Retained for the legal period, with the reason recorded', 'Deleted with everything else, including the paid invoices', 'Anonymized'], answer: 0 },
      { text: 'Invoices are kept because tax law requires them (minimized to what the law needs). The primary and search index are deleted; the replica follows the primary; the session cache is evicted.',
        question: 'What about the warehouse and the logs?', options: ['Anonymize the rows (remove identifying fields)', 'Delete every report that ever counted u-42, then rebuild them', 'Leave them'], answer: 0 },
      { text: 'Anonymize: aggregates stay correct while the person disappears. The email vendor gets an API deletion request whose response is logged.',
        question: 'And the backups and the event store?', options: ['Shred u-42\'s key so every copy becomes unreadable', 'Rewrite each backup', 'Nothing can be done, because backups are immutable'], answer: 0 },
      { text: 'Shred the per-user key. Then track the ledger: retries with backoff for systems that fail, an alert before the deadline, and a final record that each system was handled and how. That record is your proof of erasure.' },
    ],
    hints: ['Data map, action per system, then the ledger.'],
    explanation: 'Each system gets the action its nature allows: delete, follow, evict, anonymize, request, shred or retain. The ledger is what turns a best effort into a deadline you can prove you met.',
    skills: ['data-lifecycle', 'privacy-engineering'],
  }),
  fnEx({
    slug: 'erasure-plan',
    title: 'Plan an erasure across systems',
    prompt:
      "Export `erasurePlan(dataMap, subject)`. Each entry is `{ system, kind, subjects, retainReason? }` where `subjects` is `'*'` (holds everyone) or a list of ids. Skip systems that do not hold the subject. For the rest, the action is:\n\n" +
      "- `'retain'` with `reason: retainReason` when `retainReason` is set (legal retention wins);\n" +
      "- `'shred'` for `backup` and `event-store`; `'anonymize'` for `warehouse` and `logs`; `'follows-primary'` for `replica`; `'evict'` for `cache`; `'vendor-request'` for `vendor`;\n" +
      "- `'delete'` for anything else (primary, search).\n\n" +
      'Return `[{ system, action }]` (plus `reason` for retained systems), sorted by system.',
    fn: 'erasurePlan',
    cases: [[DATA_MAP, 'u-42'], [DATA_MAP, 'u-7'], [DATA_MAP, 'u-1']].map((args) => ({ args, expect: planRef(...args) })),
    starter: S('erasurePlan(dataMap, subject)'),
    solution: code`
      const ACTIONS = { backup: 'shred', 'event-store': 'shred', warehouse: 'anonymize', logs: 'anonymize', replica: 'follows-primary', cache: 'evict', vendor: 'vendor-request' };

      export function erasurePlan(dataMap, subject) {
        const out = [];
        for (const e of dataMap) {
          if (e.subjects !== '*' && !e.subjects.includes(subject)) continue;
          if (e.retainReason) out.push({ system: e.system, action: 'retain', reason: e.retainReason });
          else out.push({ system: e.system, action: ACTIONS[e.kind] ?? 'delete' });
        }
        return out.sort((a, b) => (a.system < b.system ? -1 : 1));
      }
    `,
    hints: ['A lookup table by kind keeps this short.', 'Check legal retention before the kind.'],
    explanation: 'One subject touches ten systems with six different actions. Encoding the action per kind makes the plan reviewable and keeps a new system from silently getting the wrong treatment; retention is checked first because a legal duty overrides the default.',
    skills: ['data-lifecycle', 'privacy-engineering'],
  }),
  codeEx({
    slug: 'create-shredder',
    title: 'Crypto-shredding with AES-256-GCM',
    prompt:
      'Export `createShredder(keys)`. `keys` maps a user id to a 32-byte `Buffer` key; copy them into your own `Map`. Use `node:crypto` (`createCipheriv` / `createDecipheriv` with `\'aes-256-gcm\'`). Return an object with:\n\n' +
      '- `encryptFor(userId, plaintext, iv)`: `iv` is a 12-byte `Buffer`. Return `{ iv, tag, data }`, **all base64 strings** (the IV, the 16-byte GCM auth tag, and the ciphertext). Return `null` if the user has no key.\n' +
      '- `decryptFor(userId, blob)`: return the plaintext string, or `null` if the user has no key **or** decryption fails (a tampered blob or the wrong key makes GCM throw; catch it).\n' +
      '- `forget(userId)`: delete the key; return `true` if it existed, else `false`.\n\n' +
      '**IV reuse is test-only.** Tests pass a fixed IV such as `Buffer.alloc(12, 7)` so results are deterministic. In production, generate a fresh random 12-byte IV per message: reusing an IV with the same GCM key breaks its security.',
    starter: "import { createCipheriv, createDecipheriv } from 'node:crypto';\n\n" + S('createShredder(keys)'),
    solution: code`
      import { createCipheriv, createDecipheriv } from 'node:crypto';

      export function createShredder(keys) {
        const store = new Map(Object.entries(keys));
        return {
          encryptFor(userId, plaintext, iv) {
            const key = store.get(userId);
            if (!key) return null;
            const cipher = createCipheriv('aes-256-gcm', key, iv);
            const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
            return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
          },
          decryptFor(userId, blob) {
            const key = store.get(userId);
            if (!key) return null;
            try {
              const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(blob.iv, 'base64'));
              decipher.setAuthTag(Buffer.from(blob.tag, 'base64'));
              const out = Buffer.concat([decipher.update(Buffer.from(blob.data, 'base64')), decipher.final()]);
              return out.toString('utf8');
            } catch {
              return null;
            }
          },
          forget(userId) {
            return store.delete(userId);
          },
        };
      }
    `,
    tests: [
      t('round trip with the blob contract', `${has('createShredder')}
        const s = mod.createShredder({ u1: Buffer.alloc(32, 1), u2: Buffer.alloc(32, 2) });
        const iv = Buffer.alloc(12, 7);
        const blob = s.encryptFor('u1', 'ana@example.com', iv);
        assert.deepStrictEqual(Object.keys(blob).sort(), ['data', 'iv', 'tag']);
        assert.equal(Buffer.from(blob.iv, 'base64').length, 12);
        assert.equal(Buffer.from(blob.tag, 'base64').length, 16);
        assert.notEqual(blob.data, Buffer.from('ana@example.com').toString('base64'), 'data must be ciphertext');
        assert.equal(s.decryptFor('u1', blob), 'ana@example.com');`),
      t('different keys give different ciphertext, and the wrong key fails', `${has('createShredder')}
        const s = mod.createShredder({ u1: Buffer.alloc(32, 1), u2: Buffer.alloc(32, 2) });
        const iv = Buffer.alloc(12, 7);
        const a = s.encryptFor('u1', 'same text', iv);
        const b = s.encryptFor('u2', 'same text', iv);
        assert.notEqual(a.data, b.data);
        assert.equal(s.decryptFor('u2', b), 'same text');
        assert.equal(s.decryptFor('u2', a), null);
        assert.equal(s.encryptFor('nobody', 'x', iv), null);
        assert.equal(s.decryptFor('nobody', a), null);`),
      t("forget makes one user's data unreadable",`${has('createShredder')}
        const s = mod.createShredder({ u1: Buffer.alloc(32, 1), u2: Buffer.alloc(32, 2) });
        const iv = Buffer.alloc(12, 3);
        const a = s.encryptFor('u1', 'ana@example.com', iv);
        const b = s.encryptFor('u2', 'bo@example.com', iv);
        assert.equal(s.forget('u1'), true);
        assert.equal(s.decryptFor('u1', a), null);
        assert.equal(s.encryptFor('u1', 'again', iv), null);
        assert.equal(s.decryptFor('u2', b), 'bo@example.com');
        assert.equal(s.forget('u1'), false);`),
      t('tampering with data or tag returns null', `${has('createShredder')}
        const s = mod.createShredder({ u1: Buffer.alloc(32, 9) });
        const blob = s.encryptFor('u1', 'invoice #1001: 250 EUR', Buffer.alloc(12, 5));
        assert.equal(s.decryptFor('u1', blob), 'invoice #1001: 250 EUR');
        const data = Buffer.from(blob.data, 'base64'); data[0] ^= 1;
        assert.equal(s.decryptFor('u1', { ...blob, data: data.toString('base64') }), null);
        const tag = Buffer.from(blob.tag, 'base64'); tag[3] ^= 0x80;
        assert.equal(s.decryptFor('u1', { ...blob, tag: tag.toString('base64') }), null);`),
    ],
    hints: ['Encrypt: `update` + `final`, then `getAuthTag()` after `final`.', 'Decrypt: `setAuthTag` before `final`; `final` throws when authentication fails.', 'Wrap the decrypt in try/catch and return null on any error.'],
    explanation: 'Forgetting a key is an erasure that reaches every copy at once, including backups and event stores you cannot rewrite. GCM\'s tag means tampering is detected rather than producing garbage, and catching that error keeps one bad blob from crashing a request. The tests check behavior (round trip, inequality, null after forget or tamper), never exact ciphertext bytes.',
    skills: ['privacy-engineering', 'data-lifecycle'],
  }),
  fnEx({
    slug: 'overdue-systems',
    title: 'Track the erasure deadline',
    prompt: "Export `overdueSystems(ledger, now, slaMs)`. `ledger` is `{ requestedAt, systems: [{ system, status }] }` with status `'pending'`, `'done'` or `'failed'`. The deadline is `requestedAt + slaMs`. Return `{ deadline, msLeft: deadline - now, overdue, complete }`: `overdue` lists (in ledger order) the systems not `'done'`, but only when `now > deadline` (otherwise `[]`); `complete` is true when every system is done.",
    fn: 'overdueSystems',
    cases: [
      [{ requestedAt: 0, systems: [{ system: 'users-db', status: 'done' }, { system: 'warehouse', status: 'pending' }, { system: 'email-vendor', status: 'failed' }] }, 31 * DAY, 30 * DAY],
      [{ requestedAt: 0, systems: [{ system: 'users-db', status: 'done' }, { system: 'warehouse', status: 'pending' }] }, 10 * DAY, 30 * DAY],
      [{ requestedAt: 5 * DAY, systems: [{ system: 'users-db', status: 'done' }] }, 40 * DAY, 30 * DAY],
      [{ requestedAt: 0, systems: [{ system: 'a', status: 'pending' }] }, 30 * DAY, 30 * DAY],
    ].map((args) => ({ args, expect: overdueRef(...args) })),
    starter: S('overdueSystems(ledger, now, slaMs)'),
    solution: code`
      export function overdueSystems(ledger, now, slaMs) {
        const deadline = ledger.requestedAt + slaMs;
        const notDone = ledger.systems.filter((s) => s.status !== 'done').map((s) => s.system);
        return { deadline, msLeft: deadline - now, overdue: now > deadline ? notDone : [], complete: notDone.length === 0 };
      }
    `,
    hints: ['Exactly at the deadline is not overdue yet.', "`deadline = requestedAt + slaMs`. A system is overdue only when `now > deadline` and its status is not `'done'`; `complete` is true when every system is done."],
    explanation: 'The ledger answers the two questions a privacy team asks: how long is left, and which systems are blocking. A failed vendor request counts as not done, so it shows up as overdue instead of disappearing.',
    skills: ['data-lifecycle', 'observability'],
    reviewOf: ref(M, 'erasure', 'erasure-orchestrator'),
  }),
  fnEx({
    slug: 'backup-expiry',
    title: 'When the last backup copy disappears',
    prompt: 'Export `backupExpiry(backups, erasedAt, retentionDays)`. A backup `{ id, takenAt }` taken before the erasure (`takenAt < erasedAt`) still contains the subject until it expires at `takenAt + retentionDays * 86400000`. Return `{ containing: [ids in input order], allGoneAt }` where `allGoneAt` is the latest expiry among them, or `null` if none contain the subject.',
    fn: 'backupExpiry',
    cases: [
      [[{ id: 'b1', takenAt: 0 }, { id: 'b2', takenAt: 1 * DAY }, { id: 'b3', takenAt: 2 * DAY }, { id: 'b4', takenAt: 3 * DAY }], 2.5 * DAY, 35],
      [[{ id: 'b1', takenAt: 10 * DAY }], 5 * DAY, 35],
      [[], 5 * DAY, 35],
    ].map((args) => ({ args, expect: backupExpiryRef(...args) })),
    starter: S('backupExpiry(backups, erasedAt, retentionDays)'),
    solution: code`
      export function backupExpiry(backups, erasedAt, retentionDays) {
        const containing = backups.filter((b) => b.takenAt < erasedAt);
        return {
          containing: containing.map((b) => b.id),
          allGoneAt: containing.length ? Math.max(...containing.map((b) => b.takenAt + retentionDays * 86400000)) : null,
        };
      }
    `,
    hints: ['Only backups taken before the erasure contain the subject.'],
    explanation: 'With 35-day retention, the last backup holding the user disappears about 37 days after the first one was taken, past a 30-day deadline. That gap is the case for crypto-shredding; the alternative is shortening backup retention, which costs you recovery options.',
    skills: ['data-lifecycle', 'disaster-recovery'],
  }),
  outputEx({
    slug: 'output-shred',
    title: 'Forgetting a key',
    code: code`
      import { createCipheriv, createDecipheriv } from 'node:crypto';
      const keys = new Map([['u1', Buffer.alloc(32, 1)], ['u2', Buffer.alloc(32, 2)]]);
      const iv = Buffer.alloc(12, 7); // fixed IV: test-only determinism, never in production
      function enc(user, text) {
        const c = createCipheriv('aes-256-gcm', keys.get(user), iv);
        const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
        return { tag: c.getAuthTag(), data };
      }
      function dec(user, blob) {
        const key = keys.get(user);
        if (!key) return null;
        try {
          const d = createDecipheriv('aes-256-gcm', key, iv);
          d.setAuthTag(blob.tag);
          return Buffer.concat([d.update(blob.data), d.final()]).toString('utf8');
        } catch {
          return 'auth failed';
        }
      }
      const a = enc('u1', 'ana@example.com');
      const b = enc('u2', 'bo@example.com');
      console.log(dec('u1', a));
      console.log(dec('u2', a));
      keys.delete('u1');
      console.log(dec('u1', a), dec('u2', b));`,
    hints: ['Decrypting with the wrong key fails the GCM tag check.'],
    explanation: 'u1 decrypts its own blob; u2\'s key fails authentication on u1\'s blob; after the key is deleted, u1\'s data cannot be read at all, while u2 is unaffected. The printed output contains no ciphertext, only behavior, which is what matters for shredding.',
  }),
  parsonsEx({
    slug: 'parsons-decrypt',
    title: 'A safe decrypt',
    prompt: 'Arrange the lines into `decryptFor(key, blob)` that returns the plaintext, or `null` when authentication fails (assume `createDecipheriv` is imported).',
    lines: [
      'function decryptFor(key, blob) {',
      '  try {',
      "    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(blob.iv, 'base64'));",
      "    decipher.setAuthTag(Buffer.from(blob.tag, 'base64'));",
      "    const out = Buffer.concat([decipher.update(Buffer.from(blob.data, 'base64')), decipher.final()]);",
      "    return out.toString('utf8');",
      '  } catch {',
      '    return null;',
      '  }',
      '}',
    ],
    distractors: ["    return decipher.update(blob.data, 'base64', 'utf8');"],
    hints: ['The tag must be set before `final()` checks it.'],
    explanation: 'Build the decipher with the stored IV, set the tag, then update and `final`, which verifies the tag. The distractor never calls `final`, so it returns unauthenticated plaintext and never notices tampering.',
    skills: ['privacy-engineering'],
  }),
  spotEx({
    slug: 'spot-delete-backups',
    title: 'The erasure job fails every night',
    prompt: 'The erasure job schedules `delete` for the nightly backups and the event store. Both are immutable, so the job fails on them every night and the requests go overdue. Click the buggy line.',
    code: code`
      function actionFor(entry) {
        if (entry.retainReason) return 'retain';
        if (entry.kind === 'backup' || entry.kind === 'event-store') return 'delete';
        if (entry.kind === 'warehouse' || entry.kind === 'logs') return 'anonymize';
        if (entry.kind === 'cache') return 'evict';
        return 'delete';
      }`,
    bugLines: [3],
    hints: ['What can you do to data you are not allowed to rewrite?'],
    explanation: 'Line 3 sends immutable stores to deletion. They must be `shred`: destroy the subject\'s key so their encrypted copies become unreadable without modifying the backups or the event log.',
    skills: ['debugging', 'data-lifecycle'],
  }),
  matchEx({
    slug: 'match-erasure-actions',
    title: 'System to erasure action',
    prompt: 'Match each system with its erasure action.',
    pairs: [
      ['Primary database', 'Delete the rows'],
      ['Nightly backups', 'Shred the subject\'s key'],
      ['Analytics warehouse', 'Anonymize the rows'],
      ['Invoices', 'Retain for the legal period'],
      ['Session cache', 'Evict the keys'],
      ['Email vendor', 'Send a deletion request'],
    ],
    hints: ['Immutable, aggregate, legal, ephemeral, external.'],
    explanation: 'Each system gets the strongest action its nature allows. Retention for legal reasons is a valid outcome, but it must be recorded with the reason.',
  }),
  fillEx({
    slug: 'fill-gcm',
    title: 'Crypto-shredding vocabulary',
    mode: 'text',
    prompt: 'Fill in the missing words.',
    template: 'Crypto-shredding encrypts each person\'s data with their own ___ and erases them by destroying it. AES-GCM rejects tampered data because the authentication ___ no longer matches. Reusing an ___ with the same GCM key is only acceptable in tests.',
    blanks: [['key'], ['tag'], ['iv', 'nonce', 'initialization vector']],
    hints: ['Per-person secret, integrity check, per-message value.'],
    explanation: 'Per-person keys make erasure one deletion, the GCM tag provides integrity, and the IV (nonce) must be unique per message under a key in any real system.',
  }),
  fnEx({
    slug: 'erasure-orchestrator',
    title: 'Challenge: an erasure orchestrator',
    difficulty: 3,
    prompt:
      "Export `erasureOrchestrator(systems, outcomes, now, backoffMs)`. `systems` is `[{ name, maxAttempts, after? }]`, listed so that every name in `after` appears earlier. `outcomes[name]` is the scripted result of each attempt (`'ok'` or `'fail'`; missing entries are `'fail'`). Process systems in order:\n\n" +
      "1. If any system in `after` is not `'done'`, the system is `{ name, status: 'blocked', attempts: 0, finishedAt: null }` (for example, do not evict a cache before the primary delete succeeded, or it repopulates).\n" +
      '2. Otherwise start at `max(now, finishedAt of every dependency)`. Attempt `k` (0-based, up to `maxAttempts - 1`) happens at `start + backoffMs * (2 ** k - 1)`. The first `\'ok\'` finishes it as `\'done\'` with `attempts: k + 1` and `finishedAt` that time.\n' +
      "3. If every attempt fails it is `'failed'` with `attempts: maxAttempts` and `finishedAt` the last attempt's time.\n\n" +
      'Return `{ systems: [results in order], complete, finishedAt }` where `complete` is true when every system is done, and `finishedAt` is the latest system `finishedAt` when complete, else `null`.',
    fn: 'erasureOrchestrator',
    cases: [
      [[
        { name: 'users-db', maxAttempts: 3 },
        { name: 'search-index', maxAttempts: 3, after: ['users-db'] },
        { name: 'session-cache', maxAttempts: 2, after: ['users-db', 'search-index'] },
        { name: 'warehouse', maxAttempts: 3 },
        { name: 'bi-extract', maxAttempts: 2, after: ['warehouse'] },
      ], { 'users-db': ['ok'], 'search-index': ['fail', 'ok'], 'session-cache': ['ok'], warehouse: ['fail', 'fail', 'fail'] }, 1000, 60000],
      [[
        { name: 'users-db', maxAttempts: 4 },
        { name: 'email-vendor', maxAttempts: 4, after: ['users-db'] },
      ], { 'users-db': ['fail', 'fail', 'ok'], 'email-vendor': ['fail', 'fail', 'fail', 'ok'] }, 0, 1000],
      [[{ name: 'a', maxAttempts: 1 }], {}, 50, 10],
    ].map((args) => ({ args, expect: orchestratorRef(...args) })),
    starter: S('erasureOrchestrator(systems, outcomes, now, backoffMs)'),
    solution: code`
      export function erasureOrchestrator(systems, outcomes, now, backoffMs) {
        const results = [];
        const byName = {};
        for (const s of systems) {
          const deps = (s.after ?? []).map((n) => byName[n]);
          let r;
          if (deps.some((d) => !d || d.status !== 'done')) {
            r = { name: s.name, status: 'blocked', attempts: 0, finishedAt: null };
          } else {
            const start = Math.max(now, ...deps.map((d) => d.finishedAt));
            for (let k = 0; k < s.maxAttempts; k++) {
              const at = start + backoffMs * (2 ** k - 1);
              const ok = (outcomes[s.name]?.[k] ?? 'fail') === 'ok';
              r = { name: s.name, status: ok ? 'done' : 'failed', attempts: k + 1, finishedAt: at };
              if (ok) break;
            }
          }
          results.push(r);
          byName[s.name] = r;
        }
        const complete = results.every((r) => r.status === 'done');
        return { systems: results, complete, finishedAt: complete && results.length ? Math.max(...results.map((r) => r.finishedAt)) : null };
      }
    `,
    hints: ['Keep results by name so later systems can check their dependencies.', 'Exponential backoff: the k-th attempt waits `backoffMs * (2 ** k - 1)` after the start.', 'A failed dependency blocks everything after it.'],
    explanation: 'The orchestrator is the ledger made executable: per-system retries with exponential backoff, dependencies that keep caches from repopulating, and a report that says which systems block completion. In the first case the warehouse fails three times and blocks the BI extract, so the request is not complete and needs a human before the deadline.',
    skills: ['data-lifecycle', 'reliability'],
  }),
]);

export default module_(M, 'Data Lifecycle: Retention, Archival & Erasure', [retentionArchival, erasure]);
