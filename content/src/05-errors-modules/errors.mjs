import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import warmupLesson from './warmup.mjs';
import testWritingDrills from './test-writing.mjs';

// Local helper: codeEx where some cases return values and some must throw.
// good: [{ args, expect }], bad: [{ args, msg }] (msg = plain-word regex fragment)
function throwEx(p) {
  const tests = [
    {
      name: `${p.fn} is exported`,
      code: `assert.equal(typeof mod.${p.fn}, 'function', 'export a function named ${p.fn}');`,
    },
    ...(p.good ?? []).map((c) => ({
      name: `${p.fn}(${c.args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(c.expect)}`,
      code: `const got = mod.${p.fn}(...${JSON.stringify(c.args)}); assert.deepStrictEqual(got, ${JSON.stringify(c.expect)});`,
    })),
    ...(p.bad ?? []).map((c) => ({
      name: `${p.fn}(${c.args.map((a) => JSON.stringify(a)).join(', ')}) throws /${c.msg}/`,
      code: `assert.throws(() => mod.${p.fn}(...${JSON.stringify(c.args)}), /${c.msg}/);`,
    })),
  ];
  return codeEx({
    slug: p.slug,
    skills: p.skills,
    reviewOf: p.reviewOf,
    title: p.title ?? p.fn,
    prompt: p.prompt,
    difficulty: p.difficulty ?? 2,
    starter: p.starter ?? `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
    solution: p.sol,
    tests,
    hints: p.hints,
    explanation: p.why,
  });
}

// ---------- Lesson: throwing-and-catching ----------

const throwingLesson = lesson(
  'throwing-and-catching',
  'throw, try/catch, finally',
  `
## Failing loudly

When a function cannot do its job, the worst thing it can do is limp along and return garbage. \`throw\` stops the function **immediately** and unwinds the call stack until something catches:

\`\`\`js
function divide(a, b) {
  if (b === 0) throw new Error('division by zero');
  return a / b;
}

try {
  const r = divide(10, 0);
  console.log('never reached');   // skipped — throw jumped out
} catch (err) {
  console.log(err.message);        // 'division by zero'
} finally {
  console.log('always runs');      // success OR failure
}
\`\`\`

Line by line: the guard clause throws before any math happens. Inside \`try\`, the moment \`divide\` throws, the rest of the \`try\` block is abandoned and control jumps to \`catch\`, whose parameter \`err\` is the thrown value. \`err.message\` is the string you passed to \`new Error(...)\`. The \`finally\` block runs no matter what — after a normal finish, after a catch, even after a \`return\`.

Always throw \`Error\` objects (or subclasses), never bare strings: an \`Error\` carries a stack trace and a \`.message\`, and tooling expects it.

### Common mistakes

- \`throw 'oops'\` — a string has no stack trace; use \`throw new Error('oops')\`.
- Putting cleanup after the \`try/catch\` instead of in \`finally\` — it gets skipped when the catch rethrows.
- Catching an error and silently ignoring it. If you can't handle it, let it propagate.
`,
  [
    quiz({
      slug: 'quiz-throw-control-flow',
      skills: ['error-handling'],
      prompt: 'What happens to a function the moment it executes a `throw` statement?',
      options: [
        'It finishes the current block, then exits',
        'It stops immediately; control unwinds up the call stack until a `catch` (or the program crashes)',
        'It returns `undefined` and logs a warning',
        'It pauses the function until some caller attaches a `.catch()` handler, then resumes from the same line',
      ],
      answer: 1,
      explanation:
        'A `throw` is an immediate exit: no further statements in the function run, and every caller in the stack is abandoned in turn until a `try/catch` intercepts the error. If nothing catches it, the process reports an uncaught exception.',
    }),
    quiz({
      slug: 'quiz-finally-always',
      prompt: 'When does a `finally` block run?',
      options: [
        'Only when the `try` block throws',
        'Only when the `try` block succeeds',
        'Always — after success, after a caught or uncaught throw, even after a `return` inside `try`',
        'Only if there is no `catch` block, because a catch block replaces finally whenever an error occurs',
      ],
      answer: 2,
      explanation:
        '`finally` is the "no matter what" block: normal completion, a throw (caught or not), and even an early `return` inside `try` all pass through it. That makes it the right home for cleanup like closing connections or resetting state.',
    }),
    quiz({
      slug: 'quiz-throw-error-object',
      prompt: 'Why is `throw new Error("bad input")` preferred over `throw "bad input"`?',
      options: [
        'Strings cannot be thrown in strict mode, so ES modules reject `throw \'bad\'` with a SyntaxError',
        '`Error` objects carry a stack trace and a `.message`, and `instanceof Error` checks work',
        'Throwing strings is slower',
        'There is no difference',
      ],
      answer: 1,
      explanation:
        'JavaScript lets you throw any value, but only `Error` (and subclasses) capture a stack trace at construction time and expose a standard `.message`. Handlers that check `err instanceof Error` or read `err.message` break when someone throws a bare string.',
    }),
    quiz({
      slug: 'quiz-uncaught',
      prompt: 'An error is thrown and nothing in the entire call stack catches it. What happens in a Node.js program?',
      options: [
        'The error is silently discarded',
        'The current function returns `undefined` and execution continues on the next line',
        'The process reports an uncaught exception and exits with a non-zero code',
        'Node automatically retries the failing function',
      ],
      answer: 2,
      explanation:
        'With no catch anywhere, the error reaches the runtime, which prints the message and stack trace and terminates the process with a failing exit code. For a server that is a crash — which is why frameworks install one top-level handler that catches, logs, and returns a 500 instead.',
    }),
    quiz({
      slug: 'quiz-error-message',
      prompt: 'What does `new Error("boom").message` evaluate to?',
      options: ["`'Error: boom'`", "`'boom'`", '`undefined`', 'It throws'],
      answer: 1,
      explanation:
        "The string you pass to the `Error` constructor becomes the `.message` property, exactly as given. The `'Error: boom'` form is what `.toString()` and console output produce — the `name` plus the message — but `.message` alone is just `'boom'`.",
    }),
    outputEx({
      slug: 'output-try-catch-order',
      skills: ['error-handling'],
      code: code`
        function risky() {
          throw new Error('kaboom');
        }
        try {
          console.log('before');
          risky();
          console.log('after');
        } catch (err) {
          console.log('caught: ' + err.message);
        } finally {
          console.log('cleanup');
        }
        console.log('done');
      `,
      explanation:
        "'before' prints, then `risky()` throws, so 'after' is skipped. Control jumps to `catch`, printing the message, then `finally` runs, and because the error was handled, execution continues normally to 'done'.",
    }),
    outputEx({
      slug: 'output-throw-skips-rest',
      skills: ['error-handling'],
      difficulty: 2,
      code: code`
        function parsePositive(s) {
          const n = Number(s);
          if (Number.isNaN(n)) throw new Error('not a number');
          if (n <= 0) throw new Error('not positive');
          return n;
        }
        for (const input of ['5', 'abc', '-2']) {
          try {
            console.log('ok: ' + parsePositive(input));
          } catch (err) {
            console.log('err: ' + err.message);
          }
        }
      `,
      hints: ['Each loop iteration gets its own try/catch, so one failure does not stop the loop.'],
      explanation:
        "The try/catch lives *inside* the loop, so each input is independent: '5' parses fine, 'abc' fails the NaN guard, '-2' passes the NaN guard but fails the positivity guard. Putting the try/catch around the whole loop instead would have stopped at 'abc'.",
    }),
    outputEx({
      slug: 'output-finally-with-catch',
      skills: ['error-handling'],
      difficulty: 2,
      code: code`
        function attempt(shouldThrow) {
          try {
            if (shouldThrow) throw new Error('nope');
            console.log('try ran');
            return 'from try';
          } catch (err) {
            console.log('catch ran');
            return 'from catch';
          } finally {
            console.log('finally ran');
          }
        }
        console.log(attempt(false));
        console.log(attempt(true));
      `,
      hints: ['finally runs after the return value is decided but before the caller receives it.'],
      explanation:
        "First call: try succeeds, so 'try ran' then 'finally ran' print, then the returned 'from try'. Second call: the throw sends control to catch ('catch ran'), finally still runs, then 'from catch' is returned. `finally` executes even when `try` or `catch` contains a `return`.",
    }),
    ...variants(
      [
        {
          slug: 'throw-divide',
          skills: ['error-handling'],
          title: 'Guarded division',
          fn: 'divide',
          prompt: "Export `divide(a, b)` that returns `a / b`, but throws `new Error('division by zero')` when `b` is `0`.",
          good: [{ args: [10, 2], expect: 5 }, { args: [-9, 3], expect: -3 }],
          bad: [{ args: [1, 0], msg: 'division by zero' }],
          sol: "export function divide(a, b) {\n  if (b === 0) throw new Error('division by zero');\n  return a / b;\n}",
          hints: ["Detect the bad input before doing any work, and throw an Error with exactly the given message.", 'Guard clause first: check `b === 0` and throw before dividing.'],
          why: 'Without the guard, `10 / 0` silently returns `Infinity` and the bug travels downstream. Throwing at the point of failure — with a message naming the problem — is failing loudly and early.',
        },
        {
          slug: 'throw-last-item',
          title: 'Last element or throw',
          fn: 'lastItem',
          prompt: "Export `lastItem(arr)` returning the last element of the array. If the array is empty, throw `new Error('empty array')`. Do not mutate the array.",
          good: [{ args: [[1, 2, 3]], expect: 3 }, { args: [['only']], expect: 'only' }],
          bad: [{ args: [[]], msg: 'empty array' }],
          sol: "export function lastItem(arr) {\n  if (arr.length === 0) throw new Error('empty array');\n  return arr[arr.length - 1];\n}",
          hints: ['Check `arr.length === 0` first.', 'Index the last element with `arr.length - 1` (or `arr.at(-1)`) — `pop()` would mutate.'],
          why: 'Indexing an empty array returns `undefined`, which looks like a valid element and hides the bug. Throwing makes the misuse impossible to miss. `arr[arr.length - 1]` reads without mutating, unlike `pop()`.',
        },
        {
          slug: 'throw-require-positive',
          skills: ['error-handling', 'crud-validation'],
          title: 'Require a positive number',
          fn: 'requirePositive',
          prompt: "Export `requirePositive(n)` that returns `n` unchanged when `n > 0`, and throws `new Error('must be positive')` otherwise (zero counts as not positive).",
          good: [{ args: [5], expect: 5 }, { args: [0.5], expect: 0.5 }],
          bad: [{ args: [0], msg: 'must be positive' }, { args: [-3], msg: 'must be positive' }],
          sol: "export function requirePositive(n) {\n  if (n <= 0) throw new Error('must be positive');\n  return n;\n}",
          hints: ["Zero is not positive, so make sure the check rejects it too.", '`n <= 0` covers both zero and negatives.'],
          why: "A `require*` function is the validate-and-return pattern: callers write `const qty = requirePositive(input)` and can trust `qty` afterwards. The function either hands back a known-good value or refuses loudly — there's no third outcome.",
        },
        {
          slug: 'throw-parse-age',
          skills: ['error-handling', 'crud-validation'],
          title: 'Parse an age or throw',
          fn: 'parseAge',
          prompt: "Export `parseAge(s)` that parses the string with `Number.parseInt(s, 10)` and returns the number. Throw `new Error('invalid age')` when the result is `NaN` or negative.",
          good: [{ args: ['42'], expect: 42 }, { args: ['0'], expect: 0 }],
          bad: [{ args: ['abc'], msg: 'invalid age' }, { args: ['-5'], msg: 'invalid age' }],
          sol: code`
            export function parseAge(s) {
              const n = Number.parseInt(s, 10);
              if (Number.isNaN(n) || n < 0) throw new Error('invalid age');
              return n;
            }
          `,
          hints: ['Parse first, then validate the result.', 'Remember `Number.isNaN` — `n === NaN` is always false.'],
          why: 'Parse-then-validate is the standard shape for untrusted input: do the conversion, then reject every unacceptable result in one guard. `Number.isNaN` must be used because `NaN` never equals anything, including itself.',
        },
        {
          slug: 'throw-first-word',
          title: 'First word or throw',
          fn: 'firstWord',
          prompt: "Export `firstWord(s)` returning the first space-separated word of `s` after trimming. If the trimmed string is empty, throw `new Error('empty string')`.",
          good: [{ args: ['hello world'], expect: 'hello' }, { args: ['  padded  '], expect: 'padded' }, { args: ['single'], expect: 'single' }],
          bad: [{ args: [''], msg: 'empty string' }, { args: ['   '], msg: 'empty string' }],
          sol: code`
            export function firstWord(s) {
              const trimmed = s.trim();
              if (trimmed === '') throw new Error('empty string');
              return trimmed.split(' ')[0];
            }
          `,
          hints: ['Trim before checking emptiness — a string of spaces should also throw.', 'Split the trimmed string on a space and take index 0.'],
          why: "Trimming first means whitespace-only input hits the same guard as the empty string — one failure mode, one error. Splitting after the guard is safe because we know there's at least one non-space character.",
        },
        {
          slug: 'throw-get-index',
          skills: ['error-handling'],
          title: 'Bounds-checked access',
          fn: 'getAt',
          prompt: "Export `getAt(arr, i)` returning `arr[i]`, but throw `new Error('index out of range')` when `i` is negative or `>= arr.length`.",
          good: [{ args: [[10, 20, 30], 1], expect: 20 }, { args: [['a'], 0], expect: 'a' }],
          bad: [{ args: [[1, 2], 2], msg: 'index out of range' }, { args: [[1, 2], -1], msg: 'index out of range' }],
          sol: "export function getAt(arr, i) {\n  if (i < 0 || i >= arr.length) throw new Error('index out of range');\n  return arr[i];\n}",
          hints: ["Valid indexes run from 0 to length - 1; anything outside that range throws.", 'Two bad cases: below zero, or at/after `arr.length`.'],
          why: 'Plain `arr[5]` on a 2-element array quietly gives `undefined`; in a language like Java it would throw. This wrapper restores the loud behavior: an out-of-range read is a bug at the call site, and the throw points straight at it.',
        },
        {
          slug: 'throw-withdraw',
          skills: ['error-handling', 'crud-validation'],
          title: 'Withdraw with a guard',
          fn: 'withdraw',
          prompt: "Export `withdraw(balance, amount)` returning the new balance (`balance - amount`). Throw `new Error('amount must be positive')` if `amount <= 0`, and `new Error('insufficient funds')` if `amount > balance`.",
          good: [{ args: [100, 30], expect: 70 }, { args: [50, 50], expect: 0 }],
          bad: [{ args: [100, 0], msg: 'amount must be positive' }, { args: [10, 20], msg: 'insufficient funds' }],
          sol: code`
            export function withdraw(balance, amount) {
              if (amount <= 0) throw new Error('amount must be positive');
              if (amount > balance) throw new Error('insufficient funds');
              return balance - amount;
            }
          `,
          hints: ["There are two different failures with two messages, and the order you check them in matters.", 'Two guards, two distinct messages — check the amount itself before comparing to the balance.'],
          why: 'Distinct messages for distinct failures is the point: "insufficient funds" and "amount must be positive" need different fixes by the caller. Ordering the guards from cheapest/most-basic to most-specific keeps validation readable.',
        },
        {
          slug: 'throw-sqrt',
          title: 'Square root with a guard',
          fn: 'sqrtOrThrow',
          prompt: "Export `sqrtOrThrow(n)` returning `Math.sqrt(n)`, but throw `new Error('negative number')` when `n < 0` (plain `Math.sqrt(-1)` would silently return `NaN`).",
          good: [{ args: [9], expect: 3 }, { args: [0], expect: 0 }],
          bad: [{ args: [-4], msg: 'negative number' }],
          sol: "export function sqrtOrThrow(n) {\n  if (n < 0) throw new Error('negative number');\n  return Math.sqrt(n);\n}",
          hints: ["Math.sqrt of a negative number returns NaN instead of failing, so check before calling it.", 'Guard the negative case before calling Math.sqrt.'],
          why: '`Math.sqrt(-1)` returns `NaN`, and NaN infects every calculation it touches while pointing at none of them. Converting the silent NaN into an immediate throw turns an untraceable data bug into a stack trace at the exact call site.',
        },
        {
          slug: 'throw-percent',
          title: 'Percentage with a zero guard',
          fn: 'percentOf',
          prompt: "Export `percentOf(part, whole)` returning the percentage `(part / whole) * 100` rounded with `Math.round`. Throw `new Error('whole must not be zero')` when `whole` is `0`.",
          good: [{ args: [50, 200], expect: 25 }, { args: [1, 3], expect: 33 }],
          bad: [{ args: [5, 0], msg: 'whole must not be zero' }],
          sol: "export function percentOf(part, whole) {\n  if (whole === 0) throw new Error('whole must not be zero');\n  return Math.round((part / whole) * 100);\n}",
          hints: ["Check for the zero divisor first, then compute and round.", 'Guard first, then divide, multiply by 100, and Math.round.'],
          why: 'Dividing by zero yields `Infinity` (or `NaN` for 0/0), which then renders as "Infinity%" somewhere in a UI weeks later. The guard converts an impossible question — "what percent of nothing?" — into an immediate, descriptive failure.',
        },
      ],
      (p) => throwEx(p)
    ),
    fnEx({
      slug: 'safe-json-parse',
      skills: ['error-handling'],
      title: 'Catch a real thrower',
      prompt:
        "`JSON.parse` throws on malformed input. Export `safeJsonParse(s)` that returns the parsed value, or `null` if parsing throws. Use try/catch.",
      fn: 'safeJsonParse',
      cases: [
        { args: ['{"a":1}'], expect: { a: 1 } },
        { args: ['[1,2,3]'], expect: [1, 2, 3] },
        { args: ['{oops'], expect: null },
        { args: ['"hi"'], expect: 'hi' },
      ],
      starter: 'export function safeJsonParse(s) {\n  // your code here\n}\n',
      solution: code`
        export function safeJsonParse(s) {
          try {
            return JSON.parse(s);
          } catch {
            return null;
          }
        }
      `,
      hints: ['Return the parse result from inside `try`; return the fallback from `catch`.', 'You can omit the catch parameter entirely: `catch { ... }`.'],
      explanation:
        'This is the boundary pattern: a throwing API is wrapped once, converting the exception into a sentinel value (`null`) the rest of the code can branch on. Note `catch` without a binding is legal when you don’t need the error object.',
    }),
    fnEx({
      slug: 'parse-with-fallback',
      skills: ['error-handling'],
      title: 'Parse with a fallback value',
      prompt:
        'Export `parseOr(s, fallback)` that returns `JSON.parse(s)` when it succeeds and `fallback` when parsing throws. Unlike `safeJsonParse`, the caller chooses the fallback.',
      fn: 'parseOr',
      cases: [
        { args: ['[1]', []], expect: [1] },
        { args: ['nope', []], expect: [] },
        { args: ['broken {', { theme: 'dark' }], expect: { theme: 'dark' } },
        { args: ['0', 99], expect: 0 },
      ],
      starter: 'export function parseOr(s, fallback) {\n  // your code here\n}\n',
      solution: code`
        export function parseOr(s, fallback) {
          try {
            return JSON.parse(s);
          } catch {
            return fallback;
          }
        }
      `,
      hints: ["JSON.parse throws on bad input; catch the error and return the caller's fallback instead.", 'Same shape as safeJsonParse, but return the second parameter from catch.'],
      explanation:
        "Parameterizing the fallback makes the wrapper reusable: parsing stored settings falls back to defaults, parsing a list falls back to `[]`. The last test case matters: `'0'` parses to `0`, a falsy-but-valid value — which is why the catch-based version beats `JSON.parse(s) || fallback`.",
    }),
    codeEx({
      slug: 'call-safely',
      skills: ['error-handling', 'higher-order-functions'],
      title: 'Wrap any function call',
      prompt:
        "Export `callSafely(fn)` that calls `fn()` and returns `{ ok: true, value }` with its return value, or `{ ok: false, message }` with the error's `.message` if it throws.",
      starter: 'export function callSafely(fn) {\n  // your code here\n}\n',
      solution: code`
        export function callSafely(fn) {
          try {
            return { ok: true, value: fn() };
          } catch (err) {
            return { ok: false, message: err.message };
          }
        }
      `,
      tests: [
        { name: 'exports callSafely', code: "assert.equal(typeof mod.callSafely, 'function', 'export a function named callSafely');" },
        { name: 'success case', code: "assert.deepStrictEqual(mod.callSafely(() => 42), { ok: true, value: 42 });" },
        { name: 'failure case captures message', code: "assert.deepStrictEqual(mod.callSafely(() => { throw new Error('boom'); }), { ok: false, message: 'boom' });" },
        { name: 'does not call fn twice', code: "let calls = 0; mod.callSafely(() => { calls++; return 1; }); assert.equal(calls, 1);" },
      ],
      hints: [
        'Call `fn()` inside `try` and wrap the result in `{ ok: true, value }`.',
        'In `catch (err)`, read `err.message` into the failure object.',
      ],
      explanation:
        'This converts the exception channel into a plain data channel: callers get one object shape either way and can branch on `.ok` instead of writing their own try/catch. The counting test confirms you call `fn` exactly once — calling it again in `catch` would re-run side effects.',
    }),
    codeEx({
      slug: 'first-success',
      reviewOf: 'errors-modules/errors/throwing-and-catching/retry-challenge',
      skills: ['error-handling', 'higher-order-functions'],
      title: 'Try each until one works',
      prompt:
        "Export `firstSuccess(fns)` that calls each zero-argument function in order and returns the first return value that doesn't throw. If every function throws, throw `new Error('all failed')`.",
      starter: 'export function firstSuccess(fns) {\n  // your code here\n}\n',
      solution: code`
        export function firstSuccess(fns) {
          for (const fn of fns) {
            try {
              return fn();
            } catch {
              // try the next one
            }
          }
          throw new Error('all failed');
        }
      `,
      tests: [
        { name: 'exports firstSuccess', code: "assert.equal(typeof mod.firstSuccess, 'function', 'export a function named firstSuccess');" },
        { name: 'first succeeds', code: "assert.equal(mod.firstSuccess([() => 'a', () => { throw new Error('x'); }]), 'a');" },
        { name: 'skips throwers', code: "assert.equal(mod.firstSuccess([() => { throw new Error('x'); }, () => { throw new Error('y'); }, () => 3]), 3);" },
        { name: 'all throw → throws all failed', code: "assert.throws(() => mod.firstSuccess([() => { throw new Error('x'); }]), /all failed/);" },
        { name: 'stops at first success', code: "let called = 0; mod.firstSuccess([() => 1, () => { called++; return 2; }]); assert.equal(called, 0);" },
      ],
      hints: [
        'Loop over the functions; `return fn()` inside a try.',
        'An empty catch body is fine here — failure just means "try the next one".',
        'If the loop finishes without returning, every candidate failed: throw.',
      ],
      explanation:
        'A `return` inside `try` exits the whole function on the first success, so later candidates never run — exactly the fallback-chain semantics you want (primary source, then cache, then default). The one legitimate empty catch: the error *is* the signal to continue.',
    }),
    codeEx({
      slug: 'with-cleanup',
      skills: ['error-handling'],
      title: 'finally for cleanup',
      prompt:
        'Export `withCleanup(fn, cleanup)`: call `fn()` and return its result; if it throws, return `null` instead. Either way, `cleanup()` must be called exactly once, after `fn` finishes or throws.',
      starter: 'export function withCleanup(fn, cleanup) {\n  // your code here\n}\n',
      solution: code`
        export function withCleanup(fn, cleanup) {
          try {
            return fn();
          } catch {
            return null;
          } finally {
            cleanup();
          }
        }
      `,
      tests: [
        { name: 'exports withCleanup', code: "assert.equal(typeof mod.withCleanup, 'function', 'export a function named withCleanup');" },
        { name: 'returns fn result and cleans up', code: "let cleaned = 0; const r = mod.withCleanup(() => 7, () => cleaned++); assert.equal(r, 7); assert.equal(cleaned, 1);" },
        { name: 'returns null on throw and still cleans up', code: "let cleaned = 0; const r = mod.withCleanup(() => { throw new Error('x'); }, () => cleaned++); assert.equal(r, null); assert.equal(cleaned, 1);" },
        { name: 'cleanup runs exactly once on success', code: "let cleaned = 0; mod.withCleanup(() => 1, () => cleaned++); assert.equal(cleaned, 1);" },
      ],
      hints: [
        'Three blocks: try returns, catch returns null, finally calls cleanup.',
        'Do NOT call cleanup() in both catch and after try — finally alone guarantees exactly-once.',
      ],
      explanation:
        '`finally` is the only placement that runs cleanup exactly once on every path — success, failure, even early `return`. Calling `cleanup()` at the end of `try` *and* in `catch` would work here but duplicates code and breaks the moment someone adds another return path.',
    }),
    codeEx({
      slug: 'retry-challenge',
      skills: ['error-handling', 'higher-order-functions'],
      title: 'Challenge: retry',
      prompt:
        'Export `retry(fn, times)` that calls the zero-argument `fn` up to `times` times, returning the first successful result. If every attempt throws, rethrow the error from the **last** attempt. Assume `times >= 1`.',
      difficulty: 3,
      starter: 'export function retry(fn, times) {\n  // your code here\n}\n',
      solution: code`
        export function retry(fn, times) {
          let lastError;
          for (let attempt = 0; attempt < times; attempt++) {
            try {
              return fn();
            } catch (err) {
              lastError = err;
            }
          }
          throw lastError;
        }
      `,
      tests: [
        { name: 'exports retry', code: "assert.equal(typeof mod.retry, 'function', 'export a function named retry');" },
        { name: 'immediate success calls once', code: "let calls = 0; const r = mod.retry(() => { calls++; return 'ok'; }, 3); assert.equal(r, 'ok'); assert.equal(calls, 1);" },
        { name: 'succeeds on third attempt', code: "let calls = 0; const r = mod.retry(() => { calls++; if (calls < 3) throw new Error('flaky'); return calls; }, 5); assert.equal(r, 3); assert.equal(calls, 3);" },
        { name: 'exhausted → rethrows last error', code: "let calls = 0; assert.throws(() => mod.retry(() => { calls++; throw new Error('fail ' + calls); }, 3), /fail 3/); assert.equal(calls, 3);" },
      ],
      hints: [
        'Loop `times` times; a successful `return fn()` exits immediately.',
        'Stash each caught error in a variable declared before the loop.',
        'After the loop, `throw lastError` — the saved error, not a new one.',
      ],
      explanation:
        'The loop/try/catch combination gives retry-until-success: a successful call returns straight out of the loop, while failures are remembered and swallowed until attempts run out. Rethrowing the *saved* error preserves the original message and stack — wrapping it in a fresh `new Error` would hide what actually went wrong on the final attempt.',
    }),
  ]
);

// ---------- Lesson: custom-errors ----------

const customErrorsLesson = lesson(
  'custom-errors',
  'Custom Error Classes & Error Codes',
  `
## Errors with identity

\`new Error('user 7 not found')\` tells a human what happened, but code can only string-match the message — fragile. Real APIs define **error classes** so handlers can dispatch with \`instanceof\`, plus stable **error codes** for machines on the other side of a network:

\`\`\`js
class NotFoundError extends Error {
  constructor(resource, id) {
    super(\`\${resource} \${id} not found\`);  // sets .message
    this.name = 'NotFoundError';             // default is 'Error'
    this.code = 'NOT_FOUND';                 // stable machine-readable tag
  }
}

try {
  throw new NotFoundError('user', 7);
} catch (err) {
  if (err instanceof NotFoundError) {
    console.log(err.code);      // 'NOT_FOUND' → respond 404
  } else {
    throw err;                  // not ours — rethrow!
  }
}
\`\`\`

Line by line: \`extends Error\` makes instances real errors (stack trace, \`instanceof Error\` is true). \`super(message)\` **must** be called before touching \`this\`, and it is what populates \`.message\`. Setting \`name\` makes logs say \`NotFoundError: user 7 not found\`. The \`code\` property is our own convention — HTTP APIs ship exactly this shape (\`{ "error": "...", "code": "NOT_FOUND" }\`).

### Common mistakes

- Forgetting \`super(message)\` — then \`.message\` is empty and \`this\` is unusable.
- Catching everything and handling only your own types without rethrowing the rest.
- Branching on \`err.message\` text instead of \`instanceof\` or \`err.code\`.
`,
  [
    quiz({
      slug: 'quiz-why-subclass',
      skills: ['error-handling'],
      prompt: 'What is the main advantage of `class NotFoundError extends Error` over throwing plain `Error` objects?',
      options: [
        'Subclassed errors run faster',
        'Handlers can dispatch reliably with `instanceof NotFoundError` instead of parsing message text',
        'Subclasses skip the stack-trace capture',
        'Plain `Error` cannot be thrown from inside a class method, so every class needs its own error type',
      ],
      answer: 1,
      explanation:
        'The type itself becomes the contract: `err instanceof NotFoundError` is a precise, refactor-safe check, while matching on message strings breaks the moment someone rewords the message. Different error classes let one catch block map failures to different responses (404 vs 400 vs 500).',
    }),
    quiz({
      slug: 'quiz-super-message',
      prompt: 'Inside a class that `extends Error`, what does `super(message)` do — and what happens if you skip it and touch `this` first?',
      options: [
        'It sets `.name`; skipping it is fine',
        'It sets `.message` via the parent constructor; touching `this` before calling it throws a ReferenceError',
        'It rethrows the error immediately',
        'It is optional syntax sugar with no effect; the parent constructor runs automatically at the end either way',
      ],
      answer: 1,
      explanation:
        'In a derived class, `this` does not exist until the parent constructor has run — accessing it before `super()` is a ReferenceError. `super(message)` runs the built-in `Error` constructor, which is what assigns `.message` and captures the stack trace.',
    }),
    quiz({
      slug: 'quiz-instanceof-chain',
      skills: ['error-handling'],
      prompt: 'Given `class ValidationError extends Error {}` and `const e = new ValidationError("bad")`, which is true?',
      options: [
        '`e instanceof ValidationError` only, not the parent class',
        '`e instanceof Error` only',
        'Both — `instanceof` walks the whole prototype chain',
        'Neither until you set `e.name`',
      ],
      answer: 2,
      explanation:
        '`instanceof` checks the entire prototype chain, so an instance of a subclass is also an instance of every ancestor. That is what lets generic code treat it as an `Error` (log it, read `.message`) while specific handlers match the subclass.',
    }),
    quiz({
      slug: 'quiz-error-codes',
      prompt: "Why do APIs put a stable `code` like `'NOT_FOUND'` on errors when the message already says \"user 7 not found\"?",
      options: [
        'Codes make the error throw faster',
        'Messages are for humans and may be reworded or translated; codes are a stable contract clients can branch on',
        'JavaScript requires a `code` property on every error object, and throwing one without it fails in strict mode',
        'Codes replace the need for HTTP status codes',
      ],
      answer: 1,
      explanation:
        "Client code that checks `if (body.code === 'NOT_FOUND')` keeps working when the message is reworded, localized, or enriched with details. Message strings are documentation; codes are API surface. (`instanceof` can't cross a network boundary — codes can.)",
    }),
    quiz({
      slug: 'quiz-default-name',
      prompt: "You write `class TimeoutError extends Error {}` and never set `.name`. What does `new TimeoutError('slow').name` return?",
      options: ["`'TimeoutError'`", "`'Error'`", '`undefined`', "`'slow'`"],
      answer: 1,
      explanation:
        "`.name` is inherited from `Error.prototype`, where it is `'Error'` — subclassing alone does not change it. That is why the constructor convention `this.name = 'TimeoutError'` matters: without it, logs print `Error: slow` and the class identity is invisible.",
    }),
    outputEx({
      slug: 'output-custom-error',
      code: code`
        class ValidationError extends Error {
          constructor(field) {
            super(field + ' is invalid');
            this.name = 'ValidationError';
          }
        }
        try {
          throw new ValidationError('email');
        } catch (err) {
          console.log(err.name);
          console.log(err.message);
          console.log(err instanceof ValidationError);
          console.log(err instanceof Error);
        }
      `,
      explanation:
        "`super(field + ' is invalid')` built the message, the constructor set `name` to 'ValidationError', and `instanceof` is true for both the subclass and `Error` because the prototype chain includes both.",
    }),
    outputEx({
      slug: 'output-instanceof-dispatch',
      skills: ['error-handling'],
      difficulty: 2,
      code: code`
        class NotFoundError extends Error {}
        class ValidationError extends Error {}
        function describe(err) {
          if (err instanceof NotFoundError) return 404;
          if (err instanceof ValidationError) return 400;
          return 500;
        }
        console.log(describe(new NotFoundError('missing')));
        console.log(describe(new ValidationError('bad')));
        console.log(describe(new Error('weird')));
        console.log(describe(new NotFoundError('x') ) + describe(new Error('y')));
      `,
      hints: ['Walk each call through the instanceof checks top to bottom.'],
      explanation:
        'Each error type matches its own branch: NotFoundError → 404, ValidationError → 400, and the plain Error falls through to 500. The last line is 404 + 500 = 904. Order matters in dispatch chains: the most specific checks come first, the generic fallback last.',
    }),
    codeEx({
      slug: 'define-not-found',
      skills: ['error-handling'],
      title: 'Define NotFoundError',
      prompt:
        "Export a class `NotFoundError` extending `Error`. Its constructor takes `(resource, id)` and must set: `.message` to `\"<resource> <id> not found\"` (e.g. `'user 7 not found'`), `.name` to `'NotFoundError'`, and `.code` to `'NOT_FOUND'`.",
      starter: code`
        export class NotFoundError extends Error {
          constructor(resource, id) {
            // your code here
          }
        }
      `,
      solution: code`
        export class NotFoundError extends Error {
          constructor(resource, id) {
            super(\`\${resource} \${id} not found\`);
            this.name = 'NotFoundError';
            this.code = 'NOT_FOUND';
          }
        }
      `,
      tests: [
        { name: 'exports the class', code: "assert.equal(typeof mod.NotFoundError, 'function', 'export a class named NotFoundError');" },
        { name: 'message is built from resource and id', code: "const e = new mod.NotFoundError('user', 7); assert.equal(e.message, 'user 7 not found');" },
        { name: 'name and code are set', code: "const e = new mod.NotFoundError('post', 3); assert.equal(e.name, 'NotFoundError'); assert.equal(e.code, 'NOT_FOUND');" },
        { name: 'instanceof Error', code: "const e = new mod.NotFoundError('tag', 1); assert.ok(e instanceof Error); assert.ok(e instanceof mod.NotFoundError);" },
      ],
      hints: [
        'Call `super(...)` FIRST, passing the assembled message string.',
        'After super, assign `this.name` and `this.code`.',
      ],
      explanation:
        'The constructor assembles the human-readable message once, in one place — callers just say what they were looking for. `super(message)` must come before the `this.name`/`this.code` assignments because `this` is not available until the parent constructor runs.',
    }),
    codeEx({
      slug: 'define-validation-error',
      skills: ['error-handling', 'crud-validation'],
      title: 'Define ValidationError',
      prompt:
        "Export a class `ValidationError` extending `Error`. Constructor `(field, reason)`: set `.message` to `\"<field>: <reason>\"`, `.name` to `'ValidationError'`, `.code` to `'VALIDATION'`, and keep the raw `field` on a `.field` property so handlers can highlight the right form input.",
      starter: code`
        export class ValidationError extends Error {
          constructor(field, reason) {
            // your code here
          }
        }
      `,
      solution: code`
        export class ValidationError extends Error {
          constructor(field, reason) {
            super(\`\${field}: \${reason}\`);
            this.name = 'ValidationError';
            this.code = 'VALIDATION';
            this.field = field;
          }
        }
      `,
      tests: [
        { name: 'exports the class', code: "assert.equal(typeof mod.ValidationError, 'function', 'export a class named ValidationError');" },
        { name: 'message format', code: "const e = new mod.ValidationError('email', 'missing @'); assert.equal(e.message, 'email: missing @');" },
        { name: 'keeps structured field data', code: "const e = new mod.ValidationError('age', 'must be a number'); assert.equal(e.field, 'age'); assert.equal(e.code, 'VALIDATION'); assert.equal(e.name, 'ValidationError');" },
        { name: 'instanceof Error', code: "assert.ok(new mod.ValidationError('x', 'y') instanceof Error);" },
      ],
      hints: [
        'Same shape as NotFoundError, plus one extra property assignment.',
        'Store the original `field` argument, not the combined message.',
      ],
      explanation:
        'The `.field` property is the key idea: the message collapses everything into display text, but structured properties keep the data queryable — a form handler reads `err.field` to focus the offending input instead of parsing it back out of the message.',
    }),
    ...variants(
      [
        {
          slug: 'define-auth-error',
          cls: 'AuthError',
          codeStr: 'AUTH',
          ctorDesc: '`(action)` — message `"not authorized to <action>"`',
          ctorParams: 'action',
          msgExpr: '`not authorized to ${action}`',
          extra: null,
          tests: [
            { name: 'message', code: "const e = new mod.AuthError('delete posts'); assert.equal(e.message, 'not authorized to delete posts');" },
            { name: 'name and code', code: "const e = new mod.AuthError('x'); assert.equal(e.name, 'AuthError'); assert.equal(e.code, 'AUTH'); assert.ok(e instanceof Error);" },
          ],
          why: 'An auth failure is not a validation failure: giving it its own class and code lets middleware map it to HTTP 403 while validation maps to 400. The action in the message tells the operator exactly what was attempted.',
        },
        {
          slug: 'define-rate-limit-error',
          nudge: "A custom error class extends Error and passes its message up through the constructor.",
          cls: 'RateLimitError',
          codeStr: 'RATE_LIMIT',
          ctorDesc: '`(retryAfterSeconds)` — message `"rate limited, retry in <n>s"`, plus a `.retryAfter` property holding the number',
          ctorParams: 'retryAfterSeconds',
          msgExpr: '`rate limited, retry in ${retryAfterSeconds}s`',
          extra: 'this.retryAfter = retryAfterSeconds;',
          tests: [
            { name: 'message', code: "const e = new mod.RateLimitError(30); assert.equal(e.message, 'rate limited, retry in 30s');" },
            { name: 'structured retryAfter', code: "const e = new mod.RateLimitError(5); assert.equal(e.retryAfter, 5); assert.equal(e.code, 'RATE_LIMIT'); assert.equal(e.name, 'RateLimitError');" },
          ],
          why: 'The `.retryAfter` property carries machine-usable data the message cannot: a client reads it to schedule the retry (or set a `Retry-After` header) without parsing "30s" back out of a sentence.',
        },
        {
          slug: 'define-conflict-error',
          cls: 'ConflictError',
          codeStr: 'CONFLICT',
          ctorDesc: '`(resource)` — message `"<resource> already exists"`',
          ctorParams: 'resource',
          msgExpr: '`${resource} already exists`',
          extra: null,
          tests: [
            { name: 'message', code: "const e = new mod.ConflictError('username'); assert.equal(e.message, 'username already exists');" },
            { name: 'name and code', code: "const e = new mod.ConflictError('x'); assert.equal(e.name, 'ConflictError'); assert.equal(e.code, 'CONFLICT'); assert.ok(e instanceof Error);" },
          ],
          why: "Duplicate-key failures ('username already exists') map to HTTP 409 Conflict — a distinct outcome a signup form handles differently from a validation error (suggest another name) — so it earns its own class.",
        },
        {
          slug: 'define-timeout-error',
          nudge: "Build the message from ms, hand it to the parent constructor, then set the extra properties.",
          cls: 'TimeoutError',
          codeStr: 'TIMEOUT',
          ctorDesc: '`(ms)` — message `"timed out after <ms>ms"`, plus a `.ms` property holding the number',
          ctorParams: 'ms',
          msgExpr: '`timed out after ${ms}ms`',
          extra: 'this.ms = ms;',
          tests: [
            { name: 'message', code: "const e = new mod.TimeoutError(500); assert.equal(e.message, 'timed out after 500ms');" },
            { name: 'structured ms', code: "const e = new mod.TimeoutError(250); assert.equal(e.ms, 250); assert.equal(e.code, 'TIMEOUT'); assert.equal(e.name, 'TimeoutError');" },
          ],
          why: 'A timeout is usually retryable while a validation error is not — distinguishing them by class lets retry logic match `instanceof TimeoutError` precisely. Keeping the numeric `ms` lets the retry layer escalate the budget on the next attempt.',
        },
        {
          slug: 'define-payment-error',
          nudge: "Same pattern as the other custom errors: call the parent constructor with the message, then add the property.",
          cls: 'PaymentError',
          codeStr: 'PAYMENT',
          ctorDesc: "`(amountCents)` — message `\"payment of <amountCents> cents failed\"`, plus an `.amountCents` property holding the number",
          ctorParams: 'amountCents',
          msgExpr: '`payment of ${amountCents} cents failed`',
          extra: 'this.amountCents = amountCents;',
          tests: [
            { name: 'message', code: "const e = new mod.PaymentError(1999); assert.equal(e.message, 'payment of 1999 cents failed');" },
            { name: 'structured amount', code: "const e = new mod.PaymentError(500); assert.equal(e.amountCents, 500); assert.equal(e.code, 'PAYMENT'); assert.equal(e.name, 'PaymentError');" },
          ],
          why: 'Payment failures trigger a whole workflow — notify the user, release inventory, schedule a retry — so the error must carry the structured amount for refund bookkeeping, not just a sentence. Money stays in integer cents even inside error objects.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: `Define ${p.cls}`,
          prompt: `Export a class \`${p.cls}\` extending \`Error\` with constructor ${p.ctorDesc}. Set \`.name\` to \`'${p.cls}'\` and \`.code\` to \`'${p.codeStr}'\`.`,
          starter: `export class ${p.cls} extends Error {\n  constructor(${p.ctorParams}) {\n    // your code here\n  }\n}\n`,
          solution: `export class ${p.cls} extends Error {\n  constructor(${p.ctorParams}) {\n    super(${p.msgExpr});\n    this.name = '${p.cls}';\n    this.code = '${p.codeStr}';\n${p.extra ? '    ' + p.extra + '\n' : ''}  }\n}`,
          tests: [
            { name: 'exports the class', code: `assert.equal(typeof mod.${p.cls}, 'function', 'export a class named ${p.cls}');` },
            ...p.tests,
          ],
          hints: [p.nudge, 'super(message) first, then assign name/code (and any extra properties).'].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'find-or-throw',
      reviewOf: 'errors-modules/errors/custom-errors/api-layer-challenge',
      skills: ['error-handling'],
      title: 'Throw your own type',
      prompt:
        "Export the `NotFoundError` class again (constructor `(resource, id)`, message `\"<resource> <id> not found\"`, code `'NOT_FOUND'`) AND a function `findUser(users, id)` that returns the user object whose `.id` matches, or throws a `NotFoundError('user', id)` when none matches.",
      starter: code`
        export class NotFoundError extends Error {
          // your code here
        }

        export function findUser(users, id) {
          // your code here
        }
      `,
      solution: code`
        export class NotFoundError extends Error {
          constructor(resource, id) {
            super(\`\${resource} \${id} not found\`);
            this.name = 'NotFoundError';
            this.code = 'NOT_FOUND';
          }
        }

        export function findUser(users, id) {
          const user = users.find((u) => u.id === id);
          if (!user) throw new NotFoundError('user', id);
          return user;
        }
      `,
      tests: [
        { name: 'exports both', code: "assert.equal(typeof mod.NotFoundError, 'function', 'export NotFoundError'); assert.equal(typeof mod.findUser, 'function', 'export findUser');" },
        { name: 'finds a user', code: "const users = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Grace' }]; assert.deepStrictEqual(mod.findUser(users, 2), { id: 2, name: 'Grace' });" },
        { name: 'throws NotFoundError with message', code: "let caught = null; try { mod.findUser([], 9); } catch (e) { caught = e; } assert.ok(caught instanceof mod.NotFoundError, 'should throw NotFoundError'); assert.equal(caught.message, 'user 9 not found'); assert.equal(caught.code, 'NOT_FOUND');" },
      ],
      hints: [
        '`users.find(...)` returns undefined on no match — that is your throw condition.',
        "Throw `new NotFoundError('user', id)` — the class builds the message for you.",
      ],
      explanation:
        'This is the producer side of custom errors: domain functions throw typed errors instead of returning undefined. `find` returning `undefined` would force every caller to remember the null-check; throwing `NotFoundError` centralizes the decision and gives upstream handlers something to dispatch on.',
    }),
    codeEx({
      slug: 'status-for-error',
      skills: ['error-handling'],
      title: 'instanceof dispatch to HTTP status',
      prompt:
        "Export classes `NotFoundError` and `ValidationError` (both extending `Error`; constructors take a single message string and pass it to `super`; set `.name` accordingly), plus a function `statusFor(err)` that returns `404` for `NotFoundError` instances, `400` for `ValidationError` instances, and `500` for anything else.",
      starter: code`
        export class NotFoundError extends Error {}
        export class ValidationError extends Error {}

        export function statusFor(err) {
          // your code here
        }
      `,
      solution: code`
        export class NotFoundError extends Error {
          constructor(message) {
            super(message);
            this.name = 'NotFoundError';
          }
        }
        export class ValidationError extends Error {
          constructor(message) {
            super(message);
            this.name = 'ValidationError';
          }
        }

        export function statusFor(err) {
          if (err instanceof NotFoundError) return 404;
          if (err instanceof ValidationError) return 400;
          return 500;
        }
      `,
      tests: [
        { name: 'exports all three', code: "assert.equal(typeof mod.NotFoundError, 'function'); assert.equal(typeof mod.ValidationError, 'function'); assert.equal(typeof mod.statusFor, 'function', 'export statusFor');" },
        { name: 'NotFoundError → 404', code: "assert.equal(mod.statusFor(new mod.NotFoundError('x')), 404);" },
        { name: 'ValidationError → 400', code: "assert.equal(mod.statusFor(new mod.ValidationError('x')), 400);" },
        { name: 'plain Error → 500', code: "assert.equal(mod.statusFor(new Error('x')), 500);" },
        { name: 'non-error junk → 500', code: "assert.equal(mod.statusFor('oops'), 500);" },
      ],
      hints: [
        'Two instanceof checks, most specific first, then the 500 fallback.',
        "A default constructor is fine for `extends Error` if you don't need extra properties — but set `.name` for good logs.",
      ],
      explanation:
        'This is exactly what an Express/Fastify error middleware does: translate the error *type* into a status code at the boundary, in one place. The fallback to 500 is important — unknown failures are server bugs, and mapping them to 4xx would blame the client for your crash.',
    }),
    codeEx({
      slug: 'to-error-response',
      skills: ['error-handling'],
      title: 'Error → API response body',
      prompt:
        "Export `toErrorResponse(err)` returning `{ error, code }` where `error` is `err.message` and `code` is `err.code` if the error has one, else `'INTERNAL'`. It must work for any `Error`, not just custom classes.",
      starter: 'export function toErrorResponse(err) {\n  // your code here\n}\n',
      solution: code`
        export function toErrorResponse(err) {
          return {
            error: err.message,
            code: err.code ?? 'INTERNAL',
          };
        }
      `,
      tests: [
        { name: 'exports toErrorResponse', code: "assert.equal(typeof mod.toErrorResponse, 'function', 'export toErrorResponse');" },
        { name: 'uses the error code when present', code: "const e = new Error('user 7 not found'); e.code = 'NOT_FOUND'; assert.deepStrictEqual(mod.toErrorResponse(e), { error: 'user 7 not found', code: 'NOT_FOUND' });" },
        { name: 'falls back to INTERNAL', code: "assert.deepStrictEqual(mod.toErrorResponse(new Error('oops')), { error: 'oops', code: 'INTERNAL' });" },
      ],
      hints: ["Build the response from two fields of the error; code needs a fallback when it is missing.", "`err.code ?? 'INTERNAL'` — nullish coalescing gives the fallback."],
      explanation:
        "This is the serialization step: `instanceof` can't travel over HTTP, so the boundary converts typed errors into a plain `{ error, code }` JSON shape clients branch on. `??` supplies the fallback only when `code` is missing — never overwriting a real code.",
    }),
    codeEx({
      slug: 'ensure-error',
      skills: ['error-handling'],
      title: 'Normalize unknown thrown values',
      prompt:
        "JavaScript lets code throw anything — strings, numbers, objects. Export `ensureError(value)` that returns `value` unchanged if it's an `Error` instance, and otherwise returns `new Error(String(value))` so downstream code can always rely on `.message`.",
      starter: 'export function ensureError(value) {\n  // your code here\n}\n',
      solution: code`
        export function ensureError(value) {
          if (value instanceof Error) return value;
          return new Error(String(value));
        }
      `,
      tests: [
        { name: 'exports ensureError', code: "assert.equal(typeof mod.ensureError, 'function', 'export ensureError');" },
        { name: 'passes real errors through unchanged', code: "const e = new Error('keep me'); assert.equal(mod.ensureError(e), e);" },
        { name: 'wraps a thrown string', code: "const r = mod.ensureError('oops'); assert.ok(r instanceof Error); assert.equal(r.message, 'oops');" },
        { name: 'wraps a thrown number', code: "const r = mod.ensureError(42); assert.ok(r instanceof Error); assert.equal(r.message, '42');" },
      ],
      hints: ["Real Error objects pass through untouched; anything else gets wrapped in a new Error.", 'One instanceof check; identity return for real errors (do not re-wrap — you would lose the stack).'],
      explanation:
        'Catch blocks receive whatever was thrown, and third-party code sometimes throws strings. Normalizing once at the catch site means everything downstream can read `.message` safely. Returning the original Error (not wrapping it) preserves its stack trace and any custom properties.',
    }),
    fnEx({
      slug: 'format-log-line',
      title: 'Format an error log line',
      prompt:
        "Export `formatLog(err)` where `err` is an object with `.name`, `.message`, and optionally `.code`. Return `'[<code>] <name>: <message>'`, using `'UNKNOWN'` when code is missing — e.g. `{name:'AuthError',message:'denied',code:'AUTH'}` → `'[AUTH] AuthError: denied'`.",
      fn: 'formatLog',
      cases: [
        { args: [{ name: 'AuthError', message: 'denied', code: 'AUTH' }], expect: '[AUTH] AuthError: denied' },
        { args: [{ name: 'Error', message: 'oops' }], expect: '[UNKNOWN] Error: oops' },
        { args: [{ name: 'DbError', message: 'locked', code: 'SQLITE_BUSY' }], expect: '[SQLITE_BUSY] DbError: locked', label: 'another code' },
      ],
      starter: 'export function formatLog(err) {\n  // your code here\n}\n',
      solution: code`
        export function formatLog(err) {
          return \`[\${err.code ?? 'UNKNOWN'}] \${err.name}: \${err.message}\`;
        }
      `,
      hints: ["One formatted string from three fields, with a fallback when code is missing.", 'One template literal; `err.code ?? "UNKNOWN"` supplies the fallback.'],
      explanation:
        'Structured error properties pay off again at logging time: a consistent `[CODE] Name: message` format makes logs grep-able (`grep "\\[RATE_LIMIT\\]"`). The `??` fallback keeps third-party plain Errors from printing `[undefined]`.',
    }),
    codeEx({
      slug: 'is-retryable',
      skills: ['error-handling'],
      title: 'Classify by code',
      prompt:
        "Export `isRetryable(err)` that returns `true` when `err.code` is `'TIMEOUT'` or `'RATE_LIMIT'`, and `false` for any other code or when the code is missing.",
      starter: 'export function isRetryable(err) {\n  // your code here\n}\n',
      solution: code`
        const RETRYABLE = ['TIMEOUT', 'RATE_LIMIT'];

        export function isRetryable(err) {
          return RETRYABLE.includes(err.code);
        }
      `,
      tests: [
        { name: 'exports isRetryable', code: "assert.equal(typeof mod.isRetryable, 'function', 'export isRetryable');" },
        { name: 'TIMEOUT is retryable', code: "const e = new Error('x'); e.code = 'TIMEOUT'; assert.equal(mod.isRetryable(e), true);" },
        { name: 'RATE_LIMIT is retryable', code: "const e = new Error('x'); e.code = 'RATE_LIMIT'; assert.equal(mod.isRetryable(e), true);" },
        { name: 'VALIDATION is not', code: "const e = new Error('x'); e.code = 'VALIDATION'; assert.equal(mod.isRetryable(e), false);" },
        { name: 'missing code is not', code: "assert.equal(mod.isRetryable(new Error('x')), false);" },
      ],
      hints: ["Only two codes count as retryable; everything else, including a missing code, is false.", 'Keep the retryable codes in an array and use `.includes` — `undefined` is simply not in the list.'],
      explanation:
        'Policy decisions like "retry or give up" should branch on stable codes, kept in one named list — adding a new retryable failure is a one-line change. `includes(undefined)` is false, so plain errors are conservatively treated as non-retryable without a separate check.',
    }),
    fnEx({
      slug: 'count-by-code',
      skills: ['data-transformation'],
      title: 'Tally errors by code',
      prompt:
        "Export `countByCode(errors)` where `errors` is an array of objects each having a `.code` string. Return an object counting occurrences per code, e.g. `[{code:'AUTH'},{code:'AUTH'},{code:'NOT_FOUND'}]` → `{ AUTH: 2, NOT_FOUND: 1 }`.",
      fn: 'countByCode',
      cases: [
        { args: [[{ code: 'AUTH' }, { code: 'AUTH' }, { code: 'NOT_FOUND' }]], expect: { AUTH: 2, NOT_FOUND: 1 } },
        { args: [[]], expect: {} },
        { args: [[{ code: 'VALIDATION' }]], expect: { VALIDATION: 1 } },
      ],
      starter: 'export function countByCode(errors) {\n  // your code here\n}\n',
      solution: code`
        export function countByCode(errors) {
          const counts = {};
          for (const err of errors) {
            counts[err.code] = (counts[err.code] ?? 0) + 1;
          }
          return counts;
        }
      `,
      hints: ["Tally into an object keyed by code, starting each new key at zero.", 'The counting-into-an-object pattern: `counts[key] = (counts[key] ?? 0) + 1`.'],
      explanation:
        "This is why codes beat messages for operations: you can aggregate. A dashboard that groups the last hour's failures by `code` instantly shows \"mostly RATE_LIMIT\" — impossible to do reliably over free-text messages.",
    }),
    codeEx({
      slug: 'api-layer-challenge',
      skills: ['error-handling', 'crud-validation'],
      title: 'Challenge: a tiny API error layer',
      prompt: code`
        Build the error layer for a todo API. Export:
        1. \`NotFoundError\` — constructor \`(id)\`, message \`"todo <id> not found"\`, code \`'NOT_FOUND'\`.
        2. \`ValidationError\` — constructor \`(reason)\`, message = reason, code \`'VALIDATION'\`.
        3. \`getTodo(todos, id)\` — returns the todo with matching \`.id\` or throws \`NotFoundError(id)\`.
        4. \`createTodo(todos, title)\` — if \`title\` is not a string or is empty after trimming, throw \`ValidationError('title required')\`. Otherwise return a NEW array with \`{ id: todos.length + 1, title: title.trim(), done: false }\` appended (do not mutate the input).
        5. \`handle(fn)\` — calls \`fn()\` and returns \`{ status: 200, body }\` on success, or \`{ status, body: { error, code } }\` on throw, with status 404 for NotFoundError, 400 for ValidationError, 500 otherwise (code \`'INTERNAL'\` when the error has no code).
      `,
      difficulty: 3,
      starter: code`
        export class NotFoundError extends Error {
          // ...
        }
        export class ValidationError extends Error {
          // ...
        }
        export function getTodo(todos, id) {
          // ...
        }
        export function createTodo(todos, title) {
          // ...
        }
        export function handle(fn) {
          // ...
        }
      `,
      solution: code`
        export class NotFoundError extends Error {
          constructor(id) {
            super(\`todo \${id} not found\`);
            this.name = 'NotFoundError';
            this.code = 'NOT_FOUND';
          }
        }

        export class ValidationError extends Error {
          constructor(reason) {
            super(reason);
            this.name = 'ValidationError';
            this.code = 'VALIDATION';
          }
        }

        export function getTodo(todos, id) {
          const todo = todos.find((t) => t.id === id);
          if (!todo) throw new NotFoundError(id);
          return todo;
        }

        export function createTodo(todos, title) {
          if (typeof title !== 'string' || title.trim() === '') {
            throw new ValidationError('title required');
          }
          return [...todos, { id: todos.length + 1, title: title.trim(), done: false }];
        }

        export function handle(fn) {
          try {
            return { status: 200, body: fn() };
          } catch (err) {
            let status = 500;
            if (err instanceof NotFoundError) status = 404;
            else if (err instanceof ValidationError) status = 400;
            return { status, body: { error: err.message, code: err.code ?? 'INTERNAL' } };
          }
        }
      `,
      tests: [
        { name: 'exports everything', code: "for (const k of ['NotFoundError', 'ValidationError', 'getTodo', 'createTodo', 'handle']) assert.equal(typeof mod[k], 'function', 'export ' + k);" },
        { name: 'getTodo success', code: "assert.deepStrictEqual(mod.getTodo([{ id: 1, title: 'a', done: false }], 1), { id: 1, title: 'a', done: false });" },
        { name: 'getTodo throws typed 404 error', code: "let c = null; try { mod.getTodo([], 5); } catch (e) { c = e; } assert.ok(c instanceof mod.NotFoundError); assert.equal(c.message, 'todo 5 not found');" },
        { name: 'createTodo appends without mutating', code: "const before = [{ id: 1, title: 'a', done: true }]; const after = mod.createTodo(before, '  buy milk '); assert.deepStrictEqual(after, [{ id: 1, title: 'a', done: true }, { id: 2, title: 'buy milk', done: false }]); assert.equal(before.length, 1);" },
        { name: 'createTodo validates title', code: "assert.throws(() => mod.createTodo([], '   '), /title required/); assert.throws(() => mod.createTodo([], 42), /title required/);" },
        { name: 'handle maps success', code: "assert.deepStrictEqual(mod.handle(() => ({ ok: 1 })), { status: 200, body: { ok: 1 } });" },
        { name: 'handle maps NotFoundError to 404', code: "const r = mod.handle(() => mod.getTodo([], 9)); assert.deepStrictEqual(r, { status: 404, body: { error: 'todo 9 not found', code: 'NOT_FOUND' } });" },
        { name: 'handle maps ValidationError to 400', code: "const r = mod.handle(() => mod.createTodo([], '')); assert.deepStrictEqual(r, { status: 400, body: { error: 'title required', code: 'VALIDATION' } });" },
        { name: 'handle maps unknown to 500/INTERNAL', code: "const r = mod.handle(() => { throw new Error('db exploded'); }); assert.deepStrictEqual(r, { status: 500, body: { error: 'db exploded', code: 'INTERNAL' } });" },
      ],
      hints: [
        'Build the two classes first — the rest depends on them.',
        'In `handle`, wrap `fn()` in try/catch and dispatch with instanceof, most specific first.',
        'The INTERNAL fallback: `err.code ?? "INTERNAL"` covers plain Errors.',
      ],
      explanation:
        'This is the complete loop every real API implements: domain functions throw typed errors with codes, and a single boundary handler (`handle`) converts type → status and error → JSON body. Note the separation: `getTodo`/`createTodo` know nothing about HTTP, and `handle` knows nothing about todos — each layer has one job.',
    }),
  ]
);

// ---------- Lesson: validation-patterns ----------

const validationLesson = lesson(
  'validation-patterns',
  'Throw vs Result Objects',
  `
## Two ways to say no

Throwing is right when a failure is **exceptional** — a bug, a broken invariant, something the immediate caller can't fix. But when failure is **expected and routine** (user typed a bad email — of course they did), many codebases prefer returning a **result object** instead:

\`\`\`js
function parseQuantity(s) {
  const n = Number.parseInt(s, 10);
  if (Number.isNaN(n)) return { ok: false, error: 'not a number' };
  if (n < 1) return { ok: false, error: 'must be at least 1' };
  return { ok: true, value: n };
}

const r = parseQuantity(input);
if (r.ok) {
  addToCart(r.value);
} else {
  showMessage(r.error);
}
\`\`\`

Line by line: every path returns the same *shape family* — \`{ ok: true, value }\` or \`{ ok: false, error }\` — so the caller branches on \`r.ok\` with plain \`if\`, no try/catch. Failures are values: you can store them, map over them, and crucially **collect several at once**. A form validator that throws stops at the first bad field; one that returns results can report all of them:

\`\`\`js
const errors = [];
if (!username) errors.push('username required');
if (!email.includes('@')) errors.push('email invalid');
return errors.length ? { ok: false, errors } : { ok: true };
\`\`\`

### Rule of thumb

- Programmer mistakes and broken invariants → **throw** (fail fast).
- Expected, user-facing failures → **result objects** (fail politely, report everything).

### Common mistakes

- Returning \`null\` for failure — it carries no reason. Result objects carry the *why*.
- Mixing styles in one function: sometimes throwing, sometimes returning \`{ ok: false }\`.
`,
  [
    quiz({
      slug: 'quiz-when-result-objects',
      skills: ['error-handling'],
      prompt: 'For which failure is a result object (`{ ok: false, error }`) a better fit than throwing?',
      options: [
        'An array index is out of range due to a logic bug',
        'A user typed "abc" into a quantity field on a form',
        'A required configuration file is missing at startup',
        'A function received `undefined` where the code guarantees an object',
      ],
      answer: 1,
      explanation:
        'Bad form input is expected, routine, and handled right where it occurs — a result object lets the UI show the message without exception machinery. The other three are broken invariants or unrecoverable setup failures: fail fast with a throw.',
    }),
    quiz({
      slug: 'quiz-result-shape',
      prompt: 'What is the key property of a well-designed result object pattern?',
      options: [
        'The success and failure objects share a discriminating field (like `ok`) the caller can branch on',
        'It always includes a stack trace',
        'The failure object must be `null`',
        'It requires async/await',
      ],
      answer: 0,
      explanation:
        'The shared discriminant (`ok: true | false`) is what makes the pattern safe: callers write `if (r.ok)` and each branch knows exactly which other fields exist (`value` vs `error`). Returning bare `null` on failure loses the reason; throwing loses the ability to collect multiple failures.',
    }),
    quiz({
      slug: 'quiz-collect-errors',
      skills: ['crud-validation'],
      prompt: 'A signup form has three invalid fields. What does a validate-and-throw implementation report, versus a collecting validator?',
      options: [
        'Both report all three errors',
        'Throwing reports only the first error hit; a collecting validator pushes all three into an array and reports them together',
        'Throwing reports all three errors at once; a collecting validator stops at the first one and reports only that single error',
        'Neither can report more than one error',
      ],
      answer: 1,
      explanation:
        'A throw exits at the first failed check, so the user fixes one field, resubmits, and discovers the next error — a miserable loop. Collecting validators run every check, accumulate messages in an array, and let the UI mark all three fields in a single pass.',
    }),
    quiz({
      slug: 'quiz-null-return',
      prompt: 'Why is `{ ok: false, error: "too short" }` a better failure value than plain `null`?',
      options: [
        '`null` uses more memory',
        'The result object carries the *reason*, so the caller can show or log something specific; `null` only says "it failed somehow"',
        '`null` cannot be returned from a function',
        'Result objects are required by strict mode',
      ],
      answer: 1,
      explanation:
        'A `null` return forces the caller to either guess the reason or re-run the checks itself. The failure object keeps the diagnosis attached to the failure — and it generalizes: you can add a field name, a code, or several errors without changing the calling convention.',
    }),
    outputEx({
      slug: 'output-result-branching',
      skills: ['error-handling'],
      code: code`
        function parsePort(s) {
          const n = Number.parseInt(s, 10);
          if (Number.isNaN(n)) return { ok: false, error: 'not a number' };
          if (n < 1 || n > 65535) return { ok: false, error: 'out of range' };
          return { ok: true, value: n };
        }
        for (const input of ['8080', 'abc', '99999']) {
          const r = parsePort(input);
          console.log(r.ok ? 'port ' + r.value : 'bad: ' + r.error);
        }
      `,
      explanation:
        "Each input flows through the same checks: '8080' passes both guards and reaches the success return; 'abc' fails the NaN check; '99999' parses fine but exceeds 65535. The caller's single ternary on `r.ok` handles all three — no try/catch anywhere.",
    }),
    ...variants(
      [
        {
          slug: 'result-parse-int',
          skills: ['crud-validation'],
          fn: 'parseIntResult',
          desc: "parses `s` with `Number.parseInt(s, 10)`. Return `{ ok: true, value }` on success, or `{ ok: false, error: 'not a number' }` when the result is NaN",
          cases: [
            { args: ['42'], expect: { ok: true, value: 42 } },
            { args: ['abc'], expect: { ok: false, error: 'not a number' } },
            { args: ['-7'], expect: { ok: true, value: -7 } },
          ],
          sol: code`
            export function parseIntResult(s) {
              const n = Number.parseInt(s, 10);
              if (Number.isNaN(n)) return { ok: false, error: 'not a number' };
              return { ok: true, value: n };
            }
          `,
          nudge: "Parse first, then decide between the two result shapes based on whether the parse produced NaN.",
          hint: 'Parse, check Number.isNaN, return one of the two shapes.',
          why: 'The NaN sentinel is converted into an explicit failure object at the earliest moment. Downstream code never sees NaN — it sees either a trustworthy `value` or a human-readable `error`.',
        },
        {
          slug: 'result-non-empty',
          fn: 'nonEmpty',
          desc: "validates that `s.trim()` is not empty. Return `{ ok: true, value }` with the TRIMMED string, or `{ ok: false, error: 'must not be empty' }`",
          cases: [
            { args: ['  hi  '], expect: { ok: true, value: 'hi' } },
            { args: [''], expect: { ok: false, error: 'must not be empty' } },
            { args: ['   '], expect: { ok: false, error: 'must not be empty' } },
          ],
          sol: code`
            export function nonEmpty(s) {
              const trimmed = s.trim();
              if (trimmed === '') return { ok: false, error: 'must not be empty' };
              return { ok: true, value: trimmed };
            }
          `,
          nudge: "Validate the trimmed string, and return that trimmed string on success.",
          hint: 'Trim once into a variable; validate and return that same trimmed value.',
          why: 'Validators that also *normalize* (returning the trimmed value) are doubly useful: the caller gets data that is both checked and cleaned in one step, and nobody downstream re-trims.',
        },
        {
          slug: 'result-in-range',
          skills: ['crud-validation'],
          fn: 'inRange',
          desc: "checks `min <= n <= max` (args: n, min, max). Return `{ ok: true, value: n }` or `{ ok: false, error: 'out of range' }`",
          cases: [
            { args: [5, 1, 10], expect: { ok: true, value: 5 } },
            { args: [0, 1, 10], expect: { ok: false, error: 'out of range' } },
            { args: [10, 1, 10], expect: { ok: true, value: 10 } },
          ],
          sol: code`
            export function inRange(n, min, max) {
              if (n < min || n > max) return { ok: false, error: 'out of range' };
              return { ok: true, value: n };
            }
          `,
          nudge: "Both bounds are included; fail only when n is outside them.",
          hint: 'Fail when n is below min OR above max; the bounds themselves are allowed.',
          why: 'Inclusive bounds (`<` / `>` in the guard, not `<=` / `>=`) match how people read "between 1 and 10". Edge values are the classic off-by-one bug, which is why the tests pin both endpoints.',
        },
        {
          slug: 'result-username',
          skills: ['crud-validation'],
          fn: 'validateUsername',
          desc: "validates a username: 3-16 characters after trimming, no spaces inside. Return `{ ok: true, value }` with the trimmed name, `{ ok: false, error: 'too short' }` under 3, `{ ok: false, error: 'too long' }` over 16, `{ ok: false, error: 'no spaces allowed' }` if the trimmed value contains a space",
          cases: [
            { args: ['ada'], expect: { ok: true, value: 'ada' } },
            { args: [' grace_hopper '], expect: { ok: true, value: 'grace_hopper' } },
            { args: ['ab'], expect: { ok: false, error: 'too short' } },
            { args: ['abcdefghijklmnopq'], expect: { ok: false, error: 'too long' } },
            { args: ['ada lovelace'], expect: { ok: false, error: 'no spaces allowed' } },
          ],
          sol: code`
            export function validateUsername(s) {
              const name = s.trim();
              if (name.length < 3) return { ok: false, error: 'too short' };
              if (name.length > 16) return { ok: false, error: 'too long' };
              if (name.includes(' ')) return { ok: false, error: 'no spaces allowed' };
              return { ok: true, value: name };
            }
          `,
          nudge: "Normalise the input first, then check each rule in order, returning the first failure.",
          hint: 'Trim first, then three guards in order, each with its specific message.',
          why: 'Specific error messages ("too short", not "invalid username") tell users exactly what to fix. Checking length before content keeps the guards in increasing cost/specificity order — the usual way to stack validation rules.',
        },
        {
          slug: 'result-email',
          skills: ['crud-validation'],
          fn: 'validateEmail',
          desc: "validates an email loosely: it must contain exactly one `'@'` that is neither the first nor the last character. Return `{ ok: true, value: s }` or `{ ok: false, error: 'invalid email' }`",
          cases: [
            { args: ['ada@example.com'], expect: { ok: true, value: 'ada@example.com' } },
            { args: ['no-at-sign'], expect: { ok: false, error: 'invalid email' } },
            { args: ['@start.com'], expect: { ok: false, error: 'invalid email' } },
            { args: ['end@'], expect: { ok: false, error: 'invalid email' } },
            { args: ['two@@x.io'], expect: { ok: false, error: 'invalid email' } },
          ],
          sol: code`
            export function validateEmail(s) {
              const first = s.indexOf('@');
              const last = s.lastIndexOf('@');
              if (first <= 0 || first !== last || last === s.length - 1) {
                return { ok: false, error: 'invalid email' };
              }
              return { ok: true, value: s };
            }
          `,
          nudge: "Find the first and last @; for a valid address they are the same position, and not at either end.",
          hint: 'indexOf and lastIndexOf must agree (exactly one @), and it can be neither index 0 nor the final index.',
          why: 'Comparing `indexOf` with `lastIndexOf` is the classic exactly-one-occurrence test. Real email validation is famously impossible with simple rules — production code checks loosely like this and confirms by actually sending a message.',
        },
        {
          slug: 'result-price',
          skills: ['crud-validation'],
          fn: 'validatePrice',
          desc: "validates a price in cents: must be an integer >= 0 (use `Number.isInteger`). Return `{ ok: true, value: n }`, or `{ ok: false, error: 'must be an integer' }` for non-integers, or `{ ok: false, error: 'must not be negative' }` for negative integers",
          cases: [
            { args: [1999], expect: { ok: true, value: 1999 } },
            { args: [0], expect: { ok: true, value: 0 } },
            { args: [19.99], expect: { ok: false, error: 'must be an integer' } },
            { args: [-5], expect: { ok: false, error: 'must not be negative' } },
          ],
          sol: code`
            export function validatePrice(n) {
              if (!Number.isInteger(n)) return { ok: false, error: 'must be an integer' };
              if (n < 0) return { ok: false, error: 'must not be negative' };
              return { ok: true, value: n };
            }
          `,
          nudge: "Prices are whole cents: check that the number is an integer before checking its sign.",
          hint: 'Check integer-ness before sign — 19.99 should report the integer problem, not pass.',
          why: 'The guard order determines which message wins when a value breaks multiple rules; type-shaped checks (is it even an integer?) conventionally precede range checks. A price of 0 cents is valid — free items exist — so the boundary is < 0, not <= 0.',
        },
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
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'result-unwrap-or',
      skills: ['error-handling'],
      title: 'Unwrap a result',
      prompt:
        'Export `unwrapOr(result, fallback)` that returns `result.value` when `result.ok` is true, else `fallback`.',
      fn: 'unwrapOr',
      cases: [
        { args: [{ ok: true, value: 9 }, 0], expect: 9 },
        { args: [{ ok: false, error: 'nope' }, 0], expect: 0 },
        { args: [{ ok: true, value: null }, 'x'], expect: null },
      ],
      starter: 'export function unwrapOr(result, fallback) {\n  // your code here\n}\n',
      solution: 'export function unwrapOr(result, fallback) {\n  return result.ok ? result.value : fallback;\n}',
      hints: ["The ok flag tells you whether there is a value to return.", 'One ternary on `result.ok`.'],
      explanation:
        "Helpers like `unwrapOr` are why result objects scale: common handling patterns become one-liners. Note the third test: when `ok` is true, `value` is returned even if it's `null` — branching on `result.value ?? fallback` instead of `result.ok` would get this wrong.",
    }),
    fnEx({
      slug: 'result-map',
      title: 'Transform only successes',
      prompt:
        'Export `doubleIfOk(result)`: when `result.ok` is true return `{ ok: true, value: result.value * 2 }`; otherwise return the failure object unchanged.',
      fn: 'doubleIfOk',
      cases: [
        { args: [{ ok: true, value: 21 }], expect: { ok: true, value: 42 } },
        { args: [{ ok: false, error: 'bad input' }], expect: { ok: false, error: 'bad input' } },
        { args: [{ ok: true, value: -1.5 }], expect: { ok: true, value: -3 }, label: 'negative decimal value' },
        { args: [{ ok: false, error: 'bad', field: 'x' }], expect: { ok: false, error: 'bad', field: 'x' }, label: 'a failure passes through with every field' },
      ],
      starter: 'export function doubleIfOk(result) {\n  // your code here\n}\n',
      solution: code`
        export function doubleIfOk(result) {
          if (!result.ok) return result;
          return { ok: true, value: result.value * 2 };
        }
      `,
      hints: ["Only a success changes; a failure goes back exactly as it came in.", 'Early-return the failure untouched; build a new success object otherwise.'],
      explanation:
        'Failures short-circuit through transformations untouched while successes are remapped — the essence of "errors as values". Chains of such steps let a pipeline process happy-path data while any failure object simply rides along to the end, reason intact.',
    }),
    fnEx({
      slug: 'all-ok',
      title: 'Did everything pass?',
      prompt: 'Export `allOk(results)` returning `true` when every result in the array has `ok: true` (an empty array counts as all passing), else `false`.',
      fn: 'allOk',
      cases: [
        { args: [[{ ok: true, value: 1 }, { ok: true, value: 2 }]], expect: true },
        { args: [[{ ok: true, value: 1 }, { ok: false, error: 'x' }]], expect: false },
        { args: [[]], expect: true },
      ],
      difficulty: 1,
      starter: 'export function allOk(results) {\n  // your code here\n}\n',
      solution: 'export function allOk(results) {\n  return results.every((r) => r.ok);\n}',
      hints: ['`Array.prototype.every` — and it is vacuously true on an empty array.'],
      explanation:
        '`every` returns true for the empty array ("no counterexamples"), which is usually what a validation gate wants: zero checks means nothing objected. If your domain needs at-least-one-check semantics, you must add that length test explicitly.',
    }),
    fnEx({
      slug: 'merge-two-results',
      skills: ['error-handling'],
      title: 'Combine two results',
      prompt:
        'Export `mergeResults(a, b)`: when both are ok, return `{ ok: true, value: [a.value, b.value] }`; otherwise return `{ ok: false, errors }` collecting the `.error` of each failing input (in a, b order).',
      fn: 'mergeResults',
      cases: [
        { args: [{ ok: true, value: 1 }, { ok: true, value: 2 }], expect: { ok: true, value: [1, 2] } },
        { args: [{ ok: false, error: 'a bad' }, { ok: true, value: 2 }], expect: { ok: false, errors: ['a bad'] } },
        { args: [{ ok: false, error: 'a bad' }, { ok: false, error: 'b bad' }], expect: { ok: false, errors: ['a bad', 'b bad'] } },
      ],
      starter: 'export function mergeResults(a, b) {\n  // your code here\n}\n',
      solution: code`
        export function mergeResults(a, b) {
          const errors = [];
          if (!a.ok) errors.push(a.error);
          if (!b.ok) errors.push(b.error);
          if (errors.length > 0) return { ok: false, errors };
          return { ok: true, value: [a.value, b.value] };
        }
      `,
      hints: ["Check both inputs before you decide, so a double failure reports both errors.", 'Collect failures from both inputs before deciding — do not early-return on the first.'],
      explanation:
        'Combining results is where the pattern beats exceptions decisively: both failures survive and are reported together. The success shape pairs the two values, so a caller validating, say, a start and end date gets both back in one object.',
    }),
    fnEx({
      slug: 'collect-signup-errors',
      reviewOf: 'errors-modules/errors/validation-patterns/validate-order-challenge',
      skills: ['crud-validation'],
      title: 'Collect every error',
      prompt: code`
        Export \`validateSignup(form)\` where \`form\` is \`{ username, email, age }\`. Run ALL checks and collect failures:
        - username: string of length >= 3 after trim, else \`'username too short'\`
        - email: string containing \`'@'\`, else \`'email invalid'\`
        - age: number >= 13, else \`'must be 13 or older'\`
        Return \`{ ok: true }\` when all pass, else \`{ ok: false, errors }\` with the messages in the order above.
      `,
      fn: 'validateSignup',
      cases: [
        { args: [{ username: 'ada', email: 'ada@x.io', age: 30 }], expect: { ok: true } },
        { args: [{ username: 'a', email: 'nope', age: 9 }], expect: { ok: false, errors: ['username too short', 'email invalid', 'must be 13 or older'] } },
        { args: [{ username: '  jo  ', email: 'jo@x.io', age: 20 }], expect: { ok: false, errors: ['username too short'] } },
        { args: [{ username: 'grace', email: 'grace@x.io', age: 12 }], expect: { ok: false, errors: ['must be 13 or older'] } },
      ],
      starter: 'export function validateSignup(form) {\n  const errors = [];\n  // your code here\n}\n',
      solution: code`
        export function validateSignup(form) {
          const errors = [];
          if (typeof form.username !== 'string' || form.username.trim().length < 3) {
            errors.push('username too short');
          }
          if (typeof form.email !== 'string' || !form.email.includes('@')) {
            errors.push('email invalid');
          }
          if (typeof form.age !== 'number' || form.age < 13) {
            errors.push('must be 13 or older');
          }
          return errors.length === 0 ? { ok: true } : { ok: false, errors };
        }
      `,
      hints: [
        'No early returns — every check runs and pushes its message on failure.',
        'Decide the final shape once at the end based on `errors.length`.',
      ],
      explanation:
        'The accumulate-then-decide structure is the whole pattern: independent checks each push a message, and only the final return looks at the tally. Compare with throwing, which would have reported just "username too short" and hidden the other two problems until the next submit.',
    }),
    fnEx({
      slug: 'partition-results',
      skills: ['data-transformation', 'error-handling'],
      title: 'Split successes from failures',
      prompt:
        'Export `partitionResults(results)` taking an array of result objects. Return `{ values, errors }`: `values` collects `.value` from every `ok: true` entry, `errors` collects `.error` from every `ok: false` entry, both preserving order.',
      fn: 'partitionResults',
      cases: [
        {
          args: [[{ ok: true, value: 1 }, { ok: false, error: 'bad' }, { ok: true, value: 2 }]],
          expect: { values: [1, 2], errors: ['bad'] },
        },
        { args: [[]], expect: { values: [], errors: [] } },
        { args: [[{ ok: false, error: 'a' }, { ok: false, error: 'b' }]], expect: { values: [], errors: ['a', 'b'] } },
      ],
      starter: 'export function partitionResults(results) {\n  // your code here\n}\n',
      solution: code`
        export function partitionResults(results) {
          const values = [];
          const errors = [];
          for (const r of results) {
            if (r.ok) values.push(r.value);
            else errors.push(r.error);
          }
          return { values, errors };
        }
      `,
      hints: ["Walk the results once and sort each one into values or errors.", 'One loop, two accumulator arrays, branch on `r.ok`.'],
      explanation:
        'Because failures are plain values, a batch of them can be split, counted, and reported like any other data — try doing that with exceptions. This is the shape of every bulk import: process what succeeded, report what failed, lose nothing.',
    }),
    fnEx({
      slug: 'first-error-of',
      skills: ['error-handling'],
      title: 'First failure wins',
      prompt:
        'Export `firstError(results)` that returns the `.error` of the first `ok: false` entry in the array, or `null` when every entry succeeded.',
      fn: 'firstError',
      cases: [
        { args: [[{ ok: true, value: 1 }, { ok: false, error: 'late' }]], expect: 'late' },
        { args: [[{ ok: false, error: 'early' }, { ok: false, error: 'late' }]], expect: 'early' },
        { args: [[{ ok: true, value: 1 }]], expect: null },
        { args: [[]], expect: null },
      ],
      starter: 'export function firstError(results) {\n  // your code here\n}\n',
      solution: code`
        export function firstError(results) {
          for (const r of results) {
            if (!r.ok) return r.error;
          }
          return null;
        }
      `,
      hints: ["Stop at the first failure you find; if there is none, return null.", 'Loop and early-return on the first failure; fall through to null.'],
      explanation:
        'Sometimes you do want first-failure semantics (abort a pipeline, gate a save button) — with results you *choose* that behavior with an early return, rather than having it forced on you the way `throw` forces it. `find` works too: `results.find((r) => !r.ok)?.error ?? null`.',
    }),
    fnEx({
      slug: 'results-to-report',
      skills: ['data-transformation'],
      title: 'Summarize a validation run',
      prompt:
        "Export `summarize(results)` returning a string: `'all N passed'` when every result is ok (N = total), else `'X of N failed: '` followed by the error messages joined with `'; '`. Examples: `[{ok:true,value:1}]` → `'all 1 passed'`; two failures out of 3 → `'2 of 3 failed: a; b'`.",
      fn: 'summarize',
      cases: [
        { args: [[{ ok: true, value: 1 }, { ok: true, value: 2 }]], expect: 'all 2 passed' },
        { args: [[{ ok: false, error: 'a' }, { ok: true, value: 1 }, { ok: false, error: 'b' }]], expect: '2 of 3 failed: a; b' },
        { args: [[]], expect: 'all 0 passed' },
      ],
      starter: 'export function summarize(results) {\n  // your code here\n}\n',
      solution: code`
        export function summarize(results) {
          const errors = results.filter((r) => !r.ok).map((r) => r.error);
          if (errors.length === 0) return \`all \${results.length} passed\`;
          return \`\${errors.length} of \${results.length} failed: \${errors.join('; ')}\`;
        }
      `,
      hints: ["Count the failures first; the message depends on whether there are any.", 'filter the failures, map to messages, then build one of two template strings.'],
      explanation:
        'filter → map → join turns a pile of structured failures into one human-readable line — the kind of summary a CLI tool or CI job prints. The empty-array case falls out naturally: zero errors means the success branch, even with zero results.',
    }),
    codeEx({
      slug: 'validate-order-challenge',
      skills: ['crud-validation', 'data-transformation'],
      title: 'Challenge: validate a whole order',
      prompt: code`
        Export \`validateOrder(order)\` for \`{ customer, items }\` where items is an array of \`{ sku, qty }\`. Collect ALL errors:
        - \`'customer required'\` when \`order.customer\` is not a non-empty string (after trim)
        - \`'items required'\` when \`items\` is missing or empty — if so, skip the per-item checks
        - per item at index i (in order): \`'item <i>: sku required'\` when sku is not a non-empty string; \`'item <i>: qty must be a positive integer'\` when qty is not an integer >= 1
        Return \`{ ok: true }\` or \`{ ok: false, errors }\`.
      `,
      difficulty: 3,
      starter: 'export function validateOrder(order) {\n  const errors = [];\n  // your code here\n}\n',
      solution: code`
        export function validateOrder(order) {
          const errors = [];
          if (typeof order.customer !== 'string' || order.customer.trim() === '') {
            errors.push('customer required');
          }
          if (!Array.isArray(order.items) || order.items.length === 0) {
            errors.push('items required');
          } else {
            order.items.forEach((item, i) => {
              if (typeof item.sku !== 'string' || item.sku.trim() === '') {
                errors.push(\`item \${i}: sku required\`);
              }
              if (!Number.isInteger(item.qty) || item.qty < 1) {
                errors.push(\`item \${i}: qty must be a positive integer\`);
              }
            });
          }
          return errors.length === 0 ? { ok: true } : { ok: false, errors };
        }
      `,
      tests: [
        { name: 'exports validateOrder', code: "assert.equal(typeof mod.validateOrder, 'function', 'export validateOrder');" },
        { name: 'valid order passes', code: "assert.deepStrictEqual(mod.validateOrder({ customer: 'Ada', items: [{ sku: 'A1', qty: 2 }] }), { ok: true });" },
        { name: 'collects top-level errors', code: "assert.deepStrictEqual(mod.validateOrder({ customer: '  ', items: [] }), { ok: false, errors: ['customer required', 'items required'] });" },
        { name: 'per-item errors carry the index', code: "const r = mod.validateOrder({ customer: 'Ada', items: [{ sku: '', qty: 0 }, { sku: 'B2', qty: 1 }] }); assert.deepStrictEqual(r, { ok: false, errors: ['item 0: sku required', 'item 0: qty must be a positive integer'] });" },
        { name: 'fractional qty rejected', code: "const r = mod.validateOrder({ customer: 'Ada', items: [{ sku: 'A1', qty: 1.5 }] }); assert.deepStrictEqual(r, { ok: false, errors: ['item 0: qty must be a positive integer'] });" },
        { name: 'missing items array', code: "const r = mod.validateOrder({ customer: 'Ada' }); assert.deepStrictEqual(r, { ok: false, errors: ['items required'] });" },
      ],
      hints: [
        'Two top-level checks first; only loop the items when the array check passed.',
        'Use `forEach` with its index parameter (or a classic for loop) to build the `item <i>:` prefix.',
        '`Number.isInteger(qty) && qty >= 1` is the positive-integer test; negate it for the error.',
      ],
      explanation:
        'Nested validation adds two real-world wrinkles: errors need *location* information (the index prefix) so the UI can point at the right row, and dependent checks must be skipped when their precondition failed — looping over a missing array would crash the validator itself. The else-branch guard is as much defensive coding as it is control flow.',
    }),
  ]
);

// ---------- Lesson: defensive-coding ----------

const defensiveLesson = lesson(
  'defensive-coding',
  'Guards, Assertions, and Fail-Fast',
  `
## Trust nothing at the boundary

Defensive code checks its inputs **at the edge** — where data enters from users, files, networks, or other teams' code — so the core logic can run without paranoia. Two complementary tools:

**Assertion helpers** fail fast on programmer errors:

\`\`\`js
function assertNonEmptyString(value, name) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(\`\${name} must be a non-empty string\`);
  }
  return value;
}

function createUser(username) {
  assertNonEmptyString(username, 'username');  // one line, reusable
  // ... everything below can trust username
}
\`\`\`

Line by line: the helper centralizes the check *and* the error message format, so every call site gets consistent, specific failures ("username must be a non-empty string" — which argument, what rule). Returning the value lets you validate inline: \`const u = assertNonEmptyString(input, 'username')\`.

**Fallback defaults** fail soft for optional data:

\`\`\`js
const limit = Math.min(Number.parseInt(query.limit, 10) || 20, 100);
\`\`\`

A missing or garbage \`limit\` becomes 20; a greedy \`limit=5000\` is capped at 100. Nobody crashes over a pagination parameter.

### Choosing

- Required invariant broken (caller bug) → **throw** via an assertion.
- Optional input missing/garbled (normal life) → **default and clamp**.

### Common mistakes

- \`value || fallback\` when \`0\` or \`''\` are valid — use \`??\` which only replaces \`null\`/\`undefined\`.
- Guarding deep in the core instead of once at the boundary — checks multiply and drift.
`,
  [
    quiz({
      slug: 'quiz-fail-fast',
      skills: ['crud-validation'],
      prompt: 'What does "fail fast" mean in practice?',
      options: [
        'Optimize error paths for speed',
        'Detect bad state at the earliest possible moment and throw there, instead of letting corrupt data travel onward',
        'Always return early with a default value',
        'Catch all exceptions as soon as they are thrown, so a bad value never stops the program from continuing with its work',
      ],
      answer: 1,
      explanation:
        'The further bad data travels from its source, the harder the bug is to trace — a missing field crashes three modules later with a baffling stack. Failing fast throws at the boundary, where the error message can still name the actual culprit.',
    }),
    quiz({
      slug: 'quiz-nullish-vs-or',
      skills: ['crud-validation'],
      prompt: 'A settings function uses `const volume = input || 50`. The user sets volume to `0`. What happens, and what is the fix?',
      options: [
        'volume is 0 as intended; no fix needed',
        'volume becomes 50 because `0` is falsy; use `input ?? 50`, which only replaces null/undefined',
        'It throws because 0 is invalid',
        'volume becomes NaN because `||` converts 0 to a number; use `Number(input)` instead of `||`',
      ],
      answer: 1,
      explanation:
        '`||` replaces every falsy value — `0`, `\'\'`, and `false` included — so the legitimate setting 0 is silently overridden. `??` (nullish coalescing) replaces only `null` and `undefined`, which is almost always what "use a default when missing" means.',
    }),
    quiz({
      slug: 'quiz-throw-or-default',
      prompt: 'Which situation calls for a thrown assertion rather than a fallback default?',
      options: [
        "A URL query string's `page` parameter is absent from a list request made by a user's browser",
        'A user left an optional "nickname" field blank',
        "An internal function documented as 'takes a user object' receives `undefined` from your own code",
        'A config file omits an optional `theme` key',
      ],
      answer: 2,
      explanation:
        "The first, second, and fourth are expected absences of *optional* data — default them. The third is a contract violation inside your own codebase: a bug. Defaulting would mask it; throwing immediately, with a message naming the parameter, surfaces it in development where it's cheap to fix.",
    }),
    quiz({
      slug: 'quiz-boundary',
      prompt: 'Where should input validation live in a well-factored program?',
      options: [
        'Sprinkled through every function that touches the data, to be safe, so each one double-checks all of its inputs before using them',
        'Once, at the boundary where untrusted data enters (request handler, form submit, file load) — the core then works with trusted values',
        'Only in the database layer',
        'Nowhere — TypeScript makes runtime validation unnecessary',
      ],
      answer: 1,
      explanation:
        'Validating once at the edge gives every inner function a clean contract: "I receive checked data." Re-checking everywhere bloats the code and the checks drift out of sync; checking nowhere lets garbage reach business logic. (Static types help but cannot validate values that arrive at runtime.)',
    }),
    outputEx({
      slug: 'output-guard-clauses',
      code: code`
        function shippingLabel(order) {
          if (!order) return 'no order';
          if (!order.address) return 'no address';
          return order.address.city + ', ' + order.address.zip;
        }
        console.log(shippingLabel(null));
        console.log(shippingLabel({ id: 1 }));
        console.log(shippingLabel({ id: 2, address: { city: 'Oslo', zip: '0150' } }));
      `,
      explanation:
        'Guard clauses peel off the bad shapes one at a time: `null` exits at the first guard, the address-less order at the second, and only a fully-formed order reaches the happy path. Without the guards, `order.address.city` on the second call would throw a TypeError.',
    }),
    outputEx({
      slug: 'output-nullish-defaults',
      skills: ['crud-validation'],
      difficulty: 2,
      code: code`
        function settings(input) {
          return {
            volume: input.volume ?? 50,
            theme: input.theme || 'light',
          };
        }
        console.log(JSON.stringify(settings({ volume: 0, theme: '' })));
        console.log(JSON.stringify(settings({})));
      `,
      hints: ['?? keeps 0; || replaces the empty string.'],
      explanation:
        "`volume: 0` survives `??` (it is not null/undefined) but `theme: ''` is falsy, so `||` swaps in 'light'. For the empty object both defaults apply. The mixed behavior in one function is exactly why you must choose the operator deliberately per field.",
    }),
    ...variants(
      [
        {
          slug: 'assert-non-empty-string',
          skills: ['crud-validation', 'error-handling'],
          fn: 'assertNonEmptyString',
          prompt: "Export `assertNonEmptyString(value, name)` that returns `value` when it is a string with non-whitespace content, and otherwise throws `new Error(`<name> must be a non-empty string`)` (e.g. `'title must be a non-empty string'`).",
          good: [{ args: ['hello', 'title'], expect: 'hello' }, { args: [' x ', 'sku'], expect: ' x ' }],
          bad: [
            { args: ['', 'title'], msg: 'title must be a non-empty string' },
            { args: ['   ', 'name'], msg: 'name must be a non-empty string' },
            { args: [42, 'label'], msg: 'label must be a non-empty string' },
          ],
          sol: code`
            export function assertNonEmptyString(value, name) {
              if (typeof value !== 'string' || value.trim() === '') {
                throw new Error(\`\${name} must be a non-empty string\`);
              }
              return value;
            }
          `,
          hints: ['Two failure conditions joined with ||: wrong type, or only whitespace.', 'Interpolate the `name` parameter into the message.'],
          why: 'Taking the parameter *name* as an argument is what makes the helper reusable: every call site gets a precise message without writing its own. Returning the value enables inline use: `const t = assertNonEmptyString(input, "title")`.',
        },
        {
          slug: 'assert-positive-int',
          skills: ['crud-validation', 'error-handling'],
          fn: 'assertPositiveInt',
          prompt: "Export `assertPositiveInt(value, name)` returning `value` when it is an integer >= 1, otherwise throwing `new Error(`<name> must be a positive integer`)`. Reject fractions, zero, negatives, and non-numbers.",
          good: [{ args: [1, 'page'], expect: 1 }, { args: [250, 'qty'], expect: 250 }],
          bad: [
            { args: [0, 'page'], msg: 'page must be a positive integer' },
            { args: [1.5, 'qty'], msg: 'qty must be a positive integer' },
            { args: ['3', 'count'], msg: 'count must be a positive integer' },
          ],
          sol: code`
            export function assertPositiveInt(value, name) {
              if (!Number.isInteger(value) || value < 1) {
                throw new Error(\`\${name} must be a positive integer\`);
              }
              return value;
            }
          `,
          hints: ["Two conditions: the value is an integer, and it is at least 1. Fractions and non-numbers must fail.", '`Number.isInteger` rejects fractions, NaN, and non-numbers in one call.'],
          why: "`Number.isInteger` is the workhorse: it is false for 1.5, NaN, Infinity, and the string '3' alike, so one check covers every bad case. Note the string '3' is rejected — assertions verify, they don't coerce; parsing belongs in a separate step.",
        },
        {
          slug: 'assert-one-of',
          skills: ['crud-validation'],
          fn: 'assertOneOf',
          prompt: "Export `assertOneOf(value, allowed, name)` returning `value` when the array `allowed` includes it, otherwise throwing `new Error(`<name> must be one of: <allowed joined with ', '>`)` — e.g. `assertOneOf('up', ['asc', 'desc'], 'sort')` throws `'sort must be one of: asc, desc'`.",
          good: [{ args: ['asc', ['asc', 'desc'], 'sort'], expect: 'asc' }, { args: [2, [1, 2, 3], 'level'], expect: 2 }],
          bad: [
            { args: ['up', ['asc', 'desc'], 'sort'], msg: 'sort must be one of: asc, desc' },
            { args: ['red', ['green', 'blue'], 'color'], msg: 'color must be one of: green, blue' },
          ],
          sol: code`
            export function assertOneOf(value, allowed, name) {
              if (!allowed.includes(value)) {
                throw new Error(\`\${name} must be one of: \${allowed.join(', ')}\`);
              }
              return value;
            }
          `,
          hints: ["Check membership in the allowed list; the error message lists every allowed value.", '`allowed.includes(value)` is the membership test; `allowed.join(", ")` builds the message.'],
          why: 'Enum-style inputs (sort orders, statuses, roles) deserve an error message that lists the legal values — the user of your API should never have to read source code to learn what "sort" accepts. The message is generated from the same array used for the check, so they can never drift apart.',
        },
        {
          slug: 'assert-array-of',
          skills: ['crud-validation'],
          fn: 'assertArray',
          prompt: "Export `assertArray(value, name)` returning `value` when `Array.isArray(value)` is true, otherwise throwing `new Error(`<name> must be an array`)`.",
          good: [{ args: [[1, 2], 'items'], expect: [1, 2] }, { args: [[], 'tags'], expect: [] }],
          bad: [
            { args: ['not array', 'items'], msg: 'items must be an array' },
            { args: [{ length: 2 }, 'rows'], msg: 'rows must be an array' },
          ],
          sol: code`
            export function assertArray(value, name) {
              if (!Array.isArray(value)) {
                throw new Error(\`\${name} must be an array\`);
              }
              return value;
            }
          `,
          hints: ["typeof says 'object' for arrays, so you need a dedicated array check.", '`Array.isArray` — remember `typeof []` is just "object".'],
          why: 'The array-like object `{ length: 2 }` in the tests is the reason `Array.isArray` exists: duck-typed checks like `value.length !== undefined` accept impostors that later break on `.map`. An empty array is still an array — emptiness is a separate rule if you need one.',
        },
        {
          slug: 'assert-max-length',
          fn: 'assertMaxLength',
          prompt: "Export `assertMaxLength(s, max, name)` returning `s` when `s.length <= max`, otherwise throwing `new Error(`<name> must be at most <max> characters`)` — e.g. `'bio must be at most 160 characters'`.",
          good: [{ args: ['hi', 10, 'bio'], expect: 'hi' }, { args: ['abcde', 5, 'title'], expect: 'abcde' }],
          bad: [
            { args: ['abcdef', 5, 'title'], msg: 'title must be at most 5 characters' },
            { args: ['xxxxxxxxxxx', 10, 'bio'], msg: 'bio must be at most 10 characters' },
          ],
          sol: code`
            export function assertMaxLength(s, max, name) {
              if (s.length > max) {
                throw new Error(\`\${name} must be at most \${max} characters\`);
              }
              return s;
            }
          `,
          hints: ["Exactly max characters is allowed; only longer strings throw.", 'The boundary is inclusive: exactly `max` characters passes.'],
          why: 'Length caps protect storage and UI alike, and the exact boundary (<= max passes) must be pinned by a test, because off-by-one disagreements between front-end and back-end validators are a perennial source of "but it worked in the form!" bugs. Interpolating both name and max keeps the message self-explanatory.',
        },
      ],
      (p) => throwEx(p)
    ),
    fnEx({
      slug: 'get-or-default',
      title: 'Default only when missing',
      prompt:
        "Export `getOrDefault(obj, key, fallback)` returning `obj[key]` unless that value is `null` or `undefined`, in which case return `fallback`. Falsy-but-present values like `0`, `''`, and `false` must be returned as-is.",
      fn: 'getOrDefault',
      cases: [
        { args: [{ a: 5 }, 'a', 1], expect: 5 },
        { args: [{ a: 0 }, 'a', 1], expect: 0 },
        { args: [{ a: '' }, 'a', 'x'], expect: '' },
        { args: [{}, 'a', 1], expect: 1 },
        { args: [{ a: null }, 'a', 9], expect: 9 },
      ],
      starter: 'export function getOrDefault(obj, key, fallback) {\n  // your code here\n}\n',
      solution: 'export function getOrDefault(obj, key, fallback) {\n  return obj[key] ?? fallback;\n}',
      hints: ['One `??` does it. `||` would fail three of the test cases.'],
      explanation:
        "`??` implements precisely \"missing means null or undefined\": `0`, `''`, and `false` are real values a user may have chosen, and clobbering them with `||` is one of the most common production bugs (volume 0 jumping back to 50, unchecked checkboxes re-checking themselves).",
    }),
    fnEx({
      slug: 'safe-get-path',
      skills: ['crud-validation'],
      title: 'Safe nested lookup',
      prompt:
        "Export `safeGet(obj, path, fallback)` where `path` is a dot string like `'user.address.city'`. Walk the object one key at a time; if any step is `null`/`undefined`, return `fallback`. Return the found value otherwise (even if falsy).",
      fn: 'safeGet',
      cases: [
        { args: [{ user: { address: { city: 'Oslo' } } }, 'user.address.city', 'unknown'], expect: 'Oslo' },
        { args: [{ user: {} }, 'user.address.city', 'unknown'], expect: 'unknown' },
        { args: [{}, 'a.b', null], expect: null },
        { args: [{ a: { b: 0 } }, 'a.b', 9], expect: 0 },
      ],
      starter: 'export function safeGet(obj, path, fallback) {\n  // your code here\n}\n',
      solution: code`
        export function safeGet(obj, path, fallback) {
          let current = obj;
          for (const key of path.split('.')) {
            if (current === null || current === undefined) return fallback;
            current = current[key];
          }
          return current ?? fallback;
        }
      `,
      hints: [
        "Split the path on '.' and walk with a `current` variable.",
        'Check current for null/undefined BEFORE indexing into it each step.',
      ],
      explanation:
        'This re-implements optional chaining for dynamic paths: each hop first confirms the current node exists, because indexing into `undefined` throws. The final `?? fallback` also covers a path that resolves to `undefined` — while preserving legitimate falsy leaf values like `0` (pinned by the last test).',
    }),
    fnEx({
      slug: 'with-defaults',
      skills: ['crud-validation'],
      title: 'Merge config over defaults',
      prompt:
        "Export `withDefaults(config, defaults)` returning a new object where every key from `defaults` is present, but values from `config` win when the key exists there. Neither input may be mutated. E.g. `withDefaults({theme:'dark'}, {theme:'light', fontSize:14})` → `{theme:'dark', fontSize:14}`.",
      fn: 'withDefaults',
      cases: [
        { args: [{ theme: 'dark' }, { theme: 'light', fontSize: 14 }], expect: { theme: 'dark', fontSize: 14 } },
        { args: [{}, { a: 1, b: 2 }], expect: { a: 1, b: 2 } },
        { args: [{ volume: 0 }, { volume: 50 }], expect: { volume: 0 } },
      ],
      starter: 'export function withDefaults(config, defaults) {\n  // your code here\n}\n',
      solution: 'export function withDefaults(config, defaults) {\n  return { ...defaults, ...config };\n}',
      hints: ["Build a new object where config values override defaults; neither input changes.", 'Spread the defaults first, then the config — later spreads overwrite earlier keys.'],
      explanation:
        'Spread order encodes precedence: defaults lay the base, config overwrites. The `volume: 0` test confirms this merge is presence-based, not truthiness-based — a user-chosen falsy value survives, which hand-rolled `config.volume || defaults.volume` logic would break.',
    }),
    fnEx({
      slug: 'sanitize-sort',
      skills: ['crud-validation'],
      title: 'Allowlist a sort field',
      prompt:
        "Export `sanitizeSort(field, allowed, fallback)` returning `field` when the array `allowed` includes it, else `fallback`. (This is how endpoints keep `?sort=` from reaching the database unchecked.)",
      fn: 'sanitizeSort',
      cases: [
        { args: ['createdAt', ['createdAt', 'title'], 'createdAt'], expect: 'createdAt' },
        { args: ['title', ['createdAt', 'title'], 'createdAt'], expect: 'title' },
        { args: ['password; DROP TABLE', ['createdAt', 'title'], 'createdAt'], expect: 'createdAt' },
      ],
      starter: 'export function sanitizeSort(field, allowed, fallback) {\n  // your code here\n}\n',
      solution: 'export function sanitizeSort(field, allowed, fallback) {\n  return allowed.includes(field) ? field : fallback;\n}',
      hints: ["Only values on the allow-list pass; anything else becomes the fallback.", 'Membership check with `.includes`, ternary to the fallback.'],
      explanation:
        'An allowlist is the only safe shape for values that end up inside a query: you enumerate what IS legal rather than trying to blacklist what isn’t. Anything unexpected — typos and injection attempts alike — silently degrades to the safe default.',
    }),
    fnEx({
      slug: 'safe-ratio',
      title: 'Division that cannot blow up',
      prompt:
        'Export `safeRatio(part, whole)` returning `part / whole`, except when `whole` is `0`: return `0` instead (dashboards prefer a flat 0% over NaN/Infinity for an empty denominator).',
      fn: 'safeRatio',
      cases: [
        { args: [1, 4], expect: 0.25 },
        { args: [5, 0], expect: 0 },
        { args: [0, 0], expect: 0 },
        { args: [0, 10], expect: 0 },
      ],
      starter: 'export function safeRatio(part, whole) {\n  // your code here\n}\n',
      solution: 'export function safeRatio(part, whole) {\n  return whole === 0 ? 0 : part / whole;\n}',
      hints: ["Dividing by zero gives Infinity or NaN, so handle that denominator before dividing.", 'One guard on the denominator.'],
      explanation:
        'Compare with `percentOf` from the first lesson, which *threw* on a zero denominator: here the context (a metrics display) makes 0 a sensible answer, so we fail soft. The same mathematical edge case gets opposite treatments depending on who consumes the result — that judgment call is the heart of defensive coding.',
    }),
    codeEx({
      slug: 'require-fields',
      skills: ['crud-validation'],
      title: 'Require fields, report all',
      prompt:
        "Export `requireFields(obj, fields)` that checks every name in `fields` is present on `obj` and not `null`/`undefined`. If any are missing, throw ONE `Error` whose message is `'missing fields: '` + the missing names joined with `', '`. Return `obj` when all present.",
      starter: 'export function requireFields(obj, fields) {\n  // your code here\n}\n',
      solution: code`
        export function requireFields(obj, fields) {
          const missing = fields.filter((f) => obj[f] === null || obj[f] === undefined);
          if (missing.length > 0) {
            throw new Error(\`missing fields: \${missing.join(', ')}\`);
          }
          return obj;
        }
      `,
      tests: [
        { name: 'exports requireFields', code: "assert.equal(typeof mod.requireFields, 'function', 'export requireFields');" },
        { name: 'returns obj when complete', code: "const o = { a: 1, b: 0 }; assert.equal(mod.requireFields(o, ['a', 'b']), o);" },
        { name: 'falsy-but-present values pass', code: "assert.doesNotThrow(() => mod.requireFields({ a: 0, b: '', c: false }, ['a', 'b', 'c']));" },
        { name: 'lists every missing field', code: "assert.throws(() => mod.requireFields({ a: 1 }, ['a', 'b', 'c']), /missing fields: b, c/);" },
        { name: 'null counts as missing', code: "assert.throws(() => mod.requireFields({ a: null }, ['a']), /missing fields: a/);" },
      ],
      hints: [
        'filter the fields down to the missing ones first.',
        'Throw once with the joined list — not inside the loop.',
      ],
      explanation:
        'This merges the two lesson threads: fail fast (throw — a missing required field is a contract violation) but collect first (one error naming *every* missing field). Throwing inside the loop would report only the first gap; the filter-then-throw shape reports the full repair list.',
    }),
    fnEx({
      slug: 'clamp-limit',
      reviewOf: 'errors-modules/errors/defensive-coding/pagination-challenge',
      skills: ['crud-validation', 'pagination'],
      title: 'Clamp a page size',
      prompt:
        'Export `normalizeLimit(limit)` for a list endpoint: if `limit` is not an integer, return `20` (the default); otherwise clamp it to the range 1..100 (below 1 → 1, above 100 → 100).',
      fn: 'normalizeLimit',
      cases: [
        { args: [50], expect: 50 },
        { args: [0], expect: 1 },
        { args: [5000], expect: 100 },
        { args: ['abc'], expect: 20 },
        { args: [2.5], expect: 20 },
        { args: [null], expect: 20 },
      ],
      starter: 'export function normalizeLimit(limit) {\n  // your code here\n}\n',
      solution: code`
        export function normalizeLimit(limit) {
          if (!Number.isInteger(limit)) return 20;
          return Math.min(100, Math.max(1, limit));
        }
      `,
      hints: ["First decide whether the input is usable at all, then keep it inside the allowed range.", 'Type check first (default), then the Math.min/Math.max clamp sandwich.'],
      explanation:
        'A pagination limit is the canonical fail-soft input: garbage gets the default, extremes get clamped, and no request ever crashes or dumps a million rows. `Math.min(100, Math.max(1, n))` is the standard clamp idiom — floor applied first, then ceiling.',
    }),
    fnEx({
      slug: 'coerce-flag',
      skills: ['crud-validation'],
      title: 'Parse a boolean-ish flag',
      prompt:
        "Query strings deliver booleans as text. Export `parseFlag(v, fallback)`: return `true` for `'true'` and `'1'`, `false` for `'false'` and `'0'`, and `fallback` for anything else (including real booleans not being passed — inputs are strings or absent).",
      fn: 'parseFlag',
      cases: [
        { args: ['true', false], expect: true },
        { args: ['1', false], expect: true },
        { args: ['false', true], expect: false },
        { args: ['0', true], expect: false },
        { args: ['yes', false], expect: false },
        { args: [null, true], expect: true },
      ],
      starter: 'export function parseFlag(v, fallback) {\n  // your code here\n}\n',
      solution: code`
        export function parseFlag(v, fallback) {
          if (v === 'true' || v === '1') return true;
          if (v === 'false' || v === '0') return false;
          return fallback;
        }
      `,
      hints: ["Only four exact strings have a meaning; everything else gets the fallback.", "Exact string comparisons — do NOT use Boolean(v), which is true for every non-empty string (including 'false')."],
      explanation:
        "The trap this guards against: `Boolean('false')` is `true`, because any non-empty string is truthy. Boundary code must translate the *textual* protocol explicitly — recognized spellings map to real booleans, everything else falls back rather than being misread.",
    }),
    codeEx({
      slug: 'pagination-challenge',
      skills: ['crud-validation', 'pagination'],
      title: 'Challenge: defensive pagination',
      prompt: code`
        Export \`buildPagination(query)\` where \`query\` is an object of raw string values (possibly missing keys). Produce \`{ page, limit, offset }\`:
        - \`page\`: parse \`query.page\` with \`Number.parseInt(s, 10)\` — not an integer >= 1 (or missing) → default \`1\`
        - \`limit\`: parse \`query.limit\` the same way — invalid/missing → default \`20\`, then clamp to 1..100
        - \`offset\`: \`(page - 1) * limit\`
        Never throw, whatever the input (missing keys, garbage text, negative numbers).
      `,
      difficulty: 3,
      starter: 'export function buildPagination(query) {\n  // your code here\n}\n',
      solution: code`
        export function buildPagination(query) {
          const rawPage = Number.parseInt(query.page, 10);
          const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
          const rawLimit = Number.parseInt(query.limit, 10);
          const limit = Number.isInteger(rawLimit)
            ? Math.min(100, Math.max(1, rawLimit))
            : 20;
          return { page, limit, offset: (page - 1) * limit };
        }
      `,
      tests: [
        { name: 'exports buildPagination', code: "assert.equal(typeof mod.buildPagination, 'function', 'export buildPagination');" },
        { name: 'happy path', code: "assert.deepStrictEqual(mod.buildPagination({ page: '3', limit: '25' }), { page: 3, limit: 25, offset: 50 });" },
        { name: 'all defaults on empty query', code: "assert.deepStrictEqual(mod.buildPagination({}), { page: 1, limit: 20, offset: 0 });" },
        { name: 'garbage falls back', code: "assert.deepStrictEqual(mod.buildPagination({ page: 'abc', limit: 'xyz' }), { page: 1, limit: 20, offset: 0 });" },
        { name: 'limit clamped high and low', code: "assert.equal(mod.buildPagination({ limit: '5000' }).limit, 100); assert.equal(mod.buildPagination({ limit: '0' }).limit, 1);" },
        { name: 'negative page defaults to 1', code: "assert.deepStrictEqual(mod.buildPagination({ page: '-2', limit: '10' }), { page: 1, limit: 10, offset: 0 });" },
      ],
      hints: [
        'parseInt of undefined gives NaN — one Number.isInteger check covers missing and garbage alike.',
        'page validates (>= 1) but does not clamp high; limit clamps both ends.',
        'Compute offset last, from the already-sanitized values.',
      ],
      explanation:
        "Every list endpoint ships this function. The design decision worth noticing: nothing here throws, because a URL is user-editable and typos are routine — the endpoint serves page 1 rather than erroring. Contrast with `requireFields`, where missing data meant a programmer bug. Same toolbox, opposite policies, chosen per situation. `offset` derives from the sanitized values, so it's automatically safe.",
    }),
  ]
);

export default module_('errors', 'Errors & Defensive Code', [
  warmupLesson,
  throwingLesson,
  customErrorsLesson,
  validationLesson,
  // write-the-test drills close out the defensive-coding lesson
  { ...defensiveLesson, exercises: [...defensiveLesson.exercises, ...testWritingDrills] },
]);
