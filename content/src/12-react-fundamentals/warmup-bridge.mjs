import { lesson, fnEx, quiz, outputEx, code } from '../_lib.mjs';
import { immutEx } from './_react.mjs';

export default lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
## React is mostly plain JavaScript

React adds very little new syntax. Most of what makes a component correct is JavaScript you practised in Arrays & Objects and Functions Deep Dive. This course leans on three of those skills in almost every exercise:

1. **Objects as data.** Props, elements and state are plain objects. You'll destructure them, read nested fields, and build new ones with computed keys.
2. **map and filter.** Every list on screen is \`items.filter(...).map(item => element)\`. Rendering a list is a data transformation followed by one element per item.
3. **Immutability.** React decides what changed by comparing references. An update must produce a *new* object or array (\`{ ...obj, field }\`, \`[...arr, item]\`, \`arr.filter(...)\`) and leave the old one alone. Mutating in place (\`push\`, \`sort\`, \`obj.x = 1\`) breaks that comparison.

### Worked example: an immutable update

\`\`\`js
const todos = [{ id: 1, text: 'Write', done: false }, { id: 2, text: 'Ship', done: false }];
const toggled = todos.map((t) => (t.id === 2 ? { ...t, done: !t.done } : t));

console.log(todos[1].done);            // false: the original is untouched
console.log(toggled[1].done);          // true
console.log(toggled[0] === todos[0]);  // true: unchanged items are reused
\`\`\`

\`map\` always returns a new array. For the matching item, \`{ ...t, done: !t.done }\` makes a new object with one field flipped. Every other item is returned as-is, so its reference is shared. That is what you want: the old and new arrays differ only where something actually changed.

### Common mistakes

- \`const copy = obj; copy.x = 1;\` does not copy anything. Both names point to the same object.
- \`{ ...obj }\` copies one level only. Nested objects are still shared, so copy each level you change.
- \`arr.sort()\` and \`arr.reverse()\` mutate. Copy first: \`[...arr].sort(...)\`.
`,
  [
    outputEx({
      slug: 'output-reference-vs-copy',
      title: 'Same object or a copy?',
      code: code`
        const a = { name: 'Ada', tags: ['x'] };
        const b = a;
        const c = { ...a };
        b.name = 'Grace';
        c.name = 'Linus';
        c.tags.push('y');
        console.log(a.name, b.name, c.name);
        console.log(a.tags.length, a === b, a === c);
      `,
      skills: ['immutability'],
      hints: ['`b = a` copies the reference, not the object.', 'The spread is shallow: c.tags is a\'s array.'],
      explanation:
        '`b` is the same object as `a`, so renaming through `b` renames `a` (Grace). `c` is a new object, so its own `name` changes independently. But `c.tags` is the same array as `a.tags`, so the push shows up in `a`, giving 2 tags. This is why React updates copy every level they change.',
    }),
    outputEx({
      slug: 'output-filter-map-chain',
      title: 'filter, then map',
      code: code`
        const users = [
          { name: 'Ada', active: true, age: 36 },
          { name: 'Bo', active: false, age: 19 },
          { name: 'Cy', active: true, age: 17 },
        ];
        const labels = users.filter((u) => u.active).map((u) => u.name + (u.age >= 18 ? '' : ' (minor)'));
        console.log(labels.join(' | '));
        console.log(users.length, labels.length);
      `,
      skills: ['data-transformation'],
      hints: ['Bo is inactive, so filter drops Bo before map runs.'],
      explanation:
        '`filter` keeps Ada and Cy. `map` turns each one into a label, adding ` (minor)` for Cy. Neither method changes `users`, which still has 3 entries. A rendered list in React is this same chain, except the map produces elements instead of strings.',
    }),
    quiz({
      slug: 'quiz-non-mutating',
      title: 'Which one leaves the array alone?',
      prompt: 'Which call returns a new array and leaves `items` unchanged?',
      options: ['items.push(x)', 'items.sort()', 'items.concat([x])', 'items.splice(0, 1)'],
      answer: 2,
      skills: ['immutability'],
      hints: ['Three of these change the array they are called on.'],
      explanation:
        '`concat` builds a new array (as do `map`, `filter`, `slice`, and spread). `push`, `sort` and `splice` all modify `items` in place. In React state updates, the mutating methods are the ones to avoid unless you are working on a copy you just made.',
    }),
    immutEx({
      slug: 'rename-user',
      title: 'renameUser',
      prompt: code`
        Export \`renameUser(user, name)\` returning a NEW user object with \`name\` replaced and every other field kept. Do not modify \`user\`.
      `,
      fn: 'renameUser',
      cases: [
        { args: [{ id: 1, name: 'Ada', role: 'admin' }, 'Grace'], expect: { id: 1, name: 'Grace', role: 'admin' } },
        { args: [{ id: 2, name: 'Bo' }, 'Bob'], expect: { id: 2, name: 'Bob' } },
        { args: [{"id":1,"name":"Linus","role":"admin"},"Ken"], expect: {"id":1,"name":"Ken","role":"admin"}, label: 'another input' },
      ],
      solution: code`
        export function renameUser(user, name) {
          return { ...user, name };
        }
      `,
      skills: ['immutability'],
      hints: ['Spread the old user, then list the field that changes.', "return { ...user, name: newName };"],
      explanation:
        '`{ ...user, name }` copies every field and then overrides `name`, because later keys win. The tests also check that the input is unchanged and that you returned a different object. React needs both before it will notice the update.',
    }),
    immutEx({
      slug: 'remove-by-id',
      title: 'removeById',
      prompt: code`
        Export \`removeById(items, id)\` returning a NEW array without the item whose \`id\` matches. If no item matches, still return a new array with the same items.
      `,
      fn: 'removeById',
      cases: [
        { args: [[{ id: 1, t: 'a' }, { id: 2, t: 'b' }, { id: 3, t: 'c' }], 2], expect: [{ id: 1, t: 'a' }, { id: 3, t: 'c' }] },
        { args: [[{ id: 1, t: 'a' }], 9], expect: [{ id: 1, t: 'a' }] },
        { args: [[], 1], expect: [] },
      ],
      solution: code`
        export function removeById(items, id) {
          return items.filter((item) => item.id !== id);
        }
      `,
      skills: ['immutability', 'data-transformation'],
      hints: ['filter keeps everything except the one you want gone.', "return items.filter((item) => item.id !== id);"],
      explanation:
        '`filter` always returns a new array, even when nothing is removed, so it is the standard immutable delete. `splice` would remove the item from the caller\'s array, and the tests would catch that mutation.',
    }),
    fnEx({
      slug: 'names-of-adults',
      title: 'namesOfAdults',
      prompt: code`
        Export \`namesOfAdults(people)\` returning the names of people aged 18 or older, sorted alphabetically. Do not change \`people\`.
      `,
      fn: 'namesOfAdults',
      cases: [
        { args: [[{ name: 'Cy', age: 17 }, { name: 'Bo', age: 40 }, { name: 'Ada', age: 18 }]], expect: ['Ada', 'Bo'] },
        { args: [[{ name: 'Kid', age: 3 }]], expect: [] },
        { args: [[]], expect: [] },
      ],
      starter: 'export function namesOfAdults(people) {\n  // your code here\n}\n',
      solution: code`
        export function namesOfAdults(people) {
          return people
            .filter((p) => p.age >= 18)
            .map((p) => p.name)
            .sort();
        }
      `,
      skills: ['data-transformation'],
      hints: ["Three steps on the people array: keep the adults, take their names, put the names in order.", 'filter → map → sort. Sorting is safe here because map already made a new array.'],
      explanation:
        'The chain reads like the requirement: keep adults, take their names, order them. Calling `sort` at the end is safe because it sorts the brand-new array `map` returned, not `people`. Calling `people.sort(...)` directly would have reordered the caller\'s data.',
    }),
    fnEx({
      slug: 'index-by-id',
      title: 'indexById',
      prompt: code`
        Export \`indexById(items)\` turning an array of \`{ id, ... }\` objects into an object keyed by id: \`[{ id: 'a', n: 1 }]\` → \`{ a: { id: 'a', n: 1 } }\`. Later items with the same id replace earlier ones.
      `,
      fn: 'indexById',
      cases: [
        { args: [[{ id: 'a', n: 1 }, { id: 'b', n: 2 }]], expect: { a: { id: 'a', n: 1 }, b: { id: 'b', n: 2 } } },
        { args: [[{ id: 'x', v: 1 }, { id: 'x', v: 2 }]], expect: { x: { id: 'x', v: 2 } } },
        { args: [[]], expect: {} },
      ],
      starter: 'export function indexById(items) {\n  // your code here\n}\n',
      solution: code`
        export function indexById(items) {
          return Object.fromEntries(items.map((item) => [item.id, item]));
        }
      `,
      skills: ['data-transformation'],
      hints: ['Object.fromEntries takes [key, value] pairs.', "return Object.fromEntries(items.map((item) => [item.id, item]));"],
      explanation:
        'Mapping each item to an `[id, item]` pair and passing the pairs to `Object.fromEntries` builds the lookup table in one expression. Duplicate keys resolve to the last pair. A table like this makes "find the selected item" a single property lookup, which comes up again when you derive view data from state.',
    }),
  ]
);
