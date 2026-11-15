import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the course's core ideas, practiced through different teaching methods.
// This file is the reference pattern for every course's practice-lab module (see elihandoff/wave7-briefs.md).

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course. **Answer it in your head (or out loud) before you flip.**
Pulling an answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card returns in your review queue tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What does \`typeof null\` return?*

1. Commit to an answer first, for example "\`'null'\`".
2. Flip: the answer is \`'object'\`, a historical bug kept for compatibility.
3. You were wrong, so press **Again**. Being wrong and then seeing the correction is one of the strongest ways to learn.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
`, [
  flashcard({ slug: 'card-const-vs-let', front: 'When should you use `let` instead of `const`?', back: 'Only when the variable will be **reassigned** later. Default to `const`. Note that `const` stops reassignment of the binding, not mutation of an object it points to.', explanation: 'Defaulting to `const` documents intent: a reader knows the binding never changes.', skills: ['immutability'] }),
  flashcard({ slug: 'card-tdz', front: 'What happens if you read a `let` or `const` variable before the line that declares it?', back: 'It throws a `ReferenceError`. The variable exists from the start of its block but sits in the **temporal dead zone** until its declaration runs. A `var` would give `undefined` instead.', explanation: 'The temporal dead zone turns a silent `undefined` bug into a loud error at the exact line that misuses the variable.' }),
  flashcard({ slug: 'card-block-scope', front: 'Where can you use a `let` variable that was declared inside an `if` block?', back: 'Only inside that block (between its `{` and `}`). Outside the block the name is not defined, or it refers to a different outer variable.', explanation: '`let` and `const` are block-scoped, which keeps temporary variables from leaking into the rest of a function.' }),
  flashcard({ slug: 'card-typeof-null', front: 'What does `typeof null` return?', back: "`'object'`, a long-standing quirk kept for backward compatibility. Check for null with `value === null`.", explanation: 'Because of this quirk, `typeof x === "object"` is not enough to know you have a real object.' }),
  flashcard({ slug: 'card-undefined-vs-null', front: 'What is the difference in intent between `undefined` and `null`?', back: '`undefined` means "no value was ever set" (a missing argument or property). `null` is a value you assign on purpose to mean "deliberately empty".', explanation: 'JavaScript produces `undefined` on its own; `null` only appears when code chooses it, so it signals intent.' }),
  flashcard({ slug: 'card-strict-equality', front: 'Why prefer `===` over `==`?', back: '`===` compares without type coercion. `==` converts types first, so `0 == ""` and `null == undefined` are both `true`.', explanation: 'Strict equality makes comparisons predictable; reach for `==` only for the deliberate `x == null` idiom, if at all.' }),
  flashcard({ slug: 'card-falsy-values', front: 'List the falsy values in JavaScript.', back: '`false`, `0`, `-0`, `0n`, `""` (empty string), `null`, `undefined`, and `NaN`. Everything else is truthy, including `"0"`, `[]`, and `{}`.', explanation: 'Knowing the exact list prevents bugs like treating a valid `0` quantity as missing.' }),
  flashcard({ slug: 'card-nan-check', front: 'How do you reliably check whether a value is `NaN`?', back: '`Number.isNaN(value)`. `NaN === NaN` is `false`, and the global `isNaN("abc")` coerces its argument first, so it returns `true` for non-numbers.', explanation: '`NaN` is the only value not equal to itself, which is why a dedicated check exists.' }),
  flashcard({ slug: 'card-float-sum', front: 'Why is `0.1 + 0.2 === 0.3` false, and how should you compare such numbers?', back: 'Numbers are binary floating point, so `0.1 + 0.2` is `0.30000000000000004`. Compare with a tolerance: `Math.abs(a - b) < Number.EPSILON`, or work in whole units.', explanation: 'Many decimal fractions have no exact binary form, so tiny rounding errors appear after arithmetic.' }),
  flashcard({ slug: 'card-money-cents', front: 'How should you store and add money amounts in JavaScript?', back: 'As whole numbers of the smallest unit, such as **integer cents** (`1999` for $19.99). Convert to dollars only for display, for example `(cents / 100).toFixed(2)`.', explanation: 'Integer addition is exact, so totals never drift by a fraction of a cent.' }),
  flashcard({ slug: 'card-number-vs-parseint', front: 'What do `Number("12px")` and `parseInt("12px", 10)` return?', back: '`Number("12px")` is `NaN` because the whole string must be numeric. `parseInt("12px", 10)` is `12` because it reads digits until the first non-digit.', explanation: 'Use `Number` when junk after the digits should be rejected, and `parseInt` only when you really want the leading number.' }),
  flashcard({ slug: 'card-tofixed', front: 'What type does `(3.5).toFixed(2)` return?', back: 'A **string**: `"3.50"`. Adding two `toFixed` results with `+` concatenates them instead of summing.', explanation: '`toFixed` is a formatting tool for display, so do the math first and format last.' }),
  flashcard({ slug: 'card-default-params', front: 'When does a default parameter value apply?', back: 'When the argument is `undefined`, either missing or passed explicitly as `undefined`. Passing `null` does **not** trigger the default.', explanation: 'Defaults key on `undefined` only, so `f(null)` keeps `null`.' }),
  flashcard({ slug: 'card-template-literals', front: 'What two things do template literals (backticks) add over quoted strings?', back: 'Interpolation with `${expression}`, and literal multi-line strings.', explanation: 'Template literals replace error-prone `+` concatenation.' }),
  flashcard({ slug: 'card-strings-immutable', front: 'What happens when you run `word[0] = "X"` on a string?', back: 'Nothing changes. Strings are immutable, so the assignment is silently ignored (or throws in strict mode). Build a new string instead: `"X" + word.slice(1)`.', explanation: 'Every string method, such as `toUpperCase` or `slice`, returns a new string and leaves the original alone.' }),
  flashcard({ slug: 'card-nullish', front: 'How does `a ?? b` differ from `a || b`?', back: '`??` falls back to `b` only when `a` is `null` or `undefined`. `||` falls back for **any** falsy value, so `0 || 5` is `5` but `0 ?? 5` is `0`.', explanation: 'Use `??` for defaults whenever `0`, `""`, or `false` are valid values that must be kept.' }),
  flashcard({ slug: 'card-and-operator', front: 'What value does `a && b` produce?', back: 'If `a` is falsy, it returns `a` itself without evaluating `b`. Otherwise it returns `b`. So `user && user.name` is `null` when `user` is `null`.', explanation: '`&&` and `||` return one of their operands, not necessarily `true` or `false`.' }),
  flashcard({ slug: 'card-guard-clause', front: 'What is a guard clause?', back: 'An `if` at the top of a function that handles an invalid or special case and returns early, so the main logic below runs without extra nesting.', explanation: 'Guard clauses flatten nested `if/else` pyramids and put the edge cases where a reader sees them first.' }),
  flashcard({ slug: 'card-break-continue', front: 'Inside a loop, what is the difference between `break` and `continue`?', back: '`break` exits the loop entirely. `continue` skips the rest of the current iteration and moves on to the next one.', explanation: 'Use `continue` to skip items you do not care about and `break` to stop once you have found what you need.' }),
  flashcard({ slug: 'card-switch-fallthrough', front: 'What happens in a `switch` when a matching `case` has no `break` or `return`?', back: 'Execution **falls through** into the next case and keeps running its statements until it hits a `break`, a `return`, or the end of the switch.', explanation: 'Fall-through is useful for grouping cases on purpose but causes bugs when a `break` is forgotten.' }),
  flashcard({ slug: 'card-switch-strict', front: 'Which comparison does `switch` use to match a `case`?', back: 'Strict equality (`===`). So `switch ("2")` does not match `case 2:`. Convert the value first, for example `switch (Number(input))`.', explanation: 'Form input arrives as strings, which is a common reason a switch falls through to `default`.' }),
  flashcard({ slug: 'card-hoisting', front: 'Can you call a function before the line where it is defined?', back: 'Yes for a **function declaration** (`function f() {}`), because declarations are hoisted. No for a function expression or arrow assigned to `const`, which throws a `ReferenceError` before that line.', explanation: 'Hoisting moves whole function declarations to the top of their scope, but `const` bindings stay in the temporal dead zone.' }),
  flashcard({ slug: 'card-rest-params', front: 'What does `function sumAll(...nums)` give you inside the function?', back: '`nums` is a real array holding every argument passed, for example `[1, 2, 3]` for `sumAll(1, 2, 3)`. A rest parameter must be the last parameter.', explanation: 'Rest parameters replace the old `arguments` object with a proper array you can loop over.' }),
  flashcard({ slug: 'card-arrow-object', front: 'How do you make an arrow function return an object literal directly?', back: 'Wrap it in parentheses: `(name) => ({ name, active: true })`. Without them, the braces are read as a function body and the result is `undefined`.', explanation: 'An arrow body that starts with `{` is always a block, so parentheses force it to be an expression.' }),
  flashcard({ slug: 'card-closure', front: 'What is a closure?', back: 'A function that keeps access to the variables of the scope where it was created, even after that outer function has returned.', explanation: 'Closures let a factory like `makeCounter()` keep private state that only the returned function can change.', skills: ['closures'] }),
  flashcard({ slug: 'card-pure-function', front: 'What makes a function *pure*?', back: 'Same inputs always give the same output, and it has no side effects: no mutation of outside state and no I/O.', explanation: 'Pure functions are easy to test and reason about, which is why so many exercises ask for them.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
It isolates **program structure**: what must happen first, what belongs inside a block, and where values are returned. You don't have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: return the larger of two numbers. Scrambled:

\`\`\`js
  return a;
function max(a, b) {
}
  if (a > b) {
  }
  return b;
\`\`\`

Reasoning: the signature must come first and the closing brace last. Inside, the \`if\` opens, \`return a\` belongs inside it, the \`if\` closes, and the fallback \`return b\` comes after. The indentation is a clue: deeper lines live inside blocks.

### Common mistakes

- Ignoring indentation. It is a strong hint about nesting.
- Putting a \`return\` before code that still needs to run. Nothing after a \`return\` executes.
`, [
  parsonsEx({
    slug: 'parsons-describe-type', title: 'Describe a type', difficulty: 1,
    prompt: 'Arrange the lines into `describe(value)`, which returns `"null"` for `null` and the `typeof` result for everything else.',
    lines: ['function describe(value) {', '  if (value === null) return "null";', '  return typeof value;', '}'],
    distractors: ['  if (typeof value === "null") return "null";'],
    hints: ['What does `typeof null` actually return?', 'The null check must run before the general `typeof` return.'],
    explanation: '`typeof null` is `"object"`, so a `typeof` comparison can never detect null; the distractor is always false. The strict `value === null` check runs first and returns early, and every other value falls through to `typeof`.',
  }),
  parsonsEx({
    slug: 'parsons-cents-display', title: 'Cents to a price label', difficulty: 1,
    prompt: 'Arrange the lines into `centsToDisplay(cents)`, which turns `1999` into `"$19.99"` and `500` into `"$5.00"`.',
    lines: ['function centsToDisplay(cents) {', '  const dollars = cents / 100;', '  return "$" + dollars.toFixed(2);', '}'],
    distractors: ['  const dollars = Math.round(cents / 100);'],
    hints: ['Rounding to a whole dollar would lose the cents.'],
    explanation: 'Dividing by 100 gives the dollar amount with its fraction, and `toFixed(2)` formats exactly two decimals, so `5` becomes `"5.00"`. The distractor rounds to whole dollars, turning 1999 into `"$20.00"`.',
  }),
  parsonsEx({
    slug: 'parsons-capitalize', title: 'Capitalize a word',
    prompt: 'Arrange the lines into `capitalize(word)`: uppercase the first letter, lowercase the rest, and return `""` for an empty string.',
    lines: ['function capitalize(word) {', '  if (word === "") return "";', '  const first = word[0].toUpperCase();', '  return first + word.slice(1).toLowerCase();', '}'],
    hints: ['`word[0]` of an empty string is `undefined`. What must happen before you call a method on it?', 'The return uses `first`, so `first` must already exist.'],
    explanation: 'The guard comes first because `""[0]` is `undefined` and calling `.toUpperCase()` on it would throw. Then `first` is built, and the return combines it with the lowercased remainder from `slice(1)`. Strings are immutable, so you build a new one instead of changing `word`.',
  }),
  parsonsEx({
    slug: 'parsons-page-size', title: 'Page size with a real default',
    prompt: 'Arrange the lines into `pageSize(input)`: use 20 when `input` is `null` or `undefined`, keep `0` as a valid value, and cap the result at 100.',
    lines: ['function pageSize(input) {', '  const size = input ?? 20;', '  if (size > 100) return 100;', '  return size;', '}'],
    distractors: ['  const size = input || 20;'],
    hints: ['Which operator treats `0` as a real value?'],
    explanation: '`??` only falls back for `null` and `undefined`, so an explicit `0` survives. The `||` distractor would replace `0` with 20. The cap check runs before the final return so oversized values never escape.',
  }),
  parsonsEx({
    slug: 'parsons-letter-grade', title: 'Letter grade',
    prompt: 'Arrange the lines into `letterGrade(score)`: 90 and up is `"A"`, 80 and up is `"B"`, 70 and up is `"C"`, anything lower is `"F"`.',
    lines: ['function letterGrade(score) {', '  if (score >= 90) return "A";', '  if (score >= 80) return "B";', '  if (score >= 70) return "C";', '  return "F";', '}'],
    hints: ['A score of 95 passes all three checks. Which one must it reach first?'],
    explanation: 'Each check returns early, so the highest threshold must come first. If `>= 70` came first, a 95 would return `"C"`. The final `return "F"` only runs when every check failed.',
  }),
  parsonsEx({
    slug: 'parsons-leap-year', title: 'Leap year',
    prompt: 'Arrange the lines into `isLeapYear(year)`: divisible by 400 is a leap year, otherwise divisible by 100 is not, otherwise divisible by 4 is.',
    lines: ['function isLeapYear(year) {', '  if (year % 400 === 0) return true;', '  if (year % 100 === 0) return false;', '  return year % 4 === 0;', '}'],
    hints: ['The rules go from the most specific exception to the general rule.', '2000 is a leap year, 1900 is not. Which check separates them?'],
    explanation: 'The 400 rule overrides the 100 rule, which overrides the 4 rule, so the checks run in that order with early returns. 2000 hits the first return, 1900 hits the second, and 2024 reaches the final expression.',
  }),
  parsonsEx({
    slug: 'parsons-sum-array', title: 'Sum an array',
    prompt: 'Arrange the lines into `sum(numbers)`, which returns the total of an array of numbers.',
    lines: ['function sum(numbers) {', '  let total = 0;', '  for (const n of numbers) {', '    total += n;', '  }', '  return total;', '}'],
    distractors: ['  const total = 0;'],
    hints: ['The accumulator is reassigned, so think about which declaration allows that.', 'Return only after the loop has finished.'],
    explanation: 'The accumulator must be declared with `let` because `total += n` reassigns it; the `const` version is the distractor and would throw. The return sits after the loop closes so every element is added first.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-fizzbuzz-one', title: 'FizzBuzz for one number',
    prompt: 'Arrange the lines into `fizzbuzz(n)`: return `"FizzBuzz"` for multiples of 15, `"Fizz"` for multiples of 3, `"Buzz"` for multiples of 5, otherwise the number as a string.',
    lines: ['function fizzbuzz(n) {', '  if (n % 15 === 0) return "FizzBuzz";', '  if (n % 3 === 0) return "Fizz";', '  if (n % 5 === 0) return "Buzz";', '  return String(n);', '}'],
    hints: ['Which check is the most specific?', 'A multiple of 15 is also a multiple of 3 and 5, so its check must come first.'],
    explanation: 'Order matters because each `if` returns early. Checking 15 first ensures `FizzBuzz` wins over the less specific 3 and 5 checks; the final `return` handles everything else.',
  }),
  parsonsEx({
    slug: 'parsons-count-vowels', title: 'Count vowels',
    prompt: 'Arrange the lines into `countVowels(text)`, which counts a, e, i, o, u (case-insensitive).',
    lines: ['function countVowels(text) {', '  let count = 0;', '  for (const ch of text.toLowerCase()) {', '    if ("aeiou".includes(ch)) {', '      count++;', '    }', '  }', '  return count;', '}'],
    distractors: ['  for (const ch of text) {'],
    hints: ['Case-insensitive means normalizing before comparing.', 'Two loop headers are offered; only one handles uppercase vowels.'],
    explanation: 'Lowercasing the text once in the loop header makes the vowel check case-insensitive. The distractor loop would miss uppercase vowels such as the "A" in "Ada".',
  }),
  parsonsEx({
    slug: 'parsons-clamp', title: 'Clamp a value', difficulty: 1,
    prompt: 'Arrange the lines into `clamp(value, min, max)`, which limits `value` to the range `[min, max]`.',
    lines: ['function clamp(value, min, max) {', '  if (value < min) return min;', '  if (value > max) return max;', '  return value;', '}'],
    hints: ['Handle the two out-of-range cases before the normal case.'],
    explanation: 'Each guard returns early for one out-of-range side, so the final line only runs when the value is already inside the range.',
  }),
  parsonsEx({
    slug: 'parsons-factorial', title: 'Factorial with a loop',
    prompt: 'Arrange the lines into `factorial(n)`, which returns `1 * 2 * ... * n` (and `1` when `n` is 0).',
    lines: ['function factorial(n) {', '  let result = 1;', '  for (let i = 2; i <= n; i++) {', '    result *= i;', '  }', '  return result;', '}'],
    distractors: ['  for (let i = 0; i <= n; i++) {'],
    hints: ['What happens to a product if you ever multiply by 0?'],
    explanation: 'The product starts at 1 and the loop multiplies in 2 through `n`, including `n` because of `<=`. When `n` is 0 or 1 the loop never runs and the result stays 1. The distractor starts at 0, which would make every result 0.',
  }),
  parsonsEx({
    slug: 'parsons-tag-rest', title: 'Rest parameter',
    prompt: 'Arrange the lines into `tag(name, ...classes)`: `tag("p")` returns `"<p>"`, and `tag("p", "big", "red")` returns `\'<p class="big red">\'`.',
    lines: ['function tag(name, ...classes) {', '  if (classes.length === 0) return `<${name}>`;', '  return `<${name} class="${classes.join(" ")}">`;', '}'],
    distractors: ['function tag(...classes, name) {'],
    hints: ['Where must a rest parameter appear in the parameter list?'],
    explanation: 'A rest parameter collects the remaining arguments into an array, so it must be last; the distractor is a syntax error. The empty case returns early, and otherwise the class names are joined with spaces.',
  }),
  parsonsEx({
    slug: 'parsons-make-counter', title: 'Counter factory',
    prompt: 'Arrange the lines into `makeCounter()`, which returns a function that returns 1, then 2, then 3 on successive calls.',
    lines: ['function makeCounter() {', '  let count = 0;', '  return function () {', '    count++;', '    return count;', '  };', '}'],
    distractors: ['    let count = 0;'],
    hints: ['The count must survive between calls. Which scope keeps it alive?'],
    explanation: '`count` lives in the outer function, and the returned function closes over it, so each call sees the previous value. Declaring `count` inside the inner function (the distractor) would reset it to 0 on every call.',
    skills: ['closures'],
  }),
  parsonsEx({
    slug: 'parsons-parse-port', title: 'Parse a port from config',
    prompt: 'Arrange the lines into `parsePort(value)`: return the port as a number when `value` is a whole number from 1 to 65535, otherwise return 3000. Strings like `"80abc"` must be rejected.',
    lines: ['function parsePort(value) {', '  const port = Number(value);', '  if (!Number.isInteger(port) || port < 1 || port > 65535) return 3000;', '  return port;', '}'],
    distractors: ['  const port = parseInt(value, 10);'],
    hints: ['Which conversion accepts trailing junk and which rejects it?'],
    explanation: '`Number("80abc")` is `NaN`, which fails `Number.isInteger`, so junk is rejected. `parseInt` would quietly return 80. The range check catches 0 and values above 65535 before the valid port is returned.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-count-5xx', title: 'Count server errors in a log',
    prompt: 'Arrange the lines into `count5xx(lines)`. Each log line looks like `"GET 503 /api"`. Count the lines whose status is from 500 to 599.',
    lines: ['function count5xx(lines) {', '  let count = 0;', '  for (const line of lines) {', '    const status = Number(line.split(" ")[1]);', '    if (status >= 500 && status <= 599) count++;', '  }', '  return count;', '}'],
    hints: ['The status is the second word of each line.', 'Convert it to a number before comparing ranges.'],
    explanation: 'Splitting on spaces puts the status at index 1, and `Number` converts it so the range comparison is numeric. The counter is declared before the loop and returned after it closes.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents.

Type exactly what belongs in each blank. Extra spaces don't matter.

### Worked example

\`\`\`js
const doubled = [1, 2, 3].___((n) => n * 2);
\`\`\`

The blank takes a callback and produces a new array of the same length with transformed values. That is \`map\`. \`forEach\` returns \`undefined\` and \`filter\` keeps or drops elements, so neither fits.

### Common mistakes

- Typing a whole line when the blank is one token.
- Forgetting that JavaScript is case-sensitive: \`Map\` is not \`map\`.
`, [
  fillEx({
    slug: 'fill-const-let', title: 'Pick the declaration',
    prompt: 'Fill each blank with `const` or `let`, choosing the stricter one wherever it works.',
    template: '___ taxRate = 0.2;\n___ total = 0;\nfor (const price of [10, 20]) {\n  total += price * (1 + taxRate);\n}',
    blanks: [['const'], ['let']],
    hints: ['Which of the two variables is reassigned?'],
    explanation: '`taxRate` never changes, so `const` is correct. `total` is reassigned with `+=`, so it needs `let`.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-typeof-check', title: 'Check for a string',
    prompt: 'Complete `isText` so it returns true only for string values.',
    template: 'function isText(value) {\n  return ___ value === "string";\n}',
    blanks: [['typeof']],
    hints: ['Which operator returns a type name as a string?'],
    explanation: '`typeof value` produces a string such as `"string"`, `"number"`, or `"object"`, so comparing it to `"string"` detects text values.',
    skills: ['type-narrowing'],
  }),
  fillEx({
    slug: 'fill-null-check', title: 'Missing values',
    prompt: 'Complete `isMissing` so it returns true for `null` and `undefined` only, using strict comparisons.',
    template: 'function isMissing(value) {\n  return value ___ null || value ___ undefined;\n}',
    blanks: [['==='], ['===']],
    hints: ['The prompt asks for strict comparisons.'],
    explanation: 'Two strict checks cover exactly the two "no value" values. Values like `0`, `""`, and `false` are not missing, so a falsy check would be wrong here.',
  }),
  fillEx({
    slug: 'fill-number-isnan', title: 'Detect a bad number',
    prompt: 'Complete `isBadNumber` so `isBadNumber("abc")` is true and `isBadNumber("42")` is false.',
    template: 'function isBadNumber(input) {\n  const n = Number(input);\n  return Number.___(n);\n}',
    blanks: [['isNaN']],
    hints: ['`Number("abc")` produces a special numeric value. What is it called?'],
    explanation: '`Number("abc")` is `NaN`, and `Number.isNaN` is the reliable test for it because `NaN === NaN` is false.',
  }),
  fillEx({
    slug: 'fill-tofixed', title: 'Format a price',
    prompt: 'Complete `formatPrice` so `formatPrice(500)` returns `"$5.00"`.',
    template: 'function formatPrice(cents) {\n  return "$" + (cents / 100).___(2);\n}',
    blanks: [['toFixed']],
    hints: ['You need a method that always shows a fixed number of decimals.'],
    explanation: '`toFixed(2)` returns a string with exactly two decimals, so 5 becomes `"5.00"`. Keep the amount in cents for math and format only at the end.',
  }),
  fillEx({
    slug: 'fill-float-epsilon', title: 'Compare floats safely',
    prompt: 'Complete `nearlyEqual` so `nearlyEqual(0.1 + 0.2, 0.3)` is true.',
    template: 'function nearlyEqual(a, b) {\n  return Math.abs(a - b) < Number.___;\n}',
    blanks: [['EPSILON']],
    hints: ['`Number` has a constant for the smallest meaningful difference near 1.'],
    explanation: '`Number.EPSILON` is about 2.2e-16. Rounding errors from adding small decimals are smaller than that, so the difference test treats them as equal.',
  }),
  fillEx({
    slug: 'fill-strict-equality', title: 'Strict comparisons',
    prompt: 'Complete `isZero` so that it returns true only for the number 0 (not `"0"` or `false`).',
    template: 'function isZero(value) {\n  return value ___ 0;\n}',
    blanks: [['===']],
    hints: ['One operator compares without type coercion.'],
    explanation: '`===` does not coerce, so `"0" === 0` and `false === 0` are both false. With `==`, both would be true.',
  }),
  fillEx({
    slug: 'fill-template-literal', title: 'Template literal',
    prompt: 'Complete the greeting so `greet("Ada", 3)` returns `"Hi Ada, you have 3 messages"`.',
    template: 'function greet(name, count) {\n  return `Hi ___, you have ___ messages`;\n}',
    blanks: [['${name}'], ['${count}']],
    hints: ['Interpolation inside backticks uses a dollar sign and braces.'],
    explanation: 'Inside a template literal, `${expression}` inserts the expression value, so `${name}` and `${count}` produce the expected sentence.',
  }),
  fillEx({
    slug: 'fill-slice', title: 'Capitalize with slice',
    prompt: 'Complete `capitalize` so `capitalize("ada")` returns `"Ada"`.',
    template: 'function capitalize(name) {\n  return name.___(0, 1).toUpperCase() + name.___(1);\n}',
    blanks: [['slice', 'substring'], ['slice', 'substring']],
    hints: ['One method copies part of a string between a start and an (exclusive) end index.'],
    explanation: '`slice(0, 1)` takes the first character and `slice(1)` takes everything after it. Strings are immutable, so you build a new string from the two pieces.',
  }),
  fillEx({
    slug: 'fill-nullish', title: 'Keep a zero timeout',
    prompt: 'Complete `getTimeout` so a missing timeout becomes 5000, but `{ timeout: 0 }` keeps 0.',
    template: 'function getTimeout(options) {\n  return options.timeout ___ 5000;\n}',
    blanks: [['??']],
    hints: ['`||` would replace 0. Which operator only reacts to null and undefined?'],
    explanation: 'The nullish coalescing operator `??` uses the fallback only for `null` or `undefined`, so a deliberate 0 survives.',
  }),
  fillEx({
    slug: 'fill-loop-header', title: 'Loop over every index',
    prompt: 'Complete the loop header so it visits every index of `items` exactly once.',
    template: 'for (let i = 0; i ___ items.length; i++) {\n  console.log(i, items[i]);\n}',
    blanks: [['<']],
    hints: ['The last valid index is `items.length - 1`.'],
    explanation: 'Indexes run from 0 to `length - 1`, so the loop continues while `i < items.length`. Using `<=` would read one past the end and get `undefined`.',
  }),
  fillEx({
    slug: 'fill-break-continue', title: 'Skip or stop',
    prompt: 'Skip negative numbers but keep looping. Stop the loop entirely at the first number over 100.',
    template: 'let total = 0;\nfor (const n of nums) {\n  if (n < 0) ___;\n  if (n > 100) ___;\n  total += n;\n}',
    blanks: [['continue'], ['break']],
    hints: ['One keyword moves to the next iteration; the other leaves the loop.'],
    explanation: '`continue` skips the rest of the current iteration, so negatives are not added. `break` exits the loop, so nothing after the first big number is added.',
  }),
  fillEx({
    slug: 'fill-switch', title: 'Weekend or weekday',
    prompt: 'Complete the switch so `"sat"` and `"sun"` give `"weekend"` and every other day gives `"weekday"`.',
    template: 'function dayType(day) {\n  let type;\n  switch (day) {\n    case "sat":\n    case "sun":\n      type = "weekend";\n      ___;\n    ___:\n      type = "weekday";\n  }\n  return type;\n}',
    blanks: [['break'], ['default']],
    hints: ['Without the first keyword, "sat" would fall through and be overwritten.', 'The second label matches anything no case matched.'],
    explanation: '`break` stops execution from falling through into the next branch, which would overwrite `type`. The `default` label catches every value no `case` matched. The empty `case "sat":` deliberately falls through to share the weekend branch.',
  }),
  fillEx({
    slug: 'fill-ternary', title: 'Even or odd',
    prompt: 'Complete the ternary so `parity(4)` is `"even"` and `parity(7)` is `"odd"`.',
    template: 'function parity(n) {\n  return n % 2 === 0 ___ "even" ___ "odd";\n}',
    blanks: [['?'], [':']],
    hints: ['A ternary reads: condition, then the value if true, then the value if false.'],
    explanation: 'The ternary `condition ? a : b` is an expression, so it can be returned directly. `?` separates the condition from the true value, and `:` introduces the false value.',
  }),
  fillEx({
    slug: 'fill-default-rest', title: 'Defaults and rest',
    prompt: 'Make `name` default to `"friend"`, and make `sumAll` collect any number of arguments into an array called `nums`.',
    template: 'function greet(greeting, name ___ "friend") {\n  return greeting + ", " + name;\n}\n\nfunction sumAll(___nums) {\n  let total = 0;\n  for (const n of nums) total += n;\n  return total;\n}',
    blanks: [['='], ['...']],
    hints: ['A default value uses the same symbol as assignment.', 'A rest parameter starts with three dots.'],
    explanation: '`name = "friend"` applies when the argument is `undefined`. `...nums` gathers every argument into a real array that the loop can walk.',
  }),
  fillEx({
    slug: 'fill-arrow-object', title: 'Arrow returning an object',
    prompt: 'Complete the arrow function so `makePoint(1, 2)` returns `{ x: 1, y: 2 }` rather than `undefined`.',
    template: 'const makePoint = (x, y) => ___{ x, y }___;',
    blanks: [['('], [')']],
    hints: ['Braces right after `=>` are read as a function body.'],
    explanation: 'Wrapping the object literal in parentheses makes it an expression, so the arrow returns it implicitly. Without them the braces form a block that returns `undefined`.',
  }),
  fillEx({
    slug: 'fill-vocab-scope', title: 'Scope vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A variable declared with let inside an if statement is only visible inside that ___. Reading a let variable before its declaration throws because it is in the temporal dead ___. When an inner variable has the same name as an outer one, the inner one ___ the outer one.',
    blanks: [['block'], ['zone'], ['shadows']],
    hints: ['These terms come from the scope lesson.'],
    explanation: '`let` and `const` are block-scoped. Before the declaration line runs, the variable is in the temporal dead zone. A same-named inner variable shadows the outer one, hiding it inside the inner scope.',
  }),
  fillEx({
    slug: 'fill-vocab-functions', title: 'Function vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A function that keeps access to variables from the scope where it was created is a ___. Function declarations are ___, so you can call them above the line where they appear. A parameter written as ...args is called a ___ parameter.',
    blanks: [['closure'], ['hoisted'], ['rest']],
    hints: ['Think about factories like makeCounter, and about calling a function before its definition.'],
    explanation: 'Closures carry their creation scope with them. Hoisting lifts whole function declarations to the top of their scope. Rest parameters collect the remaining arguments into an array.',
    skills: ['closures'],
  }),
  fillEx({
    slug: 'fill-vocab-control', title: 'Control flow vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'An early return that rejects a bad case at the top of a function is called a guard ___. In a switch, a case without break makes execution fall ___ into the next case. The ?? operator is called the nullish ___ operator.',
    blanks: [['clause'], ['through'], ['coalescing']],
    hints: ['These terms come from the control flow module.'],
    explanation: 'Guard clauses keep the main path flat. Fall-through is what a missing `break` causes. Nullish coalescing returns the right side only when the left side is `null` or `undefined`.',
  }),
  fillEx({
    slug: 'fill-vocabulary', title: 'Vocabulary check', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A value that becomes false in an if condition is called ___. Converting a value from one type to another automatically is called type ___. A function with no side effects that always returns the same output for the same input is called ___.',
    blanks: [['falsy', 'falsey'], ['coercion'], ['pure']],
    hints: ['The words appear in this course\'s lessons on values and functions.'],
    explanation: 'Falsy values convert to `false` in boolean contexts; coercion is implicit type conversion (what `==` does); pure functions depend only on their inputs and change nothing outside.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet has a description of how it misbehaves. Read the code, trace it with the example in your head, and click the line that causes the bug.

Learning to locate a fault quickly is a separate skill from writing code. In real work you read far more code than you write.

### Worked example

\`\`\`js
function average(nums) {
  let total = 0;
  for (let i = 0; i <= nums.length; i++) total += nums[i];
  return total / nums.length;
}
\`\`\`

Symptom: \`average([2, 4])\` returns \`NaN\`. Trace it: \`i\` goes 0, 1, **2**. \`nums[2]\` is \`undefined\`, and \`total + undefined\` is \`NaN\`. The bug is the \`<=\` on line 3. It should be \`<\`.

### Common mistakes

- Clicking the line where the wrong value *shows up*, such as the \`return\`, instead of where it is *created*.
`, [
  spotEx({
    slug: 'spot-typeof-array', title: 'Array detector', difficulty: 1,
    prompt: '`isList([1, 2])` returns `false`. Click the buggy line.',
    code: code`
      function isList(value) {
        if (typeof value === "array") return true;
        return false;
      }`,
    bugLines: [2],
    hints: ['List the strings `typeof` can return. Is `"array"` one of them?'],
    explanation: '`typeof []` is `"object"`, so the comparison on line 2 can never be true. Use `Array.isArray(value)` to detect arrays.',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-float-equality', title: 'Prices that never match',
    prompt: '`pricesMatch(0.1, 0.2, 0.3)` returns `false`. Click the buggy line.',
    code: code`
      function pricesMatch(a, b, expected) {
        const sum = a + b;
        return sum === expected;
      }`,
    bugLines: [3],
    hints: ['What is `0.1 + 0.2` exactly?'],
    explanation: 'The sum is `0.30000000000000004`, so exact equality on line 3 fails. Compare with a tolerance, such as `Math.abs(sum - expected) < Number.EPSILON`, or do the math in integer cents.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-string-concat', title: 'Quantity from a text field',
    prompt: '`addQuantity(3, "2")`, where `"2"` comes from a text input, returns `"32"` instead of `5`. Click the buggy line.',
    code: code`
      function addQuantity(current, input) {
        const extra = input;
        return current + extra;
      }`,
    bugLines: [2],
    hints: ['When one side of `+` is a string, what does `+` do?'],
    explanation: 'The wrong result shows up on line 3, but the cause is line 2: `extra` is still a string, so `+` concatenates. Convert it with `Number(input)` when you read it.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-to-cents', title: 'Fractional cents',
    prompt: '`toCents(1.15)` returns `114.99999999999999` instead of `115`. Click the buggy line.',
    code: code`
      function toCents(dollars) {
        const cents = dollars * 100;
        return cents;
      }`,
    bugLines: [2],
    hints: ['Floating point multiplication can land just below a whole number.'],
    explanation: '`1.15` has no exact binary form, so multiplying by 100 gives a value a hair under 115. Line 2 should round: `Math.round(dollars * 100)`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-method-reference', title: 'Shouting a function',
    prompt: '`shout("hi")` returns `"function toUpperCase() { [native code] }!"` instead of `"HI!"`. Click the buggy line.',
    code: code`
      function shout(text) {
        const upper = text.toUpperCase;
        return upper + "!";
      }`,
    bugLines: [2],
    hints: ['Is the method being called?'],
    explanation: 'Line 2 reads the method without calling it, so `upper` holds the function itself. Adding parentheses, `text.toUpperCase()`, calls it and returns the new string.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-off-by-one', title: 'Off by one',
    skills: ['debugging'],
    prompt: '`lastItem(["a", "b", "c"])` should return `"c"` but returns `undefined`. Click the buggy line.',
    code: code`
      function lastItem(items) {
        const index = items.length;
        return items[index];
      }`,
    bugLines: [2],
    hints: ['What is the index of the last element in a 3-element array?'],
    explanation: 'Array indexes start at 0, so the last element is at `items.length - 1`. Line 2 computes `items.length`, which is one past the end.',
  }),
  spotEx({
    slug: 'spot-assignment-in-condition', title: 'Always true',
    skills: ['debugging'],
    prompt: '`isAdmin({ role: "viewer" })` returns `true`. Click the buggy line.',
    code: code`
      function isAdmin(user) {
        if (user.role = "admin") {
          return true;
        }
        return false;
      }`,
    bugLines: [2],
    hints: ['Look closely at the operator inside the condition.'],
    explanation: 'Line 2 uses `=` (assignment) instead of `===`. Assigning `"admin"` overwrites the role and evaluates to a truthy string, so the branch always runs.',
  }),
  spotEx({
    slug: 'spot-zero-falsy', title: 'Missing zero',
    skills: ['debugging'],
    prompt: '`formatQty(0)` returns `"unknown"` instead of `"0 items"`. Click the buggy line.',
    code: code`
      function formatQty(qty) {
        if (!qty) {
          return "unknown";
        }
        return qty + " items";
      }`,
    bugLines: [2],
    hints: ['Which values make `!qty` true?'],
    explanation: '`0` is falsy, so `!qty` treats a real quantity of zero as missing. Check for the actual missing values instead, for example `qty === undefined || qty === null`.',
  }),
  spotEx({
    slug: 'spot-volume-or', title: 'Muted volume ignored',
    prompt: '`getVolume({ volume: 0 })` returns `50`, but the user muted the sound on purpose. Click the buggy line.',
    code: code`
      function getVolume(settings) {
        const volume = settings.volume || 50;
        return volume;
      }`,
    bugLines: [2],
    hints: ['`||` falls back for every falsy value.'],
    explanation: '`0 || 50` is `50` because 0 is falsy. Line 2 should use `settings.volume ?? 50`, which only falls back for `null` or `undefined`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-guard-order', title: 'Guard in the wrong place',
    prompt: '`discountFor(null)` throws `TypeError: Cannot read properties of null (reading \'orders\')` instead of returning `0`. Click the buggy lines.',
    code: code`
      function discountFor(user) {
        if (user.orders > 10) return 0.2;
        if (!user) return 0;
        return 0.05;
      }`,
    bugLines: [2, 3],
    hints: ['A guard only protects code that runs after it.', 'Two lines need to trade places.'],
    explanation: 'Line 2 reads `user.orders` before line 3 checks that `user` exists, so a null user crashes first. Swapping lines 2 and 3 puts the guard clause at the top, where it belongs.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-grade-order', title: 'Everyone gets a C',
    prompt: '`letterGrade(95)` returns `"C"`, and so does `letterGrade(85)`. Click the buggy lines.',
    code: code`
      function letterGrade(score) {
        if (score >= 70) return "C";
        if (score >= 80) return "B";
        if (score >= 90) return "A";
        return "F";
      }`,
    bugLines: [2, 4],
    hints: ['Every score of 70 or more stops at the first check.', 'Which two lines must swap so the highest threshold is checked first?'],
    explanation: 'Early returns make order matter. Any score of 70 or above stops at line 2. Swapping lines 2 and 4 checks 90 first, then 80, then 70; line 3 stays where it is.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-no-decrement', title: 'Countdown that never ends',
    prompt: '`countdown(3)` should return `[3, 2, 1]`, but it never returns (an infinite loop). Click the buggy line.',
    code: code`
      function countdown(n) {
        const out = [];
        while (n > 0) {
          out.push(n);
          n - 1;
        }
        return out;
      }`,
    bugLines: [5],
    hints: ['Which line is supposed to change `n`? Does it?'],
    explanation: 'Line 5 computes `n - 1` and throws the result away, so `n` never changes and `n > 0` stays true forever. It should be `n -= 1` or `n--`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-const-reassign', title: 'Counter crash',
    skills: ['debugging'],
    prompt: '`countPositive([1, -2, 3])` throws `TypeError: Assignment to constant variable.` Click the buggy line.',
    code: code`
      function countPositive(nums) {
        const count = 0;
        for (const n of nums) {
          if (n > 0) count++;
        }
        return count;
      }`,
    bugLines: [2],
    hints: ['The error mentions a constant. Where is it declared?'],
    explanation: 'The error is thrown at `count++` on line 4, but the cause is the declaration on line 2: a counter that is reassigned must use `let`.',
  }),
  spotEx({
    slug: 'spot-switch-fallthrough', title: 'OK means Not Found',
    prompt: '`statusText(200)` returns `"Not Found"`. Click the buggy line.',
    code: code`
      function statusText(code) {
        let text;
        switch (code) {
          case 200: text = "OK";
          case 404: text = "Not Found"; break;
          default: text = "Unknown";
        }
        return text;
      }`,
    bugLines: [4],
    hints: ['After `case 200` runs, what stops execution from continuing?'],
    explanation: 'Line 4 has no `break`, so execution falls through into the 404 case and overwrites `text`. Adding `break;` to line 4 fixes it.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-switch-string', title: 'Unknown plan',
    prompt: '`planName("2")`, where `"2"` is the value of a select element, returns `"Unknown"` instead of `"Pro"`. Click the buggy line.',
    code: code`
      function planName(choice) {
        switch (choice) {
          case 1: return "Basic";
          case 2: return "Pro";
          default: return "Unknown";
        }
      }`,
    bugLines: [2],
    hints: ['How does `switch` compare the value to each case?'],
    explanation: '`switch` uses strict equality, and `"2" === 2` is false. Converting on line 2, `switch (Number(choice))`, makes the cases match.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-arrow-object', title: 'Arrow object syntax error',
    prompt: 'Loading this file fails with `SyntaxError: Unexpected token \':\'`. The goal is for `makeUser("Ada")` to return `{ name: "Ada", active: true }`. Click the buggy lines.',
    code: code`
      const makeUser = (name) => {
        name: name,
        active: true
      };`,
    bugLines: [1, 4],
    hints: ['After `=>`, how does JavaScript read an opening brace?', 'The braces need something around them so they become an expression.'],
    explanation: 'An arrow body starting with `{` is a block, so `name: name, active: true` is parsed as statements, which is invalid. Wrapping the object in parentheses changes line 1 to `=> ({` and line 4 to `});`. Lines 2 and 3 are fine once the braces mean an object.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-missing-rest', title: 'Not iterable',
    prompt: '`sumAll(1, 2, 3)` throws `TypeError: nums is not iterable`. Click the buggy line.',
    code: code`
      function sumAll(nums) {
        let total = 0;
        for (const n of nums) total += n;
        return total;
      }`,
    bugLines: [1],
    hints: ['How many arguments does the caller pass, and how many does the function collect?'],
    explanation: 'The error is thrown on line 3, but the cause is line 1: `nums` receives only the first argument, the number 1, which cannot be looped over. A rest parameter, `...nums`, collects every argument into an array.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-closure-reset', title: 'Every id is id-1',
    prompt: 'With `const next = makeIdGenerator("id-")`, calling `next()` twice returns `"id-1"` both times instead of `"id-1"` then `"id-2"`. Click the buggy line.',
    code: code`
      function makeIdGenerator(prefix) {
        return function () {
          let n = 0;
          n += 1;
          return prefix + n;
        };
      }`,
    bugLines: [3],
    hints: ['Where must the counter live so it survives between calls?'],
    explanation: 'Line 3 creates a fresh `n` on every call, so it always starts at 0. Moving `let n = 0;` into the outer function lets the returned function close over one shared counter.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-shadow-tdz', title: 'Cannot access before initialization',
    prompt: '`addToTotal(5)` throws `ReferenceError: Cannot access \'total\' before initialization`. Click the buggy line.',
    code: code`
      let total = 0;
      function addToTotal(price) {
        let total = total + price;
        return total;
      }`,
    bugLines: [3],
    hints: ['Line 3 declares a new `total`. Which `total` does the right-hand side refer to?'],
    explanation: 'The `let total` on line 3 shadows the outer `total` for the whole function body, and the right side reads it while it is still in the temporal dead zone. Dropping `let` (`total = total + price;`) updates the outer variable instead.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-parse-flag', title: 'Flag that is always on',
    prompt: 'A config loader calls `parseFlag("false")` and gets `true`. Click the buggy line.',
    code: code`
      function parseFlag(value) {
        const text = String(value).trim().toLowerCase();
        return Boolean(text);
      }`,
    bugLines: [3],
    hints: ['Which non-empty strings are falsy?'],
    explanation: 'Every non-empty string is truthy, including `"false"`, so line 3 returns `true` for any flag text. Compare the text instead: `return text === "true";`.',
    skills: ['debugging', 'crud-validation'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas, such as a term and its meaning or an expression and its result. Seeing related concepts side by side helps you tell apart things that are easy to confuse.

### Worked example

Match \`typeof\` results: \`typeof []\` → \`"object"\`, \`typeof undefined\` → \`"undefined"\`, \`typeof (() => 1)\` → \`"function"\`.
Start with the pairs you are sure of. Each one you place narrows the remaining choices.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
`, [
  matchEx({
    slug: 'match-typeof', title: 'typeof results',
    prompt: 'Match each expression with what it evaluates to.',
    pairs: [['`typeof []`', '"object"'], ['`typeof undefined`', '"undefined"'], ['`typeof (() => 1)`', '"function"'], ['`typeof NaN`', '"number"'], ['`typeof "5"`', '"string"']],
    hints: ['Arrays are objects. NaN is still a number type.'],
    explanation: 'Arrays report `"object"` (use `Array.isArray` to detect them), functions report `"function"`, and `NaN` is a numeric value, so its type is `"number"`.',
  }),
  matchEx({
    slug: 'match-declarations', title: 'Declarations',
    prompt: 'Match each keyword with its behavior.',
    pairs: [['const', 'Block-scoped; cannot be reassigned'], ['let', 'Block-scoped; can be reassigned'], ['var', 'Function-scoped and hoisted; avoid in new code']],
    explanation: '`const` and `let` are both block-scoped; only `let` allows reassignment. `var` is function-scoped and hoisted, which causes confusing bugs.',
    skills: ['immutability'],
  }),
  matchEx({
    slug: 'match-coercion', title: 'Loose equality surprises', difficulty: 2,
    prompt: 'Match each comparison with its result.',
    pairs: [['`0 == ""`', 'true'], ['`null === undefined`', 'false'], ['`NaN === NaN`', 'false (never equal to itself)'], ['`"1" == 1`', 'true (string coerced to number)']],
    hints: ['Strict equality never coerces.'],
    explanation: '`==` coerces `""` to 0 and `"1"` to 1, making those comparisons true. `===` keeps `null` and `undefined` distinct, and `NaN` is unequal to everything, itself included.',
  }),
  matchEx({
    slug: 'match-number-results', title: 'Number conversions and math', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [['`Number("12px")`', 'NaN'], ['`parseInt("12px", 10)`', '12'], ['`Math.round(2.5)`', '3'], ['`Math.floor(-1.5)`', '-2'], ['`(2.345).toFixed(1)`', '"2.3" (a string)'], ['`0.1 + 0.2`', '0.30000000000000004']],
    hints: ['`Number` needs the whole string to be numeric; `parseInt` stops at the first non-digit.', '`Math.floor` always rounds down, toward negative infinity.'],
    explanation: '`Number` rejects trailing junk with `NaN` while `parseInt` reads the leading digits. `Math.floor(-1.5)` goes down to -2, not toward zero. `toFixed` returns a string, and `0.1 + 0.2` shows the floating point rounding error.',
  }),
  matchEx({
    slug: 'match-string-methods', title: 'String methods',
    prompt: 'Match each expression with what it returns.',
    pairs: [['`"Ada".toUpperCase()`', '"ADA"'], ['`"hello".slice(1, 3)`', '"el"'], ['`"a-b-c".split("-")`', '["a", "b", "c"]'], ['`"5".padStart(3, "0")`', '"005"'], ['`"ab".repeat(3)`', '"ababab"'], ['`"banana".indexOf("n")`', '2']],
    hints: ['`slice` stops before its end index.', '`indexOf` returns the position of the first match.'],
    explanation: '`slice(1, 3)` copies indexes 1 and 2. `split` turns a string into an array of pieces, `padStart` pads on the left to a target length, `repeat` copies the string, and `indexOf` finds the first `"n"` at index 2.',
  }),
  matchEx({
    slug: 'match-type-checks', title: 'The right type check',
    prompt: 'Match each question with the check that answers it reliably.',
    pairs: [['Is it `null`?', 'value === null'], ['Is it an array?', 'Array.isArray(value)'], ['Is it `NaN`?', 'Number.isNaN(value)'], ['Is it a string?', 'typeof value === "string"'], ['Is it a whole number?', 'Number.isInteger(value)']],
    hints: ['`typeof` cannot tell null or arrays apart from objects.'],
    explanation: '`typeof` works for primitives like strings, but returns `"object"` for both null and arrays, so those need `=== null` and `Array.isArray`. `Number.isNaN` and `Number.isInteger` do not coerce their argument.',
    skills: ['type-narrowing'],
  }),
  matchEx({
    slug: 'match-logical-operators', title: '||, ??, and &&', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [['`0 || 5`', '5'], ['`0 ?? 5`', '0'], ['`"" ?? "none"`', 'the empty string'], ['`null || "none"`', '"none"'], ['`"hi" && "bye"`', '"bye"'], ['`null && "bye"`', 'null']],
    hints: ['`??` only reacts to null and undefined.', '`&&` returns the first falsy operand, or the last operand if all are truthy.'],
    explanation: '`||` skips every falsy value, so `0 || 5` is 5. `??` keeps `0` and `""` because they are not null or undefined. `&&` stops at the first falsy operand (`null`) or returns the last one (`"bye"`).',
  }),
  matchEx({
    slug: 'match-loop-tools', title: 'Loop tools',
    prompt: 'Match each loop tool with its best use.',
    pairs: [['classic `for (let i = 0; ...)`', 'You need the index or a custom step'], ['`for...of`', 'Visit every element of an array or string'], ['`while`', 'Repeat until a condition changes, count unknown'], ['`break`', 'Leave the loop immediately'], ['`continue`', 'Skip to the next iteration']],
    explanation: '`for...of` is the simplest way to visit each element; a classic `for` gives you the index; `while` fits loops whose length depends on a changing condition. `break` and `continue` control flow from inside the body.',
  }),
  matchEx({
    slug: 'match-branching', title: 'Branching tools',
    prompt: 'Match each tool with what it is best at.',
    pairs: [['`switch`', 'Many exact-value cases compared with ==='], ['ternary `a ? b : c`', 'Choose between two values inside an expression'], ['`default:`', 'Runs when no case matches'], ['`break` in a switch', 'Stops fall-through into the next case'], ['guard clause', 'Early return for an invalid input']],
    explanation: 'A `switch` compares one value against many exact cases, with `default` as the catch-all and `break` to prevent fall-through. A ternary is an expression, so it fits inside a return or a template literal. Guard clauses handle bad cases first.',
  }),
  matchEx({
    slug: 'match-function-forms', title: 'Ways to write a function',
    prompt: 'Match each function form with its key behavior.',
    pairs: [['`function area(w, h) { ... }`', 'Hoisted: callable before its line'], ['`const area = function (w, h) { ... };`', 'Expression: usable only after this line runs'], ['`const area = (w, h) => w * h;`', 'Concise body returns its value implicitly'], ['`function make() { return () => 1; }`', 'Factory that returns a new function']],
    hints: ['Only one of these forms is hoisted with its body.'],
    explanation: 'Function declarations are hoisted whole. Function expressions and arrows stored in `const` exist only after their line runs. Arrows with an expression body return it without `return`, and a function that returns a function is a factory that can create closures.',
  }),
  matchEx({
    slug: 'match-scope-terms', title: 'Scope vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [['block scope', 'A let or const exists only inside its braces'], ['shadowing', 'An inner variable hides an outer one with the same name'], ['closure', 'A function keeps access to variables from where it was made'], ['temporal dead zone', 'The span before a let line runs, where reading throws'], ['global scope', 'Visible everywhere in the program']],
    explanation: 'These terms describe where names are visible. Block scope and the temporal dead zone come from `let` and `const`; shadowing happens when scopes reuse a name; closures keep an outer scope alive after its function returns.',
    skills: ['closures'],
  }),
  matchEx({
    slug: 'match-status-classes', title: 'HTTP status classes',
    prompt: 'Match each status code with its class (the kind of classifier you wrote in the systems view lesson).',
    pairs: [['`201`', 'success (2xx)'], ['`304`', 'redirection (3xx)'], ['`429`', 'client error (4xx)'], ['`503`', 'server error (5xx)']],
    hints: ['Divide by 100 and look at the first digit.'],
    explanation: 'Status codes are grouped by their hundreds digit, so `Math.floor(code / 100)` gives the class. 201 Created is a success, 304 Not Modified is a redirection, 429 Too Many Requests is the client\'s fault, and 503 Service Unavailable is the server\'s.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem. It works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

This lesson's exercises *are* the worked examples. Try this sequence on each one:

1. Read the step.
2. Answer the checkpoint: what should happen next?
3. Lock it in, then compare with the next step.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
`, [
  stepsEx({
    slug: 'worked-block-scope', title: 'Tracing block scope', difficulty: 1,
    prompt: 'Goal: predict what this code prints, and explain why.\n\n```js\nlet message = "outer";\nif (true) {\n  let message = "inner";\n  console.log(message);\n}\nconsole.log(message);\n```',
    steps: [
      { text: 'Line 1 creates `message` in the outer scope. Inside the `if` block, line 3 declares a **new** `message` with `let`. It does not reassign the outer one.',
        question: 'What does the `console.log` inside the block print?', options: ['`"inner"`', '`"outer"`', 'A ReferenceError'], answer: 0 },
      { text: 'Inside the block, the inner `message` shadows the outer one, so the first log prints `inner`. When the block ends, the inner variable disappears.',
        question: 'What does the last line print?', options: ['`inner`', '`outer`', '`undefined`'], answer: 1 },
      { text: 'The last log prints `outer`, because the outer variable was never touched. Now imagine line 3 without the keyword: `message = "inner";`.',
        question: 'What would the last line print then?', options: ['`outer`', '`inner`'], answer: 1 },
      { text: 'Without `let`, line 3 assigns to the outer variable, so both logs would print `inner`. The original code prints:\n\n```\ninner\nouter\n```\n\nThe keyword decides whether you create a new variable or update an existing one.' },
    ],
    hints: ['A `let` inside braces creates a variable that lives only inside those braces.'],
    explanation: '`let` is block-scoped, so the inner declaration creates a separate variable that shadows the outer one only inside the `if`. Removing `let` turns the line into an assignment to the outer variable, which changes what the last line prints.',
  }),
  stepsEx({
    slug: 'worked-type-census', title: 'Describing any value',
    prompt: 'Goal: write `describe(value)` that returns `"null"` for null, `"array"` for arrays, and the `typeof` result for everything else.',
    steps: [
      { text: 'Start with `return typeof value;`. It already handles `"hi"` as `"string"`, `42` as `"number"`, and `undefined` as `"undefined"`.',
        question: 'What does this version return for `null`?', options: ['`"null"`', '`"object"`', '`"undefined"`'], answer: 1 },
      { text: '`typeof null` is `"object"`, a historical quirk. Add a guard before the `typeof` line: `if (value === null) return "null";`.',
        question: 'What does `typeof [1, 2]` return?', options: ['`"array"`', '`"object"`', '`"list"`'], answer: 1 },
      { text: 'Arrays are objects too, so `typeof` reports `"object"`. Add a second guard with `Array.isArray(value)`.',
        question: 'Does the order of the two guards matter?', options: ['No, because no value is both null and an array', 'Yes, the array check must run first'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction describe(value) {\n  if (value === null) return "null";\n  if (Array.isArray(value)) return "array";\n  return typeof value;\n}\n```\n\nThe two special cases are handled first, and `typeof` covers the rest.' },
    ],
    hints: ['`typeof` has two blind spots: null and arrays.'],
    explanation: '`typeof` cannot tell null or arrays from plain objects, so each gets an explicit guard clause before the general `typeof` return. The guards never overlap, so either order works.',
    skills: ['type-narrowing'],
  }),
  stepsEx({
    slug: 'worked-cart-total', title: 'A cart total that adds up',
    prompt: 'Goal: `cartTotal(prices)` takes dollar prices such as `[0.1, 0.2]` and returns a display string such as `"$0.30"`, with no rounding drift.',
    steps: [
      { text: 'The naive approach adds the dollar amounts directly and formats the sum.',
        question: 'What does `0.1 + 0.2` give in JavaScript?', options: ['`0.3`', '`0.30000000000000004`', '`0.31`'], answer: 1 },
      { text: 'Binary floating point cannot store 0.1 exactly, so sums drift. The fix is to convert each price to integer cents first with `price * 100`.',
        question: 'What is `1.15 * 100`?', options: ['`115`', '`114.99999999999999`'], answer: 1 },
      { text: 'Even the conversion can drift, so round it: `Math.round(price * 100)` gives exactly 115. Integer cents add exactly.',
        question: 'The total is 30 cents. Which expression displays it as `"$0.30"`?', options: ['`"$" + (30 / 100).toFixed(2)`', '`"$" + 30 / 100`', '`"$" + Math.round(30 / 100).toFixed(2)`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction cartTotal(prices) {\n  let cents = 0;\n  for (const price of prices) cents += Math.round(price * 100);\n  return "$" + (cents / 100).toFixed(2);\n}\n```\n\nConvert to cents, add integers, and format only at the very end.' },
    ],
    hints: ['Whole numbers add exactly in JavaScript; decimal fractions often do not.'],
    explanation: 'Rounding each price to integer cents removes floating point error before any addition happens. `toFixed(2)` is used only for display, because it returns a string.',
  }),
  stepsEx({
    slug: 'worked-receipt-line', title: 'Formatting a receipt line',
    prompt: 'Goal: `receiptLine("Coffee", 350, 20)` returns a 20-character line: the name, dots, then the price, like `"Coffee.........$3.50"`.',
    steps: [
      { text: 'Format the price first: `"$" + (350 / 100).toFixed(2)` is `"$3.50"`, which is 5 characters.',
        question: 'With width 20, "Coffee" (6 characters) and "$3.50" (5 characters), how many dots are needed?', options: ['9', '11', '14'], answer: 0 },
      { text: '20 - 6 - 5 = 9 dots. You could compute that and use `".".repeat(9)`. A shorter way is `name.padEnd(width - price.length, ".")`, which pads the name with dots up to 15 characters.',
        question: 'What does `"Coffee".padEnd(15, ".")` return?', options: ['"Coffee" followed by 9 dots', '9 dots followed by "Coffee"', '"Coffee" followed by 15 dots'], answer: 0 },
      { text: '`padEnd` adds characters on the right until the string reaches the target length. Now check an edge case: a name longer than the space available.',
        question: 'What does `"Cappuccino grande".padEnd(15, ".")` return?', options: ['The name cut down to 15 characters', 'The name unchanged, with no dots', 'An error'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction receiptLine(name, cents, width) {\n  const price = "$" + (cents / 100).toFixed(2);\n  return name.padEnd(width - price.length, ".") + price;\n}\n```\n\nA name that is too long comes back unchanged, so the line grows past the width. A real receipt would shorten the name with `slice` first.' },
    ],
    hints: ['Work out the price string first, because its length decides how much room the name gets.'],
    explanation: 'Computing the price string first tells you how much room is left for the name. `padEnd` fills that room with dots and never truncates, which is why long names need separate handling.',
  }),
  stepsEx({
    slug: 'worked-word-count', title: 'Counting words in a sentence',
    prompt: 'Goal: write `wordCount(text)` that returns the number of words, ignoring extra spaces. Example: `wordCount("  hi   there ")` is `2`.',
    steps: [
      { text: 'Start with the obvious idea: split on spaces. `"hi there".split(" ")` gives `["hi", "there"]`, length 2.',
        question: 'What does `"  hi   there ".split(" ")` produce?', options: ['`["hi", "there"]`', 'An array containing empty strings as well as "hi" and "there"', 'An error'], answer: 1 },
      { text: 'Splitting on a single space keeps an empty string for every extra space: `["", "", "hi", "", "", "there", ""]`. Counting those would be wrong. One option is to remove the outer spaces first with `trim()`.',
        question: 'After `"  hi   there ".trim()`, does splitting on `" "` give the right count?', options: ['Yes, 2 words', 'No, the double spaces between words still create empty strings'], answer: 1 },
      { text: 'Trimming removes the outer spaces only; the run of spaces in the middle still produces empty strings. Split on a pattern of **one or more** whitespace characters instead: `.split(/\\s+/)`.',
        question: 'What should `wordCount("   ")` (only spaces) return, and what does `"".split(/\\s+/)` give?', options: ['0, and `[""]`, which has length 1, so it needs a special case', '0, and `[]`, so no special case is needed'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction wordCount(text) {\n  const trimmed = text.trim();\n  if (trimmed === "") return 0;\n  return trimmed.split(/\\s+/).length;\n}\n```\n\nTrim, handle the empty case, then split on runs of whitespace.' },
    ],
    hints: ['Think about what an empty string between two separators means for `split`.'],
    explanation: 'Splitting an empty string always returns `[""]`, so the empty case needs a guard. For everything else, trimming then splitting on `/\\s+/` treats any run of whitespace as one separator.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-safe-divide', title: 'Designing a safe divide',
    prompt: 'Goal: `safeDivide(a, b)` returns `a / b`, but returns `null` when the result would not be a finite number.',
    steps: [
      { text: 'Start with the normal path: `return a / b;`. Now look for inputs that break it.',
        question: 'What is `5 / 0` in JavaScript?', options: ['An error is thrown', '`Infinity`', '`0`'], answer: 1 },
      { text: 'Division by zero does not throw. It returns `Infinity` (or `-Infinity`, or `NaN` for `0 / 0`). We need a check on the **result**, not a try/catch.',
        question: 'Which check catches `Infinity`, `-Infinity`, and `NaN` at once?', options: ['`result !== Infinity && result !== -Infinity`', '`Number.isFinite(result)`', '`!isNaN(result)`'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction safeDivide(a, b) {\n  const result = a / b;\n  return Number.isFinite(result) ? result : null;\n}\n```\n\n`Number.isFinite` is false for all three bad results and does not coerce strings.' },
    ],
    explanation: 'Checking the result with `Number.isFinite` covers division by zero (`Infinity`), negative zero divisors (`-Infinity`), and `0 / 0` (`NaN`) in one test.',
  }),
  stepsEx({
    slug: 'worked-normalize-field', title: 'Normalizing a form field',
    prompt: 'Goal: `normalizeField(value, fallback)` returns `fallback` for `null`, `undefined`, or whitespace-only strings. Other strings are trimmed, and numbers such as `0` are kept.',
    steps: [
      { text: 'First idea: `return value || fallback;`.',
        question: 'What does `normalizeField(0, "N/A")` return with this version?', options: ['`0`', '`"N/A"`'], answer: 1 },
      { text: '`||` treats 0 as missing. Switch to `??`, which only replaces `null` and `undefined`: `return value ?? fallback;`.',
        question: 'What does `"   " ?? "N/A"` give?', options: ['`"   "` (the spaces)', '`"N/A"`'], answer: 0 },
      { text: 'Whitespace-only text is not null, so `??` keeps it. Strings need their own branch: trim first, then treat an empty result as missing.',
        question: 'With `const t = "  hi  ".trim();`, what is `t === "" ? "N/A" : t`?', options: ['`"hi"`', '`"N/A"`', '`"  hi  "`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction normalizeField(value, fallback) {\n  if (typeof value === "string") {\n    const trimmed = value.trim();\n    return trimmed === "" ? fallback : trimmed;\n  }\n  return value ?? fallback;\n}\n```\n\nStrings get trimmed and checked for emptiness; everything else uses `??`, so `0` and `false` survive.' },
    ],
    hints: ['Decide which values count as missing before you pick an operator.'],
    explanation: '`??` is the right default operator because it keeps falsy but valid values like 0. Strings need an extra step because a field full of spaces is effectively empty even though it is not null.',
    skills: ['crud-validation'],
  }),
  stepsEx({
    slug: 'worked-guard-clauses', title: 'Flattening nested ifs',
    prompt: 'Goal: rewrite this function with guard clauses so it has no nesting.\n\n```js\nfunction shippingCost(order) {\n  if (order) {\n    if (order.total >= 50) {\n      return 0;\n    } else {\n      return 5;\n    }\n  } else {\n    return null;\n  }\n}\n```',
    steps: [
      { text: 'The main rule is buried two levels deep, and the invalid case sits at the very bottom. Guard clauses handle invalid cases first.',
        question: 'Which case should become the first guard clause?', options: ['A missing order returns `null`', 'A total of 50 or more returns `0`'], answer: 0 },
      { text: 'Guard: `if (!order) return null;`. Everything after it can assume the order exists.',
        question: 'After `if (order.total >= 50) return 0;`, is an `else` still needed around `return 5`?', options: ['Yes, otherwise both returns run', 'No, the next line only runs when the `if` did not return'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction shippingCost(order) {\n  if (!order) return null;\n  if (order.total >= 50) return 0;\n  return 5;\n}\n```\n\nThree flat lines, read top to bottom: reject bad input, handle the special case, return the normal case.' },
    ],
    hints: ['A `return` ends the function, so code after it only runs when the condition was false.'],
    explanation: 'Because `return` exits the function, each `if` that returns makes an `else` unnecessary. Moving the invalid case to the top as a guard clause leaves a flat function that reads in the order a person would think about it.',
  }),
  stepsEx({
    slug: 'worked-fizzbuzz-array', title: 'Building a FizzBuzz array',
    prompt: 'Goal: `fizzBuzz(n)` returns an array of strings for 1 through n, using `"Fizz"`, `"Buzz"`, and `"FizzBuzz"` for multiples of 3, 5, and 15.',
    steps: [
      { text: 'You need every number from 1 through n, so loop with `for (let i = 1; i <= n; i++)`.',
        question: 'Why `i <= n` instead of `i < n`?', options: ['Because n itself must be included', 'To avoid an infinite loop'], answer: 0 },
      { text: 'With `<`, the last number would be skipped. Inside the loop, decide the label for `i`. The order of the checks matters.',
        question: 'Which check must come first?', options: ['`i % 3 === 0`', '`i % 15 === 0`', '`i % 5 === 0`'], answer: 1 },
      { text: 'A multiple of 15 is also a multiple of 3, so checking 3 first would label 15 as `"Fizz"`. Push each label onto a results array.',
        question: 'The spec asks for strings. What should the array hold for i = 7?', options: ['`7` (a number)', '`"7"` (a string)'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction fizzBuzz(n) {\n  const out = [];\n  for (let i = 1; i <= n; i++) {\n    if (i % 15 === 0) out.push("FizzBuzz");\n    else if (i % 3 === 0) out.push("Fizz");\n    else if (i % 5 === 0) out.push("Buzz");\n    else out.push(String(i));\n  }\n  return out;\n}\n```' },
    ],
    hints: ['Check the most specific rule first.'],
    explanation: 'The loop bound includes n, the 15 check comes before 3 and 5 because it is the most specific, and `String(i)` keeps every element the same type as the spec requires.',
  }),
  stepsEx({
    slug: 'worked-switch-calculator', title: 'A switch calculator',
    prompt: 'Goal: `calculate(a, op, b)` supports `"+"`, `"-"`, `"*"`, and `"/"`. Division by zero and unknown operators return `null`.',
    steps: [
      { text: 'One value (`op`) compared against several exact options is a good fit for `switch`.',
        question: 'What happens if a case runs `result = a + b;` with no `break` or `return`?', options: ['Execution falls through into the next case', 'The switch exits automatically'], answer: 0 },
      { text: 'Fall-through would overwrite `result`. Returning directly from each case avoids that and removes the need for `break`: `case "+": return a + b;`.',
        question: 'What does plain `a / b` give for `calculate(1, "/", 0)`?', options: ['`Infinity`', '`null`', 'An error is thrown'], answer: 0 },
      { text: 'JavaScript returns `Infinity` instead of throwing, so the spec needs a check inside the case: `case "/": return b === 0 ? null : a / b;`.',
        question: 'How should an unknown operator such as `"%"` reach `null`?', options: ['Through a `default:` case that returns null', 'No code is needed; the switch returns null by itself'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction calculate(a, op, b) {\n  switch (op) {\n    case "+": return a + b;\n    case "-": return a - b;\n    case "*": return a * b;\n    case "/": return b === 0 ? null : a / b;\n    default: return null;\n  }\n}\n```\n\nWithout `default`, the function would fall off the end and return `undefined`, not `null`.' },
    ],
    hints: ['Returning from a case ends the whole function, so no `break` is needed.'],
    explanation: 'Each case returns immediately, which rules out fall-through. Division gets a ternary guard because dividing by zero produces `Infinity` rather than an error, and `default` makes the unknown-operator result explicit.',
  }),
  stepsEx({
    slug: 'worked-closure-bank', title: 'A bank account with private state',
    prompt: 'Goal: `makeAccount(start)` returns `{ deposit, withdraw, getBalance }`. The balance must not be changeable from outside, and a withdrawal larger than the balance returns `"insufficient funds"`.',
    steps: [
      { text: 'Store the balance in a local variable, `let balance = start;`, and return an object of functions that use it.',
        question: 'After `makeAccount` returns, can outside code read or change `balance` directly?', options: ['Yes, as `account.balance`', 'No, only the returned functions can reach it'], answer: 1 },
      { text: 'Each returned function closes over `balance`, so the variable is private. `deposit(amount)` runs `balance += amount;` and returns the new balance.',
        question: 'What should `withdraw(500)` do when the balance is 100?', options: ['Return `"insufficient funds"` and leave the balance at 100', 'Set the balance to -400'], answer: 0 },
      { text: 'A guard clause handles that: `if (amount > balance) return "insufficient funds";` before subtracting.',
        question: 'If you call `makeAccount` twice, do the two accounts share one balance?', options: ['Yes, there is only one `balance` variable', 'No, each call creates its own `balance`'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction makeAccount(start) {\n  let balance = start;\n  return {\n    deposit(amount) { balance += amount; return balance; },\n    withdraw(amount) {\n      if (amount > balance) return "insufficient funds";\n      balance -= amount;\n      return balance;\n    },\n    getBalance() { return balance; },\n  };\n}\n```\n\nEvery call to `makeAccount` runs the body again, creating a fresh `balance` for that account.' },
    ],
    hints: ['A variable declared inside a function is invisible outside it, but functions created inside can still use it.'],
    explanation: 'The returned functions form closures over `balance`, which makes it private state. Each call to the factory creates a new scope, so accounts are independent, and the guard clause keeps the balance from going negative.',
    skills: ['closures'],
  }),
  stepsEx({
    slug: 'worked-config-loader', title: 'Loading config from environment strings',
    prompt: 'Goal: `loadConfig(env)` reads `env.PORT` and `env.DEBUG` (always strings or missing). Missing PORT means 3000; an invalid PORT throws an error so a bad deploy fails fast. DEBUG is on only for `"true"`.',
    steps: [
      { text: 'Environment values are always strings. `env.PORT` might be `"8080"`, `"80abc"`, or missing.',
        question: 'Which conversion rejects `"80abc"`?', options: ['`Number(env.PORT)`', '`parseInt(env.PORT, 10)`'], answer: 0 },
      { text: '`Number("80abc")` is `NaN`, while `parseInt` would quietly return 80. A missing PORT should use the default, so check for `undefined` before converting.',
        question: 'What does `Number("")` return?', options: ['`NaN`', '`0`'], answer: 1 },
      { text: 'An empty string becomes 0, which is not a valid port, so the range check from 1 to 65535 catches it along with `NaN` and decimals. Next, the debug flag.',
        question: 'How should DEBUG be parsed?', options: ['`env.DEBUG === "true"`', '`Boolean(env.DEBUG)`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction loadConfig(env) {\n  const port = env.PORT === undefined ? 3000 : Number(env.PORT);\n  if (!Number.isInteger(port) || port < 1 || port > 65535) {\n    throw new Error("Invalid PORT: " + env.PORT);\n  }\n  const debug = env.DEBUG === "true";\n  return { port, debug };\n}\n```\n\n`Boolean("false")` would be `true`, which is why the flag compares strings.' },
    ],
    hints: ['Every non-empty string is truthy, and `Number` has its own surprises with empty strings.'],
    explanation: 'Strict conversion with `Number` plus an integer range check rejects junk, empty strings, and out-of-range ports in one condition. Throwing on bad config stops a broken deploy at startup, and comparing to `"true"` avoids the truthy-string trap.',
    skills: ['crud-validation'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
