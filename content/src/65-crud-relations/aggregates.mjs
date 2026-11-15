import { lesson, module_, codeEx, quiz, outputEx, flashcard, spotEx, matchEx, stepsEx, parsonsEx, fillEx, writtenEx, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB, USABLE } from '../_crud.mjs';
import { TX_LOG, txWrapped, ORDER_SQL, CHECKLIST_SQL } from './_local.mjs';

const { t, ref, S, has } = crudHelpers('crud-relations');
const M = 'aggregates';

const LINES = "plain(db.prepare('SELECT id, order_id, sku, qty FROM order_lines ORDER BY id').all())";
const LINES_SEED = "[{ id: 11, order_id: 1, sku: 'A', qty: 1 }, { id: 12, order_id: 1, sku: 'B', qty: 2 }, { id: 13, order_id: 1, sku: 'C', qty: 3 }, { id: 21, order_id: 2, sku: 'A', qty: 9 }]";
const ORDERS = "plain(db.prepare('SELECT id, note, version FROM orders ORDER BY id').all())";
const ORDERS_SEED = "[{ id: 1, note: 'first', version: 3 }, { id: 2, note: 'other', version: 1 }]";
const LLOG = "db.prepare('SELECT op, line_id FROM llog ORDER BY op, line_id').all().map((r) => r.op + ':' + r.line_id)";
const ITEMS = "plain(db.prepare('SELECT task_id, position, label FROM checklist_items ORDER BY task_id, position').all())";
const ITEMS_SEED = "[{ task_id: 1, position: 1, label: 'write' }, { task_id: 1, position: 2, label: 'test' }, { task_id: 2, position: 1, label: 'keep' }]";

// ---------- Lesson 1: diffing children ----------

const diffChildren = lesson('diff-children', 'Diffing Children and Validating the Whole', `
## One Save button, many rows

An order form shows the order and its line items together, and the user presses **Save** once. The request carries the parent with its children nested inside:

\`\`\`json
{ "id": 1, "version": 3, "note": "rush",
  "lines": [ { "id": 11, "sku": "A", "qty": 5 }, { "sku": "D", "qty": 1 } ] }
\`\`\`

A parent together with the children that only make sense inside it, saved and validated as a unit, is called an **aggregate** (the term comes from domain-driven design). The order is the aggregate's **root**: lines are reached through it, never edited on their own.

### Diff children by id

The \`lines\` array is the complete desired list. Compare it with what is stored:

| incoming line | stored? | action |
|---|---|---|
| no \`id\` | — | **create** |
| \`id\` of a line of this order, fields differ | yes | **update** |
| \`id\` of a line of this order, fields equal | yes | nothing |
| stored line whose id is not in the request | yes | **delete** |
| \`id\` that is not a line of this order | no | **reject the request** |

The last row is a security rule. If the server ran \`UPDATE order_lines SET qty = ? WHERE id = ?\` with any id the client sends, a user could edit lines of someone else's order through their own. Ids in a nested write are only valid **within the parent**; the earlier lesson *Scoping Children to Parents* applies to every element of the array.

### Worked example

Stored lines: \`11 (A×1)\`, \`12 (B×2)\`, \`13 (C×3)\`. Incoming: \`[{id:11, A×5}, {id:13, C×3}, {D×1}]\`.

- 11 is known and its quantity changed → update.
- 13 is known and identical → no write.
- \`D\` has no id → create.
- 12 is stored but absent → delete.

Three writes instead of "delete three, insert three", and line 13 keeps its id for anything that refers to it (a shipment, an audit entry).

### Validate the aggregate, not just each line

Field checks ("qty is a positive integer") are per line. Other rules only exist at the level of the whole: an order needs at least one line, a SKU may appear once, the total must not exceed the credit limit. Run these against the **resulting** set of lines, and report errors with a path such as \`lines[2].qty\` so the form can highlight the right row. (*Partial Updates & Change History* covers PATCH semantics for single records; a nested list is replaced as a whole, which is why it is diffed.)

### Common mistakes

- Trusting child ids without checking they belong to the parent in the URL.
- Treating an unknown id as "create", which silently duplicates a line the user thought they edited.
- Validating lines one at a time and missing rules that span them.
- Rewriting unchanged children, which churns ids and floods the audit log.
`, [
  quiz({
    slug: 'quiz-foreign-child-id',
    prompt: '`PUT /orders/1` arrives with a line `{ "id": 21, "sku": "A", "qty": 1 }`. Line 21 exists, but it belongs to order 2. What should the server do?',
    options: [
      'Update line 21, since the id is valid',
      'Move line 21 into order 1',
      'Create a new line and ignore the id',
      'Reject the request with an error',
    ],
    answer: 3,
    hints: ['Whose data would change if the server obeyed?'],
    explanation: 'An id is only meaningful inside the parent being saved. Updating or moving line 21 would let one order\'s editor change another order, and quietly creating a new line hides a client bug. Reject the whole request and write nothing.',
    skills: ['authorization'],
  }),
  outputEx({
    slug: 'output-plan-lines',
    title: 'Which writes are needed?',
    prompt: 'What does this print?',
    code: code`
      const stored = [{ id: 11, qty: 1 }, { id: 12, qty: 2 }, { id: 13, qty: 3 }];
      const incoming = [{ id: 11, qty: 5 }, { id: 13, qty: 3 }, { qty: 1 }];
      const byId = new Map(stored.map((l) => [l.id, l]));
      const sent = new Set(incoming.filter((l) => l.id).map((l) => l.id));
      console.log('create', incoming.filter((l) => !l.id).length);
      console.log('update', incoming.filter((l) => l.id && byId.get(l.id).qty !== l.qty).map((l) => l.id).join(','));
      console.log('delete', stored.filter((l) => !sent.has(l.id)).map((l) => l.id).join(','));
    `,
    hints: ['Line 13 arrives unchanged.'],
    explanation: 'One line has no id (create), line 11 changed (update), line 12 is missing from the request (delete), and line 13 is identical so nothing is written for it.',
  }),
  pureFnEx({
    slug: 'plan-lines',
    title: 'Plan the child writes',
    prompt: `Export \`planLines(existing, incoming)\`. \`existing\` holds the stored lines of ONE order as \`{ id, sku, qty }\`. \`incoming\` is the desired list; a line whose \`id\` is missing or \`null\` is new (any other value, including \`0\`, is an id to look up). Return:

\`\`\`js
{ create,      // incoming lines without an id, in order (copied as given)
  update,      // incoming lines whose id is known AND whose sku or qty differs from the stored line
  removeIds,   // ids of stored lines that do not appear in incoming, in stored order
  unknownIds } // incoming ids that are not in existing, in order
\`\`\`

Return new arrays and do not modify the inputs.`,
    fn: 'planLines',
    starter: S('planLines(existing, incoming)'),
    solution: `export function planLines(existing, incoming) {
  const byId = new Map(existing.map((line) => [line.id, line]));
  const create = [], update = [], unknownIds = [];
  const kept = new Set();
  for (const line of incoming) {
    if (line.id == null) { create.push({ ...line }); continue; }
    const old = byId.get(line.id);
    if (!old) { unknownIds.push(line.id); continue; }
    kept.add(line.id);
    if (old.sku !== line.sku || old.qty !== line.qty) update.push({ ...line });
  }
  return { create, update, removeIds: existing.filter((line) => !kept.has(line.id)).map((line) => line.id), unknownIds };
}`,
    cases: [
      { args: [[{ id: 11, sku: 'A', qty: 1 }, { id: 12, sku: 'B', qty: 2 }, { id: 13, sku: 'C', qty: 3 }], [{ id: 11, sku: 'A', qty: 5 }, { id: 13, sku: 'C', qty: 3 }, { sku: 'D', qty: 1 }]],
        expect: { create: [{ sku: 'D', qty: 1 }], update: [{ id: 11, sku: 'A', qty: 5 }], removeIds: [12], unknownIds: [] } },
      { args: [[{ id: 11, sku: 'A', qty: 1 }, { id: 12, sku: 'B', qty: 2 }], [{ id: 12, sku: 'B', qty: 2 }, { id: 11, sku: 'A', qty: 1 }]],
        expect: { create: [], update: [], removeIds: [], unknownIds: [] } },
      { args: [[{ id: 11, sku: 'A', qty: 1 }], [{ id: 21, sku: 'A', qty: 1 }, { id: 11, sku: 'Z', qty: 1 }, { id: 99, sku: 'Q', qty: 2 }]],
        expect: { create: [], update: [{ id: 11, sku: 'Z', qty: 1 }], removeIds: [], unknownIds: [21, 99] } },
      { args: [[{ id: 11, sku: 'A', qty: 1 }, { id: 12, sku: 'B', qty: 2 }], []],
        expect: { create: [], update: [], removeIds: [11, 12], unknownIds: [] } },
      { args: [[], [{ sku: 'A', qty: 1 }, { sku: 'B', qty: 4 }]],
        expect: { create: [{ sku: 'A', qty: 1 }, { sku: 'B', qty: 4 }], update: [], removeIds: [], unknownIds: [] } },
      { args: [[{ id: 11, sku: 'A', qty: 1 }, { id: 12, sku: 'B', qty: 2 }], [{ id: 77, sku: 'A', qty: 1 }]],
        expect: { create: [], update: [], removeIds: [11, 12], unknownIds: [77] } },
      { args: [[{ id: 11, sku: 'A', qty: 1 }], [{ id: null, sku: 'N', qty: 1 }, { id: 0, sku: 'Z', qty: 1 }, { id: 11, sku: 'A', qty: 1 }]],
        expect: { create: [{ id: null, sku: 'N', qty: 1 }], update: [], removeIds: [], unknownIds: [0] } },
    ],
    hints: ['Index the stored lines by id with a `Map`.', 'Walk `incoming` once: no id → create; id not in the map → unknown; otherwise remember it as kept and compare fields.', 'Whatever is stored but was never "kept" goes to `removeIds`.'],
    explanation: 'The plan is the complete list of writes, computed before any of them runs, so the caller can refuse the request when `unknownIds` is not empty and can skip the transaction entirely when all three lists are empty. Comparing fields before queueing an update is what keeps unchanged children untouched.',
    skills: ['data-transformation'],
  }),
  pureFnEx({
    slug: 'validate-order',
    title: 'Validate the aggregate as a whole',
    prompt: `Export \`validateOrder(order)\` for \`{ creditLimitCents, lines: [{ sku, qty, unitCents }] }\`. Return a list of \`{ path, code }\` errors (empty when valid):

1. No lines → \`[{ path: 'lines', code: 'empty' }]\` and nothing else.
2. For each line \`i\`, in order: \`qty\` is not an integer ≥ 1 → \`{ path: 'lines[i].qty', code: 'invalid_qty' }\`; then, its \`sku\` already appeared on an earlier line → \`{ path: 'lines[i].sku', code: 'duplicate_sku' }\`.
3. Only when there are no line errors: the sum of \`qty * unitCents\` is greater than \`creditLimitCents\` → \`{ path: 'lines', code: 'over_limit' }\`.

Do not modify the input.`,
    fn: 'validateOrder',
    starter: S('validateOrder(order)'),
    solution: `export function validateOrder(order) {
  if (order.lines.length === 0) return [{ path: 'lines', code: 'empty' }];
  const errors = [];
  const seen = new Set();
  let total = 0;
  order.lines.forEach((line, i) => {
    if (!Number.isInteger(line.qty) || line.qty < 1) errors.push({ path: 'lines[' + i + '].qty', code: 'invalid_qty' });
    else total += line.qty * line.unitCents;
    if (seen.has(line.sku)) errors.push({ path: 'lines[' + i + '].sku', code: 'duplicate_sku' });
    seen.add(line.sku);
  });
  if (errors.length === 0 && total > order.creditLimitCents) errors.push({ path: 'lines', code: 'over_limit' });
  return errors;
}`,
    cases: [
      { args: [{ creditLimitCents: 5000, lines: [{ sku: 'A', qty: 2, unitCents: 1000 }, { sku: 'B', qty: 1, unitCents: 3000 }] }], expect: [] },
      { args: [{ creditLimitCents: 5000, lines: [] }], expect: [{ path: 'lines', code: 'empty' }] },
      { args: [{ creditLimitCents: 5000, lines: [{ sku: 'A', qty: 2, unitCents: 1000 }, { sku: 'B', qty: 1, unitCents: 3001 }] }], expect: [{ path: 'lines', code: 'over_limit' }] },
      { args: [{ creditLimitCents: 99999, lines: [{ sku: 'A', qty: 0, unitCents: 100 }, { sku: 'B', qty: 1.5, unitCents: 100 }, { sku: 'A', qty: 1, unitCents: 100 }] }], expect: [{ path: 'lines[0].qty', code: 'invalid_qty' }, { path: 'lines[1].qty', code: 'invalid_qty' }, { path: 'lines[2].sku', code: 'duplicate_sku' }] },
      { args: [{ creditLimitCents: 100, lines: [{ sku: 'A', qty: 5, unitCents: 100 }, { sku: 'A', qty: -1, unitCents: 100 }] }], expect: [{ path: 'lines[1].qty', code: 'invalid_qty' }, { path: 'lines[1].sku', code: 'duplicate_sku' }] },
      { args: [{ creditLimitCents: 100, lines: [{ sku: 'A', qty: 9, unitCents: 100 }, { sku: 'A', qty: 9, unitCents: 100 }] }], expect: [{ path: 'lines[1].sku', code: 'duplicate_sku' }] },
    ],
    hints: ['Handle the empty list first and return immediately.', 'Keep a `Set` of SKUs seen so far; check before adding.', 'The credit-limit rule only runs when the per-line pass produced no errors.'],
    explanation: 'Quantity is a per-line rule, but "no duplicate SKU", "at least one line" and "within the credit limit" only exist for the set of lines taken together. Reporting each error with a path lets the form mark the exact row, and skipping the limit check while lines are invalid avoids a misleading total.',
    skills: ['crud-validation'],
  }),
  spotEx({
    slug: 'spot-child-id-not-scoped',
    title: 'Saving order 1 changed order 2',
    prompt: 'A user with access only to order 1 sends `PUT /orders/1` with `lines: [{ "id": 21, "sku": "A", "qty": 0 }]`. Line 21 belongs to order 2, and afterwards its quantity is 0. Click the faulty line.',
    code: code`
      function applyLines(db, orderId, lines) {
        for (const line of lines) {
          if (line.id === undefined) {
            db.prepare('INSERT INTO order_lines(order_id, sku, qty) VALUES (?, ?, ?)').run(orderId, line.sku, line.qty);
          } else {
            db.prepare('UPDATE order_lines SET sku = ?, qty = ? WHERE id = ?').run(line.sku, line.qty, line.id);
          }
        }
      }
    `,
    bugLines: [6],
    hints: ['Which condition ties a line to the order in the URL?'],
    explanation: 'Line 6 updates by line id alone, so any line in the system can be edited through any order. Add `AND order_id = ?` with `orderId`, and treat an update that changes 0 rows as an unknown line that rejects the request.',
    skills: ['authorization', 'debugging'],
  }),
  matchEx({
    slug: 'match-child-actions',
    title: 'Incoming line → action',
    prompt: 'Order 1 has lines 11, 12 and 13. Match each situation in a `PUT /orders/1` body to what the server does.',
    pairs: [
      ['A line without an id', 'insert a new line'],
      ['Line 11 with a different qty', 'update that line'],
      ['Line 13 exactly as stored', 'write nothing for it'],
      ['Line 12 is not in the array', 'delete that line'],
      ['A line with id 21 from order 2', 'reject the whole request'],
    ],
    hints: ['The array is the complete desired list.'],
    explanation: 'Absence means delete, a missing id means create, and a known id means update only when something differs. An id from outside the parent is never an instruction to follow.',
  }),
  fillEx({
    slug: 'fill-scoped-child-update',
    title: 'Scope every child write',
    prompt: 'Complete the statements a nested save runs for an existing line and for a removed line of order `?`.',
    template: 'UPDATE order_lines SET sku = ?, qty = ? WHERE id = ? AND ___ = ?;\nDELETE FROM order_lines WHERE id = ? ___ order_id = ?;',
    blanks: [['order_id'], ['AND', 'and']],
    hints: ['Both statements need the parent as a second condition.'],
    explanation: 'The parent id in the WHERE clause makes a foreign line id match nothing, in the update and in the delete alike. It is the same ownership check a single-child endpoint needs, applied to each array element.',
  }),
  flashcard({
    slug: 'card-aggregate',
    front: 'What is an aggregate, and what is its root?',
    back: 'A parent plus the children that only make sense inside it (an order and its lines), loaded, validated and saved as one unit. The root is the parent: outside code reaches and changes the children only through it.',
    explanation: 'Treating the group as one unit gives you one place for whole-order rules, one transaction boundary and one version number.',
  }),
  stepsEx({
    slug: 'worked-nested-validation',
    title: 'Validating a nested save',
    prompt: 'An order with credit limit 50.00 is saved with lines: A × 2 at 10.00, B × 0 at 5.00, A × 1 at 10.00.',
    steps: [
      { text: 'The per-line pass starts. Line 0 (A × 2) is fine.',
        question: 'What does line 1 (B × 0) produce?',
        options: ['`lines[1].qty: invalid_qty`', 'Nothing; zero means "remove this line"', '`lines: empty`'], answer: 0 },
      { text: 'Quantity must be at least 1. Removing a line is expressed by leaving it out of the array, not by a zero.',
        question: 'What does line 2 (A × 1) produce?',
        options: ['Nothing; it is a valid line', '`lines[2].sku: duplicate_sku`', '`lines[0].sku: duplicate_sku`'], answer: 1 },
      { text: 'SKU A already appeared on line 0, so the later line carries the error. That rule cannot be checked by looking at one line alone.',
        question: 'Is the credit limit checked now?',
        options: ['Yes, and it passes with the valid lines only', 'Yes, and it fails', 'No, not while lines are invalid'], answer: 2 },
      { text: 'A total computed from invalid lines would be meaningless, so the limit check waits. The response is `422` with both errors and their paths, and **nothing is written**: validation of the whole aggregate happens before the first statement.' },
    ],
    hints: ['Per-line rules first, whole-order rules after.'],
    explanation: 'Validation runs over the full desired state and reports every problem with its path. Only a valid aggregate proceeds to the transaction.',
  }),
]);

// ---------- Lesson 2: one transaction, one version ----------

const saveAggregate = lesson('save-aggregate', 'One Transaction, One Version', `
## All of it or none of it

A nested save turns into several statements: delete line 12, update line 11, insert a new line, update the order. If the third statement fails and the first two stay, the user's order is now missing a line they never agreed to lose, and the screen says "save failed". The whole plan must run inside **one transaction**, and any failure must roll back **every** statement. (*Data Access Layers* introduces transactions across repositories; this lesson applies them to an aggregate.)

### One version for the whole aggregate

*Partial Updates & Change History* protects a single row with a version number. For an aggregate, the **parent's version covers the children too**. Ana and Ben both open order 1 at version 3. Ana changes a quantity; Ben deletes a different line. Neither touched the \`orders\` row itself, so a version that only moves when the parent's own columns change would let both saves through, and each would overwrite lines the other never saw. The rule:

> Every successful save bumps the parent's version, even when only children changed.

### Worked example

\`\`\`js
db.exec('BEGIN IMMEDIATE');
try {
  const order = db.prepare('SELECT version FROM orders WHERE id = ?').get(input.id);
  if (order.version !== input.version) { db.exec('ROLLBACK'); return { ok: false, error: 'conflict' }; }
  // ...delete, update and insert lines, each with AND order_id = ?...
  db.prepare('UPDATE orders SET note = ?, version = version + 1 WHERE id = ?').run(input.note, input.id);
  db.exec('COMMIT');
} catch (error) { db.exec('ROLLBACK'); throw error; }
\`\`\`

Line by line: the transaction opens **before** the version is read, so no other writer can slip in between the check and the writes. A stale version returns a conflict and writes nothing. The child statements run next, and the parent update at the end bumps the version unconditionally. The \`catch\` rolls back whatever had been applied when something threw.

### Statement order inside the save

Only the **final** state has to satisfy the constraints, but most databases check a \`UNIQUE\` constraint after every row. With \`UNIQUE(order_id, sku)\`, swapping the SKUs of two lines fails halfway if you update them one after the other, although the result would be valid. Order the statements so no step collides: delete the removed lines first (their SKUs become free), move any kept line whose SKU changes to a temporary value, apply the real updates, then insert the new lines. Never "solve" it by deleting and re-inserting kept lines: their ids are referenced elsewhere.

### Return the saved aggregate

After the commit the client holds stale data: it does not know the ids of the lines it just created or the new version. Answer with the **whole saved aggregate**, read inside the same transaction, so the form can replace its state and the next save sends the right version and ids.

### When children have no identity

Checklist items, tag names, a list of phone numbers: if nothing else references a child row and it carries no history, "delete all and insert the new list" inside the transaction is a fair choice. The rest still applies: one transaction, one version check, full rollback.

### Common mistakes

- Running the child writes outside the transaction, or committing between them.
- Checking the version before \`BEGIN\`, leaving a gap for a concurrent save.
- Bumping the version only when the parent's own fields changed.
- Deleting and re-inserting every child because it is easier than diffing, which changes ids that other rows refer to.
- Returning \`{ ok: true }\`, so the client keeps a stale version and no ids for new lines.
- Catching the error but forgetting \`ROLLBACK\`, which leaves the connection inside a broken transaction.
`, [
  quiz({
    slug: 'quiz-version-covers-children',
    prompt: 'Order 1 is at version 3. A save changes only the quantity of one line; the `orders` row\'s own columns are untouched. What should the order\'s version be afterwards?',
    options: [
      '3, because the order row did not change',
      '4',
      '3, with a separate version on the edited line',
      'It depends on how many lines changed',
    ],
    answer: 1,
    hints: ['Would a second editor holding version 3 be warned?'],
    explanation: 'The parent\'s version stands for the whole aggregate. If child-only edits left it at 3, another user holding version 3 could save over lines they never saw. Bump it on every successful save.',
    skills: ['consistency'],
  }),
  codeEx({
    slug: 'replace-checklist',
    title: 'Replace identity-free children (real SQLite)',
    prompt: `Export \`replaceChecklist(db, taskId, version, labels)\` for \`tasks(id, title, version)\` and \`checklist_items(task_id, position, label)\` (primary key \`(task_id, position)\`; \`label\` must be non-empty). Checklist items have no identity, so the save replaces them. ONE transaction contains every read and write of the call (the version check included):

- Missing task → \`{ ok: false, error: 'not_found' }\`.
- \`version\` differs from the stored one → \`{ ok: false, error: 'conflict', version: <stored> }\`, nothing written.
- Otherwise delete the task's items, insert \`labels\` at positions 1, 2, 3…, bump the task's version by 1 and return \`{ ok: true, version: <new> }\`.

If any statement throws (an empty label violates the CHECK), roll back **everything**, including the delete, and rethrow. Use placeholders and leave the connection usable.`,
    starter: S('replaceChecklist(db, taskId, version, labels)'),
    solution: `export function replaceChecklist(db, taskId, version, labels) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const task = db.prepare('SELECT version FROM tasks WHERE id = ?').get(taskId);
    if (!task) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }
    if (task.version !== version) { db.exec('ROLLBACK'); return { ok: false, error: 'conflict', version: task.version }; }
    db.prepare('DELETE FROM checklist_items WHERE task_id = ?').run(taskId);
    const ins = db.prepare('INSERT INTO checklist_items(task_id, position, label) VALUES (?, ?, ?)');
    labels.forEach((label, i) => ins.run(taskId, i + 1, label));
    db.prepare('UPDATE tasks SET version = version + 1 WHERE id = ?').run(taskId);
    db.exec('COMMIT');
    return { ok: true, version: version + 1 };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: [
      t('replaces the list and bumps the version', `${has('replaceChecklist')} ${DB} ${CHECKLIST_SQL} assert.deepStrictEqual(mod.replaceChecklist(db, 1, 2, ['plan', 'build', 'ship']), { ok: true, version: 3 }); assert.deepStrictEqual(${ITEMS}, [{ task_id: 1, position: 1, label: 'plan' }, { task_id: 1, position: 2, label: 'build' }, { task_id: 1, position: 3, label: 'ship' }, { task_id: 2, position: 1, label: 'keep' }]); assert.equal(db.prepare('SELECT version FROM tasks WHERE id = 1').get().version, 3); assert.equal(db.prepare('SELECT version FROM tasks WHERE id = 2').get().version, 1); ${USABLE}`),
      t('a stale version writes nothing', `${has('replaceChecklist')} ${DB} ${CHECKLIST_SQL} assert.deepStrictEqual(mod.replaceChecklist(db, 1, 1, ['x']), { ok: false, error: 'conflict', version: 2 }); assert.deepStrictEqual(${ITEMS}, ${ITEMS_SEED}); mod.replaceChecklist(db, 1, 2, ['a']); assert.deepStrictEqual(mod.replaceChecklist(db, 1, 2, ['b']), { ok: false, error: 'conflict', version: 3 }, 'the second save with the old version must conflict'); ${USABLE}`),
      t('a failing insert rolls back the delete and the version', `${has('replaceChecklist')} ${DB} ${CHECKLIST_SQL} assert.throws(() => mod.replaceChecklist(db, 1, 2, ['plan', 'build', '']), /CHECK/i); assert.deepStrictEqual(${ITEMS}, ${ITEMS_SEED}, 'the old checklist must still be there after a failed save'); assert.equal(db.prepare('SELECT version FROM tasks WHERE id = 1').get().version, 2); ${USABLE}`),
      t('a failing version bump rolls back the items', `${has('replaceChecklist')} ${DB} ${CHECKLIST_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE ON tasks BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.replaceChecklist(db, 1, 2, ['plan']), /disk/); assert.deepStrictEqual(${ITEMS}, ${ITEMS_SEED}); ${USABLE}`),
      t('an empty list and a missing task', `${has('replaceChecklist')} ${DB} ${CHECKLIST_SQL} assert.deepStrictEqual(mod.replaceChecklist(db, 1, 2, []), { ok: true, version: 3 }); assert.deepStrictEqual(${ITEMS}, [{ task_id: 2, position: 1, label: 'keep' }]); assert.equal(db.prepare('SELECT version FROM tasks WHERE id = 1').get().version, 3, 'clearing the list is a change too: the stored version must be bumped'); assert.deepStrictEqual(mod.replaceChecklist(db, 9, 1, ['x']), { ok: false, error: 'not_found' }); ${USABLE}`),
      t('the version is read inside the transaction', `${has('replaceChecklist')} ${DB} ${CHECKLIST_SQL} ${TX_LOG} mod.replaceChecklist(db, 1, 2, ['plan']); ${txWrapped('COMMIT')} mod.replaceChecklist(db, 1, 2, ['late']); ${txWrapped('ROLLBACK')} mod.replaceChecklist(db, 9, 1, ['x']); ${txWrapped('ROLLBACK')}`),
      t('labels are bound, not concatenated', `${has('replaceChecklist')} ${DB} ${CHECKLIST_SQL} const hostile = "x'); DELETE FROM tasks; --"; mod.replaceChecklist(db, 1, 2, [hostile]); assert.equal(db.prepare('SELECT label FROM checklist_items WHERE task_id = 1').get().label, hostile); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 2);`),
    ],
    hints: ['BEGIN, then read the version, then decide.', 'Delete by `task_id`, then insert each label with its index + 1 as the position.', 'Bump the version in the same transaction; the `catch` must ROLLBACK before rethrowing.'],
    explanation: 'Replacing is acceptable here because nothing refers to an individual checklist item. What makes it safe is the transaction: the version check, the delete, the inserts and the version bump are one unit (a check made before BEGIN could be stale by the time the delete runs), so a rejected label restores the old list instead of leaving an empty one. The version check keeps a second editor from replacing a list they have not seen.',
    skills: ['sql-transactions', 'consistency'],
    reviewOf: ref(M, 'save-aggregate', 'save-order'),
  }),
  codeEx({
    slug: 'save-order',
    title: 'Challenge: save an order with its lines (real SQLite)',
    difficulty: 3,
    prompt: `Export \`saveOrder(db, input)\` for \`orders(id, note, version)\` and \`order_lines(id, order_id, sku, qty)\` (\`UNIQUE(order_id, sku)\`, \`CHECK(qty >= 1)\`). \`input\` is \`{ id, version, note, lines: [{ id?, sku, qty }] }\`, where \`lines\` is the complete desired list and a line whose \`id\` is missing or \`null\` is new. ONE transaction contains every read and write of the call:

1. Order missing → \`{ ok: false, error: 'not_found' }\`.
2. \`input.version\` differs from the stored version → \`{ ok: false, error: 'conflict', version: <stored> }\`.
3. A line id that is not a line **of this order** → \`{ ok: false, error: 'unknown_line' }\`.
4. The same line id twice in \`lines\` → \`{ ok: false, error: 'duplicate_line' }\`.
5. Otherwise: delete this order's lines that are absent from \`lines\`, update the lines that have an id, insert the new ones, set \`note\`, and bump \`version\` by 1 (always, even if only lines changed).
6. Return \`{ ok: true, order: { id, note, version, lines: [{ id, sku, qty }] } }\` as saved, lines ordered by id.

Rules for step 5:

- **A line that stays keeps its row.** Never delete and re-insert a line that is in \`lines\` with its id (other tables refer to line ids).
- **Only the final state has to be valid.** Two kept lines may swap SKUs in one save, and a new line may reuse the SKU of a line removed in the same save. SQLite checks \`UNIQUE\` after every single row, so order your statements (and park a changing SKU on a temporary value first) so that no intermediate step collides.
- Do not pre-validate SKUs or quantities: when the final state really is invalid (a duplicate SKU, a quantity below 1) let the constraint throw.

Cases 1–4 write nothing. If any statement throws, **every** change of this call must be rolled back, then rethrow. Scope every line write with \`order_id\`, bind every value and leave the connection usable.`,
    starter: S('saveOrder(db, input)'),
    solution: `export function saveOrder(db, input) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const order = db.prepare('SELECT version FROM orders WHERE id = ?').get(input.id);
    if (!order) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }
    if (order.version !== input.version) { db.exec('ROLLBACK'); return { ok: false, error: 'conflict', version: order.version }; }
    const stored = new Map(db.prepare('SELECT id, sku FROM order_lines WHERE order_id = ?').all(input.id).map((r) => [r.id, r.sku]));
    const kept = input.lines.filter((line) => line.id != null);
    const keptIds = new Set(kept.map((line) => line.id));
    if (kept.some((line) => !stored.has(line.id))) { db.exec('ROLLBACK'); return { ok: false, error: 'unknown_line' }; }
    if (keptIds.size !== kept.length) { db.exec('ROLLBACK'); return { ok: false, error: 'duplicate_line' }; }
    const del = db.prepare('DELETE FROM order_lines WHERE id = ? AND order_id = ?');
    for (const id of stored.keys()) if (!keptIds.has(id)) del.run(id, input.id);
    const park = db.prepare('UPDATE order_lines SET sku = ? WHERE id = ? AND order_id = ?');
    for (const line of kept) if (stored.get(line.id) !== line.sku) park.run('~moving~' + line.id, line.id, input.id);
    const upd = db.prepare('UPDATE order_lines SET sku = ?, qty = ? WHERE id = ? AND order_id = ?');
    for (const line of kept) upd.run(line.sku, line.qty, line.id, input.id);
    const ins = db.prepare('INSERT INTO order_lines(order_id, sku, qty) VALUES (?, ?, ?)');
    for (const line of input.lines) if (line.id == null) ins.run(input.id, line.sku, line.qty);
    db.prepare('UPDATE orders SET note = ?, version = version + 1 WHERE id = ?').run(input.note, input.id);
    const saved = db.prepare('SELECT id, note, version FROM orders WHERE id = ?').get(input.id);
    const lines = db.prepare('SELECT id, sku, qty FROM order_lines WHERE order_id = ? ORDER BY id').all(input.id);
    db.exec('COMMIT');
    return { ok: true, order: { id: saved.id, note: saved.note, version: saved.version, lines: lines.map((l) => ({ id: l.id, sku: l.sku, qty: l.qty })) } };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: [
      t('creates, updates and deletes in one save', `${has('saveOrder')} ${DB} ${ORDER_SQL} assert.deepStrictEqual(plain(mod.saveOrder(db, { id: 1, version: 3, note: 'edited', lines: [{ id: 11, sku: 'A', qty: 5 }, { id: 13, sku: 'C', qty: 3 }, { sku: 'D', qty: 1 }] })), { ok: true, order: { id: 1, note: 'edited', version: 4, lines: [{ id: 11, sku: 'A', qty: 5 }, { id: 13, sku: 'C', qty: 3 }, { id: 22, sku: 'D', qty: 1 }] } }); assert.deepStrictEqual(${LINES}, [{ id: 11, order_id: 1, sku: 'A', qty: 5 }, { id: 13, order_id: 1, sku: 'C', qty: 3 }, { id: 21, order_id: 2, sku: 'A', qty: 9 }, { id: 22, order_id: 1, sku: 'D', qty: 1 }]); assert.deepStrictEqual(${ORDERS}, [{ id: 1, note: 'edited', version: 4 }, { id: 2, note: 'other', version: 1 }]); ${USABLE}`),
      t('lines that stay keep their rows', `${has('saveOrder')} ${DB} ${ORDER_SQL} mod.saveOrder(db, { id: 1, version: 3, note: 'edited', lines: [{ id: 11, sku: 'A', qty: 5 }, { id: 13, sku: 'C', qty: 3 }, { sku: 'D', qty: 1 }, { id: null, sku: 'E', qty: 2 }] }); assert.deepStrictEqual(${LLOG}, ['delete:12', 'insert:22', 'insert:23'], 'rows deleted from / inserted into order_lines by this save: only line 12 may be deleted and only the two new lines inserted (a line with id null is new)');`),
      t('a child-only edit still bumps the version', `${has('saveOrder')} ${DB} ${ORDER_SQL} const first = mod.saveOrder(db, { id: 1, version: 3, note: 'first', lines: [{ id: 11, sku: 'A', qty: 2 }, { id: 12, sku: 'B', qty: 2 }, { id: 13, sku: 'C', qty: 3 }] }); assert.equal(first.order.version, 4, 'only a line changed, but the aggregate did'); assert.deepStrictEqual(plain(mod.saveOrder(db, { id: 1, version: 3, note: 'first', lines: [{ id: 11, sku: 'A', qty: 1 }] })), { ok: false, error: 'conflict', version: 4 }, 'a second editor still holding version 3 must get a conflict'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM order_lines WHERE order_id = 1').get().n, 3); ${USABLE}`),
      t('two lines can swap SKUs in one save', `${has('saveOrder')} ${DB} ${ORDER_SQL} let got; try { got = mod.saveOrder(db, { id: 1, version: 3, note: 'first', lines: [{ id: 11, sku: 'B', qty: 1 }, { id: 12, sku: 'A', qty: 2 }, { id: 13, sku: 'C', qty: 3 }] }); } catch (error) { assert.fail('the final state is valid (11 has B, 12 has A), but an intermediate statement collided: ' + error.message); } assert.deepStrictEqual(plain(got), { ok: true, order: { id: 1, note: 'first', version: 4, lines: [{ id: 11, sku: 'B', qty: 1 }, { id: 12, sku: 'A', qty: 2 }, { id: 13, sku: 'C', qty: 3 }] } }); assert.deepStrictEqual(${LLOG}, [], 'a swap must not delete or re-insert any line'); let rot; try { rot = mod.saveOrder(db, { id: 1, version: 4, note: 'first', lines: [{ id: 11, sku: 'A', qty: 1 }, { id: 12, sku: 'C', qty: 2 }, { id: 13, sku: 'B', qty: 3 }] }); } catch (error) { assert.fail('a three-way rotation of SKUs is also a valid final state: ' + error.message); } assert.deepStrictEqual(plain(rot.order.lines), [{ id: 11, sku: 'A', qty: 1 }, { id: 12, sku: 'C', qty: 2 }, { id: 13, sku: 'B', qty: 3 }]); ${USABLE}`),
      t('a new line may reuse the SKU of a removed line', `${has('saveOrder')} ${DB} ${ORDER_SQL} let got; try { got = mod.saveOrder(db, { id: 1, version: 3, note: 'first', lines: [{ sku: 'B', qty: 5 }, { id: 11, sku: 'A', qty: 1 }, { id: 13, sku: 'C', qty: 3 }] }); } catch (error) { assert.fail('line 12 (B) is removed in this save, so a new line with SKU B is valid: ' + error.message); } assert.deepStrictEqual(plain(got.order.lines), [{ id: 11, sku: 'A', qty: 1 }, { id: 13, sku: 'C', qty: 3 }, { id: 22, sku: 'B', qty: 5 }]); ${USABLE}`),
      t('a stale version writes nothing', `${has('saveOrder')} ${DB} ${ORDER_SQL} assert.deepStrictEqual(plain(mod.saveOrder(db, { id: 1, version: 2, note: 'late', lines: [] })), { ok: false, error: 'conflict', version: 3 }); assert.deepStrictEqual(${LINES}, ${LINES_SEED}); assert.deepStrictEqual(${ORDERS}, ${ORDERS_SEED}); ${USABLE}`),
      t('a duplicate SKU rolls back every earlier write', `${has('saveOrder')} ${DB} ${ORDER_SQL} assert.throws(() => mod.saveOrder(db, { id: 1, version: 3, note: 'broken', lines: [{ id: 11, sku: 'A', qty: 7 }, { sku: 'E', qty: 1 }, { sku: 'A', qty: 1 }] }), /UNIQUE/i); assert.deepStrictEqual(${LINES}, ${LINES_SEED}, 'deleted lines must come back, the update and the first insert must be undone'); assert.deepStrictEqual(${ORDERS}, ${ORDERS_SEED}); assert.deepStrictEqual(${LLOG}, []); ${USABLE}`),
      t('an invalid quantity rolls back too', `${has('saveOrder')} ${DB} ${ORDER_SQL} assert.throws(() => mod.saveOrder(db, { id: 1, version: 3, note: 'broken', lines: [{ sku: 'E', qty: 4 }, { id: 12, sku: 'B', qty: 0 }] }), /CHECK/i); assert.deepStrictEqual(${LINES}, ${LINES_SEED}); assert.deepStrictEqual(${ORDERS}, ${ORDERS_SEED}); ${USABLE}`),
      t('a failing parent update rolls back the lines', `${has('saveOrder')} ${DB} ${ORDER_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE ON orders BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.saveOrder(db, { id: 1, version: 3, note: 'x', lines: [{ sku: 'E', qty: 4 }] }), /disk/); assert.deepStrictEqual(${LINES}, ${LINES_SEED}); ${USABLE}`),
      t('foreign, unknown and repeated line ids are rejected', `${has('saveOrder')} ${DB} ${ORDER_SQL} assert.deepStrictEqual(plain(mod.saveOrder(db, { id: 1, version: 3, note: 'sneaky', lines: [{ id: 11, sku: 'A', qty: 1 }, { id: 21, sku: 'A2', qty: 1 }] })), { ok: false, error: 'unknown_line' }); assert.deepStrictEqual(plain(mod.saveOrder(db, { id: 1, version: 3, note: 'sneaky', lines: [{ id: 999, sku: 'Q', qty: 1 }] })), { ok: false, error: 'unknown_line' }); assert.deepStrictEqual(plain(mod.saveOrder(db, { id: 1, version: 3, note: 'twice', lines: [{ id: 11, sku: 'A', qty: 1 }, { id: 11, sku: 'Z', qty: 7 }] })), { ok: false, error: 'duplicate_line' }); assert.deepStrictEqual(${LINES}, ${LINES_SEED}); assert.deepStrictEqual(${ORDERS}, ${ORDERS_SEED}); ${USABLE}`),
      t('every read and write is inside one transaction', `${has('saveOrder')} ${DB} ${ORDER_SQL} ${TX_LOG} mod.saveOrder(db, { id: 1, version: 3, note: 'n', lines: [{ id: 11, sku: 'A', qty: 2 }, { sku: 'D', qty: 1 }] }); ${txWrapped('COMMIT')} mod.saveOrder(db, { id: 1, version: 3, note: 'n', lines: [] }); ${txWrapped('ROLLBACK')} mod.saveOrder(db, { id: 1, version: 4, note: 'n', lines: [{ id: 21, sku: 'A', qty: 1 }] }); ${txWrapped('ROLLBACK')} mod.saveOrder(db, { id: 9, version: 1, note: 'n', lines: [] }); ${txWrapped('ROLLBACK')}`),
      t('missing order; hostile note is bound', `${has('saveOrder')} ${DB} ${ORDER_SQL} assert.deepStrictEqual(plain(mod.saveOrder(db, { id: 9, version: 1, note: 'x', lines: [] })), { ok: false, error: 'not_found' }); const hostile = "n'; DELETE FROM order_lines; --"; const got = mod.saveOrder(db, { id: 2, version: 1, note: hostile, lines: [{ id: 21, sku: "A'--", qty: 9 }] }); assert.equal(got.order.note, hostile); assert.equal(got.order.lines[0].sku, "A'--"); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM order_lines').get().n, 4); ${USABLE}`),
    ],
    hints: ['Open the transaction first; check existence, then version, then that every sent id is one of this order\'s line ids and appears once.', 'Delete the absent lines first (that frees their SKUs). For kept lines whose SKU changes, first set the SKU to a temporary value that no real line uses, then run the real updates, then insert the new lines. Every line statement carries `order_id`.', 'Finish with `UPDATE orders SET note = ?, version = version + 1`, read the order and its lines back, COMMIT, and ROLLBACK in the `catch`.'],
    explanation: 'The transaction makes the nested save atomic: a constraint failure on the last line undoes the deletes and updates that ran before it. The parent version is checked inside the transaction and bumped on every save, so it guards child edits as well, and line ids are accepted only when they belong to this order. Statement order matters because SQLite enforces `UNIQUE` row by row: deleting first and parking changing SKUs on a temporary value lets a swap pass through no colliding state (the reference parks on `\'~moving~\' + id`; a database with deferrable constraints could check once at commit instead). Returning the saved aggregate gives the client the new version and the ids of the lines it created.',
    skills: ['sql-transactions', 'consistency'],
  }),
  spotEx({
    slug: 'spot-version-not-bumped',
    title: 'A stale save went through',
    prompt: 'Ana and Ben both loaded order 1 at version 3. Ana changed one quantity and saved. Ben, still holding version 3, then saved his own line changes and got `200` instead of a conflict, wiping out Ana\'s quantity. Neither of them edited the note. Click the faulty line.',
    code: code`
      function saveOrder(db, input) {
        db.exec('BEGIN IMMEDIATE');
        try {
          const order = db.prepare('SELECT note, version FROM orders WHERE id = ?').get(input.id);
          if (order.version !== input.version) { db.exec('ROLLBACK'); return { ok: false, error: 'conflict' }; }
          applyLines(db, input.id, input.lines);
          if (input.note !== order.note) db.prepare('UPDATE orders SET note = ?, version = version + 1 WHERE id = ?').run(input.note, input.id);
          db.exec('COMMIT');
          return { ok: true };
        } catch (error) { db.exec('ROLLBACK'); throw error; }
      }
    `,
    bugLines: [7],
    hints: ['What was the stored version after Ana\'s save?', 'Which statement is skipped when only lines change?'],
    explanation: 'Line 7 bumps the version only when the note changed, so Ana\'s line-only save left the order at version 3 and Ben\'s stale copy still matched on line 5. The parent version represents the whole aggregate: run the update on every successful save. The check on line 5 is correct; it was never given a new version to compare against.',
    skills: ['consistency', 'debugging'],
  }),
  fillEx({
    slug: 'fill-guarded-bump',
    title: 'The guarded version bump',
    prompt: 'Complete the statement that bumps the order\'s version only if nobody else saved since the client loaded version `?`.',
    template: 'UPDATE orders SET note = ?, version = ___ + 1\nWHERE id = ? AND ___ = ?;\n-- run() reports changes: ___ means someone else saved first',
    blanks: [['version'], ['version'], ['0', 'zero']],
    hints: ['The same column is incremented and compared.'],
    explanation: 'Comparing the version in the WHERE clause makes the check and the write one atomic statement. Zero changed rows means the stored version moved on, so the transaction rolls back and the client gets a 409.',
  }),
  parsonsEx({
    slug: 'parsons-nested-save',
    title: 'The shape of a nested save',
    prompt: 'Arrange the body of `saveOrder(db, input)`. This version uses the guarded bump as its version check; `applyLines` runs the planned child writes and `loadOrder` reads the order with its lines.',
    lines: [
      "db.exec('BEGIN IMMEDIATE');",
      'try {',
      "  const bumped = db.prepare('UPDATE orders SET note = ?, version = version + 1 WHERE id = ? AND version = ?').run(input.note, input.id, input.version);",
      "  if (bumped.changes === 0) { db.exec('ROLLBACK'); return { ok: false, error: 'conflict' }; }",
      '  applyLines(db, input.id, input.lines);',
      '  const order = loadOrder(db, input.id);',
      "  db.exec('COMMIT');",
      '  return { ok: true, order };',
      "} catch (error) { db.exec('ROLLBACK'); throw error; }",
    ],
    distractors: ["  const bumped = db.prepare('UPDATE orders SET note = ?, version = version + 1 WHERE id = ?').run(input.note, input.id);"],
    hints: ['No line may be written before the version check has passed.', 'The saved order is read before COMMIT, so it comes from the same transaction.'],
    explanation: 'Begin, bump the version only if it still matches, stop on a conflict, apply the child writes, read the saved aggregate inside the transaction, commit and return it. The distractor drops `AND version = ?`, which turns the check into an unconditional bump that never reports a conflict.',
  }),
  matchEx({
    slug: 'match-save-status',
    title: 'Save result → HTTP response',
    prompt: 'Match each outcome of `PUT /orders/1` to the response.',
    pairs: [
      ['Saved', '200 with the whole saved order'],
      ['Stored version is newer', '409 with the current version'],
      ['Duplicate SKU in the lines', '422 with a path per error'],
      ['A line id from another order', '422 unknown line, nothing written'],
      ['No such order for this tenant', '404'],
    ],
    hints: ['Conflict with newer state versus invalid content.'],
    explanation: 'A stale version conflicts with current state (409); invalid content is the client\'s to fix (422, or 400 if your API uses that for validation). Success returns the aggregate so the client can replace its copy.',
  }),
  flashcard({
    slug: 'card-return-aggregate',
    front: 'Why should a nested save respond with the whole saved aggregate rather than `{ ok: true }`?',
    back: 'The client needs the new version for its next save and the ids the server assigned to newly created children. Without them the next save conflicts, or re-creates the same lines.',
    explanation: 'After a save the server\'s copy is the truth. Sending it back is cheaper than a second request and removes a whole class of stale-state bugs.',
  }),
  stepsEx({
    slug: 'worked-partial-failure',
    title: 'A save that fails halfway',
    prompt: 'Order 1 (version 3) has lines 11 (A), 12 (B), 13 (C). The save keeps 11, drops 12 and 13, and adds two new lines that both have SKU "E". The table has `UNIQUE(order_id, sku)`.',
    steps: [
      { text: 'The transaction begins, the version matches, and lines 12 and 13 are deleted.',
        question: 'The first new line (E) is inserted. Does it succeed?',
        options: ['Yes', 'No, E is a duplicate', 'No, the order is locked'], answer: 0 },
      { text: 'No E existed yet, so the insert works. Inside the transaction the order now has lines 11 and E.',
        question: 'The second new line (E) is inserted. What happens?',
        options: ['It replaces the first E', 'Both E lines are kept', 'The statement throws'], answer: 2 },
      { text: 'The unique constraint rejects it and the statement throws. Three writes have already been applied inside the transaction.',
        question: 'After the `catch` runs `ROLLBACK`, which lines does order 1 have?',
        options: ['11 and E', '11, 12 and 13', '11 only'], answer: 1 },
      { text: 'Everything the transaction did is undone: 12 and 13 are back, the first E is gone, and the version is still 3. The handler maps the constraint error to a 422. Without the transaction the user would have lost two lines to a save that reported failure. (Validating for duplicate SKUs before the transaction gives a better error message, but the rollback is what protects the data.)' },
    ],
    hints: ['A rollback undoes every statement since BEGIN.'],
    explanation: 'Validation improves the message; the transaction guarantees the outcome. Both are needed, and only the transaction can cover failures nobody predicted.',
  }),
  writtenEx({
    slug: 'review-nested-save',
    title: 'Review a nested-write handler',
    format: 'pr-review',
    difficulty: 2,
    prompt: `Review this handler for \`PUT /invoices/:id\`, which saves an invoice with its line items. List the defects, what each one lets happen, and the fix.

\`\`\`js
function putInvoice(db, req) {
  const { note, lines } = req.body;
  db.prepare('UPDATE invoices SET note = ? WHERE id = ?').run(note, req.params.id);
  db.prepare('DELETE FROM invoice_lines WHERE invoice_id = ?').run(req.params.id);
  for (const line of lines) {
    db.prepare('INSERT INTO invoice_lines(id, invoice_id, sku, qty) VALUES (?, ?, ?, ?)')
      .run(line.id ?? null, req.params.id, line.sku, line.qty);
  }
  return { status: 200, body: { ok: true } };
}
\`\`\`

The app is multi-tenant (\`req.user.orgId\`), invoices have a \`version\` column, and shipments reference \`invoice_lines.id\`.`,
    starter: 'Defects (what can happen → fix):\n\n',
    solution: `1. No transaction. If an insert fails (bad qty, duplicate), the note is already changed and all lines are already deleted: the invoice is left with no lines. Fix: BEGIN before the first read or write, COMMIT at the end, ROLLBACK in a catch.

2. No tenant or existence check. Any caller can overwrite any invoice id; a missing invoice still "succeeds". Fix: load the invoice with WHERE id = ? AND org_id = ? inside the transaction and answer 404 when it is not found.

3. No version check. Two editors silently overwrite each other. Fix: require the client's version, compare it inside the transaction (or guard the UPDATE with AND version = ?), bump it on every save including line-only changes, and answer 409 on mismatch.

4. Delete-all-insert-all with client-supplied ids. Shipments reference invoice_lines.id, so deleting every line either fails on the foreign key or (with cascade/set null) destroys the shipment links. Reusing the client's id on insert also lets a caller choose arbitrary ids, including ids that belong to other invoices' lines (which then fail or collide). Fix: diff by id: update lines whose id belongs to this invoice, insert lines without an id with a server-generated id, delete only the absent ones, and reject ids that are not this invoice's.

5. No validation of the aggregate (empty lines, duplicate SKU, qty). Fix: validate the whole desired state before writing and return 422 with paths.

6. The response has no data. The client does not learn the new version or new line ids. Fix: return the saved invoice with its lines.`,
    rubric: [
      { id: 'transaction', label: 'Identifies that the statements are not in one transaction and names the resulting state (note changed and lines deleted after a failed insert).' },
      { id: 'tenant-scope', label: 'Identifies the missing tenant/existence check on the invoice and scopes the load by organisation.' },
      { id: 'version', label: 'Requires a version check inside the transaction, bumped on every save, with a 409 on mismatch.' },
      { id: 'diff-children', label: 'Replaces delete-all-insert-all with a diff by id, citing the shipment references or client-chosen ids, and rejects ids from other invoices.' },
      { id: 'response', label: 'Returns the saved aggregate (new version and line ids) instead of a bare ok.' },
    ],
    hints: ['Walk the handler with a failing second insert.', 'Then walk it with two users, and with a user from another organisation.'],
    explanation: 'Each defect removes one of the guarantees of a nested save: atomicity, ownership, concurrency control, stable child identity and a fresh client copy. A review that names the concrete bad outcome for each is far more convincing than "add a transaction".',
    skills: ['sql-transactions', 'authorization'],
  }),
]);

export default module_(M, 'Nested Writes & Aggregates', [diffChildren, saveAggregate]);
