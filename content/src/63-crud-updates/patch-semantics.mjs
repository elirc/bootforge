import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, writtenEx, retrieve, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, RES, RES_NOTE } from '../_crud.mjs';
import { ticketAddPriority } from './_tickets.mjs';
import houseConventions, { HOUSE_LINK } from './conventions.mjs';

const { t, ref, S, has } = crudHelpers('crud-updates');
const M = 'patch-semantics';

// A small field schema shared by several drills (embedded in prompts and tests).
const SCHEMA_OBJ = { title: { type: 'string', required: true }, notes: { type: 'string' }, dueDate: { type: 'string' }, estimate: { type: 'number' }, done: { type: 'boolean' }, id: { type: 'number', readOnly: true }, createdAt: { type: 'string', readOnly: true } };
const SCHEMA = JSON.stringify(SCHEMA_OBJ);
const SCHEMA_DOC = `\`\`\`js
const schema = {
  title:     { type: 'string', required: true },
  notes:     { type: 'string' },
  dueDate:   { type: 'string' },
  estimate:  { type: 'number' },
  done:      { type: 'boolean' },
  id:        { type: 'number', readOnly: true },
  createdAt: { type: 'string', readOnly: true },
};
\`\`\``;

// ---------- Lesson 1: absent, null, and a value ----------

const absentNull = lesson('absent-null-value', 'Absent, null, and a Value', `
## Retrieve first: a missing key is not undefined

*JavaScript Arrays & Objects* separated "the key is missing" from "the key holds \`undefined\`" and tested it with \`Object.hasOwn\` ([Object Basics](/lesson/arrays-objects/objects/object-basics)). A PATCH body turns that distinction into a contract.

## Three states, not two

Every field in an update body is in one of three states, and a correct update path treats them differently:

| in the body | meaning | what the server does |
|---|---|---|
| key **absent** | "I am not talking about this field" | keep the stored value |
| key present, value \`null\` | "clear this field" | set the column to \`NULL\` (if the field may be empty) |
| key present, a value | "set this field" | validate it, then store it |

That table is the whole contract of a **PATCH** (a partial update). A **PUT** is different: the body is the *complete* new representation, so a field missing from a PUT body is reset to its default. Server-owned fields (\`id\`, \`createdAt\`, \`version\`) never come from the client in either case.

### Worked example: reading intent

\`\`\`js
const body = JSON.parse('{"dueDate": null, "estimate": 0}');

'dueDate' in body;      // true  -> present
body.dueDate === null;  // true  -> clear it
'notes' in body;        // false -> absent, keep it
body.estimate;          // 0     -> a real value: set it to 0
\`\`\`

Line by line: \`in\` (or \`Object.hasOwn\`) answers "is the key present?". That is a different question from "is the value truthy?". \`estimate: 0\` is a legitimate value, and an \`if (body.estimate)\` check would silently drop it. \`dueDate: null\` is a request to clear, and an \`if (body.dueDate)\` check would silently ignore that too.

### Validating a patch

A patch validator checks only the keys that are present:

- unknown keys → reject (\`unknown field\`), so typos like \`titel\` fail loudly instead of doing nothing;
- read-only keys → reject (\`read-only\`);
- \`null\` on a required field → reject (\`cannot be cleared\`);
- a value of the wrong type → reject (\`must be a string\`).

An empty patch (\`{}\`) is a client bug worth reporting: \`nothing to update\`. Each check is a small named rule, composed per field the way *Forms, Validation & UX* composes its validators; the PATCH twist is that only present keys run their rules.

The handler answers a failed validation with **422** \`validation_failed\` and every field error at once, and a missing task with 404 before it looks at the body. Both follow the ${HOUSE_LINK}.

### Common mistakes

- Testing truthiness (\`if (body.x)\`) instead of presence. You can then never set \`0\`, \`false\` or \`''\`, and you can never clear a field.
- Treating \`undefined\` and \`null\` as the same thing. JSON has no \`undefined\`: a key that is absent from the body is simply not there.
- Letting a PUT keep old values for fields the client left out. That is PATCH behaviour with a PUT label.
- Accepting \`id\` or \`createdAt\` from the body because "the client sent the same value anyway".
`, [
  retrieve('arrays-objects/objects/missing-vs-undefined', outputEx({
    slug: 'output-missing-vs-undefined',
    title: 'Missing or undefined?',
    prompt: 'What does this print?',
    code: code`
      const parsed = JSON.parse('{"notes": null}');
      const built = { notes: undefined };
      console.log(Object.hasOwn(parsed, 'notes'), Object.hasOwn(built, 'notes'), Object.hasOwn(parsed, 'title'));
      console.log(JSON.stringify(built), parsed.title === built.notes);
    `,
    hints: ['`hasOwn` asks about the key; `JSON.stringify` drops keys whose value is `undefined`.'],
    explanation: 'Both objects have the key `notes`, and `title` is missing. `JSON.stringify` drops `undefined` values, so a client that builds `{ notes: undefined }` actually sends `{}`: on the wire, "undefined" and "missing" are the same thing, and `null` is the only way to say "clear".',
    skills: ['data-transformation'],
  })),
  quiz({
    slug: 'quiz-null-means-clear',
    prompt: 'A task has `dueDate: "2026-12-01"`. The client sends `PATCH /tasks/7` with body `{"dueDate": null}`. What should the stored task look like afterwards?',
    options: [
      '`dueDate` is null and every other field is unchanged',
      '`dueDate` is still "2026-12-01", because null means "no change"',
      'Every omitted field is reset to its default',
      'The request is rejected: null is not a valid date',
    ],
    answer: 0,
    hints: ['In a PATCH body, a key that is present with `null` means something different from a missing key.'],
    explanation: 'Present-with-null is the client asking to clear the field. Absent keys are left alone, so nothing else changes. Rejecting it would only be right if `dueDate` were required.',
    skills: ['http-semantics'],
  }),
  quiz({
    slug: 'quiz-put-missing-field',
    prompt: 'A task has `notes: "call Ana"`. The client sends `PUT /tasks/7` with `{"title": "Ship", "done": false}`. Under PUT semantics, what happens to `notes`?',
    options: [
      'It is reset to its default (or, if notes were required, the request is rejected)',
      'It keeps "call Ana", because the body never mentions it',
      'It becomes the literal string "undefined", because the missing key is read as undefined and stored',
      'The server merges the stored and the new version',
    ],
    answer: 0,
    hints: ['PUT replaces the resource.'],
    explanation: 'PUT means "here is the whole resource". Anything the client left out goes back to its default, or, for a required field, the server rejects the incomplete representation with a 422 field error. What PUT never does is keep the old value. If clients want to change one field without restating the others, that is what PATCH is for.',
    skills: ['http-semantics'],
  }),
  outputEx({
    slug: 'output-presence',
    title: 'Present, null, or missing?',
    prompt: 'What does this print?',
    code: code`
      const body = JSON.parse('{"notes": null, "estimate": 0}');
      for (const key of ['notes', 'estimate', 'title']) {
        const present = Object.hasOwn(body, key);
        console.log(key, present, present ? body[key] : '-', Boolean(body[key]));
      }
    `,
    hints: ['`Object.hasOwn` asks about the key, `Boolean` asks about the value.'],
    explanation: '`notes` is present with null, `estimate` is present with 0, and `title` is absent. The last column shows why truthiness is the wrong test: all three are falsy, yet they mean three different things.',
  }),
  flashcard({
    slug: 'card-truthy-check',
    front: 'Why is `if (body.estimate) record.estimate = body.estimate` wrong in a PATCH handler?',
    back: 'It tests the value, not the key. The client can never set `0` (or `false`, or `""`), and can never clear the field with `null`. Test presence with `Object.hasOwn(body, "estimate")`.',
    explanation: 'Truthiness folds three different intents (absent, clear, falsy value) into one branch. Presence checks keep them apart.',
  }),
  fnEx({
    slug: 'field-intent',
    tier: 'core',
    title: 'Read the intent for one field',
    prompt: 'Export `fieldIntent(body, field)`. Return `"keep"` when `field` is not an own key of `body`, `"clear"` when it is present with value `null`, and `"set"` when it is present with any other value (including `0`, `false` and `""`).',
    fn: 'fieldIntent',
    starter: S('fieldIntent(body, field)'),
    solution: "export function fieldIntent(body, field) {\n  if (!Object.hasOwn(body, field)) return 'keep';\n  return body[field] === null ? 'clear' : 'set';\n}",
    cases: [
      { args: [{ title: 'x' }, 'title'], expect: 'set' },
      { args: [{ title: 'x' }, 'notes'], expect: 'keep' },
      { args: [{ notes: null }, 'notes'], expect: 'clear' },
      { args: [{ estimate: 0 }, 'estimate'], expect: 'set' },
      { args: [{ done: false }, 'done'], expect: 'set' },
      { args: [{ notes: '' }, 'notes'], expect: 'set' },
      { args: [{}, 'toString'], expect: 'keep' },
    ],
    hints: ['Check presence first, then null.', '`Object.hasOwn` ignores inherited keys such as `toString`.'],
    explanation: 'Presence decides keep vs change; only then does the value decide clear vs set. `Object.hasOwn` (unlike `in`) ignores prototype keys, so a body can never "contain" `toString` by accident.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'validate-patch',
    title: 'Validate a PATCH body',
    prompt: `Export \`validatePatch(body, schema)\`. Each schema entry has a \`type\` (\`'string' | 'number' | 'boolean'\`) and may be \`required\` or \`readOnly\`.

- \`body\` must be a plain object with at least one key, otherwise return \`{ ok: false, errors: { body: 'nothing to update' } }\` (arrays and \`null\` count as invalid).
- For each key in the body, in order: unknown → \`'unknown field'\`; read-only → \`'read-only'\`; \`null\` on a required field → \`'cannot be cleared'\`; \`null\` on an optional field is fine; otherwise \`typeof value\` must equal the type → else \`'must be a <type>'\`. For numbers, \`NaN\`-like strings are just wrong types.
- Any errors → \`{ ok: false, errors }\` (one message per field). No errors → \`{ ok: true, value: body }\`.

Tests use this schema:

${SCHEMA_DOC}`,
    fn: 'validatePatch',
    starter: S('validatePatch(body, schema)'),
    solution: `export function validatePatch(body, schema) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length === 0) {
    return { ok: false, errors: { body: 'nothing to update' } };
  }
  const errors = {};
  for (const [key, value] of Object.entries(body)) {
    const rule = Object.hasOwn(schema, key) ? schema[key] : null;
    if (!rule) errors[key] = 'unknown field';
    else if (rule.readOnly) errors[key] = 'read-only';
    else if (value === null) { if (rule.required) errors[key] = 'cannot be cleared'; }
    else if (typeof value !== rule.type) errors[key] = 'must be a ' + rule.type;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: body };
}`,
    cases: [
      { args: [{ title: 'Ship it' }, 'SCHEMA'], expect: { ok: true, value: { title: 'Ship it' } } },
      { args: [{ notes: null, estimate: 0, done: false }, 'SCHEMA'], expect: { ok: true, value: { notes: null, estimate: 0, done: false } } },
      { args: [{ title: null }, 'SCHEMA'], expect: { ok: false, errors: { title: 'cannot be cleared' } } },
      { args: [{ titel: 'typo' }, 'SCHEMA'], expect: { ok: false, errors: { titel: 'unknown field' } } },
      { args: [{ id: 9, createdAt: 'x' }, 'SCHEMA'], expect: { ok: false, errors: { id: 'read-only', createdAt: 'read-only' } } },
      { args: [{ estimate: '3' }, 'SCHEMA'], expect: { ok: false, errors: { estimate: 'must be a number' } } },
      { args: [{}, 'SCHEMA'], expect: { ok: false, errors: { body: 'nothing to update' } } },
      { args: [[1], 'SCHEMA'], expect: { ok: false, errors: { body: 'nothing to update' } } },
      { args: [null, 'SCHEMA'], expect: { ok: false, errors: { body: 'nothing to update' } } },
      { args: [{ constructor: 'x' }, 'SCHEMA'], expect: { ok: false, errors: { constructor: 'unknown field' } } },
    ].map((c) => ({ ...c, args: [c.args[0], SCHEMA_OBJ] })),
    hints: ['Reject a non-object or empty body before looking at fields.', 'Check the rules in the order the prompt lists them, and only for keys that are present.', 'Look the rule up with `Object.hasOwn(schema, key)` so `constructor` is not mistaken for a schema entry.'],
    explanation: 'The validator only judges keys the client actually sent, which is what makes it a PATCH validator. `null` is legal exactly when the field is optional. Checking `Object.hasOwn` on the schema stops prototype keys like `constructor` from looking like real fields.',
    skills: ['crud-validation'],
    reviewOf: ref(M, 'absent-null-value', 'patch-handler'),
  }),
  retrieve('forms-ux/validation/compose-rules', outputEx({
    slug: 'output-composed-patch-rules',
    title: 'Composed rules, present keys only',
    prompt: 'The patch validator below is built from small named rules, as in *Forms, Validation & UX*. What does it print?',
    code: code`
      const required = (v) => (v === null ? 'cannot be cleared' : null);
      const isString = (v) => (typeof v === 'string' ? null : 'must be a string');
      const maxLength = (n) => (v) => (v.length > n ? 'must be at most ' + n + ' characters' : null);
      const nullable = (rule) => (v) => (v === null ? null : rule(v));
      const compose = (...rules) => (v) => { for (const rule of rules) { const e = rule(v); if (e) return e; } return null; };
      const RULES = { title: compose(required, isString, maxLength(5)), notes: nullable(isString) };
      function validatePatch(body) {
        const errors = {};
        for (const [key, value] of Object.entries(body)) {
          const error = Object.hasOwn(RULES, key) ? RULES[key](value) : 'unknown field';
          if (error) errors[key] = error;
        }
        return errors;
      }
      console.log(JSON.stringify(validatePatch({ title: 'Ship it' })));
      console.log(JSON.stringify(validatePatch({ notes: null, titel: 'x' })));
      console.log(JSON.stringify(validatePatch({ title: null, notes: 4 })));
    `,
    hints: ['`compose` stops at the first rule that returns a message.', '`nullable` lets `null` through before the type rule runs.'],
    explanation: 'Each field is a list of small rules run in order, stopping at the first message, so `title: null` reports "cannot be cleared" rather than a type error. The loop walks the body, not the rules, which is what makes it a PATCH validator: absent fields never run their rules, and a misspelled key is reported as unknown.',
    skills: ['crud-validation'],
  })),
  codeEx({
    slug: 'apply-field-patch',
    title: 'Apply a flat patch without mutating',
    prompt: 'Export `applyFieldPatch(record, patch)`. Return a NEW object: every key of `patch` overwrites the record (a `null` value stores `null`, it does not delete the key), every other key keeps its stored value. Do not modify `record` or `patch`.',
    starter: S('applyFieldPatch(record, patch)'),
    solution: 'export function applyFieldPatch(record, patch) {\n  return { ...record, ...patch };\n}',
    tests: [
      t('set, clear, keep', `${has('applyFieldPatch')} const r = { id: 1, title: 'A', notes: 'n', estimate: 3 }; assert.deepStrictEqual(mod.applyFieldPatch(r, { notes: null, estimate: 0 }), { id: 1, title: 'A', notes: null, estimate: 0 });`),
      t('does not mutate (inputs frozen)', `${has('applyFieldPatch')} const r = Object.freeze({ id: 1, title: 'A' }); const p = Object.freeze({ title: 'B' }); const out = mod.applyFieldPatch(r, p); assert.notEqual(out, r); assert.deepStrictEqual(r, { id: 1, title: 'A' }); assert.deepStrictEqual(p, { title: 'B' });`),
      t('null keeps the key', `${has('applyFieldPatch')} const out = mod.applyFieldPatch({ dueDate: '2026-01-01' }, { dueDate: null }); assert.ok(Object.hasOwn(out, 'dueDate')); assert.equal(out.dueDate, null);`),
    ],
    hints: ['Object spread copies keys left to right; later keys win.', 'Build one new object literal with two spreads. Do not `delete` anything: a `null` in the patch is a value to store.', 'Shape: `return { ...first, ...second };` where the object whose keys should win comes second.'],
    explanation: 'Spread order does exactly what a validated flat patch needs: the patch overwrites, everything else is copied. Keeping `null` as a stored value (instead of deleting the key) matches how a SQL column is cleared with `SET col = NULL`.',
    skills: ['immutability'],
  }),
  pureFnEx({
    slug: 'put-to-record',
    title: 'PUT replaces, server fields survive',
    prompt: `Export \`putToRecord(existing, body, defaults)\`. Build the stored record for a PUT:

- start from \`defaults\` (client-editable fields and their default values),
- for every key of \`defaults\` that is an own key of \`body\`, take the body value,
- ignore body keys that are not in \`defaults\`,
- finally copy the server-owned fields \`id\`, \`createdAt\` and \`version\` from \`existing\` (they always win).

Return a new object whose keys are the defaults keys followed by \`id\`, \`createdAt\`, \`version\`. Do not modify the inputs (the tests freeze them).`,
    fn: 'putToRecord',
    starter: S('putToRecord(existing, body, defaults)'),
    solution: `export function putToRecord(existing, body, defaults) {
  const out = {};
  for (const key of Object.keys(defaults)) out[key] = Object.hasOwn(body, key) ? body[key] : defaults[key];
  out.id = existing.id;
  out.createdAt = existing.createdAt;
  out.version = existing.version;
  return out;
}`,
    cases: [
      { args: [{ id: 7, createdAt: 'c', version: 3, title: 'Old', notes: 'call Ana', done: true }, { title: 'Ship', done: false }, { title: '', notes: '', done: false }],
        expect: { title: 'Ship', notes: '', done: false, id: 7, createdAt: 'c', version: 3 } },
      { args: [{ id: 2, createdAt: 'x', version: 1, title: 'T', notes: '', done: false }, { title: 'T', notes: 'n', done: true, id: 99, version: 50, role: 'admin' }, { title: '', notes: '', done: false }],
        expect: { title: 'T', notes: 'n', done: true, id: 2, createdAt: 'x', version: 1 } },
      { args: [{ id: 3, createdAt: 'y', version: 2 }, {}, { title: 'Untitled', done: false }],
        expect: { title: 'Untitled', done: false, id: 3, createdAt: 'y', version: 2 } },
    ],
    hints: ['Loop over the defaults, not over the body; that is what drops unknown keys.', 'Copy the three server fields last so nothing in the body can override them.'],
    explanation: 'Iterating the defaults gives replace semantics (missing → default) and an allowlist (unknown keys never get in) in one loop. Copying server-owned fields last makes it impossible for a body to change `id` or `version`, even if it tries.',
    skills: ['crud-validation', 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-truthy-patch',
    title: 'Estimates cannot be reset to zero',
    prompt: 'Users report that setting a task\'s estimate to 0 does nothing, and clearing the due date (sending `null`) is ignored. Click the line that causes both bugs.',
    code: code`
      function applyTaskPatch(task, body) {
        const next = { ...task };
        for (const key of ['title', 'dueDate', 'estimate']) {
          if (body[key]) next[key] = body[key];
        }
        next.updatedAt = Date.now();
        return next;
      }
    `,
    bugLines: [4],
    hints: ['Which values of `body[key]` skip the assignment?'],
    explanation: 'Line 4 tests truthiness, so `0` and `null` both skip the assignment. The fix is a presence check: `if (Object.hasOwn(body, key)) next[key] = body[key];` (after validation has decided `null` is allowed).',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-intents',
    title: 'Body → effect on `notes`',
    prompt: 'The stored task has `notes: "call Ana"`. Match each request to what happens to `notes`.',
    pairs: [
      ['`PATCH` with `{"title": "Ship"}`', 'stays "call Ana"'],
      ['`PATCH` with `{"notes": null}`', 'becomes null'],
      ['`PATCH` with `{"notes": ""}`', 'becomes an empty string'],
      ['`PUT` with `{"title": "Ship"}`', 'reset to the default'],
      ['`PATCH` with `{"note": "x"}`', 'rejected: unknown field'],
    ],
    hints: ['Absent, null, value; then remember PUT replaces.'],
    explanation: 'PATCH keeps absent fields, clears on null and sets on a value, empty strings included. PUT resets whatever it omits. An unknown key is rejected rather than ignored so the typo surfaces.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'patch-handler',
    title: 'Challenge: a complete PATCH handler',
    difficulty: 3,
    prompt: `Export \`makeTaskPatch({ repo, schema, validate })\`. It returns a handler for \`PATCH /tasks/:id\`:

1. \`repo.get(Number(req.params.id))\` returns the task or \`null\` → missing: \`404\` \`{ error: { code: 'not_found' } }\`.
2. \`validate(req.body, schema)\` returns \`{ ok, value }\` or \`{ ok: false, errors }\` → invalid: \`422\` \`{ error: { code: 'validation_failed', fields: errors } }\` (the house status for field errors).
3. If every key in the patch already has exactly that value on the task (\`===\`), it is a **no-op**: respond \`200\` with the stored task and do NOT call \`repo.update\`.
4. Otherwise \`const saved = repo.update(id, value)\` and respond \`200\` with \`saved\`.

Look up the task before validating, so a missing task is always a 404. (*Project: Task Tracker API* validates first, which saves a database read for bad bodies. Both orders are defensible. Pick one per API and keep it consistent, because clients and tests depend on which error wins.)

${RES_NOTE}

*(The fake \`repo\` records calls in \`repo.calls\`; \`update(id, patch)\` merges and returns the new task.)*`,
    starter: S('makeTaskPatch({ repo, schema, validate })'),
    solution: `export function makeTaskPatch({ repo, schema, validate }) {
  return (req, res) => {
    const id = Number(req.params.id);
    const task = repo.get(id);
    if (!task) return res.status(404).json({ error: { code: 'not_found' } });
    const result = validate(req.body, schema);
    if (!result.ok) return res.status(422).json({ error: { code: 'validation_failed', fields: result.errors } });
    const noop = Object.entries(result.value).every(([key, value]) => task[key] === value);
    if (noop) return res.status(200).json(task);
    const saved = repo.update(id, result.value);
    return res.status(200).json(saved);
  };
}`,
    tests: (() => {
      const PRE = `${RES} const schema = ${SCHEMA}; const validate = (b, s) => { if (!b || typeof b !== 'object' || !Object.keys(b).length) return { ok: false, errors: { body: 'nothing to update' } }; const errors = {}; for (const [k, v] of Object.entries(b)) { const r = s[k]; if (!r) errors[k] = 'unknown field'; else if (r.readOnly) errors[k] = 'read-only'; else if (v === null) { if (r.required) errors[k] = 'cannot be cleared'; } else if (typeof v !== r.type) errors[k] = 'must be a ' + r.type; } return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: b }; }; const rows = new Map([[7, { id: 7, title: 'Ship', notes: 'call Ana', estimate: 3, done: false }]]); const repo = { calls: [], get(id) { this.calls.push(['get', id]); return rows.has(id) ? { ...rows.get(id) } : null; }, update(id, p) { this.calls.push(['update', id, p]); const next = { ...rows.get(id), ...p }; rows.set(id, next); return { ...next }; } }; const run = async (id, body) => { const res = mkRes(); await mod.makeTaskPatch({ repo, schema, validate })({ method: 'PATCH', params: { id: String(id) }, body }, res); return res; };`;
      return [
        t('updates and returns the saved task', `${has('makeTaskPatch')} ${PRE} const res = await run(7, { notes: null, estimate: 0 }); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { id: 7, title: 'Ship', notes: null, estimate: 0, done: false }); assert.deepStrictEqual(repo.calls.at(-1), ['update', 7, { notes: null, estimate: 0 }]);`),
        t('404 before validation', `${has('makeTaskPatch')} ${PRE} const res = await run(99, { titel: 'x' }); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'not_found' } }); assert.ok(!repo.calls.some((c) => c[0] === 'update'));`),
        t('422 with field errors, no write', `${has('makeTaskPatch')} ${PRE} const res = await run(7, { title: null, id: 1 }); assert.equal(res.statusCode, 422); assert.deepStrictEqual(res.body, { error: { code: 'validation_failed', fields: { title: 'cannot be cleared', id: 'read-only' } } }); assert.ok(!repo.calls.some((c) => c[0] === 'update'));`),
        t('no-op patch skips the write', `${has('makeTaskPatch')} ${PRE} const res = await run(7, { title: 'Ship', done: false }); assert.equal(res.statusCode, 200); assert.equal(res.body.notes, 'call Ana'); assert.ok(!repo.calls.some((c) => c[0] === 'update'), 'a no-op must not call repo.update');`),
        t('a falsy change is not a no-op', `${has('makeTaskPatch')} ${PRE} const res = await run(7, { done: false, estimate: 0 }); assert.equal(res.body.estimate, 0); assert.ok(repo.calls.some((c) => c[0] === 'update'));`),
      ];
    })(),
    hints: ['Order: load → validate → no-op check → write.', 'A no-op means every patched key already holds that exact value.', 'Return after each response so the handler never answers twice.'],
    explanation: 'Loading first gives missing records a stable 404 regardless of the body. Validation guards the write. The no-op check saves a write, an `updatedAt` bump and an audit row when nothing changes, which matters once history and webhooks hang off the update path.',
    skills: ['http-semantics', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-patch-vs-put',
    title: 'Choosing PATCH or PUT for a settings form',
    prompt: 'A settings page has 12 fields. Two admins may edit different fields at the same time. Follow the reasoning.',
    steps: [
      { text: 'Option A: the form sends `PUT /settings` with all 12 fields. Admin 1 edits `timezone`; at the same moment admin 2 edits `logoUrl`. Each browser loaded the page before the other saved.',
        question: 'Admin 2 saves second. What happens to admin 1\'s timezone change?',
        options: ['It is overwritten with the stale value admin 2\'s browser loaded', 'It survives, because PUT merges', 'The server notices the conflict and rejects admin 2\'s save automatically'], answer: 0 },
      { text: 'PUT sends the *whole* stale representation, so admin 2 silently writes the old `timezone` back. This is a **lost update on an untouched field**. Option B: send `PATCH` with only the changed fields.',
        question: 'With PATCH, what does admin 2\'s request body contain?',
        options: ['Only `logoUrl`', 'All 12 fields', 'Only the fields admin 1 changed'], answer: 0 },
      { text: 'Admin 2 sends `{"logoUrl": "..."}`, which never mentions timezone, so both edits survive. Edits to the *same* field still race, and the version checks from *System Design for CRUD Apps* handle those. Minimal patches remove the much more common case where users edit different fields.' },
    ],
    hints: ['Think about what each request body contains.'],
    explanation: 'PATCH with only changed fields shrinks the conflict surface from "the whole record" to "the fields this user actually touched". Same-field races need optimistic concurrency on top.',
    skills: ['http-semantics', 'consistency'],
  }),
  ticketAddPriority,
  writtenEx({
    slug: 'explain-three-states',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: absent, null and a value',
    prompt: 'In 2–3 sentences, explain what a PATCH handler does with an absent key, a key set to `null`, and a key set to a value such as `0`, and why it tests presence instead of truthiness.',
    solution: 'An absent key keeps the stored value, null clears the field (or is rejected when the field is required), and any other value, 0 and false included, is validated and set. The handler tests presence with Object.hasOwn, because a truthiness check silently drops 0, false and empty strings and ignores clears.',
    rubric: [
      { id: 'three-states', label: 'Absent keeps, null clears (or is rejected for a required field), a value is validated and set.' },
      { id: 'presence-why', label: 'Why presence: a truthiness test drops real values (0, false, "") and ignores null clears.' },
    ],
    hints: ['One sentence for the three states, one for the test.'],
    explanation: 'The three states are the whole PATCH contract; mixing any two of them is the root of every bug in this lesson.',
    skills: ['http-semantics'],
  }),
]);

// ---------- Lesson 2: minimal patches ----------

const minimalPatches = lesson('minimal-patches', 'Sending Minimal Patches', `
## Retrieve first: the form validates before it builds anything

*Forms, Validation & UX* put the browser's constraint validation (\`required\`, \`maxlength\`, \`type\`) first and the server's field errors second ([Native Validation](/lesson/forms-ux/validation/native-validation)). This lesson starts after a form passes those checks: what goes into the request body.

## The client builds the patch

The server side of PATCH is only half the story. The **edit form** decides what goes into the body, and the best body contains exactly the fields the user changed:

- untouched fields are never sent, so they cannot overwrite someone else's concurrent edit;
- a no-op save (the user opened the form and pressed Save) sends nothing at all;
- the audit log and webhooks only see real changes.

Building that body is a **diff** between the values the form was loaded with (\`original\`) and the values it holds now (\`edited\`).

### Worked example: a flat diff

\`\`\`js
const original = { title: 'Ship', notes: 'call Ana', tags: ['ops'] };
const edited   = { title: 'Ship', notes: '',         tags: ['ops'] };

function diffPatch(original, edited) {
  const patch = {};
  for (const key of new Set([...Object.keys(original), ...Object.keys(edited)])) {
    if (!Object.hasOwn(edited, key)) { patch[key] = null; continue; }   // removed → clear
    if (JSON.stringify(original[key]) !== JSON.stringify(edited[key])) patch[key] = edited[key];
  }
  return patch;
}

diffPatch(original, edited); // { notes: '' }
\`\`\`

Line by line: the key set is the union of both objects, so a key that disappeared is noticed. A removed key becomes \`null\` ("clear it"). Values are compared by their JSON text, so two equal arrays (\`['ops']\` and \`['ops']\`) are *not* reported as a change. With \`!==\` every array would look changed, because they are different objects.

### Normalising before the diff

Form inputs hand you strings. Before diffing, normalise them the way the server will store them: trim whitespace, and turn an empty optional field into \`null\`. Otherwise \`"call Ana "\` vs \`"call Ana"\` produces a pointless change.

### Nested objects: JSON Merge Patch

For nested objects (an \`address\` inside a customer) the standard body format is **JSON Merge Patch** (RFC 7396): the patch mirrors the document's shape, nested objects merge recursively, \`null\` deletes a member, and arrays are replaced whole. *Web Concepts Interview Drill* has you implement the server-side apply step; this lesson builds the patch on the client.

### Common mistakes

- Comparing arrays or objects with \`!==\` (always "changed").
- Sending the whole form "to be safe". That recreates PUT's lost-update problem.
- Forgetting removed keys, so a field the user emptied keeps its old value.
- Diffing raw input strings instead of normalised values.
`, [
  retrieve('forms-ux/validation/native-validation-first', quiz({
    slug: 'retrieve-native-first',
    title: 'Which layer catches it first?',
    prompt: 'The edit form\'s title input has `required` and `maxlength="120"`. The user empties it and presses Save. What should happen first?',
    options: [
      'The browser blocks the submit and shows the required message',
      'The form sends `{ "title": "" }` and waits for the server\'s 422',
      'The form drops `title` from the patch so nothing is changed',
      'The form sends `{ "title": null }` to clear the stored title',
    ],
    answer: 0,
    hints: ['Constraint validation runs before any submit handler builds a request.'],
    explanation: 'Native constraint validation is the cheap first layer: the submit never fires, so no request is built. The server still validates every patch and answers 422 for anything that gets through, because any client can skip the browser. Dropping or nulling the field would hide the user\'s mistake.',
    skills: ['forms'],
  })),
  quiz({
    slug: 'quiz-why-minimal',
    prompt: 'Why should an edit form send only the fields the user changed, instead of every field in the form?',
    options: [
      'Untouched fields in the body can overwrite a concurrent edit made by someone else',
      'Most servers reject request bodies above a few hundred bytes, so large forms fail to save at all',
      'Browsers cannot serialise a form with more than ten inputs into a single JSON request body',
      'The HTTP specification requires a PATCH body to contain exactly one key',
    ],
    answer: 0,
    hints: ['Picture two people editing different fields of the same record.'],
    explanation: 'Every field you send is a field you overwrite. Sending stale copies of untouched fields silently reverts other people\'s work; a minimal patch only claims what this user changed.',
    skills: ['consistency'],
  }),
  outputEx({
    slug: 'output-merge-patch',
    title: 'Predict a merge patch',
    prompt: 'This is a simplified copy of the JSON Merge Patch apply step (owned by *Web Concepts Interview Drill*). What does the program print?',
    code: code`
      function mergePatch(target, patch) {
        if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return patch;
        const out = target && typeof target === 'object' && !Array.isArray(target) ? { ...target } : {};
        for (const [key, value] of Object.entries(patch)) {
          if (value === null) delete out[key];
          else out[key] = mergePatch(out[key], value);
        }
        return out;
      }
      const customer = { name: 'Ana', address: { city: 'Lima', zip: '15001' }, tags: ['vip', 'beta'] };
      const next = mergePatch(customer, { address: { zip: null, street: 'Av. Sol' }, tags: ['vip'] });
      console.log(JSON.stringify(next));
      console.log(JSON.stringify(customer.address));
    `,
    hints: ['Nested objects merge; null deletes; arrays replace.', 'Does the function copy before deleting?'],
    explanation: '`zip` is deleted and `street` added inside the merged address, while `city` survives. `tags` is replaced by the one-element array, because merge patch never merges arrays. The original customer is untouched because each level is copied before it is modified.',
    skills: ['immutability'],
  }),
  pureFnEx({
    slug: 'normalize-form',
    title: 'Normalise form values',
    prompt: 'Export `normalizeFormValues(values, optional)`. Return a new object: every string is trimmed; a string that is empty after trimming becomes `null` when its key is listed in the `optional` array, and stays `""` otherwise. Non-string values are copied unchanged. Do not modify the inputs (the tests freeze them).',
    fn: 'normalizeFormValues',
    starter: S('normalizeFormValues(values, optional)'),
    solution: `export function normalizeFormValues(values, optional) {
  const out = {};
  for (const [key, value] of Object.entries(values)) {
    if (typeof value !== 'string') { out[key] = value; continue; }
    const trimmed = value.trim();
    out[key] = trimmed === '' && optional.includes(key) ? null : trimmed;
  }
  return out;
}`,
    cases: [
      { args: [{ title: '  Ship ', notes: '   ' }, ['notes']], expect: { title: 'Ship', notes: null } },
      { args: [{ title: '   ', notes: 'x' }, ['notes']], expect: { title: '', notes: 'x' } },
      { args: [{ estimate: 0, done: false, tags: ['a'] }, []], expect: { estimate: 0, done: false, tags: ['a'] } },
      { args: [{ email: ' ana@example.com\n' }, ['email']], expect: { email: 'ana@example.com' } },
    ],
    hints: ['Trim first, then decide whether empty means null.', 'Loop over `Object.entries(values)` into a new object. Copy non-strings straight through and call `.trim()` on strings.', 'Shape of the key line: `out[key] = <empty and listed in optional> ? null : trimmed;`'],
    explanation: 'Normalising to the stored shape before diffing means trailing spaces never count as a change, and an emptied optional field is sent as an explicit clear. Required fields keep `""` rather than turning into `null`, so the error the user sees is about an empty value (pair this with a minimum-length rule on required strings; type checks alone accept `""`).',
    skills: ['forms', 'crud-validation'],
  }),
  fnEx({
    slug: 'diff-patch',
    title: 'Diff a flat form into a patch',
    prompt: 'Export `diffPatch(original, edited)`. Return an object with: every key present in `edited` whose value differs from `original` (compare with `JSON.stringify`, so equal arrays are not a change), and `null` for every key of `original` missing from `edited`. Return `{}` when nothing changed. Key order: `original`\'s keys first, then keys only in `edited`.',
    fn: 'diffPatch',
    starter: S('diffPatch(original, edited)'),
    solution: `export function diffPatch(original, edited) {
  const patch = {};
  for (const key of new Set([...Object.keys(original), ...Object.keys(edited)])) {
    if (!Object.hasOwn(edited, key)) { patch[key] = null; continue; }
    if (JSON.stringify(original[key]) !== JSON.stringify(edited[key])) patch[key] = edited[key];
  }
  return patch;
}`,
    cases: [
      { args: [{ title: 'Ship', notes: 'x', tags: ['ops'] }, { title: 'Ship', notes: 'y', tags: ['ops'] }], expect: { notes: 'y' } },
      { args: [{ title: 'A', estimate: 3 }, { title: 'A' }], expect: { estimate: null } },
      { args: [{ title: 'A' }, { title: 'A', dueDate: '2026-12-01' }], expect: { dueDate: '2026-12-01' } },
      { args: [{ tags: ['a', 'b'] }, { tags: ['b', 'a'] }], expect: { tags: ['b', 'a'] } },
      { args: [{ done: false, estimate: 0 }, { done: false, estimate: 0 }], expect: {} },
      { args: [{ notes: null }, { notes: '' }], expect: { notes: '' } },
    ],
    hints: ['Walk the union of both key sets.', '`JSON.stringify([\'a\']) === JSON.stringify([\'a\'])` is true even though the arrays are different objects.'],
    explanation: 'The union of keys catches removals, which become explicit clears. Comparing serialised values treats structurally equal arrays as unchanged while still noticing reorderings (order is meaningful for a tag list the user arranged).',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'minimal-patches', 'nested-patch'),
  }),
  fnEx({
    slug: 'is-noop',
    title: 'Would this patch change anything?',
    prompt: 'Export `isNoop(record, patch)`. Return `true` when applying the flat `patch` would leave `record` unchanged: for every key, the record already holds an equal value (compare with `JSON.stringify`), where a `null` in the patch also matches a key that is missing from the record or holds `null`. An empty patch is a no-op.',
    fn: 'isNoop',
    starter: S('isNoop(record, patch)'),
    solution: `export function isNoop(record, patch) {
  return Object.entries(patch).every(([key, value]) => {
    if (value === null) return !Object.hasOwn(record, key) || record[key] === null;
    return JSON.stringify(record[key]) === JSON.stringify(value);
  });
}`,
    cases: [
      { args: [{ title: 'A', tags: ['x'] }, { title: 'A', tags: ['x'] }], expect: true },
      { args: [{ title: 'A' }, { title: 'B' }], expect: false },
      { args: [{ title: 'A' }, { notes: null }], expect: true },
      { args: [{ notes: null }, { notes: null }], expect: true },
      { args: [{ notes: 'x' }, { notes: null }], expect: false },
      { args: [{ estimate: 0 }, { estimate: false }], expect: false },
      { args: [{ title: 'A' }, {}], expect: true },
    ],
    hints: ['`every` over the patch entries.', 'Handle the null case separately from value equality.'],
    explanation: 'A client may still send a patch that changes nothing (double-clicked Save, a retry). Detecting it lets the server skip the write and its side effects. Clearing something that is already empty is also a no-op.',
    skills: ['idempotency'],
  }),
  fnEx({
    slug: 'nested-patch',
    title: 'Challenge: a nested merge patch from two versions',
    difficulty: 3,
    prompt: `Export \`nestedPatch(original, edited)\` that builds a JSON Merge Patch turning \`original\` into \`edited\`:

- a key missing from \`edited\` → \`null\`;
- when both values are plain objects (not arrays, not null), recurse and include the sub-patch only if it is non-empty;
- otherwise include \`edited[key]\` when it differs by \`JSON.stringify\` (arrays are replaced whole).

Return \`{}\` when nothing changed. Key order as in \`diffPatch\`: original keys first, then new keys.`,
    fn: 'nestedPatch',
    starter: S('nestedPatch(original, edited)'),
    solution: `const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function nestedPatch(original, edited) {
  const patch = {};
  for (const key of new Set([...Object.keys(original), ...Object.keys(edited)])) {
    if (!Object.hasOwn(edited, key)) { patch[key] = null; continue; }
    const before = original[key];
    const after = edited[key];
    if (isObj(before) && isObj(after)) {
      const sub = nestedPatch(before, after);
      if (Object.keys(sub).length) patch[key] = sub;
    } else if (JSON.stringify(before) !== JSON.stringify(after)) {
      patch[key] = after;
    }
  }
  return patch;
}`,
    cases: [
      { args: [{ name: 'Ana', address: { city: 'Lima', zip: '15001' } }, { name: 'Ana', address: { city: 'Lima', street: 'Av. Sol' } }], expect: { address: { zip: null, street: 'Av. Sol' } } },
      { args: [{ a: { b: { c: 1, d: 2 } } }, { a: { b: { c: 1, d: 3 } } }], expect: { a: { b: { d: 3 } } } },
      { args: [{ a: { b: 1 } }, { a: { b: 1 } }], expect: {} },
      { args: [{ tags: ['x'], meta: { n: 1 } }, { tags: ['x', 'y'], meta: { n: 1 } }], expect: { tags: ['x', 'y'] } },
      { args: [{ address: { city: 'Lima' } }, { address: null }], expect: { address: null } },
      { args: [{ address: null }, { address: { city: 'Lima' } }], expect: { address: { city: 'Lima' } } },
      { args: [{ settings: { theme: 'dark' } }, {}], expect: { settings: null } },
    ],
    hints: ['Write a small `isObj` helper that excludes arrays and null.', 'Recurse only when BOTH sides are plain objects; anything else is a whole-value comparison.', 'Drop empty sub-patches so unchanged nested objects do not appear.'],
    explanation: 'Recursing only when both sides are plain objects mirrors exactly how a merge patch is applied: objects merge, everything else is replaced. Dropping empty sub-patches keeps the body minimal. Note the one thing merge patch cannot express: setting a member to a literal `null` value, because `null` means delete.',
    skills: ['recursion', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-array-compare',
    title: 'Every save sends the tags',
    prompt: 'The audit log shows a `tags` change on every save, even when the user never touched the tags. Click the faulty line.',
    code: code`
      function diffPatch(original, edited) {
        const patch = {};
        for (const key of Object.keys(edited)) {
          if (original[key] !== edited[key]) patch[key] = edited[key];
        }
        return patch;
      }
    `,
    bugLines: [4],
    hints: ['How does `!==` compare two arrays?'],
    explanation: 'Line 4 compares arrays by identity. The form builds a new array on every render, so `["ops"] !== ["ops"]` is always true. Compare structurally (for example by `JSON.stringify`). The loop also ignores removed keys, but that is a different bug from the one reported.',
    skills: ['debugging'],
  }),
  parsonsEx({
    slug: 'parsons-diff',
    title: 'Diff two flat versions',
    prompt: 'Arrange the lines into a `diffPatch` that also clears removed keys.',
    lines: [
      'function diffPatch(original, edited) {',
      '  const patch = {};',
      '  for (const key of new Set([...Object.keys(original), ...Object.keys(edited)])) {',
      '    if (!Object.hasOwn(edited, key)) { patch[key] = null; continue; }',
      '    if (JSON.stringify(original[key]) !== JSON.stringify(edited[key])) patch[key] = edited[key];',
      '  }',
      '  return patch;',
      '}',
    ],
    distractors: ['    if (original[key] !== edited[key]) patch[key] = edited[key];'],
    hints: ['The removed-key check has to come before the comparison, because it `continue`s.'],
    explanation: 'Union of keys, removal check, structural comparison. The distractor compares by identity and reports every array as changed.',
    skills: ['data-transformation'],
  }),
  flashcard({
    slug: 'card-merge-patch-limit',
    front: 'What can JSON Merge Patch NOT express?',
    back: 'Storing a literal `null` value (null always means "remove this member"), and editing part of an array (arrays are always replaced whole). Use JSON Patch when you need those.',
    explanation: 'Merge patch trades expressiveness for a body that looks like the document. When you need array element edits or explicit nulls, JSON Patch is the standard alternative.',
  }),
  stepsEx({
    slug: 'worked-save-flow',
    title: 'From form state to request',
    prompt: 'A task form was loaded with `{ title: "Ship", notes: "call Ana", estimate: 3 }`. The user cleared the notes box and added a trailing space to the title. Walk through the save.',
    steps: [
      { text: 'Raw form values: `{ title: "Ship ", notes: "", estimate: 3 }`. Step 1 is normalisation with `notes` optional.',
        question: 'What do the normalised values look like?',
        options: ['`{ title: "Ship", notes: null, estimate: 3 }`', '`{ title: "Ship ", notes: "", estimate: 3 }`', '`{ title: "Ship" }`'], answer: 0 },
      { text: 'Trimmed title, emptied optional field → `null`. Step 2: diff against the original.',
        question: 'What patch does the diff produce?',
        options: ['`{ notes: null }`', '`{ title: "Ship", notes: null }`', '`{}`'], answer: 0 },
      { text: 'The title is unchanged after trimming, so only `notes` is sent. Step 3: if the patch were `{}`, skip the request entirely and just close the form. Otherwise send `PATCH /tasks/7` with `{"notes": null}`. The server validates it (notes is optional, so null is allowed) and clears the column.' },
    ],
    hints: ['Normalise, diff, then decide whether to send.'],
    explanation: 'Normalise-then-diff turns noisy input into the smallest honest patch. An empty patch never touches the network.',
    skills: ['forms'],
  }),
  writtenEx({
    slug: 'explain-minimal-patch',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: send only what changed',
    prompt: 'In 2–3 sentences, explain how an edit form builds its PATCH body, and why it should not send every field it has.',
    solution: 'The form normalises its values the way the server stores them (trim, empty optional field to null), diffs them against the values it loaded, and sends only the changes, with null for removed keys. Untouched fields stay out of the body, so a save cannot overwrite a colleague\'s concurrent edit, and a no-op save sends nothing.',
    rubric: [
      { id: 'normalise-diff', label: 'Normalise first, then diff against the loaded values; removed keys become null.' },
      { id: 'why-minimal', label: 'Why: every field sent is a field overwritten, so untouched fields would revert concurrent edits.' },
    ],
    hints: ['Name the two steps, then what goes wrong with a full body.'],
    explanation: 'A minimal patch claims only what this user changed. It is the client half of PATCH semantics and the cheapest protection against lost updates on fields nobody was editing.',
    skills: ['forms', 'consistency'],
  }),
]);

export default module_(M, 'PATCH Semantics', [houseConventions, absentNull, minimalPatches]);
