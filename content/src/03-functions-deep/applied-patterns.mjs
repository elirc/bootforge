import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { pipeSuite } from './test-drills.mjs';
import systemsViewLesson from './systems-view.mjs';

// ---------- Lesson: pure-functions ----------

const pureFunctionsLesson = lesson(
  'pure-functions',
  'Pure Functions & Side Effects',
  `
## Pure functions

A function is **pure** when it (1) returns the same output for the same inputs, every time, and (2) has **no side effects** — it doesn't mutate its arguments, touch global state, log, or do I/O. Pure functions are trivially testable (call, assert, done), safe to cache, and safe to run in any order.

### Worked example: impure vs pure

\`\`\`js
// IMPURE: mutates the argument
function addItemImpure(cart, item) {
  cart.push(item);        // the caller's array changed!
  return cart;
}

// PURE: builds a new array
function addItemPure(cart, item) {
  return [...cart, item]; // caller's array untouched
}
\`\`\`

Line by line: \`push\` mutates the array the caller handed in — a side effect that can corrupt state far away from this code. The pure version spreads the old elements into a **new** array and appends; the input survives unchanged. The same trick for objects: \`{ ...obj, key: newValue }\`.

**Referential transparency** is the payoff: a call like \`addItemPure(['a'], 'b')\` can be replaced by its result \`['a', 'b']\` anywhere, without changing the program. That property is what makes memoization (last lesson!) safe.

### Common mistakes

- \`arr.sort()\`, \`arr.reverse()\`, \`arr.splice()\`, \`arr.push()\` all mutate. Copy first: \`[...arr]\`.
- Spread is a **shallow** copy — nested objects are still shared.
- Reading a module-level variable inside a function silently makes it impure; pass it as a parameter instead.
`,
  [
    quiz({
      slug: 'quiz-pure-def',
      prompt: 'Which two properties define a pure function?',
      options: [
        'It is short, and it always has a return statement',
        'Same inputs → same output, and no side effects',
        'It uses const only, and never loops',
        'It is exported, and it has tests',
      ],
      answer: 1,
      explanation:
        'Determinism (same inputs always give the same output) plus no side effects (no mutation, I/O, or global reads/writes) — both are required. A deterministic function that also logs is still impure.',
    }),
    quiz({
      slug: 'quiz-which-impure',
      prompt: 'Which of these function bodies is PURE?',
      options: [
        '`return n * Math.random();`',
        '`console.log(n); return n;`',
        '`return n * 2;`',
        '`total += n; return total;` (total declared outside)',
      ],
      answer: 2,
      explanation:
        '`n * 2` depends only on its input and changes nothing. The others fail one test each: Math.random breaks determinism, console.log is a side effect (I/O), and writing an outer variable is both nondeterministic and a side effect.',
    }),
    quiz({
      slug: 'quiz-ref-transparency',
      prompt: 'What does it mean that a pure function call is "referentially transparent"?',
      options: [
        'Its source code is publicly readable',
        'The call can be replaced by its result value without changing program behavior',
        'It can see variables through closures',
        'It always returns a reference to shared data rather than a fresh copy of the value',
      ],
      answer: 1,
      explanation:
        'If `double(4)` always equals 8 and does nothing else, any occurrence of `double(4)` can be swapped for `8`. That substitutability is what lets compilers, caches, and your own reasoning treat calls as values.',
    }),
    quiz({
      slug: 'quiz-why-testable',
      prompt: 'Why are pure functions the easiest code to test?',
      options: [
        'They never throw exceptions',
        'A test just calls it with inputs and asserts on the return value: no setup, mocks or cleanup',
        'Test runners execute pure functions faster, because they can skip setting up mocks and cleanup',
        'They cannot contain bugs',
      ],
      answer: 1,
      explanation:
        'With no hidden inputs (globals, clocks, network) and no hidden outputs (mutations, logs), the entire behavior is visible at the call boundary. Arrange-act-assert collapses to act-assert.',
    }),
    quiz({
      slug: 'quiz-mutating-methods',
      prompt: 'Which group contains ONLY array methods that mutate the array they are called on?',
      options: [
        'map, filter, slice',
        'push, sort, splice, reverse',
        'concat, includes, join',
        'find, some, every',
      ],
      answer: 1,
      explanation:
        'push, sort, splice, and reverse all change the receiver in place — the mutation list to memorize. map/filter/slice/concat return new arrays and leave the original alone, which is why pure code leans on them.',
    }),
    outputEx({
      slug: 'output-mutation-compare',
      skills: ['immutability'],
      code: code`
        function addImpure(cart, item) {
          cart.push(item);
          return cart;
        }
        function addPure(cart, item) {
          return [...cart, item];
        }
        const a = ['x'];
        const b = addImpure(a, 'y');
        console.log(a.length, b === a);
        const c = ['x'];
        const d = addPure(c, 'z');
        console.log(c.length, d === c);
      `,
      difficulty: 2,
      hints: ['push mutates and returns the same array; spread builds a new one.'],
      explanation:
        'The impure version grew the caller\u2019s array (length 2) and returned the very same object (`b === a` is true). The pure version left the input at length 1 and returned a different object (false). Checking `===` identity is how the tests in this lesson catch mutation.',
    }),
    outputEx({
      slug: 'output-alias-object',
      skills: ['immutability'],
      code: code`
        function renameImpure(user, name) {
          user.name = name;
          return user;
        }
        const original = { name: 'Ada', role: 'admin' };
        const copy = original;
        renameImpure(copy, 'Grace');
        console.log(original.name);
        console.log(copy === original);
      `,
      difficulty: 2,
      hints: ['Assigning an object to a new variable copies the REFERENCE, not the object.'],
      explanation:
        '`copy` and `original` are two names for one object, so mutating through either name changes "both". This aliasing is why impure functions cause spooky action at a distance — and why pure functions return fresh objects instead.',
    }),
    outputEx({
      slug: 'output-same-input-same-output',
      code: code`
        const area = (w, h) => w * h;
        console.log(area(3, 4));
        console.log(area(3, 4));
        const results = [area(2, 5), area(2, 5)];
        console.log(results[0] === results[1]);
      `,
      explanation:
        'A pure function is a reliable mapping: `area(3, 4)` is 12 today, tomorrow, and in any order of calls. The two stored results are identical, which is precisely what makes caching a pure function safe.',
    }),
    ...variants(
      [
        {
          slug: 'append-item',
          skills: ['immutability'],
          title: 'Append without mutating',
          prompt: 'Export `appendItem(arr, item)` returning a NEW array with `item` added at the end. The input array must not change.',
          starter: 'export function appendItem(arr, item) {\n  // your code here\n}\n',
          sol: 'export function appendItem(arr, item) {\n  return [...arr, item];\n}',
          tests: [
            { name: 'appends', code: "assert.equal(typeof mod.appendItem, 'function', 'export appendItem'); assert.deepStrictEqual(mod.appendItem([1, 2], 3), [1, 2, 3]);" },
            { name: 'input untouched, new object returned', code: 'const input = [1, 2]; const out = mod.appendItem(input, 3); assert.deepStrictEqual(input, [1, 2]); assert.notStrictEqual(out, input);' },
            { name: "an array item is added as one element", code: "assert.deepStrictEqual(mod.appendItem([1], [2, 3]), [1, [2, 3]]); assert.deepStrictEqual(mod.appendItem([], undefined), [undefined]);" },
          ],
          nudge: "The input must stay unchanged, so build a new array.",
          hint: 'Spread the old array into a new literal, then the item.',
          why: 'Spread copies the elements into a brand-new array, so the caller\u2019s data is safe. push would be shorter — and wrong, because the test asserts the input survives.',
        },
        {
          slug: 'remove-at',
          skills: ['immutability'],
          title: 'Remove by index',
          prompt: 'Export `removeAt(arr, i)` returning a NEW array without the element at index `i` (input unchanged). Out-of-range `i` returns a copy of the whole array.',
          starter: 'export function removeAt(arr, i) {\n  // your code here\n}\n',
          sol: 'export function removeAt(arr, i) {\n  return arr.filter((_, index) => index !== i);\n}',
          tests: [
            { name: 'removes middle', code: "assert.equal(typeof mod.removeAt, 'function', 'export removeAt'); assert.deepStrictEqual(mod.removeAt(['a', 'b', 'c'], 1), ['a', 'c']);" },
            { name: 'input untouched', code: "const input = ['a', 'b']; mod.removeAt(input, 0); assert.deepStrictEqual(input, ['a', 'b']);" },
            { name: 'out of range → copy', code: 'assert.deepStrictEqual(mod.removeAt([1, 2], 9), [1, 2]);' },
          ],
          hint: 'filter by index — keep everything whose index is not i. (splice mutates!)',
          why: 'filter builds a new array by construction, so purity comes free; the index-based predicate drops exactly one position. splice would mutate, and slice-and-concat works too but reads worse.',
        },
        {
          slug: 'update-at',
          skills: ['immutability'],
          title: 'Update by index',
          prompt: 'Export `updateAt(arr, i, value)` returning a NEW array where index `i` holds `value` (input unchanged).',
          starter: 'export function updateAt(arr, i, value) {\n  // your code here\n}\n',
          sol: 'export function updateAt(arr, i, value) {\n  return arr.map((item, index) => (index === i ? value : item));\n}',
          tests: [
            { name: 'replaces one slot', code: "assert.equal(typeof mod.updateAt, 'function', 'export updateAt'); assert.deepStrictEqual(mod.updateAt([10, 20, 30], 1, 99), [10, 99, 30]);" },
            { name: 'input untouched', code: 'const input = [1, 2]; mod.updateAt(input, 0, 5); assert.deepStrictEqual(input, [1, 2]);' },
            { name: "the first and last index", code: "assert.deepStrictEqual(mod.updateAt(['a', 'b', 'c'], 0, 'z'), ['z', 'b', 'c']); assert.deepStrictEqual(mod.updateAt(['a', 'b', 'c'], 2, null), ['a', 'b', null]);" },
          ],
          nudge: "Build a new array that matches the old one except at index i.",
          hint: 'map every element; swap in the new value only at the matching index.',
          why: 'map visits every slot and the ternary swaps exactly one — a copy-with-one-change in a single expression. This is how reducers update one row of a list immutably.',
        },
        {
          slug: 'set-prop',
          skills: ['immutability'],
          title: 'Set a property purely',
          prompt: 'Export `setProp(obj, key, value)` returning a NEW object with all of `obj`\u2019s properties plus `key` set to `value` (input unchanged).',
          starter: 'export function setProp(obj, key, value) {\n  // your code here\n}\n',
          sol: 'export function setProp(obj, key, value) {\n  return { ...obj, [key]: value };\n}',
          tests: [
            { name: 'sets a key', code: "assert.equal(typeof mod.setProp, 'function', 'export setProp'); assert.deepStrictEqual(mod.setProp({ a: 1 }, 'b', 2), { a: 1, b: 2 });" },
            { name: 'overwrites existing', code: "assert.deepStrictEqual(mod.setProp({ a: 1 }, 'a', 9), { a: 9 });" },
            { name: 'input untouched', code: "const input = { a: 1 }; mod.setProp(input, 'b', 2); assert.deepStrictEqual(input, { a: 1 });" },
          ],
          hint: 'Spread the object; use a computed property name [key] for the new entry.',
          why: 'Object spread copies the old entries into a fresh object; `[key]: value` (a computed property) lands last, so it wins over any existing entry with the same name. This one-liner is the heart of every immutable state update.',
        },
        {
          slug: 'remove-prop',
          skills: ['immutability'],
          title: 'Remove a property purely',
          prompt: 'Export `removeProp(obj, key)` returning a NEW object with every property of `obj` except `key` (input unchanged).',
          starter: 'export function removeProp(obj, key) {\n  // your code here\n}\n',
          sol: 'export function removeProp(obj, key) {\n  const copy = { ...obj };\n  delete copy[key];\n  return copy;\n}',
          tests: [
            { name: 'drops the key', code: "assert.equal(typeof mod.removeProp, 'function', 'export removeProp'); assert.deepStrictEqual(mod.removeProp({ a: 1, b: 2 }, 'a'), { b: 2 });" },
            { name: 'input untouched', code: "const input = { a: 1, b: 2 }; mod.removeProp(input, 'a'); assert.deepStrictEqual(input, { a: 1, b: 2 });" },
            { name: 'missing key → plain copy', code: "assert.deepStrictEqual(mod.removeProp({ a: 1 }, 'zzz'), { a: 1 });" },
          ],
          nudge: "Never delete from obj itself; work on a copy.",
          hint: 'Copy first, then delete from the COPY.',
          why: 'delete is a mutation — but mutating your own fresh copy is fine; purity is about the caller\u2019s data. "Copy, then mutate the copy locally" is a legitimate and common implementation of a pure interface.',
        },
        {
          slug: 'increment-field',
          skills: ['immutability'],
          title: 'Increment a field purely',
          prompt: 'Export `incrementField(obj, key)` returning a NEW object where `obj[key]` is one higher (treat a missing key as 0). Input unchanged.',
          starter: 'export function incrementField(obj, key) {\n  // your code here\n}\n',
          sol: 'export function incrementField(obj, key) {\n  return { ...obj, [key]: (obj[key] ?? 0) + 1 };\n}',
          tests: [
            { name: 'increments existing', code: "assert.equal(typeof mod.incrementField, 'function', 'export incrementField'); assert.deepStrictEqual(mod.incrementField({ clicks: 4 }, 'clicks'), { clicks: 5 });" },
            { name: 'missing starts at 0', code: "assert.deepStrictEqual(mod.incrementField({}, 'clicks'), { clicks: 1 });" },
            { name: 'input untouched', code: "const input = { n: 1 }; mod.incrementField(input, 'n'); assert.deepStrictEqual(input, { n: 1 });" },
          ],
          hint: 'setProp with a value computed from the old one; ?? 0 handles missing.',
          why: 'The new value is derived from the old object, then written into a fresh one — read old, build new, never touch old. `?? 0` makes the missing-key case explicit instead of producing NaN.',
        },
        {
          slug: 'sort-copy',
          skills: ['immutability'],
          title: 'Sorted copy',
          prompt: 'Export `sortCopy(nums)` returning a NEW array of the numbers sorted ascending; the input order must be preserved.',
          starter: 'export function sortCopy(nums) {\n  // your code here\n}\n',
          sol: 'export function sortCopy(nums) {\n  return [...nums].sort((a, b) => a - b);\n}',
          tests: [
            { name: 'sorts ascending', code: "assert.equal(typeof mod.sortCopy, 'function', 'export sortCopy'); assert.deepStrictEqual(mod.sortCopy([3, 1, 10, 2]), [1, 2, 3, 10]);" },
            { name: 'input order preserved', code: 'const input = [3, 1, 2]; mod.sortCopy(input); assert.deepStrictEqual(input, [3, 1, 2]);' },
            { name: "numeric order, not text order", code: "assert.deepStrictEqual(mod.sortCopy([10, 9, 100, -1]), [-1, 9, 10, 100]);" },
          ],
          nudge: "Sorting changes the array it runs on, so sort a copy, with a numeric comparator.",
          hint: 'Spread into a new array BEFORE sorting; remember the numeric comparator.',
          why: 'Two traps in one exercise: sort mutates (fixed by copying first) and sorts stringly by default (fixed by `(a, b) => a - b`). The modern built-in `toSorted` exists precisely because this pair of mistakes is so common.',
        },
        {
          slug: 'reverse-copy',
          skills: ['immutability'],
          title: 'Reversed copy',
          prompt: 'Export `reverseCopy(arr)` returning a NEW reversed array; input unchanged.',
          starter: 'export function reverseCopy(arr) {\n  // your code here\n}\n',
          sol: 'export function reverseCopy(arr) {\n  return [...arr].reverse();\n}',
          tests: [
            { name: 'reverses', code: "assert.equal(typeof mod.reverseCopy, 'function', 'export reverseCopy'); assert.deepStrictEqual(mod.reverseCopy([1, 2, 3]), [3, 2, 1]);" },
            { name: 'input untouched', code: 'const input = [1, 2, 3]; mod.reverseCopy(input); assert.deepStrictEqual(input, [1, 2, 3]);' },
            { name: "short arrays still give a new array", code: "const one = [1]; const r = mod.reverseCopy(one); assert.deepStrictEqual(r, [1]); assert.notStrictEqual(r, one); assert.deepStrictEqual(mod.reverseCopy([]), []);" },
          ],
          nudge: "Reversing changes the array it runs on, so reverse a copy.",
          hint: 'reverse() mutates — copy first.',
          why: 'Same copy-first discipline as sortCopy: the mutating built-in runs on a private copy, so the interface stays pure. If you remember ONE list — sort, reverse, splice, push, pop, shift mutate — you will avoid most purity bugs.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'toggle-flag',
      skills: ['immutability'],
      title: 'Toggle a boolean field purely',
      prompt: 'Export `toggleFlag(obj, key)` returning a NEW object where the boolean at `key` is flipped (treat a missing key as `false`, so it becomes `true`). Input unchanged.',
      difficulty: 2,
      starter: 'export function toggleFlag(obj, key) {\n  // your code here\n}\n',
      solution: 'export function toggleFlag(obj, key) {\n  return { ...obj, [key]: !(obj[key] ?? false) };\n}',
      tests: [
        { name: 'flips true to false', code: "assert.equal(typeof mod.toggleFlag, 'function', 'export toggleFlag'); assert.deepStrictEqual(mod.toggleFlag({ dark: true, size: 1 }, 'dark'), { dark: false, size: 1 });" },
        { name: 'missing key becomes true', code: "assert.deepStrictEqual(mod.toggleFlag({}, 'dark'), { dark: true });" },
        { name: 'input untouched', code: "const input = { on: true }; mod.toggleFlag(input, 'on'); assert.deepStrictEqual(input, { on: true });" },
      ],
      hints: ["Build a new object; the value at key becomes the opposite of the old one, with missing meaning false.", 'Spread plus a computed key whose value is the negation of the old one.'],
      explanation:
        'Read the old value, derive the new one, write it into a fresh object — the standard pure update, applied to a boolean. `!(obj[key] ?? false)` makes the missing-key behavior explicit; plain `!obj[key]` happens to work too but hides the decision.',
    }),
    codeEx({
      slug: 'mark-done',
      skills: ['immutability'],
      reviewOf: 'functions-deep/applied-patterns/pure-functions/cart-reducer-challenge',
      title: 'Update one todo',
      prompt:
        'Export `markDone(todos, id)` where `todos` is an array of `{ id, text, done }`. Return a NEW array where the todo with the matching `id` has `done: true`; all other todos and the input array are unchanged (unmatched id → identical-looking copy).',
      difficulty: 2,
      starter: 'export function markDone(todos, id) {\n  // your code here\n}\n',
      solution: code`
        export function markDone(todos, id) {
          return todos.map((todo) =>
            todo.id === id ? { ...todo, done: true } : todo
          );
        }
      `,
      tests: [
        { name: 'marks the matching todo', code: "assert.equal(typeof mod.markDone, 'function', 'export markDone'); const todos = [{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: false }]; assert.deepStrictEqual(mod.markDone(todos, 2), [{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: true }]);" },
        { name: 'input array and objects untouched', code: "const todos = [{ id: 1, text: 'a', done: false }]; mod.markDone(todos, 1); assert.deepStrictEqual(todos, [{ id: 1, text: 'a', done: false }]);" },
        { name: 'unknown id → unchanged content', code: "const todos = [{ id: 1, text: 'a', done: false }]; assert.deepStrictEqual(mod.markDone(todos, 99), todos);" },
      ],
      hints: [
        'map over the todos; only the matching one gets a new object.',
        '{ ...todo, done: true } copies the todo with one field changed.',
      ],
      explanation:
        'map gives a new outer array; the spread gives a new object for the ONE todo that changes. Untouched todos can be reused as-is — immutability only requires new objects along the changed path. This exact map-with-spread is the body of half the Redux reducers ever written.',
    }),
    codeEx({
      slug: 'merge-settings',
      skills: ['immutability'],
      title: 'Merge settings purely',
      prompt:
        'Export `mergeSettings(defaults, overrides)` returning a NEW object with every key of `defaults`, where keys present in `overrides` win. Neither input may change.',
      difficulty: 2,
      starter: 'export function mergeSettings(defaults, overrides) {\n  // your code here\n}\n',
      solution: 'export function mergeSettings(defaults, overrides) {\n  return { ...defaults, ...overrides };\n}',
      tests: [
        { name: 'overrides win', code: "assert.equal(typeof mod.mergeSettings, 'function', 'export mergeSettings'); assert.deepStrictEqual(mod.mergeSettings({ theme: 'light', size: 10 }, { theme: 'dark' }), { theme: 'dark', size: 10 });" },
        { name: 'inputs untouched', code: "const d = { a: 1 }; const o = { a: 2 }; mod.mergeSettings(d, o); assert.deepStrictEqual(d, { a: 1 }); assert.deepStrictEqual(o, { a: 2 });" },
        { name: 'empty overrides', code: 'assert.deepStrictEqual(mod.mergeSettings({ a: 1 }, {}), { a: 1 });' },
      ],
      hints: ['Spread both into one literal; later spreads win conflicts.'],
      explanation:
        'In an object literal, later entries overwrite earlier ones — so spreading defaults first and overrides second implements "overrides win" with zero logic. Object.assign({}, defaults, overrides) is the older spelling; both are shallow merges.',
    }),
    codeEx({
      slug: 'fix-accumulator',
      title: 'Fix: the leaky total',
      prompt:
        'This `sumPrices` uses a module-level accumulator, so calling it twice returns a doubled answer. Make it pure: same input, same output, every time.',
      difficulty: 2,
      starter: code`
        let total = 0; // bug: survives between calls

        export function sumPrices(prices) {
          for (const p of prices) {
            total += p;
          }
          return total;
        }
      `,
      solution: code`
        export function sumPrices(prices) {
          let total = 0;
          for (const p of prices) {
            total += p;
          }
          return total;
        }
      `,
      tests: [
        { name: 'sums once', code: "assert.equal(typeof mod.sumPrices, 'function', 'export sumPrices'); assert.equal(mod.sumPrices([1, 2, 3]), 6);" },
        { name: 'same answer on repeat calls', code: 'mod.sumPrices([5, 5]); assert.equal(mod.sumPrices([5, 5]), 10, "second call must not remember the first");' },
        { name: 'empty → 0', code: 'assert.equal(mod.sumPrices([]), 0);' },
      ],
      hints: [
        'Where does `total` live between calls?',
        'Move the declaration inside the function so each call starts fresh at 0.',
      ],
      explanation:
        'Module-level state made the function remember previous calls — the second invocation started from the old total, breaking determinism. Moving `let total = 0` inside the function scope resets it per call. State lifetime should match state purpose: per-call state belongs in the call.',
    }),
    codeEx({
      slug: 'fix-global-read',
      title: 'Fix: hidden input',
      prompt:
        'This `priceWithTax` secretly reads a module-level `TAX_RATE`, so its output can\u2019t be understood from its arguments. Refactor it to take the rate as a **second parameter** `priceWithTax(cents, rate)` instead (keep the rounding).',
      difficulty: 2,
      starter: code`
        const TAX_RATE = 0.08; // hidden input

        export function priceWithTax(cents) {
          return cents + Math.round(cents * TAX_RATE);
        }
      `,
      solution: code`
        export function priceWithTax(cents, rate) {
          return cents + Math.round(cents * rate);
        }
      `,
      tests: [
        { name: 'uses the passed rate', code: "assert.equal(typeof mod.priceWithTax, 'function', 'export priceWithTax'); assert.equal(mod.priceWithTax(1000, 0.08), 1080);" },
        { name: 'different rate, different answer', code: 'assert.equal(mod.priceWithTax(1000, 0.2), 1200);' },
        { name: 'zero rate', code: 'assert.equal(mod.priceWithTax(500, 0), 500);' },
      ],
      hints: [
        'The fix is to make the hidden dependency explicit: add a parameter.',
        'Delete the constant; use the parameter in the same expression.',
      ],
      explanation:
        'Reading an outer constant is not mutation, but it is a hidden input: the function\u2019s behavior can change when the module changes, and tests cannot vary the rate. Promoting hidden inputs to parameters is the standard purification move — and it is exactly what made `makeTax(rate)` in the factories lesson possible.',
    }),
    codeEx({
      slug: 'cart-reducer-challenge',
      skills: ['immutability', 'reducers'],
      title: 'Challenge: a pure cart reducer',
      prompt: code`
        Export \`cartReducer(state, action)\` where state is \`{ items: [{ id, qty }] }\`.
        Actions:
        - \`{ type: 'add', id }\` — if the id exists, return state with that item's qty + 1; otherwise append \`{ id, qty: 1 }\`
        - \`{ type: 'remove', id }\` — drop the item with that id entirely
        - \`{ type: 'clear' }\` — return \`{ items: [] }\`
        - any other type — return the state unchanged
        NEVER mutate the incoming state or its items.
      `,
      difficulty: 3,
      starter: 'export function cartReducer(state, action) {\n  // your code here\n}\n',
      solution: code`
        export function cartReducer(state, action) {
          if (action.type === 'add') {
            const exists = state.items.some((item) => item.id === action.id);
            if (exists) {
              return {
                items: state.items.map((item) =>
                  item.id === action.id ? { ...item, qty: item.qty + 1 } : item
                ),
              };
            }
            return { items: [...state.items, { id: action.id, qty: 1 }] };
          }
          if (action.type === 'remove') {
            return { items: state.items.filter((item) => item.id !== action.id) };
          }
          if (action.type === 'clear') {
            return { items: [] };
          }
          return state;
        }
      `,
      tests: [
        { name: 'add new item', code: "assert.equal(typeof mod.cartReducer, 'function', 'export cartReducer'); assert.deepStrictEqual(mod.cartReducer({ items: [] }, { type: 'add', id: 'a' }), { items: [{ id: 'a', qty: 1 }] });" },
        { name: 'add existing bumps qty', code: "assert.deepStrictEqual(mod.cartReducer({ items: [{ id: 'a', qty: 1 }] }, { type: 'add', id: 'a' }), { items: [{ id: 'a', qty: 2 }] });" },
        { name: 'remove drops the item', code: "assert.deepStrictEqual(mod.cartReducer({ items: [{ id: 'a', qty: 1 }, { id: 'b', qty: 2 }] }, { type: 'remove', id: 'a' }), { items: [{ id: 'b', qty: 2 }] });" },
        { name: 'clear empties', code: "assert.deepStrictEqual(mod.cartReducer({ items: [{ id: 'a', qty: 1 }] }, { type: 'clear' }), { items: [] });" },
        { name: 'never mutates input', code: "const state = { items: [{ id: 'a', qty: 1 }] }; mod.cartReducer(state, { type: 'add', id: 'a' }); mod.cartReducer(state, { type: 'remove', id: 'a' }); assert.deepStrictEqual(state, { items: [{ id: 'a', qty: 1 }] });" },
        { name: 'unknown action → same state', code: "const state = { items: [] }; assert.strictEqual(mod.cartReducer(state, { type: 'wat' }), state);" },
      ],
      hints: [
        'Branch on action.type; each branch builds and returns a new state object.',
        'add has two sub-cases: some() to detect, then map-with-spread or append.',
        'Return the ORIGINAL state object for unknown actions — not a copy.',
      ],
      explanation:
        'A reducer is the pure-function pattern industrialized: `(state, action) → newState` with no mutation, which is what lets Redux and useReducer detect changes by reference and time-travel through history. Each branch uses a tool from this lesson — map-with-spread, filter, append — and the unknown-action branch returns the identical state object so change detection sees "nothing happened".',
    }),
  ]
);

// ---------- Lesson: recursion ----------

const recursionLesson = lesson(
  'recursion',
  'Recursion',
  `
## A function that calls itself

Every recursive function has exactly two parts:

1. **Base case** — the input small enough to answer immediately, WITHOUT recursing.
2. **Recursive case** — do one step of work, then call yourself on a *smaller* input.

Miss the base case (or fail to shrink the input) and the calls never stop — the engine throws \`RangeError: Maximum call stack size exceeded\`.

### Worked example

\`\`\`js
function sumTo(n) {
  if (n <= 0) return 0;      // base case
  return n + sumTo(n - 1);   // one step + smaller problem
}
sumTo(3); // 3 + sumTo(2) → 3 + 2 + sumTo(1) → 3 + 2 + 1 + sumTo(0) → 6
\`\`\`

Trace it: each call *waits* for the inner call to finish, then adds its own \`n\`. The calls stack up going down (3, 2, 1, 0) and the additions happen coming back up. Code before the recursive call runs on the way **down**; code after it runs on the way **up**.

Recursion earns its keep on **nested data** — trees, nested arrays, file systems — where loops need manual stacks:

\`\`\`js
function treeSum(node) {
  let total = node.value;
  for (const child of node.children) total += treeSum(child);
  return total;
}
\`\`\`

A leaf (empty \`children\`) skips the loop — the base case can be implicit.

### Common mistakes

- Forgetting \`return\` on the recursive call: \`sumTo(n - 1)\` computes and discards; you need \`return n + sumTo(n - 1)\`.
- A base case that some inputs skip (e.g. \`n === 0\` when n can start negative — use \`n <= 0\`).
`,
  [
    quiz({
      slug: 'quiz-base-case-missing',
      prompt: 'What happens when a recursive function has no reachable base case?',
      options: [
        'It returns undefined after one pass',
        'The engine detects the endless recursion and returns undefined early',
        'Calls pile up until a RangeError: Maximum call stack size exceeded',
        'It silently converts into a while loop',
      ],
      answer: 2,
      explanation:
        'Each pending call occupies a stack frame. With nothing to stop the descent, frames accumulate until the engine\u2019s stack limit trips. The error to recognize: `RangeError: Maximum call stack size exceeded`.',
    }),
    quiz({
      slug: 'quiz-two-parts',
      prompt: 'Which pair correctly names the two required parts of a recursive function?',
      options: [
        'An accumulator variable and an iterator that walks the input',
        'A base case and a recursive case that shrinks the input',
        'A try block and a catch block',
        'A loop and a return',
      ],
      answer: 1,
      explanation:
        'The base case answers directly; the recursive case does a step of work and recurses on something strictly smaller. "Smaller" is what guarantees the base case is eventually reached.',
    }),
    quiz({
      slug: 'quiz-when-loop',
      prompt: 'For which input shape does recursion beat a simple loop most clearly?',
      options: [
        'A flat array of numbers',
        'A string of characters',
        'Arbitrarily nested data like trees and nested arrays',
        'Two numbers',
      ],
      answer: 2,
      explanation:
        'Flat sequences loop beautifully. But data nested to unknown depth would force a loop to manage its own stack of pending work — which is exactly what the call stack does for free in a recursive solution.',
    }),
    outputEx({
      slug: 'output-countdown',
      code: code`
        function countdown(n) {
          if (n === 0) {
            console.log('liftoff');
            return;
          }
          console.log(n);
          countdown(n - 1);
        }
        countdown(3);
      `,
      explanation:
        'Logging happens BEFORE each recursive call, so the numbers print on the way down: 3, 2, 1, then the base case fires "liftoff". Work placed before the self-call runs in descending order.',
    }),
    outputEx({
      slug: 'output-unwind',
      code: code`
        function climb(n) {
          if (n === 0) return;
          console.log('down ' + n);
          climb(n - 1);
          console.log('up ' + n);
        }
        climb(2);
      `,
      difficulty: 2,
      hints: ['The line AFTER the recursive call runs only when that inner call has fully finished.'],
      explanation:
        'Each frame logs "down" on the way in, waits for the inner call, then logs "up" on the way out — so the "up" lines appear in reverse order (1 then 2). This down-then-unwind shape is the key to reading any recursion trace.',
    }),
    ...variants(
      [
        { slug: 'rec-countdown-list', skills: ['recursion'], fn: 'countdownList', desc: 'returns the array [n, n-1, ..., 1] built recursively (n <= 0 → [])', cases: [{ args: [3], expect: [3, 2, 1] }, { args: [1], expect: [1] }, { args: [0], expect: [] }], sol: 'export function countdownList(n) {\n  if (n <= 0) return [];\n  return [n, ...countdownList(n - 1)];\n}', nudge: "Every recursive function needs a stopping case; here it is n <= 0.", hint: 'This frame contributes n; the recursive call supplies the rest, spread after it.', why: 'The array literal `[n, ...rest]` places this frame’s contribution first and splices the recursively-built remainder after it. Building containers (not just numbers) recursively is the bridge to the tree exercises below.' },
        { slug: 'rec-sum-to', skills: ['recursion'], fn: 'sumTo', desc: 'returns the sum 1 + 2 + ... + n (0 for n <= 0). Use recursion, not a loop', cases: [{ args: [3], expect: 6 }, { args: [1], expect: 1 }, { args: [0], expect: 0 }, { args: [10], expect: 55 }], sol: 'export function sumTo(n) {\n  if (n <= 0) return 0;\n  return n + sumTo(n - 1);\n}', nudge: "Every recursive function needs a stopping case; here it is n <= 0, which sums to 0.", hint: 'Base: n <= 0 → 0. Step: n plus the sum below it.', why: 'The base case anchors at 0; each frame contributes its own n and delegates the rest. `n <= 0` (not `=== 0`) also terminates for negative inputs — a defensive base case.' },
        { slug: 'rec-factorial', skills: ['recursion'], fn: 'factorial', desc: 'returns n! (factorial), with 0! = 1. Use recursion', cases: [{ args: [0], expect: 1 }, { args: [1], expect: 1 }, { args: [5], expect: 120 }], sol: 'export function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}', nudge: "Stop when n is 0 or 1; otherwise use the factorial of a smaller number.", hint: 'Base: n <= 1 → 1. Step: n times the factorial below.', why: 'Multiplication replaces addition but the skeleton is identical to sumTo. The base returns 1 because 1 is the multiplicative identity — returning 0 would zero out every product.' },
        { slug: 'rec-power', skills: ['recursion'], fn: 'power', desc: 'returns base raised to exp (exp a non-negative integer), recursively — power(2, 5) → 32, anything to the 0 → 1', cases: [{ args: [2, 5], expect: 32 }, { args: [3, 0], expect: 1 }, { args: [10, 2], expect: 100 }], sol: 'export function power(base, exp) {\n  if (exp === 0) return 1;\n  return base * power(base, exp - 1);\n}', nudge: "Anything to the power 0 is 1; that is where the recursion stops.", hint: 'Shrink exp, keep base constant.', why: 'Only one of the two parameters shrinks toward the base case; the other rides along unchanged. Recognizing WHICH argument drives termination is a core recursion-reading skill.' },
        { slug: 'rec-sum-array', skills: ['recursion'], fn: 'sumArray', desc: 'returns the sum of an array of numbers recursively: first element + sum of the rest ([] → 0)', cases: [{ args: [[1, 2, 3]], expect: 6 }, { args: [[]], expect: 0 }, { args: [[7]], expect: 7 }], sol: 'export function sumArray(nums) {\n  if (nums.length === 0) return 0;\n  return nums[0] + sumArray(nums.slice(1));\n}', nudge: "An empty array sums to 0; otherwise split off the first element.", hint: 'Head + recurse on the tail (slice(1)); empty array is the base.', why: 'The head/tail decomposition treats a list as "first thing + the rest" — the rest is a strictly shorter array, so the empty-array base case is guaranteed. This is THE pattern functional languages are built on.' },
        { slug: 'rec-reverse-string', skills: ['recursion'], fn: 'reverseString', desc: "reverses a string recursively — reverseString('abc') → 'cba', '' → ''", cases: [{ args: ['abc'], expect: 'cba' }, { args: [''], expect: '' }, { args: ['ab'], expect: 'ba' }], sol: "export function reverseString(s) {\n  if (s === '') return '';\n  return reverseString(s.slice(1)) + s[0];\n}", nudge: "The empty string is its own reverse; that is the stopping case.", hint: 'Reverse of (first + rest) is (reverse of rest) + first.', why: 'Moving the first character to the END of the reversed remainder flips the whole string. Where you place the per-frame work (before vs after the recursive result) controls the output order — compare with the unwind output exercise.' },
        { slug: 'rec-sum-digits', skills: ['recursion'], fn: 'sumDigits', desc: 'returns the sum of the decimal digits of a non-negative integer — sumDigits(1234) → 10', cases: [{ args: [1234], expect: 10 }, { args: [0], expect: 0 }, { args: [9], expect: 9 }], sol: 'export function sumDigits(n) {\n  if (n < 10) return n;\n  return (n % 10) + sumDigits(Math.floor(n / 10));\n}', hint: 'n % 10 peels the last digit; Math.floor(n / 10) is the rest.', why: 'The input shrinks by a factor of 10 each frame, so even huge numbers recurse only as deep as their digit count. Single-digit numbers ARE their own digit sum — the base case.' },
        { slug: 'rec-repeat-string', skills: ['recursion'], fn: 'repeatString', desc: "builds n copies of s recursively — repeatString('ab', 3) → 'ababab', n <= 0 → ''", cases: [{ args: ['ab', 3], expect: 'ababab' }, { args: ['x', 0], expect: '' }, { args: ['hi', 1], expect: 'hi' }], sol: "export function repeatString(s, n) {\n  if (n <= 0) return '';\n  return s + repeatString(s, n - 1);\n}", nudge: "Zero or fewer copies is the empty string; that is the stopping case.", hint: 'One copy now, n - 1 copies recursively.', why: 'The count parameter plays the sumTo role while the string rides along. Base case returns the empty string — the identity for concatenation, just as 0 was for addition and 1 for multiplication.' },
        { slug: 'rec-fib', skills: ['recursion'], fn: 'fib', desc: 'returns the nth Fibonacci number (fib(0) = 0, fib(1) = 1, each next is the sum of the previous two). Recursion is fine for the small n tested', cases: [{ args: [0], expect: 0 }, { args: [1], expect: 1 }, { args: [7], expect: 13 }, { args: [10], expect: 55 }], sol: 'export function fib(n) {\n  if (n <= 1) return n;\n  return fib(n - 1) + fib(n - 2);\n}', nudge: "fib(0) and fib(1) are given; every other value comes from the two before it.", hint: 'TWO base cases (0 and 1), two recursive calls.', why: 'With two recursive calls per frame the call tree doubles — fine for n = 10, catastrophic for n = 50. This is the classic motivation for memoize from the closures lesson: cache fib and the tree collapses to a line.' },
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
          starter: `export function ${p.fn}(/* ... */) {\n  // base case first, then the recursive case\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'rec-flatten',
          skills: ['recursion', 'data-transformation'],
          title: 'Deep flatten',
          prompt: 'Export `flatten(arr)` that flattens arbitrarily nested arrays into one flat array: `flatten([1, [2, [3, 4]], 5])` → `[1, 2, 3, 4, 5]`. Do not use `.flat()`.',
          starter: 'export function flatten(arr) {\n  // your code here\n}\n',
          sol: 'export function flatten(arr) {\n  const out = [];\n  for (const item of arr) {\n    if (Array.isArray(item)) {\n      out.push(...flatten(item));\n    } else {\n      out.push(item);\n    }\n  }\n  return out;\n}',
          tests: [
            { name: 'flattens deep nesting', code: "assert.equal(typeof mod.flatten, 'function', 'export flatten'); assert.deepStrictEqual(mod.flatten([1, [2, [3, 4]], 5]), [1, 2, 3, 4, 5]);" },
            { name: 'already flat', code: 'assert.deepStrictEqual(mod.flatten([1, 2]), [1, 2]);' },
            { name: 'empty and nested empties', code: 'assert.deepStrictEqual(mod.flatten([[], [1, []]]), [1]);' },
          ],
          nudge: "An element is either an array (flatten it too) or a plain value (keep it).",
          hint: 'For each item: array → recurse and spread the result; otherwise push it.',
          why: 'The recursion depth matches the nesting depth — unknown at write time, which is why a fixed number of loops cannot do this. Array.isArray is the branch between "more structure" (recurse) and "actual value" (base case per item).',
        },
        {
          slug: 'rec-tree-sum',
          skills: ['recursion'],
          title: 'Tree sum',
          prompt: 'Export `treeSum(node)` where a node is `{ value, children }` (children: array of nodes, possibly empty). Return the sum of `value` across the whole tree.',
          starter: 'export function treeSum(node) {\n  // your code here\n}\n',
          sol: 'export function treeSum(node) {\n  let total = node.value;\n  for (const child of node.children) {\n    total += treeSum(child);\n  }\n  return total;\n}',
          tests: [
            { name: 'sums a small tree', code: "assert.equal(typeof mod.treeSum, 'function', 'export treeSum'); const tree = { value: 1, children: [{ value: 2, children: [] }, { value: 3, children: [{ value: 4, children: [] }] }] }; assert.equal(mod.treeSum(tree), 10);" },
            { name: 'leaf only', code: 'assert.equal(mod.treeSum({ value: 7, children: [] }), 7);' },
            { name: "deep chains and negative values", code: "const tree = { value: 1, children: [{ value: -4, children: [{ value: 10, children: [] }] }, { value: 0, children: [] }] }; assert.equal(mod.treeSum(tree), 7);" },
          ],
          nudge: "A node contributes its own value plus the sums of its children.",
          hint: 'Own value + treeSum of each child.',
          why: 'A leaf\u2019s empty children array skips the loop, so the base case is implicit — no if needed. Each node trusts the recursive call to total its entire subtree; you reason about ONE level and the structure handles the rest.',
        },
        {
          slug: 'rec-count-leaves',
          skills: ['recursion'],
          reviewOf: 'functions-deep/applied-patterns/recursion/rec-leaf-paths-challenge',
          title: 'Count the leaves',
          prompt: 'Export `countLeaves(node)` for the same `{ value, children }` shape: a node with no children is a leaf and counts as 1; otherwise the answer is the sum over its children.',
          starter: 'export function countLeaves(node) {\n  // your code here\n}\n',
          sol: 'export function countLeaves(node) {\n  if (node.children.length === 0) return 1;\n  let count = 0;\n  for (const child of node.children) {\n    count += countLeaves(child);\n  }\n  return count;\n}',
          tests: [
            { name: 'counts leaves', code: "assert.equal(typeof mod.countLeaves, 'function', 'export countLeaves'); const tree = { value: 1, children: [{ value: 2, children: [] }, { value: 3, children: [{ value: 4, children: [] }, { value: 5, children: [] }] }] }; assert.equal(mod.countLeaves(tree), 3);" },
            { name: 'root alone is a leaf', code: 'assert.equal(mod.countLeaves({ value: 1, children: [] }), 1);' },
            { name: "leaves at different depths", code: "const t = { value: 0, children: [{ value: 1, children: [] }, { value: 2, children: [{ value: 3, children: [] }, { value: 4, children: [] }] }] }; assert.equal(mod.countLeaves(t), 3);" },
          ],
          nudge: "A node with no children is one leaf; any other node is the total of its children.",
          hint: 'Explicit base case: empty children → 1. Interior nodes contribute 0 of their own.',
          why: 'Unlike treeSum, interior nodes add nothing — only the base case produces a count. Comparing the two functions shows how the base case and the combining step are the two dials you turn to compute different tree facts.',
        },
        {
          slug: 'rec-max-depth',
          skills: ['recursion'],
          title: 'Max depth',
          prompt: 'Export `maxDepth(node)` (`{ value, children }`): a leaf has depth 1; otherwise depth is 1 + the largest depth among children.',
          starter: 'export function maxDepth(node) {\n  // your code here\n}\n',
          sol: 'export function maxDepth(node) {\n  let deepest = 0;\n  for (const child of node.children) {\n    const d = maxDepth(child);\n    if (d > deepest) deepest = d;\n  }\n  return 1 + deepest;\n}',
          tests: [
            { name: 'depth of chain', code: "assert.equal(typeof mod.maxDepth, 'function', 'export maxDepth'); const tree = { value: 1, children: [{ value: 2, children: [{ value: 3, children: [] }] }] }; assert.equal(mod.maxDepth(tree), 3);" },
            { name: 'leaf → 1', code: 'assert.equal(mod.maxDepth({ value: 1, children: [] }), 1);' },
            { name: 'takes the DEEPEST branch', code: 'const tree = { value: 1, children: [{ value: 2, children: [] }, { value: 3, children: [{ value: 4, children: [] }] }] }; assert.equal(mod.maxDepth(tree), 3);' },
          ],
          nudge: "A leaf has depth 1; a parent is one deeper than its deepest child.",
          hint: 'Max over children\u2019s depths, plus 1 for this node. A leaf\u2019s max-over-nothing is 0.',
          why: 'Starting `deepest` at 0 makes the leaf case fall out of the loop naturally: no children → 1 + 0. The combiner here is max instead of sum — same recursive skeleton, third different answer.',
        },
        {
          slug: 'rec-tree-includes',
          skills: ['recursion'],
          title: 'Search the tree',
          prompt: 'Export `treeIncludes(node, target)` returning `true` if any node in the `{ value, children }` tree has `value === target`.',
          starter: 'export function treeIncludes(node, target) {\n  // your code here\n}\n',
          sol: 'export function treeIncludes(node, target) {\n  if (node.value === target) return true;\n  for (const child of node.children) {\n    if (treeIncludes(child, target)) return true;\n  }\n  return false;\n}',
          tests: [
            { name: 'finds a nested value', code: "assert.equal(typeof mod.treeIncludes, 'function', 'export treeIncludes'); const tree = { value: 1, children: [{ value: 2, children: [{ value: 5, children: [] }] }] }; assert.equal(mod.treeIncludes(tree, 5), true);" },
            { name: 'root match', code: 'assert.equal(mod.treeIncludes({ value: 1, children: [] }, 1), true);' },
            { name: 'absent → false', code: 'const tree = { value: 1, children: [{ value: 2, children: [] }] }; assert.equal(mod.treeIncludes(tree, 99), false);' },
          ],
          nudge: "The target is in the tree if it is at this node or in any child subtree.",
          hint: 'Check this node first; then return true the moment ANY child subtree reports true.',
          why: 'Short-circuiting inside the loop stops the search as soon as any subtree succeeds — the recursive cousin of myFind. The final `return false` is reached only when this node and every subtree have all missed.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'rec-palindrome',
      skills: ['recursion'],
      title: 'Recursive palindrome',
      prompt:
        "Export `isPalindrome(s)` that returns `true` when `s` reads the same forwards and backwards, implemented recursively: strings of length 0 or 1 are palindromes; otherwise compare the first and last characters and recurse on the middle.",
      fn: 'isPalindrome',
      cases: [
        { args: ['racecar'], expect: true },
        { args: ['abba'], expect: true },
        { args: ['abc'], expect: false },
        { args: [''], expect: true },
        { args: ['x'], expect: true },
      ],
      difficulty: 2,
      starter: 'export function isPalindrome(s) {\n  // your code here\n}\n',
      solution: code`
        export function isPalindrome(s) {
          if (s.length <= 1) return true;
          if (s[0] !== s[s.length - 1]) return false;
          return isPalindrome(s.slice(1, -1));
        }
      `,
      hints: [
        'Two base cases: trivially-true (length <= 1) and definitely-false (ends differ).',
        's.slice(1, -1) removes the first and last characters.',
      ],
      explanation:
        'The input shrinks by two characters per frame, from both ends toward the middle. Notice the TWO exits: the success base case (nothing left to compare) and the early failure (a mismatched pair) — failing fast without examining the rest.',
    }),
    codeEx({
      slug: 'rec-leaf-paths-challenge',
      skills: ['recursion'],
      title: 'Challenge: paths to every leaf',
      prompt: code`
        Export \`leafPaths(node)\` where a node is \`{ name, children }\` (children possibly empty).
        Return an array of strings, one per leaf, giving the path from the root to that leaf with names joined by \`'/'\`, in left-to-right order.
        Example: root 'a' with children 'b' (leaf) and 'c' whose child is 'd' (leaf) → \`['a/b', 'a/c/d']\`.
      `,
      difficulty: 3,
      starter: 'export function leafPaths(node) {\n  // your code here\n}\n',
      solution: code`
        export function leafPaths(node) {
          if (node.children.length === 0) return [node.name];
          const paths = [];
          for (const child of node.children) {
            for (const sub of leafPaths(child)) {
              paths.push(node.name + '/' + sub);
            }
          }
          return paths;
        }
      `,
      tests: [
        { name: 'two leaves, two paths', code: "assert.equal(typeof mod.leafPaths, 'function', 'export leafPaths'); const tree = { name: 'a', children: [{ name: 'b', children: [] }, { name: 'c', children: [{ name: 'd', children: [] }] }] }; assert.deepStrictEqual(mod.leafPaths(tree), ['a/b', 'a/c/d']);" },
        { name: 'single node → its own name', code: "assert.deepStrictEqual(mod.leafPaths({ name: 'root', children: [] }), ['root']);" },
        { name: 'deeper tree, order preserved', code: "const tree = { name: 'src', children: [{ name: 'app', children: [{ name: 'main.js', children: [] }, { name: 'util.js', children: [] }] }] }; assert.deepStrictEqual(mod.leafPaths(tree), ['src/app/main.js', 'src/app/util.js']);" },
      ],
      hints: [
        'Base case: a leaf\u2019s only path is its own name.',
        'Recursive case: every path of every child, with this node\u2019s name + "/" prefixed.',
        'A nested loop: outer over children, inner over each child\u2019s returned paths.',
      ],
      explanation:
        'Each recursive call returns COMPLETE paths for its subtree; the parent merely prefixes its own name to each. Building results on the way back up (rather than passing a growing prefix down) keeps the function self-contained and argument-free beyond the node. Swap "/" for "." and this is how file trees, menu breadcrumbs, and JSON-path extractors are generated.',
    }),
  ]
);

// ---------- Lesson: composition ----------

const compositionLesson = lesson(
  'composition',
  'Composition: pipe and compose',
  `
## Snapping small functions together

**Composition** builds a new function by feeding one function's output into the next. Two spellings exist:

- \`pipe(f, g)\` — data flows left to right: \`g(f(x))\`. Reads like a recipe.
- \`compose(f, g)\` — mathematical order, right to left: \`f(g(x))\`.

\`\`\`js
const trim = (s) => s.trim();
const lower = (s) => s.toLowerCase();
const dashes = (s) => s.replaceAll(' ', '-');

const pipe = (...fns) => (x) => fns.reduce((acc, fn) => fn(acc), x);
const slugify = pipe(trim, lower, dashes);
slugify('  Hello World  ');  // 'hello-world'
\`\`\`

Line by line: \`pipe\` collects any number of functions, then returns ONE function. Inside, \`reduce\` threads the input through: the accumulator starts at \`x\`, and each step replaces it with \`fn(acc)\` — exactly "output becomes next input". \`slugify\` is now a named, reusable pipeline; you can test \`trim\`, \`lower\`, and \`dashes\` in isolation and trust the composition.

Why bother? Small functions are easy to test and reuse; pipelines make the *order of transformations* visible at a glance; and adding a step is inserting one name into a list, not editing a tangled body.

### Common mistakes

- Mixing up the order: \`compose(f, g)\` runs **g first**. When in doubt, use pipe and read left to right.
- Composing functions whose output shape doesn't match the next one's expected input.
`,
  [
    quiz({
      slug: 'quiz-compose-order',
      prompt: 'In `compose(f, g)(x)` — classical right-to-left composition — which function runs first?',
      options: ['`f`', '`g`', 'They run simultaneously', 'Whichever was defined first'],
      answer: 1,
      explanation:
        'compose applies right to left: compose(f, g)(x) is f(g(x)), so g sees x first. pipe is the same idea flipped — pipe(f, g)(x) is g(f(x)) — which most people find easier to read.',
    }),
    quiz({
      slug: 'quiz-pipe-reads',
      prompt: "You want: trim the string, THEN lowercase it, THEN add a prefix. Which call runs the steps in that order?",
      options: [
        '`compose(trim, lower, prefix)`',
        '`pipe(trim, lower, prefix)`',
        '`pipe(prefix, lower, trim)`',
        '`compose(lower, trim, prefix)`',
      ],
      answer: 1,
      explanation:
        'pipe runs its functions left to right — the listing order IS the execution order, which is why pipelines read like recipes. The compose spelling of the same thing would be compose(prefix, lower, trim).',
    }),
    quiz({
      slug: 'quiz-why-compose',
      prompt: 'What is the main engineering benefit of building behavior from small composed functions?',
      options: [
        'Composed code always runs faster, because the engine can inline every small function in the chain',
        'Each small step is testable and reusable on its own, and the pipeline makes the order explicit',
        'It avoids using any variables',
        'It prevents all runtime errors',
      ],
      answer: 1,
      explanation:
        'Composition trades one opaque function for a visible sequence of named, unit-testable steps. Performance is roughly the same — the win is comprehension, reuse, and safe modification (insert/remove a step).',
    }),
    outputEx({
      slug: 'output-pipe-order',
      code: code`
        const add1 = (n) => n + 1;
        const double = (n) => n * 2;
        const pipe2 = (f, g) => (x) => g(f(x));
        console.log(pipe2(add1, double)(5));
        console.log(pipe2(double, add1)(5));
      `,
      difficulty: 2,
      hints: ['First listed runs first: (5+1)*2 vs (5*2)+1.'],
      explanation:
        'Order matters because the operations don\u2019t commute: add-then-double gives (5+1)×2 = 12, double-then-add gives 5×2+1 = 11. The pipeline makes that ordering decision explicit and visible.',
    }),
    outputEx({
      slug: 'output-method-chain',
      code: code`
        const result = '  Hello World  '
          .trim()
          .toLowerCase()
          .split(' ')
          .join('-');
        console.log(result);
      `,
      explanation:
        'Method chaining IS composition — each method\u2019s return value becomes the receiver of the next call: trim → lowercase → split into words → join with dashes. Pipelines generalize this to functions that are not methods.',
    }),
    outputEx({
      slug: 'output-compose-vs-pipe',
      code: code`
        const exclaim = (s) => s + '!';
        const upper = (s) => s.toUpperCase();
        const compose2 = (f, g) => (x) => f(g(x));
        const pipe2 = (f, g) => (x) => g(f(x));
        console.log(compose2(exclaim, upper)('go'));
        console.log(pipe2(exclaim, upper)('go'));
      `,
      difficulty: 2,
      hints: ['compose2 runs its SECOND argument first; pipe2 runs its first argument first.'],
      explanation:
        "compose2(exclaim, upper) is exclaim(upper('go')) → 'GO!'. pipe2(exclaim, upper) is upper(exclaim('go')) → 'GO!'... careful — exclaim first gives 'go!', then upper → 'GO!'. Both print 'GO!' here because the two operations happen to commute for this input order — read the next drill's non-commuting pair closely.",
    }),
    ...variants(
      [
        {
          slug: 'compose2',
          skills: ['higher-order-functions'],
          title: 'compose2',
          prompt: 'Export `compose2(f, g)` returning a function `x => f(g(x))` (g runs first).',
          starter: 'export function compose2(f, g) {\n  // your code here\n}\n',
          sol: 'export function compose2(f, g) {\n  return (x) => f(g(x));\n}',
          tests: [
            { name: 'g first, f second', code: "assert.equal(typeof mod.compose2, 'function', 'export compose2'); const f = mod.compose2((n) => n * 2, (n) => n + 1); assert.equal(f(5), 12);" },
            { name: 'string pair', code: "assert.equal(mod.compose2((s) => s + '!', (s) => s.toUpperCase())('hi'), 'HI!');" },
            { name: "f receives the result of g", code: "const seen = []; const h = mod.compose2((v) => { seen.push('f:' + v); return v + '!'; }, (v) => { seen.push('g:' + v); return v * 2; }); assert.equal(h(5), '10!'); assert.deepStrictEqual(seen, ['g:5', 'f:10']);" },
          ],
          nudge: "Return a new function that runs g first and feeds its result to f.",
          hint: 'Return an arrow; nest the calls with g on the inside.',
          why: 'The inner call g(x) evaluates first and its result feeds f — right-to-left, matching mathematical f ∘ g. The test (5 + 1) × 2 = 12 pins the order down.',
        },
        {
          slug: 'pipe2',
          skills: ['higher-order-functions'],
          title: 'pipe2',
          prompt: 'Export `pipe2(f, g)` returning a function `x => g(f(x))` (f runs first).',
          starter: 'export function pipe2(f, g) {\n  // your code here\n}\n',
          sol: 'export function pipe2(f, g) {\n  return (x) => g(f(x));\n}',
          tests: [
            { name: 'f first, g second', code: "assert.equal(typeof mod.pipe2, 'function', 'export pipe2'); const f = mod.pipe2((n) => n * 2, (n) => n + 1); assert.equal(f(5), 11);" },
            { name: 'order differs from compose', code: "assert.equal(mod.pipe2((s) => s.toUpperCase(), (s) => s + '!')('hi'), 'HI!');" },
          ],
          hint: 'Same shape as compose2 with the nesting flipped.',
          why: 'pipe2(f, g)(5) with ×2 then +1 gives 11 where compose2 gave 12 — the same two functions, opposite order. Left-to-right matches how you narrate the steps aloud.',
        },
        {
          slug: 'pipeline-value',
          skills: ['higher-order-functions'],
          title: 'Thread a value',
          prompt: 'Export `pipeline(x, fns)`: pass `x` through each function in the array, in order, and return the final value. Empty array → `x` unchanged.',
          starter: 'export function pipeline(x, fns) {\n  // your code here\n}\n',
          sol: 'export function pipeline(x, fns) {\n  let value = x;\n  for (const fn of fns) {\n    value = fn(value);\n  }\n  return value;\n}',
          tests: [
            { name: 'threads through three steps', code: "assert.equal(typeof mod.pipeline, 'function', 'export pipeline'); assert.equal(mod.pipeline(5, [(n) => n + 1, (n) => n * 2, (n) => n - 3]), 9);" },
            { name: 'empty fns → identity', code: 'assert.equal(mod.pipeline(42, []), 42);' },
          ],
          hint: 'A loop reassigning one value variable — or reduce.',
          why: 'This is composition applied immediately: output feeds the next input until the list is exhausted. The empty-list case returning x unchanged shows identity is the natural "zero" of composition.',
        },
        {
          slug: 'pipe-many',
          skills: ['higher-order-functions'],
          reviewOf: 'functions-deep/applied-patterns/composition/transformer-challenge',
          title: 'pipe(...fns)',
          prompt: 'Export `pipe(...fns)` returning ONE function that applies every fn left to right. `pipe()` with no functions returns the identity function.',
          starter: 'export function pipe(...fns) {\n  // your code here\n}\n',
          sol: 'export function pipe(...fns) {\n  return (x) => fns.reduce((acc, fn) => fn(acc), x);\n}',
          tests: [
            { name: 'three-step pipeline', code: "assert.equal(typeof mod.pipe, 'function', 'export pipe'); const slug = mod.pipe((s) => s.trim(), (s) => s.toLowerCase(), (s) => s.replaceAll(' ', '-')); assert.equal(slug('  Hello World  '), 'hello-world');" },
            { name: 'no fns → identity', code: 'assert.equal(mod.pipe()(7), 7);' },
            { name: 'reusable result', code: 'const inc2 = mod.pipe((n) => n + 1, (n) => n + 1); assert.equal(inc2(0), 2); assert.equal(inc2(10), 12);' },
          ],
          nudge: "Feed x through each function in turn, left to right; with no functions, x comes back unchanged.",
          hint: 'Rest-collect the fns; the returned function reduces over them with x as the seed.',
          why: 'reduce\u2019s accumulator plays the role of "the value so far", seeded with the input; each function replaces it. With no functions, reduce returns the seed untouched — identity for free, no special case needed.',
        },
        {
          slug: 'compose-many',
          skills: ['higher-order-functions'],
          title: 'compose(...fns)',
          prompt: 'Export `compose(...fns)` returning one function that applies fns RIGHT to LEFT: `compose(f, g, h)(x)` = `f(g(h(x)))`.',
          starter: 'export function compose(...fns) {\n  // your code here\n}\n',
          sol: 'export function compose(...fns) {\n  return (x) => fns.reduceRight((acc, fn) => fn(acc), x);\n}',
          tests: [
            { name: 'right to left', code: "assert.equal(typeof mod.compose, 'function', 'export compose'); const f = mod.compose((n) => n * 2, (n) => n + 1); assert.equal(f(5), 12);" },
            { name: 'three functions', code: "assert.equal(mod.compose((s) => s + 'c', (s) => s + 'b', (s) => s + 'a')(''), 'abc');" },
            { name: "one function, and string steps right to left", code: "assert.equal(mod.compose((x) => x + 1)(1), 2); assert.equal(mod.compose((s) => s + 'a', (s) => s + 'b', (s) => s + 'c')(''), 'cba');" },
          ],
          nudge: "compose runs the same functions as pipe, but starting from the last one.",
          hint: 'Same as pipe but with reduceRight.',
          why: 'reduceRight walks the array from the end, so the LAST listed function touches x first — exactly the mathematical convention. pipe and compose differ by one word; pick per readability and stay consistent.',
        },
        {
          slug: 'self-compose',
          skills: ['higher-order-functions'],
          title: 'Apply n times',
          prompt: 'Export `applyN(fn, n, x)` that applies `fn` to `x` a total of `n` times: `applyN(f, 3, x)` = `f(f(f(x)))`. `n = 0` returns `x`.',
          starter: 'export function applyN(fn, n, x) {\n  // your code here\n}\n',
          sol: 'export function applyN(fn, n, x) {\n  let value = x;\n  for (let i = 0; i < n; i++) {\n    value = fn(value);\n  }\n  return value;\n}',
          tests: [
            { name: 'double three times', code: "assert.equal(typeof mod.applyN, 'function', 'export applyN'); assert.equal(mod.applyN((n) => n * 2, 3, 1), 8);" },
            { name: 'zero times → unchanged', code: 'assert.equal(mod.applyN((n) => n + 1, 0, 5), 5);' },
            { name: "n of 1 and string transforms", code: "assert.equal(mod.applyN((s) => s + '*', 1, 'a'), 'a*'); assert.equal(mod.applyN((x) => x - 1, 5, 0), -5);" },
          ],
          nudge: "Apply fn n times in a row, each time to the previous result.",
          hint: 'pipeline(x, [fn, fn, fn]) — but with a counted loop.',
          why: 'Composing a function with ITSELF n times is iteration expressed as composition. applyN(f, 0, x) = x again shows identity as composition\u2019s zero — the same value pipe() returned.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'negate-pred',
          skills: ['higher-order-functions'],
          title: 'Negate a predicate',
          prompt: 'Export `negate(pred)` returning a new predicate that is `true` exactly when `pred(x)` is falsy.',
          starter: 'export function negate(pred) {\n  // your code here\n}\n',
          sol: 'export function negate(pred) {\n  return (x) => !pred(x);\n}',
          tests: [
            { name: 'flips a predicate', code: "assert.equal(typeof mod.negate, 'function', 'export negate'); const isOdd = mod.negate((n) => n % 2 === 0); assert.equal(isOdd(3), true); assert.equal(isOdd(4), false);" },
            { name: 'works with filter', code: 'const notEmpty = mod.negate((s) => s.length === 0); assert.deepStrictEqual(["a", "", "b"].filter(notEmpty), ["a", "b"]);' },
            { name: "returns real booleans for the given argument", code: "const isEmpty = mod.negate((s) => s.length); assert.strictEqual(isEmpty(''), true); assert.strictEqual(isEmpty('a'), false);" },
          ],
          nudge: "Return a new predicate that gives the opposite answer of pred.",
          hint: 'Wrap the call in ! inside a new arrow.',
          why: 'negate composes a boolean NOT onto any predicate, so you define isEven once and derive isOdd. This is how myReject related to myFilter — now expressed as a reusable transformer.',
        },
        {
          slug: 'all-preds',
          skills: ['higher-order-functions'],
          title: 'AND predicates together',
          prompt: 'Export `allPass(preds)` (array of predicates) returning one predicate that is `true` when EVERY pred passes. Empty array → always `true`.',
          starter: 'export function allPass(preds) {\n  // your code here\n}\n',
          sol: 'export function allPass(preds) {\n  return (x) => preds.every((pred) => pred(x));\n}',
          tests: [
            { name: 'both must hold', code: "assert.equal(typeof mod.allPass, 'function', 'export allPass'); const valid = mod.allPass([(n) => n > 0, (n) => n < 10]); assert.equal(valid(5), true); assert.equal(valid(-1), false); assert.equal(valid(15), false);" },
            { name: 'empty → true', code: 'assert.equal(mod.allPass([])(999), true);' },
            { name: "any single failure makes it false", code: "const p = mod.allPass([(n) => n > 0, (n) => n < 10, (n) => n % 2 === 0]); assert.deepStrictEqual([2, 4, 5, 12, -2].map((n) => p(n)), [true, true, false, false, false]);" },
          ],
          nudge: "The combined predicate passes only when every predicate in the list passes.",
          hint: 'The returned predicate calls every() over the array with x.',
          why: 'allPass combines predicates with logical AND, producing a single function filter can use. Validation rule lists become one gate: `rows.filter(allPass(rules))`.',
        },
        {
          slug: 'any-preds',
          skills: ['higher-order-functions'],
          title: 'OR predicates together',
          prompt: 'Export `anyPass(preds)` returning one predicate that is `true` when AT LEAST ONE pred passes. Empty array → always `false`.',
          starter: 'export function anyPass(preds) {\n  // your code here\n}\n',
          sol: 'export function anyPass(preds) {\n  return (x) => preds.some((pred) => pred(x));\n}',
          tests: [
            { name: 'one hit is enough', code: "assert.equal(typeof mod.anyPass, 'function', 'export anyPass'); const flagged = mod.anyPass([(s) => s.includes('error'), (s) => s.includes('fail')]); assert.equal(flagged('task failed'), true); assert.equal(flagged('all good'), false);" },
            { name: 'empty → false', code: "assert.equal(mod.anyPass([])('x'), false);" },
            { name: "either predicate can be the one that passes", code: "const p = mod.anyPass([(s) => s.startsWith('a'), (s) => s.endsWith('z')]); assert.deepStrictEqual(['abc', 'xyz', 'mid', 'az'].map((s) => p(s)), [true, true, false, true]);" },
          ],
          nudge: "The combined predicate passes when at least one predicate in the list passes.",
          hint: 'some() instead of every().',
          why: 'The OR-combinator mirrors allPass exactly — every/some are the duals from the callbacks lesson resurfacing at the combinator level. Empty-case conventions (true for AND, false for OR) follow the identity of each boolean operation.',
        },
        {
          slug: 'map-pipe',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Pipeline every element',
          prompt: 'Export `mapPipe(arr, fns)`: return a new array where each element has been passed through every function in `fns`, in order.',
          starter: 'export function mapPipe(arr, fns) {\n  // your code here\n}\n',
          sol: 'export function mapPipe(arr, fns) {\n  return arr.map((item) => fns.reduce((acc, fn) => fn(acc), item));\n}',
          tests: [
            { name: 'two steps per element', code: "assert.equal(typeof mod.mapPipe, 'function', 'export mapPipe'); assert.deepStrictEqual(mod.mapPipe([1, 2, 3], [(n) => n * 10, (n) => n + 1]), [11, 21, 31]);" },
            { name: 'no fns → copy', code: 'assert.deepStrictEqual(mod.mapPipe([1, 2], []), [1, 2]);' },
            { name: "functions apply in order and the input is unchanged", code: "const input = [1, 2]; assert.deepStrictEqual(mod.mapPipe(input, [(x) => x + 1, (x) => x * 10]), [20, 30]); assert.deepStrictEqual(input, [1, 2]);" },
          ],
          nudge: "Each element goes through all of fns in order, and the results form a new array.",
          hint: 'map outside, reduce (the pipeline) inside.',
          why: 'Two higher-order tools nested: map supplies each element, and the inner reduce runs the pipeline on it. Equivalent to arr.map(pipe(...fns)) — composition lets the two spellings coexist.',
        },
        {
          slug: 'sanitize-pipeline',
          title: 'A concrete pipeline',
          prompt: "Export `sanitize(s)` that trims, lowercases, and collapses every run of spaces to a single '-': `sanitize('  Hello   World  ')` → `'hello-world'`. Build it from small steps (the tests only check behavior).",
          starter: 'export function sanitize(s) {\n  // tip: write 3 small arrows and thread s through them\n}\n',
          sol: "const trim = (s) => s.trim();\nconst lower = (s) => s.toLowerCase();\nconst dash = (s) => s.split(/\\s+/).join('-');\n\nexport function sanitize(s) {\n  return dash(lower(trim(s)));\n}",
          tests: [
            { name: 'full cleanup', code: "assert.equal(typeof mod.sanitize, 'function', 'export sanitize'); assert.equal(mod.sanitize('  Hello   World  '), 'hello-world');" },
            { name: 'already clean', code: "assert.equal(mod.sanitize('ok'), 'ok');" },
            { name: 'multiple words', code: "assert.equal(mod.sanitize('My First Post'), 'my-first-post');" },
          ],
          nudge: "Do the three steps in order: trim, lower-case, then replace runs of spaces with one dash.",
          hint: 'trim first (so outer spaces don\u2019t become dashes), then lowercase, then split on whitespace runs and join with -.',
          why: 'Each step is a one-liner you could test alone; the export just names their composition. Splitting on /\\s+/ handles runs of spaces that a replaceAll of single spaces would turn into repeated dashes — the step boundaries make such fixes local.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'with-default',
      skills: ['higher-order-functions'],
      title: 'Compose in a fallback',
      prompt:
        'Export `withDefault(fn, fallback)` returning a new function: it calls `fn(x)` and returns the result, unless that result is `null` or `undefined`, in which case it returns `fallback`.',
      difficulty: 2,
      starter: 'export function withDefault(fn, fallback) {\n  // your code here\n}\n',
      solution: 'export function withDefault(fn, fallback) {\n  return (x) => fn(x) ?? fallback;\n}',
      tests: [
        { name: 'passes real results through', code: "assert.equal(typeof mod.withDefault, 'function', 'export withDefault'); const f = mod.withDefault((s) => s.length > 0 ? s[0] : null, '?'); assert.equal(f('abc'), 'a');" },
        { name: 'null becomes the fallback', code: "const f = mod.withDefault(() => null, 'fallback'); assert.equal(f('x'), 'fallback');" },
        { name: 'falsy 0 is NOT replaced', code: 'const f = mod.withDefault(() => 0, 99); assert.equal(f(1), 0);' },
      ],
      hints: ["Only null and undefined trigger the fallback; 0, empty strings and false are real results.", 'The ?? operator replaces only null/undefined — exactly the contract.'],
      explanation:
        'withDefault composes a nullish-guard onto any function, the same way negate composed a NOT onto predicates. Using `??` (not `||`) keeps legitimate falsy results like 0 and "" — the distinction firstResult made manually, now packaged as a reusable combinator.',
    }),
    codeEx({
      slug: 'price-pipeline',
      title: 'Money pipeline',
      prompt: code`
        Export \`finalPrice(cents, discountPct, taxRate)\`: apply the discount first (round with Math.round), then add tax on the discounted price (round the tax too). Build each step as its own small function.
        Example: finalPrice(1000, 10, 0.08) → discounted 900 → tax 72 → 972.
      `,
      difficulty: 2,
      starter: 'export function finalPrice(cents, discountPct, taxRate) {\n  // your code here\n}\n',
      solution: code`
        const applyDiscount = (pct) => (cents) => Math.round(cents * (100 - pct) / 100);
        const applyTax = (rate) => (cents) => cents + Math.round(cents * rate);

        export function finalPrice(cents, discountPct, taxRate) {
          const steps = [applyDiscount(discountPct), applyTax(taxRate)];
          return steps.reduce((acc, fn) => fn(acc), cents);
        }
      `,
      tests: [
        { name: 'discount then tax', code: "assert.equal(typeof mod.finalPrice, 'function', 'export finalPrice'); assert.equal(mod.finalPrice(1000, 10, 0.08), 972);" },
        { name: 'no discount', code: 'assert.equal(mod.finalPrice(500, 0, 0.1), 550);' },
        { name: 'no tax', code: 'assert.equal(mod.finalPrice(500, 50, 0), 250);' },
      ],
      hints: [
        'Two factory-built steps (factories lesson!) composed in order.',
        'Order is business logic: tax applies to the DISCOUNTED price.',
      ],
      explanation:
        'Factories configure the steps, composition fixes their order — the two patterns of this course working together. The order is not stylistic: taxing before discounting gives a different (wrong) number, and the pipeline documents the chosen rule at a glance.',
    }),
    codeEx({
      slug: 'transformer-challenge',
      skills: ['higher-order-functions', 'error-handling'],
      title: 'Challenge: named-step transformer',
      prompt: code`
        Export \`createTransformer(steps)\` where \`steps\` is an array of step NAMES from this registry:
        - \`'trim'\` — s.trim()
        - \`'lower'\` — s.toLowerCase()
        - \`'upper'\` — s.toUpperCase()
        - \`'exclaim'\` — s + '!'
        - \`'snake'\` — replace every space with '_'
        Return a function applying the named steps to a string in order. If any name is unknown, \`createTransformer\` itself must throw \`new Error('unknown step: ' + name)\` immediately (before the returned function is ever called).
      `,
      difficulty: 3,
      starter: 'export function createTransformer(steps) {\n  // your code here\n}\n',
      solution: code`
        const registry = {
          trim: (s) => s.trim(),
          lower: (s) => s.toLowerCase(),
          upper: (s) => s.toUpperCase(),
          exclaim: (s) => s + '!',
          snake: (s) => s.replaceAll(' ', '_'),
        };

        export function createTransformer(steps) {
          const fns = steps.map((name) => {
            const fn = registry[name];
            if (!fn) throw new Error('unknown step: ' + name);
            return fn;
          });
          return (s) => fns.reduce((acc, fn) => fn(acc), s);
        }
      `,
      tests: [
        { name: 'runs named steps in order', code: "assert.equal(typeof mod.createTransformer, 'function', 'export createTransformer'); const t = mod.createTransformer(['trim', 'lower', 'snake']); assert.equal(t('  Hello World  '), 'hello_world');" },
        { name: 'different order, different result', code: "const t = mod.createTransformer(['exclaim', 'upper']); assert.equal(t('go'), 'GO!');" },
        { name: 'empty steps → identity', code: "assert.equal(mod.createTransformer([])('Same'), 'Same');" },
        { name: 'unknown step throws at creation', code: "assert.throws(() => mod.createTransformer(['trim', 'spin']), /unknown step: spin/);" },
      ],
      hints: [
        'Map the names to functions through a registry object (dispatch table!).',
        'Validate during the map — throwing early beats failing on first use.',
        'The returned function is just pipe over the resolved fns.',
      ],
      explanation:
        'Names (data) are resolved through a dispatch table into functions (behavior), validated eagerly, then composed — this one exercise joins dispatch tables, factories, and pipe. Failing at creation time, not call time, is a real API-design principle: configuration errors should surface where the configuration is written. This is how template engines, middleware stacks, and build pipelines are configured from JSON.',
    }),
    pipeSuite,
  ]
);

// ---------- Lesson: this-and-methods ----------

const thisLesson = lesson(
  'this-and-methods',
  'this, Methods, and Arrow Functions',
  `
## What is \`this\`?

Inside a **regular function**, \`this\` is determined by HOW the function is called, not where it was written:

- \`obj.method()\` — \`this\` is \`obj\` (the thing before the dot).
- \`fn()\` — a plain call: \`this\` is \`undefined\` in modules/strict mode.
- **Arrow functions have no \`this\` of their own** — they inherit it from the surrounding scope, ignoring how they are called.

### Worked example

\`\`\`js
const counter = {
  count: 0,
  inc() {                       // method shorthand
    this.count += 1;            // this === counter when called as counter.inc()
    return this.count;
  },
};
counter.inc();                  // 1 — called through the dot

const loose = counter.inc;      // reference extracted...
// loose();                     // TypeError! plain call → this is undefined
const fixed = counter.inc.bind(counter);
fixed();                        // 2 — bind locks this to counter forever
\`\`\`

Line by line: \`inc()\` is method shorthand for \`inc: function () {...}\`. Called as \`counter.inc()\`, the dot supplies \`this\`. Assigning the method to \`loose\` severs that link — a plain \`loose()\` call has no object before the dot, so \`this\` is undefined and \`this.count\` throws. \`bind\` manufactures a new function with \`this\` permanently attached.

### Arrow vs regular in objects

Use **regular functions (shorthand) for methods** — they need the caller-supplied \`this\`. Use **arrows for callbacks inside methods** — they inherit the method's \`this\` instead of losing it.

### Common mistakes

- \`greet: () => this.name\` in an object literal — the arrow captures the module's \`this\` (undefined), not the object.
- Passing \`obj.method\` as a callback without \`bind\` — it arrives unbound.
`,
  [
    quiz({
      slug: 'quiz-shorthand',
      prompt: 'In an object literal, `inc() { ... }` is shorthand for which of these?',
      options: [
        '`inc: () => { ... }`',
        '`inc: function () { ... }`',
        '`inc: new Function()`',
        'It is not valid syntax',
      ],
      answer: 1,
      explanation:
        'Method shorthand creates a REGULAR function property — crucially not an arrow. That means it gets a real `this` from the call site, which is what a method needs.',
    }),
    quiz({
      slug: 'quiz-this-method-call',
      prompt: 'When you call `user.getName()`, what is `this` inside `getName`?',
      options: [
        'The module object',
        '`user` — the object before the dot',
        'Always undefined in modules',
        'The getName function itself',
      ],
      answer: 1,
      explanation:
        'For regular functions, the call-site rule is: the receiver (the value before the dot) becomes `this`. Same function, different receiver → different `this`. The dot is doing the work.',
    }),
    quiz({
      slug: 'quiz-lost-this',
      prompt:
        'In a module:\n```js\nconst user = { name: "Ada", getName() { return this.name; } };\nconst f = user.getName;\nf();\n```\nWhat happens at `f()`?',
      options: [
        "Returns 'Ada', because f remembers the object it was read from",
        'A TypeError: this is undefined, so this.name blows up',
        "Returns undefined silently",
        "Returns the string 'name'",
      ],
      answer: 1,
      explanation:
        'Extracting the method into `f` keeps the function but loses the receiver. A plain `f()` call in strict mode (all modules) sets `this` to undefined, and reading `.name` off undefined throws. This is THE classic `this` bug.',
    }),
    quiz({
      slug: 'quiz-arrow-in-object',
      prompt: 'Why is `greet: () => "Hi " + this.name` broken inside an object literal?',
      options: [
        'Arrows cannot concatenate strings',
        'The arrow has no own `this`; it inherits the surrounding (module) scope\u2019s this — not the object',
        'Object literals forbid arrow function properties, so the method silently becomes undefined at runtime',
        'this.name is a syntax error in arrows',
      ],
      answer: 1,
      explanation:
        'An object literal does not create a scope; the arrow inherits `this` from the enclosing module/function, which has nothing to do with the object it happens to sit in. Methods that use `this` must be regular functions.',
    }),
    quiz({
      slug: 'quiz-fix-lost-this',
      prompt: 'Which fixes the lost-`this` bug when passing `obj.method` as a callback?',
      options: [
        '`run(obj.method)` — it works as-is',
        '`run(obj.method.bind(obj))` or `run(() => obj.method())`',
        '`run(obj.method())`',
        '`run("obj.method")`',
      ],
      answer: 1,
      explanation:
        'bind pre-attaches the receiver; the arrow wrapper re-creates the dot call every time. Both preserve `this`. Option 3 CALLS the method immediately and passes its result — a different bug from the first lesson.',
    }),
    quiz({
      slug: 'quiz-call-borrow',
      prompt: 'What does `greet.call(otherUser)` do, where `greet` is a regular function using `this.name`?',
      options: [
        'Throws — this cannot be overridden',
        'Invokes greet with `this` explicitly set to otherUser',
        'Permanently binds greet to otherUser for every later call',
        'Copies greet onto otherUser',
      ],
      answer: 1,
      explanation:
        '`call` invokes a function once with an explicit `this` (and arguments after it). Unlike `bind`, it does not create a new function — it is a one-shot receiver override, useful for borrowing methods.',
    }),
    quiz({
      slug: 'quiz-arrow-callback-ok',
      prompt:
        'Inside a method `start() { setTimeout(() => this.tick(), 100); }` — why is the ARROW the right choice for the callback?',
      options: [
        'Arrows run faster in timers',
        'The arrow inherits `this` from start(), so this.tick() still targets the object; a regular function would not',
        'setTimeout only accepts arrow functions',
        'It is not needed: a regular function callback would receive the very same `this` from setTimeout and behave identically',
      ],
      answer: 1,
      explanation:
        'setTimeout invokes its callback as a plain call, so a regular function would receive `this = undefined`. The arrow has no own `this` and transparently uses the enclosing method’s — which is the object, because start() was called with a dot. Methods regular, callbacks arrow.',
    }),
    outputEx({
      slug: 'output-method-counter',
      code: code`
        const counter = {
          count: 0,
          inc() {
            this.count += 1;
            return this.count;
          },
        };
        console.log(counter.inc());
        console.log(counter.inc());
        console.log(counter.count);
      `,
      explanation:
        'Each `counter.inc()` call binds `this` to `counter`, so the method mutates the object\u2019s own `count` property: 1, then 2, and reading `counter.count` directly confirms the state lives on the object (unlike a closure, it is publicly visible).',
    }),
    outputEx({
      slug: 'output-arrow-vs-regular',
      code: code`
        const obj = {
          kind: 'widget',
          regular() {
            return typeof this;
          },
          arrow: () => typeof this,
        };
        console.log(obj.regular());
        console.log(obj.arrow());
      `,
      difficulty: 2,
      hints: ['In an ES module, top-level `this` is undefined. Which function inherits that?'],
      explanation:
        "Called as obj.regular(), the regular method gets `this = obj` → 'object'. The arrow ignores the call site and inherits the module's top-level `this`, which is undefined in ES modules → 'undefined'. Same object, same dot-call, different `this` rules.",
    }),
    outputEx({
      slug: 'output-bind-rescue',
      code: code`
        const user = {
          name: 'Ada',
          getName() {
            return this.name;
          },
        };
        const loose = user.getName;
        const bound = user.getName.bind(user);
        console.log(bound());
        try {
          loose();
        } catch (err) {
          console.log('threw: ' + err.constructor.name);
        }
      `,
      difficulty: 2,
      hints: ['Modules run in strict mode: a plain call gets this = undefined.'],
      explanation:
        "bound() works — bind baked the receiver in, so this.name is 'Ada'. loose() is a plain call: this is undefined (strict mode), and undefined.name throws a TypeError, which the try/catch reports. Extract-then-call is exactly how methods get passed to event handlers and break.",
    }),
    ...variants(
      [
        {
          slug: 'make-counter-obj',
          reviewOf: 'functions-deep/applied-patterns/this-and-methods/calc-chain-challenge',
          title: 'Counter object',
          prompt: 'Export `makeCounterObj()` returning `{ count: 0, inc(), reset() }`: `inc()` adds 1 to `this.count` and returns it; `reset()` sets it back to 0 and returns it. Use `this` (not a closure variable).',
          starter: "export function makeCounterObj() {\n  return {\n    count: 0,\n    // inc() { ... }, reset() { ... }\n  };\n}\n",
          sol: 'export function makeCounterObj() {\n  return {\n    count: 0,\n    inc() {\n      this.count += 1;\n      return this.count;\n    },\n    reset() {\n      this.count = 0;\n      return this.count;\n    },\n  };\n}',
          tests: [
            { name: 'inc and reset', code: "assert.equal(typeof mod.makeCounterObj, 'function', 'export makeCounterObj'); const c = mod.makeCounterObj(); assert.equal(c.inc(), 1); assert.equal(c.inc(), 2); assert.equal(c.reset(), 0);" },
            { name: 'state is a visible property', code: 'const c = mod.makeCounterObj(); c.inc(); assert.equal(c.count, 1);' },
            { name: "reset then inc, and objects are independent", code: "const a = mod.makeCounterObj(); const b = mod.makeCounterObj(); a.inc(); a.inc(); assert.equal(a.reset(), 0); assert.equal(a.inc(), 1); assert.equal(b.count, 0);" },
          ],
          nudge: "The methods change this.count on the object they are called on.",
          hint: 'Method shorthand; both methods read/write this.count.',
          why: 'Unlike the closure counter, the state is a public property and the methods reach it through `this` — the object-oriented spelling of the same idea. Which to use is a design choice: closures hide state, `this` exposes it.',
        },
        {
          slug: 'make-playlist',
          title: 'Playlist object',
          prompt: "Export `makePlaylist()` returning `{ songs: [], add(song), size() }`: `add` pushes and returns `this` (so calls can chain); `size` returns the number of songs.",
          starter: 'export function makePlaylist() {\n  // your code here\n}\n',
          sol: 'export function makePlaylist() {\n  return {\n    songs: [],\n    add(song) {\n      this.songs.push(song);\n      return this;\n    },\n    size() {\n      return this.songs.length;\n    },\n  };\n}',
          tests: [
            { name: 'adds and counts', code: "assert.equal(typeof mod.makePlaylist, 'function', 'export makePlaylist'); const p = mod.makePlaylist(); p.add('a'); p.add('b'); assert.equal(p.size(), 2);" },
            { name: 'add chains', code: "const p = mod.makePlaylist(); assert.equal(p.add('x').add('y').size(), 2);" },
            { name: "playlists are independent", code: "const a = mod.makePlaylist(); const b = mod.makePlaylist(); a.add('x').add('y'); assert.equal(a.size(), 2); assert.equal(b.size(), 0); assert.deepStrictEqual(b.songs, []);" },
          ],
          nudge: "add changes this.songs and returns the object itself so calls can chain.",
          hint: 'return this at the end of add enables p.add(x).add(y).',
          why: 'Returning `this` from a mutator is what makes fluent chains work: each `.add()` evaluates back to the playlist, so the next `.add()` has a receiver. jQuery, query builders, and test matchers all chain this way.',
        },
        {
          slug: 'make-bank-account',
          title: 'Bank account with this',
          prompt: code`
        Export \`makeAccount(balance)\` returning an object with a \`balance\` property and methods:
        - \`deposit(n)\` — adds n, returns the new balance
        - \`withdraw(n)\` — if n > balance return \`'insufficient'\` (unchanged); else subtract and return the new balance
      `,
          starter: 'export function makeAccount(balance) {\n  // your code here\n}\n',
          sol: "export function makeAccount(balance) {\n  return {\n    balance,\n    deposit(n) {\n      this.balance += n;\n      return this.balance;\n    },\n    withdraw(n) {\n      if (n > this.balance) return 'insufficient';\n      this.balance -= n;\n      return this.balance;\n    },\n  };\n}",
          tests: [
            { name: 'deposit and withdraw', code: "assert.equal(typeof mod.makeAccount, 'function', 'export makeAccount'); const a = mod.makeAccount(100); assert.equal(a.deposit(50), 150); assert.equal(a.withdraw(30), 120);" },
            { name: 'overdraft refused', code: "const a = mod.makeAccount(10); assert.equal(a.withdraw(999), 'insufficient'); assert.equal(a.balance, 10);" },
          ],
          hint: 'The shorthand property `balance,` seeds the state; methods guard then mutate this.balance.',
          why: 'The guard-before-mutate shape in withdraw keeps the object in a valid state — methods are where invariants live. `balance,` uses property shorthand to copy the parameter onto the object.',
        },
        {
          slug: 'make-rect',
          title: 'Chainable rectangle',
          prompt: 'Export `makeRect(width, height)` returning `{ width, height, area(), scale(factor) }` where `area()` returns width × height and `scale(f)` multiplies BOTH dimensions by `f` and returns `this` for chaining.',
          starter: 'export function makeRect(width, height) {\n  // your code here\n}\n',
          sol: 'export function makeRect(width, height) {\n  return {\n    width,\n    height,\n    area() {\n      return this.width * this.height;\n    },\n    scale(f) {\n      this.width *= f;\n      this.height *= f;\n      return this;\n    },\n  };\n}',
          tests: [
            { name: 'area works', code: "assert.equal(typeof mod.makeRect, 'function', 'export makeRect'); assert.equal(mod.makeRect(3, 4).area(), 12);" },
            { name: 'scale chains into area', code: 'assert.equal(mod.makeRect(2, 3).scale(2).area(), 24);' },
            { name: 'scale mutates dimensions', code: 'const r = mod.makeRect(1, 1); r.scale(5); assert.equal(r.width, 5); assert.equal(r.height, 5);' },
          ],
          nudge: "area reads this.width and this.height; scale changes them and returns the object.",
          hint: 'scale touches this.width and this.height, then returns this.',
          why: 'The chain `makeRect(2,3).scale(2).area()` only works because scale returns the mutated receiver — the test would get `undefined.area()` otherwise. Query/transform methods return values; fluent mutators return `this`.',
        },
        {
          slug: 'make-logger-obj',
          title: 'Logger with a prefix property',
          prompt: "Export `makeLogger(prefix)` returning `{ prefix, lines: [], log(msg), output() }`: `log` pushes `this.prefix + ': ' + msg` onto `this.lines` and returns `this`; `output()` returns the lines joined with `'\\n'`.",
          starter: 'export function makeLogger(prefix) {\n  // your code here\n}\n',
          sol: "export function makeLogger(prefix) {\n  return {\n    prefix,\n    lines: [],\n    log(msg) {\n      this.lines.push(this.prefix + ': ' + msg);\n      return this;\n    },\n    output() {\n      return this.lines.join('\\n');\n    },\n  };\n}",
          tests: [
            { name: 'prefixes and joins', code: "assert.equal(typeof mod.makeLogger, 'function', 'export makeLogger'); const l = mod.makeLogger('APP'); l.log('start').log('done'); assert.equal(l.output(), 'APP: start\\nAPP: done');" },
            { name: 'prefix is changeable state', code: "const l = mod.makeLogger('A'); l.log('one'); l.prefix = 'B'; l.log('two'); assert.equal(l.output(), 'A: one\\nB: two');" },
            { name: "loggers do not share lines", code: "const a = mod.makeLogger('A'); const b = mod.makeLogger('B'); a.log('1'); b.log('2'); assert.deepStrictEqual(a.lines, ['A: 1']); assert.deepStrictEqual(b.lines, ['B: 2']);" },
          ],
          nudge: "log builds the line from this.prefix every time it is called.",
          hint: 'log reads this.prefix at CALL time — a property, not a captured constant.',
          why: 'Because the prefix is a property read through `this` on every call, changing `l.prefix` changes future lines — behavior a closure-captured prefix could never have. Property state is mutable and public; closure state is fixed at capture unless you expose mutators. Pick deliberately.',
        },
        {
          slug: 'make-todo-list',
          title: 'Todo list object',
          prompt: code`
        Export \`makeTodoList()\` returning \`{ todos: [], add(text), complete(text), pending() }\`:
        - \`add(text)\` pushes \`{ text, done: false }\`, returns \`this\`
        - \`complete(text)\` sets \`done: true\` on the matching todo (if any), returns \`this\`
        - \`pending()\` returns an array of the texts of not-done todos
      `,
          starter: 'export function makeTodoList() {\n  // your code here\n}\n',
          sol: 'export function makeTodoList() {\n  return {\n    todos: [],\n    add(text) {\n      this.todos.push({ text, done: false });\n      return this;\n    },\n    complete(text) {\n      const todo = this.todos.find((t) => t.text === text);\n      if (todo) todo.done = true;\n      return this;\n    },\n    pending() {\n      return this.todos.filter((t) => !t.done).map((t) => t.text);\n    },\n  };\n}',
          tests: [
            { name: 'add, complete, pending', code: "assert.equal(typeof mod.makeTodoList, 'function', 'export makeTodoList'); const list = mod.makeTodoList(); list.add('a').add('b').complete('a'); assert.deepStrictEqual(list.pending(), ['b']);" },
            { name: 'completing a missing todo is a no-op', code: "const list = mod.makeTodoList(); list.add('x').complete('zzz'); assert.deepStrictEqual(list.pending(), ['x']);" },
            { name: "pending keeps insertion order; lists are independent", code: "const t = mod.makeTodoList(); t.add('a').add('b').add('c'); t.complete('b'); assert.deepStrictEqual(t.pending(), ['a', 'c']); assert.deepStrictEqual(mod.makeTodoList().pending(), []);" },
          ],
          nudge: "Each todo is an object with text and done; pending returns the texts of the unfinished ones.",
          hint: 'find + mutate for complete; filter + map for pending.',
          why: 'Methods combine the array callbacks you built earlier (find, filter, map) with `this`-held state. Mutating the found todo is fine HERE because the object owns its own state — contrast with the pure-functions lesson, where the data belonged to the caller.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'fix-arrow-method',
      title: 'Fix: the arrow that lost the object',
      prompt:
        'This `makeUser` is broken — calling `greet()` throws because the arrow function\u2019s `this` is not the object. Fix `greet` so it works (keep using `this`).',
      difficulty: 2,
      starter: code`
        export function makeUser(name) {
          return {
            name,
            greet: () => 'Hi, I am ' + this.name, // bug!
          };
        }
      `,
      solution: code`
        export function makeUser(name) {
          return {
            name,
            greet() {
              return 'Hi, I am ' + this.name;
            },
          };
        }
      `,
      tests: [
        { name: 'greet uses the object', code: "assert.equal(typeof mod.makeUser, 'function', 'export makeUser'); const u = mod.makeUser('Ada'); assert.equal(u.greet(), 'Hi, I am Ada');" },
        { name: 'greet follows a renamed property', code: "const u = mod.makeUser('Ada'); u.name = 'Grace'; assert.equal(u.greet(), 'Hi, I am Grace');" },
        { name: "this is the receiver at call time", code: "const a = mod.makeUser('Ada'); const b = mod.makeUser('Bo'); assert.equal(b.greet(), 'Hi, I am Bo'); b.greet = a.greet; assert.equal(b.greet(), 'Hi, I am Bo', 'a borrowed method greets as its new owner');" },
      ],
      hints: [
        'Arrows inherit this from where they are WRITTEN — here, the module (undefined).',
        'Convert to method shorthand: greet() { ... } — a regular function that receives this from the dot-call.',
      ],
      explanation:
        'The arrow captured the module\u2019s top-level `this` (undefined in ESM), so `this.name` threw. Method shorthand creates a regular function whose `this` is supplied by `u.greet()` at each call — which is also why the second test passes after reassigning the property. Rule of thumb: methods shorthand, callbacks arrow.',
    }),
    codeEx({
      slug: 'get-bound-greeter',
      title: 'Hand out a bound method',
      prompt:
        'Export `getBoundGreeter(user)`: `user` has a `greet()` method that uses `this`. Return a standalone function that can be called with NO receiver (e.g. passed as a callback) and still greets as `user`.',
      difficulty: 2,
      starter: 'export function getBoundGreeter(user) {\n  // your code here\n}\n',
      solution: 'export function getBoundGreeter(user) {\n  return user.greet.bind(user);\n}',
      tests: [
        { name: 'bound function works receiverless', code: "assert.equal(typeof mod.getBoundGreeter, 'function', 'export getBoundGreeter'); const user = { name: 'Ada', greet() { return 'Hi ' + this.name; } }; const f = mod.getBoundGreeter(user); assert.equal(f(), 'Hi Ada');" },
        { name: 'survives being passed as a callback', code: "const user = { name: 'Bo', greet() { return 'Hi ' + this.name; } }; const run = (cb) => cb(); assert.equal(run(mod.getBoundGreeter(user)), 'Hi Bo');" },
        { name: "bound to the user object itself, read at call time", code: "const user = { name: 'Ana', greet() { return 'Hi ' + this.name; } }; const f = mod.getBoundGreeter(user); user.name = 'Bo'; assert.equal(f(), 'Hi Bo'); const other = { name: 'Cy', greet: user.greet }; assert.equal(mod.getBoundGreeter(other)(), 'Hi Cy');" },
      ],
      hints: [
        'user.greet alone would lose this the moment it is called plainly.',
        '.bind(user) returns a NEW function with this permanently attached. An arrow wrapper () => user.greet() also works.',
      ],
      explanation:
        'bind solves the extraction problem by baking the receiver into a new function object — however it is later called, `this` is already decided. The arrow-wrapper alternative keeps the dot-call alive instead. Every "why is this undefined in my event handler" bug ends with one of these two fixes.',
    }),
    codeEx({
      slug: 'calc-chain-challenge',
      skills: ['design-patterns'],
      title: 'Challenge: chainable calculator',
      prompt: code`
        Export \`makeCalc(start)\` returning an object with methods \`add(n)\`, \`sub(n)\`, \`mul(n)\` — each updates an internal \`value\` and returns \`this\` — plus \`result()\` returning the current value.
        \`makeCalc(10).add(5).mul(2).sub(8).result()\` → 22.
      `,
      difficulty: 3,
      starter: 'export function makeCalc(start) {\n  // your code here\n}\n',
      solution: code`
        export function makeCalc(start) {
          return {
            value: start,
            add(n) {
              this.value += n;
              return this;
            },
            sub(n) {
              this.value -= n;
              return this;
            },
            mul(n) {
              this.value *= n;
              return this;
            },
            result() {
              return this.value;
            },
          };
        }
      `,
      tests: [
        { name: 'full chain', code: "assert.equal(typeof mod.makeCalc, 'function', 'export makeCalc'); assert.equal(mod.makeCalc(10).add(5).mul(2).sub(8).result(), 22);" },
        { name: 'single op', code: 'assert.equal(mod.makeCalc(1).add(1).result(), 2);' },
        { name: 'no ops', code: 'assert.equal(mod.makeCalc(7).result(), 7);' },
        { name: 'chains are per-instance', code: 'const a = mod.makeCalc(0); const b = mod.makeCalc(100); a.add(1); assert.equal(b.result(), 100);' },
      ],
      hints: [
        'Every mutator ends with return this; only result() returns a number.',
        'The chain works because each method call evaluates to the object itself.',
      ],
      explanation:
        'A fluent API in miniature: mutators return `this` so the chain keeps its receiver, and one terminal method (result) exits the chain with a value. The factory wrapper gives each calculator independent state — `this` for the methods, a fresh object per call for isolation. This is the exact architecture of expect(...).toBe chains and query builders.',
    }),
  ]
);

export default module_('applied-patterns', 'Applied Function Patterns', [
  pureFunctionsLesson,
  recursionLesson,
  compositionLesson,
  thisLesson,
  systemsViewLesson,
]);
