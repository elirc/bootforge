import { retrieve, lesson, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';

// ---------- Lesson: warmup bridge (re-tests arrays-objects and js-fundamentals functions) ----------

const warmupLesson = lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
## Before going deep: the collection skills this course assumes

This course treats functions as values: callbacks, closures, factories, and composition. The examples need data to work on, and that data is always arrays and objects. So this warmup re-checks the **Arrays & Objects** skills you will use without a second thought, plus the function basics from **JavaScript Fundamentals**.

1. **Data shaping with callbacks.** \`map\`, \`filter\`, and \`reduce\` each take a function and call it for you. That is the pattern this course explains in depth.
2. **Lookup tables.** Building an object keyed by id or category with \`reduce\` or a loop.
3. **Immutable updates.** Spread (\`{ ...obj }\`, \`[...arr]\`) and \`map\` create new values. \`push\`, \`sort\`, and \`splice\` change the original.
4. **Arrow functions.** Implicit returns and parameters, as used in nearly every callback.

### Worked example

\`\`\`js
const items = [
  { cat: 'tea', cents: 300 },
  { cat: 'cake', cents: 450 },
  { cat: 'tea', cents: 250 },
];
const totals = items.reduce((acc, item) => {
  acc[item.cat] = (acc[item.cat] ?? 0) + item.cents;
  return acc;
}, {});
// { tea: 550, cake: 450 }
\`\`\`

Walk through it: \`reduce\` starts with \`{}\` and calls the arrow once per item. Each call reads the running total for that category (\`?? 0\` handles the first time a category appears), adds the price, and returns the accumulator so the next call receives it. The arrow function is the callback, and \`reduce\` controls when it runs. That inversion of control is the first idea in the next lesson.

### Common mistakes

- Forgetting to \`return acc\` from a reduce callback, which makes the next step receive \`undefined\`.
- Calling \`sort\` on an array you were given. It reorders the caller's data in place.
- Writing \`(x) => { x * 2 }\`, where the braces swallow the implicit return.
`,
  [
    quiz({
      slug: 'quiz-which-leaves-input',
      title: 'Which call is non-mutating?',
      prompt: 'Given an `orders` array, which call leaves `orders` itself unchanged?',
      options: ['orders.sort((a, b) => a.total - b.total)', 'orders.push(newOrder)', 'orders.filter((o) => o.paid)', 'orders.splice(0, 1)'],
      answer: 2,
      skills: ['immutability'],
      hints: ['Three of these exist to change the array. One returns a brand-new array.'],
      explanation:
        '`filter` builds and returns a new array and never touches the original. `sort` reorders in place, `push` appends in place, and `splice` removes in place. Knowing which methods mutate matters for the pure-functions lesson later in this course.',
    }),
    outputEx({
      slug: 'output-count-by-reduce',
      title: 'Counting with reduce',
      code: code`
        const pets = [{ kind: 'cat' }, { kind: 'dog' }, { kind: 'cat' }];
        const counts = pets.reduce((acc, p) => {
          acc[p.kind] = (acc[p.kind] ?? 0) + 1;
          return acc;
        }, {});
        console.log(counts);
        console.log(Object.keys(counts).length);
      `,
      skills: ['data-transformation'],
      hints: ['The accumulator starts as an empty object and gains one key per distinct kind.'],
      explanation:
        'The first cat creates `cat: 1`, the dog creates `dog: 1`, and the second cat bumps `cat` to 2. Keys appear in insertion order, so the object prints as `{ cat: 2, dog: 1 }` and has two keys. The callback you pass to `reduce` is a function value, which is the central idea of this course.',
    }),
    outputEx({
      slug: 'output-shallow-spread',
      title: 'How deep does spread copy?',
      code: code`
        const base = { theme: 'light', tags: ['a'] };
        const copy = { ...base, theme: 'dark' };
        copy.tags.push('b');
        console.log(base.theme, base.tags.length);
        console.log(copy.tags === base.tags);
      `,
      skills: ['immutability'],
      hints: ['Spread copies the top-level properties. What does it copy for a property whose value is an array?'],
      explanation:
        "The override gives `copy` its own `theme`, so `base.theme` stays `'light'`. But spread is shallow: `copy.tags` is the very same array as `base.tags`, so the push shows up in both. That is why nested updates need their own spread, e.g. `{ ...base, tags: [...base.tags, 'b'] }`.",
    }),
    pureFnEx({
      slug: 'active-names',
      title: 'filter, map, sort',
      prompt:
        'Export `activeNames(users)` returning the names of users with `active: true`, sorted alphabetically. `users` is an array of `{ name, active }`. Do not mutate the input.',
      fn: 'activeNames',
      cases: [
        { args: [[{ name: 'Zed', active: true }, { name: 'Amy', active: false }, { name: 'Bo', active: true }]], expect: ['Bo', 'Zed'] },
        { args: [[]], expect: [] },
        { args: [[{ name: 'Al', active: false }]], expect: [] },
      ],
      difficulty: 1,
      skills: ['data-transformation'],
      starter: 'export function activeNames(users) {\n  // your code here\n}\n',
      solution: code`
        export function activeNames(users) {
          return users
            .filter((u) => u.active)
            .map((u) => u.name)
            .sort((a, b) => a.localeCompare(b));
        }
      `,
      hints: ['Filter first, then map to names, then sort.', 'Sorting the array that map returned is safe because it is already a new array.'],
      explanation:
        'Each step gets a callback: `filter` keeps active users, `map` projects to names, and `sort` orders them with a comparator. Because `map` returned a fresh array, sorting it does not touch the caller\'s `users`.',
    }),
    fnEx({
      slug: 'index-by-email',
      title: 'Lookup table by email',
      prompt:
        'Export `indexByEmail(users)` returning an object that maps each user\'s email, trimmed and lower-cased, to that user\'s `id`. `users` is an array of `{ id, email }`. If two users normalize to the same email, the LATER one wins.',
      fn: 'indexByEmail',
      cases: [
        { args: [[{ id: 1, email: 'Ada@Example.com' }, { id: 2, email: ' bo@x.io ' }]], expect: { 'ada@example.com': 1, 'bo@x.io': 2 } },
        { args: [[]], expect: {} },
        { args: [[{ id: 1, email: 'a@b.c' }, { id: 9, email: 'A@B.C' }]], expect: { 'a@b.c': 9 } },
      ],
      difficulty: 2,
      skills: ['data-transformation'],
      starter: 'export function indexByEmail(users) {\n  // your code here\n}\n',
      solution: code`
        export function indexByEmail(users) {
          const out = {};
          for (const u of users) {
            out[u.email.trim().toLowerCase()] = u.id;
          }
          return out;
        }
      `,
      hints: ['Normalize the key before using it.', 'Plain assignment overwrites, which gives you "later wins" for free.'],
      explanation:
        'A lookup table is an object built in one pass, keyed by whatever you will search with later. Normalizing the email before using it as the key means differently formatted copies collide on purpose, and simple assignment lets the later record win.',
    }),
    codeEx({
      slug: 'rename-todo',
      title: 'Immutable rename',
      prompt:
        'Export `renameTodo(todos, id, text)` returning a NEW array where the todo with matching `id` is a NEW object with `text` replaced. All other todos stay the same objects, and nothing passed in may be mutated. `todos` is an array of `{ id, text, done }`.',
      difficulty: 2,
      skills: ['immutability'],
      starter: 'export function renameTodo(todos, id, text) {\n  // your code here\n}\n',
      solution: code`
        export function renameTodo(todos, id, text) {
          return todos.map((t) => (t.id === id ? { ...t, text } : t));
        }
      `,
      tests: [
        {
          name: 'renames the matching todo',
          code: "assert.equal(typeof mod.renameTodo, 'function', 'export renameTodo'); const todos = [{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: true }]; assert.deepStrictEqual(mod.renameTodo(todos, 2, 'B'), [{ id: 1, text: 'a', done: false }, { id: 2, text: 'B', done: true }]);",
        },
        {
          name: 'does not mutate and keeps untouched identities',
          code: "const a = { id: 1, text: 'a', done: false }; const b = { id: 2, text: 'b', done: true }; const todos = [a, b]; const out = mod.renameTodo(todos, 1, 'A'); assert.notStrictEqual(out, todos); assert.notStrictEqual(out[0], a); assert.strictEqual(out[1], b); assert.equal(a.text, 'a'); assert.deepStrictEqual(todos, [a, b]);",
        },
        {
          name: 'unknown id gives an equal new array',
          code: "const todos = [{ id: 1, text: 'a', done: false }]; const out = mod.renameTodo(todos, 7, 'z'); assert.deepStrictEqual(out, todos); assert.notStrictEqual(out, todos);",
        },
      ],
      hints: ['`map` returns a new array with one result per element.', 'Inside the callback, return a spread copy for the match and the original object otherwise.'],
      explanation:
        'The map-plus-ternary recipe is the standard immutable list update: one new array, one new object for the changed element, and the original references for everything else. The callback decides per element, a pattern you will generalize when you write your own `map` in the callbacks lesson.',
    }),
    fnEx({
      slug: 'totals-by-category',
      title: 'Group, total, and sort',
      prompt:
        'Export `totalsByCategory(items)` where items are `{ cat, cents }`. Return an array of `{ cat, total }`, one per distinct category, sorted by `cat` alphabetically.',
      fn: 'totalsByCategory',
      cases: [
        {
          args: [[{ cat: 'tea', cents: 300 }, { cat: 'cake', cents: 450 }, { cat: 'tea', cents: 250 }]],
          expect: [{ cat: 'cake', total: 450 }, { cat: 'tea', total: 550 }],
        },
        { args: [[]], expect: [] },
        { args: [[{ cat: 'b', cents: 1 }, { cat: 'a', cents: 2 }, { cat: 'b', cents: 3 }]], expect: [{ cat: 'a', total: 2 }, { cat: 'b', total: 4 }] },
      ],
      difficulty: 2,
      skills: ['data-transformation'],
      starter: 'export function totalsByCategory(items) {\n  // your code here\n}\n',
      solution: code`
        export function totalsByCategory(items) {
          const totals = items.reduce((acc, item) => {
            acc[item.cat] = (acc[item.cat] ?? 0) + item.cents;
            return acc;
          }, {});
          return Object.entries(totals)
            .map(([cat, total]) => ({ cat, total }))
            .sort((a, b) => a.cat.localeCompare(b.cat));
        }
      `,
      hints: [
        'First build an object of totals keyed by category, as in the worked example.',
        'Then turn it into rows with Object.entries and map.',
        'Finish with sort and a localeCompare comparator.',
      ],
      explanation:
        'Two passes, each with its own callback: `reduce` folds items into a lookup table, then `Object.entries` plus `map` reshapes that table into rows, and `sort` orders them. Splitting the work into small steps like this is what the composition lesson later formalizes.',
    }),
  ]
);

// Every warm-up item retrieves a key idea of an earlier course (owner rule, opus55review/r2/rv-reinforce-a.md 4.8).
// The core items keep their place in the warm-up core; the rest are optional.
const RETRIEVES = {
  'quiz-which-leaves-input': 'arrays-objects/arrays/mutating-vs-copying',
  'output-count-by-reduce': 'arrays-objects/arrays/reduce-with-initial',
  'output-shallow-spread': 'arrays-objects/objects/shallow-copy-trap',
  'active-names': 'arrays-objects/arrays/small-pipelines',
  'index-by-email': 'arrays-objects/data-shaping/index-by-id',
  'rename-todo': 'arrays-objects/data-shaping/immutable-update-recipes',
  'totals-by-category': 'arrays-objects/objects/entries-round-trip'
};
const CORE = new Set(['quiz-which-leaves-input','active-names','totals-by-category']);
export default {
  ...warmupLesson,
  exercises: warmupLesson.exercises.map((ex) => {
    if (!RETRIEVES[ex.id]) throw new Error(`warm-up item ${ex.id} has no key idea to retrieve`);
    return retrieve(RETRIEVES[ex.id], CORE.has(ex.id) ? { ...ex, tier: 'core' } : ex);
  }),
};
