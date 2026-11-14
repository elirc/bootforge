import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code, reviewEx } from '../_lib.mjs';
import { explainBack } from './_explain.mjs';

// ---------- Lesson 0: how exercises work ----------

const howExercisesLesson = lesson(
  'how-exercises-work',
  'How Exercises Work: function, return, export',
  `
## What an exercise asks you to write

Most exercises in this app ask for one small **function** in the editor. When you press **Submit**, a test file imports your function, calls it with its own inputs, and compares what comes back with the value it expects. Three words carry the whole format:

- \`function\` creates a named, reusable piece of code with inputs (its **parameters**).
- \`return\` hands a value back to whoever called the function. It also ends the function.
- \`export\` makes the function visible outside your file, so the tests can import it.

### Worked example: the first piece of a receipt

\`\`\`js
export function lineCents(priceCents, qty) {
  return priceCents * qty;
}
\`\`\`

Line by line: \`export\` lets the test file import \`lineCents\`. \`function lineCents(priceCents, qty)\` names the function and its two parameters; they are ordinary variables that get their values from each call. \`return priceCents * qty;\` computes the line total and sends it back. The test then does roughly this:

\`\`\`js
import { lineCents } from './your-file.js';
assert.equal(lineCents(250, 3), 750);   // the test chooses the inputs
\`\`\`

The test calls your function with inputs **it** chooses and checks the **returned** value. It never reads what you print.

### Run, Submit and help

- **Run** (Ctrl+Shift+Enter) executes your file and shows anything you \`console.log\`. Use it to look around.
- **Submit** (Ctrl+Enter) runs the tests. Each failing test names the call and the value it expected.
- **Predict the output** exercises are the reverse: you read code and type exactly what it prints.
- Hints come in steps, from a nudge to a near-spoiler. Opening the solution forfeits the exercise's XP, and the app queues it for a redo later.

### The receipt thread

Over the first five lessons you build a small cart receipt one piece at a time: the line total in cents (here), the cart total with a coupon and shipping (variables), money in cents and dollars (numbers), and a formatted receipt line (strings).

### Common mistakes

- \`console.log(total)\` instead of \`return total\`. The right number appears in the console, but the function returns \`undefined\`, so the test fails.
- Forgetting \`export\`. The test reports that no function with that name was exported.
- Renaming the function or swapping the parameters the prompt gave. The tests call exactly the name and order in the prompt.
`,
  [
    quiz({
      slug: 'quiz-which-version-passes',
      prompt: 'The test calls `lineCents(250, 3)` and expects the number `750`. Which file passes?',
      options: [
        '`export function lineCents(p, q) { return p * q; }`',
        '`export function lineCents(p, q) { console.log(p * q); }`',
        '`function lineCents(p, q) { return p * q; }`',
        '`` export function lineCents(p, q) { return `${p * q}`; } ``',
      ],
      answer: 0,
      explanation:
        'The test needs the function exported (so it can import it) and needs the number returned (so it can compare it). The `console.log` version prints 750 but returns `undefined`; the version without `export` cannot be imported; the template-literal version returns the string `"750"`, which is not the number `750` under a strict comparison.',
    }),
    outputEx({
      slug: 'output-return-vs-print',
      code: code`
        function printDouble(cents) {
          console.log(cents * 2);
        }
        function double(cents) {
          return cents * 2;
        }
        const a = printDouble(150);
        const b = double(150);
        console.log(a);
        console.log(b);
      `,
      difficulty: 2,
      hints: ['`printDouble` prints while it runs. What does a function without `return` hand back?'],
      explanation:
        '`printDouble(150)` prints 300 while it runs, then returns nothing, so `a` is `undefined`. `double(150)` prints nothing and returns 300, so `b` is 300. Printing and returning are different things: only the returned value can be stored, tested or passed on.',
    }),
    fnEx({
      slug: 'line-cents',
      tier: 'core',
      title: 'Receipt thread 1: line total',
      prompt:
        'Receipt thread, step 1 of 4. Export `lineCents(priceCents, qty)` that **returns** the total for one receipt line in integer cents: the unit price times the quantity. `lineCents(250, 3)` returns `750`.',
      fn: 'lineCents',
      cases: [
        { args: [250, 3], expect: 750 },
        { args: [1999, 1], expect: 1999 },
        { args: [500, 0], expect: 0 },
      ],
      difficulty: 1,
      starter: 'export function lineCents(priceCents, qty) {\n  // return the line total in cents\n}\n',
      solution: 'export function lineCents(priceCents, qty) {\n  return priceCents * qty;\n}',
      hints: ['One `return` statement with a multiplication.'],
      explanation:
        'The function receives its two inputs as parameters and returns their product. The tests call it with three different lines, so a function that returned a fixed number, or printed instead of returning, would fail.',
    }),
    codeEx({
      slug: 'fix-missing-return',
      tier: 'core',
      title: 'Fix the function the tests cannot use',
      prompt:
        'This function adds 499 cents of shipping and prints the result. The tests report two problems: they cannot import `withShipping`, and once they can, it returns `undefined`. Fix both so `withShipping(1000)` returns `1499`.',
      difficulty: 1,
      starter: code`
        function withShipping(cents) {
          const total = cents + 499;
          console.log(total);
        }
      `,
      solution: code`
        export function withShipping(cents) {
          const total = cents + 499;
          return total;
        }
      `,
      tests: [
        { name: 'withShipping is exported', code: "assert.equal(typeof mod.withShipping, 'function', 'export a function named withShipping');" },
        { name: 'withShipping(1000) returns 1499', code: "assert.equal(mod.withShipping(1000), 1499, 'return the total; printing it is not enough');" },
        { name: 'withShipping(0) returns 499', code: 'assert.equal(mod.withShipping(0), 499);' },
      ],
      hints: ['Two words are missing or wrong: one in front of `function`, one on the third line.', 'Add `export` before `function`, and replace `console.log(total)` with `return total`.'],
      explanation:
        '`export` makes the function importable, and `return` hands the value to the caller. Printing is still useful while you explore with Run, but a test can only check what the function returns.',
    }),
    explainBack({
      slug: 'explain-return-and-export',
      title: 'Explain it back: return and export',
      prompt: 'Explain why a function that prints the right number with `console.log` still fails its test, and what `export` is for.',
      rubric: [
        ['tests-use-return', 'Says the tests call the function and compare the value it returns, not what it prints.'],
        ['log-returns-undefined', 'Says a function without `return` gives back `undefined`.'],
        ['export-for-import', 'Says `export` lets the test file import the function.'],
      ],
      model:
        'The test imports my function, calls it with its own inputs and compares the returned value with the expected one; it never reads the console. A function that only logs returns undefined, so the comparison fails. `export` makes the function visible so the test file can import it.',
      explanation:
        'This is the contract behind almost every code exercise in the app: exported function in, returned value checked. Printing is for you; returning is for the caller.',
    }),
  ]
);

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

### A variable holds a value, not a formula

\`\`\`js
let total = 1200;
const label = 'Total: ' + total;   // 'Total: 1200', computed right now
total = total + 499;               // total is 1699 ...
// ... but label is still 'Total: 1200'
\`\`\`

\`label\` was computed from the value \`total\` had **at that moment**. Changing \`total\` later does not recompute it. When a result looks stale, check whether it was built before the value it depends on changed.

### Receipt thread, step 2

The cart total starts at the subtotal, loses the coupon and gains shipping. That binding changes twice, so it needs \`let\`; everything computed once can stay \`const\`.

### Common mistakes

- Using \`let\` everywhere "just in case". Default to \`const\`; it documents intent.
- Thinking \`const\` makes objects immutable. It doesn't — use \`Object.freeze\` if you need that.
- Building a label or message before the value it reports has its final value.
`,
  [
    quiz({
      slug: 'quiz-const-reassign',
      prompt: 'What happens when you run:\n```js\nconst x = 1;\nx = 2;\n```',
      options: [
        '`x` is now `2`',
        'It throws `TypeError: Assignment to constant variable`',
        'The assignment is skipped and `x` stays `1`',
        'A `SyntaxError` stops the file from loading',
      ],
      answer: 1,
      explanation:
        'Reassigning a `const` binding throws `TypeError: Assignment to constant variable` when that line runs, in strict and sloppy code alike. JavaScript never silently skips the assignment, and it is not a parse-time `SyntaxError`: the lines before it run first.',
    }),
    quiz({
      slug: 'quiz-const-mutate',
      prompt:
        'Which line throws?\n```js\nconst cart = [];\ncart.push("apple");   // A\ncart = ["banana"];    // B\n```',
      options: ['Line A only', 'Line B', 'Both lines', 'Neither line'],
      answer: 1,
      explanation:
        '`const` locks the *binding*, not the value. `push` mutates the array `cart` already points to — allowed. Line B rebinds `cart` to a new array — that reassignment throws.',
    }),
    outputEx({
      slug: 'output-stale-label',
      code: code`
        let total = 1200;
        const label = 'Total: ' + total;
        total = total + 499;
        console.log(label);
        console.log(total);
      `,
      difficulty: 2,
      hints: ['`label` is built on line 2. What is `total` at that moment?'],
      explanation:
        '`label` is computed once, on line 2, from the value `total` had then (1200). Reassigning `total` on line 3 changes `total` only; nothing re-runs line 2. So the label still says 1200 while `total` is 1699.',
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
          starter: `export function ${p.fn}(n) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'fix-cart-total',
      tier: 'core',
      title: 'Receipt thread 2: fix the cart total',
      prompt: code`
        Receipt thread, step 2 of 4. \`cartTotal(subtotalCents, couponCents, shippingCents)\` should return the subtotal minus the coupon plus shipping, but every call throws.

        **Predict first:** which line throws, and with which error? Then fix it by changing **one word**. Keep the three steps as they are.
      `,
      difficulty: 1,
      starter: code`
        export function cartTotal(subtotalCents, couponCents, shippingCents) {
          const total = subtotalCents;
          total = total - couponCents;
          total = total + shippingCents;
          return total;
        }
      `,
      solution: code`
        export function cartTotal(subtotalCents, couponCents, shippingCents) {
          let total = subtotalCents;
          total = total - couponCents;
          total = total + shippingCents;
          return total;
        }
      `,
      tests: [
        { name: 'cartTotal(5000, 500, 499) → 4999', code: "assert.equal(typeof mod.cartTotal, 'function', 'export cartTotal'); assert.equal(mod.cartTotal(5000, 500, 499), 4999);" },
        { name: 'no coupon, no shipping', code: 'assert.equal(mod.cartTotal(1000, 0, 0), 1000);' },
        { name: 'coupon covers the subtotal', code: 'assert.equal(mod.cartTotal(2000, 2000, 499), 499);' },
      ],
      hints: [
        'Line 3 is the first line that gives `total` a new value. What does `const` forbid?',
        'A binding that is reassigned must be declared with `let`.',
      ],
      explanation:
        'Line 3 throws `TypeError: Assignment to constant variable`, because `total` was declared with `const` and then reassigned. `total` changes twice, so it must be `let`. The parameters are never reassigned, so nothing else needs to change.',
    }),
    codeEx({
      slug: 'fix-stale-footer',
      tier: 'core',
      title: 'Fix the stale receipt footer',
      prompt: code`
        \`receiptFooter(subtotalCents, shippingCents)\` should return \`'Total: <cents> cents'\` **including** shipping, e.g. \`receiptFooter(1200, 499)\` → \`'Total: 1699 cents'\`. It runs without errors but reports the wrong number.

        **Predict first:** what does \`receiptFooter(1200, 499)\` return right now? Then fix it.
      `,
      difficulty: 2,
      starter: code`
        export function receiptFooter(subtotalCents, shippingCents) {
          let total = subtotalCents;
          const footer = 'Total: ' + total + ' cents';
          total = total + shippingCents;
          return footer;
        }
      `,
      solution: code`
        export function receiptFooter(subtotalCents, shippingCents) {
          const total = subtotalCents + shippingCents;
          const footer = 'Total: ' + total + ' cents';
          return footer;
        }
      `,
      tests: [
        { name: 'includes shipping', code: "assert.equal(typeof mod.receiptFooter, 'function', 'export receiptFooter'); assert.equal(mod.receiptFooter(1200, 499), 'Total: 1699 cents');" },
        { name: 'free shipping', code: "assert.equal(mod.receiptFooter(1000, 0), 'Total: 1000 cents');" },
        { name: 'empty cart, shipping only', code: "assert.equal(mod.receiptFooter(0, 499), 'Total: 499 cents');" },
      ],
      hints: [
        'The footer string is built on line 3. What is `total` at that moment?',
        'Build the footer after `total` has its final value, or compute the final total first (then it can be `const`).',
      ],
      explanation:
        'Right now it returns `"Total: 1200 cents"`: the footer is built from the value `total` had on line 3, and reassigning `total` afterwards does not rebuild the string. Computing the final total first fixes the order, and because that total is then never reassigned it can be `const`.',
    }),
    explainBack({
      slug: 'explain-const-let',
      title: 'Explain it back: const or let',
      prompt: 'Explain how you decide between `const` and `let`, and why `cart.push(item)` works on a `const cart` while `cart = []` throws.',
      rubric: [
        ['default-const', 'Says `const` is the default and `let` is for a binding that gets reassigned.'],
        ['binding-not-value', 'Says `const` stops reassigning the name, not changing the object or array it points to.'],
      ],
      model:
        'I start with const and switch to let only for a name that gets a new value later, such as a running total. const locks the binding, not the value: push changes the array the name already points to, which is allowed, while cart = [] points the name at a new array, and that throws a TypeError.',
      explanation:
        'Choosing the declaration documents intent: a reader of `const` knows the name never moves. The binding-versus-value distinction comes back with every object and array you update, so it is worth saying in your own words.',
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
        { slug: 'is-undefined', skills: ['type-narrowing'], fn: 'isUndefined', type: 'undefined', cases: [{ args: [null], expect: false }, { args: ['undefined'], expect: false }, { args: [], expect: true }, { args: [0], expect: false }] },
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
    codeEx({
      slug: 'is-usable-number',
      skills: ['type-narrowing', 'crud-validation'],
      title: 'A number you can calculate with',
      prompt:
        "Export `isUsableNumber(v)` that returns `true` only for a number you can safely do arithmetic with: `typeof v` is `'number'` **and** `v` is not `NaN`. The string `'42'` is not a number. (`NaN` is what `Number('abc')` gives you, and `typeof NaN` is `'number'`.)",
      difficulty: 2,
      starter: 'export function isUsableNumber(v) {\n  // your code here\n}\n',
      solution: "export function isUsableNumber(v) {\n  return typeof v === 'number' && !Number.isNaN(v);\n}",
      tests: [
        { name: 'isUsableNumber(42) → true', code: "assert.equal(typeof mod.isUsableNumber, 'function', 'export isUsableNumber'); assert.strictEqual(mod.isUsableNumber(42), true);" },
        { name: 'isUsableNumber(0) → true', code: 'assert.strictEqual(mod.isUsableNumber(0), true);' },
        { name: "isUsableNumber(Number('abc')) → false (NaN)", code: "assert.strictEqual(mod.isUsableNumber(Number('abc')), false);" },
        { name: "isUsableNumber('42') → false", code: "assert.strictEqual(mod.isUsableNumber('42'), false);" },
        { name: 'isUsableNumber(null) → false', code: 'assert.strictEqual(mod.isUsableNumber(null), false);' },
      ],
      hints: ['`typeof` alone is not enough: `typeof NaN` is `\'number\'`.', "Combine `typeof v === 'number'` with `!Number.isNaN(v)` using `&&`."],
      explanation:
        "`typeof` answers \"which kind of value\", and NaN is a number value that means \"not a valid result\". So the check needs two parts: the type, then `Number.isNaN` to reject the failed-conversion value. This is the guard every form handler needs after `Number(input)`.",
    }),
    fnEx({
      slug: 'is-undefined-extra',
      skills: ['type-narrowing'],
      title: 'undefined vs null',
      prompt:
        'Export `isMissing(v)` that returns `true` when `v` is either `null` **or** `undefined`, and `false` for everything else (including `0`, `""`, `false`, and `NaN`).',
      fn: 'isMissing',
      cases: [
        { args: [null], expect: true },
        { args: [], expect: true },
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
    explainBack({
      slug: 'explain-typeof-gaps',
      title: 'Explain it back: where typeof misleads',
      prompt: "Explain which values `typeof` misreports, and in what order a function like `describe(v)` has to check them.",
      rubric: [
        ['null-and-arrays', "Names both cases: `typeof null` and `typeof []` are both `'object'`."],
        ['specific-first', 'Says the precise checks (`v === null`, `Array.isArray(v)`) must come before falling back to `typeof`.'],
      ],
      model:
        "typeof says 'object' for null, a historical bug, and also for arrays, because arrays are objects. So a classifier checks the special cases first, v === null and then Array.isArray(v), and only falls back to typeof for everything else; otherwise both land in the 'object' bucket.",
      explanation:
        'Most-specific check first is the shape of every classifier you will write, from type checks to HTTP status mapping. `NaN` is the other surprise worth remembering: `typeof NaN` is `\'number\'`.',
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

**Receipt thread:** the receipt keeps every amount in integer cents and converts to dollars only when it prints. The next lesson replaces \`toFixed\` with \`Intl.NumberFormat\`, which adds the currency symbol and thousands separators for you.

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
      options: ['`true`', '`false`', '`NaN`', '`0.3`'],
      answer: 1,
      explanation:
        '0.1 and 0.2 have no exact binary representation; their sum is 0.30000000000000004 in every JavaScript engine, because they all use the same IEEE-754 doubles. For money, work in integer cents; for science, compare with a tolerance (epsilon).',
    }),
    quiz({
      slug: 'quiz-nan',
      skills: ['type-narrowing'],
      prompt: 'Which expression reliably checks whether `x` is `NaN`?',
      options: ['`x === NaN`', '`Number.isNaN(x)`', "`String(x) === 'NaN'`", "`typeof x === 'NaN'`"],
      answer: 1,
      explanation:
        "NaN is the only JavaScript value not equal to itself, so `x === NaN` is always false. `String(x) === 'NaN'` is also true for the string `'NaN'`, and `typeof NaN` is `'number'`. `Number.isNaN(x)` checks without coercion (unlike the global `isNaN`, which coerces strings first).",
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
        { slug: 'cents-to-display', fn: 'centsToDisplay', desc: "converts integer cents to a display string with two decimals, e.g. `1999` → `'19.99'`", cases: [{ args: [1999], expect: '19.99' }, { args: [5], expect: '0.05' }, { args: [100], expect: '1.00' }], sol: "export function centsToDisplay(cents) {\n  return (cents / 100).toFixed(2);\n}", hint: 'Divide by 100, then `toFixed(2)`.', why: '`toFixed(2)` pads and rounds to exactly two decimals and returns a string — ideal at the display edge. The arithmetic stays in integers until this final step, so no float drift can accumulate.' },
        { slug: 'total-cents', reviewOf: 'js-fundamentals/values/numbers-math/price-breakdown', fn: 'totalCents', desc: 'takes unit price in cents and a quantity, returns the exact total in cents', cases: [{ args: [1999, 3], expect: 5997 }, { args: [1, 0], expect: 0 }, { args: [250, 4], expect: 1000 }], sol: 'export function totalCents(priceCents, qty) {\n  return priceCents * qty;\n}', hint: 'Integer times integer is exact (within safe-integer range).', why: 'Because both operands are integers, the product is exact — IEEE-754 represents all integers up to 2⁵³ − 1 precisely. This is the whole argument for storing money in cents.' },
        { slug: 'clamp', skills: ['crud-validation'], fn: 'clamp', desc: 'clamps `n` into the inclusive range `[min, max]` (args: n, min, max)', cases: [{ args: [5, 0, 10], expect: 5 }, { args: [-3, 0, 10], expect: 0 }, { args: [99, 0, 10], expect: 10 }], sol: 'export function clamp(n, min, max) {\n  return Math.min(max, Math.max(min, n));\n}', hint: 'Combine Math.max (to enforce the floor) and Math.min (the ceiling).', why: '`Math.max(min, n)` raises anything below the floor up to it; wrapping that in `Math.min(max, …)` caps anything above the ceiling. Clamp shows up everywhere: pagination bounds, volume sliders, scroll offsets.' },
        { slug: 'average', skills: ['data-transformation'], fn: 'average', desc: 'returns the mean of an array of numbers, and `0` for an empty array', cases: [{ args: [[2, 4, 6]], expect: 4 }, { args: [[]], expect: 0 }, { args: [[5]], expect: 5 }], sol: code`
          export function average(nums) {
            if (nums.length === 0) return 0;
            let sum = 0;
            for (const n of nums) sum += n;
            return sum / nums.length;
          }
        `, hint: 'Guard the empty case first — dividing by zero gives NaN, not an error.', why: 'The empty-array guard matters because `0 / 0` is `NaN` in JavaScript, not an exception — the bug would travel silently downstream. Guard first, then a simple sum-and-divide.' },
        { slug: 'parse-quantity', skills: ['crud-validation'], fn: 'parseQuantity', desc: "parses a string into a whole number with `Number.parseInt(s, 10)`; returns `1` if the result is `NaN` or less than 1, e.g. `'3'` → 3, `'abc'` → 1, `'-2'` → 1", cases: [{ args: ['3'], expect: 3 }, { args: ['abc'], expect: 1 }, { args: ['-2'], expect: 1 }, { args: ['10 items'], expect: 10 }, { args: ['0'], expect: 1 }, { args: ['2'], expect: 2 }], sol: code`
          export function parseQuantity(s) {
            const n = Number.parseInt(s, 10);
            if (Number.isNaN(n) || n < 1) return 1;
            return n;
          }
        `, hint: 'parseInt, then validate: NaN or below 1 → fall back to 1.', why: "This is the defensive-parse pattern every form handler needs: parse with an explicit radix, then validate the result (`Number.isNaN` — remember `NaN < 1` is false, so check NaN explicitly). `parseInt` reads leading digits, so `'10 items'` → 10." },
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
          hints: [p.hint],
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
        { args: [0.000000001, 0], expect: false },
      ],
      difficulty: 2,
      starter: 'export function approxEqual(a, b) {\n  // your code here\n}\n',
      solution: 'export function approxEqual(a, b) {\n  return Math.abs(a - b) < 1e-9;\n}',
      hints: ['Take the absolute difference and compare it to the tolerance.'],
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
    explainBack({
      slug: 'explain-integer-cents',
      title: 'Explain it back: why integer cents',
      prompt: 'Explain why a shop stores prices as integer cents instead of dollars like `19.99`, and where the conversion to dollars belongs.',
      rubric: [
        ['float-drift', 'Says decimal fractions such as 0.1 are not exact in binary floating point, so sums can drift (0.1 + 0.2 is not 0.3).'],
        ['integers-exact', 'Says integer arithmetic is exact, so totals in cents stay correct.'],
        ['format-at-edge', 'Says the conversion to dollars happens once, at display time.'],
      ],
      model:
        'Numbers like 0.1 have no exact binary form, so adding dollar amounts can drift: 0.1 + 0.2 is 0.30000000000000004. Whole numbers are exact, so I keep every price and total in cents and convert to a dollar string only once, when I display it.',
      explanation:
        'This is the rule the receipt thread follows throughout: arithmetic in integers, formatting at the edge. Tax and discounts are the one place a fraction enters, and they are rounded back to whole cents straight away.',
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

### Money for people: Intl.NumberFormat

\`(cents / 100).toFixed(2)\` gives \`'1234.50'\`: no currency symbol, no thousands separator, and the wrong layout for most of the world. The built-in \`Intl.NumberFormat\` knows the conventions:

\`\`\`js
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
usd.format(123450 / 100)   // '$1,234.50'
usd.format(-500 / 100)     // '-$5.00'
const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
gbp.format(1234.5)         // '£1,234.50'
\`\`\`

Line by line: the formatter is created once with a **locale** (\`'en-US'\`: how numbers are written) and a **currency** (\`'USD'\`: which symbol and how many decimals). \`format\` takes dollars, so the cents are divided by 100 at the call, and the math before it stays in cents. Always name the locale: without one, the output depends on the settings of the machine running the code. Some locales also put a non-breaking space between the amount and the symbol (\`'1.234,50 €'\` in \`'de-DE'\`), which is one more reason to pin the locale in tests.

### Receipt thread, steps 3 and 4

A receipt line is a name, a quantity and a formatted line total. You now have every piece: \`lineCents\` for the amount, and a formatter for the text.

### Common mistakes

- \`str.replace('a', 'b')\` only replaces the **first** occurrence — use \`replaceAll\`.
- Forgetting \`slice\`'s end index is exclusive.
- Comparing user input without \`.trim().toLowerCase()\` normalization.
- Passing cents straight to a currency formatter: \`usd.format(1999)\` is \`'$1,999.00'\`, not \`'$19.99'\`.
`,
  [
    quiz({
      slug: 'quiz-immutable',
      prompt:
        'After running:\n```js\nlet s = "hello";\ns.toUpperCase();\nconsole.log(s);\n```\nwhat prints?',
      options: ['`HELLO`', '`hello`', '`Hello`', 'A `TypeError`: strings are read-only'],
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
        { slug: 'shout', fn: 'shout', desc: "upper-cases the text and appends '!', e.g. `'hi'` → `'HI!'`", cases: [{ args: ['hi'], expect: 'HI!' }, { args: [''], expect: '!' }, { args: ['Stop'], expect: 'STOP!' }], sol: "export function shout(s) {\n  return s.toUpperCase() + '!';\n}", hint: 'toUpperCase, then concatenate.', why: 'Method call then concatenation. `toUpperCase()` returns a new string; `+` joins it with the literal. A template literal works identically.' },
        { slug: 'initials', skills: ['data-transformation'], fn: 'initials', desc: "returns the upper-case initials of a two-word name, e.g. `'ada lovelace'` → `'AL'`", cases: [{ args: ['ada lovelace'], expect: 'AL' }, { args: ['grace hopper'], expect: 'GH' }], sol: code`
          export function initials(name) {
            const parts = name.split(' ');
            return (parts[0][0] + parts[1][0]).toUpperCase();
          }
        `, hint: "Split on the space, take each word's first character.", why: '`split` turns the string into an array of words; indexing `[0]` on each word gives its first character; upper-casing once at the end handles both letters together.' },
        { slug: 'mask-email', fn: 'maskEmail', desc: "masks everything before the @ except the first character, e.g. `'ada@example.com'` → `'a**@example.com'` (one `*` per hidden character)", cases: [{ args: ['ada@example.com'], expect: 'a**@example.com' }, { args: ['bob@x.io'], expect: 'b**@x.io' }], sol: code`
          export function maskEmail(email) {
            const at = email.indexOf('@');
            const local = email.slice(0, at);
            return local[0] + '*'.repeat(local.length - 1) + email.slice(at);
          }
        `, hint: 'Find the @ with indexOf, slice the local part, rebuild with "*".repeat(...).', why: "Three-part rebuild: first char, `'*'.repeat(n)` for the hidden chars, then the untouched `@domain` tail via `slice(at)`. `repeat` is the clean way to generate n copies of a character." },
        { slug: 'count-char', skills: ['data-transformation'], fn: 'countChar', desc: 'counts occurrences of character `c` in string `s` (args: s, c)', cases: [{ args: ['banana', 'a'], expect: 3 }, { args: ['hello', 'z'], expect: 0 }, { args: ['', 'x'], expect: 0 }], sol: code`
          export function countChar(s, c) {
            let count = 0;
            for (const ch of s) {
              if (ch === c) count++;
            }
            return count;
          }
        `, hint: 'Loop over the string with for...of and compare each character.', why: 'Strings are iterable, so `for...of` visits each character. An alternative one-liner is `s.split(c).length - 1` — splitting on a character produces one more piece than there are separators.' },
        { slug: 'title-case', skills: ['data-transformation'], fn: 'titleCase', desc: "capitalizes the first letter of each space-separated word, lower-casing the rest, e.g. `'hello world'` → `'Hello World'`", cases: [{ args: ['hello world'], expect: 'Hello World' }, { args: ['JAVASCRIPT'], expect: 'Javascript' }], sol: code`
          export function titleCase(s) {
            return s
              .toLowerCase()
              .split(' ')
              .map((w) => (w.length ? w[0].toUpperCase() + w.slice(1) : w))
              .join(' ');
          }
        `, hint: 'Lowercase everything, split into words, fix each word, join back.', why: 'The split→map→join pipeline is THE string transformation pattern: turn the string into pieces, transform each piece, reassemble. The `w.length` guard protects against double spaces producing empty words.' },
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
    fnEx({
      slug: 'format-usd',
      tier: 'core',
      skills: ['data-transformation'],
      title: 'Receipt thread 3: format cents as dollars',
      prompt:
        "Receipt thread, step 3 of 4. Export `formatUsd(cents)` that returns the amount as US dollars using `Intl.NumberFormat` with locale `'en-US'` and currency `'USD'`: `formatUsd(123450)` → `'$1,234.50'`, `formatUsd(5)` → `'$0.05'`, `formatUsd(-500)` → `'-$5.00'`. Create the formatter once, outside the function.",
      fn: 'formatUsd',
      cases: [
        { args: [123450], expect: '$1,234.50' },
        { args: [5], expect: '$0.05' },
        { args: [1999], expect: '$19.99' },
        { args: [-500], expect: '-$5.00' },
        { args: [0], expect: '$0.00' },
      ],
      difficulty: 2,
      starter: "// const usd = new Intl.NumberFormat(/* locale */, { /* options */ });\n\nexport function formatUsd(cents) {\n  // your code here\n}\n",
      solution: code`
        const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

        export function formatUsd(cents) {
          return usd.format(cents / 100);
        }
      `,
      hints: [
        "The options are `{ style: 'currency', currency: 'USD' }`.",
        '`format` takes dollars, so divide the cents by 100 at the call.',
      ],
      explanation:
        "`Intl.NumberFormat` adds the symbol, the thousands separator and exactly two decimals, which `toFixed(2)` cannot do. The amount stays in cents until the last moment: `cents / 100` happens inside the call, and nothing is stored in dollars. Building the formatter once at module level avoids re-creating it on every call.",
    }),
    reviewEx({
      slug: 'review-receipt-total',
      tier: 'core',
      title: 'Review: the receipt total change',
      skills: ['data-transformation'],
      prompt: 'Receipt thread, review step. A teammate changed `receiptTotal` to support a discount (a fraction such as `0.1` for 10%). Review the diff as you would a pull request: flag each changed line that has a problem and tag it. Leave correct lines alone.',
      before: code`
        const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

        export function receiptTotal(lines) {
          let totalCents = 0;
          for (const line of lines) {
            totalCents += line.priceCents * line.qty;
          }
          return usd.format(totalCents / 100);
        }
      `,
      after: code`
        const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

        export function receiptTotal(lines, discount = 0) {
          let x = 0;
          for (const line of lines) {
            x += (line.priceCents / 100) * line.qty;
          }
          const discounted = x - x * discount;
          return '$' + discounted.toFixed(2);
        }
      `,
      issues: [
        { match: 'let x = 0;', category: 'naming', note: '`x` hides what the variable holds and in which unit. The old name `totalCents` said both.' },
        { match: 'x += (line.priceCents / 100) * line.qty;', category: 'bug', note: 'Converting to dollars inside the loop brings floating point into the sum (0.1 + 0.2 is 0.30000000000000004). Keep summing integer cents and divide only when formatting.' },
        { match: "return '$' + discounted.toFixed(2);", category: 'bug', note: 'Dropping the formatter loses the thousands separator (`$1234.50`) and puts the sign in the wrong place for refunds (`$-5.00`). Round the discounted cents with `Math.round`, then call `usd.format(cents / 100)`.' },
      ],
      hints: ['Check the unit of every number: cents or dollars?', 'Compare what the old return line printed for 123450 cents with what the new one prints.'],
      explanation:
        'The signature change is fine: `discount = 0` keeps old callers working, and the discount line itself is correct arithmetic. A correct version keeps `totalCents`, computes `Math.round(totalCents * (1 - discount))`, and formats that with `usd.format(... / 100)`.',
    }),
    codeEx({
      slug: 'template-receipt',
      title: 'Challenge: receipt line',
      prompt: code`
        Receipt thread, step 4 of 4. Export \`receiptLine(name, qty, priceCents)\` returning a fixed-width line:
        - the name padded on the RIGHT with spaces to 12 chars (\`padEnd\`)
        - then \`qty x\` and the line total (\`qty * priceCents\`) formatted with \`Intl.NumberFormat\` (\`'en-US'\`, \`'USD'\`)
        - Example: \`receiptLine('Coffee', 2, 350)\` → \`'Coffee      2 x $7.00'\`, and \`receiptLine('Laptop', 1, 129900)\` → \`'Laptop      1 x $1,299.00'\`
        (name padded to 12, single spaces between the rest)
      `,
      difficulty: 3,
      starter: 'export function receiptLine(name, qty, priceCents) {\n  // your code here\n}\n',
      solution: code`
        const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

        export function receiptLine(name, qty, priceCents) {
          const lineTotal = qty * priceCents;
          return name.padEnd(12) + qty + ' x ' + usd.format(lineTotal / 100);
        }
      `,
      tests: [
        { name: 'coffee line', code: "assert.equal(typeof mod.receiptLine, 'function', 'export receiptLine'); assert.equal(mod.receiptLine('Coffee', 2, 350), 'Coffee      2 x $7.00');" },
        { name: 'short name still padded', code: "assert.equal(mod.receiptLine('Tea', 1, 125), 'Tea         1 x $1.25');" },
        { name: 'thousands separator', code: "assert.equal(mod.receiptLine('Laptop', 1, 129900), 'Laptop      1 x $1,299.00');" },
        { name: 'quantity multiplies the price', code: "assert.equal(mod.receiptLine('Pen', 3, 199), 'Pen         3 x $5.97');" },
      ],
      hints: [
        'padEnd(12) pads the name with spaces to width 12.',
        'Multiply in cents first (exact), then format `lineTotal / 100` with the en-US USD formatter.',
      ],
      explanation:
        '`padEnd` handles column alignment, and the money rule from the numbers lesson reappears: multiply in integer cents, convert to dollars only inside the formatter at the display edge. `toFixed(2)` would print `1299.00` without the thousands separator. Composing small known tools is the whole game.',
    }),
    explainBack({
      slug: 'explain-format-at-edge',
      title: 'Explain it back: formatting money',
      prompt: 'Explain what `Intl.NumberFormat` does for a price that `(cents / 100).toFixed(2)` does not, and why the locale should be written out explicitly.',
      rubric: [
        ['symbol-and-separators', 'Names what the formatter adds: the currency symbol and thousands separators (and locale conventions).'],
        ['explicit-locale', 'Says that without an explicit locale the output depends on the machine running the code.'],
        ['still-cents', 'Says the math stays in cents and only the final display value is divided by 100.'],
      ],
      model:
        "toFixed only rounds to two decimals and gives '1234.50'. Intl.NumberFormat with 'en-US' and USD adds the dollar sign and the comma: '$1,234.50'. I name the locale because otherwise the result depends on the machine's settings. The math stays in cents; I divide by 100 only when formatting.",
      explanation:
        'Formatting is presentation: it belongs at the edge, after every calculation, and it should be deterministic. The same formatter idea covers dates (`Intl.DateTimeFormat`), which the dates elective covers.',
    }),
  ]
);

export default module_('values', 'Values & Variables', [
  howExercisesLesson,
  variablesLesson,
  typesLesson,
  numbersLesson,
  stringsLesson,
]);