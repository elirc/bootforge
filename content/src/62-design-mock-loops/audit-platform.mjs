import { createHash } from 'node:crypto';
import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, fillEx, matchEx, stepsEx, estimateEx, retrieve, code } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { t, has, ref, S, rubric, BAR, load, cases, workTheCase, arrange, clarifySteps, withFrozen, DB, PLAIN } from './_mock.mjs';

const M = 'audit-platform';
const MONTH = (y, m) => Date.UTC(y, m - 1, 1);

// ---------- solutions (also build-time references) ----------

const SOL_GAPS = code`
  export function completenessGaps(mutations, auditEvents) {
    const mutated = new Set(mutations.map((m) => m.txId));
    const audited = new Set(auditEvents.filter((e) => e.kind === 'write').map((e) => e.txId));
    const missing = [...mutated].filter((tx) => !audited.has(tx)).sort();
    const orphans = [...audited].filter((tx) => !mutated.has(tx)).sort();
    const completePct = mutated.size === 0 ? 100 : Math.floor(((mutated.size - missing.length) * 100) / mutated.size);
    return { missing, orphans, completePct };
  }
`;
const gapsRef = load(SOL_GAPS, 'completenessGaps');

const SOL_PRUNE = code`
  export function partitionsForQuery(query, layout) {
    const hits = layout.filter((p) => p.start < query.to && p.end > query.from);
    const cold = hits.filter((p) => p.tier !== 'hot');
    const scan = hits.filter((p) => p.tier === 'hot' || query.includeCold);
    return {
      scan: scan.map((p) => p.name).sort(),
      skippedCold: query.includeCold ? [] : cold.map((p) => p.name).sort(),
      pruned: layout.length - hits.length,
    };
  }
`;
const pruneRef = load(SOL_PRUNE, 'partitionsForQuery');

const SOL_STORE = code`
  export function createAuditStore(db) {
    const tableFor = (at) => {
      const d = new Date(at);
      return 'audit_' + d.getUTCFullYear() + '_' + String(d.getUTCMonth() + 1).padStart(2, '0');
    };
    const monthOf = (table) => {
      const [, y, m] = table.split('_').map(Number);
      return { y, m, start: Date.UTC(y, m - 1, 1), end: Date.UTC(y, m, 1) };
    };
    const partitions = () =>
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'audit_%' ORDER BY name").all().map((r) => r.name);
    return {
      append(e) {
        const table = tableFor(e.at);
        db.exec('CREATE TABLE IF NOT EXISTS ' + table + ' (id TEXT PRIMARY KEY, tenant TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, resource TEXT NOT NULL, at INTEGER NOT NULL)');
        db.exec('CREATE INDEX IF NOT EXISTS ' + table + '_tenant_at ON ' + table + ' (tenant, at)');
        const res = db.prepare('INSERT OR IGNORE INTO ' + table + ' (id, tenant, actor, action, resource, at) VALUES (?, ?, ?, ?, ?, ?)')
          .run(e.id, e.tenant, e.actor, e.action, e.resource, e.at);
        return res.changes === 1;
      },
      partitions,
      query(tenant, { from, to, actor = null, limit = 100 }) {
        const scanned = partitions().filter((p) => { const mo = monthOf(p); return mo.start < to && mo.end > from; });
        let events = [];
        for (const p of scanned) {
          const sql = 'SELECT id, tenant, actor, action, resource, at FROM ' + p + ' WHERE tenant = ? AND at >= ? AND at < ?' + (actor ? ' AND actor = ?' : '') + ' ORDER BY at, id';
          const args = actor ? [tenant, from, to, actor] : [tenant, from, to];
          events = events.concat(db.prepare(sql).all(...args).map((r) => ({ ...r })));
        }
        return { events: events.slice(0, limit), scanned };
      },
      dropExpired(now, retentionMonths) {
        const d = new Date(now);
        const nowIdx = d.getUTCFullYear() * 12 + d.getUTCMonth();
        const dropped = partitions().filter((p) => { const mo = monthOf(p); return mo.y * 12 + (mo.m - 1) < nowIdx - retentionMonths; });
        for (const p of dropped) db.exec('DROP TABLE ' + p);
        return dropped;
      },
    };
  }
`;

const SOL_MERKLE = code`
  import { createHash } from 'node:crypto';

  const sha = (s) => createHash('sha256').update(s).digest('hex');

  export function merkleRoot(leaves) {
    if (leaves.length === 0) return null;
    let level = leaves.map(sha);
    while (level.length > 1) {
      const next = [];
      for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? sha(level[i] + level[i + 1]) : level[i]);
      level = next;
    }
    return level[0];
  }
`;
const rootRef = load(SOL_MERKLE, 'merkleRoot', { createHash });

const SOL_PROOF = code`
  import { createHash } from 'node:crypto';

  const sha = (s) => createHash('sha256').update(s).digest('hex');

  export function inclusionProof(leaves, index) {
    if (index < 0 || index >= leaves.length) return null;
    let level = leaves.map(sha);
    let i = index;
    const proof = [];
    while (level.length > 1) {
      const sib = i % 2 === 0 ? i + 1 : i - 1;
      if (sib < level.length) proof.push({ hash: level[sib], side: i % 2 === 0 ? 'right' : 'left' });
      const next = [];
      for (let j = 0; j < level.length; j += 2) next.push(j + 1 < level.length ? sha(level[j] + level[j + 1]) : level[j]);
      level = next;
      i = Math.floor(i / 2);
    }
    return proof;
  }
`;
const proofRef = load(SOL_PROOF, 'inclusionProof', { createHash });

const SOL_VERIFY = code`
  import { createHash } from 'node:crypto';

  const sha = (s) => createHash('sha256').update(s).digest('hex');

  export function verifyInclusion(leaf, proof, root) {
    let h = sha(leaf);
    for (const p of proof) h = p.side === 'left' ? sha(p.hash + h) : sha(h + p.hash);
    return h === root;
  }
`;
const verifyRef = load(SOL_VERIFY, 'verifyInclusion', { createHash });

const EVENTS = ['e1|t1|ana|invoice.update', 'e2|t1|bo|user.invite', 'e3|t2|cy|role.grant', 'e4|t1|ana|export.create', 'e5|t3|di|sso.disable'];
const LAYOUT = [];
for (let i = 0; i < 15; i++) {
  const y = 2025 + Math.floor(i / 12);
  const m = (i % 12) + 1;
  LAYOUT.push({ name: 'audit_' + y + '_' + String(m).padStart(2, '0'), start: MONTH(y, m), end: MONTH(y, m + 1), tier: i >= 12 ? 'hot' : 'cold' });
}
const STORE_PRE = `${DB} ${PLAIN}`;
const ev = (id, tenant, actor, action, at) => `{ id: '${id}', tenant: '${tenant}', actor: '${actor}', action: '${action}', resource: 'r-${id}', at: ${at} }`;

// ---------- Lesson A ----------

const REVEAL_ANSWER = `

**After your attempt: what this answer had to cover**

#### Hidden requirements

- **Completeness:** no mutation without an audit event, including background jobs and admin tools.
- Append-only and tamper-evident.
- Tenant-scoped search by actor, resource and time, fast for the last 90 days.
- Retention per plan (plus legal hold, course 58); streaming export to customer SIEMs.

#### The answer in outline

Each service writes its audit event **in the same database transaction as the mutation** (an outbox row), so a mutation and its audit event commit or vanish together. A relay ships outbox rows to a stream; consumers write to an append-only store **partitioned by month** (with an index on tenant and time) and feed per-tenant SIEM exports. A reconciliation job compares the database change stream against the audit stream and alerts on gaps. Every partition-hour gets a **Merkle root** that is published (and can be given to customers), making tampering evident.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "services call the audit API" | the event is written in the mutation's transaction, plus a CDC-vs-audit reconciliation |
| "store events in a big table" | monthly partitions with a (tenant, time) index; queries prune by time |
| "make it tamper-proof" | tamper-*evident* via published Merkle roots per partition-hour |
| "keep a year of logs" | retention by dropping whole partitions; holds and erasure per course 58 |

#### Common mistakes

- Auditing at the HTTP gateway only, which misses background jobs, migrations and admin scripts.
- Writing the audit event after commit, so crashes lose events and rollbacks leave false ones.
- One global hash chain at 30k events per second.
- Deleting old events row by row instead of dropping partitions.
`;

const REVEAL_DEEP = `

**After your attempt: what this answer had to cover**

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "hash-chain the events" | Merkle roots per batch: parallel at 30k/s, proofs of about 20 hashes |
| "retry SIEM webhooks" | a per-tenant cursor, at-least-once with ids, and a backlog bounded by stream retention |
| "delete the user's events for GDPR" | pseudonymous actor ids, so erasing the mapping leaves roots valid (course 58 for shredding) |
| "support access is restricted" | support access is itself audited, and visible to the customer |

#### Common mistakes

- Combining sibling hashes in a fixed order and ignoring which side the sibling is on.
- Publishing roots only inside the system being protected: an insider can rewrite both.
- Retrying a down SIEM a few times and then dropping events.
- Treating GDPR erasure as "delete rows", which breaks every digest that covered them.
`;

const auditAnswer = arrange(lesson('audit-answer', 'Audit platform: the 45-minute answer', `
## The prompt

**Interviewer:** "Enterprise customers need a complete audit log of every action in their workspace: who did what, when, from where, searchable in-app for a year, exportable to their SIEM, and provably complete."

**What you already know:** a hash-chained log (each event carries the hash of the one before) is the textbook answer, and this case **does not re-drill it**: at 30k events per second one global chain is a serial bottleneck, so the tamper-evidence mechanism here is **Merkle batch digests** (Lesson B). Course 57 owns change data capture, course 58 owns hold-aware retention and erasure, and course 59 owns who may access customer data. This case assembles them into one product.

### Numbers (the interviewer's answer when you ask about scale)

30k events per second at peak, with a daily average of about 40% of peak; about 1 KB per event; a year kept in-app by default; queries over the last 90 days answer in under 2 s.

**Recap.** A change and its event are written in one transaction (the outbox row), and a relay publishes afterwards, so no event is lost or invented ([transactional outbox](/lesson/background-jobs/outbox-observability/transactional-outbox)). History you must keep is an append-only table, never an edited row ([deletes and history](/lesson/system-design-crud/data-modeling/deletes-history)). The first two items retrieve both before the case starts.

${workTheCase('audit-platform')}
`, [
  quiz({
    slug: 'quiz-audit-clarify',
    title: 'The clarifying question that changes the design',
    prompt: 'Interviewer: "Questions?" Which question changes the audit design the most?',
    options: [
      'Must jobs and admin scripts also produce events?',
      'Should the audit page use a table or a timeline layout?',
      'Which date format do customers prefer in the UI?',
      'How many engineers will be on call for the audit service, and which time zones should the rotation cover?',
    ],
    answer: 0,
    hints: ['Which answer moves the audit write into every service\'s transaction?'],
    explanation: 'If completeness covers every mutation path, gateway logging is not enough: the event must be written with the mutation itself and verified against the database\'s own change stream. That one answer reshapes the write path.'
  }),
  flashcard({
    slug: 'card-audit-outbox',
    front: 'How do you make sure a mutation can never commit without its audit event?',
    back: 'Write the audit event as an **outbox row in the same transaction** as the mutation; a relay ships it to the audit stream later. Then verify: a reconciliation job compares the database change stream with the audit stream and alerts on gaps.',
    explanation: 'Atomicity prevents most gaps; reconciliation catches the code paths that skipped the outbox entirely.',
    skills: ['sql-transactions'],
  }),
  stepsEx({
    slug: 'worked-audit-answer',
    title: 'Reveal: the model answer, step by step',
    prompt: 'After your own mock answer: walk through the model 45-minute audit-platform answer and compare it with yours. Predict each move.',
    steps: [
      { text: '**Requirements.** Who did what, when, from where; searchable for a year; SIEM export; provably complete. Hidden: completeness across all write paths, append-only and tamper-evident, tenant-scoped search, plan-based retention with legal holds.',
        question: 'Where is the audit event written?',
        options: ['In the mutation\'s transaction, as an outbox row', 'By the API gateway after the response has been sent', 'By a nightly job that diffs tables'], answer: 0 },
      { text: '**Numbers.** 30k events per second at 1 KB is up to 2.6 TB a day; at a 40% average about 1 TB a day, so roughly 90 TB for 90 hot days and 380 TB for a year. That is far beyond the primary database.',
        question: 'How should the audit store be partitioned for "tenant X, last 30 days, by actor"?',
        options: ['By time, with a (tenant, time) index inside', 'By actor name, so each person\'s history sits together', 'One partition per event type'], answer: 0 },
      { text: '**Store.** An append-only store partitioned by month, indexed on (tenant, at) and (tenant, actor, at). A query names a tenant and a time range, so it touches one or two partitions; older months move to cheaper storage and are searched asynchronously.',
        question: 'How does a customer know nobody edited last month\'s events?',
        options: ['A Merkle root per partition-hour is published, and any edit changes it', 'They trust the access controls', 'A single hash chain over every event ever written'], answer: 0 },
      { text: '**Tamper evidence.** Each partition-hour\'s events are hashed into a Merkle tree; the root goes into a digest table, an external anchor, and optionally the customer\'s SIEM. Proving one event takes about 20 hashes (log2 of a million).',
        question: 'A customer\'s SIEM endpoint is down for three days. What happens to their export?',
        options: ['Their cursor stops; events wait in the stream', 'Events are dropped after a few retries with backoff', 'The whole export pipeline pauses for every customer at once'], answer: 0 },
      { text: '**Export.** Each tenant has an export cursor (position in its stream). Delivery is at-least-once with event ids so the SIEM can dedupe; one tenant\'s backlog never blocks another. Completeness: a reconciliation job compares CDC (course 57) with the audit stream per hour.',
        question: 'How is a year of retention enforced cheaply?',
        options: ['Drop whole expired partitions, honoring legal holds', 'DELETE rows older than a year every night', 'Never delete anything'], answer: 0 },
      { text: '**Wrap-up, senior extension.** Retention drops partitions (holds and erasure follow course 58); actor identities are stored as pseudonymous ids so erasure does not break Merkle roots; support staff access to customer data is itself audited and visible to the customer (course 59 owns the access controls).' },
    ],
    hints: ['Completeness first, then partitioning, tamper evidence, export, retention.'],
    explanation: 'The answer is organized around the three hard words in the prompt: complete (transactional outbox plus reconciliation), searchable (time partitions and tenant indexes), and provable (Merkle digests). Export and retention fall out of the stream and the partitions.',
    skills: ['system-design', 'partitioning'],
  }),
  stepsEx({
    slug: 'clarify-audit',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Enterprise customers want an audit log of everything that happens in their workspace: searchable in the app, exportable to their SIEM, and provably complete. Design it. Questions?"', [
      { options: ['Should the audit page use a table or a timeline layout?', 'Does "provably complete" include background jobs and admin scripts?', 'Which date format do customers prefer in the audit UI?'], answer: 1,
        ask: 'Does "provably complete" include background jobs and admin scripts?',
        reply: 'Yes. Auditors ask about the job that bulk-edited records at 2am and the support script someone ran. If anything can change data without an event, the log is not complete.' },
      { options: ['Who must not be able to change the log?', 'How many engineers will be on call for the audit service, and in which time zones?', 'Should events carry an emoji per action type?'], answer: 0,
        ask: 'Who must not be able to change the log?',
        reply: 'Nobody edits or deletes events, including our own engineers. Customers want to show their auditors that the log was not altered after the fact.' },
      { options: ['Is the audit page part of the admin area or a separate app with its own login?', 'Should exports include our logo?', 'What will customers search for in the app, and how fast must it be?'], answer: 2,
        ask: 'What will customers search for in the app, and how fast must it be?',
        reply: 'By actor, resource and time range, always inside their own workspace. Queries over the last 90 days must come back in under 2 seconds.' },
      { options: ['How long are events kept, and can that differ per customer?', 'Do we need a print stylesheet for audit reports?', 'Which SIEM vendors do our customers use most often, and do they all accept JSON?'], answer: 0,
        ask: 'How long are events kept, and can that differ per customer?',
        reply: 'A year in-app by default; it depends on the plan, and some customers put legal holds on their data, so nothing may be deleted until the hold is lifted.' },
    ], '**What you surfaced:** completeness across every write path, an append-only tamper-evident store, tenant-scoped search over 90 days in under 2 s, and per-plan retention with legal holds. Each one becomes an outbox in the mutation transaction, digests published outside your control, time partitions with a tenant index, and partition drops that respect holds.'),
    hints: ['Ask what "complete" covers, who may change the log, how it is searched and how long it lives.'],
    explanation: 'These questions decide the write path, the integrity mechanism, the storage layout and retention; UI questions decide none of them. The timed [mock interview](/mock) scores which hidden requirements you find on your own.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('background-jobs/outbox-observability/outbox-same-transaction', quiz({
    slug: 'retrieve-audit-outbox',
    title: 'Where is the audit event written?',
    tier: 'core',
    prompt: 'An invoice is updated. Where must its audit event be written so that no committed change can ever be missing from the log?',
    options: [
      'Into an outbox row in the same transaction as the update; a relay publishes it afterwards',
      'Straight to the audit service with an HTTP call right after the transaction commits, retried on failure',
      'Into the application log file, which a log shipper forwards to the audit store',
      'By a nightly job that diffs the invoices table against yesterday\'s snapshot',
    ],
    answer: 0,
    hints: ['What happens if the process dies between the commit and the next line?'],
    explanation: 'Only the same transaction makes the change and its event commit or fail together. A call after commit loses the event when the process dies in between; a log shipper drops lines on rotation; a nightly diff sees the result, not who did it or why. The relay may publish twice, so the audit store dedupes by event id.',
    skills: ['audit-trail'],
  })),
  retrieve('system-design-crud/data-modeling/soft-delete-and-audit', quiz({
    slug: 'retrieve-audit-history',
    title: 'Edit the record, keep the history',
    prompt: 'Support must answer "who changed this contact\'s email last Tuesday, and from what?". Which data model answers it?',
    options: [
      'An updated_by column on the contacts row, overwritten on each change',
      'An append-only history table: one row per change with who, when, old and new values',
      'Soft-delete the old row and insert a new one, keeping both in the same table forever',
      'The database\'s write-ahead log, read back when someone asks',
    ],
    answer: 1,
    hints: ['Which option still knows about the change before the last one?'],
    explanation: 'Only an append-only history keeps every change with its actor and values. An updated_by column forgets all but the last change; copying rows into the same table mixes history with live data; the WAL is recycled within hours and is not a query interface.',
    skills: ['audit-trail'],
  })),
  estimateEx({
    slug: 'est-audit-year',
    title: 'Estimate a year of audit data',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 30k events per second at peak, a daily average of 40% of peak, about 1 KB per event, kept a year. **Estimate the storage for one year, in TB.**',
    unit: 'TB',
    answer: 380,
    chain: '- Average rate: 30,000 × 0.4 = 12,000 events/s\n- Per day: 12,000 × 86,400 ≈ 1 billion events ≈ 1 TB\n- × 365 days ≈ 380 TB',
    decides: 'The audit store is its own system with cheap, time-partitioned storage, never a table in the product database; only the last 90 days (about 95 TB) must answer in under 2 s.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-audit',
    title: 'Draw the audit platform',
    tier: 'core',
    prompt: 'Draw the audit platform with the parts below (not every part belongs). Every write path, the API and background jobs alike, saves the event in its own database transaction before anything is published. Events flow to a time-partitioned audit store that customers search, and to an exporter that delivers to customer SIEMs. A digest job publishes batch roots outside your control.',
    parts: [['api', 'service', 'Product API'], ['jobs', 'worker', 'Background jobs'], ['appdb', 'db', 'Product DB + outbox'], ['relay', 'worker', 'Outbox relay'],
      ['stream', 'queue', 'Audit stream'], ['store', 'db', 'Audit store (time partitions)'], ['search', 'service', 'Audit search API'], ['exporter', 'worker', 'SIEM exporter'],
      ['siem', 'third-party', 'Customer SIEM'], ['digest', 'worker', 'Digest job'], ['gateway', 'service', 'Gateway request logger']],
    constraints: [
      { rule: 'before', from: 'api', first: 'appdb', then: 'stream', label: 'API changes are saved with their outbox row before anything is published' },
      { rule: 'before', from: 'jobs', first: 'appdb', then: 'stream', label: 'Background jobs go through the same outbox' },
      { rule: 'path', from: 'stream', to: 'store', label: 'Events reach the audit store' },
      { rule: 'edge', from: 'search', to: 'store', label: 'Customers search the audit store, not the product database' },
      { rule: 'path', from: 'stream', to: 'siem', label: 'Events are exported to customer SIEMs' },
      { rule: 'noPath', from: 'api', to: 'siem', mode: 'sync', label: 'No product request waits on a customer SIEM' },
      { rule: 'edge', from: 'digest', to: 'store', label: 'A digest job reads batches from the audit store' },
      { rule: 'absent', node: 'gateway', label: 'Completeness does not rely on logging requests at the gateway' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['api', 'jobs', 'appdb', 'relay', 'stream', 'store', 'search', 'exporter', 'siem', 'digest'], flows: [
      ['api', 'appdb', 'sync', 'change + outbox row in one tx'], ['jobs', 'appdb', 'sync', 'change + outbox row in one tx'],
      ['appdb', 'relay', 'async', 'new outbox rows'], ['relay', 'stream', 'async', 'publish'],
      ['stream', 'store', 'async', 'append, dedupe by id'], ['search', 'store', 'sync', 'tenant + time query'],
      ['stream', 'exporter', 'async', 'per-customer cursor'], ['exporter', 'siem', 'sync', 'deliver batch'], ['digest', 'store', 'sync', 'hash partition-hour']] },
    hints: ['Trace one change from the API and one from a job: where must they meet before anything leaves?'],
    explanation: 'Both write paths share one rule: the event is an outbox row in the mutation\'s transaction, so nothing commits without its event. From the stream, the audit store gives tenant-scoped search over time partitions and the exporter keeps a cursor per customer, so a SIEM outage only stops that customer\'s cursor. The digest job publishes Merkle roots outside your control. A gateway logger sees requests, not jobs or scripts, so it cannot prove completeness.',
    skills: ['system-design', 'audit-trail'],
  }),
  withFrozen(fnEx({
    slug: 'completeness-gaps',
    title: 'Prove completeness',
    prompt: "Export `completenessGaps(mutations, auditEvents)`. `mutations` are `{ txId, table, rowId }` rows from the database change stream (several per transaction). `auditEvents` are `{ txId, kind }` with kind `'write'` or `'read'`. Only write events are compared. Return `{ missing, orphans, completePct }`: `missing` lists mutated transaction ids with no write event, `orphans` lists write-event transaction ids with no mutation (both de-duplicated and sorted), and `completePct = Math.floor(covered * 100 / mutatedTxCount)` (100 when there are no mutations).",
    fn: 'completenessGaps',
    cases: cases(gapsRef, [
      [[{ txId: 'tx1', table: 'invoices', rowId: 1 }, { txId: 'tx2', table: 'users', rowId: 7 }, { txId: 'tx2', table: 'roles', rowId: 3 }, { txId: 'tx3', table: 'invoices', rowId: 2 }], [{ txId: 'tx1', kind: 'write' }, { txId: 'tx3', kind: 'write' }, { txId: 'tx9', kind: 'write' }, { txId: 'tx5', kind: 'read' }]],
      [[{ txId: 'a', table: 't', rowId: 1 }, { txId: 'b', table: 't', rowId: 2 }], [{ txId: 'b', kind: 'write' }, { txId: 'a', kind: 'write' }, { txId: 'a', kind: 'write' }]],
      [[], [{ txId: 'z', kind: 'read' }]],
      [[{ txId: 'q1', table: 't', rowId: 1 }, { txId: 'q2', table: 't', rowId: 1 }, { txId: 'q3', table: 't', rowId: 1 }], [{ txId: 'q2', kind: 'read' }]],
    ]),
    starter: S('completenessGaps(mutations, auditEvents)'),
    solution: SOL_GAPS,
    hints: ['Two Sets of transaction ids; compare them both ways.', 'Filter to write events before building the audited set.'],
    explanation: 'Comparing at the transaction level matches how the outbox works: one audit event per business action, however many rows it touched. Missing ids are code paths that skip the outbox; orphans are audit events written outside the transaction (a rollback still emitted them). Both are bugs, and the percentage is the number you report to the enterprise customer.',
    skills: ['data-transformation'],
  }), 'completenessGaps', gapsRef, [[[{ txId: 'a', table: 't', rowId: 1 }, { txId: 'b', table: 't', rowId: 2 }], [{ txId: 'b', kind: 'write' }, { txId: 'a', kind: 'read' }]]]),
  fnEx({
    slug: 'partitions-for-query',
    title: 'Prune partitions for a query',
    prompt: "Export `partitionsForQuery(query, layout)`. `layout` lists monthly partitions `{ name, start, end, tier }` (`start` inclusive, `end` exclusive, epoch ms; tier `'hot'` or `'cold'`). `query` is `{ from, to, includeCold }` (`to` exclusive). A partition overlaps when `start < to` and `end > from`. Return `{ scan, skippedCold, pruned }`: `scan` lists overlapping partitions to read (cold ones only when `includeCold`), `skippedCold` lists overlapping cold partitions left out (empty when `includeCold`), both sorted by name; `pruned` counts partitions that do not overlap.",
    fn: 'partitionsForQuery',
    cases: cases(pruneRef, [
      [{ from: Date.UTC(2026, 1, 10), to: Date.UTC(2026, 2, 5), includeCold: false }, LAYOUT],
      [{ from: Date.UTC(2025, 10, 20), to: Date.UTC(2026, 1, 1), includeCold: false }, LAYOUT],
      [{ from: Date.UTC(2025, 10, 20), to: Date.UTC(2026, 1, 1), includeCold: true }, LAYOUT],
      [{ from: Date.UTC(2026, 2, 1), to: Date.UTC(2026, 2, 1, 12), includeCold: false }, LAYOUT],
    ]),
    starter: S('partitionsForQuery(query, layout)'),
    solution: SOL_PRUNE,
    hints: ['Overlap of half-open ranges: `start < to && end > from`.'],
    explanation: 'Time-partitioning turns "search a year" into "read one or two months". Out of 15 monthly partitions a 30-day query reads 2 and prunes 13; a query reaching into cold months tells the UI to offer an archive search instead of silently scanning slow storage. The tenant filter then uses the (tenant, at) index inside each partition.',
    skills: ['partitioning'],
    reviewOf: ref(M, 'audit-answer', 'create-audit-store'),
    tier: 'core',
  }),
  outputEx({
    slug: 'output-completeness',
    title: 'Which transactions are not audited?',
    prompt: 'Predict exactly what is printed.',
    code: code`
      const cdc = ['tx1', 'tx2', 'tx2', 'tx4', 'tx5'];
      const audit = [{ tx: 'tx1', kind: 'write' }, { tx: 'tx4', kind: 'read' }, { tx: 'tx5', kind: 'write' }, { tx: 'tx7', kind: 'write' }];
      const mutated = new Set(cdc);
      const audited = new Set(audit.filter((a) => a.kind === 'write').map((a) => a.tx));
      const missing = [...mutated].filter((tx) => !audited.has(tx));
      const orphans = [...audited].filter((tx) => !mutated.has(tx));
      console.log('missing: ' + missing.join(', '));
      console.log('orphans: ' + orphans.join(', '));
      console.log(Math.floor(((mutated.size - missing.length) * 100) / mutated.size) + '% complete');
    `,
    hints: ['A read event does not cover a mutation.'],
    explanation: 'tx2 and tx4 changed data without a write event (tx4 only has a read event), and tx7 was audited but never committed. Two of four transactions are covered, so 50% complete: a number that should page someone long before an enterprise customer asks.',
  }),
  matchEx({
    slug: 'match-audit-parts',
    title: 'Audit-platform components',
    prompt: 'Match each component with the requirement it serves.',
    pairs: [
      ['Outbox row in the mutation\'s transaction', 'No mutation without an event'],
      ['CDC vs audit reconciliation', 'Prove completeness'],
      ['Monthly partitions with a tenant index', 'Fast tenant search by time'],
      ['Merkle root per partition-hour', 'Tamper evidence at volume'],
      ['Per-tenant export cursor', 'SIEM delivery that can pause'],
      ['Dropping whole partitions', 'Cheap retention'],
    ],
    hints: ['Two components are about completeness.'],
    explanation: 'The prompt\'s adjectives (complete, searchable, provable, exportable, a year) each map to one mechanism; naming the pairing is how you show the design is driven by requirements.',
  }),
  quiz({
    slug: 'quiz-audit-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "How do you guarantee every mutation has an audit event?" Which answer is the senior one?',
    options: [
      'Write the event in the mutation\'s transaction, then reconcile the change stream against the audit stream.',
      'Each service calls the audit API right after it commits its write, retrying a few times on failure.',
      'Run two-phase commit between every service database and the audit store for every single mutation.',
      'Log every request at the API gateway, which sees all external traffic, so no mutation can slip past the audit log.',
    ],
    answer: 0,
    hints: ['Prevent gaps, then detect the ones prevention missed.'],
    explanation: 'The senior answer prevents gaps with atomicity and detects the rest with an independent source of truth (the database\'s own change stream). Calling the API after commit loses events on crashes; 2PC across every service is over-engineered and couples availability; gateway logging misses jobs, scripts and migrations.',
    skills: ['sql-transactions', 'senior-signals'],
  }),
  spotEx({
    slug: 'spot-partition-overlap',
    title: 'A query spanning two months finds nothing',
    prompt: 'A search from March 15 to April 10 returns no events, although both months have plenty. Searches that exactly cover whole months work. Click the buggy line.',
    code: code`
      function partitionsFor(from, to, layout) {
        const out = [];
        for (const p of layout) {
          if (p.start >= from && p.end <= to) out.push(p.name);
        }
        return out.sort();
      }`,
    bugLines: [4],
    hints: ['Is March\'s partition *inside* March 15 to April 10, or does it *overlap* it?'],
    explanation: 'Line 4 keeps only partitions entirely contained in the query range. A range that starts mid-March and ends mid-April contains no whole month, so nothing is scanned. Partition pruning needs overlap: `p.start < to && p.end > from`.',
    skills: ['debugging', 'partitioning'],
  }),
  writtenEx({
    slug: 'written-audit-mock',
    title: 'Mock: the full audit-platform answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Enterprise customers need a complete audit log of every action in their workspace: who did what, when, from where, searchable in-app for a year, exportable to their SIEM, and provably complete. Peak 30k events per second, about 1 KB each, and 90-day queries must return in under 2 seconds."**\n\nWrite your 45-minute answer in 12 to 15 sentences: requirements (stated and hidden), numbers, the write path, storage and query, tamper evidence, export, retention, and what you would deep-dive next.',
    starter: 'Requirements:\n\nNumbers:\n\nWrite path:\n\nStorage and query:\n\nTamper evidence:\n\nExport:\n\nRetention:\n\nNext deep dive:\n',
    solution:
      'Requirements: who, what, when and from where for every action, a year of in-app search, SIEM export, and provable completeness; hidden: every write path (jobs, scripts, admin tools) must be covered, the log is append-only and tamper-evident, search is always tenant-scoped, and retention follows the plan with legal holds.\n' +
      'Numbers: 30k events per second at 1 KB is up to 2.6 TB a day, about 1 TB at a realistic average, so roughly 90 TB hot and 380 TB a year: a separate system on cheap partitioned storage.\n' +
      'Write path: each service writes the audit event as an outbox row in the same transaction as the mutation, with actor, action, resource, IP and request id; a relay ships outbox rows to a stream keyed by tenant. A reconciliation job compares the database change stream with the audit stream every hour and alerts on missing or orphaned transactions.\n' +
      'Storage and query: consumers append to a store partitioned by month and indexed by (tenant, at) and (tenant, actor, at); queries name a tenant and time range, prune to one or two partitions and page with a keyset cursor. Months older than 90 days move to a cold tier searched asynchronously.\n' +
      'Tamper evidence: every partition-hour gets a Merkle root over its events, stored in a digest table and anchored externally (and optionally sent to the customer\'s SIEM), so any edit or deletion changes a published root, and one event is provable with about 20 hashes.\n' +
      'Export: each tenant has a cursor into its stream; delivery is at-least-once with event ids, and one tenant\'s down SIEM only stalls its own cursor.\n' +
      'Retention: drop whole expired partitions, skipping tenants under legal hold (course 58).\n' +
      'Next deep dive: the Merkle digests and the SIEM-down scenario.',
    rubric: rubric([
      ['mid-hidden', 'Mid bar: Surfaces completeness across all write paths, append-only storage, tenant-scoped search, and retention with holds.'],
      ['mid-outbox', 'Mid bar: Writes the audit event in the same transaction as the mutation (outbox) and ships it asynchronously.'],
      ['mid-partitions', 'Mid bar: Partitions by time with a tenant index and prunes queries to the requested range.'],
      ['mid-export', 'Mid bar: Exports per tenant with a cursor and at-least-once delivery with event ids.'],
      ['senior-reconcile', 'Senior bar: Proves completeness by reconciling the database change stream against the audit stream.'],
      ['senior-merkle', 'Senior bar: Uses Merkle roots per batch (not one global chain) and publishes them externally.'],
      ['senior-tiering', 'Senior bar: Sizes storage and splits hot and cold tiers so the 2 s target covers only the hot window.'],
    ]),
    hints: ['Complete, searchable, provable: give each word a mechanism.'],
    explanation: 'Strong answers turn each adjective of the prompt into a mechanism and back the storage plan with numbers. The senior items are the ones that make "provably complete" and "tamper-evident" true at 30k events per second rather than merely claimed.' + BAR + REVEAL_ANSWER,
    skills: ['system-design', 'partitioning'],
  }),
  codeEx({
    slug: 'create-audit-store',
    title: 'Challenge: a partitioned audit store on real SQLite',
    difficulty: 3,
    prompt: 'Export `createAuditStore(db)` for a real `node:sqlite` database, storing events `{ id, tenant, actor, action, resource, at }` (`at` in epoch ms) in **one table per UTC month** named `audit_YYYY_MM`. Return `{ append(e), partitions(), query(tenant, opts), dropExpired(now, retentionMonths) }`:\n\n' +
      '- `append` creates the month\'s table on first use (columns as above, `id TEXT PRIMARY KEY`, plus an index on `(tenant, at)`), inserts the event, and returns `true`; a duplicate id returns `false` (idempotent redelivery). Table names come from numbers only, so building them into SQL is safe; values must still be bound parameters.\n' +
      '- `partitions()` returns the audit table names sorted.\n' +
      '- `query(tenant, { from, to, actor, limit })` (`to` exclusive, `actor` optional, `limit` default 100) reads **only the month tables overlapping `[from, to)`**, filters by tenant (and actor), orders by `at` then `id`, and returns `{ events, scanned }` with plain-object events and the scanned table names in month order.\n' +
      '- `dropExpired(now, retentionMonths)` drops every month table whose month index `year * 12 + (month - 1)` is less than the current month index minus `retentionMonths`, returning the dropped names sorted. (Legal holds are course 58\'s concern and are out of scope here.)\n\nSQLite here is real, not simulated; one in-memory database stands in for a partitioned store such as Postgres declarative partitions.',
    starter: S('createAuditStore(db)'),
    solution: SOL_STORE,
    tests: [
      t('appends into month tables, idempotently', `${STORE_PRE}
        ${has('createAuditStore')}
        const store = mod.createAuditStore(db);
        assert.equal(store.append(${ev('e1', 't1', 'ana', 'invoice.update', MONTH(2026, 1) + 5000)}), true);
        assert.equal(store.append(${ev('e2', 't1', 'bo', 'user.invite', MONTH(2026, 2) + 7000)}), true);
        assert.equal(store.append(${ev('e1', 't1', 'ana', 'invoice.update', MONTH(2026, 1) + 5000)}), false, 'redelivery is ignored');
        assert.deepStrictEqual(store.partitions(), ['audit_2026_01', 'audit_2026_02']);
        assert.equal(plain(db.prepare('SELECT COUNT(*) AS n FROM audit_2026_01').get()).n, 1);`),
      t('queries are tenant-scoped, ordered, and pruned', `${STORE_PRE}
        ${has('createAuditStore')}
        const store = mod.createAuditStore(db);
        for (const e of [${ev('a1', 't1', 'ana', 'x', MONTH(2026, 1) + 100)}, ${ev('a2', 't2', 'eve', 'x', MONTH(2026, 2) + 100)}, ${ev('a3', 't1', 'bo', 'y', MONTH(2026, 2) + 50)}, ${ev('a4', 't1', 'ana', 'z', MONTH(2026, 3) + 10)}, ${ev('a0', 't1', 'ana', 'w', MONTH(2026, 2) + 50)}]) store.append(e);
        const r = mod.createAuditStore(db).query('t1', { from: ${MONTH(2026, 2)}, to: ${MONTH(2026, 3) + 1000} });
        assert.deepStrictEqual(r.scanned, ['audit_2026_02', 'audit_2026_03'], 'January is pruned');
        assert.deepStrictEqual(plain(r.events).map((e) => e.id), ['a0', 'a3', 'a4'], 'tenant t2 never appears; ties order by id');
        assert.deepStrictEqual(plain(r.events)[0], { id: 'a0', tenant: 't1', actor: 'ana', action: 'w', resource: 'r-a0', at: ${MONTH(2026, 2) + 50} });
        const byActor = store.query('t1', { from: ${MONTH(2026, 1)}, to: ${MONTH(2026, 4)}, actor: 'ana', limit: 2 });
        assert.deepStrictEqual(plain(byActor.events).map((e) => e.id), ['a1', 'a0']);
        const injected = store.query("t1' OR '1'='1", { from: 0, to: ${MONTH(2027, 1)} });
        assert.deepStrictEqual(injected.events, [], 'tenant is a bound parameter');`),
      t('drops whole expired months', `${STORE_PRE}
        ${has('createAuditStore')}
        const store = mod.createAuditStore(db);
        for (const [y, m] of [[2024, 11], [2025, 2], [2025, 3], [2026, 3]]) store.append({ id: 'e' + y + m, tenant: 't1', actor: 'a', action: 'x', resource: 'r', at: Date.UTC(y, m - 1, 2) });
        assert.deepStrictEqual(store.dropExpired(${Date.UTC(2026, 2, 15)}, 12), ['audit_2024_11', 'audit_2025_02']);
        assert.deepStrictEqual(store.partitions(), ['audit_2025_03', 'audit_2026_03']);
        assert.deepStrictEqual(store.dropExpired(${Date.UTC(2026, 2, 15)}, 12), [], 'nothing left to drop');`),
      t('only audit tables are partitions; results ascend in time; the end is exclusive', `${STORE_PRE}
        ${has('createAuditStore')}
        db.exec('CREATE TABLE users (id TEXT PRIMARY KEY)');
        const store = mod.createAuditStore(db);
        for (const e of [${ev('b2', 't1', 'ana', 'x', MONTH(2026, 4) + 300)}, ${ev('b1', 't1', 'ana', 'x', MONTH(2026, 4) + 100)}, ${ev('b3', 't1', 'ana', 'x', MONTH(2026, 4) + 500)}]) store.append(e);
        assert.deepStrictEqual(store.partitions(), ['audit_2026_04'], 'other tables are not partitions');
        const r = store.query('t1', { from: ${MONTH(2026, 4)}, to: ${MONTH(2026, 4) + 500} });
        assert.deepStrictEqual(r.events.map((e) => e.id), ['b1', 'b2'], 'ascending by time, and an event at exactly to is excluded');`),
    ],
    hints: ['Derive the table name with `getUTCFullYear()` and `getUTCMonth() + 1`, zero-padded.', 'List tables from `sqlite_master`; compute each table\'s month range to decide overlap.', 'Spread each row (`{ ...r }`) to turn SQLite\'s null-prototype rows into plain objects.'],
    explanation: 'Per-month tables make the two expensive operations cheap: a 30-day query touches one or two tables, and retention is a `DROP TABLE` instead of deleting billions of rows. Duplicate ids are ignored, so at-least-once delivery from the stream is safe, and the tenant filter is always a bound parameter, which the injection test checks. This drill is the case\'s storage core; tamper evidence over these partitions is the Merkle work in Lesson B.',
    skills: ['partitioning', 'injection-defense'],
  }),
  writtenEx({
    slug: 'explain-audit-complete',
    title: 'Explain it back: a complete audit log',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why is the audit event written in the same transaction as the change, and how would you show an auditor that the log is complete?',
    solution: 'Completeness is what auditors test, so the event is an outbox row in the mutation\'s own transaction on every write path, jobs and scripts included: no change can commit without it. To show it, I reconcile the database change stream against the audit stream and alert on any transaction with no event.',
    rubric: rubric([
      ['same-tx', 'Writes the event in the mutation\'s transaction (outbox) on every write path.'],
      ['proof', 'Proves completeness by reconciling the change stream against the audit events.'],
      ['why', 'Gives the why: completeness is the requirement auditors test.'],
    ]),
    hints: ['One rule for writing, one check for proving.'],
    explanation: 'The outbox closes the gap between commit and event; the reconciliation is the evidence, and it catches the code path someone forgot to route through the outbox.',
    skills: ['audit-trail'],
  }),
]), ['retrieve-audit-outbox', 'retrieve-audit-history', 'clarify-audit', 'est-audit-year', 'diagram-audit', 'completeness-gaps', 'partitions-for-query', 'output-completeness', 'quiz-audit-clarify', 'match-audit-parts', 'quiz-audit-senior', 'spot-partition-overlap', 'written-audit-mock', 'worked-audit-answer', 'explain-audit-complete', 'card-audit-outbox', 'create-audit-store']);

// ---------- Lesson B ----------

const auditDeepDive = arrange(lesson('audit-deep-dive', 'Audit platform: deep dive and follow-up gauntlet', `
## After the 45 minutes

If you have not yet run this case timed, do it first in the [mock interview](/mock): this lesson drills the seams that round probes.

The platform is on the board (Lesson A). Now the interviewer asks the question it was built for: *how do you prove nobody tampered with it?*, then runs the gauntlet: a customer SIEM down for three days, GDPR erasure against an immutable log, and auditing your own support staff.

**Recap.** Every tenant-owned row carries its tenant id, and one repository layer adds the filter, so no query can forget it ([tenant scoping](/lesson/system-design-crud/multi-tenancy/tenant-scoping)). The first item retrieves it for audit search before the deep dive.

### From the answer, worked: proving completeness

\`\`\`js
completenessGaps(
  [{ txId: 'tx1' }, { txId: 'tx2' }, { txId: 'tx2' }, { txId: 'tx3' }],   // from CDC
  [{ txId: 'tx1', kind: 'write' }, { txId: 'tx3', kind: 'write' }, { txId: 'tx9', kind: 'write' }, { txId: 'tx5', kind: 'read' }],
);
// -> { missing: ['tx2'], orphans: ['tx9'], completePct: 66 }
\`\`\`

The mutations come from the database's own change stream, so they cannot be forgotten by application code. \`tx2\` changed two rows but produced no audit event: a code path that skipped the outbox, and the job pages someone. \`tx9\` is the opposite: an audit event for a transaction that never committed, which means some service writes audit events *outside* its transaction. The read event \`tx5\` (someone viewed an export) has no mutation by design, so only write events are compared.

### Deep dive: Merkle batch digests

A hash chain (courses 48 and 20) links each event to the previous one, so appends are serialized and verifying one event means walking the chain. A **Merkle tree** hashes a whole batch (one partition-hour) into a single root:

- leaves are \`sha256(event)\`; each parent is \`sha256(left + right)\`; an odd node is carried up unchanged;
- the **root** is published (digest table, external anchor, the customer's SIEM);
- an **inclusion proof** for one event is the list of sibling hashes from its leaf to the root: about 20 hashes for a million events.

Batches are independent, so 30k events per second hash in parallel; any edit, insertion or deletion inside a batch changes its root.

### Worked example: verifying one event

\`\`\`js
let h = sha(leaf);                              // 1. start from the event itself
for (const p of proof)                          // 2. climb one level per sibling
  h = p.side === 'left' ? sha(p.hash + h) : sha(h + p.hash);
return h === publishedRoot;                     // 3. compare with the published root
\`\`\`

Line 1 hashes the event the customer is holding. Line 2 combines it with each sibling in the right order: the side matters, because \`sha(a + b)\` is not \`sha(b + a)\`. Line 3 compares the result with the root the customer received earlier. If anyone changed the event, or any sibling, the hashes no longer meet at the root.
`, [
  quiz({
    slug: 'quiz-audit-siem-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "A customer\'s SIEM endpoint is down for three days. What happens to their audit export?" Which answer is the senior one?',
    options: [
      'Their cursor stops; events wait in the stream, retained past 3 days; delivery resumes from the cursor.',
      'We retry each webhook five times with backoff and then drop it, logging the failure for the customer to see.',
      'Each customer gets a dedicated broker cluster, so an outage on their side is isolated to their own cluster.',
      'We buffer the undelivered events in the exporter\'s memory and send them all at once when the SIEM is back.',
    ],
    answer: 0,
    hints: ['Where do undelivered events live, and how long can they wait?'],
    explanation: 'The senior answer uses the stream as the buffer: a per-tenant cursor simply stops advancing, retention covers the outage, delivery resumes at-least-once with ids for dedupe, and the catch-up is rate-limited. Dropping after retries breaks completeness; memory buffers die with the process; a broker cluster per customer is over-engineering.',
    skills: ['reliability', 'senior-signals'],
  }),
  flashcard({
    slug: 'card-merkle-vs-chain',
    front: 'Why use Merkle roots per batch instead of one hash chain for an audit log at 30k events per second?',
    back: 'A chain serializes every append (each hash needs the previous one) and proves an event only by walking the chain. Merkle batches hash **in parallel**, produce one publishable root per batch, and prove one event with about **log2(n)** sibling hashes.',
    explanation: 'Both are tamper-evident; the Merkle tree is the one that scales and gives short proofs.'
  }),
  stepsEx({
    slug: 'worked-audit-deep-dive',
    title: 'Deep dive: proving one event',
    prompt: 'A customer asks: "prove that event e3 from 14:00 is in the log and unaltered." Predict each move.',
    steps: [
      { text: 'The 14:00-15:00 partition-hour holds 5 events. Leaves are `sha256` of each serialized event: L1..L5. Level 1 pairs (L1,L2) and (L3,L4); L5 has no partner.',
        question: 'What happens to L5 at level 1?',
        options: ['It is carried up unchanged', 'It is paired with itself and hashed twice', 'It is dropped'], answer: 0 },
      { text: 'Level 1 is `[H12, H34, L5]`; level 2 is `[H1234, L5]`; the root is `sha(H1234 + L5)`. That root was published at 15:05 to the digest table, an external anchor, and the customer\'s SIEM.',
        question: 'Which sibling hashes prove e3 (leaf L3)?',
        options: ['L4 (right), then H12 (left), then L5 (right)', 'Every leaf hash', 'Only the root'], answer: 0 },
      { text: 'The proof is `[{ L4, right }, { H12, left }, { L5, right }]`: three hashes for five events (about 20 for a million). The customer recomputes `sha(sha(H12 + sha(L3 + L4)) + L5)` and compares with the root they already hold.',
        question: 'An insider edits e3 in the store and recomputes the root in the digest table. Is that detected?',
        options: ['Yes: copies outside your control still hold the old root', 'No: the digest table now matches', 'Only if the insider forgets to update the search index too'], answer: 0 },
      { text: 'Tamper evidence depends on **where roots live**: copies outside the operator\'s control make rewriting history detectable. A production tree also prefixes leaf and node hashes differently (as RFC 6962 does) so a node can never be passed off as a leaf; this course keeps the simpler form.' },
    ],
    hints: ['Siblings, from the leaf upward, with their side.'],
    explanation: 'The walkthrough shows the whole value of the structure: one root per batch, a proof of a few hashes, and detection that depends on the root being held by someone other than the operator.'
  }),
  codeEx({
    slug: 'merkle-root',
    title: 'A Merkle root for one batch',
    prompt: "Export `merkleRoot(leaves)` using `createHash` from `node:crypto`. `leaves` are strings (serialized events). Hash each leaf with hex SHA-256. Then repeatedly build the next level: each pair becomes `sha256(left + right)` (concatenated hex strings), and an odd node at the end of a level is carried up unchanged. Return the final hex root, or `null` for no leaves.",
    starter: "import { createHash } from 'node:crypto';\n\nconst sha = (s) => createHash('sha256').update(s).digest('hex');\n\n" + S('merkleRoot(leaves)'),
    solution: SOL_MERKLE,
    tests: [
      t('five events', `${has('merkleRoot')}
        assert.equal(mod.merkleRoot(${JSON.stringify(EVENTS)}), '${rootRef(EVENTS)}');`),
      t('one, two and no events', `${has('merkleRoot')}
        assert.equal(mod.merkleRoot(['solo']), '${rootRef(['solo'])}', 'one leaf: the root is its hash');
        assert.equal(mod.merkleRoot(['a', 'b']), '${rootRef(['a', 'b'])}');
        assert.equal(mod.merkleRoot([]), null);`),
      t('any change to the batch changes the root', `${has('merkleRoot')}
        const base = mod.merkleRoot(${JSON.stringify(EVENTS)});
        assert.equal(base, '${rootRef(EVENTS)}');
        const edited = ${JSON.stringify(EVENTS)}; edited[2] = edited[2].replace('role.grant', 'role.revoke');
        assert.notEqual(mod.merkleRoot(edited), base, 'edit');
        assert.notEqual(mod.merkleRoot(${JSON.stringify(EVENTS)}.slice(0, 4)), base, 'deletion');
        assert.notEqual(mod.merkleRoot([${JSON.stringify(EVENTS)}[1], ${JSON.stringify(EVENTS)}[0], ...${JSON.stringify(EVENTS)}.slice(2)]), base, 'reorder');`),
    ],
    hints: ['Map leaves to hashes first, then loop while the level has more than one node.', 'Step through the level two at a time; `i + 1 < level.length` tells you whether a partner exists.'],
    explanation: 'Each partition-hour produces one 64-character root, no matter how many events it holds, and an edit, deletion or reordering anywhere in the batch changes it. Batches are independent, so hashing parallelizes across partitions, which a single global chain cannot do.',
    skills: ['hashing', 'audit-trail'],
    tier: 'core',
  }),
  codeEx({
    slug: 'inclusion-proof',
    title: 'An inclusion proof',
    prompt: "Export `inclusionProof(leaves, index)` building the same tree as `merkleRoot` (hex SHA-256 leaves; parents `sha256(left + right)`; an odd last node is carried up). Return the sibling hashes from the leaf up to the root as `[{ hash, side }]`, where `side` is `'left'` or `'right'` (where the sibling sits relative to the node being proved). Levels where the node has no sibling (it is carried up) add nothing. Return `null` for an index out of range.",
    starter: "import { createHash } from 'node:crypto';\n\nconst sha = (s) => createHash('sha256').update(s).digest('hex');\n\n" + S('inclusionProof(leaves, index)'),
    solution: SOL_PROOF,
    tests: [
      t('proof for a middle event', `${has('inclusionProof')}
        assert.deepStrictEqual(mod.inclusionProof(${JSON.stringify(EVENTS)}, 2), ${JSON.stringify(proofRef(EVENTS, 2))});`),
      t('the carried-up last event and the first event', `${has('inclusionProof')}
        assert.deepStrictEqual(mod.inclusionProof(${JSON.stringify(EVENTS)}, 4), ${JSON.stringify(proofRef(EVENTS, 4))});
        assert.deepStrictEqual(mod.inclusionProof(${JSON.stringify(EVENTS)}, 0), ${JSON.stringify(proofRef(EVENTS, 0))});`),
      t('every proof verifies against the root', `${has('inclusionProof')}
        const { createHash } = await import('node:crypto');
        const sha = (s) => createHash('sha256').update(s).digest('hex');
        const leaves = ${JSON.stringify([...EVENTS, 'e6|t1|bo|plan.change', 'e7|t2|cy|key.rotate'])};
        for (let i = 0; i < leaves.length; i++) {
          let h = sha(leaves[i]);
          const proof = mod.inclusionProof(leaves, i);
          assert.ok(Array.isArray(proof) && proof.length > 0, 'proof for leaf ' + i);
          for (const p of proof) h = p.side === 'left' ? sha(p.hash + h) : sha(h + p.hash);
          assert.equal(h, '${rootRef([...EVENTS, 'e6|t1|bo|plan.change', 'e7|t2|cy|key.rotate'])}', 'leaf ' + i);
        }
        assert.equal(mod.inclusionProof(leaves, 7), null);`),
    ],
    hints: ['Track the node\'s index at each level: its sibling is `i ^ 1`, and its parent index is `Math.floor(i / 2)`.', 'Build the next level exactly as `merkleRoot` does.'],
    explanation: 'The proof has one entry per level where the node had a partner, so its length is about log2(n): 3 hashes for 5 events, 20 for a million. The carried-up last event in a 5-leaf tree needs only one sibling. The side is part of the proof because hashing is order-sensitive.',
    skills: ['hashing', 'audit-trail'],
  }),
  fnEx({
    slug: 'verify-inclusion',
    title: 'Verify an inclusion proof',
    prompt: "Export `verifyInclusion(leaf, proof, root)` using `createHash` from `node:crypto`. Start from `sha256(leaf)` (hex); for each `{ hash, side }` in order, combine as `sha256(hash + h)` when the sibling is on the `'left'`, else `sha256(h + hash)`. Return whether the result equals `root`.",
    fn: 'verifyInclusion',
    cases: cases(verifyRef, [
      [EVENTS[2], proofRef(EVENTS, 2), rootRef(EVENTS)],
      [EVENTS[2].replace('role.grant', 'role.revoke'), proofRef(EVENTS, 2), rootRef(EVENTS)],
      [EVENTS[4], proofRef(EVENTS, 4), rootRef(EVENTS)],
      [EVENTS[2], proofRef(EVENTS, 2).map((p) => ({ ...p, side: p.side === 'left' ? 'right' : 'left' })), rootRef(EVENTS)],
      [EVENTS[0], proofRef(EVENTS, 0), rootRef(EVENTS.slice(0, 4))],
    ]),
    starter: "import { createHash } from 'node:crypto';\n\nconst sha = (s) => createHash('sha256').update(s).digest('hex');\n\n" + S('verifyInclusion(leaf, proof, root)'),
    solution: SOL_VERIFY,
    hints: ['The side tells you which argument goes first.'],
    explanation: 'Verification needs only the event, a few sibling hashes, and a root the verifier already trusts. An edited event, swapped sides, or a root from a different batch all fail, which is exactly what a customer or auditor checks without access to the rest of the log.',
    skills: ['hashing'],
  }),
  outputEx({
    slug: 'output-tamper',
    title: 'Edit one event, watch the root',
    prompt: 'Predict exactly what is printed.',
    code: code`
      import { createHash } from 'node:crypto';
      const sha = (s) => createHash('sha256').update(s).digest('hex');
      function root(leaves) {
        let level = leaves.map(sha);
        while (level.length > 1) {
          const next = [];
          for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? sha(level[i] + level[i + 1]) : level[i]);
          level = next;
        }
        return level[0];
      }
      const batch = ['e1 grant', 'e2 invite', 'e3 export'];
      const a = root(batch);
      const b = root(['e1 grant', 'e2 invite', 'e3 export']);
      const c = root(['e1 grant', 'e2 INVITE', 'e3 export']);
      console.log('same batch: ' + (a === b));
      console.log('edited batch: ' + (a === c));
      console.log('root length: ' + a.length);
    `,
    hints: ['SHA-256 is deterministic; one changed character changes everything above it.'],
    explanation: 'Recomputing the same batch gives the same root, and a single changed letter gives a different one, which is the whole basis of tamper evidence. A hex SHA-256 root is always 64 characters regardless of batch size.',
    skills: ['hashing'],
  }),
  parsonsEx({
    slug: 'parsons-merkle-level',
    groups: [[4, 5]],
    title: 'Build one level of the tree',
    prompt: 'Arrange the lines into `nextLevel(level, sha)`, which pairs adjacent hashes and carries an odd last hash up unchanged.',
    lines: [
      'function nextLevel(level, sha) {',
      '  const next = [];',
      '  for (let i = 0; i < level.length; i += 2) {',
      '    const left = level[i];',
      '    const right = level[i + 1];',
      '    next.push(right === undefined ? left : sha(left + right));',
      '  }',
      '  return next;',
      '}',
    ],
    distractors: ['  for (let i = 0; i < level.length; i++) {'],
    hints: ['The loop steps two at a time.'],
    explanation: 'Stepping by two visits each pair once; a missing right partner means the node is carried up. The distractor steps by one, so every hash is paired twice and the level does not shrink by half.',
    skills: ['hashing'],
  }),
  matchEx({
    slug: 'match-audit-gauntlet',
    title: 'Gauntlet: first move',
    prompt: 'Match each follow-up with the first move of a good answer.',
    pairs: [
      ['"A customer\'s SIEM is down for 3 days"', 'Pause that tenant\'s cursor; resume later'],
      ['"A user invokes GDPR erasure"', 'Erase the pseudonym mapping, keep events'],
      ['"Support staff read customer data"', 'Audit support access, show it to customers'],
      ['"We need a new event type"', 'Versioned event schema, additive fields'],
      ['"Prove this event is unaltered"', 'Inclusion proof against a published root'],
    ],
    hints: ['Each first move keeps the log append-only.'],
    explanation: 'None of the gauntlet answers edits or deletes events in place; they pause, pseudonymize, add events, or prove. That consistency is what keeps the log trustworthy.',
  }),
  quiz({
    slug: 'quiz-audit-gdpr',
    title: 'Erasure vs an immutable log',
    prompt: 'A user exercises their right to erasure, but the audit log is append-only and covered by published Merkle roots. What is the usual design?',
    options: [
      'Events keep a pseudonymous actor id; the mapping to the person is erased (course 58)',
      'Delete the user\'s events, recompute every affected Merkle root, and republish the new roots with a change notice',
      'Refuse the request because audit logs are exempt from everything',
      'Replace the user\'s name in each event with asterisks',
    ],
    answer: 0,
    hints: ['Which design leaves the hashed bytes unchanged?'],
    explanation: 'If events only ever contained a pseudonymous id, erasing the mapping removes the personal link without changing a single hashed byte, so every root stays valid. Editing events in place breaks the digests that make the log trustworthy. Whether audit retention outranks erasure is a legal question; the design should make either answer possible.'
  }),
  writtenEx({
    slug: 'written-audit-support',
    title: 'Gauntlet: auditing your own support staff',
    difficulty: 2,
    prompt: 'Interviewer: **"Enterprise customers ask: when your support engineers look at our workspace, how do we know? Extend the audit platform to cover that."** (6 to 10 sentences.) Course 59 owns the access-control side (who may access and how); focus on the audit trail.',
    starter: 'What gets recorded:\n\nWhere it lives:\n\nWhat the customer sees:\n\nHow it stays complete:\n',
    solution:
      'Every support action against customer data produces an audit event in the customer\'s own tenant stream, with actor type "vendor-support", the engineer\'s pseudonymous id, the ticket or approval id that justified the access, and the specific resource and action (viewed invoice 7, impersonated user 42). The events are written by the support tooling in the same transaction as the access grant or impersonation session start, through the same outbox as product events, so they are covered by the same reconciliation and Merkle digests. Customers see them in their audit UI with a filter for vendor access and receive them in their SIEM export, so they can alert on it themselves. Read access matters here even though reads are usually not audited, so support views are logged as read events with the request id. To keep it complete, the support tool only reaches customer data through an access service that refuses requests without an active grant, so there is no side door to forget.',
    rubric: rubric([
      ['mid-tenant-stream', 'Mid bar: Writes support actions into the customer\'s own audit stream, visible in their UI and SIEM.'],
      ['mid-justification', 'Mid bar: Records the justification (ticket or approval id) and the exact resource and action.'],
      ['mid-reads', 'Mid bar: Audits reads by support staff, not only writes.'],
      ['senior-same-pipeline', 'Senior bar: Uses the same outbox, reconciliation and digests so vendor events are as trustworthy as product events.'],
      ['senior-no-side-door', 'Senior bar: Routes all support access through one access service so completeness is enforceable.'],
    ]),
    hints: ['The customer wants to see it in the same place as their own events.'],
    explanation: 'This follow-up tests whether the audit platform treats the operator as just another actor. The senior moves make vendor access go through the same trustworthy pipeline and remove the side doors that would make completeness unenforceable.' + BAR + REVEAL_DEEP,
    skills: ['authorization', 'audit-trail'],
    reviewOf: ref(M, 'audit-deep-dive', 'written-audit-gdpr'),
  }),
  writtenEx({
    slug: 'written-audit-gdpr',
    title: 'Senior follow-up: erasure meets tamper evidence',
    prompt: 'Interviewer: **"A former employee of a customer invokes their right to erasure. Your audit log is append-only, its Merkle roots are already in the customer\'s SIEM, and the customer\'s compliance team needs the log to stay complete for 7 years. What do you do, and what would you have designed differently from day one?"** (8 to 12 sentences.)',
    starter: 'The conflict:\n\nWhat the system does:\n\nWhat stays provable:\n\nDay-one design:\n\nWho decides:\n',
    solution:
      'The conflict is real: erasure asks us to remove personal data, while the customer\'s compliance needs and the published roots require that events never change. The resolution is to separate identity from events. If events store only a pseudonymous actor id (a random id per person per tenant) and the mapping from that id to name and email lives in a separate identity table, then erasure deletes the mapping row (or, if identity data is encrypted per person, destroys that key, the crypto-shredding mechanism from course 58). Every event, and therefore every leaf hash and published root, stays byte-for-byte the same, so the log remains provably complete; it just says "actor p_81f2 did X" with nobody able to resolve p_81f2.\n' +
      'Free-text fields are the trap: if events copied names or emails into a description, those bytes are inside the hashes. Day one, I would make the event schema typed (actor id, resource id, action, structured diff of non-personal fields) and forbid free-text PII, with a schema check at the outbox. IP addresses are personal data too; I would store them in the identity side or truncate them.\n' +
      'Who decides: whether audit retention under the customer\'s legal obligation outranks the erasure request is a legal decision for the customer (they are usually the controller), so the product exposes the mechanism (erase mapping) and records an audit event for the erasure itself, without the personal data.\n' +
      'If PII already leaked into hashed fields, the honest option is to redact and re-issue the affected batch roots with a signed statement of why, which the customer can verify against their SIEM copies.',
    rubric: rubric([
      ['mid-pseudonym', 'Mid bar: Stores pseudonymous actor ids in events and personal data in a separate mapping.'],
      ['mid-erase-mapping', 'Mid bar: Erases the mapping (or shreds its key, citing course 58) instead of editing events.'],
      ['mid-roots-valid', 'Mid bar: Explains why published roots stay valid when no hashed byte changes.'],
      ['senior-free-text', 'Senior bar: Identifies free-text and IP fields as the trap and enforces a typed, PII-free schema at the outbox.'],
      ['senior-controller', 'Senior bar: Separates the legal decision (customer as controller) from the mechanism, and audits the erasure itself.'],
      ['senior-leak-plan', 'Senior bar: Has an honest plan for PII already inside hashed data (redact, re-issue roots with a signed statement).'],
    ]),
    hints: ['What can change without changing any hashed byte?', 'What fields could already contain personal data?'],
    explanation: 'This is a senior-loop favorite because two correct requirements collide. The strong answer resolves it structurally (identity separated from events), finds the leak path (free text), and is honest about who makes the legal call and what to do if the design was not ready.' + BAR,
    skills: ['senior-signals', 'privacy-engineering'],
  }),
  retrieve('system-design-crud/multi-tenancy/tenant-scoped-repository', quiz({
    slug: 'retrieve-audit-tenant',
    title: 'Search inside one workspace',
    tier: 'core',
    prompt: 'The audit search API serves 5k tenants from shared partitions. What guarantees a query never returns another tenant\'s events?',
    options: [
      'The UI only shows the search box to users who belong to the workspace',
      'Every event row carries tenant_id, and one repository function adds the tenant filter to every query',
      'Each handler remembers to add WHERE tenant_id = ? to its query, checked in code review',
      'Events are encrypted, so another tenant\'s rows would be unreadable anyway',
    ],
    answer: 1,
    hints: ['Which option still holds when a new endpoint is written next month?'],
    explanation: 'Isolation belongs in one place: the repository (or row-level security) adds the tenant filter, so no handler can forget it, and the (tenant, at) index inside each partition makes that filter fast. Hiding the UI or trusting review leaves the next endpoint exposed; encryption does not stop a query from returning rows.',
    skills: ['multi-tenancy'],
  })),
  retrieve('design-follow-ups/operability/alert-on-absence', stepsEx({
    slug: 'followups-audit',
    title: 'Three follow-ups: operability, scale, whale tenant',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, operability.** "A new service ships and forgets to write audit events. How do you find out before the auditor does?"',
        question: 'Which signal catches it?',
        options: ['Transactions with no audit event, from the reconciliation', 'An error-rate alert on the audit stream, which would spike when events go missing', 'A code-review checklist item'], answer: 0 },
      { text: 'A missing event raises no error anywhere, so alert on absence: the reconciliation job counts committed transactions with no audit event per service and pages on any non-zero count. **Follow-up 2, scale.** "Volume grows tenfold, to 300k events per second at peak."',
        question: 'What changes first?',
        options: ['Ingest throughput and the hot tier', 'Switch to one global hash chain so every event is verifiable in order', 'Nothing, because partitions scale forever'], answer: 0 },
      { text: 'Time partitions and per-batch digests already parallelize; what grows is ingest (more stream partitions, more appenders) and the 90-day hot tier, roughly 950 TB, which pushes older data to a cheaper tier with a slower query SLA stated in the product. **Follow-up 3, whale tenant.** "One customer produces 40% of all events."',
        question: 'What protects the other tenants?',
        options: ['Per-tenant ingest quotas and its own stream partitions', 'A bigger shared database server sized for that customer\'s peak and the busiest day of the year', 'Dropping some of that customer\'s events'], answer: 0 },
      { text: 'Give the whale its own stream partitions and export cursor, cap its share of shared appenders, and offer a dedicated store if it keeps growing; never drop events, because completeness is the product.' },
    ],
    hints: ['Silence needs an absence alert, growth hits ingest first, and a whale gets its own lanes.'],
    explanation: 'Operability means detecting what produces no error, scale means naming the first thing to saturate, and a whale tenant is contained by quotas and partitions. The [mock interview](/mock) injects follow-ups like these mid-answer.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'explain-audit-merkle',
    title: 'Explain it back: tamper evidence',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: how does the platform let a customer prove the log was not altered, and why batch digests instead of one global hash chain?',
    solution: 'Integrity claims need cryptographic evidence, so each partition-hour gets a Merkle root published outside our control; an edit anywhere changes the root, and an inclusion proof verifies one event. One global chain would serialize 30k events per second, while independent batches hash in parallel.',
    rubric: rubric([
      ['why', 'Gives the why: an integrity claim needs cryptographic evidence, not access controls.'],
      ['roots', 'Publishes per-batch Merkle roots outside the operator\'s control, with inclusion proofs.'],
      ['not-chain', 'Explains why not one global chain: it serializes writes at this rate.'],
    ]),
    hints: ['What can the customer check without trusting you, and what does a single chain cost?'],
    explanation: 'The honest guarantee is tamper *evidence*: an insider can still try to change a row, but cannot make the published roots agree. Batching is what keeps that affordable at 30k events per second.',
    skills: ['hashing', 'audit-trail'],
  }),
]), ['retrieve-audit-tenant', 'quiz-audit-siem-senior', 'worked-audit-deep-dive', 'merkle-root', 'inclusion-proof', 'verify-inclusion', 'output-tamper', 'parsons-merkle-level', 'match-audit-gauntlet', 'followups-audit', 'quiz-audit-gdpr', 'written-audit-support', 'written-audit-gdpr', 'explain-audit-merkle', 'card-merkle-vs-chain']);

export default module_(M, 'Case 5: Audit & Compliance Platform', [auditAnswer, auditDeepDive]);
