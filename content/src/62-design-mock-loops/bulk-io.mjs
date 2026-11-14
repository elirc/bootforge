import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, fillEx, matchEx, stepsEx, estimateEx, retrieve, code } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { t, has, ref, S, rubric, BAR, load, cases, workTheCase, arrange, clarifySteps, DB, PLAIN } from './_mock.mjs';

const M = 'bulk-io';

// ---------- solutions (also build-time references) ----------

const SOL_CHUNKS = code`
  export function planChunks(totalRows, chunkSize, maxChunks) {
    const size = Math.max(chunkSize, Math.ceil(totalRows / maxChunks));
    const chunks = [];
    for (let start = 0, index = 0; start < totalRows; start += size, index++) {
      chunks.push({ index, start, end: Math.min(totalRows, start + size) });
    }
    return { chunkSize: size, chunks };
  }
`;
const chunksRef = load(SOL_CHUNKS, 'planChunks');

const SOL_RESUME = code`
  export function resumeFrom(totalChunks, checkpoints, totalRows) {
    const done = new Map();
    for (const c of checkpoints) if (!done.has(c.chunk)) done.set(c.chunk, c.rows);
    const todo = [];
    for (let i = 0; i < totalChunks; i++) if (!done.has(i)) todo.push(i);
    const rowsDone = [...done.values()].reduce((s, n) => s + n, 0);
    return { todo, rowsDone, percent: totalRows === 0 ? 100 : Math.floor((rowsDone * 100) / totalRows), complete: todo.length === 0 };
  }
`;
const resumeRef = load(SOL_RESUME, 'resumeFrom');

const SOL_IMPORT = code`
  export function resumableImport(db, importId, rows, { chunkSize, crashAt = null }) {
    const chunks = Math.ceil(rows.length / chunkSize);
    const done = db.prepare('SELECT 1 FROM import_checkpoints WHERE import_id = ? AND chunk = ?');
    const find = db.prepare('SELECT email, name FROM contacts WHERE external_id = ?');
    const insert = db.prepare('INSERT INTO contacts (external_id, email, name) VALUES (?, ?, ?)');
    const update = db.prepare('UPDATE contacts SET email = ?, name = ? WHERE external_id = ?');
    const mark = db.prepare('INSERT INTO import_checkpoints (import_id, chunk, created, updated, unchanged) VALUES (?, ?, ?, ?, ?)');
    let skipped = 0;
    for (let i = 0; i < chunks; i++) {
      if (done.get(importId, i)) { skipped++; continue; }
      const slice = rows.slice(i * chunkSize, (i + 1) * chunkSize);
      let created = 0;
      let updated = 0;
      let unchanged = 0;
      db.exec('BEGIN');
      try {
        slice.forEach((r, j) => {
          const cur = find.get(r.externalId);
          if (!cur) { insert.run(r.externalId, r.email, r.name); created++; }
          else if (cur.email !== r.email || cur.name !== r.name) { update.run(r.email, r.name, r.externalId); updated++; }
          else unchanged++;
          if (crashAt && crashAt.chunk === i && crashAt.row === j) throw new Error('crash');
        });
        mark.run(importId, i, created, updated, unchanged);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }
    const sum = db.prepare('SELECT COALESCE(SUM(created), 0) AS created, COALESCE(SUM(updated), 0) AS updated, COALESCE(SUM(unchanged), 0) AS unchanged FROM import_checkpoints WHERE import_id = ?').get(importId);
    return { chunks, skipped, created: sum.created, updated: sum.updated, unchanged: sum.unchanged };
  }
`;

const SOL_DECIDE = code`
  export function upsertDecision(existing, row, { mode, blanks }) {
    if (existing === null) {
      if (mode === 'update') return { action: 'skip', reason: 'not-found', fields: [] };
      return { action: 'create', reason: null, fields: Object.keys(row).filter((k) => k !== 'externalId').sort() };
    }
    if (mode === 'add') return { action: 'skip', reason: 'exists', fields: [] };
    const fields = Object.keys(row)
      .filter((k) => k !== 'externalId')
      .filter((k) => !(row[k] === '' && blanks === 'keep'))
      .filter((k) => row[k] !== existing[k])
      .sort();
    return fields.length ? { action: 'update', reason: null, fields } : { action: 'unchanged', reason: null, fields: [] };
  }
`;
const decideRef = load(SOL_DECIDE, 'upsertDecision');

const SOL_UNDO = code`
  export function undoPlan(log, current) {
    const same = (a, b) => {
      if (a === null || b === null) return a === b;
      const ka = Object.keys(a);
      return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
    };
    const rows = { ...current };
    const ops = [];
    const conflicts = [];
    for (let i = log.length - 1; i >= 0; i--) {
      const e = log[i];
      const now = rows[e.externalId] ?? null;
      if (!same(now, e.after)) {
        if (!conflicts.includes(e.externalId)) conflicts.push(e.externalId);
        continue;
      }
      if (e.op === 'create') {
        delete rows[e.externalId];
        ops.push({ op: 'delete', externalId: e.externalId });
      } else {
        rows[e.externalId] = e.before;
        ops.push({ op: 'restore', externalId: e.externalId, values: e.before });
      }
    }
    return { ops, conflicts };
  }
`;
const undoRef = load(SOL_UNDO, 'undoPlan');

const SOL_ETA = code`
  export function importEta(samples, totalRows) {
    const last = samples[samples.length - 1];
    const first = samples[0];
    const seconds = (last.at - first.at) / 1000;
    const rate = seconds > 0 ? (last.rowsDone - first.rowsDone) / seconds : 0;
    const remaining = totalRows - last.rowsDone;
    return {
      percent: Math.floor((last.rowsDone * 100) / totalRows),
      rowsPerSec: Math.round(rate),
      etaSec: remaining === 0 ? 0 : rate > 0 ? Math.ceil(remaining / rate) : null,
    };
  }
`;
const etaRef = load(SOL_ETA, 'importEta');

const SCHEMA = "CREATE TABLE contacts (external_id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL); CREATE TABLE import_checkpoints (import_id TEXT NOT NULL, chunk INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, unchanged INTEGER NOT NULL, PRIMARY KEY (import_id, chunk));";
const PRE = `${DB} ${PLAIN} db.exec(${JSON.stringify(SCHEMA)}); const fresh = () => { const d = new DatabaseSync(':memory:'); d.exec(${JSON.stringify(SCHEMA)}); return d; }; const dump = (d) => plain(d.prepare('SELECT external_id, email, name FROM contacts ORDER BY external_id').all()); const rowsOf = (n, tag) => Array.from({ length: n }, (_, i) => ({ externalId: 'c' + String(i).padStart(3, '0'), email: 'c' + i + '@' + tag + '.test', name: 'Contact ' + i }));`;

// ---------- Lesson A ----------

const REVEAL_ANSWER = `

**After your attempt: what this answer had to cover**

#### Hidden requirements

- Row-level validation with a downloadable error report; **partial success** is fine.
- Re-uploading the same file must not create duplicates.
- A worker crash at row 1.2M must not restart from zero or apply rows twice.
- One tenant's 2M-row import must not starve everyone else.
- Exports are consistent snapshots.

#### The answer in outline

The browser uploads **directly to object storage** with a signed URL (the API never streams 2 GB). An \`imports\` row records the file, mapping and status. Workers stream-parse the file in **chunks** of a few thousand rows. Each chunk runs in one database transaction: validate (course 48's rules), **upsert by a natural key** (external id or email), and write a **checkpoint row** for (import, chunk) with its counts. A crash rolls back the open chunk; a restart skips chunks that have checkpoints. Progress and the final report are sums over checkpoints.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "a background job imports the file" | signed-URL upload, streamed parse, chunks as the unit of work and scheduling |
| "use upserts" | upsert by natural key plus a checkpoint in the same transaction, so resume is exact |
| "show progress" | progress and the report are sums over checkpoints, so they survive crashes |
| "queue imports" | per-tenant concurrency caps with fair scheduling across tenants (cite 31/40) |

#### Common mistakes

- Streaming the 2 GB upload through the API servers.
- One giant transaction for the whole file: hours of locks and a total rollback on any crash.
- Progress counters kept in worker memory.
- Treating a re-upload as new rows because the key is a generated id instead of the customer's id.
`;

const REVEAL_DEEP = `

**After your attempt: what this answer had to cover**

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "upsert by email" | mode (add / update / upsert) and a blank-cell policy, chosen by the customer per import |
| "we can delete the imported rows" | a per-import change log; reverse only unmodified rows; list conflicts |
| "exports read the table" | an as-of snapshot with keyset paging, and an expiring link (course 32) |
| "error report CSV" | error reports contain PII: same retention and access rules as the data |

#### Common mistakes

- Treating blank cells as "clear this field" and wiping data customers never meant to touch.
- Undo that deletes every row the import touched, including ones edited since.
- OFFSET-paginated exports that skip or duplicate rows as data changes.
- Error-report files kept forever in a public-ish bucket.
`;

const importAnswer = arrange(lesson('import-answer', 'Bulk import: the 45-minute answer', `
## The prompt

**Interviewer:** "Customers upload CSVs of up to 2 million contacts to import into their account, and can export all their contacts at any time. Design it."

**What you already know:** the inventory-api project's CSV import step parsed CSV, mapped headers, validated rows and produced an import report with a dry run; courses 31 and 40 built fair per-tenant scheduling. This case cites those and drills what none of them did: an import that is **resumable and idempotent at 2 million rows**.

**Recap.** Long data jobs run in small batches, each one idempotent and resumable from a durable cursor, so a crash costs one batch ([backfills and flags](/lesson/system-design-crud/schema-evolution/backfills-flags)). Slow work leaves the request: the API answers 202 with a job id and a worker does the rest ([request vs job](/lesson/background-jobs/foundations/request-vs-job)). The first two items retrieve both before the case starts.

### Numbers (the interviewer's answer when you ask about scale)

500 imports a day; p95 is 200k rows, the worst case 2M rows of about 1 KB each; one worker upserts about 2,000 rows per second; exports go up to 5M rows.

${workTheCase('bulk-io')}
`, [
  quiz({
    slug: 'quiz-import-clarify',
    title: 'The clarifying question that changes the design',
    prompt: 'Interviewer: "Questions?" Which question changes the import design the most?',
    options: [
      'When a row matches a contact, update, skip, or create?',
      'Should the upload button be blue or green?',
      'Do customers prefer commas or semicolons in their CSVs?',
      'How many people work on the contacts team?',
    ],
    answer: 0,
    hints: ['Which answer decides the key and the write?'],
    explanation: 'The matching rule defines the natural key and the upsert semantics, which in turn make re-uploads idempotent and crash recovery exact. Delimiters matter to the parser (course 48), not to the architecture.'
  }),
  flashcard({
    slug: 'card-import-checkpoint',
    front: 'Why must the import checkpoint be written in the same transaction as the chunk\'s rows?',
    back: 'So they commit or roll back together. A crash before commit loses both and the chunk is redone exactly once; a checkpoint written separately can disagree with the rows and corrupt the counts after resume.',
    explanation: 'This is the transactional-outbox idea applied to progress: state and the record of the state change move atomically.',
    skills: ['sql-transactions'],
  }),
  stepsEx({
    slug: 'worked-import-answer',
    title: 'Reveal: the model answer, step by step',
    prompt: 'After your own mock answer: walk through the model 45-minute import answer and compare it with yours. Predict each move.',
    steps: [
      { text: '**Requirements.** Upload CSVs up to 2M rows, import into the account, export any time. Hidden: row-level errors with a report, partial success, idempotent re-upload, crash-safe resume, fairness across tenants, consistent exports.',
        question: 'How does a 2 GB file reach the system?',
        options: ['Browser to object storage, signed URL', 'Through the API servers as a multipart upload', 'As a base64 JSON body'], answer: 0 },
      { text: '**Numbers.** 500 imports a day at p95 200k rows is about 100M rows a day. At 2,000 rows per second per worker, a p95 import takes under 2 minutes and the 2M-row worst case about 17 minutes; a handful of workers covers the day.',
        question: 'What is the unit of work a worker processes and checkpoints?',
        options: ['A chunk of a few thousand rows', 'The whole file, so a failure rolls everything back', 'A single row'], answer: 0 },
      { text: '**Data.** `imports` (id, tenant, file key, mapping, status), `import_checkpoints` (import_id, chunk, created, updated, unchanged, errors) with primary key (import_id, chunk), `import_errors` (row number, field, message), and `contacts` with `UNIQUE (tenant_id, external_id)`.',
        question: 'The worker crashes halfway through chunk 600 of 1,000. What happens on restart?',
        options: ['Chunk 600 was rolled back; the restart skips chunks with checkpoints and redoes 600', 'The import starts over from chunk 0', 'Chunk 600 is marked failed and skipped'], answer: 0 },
      { text: '**Flow.** Upload completes, the API creates the import and enqueues it. A worker streams the file, and per chunk: validate rows (course 48), upsert valid ones by external id, record errors, write the checkpoint, commit. Progress is the sum over checkpoints.',
        question: 'The same customer re-uploads the same file next week. What happens to their contacts?',
        options: ['Rows match by external id and are unchanged', 'All contacts are created again', 'The import is rejected because its checksum matches an earlier file'], answer: 0 },
      { text: '**Fairness.** One tenant\'s 2M rows is 1,000 chunks. Chunks, not imports, are scheduled: each tenant has a concurrency cap (say 2 chunks at once) and workers pick the next chunk round-robin across tenants (courses 31 and 40 built this scheduler). Small imports finish quickly even during a giant one.',
        question: 'How should a 5M-row export see a consistent snapshot while users keep editing?',
        options: ['A fixed as-of point plus keyset pagination', 'OFFSET pagination, accepting the odd duplicate', 'Lock the contacts table for the length of the export'], answer: 0 },
      { text: '**Exports and wrap-up, senior extension.** Exports run as jobs (course 32\'s `run-export-job`): a keyset scan pinned to an as-of point writes the file to object storage and returns a signed, expiring link. Error reports contain customer data, so they get the same retention and access rules as the contacts. Name what you skipped: column-mapping UI, undo.' },
    ],
    hints: ['Upload path, chunk transaction, resume, fairness, export.'],
    explanation: 'The answer is anchored on one mechanism, the chunk transaction with a checkpoint, and everything else (resume, progress, report, fairness) is derived from chunks. That is what makes it feel designed rather than listed.',
    skills: ['system-design', 'background-jobs'],
  }),
  stepsEx({
    slug: 'clarify-import',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Customers of our CRM import contacts from CSV files of up to 2 million rows, and export them too. Design import and export. Questions?"', [
      { options: ['If some rows in a file are invalid, should the whole import fail?', 'Should the upload button be blue or green?', 'Do customers prefer commas or semicolons?'], answer: 0,
        ask: 'If some rows in a file are invalid, should the whole import fail?',
        reply: 'No. Import the good rows and give the customer a downloadable report of the bad ones, with the row number and the reason. Partial success is fine.' },
      { options: ['How many people work on the contacts team today?', 'What if a customer uploads the same file twice?', 'Which CSV library does the backend use for parsing, and is it streaming?'], answer: 1,
        ask: 'What if a customer uploads the same file twice?',
        reply: 'They do it all the time, usually after fixing a few rows. A second upload must not create duplicate contacts.' },
      { options: ['Workers get redeployed during the day: what if one dies halfway through a big file?', 'Can the import page show a progress bar?', 'Is there a maximum column count?'], answer: 0,
        ask: 'Workers get redeployed during the day: what if one dies halfway through a big file?',
        reply: 'That happens. A crash at row 1.2 million must not start over from zero, and it must not apply any row twice.' },
      { options: ['Should the import email include a summary chart of created and updated rows?', 'Do imports from different customers share the same workers?', 'Are file names shown in the audit log?'], answer: 1,
        ask: 'Do imports from different customers share the same workers?',
        reply: 'Yes, one pool. Last quarter one customer\'s 2-million-row import blocked everyone else\'s small imports for an hour.' },
      { options: ['Can customers keep editing contacts while an export runs?', 'Should exports be zipped?', 'Which time zone goes in the export file name, the customer\'s or ours?'], answer: 0,
        ask: 'Can customers keep editing contacts while an export runs?',
        reply: 'Yes, and the export must still be a consistent picture of the data, with no row twice and none missing.' },
    ], '**What you surfaced:** partial success with a row report, idempotent re-uploads, resume after a crash without double-applying rows, fairness across tenants, and consistent exports under live edits. Each one becomes a chunk transaction, a natural key, a checkpoint, a scheduler rule or an as-of read.'),
    hints: ['Ask what happens on bad rows, repeats, crashes, shared capacity and concurrent edits.'],
    explanation: 'These five questions change the pipeline; colours, separators and file names do not. The timed [mock interview](/mock) scores which of these hidden requirements you find on your own.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-crud/schema-evolution/batched-resumable-backfills', quiz({
    slug: 'retrieve-import-batches',
    title: 'A long data job that crashes',
    tier: 'core',
    prompt: 'A job must write 2 million rows and the worker may be redeployed at any moment. Which shape makes a crash cost the least?',
    options: [
      'One transaction for the whole file, so a crash rolls everything back cleanly and nothing is half done',
      'Batches of a few thousand rows, each committed with a durable cursor, each safe to redo',
      'Rows written one by one with no transaction, retried from the start on a crash',
      'Keep the position in the worker\'s memory and hand it to the next worker during a graceful shutdown',
    ],
    answer: 1,
    hints: ['How much work is lost, and how much is applied twice, on a crash?'],
    explanation: 'Small idempotent batches with a durable cursor lose at most one batch and never double-apply a row. One giant transaction holds locks for minutes and throws away an hour of work on a crash; row by row with a restart duplicates everything already done; memory dies with the worker, which is exactly the case to survive.',
    skills: ['background-jobs'],
  })),
  retrieve('background-jobs/foundations/when-to-background', quiz({
    slug: 'retrieve-import-202',
    title: 'Where does the import run?',
    prompt: 'A customer clicks "Import" on a 2-million-row file. What should the HTTP request do?',
    options: [
      'Parse and insert every row before responding, so the customer sees the final counts immediately',
      'Answer 202 with an import id; a background worker processes the file and reports progress',
      'Keep the connection open with a streaming response until the last row is written',
      'Reject files over 10k rows so every import fits inside one request',
    ],
    answer: 1,
    hints: ['How long is 2 million rows at 2,000 per second?'],
    explanation: 'Seventeen minutes of work does not belong in a request: timeouts, redeploys and retries would all restart it. The request records the import and answers 202 with its id; workers do the chunks, and the client polls or subscribes for progress.',
    skills: ['background-jobs'],
  })),
  estimateEx({
    slug: 'est-import-minutes',
    title: 'Estimate the worst-case import',
    tier: 'core',
    prompt: 'From the numbers in the lesson: the worst-case file has 2M rows, and one worker upserts about 2,000 rows per second. **Estimate how long that import takes on one worker, in minutes.**',
    unit: 'minutes',
    answer: 17,
    chain: '- 2,000,000 rows / 2,000 rows per second = 1,000 s\n- 1,000 s ≈ 17 minutes',
    decides: 'Total daily volume fits one worker, but a single big import is long enough to need chunks, checkpoints and per-tenant scheduling: the problem is latency and fairness for one import, not throughput.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-import',
    title: 'Draw the import pipeline',
    tier: 'core',
    prompt: 'Draw import with the parts below (not every part belongs). The browser uploads the file straight to object storage, so no server buffers it. The API records the import and enqueues chunks, and no request waits for the import to run. Workers stream chunks from object storage and commit each chunk\'s rows and checkpoint together in the contacts database.',
    parts: [['web', 'client', 'Browser'], ['api', 'service', 'Import API'], ['files', 'db', 'Object storage'], ['chunks', 'queue', 'Chunk queue'],
      ['workers', 'worker', 'Import workers'], ['contacts', 'db', 'Contacts DB (rows + checkpoints)'], ['proxy', 'service', 'Upload proxy (buffers the file)']],
    constraints: [
      { rule: 'edge', from: 'web', to: 'files', label: 'The browser uploads straight to object storage' },
      { rule: 'absent', node: 'proxy', label: 'No server buffers the whole file' },
      { rule: 'edge', from: 'api', to: 'chunks', label: 'The API enqueues chunks instead of importing' },
      { rule: 'noPath', from: 'api', to: 'workers', mode: 'sync', label: 'No request waits for the import to run' },
      { rule: 'path', from: 'chunks', to: 'workers', label: 'Workers take chunks from the queue' },
      { rule: 'edge', from: 'workers', to: 'files', label: 'Workers stream the file from object storage' },
      { rule: 'edge', from: 'workers', to: 'contacts', label: 'Workers commit rows and checkpoints to the contacts database' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['web', 'api', 'files', 'chunks', 'workers', 'contacts'], flows: [
      ['web', 'api', 'sync', 'start import, get a signed URL'], ['web', 'files', 'sync', 'PUT the file (signed URL)'],
      ['api', 'chunks', 'async', 'enqueue chunks'], ['chunks', 'workers', 'async', 'next chunk, fair per tenant'],
      ['workers', 'files', 'sync', 'read a byte range'], ['workers', 'contacts', 'sync', 'upsert rows + checkpoint in one transaction']] },
    hints: ['Where does a 2 GB file go first, and who is allowed to wait for it?'],
    explanation: 'Signed-URL uploads keep 2 GB files off the API servers. The API only records the import and enqueues chunks, so the request returns at once with an import id. Each worker reads a byte range, upserts by external id, and writes the chunk checkpoint in the same transaction, which is what makes a crash resume without gaps or double-applied rows.',
    skills: ['system-design', 'background-jobs'],
  }),
  fnEx({
    slug: 'plan-chunks',
    title: 'Plan the chunks',
    prompt: 'Export `planChunks(totalRows, chunkSize, maxChunks)`. If `totalRows / chunkSize` would need more than `maxChunks` chunks, grow the size to `Math.ceil(totalRows / maxChunks)`. Return `{ chunkSize, chunks }` where `chunks` are `{ index, start, end }` with 0-based `start`, exclusive `end`, and a shorter last chunk if needed. No rows means no chunks.',
    fn: 'planChunks',
    cases: cases(chunksRef, [[10500, 2000, 100], [2000000, 1000, 8], [0, 1000, 10], [999, 1000, 10]]),
    starter: S('planChunks(totalRows, chunkSize, maxChunks)'),
    solution: SOL_CHUNKS,
    hints: ['Pick the size first, then loop `start` from 0 by that size.'],
    explanation: 'Chunks bound the work lost to a crash and the length of each transaction. Capping their number (the test caps a 2M-row file at 8 chunks of 250,000; a production cap would be more like 500 chunks of 4,000) keeps the checkpoint table and the scheduler queue small for huge files while small files keep small, quick chunks.',
    skills: ['background-jobs'],
  }),
  fnEx({
    slug: 'resume-from',
    title: 'Resume from checkpoints',
    prompt: 'Export `resumeFrom(totalChunks, checkpoints, totalRows)`. `checkpoints` are rows `{ chunk, rows }` read from the checkpoint table; chunks may have finished out of order (several workers), and a log may list a chunk twice (count it once, first entry wins). Return `{ todo, rowsDone, percent, complete }`: `todo` lists unfinished chunk indexes ascending, `rowsDone` sums rows of finished chunks, `percent = Math.floor(rowsDone * 100 / totalRows)` (100 when `totalRows` is 0), `complete` is whether nothing is left.',
    fn: 'resumeFrom',
    cases: cases(resumeRef, [
      [5, [{ chunk: 0, rows: 1000 }, { chunk: 1, rows: 1000 }, { chunk: 3, rows: 1000 }], 4500],
      [3, [{ chunk: 2, rows: 50 }, { chunk: 0, rows: 100 }, { chunk: 2, rows: 50 }, { chunk: 1, rows: 100 }], 250],
      [4, [], 4000],
      [0, [], 0],
    ]),
    starter: S('resumeFrom(totalChunks, checkpoints, totalRows)'),
    solution: SOL_RESUME,
    hints: ['A Map from chunk to rows handles duplicates and out-of-order finishes.'],
    explanation: 'Resume state is derived entirely from durable checkpoints, never from worker memory, so any worker can pick up any import. Out-of-order completion is normal with parallel chunk workers: chunk 3 can be done while 2 is not, so "the last finished chunk" is the wrong cursor.',
    skills: ['background-jobs', 'idempotency'],
    reviewOf: ref(M, 'import-answer', 'resumable-import'),
    tier: 'core',
  }),
  outputEx({
    slug: 'output-reupload',
    title: 'Upload, crash, resume, re-upload',
    prompt: 'A tiny upsert-by-key importer runs three times. Predict exactly what is printed.',
    code: code`
      const store = new Map();
      function run(rows) {
        const counts = { created: 0, updated: 0, unchanged: 0 };
        for (const r of rows) {
          const cur = store.get(r.id);
          if (!cur) counts.created++;
          else if (cur !== r.email) counts.updated++;
          else counts.unchanged++;
          store.set(r.id, r.email);
        }
        return JSON.stringify(counts);
      }
      const file = [{ id: 'c1', email: 'a@x' }, { id: 'c2', email: 'b@x' }, { id: 'c3', email: 'c@x' }];
      console.log(run(file.slice(0, 2)));
      console.log(run(file));
      console.log(run([{ id: 'c1', email: 'a@x' }, { id: 'c2', email: 'B@x' }]));
      console.log(store.size);
    `,
    hints: ['The second run replays the first two rows.'],
    explanation: 'The second run (a resume without checkpoints) replays c1 and c2 as unchanged and creates only c3. The third run updates c2 because its email changed. Upsert-by-key keeps the data right; checkpoints are what keep the counts right, because without them the replayed rows inflate "unchanged".',
    skills: ['idempotency'],
  }),
  matchEx({
    slug: 'match-import-parts',
    title: 'Import components',
    prompt: 'Match each component with the job it does.',
    pairs: [
      ['Signed upload URL', 'Keep 2 GB files off the API servers'],
      ['Chunk transaction', 'Rows and progress commit together'],
      ['`UNIQUE (tenant_id, external_id)`', 'Re-uploads do not duplicate'],
      ['Checkpoint table', 'Resume after a worker crash'],
      ['Per-tenant chunk cap', 'One import cannot starve others'],
      ['Error rows with row numbers', 'Downloadable error report'],
    ],
    hints: ['Upload path, correctness, idempotency, recovery, fairness, feedback.'],
    explanation: 'Each component exists for one hidden requirement. The chunk transaction and checkpoint table together are the mechanism this case is about.',
  }),
  quiz({
    slug: 'quiz-import-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "A worker dies at row 1.2M of a 2M-row import. What happens?" Which answer is the senior one?',
    options: [
      'The open chunk rolls back with its checkpoint; another worker resumes there; counts stay exact.',
      'We restart the whole import from row 0; upserts by external id keep the data correct, so it simply takes longer.',
      'Rows stream through an exactly-once message broker into a distributed database, so a crash loses nothing.',
      'The import runs in one transaction for the whole file, so the crash rolls everything back and it is clean.',
    ],
    answer: 0,
    hints: ['Which answer keeps both the data and the report correct without redoing the work?'],
    explanation: 'The senior answer recovers exactly: chunk-level atomicity means nothing partial survives, and checkpoints let any worker continue where the last one stopped. Restarting from zero is safe for data but wastes 17 minutes and inflates counts; one giant transaction holds locks for the whole import; an exactly-once broker pipeline is over-engineered and still needs the same checkpoint idea.',
    skills: ['sql-transactions', 'senior-signals'],
  }),
  parsonsEx({
    slug: 'parsons-chunk-tx',
    title: 'One chunk, one transaction',
    prompt: 'Arrange the lines into `importChunk(db, importId, index, rows, upsert)`, which applies a chunk and its checkpoint atomically and leaves the connection usable on failure.',
    lines: [
      'function importChunk(db, importId, index, rows, upsert) {',
      "  db.exec('BEGIN');",
      '  try {',
      '    const created = rows.filter((r) => upsert(db, r) === \'created\').length;',
      "    db.prepare('INSERT INTO import_checkpoints (import_id, chunk, created) VALUES (?, ?, ?)').run(importId, index, created);",
      "    db.exec('COMMIT');",
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ['  } finally {'],
    hints: ['The checkpoint is written before COMMIT, inside the try.'],
    explanation: 'BEGIN, the upserts, the checkpoint insert, then COMMIT: all inside `try`, so any failure rolls back both the rows and the checkpoint, and rethrowing lets the job runner retry. The `finally` distractor would run cleanup even after a failure, the shape that commits half a chunk without its checkpoint.',
    skills: ['sql-transactions'],
  }),
  writtenEx({
    slug: 'written-import-mock',
    title: 'Mock: the full import answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Customers upload CSVs of up to 2 million contacts to import into their account, and can export all their contacts at any time. 500 imports a day, p95 200k rows. Design it."**\n\nWrite your 45-minute answer in 12 to 15 sentences: requirements (stated and hidden), numbers, upload path, data model, the import flow and crash recovery, fairness, exports, and what you would deep-dive next.',
    starter: 'Requirements:\n\nNumbers:\n\nUpload:\n\nData model:\n\nImport flow and recovery:\n\nFairness:\n\nExports:\n\nNext deep dive:\n',
    solution:
      'Requirements: upload and import up to 2M contacts, export any time; hidden: row-level validation with an error report and partial success, idempotent re-uploads, crash-safe resume, fairness across tenants, and consistent exports.\n' +
      'Numbers: 500 imports a day at p95 200k rows is about 100M rows a day, which a few workers handle; the worst case is a 2 GB file that takes about 17 minutes on one worker at 2,000 rows per second.\n' +
      'Upload: the browser gets a signed URL and uploads straight to object storage; the API then creates an imports row (tenant, file key, column mapping, status) and enqueues it.\n' +
      'Data model: contacts with UNIQUE (tenant_id, external_id); import_checkpoints keyed by (import_id, chunk) with created, updated, unchanged and error counts; import_errors with row number, field and message.\n' +
      'Flow: a worker streams the file and processes chunks of a few thousand rows. Each chunk is one transaction: validate rows with the course 48 rules, upsert valid rows by external id, insert error rows, insert the checkpoint, commit. A crash rolls back the open chunk; any worker resumes by skipping chunks that have checkpoints, and progress and the report are sums over checkpoints, so they are exact after a crash.\n' +
      'Fairness: chunks are scheduled, not whole imports; each tenant may run two chunks at once and workers pick tenants round-robin (the course 31/40 scheduler), so small imports are not stuck behind a 2M-row one.\n' +
      'Exports: an export job pinned to an as-of point reads contacts with keyset pagination, writes the file to object storage, and returns an expiring signed link (course 32 run-export-job).\n' +
      'Next deep dive: what "matching" means (create vs update vs skip, blank cells), and how to undo an import.',
    rubric: rubric([
      ['mid-hidden', 'Mid bar: Surfaces partial success with an error report, idempotent re-upload, crash recovery, fairness, and consistent exports.'],
      ['mid-upload', 'Mid bar: Uploads directly to object storage via a signed URL and processes asynchronously.'],
      ['mid-upsert-key', 'Mid bar: Upserts by a natural key with a unique constraint so re-uploads do not duplicate.'],
      ['mid-chunks', 'Mid bar: Processes in chunks with a checkpoint per chunk and resumes from checkpoints.'],
      ['senior-same-tx', 'Senior bar: Writes each checkpoint in the same transaction as its rows and derives progress and the report from checkpoints.'],
      ['senior-fair-chunks', 'Senior bar: Schedules chunks fairly across tenants with a per-tenant cap, citing an existing scheduler.'],
      ['senior-export-snapshot', 'Senior bar: Pins exports to an as-of point with keyset pagination and delivers via an expiring link.'],
    ]),
    hints: ['Name the unit of work early; everything else hangs off it.'],
    explanation: 'Strong answers pick the chunk as the unit of atomicity, recovery and scheduling, and show the checkpoint living in the same transaction as the rows. The senior items are exactly the places where a design that "uses upserts" still gets counts, fairness or export consistency wrong.' + BAR + REVEAL_ANSWER,
    skills: ['system-design', 'background-jobs'],
  }),
  codeEx({
    slug: 'resumable-import',
    title: 'Challenge: a resumable import on real SQLite',
    difficulty: 3,
    prompt: 'Export `resumableImport(db, importId, rows, { chunkSize, crashAt })`. `db` is a real `node:sqlite` database with:\n\n' +
      '```sql\ncontacts (external_id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL)\nimport_checkpoints (import_id TEXT, chunk INTEGER, created INTEGER, updated INTEGER, unchanged INTEGER, PRIMARY KEY (import_id, chunk))\n```\n\n' +
      '`rows` are `{ externalId, email, name }`; chunk `i` is `rows.slice(i * chunkSize, (i + 1) * chunkSize)`. For each chunk in order:\n\n' +
      '1. If a checkpoint for `(importId, i)` exists, skip it (count it in `skipped`).\n' +
      '2. Otherwise, in **one transaction**: for each row, insert it if the external id is new (created), update email and name if either differs (updated), else count it unchanged; then insert the checkpoint with the three counts; commit.\n' +
      '3. `crashAt` (optional) is `{ chunk, row }`: right after handling that row (0-based in the chunk), throw `new Error(\'crash\')`. Any error must roll the chunk back and be rethrown, leaving the connection usable.\n\n' +
      'Return `{ chunks, skipped, created, updated, unchanged }`, where the three counts are **sums over all checkpoints of this import** (so a resumed import reports the same totals as an uninterrupted one).\n\nSQLite here is real, not simulated. One in-memory connection stands in for the production database, so concurrent chunk workers are not modeled.',
    starter: S('resumableImport(db, importId, rows, { chunkSize, crashAt })'),
    solution: SOL_IMPORT,
    tests: [
      t('an uninterrupted import', `${PRE}
        ${has('resumableImport')}
        const rows = rowsOf(7, 'v1');
        assert.deepStrictEqual(mod.resumableImport(db, 'imp1', rows, { chunkSize: 3 }), { chunks: 3, skipped: 0, created: 7, updated: 0, unchanged: 0 });
        assert.equal(dump(db).length, 7);
        assert.deepStrictEqual(plain(db.prepare('SELECT chunk, created FROM import_checkpoints ORDER BY chunk').all()), [{ chunk: 0, created: 3 }, { chunk: 1, created: 3 }, { chunk: 2, created: 1 }]);`),
      t('a crash mid-chunk rolls back, and resume matches an uninterrupted run', `${PRE}
        ${has('resumableImport')}
        const rows = rowsOf(8, 'v1');
        assert.throws(() => mod.resumableImport(db, 'imp1', rows, { chunkSize: 3, crashAt: { chunk: 1, row: 1 } }), /crash/);
        assert.equal(dump(db).length, 3, 'only chunk 0 survived');
        assert.deepStrictEqual(plain(db.prepare('SELECT chunk FROM import_checkpoints').all()), [{ chunk: 0 }]);
        db.exec('BEGIN'); db.exec('ROLLBACK');
        const resumed = mod.resumableImport(db, 'imp1', rows, { chunkSize: 3 });
        assert.deepStrictEqual(resumed, { chunks: 3, skipped: 1, created: 8, updated: 0, unchanged: 0 });
        const other = fresh();
        mod.resumableImport(other, 'imp1', rows, { chunkSize: 3 });
        assert.deepStrictEqual(dump(db), dump(other), 'same final state as an uninterrupted import');`),
      t('re-running a finished import changes nothing', `${PRE}
        ${has('resumableImport')}
        const rows = rowsOf(5, 'v1');
        mod.resumableImport(db, 'imp1', rows, { chunkSize: 2 });
        const before = dump(db);
        assert.deepStrictEqual(mod.resumableImport(db, 'imp1', rows, { chunkSize: 2 }), { chunks: 3, skipped: 3, created: 5, updated: 0, unchanged: 0 });
        assert.deepStrictEqual(dump(db), before);`),
      t('a re-upload under a new import id is idempotent, and edits are updates', `${PRE}
        ${has('resumableImport')}
        mod.resumableImport(db, 'imp1', rowsOf(4, 'v1'), { chunkSize: 4 });
        assert.deepStrictEqual(mod.resumableImport(db, 'imp2', rowsOf(4, 'v1'), { chunkSize: 4 }), { chunks: 1, skipped: 0, created: 0, updated: 0, unchanged: 4 });
        const edited = rowsOf(5, 'v1');
        edited[1] = { ...edited[1], name: 'Renamed' };
        assert.deepStrictEqual(mod.resumableImport(db, 'imp3', edited, { chunkSize: 2 }), { chunks: 3, skipped: 0, created: 1, updated: 1, unchanged: 3 });
        assert.equal(plain(db.prepare("SELECT name FROM contacts WHERE external_id = 'c001'").get()).name, 'Renamed');`),
    ],
    hints: ['Prepare the statements once; check the checkpoint before opening a transaction.', 'BEGIN, rows, checkpoint INSERT, COMMIT inside try; ROLLBACK and rethrow in catch.', 'Compute the returned counts with SUM over this import\'s checkpoints.'],
    explanation: 'Real SQLite makes the guarantee concrete: the crash in chunk 1 leaves no trace of its first rows because they were inside the rolled-back transaction, and the resume skips chunk 0 by its checkpoint. Because the report sums checkpoints rather than counting in memory, the resumed import reports 8 created, exactly like the uninterrupted one, and a re-upload is all "unchanged". This merges the idempotent chunk writer and the resume logic into the one mechanism the case depends on.',
    skills: ['sql-transactions', 'idempotency'],
  }),
  writtenEx({
    slug: 'explain-import-checkpoint',
    title: 'Explain it back: the checkpoint and its rows',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why is each chunk\'s checkpoint written in the same transaction as the chunk\'s rows, and what happens when a worker dies mid-chunk?',
    solution: 'The checkpoint is the resume cursor, so it must commit exactly when the rows commit: then a chunk is either fully applied and marked done, or neither. A worker that dies mid-chunk rolls back both, and the next worker redoes only that chunk, so nothing is skipped or applied twice.',
    rubric: rubric([
      ['same-tx', 'Commits the rows and the checkpoint together in one transaction.'],
      ['crash', 'Says a mid-chunk crash rolls back both and only that chunk is redone.'],
      ['why', 'Gives the why: this is what makes a reliable import resume without gaps or duplicates.'],
    ]),
    hints: ['What goes wrong if the checkpoint commits first, or last in a separate transaction?'],
    explanation: 'A checkpoint written before the rows can skip a chunk; one written after, separately, can redo a committed chunk. Same transaction removes both windows, and upserts by external id make a redone chunk harmless anyway.',
    skills: ['background-jobs', 'idempotency'],
  }),
]), ['retrieve-import-batches', 'clarify-import', 'retrieve-import-202', 'est-import-minutes', 'diagram-import', 'plan-chunks', 'resume-from', 'output-reupload', 'quiz-import-clarify', 'match-import-parts', 'quiz-import-senior', 'parsons-chunk-tx', 'written-import-mock', 'worked-import-answer', 'explain-import-checkpoint', 'card-import-checkpoint', 'resumable-import']);

// ---------- Lesson B ----------

const importDeepDive = arrange(lesson('import-deep-dive', 'Bulk import: deep dive and follow-up gauntlet', `
## After the 45 minutes

If you have not yet run this case timed, do it first in the [mock interview](/mock): this lesson drills the seams that round probes.

The import pipeline is on the board (Lesson A). The interviewer now asks what "matching" really means, how a customer undoes a bad import, how progress is reported, and how exports stay consistent. Exports are deliberately an answer-shape topic here: the mechanism is a background job that reads at a fixed as-of point with keyset pagination.

**Recap.** One tenant must not take every worker: bound concurrency per worker and per tenant ([concurrency limits](/lesson/background-jobs/queues-workers/concurrency-limits)), and watch the age of the oldest job, because age, not depth, says users are waiting ([job observability](/lesson/background-jobs/outbox-observability/job-observability)). The first two items retrieve both before the fairness follow-up.

### From the answer, worked: the chunk transaction

\`\`\`js
db.exec('BEGIN');
for (const r of chunk) upsert(db, r);                 // 1. idempotent by external id
db.prepare('INSERT INTO import_checkpoints VALUES (?, ?, ?)').run(importId, i, counts); // 2.
db.exec('COMMIT');                                     // 3. rows and checkpoint together
\`\`\`

Line 1 makes replaying a row harmless: the second time it is "unchanged". Line 2 records that this chunk is done *inside the same transaction* as its rows. Line 3 commits both or neither: if the worker dies before \`COMMIT\`, the chunk's rows and its checkpoint vanish together, so the restart redoes exactly that chunk. If the checkpoint were written after the commit, a crash in between would leave rows without a checkpoint and the counts would be wrong on resume.

### Deep dive 1: create, update, or skip

"Upsert" hides product decisions. An **add-only** import skips existing contacts; an **update-only** import skips unknown ones; an **upsert** does both. And blank cells: does an empty phone column mean "clear the phone" or "leave it alone"? Most products default to *keep*, because spreadsheets are full of blanks.

### Deep dive 2: undo

If each import records a change log (\`create\` with the new row, \`update\` with before and after), undo walks it **backwards** and reverses each change, but only where the current row still equals what the import wrote. Rows edited since are **conflicts** for a human to resolve, never silently overwritten.

### Deep dive 3: progress you can trust

Progress comes from checkpoints, so an ETA is just the rate between two progress samples.

### Worked example: undo with a conflict

\`\`\`js
const log = [
  { externalId: 'c1', op: 'create', before: null, after: { phone: '111' } },
  { externalId: 'c2', op: 'update', before: { phone: '222' }, after: { phone: '999' } },
];
undoPlan(log, { c1: { phone: '111' }, c2: { phone: '555' } });
// -> ops: [{ op: 'delete', externalId: 'c1' }], conflicts: ['c2']
\`\`\`

Walking backwards, \`c2\` comes first: the import set its phone to 999, but someone has since changed it to 555, so restoring 222 would destroy their edit: conflict. \`c1\` still holds exactly what the import created, so it is deleted.
`, [
  quiz({
    slug: 'quiz-import-fairness-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "One tenant starts a 2M-row import and every other tenant\'s small import is stuck behind it. Fix it." Which answer is the senior one?',
    options: [
      'Schedule chunks, not imports: a per-tenant cap and round-robin across tenants.',
      'Autoscale more workers onto the shared FIFO queue until the big import finishes fast enough not to block anyone else.',
      'Give each tenant a dedicated worker cluster and database so one tenant can never affect another.',
      'Reject any import larger than 100k rows and ask customers to split their files into smaller pieces.',
    ],
    answer: 0,
    hints: ['What is the unit the scheduler should see?'],
    explanation: 'Because the import is already chunked, fairness is a scheduling policy over chunks: cap each tenant\'s concurrency and rotate across tenants, reusing the fair-order and round-robin schedulers from courses 31 and 40. More workers only helps until the next huge import; per-tenant clusters are over-engineering; a size limit pushes the problem onto customers.',
    skills: ['background-jobs', 'senior-signals'],
  }),
  flashcard({
    slug: 'card-export-snapshot',
    front: 'How does a 5M-row export stay consistent while users keep editing contacts?',
    back: 'Pin it to an **as-of point** (a snapshot transaction, or a version or `updated_at` cutoff with history) and read with **keyset pagination** (`WHERE id > ? ORDER BY id LIMIT n`). Deliver the file through an expiring signed link (course 32\'s export job).',
    explanation: 'OFFSET pagination over a changing table skips and duplicates rows; a keyset cursor over a fixed snapshot does not.'
  }),
  stepsEx({
    slug: 'worked-import-deep-dive',
    title: 'Deep dive: matching rules and blank cells',
    prompt: 'The interviewer asks what happens when an imported row matches an existing contact. Predict each move.',
    steps: [
      { text: 'Existing contact c7: `{ email: "ana@x.test", phone: "555-0100", title: "CTO" }`. The CSV row for c7: `{ email: "ana@x.test", phone: "", title: "CEO" }`. The import mode is upsert.',
        question: 'With the common default blank-cell policy, what changes?',
        options: ['Only the title; the phone is kept', 'The title, and the phone is cleared to match the blank cell', 'Nothing, because the email matches'], answer: 0 },
      { text: 'Blank means *keep* by default, so only `title` changes. A customer who really wants to clear phones chooses the *clear* policy explicitly in the import screen. The decision for each row is `update` with `fields: ["title"]`, and that field list goes into the change log.',
        question: 'Now the mode is add-only. What happens to c7?',
        options: ['It is skipped as already existing', 'It is updated anyway', 'A second c7 is created'], answer: 0 },
      { text: 'Add-only skips existing rows (reason `exists`) and update-only skips unknown ones (reason `not-found`). Both skip reasons go to the import report, so the customer can see why 3,000 rows did nothing.',
        question: 'Where should the matching mode and blank policy be stored?',
        options: ['On the import record, so a resume uses the same rules', 'In the worker\'s environment variables, read at start-up', 'Nowhere; they are applied in the browser'], answer: 0 },
      { text: 'The mode lives on the `imports` row next to the column mapping, so resume, undo and support all see the same rules the import ran with. This is the same pinning idea as the approval engine pinning a workflow version (case 6).' },
    ],
    hints: ['"Upsert" is three product decisions in a trench coat.'],
    explanation: 'Matching semantics are where imports surprise customers. Making the mode and blank policy explicit, stored with the import, turns surprises into documented, auditable behavior.'
  }),
  fnEx({
    slug: 'upsert-decision',
    title: 'Create, update, skip, or leave alone',
    prompt: "Export `upsertDecision(existing, row, { mode, blanks })`. `existing` is the current contact (a flat object) or `null`; `row` is the imported row (it has `externalId` plus data fields); `mode` is `'add' | 'update' | 'upsert'`; `blanks` is `'keep' | 'clear'`. Return `{ action, reason, fields }`:\n\n- No existing contact: `'update'` mode gives `{ action: 'skip', reason: 'not-found', fields: [] }`; otherwise `{ action: 'create', reason: null, fields }` with all data fields of `row` (sorted, without `externalId`).\n- Existing contact and `'add'` mode: `{ action: 'skip', reason: 'exists', fields: [] }`.\n- Otherwise compare each data field of `row`; with `blanks: 'keep'`, an empty-string cell is ignored. Changed fields (sorted) give `{ action: 'update', reason: null, fields }`, none give `{ action: 'unchanged', reason: null, fields: [] }`.",
    fn: 'upsertDecision',
    cases: cases(decideRef, [
      [{ email: 'ana@x.test', phone: '555-0100', title: 'CTO' }, { externalId: 'c7', email: 'ana@x.test', phone: '', title: 'CEO' }, { mode: 'upsert', blanks: 'keep' }],
      [{ email: 'ana@x.test', phone: '555-0100', title: 'CTO' }, { externalId: 'c7', email: 'ana@x.test', phone: '', title: 'CEO' }, { mode: 'upsert', blanks: 'clear' }],
      [{ email: 'ana@x.test', phone: '555-0100', title: 'CTO' }, { externalId: 'c7', email: 'ana@x.test', phone: '555-0100', title: 'CTO' }, { mode: 'upsert', blanks: 'keep' }],
      [{ email: 'ana@x.test', phone: '555-0100', title: 'CTO' }, { externalId: 'c7', email: 'new@x.test', phone: '1', title: 'CTO' }, { mode: 'add', blanks: 'keep' }],
      [null, { externalId: 'c9', title: 'VP', email: 'bo@x.test' }, { mode: 'upsert', blanks: 'keep' }],
      [null, { externalId: 'c9', title: 'VP', email: 'bo@x.test' }, { mode: 'update', blanks: 'keep' }],
    ]),
    starter: S('upsertDecision(existing, row, { mode, blanks })'),
    solution: SOL_DECIDE,
    hints: ['Handle the missing-contact cases first, then add-only, then the field comparison.'],
    explanation: 'The decision is pure and per row, so it runs inside the chunk transaction and its `fields` list feeds the change log for undo. With the default *keep* policy, the blank phone in the first case does not wipe the stored number; the *clear* policy turns the same row into a two-field update.',
    skills: ['crud-validation', 'data-transformation'],
    tier: 'core',
  }),
  fnEx({
    slug: 'undo-plan',
    title: 'Plan an import undo',
    prompt: "Export `undoPlan(log, current)`. `log` lists the import's changes in order: `{ externalId, op: 'create' | 'update', before, after }` (`before` is `null` for creates; rows are flat objects). `current` maps external id to the contact as it is now (missing = deleted). Walk the log **backwards** on a working copy of `current`:\n\n- If the working row is not equal to `after` (same keys, same values; a missing row equals only `null`), the contact changed since the import: add its id to `conflicts` once and skip.\n- A `create` becomes `{ op: 'delete', externalId }` (and removes it from the copy); an `update` becomes `{ op: 'restore', externalId, values: before }` (and sets the copy to `before`).\n\nReturn `{ ops, conflicts }`.",
    fn: 'undoPlan',
    cases: cases(undoRef, [
      [[{ externalId: 'c1', op: 'create', before: null, after: { phone: '111' } }, { externalId: 'c2', op: 'update', before: { phone: '222' }, after: { phone: '999' } }], { c1: { phone: '111' }, c2: { phone: '555' } }],
      [[{ externalId: 'c3', op: 'create', before: null, after: { phone: '1' } }, { externalId: 'c3', op: 'update', before: { phone: '1' }, after: { phone: '2' } }, { externalId: 'c4', op: 'update', before: { phone: '7' }, after: { phone: '8' } }], { c3: { phone: '2' }, c4: { phone: '8' } }],
      [[{ externalId: 'c5', op: 'create', before: null, after: { phone: '5' } }, { externalId: 'c5', op: 'update', before: { phone: '5' }, after: { phone: '6' } }], { c5: { phone: '9' } }],
      [[{ externalId: 'c6', op: 'create', before: null, after: { phone: '6' } }], {}],
    ]),
    starter: S('undoPlan(log, current)'),
    solution: SOL_UNDO,
    hints: ['Copy `current` and apply each reversal to the copy so later (earlier-in-log) entries see the effect.', 'Compare rows key by key; `JSON.stringify` breaks if key order differs.'],
    explanation: 'Walking backwards with a working copy handles a contact the import created and then updated: undo restores the first value, then deletes it. Anything edited since the import (c2, c5) is a conflict, and a contact someone already deleted (c6) is too, because "the import\'s result" is no longer what is there. A human decides conflicts; the plan never overwrites someone\'s work.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'import-eta',
    title: 'A progress endpoint with an ETA',
    prompt: 'Export `importEta(samples, totalRows)`. `samples` are progress readings `{ at, rowsDone }` (ms, ascending, at least one) computed from checkpoints. With the rate from the first to the last sample in rows per second, return `{ percent, rowsPerSec, etaSec }`: `percent = Math.floor(lastRowsDone * 100 / totalRows)`; `rowsPerSec` is the rate rounded; `etaSec` is 0 when done, `null` when the rate is 0 (or only one sample), else `Math.ceil(remaining / rate)`.',
    fn: 'importEta',
    cases: cases(etaRef, [
      [[{ at: 0, rowsDone: 0 }, { at: 30000, rowsDone: 60000 }, { at: 60000, rowsDone: 120000 }], 2000000],
      [[{ at: 1000, rowsDone: 500 }], 1000],
      [[{ at: 0, rowsDone: 900 }, { at: 10000, rowsDone: 900 }], 1000],
      [[{ at: 0, rowsDone: 0 }, { at: 5000, rowsDone: 1000 }], 1000],
      [[{ at: 0, rowsDone: 0 }, { at: 500, rowsDone: 1000 }], 3000],
      [[{ at: 0, rowsDone: 0 }, { at: 4000, rowsDone: 2 }], 10],
    ]),
    starter: S('importEta(samples, totalRows)'),
    solution: SOL_ETA,
    hints: ['Use the unrounded rate for the ETA.'],
    explanation: 'Because `rowsDone` comes from durable checkpoints, the progress bar survives worker crashes and never jumps backwards. A stalled import (no progress between samples) reports `null` instead of an infinite or made-up ETA, which is also the signal to alert on.',
    skills: ['observability'],
  }),
  outputEx({
    slug: 'output-undo-order',
    title: 'Why undo walks backwards',
    prompt: 'An import created c1 and then, from a later row with the same id, updated it. Predict exactly what is printed.',
    code: code`
      const log = [
        { id: 'c1', op: 'create', before: null, after: 'v1' },
        { id: 'c1', op: 'update', before: 'v1', after: 'v2' },
      ];
      function undo(order) {
        let row = 'v2';
        const out = [];
        for (const e of order) {
          if (row !== e.after) { out.push('conflict ' + e.op); continue; }
          row = e.op === 'create' ? null : e.before;
          out.push(e.op === 'create' ? 'delete' : 'restore ' + e.before);
        }
        return out.join(', ') + ' => ' + row;
      }
      console.log('forward:  ' + undo(log));
      console.log('backward: ' + undo([...log].reverse()));
    `,
    hints: ['Forward order checks the create first, while the row still holds v2.'],
    explanation: 'Forward, the create looks like a conflict (the row is v2, not v1), and then the update restores v1, leaving a contact the import created. Backward, the update restores v1 and then the create deletes it, so the undo is complete. Reversal order is what makes multi-step changes undoable.',
  }),
  spotEx({
    slug: 'spot-resume-last-chunk',
    title: 'The last chunk is never imported',
    prompt: 'An import of 4,500 rows in chunks of 1,000 crashed during its last chunk. After resume it reports "complete" and the import report shows 4,000 rows; the last 500 contacts are missing. Click the buggy line.',
    code: code`
      function resumeFrom(totalChunks, checkpoints) {
        const done = new Set(checkpoints.map((c) => c.chunk));
        const todo = [];
        for (let i = 0; i < totalChunks - 1; i++) {
          if (!done.has(i)) todo.push(i);
        }
        return { todo, complete: todo.length === 0 };
      }`,
    bugLines: [4],
    hints: ['How many chunks does a 4,500-row file have, and which index does the loop never visit?'],
    explanation: 'Five chunks have indexes 0-4, but the loop stops at `i < totalChunks - 1`, so chunk 4 is never checked. When chunk 4 is the one that crashed, `todo` is empty and the import is wrongly declared complete. The bound must be `i < totalChunks`.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-upsert-sql',
    title: 'The upsert statement',
    prompt: 'Complete the SQLite upsert that inserts a contact or updates its email when the external id already exists.',
    template: "INSERT INTO contacts (external_id, email) VALUES (?, ?)\nON ___ (external_id) DO ___ SET email = ___.email;",
    blanks: [['CONFLICT', 'conflict'], ['UPDATE', 'update'], ['excluded', 'EXCLUDED']],
    hints: ['The conflict target is the unique column; the new values live in a special table name.'],
    explanation: '`ON CONFLICT (external_id) DO UPDATE SET email = excluded.email` is the database-level upsert; `excluded` refers to the row that failed to insert. It relies on the unique constraint on the natural key, which is the same constraint that makes re-uploads idempotent.',
    skills: ['sql-transactions'],
  }),
  matchEx({
    slug: 'match-import-gauntlet',
    title: 'Gauntlet: first move',
    prompt: 'Match each follow-up with the first move of a good answer.',
    pairs: [
      ['"Customers want to map their own columns"', 'Store the mapping on the import record'],
      ['"A customer uploads a 20 GB file"', 'Same pipeline; raise limits, stream, chunk'],
      ['"Undo yesterday\'s import"', 'Reverse the change log, list conflicts'],
      ['"Error reports contain PII"', 'Same retention and access as the data'],
      ['"Export 50M rows"', 'Keyset scan from a snapshot or replica'],
    ],
    hints: ['Most first moves reuse the existing pipeline with one new rule.'],
    explanation: 'A design built around chunks, natural keys, and a per-import record absorbs most follow-ups with small additions. Large exports move off the primary onto a snapshot or replica.',
  }),
  quiz({
    slug: 'quiz-twenty-gb',
    title: 'A 20 GB upload',
    prompt: 'A customer uploads a 20 GB CSV, ten times the largest file you planned for. Which part of the design must change?',
    options: [
      'Mostly limits: uploads already go to object storage and parsing streams',
      'The API servers need much more memory and disk to buffer the whole upload before handing it to a worker',
      'The whole import must now run in one transaction',
      'The file must be loaded into the database before parsing',
    ],
    answer: 0,
    hints: ['Which components ever hold the whole file?'],
    explanation: 'Nothing in the design holds the whole file: the browser writes to object storage and the worker streams chunks. A 20 GB file changes the chunk-count cap, the ETA, and maybe per-tenant limits, which is exactly the property a streaming design should have.',
  }),
  writtenEx({
    slug: 'written-import-export',
    title: 'Gauntlet: a consistent export',
    difficulty: 2,
    prompt: 'Interviewer: **"An enterprise customer exports 5M contacts every night for their warehouse, while their team keeps editing during the export. They complained that a contact appeared twice and another was missing. Explain why, and design the export so it cannot happen."** (6 to 10 sentences.)',
    starter: 'Why it happened:\n\nThe fixed design:\n\nDelivery:\n\nLoad on the primary:\n',
    solution:
      'The old export almost certainly used OFFSET pagination over a table that was changing: a contact inserted or moved earlier in the sort order shifts every later page by one, so one row is read twice, and a deletion shifts pages the other way so one row is skipped. The fix has two parts. First, keyset pagination: each page is WHERE id > last_id ORDER BY id LIMIT 5000, so a page boundary is a value, not a position. Second, pin the export to one point in time: either run it inside a single repeatable-read snapshot on a replica, or filter by a version or updated_at cutoff recorded when the export started and read older versions from history for rows changed since. The job writes the file to object storage in parts and returns a signed link that expires (course 32\'s export job is the mechanism). To protect the primary, nightly enterprise exports read from a replica or a recent snapshot, and the job checkpoints its last id so a crash resumes instead of restarting.',
    rubric: rubric([
      ['mid-offset-cause', 'Mid bar: Explains that OFFSET pagination over changing data skips and duplicates rows.'],
      ['mid-keyset', 'Mid bar: Uses keyset pagination on a stable unique key.'],
      ['mid-delivery', 'Mid bar: Writes the file asynchronously and delivers it via an expiring link.'],
      ['senior-as-of', 'Senior bar: Pins the export to a single as-of point (snapshot transaction or version cutoff).'],
      ['senior-replica-resume', 'Senior bar: Moves the read off the primary and checkpoints the cursor so the export resumes.'],
    ]),
    hints: ['A page boundary should be a value, not a position.'],
    explanation: 'The export follow-up tests whether you can explain an anomaly from first principles and then fix both its cause (OFFSET) and the deeper consistency issue (no single point in time). The mechanism is course 32\'s; the answer here is the shape.' + BAR + REVEAL_DEEP,
    skills: ['pagination', 'consistency'],
    reviewOf: ref(M, 'import-deep-dive', 'written-import-undo'),
  }),
  writtenEx({
    slug: 'written-import-undo',
    title: 'Senior follow-up: undo the wrong file',
    prompt: 'Interviewer: **"A customer imported the wrong file on Monday: it overwrote phone numbers on 300k contacts and created 40k junk contacts. They noticed on Wednesday, after their sales team had edited a few thousand of those contacts. They want Monday undone. What does your system do, and what would you have designed differently if you had known this would happen?"** (8 to 12 sentences.)',
    starter: 'What the system can do today:\n\nConflicts:\n\nExecuting the undo:\n\nWhat I would design differently:\n',
    solution:
      'If imports record a change log (one row per changed contact with before and after values for the fields the import wrote), undo is a job that walks Monday\'s log backwards: junk contacts the import created are deleted if they still look exactly as imported, and overwritten phones are restored to their before value if the field still holds the imported value.\n' +
      'Conflicts are the few thousand contacts edited since Monday. I would not overwrite them: the undo produces a conflict list, shown in the UI with "import set X, someone later set Y, before the import it was Z", and the customer chooses per contact or in bulk. Comparing per field rather than per row reduces conflicts: a sales rep changing a title does not block restoring the phone.\n' +
      'Execution: the undo is itself an import-like job, chunked, checkpointed and idempotent, with its own change log, so it can be resumed and even undone. It runs with a dry-run first ("will restore 296,800 phones, delete 39,950 contacts, 3,250 need review") that the customer approves.\n' +
      'Designing ahead: keep change logs for a bounded window (say 30 days, then drop them, because they contain PII and cost storage); offer a preview step before any import that overwrites existing fields ("this file will change 300k phone numbers"), and make overwrite-existing an explicit choice rather than the default. For very large imports, a staged import (write to a shadow table, show a diff, then apply) is worth the extra cost.',
    rubric: rubric([
      ['mid-change-log', 'Mid bar: Relies on a per-import change log with before and after values.'],
      ['mid-reverse', 'Mid bar: Reverses creates and updates in reverse order, only where the data still matches the import.'],
      ['mid-conflicts', 'Mid bar: Surfaces edited-since contacts as conflicts for the customer instead of overwriting them.'],
      ['senior-field-level', 'Senior bar: Compares per field to shrink the conflict set, and runs the undo as a resumable, dry-run-first job.'],
      ['senior-retention', 'Senior bar: Bounds change-log retention because it holds PII, and names the cost.'],
      ['senior-prevention', 'Senior bar: Proposes prevention: an overwrite preview or staged import with a diff before applying.'],
    ]),
    hints: ['What data must exist on Monday for Wednesday\'s undo to be possible?', 'Whose edits must never be lost?'],
    explanation: 'This follow-up rewards designing for reversibility: a change log, conflict-aware reversal, and an undo that is itself a safe job. Senior answers also think about the cost of keeping that history (PII, storage) and about preventing the incident with a preview.' + BAR,
    skills: ['senior-signals', 'data-lifecycle'],
  }),
  retrieve('background-jobs/queues-workers/bounded-fair-concurrency', quiz({
    slug: 'retrieve-import-fair',
    title: 'One tenant, every worker',
    tier: 'core',
    prompt: 'One tenant starts a 2-million-row import and its 400 chunks fill the shared queue. Thirty other tenants have small imports waiting. What keeps their wait short?',
    options: [
      'Add workers until the queue drains, since more capacity always clears a backlog',
      'A cap on in-flight chunks per tenant, with workers taking chunks round-robin across tenants',
      'Process the queue strictly in arrival order, so every tenant is treated the same',
      'Pause the big import at night',
    ],
    answer: 1,
    hints: ['Fair to whom: the first arrival, or every tenant?'],
    explanation: 'FIFO is "fair" to the first arrival and unfair to everyone behind it. A per-tenant cap bounds how many workers one tenant holds, and round-robin across tenants means a small import waits for at most one chunk per busy tenant. Autoscaling helps throughput but still serves the backlog first.',
    skills: ['background-jobs'],
  })),
  retrieve('background-jobs/outbox-observability/watch-oldest-age', quiz({
    slug: 'retrieve-import-age',
    title: 'Which number pages someone?',
    prompt: 'The import queue holds 2,000 chunks at 09:00 on a normal Monday. Which signal tells you customers are actually waiting too long?',
    options: [
      'Queue depth above 1,000 chunks',
      'The age of the oldest queued chunk, per tenant, against a stated bound',
      'Worker CPU above 80% for five minutes',
      'The number of imports started in the last hour, compared with the same hour last week',
    ],
    answer: 1,
    hints: ['A deep queue that drains fast is fine; which number says it is not draining?'],
    explanation: 'Depth says how much work exists, not how long anyone waits: 2,000 chunks that drain in two minutes are fine. The age of the oldest chunk (per tenant, so one whale does not hide a starved small tenant) is the symptom a customer feels.',
    skills: ['observability'],
  })),
  retrieve('design-follow-ups/failure/recovery-causes-outages', stepsEx({
    slug: 'followups-import',
    title: 'Three follow-ups: failure, scale, change',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, failure.** "The contacts database fails over at 10:00 while 40 imports are running. What happens when it is back?"',
        question: 'What is the risk on recovery?',
        options: ['Every worker retries at once', 'Imports lose rows that were committed before the failover, so customers must upload again', 'Nothing; chunks are idempotent'], answer: 0 },
      { text: 'Chunks are idempotent, so correctness is fine; the danger is the recovery itself. Forty imports times several workers retrying at once is a thundering herd on a cold database. Retry with jitter, resume at a reduced per-tenant cap, and ramp up. **Follow-up 2, scale.** "Customers now upload 20 GB files." ',
        question: 'What changes first?',
        options: ['Limits and estimates; the pipeline already streams', 'The API servers need far more memory and disk to buffer each upload before a worker sees it', 'The whole import must run in one transaction'], answer: 0 },
      { text: 'Uploads already go straight to object storage and workers read byte ranges, so the design holds; what changes is the per-file limit, the progress estimate, and how long a chunk may hold a lock. **Follow-up 3, change.** "Product wants imports to also update deals, not just contacts."',
        question: 'What makes that safe to ship?',
        options: ['A per-entity mapping, one natural key per entity, and a dry run', 'One shared import table for every entity type, with a JSON column for whatever fields arrive', 'Turning it on for everyone at once'], answer: 0 },
      { text: 'Each entity needs its own natural key (deals by external deal id) and its own upsert rules; ship it behind a flag with a dry-run report first, so a customer sees "would create 120, update 40" before anything is written.' },
    ],
    hints: ['Recovery is its own load, the pipeline already streams, and every entity needs a key.'],
    explanation: 'Failure answers include the recovery spike, scale answers say which limits move, and change answers ship behind a dry run. The [mock interview](/mock) injects follow-ups like these mid-answer.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'explain-import-export',
    title: 'Explain it back: consistent exports',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: customers keep editing contacts while a 5M-row export runs. How does the export stay a consistent picture, and why not OFFSET pagination?',
    solution: 'Pin one as-of point (a snapshot transaction or an updated_at cutoff with versions) and page by keyset on a stable key, so every row appears once as it was at that point. OFFSET shifts under concurrent inserts and deletes, which is how an export ends up with rows twice or missing.',
    rubric: rubric([
      ['as-of', 'Reads at one fixed as-of point (snapshot or cutoff).'],
      ['keyset', 'Pages with keyset pagination on a stable key.'],
      ['why', 'Gives the why: without it, an export taken during edits mixes states (duplicates or gaps).'],
    ]),
    hints: ['Two problems: which version of each row, and which rows.'],
    explanation: 'The as-of point fixes *which version* of each row you export; keyset paging fixes *which rows*, because a key cursor does not move when other rows are inserted or deleted. The job then streams to object storage and notifies with a signed link.',
    skills: ['sql-pagination'],
  }),
]), ['retrieve-import-fair', 'retrieve-import-age', 'quiz-import-fairness-senior', 'worked-import-deep-dive', 'upsert-decision', 'undo-plan', 'import-eta', 'output-undo-order', 'spot-resume-last-chunk', 'fill-upsert-sql', 'match-import-gauntlet', 'followups-import', 'quiz-twenty-gb', 'written-import-export', 'written-import-undo', 'explain-import-export', 'card-export-snapshot']);

export default module_(M, 'Case 4: Bulk Import & Export', [importAnswer, importDeepDive]);
