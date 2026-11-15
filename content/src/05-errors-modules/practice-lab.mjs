import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Errors, Modules & Defensive Code: the whole course reviewed through
// flashcards, Parsons problems, fill-in, spot-the-bug, matching, and worked examples.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course: throwing and catching, custom error classes, result objects, defensive guards, modules, closures, dates, regex, and error handling at scale. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *When does a \`finally\` block run?*

1. Commit to an answer first, for example "only when the \`try\` throws".
2. Flip: it runs **always**, after success, after a caught or uncaught throw, and even after a \`return\` inside \`try\`.
3. Your answer was wrong, so press **Again**. A wrong guess followed by the correction is one of the strongest ways to learn.

Next time the card appears, try to say the full list: success, caught throw, uncaught throw, early return.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Studying the deck in one long sitting. Short daily reviews beat one marathon.
`, [
  flashcard({ slug: 'card-throw-stops', front: 'What happens to a function the moment it executes `throw`?', back: 'It stops immediately. Control unwinds up the call stack, skipping every remaining statement, until a `catch` intercepts the error. If nothing catches it, the program reports an uncaught exception.', explanation: 'A throw is an exit, not a warning. No line after it in the same block runs.', skills: ['error-handling'] }),
  flashcard({ slug: 'card-finally-runs', front: 'When does a `finally` block run?', back: 'Always: after the `try` succeeds, after a caught or uncaught throw, and even after a `return` inside `try` or `catch`.', explanation: 'That guarantee makes `finally` the right place for cleanup such as releasing a lock or closing a connection.', skills: ['error-handling'] }),
  flashcard({ slug: 'card-throw-error-object', front: 'Why throw `new Error("msg")` instead of a bare string?', back: 'An `Error` object captures a stack trace and has a standard `.message`. Handlers that read `err.message` or check `err instanceof Error` break when a string is thrown.', explanation: 'JavaScript lets you throw anything, but only Error objects carry the information tools and handlers expect.' }),
  flashcard({ slug: 'card-uncaught-node', front: 'What happens in Node.js when an error is thrown and nothing in the call stack catches it?', back: 'The process prints the error and stack trace and exits with a non-zero code. For a server, that is a crash.', explanation: 'This is why frameworks install one top-level handler that logs the error and answers with a 500 instead of dying.' }),
  flashcard({ slug: 'card-return-await', front: 'Inside `try`, why write `return await promise` instead of `return promise`?', back: 'Without `await`, the function returns the promise before it settles, so a rejection happens after the `try` has finished and the `catch` never sees it.', explanation: '`await` turns the rejection back into a thrown error while you are still inside the `try` block.', skills: ['async-control-flow', 'error-handling'] }),
  flashcard({ slug: 'card-super-message', front: 'In `class NotFoundError extends Error`, what does `super(message)` do?', back: 'It runs the built-in `Error` constructor, which sets `.message` and captures the stack trace. You must call it before touching `this`, or you get a ReferenceError.', explanation: 'In a derived class, `this` does not exist until the parent constructor has run.' }),
  flashcard({ slug: 'card-error-name', front: 'Why set `this.name = "NotFoundError"` in a custom error class?', back: 'The default `name` is `"Error"`. Setting it makes logs and stack traces read `NotFoundError: user 7 not found`, so you can tell error types apart at a glance.', explanation: 'The name is for humans reading logs; `instanceof` and `code` are for code.' }),
  flashcard({ slug: 'card-error-code', front: 'Why give errors a stable `code` such as `"NOT_FOUND"` when the message already explains the problem?', back: 'Messages are for humans and get reworded. A code is a machine-readable contract that clients and handlers can branch on safely, even across a network.', explanation: 'Branching on message text breaks the first time someone edits the wording.', skills: ['error-contracts'] }),
  flashcard({ slug: 'card-rethrow', front: 'A `catch` block only knows how to handle `NotFoundError`. What should it do with every other error?', back: 'Rethrow it with `throw err`. Swallowing errors you do not understand hides real failures such as a database outage.', explanation: 'Handle what you can, and let everything else keep propagating to a layer that can deal with it.', skills: ['error-handling'] }),
  flashcard({ slug: 'card-instanceof-chain', front: 'If `ValidationError extends Error`, is a `ValidationError` instance also `instanceof Error`?', back: 'Yes. `instanceof` walks the whole prototype chain, so an instance of a subclass is an instance of every ancestor class too.', explanation: 'That is what lets generic code log any error while specific handlers match the subclass.' }),
  flashcard({ slug: 'card-result-shape', front: 'What two shapes does a result object take?', back: '`{ ok: true, value }` on success and `{ ok: false, error }` on failure. The shared `ok` field lets the caller branch with a plain `if`.', explanation: 'The discriminating `ok` field is what tells each branch which other fields exist.', skills: ['error-handling'] }),
  flashcard({ slug: 'card-throw-vs-result', front: 'Rule of thumb: when do you throw, and when do you return a result object?', back: 'Throw for programmer mistakes and broken invariants (fail fast). Return result objects for expected, user-facing failures such as bad form input, especially when you want to report several at once.', explanation: 'Result objects let a validator collect every problem; a throw stops at the first one.', skills: ['error-handling', 'crud-validation'] }),
  flashcard({ slug: 'card-nullish', front: 'What is the difference between `value || 50` and `value ?? 50`?', back: '`||` replaces every falsy value, including `0`, `""`, and `false`. `??` replaces only `null` and `undefined`, so a real `0` survives.', explanation: 'Use `??` when the default should apply only when a value is missing.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-fail-fast', front: 'What does "fail fast at the boundary" mean?', back: 'Check data where it enters your code (user input, files, network) and throw right there, with a message naming the culprit, instead of letting bad data travel deeper.', explanation: 'The further bad data travels, the more confusing the eventual crash and stack trace become.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-named-vs-default', front: 'How do you import a named export versus a default export?', back: 'Named: inside braces with the exact exported name, `import { double } from "./math.js"`. Default: bare, under any local name, `import square from "./math.js"`.', explanation: 'Named imports bind by name; the default binds by position, so its local name is your choice.', skills: ['modules'] }),
  flashcard({ slug: 'card-namespace-default', front: 'After `import * as math from "./math.js"`, where is the default export?', back: 'On the namespace object under the key `default`: `math.default(3)`.', explanation: 'A namespace import bundles every export into one object, and the default export is stored as `default`.', skills: ['modules'] }),
  flashcard({ slug: 'card-live-bindings', front: 'Are ES module imports copies of the exported values?', back: 'No. They are **live bindings**: if the exporting module changes the variable, importers see the new value. Importers cannot reassign an imported binding.', explanation: 'An import is a read-only view of the original variable, not a snapshot.', skills: ['modules'] }),
  flashcard({ slug: 'card-closure', front: 'What is a closure, and why does it give truly private state?', back: 'A function together with the variables in scope where it was defined. Those variables stay alive with the function, and code outside can only reach them through the functions you return.', explanation: 'Unlike an `_underscore` property, a closed-over variable has no name outside its scope.', skills: ['closures'] }),
  flashcard({ slug: 'card-factory-instances', front: 'Why do two calls to `makeCounter()` produce independent counters?', back: 'Each call creates a fresh scope with its own `count` variable, and each returned function closes over its own copy.', explanation: 'Scopes are created per call, not per function definition.', skills: ['closures'] }),
  flashcard({ slug: 'card-utc-month', front: 'What does `new Date("2024-03-15T00:00:00Z").getUTCMonth()` return?', back: '`2`. Months are 0-indexed (January is 0), while days of the month start at 1.', explanation: 'Add 1 when you display a month number, and index a names array directly with the 0-based month.', skills: ['timestamps'] }),
  flashcard({ slug: 'card-inject-now', front: 'Why should a function like `isOverdue` take the current time as a parameter instead of calling `Date.now()`?', back: 'A hidden clock read gives different answers on different days, so tests flake and bugs cannot be replayed. Passing "now" in makes the function pure and deterministic.', explanation: 'This is dependency injection in its smallest form: the caller, or the test, controls time.', skills: ['timestamps', 'testing'] }),
  flashcard({ slug: 'card-regex-anchors', front: 'Why does `/\\d+/.test("item42")` return `true`, and how do you require only digits?', back: 'Without anchors a pattern matches anywhere in the string. Use `/^\\d+$/` so the digits must run from the start (`^`) to the end (`$`).', explanation: 'Forgotten anchors are the most common bug in validation regexes.', skills: ['regex-basics'] }),
  flashcard({ slug: 'card-retryable', front: 'Which failures are worth retrying, and which are not?', back: 'Retry transient failures such as timeouts, 429, 502, 503, and 504. Never retry permanent ones such as validation errors or 400s; they fail the same way every time.', explanation: 'Retrying a permanent failure wastes capacity and can turn an outage into a retry storm.', skills: ['reliability'] }),
  flashcard({ slug: 'card-backoff', front: 'What is exponential backoff?', back: 'Waiting longer after each failed attempt, for example 100 ms, 200 ms, 400 ms, usually with a cap. It gives a struggling dependency room to recover.', explanation: 'Instant retries from many clients multiply the load on a service that is already failing.', skills: ['reliability'] }),
  flashcard({ slug: 'card-circuit-breaker', front: 'What does a circuit breaker do?', back: 'It counts recent failures in a closure and, after too many, stops calling the dependency for a cooldown period, failing fast instead. After the cooldown it lets a trial call through.', explanation: 'It is the closure pattern from this course applied to reliability.', skills: ['reliability', 'closures'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **program structure**: which guard runs first, what belongs inside \`try\` versus \`catch\` or \`finally\`, and where the function returns.

Some problems include **distractors**: plausible lines that do not belong. Leave them out. In this course the distractors are usually the classic mistakes: throwing a string, forgetting \`await\`, or putting cleanup in the wrong place.

### Worked example

Goal: \`readConfig(text)\` parses JSON and returns \`{}\` if parsing fails. Scrambled:

\`\`\`js
  } catch {
function readConfig(text) {
    return {};
  try {
}
    return JSON.parse(text);
  }
\`\`\`

Reasoning: the signature comes first and the final \`}\` last. The risky call, \`JSON.parse\`, must sit inside \`try\`, so \`try {\` comes next, then the parse. \`} catch {\` closes the \`try\` and opens the handler, which returns the fallback. Then \`  }\` closes the \`catch\`. The indentation tells you how deeply each line is nested.

### Common mistakes

- Ignoring indentation. It is a strong hint about nesting.
- Putting cleanup after the \`try\`/\`catch\` instead of in \`finally\`. It is skipped when an error propagates.
- Picking a distractor that "almost works", such as \`return fn()\` without \`await\` inside \`try\`.
`, [
  parsonsEx({
    slug: 'parsons-guarded-divide', title: 'Guarded division', difficulty: 1,
    prompt: 'Arrange the lines into `divide(a, b)`, which throws an Error when `b` is 0 and otherwise returns `a / b`.',
    lines: ['function divide(a, b) {', '  if (b === 0) {', '    throw new Error("division by zero");', '  }', '  return a / b;', '}'],
    distractors: ['    throw "division by zero";'],
    hints: ['The guard comes before the normal path.', 'Two throw lines are offered. Only one gives handlers a `.message` and a stack trace.'],
    explanation: 'The guard throws before any math happens, so the final `return` only runs for a valid divisor. The distractor throws a bare string, which has no stack trace and no `.message`.',
    skills: ['error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-parse-or-fallback', title: 'Parse with a fallback', difficulty: 1,
    prompt: 'Arrange the lines into `parseOr(text, fallback)`: return the parsed JSON, or `fallback` if `JSON.parse` throws.',
    lines: ['function parseOr(text, fallback) {', '  try {', '    return JSON.parse(text);', '  } catch {', '    return fallback;', '  }', '}'],
    hints: ['The call that can throw belongs inside `try`.'],
    explanation: '`JSON.parse` is the risky call, so it goes inside `try`. If it throws, control jumps to `catch`, which returns the fallback. An optional catch binding (`catch {` with no parameter) is fine when you do not need the error.',
    skills: ['error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-finally-release', title: 'Cleanup in finally',
    prompt: 'Arrange the lines into `withLock(lock, fn)`: acquire the lock, return the result of `fn()`, and release the lock whether `fn` succeeds or throws.',
    lines: ['function withLock(lock, fn) {', '  lock.acquire();', '  try {', '    return fn();', '  } finally {', '    lock.release();', '  }', '}'],
    distractors: ['  lock.release();'],
    hints: ['Which block runs on success and on failure?', 'A release placed after the `try` never runs, because `return fn()` leaves the function first.'],
    explanation: '`finally` runs after the `return` value is computed and also when `fn` throws, so the lock is always released. The distractor, an unindented release after the block, would be unreachable on success and skipped on failure.',
    skills: ['error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-custom-error-class', title: 'A custom error class',
    prompt: 'Arrange the lines into a `NotFoundError` class whose message is like `"user 7 not found"` and whose `name` is `"NotFoundError"`.',
    lines: ['class NotFoundError extends Error {', '  constructor(resource, id) {', '    super(`${resource} ${id} not found`);', '    this.name = "NotFoundError";', '  }', '}'],
    distractors: ['    super();'],
    hints: ['`this` is not usable until the parent constructor has run.', 'The message must be passed to the parent constructor.'],
    explanation: '`super(message)` must run first: it creates `this` and sets `.message`. Only then can you assign `this.name`. Calling `super()` with no argument would leave the message empty.',
  }),
  parsonsEx({
    slug: 'parsons-handle-or-rethrow', title: 'Handle or rethrow',
    prompt: 'Arrange the lines into `handle(err)`: turn a `NotFoundError` into `{ status: 404, code: err.code }`, and rethrow any other error unchanged.',
    lines: ['function handle(err) {', '  if (err instanceof NotFoundError) {', '    return { status: 404, code: err.code };', '  }', '  throw err;', '}'],
    distractors: ['  return { status: 404, code: "NOT_FOUND" };'],
    hints: ['The specific case goes inside the `if`.', 'Anything that is not a NotFoundError must keep propagating.'],
    explanation: 'The `instanceof` check handles the one error type this function understands, and `throw err` passes everything else on. The distractor would turn every unknown failure into a 404, hiding real bugs.',
    skills: ['error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-collect-errors', title: 'Collect every error',
    prompt: 'Arrange the lines into `validateSignup(form)`. Report every problem in field order (username first, then email) as `{ ok: false, errors }`, or return `{ ok: true }`.',
    lines: ['function validateSignup(form) {', '  const errors = [];', '  if (!form.username) errors.push("username required");', '  if (!form.email.includes("@")) errors.push("email invalid");', '  return errors.length ? { ok: false, errors } : { ok: true };', '}'],
    hints: ['The array must exist before anything is pushed into it.', 'The prompt fixes the order of the two checks.'],
    explanation: 'A collecting validator never stops early: each check pushes its message, and only the final line decides the result. That is how a form can show every bad field at once instead of one per submit.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-map-result', title: 'Transform only successes', difficulty: 1,
    prompt: 'Arrange the lines into `mapResult(r, fn)`: pass failures through untouched, and apply `fn` to the value of a success, keeping the result shape.',
    lines: ['function mapResult(r, fn) {', '  if (!r.ok) return r;', '  return { ok: true, value: fn(r.value) };', '}'],
    distractors: ['  return fn(r.value);'],
    hints: ['The result must still be a result object.'],
    explanation: 'A failure is returned as-is so its error survives. A success is rewrapped as `{ ok: true, value }`. The distractor returns a bare value, so callers checking `.ok` would break.',
    skills: ['error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-assert-helper', title: 'An assertion helper',
    prompt: 'Arrange the lines into `assertNonEmptyString(value, name)`, which throws `"<name> must be a non-empty string"` for bad input and returns the value otherwise.',
    lines: ['function assertNonEmptyString(value, name) {', '  if (typeof value !== "string" || value.trim() === "") {', '    throw new Error(`${name} must be a non-empty string`);', '  }', '  return value;', '}'],
    hints: ['Returning the value lets callers validate inline.'],
    explanation: 'The guard checks the type first, so `.trim()` is only called on strings thanks to short-circuit `||`. Returning `value` lets you write `const u = assertNonEmptyString(input, "username")`.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-page-size', title: 'Clamp a page size',
    prompt: 'Arrange the lines into `pageSize(raw)`: parse `raw` as an integer, use 20 when it is missing, garbage, or below 1, and cap it at 100.',
    lines: ['function pageSize(raw) {', '  const n = Number.parseInt(raw, 10);', '  if (Number.isNaN(n) || n < 1) return 20;', '  return Math.min(n, 100);', '}'],
    distractors: ['  return Math.max(n, 100);'],
    hints: ['Which of `Math.min` and `Math.max` puts a ceiling on a number?'],
    explanation: 'Bad or missing input falls back to 20 instead of throwing, because users edit URLs. `Math.min(n, 100)` caps greedy values. `Math.max` would do the opposite and force every page to at least 100.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-counter-factory', title: 'Counter factory', difficulty: 1,
    prompt: 'Arrange the lines into `makeCounter(start)`, which returns a function that adds 1 to a private count and returns the new count.',
    lines: ['function makeCounter(start) {', '  let count = start;', '  return function next() {', '    count += 1;', '    return count;', '  };', '}'],
    distractors: ['  const count = start;'],
    hints: ['The private variable is reassigned on every call.'],
    explanation: '`count` lives in the factory scope, so each `makeCounter` call gets its own. It must be `let` because `count += 1` reassigns it; the `const` distractor would throw on the first call.',
    skills: ['closures'],
  }),
  parsonsEx({
    slug: 'parsons-once', title: 'Run only once',
    prompt: 'Arrange the lines into `once(fn)`: the returned function calls `fn` the first time and returns that same result on every later call.',
    lines: ['function once(fn) {', '  let cache = null;', '  return (...args) => {', '    if (cache === null) cache = { value: fn(...args) };', '    return cache.value;', '  };', '}'],
    hints: ['The state must survive between calls, so it lives outside the returned function.'],
    explanation: 'The `cache` variable is closed over, so it persists across calls. Wrapping the result in `{ value }` means even a result of `null` or `undefined` is remembered.',
    skills: ['closures'],
  }),
  parsonsEx({
    slug: 'parsons-memoize', title: 'Memoize a function',
    prompt: 'Arrange the lines into `memoize(fn)` for one-argument functions: compute `fn(key)` once per key and reuse the cached value afterward.',
    lines: ['function memoize(fn) {', '  const cache = new Map();', '  return (key) => {', '    if (!cache.has(key)) {', '      cache.set(key, fn(key));', '    }', '    return cache.get(key);', '  };', '}'],
    distractors: ['    const cache = new Map();'],
    hints: ['If the Map is created inside the returned function, what happens on every call?'],
    explanation: 'The Map is created once, in the outer scope, and every call shares it. The distractor creates a fresh Map on each call, so nothing would ever be cached.',
    skills: ['closures', 'memoization'],
  }),
  parsonsEx({
    slug: 'parsons-add-days', title: 'Add days to a date',
    prompt: 'Arrange the lines into `addDays(iso, days)`, which returns the `YYYY-MM-DD` date that many days after `iso` (a UTC ISO string).',
    lines: ['const MS_PER_DAY = 86400000;', 'function addDays(iso, days) {', '  const d = new Date(iso);', '  const later = new Date(d.getTime() + days * MS_PER_DAY);', '  return later.toISOString().slice(0, 10);', '}'],
    distractors: ['  const later = new Date(d.getTime() + days);'],
    hints: ['Date math happens in milliseconds.'],
    explanation: '`getTime()` is milliseconds since the epoch, so days must be converted with `MS_PER_DAY`. The distractor adds a few milliseconds, not days. `toISOString().slice(0, 10)` keeps the date part.',
    skills: ['date-math'],
  }),
  parsonsEx({
    slug: 'parsons-id-from-slug', title: 'Extract an id with a capture group',
    prompt: 'Arrange the lines into `idFromSlug(slug)`: return the trailing digits as a number (`"v2-post-123"` gives `123`), or `null` when there are none.',
    lines: ['function idFromSlug(slug) {', '  const m = slug.match(/(\\d+)$/);', '  if (m === null) return null;', '  return Number(m[1]);', '}'],
    distractors: ['  const m = slug.match(/(\\d+)/);'],
    hints: ['"Trailing" means the digits must be at the end of the string.', '`match` returns `null` when nothing matches.'],
    explanation: 'The `$` anchor ties the digits to the end, so `"v2-post-123"` captures `123`, not `2`. The null check must come before reading `m[1]`, or a slug without digits would throw a TypeError.',
    skills: ['regex-basics'],
  }),
  parsonsEx({
    slug: 'parsons-retry-backoff', title: 'Retry with backoff',
    prompt: 'Arrange the lines into `retry(fn, maxAttempts, sleep)`: call the async `fn`; on failure wait `100 * 2 ** (attempt - 1)` ms and try again, rethrowing the error after the last attempt.',
    lines: ['async function retry(fn, maxAttempts, sleep) {', '  for (let attempt = 1; ; attempt++) {', '    try {', '      return await fn();', '    } catch (err) {', '      if (attempt === maxAttempts) throw err;', '      await sleep(100 * 2 ** (attempt - 1));', '    }', '  }', '}'],
    distractors: ['      return fn();'],
    hints: ['A rejection is only caught here if it happens while still inside `try`.', 'Check for the last attempt before sleeping.'],
    explanation: '`return await fn()` turns a rejection into a catchable error inside `try`. The catch gives up on the last attempt by rethrowing the real error, otherwise it backs off: 100, 200, 400 ms. Without `await`, the rejection would escape the `catch`.',
    skills: ['reliability', 'async-control-flow'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. Each blank is one decision: a keyword, an operator, or a short expression. Focus on what the surrounding code needs at that spot.

Type exactly what belongs in each blank. Extra spaces don't matter, and code blanks are case-sensitive. A few blanks in this lesson are vocabulary words in prose; those ignore case.

### Worked example

\`\`\`js
function loadOr(fetchUser, id, fallback) {
  try {
    return ___ fetchUser(id);
  } catch {
    return fallback;
  }
}
\`\`\`

\`fetchUser\` returns a promise. If you return it directly, the function finishes before the promise rejects, and the \`catch\` never runs. The blank must make the rejection happen inside the \`try\`, so the answer is \`await\` (and the function must be \`async\`).

### Common mistakes

- Typing a whole line when the blank is one token.
- Mixing up look-alikes: \`??\` vs \`||\`, \`getUTCDate\` vs \`getUTCDay\`, \`extends\` vs \`implements\`.
- Forgetting that code is case-sensitive: \`error\` is not \`Error\`.
`, [
  fillEx({
    slug: 'fill-throw-error', title: 'Throw a real error',
    prompt: 'Complete the guard so a negative quantity throws an Error object with a message.',
    template: 'function setQty(qty) {\n  if (qty < 0) ___ new ___("qty must be >= 0");\n  return qty;\n}',
    blanks: [['throw'], ['Error']],
    hints: ['One keyword stops the function; one constructor builds the error object.'],
    explanation: '`throw new Error(...)` exits the function immediately and hands callers an object with a `.message` and a stack trace.',
    skills: ['error-handling'],
  }),
  fillEx({
    slug: 'fill-try-catch-finally', title: 'The three blocks',
    prompt: 'Fill in the keywords so errors are logged and the connection is always closed.',
    template: 'try {\n  runQuery(conn);\n} ___ (err) {\n  log(err.message);\n} ___ {\n  conn.close();\n}',
    blanks: [['catch'], ['finally']],
    hints: ['One block receives the error; the other runs no matter what.'],
    explanation: '`catch (err)` receives the thrown value. `finally` runs after success and after failure, which makes it the place for `conn.close()`.',
    skills: ['error-handling'],
  }),
  fillEx({
    slug: 'fill-return-await', title: 'Catch a rejection',
    prompt: 'Fill the blank so a rejected `fetchUser` promise is caught and the fallback is returned.',
    template: 'async function loadOr(fetchUser, id, fallback) {\n  try {\n    return ___ fetchUser(id);\n  } catch {\n    return fallback;\n  }\n}',
    blanks: [['await']],
    hints: ['The rejection has to happen while the code is still inside `try`.'],
    explanation: '`return await` waits for the promise inside `try`, so a rejection becomes a thrown error the `catch` can handle. A plain `return` would let it escape.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  fillEx({
    slug: 'fill-custom-error', title: 'Define a ValidationError',
    prompt: 'Complete the class so `new ValidationError("email")` is a real Error with message `"email is invalid"` and name `"ValidationError"`.',
    template: 'class ValidationError ___ Error {\n  constructor(field) {\n    ___(`${field} is invalid`);\n    this.___ = "ValidationError";\n  }\n}',
    blanks: [['extends'], ['super'], ['name']],
    hints: ['Subclassing uses one keyword; the parent constructor is called with another.'],
    explanation: '`extends Error` makes instances real errors. `super(message)` runs the Error constructor to set `.message`, and `this.name` changes the label shown in logs.',
  }),
  fillEx({
    slug: 'fill-instanceof', title: 'Dispatch on type',
    prompt: 'Fill the blank so a NotFoundError maps to 404 and anything unknown maps to 500.',
    template: 'function toStatus(err) {\n  if (err ___ NotFoundError) return 404;\n  return 500;\n}',
    blanks: [['instanceof']],
    hints: ['This operator checks the prototype chain.'],
    explanation: '`instanceof` checks whether the error was built by `NotFoundError` or a subclass of it. That check survives message rewording, unlike comparing `err.message`.',
    skills: ['error-handling'],
  }),
  fillEx({
    slug: 'fill-rethrow', title: 'Rethrow what you cannot handle',
    prompt: 'Fill the blank so only a NotFoundError becomes `null` and every other error keeps propagating.',
    template: 'function findOrNull(repo, id) {\n  try {\n    return repo.find(id);\n  } catch (err) {\n    if (err instanceof NotFoundError) return null;\n    ___ err;\n  }\n}',
    blanks: [['throw']],
    hints: ['The error should leave this function exactly as it arrived.'],
    explanation: '`throw err` rethrows the original error, stack trace included. Returning `null` here would hide failures such as a lost database connection.',
    skills: ['error-handling'],
  }),
  fillEx({
    slug: 'fill-normalize-unknown', title: 'Normalize a thrown value',
    prompt: 'Anything can be thrown, even a string or number. Fill the blank so `message` is always a string.',
    template: 'function messageOf(err) {\n  return err instanceof Error ? err.message : ___(err);\n}',
    blanks: [['String']],
    hints: ['Which built-in converts any value to text without throwing?'],
    explanation: '`String(value)` converts anything, including `null` and `undefined`, to text. Error objects use their `.message`; everything else is stringified.',
    skills: ['error-handling'],
  }),
  fillEx({
    slug: 'fill-result-object', title: 'Return a result',
    prompt: 'Complete the result objects so callers can branch on `r.ok`.',
    template: 'function parseQuantity(s) {\n  const n = Number.parseInt(s, 10);\n  if (Number.isNaN(n)) return { ok: ___, error: "not a number" };\n  return { ok: ___, value: n };\n}',
    blanks: [['false'], ['true']],
    hints: ['The failure path and the success path need opposite flags.'],
    explanation: 'Both paths return the same shape family, distinguished by the boolean `ok`. Callers write `if (r.ok)` and know which other field exists.',
    skills: ['error-handling'],
  }),
  fillEx({
    slug: 'fill-nullish-default', title: 'Default only when missing',
    prompt: 'Fill the operator so a volume of `0` is kept and only a missing volume becomes 50.',
    template: 'const volume = settings.volume ___ 50;',
    blanks: [['??']],
    hints: ['`||` treats 0 as missing. Another operator only reacts to null and undefined.'],
    explanation: '`??` (nullish coalescing) applies the default only for `null` or `undefined`, so a deliberate `0` survives.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-optional-chaining', title: 'Safe nested lookup',
    prompt: 'Fill the blanks so `cityOf({})` returns `"unknown"` instead of throwing.',
    template: 'function cityOf(user) {\n  return user.address___city ___ "unknown";\n}',
    blanks: [['?.'], ['??']],
    hints: ['One operator stops a property chain at `undefined`; another supplies the default.'],
    explanation: '`user.address?.city` yields `undefined` instead of throwing when `address` is missing, and `?? "unknown"` turns that `undefined` into the default.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-allowlist', title: 'Allowlist a sort field',
    prompt: 'Fill the blank so an unexpected sort field from the query string falls back to `"createdAt"`.',
    template: 'const ALLOWED = ["name", "createdAt"];\nconst field = ALLOWED.___(input) ? input : "createdAt";',
    blanks: [['includes']],
    hints: ['Which array method answers "is this value in the list?" with a boolean?'],
    explanation: '`includes` checks membership. Only known field names pass through, so untrusted input can never pick an arbitrary property or column.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-exports', title: 'Named and default exports',
    prompt: 'Fill the blanks so `TAU` is a named export and `square` is the module\'s default export.',
    template: '___ const TAU = 6.283185307179586;\n___ ___ function square(n) {\n  return n * n;\n}',
    blanks: [['export'], ['export'], ['default']],
    hints: ['A module may have many named exports and at most one default.'],
    explanation: '`export const` creates a named export. `export default function` fills the single default slot, which importers can bind under any name.',
    skills: ['modules'],
  }),
  fillEx({
    slug: 'fill-import-rename', title: 'Rename an import',
    prompt: 'This file already has its own `double`. Fill the blank to import the module\'s `double` under the local name `twice`.',
    template: 'import { double ___ twice } from "./math.js";',
    blanks: [['as']],
    hints: ['Import renaming uses a keyword, not a colon.'],
    explanation: '`{ double as twice }` binds the exported `double` to the local name `twice`. The colon form is destructuring syntax and does not work in imports.',
    skills: ['modules'],
  }),
  fillEx({
    slug: 'fill-closure-counter', title: 'Private counter',
    prompt: 'Fill the blank so each counter keeps its own count that it can update.',
    template: 'function makeCounter() {\n  ___ count = 0;\n  return () => ++count;\n}',
    blanks: [['let']],
    hints: ['The variable is reassigned by `++`.'],
    explanation: '`count` must be reassignable, so it needs `let`. Because it is declared inside the factory, each call to `makeCounter` gets a fresh, private copy.',
    skills: ['closures'],
  }),
  fillEx({
    slug: 'fill-utc-month', title: 'Month number',
    prompt: 'Fill the blank so `month` is `3` for March, the same on every machine.',
    template: 'const d = new Date("2024-03-15T00:00:00Z");\nconst month = d.___() + 1;',
    blanks: [['getUTCMonth']],
    hints: ['Use the UTC getter, and remember months start at 0.'],
    explanation: '`getUTCMonth()` returns 2 for March because months are 0-indexed, so `+ 1` gives the human month number. The UTC getter keeps the answer independent of the local timezone.',
    skills: ['timestamps'],
  }),
  fillEx({
    slug: 'fill-regex-anchors', title: 'Only digits',
    prompt: 'Fill the blanks so the test passes only when the whole input is digits (`"123"` yes, `"a123"` and `"123b"` no).',
    template: 'const isDigits = /___\\d+___/.test(input);',
    blanks: [['^'], ['$']],
    hints: ['One anchor pins the start of the string, the other pins the end.'],
    explanation: '`^` requires the match to start at the beginning and `$` requires it to end at the end, so no other characters can surround the digits.',
    skills: ['regex-basics'],
  }),
  fillEx({
    slug: 'fill-vocab-failures', title: 'Kinds of failure', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A failure that may succeed if you try again later, such as a timeout, is called ___. A failure that will fail the same way every time, such as a validation error, is called ___. Checking input where it enters your code and throwing right away is called failing ___.',
    blanks: [['transient', 'retryable', 'temporary'], ['permanent'], ['fast']],
    hints: ['The systems view lesson sorted failures into two groups before deciding whether to retry.'],
    explanation: 'Transient failures are worth retrying with backoff; permanent ones are not. Failing fast at the boundary keeps the error message close to the real cause.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-vocab-reliability', title: 'Reliability terms', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Waiting longer after each failed attempt is called exponential ___. A component that stops calling a failing dependency for a cooldown period is called a circuit ___. The number of failures an SLO allows in a period is called the error ___.',
    blanks: [['backoff', 'back-off'], ['breaker'], ['budget']],
    hints: ['All three terms appear in the systems view lesson.'],
    explanation: 'Exponential backoff spaces out retries, a circuit breaker fails fast while a dependency recovers, and the error budget turns an SLO into a concrete count of allowed failures.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-vocab-modules', title: 'Module facts', mode: 'text',
    prompt: 'Fill each blank with one word (a number may be written as a digit).',
    template: 'ES module imports are ___ bindings, so importers see later changes to the exported variable. A module may contain at most ___ default export. A function together with the variables it captured from where it was defined is called a ___.',
    blanks: [['live'], ['one', '1'], ['closure']],
    hints: ['Think about what happens when an exporting module changes a variable after it was imported.'],
    explanation: 'Imports are live, read-only views of the exporting module\'s variables. The default export is a single slot. Closures are how module-level and factory-level state stays private.',
    skills: ['modules', 'closures'],
  }),
  fillEx({
    slug: 'fill-vocab-results', title: 'Throw or return?', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'For an expected, user-facing failure such as bad form input, return a result ___ instead of throwing. The field every result shares, so callers can branch on it, is called ___. A broken invariant caused by a programmer mistake should ___.',
    blanks: [['object'], ['ok'], ['throw']],
    hints: ['The two result shapes are `{ ok: true, value }` and `{ ok: false, error }`.'],
    explanation: 'Result objects make routine failures plain values that can be collected and reported. The `ok` flag discriminates the two shapes. Programmer errors should throw so they fail fast and loudly.',
    skills: ['error-handling'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input, and the wrong output or error it produces. Read the code, trace the example in your head, and click the line that causes the bug. A few snippets have **two** faulty lines; the prompt says so when that happens.

Error-handling bugs are sneaky because the code usually works on the happy path. The fault hides in a \`catch\` block, a default value, or a guard that is almost right.

### Worked example

\`\`\`js
function findOrNull(repo, id) {
  try {
    return repo.find(id);
  } catch (err) {
    return null;
  }
}
\`\`\`

Symptom: when the database is down, the page says "not found" instead of showing an error. Trace it: \`repo.find\` throws a connection error, the \`catch\` catches **everything**, and line 5 turns the outage into \`null\`. The bug is line 5. It should return \`null\` only for a \`NotFoundError\` and rethrow everything else.

### Common mistakes

- Clicking the line where the wrong value *shows up* instead of the line that *creates* it.
- Assuming a \`catch\` block is correct because it doesn't crash. Silent catches are the most common error-handling bug.
- Forgetting falsy values: \`0\`, \`""\`, and \`false\` all trip \`||\`.
`, [
  spotEx({
    slug: 'spot-throw-string', title: 'No message', difficulty: 1,
    prompt: 'A handler logs `err.message` for every failure, but for `requirePositive(-1)` it logs `undefined`. Click the buggy line.',
    code: code`
      function requirePositive(n) {
        if (n <= 0) {
          throw "must be positive";
        }
        return n;
      }`,
    bugLines: [3],
    hints: ['What kind of value is being thrown?'],
    explanation: 'Line 3 throws a bare string. Strings have no `.message` property and no stack trace. Throwing `new Error("must be positive")` fixes both.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-return-without-await', title: 'Rejection escapes',
    prompt: '`await loadOr(fetchUser, 7, null)` should return `null` when `fetchUser` rejects, but the caller gets an unhandled rejection instead. Click the buggy line.',
    code: code`
      async function loadOr(fetchUser, id, fallback) {
        try {
          return fetchUser(id);
        } catch {
          return fallback;
        }
      }`,
    bugLines: [3],
    hints: ['When does the promise reject: before or after the function has left the `try` block?'],
    explanation: 'Line 3 returns the pending promise, so the `try` block finishes before the rejection happens and the `catch` never runs. `return await fetchUser(id)` keeps the rejection inside `try`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-empty-super', title: 'Empty message',
    prompt: '`new NotFoundError("user", 7).message` should be `"user 7 not found"` but it is an empty string. Click the buggy line.',
    code: code`
      class NotFoundError extends Error {
        constructor(resource, id) {
          super();
          this.name = "NotFoundError";
          this.resource = resource;
          this.id = id;
        }
      }`,
    bugLines: [3],
    hints: ['Which call is responsible for setting `.message`?'],
    explanation: 'The Error constructor sets `.message` from its argument. Line 3 calls `super()` with nothing, so the message is empty. It should be `super(\`${resource} ${id} not found\`)`.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-swallow-all', title: 'Outage looks like "not found"',
    prompt: 'When the database connection drops, `findOrNull(repo, 7)` returns `null`, so the page says "not found" instead of reporting the outage. Click the buggy line.',
    code: code`
      function findOrNull(repo, id) {
        try {
          return repo.find(id);
        } catch (err) {
          if (err instanceof NotFoundError) return null;
          return null;
        }
      }`,
    bugLines: [6],
    hints: ['Line 5 is right for NotFoundError. What happens to every other error?'],
    explanation: 'Line 6 turns every other error into `null` too, which hides real failures. It should be `throw err;` so unknown errors keep propagating.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-message-matching', title: 'Reworded message breaks mapping',
    prompt: 'After someone changed NotFoundError messages to the form `"user 7 not found"`, `toStatus` returns 500 for missing users instead of 404. Click the buggy line.',
    code: code`
      function toStatus(err) {
        if (err.message === "not found") return 404;
        if (err instanceof ValidationError) return 400;
        return 500;
      }`,
    bugLines: [2],
    hints: ['How does line 3 identify its error type, compared to line 2?'],
    explanation: 'Line 2 branches on message text, which breaks as soon as the wording changes. Checking `err instanceof NotFoundError` (or `err.code === "NOT_FOUND"`) is stable.',
    skills: ['debugging', 'error-contracts'],
  }),
  spotEx({
    slug: 'spot-unknown-as-400', title: 'Blaming the client',
    prompt: 'A `TypeError` caused by a bug in server code reaches `toResponse`, and the client is told the request was bad (400). Click the buggy line.',
    code: code`
      function toResponse(err) {
        if (err instanceof ValidationError) return { status: 400, code: "VALIDATION" };
        if (err instanceof NotFoundError) return { status: 404, code: "NOT_FOUND" };
        return { status: 400, code: "BAD_REQUEST" };
      }`,
    bugLines: [4],
    hints: ['Which status means "the server failed", not "the client sent something wrong"?'],
    explanation: 'Unknown errors are server bugs. Line 4 maps them to a 4xx, blaming the client for a crash. The fallback should be `{ status: 500, code: "INTERNAL" }`.',
    skills: ['debugging', 'error-contracts'],
  }),
  spotEx({
    slug: 'spot-leaky-internal', title: 'Leaking internals',
    prompt: 'An unexpected database error reaches `toBody`, and the API response body contains the raw SQL text from the error. Click the buggy line.',
    code: code`
      function toBody(err) {
        if (err.code === "NOT_FOUND" || err.code === "VALIDATION") {
          return { error: err.message, code: err.code };
        }
        return { error: err.message, code: "INTERNAL" };
      }`,
    bugLines: [5],
    hints: ['Known errors have messages written for clients. Unknown ones do not.'],
    explanation: 'Line 5 copies the message of an unknown error into the public response, which can expose SQL, file paths, or secrets. Unknown errors should get a generic message such as `"Internal error"` and be logged on the server instead.',
    skills: ['debugging', 'error-contracts'],
  }),
  spotEx({
    slug: 'spot-mixed-result', title: 'Inconsistent result shape',
    prompt: '`const r = parseAge("-5"); if (r.ok) ...` throws `TypeError: Cannot read properties of null`. Click the buggy line.',
    code: code`
      function parseAge(s) {
        const n = Number(s);
        if (Number.isNaN(n)) return { ok: false, error: "not a number" };
        if (n < 0) return null;
        return { ok: true, value: n };
      }`,
    bugLines: [4],
    hints: ['Every path should return the same shape family.'],
    explanation: 'Line 4 returns `null` instead of a failure result, so callers reading `r.ok` crash and the reason is lost. It should return `{ ok: false, error: "must not be negative" }`.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-early-exit-validator', title: 'Only one error reported',
    prompt: '`validate({})` should report both `"name required"` and `"email required"`, but it reports only `"email required"`. Click the buggy line.',
    code: code`
      function validate(form) {
        const errors = [];
        if (!form.name) errors.push("name required");
        if (!form.email) return { ok: false, errors: ["email required"] };
        return errors.length ? { ok: false, errors } : { ok: true };
      }`,
    bugLines: [4],
    hints: ['A collecting validator should never return before the last line.'],
    explanation: 'Line 4 returns early with a new array, throwing away the name error that was already collected. It should push into `errors` like line 3 does.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-or-default-zero', title: 'Zero retries ignored', difficulty: 1,
    prompt: '`withDefaults({ retries: 0 })` returns `{ retries: 3, verbose: false }`, but the caller asked for no retries. Click the buggy line.',
    code: code`
      function withDefaults(opts) {
        const retries = opts.retries || 3;
        const verbose = opts.verbose ?? false;
        return { retries, verbose };
      }`,
    bugLines: [2],
    hints: ['Which operator treats 0 as missing?'],
    explanation: '`||` replaces every falsy value, so a deliberate `0` becomes 3. Line 2 should use `??`, as line 3 already does.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-optional-chain-gap', title: 'Crash on a missing profile',
    prompt: '`cityOf({})` throws `TypeError: Cannot read properties of undefined (reading \'address\')` instead of returning `"unknown"`. Click the buggy line.',
    code: code`
      function cityOf(user) {
        const address = user?.profile.address;
        return address?.city ?? "unknown";
      }`,
    bugLines: [2],
    hints: ['`user` exists here. Which property in the chain is missing?'],
    explanation: '`user?.` only guards `user` itself. `user.profile` is `undefined`, and line 2 then reads `.address` from it. It needs `user?.profile?.address`.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-page-size-two', title: 'Page size always wrong (two bugs)',
    prompt: 'This snippet has **two** buggy lines. `pageSize("5")` returns 20 instead of 5, and `pageSize("1")` returns 100 instead of 1. Valid sizes are 1 to 100; garbage becomes 20.',
    code: code`
      function pageSize(raw) {
        const n = Number.parseInt(raw, 10);
        if (Number.isNaN(n) || n > 1) return 20;
        return Math.max(n, 100);
      }`,
    bugLines: [3, 4],
    hints: ['Trace "5" through line 3, then trace "1" through line 4.', 'One comparison points the wrong way, and one function puts a floor where a ceiling belongs.'],
    explanation: 'Line 3 rejects every number above 1; it should reject `n < 1`. Line 4 uses `Math.max`, which forces at least 100; `Math.min(n, 100)` caps the size instead.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-named-import-default', title: 'Missing export',
    prompt: 'Running `app.js` fails with `SyntaxError: The requested module \'./math.js\' does not provide an export named \'square\'`. Click the buggy line.',
    code: code`
      // math.js
      export default function square(n) { return n * n; }

      // app.js
      import { square } from "./math.js";
      console.log(square(3));`,
    bugLines: [5],
    hints: ['Is `square` a named export or the default export?'],
    explanation: '`square` is the default export, which has no import name. Line 5 asks for a named export. It should be `import square from "./math.js";`.',
    skills: ['debugging', 'modules'],
  }),
  spotEx({
    slug: 'spot-shared-counter', title: 'Counters share state',
    prompt: '`const a = makeCounter(); const b = makeCounter(); a(); b();` gives 1 then 2, but each counter should start at 1 independently. Click the buggy line.',
    code: code`
      let count = 0;
      function makeCounter() {
        return () => {
          count += 1;
          return count;
        };
      }`,
    bugLines: [1],
    hints: ['Where is the state created, and how many times?'],
    explanation: '`count` is declared once at module level, so every counter closes over the same variable. Moving the declaration inside `makeCounter` gives each call its own `count`.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-leaky-store', title: 'Private state escapes',
    prompt: 'After `store.list().length = 0`, the store is empty, so callers can wipe its private data. Click the buggy line.',
    code: code`
      function makeTodoStore() {
        const todos = [];
        return {
          add(title) { todos.push({ title }); },
          list() { return todos; },
        };
      }`,
    bugLines: [5],
    hints: ['What does `list` hand to the caller: the array itself, or a copy?'],
    explanation: 'Line 5 returns the internal array, so callers can mutate it. Returning a copy such as `[...todos]` keeps the closure state private.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-month-off-by-one', title: 'Wrong month label',
    prompt: '`monthLabel("2024-03-15T00:00:00Z")` returns `"Feb"` instead of `"Mar"`. Click the buggy line.',
    code: code`
      const NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      function monthLabel(iso) {
        const d = new Date(iso);
        return NAMES[d.getUTCMonth() - 1];
      }`,
    bugLines: [5],
    hints: ['What does `getUTCMonth` return for March, and what index is "Mar" in the array?'],
    explanation: '`getUTCMonth()` is already 0-based (2 for March), which matches the array index directly. Line 5 subtracts 1 again, shifting every label back a month.',
    skills: ['debugging', 'timestamps'],
  }),
  spotEx({
    slug: 'spot-hidden-clock', title: 'Flaky overdue test (two bugs)',
    prompt: 'This snippet has **two** buggy lines. The test `isOverdue("2024-06-01T00:00:00Z")` passed when it was written and fails months later. The function should compare against a "now" the caller passes in.',
    code: code`
      function isOverdue(dueIso) {
        const now = Date.now();
        return new Date(dueIso).getTime() < now;
      }`,
    bugLines: [1, 2],
    hints: ['Where does the current time come from?', 'Fixing it needs a new parameter and a new way to compute `now`.'],
    explanation: 'Line 2 reads the real clock, a hidden input that changes every day. The fix is to add a parameter on line 1 (`isOverdue(dueIso, nowIso)`) and compute `now` from it on line 2 (`new Date(nowIso).getTime()`).',
    skills: ['debugging', 'timestamps'],
  }),
  spotEx({
    slug: 'spot-zip-regex-two', title: 'ZIP cleaner (two bugs)',
    prompt: 'This snippet has **two** buggy lines. `cleanZip("1 2-345")` returns `null` instead of `"12345"`, and `cleanZip("123456")` returns `"123456"` instead of `null`. A valid ZIP is exactly 5 digits after removing every non-digit.',
    code: code`
      function cleanZip(input) {
        const digits = input.replace(/\\D/, "");
        if (!/\\d{5}/.test(digits)) return null;
        return digits;
      }`,
    bugLines: [2, 3],
    hints: ['How many non-digits does line 2 remove?', 'Does line 3 check "contains 5 digits" or "is exactly 5 digits"?'],
    explanation: 'Line 2 lacks the `g` flag, so it removes only the first non-digit. Line 3 lacks anchors, so any string containing 5 digits passes. The fixes are `/\\D/g` and `/^\\d{5}$/`.',
    skills: ['debugging', 'regex-basics'],
  }),
  spotEx({
    slug: 'spot-retry-everything', title: 'Retrying a validation error',
    prompt: 'A request that fails with `err.code === "VALIDATION"` is retried 5 times before failing, adding load during an outage. Only `TIMEOUT` and `RATE_LIMIT` should be retried. Click the buggy line.',
    code: code`
      const RETRYABLE = ["TIMEOUT", "RATE_LIMIT"];
      async function callWithRetry(fn, maxAttempts) {
        for (let attempt = 1; ; attempt++) {
          try {
            return await fn();
          } catch (err) {
            if (attempt === maxAttempts) throw err;
          }
        }
      }`,
    bugLines: [7],
    hints: ['`RETRYABLE` is defined but never used.'],
    explanation: 'Line 7 only gives up on the last attempt. It should also give up immediately for a permanent error: `if (!RETRYABLE.includes(err.code) || attempt === maxAttempts) throw err;`.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-error-budget-scale', title: 'Error budget 100 times too big',
    prompt: '`errorBudget(1000000, 9990)` (a 99.9% SLO in basis points) should return 1000 allowed failures but returns 100000. Click the buggy line.',
    code: code`
      function errorBudget(totalRequests, sloBp) {
        const allowedBp = 10000 - sloBp;
        return Math.floor((totalRequests * allowedBp) / 100);
      }`,
    bugLines: [3],
    hints: ['How many basis points make 100%?'],
    explanation: 'One basis point is 0.01%, so 100% is 10000 bp. Line 3 divides by 100, which treats basis points as percent. Dividing by 10000 gives 1000000 * 10 / 10000 = 1000.',
    skills: ['debugging', 'reliability'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: an error type and its HTTP status, a regex token and its meaning, a failure and the right response. Seeing them side by side helps you tell apart things that are easy to confuse, such as \`??\` and \`||\`, or \`getUTCDay\` and \`getUTCDate\`.

### Worked example

Match each operator to its behavior:

- \`??\` → replaces only \`null\`/\`undefined\`
- \`||\` → replaces any falsy value
- \`?.\` → stops a property chain at \`null\`/\`undefined\`

Start with the pair you are surest of. If you know \`?.\` is about property chains, that leaves two "replace" descriptions, and the word "falsy" points to \`||\`.

### Common mistakes

- Guessing early. Place the pairs you are sure of first; each one narrows the remaining choices.
- Matching on a single keyword instead of reading the whole description.
`, [
  matchEx({
    slug: 'match-try-blocks', title: 'try, catch, finally, throw', difficulty: 1,
    prompt: 'Match each keyword with its role.',
    pairs: [['`try`', 'Wraps code that might fail'], ['`catch`', 'Receives the thrown value'], ['`finally`', 'Runs on success and on failure'], ['`throw`', 'Stops the function and signals failure']],
    explanation: '`throw` raises the error, `try` marks the region being watched, `catch` handles what was thrown, and `finally` runs cleanup either way.',
    skills: ['error-handling'],
  }),
  matchEx({
    slug: 'match-code-to-status', title: 'Error codes to HTTP statuses',
    prompt: 'Match each error code with the HTTP status an API boundary should send.',
    pairs: [['`VALIDATION`', '400 Bad Request'], ['`NOT_FOUND`', '404 Not Found'], ['`CONFLICT`', '409 Conflict'], ['`RATE_LIMIT`', '429 Too Many Requests'], ['unknown error', '500 Internal Server Error']],
    hints: ['Unknown errors are the server\'s fault.'],
    explanation: 'Each known code maps to a specific 4xx that tells the client what to fix. Anything unrecognized is a server bug and gets 500, never a 4xx.',
    skills: ['error-contracts'],
  }),
  matchEx({
    slug: 'match-failure-strategy', title: 'Pick the strategy', difficulty: 2,
    prompt: 'Match each situation with the best way to handle it.',
    pairs: [['A user types "abc" into a quantity field', 'Return { ok: false, error }'], ['A required config value is missing at startup', 'Throw and stop'], ['A query asks for `limit=5000`', 'Clamp to the maximum'], ['An optional nickname is absent', 'Fall back with ??'], ['An unknown error reaches the API edge', 'Log it and send a generic 500']],
    hints: ['Separate expected user input from broken invariants.'],
    explanation: 'Routine bad input becomes a result object, broken setup fails fast, optional or oversized inputs are defaulted or clamped, and unknown errors are logged privately while the client gets a safe generic response.',
    skills: ['crud-validation', 'error-handling'],
  }),
  matchEx({
    slug: 'match-operators', title: 'Defensive operators',
    prompt: 'Match each operator with its behavior.',
    pairs: [['`??`', 'Default only for null or undefined'], ['`||`', 'Default for any falsy value'], ['`?.`', 'Stop a property chain at null or undefined'], ['`&&`', 'Continue only if the left side is truthy']],
    explanation: '`??` and `||` both supply defaults, but `||` also replaces `0`, `""`, and `false`. `?.` short-circuits property access, and `&&` short-circuits on a falsy left side.',
    skills: ['crud-validation'],
  }),
  matchEx({
    slug: 'match-import-forms', title: 'Import forms',
    prompt: 'Match each import statement with what it binds.',
    pairs: [['`import square from "./m.js"`', 'The default export, under a local name'], ['`import { double } from "./m.js"`', 'The named export called double'], ['`import { double as twice } from "./m.js"`', 'A named export under a new local name'], ['`import * as m from "./m.js"`', 'A namespace object of every export']],
    explanation: 'Bare names bind the default, braces bind named exports by exact name, `as` renames, and `* as` gathers everything into one object with the default under `m.default`.',
    skills: ['modules'],
  }),
  matchEx({
    slug: 'match-closure-patterns', title: 'Closure patterns', difficulty: 2,
    prompt: 'Match each factory with what its closed-over state does.',
    pairs: [['`makeCounter()`', 'Remembers a number that grows each call'], ['`once(fn)`', 'Remembers the first result and reuses it'], ['`memoize(fn)`', 'Remembers results per argument in a Map'], ['`makeLimiter(max)`', 'Remembers attempts and refuses past a limit']],
    explanation: 'All four keep private state in a variable captured by the returned function. What differs is the state: a count, a single cached result, a cache keyed by input, or an attempt tally.',
    skills: ['closures'],
  }),
  matchEx({
    slug: 'match-date-getters', title: 'Date getters', difficulty: 2,
    prompt: 'For `const d = new Date("2024-03-15T00:00:00Z")` (a Friday), match each call with its result.',
    pairs: [['`d.getUTCFullYear()`', '2024'], ['`d.getUTCMonth()`', '2'], ['`d.getUTCDate()`', '15'], ['`d.getUTCDay()`', '5'], ['`d.toISOString().slice(0, 10)`', '2024-03-15']],
    hints: ['Months are 0-indexed. Day of week starts at 0 for Sunday.'],
    explanation: '`getUTCMonth` is 0-based, so March is 2. `getUTCDate` is the day of the month (15), while `getUTCDay` is the weekday (Friday is 5).',
    skills: ['timestamps'],
  }),
  matchEx({
    slug: 'match-regex-tokens', title: 'Regex tokens',
    prompt: 'Match each regex piece with its meaning.',
    pairs: [['`\\d`', 'Any digit'], ['`+`', 'One or more of the previous item'], ['`^`', 'Start of the string'], ['`$`', 'End of the string'], ['`g` flag', 'Find every match, not just the first'], ['`( )`', 'Capture part of the match']],
    explanation: 'These six pieces cover most validation and extraction regexes in this course: digits, repetition, anchors, the global flag, and capture groups.',
    skills: ['regex-basics'],
  }),
  matchEx({
    slug: 'match-regex-methods', title: 'Regex method results', difficulty: 2,
    prompt: 'Match each call with what it returns.',
    pairs: [['`/\\d/.test("a1")`', 'A boolean'], ['`"a1".match(/(\\d)/)`', 'An array with the full match and groups'], ['`"a1b2".match(/\\d/g)`', 'An array of every match'], ['`"abc".match(/\\d/)`', 'null'], ['`"a1".replace(/\\d/, "#")`', 'A new string']],
    hints: ['`match` without `g` includes capture groups; with `g` it lists all matches.'],
    explanation: '`test` answers yes or no. `match` returns groups without `g`, every match with `g`, and `null` when nothing matches. `replace` never mutates; it returns a new string.',
    skills: ['regex-basics'],
  }),
  matchEx({
    slug: 'match-retry-policy', title: 'Retry policy', difficulty: 2,
    prompt: 'Match each failure with the right response.',
    pairs: [['`TIMEOUT` from a dependency', 'Retry with exponential backoff'], ['429 with a Retry-After header', 'Wait the requested time, then retry'], ['`VALIDATION` error', 'Reject the input and never retry'], ['Five failures in a row', 'Open the circuit breaker']],
    explanation: 'Transient failures get retried with spacing, rate limits tell you how long to wait, permanent errors are returned to the caller at once, and repeated failures trip the breaker so the dependency can recover.',
    skills: ['reliability'],
  }),
  matchEx({
    slug: 'match-systems-terms', title: 'Error handling at scale',
    prompt: 'Match each term with its definition.',
    pairs: [['SLO', 'A target such as 99.9% of requests succeeding'], ['Error budget', 'The number of failures the target allows'], ['Retry storm', 'Many clients retrying at once and adding load'], ['Graceful degradation', 'Serving a reduced but labeled fallback'], ['Circuit breaker', 'Failing fast while a dependency recovers']],
    explanation: 'An SLO sets the reliability target, and the error budget turns it into a count. Retry storms are what careless retries cause. Graceful degradation and circuit breakers are deliberate ways to stay useful during failures.',
    skills: ['reliability'],
  }),
  matchEx({
    slug: 'match-result-helpers', title: 'Result helpers', difficulty: 2,
    prompt: 'Match each result helper from this course with what it does.',
    pairs: [['`unwrap(r)`', 'Returns the value or throws the error'], ['`mapResult(r, fn)`', 'Transforms a success and passes failures through'], ['`allOk(results)`', 'True only if every result succeeded'], ['`partition(results)`', 'Splits values from errors into two lists'], ['`firstFailure(results)`', 'Finds the earliest failed result']],
    explanation: 'Because failures are plain values, ordinary functions can combine them: unwrap at the edge, map over successes, check or split batches, and find the first problem.',
    skills: ['error-handling'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through a solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

Here is the habit in miniature. Suppose a step shows:

\`\`\`js
try {
  console.log("a");
  throw new Error("x");
} finally {
  console.log("b");
}
\`\`\`

and the checkpoint asks: "Does \`b\` print before the error reaches the caller?" Think it through before answering. \`finally\` runs even when the error is not caught, so \`b\` prints first and then the error continues upward. The next step would confirm that, and you would know whether your mental model was right.

Use the same loop on every example in this lesson:

1. Read the step.
2. Answer the checkpoint: what happens next?
3. Lock it in, then compare with the next step.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Moving on after a wrong prediction without finding out *why* it was wrong.
`, [
  stepsEx({
    slug: 'worked-trace-finally', title: 'Tracing try, catch, and finally',
    prompt: 'Trace what this prints:\n\n```js\nfunction attempt(fail) {\n  try {\n    if (fail) throw new Error("nope");\n    return "from try";\n  } catch (err) {\n    return "from catch";\n  } finally {\n    console.log("finally ran");\n  }\n}\nconsole.log(attempt(false));\nconsole.log(attempt(true));\n```',
    steps: [
      { text: 'Start with `attempt(false)`. The guard does not throw, so the `try` block reaches `return "from try"`. The return value is now decided.',
        question: 'Before the caller receives "from try", does anything else run?', options: ['No, return exits the function immediately and skips the finally block', 'Yes, the finally block runs first and prints "finally ran"', 'Yes, the catch block runs'], answer: 1 },
      { text: '`finally` runs after the return value is decided but before the function hands it back. So the output so far is `finally ran`, then `from try`.',
        question: 'Now `attempt(true)`. Which return statement decides its value?', options: ['return "from try"', 'return "from catch"', 'Neither; the error propagates'], answer: 1 },
      { text: 'The throw skips `return "from try"`, and the `catch` handles the error by returning `"from catch"`. Because the error was handled, nothing propagates.',
        question: 'Does "finally ran" print again for the second call?', options: ['Yes, finally runs after a catch too', 'No, finally only runs once per program'], answer: 0 },
      { text: 'Full output:\n\n```\nfinally ran\nfrom try\nfinally ran\nfrom catch\n```\n\n`finally` runs on every exit path, which is why it is the right home for cleanup.' },
    ],
    hints: ['`finally` runs between deciding a return value and delivering it.'],
    explanation: 'The return value is fixed first, then `finally` runs, then the caller receives the value. That ordering applies to returns from `try` and from `catch` alike.',
    skills: ['error-handling'],
  }),
  stepsEx({
    slug: 'worked-parse-age', title: 'Ordering guards in a parser',
    prompt: 'Goal: `parseAge(text)` returns an integer age from 0 to 150, and throws a specific Error for anything else. Example: `parseAge("42")` is 42; `parseAge("abc")` throws `"age must be a number"`.',
    steps: [
      { text: 'Convert first: `const n = Number(text);`. Now decide which guard must come first.',
        question: 'What is `Number("abc")`, and would a check like `n < 0` catch it?', options: ['`0`, and yes', '`NaN`, and no, because every comparison with NaN is false', '`undefined`, and yes'], answer: 1 },
      { text: '`Number("abc")` is `NaN`, and `NaN < 0` and `NaN > 150` are both false, so it would slip through range checks. The NaN guard goes first:\n\n```js\nif (Number.isNaN(n)) throw new Error("age must be a number");\n```',
        question: 'What should `parseAge("4.5")` do?', options: ['Return 4.5', 'Round it to 5, the nearest whole number of years', 'Throw, because an age must be a whole number'], answer: 2 },
      { text: 'The spec says integer, so add `if (!Number.isInteger(n)) throw new Error("age must be a whole number");`. Then the range guard.',
        question: 'Which range check is correct for 0 to 150 inclusive?', options: ['`if (n < 0 || n > 150) throw ...`', '`if (n <= 0 || n >= 150) throw ...`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction parseAge(text) {\n  const n = Number(text);\n  if (Number.isNaN(n)) throw new Error("age must be a number");\n  if (!Number.isInteger(n)) throw new Error("age must be a whole number");\n  if (n < 0 || n > 150) throw new Error("age must be 0 to 150");\n  return n;\n}\n```\n\nEach guard is more specific than the one before, and each message names the exact rule that failed.' },
    ],
    hints: ['NaN fails every comparison, so it needs its own check.'],
    explanation: 'Guards run from most basic to most specific: is it a number, is it whole, is it in range. Putting the NaN check first matters because NaN would sneak past comparison-based checks.',
    skills: ['crud-validation', 'error-handling'],
  }),
  stepsEx({
    slug: 'worked-retry', title: 'Building retry(fn, attempts)',
    prompt: 'Goal: `retry(fn, attempts)` calls `fn()` up to `attempts` times and returns the first successful result. If every call throws, it rethrows the **last** error.',
    steps: [
      { text: 'Start with a loop that counts attempts from 1:\n\n```js\nfor (let i = 1; i <= attempts; i++) {\n  try {\n    return fn();\n  } catch (err) {\n    // ...\n  }\n}\n```',
        question: 'What happens when `fn()` succeeds on the second attempt?', options: ['The loop keeps going until it has used all of the attempts', '`return fn()` exits the function with that result', 'The catch runs anyway'], answer: 1 },
      { text: 'A `return` inside `try` leaves the whole function, so the first success wins. Now the failure case: after the last attempt, the error must reach the caller.',
        question: 'Where should the error be remembered so it can be rethrown after the loop?', options: ['In a variable declared before the loop', 'In a variable declared inside the catch block', 'Nowhere; just ignore it'], answer: 0 },
      { text: 'Declare `let lastError;` before the loop and assign `lastError = err;` in the `catch`. A variable declared inside `catch` would disappear when the block ends.',
        question: 'What goes after the loop?', options: ['`return null;`', '`throw lastError;`', '`throw new Error("failed");`'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction retry(fn, attempts) {\n  let lastError;\n  for (let i = 1; i <= attempts; i++) {\n    try {\n      return fn();\n    } catch (err) {\n      lastError = err;\n    }\n  }\n  throw lastError;\n}\n```\n\nRethrowing the real error keeps its type and message. A made-up error or `null` would hide what actually went wrong.' },
    ],
    hints: ['A return inside try ends the function on the first success.'],
    explanation: 'The loop returns on the first success and records each failure. After the loop, every attempt has failed, so the last real error is rethrown with its type and stack intact.',
    skills: ['error-handling'],
  }),
  stepsEx({
    slug: 'worked-not-found-dispatch', title: 'A custom error, end to end',
    prompt: 'Goal: define `NotFoundError` with a `code` of `"NOT_FOUND"`, throw it from `getUser`, and turn it into a 404 response at the boundary while other errors become 500.',
    steps: [
      { text: 'Define the class:\n\n```js\nclass NotFoundError extends Error {\n  constructor(resource, id) {\n    super(`${resource} ${id} not found`);\n    this.name = "NotFoundError";\n    this.code = "NOT_FOUND";\n  }\n}\n```',
        question: 'For `const e = new NotFoundError("user", 7)`, what is `e instanceof Error`?', options: ['`true`', '`false`, it is only a NotFoundError'], answer: 0 },
      { text: '`instanceof` walks the prototype chain, so `e` is both a `NotFoundError` and an `Error`. Now throw it: `getUser(users, id)` does `const u = users.find((x) => x.id === id); if (!u) throw new NotFoundError("user", id); return u;`.',
        question: 'At the boundary, which check should decide that the response is 404?', options: ['`err.message.includes("not found")`', '`err instanceof NotFoundError`', '`err.name.length > 0`'], answer: 1 },
      { text: 'Type checks survive message rewording; text checks do not. The boundary function:\n\n```js\nfunction toResponse(err) {\n  if (err instanceof NotFoundError) return { status: 404, body: { code: err.code, error: err.message } };\n  // ...\n}\n```',
        question: 'What should the fallback return for an unknown `TypeError`?', options: ['`{ status: 404, ... }`', '`{ status: 500, body: { code: "INTERNAL", error: "Internal error" } }`', '`{ status: 500, body: { code: "INTERNAL", error: err.message, stack: err.stack } }`'], answer: 1 },
      { text: 'Unknown errors are server bugs: status 500, a generic message, and no internal details. Log the real error on the server. The result is one place that maps error types to responses, so route code can just throw.' },
    ],
    hints: ['Known types get specific statuses; everything else is a 500 that leaks nothing.'],
    explanation: 'Custom classes give errors an identity that code can check with `instanceof`, and a stable `code` gives clients something to branch on. The boundary translates both into HTTP and hides the details of anything unexpected.',
    skills: ['error-contracts', 'error-handling'],
  }),
  stepsEx({
    slug: 'worked-normalize-thrown', title: 'Normalizing anything that was thrown',
    prompt: 'Goal: `normalizeError(e)` always returns `{ name, message }`, whatever was thrown: an Error, a string, a number, or `null`.',
    steps: [
      { text: 'JavaScript lets you throw any value, so a `catch (e)` block cannot assume `e.message` exists. Start with the common case: `if (e instanceof Error) return { name: e.name, message: e.message };`',
        question: 'For a `TypeError`, what does this return for `name`?', options: ['`"Error"`', '`"TypeError"`', '`undefined`'], answer: 1 },
      { text: 'Built-in subclasses set their own `name`, so a TypeError reports `"TypeError"`. Next, the non-Error values.',
        question: 'What should `normalizeError("disk full")` return?', options: ['`{ name: "Error", message: "disk full" }`', '`{ name: "string", message: "disk full" }`', 'It should throw'], answer: 0 },
      { text: 'Treat any non-Error as a generic `"Error"` and convert the value to text with `String(e)`. `String(null)` is `"null"` and `String(42)` is `"42"`, and `String` never throws for these values.',
        question: 'Why use `String(e)` instead of `e.toString()`?', options: ['They are identical in every case', '`null.toString()` throws a TypeError, while `String(null)` returns "null"'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction normalizeError(e) {\n  if (e instanceof Error) return { name: e.name, message: e.message };\n  return { name: "Error", message: String(e) };\n}\n```\n\nA logging or response layer can now treat every failure the same way.' },
    ],
    explanation: 'Normalizing at the catch site removes guesswork downstream. Real Errors keep their name and message, and anything else is wrapped in a predictable shape using `String`, which is safe for `null` and `undefined`.',
    skills: ['error-handling'],
  }),
  stepsEx({
    slug: 'worked-validate-order', title: 'Validating an order with result objects',
    prompt: 'Goal: `validateOrder(order)` returns `{ ok: true, value: { qty, email } }` or `{ ok: false, errors: [...] }` listing **every** problem. `qty` must be a whole number of at least 1; `email` must contain `@`.',
    steps: [
      { text: 'Bad orders are expected user input, not bugs, so this function returns results instead of throwing. Start with `const errors = [];`.',
        question: 'For `{ qty: 0, email: "x" }`, how many errors should be reported?', options: ['1, stop at the first problem', '2, one for qty and one for email'], answer: 1 },
      { text: 'A collecting validator checks every field: \n\n```js\nif (!Number.isInteger(order.qty) || order.qty < 1) errors.push("qty must be a whole number >= 1");\nif (typeof order.email !== "string" || !order.email.includes("@")) errors.push("email is invalid");\n```',
        question: 'Why check `typeof order.email !== "string"` before calling `includes`?', options: ['For speed', 'If email is missing, `undefined.includes` would throw', 'It is not needed, because includes works on undefined too'], answer: 1 },
      { text: 'The type check short-circuits with `||`, so `includes` is only called on a real string. A missing email becomes an error message instead of a crash.',
        question: 'What should the function return when `errors` is empty?', options: ['`{ ok: true, value: { qty: order.qty, email: order.email } }`', '`{ ok: true, value: { ...order }, errors: [], warnings: [] }`', '`true`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction validateOrder(order) {\n  const errors = [];\n  if (!Number.isInteger(order.qty) || order.qty < 1) errors.push("qty must be a whole number >= 1");\n  if (typeof order.email !== "string" || !order.email.includes("@")) errors.push("email is invalid");\n  if (errors.length) return { ok: false, errors };\n  return { ok: true, value: { qty: order.qty, email: order.email } };\n}\n```\n\nThe success value contains only the checked fields, so unknown extra fields never leak through.' },
    ],
    explanation: 'Collecting errors into an array and deciding at the end lets a form show every problem at once. Guarding the type before calling a method keeps a missing field from crashing the validator.',
    skills: ['crud-validation', 'error-handling'],
  }),
  stepsEx({
    slug: 'worked-defensive-pagination', title: 'Defensive pagination',
    prompt: 'Goal: `paginate(query)` turns user-editable `?page=&size=` strings into `{ page, size, offset }`. Defaults: page 1, size 20. Size is capped at 100. Garbage never throws.',
    steps: [
      { text: 'URLs are typed and edited by people, so a bad value is routine. This function defaults and clamps instead of throwing. Start with parsing: `const p = Number.parseInt(query.page, 10);`.',
        question: 'What is `Number.parseInt(undefined, 10)` when `page` is missing?', options: ['`0`', '`NaN`', '`1`'], answer: 1 },
      { text: 'Missing or garbage input gives `NaN`. So `const page = Number.isNaN(p) || p < 1 ? 1 : p;` falls back to page 1 for `NaN`, `0`, and negatives.',
        question: 'For size, which expression handles both "garbage becomes 20" and "cap at 100"?', options: ['`Number.isNaN(s) || s < 1 ? 20 : Math.min(s, 100)`', '`Number.isNaN(s) || s < 1 ? 20 : Math.max(s, 100)`', '`s ?? 20`'], answer: 0 },
      { text: 'Same pattern as page, plus `Math.min` as the ceiling. Last, the offset.',
        question: 'For page 3 and size 20, what is the offset (how many rows to skip)?', options: ['60', '40', '23'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction paginate(query) {\n  const p = Number.parseInt(query.page, 10);\n  const s = Number.parseInt(query.size, 10);\n  const page = Number.isNaN(p) || p < 1 ? 1 : p;\n  const size = Number.isNaN(s) || s < 1 ? 20 : Math.min(s, 100);\n  return { page, size, offset: (page - 1) * size };\n}\n```\n\nThe offset is computed from the sanitized values, so it is always safe.' },
    ],
    hints: ['Page 1 skips nothing, so the offset uses `page - 1`.'],
    explanation: 'Optional, user-editable inputs get defaults and clamps rather than exceptions. Deriving the offset from the cleaned values means garbage can never produce a negative or huge offset.',
    skills: ['crud-validation', 'pagination'],
  }),
  stepsEx({
    slug: 'worked-fix-imports', title: 'Fixing a broken import', difficulty: 1,
    prompt: '`stats.js` contains `export default function mean(nums) { ... }` and `export const VERSION = 2;`. Fix `app.js` so it can use both, and also call `mean` through a namespace object.',
    steps: [
      { text: 'The first attempt is `import { mean, VERSION } from "./stats.js";`. It fails with "does not provide an export named \'mean\'".',
        question: 'Why does `{ mean }` fail?', options: ['The file name is wrong', '`mean` is the default export, and defaults have no import name', 'Functions cannot be imported by name from another module\'s file'], answer: 1 },
      { text: 'Named imports must match exported names, and the default export is not exported under a name. Import the default bare and the named export in braces.',
        question: 'Which line imports both correctly?', options: ['`import mean, { VERSION } from "./stats.js";`', '`import { default, VERSION } from "./stats.js";`', '`import * from "./stats.js";`'], answer: 0 },
      { text: '`import mean, { VERSION } from "./stats.js";` works. The default could be given any local name, such as `average`. Now the namespace form: `import * as stats from "./stats.js";`.',
        question: 'How do you call `mean` through `stats`?', options: ['`stats.mean([1, 2])`', '`stats.default([1, 2])`', '`stats([1, 2])`'], answer: 1 },
      { text: 'The namespace object stores the default export under the key `default`, so the call is `stats.default([1, 2])`, and the named export is `stats.VERSION`.' },
    ],
    explanation: 'Named exports bind by exact name in braces; the default binds by position under any local name. A namespace import collects everything, with the default stored as `default`.',
    skills: ['modules'],
  }),
  stepsEx({
    slug: 'worked-limiter', title: 'A limiter built on a closure',
    prompt: 'Goal: `makeLimiter(max)` returns `tryAttempt()`, which returns `true` for the first `max` calls and `false` after that. Each limiter must be independent.',
    steps: [
      { text: 'The limiter needs state that survives between calls but that outside code cannot change. Put it in the factory scope:\n\n```js\nfunction makeLimiter(max) {\n  let used = 0;\n  return function tryAttempt() {\n    // ...\n  };\n}\n```',
        question: 'If `a = makeLimiter(2)` and `b = makeLimiter(2)`, do `a` and `b` share `used`?', options: ['Yes, there is only one `used`', 'No, each call to makeLimiter creates its own `used`'], answer: 1 },
      { text: 'Each factory call creates a fresh scope, so the limiters are independent. Now the body.',
        question: 'Which body gives `true, true, false` for `max = 2`?', options: ['`used += 1; return used < max;`', '`if (used >= max) return false; used += 1; return true;`'], answer: 1 },
      { text: 'Check before counting. The first option returns `true, false, false` for `max = 2`, because after the second increment `used < max` is `2 < 2`, which is false.',
        question: 'After three calls, what does `a.used` evaluate to from outside?', options: ['`2`', '`undefined`, because `used` is a closed-over variable, not a property'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction makeLimiter(max) {\n  let used = 0;\n  return function tryAttempt() {\n    if (used >= max) return false;\n    used += 1;\n    return true;\n  };\n}\n```\n\nThe count is truly private. The only way to affect it is to call `tryAttempt`.' },
    ],
    explanation: 'The closure keeps `used` alive and private. Checking the limit before incrementing gives exactly `max` successes, and separate factory calls give separate counters.',
    skills: ['closures'],
  }),
  stepsEx({
    slug: 'worked-due-status', title: 'Due-date status with an injected clock',
    prompt: 'Goal: `dueStatus(dueIso, nowIso)` returns `"overdue"`, `"due-soon"` (due within 2 days, including today), or `"ok"`. Dates are UTC midnight ISO strings.',
    steps: [
      { text: 'The function takes `nowIso` instead of calling `Date.now()`, so a test can pin time and get the same answer every day. Start with the day difference:\n\n```js\nconst MS_PER_DAY = 86400000;\nconst days = Math.round((new Date(dueIso).getTime() - new Date(nowIso).getTime()) / MS_PER_DAY);\n```',
        question: 'Due `2024-05-10`, now `2024-05-12`. What is `days`?', options: ['2', '-2', '0'], answer: 1 },
      { text: 'A due date in the past gives a negative number: `-2`. So `days < 0` means overdue.',
        question: 'Due `2024-05-12`, now `2024-05-12`. Which status should this be?', options: ['"overdue"', '"due-soon"', '"ok"'], answer: 1 },
      { text: 'Due today is `days === 0`, which is not overdue yet, so it counts as due soon. The rule is `days <= 2` for `"due-soon"` once overdue is excluded.',
        question: 'In what order should the checks go?', options: ['`days < 0` first, then `days <= 2`, then "ok"', '`days <= 2` first, then `days < 0`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction dueStatus(dueIso, nowIso) {\n  const days = Math.round((new Date(dueIso).getTime() - new Date(nowIso).getTime()) / MS_PER_DAY);\n  if (days < 0) return "overdue";\n  if (days <= 2) return "due-soon";\n  return "ok";\n}\n```\n\nIf `days <= 2` came first, every overdue item (negative days) would be labeled "due-soon".' },
    ],
    hints: ['Negative days mean the due date is in the past.'],
    explanation: 'All date math happens in milliseconds and converts to days at the end. Checking the most specific condition (overdue) first keeps negative values out of the "due-soon" branch, and injecting `nowIso` makes the function deterministic.',
    skills: ['date-math', 'timestamps'],
  }),
  stepsEx({
    slug: 'worked-parse-route', title: 'Parsing a route with a regex',
    prompt: 'Goal: `parseRoute(path)` returns `{ resource, id }` for paths like `"/posts/123"`, `{ resource, id: null }` for `"/posts"`, and `null` for anything else.',
    steps: [
      { text: 'Start with the resource: a slash, then lowercase letters, captured: `/^\\/([a-z]+)/`. The `^` anchor makes sure the path starts with it.',
        question: 'Without a `$` at the end, would `"/posts/123/extra"` be rejected?', options: ['Yes', 'No, an unanchored end lets extra text follow'], answer: 1 },
      { text: 'Add `$` so nothing may follow. Next, the optional id. It is a slash plus digits, and the whole piece may be absent: `(?:\\/(\\d+))?`. The `(?: )` groups without capturing, and the trailing `?` makes the group optional.',
        question: 'For `"/posts"`, what is `m[2]` (the id capture)?', options: ['`""`', '`undefined`, because the optional group did not take part', '`null`'], answer: 1 },
      { text: 'A capture group that did not participate gives `undefined`. The full pattern is `/^\\/([a-z]+)(?:\\/(\\d+))?$/`.',
        question: 'What should the function do when `path.match(...)` returns `null`?', options: ['Return `null` before reading any groups', 'Read `m[1]` anyway'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction parseRoute(path) {\n  const m = path.match(/^\\/([a-z]+)(?:\\/(\\d+))?$/);\n  if (m === null) return null;\n  return { resource: m[1], id: m[2] === undefined ? null : Number(m[2]) };\n}\n```\n\nOne anchored pattern both validates the shape and extracts the parts.' },
    ],
    explanation: 'Anchors reject partial matches, a non-capturing optional group handles the missing id, and the null check guards against non-matching paths. The `undefined` capture is normalized to `null` at the boundary.',
    skills: ['regex-basics'],
  }),
  stepsEx({
    slug: 'worked-retry-trace', title: 'Tracing a retry policy',
    prompt: 'Trace `callWithRetry(fn, { maxAttempts: 4, sleep })` where `fn` fails with status 503, then 503, then succeeds. Retryable statuses are 429, 502, 503, and 504; the delay is `100 * 2 ** (attempt - 1)` ms.',
    steps: [
      { text: 'Attempt 1: `fn` throws with status 503. It is in the retry list and this is not the last attempt, so the loop sleeps.',
        question: 'How long is the first sleep?', options: ['100 ms', '200 ms', '0 ms'], answer: 0 },
      { text: '`100 * 2 ** 0` is 100 ms. Attempt 2 also fails with 503.',
        question: 'How long is the second sleep?', options: ['100 ms', '200 ms', '400 ms'], answer: 1 },
      { text: '`100 * 2 ** 1` is 200 ms. Attempt 3 succeeds, and `return await fn()` hands the result back. The recorded sleeps are `[100, 200]`.',
        question: 'If `fn` had thrown status 400 on attempt 1 instead, how many sleeps would there be?', options: ['0, because 400 is permanent and is rethrown immediately', '3, one per remaining attempt'], answer: 0 },
      { text: 'A 400 is the caller\'s fault and fails the same way every time, so it is rethrown at once with no sleeps. Injecting `sleep` lets a test record these delays without actually waiting, the same trick as injecting a clock.' },
    ],
    explanation: 'Exponential backoff doubles the wait after each transient failure, and the first success ends the loop. Permanent errors skip the retry machinery entirely, which prevents retry storms.',
    skills: ['reliability', 'async-control-flow'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
