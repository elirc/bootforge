import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Web Concepts Interview Drill, reviewed through six teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck before an interview

Each card asks one question an interviewer might ask. **Answer it out loud before you flip**, as if someone were across the table. Speaking forces you to produce a complete sentence, which is much closer to the real interview than nodding along to a familiar phrase.

After flipping, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong or vague. The card comes back soon.
- **Got it**: you produced the main idea with some effort.
- **Easy**: instant, precise, and you could add an example.

### Worked example

Card: *What does the \`Vary\` response header do?*

1. Say your answer first, for example: "It tells caches the response changes."
2. Flip: it lists the request headers that change the response, such as \`Vary: Accept-Encoding\`, so caches store a separate copy per value of those headers.
3. Your answer had the right direction but not the mechanism (which request headers, separate copies). In an interview that sounds vague, so press **Again**. Next time, aim for the mechanism plus an example.

### Common mistakes

- Reading the front and flipping without saying anything. Silent recognition feels like knowing, but it is not recall.
- Accepting a vague answer as "Got it". Interviewers reward precision, so practice precision.
- Skipping the explanation after a miss. That is where the correction sticks.
`, [
  flashcard({ slug: 'card-call-apply-bind', front: 'What is the difference between `call`, `apply`, and `bind`?', back: '`fn.call(thisArg, a, b)` calls now with arguments listed; `fn.apply(thisArg, [a, b])` calls now with an array; `fn.bind(thisArg, a)` returns a **new function** with `this` (and optionally leading arguments) fixed, to call later.', explanation: 'All three set `this` explicitly. `bind` is the one that does not call the function, which is why it is used for callbacks.' }),
  flashcard({ slug: 'card-await-rest', front: 'What happens to the rest of an `async` function when it reaches `await somePromise`?', back: 'The function pauses and returns control to its caller. When the promise settles, the remainder of the function is scheduled as a **microtask** and resumes with the result (or throws the rejection).', explanation: 'This is why code after an `await` runs after the current synchronous code, but before timers.' }),
  flashcard({ slug: 'card-interface-type', front: 'When would you pick `interface` over `type` in TypeScript?', back: 'For object shapes either works. `interface` supports declaration merging and `extends`, which suits public, extendable APIs. `type` is required for unions, mapped and conditional types, and tuples.', explanation: 'Many teams pick one convention for objects and use `type` wherever unions are needed. Consistency matters more than the choice.' }),
  flashcard({ slug: 'card-satisfies', front: 'What does the `satisfies` operator do in TypeScript?', back: 'It checks that a value conforms to a type **without changing** the value\'s inferred type. `const routes = { home: "/" } satisfies Record<string, string>` is checked, yet `routes.home` keeps its precise type.', explanation: 'An annotation (`const x: T = ...`) widens the value to `T`; `satisfies` validates and keeps the narrower inference.' }),
  flashcard({ slug: 'card-cors-preflight', front: 'When does a browser send a CORS preflight request?', back: 'Before a cross-origin request that is not "simple": methods other than GET, HEAD, and POST, custom headers such as `Authorization`, or a `Content-Type` like `application/json`. It sends `OPTIONS` with `Access-Control-Request-Method` and `-Headers` and waits for permission.', explanation: 'CORS is enforced by the browser to protect users. A server-to-server request with curl never sends a preflight.' }),
  flashcard({ slug: 'card-vary', front: 'What does the `Vary` response header do?', back: 'It names the request headers that change the response, such as `Vary: Accept-Encoding` or `Vary: Accept-Language`. Caches then store a separate copy for each value of those headers.', explanation: 'Forgetting `Vary` can make a CDN serve a gzip body to a client that cannot read it, or French content to English users.' }),
  flashcard({ slug: 'card-normalization', front: 'What problem does database normalization solve?', back: 'It removes duplicated facts so each fact is stored once. That prevents update anomalies, where changing a customer\'s email in one row leaves stale copies in others.', explanation: 'Read-heavy systems sometimes denormalize on purpose for speed, accepting the cost of keeping copies in sync.' }),
  flashcard({ slug: 'card-controlled-input', front: 'What is the difference between a controlled and an uncontrolled input in React?', back: 'A **controlled** input gets its `value` from state and reports changes through `onChange`, so React state is the source of truth. An **uncontrolled** input keeps its own value in the DOM, read through a ref when needed.', explanation: 'Controlled inputs make validation and formatting on every keystroke easy; uncontrolled inputs are simpler for plain forms and file inputs.' }),
  flashcard({ slug: 'card-same-origin', front: 'What is the same-origin policy?', back: 'A browser rule that a page can only read responses and DOM from the **same origin** (scheme, host, and port). Cross-origin reads are blocked unless the other origin opts in, for example with CORS headers.', explanation: 'It is why a script on `evil.example` cannot read your bank page, and it is also why CSRF works: sending a request is allowed, reading the response is not.' }),
  flashcard({ slug: 'card-httponly', front: 'What does the `HttpOnly` cookie attribute protect against, and what does it not?', back: 'It hides the cookie from JavaScript (`document.cookie`), so an XSS bug cannot **steal** the session. It does not stop XSS from **using** the session by making requests from the page, and it does nothing against CSRF.', explanation: 'Combine `HttpOnly`, `Secure`, and `SameSite` for session cookies, and still fix XSS at the source.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled, and you put them in order. In interviews, structure is what you are judged on first: guard clauses before the main path, setup before the loop, cleanup in the right place. These problems isolate exactly that, without asking you to recall every token.

Some problems include **distractors**: plausible lines that do not belong. Leave them out. Distractors are usually the classic interview bug for that snippet.

### Worked example

Goal: a route handler that returns 400 for a bad id, 404 when missing, else the user. Scrambled:

\`\`\`js
  if (!user) return res.status(404).json({ error: 'not found' });
function getUser(req, res) {
  return res.json(user);
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'bad id' });
  const user = users.get(id);
}
\`\`\`

Reasoning: the signature opens. Parse the input first, validate it (400), then look it up, then handle "not found" (404), and only then return the success case. Each early return removes one failure case, so the last line can assume everything is fine.

### Common mistakes

- Looking up data before validating input.
- Placing the success return before the failure checks.
- Ignoring indentation, which shows what is inside which block.
`, [
  parsonsEx({
    slug: 'parsons-once', title: 'A correct once',
    prompt: 'Arrange the lines into `once(fn)`, which calls `fn` the first time and returns the first result on every later call, even when that result is falsy.',
    lines: ['function once(fn) {', '  let called = false;', '  let result;', '  return function (...args) {', '    if (!called) {', '      called = true;', '      result = fn.apply(this, args);', '    }', '    return result;', '  };', '}'],
    distractors: ['    if (!result) {'],
    groups: [[2, 3]],
    hints: ['Track whether the function ran separately from what it returned.'],
    explanation: 'A separate `called` flag records that `fn` ran, so a falsy result is still cached. Setting the flag before calling `fn` also prevents re-entry if `fn` calls the wrapper. The distractor is the classic bug: it reruns `fn` whenever the result is `0`, `""`, or `undefined`.',
    skills: ['closures'],
  }),
  parsonsEx({
    slug: 'parsons-retry', title: 'Retry with exponential backoff',
    prompt: 'Arrange the lines into `retry(task, attempts, sleep)`. It awaits `task()`; on failure it waits 100 ms, then 200 ms, then 400 ms, and so on, and rethrows the last error after `attempts` tries.',
    lines: ['async function retry(task, attempts, sleep) {', '  for (let i = 0; i < attempts; i++) {', '    try {', '      return await task();', '    } catch (err) {', '      if (i === attempts - 1) throw err;', '      await sleep(100 * 2 ** i);', '    }', '  }', '}'],
    distractors: ['      return task();'],
    hints: ['Without `await`, a rejected promise escapes the `try`.'],
    explanation: '`return await` keeps the rejection inside the `try`, so the `catch` can retry. The last attempt rethrows instead of sleeping. The distractor returns the promise without awaiting it, so its rejection bypasses the `catch` and nothing is retried.',
    skills: ['async-control-flow', 'reliability'],
  }),
  parsonsEx({
    slug: 'parsons-string-array-guard', title: 'A type guard for string arrays',
    prompt: 'Arrange the lines into a TypeScript type guard that returns true only for arrays whose every item is a string.',
    lines: ['function isStringArray(value: unknown): value is string[] {', '  if (!Array.isArray(value)) return false;', '  return value.every((item) => typeof item === "string");', '}'],
    distractors: ['  return value as string[];'],
    hints: ['A type guard must return a boolean that proves the shape at runtime.'],
    explanation: 'The guard first proves `value` is an array, which also narrows it so `.every` is allowed, then checks every element. The distractor is a cast: it returns the value instead of a boolean and checks nothing at runtime.',
    skills: ['type-narrowing'],
  }),
  parsonsEx({
    slug: 'parsons-get-user-route', title: 'Validate, look up, respond',
    prompt: 'Arrange the lines into `getUser(req, res)`: respond 400 for a non-integer id, 404 when the user is missing, otherwise the user as JSON.',
    lines: ['function getUser(req, res) {', '  const id = Number(req.params.id);', '  if (!Number.isInteger(id)) return res.status(400).json({ error: "bad id" });', '  const user = users.get(id);', '  if (!user) return res.status(404).json({ error: "not found" });', '  return res.json(user);', '}'],
    distractors: ['  if (!user) return res.status(200).json(null);'],
    hints: ['Validate the input before using it.'],
    explanation: 'Input is parsed and validated first, so a bad id never reaches the lookup. A missing user gets a real 404, and only the final line handles success. The distractor hides "not found" behind a 200, which clients and monitoring would read as success.',
    skills: ['http-semantics', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-sql-clauses', title: 'Clauses in the right order',
    prompt: 'Arrange the lines into a query listing customers with at least two orders in 2026, most orders first, top 5.',
    lines: ['SELECT c.name, COUNT(o.id) AS order_count', 'FROM customers c', 'JOIN orders o ON o.customer_id = c.id', "WHERE o.placed_on >= '2026-01-01'", 'GROUP BY c.id, c.name', 'HAVING COUNT(o.id) >= 2', 'ORDER BY order_count DESC', 'LIMIT 5;'],
    distractors: ['WHERE COUNT(o.id) >= 2'],
    hints: ['Row filters come before grouping; group filters come after.'],
    explanation: 'SQL clauses have a fixed written order: SELECT, FROM, JOIN, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT. The date filter applies to rows, so it is a WHERE; the order count applies to groups, so it is a HAVING. The distractor puts an aggregate in WHERE, which is an error.',
    skills: ['sql-aggregation'],
  }),
  parsonsEx({
    slug: 'parsons-effect-cleanup', title: 'An effect that cleans up',
    prompt: 'Arrange the lines into a React effect that subscribes to a chat room when `roomId` changes and unsubscribes from the old room.',
    lines: ['useEffect(() => {', '  const connection = chat.connect(roomId);', '  connection.on("message", addMessage);', '  return () => {', '    connection.disconnect();', '  };', '}, [roomId]);'],
    distractors: ['}, []);'],
    hints: ['Which value should make the effect run again?'],
    explanation: 'The effect connects to the current room and returns a cleanup that disconnects. React runs the cleanup before re-running the effect with a new `roomId`, and on unmount. The distractor `[]` would keep the component connected to the first room forever.',
    skills: ['react-rendering'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished snippet with a few blanks. Each blank is one decision, a token or short expression, which is how interviewers often probe: "what goes here, and why?" Say the reason to yourself before you type.

Code blanks are case-sensitive and ignore extra spaces. Prose blanks (marked as text) ignore case.

### Worked example

\`\`\`js
const results = await Promise.___(urls.map((u) => fetchJson(u)));
// one failed URL must not hide the others: inspect each outcome
\`\`\`

The comment says one failure must not hide the others, so the combinator must never reject and must report each outcome. That is \`allSettled\`. \`all\` would reject on the first failure, \`race\` and \`any\` return a single result.

### Common mistakes

- Answering from the first familiar word instead of reading the comment that constrains the blank.
- Typing a whole line where a single token is expected.
- Forgetting that code is case-sensitive: \`allsettled\` is not \`allSettled\`.
`, [
  fillEx({
    slug: 'fill-debounce', title: 'Reset the timer',
    prompt: 'Complete the debounce so each call cancels the pending timer and starts a new one.',
    template: 'function debounce(fn, wait) {\n  let id;\n  return (...args) => {\n    ___(id);\n    id = ___(() => fn(...args), wait);\n  };\n}',
    blanks: [['clearTimeout'], ['setTimeout']],
    hints: ['One call cancels, the other schedules.'],
    explanation: 'Clearing the previous timer before scheduling a new one means `fn` only runs after `wait` ms with no further calls. Calling `clearTimeout(undefined)` on the first call is harmless.',
    skills: ['closures'],
  }),
  fillEx({
    slug: 'fill-promise-combinators', title: 'Pick the combinator',
    prompt: 'Fill in the combinator for each comment.',
    template: '// need every result; any failure should fail the page\nconst [user, orders] = await Promise.___([getUser(), getOrders()]);\n// show whatever loaded; report each failure separately\nconst widgets = await Promise.___(widgetIds.map(loadWidget));',
    blanks: [['all'], ['allSettled']],
    hints: ['Only one of them never rejects.'],
    explanation: '`Promise.all` rejects as soon as one input rejects, which is right when every result is required. `Promise.allSettled` waits for everything and reports each outcome, which suits independent widgets.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-mapped-type', title: 'Write Partial yourself',
    prompt: 'Complete the mapped type so `MyPartial<T>` makes every property of `T` optional, like the built-in `Partial`.',
    template: 'type MyPartial<T> = {\n  [K in ___ T]___: T[K];\n};',
    blanks: [['keyof'], ['?']],
    hints: ['Iterate over the property names of `T`.', 'One character makes a property optional.'],
    explanation: '`K in keyof T` iterates over every property name, `T[K]` keeps each property\'s type, and the `?` modifier makes it optional. Most built-in utility types are short mapped types like this one.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-http-terms', title: 'HTTP vocabulary', mode: 'text',
    prompt: 'Fill in each blank with one word.',
    template: 'GET, HEAD and OPTIONS are ___ methods because they do not change server state.\nA cached response older than its max-age is ___, but it can be revalidated.\nA 401 response means the client is not ___.',
    blanks: [['safe'], ['stale'], ['authenticated', 'authorized', 'logged in']],
    hints: ['Safe, stale, and the 401 vs 403 distinction.'],
    explanation: 'Safe methods have no side effects, so caches and prefetchers may send them freely. Stale is not the same as useless: a stale copy with an ETag can be revalidated cheaply. 401 means "who are you?"; 403 means "I know who you are, and no".',
    skills: ['http-semantics'],
  }),
  fillEx({
    slug: 'fill-parameterized', title: 'Parameterize the query',
    prompt: 'Complete the code so the search term can never change the structure of the SQL.',
    template: 'const rows = db\n  .prepare("SELECT id, name FROM users WHERE name LIKE ___ LIMIT ___")\n  .all("%" + term + "%", 20);',
    blanks: [['?'], ['?']],
    hints: ['Placeholders are filled in by the driver, in order.'],
    explanation: 'Each `?` is a placeholder the driver binds as data, so quotes in `term` are just characters and cannot end a string literal. The values passed to `.all` fill the placeholders in order.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-react-interval', title: 'An interval without stale state',
    prompt: 'Complete the effect so the counter ticks every second without stale values and stops when the component unmounts.',
    template: 'useEffect(() => {\n  const id = setInterval(() => setCount((___) => c + 1), 1000);\n  return () => ___(id);\n}, []);',
    blanks: [['c'], ['clearInterval']],
    hints: ['The updater form receives the latest value.', 'The cleanup must stop the interval.'],
    explanation: 'With the updater form, the interval never reads `count` from a stale closure, so the empty dependency array is safe. The cleanup clears the interval on unmount so it does not keep running in the background.',
    skills: ['react-rendering', 'closures'],
  }),
  fillEx({
    slug: 'fill-cookie-attributes', title: 'A safe session cookie', mode: 'text',
    prompt: 'Fill in the cookie attribute names.',
    template: 'Set-Cookie: sid=abc123; ___; Secure; ___=Lax; Path=/',
    blanks: [['HttpOnly'], ['SameSite']],
    hints: ['One hides the cookie from scripts; one limits cross-site sending.'],
    explanation: '`HttpOnly` keeps the session away from `document.cookie`, so XSS cannot read it. `Secure` restricts it to HTTPS. `SameSite=Lax` keeps it off cross-site POSTs, the main CSRF defense in modern browsers.',
    skills: ['authentication'],
  }),
  fillEx({
    slug: 'fill-lru-evict', title: 'Evict the oldest entry',
    prompt: 'Complete the eviction step of a Map-based LRU cache.',
    template: 'if (this.map.size > this.capacity) {\n  const oldest = this.map.keys().___().value;\n  this.map.___(oldest);\n}',
    blanks: [['next'], ['delete']],
    hints: ['A Map iterates in insertion order; take the first key.'],
    explanation: '`map.keys()` returns an iterator in insertion order, so its first `next()` gives the least recently used key, and `delete` removes it. Both steps are constant time.',
    skills: ['caching'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes the failure

Each snippet comes with a symptom: an input and the wrong result, or an error report. Your job is to click the line that **causes** the problem, which is not always the line where the error appears. This mirrors the debugging round in interviews, where you are handed broken code and asked to talk through it.

A good routine:

1. Restate the symptom precisely: which input, what was expected, what happened.
2. Trace one failing input through the code, line by line.
3. Find the first line where reality departs from intent.

### Worked example

\`\`\`js
async function loadAll(ids) {
  const users = [];
  ids.forEach(async (id) => users.push(await getUser(id)));
  return users;
}
\`\`\`

Symptom: \`loadAll([1, 2])\` resolves to \`[]\`. Trace: \`forEach\` calls the async callback twice; each callback pauses at \`await\` and \`forEach\` does not wait for them. The function returns the empty array immediately. The bug is line 3: \`forEach\` ignores the promises its callback returns. Fix: \`return Promise.all(ids.map(getUser))\`.

### Common mistakes

- Clicking the line where the error is thrown when the bad value was produced earlier.
- Guessing from a keyword without tracing an actual input.
- Fixing a symptom (adding a null check) instead of the cause.
`, [
  spotEx({
    slug: 'spot-curry-shared', title: 'Partials that remember too much',
    prompt: 'With `const add1 = curry(add3)(1)`, the first `add1(2)(3)` returns 6 correctly, but a second `add1(10)(20)` also returns 6. Click the buggy line.',
    code: code`
      function curry(fn) {
        const args = [];
        const next = (...more) => {
          args.push(...more);
          return args.length >= fn.length ? fn(...args) : next;
        };
        return next;
      }`,
    bugLines: [2],
    hints: ['How many argument lists exist across all calls?'],
    explanation: 'There is a single `args` array created once per `curry` call, shared by every partial. After the first full call it already holds `[1, 2, 3]`, so later calls keep calling `fn(1, 2, 3, ...)`. Each step must build a new array, for example by passing the collected arguments into a recursive helper.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-foreach-async', title: 'An empty list of users',
    prompt: '`loadAll([1, 2, 3])` should resolve to three users, but it resolves to `[]` and the users appear in the array a moment later. Click the line that causes it.',
    code: code`
      async function loadAll(ids) {
        const users = [];
        ids.forEach(async (id) => {
          const user = await getUser(id);
          users.push(user);
        });
        return users;
      }`,
    bugLines: [3],
    hints: ['Does `forEach` wait for the promise its callback returns?'],
    explanation: '`forEach` calls the async callback and ignores the promise it returns, so `loadAll` returns before any user has loaded. Use `return Promise.all(ids.map((id) => getUser(id)))` for parallel loading, or a `for...of` loop with `await` for sequential loading.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-promise-all-order', title: 'Results in the wrong order',
    prompt: 'This hand-written `promiseAll([slow, fast])` resolves with `[fastValue, slowValue]` instead of keeping input order. Click the **two** lines that must change.',
    code: code`
      function promiseAll(items) {
        return new Promise((resolve, reject) => {
          const results = [];
          if (items.length === 0) return resolve(results);
          items.forEach((item) => {
            Promise.resolve(item).then((value) => {
              results.push(value);
              if (results.length === items.length) resolve(results);
            }, reject);
          });
        });
      }`,
    bugLines: [7, 8],
    hints: ['Results must go to their input position, and the completion check must still work.'],
    explanation: '`push` stores values in finish order. Fixing only that line (`results[i] = value`) breaks line 8, because assigning index 1 first makes `results.length` jump to 2 before index 0 arrives. Both lines change: store by index and count remaining items with a separate counter.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-silent-default', title: 'A new shape with zero area',
    prompt: 'A teammate added `{ kind: "triangle"; base; height }` to the `Shape` union. The code still compiles, and every triangle reports an area of 0. Click the line that hid the problem.',
    code: code`
      function area(shape: Shape): number {
        switch (shape.kind) {
          case 'circle':
            return Math.PI * shape.radius ** 2;
          case 'rect':
            return shape.width * shape.height;
          default:
            return 0;
        }
      }`,
    bugLines: [8],
    hints: ['What should the default branch do when every case is supposed to be handled?'],
    explanation: 'The default silently returns 0 for anything unhandled, so the compiler never complains about the new member. Replace it with `return assertNever(shape)` (a function taking `never` that throws). Then adding `triangle` is a compile error until a case handles it.',
    skills: ['debugging', 'discriminated-unions'],
  }),
  spotEx({
    slug: 'spot-401-403', title: 'The app never asks users to log in',
    prompt: 'When a session expires, the single-page app should redirect to the login screen on a 401. Instead users see "You do not have permission" and stay stuck. Click the buggy line in the auth middleware.',
    code: code`
      function requireUser(req, res, next) {
        const token = req.headers.authorization?.replace(/^Bearer /, '');
        const session = token ? sessions.get(token) : null;
        if (!session) {
          return res.status(403).json({ error: 'forbidden' });
        }
        req.user = session.user;
        next();
      }`,
    bugLines: [5],
    hints: ['Is the user unknown, or known but not allowed?'],
    explanation: 'A missing or expired session means the request is not authenticated, which is a 401. Returning 403 tells the client "authenticated but not allowed", so it shows a permission error instead of sending the user to log in. Reserve 403 for real permission checks after authentication.',
    skills: ['debugging', 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-left-join-where', title: 'Customers vanish from the report',
    prompt: 'The report should list **every** customer with their order count since February (0 if none). Umbrella, who never ordered, and Globex, whose only orders are from January, are missing entirely. Click the buggy line.',
    code: code`
      SELECT c.name, COUNT(o.id) AS recent_orders
      FROM customers c
      LEFT JOIN orders o ON o.customer_id = c.id
      WHERE o.placed_on >= '2026-02-01'
      GROUP BY c.id, c.name
      ORDER BY c.name;`,
    bugLines: [4],
    hints: ['What is `o.placed_on` for a customer with no matching orders?'],
    explanation: 'Customers without matching orders get NULLs on the right side, and `NULL >= \'2026-02-01\'` is not true, so the WHERE removes them, turning the LEFT JOIN into an inner join. Move the condition into the join: `LEFT JOIN orders o ON o.customer_id = c.id AND o.placed_on >= \'2026-02-01\'`.',
    skills: ['debugging', 'sql-joins'],
  }),
  spotEx({
    slug: 'spot-stale-interval', title: 'A clock stuck at 1',
    prompt: 'This React counter should increase every second. It shows 1 forever. Click the line that causes it.',
    code: code`
      function Ticker() {
        const [count, setCount] = useState(0);
        useEffect(() => {
          const id = setInterval(() => {
            setCount(count + 1);
          }, 1000);
          return () => clearInterval(id);
        }, []);
        return <p>{count}</p>;
      }`,
    bugLines: [5],
    hints: ['Which render\'s `count` does the interval callback see?'],
    explanation: 'The effect runs once, so the interval callback closes over `count` from the first render, which is 0. Every tick sets the count to 0 + 1. Use the updater form `setCount((c) => c + 1)` so each tick uses the latest value; adding `count` to the dependencies would also work, at the cost of recreating the interval every second.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-memo-key', title: 'Prices for the wrong currency',
    prompt: '`convert(100, "EUR")` returns the right amount, but the following `convert(100, "JPY")` returns the same euro amount. Click the buggy line.',
    code: code`
      function memoize(fn) {
        const cache = new Map();
        return (...args) => {
          const key = args[0];
          if (cache.has(key)) return cache.get(key);
          const value = fn(...args);
          cache.set(key, value);
          return value;
        };
      }
      const convert = memoize((amount, currency) => amount * rates[currency]);`,
    bugLines: [4],
    hints: ['Which arguments does the cache key include?'],
    explanation: 'The key is only the first argument, so `(100, "EUR")` and `(100, "JPY")` collide and the second call returns the cached euro value. Key on all arguments, for example `JSON.stringify(args)`, or accept a resolver function. This is also how lodash\'s `memoize` behaves by default, which surprises many people.',
    skills: ['debugging', 'memoization'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the concepts

Matching practices **discrimination**: telling apart ideas that sound alike. Interviews are full of near neighbors, such as microtask vs task, \`keyof\` vs \`typeof\`, ETag vs Cache-Control, HttpOnly vs SameSite. Knowing each in isolation is not enough; you must know which one fits a situation.

Strategy: match the pairs you are sure of first, then use elimination for the rest. For each pair, say *why* it fits, not just that it looks familiar.

### Worked example

Left: \`setTimeout(fn, 0)\`, \`promise.then(fn)\`, \`requestAnimationFrame(fn)\`.
Right: "right before the next repaint", "a task after current work and microtasks", "a microtask when the promise settles".

\`.then\` is the easiest: promise callbacks are microtasks. \`setTimeout\` schedules a task. That leaves \`requestAnimationFrame\` for "before the next repaint", which is correct: it is tied to the rendering cycle, which is why it is the right tool for animation.

### Common mistakes

- Matching on a shared word (both mention "cache") instead of the actual behavior.
- Leaving the hardest pair to chance instead of reasoning about why the remaining option fits.
`, [
  matchEx({
    slug: 'match-scheduling', title: 'When does it run?',
    pairs: [
      ['`setTimeout(fn, 0)`', 'A task after current work and microtasks'],
      ['`promise.then(fn)`', 'A microtask once the promise settles'],
      ['`requestAnimationFrame(fn)`', 'Right before the next repaint'],
      ['`requestIdleCallback(fn)`', 'When the browser has spare time'],
      ['Code after `await x`', 'Resumes in a microtask after x settles'],
    ],
    hints: ['Two of them involve the rendering cycle.'],
    explanation: 'Knowing where each callback lands explains output-order puzzles and practical choices: animate with `requestAnimationFrame`, defer non-urgent work with `requestIdleCallback`, and remember that a long chain of microtasks delays rendering.',
  }),
  matchEx({
    slug: 'match-ts-operators', title: 'TypeScript operators',
    pairs: [
      ['`keyof T`', 'Union of the property names of T'],
      ['`typeof config`', 'The type of an existing value'],
      ['`T[K]`', 'The type of one property of T'],
      ['`T extends U ? X : Y`', 'Picks one of two types based on a condition'],
      ['`as const`', 'Infers the narrowest literal, readonly type'],
    ],
    hints: ['One works on values, the rest on types.'],
    explanation: 'These operators compose: `keyof typeof config` gives the keys of a real object, and `T[K]` reads a property type. Conditional types power utilities like `ReturnType`, and `as const` keeps literal values like `"GET"` from widening to `string`.',
  }),
  matchEx({
    slug: 'match-headers', title: 'HTTP headers',
    pairs: [
      ['`Authorization`', 'Carries credentials such as a bearer token'],
      ['`Cache-Control`', 'Says how long and where a response may be cached'],
      ['`ETag`', 'A validator identifying this version of the resource'],
      ['`Location`', 'Points to a new resource or redirect target'],
      ['`Retry-After`', 'Tells the client when to try again'],
      ['`Content-Type`', 'Declares the media type of the body'],
    ],
    hints: ['Group them: request credentials, caching, redirects, rate limits, body format.'],
    explanation: 'Headers carry most of HTTP\'s semantics. Interviewers often ask which header solves a problem: `Retry-After` with a 429 or 503, `Location` with a 201 or 3xx, `ETag` with conditional requests.',
  }),
  matchEx({
    slug: 'match-cookie-attributes', title: 'Cookie attributes',
    pairs: [
      ['`HttpOnly`', 'JavaScript cannot read the cookie'],
      ['`Secure`', 'Only sent over HTTPS'],
      ['`SameSite=Lax`', 'Not sent on cross-site POST requests'],
      ['`Max-Age=3600`', 'Expires one hour after being set'],
      ['`Domain=example.com`', 'Also sent to subdomains of that domain'],
    ],
    hints: ['Each attribute restricts one dimension: scripts, transport, sites, time, or hosts.'],
    explanation: 'A session cookie usually wants all of `HttpOnly`, `Secure`, and `SameSite`. `Domain` widens the scope rather than narrowing it, which is a common surprise: omit it to keep the cookie on the exact host.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Study a full solution, one step at a time

A worked example walks through a complete answer in small steps. Before each step is revealed, you predict what comes next. This is close to how a strong interview answer sounds: a sequence of small, justified decisions said out loud, each building on the last.

Use them actively:

1. Read the step.
2. Answer the checkpoint **before** revealing the next step.
3. If you were wrong, find the exact fact you were missing before moving on.

### Worked example (of a worked example)

Prompt: *Find duplicate emails in a users table.* Step 1 groups by email. Checkpoint: "Which clause keeps only emails that appear more than once?" Your prediction: \`HAVING COUNT(*) > 1\`, because the condition applies to groups. The next step confirms it and adds \`ORDER BY\` for a stable output. Making the prediction first is what turns reading into practice.

### Common mistakes

- Clicking through checkpoints quickly to see the end. The predictions are the exercise.
- Not narrating. In an interview, the reasoning between steps is what gets scored, so practice saying it.
- Skipping the final step, which usually adds the edge cases interviewers ask about.
`, [
  stepsEx({
    slug: 'worked-flatten-object', title: 'Flatten a nested object',
    prompt: 'Interview prompt: "Write `flattenObject(obj)` so `{ a: 1, b: { c: 2, d: { e: 3 } } }` becomes `{ a: 1, "b.c": 2, "b.d.e": 3 }`." Talk it through.',
    steps: [
      { text: 'Clarify first: what about arrays, `null`, and empty objects? Suppose the interviewer says: treat arrays and `null` as plain values, and skip empty objects. Then pick an approach. Nesting depth is unknown, so recursion fits.',
        question: 'What should the recursive helper take besides the current object?',
        options: ['The key prefix built so far', 'The original root object, for lookups', 'The depth limit for nested objects'], answer: 0 },
      { text: 'The helper needs the **prefix**, such as `"b.d"`, so it can build full keys. For each entry, the new key is `prefix ? prefix + "." + key : key`.',
        question: 'For a value that is a plain object (not an array, not null), what does the helper do?',
        options: ['Stores the nested object as is under the key', 'Recurses with the new key as the prefix', 'Converts it to a JSON string first'], answer: 1 },
      { text: 'Plain objects recurse with the extended prefix; everything else is written to the output under the full key.\n\n```js\nfunction flattenObject(obj, prefix = "", out = {}) {\n  for (const [key, value] of Object.entries(obj)) {\n    const path = prefix ? prefix + "." + key : key;\n    const isPlain = value !== null && typeof value === "object" && !Array.isArray(value);\n    if (isPlain) flattenObject(value, path, out);\n    else out[path] = value;\n  }\n  return out;\n}\n```',
        question: 'What does `flattenObject({ x: {} })` return?',
        options: ['{ "x": {} }', '{}', '{ "x": null }'], answer: 1 },
      { text: 'An empty object recurses and adds nothing, so the result is `{}`, matching the clarified requirement. Mention the trade-offs before the interviewer asks: keys that already contain dots become ambiguous, and very deep objects could hit the recursion limit, which an explicit stack avoids.' },
    ],
    hints: ['Recursion with an accumulated prefix.'],
    explanation: 'The answer shows the interview pattern: clarify edge cases, choose recursion because depth is unknown, carry state (the prefix) down, and finish by naming limitations. Sharing one `out` object avoids copying at every level.',
    skills: ['recursion'],
  }),
  stepsEx({
    slug: 'worked-comments-api', title: 'Design a comments endpoint',
    prompt: 'Interview prompt: "Design the API for comments on blog posts: list, create, edit, delete." Work through the design.',
    steps: [
      { text: 'Start with resources. Comments belong to posts, so listing uses the parent: `GET /posts/{postId}/comments`. Creating does too: `POST /posts/{postId}/comments`.',
        question: 'How should a client edit or delete one comment?',
        options: ['PATCH and DELETE on /comments/{id}', 'POST /editComment and POST /deleteComment', 'GET /comments/{id}?action=delete'], answer: 0 },
      { text: 'A comment has its own id, so it can be addressed directly: `PATCH /comments/{id}` and `DELETE /comments/{id}`. Never change state with GET.',
        question: 'A popular post has 40,000 comments. How should the list be paginated?',
        options: ['Return them all and let the client page through them', 'Cursor pages: ?limit=20&after=<cursor>, newest first', 'Offset pagination with ?page=2000&perPage=20'], answer: 1 },
      { text: 'Use cursor pagination ordered by `(created_at, id)`, returning `{ items, nextCursor }`. New comments arriving at the top will not cause duplicates, and deep pages stay fast.',
        question: 'A user tries to edit someone else\'s comment. What should the server return?',
        options: ['403 Forbidden, because the user is signed in', '404, or 403 if existence need not be hidden', '200 with the comment left unchanged'], answer: 1 },
      { text: 'Authorization: only the author (or a moderator) may edit or delete. Return 403, or 404 if you do not want to reveal that the comment exists. Also mention: validate body length (422 on failure), return `201` with a `Location` header on create, rate-limit creation (429) to fight spam, escape comment text on output to prevent XSS, and consider soft deletes so threads keep their structure.' },
    ],
    hints: ['Resources, methods, pagination, then authorization and abuse.'],
    explanation: 'A strong design answer moves from resources and methods to the hard parts: pagination at scale, authorization, validation, and abuse. Mentioning XSS and rate limits shows you think about the system, not just the routes.',
    skills: ['http-semantics', 'pagination'],
  }),
  stepsEx({
    slug: 'worked-duplicate-emails', title: 'Find and remove duplicate emails',
    prompt: 'Interview prompt: "A `users(id, email)` table has duplicate emails from a bug. Find them, then delete the duplicates while keeping the oldest row for each email."',
    steps: [
      { text: 'Finding duplicates is a grouping problem: group rows by email and count them.\n\n```sql\nSELECT email, COUNT(*) AS n\nFROM users\nGROUP BY email\n```',
        question: 'Which clause keeps only emails that appear more than once?',
        options: ['WHERE COUNT(*) > 1', 'HAVING COUNT(*) > 1', 'QUALIFY COUNT(*) OVER () > 1'], answer: 1 },
      { text: 'The condition is on groups, so it goes in `HAVING COUNT(*) > 1`. Now for deleting: "oldest" means the smallest id per email.',
        question: 'Which rows should the DELETE remove?',
        options: ['Rows whose id is not the minimum id for their email', 'Every row whose email appears more than once in the table', 'The row with the largest id overall'], answer: 0 },
      { text: 'Delete every row that is not the keeper for its email:\n\n```sql\nDELETE FROM users\nWHERE id NOT IN (SELECT MIN(id) FROM users GROUP BY email);\n```\n\nThe subquery lists one keeper id per email.',
        question: 'How do you stop the bug from creating duplicates again?',
        options: ['A UNIQUE index on email', 'Run the cleanup job again every night', 'Check for duplicates in the sign-up form'], answer: 0 },
      { text: 'Add `CREATE UNIQUE INDEX users_email_unique ON users(email)` after the cleanup, so the database rejects future duplicates even under concurrent signups, which an application-level check cannot guarantee. In production, also mention: run the delete in a transaction, back up or soft-delete first, normalize case (`lower(email)`) if emails are case-insensitive, and reassign rows in other tables that reference the deleted ids.' },
    ],
    hints: ['Group, filter groups, keep the minimum id, then constrain.'],
    explanation: 'This classic tests GROUP BY with HAVING, a subquery-driven DELETE, and data-integrity thinking. The final step, a unique constraint plus a careful rollout, is what separates a senior answer.',
    skills: ['sql-aggregation', 'schema-design'],
  }),
  stepsEx({
    slug: 'worked-cors-preflight', title: 'Trace a CORS preflight',
    prompt: 'The app at `https://app.example` calls `fetch("https://api.example/orders", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer t" }, body })`. Trace what the browser does.',
    steps: [
      { text: 'The page origin is `https://app.example` and the target is `https://api.example`. The hosts differ, so this is a **cross-origin** request and CORS rules apply.',
        question: 'Will the browser send the POST immediately?',
        options: ['Yes: POST is a simple method, so it is sent directly', 'No: the JSON type and Authorization header trigger a preflight', 'No: browsers block every cross-origin POST, with or without CORS'], answer: 1 },
      { text: 'The `application/json` content type and the `Authorization` header make this a non-simple request, so the browser sends a preflight:\n\n```text\nOPTIONS /orders\nOrigin: https://app.example\nAccess-Control-Request-Method: POST\nAccess-Control-Request-Headers: authorization, content-type\n```',
        question: 'Which response lets the real request proceed?',
        options: ['204 allowing the origin, POST and both headers', '200 with an empty body and no CORS headers at all', '401 Unauthorized, because the preflight carries no token'], answer: 0 },
      { text: 'The server must explicitly allow the origin, method, and headers. It may add `Access-Control-Max-Age` so the browser caches the permission. Then the browser sends the real POST with an `Origin` header.',
        question: 'The POST succeeds on the server, but its response lacks `Access-Control-Allow-Origin`. What happens?',
        options: ['The page receives the response as normal', 'The page cannot read it, though the server ran it', 'The browser retries the request with credentials'], answer: 1 },
      { text: 'The order was created, but the page cannot read the response and `fetch` rejects with a network error. This is the key interview point: CORS controls **reading**, not sending, so the server must still authenticate and protect state-changing endpoints (CSRF defenses) on its own. If cookies are used instead of a bearer token, the server also needs `Access-Control-Allow-Credentials: true` and must name the exact origin rather than `*`.' },
    ],
    hints: ['Preflight asks permission; the actual response must also carry CORS headers.'],
    explanation: 'Tracing the exact requests turns CORS from a mysterious error into a protocol: a permission check before non-simple requests, and an allow header on the real response. Remembering that CORS protects reading, not sending, is what interviewers listen for.',
    skills: ['http-semantics'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
