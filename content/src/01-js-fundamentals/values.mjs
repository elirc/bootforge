import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: variables ----------

const variablesLesson = lesson(
  'variables',
  'let, const, and var',
  `
## Declaring variables

JavaScript has three ways to declare a variable — you will use two of them:

- \`const\` — the default. The binding cannot be reassigned.
- \`let\` — when you genuinely need to reassign.
- \`var\` — legacy; function-scoped and hoisted in confusing ways. Don't use it in new code.

### Worked example

\`\`\`js
const price = 25;        // can never be reassigned
let quantity = 2;        // we expect this to change
quantity = 3;            // fine
// price = 30;           // TypeError: Assignment to constant variable
const user = { name: 'Ada' };
user.name = 'Grace';     // fine! const freezes the BINDING, not the object
\`\`\`

Line by line: \`price\` is bound once and forever. \`quantity\` is declared with \`let\` because we reassign it on the next line. The last two lines show the classic gotcha: \`const\` prevents **reassignment of the variable**, not **mutation of the value**. \`user\` still points at the same object; changing a property inside it is allowed.

### Common mistakes

- Using \`let\` everywhere "just in case". Default to \`const\`; it documents intent.
- Thinking \`const\` makes objects immutable. It doesn't — use \`Object.freeze\` if you need that.
`,
  [
    quiz({
      slug: 'quiz-const-reassign',
      prompt: 'What happens when you run:\n```js\nconst x = 1;\nx = 2;\n```',
      options: [
        '`x` becomes 2',
        'A `TypeError` is thrown at runtime',
        '`x` stays 1 and the assignment is silently ignored',
        'A syntax error at parse time',
      ],
      answer: 1,
      explanation:
        'Reassigning a `const` binding throws `TypeError: Assignment to constant variable` at runtime. It is not a parse-time syntax error, and it is never silently ignored: the TypeError is thrown in strict code (such as modules) and in sloppy-mode scripts alike.',
    }),
    quiz({
      slug: 'quiz-const-mutate',
      prompt:
        'Which line throws?\n```js\nconst cart = [];\ncart.push("apple");   // A\ncart = ["banana"];    // B\n```',
      options: ['Line A', 'Line B', 'Both', 'Neither'],
      answer: 1,
      explanation:
        '`const` locks the *binding*, not the value. `push` mutates the array `cart` already points to — allowed. Line B rebinds `cart` to a new array — that reassignment throws.',
    }),
    outputEx({
      slug: 'output-let-reassign',
      code: code`
        let score = 10;
        score = score + 5;
        let bonus = score * 2;
        console.log(score);
        console.log(bonus);
      `,
      explanation:
        '`score` starts at 10, is reassigned to 15, then `bonus` is computed from the *current* value of `score` (15 × 2 = 30). Reassignment replaces the value; later reads see the new one.',
    }),
    ...variants(
      [
        { slug: 'swap', title: 'Swap two values', fn: 'swap', desc: 'returns the two-element array `[b, a]` — the inputs swapped', cases: [{ args: [1, 2], expect: [2, 1] }, { args: ['x', 'y'], expect: ['y', 'x'] }, { args: [0, 0], expect: [0, 0] }], sol: 'export function swap(a, b) {\n  return [b, a];\n}', hint: 'Return a new array literal with the arguments in reverse order.', why: 'Returning `[b, a]` builds a brand-new array whose first element is the second argument. No temporary variable is needed because the arguments are already independent bindings.' },
        { slug: 'increment', title: 'Increment a counter', fn: 'increment', desc: 'returns the number plus one', cases: [{ args: [0], expect: 1 }, { args: [41], expect: 42 }, { args: [-1], expect: 0 }], sol: 'export function increment(n) {\n  return n + 1;\n}', hint: 'One expression: the parameter plus one.', why: 'Numbers are passed by value, so `n + 1` computes a new number and returns it; the caller’s variable is untouched.' },
        { slug: 'double-then-add', title: 'Double then add ten', fn: 'doubleThenAddTen', desc: 'doubles the number, then adds 10', cases: [{ args: [5], expect: 20 }, { args: [0], expect: 10 }, { args: [-5], expect: 0 }], sol: 'export function doubleThenAddTen(n) {\n  const doubled = n * 2;\n  return doubled + 10;\n}', hint: 'Store the doubled value in a `const`, then return it plus 10.', why: 'Breaking the computation into a named `const` makes each step readable and gives the intermediate value a meaningful name. `(n * 2) + 10` in one line is equally correct.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 1,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'fix-const-bug',
      title: 'Fix the reassignment bug',
      prompt:
        'This code throws when run. Fix it by changing **only the declarations** (keep the logic identical) so `nextLevel` computes correctly.',
      difficulty: 2,
      starter: code`
        export function nextLevel(xp) {
          const level = 1;
          const threshold = 100;
          while (xp >= threshold) {
            xp = xp - threshold;
            level = level + 1;        // throws!
            threshold = threshold * 2; // throws!
          }
          return level;
        }
      `,
      solution: code`
        export function nextLevel(xp) {
          let level = 1;
          let threshold = 100;
          while (xp >= threshold) {
            xp = xp - threshold;
            level = level + 1;
            threshold = threshold * 2;
          }
          return level;
        }
      `,
      tests: [
        { name: 'nextLevel(50) → 1', code: "assert.equal(typeof mod.nextLevel, 'function', 'export nextLevel'); assert.equal(mod.nextLevel(50), 1);" },
        { name: 'nextLevel(100) → 2', code: 'assert.equal(mod.nextLevel(100), 2);' },
        { name: 'nextLevel(300) → 3', code: 'assert.equal(mod.nextLevel(300), 3);' },
        { name: 'nextLevel(0) → 1', code: 'assert.equal(mod.nextLevel(0), 1);' },
      ],
      hints: [
        'Which variables are *reassigned* inside the loop?',
        'Any variable that gets a new value after declaration must be `let`, not `const`.',
      ],
      explanation:
        '`level` and `threshold` are both reassigned inside the loop, so they must be declared with `let`. The parameter `xp` is already reassignable. This is the practical rule: write `const`, and the moment you need to reassign, switch that one declaration to `let`.',
    }),
    fnEx({
      slug: 'running-totals',
      title: 'Running totals',
      prompt:
        'Export `runningTotals(nums)` returning a NEW array where entry i is the sum of `nums[0]` through `nums[i]`, e.g. `[3, 1, 4]` → `[3, 4, 8]`. An empty array gives `[]`. Choose `const` or `let` deliberately: one binding must be reassigned, the result array must not be.',
      fn: 'runningTotals',
      cases: [
        { args: [[3, 1, 4]], expect: [3, 4, 8] },
        { args: [[]], expect: [] },
        { args: [[5]], expect: [5] },
        { args: [[2, -2, 7]], expect: [2, 0, 7] },
      ],
      difficulty: 2,
      skills: ['data-transformation'],
      reviewOf: 'js-fundamentals/values/variables/shadowing-challenge',
      starter: 'export function runningTotals(nums) {\n  // your code here\n}\n',
      solution: code`
        export function runningTotals(nums) {
          const totals = [];
          let sum = 0;
          for (const n of nums) {
            sum = sum + n;
            totals.push(sum);
          }
          return totals;
        }
      `,
      hints: [
        'Keep a running sum that changes on every iteration — that one needs `let`.',
        'The result array is only pushed to, never reassigned, so it can be `const`.',
      ],
      explanation:
        'Two bindings, two different jobs: `sum` is reassigned each pass so it must be `let`, while `totals` is mutated with push but never rebound, so `const` is correct. This is the same declaration judgment as the countdown challenge, but the reassigned value is an accumulator rather than a loop counter.',
    }),
    codeEx({
      slug: 'shadowing-challenge',
      title: 'Block scope challenge',
      prompt:
        'Export a function `countDown(n)` that returns an array counting down from `n` to 1 (e.g. `countDown(3)` → `[3, 2, 1]`). Use a loop. For `n <= 0` return an empty array.',
      difficulty: 3,
      starter: 'export function countDown(n) {\n  // your code here\n}\n',
      solution: code`
        export function countDown(n) {
          const result = [];
          for (let i = n; i >= 1; i--) {
            result.push(i);
          }
          return result;
        }
      `,
      tests: [
        { name: 'countDown(3) → [3,2,1]', code: "assert.equal(typeof mod.countDown, 'function', 'export countDown'); assert.deepStrictEqual(mod.countDown(3), [3, 2, 1]);" },
        { name: 'countDown(1) → [1]', code: 'assert.deepStrictEqual(mod.countDown(1), [1]);' },
        { name: 'countDown(0) → []', code: 'assert.deepStrictEqual(mod.countDown(0), []);' },
        { name: 'countDown(-5) → []', code: 'assert.deepStrictEqual(mod.countDown(-5), []);' },
      ],
      hints: [
        'Start a `for` loop at `n` and decrement while `i >= 1`.',
        'Declare the result array with `const` — you mutate it with push, never reassign it.',
      ],
      explanation:
        'The accumulator `result` is `const` (mutated, never reassigned) while the loop counter `i` is `let` inside the `for` head — each is the loosest declaration that still works. Looping from `n` down to 1 handles `n <= 0` for free: the condition is false immediately, so the empty array is returned.',
    }),
  ]
);

// ---------- Lesson: primitive types ----------

const typesLesson = lesson(
  'primitive-types',
  'Primitive Types & typeof',
  `
## The seven primitives (and the one weird operator)

JavaScript values are either **primitives** or **objects**. The primitives: \`string\`, \`number\`, \`boolean\`, \`undefined\`, \`null\`, \`bigint\`, \`symbol\`. Everything else — arrays, functions, plain objects — is an object.

\`typeof\` tells you what you're holding:

\`\`\`js
typeof 'hi'        // 'string'
typeof 42          // 'number'
typeof true        // 'boolean'
typeof undefined   // 'undefined'
typeof null        // 'object'   ← famous historical bug, kept forever
typeof []          // 'object'   ← arrays are objects; use Array.isArray
typeof (() => {})  // 'function' ← the one non-primitive with its own typeof
\`\`\`

### Worked example: a type guard

\`\`\`js
function describe(value) {
  if (value === null) return 'null';          // check null FIRST
  if (Array.isArray(value)) return 'array';   // before typeof === 'object'
  return typeof value;
}
\`\`\`

Order matters: \`null\` and arrays both report \`'object'\` from \`typeof\`, so you must test for them explicitly before falling back to \`typeof\`.

### Common mistakes

- \`typeof x === 'null'\` — never true. Compare \`x === null\` directly.
- Using \`typeof\` to detect arrays. Use \`Array.isArray\`.
`,
  [
    quiz({
      slug: 'quiz-typeof-null',
      skills: ['type-narrowing'],
      prompt: 'What does `typeof null` evaluate to?',
      options: ["`'null'`", "`'object'`", "`'undefined'`", 'It throws'],
      answer: 1,
      explanation:
        "`typeof null` returns `'object'` — a bug from JavaScript's first implementation that can never be fixed without breaking the web. Check for null with `value === null`.",
    }),
    quiz({
      slug: 'quiz-typeof-array',
      skills: ['type-narrowing'],
      prompt: 'How do you reliably check that `v` is an array?',
      options: ["`typeof v === 'array'`", '`Array.isArray(v)`', "`v instanceof 'Array'`", '`v.isArray()`'],
      answer: 1,
      explanation:
        "`typeof` reports `'object'` for arrays, so there is no `'array'` result. `Array.isArray(v)` is the standard, cross-realm-safe check.",
    }),
    outputEx({
      slug: 'output-typeof-chain',
      skills: ['type-narrowing'],
      code: code`
        console.log(typeof 'hello');
        console.log(typeof 99);
        console.log(typeof undefined);
        console.log(typeof null);
        console.log(typeof {});
      `,
      explanation:
        "Strings, numbers and undefined report themselves. The surprises: `typeof null` is `'object'` (historical bug) and plain objects are also `'object'` — which is why null checks must come before object checks.",
    }),
    ...variants(
      [
        { slug: 'is-string', skills: ['type-narrowing'], fn: 'isString', type: 'string', cases: [{ args: ['hi'], expect: true }, { args: [42], expect: false }, { args: [''], expect: true }] },
        { slug: 'is-number', skills: ['type-narrowing'], fn: 'isNumber', type: 'number', cases: [{ args: [3.14], expect: true }, { args: ['3.14'], expect: false }, { args: [0], expect: true }] },
        { slug: 'is-boolean', skills: ['type-narrowing'], fn: 'isBoolean', type: 'boolean', cases: [{ args: [false], expect: true }, { args: [0], expect: false }, { args: [true], expect: true }] },
        { slug: 'is-undefined', skills: ['type-narrowing'], fn: 'isUndefined', type: 'undefined', cases: [{ args: [null], expect: false }, { args: ['undefined'], expect: false }] },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: `Type check: ${p.type}`,
          prompt: `Export a function \`${p.fn}(v)\` that returns \`true\` when \`v\` is a ${p.type} primitive, else \`false\`. Use \`typeof\`.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 1,
          starter: `export function ${p.fn}(v) {\n  // your code here\n}\n`,
          solution: `export function ${p.fn}(v) {\n  return typeof v === '${p.type}';\n}`,
          hints: [`Compare \`typeof v\` against the string \`'${p.type}'\`.`],
          explanation: `\`typeof\` returns a *string*, so the check is a string comparison: \`typeof v === '${p.type}'\`. The result of \`===\` is already a boolean, so you return the comparison directly — no if/else needed.`,
        })
    ),
    fnEx({
      slug: 'is-undefined-extra',
      skills: ['type-narrowing'],
      title: 'undefined vs null',
      prompt:
        'Export `isMissing(v)` that returns `true` when `v` is either `null` **or** `undefined`, and `false` for everything else (including `0`, `""`, `false`, and `NaN`).',
      fn: 'isMissing',
      cases: [
        { args: [null], expect: true },
        { args: [0], expect: false },
        { args: [''], expect: false },
        { args: [false], expect: false },
      ],
      difficulty: 2,
      starter: 'export function isMissing(v) {\n  // your code here\n}\n',
      solution: code`
        export function isMissing(v) {
          return v === null || v === undefined;
        }
      `,
      hints: [
        'Two strict comparisons joined with `||` — or one loose one…',
        'Fun fact: `v == null` is the single case where `==` is idiomatic: it matches exactly null and undefined.',
      ],
      explanation:
        'Strict equality against each of the two "missing" values is the explicit version. The idiomatic shortcut is `v == null`, the one place loose equality is conventionally accepted, because `==` considers `null` and `undefined` equal to each other and to nothing else — crucially NOT to `0`, `""`, or `false`.',
    }),
    fnEx({
      slug: 'describe-value',
      skills: ['type-narrowing'],
      reviewOf: 'js-fundamentals/values/primitive-types/safe-type-report',
      title: 'Describe any value',
      prompt:
        "Export `describe(v)` returning: `'null'` for null, `'array'` for arrays, otherwise whatever `typeof v` returns.",
      fn: 'describe',
      cases: [
        { args: [null], expect: 'null' },
        { args: [[1, 2]], expect: 'array' },
        { args: ['x'], expect: 'string' },
        { args: [5], expect: 'number' },
        { args: [{}], expect: 'object' },
      ],
      difficulty: 2,
      starter: 'export function describe(v) {\n  // your code here\n}\n',
      solution: code`
        export function describe(v) {
          if (v === null) return 'null';
          if (Array.isArray(v)) return 'array';
          return typeof v;
        }
      `,
      hints: [
        'Handle the two special cases before the general one.',
        'Both null and arrays would otherwise fall into typeof’s "object" bucket.',
      ],
      explanation:
        "The two values `typeof` lies about (null and arrays both say `'object'`) are peeled off first with precise checks; everything else is delegated to `typeof`. Guard-clause ordering like this — most specific first — is the standard shape for classification functions.",
    }),
    codeEx({
      slug: 'safe-type-report',
      skills: ['type-narrowing', 'data-transformation'],
      title: 'Challenge: type census',
      prompt:
        'Export `typeCensus(values)` that takes an array and returns an object counting values by `describe`-style type, e.g. `typeCensus([1, "a", null, 2])` → `{ number: 2, string: 1, null: 1 }`. Treat arrays as `"array"` and null as `"null"`.',
      difficulty: 3,
      starter: 'export function typeCensus(values) {\n  // your code here\n}\n',
      solution: code`
        export function typeCensus(values) {
          const counts = {};
          for (const v of values) {
            let kind;
            if (v === null) kind = 'null';
            else if (Array.isArray(v)) kind = 'array';
            else kind = typeof v;
            counts[kind] = (counts[kind] ?? 0) + 1;
          }
          return counts;
        }
      `,
      tests: [
        { name: 'mixed census', code: "assert.equal(typeof mod.typeCensus, 'function', 'export typeCensus'); assert.deepStrictEqual(mod.typeCensus([1, 'a', null, 2]), { number: 2, string: 1, null: 1 });" },
        { name: 'arrays counted as array', code: "assert.deepStrictEqual(mod.typeCensus([[1], [2], {}]), { array: 2, object: 1 });" },
        { name: 'empty input → empty object', code: 'assert.deepStrictEqual(mod.typeCensus([]), {});' },
      ],
      hints: [
        'Loop over the values; classify each one like `describe` did.',
        'Increment with `counts[kind] = (counts[kind] ?? 0) + 1` so the first hit starts from 0.',
      ],
      explanation:
        'This combines classification with the counting-into-an-object pattern you will use constantly in CRUD code (grouping rows, tallying statuses). `counts[kind] ?? 0` handles the first occurrence of each type: property access on a missing key gives `undefined`, and `?? 0` turns that into a starting count.',
    }),
  ]
);

// ---------- Lesson: numbers & math ----------

const numbersLesson = lesson(
  'numbers-math',
  'Numbers, Math, and Floating Point',
  `
## One number type (mostly)

JavaScript has a single \`number\` type: 64-bit IEEE-754 floating point. Integers and decimals are the same type, which is convenient right up until it isn't:

\`\`\`js
0.1 + 0.2            // 0.30000000000000004
(0.1 + 0.2) === 0.3  // false!
\`\`\`

### Worked example: money

Never store money as fractional dollars. Store **integer cents** and format at the edge:

\`\`\`js
const priceCents = 1999;                      // $19.99
const total = priceCents * 3;                 // 5997 — exact
const display = (total / 100).toFixed(2);     // '59.97' — string for display
\`\`\`

\`toFixed(2)\` returns a **string**, which is fine: by the time you format, you are done doing math.

### The toolbox

- \`Math.round / floor / ceil\` — nearest / down / up
- \`Math.min(...arr)\` / \`Math.max(...arr)\` — spread an array in
- \`Math.abs\`, \`Math.trunc\`, \`n % m\` (remainder, sign follows the left operand)
- \`Number.parseInt(s, 10)\`, \`Number.parseFloat(s)\`, \`Number(s)\` — string → number
- \`Number.isInteger(n)\`, \`Number.isNaN(n)\` — the safe checks

### Common mistakes

- \`parseInt\` without a radix on user input.
- Comparing floats with \`===\` after arithmetic. Compare against an epsilon, or work in integers.
- \`NaN === NaN\` is \`false\` — use \`Number.isNaN\`.
`,
  [
    quiz({
      slug: 'quiz-float',
      prompt: 'What is `0.1 + 0.2 === 0.3`?',
      options: ['`true`', '`false`', '`NaN`', 'It throws'],
      answer: 1,
      explanation:
        '0.1 and 0.2 have no exact binary representation; their sum is 0.30000000000000004. For money, work in integer cents; for science, compare with a tolerance (epsilon).',
    }),
    quiz({
      slug: 'quiz-nan',
      skills: ['type-narrowing'],
      prompt: 'Which expression reliably checks whether `x` is `NaN`?',
      options: ['`x === NaN`', '`Number.isNaN(x)`', '`x == NaN`', "`typeof x === 'NaN'`"],
      answer: 1,
      explanation:
        'NaN is the only JavaScript value not equal to itself, so `x === NaN` is always false. `Number.isNaN(x)` checks without coercion (unlike the global `isNaN`, which coerces strings first).',
    }),
    outputEx({
      slug: 'output-intdiv',
      code: code`
        console.log(7 % 3);
        console.log(Math.floor(7 / 3));
        console.log(Math.round(2.5));
        console.log(Math.round(-2.5));
      `,
      difficulty: 2,
      hints: ['Math.round goes to the *nearest* integer, and halves round toward +∞ in JS.'],
      explanation:
        'Remainder: 7 = 2×3 + 1 → 1. Integer division: floor(2.33) → 2. The tricky pair: JS `Math.round` rounds halves toward positive infinity, so 2.5 → 3 but −2.5 → −2 (not −3).',
    }),
    ...variants(
      [
        { slug: 'cents-to-display', fn: 'centsToDisplay', desc: "converts integer cents to a display string with two decimals, e.g. `1999` → `'19.99'`", cases: [{ args: [1999], expect: '19.99' }, { args: [5], expect: '0.05' }, { args: [100], expect: '1.00' }], sol: "export function centsToDisplay(cents) {\n  return (cents / 100).toFixed(2);\n}", nudge: "Convert cents to whole units first, then format with exactly two decimal places.", hint: 'Divide by 100, then `toFixed(2)`.', why: '`toFixed(2)` pads and rounds to exactly two decimals and returns a string — ideal at the display edge. The arithmetic stays in integers until this final step, so no float drift can accumulate.' },
        { slug: 'total-cents', reviewOf: 'js-fundamentals/values/numbers-math/price-breakdown', fn: 'totalCents', desc: 'takes unit price in cents and a quantity, returns the exact total in cents', cases: [{ args: [1999, 3], expect: 5997 }, { args: [1, 0], expect: 0 }, { args: [250, 4], expect: 1000 }], sol: 'export function totalCents(priceCents, qty) {\n  return priceCents * qty;\n}', nudge: "Keep everything in cents; no division is needed.", hint: 'Integer times integer is exact (within safe-integer range).', why: 'Because both operands are integers, the product is exact — IEEE-754 represents all integers up to 2⁵³ − 1 precisely. This is the whole argument for storing money in cents.' },
        { slug: 'clamp', skills: ['crud-validation'], fn: 'clamp', desc: 'clamps `n` into the inclusive range `[min, max]` (args: n, min, max)', cases: [{ args: [5, 0, 10], expect: 5 }, { args: [-3, 0, 10], expect: 0 }, { args: [99, 0, 10], expect: 10 }], sol: 'export function clamp(n, min, max) {\n  return Math.min(max, Math.max(min, n));\n}', nudge: "Values below min become min, values above max become max, and everything else is unchanged.", hint: 'Combine Math.max (to enforce the floor) and Math.min (the ceiling).', why: '`Math.max(min, n)` raises anything below the floor up to it; wrapping that in `Math.min(max, …)` caps anything above the ceiling. Clamp shows up everywhere: pagination bounds, volume sliders, scroll offsets.' },
        { slug: 'average', skills: ['data-transformation'], fn: 'average', desc: 'returns the mean of an array of numbers, and `0` for an empty array', cases: [{ args: [[2, 4, 6]], expect: 4 }, { args: [[]], expect: 0 }, { args: [[5]], expect: 5 }], sol: code`
          export function average(nums) {
            if (nums.length === 0) return 0;
            let sum = 0;
            for (const n of nums) sum += n;
            return sum / nums.length;
          }
        `, nudge: "The mean is the sum divided by the count. What should happen when the count is zero?", hint: 'Guard the empty case first — dividing by zero gives NaN, not an error.', why: 'The empty-array guard matters because `0 / 0` is `NaN` in JavaScript, not an exception — the bug would travel silently downstream. Guard first, then a simple sum-and-divide.' },
        { slug: 'parse-quantity', skills: ['crud-validation'], fn: 'parseQuantity', desc: "parses a string into a whole number with `Number.parseInt(s, 10)`; returns `1` if the result is `NaN` or less than 1, e.g. `'3'` → 3, `'abc'` → 1, `'-2'` → 1", cases: [{ args: ['3'], expect: 3 }, { args: ['abc'], expect: 1 }, { args: ['-2'], expect: 1 }, { args: ['10 items'], expect: 10 }], sol: code`
          export function parseQuantity(s) {
            const n = Number.parseInt(s, 10);
            if (Number.isNaN(n) || n < 1) return 1;
            return n;
          }
        `, nudge: "Parse first, then check the result. Both NaN and numbers below 1 fall back to 1.", hint: 'parseInt, then validate: NaN or below 1 → fall back to 1.', why: "This is the defensive-parse pattern every form handler needs: parse with an explicit radix, then validate the result (`Number.isNaN` — remember `NaN < 1` is false, so check NaN explicitly). `parseInt` reads leading digits, so `'10 items'` → 10." },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title ?? p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'approximately-equal',
      title: 'Float comparison done right',
      prompt:
        'Export `approxEqual(a, b)` that returns `true` when `a` and `b` differ by less than `1e-9`.',
      fn: 'approxEqual',
      cases: [
        { args: [0.30000000000000004, 0.3], expect: true },
        { args: [1, 2], expect: false },
        { args: [5, 5], expect: true },
      ],
      difficulty: 2,
      starter: 'export function approxEqual(a, b) {\n  // your code here\n}\n',
      solution: 'export function approxEqual(a, b) {\n  return Math.abs(a - b) < 1e-9;\n}',
      hints: ["Floating-point results such as 0.1 + 0.2 are slightly off, so compare the size of the difference instead of using ===.", 'Take the absolute difference and compare it to the tolerance.'],
      explanation:
        'Instead of asking "are they identical bit patterns?" you ask "are they within tolerance of each other?" `Math.abs(a - b)` makes the check symmetric. `1e-9` is scientific notation for 0.000000001.',
    }),
    codeEx({
      slug: 'price-breakdown',
      skills: ['data-transformation'],
      title: 'Challenge: order totals',
      prompt: code`
        Export \`orderTotal(items, taxRate)\` where \`items\` is an array of \`{ priceCents, qty }\` and \`taxRate\` is e.g. \`0.08\`.
        Return \`{ subtotalCents, taxCents, totalCents }\` where tax is **rounded to the nearest cent** with \`Math.round\`.
      `,
      difficulty: 3,
      starter: 'export function orderTotal(items, taxRate) {\n  // your code here\n}\n',
      solution: code`
        export function orderTotal(items, taxRate) {
          let subtotalCents = 0;
          for (const item of items) {
            subtotalCents += item.priceCents * item.qty;
          }
          const taxCents = Math.round(subtotalCents * taxRate);
          return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
        }
      `,
      tests: [
        {
          name: 'two items with 8% tax',
          code: "assert.equal(typeof mod.orderTotal, 'function', 'export orderTotal'); assert.deepStrictEqual(mod.orderTotal([{ priceCents: 1999, qty: 2 }, { priceCents: 500, qty: 1 }], 0.08), { subtotalCents: 4498, taxCents: 360, totalCents: 4858 });",
        },
        { name: 'empty order', code: 'assert.deepStrictEqual(mod.orderTotal([], 0.1), { subtotalCents: 0, taxCents: 0, totalCents: 0 });' },
        { name: 'tax rounds to nearest cent', code: 'assert.deepStrictEqual(mod.orderTotal([{ priceCents: 333, qty: 1 }], 0.05), { subtotalCents: 333, taxCents: 17, totalCents: 350 });' },
      ],
      hints: [
        'Sum `priceCents * qty` across items first.',
        'Tax: `Math.round(subtotal * rate)` — round once, at the end, never per item.',
      ],
      explanation:
        'All arithmetic stays in integer cents except one controlled multiplication by the tax rate, which is immediately rounded back to an integer. Rounding exactly once (on the subtotal, not per line item) is standard practice — per-item rounding can drift a cent from what an auditor computes.',
    }),
  ]
);

// ---------- Lesson: strings ----------

const stringsLesson = lesson(
  'strings',
  'Strings & Template Literals',
  `
## Strings

Strings are immutable: every "modification" produces a new string. Three quote styles — \`'single'\`, \`"double"\`, and \`\\\`backticks\\\`\` (template literals). Prefer template literals when interpolating:

\`\`\`js
const name = 'Ada';
const greeting = \`Hello, \${name}! You have \${2 + 3} messages.\`;
// 'Hello, Ada! You have 5 messages.'
\`\`\`

### The methods you will actually use

\`\`\`js
'  hi  '.trim()                 // 'hi'
'abc'.toUpperCase()             // 'ABC'
'hello'.includes('ell')         // true
'hello'.slice(1, 3)             // 'el'   (end exclusive; negatives from the end)
'a,b,c'.split(',')              // ['a', 'b', 'c']
['a', 'b'].join(' - ')          // 'a - b'
'hello'.replaceAll('l', 'L')    // 'heLLo'
'7'.padStart(3, '0')            // '007'
'abc'.at(-1)                    // 'c'
\`\`\`

### Worked example: a slug function

\`\`\`js
function slugify(title) {
  return title
    .trim()                      // kill outer whitespace first
    .toLowerCase()               // normalize case
    .replaceAll(' ', '-');       // spaces → dashes
}
slugify('  Hello World  ')       // 'hello-world'
\`\`\`

Each step returns a **new** string, so the calls chain naturally. Order matters: trim before replacing spaces, or the outer spaces become stray dashes.

### Common mistakes

- \`str.replace('a', 'b')\` only replaces the **first** occurrence — use \`replaceAll\`.
- Forgetting \`slice\`'s end index is exclusive.
- Comparing user input without \`.trim().toLowerCase()\` normalization.
`,
  [
    quiz({
      slug: 'quiz-immutable',
      prompt:
        'After running:\n```js\nlet s = "hello";\ns.toUpperCase();\nconsole.log(s);\n```\nwhat prints?',
      options: ['`HELLO`', '`hello`', '`Hello`', 'undefined'],
      answer: 1,
      explanation:
        'Strings are immutable — `toUpperCase()` returns a NEW string and the original is unchanged. Since the return value is discarded, `s` still holds `"hello"`. You must assign: `s = s.toUpperCase()`.',
    }),
    outputEx({
      slug: 'output-slice',
      code: code`
        const s = 'javascript';
        console.log(s.slice(0, 4));
        console.log(s.slice(4));
        console.log(s.slice(-6));
        console.log(s.at(-1));
      `,
      difficulty: 2,
      hints: ['slice(start, end) — end is exclusive. Negative indexes count from the end.'],
      explanation:
        "`slice(0, 4)` takes indexes 0-3 → 'java'. `slice(4)` goes to the end → 'script'. `slice(-6)` starts six from the end → 'script'. `at(-1)` is the last character → 't'.",
    }),
    ...variants(
      [
        { slug: 'shout', fn: 'shout', desc: "upper-cases the text and appends '!', e.g. `'hi'` → `'HI!'`", cases: [{ args: ['hi'], expect: 'HI!' }, { args: [''], expect: '!' }, { args: ['Stop'], expect: 'STOP!' }], sol: "export function shout(s) {\n  return s.toUpperCase() + '!';\n}", nudge: "Two steps: change the case, then add the punctuation.", hint: 'toUpperCase, then concatenate.', why: 'Method call then concatenation. `toUpperCase()` returns a new string; `+` joins it with the literal. A template literal works identically.' },
        { slug: 'initials', skills: ['data-transformation'], fn: 'initials', desc: "returns the upper-case initials of a two-word name, e.g. `'ada lovelace'` → `'AL'`", cases: [{ args: ['ada lovelace'], expect: 'AL' }, { args: ['grace hopper'], expect: 'GH' }, { args: ['Mary jane'], expect: "MJ", label: "mixed-case input" }], sol: code`
          export function initials(name) {
            const parts = name.split(' ');
            return (parts[0][0] + parts[1][0]).toUpperCase();
          }
        `, nudge: "Get the two words, take the first letter of each, and make the result upper case.", hint: "Split on the space, take each word's first character.", why: '`split` turns the string into an array of words; indexing `[0]` on each word gives its first character; upper-casing once at the end handles both letters together.' },
        { slug: 'mask-email', fn: 'maskEmail', desc: "masks everything before the @ except the first character, e.g. `'ada@example.com'` → `'a**@example.com'` (one `*` per hidden character)", cases: [{ args: ['ada@example.com'], expect: 'a**@example.com' }, { args: ['bob@x.io'], expect: 'b**@x.io' }, { args: ['b@x.io'], expect: "b@x.io", label: "one-character local part" }], sol: code`
          export function maskEmail(email) {
            const at = email.indexOf('@');
            const local = email.slice(0, at);
            return local[0] + '*'.repeat(local.length - 1) + email.slice(at);
          }
        `, nudge: "Only the part before the @ changes; keep its first character and replace the rest with one '*' each.", hint: 'Find the @ with indexOf, slice the local part, rebuild with "*".repeat(...).', why: "Three-part rebuild: first char, `'*'.repeat(n)` for the hidden chars, then the untouched `@domain` tail via `slice(at)`. `repeat` is the clean way to generate n copies of a character." },
        { slug: 'count-char', skills: ['data-transformation'], fn: 'countChar', desc: 'counts occurrences of character `c` in string `s` (args: s, c)', cases: [{ args: ['banana', 'a'], expect: 3 }, { args: ['hello', 'z'], expect: 0 }, { args: ['', 'x'], expect: 0 }], sol: code`
          export function countChar(s, c) {
            let count = 0;
            for (const ch of s) {
              if (ch === c) count++;
            }
            return count;
          }
        `, nudge: "Walk the string one character at a time and count the matches.", hint: 'Loop over the string with for...of and compare each character.', why: 'Strings are iterable, so `for...of` visits each character. An alternative one-liner is `s.split(c).length - 1` — splitting on a character produces one more piece than there are separators.' },
        { slug: 'title-case', skills: ['data-transformation'], fn: 'titleCase', desc: "capitalizes the first letter of each space-separated word, lower-casing the rest, e.g. `'hello world'` → `'Hello World'`", cases: [{ args: ['hello world'], expect: 'Hello World' }, { args: ['JAVASCRIPT'], expect: 'Javascript' }, { args: ['hELLO wORLD again'], expect: "Hello World Again", label: "mixed case, three words" }], sol: code`
          export function titleCase(s) {
            return s
              .toLowerCase()
              .split(' ')
              .map((w) => (w.length ? w[0].toUpperCase() + w.slice(1) : w))
              .join(' ');
          }
        `, nudge: "Each word gets an upper-case first letter and a lower-case rest. Work word by word.", hint: 'Lowercase everything, split into words, fix each word, join back.', why: 'The split→map→join pipeline is THE string transformation pattern: turn the string into pieces, transform each piece, reassemble. The `w.length` guard protects against double spaces producing empty words.' },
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
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'slugify',
      skills: ['crud-validation'],
      title: 'Slugify',
      prompt:
        "Export `slugify(title)`: trim, lowercase, replace each space with `-`. `'  Hello World  '` → `'hello-world'`.",
      fn: 'slugify',
      cases: [
        { args: ['  Hello World  '], expect: 'hello-world' },
        { args: ['My First Post'], expect: 'my-first-post' },
        { args: ['one'], expect: 'one' },
      ],
      difficulty: 2,
      starter: 'export function slugify(title) {\n  // your code here\n}\n',
      solution: "export function slugify(title) {\n  return title.trim().toLowerCase().replaceAll(' ', '-');\n}",
      hints: ['Chain three methods. Trim FIRST (why?).', 'replace() only does the first match — use replaceAll().'],
      explanation:
        'Order is load-bearing: trimming after replacing would leave the outer spaces converted into leading/trailing dashes. And `replaceAll` (not `replace`) is needed because titles have many spaces. You will write this exact function for every blog/CMS CRUD app.',
    }),
    fnEx({
      slug: 'menu-line',
      title: 'Dotted menu line',
      prompt:
        "Export `menuLine(item, priceCents, width)` returning a line of EXACTLY `width` characters: the item name, then dots, then the price formatted as dollars like `$2.50`. Example: `menuLine('Tea', 250, 12)` → `'Tea....$2.50'`. If the name and price leave no room, put a single dot between them anyway (the line is then longer than `width`).",
      fn: 'menuLine',
      cases: [
        { args: ['Tea', 250, 12], expect: 'Tea....$2.50' },
        { args: ['Espresso', 1099, 16], expect: 'Espresso..$10.99' },
        { args: ['Hot chocolate', 400, 10], expect: 'Hot chocolate.$4.00' },
        { args: ['Ice', 5, 10], expect: 'Ice..$0.05' },
      ],
      difficulty: 2,
      reviewOf: 'js-fundamentals/values/strings/template-receipt',
      starter: 'export function menuLine(item, priceCents, width) {\n  // your code here\n}\n',
      solution: code`
        export function menuLine(item, priceCents, width) {
          const price = '$' + (priceCents / 100).toFixed(2);
          const dots = Math.max(1, width - item.length - price.length);
          return item + '.'.repeat(dots) + price;
        }
      `,
      hints: [
        'Format the price string first; its length depends on the amount.',
        'The number of dots is whatever width remains after the name and the price.',
        "Use Math.max(1, ...) so there is always at least one dot, then '.'.repeat(n).",
      ],
      explanation:
        'Unlike the receipt challenge, the padding here depends on the formatted price, so the price must be built first and then measured. `toFixed(2)` converts cents only at the display edge, and `repeat` fills the gap. Clamping the dot count with Math.max keeps long names readable instead of passing a negative count to repeat, which would throw a RangeError.',
    }),
    codeEx({
      slug: 'template-receipt',
      title: 'Challenge: receipt line',
      prompt: code`
        Export \`receiptLine(name, qty, priceCents)\` returning a fixed-width line:
        - the name padded on the RIGHT with spaces to 12 chars (\`padEnd\`)
        - then \`qty x\` and the total (\`qty * priceCents\`) formatted as dollars with two decimals
        - Example: \`receiptLine('Coffee', 2, 350)\` → \`'Coffee      2 x $7.00'\`
        (name padded to 12, single spaces between the rest)
      `,
      difficulty: 3,
      starter: 'export function receiptLine(name, qty, priceCents) {\n  // your code here\n}\n',
      solution: code`
        export function receiptLine(name, qty, priceCents) {
          const total = ((qty * priceCents) / 100).toFixed(2);
          return name.padEnd(12) + qty + ' x $' + total;
        }
      `,
      tests: [
        { name: 'coffee line', code: "assert.equal(typeof mod.receiptLine, 'function', 'export receiptLine'); assert.equal(mod.receiptLine('Coffee', 2, 350), 'Coffee      2 x $7.00');" },
        { name: 'long name still padded', code: "assert.equal(mod.receiptLine('Tea', 1, 125), 'Tea         1 x $1.25');" },
        { name: 'two-digit quantity and a trailing zero', code: "assert.equal(mod.receiptLine('Bagel', 10, 1999), 'Bagel       10 x $199.90');" },
      ],
      hints: [
        'padEnd(12) pads the name with spaces to width 12.',
        'Compute cents first (exact), divide by 100 and toFixed(2) only for display.',
      ],
      explanation:
        '`padEnd` handles column alignment, and the money rule from the numbers lesson reappears: multiply in integer cents, convert to dollars only inside `toFixed(2)` at the display edge. Composing small known tools is the whole game.',
    }),
  ]
);

export default module_('values', 'Values & Variables', [
  variablesLesson,
  typesLesson,
  numbersLesson,
  stringsLesson,
]);
