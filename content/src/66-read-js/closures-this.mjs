import { lesson, module_, matchEx, stepsEx, flashcard, code } from '../_lib.mjs';
import { spotFix, fixEx, tracedOut, checkedQuiz, traceViz, annotateViz, fence, has, t } from '../_reading.mjs';

const C = 'read-js';
const M = 'closures-this';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// ---------------------------------------------------------------- lesson 3: closures
const LIMITER = code`
  function makeLimiter(maxCalls, perMs, now) {
    const calls = [];
    return function allow(user) {
      const t = now();
      while (calls.length && calls[0] <= t - perMs) calls.shift();
      if (calls.length >= maxCalls) return \`\${user}: wait\`;
      calls.push(t);
      return \`\${user}: ok (\${calls.length}/\${maxCalls})\`;
    };
  }

  let clock = 0;
  const allow = makeLimiter(2, 1000, () => clock);
  console.log(allow('ana'));
  console.log(allow('ben'));
  clock = 500;
  console.log(allow('ana'));
  clock = 1200;
  console.log(allow('ben'));
`;

const closuresMd = `
## A closure is a function plus the variables it can still see

When a function is created inside another function, it keeps access to the variables of the outer call, even after that call has returned. Reading closure-heavy code (factories, middleware, hooks, rate limiters, memo caches) gets easy once you ask one question: **which call created this variable, and who else shares it?**

- Each *call* of the outer function creates a **fresh** set of variables.
- Every inner function created during that call shares that **one** set.
- A variable declared *outside* the factory is shared by **every** instance, which is usually a bug.

### Worked example: a rate limiter

${annotateViz({
  title: 'makeLimiter: what each closure owns',
  code: LIMITER,
  regions: [
    { lines: 1, kind: 'io', label: 'Factory call', note: 'Each call of `makeLimiter` gets its own `calls`, `maxCalls`, `perMs` and `now`.' },
    { lines: 2, kind: 'state', label: 'Private state', note: '`calls` lives in the closure. Nothing outside can reach it except through `allow`.' },
    { lines: [3, 9], kind: 'flow', label: 'The returned function', note: '`allow` reads and writes `calls` on every call. That is the "memory" of the limiter.' },
    { lines: 5, kind: 'note', label: 'Sliding window', note: 'Drops timestamps older than `perMs` from the front.' },
    { lines: [12, 13], kind: 'state', label: 'Injected clock', note: '`now` closes over the outer `clock` variable, so changing `clock` moves time for the limiter.' },
  ],
})}

${await traceViz({
  title: 'Two users, one shared window',
  code: LIMITER,
  probes: { 5: ['user', 't', 'calls'], 6: ['calls'] },
  notes: {
    5: ['`calls` is empty. This is the first call of this closure.', 'Same `calls` array: `ben` sees `ana`\'s timestamp.', 'At t=500 both earlier calls are still inside the 1000 ms window.', 'At t=1200 the call at t=0 has expired.'],
    6: ['After expiring old entries, 0 calls are in the window.', '1 call in the window.', '2 calls in the window, so this call is refused.', 'Both calls from t=0 have expired, so the window is empty again.'],
  },
})}

Notice that \`ana\`'s second call was refused only because \`ben\` had used the other slot. **One limiter is shared by everyone who calls it.** If the intent was "2 calls per user", the closure must hold a \`Map\` from user to timestamps. Reading the closure tells you the real scope of the limit.

### Common mistakes

- \`var\` in a loop with callbacks: one function-scoped variable, so every callback sees the final value. \`let\` creates one binding per iteration.
- A cache or counter declared at module level instead of inside the factory, so every instance shares it.
- Capturing a value once (\`const rate = config.rate\`) when the code meant to read the *current* value each time.
- Memo keys that ignore some arguments, so different calls share one cached answer.
`;

const closures = lesson('closures', 'Closures, Caches & Captured Values', closuresMd, [
  await tracedOut({
    slug: 'trace-loop-handlers', title: 'Handlers built in a loop', difficulty: 2, skills: ['code-reading', 'closures'],
    prompt: 'Both loops register click handlers for three buttons, and then every handler is called. Predict the two lines.',
    code: code`
      function buildHandlers() {
        const viaVar = [];
        const viaLet = [];
        for (var i = 0; i < 3; i++) {
          viaVar.push(() => 'button ' + i);
        }
        for (let j = 0; j < 3; j++) {
          viaLet.push(() => 'button ' + j);
        }
        return { viaVar, viaLet };
      }

      const { viaVar, viaLet } = buildHandlers();
      console.log(viaVar.map((h) => h()).join(', '));
      console.log(viaLet.map((h) => h()).join(', '));
    `,
    trace: { title: 'var vs let in loops', probes: { 5: ['i'], 8: ['j'], 10: ['i'] }, notes: { 5: 'One `i` for the whole function. Each arrow captures that same variable.', 8: 'A fresh `j` binding for every iteration.', 10: 'The `var` loop left `i` at 3. All three `viaVar` arrows read this one variable.' } },
    hints: ['A closure captures the variable, not its value at the time the arrow was created.', '`var` is function-scoped (one `i`); `let` in a `for` header is per iteration.'],
    explanation: 'All three `viaVar` handlers close over the single function-scoped `i`, which ends at 3 when the loop exits, so they print `button 3, button 3, button 3`. A `let` in a `for` header creates a new binding per iteration, so `viaLet` prints `button 0, button 1, button 2`. When you read old code with `var` and callbacks in a loop, assume this bug until proven otherwise.',
  }),
  await spotFix({
    slug: 'spot-memo-key', title: 'Euro prices show dollar amounts', skills: ['code-reading', 'debugging', 'memoization'],
    prompt: 'The price label shows `USD 12.00` for a product even when the page asks for EUR: `formatPrice(1200, \'EUR\')` returns `USD 12.00` if `formatPrice(1200, \'USD\')` ran first. Click the line that causes it.',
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

      const RATES = { USD: 1, EUR: 0.9, GBP: 0.8 };

      const formatPrice = memoize((cents, currency) => {
        const amount = (cents / 100) * RATES[currency];
        return \`\${currency} \${amount.toFixed(2)}\`;
      });
    `,
    fixed: code`
      function memoize(fn) {
        const cache = new Map();
        return (...args) => {
          const key = JSON.stringify(args);
          if (cache.has(key)) return cache.get(key);
          const value = fn(...args);
          cache.set(key, value);
          return value;
        };
      }

      const RATES = { USD: 1, EUR: 0.9, GBP: 0.8 };

      const formatPrice = memoize((cents, currency) => {
        const amount = (cents / 100) * RATES[currency];
        return \`\${currency} \${amount.toFixed(2)}\`;
      });
    `,
    check: { driver: `console.log(formatPrice(1200, 'USD'));\nconsole.log(formatPrice(1200, 'EUR'));`, buggy: 'USD 12.00\nUSD 12.00', fixed: 'USD 12.00\nEUR 10.80' },
    hints: ['The cache is shared by every call. What decides whether two calls count as "the same"?', 'The key must include every argument that changes the result.'],
    explanation: 'The cache key is only the first argument, so `(1200, \'USD\')` and `(1200, \'EUR\')` collide and the second call returns the first call\'s cached string. The key must cover every input that affects the result, for example `JSON.stringify(args)` for JSON-friendly arguments. When you review any memoize or cache helper, read the key line first.',
  }),
  await spotFix({
    slug: 'spot-shared-counter', title: 'Every widget shares one counter', skills: ['code-reading', 'debugging', 'closures'],
    prompt: 'Each comment box should number its own drafts starting at 1. With two boxes, `a.save()`, `b.save()`, `a.save()` returns `draft-1`, `draft-2`, `draft-3` instead of `draft-1`, `draft-1`, `draft-2`. Click the line that causes it.',
    code: code`
      let saved = 0;

      function createDraftBox(owner) {
        const drafts = [];
        return {
          save(text = '') {
            saved++;
            const id = 'draft-' + saved;
            drafts.push({ id, text, owner });
            return id;
          },
          list: () => drafts.map((d) => d.id),
        };
      }

      const a = createDraftBox('ana');
      const b = createDraftBox('ben');
    `,
    fixed: code`
      // Each box numbers its own drafts.

      function createDraftBox(owner) {
        let saved = 0;
        const drafts = [];
        return {
          save(text = '') {
            saved++;
            const id = 'draft-' + saved;
            drafts.push({ id, text, owner });
            return id;
          },
          list: () => drafts.map((d) => d.id),
        };
      }

      const a = createDraftBox('ana');
      const b = createDraftBox('ben');
    `,
    bugLines: [1],
    check: { driver: `console.log(a.save(), b.save(), a.save());`, buggy: 'draft-1 draft-2 draft-3', fixed: 'draft-1 draft-1 draft-2' },
    hints: ['Which variables does each call of `createDraftBox` get its own copy of?', 'A variable declared outside the factory is shared by every box it creates.'],
    explanation: '`saved` is declared at module level (line 1), so every box increments the same counter. `drafts` is declared inside the factory, so it is per box, which is why `list()` still looks right and hides the bug. Move the counter inside the factory: each call then gets its own `saved`.',
  }),
  fixEx({
    slug: 'fix-debounce-latest-args', title: 'Fix: the debounced search uses an old query', difficulty: 2, skills: ['code-reading', 'debugging', 'closures'],
    prompt: 'A search box debounces input: after the user stops typing for `wait` ms, `fn` should run **once**, with the **latest** arguments. Users report that searches run for what they typed first, and sometimes run twice. The scheduler is injected (`timers.set(fn, ms)` returns an id, `timers.clear(id)`) so tests control time. Fix `debounce` so that:\n\n- several calls within `wait` cause exactly one `fn` call, with the last call\'s arguments,\n- a call after the quiet period starts a new cycle,\n- `cancel()` drops a pending call.',
    buggy: code`
      export function debounce(fn, wait, timers) {
        let id = null;
        let pendingArgs = null;
        function debounced(...args) {
          if (pendingArgs === null) pendingArgs = args;
          id = timers.set(() => {
            id = null;
            const a = pendingArgs;
            pendingArgs = null;
            fn(...a);
          }, wait);
        }
        debounced.cancel = () => {
          if (id !== null) timers.clear(id);
          id = null;
          pendingArgs = null;
        };
        return debounced;
      }
    `,
    fixed: code`
      export function debounce(fn, wait, timers) {
        let id = null;
        let pendingArgs = null;
        function debounced(...args) {
          pendingArgs = args;
          if (id !== null) timers.clear(id);
          id = timers.set(() => {
            id = null;
            const a = pendingArgs;
            pendingArgs = null;
            fn(...a);
          }, wait);
        }
        debounced.cancel = () => {
          if (id !== null) timers.clear(id);
          id = null;
          pendingArgs = null;
        };
        return debounced;
      }
    `,
    tests: [
      t('exports debounce', has('debounce')),
      t('three quick calls → one call with the last args', `
        let now = 0; const q = new Map(); let n = 0;
        const timers = { set: (f, ms) => { q.set(++n, { f, at: now + ms }); return n; }, clear: (id) => q.delete(id) };
        const run = (to) => { now = to; for (const [id, x] of [...q]) if (x.at <= now) { q.delete(id); x.f(); } };
        const calls = []; const d = mod.debounce((s) => calls.push(s), 100, timers);
        d('r'); run(30); d('re'); run(60); d('react'); run(150); assert.deepStrictEqual(calls, []); run(160); assert.deepStrictEqual(calls, ['react']); run(500); assert.deepStrictEqual(calls, ['react']);`),
      t('a later call starts a new cycle', `
        let now = 0; const q = new Map(); let n = 0;
        const timers = { set: (f, ms) => { q.set(++n, { f, at: now + ms }); return n; }, clear: (id) => q.delete(id) };
        const run = (to) => { now = to; for (const [id, x] of [...q]) if (x.at <= now) { q.delete(id); x.f(); } };
        const calls = []; const d = mod.debounce((...a) => calls.push(a), 50, timers);
        d('a', 1); run(50); d('b', 2); run(80); d('c', 3); run(130); assert.deepStrictEqual(calls, [['a', 1], ['c', 3]]);`),
      t('cancel drops the pending call', `
        let now = 0; const q = new Map(); let n = 0;
        const timers = { set: (f, ms) => { q.set(++n, { f, at: now + ms }); return n; }, clear: (id) => q.delete(id) };
        const run = (to) => { now = to; for (const [id, x] of [...q]) if (x.at <= now) { q.delete(id); x.f(); } };
        const calls = []; const d = mod.debounce((s) => calls.push(s), 50, timers);
        d('x'); d('y'); d.cancel(); run(200); assert.deepStrictEqual(calls, []); d('z'); run(260); assert.deepStrictEqual(calls, ['z']);`),
    ],
    hints: ['Trace three quick calls. How many timers are scheduled, and what is `pendingArgs` when each fires?', 'Two separate bugs: the args are captured only on the first call, and earlier timers are never cleared.', 'Always overwrite `pendingArgs`, and clear the previous timer before scheduling a new one.'],
    explanation: 'The buggy version keeps the **first** call\'s arguments (`if (pendingArgs === null)`) and never clears earlier timers, so each call adds another timer. The first timer runs `fn` with the stale query; the later timers find `pendingArgs` already `null`, so the spread in `fn(...a)` throws a `TypeError` (`null` is not iterable) from inside the timer instead of calling `fn`. A debounce has one pending timer and the *latest* arguments, so every call replaces both.',
  }),
  await checkedQuiz({
    slug: 'quiz-captured-config', title: 'Captured once, or read every time?', skills: ['code-reading', 'closures'],
    prompt: 'An admin raises the retry limit at runtime. What does this print?\n\n' + fence(code`
      const config = { retries: 1 };

      function makeClient(cfg) {
        const retries = cfg.retries;
        return {
          limit: () => retries,
          live: () => cfg.retries,
        };
      }

      const client = makeClient(config);
      config.retries = 5;
      console.log(client.limit(), client.live());
    `),
    run: { title: 'captured value vs live reference', code: code`
      const config = { retries: 1 };

      function makeClient(cfg) {
        const retries = cfg.retries;
        return {
          limit: () => retries,
          live: () => cfg.retries,
        };
      }

      const client = makeClient(config);
      config.retries = 5;
      console.log(client.limit(), client.live());
    `, probes: { 5: ['retries', 'cfg'], 13: ['config'] } },
    options: ['1 5', '5 5', '1 1', '5 1'],
    answer: '1 5',
    hints: ['`retries` copies a number when the client is made. `cfg` is a reference to the config object.'],
    explanation: '`const retries = cfg.retries` copies the number 1 at creation time, so `limit()` keeps returning 1. `live()` reads `cfg.retries` on every call through the shared object reference, so it sees 5. Hot-reloadable settings must be read through the reference; values that must stay fixed should be copied.',
  }),
  matchEx({
    slug: 'match-closure-bugs', title: 'Closure bug patterns', skills: ['code-reading', 'closures'],
    prompt: 'Match each symptom to the closure mistake behind it.',
    pairs: [
      ['Every callback created in a loop reports the last index.', '`var` loop variable shared by all callbacks'],
      ['Two instances of a widget step on each other\'s counters.', 'State declared outside the factory'],
      ['A cached result comes back for a call with different options.', 'Memo key ignores some arguments'],
      ['A setting changed at runtime has no effect.', 'Value copied once into the closure'],
      ['A debounced handler runs with what the user typed first.', 'First call\'s arguments kept'],
    ],
    explanation: 'Each one is a question about which variables a closure captured, and when. Answer "which call created this variable?" and the bug becomes visible.',
  }),
  flashcard({
    slug: 'card-closure-question', skills: ['code-reading', 'closures'],
    front: 'Reading a factory function, how do you tell whether state is per instance or shared?',
    back: 'Variables declared **inside** the factory are created fresh on every call (per instance). Variables declared **outside** it are created once and shared by every instance.',
    explanation: 'This one check finds most shared-state bugs in factories, hooks and middleware.',
  }),
]);

// ---------------------------------------------------------------- lesson 4: this
const STORE = code`
  class CartStore {
    constructor() {
      this.items = [];
      this.listeners = [];
    }
    add(sku) {
      this.items.push(sku);
      this.listeners.forEach((fn) => fn(this.items.length));
    }
    subscribe(fn) {
      this.listeners.push(fn);
    }
  }

  const store = new CartStore();
  store.subscribe((n) => console.log('badge:', n));
  store.add('pen');

  const { add } = store;
  try {
    add('ink');
  } catch (err) {
    console.log('error:', err.message);
  }
  const bound = store.add.bind(store);
  bound('pad');
`;

const thisMd = `
## \`this\` is decided by the call, not by where the function was written

For a normal \`function\` or class method, \`this\` is set **at call time**:

| how it is called | \`this\` is |
|---|---|
| \`obj.method()\` | \`obj\` |
| \`const f = obj.method; f()\` | \`undefined\` (classes and modules are strict) |
| \`arr.forEach(obj.method)\`, \`setTimeout(obj.method)\`, \`el.onclick = obj.method\` | not \`obj\`: the method was passed without its object |
| \`obj.method.bind(obj)\` | always \`obj\` |
| \`new Fn()\` | the new object |

An **arrow function** has no \`this\` of its own. It uses the \`this\` of the code around it, which is why arrows are safe as callbacks inside methods.

So when you read a method that uses \`this\`, find **every place it is called**. If it is ever passed somewhere as a bare function, \`this\` will be lost.

### Worked example

${await traceViz({
  title: 'A method loses its object',
  code: STORE,
  probes: { 7: ['this === store', 'sku'], 8: ['this.items'], 21: ['typeof add'], 26: ['typeof bound'] },
  notes: {
    7: ['Called as `store.add(...)`, so `this` is `store`.', 'Called as plain `add(...)`: `this` is `undefined`, and the next line throws.', 'The bound copy always uses `store`.'],
    8: ['The arrow callback inside `forEach` uses the method\'s `this`, so it can read `this.items`.', 'The arrow still sees the right `this`.'],
    21: '`add` is the same function as `store.add`, detached from `store`.',
  },
})}

The detached call throws \`Cannot read properties of undefined (reading 'items')\`. That is the exact message you will see in real code when a method is passed as a callback without binding.

### Common mistakes

- Passing \`this.handleClick\` to an event API or a child component without binding it, or without defining it as an arrow-function class field.
- Using a \`function () {}\` callback inside a method (in \`forEach\`, \`setTimeout\` or \`then\`). It gets its own \`this\`.
- Defining an object-literal method as an arrow (\`total: () => this.price\`). Arrows never get the object as \`this\`.
- Assuming \`bind\` returns the same function. It returns a **new** one, which matters for \`removeEventListener\` and unsubscribe.
`;

const thisBinding = lesson('this-binding', '`this`, Methods & Callbacks', thisMd, [
  await tracedOut({
    slug: 'trace-method-extraction', title: 'Which calls keep `this`?', difficulty: 2, skills: ['code-reading'],
    prompt: 'A timer class is called four different ways. Each call is wrapped so errors are printed instead of thrown. Predict the four lines.',
    code: code`
      class Stopwatch {
        constructor(label) {
          this.label = label;
          this.laps = 0;
        }
        lap() {
          this.laps++;
          return \`\${this.label} lap \${this.laps}\`;
        }
        lapArrow = () => {
          this.laps++;
          return \`\${this.label} lap \${this.laps}\`;
        };
      }

      const sw = new Stopwatch('run');
      const attempts = [() => sw.lap(), () => [1].map(sw.lap)[0], () => [1].map(sw.lapArrow)[0], () => sw.lap.call({ label: 'other', laps: 9 })];
      for (const attempt of attempts) {
        try {
          console.log(attempt());
        } catch (err) {
          console.log('TypeError:', err.message);
        }
      }
    `,
    trace: { title: 'four ways to call a method', probes: { 7: ['this?.label', 'this?.laps'], 11: ['this.label', 'this.laps'] }, notes: { 7: ['`sw.lap()`: `this` is `sw`.', '`map(sw.lap)`: the method was passed without its object, so `this` is `undefined`.', '`.call({...})`: `this` is the object passed to `call`.'], 11: 'An arrow class field captured `this` when `sw` was constructed.' } },
    hints: ['`map(sw.lap)` passes the function alone. Inside a class, a plain call has `this === undefined`.', 'An arrow-function class field captures the instance when the object is created.', '`.call(obj)` sets `this` to `obj` for that one call.'],
    explanation: 'Call 1 is a method call: `run lap 1`. Call 2 passes `lap` to `map` without its object, so `this` is `undefined` (class bodies are strict) and reading `this.laps` throws. Call 3 uses the arrow field, which captured `sw`: `run lap 2`. Call 4 uses `.call` to supply a different `this`: `other lap 10`. Call 2 incremented nothing because it threw on `this.laps++`.',
  }),
  await spotFix({
    slug: 'spot-function-callback-this', title: 'Totals come out NaN', skills: ['code-reading', 'debugging'],
    prompt: 'The invoice total should apply the invoice\'s tax rate. Instead, `new Invoice(0.2).total([{ price: 10 }, { price: 5 }])` returns `NaN`. Click the line that causes it.',
    code: code`
      class Invoice {
        constructor(taxRate) {
          this.taxRate = taxRate;
          this.currency = 'USD';
        }

        lineTotal(line) {
          return line.price * (1 + this.taxRate);
        }

        total(lines) {
          let sum = 0;
          lines.forEach(function (line) {
            sum += line.price * (1 + this?.taxRate);
          });
          return Math.round(sum * 100) / 100;
        }
      }
    `,
    fixed: code`
      class Invoice {
        constructor(taxRate) {
          this.taxRate = taxRate;
          this.currency = 'USD';
        }

        lineTotal(line) {
          return line.price * (1 + this.taxRate);
        }

        total(lines) {
          let sum = 0;
          lines.forEach((line) => {
            sum += line.price * (1 + this?.taxRate);
          });
          return Math.round(sum * 100) / 100;
        }
      }
    `,
    check: { driver: `console.log(new Invoice(0.2).total([{ price: 10 }, { price: 5 }]));`, buggy: 'NaN', fixed: '18' },
    hints: ['Inside the callback, what is `this`?', 'A `function` callback gets its own `this` (here `undefined`), and `this?.taxRate` hides the error by producing `undefined`.'],
    explanation: 'The callback on line 13 is a `function` expression, so it gets its own `this`, which is `undefined` when `forEach` calls it. `this?.taxRate` turns the would-be crash into `undefined`, and `1 + undefined` is `NaN`. Use an arrow so `this` is the method\'s `this`. Also notice that optional chaining here *hid* a bug that would otherwise throw loudly. Treat `?.` on `this` as a smell.',
  }),
  await spotFix({
    slug: 'spot-unsubscribe-bind', title: 'Unsubscribed listeners keep firing', skills: ['code-reading', 'debugging', 'event-driven'],
    prompt: 'After a chat panel closes, it keeps logging messages: the listener count goes up and never back down. `panel.open()` then `panel.close()` should leave the bus with 0 listeners, but it leaves 1. Click the **two** lines that must change.',
    code: code`
      class Bus {
        constructor() { this.handlers = new Set(); }
        on(fn) { this.handlers.add(fn); }
        off(fn) { this.handlers.delete(fn); }
        emit(msg) { for (const fn of this.handlers) fn(msg); }
      }

      class ChatPanel {
        constructor(bus) {
          this.bus = bus;
          this.messages = [];
        }
        onMessage(msg) {
          this.messages.push(msg);
        }
        open() {
          this.bus.on(this.onMessage.bind(this));
        }
        close() {
          this.bus.off(this.onMessage.bind(this));
        }
      }

      const bus = new Bus();
      const panel = new ChatPanel(bus);
    `,
    fixed: code`
      class Bus {
        constructor() { this.handlers = new Set(); }
        on(fn) { this.handlers.add(fn); }
        off(fn) { this.handlers.delete(fn); }
        emit(msg) { for (const fn of this.handlers) fn(msg); }
      }

      class ChatPanel {
        constructor(bus) {
          this.bus = bus;
          this.messages = [];
        }
        onMessage(msg) {
          this.messages.push(msg);
        }
        open() {
          this.bus.on(this.handle ??= this.onMessage.bind(this));
        }
        close() {
          this.bus.off(this.handle);
        }
      }

      const bus = new Bus();
      const panel = new ChatPanel(bus);
    `,
    check: { driver: `panel.open();\npanel.close();\nconsole.log(bus.handlers.size);`, buggy: '1', fixed: '0' },
    hints: ['Does `fn.bind(x)` return the same function each time?', '`off` removes a function by identity. Compare what `open` adds with what `close` tries to remove.'],
    explanation: 'Every `.bind(this)` creates a **new** function, so `close()` asks the bus to delete a function it never added, and the original listener stays (a leak). The fix binds once, keeps that function (`this.handle`), and passes the *same* function to `on` and `off`. An arrow-function class field (`onMessage = (msg) => {…}`) works too. Whenever you see `.bind` or an inline arrow passed to `on`/`addEventListener`, check that the matching `off` can actually find it.',
  }),
  fixEx({
    slug: 'fix-arrow-object-method', title: 'Fix: the summary prints undefined', difficulty: 2, skills: ['code-reading', 'debugging'],
    prompt: 'A small report object formats a summary line. `report.summary()` should return `"Q3: 3 items, total 60"`, but it returns `"undefined: 3 items, total NaN"`. Read the object, find out why `this` is wrong, and fix it. Keep exporting `report` with the same methods: `summary()`, `total()`, and `add(n)` (which returns `report` so calls can chain).',
    buggy: code`
      export const report = {
        title: 'Q3',
        values: [10, 20, 30],
        total: () => this.values.reduce((a, b) => a + b, 0),
        add(n) {
          this.values.push(n);
          return this;
        },
        summary: () => \`\${this?.title}: \${report.values.length} items, total \${Number(this?.values?.reduce((a, b) => a + b, 0))}\`,
      };
    `,
    fixed: code`
      export const report = {
        title: 'Q3',
        values: [10, 20, 30],
        total() {
          return this.values.reduce((a, b) => a + b, 0);
        },
        add(n) {
          this.values.push(n);
          return this;
        },
        summary() {
          return \`\${this.title}: \${this.values.length} items, total \${this.total()}\`;
        },
      };
    `,
    tests: [
      t('summary uses the object', has('report', 'object') + `assert.equal(mod.report.summary(), 'Q3: 3 items, total 60');`),
      t('total() works as a method', `assert.equal(mod.report.total(), 60);`),
      t('add chains and updates the summary', `const r = mod.report.add(5); assert.equal(r, mod.report); assert.equal(mod.report.summary(), 'Q3: 4 items, total 65'); mod.report.values.pop();`),
      t('methods work when another object borrows them', `const other = { title: 'Q4', values: [1, 2], total: mod.report.total, summary: mod.report.summary }; assert.equal(other.summary(), 'Q4: 2 items, total 3');`),
    ],
    hints: ['At the top of an ES module, `this` is `undefined`. What `this` does an arrow function defined in an object literal get?', 'Object-literal methods that use `this` must be method shorthand (`total() { ... }`), not arrows.'],
    explanation: 'An arrow function has no `this` of its own. Defined in an object literal at the top of a module, it uses the module\'s `this`, which is `undefined`. So `total` throws when called, and `summary` hid that behind `?.` and `Number(...)` (`Number(undefined)` is `NaN`). Method shorthand gets `this` from the call (`report.summary()`), which also lets other objects borrow the methods, as the last test shows.',
  }),
  await checkedQuiz({
    slug: 'quiz-settimeout-this', title: '`this` inside a timer callback', skills: ['code-reading'],
    reviewOf: ref('this-binding', 'trace-method-extraction'),
    prompt: 'What does this print?\n\n' + fence(code`
      class Toast {
        constructor(text) { this.text = text; }
        showLater(timers) {
          timers.push(function () { return 'A:' + this?.text; });
          timers.push(() => 'B:' + this.text);
        }
      }
      const timers = [];
      new Toast('Saved').showLater(timers);
      console.log(timers.map((cb) => cb()).join(' '));
    `),
    run: { title: 'function vs arrow callback', code: code`
      class Toast {
        constructor(text) { this.text = text; }
        showLater(timers) {
          timers.push(function () { return 'A:' + this?.text; });
          timers.push(() => 'B:' + this.text);
        }
      }
      const timers = [];
      new Toast('Saved').showLater(timers);
      console.log(timers.map((cb) => cb()).join(' '));
    `, probes: { 4: ['this.text'] } },
    options: ['A:undefined B:Saved', 'A:Saved B:Saved', 'A:Saved B:undefined', 'A:undefined B:undefined'],
    answer: 'A:undefined B:Saved',
    hints: ['Each callback is later called as a bare function, `cb()`. Which kind of function ignores how it is called?'],
    explanation: 'Both callbacks are later called as plain `cb()`. The `function` callback gets `this === undefined` (class code is strict), so it returns `A:undefined`. The arrow captured the method\'s `this` (the toast) when it was created: `B:Saved`. A real `setTimeout` prints the same thing for a different reason: the timer does pass a `this` to a `function` callback (the `Timeout` object in Node, `window` in a browser), but that object has no `text` either, while the arrow still sees the toast.',
  }),
  stepsEx({
    slug: 'walk-find-this-call-sites', title: 'Where is this method called from?', skills: ['code-reading'],
    prompt: 'A bug report from a Node service says `TypeError: Cannot read properties of undefined (reading \'rows\')` happens "sometimes". Each function below runs on a different path through the app. Walk through the investigation.\n\n' + fence(code`
      class Table {
        constructor(rows) { this.rows = rows; }
        sortBy(key) {
          this.rows = [...this.rows].sort((a, b) => (a[key] < b[key] ? -1 : 1));
          return this.rows;
        }
      }

      const table = new Table([{ n: 2 }, { n: 1 }]);
      const actions = { sort: table.sortBy };

      function onLoad() { table.sortBy('n'); }                      // call site 1
      function onMenuClick() { actions.sort('n'); }                 // call site 2
      function onRefresh() { setTimeout(table.sortBy, 0, 'n'); }    // call site 3
      function onPrefs(prefs) { return prefs.then(table.sortBy); }  // call site 4 (prefs: a promise for the sort key)
    `),
    steps: [
      { text: 'The error reads `.rows` of `undefined`, so at that moment `this` is `undefined` inside `sortBy`. `this` depends on the call, not on where the method was written, so list every call site.',
        question: 'At call site 1, what is `this`?', options: ['`table`', '`undefined`', 'the `actions` object', 'the global object'], answer: 0 },
      { text: 'Call site 1 is `table.sortBy(...)`, a method call on `table`, so it works. Call site 2 stores the function on another object and calls `actions.sort("n")`.',
        question: 'At call site 2, what is `this`?', options: ['`actions`', '`table`', '`undefined`', 'the `Table` class'], answer: 0 },
      { text: 'Call site 2 is a method call on `actions`, so `this` is `actions`, which has no `rows`. `this.rows` is `undefined` and spreading it throws `TypeError: this.rows is not iterable`: a bug, but not the reported message. Call site 3 hands the detached function to `setTimeout`.',
        question: 'In Node, what is `this` when the timer calls `sortBy` at call site 3?', options: ['The timer\'s own `Timeout` object', '`undefined`', '`table`', 'The `Table` class'], answer: 0 },
      { text: 'Timers do not call their callback bare. Node calls it with `this` set to the `Timeout` object that `setTimeout` returned (a browser uses `window`). Neither has `rows`, so call site 3 fails like call site 2: `this.rows is not iterable`, thrown later from the timer as an uncaught exception. Call site 4 passes the detached function to `.then`.',
        question: 'Which call site produces the reported error message?', options: ['Call site 4: a promise calls its callback with no `this`', 'Call site 3', 'Call site 2', 'Call site 1'], answer: 0 },
      { text: 'A promise calls a `.then` callback as a plain function. Class bodies are strict code, so `this` is `undefined` and reading `.rows` throws the reported message, which surfaces as a rejected promise. It is "sometimes" because it only happens on the path that loads preferences. All three detached uses are bugs, so fix each one: `prefs.then((key) => table.sortBy(key))`, `setTimeout(() => table.sortBy("n"), 0)` and `{ sort: (k) => table.sortBy(k) }`, or make `sortBy` an arrow class field so it cannot be detached.' },
    ],
    explanation: 'Errors about `this` are found by listing call sites, not by staring at the method body. The exact message tells you what `this` was. "Cannot read properties of undefined" means the function was called with no receiver at all (a bare call, a `.then` or an array-method callback). "not iterable" means it was called on the wrong object: another object it was copied onto, or whatever the caller chose as `this`, such as the `Timeout` object for a Node timer.',
  }),
]);

export default module_(M, 'Closures, `this` & Callbacks', [closures, thisBinding]);
