import { lesson, module_, codeEx, fnEx, quiz, flashcard, fillEx, spotEx, matchEx, stepsEx, writtenEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB, USABLE, HOUSE_LINK } from '../_crud.mjs';
import { ticketSplitBulkHandler } from './_tickets.mjs';

const { t, ref, S, has } = crudHelpers('crud-lists');
const M = 'bulk-actions';

// ---------- Lesson 5: bulk actions from the client ----------

const bulkClient = lesson('bulk-client', 'Running Bulk Actions from the Client', `
## Partial failure is the normal case

Archive 120 tasks and some will fail: one is locked, one was deleted a minute ago, the network drops mid-way. A bulk action UI must:

1. send the work in **batches** (servers cap request sizes, and one huge request fails all-or-nothing on a timeout);
2. collect a **per-item result** for every id;
3. **summarise honestly**: "118 archived, 2 failed", never "Done!" when two failed;
4. offer **Retry** for failures that might succeed next time, and explain the ones that will not;
5. leave the **failed rows selected**, so the user can inspect or retry them.

### Worked example: summarising results

\`\`\`js
const results = [
  { id: 1, ok: true }, { id: 2, ok: true },
  { id: 3, ok: false, error: 'locked' },
  { id: 4, ok: false, error: 'network' },
];
summarizeBulk(results, 'archived');
// { message: '2 archived, 2 failed', failedIds: [3, 4], reasons: { locked: 1, network: 1 } }
\`\`\`

Line by line: successes and failures are counted separately. Failed ids are kept for the next selection. Reasons are grouped so the toast can expand into "1 locked · 1 network error".

### Retryable or permanent?

\`network\`, \`timeout\` and \`rate_limited\` are **transient**: retrying later may work. \`locked\`, \`not_found\` and \`forbidden\` are **permanent** for this action, and retrying only repeats the failure. A good Retry button retries only the transient ones.

### Sequential batches

Send batches one after another (or with a small concurrency limit, as in *Asynchronous JavaScript*). If a batch request itself fails (it rejects), mark every id in that batch with \`network\`. Do not throw away the results of the batches that already succeeded.

### Common mistakes

- \`Promise.all\` over batches: one rejection discards every other batch's results.
- Clearing the selection after a partially failed action.
- Retrying permanent failures in a loop.
- A success toast that hides failures.
`, [
  quiz({
    slug: 'quiz-partial-toast',
    prompt: 'Archiving 120 tasks: 118 succeed, 1 is locked, 1 hit a network error. What should the UI do?',
    options: [
      'Say "118 archived, 2 failed", keep the 2 selected, offer Retry',
      'Show an "Archived!" success toast and clear the selection so the user can move on',
      'Roll back the 118 successful archives so the outcome is all-or-nothing for the user',
      'Retry all 120 automatically in the background until every single one has succeeded',
    ],
    answer: 0,
    hints: ['Be honest, keep context, and retry only what can succeed.'],
    explanation: 'An honest summary plus a selection of exactly the failed rows lets the user act on what remains. The locked one will not succeed on retry; the network one might.',
    skills: ['error-handling'],
  }),
  fnEx({
    slug: 'summarize-bulk',
    tier: 'core',
    title: 'Summarise the results',
    prompt: 'Export `summarizeBulk(results, verb)`. Each result is `{ id, ok, error? }`. Return `{ message, failedIds, reasons }`: `message` is `"<n> <verb>"` when nothing failed, `"<m> failed"` when nothing succeeded, else `"<n> <verb>, <m> failed"`; `failedIds` lists failed ids in input order; `reasons` counts failures by `error`.',
    fn: 'summarizeBulk',
    starter: S('summarizeBulk(results, verb)'),
    solution: `export function summarizeBulk(results, verb) {
  const failed = results.filter((r) => !r.ok);
  const okCount = results.length - failed.length;
  const reasons = {};
  for (const r of failed) reasons[r.error] = (reasons[r.error] ?? 0) + 1;
  let message;
  if (!failed.length) message = okCount + ' ' + verb;
  else if (!okCount) message = failed.length + ' failed';
  else message = okCount + ' ' + verb + ', ' + failed.length + ' failed';
  return { message, failedIds: failed.map((r) => r.id), reasons };
}`,
    cases: [
      { args: [[{ id: 1, ok: true }, { id: 2, ok: true }, { id: 3, ok: false, error: 'locked' }, { id: 4, ok: false, error: 'network' }], 'archived'], expect: { message: '2 archived, 2 failed', failedIds: [3, 4], reasons: { locked: 1, network: 1 } } },
      { args: [[{ id: 1, ok: true }], 'archived'], expect: { message: '1 archived', failedIds: [], reasons: {} } },
      { args: [[{ id: 5, ok: false, error: 'locked' }, { id: 6, ok: false, error: 'locked' }], 'deleted'], expect: { message: '2 failed', failedIds: [5, 6], reasons: { locked: 2 } } },
    ],
    hints: ['Split the results first, then build the message from the two counts.', '`filter` the failures once; the success count is the rest. Count reasons in a plain object with `reasons[r.error] = (reasons[r.error] ?? 0) + 1`.', 'Shape of the message: three cases in this order: no failures (`okCount + \' \' + verb`), no successes (`failed.length + \' failed\'`), otherwise both joined with `\', \'`.'],
    explanation: 'The three message shapes cover every outcome without ever claiming success that did not happen. `failedIds` becomes the next selection, and `reasons` feeds the "details" view.',
    skills: ['error-handling'],
  }),
  pureFnEx({
    slug: 'retry-plan',
    title: 'What can be retried?',
    prompt: 'Export `splitRetryable(results)`. Failures with `error` in `network`, `timeout` or `rate_limited` go to `retry`; every other failure goes to `permanent`. Return `{ retry, permanent }` (ids in input order). Successes are ignored.',
    fn: 'splitRetryable',
    starter: S('splitRetryable(results)'),
    solution: `const TRANSIENT = new Set(['network', 'timeout', 'rate_limited']);

export function splitRetryable(results) {
  const retry = [];
  const permanent = [];
  for (const r of results) {
    if (r.ok) continue;
    (TRANSIENT.has(r.error) ? retry : permanent).push(r.id);
  }
  return { retry, permanent };
}`,
    cases: [
      { args: [[{ id: 1, ok: true }, { id: 2, ok: false, error: 'network' }, { id: 3, ok: false, error: 'locked' }, { id: 4, ok: false, error: 'rate_limited' }, { id: 5, ok: false, error: 'timeout' }]], expect: { retry: [2, 4, 5], permanent: [3] } },
      { args: [[{ id: 1, ok: false, error: 'not_found' }, { id: 2, ok: false, error: 'forbidden' }]], expect: { retry: [], permanent: [1, 2] } },
      { args: [[{ id: 1, ok: true }]], expect: { retry: [], permanent: [] } },
    ],
    hints: ['A Set of transient error codes makes the split one line.', 'Loop once over the results, skip the successes, and push each failed id into one of two arrays.', 'Shape: `(TRANSIENT.has(r.error) ? retry : permanent).push(r.id);` with `TRANSIENT` a `Set` of the three codes.'],
    explanation: 'Classifying errors decides what the Retry button does. Retrying permanent failures wastes requests and repeats the same confusing message.',
    skills: ['reliability'],
    reviewOf: ref(M, 'bulk-client', 'run-bulk-retry'),
  }),
  pureFnEx({
    slug: 'next-selection',
    title: 'Keep the failures selected',
    prompt: 'Export `nextSelection(selectedIds, results)`. After a bulk action, return the selected ids whose result failed, in selection order. Ids with no result (never sent) stay selected too.',
    fn: 'nextSelection',
    starter: S('nextSelection(selectedIds, results)'),
    solution: `export function nextSelection(selectedIds, results) {
  const ok = new Set(results.filter((r) => r.ok).map((r) => r.id));
  return selectedIds.filter((id) => !ok.has(id));
}`,
    cases: [
      { args: [[1, 2, 3, 4], [{ id: 1, ok: true }, { id: 2, ok: false, error: 'locked' }, { id: 3, ok: true }, { id: 4, ok: false, error: 'network' }]], expect: [2, 4] },
      { args: [[1, 2], [{ id: 1, ok: true }]], expect: [2] },
      { args: [[1, 2], [{ id: 1, ok: true }, { id: 2, ok: true }]], expect: [] },
    ],
    hints: ['Remove only the ids that are known to have succeeded.', 'Build a `Set` of the ids whose result has `ok: true`, then `filter` the selection against it.', 'Shape: `selectedIds.filter((id) => !ok.has(id))`. Do not filter by the failed ids: an id with no result at all must stay selected.'],
    explanation: 'Removing confirmed successes (rather than keeping confirmed failures) also keeps ids whose result never arrived, which is the safe default.',
    skills: ['state-management'],
  }),
  codeEx({
    slug: 'run-bulk',
    title: 'Run batches sequentially',
    prompt: `Export \`async function runBulk(ids, { size, send })\`. Split \`ids\` into batches of \`size\` (in order) and call \`await send(batch)\` for one batch at a time. \`send\` resolves to \`{ results: [{ id, ok, error? }] }\` or rejects. On rejection, record \`{ id, ok: false, error: 'network' }\` for every id in that batch and continue with the next batch. Return all results in \`ids\` order.`,
    starter: 'export async function runBulk(ids, { size, send }) {\n  // your code here\n}\n',
    solution: `export async function runBulk(ids, { size, send }) {
  const byId = new Map();
  for (let i = 0; i < ids.length; i += size) {
    const batch = ids.slice(i, i + size);
    try {
      const { results } = await send(batch);
      for (const r of results) byId.set(r.id, r);
    } catch {
      for (const id of batch) byId.set(id, { id, ok: false, error: 'network' });
    }
  }
  return ids.map((id) => byId.get(id) ?? { id, ok: false, error: 'network' });
}`,
    tests: [
      t('batches in order, one at a time', `assert.equal(typeof mod.runBulk, 'function', 'export a function named runBulk'); const calls = []; let active = 0; let maxActive = 0; const send = async (batch) => { calls.push(batch); active++; maxActive = Math.max(maxActive, active); await new Promise((r) => setTimeout(r, 5)); active--; return { results: batch.map((id) => ({ id, ok: true })) }; }; const out = await mod.runBulk([1, 2, 3, 4, 5], { size: 2, send }); assert.deepStrictEqual(calls, [[1, 2], [3, 4], [5]]); assert.equal(maxActive, 1, 'batches must run one at a time'); assert.equal(out.length, 5); calls.length = 0; await mod.runBulk([1, 2, 3, 4], { size: 2, send }); assert.deepStrictEqual(calls, [[1, 2], [3, 4]], 'no extra empty batch');`),
      t('a failed batch does not lose the others', `assert.equal(typeof mod.runBulk, 'function'); const send = async (batch) => { if (batch.includes(3)) throw new Error('offline'); return { results: batch.map((id) => ({ id, ok: id !== 2, ...(id === 2 ? { error: 'locked' } : {}) })) }; }; const out = await mod.runBulk([1, 2, 3, 4, 5], { size: 2, send }); assert.deepStrictEqual(out, [{ id: 1, ok: true }, { id: 2, ok: false, error: 'locked' }, { id: 3, ok: false, error: 'network' }, { id: 4, ok: false, error: 'network' }, { id: 5, ok: true }]);`),
      t('results come back in ids order', `assert.equal(typeof mod.runBulk, 'function'); const send = async (batch) => ({ results: [...batch].reverse().map((id) => ({ id, ok: true })) }); const out = await mod.runBulk([7, 8, 9], { size: 3, send }); assert.deepStrictEqual(out.map((r) => r.id), [7, 8, 9]);`),
    ],
    hints: ['A `for` loop with `await` inside runs batches sequentially.', 'Wrap each `send` in try/catch so one failure only affects its own batch.', 'Index results by id, then map over the original ids.'],
    explanation: 'Sequential batches keep load predictable and let a failure affect only its own batch. Indexing results by id makes the output independent of the order the server returns them in.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  codeEx({
    slug: 'run-bulk-retry',
    title: 'Challenge: bulk with targeted retries',
    difficulty: 3,
    prompt: `Export \`async function runBulkWithRetry(ids, { size, send, maxAttempts })\`. Run the ids as in \`runBulk\` (sequential batches; a rejected batch marks its ids \`network\`). Then, up to \`maxAttempts\` attempts in total, re-run ONLY the ids whose latest result failed with a transient error (\`network\`, \`timeout\`, \`rate_limited\`), in their original order. Permanent failures are never re-sent. Return the final results in \`ids\` order, each with an \`attempts\` field counting how many times that id was sent.`,
    starter: 'export async function runBulkWithRetry(ids, { size, send, maxAttempts }) {\n  // your code here\n}\n',
    solution: `const TRANSIENT = new Set(['network', 'timeout', 'rate_limited']);

export async function runBulkWithRetry(ids, { size, send, maxAttempts }) {
  const latest = new Map();
  const attempts = new Map(ids.map((id) => [id, 0]));
  let pending = [...ids];
  for (let attempt = 1; attempt <= maxAttempts && pending.length; attempt++) {
    for (let i = 0; i < pending.length; i += size) {
      const batch = pending.slice(i, i + size);
      for (const id of batch) attempts.set(id, attempts.get(id) + 1);
      try {
        const { results } = await send(batch);
        for (const r of results) latest.set(r.id, r);
      } catch {
        for (const id of batch) latest.set(id, { id, ok: false, error: 'network' });
      }
    }
    pending = ids.filter((id) => { const r = latest.get(id); return r && !r.ok && TRANSIENT.has(r.error); });
  }
  return ids.map((id) => ({ ...(latest.get(id) ?? { id, ok: false, error: 'network' }), attempts: attempts.get(id) }));
}`,
    tests: [
      t('retries transient, never permanent', `assert.equal(typeof mod.runBulkWithRetry, 'function', 'export runBulkWithRetry'); const sent = []; let round = 0; const send = async (batch) => { sent.push(batch); round++; return { results: batch.map((id) => id === 2 ? { id, ok: false, error: 'locked' } : id === 3 && round === 1 ? { id, ok: false, error: 'timeout' } : { id, ok: true }) }; }; const out = await mod.runBulkWithRetry([1, 2, 3], { size: 5, send, maxAttempts: 3 }); assert.deepStrictEqual(sent, [[1, 2, 3], [3]]); assert.deepStrictEqual(out, [{ id: 1, ok: true, attempts: 1 }, { id: 2, ok: false, error: 'locked', attempts: 1 }, { id: 3, ok: true, attempts: 2 }]);`),
      t('stops at maxAttempts', `assert.equal(typeof mod.runBulkWithRetry, 'function'); let calls = 0; const send = async (batch) => { calls++; throw new Error('down'); }; const out = await mod.runBulkWithRetry([1, 2, 3], { size: 2, send, maxAttempts: 2 }); assert.equal(calls, 4); assert.deepStrictEqual(out, [{ id: 1, ok: false, error: 'network', attempts: 2 }, { id: 2, ok: false, error: 'network', attempts: 2 }, { id: 3, ok: false, error: 'network', attempts: 2 }]);`),
      t('retry batches only the failed ids, in order', `assert.equal(typeof mod.runBulkWithRetry, 'function'); const sent = []; let first = true; const send = async (batch) => { sent.push(batch); const fail = first; first = false; if (fail) return { results: batch.map((id) => ({ id, ok: id % 2 === 0, ...(id % 2 ? { error: 'rate_limited' } : {}) })) }; return { results: batch.map((id) => ({ id, ok: true })) }; }; const out = await mod.runBulkWithRetry([1, 2, 3, 4, 5], { size: 10, send, maxAttempts: 2 }); assert.deepStrictEqual(sent, [[1, 2, 3, 4, 5], [1, 3, 5]]); assert.ok(out.every((r) => r.ok));`),
      t('batches within a round run one at a time', `assert.equal(typeof mod.runBulkWithRetry, 'function'); let active = 0; let maxActive = 0; let round = 0; const send = async (batch) => { active++; maxActive = Math.max(maxActive, active); await new Promise((r) => setTimeout(r, 5)); active--; round++; return { results: batch.map((id) => round <= 3 ? { id, ok: false, error: 'timeout' } : { id, ok: true }) }; }; const out = await mod.runBulkWithRetry([1, 2, 3], { size: 1, send, maxAttempts: 2 }); assert.equal(maxActive, 1, 'send one batch at a time'); assert.ok(out.every((r) => r.ok && r.attempts === 2));`),
      t('all succeed first time', `assert.equal(typeof mod.runBulkWithRetry, 'function'); let calls = 0; const out = await mod.runBulkWithRetry([4, 5], { size: 1, send: async (b) => { calls++; return { results: b.map((id) => ({ id, ok: true })) }; }, maxAttempts: 3 }); assert.equal(calls, 2); assert.deepStrictEqual(out, [{ id: 4, ok: true, attempts: 1 }, { id: 5, ok: true, attempts: 1 }]);`),
    ],
    hints: ['Keep the latest result per id in a Map, plus an attempts counter.', 'After each round, recompute the pending list from the latest results.', 'The loop ends when nothing is pending or attempts run out.'],
    explanation: 'Retrying only transient failures turns a flaky network into a non-event without hammering the server with requests that cannot succeed. Tracking attempts per id makes the outcome explainable ("timed out twice, then archived").',
    skills: ['reliability', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-promise-all',
    title: 'One bad batch, no results at all',
    prompt: 'When any batch request fails, the toast says "Archive failed" and shows no results, even though most batches succeeded on the server. Click the faulty line.',
    code: code`
      async function runBulk(ids, { size, send }) {
        const batches = [];
        for (let i = 0; i < ids.length; i += size) batches.push(ids.slice(i, i + size));
        const responses = await Promise.all(batches.map((b) => send(b)));
        return responses.flatMap((r) => r.results);
      }
    `,
    bugLines: [4],
    hints: ['What does `Promise.all` do when one promise rejects?'],
    explanation: 'Line 4 runs every batch at once with `Promise.all`, which rejects as soon as any batch fails and discards the other results, even though those archives happened. It also sends all batches concurrently. Await batches one at a time with a try/catch per batch.',
    skills: ['debugging', 'async-control-flow'],
  }),
  flashcard({
    slug: 'card-transient',
    front: 'Name three transient bulk-item errors and three permanent ones.',
    back: 'Transient: `network`, `timeout`, `rate_limited`. Permanent: `locked`, `not_found`, `forbidden`.',
    explanation: 'Only transient errors can succeed on retry without someone changing something first.',
  }),
  matchEx({
    slug: 'match-bulk-ui',
    title: 'Bulk UI decisions',
    prompt: 'Match each bulk-action situation with the right UI behaviour.',
    pairs: [
      ['Some items failed', 'keep the failed rows selected'],
      ['A batch request rejected', 'mark its ids as network failures'],
      ['An item is locked', 'explain it; do not offer retry'],
      ['Rate limited mid-run', 'retry those ids later'],
    ],
    hints: ['Honest, scoped, and selective.'],
    explanation: 'Each behaviour keeps the user in control: failures stay visible, a batch failure is attributed to its own ids, and retries target only what can succeed.',
    skills: ['error-handling'],
  }),
  reviewEx({
    slug: 'review-bulk-runner',
    tier: 'core',
    title: 'Review: the client\'s bulk archive',
    prompt: 'This PR adds "Archive selected" to the task list. `send(batch)` posts one batch to the bulk endpoint and resolves to `{ results: [{ id, ok, error? }] }` (or rejects on a network failure). Flag each problem and tag it.',
    code: code`
      export async function archiveSelected(ids, { send, toast, setSelection }) {
        const batches = [];
        for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
        const responses = await Promise.all(batches.map((batch) => send(batch)));
        const results = responses.flatMap((r) => r.results);
        const failed = results.filter((r) => !r.ok);
        toast(failed.length === results.length ? 'Archive failed' : 'Archived ' + ids.length + ' tasks');
        setSelection([]);
        for (const r of failed) await send([r.id]);
      }
    `,
    issues: [
      { match: 'await Promise.all(batches.map', category: 'bug', note: 'All batches run at once, and one rejected batch rejects the whole `Promise.all`, so the results of the batches that did succeed are lost. Send the batches one at a time with a try/catch per batch.' },
      { match: "'Archived ' + ids.length + ' tasks'", category: 'bug', note: 'The toast claims every task was archived even when some failed. Say "118 archived, 2 failed".' },
      { match: 'setSelection([]);', category: 'bug', note: 'Clearing the selection throws away exactly the rows the user needs next: keep the failed (and unanswered) rows selected.' },
      { match: 'for (const r of failed) await send([r.id]);', category: 'bug', note: 'Every failure is retried, including permanent ones (`locked`, `not_found`), and silently. Retry only transient errors (`network`, `timeout`, `rate_limited`), and let the user see the outcome.' },
    ],
    explanation: 'The lesson\'s five rules (batches, per-item results, an honest summary, retry only what can succeed, keep failures selected) each fix one line here.',
    skills: ['error-handling', 'code-reading'],
  }),
  writtenEx({
    slug: 'explain-partial-failure',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: honest partial failure',
    prompt: 'In 2–3 sentences, explain how a bulk action on the client should run and report its work when some items fail.',
    solution: 'It sends the ids in batches one after another, keeps a result per item, and reports honestly ("118 archived, 2 failed") instead of a success toast. The failed rows stay selected and Retry re-sends only transient failures, because locked or missing items would fail the same way again.',
    rubric: [
      { id: 'batches-results', label: 'Sequential batches with a result per item; a failed batch marks only its own ids.' },
      { id: 'honest-why', label: 'An honest summary, failures kept selected, and retries only for transient errors, because permanent ones fail again.' },
    ],
    hints: ['How does it send, what does it say, and what does Retry do?'],
    explanation: 'Partial failure is the normal case for bulk work; the UI is correct when it tells the truth and leaves the user able to act on what remains.',
    skills: ['error-handling'],
  }),
]);

// ---------- Lesson 6: designing a bulk endpoint ----------

const BULK_SQL = "db.exec(\"CREATE TABLE tasks(id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('open','locked','done')), archived_at INTEGER); INSERT INTO tasks(id, owner_id, status, archived_at) VALUES (1,1,'open',NULL),(2,1,'locked',NULL),(3,1,'done',500),(4,2,'open',NULL),(5,1,'done',NULL);\");";

const bulkEndpoint = lesson('bulk-endpoint', 'Designing a Bulk Endpoint', `
## One request, many results

A bulk endpoint (\`POST /tasks/bulk-archive\` with \`{ "ids": [...] }\`) answers with a result **per item**, plus a summary:

\`\`\`json
{
  "summary": { "ok": 2, "failed": 2 },
  "results": [
    { "id": 1, "status": "archived" },
    { "id": 3, "status": "unchanged" },
    { "id": 2, "status": "locked" },
    { "id": 9, "status": "not_found" }
  ]
}
\`\`\`

The HTTP status is \`200\` when the request itself was processed, even if some items failed. (WebDAV's \`207 Multi-Status\` exists, but most JSON APIs use \`200\` with per-item results.) Request-level problems get request-level errors, by the ${HOUSE_LINK}: a body that is not an object is \`400\`; an envelope that breaks a rule (\`ids\` missing, a bad id, too many ids) is \`422\` with a stable code. Item-level problems never change the request's status.

**Atomic mode is JSON Patch at the request level.** *Partial Updates & Change History* applied a patch on a copy and kept it only when every operation succeeded. Atomic bulk mode does the same with rows: classify every id first, and write all of them in one transaction only if none is blocked.

### Rules that matter

- **Validate the envelope**: \`ids\` must be a non-empty array of positive integers; de-duplicate it; cap its size (e.g. 500), so one request cannot lock the database for a minute.
- **Authorise per item**: an id the user may not see is reported as \`not_found\`, exactly like a missing one. A different status would confirm that the record exists.
- **Idempotent items**: archiving an already-archived task is \`unchanged\`, a success, so retries are safe.
- **Pick a mode and say so**: *best-effort* applies every item that can be applied; *atomic* applies all or nothing in one transaction. Atomic suits operations whose parts only make sense together (moving line items between invoices); best-effort suits independent records (archiving tasks).

### Worked example: classify, then apply

\`\`\`js
const rows = db.prepare('SELECT id, status, archived_at FROM tasks WHERE owner_id = ? AND id IN (' + marks + ')').all(ownerId, ...ids);
// classify each requested id: not_found | locked | unchanged | archivable
\`\`\`

Line by line: one owner-scoped query loads every requested row, so other tenants' rows are simply absent and become \`not_found\`. Classification is pure. Only then do the writes happen: in one transaction for atomic mode, or for the archivable ids only in best-effort mode.

### Common mistakes

- Looking rows up by id without the owner scope (an IDOR, one request at a time).
- Returning \`403\` for other tenants' ids, which leaks existence.
- A single \`500\` for the whole request because one item failed. Item failures (locked, not found) belong in the results; only an unexpected database error should abort the request, rolled back.
- No size cap.
`, [
  retrieve('crud-updates/patch-semantics/house-api-conventions', quiz({
    slug: 'retrieve-bulk-envelope-status',
    title: 'Which envelope error is a 400?',
    prompt: 'Under the house conventions, which body sent to `POST /tasks/bulk-archive` gets **400** rather than 422?',
    options: [
      '`[1, 2, 3]`: an array where the envelope object is expected',
      '`{ "ids": [] }`: the ids array is present but empty',
      '`{ "ids": [1, "2"] }`: one of the ids is a string',
      '`{ "ids": [...600 ids] }`: more ids than the cap of 500',
    ],
    answer: 0,
    hints: ['Which body cannot be read as the envelope at all?'],
    explanation: 'An array is not the `{ ids }` object the contract describes, so nothing can be checked: 400. The other three are envelopes that were read and broke a rule (non-empty, integers, size cap): 422 with `ids_required`, `invalid_id` or `too_many`.',
    skills: ['error-contracts', 'crud-validation'],
  })),
  retrieve('crud-updates/json-patch/json-patch-atomic', quiz({
    slug: 'retrieve-atomic-bulk',
    title: 'What "atomic" promises',
    prompt: 'An atomic bulk move of 3 line items finds that item 2 is locked. What does the endpoint do?',
    options: [
      'Writes nothing, and reports item 2 as locked and the others as skipped',
      'Moves items 1 and 3, and reports item 2 as locked',
      'Moves item 1, stops at item 2, and leaves item 3 untouched',
      'Moves all three, since the lock only matters for single edits',
    ],
    answer: 0,
    hints: ['Recall what a JSON Patch does when one operation fails.'],
    explanation: 'Atomic means all or nothing, exactly like a JSON Patch with a failing operation: the request is classified first and nothing is written unless every item can be. Moving 1 and 3 is best-effort mode; stopping half-way is the bug atomic mode exists to prevent.',
    skills: ['sql-transactions'],
  })),
  quiz({
    slug: 'quiz-bulk-status',
    prompt: 'A best-effort bulk archive of 50 ids processed normally: 48 archived, 2 were locked. Which HTTP status fits the response?',
    options: ['200, with per-item results and a summary', '500, because some items failed', '409, because some items conflict with their state', '204 No Content'],
    answer: 0,
    hints: ['Did the request itself fail?'],
    explanation: 'The request was valid and fully processed. The item failures are part of the result body. A request-level error code would make clients treat 48 successful archives as a failure.',
    skills: ['http-semantics', 'error-contracts'],
  }),
  fnEx({
    slug: 'validate-bulk-body',
    tier: 'core',
    title: 'Validate the bulk envelope',
    prompt: 'Export `validateBulkBody(body, max)`. `body.ids` must be an array of positive safe integers (`Number.isSafeInteger(x) && x > 0`). De-duplicate it, keeping first occurrences. Return `{ ok: true, ids }`, or `{ ok: false, code }` with `code` `"ids_required"` (missing, not an array, or empty), `"invalid_id"` (any bad element), or `"too_many"` (more than `max` after de-duplication). Check in that order.',
    fn: 'validateBulkBody',
    starter: S('validateBulkBody(body, max)'),
    solution: `export function validateBulkBody(body, max) {
  const ids = body && body.ids;
  if (!Array.isArray(ids) || ids.length === 0) return { ok: false, code: 'ids_required' };
  if (!ids.every((x) => Number.isSafeInteger(x) && x > 0)) return { ok: false, code: 'invalid_id' };
  const unique = [...new Set(ids)];
  if (unique.length > max) return { ok: false, code: 'too_many' };
  return { ok: true, ids: unique };
}`,
    cases: [
      { args: [{ ids: [3, 1, 3, 2] }, 10], expect: { ok: true, ids: [3, 1, 2] } },
      { args: [{}, 10], expect: { ok: false, code: 'ids_required' } },
      { args: [{ ids: [] }, 10], expect: { ok: false, code: 'ids_required' } },
      { args: [{ ids: '1,2' }, 10], expect: { ok: false, code: 'ids_required' } },
      { args: [{ ids: [1, '2'] }, 10], expect: { ok: false, code: 'invalid_id' } },
      { args: [{ ids: [1, 0] }, 10], expect: { ok: false, code: 'invalid_id' } },
      { args: [{ ids: [1, 2.5] }, 10], expect: { ok: false, code: 'invalid_id' } },
      { args: [{ ids: [1, 2, 3] }, 2], expect: { ok: false, code: 'too_many' } },
      { args: [{ ids: [1, 1, 1] }, 2], expect: { ok: true, ids: [1] } },
      { args: [null, 2], expect: { ok: false, code: 'ids_required' } },
      { args: [{ ids: [4, 2] }, 2], expect: { ok: true, ids: [4, 2] } },
      { args: [{ ids: [1, 'x', 3] }, 2], expect: { ok: false, code: 'invalid_id' } },
      { args: [{ ids: [9007199254740992] }, 10], expect: { ok: false, code: 'invalid_id' } },
    ],
    hints: ['Check shape, then elements, then size after de-duplication.', 'Three guards, each with an early return: `Array.isArray` plus a length check, then `every` over the elements, then the size of the de-duplicated list.', 'Shape: `const unique = [...new Set(ids)]; if (unique.length > max) return { ok: false, code: \'too_many\' };` and the success value returns `unique`, not the original array.'],
    explanation: 'Envelope validation is request-level: a bad envelope gets one 422 with a stable code, before any item is looked at. De-duplicating before the size check means a client is not penalised for sending the same id twice.',
    skills: ['crud-validation'],
  }),
  codeEx({
    slug: 'classify-bulk',
    title: 'Classify requested ids (real SQLite)',
    prompt: `Export \`classifyArchive(db, ids, ownerId)\` for \`tasks(id, owner_id, status, archived_at)\`. Load the requested rows with ONE owner-scoped query (placeholders for every id). Return \`[{ id, status }]\` in \`ids\` order where \`status\` is \`"not_found"\` (no such row for this owner), \`"unchanged"\` (already archived: \`archived_at\` not null), \`"locked"\` (\`status = 'locked'\`), or \`"archivable"\`. An archived row reports \`unchanged\` even if it is locked.`,
    starter: S('classifyArchive(db, ids, ownerId)'),
    solution: `export function classifyArchive(db, ids, ownerId) {
  const marks = ids.map(() => '?').join(', ');
  const rows = db.prepare('SELECT id, status, archived_at FROM tasks WHERE owner_id = ? AND id IN (' + marks + ')').all(ownerId, ...ids);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const row = byId.get(id);
    if (!row) return { id, status: 'not_found' };
    if (row.archived_at !== null) return { id, status: 'unchanged' };
    if (row.status === 'locked') return { id, status: 'locked' };
    return { id, status: 'archivable' };
  });
}`,
    tests: [
      t('every class, owner-scoped', `${has('classifyArchive')} ${DB} ${BULK_SQL} assert.deepStrictEqual(mod.classifyArchive(db, [1, 2, 3, 4, 9], 1), [{ id: 1, status: 'archivable' }, { id: 2, status: 'locked' }, { id: 3, status: 'unchanged' }, { id: 4, status: 'not_found' }, { id: 9, status: 'not_found' }]);`),
      t('an archived row is unchanged even when it is locked', `${has('classifyArchive')} ${DB} ${BULK_SQL} db.exec("INSERT INTO tasks VALUES (6,1,'locked',700)"); assert.deepStrictEqual(mod.classifyArchive(db, [6, 2], 1), [{ id: 6, status: 'unchanged' }, { id: 2, status: 'locked' }]);`),
      t('one query, order preserved', `${has('classifyArchive')} ${DB} ${BULK_SQL} let runs = 0; const orig = db.prepare.bind(db); db.prepare = (sql) => { const st = orig(sql); return { all: (...a) => { runs++; return st.all(...a); }, get: (...a) => { runs++; return st.get(...a); }, run: (...a) => { runs++; return st.run(...a); }, iterate: (...a) => { runs++; return st.iterate(...a); } }; }; assert.deepStrictEqual(mod.classifyArchive(db, [5, 1, 2], 1).map((r) => r.id), [5, 1, 2]); assert.equal(runs, 1, 'load all rows with one query execution, not one per id');`),
    ],
    hints: ['`WHERE owner_id = ? AND id IN (?, ?, ...)`.', 'Index the rows by id, then walk the requested ids.'],
    explanation: 'One owner-scoped query both avoids N+1 lookups and makes other tenants\' rows indistinguishable from missing ones. Classification order matters: already-archived wins, so a retry of a completed archive is always a success.',
    skills: ['authorization', 'injection-defense'],
    reviewOf: ref(M, 'bulk-endpoint', 'bulk-archive'),
  }),
  codeEx({
    slug: 'bulk-archive',
    title: 'Challenge: best-effort and atomic bulk archive (real SQLite)',
    difficulty: 3,
    prompt: `Export \`bulkArchive(db, ids, ownerId, { mode, now })\`. Classify the ids as in the previous exercise (\`not_found\`, \`unchanged\`, \`locked\`, \`archivable\`), then:

- \`mode: 'best-effort'\`: archive every archivable row (\`archived_at = now\`). Results: archivable → \`"archived"\`, others keep their class.
- \`mode: 'atomic'\`: if any id is \`not_found\` or \`locked\`, archive NOTHING and return \`applied: false\`; otherwise archive all archivable rows in one transaction.

Return \`{ applied, summary: { ok, failed }, results: [{ id, status }] }\` with results in \`ids\` order. \`ok\` counts \`archived\` and \`unchanged\`; \`failed\` counts the rest. In atomic mode with \`applied: false\`, archivable ids report \`"skipped"\` (counted as failed). Writes must use one transaction and leave the connection usable if anything throws (roll back and rethrow).`,
    starter: S('bulkArchive(db, ids, ownerId, { mode, now })'),
    solution: `export function bulkArchive(db, ids, ownerId, { mode, now }) {
  const marks = ids.map(() => '?').join(', ');
  const rows = db.prepare('SELECT id, status, archived_at FROM tasks WHERE owner_id = ? AND id IN (' + marks + ')').all(ownerId, ...ids);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const classes = ids.map((id) => {
    const row = byId.get(id);
    if (!row) return { id, status: 'not_found' };
    if (row.archived_at !== null) return { id, status: 'unchanged' };
    if (row.status === 'locked') return { id, status: 'locked' };
    return { id, status: 'archivable' };
  });
  const blocked = classes.some((c) => c.status === 'not_found' || c.status === 'locked');
  const applied = !(mode === 'atomic' && blocked);
  const toArchive = applied ? classes.filter((c) => c.status === 'archivable').map((c) => c.id) : [];
  if (toArchive.length) {
    db.exec('BEGIN');
    try {
      // The WHERE clause re-checks the classification at write time (owner, not archived, not locked).
      const update = db.prepare("UPDATE tasks SET archived_at = ? WHERE id = ? AND owner_id = ? AND archived_at IS NULL AND status <> 'locked'");
      for (const id of toArchive) update.run(now, id, ownerId);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const results = classes.map((c) => c.status === 'archivable' ? { id: c.id, status: applied ? 'archived' : 'skipped' } : c);
  const ok = results.filter((r) => r.status === 'archived' || r.status === 'unchanged').length;
  return { applied, summary: { ok, failed: results.length - ok }, results };
}`,
    tests: [
      t('best-effort applies what it can', `${has('bulkArchive')} ${DB} ${BULK_SQL} const out = mod.bulkArchive(db, [1, 2, 3, 4, 5], 1, { mode: 'best-effort', now: 900 }); assert.deepStrictEqual(out, { applied: true, summary: { ok: 3, failed: 2 }, results: [{ id: 1, status: 'archived' }, { id: 2, status: 'locked' }, { id: 3, status: 'unchanged' }, { id: 4, status: 'not_found' }, { id: 5, status: 'archived' }] }); assert.deepStrictEqual(plain(db.prepare('SELECT id, archived_at FROM tasks ORDER BY id').all()), [{ id: 1, archived_at: 900 }, { id: 2, archived_at: null }, { id: 3, archived_at: 500 }, { id: 4, archived_at: null }, { id: 5, archived_at: 900 }]);`),
      t('atomic applies nothing when blocked', `${has('bulkArchive')} ${DB} ${BULK_SQL} const out = mod.bulkArchive(db, [1, 2, 5], 1, { mode: 'atomic', now: 900 }); assert.deepStrictEqual(out, { applied: false, summary: { ok: 0, failed: 3 }, results: [{ id: 1, status: 'skipped' }, { id: 2, status: 'locked' }, { id: 5, status: 'skipped' }] }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE archived_at = 900').get().n, 0);`),
      t('atomic applies all when clear', `${has('bulkArchive')} ${DB} ${BULK_SQL} const out = mod.bulkArchive(db, [1, 3, 5], 1, { mode: 'atomic', now: 900 }); assert.equal(out.applied, true); assert.deepStrictEqual(out.summary, { ok: 3, failed: 0 }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE archived_at = 900').get().n, 2);`),
      t('a locked row that is already archived is a success', `${has('bulkArchive')} ${DB} ${BULK_SQL} db.exec("INSERT INTO tasks VALUES (6,1,'locked',700)"); const out = mod.bulkArchive(db, [6, 1], 1, { mode: 'atomic', now: 900 }); assert.deepStrictEqual(out, { applied: true, summary: { ok: 2, failed: 0 }, results: [{ id: 6, status: 'unchanged' }, { id: 1, status: 'archived' }] });`),
      t('other tenants are never touched', `${has('bulkArchive')} ${DB} ${BULK_SQL} const out = mod.bulkArchive(db, [4], 1, { mode: 'best-effort', now: 900 }); assert.deepStrictEqual(out.results, [{ id: 4, status: 'not_found' }]); assert.equal(db.prepare('SELECT archived_at FROM tasks WHERE id = 4').get().archived_at, null);`),
      t('an unexpected database error aborts the whole request', `${has('bulkArchive')} ${DB} ${BULK_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE ON tasks WHEN NEW.id = 5 BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.bulkArchive(db, [1, 5], 1, { mode: 'best-effort', now: 900 })); assert.equal(db.prepare('SELECT archived_at FROM tasks WHERE id = 1').get().archived_at, null); ${USABLE}`),
    ],
    hints: ['Classify first (pure), decide whether to apply, then write in one transaction.', 'Keep the owner scope on the UPDATE too, as defence in depth.', 'Map archivable results to "archived" or "skipped" depending on whether you applied.'],
    explanation: 'Separating classification from application makes both modes the same code with one decision in between. Reporting `unchanged` as success makes retries idempotent; reporting other tenants\' ids as `not_found` keeps the endpoint from leaking existence; one transaction guarantees atomic mode really is atomic.',
    skills: ['sql-transactions', 'authorization'],
  }),
  spotEx({
    slug: 'spot-bulk-idor',
    title: 'A bulk delete across tenants',
    prompt: 'A customer reports that a bulk delete removed tasks belonging to another organisation. (`ids` came from the request body; `org` is the authenticated organisation.) Click the faulty line.',
    code: code`
      function bulkDelete(db, ids, org) {
        const results = [];
        const del = db.prepare('DELETE FROM tasks WHERE id = ?');
        for (const id of ids) {
          const info = del.run(id);
          results.push({ id, status: info.changes ? 'deleted' : 'not_found' });
        }
        return results;
      }
    `,
    bugLines: [3, 5],
    hints: ['Where is `org` used?'],
    explanation: 'Line 3 deletes by id alone, so any id in the request is deleted regardless of owner. Both lines must change: scope the statement (`DELETE FROM tasks WHERE id = ? AND org_id = ?`) on line 3 and pass `org` on line 5 (`del.run(id, org)`).',
    skills: ['authorization', 'debugging'],
  }),
  fillEx({
    slug: 'fill-in-list',
    title: 'Classify one requested id',
    mode: 'text',
    prompt: 'Fill in the per-item status for each situation in a best-effort bulk archive.',
    template: 'Row missing, or owned by another tenant: ___\nAlready archived (even if locked): ___\nNot archived and locked: ___\nNot archived and not locked, in atomic mode after another item failed: ___',
    blanks: [['not_found', 'not found'], ['unchanged'], ['locked'], ['skipped']],
    hints: ['Missing and not-yours look the same.', 'A repeat of a completed archive is a success.'],
    explanation: 'The classes are checked in this order so retries of completed work always succeed, other tenants stay invisible, and atomic mode can explain why an archivable row was not touched.',
    skills: ['authorization'],
  }),
  writtenEx({
    slug: 'review-bulk-reassign',
    title: 'Review: a bulk reassign endpoint',
    difficulty: 2,
    format: 'pr-review',
    prompt: `Review this pull request adding \`POST /tickets/bulk-reassign\` with body \`{ ids, assigneeId }\`.

\`\`\`js
app.post('/tickets/bulk-reassign', requireUser, async (req, res) => {
  const { ids, assigneeId } = req.body;
  try {
    await Promise.all(ids.map((id) => tickets.update(id, { assigneeId })));
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'reassign failed' });
  }
});
\`\`\`

List the problems (with the request or situation that exposes each), and describe the corrected design: validation, authorization, per-item results, mode, and limits.`,
    starter: 'Problems:\n\nCorrected design:\n',
    solution: `Problems:
1. No envelope validation: ids may be missing, a string, contain duplicates or 50,000 entries; assigneeId is unchecked (could be a user from another org, or null when that is not allowed).
2. No authorization: tickets.update(id) updates any ticket id in any organization (IDOR at bulk scale); the user may also lack permission to reassign.
3. Promise.all fires every update concurrently (load spike, pool exhaustion) and rejects on the first failure; some updates have already happened, but the client gets a 500 "reassign failed", so it retries and reassigns again.
4. The response has no per-item results, so the UI cannot tell what happened.
5. No idempotency for already-assigned tickets; no audit/notification consideration.

Corrected design: validate {ids: non-empty array of positive ints, de-duplicated, max 500; assigneeId: an active member of the caller's org (or null if unassigning is allowed)}; load all tickets with one org-scoped query; classify each id: not_found (missing or other org), forbidden_state (closed tickets, if the rule says so), unchanged (already assigned to that user), reassignable; best-effort mode (tickets are independent) with updates in one transaction or chunks, scoped by org in the UPDATE; respond 200 {summary: {ok, failed}, results: [{id, status}]}; 422 for envelope errors with codes ids_required/invalid_id/too_many/invalid_assignee (400 only for a body that is not an object); write audit entries and notifications through an outbox after commit.`,
    rubric: [
      { id: 'validation', label: 'Calls out missing envelope validation, including size cap, duplicates and checking that the assignee belongs to the org.' },
      { id: 'authz', label: 'Identifies the cross-tenant update (no org scope) and requires a scoped lookup or UPDATE.' },
      { id: 'promise-all', label: 'Explains why Promise.all plus a single 500 is wrong: partial application, retries re-applying, load spikes.' },
      { id: 'per-item', label: 'Proposes a 200 response with per-item results and a summary, and names a mode (best-effort here).' },
    ],
    hints: ['Ask for each line: what if this input is hostile, huge, or half-succeeds?'],
    explanation: 'Bulk endpoints amplify every single-item mistake: a missing scope becomes a mass IDOR, and a missing per-item result turns partial success into a misleading failure.',
    skills: ['authorization', 'code-reading'],
  }),
  matchEx({
    slug: 'match-bulk-modes',
    title: 'Which mode?',
    prompt: 'Match each bulk operation to the mode that fits it.',
    pairs: [
      ['Archive selected tasks', 'best-effort: each task stands alone'],
      ['Move 3 line items between two invoices', 'atomic: both invoice totals must balance'],
      ['Mark selected notifications read', 'best-effort: a failure only affects that one'],
      ['Transfer seats between two subscriptions', 'atomic: the seat counts must add up'],
    ],
    hints: ['Do the parts only make sense together?'],
    explanation: 'Independent records tolerate partial success, and users prefer it. Operations whose parts must balance (totals, seat counts) must be atomic.',
    skills: ['sql-transactions'],
  }),
  flashcard({
    slug: 'card-not-found-not-403',
    front: 'Why report another tenant\'s id as `not_found` rather than `forbidden` in a bulk result?',
    back: 'A different status would confirm the record exists, letting an attacker probe ids. Missing and not-yours must be indistinguishable.',
    explanation: 'The same rule as single-record endpoints, applied per item.',
  }),
  stepsEx({
    slug: 'worked-bulk-endpoint',
    title: 'Designing POST /tasks/bulk-archive',
    prompt: 'Follow the design of a bulk archive endpoint for 500-item batches.',
    steps: [
      { text: 'Body: `{ "ids": [...] }`. First, validate the envelope: non-empty array of positive integers, de-duplicated, at most 500.',
        question: 'The body has 600 distinct ids. Response?',
        options: ['422 with code too_many, nothing processed', '200 processing the first 500', '413 Payload Too Large with no body, before reading any of the ids'], answer: 0 },
      { text: 'A request-level 422 with a stable code tells the client to send smaller batches. With a valid envelope, load all requested rows in one owner-scoped query and classify each id.',
        question: 'An id belongs to another tenant. Class?',
        options: ['not_found', 'forbidden', 'locked'], answer: 0 },
      { text: 'Missing and not-yours look identical. Tasks are independent, so the mode is best-effort: archive the archivable rows in one transaction and answer `200 { summary, results }`. Retrying the same request later reports the archived ones as `unchanged`, which is safe.' },
    ],
    hints: ['Envelope, scope, classify, apply, report.'],
    explanation: 'The same five steps fit almost every bulk endpoint; only the classification rules change.',
    skills: ['http-semantics'],
  }),
  ticketSplitBulkHandler,
  writtenEx({
    slug: 'explain-bulk-endpoint',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: a bounded, authorised bulk endpoint',
    prompt: 'In 2–3 sentences, explain what a bulk endpoint checks before it touches any item, how it loads and reports the items, and why another tenant\'s id is reported as `not_found`.',
    solution: 'It validates the envelope first (non-empty, de-duplicated positive ids under a cap), answering 422 with a stable code. It loads every requested row with one owner-scoped query and answers 200 with a result per item and a summary; another tenant\'s id is not_found like a missing one, because a different answer would confirm the record exists.',
    rubric: [
      { id: 'envelope', label: 'Envelope validated first, with a size cap and a request-level 422.' },
      { id: 'scoped-results', label: 'One owner-scoped query, 200 with per-item results and a summary; unchanged counts as success.' },
      { id: 'not-found-why', label: 'Why not_found for other tenants: any other status leaks that the id exists.' },
    ],
    hints: ['Envelope, scope, results.'],
    explanation: 'Bulk endpoints multiply every single-item rule by the number of ids, so the envelope cap and the owner scope matter even more than on single records.',
    skills: ['authorization', 'http-semantics'],
  }),
]);

export default module_(M, 'Bulk Actions', [bulkClient, bulkEndpoint]);
