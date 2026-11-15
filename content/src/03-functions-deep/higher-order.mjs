import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { onceSuite } from './test-drills.mjs';
import warmupBridge from './warmup.mjs';

// ---------- Lesson: functions-as-values ----------

const functionsAsValuesLesson = lesson(
  'functions-as-values',
  'Functions Are Values',
  `
## Functions are values

In JavaScript a function is a value, exactly like a number or a string. You can store one in a variable, put one in an object property or an array slot, pass one into another function, and return one from a function. Every callback, every middleware, every React hook is built on this one idea.

The crucial distinction is **referencing** a function versus **calling** it:

\`\`\`js
function greet() { return 'hello'; }

const a = greet;    // a now points at the SAME function (no call happened)
const b = greet();  // greet ran; b is the string 'hello'
a();                // 'hello' — calling through the alias works
\`\`\`

Line by line: \`greet\` without parentheses is just a reference — assigning it to \`a\` means two names for one function. \`greet()\` with parentheses **invokes** it, so \`b\` holds the return value, not the function.

### Worked example: a dispatch table

\`\`\`js
const formatters = {
  loud: (s) => s.toUpperCase(),
  quiet: (s) => s.toLowerCase(),
};
function format(mode, text) {
  const fn = formatters[mode];   // pick a function out of the object
  return fn(text);               // ...then call it
}
format('loud', 'Hi');            // 'HI'
\`\`\`

Storing functions in an object keyed by name replaces a chain of \`if/else\` with a single lookup. This "dispatch table" pattern runs routers, reducers, and command handlers everywhere.

### Common mistakes

- Writing \`onClick: handle()\` when you meant \`onClick: handle\` — the first calls the function NOW and stores its return value.
- Forgetting that \`typeof fn === 'function'\` is how you test for a function.
`,
  [
    quiz({
      slug: 'quiz-fn-vs-call',
      prompt:
        'Given `function greet() { return "hi"; }`, what is the difference between `greet` and `greet()`?',
      options: [
        'No difference — both run the function',
        '`greet` is a reference to the function; `greet()` calls it and produces its return value',
        '`greet` is a syntax error outside of a call',
        '`greet()` returns the function itself, while plain `greet` runs it and hands back the result',
      ],
      answer: 1,
      explanation:
        'Parentheses are the call operator. Without them you are holding the function value itself — which you can store or pass along. With them the function executes and the expression becomes its return value.',
    }),
    quiz({
      slug: 'quiz-store-without-calling',
      prompt:
        'You want a variable `handler` to hold the function `save` so it can be called later. Which line is correct?',
      options: ['`const handler = save();`', '`const handler = save;`', '`const handler = "save";`', '`const handler = new save;`'],
      answer: 1,
      explanation:
        '`save` without parentheses is the function value — exactly what you want to store. `save()` would run it immediately and store whatever it returned, a classic bug when wiring up event handlers.',
    }),
    quiz({
      slug: 'quiz-typeof-fn',
      prompt: 'What does `typeof (() => {})` evaluate to?',
      options: ["`'object'`", "`'function'`", "`'arrow'`", "`'lambda'`"],
      answer: 1,
      explanation:
        "Functions are the one kind of object with their own `typeof` result: `'function'`. This makes `typeof v === 'function'` the standard check before calling something you were handed.",
    }),
    quiz({
      slug: 'quiz-fn-in-array',
      prompt:
        'Given `const steps = [(n) => n + 1, (n) => n * 2];` — how do you run the FIRST function with the argument 5?',
      options: ['`steps[0](5)`', '`steps(0)(5)`', '`steps[0][5]`', 'Functions cannot be stored in arrays'],
      answer: 0,
      explanation:
        'Arrays hold functions like any other value. `steps[0]` is an ordinary element access producing the function, and the trailing `(5)` calls it — indexing and invocation compose directly.',
    }),
    outputEx({
      slug: 'output-alias',
      code: code`
        function double(n) {
          return n * 2;
        }
        const twice = double;
        console.log(double(4));
        console.log(twice(5));
        console.log(double === twice);
      `,
      explanation:
        'Assigning `double` to `twice` copies the *reference*, not the function — both names point at the same function object, so calling either works and comparing them with `===` is `true`.',
    }),
    outputEx({
      slug: 'output-dispatch-table',
      skills: ['design-patterns'],
      code: code`
        const ops = {
          loud: (s) => s.toUpperCase(),
          quiet: (s) => s.toLowerCase(),
        };
        const mode = 'loud';
        console.log(ops[mode]('Hello'));
        console.log(ops.quiet('Hello'));
      `,
      explanation:
        "`ops[mode]` looks up the property named by the variable `mode` ('loud'), producing the upper-casing function, which is immediately called with 'Hello'. The second line uses dot access to pick the 'quiet' function. Functions stored in objects are selected like any other value — then called.",
    }),
    outputEx({
      slug: 'output-return-fn',
      code: code`
        function outer() {
          return function inner() {
            return 'inner result';
          };
        }
        const f = outer();
        console.log(typeof f);
        console.log(f());
      `,
      difficulty: 2,
      hints: ['What does outer() return — a value or a function?'],
      explanation:
        "`outer()` runs and returns the inner *function* (not its result), so `f` holds a function — `typeof f` is 'function'. Only when you call `f()` does the inner body run and produce 'inner result'. Returning functions is half of what makes higher-order code possible.",
    }),
    ...variants(
      [
        {
          slug: 'apply-fn',
          skills: ['higher-order-functions'],
          title: 'Apply a function',
          prompt: 'Export `applyFn(fn, x)` that calls `fn` with `x` and returns the result.',
          starter: 'export function applyFn(fn, x) {\n  // your code here\n}\n',
          sol: 'export function applyFn(fn, x) {\n  return fn(x);\n}',
          tests: [
            { name: 'applies an increment', code: "assert.equal(typeof mod.applyFn, 'function', 'export applyFn'); assert.equal(mod.applyFn((n) => n + 1, 4), 5);" },
            { name: 'applies an upper-caser', code: "assert.equal(mod.applyFn((s) => s.toUpperCase(), 'hi'), 'HI');" },
            { name: "returns exactly what fn returns", code: "const seen = []; assert.deepStrictEqual(mod.applyFn((v) => { seen.push(v); return [v]; }, 0), [0]); assert.deepStrictEqual(seen, [0]); assert.equal(mod.applyFn(() => undefined, 5), undefined);" },
          ],
          nudge: "applyFn does no work of its own; it hands x to the function it was given.",
          hint: 'The parameter fn IS a function — call it like any other: fn(x).',
          why: 'Parameters holding functions are called exactly like named functions. `applyFn` does nothing itself; it delegates all behavior to whatever function the caller passed — the essence of higher-order code.',
        },
        {
          slug: 'apply-twice',
          skills: ['higher-order-functions'],
          title: 'Apply twice',
          prompt: 'Export `applyTwice(fn, x)` that applies `fn` to `x`, then applies `fn` to that result: `fn(fn(x))`.',
          starter: 'export function applyTwice(fn, x) {\n  // your code here\n}\n',
          sol: 'export function applyTwice(fn, x) {\n  return fn(fn(x));\n}',
          tests: [
            { name: 'double twice', code: "assert.equal(typeof mod.applyTwice, 'function', 'export applyTwice'); assert.equal(mod.applyTwice((n) => n * 2, 3), 12);" },
            { name: 'add-one twice', code: 'assert.equal(mod.applyTwice((n) => n + 1, 0), 2);' },
            { name: 'trim-x twice', code: "assert.equal(mod.applyTwice((s) => s.slice(1), 'abc'), 'c');" },
          ],
          hint: 'Nest the calls: the inner call result feeds the outer call.',
          why: 'The inner `fn(x)` runs first; its return value becomes the argument to the outer call. Nesting function calls composes behavior without naming the intermediate value.',
        },
        {
          slug: 'call-both',
          skills: ['higher-order-functions'],
          title: 'Call both',
          prompt: 'Export `callBoth(f, g, x)` that returns the two-element array `[f(x), g(x)]`.',
          starter: 'export function callBoth(f, g, x) {\n  // your code here\n}\n',
          sol: 'export function callBoth(f, g, x) {\n  return [f(x), g(x)];\n}',
          tests: [
            { name: 'double and negate', code: "assert.equal(typeof mod.callBoth, 'function', 'export callBoth'); assert.deepStrictEqual(mod.callBoth((n) => n * 2, (n) => -n, 5), [10, -5]);" },
            { name: 'string pair', code: "assert.deepStrictEqual(mod.callBoth((s) => s.length, (s) => s[0], 'hey'), [3, 'h']);" },
            { name: "f and g each run once, f first", code: "const calls = []; const r = mod.callBoth((v) => { calls.push('f' + v); return 1; }, (v) => { calls.push('g' + v); return 2; }, 9); assert.deepStrictEqual(r, [1, 2]); assert.deepStrictEqual(calls, ['f9', 'g9']);" },
          ],
          nudge: "Call each function with the same x and keep both answers, f first.",
          hint: 'Build an array literal whose elements are the two call results.',
          why: 'Both functions receive the same input independently; packaging the results in an array returns two computations at once. Nothing about f or g is special — they are just two values you happen to call.',
        },
        {
          slug: 'pick-and-call',
          skills: ['higher-order-functions'],
          title: 'Pick a function, then call it',
          prompt: 'Export `pickAndCall(flag, f, g, x)` that calls `f(x)` when `flag` is true, else `g(x)`.',
          starter: 'export function pickAndCall(flag, f, g, x) {\n  // your code here\n}\n',
          sol: 'export function pickAndCall(flag, f, g, x) {\n  const fn = flag ? f : g;\n  return fn(x);\n}',
          tests: [
            { name: 'true picks f', code: "assert.equal(typeof mod.pickAndCall, 'function', 'export pickAndCall'); assert.equal(mod.pickAndCall(true, (n) => n + 1, (n) => n - 1, 10), 11);" },
            { name: 'false picks g', code: 'assert.equal(mod.pickAndCall(false, (n) => n + 1, (n) => n - 1, 10), 9);' },
            { name: "only the chosen function runs", code: "let fCalls = 0; let gCalls = 0; const f = (x) => { fCalls++; return x + 1; }; const g = (x) => { gCalls++; return x - 1; }; assert.equal(mod.pickAndCall(true, f, g, 10), 11); assert.equal(mod.pickAndCall(false, f, g, 10), 9); assert.deepStrictEqual([fCalls, gCalls], [1, 1]);" },
          ],
          nudge: "flag decides which of the two functions runs; only one of them should be called.",
          hint: 'Select the function first (ternary), store it, then call the chosen one.',
          why: 'Selecting the function into a variable before calling separates the *choice* from the *call*. `(flag ? f : g)(x)` in one expression is the same thing — a function-valued expression can be invoked directly.',
        },
        {
          slug: 'run-all',
          skills: ['higher-order-functions'],
          title: 'Run every function',
          prompt: 'Export `runAll(fns, x)` where `fns` is an array of functions; return the array of results of calling each with `x`, in order.',
          starter: 'export function runAll(fns, x) {\n  // your code here\n}\n',
          sol: 'export function runAll(fns, x) {\n  const results = [];\n  for (const fn of fns) {\n    results.push(fn(x));\n  }\n  return results;\n}',
          tests: [
            { name: 'three transforms', code: "assert.equal(typeof mod.runAll, 'function', 'export runAll'); assert.deepStrictEqual(mod.runAll([(n) => n + 1, (n) => n * 10, (n) => n - 2], 3), [4, 30, 1]);" },
            { name: 'empty list', code: 'assert.deepStrictEqual(mod.runAll([], 9), []);' },
            { name: "results keep the order of fns", code: "assert.deepStrictEqual(mod.runAll([(x) => x * 3, () => 'k', (x) => -x], 2), [6, 'k', -2]); assert.deepStrictEqual(mod.runAll([(x) => x], undefined), [undefined]);" },
          ],
          nudge: "Every element of fns is a function; call each one with x and collect the results in order.",
          hint: 'Loop over the array; each element is callable.',
          why: 'An array of functions is iterated like an array of anything else; each element gets called with the same input. This is exactly how an event emitter fires every registered listener.',
        },
        {
          slug: 'call-n-times',
          skills: ['higher-order-functions'],
          title: 'Call n times',
          prompt: 'Export `callNTimes(fn, n)` that calls `fn(i)` for `i` from `0` to `n - 1` and returns the array of results. For `n <= 0` return `[]`.',
          starter: 'export function callNTimes(fn, n) {\n  // your code here\n}\n',
          sol: 'export function callNTimes(fn, n) {\n  const out = [];\n  for (let i = 0; i < n; i++) {\n    out.push(fn(i));\n  }\n  return out;\n}',
          tests: [
            { name: 'squares of indexes', code: "assert.equal(typeof mod.callNTimes, 'function', 'export callNTimes'); assert.deepStrictEqual(mod.callNTimes((i) => i * i, 4), [0, 1, 4, 9]);" },
            { name: 'zero times', code: 'assert.deepStrictEqual(mod.callNTimes((i) => i, 0), []);' },
            { name: "negative n calls nothing", code: "let calls = 0; assert.deepStrictEqual(mod.callNTimes(() => { calls++; return 1; }, -3), []); assert.equal(calls, 0); assert.deepStrictEqual(mod.callNTimes((i) => 'i' + i, 2), ['i0', 'i1']);" },
          ],
          nudge: "Call fn with each index from 0 up to n - 1; n of 0 or less means no calls.",
          hint: 'A counted for loop; pass the counter into fn each iteration.',
          why: 'The loop index becomes the argument, so the callback decides what to build from each position. This generator-of-results shape is how test fixtures and grids get built.',
        },
        {
          slug: 'count-functions',
          skills: ['type-narrowing'],
          title: 'Count the callables',
          prompt: 'Export `countFunctions(arr)` that returns how many elements of `arr` are functions.',
          starter: 'export function countFunctions(arr) {\n  // your code here\n}\n',
          sol: "export function countFunctions(arr) {\n  let count = 0;\n  for (const v of arr) {\n    if (typeof v === 'function') count++;\n  }\n  return count;\n}",
          tests: [
            { name: 'mixed array', code: "assert.equal(typeof mod.countFunctions, 'function', 'export countFunctions'); assert.equal(mod.countFunctions([1, () => 1, 'x', function () {}, null]), 2);" },
            { name: 'no functions', code: "assert.equal(mod.countFunctions([1, 'a', {}]), 0);" },
            { name: "classes, methods and async functions count; strings do not", code: "class A {} const obj = { m() {} }; assert.equal(mod.countFunctions([A, obj.m, () => 1, async () => 1, 'function', { call: 1 }, null]), 4);" },
          ],
          nudge: "Look at each element and count the ones that are functions.",
          hint: "typeof v === 'function' is the test.",
          why: "Functions mixed into data are detected with `typeof v === 'function'` — the one reliable check. Counting with a loop and a guard is the same tally pattern used for any predicate.",
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'get-operation',
          skills: ['higher-order-functions', 'design-patterns'],
          title: 'Look up a function',
          prompt:
            "Export `getOperation(name)` with an internal table of functions: `'add'` → adds two numbers, `'sub'` → subtracts the second from the first, `'mul'` → multiplies. Return the matching **function** (do not call it); return `null` for unknown names.",
          starter: 'export function getOperation(name) {\n  // build an object of functions, return the right one\n}\n',
          sol: 'const table = {\n  add: (a, b) => a + b,\n  sub: (a, b) => a - b,\n  mul: (a, b) => a * b,\n};\n\nexport function getOperation(name) {\n  return table[name] ?? null;\n}',
          tests: [
            { name: 'add is a function that adds', code: "assert.equal(typeof mod.getOperation, 'function', 'export getOperation'); const f = mod.getOperation('add'); assert.equal(typeof f, 'function', 'should return a function'); assert.equal(f(2, 3), 5);" },
            { name: 'sub subtracts', code: "assert.equal(mod.getOperation('sub')(10, 4), 6);" },
            { name: 'mul multiplies', code: "assert.equal(mod.getOperation('mul')(3, 4), 12);" },
            { name: 'unknown → null', code: "assert.equal(mod.getOperation('pow'), null);" },
          ],
          nudge: "Return the function itself, not the result of calling it.",
          hint: 'Store the three functions in an object; index it with the name.',
          why: 'The lookup returns the function itself — the caller decides when to invoke it. `table[name] ?? null` converts the `undefined` of a missing key into an explicit `null`, a cleaner contract.',
        },
        {
          slug: 'calculate-dispatch',
          skills: ['higher-order-functions', 'design-patterns'],
          reviewOf: 'functions-deep/higher-order/functions-as-values/route-challenge',
          title: 'Dispatch and call',
          prompt:
            "Export `calculate(op, a, b)` supporting ops `'add'`, `'sub'`, `'mul'` (same meanings as before), but this time **call** the looked-up function and return the number. Unknown op → return `null`.",
          starter: 'export function calculate(op, a, b) {\n  // your code here\n}\n',
          sol: "export function calculate(op, a, b) {\n  const table = {\n    add: (x, y) => x + y,\n    sub: (x, y) => x - y,\n    mul: (x, y) => x * y,\n  };\n  const fn = table[op];\n  if (!fn) return null;\n  return fn(a, b);\n}",
          tests: [
            { name: "calculate('add', 2, 3) → 5", code: "assert.equal(typeof mod.calculate, 'function', 'export calculate'); assert.equal(mod.calculate('add', 2, 3), 5);" },
            { name: "calculate('sub', 2, 3) → -1", code: "assert.equal(mod.calculate('sub', 2, 3), -1);" },
            { name: "calculate('mul', 4, 5) → 20", code: "assert.equal(mod.calculate('mul', 4, 5), 20);" },
            { name: 'unknown op → null', code: "assert.equal(mod.calculate('div', 1, 2), null);" },
          ],
          nudge: "Find the function for op first; if there is none, the answer is null.",
          hint: 'Look up, guard against undefined, then call with both arguments.',
          why: 'This is the full dispatch-table pattern: lookup, guard, invoke. Compare it to a 3-branch if/else — the table version grows by adding a line of data, not a branch of logic.',
        },
        {
          slug: 'make-constant',
          skills: ['closures', 'higher-order-functions'],
          title: 'Return a function',
          prompt: 'Export `makeConstant(v)` that returns a **function**; every call of that function returns `v`.',
          starter: 'export function makeConstant(v) {\n  // return a function\n}\n',
          sol: 'export function makeConstant(v) {\n  return () => v;\n}',
          tests: [
            { name: 'always 7', code: "assert.equal(typeof mod.makeConstant, 'function', 'export makeConstant'); const seven = mod.makeConstant(7); assert.equal(typeof seven, 'function', 'should return a function'); assert.equal(seven(), 7); assert.equal(seven(), 7);" },
            { name: "always 'x'", code: "assert.equal(mod.makeConstant('x')(), 'x');" },
            { name: "arguments are ignored and the same value comes back", code: "const o = { a: 1 }; const f = mod.makeConstant(o); assert.equal(f(), o); assert.equal(f(1, 2, 3), o); assert.equal(mod.makeConstant(undefined)(), undefined);" },
          ],
          nudge: "makeConstant returns a function, and that function always gives back v.",
          hint: 'Return an arrow function whose body is just v.',
          why: 'The returned arrow function remembers `v` from the enclosing call (a closure — next lessons dig in). Every invocation produces the same captured value, which is why this is called a constant function.',
        },
        {
          slug: 'safe-call',
          skills: ['higher-order-functions', 'type-narrowing'],
          title: 'Call only if callable',
          prompt: 'Export `safeCall(maybeFn, fallback)`: if `maybeFn` is a function return `maybeFn()`, otherwise return `fallback`.',
          starter: 'export function safeCall(maybeFn, fallback) {\n  // your code here\n}\n',
          sol: "export function safeCall(maybeFn, fallback) {\n  if (typeof maybeFn === 'function') return maybeFn();\n  return fallback;\n}",
          tests: [
            { name: 'calls a function', code: "assert.equal(typeof mod.safeCall, 'function', 'export safeCall'); assert.equal(mod.safeCall(() => 42, 0), 42);" },
            { name: 'non-function → fallback', code: "assert.equal(mod.safeCall('nope', 0), 0);" },
            { name: 'undefined → fallback', code: "assert.equal(mod.safeCall(undefined, 'default'), 'default');" },
          ],
          nudge: "Only call maybeFn when it really is a function.",
          hint: 'Guard with typeof before calling — calling a non-function throws.',
          why: 'Calling something that is not a function throws a TypeError, so optional callbacks must be guarded. Libraries do exactly this for optional hooks: `if (typeof onDone === "function") onDone()`.',
        },
        {
          slug: 'invoke-method',
          skills: ['higher-order-functions'],
          title: 'Invoke by name',
          prompt: 'Export `invokeMethod(obj, name, arg)` that calls the function stored at `obj[name]` with `arg` and returns the result. Assume the property exists and is a function.',
          starter: 'export function invokeMethod(obj, name, arg) {\n  // your code here\n}\n',
          sol: 'export function invokeMethod(obj, name, arg) {\n  return obj[name](arg);\n}',
          tests: [
            { name: 'calls the named function', code: "assert.equal(typeof mod.invokeMethod, 'function', 'export invokeMethod'); assert.equal(mod.invokeMethod({ shout: (s) => s.toUpperCase() + '!' }, 'shout', 'go'), 'GO!');" },
            { name: 'another name', code: "assert.equal(mod.invokeMethod({ half: (n) => n / 2 }, 'half', 10), 5);" },
            { name: "falsy arguments and results pass through", code: "const obj = { id: (x) => x, wrap: (x) => [x] }; assert.equal(mod.invokeMethod(obj, 'id', 0), 0); assert.deepStrictEqual(mod.invokeMethod(obj, 'wrap', null), [null]);" },
          ],
          nudge: "obj[name] is a function value; call it with arg.",
          hint: 'Bracket access gets the function; parentheses call it.',
          why: '`obj[name]` evaluates to the stored function and `(arg)` invokes it immediately — property access and call compose in one expression. Command patterns and plugin systems are this one line, dressed up.',
        },
        {
          slug: 'swap-args',
          skills: ['higher-order-functions'],
          title: 'Flip the arguments',
          prompt: 'Export `swapArgs(fn)` that returns a **new function** taking `(a, b)` and returning `fn(b, a)`.',
          starter: 'export function swapArgs(fn) {\n  // return a new function\n}\n',
          sol: 'export function swapArgs(fn) {\n  return (a, b) => fn(b, a);\n}',
          tests: [
            { name: 'flipped subtraction', code: "assert.equal(typeof mod.swapArgs, 'function', 'export swapArgs'); const rsub = mod.swapArgs((x, y) => x - y); assert.equal(rsub(2, 10), 8);" },
            { name: 'flipped concat', code: "assert.equal(mod.swapArgs((x, y) => x + y)('a', 'b'), 'ba');" },
            { name: "the arguments really are swapped", code: "const pair = mod.swapArgs((a, b) => [a, b]); assert.deepStrictEqual(pair(1, 2), [2, 1]); assert.deepStrictEqual(pair('x'), [undefined, 'x']);" },
          ],
          nudge: "Return a new two-argument function that calls fn with the arguments in the other order.",
          hint: 'Return an arrow taking (a, b) that calls fn with them reversed.',
          why: 'The wrapper receives the arguments, reorders them, and delegates. Taking a function in AND returning a function out is the full higher-order combo — `swapArgs` transforms behavior without knowing what fn does.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'first-result',
      skills: ['higher-order-functions'],
      title: 'First useful answer',
      prompt:
        'Export `firstResult(fns, x)`: call each function in `fns` with `x`, in order, and return the first result that is not `null` and not `undefined`. If none qualifies, return `null`.',
      difficulty: 2,
      starter: 'export function firstResult(fns, x) {\n  // your code here\n}\n',
      solution: code`
        export function firstResult(fns, x) {
          for (const fn of fns) {
            const result = fn(x);
            if (result !== null && result !== undefined) return result;
          }
          return null;
        }
      `,
      tests: [
        { name: 'skips null results', code: "assert.equal(typeof mod.firstResult, 'function', 'export firstResult'); assert.equal(mod.firstResult([() => null, (n) => n * 2, () => 999], 5), 10);" },
        { name: 'all miss → null', code: 'assert.equal(mod.firstResult([() => null, () => undefined], 1), null);' },
        { name: 'falsy 0 counts as a result', code: 'assert.equal(mod.firstResult([() => 0, () => 5], 3), 0);' },
      ],
      hints: [
        'Loop, call, check the result before moving on.',
        'Careful: 0 and "" are valid results — only null/undefined mean "keep looking".',
      ],
      explanation:
        'Each strategy function gets a chance in order; the first meaningful answer wins. Checking `!== null && !== undefined` (rather than truthiness) keeps legitimate falsy results like `0` — a distinction that separates working resolver chains from subtly broken ones.',
    }),
    codeEx({
      slug: 'apply-or-default',
      skills: ['higher-order-functions', 'type-narrowing'],
      title: 'Optional hook',
      prompt:
        'Export `applyOrDefault(fn, x, fallback)`: when `fn` is a function return `fn(x)`; for any non-function `fn` (null, undefined, a string...) return `fallback`.',
      difficulty: 2,
      starter: 'export function applyOrDefault(fn, x, fallback) {\n  // your code here\n}\n',
      solution: "export function applyOrDefault(fn, x, fallback) {\n  if (typeof fn === 'function') return fn(x);\n  return fallback;\n}",
      tests: [
        { name: 'calls when given a function', code: "assert.equal(typeof mod.applyOrDefault, 'function', 'export applyOrDefault'); assert.equal(mod.applyOrDefault((n) => n * 3, 4, 0), 12);" },
        { name: 'null → fallback', code: "assert.equal(mod.applyOrDefault(null, 4, 'none'), 'none');" },
        { name: 'string → fallback', code: "assert.equal(mod.applyOrDefault('oops', 4, -1), -1);" },
      ],
      hints: ["Check the type of fn before you call it.", 'Unlike safeCall, the function here also receives an argument.'],
      explanation:
        'Optional hooks with arguments follow the same guard-then-call shape: the typeof check protects the call, and the fallback gives callers a defined result either way. APIs with optional transform callbacks (e.g. a parser’s `reviver`) implement exactly this.',
    }),
    codeEx({
      slug: 'route-challenge',
      skills: ['higher-order-functions', 'design-patterns'],
      title: 'Challenge: a tiny router',
      prompt:
        "Export `route(routes, path, req)`. `routes` is an object mapping path strings to handler functions; it always contains a `'*'` fallback handler. Call the handler registered for `path` with `req` and return its result; if `path` has no handler, call the `'*'` handler instead.",
      difficulty: 3,
      starter: 'export function route(routes, path, req) {\n  // your code here\n}\n',
      solution: code`
        export function route(routes, path, req) {
          const handler = routes[path] ?? routes['*'];
          return handler(req);
        }
      `,
      tests: [
        { name: 'matches a path', code: "assert.equal(typeof mod.route, 'function', 'export route'); const routes = { '/users': (req) => 'users:' + req.id, '*': () => '404' }; assert.equal(mod.route(routes, '/users', { id: 7 }), 'users:7');" },
        { name: 'falls back to *', code: "const routes = { '/users': () => 'u', '*': (req) => 'missing ' + req.id }; assert.equal(mod.route(routes, '/nope', { id: 1 }), 'missing 1');" },
        { name: "only one handler runs, and the fallback gets req", code: "const hits = []; const routes = { '/a': (r) => { hits.push('a'); return 'A' + r.id; }, '*': (r) => { hits.push('*'); return 'none:' + r.id; } }; assert.equal(mod.route(routes, '/zzz', { id: 3 }), 'none:3'); assert.equal(mod.route(routes, '/a', { id: 1 }), 'A1'); assert.deepStrictEqual(hits, ['*', 'a']);" },
      ],
      hints: [
        'This is a dispatch table with a default.',
        "`routes[path] ?? routes['*']` picks the handler in one expression.",
      ],
      explanation:
        "Every web framework's router is this idea at scale: handlers are values stored under keys, requests select one, and an explicit fallback replaces error-prone missing-key checks. `??` is the right operator because a handler is never null/undefined unless genuinely absent.",
    }),
  ]
);

// ---------- Lesson: callbacks ----------

const callbacksLesson = lesson(
  'callbacks',
  'Writing Functions That Take Callbacks',
  `
## Callbacks and inversion of control

A **callback** is a function you hand to another function, which decides *when* and *with what arguments* to call it. That flip — "you don't call the library, the library calls you" — is called **inversion of control**. \`arr.map(fn)\`, \`addEventListener('click', fn)\`, and Express middleware are all the same contract.

### Worked example: reimplementing map

\`\`\`js
function myMap(arr, fn) {
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    out.push(fn(arr[i], i));   // WE decide what fn receives
  }
  return out;
}
myMap([1, 2, 3], (n) => n * 10);     // [10, 20, 30]
myMap(['a', 'b'], (s, i) => i + s);  // ['0a', '1b']
\`\`\`

Line by line: \`myMap\` owns the loop; the callback owns the per-element logic. We call \`fn(arr[i], i)\` — element first, index second — and that argument order **is the contract**. The caller's arrow function receives exactly what we pass, in that order.

### Comparators are callbacks too

\`[10, 9, 1].sort()\` gives \`[1, 10, 9]\` because the default sort compares **strings**. Pass a comparator callback: \`arr.sort((a, b) => a - b)\` — negative means "a first", positive means "b first".

### Common mistakes

- Calling the callback with the wrong argument order (or forgetting the index).
- Mutating the input array inside a helper that promises not to.
- \`sort()\` without a comparator on numbers.
`,
  [
    quiz({
      slug: 'quiz-inversion',
      prompt: 'What does "inversion of control" mean for a callback passed to `arr.map(fn)`?',
      options: [
        'The callback runs immediately, before map starts',
        '`map` decides when to call `fn` and what arguments it receives',
        'The callback controls how many elements map visits, and in what order',
        'The callback must call map back when it finishes',
      ],
      answer: 1,
      explanation:
        'You supply the behavior; `map` supplies the loop. It calls your function once per element, passing `(element, index, array)` — your code runs on its schedule, not yours. That is the inversion.',
    }),
    quiz({
      slug: 'quiz-callback-return',
      prompt: 'In `[1, 2, 3].filter(fn)`, what does `filter` do with each value `fn` returns?',
      options: [
        'Collects the returned values into the result array, like map does',
        'Treats it as a boolean: truthy keeps the element, falsy drops it',
        'Ignores it — filter only cares that fn runs',
        'Uses it as the index of the next element to visit',
      ],
      answer: 1,
      explanation:
        'Each array method defines a contract for the callback RETURN value: `map` collects it, `filter` tests its truthiness, `find` stops on the first truthy one. Knowing what the host function does with your return value is the whole skill of using callbacks.',
    }),
    quiz({
      slug: 'quiz-sort-default',
      prompt: 'Why does `[10, 9, 1].sort()` produce `[1, 10, 9]`?',
      options: [
        'sort is unstable for small arrays',
        'Without a comparator, sort converts elements to strings and compares those',
        'sort only works on strings, and it fails silently when it is given numbers',
        'The array was already sorted by reference',
      ],
      answer: 1,
      explanation:
        "The default comparator compares UTF-16 string forms: '10' < '9' because '1' < '9'. Numbers need an explicit comparator callback — `(a, b) => a - b` — which is inversion of control again: sort owns the algorithm, you own the ordering rule.",
    }),
    quiz({
      slug: 'quiz-foreach-return',
      prompt: 'You wrote `const out = [1, 2].forEach((n) => n * 2);` — what is `out`?',
      options: ['`[2, 4]`, because forEach collects every callback\'s return value in order', '`undefined`: forEach discards callback results; map collects them', '`[1, 2]`', '`2`'],
      answer: 1,
      explanation:
        'forEach exists purely for side effects: it ignores what the callback returns and itself returns undefined. When you want the transformed values, the contract you need is map. Choosing the host function IS choosing what happens to your return values.',
    }),
    outputEx({
      slug: 'output-callback-order',
      code: code`
        function process(x, cb) {
          console.log('start');
          const result = cb(x);
          console.log('end');
          return result;
        }
        const out = process(2, (n) => {
          console.log('callback');
          return n * 3;
        });
        console.log(out);
      `,
      difficulty: 2,
      hints: ['Follow the host function line by line; the callback runs where cb(x) appears.'],
      explanation:
        "The host logs 'start', then invokes the callback (which logs 'callback' and returns 6), then logs 'end', and finally the returned 6 prints. Callbacks here are fully synchronous — they run exactly where the host calls them, not later.",
    }),
    outputEx({
      slug: 'output-foreach-build',
      code: code`
        const log = [];
        ['a', 'b', 'c'].forEach((item, i) => {
          log.push(i + ':' + item);
        });
        console.log(log.join(' '));
      `,
      explanation:
        'forEach calls the callback once per element with `(element, index)`. Each call pushes a formatted string, so the log collects `0:a`, `1:b`, `2:c` in order, joined with spaces.',
    }),
    outputEx({
      slug: 'output-sort-comparator',
      code: code`
        const nums = [3, 1, 2];
        nums.sort((a, b) => b - a);
        console.log(nums.join(','));
        const words = ['bb', 'a', 'ccc'];
        words.sort((a, b) => a.length - b.length);
        console.log(words.join(','));
      `,
      difficulty: 2,
      hints: ['b - a sorts descending; comparing lengths sorts by length ascending.'],
      explanation:
        'A comparator returning a negative number puts `a` first. `b - a` is positive when b is bigger → bigger values first (descending). The second comparator orders by string length ascending. The ordering rule is entirely yours; sort just obeys it.',
    }),
    ...variants(
      [
        {
          slug: 'my-map',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Reimplement map',
          prompt: 'Export `myMap(arr, fn)` returning a new array of `fn(element, index)` for each element. Do not use the built-in `.map`.',
          sol: 'export function myMap(arr, fn) {\n  const out = [];\n  for (let i = 0; i < arr.length; i++) {\n    out.push(fn(arr[i], i));\n  }\n  return out;\n}',
          tests: [
            { name: 'maps values', code: "assert.equal(typeof mod.myMap, 'function', 'export myMap'); assert.deepStrictEqual(mod.myMap([1, 2, 3], (n) => n * 10), [10, 20, 30]);" },
            { name: 'passes the index', code: "assert.deepStrictEqual(mod.myMap(['a', 'b'], (s, i) => i + s), ['0a', '1b']);" },
            { name: 'empty array', code: 'assert.deepStrictEqual(mod.myMap([], (n) => n), []);' },
          ],
          nudge: "Build a new array; each slot holds fn called with the element and its index.",
          hint: 'Loop with an index so you can pass (element, index) to fn.',
          why: 'You own the loop and the output array; the callback owns the transformation. Passing `(element, index)` in that order matches the real map contract, which is why the index-using test works.',
        },
        {
          slug: 'my-filter',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Reimplement filter',
          prompt: 'Export `myFilter(arr, fn)` returning a new array of the elements for which `fn(element)` is truthy. Do not use the built-in `.filter`.',
          sol: 'export function myFilter(arr, fn) {\n  const out = [];\n  for (const item of arr) {\n    if (fn(item)) out.push(item);\n  }\n  return out;\n}',
          tests: [
            { name: 'keeps evens', code: "assert.equal(typeof mod.myFilter, 'function', 'export myFilter'); assert.deepStrictEqual(mod.myFilter([1, 2, 3, 4], (n) => n % 2 === 0), [2, 4]);" },
            { name: 'truthiness counts', code: "assert.deepStrictEqual(mod.myFilter(['a', '', 'b'], (s) => s), ['a', 'b']);" },
            { name: 'none match', code: 'assert.deepStrictEqual(mod.myFilter([1, 3], (n) => n > 10), []);' },
          ],
          nudge: "Keep the elements for which fn returns something truthy.",
          hint: 'Push the ORIGINAL element when the callback result is truthy.',
          why: 'filter uses the callback as a yes/no judge — the element itself (not the callback result) lands in the output. The truthiness test (`if (fn(item))`, not `=== true`) matches the real contract.',
        },
        {
          slug: 'my-find',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Reimplement find',
          prompt: 'Export `myFind(arr, fn)` returning the **first** element for which `fn(element)` is truthy, or `null` if none matches.',
          sol: 'export function myFind(arr, fn) {\n  for (const item of arr) {\n    if (fn(item)) return item;\n  }\n  return null;\n}',
          tests: [
            { name: 'finds first match', code: "assert.equal(typeof mod.myFind, 'function', 'export myFind'); assert.equal(mod.myFind([1, 5, 8, 10], (n) => n > 4), 5);" },
            { name: 'no match → null', code: 'assert.equal(mod.myFind([1, 2], (n) => n > 99), null);' },
            { name: "a falsy match is returned and the search stops there", code: "let calls = 0; assert.equal(mod.myFind([5, 0, 7], (x) => { calls++; return x === 0; }), 0); assert.equal(calls, 2); assert.equal(mod.myFind([], () => true), null);" },
          ],
          nudge: "Stop at the first element that fn accepts; if none does, return null.",
          hint: 'Return from inside the loop the moment the callback says yes.',
          why: 'Returning early inside the loop both stops the search and delivers the answer — later elements are never even tested. That short-circuit is what makes find cheaper than filter + [0].',
        },
        {
          slug: 'my-every',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Reimplement every',
          prompt: 'Export `myEvery(arr, fn)` returning `true` when `fn(element)` is truthy for ALL elements (and `true` for an empty array).',
          sol: 'export function myEvery(arr, fn) {\n  for (const item of arr) {\n    if (!fn(item)) return false;\n  }\n  return true;\n}',
          tests: [
            { name: 'all pass', code: "assert.equal(typeof mod.myEvery, 'function', 'export myEvery'); assert.equal(mod.myEvery([2, 4, 6], (n) => n % 2 === 0), true);" },
            { name: 'one fails', code: 'assert.equal(mod.myEvery([2, 3, 6], (n) => n % 2 === 0), false);' },
            { name: 'empty → true', code: 'assert.equal(mod.myEvery([], () => false), true);' },
          ],
          nudge: "One element that fails is enough to answer false.",
          hint: 'Hunt for a counterexample; if the loop finishes without one, return true.',
          why: 'every is "no counterexample exists": bail with false on the first failure, and if the loop completes, everything passed. The empty array returns true vacuously — there was nothing to fail.',
        },
        {
          slug: 'my-some',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Reimplement some',
          prompt: 'Export `mySome(arr, fn)` returning `true` when `fn(element)` is truthy for AT LEAST one element (and `false` for an empty array).',
          sol: 'export function mySome(arr, fn) {\n  for (const item of arr) {\n    if (fn(item)) return true;\n  }\n  return false;\n}',
          tests: [
            { name: 'one match suffices', code: "assert.equal(typeof mod.mySome, 'function', 'export mySome'); assert.equal(mod.mySome([1, 3, 4], (n) => n % 2 === 0), true);" },
            { name: 'none match', code: 'assert.equal(mod.mySome([1, 3], (n) => n % 2 === 0), false);' },
            { name: 'empty → false', code: 'assert.equal(mod.mySome([], () => true), false);' },
          ],
          nudge: "One element that passes is enough to answer true.",
          hint: 'The mirror image of every: return true on the first hit.',
          why: 'some short-circuits on the first success, every on the first failure — they are logical duals. Writing both makes the symmetry stick: `some(p)` is `!every(not p)`.',
        },
        {
          slug: 'my-reduce',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Reimplement reduce',
          prompt: 'Export `myReduce(arr, fn, init)`: start an accumulator at `init`, then for each element set it to `fn(acc, element)`; return the final accumulator.',
          sol: 'export function myReduce(arr, fn, init) {\n  let acc = init;\n  for (const item of arr) {\n    acc = fn(acc, item);\n  }\n  return acc;\n}',
          tests: [
            { name: 'sums', code: "assert.equal(typeof mod.myReduce, 'function', 'export myReduce'); assert.equal(mod.myReduce([1, 2, 3], (acc, n) => acc + n, 0), 6);" },
            { name: 'builds a string', code: "assert.equal(mod.myReduce(['a', 'b'], (acc, s) => acc + s.toUpperCase(), ''), 'AB');" },
            { name: 'empty → init', code: 'assert.equal(mod.myReduce([], (acc, n) => acc + n, 42), 42);' },
          ],
          nudge: "Keep one running value, starting at init, and replace it after each element.",
          hint: 'One running variable, reassigned to the callback result each step.',
          why: 'reduce threads a single value through every element: the callback receives yesterday’s accumulator and today’s element and returns tomorrow’s accumulator. Every fold — sums, maxes, grouping — is this three-line loop.',
        },
        {
          slug: 'my-count',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Count matches',
          prompt: 'Export `myCount(arr, fn)` returning how many elements make `fn(element)` truthy.',
          sol: 'export function myCount(arr, fn) {\n  let count = 0;\n  for (const item of arr) {\n    if (fn(item)) count++;\n  }\n  return count;\n}',
          tests: [
            { name: 'counts longs', code: "assert.equal(typeof mod.myCount, 'function', 'export myCount'); assert.equal(mod.myCount(['hi', 'hello', 'hey'], (s) => s.length > 2), 2);" },
            { name: 'zero matches', code: 'assert.equal(mod.myCount([1, 2], (n) => n > 5), 0);' },
            { name: "truthy results count, not only true", code: "assert.equal(mod.myCount([1, 2, 3, 4], (x) => x % 2), 2); assert.equal(mod.myCount(['', 'a', 'bb'], (s) => s.length), 2); assert.equal(mod.myCount([], () => true), 0);" },
          ],
          nudge: "Count the elements for which fn returns something truthy.",
          hint: 'Like filter, but increment instead of pushing.',
          why: 'When only the tally matters, counting beats building a filtered array you would throw away. The predicate callback stays identical — only what the host does with a "yes" changes.',
        },
        {
          slug: 'my-reject',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'The opposite of filter',
          prompt: 'Export `myReject(arr, fn)` returning a new array of the elements for which `fn(element)` is **falsy** (the ones filter would drop).',
          sol: 'export function myReject(arr, fn) {\n  const out = [];\n  for (const item of arr) {\n    if (!fn(item)) out.push(item);\n  }\n  return out;\n}',
          tests: [
            { name: 'drops evens', code: "assert.equal(typeof mod.myReject, 'function', 'export myReject'); assert.deepStrictEqual(mod.myReject([1, 2, 3, 4], (n) => n % 2 === 0), [1, 3]);" },
            { name: 'all rejected', code: 'assert.deepStrictEqual(mod.myReject([2, 4], (n) => n % 2 === 0), []);' },
          ],
          hint: 'filter with the condition negated.',
          why: 'Negating the predicate at the call site (`!fn(item)`) inverts filter without touching the callback. Utility libraries ship reject precisely because "everything that fails the test" reads better than a doubly-negated filter.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: `export function ${p.slug.replace(/-(\w)/g, (_, c) => c.toUpperCase())}(arr, fn) {\n  // your code here\n}\n`,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'sum-by',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Sum by callback',
          prompt: 'Export `sumBy(items, fn)` returning the sum of `fn(item)` across all items (0 for an empty array).',
          starter: 'export function sumBy(items, fn) {\n  // your code here\n}\n',
          sol: 'export function sumBy(items, fn) {\n  let total = 0;\n  for (const item of items) {\n    total += fn(item);\n  }\n  return total;\n}',
          tests: [
            { name: 'sums prices', code: "assert.equal(typeof mod.sumBy, 'function', 'export sumBy'); assert.equal(mod.sumBy([{ price: 3 }, { price: 7 }], (p) => p.price), 10);" },
            { name: 'empty → 0', code: 'assert.equal(mod.sumBy([], (x) => x), 0);' },
            { name: "negative and fractional scores", code: "assert.equal(mod.sumBy([{ v: -2 }, { v: 0.5 }, { v: 4 }], (o) => o.v), 2.5); assert.equal(mod.sumBy(['a', 'bcd'], (s) => s.length), 4);" },
          ],
          nudge: "Add up the scores fn gives each item, starting from 0.",
          hint: 'Accumulate fn(item), not item itself.',
          why: 'The callback extracts the number to add, so one sumBy handles prices, quantities, or lengths — the host never needs to know the shape of the items.',
        },
        {
          slug: 'max-by',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Max by callback',
          prompt: 'Export `maxBy(items, fn)` returning the **item** with the highest `fn(item)` score, or `null` for an empty array. On ties return the first winner.',
          starter: 'export function maxBy(items, fn) {\n  // your code here\n}\n',
          sol: 'export function maxBy(items, fn) {\n  if (items.length === 0) return null;\n  let best = items[0];\n  let bestScore = fn(best);\n  for (const item of items.slice(1)) {\n    const score = fn(item);\n    if (score > bestScore) {\n      best = item;\n      bestScore = score;\n    }\n  }\n  return best;\n}',
          tests: [
            { name: 'longest word', code: "assert.equal(typeof mod.maxBy, 'function', 'export maxBy'); assert.equal(mod.maxBy(['hi', 'hello', 'hey'], (s) => s.length), 'hello');" },
            { name: 'empty → null', code: 'assert.equal(mod.maxBy([], (x) => x), null);' },
            { name: 'tie keeps first', code: "assert.deepStrictEqual(mod.maxBy([{ n: 'a', v: 2 }, { n: 'b', v: 2 }], (x) => x.v), { n: 'a', v: 2 });" },
          ],
          nudge: "Compare scores, but return the item that scored highest.",
          hint: 'Track the best item AND its score; strictly-greater keeps the first on ties.',
          why: 'Returning the item (not the score) is what makes maxBy useful — you usually want the row, not the number. Using `>` rather than `>=` makes ties stick with the earliest item, a deterministic, documentable choice.',
        },
        {
          slug: 'zip-with',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Zip two arrays',
          prompt: 'Export `zipWith(a, b, fn)` returning `[fn(a[0], b[0]), fn(a[1], b[1]), ...]` up to the length of the **shorter** array.',
          starter: 'export function zipWith(a, b, fn) {\n  // your code here\n}\n',
          sol: 'export function zipWith(a, b, fn) {\n  const len = Math.min(a.length, b.length);\n  const out = [];\n  for (let i = 0; i < len; i++) {\n    out.push(fn(a[i], b[i]));\n  }\n  return out;\n}',
          tests: [
            { name: 'pairwise sums', code: "assert.equal(typeof mod.zipWith, 'function', 'export zipWith'); assert.deepStrictEqual(mod.zipWith([1, 2, 3], [10, 20, 30], (x, y) => x + y), [11, 22, 33]);" },
            { name: 'stops at shorter', code: "assert.deepStrictEqual(mod.zipWith(['a', 'b', 'c'], ['X'], (x, y) => x + y), ['aX']);" },
            { name: "an empty side and non-numeric values", code: "assert.deepStrictEqual(mod.zipWith([], [1, 2], (a, b) => a + b), []); assert.deepStrictEqual(mod.zipWith(['a', 'b', 'c'], [1, 2], (x, n) => x + n), ['a1', 'b2']);" },
          ],
          nudge: "Pair up elements at the same index, stopping when the shorter array runs out.",
          hint: 'Math.min of the lengths bounds the loop.',
          why: 'Walking two arrays in lockstep and letting the callback combine each pair handles labels+values, prices+quantities, anything parallel. Bounding by the shorter length avoids `undefined` leaking into the callback.',
        },
        {
          slug: 'partition',
          skills: ['higher-order-functions', 'data-transformation'],
          reviewOf: 'functions-deep/higher-order/callbacks/process-pipeline-challenge',
          title: 'Partition',
          prompt: 'Export `partition(arr, fn)` returning a two-element array `[passed, failed]`: elements where `fn(element)` is truthy, then the rest. Preserve order within each group.',
          starter: 'export function partition(arr, fn) {\n  // your code here\n}\n',
          sol: 'export function partition(arr, fn) {\n  const passed = [];\n  const failed = [];\n  for (const item of arr) {\n    if (fn(item)) passed.push(item);\n    else failed.push(item);\n  }\n  return [passed, failed];\n}',
          tests: [
            { name: 'splits evens/odds', code: "assert.equal(typeof mod.partition, 'function', 'export partition'); assert.deepStrictEqual(mod.partition([1, 2, 3, 4], (n) => n % 2 === 0), [[2, 4], [1, 3]]);" },
            { name: 'all pass', code: 'assert.deepStrictEqual(mod.partition([2, 4], (n) => n % 2 === 0), [[2, 4], []]);' },
            { name: "truthy values pass, nothing passes, input unchanged", code: "const input = [0, 1, '', 'x']; assert.deepStrictEqual(mod.partition(input, (v) => v), [[1, 'x'], [0, '']]); assert.deepStrictEqual(input, [0, 1, '', 'x']); assert.deepStrictEqual(mod.partition([1, 2], () => false), [[], [1, 2]]);" },
          ],
          nudge: "Every element goes into exactly one of two arrays, decided by fn.",
          hint: 'One loop, two buckets, push into whichever the predicate picks.',
          why: 'One pass fills both buckets — strictly better than calling filter twice, which runs the predicate on every element twice. The `[pass, fail]` tuple shape lets callers destructure: `const [valid, invalid] = partition(...)`.',
        },
        {
          slug: 'repeat-call',
          skills: ['higher-order-functions', 'data-transformation'],
          title: 'Build by index',
          prompt: 'Export `buildArray(n, fn)` returning an array of length `n` where element `i` is `fn(i)`.',
          starter: 'export function buildArray(n, fn) {\n  // your code here\n}\n',
          sol: 'export function buildArray(n, fn) {\n  const out = [];\n  for (let i = 0; i < n; i++) {\n    out.push(fn(i));\n  }\n  return out;\n}',
          tests: [
            { name: 'doubles of indexes', code: "assert.equal(typeof mod.buildArray, 'function', 'export buildArray'); assert.deepStrictEqual(mod.buildArray(3, (i) => i * 2), [0, 2, 4]);" },
            { name: 'constant rows', code: "assert.deepStrictEqual(mod.buildArray(2, () => 'row'), ['row', 'row']);" },
            { name: "n of 0 and computed values", code: "assert.deepStrictEqual(mod.buildArray(0, () => 1), []); assert.deepStrictEqual(mod.buildArray(3, (i) => i * i), [0, 1, 4]);" },
          ],
          nudge: "Element i of the result is fn(i), for i from 0 to n - 1.",
          hint: 'Loop i from 0 to n-1 and collect fn(i).',
          why: 'Generating an array from a rule (instead of transforming an existing one) is the inverse of map. `Array.from({ length: n }, fn)` is the built-in spelling of the same idea.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'count-by',
      skills: ['higher-order-functions', 'data-transformation'],
      title: 'Group counts by callback',
      prompt:
        "Export `countBy(items, fn)` returning an object that counts items by the key `fn(item)` returns. Example: `countBy(['a', 'bb', 'cc'], (s) => s.length)` → `{ 1: 1, 2: 2 }`.",
      difficulty: 2,
      starter: 'export function countBy(items, fn) {\n  // your code here\n}\n',
      solution: code`
        export function countBy(items, fn) {
          const counts = {};
          for (const item of items) {
            const key = fn(item);
            counts[key] = (counts[key] ?? 0) + 1;
          }
          return counts;
        }
      `,
      tests: [
        { name: 'counts by length', code: "assert.equal(typeof mod.countBy, 'function', 'export countBy'); assert.deepStrictEqual(mod.countBy(['a', 'bb', 'cc'], (s) => s.length), { 1: 1, 2: 2 });" },
        { name: 'counts by status', code: "assert.deepStrictEqual(mod.countBy([{ s: 'open' }, { s: 'done' }, { s: 'open' }], (t) => t.s), { open: 2, done: 1 });" },
        { name: 'empty → empty object', code: 'assert.deepStrictEqual(mod.countBy([], (x) => x), {});' },
      ],
      hints: [
        'The callback produces the bucket name; tally into an object.',
        'counts[key] ?? 0 starts each new bucket at zero.',
      ],
      explanation:
        'The callback decides the grouping dimension, so one countBy answers "tickets per status", "words per length", "orders per customer". The `?? 0` initialization is the same tally idiom from the fundamentals course, now with a caller-injected key function.',
    }),
    codeEx({
      slug: 'sort-with',
      skills: ['higher-order-functions', 'immutability'],
      title: 'Sort without mutating',
      prompt:
        'Export `sortWith(arr, cmp)` that returns a **new** array sorted by the comparator `cmp`, leaving the input array untouched.',
      difficulty: 2,
      starter: 'export function sortWith(arr, cmp) {\n  // your code here\n}\n',
      solution: 'export function sortWith(arr, cmp) {\n  return [...arr].sort(cmp);\n}',
      tests: [
        { name: 'sorts a copy ascending', code: "assert.equal(typeof mod.sortWith, 'function', 'export sortWith'); const input = [3, 1, 2]; assert.deepStrictEqual(mod.sortWith(input, (a, b) => a - b), [1, 2, 3]);" },
        { name: 'input is NOT mutated', code: 'const input = [3, 1, 2]; mod.sortWith(input, (a, b) => a - b); assert.deepStrictEqual(input, [3, 1, 2]);' },
        { name: 'works descending', code: 'assert.deepStrictEqual(mod.sortWith([1, 3, 2], (a, b) => b - a), [3, 2, 1]);' },
      ],
      hints: [
        'The built-in .sort mutates in place — that is the trap.',
        'Copy first: [...arr].sort(cmp) or arr.slice().sort(cmp).',
      ],
      explanation:
        'Array.prototype.sort mutates its receiver, which surprises callers who kept a reference to the original. Spreading into a fresh array first gives you sort’s power with value semantics — the same trick `toSorted()` now bakes into the language.',
    }),
    codeEx({
      slug: 'process-pipeline-challenge',
      skills: ['higher-order-functions', 'crud-validation'],
      title: 'Challenge: hooks pipeline',
      prompt: code`
        Export \`processItems(items, hooks)\` where \`hooks\` is \`{ validate, transform, onError }\` (all functions).
        For each item in order: if \`validate(item)\` is truthy, push \`transform(item)\` onto \`results\`; otherwise push \`onError(item)\` onto \`errors\`.
        Return \`{ results, errors }\`.
      `,
      difficulty: 3,
      starter: 'export function processItems(items, hooks) {\n  // your code here\n}\n',
      solution: code`
        export function processItems(items, hooks) {
          const results = [];
          const errors = [];
          for (const item of items) {
            if (hooks.validate(item)) {
              results.push(hooks.transform(item));
            } else {
              errors.push(hooks.onError(item));
            }
          }
          return { results, errors };
        }
      `,
      tests: [
        { name: 'splits valid and invalid', code: "assert.equal(typeof mod.processItems, 'function', 'export processItems'); const out = mod.processItems([1, -2, 3], { validate: (n) => n > 0, transform: (n) => n * 10, onError: (n) => 'bad:' + n }); assert.deepStrictEqual(out, { results: [10, 30], errors: ['bad:-2'] });" },
        { name: 'all valid', code: "const out = mod.processItems([1, 2], { validate: () => true, transform: (n) => n, onError: () => 'x' }); assert.deepStrictEqual(out, { results: [1, 2], errors: [] });" },
        { name: 'empty input', code: "const out = mod.processItems([], { validate: () => true, transform: (n) => n, onError: () => 'x' }); assert.deepStrictEqual(out, { results: [], errors: [] });" },
      ],
      hints: [
        'This is partition + map in one pass, with three injected behaviors.',
        'hooks.validate, hooks.transform and hooks.onError are just functions — call them.',
      ],
      explanation:
        'The host owns the control flow (loop, branching, bucketing) while the caller injects all three behaviors — validation rule, success path, failure path. That is exactly how form libraries, ETL steps, and webhook processors are structured: a fixed skeleton with replaceable callback organs.',
    }),
  ]
);

// ---------- Lesson: closures ----------

const closuresLesson = lesson(
  'closures',
  'Closures',
  `
## Closures: functions that remember

When a function is created inside another function, it keeps access to the outer function's variables — even after the outer function has returned. That captured bundle of variables is a **closure**. Crucially, the inner function captures the **variable itself** (a live binding), not a snapshot of its value.

### Worked example: a counter

\`\`\`js
function makeCounter() {
  let count = 0;             // lives in THIS call's scope
  return function () {
    count += 1;              // reaches out and mutates the captured variable
    return count;
  };
}
const a = makeCounter();
const b = makeCounter();
a(); // 1
a(); // 2
b(); // 1  ← b has its OWN count
\`\`\`

Line by line: each call to \`makeCounter\` creates a fresh \`count\`, and the returned function closes over that specific one. \`a\` and \`b\` therefore hold independent counters. Nothing outside can touch \`count\` — a closure is the original private state.

The variable stays alive because the returned function still references it; the garbage collector cannot reclaim what is still reachable.

### Common mistakes

- Expecting closures to capture a *copy*: the inner function sees the variable's **current** value at call time, not its value at creation time.
- Declaring shared state at module level when each instance needs its own — the state must live inside the factory call to be per-instance.
`,
  [
    quiz({
      slug: 'quiz-capture-live',
      prompt:
        'A closure captures an outer variable. When the inner function later reads it, what does it see?',
      options: [
        'A frozen copy of the value from the moment the function was created',
        'The variable itself — its current value at the time of the call',
        'undefined, unless the outer function is still running',
        'A deep clone of the original value',
      ],
      answer: 1,
      explanation:
        'Closures capture bindings, not values. If the captured variable changed since the inner function was created, the inner function sees the new value — which is exactly how a counter can keep incrementing one shared `count`.',
    }),
    quiz({
      slug: 'quiz-independent-instances',
      prompt:
        'If `makeCounter()` declares `let count = 0` inside itself and returns an incrementing function, what do two separate calls to `makeCounter()` produce?',
      options: [
        'Two functions sharing one count',
        'Two functions, each with its own independent count',
        'An error — count is already declared',
        'Two functions that both start counting at 2 on the first call',
      ],
      answer: 1,
      explanation:
        'Every invocation of makeCounter creates a new scope with a fresh `count`, and the function returned from that call closes over that specific one. Instance state per factory call is the core closure superpower.',
    }),
    quiz({
      slug: 'quiz-gc-alive',
      prompt:
        'makeCounter has returned, yet its local `count` is still usable by the returned function. Why was it not garbage-collected?',
      options: [
        'Local variables are never garbage-collected',
        'The returned function still references it, so it stays reachable and alive',
        'JavaScript copies the locals into a hidden global cache when the outer function returns',
        'The engine keeps all variables alive for 60 seconds',
      ],
      answer: 1,
      explanation:
        'Garbage collection reclaims what is unreachable. The closure holds a live reference to `count`, so it survives the end of the call that created it — scope lifetime follows reachability, not function entry/exit.',
    }),
    quiz({
      slug: 'quiz-privacy',
      prompt:
        '`const inc = makeCounter();` — can outside code reset the internal `count` of `inc` directly (without calling functions the factory returned)?',
      options: [
        'Yes: inc.count = 0',
        'Yes, through the global scope, where every closure variable is also stored by name',
        'No — the variable is only reachable through the functions that closed over it',
        'Only in strict mode',
      ],
      answer: 2,
      explanation:
        'The captured variable lives in a function scope with no name you can reach from outside; the ONLY access paths are the functions created inside that scope. Closures are how JavaScript did private fields for its first twenty years.',
    }),
    quiz({
      slug: 'quiz-memoize-safe',
      skills: ['memoization'],
      prompt: 'Why is memoize (cache results per argument) only safe to apply to functions that always return the same output for the same input?',
      options: [
        'Because Map keys must be strings',
        'Because the cache REPLAYS old results; if the function could answer differently later, it serves wrong answers',
        'Because memoize changes the argument order, so functions with several parameters receive them in a shuffled order',
        'It is safe for every function',
      ],
      answer: 1,
      explanation:
        'Memoization substitutes a remembered result for a fresh call. That substitution is only valid when the fresh call would have produced the identical result — determinism. Caching a function that reads a clock or mutates state freezes one moment forever.',
    }),
    outputEx({
      slug: 'output-two-counters',
      skills: ['closures'],
      code: code`
        function makeCounter() {
          let count = 0;
          return function () {
            count += 1;
            return count;
          };
        }
        const a = makeCounter();
        const b = makeCounter();
        console.log(a());
        console.log(a());
        console.log(b());
        console.log(a());
      `,
      explanation:
        'Each factory call makes a fresh `count`. `a` increments its own three times (1, 2, 3); `b` touches only its own (1). The interleaving does not matter — the two closures never share state.',
    }),
    outputEx({
      slug: 'output-let-loop',
      skills: ['closures'],
      code: code`
        const fns = [];
        for (let i = 0; i < 3; i++) {
          fns.push(() => i);
        }
        console.log(fns[0]());
        console.log(fns[1]());
        console.log(fns[2]());
      `,
      difficulty: 2,
      hints: ['`let` in a for-head creates a NEW binding per iteration.'],
      explanation:
        'With `let`, every loop iteration gets its own `i` binding, and each arrow closes over its iteration’s copy — so the functions remember 0, 1, 2. This per-iteration binding is special behavior of `let` in a for-head.',
    }),
    outputEx({
      slug: 'output-var-loop',
      skills: ['closures'],
      code: code`
        const fns = [];
        for (var i = 0; i < 3; i++) {
          fns.push(() => i);
        }
        console.log(fns[0]());
        console.log(fns[1]());
        console.log(fns[2]());
      `,
      difficulty: 2,
      hints: ['`var` is function-scoped: how many `i` variables exist here?'],
      explanation:
        'With `var` there is exactly ONE `i` shared by all three arrows. By the time any of them runs, the loop has finished and that single `i` is 3 — so all three print 3. This is the classic closure-in-a-loop bug that `let` fixed.',
    }),
    ...variants(
      [
        {
          slug: 'make-counter',
          skills: ['closures'],
          title: 'Counter factory',
          prompt: 'Export `makeCounter()` returning a function that returns 1 on its first call, 2 on its second, and so on.',
          starter: 'export function makeCounter() {\n  // declare state here, return a function that uses it\n}\n',
          sol: 'export function makeCounter() {\n  let count = 0;\n  return () => {\n    count += 1;\n    return count;\n  };\n}',
          tests: [
            { name: 'counts 1, 2, 3', code: "assert.equal(typeof mod.makeCounter, 'function', 'export makeCounter'); const c = mod.makeCounter(); assert.equal(c(), 1); assert.equal(c(), 2); assert.equal(c(), 3);" },
            { name: 'instances independent', code: 'const a = mod.makeCounter(); const b = mod.makeCounter(); a(); a(); assert.equal(b(), 1);' },
            { name: "a counter made later still starts at 1", code: "const a = mod.makeCounter(); a(); a(); a(); const b = mod.makeCounter(); assert.equal(b(), 1); assert.equal(a(), 4); assert.equal(b(), 2);" },
          ],
          nudge: "The count has to survive between calls, so it lives in the outer function.",
          hint: 'Declare let count = 0 INSIDE makeCounter, before the return.',
          why: 'The state must be declared inside the factory so each call owns a fresh copy; the returned arrow mutates and reports it. Had `count` been module-level, all counters would share it.',
        },
        {
          slug: 'make-step-counter',
          skills: ['closures'],
          title: 'Configurable counter',
          prompt: 'Export `makeStepCounter(start, step)` returning a function that returns `start` on the first call, then `start + step`, `start + 2*step`, ...',
          starter: 'export function makeStepCounter(start, step) {\n  // your code here\n}\n',
          sol: 'export function makeStepCounter(start, step) {\n  let next = start;\n  return () => {\n    const current = next;\n    next += step;\n    return current;\n  };\n}',
          tests: [
            { name: 'starts at start', code: "assert.equal(typeof mod.makeStepCounter, 'function', 'export makeStepCounter'); const c = mod.makeStepCounter(10, 5); assert.equal(c(), 10); assert.equal(c(), 15); assert.equal(c(), 20);" },
            { name: 'negative step', code: 'const c = mod.makeStepCounter(3, -1); assert.equal(c(), 3); assert.equal(c(), 2);' },
            { name: "a step of 0 and fractional steps", code: "const z = mod.makeStepCounter(5, 0); assert.deepStrictEqual([z(), z(), z()], [5, 5, 5]); const h = mod.makeStepCounter(0, 0.5); assert.deepStrictEqual([h(), h(), h()], [0, 0.5, 1]);" },
          ],
          nudge: "Remember the next value to hand out; after returning it, move it on by step.",
          hint: 'Capture a "next value" variable; return it, then advance it.',
          why: 'Parameters are captured by closures too — `start` and `step` configure the behavior forever. Returning the current value BEFORE advancing is the off-by-one detail the first test pins down.',
        },
        {
          slug: 'make-toggle',
          skills: ['closures'],
          title: 'Toggle factory',
          prompt: 'Export `makeToggle(initial)` returning a function that flips a boolean each call and returns the **new** value. The first call returns `!initial`.',
          starter: 'export function makeToggle(initial) {\n  // your code here\n}\n',
          sol: 'export function makeToggle(initial) {\n  let on = initial;\n  return () => {\n    on = !on;\n    return on;\n  };\n}',
          tests: [
            { name: 'flips from false', code: "assert.equal(typeof mod.makeToggle, 'function', 'export makeToggle'); const t = mod.makeToggle(false); assert.equal(t(), true); assert.equal(t(), false); assert.equal(t(), true);" },
            { name: 'flips from true', code: 'const t = mod.makeToggle(true); assert.equal(t(), false);' },
          ],
          hint: 'Store the boolean, negate it, return it.',
          why: 'Mutate-then-return keeps the closure the single source of truth for the toggle state. Dark-mode switches and checkbox models are this exact function with a UI attached.',
        },
        {
          slug: 'make-accumulator',
          skills: ['closures'],
          title: 'Accumulator',
          prompt: 'Export `makeAccumulator(start)` returning a function `add(n)` that adds `n` to a running total and returns the new total.',
          starter: 'export function makeAccumulator(start) {\n  // your code here\n}\n',
          sol: 'export function makeAccumulator(start) {\n  let total = start;\n  return (n) => {\n    total += n;\n    return total;\n  };\n}',
          tests: [
            { name: 'accumulates', code: "assert.equal(typeof mod.makeAccumulator, 'function', 'export makeAccumulator'); const acc = mod.makeAccumulator(100); assert.equal(acc(10), 110); assert.equal(acc(-30), 80);" },
            { name: 'starts where told', code: 'assert.equal(mod.makeAccumulator(0)(5), 5);' },
            { name: "negative additions and separate totals", code: "const a = mod.makeAccumulator(10); const b = mod.makeAccumulator(10); assert.equal(a(-15), -5); assert.equal(b(1), 11); assert.equal(a(0), -5);" },
          ],
          nudge: "The running total lives in makeAccumulator, starting at start.",
          hint: 'Like the counter, but the increment comes from the argument.',
          why: 'The returned function combines captured state (`total`) with fresh input (`n`) on every call — the general shape of all stateful closures: remembered past plus new present.',
        },
        {
          slug: 'make-id-generator',
          skills: ['closures'],
          title: 'ID generator',
          prompt: "Export `makeIdGenerator(prefix)` returning a function that yields `prefix + '-1'`, then `prefix + '-2'`, etc.",
          starter: 'export function makeIdGenerator(prefix) {\n  // your code here\n}\n',
          sol: "export function makeIdGenerator(prefix) {\n  let n = 0;\n  return () => {\n    n += 1;\n    return prefix + '-' + n;\n  };\n}",
          tests: [
            { name: 'sequential ids', code: "assert.equal(typeof mod.makeIdGenerator, 'function', 'export makeIdGenerator'); const next = mod.makeIdGenerator('user'); assert.equal(next(), 'user-1'); assert.equal(next(), 'user-2');" },
            { name: 'separate sequences', code: "const a = mod.makeIdGenerator('a'); const b = mod.makeIdGenerator('b'); a(); assert.equal(b(), 'b-1');" },
            { name: "the prefix is used exactly as given", code: "const g = mod.makeIdGenerator(''); assert.equal(g(), '-1'); const h = mod.makeIdGenerator('a-b'); assert.equal(h(), 'a-b-1'); assert.equal(h(), 'a-b-2'); assert.equal(g(), '-2');" },
          ],
          nudge: "Count calls inside the generator and build the id string from the prefix and the count.",
          hint: 'A counter whose result is formatted into a string with the captured prefix.',
          why: 'Two captures work together: the fixed `prefix` (never changes) and the mutable `n` (advances per call). Every ORM and test-fixture library has this function somewhere inside it.',
        },
        {
          slug: 'make-secret',
          skills: ['closures'],
          title: 'Secret keeper',
          prompt: code`
        Export \`makeSecret(secret)\` returning an object \`{ guess, hint }\`:
        - \`guess(word)\` → \`true\` if \`word\` equals the secret, else \`false\`
        - \`hint()\` → the secret's first character
        The secret itself must not be a property of the returned object.
      `,
          starter: 'export function makeSecret(secret) {\n  // return { guess, hint }\n}\n',
          sol: 'export function makeSecret(secret) {\n  return {\n    guess: (word) => word === secret,\n    hint: () => secret[0],\n  };\n}',
          tests: [
            { name: 'guessing works', code: "assert.equal(typeof mod.makeSecret, 'function', 'export makeSecret'); const s = mod.makeSecret('otter'); assert.equal(s.guess('otter'), true); assert.equal(s.guess('cat'), false);" },
            { name: 'hint is first char', code: "assert.equal(mod.makeSecret('zebra').hint(), 'z');" },
            { name: 'secret not exposed as a property', code: "const s = mod.makeSecret('otter'); assert.equal(Object.values(s).includes('otter'), false, 'secret must live only in the closure');" },
          ],
          nudge: "Keep secret in the closure and expose only the two methods.",
          hint: 'Both methods can read the `secret` parameter directly — no property needed.',
          why: 'Both returned functions close over the same `secret` parameter, giving controlled read access (hint) and comparison access (guess) while the raw value stays unreachable. This is encapsulation with zero syntax — just scope.',
        },
        {
          slug: 'make-limiter',
          skills: ['closures'],
          title: 'Call limiter',
          prompt: 'Export `makeLimiter(n)` returning a function that returns `true` for its first `n` calls and `false` forever after.',
          starter: 'export function makeLimiter(n) {\n  // your code here\n}\n',
          sol: 'export function makeLimiter(n) {\n  let remaining = n;\n  return () => {\n    if (remaining > 0) {\n      remaining -= 1;\n      return true;\n    }\n    return false;\n  };\n}',
          tests: [
            { name: 'allows n then denies', code: "assert.equal(typeof mod.makeLimiter, 'function', 'export makeLimiter'); const ok = mod.makeLimiter(2); assert.equal(ok(), true); assert.equal(ok(), true); assert.equal(ok(), false); assert.equal(ok(), false);" },
            { name: 'zero allows none', code: 'assert.equal(mod.makeLimiter(0)(), false);' },
            { name: "limiters are independent and keep denying", code: "const a = mod.makeLimiter(1); const b = mod.makeLimiter(2); assert.deepStrictEqual([a(), a(), b(), b(), b(), a()], [true, false, true, true, false, false]);" },
          ],
          nudge: "Keep track of how many calls are still allowed.",
          hint: 'Count down a captured "remaining" and gate on it.',
          why: 'The closure tracks how many allowances are left across calls — state no single invocation could keep on its own. Rate limiters, retry budgets, and feature-flag counters all reduce to this.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'once',
      skills: ['closures', 'higher-order-functions'],
      title: 'once(fn)',
      prompt:
        'Export `once(fn)` returning a wrapped function: the first call runs `fn` with the given arguments and caches the result; every later call returns the cached result WITHOUT calling `fn` again.',
      difficulty: 2,
      starter: 'export function once(fn) {\n  // your code here\n}\n',
      solution: code`
        export function once(fn) {
          let called = false;
          let result;
          return (...args) => {
            if (!called) {
              called = true;
              result = fn(...args);
            }
            return result;
          };
        }
      `,
      tests: [
        { name: 'fn runs exactly once', code: "assert.equal(typeof mod.once, 'function', 'export once'); let runs = 0; const init = mod.once(() => { runs += 1; return 'ready'; }); assert.equal(init(), 'ready'); assert.equal(init(), 'ready'); assert.equal(runs, 1);" },
        { name: 'first arguments win', code: 'const addOnce = mod.once((a, b) => a + b); assert.equal(addOnce(2, 3), 5); assert.equal(addOnce(100, 100), 5);' },
        { name: "an undefined result is cached too", code: "let calls = 0; const f = mod.once(() => { calls++; return undefined; }); f(); f(); f(); assert.equal(calls, 1); const g = mod.once((a, b) => a + b); assert.equal(g(2, 3), 5); assert.equal(g(10, 10), 5);" },
      ],
      hints: [
        'You need TWO captured variables: a "did it run" flag and the stored result.',
        'A separate boolean flag is safer than checking result === undefined — fn might legitimately return undefined.',
      ],
      explanation:
        'The flag and the cached result live in the closure, shared by every invocation of the wrapper. Using an explicit `called` boolean (instead of testing the cached value) keeps the contract correct even when fn returns undefined or null. `once` guards expensive initialization everywhere — connection setup, listener registration, config loading.',
    }),
    codeEx({
      slug: 'memoize',
      skills: ['closures', 'memoization'],
      title: 'memoize(fn)',
      prompt:
        'Export `memoize(fn)` for single-argument functions: return a wrapped function that calls `fn(arg)` the first time it sees each distinct `arg` and returns the cached result on repeats.',
      difficulty: 2,
      starter: 'export function memoize(fn) {\n  // your code here\n}\n',
      solution: code`
        export function memoize(fn) {
          const cache = new Map();
          return (arg) => {
            if (cache.has(arg)) return cache.get(arg);
            const result = fn(arg);
            cache.set(arg, result);
            return result;
          };
        }
      `,
      tests: [
        { name: 'caches per argument', code: "assert.equal(typeof mod.memoize, 'function', 'export memoize'); let calls = 0; const square = mod.memoize((n) => { calls += 1; return n * n; }); assert.equal(square(4), 16); assert.equal(square(4), 16); assert.equal(calls, 1);" },
        { name: 'distinct args each computed', code: 'let calls = 0; const f = mod.memoize((n) => { calls += 1; return n + 1; }); f(1); f(2); f(1); assert.equal(calls, 2);' },
        { name: "falsy results are cached", code: "let calls = 0; const m = mod.memoize((x) => { calls++; return x === 'z' ? 0 : null; }); m('z'); m('z'); m('y'); m('y'); assert.equal(calls, 2); assert.equal(m('z'), 0); assert.equal(m('y'), null);" },
      ],
      hints: [
        'A Map in the closure keyed by the argument.',
        'cache.has(arg) first — a cached falsy result must still count as cached.',
      ],
      explanation:
        'The Map persists across calls because the closure holds it. Checking `has` before `get` is the correct-even-for-falsy-results pattern. Memoization trades memory for speed and only works safely on *pure* functions — a theme the next module picks up.',
    }),
    codeEx({
      slug: 'with-counter',
      skills: ['closures', 'higher-order-functions'],
      reviewOf: 'functions-deep/higher-order/closures/make-spy-challenge',
      title: 'Count the calls',
      prompt:
        'Export `withCounter(fn)` returning an object `{ call, count }`: `call(x)` invokes `fn(x)` and returns its result; `count()` returns how many times `call` has been invoked.',
      difficulty: 2,
      starter: 'export function withCounter(fn) {\n  // return { call, count }\n}\n',
      solution: code`
        export function withCounter(fn) {
          let calls = 0;
          return {
            call: (x) => {
              calls += 1;
              return fn(x);
            },
            count: () => calls,
          };
        }
      `,
      tests: [
        { name: 'counts invocations', code: "assert.equal(typeof mod.withCounter, 'function', 'export withCounter'); const w = mod.withCounter((n) => n * 2); assert.equal(w.call(3), 6); assert.equal(w.call(5), 10); assert.equal(w.count(), 2);" },
        { name: 'starts at zero', code: 'assert.equal(mod.withCounter((x) => x).count(), 0);' },
        { name: "each wrapper counts its own calls", code: "const a = mod.withCounter((x) => x * 2); const b = mod.withCounter((x) => x); assert.equal(a.call(4), 8); a.call(1); b.call(0); assert.equal(a.count(), 2); assert.equal(b.count(), 1);" },
      ],
      hints: ["call and count must share one counter created inside withCounter.", 'Two functions sharing one captured `calls` variable.'],
      explanation:
        'Both returned functions close over the same `calls` binding — one writes it, one reads it. Shared private state between a small group of functions is the closure pattern that test spies and metrics wrappers are built on.',
    }),
    codeEx({
      slug: 'fix-shared-counter',
      skills: ['closures'],
      title: 'Fix: counters that leak into each other',
      prompt:
        'This `makeCounter` is buggy: all counters it creates share one count. Fix it so each counter is independent. (Tests check both counting and independence.)',
      difficulty: 2,
      starter: code`
        let count = 0; // bug: shared by every counter

        export function makeCounter() {
          return () => {
            count += 1;
            return count;
          };
        }
      `,
      solution: code`
        export function makeCounter() {
          let count = 0;
          return () => {
            count += 1;
            return count;
          };
        }
      `,
      tests: [
        { name: 'counts correctly', code: "assert.equal(typeof mod.makeCounter, 'function', 'export makeCounter'); const c = mod.makeCounter(); assert.equal(c(), 1); assert.equal(c(), 2);" },
        { name: 'two counters are independent', code: 'const a = mod.makeCounter(); const b = mod.makeCounter(); a(); a(); a(); assert.equal(b(), 1, "b must have its own count");' },
        { name: "a third counter also starts at 1", code: "const a = mod.makeCounter(); a(); a(); const b = mod.makeCounter(); b(); const c = mod.makeCounter(); assert.equal(c(), 1); assert.equal(a(), 3); assert.equal(b(), 2);" },
      ],
      hints: [
        'Where is `count` declared — and therefore, how many of them exist?',
        'Move the declaration inside makeCounter so each call creates a fresh one.',
      ],
      explanation:
        'Declared at module level, `count` exists once, and every returned function closes over that single binding. Moving the declaration inside the factory means each invocation creates a new scope with its own `count`. Where state is declared determines who shares it — the most practical closure lesson there is.',
    }),
    codeEx({
      slug: 'make-stack',
      skills: ['closures'],
      title: 'Closure stack',
      prompt:
        'Export `makeStack()` returning `{ push, pop, size }`: `push(v)` adds a value and returns the new size; `pop()` removes and returns the most recent value (or `null` when empty); `size()` returns the count. The underlying array must not be reachable from outside.',
      difficulty: 2,
      starter: 'export function makeStack() {\n  // return { push, pop, size }\n}\n',
      solution: code`
        export function makeStack() {
          const items = [];
          return {
            push: (v) => items.push(v),
            pop: () => (items.length === 0 ? null : items.pop()),
            size: () => items.length,
          };
        }
      `,
      tests: [
        { name: 'push/pop LIFO', code: "assert.equal(typeof mod.makeStack, 'function', 'export makeStack'); const s = mod.makeStack(); s.push('a'); s.push('b'); assert.equal(s.pop(), 'b'); assert.equal(s.pop(), 'a');" },
        { name: 'pop on empty → null', code: 'const s = mod.makeStack(); assert.equal(s.pop(), null);' },
        { name: 'size tracks', code: 'const s = mod.makeStack(); s.push(1); s.push(2); assert.equal(s.size(), 2); s.pop(); assert.equal(s.size(), 1);' },
      ],
      hints: [
        'Three closures over ONE captured array.',
        'Array.prototype.push already returns the new length — handy.',
      ],
      explanation:
        'Three functions share one hidden array — a tiny data structure with a public API and private storage. Callers can only interact through push/pop/size, so invariants (like LIFO order) cannot be violated from outside. This is the module pattern that predates ES modules and classes.',
    }),
    codeEx({
      slug: 'make-spy-challenge',
      skills: ['closures', 'higher-order-functions'],
      title: 'Challenge: build a test spy',
      prompt: code`
        Export \`makeSpy(fn)\` returning a function that behaves exactly like \`fn\` (same arguments in, same result out) but also records every call:
        the returned function must have a \`.calls\` property — an array where each entry is the array of arguments from one call, in order.
      `,
      difficulty: 3,
      starter: 'export function makeSpy(fn) {\n  // your code here (hint: functions can carry properties)\n}\n',
      solution: code`
        export function makeSpy(fn) {
          const calls = [];
          const spy = (...args) => {
            calls.push(args);
            return fn(...args);
          };
          spy.calls = calls;
          return spy;
        }
      `,
      tests: [
        { name: 'passes through results', code: "assert.equal(typeof mod.makeSpy, 'function', 'export makeSpy'); const spy = mod.makeSpy((a, b) => a + b); assert.equal(spy(1, 2), 3); assert.equal(spy(10, 20), 30);" },
        { name: 'records every call', code: 'const spy = mod.makeSpy((a, b) => a * b); spy(2, 3); spy(4, 5); assert.deepStrictEqual(spy.calls, [[2, 3], [4, 5]]);' },
        { name: 'no calls yet → empty log', code: 'assert.deepStrictEqual(mod.makeSpy(() => 1).calls, []);' },
      ],
      hints: [
        'Collect rest args with (...args), push them, then forward with fn(...args).',
        'Functions are objects: spy.calls = calls attaches the log for inspection.',
      ],
      explanation:
        'The spy closes over the `calls` array and ALSO exposes it as a property — closures and function-as-object working together. Rest/spread forwards any arity transparently, so the wrapped function is indistinguishable from the original except for the recording. This is, almost line for line, how vitest’s `vi.fn()` works.',
    }),
    onceSuite,
  ]
);

// ---------- Lesson: function-factories ----------

const factoriesLesson = lesson(
  'function-factories',
  'Function Factories & Partial Application',
  `
## Factories: makeX(config) → fn

A **function factory** takes configuration and returns a function specialized by it. You pay for configuration once, then call the cheap specialized function many times.

\`\`\`js
function makeMultiplier(m) {
  return (n) => n * m;       // m is baked in by the closure
}
const double = makeMultiplier(2);
const triple = makeMultiplier(3);
double(5);  // 10
triple(5);  // 15
\`\`\`

Line by line: \`makeMultiplier(2)\` runs once, capturing \`m = 2\`; the returned arrow is a plain one-argument function with the 2 sealed inside. Each factory call produces a **fresh closure** — \`double\` and \`triple\` don't share anything.

### Partial application

Fixing *some* arguments of an existing function is called **partial application**:

\`\`\`js
function partial(fn, ...preset) {
  return (...rest) => fn(...preset, ...rest);
}
const add = (a, b) => a + b;
const addTen = partial(add, 10);
addTen(5);  // 15
\`\`\`

\`partial\` stores the preset arguments in its closure and prepends them when the rest arrive. Express route builders and configured API clients are factories of this kind. React's \`useCallback\` is related but different: it does not build a function for you; it **memoises** the function you pass in, returning the same function identity across renders until its dependencies change.

### Common mistakes

- Returning \`fn(...)\` (a result) when you meant \`() => fn(...)\` (a function).
- Rebuilding the "configured" function on every call instead of reusing the one the factory returned.
`,
  [
    quiz({
      slug: 'quiz-factory-def',
      prompt: 'What does a function factory return?',
      options: [
        'The result of running its configuration once, stored as a plain value',
        'A new function specialized by the arguments the factory received',
        'A class instance',
        'A promise of a function',
      ],
      answer: 1,
      explanation:
        'The factory runs once with configuration and returns a function with that configuration captured in its closure. Calling the factory does not do the work — it builds the worker.',
    }),
    quiz({
      slug: 'quiz-fresh-closure',
      prompt: 'After `const a = makeAdder(1); const b = makeAdder(2);`, what do `a` and `b` share?',
      options: [
        'The same captured variable n',
        'Nothing — each factory call created its own closure',
        'A global adder registry',
        'They are the same function object, reused by both factory calls',
      ],
      answer: 1,
      explanation:
        'Each call to makeAdder creates a new scope and a new returned function closing over it. The two adders are independent function objects with independent captures — which is why factories are safe to call many times.',
    }),
    quiz({
      slug: 'quiz-partial-def',
      prompt: 'What is "partial application"?',
      options: [
        'Running only part of a function body',
        'Producing a new function by fixing some arguments of an existing one',
        'Calling a function with too few arguments, so the missing ones are undefined',
        'Splitting a function into two files',
      ],
      answer: 1,
      explanation:
        'Partial application pre-fills some parameters and returns a function awaiting the rest. `const addTen = partial(add, 10)` fixes `a = 10` forever; `addTen(5)` supplies `b` later.',
    }),
    quiz({
      slug: 'quiz-adder-eval',
      prompt: 'With `const makeAdder = (n) => (x) => x + n;`, what does `makeAdder(2)(3)` evaluate to?',
      options: ['A function', '`5`', '`23`', 'A TypeError'],
      answer: 1,
      explanation:
        'makeAdder(2) returns the function x => x + 2; the second pair of parentheses immediately calls it with 3, giving 5. Double call syntax `f(a)(b)` is the signature look of factories and curried functions.',
    }),
    outputEx({
      slug: 'output-multiplier',
      code: code`
        const makeMultiplier = (m) => (n) => n * m;
        const double = makeMultiplier(2);
        const triple = makeMultiplier(3);
        console.log(double(5));
        console.log(triple(5));
        console.log(makeMultiplier(10)(5));
      `,
      explanation:
        'The curried arrow `(m) => (n) => n * m` is a factory: each call bakes in one multiplier. The last line builds a times-ten function and immediately calls it with 5 — factories can be used inline without naming the result.',
    }),
    outputEx({
      slug: 'output-greeter-layers',
      code: code`
        function makeGreeter(greeting) {
          let uses = 0;
          return function (name) {
            uses += 1;
            return greeting + ', ' + name + '! (#' + uses + ')';
          };
        }
        const hi = makeGreeter('Hi');
        const yo = makeGreeter('Yo');
        console.log(hi('Ada'));
        console.log(hi('Grace'));
        console.log(yo('Linus'));
      `,
      difficulty: 2,
      hints: ['Each greeter has its own `uses` counter as well as its own greeting.'],
      explanation:
        "Each factory call captures both the configuration (`greeting`) and private state (`uses`). `hi` is used twice so its counter reaches 2; `yo`'s counter is independent and shows 1. Configuration and state can share one closure.",
    }),
    outputEx({
      slug: 'output-prop-getter',
      code: code`
        const getName = (obj) => obj.name;
        const makeGetter = (key) => (obj) => obj[key];
        const getAge = makeGetter('age');
        const user = { name: 'Ada', age: 36 };
        console.log(getName(user));
        console.log(getAge(user));
        console.log(makeGetter('name')(user));
      `,
      difficulty: 2,
      hints: ['makeGetter(key) returns a function that reads that key from any object.'],
      explanation:
        'A hand-written getter reads one hard-coded key; the factory version captures ANY key and returns a reader for it. The last line shows building and calling in one expression. Pluck-style getters like this feed map: `users.map(makeGetter("name"))`.',
    }),
    ...variants(
      [
        {
          slug: 'make-adder',
          skills: ['closures', 'higher-order-functions'],
          title: 'makeAdder',
          prompt: 'Export `makeAdder(n)` returning a function that adds `n` to its argument.',
          starter: 'export function makeAdder(n) {\n  // your code here\n}\n',
          sol: 'export function makeAdder(n) {\n  return (x) => x + n;\n}',
          tests: [
            { name: 'add 5', code: "assert.equal(typeof mod.makeAdder, 'function', 'export makeAdder'); const add5 = mod.makeAdder(5); assert.equal(add5(10), 15); assert.equal(add5(0), 5);" },
            { name: 'independent adders', code: 'const a1 = mod.makeAdder(1); const a2 = mod.makeAdder(100); assert.equal(a1(1), 2); assert.equal(a2(1), 101);' },
          ],
          hint: 'Return an arrow that uses both its own argument and the captured n.',
          why: 'The returned function mixes captured configuration (`n`) with call-time input (`x`) — the minimal factory. Note that it RETURNS a function; `return x + n` directly would be a type error in spirit: there is no x yet.',
        },
        {
          slug: 'make-greeter',
          skills: ['closures', 'higher-order-functions'],
          title: 'makeGreeter',
          prompt: "Export `makeGreeter(greeting)` returning a function `fn(name)` producing `greeting + ', ' + name + '!'` — e.g. `makeGreeter('Hello')('Ada')` → `'Hello, Ada!'`.",
          starter: 'export function makeGreeter(greeting) {\n  // your code here\n}\n',
          sol: "export function makeGreeter(greeting) {\n  return (name) => greeting + ', ' + name + '!';\n}",
          tests: [
            { name: 'greets', code: "assert.equal(typeof mod.makeGreeter, 'function', 'export makeGreeter'); assert.equal(mod.makeGreeter('Hello')('Ada'), 'Hello, Ada!');" },
            { name: 'different greeting', code: "const yo = mod.makeGreeter('Yo'); assert.equal(yo('Sam'), 'Yo, Sam!');" },
          ],
          hint: 'Capture greeting; the name arrives later.',
          why: 'Configuration (the greeting) is supplied once; data (the name) flows through every call. Splitting arguments by WHEN they are known is the design instinct factories train.',
        },
        {
          slug: 'make-between',
          skills: ['closures', 'higher-order-functions'],
          title: 'Range checker factory',
          prompt: 'Export `makeBetween(min, max)` returning a predicate `fn(n)` that is `true` when `min <= n <= max` (inclusive).',
          starter: 'export function makeBetween(min, max) {\n  // your code here\n}\n',
          sol: 'export function makeBetween(min, max) {\n  return (n) => n >= min && n <= max;\n}',
          tests: [
            { name: 'inside and outside', code: "assert.equal(typeof mod.makeBetween, 'function', 'export makeBetween'); const valid = mod.makeBetween(1, 10); assert.equal(valid(5), true); assert.equal(valid(11), false);" },
            { name: 'bounds inclusive', code: 'const v = mod.makeBetween(1, 10); assert.equal(v(1), true); assert.equal(v(10), true);' },
            { name: "equal bounds and reversed bounds", code: "const one = mod.makeBetween(3, 3); assert.equal(one(3), true); assert.equal(one(2.9), false); const none = mod.makeBetween(5, 1); assert.equal(none(3), false);" },
          ],
          nudge: "The returned predicate compares n with the min and max captured from the outer call.",
          hint: 'Return a boolean expression over the captured bounds.',
          why: 'Factory-built predicates plug straight into filter: `scores.filter(makeBetween(0, 100))`. The bounds are validated/captured once instead of being re-passed on every element.',
        },
        {
          slug: 'make-suffixer',
          skills: ['closures', 'higher-order-functions'],
          title: 'Suffixer',
          prompt: "Export `makeSuffixer(suffix)` returning `fn(s)` that appends the suffix — e.g. `makeSuffixer('.md')('notes')` → `'notes.md'`.",
          starter: 'export function makeSuffixer(suffix) {\n  // your code here\n}\n',
          sol: 'export function makeSuffixer(suffix) {\n  return (s) => s + suffix;\n}',
          tests: [
            { name: 'adds extension', code: "assert.equal(typeof mod.makeSuffixer, 'function', 'export makeSuffixer'); assert.equal(mod.makeSuffixer('.md')('notes'), 'notes.md');" },
            { name: 'empty suffix', code: "assert.equal(mod.makeSuffixer('')('x'), 'x');" },
          ],
          hint: 'One concatenation, suffix captured.',
          why: 'Tiny, yes — but `files.map(makeSuffixer(".bak"))` reads like a sentence, and the factory kept the suffix out of the loop body. Small specialized functions compose better than general ones with extra arguments.',
        },
        {
          slug: 'make-prop-getter',
          skills: ['closures', 'higher-order-functions'],
          title: 'Property getter factory',
          prompt: 'Export `makePropGetter(key)` returning `fn(obj)` → `obj[key]`.',
          starter: 'export function makePropGetter(key) {\n  // your code here\n}\n',
          sol: 'export function makePropGetter(key) {\n  return (obj) => obj[key];\n}',
          tests: [
            { name: 'plucks names via map', code: "assert.equal(typeof mod.makePropGetter, 'function', 'export makePropGetter'); const getName = mod.makePropGetter('name'); assert.deepStrictEqual([{ name: 'a' }, { name: 'b' }].map(getName), ['a', 'b']);" },
            { name: 'missing key → undefined', code: "assert.equal(mod.makePropGetter('nope')({}), undefined);" },
            { name: "falsy values and numeric keys", code: "assert.equal(mod.makePropGetter('n')({ n: 0 }), 0); assert.equal(mod.makePropGetter(1)(['a', 'b']), 'b'); assert.equal(mod.makePropGetter('x')({ x: false }), false);" },
          ],
          nudge: "The returned function reads the captured key from whatever object it receives.",
          hint: 'Bracket access with the captured key.',
          why: 'The factory turns a string into an accessor function — data into behavior. Handed to map it becomes pluck, handed to a sorter it becomes a sort key; one capture, many uses.',
        },
        {
          slug: 'make-comparator',
          skills: ['closures', 'higher-order-functions'],
          title: 'Comparator factory',
          prompt: 'Export `makeComparator(key)` returning a comparator `(a, b) => a[key] - b[key]` suitable for sorting objects ascending by a numeric field.',
          starter: 'export function makeComparator(key) {\n  // your code here\n}\n',
          sol: 'export function makeComparator(key) {\n  return (a, b) => a[key] - b[key];\n}',
          tests: [
            { name: 'sorts by age', code: "assert.equal(typeof mod.makeComparator, 'function', 'export makeComparator'); const people = [{ age: 30 }, { age: 20 }, { age: 25 }]; people.sort(mod.makeComparator('age')); assert.deepStrictEqual(people, [{ age: 20 }, { age: 25 }, { age: 30 }]);" },
            { name: 'sorts by another key', code: "const rows = [{ qty: 2 }, { qty: 1 }]; rows.sort(mod.makeComparator('qty')); assert.deepStrictEqual(rows, [{ qty: 1 }, { qty: 2 }]);" },
            { name: "returns a negative, zero or positive number", code: "const cmp = mod.makeComparator('n'); assert.ok(cmp({ n: 1 }, { n: 5 }) < 0); assert.equal(cmp({ n: 2 }, { n: 2 }), 0); assert.ok(cmp({ n: 9 }, { n: -1 }) > 0); assert.deepStrictEqual([{ n: 10 }, { n: 9 }, { n: 100 }].sort(cmp).map((o) => o.n), [9, 10, 100]);" },
          ],
          nudge: "A sort comparator returns a negative number, zero or a positive number.",
          hint: 'Return a two-argument function; subtract the field values.',
          why: 'This factory manufactures callbacks for ANOTHER higher-order function (sort) — two lessons meeting. `rows.sort(makeComparator("qty"))` is the table-column-sort found in every admin UI.',
        },
        {
          slug: 'make-discount',
          skills: ['closures', 'higher-order-functions'],
          title: 'Discount factory',
          prompt: 'Export `makeDiscount(pct)` (e.g. `10` for 10%) returning `fn(cents)` → the discounted price in cents, rounded with `Math.round`.',
          starter: 'export function makeDiscount(pct) {\n  // your code here\n}\n',
          sol: 'export function makeDiscount(pct) {\n  return (cents) => Math.round(cents * (100 - pct) / 100);\n}',
          tests: [
            { name: '10% off 1000', code: "assert.equal(typeof mod.makeDiscount, 'function', 'export makeDiscount'); assert.equal(mod.makeDiscount(10)(1000), 900);" },
            { name: 'rounds to a cent', code: 'assert.equal(mod.makeDiscount(15)(999), 849);' },
            { name: '0% is identity', code: 'assert.equal(mod.makeDiscount(0)(555), 555);' },
          ],
          nudge: "Capture pct; the returned function computes the price after the discount.",
          hint: 'Multiply by (100 - pct) / 100 and round.',
          why: 'The discount percentage is configuration decided at campaign setup; prices flow through at request time. Rounding inside the configured function keeps the money-in-integer-cents discipline in one place.',
        },
        {
          slug: 'make-repeater',
          skills: ['closures', 'higher-order-functions'],
          title: 'Repeater factory',
          prompt: "Export `makeRepeater(sep)` returning `fn(s, n)` that joins `n` copies of `s` with the separator — e.g. `makeRepeater('-')('ab', 3)` → `'ab-ab-ab'`.",
          starter: 'export function makeRepeater(sep) {\n  // your code here\n}\n',
          sol: 'export function makeRepeater(sep) {\n  return (s, n) => Array(n).fill(s).join(sep);\n}',
          tests: [
            { name: 'repeats with dashes', code: "assert.equal(typeof mod.makeRepeater, 'function', 'export makeRepeater'); assert.equal(mod.makeRepeater('-')('ab', 3), 'ab-ab-ab');" },
            { name: 'n = 1 has no separator', code: "assert.equal(mod.makeRepeater(',')('x', 1), 'x');" },
            { name: "zero copies and an empty separator", code: "assert.equal(mod.makeRepeater(', ')('x', 0), ''); assert.equal(mod.makeRepeater('')('ab', 2), 'abab');" },
          ],
          nudge: "Capture sep; the returned function puts n copies of s together with sep between them.",
          hint: 'Array(n).fill(s).join(sep) builds it in one chain.',
          why: '`fill` makes n copies and `join` interleaves the captured separator — join with one element inserts nothing, which handles n = 1 for free. The factory fixes formatting style; callers fix content.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'partial-one',
          skills: ['closures', 'higher-order-functions'],
          title: 'Partial: fix the first argument',
          prompt: 'Export `partialOne(fn, a)` returning a function `(b) => fn(a, b)`.',
          starter: 'export function partialOne(fn, a) {\n  // your code here\n}\n',
          sol: 'export function partialOne(fn, a) {\n  return (b) => fn(a, b);\n}',
          tests: [
            { name: 'preset addend', code: "assert.equal(typeof mod.partialOne, 'function', 'export partialOne'); const add10 = mod.partialOne((x, y) => x + y, 10); assert.equal(add10(5), 15);" },
            { name: 'preset string', code: "const tag = mod.partialOne((t, s) => '[' + t + '] ' + s, 'INFO'); assert.equal(tag('saved'), '[INFO] saved');" },
            { name: "the preset argument comes first", code: "const div = mod.partialOne((a, b) => a / b, 12); assert.equal(div(4), 3); const pair = mod.partialOne((a, b) => [a, b], 'x'); assert.deepStrictEqual(pair('y'), ['x', 'y']);" },
          ],
          nudge: "Remember fn and a now; the returned function supplies b later.",
          hint: 'Capture fn and a; wait for b.',
          why: 'The closure stores both the function AND its first argument, replaying them when the second arrives. Fixing the first argument of a logger, a fetcher, or a formatter is the most common partial application in real code.',
        },
        {
          slug: 'partial-args',
          skills: ['closures', 'higher-order-functions'],
          title: 'Partial: fix any number of arguments',
          prompt: 'Export `partialArgs(fn, ...preset)` returning a function that calls `fn` with the preset arguments followed by any new ones: `fn(...preset, ...rest)`.',
          starter: 'export function partialArgs(fn, ...preset) {\n  // your code here\n}\n',
          sol: 'export function partialArgs(fn, ...preset) {\n  return (...rest) => fn(...preset, ...rest);\n}',
          tests: [
            { name: 'two preset, one later', code: "assert.equal(typeof mod.partialArgs, 'function', 'export partialArgs'); const f = mod.partialArgs((a, b, c) => a + b + c, 1, 2); assert.equal(f(3), 6);" },
            { name: 'no preset works too', code: 'const g = mod.partialArgs((a, b) => a * b); assert.equal(g(3, 4), 12);' },
            { name: "calls do not leak arguments into each other", code: "const f = mod.partialArgs((...xs) => xs, 1, 2); assert.deepStrictEqual(f(3, 4), [1, 2, 3, 4]); assert.deepStrictEqual(f(), [1, 2]); assert.deepStrictEqual(f(5), [1, 2, 5]);" },
          ],
          nudge: "The preset arguments go first, then whatever the new call passes.",
          hint: 'Rest-collect both argument batches; spread them back in order.',
          why: 'Rest parameters gather each batch into an array and spread stitches them together at call time — preset first, rest second. This generalizes partialOne to any arity, which is how bind(null, ...) behaves.',
        },
        {
          slug: 'make-tax',
          skills: ['closures', 'higher-order-functions'],
          title: 'Tax calculator factory',
          prompt: 'Export `makeTax(rate)` (e.g. `0.08`) returning `fn(cents)` → `cents + Math.round(cents * rate)` — the total including tax.',
          starter: 'export function makeTax(rate) {\n  // your code here\n}\n',
          sol: 'export function makeTax(rate) {\n  return (cents) => cents + Math.round(cents * rate);\n}',
          tests: [
            { name: '8% on 1000', code: "assert.equal(typeof mod.makeTax, 'function', 'export makeTax'); assert.equal(mod.makeTax(0.08)(1000), 1080);" },
            { name: 'rounds the tax', code: 'assert.equal(mod.makeTax(0.05)(333), 350);' },
            { name: "a zero rate and a half cent of tax", code: "assert.equal(mod.makeTax(0)(999), 999); assert.equal(mod.makeTax(0.05)(10), 11); assert.equal(mod.makeTax(0.1)(0), 0);" },
          ],
          nudge: "Only the tax part is rounded; then add it to the original cents.",
          hint: 'Capture the rate; round only the tax portion.',
          why: 'The jurisdiction’s rate is configuration; the price is data. One configured function per region beats threading the rate through every call site — and the rounding rule lives in exactly one place.',
        },
        {
          slug: 'make-clamp',
          skills: ['closures', 'higher-order-functions'],
          title: 'Clamp factory',
          prompt: 'Export `makeClamp(min, max)` returning `fn(n)` that clamps `n` into `[min, max]`.',
          starter: 'export function makeClamp(min, max) {\n  // your code here\n}\n',
          sol: 'export function makeClamp(min, max) {\n  return (n) => Math.min(max, Math.max(min, n));\n}',
          tests: [
            { name: 'clamps both ways', code: "assert.equal(typeof mod.makeClamp, 'function', 'export makeClamp'); const c = mod.makeClamp(0, 10); assert.equal(c(-5), 0); assert.equal(c(15), 10); assert.equal(c(7), 7);" },
            { name: 'different range', code: 'assert.equal(mod.makeClamp(1, 5)(99), 5);' },
            { name: "values on the bounds stay", code: "const c = mod.makeClamp(-1, 1); assert.deepStrictEqual([c(-1), c(1), c(0), c(-5), c(5)], [-1, 1, 0, -1, 1]);" },
          ],
          nudge: "Values below min become min, values above max become max.",
          hint: 'max raises the floor, min caps the ceiling — same as the fundamentals clamp, with captured bounds.',
          why: 'Compared to a three-argument clamp, the factory version pairs naturally with map (`values.map(makeClamp(0, 100))`) and guarantees every call uses the same bounds — they were fixed once, at creation.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'make-cycler',
      skills: ['closures', 'higher-order-functions'],
      title: 'Cycler factory',
      prompt:
        "Export `makeCycler(items)` (non-empty array) returning a function that yields the items one at a time in order, wrapping back to the start forever: for `['a', 'b']` the calls return 'a', 'b', 'a', 'b', ...",
      difficulty: 2,
      starter: 'export function makeCycler(items) {\n  // your code here\n}\n',
      solution: code`
        export function makeCycler(items) {
          let i = 0;
          return () => {
            const item = items[i % items.length];
            i += 1;
            return item;
          };
        }
      `,
      tests: [
        { name: 'cycles and wraps', code: "assert.equal(typeof mod.makeCycler, 'function', 'export makeCycler'); const next = mod.makeCycler(['a', 'b', 'c']); assert.equal(next(), 'a'); assert.equal(next(), 'b'); assert.equal(next(), 'c'); assert.equal(next(), 'a');" },
        { name: 'single item repeats', code: "const next = mod.makeCycler(['x']); assert.equal(next(), 'x'); assert.equal(next(), 'x');" },
        { name: "cyclers are independent and leave the array alone", code: "const items = ['a', 'b', 'c']; const x = mod.makeCycler(items); const y = mod.makeCycler(items); assert.deepStrictEqual([x(), x(), y(), x(), x()], ['a', 'b', 'a', 'c', 'a']); assert.deepStrictEqual(items, ['a', 'b', 'c']);" },
      ],
      hints: [
        'Capture a position counter alongside the items.',
        'The remainder operator (i % length) wraps the index around.',
      ],
      explanation:
        'The factory captures both the configuration (the items) and advancing state (the index) — closures and factories are really one mechanism. The modulo wrap turns an ever-growing counter into a repeating position; round-robin load balancers and zebra-striped table rows use this exact function.',
    }),
    codeEx({
      slug: 'make-formatter',
      skills: ['closures', 'higher-order-functions'],
      reviewOf: 'functions-deep/higher-order/function-factories/make-url-builder',
      title: 'Configured formatter',
      prompt: code`
        Export \`makeFormatter(options)\` where options is \`{ trim, upper, prefix }\` (trim/upper booleans, prefix a string or absent).
        Return \`fn(s)\` that applies, in this order: trim (if options.trim), upper-case (if options.upper), then prepends prefix (if provided).
      `,
      difficulty: 2,
      starter: 'export function makeFormatter(options) {\n  // your code here\n}\n',
      solution: code`
        export function makeFormatter(options) {
          return (s) => {
            let out = s;
            if (options.trim) out = out.trim();
            if (options.upper) out = out.toUpperCase();
            if (options.prefix) out = options.prefix + out;
            return out;
          };
        }
      `,
      tests: [
        { name: 'all options on', code: "assert.equal(typeof mod.makeFormatter, 'function', 'export makeFormatter'); const f = mod.makeFormatter({ trim: true, upper: true, prefix: '>> ' }); assert.equal(f('  hi  '), '>> HI');" },
        { name: 'only trim', code: "assert.equal(mod.makeFormatter({ trim: true, upper: false })('  ok  '), 'ok');" },
        { name: 'no options = identity', code: "assert.equal(mod.makeFormatter({})('Same'), 'Same');" },
      ],
      hints: [
        'Build the result step by step in a local variable, gated by each option.',
        'Order matters: trim before prefix, or the prefix gets trimmed away? No — prefix is added last, so trim first is safe.',
      ],
      explanation:
        'The options object is read once per CALL here, but captured once at creation — the closure holds the whole configuration. An options-bag factory like this is the standard shape for loggers, serializers, and formatters in every library you will use.',
    }),
    codeEx({
      slug: 'make-validator',
      skills: ['closures', 'crud-validation'],
      title: 'Validator factory',
      prompt: code`
        Export \`makeValidator(rules)\` where rules is \`{ required, minLength, maxLength }\` (any may be absent).
        Return \`fn(s)\` → an array of error strings, in this fixed order:
        - \`'required'\` if rules.required is true and \`s\` is an empty string
        - \`'too short'\` if rules.minLength is set and \`s.length < rules.minLength\`
        - \`'too long'\` if rules.maxLength is set and \`s.length > rules.maxLength\`
        Valid input → \`[]\`.
      `,
      difficulty: 2,
      starter: 'export function makeValidator(rules) {\n  // your code here\n}\n',
      solution: code`
        export function makeValidator(rules) {
          return (s) => {
            const errors = [];
            if (rules.required && s === '') errors.push('required');
            if (rules.minLength !== undefined && s.length < rules.minLength) errors.push('too short');
            if (rules.maxLength !== undefined && s.length > rules.maxLength) errors.push('too long');
            return errors;
          };
        }
      `,
      tests: [
        { name: 'valid input', code: "assert.equal(typeof mod.makeValidator, 'function', 'export makeValidator'); const v = mod.makeValidator({ required: true, minLength: 2, maxLength: 5 }); assert.deepStrictEqual(v('abc'), []);" },
        { name: 'required + too short stack', code: "const v = mod.makeValidator({ required: true, minLength: 2 }); assert.deepStrictEqual(v(''), ['required', 'too short']);" },
        { name: 'too long', code: "const v = mod.makeValidator({ maxLength: 3 }); assert.deepStrictEqual(v('abcdef'), ['too long']);" },
        { name: 'no rules → always valid', code: "assert.deepStrictEqual(mod.makeValidator({})(''), []);" },
      ],
      hints: [
        'Collect errors into an array; each rule is an independent if.',
        'Check rule presence with !== undefined — a minLength of 0 should still count as configured.',
      ],
      explanation:
        'The rules object becomes a reusable validation function — define once per form field, run on every keystroke. Collecting ALL errors (rather than returning on the first) is what lets a UI show every problem at once, and the fixed order makes output testable.',
    }),
    codeEx({
      slug: 'make-url-builder',
      skills: ['closures', 'data-transformation'],
      title: 'Challenge: URL builder factory',
      prompt: code`
        Export \`makeUrlBuilder(base)\` returning \`fn(path, params)\`:
        - result starts with \`base + path\`
        - if \`params\` is a non-empty object, append \`'?'\` then \`key=value\` pairs joined by \`'&'\`, with keys in **alphabetical order**
        - \`params\` may be omitted entirely
        Example: \`makeUrlBuilder('https://api.test')('/users', { page: 2, q: 'ada' })\` → \`'https://api.test/users?page=2&q=ada'\`.
      `,
      difficulty: 3,
      starter: 'export function makeUrlBuilder(base) {\n  // your code here\n}\n',
      solution: code`
        export function makeUrlBuilder(base) {
          return (path, params = {}) => {
            const keys = Object.keys(params).sort();
            if (keys.length === 0) return base + path;
            const query = keys.map((k) => k + '=' + params[k]).join('&');
            return base + path + '?' + query;
          };
        }
      `,
      tests: [
        { name: 'path with params', code: "assert.equal(typeof mod.makeUrlBuilder, 'function', 'export makeUrlBuilder'); const api = mod.makeUrlBuilder('https://api.test'); assert.equal(api('/users', { page: 2, q: 'ada' }), 'https://api.test/users?page=2&q=ada');" },
        { name: 'keys sorted alphabetically', code: "const api = mod.makeUrlBuilder('https://api.test'); assert.equal(api('/x', { z: 1, a: 2 }), 'https://api.test/x?a=2&z=1');" },
        { name: 'no params', code: "const api = mod.makeUrlBuilder('https://api.test'); assert.equal(api('/health'), 'https://api.test/health');" },
        { name: 'different base', code: "assert.equal(mod.makeUrlBuilder('http://local')('/a', { b: 1 }), 'http://local/a?b=1');" },
      ],
      hints: [
        'Default params to {} so the one-argument call works.',
        'Object.keys(params).sort() gives deterministic order; map to key=value, join with &.',
      ],
      explanation:
        'The base URL is environment configuration (dev vs prod), fixed once; paths and params vary per request — a factory split you will see in every API client. Sorting the keys makes output deterministic, which matters for tests and for cache keys. The `params = {}` default collapses the two call shapes into one code path.',
    }),
  ]
);

export default module_('higher-order', 'Higher-Order Functions', [
  warmupBridge,
  functionsAsValuesLesson,
  callbacksLesson,
  closuresLesson,
  factoriesLesson,
]);
