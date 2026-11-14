import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code, reviewEx } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { explainBack } from '../01-js-fundamentals/_explain.mjs';

// ---------- Lesson: object basics ----------

const objectBasicsLesson = lesson(
  'object-basics',
  'Properties, dot vs bracket, in/hasOwn, delete',
  `
## Objects: labeled collections

An object maps string keys to values. Two ways to reach a property:

\`\`\`js
const user = { name: 'Ada', 'favorite color': 'blue', 42: 'answer' };
user.name                 // dot: key known at write-time, valid identifier
user['favorite color']   // bracket: keys with spaces/symbols
user[42]                  // bracket: numeric keys (stored as the string '42')
const field = 'name';
user[field]               // bracket: key held in a VARIABLE — dot cannot do this
user.field                // ≠ user[field]! This looks up the literal key 'field'
\`\`\`

Line by line: dot syntax is sugar for a fixed, identifier-shaped key. Brackets evaluate the **expression** inside, so they handle spaces, numbers, and — most importantly — keys stored in variables. The last line is the classic trap: \`user.field\` looks for a property literally named "field".

### Missing vs present-but-undefined

Reading an absent key gives \`undefined\` — no error. But \`{ a: undefined }\` ALSO reads as undefined. To distinguish:

\`\`\`js
const obj = { a: undefined };
obj.a === undefined         // true
'a' in obj                  // true  — the key exists
Object.hasOwn(obj, 'b')     // false — b truly absent
\`\`\`

\`Object.hasOwn(obj, key)\` is the modern precise check (like \`in\`, but ignores inherited properties such as \`toString\`).

### Adding and removing

\`\`\`js
user.role = 'admin';     // add or overwrite — same syntax
delete user.role;        // remove the key entirely
\`\`\`

Both mutate the object. Setting a key to \`undefined\` does NOT remove it — \`delete\` does.

### Common mistakes

- \`obj.key\` when the key is in a variable named \`key\` — use \`obj[key]\`.
- Testing existence with \`obj.k !== undefined\` when the value might legitimately BE undefined.
- Expecting \`delete\` and \`= undefined\` to be equivalent.
`,
  [
    quiz({
      slug: 'quiz-dot-vs-bracket',
      prompt:
        "Given:\n```js\nconst key = 'name';\nconst obj = { name: 'Ada', key: 'wrong' };\n```\nWhat are `obj.key` and `obj[key]`?",
      options: [
        "`'Ada'` and `'Ada'`",
        "`'wrong'` and `'Ada'`",
        "`'Ada'` and `'wrong'`",
        "`'wrong'` and `'wrong'`",
      ],
      answer: 1,
      explanation:
        "`obj.key` looks up the property literally named 'key' → 'wrong'. `obj[key]` evaluates the variable first, so it looks up 'name' → 'Ada'. Dot = literal key; bracket = computed key.",
    }),
    quiz({
      slug: 'quiz-delete-vs-undefined',
      prompt:
        "After:\n```js\nconst a = { x: 1 };\nconst b = { x: 1 };\na.x = undefined;\ndelete b.x;\n```\nWhat are `'x' in a` and `'x' in b`?",
      options: [
        '`true` and `true`',
        '`false` and `false`',
        '`true` and `false`',
        '`false` and `true`',
      ],
      answer: 2,
      explanation:
        "Assigning undefined keeps the key with an undefined value — `in` still sees it. `delete` removes the key itself. They differ in Object.keys, JSON output, and every existence check.",
    }),
    outputEx({
      slug: 'output-missing-key',
      code: code`
        const config = { port: 8080, debug: undefined };
        console.log(config.port);
        console.log(config.host);
        console.log('debug' in config);
        console.log('host' in config);
      `,
      explanation:
        "A present key reads normally (8080); an absent one reads as undefined without erroring. The `in` checks reveal the difference the reads hide: 'debug' exists (value undefined), 'host' does not.",
    }),
    ...variants(
      [
        { slug: 'get-prop', fn: 'getProp', desc: 'returns the value stored under the key `key` in `obj` (args: obj, key) — the key arrives in a variable', cases: [{ args: [{ name: 'Ada' }, 'name'], expect: 'Ada' }, { args: [{ a: 1 }, 'b'], expect: null }], sol: 'export function getProp(obj, key) {\n  return obj[key] ?? null;\n}', hint: 'Bracket access — the key is a variable. Normalize missing to null.', why: 'Only bracket notation can use a runtime key. `?? null` converts the undefined of a miss into the explicit null the cases expect — note this also nulls a stored undefined, which is fine for this contract.' },
        { slug: 'set-prop', fn: 'setProp', desc: 'sets `obj[key] = value` (mutating) and returns the object (args: obj, key, value)', cases: [{ args: [{}, 'name', 'Ada'], expect: { name: 'Ada' } }, { args: [{ a: 1 }, 'a', 2], expect: { a: 2 } }], sol: 'export function setProp(obj, key, value) {\n  obj[key] = value;\n  return obj;\n}', hint: 'Bracket assignment handles both add and overwrite.', why: 'Assignment through brackets adds the key when absent and overwrites when present — one syntax for both, as the two cases demonstrate. Returning the object enables call chaining.' },
        { slug: 'has-key', skills: ['type-narrowing'], fn: 'hasKey', desc: 'returns `true` when `obj` has its OWN property `key` — even if its value is `undefined` (args: obj, key)', cases: [{ args: [{ a: 1 }, 'a'], expect: true }, { args: [{}, 'a'], expect: false }, { args: [{ a: null }, 'a'], expect: true }], sol: 'export function hasKey(obj, key) {\n  return Object.hasOwn(obj, key);\n}', hint: 'Object.hasOwn is the precise existence check.', why: 'Object.hasOwn checks key existence, ignoring the value entirely — null and undefined values still count as present. Comparing the value against undefined could not express this.' },
        { slug: 'remove-key', fn: 'removeKey', desc: 'deletes `key` from `obj` (mutating) and returns the object (args: obj, key)', cases: [{ args: [{ a: 1, b: 2 }, 'a'], expect: { b: 2 } }, { args: [{ a: 1 }, 'zz'], expect: { a: 1 } }], sol: 'export function removeKey(obj, key) {\n  delete obj[key];\n  return obj;\n}', hint: 'The delete operator with bracket access.', why: '`delete obj[key]` removes the property entirely; deleting an absent key is a harmless no-op (it even returns true). This is the mutating removal — the copying version arrives with rest destructuring.' },
        { slug: 'count-keys', fn: 'countKeys', desc: 'returns how many own keys `obj` has', cases: [{ args: [{ a: 1, b: 2 }], expect: 2 }, { args: [{}], expect: 0 }], sol: 'export function countKeys(obj) {\n  return Object.keys(obj).length;\n}', hint: 'Object.keys gives the key array; length counts it.', why: 'Objects have no .length — Object.keys materializes the own keys as an array whose length answers the question. A first taste of the object↔array bridge the next lesson builds on.' },
        { slug: 'get-or-default', skills: ['type-narrowing'], reviewOf: 'arrays-objects/objects/object-basics/feature-flags-challenge', fn: 'getOrDefault', desc: 'returns `obj[key]`, or `fallback` when the key does not EXIST — a stored `undefined` or `null` must be returned as-is (args: obj, key, fallback)', cases: [{ args: [{ a: 1 }, 'a', 0], expect: 1 }, { args: [{}, 'a', 0], expect: 0 }, { args: [{ a: null }, 'a', 0], expect: null }], sol: 'export function getOrDefault(obj, key, fallback) {\n  return Object.hasOwn(obj, key) ? obj[key] : fallback;\n}', hint: 'Existence check first — ?? would wrongly replace a stored null.', why: 'The contract is about key EXISTENCE, not value nullishness, so `obj[key] ?? fallback` would be wrong (it replaces a stored null). hasOwn then read is the faithful implementation — a sharp example of choosing the check that matches the spec.' },
        { slug: 'rename-key', fn: 'renameKey', desc: 'moves the value from `oldKey` to `newKey` (mutating: set the new, delete the old) and returns the object; if `oldKey` is absent, change nothing (args: obj, oldKey, newKey)', cases: [{ args: [{ a: 1 }, 'a', 'b'], expect: { b: 1 } }, { args: [{ x: 5 }, 'nope', 'y'], expect: { x: 5 } }], sol: 'export function renameKey(obj, oldKey, newKey) {\n  if (!Object.hasOwn(obj, oldKey)) return obj;\n  obj[newKey] = obj[oldKey];\n  delete obj[oldKey];\n  return obj;\n}', hint: 'Guard, copy the value across, delete the old key.', why: 'Renaming is copy-then-delete; the hasOwn guard keeps absent keys from materializing `newKey: undefined`. Order matters only if old and new names are equal — the guard-copy-delete sequence handles the normal case cleanly.' },
        { slug: 'increment-field', fn: 'incrementField', desc: 'adds 1 to the number stored at `obj[key]`, treating a missing key as 0; mutates and returns the object (args: obj, key)', cases: [{ args: [{ clicks: 4 }, 'clicks'], expect: { clicks: 5 } }, { args: [{}, 'views'], expect: { views: 1 } }], sol: 'export function incrementField(obj, key) {\n  obj[key] = (obj[key] ?? 0) + 1;\n  return obj;\n}', hint: 'The counting idiom: (obj[key] ?? 0) + 1.', why: 'The `?? 0` turns the undefined of a missing key into a starting count, so the same line creates and increments. This is the counter idiom from course 01 pointed at a variable key.' },
        { slug: 'build-pair-object', fn: 'pairObject', desc: 'builds an object from one key and one value using a COMPUTED property name (args: key, value): `("id", 7)` → `{ id: 7 }`', cases: [{ args: ['id', 7], expect: { id: 7 } }, { args: ['name', 'Ada'], expect: { name: 'Ada' } }], sol: 'export function pairObject(key, value) {\n  return { [key]: value };\n}', hint: 'Brackets inside a literal: { [key]: value }.', why: 'A computed property name evaluates the expression in brackets to produce the key — `{ key: value }` without brackets would create a property literally named "key". Dynamic single-entry objects feed merges and database updates.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    pureFnEx({
      slug: 'pluck-keys',
      skills: ['data-transformation'],
      title: 'Pluck listed keys',
      prompt:
        'Export `pluck(obj, keys)` returning a NEW object containing only the entries of `obj` whose keys appear in the `keys` array (skip keys `obj` does not have).',
      fn: 'pluck',
      cases: [
        { args: [{ a: 1, b: 2, c: 3 }, ['a', 'c']], expect: { a: 1, c: 3 } },
        { args: [{ a: 1 }, ['a', 'zz']], expect: { a: 1 } },
        { args: [{ a: 1 }, []], expect: {} },
      ],
      difficulty: 2,
      starter: 'export function pluck(obj, keys) {\n  // your code here\n}\n',
      solution: code`
        export function pluck(obj, keys) {
          const out = {};
          for (const key of keys) {
            if (Object.hasOwn(obj, key)) {
              out[key] = obj[key];
            }
          }
          return out;
        }
      `,
      hints: [
        'Loop the keys array; copy each existing entry into a fresh object.',
        'The hasOwn guard keeps absent keys from appearing as undefined.',
      ],
      explanation:
        'Building a new object from selected keys: bracket reads and bracket writes driven by variable keys, with hasOwn filtering out misses (without it, `pluck({a:1}, ["zz"])` would produce `{ zz: undefined }`). This is how APIs whitelist fields before sending a response.',
    }),
    pureFnEx({
      slug: 'count-truthy-values',
      skills: ['data-transformation'],
      title: 'Count truthy values',
      prompt:
        'Export `countTruthy(obj)` returning how many of the object’s own values are truthy. `{ a: 1, b: 0, c: "x" }` → 2.',
      fn: 'countTruthy',
      cases: [
        { args: [{ a: 1, b: 0, c: 'x' }], expect: 2 },
        { args: [{}], expect: 0 },
        { args: [{ a: null, b: '' }], expect: 0 },
      ],
      difficulty: 2,
      starter: 'export function countTruthy(obj) {\n  // your code here\n}\n',
      solution: code`
        export function countTruthy(obj) {
          let count = 0;
          for (const key of Object.keys(obj)) {
            if (obj[key]) count++;
          }
          return count;
        }
      `,
      hints: ['Object.keys to iterate, bracket access to read each value.'],
      explanation:
        'Objects are not directly loopable — Object.keys converts the keys to an array, then bracket access reads each value for the truthiness test. (Object.values(obj).filter(Boolean).length is the compressed version using next lesson’s tools.)',
    }),
    codeEx({
      slug: 'feature-flags-challenge',
      skills: ['closures'],
      title: 'Challenge: feature flag store',
      prompt: code`
        Export \`flagStore()\` returning an object with four methods managing a private flags object (closure):
        - \`enable(name)\` — sets the flag to true
        - \`disable(name)\` — sets the flag to false
        - \`remove(name)\` — deletes the flag entirely
        - \`check(name)\` — returns \`true\`/\`false\` for an existing flag, and the string \`'unknown'\` for a flag that was never set (or was removed)
      `,
      difficulty: 3,
      starter: 'export function flagStore() {\n  // your code here\n}\n',
      solution: code`
        export function flagStore() {
          const flags = {};
          return {
            enable(name) {
              flags[name] = true;
            },
            disable(name) {
              flags[name] = false;
            },
            remove(name) {
              delete flags[name];
            },
            check(name) {
              if (!Object.hasOwn(flags, name)) return 'unknown';
              return flags[name];
            },
          };
        }
      `,
      tests: [
        { name: 'enable then check', code: "assert.equal(typeof mod.flagStore, 'function', 'export flagStore'); const s = mod.flagStore(); s.enable('beta'); assert.strictEqual(s.check('beta'), true);" },
        { name: 'disable is false, not unknown', code: "const s = mod.flagStore(); s.disable('beta'); assert.strictEqual(s.check('beta'), false);" },
        { name: 'never set → unknown', code: "const s = mod.flagStore(); assert.strictEqual(s.check('nope'), 'unknown');" },
        { name: 'remove → unknown again', code: "const s = mod.flagStore(); s.enable('x'); s.remove('x'); assert.strictEqual(s.check('x'), 'unknown');" },
        { name: 'stores are independent', code: "const a = mod.flagStore(); const b = mod.flagStore(); a.enable('x'); assert.strictEqual(b.check('x'), 'unknown');" },
      ],
      hints: [
        'The flags object lives in the closure, like the bank account.',
        'check must distinguish false (disabled) from absent (unknown) — hasOwn, not truthiness.',
        'remove uses delete so the key truly disappears.',
      ],
      explanation:
        'The crux is a three-state read over a two-state store: enabled (true), disabled (false), and never-set (\'unknown\'). Truthiness cannot tell disabled from unknown — only hasOwn can, which is why disable writes false while remove deletes. The closure keeps the flags object private, combining this module with the scope lesson.',
    }),
    explainBack({
      slug: 'explain-missing-vs-undefined',
      title: 'Explain it back: missing key or undefined',
      prompt: 'Explain the difference between a key that is missing and a key set to `undefined`, and how you test for each.',
      rubric: [
        ['both-read-undefined', 'Says both read as `undefined` with `obj.key`, so reading alone cannot tell them apart.'],
        ['in-or-hasown', 'Says `\'key\' in obj` or `Object.hasOwn(obj, \'key\')` tells whether the key exists; `delete` removes it.'],
      ],
      model: 'Reading obj.x gives undefined in both cases, so the value alone cannot tell them apart. A key set to undefined still exists: "x" in obj and Object.hasOwn(obj, "x") are true. A missing key, for example after delete obj.x, makes both false. That matters for PATCH bodies and JSON.',
      explanation: 'The difference shows up in `Object.keys`, in spread copies and in `JSON.stringify`, which drops undefined values. A PATCH handler uses it to tell "not sent" from "cleared".',
    }),
  ]
);

// ---------- Lesson: object methods ----------

const objectMethodsLesson = lesson(
  'object-methods',
  'Object.keys/values/entries, fromEntries',
  `
## The object ↔ array bridge

Objects don't have map/filter/reduce — but their contents can visit array-land and come back:

\`\`\`js
const prices = { pen: 2, book: 12, mug: 8 };
Object.keys(prices)     // ['pen', 'book', 'mug']
Object.values(prices)   // [2, 12, 8]
Object.entries(prices)  // [['pen', 2], ['book', 12], ['mug', 8]]
\`\`\`

\`entries\` gives \`[key, value]\` pairs — and \`Object.fromEntries\` reverses it, turning pairs back into an object. Together they form the **round-trip pattern**:

### Worked example: transform an object

\`\`\`js
const doubled = Object.fromEntries(
  Object.entries(prices).map(([item, price]) => [item, price * 2])
);
// { pen: 4, book: 24, mug: 16 }
\`\`\`

Walk it inside-out: \`entries\` converts the object into pairs; \`map\` destructures each pair (\`[item, price]\`) and returns a NEW pair with the doubled price; \`fromEntries\` zips the pairs back into an object. This entries → array-method → fromEntries sandwich is how you map or filter an object, since objects have no such methods of their own.

Filtering works identically — swap the map for a filter:

\`\`\`js
const cheap = Object.fromEntries(
  Object.entries(prices).filter(([, price]) => price < 10)
);
// { pen: 2, mug: 8 }
\`\`\`

(The empty slot in \`[, price]\` skips the key we don't need.)

### Common mistakes

- Forgetting the callback parameter is a PAIR: \`([key, value]) =>\`, with the extra brackets.
- Returning a non-pair from the map before fromEntries.
- Using \`for...in\` (which walks inherited keys) where \`Object.keys\` is safer.
`,
  [
    quiz({
      slug: 'quiz-entries-shape',
      prompt: 'What does `Object.entries({ a: 1, b: 2 })` evaluate to?',
      options: [
        "`['a', 'b', 1, 2]`, flattened",
        "`[['a', 1], ['b', 2]]`",
        "`{ a: 1, b: 2 }` (unchanged)",
        "`[{ a: 1 }, { b: 2 }]`",
      ],
      answer: 1,
      explanation:
        'entries produces an array of [key, value] PAIRS — each entry is itself a two-element array. That pair shape is what fromEntries expects back, and what you destructure in callbacks: ([key, value]) => ...',
    }),
    outputEx({
      slug: 'output-roundtrip',
      code: code`
        const scores = { ada: 90, bob: 70 };
        const pairs = Object.entries(scores);
        console.log(pairs.length);
        console.log(pairs[0]);
        const back = Object.fromEntries(pairs);
        console.log(back.ada);
      `,
      explanation:
        "entries gives two pairs; the first is ['ada', 90]. fromEntries reassembles the pairs into an equivalent object, so back.ada reads 90 — a lossless round-trip.",
    }),
    ...variants(
      [
        { slug: 'keys-sorted', fn: 'sortedKeys', desc: 'returns the own keys of `obj` sorted alphabetically', cases: [{ args: [{ b: 1, a: 2, c: 3 }], expect: ['a', 'b', 'c'] }, { args: [{}], expect: [] }], sol: 'export function sortedKeys(obj) {\n  return Object.keys(obj).sort((a, b) => a.localeCompare(b));\n}', hint: 'Object.keys, then the string sort from the arrays module.', why: 'Once keys become an array, every array tool applies — here localeCompare sorting. Never rely on object key order for display; sort explicitly.' },
        { slug: 'sum-values', skills: ['data-transformation'], fn: 'sumValues', desc: 'returns the sum of all values in an object of numbers, e.g. `{ a: 1, b: 2 }` → 3', cases: [{ args: [{ a: 1, b: 2 }], expect: 3 }, { args: [{}], expect: 0 }], sol: 'export function sumValues(obj) {\n  return Object.values(obj).reduce((acc, n) => acc + n, 0);\n}', hint: 'Object.values then the sum reduce.', why: 'values skips the keys entirely when only the numbers matter — then reduce folds them. Shopping-cart totals keyed by product id are exactly this shape.' },
        { slug: 'max-value-key', skills: ['data-transformation'], fn: 'keyOfMax', desc: 'returns the KEY whose value is largest in a non-empty object of numbers, e.g. `{ a: 1, b: 9 }` → `"b"` (first wins ties)', cases: [{ args: [{ a: 1, b: 9 }], expect: 'b' }, { args: [{ x: 5 }], expect: 'x' }, { args: [{ a: 3, b: 3 }], expect: 'a' }], sol: 'export function keyOfMax(obj) {\n  const entries = Object.entries(obj);\n  let best = entries[0];\n  for (const e of entries) {\n    if (e[1] > best[1]) best = e;\n  }\n  return best[0];\n}', hint: 'Run the champion over ENTRIES, compare [1], return [0].', why: 'The champion must carry both key and value — entries keep them paired, so you compare pair[1] and finally return pair[0]. Running the pattern over values alone would win the race but forget who ran it.' },
        { slug: 'invert-object', skills: ['data-transformation'], fn: 'invert', desc: 'swaps keys and values: `{ a: "x", b: "y" }` → `{ x: "a", y: "b" }` (values are unique strings)', cases: [{ args: [{ a: 'x', b: 'y' }], expect: { x: 'a', y: 'b' } }, { args: [{}], expect: {} }], sol: 'export function invert(obj) {\n  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [v, k]));\n}', hint: 'entries → map each pair reversed → fromEntries.', why: 'The round-trip sandwich with the smallest possible filling: each [k, v] maps to [v, k]. Inversion builds reverse lookups — id→name from name→id — in one line.' },
        { slug: 'prefix-keys', skills: ['data-transformation'], fn: 'prefixKeys', desc: 'returns a NEW object with every key prefixed: `prefixKeys({ id: 1 }, "user_")` → `{ user_id: 1 }` (args: obj, prefix)', cases: [{ args: [{ id: 1, name: 'a' }, 'user_'], expect: { user_id: 1, user_name: 'a' } }, { args: [{}, 'x_'], expect: {} }], sol: 'export function prefixKeys(obj, prefix) {\n  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [prefix + k, v]));\n}', hint: 'Map each pair to [prefix + k, v].', why: 'Transforming KEYS (not values) is the same sandwich — the map just edits the other half of the pair. Namespacing flattened data before merging is a routine ETL chore this solves.' },
        { slug: 'filter-object', skills: ['data-transformation'], fn: 'positiveEntries', desc: 'returns a NEW object keeping only the entries of a numbers-object whose values are > 0', cases: [{ args: [{ a: 5, b: -2, c: 0, d: 1 }], expect: { a: 5, d: 1 } }, { args: [{}], expect: {} }], sol: 'export function positiveEntries(obj) {\n  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v > 0));\n}', hint: 'Same sandwich with filter in the middle; [, v] skips the key.', why: 'filter between entries and fromEntries drops whole pairs. The destructuring `[, v]` deliberately skips the unused key — an idiom that silences linters and signals intent.' },
        { slug: 'entries-to-lines', skills: ['data-transformation'], reviewOf: 'arrays-objects/objects/object-methods/query-string-challenge', fn: 'describeObject', desc: 'formats an object as an array of `"key: value"` strings in key order as given, e.g. `{ a: 1 }` → `["a: 1"]`', cases: [{ args: [{ a: 1, b: 'two' }], expect: ['a: 1', 'b: two'] }, { args: [{}], expect: [] }], sol: 'export function describeObject(obj) {\n  return Object.entries(obj).map(([k, v]) => `${k}: ${v}`);\n}', hint: 'entries → map to template strings.', why: 'A one-way trip this time: entries out, strings back — no fromEntries since the destination is an array. Rendering an object for display (tooltips, logs, debug panels) is exactly this.' },
        { slug: 'scale-values', skills: ['data-transformation'], fn: 'scaleValues', desc: 'returns a NEW object with every numeric value multiplied by `factor` (args: obj, factor): `({ a: 2 }, 3)` → `{ a: 6 }`', cases: [{ args: [{ a: 2, b: 10 }, 3], expect: { a: 6, b: 30 } }, { args: [{}, 5], expect: {} }], sol: 'export function scaleValues(obj, factor) {\n  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, v * factor]));\n}', hint: 'The sandwich with the VALUE half of the pair transformed.', why: 'The mirror of prefixKeys: this time the map edits pair[1] and passes the key through. Between the two you can reshape either half of an object without a single manual loop.' },
        { slug: 'has-any-key', fn: 'hasAnyOf', desc: 'returns `true` when `obj` has at least one of the keys in the `keys` array (args: obj, keys)', cases: [{ args: [{ a: 1 }, ['a', 'b']], expect: true }, { args: [{ c: 1 }, ['a', 'b']], expect: false }, { args: [{}, []], expect: false }], sol: 'export function hasAnyOf(obj, keys) {\n  return keys.some((k) => Object.hasOwn(obj, k));\n}', hint: 'some over the keys with a hasOwn predicate.', why: 'Array methods interrogating an object: some asks the existence question across candidate keys and stops at the first hit. Checking whether a PATCH request contains any updatable field is this function verbatim.' },
      ],
      (p) =>
        pureFnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    pureFnEx({
      slug: 'pairs-to-object',
      skills: ['data-transformation'],
      title: 'Build from pairs',
      prompt:
        'Export `settingsFrom(pairs)` where `pairs` is an array of `[name, value]` arrays; return the object built from them. Later duplicates of a name overwrite earlier ones.',
      fn: 'settingsFrom',
      cases: [
        { args: [[['theme', 'dark'], ['size', 14]]], expect: { theme: 'dark', size: 14 } },
        { args: [[['a', 1], ['a', 2]]], expect: { a: 2 } },
        { args: [[]], expect: {} },
      ],
      difficulty: 2,
      starter: 'export function settingsFrom(pairs) {\n  // your code here\n}\n',
      solution: 'export function settingsFrom(pairs) {\n  return Object.fromEntries(pairs);\n}',
      hints: ['fromEntries does exactly this, duplicates included.'],
      explanation:
        'fromEntries assigns pairs in order, so a repeated key simply overwrites — last one wins, matching the second case. Config files, URL query parameters and form data all arrive as pairs; this is the standard final hop into object form.',
    }),
    pureFnEx({
      slug: 'value-type-census',
      skills: ['data-transformation', 'type-narrowing'],
      title: 'Value types census',
      prompt:
        "Export `valueTypes(obj)` returning an object counting the typeof of each value: `{ a: 1, b: 'x', c: 2 }` → `{ number: 2, string: 1 }`.",
      fn: 'valueTypes',
      cases: [
        { args: [{ a: 1, b: 'x', c: 2 }], expect: { number: 2, string: 1 } },
        { args: [{}], expect: {} },
        { args: [{ a: true, b: false }], expect: { boolean: 2 } },
      ],
      difficulty: 2,
      starter: 'export function valueTypes(obj) {\n  // your code here\n}\n',
      solution: code`
        export function valueTypes(obj) {
          const counts = {};
          for (const v of Object.values(obj)) {
            const t = typeof v;
            counts[t] = (counts[t] ?? 0) + 1;
          }
          return counts;
        }
      `,
      hints: ['Object.values to iterate, then the counting pattern from course 01.'],
      explanation:
        'Object.values feeds the familiar count-into-an-object pattern — typeCensus from course 01 pointed at an object’s values instead of an array. Recognizing an old pattern behind a new data source is most of what "experience" means.',
    }),
    codeEx({
      slug: 'query-string-challenge',
      skills: ['data-transformation'],
      title: 'Challenge: query string builder',
      prompt: code`
        Export \`toQueryString(params)\` converting an object to a URL query string:
        - entries become \`key=value\` joined with \`&\`, prefixed with \`?\`
        - entries whose value is \`null\` or \`undefined\` are SKIPPED
        - an object with no usable entries returns \`''\` (no lone \`?\`)
        - \`toQueryString({ page: 2, q: 'js', debug: null })\` → \`'?page=2&q=js'\`
        Also export \`fromQueryString(qs)\` doing the reverse for simple strings: \`'?page=2&q=js'\` → \`{ page: '2', q: 'js' }\` (all values stay strings; \`''\` or \`'?'\` → \`{}\`).
      `,
      difficulty: 3,
      starter: code`
        export function toQueryString(params) {
          // your code here
        }

        export function fromQueryString(qs) {
          // your code here
        }
      `,
      solution: code`
        export function toQueryString(params) {
          const pairs = Object.entries(params)
            .filter(([, v]) => v != null)
            .map(([k, v]) => \`\${k}=\${v}\`);
          if (pairs.length === 0) return '';
          return '?' + pairs.join('&');
        }

        export function fromQueryString(qs) {
          const body = qs.startsWith('?') ? qs.slice(1) : qs;
          if (body === '') return {};
          return Object.fromEntries(body.split('&').map((pair) => pair.split('=')));
        }
      `,
      tests: [
        { name: 'builds and skips nullish', code: "assert.equal(typeof mod.toQueryString, 'function', 'export toQueryString'); assert.equal(mod.toQueryString({ page: 2, q: 'js', debug: null }), '?page=2&q=js');" },
        { name: 'empty object → empty string', code: "assert.equal(mod.toQueryString({}), '');" },
        { name: 'all nullish → empty string', code: "assert.equal(mod.toQueryString({ a: null, b: undefined }), '');" },
        { name: 'parses back', code: "assert.equal(typeof mod.fromQueryString, 'function', 'export fromQueryString'); assert.deepStrictEqual(mod.fromQueryString('?page=2&q=js'), { page: '2', q: 'js' });" },
        { name: 'parse without ?', code: "assert.deepStrictEqual(mod.fromQueryString('a=1'), { a: '1' });" },
        { name: 'parse empty', code: "assert.deepStrictEqual(mod.fromQueryString(''), {});" },
        { name: 'round trip', code: "assert.deepStrictEqual(mod.fromQueryString(mod.toQueryString({ x: '1', y: 'two' })), { x: '1', y: 'two' });" },
      ],
      hints: [
        'toQueryString: entries → filter nullish → map to k=v → join with & — guard the empty case before adding ?.',
        "fromQueryString: strip a leading '?', split on '&', split each piece on '=' — pairs! fromEntries finishes it.",
        'Parsed values are strings — 2 in, "2" out. That is expected.',
      ],
      explanation:
        'Both directions are the entries pipeline: serializing filters nullish pairs then joins; parsing splits twice, producing exactly the [key, value] pair shape fromEntries wants. The round-trip test exposes the one asymmetry — query strings have no types, so numbers come back as strings. (Production code adds encodeURIComponent; the structure is identical.)',
    }),
    explainBack({
      slug: 'explain-entries-roundtrip',
      title: 'Explain it back: object to array and back',
      prompt: 'Explain how `Object.entries` and `Object.fromEntries` let you use array methods on an object, with an example such as dropping empty fields.',
      rubric: [
        ['entries-pairs', 'Says `Object.entries` turns the object into an array of `[key, value]` pairs.'],
        ['transform-then-back', 'Says you filter or map the pairs, then `Object.fromEntries` builds a new object from them.'],
      ],
      model: 'Objects have no filter or map, so I convert: Object.entries(obj) gives an array of [key, value] pairs. I filter the pairs, for example keeping those whose value is not an empty string, or map them to new pairs, and Object.fromEntries turns the result back into a new object.',
      explanation: 'This round trip is the standard way to transform every field of a record without a manual loop, and it never mutates the original object.',
    }),
  ]
);

// ---------- Lesson: destructuring & spread ----------

const destructuringLesson = lesson(
  'destructuring-and-spread',
  'Destructuring, Rest, Spread, Shallow Copies',
  `
## Unpacking

\`\`\`js
const user = { name: 'Ada', role: 'admin', years: 5 };
const { name, role } = user;              // pick properties by key
const { years: experience = 0 } = user;   // rename + default
const [first, second] = ['a', 'b', 'c'];  // arrays unpack by POSITION
const { name: n, ...rest } = user;        // rest: everything else → { role, years }
\`\`\`

Line by line: object destructuring matches by **key name** (order irrelevant); \`years: experience\` renames; \`= 0\` applies only when the value is \`undefined\`. Array destructuring matches by **position**. Rest (\`...rest\`) collects the remaining properties into a new object — which also makes it the idiomatic *immutable key removal*.

Destructuring works in parameter lists too — the options-object pattern:

\`\`\`js
function createUser({ name, role = 'viewer' }) { ... }
createUser({ name: 'Ada' });   // role defaults to 'viewer'
\`\`\`

## Spread: copying and merging

\`\`\`js
const copy = { ...user };                      // shallow copy
const updated = { ...user, role: 'owner' };    // copy with one change
const merged = { ...defaults, ...overrides };  // later spreads WIN
const arr2 = [...arr1, newItem];               // array copy + append
\`\`\`

Order is law: in \`{ ...user, role: 'owner' }\` the explicit property comes after the spread, so it wins. Reverse the order and the spread silently undoes your change.

### The shallow trap

Spread copies **one level**. Nested objects are shared by reference:

\`\`\`js
const a = { name: 'Ada', address: { city: 'London' } };
const b = { ...a };
b.address.city = 'Paris';
a.address.city              // 'Paris' — the inner object was SHARED!
\`\`\`

\`b.name = ...\` would not affect \`a\` (top level was copied), but \`b.address\` and \`a.address\` are the same inner object. Deep updates need the nested-data patterns coming in the next module.

### Common mistakes

- \`{ role: 'owner', ...user }\` — spread last silently overwrites your change.
- Believing spread is a deep copy.
- Array-destructuring an object or vice versa.
`,
  [
    quiz({
      slug: 'quiz-spread-order',
      prompt:
        "What is `merged.theme`?\n```js\nconst defaults = { theme: 'light', size: 14 };\nconst prefs = { theme: 'dark' };\nconst merged = { ...prefs, ...defaults };\n```",
      options: ["`'dark'`", "`'light'`", '`undefined`', "`'dark'` on the first read, then `'light'`"],
      answer: 1,
      explanation:
        "Later spreads win: defaults is spread LAST, so its theme ('light') overwrites prefs' 'dark' — the opposite of what the variable name suggests was intended. Defaults first, overrides last: { ...defaults, ...prefs }.",
    }),
    quiz({
      slug: 'quiz-shallow-copy',
      skills: ['immutability'],
      prompt:
        "After:\n```js\nconst a = { n: 1, tags: ['x'] };\nconst b = { ...a };\nb.n = 2;\nb.tags.push('y');\n```\nWhat are `a.n` and `a.tags`?",
      options: [
        "`1` and `['x']`",
        "`2`, `['x','y']`",
        "`1` and `['x', 'y']`",
        "`2` and `['x']`",
      ],
      answer: 2,
      explanation:
        'Spread copied the TOP level: b.n is a fresh slot, so a.n stays 1. But a.tags and b.tags point to the SAME array — the push through b is visible through a. Shallow means: new box, same contents for anything nested.',
    }),
    outputEx({
      slug: 'output-destructure',
      code: code`
        const config = { host: 'localhost', port: 8080 };
        const { host, port, debug = false } = config;
        console.log(host, port, debug);
        const [first, , third] = ['a', 'b', 'c'];
        console.log(first, third);
      `,
      explanation:
        "Object destructuring matches keys (host, port) and applies the default for missing debug. The array pattern skips 'b' with the empty slot between the commas — position, not name, drives array destructuring.",
    }),
    ...variants(
      [
        { slug: 'swap-destructure', fn: 'swapPair', desc: 'returns the two-element array reversed using ARRAY DESTRUCTURING (no indexing): `[1, 2]` → `[2, 1]`', cases: [{ args: [[1, 2]], expect: [2, 1] }, { args: [['a', 'b']], expect: ['b', 'a'] }], sol: 'export function swapPair(pair) {\n  const [a, b] = pair;\n  return [b, a];\n}', hint: 'Unpack [a, b], return [b, a].', why: 'Destructuring names the positions, making the swap read as intent rather than index bookkeeping. (It even works without the temp array: `[x, y] = [y, x]`.)' },
        { slug: 'full-name-destructure', fn: 'displayUser', desc: 'takes a user object and returns `"NAME (ROLE)"`, destructuring `name` and `role` in the PARAMETER list, with role defaulting to `"guest"`', cases: [{ args: [{ name: 'Ada', role: 'admin' }], expect: 'Ada (admin)' }, { args: [{ name: 'Bob' }], expect: 'Bob (guest)' }], sol: "export function displayUser({ name, role = 'guest' }) {\n  return `${name} (${role})`;\n}", hint: 'The pattern goes where the parameter name would: ({ name, role = "guest" }).', why: 'Parameter destructuring unpacks at the door: the body never sees the whole object, only the fields it declared. The inline default handles missing role per-call. This options-object style is how modern APIs take configuration.' },
        { slug: 'head-tail', fn: 'headTail', desc: 'splits an array into `{ head, tail }` where head is the first element (or `null` if empty) and tail is the rest: `[1,2,3]` → `{ head: 1, tail: [2,3] }`', cases: [{ args: [[1, 2, 3]], expect: { head: 1, tail: [2, 3] } }, { args: [[]], expect: { head: null, tail: [] } }, { args: [['x']], expect: { head: 'x', tail: [] } }], sol: 'export function headTail(arr) {\n  if (arr.length === 0) return { head: null, tail: [] };\n  const [head, ...tail] = arr;\n  return { head, tail };\n}', hint: 'const [head, ...tail] = arr — rest in array position.', why: 'Array rest gathers everything after the named positions into a new array — a non-mutating shift. The shorthand `{ head, tail }` then builds the result from the bindings. The empty guard avoids head: undefined.' },
        { slug: 'without-key', skills: ['immutability'], reviewOf: 'arrays-objects/objects/destructuring-and-spread/normalize-event-challenge', fn: 'withoutKey', desc: 'returns a NEW object equal to `obj` minus the property `"password"`, using rest destructuring; the input must not be mutated', cases: [{ args: [{ user: 'ada', password: 'hunter2' }], expect: { user: 'ada' } }, { args: [{ a: 1 }], expect: { a: 1 } }], sol: 'export function withoutKey(obj) {\n  const { password, ...rest } = obj;\n  return rest;\n}', hint: 'Destructure the unwanted key out; keep the ...rest.', why: 'Rest destructuring is the idiomatic immutable delete: `password` is pulled into a variable you simply ignore, and `rest` is a fresh object holding everything else. Stripping secrets before sending a response is its daily job.' },
        { slug: 'merge-settings', skills: ['immutability'], fn: 'mergeSettings', desc: 'merges two objects where `overrides` wins over `defaults` (args: defaults, overrides); returns a NEW object, inputs untouched', cases: [{ args: [{ theme: 'light', size: 14 }, { theme: 'dark' }], expect: { theme: 'dark', size: 14 } }, { args: [{ a: 1 }, {}], expect: { a: 1 } }], sol: 'export function mergeSettings(defaults, overrides) {\n  return { ...defaults, ...overrides };\n}', hint: 'Spread both — the one that must win goes LAST.', why: 'Later spreads overwrite earlier keys, so position encodes precedence. This one-liner is the configuration-merge pattern of practically every library init function.' },
        { slug: 'update-field', skills: ['immutability'], fn: 'withField', desc: 'returns a NEW object: `obj` with property `key` set to `value` (args: obj, key, value); the input must not be mutated', cases: [{ args: [{ a: 1 }, 'b', 2], expect: { a: 1, b: 2 } }, { args: [{ a: 1 }, 'a', 9], expect: { a: 9 } }], sol: 'export function withField(obj, key, value) {\n  return { ...obj, [key]: value };\n}', hint: 'Spread, then a COMPUTED key: { ...obj, [key]: value }.', why: 'The bracketed `[key]` in a literal is a computed property name — the runtime value of `key` becomes the property. Spread-then-override with a computed key is the exact shape of every immutable state update to come.' },
        { slug: 'append-immutable', skills: ['immutability'], fn: 'withItem', desc: 'returns a NEW array: `arr` with `item` appended (args: arr, item); must not mutate the input', cases: [{ args: [[1, 2], 3], expect: [1, 2, 3] }, { args: [[], 'x'], expect: ['x'] }], sol: 'export function withItem(arr, item) {\n  return [...arr, item];\n}', hint: 'Spread the old array into a new literal, item last.', why: 'The immutable push: a new array containing the old elements plus one. The caller’s array is untouched — compare `arr.push(item)`, which mutates and returns a length. React list state updates use precisely this line.' },
        { slug: 'concat-immutable', skills: ['immutability'], fn: 'combineLists', desc: 'returns a NEW array containing all elements of `a` then all of `b` using spread (args: a, b); neither input may be mutated', cases: [{ args: [[1, 2], [3]], expect: [1, 2, 3] }, { args: [[], []], expect: [] }], sol: 'export function combineLists(a, b) {\n  return [...a, ...b];\n}', hint: 'Spread both arrays into one literal.', why: 'Two spreads in one literal concatenate without touching either source (same result as a.concat(b)). The literal syntax scales to any mix: [...a, extra, ...b].' },
        { slug: 'coords-destructure', fn: 'distanceFromOrigin', desc: 'takes a point `[x, y]` (a two-element array) and returns √(x² + y²), destructuring the array in the PARAMETER list', cases: [{ args: [[3, 4]], expect: 5 }, { args: [[0, 0]], expect: 0 }, { args: [[-6, 8]], expect: 10 }], sol: 'export function distanceFromOrigin([x, y]) {\n  return Math.sqrt(x ** 2 + y ** 2);\n}', hint: 'The parameter can BE the pattern: function f([x, y]).', why: 'Array patterns work in parameter position too — the pair unpacks at the door into named coordinates. Math.sqrt + ** gives the Pythagorean distance; squaring makes the signs irrelevant.' },
      ],
      (p) =>
        pureFnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'shallow-copy-proof',
      skills: ['immutability'],
      title: 'Copy without side effects',
      prompt: code`
        Export \`promote(user)\` returning a NEW object identical to \`user\` but with \`role: 'admin'\` — WITHOUT mutating the input (the tests check the original afterward).
      `,
      difficulty: 2,
      starter: 'export function promote(user) {\n  // your code here\n}\n',
      solution: "export function promote(user) {\n  return { ...user, role: 'admin' };\n}",
      tests: [
        { name: 'returns promoted copy', code: "assert.equal(typeof mod.promote, 'function', 'export promote'); assert.deepStrictEqual(mod.promote({ name: 'Ada', role: 'viewer' }), { name: 'Ada', role: 'admin' });" },
        { name: 'original unchanged', code: "const u = { name: 'Bob', role: 'viewer' }; mod.promote(u); assert.equal(u.role, 'viewer');" },
        { name: 'different object returned', code: "const u = { name: 'Cy' }; assert.notStrictEqual(mod.promote(u), u);" },
      ],
      hints: [
        'Spread the user, then state the changed property AFTER the spread.',
        'Assigning user.role = "admin" fails the second test — why?',
      ],
      explanation:
        'The copy-with-change one-liner: spread reproduces every property, and the trailing `role` overrides just one. The notStrictEqual test pins down the essence — a NEW object is returned, so the caller’s original survives. Mutate-then-return would satisfy the first test and fail the other two.',
    }),
    pureFnEx({
      slug: 'first-rest-stats',
      title: 'Rest in parameters',
      prompt:
        'Export `relativeTo(base, ...others)` returning an array of each other value minus `base`: `relativeTo(10, 12, 9)` → `[2, -1]`.',
      fn: 'relativeTo',
      cases: [
        { args: [10, 12, 9], expect: [2, -1] },
        { args: [5], expect: [] },
        { args: [0, 1, 2, 3], expect: [1, 2, 3] },
      ],
      difficulty: 2,
      starter: 'export function relativeTo(base, ...others) {\n  // your code here\n}\n',
      solution: 'export function relativeTo(base, ...others) {\n  return others.map((n) => n - base);\n}',
      hints: ['The rest array maps cleanly — subtract base from each.'],
      explanation:
        'Rest-gathering in the signature plus map in the body: the variadic call becomes a plain array problem. Called with only the base, `others` is `[]` and map returns `[]` — no special case.',
    }),
    codeEx({
      slug: 'normalize-event-challenge',
      skills: ['data-transformation', 'immutability'],
      title: 'Challenge: event normalizer',
      prompt: code`
        Export \`normalizeEvent(event)\` for calendar events shaped like
        \`{ title, start, durationMin = 60, attendees = [], meta... }\` where meta is any number of extra properties.
        Return a NEW object:
        - \`title\` trimmed
        - \`start\` unchanged
        - \`durationMin\` defaulting to 60 when undefined
        - \`attendeeCount\`: length of attendees (default [])
        - \`extras\`: an object of ALL remaining properties (may be empty)
        Use parameter destructuring with defaults and rest. Do not mutate the input.
      `,
      difficulty: 3,
      starter: 'export function normalizeEvent(event) {\n  // destructure with defaults + rest\n}\n',
      solution: code`
        export function normalizeEvent({ title, start, durationMin = 60, attendees = [], ...extras }) {
          return {
            title: title.trim(),
            start,
            durationMin,
            attendeeCount: attendees.length,
            extras,
          };
        }
      `,
      tests: [
        { name: 'full event', code: "assert.equal(typeof mod.normalizeEvent, 'function', 'export normalizeEvent'); assert.deepStrictEqual(mod.normalizeEvent({ title: '  standup  ', start: '09:00', durationMin: 15, attendees: ['a', 'b'], room: 'R1' }), { title: 'standup', start: '09:00', durationMin: 15, attendeeCount: 2, extras: { room: 'R1' } });" },
        { name: 'defaults applied', code: "assert.deepStrictEqual(mod.normalizeEvent({ title: 'solo', start: '10:00' }), { title: 'solo', start: '10:00', durationMin: 60, attendeeCount: 0, extras: {} });" },
        { name: 'input not mutated', code: "const e = { title: ' x ', start: 's' }; mod.normalizeEvent(e); assert.equal(e.title, ' x ');" },
        { name: 'works on a frozen input', code: "const e = Object.freeze({ title: ' x ', start: 's', attendees: Object.freeze(['a']) }); const out = mod.normalizeEvent(e); assert.equal(out.title, 'x'); assert.equal(out.attendeeCount, 1);" },
        { name: 'multiple extras collected', code: "assert.deepStrictEqual(mod.normalizeEvent({ title: 't', start: 's', a: 1, b: 2 }).extras, { a: 1, b: 2 });" },
      ],
      hints: [
        'One destructuring pattern in the parameter list does all the unpacking.',
        'Defaults (= 60, = []) handle the optional fields; ...extras scoops the rest.',
        'Build the return object fresh — nothing from the input is modified.',
      ],
      explanation:
        'One parameter pattern performs five jobs: picks the known fields, defaults two of them, and sweeps everything unrecognized into `extras` via rest. The body then assembles a brand-new object, so the input survives (third test). Normalize-at-the-boundary like this is how robust handlers tame loosely-shaped incoming data.',
    }),
    explainBack({
      slug: 'explain-shallow-spread',
      title: 'Explain it back: spread is shallow',
      prompt: 'Explain what `const b = { ...a }` copies, and why `b.tags.push(\'y\')` still changes `a`.',
      rubric: [
        ['top-level-only', 'Says spread copies only the top-level properties into a new object.'],
        ['nested-shared', 'Says nested objects and arrays are shared by reference, so changing `b.tags` changes `a.tags`; they need their own copy.'],
      ],
      model: 'Spread makes a new top-level object and copies each property into it. For a nested array like tags it copies the reference, not the array, so a.tags and b.tags are the same array and pushing through b changes a. To change a nested value safely I copy that level too: { ...a, tags: [...a.tags, "y"] }.',
      explanation: 'Every immutable update copies the path to the change and shares the rest; the shallow-copy trap is what happens when one level on that path is forgotten.',
    }),
  ]
);

// ---------- Lesson: JSON ----------

const jsonLesson = lesson(
  'json',
  'JSON: stringify, parse, Round-Trips',
  `
## The wire format

JSON is the text format data travels in — API bodies, localStorage, config files. Two functions bridge it to JavaScript:

\`\`\`js
const user = { name: 'Ada', tags: ['math'], active: true };
const text = JSON.stringify(user);
// '{"name":"Ada","tags":["math"],"active":true}'
const back = JSON.parse(text);
back.name                   // 'Ada'
back === user               // false — a brand-new object graph
\`\`\`

Line by line: \`stringify\` serializes a value to a string (note: keys get double quotes; only double quotes are valid JSON). \`parse\` rebuilds a **new** structure from text — equal in content, different in identity. That is why \`JSON.parse(JSON.stringify(x))\` is the quick-and-dirty **deep clone** (with caveats below).

### What survives, what doesn't

JSON knows: objects, arrays, strings, finite numbers, booleans, \`null\`. It does NOT know:

- \`undefined\` — object properties with undefined values are **dropped**; in arrays they become \`null\`
- functions — dropped (or null in arrays)
- \`NaN\`/\`Infinity\` — become \`null\`
- Dates — stringify to ISO strings and do NOT come back as Dates

\`\`\`js
JSON.stringify({ a: undefined, b: 1 })   // '{"b":1}' — a vanished!
\`\`\`

### Pretty printing and parsing safely

\`\`\`js
JSON.stringify(data, null, 2)   // indented, human-readable (the 2 = spaces)
JSON.parse('not json')          // throws SyntaxError — wrap untrusted input in try/catch
\`\`\`

### Common mistakes

- Expecting a Date (or class instance) to survive a round-trip.
- Forgetting parse throws on malformed input — always guard external data.
- Single quotes inside hand-written JSON — invalid.
`,
  [
    quiz({
      slug: 'quiz-json-undefined',
      prompt: "What does `JSON.stringify({ a: undefined, b: 1 })` return?",
      options: [
        "`'{\"a\":undefined,\"b\":1}'`",
        "`'{\"a\":null,\"b\":1}'`",
        "`'{\"b\":1}'`",
        'It throws',
      ],
      answer: 2,
      explanation:
        'undefined does not exist in JSON, so object properties holding it are silently DROPPED from the output (in arrays they become null instead). Data that must survive serialization should use null, which JSON supports.',
    }),
    quiz({
      slug: 'quiz-parse-throws',
      skills: ['error-handling'],
      prompt: "What does `JSON.parse('{bad json}')` do?",
      options: [
        'Returns `null`',
        'Returns `undefined`',
        'Returns the string unchanged',
        'Throws a `SyntaxError`',
      ],
      answer: 3,
      explanation:
        'parse throws on malformed input — it never returns a soft failure. Any JSON arriving from outside (API bodies, localStorage, files) should be parsed inside try/catch, converting the throw into your own error handling.',
    }),
    outputEx({
      slug: 'output-roundtrip-identity',
      code: code`
        const original = { name: 'Ada', scores: [1, 2] };
        const clone = JSON.parse(JSON.stringify(original));
        console.log(clone.name);
        console.log(clone === original);
        console.log(clone.scores === original.scores);
        clone.scores.push(3);
        console.log(original.scores.length);
      `,
      difficulty: 2,
      hints: ['parse builds everything fresh — at every depth.'],
      explanation:
        'The round-trip clone is DEEP: both the outer object and the nested array are new (both identity checks print false), so mutating the clone’s array leaves the original at length 2. Compare spread, which would have shared the inner array.',
    }),
    ...variants(
      [
        { slug: 'stringify-basic', tier: 'core', fn: 'serialize', desc: 'returns the compact JSON string for any JSON-safe value', cases: [{ args: [{ a: 1 }], expect: '{"a":1}' }, { args: [[1, 'x']], expect: '[1,"x"]' }, { args: ['hi'], expect: '"hi"' }], sol: 'export function serialize(value) {\n  return JSON.stringify(value);\n}', hint: 'One call — note strings gain quotes INSIDE the output.', why: 'stringify works on any JSON-safe value, not just objects: a bare string serializes to a QUOTED string — "hi" including the quotes — because the output must itself be valid JSON.' },
        { slug: 'parse-basic', fn: 'deserialize', desc: 'parses a JSON string and returns the value', cases: [{ args: ['{"a":1}'], expect: { a: 1 } }, { args: ['[1,2]'], expect: [1, 2] }, { args: ['true'], expect: true }, { args: ['null'], expect: null }], sol: 'export function deserialize(text) {\n  return JSON.parse(text);\n}', hint: 'JSON.parse is the inverse of stringify.', why: "parse handles every JSON value form: objects, arrays, and bare literals like 'true' and 'null'. The output is real JavaScript data — booleans are booleans, not strings." },
        { slug: 'pretty-print', fn: 'prettyPrint', desc: 'returns the JSON string of `value` indented with 2 spaces (the three-argument stringify)', cases: [{ args: [{ a: 1 }], expect: '{\n  "a": 1\n}' }, { args: [[1]], expect: '[\n  1\n]' }], sol: 'export function prettyPrint(value) {\n  return JSON.stringify(value, null, 2);\n}', hint: 'JSON.stringify(value, null, 2) — the third argument is the indent.', why: 'The third argument turns on pretty-printing with that many spaces of indentation (the second, null here, is the rarely-used replacer). Config files and debug output want this; network payloads stay compact.' },
        { slug: 'safe-parse', tier: 'core', skills: ['error-handling', 'crud-validation'], reviewOf: 'arrays-objects/objects/json/storage-challenge', fn: 'safeParse', desc: 'parses a JSON string, returning `fallback` instead of throwing on invalid input (args: text, fallback)', cases: [{ args: ['{"ok":true}', null], expect: { ok: true } }, { args: ['not json', 'oops'], expect: 'oops' }, { args: ['', null], expect: null }], sol: 'export function safeParse(text, fallback) {\n  try {\n    return JSON.parse(text);\n  } catch {\n    return fallback;\n  }\n}', hint: 'try { parse } catch { fallback }.', why: 'try/catch converts the SyntaxError into a controlled fallback — the standard wrapper around any parse of external text (the empty string is invalid JSON too, as the third case shows). Note a catch with no binding is legal when the error itself is unused.' },
        { slug: 'deep-clone', skills: ['immutability'], fn: 'deepClone', desc: 'returns a DEEP copy of a JSON-safe value via the stringify/parse round-trip', cases: [{ args: [{ a: { b: [1, 2] } }], expect: { a: { b: [1, 2] } } }, { args: [[{ x: 1 }]], expect: [{ x: 1 }] }], sol: 'export function deepClone(value) {\n  return JSON.parse(JSON.stringify(value));\n}', hint: 'Out to text and back — everything is rebuilt.', why: 'Serializing flattens the structure to text with no references at all; parsing rebuilds every object and array fresh. Limits inherited from JSON: Dates/functions/undefined do not survive. (structuredClone is the modern native alternative.)' },
        { slug: 'json-lossy', fn: 'roundTripKeys', desc: 'returns the array of keys that SURVIVE a JSON round-trip of `obj` (stringify then parse, then Object.keys)', cases: [{ args: [{ a: 1, b: undefined, c: null }], expect: ['a', 'c'] }, { args: [{ x: 'ok' }], expect: ['x'] }], sol: 'export function roundTripKeys(obj) {\n  return Object.keys(JSON.parse(JSON.stringify(obj)));\n}', hint: 'Round-trip first, THEN read the keys.', why: 'The round-trip makes JSON’s lossiness observable: the undefined-valued key vanishes while the null-valued key survives — null is a JSON citizen, undefined is not. Auditing what serialization drops is a real debugging move.' },
        { slug: 'stringify-array-of-objects', skills: ['data-transformation'], fn: 'toJsonLines', desc: 'converts an array of objects to an array of compact JSON strings, one per object (the JSONL idea): `[{a:1}]` → `[\'{"a":1}\']`', cases: [{ args: [[{ a: 1 }, { b: 2 }]], expect: ['{"a":1}', '{"b":2}'] }, { args: [[]], expect: [] }], sol: 'export function toJsonLines(items) {\n  return items.map((item) => JSON.stringify(item));\n}', hint: 'map each object through stringify.', why: 'Serializing per element (rather than one giant array) is the JSON-Lines format used for logs and streaming: each line stands alone, so one corrupt record cannot break the rest of the file.' },
      ],
      (p) =>
        pureFnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
          tier: p.tier,
        })
    ),
    reviewEx({
      slug: 'review-json-boundary',
      tier: 'core',
      title: 'Review: preferences and profile JSON',
      skills: ['error-handling', 'crud-validation'],
      prompt: 'This module saves user preferences to `localStorage` (passed in as `storage`) and sends a profile as an HTTP response. `prefs.lastSeen` is a `Date` when it is saved. Review it: flag each line with a problem and tag it. Leave correct lines alone.',
      code: code`
        export function loadPrefs(storage) {
          const prefs = JSON.parse(storage.getItem('prefs'));
          return { theme: prefs.theme ?? 'light', lastSeen: prefs.lastSeen };
        }

        export function savePrefs(storage, prefs) {
          storage.setItem('prefs', JSON.stringify(prefs));
        }

        export function sendProfile(res, user) {
          res.end(JSON.stringify(user));
        }
      `,
      issues: [
        { match: "const prefs = JSON.parse(storage.getItem('prefs'));", category: 'bug', note: 'Stored text is outside input: a corrupted value makes `JSON.parse` throw, and on a first visit `getItem` returns `null`, so `prefs` is `null` and the next line throws. Parse inside try/catch and fall back to defaults.' },
        { match: 'lastSeen: prefs.lastSeen', category: 'bug', note: 'JSON has no Date type: `stringify` saved an ISO string, so `lastSeen` comes back as a string and `lastSeen.getTime()` fails later. Revive it with `new Date(prefs.lastSeen)`.' },
        { match: 'res.end(JSON.stringify(user));', category: 'security', note: 'Serializing the whole user row publishes every column, including `password_hash`. Send an explicit DTO with the fields the client needs.' },
      ],
      hints: ['For each JSON call, ask what happens with bad input, what types survive the round trip, and what fields go out.'],
      explanation:
        '`savePrefs` is fine: stringify on the way out cannot fail for plain data. The three problems are the three JSON boundary rules from this lesson: parse untrusted text inside try, remember that Dates (and `undefined`) do not survive, and never stringify an internal object straight into a response.',
    }),
    pureFnEx({
      slug: 'extract-nested',
      skills: ['error-handling'],
      title: 'Parse then reach inside',
      prompt:
        "Export `cityOf(userJson)` that parses a user JSON string and returns `user.address.city`, or `null` when the string is invalid JSON or the path is missing.",
      fn: 'cityOf',
      cases: [
        { args: ['{"name":"Ada","address":{"city":"London"}}'], expect: 'London' },
        { args: ['{"name":"Bob"}'], expect: null },
        { args: ['garbage'], expect: null },
      ],
      difficulty: 2,
      starter: 'export function cityOf(userJson) {\n  // your code here\n}\n',
      solution: code`
        export function cityOf(userJson) {
          try {
            const user = JSON.parse(userJson);
            return user?.address?.city ?? null;
          } catch {
            return null;
          }
        }
      `,
      hints: [
        'Two failure modes: bad JSON (try/catch) and missing path (?. with ?? null).',
      ],
      explanation:
        'Defense in two layers: try/catch absorbs the SyntaxError of malformed text, while optional chaining (previewing the nested-data lesson) turns a missing address into undefined, normalized to null. Parsing and then immediately navigating is what every API client does with a response body.',
    }),
    pureFnEx({
      slug: 'merge-json-configs',
      title: 'Merge JSON configs',
      prompt:
        'Export `mergeConfigs(baseJson, overrideJson)` parsing two JSON object strings and returning the MERGED OBJECT (not a string) where override keys win.',
      fn: 'mergeConfigs',
      cases: [
        { args: ['{"theme":"light","size":14}', '{"theme":"dark"}'], expect: { theme: 'dark', size: 14 } },
        { args: ['{}', '{"a":1}'], expect: { a: 1 } },
      ],
      difficulty: 2,
      starter: 'export function mergeConfigs(baseJson, overrideJson) {\n  // your code here\n}\n',
      solution: code`
        export function mergeConfigs(baseJson, overrideJson) {
          return { ...JSON.parse(baseJson), ...JSON.parse(overrideJson) };
        }
      `,
      hints: ['Parse both, spread both — override last.'],
      explanation:
        'Parse first, THEN merge — you cannot merge strings. The spread-merge from the destructuring lesson applies unchanged once the data is back in object form: deserialize at the boundary, work with real objects inside.',
    }),
    codeEx({
      slug: 'storage-challenge',
      skills: ['crud-validation', 'error-handling'],
      title: 'Challenge: versioned storage codec',
      prompt: code`
        Build a localStorage-style codec (pure functions — no real storage):
        - \`pack(data)\` → JSON string of \`{ v: 1, data }\` (wrap the payload with a version field)
        - \`unpack(text)\` → the original \`data\` for a valid v1 envelope.
          Return \`null\` when: text is invalid JSON, the parsed value is not an object or is null, \`v !== 1\`, or there is no \`data\` key.
        \`unpack(pack(x))\` must equal \`x\` for JSON-safe x — including falsy payloads like \`0\` or \`false\`!
      `,
      difficulty: 3,
      starter: code`
        export function pack(data) {
          // your code here
        }

        export function unpack(text) {
          // your code here
        }
      `,
      solution: code`
        export function pack(data) {
          return JSON.stringify({ v: 1, data });
        }

        export function unpack(text) {
          let parsed;
          try {
            parsed = JSON.parse(text);
          } catch {
            return null;
          }
          if (typeof parsed !== 'object' || parsed === null) return null;
          if (parsed.v !== 1) return null;
          if (!Object.hasOwn(parsed, 'data')) return null;
          return parsed.data;
        }
      `,
      tests: [
        { name: 'round-trips an object', code: "assert.equal(typeof mod.pack, 'function', 'export pack'); assert.equal(typeof mod.unpack, 'function', 'export unpack'); assert.deepStrictEqual(mod.unpack(mod.pack({ a: [1, 2] })), { a: [1, 2] });" },
        { name: 'round-trips falsy payloads', code: 'assert.strictEqual(mod.unpack(mod.pack(0)), 0); assert.strictEqual(mod.unpack(mod.pack(false)), false);' },
        { name: 'pack format', code: 'assert.deepStrictEqual(JSON.parse(mod.pack(42)), { v: 1, data: 42 });' },
        { name: 'invalid JSON → null', code: "assert.strictEqual(mod.unpack('{oops'), null);" },
        { name: 'wrong version → null', code: 'assert.strictEqual(mod.unpack(JSON.stringify({ v: 2, data: 1 })), null);' },
        { name: 'non-object JSON → null', code: "assert.strictEqual(mod.unpack('42'), null);" },
        { name: 'JSON null → null (checked before reading .v)', code: "assert.strictEqual(mod.unpack('null'), null);" },
        { name: 'missing data key → null', code: 'assert.strictEqual(mod.unpack(JSON.stringify({ v: 1 })), null);' },
      ],
      hints: [
        'pack: wrap, then stringify — { v: 1, data } uses property shorthand.',
        'unpack validates in layers: parse (try/catch) → object? → v === 1? → hasOwn data?',
        'The falsy-payload requirement is why you must check hasOwn, not `parsed.data ?? null`.',
      ],
      explanation:
        'An envelope with a version field is how real apps store data they may need to migrate later. unpack is a gauntlet of guards in dependency order — parseability, shape, version, presence — each failing to the same null. The subtle trap the tests force: payloads like 0 or false mean `parsed.data || null`-style shortcuts corrupt valid data; only the existence check (hasOwn) honors every JSON-safe payload.',
    }),
    explainBack({
      slug: 'explain-json-boundary',
      title: 'Explain it back: JSON at the boundary',
      prompt: 'Explain what can go wrong when you `JSON.parse` text from storage or a request, and which values do not survive a `JSON.stringify` round trip.',
      rubric: [
        ['parse-throws', 'Says `JSON.parse` throws a `SyntaxError` on bad text, so it needs `try/catch` and a shape check.'],
        ['lossy-values', 'Names lossy values: `undefined` and functions are dropped, and a `Date` comes back as a string.'],
      ],
      model: 'JSON.parse throws a SyntaxError on malformed text, so I parse inside try/catch, and valid JSON can still have the wrong shape, so I check it too. JSON is lossy: undefined values and functions disappear on stringify, and a Date becomes a string that I must convert back myself.',
      explanation: 'Treat every parse as untrusted input: it can throw, and it can succeed with data your code does not expect. The same rule applies to request bodies in the backend courses.',
    }),
  ]
);

export default module_('objects', 'Objects', [
  objectBasicsLesson,
  objectMethodsLesson,
  destructuringLesson,
  jsonLesson,
]);
