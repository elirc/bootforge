import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Arrays & Objects course, reviewed through six teaching methods.
// Pattern reference: content/src/01-js-fundamentals/practice-lab.mjs.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about arrays, objects, and data shaping. **Answer it in your head (or out loud) before you flip.**
Pulling an answer out of memory is the practice. Rereading your notes on \`map\` and \`reduce\` feels productive, but it builds much weaker memories than trying to recall them.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got part of it wrong. The card comes back tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What does \`[10, 9, 1].sort()\` return?*

1. Commit to an answer first, for example "\`[1, 9, 10]\`".
2. Flip: the answer is \`[1, 10, 9]\`. Without a comparator, \`sort\` compares elements as strings, and \`"10"\` comes before \`"9"\`.
3. You were wrong, so press **Again**. Then say the fix out loud: \`sort((a, b) => a - b)\`.

Saying the fix, not just the fact, turns a trivia card into something you can use in code.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" when you only recognized the answer after flipping. Recognition is not recall.
- Skipping cards about mutation because they feel obvious. Mutation bugs are the most common bugs in this course.
`, [
  flashcard({ slug: 'card-mutating-methods', front: 'Name the common array methods that **mutate** the array they are called on.', back: '`push`, `pop`, `shift`, `unshift`, `splice`, `sort`, and `reverse`. Methods such as `slice`, `map`, `filter`, `concat`, and spread `[...arr]` return new arrays instead.', explanation: 'Knowing which methods mutate tells you when you must copy first to avoid changing data someone else holds.', skills: ['immutability'] }),
  flashcard({ slug: 'card-slice-vs-splice', front: 'What is the difference between `slice` and `splice`?', back: '`slice(start, end)` returns a **copy** of a section and leaves the array alone. `splice(start, deleteCount, ...items)` **changes** the array in place and returns the removed elements.', explanation: 'The names differ by one letter, but one is safe for shared data and the other is not.', skills: ['immutability'] }),
  flashcard({ slug: 'card-last-element', front: 'How do you read the last element of an array, and what does `arr[-1]` give?', back: '`arr[arr.length - 1]` or `arr.at(-1)`. `arr[-1]` is `undefined`, because `-1` is treated as a missing property name, not a position.', explanation: 'Only `at` understands negative indexes; plain bracket access does not.' }),
  flashcard({ slug: 'card-indexof-vs-includes', front: 'When do you use `includes` instead of `indexOf`?', back: 'Use `includes` when you only need a yes or no answer: it returns a boolean. `indexOf` returns a position, or `-1` when the value is missing, so `if (arr.indexOf(x))` is a bug when `x` is at index 0.', explanation: '`-1` is truthy and `0` is falsy, so testing an `indexOf` result directly gives the wrong answer at both ends.' }),
  flashcard({ slug: 'card-map-vs-foreach', front: 'What does `map` return, and what does `forEach` return?', back: '`map` returns a **new array** of the same length holding each callback result. `forEach` always returns `undefined`; it is only for side effects.', explanation: 'If you need a transformed array, use `map`. Pushing into an outside array from `forEach` is a longer way to write the same thing.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-find-vs-filter', front: 'How do `find` and `filter` differ in what they return?', back: '`find` returns the **first matching element**, or `undefined` if none match. `filter` returns a **new array** of every match, which may be empty.', explanation: 'Use `find` for "the record with this id" and `filter` for "all records that match".', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-some-every-empty', front: 'What do `[].some(fn)` and `[].every(fn)` return?', back: '`[].some(fn)` is `false` (no element passed). `[].every(fn)` is `true` (no element failed). This is called vacuous truth.', explanation: '"Are all tasks complete?" is true for an empty list, which may or may not be what your UI should show.' }),
  flashcard({ slug: 'card-reduce-seed', front: 'Why should you usually pass a seed (initial value) to `reduce`?', back: 'Without a seed, `reduce` on an empty array throws a `TypeError`, and the first element becomes the accumulator. A seed such as `0` or `{}` handles empty input and fixes the accumulator type.', explanation: 'Seeding with `{}` is how you reduce into an object; without it, the accumulator would start as a record.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-default-sort', front: 'What does `[10, 9, 1].sort()` return?', back: '`[1, 10, 9]`. Without a comparator, `sort` converts elements to strings and compares them as text. For numbers, use `sort((a, b) => a - b)`.', explanation: 'String comparison puts `"10"` before `"9"` because `"1"` comes before `"9"`.' }),
  flashcard({ slug: 'card-comparator-sign', front: 'What do negative, zero, and positive results from a sort comparator mean?', back: 'Negative: `a` goes before `b`. Positive: `a` goes after `b`. Zero: keep their current order. So `(a, b) => a - b` is ascending and `(a, b) => b - a` is descending.', explanation: 'Only the sign matters, which is why subtracting numbers works as a comparator.' }),
  flashcard({ slug: 'card-sort-copy', front: 'How do you sort without changing the original array?', back: 'Copy first, then sort: `[...arr].sort(cmp)`. Newer runtimes also have `arr.toSorted(cmp)`, which returns a sorted copy.', explanation: '`sort` mutates and returns the same array, so `const sorted = arr.sort()` changes `arr` too.', skills: ['immutability'] }),
  flashcard({ slug: 'card-set-dedupe', front: 'What is the shortest way to remove duplicate primitives from an array?', back: '`[...new Set(arr)]`. A `Set` keeps one copy of each value in first-seen order, and spreading it gives back an array.', explanation: 'Sets compare by identity, so this works for numbers and strings but not for two different objects with the same contents.' }),
  flashcard({ slug: 'card-flat-flatmap', front: 'What do `flat()` and `flatMap(fn)` do?', back: '`flat()` removes one level of nesting: `[[1, 2], [3]]` becomes `[1, 2, 3]`. `flatMap(fn)` maps each element to an array and flattens the results one level.', explanation: '`flatMap` is the tool for "one row per item" reshaping, such as turning orders into order lines.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-dot-vs-bracket', front: 'When must you use bracket notation `obj[key]` instead of dot notation?', back: 'When the key is stored in a variable (`obj[key]`), or when it is not a valid identifier (`obj["first-name"]`). `obj.key` always means the literal property named "key".', explanation: 'Writing `obj.key` when you meant the variable `key` is one of the most common object bugs.' }),
  flashcard({ slug: 'card-in-vs-hasown', front: 'How does `key in obj` differ from `Object.hasOwn(obj, key)`?', back: '`in` also finds properties inherited through the prototype chain, so `"toString" in {}` is `true`. `Object.hasOwn` only checks the object\'s own properties.', explanation: 'For data objects and lookup tables, own properties are what you care about, so `Object.hasOwn` is the safer check.' }),
  flashcard({ slug: 'card-entries-fromentries', front: 'What do `Object.entries` and `Object.fromEntries` do together?', back: '`Object.entries(obj)` gives an array of `[key, value]` pairs. `Object.fromEntries(pairs)` builds an object back from pairs. In between you can `map` or `filter` the pairs.', explanation: 'This round trip lets you use array methods on objects, for example to keep only positive values.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-destructure-default', front: 'In `const { role = "viewer" } = user;`, when does the default apply?', back: 'Only when `user.role` is `undefined` (missing). If `role` is `null` or `""`, the variable gets that value instead.', explanation: 'Destructuring defaults follow the same rule as parameter defaults: they react to `undefined` only.' }),
  flashcard({ slug: 'card-spread-shallow', front: 'Is `{ ...obj }` a deep copy?', back: 'No. Spread makes a **shallow** copy: top-level properties are copied, but nested objects and arrays are still shared with the original.', explanation: 'Changing `copy.address.city` also changes `obj.address.city`, which is why nested updates need a spread at every level.', skills: ['immutability'] }),
  flashcard({ slug: 'card-spread-order', front: 'In `{ ...defaults, ...overrides }`, which value wins when both have the same key?', back: 'The one spread **later**: `overrides`. Properties are written left to right, and later writes replace earlier ones.', explanation: 'Put defaults first and user choices last; reversing the order silently ignores the user.' }),
  flashcard({ slug: 'card-json-lossy', front: 'Which values do not survive `JSON.stringify` unchanged?', back: 'Properties set to `undefined` or functions are dropped, `NaN` and `Infinity` become `null`, and `Date` objects become strings.', explanation: 'JSON only knows strings, numbers, booleans, null, arrays, and plain objects, so everything else is converted or lost.' }),
  flashcard({ slug: 'card-json-parse-throws', front: 'What happens when `JSON.parse` receives invalid text?', back: 'It throws a `SyntaxError`. Wrap it in `try/catch` and return a fallback when the text comes from storage, a network, or a user.', explanation: 'Stored or received JSON can be truncated or corrupted, so parsing is a point where your code must expect failure.', skills: ['error-handling'] }),
  flashcard({ slug: 'card-index-by-id', front: 'Why build an object indexed by id instead of calling `find` inside a loop?', back: 'Calling `find` for each of n items scans the list every time, about n × m steps. Building `{ [id]: record }` once makes each lookup a single step.', explanation: 'Lookup tables are how joins, batch gets, and denormalization stay fast as data grows.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-immutable-why', front: 'Why do UI frameworks such as React want updates that create new objects instead of mutating?', back: 'They detect changes by comparing references. If you mutate an object in place, the reference stays the same, so the change can be missed and the screen does not update.', explanation: 'A new object for every changed level makes "did anything change?" a cheap `===` check.', skills: ['immutability'] }),
  flashcard({ slug: 'card-optional-chaining', front: 'What does `user?.address?.city` do when `address` is missing?', back: 'It returns `undefined` instead of throwing. Combine it with `??` for a default: `user?.address?.city ?? "unknown"`.', explanation: 'Optional chaining stops at the first `null` or `undefined` in the chain, which makes reading uncertain API data safe.' }),
  flashcard({ slug: 'card-keyset-pagination', front: 'Why is keyset (cursor) pagination more stable than offset pagination when new rows arrive?', back: 'Offset pagination counts positions, so an insert shifts every later row and you see duplicates or skip items. Keyset pagination asks for "rows after the last id I saw", which does not move when rows are added.', explanation: 'This is the systems-view reason feeds and APIs use cursors instead of page numbers.', skills: ['pagination'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
It isolates **program structure**: what must exist before it is used, which call comes first in a chain, and what gets returned. You don't have to recall method names from scratch.

Some problems include **distractors**: plausible lines that do not belong. In this course the distractor is often the mutating version of a line, so read each one asking "does this change the input?"

### Worked example

Goal: return a sorted copy of products by price. Scrambled:

\`\`\`js
  return copy;
function sortByPrice(products) {
  copy.sort((a, b) => a.price - b.price);
}
  const copy = [...products];
\`\`\`

Reasoning: the signature comes first and the closing brace last. \`copy\` must exist before \`copy.sort\` uses it, so the spread line comes next. Sorting happens before returning. If a distractor such as \`products.sort(...)\` were offered, you would leave it out because it mutates the caller's array.

### Common mistakes

- Reversing a method chain. \`filter\` then \`map\` and \`map\` then \`filter\` often give different results.
- Using a variable before the line that creates it.
- Picking the shorter line when it is the mutating one.
`, [
  parsonsEx({
    slug: 'parsons-rotate-left', title: 'Rotate left without mutating', difficulty: 1,
    prompt: 'Arrange the lines into `rotateLeft(arr)`, which returns a NEW array with the first element moved to the end. `[1, 2, 3]` becomes `[2, 3, 1]` and `[]` stays `[]`. The input must not change.',
    lines: ['function rotateLeft(arr) {', '  if (arr.length === 0) return [];', '  return [...arr.slice(1), arr[0]];', '}'],
    distractors: ['  arr.push(arr.shift());'],
    hints: ['`shift` and `push` both change the array they are called on.'],
    explanation: '`slice(1)` copies everything after the first element and the spread builds a new array with the first element appended. The guard handles an empty array, where `arr[0]` would add an `undefined`. The distractor mutates the caller\'s array.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-admin-emails', title: 'Filter, then map',
    prompt: 'Arrange the lines into `adminEmails(users)`, which returns the emails of users whose `role` is `"admin"`.',
    lines: ['function adminEmails(users) {', '  return users', '    .filter((u) => u.role === "admin")', '    .map((u) => u.email);', '}'],
    distractors: ['    .map((u) => u.role === "admin")'],
    hints: ['After mapping to emails, is the role still available?'],
    explanation: '`filter` must run first, while each element is still a whole user with a `role`. Then `map` reduces each admin to an email. The distractor would turn users into booleans instead of choosing which ones to keep.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-find-by-id', title: 'Find one record', difficulty: 1,
    prompt: 'Arrange the lines into `findById(items, id)`, which returns the matching record, or `null` when none matches.',
    lines: ['function findById(items, id) {', '  const found = items.find((item) => item.id === id);', '  return found ?? null;', '}'],
    distractors: ['  const found = items.filter((item) => item.id === id);'],
    hints: ['One method returns the first match, the other returns an array.'],
    explanation: '`find` returns the first matching element or `undefined`, and `?? null` converts the missing case to `null`. `filter` returns an array, which is never `null` or `undefined`, so the fallback would never apply.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-cart-total', title: 'Reduce a cart total',
    prompt: 'Arrange the lines into `cartTotal(lines)`, which sums `price * qty` over line items `{ price, qty }` and returns 0 for an empty cart.',
    lines: ['function cartTotal(lines) {', '  return lines.reduce(', '    (sum, line) => sum + line.price * line.qty,', '    0', '  );', '}'],
    distractors: ['    (line, sum) => sum + line.price * line.qty,'],
    hints: ['Which callback argument is the accumulator?', 'The seed comes after the callback.'],
    explanation: 'The reducer receives the accumulator first and the current element second. The seed `0` makes the empty cart return 0 instead of throwing. The distractor swaps the parameter names, so it would treat the running total as a line item.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-sort-copy', title: 'Sort a copy',
    prompt: 'Arrange the lines into `sortByPrice(products)`, which returns a NEW array sorted by `price` ascending without changing the input.',
    lines: ['function sortByPrice(products) {', '  const copy = [...products];', '  copy.sort((a, b) => a.price - b.price);', '  return copy;', '}'],
    distractors: ['  products.sort((a, b) => a.price - b.price);'],
    hints: ['`sort` changes the array it is called on.'],
    explanation: 'Spreading into `copy` first means the in-place `sort` only touches the copy. `a.price - b.price` is negative when `a` is cheaper, which puts it first. Sorting `products` directly would reorder the caller\'s array.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-chunk', title: 'Chunk an array',
    prompt: 'Arrange the lines into `chunk(arr, size)`, which splits an array into groups of `size`. `chunk([1, 2, 3, 4, 5], 2)` returns `[[1, 2], [3, 4], [5]]`.',
    lines: ['function chunk(arr, size) {', '  const out = [];', '  for (let i = 0; i < arr.length; i += size) {', '    out.push(arr.slice(i, i + size));', '  }', '  return out;', '}'],
    hints: ['The loop jumps forward by `size` each time.', '`slice` is happy to stop at the end even if `i + size` is past it.'],
    explanation: 'The index advances by `size`, so each pass starts a new group. `slice(i, i + size)` copies one group, and it simply returns fewer elements for the last, shorter group.',
  }),
  parsonsEx({
    slug: 'parsons-unique-words', title: 'Unique words with a Set', difficulty: 1,
    prompt: 'Arrange the lines into `uniqueWords(sentence)`, which lowercases the sentence, splits it on spaces, and returns the distinct words in first-seen order.',
    lines: ['function uniqueWords(sentence) {', '  const words = sentence.toLowerCase().split(" ");', '  return [...new Set(words)];', '}'],
    hints: ['A Set keeps one copy of each value.'],
    explanation: 'Lowercasing before splitting makes "The" and "the" the same word. A `Set` drops repeats while keeping first-seen order, and spreading it turns it back into an array.',
  }),
  parsonsEx({
    slug: 'parsons-get-or-default', title: 'Own key or fallback',
    prompt: 'Arrange the lines into `getOrDefault(obj, key, fallback)`. Return the stored value when `key` is an own property, even if that value is `0`, `""`, or `null`. Otherwise return `fallback`.',
    lines: ['function getOrDefault(obj, key, fallback) {', '  if (Object.hasOwn(obj, key)) return obj[key];', '  return fallback;', '}'],
    distractors: ['  if (obj[key]) return obj[key];'],
    hints: ['Checking the value tests whether it is truthy, not whether it exists.'],
    explanation: '`Object.hasOwn` asks whether the key exists, so stored falsy values such as `0` are returned. The distractor tests truthiness and would replace `0`, `""`, and `null` with the fallback.',
  }),
  parsonsEx({
    slug: 'parsons-positive-entries', title: 'Filter an object',
    prompt: 'Arrange the lines into `positiveEntries(obj)`, which returns a NEW object keeping only entries whose value is greater than 0.',
    lines: ['function positiveEntries(obj) {', '  const kept = Object.entries(obj).filter(([, v]) => v > 0);', '  return Object.fromEntries(kept);', '}'],
    hints: ['Objects have no `filter` method. Convert to pairs first.'],
    explanation: '`Object.entries` turns the object into `[key, value]` pairs so you can use `filter`. The callback destructures each pair and skips the key with a leading comma. `Object.fromEntries` turns the kept pairs back into an object.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-public-user', title: 'Remove a field with rest',
    prompt: 'Arrange the lines into `publicUser(user)`, which returns a NEW object with every field except `password`.',
    lines: ['function publicUser(user) {', '  const { password, ...rest } = user;', '  return rest;', '}'],
    distractors: ['  delete user.password;'],
    hints: ['A rest pattern collects every property you did not name.'],
    explanation: 'Destructuring pulls `password` into its own variable and gathers everything else into `rest`, a new object. The `delete` distractor would remove the password from the caller\'s object, which is a mutation.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-safe-parse', title: 'Safe JSON parse',
    prompt: 'Arrange the lines into `safeParse(text, fallback)`, which returns the parsed value, or `fallback` when the text is not valid JSON.',
    lines: ['function safeParse(text, fallback) {', '  try {', '    return JSON.parse(text);', '  } catch {', '    return fallback;', '  }', '}'],
    hints: ['`JSON.parse` throws on bad input. Which block catches it?'],
    explanation: 'The risky `JSON.parse` call goes inside `try`. If it throws, control jumps to `catch`, which returns the fallback. The optional catch binding (`catch {`) is fine because the error object is not used.',
    skills: ['error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-group-by', title: 'Group records by a key',
    prompt: 'Arrange the lines into `groupBy(records, key)`, which returns an object mapping each value of `record[key]` to an array of the records that have it.',
    lines: ['function groupBy(records, key) {', '  const groups = {};', '  for (const record of records) {', '    const k = record[key];', '    if (!groups[k]) groups[k] = [];', '    groups[k].push(record);', '  }', '  return groups;', '}'],
    distractors: ['    groups[k] = [record];'],
    hints: ['Create the array only the first time a key is seen.', 'Push after you know the array exists.'],
    explanation: 'The `if` creates an empty array the first time a key appears, and `push` adds the record every time. The distractor would replace the group with a one-element array on each record, so only the last record per key would survive.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-toggle-todo', title: 'Toggle one todo immutably',
    prompt: 'Arrange the lines into `toggleTodo(todos, id)`, which returns a NEW array where the todo with the matching `id` has `done` flipped. Every other todo keeps its identity.',
    lines: ['function toggleTodo(todos, id) {', '  return todos.map((todo) =>', '    todo.id === id', '      ? { ...todo, done: !todo.done }', '      : todo', '  );', '}'],
    hints: ['A ternary inside `map` decides, for each todo, whether to copy it or keep it.'],
    explanation: '`map` builds a new array. The matching todo is replaced by a copy with `done` flipped, and every other todo is returned as-is, so unchanged items keep their identity. That is exactly what React-style change detection wants.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-set-city', title: 'Update a nested field',
    prompt: 'Arrange the lines into `setCity(user, city)`, which returns a NEW user whose `address.city` is replaced. Other user fields and other address fields must be kept.',
    lines: ['function setCity(user, city) {', '  return {', '    ...user,', '    address: { ...user.address, city },', '  };', '}'],
    distractors: ['    address: { city },'],
    hints: ['Later properties win over earlier ones in an object literal.', 'The nested object needs its own spread.'],
    explanation: 'Spreading `user` first copies every top-level field, then the new `address` replaces the old one. Inside it, spreading `user.address` keeps fields such as `street`. The distractor would drop every address field except `city`.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-attach-authors', title: 'Join with a lookup table',
    prompt: 'Arrange the lines into `attachAuthors(posts, users)`, which returns `{ title, authorName }` for each post, using a lookup table instead of searching `users` for every post.',
    lines: ['function attachAuthors(posts, users) {', '  const nameById = {};', '  for (const u of users) nameById[u.id] = u.name;', '  return posts.map((p) => ({ title: p.title, authorName: nameById[p.authorId] }));', '}'],
    hints: ['Build the lookup before you use it.'],
    explanation: 'The lookup table is built in one pass over `users`, then each post finds its author in a single step. This is a hash join: about n + m steps instead of n × m for a `find` inside `map`.',
    skills: ['data-transformation'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents. In this course that decision is usually "which method?" or "which syntax builds a new value?"

Type exactly what belongs in each blank. Extra spaces don't matter, and code blanks are case-sensitive.

### Worked example

\`\`\`js
const inStock = products.___((p) => p.stock > 0);
\`\`\`

Ask what the result should be. The variable name says "the products that are in stock", which is a list of whole products, possibly several. That rules out \`find\` (only the first match) and \`map\` (it would produce booleans, not products). It is \`filter\`.

A second example: \`const total = prices.reduce((sum, p) => sum + p, ___);\`. The blank is the seed. A sum starts at \`0\`, and the seed also keeps an empty array from throwing.

### Common mistakes

- Choosing a method by its name instead of by what it returns.
- Typing a whole line when the blank is one token.
- Forgetting that JavaScript is case-sensitive: \`object.entries\` is not \`Object.entries\`.
`, [
  fillEx({
    slug: 'fill-push-pop', title: 'Stack operations', difficulty: 1,
    prompt: 'Complete the code so `top` is 2 and `stack` ends as `[1]`.',
    template: 'const stack = [];\nstack.___(1);\nstack.push(2);\nconst top = stack.___();',
    blanks: [['push'], ['pop']],
    hints: ['One method adds to the end; the other removes from the end and returns it.'],
    explanation: '`push` appends to the end and `pop` removes and returns the last element, so the array behaves as a stack. Both mutate the array.',
  }),
  fillEx({
    slug: 'fill-slice', title: 'Copy the first n', difficulty: 1,
    prompt: 'Complete `takeFirst` so it returns a NEW array of the first `n` elements without changing `arr`.',
    template: 'function takeFirst(arr, n) {\n  return arr.___(0, n);\n}',
    blanks: [['slice']],
    hints: ['You want the method that copies, not the one that cuts out.'],
    explanation: '`slice(0, n)` copies indexes 0 up to but not including `n`, and it never mutates. `splice` would remove those elements from the original.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-map', title: 'Names from users', difficulty: 1,
    prompt: 'Complete the line so `names` is an array of every user\'s name.',
    template: 'const names = users.___((u) => u.name);',
    blanks: [['map']],
    hints: ['One output element for each input element.'],
    explanation: '`map` returns a new array of the same length, holding what the callback returned for each element.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-filter-find', title: 'Many or one',
    prompt: 'Make `active` an array of all active users, and `ada` the single user named "Ada" (or `undefined`).',
    template: 'const active = users.___((u) => u.active);\nconst ada = users.___((u) => u.name === "Ada");',
    blanks: [['filter'], ['find']],
    hints: ['Which method returns an array, and which returns one element?'],
    explanation: '`filter` collects every match into a new array. `find` stops at the first match and returns that element itself, or `undefined`.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-some-every', title: 'Any or all',
    prompt: 'Make `anyLate` true when at least one task is late, and `allDone` true when every task is done.',
    template: 'const anyLate = tasks.___((t) => t.daysLate > 0);\nconst allDone = tasks.___((t) => t.done);',
    blanks: [['some'], ['every']],
    hints: ['"At least one" and "all" each have their own method.'],
    explanation: '`some` returns true as soon as one element passes. `every` returns false as soon as one fails. Both stop early, and both return booleans.',
  }),
  fillEx({
    slug: 'fill-reduce-seed', title: 'Seed a sum', difficulty: 1,
    prompt: 'Complete the reduce so it sums `nums` and returns 0 for an empty array.',
    template: 'const total = nums.reduce((sum, n) => sum + n, ___);',
    blanks: [['0']],
    hints: ['What should the total be before any numbers are added?'],
    explanation: 'The seed is the starting accumulator. Starting a sum at 0 gives the right answer for an empty array, where an unseeded `reduce` would throw.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-tally', title: 'Reduce into an object',
    prompt: 'Complete `tally` so `tally(["a", "b", "a"])` returns `{ a: 2, b: 1 }`.',
    template: 'function tally(votes) {\n  return votes.reduce((acc, v) => {\n    acc[v] = (acc[v] ___ 0) + 1;\n    return acc;\n  }, ___);\n}',
    blanks: [['??', '||'], ['{}']],
    hints: ['A first vote finds `acc[v]` missing. What should it count from?', 'The accumulator is an object, so the seed must be one too.'],
    explanation: 'The first time a vote appears, `acc[v]` is `undefined`, so the fallback treats it as 0. The seed `{}` makes the accumulator an empty object that collects the counts.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-comparator', title: 'Descending scores',
    prompt: 'Complete the comparator so `desc` holds the scores from highest to lowest.',
    template: 'const desc = [...scores].sort((a, b) => ___);',
    blanks: [['b - a', 'b-a']],
    hints: ['A negative result puts `a` first. When should `a` come first?'],
    explanation: '`b - a` is negative when `a` is larger, so larger numbers move to the front. The spread makes a copy, so `scores` itself is not reordered.',
  }),
  fillEx({
    slug: 'fill-set', title: 'Distinct values', difficulty: 1,
    prompt: 'Complete the line so `unique` holds each number once, in first-seen order.',
    template: 'const unique = [...new ___(nums)];',
    blanks: [['Set']],
    hints: ['Which built-in collection never holds the same value twice?'],
    explanation: 'A `Set` keeps one copy of each value in insertion order. Spreading it into brackets turns it back into an array.',
  }),
  fillEx({
    slug: 'fill-flatmap', title: 'One row per item',
    prompt: 'Each order has an `items` array. Complete the line so `allItems` is one flat array of every item from every order.',
    template: 'const allItems = orders.___((o) => o.items);',
    blanks: [['flatMap']],
    hints: ['`map` would give an array of arrays. Which method also flattens one level?'],
    explanation: '`flatMap` maps each order to its `items` array and flattens the results one level, giving a single list.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-bracket', title: 'Key in a variable',
    prompt: 'Complete `getProp` so `getProp({ name: "Ada" }, "name")` returns `"Ada"`.',
    template: 'function getProp(obj, key) {\n  return obj___;\n}',
    blanks: [['[key]']],
    hints: ['Dot notation always uses the literal name you type.'],
    explanation: 'Bracket notation evaluates the expression inside the brackets, so `obj[key]` reads the property whose name is stored in `key`. `obj.key` would look for a property literally named "key".',
  }),
  fillEx({
    slug: 'fill-entries', title: 'Loop over an object',
    prompt: 'Complete the loop so it prints each `key: value` line from `prices`.',
    template: 'for (const [key, value] of Object.___(prices)) {\n  console.log(key + ": " + value);\n}',
    blanks: [['entries']],
    hints: ['You need both the key and the value on each pass.'],
    explanation: '`Object.entries` returns `[key, value]` pairs, and the loop destructures each pair into two variables.',
  }),
  fillEx({
    slug: 'fill-merge-order', title: 'Defaults and overrides',
    prompt: 'Complete the merge so values from `overrides` win over `defaults`.',
    template: 'const settings = { ...___, ...___ };',
    blanks: [['defaults'], ['overrides']],
    hints: ['When two spreads share a key, the later one wins.'],
    explanation: 'Spread writes properties left to right. Putting `defaults` first and `overrides` second lets every override replace the matching default.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-destructuring', title: 'Rest and swap',
    prompt: 'Make `rest` hold every element of `items` after the first, then swap the values of `a` and `b` in one line.',
    template: 'const [first, ___rest] = items;\nlet a = 1;\nlet b = 2;\n[a, b] = [___, ___];',
    blanks: [['...'], ['b'], ['a']],
    hints: ['A rest element starts with three dots.', 'The right side is built before anything is assigned.'],
    explanation: '`...rest` collects the remaining elements into a new array. In the swap, the right-hand array `[b, a]` is built from the old values first, then destructured back into `a` and `b`.',
  }),
  fillEx({
    slug: 'fill-json', title: 'JSON round trip', difficulty: 1,
    prompt: 'Turn `data` into pretty-printed JSON text with 2-space indents, then turn the text back into a value.',
    template: 'const text = JSON.___(data, null, 2);\nconst back = JSON.___(text);',
    blanks: [['stringify'], ['parse']],
    hints: ['One direction makes text; the other reads it.'],
    explanation: '`JSON.stringify` serializes a value to a string, and its third argument sets the indent. `JSON.parse` reads the string back into arrays and objects.',
  }),
  fillEx({
    slug: 'fill-optional-chain', title: 'Read nested data safely',
    prompt: 'Complete the line so `city` is the user\'s city, or `"unknown"` when `user.address` is missing, without throwing.',
    template: 'const city = user___address___city ___ "unknown";',
    blanks: [['?.'], ['?.'], ['??']],
    hints: ['One operator stops a property chain at null or undefined; another supplies a default.'],
    explanation: '`?.` returns `undefined` instead of throwing when the value before it is null or undefined. `??` then replaces that `undefined` with the default.',
  }),
  fillEx({
    slug: 'fill-vocab-mutation', title: 'Mutation vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A method like sort that changes the original array is said to ___ it. A spread copy that still shares its nested objects with the original is a ___ copy. Updating data by building new objects instead of changing old ones is called ___ updating.',
    blanks: [['mutate'], ['shallow'], ['immutable']],
    hints: ['These words come from the destructuring and immutability lessons.'],
    explanation: 'Mutating changes data in place. Spread produces a shallow copy, one level deep. Immutable updates create new objects for every changed level so old references stay valid.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-vocab-iteration', title: 'Iteration vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'The function you pass to map or filter is called a ___. The running value that reduce carries from one step to the next is the ___. The starting value passed as the second argument to reduce is often called the ___.',
    blanks: [['callback'], ['accumulator'], ['seed', 'initial', 'initializer']],
    hints: ['Think about the parts of a reduce call.'],
    explanation: 'Array methods call your callback once per element. `reduce` threads an accumulator through those calls, starting from the seed (initial value).',
  }),
  fillEx({
    slug: 'fill-vocab-shaping', title: 'Data shaping vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word or short phrase.',
    template: 'An object that maps each id to its record is called a lookup table or an ___. Turning an array of records into an object of arrays keyed by category is called ___. Copying an author\'s name into each post so readers need no second lookup is called ___.',
    blanks: [['index'], ['grouping', 'group by', 'groupby'], ['denormalization', 'denormalizing', 'denormalisation', 'denormalising']],
    hints: ['These terms come from the data shaping module and its systems view.'],
    explanation: 'An index trades memory for one-step lookups. Grouping collects records under a shared key. Denormalization copies data where it is read so the read needs no join.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-vocab-json', title: 'JSON vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'JSON.stringify turns a value into a ___. JSON.parse throws a ___ when its input is not valid JSON. Converting data into text for storage or sending is called ___.',
    blanks: [['string'], ['SyntaxError', 'syntax error'], ['serialization', 'serializing', 'serialisation', 'serialising']],
    hints: ['These words come from the JSON lesson.'],
    explanation: 'JSON is text, so stringify produces a string. Invalid text makes `JSON.parse` throw a `SyntaxError`, which is why stored JSON is parsed inside `try/catch`. Serialization is the general name for turning data into a storable format.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input and the wrong result it produced. Read the code, trace the example in your head, and click the line that causes the bug.

Bugs in collection code tend to fall into a few families: a method that mutates when it should copy, a method that returns the wrong kind of value, a missing seed or \`return\`, and a key read with the wrong syntax. Naming the family speeds up the search.

### Worked example

\`\`\`js
function top3(scores) {
  const sorted = scores.sort((a, b) => b - a);
  return sorted.slice(0, 3);
}
\`\`\`

Symptom: \`top3\` returns the right three numbers, but afterward the caller's \`scores\` array is reordered. The return value is correct, so the bug is a side effect. Which line changes \`scores\`? \`slice\` copies, but \`sort\` works in place. The bug is line 2. The fix is \`[...scores].sort(...)\`.

### Common mistakes

- Clicking the line where the wrong value *shows up* instead of where it is *created*.
- Ignoring symptoms about the caller's data. "The original changed too" always points at a mutating call or a shared reference.
- Selecting extra lines. Choose exactly the lines that must change.
`, [
  spotEx({
    slug: 'spot-indexof-truthy', title: 'First tag not found',
    prompt: '`hasTag(["new", "sale"], "new")` returns `false`, while `hasTag(["new", "sale"], "sale")` returns `true`. Click the buggy line.',
    code: code`
      function hasTag(tags, tag) {
        if (tags.indexOf(tag)) return true;
        return false;
      }`,
    bugLines: [2],
    hints: ['What does `indexOf` return for the first element, and is that truthy?'],
    explanation: '`indexOf` returns 0 for the first element, and 0 is falsy. It returns -1 for a missing value, which is truthy. Line 2 should use `tags.includes(tag)` or compare `!== -1`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-copy-reference', title: 'The original lost an item too',
    prompt: '`removeAt(list, 1)` returns the right array, but afterward the caller\'s `list` is also missing that element. Click the buggy line.',
    code: code`
      function removeAt(arr, i) {
        const copy = arr;
        copy.splice(i, 1);
        return copy;
      }`,
    bugLines: [2],
    hints: ['Does assigning an array to a new variable copy it?'],
    explanation: 'Line 2 copies the reference, not the array, so `copy` and `arr` are the same array and `splice` changes both. `const copy = [...arr];` makes a real copy; then the in-place `splice` is safe.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-map-no-return', title: 'A list of undefined',
    prompt: '`withTax([10, 20])` returns `[undefined, undefined]` instead of `[15, 30]`. Click the buggy line.',
    code: code`
      function withTax(prices) {
        return prices.map((p) => {
          p * 1.5;
        });
      }`,
    bugLines: [3],
    hints: ['An arrow function with braces needs something to send a value back.'],
    explanation: 'With a braced body, the arrow only returns what an explicit `return` gives it. Line 3 computes the value and discards it. It should be `return p * 1.5;`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-filter-not-find', title: 'An array instead of a record',
    prompt: '`findById(items, 1)` returns `[{ id: 1, ... }]` instead of the record, and `findById(items, 99)` returns `[]` instead of `null`. Click the buggy line.',
    code: code`
      function findById(items, id) {
        const found = items.filter((item) => item.id === id);
        return found ?? null;
      }`,
    bugLines: [2],
    hints: ['Both symptoms involve arrays. Which method returns an array?'],
    explanation: '`filter` always returns an array, and an empty array is not `null` or `undefined`, so `?? null` never applies. Line 2 should use `find`, which returns the element itself or `undefined`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-reduce-no-seed', title: 'Total is an object',
    prompt: '`cartTotal([{ price: 2, qty: 3 }])` returns `{ price: 2, qty: 3 }` instead of `6`, and `cartTotal([])` throws `TypeError: Reduce of empty array with no initial value`. Click the buggy line.',
    code: code`
      function cartTotal(lines) {
        return lines.reduce((sum, line) => sum + line.price * line.qty);
      }`,
    bugLines: [2],
    hints: ['What is the accumulator on the first step when no seed is given?'],
    explanation: 'Without a seed, the first element becomes the accumulator and the callback starts at the second element. With one line item, the callback never runs and the object comes back. Passing `0` as the second argument fixes both symptoms.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-reduce-no-return', title: 'Accumulator vanishes',
    prompt: '`tallyVotes(["a", "b"])` throws `TypeError: Cannot read properties of undefined (reading \'b\')`. Click the buggy line.',
    code: code`
      function tallyVotes(votes) {
        return votes.reduce((acc, v) => {
          acc[v] = (acc[v] ?? 0) + 1;
          acc;
        }, {});
      }`,
    bugLines: [4],
    hints: ['Whatever the callback returns becomes the next accumulator.'],
    explanation: 'The error appears on line 3 during the second step, but line 4 causes it: it evaluates `acc` without returning it, so the callback returns `undefined` and the next step receives `undefined` as the accumulator. It should be `return acc;`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-default-sort', title: 'Ten before nine', difficulty: 1,
    prompt: '`sortAscending([10, 9, 1])` returns `[1, 10, 9]`. Click the buggy line.',
    code: code`
      function sortAscending(nums) {
        const copy = [...nums];
        return copy.sort();
      }`,
    bugLines: [3],
    hints: ['How does `sort` compare elements when you do not tell it how?'],
    explanation: 'Without a comparator, `sort` compares elements as strings, and `"10"` sorts before `"9"`. Line 3 needs `copy.sort((a, b) => a - b)`. Copying on line 2 is correct.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-sort-mutates', title: 'Leaderboard reshuffles the input',
    prompt: '`top3(scores)` returns the right three numbers, but afterward the caller\'s `scores` array is sorted too. Click the buggy line.',
    code: code`
      function top3(scores) {
        const sorted = scores.sort((a, b) => b - a);
        return sorted.slice(0, 3);
      }`,
    bugLines: [2],
    hints: ['Which of the two methods works in place?'],
    explanation: '`sort` reorders the array it is called on and returns that same array. Line 2 should sort a copy: `[...scores].sort((a, b) => b - a)`. `slice` on line 3 already copies.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-comparator-direction', title: 'Lowest score first',
    prompt: '`ranked(players)` should list names from highest score to lowest, but it lists the lowest scorer first. Click the buggy line.',
    code: code`
      function ranked(players) {
        const copy = [...players];
        copy.sort((a, b) => a.score - b.score);
        return copy.map((p) => p.name);
      }`,
    bugLines: [3],
    hints: ['When `a` has the higher score, should the comparator be negative or positive?'],
    explanation: '`a.score - b.score` is negative when `a` is lower, which puts low scores first. Line 3 should be `b.score - a.score` for highest first.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-dot-key', title: 'A property named "key"',
    prompt: '`incrementField({ likes: 2 }, "likes")` returns `{ likes: 2, key: 1 }` instead of `{ likes: 3 }`. Click the buggy lines.',
    code: code`
      function incrementField(obj, key) {
        const current = obj.key ?? 0;
        obj.key = current + 1;
        return obj;
      }`,
    bugLines: [2, 3],
    hints: ['The result contains a property literally named "key".', 'Both the read and the write use the same wrong syntax.'],
    explanation: '`obj.key` always means the property named "key", not the property named by the variable. Line 2 reads the wrong property (so `current` is 0) and line 3 writes it. Both need `obj[key]`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-truthy-exists', title: 'Zero replaced by default',
    prompt: '`getOrDefault({ qty: 0 }, "qty", 10)` returns `10` instead of `0`. Click the buggy line.',
    code: code`
      function getOrDefault(obj, key, fallback) {
        if (obj[key]) return obj[key];
        return fallback;
      }`,
    bugLines: [2],
    hints: ['Does the condition test whether the key exists, or whether its value is truthy?'],
    explanation: 'Line 2 tests truthiness, and 0 is falsy, so a stored 0 looks missing. `Object.hasOwn(obj, key)` checks existence instead.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-spread-order', title: 'Overrides ignored', difficulty: 1,
    prompt: '`mergeSettings({ theme: "light" }, { theme: "dark" })` returns `{ theme: "light" }`. Click the buggy line.',
    code: code`
      function mergeSettings(defaults, overrides) {
        const merged = { ...overrides, ...defaults };
        return merged;
      }`,
    bugLines: [2],
    hints: ['When two spreads share a key, which one wins?'],
    explanation: 'Later spreads overwrite earlier ones, so line 2 lets the defaults overwrite the user\'s choices. Swap them: `{ ...defaults, ...overrides }`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-shallow-nested', title: 'Old user moved too',
    prompt: '`setCity(user, "Oslo")` returns a user in Oslo, but the original `user.address.city` also changed to "Oslo". Click the buggy line.',
    code: code`
      function setCity(user, city) {
        const copy = { ...user };
        copy.address.city = city;
        return copy;
      }`,
    bugLines: [3],
    hints: ['Spread copies one level. Is `copy.address` a new object?'],
    explanation: 'The spread on line 2 is fine for top-level fields, but `copy.address` is still the same object as `user.address`. Line 3 mutates that shared object. Replace it with `copy.address = { ...user.address, city };`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-json-load', title: 'Cart comes back as text',
    prompt: '`loadCart(saveCart({ items: [1, 2] })).items` is `undefined`. Click the buggy line.',
    code: code`
      function saveCart(cart) {
        const text = JSON.stringify(cart);
        return text;
      }
      function loadCart(text) {
        return text;
      }`,
    bugLines: [6],
    hints: ['What type does `loadCart` return?'],
    explanation: '`saveCart` correctly produces a JSON string, but `loadCart` returns that string unchanged, and strings have no `items` property. Line 6 should be `return JSON.parse(text);`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-group-overwrite', title: 'Groups of one',
    prompt: '`groupBy([{ s: "open", id: 1 }, { s: "open", id: 2 }], "s")` returns `{ open: [{ s: "open", id: 2 }] }`. The first record is lost. Click the buggy line.',
    code: code`
      function groupBy(records, key) {
        const groups = {};
        for (const r of records) {
          groups[r[key]] = [r];
        }
        return groups;
      }`,
    bugLines: [4],
    hints: ['What happens to an existing group when a second record with the same key arrives?'],
    explanation: 'Line 4 replaces the group with a new one-element array every time, so only the last record per key survives. It should create the array only when it is missing (`if (!groups[r[key]]) groups[r[key]] = [];`) and then `push(r)` onto it.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-join-wrong-key', title: 'Every author is undefined',
    prompt: '`attachAuthors(posts, users)` returns posts whose `authorName` is always `undefined`. Posts are `{ title, authorId }` and users are `{ id, name }`. Click the buggy line.',
    code: code`
      function attachAuthors(posts, users) {
        const nameById = {};
        for (const u of users) nameById[u.name] = u.id;
        return posts.map((p) => ({ title: p.title, authorName: nameById[p.authorId] }));
      }`,
    bugLines: [3],
    hints: ['Look at which field is the key and which is the value in the lookup table.'],
    explanation: 'Line 3 builds the table backwards, keyed by name with ids as values, so looking up an id finds nothing. It should be `nameById[u.id] = u.name;`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-paginate', title: 'Page 1 skips ahead',
    prompt: 'With 10 records, `paginate(records, 1, 4)` returns records 5 to 8 instead of 1 to 4, and reports `totalPages: 2` instead of `3`. Pages are 1-based. Click the buggy lines.',
    code: code`
      function paginate(records, page, perPage) {
        const start = page * perPage;
        const items = records.slice(start, start + perPage);
        const totalPages = Math.floor(records.length / perPage);
        return { items, page, totalPages };
      }`,
    bugLines: [2, 4],
    hints: ['Page 1 should start at index 0.', 'A partial last page still counts as a page.'],
    explanation: 'Line 2 treats the page as 0-based; it should be `(page - 1) * perPage`. Line 4 rounds down, dropping the final partial page; it should use `Math.ceil`. Line 3 is correct once `start` is right.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-toggle-mutation', title: 'Toggle that the UI misses',
    prompt: '`toggleTodo(todos, 2)` returns a new array, but the toggled todo is the same object as before (`old[1] === next[1]`), and the caller\'s todo was flipped too. Click the buggy line.',
    code: code`
      function toggleTodo(todos, id) {
        return todos.map((todo) => {
          if (todo.id === id) todo.done = !todo.done;
          return todo;
        });
      }`,
    bugLines: [3],
    hints: ['`map` makes a new array, but are the objects inside it new?'],
    explanation: 'Line 3 flips `done` on the original object, so the change leaks to the caller and the reference stays the same, which reference-based change detection treats as "unchanged". It should return a copy: `if (todo.id === id) return { ...todo, done: !todo.done };`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-missing-optional-chain', title: 'Crash on a user without an address',
    prompt: '`cityOf({ name: "Ada" })` throws `TypeError: Cannot read properties of undefined (reading \'city\')` instead of returning `"unknown"`. Click the buggy line.',
    code: code`
      function cityOf(user) {
        const city = user.address.city;
        return city ?? "unknown";
      }`,
    bugLines: [2],
    hints: ['Which value in the chain is `undefined`?'],
    explanation: '`user.address` is `undefined`, and reading `.city` from it throws before line 3 can supply the default. Line 2 should use optional chaining: `user.address?.city`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-merge-pages', title: 'Duplicates across pages',
    prompt: 'Two API pages are fetched separately and both contain the record with `id: 7`. `mergePages(page1, page2)` should drop the repeat, but the result contains it twice. Click the buggy lines.',
    code: code`
      function mergePages(a, b) {
        const seen = new Set();
        const out = [];
        for (const item of [...a, ...b]) {
          if (seen.has(item)) continue;
          seen.add(item);
          out.push(item);
        }
        return out;
      }`,
    bugLines: [5, 6],
    hints: ['Two separately parsed objects with the same contents are still different objects.', 'What should the Set remember instead of the object?'],
    explanation: 'A `Set` compares objects by reference, and records from two fetches are different objects even with the same id. Lines 5 and 6 should check and store `item.id` instead of `item`.',
    skills: ['debugging', 'idempotency'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a method and what it returns, a goal and the code that achieves it, or an expression and its result. This course has many tools that look alike (\`slice\` and \`splice\`, \`find\` and \`filter\`, \`in\` and \`Object.hasOwn\`). Seeing them side by side is the fastest way to stop mixing them up.

### Worked example

Match each method with what it returns: \`map\`, \`find\`, \`some\`.

- \`some\` is the easiest: it answers a yes-or-no question, so it returns a boolean.
- \`find\` returns one element (or \`undefined\`), not an array.
- That leaves \`map\` with "a new array of the same length".

Start with the pair you are surest of. Each pair you place removes an option and makes the rest easier.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a familiar word instead of the full description. "New array" fits several methods; "same length" fits only one.
- Forgetting the mutation question. Many right-hand options differ only in whether they change the original.
`, [
  matchEx({
    slug: 'match-mutation', title: 'Mutates or copies?',
    prompt: 'Match each array method with what it does.',
    pairs: [['`push`', 'Adds to the end in place'], ['`slice`', 'Copies a section, original untouched'], ['`splice`', 'Removes or inserts in place'], ['`concat`', 'Returns a new joined array'], ['`reverse`', 'Reverses the original in place'], ['`shift`', 'Removes the first element in place']],
    hints: ['Only two of these leave the original array alone.'],
    explanation: '`slice` and `concat` return new arrays. `push`, `splice`, `reverse`, and `shift` all change the array they are called on, so use them only on arrays you own or on a copy.',
    skills: ['immutability'],
  }),
  matchEx({
    slug: 'match-method-returns', title: 'What each method returns',
    prompt: 'Match each method with its return value.',
    pairs: [['`map`', 'A new array of the same length'], ['`filter`', 'A new array that may be shorter'], ['`find`', 'The first match, or undefined'], ['`some`', 'true if any element passes'], ['`reduce`', 'One accumulated value'], ['`forEach`', 'Always undefined']],
    hints: ['Start with the method that returns nothing useful.'],
    explanation: 'Choosing a method by its return value prevents most iteration bugs: `map` transforms, `filter` selects, `find` locates one element, `some` answers a question, `reduce` combines, and `forEach` only runs side effects.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-array-results', title: 'Array expressions', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [['`[1, 2, 3].slice(1)`', '[2, 3]'], ['`[1, 2, 3].indexOf(5)`', '-1'], ['`[1, 2, 3].at(-1)`', '3'], ['`[[1], [2, 3]].flat()`', '[1, 2, 3]'], ['`[1, 2, 2].includes(2)`', 'true'], ['`[].some((x) => x > 0)`', 'false']],
    hints: ['`slice` with one argument copies from that index to the end.', 'An empty array has no element that could pass.'],
    explanation: '`slice(1)` drops the first element, `indexOf` uses -1 for "not found", `at(-1)` counts from the end, and `flat` removes one level of nesting. `some` on an empty array is false because nothing passed.',
  }),
  matchEx({
    slug: 'match-comparators', title: 'Pick the comparator',
    prompt: 'Match each sort goal with its comparator.',
    pairs: [['Numbers, smallest first', '(a, b) => a - b'], ['Numbers, largest first', '(a, b) => b - a'], ['Names, A to Z', '(a, b) => a.localeCompare(b)'], ['Names, Z to A', '(a, b) => b.localeCompare(a)'], ['Products, cheapest first', '(a, b) => a.price - b.price']],
    hints: ['Swapping `a` and `b` reverses the order.'],
    explanation: 'A comparator returns a negative number when `a` should come first. Subtraction does that for numbers and `localeCompare` does it for strings; swapping the operands flips the direction.',
  }),
  matchEx({
    slug: 'match-object-tools', title: 'Object tools',
    prompt: 'Match each expression with what it gives you.',
    pairs: [['`Object.keys(o)`', 'Array of own property names'], ['`Object.values(o)`', 'Array of own property values'], ['`Object.entries(o)`', 'Array of [key, value] pairs'], ['`Object.fromEntries(pairs)`', 'An object built from pairs'], ['`Object.hasOwn(o, k)`', 'Whether k is an own property'], ['`delete o.k`', 'Removes a property in place']],
    explanation: '`keys`, `values`, and `entries` turn an object into arrays so you can use array methods. `fromEntries` goes back the other way. `hasOwn` checks existence, and `delete` mutates.',
  }),
  matchEx({
    slug: 'match-destructuring', title: 'Destructuring patterns',
    prompt: 'Match each line with what it does.',
    pairs: [['`const [first] = arr;`', 'Takes the first element of an array'], ['`const { name } = user;`', 'Reads user.name into a variable'], ['`const { role = "viewer" } = user;`', 'Uses a default when role is undefined'], ['`const { password, ...rest } = user;`', 'Collects every field except password'], ['`[a, b] = [b, a];`', 'Swaps two variables'], ['`const { name: label } = user;`', 'Reads name into a variable called label']],
    hints: ['A colon inside object destructuring renames; an equals sign sets a default.'],
    explanation: 'Array patterns match by position and object patterns match by name. `= value` supplies a default for `undefined`, `: newName` renames, and `...rest` gathers whatever was not named.',
  }),
  matchEx({
    slug: 'match-spread-uses', title: 'Uses of spread',
    prompt: 'Match each expression with what it produces.',
    pairs: [['`[...arr]`', 'A shallow copy of an array'], ['`[...a, ...b]`', 'A new array joining both'], ['`{ ...todo, done: true }`', 'A copy with one field replaced'], ['`Math.max(...nums)`', 'Elements passed as separate arguments'], ['`{ ...defaults, ...overrides }`', 'A merge where later keys win']],
    explanation: 'Spread expands an array or object in place. Inside brackets or braces it builds new values; inside a call it turns an array into separate arguments. Every copy it makes is shallow.',
    skills: ['immutability'],
  }),
  matchEx({
    slug: 'match-json-results', title: 'JSON surprises', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [['`JSON.stringify({ a: undefined })`', '{}'], ['`JSON.stringify([undefined])`', '[null]'], ['`JSON.stringify({ n: NaN })`', '{"n":null}'], ['`JSON.stringify("hi")`', 'the text "hi" including the quotes'], ['`JSON.parse("[1,2]")`', 'an array holding 1 and 2'], ['`JSON.parse("{bad")`', 'throws a SyntaxError']],
    hints: ['Undefined properties are dropped, but array slots cannot be dropped.'],
    explanation: 'JSON has no `undefined`: object properties holding it are left out, and array slots become `null` so positions stay the same. `NaN` also becomes `null`. Strings are serialized with their quotes, and invalid text makes `parse` throw.',
  }),
  matchEx({
    slug: 'match-shaping-patterns', title: 'Data shaping patterns',
    prompt: 'Match each task with the pattern that solves it.',
    pairs: [['Look up users by id many times', 'Index by id into a lookup object'], ['Count orders per status', 'Tally into an object of counts'], ['Turn orders into one row per item', 'flatMap over each order\'s items'], ['Show author names next to posts', 'Join posts to users through a lookup'], ['Split products into in stock and sold out', 'Partition into two arrays'], ['Drop records with a repeated id', 'Track seen ids in a Set']],
    explanation: 'Most CRUD reshaping is one of a few patterns. Indexing and joining make lookups cheap, tallying and partitioning summarize, `flatMap` expands nested data, and a Set of seen ids removes duplicates.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-immutable-updates', title: 'Immutable update recipes',
    prompt: 'Match each update with the expression that does it without mutation.',
    pairs: [['Append an item', '[...arr, item]'], ['Remove the item with an id', 'arr.filter((x) => x.id !== id)'], ['Replace the item with an id', 'arr.map((x) => (x.id === id ? next : x))'], ['Set one field', '{ ...obj, field: value }'], ['Remove one field', 'const { field, ...rest } = obj']],
    hints: ['Removing uses `filter`; replacing uses `map`.'],
    explanation: 'Each recipe builds a new array or object and leaves the original alone. `filter` drops one item, `map` swaps one item while keeping the rest, and spread or rest destructuring add or remove fields.',
    skills: ['immutability'],
  }),
  matchEx({
    slug: 'match-safe-access', title: 'Safe access results', difficulty: 2,
    prompt: 'Given `const user = { name: "Ada", tags: [] }`, match each expression with its result.',
    pairs: [['`user.address?.city`', 'undefined'], ['`user.address.city`', 'throws a TypeError'], ['`user.address?.city ?? "n/a"`', '"n/a"'], ['`user.tags.length || "empty"`', '"empty"'], ['`user?.name`', '"Ada"']],
    hints: ['`?.` stops at a missing value; plain `.` does not.'],
    explanation: '`user.address` is undefined. Optional chaining turns the read into `undefined`, while plain dot access throws. `??` then supplies a default. `tags.length` is 0, which is falsy, so `||` falls back.',
  }),
  matchEx({
    slug: 'match-systems-terms', title: 'Systems view vocabulary',
    prompt: 'Match each term from the systems view lesson with its meaning.',
    pairs: [['Primary index', 'One unique key maps to exactly one record'], ['Secondary index', 'A field value maps to a list of ids'], ['Denormalization', 'Copy data to where it is read'], ['Hash join', 'Build a lookup on one side, probe it with the other'], ['Keyset pagination', 'The next page starts after the last key seen'], ['Materialized count', 'A total kept up to date on every write']],
    explanation: 'Databases use the same patterns you wrote with plain objects: lookup tables become indexes, joins probe a hash table, and stored totals avoid recounting. Keyset pagination stays stable when rows are inserted.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem. It works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

Here is the kind of reasoning these examples model. Goal: count how many tasks are done.

\`\`\`js
const doneCount = tasks.filter((t) => t.done).length;
\`\`\`

1. What do you need at the end? A number, not a list.
2. Which tool selects the done tasks? \`filter\` returns them as an array.
3. How do you get a number from that array? Read its \`length\`.

A checkpoint here might ask "what does \`filter\` return for an empty list?" Answer it before moving on: an empty array, whose length is 0, so the code still works.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Reading the final code first. The steps exist to show *why* each line is there.
`, [
  stepsEx({
    slug: 'worked-remove-at', title: 'Removing an element without mutating',
    prompt: 'Goal: `removeAt(arr, i)` returns a NEW array without the element at index `i`. The caller\'s array must not change.',
    steps: [
      { text: 'The method that removes by index is `splice(i, 1)`. Try `return arr.splice(i, 1);`.',
        question: 'What does `["a", "b", "c"].splice(1, 1)` return?', options: ['`["a", "c"]`', '`["b"]` (the removed elements)', '`undefined`'], answer: 1 },
      { text: '`splice` returns the removed elements, not the remaining array, and it also mutates `arr`. Two problems at once. Instead, build the result from two copies made with `slice`.',
        question: 'Which two slices surround index `i`?', options: ['`arr.slice(0, i)` and `arr.slice(i + 1)`', '`arr.slice(0, i - 1)` and `arr.slice(i)`'], answer: 0 },
      { text: '`slice(0, i)` copies everything before `i` (the end index is exclusive), and `slice(i + 1)` copies everything after it. Spread both into a new array.',
        question: 'Does any line of this approach change `arr`?', options: ['Yes, `slice` mutates', 'No, `slice` and spread only copy'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction removeAt(arr, i) {\n  return [...arr.slice(0, i), ...arr.slice(i + 1)];\n}\n```\n\n`arr.filter((_, index) => index !== i)` is an equally good alternative.' },
    ],
    hints: ['Check both what `splice` returns and what it does to the array.'],
    explanation: '`splice` is wrong twice here: it returns the removed items and it mutates the input. Two `slice` calls around the index copy the parts you want, and spreading them builds the new array.',
    skills: ['immutability'],
  }),
  stepsEx({
    slug: 'worked-in-stock-names', title: 'Chaining filter, sort, and map',
    prompt: 'Goal: `cheapInStock(products)` returns the names of products with `stock > 0`, ordered from cheapest to most expensive. Products look like `{ name, price, stock }`.',
    steps: [
      { text: 'Break the goal into three operations: keep in-stock products, order them by price, and turn each into its name.',
        question: 'If you `map` to names first, can you still sort by price afterward?', options: ['Yes', 'No, the price is gone once each product becomes a string'], answer: 1 },
      { text: 'So the order is filter, then sort, then map. `products.filter((p) => p.stock > 0)` returns a new array.',
        question: 'Is it safe to call `.sort()` directly on the result of `filter`?', options: ['Yes, `filter` already made a new array, so the caller\'s array is untouched', 'No, it would reorder the caller\'s `products`'], answer: 0 },
      { text: '`filter` returned a fresh array that nobody else holds, so sorting it in place is fine. Sort with `(a, b) => a.price - b.price`, then map to names.',
        question: 'What should `cheapInStock([])` return?', options: ['`[]`', '`undefined`', 'An error'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction cheapInStock(products) {\n  return products\n    .filter((p) => p.stock > 0)\n    .sort((a, b) => a.price - b.price)\n    .map((p) => p.name);\n}\n```\n\nEach method returns an array, so the chain works on an empty list too.' },
    ],
    hints: ['Keep the fields you still need until the last step.'],
    explanation: 'Order the chain so each step still has the data it needs: filter and sort on whole products, then map to names last. Sorting after `filter` is safe because `filter` already returned a new array.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-tally-votes', title: 'Reducing into a tally',
    prompt: 'Goal: `tallyVotes(["a", "b", "a"])` returns `{ a: 2, b: 1 }`.',
    steps: [
      { text: 'The result is one value built from many elements, so this is a `reduce`. The accumulator will be the tally object.',
        question: 'What should the seed be?', options: ['`0`', '`{}`', '`[]`'], answer: 1 },
      { text: 'The seed is an empty object `{}`, which becomes the first accumulator. For each vote `v`, add 1 to `acc[v]`.',
        question: 'On the first `"a"`, what is `acc.a + 1`?', options: ['`1`', '`NaN`, because `acc.a` is undefined'], answer: 1 },
      { text: '`undefined + 1` is `NaN`, so a missing count must be treated as 0: `acc[v] = (acc[v] ?? 0) + 1;`.',
        question: 'What must the callback return?', options: ['`acc`, so the next step receives the tally', '`acc[v]`, the new count'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction tallyVotes(votes) {\n  return votes.reduce((acc, v) => {\n    acc[v] = (acc[v] ?? 0) + 1;\n    return acc;\n  }, {});\n}\n```\n\nMutating `acc` here is fine because the object was created by the seed and belongs to this function alone.' },
    ],
    hints: ['Whatever the callback returns becomes the next accumulator.'],
    explanation: 'The `{}` seed gives the accumulator its shape, `?? 0` handles the first vote for each option, and returning `acc` passes the tally to the next step. Returning the count instead would replace the object with a number.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-leaderboard', title: 'Sorting with a tie-breaker',
    prompt: 'Goal: `ranked(players)` returns player names by score, highest first. Players with equal scores are ordered by name, A to Z. The input must not change.',
    steps: [
      { text: 'Start by copying: `const copy = [...players];`. Then sort by score with `copy.sort((a, b) => b.score - a.score)`.',
        question: 'For two players with the same score, what does `b.score - a.score` return?', options: ['`0`', '`1`', '`-1`'], answer: 0 },
      { text: 'A result of 0 keeps their current order, so ties stay in input order rather than A to Z. You need a second rule that applies only when the first rule gives 0.',
        question: 'Which expression uses the name only when the scores tie?', options: ['`b.score - a.score || a.name.localeCompare(b.name)`', '`a.name.localeCompare(b.name) || b.score - a.score`'], answer: 0 },
      { text: '`||` returns the left side when it is non-zero (truthy) and falls back to the right side when it is 0. So the score decides first, and the name breaks ties.',
        question: 'With players `{ name: "b", score: 5 }`, `{ name: "a", score: 5 }`, and `{ name: "c", score: 9 }`, what is the result?', options: ['`["c", "a", "b"]`', '`["c", "b", "a"]`', '`["a", "b", "c"]`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction ranked(players) {\n  return [...players]\n    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))\n    .map((p) => p.name);\n}\n```\n\n"c" wins on score, then "a" and "b" tie on 5 and are ordered by name.' },
    ],
    hints: ['A comparator result of 0 means "these are equal for now".'],
    explanation: 'Chaining comparisons with `||` applies the second rule only when the first returns 0. Copying with spread before sorting keeps the caller\'s array in its original order.',
  }),
  stepsEx({
    slug: 'worked-dedupe-by-id', title: 'Removing duplicate records',
    prompt: 'Goal: `dedupeById(records)` keeps the FIRST record for each `id`, in the original order.',
    steps: [
      { text: 'For numbers, `[...new Set(arr)]` removes duplicates. Try it on records: `[...new Set(records)]`.',
        question: 'Do `{ id: 1 }` and another `{ id: 1 }` count as the same value in a Set?', options: ['Yes, they have the same contents', 'No, they are two different objects'], answer: 1 },
      { text: 'A Set compares objects by reference, so two separate objects with equal contents are both kept. Track the ids instead: keep a `seen` Set of ids.',
        question: 'Which loop body keeps the first record for each id?', options: ['Skip if `seen.has(r.id)`; otherwise add the id and keep the record', 'Always add the id, then keep the record if `seen.has(r.id)`'], answer: 0 },
      { text: 'Check first, then record the id. Adding the id before checking would make every record look like a repeat. `filter` expresses this neatly because it keeps order.',
        question: 'Does keeping the original record objects (not copies) cause any mutation?', options: ['No, nothing is changed; the result just references the same records', 'Yes, `filter` changes them'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction dedupeById(records) {\n  const seen = new Set();\n  return records.filter((r) => {\n    if (seen.has(r.id)) return false;\n    seen.add(r.id);\n    return true;\n  });\n}\n```' },
    ],
    hints: ['Decide what makes two records "the same" before choosing a tool.'],
    explanation: 'Sets dedupe by identity, which works for primitives but not for records. Remembering ids in a Set and checking before adding keeps the first occurrence, and `filter` preserves order.',
    skills: ['data-transformation', 'idempotency'],
  }),
  stepsEx({
    slug: 'worked-query-string', title: 'Building a query string',
    prompt: 'Goal: `toQueryString({ q: "red shoes", page: 2, sort: undefined })` returns `"?q=red%20shoes&page=2"`. Skip `undefined` and `null` values, and return `""` when nothing is left.',
    steps: [
      { text: 'Objects have no `map` or `filter`, so start with `Object.entries(params)`, which gives `[["q", "red shoes"], ["page", 2], ["sort", undefined]]`.',
        question: 'Which step should come next?', options: ['Filter out pairs whose value is null or undefined', 'Join the pairs with "&"'], answer: 0 },
      { text: 'Filter with `([, v]) => v != null` or `v !== undefined && v !== null`. Then map each pair to `key=value`.',
        question: 'What does `encodeURIComponent("red shoes")` return?', options: ['`"red shoes"`', '`"red%20shoes"`', '`"red+shoes"`'], answer: 1 },
      { text: 'Values must be encoded so spaces and `&` do not break the URL: `` `${k}=${encodeURIComponent(v)}` ``. Then join the pieces with `"&"`.',
        question: 'What should happen when every value was filtered out?', options: ['Return `"?"`', 'Return `""`'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction toQueryString(params) {\n  const parts = Object.entries(params)\n    .filter(([, v]) => v !== undefined && v !== null)\n    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`);\n  return parts.length ? "?" + parts.join("&") : "";\n}\n```' },
    ],
    hints: ['Convert the object to pairs so you can use array methods.'],
    explanation: '`Object.entries` turns the object into pairs, `filter` drops missing values, `map` formats and encodes each pair, and `join` assembles the result. The final length check avoids a lone `"?"`.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-merge-settings', title: 'Merging settings with nested groups',
    prompt: 'Goal: merge `defaults = { theme: "light", notify: { email: true, sms: false } }` with `overrides = { notify: { sms: true } }` so the result keeps `email: true` and sets `sms: true`.',
    steps: [
      { text: 'Start with a plain spread: `{ ...defaults, ...overrides }`.',
        question: 'What is `result.notify` with the plain spread?', options: ['`{ email: true, sms: true }`', '`{ sms: true }`'], answer: 1 },
      { text: 'Spread is shallow: the whole `notify` object from `overrides` replaces the default one, so `email` is lost. The nested group needs its own merge.',
        question: 'Which expression merges the nested group?', options: ['`notify: { ...defaults.notify, ...overrides.notify }`', '`notify: { ...overrides.notify, ...defaults.notify }`'], answer: 0 },
      { text: 'Defaults first, overrides second, at both levels. If `overrides` has no `notify`, spreading `undefined` is allowed and adds nothing.',
        question: 'Does the result share any object with `defaults`?', options: ['No, both the top level and `notify` are new objects', 'Yes, `notify` is shared'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction mergeSettings(defaults, overrides) {\n  return {\n    ...defaults,\n    ...overrides,\n    notify: { ...defaults.notify, ...overrides.notify },\n  };\n}\n```\n\nThe `notify` line comes last so it replaces whatever the top-level spreads put there.' },
    ],
    hints: ['A spread copies one level. What happens to a nested object that both sides have?'],
    explanation: 'A top-level spread replaces nested objects wholesale. Merging the nested group with its own spread, in the same defaults-then-overrides order, keeps the fields the user did not change.',
    skills: ['immutability'],
  }),
  stepsEx({
    slug: 'worked-storage-codec', title: 'A versioned storage codec',
    prompt: 'Goal: `pack(data)` returns a JSON string of `{ v: 1, data }`. `unpack(text)` returns the data, or `null` when the text is corrupt or has a different version.',
    steps: [
      { text: '`pack` is simple: `return JSON.stringify({ v: 1, data });`. Wrapping the payload with a version lets future code recognize old formats.',
        question: 'What does `JSON.parse("{oops")` do inside `unpack`?', options: ['Returns `undefined`', 'Throws a `SyntaxError`'], answer: 1 },
      { text: 'Stored text can be corrupted, so parse inside `try/catch` and return `null` from the `catch`.',
        question: 'The text `"5"` parses fine. What does `JSON.parse("5")?.v` give?', options: ['`undefined`, so the version check must reject it', 'An error'], answer: 0 },
      { text: 'Valid JSON is not always the right shape. Check the version explicitly: `if (parsed?.v !== 1) return null;`.',
        question: 'If `data` contained a `Date`, what would `unpack` give back?', options: ['The same `Date` object', 'A string, because JSON turns dates into text'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction pack(data) {\n  return JSON.stringify({ v: 1, data });\n}\n\nfunction unpack(text) {\n  try {\n    const parsed = JSON.parse(text);\n    return parsed?.v === 1 ? parsed.data : null;\n  } catch {\n    return null;\n  }\n}\n```\n\nDates and other non-JSON values need converting yourself on the way out and back.' },
    ],
    hints: ['Two things can go wrong: the text is not JSON, or it is JSON with the wrong shape.'],
    explanation: '`try/catch` handles corrupt text, and the version check handles valid JSON that is not one of your records. JSON is lossy for types such as `Date`, so a codec must convert them explicitly.',
    skills: ['error-handling'],
  }),
  stepsEx({
    slug: 'worked-totals-by-category', title: 'Totals per category',
    prompt: 'Goal: `totalsBy(sales)` turns `[{ cat: "toys", cents: 500 }, { cat: "food", cents: 200 }, { cat: "toys", cents: 300 }]` into `{ toys: 800, food: 200 }`.',
    steps: [
      { text: 'The output is an object keyed by category, so start with an empty object `totals` and visit each sale once.',
        question: 'On the first toys sale, `totals.toys` is `undefined`. What is the safe update?', options: ['`totals[s.cat] = (totals[s.cat] ?? 0) + s.cents;`', '`totals[s.cat] += s.cents;`'], answer: 0 },
      { text: '`undefined + 500` is `NaN`, so the missing total starts from 0. The key comes from a variable, so bracket notation is required.',
        question: 'After all three sales, what is `totals.toys`?', options: ['`800`', '`300`', '`500`'], answer: 0 },
      { text: 'Both toys sales were added, giving 800. The same loop shape works for counts, minimums, or lists; only the update line changes.',
        question: 'To get averages instead of totals, what else must you track per category?', options: ['A count of sales', 'Nothing else'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction totalsBy(sales) {\n  const totals = {};\n  for (const s of sales) {\n    totals[s.cat] = (totals[s.cat] ?? 0) + s.cents;\n  }\n  return totals;\n}\n```\n\nFor averages, track `{ sum, count }` per category and divide at the end.' },
    ],
    hints: ['The category is stored in a variable, so think about which property syntax you need.'],
    explanation: 'Grouped aggregation builds an object keyed by the group value, starting each group at a neutral value (0 for sums). An average cannot be updated from the old average alone, so it needs a sum and a count.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-nested-item-update', title: 'Updating an item inside nested state',
    prompt: 'Goal: `setItemNote(cart, id, note)` returns a NEW cart where the item with `id` gets `note`. Cart shape: `{ owner, items: [{ id, name, note }] }`. Nothing in the old cart may change.',
    steps: [
      { text: 'Work from the outside in. The cart is changing, so the result starts as `{ ...cart, items: ... }`.',
        question: 'Can `items` stay as `cart.items`?', options: ['Yes', 'No, one item changes, so the array must be new too'], answer: 1 },
      { text: 'Every level on the path to the change must be copied: the cart, the items array, and the one item. `cart.items.map(...)` builds the new array.',
        question: 'Inside `map`, what should happen to items whose id does not match?', options: ['Return them unchanged', 'Copy each one with spread'], answer: 0 },
      { text: 'Unchanged items are returned as-is, so they keep their identity and a UI can skip re-rendering them. The matching item becomes `{ ...item, note }`.',
        question: 'After the update, is `next.owner === cart.owner`?', options: ['Yes, untouched fields are shared', 'No, everything was deep-copied'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction setItemNote(cart, id, note) {\n  return {\n    ...cart,\n    items: cart.items.map((item) => (item.id === id ? { ...item, note } : item)),\n  };\n}\n```\n\nCopy along the path to the change, and share everything else.' },
    ],
    hints: ['Which objects sit on the path from the cart down to the changed field?'],
    explanation: 'An immutable nested update copies each object on the path to the change and shares the rest. That keeps the old state intact while making it cheap to see what changed by comparing references.',
    skills: ['immutability'],
  }),
  stepsEx({
    slug: 'worked-cart-reducer', title: 'A small cart reducer',
    prompt: 'Goal: `cartReducer(items, action)` handles `{ type: "add", item }` and `{ type: "remove", id }` and returns a NEW array. Unknown actions return the same array.',
    steps: [
      { text: 'A reducer takes the current state and an action and returns the next state. Branch on `action.type` with a `switch`.',
        question: 'Which expression handles `add` without mutation?', options: ['`[...items, action.item]`', '`items.push(action.item)`'], answer: 0 },
      { text: '`push` mutates and returns the new length, not an array. Spread builds a new array with the item appended.',
        question: 'Which expression handles `remove`?', options: ['`items.filter((i) => i.id !== action.id)`', '`items.splice(items.findIndex((i) => i.id === action.id), 1)`'], answer: 0 },
      { text: '`filter` returns a new array without the matching item. For an unknown action type, nothing should change.',
        question: 'What should the `default` case return?', options: ['`items` itself', '`[...items]`'], answer: 0 },
      { text: 'Returning the same array signals "no change", so a reference check skips work. A copy would look like a change. Final version:\n\n```js\nfunction cartReducer(items, action) {\n  switch (action.type) {\n    case "add": return [...items, action.item];\n    case "remove": return items.filter((i) => i.id !== action.id);\n    default: return items;\n  }\n}\n```' },
    ],
    hints: ['A reducer never changes its input; it returns a new value, or the same one if nothing changed.'],
    explanation: 'Each case returns a new array built with spread or `filter`, so the old state is never touched. The default case returns the original array, which lets reference checks detect that nothing changed.',
    skills: ['immutability', 'reducers'],
  }),
  stepsEx({
    slug: 'worked-hash-join', title: 'Joining orders to customers',
    prompt: 'Goal: `withCustomerNames(orders, customers)` returns `{ id, total, customer }` for each order, where `customer` is the name for `order.customerId`, or `"unknown"`. There may be thousands of each.',
    steps: [
      { text: 'A direct approach: `orders.map((o) => customers.find((c) => c.id === o.customerId))`.',
        question: 'With 1,000 orders and 1,000 customers, about how many comparisons can that make in the worst case?', options: ['About 2,000', 'About 1,000,000'], answer: 1 },
      { text: '`find` scans the customers for every order: roughly n × m steps. Build a lookup once instead: `const nameById = {}; for (const c of customers) nameById[c.id] = c.name;`.',
        question: 'With the lookup, about how many steps does the whole join take?', options: ['About 2,000 (one pass over each list)', 'Still about 1,000,000'], answer: 0 },
      { text: 'One pass builds the table and one pass probes it. This is a **hash join**, the same strategy databases use. Next, handle an order whose customer was deleted.',
        question: 'What does `nameById[999]` give when no customer has id 999?', options: ['`undefined`', 'An error'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction withCustomerNames(orders, customers) {\n  const nameById = {};\n  for (const c of customers) nameById[c.id] = c.name;\n  return orders.map((o) => ({\n    id: o.id,\n    total: o.total,\n    customer: nameById[o.customerId] ?? "unknown",\n  }));\n}\n```' },
    ],
    hints: ['How many times does `find` scan the customer list?'],
    explanation: 'Building an index once turns n × m work into n + m. A missing key reads as `undefined`, and `??` turns it into a clear placeholder instead of leaking `undefined` into the output.',
    skills: ['data-transformation'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
