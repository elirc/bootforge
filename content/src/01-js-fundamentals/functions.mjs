import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import systemsViewLesson from './systems-view.mjs';

// ---------- Lesson: declaring functions ----------

const declaringLesson = lesson(
  'declaring-functions',
  'Declarations vs Expressions',
  `
## Two ways to make a function

\`\`\`js
// 1. Function declaration — hoisted: callable before its line
function add(a, b) {
  return a + b;
}

// 2. Function expression — a value assigned to a variable
const subtract = function (a, b) {
  return a - b;
};
\`\`\`

The practical difference is **hoisting**: declarations are fully registered before any code runs, so you can call \`add\` above the line that defines it. A function expression is just an assignment — calling \`subtract\` before the \`const\` line throws a ReferenceError like any other \`const\`.

### Worked example: functions are values

\`\`\`js
function double(n) { return n * 2; }

const ops = [double, function (n) { return n + 1; }];
const result = ops[1](ops[0](5));   // double(5) = 10, then +1 → 11
\`\`\`

Line by line: \`double\` is a declaration; the array stores **the functions themselves** (no parentheses — \`double\` is the value, \`double()\` is a call). \`ops[0](5)\` fetches the first function and calls it with 5, giving 10; that feeds the second function, giving 11. Functions being ordinary values — storable, passable, returnable — is the single most important idea in JavaScript.

### Common mistakes

- Writing \`return\` on its own line with the value below it — automatic semicolon insertion returns \`undefined\`.
- Calling a function expression before its \`const\` line (works for declarations only).
- Confusing \`fn\` (the function value) with \`fn()\` (the result of calling it).
`,
  [
    quiz({
      slug: 'quiz-hoisting',
      prompt:
        'Which snippet throws?\n```js\n// A\nconsole.log(a(2));\nfunction a(n) { return n; }\n\n// B\nconsole.log(b(2));\nconst b = function (n) { return n; };\n```',
      options: ['A only', 'B only', 'Both', 'Neither'],
      answer: 1,
      explanation:
        'Function declarations are hoisted — the whole function exists before execution starts, so A works. A function expression is a `const` assignment; accessing `b` before that line is a ReferenceError (temporal dead zone).',
    }),
    quiz({
      slug: 'quiz-fn-vs-call',
      prompt: 'Given `function f() { return 7; }`, what is `typeof f` and what is `typeof f()`?',
      options: [
        "`'function'` and `'function'`",
        "`'function'` and `'number'`",
        "`'object'` and `'number'`",
        "`'number'` and `'number'`",
      ],
      answer: 1,
      explanation:
        "`f` without parentheses is the function value itself (typeof 'function'); `f()` CALLS it and produces its return value, 7 (typeof 'number'). Keeping value-vs-call straight is essential for callbacks: you pass `f`, not `f()`.",
    }),
    outputEx({
      slug: 'output-return-stops',
      code: code`
        function check(n) {
          if (n > 10) {
            return 'big';
          }
          console.log('still here');
          return 'small';
        }
        console.log(check(20));
        console.log(check(5));
      `,
      explanation:
        "For 20, the early `return 'big'` exits immediately — 'still here' never prints. For 5, the if is skipped, 'still here' prints, then 'small' is returned. `return` ends the function on the spot.",
    }),
    ...variants(
      [
        { slug: 'rect-area', fn: 'rectArea', desc: 'returns the area of a rectangle (width × height) — write it as a function DECLARATION', cases: [{ args: [3, 4], expect: 12 }, { args: [5, 0], expect: 0 }, { args: [2.5, 2], expect: 5 }], sol: 'export function rectArea(width, height) {\n  return width * height;\n}', nudge: "A function declaration starts with the function keyword and a name.", hint: 'function rectArea(width, height) { ... } with an export in front.', why: 'A declaration names the function directly. Parameters are local bindings filled in from the call arguments, and `return` sends the computed value back to the caller.' },
        { slug: 'cube-expression', fn: 'cube', desc: 'returns n³ — write it as a function EXPRESSION assigned to an exported const (`export const cube = function (n) {...}`)', cases: [{ args: [2], expect: 8 }, { args: [-3], expect: -27 }, { args: [0], expect: 0 }], sol: 'export const cube = function (n) {\n  return n * n * n;\n};', nudge: "Here the function is a value assigned to a const, not a declaration.", hint: 'The function is the right-hand side of a const assignment.', why: 'A function expression is a value sitting in a variable — behaviorally identical when called, but created at assignment time rather than hoisted. The export makes the const visible to the grader just like a declaration.' },
        { slug: 'greet-template', fn: 'greet', desc: "returns the greeting `'Hello, NAME!'` for a given name", cases: [{ args: ['Ada'], expect: 'Hello, Ada!' }, { args: ['world'], expect: 'Hello, world!' }, { args: [''], expect: "Hello, !", label: "empty name" }], sol: 'export function greet(name) {\n  return `Hello, ${name}!`;\n}', nudge: "Build the string around the name; a template literal can insert it.", hint: 'A template literal with one interpolation.', why: 'The parameter flows straight into the template literal. Returning a built string (not console.logging it) is what makes the function reusable — the caller decides what to do with the value.' },
        { slug: 'is-even-fn', fn: 'isEven', desc: 'returns `true` when the integer is even', cases: [{ args: [4], expect: true }, { args: [7], expect: false }, { args: [0], expect: true }], sol: 'export function isEven(n) {\n  return n % 2 === 0;\n}', nudge: "An even number leaves no remainder when divided by 2.", hint: 'Return the comparison — no if needed.', why: 'Predicates (functions answering yes/no) should return the boolean expression directly. Named `isX`, they read naturally at call sites: `if (isEven(n))`.' },
        { slug: 'last-of', fn: 'lastOf', desc: 'returns the last element of an array (or `null` for an empty array)', cases: [{ args: [[1, 2, 3]], expect: 3 }, { args: [['a']], expect: 'a' }, { args: [[]], expect: null }], sol: 'export function lastOf(arr) {\n  if (arr.length === 0) return null;\n  return arr[arr.length - 1];\n}', nudge: "Array indexes start at 0, so the last element is one less than the length. Watch out for an empty array.", hint: 'The last index is length - 1; guard the empty case first.', why: 'The guard clause turns the out-of-bounds case into an explicit `null` instead of the accidental `undefined` that `[][-1]`-style indexing would yield. `arr.at(-1)` is the modern alternative — but it returns undefined, not null, for empty arrays, so the guard stays.' },
        { slug: 'celsius-to-f', fn: 'celsiusToF', desc: 'converts Celsius to Fahrenheit with the formula F = C × 9/5 + 32', cases: [{ args: [0], expect: 32 }, { args: [100], expect: 212 }, { args: [-40], expect: -40 }], sol: 'export function celsiusToF(c) {\n  return c * 9 / 5 + 32;\n}', nudge: "Write the formula as it is given; multiplication happens before addition.", hint: 'Translate the formula directly; operator precedence handles it.', why: 'A pure formula function: input in, output out, no state. Multiplication and division bind tighter than addition, so the expression needs no parentheses — though adding them for readability is never wrong.' },
        { slug: 'absolute-diff', fn: 'absoluteDiff', desc: 'returns the absolute difference between two numbers (always >= 0)', cases: [{ args: [10, 4], expect: 6 }, { args: [4, 10], expect: 6 }, { args: [5, 5], expect: 0 }], sol: 'export function absoluteDiff(a, b) {\n  return Math.abs(a - b);\n}', nudge: "The difference can be negative; the result must not be.", hint: 'Subtract, then Math.abs.', why: '`Math.abs` erases the sign of the subtraction, making the function symmetric: the argument order stops mattering, which the swapped test cases verify.' },
        { slug: 'is-empty', fn: 'isEmpty', desc: 'returns `true` when the given string OR array has length 0', cases: [{ args: [''], expect: true }, { args: [[]], expect: true }, { args: ['a'], expect: false }, { args: [[1]], expect: false }], sol: 'export function isEmpty(x) {\n  return x.length === 0;\n}', nudge: "Strings and arrays both have the same property for their size.", hint: 'Both strings and arrays expose .length.', why: 'Strings and arrays share the `.length` property, so one comparison serves both — an early taste of duck typing: the function cares about the shape (has a length), not the type.' },
        { slug: 'median-of-three', fn: 'medianOfThree', desc: 'returns the middle value of three numbers, e.g. `(5, 1, 3)` → 3', cases: [{ args: [5, 1, 3], expect: 3 }, { args: [1, 2, 3], expect: 2 }, { args: [7, 7, 1], expect: 7 }], sol: 'export function medianOfThree(a, b, c) {\n  return [a, b, c].sort((x, y) => x - y)[1];\n}', nudge: "Once the three values are in order, the median is the middle one. Beware the default sort order for numbers.", hint: 'Put them in an array, sort numerically, take the middle.', why: 'Packing the arguments into an array converts a fiddly comparison puzzle into sort-and-index. The comparator `(x, y) => x - y` forces numeric order — bare `.sort()` sorts as strings and would misplace 10 before 2.' },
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
          starter: `// export function ${p.fn}(/* ... */) { ... }\n// your code here\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'fix-return-bug',
      title: 'Fix the missing return',
      prompt:
        'This function logs the answer instead of returning it, so callers always get `undefined`. Fix it so the computed value is RETURNED (remove the console.log).',
      difficulty: 2,
      starter: code`
        export function priceWithTax(price, rate) {
          const total = price * (1 + rate);
          console.log(total);   // callers get undefined!
        }
      `,
      solution: code`
        export function priceWithTax(price, rate) {
          const total = price * (1 + rate);
          return total;
        }
      `,
      tests: [
        { name: 'returns the total', code: "assert.equal(typeof mod.priceWithTax, 'function', 'export priceWithTax'); assert.equal(mod.priceWithTax(100, 0.1), 100 * 1.1);" },
        { name: 'zero rate', code: 'assert.equal(mod.priceWithTax(50, 0), 50);' },
        { name: 'does not return undefined', code: 'assert.notStrictEqual(mod.priceWithTax(10, 0.5), undefined);' },
      ],
      hints: [
        'A function with no return statement returns undefined.',
        'Replace the console.log with a return.',
      ],
      explanation:
        'Logging and returning are different channels: `console.log` prints for a human and produces nothing; `return` hands the value to the calling code. A function that only logs cannot participate in further computation — the most common beginner function bug.',
    }),
    codeEx({
      slug: 'pass-function-as-value',
      skills: ['higher-order-functions'],
      reviewOf: 'js-fundamentals/functions/declaring-functions/ops-table-challenge',
      title: 'Functions as values',
      prompt: code`
        Export \`applyTwice(fn, x)\` that calls the function \`fn\` on \`x\`, then calls it again on the result, and returns that: \`applyTwice(double, 3)\` → \`12\`.
      `,
      difficulty: 2,
      starter: 'export function applyTwice(fn, x) {\n  // your code here\n}\n',
      solution: 'export function applyTwice(fn, x) {\n  return fn(fn(x));\n}',
      tests: [
        { name: 'double twice', code: "assert.equal(typeof mod.applyTwice, 'function', 'export applyTwice'); assert.equal(mod.applyTwice((n) => n * 2, 3), 12);" },
        { name: 'add-one twice', code: 'assert.equal(mod.applyTwice((n) => n + 1, 10), 12);' },
        { name: 'string fn twice', code: "assert.equal(mod.applyTwice((s) => s + '!', 'hi'), 'hi!!');" },
      ],
      hints: [
        '`fn` is already a function — call it like any other: fn(x).',
        'Nest the calls: the inner result feeds the outer call.',
      ],
      explanation:
        'The parameter `fn` holds a function value, so `fn(x)` calls it; nesting `fn(fn(x))` feeds the first result into the second call. Taking functions as arguments is the foundation under map, filter, and every event handler you will ever register.',
    }),
    codeEx({
      slug: 'ops-table-challenge',
      skills: ['higher-order-functions'],
      title: 'Challenge: operation picker',
      prompt: code`
        Export \`makeOps()\` that returns an object with three function properties:
        - \`add(a, b)\` → a + b
        - \`sub(a, b)\` → a − b
        - \`best(a, b)\` → the larger of a and b
        Also export \`runOp(ops, name, a, b)\` that looks up \`ops[name]\` and calls it with \`(a, b)\`, returning \`null\` if no such operation exists.
      `,
      difficulty: 3,
      starter: code`
        export function makeOps() {
          // your code here
        }

        export function runOp(ops, name, a, b) {
          // your code here
        }
      `,
      solution: code`
        export function makeOps() {
          return {
            add: function (a, b) { return a + b; },
            sub: function (a, b) { return a - b; },
            best: function (a, b) { return a > b ? a : b; },
          };
        }

        export function runOp(ops, name, a, b) {
          const fn = ops[name];
          if (typeof fn !== 'function') return null;
          return fn(a, b);
        }
      `,
      tests: [
        { name: 'ops.add works', code: "assert.equal(typeof mod.makeOps, 'function', 'export makeOps'); const ops = mod.makeOps(); assert.equal(ops.add(2, 3), 5);" },
        { name: 'ops.sub works', code: 'assert.equal(mod.makeOps().sub(10, 4), 6);' },
        { name: 'ops.best works', code: 'assert.equal(mod.makeOps().best(3, 9), 9);' },
        { name: 'runOp dispatches by name', code: "assert.equal(typeof mod.runOp, 'function', 'export runOp'); assert.equal(mod.runOp(mod.makeOps(), 'add', 1, 2), 3);" },
        { name: 'runOp unknown name → null', code: "assert.strictEqual(mod.runOp(mod.makeOps(), 'nope', 1, 2), null);" },
      ],
      hints: [
        'Function expressions can be object property values.',
        'In runOp, `ops[name]` fetches the function (bracket access with a variable key).',
        'Validate with `typeof fn !== "function"` before calling.',
      ],
      explanation:
        'An object whose values are functions is a dispatch table — the data-driven alternative to a switch. `ops[name]` retrieves the function value; the typeof guard turns a bad name into a clean `null` instead of a "fn is not a function" crash. This pattern powers routers, command handlers and reducers.',
    }),
  ]
);

// ---------- Lesson: parameters & returns ----------

const parametersLesson = lesson(
  'parameters-and-returns',
  'Defaults, Rest, and Early Returns',
  `
## Parameters in depth

A missing argument arrives as \`undefined\`. **Default parameters** replace exactly that:

\`\`\`js
function greet(name = 'Guest', punct = '!') {
  return \`Hello, \${name}\${punct}\`;
}
greet();              // 'Hello, Guest!'
greet('Ada');         // 'Hello, Ada!'
greet('Ada', '?');    // 'Hello, Ada?'
greet(undefined, '.') // 'Hello, Guest.'  — undefined triggers the default
greet(null);          // 'Hello, null!'   — null does NOT
\`\`\`

Walk the calls: defaults fill in right-to-left as arguments run out. The fourth call shows the precise rule — only \`undefined\` (missing or explicit) triggers a default. \`null\` is a deliberate value and passes through.

### Rest parameters

\`...nums\` gathers "all remaining arguments" into a real array:

\`\`\`js
function sum(...nums) {          // sum(1, 2, 3) → nums is [1, 2, 3]
  let total = 0;
  for (const n of nums) total += n;
  return total;
}
\`\`\`

The rest parameter must come **last**, and there can be only one.

### Early returns

A function may have many \`return\` statements; the first one reached wins. Returning early for edge cases (the guard-clause pattern from control flow) keeps the main logic flat. A function that falls off the end without returning gives \`undefined\`.

### Common mistakes

- Expecting \`null\` to trigger a default — only \`undefined\` does.
- Putting a defaulted parameter before a required one: callers must pass \`undefined\` to skip it.
- Forgetting that \`...rest\` is a real array — you can loop it, index it, read \`.length\`.
`,
  [
    quiz({
      slug: 'quiz-default-null',
      prompt:
        "Given `function f(x = 10) { return x; }` — what are `f()`, `f(undefined)`, and `f(null)`?",
      options: [
        '`10`, `10`, `10`',
        '`10`, `10`, `null`',
        '`10`, `undefined`, `null`',
        '`undefined`, `10`, `null`',
      ],
      answer: 1,
      explanation:
        'Defaults trigger on `undefined` only — both the missing argument and the explicit `undefined`. `null` is treated as a real, intentional value and is returned as-is. This asymmetry is the same one `??` honors.',
    }),
    outputEx({
      slug: 'output-rest-gather',
      code: code`
        function tally(first, ...rest) {
          console.log(first);
          console.log(rest.length);
          console.log(rest);
        }
        tally('a', 'b', 'c', 'd');
      `,
      explanation:
        "The first argument binds to `first`; the rest parameter gathers everything left over into the real array ['b', 'c', 'd'] — so rest.length is 3 and the array prints last.",
    }),
    ...variants(
      [
        { slug: 'greet-default', fn: 'greetUser', desc: "returns `'Hello, NAME!'`, defaulting the name to `'Guest'` when no argument (or undefined) is passed", cases: [{ args: ['Ada'], expect: 'Hello, Ada!' }, { args: [], expect: 'Hello, Guest!' }, { args: [''], expect: "Hello, !", label: "an empty string is not replaced by the default" }], sol: "export function greetUser(name = 'Guest') {\n  return `Hello, ${name}!`;\n}", nudge: "A default parameter value is used when the argument is missing or undefined.", hint: 'Put the fallback in the parameter list: name = "Guest".', why: 'The default lives in the signature, so the body never worries about missing input. This is cleaner than `name = name || "Guest"` inside the body, which would also clobber legitimate falsy values.' },
        { slug: 'power-default', fn: 'power', desc: 'returns `base` raised to `exponent`, with the exponent defaulting to 2', cases: [{ args: [3], expect: 9 }, { args: [2, 10], expect: 1024 }, { args: [5, 1], expect: 5 }], sol: 'export function power(base, exponent = 2) {\n  return base ** exponent;\n}', nudge: "Give the second parameter a default value right in the parameter list.", hint: 'The ** operator does exponentiation; default the second parameter.', why: 'Defaulting the LAST parameter is the ergonomic order: the common call `power(3)` just omits it. `**` is the exponentiation operator (Math.pow in older code).' },
        { slug: 'sum-all', skills: ['data-transformation'], fn: 'sumAll', desc: 'accepts ANY number of numeric arguments (rest parameter) and returns their sum; zero arguments → 0', cases: [{ args: [1, 2, 3], expect: 6 }, { args: [], expect: 0 }, { args: [5], expect: 5 }, { args: [1, -1, 10], expect: 10 }], sol: 'export function sumAll(...nums) {\n  let total = 0;\n  for (const n of nums) total += n;\n  return total;\n}', nudge: "A rest parameter collects all arguments into an array; then add them up.", hint: 'Gather with ...nums, then loop the array.', why: 'The rest parameter turns a variable-length call into a fixed problem: an array to fold. With no arguments, `nums` is simply `[]` and the accumulator comes back untouched — the edge case handles itself.' },
        { slug: 'count-args', fn: 'countArgs', desc: 'returns how many arguments it was called with (use a rest parameter)', cases: [{ args: [1, 2, 3], expect: 3 }, { args: [], expect: 0 }, { args: [null], expect: 1 }], sol: 'export function countArgs(...args) {\n  return args.length;\n}', nudge: "Collect the arguments into an array and report its size.", hint: 'Rest gathers into an array; arrays have .length.', why: '`...args` is a genuine array, so `.length` answers the question directly. Note that `null` still counts as one argument — rest counts positions, not truthiness.' },
        { slug: 'longest-word', skills: ['data-transformation'], fn: 'longestWord', desc: 'accepts any number of string arguments (rest) and returns the longest one (first wins ties); no arguments → empty string', cases: [{ args: ['a', 'abc', 'ab'], expect: 'abc' }, { args: [], expect: '' }, { args: ['xx', 'yy'], expect: 'xx' }], sol: "export function longestWord(...words) {\n  let longest = '';\n  for (const w of words) {\n    if (w.length > longest.length) longest = w;\n  }\n  return longest;\n}", nudge: "Keep the longest word so far and replace it only when a word is strictly longer, so the first wins ties.", hint: 'Running champion over the rest array, comparing .length.', why: 'Rest + running champion: the comparison is strictly `>` so an equal-length later word cannot dethrone the earlier one — that single character is what implements "first wins ties".' },
        { slug: 'join-words', reviewOf: 'js-fundamentals/functions/parameters-and-returns/build-url-challenge', fn: 'joinWords', desc: 'accepts a separator as the FIRST argument and any number of words after it (rest), returning the words joined by the separator', cases: [{ args: ['-', 'a', 'b', 'c'], expect: 'a-b-c' }, { args: [', ', 'x', 'y'], expect: 'x, y' }, { args: ['-'], expect: '' }], sol: 'export function joinWords(sep, ...words) {\n  return words.join(sep);\n}', nudge: "The separator is a normal first parameter; the words are collected after it.", hint: 'Normal parameter first, rest parameter after.', why: 'Fixed parameters and a rest parameter coexist: `sep` claims the first argument, rest sweeps up everything after. Since rest is a real array, `.join` finishes the job in one call.' },
        { slug: 'price-with-defaults', fn: 'finalPrice', desc: 'returns `price × (1 + taxRate) − discount`, where taxRate defaults to 0.25 and discount defaults to 0', cases: [{ args: [100], expect: 125 }, { args: [100, 0.5], expect: 150 }, { args: [100, 0.5, 20], expect: 130 }], sol: 'export function finalPrice(price, taxRate = 0.25, discount = 0) {\n  return price * (1 + taxRate) - discount;\n}', nudge: "Both optional parameters get defaults; then apply the formula.", hint: 'Two defaulted parameters after the required one.', why: 'Defaults stack left to right: `finalPrice(100)` uses both, `finalPrice(100, 0.5)` overrides only the first. To override just the discount you would pass `undefined` for the rate — which is why the most-commonly-overridden default should sit leftmost among the defaults.' },
        { slug: 'max-of-rest', skills: ['data-transformation'], fn: 'maxOf', desc: 'accepts any number of numeric arguments and returns the largest; with no arguments return `null`', cases: [{ args: [3, 9, 2], expect: 9 }, { args: [], expect: null }, { args: [-5, -2], expect: -2 }], sol: 'export function maxOf(...nums) {\n  if (nums.length === 0) return null;\n  let max = nums[0];\n  for (const n of nums) {\n    if (n > max) max = n;\n  }\n  return max;\n}', nudge: "Handle the case with no arguments first, then find the largest of the rest.", hint: 'Guard the empty call, seed the champion from nums[0].', why: 'The empty-call guard must come first: there is no honest maximum of nothing (`Math.max()` returns -Infinity, which is rarely what anyone wants). Seeding from the data keeps all-negative inputs correct, as in the loops lesson.' },
        { slug: 'clamp-with-defaults', skills: ['crud-validation'], fn: 'clampTo', desc: 'clamps `n` into [min, max] where min defaults to 0 and max defaults to 100', cases: [{ args: [150], expect: 100 }, { args: [-5], expect: 0 }, { args: [50], expect: 50 }, { args: [5, 1, 3], expect: 3 }], sol: 'export function clampTo(n, min = 0, max = 100) {\n  return Math.min(max, Math.max(min, n));\n}', nudge: "This is clamp again, with defaults for the two bounds.", hint: 'Same clamp as before, but the bounds have defaults.', why: 'Defaults encode the common case (percent-style 0-100) while keeping the general form reachable. The clamp itself is the min-of-max sandwich from the numbers lesson — tools composing across lessons.' },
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
      slug: 'full-name',
      title: 'Optional middle name',
      prompt:
        "Export `fullName(first, last, middle)` returning `'First Middle Last'` when a middle name is given and `'First Last'` otherwise (middle missing or undefined).",
      fn: 'fullName',
      cases: [
        { args: ['Ada', 'Lovelace'], expect: 'Ada Lovelace' },
        { args: ['Grace', 'Hopper', 'Brewster'], expect: 'Grace Brewster Hopper' },
        { args: ['Jean', 'Sartre', 'Paul'], expect: "Jean Paul Sartre", label: "another middle name" },
      ],
      difficulty: 2,
      starter: 'export function fullName(first, last, middle) {\n  // your code here\n}\n',
      solution: code`
        export function fullName(first, last, middle) {
          if (middle === undefined) return \`\${first} \${last}\`;
          return \`\${first} \${middle} \${last}\`;
        }
      `,
      hints: [
        'A parameter that was never passed holds undefined.',
        'Guard on `middle === undefined`, return early.',
      ],
      explanation:
        'An unpassed parameter is `undefined`, which the early return detects — one branch per shape, each returning its own template. Note the optional parameter goes LAST in the signature even though it appears in the middle of the output; parameter order serves the caller, not the output format.',
    }),
    fnEx({
      slug: 'safe-divide',
      skills: ['crud-validation'],
      title: 'Early return: safe division',
      prompt:
        'Export `safeDivide(a, b)` that returns `a / b`, but returns `null` early when `b` is `0` (checked first, as a guard clause).',
      fn: 'safeDivide',
      cases: [
        { args: [10, 2], expect: 5 },
        { args: [7, 0], expect: null },
        { args: [0, 5], expect: 0 },
      ],
      difficulty: 2,
      starter: 'export function safeDivide(a, b) {\n  // your code here\n}\n',
      solution: 'export function safeDivide(a, b) {\n  if (b === 0) return null;\n  return a / b;\n}',
      hints: ["Check for the bad input first and return early; the normal case comes after.", 'Guard first, divide second.'],
      explanation:
        'The guard converts the one dangerous input into an explicit sentinel (`null`) before the happy path runs. Dividing zero BY something is fine (`0 / 5` is 0) — only a zero divisor is guarded, which the test for `(0, 5)` confirms.',
    }),
    fnEx({
      slug: 'avg-of-rest',
      skills: ['data-transformation'],
      title: 'Average of any count',
      prompt:
        'Export `avgOf(...nums)` returning the mean of all numeric arguments, or `0` when called with none.',
      fn: 'avgOf',
      cases: [
        { args: [2, 4, 6], expect: 4 },
        { args: [], expect: 0 },
        { args: [10], expect: 10 },
      ],
      difficulty: 2,
      starter: 'export function avgOf(...nums) {\n  // your code here\n}\n',
      solution: code`
        export function avgOf(...nums) {
          if (nums.length === 0) return 0;
          let total = 0;
          for (const n of nums) total += n;
          return total / nums.length;
        }
      `,
      hints: [
        "Collect the numbers with a rest parameter; with none, there is nothing to divide by.",
        'Guard the empty case (0/0 is NaN!), then sum and divide.',
      ],
      explanation:
        'Rest + guard + fold: the empty-call guard prevents `0 / 0` → `NaN` from leaking out silently. The rest array makes "any number of arguments" the same problem as "an array of numbers" — one mental model for both.',
    }),
    codeEx({
      slug: 'build-url-challenge',
      title: 'Challenge: URL builder',
      prompt: code`
        Export \`buildUrl(base, path = '', ...segments)\`:
        - Start from \`base\` with any trailing \`/\` removed.
        - If \`path\` is non-empty, append \`'/' + path\`.
        - Append \`'/' + segment\` for each extra segment.
        - \`buildUrl('https://api.dev/', 'users', '42', 'posts')\` → \`'https://api.dev/users/42/posts'\`
        - \`buildUrl('https://api.dev')\` → \`'https://api.dev'\`
      `,
      difficulty: 3,
      starter: "export function buildUrl(base, path = '', ...segments) {\n  // your code here\n}\n",
      solution: code`
        export function buildUrl(base, path = '', ...segments) {
          let url = base.endsWith('/') ? base.slice(0, -1) : base;
          if (path !== '') url += '/' + path;
          for (const seg of segments) {
            url += '/' + seg;
          }
          return url;
        }
      `,
      tests: [
        { name: 'full path with segments', code: "assert.equal(typeof mod.buildUrl, 'function', 'export buildUrl'); assert.equal(mod.buildUrl('https://api.dev/', 'users', '42', 'posts'), 'https://api.dev/users/42/posts');" },
        { name: 'base only', code: "assert.equal(mod.buildUrl('https://api.dev'), 'https://api.dev');" },
        { name: 'base with slash, no path', code: "assert.equal(mod.buildUrl('https://api.dev/'), 'https://api.dev');" },
        { name: 'path only', code: "assert.equal(mod.buildUrl('https://api.dev', 'health'), 'https://api.dev/health');" },
      ],
      hints: [
        'endsWith("/") + slice(0, -1) normalizes the base.',
        'The default path of "" makes the no-path call safe to check with !==.',
        'Loop the rest array, appending "/" + segment each time.',
      ],
      explanation:
        'All three parameter tools in one signature: a required base, a defaulted path (so `buildUrl(base)` works without undefined leaking into the string), and a rest parameter for open-ended segments. Normalizing the trailing slash FIRST means every append can safely add its own `/` — fixing the joint once instead of special-casing every append.',
    }),
  ]
);

// ---------- Lesson: arrow functions ----------

const arrowsLesson = lesson(
  'arrow-functions',
  'Arrow Functions',
  `
## The compact function syntax

\`\`\`js
const double = (n) => n * 2;             // implicit return: no braces, no 'return'
const add = (a, b) => a + b;             // multiple params need parens
const greet = (name) => {                // braces = statement body:
  const msg = \`Hi, \${name}\`;            //   now 'return' is required
  return msg;
};
const toPair = (n) => ({ value: n });    // returning an object literal: wrap in parens!
\`\`\`

Walk the forms: with **no braces**, the single expression after \`=>\` is returned automatically. Add braces and you have a normal body — forgetting \`return\` inside braces is the #1 arrow bug (the function silently returns \`undefined\`). The last line shows the object-literal trap: bare \`{ value: n }\` after \`=>\` parses as a code **block**, not an object, so the literal must be wrapped in parentheses.

### Where arrows shine: callbacks

\`\`\`js
const prices = [100, 250, 40];
const doubled = prices.map((p) => p * 2);        // [200, 500, 80]
const cheap = prices.filter((p) => p < 150);     // [100, 40]
\`\`\`

Inline, single-purpose, no name needed — exactly what array methods want. (Arrows also don't have their own \`this\`, which matters later with objects and classes; for pure functions it changes nothing.)

### Common mistakes

- \`(n) => { n * 2 }\` — braces without return: returns \`undefined\`.
- \`(n) => { value: n }\` — block, not object. Use \`(n) => ({ value: n })\`.
- Arrows are expressions: they are never hoisted, so define before use.
`,
  [
    quiz({
      slug: 'quiz-arrow-implicit',
      prompt:
        'What does `f(3)` return?\n```js\nconst f = (n) => { n + 1 };\n```',
      options: ['`4`', '`undefined`', '`3`', 'SyntaxError'],
      answer: 1,
      explanation:
        'Braces make a statement body, and this body never says `return` — so the expression `n + 1` is computed and discarded, and the call returns `undefined`. Either drop the braces (`(n) => n + 1`) or add the return.',
    }),
    quiz({
      slug: 'quiz-arrow-object',
      prompt: 'Which arrow correctly returns the object `{ id: 7 }`?',
      options: [
        '`() => { id: 7 }`',
        '`() => ({ id: 7 })`',
        '`() => return { id: 7 }`',
        '`() => (( id: 7 ))`',
      ],
      answer: 1,
      explanation:
        'After `=>`, a bare `{` starts a code block, so option A is a block containing a label — returning undefined. Wrapping the literal in parentheses forces it to parse as an expression: `({ id: 7 })`.',
    }),
    outputEx({
      slug: 'output-arrow-map',
      skills: ['higher-order-functions', 'data-transformation'],
      code: code`
        const nums = [1, 2, 3];
        const squared = nums.map((n) => n * n);
        const big = nums.filter((n) => n >= 2);
        console.log(squared);
        console.log(big);
        console.log(nums);
      `,
      difficulty: 2,
      hints: ['map and filter both return NEW arrays.'],
      explanation:
        'map transforms each element ([1, 4, 9]); filter keeps those passing the test ([2, 3]). Neither touches the original — the final log proves `nums` is still [1, 2, 3].',
    }),
    ...variants(
      [
        { slug: 'arrow-triple', fn: 'triple', desc: 'triples a number — as a one-line arrow with implicit return (`export const triple = ...`)', cases: [{ args: [3], expect: 9 }, { args: [0], expect: 0 }, { args: [-2], expect: -6 }], sol: 'export const triple = (n) => n * 3;', nudge: "An arrow with an expression body returns that expression automatically.", hint: 'No braces, no return keyword — the expression IS the result.', why: 'With no braces, the expression after the arrow is implicitly returned. This is the tersest function form JavaScript has, ideal for one-expression transforms.' },
        { slug: 'arrow-is-positive', fn: 'isPositive', desc: 'returns `true` when n > 0 — as an arrow with implicit return', cases: [{ args: [5], expect: true }, { args: [-1], expect: false }, { args: [0], expect: false }], sol: 'export const isPositive = (n) => n > 0;', nudge: "The comparison itself is the value to return.", hint: 'The comparison is the whole body.', why: 'Predicate arrows like this are the natural partners of filter/some/every — short enough to write inline, but exporting a named one makes it reusable and testable.' },
        { slug: 'arrow-full-greeting', fn: 'shoutGreeting', desc: "returns `'HELLO, NAME!'` (upper-cased name) — arrow with implicit return and a template literal", cases: [{ args: ['ada'], expect: 'HELLO, ADA!' }, { args: ['Bob'], expect: 'HELLO, BOB!' }, { args: ['mIxEd'], expect: 'HELLO, MIXED!', label: 'mixed case' }], sol: 'export const shoutGreeting = (name) => `HELLO, ${name.toUpperCase()}!`;', nudge: "Upper-case the name and put it in the template; it can all be one expression.", hint: 'Template literals are expressions, so they can be implicit-returned.', why: 'A template literal is a single expression no matter how much it interpolates, so it fits the implicit-return form. Method calls inside the interpolation are fine.' },
        { slug: 'arrow-make-user', fn: 'makeUser', desc: 'takes `(name, age)` and returns the object `{ name, age, active: true }` — as an arrow with implicit return (remember the parentheses trick)', cases: [{ args: ['Ada', 36], expect: { name: 'Ada', age: 36, active: true } }, { args: ['Bo', 1], expect: { name: 'Bo', age: 1, active: true } }, { args: ['', 0], expect: { name: '', age: 0, active: true }, label: 'falsy values are kept' }], sol: 'export const makeUser = (name, age) => ({ name, age, active: true });', nudge: "An arrow body that starts with { is read as a block, not an object.", hint: 'Wrap the object literal in ( ) or it parses as a block.', why: 'The parentheses force `{...}` to be read as an object expression rather than a function body. Inside it, `{ name, age }` is property shorthand — the variable name doubles as the key.' },
        { slug: 'arrow-two-arg', fn: 'rectPerimeter', desc: 'returns the perimeter of a rectangle, 2 × (w + h) — as a two-parameter arrow', cases: [{ args: [3, 4], expect: 14 }, { args: [5, 5], expect: 20 }, { args: [0.5, 2], expect: 5, label: 'decimals' }], sol: 'export const rectPerimeter = (w, h) => 2 * (w + h);', nudge: "With two parameters the arrow needs parentheses around them; the body is the formula.", hint: 'Two parameters always need the surrounding parens: (w, h) =>.', why: 'Only a single parameter may drop its parentheses; two or more (and zero) require them. The body stays an implicit-return expression regardless of parameter count.' },
        { slug: 'arrow-negate', fn: 'negate', desc: 'returns the arithmetic negation of a number (5 → -5) — one-line arrow', cases: [{ args: [5], expect: -5 }, { args: [-3], expect: 3 }, { args: [1.5], expect: -1.5 }], sol: 'export const negate = (n) => -n;', nudge: "Flip the sign of the number in a one-expression arrow.", hint: 'Unary minus is the whole body.', why: 'The smallest useful arrow: one parameter, one operator. Unary minus flips the sign both ways, so negate(negate(x)) is x.' },
        { slug: 'arrow-first-char', fn: 'firstLetter', desc: 'returns the first character of a non-empty string, upper-cased — one-line arrow', cases: [{ args: ['hello'], expect: 'H' }, { args: ['ada'], expect: 'A' }, { args: ['éclair'], expect: 'É', label: 'non-ASCII first letter' }], sol: 'export const firstLetter = (s) => s[0].toUpperCase();', nudge: "Take the first character, then change its case.", hint: 'Index then method call — still one expression.', why: 'Chained operations (index, then method) remain a single expression, so the implicit-return form still applies. Arrows are not limited to arithmetic.' },
        { slug: 'arrow-avg-two', fn: 'avgTwo', desc: 'returns the mean of two numbers — one-line arrow', cases: [{ args: [4, 6], expect: 5 }, { args: [0, 0], expect: 0 }, { args: [1, 2], expect: 1.5 }], sol: 'export const avgTwo = (a, b) => (a + b) / 2;', nudge: "Division happens before addition unless you group the sum.", hint: 'Parenthesize the sum before dividing.', why: 'Without the parentheses, `a + b / 2` divides only b (precedence). The arrow form offers no protection against precedence mistakes — the expression rules are unchanged.' },
        { slug: 'arrow-between', fn: 'between', desc: 'returns `true` when `n` is strictly between `lo` and `hi` (exclusive both ends) — one-line arrow taking (n, lo, hi)', cases: [{ args: [5, 1, 10], expect: true }, { args: [1, 1, 10], expect: false }, { args: [10, 1, 10], expect: false }], sol: 'export const between = (n, lo, hi) => n > lo && n < hi;', nudge: "Strictly between means both ends are excluded.", hint: 'Two strict comparisons joined with &&.', why: 'Exclusive bounds mean strict `>` and `<` — the endpoints fail, as two of the three cases check. Logical operators are expressions too, so && fits the implicit return.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `// export const ${p.fn} = ... => ...\n// your code here\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'convert-to-arrows',
      title: 'Convert to arrows',
      prompt: code`
        Rewrite these two function declarations as arrow functions assigned to exported consts, keeping behavior identical:
        - \`half(n)\` → n / 2 (one-liner, implicit return)
        - \`clampPercent(n)\` → n clamped into [0, 100] (needs a body or nested ternaries — your choice)
      `,
      difficulty: 2,
      starter: code`
        // Rewrite as arrows:
        // export function half(n) { return n / 2; }
        // export function clampPercent(n) {
        //   if (n < 0) return 0;
        //   if (n > 100) return 100;
        //   return n;
        // }
      `,
      solution: code`
        export const half = (n) => n / 2;

        export const clampPercent = (n) => {
          if (n < 0) return 0;
          if (n > 100) return 100;
          return n;
        };
      `,
      tests: [
        { name: 'half works', code: "assert.equal(typeof mod.half, 'function', 'export half'); assert.equal(mod.half(10), 5);" },
        { name: 'clamp low', code: 'assert.equal(mod.clampPercent(-5), 0);' },
        { name: 'clamp high', code: 'assert.equal(mod.clampPercent(250), 100);' },
        { name: 'clamp passthrough', code: 'assert.equal(mod.clampPercent(42), 42);' },
      ],
      hints: [
        'half is a single expression — drop braces and return.',
        'clampPercent has multiple statements — keep braces and explicit returns.',
      ],
      explanation:
        'The two conversions demonstrate the decision rule: single expression → implicit return; multiple statements → braces plus explicit returns. Forcing clampPercent into nested ternaries would work but reads worse — brevity is not the goal, clarity is.',
    }),
    codeEx({
      slug: 'arrow-callbacks',
      skills: ['higher-order-functions', 'data-transformation'],
      reviewOf: 'js-fundamentals/functions/arrow-functions/arrow-pipeline-challenge',
      title: 'Arrows as callbacks',
      prompt: code`
        Export \`labelNumbers(nums)\` that uses \`.map\` with an inline arrow to turn each number into the string \`'#N'\`, e.g. \`[1, 2]\` → \`['#1', '#2']\`.
        Export \`positives(nums)\` that uses \`.filter\` with an inline arrow to keep only numbers greater than 0.
      `,
      difficulty: 2,
      starter: code`
        export function labelNumbers(nums) {
          // use nums.map with an arrow
        }

        export function positives(nums) {
          // use nums.filter with an arrow
        }
      `,
      solution: code`
        export function labelNumbers(nums) {
          return nums.map((n) => \`#\${n}\`);
        }

        export function positives(nums) {
          return nums.filter((n) => n > 0);
        }
      `,
      tests: [
        { name: 'labelNumbers maps to #N', code: "assert.equal(typeof mod.labelNumbers, 'function', 'export labelNumbers'); assert.deepStrictEqual(mod.labelNumbers([1, 2, 3]), ['#1', '#2', '#3']);" },
        { name: 'labelNumbers empty', code: 'assert.deepStrictEqual(mod.labelNumbers([]), []);' },
        { name: 'positives filters', code: "assert.equal(typeof mod.positives, 'function', 'export positives'); assert.deepStrictEqual(mod.positives([-2, 0, 3, 5]), [3, 5]);" },
      ],
      hints: [
        'map wants a transform arrow: (n) => new value.',
        'filter wants a predicate arrow: (n) => boolean.',
        'Remember to RETURN the result of map/filter.',
      ],
      explanation:
        'map pairs with a transform (value in, value out) and filter with a predicate (value in, boolean out) — the arrow syntax keeps each rule small enough to read at the call site. The classic slip is forgetting to return the array the method produces; map and filter never mutate, they hand you a new array you must pass along.',
    }),
    codeEx({
      slug: 'arrow-pipeline-challenge',
      skills: ['higher-order-functions', 'closures'],
      title: 'Challenge: tiny pipeline',
      prompt: code`
        Export \`pipeline(...fns)\` that returns a NEW function. The returned function takes one value and feeds it through each \`fn\` left to right:
        \`\`\`
        const f = pipeline((n) => n + 1, (n) => n * 2);
        f(3)  // (3 + 1) * 2 = 8
        \`\`\`
        With no functions, the returned function returns its input unchanged.
      `,
      difficulty: 3,
      starter: 'export function pipeline(...fns) {\n  // return a function\n}\n',
      solution: code`
        export function pipeline(...fns) {
          return (value) => {
            let result = value;
            for (const fn of fns) {
              result = fn(result);
            }
            return result;
          };
        }
      `,
      tests: [
        { name: 'two-step pipeline', code: "assert.equal(typeof mod.pipeline, 'function', 'export pipeline'); const f = mod.pipeline((n) => n + 1, (n) => n * 2); assert.equal(f(3), 8);" },
        { name: 'order matters', code: 'const g = mod.pipeline((n) => n * 2, (n) => n + 1); assert.equal(g(3), 7);' },
        { name: 'empty pipeline is identity', code: 'const id = mod.pipeline(); assert.equal(id(42), 42);' },
        { name: 'strings flow through', code: "const s = mod.pipeline((x) => x.trim(), (x) => x.toUpperCase()); assert.equal(s('  hi  '), 'HI');" },
      ],
      hints: [
        'pipeline returns an arrow: (value) => { ... }.',
        'Inside, loop over fns, threading the value through each call.',
        'Zero functions means the loop never runs — the input falls through.',
      ],
      explanation:
        'A function that builds and returns another function: the rest parameter captures the steps, and the returned arrow closes over `fns`, re-running them for every input. The accumulation loop threads `result` through each step, so order matters (the tests prove `+1 then ×2` differs from `×2 then +1`). This is function composition — the idea under middleware chains and data pipelines.',
    }),
  ]
);

// ---------- Lesson: scope basics ----------

const scopeLesson = lesson(
  'scope-basics',
  'Block Scope, Shadowing, Closures',
  `
## Where a variable lives

\`let\` and \`const\` are **block-scoped**: they exist only inside the nearest \`{ ... }\` — a function body, an if-block, a loop body.

\`\`\`js
function demo() {
  const x = 'outer';
  if (true) {
    const x = 'inner';     // a DIFFERENT x, shadowing the outer one
    console.log(x);        // 'inner'
  }
  console.log(x);          // 'outer' — untouched
}
\`\`\`

Line by line: the inner \`const x\` **shadows** the outer one — inside the if-block, the name \`x\` refers to the inner binding; the outer survives unchanged and reappears after the block closes. Shadowing is legal but a common source of confusion: you think you updated a variable, but you actually created a new one.

### Closures: functions remember their birthplace

An inner function keeps access to its outer function's variables — even after the outer function has returned:

\`\`\`js
function makeCounter() {
  let count = 0;             // lives on, privately, inside the closure
  return function () {
    count++;
    return count;
  };
}
const next = makeCounter();
next(); // 1
next(); // 2 — count persisted between calls!
\`\`\`

\`count\` is invisible from outside — no code can reset it except the returned function. Each call to \`makeCounter()\` creates a **fresh, independent** count. This is JavaScript's original private state mechanism, and it is how event handlers, debouncers and React hooks remember things.

### Common mistakes

- Reassigning when you meant to declare (or vice versa) — shadowing bugs.
- Expecting two counters from the same \`makeCounter()\` call to be independent — independence comes from separate CALLS.
- Declaring loop accumulators inside the loop block, resetting them every pass.
`,
  [
    quiz({
      slug: 'quiz-block-scope',
      prompt:
        'What happens?\n```js\nif (true) {\n  let secret = 42;\n}\nconsole.log(secret);\n```',
      options: [
        'Prints `42`',
        'Prints `undefined`',
        'Throws `ReferenceError: secret is not defined`',
        'Prints `null`',
      ],
      answer: 2,
      explanation:
        '`let` is block-scoped: `secret` exists only inside the if-block. Outside it, the name is simply not defined, so reading it throws a ReferenceError. (With legacy `var`, this would have printed 42 — one reason var is avoided.)',
    }),
    outputEx({
      slug: 'output-shadowing',
      code: code`
        const label = 'outer';
        function show() {
          const label = 'inner';
          console.log(label);
        }
        show();
        console.log(label);
      `,
      explanation:
        "The function's own `label` shadows the module-level one, so the call prints 'inner'. The outer binding was never touched — the final log prints 'outer'. Two variables, one name, no conflict.",
    }),
    outputEx({
      slug: 'output-closure-counter',
      skills: ['closures'],
      code: code`
        function makeCounter() {
          let count = 0;
          return function () {
            count++;
            return count;
          };
        }
        const a = makeCounter();
        const b = makeCounter();
        console.log(a());
        console.log(a());
        console.log(b());
      `,
      difficulty: 2,
      hints: ['Each CALL to makeCounter creates a brand-new count variable.'],
      explanation:
        'a and b are closures over two separate `count` variables, created by two separate makeCounter() calls. a() increments its own count twice (1, 2); b() starts fresh at 1. Closure state belongs to the call that created it.',
    }),
    ...variants(
      [
        { slug: 'make-adder', skills: ['closures'], fn: 'makeAdder', desc: 'returns a function: `makeAdder(5)` gives a function that adds 5 to its argument', tests: [{ name: 'adds the captured amount', code: "assert.equal(typeof mod.makeAdder, 'function', 'export makeAdder'); const add5 = mod.makeAdder(5); assert.equal(typeof add5, 'function', 'makeAdder must return a function'); assert.equal(add5(10), 15);" }, { name: 'independent adders', code: 'const add2 = mod.makeAdder(2); const add10 = mod.makeAdder(10); assert.equal(add2(1), 3); assert.equal(add10(1), 11);' }, { name: 'negative amounts', code: 'assert.equal(mod.makeAdder(-3)(10), 7);' }], sol: 'export function makeAdder(amount) {\n  return (n) => n + amount;\n}', starter: 'export function makeAdder(amount) {\n  // return a function that uses amount\n}\n', hints: ['Return an arrow that references the parameter `amount`.', 'The returned arrow closes over amount — it remembers it forever.'], why: 'The returned arrow closes over `amount`: the parameter outlives the call because the inner function still references it. Every makeAdder call captures its own amount, which is why add2 and add10 do not interfere.' },
        { slug: 'make-greeter', skills: ['closures'], fn: 'makeGreeter', desc: "returns a function: `makeGreeter('Hi')` gives a function so that calling it with `'Ada'` returns `'Hi, Ada!'`", tests: [{ name: 'uses the captured greeting', code: "assert.equal(typeof mod.makeGreeter, 'function', 'export makeGreeter'); const hi = mod.makeGreeter('Hi'); assert.equal(hi('Ada'), 'Hi, Ada!');" }, { name: 'different greeting captured', code: "const yo = mod.makeGreeter('Yo'); assert.equal(yo('Bob'), 'Yo, Bob!');" }, { name: 'two greeters do not share their greeting', code: "const hi = mod.makeGreeter('Hi'); const yo = mod.makeGreeter('Yo'); assert.equal(hi('Ada'), 'Hi, Ada!'); assert.equal(yo('Ada'), 'Yo, Ada!');" }], sol: 'export function makeGreeter(greeting) {\n  return (name) => `${greeting}, ${name}!`;\n}', starter: 'export function makeGreeter(greeting) {\n  // return a function taking a name\n}\n', hints: ["makeGreeter returns a function, and that function still sees the greeting it was created with.", 'The outer function captures the greeting; the inner one supplies the name.'], why: 'A two-stage function: configuration (the greeting) is captured first, data (the name) arrives later. This configure-now-use-later split is the practical face of closures — loggers with prefixes, formatters with locales, handlers with ids.' },
        { slug: 'make-toggle', skills: ['closures'], fn: 'makeToggle', desc: 'returns a function that alternates between `true` and `false`, starting with `true` on the first call', tests: [{ name: 'alternates true/false', code: "assert.equal(typeof mod.makeToggle, 'function', 'export makeToggle'); const t = mod.makeToggle(); assert.strictEqual(t(), true); assert.strictEqual(t(), false); assert.strictEqual(t(), true);" }, { name: 'independent toggles', code: 'const a = mod.makeToggle(); const b = mod.makeToggle(); a(); assert.strictEqual(b(), true);' }, { name: 'interleaved toggles keep separate state', code: "const a = mod.makeToggle(); const b = mod.makeToggle(); assert.deepStrictEqual([a(), b(), a(), b(), a()], [true, true, false, false, true]);" }], sol: 'export function makeToggle() {\n  let on = false;\n  return () => {\n    on = !on;\n    return on;\n  };\n}', starter: 'export function makeToggle() {\n  // your code here\n}\n', hints: ['Keep a boolean in the closure; flip it with ! on every call.', 'Start it at false so the first flip returns true.'], why: 'The closure variable `on` persists between calls, and `on = !on` flips it each time. Starting at `false` makes the first call flip to `true` — initializing closure state to "one step before the first desired output" is a recurring trick.' },
        { slug: 'make-multiplier', skills: ['closures'], fn: 'makeMultiplier', desc: 'returns a function: `makeMultiplier(3)` gives a function that multiplies its argument by 3', tests: [{ name: 'multiplies by the captured factor', code: "assert.equal(typeof mod.makeMultiplier, 'function', 'export makeMultiplier'); const by3 = mod.makeMultiplier(3); assert.equal(by3(4), 12);" }, { name: 'independent multipliers', code: 'const by2 = mod.makeMultiplier(2); const by10 = mod.makeMultiplier(10); assert.equal(by2(5), 10); assert.equal(by10(5), 50);' }, { name: 'zero, negative and decimal factors', code: "assert.equal(mod.makeMultiplier(0)(7), 0); assert.equal(mod.makeMultiplier(-2)(4), -8); assert.equal(mod.makeMultiplier(1.5)(2), 3);" }], sol: 'export function makeMultiplier(factor) {\n  return (n) => n * factor;\n}', starter: 'export function makeMultiplier(factor) {\n  // return a function\n}\n', hints: ["The returned function remembers the factor through a closure and multiplies its own argument by it.", 'Same shape as makeAdder with × instead of +.'], why: 'Structurally identical to makeAdder — the factory pattern is operation-agnostic. Seeing the same closure shape twice with different operations is how the pattern becomes recognizable on sight.' },
        { slug: 'make-id-gen', skills: ['closures'], reviewOf: 'js-fundamentals/functions/scope-basics/bank-account-challenge', fn: 'makeIdGenerator', desc: 'returns a function producing sequential ids: first call → 1, then 2, 3, …', tests: [{ name: 'sequential ids', code: "assert.equal(typeof mod.makeIdGenerator, 'function', 'export makeIdGenerator'); const next = mod.makeIdGenerator(); assert.equal(next(), 1); assert.equal(next(), 2); assert.equal(next(), 3);" }, { name: 'generators do not share state', code: 'const a = mod.makeIdGenerator(); const b = mod.makeIdGenerator(); a(); a(); assert.equal(b(), 1);' }, { name: 'interleaved generators each count from 1', code: "const a = mod.makeIdGenerator(); const b = mod.makeIdGenerator(); assert.deepStrictEqual([a(), b(), a(), b(), b()], [1, 1, 2, 2, 3]);" }], sol: 'export function makeIdGenerator() {\n  let id = 0;\n  return () => {\n    id++;\n    return id;\n  };\n}', starter: 'export function makeIdGenerator() {\n  // your code here\n}\n', hints: ['A counter closure that returns the incremented value.', 'Increment BEFORE returning so the first call yields 1.'], why: 'Identical machinery to makeCounter, applied to the single most common real need for it: unique sequential ids for list keys, DOM elements and optimistic records. Increment-then-return makes the sequence start at 1.' },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export \`${p.fn}\` that ${p.desc}. The returned function must keep its state/configuration in a closure.`,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: p.hints,
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'no-shadow-sum',
      skills: ['data-transformation'],
      title: 'Spot the shadowing',
      prompt: code`
        Export \`sumPositive(nums)\` that sums only the positive numbers in the array. Careful: declare the accumulator ONCE, outside the loop — declaring it inside would reset it every iteration.
      `,
      fn: 'sumPositive',
      cases: [
        { args: [[1, -2, 3]], expect: 4 },
        { args: [[-1, -2]], expect: 0 },
        { args: [[]], expect: 0 },
      ],
      difficulty: 2,
      starter: 'export function sumPositive(nums) {\n  // your code here\n}\n',
      solution: code`
        export function sumPositive(nums) {
          let total = 0;
          for (const n of nums) {
            if (n > 0) total += n;
          }
          return total;
        }
      `,
      hints: ["A variable declared inside the loop body is created fresh on every pass.", 'The accumulator belongs in the function scope; the loop variable in the loop scope.'],
      explanation:
        'Scope placement is the whole exercise: `total` must live in the function body (surviving all iterations) while `n` is fresh per iteration. Putting `let total = 0` inside the loop body is the classic scope bug — every pass would shadow… actually re-create it, and the function would return just the last positive number checked, or 0.',
    }),
    codeEx({
      slug: 'fix-shadow-bug',
      skills: ['data-transformation'],
      title: 'Fix the shadowing bug',
      prompt:
        'This function should collect names of items that are in stock, but it always returns an empty array. The bug: an inner declaration shadows the outer `found`. Fix it (change ONE line).',
      difficulty: 2,
      starter: code`
        export function inStockNames(items) {
          let found = [];
          for (const item of items) {
            if (item.stock > 0) {
              let found = [...found, item.name];   // bug: new variable!
            }
          }
          return found;
        }
      `,
      solution: code`
        export function inStockNames(items) {
          let found = [];
          for (const item of items) {
            if (item.stock > 0) {
              found = [...found, item.name];
            }
          }
          return found;
        }
      `,
      tests: [
        { name: 'collects in-stock names', code: "assert.equal(typeof mod.inStockNames, 'function', 'export inStockNames'); assert.deepStrictEqual(mod.inStockNames([{ name: 'a', stock: 2 }, { name: 'b', stock: 0 }, { name: 'c', stock: 1 }]), ['a', 'c']);" },
        { name: 'none in stock', code: "assert.deepStrictEqual(mod.inStockNames([{ name: 'x', stock: 0 }]), []);" },
        { name: 'empty input', code: 'assert.deepStrictEqual(mod.inStockNames([]), []);' },
      ],
      hints: [
        'The inner `let found` declares a NEW variable that dies at the end of the if-block.',
        'Remove the `let` so the line assigns to the outer variable instead.',
      ],
      explanation:
        'The stray `let` turned an assignment into a declaration, creating a block-local `found` that vanished at the closing brace while the outer array stayed empty. Deleting `let` makes the line reach the outer binding. When a variable mysteriously "never updates", look for an accidental redeclaration shadowing it.',
    }),
    codeEx({
      slug: 'bank-account-challenge',
      skills: ['closures'],
      title: 'Challenge: closure bank account',
      prompt: code`
        Export \`makeAccount(initial)\` returning an object with three function properties sharing ONE private balance:
        - \`deposit(amount)\` — adds amount (ignore amounts <= 0), returns the new balance
        - \`withdraw(amount)\` — subtracts amount and returns the new balance, but returns \`null\` (balance unchanged) if amount <= 0 or exceeds the balance
        - \`getBalance()\` — returns the current balance
        The balance must NOT be a property on the returned object — it lives only in the closure.
      `,
      difficulty: 3,
      starter: 'export function makeAccount(initial) {\n  // your code here\n}\n',
      solution: code`
        export function makeAccount(initial) {
          let balance = initial;
          return {
            deposit(amount) {
              if (amount > 0) balance += amount;
              return balance;
            },
            withdraw(amount) {
              if (amount <= 0 || amount > balance) return null;
              balance -= amount;
              return balance;
            },
            getBalance() {
              return balance;
            },
          };
        }
      `,
      tests: [
        { name: 'deposit and read', code: "assert.equal(typeof mod.makeAccount, 'function', 'export makeAccount'); const acc = mod.makeAccount(100); assert.equal(acc.deposit(50), 150); assert.equal(acc.getBalance(), 150);" },
        { name: 'withdraw within balance', code: 'const acc = mod.makeAccount(100); assert.equal(acc.withdraw(30), 70);' },
        { name: 'overdraw → null, unchanged', code: 'const acc = mod.makeAccount(10); assert.strictEqual(acc.withdraw(50), null); assert.equal(acc.getBalance(), 10);' },
        { name: 'invalid deposit ignored', code: 'const acc = mod.makeAccount(10); assert.equal(acc.deposit(-5), 10);' },
        { name: 'balance is private', code: 'const acc = mod.makeAccount(10); assert.strictEqual(acc.balance, undefined);' },
        { name: 'accounts are independent', code: 'const a = mod.makeAccount(5); const b = mod.makeAccount(5); a.deposit(10); assert.equal(b.getBalance(), 5);' },
      ],
      hints: [
        'Declare `let balance = initial` then return an object of functions.',
        'All three functions close over the SAME balance variable.',
        'withdraw validates before mutating — return null without touching balance.',
      ],
      explanation:
        'Three functions returned in one object all close over the same `balance`, so they share state while the outside world cannot touch it — the privacy test (`acc.balance` is undefined) proves the data lives in the closure, not on the object. The validate-before-mutate rule in withdraw keeps the account consistent even on rejected operations. This is the module/encapsulation pattern closures were made for.',
    }),
  ]
);

export default module_('functions', 'Functions', [
  declaringLesson,
  parametersLesson,
  arrowsLesson,
  scopeLesson,
  systemsViewLesson,
]);
