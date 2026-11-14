import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Reading a Codebase course, practiced through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about reading code. **Answer it in your head, or out loud, before you flip.** Pulling an answer out of memory is the practice. Rereading notes feels productive, but retrieval builds much stronger memories.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What do you read first in an unfamiliar module?*

1. Commit to an answer first, for example "the first function in the file".
2. Flip: the answer is the **exports and their signatures**, then their callers.
3. Your answer was different, so press **Again**. Being wrong and then seeing the correction is one of the strongest ways to learn. Next time you open a strange file at work, you will remember to look for the exports first.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the wording of the back instead of the idea. Try to explain each answer in your own words.
`, [
  flashcard({ slug: 'card-entry-points', front: 'Name three kinds of entry point you can start reading from.', back: 'A module\'s **exports**, a **route or command table** that maps requests to handlers, and the **tests** (they call the public functions directly). A `main()` or the last lines of a script also count.', explanation: 'Entry points are where control enters the code, so they tell you why every helper exists.' }),
  flashcard({ slug: 'card-dead-code', front: 'What is dead code, and why does it matter when reading?', back: 'Functions that no entry point can reach. You can skip them while reading, but check for dynamic calls (string lookups, reflection) before deleting them.', explanation: 'A call graph from the entry points shows what is alive, which shrinks the amount of code you need to understand.' }),
  flashcard({ slug: 'card-shapes', front: 'Why track the **shape** of data rather than its values when you read a pipeline?', back: 'Shapes such as `{ name, cents }[]` tell you what each step receives and returns, so you can tell which step owns a bug without following every row.', explanation: 'Writing a shape next to each step turns a long pipeline into a short list of contracts.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-shallow-copy', front: 'What does `{ ...obj }` copy, and what does it share?', back: 'It copies the top-level properties into a new object. Nested objects and arrays are **shared**: both copies point at the same inner array.', explanation: 'Shallow copies are a common source of "I changed the copy and the original changed too" bugs.', skills: ['immutability'] }),
  flashcard({ slug: 'card-event-loop-order', front: 'In Node, in what order do synchronous code, promise callbacks, and `setTimeout(fn, 0)` run?', back: 'Synchronous code first, then all **microtasks** (promise callbacks and code after `await`), then the next **timer** task.', explanation: 'This one rule answers most "what prints first?" questions about async code.', skills: ['async-control-flow'] }),
  flashcard({ slug: 'card-var-closure', front: 'Why do closures created in a `for (var i ...)` loop all see the same `i`?', back: 'There is only one `var i` for the whole loop, and closures capture the **variable**, not its value. By the time they run, `i` holds its final value. `let` creates a fresh binding per iteration.', explanation: 'Closures remember variables, which is powerful but surprising when the variable keeps changing.', skills: ['closures'] }),
  flashcard({ slug: 'card-idiom-disguise', front: 'When summarizing legacy code, why look for an idiom in disguise?', back: 'Many long functions are a well-known operation (group by, dedupe, chunk, clamp) written the long way. Naming the idiom turns twenty lines into one word and exposes any quirks that differ from the standard version.', explanation: 'Once you can say "this is a chunk", you only need to check the edge cases.' }),
  flashcard({ slug: 'card-loop-invariant', front: 'How do you check that a loop invariant is correct?', back: 'Show that it is true **before** the loop, that each iteration **keeps** it true, and that when the loop ends, the invariant plus the exit condition **gives the result** you want.', explanation: 'These three checks let you trust a loop, such as a binary search, without tracing every input.' }),
  flashcard({ slug: 'card-missing-test', front: 'A behavior has no test. What does that tell you?', back: 'Nobody has promised it. Check the code before relying on it, and add a test if your change depends on it.', explanation: 'Tests are the contract; a gap in the tests is a gap in the contract.', skills: ['testing'] }),
  flashcard({ slug: 'card-refactor-separate', front: 'Why keep a refactor and a bug fix in separate changes?', back: 'A refactor should change no behavior, so its review is "did anything change?". Mixing in a fix makes every behavior change look intentional and hides accidental ones.', explanation: 'Separate changes are easier to review, to revert, and to bisect.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. In a code-reading course this is exactly the right drill: you are not inventing code, you are recognizing structure. What must happen first? Which value does each line need? What belongs inside the loop?

Some problems include a **distractor**: a plausible line that does not belong. Leave it out.

### Worked example

Goal: \`firstFailing(checks, value)\` returns the name of the first check that fails, or \`null\`. Scrambled:

\`\`\`js
  return null;
function firstFailing(checks, value) {
    if (!check.test(value)) return check.name;
  for (const check of checks) {
}
  }
\`\`\`

Reasoning: the signature comes first and the closing brace last. The \`if\` uses \`check\`, so it must sit inside the \`for\` loop. \`return null\` must come after the loop closes, or the function would stop after the first check. The indentation agrees: deeper lines live inside blocks.

### Common mistakes

- Ignoring indentation. It is a strong hint about nesting.
- Placing a line before the line that creates a value it uses.
- Choosing the distractor because it "looks simpler". Trace one input through both candidate lines.
`, [
  parsonsEx({
    slug: 'parsons-lab-reachable', title: 'What can an entry point reach?',
    prompt: 'Arrange the lines into `reachable(graph, entry)`: every function reachable from `entry` (including itself), sorted. Ignore names that are not keys of `graph`, and survive cycles.',
    lines: [
      'function reachable(graph, entry) {',
      '  const seen = new Set(), stack = [entry];',
      '  while (stack.length) {',
      '    const name = stack.pop();',
      '    if (seen.has(name) || !(name in graph)) continue;',
      '    seen.add(name);',
      '    stack.push(...graph[name]);',
      '  }',
      '  return [...seen].sort();',
      '}',
    ],
    distractors: ['    seen.add(entry);'],
    hints: ['A name must be checked before it is marked as seen.'],
    explanation: 'Each popped name is skipped if already seen or unknown, otherwise marked and its callees pushed. The distractor marks only the entry, so every other function would be visited again and again on a cycle.',
  }),
  parsonsEx({
    slug: 'parsons-lab-group-by', title: 'Group records by name', difficulty: 1,
    prompt: 'Arrange the lines into `groupByName(records)`, which returns an object mapping each name to the array of its records.',
    lines: [
      'function groupByName(records) {',
      '  const groups = {};',
      '  for (const r of records) {',
      '    groups[r.name] ??= [];',
      '    groups[r.name].push(r);',
      '  }',
      '  return groups;',
      '}',
    ],
    distractors: ['    groups[r.name] = [];'],
    hints: ['What happens to earlier records with the same name if you always assign a new array?'],
    explanation: '`??=` creates the array only the first time a name appears. The distractor resets the array for every record, so each group would end up holding only its last record.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-lab-promise-all', title: 'Wait for every result',
    prompt: 'Arrange the lines into `totalSize(paths, stat)`, which starts every `stat` call at once and resolves to the sum of their `size` values.',
    lines: [
      'async function totalSize(paths, stat) {',
      '  const infos = await Promise.all(paths.map((p) => stat(p)));',
      '  return infos.reduce((sum, info) => sum + info.size, 0);',
      '}',
    ],
    distractors: ['  const infos = paths.map(async (p) => await stat(p));'],
    hints: ['Which line gives you real values instead of an array of promises?'],
    explanation: '`Promise.all` turns the array of promises into one promise, and `await` unwraps it into an array of results. The distractor still holds promises, so `info.size` would be `undefined` and the sum `NaN`.',
    skills: ['async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-lab-chunk', title: 'The clear chunk', difficulty: 1,
    prompt: 'Arrange the lines into `chunk(items, size)`, the clear version of the legacy loop from the Summaries module: consecutive groups of `size`, with a shorter last group.',
    lines: [
      'function chunk(items, size) {',
      '  const groups = [];',
      '  for (let i = 0; i < items.length; i += size) {',
      '    groups.push(items.slice(i, i + size));',
      '  }',
      '  return groups;',
      '}',
    ],
    hints: ['The loop index moves forward by a whole group each time.'],
    explanation: 'Stepping by `size` and slicing produces each group directly, and `slice` handles the short last group. Naming the idiom made the twelve-line legacy version unnecessary.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-lab-sorted-insert', title: 'Keep the list sorted',
    prompt: 'Arrange the lines into `insertSorted(list, value)`, which inserts `value` into an ascending array without breaking its sorted invariant, and returns the array.',
    lines: [
      'function insertSorted(list, value) {',
      '  let i = 0;',
      '  while (i < list.length && list[i] < value) i++;',
      '  list.splice(i, 0, value);',
      '  return list;',
      '}',
    ],
    distractors: ['  list.push(value);'],
    hints: ['Find the position first, then insert there.'],
    explanation: 'The loop stops at the first element that is not smaller than `value`, which is exactly where it belongs. `splice(i, 0, value)` inserts without removing anything. The `push` distractor appends to the end and breaks the invariant that every other method relies on.',
  }),
  parsonsEx({
    slug: 'parsons-lab-characterize', title: 'Pin a behavior',
    prompt: 'Arrange the lines into a characterization test that pins how the legacy `formatName` handles the formal style.',
    lines: [
      "test('formal style uppercases the last name', () => {",
      "  const input = ['Ada', 'Lovelace', { formal: true }];",
      '  const result = formatName(...input);',
      "  assert.equal(result, 'LOVELACE, Ada');",
      '});',
    ],
    distractors: ["  assert.equal(input[1], 'Lovelace');"],
    hints: ['Arrange, act, then assert on the **result**.'],
    explanation: 'The test arranges an input, calls the code once, and asserts on what came back. The distractor asserts on the input, which can never fail, so it would pin nothing about `formatName`.',
    skills: ['testing'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. Each blank is one decision: an operator, a method, a keyword. In this course, those decisions are usually the ones that change behavior in a subtle way, such as copying before sorting, or \`let\` versus \`var\` in a loop.

Type exactly what belongs in each blank. Extra spaces do not matter. Prose blanks (the vocabulary items) ignore letter case.

### Worked example

\`\`\`js
function sortedByPrice(products) {
  return [___products].sort((a, b) => a.price - b.price);
}
\`\`\`

The function's name promises a sorted **copy**. \`sort\` works in place, so the array must be copied first. The blank inside the brackets is the spread operator, \`...\`, which builds a new array from the old one. Leaving it out would make the expression \`[products]\`, a one-element array containing the original.

### Common mistakes

- Typing a whole line when the blank is one token.
- Forgetting that code blanks are case-sensitive: \`Promise.All\` is not \`Promise.all\`.
- Filling in what "looks right" without tracing one input through the line.
`, [
  fillEx({
    slug: 'fill-lab-sort-copy', title: 'A sorted copy',
    prompt: 'Complete `sortedByPrice` so it returns a new array sorted by ascending price and leaves `products` unchanged.',
    template: 'function sortedByPrice(products) {\n  return [___products].sort((a, b) => a.price ___ b.price);\n}',
    blanks: [['...'], ['-']],
    hints: ['`sort` changes the array it is called on.', 'A comparator returns a negative number when `a` should come first.'],
    explanation: 'Spreading into a new array protects the caller\'s data, and `a.price - b.price` is negative when `a` is cheaper, which sorts ascending. Together they make the name honest.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-lab-grid', title: 'Independent rows',
    prompt: 'Complete `makeGrid` so every row is a separate array.',
    template: "function makeGrid(rows, cols) {\n  return Array.___({ length: rows }, () => new Array(cols).fill('.'));\n}",
    blanks: [['from']],
    hints: ['You need a method that calls a function once per slot.'],
    explanation: '`Array.from` with a callback builds a fresh row per index. `new Array(rows).fill(row)` would put the same row array in every slot.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-lab-let-loop', title: 'One binding per iteration',
    prompt: 'Complete the loop so each handler returns its own index (0, 1, 2).',
    template: 'const handlers = [];\nfor (___ i = 0; i < 3; i++) {\n  handlers.push(() => i);\n}',
    blanks: [['let']],
    hints: ['One declaration keyword creates a new variable for each iteration.'],
    explanation: '`let` in a `for` header creates a fresh binding per iteration, so each closure captures its own `i`. With `var`, all three would return 3.',
    skills: ['closures'],
  }),
  fillEx({
    slug: 'fill-lab-await-all', title: 'Wait for all of them',
    prompt: 'Complete the line so `infos` is an array of results, with all `stat` calls running at once.',
    template: 'const infos = ___ Promise.___(paths.map((p) => stat(p)));',
    blanks: [['await'], ['all']],
    hints: ['Combine the promises into one, then wait for it.'],
    explanation: '`Promise.all` combines an array of promises into one that resolves to an array of results, and `await` unwraps it. The `map` has already started every call, so they overlap.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-lab-hasown', title: 'Only own keys',
    prompt: 'Complete `statusLabel` so codes like `"toString"` are reported as unknown instead of finding a prototype method.',
    template: "function statusLabel(code) {\n  return Object.___(STATUS_LABELS, code) ? STATUS_LABELS[code] : 'Unknown (' + code + ')';\n}",
    blanks: [['hasOwn']],
    hints: ['You need a check that ignores inherited properties.'],
    explanation: '`Object.hasOwn` returns true only for the object\'s own keys, so inherited names like `toString` and `constructor` fall through to the unknown branch, exactly as the old `switch` did.',
  }),
  fillEx({
    slug: 'fill-lab-lower-bound', title: 'Binary search by invariant',
    prompt: 'Complete `lowerBound` so it returns the first index whose value is `>= target` in a sorted array. Indexes below `lo` are smaller than the target; indexes from `hi` up are not.',
    template: 'function lowerBound(arr, target) {\n  let lo = 0, hi = arr.length;\n  while (lo ___ hi) {\n    const mid = (lo + hi) >> 1;\n    if (arr[mid] < target) lo = mid + 1;\n    else hi = ___;\n  }\n  return lo;\n}',
    blanks: [['<'], ['mid']],
    hints: ['The unknown region is empty when `lo === hi`.', '`arr[mid]` is not smaller than the target, so `mid` belongs to the upper side.'],
    explanation: 'The loop runs while the unknown region `[lo, hi)` is non-empty. When `arr[mid] >= target`, `mid` joins the upper side, so `hi = mid` keeps the invariant. When the loop ends, `lo` is the answer.',
  }),
  fillEx({
    slug: 'fill-lab-vocab-contracts', title: 'Contract vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'What must be true of the inputs before a call is a ___. What a function guarantees when it returns is a ___. A fact that stays true across every operation on a structure is an ___.',
    blanks: [['precondition', 'pre-condition'], ['postcondition', 'post-condition'], ['invariant']],
    hints: ['These terms come from the Invariants and Contracts lesson.'],
    explanation: 'Preconditions are the caller\'s side of the deal, postconditions the function\'s side, and invariants hold across all operations, such as "the list is always sorted".',
  }),
  fillEx({
    slug: 'fill-lab-vocab-reading', title: 'Reading vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Code that no entry point can reach is ___ code. A test that records what legacy code currently does, quirks included, is a ___ test. In a unified diff, a line starting with + was ___.',
    blanks: [['dead', 'unreachable'], ['characterization', 'characterisation'], ['added', 'inserted']],
    hints: ['Think of the call-graph, refactoring, and diff lessons.'],
    explanation: 'Dead code can be skipped while reading. Characterization tests pin current behavior before a refactor. In a diff, `+` lines exist only in the new version.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input and the wrong result. Read the code, trace the input through it, and click the line that **causes** the problem. The skills from every module apply: follow the data, trace the state, check the code against its name and its contract, and read diffs line by line.

### Worked example

\`\`\`js
// Returns the 3 most recently published posts, newest first.
function latestPosts(posts) {
  const sorted = [...posts].sort((a, b) => a.publishedAt - b.publishedAt);
  return sorted.slice(0, 3);
}
\`\`\`

Symptom: it returns the three **oldest** posts. The comment is a summary of the contract, so compare it with each line. Line 3 sorts with \`a - b\`, which is ascending, oldest first. Line 4 is fine for a newest-first array. The bug is on line 3: it should be \`b.publishedAt - a.publishedAt\`.

### Common mistakes

- Clicking the line where the wrong value shows up, such as the \`return\`, instead of the line that creates it.
- Ignoring comments and names. When they disagree with the code, one of them is the bug.
- Skimming a diff. Read each changed expression literally, especially in conditions.
`, [
  spotEx({
    slug: 'spot-lab-mutating-getter', title: 'A getter with a side effect',
    prompt: 'Calling `getUser(db, 7)` changes the record stored inside `db`: the admin page now shows every viewed user as last seen `"now"`. Click the line that causes it.',
    code: code`
      const cache = {};
      function getUser(db, id) {
        const user = cache[id] || db.find(id);
        user.lastSeen = 'now';
        cache[id] = user;
        return user;
      }`,
    bugLines: [4],
    hints: ['Is `user` a copy or the object stored in `db`?'],
    explanation: '`db.find` returns the stored object itself, so line 4 writes into the database record. A function named `get...` should not change anything. Copy first (`{ ...user, lastSeen: "now" }`) or move the write into a function whose name says it records a visit.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-lab-trace-loop', title: 'NaN from a sum',
    prompt: '`sumLast([1, 2, 3, 4], 2)` returns `NaN` instead of `7`. Click the buggy line.',
    code: code`
      function sumLast(nums, n) {
        let total = 0;
        for (let i = nums.length - n; i <= nums.length; i++) {
          total += nums[i];
        }
        return total;
      }`,
    bugLines: [3],
    hints: ['Write a trace table for `i`. What is `nums[4]`?'],
    explanation: 'With `<=`, `i` reaches `nums.length`, which is one past the end. `nums[4]` is `undefined`, and adding it makes the total `NaN`. The condition on line 3 should be `i < nums.length`.',
    skills: ['debugging', 'code-reading'],
  }),
  spotEx({
    slug: 'spot-lab-shallow-copy', title: 'The original gets the flag too',
    prompt: 'After `enableBeta(settings)`, the original `settings.flags` also contains `"beta"`. `cloneSettings` is supposed to make an independent copy. Click the line that causes it.',
    code: code`
      function cloneSettings(settings) {
        return { ...settings };
      }
      function enableBeta(settings) {
        const next = cloneSettings(settings);
        next.flags.push('beta');
        return next;
      }`,
    bugLines: [2],
    hints: ['How deep does a spread copy?'],
    explanation: 'The push on line 6 is where the change happens, but it is only a bug because line 2 breaks its promise: a spread copies `flags` by reference. Copy the nested array too, `{ ...settings, flags: [...settings.flags] }`, or use `structuredClone`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-lab-microtask', title: 'Still loading',
    prompt: 'The developer expected this script to log `"done"`, but it logs `"loading"`. Click the line that is in the wrong place.',
    code: code`
      let status = 'idle';
      async function load(fetchData) {
        status = 'loading';
        const data = await fetchData();
        status = 'done';
        return data;
      }
      load(() => Promise.resolve(42));
      console.log(status);`,
    bugLines: [9],
    hints: ['`load` runs synchronously until its `await`. What runs next?'],
    explanation: '`load` sets `"loading"` and pauses at the `await`, returning control to line 9, which runs before the microtask that sets `"done"`. Log after awaiting: `load(...).then(() => console.log(status))`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-lab-summary-mismatch', title: 'Recent means old',
    prompt: '`recentCustomers` returns the customers whose last order is **more** than 30 days old, the opposite of its comment. Click the buggy line.',
    code: code`
      // Returns ids of customers whose last order is at most 30 days old.
      function recentCustomers(customers, today) {
        const DAY = 86400000;
        return customers
          .filter((c) => today - c.lastOrderAt > 30 * DAY)
          .map((c) => c.id);
      }`,
    bugLines: [5],
    hints: ['"At most 30 days old" means the age is `<=` 30 days.'],
    explanation: 'The filter keeps customers whose age is greater than 30 days. To match the comment it should be `today - c.lastOrderAt <= 30 * DAY`. Checking code against its own summary comment is a fast way to find inverted conditions.',
    skills: ['debugging', 'code-reading'],
  }),
  spotEx({
    slug: 'spot-lab-invariant-break', title: 'A full queue accepts more',
    prompt: 'A `BoundedQueue` with limit 2 accepts a third item without throwing. Its invariant is `items.length <= limit`. Click the buggy line.',
    code: code`
      class BoundedQueue {
        constructor(limit) { this.items = []; this.limit = limit; }
        push(x) {
          if (this.items.length > this.limit) throw new Error('full');
          this.items.push(x);
        }
        shift() { return this.items.shift(); }
      }`,
    bugLines: [4],
    hints: ['With two items and a limit of 2, is `2 > 2` true?'],
    explanation: 'The guard must reject a push that would exceed the limit, which happens when the queue already holds `limit` items. `>` lets a third item in; `>=` keeps the invariant.',
    skills: ['debugging', 'code-reading'],
  }),
  spotEx({
    slug: 'spot-lab-test-wrong-variable', title: 'A test that checks nothing',
    prompt: 'This test still passes after `uniqueEmails` is broken to always return `[]`. Click the line that makes it useless.',
    code: code`
      test('normalizes and dedupes emails', () => {
        const input = [' A@X.TEST ', 'a@x.test'];
        const result = uniqueEmails(input);
        assert.deepStrictEqual(input.length, 2);
      });`,
    bugLines: [4],
    hints: ['Which variable does the assertion inspect?'],
    explanation: 'Line 4 asserts on the input, which the function never changes, so it passes no matter what `uniqueEmails` returns. It should check the result: `assert.deepStrictEqual(result, ["a@x.test"])`.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-lab-diff-boundary', title: 'Exactly fifty dollars',
    prompt: 'After this diff, an order of exactly $50.00 (5000 cents) pays shipping, although the comment promises free shipping from $50.00. Click the line that causes it.',
    code: code`
      @@ -8,4 +8,4 @@ export function shippingFor(total) {
         // free shipping from $50.00
      -  if (total >= 5000) return 0;
      +  if (total > 5000) return 0;
         return 700;
       }`,
    bugLines: [4],
    hints: ['Compare the removed and added conditions at exactly 5000.'],
    explanation: 'The added line changed `>=` to `>`, so 5000 no longer qualifies. Boundary operators are small diffs with real consequences, and the context comment states which one is right.',
    skills: ['debugging', 'version-control'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a question and where to find its answer, a smell and its risk, a tool and what it reveals. Seeing them side by side helps you separate things that are easy to confuse, such as a trace table and a call graph.

### Worked example

Match "What does this module offer?" with *its exports*, "What does this function produce?" with *its return statements*, and "Which edge cases are promised?" with *its tests*. Start with the pair you are surest of. Each one you place narrows the remaining choices. If two right-hand items both seem to fit, ask which one answers the question most directly.

### Common mistakes

- Guessing early. Do the certain pairs first, then reason about the rest.
- Matching on a shared word instead of the meaning. "Test" appears in several places; read the whole phrase.
- Leaving a pair unchecked because it "seems obvious". Confirm each one before you submit.
`, [
  matchEx({
    slug: 'match-lab-where-to-look', title: 'Where to look',
    prompt: 'Match each question with the best place to find its answer.',
    pairs: [
      ['What does this module offer other files?', 'Its exports'],
      ['What does this function produce?', 'Its return statements'],
      ['Which edge cases are promised?', 'The tests'],
      ['Which helpers can I skip?', 'Code no entry point reaches'],
      ['What does this request actually run?', 'The route that handles it'],
    ],
    hints: ['Each question has one most direct source.'],
    explanation: 'Every reading question has a fastest source. Knowing them turns "read everything" into a short, targeted plan.',
  }),
  matchEx({
    slug: 'match-lab-review-risks', title: 'What could go wrong?',
    prompt: 'Match each thing you might see in a diff with its main risk.',
    pairs: [
      ["`test.only('summary', ...)`", 'Every other test is silently skipped'],
      ['`console.log(user, password)`', 'Secrets end up in logs'],
      ['`if (role == 0)`', 'Type coercion lets unexpected values match'],
      ['Renaming a field in an API response', 'Consumers outside the diff break'],
      ['A retry loop around a payment call', 'Customers may be charged twice'],
    ],
    hints: ['Think about who is affected after the merge.'],
    explanation: 'Each of these looks harmless inside the diff. Reviewing means asking what the change does to everything around it: other tests, logs, callers, and real money.',
    skills: ['version-control'],
  }),
  matchEx({
    slug: 'match-lab-idioms', title: 'Name the idiom',
    prompt: 'Match each expression with what it does.',
    pairs: [
      ['`[...new Set(xs)]`', 'Removes duplicates, keeping first-seen order'],
      ['`Object.fromEntries(xs.map((x) => [x.id, x]))`', 'Builds a lookup keyed by id'],
      ['`[...xs].sort(cmp)`', 'Sorts a copy, leaving the original alone'],
      ['`xs.some(isBad)`', 'True if at least one item fails'],
      ['`xs.every(isGood)`', 'True only if all items pass'],
    ],
    hints: ['Try each one on a tiny array.'],
    explanation: 'Recognizing these one-liners lets you summarize them instantly, and spotting their long-hand versions in legacy code tells you what a rewrite should look like.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-lab-reading-tools', title: 'Tools for reading',
    prompt: 'Match each tool from this course with what it reveals.',
    pairs: [
      ['Trace table', 'Each variable value at each step'],
      ['Call graph', 'Which functions call which'],
      ['Before and after snapshots', 'What a call mutated'],
      ['Tracing wrapper', 'Arguments and results of every call'],
      ['Characterization test', 'Current behavior, pinned before a change'],
      ['Invariant checker', 'The first operation that breaks a rule'],
    ],
    hints: ['Each tool answers one kind of question.'],
    explanation: 'Reading is easier with the right instrument. When your mental model and the program disagree, pick the tool that shows the disagreement directly.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert's reasoning one step at a time. Studying them is one of the fastest ways to learn a new kind of problem, as long as you stay active. These four examples replay whole reading tasks from this course: orienting in a new codebase, tracing async code, reviewing against an invariant, and refactoring safely.

At each checkpoint, **predict the next step before you reveal it**. Predicting and checking is far stronger than reading passively.

### Worked example

Try this sequence on each one:

1. Read the step and the code it shows.
2. Answer the checkpoint: what should the reader do or conclude next?
3. Lock in your answer, then compare it with the next step's explanation.

If you got a checkpoint wrong, reread the step before it and find the clue you missed. That clue is usually the habit the example is teaching, such as "check the callers" or "read the comment's promise".

### Common mistakes

- Clicking through without predicting. Without predictions, you will not learn much from the example.
- Moving on after a wrong answer without finding the clue you missed.
`, [
  stepsEx({
    slug: 'worked-lab-first-hour', title: 'Your first hour in a new codebase', skills: ['code-reading'],
    prompt: 'Bug report: "Refund emails show the wrong amount." You have never seen this service. Work through how an experienced reader proceeds.',
    steps: [
      { text: 'Start from an entry point, not from the file tree. Searching the routes for "refund" finds `POST /orders/:id/refund` handled by `refundOrder` in `orders.js`.',
        question: 'What do you read in `refundOrder` first?', options: ['Its calls and return value, for a call graph', 'Every line of every helper it calls, in order', 'The git history of the whole file, from the start'], answer: 0 },
      { text: '`refundOrder` calls `loadOrder`, `computeRefund`, `gateway.refund`, and `sendRefundEmail`. The symptom is about the amount in an email, so two branches matter: `computeRefund` and `sendRefundEmail`.',
        question: 'How can you learn what `computeRefund` promises without tracing it?', options: ['Read its tests', 'Rename it', 'Delete it and see what breaks'], answer: 0 },
      { text: 'Its tests show it returns **integer cents** and excludes shipping. Now open `sendRefundEmail` and follow the shape of the amount.',
        question: 'The email does `"$" + amount.toFixed(2)`. What will 1999 print as?', options: ['$1999.00', '$19.99', '$1,999.00'], answer: 0 },
      { text: 'The email treats cents as dollars, so it shows $1999.00 for a $19.99 refund. Tracking the **shape** (cents versus dollars) across the boundary found the bug in under an hour: fix it with `(amount / 100).toFixed(2)` and add a test that pins the email text.' },
    ],
    hints: ['Follow only the branch of the call graph that matches the symptom.'],
    explanation: 'Entry point, call graph, tests for contracts, then shape tracking across a boundary: each step cut the code you needed to read. The bug lived between two correct functions that disagreed about units.',
  }),
  stepsEx({
    slug: 'worked-lab-trace-async', title: 'Tracing an async handler', skills: ['async-control-flow', 'code-reading'],
    prompt: 'Predict the log order.\n\n```js\nconst log = [];\nasync function handle() {\n  log.push(\'handle start\');\n  await Promise.resolve();\n  log.push(\'handle end\');\n}\nsetTimeout(() => log.push(\'timer\'), 0);\nhandle();\nPromise.resolve().then(() => log.push(\'then\'));\nlog.push(\'sync end\');\n```',
    steps: [
      { text: 'Synchronous code runs first. `setTimeout` only schedules `timer`. `handle()` runs until its `await`, pushing `handle start`.',
        question: 'What is the next entry pushed synchronously?', options: ['sync end', 'handle end', 'then'], answer: 0 },
      { text: 'After `handle` pauses, the `.then` callback is queued and `sync end` is pushed. The synchronous part is over: `handle start`, `sync end`.',
        question: 'Which microtask runs first: the rest of `handle`, or the `.then` callback?', options: ['The rest of `handle`, because it was queued first', 'The `.then` callback', 'The timer'], answer: 0 },
      { text: 'The `await` queued the continuation of `handle` before the `.then` was registered, so `handle end` comes first, then `then`. Only when the microtask queue is empty does the timer run.',
        question: 'What is the final log?', options: ['handle start, sync end, handle end, then, timer', 'handle start, handle end, sync end, then, timer', 'timer, handle start, sync end, handle end, then'], answer: 0 },
      { text: 'Final order: `handle start`, `sync end`, `handle end`, `then`, `timer`. Three rules did all the work: an async function runs synchronously until its first `await`; microtasks run in the order they were queued; timers wait until microtasks are drained.' },
    ],
    hints: ['Sync first, then microtasks in queue order, then timers.'],
    explanation: 'Tracing async code is a queue exercise. Writing down when each callback is queued, not where it appears in the file, gives the right order every time.',
  }),
  stepsEx({
    slug: 'worked-lab-invariant-review', title: 'Reviewing against an invariant', skills: ['code-reading', 'version-control'],
    prompt: 'A PR adds `removeAt(list, value)` to a module whose header says: "Invariant: every list in this module is sorted ascending with no duplicates."\n\n```js\nexport function removeAt(list, value) {\n  const i = list.indexOf(value);\n  list[i] = list[list.length - 1];\n  list.pop();\n  return list;\n}\n```',
    steps: [
      { text: 'Start from the invariant, not the code. Every function in the module may assume sorted, duplicate-free input and must leave its output the same way.',
        question: 'Does `removeAt([1, 3, 5, 7], 3)` keep the list sorted?', options: ['No, it gives [1, 7, 5]', 'Yes, it gives [1, 5, 7]', 'It throws'], answer: 0 },
      { text: 'The "swap with last, then pop" trick is fast, but it moves 7 into the middle: `[1, 7, 5]`. Every binary search in the module will now misbehave.',
        question: 'What happens for a value that is not in the list, such as `removeAt([1, 3], 9)`?', options: ['indexOf is -1: it writes list[-1] and pops 3', 'Nothing changes, because 9 is not in the list', 'It throws a RangeError for the missing value'], answer: 0 },
      { text: '`indexOf` returns -1, the assignment creates a junk `"-1"` property, and `pop` removes 3, a value that was never asked for. Two bugs, both found by reading against the contract.',
        question: 'Which review comment helps most?', options: ['Quote the invariant, show both inputs, propose a fix', '"Please add more comments explaining the loop."', '"LGTM, the tests pass on my machine."'], answer: 0 },
      { text: 'A strong comment cites the module\'s own rule, gives concrete inputs and outputs, and proposes a fix that keeps the invariant: find the index, return early when missing, and `splice` it out so order is preserved. Ask for tests for both cases too.' },
    ],
    hints: ['Check each line against the module\'s stated invariant.'],
    explanation: 'An invariant turns review into a checklist. The swap-and-pop removal is a fine idiom for unordered data, but this module promised sorted lists, so it is a bug here.',
  }),
  stepsEx({
    slug: 'worked-lab-safe-refactor', title: 'A refactor caught by its tests', skills: ['code-reading', 'testing'],
    prompt: 'You want to flatten this nested function with guard clauses.\n\n```js\nfunction discountFor(user, total) {\n  if (user.vip) {\n    return 0.2;\n  } else {\n    if (total > 10000) {\n      return 0.1;\n    } else {\n      return 0;\n    }\n  }\n}\n```',
    steps: [
      { text: 'Before changing anything, pin current behavior with characterization tests: a VIP with a small total, a VIP with a large total, a regular user with a large total, a regular user at exactly 10000.',
        question: 'What should the test for a VIP with a total of 20000 expect?', options: ['0.2', '0.1', '0.3'], answer: 0 },
      { text: 'The VIP check comes first, so a VIP always gets 0.2, even with a large total. Now you write the flat version:\n\n```js\nfunction discountFor(user, total) {\n  if (total > 10000) return 0.1;\n  if (user.vip) return 0.2;\n  return 0;\n}\n```',
        question: 'Which test fails?', options: ['VIP with a large total: it now gets 0.1', 'A regular user at exactly 10000', 'None; the two versions are equivalent'], answer: 0 },
      { text: 'Swapping the order of early returns changed the priority: a large-total VIP now hits the first guard and gets 0.1. The characterization test caught it before review.',
        question: 'What is the correct flat version?', options: ['`user.vip` first, then `total > 10000`, else 0', 'Combine both checks into one condition with `&&`', 'Keep the swapped order and update the failing test'], answer: 0 },
      { text: 'Guards keep the original nesting order:\n\n```js\nfunction discountFor(user, total) {\n  if (user.vip) return 0.2;\n  if (total > 10000) return 0.1;\n  return 0;\n}\n```\n\nAll four tests pass. Updating the test instead would have quietly changed what VIPs pay.' },
    ],
    hints: ['In a chain of early returns, order is priority.'],
    explanation: 'The refactor looked obviously equivalent and was not. Characterization tests written first turned a silent pricing change into a red test, which is the whole point of refactoring under tests.',
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
