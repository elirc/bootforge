import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, writtenEx, reviewEx, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB, RES, RES_NOTE } from '../_crud.mjs';
import { ticketActionTable } from './_tickets.mjs';
import { HOUSE_LINK } from './conventions.mjs';

const { t, ref, S, has } = crudHelpers('crud-updates');
const M = 'json-patch';

// GIVEN helper embedded in prompts and starters. Pointer parsing itself is practised in Forms, Validation & UX.
const SPLIT = `// GIVEN (simplified copy; JSON Pointer parsing is practised in Forms, Validation & UX)
function splitPointer(pointer) {
  if (pointer === '') return [];
  return pointer.slice(1).split('/').map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
}`;

// ---------- Lesson 5: applying JSON Patch ----------

const jsonPatchOps = lesson('json-patch-ops', 'Applying JSON Patch', `
## Operations instead of a document

**JSON Patch** (RFC 6902) describes an update as an ordered list of operations, each addressed by a **JSON Pointer** (\`/assignee/id\`, \`/tags/0\`):

\`\`\`json
[
  { "op": "test",    "path": "/version", "value": 4 },
  { "op": "replace", "path": "/title",   "value": "Ship v2" },
  { "op": "add",     "path": "/tags/-",  "value": "urgent" },
  { "op": "remove",  "path": "/notes" }
]
\`\`\`

It can say things merge patch cannot: append to an array (\`/tags/-\`), remove one element (\`/tags/1\`), store a literal \`null\`, and **test** a precondition. This lesson implements the four core operations, \`add\`, \`remove\`, \`replace\` and \`test\`. (The RFC also defines \`move\` and \`copy\`.)

| op | object member | array element |
|---|---|---|
| \`add\` | create or overwrite | insert at index (\`-\` = append), shifting later items |
| \`remove\` | must exist | must exist; later items shift left |
| \`replace\` | must exist | must exist |
| \`test\` | value at path must equal \`value\` (objects compare regardless of key order) | same |

### Atomic: all or nothing

The whole patch succeeds or none of it applies. If operation 3 fails, operations 1 and 2 must not be visible. The simplest correct implementation works on a **copy** and only returns it when every operation succeeded.

### Worked example

\`\`\`js
applyPatchDoc({ title: 'Ship', tags: ['ops'] }, [
  { op: 'add', path: '/tags/-', value: 'urgent' },
  { op: 'test', path: '/title', value: 'Ship' },
  { op: 'replace', path: '/title', value: 'Ship v2' },
]);
// { ok: true, doc: { title: 'Ship v2', tags: ['ops', 'urgent'] } }
\`\`\`

Line by line: the append adds \`urgent\` at the end of the copy's array. The test passes because the title is still \`Ship\`. The replace then runs. Had the test failed (someone renamed the task), the result would be \`{ ok: false, ... }\` and the stored document would be exactly as before. That is how JSON Patch expresses "only if nobody changed it".

**House note:** a failed \`test\`, or a path that does not exist in the current document, is a **409** with the failing index (the patch conflicts with the current state, RFC 5789's "conflicting state"). An unknown \`op\` or an operation without a \`path\` is a **422**. Both follow the ${HOUSE_LINK}.

### Common mistakes

- Mutating the stored document operation by operation, so a failure halfway leaves a half-applied patch.
- Treating \`replace\` like \`add\`: replace on a missing member is an error.
- Comparing \`test\` values with \`===\` (fails for objects and arrays) or with \`JSON.stringify\` (fails when the keys are in a different order; the RFC says member order does not matter).
- Forgetting the media type: a JSON Patch body is sent as \`application/json-patch+json\` and a merge patch as \`application/merge-patch+json\`, and a server answers \`415\` for a patch format it does not support.
- Assuming every JSON Patch is safe to retry. \`add /tags/-\` appends again on every retry, while a merge patch with the same body is idempotent.
- Forgetting that array indexes shift after an \`add\` or \`remove\`: later operations see the new positions.
`, [
  quiz({
    slug: 'quiz-test-op',
    prompt: 'A JSON Patch starts with `{ "op": "test", "path": "/status", "value": "open" }` and then replaces `/assignee`. The stored status is `closed`. What happens?',
    options: [
      'The whole patch fails and nothing changes',
      'The test is skipped and the assignee is replaced',
      'Status is set to "open", then the assignee is replaced',
      'Only the test fails; the replace applies',
    ],
    answer: 0,
    hints: ['JSON Patch is atomic, and `test` is a precondition.'],
    explanation: '`test` checks that the value at the path equals the given value. If it does not, the patch fails as a unit. That makes `test` a field-level precondition, useful when a client wants "assign it to me only if it is still open".',
    skills: ['http-semantics'],
  }),
  flashcard({
    slug: 'card-patch-atomic',
    front: 'What is the simplest way to make JSON Patch application atomic?',
    back: 'Apply every operation to a deep **copy** of the document, and only return (or store) the copy when all operations succeed. On the first failure, discard the copy.',
    explanation: 'Working on a copy turns "undo the first N operations" into "do nothing". It is also what makes a failed `test` leave the document untouched.',
  }),
  outputEx({
    slug: 'output-index-shift',
    title: 'Indexes move',
    prompt: 'This applies two array operations by hand, the way JSON Patch would. What does it print?',
    code: code`
      const tags = ['a', 'b', 'c', 'd'];
      // { op: 'remove', path: '/tags/1' }
      tags.splice(1, 1);
      // { op: 'remove', path: '/tags/1' }
      tags.splice(1, 1);
      // { op: 'add', path: '/tags/-', value: 'z' }
      tags.push('z');
      console.log(tags.join(','));
    `,
    hints: ['After the first removal, which element sits at index 1?'],
    explanation: 'Each operation sees the result of the previous one. The second remove of `/tags/1` removes `c`, not `b` again. Clients that build patches must account for shifting, or remove from the highest index down.',
  }),
  pureFnEx({
    slug: 'test-value',
    title: 'The test operation',
    prompt: 'Export `testValue(doc, path, value)`, where `path` is an array of keys (already split from the pointer). Return `true` when the value at `path` exists and equals `value` the RFC 6902 way: objects are equal when they have the same members regardless of key order, arrays when they have equal elements in the same order, primitives with `===`. Otherwise return `false`. Inside an array, only canonical in-range indexes (`"0"`, `"12"`, not `"01"`, not `"length"`) are members. An empty path means the whole document. Your function must not modify its inputs.',
    fn: 'testValue',
    starter: S('testValue(doc, path, value)'),
    solution: `const MISSING = Symbol('missing');
// Arrays only have canonical, in-range index members ("length" and "01" are not members).
function child(cur, key) {
  if (cur === null || typeof cur !== 'object') return MISSING;
  if (Array.isArray(cur)) return /^(0|[1-9][0-9]*)$/.test(key) && Number(key) < cur.length ? cur[Number(key)] : MISSING;
  return Object.hasOwn(cur, key) ? cur[key] : MISSING;
}
// RFC 6902 equality: object members regardless of order, arrays element by element.
function deepEqual(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
}

export function testValue(doc, path, value) {
  let cur = doc;
  for (const key of path) {
    cur = child(cur, key);
    if (cur === MISSING) return false;
  }
  return deepEqual(cur, value);
}`,
    cases: [
      { args: [{ status: 'open' }, ['status'], 'open'], expect: true },
      { args: [{ status: 'closed' }, ['status'], 'open'], expect: false },
      { args: [{ a: { b: [1, 2] } }, ['a', 'b'], [1, 2]], expect: true },
      { args: [{ tags: ['x', 'y'] }, ['tags', '1'], 'y'], expect: true },
      { args: [{ a: 1 }, ['missing'], null], expect: false },
      { args: [{ a: null }, ['a'], null], expect: true },
      { args: [{ v: 4 }, [], { v: 4 }], expect: true },
      { args: [{ a: { x: 1, y: 2 } }, ['a'], { y: 2, x: 1 }], expect: true },
      { args: [{ a: [{ x: 1, y: 2 }] }, ['a'], [{ y: 2, x: 1 }]], expect: true },
      { args: [{ a: [1, 2] }, ['a'], [2, 1]], expect: false },
      { args: [{ a: { x: 1 } }, ['a'], { x: 1, y: null }], expect: false },
      { args: [{ tags: ['a'] }, ['tags', 'length'], 1], expect: false },
      { args: [{ tags: ['a', 'b'] }, ['tags', '01'], 'b'], expect: false },
      { args: [{}, ['constructor'], null], expect: false },
      { args: [{ a: [1] }, ['a'], { 0: 1, length: 1 }], expect: false },
    ],
    hints: ['Walk the path one member at a time; arrays need their own rule for which keys are members.', 'Write a recursive `deepEqual` that compares object members by key, not by serialised text.'],
    explanation: 'A missing path fails the test even when the expected value is `null`, because "absent" and "null" are different facts. Comparing objects member by member follows the RFC: `{x:1,y:2}` and `{y:2,x:1}` are the same JSON object, even though `JSON.stringify` writes them differently. Treating only canonical indexes as array members stops `/tags/length` from "existing".',
    skills: ['data-transformation'],
  }),
  pureFnEx({
    slug: 'apply-op-object',
    title: 'add, remove, replace on objects',
    prompt: `Export \`applyOp(doc, op)\` for **object members** only. \`op.path\` is a JSON Pointer; use the given \`splitPointer\`. Walk to the parent (every step must exist and be an object); then:

- \`add\`: set the member (create or overwrite);
- \`replace\`: the member must exist, then set it;
- \`remove\`: the member must exist, then delete it.

Return \`{ ok: true, doc }\` with a NEW document (deep copy first; the tests freeze the input), or \`{ ok: false, error: 'path not found' }\`. Unknown ops → \`{ ok: false, error: 'bad op' }\`.

\`\`\`js
${SPLIT}
\`\`\``,
    fn: 'applyOp',
    starter: SPLIT + '\n\n' + S('applyOp(doc, op)'),
    solution: SPLIT + `

export function applyOp(doc, op) {
  if (!['add', 'remove', 'replace'].includes(op.op)) return { ok: false, error: 'bad op' };
  const out = structuredClone(doc);
  const keys = splitPointer(op.path);
  const last = keys.pop();
  let parent = out;
  for (const key of keys) {
    if (parent === null || typeof parent !== 'object' || !Object.hasOwn(parent, key)) return { ok: false, error: 'path not found' };
    parent = parent[key];
  }
  if (parent === null || typeof parent !== 'object') return { ok: false, error: 'path not found' };
  const exists = Object.hasOwn(parent, last);
  if (op.op !== 'add' && !exists) return { ok: false, error: 'path not found' };
  if (op.op === 'remove') delete parent[last];
  else parent[last] = structuredClone(op.value);
  return { ok: true, doc: out };
}`,
    cases: [
      { args: [{ title: 'Ship' }, { op: 'replace', path: '/title', value: 'Ship v2' }], expect: { ok: true, doc: { title: 'Ship v2' } } },
      { args: [{ title: 'Ship' }, { op: 'add', path: '/notes', value: null }], expect: { ok: true, doc: { title: 'Ship', notes: null } } },
      { args: [{ title: 'Ship', notes: 'x' }, { op: 'remove', path: '/notes' }], expect: { ok: true, doc: { title: 'Ship' } } },
      { args: [{ title: 'Ship' }, { op: 'replace', path: '/notes', value: 'x' }], expect: { ok: false, error: 'path not found' } },
      { args: [{ title: 'Ship' }, { op: 'remove', path: '/notes' }], expect: { ok: false, error: 'path not found' } },
      { args: [{ a: { b: 1 } }, { op: 'add', path: '/a/c', value: 2 }], expect: { ok: true, doc: { a: { b: 1, c: 2 } } } },
      { args: [{ a: {} }, { op: 'add', path: '/x/y', value: 1 }], expect: { ok: false, error: 'path not found' } },
      { args: [{ 'a/b': 1 }, { op: 'replace', path: '/a~1b', value: 2 }], expect: { ok: true, doc: { 'a/b': 2 } } },
      { args: [{ a: 1 }, { op: 'move', path: '/a', from: '/b' }], expect: { ok: false, error: 'bad op' } },
    ],
    hints: ['Pop the last key off the split path; walk the rest to find the parent.', 'Only `add` may create a member that does not exist yet.'],
    explanation: 'Every op is "find the parent, then act on one member". The difference between `add` and `replace` is exactly the existence check, which is what lets a client say "create" vs "this must already be here". Note `add` can store a literal `null`, which merge patch cannot express.',
    skills: ['data-transformation', 'http-semantics'],
    reviewOf: ref(M, 'json-patch-ops', 'apply-patch-doc'),
  }),
  pureFnEx({
    slug: 'apply-op-array',
    title: 'Array elements',
    prompt: `Export \`applyArrayOp(arr, op, index)\` for one array: \`index\` is the last pointer segment as a string. Return \`{ ok: true, arr }\` with a NEW array, or \`{ ok: false, error: 'bad index' }\`. Never modify \`arr\` (the tests freeze it).

- \`add\`: \`"-"\` appends; otherwise the index must be a canonical non-negative integer (\`"0"\`, \`"12"\`, no leading zeros) with \`0 <= i <= length\`; insert there.
- \`remove\` / \`replace\`: canonical index with \`0 <= i < length\`; \`"-"\` is invalid.`,
    fn: 'applyArrayOp',
    starter: S('applyArrayOp(arr, op, index)'),
    solution: `export function applyArrayOp(arr, op, index) {
  const out = [...arr];
  if (op.op === 'add' && index === '-') { out.push(op.value); return { ok: true, arr: out }; }
  if (!/^(0|[1-9][0-9]*)$/.test(index)) return { ok: false, error: 'bad index' };
  const i = Number(index);
  if (op.op === 'add') {
    if (i > out.length) return { ok: false, error: 'bad index' };
    out.splice(i, 0, op.value);
  } else {
    if (i >= out.length) return { ok: false, error: 'bad index' };
    if (op.op === 'remove') out.splice(i, 1);
    else out[i] = op.value;
  }
  return { ok: true, arr: out };
}`,
    cases: [
      { args: [['a', 'b'], { op: 'add', value: 'z' }, '-'], expect: { ok: true, arr: ['a', 'b', 'z'] } },
      { args: [['a', 'b'], { op: 'add', value: 'z' }, '0'], expect: { ok: true, arr: ['z', 'a', 'b'] } },
      { args: [['a', 'b'], { op: 'add', value: 'z' }, '2'], expect: { ok: true, arr: ['a', 'b', 'z'] } },
      { args: [['a', 'b'], { op: 'add', value: 'z' }, '3'], expect: { ok: false, error: 'bad index' } },
      { args: [['a', 'b', 'c'], { op: 'remove' }, '1'], expect: { ok: true, arr: ['a', 'c'] } },
      { args: [['a', 'b'], { op: 'remove' }, '2'], expect: { ok: false, error: 'bad index' } },
      { args: [['a', 'b'], { op: 'replace', value: 'B' }, '1'], expect: { ok: true, arr: ['a', 'B'] } },
      { args: [['a', 'b'], { op: 'replace', value: 'B' }, '-'], expect: { ok: false, error: 'bad index' } },
      { args: [['a', 'b'], { op: 'remove' }, '01'], expect: { ok: false, error: 'bad index' } },
    ],
    hints: ['Handle `"-"` for add first.', 'Add allows `i === length` (insert at the end); remove and replace do not.'],
    explanation: 'The bounds differ by one between add (you may insert after the last element) and remove/replace (the element must exist). Rejecting non-canonical indexes like `"01"` follows the RFC and avoids two spellings for one position.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'apply-patch-doc',
    title: 'Challenge: atomic JSON Patch',
    difficulty: 3,
    prompt: `Export \`applyPatchDoc(doc, ops)\` supporting \`add\`, \`remove\`, \`replace\` and \`test\` on nested objects **and arrays** (use the given \`splitPointer\`). Rules as in this lesson: arrays accept \`"-"\` for add only, canonical indexes, bounds as in \`applyArrayOp\`; object members follow \`applyOp\`; \`test\` compares with RFC equality as in \`testValue\` (object key order ignored) at an existing path. Walking through an array uses only canonical in-range indexes. Simplification: the root path \`""\` is not supported for add/replace/remove (report \`path not found\`), although the RFC allows replacing the whole document.

Return \`{ ok: true, doc }\` with a new document when every op succeeds. On the first failure return \`{ ok: false, index, error }\` where \`index\` is the failing op's position and \`error\` is \`'test failed'\`, \`'path not found'\`, \`'bad index'\` or \`'bad op'\`. The input \`doc\` must never be modified.

\`\`\`js
${SPLIT}
\`\`\``,
    starter: SPLIT + '\n\n' + S('applyPatchDoc(doc, ops)'),
    solution: SPLIT + `

const MISSING = Symbol('missing');
// Arrays only have canonical, in-range index members ("length" and "01" are not members).
function child(cur, key) {
  if (cur === null || typeof cur !== 'object') return MISSING;
  if (Array.isArray(cur)) return /^(0|[1-9][0-9]*)$/.test(key) && Number(key) < cur.length ? cur[Number(key)] : MISSING;
  return Object.hasOwn(cur, key) ? cur[key] : MISSING;
}
// RFC 6902 equality: object members regardless of order, arrays element by element.
function deepEqual(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
}

function step(root, op) {
  if (!['add', 'remove', 'replace', 'test'].includes(op.op)) return 'bad op';
  const keys = splitPointer(op.path);
  if (op.op === 'test') {
    let cur = root;
    for (const key of keys) {
      cur = child(cur, key);
      if (cur === MISSING) return 'path not found';
    }
    return deepEqual(cur, op.value) ? null : 'test failed';
  }
  const last = keys.pop();
  if (last === undefined) return 'path not found';
  let parent = root;
  for (const key of keys) {
    parent = child(parent, key);
    if (parent === MISSING) return 'path not found';
  }
  if (parent === null || typeof parent !== 'object') return 'path not found';
  if (Array.isArray(parent)) {
    if (op.op === 'add' && last === '-') { parent.push(structuredClone(op.value)); return null; }
    if (!/^(0|[1-9][0-9]*)$/.test(last)) return 'bad index';
    const i = Number(last);
    if (op.op === 'add') { if (i > parent.length) return 'bad index'; parent.splice(i, 0, structuredClone(op.value)); return null; }
    if (i >= parent.length) return 'bad index';
    if (op.op === 'remove') parent.splice(i, 1); else parent[i] = structuredClone(op.value);
    return null;
  }
  if (op.op !== 'add' && !Object.hasOwn(parent, last)) return 'path not found';
  if (op.op === 'remove') delete parent[last]; else parent[last] = structuredClone(op.value);
  return null;
}

export function applyPatchDoc(doc, ops) {
  const out = structuredClone(doc);
  for (let index = 0; index < ops.length; index++) {
    const error = step(out, ops[index]);
    if (error) return { ok: false, index, error };
  }
  return { ok: true, doc: out };
}`,
    tests: [
      t('the worked example', `${has('applyPatchDoc')} const out = mod.applyPatchDoc({ title: 'Ship', tags: ['ops'] }, [{ op: 'add', path: '/tags/-', value: 'urgent' }, { op: 'test', path: '/title', value: 'Ship' }, { op: 'replace', path: '/title', value: 'Ship v2' }]); assert.deepStrictEqual(out, { ok: true, doc: { title: 'Ship v2', tags: ['ops', 'urgent'] } });`),
      t('failed test leaves the input untouched', `${has('applyPatchDoc')} const doc = { status: 'closed', assignee: null, tags: ['a'] }; const out = mod.applyPatchDoc(doc, [{ op: 'add', path: '/tags/0', value: 'x' }, { op: 'test', path: '/status', value: 'open' }, { op: 'replace', path: '/assignee', value: 7 }]); assert.deepStrictEqual(out, { ok: false, index: 1, error: 'test failed' }); assert.deepStrictEqual(doc, { status: 'closed', assignee: null, tags: ['a'] });`),
      t('nested arrays and objects', `${has('applyPatchDoc')} const doc = { items: [{ sku: 'a', qty: 1 }, { sku: 'b', qty: 2 }] }; const out = mod.applyPatchDoc(doc, [{ op: 'replace', path: '/items/1/qty', value: 5 }, { op: 'remove', path: '/items/0' }, { op: 'add', path: '/items/0/note', value: null }]); assert.deepStrictEqual(out, { ok: true, doc: { items: [{ sku: 'b', qty: 5, note: null }] } }); assert.equal(doc.items.length, 2);`),
      t('errors carry the failing index', `${has('applyPatchDoc')} assert.deepStrictEqual(mod.applyPatchDoc({ a: [1] }, [{ op: 'remove', path: '/a/1' }]), { ok: false, index: 0, error: 'bad index' }); assert.deepStrictEqual(mod.applyPatchDoc({ a: 1 }, [{ op: 'replace', path: '/a', value: 2 }, { op: 'replace', path: '/b', value: 1 }]), { ok: false, index: 1, error: 'path not found' }); assert.deepStrictEqual(mod.applyPatchDoc({}, [{ op: 'copy', path: '/a', from: '/b' }]), { ok: false, index: 0, error: 'bad op' });`),
      t('add inserts at an array index without replacing', `${has('applyPatchDoc')} assert.deepStrictEqual(mod.applyPatchDoc({ tags: ['a', 'b'] }, [{ op: 'add', path: '/tags/1', value: 'x' }]), { ok: true, doc: { tags: ['a', 'x', 'b'] } }); assert.deepStrictEqual(mod.applyPatchDoc({ tags: ['a'] }, [{ op: 'test', path: '/tags/1', value: null }]), { ok: false, index: 0, error: 'path not found' });`),
      t('values are copied in', `${has('applyPatchDoc')} const value = { n: 1 }; const out = mod.applyPatchDoc({}, [{ op: 'add', path: '/x', value }]); value.n = 99; assert.equal(out.doc.x.n, 1);`),
      t('test on missing path', `${has('applyPatchDoc')} assert.deepStrictEqual(mod.applyPatchDoc({ a: 1 }, [{ op: 'test', path: '/b', value: null }]), { ok: false, index: 0, error: 'path not found' }); assert.deepStrictEqual(mod.applyPatchDoc({ tags: ['a'] }, [{ op: 'test', path: '/tags/length', value: 1 }]), { ok: false, index: 0, error: 'path not found' });`),
      t('test ignores key order', `${has('applyPatchDoc')} const out = mod.applyPatchDoc({ owner: { id: 7, team: 'ops' }, n: 1 }, [{ op: 'test', path: '/owner', value: { team: 'ops', id: 7 } }, { op: 'replace', path: '/n', value: 2 }]); assert.deepStrictEqual(out, { ok: true, doc: { owner: { id: 7, team: 'ops' }, n: 2 } });`),
      t('input is never modified', `${has('applyPatchDoc')} const freeze = (v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; }; const doc = freeze({ a: { b: [1, 2] } }); const out = mod.applyPatchDoc(doc, [{ op: 'remove', path: '/a/b/0' }, { op: 'add', path: '/a/c', value: 3 }]); assert.deepStrictEqual(out, { ok: true, doc: { a: { b: [2], c: 3 } } });`),
    ],
    hints: ['Deep-copy once, then apply each op to the copy in place.', 'Write one `step(root, op)` that returns an error string or null.', 'Branch on `Array.isArray(parent)` after walking to the parent.'],
    explanation: 'Atomicity comes almost for free from copy-then-apply: a failure simply returns before the copy escapes. Returning the failing index lets the API answer precisely (409 for a failed test or a missing path, 422 for a bad op) instead of with a generic error. Copying values on the way in keeps the stored document independent of the request body.',
    skills: ['data-transformation', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-half-applied',
    title: 'A failed patch still renamed the task',
    prompt: 'A patch `[replace /title, test /status = "open"]` fails its test, and the API answers 409. But the stored task is now renamed. (`applyOne` is correct.) Click the line that causes it.',
    code: code`
      function applyPatchDoc(stored, ops) {
        const doc = stored;
        for (const op of ops) {
          const error = applyOne(doc, op);
          if (error) return { ok: false, error };
        }
        return { ok: true, doc };
      }
    `,
    bugLines: [2],
    hints: ['Which object does `applyOne` modify?'],
    explanation: 'Line 2 aliases the stored document instead of copying it, so the first operation mutates the stored task before the second one fails. `const doc = structuredClone(stored)` makes failure a no-op.',
    skills: ['debugging', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-guarded-assign',
    title: 'Assign it to me if it is still open',
    prompt: 'Arrange the lines into a function building the JSON Patch body that assigns the ticket to `userId` only if nobody is assigned yet.',
    lines: [
      'function claimPatch(userId) {',
      '  return [',
      "    { op: 'test', path: '/assigneeId', value: null },",
      "    { op: 'replace', path: '/assigneeId', value: userId },",
      '  ];',
      '}',
    ],
    distractors: ["    { op: 'add', path: '/assigneeId', value: null },"],
    hints: ['The precondition goes first, so it runs before the change.'],
    explanation: 'Test first, change last: if someone claimed the ticket in the meantime, the test fails and the whole patch fails, so nothing is reassigned. The distractor would *write* null instead of checking for it, quietly un-assigning the current owner.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-ops',
    title: 'Operation → effect',
    prompt: 'Doc: `{ "tags": ["a", "b"], "notes": "x" }`. Match each operation to its result.',
    pairs: [
      ['`add /tags/-` value "c"', 'tags become a, b, c'],
      ['`add /tags/0` value "c"', 'tags become c, a, b'],
      ['`remove /tags/0`', 'tags become b'],
      ['`replace /notes` value null', 'notes is stored as null'],
      ['`replace /due` value "2026-12-01"', 'fails: the member does not exist'],
      ['`test /notes` value "y"', 'fails: the value differs'],
    ],
    hints: ['`-` means "after the last element".'],
    explanation: 'Add inserts (or appends with `-`), remove deletes and shifts, replace needs an existing member and can store null, and test only checks.',
    skills: ['http-semantics'],
  }),
  writtenEx({
    slug: 'explain-atomic-patch',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: atomic JSON Patch',
    prompt: 'In 2–3 sentences, explain what makes applying a JSON Patch atomic, and what a failed `test` operation means for the rest of the patch.',
    solution: 'Every operation runs in order on a deep copy, and the copy replaces the stored document only when all of them succeed, so a failure anywhere leaves the original exactly as it was. A failed test is a precondition that did not hold: the whole patch fails, and the API answers 409 with the failing index.',
    rubric: [
      { id: 'copy-then-swap', label: 'Apply every op to a copy and keep it only when all succeed; the original is never half-patched.' },
      { id: 'test-why', label: 'A failed test fails the whole patch, because it is the client\'s "only if nobody changed it" precondition.' },
    ],
    hints: ['Where do the operations run, and when does the result replace the stored document?'],
    explanation: 'All-or-nothing is part of the JSON Patch contract, and copy-then-apply is the simplest way to honour it.',
    skills: ['http-semantics', 'immutability'],
  }),
]);

// ---------- Lesson 6: action endpoints ----------

const ACTIONS_DOC = `\`\`\`js
const actions = {
  submit:  { from: ['draft', 'rejected'], to: 'submitted' },
  approve: { from: ['submitted'], to: 'approved', roles: ['manager'] },
  reject:  { from: ['submitted'], to: 'rejected', roles: ['manager'] },
  cancel:  { from: ['draft', 'submitted'], to: 'cancelled' },
};
\`\`\``;
const ACTIONS = "{ submit: { from: ['draft', 'rejected'], to: 'submitted' }, approve: { from: ['submitted'], to: 'approved', roles: ['manager'] }, reject: { from: ['submitted'], to: 'rejected', roles: ['manager'] }, cancel: { from: ['draft', 'submitted'], to: 'cancelled' } }";
const ACTIONS_OBJ = { submit: { from: ['draft', 'rejected'], to: 'submitted' }, approve: { from: ['submitted'], to: 'approved', roles: ['manager'] }, reject: { from: ['submitted'], to: 'rejected', roles: ['manager'] }, cancel: { from: ['draft', 'submitted'], to: 'cancelled' } };

const actionEndpoints = lesson('action-endpoints', 'When PATCH Is the Wrong Tool', `
## Status is not a field

A status change is rarely "just a field". Approving an expense must check the approver's role, stamp \`approvedAt\`/\`approvedBy\`, notify the submitter and maybe start a payout. If clients can \`PATCH { "status": "approved" }\`, every one of those rules has to be re-checked inside a generic update path, and sooner or later one is forgotten.

The common alternative is an **action endpoint** per transition:

\`\`\`
POST /expenses/5/submit
POST /expenses/5/approve
POST /expenses/5/cancel
\`\`\`

Each one names the business operation, has its own authorization and preconditions, and owns its side effects. PATCH stays for plain data fields, and the field policy marks \`status\` as not writable. (State machines themselves are covered in *Project: Task Tracker API*. This lesson is about the **API shape** around them.)

${ACTIONS_DOC}

### Worked example: an action handler

\`\`\`js
const name = req.params.action;
if (!Object.hasOwn(actions, name)) return res.status(404).json(...);   // unknown name → 404
const action = actions[name];
const record = repo.get(id);                                            // missing → 404
if (record.status === action.to) return res.status(200).json(record);   // already there → 200
if (!action.from.includes(record.status))                               // wrong state → 409
  return res.status(409).json({ error: { code: 'invalid_transition', from: record.status, action: name } });
\`\`\`

Line by line: an unknown action name is a missing resource (404). Repeating an action that already happened (the client retried \`cancel\` after a timeout) returns the current record with 200, so a simple retry does not turn into a confusing 409. A transition from the wrong state is a **conflict with current state**: 409, with enough detail for the UI to explain it.

### When "already there" is not enough

The state check only recognises a retry when the target state is unique to this action: \`rejected\` can only be reached by \`reject\`, so "already rejected" really means "your reject already happened". If two actions lead to the same state, or someone else performed the action, a 200 hides that difference. It also cannot protect side effects that happen outside the database. An action that charges a card or sends a payout still needs an **idempotency key** (covered in *API Design & Data Contracts*), so a retry can return the original result instead of paying twice.

### Publishing is an action

A blog post's \`POST /posts/9/publish\` is the classic case. It is allowed from \`draft\` or \`in_review\`; it stamps \`published_at\` only the first time, so an unpublish and a later republish keep the original date and the archive never jumps; and a retried publish answers 200 with the post. Put the state check **inside the write**:

\`\`\`sql
UPDATE posts SET status = 'published', published_at = COALESCE(published_at, ?), updated_at = ?
WHERE id = ? AND status IN ('draft', 'in_review')
\`\`\`

Zero changed rows means "missing, or not allowed from its current state"; only then read the row to choose between 404, a retry's 200 and a 409. Reading the status first and writing later leaves a window in which an editor archives the post. These statuses follow the ${HOUSE_LINK}.

### Choosing the update shape

| situation | shape |
|---|---|
| edit a few plain fields from a form | PATCH (merge patch) |
| large resource, client sends what it has | PATCH + field mask |
| array element edits, preconditions | JSON Patch with \`test\` |
| business transition with rules and side effects | action endpoint |
| replace the whole document (settings import) | PUT |

### Common mistakes

- Accepting \`status\` in PATCH "for admins only". It still bypasses the transition rules.
- Answering 400 for a wrong-state transition. The request is well-formed; it conflicts with current state (409).
- Erroring on a retried action that already took effect, which turns a network timeout into a user-visible failure.
- Writing the side effect (an email, a payout) before the state change has committed.
`, [
  quiz({
    slug: 'quiz-wrong-state',
    prompt: '`POST /expenses/5/approve` arrives, but expense 5 is still a `draft`. Which status code fits best?',
    options: ['409 Conflict', '400 Bad Request', '404 Not Found', '422 Unprocessable Content'],
    answer: 0,
    hints: ['The request is well-formed. What does it disagree with?'],
    explanation: 'The request is valid but conflicts with the current state of the resource, which is what 409 means. Include the current state and the attempted action in the body so the UI can explain. 422 would describe a body that failed validation, which is not what happened.',
    skills: ['http-semantics', 'error-contracts'],
  }),
  fnEx({
    slug: 'allowed-actions',
    title: 'Which buttons to show',
    prompt: `Export \`allowedActions(actions, status, role)\`: the sorted names of actions whose \`from\` includes \`status\` and whose \`roles\` (when present) include \`role\`.

${ACTIONS_DOC}`,
    fn: 'allowedActions',
    starter: S('allowedActions(actions, status, role)'),
    solution: `export function allowedActions(actions, status, role) {
  return Object.keys(actions).filter((name) => {
    const a = actions[name];
    return a.from.includes(status) && (a.roles === undefined || a.roles.includes(role));
  }).sort();
}`,
    cases: [
      { args: [ACTIONS_OBJ, 'draft', 'member'], expect: ['cancel', 'submit'] },
      { args: [ACTIONS_OBJ, 'submitted', 'member'], expect: ['cancel'] },
      { args: [ACTIONS_OBJ, 'submitted', 'manager'], expect: ['approve', 'cancel', 'reject'] },
      { args: [ACTIONS_OBJ, 'approved', 'manager'], expect: [] },
      { args: [ACTIONS_OBJ, 'rejected', 'member'], expect: ['submit'] },
    ],
    hints: ['Filter the action names by state, then by role.', '`Object.keys(actions).filter(...)`, then `.sort()`. An action without `roles` is open to every role.', 'Shape of the condition: `a.from.includes(status) && (a.roles === undefined || <role is listed>)`.'],
    explanation: 'The same action table drives both the buttons the UI renders and the checks the endpoint enforces, just like the field policy in the previous module.',
    skills: ['authorization'],
    reviewOf: ref(M, 'action-endpoints', 'action-handler'),
  }),
  codeEx({
    slug: 'action-handler',
    title: 'Challenge: POST /expenses/:id/:action',
    difficulty: 3,
    prompt: `Export \`makeActionHandler({ repo, actions, clock })\` returning a handler for \`POST /expenses/:id/:action\`:

1. Unknown action name (\`!Object.hasOwn(actions, name)\`) → \`404\` \`{ error: { code: 'unknown_action' } }\`.
2. Load \`repo.get(Number(req.params.id))\`; missing → \`404\` \`{ error: { code: 'not_found' } }\`.
3. If the action lists \`roles\` and \`req.user.role\` is not in it → \`403\` \`{ error: { code: 'forbidden' } }\`.
4. Already in the action's \`to\` state → \`200\` with the stored record, no write (a safe retry).
5. \`from\` does not include the status → \`409\` \`{ error: { code: 'invalid_transition', from: <status>, action: <name> } }\`.
6. Otherwise \`repo.update(id, { status: to, [to + 'At']: clock.now(), [to + 'By']: req.user.id })\` and \`200\` with the result.

${ACTIONS_DOC}

${RES_NOTE}`,
    starter: S('makeActionHandler({ repo, actions, clock })'),
    solution: `export function makeActionHandler({ repo, actions, clock }) {
  return (req, res) => {
    const name = req.params.action;
    if (!Object.hasOwn(actions, name)) return res.status(404).json({ error: { code: 'unknown_action' } });
    const action = actions[name];
    const id = Number(req.params.id);
    const record = repo.get(id);
    if (!record) return res.status(404).json({ error: { code: 'not_found' } });
    if (action.roles && !action.roles.includes(req.user.role)) return res.status(403).json({ error: { code: 'forbidden' } });
    if (record.status === action.to) return res.status(200).json(record);
    if (!action.from.includes(record.status)) {
      return res.status(409).json({ error: { code: 'invalid_transition', from: record.status, action: name } });
    }
    const changes = { status: action.to };
    changes[action.to + 'At'] = clock.now();
    changes[action.to + 'By'] = req.user.id;
    return res.status(200).json(repo.update(id, changes));
  };
}`,
    tests: (() => {
      const PRE = `${RES} const actions = ${ACTIONS}; const rows = new Map([[1, { id: 1, status: 'draft' }], [2, { id: 2, status: 'submitted' }], [3, { id: 3, status: 'cancelled' }], [4, { id: 4, status: 'approved' }]]); const repo = { writes: [], get(id) { return rows.has(id) ? { ...rows.get(id) } : null; }, update(id, p) { this.writes.push([id, p]); const n = { ...rows.get(id), ...p }; rows.set(id, n); return { ...n }; } }; const clock = { now: () => 1000 }; const run = async (id, action, role = 'member', uid = 9) => { const res = mkRes(); await mod.makeActionHandler({ repo, actions, clock })({ method: 'POST', params: { id: String(id), action }, body: {}, user: { id: uid, role } }, res); return res; };`;
      return [
        t('submit a draft', `${has('makeActionHandler')} ${PRE} const res = await run(1, 'submit'); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { id: 1, status: 'submitted', submittedAt: 1000, submittedBy: 9 });`),
        t('wrong state is a 409 with detail', `${has('makeActionHandler')} ${PRE} const res = await run(1, 'approve', 'manager'); assert.equal(res.statusCode, 409); assert.deepStrictEqual(res.body, { error: { code: 'invalid_transition', from: 'draft', action: 'approve' } }); assert.equal(repo.writes.length, 0);`),
        t('role check', `${has('makeActionHandler')} ${PRE} const res = await run(2, 'approve', 'member'); assert.equal(res.statusCode, 403); assert.equal(repo.writes.length, 0); const ok = await run(2, 'approve', 'manager', 4); assert.equal(ok.body.status, 'approved'); assert.equal(ok.body.approvedBy, 4);`),
        t('retry is safe', `${has('makeActionHandler')} ${PRE} const res = await run(3, 'cancel'); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { id: 3, status: 'cancelled' }); assert.equal(repo.writes.length, 0);`),
        t('role is checked before the retry shortcut', `${has('makeActionHandler')} ${PRE} const res = await run(4, 'approve', 'member'); assert.equal(res.statusCode, 403); assert.deepStrictEqual(res.body, { error: { code: 'forbidden' } });`),
        t('unknown action is reported before the lookup', `${has('makeActionHandler')} ${PRE} const res = await run(42, 'publish'); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'unknown_action' } });`),
        t('unknown action and missing record', `${has('makeActionHandler')} ${PRE} assert.deepStrictEqual((await run(1, 'toString')).body, { error: { code: 'unknown_action' } }); assert.equal((await run(1, 'publish')).statusCode, 404); assert.deepStrictEqual((await run(42, 'submit')).body, { error: { code: 'not_found' } }); assert.deepStrictEqual(await run(42, 'approve', 'member').then((r) => [r.statusCode, r.body]), [404, { error: { code: 'not_found' } }]);`),
      ];
    })(),
    hints: ['Check in the prompt\'s order; each check returns.', '`Object.hasOwn(actions, name)` keeps `toString` from looking like an action.', 'The "already there" check must come before the transition check, or a retried cancel would get a 409.'],
    explanation: 'Each check maps to a distinct, explainable response: unknown action, missing record, wrong role, already done, wrong state. The role check runs before the "already there" shortcut, so a member cannot learn anything (or get a 200) from an approve they are not allowed to make. Stamping who and when belongs to the action, not to a generic PATCH. For actions with external side effects, add an idempotency key on top.',
    skills: ['http-semantics', 'authorization'],
  }),
  spotEx({
    slug: 'spot-effect-first',
    title: 'Approval emails for failed approvals',
    prompt: 'Submitters sometimes get an "approved" email for an expense that is still `submitted`, after the database rejected the update (a constraint failed). Click the line that runs too early.',
    code: code`
      async function approve(id, user) {
        const expense = await repo.get(id);
        if (expense.status !== 'submitted') throw conflict(expense.status);
        await mailer.send(expense.ownerEmail, 'Your expense was approved');
        await repo.update(id, { status: 'approved', approvedBy: user.id });
        return repo.get(id);
      }
    `,
    bugLines: [4],
    hints: ['What if line 5 throws?'],
    explanation: 'Line 4 performs the side effect before the state change is stored. If the update fails, the email has already gone out. Send after the commit (or, more robustly, record an outbox row in the same transaction, as covered in *Background Jobs & Queues*).',
    skills: ['debugging', 'background-jobs'],
  }),
  writtenEx({
    slug: 'choose-update-shapes',
    title: 'Pick the update shape',
    difficulty: 2,
    prompt: `For each requirement, choose an update shape (PUT, merge PATCH, PATCH + field mask, JSON Patch, or an action endpoint), give the request you would send, and justify the choice in one or two sentences.

1. A user edits a project's name and description in a modal.
2. A mobile client reorders checklist items in a task and removes one, and must not clobber items another user added meanwhile.
3. A manager approves a purchase order; approval notifies finance.
4. A settings import page uploads a complete JSON settings document exported earlier.
5. A large CRM contact (80 fields) is edited by an integration that always sends the whole contact it has cached, but means to change only the phone number.`,
    starter: '1.\n\n2.\n\n3.\n\n4.\n\n5.\n',
    solution: `1. Merge PATCH /projects/:id with only the changed fields, e.g. {"description": "..."}. Plain fields from a form; minimal body avoids overwriting concurrent edits.
2. JSON Patch: [{op:"test", path:"/items/2/id", value:"i-77"}, {op:"remove", path:"/items/2"}, ...moves expressed as remove+add at indexes]. Array element operations with tests on ids so a concurrent insert that shifted indexes fails the test instead of removing the wrong item (or use item ids in a dedicated reorder endpoint).
3. Action endpoint POST /purchase-orders/:id/approve. It is a business transition with role checks, stamps (approvedBy/At) and a side effect; status is not writable via PATCH.
4. PUT /settings with the whole document. The body is a complete representation; anything missing should go back to defaults.
5. PATCH with a field mask: body = the cached contact, updateMask = "phone". The integration can keep sending what it has while the mask limits the write to one field; stale copies of the other 79 fields are ignored.`,
    rubric: [
      { id: 'form-merge', label: 'Uses a minimal merge PATCH for the modal and mentions not sending untouched fields.' },
      { id: 'array-ops', label: 'Uses JSON Patch (or a dedicated reorder endpoint) for the checklist and protects against shifted indexes with test ops or ids.' },
      { id: 'action', label: 'Uses an action endpoint for approval because of rules and side effects.' },
      { id: 'put', label: 'Uses PUT for the full settings import.' },
      { id: 'mask', label: 'Uses a field mask for the integration that sends the whole cached contact.' },
    ],
    hints: ['Ask for each case: who decides which fields change, and are there rules beyond validation?'],
    explanation: 'The shapes are not interchangeable styles. Each one answers "what changes, and under which rules" differently, so the requirement picks the shape.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-shape',
    title: 'Requirement → shape',
    prompt: 'Match each requirement to the update shape that fits it best.',
    pairs: [
      ['Cancel an order and refund it', 'action endpoint'],
      ['Change a user\'s display name', 'merge PATCH'],
      ['Append a tag only if version is still 4', 'JSON Patch with test'],
      ['Restore a full backup of a document', 'PUT'],
      ['Client sends a cached object, changes one field', 'PATCH with a field mask'],
    ],
    hints: ['Look for rules + side effects, preconditions, completeness, and "sends more than it changes".'],
    explanation: 'Business transitions go to actions; plain field edits go to merge PATCH; preconditions and array edits go to JSON Patch; complete documents go to PUT; "send more than you change" goes to masks.',
    skills: ['http-semantics'],
  }),
  flashcard({
    slug: 'card-retry-action',
    front: 'A client retries `POST /orders/9/cancel` after a timeout, but the first request already cancelled the order. What should the second request return?',
    back: '200 with the current (cancelled) order. The action already took effect, so repeating it is a no-op success, not a 409.',
    explanation: 'Treating "already in the target state" as success makes a simple retry harmless, as long as that state is only reachable through this action. Transitions from other wrong states still get 409, and actions with external side effects (refunds, payouts) still need an idempotency key.',
  }),
  stepsEx({
    slug: 'worked-void-invoice',
    title: 'Designing POST /invoices/:id/void',
    prompt: 'Finance wants to void sent invoices. Follow the design.',
    steps: [
      { text: 'Rules: only `sent` invoices can be voided (paid ones need a credit note instead), only finance admins may void, and voiding must record a reason and notify the customer.',
        question: 'Where does the reason go?',
        options: ['In the action body: `POST /invoices/7/void` with `{ "reason": "duplicate" }`', 'In a separate PATCH of a `voidReason` field, sent before calling the void action', 'In a query string'], answer: 0 },
      { text: 'The action owns its inputs: `{ reason }` is validated by the void endpoint (non-empty, max 500 chars). Splitting it into a separate PATCH would let a reason exist without a void, or a void without a reason.',
        question: 'A paid invoice gets a void request. Which response?',
        options: ['409 invalid_transition with from: "paid"', '400 validation_failed, because the body is not acceptable for a paid invoice', '200 with no change'], answer: 0 },
      { text: '409: the request is fine, but the state does not allow it. The error code tells the UI to suggest a credit note. Finally, write the state change and an outbox row for the customer email in one transaction. The email worker sends it after the commit.' },
    ],
    hints: ['An action endpoint owns its inputs, checks and side effects.'],
    explanation: 'Designing the action as one unit (inputs, role, precondition, state change, side effect) keeps every rule in one place. Splitting it across PATCH calls creates states the business never intended.',
    skills: ['http-semantics', 'background-jobs'],
  }),
  ticketActionTable,
  codeEx({
    slug: 'publish-post',
    title: 'Publish as a guarded action (real SQLite)',
    prompt: `Export \`publishPost(db, postId, now)\` for \`posts(id, status, published_at, updated_at)\`, where \`status\` is \`'draft' | 'in_review' | 'published' | 'archived'\`. \`db\` is a real \`node:sqlite\` \`DatabaseSync\`. Return \`{ status, body }\`:

1. Run ONE guarded \`UPDATE\` that sets \`status = 'published'\`, \`published_at = COALESCE(published_at, now)\` and \`updated_at = now\`, only where the id matches **and** the status is \`draft\` or \`in_review\`.
2. One row changed → \`200\` with the stored row \`{ id, status, published_at, updated_at }\`.
3. No row changed → read the row: missing → \`404\` \`{ error: { code: 'not_found' } }\`; already \`published\` → \`200\` with the row (a retry; nothing is written); otherwise → \`409\` \`{ error: { code: 'invalid_transition', from: <status> } }\`.

Use placeholders for every value.`,
    starter: S('publishPost(db, postId, now)'),
    solution: `export function publishPost(db, postId, now) {
  const info = db.prepare(
    "UPDATE posts SET status = 'published', published_at = COALESCE(published_at, ?), updated_at = ? WHERE id = ? AND status IN ('draft', 'in_review')"
  ).run(now, now, postId);
  const row = db.prepare('SELECT id, status, published_at, updated_at FROM posts WHERE id = ?').get(postId);
  if (info.changes === 1) return { status: 200, body: { ...row } };
  if (!row) return { status: 404, body: { error: { code: 'not_found' } } };
  if (row.status === 'published') return { status: 200, body: { ...row } };
  return { status: 409, body: { error: { code: 'invalid_transition', from: row.status } } };
}`,
    tests: (() => {
      const SEED = `${DB} db.exec("CREATE TABLE posts(id INTEGER PRIMARY KEY, status TEXT NOT NULL CHECK(status IN ('draft','in_review','published','archived')), published_at INTEGER, updated_at INTEGER NOT NULL); INSERT INTO posts VALUES (1,'draft',NULL,10),(2,'in_review',NULL,10),(3,'published',50,50),(4,'archived',30,40),(5,'draft',5,20);"); const row = (id) => plain(db.prepare('SELECT id, status, published_at, updated_at FROM posts WHERE id = ?').get(id));`;
      return [
        t('publishes a draft and stamps the first publish', `${has('publishPost')} ${SEED} const res = mod.publishPost(db, 1, 100); assert.equal(res.status, 200); assert.deepStrictEqual(plain(res.body), { id: 1, status: 'published', published_at: 100, updated_at: 100 }); assert.deepStrictEqual(row(1), { id: 1, status: 'published', published_at: 100, updated_at: 100 }); assert.equal(mod.publishPost(db, 2, 110).body.published_at, 110);`),
        t('republishing keeps the original published_at', `${has('publishPost')} ${SEED} const res = mod.publishPost(db, 5, 100); assert.equal(res.status, 200); assert.deepStrictEqual(row(5), { id: 5, status: 'published', published_at: 5, updated_at: 100 });`),
        t('a retry answers 200 and writes nothing', `${has('publishPost')} ${SEED} const res = mod.publishPost(db, 3, 100); assert.equal(res.status, 200); assert.deepStrictEqual(plain(res.body), { id: 3, status: 'published', published_at: 50, updated_at: 50 }); assert.deepStrictEqual(row(3), { id: 3, status: 'published', published_at: 50, updated_at: 50 });`),
        t('wrong state is a 409, missing is a 404', `${has('publishPost')} ${SEED} assert.deepStrictEqual(mod.publishPost(db, 4, 100), { status: 409, body: { error: { code: 'invalid_transition', from: 'archived' } } }); assert.deepStrictEqual(row(4), { id: 4, status: 'archived', published_at: 30, updated_at: 40 }); assert.deepStrictEqual(mod.publishPost(db, 99, 100), { status: 404, body: { error: { code: 'not_found' } } });`),
        t('the state check is part of the write (an editor archives first)', `${has('publishPost')} ${SEED} const orig = db.prepare.bind(db); let fired = false; db.prepare = (sql) => { if (/^\\s*UPDATE/i.test(sql) && !fired) { fired = true; orig("UPDATE posts SET status = 'archived' WHERE id = 1").run(); } return orig(sql); }; const res = mod.publishPost(db, 1, 100); assert.deepStrictEqual(res, { status: 409, body: { error: { code: 'invalid_transition', from: 'archived' } } }); assert.equal(row(1).status, 'archived', 'a post archived between the read and the write must stay archived');`),
        t('values are bound, not concatenated', `${has('publishPost')} ${SEED} const sqls = []; const orig = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig(sql); }; mod.publishPost(db, 2, 4242); assert.ok(sqls.every((s) => !/4242|\\b2\\b/.test(s)), 'use placeholders: ' + sqls.join(' | '));`),
      ];
    })(),
    hints: [
      'Write first, read second: the `UPDATE` with `status IN (...)` in its `WHERE` is the whole state check.',
      '`COALESCE(published_at, ?)` keeps an existing date and fills an empty one. `run(...).changes` says whether the guarded write happened.',
      'Only after zero changes, read the row to choose the answer: missing → 404, already published → 200, anything else → 409 with its status.',
    ],
    explanation: 'The guarded `UPDATE` makes "check the state" and "change the state" one atomic step, so an editor archiving the post at the same moment can never be overwritten. `COALESCE` keeps the first publication date across unpublish and republish. Reading the row only to explain a refusal gives the house answers: 404 for missing, 200 for a retry that already took effect, 409 for a state that does not allow publishing.',
    skills: ['sql-transactions', 'http-semantics'],
  }),
  reviewEx({
    slug: 'review-publish-endpoint',
    tier: 'core',
    title: 'Review: a publish endpoint',
    prompt: 'This PR adds `POST /posts/:id/publish`. Posts may be published from `draft` or `in_review`; `published_at` records the first publication; subscribers get an email. Flag each problem and tag it.',
    code: code`
      export function publish({ db, mailer, now }) {
        return async (req, res) => {
          const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(Number(req.params.id));
          if (!post) return res.status(404).json({ error: { code: 'not_found' } });
          if (!['draft', 'in_review'].includes(post.status)) {
            return res.status(400).json({ error: { code: 'invalid_transition', from: post.status } });
          }
          await mailer.notifySubscribers(post.id);
          db.prepare("UPDATE posts SET status = 'published', published_at = ? WHERE id = ?").run(now(), post.id);
          return res.status(200).json({ ...post, status: 'published' });
        };
      }
    `,
    issues: [
      { match: 'res.status(400)', category: 'bug', note: 'A transition the current state does not allow is a 409 `invalid_transition`; the request itself is well-formed. Also, a post that is already published should get 200 (a retry), not an error.' },
      { match: 'await mailer.notifySubscribers', category: 'bug', note: 'The email goes out before the state change is stored. If the UPDATE fails, subscribers were told about a post that is not published; write an outbox row in the same transaction instead.' },
      { match: "published_at = ? WHERE id = ?", category: 'bug', note: 'The write has no state guard (`AND status IN (\'draft\', \'in_review\')`), so an editor who archived the post after the read is overwritten, and `published_at = ?` replaces the first publication date on every republish (`COALESCE(published_at, ?)`).' },
    ],
    explanation: 'The fix is the lesson\'s shape: one guarded `UPDATE` with `COALESCE`, then read the row only to choose between 200, 404 and 409, and an outbox row instead of a direct email.',
    skills: ['code-reading', 'http-semantics'],
  }),
  writtenEx({
    slug: 'explain-action-endpoints',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: action endpoints for transitions',
    prompt: 'In 2–3 sentences, explain why a status change such as approve or publish gets its own action endpoint instead of a PATCH of `status`, and what the endpoint answers for a retry and for a wrong state.',
    solution: 'A transition has its own role check, stamps and side effects, so one endpoint such as POST /posts/9/publish owns them in one place, and PATCH never accepts status. A retry that finds the record already in the target state answers 200 with it, and a state that does not allow the move answers 409.',
    rubric: [
      { id: 'why-action', label: 'Why: transitions carry rules, stamps and side effects that a generic PATCH path would have to re-check and eventually forgets.' },
      { id: 'retry-wrong-state', label: 'Retry of an action that already happened → 200 with the record; wrong state → 409 with the current state.' },
    ],
    hints: ['What does a transition carry that a plain field does not?'],
    explanation: 'Action endpoints keep each business operation in one place and make retries harmless.',
    skills: ['http-semantics'],
  }),
]);

export default module_(M, 'JSON Patch & Action Endpoints', [jsonPatchOps, actionEndpoints]);
