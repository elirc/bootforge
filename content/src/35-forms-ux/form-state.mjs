import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';

const C = 'forms-ux/form-state';

// ---------------------------------------------------------------- Lesson 1

const shape = lesson('state-shape', 'Values, Paths and Input Coercion', `
## What a form actually stores

A form looks like a set of boxes on screen, but underneath it is **data**. A good form model keeps two copies of that data:

- \`initialValues\`: what the form started with (an empty signup, or the record loaded for editing).
- \`values\`: what the user has typed so far.

Keeping both lets you answer the questions every form UI asks: *Has anything changed?* (enable "Save", warn before leaving), *What changed?* (send a small PATCH), and *Reset* (copy \`initialValues\` back).

Real forms are nested. A checkout has \`shipping.address.city\` and a list of \`items\`. Inputs name these with **paths** such as \`name="shipping.address.city"\` or \`name="items.0.qty"\`. Two small helpers, \`getIn\` and \`setIn\`, read and write a value by path.

### Worked example

\`\`\`js
function setIn(obj, path, value) {
  const [key, ...rest] = path.split('.');
  const current = obj ?? {};
  const copy = Array.isArray(current) ? current.slice() : { ...current };
  copy[key] = rest.length ? setIn(current[key], rest.join('.'), value) : value;
  return copy;
}
setIn({ a: { b: 1, c: 2 } }, 'a.b', 9); // { a: { b: 9, c: 2 } }
\`\`\`

1. Split off the first key, \`'a'\`.
2. Copy the current level (an array stays an array).
3. If more path remains, recurse into \`current.a\` with \`'b'\`; otherwise assign.
4. Only the objects along the path are copied. \`c\` and any sibling branches are shared, which is cheap and lets change detection compare references.

### Inputs give you strings

The browser hands you \`input.value\` as a **string**, even for \`type="number"\`. An empty number box is \`""\`, not \`0\`. Checkboxes report \`checked\` (a boolean), and a multi-select gives a list of selected values. Coerce at the edge, in one place, so the rest of your code sees real types.

### Common mistakes

- Mutating \`values\` in place, so \`initialValues\` silently changes too and "Reset" does nothing.
- Treating \`Number("")\` (which is \`0\`) as a real answer. Empty means "not answered", usually \`null\`.
- Reading \`input.value\` for a checkbox. It is the constant \`"on"\`; you want \`checked\`.
`, [
  quiz({
    slug: 'quiz-why-initial',
    prompt: 'Why does a form model keep `initialValues` separately from `values`?',
    options: [
      'To detect changes, build a minimal update, and reset the form',
      'Because browsers require two copies of every field for native validation',
      'So the form can be submitted twice',
      'To store the error messages',
    ],
    answer: 0,
    hints: ['Think about the "Save" button that is only enabled after you edit something.'],
    explanation: 'Comparing `values` against `initialValues` tells you whether the form is dirty and exactly which fields changed. Reset is just copying `initialValues` back. None of this is possible once the original data is overwritten.',
  }),
  outputEx({
    slug: 'output-strings-everywhere',
    prompt: 'These are the raw values a browser would give you from a number input, an empty number input, and a checkbox. Predict the output.',
    code: code`
      const qty = '3';
      const empty = '';
      const checkboxValue = 'on';
      console.log(qty + 1);
      console.log(Number(empty));
      console.log(empty === '' ? null : Number(empty));
      console.log(Boolean('false'));
      console.log(checkboxValue === 'on');`,
    hints: ['`+` with a string concatenates.', 'Any non-empty string is truthy.'],
    explanation: '`"3" + 1` concatenates to `"31"` because input values are strings. `Number("")` is `0`, which would silently turn "no answer" into a real zero, so coercion code checks for the empty string first. `Boolean("false")` is `true` because the string is not empty, and a checkbox\'s `value` is `"on"` whether it is checked or not.',
  }),
  stepsEx({
    slug: 'worked-set-in',
    title: 'Writing a nested field by path',
    prompt: 'Trace `setIn(values, "address.city", "Lyon")` where `values = { name: "Ada", address: { city: "Paris", zip: "75001" } }`.',
    steps: [
      { text: 'The path splits into `key = "address"` and `rest = ["city"]`. The top level is copied: `{ ...values }`.',
        question: 'What is the recursive call?', options: ['`setIn(values.address, "city", "Lyon")`', '`setIn(values, "city", "Lyon")`', '`setIn(values.name, "address", "Lyon")`'], answer: 0 },
      { text: 'Because `rest` is not empty, the copy\'s `address` becomes `setIn(values.address, "city", "Lyon")`. Inside, `key = "city"` and `rest` is empty, so the copy of the address gets `city = "Lyon"`.',
        question: 'After the call, is `result.address === values.address`?', options: ['No, the address was copied', 'Yes, it is the same object', 'It depends on the zip'], answer: 0 },
      { text: 'The address object was copied because something inside it changed. Now compare a branch that did not change.',
        question: 'Is `result.name === values.name`, and is `values.address.city` still `"Paris"`?', options: ['Yes and yes', 'Yes, but the city is now "Lyon"', 'No and no'], answer: 0 },
      { text: 'Result: `{ name: "Ada", address: { city: "Lyon", zip: "75001" } }`. The original is untouched, only objects on the path were copied, and everything else is shared. That is what makes "has this changed?" checks cheap.' },
    ],
    hints: ['Only the objects along the path get copied.'],
    explanation: 'Immutable path updates copy one object per path segment and share everything else. The original `values` survives untouched, which keeps `initialValues` safe and lets UI code detect changes by reference.',
    skills: ['immutability'],
  }),
  drill({
    slug: 'get-in', title: 'Read a field by path', difficulty: 1,
    prompt: 'Export `getIn(obj, path, fallback)`. `path` is a dotted string such as `"address.city"` or `"items.1.qty"` (numeric segments index arrays). Return the value at that path, or `fallback` when any step is missing (`undefined` or `null` along the way).',
    fn: 'getIn', params: 'obj, path, fallback',
    sol: code`
      export function getIn(obj, path, fallback) {
        let cur = obj;
        for (const key of path.split('.')) {
          if (cur === null || cur === undefined) return fallback;
          cur = cur[key];
        }
        return cur === undefined ? fallback : cur;
      }`,
    cases: [
      [[{ address: { city: 'Paris' } }, 'address.city', null], 'Paris'],
      [[{ items: [{ qty: 1 }, { qty: 4 }] }, 'items.1.qty', 0], 4],
      [[{ address: null }, 'address.city', 'none'], 'none'],
      [[{}, 'a.b.c', 'x'], 'x'],
      [[{ agree: false }, 'agree', true], false],
      [[{ note: '' }, 'note', 'fallback'], ''],
    ],
    hints: ['Walk the segments one by one.', 'Stop early when the current value is `null` or `undefined`.'],
    why: 'Each segment indexes into the previous value, and numeric strings work as array indexes because `arr["1"]` is `arr[1]`. Only `undefined` triggers the fallback at the end, so real values like `false` and `""` come back unchanged.',
  }),
  tested({
    slug: 'set-in', title: 'Write a field by path, immutably',
    prompt: 'Export `setIn(obj, path, value)`. Return a new object with `value` at the dotted `path`. Copy every object or array along the path (arrays stay arrays), share everything else, and never mutate `obj`. Create plain objects for missing levels.',
    fn: 'setIn', params: 'obj, path, value',
    sol: code`
      export function setIn(obj, path, value) {
        const [key, ...rest] = path.split('.');
        const current = obj ?? {};
        const copy = Array.isArray(current) ? current.slice() : { ...current };
        copy[key] = rest.length ? setIn(current[key], rest.join('.'), value) : value;
        return copy;
      }`,
    tests: [
      ['sets a nested value', `assert.deepStrictEqual(mod.setIn({ a: { b: 1, c: 2 } }, 'a.b', 9), { a: { b: 9, c: 2 } });`],
      ['does not mutate and shares untouched branches', `const v = { name: 'Ada', address: { city: 'Paris' }, tags: ['x'] };
const r = mod.setIn(v, 'address.city', 'Lyon');
assert.equal(v.address.city, 'Paris', 'the original must not change');
assert.notEqual(r.address, v.address, 'the changed branch is a copy');
assert.equal(r.tags, v.tags, 'untouched branches are shared');`],
      ['arrays stay arrays', `const r = mod.setIn({ items: [{ qty: 1 }, { qty: 2 }] }, 'items.1.qty', 5);
assert.ok(Array.isArray(r.items), 'items must still be an array');
assert.deepStrictEqual(r.items, [{ qty: 1 }, { qty: 5 }]);`],
      ['creates missing levels', `assert.deepStrictEqual(mod.setIn({}, 'shipping.address.zip', '10001'), { shipping: { address: { zip: '10001' } } });`],
    ],
    hints: ['Split off the first key and recurse with the rest.', 'Copy with `slice()` for arrays and spread for objects.'],
    why: 'Copying one container per path segment is the minimum work that keeps the original intact. Sharing untouched branches is what lets a UI skip re-rendering fields whose data did not change.',
    skills: ['immutability', 'forms'],
  }),
  drill({
    slug: 'parse-field', title: 'Coerce a raw input value',
    prompt: [
      'Export `parseField(type, raw)` returning `{ value, error }` (error is `null` when fine).',
      '- `"text"`: trim the string.',
      '- `"number"`: an empty or whitespace string gives `value: null`; a numeric string gives the number; anything else gives `value: null, error: "not-a-number"`.',
      '- `"checkbox"`: `raw` is the boolean `checked`; return it as is.',
      '- `"date"`: `raw` must match `YYYY-MM-DD` (four, two, two digits) or be empty (`value: null`); otherwise `value: null, error: "bad-date"`.',
    ].join('\n'),
    fn: 'parseField', params: 'type, raw',
    sol: code`
      export function parseField(type, raw) {
        if (type === 'checkbox') return { value: raw, error: null };
        if (type === 'number') {
          if (raw.trim() === '') return { value: null, error: null };
          const n = Number(raw);
          return Number.isFinite(n) ? { value: n, error: null } : { value: null, error: 'not-a-number' };
        }
        if (type === 'date') {
          if (raw === '') return { value: null, error: null };
          return /^\\d{4}-\\d{2}-\\d{2}$/.test(raw) ? { value: raw, error: null } : { value: null, error: 'bad-date' };
        }
        return { value: raw.trim(), error: null };
      }`,
    cases: [
      [['text', '  Ada '], { value: 'Ada', error: null }],
      [['number', '3.5'], { value: 3.5, error: null }],
      [['number', '   '], { value: null, error: null }],
      [['number', '12abc'], { value: null, error: 'not-a-number' }],
      [['number', '0'], { value: 0, error: null }],
      [['checkbox', false], { value: false, error: null }],
      [['date', '2026-10-17'], { value: '2026-10-17', error: null }],
      [['date', '17/10/2026'], { value: null, error: 'bad-date' }],
    ],
    hints: ['Handle the empty number case before calling `Number`.', '`Number.isFinite` rejects `NaN`.'],
    why: 'Coercing once, at the edge, keeps the rest of the form working with real types. The empty check matters because `Number("")` is `0`, and the error result lets validation show "Enter a number" instead of silently storing `NaN`.',
    skills: ['crud-validation'],
  }),
  drill({
    slug: 'is-dirty', title: 'Has anything changed?',
    prompt: 'Export `isDirty(initial, values)`: `true` if the two differ anywhere. Compare deeply: plain objects by their keys and values, arrays by length and items, everything else with `===`.',
    fn: 'isDirty', params: 'initial, values',
    sol: code`
      function equal(a, b) {
        if (a === b) return true;
        if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
        if (Array.isArray(a) !== Array.isArray(b)) return false;
        const ka = Object.keys(a);
        const kb = Object.keys(b);
        if (ka.length !== kb.length) return false;
        return ka.every((k) => equal(a[k], b[k]));
      }
      export function isDirty(initial, values) {
        return !equal(initial, values);
      }`,
    cases: [
      [[{ name: 'Ada' }, { name: 'Ada' }], false],
      [[{ name: 'Ada' }, { name: 'Ada ' }], true],
      [[{ a: { b: [1, 2] } }, { a: { b: [1, 2] } }], false],
      [[{ a: { b: [1, 2] } }, { a: { b: [2, 1] } }], true],
      [[{ tags: [] }, { tags: {} }], true],
      [[{ x: 1 }, { x: 1, y: null }], true],
    ],
    hints: ['Write a recursive `equal(a, b)` helper.', 'Arrays and objects both have `Object.keys`; check `Array.isArray` on both sides first.'],
    why: 'A deep comparison answers "did the user change anything?" independent of object identity. Comparing key counts first catches added fields, and the array check stops `[]` from equalling `{}`.',
  }),
  drill({
    slug: 'changed-paths', title: 'Which fields changed?',
    prompt: 'Export `changedPaths(initial, values)`. Both are nested plain objects (no arrays). Return the dotted paths of every leaf (non-object value) that differs, including keys present on only one side, sorted alphabetically.',
    fn: 'changedPaths', params: 'initial, values',
    sol: code`
      const isObj = (v) => typeof v === 'object' && v !== null;
      export function changedPaths(initial, values, prefix = '') {
        const out = [];
        const keys = new Set([...Object.keys(initial ?? {}), ...Object.keys(values ?? {})]);
        for (const k of keys) {
          const a = initial?.[k];
          const b = values?.[k];
          const path = prefix + k;
          if (isObj(a) || isObj(b)) out.push(...changedPaths(isObj(a) ? a : {}, isObj(b) ? b : {}, path + '.'));
          else if (a !== b) out.push(path);
        }
        return prefix ? out : out.sort();
      }`,
    cases: [
      [[{ name: 'Ada', email: 'a@x.io' }, { name: 'Ada L', email: 'a@x.io' }], ['name']],
      [[{ address: { city: 'Paris', zip: '1' } }, { address: { city: 'Lyon', zip: '1' } }], ['address.city']],
      [[{ b: 1, a: 1 }, { b: 2, a: 2 }], ['a', 'b']],
      [[{ a: 1 }, { a: 1, note: 'hi' }], ['note']],
      [[{ p: { x: 1 } }, { p: { x: 1 } }], []],
    ],
    hints: ['Visit the union of keys from both sides.', 'Recurse into objects with a growing prefix; compare leaves with `!==`.'],
    why: 'Leaf paths are exactly what a minimal PATCH request or an audit log needs. Taking the union of keys catches fields that appear on only one side, and sorting makes the result stable for tests and logs.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'from-entries', title: 'Form entries to a nested object',
    prompt: 'A form submits as a list of `[name, value]` entries, like `FormData`. Export `fromEntries(entries)`. Dotted names nest (`"address.city"`), and a name ending in `[]` always collects into an array under the name without the brackets (`"tags[]"`). For any other repeated name, the last value wins.',
    fn: 'fromEntries', params: 'entries',
    sol: code`
      export function fromEntries(entries) {
        const out = {};
        for (const [rawName, value] of entries) {
          const isList = rawName.endsWith('[]');
          const keys = (isList ? rawName.slice(0, -2) : rawName).split('.');
          let cur = out;
          for (const k of keys.slice(0, -1)) cur = cur[k] ??= {};
          const last = keys[keys.length - 1];
          if (isList) (cur[last] ??= []).push(value);
          else cur[last] = value;
        }
        return out;
      }`,
    cases: [
      [[[['name', 'Ada'], ['email', 'a@x.io']]], { name: 'Ada', email: 'a@x.io' }],
      [[[['address.city', 'Paris'], ['address.zip', '75001']]], { address: { city: 'Paris', zip: '75001' } }],
      [[[['tags[]', 'js'], ['tags[]', 'css']]], { tags: ['js', 'css'] }],
      [[[['tags[]', 'solo']]], { tags: ['solo'] }],
      [[[['plan', 'free'], ['plan', 'pro']]], { plan: 'pro' }],
    ],
    hints: ['Strip the `[]` suffix first and remember that it was there.', '`cur[k] ??= {}` walks and creates nested objects in one step.'],
    why: 'Browsers send repeated names for checkbox groups and multi-selects, so the `[]` convention makes "always an array" explicit. Without it, a group with one checked box would arrive as a string and a group with two as an array, which breaks code downstream.',
    skills: ['data-transformation', 'forms'],
  }),
  parsonsEx({
    slug: 'parsons-get-in', title: 'getIn with a fallback',
    prompt: 'Arrange the lines into `getIn(obj, path, fallback)`, which returns `fallback` when any step of the dotted path is missing.',
    lines: [
      'function getIn(obj, path, fallback) {',
      '  let cur = obj;',
      "  for (const key of path.split('.')) {",
      '    if (cur == null) return fallback;',
      '    cur = cur[key];',
      '  }',
      '  return cur === undefined ? fallback : cur;',
      '}',
    ],
    distractors: ['  return cur || fallback;'],
    hints: ['A checkbox value of `false` must come back as `false`.'],
    explanation: 'The null check runs before indexing so a missing level returns the fallback instead of throwing. The final line only falls back for `undefined`; the distractor `cur || fallback` would replace real values such as `false`, `0`, and `""`.',
  }),
  spotEx({
    slug: 'spot-shared-reset', title: 'Reset does nothing',
    prompt: 'After `form.change("name", "Bo")`, calling `form.reset()` still shows `"Bo"` in the name field. Click the line that causes the bug.',
    code: code`
      function createForm(initialValues) {
        const form = { initial: initialValues, values: initialValues };
        form.change = (name, value) => {
          form.values[name] = value;
        };
        form.reset = () => {
          form.values = form.initial;
        };
        return form;
      }`,
    bugLines: [4],
    hints: ['`values` and `initial` start as the same object. Which line changes that object?'],
    explanation: 'Line 4 mutates the shared object, so `initial` changes too and reset copies back the edited data. Sharing on line 2 is fine as long as updates create a new object: `form.values = { ...form.values, [name]: value }`.',
    skills: ['debugging', 'immutability'],
  }),
  matchEx({
    slug: 'match-raw-values', title: 'What the browser gives you',
    prompt: 'Match each control with the raw value your code reads from it.',
    pairs: [
      ['`<input type="number">`', 'A string, empty when blank'],
      ['`<input type="checkbox">`', 'The checked boolean'],
      ['`<select multiple>`', 'A list of the selected option values'],
      ['A radio group', 'The value of the one checked radio'],
      ['`<input type="file">`', 'A list of File objects'],
    ],
    hints: ['Only one of these is already a boolean.'],
    explanation: 'Text-like inputs, including number inputs, always produce strings. Checkboxes are read through `checked`, radio groups produce a single chosen value, multi-selects and file inputs produce lists. Coercing each one correctly is the first job of a form model.',
  }),
  drill({
    slug: 'handle-input', title: 'Challenge: one change handler for every input', difficulty: 3,
    prompt: [
      'Export `handleInput(values, event)` returning **new** values. `event` is `{ name, type, value, checked }`. `name` may be a dotted path.',
      '- `type: "checkbox"` with a name ending in `[]`: the field (name without `[]`) is an array. Add `value` when `checked`, remove it when not, and never add a duplicate.',
      '- `type: "checkbox"` otherwise: store `checked`.',
      '- `type: "number"`: store `null` for an empty string, otherwise `Number(value)`.',
      '- `type: "select-multiple"`: `value` is an array; store a copy.',
      '- anything else: store `value` as is.',
      'Never mutate `values`.',
    ].join('\n'),
    fn: 'handleInput', params: 'values, event',
    sol: code`
      function setIn(obj, path, value) {
        const [key, ...rest] = path.split('.');
        const current = obj ?? {};
        const copy = Array.isArray(current) ? current.slice() : { ...current };
        copy[key] = rest.length ? setIn(current[key], rest.join('.'), value) : value;
        return copy;
      }
      function getIn(obj, path) {
        return path.split('.').reduce((cur, k) => (cur == null ? undefined : cur[k]), obj);
      }
      export function handleInput(values, { name, type, value, checked }) {
        if (type === 'checkbox' && name.endsWith('[]')) {
          const path = name.slice(0, -2);
          const list = getIn(values, path) ?? [];
          const without = list.filter((v) => v !== value);
          return setIn(values, path, checked ? [...without, value] : without);
        }
        if (type === 'checkbox') return setIn(values, name, checked);
        if (type === 'number') return setIn(values, name, value === '' ? null : Number(value));
        if (type === 'select-multiple') return setIn(values, name, [...value]);
        return setIn(values, name, value);
      }`,
    cases: [
      [[{ name: '' }, { name: 'name', type: 'text', value: 'Ada' }], { name: 'Ada' }],
      [[{ agree: false }, { name: 'agree', type: 'checkbox', value: 'on', checked: true }], { agree: true }],
      [[{ toppings: ['ham'] }, { name: 'toppings[]', type: 'checkbox', value: 'olive', checked: true }], { toppings: ['ham', 'olive'] }],
      [[{ toppings: ['ham', 'olive'] }, { name: 'toppings[]', type: 'checkbox', value: 'ham', checked: false }], { toppings: ['olive'] }],
      [[{ toppings: ['ham'] }, { name: 'toppings[]', type: 'checkbox', value: 'ham', checked: true }], { toppings: ['ham'] }],
      [[{}, { name: 'extras[]', type: 'checkbox', value: 'a', checked: true }], { extras: ['a'] }],
      [[{ qty: 1 }, { name: 'qty', type: 'number', value: '' }], { qty: null }],
      [[{ ship: { qty: 1 } }, { name: 'ship.qty', type: 'number', value: '4' }], { ship: { qty: 4 } }],
      [[{ langs: [] }, { name: 'langs', type: 'select-multiple', value: ['en', 'fr'] }], { langs: ['en', 'fr'] }],
    ],
    hints: ['Reuse `setIn` from earlier for every branch.', 'For a checkbox group, filter the value out first, then add it back only when checked.', 'Check the `[]` group case before the plain checkbox case.'],
    why: 'One handler that understands input types keeps every field\'s coercion consistent. Filtering before re-adding makes checkbox groups idempotent, so a duplicate event cannot add the same option twice, and routing every write through `setIn` keeps the update immutable.',
    skills: ['forms', 'immutability'],
  }),
  drill({
    slug: 'to-entries', title: 'Values back to form entries',
    prompt: [
      'Export `toEntries(values)`, the reverse of parsing: flatten nested values into `[name, string]` entries for submission.',
      '- Nested objects use dotted names.',
      '- Arrays become repeated `name[]` entries, one per item.',
      '- `true` becomes `"on"`; `false` produces no entry (an unchecked box is not sent).',
      '- `null` becomes `""`; numbers become strings.',
      'Keep the key order of the object.',
    ].join('\n'),
    fn: 'toEntries', params: 'values',
    sol: code`
      export function toEntries(values, prefix = '') {
        const out = [];
        for (const [k, v] of Object.entries(values)) {
          const name = prefix + k;
          if (Array.isArray(v)) for (const item of v) out.push([name + '[]', String(item)]);
          else if (v !== null && typeof v === 'object') out.push(...toEntries(v, name + '.'));
          else if (v === true) out.push([name, 'on']);
          else if (v === false) continue;
          else out.push([name, v === null ? '' : String(v)]);
        }
        return out;
      }`,
    cases: [
      [[{ name: 'Ada', age: 36 }], [['name', 'Ada'], ['age', '36']]],
      [[{ address: { city: 'Paris' } }], [['address.city', 'Paris']]],
      [[{ tags: ['js', 'css'] }], [['tags[]', 'js'], ['tags[]', 'css']]],
      [[{ agree: true, spam: false }], [['agree', 'on']]],
      [[{ phone: null, tags: [] }], [['phone', '']]],
    ],
    hints: ['Recurse into nested objects with a dotted prefix.', 'Check arrays before plain objects, since arrays are objects too.'],
    why: 'This mirrors what a browser does when it serializes a form: unchecked checkboxes are simply absent, and multi-valued fields repeat their name. Writing both directions makes the round trip testable and shows why the `[]` convention is needed to read the data back.',
    skills: ['data-transformation'],
    reviewOf: `${C}/state-shape/handle-input`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const reducer = lesson('form-reducer', 'A Form Reducer with Field Meta', `
## Values are not enough

To decide what to show, a form needs **metadata** next to its values:

- \`touched[name]\`: the user has focused and left the field (a \`blur\`).
- \`errors[name]\`: the current validation message, if any.
- \`submitCount\`: how many times the user tried to submit.
- \`status\`: \`"idle"\`, \`"submitting"\`, and so on.

A field is **dirty** when its value differs from its initial value. It is **touched** when the user has visited it. These are different: tabbing through a field touches it without making it dirty, and a value filled in by code is dirty without being touched.

The usual rule for showing an error is *"after the user is done with the field, or after they tried to submit"*: \`showError = Boolean(error) && (touched || submitCount > 0)\`. Shouting "required!" on the first keystroke is hostile; hiding errors until submit is frustrating.

### Worked example: the reducer

\`\`\`js
function formReducer(state, action) {
  switch (action.type) {
    case 'change':
      return { ...state, values: { ...state.values, [action.name]: action.value } };
    case 'blur':
      return { ...state, touched: { ...state.touched, [action.name]: true } };
    case 'reset':
      return { ...state, values: state.initial, touched: {}, errors: {}, submitCount: 0 };
    default:
      return state;
  }
}
\`\`\`

Each action returns a new state, so the whole history is replayable and testable without a browser. \`change\` only touches \`values\`, \`blur\` only touches \`touched\`, and \`reset\` restores the initial snapshot and clears the metadata.

### Validation modes

Libraries let you pick *when* validation runs: \`onChange\` (every keystroke), \`onBlur\`, \`onTouched\` (first on blur, then on every change), or \`onSubmit\` (and then on every change after the first attempt). The mode changes how chatty the form feels, not what is valid.

### Common mistakes

- Clearing **all** errors on any change, so fixing one field hides the error on another.
- Marking a field touched on \`change\` instead of \`blur\`, which shows errors mid-typing.
- Forgetting to mark every field touched on submit, so errors on untouched fields stay hidden.
`, [
  quiz({
    slug: 'quiz-when-show-error',
    prompt: 'A user is typing their email and has entered `"ad"` so far. The field has never lost focus and they have not tried to submit. What should the form show?',
    options: [
      'Nothing yet; wait for blur or a submit attempt',
      'A red "Invalid email" message immediately',
      'A browser alert',
      'Disable every other field until the email is valid',
    ],
    answer: 0,
    hints: ['Is the user finished with this field?'],
    explanation: 'Showing an error for input the user is still typing punishes them for not being done. The common rule waits until the field is touched (blurred) or a submit was attempted, then validates live so the error disappears as soon as it is fixed.',
  }),
  flashcard({
    slug: 'card-touched-vs-dirty',
    front: 'How does a **touched** field differ from a **dirty** field?',
    back: 'Touched means the user focused and then left the field (a blur happened). Dirty means its value differs from the initial value. A field can be touched but clean, or dirty but untouched (set by code).',
    explanation: 'Touched drives when to show errors; dirty drives "unsaved changes" warnings and what to send in an update.',
  }),
  stepsEx({
    slug: 'worked-reducer-trace',
    title: 'Tracing a form through its reducer',
    prompt: 'Start: `values: { email: "" }`, `touched: {}`, `submitCount: 0`, and the rule "required". Show an error when `error && (touched || submitCount > 0)`.',
    steps: [
      { text: 'Action `change email "a"`. Values become `{ email: "a" }`. The email is not empty, so `errors.email` is `undefined`.',
        question: 'Next, action `change email ""` (the user deletes it). Is the error shown?', options: ['No, the field is not touched yet', 'Yes, it is required, so it shows at once', 'Only if dirty'], answer: 0 },
      { text: '`errors.email` is now `"Required"`, but `touched.email` is not set and `submitCount` is 0, so nothing is shown yet.',
        question: 'Action `blur email`. What changes, and is the error shown now?', options: ['touched.email becomes true, and the error shows', 'values change, and the error stays hidden until submit', 'Nothing changes'], answer: 0 },
      { text: 'Blur marks the field touched. The error exists and the field is touched, so "Required" appears.',
        question: 'Action `change email "ada@x.io"`. What happens to the message?', options: ['It disappears, because the error is recomputed', 'It stays until the next blur', 'It changes to "Invalid email" right away, while typing'], answer: 0 },
      { text: 'After touching, validation runs live: the error becomes `undefined` and the message disappears immediately. The user is rewarded the moment they fix it, which is the behavior people expect.' },
    ],
    hints: ['Two separate facts decide visibility: is there an error, and has the user earned seeing it?'],
    explanation: 'Errors are computed from values on every change, while visibility depends on touched and submitCount. Keeping those separate is what lets the form stay quiet while you type and still update live once a message is showing.',
    skills: ['reducers', 'forms'],
  }),
  drill({
    slug: 'field-meta', title: 'Derive field metadata', difficulty: 1,
    prompt: 'Export `fieldMeta(state, name)`. `state` has `initial`, `values`, `touched`, `errors`, and `submitCount`. Return `{ dirty, touched, error, showError }` where `dirty` compares the field with `===`, `touched` is a boolean, `error` is the message or `null`, and `showError` is true when there is an error and the field is touched or a submit was attempted.',
    fn: 'fieldMeta', params: 'state, name',
    sol: code`
      export function fieldMeta(state, name) {
        const error = state.errors[name] ?? null;
        const touched = Boolean(state.touched[name]);
        return {
          dirty: state.values[name] !== state.initial[name],
          touched,
          error,
          showError: error !== null && (touched || state.submitCount > 0),
        };
      }`,
    cases: [
      [[{ initial: { a: '' }, values: { a: 'x' }, touched: {}, errors: {}, submitCount: 0 }, 'a'], { dirty: true, touched: false, error: null, showError: false }],
      [[{ initial: { a: '' }, values: { a: '' }, touched: { a: true }, errors: { a: 'Required' }, submitCount: 0 }, 'a'], { dirty: false, touched: true, error: 'Required', showError: true }],
      [[{ initial: { a: '' }, values: { a: '' }, touched: {}, errors: { a: 'Required' }, submitCount: 0 }, 'a'], { dirty: false, touched: false, error: 'Required', showError: false }],
      [[{ initial: { a: '' }, values: { a: '' }, touched: {}, errors: { a: 'Required' }, submitCount: 1 }, 'a'], { dirty: false, touched: false, error: 'Required', showError: true }],
    ],
    hints: ['Use `?? null` so a missing error becomes `null`.', 'showError needs both: an error, and a reason to show it.'],
    why: 'Deriving metadata in one function keeps every field component consistent. Note the four cases: dirty without touch, touched with error, hidden error, and an error revealed only by a submit attempt.',
  }),
  drill({
    slug: 'form-reducer', title: 'The form reducer',
    prompt: [
      'Export `formReducer(state, action)`. `state` is `{ initial, values, touched, errors, submitCount }`. Handle:',
      '- `{ type: "change", name, value }`: set the value and delete that field\'s error only.',
      '- `{ type: "blur", name }`: mark the field touched.',
      '- `{ type: "reset" }`: values back to `initial`, empty `touched` and `errors`, `submitCount` 0.',
      '- `{ type: "setErrors", errors }`: replace `errors`.',
      'Return the same state object for unknown actions. Never mutate.',
    ].join('\n'),
    fn: 'formReducer', params: 'state, action',
    sol: code`
      export function formReducer(state, action) {
        switch (action.type) {
          case 'change': {
            const errors = { ...state.errors };
            delete errors[action.name];
            return { ...state, values: { ...state.values, [action.name]: action.value }, errors };
          }
          case 'blur':
            return { ...state, touched: { ...state.touched, [action.name]: true } };
          case 'reset':
            return { ...state, values: state.initial, touched: {}, errors: {}, submitCount: 0 };
          case 'setErrors':
            return { ...state, errors: action.errors };
          default:
            return state;
        }
      }`,
    cases: [
      [[{ initial: { a: '', b: '' }, values: { a: '', b: '' }, touched: {}, errors: { a: 'Required', b: 'Required' }, submitCount: 1 }, { type: 'change', name: 'a', value: 'x' }],
        { initial: { a: '', b: '' }, values: { a: 'x', b: '' }, touched: {}, errors: { b: 'Required' }, submitCount: 1 }],
      [[{ initial: { a: '' }, values: { a: '' }, touched: {}, errors: {}, submitCount: 0 }, { type: 'blur', name: 'a' }],
        { initial: { a: '' }, values: { a: '' }, touched: { a: true }, errors: {}, submitCount: 0 }],
      [[{ initial: { a: '' }, values: { a: 'zz' }, touched: { a: true }, errors: { a: 'Too long' }, submitCount: 2 }, { type: 'reset' }],
        { initial: { a: '' }, values: { a: '' }, touched: {}, errors: {}, submitCount: 0 }],
      [[{ initial: {}, values: {}, touched: {}, errors: {}, submitCount: 0 }, { type: 'setErrors', errors: { email: 'Taken' } }],
        { initial: {}, values: {}, touched: {}, errors: { email: 'Taken' }, submitCount: 0 }],
      [[{ initial: {}, values: { a: 1 }, touched: {}, errors: {}, submitCount: 0 }, { type: 'unknown' }],
        { initial: {}, values: { a: 1 }, touched: {}, errors: {}, submitCount: 0 }],
    ],
    hints: ['Copy `errors` before deleting a key from it.', 'Each case spreads `state` and replaces only what it owns.'],
    why: 'Clearing only the changed field\'s error is what keeps other messages visible while the user fixes one problem. A reducer with one job per action is easy to replay in tests and easy to extend with new actions later.',
    skills: ['reducers', 'immutability'],
  }),
  drill({
    slug: 'should-validate', title: 'When does validation run?',
    prompt: [
      'Export `shouldValidate(mode, event, meta)`. `event` is `"change"`, `"blur"`, or `"submit"`; `meta` is `{ touched, submitCount }`. Submit always validates. Otherwise:',
      '- `"onChange"`: validate on change.',
      '- `"onBlur"`: validate on blur.',
      '- `"onTouched"`: validate on blur, and on change once the field is touched.',
      '- `"onSubmit"`: validate nothing before the first submit attempt; after it, validate on change.',
    ].join('\n'),
    fn: 'shouldValidate', params: 'mode, event, meta',
    sol: code`
      export function shouldValidate(mode, event, { touched, submitCount }) {
        if (event === 'submit') return true;
        switch (mode) {
          case 'onChange': return event === 'change';
          case 'onBlur': return event === 'blur';
          case 'onTouched': return event === 'blur' || (event === 'change' && touched);
          case 'onSubmit': return submitCount > 0 && event === 'change';
          default: return false;
        }
      }`,
    cases: [
      [['onChange', 'change', { touched: false, submitCount: 0 }], true],
      [['onChange', 'blur', { touched: true, submitCount: 0 }], false],
      [['onBlur', 'blur', { touched: false, submitCount: 0 }], true],
      [['onTouched', 'change', { touched: false, submitCount: 0 }], false],
      [['onTouched', 'change', { touched: true, submitCount: 0 }], true],
      [['onSubmit', 'change', { touched: true, submitCount: 0 }], false],
      [['onSubmit', 'change', { touched: false, submitCount: 1 }], true],
      [['onSubmit', 'submit', { touched: false, submitCount: 0 }], true],
    ],
    hints: ['Handle submit first; it is the same for every mode.', 'A `switch` on the mode keeps each rule on one line.'],
    why: 'These are the modes form libraries such as React Hook Form offer. `onTouched` and post-submit `onSubmit` share one idea: stay quiet until the user has engaged, then give live feedback so fixing an error is immediately rewarded.',
  }),
  drill({
    slug: 'submit-attempt', title: 'Record a submit attempt',
    prompt: 'Export `submitAttempt(state, errors)`. `errors` is the result of validating all values (an object of messages, empty when valid). Return a new state with `submitCount` increased by one, every key in `state.values` marked touched, `errors` stored, and `status` set to `"submitting"` when there are no errors or `"invalid"` otherwise.',
    fn: 'submitAttempt', params: 'state, errors',
    sol: code`
      export function submitAttempt(state, errors) {
        const touched = { ...state.touched };
        for (const name of Object.keys(state.values)) touched[name] = true;
        const valid = Object.keys(errors).length === 0;
        return { ...state, touched, errors, submitCount: state.submitCount + 1, status: valid ? 'submitting' : 'invalid' };
      }`,
    cases: [
      [[{ values: { a: '', b: 'x' }, touched: { b: true }, errors: {}, submitCount: 0, status: 'idle' }, { a: 'Required' }],
        { values: { a: '', b: 'x' }, touched: { a: true, b: true }, errors: { a: 'Required' }, submitCount: 1, status: 'invalid' }],
      [[{ values: { a: 'y' }, touched: {}, errors: { a: 'old' }, submitCount: 1, status: 'invalid' }, {}],
        { values: { a: 'y' }, touched: { a: true }, errors: {}, submitCount: 2, status: 'submitting' }],
      [[{ values: { a: '', b: '' }, touched: { c: true }, errors: {}, submitCount: 4, status: 'invalid', extra: 1 }, { b: 'Too short' }],
        { values: { a: '', b: '' }, touched: { c: true, a: true, b: true }, errors: { b: 'Too short' }, submitCount: 5, status: 'invalid', extra: 1 }],
    ],
    hints: ['Loop over the value keys to build the touched map.', 'Copy `state.touched` and set every key of `state.values` to `true` in the copy. The status is `submitting` only when `errors` has no keys; otherwise `invalid`. Keep every other field of the state.'],
    why: 'Marking every field touched on submit reveals errors on fields the user never visited, which is the only way they can find out what is missing. Counting attempts also feeds the `onSubmit` validation mode.',
    skills: ['forms', 'reducers'],
  }),
  drill({
    slug: 'after-save', title: 'Rebase the form after a save',
    prompt: [
      'While a save request was in flight, the user kept typing. Export `afterSave(state, saved, sentValues)`:',
      '- `saved` is the record the server returned; it becomes the new `initial`.',
      '- For each field, if the current value still equals what was sent (`sentValues`), take the server\'s value (it may be normalized).',
      '- If the user changed the field after sending, keep their current value (it stays dirty).',
      'Return `{ initial, values }`. Fields are flat; compare with `===`.',
    ].join('\n'),
    fn: 'afterSave', params: 'state, saved, sentValues',
    sol: code`
      export function afterSave(state, saved, sentValues) {
        const values = {};
        for (const k of Object.keys(saved)) {
          values[k] = state.values[k] === sentValues[k] ? saved[k] : state.values[k];
        }
        return { initial: saved, values };
      }`,
    cases: [
      [[{ values: { name: 'ada', bio: 'hi' } }, { name: 'Ada', bio: 'hi' }, { name: 'ada', bio: 'hi' }], { initial: { name: 'Ada', bio: 'hi' }, values: { name: 'Ada', bio: 'hi' } }],
      [[{ values: { name: 'ada', bio: 'hi there' } }, { name: 'Ada', bio: 'hi' }, { name: 'ada', bio: 'hi' }], { initial: { name: 'Ada', bio: 'hi' }, values: { name: 'Ada', bio: 'hi there' } }],
      [[{ values: { title: 'B' } }, { title: 'A' }, { title: 'A' }], { initial: { title: 'A' }, values: { title: 'B' } }],
    ],
    hints: ['Three values per field: current, sent, saved.', "A field the user did not change while the request was in flight (current equals sent) takes the saved value; a field they kept editing keeps their current value. `saved` becomes `initial` either way."],
    why: 'Blindly replacing values with the server response would erase what the user typed during the request. Comparing current with sent separates "untouched since send" (adopt the normalized server value) from "edited since send" (keep it, still dirty).',
    skills: ['forms', 'consistency'],
  }),
  drill({
    slug: 'rows-reducer', title: 'Repeatable rows with stable ids',
    prompt: [
      'A form has a list of rows, such as phone numbers, each `{ id, ... }`. Export `rowsReducer(rows, action)` returning a new array:',
      '- `{ type: "add", row }`: append.',
      '- `{ type: "remove", id }`: remove that row.',
      '- `{ type: "update", id, patch }`: merge `patch` into that row (new object).',
      '- `{ type: "move", from, to }`: move the row at index `from` to index `to`.',
    ].join('\n'),
    fn: 'rowsReducer', params: 'rows, action',
    sol: code`
      export function rowsReducer(rows, action) {
        switch (action.type) {
          case 'add': return [...rows, action.row];
          case 'remove': return rows.filter((r) => r.id !== action.id);
          case 'update': return rows.map((r) => (r.id === action.id ? { ...r, ...action.patch } : r));
          case 'move': {
            const next = rows.slice();
            const [row] = next.splice(action.from, 1);
            next.splice(action.to, 0, row);
            return next;
          }
          default: return rows;
        }
      }`,
    cases: [
      [[[{ id: 1, n: 'a' }], { type: 'add', row: { id: 2, n: 'b' } }], [{ id: 1, n: 'a' }, { id: 2, n: 'b' }]],
      [[[{ id: 1 }, { id: 2 }, { id: 3 }], { type: 'remove', id: 2 }], [{ id: 1 }, { id: 3 }]],
      [[[{ id: 1, n: 'a', kind: 'home' }], { type: 'update', id: 1, patch: { n: 'b' } }], [{ id: 1, n: 'b', kind: 'home' }]],
      [[[{ id: 'a' }, { id: 'b' }, { id: 'c' }], { type: 'move', from: 0, to: 2 }], [{ id: 'b' }, { id: 'c' }, { id: 'a' }]],
      [[[{ id: 'a' }, { id: 'b' }, { id: 'c' }], { type: 'move', from: 2, to: 0 }], [{ id: 'c' }, { id: 'a' }, { id: 'b' }]],
    ],
    hints: ['`splice` on a copy handles the move: remove at `from`, insert at `to`.', "Handle each action type on a copy: `add` appends, `remove` filters by id, `update` maps and spreads the changed fields into the matching row, and `move` does `const [row] = next.splice(from, 1); next.splice(to, 0, row);`."],
    why: 'Addressing rows by a stable `id` rather than their index means removing row 2 cannot shift a pending edit onto row 3. It is also what lets a list renderer keep each input attached to the right row when rows move.',
    skills: ['immutability', 'reducers'],
  }),
  parsonsEx({
    slug: 'parsons-change-case', title: 'The change case',
    prompt: 'Arrange the lines into the `change` case of a form reducer: set the value and clear only that field\'s error.',
    lines: [
      "case 'change': {",
      '  const errors = { ...state.errors };',
      '  delete errors[action.name];',
      '  return { ...state, values: { ...state.values, [action.name]: action.value }, errors };',
      '}',
    ],
    distractors: ['  delete state.errors[action.name];'],
    hints: ['Deleting must not touch the previous state object.'],
    explanation: 'The errors object is copied first, then the key is deleted from the copy, and the new state uses both new objects. Deleting from `state.errors` directly mutates the previous state, which breaks undo, comparisons, and React re-rendering.',
    skills: ['reducers', 'immutability'],
  }),
  spotEx({
    slug: 'spot-clear-all-errors', title: 'Fixing one field hides another',
    prompt: 'After a failed submit, both "Name is required" and "Email is required" show. Typing one letter in the name field makes the email error disappear too. Click the buggy line.',
    code: code`
      function formReducer(state, action) {
        switch (action.type) {
          case 'change':
            return {
              ...state,
              values: { ...state.values, [action.name]: action.value },
              errors: {},
            };
          case 'blur':
            return { ...state, touched: { ...state.touched, [action.name]: true } };
          default:
            return state;
        }
      }`,
    bugLines: [7],
    hints: ['Which errors should a change to `name` affect?'],
    explanation: 'Line 7 throws away every error on any change. Only the changed field\'s error should be cleared (or recomputed), for example by copying `state.errors` and deleting `action.name` from the copy.',
    skills: ['debugging', 'reducers'],
  }),
  fillEx({
    slug: 'fill-show-error', title: 'The show-error rule',
    prompt: 'Complete the rule: show a message when the field has an error and either the user has left the field or a submit was attempted.',
    template: 'const showError = Boolean(errors[name]) ___ (touched[name] ___ submitCount ___ 0);',
    blanks: [['&&'], ['||'], ['>']],
    hints: ['Both conditions are needed at the outer level; either reason works at the inner level.'],
    explanation: 'The outer `&&` requires an error to exist. The inner `||` accepts either reason to reveal it: the field was touched, or `submitCount > 0`.',
  }),
  tested({
    slug: 'form-store', title: 'Challenge: a framework-free form store', difficulty: 3,
    prompt: [
      'Export `createFormStore({ initialValues, validate })`. `validate(values)` returns an errors object (empty when valid). Validation mode is **onTouched**. Return an object with:',
      '- `getState()`: `{ values, touched, errors, submitCount }`.',
      '- `change(name, value)`: set the value. If the field is touched or `submitCount > 0`, recompute all errors with `validate`.',
      '- `blur(name)`: mark touched and recompute errors.',
      '- `submit()`: increase `submitCount`, mark every field in `values` touched, recompute errors, and return `true` if there are none.',
      '- `reset()`: back to the initial values with empty touched and errors and `submitCount` 0.',
      '- `subscribe(fn)`: call `fn(state)` after every change, blur, submit, or reset. Return an unsubscribe function.',
      'Every state must be a new object (never mutate a previous state).',
    ].join('\n'),
    fn: 'createFormStore', params: '{ initialValues, validate }',
    sol: code`
      export function createFormStore({ initialValues, validate }) {
        const fresh = () => ({ values: initialValues, touched: {}, errors: {}, submitCount: 0 });
        let state = fresh();
        const listeners = new Set();
        const set = (next) => { state = next; for (const fn of [...listeners]) fn(state); };
        return {
          getState: () => state,
          change(name, value) {
            const values = { ...state.values, [name]: value };
            const live = state.touched[name] || state.submitCount > 0;
            set({ ...state, values, errors: live ? validate(values) : state.errors });
          },
          blur(name) {
            set({ ...state, touched: { ...state.touched, [name]: true }, errors: validate(state.values) });
          },
          submit() {
            const touched = { ...state.touched };
            for (const k of Object.keys(state.values)) touched[k] = true;
            const errors = validate(state.values);
            set({ ...state, touched, errors, submitCount: state.submitCount + 1 });
            return Object.keys(errors).length === 0;
          },
          reset() { set(fresh()); },
          subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        };
      }`,
    pre: `const validate = (v) => { const e = {}; if (!v.email) e.email = 'Required'; else if (!v.email.includes('@')) e.email = 'Invalid'; if (!v.name) e.name = 'Required'; return e; };
const make = () => mod.createFormStore({ initialValues: { name: '', email: '' }, validate });`,
    tests: [
      ['quiet until touched', `const f = make(); f.change('email', 'ad'); assert.deepStrictEqual(f.getState().errors, {});`],
      ['blur validates, then changes validate live', `const f = make(); f.change('email', 'ad'); f.blur('email');
assert.equal(f.getState().errors.email, 'Invalid');
f.change('email', 'ad@x.io'); assert.equal(f.getState().errors.email, undefined);`],
      ['submit touches everything and reports validity', `const f = make(); assert.equal(f.submit(), false);
const s = f.getState(); assert.deepStrictEqual(s.touched, { name: true, email: true }); assert.equal(s.submitCount, 1); assert.equal(s.errors.name, 'Required');
f.change('name', 'Ada'); f.change('email', 'a@x.io'); assert.deepStrictEqual(f.getState().errors, {}); assert.equal(f.submit(), true);`],
      ['reset and immutability', `const f = make(); const first = f.getState(); f.change('name', 'Ada'); f.blur('name');
assert.equal(first.values.name, '', 'the first state must not be mutated'); assert.notEqual(f.getState(), first);
f.reset(); assert.deepStrictEqual(f.getState(), { values: { name: '', email: '' }, touched: {}, errors: {}, submitCount: 0 });`],
      ['subscribe and unsubscribe', `const f = make(); const seen = []; const off = f.subscribe((s) => seen.push(s.values.name));
f.change('name', 'A'); f.change('name', 'Ad'); off(); f.change('name', 'Ada');
assert.deepStrictEqual(seen, ['A', 'Ad']);`],
    ],
    hints: ['Keep `state` in a closure and replace it through one `set(next)` helper that also notifies listeners.', 'In `change`, decide whether to validate from the state **before** the change.', 'A `Set` of listeners makes unsubscribe a one-liner.'],
    why: 'This is the core of every form library: a closure holding immutable state, actions that replace it, and subscribers that re-render. The onTouched rule lives entirely in `change`, which shows how a validation mode is just a condition on when `validate` runs.',
    skills: ['forms', 'closures'],
  }),
  drill({
    slug: 'replay-form', title: 'Replay a form session',
    prompt: [
      'Export `replayForm(initialValues, required, events)`. `required` lists field names that must be non-empty strings. `events` are `{ type: "change", name, value }`, `{ type: "blur", name }`, or `{ type: "submit" }`.',
      'Replay them and return `{ values, visibleErrors }`, where `visibleErrors` maps each **visible** error to `"Required"`. An error is visible when the field is required, its value is empty, and the field was blurred or a submit happened. Keys in field order of `required`.',
    ].join('\n'),
    fn: 'replayForm', params: 'initialValues, required, events',
    sol: code`
      export function replayForm(initialValues, required, events) {
        let values = { ...initialValues };
        const touched = new Set();
        let submitted = false;
        for (const e of events) {
          if (e.type === 'change') values = { ...values, [e.name]: e.value };
          else if (e.type === 'blur') touched.add(e.name);
          else if (e.type === 'submit') submitted = true;
        }
        const visibleErrors = {};
        for (const name of required) {
          const empty = !values[name] || String(values[name]).trim() === '';
          if (empty && (touched.has(name) || submitted)) visibleErrors[name] = 'Required';
        }
        return { values, visibleErrors };
      }`,
    cases: [
      [[{ name: '', email: '' }, ['name', 'email'], [{ type: 'change', name: 'name', value: 'A' }, { type: 'blur', name: 'email' }]],
        { values: { name: 'A', email: '' }, visibleErrors: { email: 'Required' } }],
      [[{ name: '', email: '' }, ['name', 'email'], [{ type: 'submit' }]],
        { values: { name: '', email: '' }, visibleErrors: { name: 'Required', email: 'Required' } }],
      [[{ name: '' }, ['name'], [{ type: 'change', name: 'name', value: '  ' }, { type: 'blur', name: 'name' }]],
        { values: { name: '  ' }, visibleErrors: { name: 'Required' } }],
      [[{ name: '' }, ['name'], [{ type: 'change', name: 'name', value: 'x' }]],
        { values: { name: 'x' }, visibleErrors: {} }],
    ],
    hints: ['Track touched fields in a `Set` and submission in a boolean.', 'Compute visibility once at the end.'],
    why: 'Replaying recorded events is how you test form behavior without a browser. The same two facts as in the store decide visibility, and whitespace-only input counts as empty, which is what a user would expect from "Required".',
    reviewOf: `${C}/form-reducer/form-store`,
  }),
]);

export default module_('form-state', 'Form State Models', [shape, reducer]);
