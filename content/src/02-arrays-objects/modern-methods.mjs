import { lesson, codeEx, quiz, outputEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { explainBack } from '../01-js-fundamentals/_explain.mjs';

// ---------- Lesson: modern array and object methods (rv-reinforce-a gap 1; Node 22 built-ins) ----------

export default lesson(
  'modern-methods',
  'Modern array and object methods',
  `
## Built-ins that copy for you

The immutable recipes in this module (spread, \`map\` with a ternary, \`filter\`) work everywhere. Since 2023 JavaScript also ships **copying versions** of the old mutators, plus a few helpers you would otherwise hand-roll. Node 22 and every current browser have all of them.

| Old (mutates) | New (returns a copy) |
|---|---|
| \`arr.sort(cmp)\` | \`arr.toSorted(cmp)\` |
| \`arr.reverse()\` | \`arr.toReversed()\` |
| \`arr.splice(i, 1, x)\` | \`arr.toSpliced(i, 1, x)\` |
| \`arr[i] = x\` | \`arr.with(i, x)\` |

Plus: \`findLast\` / \`findLastIndex\` (search from the end), \`Object.groupBy(items, fn)\` (one-to-many lookup in one call), \`structuredClone(value)\` (a **deep** copy, Dates and Maps included) and the \`Set\` methods \`union\`, \`intersection\` and \`difference\`.

### Worked example: a leaderboard without touching the input

\`\`\`js
const scores = Object.freeze([40, 95, 70]);   // frozen: any mutation throws
const ranked = scores.toSorted((a, b) => b - a); // [95, 70, 40]
const fixed = ranked.with(2, 45);                // [95, 70, 45]
const lastBig = scores.findLast((s) => s > 50);  // 70
\`\`\`

Line by line: \`toSorted\` builds a new array, so it works even on a frozen one, where \`sort\` would throw. \`with(2, 45)\` is "a copy with index 2 replaced" (negative indexes count from the end). \`findLast\` walks from the end and returns the first match it meets, here 70.

### Grouping and cloning

\`\`\`js
const byStatus = Object.groupBy(orders, (o) => o.status);
// { paid: [...], open: [...] }, an object with NO prototype
const draft = structuredClone(order);  // nested lines and Dates are copied too
\`\`\`

\`Object.groupBy\` returns a null-prototype object: \`Object.keys\` and \`Object.entries\` work, but there is no \`hasOwnProperty\` method on it, and a strict deep-equality check against \`{ paid: [...] }\` fails until you copy it into a plain object (\`{ ...byStatus }\`). Use spread for one level and \`structuredClone\` when nested data must not be shared, such as a form draft or an undo snapshot. It throws on functions, so it is for data, not for objects with methods.

### Common mistakes

- Expecting \`toSorted()\` without a comparator to sort numbers numerically. It compares strings, exactly like \`sort()\`.
- Using \`structuredClone\` where a one-level spread is enough. Deep copies cost time and break identity checks (React re-renders everything).
- Forgetting that \`set.intersection(other)\` may return elements in either set's order. Sort the result when order matters.
`,
  [
    quiz({
      slug: 'quiz-sorted-copy',
      prompt: 'A cart object is shared with other code. Which call returns the items sorted by price and leaves `cart.items` exactly as it was?',
      options: [
        '`cart.items.toSorted(byPrice)`',
        '`cart.items.sort(byPrice)`',
        '`cart.items.reverse().sort(byPrice)`',
        '`cart.items.sort(byPrice).slice()`',
      ],
      answer: 0,
      skills: ['immutability'],
      hints: ['Only one of these methods was added precisely so that sorting would not change the original.'],
      explanation:
        '`toSorted` builds and returns a new sorted array. `sort` reorders the original in place and returns that same array, so copying afterwards with `slice()` is too late, and `reverse()` mutates too. Before `toSorted` existed, the safe spelling was `[...cart.items].sort(byPrice)`.',
    }),
    outputEx({
      slug: 'output-copying-methods',
      difficulty: 2,
      code: code`
        const nums = Object.freeze([3, 1, 2]);
        console.log(nums.toSorted(), nums);
        console.log(nums.with(-1, 9));
        console.log([4, 7, 8, 5].findLast((n) => n % 2 === 1));
        const groups = Object.groupBy(['ant', 'bee', 'cow'], (w) => (w < 'b' ? 'early' : 'late'));
        console.log(Object.keys(groups), Object.getPrototypeOf(groups));
      `,
      hints: ['None of these calls changes `nums`; a frozen array would throw if one tried.', '`with(-1, x)` replaces the last element. `findLast` searches from the end.'],
      explanation:
        '`toSorted()` returns `[1, 2, 3]` while the frozen original still prints `[3, 1, 2]`. `with(-1, 9)` copies and replaces the last element. `findLast` meets 5 first when walking backwards, so it returns 5, not 7. `Object.groupBy` builds the two groups and its result has no prototype, which is why `getPrototypeOf` prints `null`.',
    }),
    pureFnEx({
      slug: 'promote-ticket',
      tier: 'core',
      skills: ['immutability', 'data-transformation'],
      title: 'Move a ticket to the front',
      prompt: 'A support queue is an array of ticket ids. Export `promote(queue, index)` returning a NEW queue with the ticket at `index` moved to the front and the others in their old order. The input is frozen in the tests: use `toSpliced` (or `toSorted`/`with`), never `splice`.',
      fn: 'promote',
      cases: [
        { args: [['t1', 't2', 't3', 't4'], 2], expect: ['t3', 't1', 't2', 't4'] },
        { args: [['t1', 't2'], 0], expect: ['t1', 't2'] },
        { args: [['a', 'b', 'c'], 2], expect: ['c', 'a', 'b'] },
        { args: [['only'], 0], expect: ['only'] },
      ],
      difficulty: 2,
      starter: 'export function promote(queue, index) {\n  // your code here\n}\n',
      solution: code`
        export function promote(queue, index) {
          return [queue[index], ...queue.toSpliced(index, 1)];
        }
      `,
      hints: ['`queue.toSpliced(index, 1)` is a copy without that one ticket.', 'Put the promoted ticket in front with an array literal and spread the rest after it.'],
      explanation:
        '`toSpliced(index, 1)` returns a copy with one element removed, so the frozen queue never changes; the array literal puts the promoted ticket first. With `splice`, the same idea throws on a frozen array and, on a normal one, silently reorders the queue every other part of the app is reading.',
    }),
    pureFnEx({
      slug: 'shared-tags',
      tier: 'core',
      skills: ['data-transformation'],
      title: 'Tags in both lists',
      prompt: 'Export `sharedTags(a, b)` returning the tags that appear in both arrays, without duplicates, sorted alphabetically. Use `Set` and its `intersection` method.',
      fn: 'sharedTags',
      cases: [
        { args: [['js', 'node', 'sql', 'js'], ['sql', 'react', 'js']], expect: ['js', 'sql'] },
        { args: [['a', 'b'], ['c']], expect: [] },
        { args: [['z', 'y', 'x'], ['x', 'y', 'z', 'w']], expect: ['x', 'y', 'z'] },
        { args: [[], ['a']], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function sharedTags(a, b) {\n  // your code here\n}\n',
      solution: code`
        export function sharedTags(a, b) {
          return [...new Set(a).intersection(new Set(b))].toSorted();
        }
      `,
      hints: ['`new Set(a).intersection(new Set(b))` is a Set of the common values.', 'Spread the Set into an array, then sort it: the intersection order is not guaranteed.'],
      explanation:
        'Building a Set removes duplicates, and `intersection` keeps the values present in both sets. Its iteration order depends on which set is smaller, so sorting makes the result stable. Before these methods existed, the same answer took `a.filter((t) => setB.has(t))` plus a dedupe step.',
    }),
    pureFnEx({
      slug: 'last-failed-run',
      skills: ['data-transformation'],
      title: 'Latest failed run',
      prompt: "Export `lastFailedRun(runs)` returning the LAST run in the array whose `status` is `'failed'`, or `null` when none failed. Runs are in time order, `{ id, status }`.",
      fn: 'lastFailedRun',
      cases: [
        { args: [[{ id: 1, status: 'failed' }, { id: 2, status: 'passed' }, { id: 3, status: 'failed' }, { id: 4, status: 'passed' }]], expect: { id: 3, status: 'failed' } },
        { args: [[{ id: 1, status: 'passed' }]], expect: null },
        { args: [[]], expect: null },
      ],
      difficulty: 2,
      starter: 'export function lastFailedRun(runs) {\n  // your code here\n}\n',
      solution: "export function lastFailedRun(runs) {\n  return runs.findLast((r) => r.status === 'failed') ?? null;\n}",
      hints: ['`findLast` is `find` walking from the end.', 'It returns `undefined` when nothing matches; turn that into `null` with `??`.'],
      explanation:
        '`findLast` replaces the old `[...runs].reverse().find(...)`, which copies the whole array just to search it backwards. Like `find`, it returns `undefined` for no match, so `?? null` gives the contract its explicit null.',
    }),
    pureFnEx({
      slug: 'rename-at',
      skills: ['immutability'],
      title: 'Replace one entry by position',
      prompt: 'Export `renameAt(names, index, name)` returning a copy of `names` with the entry at `index` replaced (a negative index counts from the end). Use `with`; do not modify the input.',
      fn: 'renameAt',
      cases: [
        { args: [['ada', 'bob', 'cy'], 1, 'BOB'], expect: ['ada', 'BOB', 'cy'] },
        { args: [['ada', 'bob', 'cy'], -1, 'cyd'], expect: ['ada', 'bob', 'cyd'] },
        { args: [['solo'], 0, 'duo'], expect: ['duo'] },
      ],
      difficulty: 2,
      starter: 'export function renameAt(names, index, name) {\n  // your code here\n}\n',
      solution: 'export function renameAt(names, index, name) {\n  return names.with(index, name);\n}',
      hints: ['`arr.with(i, value)` is the copying version of `arr[i] = value`.'],
      explanation:
        '`with` copies the array and swaps one slot, accepting negative indexes like `at`. An index outside the array throws a RangeError instead of silently growing it, which `arr[i] = x` would do.',
    }),
    pureFnEx({
      slug: 'status-counts',
      skills: ['data-transformation'],
      title: 'Count orders per status',
      prompt: 'Export `statusCounts(orders)` returning a plain object mapping each `status` to how many orders have it, e.g. `{ paid: 2, open: 1 }`. Use `Object.groupBy`, then turn the groups into counts.',
      fn: 'statusCounts',
      cases: [
        { args: [[{ id: 1, status: 'paid' }, { id: 2, status: 'open' }, { id: 3, status: 'paid' }]], expect: { paid: 2, open: 1 } },
        { args: [[]], expect: {} },
        { args: [[{ id: 9, status: 'refunded' }]], expect: { refunded: 1 } },
      ],
      difficulty: 2,
      starter: 'export function statusCounts(orders) {\n  // your code here\n}\n',
      solution: code`
        export function statusCounts(orders) {
          const groups = Object.groupBy(orders, (o) => o.status);
          return Object.fromEntries(Object.entries(groups).map(([status, list]) => [status, list.length]));
        }
      `,
      hints: ['`Object.groupBy(orders, (o) => o.status)` gives `{ paid: [...], open: [...] }`.', 'Round-trip through `Object.entries` and `Object.fromEntries` to turn each list into its length.'],
      explanation:
        '`Object.groupBy` does the bucket loop from the lookup-tables lesson in one call. Its result has a null prototype, and `Object.fromEntries` builds an ordinary object, so the counts compare equal to a plain literal. The empty input gives `{}` with no special case.',
    }),
    codeEx({
      slug: 'clone-draft',
      skills: ['immutability'],
      title: 'Deep-copy an order draft',
      prompt: code`
        An edit form works on a draft of an order: \`{ id, placedAt: Date, lines: [{ sku, qty }], address: { city } }\`.
        Export \`makeDraft(order)\` returning a deep copy, so editing the draft's lines or address never changes \`order\`, and \`placedAt\` is still a real \`Date\` with the same time.
      `,
      difficulty: 2,
      starter: 'export function makeDraft(order) {\n  // your code here\n}\n',
      solution: 'export function makeDraft(order) {\n  return structuredClone(order);\n}',
      tests: [
        { name: 'nested lines and address are copies', code: "assert.equal(typeof mod.makeDraft, 'function', 'export makeDraft'); const order = { id: 1, placedAt: new Date('2026-03-01T09:00:00Z'), lines: [{ sku: 'a', qty: 1 }], address: { city: 'Oslo' } }; const d = mod.makeDraft(order); d.lines[0].qty = 5; d.lines.push({ sku: 'b', qty: 1 }); d.address.city = 'Paris'; assert.deepStrictEqual(order.lines, [{ sku: 'a', qty: 1 }]); assert.equal(order.address.city, 'Oslo');" },
        { name: 'placedAt stays a Date with the same time', code: "const order = { id: 2, placedAt: new Date('2026-03-01T09:00:00Z'), lines: [], address: { city: 'Rome' } }; const d = mod.makeDraft(order); assert.ok(d.placedAt instanceof Date, 'placedAt should be a Date, not a string'); assert.equal(d.placedAt.getTime(), order.placedAt.getTime()); assert.notStrictEqual(d.placedAt, order.placedAt);" },
        { name: 'equal content, new object', code: "const order = { id: 3, placedAt: new Date(0), lines: [{ sku: 'x', qty: 2 }], address: { city: 'Lima' } }; const d = mod.makeDraft(order); assert.notStrictEqual(d, order); assert.deepStrictEqual(d, order);" },
      ],
      hints: ['A spread copies only the top level, so `lines` would still be shared.', '`JSON.parse(JSON.stringify(x))` turns the Date into a string. Which built-in keeps Dates?'],
      explanation:
        '`structuredClone` copies every level and keeps Dates, Maps and Sets as what they are. The JSON round trip turns `placedAt` into a string, and `{ ...order }` shares `lines` and `address` with the original, so edits in the form would leak into the order before it is saved.',
    }),
    quiz({
      slug: 'quiz-clone-depth',
      prompt: '`const copy = { ...draft };` then `copy.lines.push(newLine);`. What happens to `draft.lines`, and what would `structuredClone(draft)` have changed?',
      options: [
        'It gains the new line too; structuredClone would have kept it unchanged',
        'It stays the same; spread already copies the nested arrays',
        'It gains the new line, and structuredClone would share it as well',
        'It throws, because spread freezes the nested arrays it copies',
      ],
      answer: 0,
      skills: ['immutability'],
      hints: ['Spread copies the top-level properties. The value of `lines` is a reference to one array.'],
      explanation:
        'Spread is shallow: `copy.lines` and `draft.lines` are the same array, so the push shows in both. `structuredClone` copies the nested array too, so the draft and the copy would be independent. For one changed nested field, spreading that level as well is cheaper than a deep clone.',
    }),
    pureFnEx({
      slug: 'all-tags',
      skills: ['data-transformation'],
      title: 'Every tag once',
      prompt: 'Export `allTags(a, b)` returning every tag from either array once, in first-seen order (all of `a`, then the new ones from `b`). Use `Set` and its `union` method.',
      fn: 'allTags',
      cases: [
        { args: [['js', 'sql'], ['sql', 'react', 'js']], expect: ['js', 'sql', 'react'] },
        { args: [['a', 'a'], []], expect: ['a'] },
        { args: [[], ['x', 'y']], expect: ['x', 'y'] },
      ],
      difficulty: 2,
      starter: 'export function allTags(a, b) {\n  // your code here\n}\n',
      solution: 'export function allTags(a, b) {\n  return [...new Set(a).union(new Set(b))];\n}',
      hints: ['`setA.union(setB)` keeps the order of `setA`, then adds the values only `setB` has.'],
      explanation:
        'A union keeps the first set in insertion order and appends what only the second set has, which is exactly "first-seen order". The older spelling is `[...new Set([...a, ...b])]`, which gives the same result for arrays.',
    }),
    explainBack({
      slug: 'explain-copying-methods',
      title: 'Explain it back: copying built-ins',
      prompt: 'Explain what `toSorted` and `with` give you that `sort` and `arr[i] = x` do not, and when you need `structuredClone` instead of a spread.',
      rubric: [
        ['copies-not-mutates', 'Says `toSorted` and `with` return a new array and leave the original (even a frozen one) unchanged, while `sort` and index assignment change it.'],
        ['shallow-vs-deep', 'Says spread copies one level, so nested arrays and objects stay shared, and `structuredClone` copies every level (Dates included).'],
        ['why-shared-data', 'Says why it matters: other code (state, a cache, the caller) still holds the original, so changing it causes bugs far from the change.'],
      ],
      model:
        'sort and arr[i] = x change the array everyone else is holding; toSorted and with build a new one and leave the original alone, so they even work on frozen arrays. Spread copies only one level, so a draft made with it still shares its nested lines. structuredClone copies every level, Dates too.',
      explanation:
        'These built-ins are the immutable recipes from this module, shipped with the language. They matter most where data is shared: React state, a cache, or an argument the caller still uses.',
    }),
  ]
);
