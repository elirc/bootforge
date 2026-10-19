import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Design Patterns course, practiced through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course: factories and dependency injection, adapters and decorators, strategy, observer, command and state machines, repositories and units of work, refactoring, and the service-level versions of these patterns. **Answer it in your head (or out loud) before you flip.**
Pulling the answer out of memory is the practice. Rereading the lessons feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back in your review queue tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What is the difference between an adapter and a facade?*

1. Commit to an answer first, for example "both wrap something, so they are the same".
2. Flip: an adapter wraps **one** thing whose interface has the wrong **shape**. A facade wraps **several** things whose combined use is too **complex**, behind one simpler call.
3. Your answer missed the distinction, so press **Again**. Pattern names are only useful if you can tell neighbours apart, and this pair is the classic confusion.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing a definition without its *reason*. For each card, also recall why the pattern helps: testability, swapping, fewer branches, atomic writes.
`, [
  flashcard({ slug: 'card-factory', front: 'What is a factory function, and why export `createCache()` instead of one ready-made `cache` object?', back: 'A function that builds and returns a new object, often with private state in a closure. Each call gives an independent instance, so tests and callers never share hidden state.', explanation: 'A module-level object is a singleton shared by every importer; a factory lets each user own its instance.', skills: ['design-patterns', 'closures'] }),
  flashcard({ slug: 'card-defaults-order', front: 'In `{ ...DEFAULTS, ...options }`, which side wins when both define a key, and why?', back: '`options` wins, because later spreads overwrite earlier ones. Writing `{ ...options, ...DEFAULTS }` silently ignores every option.', explanation: 'Spread order is the whole mechanism for "defaults, overridden by the caller".', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-undefined-override', front: 'What does `{ ...{ retries: 3 }, ...{ retries: undefined } }` produce?', back: '`{ retries: undefined }`. An explicit `undefined` is still an own property, so it overwrites the default. Filter undefined values first when that matters.', explanation: 'Default parameters skip `undefined`, but object spread does not.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-di', front: 'What does dependency injection mean in plain JavaScript?', back: 'A function receives its collaborators (repository, clock, logger, random source) as parameters instead of importing globals. No container is needed.', explanation: 'Injected collaborators can be replaced by fakes in tests and by real implementations in production.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-inject-clock', front: 'Should you inject `clock` or `clock()`? Why?', back: 'Inject the function `clock`. Calling it once at wiring time freezes one timestamp, so every later call sees the same time.', explanation: 'The dependency is "a way to ask the time", not one particular time.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-singleton-tests', front: 'Why does a module-level `const sessions = new Map()` make tests flaky?', back: 'It is created once per process and shared by every test. Data written by one test leaks into the next, so results depend on test order.', explanation: 'A factory that receives or creates its store gives each test a clean instance for free.', skills: ['design-patterns', 'testing'] }),
  flashcard({ slug: 'card-adapter-facade', front: 'Adapter or facade: which wraps one thing with the wrong shape, and which wraps several things that are too complex?', back: 'An **adapter** wraps one thing and changes its interface to the one you expect. A **facade** wraps several subsystems behind one simpler call.', explanation: 'Adapters translate; facades orchestrate.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-decorator', front: 'What property makes decorators stackable, as in `withRetry(withLogging(fetchUser))`?', back: 'Each decorator returns something with the **same interface** as what it wraps, so the result can be wrapped again.', explanation: 'Callers cannot tell a decorated function from the original, which is why decorators compose.', skills: ['design-patterns', 'higher-order-functions'] }),
  flashcard({ slug: 'card-decorator-apply', front: 'Why should a function decorator use `(...args)` and `fn.apply(this, args)`?', back: 'So every argument and the `this` value pass through unchanged. `(x) => fn(x)` silently breaks two-argument functions and methods.', explanation: 'A decorator must not change the contract of what it wraps.', skills: ['higher-order-functions'] }),
  flashcard({ slug: 'card-proxy-set', front: 'What must a `Proxy` `set` trap return on success, and what happens otherwise?', back: '`true`. A falsy return makes the assignment throw a TypeError in strict mode (and ES modules are strict).', explanation: 'Returning the assigned value is a trap of its own: assigning `0` or `""` would then look like a failure.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-strategy', front: 'What is the strategy pattern in its usual JavaScript form?', back: 'An object of interchangeable functions with the same signature, such as `DISCOUNTS = { none, percent10, bulk }`. The caller looks one up by name and calls it, without branching.', explanation: 'Adding a variant means adding an entry, not editing every function that branches on the name.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-observer-unsub', front: 'What must every `subscribe` or `on` call return, and why?', back: 'An unsubscribe function that removes **exactly that** listener. Without it, long-lived pages leak listeners every time a component mounts.', explanation: 'Returning a closure that deletes the specific function is the standard observer contract.', skills: ['design-patterns', 'event-driven'] }),
  flashcard({ slug: 'card-command', front: 'What is the command pattern, and what does it make possible?', back: 'An action packaged as an object with `execute()` and usually `undo()`. Once actions are values you can keep a history, undo, redo, replay and batch them into macros.', explanation: 'The history never needs to know what kind of command it holds.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-redo-clear', front: 'After undoing two commands, the user types something new. What happens to the redo stack?', back: 'It is cleared. Redoing old commands on top of a different history would produce states that never existed.', explanation: 'A new command starts a new branch of history, so the old future is discarded.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-chain', front: 'In a `(req, next)` chain of responsibility, how does a handler stop the request?', back: 'By **not** calling `next()` (and returning). Calling `next` continues down the chain; calling it twice runs downstream handlers twice.', explanation: 'Express and Koa middleware are chains: an auth handler ends the request by skipping `next`.', skills: ['design-patterns', 'higher-order-functions'] }),
  flashcard({ slug: 'card-state-machine', front: 'Why replace `isPaid`, `isShipped` and `isCancelled` booleans with one `status` and a transition table?', back: 'Booleans can contradict each other (shipped **and** cancelled). One status plus a table of allowed transitions makes illegal states and moves impossible.', explanation: 'The table is the whole lifecycle policy in one place, and it answers "which actions are allowed now?" directly.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-hasown', front: 'Why look up untrusted event or method names with `Object.hasOwn(table, name)`?', back: 'A plain object inherits keys like `constructor` and `toString`, so `table["constructor"]` is a function, not `undefined`. `Object.hasOwn` only sees keys you defined.', explanation: 'Inherited keys turn an "unknown name" into a confusing call or a corrupted state.', skills: ['design-patterns', 'crud-validation'] }),
  flashcard({ slug: 'card-repository', front: 'What is a repository, and why does an in-memory repository return copies?', back: 'An object with collection-like methods (`create`, `findById`, `update`, `remove`) that hides how data is stored. Returning copies stops callers from mutating stored data by accident.', explanation: 'Services depend on the interface, so the storage behind it can change without touching them.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-sql-repo', front: 'Name three things a SQLite repository in this course does that raw `db.prepare` calls scattered through services would not.', back: 'Binds values with `?` placeholders (no string building), maps snake_case rows to camelCase domain objects, and converts `lastInsertRowid` from a BigInt with `Number()`.', explanation: 'The repository keeps SQL details and row shapes in one place behind a domain interface.', skills: ['design-patterns', 'injection-defense'] }),
  flashcard({ slug: 'card-dto', front: 'Why should an API handler return `toUserDto(row)` rather than the database row?', back: 'The row can contain secrets (`password_hash`) and schema details (`created_at`, 0/1 flags). A DTO is the deliberate public shape, so the schema can change without breaking clients.', explanation: 'DTOs separate what crosses the boundary from how it is stored.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-uow', front: 'What does a unit-of-work helper like `inTransaction(db, work)` do when `work` throws?', back: 'Runs `ROLLBACK`, discarding every write since `BEGIN`, and then **rethrows** the error so the caller knows it failed.', explanation: 'All of the operation\'s writes commit together or none do, and swallowing the error would hide the failure.', skills: ['sql-transactions'] }),
  flashcard({ slug: 'card-specification', front: 'What is a specification, and why is it useful?', back: 'A business rule packaged as an object with `isSatisfiedBy(x)` that combines with `and`, `or` and `not`. The same rule can filter lists or compile to a parameterized SQL `WHERE` clause.', explanation: 'Rules become reusable values instead of conditions copied across queries.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-characterization', front: 'What should you do before refactoring a tangled function nobody fully understands?', back: 'Pin its current behavior with characterization tests: run it over a grid of inputs (including odd ones such as `""` and `"constructor"`) and record the answers, errors included. Re-run the grid after every step.', explanation: 'A refactor must not change behavior, and the grid is how you prove it did not.', skills: ['testing'] }),
  flashcard({ slug: 'card-saga', front: 'Why use a saga instead of a database transaction across payment, inventory and shipping services?', back: 'They have separate databases, so no single transaction can cover them. A saga runs local steps in order and, on failure, runs **compensating actions** for the completed steps in reverse.', explanation: 'A compensation (refund, release stock) is a new business action, not a rollback, so others may briefly see the intermediate state.', skills: ['system-design'] }),
  flashcard({ slug: 'card-retry-timeout', front: 'What is the difference between `withRetry(withTimeout(call))` and `withTimeout(withRetry(call))`?', back: 'In the first, **each attempt** gets its own timeout. In the second, the timeout caps the **total** time across all attempts.', explanation: 'Decorator order decides which wrapper sees what, so choose it on purpose.', skills: ['reliability', 'design-patterns'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
It isolates **program structure**: what is created first, what lives in a closure, which wrapper calls which. Patterns are mostly structure, so this is a good way to practice them without recalling every detail of syntax.

Some problems include **distractors**: plausible lines that do not belong. In this lab they are usually the anti-pattern version of a line: a global instead of an injected dependency, a leaked foreign shape, or a string-built SQL query.

### Worked example

Goal: a factory that returns a logger writing into an injected array. Scrambled:

\`\`\`js
  return {
function createLogger(prefix, sink) {
    info: (msg) => sink.push(prefix + " " + msg),
}
  };
\`\`\`

Reasoning: the signature comes first and its closing brace last. The returned object opens with \`return {\`, holds the method, and closes with \`};\` before the function ends. The indentation tells you that \`info\` lives inside the object. If a distractor offered \`info: (msg) => console.log(prefix + " " + msg)\`, you would leave it out: the course injects the sink so tests can read what was logged.

### Common mistakes

- Ignoring indentation. It is a strong hint about nesting.
- Picking a distractor because it "also works". Here, the anti-pattern version counts as wrong.
- Declaring state inside the returned function when it must survive between calls.
`, [
  parsonsEx({
    slug: 'parsons-counter-factory', title: 'Counter factory with defaults', difficulty: 1,
    prompt: 'Arrange the lines into `createCounter(options)`: `start` defaults to 0 and `step` to 1, caller options win, and each counter has its own private count.',
    lines: ['function createCounter(options = {}) {', '  const config = { start: 0, step: 1, ...options };', '  let count = config.start;', '  return {', '    next() {', '      count += config.step;', '      return count;', '    },', '  };', '}'],
    distractors: ['  const config = { ...options, start: 0, step: 1 };'],
    hints: ['Later spreads overwrite earlier keys.'],
    explanation: 'Defaults come first in the object literal and the caller\'s options are spread after them, so options win. `count` lives in the factory scope, so every call to `createCounter` gets its own private counter. The distractor puts the defaults last and silently ignores every option.',
    skills: ['design-patterns', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-user-service-di', title: 'A service with injected dependencies',
    prompt: 'Arrange the lines into `createUserService({ repo, clock })`, whose `register(name)` saves `{ name, createdAt }` through the repository, using the injected clock for the time.',
    lines: ['function createUserService({ repo, clock }) {', '  return {', '    register(name) {', '      return repo.save({ name, createdAt: clock() });', '    },', '  };', '}'],
    distractors: ['      return repo.save({ name, createdAt: Date.now() });'],
    hints: ['Which version can a test control?'],
    explanation: 'Both collaborators arrive as parameters, so a test can pass a fake repository and a fixed clock and assert an exact `createdAt`. The distractor reads the real clock, which makes the result different on every run.',
    skills: ['design-patterns'],
  }),
  parsonsEx({
    slug: 'parsons-promisify', title: 'Adapt a callback API to promises',
    prompt: 'Arrange the lines into `promisify(fn)`, which adapts a Node-style function (last argument is a callback `(err, value)`) into one that returns a promise.',
    lines: ['function promisify(fn) {', '  return (...args) => new Promise((resolve, reject) => {', '    fn(...args, (err, value) => {', '      if (err) reject(err);', '      else resolve(value);', '    });', '  });', '}'],
    hints: ['The callback is appended after the caller\'s own arguments.', 'Node callbacks put the error first.'],
    explanation: 'The adapter returns a function with a new interface: same arguments, but a promise instead of a callback. It appends its own callback, rejects when the error argument is set and resolves with the value otherwise. Behavior is unchanged; only the shape differs, which is what makes it an adapter.',
    skills: ['design-patterns', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-payment-adapter', title: 'Adapt a payment provider',
    prompt: 'Arrange the lines into `adaptProviderB(client)`. Our app calls `charge(amount, currency)` and expects `{ ok, id }`. Provider B wants `makeCharge({ amountCents, currencyCode })` and answers `{ status, ref }`.',
    lines: ['function adaptProviderB(client) {', '  return {', '    async charge(amount, currency) {', '      const res = await client.makeCharge({ amountCents: amount, currencyCode: currency });', '      return { ok: res.status === "OK", id: res.ref };', '    },', '  };', '}'],
    distractors: ['      return res;'],
    hints: ['Translate on the way in and on the way out.'],
    explanation: 'The adapter renames the arguments for the provider and translates the response into our `{ ok, id }` shape. The distractor leaks the provider\'s raw response, which spreads `status === "OK"` checks through the codebase and ties it to this vendor.',
    skills: ['design-patterns'],
  }),
  parsonsEx({
    slug: 'parsons-quote-facade', title: 'A checkout quote facade',
    prompt: 'Arrange the lines into `createQuoteFacade({ pricing, shipping, tax })`. `quote(items, zip)` gets the subtotal, then shipping (which depends on the subtotal), then returns `{ subtotal, total }` where the total adds tax for the zip.',
    lines: ['function createQuoteFacade({ pricing, shipping, tax }) {', '  return {', '    quote(items, zip) {', '      const subtotal = pricing.subtotal(items);', '      const ship = shipping.cost(subtotal, zip);', '      return { subtotal, total: subtotal + ship + tax.forZip(zip, subtotal) };', '    },', '  };', '}'],
    hints: ['Each line uses values computed on the lines above it.'],
    explanation: 'The facade sequences three subsystems so the caller makes one call. The subtotal must exist before shipping (free-shipping thresholds depend on it) and before tax. The facade translates nothing; it orchestrates and combines results.',
    skills: ['design-patterns'],
  }),
  parsonsEx({
    slug: 'parsons-timing-decorator', title: 'Timing decorator',
    prompt: 'Arrange the lines into `withTiming(fn, clock, report)`. The wrapper keeps `fn`\'s arguments, `this` and return value, and reports the elapsed time even when `fn` throws.',
    lines: ['function withTiming(fn, clock, report) {', '  return function timed(...args) {', '    const start = clock();', '    try {', '      return fn.apply(this, args);', '    } finally {', '      report(fn.name, clock() - start);', '    }', '  };', '}'],
    distractors: ['      return fn(args[0]);'],
    hints: ['A `finally` block runs whether the `try` returns or throws.'],
    explanation: 'The start time is read before the call. `fn.apply(this, args)` passes every argument and the `this` value through, and the `finally` block reports the timing on both success and failure. The distractor drops every argument after the first and loses `this`.',
    skills: ['design-patterns', 'higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-retry-decorator', title: 'Retry decorator',
    prompt: 'Arrange the lines into `withRetry(fn, attempts)` for an async `fn`: call it with the same arguments, retry on rejection, and after the last failed attempt rethrow the last error.',
    lines: ['function withRetry(fn, attempts) {', '  return async (...args) => {', '    let lastError;', '    for (let i = 0; i < attempts; i++) {', '      try {', '        return await fn(...args);', '      } catch (err) {', '        lastError = err;', '      }', '    }', '    throw lastError;', '  };', '}'],
    distractors: ['        return fn(...args);'],
    hints: ['A rejected promise only reaches `catch` if it is awaited inside the `try`.'],
    explanation: 'Each attempt is awaited inside the `try`, so a rejection lands in `catch`, is remembered, and the loop tries again. After the loop the last error is rethrown. The distractor returns the promise without awaiting it, so the rejection escapes the `try` and no retry ever happens.',
    skills: ['design-patterns', 'reliability'],
  }),
  parsonsEx({
    slug: 'parsons-validating-proxy', title: 'A validating proxy', difficulty: 1,
    prompt: 'Arrange the lines into `guard(target)`, a Proxy that throws a TypeError when `age` is set to a non-integer and otherwise stores the value.',
    lines: ['function guard(target) {', '  return new Proxy(target, {', '    set(obj, key, value) {', '      if (key === "age" && !Number.isInteger(value)) throw new TypeError("age must be an integer");', '      obj[key] = value;', '      return true;', '    },', '  });', '}'],
    hints: ['Validate before storing.', 'A `set` trap must report success.'],
    explanation: 'The trap validates first, so a bad value is never stored. Then it writes the value and returns `true`, which tells the engine the assignment succeeded. Without `return true`, every assignment would throw in strict mode.',
    skills: ['design-patterns'],
  }),
  parsonsEx({
    slug: 'parsons-strategy-lookup', title: 'Strategy lookup with a clear error',
    prompt: 'Arrange the lines into `price(total, qty, name)`, which looks up a discount strategy in `DISCOUNTS` (own keys only), throws `"unknown discount: <name>"` for anything else, and calls it.',
    lines: ['function price(total, qty, name) {', '  if (!Object.hasOwn(DISCOUNTS, name)) throw new Error("unknown discount: " + name);', '  const strategy = DISCOUNTS[name];', '  return strategy(total, qty);', '}'],
    distractors: ['  return DISCOUNTS[name](total, qty);'],
    hints: ['What does `DISCOUNTS["toString"]` give on a plain object?'],
    explanation: 'The guard rejects typos and inherited keys like `toString` with a clear message, then the strategy is looked up and called. The caller never branches on the name. The distractor calls whatever the lookup returns, which gives a confusing TypeError for typos and runs `Object.prototype.toString` for `"toString"`.',
    skills: ['design-patterns'],
  }),
  parsonsEx({
    slug: 'parsons-emitter-on', title: 'Subscribe with an unsubscribe handle',
    prompt: 'Arrange the lines into `on(listeners, event, fn)`. `listeners` is a Map from event name to a Set of functions. Return a function that removes exactly this listener.',
    lines: ['function on(listeners, event, fn) {', '  if (!listeners.has(event)) listeners.set(event, new Set());', '  listeners.get(event).add(fn);', '  return () => listeners.get(event).delete(fn);', '}'],
    distractors: ['  return () => listeners.delete(event);'],
    hints: ['The Set must exist before you add to it.', 'Unsubscribing one listener must not affect the others.'],
    explanation: 'The Set for the event is created on first use, then the listener is added. The returned closure deletes only this function from the Set. The distractor removes the whole event entry, silencing every other listener too.',
    skills: ['design-patterns', 'event-driven'],
  }),
  parsonsEx({
    slug: 'parsons-compose-chain', title: 'Compose a handler chain',
    prompt: 'Arrange the lines into `compose(handlers)`. Each handler is `(req, next)`; calling `next()` runs the next handler, and not calling it stops the chain.',
    lines: ['function compose(handlers) {', '  return (req) => {', '    const dispatch = (i) => {', '      if (i >= handlers.length) return undefined;', '      return handlers[i](req, () => dispatch(i + 1));', '    };', '    return dispatch(0);', '  };', '}'],
    distractors: ['      return handlers[i](req, dispatch(i + 1));'],
    hints: ['`next` must be a function the handler can choose to call.'],
    explanation: 'Each handler receives a `next` closure that dispatches the following handler only when called, so a handler that skips `next` ends the chain. The end of the list returns `undefined`. The distractor calls `dispatch(i + 1)` immediately, running the whole chain before the handler even decides.',
    skills: ['design-patterns', 'higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-transition', title: 'Table-driven transitions',
    prompt: 'Arrange the lines into `transition(status, event)` over a `TRANSITIONS` table. Unknown states and events (including inherited names like `"constructor"`) throw `"cannot <event> when <status>"`.',
    lines: ['function transition(status, event) {', '  const row = TRANSITIONS[status];', '  if (!row || !Object.hasOwn(row, event)) throw new Error("cannot " + event + " when " + status);', '  return row[event];', '}'],
    distractors: ['  if (!row || !row[event]) throw new Error("cannot " + event + " when " + status);'],
    hints: ['A plain object row inherits a `constructor` key.'],
    explanation: 'The current state\'s row lists the events it accepts. `Object.hasOwn` makes sure only events you defined count, so `"constructor"` is rejected. The distractor would find `Object` for `row["constructor"]` and return a function as the next state.',
    skills: ['design-patterns'],
  }),
  parsonsEx({
    slug: 'parsons-sql-find-by-id', title: 'Repository read over SQLite',
    prompt: 'Arrange the lines into `findById(db, id)` for `users(id, email, name, created_at)`. Bind the id safely, return `null` when missing, and map the row to `{ id, email, name, createdAt }`.',
    lines: ['function findById(db, id) {', '  const row = db.prepare("SELECT id, email, name, created_at FROM users WHERE id = ?").get(id);', '  if (!row) return null;', '  return { id: row.id, email: row.email, name: row.name, createdAt: row.created_at };', '}'],
    distractors: ['  const row = db.prepare("SELECT id, email, name, created_at FROM users WHERE id = " + id).get();'],
    hints: ['Values go through placeholders, never string building.'],
    explanation: 'The `?` placeholder binds the id as data, which prevents SQL injection. A missing row returns `null`, and the mapper converts the snake_case row into the camelCase domain shape. The distractor concatenates the id into the SQL text.',
    skills: ['design-patterns', 'injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-in-transaction', title: 'A unit-of-work helper',
    prompt: 'Arrange the lines into `inTransaction(db, work)`: run `BEGIN`, call `work(db)`, `COMMIT` and return its result. If `work` throws, `ROLLBACK` and rethrow.',
    lines: ['function inTransaction(db, work) {', '  db.exec("BEGIN");', '  try {', '    const result = work(db);', '    db.exec("COMMIT");', '    return result;', '  } catch (err) {', '    db.exec("ROLLBACK");', '    throw err;', '  }', '}'],
    distractors: ['    return null;'],
    hints: ['Commit only after the work succeeds.', 'The caller must still learn about the failure.'],
    explanation: '`BEGIN` opens the transaction, the work runs, and `COMMIT` makes every write permanent only after the work returned normally. On any error, `ROLLBACK` discards all writes since `BEGIN` and the error is rethrown. The distractor swallows the error, so the caller would believe the operation succeeded.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-run-saga', title: 'A saga with compensations',
    prompt: 'Arrange the lines into `runSaga(steps)`. Run each step\'s `action()` in order. On the first failure, run `compensate()` for the completed steps, newest first, and return `{ ok: false, failed: step.name }`.',
    lines: ['async function runSaga(steps) {', '  const done = [];', '  for (const step of steps) {', '    const ok = await step.action().then(() => true, () => false);', '    if (!ok) {', '      for (const s of done.reverse()) await s.compensate();', '      return { ok: false, failed: step.name };', '    }', '    done.push(step);', '  }', '  return { ok: true };', '}'],
    distractors: ['      for (const s of done) await s.compensate();'],
    hints: ['Only successful steps go on the `done` list.', 'Later steps may depend on earlier ones.'],
    explanation: 'Each step\'s outcome is turned into a boolean. A successful step is pushed onto `done`; on the first failure the completed steps are compensated in reverse, because later steps may depend on earlier ones (refund the card before releasing the stock). The distractor compensates oldest first.',
    skills: ['system-design', 'async-control-flow'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents. In a patterns course, that decision is usually the piece that makes the pattern work: the spread order of defaults, the \`apply\` that keeps a decorator transparent, the \`?\` that keeps SQL safe.

Type exactly what belongs in each blank. Extra spaces don't matter.

### Worked example

\`\`\`js
function createCart(prices) {
  const lines = [];
  return {
    add: (sku, qty) => lines.___({ sku, qty }),
    total: () => lines.reduce((sum, l) => sum + prices[l.sku] * l.qty, 0),
  };
}
\`\`\`

The blank appends a line to the cart's private array. That is \`push\`. Notice what else the snippet shows: \`lines\` lives in the factory's scope (one cart per call), and \`prices\` is injected, so a test can pass \`{ A: 100 }\` instead of a real catalog.

### Common mistakes

- Typing a whole line when the blank is one token.
- Forgetting that code blanks are case-sensitive: \`proxy\` is not \`Proxy\`.
- Reaching for the first word that fits the syntax instead of the one that fits the pattern.
`, [
  fillEx({
    slug: 'fill-defaults-spread', title: 'Defaults, then options', difficulty: 1,
    prompt: 'Complete the merge so the caller\'s options override the defaults.',
    template: 'const DEFAULTS = { retries: 3, timeoutMs: 1000 };\nfunction createClient(options ___ {}) {\n  const config = { ...___, ...___ };\n  return { config };\n}',
    blanks: [['='], ['DEFAULTS'], ['options']],
    hints: ['Later spreads win.', 'A default parameter uses the assignment symbol.'],
    explanation: '`options = {}` lets callers omit the argument. Spreading `DEFAULTS` first and `options` second means the caller wins on any key both define.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-factory-state', title: 'Private state in a factory',
    prompt: 'Complete the factory so each client counts its own requests and exposes the count through `stats()`.',
    template: 'function createClient() {\n  ___ calls = 0;\n  return {\n    request(path) { calls ___ 1; return "GET " + path; },\n    stats: () => ({ ___ }),\n  };\n}',
    blanks: [['let'], ['+='], ['calls', 'calls: calls']],
    hints: ['The counter is reassigned.', 'Shorthand property syntax names the variable once.'],
    explanation: '`calls` is declared with `let` inside the factory, so each call to `createClient` gets its own counter that only `request` and `stats` can reach. `({ calls })` returns a snapshot object.',
    skills: ['design-patterns', 'closures'],
  }),
  fillEx({
    slug: 'fill-inject-clock', title: 'Ask the injected clock',
    prompt: 'Complete `register` so a test that passes `clock: () => 1700000000000` gets that exact `createdAt`.',
    template: 'function createUserService({ repo, clock }) {\n  return {\n    register(name) {\n      return repo.save({ name, createdAt: ___ });\n    },\n  };\n}',
    blanks: [['clock()']],
    hints: ['The dependency is a function. Call it at the moment you need the time.'],
    explanation: 'Calling `clock()` inside `register` asks the injected clock for the time on every registration. A test passes a fixed function and can assert the exact value; production passes `Date.now`.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-adapter-translate', title: 'Translate both ways',
    prompt: 'Complete the adapter: rename our arguments for provider B, and translate its `status` of `"OK"` into our `ok` boolean.',
    template: 'async charge(amount, currency) {\n  const res = await client.makeCharge({ amountCents: ___, currencyCode: currency });\n  return { ok: res.status === ___, id: res.ref };\n}',
    blanks: [['amount'], ['"OK"', "'OK'"]],
    hints: ['The provider\'s field names differ from ours, but the values are the same.'],
    explanation: 'The adapter maps `amount` to the provider\'s `amountCents` on the way in and turns `status === "OK"` into a boolean on the way out. The rest of the app only ever sees `{ ok, id }`.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-promisify', title: 'Callback to promise',
    prompt: 'Complete the callback inside `promisify`.',
    template: 'return (...args) => new Promise((resolve, reject) => {\n  fn(...args, (err, value) => (err ? ___(err) : ___(value)));\n});',
    blanks: [['reject'], ['resolve']],
    hints: ['Node callbacks put the error first.'],
    explanation: 'A truthy `err` means the operation failed, so the promise rejects with it; otherwise it resolves with `value`. The adapter changes the interface from callbacks to promises without changing behavior.',
    skills: ['design-patterns', 'async-control-flow'],
  }),
  fillEx({
    slug: 'fill-decorator-apply', title: 'A transparent decorator',
    prompt: 'Complete the logging decorator so it passes every argument and the `this` value through to `fn`.',
    template: 'function withLogging(fn, log) {\n  return function (___args) {\n    log.push("call " + fn.name);\n    return fn.___(this, args);\n  };\n}',
    blanks: [['...'], ['apply']],
    hints: ['Collect all arguments into an array.', 'Which Function method takes `this` and an array of arguments?'],
    explanation: 'A rest parameter collects every argument, and `fn.apply(this, args)` calls the original with the same `this` and arguments. The decorated function keeps the same interface, which is what lets decorators stack.',
    skills: ['design-patterns', 'higher-order-functions'],
  }),
  fillEx({
    slug: 'fill-proxy-trap', title: 'A Proxy set trap',
    prompt: 'Complete the validating proxy.',
    template: 'const settings = new ___(target, {\n  set(obj, key, value) {\n    if (typeof value !== schema[key]) throw new TypeError(key + " must be " + schema[key]);\n    obj[key] = value;\n    return ___;\n  },\n});',
    blanks: [['Proxy'], ['true']],
    hints: ['A set trap must report success.'],
    explanation: '`new Proxy(target, handler)` intercepts operations on `target`. The `set` trap validates, stores and returns `true`; a falsy return would make the assignment throw in strict mode.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-strategy-guard', title: 'Own keys only',
    prompt: 'Complete the guard so `"toString"` and typos are rejected before the strategy is called.',
    template: 'if (!Object.___(DISCOUNTS, name)) throw new Error("unknown discount: " + name);\nreturn DISCOUNTS[name](total, qty);',
    blanks: [['hasOwn']],
    hints: ['You need a check that ignores inherited keys.'],
    explanation: '`Object.hasOwn` is true only for keys defined on the object itself, so inherited names such as `toString` and `constructor` count as unknown.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-unsubscribe', title: 'Unsubscribe and safe emit',
    prompt: 'Complete the emitter: `on` returns a function that removes exactly this listener, and `emit` iterates over a copy so listeners can unsubscribe mid-emit.',
    template: 'on(event, fn) {\n  if (!listeners.has(event)) listeners.set(event, new Set());\n  listeners.get(event).add(fn);\n  return () => listeners.get(event).___(fn);\n},\nemit(event, payload) {\n  for (const fn of [___(listeners.get(event) ?? [])]) fn(payload);\n},',
    blanks: [['delete'], ['...']],
    hints: ['Which Set method removes one value?', 'Spreading into an array makes a copy.'],
    explanation: 'The unsubscribe closure deletes only this function from the Set. Spreading the Set into a new array before looping means a listener that unsubscribes itself cannot disturb the iteration.',
    skills: ['design-patterns', 'event-driven'],
  }),
  fillEx({
    slug: 'fill-redo-clear', title: 'A new command clears redo',
    prompt: 'Complete `execute` so that running a new command discards the redo stack.',
    template: 'execute(cmd) {\n  cmd.___();\n  done.push(cmd);\n  undone.length = ___;\n}',
    blanks: [['execute'], ['0']],
    hints: ['Setting an array\'s length truncates it.'],
    explanation: 'The command runs, joins the undo history, and the redo stack is emptied by setting its length to 0. Redoing old commands on top of a new history would produce states that never existed.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-chain-next', title: 'Stop or continue the chain',
    prompt: 'Complete the auth middleware: anonymous requests get 401 and stop; signed-in requests continue down the chain.',
    template: 'async function auth(ctx, next) {\n  if (!ctx.user) {\n    ctx.status = 401;\n    ___;\n  }\n  await ___();\n}',
    blanks: [['return'], ['next']],
    hints: ['Not calling `next` is how a handler ends the chain.'],
    explanation: 'The early `return` ends the handler without calling `next`, so later middleware never runs for anonymous users. Signed-in requests reach `await next()` and continue.',
    skills: ['design-patterns', 'authorization'],
  }),
  fillEx({
    slug: 'fill-transition', title: 'Illegal moves and allowed events',
    prompt: 'Complete `transition`, and the helper that lists which events are allowed in a state (for showing buttons in the UI).',
    template: 'function transition(status, event) {\n  const next = TRANSITIONS[status]?.[event];\n  if (!next) ___ new Error("cannot " + event + " when " + status);\n  return next;\n}\nconst allowedEvents = (status) => Object.___(TRANSITIONS[status]);',
    blanks: [['throw'], ['keys']],
    hints: ['A missing entry means the move is illegal.', 'The events are the keys of the state\'s row.'],
    explanation: 'An illegal transition throws an error naming both the event and the state. Because the table is data, the allowed events are just `Object.keys` of the current row.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-sql-bind', title: 'Bind values and read the new id',
    prompt: 'Complete the SQLite repository: bind the email safely, and convert the inserted row id to a plain number.',
    template: 'const byEmail = db.prepare("SELECT * FROM users WHERE email = ___");\nconst info = db.prepare("INSERT INTO users (email, name, created_at) VALUES (?, ?, ?)").run(email, name, createdAt);\nconst id = ___(info.lastInsertRowid);',
    blanks: [['?'], ['Number']],
    hints: ['Placeholders keep values out of the SQL text.', '`lastInsertRowid` is a BigInt.'],
    explanation: 'A `?` placeholder binds the value as data, which prevents SQL injection. In `node:sqlite`, `lastInsertRowid` is a BigInt, so `Number()` converts it before it reaches domain code or JSON.',
    skills: ['design-patterns', 'injection-defense'],
  }),
  fillEx({
    slug: 'fill-transaction', title: 'The three transaction statements',
    prompt: 'Complete the unit-of-work helper with the right SQL statements.',
    template: 'db.exec("___");\ntry {\n  const result = work(db);\n  db.exec("___");\n  return result;\n} catch (err) {\n  db.exec("___");\n  throw err;\n}',
    blanks: [['BEGIN', 'BEGIN TRANSACTION'], ['COMMIT'], ['ROLLBACK']],
    hints: ['Open, make permanent, discard.'],
    explanation: '`BEGIN` opens the transaction, `COMMIT` makes every write permanent at once after the work succeeds, and `ROLLBACK` discards them all if anything throws. The error is rethrown so the caller learns about the failure.',
    skills: ['sql-transactions'],
  }),
  fillEx({
    slug: 'fill-spec-combinators', title: 'Specification combinators',
    prompt: 'Complete the combinators of a specification built from `isSatisfiedBy`.',
    template: 'and: (other) => spec((x) => isSatisfiedBy(x) ___ other.isSatisfiedBy(x)),\nor: (other) => spec((x) => isSatisfiedBy(x) ___ other.isSatisfiedBy(x)),\nnot: () => spec((x) => ___isSatisfiedBy(x)),',
    blanks: [['&&'], ['||'], ['!']],
    hints: ['Each combinator returns a new spec built from the boolean operators.'],
    explanation: '`and`, `or` and `not` wrap the logical operators in new specs, so rules combine into new rules such as `isActive.and(isPremium.not())` without editing the originals.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-table-refactor', title: 'Keep the old default',
    prompt: 'The legacy `statusLabel` returned `"Unknown"` for anything unrecognized. Complete the table version so behavior is unchanged, even for `"constructor"`.',
    template: 'const LABELS = { pending: "Awaiting payment", paid: "Paid", shipped: "On its way" };\nconst statusLabel = (s) => (Object.___(LABELS, s) ? LABELS[s] : ___);',
    blanks: [['hasOwn'], ['"Unknown"', "'Unknown'"]],
    hints: ['A refactor must keep the old `else` branch.'],
    explanation: 'The own-key check stops inherited names from matching, and the fallback reproduces the legacy `else` branch exactly. A characterization grid over normal and odd inputs proves nothing changed.',
    skills: ['design-patterns', 'testing'],
  }),
  fillEx({
    slug: 'fill-vocab-creational', title: 'Creational vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A function that builds and returns a new object is a ___. Passing collaborators such as a clock or a repository in as parameters is called dependency ___. The single place where production code wires the real implementations together is called the composition ___.',
    blanks: [['factory'], ['injection'], ['root']],
    hints: ['These terms come from the Creational Patterns & Wiring module.'],
    explanation: 'Factories create instances, dependency injection hands them their collaborators, and the composition root is where real collaborators are chosen once, at startup.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-vocab-structural', title: 'Structural vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A wrapper that changes one object\'s interface into the one your code expects is an ___. One simpler interface over several subsystems is a ___. A wrapper with the same interface that adds behavior such as logging or retries is a ___.',
    blanks: [['adapter'], ['facade', 'façade'], ['decorator']],
    hints: ['These terms come from the Structural Patterns module.'],
    explanation: 'Adapters change shape, facades simplify several collaborators into one call, and decorators keep the interface while adding behavior.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-vocab-behavioral', title: 'Behavioral vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Interchangeable algorithms chosen at runtime follow the ___ pattern. Notifying listeners without knowing who they are is the ___ pattern. Wrapping an action in an object with execute and undo is the ___ pattern.',
    blanks: [['strategy'], ['observer'], ['command']],
    hints: ['These terms come from the Behavioral Patterns module.'],
    explanation: 'Strategy swaps algorithms, observer broadcasts changes to subscribers, and command turns actions into values that can be stored, undone and replayed.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-vocab-data-systems', title: 'Data and systems vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'An object that hides where data lives behind create and find methods is a ___. Committing all of one operation\'s writes in a single transaction is a unit of ___. Across services, a sequence of local steps with compensating actions is called a ___.',
    blanks: [['repository'], ['work'], ['saga']],
    hints: ['These terms come from Data Access Patterns and the systems view lesson.'],
    explanation: 'A repository hides storage behind a collection-like interface. A unit of work makes one operation\'s writes atomic. A saga replaces a distributed transaction with steps and compensations.',
    skills: ['design-patterns', 'system-design'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves. Read the code, trace the example in your head, and click the line that causes the bug.

Pattern code fails in recognizable ways. Factories share state they should not. Decorators drop arguments or swallow errors. Observers leak or unsubscribe too much. Repositories hand out internal references. Transactions commit too early. Learning these failure shapes makes code review much faster.

### Worked example

\`\`\`js
function createIdGenerator(prefix) {
  return () => {
    let n = 0;
    n += 1;
    return prefix + "-" + n;
  };
}
\`\`\`

Symptom: \`const next = createIdGenerator("ord")\`, and \`next()\` returns \`"ord-1"\` every time. Trace it: each call of the returned arrow runs line 3 again, so \`n\` restarts at 0. The wrong value shows up on line 5, but the cause is line 3: the counter belongs in the factory's scope, one level up, so the closure keeps it between calls.

### Common mistakes

- Clicking the line where the wrong value *shows up* (often the \`return\`) instead of where it is *created*.
- Assuming a wrapper is harmless. A decorator or adapter that changes arguments, \`this\`, return values or errors has changed behavior.
`, [
  spotEx({
    slug: 'spot-defaults-order', title: 'Options are ignored', difficulty: 1,
    prompt: '`createClient({ retries: 5 }).config.retries` is `3`. Click the buggy line.',
    code: code`
      const DEFAULTS = { retries: 3, timeoutMs: 1000 };
      function createClient(options = {}) {
        const config = { ...options, ...DEFAULTS };
        return { config };
      }`,
    bugLines: [3],
    hints: ['Which spread wins when both define `retries`?'],
    explanation: 'Later spreads overwrite earlier ones, so line 3 lets the defaults overwrite every option. Swap the order: `{ ...DEFAULTS, ...options }`.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-shared-defaults', title: 'One client changes the next',
    prompt: 'After `createClient({ retries: 5 })`, a later `createClient()` also has `config.retries === 5`. Click the buggy line.',
    code: code`
      const DEFAULTS = { retries: 3, timeoutMs: 1000 };
      function createClient(options = {}) {
        const config = DEFAULTS;
        Object.assign(config, options);
        return { config };
      }`,
    bugLines: [3],
    hints: ['Is `config` a new object?'],
    explanation: 'Line 3 makes `config` point at the shared `DEFAULTS` object itself, so `Object.assign` on line 4 permanently changes the defaults for every later client. Copy first: `const config = { ...DEFAULTS };`. The damage happens on line 4, but the cause is the missing copy on line 3.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-counter-shared', title: 'Counters that share a count',
    prompt: 'With `const a = createCounter(); const b = createCounter();`, calling `a.next()` and then `b.next()` returns `2` from `b` instead of `1`. Click the buggy line.',
    code: code`
      let count = 0;
      function createCounter() {
        return { next: () => ++count };
      }`,
    bugLines: [1],
    hints: ['How many `count` variables exist after two calls to the factory?'],
    explanation: 'Line 1 declares one module-level `count` that every counter shares. Declare it inside `createCounter` so each call creates its own private variable for the closure.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-clock-value', title: 'Sessions that never expire',
    prompt: 'The test creates the checker with a fake clock at `t = 0` and a TTL of 1,000. It then moves the clock to 5,000, and `isValid` still returns `true` for a session started at 0. Click the buggy lines.',
    code: code`
      function createSessionChecker({ clock, ttlMs }) {
        const now = clock();
        return {
          isValid: (s) => !s.revoked && now - s.startedAt < ttlMs,
        };
      }`,
    bugLines: [2, 4],
    hints: ['When is the clock read: once, or on every check?'],
    explanation: 'Line 2 reads the clock once, at wiring time, and line 4 keeps using that frozen value. Remove line 2 and call `clock()` inside `isValid`, so each check asks for the current time.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-adapter-leak', title: 'Every charge looks failed',
    prompt: 'Checkout calls `const result = await payments.charge(1999, "USD")` and checks `result.ok`. With provider B, `result.ok` is always `undefined`, so every successful charge is reported as failed. Click the buggy line.',
    code: code`
      function adaptProviderB(client) {
        return {
          async charge(amount, currency) {
            const res = await client.makeCharge({ amountCents: amount, currencyCode: currency });
            return res;
          },
        };
      }`,
    bugLines: [5],
    hints: ['What shape does the rest of the app expect back?'],
    explanation: 'Line 5 returns the provider\'s raw `{ status, ref }` response, so the foreign shape leaks out. The adapter must translate it: `return { ok: res.status === "OK", id: res.ref };`.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-adapter-flag', title: 'Inactive users are active',
    prompt: 'A legacy row with `is_active: "N"` is adapted to `{ active: true }`. Click the buggy line.',
    code: code`
      function adaptLegacyUser(row) {
        return {
          id: row.user_id,
          name: row.full_name,
          active: Boolean(row.is_active),
        };
      }`,
    bugLines: [5],
    hints: ['Is the string `"N"` truthy?'],
    explanation: 'Every non-empty string is truthy, so line 5 turns both `"Y"` and `"N"` into `true`. Translate the legacy flag explicitly: `active: row.is_active === "Y"`.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-promisify-swap', title: 'Success rejects, failure resolves',
    prompt: 'A promisified `readConfig` rejects with the file contents on success and resolves with the Error object on failure. Click the buggy line.',
    code: code`
      function promisify(fn) {
        return (...args) => new Promise((resolve, reject) => {
          fn(...args, (value, err) => {
            if (err) reject(err);
            else resolve(value);
          });
        });
      }`,
    bugLines: [3],
    hints: ['Node-style callbacks put which argument first?'],
    explanation: 'Node callbacks are `(err, value)`. Line 3 names them the other way round, so on success `err` holds the data and on failure `value` holds the error. Swap the parameter names to `(err, value)`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-decorator-args', title: 'A logged add returns NaN',
    prompt: '`withLogging(add, log)(2, 3)` returns `NaN` instead of `5`, although the undecorated `add(2, 3)` works. Click the buggy line.',
    code: code`
      function withLogging(fn, log) {
        return (...args) => {
          log.push("call " + fn.name);
          return fn(args[0]);
        };
      }`,
    bugLines: [4],
    hints: ['How many arguments reach `add`?'],
    explanation: 'Line 4 passes only the first argument, so `add` receives `2` and `undefined`. A decorator must pass everything through: `return fn(...args);` (or `fn.apply(this, args)` to keep `this` too).',
    skills: ['debugging', 'higher-order-functions'],
  }),
  spotEx({
    slug: 'spot-proxy-falsy', title: 'Setting volume to 0 throws',
    prompt: '`settings.theme = "dark"` works, but `settings.volume = 0` throws `TypeError: \'set\' on proxy: trap returned falsish for property \'volume\'`. Click the buggy line.',
    code: code`
      function createSettings(schema) {
        return new Proxy({}, {
          set(obj, key, value) {
            if (typeof value !== schema[key]) throw new TypeError(key + " must be " + schema[key]);
            return (obj[key] = value);
          },
        });
      }`,
    bugLines: [5],
    hints: ['What does an assignment expression evaluate to?'],
    explanation: 'Line 5 returns the assigned value, which is `0` here. A falsy return tells the engine the assignment failed, and strict-mode code then throws. Store the value and `return true;`.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-retry-no-await', title: 'A retry that never retries',
    prompt: '`withRetry(flakyFetch, 3)` should try up to three times, but the call count shows `flakyFetch` ran once and the first rejection reached the caller. Click the buggy line.',
    code: code`
      function withRetry(fn, attempts) {
        return async (...args) => {
          let lastError;
          for (let i = 0; i < attempts; i++) {
            try {
              return fn(...args);
            } catch (err) {
              lastError = err;
            }
          }
          throw lastError;
        };
      }`,
    bugLines: [6],
    hints: ['Can a `catch` see a rejection that has not been awaited yet?'],
    explanation: 'Line 6 returns the promise without awaiting it, so the `try` finishes before the promise rejects and the rejection goes straight to the caller. Use `return await fn(...args);` so the rejection lands in `catch`.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-strategy-inherited', title: 'A strange discount',
    prompt: '`price(1000, 1, "toString")` should fall back to the `none` strategy and return `1000`, but it returns `"[object Undefined]"`. Click the buggy line.',
    code: code`
      const DISCOUNTS = { none: (t) => t, percent10: (t) => t * 0.9 };
      function price(total, qty, name) {
        const strategy = DISCOUNTS[name] ?? DISCOUNTS.none;
        return strategy(total, qty);
      }`,
    bugLines: [3],
    hints: ['Does `DISCOUNTS` have a `toString` key, even though you never wrote one?'],
    explanation: 'A plain object inherits `toString` from `Object.prototype`, so line 3 picks it up instead of the fallback. Use `Object.hasOwn(DISCOUNTS, name) ? DISCOUNTS[name] : DISCOUNTS.none`.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-unsubscribe-all', title: 'One unsubscribe silences everyone',
    prompt: 'Two widgets listen for `"change"`. When one widget unmounts and calls its unsubscribe function, the other widget stops receiving updates too. Click the buggy line.',
    code: code`
      function createEmitter() {
        const listeners = new Map();
        return {
          on(event, fn) {
            if (!listeners.has(event)) listeners.set(event, new Set());
            listeners.get(event).add(fn);
            return () => listeners.delete(event);
          },
          emit(event, payload) {
            for (const fn of [...(listeners.get(event) ?? [])]) fn(payload);
          },
        };
      }`,
    bugLines: [7],
    hints: ['What exactly does the unsubscribe function remove?'],
    explanation: 'Line 7 deletes the whole Set for the event, removing every listener. The unsubscribe closure should remove only its own function: `() => listeners.get(event).delete(fn)`.',
    skills: ['debugging', 'event-driven'],
  }),
  spotEx({
    slug: 'spot-redo-undoes', title: 'Redo that removes more text',
    prompt: 'Type `"Hi"`, type `"!"`, undo (text is `"Hi"`), then redo. The text becomes `"H"` instead of `"Hi!"`. Click the buggy line.',
    code: code`
      function createHistory() {
        const done = [];
        const undone = [];
        return {
          run(cmd) { cmd.execute(); done.push(cmd); undone.length = 0; },
          undo() { const c = done.pop(); if (c) { c.undo(); undone.push(c); } },
          redo() { const c = undone.pop(); if (c) { c.undo(); done.push(c); } },
        };
      }`,
    bugLines: [7],
    hints: ['What should redoing a command do to the document?'],
    explanation: 'Line 7 calls `undo()` again when redoing, so it removes one more character instead of re-inserting `"!"`. Redo must call `c.execute()` and move the command back onto the undo stack.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-chain-no-return', title: 'Anonymous users get through',
    prompt: 'An anonymous request to a protected route ends up with status 200 and the protected data, because later handlers still run. Click the buggy line.',
    code: code`
      function auth(req, next) {
        if (!req.user) req.status = 401;
        return next();
      }`,
    bugLines: [2],
    hints: ['How does a handler stop the chain?'],
    explanation: 'Line 2 sets 401 but carries on, so `next()` still runs every later handler, which overwrite the status. Stop the chain there: `if (!req.user) { req.status = 401; return; }`.',
    skills: ['debugging', 'authorization'],
  }),
  spotEx({
    slug: 'spot-state-mutate-first', title: 'A failed transition corrupts the order',
    prompt: 'Calling `dispatch(order, "cancel")` on a paid order throws as expected, but afterwards `order.status` is `undefined` and every later dispatch crashes. Click the buggy lines.',
    code: code`
      function dispatch(order, event) {
        order.status = TRANSITIONS[order.status][event];
        if (!order.status) throw new Error("cannot " + event);
        order.history.push(event);
      }`,
    bugLines: [2, 3],
    hints: ['Compute the next state before you commit it.'],
    explanation: 'Line 2 overwrites the status before line 3 checks whether the move was legal, so a rejected event leaves the order half-updated. Compute `const next = ...`, throw if it is missing, and only then assign `order.status = next`.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-repo-reference', title: 'Edits without an update',
    prompt: 'A handler does `const u = repo.findById(1); u.name = "Draft";` for a preview and never calls `update`. The next `findById(1)` returns the name `"Draft"`. Click the buggy line.',
    code: code`
      function createMemoryRepo() {
        const rows = new Map();
        let nextId = 1;
        return {
          create(data) { const row = { id: nextId++, ...data }; rows.set(row.id, row); return { ...row }; },
          findById(id) { return rows.get(id) ?? null; },
        };
      }`,
    bugLines: [6],
    hints: ['Does `findById` hand out the stored object or a copy?'],
    explanation: 'Line 6 returns the stored object itself, so changing it changes the repository\'s data. Return a copy, as `create` already does: `const r = rows.get(id); return r ? { ...r } : null;`.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-sql-concat', title: 'Login as anyone',
    prompt: '`findByEmail(db, "x\' OR \'1\'=\'1")` returns the first user in the table. Click the buggy lines.',
    code: code`
      function findByEmail(db, email) {
        const sql = "SELECT id, email, name FROM users WHERE email = '" + email + "'";
        return db.prepare(sql).get() ?? null;
      }`,
    bugLines: [2, 3],
    hints: ['The input becomes part of the SQL text.', 'The value should be passed to `get` instead.'],
    explanation: 'Line 2 pastes untrusted input into the SQL, so the quote in the input rewrites the query. Use a placeholder on line 2 (`... WHERE email = ?`) and pass the value on line 3: `.get(email)`.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-uow-commit-early', title: 'A transaction that does not roll back',
    prompt: 'When the second of two INSERTs inside `work` fails, the first row stays in the database, and the error that surfaces is `cannot rollback - no transaction is active`. Click the buggy lines.',
    code: code`
      function inTransaction(db, work) {
        db.exec("BEGIN");
        try {
          db.exec("COMMIT");
          const result = work(db);
          return result;
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
      }`,
    bugLines: [4, 5],
    hints: ['When should the writes become permanent?', 'Two lines need to trade places.'],
    explanation: 'Line 4 commits before line 5 runs the work, so the writes run outside any transaction and `ROLLBACK` has nothing to undo. Swap lines 4 and 5 so `COMMIT` runs only after the work succeeds.',
    skills: ['debugging', 'sql-transactions'],
  }),
  spotEx({
    slug: 'spot-dto-leak', title: 'Password hashes in the API',
    prompt: '`GET /users/7` returns JSON that includes `password_hash` and `deleted_at`. Click the buggy line.',
    code: code`
      function toUserDto(row) {
        return {
          ...row,
          createdAt: new Date(row.created_at).toISOString(),
        };
      }`,
    bugLines: [3],
    hints: ['Which fields does the spread copy?'],
    explanation: 'Line 3 copies every column of the row into the response, including secrets and internal fields. A DTO should list exactly the public fields: `id`, `email`, `displayName`, `role` and so on.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-saga-order', title: 'Stock released before the refund',
    prompt: 'Steps are reserve stock, charge card, book courier. The courier step fails, and the log shows `release stock` **before** `refund card`. The refund depends on the reservation still existing. Click the buggy line.',
    code: code`
      async function runSaga(steps) {
        const done = [];
        for (const step of steps) {
          const ok = await step.action().then(() => true, () => false);
          if (!ok) {
            for (const s of done) await s.compensate();
            return { ok: false, failed: step.name };
          }
          done.push(step);
        }
        return { ok: true };
      }`,
    bugLines: [6],
    hints: ['In which order should completed steps be undone?'],
    explanation: 'Line 6 compensates oldest first. Later steps may depend on earlier ones, so compensations must run newest first: `for (const s of [...done].reverse()) await s.compensate();`.',
    skills: ['debugging', 'system-design'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a requirement and the pattern that fits it, a pattern and its cheapest JavaScript form, an in-process pattern and its service-level twin. Seeing them side by side helps you tell apart patterns that look alike, such as decorator and proxy, or adapter and facade.

### Worked example

Match each requirement to a pattern:

- "Add retries without editing the inventory client" → **decorator** (same interface, extra behavior).
- "Make the legacy SOAP client look like our \`getStock(sku)\`" → **adapter** (one thing, wrong shape).
- "One \`checkout()\` call should run pricing, tax and shipping" → **facade** (several things, one simpler call).

Start with the requirement whose key phrase is clearest. "Without editing" plus "add behavior" points at a decorator. Then each remaining option has fewer candidates.

### Common mistakes

- Matching on a single word ("wrap" fits four patterns). Ask what the wrapper changes: the shape, the behavior, the access, or the number of collaborators.
- Guessing early. Do the pairs you are sure of first; each one narrows the rest.
`, [
  matchEx({
    slug: 'match-requirement-pattern', title: 'Which pattern fits?',
    prompt: 'Match each requirement with the pattern it calls for.',
    pairs: [['"Make this third-party API look like ours"', 'Adapter'], ['"One call should do the five-step dance"', 'Facade'], ['"Add retries without touching the client"', 'Decorator'], ['"Pick the tax rule by region at runtime"', 'Strategy'], ['"Tell every widget when the avatar changes"', 'Observer'], ['"Let the user undo that"', 'Command']],
    hints: ['Look for the key phrase in each requirement: look like, one call, without touching, pick, tell, undo.'],
    explanation: 'Adapters fix shape, facades hide orchestration, decorators add behavior behind the same interface, strategies select an algorithm, observers broadcast changes, and commands make actions reversible values.',
    skills: ['design-patterns'],
  }),
  matchEx({
    slug: 'match-pattern-js-form', title: 'Cheapest JavaScript form',
    prompt: 'Match each pattern with its cheapest form in JavaScript.',
    pairs: [['Factory', 'A function returning a new object'], ['Strategy', 'An object whose values are functions'], ['Observer', 'subscribe that returns unsubscribe'], ['State machine', 'A table of allowed transitions'], ['Null object', 'An object with no-op methods'], ['Repository', 'An object with create, find and update']],
    hints: ['JavaScript rarely needs classes for these.'],
    explanation: 'Each pattern has a small, idiomatic form: factories are functions, strategies are function tables, observers return unsubscribe closures, state machines are transition tables, null objects replace null checks with harmless methods, and repositories expose collection-like methods.',
    skills: ['design-patterns'],
  }),
  matchEx({
    slug: 'match-factory-pitfalls', title: 'Config merge pitfalls', difficulty: 2,
    prompt: 'Match each config merge with its effect.',
    pairs: [['`{ ...options, ...DEFAULTS }`', 'Every caller option is ignored'], ['`{ ...DEFAULTS, ...{ retries: undefined } }`', 'retries becomes undefined'], ['`{ ...DEFAULTS, ...{ db: { port: 1 } } }`', 'The nested db.host is lost'], ['`const config = DEFAULTS; Object.assign(config, o)`', 'All later instances are corrupted'], ['`{ ...DEFAULTS, ...options }`', 'Caller options win, defaults fill gaps']],
    hints: ['Spread is shallow, and later keys win.'],
    explanation: 'Spread order decides which side wins, explicit `undefined` still overwrites, spread replaces nested objects wholesale, and mutating the shared defaults object leaks into every future instance. Only the last form is the safe default merge.',
    skills: ['design-patterns'],
  }),
  matchEx({
    slug: 'match-di-terms', title: 'Dependency injection vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [['Dependency', 'A collaborator a function needs, such as a repo'], ['Composition root', 'Startup code that wires real implementations once'], ['Fake', 'A simple in-memory stand-in used by tests'], ['Injected clock', 'A function the code calls to ask the time'], ['Module singleton', 'One shared instance created at import time']],
    hints: ['Only one of these makes tests share state.'],
    explanation: 'Dependencies are passed in, fakes replace them in tests, and the composition root chooses the real ones once. An injected clock makes time controllable. A module singleton is the thing DI replaces, because every importer shares it.',
    skills: ['design-patterns', 'testing'],
  }),
  matchEx({
    slug: 'match-wrappers', title: 'Four kinds of wrapper', difficulty: 2,
    prompt: 'Match each pattern with what it changes about the thing it wraps.',
    pairs: [['Adapter', 'The interface shape of one object'], ['Facade', 'How many collaborators the caller must use'], ['Decorator', 'Behavior, keeping the same interface'], ['Proxy', 'Access to an object\'s properties']],
    hints: ['All four wrap something. Ask what is different for the caller.'],
    explanation: 'An adapter converts one interface to another. A facade replaces many calls with one. A decorator adds behavior such as logging or retries without changing the interface. A proxy controls access: validation, permissions or lazy loading.',
    skills: ['design-patterns'],
  }),
  matchEx({
    slug: 'match-decorators', title: 'What each decorator adds',
    prompt: 'Match each decorator with the behavior it adds.',
    pairs: [['`withRetry`', 'Tries again after a rejection'], ['`withTiming`', 'Reports how long each call took'], ['`withValidation`', 'Throws before calling on bad input'], ['`withCircuitBreaker`', 'Fails fast after repeated failures'], ['`withRateLimit`', 'Rejects calls beyond N per window'], ['`withFallback`', 'Returns a backup value when the call throws']],
    hints: ['The names say what they add; match on the effect.'],
    explanation: 'Every one of these returns a function with the original interface, so they stack. Retry and fallback handle failures, timing observes, validation guards input, a circuit breaker protects a struggling dependency, and a rate limit protects capacity.',
    skills: ['design-patterns', 'higher-order-functions'],
  }),
  matchEx({
    slug: 'match-behavioral-rules', title: 'Rules behavioral patterns follow',
    prompt: 'Match each situation with the rule that applies.',
    pairs: [['A component subscribes to a store', 'Keep the returned unsubscribe and call it later'], ['A new command after two undos', 'Clear the redo stack'], ['Undoing a macro command', 'Undo its commands in reverse order'], ['A handler that rejects the request', 'Return without calling next()'], ['A terminal order state', 'Its transition row is empty'], ['A listener throws during emit', 'Keep notifying the other listeners']],
    hints: ['Each rule prevents a specific bug from the Behavioral Patterns module.'],
    explanation: 'Unsubscribing prevents leaks, clearing redo keeps history consistent, reverse-order undo respects dependencies, skipping `next` stops a chain, empty rows make terminal states accept nothing, and a resilient emitter isolates one listener\'s failure.',
    skills: ['design-patterns'],
  }),
  matchEx({
    slug: 'match-order-lifecycle', title: 'Order lifecycle transitions', difficulty: 2,
    prompt: 'With pending --pay--> paid, pending --cancel--> cancelled, paid --ship--> shipped, paid --refund--> refunded, shipped --deliver--> delivered, match each move with its result.',
    pairs: [['`pay` when pending', 'paid'], ['`cancel` when pending', 'cancelled'], ['`refund` when paid', 'refunded'], ['`deliver` when shipped', 'delivered'], ['`cancel` when shipped', 'Throws: illegal transition']],
    hints: ['Look up the current state\'s row, then the event.'],
    explanation: 'Each legal move is one table lookup. `shipped` only accepts `deliver`, so cancelling a shipped order has no entry and throws, which is exactly what the booleans version could not prevent.',
    skills: ['design-patterns'],
  }),
  matchEx({
    slug: 'match-data-access', title: 'Data access patterns',
    prompt: 'Match each pattern with its job.',
    pairs: [['Repository', 'Hides how domain objects are stored'], ['DTO', 'The shape data takes at a boundary'], ['Mapper', 'Converts rows to domain objects and back'], ['Specification', 'A combinable business rule object'], ['Unit of work', 'Commits one operation\'s writes together']],
    hints: ['Two of these are about shapes, one about rules, one about atomicity.'],
    explanation: 'Repositories hide storage, DTOs define public shapes, mappers translate between rows and those shapes, specifications package rules that combine with and/or/not, and a unit of work makes a set of writes atomic.',
    skills: ['design-patterns'],
  }),
  matchEx({
    slug: 'match-sqlite-details', title: 'node:sqlite details',
    prompt: 'Match each detail with why the repository handles it.',
    pairs: [['`?` placeholders', 'Values are bound as data, not SQL text'], ['`lastInsertRowid`', 'A BigInt, so convert it with Number()'], ['Rows with a null prototype', 'Build plain objects in the mapper'], ['`run().changes`', 'How many rows an update or delete touched'], ['`ROLLBACK`', 'Discards every write since BEGIN']],
    hints: ['These come from the SQLite repository and unit-of-work exercises.'],
    explanation: 'Placeholders prevent injection, BigInt ids must be converted before they reach JSON, null-prototype rows are mapped into ordinary objects, `changes` tells an update or delete whether anything matched, and `ROLLBACK` is what makes a unit of work all-or-nothing.',
    skills: ['design-patterns', 'sql-transactions'],
  }),
  matchEx({
    slug: 'match-refactor-moves', title: 'Refactoring moves',
    prompt: 'Match each code smell with the refactoring this course used for it.',
    pairs: [['An if/else chain that returns fixed values', 'Lookup table'], ['A switch whose branches compute differently', 'Strategy table of functions'], ['The same switch on shape.kind in five places', 'Polymorphism: each variant has methods'], ['Ordered pricing conditions that stack', 'An ordered rule list'], ['Code nobody understands, about to change', 'Characterization tests first']],
    hints: ['Values, behavior, repeated type checks, ordered rules, or no safety net yet?'],
    explanation: 'Tables hold data that branches used to hide; strategy tables hold behavior; polymorphism removes repeated type switches; rule lists keep order-dependent logic explicit. Characterization tests come before all of these, so you can prove nothing changed.',
    skills: ['design-patterns', 'testing'],
  }),
  matchEx({
    slug: 'match-service-level', title: 'The same patterns, one level up', difficulty: 2,
    prompt: 'Match each in-process pattern with its service-level counterpart.',
    pairs: [['Adapter', 'Anti-corruption layer'], ['Facade', 'Backend-for-frontend or API gateway'], ['Decorator', 'Resilience wrappers: timeouts, retries, breakers'], ['Strategy', 'Routing policy for providers or replicas'], ['Unit of work', 'Saga with compensating actions'], ['Observer', 'Domain events published through an outbox']],
    hints: ['Think about what each pattern becomes when the collaborators are separate services.'],
    explanation: 'Across services, adapters translate a vendor\'s data and errors, facades fan out to several services, decorators become resilience wrappers, strategies route traffic, transactions become sagas, and observers become domain events made reliable by an outbox.',
    skills: ['system-design', 'design-patterns'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, but it only works if you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

Here is the habit on a tiny problem from this course. Goal: make \`isExpired(token)\` testable. It currently calls \`Date.now()\`.

1. Read the step: the hidden dependency is the clock.
2. Predict: the fix is to pass it in, as \`isExpired(token, clock)\`.
3. Predict the next question: pass \`clock\` or \`clock()\`? The function, so each call asks for the current time.
4. Check: a test passes \`() => 1000\`, and production passes \`Date.now\`.

Most examples here are **refactors or traces**: you start from code with a problem and move toward a pattern, or you follow a pattern's state (a history stack, a status, a circuit) step by step. Write the state down as you go.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Jumping to the final code. The reasoning in the middle steps is what transfers to your own code.
`, [
  stepsEx({
    slug: 'worked-config-defaults', title: 'Defaults that ignore undefined', difficulty: 1,
    prompt: 'Goal: `withDefaults(options)` returns a new config from `DEFAULTS = { retries: 3, timeoutMs: 1000 }`, where caller options win but an explicit `undefined` does not erase a default.',
    steps: [
      { text: 'Start with the standard merge: `return { ...DEFAULTS, ...options };`.',
        question: 'What is `withDefaults({ retries: 5 }).retries`?', options: ['`5`', '`3`'], answer: 0 },
      { text: 'Later spreads win, so the caller\'s 5 replaces the default. Now a caller builds options from a form field that was left empty: `{ retries: undefined }`.',
        question: 'What is `withDefaults({ retries: undefined }).retries` with this version?', options: ['`3`', '`undefined`'], answer: 1 },
      { text: 'An explicit `undefined` is still an own property, so spread copies it over the default. Filter it out first: `Object.entries(options).filter(([, v]) => v !== undefined)`.',
        question: 'Does that filter keep `{ retries: 0 }`?', options: ['Yes, 0 is not undefined', 'No, 0 is falsy'], answer: 0 },
      { text: 'Final version:\n\n```js\nconst DEFAULTS = { retries: 3, timeoutMs: 1000 };\n\nfunction withDefaults(options = {}) {\n  const defined = Object.fromEntries(\n    Object.entries(options).filter(([, v]) => v !== undefined),\n  );\n  return { ...DEFAULTS, ...defined };\n}\n```\n\nThe filter compares with `!== undefined`, so deliberate values such as `0` and `false` survive.' },
    ],
    hints: ['Spread copies every own property, whatever its value.'],
    explanation: 'Spread order makes caller options win, but it cannot tell "not provided" from "provided as undefined". Filtering only `undefined` restores the default for missing values while keeping falsy but meaningful ones.',
    skills: ['design-patterns'],
  }),
  stepsEx({
    slug: 'worked-di-refactor', title: 'Refactoring toward injected dependencies',
    prompt: 'Goal: make this function testable.\n\n```js\nimport { db } from "./db.js";\nexport function register(name) {\n  const user = { name, createdAt: Date.now() };\n  db.users.push(user);\n  return user;\n}\n```',
    steps: [
      { text: 'A test wants to assert the exact user that `register("ada")` returns.',
        question: 'What makes that hard right now?', options: ['`Date.now()` differs on every run, and `db` is shared by every test', 'The function has too many lines'], answer: 0 },
      { text: 'Both problems are hidden dependencies: the real clock and an imported singleton. Turn them into parameters of a factory: `createUserService({ repo, clock })`.',
        question: 'Inside `register`, how should the time be read?', options: ['Call `clock()` each time', 'Read a timestamp captured when the service was created'], answer: 0 },
      { text: 'Calling `clock()` per registration keeps the time current. A test can now pass `clock: () => 1700000000000` and a fake repo: `{ saved: [], save(u) { this.saved.push(u); return u; } }`.',
        question: 'After `register("ada")`, what can the test assert?', options: ['`createdAt` is exactly 1700000000000 and one user was saved', 'Only that no error was thrown'], answer: 0 },
      { text: 'Final version:\n\n```js\nexport function createUserService({ repo, clock }) {\n  return {\n    register(name) {\n      return repo.save({ name, createdAt: clock() });\n    },\n  };\n}\n\n// composition root (startup):\n// const users = createUserService({ repo: sqlUserRepo, clock: Date.now });\n```\n\nEach test builds its own service with its own fake repo, so no state leaks between tests.' },
    ],
    hints: ['List everything the function reaches for that is not a parameter.'],
    explanation: 'Hidden dependencies make output unpredictable and state shared. Passing the clock and repository in lets tests choose deterministic fakes, while production wires the real ones once in the composition root.',
    skills: ['design-patterns', 'testing'],
  }),
  stepsEx({
    slug: 'worked-payment-adapter', title: 'Writing a payment adapter',
    prompt: 'Goal: our app calls `charge(amountCents, currency)` and expects `{ ok: true, id }` or `{ ok: false, reason }`. Provider B offers `makeCharge({ amountCents, currencyCode })`, which resolves `{ status: "OK" | "DECLINED", ref, message }`.',
    steps: [
      { text: 'The adapter exposes our interface and translates on the way in.',
        question: 'What should `makeCharge` receive for `charge(1999, "USD")`?', options: ['`{ amountCents: 1999, currencyCode: "USD" }`', '`{ amount: 1999, currency: "USD" }`'], answer: 0 },
      { text: 'Rename the fields to the provider\'s names. Now the provider answers `{ status: "DECLINED", ref: "r9", message: "card declined" }`.',
        question: 'What should the adapter return?', options: ['`{ ok: false, reason: "card declined" }`', 'The provider\'s response unchanged'], answer: 0 },
      { text: 'Translate on the way out too, so no code outside the adapter ever checks `status === "OK"`. A teammate suggests: "while we are here, retry declined cards twice inside the adapter".',
        question: 'Where does that retry rule belong?', options: ['In the adapter', 'Outside it, in a service or decorator'], answer: 1 },
      { text: 'Adapters translate; they do not make business decisions. (Retrying a decline is usually a bad idea anyway.) Final version:\n\n```js\nfunction adaptProviderB(client) {\n  return {\n    async charge(amountCents, currency) {\n      const res = await client.makeCharge({ amountCents, currencyCode: currency });\n      return res.status === "OK" ? { ok: true, id: res.ref } : { ok: false, reason: res.message };\n    },\n  };\n}\n```\n\nSwapping providers later means writing another adapter. Checkout code does not change.' },
    ],
    hints: ['Translate both directions, and nothing more.'],
    explanation: 'The adapter makes provider B look exactly like the interface the app already uses, in both directions. Keeping business rules out of it means a new provider only needs a new adapter.',
    skills: ['design-patterns'],
  }),
  stepsEx({
    slug: 'worked-decorator-order', title: 'Stacking decorators in the right order',
    prompt: 'Goal: understand how decorator order changes behavior. `fetchUser` fails twice and then succeeds. `withLogging` pushes `"call fetchUser"` to a log on every call, and `withRetry(fn, 3)` retries rejections up to three attempts.',
    steps: [
      { text: 'First composition: `const f = withRetry(withLogging(fetchUser, log), 3);`. The retry wrapper is outside, so it calls the logging wrapper on each attempt.',
        question: 'After `await f(7)`, how many lines are in the log?', options: ['3', '1'], answer: 0 },
      { text: 'Each of the three attempts passes through the logger, so the log has 3 lines. Now swap them: `withLogging(withRetry(fetchUser, 3), log)`.',
        question: 'How many lines are in the log now?', options: ['3', '1'], answer: 1 },
      { text: 'The logger is outside and sees one call, however many retries happen inside. The same rule applies to timeouts. You need the caller to wait at most 2 seconds in total.',
        question: 'Which composition caps the **total** wait at 2 seconds?', options: ['`withTimeout(withRetry(call, 3), 2000)`', '`withRetry(withTimeout(call, 2000), 3)`'], answer: 0 },
      { text: 'The outer wrapper sees the whole inner process. `withTimeout(withRetry(...))` caps everything at 2 s. `withRetry(withTimeout(...))` gives **each attempt** 2 s, so the caller can wait up to 6 s. Neither is wrong; choose the order on purpose and name it in code review.' },
    ],
    hints: ['The outer decorator sees the inner one as a single call.'],
    explanation: 'Because decorators share one interface, they nest freely, and the order decides what each one observes. An outer wrapper treats everything inside it as one call; an inner wrapper sees every individual attempt.',
    skills: ['design-patterns', 'reliability'],
  }),
  stepsEx({
    slug: 'worked-circuit-breaker', title: 'Tracing a circuit breaker',
    prompt: 'Goal: trace `withCircuitBreaker(fn, { threshold: 3, cooldownMs: 1000, clock })`. Closed means calls go through; open means calls fail immediately; after the cooldown, one trial call is allowed (half-open).',
    steps: [
      { text: 'The breaker starts **closed**. The dependency is down, and three calls in a row reject.',
        question: 'What is the state after the third consecutive failure?', options: ['Closed', 'Open'], answer: 1 },
      { text: 'Reaching the threshold opens the circuit at time `t`. At `t + 500` a new call arrives.',
        question: 'Is the underlying `fn` called?', options: ['Yes', 'No, the call fails immediately'], answer: 1 },
      { text: 'While open, the breaker fails fast and gives the dependency room to recover. At `t + 1000` the cooldown has passed, so the next call is a trial (half-open). The trial succeeds.',
        question: 'What is the state after the successful trial?', options: ['Closed, with the failure count reset', 'Still open'], answer: 0 },
      { text: 'A successful trial closes the circuit and resets the count. If the trial had failed, the breaker would open again for another cooldown.\n\n| state | on call | transitions |\n|---|---|---|\n| closed | call fn | threshold failures in a row: open |\n| open | fail fast | cooldown passed: half-open |\n| half-open | one trial | success: closed; failure: open |\n\nIt is a decorator (same interface as `fn`) built around a small state machine, with an injected clock so tests can jump past the cooldown.' },
    ],
    hints: ['Track two things: the state and the time it opened.'],
    explanation: 'A circuit breaker counts consecutive failures, opens to fail fast, and after a cooldown lets one trial through to decide whether to close or reopen. It combines a decorator with a state machine, and the injected clock makes it testable.',
    skills: ['design-patterns', 'reliability'],
  }),
  stepsEx({
    slug: 'worked-strategy-table', title: 'Turning a switch into a strategy table',
    prompt: 'Goal: refactor without changing behavior.\n\n```js\nfunction shippingCost(method, kg) {\n  switch (method) {\n    case "standard": return 500 + 100 * kg;\n    case "express": return 1500 + 200 * kg;\n    default: throw new Error("unknown method");\n  }\n}\n```',
    steps: [
      { text: 'Each branch computes a price from `kg`, so the branches carry behavior, not just values.',
        question: 'What should the table hold?', options: ['One function per method', 'One number per method'], answer: 0 },
      { text: '`const METHODS = { standard: (kg) => 500 + 100 * kg, express: (kg) => 1500 + 200 * kg };` and the function becomes `return METHODS[method](kg);`.',
        question: 'What does `shippingCost("drone", 2)` do now?', options: ['Throws `Error("unknown method")`, as before', 'Throws a TypeError: METHODS[method] is not a function'], answer: 1 },
      { text: 'The `default` branch was dropped, which changed behavior. Add a guard that reproduces it.',
        question: 'Why use `Object.hasOwn(METHODS, method)` rather than `method in METHODS`?', options: ['Because `"toString" in METHODS` is true', 'Because `in` is slower'], answer: 0 },
      { text: 'Final version:\n\n```js\nconst METHODS = {\n  standard: (kg) => 500 + 100 * kg,\n  express: (kg) => 1500 + 200 * kg,\n};\n\nfunction shippingCost(method, kg) {\n  if (!Object.hasOwn(METHODS, method)) throw new Error("unknown method");\n  return METHODS[method](kg);\n}\n```\n\nAdding `overnight` is now one new entry, and a characterization grid over `"standard"`, `"express"`, `"drone"` and `"toString"` proves nothing else changed.' },
    ],
    hints: ['A refactor must keep the old default branch.'],
    explanation: 'Branches that compute become functions in a strategy table. The easy-to-miss part is the default: the guard with `Object.hasOwn` keeps the old error for unknown and inherited names, so behavior is identical.',
    skills: ['design-patterns'],
  }),
  stepsEx({
    slug: 'worked-undo-redo', title: 'Tracing undo and redo', difficulty: 1,
    prompt: 'Goal: trace an editor built from commands with two stacks, `done` and `undone`. Actions: type "Hi", type "!", undo, undo, redo, type "?".',
    steps: [
      { text: 'After the two type commands, the text is `"Hi!"` and `done` holds [Hi, !].',
        question: 'What is the text after two undos?', options: ['`""` (empty)', '`"Hi"`', '`"H"`'], answer: 0 },
      { text: 'Each undo pops a command from `done`, reverses it and pushes it onto `undone`. The text is empty, and `undone` holds [!, Hi] with `Hi` on top.',
        question: 'What is the text after redo?', options: ['`"!"`', '`"Hi"`', '`"Hi!"`'], answer: 1 },
      { text: 'Redo pops the top of `undone` (`Hi`), executes it again and pushes it back onto `done`. The text is `"Hi"` and `undone` still holds [!]. Now the user types "?", a brand-new command, and the text becomes `"Hi?"`.',
        question: 'What happens to `undone`, which still holds the "!" command?', options: ['It is cleared', 'It is kept, so redo can add "!" later'], answer: 0 },
      { text: 'A new command starts a new branch of history, so the old future is discarded. Redoing "!" after "?" would produce `"Hi?!"`, a state the user never created.\n\n```js\nrun(cmd) { cmd.execute(); done.push(cmd); undone.length = 0; }\nundo() { const c = done.pop(); if (c) { c.undo(); undone.push(c); } }\nredo() { const c = undone.pop(); if (c) { c.execute(); done.push(c); } }\n```' },
    ],
    hints: ['Write both stacks down after every action.'],
    explanation: 'Undo moves commands from `done` to `undone`, and redo moves them back by executing again. Any new command clears `undone`, because the redo history no longer describes a path from the current state.',
    skills: ['design-patterns'],
  }),
  stepsEx({
    slug: 'worked-order-machine', title: 'An order lifecycle as a table',
    prompt: 'Goal: drive an order through `TRANSITIONS = { pending: { pay: "paid", cancel: "cancelled" }, paid: { ship: "shipped", refund: "refunded" }, shipped: { deliver: "delivered" }, delivered: {}, cancelled: {}, refunded: {} }`.',
    steps: [
      { text: 'The order starts as `pending`. The UI wants to know which buttons to show.',
        question: 'What does `Object.keys(TRANSITIONS.pending)` return?', options: ['`["pay", "cancel"]`', '`["paid", "cancelled"]`'], answer: 0 },
      { text: 'The keys are the events the state accepts; the values are where they lead. The user pays, and the status becomes `paid`. Now someone calls `transition("paid", "cancel")`.',
        question: 'What happens?', options: ['It throws "cannot cancel when paid"', 'The status becomes cancelled'], answer: 0 },
      { text: 'The `paid` row has no `cancel` entry, so the move is illegal. The status stays `paid`, because the next state is computed before anything is committed. Now an attacker sends the event name `"constructor"`.',
        question: 'With a plain lookup, what is `TRANSITIONS.paid["constructor"]`?', options: ['`undefined`', 'The `Object` function, which is truthy'], answer: 1 },
      { text: 'Plain objects inherit `constructor`, so an unchecked lookup would accept it. Final version:\n\n```js\nfunction transition(status, event) {\n  const row = TRANSITIONS[status];\n  if (!row || !Object.hasOwn(row, event)) {\n    throw new Error("cannot " + event + " when " + status);\n  }\n  return row[event];\n}\n```\n\nThe table is the whole policy: the legal moves, the terminal states (empty rows), and the buttons to show.' },
    ],
    hints: ['Each row lists events as keys and next states as values.'],
    explanation: 'A transition table turns the lifecycle into data: one lookup decides each move, empty rows make terminal states, and `Object.keys` lists the allowed actions. `Object.hasOwn` keeps inherited names from being treated as events.',
    skills: ['design-patterns'],
  }),
  stepsEx({
    slug: 'worked-sql-repo', title: 'A SQLite repository create',
    prompt: 'Goal: implement `create(user)` for `users(id INTEGER PRIMARY KEY, email TEXT, name TEXT, created_at INTEGER)` with `node:sqlite`, returning the domain shape `{ id, email, name, createdAt }`.',
    steps: [
      { text: 'Prepare the statement once: `db.prepare("INSERT INTO users (email, name, created_at) VALUES (?, ?, ?)")`.',
        question: 'Why placeholders instead of building the SQL with a template string?', options: ['Bound values cannot change the query, which prevents SQL injection', 'Placeholders make inserts faster to type'], answer: 0 },
      { text: 'Values are bound as data, so an email containing a quote stays an email. Running the insert returns `{ changes: 1, lastInsertRowid: 1n }`.',
        question: 'What must happen to `lastInsertRowid` before it becomes the user\'s id?', options: ['Nothing, it is already a number', 'Convert it with `Number()`, because it is a BigInt'], answer: 1 },
      { text: 'A BigInt would break `JSON.stringify` and strict equality with plain numbers. Reading the row back gives `{ id: 1, email: "a@x.io", name: "Ada", created_at: 1700000000000 }` with a null prototype.',
        question: 'What should the repository return?', options: ['`{ id, email, name, createdAt }`, mapped from the row', 'The raw row'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction createSqlUserRepo(db) {\n  const insert = db.prepare("INSERT INTO users (email, name, created_at) VALUES (?, ?, ?)");\n  const byId = db.prepare("SELECT id, email, name, created_at FROM users WHERE id = ?");\n  const toUser = (r) => ({ id: r.id, email: r.email, name: r.name, createdAt: r.created_at });\n  return {\n    create(u) {\n      const { lastInsertRowid } = insert.run(u.email, u.name, u.createdAt);\n      return this.findById(Number(lastInsertRowid));\n    },\n    findById(id) {\n      const r = byId.get(id);\n      return r ? toUser(r) : null;\n    },\n  };\n}\n```\n\nThe same interface as the in-memory repository, so one contract test suite can run against both.' },
    ],
    hints: ['Keep every SQL detail inside the repository.'],
    explanation: 'The repository binds values safely, converts the BigInt row id, and maps snake_case rows into plain camelCase objects. Services see only the domain interface, which the in-memory version also implements.',
    skills: ['design-patterns', 'injection-defense'],
  }),
  stepsEx({
    slug: 'worked-unit-of-work', title: 'A transfer as one unit of work',
    prompt: 'Goal: transfer 500 from account 1 (balance 300) to account 2, with `CHECK (balance >= 0)` on the accounts table. The code credits account 2 first, then debits account 1.',
    steps: [
      { text: 'Without a transaction, the credit runs: account 2 gains 500. Then the debit tries to set account 1 to -200, and the CHECK constraint throws.',
        question: 'What is in the database afterwards?', options: ['Account 2 has 500 extra, account 1 is unchanged: money was created', 'Both accounts are unchanged'], answer: 0 },
      { text: 'Each statement committed on its own, so the first write survived the failure. Wrap both in `inTransaction(db, work)`: `BEGIN`, run the work, `COMMIT`, or `ROLLBACK` on error.',
        question: 'With the transaction, what is account 2\'s balance after the failure?', options: ['Unchanged', '500 higher'], answer: 0 },
      { text: '`ROLLBACK` discards every write since `BEGIN`, including the credit. The last decision is what `inTransaction` does after rolling back.',
        question: 'What should it do with the error?', options: ['Rethrow it', 'Return null so the caller can carry on'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction inTransaction(db, work) {\n  db.exec("BEGIN");\n  try {\n    const result = work(db);\n    db.exec("COMMIT");\n    return result;\n  } catch (err) {\n    db.exec("ROLLBACK");\n    throw err;\n  }\n}\n\ninTransaction(db, () => {\n  db.prepare("UPDATE accounts SET balance = balance + ? WHERE id = ?").run(500, 2);\n  db.prepare("UPDATE accounts SET balance = balance - ? WHERE id = ?").run(500, 1);\n});\n```\n\nRethrowing lets the caller report "insufficient funds" instead of a false success.' },
    ],
    hints: ['Ask what each statement leaves behind if the next one fails.'],
    explanation: 'Grouping both updates into one transaction makes them succeed or fail together, so a constraint failure halfway through cannot create or destroy money. Rethrowing after `ROLLBACK` keeps the failure visible to the caller.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  stepsEx({
    slug: 'worked-characterization', title: 'A refactor pinned by characterization tests',
    prompt: 'Goal: replace this chain with a lookup table, without changing behavior.\n\n```js\nfunction legacyStatusLabel(s) {\n  if (s === "pending") return "Awaiting payment";\n  else if (s === "paid") return "Paid";\n  else if (s === "shipped") return "On its way";\n  else return "Unknown";\n}\n```',
    steps: [
      { text: 'Before touching the code, decide how you will know nothing changed.',
        question: 'What comes first?', options: ['Record the legacy outputs for a grid of inputs, including odd ones', 'Write the table, then read it carefully'], answer: 0 },
      { text: 'The grid is `["pending", "paid", "shipped", "lost", "", "constructor"]`. First refactor attempt: `const statusLabel = (s) => LABELS[s] ?? "Unknown";`.',
        question: 'What does this version return for `"constructor"`?', options: ['`"Unknown"`', 'The `Object` constructor function'], answer: 1 },
      { text: 'The grid catches it: `LABELS["constructor"]` is inherited from `Object.prototype`, so `??` never falls back. Switch to `Object.hasOwn(LABELS, s) ? LABELS[s] : "Unknown"`. While you are here, a teammate notices that "On its way" should be "Shipped".',
        question: 'Should the refactor change that label?', options: ['No, change it in a separate, deliberate commit with its own test', 'Yes, it is a small improvement'], answer: 0 },
      { text: 'A refactor that also changes behavior cannot be verified by the grid. Final version:\n\n```js\nconst LABELS = { pending: "Awaiting payment", paid: "Paid", shipped: "On its way" };\nconst statusLabel = (s) => (Object.hasOwn(LABELS, s) ? LABELS[s] : "Unknown");\n\nfor (const s of ["pending", "paid", "shipped", "lost", "", "constructor"]) {\n  if (legacyStatusLabel(s) !== statusLabel(s)) throw new Error("behavior changed for " + s);\n}\n```' },
    ],
    hints: ['A characterization grid compares old and new on normal and awkward inputs.'],
    explanation: 'Pinning the legacy behavior first turns "I think it is the same" into a check that runs after every step. Awkward inputs such as `"constructor"` catch the classic table bug, and real behavior changes belong in their own commit.',
    skills: ['design-patterns', 'testing'],
  }),
  stepsEx({
    slug: 'worked-saga', title: 'A checkout saga',
    prompt: 'Goal: checkout spans three services with separate databases. Steps run in order: reserve stock, charge card, book courier. Each step has an `action` and a `compensate`. Booking the courier fails.',
    steps: [
      { text: 'Reserve stock succeeded, charge card succeeded, and book courier failed. There is no shared transaction to roll back.',
        question: 'Which steps need compensating?', options: ['Reserve stock and charge card', 'Only book courier', 'All three'], answer: 0 },
      { text: 'Only completed steps changed anything, so only they are compensated. The failed step did nothing to undo.',
        question: 'In which order should the compensations run?', options: ['Refund the card, then release the stock', 'Release the stock, then refund the card'], answer: 0 },
      { text: 'Compensate newest first, because later steps may depend on earlier ones (the refund references the reservation). The saga returns `{ ok: false, failed: "book courier" }`.',
        question: 'Between the charge and the refund, can another service see that the card was charged?', options: ['Yes, briefly', 'No, the saga hides it'], answer: 0 },
      { text: 'A compensation is a new business action, not a rollback, so the intermediate state is visible for a moment. That is the price of not having a distributed transaction.\n\n```js\nasync function runSaga(steps) {\n  const done = [];\n  for (const step of steps) {\n    try {\n      await step.action();\n      done.push(step);\n    } catch (err) {\n      for (const s of done.reverse()) await s.compensate();\n      return { ok: false, failed: step.name };\n    }\n  }\n  return { ok: true };\n}\n```\n\nIt is the command pattern (execute plus undo) applied to services.' },
    ],
    hints: ['Only completed steps changed anything.'],
    explanation: 'A saga keeps a list of completed steps and, on failure, compensates them in reverse order. Because compensations are ordinary business actions, other services can observe intermediate states, which designs must tolerate.',
    skills: ['system-design', 'design-patterns'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
