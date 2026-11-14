import { lesson, module_, codeEx, fnEx, quiz, flashcard, fillEx, spotEx, matchEx, stepsEx, writtenEx, reviewEx, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, RES, RES_NOTE } from '../_crud.mjs';
import { HOUSE_LINK } from './conventions.mjs';

const { t, ref, S, has } = crudHelpers('crud-updates');
const M = 'field-control';

// ---------- Lesson 3: field masks ----------

const fieldMasks = lesson('field-masks', 'Field Masks', `
## Saying which fields you mean

A merge patch infers "which fields" from the keys in the body. A **field mask** says it explicitly. The request carries the new values *and* a list of paths to update:

\`\`\`json
{
  "task": { "title": "Ship v2", "assignee": { "id": 42 } },
  "updateMask": "title,assignee.id,dueDate"
}
\`\`\`

The rules are simple and strict:

- a path in the mask that has a value in the body → **set** it;
- a path in the mask with no value in the body → **clear** it (here \`dueDate\` becomes \`null\`);
- a value in the body that is NOT in the mask → **ignored**.

Masks are common in large APIs because they separate "what I am sending" from "what I am changing". A client can send a whole object it already has (simple to build) while changing only the masked fields. They also make clearing explicit without the \`null\`-means-delete ambiguity of merge patch.

### Worked example: applying a mask

\`\`\`js
const stored = { title: 'Ship', dueDate: '2026-12-01', assignee: { id: 7, name: 'Ana' } };
const update = { title: 'Ship v2', assignee: { id: 42 } };
applyMask(stored, update, ['title', 'assignee.id', 'dueDate']);
// { title: 'Ship v2', dueDate: null, assignee: { id: 42, name: 'Ana' } }
\`\`\`

Line by line: \`title\` is in the mask and in the body → set. \`assignee.id\` is a **nested path**: only that leaf changes, so \`assignee.name\` survives. \`dueDate\` is in the mask but missing from the body → cleared. Nothing outside the mask could have changed.

### Validating masks

Reject unknown paths (\`assigne.id\`) with a 422 field error rather than silently ignoring them, exactly like unknown body keys. (The mask arrives in the body, so this is a field rule; see the ${HOUSE_LINK}.) A mask entry may name a whole sub-object (\`address\`), which covers every path under it (\`address.city\`).

### Common mistakes

- Treating a masked-but-absent field as "keep". The whole point of the mask is that it is explicit.
- Copying only the top level of the stored object, then writing into the nested object, which mutates the stored copy.
- Matching \`address\` against \`addressLine\` with a plain \`startsWith\`. A prefix only counts at a \`.\` boundary.
`, [
  quiz({
    slug: 'quiz-mask-absent',
    prompt: 'Stored: `{ title: "Ship", dueDate: "2026-12-01" }`. Request body `{ "task": { "title": "Ship" }, "updateMask": "dueDate" }`. What is stored afterwards?',
    options: [
      '`{ title: "Ship", dueDate: null }`',
      '`{ title: "Ship", dueDate: "2026-12-01" }`',
      '`{ title: "Ship" }` with `dueDate` removed from the schema',
      'The request is rejected because `title` is not in the mask',
    ],
    answer: 0,
    hints: ['A masked path with no value means something specific.'],
    explanation: '`dueDate` is in the mask with no value in the body, so it is cleared. `title` is in the body but not in the mask, so it is ignored, which is allowed (it happens to be unchanged anyway).',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'parse-mask',
    title: 'Parse an update mask',
    prompt: 'Export `parseMask(raw)`. `raw` is a comma-separated string like `" title, assignee.id ,title"`. Trim each entry, drop duplicates, and return `{ ok: true, paths }` with the paths sorted alphabetically. If `raw` is not a string, is empty after trimming, or any entry is empty or has an empty segment (`"a..b"`, `".a"`, `"a."`), return `{ ok: false, error: "invalid mask" }`.',
    fn: 'parseMask',
    starter: S('parseMask(raw)'),
    solution: `export function parseMask(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, error: 'invalid mask' };
  const paths = new Set();
  for (const entry of raw.split(',')) {
    const path = entry.trim();
    if (!path || path.split('.').some((segment) => !segment)) return { ok: false, error: 'invalid mask' };
    paths.add(path);
  }
  return { ok: true, paths: [...paths].sort() };
}`,
    cases: [
      { args: [' title, assignee.id ,title'], expect: { ok: true, paths: ['assignee.id', 'title'] } },
      { args: ['dueDate'], expect: { ok: true, paths: ['dueDate'] } },
      { args: ['title,,notes'], expect: { ok: false, error: 'invalid mask' } },
      { args: ['a..b'], expect: { ok: false, error: 'invalid mask' } },
      { args: ['.a'], expect: { ok: false, error: 'invalid mask' } },
      { args: ['title,assignee.'], expect: { ok: false, error: 'invalid mask' } },
      { args: ['   '], expect: { ok: false, error: 'invalid mask' } },
      { args: [null], expect: { ok: false, error: 'invalid mask' } },
    ],
    hints: ['Split on commas, trim, then split each entry on dots to find empty segments.', 'A `Set` removes duplicates.'],
    explanation: 'Masks are user input like any other: parse strictly and reject malformed entries instead of guessing. Sorting gives a canonical form that is easy to compare in tests and logs.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'validate-mask',
    title: 'Reject unknown mask paths',
    prompt: 'Export `validateMask(paths, allowed)`. A path is allowed when it equals an entry of `allowed`, or when an allowed entry is a whole-object prefix of it at a dot boundary (`"address"` allows `"address.city"` but not `"addressLine"`). Return `{ ok: true }` or `{ ok: false, unknown }` listing the disallowed paths in input order.',
    fn: 'validateMask',
    starter: S('validateMask(paths, allowed)'),
    solution: `export function validateMask(paths, allowed) {
  const ok = (path) => allowed.some((a) => path === a || path.startsWith(a + '.'));
  const unknown = paths.filter((path) => !ok(path));
  return unknown.length ? { ok: false, unknown } : { ok: true };
}`,
    cases: [
      { args: [['title', 'address.city'], ['title', 'address']], expect: { ok: true } },
      { args: [['addressLine'], ['address']], expect: { ok: false, unknown: ['addressLine'] } },
      { args: [['assigne.id', 'title', 'role'], ['title', 'assignee.id']], expect: { ok: false, unknown: ['assigne.id', 'role'] } },
      { args: [['assignee'], ['assignee.id']], expect: { ok: false, unknown: ['assignee'] } },
      { args: [[], ['title']], expect: { ok: true } },
    ],
    hints: ['Add the dot to the prefix before calling `startsWith`.', 'Write a helper that answers "is this one path allowed?" with `allowed.some(...)`, then `filter` the paths that fail it.', 'Shape of the test inside `some`: `path === a || path.startsWith(a + \'.\')`. Return `{ ok: true }` only when the filtered list is empty.'],
    explanation: 'Appending `"."` to the allowed prefix is the whole trick: it stops `address` from matching `addressLine`. The reverse direction is deliberately not allowed: permission for `assignee.id` does not grant `assignee`, which would let the client replace the whole object.',
    skills: ['crud-validation', 'authorization'],
  }),
  pureFnEx({
    slug: 'apply-mask',
    title: 'Apply a field mask',
    prompt: 'Export `applyMask(resource, update, paths)`. Return a NEW deep copy of `resource` (it is plain JSON data) where, for every path, the leaf is set to `getPath(update, path)` when that is not `undefined`, and to `null` otherwise. Create missing intermediate objects. Never mutate `resource` or `update`.',
    fn: 'applyMask',
    starter: S('applyMask(resource, update, paths)'),
    solution: `function getPath(obj, path) {
  let cur = obj;
  for (const part of path.split('.')) {
    if (cur === null || typeof cur !== 'object' || !Object.hasOwn(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

export function applyMask(resource, update, paths) {
  const out = structuredClone(resource);
  for (const path of paths) {
    const parts = path.split('.');
    let cur = out;
    for (const part of parts.slice(0, -1)) {
      if (cur[part] === null || typeof cur[part] !== 'object') cur[part] = {};
      cur = cur[part];
    }
    const value = getPath(update, path);
    cur[parts.at(-1)] = value === undefined ? null : structuredClone(value);
  }
  return out;
}`,
    cases: [
      { args: [{ title: 'Ship', dueDate: '2026-12-01', assignee: { id: 7, name: 'Ana' } }, { title: 'Ship v2', assignee: { id: 42 } }, ['title', 'assignee.id', 'dueDate']],
        expect: { title: 'Ship v2', dueDate: null, assignee: { id: 42, name: 'Ana' } } },
      { args: [{ title: 'A', notes: 'n' }, { title: 'B', notes: 'ignored' }, ['title']], expect: { title: 'B', notes: 'n' } },
      { args: [{ title: 'A' }, { meta: { color: 'red' } }, ['meta.color']], expect: { title: 'A', meta: { color: 'red' } } },
      { args: [{ tags: ['a'] }, { tags: ['b', 'c'] }, ['tags']], expect: { tags: ['b', 'c'] } },
    ],
    hints: ['`structuredClone` gives you a deep copy to write into.', 'Walk to the parent of the leaf, creating objects as needed, then assign the leaf.'],
    explanation: 'Deep-copying first means every write lands in the new object, so nested objects shared with the stored record are never modified. Masked-but-absent leaves become `null`, which is the explicit clear the mask asked for.',
    skills: ['immutability', 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-shallow-mask',
    title: 'The cache shows edits that were never saved',
    prompt: 'After a mask update fails validation and is discarded, the in-memory cache still shows the new assignee id. Click the line that creates the reference the cache and the result end up sharing.',
    code: code`
      function applyMask(resource, update, paths) {
        const out = { ...resource };
        for (const path of paths) {
          const [top, leaf] = path.split('.');
          if (leaf === undefined) out[top] = update[top] ?? null;
          else out[top][leaf] = update[top]?.[leaf] ?? null;
        }
        return out;
      }
    `,
    bugLines: [2],
    hints: ['Line 6 writes into `out[top]`. Which object is that?'],
    explanation: 'The fault is caused on line 2. A shallow spread copies only the top level, so `out.assignee` IS the cached `resource.assignee`, and line 6 writes straight into the cache. Deep-copy the resource (or copy each nested object before writing). Line 6 is only where the shared object gets modified.',
    skills: ['immutability', 'debugging'],
  }),
  fnEx({
    slug: 'mask-from-patch',
    title: 'Derive a mask from a nested patch',
    prompt: 'Export `maskFromPatch(patch)`. Return the sorted list of dotted leaf paths in a nested patch object: recurse into plain objects that have at least one key; arrays, `null`, primitives and empty objects are leaves. For example `{ a: { b: 1, c: [2] }, d: null }` → `["a.b", "a.c", "d"]`.',
    fn: 'maskFromPatch',
    starter: S('maskFromPatch(patch)'),
    solution: `export function maskFromPatch(patch) {
  const out = [];
  const walk = (obj, prefix) => {
    for (const [key, value] of Object.entries(obj)) {
      const path = prefix ? prefix + '.' + key : key;
      if (value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length) walk(value, path);
      else out.push(path);
    }
  };
  walk(patch, '');
  return out.sort();
}`,
    cases: [
      { args: [{ a: { b: 1, c: [2] }, d: null }], expect: ['a.b', 'a.c', 'd'] },
      { args: [{ title: 'x' }], expect: ['title'] },
      { args: [{ settings: {} }], expect: ['settings'] },
      { args: [{ z: 1, address: { zip: null, street: 'Sol' } }], expect: ['address.street', 'address.zip', 'z'] },
      { args: [{}], expect: [] },
    ],
    hints: ['Recurse with a prefix; push the path when you reach a leaf.', 'A value is a branch only when it is a non-null, non-array object with at least one key. Everything else, including `{}` and `[]`, is a leaf.', 'Shape: `const path = prefix ? prefix + \'.\' + key : key;` then either `walk(value, path)` or `out.push(path)`. Sort once at the end.'],
    explanation: 'This bridges the two styles: a client that already builds a nested patch can send it with a derived mask, so the server gets explicit paths. Treating empty objects as leaves keeps "replace with an empty object" expressible.',
    skills: ['recursion'],
  }),
  fillEx({
    slug: 'fill-mask-rules',
    title: 'Mask rules',
    mode: 'text',
    prompt: 'Complete the three rules of a field-mask update.',
    template: 'Path in the mask and a value in the body: ___ the field.\nPath in the mask but no value in the body: ___ the field.\nValue in the body but path not in the mask: the value is ___.',
    blanks: [['set', 'update', 'write', 'replace', 'overwrite', 'change'], ['clear', 'null', 'reset', 'unset', 'remove', 'delete', 'empty', 'nullify'], ['ignored', 'skipped', 'dropped', 'discarded', 'ignore', 'not used', 'unused']],
    hints: ['The mask is the list of fields being changed.'],
    explanation: 'The mask, not the body, decides what changes. That is why masked-but-absent clears and unmasked values are ignored.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-update-styles',
    title: 'Which body style?',
    prompt: 'Match each update format to its defining property.',
    pairs: [
      ['JSON Merge Patch', 'mirrors the document; null deletes a member'],
      ['Field mask', 'an explicit list of paths decides what changes'],
      ['JSON Patch', 'an ordered list of operations such as add and test'],
      ['PUT', 'the body is the complete new representation'],
    ],
    hints: ['Think about what decides which fields change.'],
    explanation: 'Each format answers "what changes?" differently: inferred from keys (merge patch), listed explicitly (mask), spelled out as operations (JSON Patch), or "everything" (PUT).',
    skills: ['http-semantics'],
  }),
  writtenEx({
    slug: 'explain-field-mask',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: what a field mask decides',
    prompt: 'In 2–3 sentences, explain what decides which fields change in a field-mask update, what happens to a masked path that has no value in the body, and why unknown paths are rejected.',
    solution: 'The mask, not the body, decides: a masked path with a value is set, a masked path with no value is cleared, and values outside the mask are ignored. Unknown paths are rejected with a 422 instead of skipped, because a typo such as assigne.id would otherwise change nothing and look like a successful save.',
    rubric: [
      { id: 'mask-decides', label: 'The mask decides: masked with a value is set, masked without a value is cleared, unmasked values are ignored.' },
      { id: 'unknown-why', label: 'Why reject unknown paths: a silently ignored typo looks like success while nothing changes.' },
    ],
    hints: ['Cover the three cases, then the typo.'],
    explanation: 'Masks make "which fields" explicit, which is also what makes clearing explicit. Strict path validation keeps that explicitness honest.',
    skills: ['http-semantics'],
  }),
]);

// ---------- Lesson 4: per-role and per-state field policies ----------

const POLICY_DOC = `\`\`\`js
const policy = {
  title:    { roles: ['member', 'admin'] },
  notes:    { roles: ['member', 'reviewer', 'admin'] },
  amount:   { roles: ['member', 'admin'], states: ['draft'] },
  ownerId:  { roles: ['admin'] },
  approvedBy: { roles: [] },            // server-owned: set by the approve action only
};
\`\`\``;
const POLICY = "{ title: { roles: ['member', 'admin'] }, notes: { roles: ['member', 'reviewer', 'admin'] }, amount: { roles: ['member', 'admin'], states: ['draft'] }, ownerId: { roles: ['admin'] }, approvedBy: { roles: [] } }";
const POLICY_OBJ = { title: { roles: ['member', 'admin'] }, notes: { roles: ['member', 'reviewer', 'admin'] }, amount: { roles: ['member', 'admin'], states: ['draft'] }, ownerId: { roles: ['admin'] }, approvedBy: { roles: [] } };

const fieldPolicies = lesson('field-policies', 'Per-Role and Per-State Field Policies', `
## Beyond "strip unknown fields"

*Web Security & Auth Fundamentals* and *API Design & Data Contracts* cover the basic defence against **mass assignment**: only copy allowlisted fields from the body. Real apps need one more layer. *Which* fields are writable depends on **who** is asking and **what state** the record is in:

- a reviewer may edit \`notes\` but nothing else;
- \`amount\` is editable only while an expense is a \`draft\`. After submission it is locked for everyone;
- \`ownerId\` (reassignment) is admin-only;
- \`approvedBy\` is never writable through PATCH. Only the approve action sets it.

Write that down as a **policy table**, not as \`if\` statements scattered through handlers:

${POLICY_DOC}

A field is writable for \`(role, state)\` when the role is listed and, if \`states\` is present, the record's **current stored** state is listed.

### Worked example: checking a patch

\`\`\`js
function forbiddenFields(patch, policy, role, state) {
  return Object.keys(patch).filter((field) => {
    const rule = policy[field];
    if (!rule || !rule.roles.includes(role)) return true;
    return rule.states !== undefined && !rule.states.includes(state);
  }).sort();
}

forbiddenFields({ amount: 90, notes: 'ok' }, policy, 'member', 'submitted'); // ['amount']
\`\`\`

Line by line: unknown fields are forbidden too (the allowlist is the policy). The role check comes first, then the state check. \`state\` is the **stored** state. Never compute it from the patch, or a patch \`{ status: 'draft', amount: 1 }\` would unlock itself.

### Where this sits in the pipeline

The policy check runs **after** validation. An unknown key or a wrong type is a field error and gets the validator's \`422\`. The policy then judges well-formed fields: a role that may not write a field gets \`403\` \`forbidden_fields\`, because the caller may see the record but not change those fields. The policy below still treats a key without a rule as forbidden, as defence in depth for code paths that skip validation. Some APIs answer a *state* lock (\`amount\` after submission) with \`409\` ("conflicts with the current state") instead of \`403\`. Either is defensible if it is consistent; the ${HOUSE_LINK} use \`403\` with the field list for both, and so does this course.

### Reject or ignore?

Silently dropping forbidden fields hides bugs and confuses users ("I saved, why didn't it change?"). Prefer rejecting the whole request with \`403\` and the list of forbidden fields. Use the same policy to render the form, so users never see an enabled input they cannot save.

### Common mistakes

- Evaluating the state rule against the record *after* applying the patch.
- Letting a status change go through PATCH, which bypasses the transition rules (the next module covers action endpoints).
- Duplicating the rules in the UI by hand instead of deriving the UI from the same policy.
`, [
  quiz({
    slug: 'quiz-reject-or-ignore',
    prompt: 'A reviewer sends `PATCH /expenses/5` with `{ "notes": "ok", "amount": 1 }`. Reviewers may edit only `notes`. What is the best response?',
    options: [
      '403 listing `amount` as forbidden, and nothing is saved',
      '200 after saving `notes` and silently dropping `amount`',
      '200 after saving both, since the reviewer is signed in',
      '404, to hide that the expense exists',
    ],
    answer: 0,
    hints: ['Silent partial success is hard to debug from the client side.'],
    explanation: 'Rejecting the whole request keeps saves atomic and tells the client exactly which field it may not write. Silent dropping looks like success while losing data the user typed. The reviewer can see the expense, so 404 would be misleading.',
    skills: ['authorization'],
  }),
  fnEx({
    slug: 'writable-fields',
    title: 'Which fields can this user edit?',
    prompt: `Export \`writableFields(policy, role, state)\`: the sorted list of fields whose rule lists \`role\` and, when the rule has \`states\`, lists \`state\` too.

Tests use:

${POLICY_DOC}`,
    fn: 'writableFields',
    starter: S('writableFields(policy, role, state)'),
    solution: `export function writableFields(policy, role, state) {
  return Object.keys(policy).filter((field) => {
    const rule = policy[field];
    return rule.roles.includes(role) && (rule.states === undefined || rule.states.includes(state));
  }).sort();
}`,
    cases: [
      { args: [POLICY_OBJ, 'member', 'draft'], expect: ['amount', 'notes', 'title'] },
      { args: [POLICY_OBJ, 'member', 'submitted'], expect: ['notes', 'title'] },
      { args: [POLICY_OBJ, 'reviewer', 'draft'], expect: ['notes'] },
      { args: [POLICY_OBJ, 'admin', 'approved'], expect: ['notes', 'ownerId', 'title'] },
      { args: [POLICY_OBJ, 'guest', 'draft'], expect: [] },
    ],
    hints: ['Filter the policy keys with both conditions.', 'Use `Object.keys(policy).filter(...)` and finish with `.sort()`. A rule without `states` applies in every state.', 'Shape of the condition: `rule.roles.includes(role) && (rule.states === undefined || <state is listed>)`.'],
    explanation: 'One pure function answers the question for both the API (is this patch allowed?) and the UI (which inputs are enabled?). Note that `approvedBy` never appears: an empty roles list means server-owned.',
    skills: ['authorization'],
  }),
  fnEx({
    slug: 'forbidden-fields',
    tier: 'core',
    title: 'Which patched fields are forbidden?',
    prompt: 'Export `forbiddenFields(patch, policy, role, state)`: the sorted list of keys in `patch` that are not writable for `role` in the stored `state`. Keys that have no rule in the policy are forbidden. Use the policy from the previous exercise.',
    fn: 'forbiddenFields',
    starter: S('forbiddenFields(patch, policy, role, state)'),
    solution: `export function forbiddenFields(patch, policy, role, state) {
  return Object.keys(patch).filter((field) => {
    const rule = Object.hasOwn(policy, field) ? policy[field] : null;
    if (!rule || !rule.roles.includes(role)) return true;
    return rule.states !== undefined && !rule.states.includes(state);
  }).sort();
}`,
    cases: [
      { args: [{ amount: 90, notes: 'ok' }, POLICY_OBJ, 'member', 'submitted'], expect: ['amount'] },
      { args: [{ amount: 90, notes: 'ok' }, POLICY_OBJ, 'member', 'draft'], expect: [] },
      { args: [{ title: 'x', ownerId: 2 }, POLICY_OBJ, 'reviewer', 'draft'], expect: ['ownerId', 'title'] },
      { args: [{ approvedBy: 1 }, POLICY_OBJ, 'admin', 'draft'], expect: ['approvedBy'] },
      { args: [{ status: 'approved' }, POLICY_OBJ, 'admin', 'draft'], expect: ['status'] },
      { args: [{ __proto__x: 1, constructor: 1 }, POLICY_OBJ, 'admin', 'draft'], expect: ['__proto__x', 'constructor'] },
    ],
    hints: ['Unknown field → forbidden. Then role. Then state.', 'Look rules up with `Object.hasOwn` so `constructor` is not treated as a rule.'],
    explanation: 'The policy doubles as the allowlist, so a status change or a server-owned field is rejected by the same check as a reviewer editing the amount. Sorting makes the error body deterministic.',
    skills: ['authorization', 'crud-validation'],
    reviewOf: ref(M, 'field-policies', 'policy-patch-handler'),
  }),
  fnEx({
    slug: 'editable-view',
    title: 'Drive the form from the policy',
    prompt: 'Export `editableView(record, fields, policy, role)`. For each name in `fields` (in order) return `{ field, value, editable }` where `value` is `record[field]` (or `null` when missing) and `editable` uses `record.status` as the state.',
    fn: 'editableView',
    starter: S('editableView(record, fields, policy, role)'),
    solution: `export function editableView(record, fields, policy, role) {
  return fields.map((field) => {
    const rule = Object.hasOwn(policy, field) ? policy[field] : null;
    const editable = !!rule && rule.roles.includes(role) && (rule.states === undefined || rule.states.includes(record.status));
    return { field, value: Object.hasOwn(record, field) ? record[field] : null, editable };
  });
}`,
    cases: [
      { args: [{ status: 'submitted', title: 'Taxi', amount: 30, notes: '' }, ['title', 'amount', 'notes'], POLICY_OBJ, 'member'],
        expect: [{ field: 'title', value: 'Taxi', editable: true }, { field: 'amount', value: 30, editable: false }, { field: 'notes', value: '', editable: true }] },
      { args: [{ status: 'draft', title: 'Taxi', amount: 30 }, ['amount', 'approvedBy'], POLICY_OBJ, 'admin'],
        expect: [{ field: 'amount', value: 30, editable: true }, { field: 'approvedBy', value: null, editable: false }] },
    ],
    hints: ['This is `writableFields` applied one field at a time, using the record\'s status.', '`fields.map(...)` to one object per name. Look the rule up with `Object.hasOwn(policy, field)`: a field without a rule is never editable.', 'Shape: `{ field, value: <own value or null>, editable: !!rule && <role listed> && <no states, or record.status listed> }`.'],
    explanation: 'Rendering from the same policy the API enforces means the UI and the server cannot disagree. A disabled input explains the rule before the user wastes a save.',
    skills: ['authorization', 'forms'],
  }),
  spotEx({
    slug: 'spot-state-after-patch',
    title: 'Submitted expenses can still change amount',
    prompt: 'A member sends `PATCH /expenses/5` with `{ "status": "draft", "amount": 1 }` on a **submitted** expense, and the new amount is saved. (`isWritable(field, role, state)` is correct.) Click the line that causes it.',
    code: code`
      function patchExpense(stored, patch, role) {
        const next = { ...stored, ...patch };
        const forbidden = Object.keys(patch).filter((f) => f !== 'status' && !isWritable(f, role, next.status));
        if (forbidden.length) return { status: 403, forbidden };
        return { status: 200, saved: next };
      }
    `,
    bugLines: [3],
    hints: ['Which status does the check use: the stored one or the patched one?', 'Why is `status` exempted at all?'],
    explanation: 'Line 3 checks writability against `next.status`, the state *after* the patch, and also exempts `status` from the check. The patch therefore moves the record back to draft and unlocks `amount` in the same request. Check every key (status included) against `stored.status`.',
    skills: ['authorization', 'debugging'],
  }),
  codeEx({
    slug: 'policy-patch-handler',
    title: 'Challenge: PATCH with a field policy',
    difficulty: 3,
    prompt: `Export \`makePolicyPatch({ repo, policy })\` returning a handler for \`PATCH /expenses/:id\`:

1. Load \`repo.get(Number(req.params.id))\`; missing → \`404\` \`{ error: { code: 'not_found' } }\`.
2. A body that is not a plain object (an array, \`null\`) cannot be read as a patch: \`400\` \`{ error: { code: 'invalid_body' } }\`. A plain object with no keys breaks a rule: \`422\` \`{ error: { code: 'empty_patch' } }\`.
3. Compute the forbidden keys for \`req.user.role\` against the **stored** \`status\` (unknown keys are forbidden). Any → \`403\` \`{ error: { code: 'forbidden_fields', fields: [...sorted] } }\` and nothing is written.
4. Otherwise \`repo.update(id, body)\` and respond \`200\` with the result.

Policy used by the tests:

${POLICY_DOC}

${RES_NOTE}`,
    starter: S('makePolicyPatch({ repo, policy })'),
    solution: `export function makePolicyPatch({ repo, policy }) {
  return (req, res) => {
    const id = Number(req.params.id);
    const stored = repo.get(id);
    if (!stored) return res.status(404).json({ error: { code: 'not_found' } });
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return res.status(400).json({ error: { code: 'invalid_body' } });
    if (!Object.keys(body).length) return res.status(422).json({ error: { code: 'empty_patch' } });
    const role = req.user.role;
    const fields = Object.keys(body).filter((field) => {
      const rule = Object.hasOwn(policy, field) ? policy[field] : null;
      if (!rule || !rule.roles.includes(role)) return true;
      return rule.states !== undefined && !rule.states.includes(stored.status);
    }).sort();
    if (fields.length) return res.status(403).json({ error: { code: 'forbidden_fields', fields } });
    return res.status(200).json(repo.update(id, body));
  };
}`,
    tests: (() => {
      const PRE = `${RES} const policy = ${POLICY}; const rows = new Map([[5, { id: 5, status: 'submitted', title: 'Taxi', amount: 30, notes: '' }], [6, { id: 6, status: 'draft', title: 'Hotel', amount: 200, notes: '' }]]); const repo = { writes: 0, get(id) { return rows.has(id) ? { ...rows.get(id) } : null; }, update(id, p) { this.writes++; const n = { ...rows.get(id), ...p }; rows.set(id, n); return { ...n }; } }; const run = async (id, body, role) => { const res = mkRes(); await mod.makePolicyPatch({ repo, policy })({ method: 'PATCH', params: { id: String(id) }, body, user: { id: 1, role } }, res); return res; };`;
      return [
        t('draft amount is editable', `${has('makePolicyPatch')} ${PRE} const res = await run(6, { amount: 180 }, 'member'); assert.equal(res.statusCode, 200); assert.equal(res.body.amount, 180); assert.equal(repo.writes, 1);`),
        t('locked by stored state', `${has('makePolicyPatch')} ${PRE} const res = await run(5, { amount: 1, notes: 'x' }, 'member'); assert.equal(res.statusCode, 403); assert.deepStrictEqual(res.body, { error: { code: 'forbidden_fields', fields: ['amount'] } }); assert.equal(repo.writes, 0);`),
        t('status cannot unlock itself', `${has('makePolicyPatch')} ${PRE} const res = await run(5, { status: 'draft', amount: 1 }, 'admin'); assert.equal(res.statusCode, 403); assert.deepStrictEqual(res.body.error.fields, ['amount', 'status']); assert.equal(repo.writes, 0);`),
        t('role limits', `${has('makePolicyPatch')} ${PRE} const res = await run(6, { notes: 'fine', title: 'x' }, 'reviewer'); assert.equal(res.statusCode, 403); assert.deepStrictEqual(res.body.error.fields, ['title']);`),
        t('prototype keys are forbidden, not a crash', `${has('makePolicyPatch')} ${PRE} const res = await run(6, { constructor: 'x', notes: 'ok' }, 'admin'); assert.equal(res.statusCode, 403); assert.deepStrictEqual(res.body.error.fields, ['constructor']); assert.equal(repo.writes, 0);`),
        t('404 and empty patch', `${has('makePolicyPatch')} ${PRE} assert.equal((await run(99, { notes: 'x' }, 'admin')).statusCode, 404); const empty = await run(6, {}, 'admin'); assert.equal(empty.statusCode, 422); assert.deepStrictEqual(empty.body, { error: { code: 'empty_patch' } }); assert.equal((await run(6, null, 'admin')).statusCode, 400); const list = await run(6, [{ notes: 'x' }], 'admin'); assert.equal(list.statusCode, 400); assert.deepStrictEqual(list.body, { error: { code: 'invalid_body' } }); assert.equal(repo.writes, 0);`),
      ];
    })(),
    hints: ['Load first; the stored status is the state for every rule.', 'A key without a rule is forbidden; that covers `status` and server-owned fields.'],
    explanation: 'Every key is judged against the stored state by one policy table, so no patch can change the conditions it is judged by. Rejecting atomically with the sorted field list gives the client an exact, stable error to show.',
    skills: ['authorization', 'http-semantics'],
  }),
  writtenEx({
    slug: 'review-invoice-patch',
    title: 'Review: an invoice PATCH handler',
    difficulty: 2,
    format: 'pr-review',
    prompt: `Review this pull request for \`PATCH /invoices/:id\`. Invoices have \`status\` (\`draft\` → \`sent\` → \`paid\`), \`lines\`, \`dueDate\`, \`customerId\`, \`notes\`. Product rule: after an invoice is sent, only \`notes\` and \`dueDate\` may change, and only finance admins may change \`customerId\` at any time.

\`\`\`js
app.patch('/invoices/:id', requireUser, async (req, res) => {
  const inv = await invoices.get(req.params.id);
  if (!inv) return res.status(404).end();
  const allowed = req.user.isFinanceAdmin ? Object.keys(req.body) : ['notes', 'dueDate', 'lines'];
  const patch = {};
  for (const key of allowed) if (req.body[key]) patch[key] = req.body[key];
  if (patch.status === 'draft') patch.lines = req.body.lines;
  res.json(await invoices.update(inv.id, patch));
});
\`\`\`

Write your findings (with the concrete request that triggers each), the corrected approach, and the tests you would add.`,
    starter: 'Findings:\n\nCorrected approach:\n\nTests:\n',
    solution: `Findings:
1. Finance admins get Object.keys(req.body): any field is writable, including status, id and totals. PATCH {"status": "paid"} marks an invoice paid without a payment.
2. Non-admins may edit lines after the invoice was sent: the allowlist ignores the stored status. PATCH {"lines": [...]} on a sent invoice changes what the customer was billed.
3. The status line reads the patch, not the stored invoice: an admin sending {"status": "draft", "lines": [...]} reopens and rewrites a sent invoice in one request, and an admin sending {"status": "draft"} alone gets patch.lines = undefined written (wiping the lines). Non-admins never reach it, because status is not in their allowlist.
4. Truthiness check (if (req.body[key])): dueDate cannot be cleared with null and empty notes cannot be saved.
5. Forbidden keys are silently dropped; the response looks like success.
6. No tenant/ownership scope on invoices.get: any signed-in user can patch any invoice id (unless requireUser scopes it, which the diff does not show).

Corrected approach: one policy table { notes: roles [member, finance], states any; dueDate: same; lines: states [draft]; customerId: roles [finance] } evaluated against the STORED status for every key in the body; unknown keys (status, totals) forbidden; reject with 403 forbidden_fields listing them; presence checks with Object.hasOwn after validation; status changes only through action endpoints (POST /invoices/:id/send, /mark-paid); scope the lookup by the user's organization.

Tests: sent invoice + lines → 403 [lines]; admin status=paid → 403 [status]; status=draft+lines on sent → 403 [lines, status]; dueDate null on sent → 200 and cleared; member of another org → 404; draft lines edit → 200.`,
    rubric: [
      { id: 'admin-wildcard', label: 'Flags that finance admins can write any field (status, totals) because the allowlist is the body itself.' },
      { id: 'stored-state', label: 'Identifies that the state rule must use the stored status, and shows the status=draft + lines request that reopens a sent invoice.' },
      { id: 'truthiness', label: 'Notes the truthiness check that prevents clearing dueDate or saving empty notes.' },
      { id: 'policy-table', label: 'Proposes one policy table evaluated per key, with unknown keys forbidden and a 403 listing them.' },
      { id: 'actions', label: 'Moves status changes to action endpoints instead of PATCH.' },
      { id: 'tests', label: 'Lists concrete regression tests, each with a request and expected status.' },
    ],
    hints: ['Try each role against each status, and look for a request that changes the conditions it is judged by.'],
    explanation: 'The diff has three authorization holes that share one root cause: the rules are scattered conditionals that read the request instead of the stored record. A single policy table judged against stored state removes the whole class.',
    skills: ['authorization', 'code-reading'],
  }),
  flashcard({
    slug: 'card-stored-state',
    front: 'A field is editable only in state `draft`. Which state do you check: the stored one or the one in the patch?',
    back: 'The **stored** state. Checking the patched state lets a single request (`{ status: "draft", amount: 1 }`) unlock the field it is changing.',
    explanation: 'A request must never be able to change the conditions it is judged by.',
  }),
  stepsEx({
    slug: 'worked-policy-ui',
    title: 'One policy, two consumers',
    prompt: 'The expense form must disable inputs the user cannot save. Follow how one policy table serves both the form and the API.',
    steps: [
      { text: 'The server exposes the policy result with the record: `GET /expenses/5` returns `{ ...expense, writable: [...] }`, computed by `writableFields(policy, user.role, expense.status)`.',
        question: 'The expense is submitted and the user is a member. Is `amount` in `writable`?',
        options: ['No: amount is writable only while an expense is a draft, and this one is submitted', 'Yes, because members may edit amount', 'Only if the patch also sends status'], answer: 0 },
      { text: 'Right: the state rule removes it. The form renders `amount` as read-only with a hint "Locked after submission".',
        question: 'Does the server still need to check the policy on PATCH?',
        options: ['Yes: the UI is a convenience, the API is the enforcement point', 'No: the UI already disabled the input, so the request cannot contain it', 'Only for admins'], answer: 0 },
      { text: 'Any client (curl, an old tab, a script) can send any body, so PATCH re-runs `forbiddenFields` against the stored state. The UI and API stay in sync because both read one table, and enforcement never depends on the UI.' },
    ],
    hints: ['UI checks are advisory.'],
    explanation: 'Deriving the UI from the enforcement policy removes drift, but the server check is what actually protects the data.',
    skills: ['authorization'],
  }),
  reviewEx({
    slug: 'review-expense-policy',
    tier: 'core',
    title: 'Review: an expense PATCH with a field policy',
    prompt: 'This PR adds field policies to `PATCH /expenses/:id` (policy table as in the lesson: `{ field: { roles, states? } }`). Flag each line that breaks the lesson\'s rules and tag it. Leave correct lines alone.',
    code: code`
      export function patchExpense({ repo, policy }) {
        return (req, res) => {
          const expense = repo.get(Number(req.params.id));
          if (!expense) return res.status(404).json({ error: { code: 'not_found' } });
          const next = { ...expense, ...req.body };
          const forbidden = Object.keys(req.body).filter((f) => !canWrite(policy, f, req.user.role, next.status));
          const allowed = Object.keys(req.body).filter((f) => !forbidden.includes(f));
          if (allowed.length === 0) return res.status(403).json({ error: { code: 'forbidden_fields', fields: forbidden.sort() } });
          const saved = repo.update(expense.id, pick(req.body, allowed));
          return res.status(200).json(saved);
        };
      }

      function canWrite(policy, field, role, state) {
        const rule = policy[field];
        return rule.roles.includes(role) && (rule.states === undefined || rule.states.includes(state));
      }
    `,
    issues: [
      { match: 'next.status', category: 'security', note: 'The state rule reads the **patched** status, so `{ status: "draft", amount: 1 }` on a submitted expense unlocks `amount`. Judge every key against `expense.status`, the stored state.' },
      { match: 'if (allowed.length === 0)', category: 'bug', note: 'Any forbidden key must reject the whole request. With this check a mixed patch saves the allowed fields and silently drops the rest, and the client sees a 200.' },
      { match: 'const rule = policy[field];', category: 'bug', note: 'A key with no rule (`status`, or `constructor` from the prototype) makes `rule.roles` throw, so the request becomes a 500 instead of a 403. Look the rule up with `Object.hasOwn` and treat a missing rule as forbidden.' },
    ],
    explanation: 'The 404 before any policy check and the 403 `forbidden_fields` body with a sorted list follow the lesson and the house conventions; the problems are which state is judged, partial success, and missing rules.',
    skills: ['authorization', 'code-reading'],
  }),
  writtenEx({
    slug: 'explain-field-policy',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: field policies by role and state',
    prompt: 'In 2–3 sentences, explain how a field policy decides whether a PATCH may change a field, which state it judges against, and what the response is when one field is forbidden.',
    solution: 'One policy table lists, per field, the roles that may write it and, optionally, the stored states in which it is writable. Every key is judged against the stored record, never the patched one, because a patch could otherwise unlock the field it changes, and one forbidden key rejects the whole request with a 403 listing the fields.',
    rubric: [
      { id: 'table', label: 'One table per field: roles, and optional states; keys without a rule are forbidden.' },
      { id: 'stored-state-why', label: 'Judged against the stored state, because the patched state would let a request unlock its own field.' },
      { id: 'reject-all', label: 'Any forbidden key rejects the whole request with a 403 that lists the fields.' },
    ],
    hints: ['Who, which state, and what the client gets back.'],
    explanation: 'A request must never change the conditions it is judged by. One table judged against stored state, rejected atomically, removes the whole class of field-level authorization bugs.',
    skills: ['authorization'],
  }),
]);

export default module_(M, 'Who May Change What', [fieldMasks, fieldPolicies]);
