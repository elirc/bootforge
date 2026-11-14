import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, fillEx, spotEx, matchEx, stepsEx, writtenEx, parsonsEx, reviewEx, code } from '../_lib.mjs';
import { HOUSE_LINK } from './conventions.mjs';
import { crudHelpers, pureFnEx, DB, USABLE } from '../_crud.mjs';
import { ticketAuditKeyOrder, ticketReviewRevert } from './_tickets.mjs';

const CHANGED_GIVEN = `// GIVEN (simplified copy of changedPaths from Forms, Validation & UX): sorted dotted leaf paths that differ.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function changedPaths(before, after) {
  const out = [];
  const walk = (a, b, prefix) => {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const path = prefix ? prefix + '.' + key : key;
      const x = Object.hasOwn(a, key) ? a[key] : undefined;
      const y = Object.hasOwn(b, key) ? b[key] : undefined;
      if (isObj(x) && isObj(y)) walk(x, y, path);
      else if (!Object.hasOwn(a, key) || !Object.hasOwn(b, key) || JSON.stringify(x) !== JSON.stringify(y)) out.push(path);
    }
  };
  walk(before, after, '');
  return out.sort();
}`;

const { t, ref, S, has } = crudHelpers('crud-updates');
const M = 'change-history';

// ---------- Lesson 7: field-level audit entries ----------

const AUDIT_SCHEMA = "db.exec(\"CREATE TABLE customers(id INTEGER PRIMARY KEY, name TEXT NOT NULL CHECK(length(name) > 0), email TEXT NOT NULL, phone TEXT, tier TEXT NOT NULL DEFAULT 'free' CHECK(tier IN ('free','pro'))); CREATE TABLE audit(id INTEGER PRIMARY KEY, entity TEXT NOT NULL, entity_id INTEGER NOT NULL, field TEXT NOT NULL, old_value TEXT, new_value TEXT, actor TEXT NOT NULL, at INTEGER NOT NULL); INSERT INTO customers(id, name, email, phone, tier) VALUES (1, 'Ana', 'ana@example.com', NULL, 'free');\");";

const fieldAudit = lesson('field-audit', 'Field-Level Audit Entries', `
## "Who changed this, and when?"

Every CRUD app eventually gets this support ticket. The answer is a **change history**: an append-only list of entries written on every update. There are two common shapes:

- **snapshots**: store the whole record after every change. Simple, but answering "what changed?" means diffing two snapshots, and every entry repeats every unchanged field;
- **field-level entries**: one row per changed field, \`{ field, from, to, actor, at }\`. Compact, directly readable, and easy to filter ("all changes to \`tier\`").

This module uses field-level entries, with dotted paths for nested data (\`address.city\`).

### Worked example

\`\`\`js
const before = { name: 'Ana', tier: 'free', address: { city: 'Lima' }, apiKey: 'k1' };
const after  = { name: 'Ana', tier: 'pro',  address: { city: 'Cusco' }, apiKey: 'k2' };

auditEntries(before, after, { actor: 'u7', at: 1000, redact: ['apiKey'] });
// [
//   { field: 'address.city', from: 'Lima', to: 'Cusco', actor: 'u7', at: 1000 },
//   { field: 'apiKey', from: '[redacted]', to: '[redacted]', actor: 'u7', at: 1000 },
//   { field: 'tier', from: 'free', to: 'pro', actor: 'u7', at: 1000 },
// ]
\`\`\`

Line by line: only the three changed leaves produce entries. \`name\` is unchanged, so nothing is written. Entries are sorted by path so the output is deterministic. \`apiKey\` changed, and the history records **that** it changed (useful for security reviews) without storing the secret, on both sides of the change.

### Same transaction

Write the update and its audit rows in **one transaction**. If the update fails a constraint, no audit rows may survive. If writing an audit row fails, the update must roll back too. A history that sometimes misses changes, or records changes that never happened, is worse than none, because people trust it.

### Common mistakes

- Writing audit rows for no-op updates, which floods the history with "changed X from A to A".
- Redacting only the new value, so the old secret sits in the audit table forever.
- Comparing nested values with \`JSON.stringify\` on whole objects: \`{a:1,b:2}\` and \`{b:2,a:1}\` serialise differently.
- Writing audit rows outside the update's transaction.
`, [
  quiz({
    slug: 'quiz-why-field-level',
    prompt: 'Support asks "who changed this customer\'s tier last month?" Which history design answers that most directly?',
    options: [
      'Field-level entries `{ field, from, to, actor, at }` filtered by field = "tier"',
      'A full snapshot of the customer after every change, diffed pair by pair to find tier changes',
      'The application\'s HTTP request logs, searched for PATCH requests',
      'The current row\'s `updatedAt` and `updatedBy` columns',
    ],
    answer: 0,
    hints: ['Which design stores the question\'s answer directly?'],
    explanation: 'Field-level entries are indexed by the field, so the query is one filter. Snapshots can answer it but need a diff per pair. Request logs are usually not retained or structured for this, and `updatedAt` only knows the last change.',
    skills: ['schema-design'],
  }),
  outputEx({
    slug: 'output-key-order',
    title: 'Equal objects, different strings',
    prompt: 'What does this print?',
    code: code`
      const a = { city: 'Lima', zip: '15001' };
      const b = { zip: '15001', city: 'Lima' };
      console.log(JSON.stringify(a) === JSON.stringify(b));
      console.log(a.city === b.city && a.zip === b.zip);
    `,
    hints: ['`JSON.stringify` writes keys in insertion order.'],
    explanation: 'The objects hold the same data, but `JSON.stringify` follows insertion order, so the strings differ. That is why a history diff walks into nested objects and compares leaves, rather than comparing whole sub-objects as strings.',
  }),
  fnEx({
    slug: 'audit-entries',
    title: 'Build audit entries',
    prompt: 'Export `auditEntries(before, after, { actor, at, redact })`. The starter gives you `changedPaths(before, after)` (a simplified copy of the helper you write in *Forms, Validation & UX*: sorted dotted paths of changed leaves, recursing only where both sides are plain objects). For every path it returns, emit `{ field, from, to, actor, at }` where `from`/`to` are the values at that path (`null` when missing). When the path, or its first segment, is listed in `redact`, both `from` and `to` become `"[redacted]"`.',
    fn: 'auditEntries',
    starter: CHANGED_GIVEN + '\n\n' + S('auditEntries(before, after, { actor, at, redact })'),
    solution: `const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function changedPaths(before, after) {
  const out = [];
  const walk = (a, b, prefix) => {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const path = prefix ? prefix + '.' + key : key;
      const x = Object.hasOwn(a, key) ? a[key] : undefined;
      const y = Object.hasOwn(b, key) ? b[key] : undefined;
      if (isObj(x) && isObj(y)) walk(x, y, path);
      else if (!Object.hasOwn(a, key) || !Object.hasOwn(b, key) || JSON.stringify(x) !== JSON.stringify(y)) out.push(path);
    }
  };
  walk(before, after, '');
  return out.sort();
}

function getPath(obj, path) {
  let cur = obj;
  for (const part of path.split('.')) {
    if (!isObj(cur) || !Object.hasOwn(cur, part)) return null;
    cur = cur[part];
  }
  return cur;
}

export function auditEntries(before, after, { actor, at, redact }) {
  return changedPaths(before, after).map((field) => {
    const hidden = redact.includes(field) || redact.includes(field.split('.')[0]);
    return {
      field,
      from: hidden ? '[redacted]' : getPath(before, field),
      to: hidden ? '[redacted]' : getPath(after, field),
      actor,
      at,
    };
  });
}`,
    cases: [
      { args: [{ name: 'Ana', tier: 'free', address: { city: 'Lima' }, apiKey: 'k1' }, { name: 'Ana', tier: 'pro', address: { city: 'Cusco' }, apiKey: 'k2' }, { actor: 'u7', at: 1000, redact: ['apiKey'] }],
        expect: [
          { field: 'address.city', from: 'Lima', to: 'Cusco', actor: 'u7', at: 1000 },
          { field: 'apiKey', from: '[redacted]', to: '[redacted]', actor: 'u7', at: 1000 },
          { field: 'tier', from: 'free', to: 'pro', actor: 'u7', at: 1000 },
        ] },
      { args: [{ phone: null }, { phone: '555' }, { actor: 'u1', at: 5, redact: [] }], expect: [{ field: 'phone', from: null, to: '555', actor: 'u1', at: 5 }] },
      { args: [{ a: 1 }, {}, { actor: 'u1', at: 5, redact: [] }], expect: [{ field: 'a', from: 1, to: null, actor: 'u1', at: 5 }] },
      { args: [{ secrets: { token: 'a' } }, { secrets: { token: 'b' } }, { actor: 'u1', at: 5, redact: ['secrets'] }], expect: [{ field: 'secrets.token', from: '[redacted]', to: '[redacted]', actor: 'u1', at: 5 }] },
      { args: [{ name: 'A' }, { name: 'A' }, { actor: 'u1', at: 5, redact: [] }], expect: [] },
    ],
    hints: ['Reuse `changedPaths`, then look each path up on both sides.', 'Redaction applies to both values, and to everything under a redacted top-level key.'],
    explanation: 'The entry list is a pure function of the two versions, which makes it easy to test and impossible to forget a field. Redacting both sides records the fact of a change without ever persisting the secret.',
    skills: ['data-transformation', 'privacy-engineering'],
    reviewOf: ref(M, 'field-audit', 'update-with-audit'),
  }),
  spotEx({
    slug: 'spot-redact-one-side',
    title: 'Old API keys in the audit table',
    prompt: 'A security review finds old API keys stored in plain text in the audit table, even though `apiKey` is in the redaction list. Click the faulty line.',
    code: code`
      function entryFor(field, before, after, redact) {
        const hidden = redact.includes(field);
        return {
          field,
          from: before[field],
          to: hidden ? '[redacted]' : after[field],
        };
      }
    `,
    bugLines: [5],
    hints: ['Which side of the change is not redacted?'],
    explanation: 'Line 5 always stores the old value. Each rotation therefore writes the previous key in plain text. Redact both sides: `from: hidden ? "[redacted]" : before[field]`.',
    skills: ['debugging', 'privacy-engineering'],
  }),
  codeEx({
    slug: 'update-with-audit',
    title: 'Challenge: update and audit in one transaction (real SQLite)',
    difficulty: 3,
    prompt: `Export \`updateWithAudit(db, id, patch, actor, at)\` for the \`customers\` table (\`db\` is a real \`node:sqlite\` \`DatabaseSync\`). \`patch\` is a flat object of columns from \`name\`, \`email\`, \`phone\`, \`tier\` (trust that the keys were validated).

Do all of this in ONE transaction, reading the row inside it:

1. Load the row; missing → return \`{ ok: false, error: 'not_found' }\`.
2. Work out the changed columns (\`patch[key] !== row[key]\`, in sorted order). None → return \`{ ok: true, changed: [] }\` and write nothing.
3. \`UPDATE customers SET ... WHERE id = ?\` with only the changed columns, then insert one \`audit\` row per changed column: \`entity = 'customer'\`, \`entity_id\`, \`field\`, \`old_value\`, \`new_value\` (values as text, or NULL), \`actor\`, \`at\`.
4. If anything throws (for example a CHECK constraint), roll back and return \`{ ok: false, error: 'rejected' }\`.
5. Success → \`{ ok: true, changed }\`.

Use placeholders for values. The column names come from the validated allowlist.

\`\`\`sql
CREATE TABLE customers(id INTEGER PRIMARY KEY, name TEXT NOT NULL CHECK(length(name) > 0),
  email TEXT NOT NULL, phone TEXT, tier TEXT NOT NULL DEFAULT 'free' CHECK(tier IN ('free','pro')));
CREATE TABLE audit(id INTEGER PRIMARY KEY, entity TEXT NOT NULL, entity_id INTEGER NOT NULL, field TEXT NOT NULL,
  old_value TEXT, new_value TEXT, actor TEXT NOT NULL, at INTEGER NOT NULL);
\`\`\``,
    starter: S('updateWithAudit(db, id, patch, actor, at)'),
    solution: `const COLUMNS = ['name', 'email', 'phone', 'tier'];

export function updateWithAudit(db, id, patch, actor, at) {
  const text = (v) => (v === null || v === undefined ? null : String(v));
  // BEGIN IMMEDIATE takes SQLite's write lock before the read, so no other writer can change the row
  // between reading old values and writing the update (Postgres: SELECT ... FOR UPDATE, or a version check).
  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    if (!row) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }
    const changed = Object.keys(patch).filter((key) => COLUMNS.includes(key) && patch[key] !== row[key]).sort();
    if (!changed.length) { db.exec('ROLLBACK'); return { ok: true, changed: [] }; }
    const sets = changed.map((key) => key + ' = ?').join(', ');
    db.prepare('UPDATE customers SET ' + sets + ' WHERE id = ?').run(...changed.map((key) => patch[key]), id);
    const insert = db.prepare('INSERT INTO audit(entity, entity_id, field, old_value, new_value, actor, at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const key of changed) insert.run('customer', id, key, text(row[key]), text(patch[key]), actor, at);
    db.exec('COMMIT');
    return { ok: true, changed };
  } catch {
    db.exec('ROLLBACK');
    return { ok: false, error: 'rejected' };
  }
}`,
    tests: [
      t('updates and audits changed columns only', `${has('updateWithAudit')} ${DB} ${AUDIT_SCHEMA} const out = mod.updateWithAudit(db, 1, { name: 'Ana', tier: 'pro', phone: '555' }, 'u7', 1000); assert.deepStrictEqual(out, { ok: true, changed: ['phone', 'tier'] }); assert.deepStrictEqual(plain(db.prepare('SELECT name, phone, tier FROM customers WHERE id = 1').get()), { name: 'Ana', phone: '555', tier: 'pro' }); assert.deepStrictEqual(plain(db.prepare('SELECT entity, entity_id, field, old_value, new_value, actor, at FROM audit ORDER BY field').all()), [{ entity: 'customer', entity_id: 1, field: 'phone', old_value: null, new_value: '555', actor: 'u7', at: 1000 }, { entity: 'customer', entity_id: 1, field: 'tier', old_value: 'free', new_value: 'pro', actor: 'u7', at: 1000 }]);`),
      t('no-op writes nothing', `${has('updateWithAudit')} ${DB} ${AUDIT_SCHEMA} const out = mod.updateWithAudit(db, 1, { name: 'Ana', phone: null }, 'u7', 1000); assert.deepStrictEqual(out, { ok: true, changed: [] }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit').get().n, 0);`),
      t('constraint failure rolls back both', `${has('updateWithAudit')} ${DB} ${AUDIT_SCHEMA} const out = mod.updateWithAudit(db, 1, { phone: '555', tier: 'enterprise' }, 'u7', 1000); assert.deepStrictEqual(out, { ok: false, error: 'rejected' }); assert.equal(db.prepare('SELECT phone FROM customers WHERE id = 1').get().phone, null); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit').get().n, 0); ${USABLE}`),
      t('audit failure rolls back the update', `${has('updateWithAudit')} ${DB} ${AUDIT_SCHEMA} db.exec("CREATE TRIGGER no_audit BEFORE INSERT ON audit WHEN NEW.field = 'tier' BEGIN SELECT RAISE(ABORT, 'audit down'); END;"); const out = mod.updateWithAudit(db, 1, { phone: '555', tier: 'pro' }, 'u7', 1000); assert.equal(out.ok, false); assert.deepStrictEqual(plain(db.prepare('SELECT phone, tier FROM customers WHERE id = 1').get()), { phone: null, tier: 'free' }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit').get().n, 0); ${USABLE}`),
      t('missing row', `${has('updateWithAudit')} ${DB} ${AUDIT_SCHEMA} assert.deepStrictEqual(mod.updateWithAudit(db, 9, { tier: 'pro' }, 'u7', 1), { ok: false, error: 'not_found' });`),
    ],
    hints: ['Open the transaction first (`BEGIN IMMEDIATE` in SQLite), then read the row, so the old values you audit cannot change underneath you.', 'BEGIN, update, insert each audit row, COMMIT; in `catch`, ROLLBACK.', 'Build the SET list only from allowlisted column names; values always go through placeholders.'],
    explanation: 'Putting the update and its audit rows in one transaction is what makes the history trustworthy: a CHECK failure on the update and a failure while writing history both leave the database exactly as it was. Skipping no-ops keeps the history free of noise.',
    skills: ['sql-transactions', 'data-integrity'],
  }),
  fillEx({
    slug: 'fill-audit-insert',
    title: 'The audit insert',
    prompt: 'Complete the audit insert so values never reach the SQL string.',
    template: "const insert = db.prepare('INSERT INTO audit(entity, entity_id, field, old_value, new_value, actor, at) VALUES (___, ?, ?, ?, ?, ?, ?)');\nfor (const key of changed) insert.___('customer', id, key, text(row[key]), text(patch[key]), actor, at);",
    blanks: [['?'], ['run']],
    hints: ['Every value is a placeholder.', 'Which statement method executes a write?'],
    explanation: 'All seven values bind through placeholders, so a customer name like `O\'Brien` (or something hostile) can never change the SQL. `run` executes a statement that returns no rows.',
    skills: ['injection-defense'],
  }),
  flashcard({
    slug: 'card-same-transaction',
    front: 'Why must audit rows be written in the same transaction as the update they describe?',
    back: 'So the history can never disagree with the data: a failed update leaves no audit rows, and a failed audit insert rolls the update back.',
    explanation: 'People use history to settle disputes. Entries for changes that never happened, or missing entries for changes that did, destroy that trust.',
  }),
  matchEx({
    slug: 'match-history-designs',
    title: 'History designs',
    prompt: 'Match each history design to its main trade-off.',
    pairs: [
      ['Snapshot after every change', 'simple writes, but "what changed" needs a diff'],
      ['Field-level entries', 'compact and filterable by field'],
      ['Event log of domain events', 'captures intent such as "approved", not just values'],
      ['Only an updatedAt column', 'knows when, not who or what'],
    ],
    hints: ['What can each design answer cheaply?'],
    explanation: 'Snapshots are easy to write and hard to read; field entries are easy to read; domain events carry intent (covered in depth in *Distributed Data & Workflows*); a timestamp alone answers almost nothing.',
    skills: ['schema-design'],
  }),
  ticketAuditKeyOrder,
  reviewEx({
    slug: 'review-audited-save',
    tier: 'core',
    title: 'Review: a save that writes history',
    prompt: 'This PR adds field-level history to contact saves (`REDACT` holds the secret field names; the keys of `patch` were validated). Flag each line that breaks the lesson\'s rules and tag it.',
    code: code`
      export function saveContact(db, id, patch, actor, at) {
        const before = db.prepare('SELECT * FROM contacts WHERE id = ?').get(id);
        const changed = Object.keys(patch).filter((key) => patch[key] !== before[key]);
        db.exec('BEGIN');
        db.prepare('UPDATE contacts SET ' + changed.map((key) => key + ' = ?').join(', ') + ' WHERE id = ?').run(...changed.map((key) => patch[key]), id);
        db.exec('COMMIT');
        const insert = db.prepare('INSERT INTO audit(entity_id, field, old_value, new_value, actor, at) VALUES (?, ?, ?, ?, ?, ?)');
        for (const key of changed) insert.run(id, key, before[key], REDACT.has(key) ? '[redacted]' : patch[key], actor, at);
        return changed;
      }
    `,
    issues: [
      { match: 'const before = db.prepare(', category: 'bug', note: 'The old values are read outside the transaction, so another writer can change the row between this read and the update, and the history records the wrong `from`. Open the transaction (`BEGIN IMMEDIATE`) first, then read.' },
      { match: "db.prepare('UPDATE contacts SET '", category: 'bug', note: 'A save that changes nothing builds `SET  WHERE`, which throws. A no-op save must return before any write and write no history.' },
      { match: "db.exec('COMMIT');", category: 'bug', note: 'The audit rows are inserted after the commit, outside the transaction, and nothing rolls back on an error. A failed insert leaves an update with no history; insert inside the transaction, with ROLLBACK in a catch.' },
      { match: 'insert.run(id, key, before[key]', category: 'security', note: 'Only the new value is redacted, so every rotation stores the previous secret in plain text. Redact both sides.' },
    ],
    explanation: 'The fix follows the challenge `update-with-audit`: BEGIN IMMEDIATE, read, return early for a no-op, update, insert redacted entries, COMMIT, and ROLLBACK in the catch.',
    skills: ['data-integrity', 'code-reading'],
  }),
  writtenEx({
    slug: 'explain-field-audit',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: field-level history',
    prompt: 'In 2–3 sentences, explain what a save writes to a field-level history, when it writes it, and why that timing matters.',
    solution: 'Each save writes one entry per changed field, { field, from, to, actor, at }, with secrets redacted on both sides and nothing for unchanged fields. The entries go in the same transaction as the update, so a failed update leaves none and a failed entry rolls the update back: history must never disagree with the data.',
    rubric: [
      { id: 'entries', label: 'One entry per changed field with from, to, actor and time; nothing for no-ops; secrets redacted on both sides.' },
      { id: 'same-tx-why', label: 'Same transaction as the update, because people settle disputes with history, and history that disagrees with the data is worse than none.' },
    ],
    hints: ['What goes in an entry, and what happens when either write fails?'],
    explanation: 'Field-level entries answer "who changed this?" directly; writing them with the update is what makes the answer trustworthy.',
    skills: ['data-integrity'],
  }),
]);

// ---------- Lesson 8: history views and safe reverts ----------

const asOfRevert = lesson('as-of-and-revert', 'History Views and Safe Reverts', `
## Reading history back

Once entries exist, three features come almost for free:

1. **A timeline**: "Ana changed Tier from free to pro · 3 days ago".
2. **As-of views**: what did this record look like on March 1st?
3. **Reverts**: undo one change.

### As-of: undo backwards

Start from the current record and undo every entry **newer** than the target time, newest first: set the field back to its \`from\` value. Going newest-first matters when the same field changed twice after the target time: the last undo applied must restore the *oldest* \`from\`.

\`\`\`js
// entries (oldest → newest): tier free→pro at 10, tier pro→enterprise at 20
asOf({ tier: 'enterprise' }, entries, 5);
// undo 20: tier = 'pro'; undo 10: tier = 'free'  →  { tier: 'free' }
\`\`\`

### Reverts are new changes

A revert never deletes history. It is a **new update** whose patch is \`{ [field]: entry.from }\`, written with its own audit entry ("Ben reverted Tier to free"). And it must be **safe**: if the field has changed again since that entry, so its current value is no longer \`entry.to\`, a blind revert would destroy the newer change. Report a conflict instead and let a person decide.

### Worked example

\`\`\`js
const entry = { field: 'tier', from: 'free', to: 'pro', actor: 'ana', at: 10 };
revertEntry({ tier: 'pro' }, entry);         // { ok: true, patch: { tier: 'free' } }
revertEntry({ tier: 'enterprise' }, entry);  // { ok: false, reason: 'changed-since' }
\`\`\`

Line by line: the first call is safe because the field still holds exactly what the entry wrote. In the second, someone has changed the tier since, and reverting to \`free\` would silently discard the \`enterprise\` upgrade.

### Common mistakes

- Undoing entries oldest-first, which leaves a field at an intermediate value.
- Deleting the reverted entry instead of appending a revert entry.
- Reverting without checking the current value (the "changed since" conflict).
- Rendering \`null\` as the word "null" in a timeline. Say "empty".

**House note:** a revert endpoint answers a changed-since conflict with **409** \`changed_since\` and the current value, like every other state conflict in the ${HOUSE_LINK}.
`, [
  quiz({
    slug: 'quiz-revert-is-new',
    prompt: 'A user clicks "Revert" on a history entry that changed `tier` from free to pro. What should the system store?',
    options: [
      'A new update setting tier to free, with its own audit entry naming who reverted',
      'Delete the original audit entry and set tier back to free, so the history shows it never happened',
      'Delete the original entry only and leave the value at pro, because history is just for display',
      'Nothing new; mark the original entry as hidden in the timeline',
    ],
    answer: 0,
    hints: ['History is append-only.'],
    explanation: 'A revert is itself a change that someone made at some time, so it gets an entry like any other. Deleting entries would make the history lie about what happened.',
    skills: ['data-integrity'],
  }),
  pureFnEx({
    slug: 'as-of',
    tier: 'core',
    title: 'What did it look like then?',
    prompt: 'Export `asOf(current, entries, t)`. `entries` are flat-field history entries `{ field, from, to, at }` sorted oldest → newest. Return a NEW record without modifying `current` (the tests freeze it): start from a copy of `current` and undo every entry with `at > t`, newest first, by setting `field` to `from` (a `from` of `null` stores `null`). Entries at or before `t` stay applied.',
    fn: 'asOf',
    starter: S('asOf(current, entries, t)'),
    solution: `export function asOf(current, entries, t) {
  const out = { ...current };
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.at > t) out[entry.field] = entry.from;
  }
  return out;
}`,
    cases: [
      { args: [{ tier: 'enterprise', name: 'Ana' }, [{ field: 'tier', from: 'free', to: 'pro', at: 10 }, { field: 'tier', from: 'pro', to: 'enterprise', at: 20 }], 5], expect: { tier: 'free', name: 'Ana' } },
      { args: [{ tier: 'enterprise', name: 'Ana' }, [{ field: 'tier', from: 'free', to: 'pro', at: 10 }, { field: 'tier', from: 'pro', to: 'enterprise', at: 20 }], 15], expect: { tier: 'pro', name: 'Ana' } },
      { args: [{ tier: 'pro', phone: '555' }, [{ field: 'phone', from: null, to: '555', at: 7 }], 6], expect: { tier: 'pro', phone: null } },
      { args: [{ tier: 'pro' }, [{ field: 'tier', from: 'free', to: 'pro', at: 7 }], 7], expect: { tier: 'pro' } },
      { args: [{ a: 3, b: 2 }, [{ field: 'a', from: 1, to: 2, at: 1 }, { field: 'b', from: 1, to: 2, at: 2 }, { field: 'a', from: 2, to: 3, at: 3 }], 1], expect: { a: 2, b: 1 } },
    ],
    hints: ['Loop from the end of the array towards the start.', 'Only entries strictly after `t` are undone.'],
    explanation: 'Undoing newest-first means each field ends at the `from` of its oldest entry after `t`, which is exactly its value at time `t`. Entries at or before `t` are part of the state you are reconstructing, so they stay.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'revert-entry',
    title: 'A safe single-field revert',
    prompt: 'Export `revertEntry(current, entry)`. If `current[entry.field]` still equals `entry.to` (compare with `JSON.stringify`; a missing field counts as `null`), return `{ ok: true, patch: { [entry.field]: entry.from } }`. Otherwise return `{ ok: false, reason: "changed-since", current: <the current value or null> }`.',
    fn: 'revertEntry',
    starter: S('revertEntry(current, entry)'),
    solution: `export function revertEntry(current, entry) {
  const now = Object.hasOwn(current, entry.field) ? current[entry.field] : null;
  if (JSON.stringify(now) !== JSON.stringify(entry.to)) return { ok: false, reason: 'changed-since', current: now };
  return { ok: true, patch: { [entry.field]: entry.from } };
}`,
    cases: [
      { args: [{ tier: 'pro' }, { field: 'tier', from: 'free', to: 'pro', at: 10 }], expect: { ok: true, patch: { tier: 'free' } } },
      { args: [{ tier: 'enterprise' }, { field: 'tier', from: 'free', to: 'pro', at: 10 }], expect: { ok: false, reason: 'changed-since', current: 'enterprise' } },
      { args: [{ phone: '555' }, { field: 'phone', from: null, to: '555', at: 3 }], expect: { ok: true, patch: { phone: null } } },
      { args: [{}, { field: 'phone', from: '555', to: null, at: 3 }], expect: { ok: true, patch: { phone: '555' } } },
      { args: [{ tags: ['a', 'b'] }, { field: 'tags', from: ['a'], to: ['a', 'b'], at: 3 }], expect: { ok: true, patch: { tags: ['a'] } } },
    ],
    hints: ['Compare the current value with `entry.to`, not `entry.from`.', 'Read the current value first (`null` when the key is missing), then compare its JSON text with the JSON text of `entry.to`.', 'Shape: on a mismatch `return { ok: false, reason: \'changed-since\', current: now }`. Otherwise the patch uses a computed key: `{ [entry.field]: <value to restore> }`.'],
    explanation: 'The precondition "the field still holds what this entry wrote" is what makes the revert safe. If it fails, returning the current value lets the UI show a clear conflict ("it is now enterprise; revert anyway?").',
    skills: ['consistency', 'data-integrity'],
    reviewOf: ref(M, 'as-of-and-revert', 'revert-event'),
  }),
  fnEx({
    slug: 'describe-entry',
    title: 'Readable timeline lines',
    prompt: 'Export `describeEntry(entry, labels)`. Return `"<actor> changed <Label> from <from> to <to>"` where `Label` is `labels[entry.field]` or the field name, and each value is shown as `“value”` (curly quotes, `String(value)`), or the word `empty` for `null`, `undefined` or `""`.',
    fn: 'describeEntry',
    starter: S('describeEntry(entry, labels)'),
    solution: `export function describeEntry(entry, labels) {
  const show = (v) => (v === null || v === undefined || v === '' ? 'empty' : '\\u201c' + String(v) + '\\u201d');
  const label = Object.hasOwn(labels, entry.field) ? labels[entry.field] : entry.field;
  return entry.actor + ' changed ' + label + ' from ' + show(entry.from) + ' to ' + show(entry.to);
}`,
    cases: [
      { args: [{ field: 'tier', from: 'free', to: 'pro', actor: 'Ana' }, { tier: 'Plan' }], expect: 'Ana changed Plan from “free” to “pro”' },
      { args: [{ field: 'phone', from: null, to: '555', actor: 'Ben' }, {}], expect: 'Ben changed phone from empty to “555”' },
      { args: [{ field: 'notes', from: 'x', to: '', actor: 'Cy' }, { notes: 'Notes' }], expect: 'Cy changed Notes from “x” to empty' },
      { args: [{ field: 'seats', from: 0, to: 5, actor: 'Di' }, { seats: 'Seats' }], expect: 'Di changed Seats from “0” to “5”' },
    ],
    hints: ['Write a small `show(value)` helper. Note that 0 is a real value, not empty.', 'The helper needs one conditional: `null`, `undefined` and `\'\'` give the word `empty`; anything else is `String(v)` between the two curly quotes. Look the label up with `Object.hasOwn` and fall back to the field name.', 'Shape of the result: `entry.actor + \' changed \' + label + \' from \' + show(entry.from) + \' to \' + show(entry.to)`.'],
    explanation: 'A timeline is read by non-engineers, so `null` becomes "empty" and field names become labels. Treating `0` as a real value avoids the same falsy-value trap as the PATCH lesson.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'group-events',
    title: 'Group entries into events',
    prompt: 'Export `groupEvents(entries)`. Consecutive entries (in the given order) with the same `actor` AND the same `at` belong to one save. Return `[{ actor, at, fields: [...] }]`, one per group, with `fields` in entry order.',
    fn: 'groupEvents',
    starter: S('groupEvents(entries)'),
    solution: `export function groupEvents(entries) {
  const out = [];
  for (const entry of entries) {
    const last = out.at(-1);
    if (last && last.actor === entry.actor && last.at === entry.at) last.fields.push(entry.field);
    else out.push({ actor: entry.actor, at: entry.at, fields: [entry.field] });
  }
  return out;
}`,
    cases: [
      { args: [[{ field: 'phone', actor: 'ana', at: 1 }, { field: 'tier', actor: 'ana', at: 1 }, { field: 'name', actor: 'ben', at: 2 }]],
        expect: [{ actor: 'ana', at: 1, fields: ['phone', 'tier'] }, { actor: 'ben', at: 2, fields: ['name'] }] },
      { args: [[{ field: 'a', actor: 'ana', at: 1 }, { field: 'b', actor: 'ben', at: 1 }]], expect: [{ actor: 'ana', at: 1, fields: ['a'] }, { actor: 'ben', at: 1, fields: ['b'] }] },
      { args: [[{ field: 'a', actor: 'ana', at: 1 }, { field: 'b', actor: 'ana', at: 2 }, { field: 'c', actor: 'ana', at: 1 }]],
        expect: [{ actor: 'ana', at: 1, fields: ['a'] }, { actor: 'ana', at: 2, fields: ['b'] }, { actor: 'ana', at: 1, fields: ['c'] }] },
      { args: [[]], expect: [] },
    ],
    hints: ['Compare each entry with the last group you built.', 'Keep an output array. For each entry look at the last group with `out.at(-1)`: push the field onto it, or start a new group.', 'Shape: `if (last && last.actor === entry.actor && last.at === entry.at) last.fields.push(entry.field); else out.push({ ... })`.'],
    explanation: 'Users think in saves ("Ana updated phone and plan"), not in rows. Grouping consecutive entries with the same actor and timestamp reconstructs the save without needing a separate save id, though storing one is more robust.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'revert-event',
    title: 'Challenge: revert a whole save',
    difficulty: 3,
    prompt: `Export \`revertEvent(current, entries)\`. \`entries\` are the flat entries of ONE save (same actor and time). Revert all of them atomically:

- if every field still holds its entry's \`to\` (compare with \`JSON.stringify\`; missing counts as \`null\`), return \`{ ok: true, patch }\` where \`patch\` maps each field to its \`from\`;
- otherwise return \`{ ok: false, conflicts }\`: the sorted list of fields that changed since, and do not revert anything.

If the same field appears more than once in the save, use the first entry's \`from\` and the last entry's \`to\`.`,
    starter: S('revertEvent(current, entries)'),
    solution: `export function revertEvent(current, entries) {
  const byField = new Map();
  for (const entry of entries) {
    const seen = byField.get(entry.field);
    byField.set(entry.field, seen ? { from: seen.from, to: entry.to } : { from: entry.from, to: entry.to });
  }
  const conflicts = [];
  const patch = {};
  for (const [field, { from, to }] of byField) {
    const now = Object.hasOwn(current, field) ? current[field] : null;
    if (JSON.stringify(now) !== JSON.stringify(to)) conflicts.push(field);
    else patch[field] = from;
  }
  if (conflicts.length) return { ok: false, conflicts: conflicts.sort() };
  return { ok: true, patch };
}`,
    tests: [
      t('reverts every field of the save', `${has('revertEvent')} const out = mod.revertEvent({ phone: '555', tier: 'pro', name: 'Ana' }, [{ field: 'phone', from: null, to: '555' }, { field: 'tier', from: 'free', to: 'pro' }]); assert.deepStrictEqual(out, { ok: true, patch: { phone: null, tier: 'free' } });`),
      t('all-or-nothing on conflict', `${has('revertEvent')} const out = mod.revertEvent({ phone: '777', tier: 'pro', notes: 'z' }, [{ field: 'tier', from: 'free', to: 'pro' }, { field: 'phone', from: null, to: '555' }, { field: 'notes', from: 'a', to: 'b' }]); assert.deepStrictEqual(out, { ok: false, conflicts: ['notes', 'phone'] }); assert.ok(!('patch' in out));`),
      t('repeated field in one save', `${has('revertEvent')} const out = mod.revertEvent({ tier: 'enterprise' }, [{ field: 'tier', from: 'free', to: 'pro' }, { field: 'tier', from: 'pro', to: 'enterprise' }]); assert.deepStrictEqual(out, { ok: true, patch: { tier: 'free' } });`),
      t('missing fields count as null', `${has('revertEvent')} assert.deepStrictEqual(mod.revertEvent({}, [{ field: 'phone', from: '555', to: null }]), { ok: true, patch: { phone: '555' } });`),
    ],
    hints: ['Collapse the save to one `{ from, to }` per field first.', 'Collect conflicts across all fields before deciding.'],
    explanation: 'A save is the unit the user saw, so its revert must be all-or-nothing: partially reverting a save that changed price and currency together could leave a nonsense combination. Collapsing repeated fields gives the save\'s net effect.',
    skills: ['consistency', 'data-integrity'],
  }),
  spotEx({
    slug: 'spot-oldest-first',
    title: 'The as-of view shows a value that never existed then',
    prompt: 'Tier went free → pro at t=10, then pro → enterprise at t=20. `asOf(current, entries, 5)` returns `pro`, but on day 5 the customer was on `free`. Click the faulty line.',
    code: code`
      function asOf(current, entries, t) {
        const out = { ...current };
        for (const entry of entries) {
          if (entry.at > t) out[entry.field] = entry.from;
        }
        return out;
      }
    `,
    bugLines: [3],
    hints: ['Which undo runs last, and which `from` does it write?'],
    explanation: 'Line 3 walks oldest-first, so the last undo applied is the t=20 entry, which writes its `from` (`pro`). Undo newest-first (iterate backwards) so the oldest relevant `from` is written last.',
    skills: ['debugging'],
  }),
  parsonsEx({
    slug: 'parsons-as-of',
    title: 'Undo backwards',
    prompt: 'Arrange the lines into a correct `asOf`.',
    lines: [
      'function asOf(current, entries, t) {',
      '  const out = { ...current };',
      '  for (let i = entries.length - 1; i >= 0; i--) {',
      '    if (entries[i].at > t) out[entries[i].field] = entries[i].from;',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['    if (entries[i].at > t) out[entries[i].field] = entries[i].to;'],
    hints: ['Undoing an entry restores its `from`.'],
    explanation: 'Copy, walk backwards, restore `from` for entries after `t`. The distractor writes `to`, which re-applies the change instead of undoing it.',
    skills: ['data-transformation'],
  }),
  writtenEx({
    slug: 'design-crm-history',
    title: 'Design: history for a CRM contact',
    difficulty: 3,
    prompt: `You are adding a "History" tab to CRM contacts (40 fields, including \`email\`, \`phone\`, \`ssnLast4\`, \`ownerId\`, \`customFields\` (a JSON object), and \`notes\`). Requirements: show who changed what and when; let admins revert a single save; keep history for 2 years; support "show this contact as of a date" for compliance.

Describe: the storage shape and indexes, how writes stay consistent with the contact row, what you redact and why, how revert works and when it refuses, how retention is enforced, and one risk you would raise in review.

Mid bar: storage shape, same-transaction writes, revert precondition.
Senior bar: also redaction of both sides plus PII under the 2-year retention, save ids instead of timestamp grouping, as-of cost on long histories (periodic snapshots), and bulk/import updates flooding history.`,
    starter: 'Storage:\n\nConsistency:\n\nRedaction:\n\nRevert:\n\nRetention:\n\nRisk:\n',
    solution: `Storage: contact_history(id, contact_id, save_id, field, old_value JSON, new_value JSON, actor_id, at), indexed (contact_id, at DESC) for the tab and (contact_id, field, at) for "changes to X". customFields are diffed per key and stored as dotted paths (customFields.region) so the tab shows readable changes. A save_id (one per update request) groups entries reliably, instead of guessing from equal timestamps.

Consistency: write the contact UPDATE and its history rows in the same transaction; skip no-op saves; history is append-only (no UPDATE/DELETE grants for the app role except the retention job).

Redaction: ssnLast4 entries store "[redacted]" on both sides (we record that it changed, by whom). Email/phone are PII but needed for support; store them, and make sure the 2-year retention purge and data-subject erasure also purge history rows (erasure replaces values in history with "[erased]").

Revert: an admin reverts a save_id. Collapse that save's entries to the net {from, to} per field, check every field still holds its "to"; if any changed since, refuse and show the conflicts. Otherwise apply the patch as a NEW save with actor = admin and a "reverted save X" marker, in one transaction.

As-of: undo entries newer than the date, newest first, starting from the current row. For long histories, add a monthly snapshot per contact so as-of starts from the nearest snapshot after the date.

Retention: a daily job deletes history rows older than 2 years in batches (by at index), and logs counts. As-of views cannot go back further than retention, and the UI says so.

Risk: bulk imports and integrations updating thousands of contacts can flood history and slow saves; give them a bulk save_id, write history in the same transaction but batch the inserts, and alert on per-actor change rates.`,
    rubric: [
      { id: 'storage-indexes', label: 'Gives a field-level table with contact id, field, old/new values, actor, time, and the indexes for the two main queries.' },
      { id: 'same-tx', label: 'Writes history in the same transaction as the update and skips no-ops.' },
      { id: 'revert-precondition', label: 'Reverts a save as a new change only when every field still holds its "to", otherwise reports conflicts.' },
      { id: 'redaction-retention', label: 'Senior: redacts ssnLast4 on both sides and makes retention and erasure cover history rows too.' },
      { id: 'save-id-asof', label: 'Senior: uses a save id for grouping and addresses as-of cost (snapshots) on long histories.' },
      { id: 'risk', label: 'Raises a concrete risk (bulk updates, history growth, PII exposure) with a mitigation.' },
    ],
    hints: ['Walk one save end to end: write, display, revert, purge.'],
    explanation: 'History features look like "just add a table", but the senior questions are about consistency (same transaction), safety (revert preconditions), and data protection (redaction and retention applying to history as well as the live row).',
    skills: ['schema-design', 'senior-signals'],
  }),
  stepsEx({
    slug: 'worked-timeline',
    title: 'Rendering a history tab',
    prompt: 'The API returns raw entries for contact 9. Walk through turning them into a timeline.',
    steps: [
      { text: 'Entries (newest first from the API): `{ field: "tier", from: "free", to: "pro", actor: "Ana", at: 50 }`, `{ field: "phone", from: null, to: "555", actor: "Ana", at: 50 }`, `{ field: "name", from: "Bo", to: "Bob", actor: "Cy", at: 20 }`.',
        question: 'How many timeline items after grouping by save?',
        options: ['2', '3', '1'], answer: 0 },
      { text: 'Ana\'s two entries share actor and time, so they are one save, and Cy\'s rename is another. Each item renders with `describeEntry` per field.',
        question: 'How is the phone change described?',
        options: ['Ana changed Phone from empty to “555”', 'Ana changed Phone from null to 555 (raw values, no quotes)', 'Ana set Phone'], answer: 0 },
      { text: 'Null renders as "empty". Each save gets a "Revert" button that calls the revert endpoint for that save. The server re-checks the precondition, so a stale tab cannot clobber newer edits.' },
    ],
    hints: ['Group, describe, then attach actions.'],
    explanation: 'Grouping, human-readable values and server-side revert checks turn raw rows into a feature non-engineers can trust.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'as-of-and-revert', 'design-crm-history'),
  }),
  ticketReviewRevert,
  writtenEx({
    slug: 'explain-safe-revert',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: a revert is a new change',
    prompt: 'In 2–3 sentences, explain what a revert stores in the history and when the system must refuse to revert.',
    solution: 'A revert is a new update with its own entry (from the current value to the restored one, naming who reverted); no entry is ever deleted, so the history stays true. It applies only while the field still holds the entry\'s to value; otherwise it reports changed-since, because a blind revert would destroy a newer edit.',
    rubric: [
      { id: 'new-entry', label: 'A revert appends its own entry; the reverted entry is kept.' },
      { id: 'precondition-why', label: 'Refuse when the field no longer holds the entry\'s to value, because reverting would overwrite a newer change.' },
    ],
    hints: ['What does the log look like after a revert, and what must still be true before it?'],
    explanation: 'Append-only history plus a "still holds what this entry wrote" precondition makes reverts safe to offer to non-engineers.',
    skills: ['data-integrity', 'consistency'],
  }),
]);

export default module_(M, 'Change History', [fieldAudit, asOfRevert]);
