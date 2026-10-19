import { code } from '../_lib.mjs';
import { suiteEx } from './_suite.mjs';

// Write-the-test drills appended to late data-shaping lessons.

export const groupBySuite = suiteEx({
  slug: 'test-group-by',
  title: 'Write the groupBy tests',
  skills: ['testing', 'data-transformation'],
  contract: code`
    Candidate signature: \`groupBy(records, key)\`. It returns an object that maps each distinct value of \`record[key]\` to an ARRAY of the records with that value.
    - Records keep their input order inside each group.
    - Every record appears, including ones whose key value is falsy, such as \`0\` or \`''\`.
    - The group arrays hold the original record objects, not copies.
    - The input array must not be mutated or reordered.
    - An empty input gives \`{}\`.
  `,
  solution: code`
    import assert from 'node:assert/strict';

    export function verify(candidate) {
      const rows = [
        { id: 1, team: 'red' },
        { id: 2, team: 'blue' },
        { id: 3, team: 'red' },
        { id: 4, team: 0 },
      ];
      const before = JSON.stringify(rows);
      const out = candidate(rows, 'team');
      assert.deepStrictEqual(out, { red: [rows[0], rows[2]], blue: [rows[1]], 0: [rows[3]] });
      assert.strictEqual(out.red[0], rows[0]);
      assert.equal(JSON.stringify(rows), before);
      assert.deepStrictEqual(candidate([], 'team'), {});
    }
  `,
  candidates: [
    ['accepts a reduce-based groupBy', '(records, key) => records.reduce((acc, r) => { (acc[r[key]] ??= []).push(r); return acc; }, {})', true],
    ['accepts a loop-based groupBy', '(records, key) => { const out = {}; for (const r of records) { if (!out[r[key]]) out[r[key]] = []; out[r[key]].push(r); } return out; }', true],
    ['detects an index that keeps only the last record per value', '(records, key) => records.reduce((acc, r) => { acc[r[key]] = [r]; return acc; }, {})', false],
    ['detects groups built in reverse order', '(records, key) => records.reduceRight((acc, r) => { (acc[r[key]] ??= []).push(r); return acc; }, {})', false],
    ['detects skipping records whose key value is falsy', '(records, key) => { const out = {}; for (const r of records) { if (!r[key]) continue; (out[r[key]] ??= []).push(r); } return out; }', false],
    ['detects sorting the caller\'s array in place', "(records, key) => { records.sort((a, b) => String(a[key]).localeCompare(String(b[key]))); const out = {}; for (const r of records) (out[r[key]] ??= []).push(r); return out; }", false],
  ],
  hints: [
    'Start with a fixture where one value appears twice. Without that, "keep the last record" looks correct.',
    'Include a record whose key value is 0, and snapshot the input with JSON.stringify before the call so you can compare it afterward.',
    'Compare the whole result with deepStrictEqual against an object built from the original rows, e.g. `{ red: [rows[0], rows[2]], ... }`.',
  ],
  explanation:
    'Each part of the fixture targets a plausible bug. A repeated team catches last-wins indexing and reversed group order. The record with team `0` catches truthiness checks used where an existence check was needed. The JSON snapshot catches in-place sorting, which still returns correct groups because sort is stable, so only checking the input reveals it. The empty-input assertion covers the base case of the accumulator.',
});

export const toggleSuite = suiteEx({
  slug: 'test-toggle-todo',
  title: 'Write the toggleTodo immutability tests',
  skills: ['testing', 'immutability'],
  contract: code`
    Candidate signature: \`toggleTodo(todos, id)\`, where todos look like \`{ id, text, done }\`.
    - It returns a NEW array.
    - The todo whose \`id\` matches is replaced by a NEW object with \`done\` flipped (true → false, false → true) and every other field kept.
    - All other todos are the SAME object references as in the input.
    - Neither the input array nor any todo object is mutated.
    - An unknown id returns a new array holding the same todos.
  `,
  solution: code`
    import assert from 'node:assert/strict';

    export function verify(candidate) {
      const a = { id: 1, text: 'write', done: false };
      const b = { id: 2, text: 'ship', done: true };
      const todos = [a, b];
      const snapshot = JSON.stringify(todos);

      const out = candidate(todos, 1);
      assert.deepStrictEqual(out, [{ id: 1, text: 'write', done: true }, b]);
      assert.notStrictEqual(out, todos);
      assert.notStrictEqual(out[0], a);
      assert.strictEqual(out[1], b);
      assert.equal(JSON.stringify(todos), snapshot);

      assert.equal(candidate(todos, 2)[1].done, false);

      const none = candidate(todos, 99);
      assert.deepStrictEqual(none, todos);
      assert.notStrictEqual(none, todos);
    }
  `,
  candidates: [
    ['accepts the map + spread implementation', '(todos, id) => todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t))', true],
    ['accepts a loop + Object.assign implementation', '(todos, id) => { const out = []; for (const t of todos) out.push(t.id === id ? Object.assign({}, t, { done: !t.done }) : t); return out; }', true],
    ['detects mutating the matching todo object', '(todos, id) => todos.map((t) => { if (t.id === id) t.done = !t.done; return t; })', false],
    ['detects returning the same array after replacing in place', '(todos, id) => { const i = todos.findIndex((t) => t.id === id); if (i >= 0) todos[i] = { ...todos[i], done: !todos[i].done }; return todos; }', false],
    ['detects setting done to true instead of flipping it', '(todos, id) => todos.map((t) => (t.id === id ? { ...t, done: true } : t))', false],
    ['detects dropping the other fields of the toggled todo', '(todos, id) => todos.map((t) => (t.id === id ? { id: t.id, done: !t.done } : t))', false],
    ['detects needlessly copying every untouched todo', '(todos, id) => todos.map((t) => (t.id === id ? { ...t, done: !t.done } : { ...t }))', false],
  ],
  hints: [
    'Keep references to the original todo objects in variables so you can compare identities with strictEqual and notStrictEqual.',
    'Toggle a todo that starts as done: true as well. A "set to true" bug only shows up when the value has to flip the other way.',
    'Snapshot the input with JSON.stringify before calling, then compare afterward to catch mutation.',
  ],
  explanation:
    'Immutability contracts have three observable parts: the returned containers are new, the original values are unchanged, and untouched elements keep their identity. Checking only the returned values would accept the mutating candidates. `notStrictEqual` on the array and the toggled todo, `strictEqual` on the untouched todo, and the JSON snapshot each rule out a different class of bug. Toggling a todo that is already done catches the "always set true" shortcut.',
});
