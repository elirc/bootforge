// "Work in an existing codebase" tickets for crud-updates (format: 'ticket').
// Each starter is a working module; the tests cover the new behaviour AND the behaviour that must not change.
import { codeEx, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, RES, RES_NOTE } from '../_crud.mjs';

const { t, has } = crudHelpers('crud-updates');

/** Applies exact single-occurrence edits to a base module. Throws when an edit does not apply. */
function edit(base, ...pairs) {
  let out = base;
  for (const [from, to] of pairs) {
    if (out.split(from).length !== 2) throw new Error('ticket edit must match exactly once: ' + from);
    out = out.replace(from, () => to);
  }
  return out;
}

/** The frozen-input tests pureFnEx builds for one exported function. */
const pureCases = (fn, cases) => pureFnEx({ slug: fn, title: fn, prompt: fn, solution: fn, explanation: fn, fn, cases }).tests;

const FREEZE = 'const freeze = (v) => { if (v && typeof v === \'object\' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };';

const STARTER_NOTE = 'The starter is the current, working module. Read it before you change it: the tests also cover what it already does.';

// ---------- 1. Add a field end to end (lesson: absent-null-value) ----------

const TASKS_BASE = code`
  // tasks/service.js: create, update and serialise tasks for the tracker API.
  // Validation is table-driven: FIELDS says what a client may send.

  const FIELDS = {
    title: { type: 'string', required: true, maxLength: 120 },
    notes: { type: 'string', maxLength: 2000 },
    dueDate: { type: 'string', pattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/ },
    estimate: { type: 'number', min: 0 },
  };

  // Values a new task gets for the optional fields the client left out.
  const DEFAULTS = { notes: null, dueDate: null, estimate: null };

  function checkValue(rule, value) {
    if (typeof value !== rule.type) return 'must be a ' + rule.type;
    if (rule.type === 'string') {
      const text = value.trim();
      if (rule.required && text === '') return 'must not be empty';
      if (rule.maxLength && text.length > rule.maxLength) return 'must be at most ' + rule.maxLength + ' characters';
      if (rule.pattern && !rule.pattern.test(text)) return 'has the wrong format';
    }
    if (rule.type === 'number' && (!Number.isFinite(value) || value < rule.min)) return 'must be ' + rule.min + ' or more';
    return null;
  }

  function normalise(body) {
    const out = {};
    for (const [name, value] of Object.entries(body)) out[name] = typeof value === 'string' ? value.trim() : value;
    return out;
  }

  // Judges only the keys that are present. With partial: false the required fields must be there too.
  export function validateTaskInput(body, { partial }) {
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      return { ok: false, errors: { body: 'must be an object' } };
    }
    const errors = {};
    for (const [name, value] of Object.entries(body)) {
      const rule = Object.hasOwn(FIELDS, name) ? FIELDS[name] : null;
      if (!rule) errors[name] = 'unknown field';
      else if (value === null) {
        if (rule.required) errors[name] = 'cannot be cleared';
      } else {
        const problem = checkValue(rule, value);
        if (problem) errors[name] = problem;
      }
    }
    if (partial) {
      if (Object.keys(body).length === 0) errors.body = 'nothing to update';
    } else {
      for (const [name, rule] of Object.entries(FIELDS)) {
        if (rule.required && !Object.hasOwn(body, name)) errors[name] = 'is required';
      }
    }
    return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: normalise(body) };
  }

  const invalid = (errors) => ({ status: 422, body: { error: { code: 'validation_failed', fields: errors } } });

  export function createStore() {
    return { nextId: 1, tasks: new Map() };
  }

  export function toResponse(task) {
    return {
      id: task.id,
      title: task.title,
      notes: task.notes,
      dueDate: task.dueDate,
      estimate: task.estimate,
      done: task.done,
      updatedAt: task.updatedAt,
    };
  }

  export function createTask(store, body, now) {
    const result = validateTaskInput(body, { partial: false });
    if (!result.ok) return invalid(result.errors);
    const task = { id: store.nextId++, ...DEFAULTS, ...result.value, done: false, createdAt: now, updatedAt: now };
    store.tasks.set(task.id, task);
    return { status: 201, body: toResponse(task) };
  }

  export function updateTask(store, id, body, now) {
    const task = store.tasks.get(id);
    if (!task) return { status: 404, body: { error: { code: 'not_found' } } };
    const result = validateTaskInput(body, { partial: true });
    if (!result.ok) return invalid(result.errors);
    const changed = Object.entries(result.value).some(([name, value]) => task[name] !== value);
    if (!changed) return { status: 200, body: toResponse(task) };
    const next = { ...task, ...result.value, updatedAt: now };
    store.tasks.set(id, next);
    return { status: 200, body: toResponse(next) };
  }
` + '\n';

const TASKS_SOLUTION = edit(TASKS_BASE,
  ["  estimate: { type: 'number', min: 0 },\n", "  estimate: { type: 'number', min: 0 },\n  priority: { oneOf: ['low', 'normal', 'high'], noClear: true },\n"],
  ['const DEFAULTS = { notes: null, dueDate: null, estimate: null };', "const DEFAULTS = { notes: null, dueDate: null, estimate: null, priority: 'normal' };"],
  ["  if (typeof value !== rule.type) return 'must be a ' + rule.type;", "  if (rule.oneOf) return rule.oneOf.includes(value) ? null : 'must be one of ' + rule.oneOf.join(', ');\n  if (typeof value !== rule.type) return 'must be a ' + rule.type;"],
  ["if (rule.required) errors[name] = 'cannot be cleared';", "if (rule.required || rule.noClear) errors[name] = 'cannot be cleared';"],
  ['    estimate: task.estimate,\n', '    estimate: task.estimate,\n    priority: task.priority,\n'],
);

const TASKS_PRE = `const store = mod.createStore(); const T1 = '2026-03-01T10:00:00Z'; const T2 = '2026-03-02T10:00:00Z'; const fields = (r) => r.body.error.fields;`;

export const ticketAddPriority = codeEx({
  slug: 'ticket-add-priority',
  title: 'Ticket: add a priority field to tasks',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**TASK-412 · Add \`priority\` to tasks**

Support wants to sort the queue by priority. Add the field to the task service, from validation to the response.

**Acceptance criteria**

- A task has a \`priority\`: exactly \`'low'\`, \`'normal'\` or \`'high'\`. Any other value (a different string, a number, \`''\`) is the field error \`'must be one of low, normal, high'\`, on create and on update.
- A task created without \`priority\` gets \`'normal'\`.
- In a PATCH, an absent \`priority\` keeps the stored value. \`priority: null\` is the field error \`'cannot be cleared'\`, because a task always has a priority.
- \`toResponse\` includes \`priority\`. Every other key of the response stays as it is.
- Sending the stored priority again is a no-op like any other unchanged field: \`updatedAt\` does not move.

**Do not change**

- The error envelope, the status codes, trimming, the rules for the existing fields, and the exported function names.

${STARTER_NOTE}`,
  starter: TASKS_BASE,
  solution: TASKS_SOLUTION,
  tests: [
    t('new: a task created without priority is normal', `${has('createTask')} ${TASKS_PRE} const res = mod.createTask(store, { title: 'Ship' }, T1); assert.equal(res.status, 201); assert.equal(res.body.priority, 'normal'); assert.equal(store.tasks.get(res.body.id).priority, 'normal');`),
    t('new: create accepts each allowed priority', `${has('createTask')} ${TASKS_PRE} for (const p of ['low', 'normal', 'high']) { const res = mod.createTask(store, { title: 'T', priority: p }, T1); assert.equal(res.status, 201); assert.equal(res.body.priority, p); }`),
    t('new: other values are rejected on create and nothing is stored', `${has('createTask')} ${TASKS_PRE} for (const bad of ['urgent', 'High', '', 3, true]) { const res = mod.createTask(store, { title: 'T', priority: bad }, T1); assert.equal(res.status, 422, 'priority ' + JSON.stringify(bad)); assert.deepStrictEqual(fields(res), { priority: 'must be one of low, normal, high' }); } assert.equal(store.tasks.size, 0);`),
    t('new: PATCH sets the priority and moves updatedAt', `${has('updateTask')} ${TASKS_PRE} const id = mod.createTask(store, { title: 'T' }, T1).body.id; const res = mod.updateTask(store, id, { priority: 'high' }, T2); assert.equal(res.status, 200); assert.equal(res.body.priority, 'high'); assert.equal(res.body.updatedAt, T2); const bad = mod.updateTask(store, id, { priority: 'asap' }, T2); assert.equal(bad.status, 422); assert.deepStrictEqual(fields(bad), { priority: 'must be one of low, normal, high' });`),
    t('new: absent keeps the priority, null cannot clear it', `${has('updateTask')} ${TASKS_PRE} const id = mod.createTask(store, { title: 'T', priority: 'low' }, T1).body.id; assert.equal(mod.updateTask(store, id, { notes: 'call Ana' }, T2).body.priority, 'low'); const res = mod.updateTask(store, id, { priority: null }, T2); assert.equal(res.status, 422); assert.deepStrictEqual(fields(res), { priority: 'cannot be cleared' }); assert.equal(store.tasks.get(id).priority, 'low');`),
    t('new: the same priority again is a no-op', `${has('updateTask')} ${TASKS_PRE} const id = mod.createTask(store, { title: 'T', priority: 'high' }, T1).body.id; const res = mod.updateTask(store, id, { priority: 'high' }, T2); assert.equal(res.status, 200); assert.equal(res.body.updatedAt, T1);`),
    t('new: the response has priority and no other new keys', `${has('toResponse')} ${TASKS_PRE} const res = mod.createTask(store, { title: 'T' }, T1); assert.deepStrictEqual(Object.keys(res.body).sort(), ['done', 'dueDate', 'estimate', 'id', 'notes', 'priority', 'title', 'updatedAt']);`),
    t('existing: create trims, applies defaults and reports missing or unknown fields', `${has('createTask')} ${TASKS_PRE} const res = mod.createTask(store, { title: '  Ship  ', estimate: 0 }, T1); assert.equal(res.status, 201); assert.equal(res.body.title, 'Ship'); assert.equal(res.body.estimate, 0); assert.equal(res.body.notes, null); assert.equal(res.body.dueDate, null); assert.equal(res.body.done, false); assert.equal(res.body.updatedAt, T1); assert.deepStrictEqual(fields(mod.createTask(store, {}, T1)), { title: 'is required' }); assert.deepStrictEqual(fields(mod.createTask(store, { title: 'x', colour: 'red' }, T1)), { colour: 'unknown field' }); assert.deepStrictEqual(fields(mod.createTask(store, { title: '   ' }, T1)), { title: 'must not be empty' }); assert.equal(mod.createTask(store, { title: 'x'.repeat(120) }, T1).status, 201); assert.deepStrictEqual(fields(mod.createTask(store, { title: 'x'.repeat(121) }, T1)), { title: 'must be at most 120 characters' });`),
    t('existing: PATCH keeps absent fields, clears optional ones with null, rejects bad values', `${has('updateTask')} ${TASKS_PRE} const id = mod.createTask(store, { title: 'Ship', notes: 'n', estimate: 3, dueDate: '2026-04-01' }, T1).body.id; const res = mod.updateTask(store, id, { notes: null, estimate: 0 }, T2); assert.equal(res.status, 200); assert.equal(res.body.notes, null); assert.equal(res.body.estimate, 0); assert.equal(res.body.title, 'Ship'); assert.equal(res.body.dueDate, '2026-04-01'); assert.equal(res.body.updatedAt, T2); assert.deepStrictEqual(fields(mod.updateTask(store, id, { title: null }, T2)), { title: 'cannot be cleared' }); assert.deepStrictEqual(fields(mod.updateTask(store, id, { estimate: -1, dueDate: 'tomorrow' }, T2)), { estimate: 'must be 0 or more', dueDate: 'has the wrong format' }); assert.deepStrictEqual(fields(mod.updateTask(store, id, {}, T2)), { body: 'nothing to update' });`),
    t('existing: 404 for a missing task and no-op saves leave updatedAt alone', `${has('updateTask')} ${TASKS_PRE} assert.deepStrictEqual(mod.updateTask(store, 99, { title: 'x' }, T2), { status: 404, body: { error: { code: 'not_found' } } }); const id = mod.createTask(store, { title: 'Ship', estimate: 2 }, T1).body.id; const res = mod.updateTask(store, id, { title: ' Ship ', estimate: 2 }, T2); assert.equal(res.status, 200); assert.equal(res.body.updatedAt, T1);`),
  ],
  hints: [
    'Follow one existing field through the file first. `estimate` appears in the field table, in the defaults and in the response; the validator reads the table. A new field needs an entry in each of those places.',
    'The two rules that are new are "one of a fixed list" and "optional at create, but never clearable". Express both as properties of the table entry and teach `checkValue` and the `null` branch to read them, instead of writing `if (name === \'priority\')` in the validator.',
    'Shape of the key lines: a table entry like `priority: { oneOf: [...], noClear: true }`, a check `if (rule.oneOf) return rule.oneOf.includes(value) ? null : \'must be one of \' + rule.oneOf.join(\', \')` placed before the type check, and `if (rule.required || rule.noClear)` in the `null` branch.',
  ],
  explanation: 'The field goes in at every layer the request crosses: the field table (so it is not an unknown field), the validator (the allowed list, and the rule that `null` is not accepted), the defaults (so create without it stores `normal`) and the response. Because `updateTask` compares the validated patch with the stored task, the no-op rule works for the new field without any change. The most common wrong approach adds `priority` to the response only, or gives it a default without a rule in the table: create then works, but a PATCH with `priority` is rejected as an unknown field, or accepts any string.',
  skills: ['crud-validation', 'http-semantics'],
});

// ---------- 2. Fix a reported bug (lesson: field-audit) ----------

const AUDIT_BASE = code`
  // audit/entries.js: field-level audit entries for the contacts API.
  // One entry per changed field: { field, from, to, actor, at }.

  // Never stored in the clear: both sides of the change are masked.
  const REDACTED = new Set(['apiKey', 'passwordHash']);
  // Bookkeeping fields change on every save and say nothing about what the user did.
  const IGNORED = new Set(['updatedAt', 'version']);

  // A missing key and an explicit undefined both count as null.
  function valueOf(record, field) {
    return Object.hasOwn(record, field) && record[field] !== undefined ? record[field] : null;
  }

  function same(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  function shown(field, value) {
    if (value === null) return null;
    return REDACTED.has(field) ? '[redacted]' : value;
  }

  // Entries for one save, in the key order of 'before' followed by the keys that are new in 'after'.
  export function auditEntries(before, after, { actor, at }) {
    const entries = [];
    const fields = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const field of fields) {
      if (IGNORED.has(field)) continue;
      const from = valueOf(before, field);
      const to = valueOf(after, field);
      if (same(from, to)) continue;
      entries.push({ field, from: shown(field, from), to: shown(field, to), actor, at });
    }
    return entries;
  }

  // Appends the entries of one save to the log. A save that changed nothing writes nothing.
  export function recordSave(log, before, after, meta) {
    const entries = auditEntries(before, after, meta);
    if (entries.length === 0) return { changed: false, entries };
    log.push(...entries);
    return { changed: true, entries };
  }

  // "ana changed 2 fields: address, notes" for the activity feed.
  export function summarize(entries) {
    if (entries.length === 0) return 'no changes';
    const fields = entries.map((entry) => entry.field);
    const noun = fields.length === 1 ? 'field' : 'fields';
    return entries[0].actor + ' changed ' + fields.length + ' ' + noun + ': ' + fields.join(', ');
  }

  // The most recent entry for a field, or null. The log is in write order.
  export function lastChange(log, field) {
    for (let i = log.length - 1; i >= 0; i--) {
      if (log[i].field === field) return log[i];
    }
    return null;
  }

  // How many entries each field has, most changed first (ties by field name).
  export function changeCounts(log) {
    const counts = new Map();
    for (const entry of log) counts.set(entry.field, (counts.get(entry.field) ?? 0) + 1);
    return [...counts.entries()]
      .map(([field, count]) => ({ field, count }))
      .sort((a, b) => b.count - a.count || (a.field < b.field ? -1 : 1));
  }
` + '\n';

const AUDIT_SOLUTION = edit(AUDIT_BASE,
  ['function same(a, b) {\n  return JSON.stringify(a) === JSON.stringify(b);\n}', `// A copy with object keys sorted at every depth, so key order cannot make two equal values look different.
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}

function same(a, b) {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}`],
);

const AUDIT_PRE = `${FREEZE} const meta = { actor: 'ana', at: '2026-04-02T09:14:07Z' }; const entry = (field, from, to) => ({ field, from, to, actor: 'ana', at: '2026-04-02T09:14:07Z' });`;

export const ticketAuditKeyOrder = codeEx({
  slug: 'ticket-audit-phantom-changes',
  title: 'Ticket: the history shows changes nobody made',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**BUG-977 · "Address changed" on every save**

Reported by support: since the mobile app release, the history tab of a contact shows *ana changed 1 field: address* each time the contact is saved, even when only the name was edited or nothing at all.

**Log excerpt**

\`\`\`
[audit] contact=88 actor=ana at=2026-04-02T09:14:07Z field=address from={"city":"Lima","zip":"15001"} to={"zip":"15001","city":"Lima"}
[audit] contact=88 actor=ana at=2026-04-02T09:15:31Z field=address from={"zip":"15001","city":"Lima"} to={"city":"Lima","zip":"15001"}
[feed]  "ana changed 1 field: address" written 214 times today
\`\`\`

**Failing test added by QA**

\`\`\`js
const before = { name: 'Ana', address: { city: 'Lima', zip: '15001' } };
const after  = { name: 'Ana', address: { zip: '15001', city: 'Lima' } };
assert.deepStrictEqual(auditEntries(before, after, meta), []);   // fails: one entry for address
\`\`\`

**Acceptance criteria**

- Two values are the same when they have the same members with the same values, whatever the key order, at any depth and inside arrays.
- Everything else still counts as a change: a different value, a different array order, a different type (\`1\` and \`'1'\`), an array compared with an object.
- Entries still store \`from\` and \`to\` exactly as they were given (no reordered copies), and the inputs are not modified.
- Redaction, ignored fields, \`recordSave\`, \`summarize\`, \`lastChange\` and \`changeCounts\` behave as before.

${STARTER_NOTE}`,
  starter: AUDIT_BASE,
  solution: AUDIT_SOLUTION,
  tests: [
    t('reported: the same address in a different key order is not a change', `${has('auditEntries')} ${AUDIT_PRE} const before = freeze({ name: 'Ana', address: { city: 'Lima', zip: '15001' } }); const after = freeze({ name: 'Ana', address: { zip: '15001', city: 'Lima' } }); assert.deepStrictEqual(mod.auditEntries(before, after, meta), []); const log = []; assert.deepStrictEqual(mod.recordSave(log, before, after, meta), { changed: false, entries: [] }); assert.equal(log.length, 0);`),
    t('key order is ignored at any depth and inside arrays', `${has('auditEntries')} ${AUDIT_PRE} const before = freeze({ profile: { address: { city: 'Lima', geo: { lat: 1, lng: 2 } } }, phones: [{ kind: 'work', number: '1' }, { kind: 'home', number: '2' }] }); const after = freeze({ profile: { address: { geo: { lng: 2, lat: 1 }, city: 'Lima' } }, phones: [{ number: '1', kind: 'work' }, { number: '2', kind: 'home' }] }); assert.deepStrictEqual(mod.auditEntries(before, after, meta), []);`),
    t('a real change inside a reordered object is still reported, with the values as given', `${has('auditEntries')} ${AUDIT_PRE} const before = freeze({ address: { city: 'Lima', zip: '15001' } }); const after = freeze({ address: { zip: '15001', city: 'Cusco' } }); const entries = mod.auditEntries(before, after, meta); assert.equal(entries.length, 1); assert.equal(entries[0].field, 'address'); assert.equal(JSON.stringify(entries[0].from), '{"city":"Lima","zip":"15001"}'); assert.equal(JSON.stringify(entries[0].to), '{"zip":"15001","city":"Cusco"}');`),
    t('array order, types and array-versus-object still count as changes', `${has('auditEntries')} ${AUDIT_PRE} assert.deepStrictEqual(mod.auditEntries(freeze({ tags: ['vip', 'beta'] }), freeze({ tags: ['beta', 'vip'] }), meta), [entry('tags', ['vip', 'beta'], ['beta', 'vip'])]); assert.deepStrictEqual(mod.auditEntries({ seats: 1 }, { seats: '1' }, meta), [entry('seats', 1, '1')]); assert.equal(mod.auditEntries({ list: ['a'] }, { list: { 0: 'a' } }, meta).length, 1); assert.equal(mod.auditEntries({ address: { city: 'Lima' } }, { address: { city: 'Lima', zip: '15001' } }, meta).length, 1);`),
    t('existing: plain fields, missing keys and null', `${has('auditEntries')} ${AUDIT_PRE} assert.deepStrictEqual(mod.auditEntries(freeze({ name: 'Ana', notes: null, seats: 0 }), freeze({ name: 'Ana M.', seats: 0, phone: '555' }), meta), [entry('name', 'Ana', 'Ana M.'), entry('phone', null, '555')]); assert.deepStrictEqual(mod.auditEntries({ notes: 'x' }, {}, meta), [entry('notes', 'x', null)]);`),
    t('existing: secrets are masked on both sides and bookkeeping fields are skipped', `${has('auditEntries')} ${AUDIT_PRE} assert.deepStrictEqual(mod.auditEntries({ apiKey: 'sk-old', version: 3, updatedAt: 'a' }, { apiKey: 'sk-new', version: 4, updatedAt: 'b' }, meta), [entry('apiKey', '[redacted]', '[redacted]')]); assert.deepStrictEqual(mod.auditEntries({}, { passwordHash: 'h' }, meta), [entry('passwordHash', null, '[redacted]')]);`),
    t('existing: recordSave, summarize, lastChange and changeCounts', `${has('recordSave')} ${AUDIT_PRE} const log = []; const first = mod.recordSave(log, { name: 'Ana', notes: 'a' }, { name: 'Ana M.', notes: 'b' }, meta); assert.equal(first.changed, true); assert.equal(log.length, 2); assert.equal(mod.summarize(first.entries), 'ana changed 2 fields: name, notes'); mod.recordSave(log, { notes: 'b' }, { notes: 'c' }, { actor: 'li', at: '2026-04-03T08:00:00Z' }); assert.equal(mod.summarize(log.slice(2)), 'li changed 1 field: notes'); assert.equal(mod.summarize([]), 'no changes'); assert.equal(mod.lastChange(log, 'notes').to, 'c'); assert.equal(mod.lastChange(log, 'email'), null); assert.equal(mod.lastChange(log, 'name').to, 'Ana M.'); assert.deepStrictEqual(mod.changeCounts(log), [{ field: 'notes', count: 2 }, { field: 'name', count: 1 }]);`),
  ],
  hints: [
    'Start from the log: `from` and `to` hold the same city and zip. Find the one function that decides whether two values are the same and ask what it does with `{"city":…,"zip":…}` and `{"zip":…,"city":…}`.',
    '`JSON.stringify` writes keys in insertion order, so equal objects can produce different strings. Either compare structurally (recursively, key by key) or build a canonical copy with sorted keys and compare the strings of those copies. Arrays keep their order in both approaches.',
    'Shape of a canonical copy: arrays map each element through the same function; plain objects become `Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]))`; everything else is returned as is. Use it only inside `same`, so the stored `from` and `to` stay untouched.',
  ],
  explanation: 'The audit code compared values by their JSON text, and JSON text depends on the order in which keys were inserted. The mobile client builds the address object in a different order, so every save looked like a change. The fix compares canonical copies (keys sorted at every depth), which keeps array order and types significant. It is applied only in the comparison, so the entries keep the values as the client sent them. The most common wrong fix sorts the keys of the incoming record itself: that modifies the input, and it changes what is stored in `from` and `to`.',
  skills: ['debugging', 'data-transformation'],
});

// ---------- 3. Refactor without behaviour change (lesson: action-endpoints) ----------

const ACTIONS_BASE = code`
  // expenses/actions.js: state transitions for expenses.
  // POST /expenses/:id/submit, /approve and /reject each get a handler from this file.
  // Check order in every handler: 404, then role (403), then state (409), then body (422), then write.

  const notFound = (res) => res.status(404).json({ error: { code: 'not_found' } });
  const forbidden = (res, action) => res.status(403).json({ error: { code: 'forbidden', action } });
  const invalidState = (res, action, status) => res.status(409).json({ error: { code: 'invalid_state', action, status } });

  export function submitExpense({ repo, now }) {
    return (req, res) => {
      const expense = repo.get(Number(req.params.id));
      if (!expense) return notFound(res);
      if (expense.status !== 'draft' && expense.status !== 'rejected') {
        return invalidState(res, 'submit', expense.status);
      }
      const saved = repo.update(expense.id, { status: 'submitted', submittedAt: now() });
      return res.status(200).json(saved);
    };
  }

  export function approveExpense({ repo, now }) {
    return (req, res) => {
      const expense = repo.get(Number(req.params.id));
      if (!expense) return notFound(res);
      if (req.user.role !== 'manager') return forbidden(res, 'approve');
      if (expense.status !== 'submitted') return invalidState(res, 'approve', expense.status);
      const saved = repo.update(expense.id, { status: 'approved', approvedBy: req.user.id, approvedAt: now() });
      return res.status(200).json(saved);
    };
  }

  export function rejectExpense({ repo }) {
    return (req, res) => {
      const expense = repo.get(Number(req.params.id));
      if (!expense) return notFound(res);
      if (req.user.role !== 'manager') return forbidden(res, 'reject');
      if (expense.status !== 'submitted') return invalidState(res, 'reject', expense.status);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
      if (reason === '') {
        return res.status(422).json({ error: { code: 'validation_failed', fields: { reason: 'is required' } } });
      }
      const saved = repo.update(expense.id, { status: 'rejected', rejectedBy: req.user.id, rejectReason: reason });
      return res.status(200).json(saved);
    };
  }

  // Names of the actions whose button the UI shows, sorted. Repeats the checks above by hand.
  export function availableActions(expense, user) {
    const names = [];
    if (user.role === 'manager' && expense.status === 'submitted') names.push('approve');
    if (user.role === 'manager' && expense.status === 'submitted') names.push('reject');
    if (expense.status === 'draft' || expense.status === 'rejected') names.push('submit');
    return names;
  }

  // POST /expenses/:id/:action picks the handler by name.
  export function expenseActionRoute(deps) {
    const submit = submitExpense(deps);
    const approve = approveExpense(deps);
    const reject = rejectExpense(deps);
    return (req, res) => {
      if (req.params.action === 'submit') return submit(req, res);
      if (req.params.action === 'approve') return approve(req, res);
      if (req.params.action === 'reject') return reject(req, res);
      return res.status(404).json({ error: { code: 'unknown_action' } });
    };
  }
` + '\n';

const ACTIONS_SOLUTION = code`
  // expenses/actions.js: state transitions for expenses, driven by one table.
  // Check order: 404, then role (403), then state (409), then body (422), then write.

  export const ACTIONS = {
    submit: {
      from: ['draft', 'rejected'],
      to: 'submitted',
      fields: (req, now) => ({ submittedAt: now() }),
    },
    approve: {
      from: ['submitted'],
      to: 'approved',
      roles: ['manager'],
      fields: (req, now) => ({ approvedBy: req.user.id, approvedAt: now() }),
    },
    reject: {
      from: ['submitted'],
      to: 'rejected',
      roles: ['manager'],
      validate: (req) => (typeof req.body?.reason === 'string' && req.body.reason.trim() !== '' ? null : { reason: 'is required' }),
      fields: (req) => ({ rejectedBy: req.user.id, rejectReason: req.body.reason.trim() }),
    },
  };

  const lookup = (name) => (Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null);
  const allows = (action, user) => !action.roles || action.roles.includes(user.role);

  export function runAction({ repo, now }, name) {
    return (req, res) => {
      const action = lookup(name);
      if (!action) return res.status(404).json({ error: { code: 'unknown_action' } });
      const expense = repo.get(Number(req.params.id));
      if (!expense) return res.status(404).json({ error: { code: 'not_found' } });
      if (!allows(action, req.user)) return res.status(403).json({ error: { code: 'forbidden', action: name } });
      if (!action.from.includes(expense.status)) {
        return res.status(409).json({ error: { code: 'invalid_state', action: name, status: expense.status } });
      }
      const errors = action.validate ? action.validate(req) : null;
      if (errors) return res.status(422).json({ error: { code: 'validation_failed', fields: errors } });
      const extra = action.fields ? action.fields(req, now) : {};
      return res.status(200).json(repo.update(expense.id, { status: action.to, ...extra }));
    };
  }

  export const submitExpense = (deps) => runAction(deps, 'submit');
  export const approveExpense = (deps) => runAction(deps, 'approve');
  export const rejectExpense = (deps) => runAction(deps, 'reject');

  export function availableActions(expense, user) {
    return Object.keys(ACTIONS)
      .filter((name) => ACTIONS[name].from.includes(expense.status) && allows(ACTIONS[name], user))
      .sort();
  }

  export function expenseActionRoute(deps) {
    return (req, res) => runAction(deps, req.params.action)(req, res);
  }
` + '\n';

const ACTIONS_PRE = `${RES} const rows = new Map([[1, { id: 1, status: 'draft', amount: 40 }], [2, { id: 2, status: 'submitted', amount: 90 }], [3, { id: 3, status: 'approved', amount: 15 }], [4, { id: 4, status: 'rejected', amount: 70 }]]); const repo = { writes: [], get(id) { return rows.has(id) ? { ...rows.get(id) } : null; }, update(id, p) { this.writes.push([id, p]); const n = { ...rows.get(id), ...p }; rows.set(id, n); return { ...n }; } }; const deps = { repo, now: () => '2026-05-01T12:00:00Z' }; const member = { id: 7, role: 'member' }; const manager = { id: 9, role: 'manager' }; const admin = { id: 2, role: 'admin' }; const call = (handler, id, user, body, action) => { const res = mkRes(); handler({ method: 'POST', params: { id: String(id), action }, body: body ?? {}, user }, res); return res; }; const table = () => { assert.ok(mod.ACTIONS && typeof mod.ACTIONS === 'object', 'export an object named ACTIONS'); assert.equal(typeof mod.runAction, 'function', 'export a function named runAction'); return mod.ACTIONS; };`;

export const ticketActionTable = codeEx({
  slug: 'ticket-action-table',
  title: 'Ticket: one table for the expense actions',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**TECH-88 · Refactor the expense actions into one table (no behaviour change)**

Finance wants a \`cancel\` action next sprint. Today the rules for an action live in four places: its handler, \`availableActions\`, the route, and the comment at the top. Make the table the only place, so the next action is one entry.

**Acceptance criteria**

- Export \`ACTIONS\`, a plain object keyed by action name. Each entry has \`from\` (the statuses the action is allowed in), \`to\` (the status it sets) and, when the action is limited to some roles, \`roles\`. An entry may carry any extra keys your code needs (for example functions that validate the body or build the extra fields to store). An entry with only \`from\` and \`to\` must work and stores \`{ status: to }\`.
- Export \`runAction(deps, name)\`. It returns the handler for the action called \`name\` and reads \`ACTIONS\` when the request arrives. A name that is not in the table responds \`404\` \`{ error: { code: 'unknown_action' } }\`.
- \`submitExpense\`, \`approveExpense\`, \`rejectExpense\`, \`availableActions\` and \`expenseActionRoute\` stay exported and respond exactly as they do now, in the same check order. They all go through the table.
- **Structural check:** the tests add entries to \`ACTIONS\` at run time (a \`cancel\` action, an action limited to a role) and change a rule of an existing entry. \`runAction\`, the route, the three named handlers and \`availableActions\` must follow the table without any other change. Do not freeze \`ACTIONS\`.

${RES_NOTE}

*(The fake \`repo\` has \`get(id)\` and \`update(id, fields)\`; \`deps.now()\` returns the current time as a string.)*`,
  starter: ACTIONS_BASE,
  solution: ACTIONS_SOLUTION,
  tests: [
    t('existing: submit from draft or rejected, 409 otherwise', `${has('submitExpense')} ${ACTIONS_PRE} const ok = call(mod.submitExpense(deps), 1, member); assert.equal(ok.statusCode, 200); assert.deepStrictEqual(ok.body, { id: 1, status: 'submitted', amount: 40, submittedAt: '2026-05-01T12:00:00Z' }); assert.equal(call(mod.submitExpense(deps), 4, member).body.status, 'submitted'); const bad = call(mod.submitExpense(deps), 3, member); assert.equal(bad.statusCode, 409); assert.deepStrictEqual(bad.body, { error: { code: 'invalid_state', action: 'submit', status: 'approved' } }); assert.equal(repo.writes.length, 2); assert.equal(call(mod.submitExpense(deps), 99, member).statusCode, 404);`),
    t('existing: approve checks the role before the state', `${has('approveExpense')} ${ACTIONS_PRE} const denied = call(mod.approveExpense(deps), 1, member); assert.equal(denied.statusCode, 403); assert.deepStrictEqual(denied.body, { error: { code: 'forbidden', action: 'approve' } }); const wrong = call(mod.approveExpense(deps), 1, manager); assert.equal(wrong.statusCode, 409); assert.deepStrictEqual(wrong.body, { error: { code: 'invalid_state', action: 'approve', status: 'draft' } }); const ok = call(mod.approveExpense(deps), 2, manager); assert.deepStrictEqual(ok.body, { id: 2, status: 'approved', amount: 90, approvedBy: 9, approvedAt: '2026-05-01T12:00:00Z' }); assert.deepStrictEqual(call(mod.approveExpense(deps), 99, member).body, { error: { code: 'not_found' } });`),
    t('existing: reject needs a reason, checked after role and state', `${has('rejectExpense')} ${ACTIONS_PRE} assert.equal(call(mod.rejectExpense(deps), 2, member, { reason: 'x' }).statusCode, 403); assert.equal(call(mod.rejectExpense(deps), 1, manager, {}).statusCode, 409); for (const body of [{}, { reason: '   ' }, { reason: 5 }, undefined]) { const res = call(mod.rejectExpense(deps), 2, manager, body); assert.equal(res.statusCode, 422); assert.deepStrictEqual(res.body, { error: { code: 'validation_failed', fields: { reason: 'is required' } } }); } assert.equal(repo.writes.length, 0); const ok = call(mod.rejectExpense(deps), 2, manager, { reason: ' no receipt ' }); assert.deepStrictEqual(ok.body, { id: 2, status: 'rejected', amount: 90, rejectedBy: 9, rejectReason: 'no receipt' });`),
    t('existing: the route dispatches by name and availableActions lists the buttons', `${has('expenseActionRoute')} ${ACTIONS_PRE} const route = mod.expenseActionRoute(deps); assert.equal(call(route, 1, member, {}, 'submit').body.status, 'submitted'); assert.equal(call(route, 2, member, {}, 'approve').statusCode, 403); assert.deepStrictEqual(call(route, 2, manager, {}, 'publish').body, { error: { code: 'unknown_action' } }); assert.equal(call(route, 2, manager, {}, 'toString').statusCode, 404); assert.deepStrictEqual(mod.availableActions({ status: 'submitted' }, manager), ['approve', 'reject']); assert.deepStrictEqual(mod.availableActions({ status: 'submitted' }, member), []); assert.deepStrictEqual(mod.availableActions({ status: 'rejected' }, manager), ['submit']); assert.deepStrictEqual(mod.availableActions({ status: 'approved' }, manager), []);`),
    t('structure: ACTIONS describes the three actions', `${ACTIONS_PRE} const A = table(); assert.deepStrictEqual(Object.keys(A).sort(), ['approve', 'reject', 'submit']); assert.deepStrictEqual([...A.submit.from].sort(), ['draft', 'rejected']); assert.equal(A.submit.to, 'submitted'); assert.equal(A.submit.roles, undefined); assert.deepStrictEqual(A.approve.from, ['submitted']); assert.equal(A.approve.to, 'approved'); assert.deepStrictEqual(A.approve.roles, ['manager']); assert.deepStrictEqual(A.reject.from, ['submitted']); assert.equal(A.reject.to, 'rejected'); assert.deepStrictEqual(A.reject.roles, ['manager']);`),
    t('structure: runAction serves the existing actions and rejects unknown names', `${ACTIONS_PRE} table(); assert.deepStrictEqual(call(mod.runAction(deps, 'approve'), 2, manager).body, { id: 2, status: 'approved', amount: 90, approvedBy: 9, approvedAt: '2026-05-01T12:00:00Z' }); const unknown = call(mod.runAction(deps, 'publish'), 2, manager); assert.equal(unknown.statusCode, 404); assert.deepStrictEqual(unknown.body, { error: { code: 'unknown_action' } }); assert.deepStrictEqual(call(mod.runAction(deps, 'constructor'), 2, manager).body, { error: { code: 'unknown_action' } });`),
    t('structure: a cancel entry added to the table works everywhere', `${ACTIONS_PRE} const A = table(); A.cancel = { from: ['draft', 'submitted'], to: 'cancelled' }; try { const ok = call(mod.runAction(deps, 'cancel'), 1, member); assert.equal(ok.statusCode, 200); assert.deepStrictEqual(ok.body, { id: 1, status: 'cancelled', amount: 40 }); assert.deepStrictEqual(repo.writes, [[1, { status: 'cancelled' }]]); const bad = call(mod.runAction(deps, 'cancel'), 3, member); assert.equal(bad.statusCode, 409); assert.deepStrictEqual(bad.body, { error: { code: 'invalid_state', action: 'cancel', status: 'approved' } }); assert.equal(call(mod.expenseActionRoute(deps), 2, member, {}, 'cancel').body.status, 'cancelled'); assert.deepStrictEqual(mod.availableActions({ status: 'draft' }, member), ['cancel', 'submit']); } finally { delete A.cancel; }`),
    t('structure: roles come from the table', `${ACTIONS_PRE} const A = table(); A.archive = { from: ['approved'], to: 'archived', roles: ['admin'] }; try { const denied = call(mod.runAction(deps, 'archive'), 3, manager); assert.equal(denied.statusCode, 403); assert.deepStrictEqual(denied.body, { error: { code: 'forbidden', action: 'archive' } }); assert.equal(call(mod.runAction(deps, 'archive'), 3, admin).body.status, 'archived'); assert.deepStrictEqual(mod.availableActions({ status: 'approved' }, admin), ['archive']); assert.deepStrictEqual(mod.availableActions({ status: 'approved' }, manager), []); } finally { delete A.archive; }`),
    t('structure: the named handlers follow a changed rule', `${ACTIONS_PRE} const A = table(); const before = A.approve.roles; A.approve.roles = ['manager', 'admin']; try { assert.equal(call(mod.approveExpense(deps), 2, admin).statusCode, 200); } finally { A.approve.roles = before; } assert.equal(call(mod.approveExpense(deps), 2, admin).statusCode, 403);`),
  ],
  hints: [
    'Write down what differs between the three handlers: the allowed statuses, the target status, the roles, an optional body check, and the extra fields that are stored. Everything else is the same five steps in the same order. The differences are the table; the five steps are the runner.',
    'Give each entry `from`, `to` and optional `roles`, plus optional functions for the two parts that need the request: one that returns field errors (or `null`) and one that returns the extra fields. `runAction` looks the entry up with `Object.hasOwn` inside the handler, so entries added later are seen. The named handlers become one line each.',
    'Shape of the runner: `const action = lookup(name); if (!action) return 404 unknown_action;` then load, `if (action.roles && !action.roles.includes(req.user.role)) return 403;`, `if (!action.from.includes(expense.status)) return 409;`, optional `action.validate(req)`, and `repo.update(expense.id, { status: action.to, ...extra })`. `availableActions` filters `Object.keys(ACTIONS)` with the same two conditions and sorts.',
  ],
  explanation: 'The three handlers ran the same steps in the same order and differed only in data, so the data moves into `ACTIONS` and the steps into `runAction`. The route, the button list and the named handlers then read the same table, which is why an entry added at run time works everywhere without another edit. Looking the entry up inside the handler with `Object.hasOwn` keeps names such as `constructor` from matching inherited keys. The most common wrong approach exports a table but keeps the old handlers and the hand-written `availableActions` beside it: the existing tests pass, and the first new action still needs four edits.',
  skills: ['http-semantics', 'design-patterns'],
});

// ---------- 4. Review, then fix (lesson: as-of-and-revert) ----------

const HISTORY_BASE = code`
  // history/log.js: field-level change history for contacts.
  // Entries are append-only: { id, recordId, field, from, to, actor, at }, with 'at' as an ISO string.
  // 'store' is a Map of id -> record. Other code keeps references to records it has read.

  export function createLog() {
    return { nextId: 1, entries: [] };
  }

  function append(log, entry) {
    const stored = { id: log.nextId++, ...entry };
    log.entries.push(stored);
    return stored;
  }

  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const valueOf = (record, field) => (Object.hasOwn(record, field) ? record[field] : null);

  // Saves a patch and writes one entry per field that really changed. Returns the entries written.
  export function saveWithHistory(store, log, recordId, patch, { actor, at }) {
    const record = store.get(recordId);
    if (!record) return null;
    const written = [];
    for (const [field, to] of Object.entries(patch)) {
      const from = valueOf(record, field);
      if (equal(from, to)) continue;
      written.push(append(log, { recordId, field, from, to, actor, at }));
    }
    if (written.length) store.set(recordId, { ...record, ...patch, updatedAt: at });
    return written;
  }

  // Entries of one record, newest first (ties: the entry written later comes first).
  export function historyFor(log, recordId) {
    return log.entries
      .filter((entry) => entry.recordId === recordId)
      .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.id - a.id));
  }

  // The record as it looked at the given time: undo every later entry, newest first.
  export function asOf(store, log, recordId, at) {
    const record = store.get(recordId);
    if (!record) return null;
    const view = { ...record };
    delete view.updatedAt;
    for (const entry of historyFor(log, recordId)) {
      if (entry.at <= at) break;
      view[entry.field] = entry.from;
    }
    return view;
  }

  // ---- added in PR #318: "Revert a change from the history tab" ----

  // Puts the field back to the value it had before the given entry.
  export function revertEntry(store, log, entryId, { actor, at }) {
    const index = log.entries.findIndex((entry) => entry.id === entryId);
    if (index === -1) return { ok: false, reason: 'not-found' };
    const entry = log.entries[index];
    const record = store.get(entry.recordId);
    record[entry.field] = entry.from;
    record.updatedAt = at;
    log.entries.splice(index, 1);
    return { ok: true, record };
  }
` + '\n';

const HISTORY_SOLUTION = edit(HISTORY_BASE,
  [`  const index = log.entries.findIndex((entry) => entry.id === entryId);
  if (index === -1) return { ok: false, reason: 'not-found' };
  const entry = log.entries[index];
  const record = store.get(entry.recordId);
  record[entry.field] = entry.from;
  record.updatedAt = at;
  log.entries.splice(index, 1);
  return { ok: true, record };`, `  const entry = log.entries.find((candidate) => candidate.id === entryId);
  const record = entry ? store.get(entry.recordId) : undefined;
  if (!entry || !record) return { ok: false, reason: 'not-found' };
  const current = valueOf(record, entry.field);
  if (!equal(current, entry.to)) return { ok: false, reason: 'changed-since', current };
  append(log, { recordId: entry.recordId, field: entry.field, from: current, to: entry.from, actor, at, revertOf: entry.id });
  const next = { ...record, [entry.field]: entry.from, updatedAt: at };
  store.set(entry.recordId, next);
  return { ok: true, record: next };`],
);

const HISTORY_PRE = `const T = (n) => '2026-02-0' + n + 'T09:00:00Z'; const store = new Map([[1, { id: 1, name: 'Ana', email: 'ana@old.example', phone: null, updatedAt: '2026-01-01T00:00:00Z' }]]); const log = mod.createLog(); const save = (patch, actor, n) => mod.saveWithHistory(store, log, 1, patch, { actor, at: T(n) }); const snapshot = () => JSON.stringify([[...store.entries()], log.entries]);`;

export const ticketReviewRevert = codeEx({
  slug: 'ticket-review-revert',
  title: 'Ticket: review the revert PR, then fix it',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**PR #318 · "Revert a change from the history tab"** is assigned to you for review. The starter is the PR branch: everything above the marker comment is on main and works; \`revertEntry\` is new.

The team's rules for history (they are in the review checklist):

1. **The log is append-only.** A revert is a new change. It writes its own entry (\`from\` the current value, \`to\` the value being restored, the reverting \`actor\` and \`at\`) and adds \`revertOf: <id of the reverted entry>\`. No existing entry is edited or removed.
2. **Only revert what is still there.** If the field no longer holds \`entry.to\` (someone changed it again), respond \`{ ok: false, reason: 'changed-since', current: <the current value> }\` and change nothing.
3. **Records are replaced, never modified in place.** Other code holds references to records it read earlier. A revert stores a new object with the field restored and \`updatedAt\` set to \`at\`.
4. **Missing things are \`{ ok: false, reason: 'not-found' }\`**: an unknown entry id, or an entry whose record no longer exists. Nothing throws.

A successful revert returns \`{ ok: true, record }\` with the newly stored record.

**Your task:** review \`revertEntry\` against the four rules, then fix every violation you find. The code on main must keep working: \`asOf\` has to give the right answer before and after a revert.`,
  starter: HISTORY_BASE,
  solution: HISTORY_SOLUTION,
  tests: [
    t('existing: saves write one entry per changed field', `${has('saveWithHistory')} ${HISTORY_PRE} const written = save({ name: 'Ana', email: 'ana@new.example', phone: '555' }, 'li', 1); assert.deepStrictEqual(written.map((e) => [e.id, e.field, e.from, e.to]), [[1, 'email', 'ana@old.example', 'ana@new.example'], [2, 'phone', null, '555']]); assert.equal(store.get(1).updatedAt, T(1)); assert.deepStrictEqual(save({ name: 'Ana' }, 'li', 2), []); assert.equal(store.get(1).updatedAt, T(1)); assert.equal(mod.saveWithHistory(store, log, 9, { name: 'x' }, { actor: 'li', at: T(2) }), null);`),
    t('existing: historyFor is newest first and asOf rewinds', `${has('asOf')} ${HISTORY_PRE} save({ email: 'a@1.example' }, 'li', 1); save({ email: 'a@2.example', phone: '555' }, 'bo', 3); assert.deepStrictEqual(mod.historyFor(log, 1).map((e) => e.id), [3, 2, 1]); assert.deepStrictEqual(mod.asOf(store, log, 1, T(2)), { id: 1, name: 'Ana', email: 'a@1.example', phone: null }); assert.deepStrictEqual(mod.asOf(store, log, 1, '2026-01-15T00:00:00Z'), { id: 1, name: 'Ana', email: 'ana@old.example', phone: null }); assert.equal(mod.asOf(store, log, 9, T(2)), null); assert.equal(mod.asOf(store, log, 1, T(1)).email, 'a@1.example', 'an entry written exactly at the given time is part of that state'); save({ name: 'Bo' }, 'cy', 4); const other = mod.saveWithHistory(new Map([[2, { id: 2, name: 'Z' }]]), log, 2, { name: 'Y' }, { actor: 'cy', at: T(5) }); const before = JSON.stringify(log.entries); assert.deepStrictEqual(mod.historyFor(log, 1).map((e) => e.id), [4, 3, 2, 1]); assert.equal(JSON.stringify(log.entries), before, 'historyFor must not modify the log'); assert.equal(other.length, 1);`),
    t('rule 1: a revert appends its own entry and keeps the original', `${has('revertEntry')} ${HISTORY_PRE} save({ email: 'a@1.example' }, 'li', 1); const res = mod.revertEntry(store, log, 1, { actor: 'bo', at: T(2) }); assert.equal(res.ok, true); assert.equal(log.entries.length, 2, 'the log should have the original entry and the revert'); assert.deepStrictEqual(log.entries[0], { id: 1, recordId: 1, field: 'email', from: 'ana@old.example', to: 'a@1.example', actor: 'li', at: T(1) }); assert.deepStrictEqual(log.entries[1], { id: 2, recordId: 1, field: 'email', from: 'a@1.example', to: 'ana@old.example', actor: 'bo', at: T(2), revertOf: 1 }); assert.equal(store.get(1).email, 'ana@old.example');`),
    t('rule 1: asOf is still right after a revert', `${has('revertEntry')} ${HISTORY_PRE} save({ email: 'a@1.example' }, 'li', 1); mod.revertEntry(store, log, 1, { actor: 'bo', at: T(3) }); assert.equal(mod.asOf(store, log, 1, T(2)).email, 'a@1.example'); assert.equal(mod.asOf(store, log, 1, T(4)).email, 'ana@old.example'); assert.equal(mod.asOf(store, log, 1, '2026-01-15T00:00:00Z').email, 'ana@old.example');`),
    t('rule 2: a field that changed again is not reverted', `${has('revertEntry')} ${HISTORY_PRE} save({ email: 'a@1.example' }, 'li', 1); save({ email: 'a@2.example' }, 'cy', 2); const before = snapshot(); const res = mod.revertEntry(store, log, 1, { actor: 'bo', at: T(3) }); assert.deepStrictEqual(res, { ok: false, reason: 'changed-since', current: 'a@2.example' }); assert.equal(snapshot(), before, 'a refused revert must not change the store or the log');`),
    t('rule 3: the stored record is replaced, not modified', `${has('revertEntry')} ${HISTORY_PRE} save({ phone: '555' }, 'li', 1); const held = store.get(1); const res = mod.revertEntry(store, log, 1, { actor: 'bo', at: T(2) }); assert.equal(res.ok, true); assert.equal(held.phone, '555', 'a record someone read earlier must not change under them'); assert.equal(held.updatedAt, T(1)); assert.notEqual(store.get(1), held); assert.equal(res.record, store.get(1)); assert.deepStrictEqual(res.record, { id: 1, name: 'Ana', email: 'ana@old.example', phone: null, updatedAt: T(2) });`),
    t('rule 4: unknown entries and deleted records are not-found', `${has('revertEntry')} ${HISTORY_PRE} save({ phone: '555' }, 'li', 1); assert.deepStrictEqual(mod.revertEntry(store, log, 42, { actor: 'bo', at: T(2) }), { ok: false, reason: 'not-found' }); store.delete(1); let res; assert.doesNotThrow(() => { res = mod.revertEntry(store, log, 1, { actor: 'bo', at: T(2) }); }); assert.deepStrictEqual(res, { ok: false, reason: 'not-found' }); assert.equal(log.entries.length, 1);`),
    t('a revert can itself be reverted', `${has('revertEntry')} ${HISTORY_PRE} save({ email: 'a@1.example' }, 'li', 1); mod.revertEntry(store, log, 1, { actor: 'bo', at: T(2) }); const res = mod.revertEntry(store, log, 2, { actor: 'li', at: T(3) }); assert.equal(res.ok, true); assert.equal(store.get(1).email, 'a@1.example'); assert.equal(log.entries.length, 3); assert.equal(log.entries[2].revertOf, 2); const stale = mod.revertEntry(store, log, 2, { actor: 'li', at: T(4) }); assert.equal(stale.ok, false); assert.equal(stale.reason, 'changed-since');`),
  ],
  hints: [
    'Take the rules one at a time and read `revertEntry` for each. Three statements in it break a rule directly (look at what happens to the log and to `record`), one check is missing altogether, and one lookup can return `undefined` without the code noticing.',
    'The file already has what you need: `append` writes a log entry, `valueOf` and `equal` read and compare values, and `saveWithHistory` shows how a record is replaced with a spread copy. Do the checks first (entry, record, current value against `entry.to`) and write only after all of them pass.',
    'Shape of the fixed tail: `if (!equal(current, entry.to)) return { ok: false, reason: \'changed-since\', current };` then `append(log, { …, from: current, to: entry.from, actor, at, revertOf: entry.id })`, then `store.set(entry.recordId, { ...record, [entry.field]: entry.from, updatedAt: at })`.',
  ],
  explanation: 'The PR broke all four rules. It removed the reverted entry from the log, so `asOf` could no longer rewind past it and the history lost the fact that the change ever happened. It never compared the current value with `entry.to`, so it could overwrite a later edit. It assigned to the stored record in place, changing objects that other code had already read. And it used the record without checking that it still exists. The fix checks first, appends a new entry with `revertOf`, and stores a spread copy. The most common partial fix adds the changed-since check and stops there: the log is still shortened by `splice`, which only shows up when someone opens an as-of view.',
  skills: ['consistency', 'immutability'],
});
