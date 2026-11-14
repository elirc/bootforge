import { retrieve, lesson, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';

// ---------- Lesson: warmup bridge (re-tests js-fundamentals) ----------

const warmupLesson = lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
## Before collections: the fundamentals you will lean on

This course is about arrays and objects, but almost every exercise depends on four skills from **JavaScript Fundamentals**. This short warmup checks them so a gap shows up here rather than halfway through a reduce.

1. **Values and \`typeof\`.** You need to tell an array from an object (\`Array.isArray\`, since \`typeof [] === 'object'\`) and \`null\` from a missing value.
2. **Truthiness and defaults.** \`||\` replaces every falsy value, while \`??\` replaces only \`null\` and \`undefined\`. When you count items, a stock level of \`0\` is real data.
3. **Conditionals and loops.** Every array method you are about to learn (\`filter\`, \`find\`, \`reduce\`) is a named version of a loop with an \`if\` inside.
4. **Functions as values and closures.** Callbacks are functions passed as arguments, and factories return functions that remember their variables.

### Worked example

\`\`\`js
function countInStock(items) {
  let count = 0;                 // accumulator: let, because it is reassigned
  for (const item of items) {    // visit every element in order
    if ((item.stock ?? 0) > 0) { // missing stock counts as 0, a real 0 stays 0
      count += 1;
    }
  }
  return count;
}
countInStock([{ stock: 3 }, { stock: 0 }, {}]); // 1
\`\`\`

Line by line: the accumulator starts at 0, the loop visits each item, \`??\` supplies a default only when \`stock\` is missing, and the \`if\` decides whether to count the item. Next lesson, \`items.filter((i) => (i.stock ?? 0) > 0).length\` will say the same thing in one line.

### Common mistakes

- Using \`||\` for defaults when \`0\` or \`''\` is valid data.
- Checking \`typeof x === 'array'\`, which is never true.
- Returning from inside a loop too early, so only the first element is ever checked.
`,
  [
    quiz({
      slug: 'quiz-array-check',
      title: 'Spotting an array',
      prompt: 'Which expression is `true` for the empty array `[]`?',
      options: ["typeof [] === 'array'", 'Array.isArray([])', '!![] === false', "[] === []"],
      answer: 1,
      skills: ['type-narrowing'],
      hints: ['typeof reports arrays as a more general kind of value.'],
      explanation:
        "`typeof []` is `'object'`, so the first option is never true. Every array, even an empty one, is truthy, so `!![]` is `true`. Two separate array literals are different objects, so `[] === []` is false. `Array.isArray` is the reliable check, and you will use it whenever data could be either a list or a single record.",
    }),
    outputEx({
      slug: 'output-defaults-in-loop',
      title: 'Defaults inside a loop',
      code: code`
        const counts = [0, 2, null];
        for (const c of counts) {
          console.log(c ?? 'none', c || 'none');
        }
      `,
      skills: ['crud-validation'],
      hints: ['`??` only replaces null and undefined. `||` replaces every falsy value.'],
      explanation:
        'For `0`, `??` keeps the 0 (it is not nullish) while `||` replaces it because 0 is falsy. For `2`, both keep it. For `null`, both fall back to `\'none\'`. When counts and quantities can legitimately be zero, `??` is the default operator you want.',
    }),
    pureFnEx({
      slug: 'count-passing',
      title: 'Count with a loop',
      prompt:
        'Export `countPassing(scores, min)` that returns how many numbers in `scores` are greater than or equal to `min`. Use a `for...of` loop and an `if`; no array methods yet.',
      fn: 'countPassing',
      cases: [
        { args: [[50, 70, 90], 70], expect: 2 },
        { args: [[], 10], expect: 0 },
        { args: [[1, 2, 3], 4], expect: 0 },
        { args: [[5, 5], 5], expect: 2 },
      ],
      difficulty: 1,
      skills: ['data-transformation'],
      starter: 'export function countPassing(scores, min) {\n  // your code here\n}\n',
      solution: code`
        export function countPassing(scores, min) {
          let count = 0;
          for (const s of scores) {
            if (s >= min) count += 1;
          }
          return count;
        }
      `,
      hints: ['Start a counter at 0 and add one each time the condition holds.', 'Use `>=`, because a score equal to `min` passes.'],
      explanation:
        'This loop-with-a-condition is exactly what `filter(...).length` does. Writing it by hand once makes the method versions easy to read. The `>=` boundary matters: the last case shows that scores equal to `min` count.',
    }),
    pureFnEx({
      slug: 'first-long-name',
      title: 'Early return from a loop',
      prompt:
        'Export `firstLongName(names, len)` returning the FIRST string in `names` whose length is greater than `len`, or `null` if none is. Return as soon as you find it.',
      fn: 'firstLongName',
      cases: [
        { args: [['Al', 'Grace', 'Barbara'], 3], expect: 'Grace' },
        { args: [['Al', 'Bo'], 5], expect: null },
        { args: [[], 0], expect: null },
        { args: [['abc', 'abcd'], 3], expect: 'abcd' },
      ],
      difficulty: 1,
      skills: ['data-transformation'],
      starter: 'export function firstLongName(names, len) {\n  // your code here\n}\n',
      solution: code`
        export function firstLongName(names, len) {
          for (const name of names) {
            if (name.length > len) return name;
          }
          return null;
        }
      `,
      hints: ['`return` inside the loop stops it immediately.', 'The `return null` belongs AFTER the loop, not in an else branch.'],
      explanation:
        'Returning inside the loop ends the search at the first match. The fallback `return null` sits after the loop so it only runs when nothing matched. Putting it in an `else` would give up after checking just the first name. This is the hand-written version of `find`.',
    }),
    pureFnEx({
      slug: 'stock-label',
      title: 'Guarded stock label',
      prompt:
        "Export `stockLabel(qty)` returning `'unknown'` when `qty` is not a number (or is NaN), `'sold out'` for 0 or less, `'low'` for 1 to 4, and `'in stock'` for 5 or more.",
      fn: 'stockLabel',
      cases: [
        { args: [0], expect: 'sold out' },
        { args: [3], expect: 'low' },
        { args: [5], expect: 'in stock' },
        { args: ['7'], expect: 'unknown' },
        { args: [null], expect: 'unknown' },
        { args: [-2], expect: 'sold out' },
        { args: [1], expect: 'low' },
      ],
      difficulty: 2,
      skills: ['type-narrowing', 'crud-validation'],
      starter: 'export function stockLabel(qty) {\n  // your code here\n}\n',
      solution: code`
        export function stockLabel(qty) {
          if (typeof qty !== 'number' || Number.isNaN(qty)) return 'unknown';
          if (qty <= 0) return 'sold out';
          if (qty < 5) return 'low';
          return 'in stock';
        }
      `,
      hints: [
        'Check the type first, as a guard clause.',
        "typeof NaN is 'number', so NaN needs its own check.",
        'Order the remaining checks from lowest to highest.',
      ],
      explanation:
        "The guard rejects non-numbers before any comparison runs. That matters because `'7' >= 5` is true after coercion, and `null <= 0` is also true. With the type settled, the ordered `if` chain needs only one bound per branch, because earlier returns already removed smaller values.",
    }),
    outputEx({
      slug: 'output-functions-in-array',
      title: 'Functions stored in an array',
      code: code`
        const double = (n) => n * 2;
        const steps = [double, (n) => n + 1, double];
        let x = 3;
        for (const step of steps) {
          x = step(x);
        }
        console.log(x);
        console.log(typeof steps[1]);
      `,
      skills: ['higher-order-functions'],
      hints: ['Apply the steps in order: double, add one, double.'],
      explanation:
        'Functions are values, so they can sit in an array and be called later. The loop applies them in order: 3 → 6 → 7 → 14. `typeof` on a function is `\'function\'`. Array methods like `map` work the same way: you hand them a function value and they call it for you.',
    }),
    codeEx({
      slug: 'make-tally',
      title: 'A tally with private state',
      prompt:
        'Export `makeTally()` returning a function `add(n)` that adds `n` to a private running total and returns the new total. Each call to `makeTally()` must create an independent tally.',
      difficulty: 2,
      skills: ['closures'],
      starter: 'export function makeTally() {\n  // your code here\n}\n',
      solution: code`
        export function makeTally() {
          let total = 0;
          return (n) => {
            total += n;
            return total;
          };
        }
      `,
      tests: [
        {
          name: 'accumulates across calls',
          code: "assert.equal(typeof mod.makeTally, 'function', 'export makeTally'); const add = mod.makeTally(); assert.equal(add(5), 5); assert.equal(add(2), 7); assert.equal(add(-1), 6);",
        },
        {
          name: 'tallies are independent',
          code: 'const a = mod.makeTally(); const b = mod.makeTally(); a(10); assert.equal(b(1), 1); assert.equal(a(0), 10);',
        },
      ],
      hints: ['Declare the total inside makeTally, not at the top of the module.', 'Return an arrow function that updates and returns that total.'],
      explanation:
        'Each call to `makeTally` creates a fresh `total` variable, and the returned arrow closes over it. Nothing outside can reach `total` except through `add`. A module-level total would make every tally share one sum, which the second test catches.',
    }),
  ]
);

// Every warm-up item retrieves a key idea of an earlier course (owner rule, opus55review/r2/rv-reinforce-a.md 4.8).
// The core items keep their place in the warm-up core; the rest are optional.
const RETRIEVES = {
  'quiz-array-check': 'js-fundamentals/values/null-undefined-typeof',
  'output-defaults-in-loop': 'js-fundamentals/control-flow/nullish-vs-or',
  'count-passing': 'js-fundamentals/control-flow/single-pass-accumulators',
  'first-long-name': 'js-fundamentals/control-flow/single-pass-accumulators',
  'stock-label': 'js-fundamentals/control-flow/guard-clauses',
  'output-functions-in-array': 'js-fundamentals/functions/pass-dont-call',
  'make-tally': 'js-fundamentals/functions/block-scope-closure'
};
const CORE = new Set(['quiz-array-check','count-passing','make-tally']);
export default {
  ...warmupLesson,
  exercises: warmupLesson.exercises.map((ex) => {
    if (!RETRIEVES[ex.id]) throw new Error(`warm-up item ${ex.id} has no key idea to retrieve`);
    return retrieve(RETRIEVES[ex.id], CORE.has(ex.id) ? { ...ex, tier: 'core' } : ex);
  }),
};
