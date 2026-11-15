import { lesson, module_, quiz, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { draftsQueueExtras } from './w16-key-ideas.mjs';
import { ref, S, drill, tested, FORMAT_USD, ELEMENTS } from './_kit.mjs';

const M = 'offline-sync';

const FIELDS = "const FIELDS = ['amountCents', 'category', 'note', 'spentOn'];";

const LOAD_DRAFTS = `export function loadDrafts(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  return data.filter((d) =>
    d !== null && typeof d === 'object' &&
    typeof d.clientId === 'string' &&
    typeof d.updatedAt === 'number' &&
    d.values !== null && typeof d.values === 'object');
}`;

const ENQUEUE = `export function enqueue(outbox, op) {
  const i = outbox.findIndex((o) => o.id === op.id);
  if (i === -1) return [...outbox, op];
  const prev = outbox[i];
  const without = outbox.filter((_, k) => k !== i);
  if (op.op === 'update' && (prev.op === 'create' || prev.op === 'update')) {
    return outbox.map((o, k) => (k === i ? { ...prev, data: { ...prev.data, ...op.data } } : o));
  }
  if (op.op === 'delete' && prev.op === 'create') return without;
  if (op.op === 'delete' && prev.op === 'update') return [...without, op];
  return [...outbox, op];
}`;

const DIFF = `${FIELDS}

export function diffFields(base, next) {
  return FIELDS.filter((f) => base[f] !== next[f]);
}`;

const MERGE = `${FIELDS}

export function mergeExpense(base, mine, theirs) {
  const merged = { ...theirs };
  const conflicts = [];
  for (const f of FIELDS) {
    if (mine[f] === theirs[f] || mine[f] === base[f]) continue;
    if (theirs[f] === base[f]) merged[f] = mine[f];
    else conflicts.push(f);
  }
  return { merged, conflicts };
}`;

const X = (id, amountCents, category, note, spentOn, version) => ({ id, amountCents, currency: 'USD', category, note, spentOn, version });

// ---------- Lesson 1: drafts and the outbox ----------

const draftsQueue = lesson('drafts-queue', 'Offline Drafts and the Outbox', `
## Working without a connection

Expenses happen in places with bad signal: a subway, a market, a plane. An offline-capable tracker keeps working and catches up later. Two pieces make that possible:

1. **Drafts**: half-filled forms saved in browser storage, so closing the tab does not lose them.
2. **The outbox**: a queue of changes (create, update, delete) the server has not confirmed yet. The UI shows them immediately and a sync loop sends them in order when the network returns.

Browser storage is simulated here with plain strings: \`localStorage\` only stores text, so drafts are serialized with \`JSON.stringify\` and read back defensively, because stored data can be corrupt, from an older version of the app, or edited by hand.

### Client ids

An expense created offline needs an id **before** the server has seen it, so later edits and deletes can refer to it. The client makes one, like \`'c-17'\`. When the server confirms the create and returns its own id \`'e93'\`, every queued operation that still says \`'c-17'\` is **remapped**. The client id also makes a natural idempotency key for the create.

### Worked example: coalescing the outbox

Sending every keystroke-level change is wasteful, and some changes cancel out. Before adding an operation, merge it with the queued one for the same id:

\`\`\`js
outbox = [{ op: 'create', id: 'c-1', data: { amountCents: 450, note: 'Coffee' } }];
enqueue(outbox, { op: 'update', id: 'c-1', data: { note: 'Coffee + bagel', amountCents: 725 } });
// -> [{ op: 'create', id: 'c-1', data: { amountCents: 725, note: 'Coffee + bagel' } }]
enqueue(that, { op: 'delete', id: 'c-1' });
// -> []
\`\`\`

The update folds into the create, because the server has never seen the original anyway. Then the delete cancels the create entirely: the expense was born and died offline, so there is nothing to send. An update followed by a delete, on the other hand, becomes just the delete, because the server does know that expense.

### Order matters

The outbox is sent **in order**, one operation at a time. A create must reach the server before an update that refers to it. If the network drops, stop and keep the rest for later; if the server rejects an operation as invalid, retrying will never help, so drop it and tell the user.

### Common mistakes

- Trusting \`JSON.parse\` of stored data without a \`try\` and a shape check.
- Sending queued operations in parallel, so an update can arrive before its create.
- Forgetting to remap client ids after a create, so the next update targets an id the server never issued.
- Retrying a validation error forever, blocking everything behind it.
`, [
  quiz({
    slug: 'quiz-client-ids',
    prompt: 'While offline, a user adds a coffee, then fixes its amount. Why does the app give the new expense a client-generated id like `c-17` right away?',
    options: [
      'So the queued update can refer to the expense before the server has assigned its real id',
      'Because the server refuses expenses without an id in the body',
      'So the expense can never be deleted by accident',
      'Because client ids are shorter than server ids',
    ],
    answer: 0,
    hints: ['The update has to say which expense it changes.'],
    explanation: 'Offline, there is no server id yet, but later operations still need to point at the expense. A client id fills that gap until the create is confirmed, and then queued operations are remapped to the server id.',
  }),
  stepsEx({
    slug: 'worked-coalesce',
    title: 'Coalesce an outbox',
    prompt: 'Goal: apply three `enqueue` calls to an empty outbox. Predict each result.',
    steps: [
      { text: 'Outbox: `[]`. Enqueue `{ op: "update", id: "e5", data: { note: "Taxi" } }` (an expense the server already has).',
        question: 'What is the outbox?', options: ['`[update e5 {note: "Taxi"}]`', '`[]`', '`[create e5 {note: "Taxi"}]`'], answer: 0 },
      { text: 'Nothing was queued for `e5`, so the update is appended. Next, enqueue `{ op: "update", id: "e5", data: { amountCents: 2300 } }`.',
        question: 'What is the outbox?', options: ['`[update e5 {note: "Taxi", amountCents: 2300}]`', '`[update e5 {note: "Taxi"}, update e5 {amountCents: 2300}]`', '`[update e5 {amountCents: 2300}]`'], answer: 0 },
      { text: 'Two updates to the same expense merge into one, keeping both fields (later values win on overlap). Finally, enqueue `{ op: "delete", id: "e5" }`.',
        question: 'What is the outbox?', options: ['`[delete e5]`', '`[]`', '`[update e5 {...}, delete e5]`'], answer: 0 },
      { text: 'The server knows `e5`, so the delete must still be sent, but the pending update is pointless and is dropped. Compare with a `create` followed by a `delete`, which leaves `[]` because the server never saw the expense.' },
    ],
    hints: ['Ask whether the server already knows about the expense.'],
    explanation: 'Coalescing keeps at most one operation per expense and removes work the server would immediately undo. Whether a delete survives depends on whether the expense exists on the server.',
    skills: ['state-management'],
  }),
  drill({
    slug: 'load-drafts',
    title: 'Load drafts defensively',
    prompt: 'Export `loadDrafts(text)` where `text` is whatever was stored (possibly `null`, corrupt, or from an old version). Parse it inside `try`; return `[]` if parsing fails or the result is not an array. Otherwise keep only entries that are non-null objects with a string `clientId`, a number `updatedAt`, and a non-null object `values`.',
    fn: 'loadDrafts',
    starter: S('loadDrafts(text)'),
    solution: LOAD_DRAFTS,
    cases: [
      [[null], []],
      [['{not json'], []],
      [['{"clientId":"c-1"}'], []],
      [['[{"clientId":"c-1","updatedAt":5,"values":{"amount":"4.50"}}]'], [{ clientId: 'c-1', updatedAt: 5, values: { amount: '4.50' } }]],
      [['[null, 3, {"clientId":7,"updatedAt":1,"values":{}}, {"clientId":"c-2","updatedAt":"x","values":{}}, {"clientId":"c-3","updatedAt":9,"values":null}, {"clientId":"c-4","updatedAt":2,"values":{}}]'], [{ clientId: 'c-4', updatedAt: 2, values: {} }]],
    ],
    hints: ['`JSON.parse(null)` returns `null`, which is not an array.', 'Check `typeof` for each required field.'],
    explanation: 'Storage outlives code: a draft written by last month\'s version, or a half-written value, must not crash the app on startup. Parsing in `try` and filtering by shape turns bad data into "no drafts" instead of a blank screen.',
    skills: ['error-handling', 'crud-validation'],
  }),
  drill({
    slug: 'save-draft',
    title: 'Save a draft',
    prompt: 'Export `saveDraft(text, draft)` (include `loadDrafts`). Load the stored drafts, replace any draft with the same `clientId` (or add it), sort by `updatedAt` descending, keep at most 20, and return the new JSON text.',
    fn: 'saveDraft',
    starter: S('saveDraft(text, draft)'),
    solution: `${LOAD_DRAFTS}

export function saveDraft(text, draft) {
  const drafts = loadDrafts(text).filter((d) => d.clientId !== draft.clientId);
  drafts.push(draft);
  drafts.sort((a, b) => b.updatedAt - a.updatedAt);
  return JSON.stringify(drafts.slice(0, 20));
}`,
    cases: [
      [[null, { clientId: 'c-1', updatedAt: 10, values: { amount: '4.50' } }], '[{"clientId":"c-1","updatedAt":10,"values":{"amount":"4.50"}}]'],
      [['[{"clientId":"c-1","updatedAt":10,"values":{"amount":"4.50"}},{"clientId":"c-2","updatedAt":5,"values":{}}]', { clientId: 'c-1', updatedAt: 20, values: { amount: '7.25' } }], '[{"clientId":"c-1","updatedAt":20,"values":{"amount":"7.25"}},{"clientId":"c-2","updatedAt":5,"values":{}}]'],
      [['garbage', { clientId: 'c-9', updatedAt: 1, values: {} }], '[{"clientId":"c-9","updatedAt":1,"values":{}}]'],
      [[JSON.stringify(Array.from({ length: 20 }, (_, i) => ({ clientId: 'd' + i, updatedAt: i + 1, values: {} }))), { clientId: 'new', updatedAt: 100, values: {} }], JSON.stringify([{ clientId: 'new', updatedAt: 100, values: {} }, ...Array.from({ length: 19 }, (_, i) => ({ clientId: 'd' + (19 - i), updatedAt: 20 - i, values: {} }))])],
    ],
    hints: ['Filter out the old copy, push the new one, then sort and cut.', "`loadDrafts(text)` handles null or bad JSON; drop the old copy by `clientId`, push the new draft, sort by `updatedAt` descending, `slice(0, 20)`, and `JSON.stringify` the result."],
    explanation: 'Upserting by client id means each form has one draft, however often it autosaves. Capping the list keeps storage bounded; storage quotas are small and shared with the rest of the app.',
  }),
  parsonsEx({
    slug: 'parsons-flush-loop',
    title: 'Flush in order',
    prompt: 'Arrange the core of the sync loop: send operations one at a time, stop on a network error, and keep what is left.',
    lines: [
      'async function flush(outbox, send) {',
      '  const queue = [...outbox];',
      '  while (queue.length > 0) {',
      '    const res = await send(queue[0]);',
      "    if (!res.ok && res.error.code === 'network') break;",
      '    queue.shift();',
      '  }',
      '  return queue;',
      '}',
    ],
    distractors: ['  await Promise.all(outbox.map(send));'],
    hints: ['Remove an operation only after it was handled.'],
    explanation: 'The loop sends the head of the queue, and removes it only once the server has answered. A network error stops the loop with that operation still at the front, so it is retried first next time. The distractor sends everything in parallel, so an update could arrive before its create.',
    skills: ['async-control-flow'],
  }),
  drill({
    slug: 'enqueue',
    title: 'Coalescing enqueue',
    prompt: `Export \`enqueue(outbox, op)\` returning a new outbox. Ops are \`{ op: 'create' | 'update' | 'delete', id, data? }\`; the outbox holds at most one op per id. If no op is queued for \`op.id\`, append it. Otherwise, with \`prev\` the queued op:

- \`update\` after \`create\` or \`update\`: merge \`data\` into \`prev\` (later values win), keeping its position and its \`op\`.
- \`delete\` after \`create\`: remove \`prev\` (nothing is sent).
- \`delete\` after \`update\`: remove \`prev\` and append the delete.
- Any other combination: append \`op\`.`,
    fn: 'enqueue',
    starter: S('enqueue(outbox, op)'),
    solution: ENQUEUE,
    cases: [
      [[[], { op: 'create', id: 'c-1', data: { amountCents: 450 } }], [{ op: 'create', id: 'c-1', data: { amountCents: 450 } }]],
      [[[{ op: 'create', id: 'c-1', data: { amountCents: 450, note: 'Coffee' } }, { op: 'update', id: 'e2', data: { note: 'x' } }], { op: 'update', id: 'c-1', data: { amountCents: 725 } }], [{ op: 'create', id: 'c-1', data: { amountCents: 725, note: 'Coffee' } }, { op: 'update', id: 'e2', data: { note: 'x' } }]],
      [[[{ op: 'create', id: 'c-1', data: {} }, { op: 'update', id: 'e2', data: {} }], { op: 'delete', id: 'c-1' }], [{ op: 'update', id: 'e2', data: {} }]],
      [[[{ op: 'update', id: 'e5', data: { note: 'Taxi' } }, { op: 'create', id: 'c-2', data: {} }], { op: 'delete', id: 'e5' }], [{ op: 'create', id: 'c-2', data: {} }, { op: 'delete', id: 'e5' }]],
      [[[{ op: 'update', id: 'e5', data: { note: 'Taxi' } }], { op: 'update', id: 'e5', data: { note: 'Cab', amountCents: 2300 } }], [{ op: 'update', id: 'e5', data: { note: 'Cab', amountCents: 2300 } }]],
    ],
    hints: ['Find the queued op for the same id first.', 'Use `map` to replace in place and `filter` to remove.'],
    explanation: 'Coalescing shrinks the outbox to the minimum the server needs. A create absorbs later edits because the server will receive the final values in one request, and a create-then-delete vanishes because the server never needs to know.',
    skills: ['state-management', 'immutability'],
  }),
  spotEx({
    slug: 'spot-missing-remap',
    title: 'The edit that went nowhere',
    prompt: 'Offline, a user adds a lunch (`c-1`) and then edits its note. After syncing, the server has the lunch with the old note, and the update failed with "expense c-1 not found". Click the line that causes it.',
    code: code`
      async function flushOutbox(queue, api) {
        const idMap = {};
        for (const op of queue) {
          const id = op.id;
          if (op.op === 'create') {
            const res = await api.create(op.data, op.id);
            idMap[op.id] = res.data.id;
          } else if (op.op === 'update') {
            await api.update(id, op.data);
          }
        }
        return idMap;
      }`,
    bugLines: [4],
    hints: ['After the create, which id should later operations use?'],
    explanation: 'Line 4 uses the queued id as-is. The create recorded `c-1 → e93` in `idMap`, but the update still sends `c-1`, an id the server never issued. It should be `const id = idMap[op.id] ?? op.id;`.',
    skills: ['debugging', 'state-management'],
  }),
  fillEx({
    slug: 'fill-coalesce',
    title: 'Fold an update into a create',
    prompt: 'Complete the coalescing branch: an update to a queued create merges its fields into the create\'s data, later values winning.',
    template: "if (op.op === 'update' && prev.op === '___') {\n  return outbox.map((o, k) => (k === i ? { ...prev, data: { ...prev.data, ___op.data } } : o));\n}",
    blanks: [["create"], ['...']],
    hints: ['Later spreads override earlier ones.'],
    explanation: 'The create has not reached the server yet, so it can simply carry the newest values. Spreading `op.data` after `prev.data` makes the update\'s fields win.',
    skills: ['immutability'],
  }),
  drill({
    slug: 'apply-pending',
    title: 'Show pending changes',
    prompt: 'Export `applyPending(serverList, outbox)` returning the list the UI shows: start from the server expenses (array order), then apply each op in order. `create` appends `{ id, ...data, pending: true }`; `update` merges `data` into the matching expense and adds `pending: true` (unknown ids are ignored); `delete` removes it. Never mutate the inputs.',
    fn: 'applyPending',
    starter: S('applyPending(serverList, outbox)'),
    solution: `export function applyPending(serverList, outbox) {
  let list = serverList;
  for (const op of outbox) {
    if (op.op === 'create') list = [...list, { id: op.id, ...op.data, pending: true }];
    else if (op.op === 'update') list = list.map((e) => (e.id === op.id ? { ...e, ...op.data, pending: true } : e));
    else if (op.op === 'delete') list = list.filter((e) => e.id !== op.id);
  }
  return list;
}`,
    cases: [
      [[[{ id: 'e1', amountCents: 100 }], []], [{ id: 'e1', amountCents: 100 }]],
      [[[{ id: 'e1', amountCents: 100, note: 'a' }, { id: 'e2', amountCents: 200 }], [{ op: 'update', id: 'e1', data: { note: 'b' } }, { op: 'delete', id: 'e2' }, { op: 'create', id: 'c-1', data: { amountCents: 450 } }]], [{ id: 'e1', amountCents: 100, note: 'b', pending: true }, { id: 'c-1', amountCents: 450, pending: true }]],
      [[[{ id: 'e1', amountCents: 100 }], [{ op: 'update', id: 'zz', data: { amountCents: 1 } }]], [{ id: 'e1', amountCents: 100 }]],
    ],
    hints: ['Replace `list` with a new array for each op.', "`create` appends `{ id, ...data, pending: true }`, `update` maps the matching item to `{ ...item, ...data, pending: true }`, and `delete` filters it out."],
    explanation: 'The UI shows the server state with the user\'s unconfirmed changes layered on top, and marks them so a small "pending" badge can appear. Because it is derived, it updates automatically as the outbox drains or the server list refreshes.',
    skills: ['state-management', 'immutability'],
  }),
  drill({
    slug: 'remap-ids',
    title: 'Remap a client id',
    prompt: 'Export `remapIds(outbox, clientId, serverId)` returning a new outbox in which every op whose `id` is `clientId` uses `serverId` instead. Other ops keep their identity.',
    fn: 'remapIds',
    starter: S('remapIds(outbox, clientId, serverId)'),
    solution: `export function remapIds(outbox, clientId, serverId) {
  return outbox.map((op) => (op.id === clientId ? { ...op, id: serverId } : op));
}`,
    cases: [
      [[[{ op: 'update', id: 'c-1', data: { note: 'x' } }, { op: 'delete', id: 'e2' }], 'c-1', 'e93'], [{ op: 'update', id: 'e93', data: { note: 'x' } }, { op: 'delete', id: 'e2' }]],
      [[[], 'c-1', 'e1'], []],
      [[[{ op: 'delete', id: 'c-10' }], 'c-1', 'e1'], [{ op: 'delete', id: 'c-10' }]],
    ],
    hints: ['Compare the whole id, so `c-10` is not touched when remapping `c-1`.', "`outbox.map((op) => (op.id === clientId ? { ...op, id: serverId } : op))` copies only the ops that change."],
    explanation: 'After a create is confirmed, any queued work for that expense must target the server id. Comparing whole ids avoids accidental prefix matches such as `c-1` and `c-10`.',
  }),
  ...draftsQueueExtras,
  tested({
    slug: 'flush-outbox',
    title: 'Challenge: flush the outbox',
    difficulty: 3,
    fn: 'flushOutbox',
    prompt: `Export \`async flushOutbox(outbox, api)\`. Send the ops strictly in order, one at a time:

- \`create\`: \`api.create(data, op.id)\` (the client id is the idempotency key). On success, record \`idMap[op.id] = res.data.id\` and remap every **later** op with that id.
- \`update\`: \`api.update(id, data)\`. \`delete\`: \`api.remove(id)\`.
- A \`network\` error stops the flush; that op and everything after it stay queued.
- Any other error drops that op and records \`{ op, error: res.error }\` in \`failed\`; continue with the next op.
- Return \`{ sent, failed, idMap, remaining }\`: \`sent\` counts successful ops and \`remaining\` holds the still-queued ops (already remapped).
- Never mutate \`outbox\`.`,
    starter: 'export async function flushOutbox(outbox, api) {\n  // your code here\n}\n',
    solution: `export async function flushOutbox(outbox, api) {
  let queue = [...outbox];
  const idMap = {};
  const failed = [];
  let sent = 0;
  while (queue.length > 0) {
    const op = queue[0];
    let res;
    if (op.op === 'create') res = await api.create(op.data, op.id);
    else if (op.op === 'update') res = await api.update(op.id, op.data);
    else res = await api.remove(op.id);
    if (!res.ok && res.error.code === 'network') break;
    queue = queue.slice(1);
    if (!res.ok) { failed.push({ op, error: res.error }); continue; }
    sent++;
    if (op.op === 'create') {
      idMap[op.id] = res.data.id;
      queue = queue.map((o) => (o.id === op.id ? { ...o, id: res.data.id } : o));
    }
  }
  return { sent, failed, idMap, remaining: queue };
}`,
    pre: `const NET = { ok: false, error: { code: 'network', message: 'offline' } };
const makeApi = (plan = {}) => { const log = []; let n = 90; const answer = (kind, id) => { const p = plan[kind + ':' + id]; return p ?? null; }; return { log, api: {
  create: async (data, key) => { log.push(['create', key]); return answer('create', key) ?? { ok: true, data: { id: 'e' + (++n), ...data } }; },
  update: async (id, data) => { log.push(['update', id]); return answer('update', id) ?? { ok: true, data: { id, ...data } }; },
  remove: async (id) => { log.push(['remove', id]); return answer('remove', id) ?? { ok: true, data: null }; },
} }; };`,
    tests: [
      ['sends in order and remaps later ops', `const { api, log } = makeApi(); const outbox = Object.freeze([{ op: 'create', id: 'c-1', data: { amountCents: 450 } }, { op: 'update', id: 'c-1', data: { note: 'Coffee' } }, { op: 'delete', id: 'e7' }]); const r = await mod.flushOutbox(outbox, api); assert.deepStrictEqual(log, [['create', 'c-1'], ['update', 'e91'], ['remove', 'e7']]); assert.deepStrictEqual(r, { sent: 3, failed: [], idMap: { 'c-1': 'e91' }, remaining: [] });`],
      ['a network error stops and keeps the rest', `const { api, log } = makeApi({ 'update:e91': NET }); const r = await mod.flushOutbox([{ op: 'create', id: 'c-1', data: {} }, { op: 'update', id: 'c-1', data: { note: 'x' } }, { op: 'delete', id: 'e7' }], api); assert.deepStrictEqual(log, [['create', 'c-1'], ['update', 'e91']]); assert.equal(r.sent, 1); assert.deepStrictEqual(r.remaining, [{ op: 'update', id: 'e91', data: { note: 'x' } }, { op: 'delete', id: 'e7' }]); assert.deepStrictEqual(r.idMap, { 'c-1': 'e91' });`],
      ['rejected ops are dropped and reported', `const bad = { ok: false, error: { code: 'validation', message: 'invalid patch' } }; const { api } = makeApi({ 'update:e5': bad }); const r = await mod.flushOutbox([{ op: 'update', id: 'e5', data: { amountCents: -1 } }, { op: 'delete', id: 'e6' }], api); assert.equal(r.sent, 1); assert.deepStrictEqual(r.failed, [{ op: { op: 'update', id: 'e5', data: { amountCents: -1 } }, error: bad.error }]); assert.deepStrictEqual(r.remaining, []);`],
      ['an immediate network error sends nothing', `const { api, log } = makeApi({ 'create:c-1': NET }); const outbox = [{ op: 'create', id: 'c-1', data: {} }]; const r = await mod.flushOutbox(outbox, api); assert.deepStrictEqual(r, { sent: 0, failed: [], idMap: {}, remaining: [{ op: 'create', id: 'c-1', data: {} }] }); assert.equal(log.length, 1); assert.equal(outbox.length, 1);`],
      ['ops are sent one at a time', `let active = 0, peak = 0; const slow = async () => { active++; peak = Math.max(peak, active); await new Promise((r) => setTimeout(r, 3)); active--; return { ok: true, data: { id: 'e1' } }; }; await mod.flushOutbox([{ op: 'delete', id: 'a' }, { op: 'delete', id: 'b' }, { op: 'delete', id: 'c' }], { create: slow, update: slow, remove: slow }); assert.equal(peak, 1, 'await each op before sending the next');`],
    ],
    hints: ['Work on a copy of the queue and only drop the head once it was handled.', 'After a successful create, remap the rest of the queue before continuing.', 'Distinguish network errors (stop) from other errors (drop and report).'],
    explanation: 'The sync loop preserves the order the user acted in, which is what keeps an update from racing ahead of its create. Network errors are temporary, so they stop the loop with nothing lost; validation errors are permanent, so they are reported and skipped instead of blocking the queue forever. Using the client id as the idempotency key means a create that was sent but not acknowledged can be safely resent next time.',
    skills: ['async-control-flow', 'idempotency'],
  }),
  drill({
    slug: 'next-attempt',
    title: 'Back off after a failure',
    prompt: 'Export `nextAttempt(op, result, now)` for the sync scheduler. If `result.ok`, return `"done"`. If the error code is anything other than `"network"`, return `"drop"`. For a network error, return a new op with `attempts` incremented (missing means 0) and `nextAt = now + Math.min(1000 * 2 ** previousAttempts, 60000)`.',
    fn: 'nextAttempt',
    starter: S('nextAttempt(op, result, now)'),
    solution: `export function nextAttempt(op, result, now) {
  if (result.ok) return 'done';
  if (result.error.code !== 'network') return 'drop';
  const previous = op.attempts ?? 0;
  return { ...op, attempts: previous + 1, nextAt: now + Math.min(1000 * 2 ** previous, 60000) };
}`,
    cases: [
      [[{ op: 'delete', id: 'e1' }, { ok: true, data: null }, 0], 'done'],
      [[{ op: 'delete', id: 'e1' }, { ok: false, error: { code: 'not_found', message: 'gone' } }, 0], 'drop'],
      [[{ op: 'delete', id: 'e1' }, { ok: false, error: { code: 'network', message: 'x' } }, 5000], { op: 'delete', id: 'e1', attempts: 1, nextAt: 6000 }],
      [[{ op: 'delete', id: 'e1', attempts: 3 }, { ok: false, error: { code: 'network', message: 'x' } }, 5000], { op: 'delete', id: 'e1', attempts: 4, nextAt: 13000 }],
      [[{ op: 'delete', id: 'e1', attempts: 10 }, { ok: false, error: { code: 'network', message: 'x' } }, 0], { op: 'delete', id: 'e1', attempts: 11, nextAt: 60000 }],
    ],
    hints: ['The delay doubles with each previous attempt and is capped at a minute.', "`const prev = op.attempts ?? 0`; return `{ ...op, attempts: prev + 1, nextAt: now + Math.min(1000 * 2 ** prev, 60000) }` for a network error."],
    explanation: 'Exponential backoff stops a phone with a flaky connection from hammering the server, and the cap keeps the wait reasonable. Only network failures are rescheduled, matching the flush rules: permanent errors are dropped, not retried.',
    skills: ['reliability'],
    reviewOf: ref(M, 'drafts-queue', 'flush-outbox'),
  }),
]);

// ---------- Lesson 2: conflicts ----------

const LABELS = "const LABELS = { amountCents: 'Amount', category: 'Category', note: 'Note', spentOn: 'Date' };";

const conflicts = lesson('conflicts', 'Sync Conflicts and Versions', `
## Two devices, one expense

You edit an expense's note on your phone while offline. Meanwhile your partner fixes its amount on the laptop. When the phone syncs, what should happen?

**Last write wins** (the phone simply sends the whole expense) silently throws away the laptop's amount fix. Instead, every expense carries a \`version\` number, and the server only accepts a change made against the current version. This is **optimistic concurrency**: no locks, just a check at write time.

\`\`\`js
// server
if (patch.version !== current.version) return conflict(current);   // 409
return ok({ ...current, ...fields, version: current.version + 1 });
\`\`\`

A 409 response includes the current server copy, so the client can sort it out without another request.

### Worked example: a three-way merge

The client knows three versions of the expense:

- **base**: what it had when the user started editing,
- **mine**: the user's edited copy,
- **theirs**: the current server copy from the 409.

For each field, compare all three:

\`\`\`js
if (mine[f] === theirs[f] || mine[f] === base[f]) continue;  // nothing to bring over
if (theirs[f] === base[f]) merged[f] = mine[f];              // only I changed it
else conflicts.push(f);                                      // we both changed it
\`\`\`

Take base \`{ amountCents: 1200, note: 'Lunch' }\`, mine \`{ 1200, 'Lunch with Sam' }\` and theirs \`{ 1250, 'Lunch' }\`. For \`amountCents\`, mine equals base, so the merged copy keeps theirs: \`1250\`. For \`note\`, theirs equals base, so mine wins: \`'Lunch with Sam'\`. No field was changed on both sides, so there is no conflict, and the client resends the merged fields with the **new** version. Only when both sides changed the same field to different values does the user have to choose.

### Common mistakes

- Sending the whole object on every save, so fields you did not touch overwrite someone else's change.
- Forgetting to bump the version on the server, so stale writes keep being accepted.
- Retrying with the old version after a merge, which conflicts forever.
- Treating "both changed it to the same value" as a conflict.
`, [
  quiz({
    slug: 'quiz-lww',
    prompt: 'The phone saves an expense by sending the whole object (`PUT`) with no version check. While it was offline, the laptop changed the amount. What happens?',
    options: [
      'The phone\'s stale amount overwrites the laptop\'s fix without anyone noticing',
      'The server rejects the phone\'s request with 409',
      'The server merges the two edits automatically',
      'The laptop\'s change is kept because it happened first',
    ],
    answer: 0,
    hints: ['Without a version, the server cannot tell the phone\'s copy is stale.'],
    explanation: 'Whole-object writes without a version check are "last write wins": whichever device syncs last replaces every field. Versions let the server detect the stale write, and minimal patches limit what each write can overwrite.',
    skills: ['consistency'],
  }),
  stepsEx({
    slug: 'worked-three-way',
    title: 'Merge two edits',
    prompt: 'Goal: merge base `{ amountCents: 1200, category: "food", note: "Lunch" }`, mine `{ 1200, "fun", "Lunch with Sam" }` and theirs `{ 1250, "food", "Team lunch" }`. Predict each field.',
    steps: [
      { text: 'Field `amountCents`: base 1200, mine 1200, theirs 1250.',
        question: 'What does the merged copy hold?', options: ['1250, because only theirs changed it', '1200, because mine wins', 'A conflict'], answer: 0 },
      { text: 'Only the server changed the amount, so the merged copy keeps 1250. Field `category`: base `food`, mine `fun`, theirs `food`.',
        question: 'What does the merged copy hold?', options: ['`fun`, because only mine changed it', '`food`, because theirs has the newer version', 'A conflict'], answer: 0 },
      { text: 'Only I changed the category, so mine wins. Field `note`: base `Lunch`, mine `Lunch with Sam`, theirs `Team lunch`.',
        question: 'What does the merge report?', options: ['A conflict on `note`', '`Lunch with Sam`, because mine wins', '`Team lunch`, because theirs wins silently'], answer: 0 },
      { text: 'Both sides changed the note to different text, so `conflicts` is `["note"]`. The merged copy holds theirs for now, and the app asks the user which note to keep. The other two fields merged automatically.' },
    ],
    hints: ['A field conflicts only if both sides changed it, differently.'],
    explanation: 'Comparing each side against the common base tells you who changed what. Most concurrent edits touch different fields and merge cleanly; only true overlaps need a person.',
    skills: ['consistency'],
  }),
  drill({
    slug: 'server-patch',
    title: 'Versioned PATCH on the server',
    prompt: `Export \`applyPatch(current, patch)\`. \`patch\` is \`{ version, ...fields }\`. If \`patch.version !== current.version\`, return \`{ status: 409, body: { ok: false, error: { code: 'conflict', message: 'expense was changed' }, current } }\`. Otherwise return \`{ status: 200, body: { ok: true, data } }\` where \`data\` is \`current\` with the fields applied and \`version\` incremented. Do not mutate \`current\`.`,
    fn: 'applyPatch',
    starter: S('applyPatch(current, patch)'),
    solution: `export function applyPatch(current, patch) {
  const { version, ...fields } = patch;
  if (version !== current.version) {
    return { status: 409, body: { ok: false, error: { code: 'conflict', message: 'expense was changed' }, current } };
  }
  return { status: 200, body: { ok: true, data: { ...current, ...fields, version: current.version + 1 } } };
}`,
    cases: [
      [[X('e1', 1200, 'food', 'Lunch', '2026-10-16', 3), { version: 3, note: 'Lunch with Sam' }], { status: 200, body: { ok: true, data: X('e1', 1200, 'food', 'Lunch with Sam', '2026-10-16', 4) } }],
      [[X('e1', 1250, 'food', 'Lunch', '2026-10-16', 4), { version: 3, note: 'Lunch with Sam' }], { status: 409, body: { ok: false, error: { code: 'conflict', message: 'expense was changed' }, current: X('e1', 1250, 'food', 'Lunch', '2026-10-16', 4) } }],
      [[X('e2', 500, 'fun', '', '2026-10-01', 1), { version: 1, amountCents: 650, category: 'food' }], { status: 200, body: { ok: true, data: X('e2', 650, 'food', '', '2026-10-01', 2) } }],
    ],
    hints: ['Separate `version` from the fields with rest destructuring.', 'The new version comes from `current`, not from the patch.'],
    explanation: 'The version check turns a silent overwrite into an explicit 409. Returning the current copy in the conflict response saves the client a round trip, and incrementing the version on every accepted write makes any older copy detectably stale.',
    skills: ['consistency', 'http-semantics'],
  }),
  drill({
    slug: 'diff-fields',
    title: 'Which fields changed?',
    prompt: 'Export `diffFields(base, next)` returning the names of the editable fields (`amountCents`, `category`, `note`, `spentOn`, in that order) whose values differ.',
    fn: 'diffFields',
    starter: S('diffFields(base, next)'),
    solution: DIFF,
    cases: [
      [[X('e1', 1200, 'food', 'Lunch', '2026-10-16', 3), X('e1', 1200, 'food', 'Lunch', '2026-10-16', 3)], []],
      [[X('e1', 1200, 'food', 'Lunch', '2026-10-16', 3), X('e1', 1250, 'food', 'Lunch!', '2026-10-16', 3)], ['amountCents', 'note']],
      [[X('e1', 1200, 'food', 'Lunch', '2026-10-16', 3), X('e1', 1200, 'fun', 'Lunch', '2026-10-15', 9)], ['category', 'spentOn']],
    ],
    hints: ['Ignore `id`, `currency` and `version`.', "`['amountCents', 'category', 'note', 'spentOn'].filter((f) => base[f] !== next[f])` keeps the fixed order."],
    explanation: 'The diff is what goes into a minimal PATCH. Sending only changed fields means a save cannot overwrite fields the user never touched, which shrinks the chance of conflicts in the first place.',
  }),
  parsonsEx({
    slug: 'parsons-merge-field',
    title: 'Merge one field',
    prompt: 'Arrange the per-field rule of a three-way merge.',
    lines: [
      'for (const f of FIELDS) {',
      '  if (mine[f] === theirs[f] || mine[f] === base[f]) continue;',
      '  if (theirs[f] === base[f]) merged[f] = mine[f];',
      '  else conflicts.push(f);',
      '}',
    ],
    distractors: ['  if (mine[f] !== base[f]) merged[f] = mine[f];'],
    hints: ['Skip fields where mine brings nothing new.'],
    explanation: 'First skip fields where mine adds nothing, then take mine where only I changed it, else record a conflict. The distractor takes mine whenever I changed a field, silently discarding the other device\'s edit to the same field.',
    skills: ['consistency'],
  }),
  drill({
    slug: 'three-way-merge',
    title: 'Three-way merge',
    prompt: 'Export `mergeExpense(base, mine, theirs)` returning `{ merged, conflicts }`. Start `merged` as a copy of `theirs` (so it carries the server version). For each editable field (`amountCents`, `category`, `note`, `spentOn`): if mine equals theirs or mine equals base, keep theirs; if theirs equals base, take mine; otherwise add the field to `conflicts` (in field order) and keep theirs.',
    fn: 'mergeExpense',
    starter: S('mergeExpense(base, mine, theirs)'),
    solution: MERGE,
    cases: [
      [[X('e1', 1200, 'food', 'Lunch', '2026-10-16', 3), X('e1', 1200, 'food', 'Lunch with Sam', '2026-10-16', 3), X('e1', 1250, 'food', 'Lunch', '2026-10-16', 4)], { merged: X('e1', 1250, 'food', 'Lunch with Sam', '2026-10-16', 4), conflicts: [] }],
      [[X('e1', 1200, 'food', 'Lunch', '2026-10-16', 3), X('e1', 1200, 'fun', 'Lunch with Sam', '2026-10-16', 3), X('e1', 1250, 'food', 'Team lunch', '2026-10-16', 4)], { merged: X('e1', 1250, 'fun', 'Team lunch', '2026-10-16', 4), conflicts: ['note'] }],
      [[X('e1', 1200, 'food', 'Lunch', '2026-10-16', 3), X('e1', 1300, 'food', 'Lunch', '2026-10-15', 3), X('e1', 1300, 'food', 'Lunch', '2026-10-14', 5)], { merged: X('e1', 1300, 'food', 'Lunch', '2026-10-14', 5), conflicts: ['spentOn'] }],
    ],
    hints: ['Compare each side with the base to learn who changed the field.', "For each field: if `mine === theirs` or `mine === base` keep theirs; else if `theirs === base` set `merged[f] = mine`; otherwise push `f` to `conflicts`."],
    explanation: 'The base makes intent visible: a field equal to the base was not touched on that side. Matching changes (both set 1300) are not conflicts, and the merged copy carries the server\'s version so the follow-up PATCH can succeed.',
    skills: ['consistency'],
  }),
  spotEx({
    slug: 'spot-version-not-bumped',
    title: 'Stale writes keep winning',
    prompt: 'Two phones both start editing version 3 of an expense. Both saves succeed, and the second silently overwrites the first. The second save should have received a 409. Click the faulty line.',
    code: code`
      function applyPatch(current, patch) {
        const { version, ...fields } = patch;
        if (version !== current.version) {
          return { status: 409, body: { ok: false, error: { code: 'conflict', message: 'expense was changed' }, current } };
        }
        const data = { ...current, ...fields, version: current.version };
        return { status: 200, body: { ok: true, data } };
      }`,
    bugLines: [6],
    hints: ['After the first save, what version does the expense have?'],
    explanation: 'Line 6 keeps the old version number, so after the first save the expense is still version 3, and the second phone\'s patch for version 3 passes the check. Every accepted write must use `version: current.version + 1`.',
    skills: ['debugging', 'consistency'],
  }),
  fillEx({
    slug: 'fill-merge-rule',
    title: 'Who changed it?',
    prompt: 'Complete the merge rule for one field `f`.',
    template: "if (mine[f] === theirs[f] || mine[f] === ___[f]) continue;\nif (theirs[f] === base[f]) merged[f] = ___[f];\nelse conflicts.push(f);",
    blanks: [['base'], ['mine']],
    hints: ['A field equal to the base was not changed on that side.'],
    explanation: 'If mine still equals the base, I did not change the field, so the server copy stands. If theirs equals the base, only I changed it, so my value goes into the merge. Anything else is a real conflict.',
    skills: ['consistency'],
  }),
  drill({
    slug: 'resolve-conflicts',
    title: 'Apply the user\'s choices',
    prompt: 'Export `resolveConflicts(merged, mine, conflicts, choices)`. `choices` maps a field to `"mine"` or `"theirs"`. If any field in `conflicts` has no valid choice, return `null`. Otherwise return a copy of `merged` where every field chosen as `"mine"` takes the value from `mine`.',
    fn: 'resolveConflicts',
    starter: S('resolveConflicts(merged, mine, conflicts, choices)'),
    solution: `export function resolveConflicts(merged, mine, conflicts, choices) {
  if (conflicts.some((f) => choices[f] !== 'mine' && choices[f] !== 'theirs')) return null;
  const out = { ...merged };
  for (const f of conflicts) if (choices[f] === 'mine') out[f] = mine[f];
  return out;
}`,
    cases: [
      [[X('e1', 1250, 'fun', 'Team lunch', '2026-10-16', 4), X('e1', 1200, 'fun', 'Lunch with Sam', '2026-10-16', 3), ['note'], { note: 'mine' }], X('e1', 1250, 'fun', 'Lunch with Sam', '2026-10-16', 4)],
      [[X('e1', 1250, 'fun', 'Team lunch', '2026-10-16', 4), X('e1', 1200, 'fun', 'Lunch with Sam', '2026-10-16', 3), ['note'], { note: 'theirs' }], X('e1', 1250, 'fun', 'Team lunch', '2026-10-16', 4)],
      [[X('e1', 1250, 'fun', 'Team lunch', '2026-10-14', 4), X('e1', 1200, 'fun', 'Lunch with Sam', '2026-10-15', 3), ['note', 'spentOn'], { note: 'mine' }], null],
      [[X('e1', 1, 'fun', '', '2026-10-14', 4), X('e1', 1, 'fun', 'x', '2026-10-14', 3), ['note'], { note: 'both' }], null],
    ],
    hints: ['Check every conflict has a choice before building the result.', "Return `null` unless every conflict field has `'mine'` or `'theirs'`; then copy `merged` and overwrite each `'mine'` field from `mine`."],
    explanation: 'The save button stays disabled until every conflict has an explicit answer, so nothing is resolved by accident. The resolved copy still carries the server\'s version, ready for the next PATCH.',
    skills: ['consistency'],
  }),
  drill({
    slug: 'conflict-dialog',
    title: 'ConflictDialog',
    prompt: `Export \`ConflictDialog({ conflicts, mine, theirs })\`. ${ELEMENTS} Return \`{ type: "div", props: { role: "dialog", className: "conflicts" }, children: rows }\` with one row per conflicting field: \`{ type: "div", props: { key: field, className: "conflict-row" }, children: [label, mineButton, theirsButton] }\`.

- \`label\` is \`{ type: "strong", props: {}, children: [name] }\` with names \`Amount\`, \`Category\`, \`Note\`, \`Date\`.
- Each button is \`{ type: "button", props: { type: "button", "data-field": field, "data-choice": "mine" | "theirs" }, children: ["Mine: " + text] }\` (or \`"Theirs: "\`).
- \`text\` formats \`amountCents\` as \`en-US\` USD, shows an empty note as \`"(empty)"\`, and shows other values as they are.`,
    fn: 'ConflictDialog',
    starter: S('ConflictDialog({ conflicts, mine, theirs })'),
    solution: `${FORMAT_USD}

${LABELS}

const show = (field, value) => (field === 'amountCents' ? formatUsd(value) : value === '' ? '(empty)' : String(value));

export function ConflictDialog({ conflicts, mine, theirs }) {
  const button = (field, choice, label, value) => ({
    type: 'button',
    props: { type: 'button', 'data-field': field, 'data-choice': choice },
    children: [label + show(field, value)],
  });
  const rows = conflicts.map((field) => ({
    type: 'div',
    props: { key: field, className: 'conflict-row' },
    children: [
      { type: 'strong', props: {}, children: [LABELS[field]] },
      button(field, 'mine', 'Mine: ', mine[field]),
      button(field, 'theirs', 'Theirs: ', theirs[field]),
    ],
  }));
  return { type: 'div', props: { role: 'dialog', className: 'conflicts' }, children: rows };
}`,
    cases: [
      [[{ conflicts: ['amountCents', 'note'], mine: X('e1', 1200, 'food', '', '2026-10-16', 3), theirs: X('e1', 1250, 'food', 'Team lunch', '2026-10-16', 4) }], { type: 'div', props: { role: 'dialog', className: 'conflicts' }, children: [
        { type: 'div', props: { key: 'amountCents', className: 'conflict-row' }, children: [
          { type: 'strong', props: {}, children: ['Amount'] },
          { type: 'button', props: { type: 'button', 'data-field': 'amountCents', 'data-choice': 'mine' }, children: ['Mine: $12.00'] },
          { type: 'button', props: { type: 'button', 'data-field': 'amountCents', 'data-choice': 'theirs' }, children: ['Theirs: $12.50'] },
        ] },
        { type: 'div', props: { key: 'note', className: 'conflict-row' }, children: [
          { type: 'strong', props: {}, children: ['Note'] },
          { type: 'button', props: { type: 'button', 'data-field': 'note', 'data-choice': 'mine' }, children: ['Mine: (empty)'] },
          { type: 'button', props: { type: 'button', 'data-field': 'note', 'data-choice': 'theirs' }, children: ['Theirs: Team lunch'] },
        ] },
      ] }],
      [[{ conflicts: ['spentOn'], mine: X('e1', 1, 'food', '', '2026-10-15', 3), theirs: X('e1', 1, 'food', '', '2026-10-14', 4) }], { type: 'div', props: { role: 'dialog', className: 'conflicts' }, children: [
        { type: 'div', props: { key: 'spentOn', className: 'conflict-row' }, children: [
          { type: 'strong', props: {}, children: ['Date'] },
          { type: 'button', props: { type: 'button', 'data-field': 'spentOn', 'data-choice': 'mine' }, children: ['Mine: 2026-10-15'] },
          { type: 'button', props: { type: 'button', 'data-field': 'spentOn', 'data-choice': 'theirs' }, children: ['Theirs: 2026-10-14'] },
        ] },
      ] }],
      [[{"conflicts":["category","spentOn"],"mine":{"id":"e1","amountCents":100,"currency":"USD","category":"fun","note":"","spentOn":"2026-10-01","version":3},"theirs":{"id":"e1","amountCents":100,"currency":"USD","category":"food","note":"","spentOn":"2026-10-02","version":4}}], {"type":"div","props":{"role":"dialog","className":"conflicts"},"children":[{"type":"div","props":{"key":"category","className":"conflict-row"},"children":[{"type":"strong","props":{},"children":["Category"]},{"type":"button","props":{"type":"button","data-field":"category","data-choice":"mine"},"children":["Mine: fun"]},{"type":"button","props":{"type":"button","data-field":"category","data-choice":"theirs"},"children":["Theirs: food"]}]},{"type":"div","props":{"key":"spentOn","className":"conflict-row"},"children":[{"type":"strong","props":{},"children":["Date"]},{"type":"button","props":{"type":"button","data-field":"spentOn","data-choice":"mine"},"children":["Mine: 2026-10-01"]},{"type":"button","props":{"type":"button","data-field":"spentOn","data-choice":"theirs"},"children":["Theirs: 2026-10-02"]}]}]}],
    ],
    hints: ['Write a small `show(field, value)` helper for the display text.', "`show('amountCents', v)` formats USD, `show('note', '')` gives `'(empty)'`, and every other field is shown as it is; build each row from the label and two buttons."],
    explanation: 'The dialog shows both values side by side in human terms (formatted money, a visible placeholder for an empty note), and each button carries the field and choice a click handler would feed into `resolveConflicts`.',
    skills: ['react-rendering'],
  }),
  tested({
    slug: 'sync-edit',
    title: 'Challenge: sync an edit through conflicts',
    difficulty: 3,
    fn: 'syncEdit',
    prompt: `Export \`async syncEdit(api, base, mine)\` (include \`diffFields\` and \`mergeExpense\`). \`api.patch(id, body)\` resolves to \`{ ok: true, data }\` or \`{ ok: false, error, current? }\` (a \`conflict\` error includes \`current\`).

1. If \`diffFields(base, mine)\` is empty, return \`{ status: 'unchanged' }\` without calling the API.
2. Send \`{ version: base.version, ...changedFields }\` (values from \`mine\`).
3. On success return \`{ status: 'saved', expense: res.data }\`.
4. On a \`conflict\`: merge with \`mergeExpense(base, mine, res.current)\`. If there are conflicts, return \`{ status: 'conflict', merged, conflicts }\`. Otherwise treat \`res.current\` as the new base and \`merged\` as the new mine; if nothing differs any more, return \`{ status: 'saved', expense: res.current }\`; else send again with the new version.
5. Any other error returns \`{ status: 'failed', error: res.error }\`.
6. Send at most 3 requests. If the third still conflicts, return \`{ status: 'failed', error: { code: 'conflict', message: 'too many conflicts' } }\`.`,
    starter: 'export async function syncEdit(api, base, mine) {\n  // your code here\n}\n',
    solution: `${DIFF.replace('export function diffFields', 'function diffFields')}

function mergeExpense(base, mine, theirs) {
  const merged = { ...theirs };
  const conflicts = [];
  for (const f of FIELDS) {
    if (mine[f] === theirs[f] || mine[f] === base[f]) continue;
    if (theirs[f] === base[f]) merged[f] = mine[f];
    else conflicts.push(f);
  }
  return { merged, conflicts };
}

export async function syncEdit(api, base, mine) {
  let changed = diffFields(base, mine);
  if (changed.length === 0) return { status: 'unchanged' };
  for (let attempt = 1; attempt <= 3; attempt++) {
    const body = { version: base.version };
    for (const f of changed) body[f] = mine[f];
    const res = await api.patch(base.id, body);
    if (res.ok) return { status: 'saved', expense: res.data };
    if (res.error.code !== 'conflict') return { status: 'failed', error: res.error };
    const { merged, conflicts } = mergeExpense(base, mine, res.current);
    if (conflicts.length) return { status: 'conflict', merged, conflicts };
    base = res.current;
    mine = merged;
    changed = diffFields(base, mine);
    if (changed.length === 0) return { status: 'saved', expense: res.current };
  }
  return { status: 'failed', error: { code: 'conflict', message: 'too many conflicts' } };
}`,
    pre: `const X = (amountCents, category, note, spentOn, version) => ({ id: 'e1', amountCents, currency: 'USD', category, note, spentOn, version });
const server = (initial, edits = []) => { let cur = initial; const sent = []; return { sent, api: { patch: async (id, body) => {
  sent.push(body);
  const edit = edits.shift(); if (edit) cur = { ...cur, ...edit, version: cur.version + 1 };
  const { version, ...fields } = body;
  if (version !== cur.version) return { ok: false, error: { code: 'conflict', message: 'expense was changed' }, current: cur };
  cur = { ...cur, ...fields, version: cur.version + 1 }; return { ok: true, data: cur };
} } }; };`,
    tests: [
      ['unchanged sends nothing', `const s = server(X(1200, 'food', 'Lunch', '2026-10-16', 3)); const b = X(1200, 'food', 'Lunch', '2026-10-16', 3); assert.deepStrictEqual(await mod.syncEdit(s.api, b, { ...b }), { status: 'unchanged' }); assert.equal(s.sent.length, 0);`],
      ['sends only changed fields', `const s = server(X(1200, 'food', 'Lunch', '2026-10-16', 3)); const r = await mod.syncEdit(s.api, X(1200, 'food', 'Lunch', '2026-10-16', 3), X(1200, 'food', 'Lunch with Sam', '2026-10-16', 3)); assert.deepStrictEqual(s.sent, [{ version: 3, note: 'Lunch with Sam' }]); assert.deepStrictEqual(r, { status: 'saved', expense: X(1200, 'food', 'Lunch with Sam', '2026-10-16', 4) });`],
      ['merges a non-overlapping concurrent edit and retries', `const s = server(X(1200, 'food', 'Lunch', '2026-10-16', 3), [{ amountCents: 1250 }]); const r = await mod.syncEdit(s.api, X(1200, 'food', 'Lunch', '2026-10-16', 3), X(1200, 'food', 'Lunch with Sam', '2026-10-16', 3)); assert.deepStrictEqual(s.sent, [{ version: 3, note: 'Lunch with Sam' }, { version: 4, note: 'Lunch with Sam' }]); assert.deepStrictEqual(r, { status: 'saved', expense: X(1250, 'food', 'Lunch with Sam', '2026-10-16', 5) });`],
      ['reports a real conflict', `const s = server(X(1200, 'food', 'Lunch', '2026-10-16', 3), [{ note: 'Team lunch' }]); const r = await mod.syncEdit(s.api, X(1200, 'food', 'Lunch', '2026-10-16', 3), X(1200, 'fun', 'Lunch with Sam', '2026-10-16', 3)); assert.deepStrictEqual(r, { status: 'conflict', merged: X(1200, 'fun', 'Team lunch', '2026-10-16', 4), conflicts: ['note'] }); assert.equal(s.sent.length, 1);`],
      ['identical concurrent edit counts as saved', `const s = server(X(1200, 'food', 'Lunch', '2026-10-16', 3), [{ note: 'Lunch with Sam' }]); const r = await mod.syncEdit(s.api, X(1200, 'food', 'Lunch', '2026-10-16', 3), X(1200, 'food', 'Lunch with Sam', '2026-10-16', 3)); assert.deepStrictEqual(r, { status: 'saved', expense: X(1200, 'food', 'Lunch with Sam', '2026-10-16', 4) }); assert.equal(s.sent.length, 1);`],
      ['gives up after three conflicting attempts', `const s = server(X(1200, 'food', 'Lunch', '2026-10-16', 3), [{ amountCents: 1 }, { amountCents: 2 }, { amountCents: 3 }]); const r = await mod.syncEdit(s.api, X(1200, 'food', 'Lunch', '2026-10-16', 3), X(1200, 'food', 'Dinner', '2026-10-16', 3)); assert.deepStrictEqual(r, { status: 'failed', error: { code: 'conflict', message: 'too many conflicts' } }); assert.equal(s.sent.length, 3);`],
      ['other errors fail immediately', `const api = { patch: async () => ({ ok: false, error: { code: 'not_found', message: 'gone' } }) }; const r = await mod.syncEdit(api, X(1, 'food', 'a', '2026-10-16', 1), X(1, 'food', 'b', '2026-10-16', 1)); assert.deepStrictEqual(r, { status: 'failed', error: { code: 'not_found', message: 'gone' } });`],
    ],
    hints: ['Loop at most three times; each pass builds the body from the current base and mine.', 'After a clean merge, the server copy becomes the new base and the merged copy the new mine.', 'Recompute the diff after merging; it may be empty.'],
    explanation: 'This is optimistic concurrency end to end: send a minimal versioned patch, and on a 409 merge against the server copy instead of overwriting it. Non-overlapping edits from two devices both survive without bothering the user, true overlaps are surfaced, and the attempt cap stops a pathological edit war from looping forever.',
    skills: ['consistency', 'async-control-flow'],
  }),
  drill({
    slug: 'lww-merge',
    title: 'Field-level last writer wins',
    prompt: 'A different conflict strategy: each replica is `{ values, stamps }` where `stamps[field]` is the logical time of that field\'s last write. Export `lwwMerge(a, b)` returning a new replica with, for every field in either replica, the value and stamp of the side with the **higher** stamp (a missing stamp counts as -1). On a tie, take the side whose value has the larger `String(value)`, so the merge gives the same answer in either order.',
    fn: 'lwwMerge',
    starter: S('lwwMerge(a, b)'),
    solution: `export function lwwMerge(a, b) {
  const fields = [...new Set([...Object.keys(a.values), ...Object.keys(b.values)])];
  const values = {};
  const stamps = {};
  for (const f of fields) {
    const sa = a.stamps[f] ?? -1;
    const sb = b.stamps[f] ?? -1;
    const useA = sa > sb || (sa === sb && String(a.values[f]) >= String(b.values[f]));
    values[f] = useA ? a.values[f] : b.values[f];
    stamps[f] = useA ? sa : sb;
  }
  return { values, stamps };
}`,
    cases: [
      [[{ values: { note: 'Lunch with Sam', amountCents: 1200 }, stamps: { note: 5, amountCents: 1 } }, { values: { note: 'Lunch', amountCents: 1250 }, stamps: { note: 1, amountCents: 4 } }], { values: { note: 'Lunch with Sam', amountCents: 1250 }, stamps: { note: 5, amountCents: 4 } }],
      [[{ values: { note: 'b' }, stamps: { note: 3 } }, { values: { note: 'a' }, stamps: { note: 3 } }], { values: { note: 'b' }, stamps: { note: 3 } }],
      [[{ values: { note: 'a' }, stamps: { note: 3 } }, { values: { note: 'b' }, stamps: { note: 3 } }], { values: { note: 'b' }, stamps: { note: 3 } }],
      [[{ values: { category: 'fun' }, stamps: { category: 2 } }, { values: { note: 'x' }, stamps: { note: 7 } }], { values: { category: 'fun', note: 'x' }, stamps: { category: 2, note: 7 } }],
    ],
    hints: ['Collect the union of field names first.', 'The tiebreak must not depend on which replica is `a`.'],
    explanation: 'Per-field timestamps keep non-overlapping edits from different devices, like the three-way merge, but resolve true overlaps automatically instead of asking the user. A deterministic tiebreak is essential: two devices merging the same pair must end up identical, or they will never converge.',
    skills: ['consistency'],
    reviewOf: ref(M, 'conflicts', 'sync-edit'),
  }),
]);

export default module_(M, 'Offline Drafts & Sync', [draftsQueue, conflicts]);
