import { lesson, module_, quiz, outputEx, code } from '../_lib.mjs';
import { cx, ref } from './_h.mjs';

const M = 'behavioral';

// ---------- Lesson: strategy-observer ----------

const strategyObserver = lesson(
  'strategy-observer',
  'Strategy & Observer',
  `
## Swappable behavior and change notifications

The **strategy** pattern packages each variant of an algorithm (a discount rule, a sort order, a shipping calculator) as an interchangeable function or object. The caller picks one at runtime and the code that *uses* it never branches on which one it got. In JavaScript a strategy is usually just a function stored in an object.

The **observer** pattern lets an object (the subject) notify any number of listeners when something happens, without knowing who they are. DOM events, Node's EventEmitter, Redux's \`subscribe\` and React state libraries are all observers. The non-negotiable detail is **unsubscribe**: every \`subscribe\` must hand back a way to stop listening, or long-lived pages leak listeners.

\`\`\`js
const DISCOUNTS = {
  none: (total) => total,
  percent10: (total) => total * 0.9,
  bulk: (total, qty) => (qty >= 10 ? total - 500 : total),
};
const price = (total, qty, name) => DISCOUNTS[name](total, qty);

function createEmitter() {
  const listeners = new Map();              // event -> Set of functions
  return {
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return () => listeners.get(event).delete(fn);   // unsubscribe
    },
    emit(event, payload) {
      for (const fn of [...(listeners.get(event) ?? [])]) fn(payload);
    },
  };
}
\`\`\`

Walk through it. \`DISCOUNTS\` is a strategy table: each entry has the same signature, so \`price\` simply looks one up and calls it. Adding a new promotion means adding an entry, not editing \`price\`. In the emitter, each event name maps to a \`Set\` of listeners. \`on\` returns a closure that deletes exactly that listener, which is the unsubscribe handle. \`emit\` iterates over a *copy* (\`[...set]\`), so a listener that unsubscribes itself mid-emit cannot disturb the loop.

### Common mistakes

- **Strategy lookups without a fallback or error.** \`DISCOUNTS[name]\` is \`undefined\` for a typo, and calling it throws a confusing TypeError.
- **Not returning an unsubscribe function**, or returning one that removes *all* listeners for the event.
- **Mutating the listener collection while iterating it.**
- **Letting one throwing listener stop the others** when the subject should be resilient.
`,
  [
    quiz({
      slug: 'quiz-strategy-benefit',
      prompt: 'A checkout has `if (method === "standard") {...} else if (method === "express") {...} else if ...` repeated in three functions. What does the strategy pattern change?',
      options: [
        'Each method becomes one object or function with a shared interface, chosen once, so the three functions stop branching',
        'All the methods are merged into one large function',
        'The branches move into a database trigger',
        'Each method runs in a separate thread',
      ],
      answer: 0,
      hints: ['Where would a new shipping method be added after the change?'],
      skills: ['strategy-pattern'],
      explanation:
        'Strategy replaces scattered conditionals with interchangeable implementations behind one interface. The choice happens once (a lookup), and every consumer just calls the chosen strategy. A new method is a new entry instead of edits in three places.',
    }),
    quiz({
      slug: 'quiz-unsubscribe',
      prompt: 'A component subscribes to a store when it mounts but never unsubscribes. What happens after it is shown and hidden 50 times?',
      options: [
        'The store holds 50 stale listeners that keep running (and keep the old components in memory)',
        'Nothing; listeners are removed automatically when the component hides or is garbage-collected',
        'The store throws after the second subscription',
        'Only the most recent listener is kept',
      ],
      answer: 0,
      hints: ['Who still holds a reference to each listener function?'],
      skills: ['observer-pattern'],
      explanation:
        'The subject keeps a reference to every listener until it is removed, so each mount adds one more. All 50 run on every change, and everything they close over stays reachable. That is the classic observer leak, and the reason subscribe returns an unsubscribe function.',
    }),
    outputEx({
      slug: 'output-strategy-table',
      code: code`
        const SHIPPING = {
          standard: (kg) => 5 + kg,
          express: (kg) => 15 + kg * 2,
          pickup: () => 0,
        };
        const quote = (method, kg) => (SHIPPING[method] ?? SHIPPING.standard)(kg);
        console.log(quote('express', 3), quote('pickup', 3), quote('drone', 3));
      `,
      hints: ['An unknown method falls back to standard.'],
      explanation:
        'express gives 15 + 6 = 21, pickup ignores the weight and returns 0, and the unknown `drone` falls back to standard: 5 + 3 = 8. The calling code never branches; it only selects a function.',
    }),
    outputEx({
      slug: 'output-emitter-unsubscribe',
      difficulty: 2,
      code: code`
        const listeners = new Set();
        const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
        const emit = (v) => { for (const fn of [...listeners]) fn(v); };

        const offA = subscribe((v) => console.log('A', v));
        subscribe((v) => console.log('B', v));
        emit(1);
        offA();
        emit(2);
        console.log(listeners.size);
      `,
      hints: ['After offA() only B remains.'],
      explanation:
        'Both listeners hear the first emit (A 1, B 1). Calling offA removes only A, so the second emit prints just B 2, and one listener remains. The unsubscribe closure targets exactly the function it was created for.',
    }),
    cx({
      slug: 'pricer',
      title: 'Discount strategies',
      fn: 'createPricer',
      sig: 'createPricer(strategies)',
      prompt:
        "Export `createPricer(strategies)` where strategies maps a name to `(subtotalCents, cart) => discountCents`. Return `{ price(cart, name) }` where cart is `{ items: [{ priceCents, qty }] }`. price computes the subtotal, asks the named strategy for a discount, clamps the discount to the range [0, subtotal], and returns `{ subtotal, discount, total }`. Unknown names throw an Error `'unknown strategy: ' + name`.",
      solution: code`
        export function createPricer(strategies) {
          return {
            price(cart, name) {
              if (!Object.hasOwn(strategies, name)) throw new Error('unknown strategy: ' + name);
              const subtotal = cart.items.reduce((sum, i) => sum + i.priceCents * i.qty, 0);
              const raw = strategies[name](subtotal, cart);
              const discount = Math.min(Math.max(raw, 0), subtotal);
              return { subtotal, discount, total: subtotal - discount };
            },
          };
        }
      `,
      tests: [
        ['applies the chosen strategy', "const p = mod.createPricer({ none: () => 0, tenOff: (s) => Math.round(s * 0.1) }); const cart = { items: [{ priceCents: 1000, qty: 2 }, { priceCents: 500, qty: 1 }] }; assert.deepStrictEqual(p.price(cart, 'tenOff'), { subtotal: 2500, discount: 250, total: 2250 }); assert.deepStrictEqual(p.price(cart, 'none'), { subtotal: 2500, discount: 0, total: 2500 });"],
        ['strategies can read the cart', "const p = mod.createPricer({ bulk: (s, cart) => (cart.items.reduce((q, i) => q + i.qty, 0) >= 10 ? 1000 : 0) }); assert.equal(p.price({ items: [{ priceCents: 300, qty: 10 }] }, 'bulk').total, 2000); assert.equal(p.price({ items: [{ priceCents: 300, qty: 9 }] }, 'bulk').total, 2700);"],
        ['discount is clamped', "const p = mod.createPricer({ huge: () => 99999, negative: () => -50 }); const cart = { items: [{ priceCents: 100, qty: 1 }] }; assert.deepStrictEqual(p.price(cart, 'huge'), { subtotal: 100, discount: 100, total: 0 }); assert.deepStrictEqual(p.price(cart, 'negative'), { subtotal: 100, discount: 0, total: 100 });"],
        ['unknown strategy', "assert.throws(() => mod.createPricer({}).price({ items: [] }, 'bogo'), { message: 'unknown strategy: bogo' });"],
      ],
      nudge: "Work in order: find the strategy, add up the cart, ask for a discount, then limit the discount.",
      hint: 'Look the strategy up with Object.hasOwn, compute the subtotal, then clamp with Math.min/Math.max.',
      why: 'The pricer owns the invariants (a discount can never be negative or exceed the subtotal) while strategies own only the business rule. That split means a buggy promotion can never produce a negative total, and new promotions are pure additions to the table.',
      skills: ['strategy-pattern'],
    }),
    cx({
      slug: 'sort-strategies',
      title: 'Sort order strategies',
      fn: 'sortUsers',
      sig: 'sortUsers(users, order)',
      prompt:
        "Export `sortUsers(users, order)` returning a NEW sorted array (never mutate the input). Orders: `'name'` (localeCompare ascending), `'newest'` (joinedAt descending; joinedAt is a number), `'active'` (posts descending, ties broken by name ascending). Unknown orders return a copy in the original order. Implement the orders as a table of comparator functions.",
      solution: code`
        const byName = (a, b) => a.name.localeCompare(b.name);
        const COMPARATORS = {
          name: byName,
          newest: (a, b) => b.joinedAt - a.joinedAt,
          active: (a, b) => b.posts - a.posts || byName(a, b),
        };
        export function sortUsers(users, order) {
          const copy = [...users];
          return Object.hasOwn(COMPARATORS, order) ? copy.sort(COMPARATORS[order]) : copy;
        }
      `,
      tests: [
        ['by name', "const u = [{ name: 'Cy', joinedAt: 1, posts: 0 }, { name: 'Ada', joinedAt: 3, posts: 5 }, { name: 'Bo', joinedAt: 2, posts: 5 }]; assert.deepStrictEqual(mod.sortUsers(u, 'name').map((x) => x.name), ['Ada', 'Bo', 'Cy']);"],
        ['newest and active with tie-break', "const u = [{ name: 'Cy', joinedAt: 1, posts: 0 }, { name: 'Bo', joinedAt: 3, posts: 5 }, { name: 'Ada', joinedAt: 2, posts: 5 }]; assert.deepStrictEqual(mod.sortUsers(u, 'newest').map((x) => x.name), ['Bo', 'Ada', 'Cy']); assert.deepStrictEqual(mod.sortUsers(u, 'active').map((x) => x.name), ['Ada', 'Bo', 'Cy']);"],
        ['input untouched, unknown order copies', "const u = [{ name: 'B', joinedAt: 1, posts: 0 }, { name: 'A', joinedAt: 2, posts: 0 }]; const out = mod.sortUsers(u, 'name'); assert.equal(u[0].name, 'B'); const same = mod.sortUsers(u, 'random'); assert.notStrictEqual(same, u); assert.deepStrictEqual(same.map((x) => x.name), ['B', 'A']);"],
      ],
      nudge: "Keep a table from order name to comparator; an unknown name means no sorting at all.",
      hint: 'Copy with spread before sorting; `||` chains a tie-breaker comparator.',
      why: 'Comparators are a textbook strategy: same signature, interchangeable, selected by name from a query parameter. Sorting a copy matters because Array.prototype.sort mutates, and the caller\'s list (often React state) must not change.',
      skills: ['strategy-pattern', 'immutability'],
    }),
    cx({
      slug: 'shipping-quotes-ts',
      title: 'Compare shipping strategies (TS)',
      language: 'ts',
      fn: 'quoteAll',
      sig: 'quoteAll(weightKg: number, strategies: Record<string, ShippingStrategy>): Quote[]',
      starter:
        'export type ShippingStrategy = (weightKg: number) => number | null;\nexport type Quote = { name: string; cents: number };\n\nexport function quoteAll(weightKg: number, strategies: Record<string, ShippingStrategy>): Quote[] {\n  // your code here\n}\n',
      prompt:
        'With `type ShippingStrategy = (weightKg: number) => number | null` (null means "cannot ship this weight"), export `quoteAll(weightKg, strategies: Record<string, ShippingStrategy>): Quote[]` returning `{ name, cents }` for every strategy that returned a number, sorted cheapest first, ties by name ascending.',
      solution: code`
        export type ShippingStrategy = (weightKg: number) => number | null;
        export type Quote = { name: string; cents: number };

        export function quoteAll(weightKg: number, strategies: Record<string, ShippingStrategy>): Quote[] {
          const quotes: Quote[] = [];
          for (const [name, strategy] of Object.entries(strategies)) {
            const cents = strategy(weightKg);
            if (cents !== null) quotes.push({ name, cents });
          }
          return quotes.sort((a, b) => a.cents - b.cents || a.name.localeCompare(b.name));
        }
      `,
      tests: [
        ['sorted quotes, null skipped', "const s = { post: (kg) => (kg <= 2 ? 400 : null), courier: (kg) => 900 + kg * 100, freight: () => 5000 }; assert.deepStrictEqual(mod.quoteAll(1, s), [{ name: 'post', cents: 400 }, { name: 'courier', cents: 1000 }, { name: 'freight', cents: 5000 }]); assert.deepStrictEqual(mod.quoteAll(3, s).map((q) => q.name), ['courier', 'freight']);"],
        ['zero is a valid price, ties by name', "const s = { b: () => 0, a: () => 0, c: () => null }; assert.deepStrictEqual(mod.quoteAll(5, s), [{ name: 'a', cents: 0 }, { name: 'b', cents: 0 }]);"],
        ["price order beats name order; weight reaches every strategy", "const seen = []; const s = { z: (kg) => { seen.push(kg); return 100; }, y: (kg) => { seen.push(kg); return 300; } }; assert.deepStrictEqual(mod.quoteAll(7, s), [{ name: 'z', cents: 100 }, { name: 'y', cents: 300 }]); assert.deepStrictEqual(seen, [7, 7]); assert.deepStrictEqual(mod.quoteAll(1, {}), []);"],
      ],
      nudge: "Call every strategy once, keep only the numeric answers, then sort the quotes.",
      hint: 'Check `!== null` so a free option (0) is kept.',
      why: 'Running every strategy and comparing results is a common twist on the pattern (a "best price" picker). The `number | null` return type forces each caller to handle "not applicable", and the runtime `!== null` check keeps free shipping from being mistaken for unavailable.',
      skills: ['strategy-pattern'],
    }),
    cx({
      slug: 'validate-with-rules',
      title: 'Validation rule strategies',
      fn: 'validateWith',
      sig: 'validateWith(value, rules)',
      prompt:
        "Export `validateWith(value, rules)` where rules is an array of strategy functions `(value) => string | null`. Run every rule in order and return the array of non-null messages. Also export rule factories `minLength(n)` (message `'must be at least ' + n + ' characters'`) and `matches(regex, message)`, which return rules.",
      solution: code`
        export function validateWith(value, rules) {
          return rules.map((rule) => rule(value)).filter((m) => m !== null);
        }
        export const minLength = (n) => (v) => (v.length >= n ? null : 'must be at least ' + n + ' characters');
        export const matches = (regex, message) => (v) => (regex.test(v) ? null : message);
      `,
      tests: [
        ['collects every failing message', "const rules = [mod.minLength(8), mod.matches(/[0-9]/, 'needs a digit'), mod.matches(/[A-Z]/, 'needs an uppercase letter')]; assert.deepStrictEqual(mod.validateWith('abc', rules), ['must be at least 8 characters', 'needs a digit', 'needs an uppercase letter']);"],
        ['valid value', "assert.deepStrictEqual(mod.validateWith('Secret123', [mod.minLength(8), mod.matches(/[0-9]/, 'needs a digit')]), []);"],
        ['custom inline rules mix with factories', "assert.equal(typeof mod.minLength, 'function', 'export minLength'); assert.deepStrictEqual(mod.validateWith('admin', [(v) => (v === 'admin' ? 'reserved name' : null), mod.minLength(3)]), ['reserved name']);"],
      ],
      nudge: "A rule is just a function; minLength and matches are factories that return such a function.",
      hint: 'map every rule over the value, then filter out the nulls.',
      why: 'Each rule is a strategy with the same `(value) => message | null` contract, so rule lists compose freely and new rules never touch validateWith. The factories are closures that capture configuration, the same factory idea from module one producing strategies.',
      skills: ['strategy-pattern', 'crud-validation'],
    }),
    cx({
      slug: 'observable-store',
      title: 'Observable store with unsubscribe',
      fn: 'createStore',
      sig: 'createStore(initial)',
      prompt:
        'Export `createStore(initial)` returning `{ getState(), setState(updater), subscribe(listener) }`. `setState` takes a function `(state) => newState`; if the new state is `!==` the old one, store it and call every listener with `(newState, oldState)`; if it is the same reference, notify nobody. `subscribe` returns an unsubscribe function that removes just that listener (calling it twice is harmless).',
      solution: code`
        export function createStore(initial) {
          let state = initial;
          const listeners = new Set();
          return {
            getState: () => state,
            setState(updater) {
              const prev = state;
              const next = updater(prev);
              if (next === prev) return;
              state = next;
              for (const fn of [...listeners]) fn(next, prev);
            },
            subscribe(listener) {
              listeners.add(listener);
              return () => { listeners.delete(listener); };
            },
          };
        }
      `,
      tests: [
        ['notifies with new and old state', "const s = mod.createStore({ n: 0 }); const seen = []; s.subscribe((next, prev) => seen.push([prev.n, next.n])); s.setState((st) => ({ n: st.n + 1 })); assert.deepStrictEqual(seen, [[0, 1]]); assert.deepStrictEqual(s.getState(), { n: 1 });"],
        ['same reference means no notification', 'const s = mod.createStore({ n: 0 }); let calls = 0; s.subscribe(() => calls++); s.setState((st) => st); assert.equal(calls, 0);'],
        ['unsubscribe removes only that listener', "const s = mod.createStore(0); const log = []; const offA = s.subscribe((v) => log.push('a' + v)); s.subscribe((v) => log.push('b' + v)); s.setState(() => 1); offA(); offA(); s.setState(() => 2); assert.deepStrictEqual(log, ['a1', 'b1', 'b2']);"],
      ],
      nudge: "Remember the old state before replacing it, so listeners can receive both.",
      hint: 'Compare the updater result to the previous state with `===` before notifying.',
      why: 'This is the core of Redux, Zustand and every React external store: an observer subject whose change detection is reference equality, which is exactly why reducers must return new objects instead of mutating. Returning a per-listener unsubscribe closure is what lets components clean up on unmount.',
      skills: ['observer-pattern', 'immutability'],
    }),
    cx({
      slug: 'resilient-emit',
      title: 'Emit that survives a throwing listener',
      fn: 'createSafeEmitter',
      sig: 'createSafeEmitter()',
      prompt:
        'Export `createSafeEmitter()` returning `{ on(event, fn), emit(event, payload) }`. `on` returns an unsubscribe function. `emit` calls every listener for the event in subscription order; if a listener throws, keep calling the rest. emit returns the array of errors thrown (empty when all succeeded).',
      solution: code`
        export function createSafeEmitter() {
          const map = new Map();
          return {
            on(event, fn) {
              if (!map.has(event)) map.set(event, []);
              const entry = { fn };
              map.get(event).push(entry);
              return () => {
                const list = map.get(event);
                const i = list.indexOf(entry);
                if (i !== -1) list.splice(i, 1);
              };
            },
            emit(event, payload) {
              const errors = [];
              for (const { fn } of [...(map.get(event) ?? [])]) {
                try { fn(payload); } catch (err) { errors.push(err); }
              }
              return errors;
            },
          };
        }
      `,
      tests: [
        ['all listeners run despite a throw', "const e = mod.createSafeEmitter(); const log = []; e.on('save', (p) => log.push('a' + p)); e.on('save', () => { throw new Error('bad listener'); }); e.on('save', (p) => log.push('c' + p)); const errors = e.emit('save', 1); assert.deepStrictEqual(log, ['a1', 'c1']); assert.equal(errors.length, 1); assert.equal(errors[0].message, 'bad listener');"],
        ['events are separate; no listeners means no errors', "const e = mod.createSafeEmitter(); const log = []; e.on('a', () => log.push('a')); assert.deepStrictEqual(e.emit('b', 0), []); assert.deepStrictEqual(log, []);"],
        ['unsubscribe and duplicate subscriptions', "const e = mod.createSafeEmitter(); let n = 0; const fn = () => n++; const off1 = e.on('x', fn); e.on('x', fn); e.emit('x'); assert.equal(n, 2); off1(); e.emit('x'); assert.equal(n, 3);"],
      ],
      nudge: "One throwing listener must not stop the loop, so the try/catch goes inside the loop.",
      hint: 'Wrap each listener call in its own try/catch and collect the errors.',
      why: 'A subject should not let one faulty subscriber silence the others (an analytics listener crashing must not stop the save confirmation). Returning the errors instead of swallowing them keeps failures visible. Storing a wrapper entry per subscription lets the same function be subscribed twice and removed one subscription at a time.',
      skills: ['observer-pattern', 'error-handling'],
    }),
    cx({
      slug: 'emitter-challenge',
      title: 'Challenge: a robust event emitter',
      difficulty: 3,
      fn: 'createEmitter',
      sig: 'createEmitter()',
      prompt: code`
        Export \`createEmitter()\` returning:
        - \`on(event, fn)\`: subscribe; returns an unsubscribe function (idempotent: calling it again does nothing)
        - \`once(event, fn)\`: like on, but the listener is removed before its first call; also returns an unsubscribe function
        - \`emit(event, payload)\`: calls listeners in subscription order and returns the NUMBER of listeners called
        - \`listenerCount(event)\`
        Snapshot semantics: listeners added during an emit are NOT called in that emit; listeners removed during an emit (by an earlier listener) are NOT called if they have not run yet. The same function subscribed twice is called twice.
      `,
      solution: code`
        export function createEmitter() {
          const map = new Map();
          const listFor = (event) => {
            if (!map.has(event)) map.set(event, []);
            return map.get(event);
          };
          function add(event, fn, once) {
            const entry = { fn, once, active: true };
            listFor(event).push(entry);
            return () => {
              if (!entry.active) return;
              entry.active = false;
              const list = listFor(event);
              list.splice(list.indexOf(entry), 1);
            };
          }
          return {
            on: (event, fn) => add(event, fn, false),
            once: (event, fn) => add(event, fn, true),
            emit(event, payload) {
              let called = 0;
              for (const entry of [...listFor(event)]) {
                if (!entry.active) continue;
                if (entry.once) {
                  entry.active = false;
                  const list = listFor(event);
                  list.splice(list.indexOf(entry), 1);
                }
                called += 1;
                entry.fn(payload);
              }
              return called;
            },
            listenerCount: (event) => listFor(event).length,
          };
        }
      `,
      tests: [
        ['on, emit count and order', "const e = mod.createEmitter(); const log = []; e.on('x', (p) => log.push('a' + p)); e.on('x', (p) => log.push('b' + p)); assert.equal(e.emit('x', 1), 2); assert.deepStrictEqual(log, ['a1', 'b1']); assert.equal(e.emit('nothing'), 0);"],
        ['once fires a single time', "const e = mod.createEmitter(); let n = 0; e.once('ready', () => n++); assert.equal(e.listenerCount('ready'), 1); e.emit('ready'); e.emit('ready'); assert.equal(n, 1); assert.equal(e.listenerCount('ready'), 0);"],
        ['unsubscribe is idempotent and precise', "const e = mod.createEmitter(); const log = []; const fn = () => log.push('f'); const off1 = e.on('x', fn); e.on('x', fn); off1(); off1(); assert.equal(e.listenerCount('x'), 1); e.emit('x'); assert.deepStrictEqual(log, ['f']);"],
        ['listeners added during emit wait for the next emit', "const e = mod.createEmitter(); const log = []; e.on('x', () => { log.push('first'); e.on('x', () => log.push('late')); }); e.emit('x'); assert.deepStrictEqual(log, ['first']); e.emit('x'); assert.deepStrictEqual(log, ['first', 'first', 'late']);"],
        ['listeners removed during emit are skipped', "const e = mod.createEmitter(); const log = []; let offB; e.on('x', () => { log.push('a'); offB(); }); offB = e.on('x', () => log.push('b')); assert.equal(e.emit('x'), 1); assert.deepStrictEqual(log, ['a']);"],
        ['once can be cancelled before it fires; reentrant emit runs once listener only once', "const e = mod.createEmitter(); let n = 0; const off = e.once('x', () => n++); off(); e.emit('x'); assert.equal(n, 0); let m = 0; e.once('y', () => { m++; e.emit('y'); }); e.emit('y'); assert.equal(m, 1);"],
      ],
      hints: [
        'Store an entry object per subscription ({ fn, once, active }) rather than the bare function.',
        'Iterate over a copy of the list for snapshot semantics, but skip entries whose `active` flag was cleared mid-emit.',
        'For once, deactivate and remove the entry BEFORE calling it, so a reentrant emit cannot call it again.',
      ],
      explanation:
        'Entry objects make each subscription individually addressable, which gives you duplicate subscriptions, idempotent unsubscribes and cheap "is it still active?" checks. The copy-then-check loop is the standard answer to mutation during iteration: the snapshot freezes who might be called, and the active flag honors removals that happen mid-emit. Removing once-listeners before invoking them closes the reentrancy hole where a listener emits the same event.',
      skills: ['observer-pattern', 'event-driven'],
    }),
    cx({
      slug: 'price-watcher',
      title: 'Threshold watcher that fires on crossings',
      reviewOf: ref(M, 'strategy-observer', 'emitter-challenge'),
      fn: 'createPriceWatcher',
      sig: 'createPriceWatcher()',
      prompt: code`
        Export \`createPriceWatcher()\` returning \`{ watch(symbol, { above, below }, fn), update(symbol, price) }\`.
        - \`watch\` registers an observer and returns an unsubscribe function. Either threshold may be omitted.
        - \`update\` records the latest price and notifies watchers of that symbol only on a CROSSING: call \`fn({ symbol, price, direction: 'above' })\` when the price moves from \`<= above\` (or no previous price) to \`> above\`, and \`fn({ symbol, price, direction: 'below' })\` when it moves from \`>= below\` (or no previous price) to \`< below\`. Staying past a threshold does not notify again.
        - Each watcher remembers the last price it saw, so a watcher added later starts with no previous price.
      `,
      solution: code`
        export function createPriceWatcher() {
          const watchers = new Set();
          return {
            watch(symbol, { above, below }, fn) {
              const w = { symbol, above, below, fn, last: undefined };
              watchers.add(w);
              return () => { watchers.delete(w); };
            },
            update(symbol, price) {
              for (const w of [...watchers]) {
                if (w.symbol !== symbol) continue;
                const prev = w.last;
                w.last = price;
                if (w.above !== undefined && price > w.above && (prev === undefined || prev <= w.above)) w.fn({ symbol, price, direction: 'above' });
                if (w.below !== undefined && price < w.below && (prev === undefined || prev >= w.below)) w.fn({ symbol, price, direction: 'below' });
              }
            },
          };
        }
      `,
      tests: [
        ['fires once per crossing', "const w = mod.createPriceWatcher(); const log = []; w.watch('ACME', { above: 100 }, (e) => log.push(e.direction + e.price)); w.update('ACME', 90); w.update('ACME', 101); w.update('ACME', 105); w.update('ACME', 99); w.update('ACME', 120); assert.deepStrictEqual(log, ['above101', 'above120']);"],
        ['below threshold and first price', "const w = mod.createPriceWatcher(); const log = []; w.watch('X', { below: 10 }, (e) => log.push(e)); w.update('X', 5); w.update('X', 4); assert.deepStrictEqual(log, [{ symbol: 'X', price: 5, direction: 'below' }]);"],
        ['other symbols and unsubscribe', "const w = mod.createPriceWatcher(); let n = 0; const off = w.watch('A', { above: 1 }, () => n++); w.update('B', 50); assert.equal(n, 0); off(); w.update('A', 50); assert.equal(n, 0);"],
        ['late watcher has no previous price', "const w = mod.createPriceWatcher(); w.update('A', 200); const log = []; w.watch('A', { above: 100 }, (e) => log.push(e.price)); w.update('A', 210); assert.deepStrictEqual(log, [210]);"],
      ],
      hints: ['Keep `last` per watcher, compare previous and current against each threshold.', 'A crossing needs BOTH: the new price is past the threshold, and the previous one was not (or there was none).'],
      why: 'Same observer skeleton as the emitter (subscribe, unsubscribe handle, iterate a snapshot) but with edge-triggered notification: observers care about state CHANGES, not every update. Per-watcher memory is what makes late subscribers behave predictably.',
      skills: ['observer-pattern'],
    }),
  ]
);

// ---------- Lesson: command-chain ----------

const commandChain = lesson(
  'command-chain',
  'Command & Chain of Responsibility',
  `
## Actions as objects, requests through a chain

The **command** pattern turns an action into a value: an object with \`execute()\` and (usually) \`undo()\`. Once actions are values you can store them in a history, replay them, batch them into macros, and undo them, which is how text editors, drawing apps and "undo send" features work.

The **chain of responsibility** passes a request along a list of handlers. Each handler either deals with the request or hands it to the next one. Express middleware, Koa's \`(ctx, next)\`, and support-ticket routing rules are all chains.

\`\`\`js
function insertText(doc, text) {
  return {
    execute() { doc.text += text; },
    undo() { doc.text = doc.text.slice(0, doc.text.length - text.length); },
  };
}

const doc = { text: '' };
const undoStack = [];
function run(cmd) { cmd.execute(); undoStack.push(cmd); }
run(insertText(doc, 'Hello'));
run(insertText(doc, ' world'));
undoStack.pop().undo();        // doc.text === 'Hello'
\`\`\`

Walk through it. \`insertText\` is a command factory: it captures the document and the text to insert, and returns an object that knows how to apply and reverse exactly that change. \`run\` executes a command and remembers it. Undo pops the most recent command and asks it to reverse itself; the history never needs to know what kind of command it holds.

A minimal chain:

\`\`\`js
const compose = (handlers) => (req) => {
  const dispatch = (i) => (i < handlers.length ? handlers[i](req, () => dispatch(i + 1)) : undefined);
  return dispatch(0);
};
\`\`\`

Each handler receives \`next\`. Calling it continues down the chain, and not calling it stops the chain. That is how an auth middleware ends a request early.

### Common mistakes

- **Undo that depends on current state instead of captured state.** Capture what you need at execute time (for example, the removed text) so undo is exact.
- **Forgetting to clear the redo stack** after a new command; redoing on top of a different history corrupts data.
- **Calling \`next()\` twice** in a chain, which runs downstream handlers twice.
`,
  [
    quiz({
      slug: 'quiz-redo-cleared',
      prompt: 'An editor has undone two commands (they sit on the redo stack). The user now types a new character. What should happen to the redo stack?',
      options: [
        'Clear it, because the undone commands no longer apply on top of the new history',
        'Keep it, so that redo can still restore the undone commands on top of the new one',
        'Merge it into the undo stack',
        'Execute every command on it immediately',
      ],
      answer: 0,
      hints: ['The redo commands were recorded against a document state that no longer exists.'],
      explanation:
        'Redo commands assume the document is exactly as it was when they were undone. A new command creates a different branch of history, so redoing the old ones would apply edits to the wrong state. Every undo/redo implementation clears redo on a new command.',
    }),
    quiz({
      slug: 'quiz-chain-stop',
      prompt: 'In a `(req, next)` handler chain, how does an authentication handler reject a request so that later handlers never run?',
      options: [
        'It returns a response without calling `next()`',
        'It calls `next()` twice',
        'It throws inside the last handler',
        'It deletes the remaining handlers from the array',
      ],
      answer: 0,
      hints: ['Who decides whether the rest of the chain runs?'],
      explanation:
        'Each handler controls continuation: calling next() passes the request on, and returning without calling it ends the chain right there. Calling next twice runs downstream handlers twice, and mutating the handler list is a hack that affects every future request.',
    }),
    outputEx({
      slug: 'output-undo-stack',
      code: code`
        const state = { n: 0 };
        const add = (k) => ({ execute: () => { state.n += k; }, undo: () => { state.n -= k; } });
        const history = [];
        for (const k of [5, 10, 20]) { const c = add(k); c.execute(); history.push(c); }
        history.pop().undo();
        console.log(state.n, history.length);
        history.pop().undo();
        console.log(state.n);
      `,
      hints: ['Undo pops the most recent command first.'],
      explanation:
        'After executing +5, +10 and +20 the value is 35. The first undo reverses the most recent command (+20), giving 15 with two commands left; the second reverses +10, giving 5. A stack gives last-in, first-out undo order.',
    }),
    outputEx({
      slug: 'output-chain-order',
      difficulty: 2,
      code: code`
        const log = [];
        const handlers = [
          (req, next) => { log.push('auth'); return req.user ? next() : 'denied'; },
          (req, next) => { log.push('validate'); const r = next(); log.push('after'); return r; },
          (req) => { log.push('handle'); return 'ok'; },
        ];
        const run = (req) => {
          const dispatch = (i) => handlers[i](req, () => dispatch(i + 1));
          return dispatch(0);
        };
        console.log(run({ user: 'ada' }), log.join(' '));
        log.length = 0;
        console.log(run({}), log.join(' '));
      `,
      hints: ['The second handler logs "after" once next() returns.', 'Without a user, auth never calls next.'],
      explanation:
        'With a user, the chain flows auth, validate, handle, then unwinds back into validate, which logs "after"; the result is ok. Without a user, auth returns "denied" without calling next, so only "auth" is logged. Code after next() runs on the way back out, just like Koa middleware.',
    }),
    cx({
      slug: 'editor-commands',
      title: 'Editor with undo and redo',
      fn: 'createEditor',
      sig: 'createEditor()',
      prompt: code`
        Export \`createEditor()\` returning \`{ type(text), backspace(n), undo(), redo(), text() }\`. Implement type and backspace as COMMANDS with execute/undo:
        - \`type(text)\` appends text
        - \`backspace(n)\` deletes the last n characters (or fewer if the text is shorter); its undo must restore exactly what was removed
        - \`undo()\` / \`redo()\` return true if something was undone/redone, false otherwise
        - a new type/backspace clears the redo stack
      `,
      solution: code`
        export function createEditor() {
          let text = '';
          const undoStack = [];
          const redoStack = [];
          const run = (cmd) => { cmd.execute(); undoStack.push(cmd); redoStack.length = 0; };
          return {
            type(s) {
              run({ execute: () => { text += s; }, undo: () => { text = text.slice(0, text.length - s.length); } });
            },
            backspace(n) {
              let removed = '';
              run({
                execute: () => { removed = text.slice(Math.max(0, text.length - n)); text = text.slice(0, text.length - removed.length); },
                undo: () => { text += removed; },
              });
            },
            undo() {
              const cmd = undoStack.pop();
              if (!cmd) return false;
              cmd.undo();
              redoStack.push(cmd);
              return true;
            },
            redo() {
              const cmd = redoStack.pop();
              if (!cmd) return false;
              cmd.execute();
              undoStack.push(cmd);
              return true;
            },
            text: () => text,
          };
        }
      `,
      tests: [
        ['type, undo, redo', "const e = mod.createEditor(); e.type('Hello'); e.type(' world'); assert.equal(e.undo(), true); assert.equal(e.text(), 'Hello'); assert.equal(e.redo(), true); assert.equal(e.text(), 'Hello world');"],
        ['backspace undo restores removed text', "const e = mod.createEditor(); e.type('abcdef'); e.backspace(2); assert.equal(e.text(), 'abcd'); e.backspace(10); assert.equal(e.text(), ''); e.undo(); assert.equal(e.text(), 'abcd'); e.undo(); assert.equal(e.text(), 'abcdef');"],
        ['new command clears redo; empty stacks return false', "const e = mod.createEditor(); assert.equal(e.undo(), false); e.type('a'); e.type('b'); e.undo(); e.type('c'); assert.equal(e.redo(), false); assert.equal(e.text(), 'ac');"],
      ],
      hints: ['Write a `run(cmd)` helper that executes, pushes onto undo, and clears redo.', 'backspace must remember the removed characters inside its command, captured at execute time.'],
      why: 'Capturing `removed` at execute time is what makes undo exact even when backspace asked for more characters than existed. Because undo and redo only call execute/undo, adding a new command type (say, uppercase-selection) needs no changes to the history logic.',
      skills: ['design-patterns', 'closures'],
    }),
    cx({
      slug: 'macro-command',
      title: 'Macro commands',
      fn: 'macro',
      sig: 'macro(commands)',
      prompt:
        'Export `macro(commands)` returning a command `{ execute(), undo() }` that executes all commands in order and undoes them in REVERSE order. If one command throws during execute, undo the ones that already ran (in reverse), then rethrow the error.',
      solution: code`
        export function macro(commands) {
          return {
            execute() {
              const done = [];
              try {
                for (const c of commands) { c.execute(); done.push(c); }
              } catch (err) {
                for (const c of done.reverse()) c.undo();
                throw err;
              }
            },
            undo() {
              for (const c of [...commands].reverse()) c.undo();
            },
          };
        }
      `,
      tests: [
        ['order of execute and undo', "const log = []; const cmd = (n) => ({ execute: () => log.push('do' + n), undo: () => log.push('undo' + n) }); const m = mod.macro([cmd(1), cmd(2), cmd(3)]); m.execute(); m.undo(); assert.deepStrictEqual(log, ['do1', 'do2', 'do3', 'undo3', 'undo2', 'undo1']);"],
        ['partial failure rolls back', "const log = []; const cmd = (n) => ({ execute: () => log.push('do' + n), undo: () => log.push('undo' + n) }); const bad = { execute: () => { throw new Error('nope'); }, undo: () => log.push('undoBad') }; const m = mod.macro([cmd(1), cmd(2), bad, cmd(4)]); assert.throws(() => m.execute(), { message: 'nope' }); assert.deepStrictEqual(log, ['do1', 'do2', 'undo2', 'undo1']);"],
        ['does not mutate the commands array', "const cmds = [{ execute() {}, undo() {} }, { execute() {}, undo() {} }]; const first = cmds[0]; const m = mod.macro(cmds); m.execute(); m.undo(); assert.equal(cmds[0], first);"],
      ],
      nudge: "Keep a list of the commands that finished; that list is exactly what a failure must undo.",
      hint: 'Track which commands completed so a failure can undo just those. Copy before reversing.',
      why: 'A macro is a command made of commands (the composite idea), so the history treats it as one undo step. The partial-failure rollback gives it all-or-nothing behavior, the same guarantee a database transaction provides, which you will meet again in the unit-of-work lesson.',
      skills: ['design-patterns', 'error-handling'],
    }),
    cx({
      slug: 'first-handler-chain',
      title: 'Routing chain: first handler wins',
      fn: 'createRouter',
      sig: 'createRouter(handlers, fallback)',
      prompt:
        'Export `createRouter(handlers, fallback)`. Each handler is `(ticket) => result | null`. The returned function passes the ticket to each handler in order and returns the first non-null result; handlers after it must not run. If every handler returns null, return `fallback(ticket)`.',
      solution: code`
        export function createRouter(handlers, fallback) {
          return (ticket) => {
            for (const handle of handlers) {
              const result = handle(ticket);
              if (result !== null) return result;
            }
            return fallback(ticket);
          };
        }
      `,
      tests: [
        ['first match wins and stops the chain', "const ran = []; const route = mod.createRouter([(t) => { ran.push('billing'); return t.topic === 'billing' ? 'finance-team' : null; }, (t) => { ran.push('urgent'); return t.priority === 'high' ? 'on-call' : null; }, (t) => { ran.push('any'); return 'support'; }], () => 'triage'); assert.equal(route({ topic: 'billing', priority: 'high' }), 'finance-team'); assert.deepStrictEqual(ran, ['billing']);"],
        ['later handler matches', "const route = mod.createRouter([(t) => (t.topic === 'billing' ? 'finance' : null), (t) => (t.priority === 'high' ? 'on-call' : null)], () => 'triage'); assert.equal(route({ topic: 'bug', priority: 'high' }), 'on-call');"],
        ['fallback and falsy results', "const route = mod.createRouter([(t) => (t.n === 0 ? 0 : null)], (t) => 'fallback:' + t.n); assert.equal(route({ n: 0 }), 0); assert.equal(route({ n: 1 }), 'fallback:1');"],
      ],
      nudge: "A plain for...of loop can return as soon as one handler gives a non-null result.",
      hint: 'Compare strictly to null so results like 0 or an empty string still count as handled.',
      why: 'This is the simplest chain of responsibility: ordered handlers, first claimant wins. Rule order becomes data, so reprioritizing routing is reordering an array. The strict null check keeps legitimate falsy results from being treated as "not mine".',
      skills: ['design-patterns'],
    }),
    cx({
      slug: 'compose-middleware',
      title: 'Koa-style async middleware composer',
      fn: 'compose',
      sig: 'compose(middleware)',
      prompt:
        "Export `compose(middleware)` where each middleware is `async (ctx, next) => {}`. Return `async (ctx) => {}` that runs the first middleware with a `next` that runs the second, and so on; `next` after the last middleware resolves immediately. Calling `next()` more than once in the same middleware must reject with an Error `'next() called multiple times'`.",
      solution: code`
        export function compose(middleware) {
          return (ctx) => {
            let lastIndex = -1;
            const dispatch = async (i) => {
              if (i <= lastIndex) throw new Error('next() called multiple times');
              lastIndex = i;
              const fn = middleware[i];
              if (!fn) return;
              await fn(ctx, () => dispatch(i + 1));
            };
            return dispatch(0);
          };
        }
      `,
      tests: [
        ['onion order', "const log = []; const run = mod.compose([async (ctx, next) => { log.push(1); await next(); log.push(6); }, async (ctx, next) => { log.push(2); await next(); log.push(5); }, async (ctx, next) => { log.push(3); ctx.body = 'hi'; log.push(4); }]); const ctx = {}; await run(ctx); assert.deepStrictEqual(log, [1, 2, 3, 4, 5, 6]); assert.equal(ctx.body, 'hi');"],
        ['short-circuit without next', "const log = []; const run = mod.compose([async (ctx, next) => { if (!ctx.user) { ctx.status = 401; return; } await next(); }, async (ctx) => { log.push('handler'); }]); const ctx = {}; await run(ctx); assert.equal(ctx.status, 401); assert.deepStrictEqual(log, []);"],
        ['double next rejects', "const run = mod.compose([async (ctx, next) => { await next(); await next(); }]); await assert.rejects(run({}), { message: 'next() called multiple times' });"],
        ['errors propagate to the caller', "const run = mod.compose([async (ctx, next) => { try { await next(); } catch (e) { ctx.error = e.message; } }, async () => { throw new Error('boom'); }]); const ctx = {}; await run(ctx); assert.equal(ctx.error, 'boom');"],
      ],
      hints: ['A recursive `dispatch(i)` that calls middleware[i](ctx, () => dispatch(i + 1)).', 'Track the highest index dispatched; dispatching an index that is not higher means next was called twice.'],
      why: 'This is essentially koa-compose. The recursion builds the onion: code before `await next()` runs on the way in and code after runs on the way out, which is how timing and error-handling middleware wrap everything downstream. The index guard catches the classic double-next bug that would otherwise run handlers twice.',
      skills: ['higher-order-functions', 'async-control-flow'],
    }),
    cx({
      slug: 'todo-commands-ts',
      title: 'Typed immutable commands (TS)',
      language: 'ts',
      fn: 'applyAll',
      sig: 'applyAll(state: Todo[], commands: TodoCommand[]): Todo[]',
      starter:
        "export type Todo = { id: number; title: string; done: boolean };\nexport type TodoCommand =\n  | { kind: 'add'; id: number; title: string }\n  | { kind: 'toggle'; id: number }\n  | { kind: 'remove'; id: number };\n\nexport function applyCommand(state: Todo[], cmd: TodoCommand): Todo[] {\n  // your code here\n}\n\nexport function applyAll(state: Todo[], commands: TodoCommand[]): Todo[] {\n  // your code here\n}\n",
      prompt:
        "Commands can also be plain data. Given `type TodoCommand = { kind: 'add'; id; title } | { kind: 'toggle'; id } | { kind: 'remove'; id }`, export `applyCommand(state, cmd)` returning a NEW array (never mutate state or its todos): add appends `{ id, title, done: false }`, toggle flips done for that id, remove filters it out. Export `applyAll(state, commands)` that applies them in order. Undo is then just replaying fewer commands.",
      solution: code`
        export type Todo = { id: number; title: string; done: boolean };
        export type TodoCommand =
          | { kind: 'add'; id: number; title: string }
          | { kind: 'toggle'; id: number }
          | { kind: 'remove'; id: number };

        export function applyCommand(state: Todo[], cmd: TodoCommand): Todo[] {
          switch (cmd.kind) {
            case 'add':
              return [...state, { id: cmd.id, title: cmd.title, done: false }];
            case 'toggle':
              return state.map((t) => (t.id === cmd.id ? { ...t, done: !t.done } : t));
            case 'remove':
              return state.filter((t) => t.id !== cmd.id);
          }
        }

        export function applyAll(state: Todo[], commands: TodoCommand[]): Todo[] {
          return commands.reduce(applyCommand, state);
        }
      `,
      tests: [
        ['replays commands', "const cmds = [{ kind: 'add', id: 1, title: 'a' }, { kind: 'add', id: 2, title: 'b' }, { kind: 'toggle', id: 1 }, { kind: 'remove', id: 2 }]; assert.deepStrictEqual(mod.applyAll([], cmds), [{ id: 1, title: 'a', done: true }]); assert.deepStrictEqual(mod.applyAll([], cmds.slice(0, 3)), [{ id: 1, title: 'a', done: true }, { id: 2, title: 'b', done: false }]);"],
        ['never mutates', "assert.equal(typeof mod.applyCommand, 'function', 'export applyCommand'); const start = [{ id: 1, title: 'a', done: false }]; const frozen = JSON.stringify(start); const next = mod.applyCommand(start, { kind: 'toggle', id: 1 }); assert.equal(JSON.stringify(start), frozen); assert.notStrictEqual(next, start); assert.equal(next[0].done, true);"],
        ["toggle twice, unknown ids and no commands", "const s = [{ id: 1, title: 'a', done: false }, { id: 2, title: 'b', done: false }]; assert.deepStrictEqual(mod.applyAll(s, [{ kind: 'toggle', id: 2 }, { kind: 'toggle', id: 2 }]), s); assert.deepStrictEqual(mod.applyAll(s, [{ kind: 'toggle', id: 9 }, { kind: 'remove', id: 9 }]), s); assert.deepStrictEqual(mod.applyAll(s, []), s); mod.applyCommand(s, { kind: 'toggle', id: 1 }); assert.equal(s[0].done, false, 'the original todo object is unchanged');"],
      ],
      nudge: "Each kind maps to one array operation: add is a spread, toggle is a map, remove is a filter.",
      hint: 'Switch on cmd.kind; applyAll is a reduce over the commands.',
      why: 'Data commands plus a pure reducer give undo for free: the state at any point is applyAll(initial, history.slice(0, k)). This is the event-sourcing view of the command pattern, and the discriminated union makes every command kind explicit and exhaustively handled.',
      skills: ['reducers', 'immutability'],
    }),
    cx({
      slug: 'history-challenge',
      title: 'Challenge: a bounded undo/redo history',
      difficulty: 3,
      fn: 'createHistory',
      sig: 'createHistory({ limit = Infinity } = {})',
      prompt: code`
        Export \`createHistory({ limit = Infinity } = {})\` that manages ANY commands \`{ execute(), undo() }\`. Return:
        - \`execute(cmd)\`: runs cmd.execute(). If it throws, rethrow and leave both stacks untouched. Otherwise push it on the undo stack and clear the redo stack. If the undo stack exceeds \`limit\`, drop the OLDEST entry.
        - \`undo()\` / \`redo()\`: return false when there is nothing to do; otherwise undo/re-execute the command, move it to the other stack, and return true. If the command throws during undo or redo, rethrow and leave it where it was.
        - \`canUndo()\`, \`canRedo()\`, and \`size()\` returning \`{ undo, redo }\` counts.
      `,
      solution: code`
        export function createHistory({ limit = Infinity } = {}) {
          const undoStack = [];
          const redoStack = [];
          return {
            execute(cmd) {
              cmd.execute();
              undoStack.push(cmd);
              if (undoStack.length > limit) undoStack.shift();
              redoStack.length = 0;
            },
            undo() {
              if (!undoStack.length) return false;
              const cmd = undoStack[undoStack.length - 1];
              cmd.undo();
              undoStack.pop();
              redoStack.push(cmd);
              return true;
            },
            redo() {
              if (!redoStack.length) return false;
              const cmd = redoStack[redoStack.length - 1];
              cmd.execute();
              redoStack.pop();
              undoStack.push(cmd);
              return true;
            },
            canUndo: () => undoStack.length > 0,
            canRedo: () => redoStack.length > 0,
            size: () => ({ undo: undoStack.length, redo: redoStack.length }),
          };
        }
      `,
      tests: [
        ['basic undo/redo over a counter', "const s = { n: 0 }; const add = (k) => ({ execute: () => { s.n += k; }, undo: () => { s.n -= k; } }); const h = mod.createHistory(); h.execute(add(1)); h.execute(add(10)); assert.equal(h.undo(), true); assert.equal(s.n, 1); assert.equal(h.redo(), true); assert.equal(s.n, 11); assert.equal(h.redo(), false); assert.deepStrictEqual(h.size(), { undo: 2, redo: 0 });"],
        ['limit drops the oldest', "const s = { n: 0 }; const add = (k) => ({ execute: () => { s.n += k; }, undo: () => { s.n -= k; } }); const h = mod.createHistory({ limit: 2 }); h.execute(add(1)); h.execute(add(10)); h.execute(add(100)); assert.deepStrictEqual(h.size(), { undo: 2, redo: 0 }); h.undo(); h.undo(); assert.equal(h.undo(), false); assert.equal(s.n, 1);"],
        ['new command clears redo', "const noop = () => ({ execute() {}, undo() {} }); const h = mod.createHistory(); h.execute(noop()); h.execute(noop()); h.undo(); assert.equal(h.canRedo(), true); h.execute(noop()); assert.equal(h.canRedo(), false); assert.deepStrictEqual(h.size(), { undo: 2, redo: 0 });"],
        ['failing execute leaves stacks untouched', "const noop = () => ({ execute() {}, undo() {} }); const h = mod.createHistory(); h.execute(noop()); h.execute(noop()); h.undo(); assert.throws(() => h.execute({ execute() { throw new Error('bad'); }, undo() {} }), { message: 'bad' }); assert.deepStrictEqual(h.size(), { undo: 1, redo: 1 });"],
        ['failing undo keeps the command on the undo stack', "let fail = true; const h = mod.createHistory(); h.execute({ execute() {}, undo() { if (fail) throw new Error('locked'); } }); assert.throws(() => h.undo(), { message: 'locked' }); assert.deepStrictEqual(h.size(), { undo: 1, redo: 0 }); fail = false; assert.equal(h.undo(), true); assert.equal(h.canUndo(), false);"],
        ['empty history', 'const h = mod.createHistory(); assert.equal(h.undo(), false); assert.equal(h.redo(), false); assert.equal(h.canUndo(), false);'],
      ],
      hints: [
        'Two arrays used as stacks. Run the command BEFORE touching either stack.',
        'For undo/redo, peek at the top, call the method, and only pop/push after it succeeds.',
        'Enforce the limit with shift() right after pushing onto the undo stack.',
      ],
      explanation:
        'The history is generic precisely because commands encapsulate both directions of every action: it never inspects what a command does. The robustness rules all follow one principle: mutate the stacks only after the side effect succeeds, so a throwing command leaves the history consistent with the actual state. The limit models real editors, which cap memory by forgetting the oldest steps.',
      skills: ['design-patterns', 'error-handling'],
    }),
    cx({
      slug: 'drawing-commands',
      title: 'Drawing app commands over immutable state',
      reviewOf: ref(M, 'command-chain', 'history-challenge'),
      fn: 'createCanvas',
      sig: 'createCanvas()',
      prompt: code`
        Export \`createCanvas()\` returning \`{ shapes(), add(shape), move(id, dx, dy), remove(id), undo(), redo() }\`. Shapes are \`{ id, x, y }\`.
        Keep the shape list IMMUTABLE: every change replaces the array (and any changed shape object) instead of mutating it; \`shapes()\` returns the current array.
        Each of add/move/remove is an undoable command; \`move\` and \`remove\` of an unknown id throw an Error \`'no shape ' + id\` and record nothing. Removing must restore the shape at its ORIGINAL index on undo. undo/redo return booleans; a new command clears redo.
      `,
      solution: code`
        export function createCanvas() {
          let list = [];
          const undoStack = [];
          const redoStack = [];
          const indexOf = (id) => {
            const i = list.findIndex((s) => s.id === id);
            if (i === -1) throw new Error('no shape ' + id);
            return i;
          };
          const run = (cmd) => { cmd.execute(); undoStack.push(cmd); redoStack.length = 0; };
          return {
            shapes: () => list,
            add(shape) {
              run({ execute: () => { list = [...list, { ...shape }]; }, undo: () => { list = list.filter((s) => s.id !== shape.id); } });
            },
            move(id, dx, dy) {
              indexOf(id);
              const shift = (k) => () => { list = list.map((s) => (s.id === id ? { ...s, x: s.x + dx * k, y: s.y + dy * k } : s)); };
              run({ execute: shift(1), undo: shift(-1) });
            },
            remove(id) {
              const index = indexOf(id);
              const removed = list[index];
              run({
                execute: () => { list = list.filter((s) => s.id !== id); },
                undo: () => { list = [...list.slice(0, index), removed, ...list.slice(index)]; },
              });
            },
            undo() {
              const cmd = undoStack.pop();
              if (!cmd) return false;
              cmd.undo();
              redoStack.push(cmd);
              return true;
            },
            redo() {
              const cmd = redoStack.pop();
              if (!cmd) return false;
              cmd.execute();
              undoStack.push(cmd);
              return true;
            },
          };
        }
      `,
      tests: [
        ['add, move, undo, redo', "const c = mod.createCanvas(); c.add({ id: 'a', x: 0, y: 0 }); c.move('a', 5, 2); assert.deepStrictEqual(c.shapes(), [{ id: 'a', x: 5, y: 2 }]); c.undo(); assert.deepStrictEqual(c.shapes(), [{ id: 'a', x: 0, y: 0 }]); c.redo(); assert.deepStrictEqual(c.shapes(), [{ id: 'a', x: 5, y: 2 }]);"],
        ['remove restores original index', "const c = mod.createCanvas(); for (const id of ['a', 'b', 'c']) c.add({ id, x: 0, y: 0 }); c.remove('b'); assert.deepStrictEqual(c.shapes().map((s) => s.id), ['a', 'c']); c.undo(); assert.deepStrictEqual(c.shapes().map((s) => s.id), ['a', 'b', 'c']);"],
        ['state is replaced, never mutated', "const c = mod.createCanvas(); c.add({ id: 'a', x: 1, y: 1 }); const before = c.shapes(); const shapeBefore = before[0]; c.move('a', 1, 0); assert.notStrictEqual(c.shapes(), before); assert.deepStrictEqual(shapeBefore, { id: 'a', x: 1, y: 1 }); assert.equal(before.length, 1);"],
        ['unknown id records nothing', "const c = mod.createCanvas(); c.add({ id: 'a', x: 0, y: 0 }); assert.throws(() => c.move('zz', 1, 1), { message: 'no shape zz' }); assert.throws(() => c.remove('zz'), { message: 'no shape zz' }); assert.equal(c.undo(), true); assert.deepStrictEqual(c.shapes(), []); assert.equal(c.undo(), false);"],
      ],
      hints: ['Validate the id before creating the command, so a failure records nothing.', 'For remove, capture both the shape and its index when the command is created.'],
      why: 'This revisits undo/redo in a UI-state setting: commands swap whole immutable arrays, which is the same discipline React state requires, and old snapshots stay valid because nothing is mutated. Capturing the index at removal time is what makes undo restore z-order exactly instead of appending the shape on top.',
      skills: ['design-patterns', 'immutability'],
    }),
  ]
);

// ---------- Lesson: state-machines ----------

const ORDER_TABLE_TEXT =
  "`pending` --pay--> `paid`, `pending` --cancel--> `cancelled`, `paid` --ship--> `shipped`, `paid` --refund--> `refunded`, `shipped` --deliver--> `delivered`";

const stateMachines = lesson(
  'state-machines',
  'State Machines: the Order Lifecycle',
  `
## Make illegal transitions impossible

An order is \`pending\`, then \`paid\`, then \`shipped\`, then \`delivered\`. Or it is cancelled, or refunded. When that lifecycle lives in scattered booleans (\`isPaid\`, \`isShipped\`, \`isCancelled\`), nothing stops an order from being shipped *and* cancelled. The **state pattern**, in its most practical JavaScript form a **finite state machine**, replaces the booleans with a single \`status\` and a table of allowed transitions.

\`\`\`js
const TRANSITIONS = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: {},
  cancelled: {},
  refunded: {},
};

function transition(status, event) {
  const next = TRANSITIONS[status]?.[event];
  if (!next) throw new Error('cannot ' + event + ' when ' + status);
  return next;
}

transition('pending', 'pay');   // 'paid'
transition('shipped', 'cancel'); // throws: cannot cancel when shipped
\`\`\`

Walk through it. The table is the whole business policy in one screen: each state lists the events it accepts and the state each event leads to. \`transition\` looks up the current state's row, then the event. A missing entry means the move is illegal, and it throws with a message that names both. Terminal states (\`delivered\`, \`cancelled\`, \`refunded\`) have empty rows, so they accept nothing.

Because the table is data, other questions become one-liners: "which buttons should the UI show?" is \`Object.keys(TRANSITIONS[status])\`. Real machines add **guards** (ship only if an address exists) and **side effects** (send an email on \`shipped\`), but the table stays the single source of truth.

### Common mistakes

- **Plain-object lookups without own-property checks.** \`TRANSITIONS.pending['constructor']\` is a function, not undefined. Use \`Object.hasOwn\` for untrusted event names.
- **Mutating the order in place** so a failed transition leaves it half-updated. Compute the next state first, then commit.
- **Encoding state in several booleans** that can contradict each other.
`,
  [
    quiz({
      slug: 'quiz-booleans-vs-status',
      prompt: 'An order record has `isPaid`, `isShipped` and `isCancelled` booleans. What is the main risk compared to a single `status` field driven by a transition table?',
      options: [
        'Impossible combinations (shipped AND cancelled) can be stored, and every rule must be re-checked everywhere',
        'Booleans use more memory than strings',
        'Booleans cannot be stored in SQL',
        'There is no risk; they are equivalent',
      ],
      answer: 0,
      hints: ['Count the possible combinations of three booleans, then count the valid ones.'],
      explanation:
        'Three booleans allow eight combinations, most of them meaningless. A single status with a transition table makes invalid states unrepresentable and puts every allowed move in one place.',
    }),
    quiz({
      slug: 'quiz-terminal-state',
      prompt: 'With the table ' + ORDER_TABLE_TEXT + ', which events can a `shipped` order accept?',
      options: ['Only `deliver`', '`deliver` and `refund`', '`cancel` and `deliver`', 'None, because it is terminal'],
      answer: 0,
      hints: ['Read the shipped row only.'],
      explanation:
        'The shipped row lists a single event, deliver. Refund is allowed only from paid in this table, and shipped is not terminal: delivered, cancelled and refunded are.',
    }),
    outputEx({
      slug: 'output-machine-replay',
      code: code`
        const T = { pending: { pay: 'paid', cancel: 'cancelled' }, paid: { ship: 'shipped' }, shipped: { deliver: 'delivered' } };
        let status = 'pending';
        for (const event of ['pay', 'cancel', 'ship', 'deliver']) {
          const next = T[status]?.[event];
          if (!next) { console.log('rejected ' + event + ' in ' + status); continue; }
          status = next;
        }
        console.log('final:', status);
      `,
      hints: ['After pay the order is paid; does paid accept cancel?'],
      explanation:
        'pay moves pending to paid; cancel is not in the paid row, so it is rejected and the status stays paid; ship and deliver then succeed. The machine simply refuses illegal events instead of corrupting state.',
    }),
    cx({
      slug: 'order-transition',
      title: 'Table-driven transitions',
      fn: 'transition',
      sig: 'transition(status, event)',
      prompt:
        'Export `transition(status, event)` for the order lifecycle ' + ORDER_TABLE_TEXT + '. Return the next status; for an illegal move throw an Error `\'cannot \' + event + \' when \' + status`. Use a transition table and own-property checks, so names like `constructor` are illegal events. Also export `availableEvents(status)` returning the allowed events sorted alphabetically (an empty array for terminal or unknown states).',
      solution: code`
        const TRANSITIONS = {
          pending: { pay: 'paid', cancel: 'cancelled' },
          paid: { ship: 'shipped', refund: 'refunded' },
          shipped: { deliver: 'delivered' },
          delivered: {},
          cancelled: {},
          refunded: {},
        };
        export function transition(status, event) {
          const row = Object.hasOwn(TRANSITIONS, status) ? TRANSITIONS[status] : null;
          if (!row || !Object.hasOwn(row, event)) throw new Error('cannot ' + event + ' when ' + status);
          return row[event];
        }
        export function availableEvents(status) {
          return Object.hasOwn(TRANSITIONS, status) ? Object.keys(TRANSITIONS[status]).sort() : [];
        }
      `,
      tests: [
        ['legal moves', "assert.equal(mod.transition('pending', 'pay'), 'paid'); assert.equal(mod.transition('paid', 'refund'), 'refunded'); assert.equal(mod.transition('shipped', 'deliver'), 'delivered');"],
        ['illegal moves', "assert.throws(() => mod.transition('shipped', 'cancel'), { message: 'cannot cancel when shipped' }); assert.throws(() => mod.transition('delivered', 'pay'), { message: 'cannot pay when delivered' }); assert.throws(() => mod.transition('pending', 'constructor'), { message: 'cannot constructor when pending' }); assert.throws(() => mod.transition('lost', 'pay'), { message: 'cannot pay when lost' });"],
        ['available events', "assert.equal(typeof mod.availableEvents, 'function', 'export availableEvents'); assert.deepStrictEqual(mod.availableEvents('pending'), ['cancel', 'pay']); assert.deepStrictEqual(mod.availableEvents('paid'), ['refund', 'ship']); assert.deepStrictEqual(mod.availableEvents('cancelled'), []); assert.deepStrictEqual(mod.availableEvents('nope'), []);"],
      ],
      nudge: "Write the lifecycle as a nested object: status, then event, then the next status.",
      hint: 'Check Object.hasOwn for the state row and for the event inside it.',
      why: 'One table answers both "is this move legal?" and "what can the user do next?", so the API and the UI can never disagree. The own-property checks matter because event names often come straight from request bodies, and inherited keys like `constructor` must not look like transitions.',
      skills: ['design-patterns'],
    }),
    cx({
      slug: 'replay-events',
      title: 'Replay an event log',
      fn: 'replay',
      sig: 'replay(events, initial = "pending")',
      prompt:
        "Export `replay(events, initial = 'pending')` that applies events with the lifecycle " + ORDER_TABLE_TEXT + ". Stop at the first illegal event. Return `{ status, applied, rejected }` where applied is how many events succeeded and rejected is the first illegal event (or null if all succeeded).",
      solution: code`
        const T = { pending: { pay: 'paid', cancel: 'cancelled' }, paid: { ship: 'shipped', refund: 'refunded' }, shipped: { deliver: 'delivered' } };
        export function replay(events, initial = 'pending') {
          let status = initial;
          let applied = 0;
          for (const event of events) {
            const row = Object.hasOwn(T, status) ? T[status] : {};
            if (!Object.hasOwn(row, event)) return { status, applied, rejected: event };
            status = row[event];
            applied += 1;
          }
          return { status, applied, rejected: null };
        }
      `,
      tests: [
        ['full happy path', "assert.deepStrictEqual(mod.replay(['pay', 'ship', 'deliver']), { status: 'delivered', applied: 3, rejected: null });"],
        ['stops at the first illegal event', "assert.deepStrictEqual(mod.replay(['pay', 'cancel', 'ship']), { status: 'paid', applied: 1, rejected: 'cancel' });"],
        ['custom initial and empty log', "assert.deepStrictEqual(mod.replay(['refund'], 'paid'), { status: 'refunded', applied: 1, rejected: null }); assert.deepStrictEqual(mod.replay([]), { status: 'pending', applied: 0, rejected: null }); assert.deepStrictEqual(mod.replay(['pay'], 'cancelled'), { status: 'cancelled', applied: 0, rejected: 'pay' });"],
      ],
      nudge: "Reuse the same transition table; replay is a loop that walks it one event at a time.",
      hint: 'Loop with a running status; return early on the first missing transition.',
      why: 'Replaying an event log through the machine is how event-sourced systems rebuild state and how you audit a suspicious record. Returning where and why replay stopped turns a corrupted history into a diagnosable one.',
    }),
    cx({
      slug: 'order-with-history',
      title: 'Order object with timestamped history',
      fn: 'createOrder',
      sig: 'createOrder(id, clock)',
      prompt:
        "Export `createOrder(id, clock)` returning `{ status(), dispatch(event), history() }` using the lifecycle " + ORDER_TABLE_TEXT + ". It starts `pending`. `dispatch` applies a legal event and records `{ from, to, event, at: clock() }`; an illegal event throws `'cannot ' + event + ' when ' + status` and records nothing. `history()` returns a copy.",
      solution: code`
        const T = { pending: { pay: 'paid', cancel: 'cancelled' }, paid: { ship: 'shipped', refund: 'refunded' }, shipped: { deliver: 'delivered' } };
        export function createOrder(id, clock) {
          let status = 'pending';
          const log = [];
          return {
            id,
            status: () => status,
            dispatch(event) {
              const row = Object.hasOwn(T, status) ? T[status] : {};
              if (!Object.hasOwn(row, event)) throw new Error('cannot ' + event + ' when ' + status);
              const to = row[event];
              log.push({ from: status, to, event, at: clock() });
              status = to;
            },
            history: () => log.map((e) => ({ ...e })),
          };
        }
      `,
      tests: [
        ['records transitions with clock times', "let t = 0; const o = mod.createOrder('o1', () => (t += 10)); o.dispatch('pay'); o.dispatch('ship'); assert.equal(o.status(), 'shipped'); assert.deepStrictEqual(o.history(), [{ from: 'pending', to: 'paid', event: 'pay', at: 10 }, { from: 'paid', to: 'shipped', event: 'ship', at: 20 }]);"],
        ['illegal events record nothing', "const o = mod.createOrder('o1', () => 1); o.dispatch('cancel'); assert.throws(() => o.dispatch('pay'), { message: 'cannot pay when cancelled' }); assert.equal(o.history().length, 1); assert.equal(o.status(), 'cancelled');"],
        ['history is a copy', "const o = mod.createOrder('o1', () => 1); o.dispatch('pay'); o.history()[0].to = 'hacked'; o.history().push({}); assert.equal(o.history().length, 1); assert.equal(o.history()[0].to, 'paid');"],
      ],
      nudge: "Look up the next status before changing anything, so an illegal event leaves both status and history untouched.",
      hint: 'Validate first, then push to the log and update the status together.',
      why: 'An audit trail is a natural by-product of a state machine: every change goes through dispatch, so every change can be logged with who/what/when. Validating before writing anything keeps the status and the log consistent.',
    }),
    cx({
      slug: 'guarded-transition',
      title: 'Transitions with guards',
      fn: 'applyEvent',
      sig: 'applyEvent(order, event)',
      prompt: code`
        Orders are objects \`{ status, total, paidCents, address }\`. Export \`applyEvent(order, event)\` where event is \`{ type, ... }\`. Return a NEW order (never mutate):
        - \`pay\` (from pending): requires \`event.amountCents === order.total\`, else throw \`'amount mismatch'\`; sets status 'paid' and paidCents
        - \`ship\` (from paid): requires a non-empty \`order.address\`, else throw \`'missing address'\`; sets status 'shipped'
        - \`cancel\` (from pending): sets status 'cancelled'
        - \`refund\` (from paid): sets status 'refunded' and paidCents 0
        Any other combination throws \`'cannot ' + event.type + ' when ' + order.status\` (checked BEFORE guards).
      `,
      solution: code`
        const RULES = {
          pending: {
            pay: (o, e) => {
              if (e.amountCents !== o.total) throw new Error('amount mismatch');
              return { ...o, status: 'paid', paidCents: e.amountCents };
            },
            cancel: (o) => ({ ...o, status: 'cancelled' }),
          },
          paid: {
            ship: (o) => {
              if (!o.address) throw new Error('missing address');
              return { ...o, status: 'shipped' };
            },
            refund: (o) => ({ ...o, status: 'refunded', paidCents: 0 }),
          },
        };
        export function applyEvent(order, event) {
          const row = Object.hasOwn(RULES, order.status) ? RULES[order.status] : {};
          if (!Object.hasOwn(row, event.type)) throw new Error('cannot ' + event.type + ' when ' + order.status);
          return row[event.type](order, event);
        }
      `,
      tests: [
        ['pay then ship', "const o = { status: 'pending', total: 500, paidCents: 0, address: '1 Main St' }; const paid = mod.applyEvent(o, { type: 'pay', amountCents: 500 }); assert.deepStrictEqual(paid, { status: 'paid', total: 500, paidCents: 500, address: '1 Main St' }); assert.equal(mod.applyEvent(paid, { type: 'ship' }).status, 'shipped'); assert.equal(o.status, 'pending');"],
        ['guards', "assert.throws(() => mod.applyEvent({ status: 'pending', total: 500, paidCents: 0, address: 'x' }, { type: 'pay', amountCents: 499 }), { message: 'amount mismatch' }); assert.throws(() => mod.applyEvent({ status: 'paid', total: 5, paidCents: 5, address: '' }, { type: 'ship' }), { message: 'missing address' });"],
        ['illegal event is reported before guards', "assert.throws(() => mod.applyEvent({ status: 'shipped', total: 5, paidCents: 5, address: '' }, { type: 'pay', amountCents: 1 }), { message: 'cannot pay when shipped' });"],
        ['refund and cancel', "assert.deepStrictEqual(mod.applyEvent({ status: 'paid', total: 5, paidCents: 5, address: 'a' }, { type: 'refund' }), { status: 'refunded', total: 5, paidCents: 0, address: 'a' }); assert.equal(mod.applyEvent({ status: 'pending', total: 5, paidCents: 0, address: '' }, { type: 'cancel' }).status, 'cancelled');"],
      ],
      nudge: "Check that the event is legal for the current status before running any guard.",
      hint: 'Make the table values functions `(order, event) => newOrder` that can throw for guard failures.',
      why: 'Putting guard logic inside the table entries keeps each transition self-contained: legality is checked by the table shape, business preconditions by the entry. Returning new objects means a failed guard can never leave a half-updated order behind.',
      skills: ['immutability', 'reducers'],
    }),
    cx({
      slug: 'order-state-ts',
      title: 'Discriminated order states (TS)',
      language: 'ts',
      fn: 'describeOrder',
      sig: 'describeOrder(o: OrderState): string',
      starter:
        "export type OrderState =\n  | { status: 'pending'; createdAt: number }\n  | { status: 'paid'; paidAt: number; amountCents: number }\n  | { status: 'shipped'; trackingId: string }\n  | { status: 'cancelled'; reason: string };\n\nexport function describeOrder(o: OrderState): string {\n  // your code here\n}\n",
      prompt:
        "Model per-state data with a discriminated union: pending has `createdAt`, paid has `paidAt` and `amountCents`, shipped has `trackingId`, cancelled has `reason`. Export `describeOrder(o)` returning `'Awaiting payment'`, `'Paid $' + (amountCents / 100).toFixed(2)`, `'Shipped (' + trackingId + ')'`, or `'Cancelled: ' + reason`. Unknown statuses throw an Error `'unknown status'`.",
      solution: code`
        export type OrderState =
          | { status: 'pending'; createdAt: number }
          | { status: 'paid'; paidAt: number; amountCents: number }
          | { status: 'shipped'; trackingId: string }
          | { status: 'cancelled'; reason: string };

        export function describeOrder(o: OrderState): string {
          switch (o.status) {
            case 'pending': return 'Awaiting payment';
            case 'paid': return 'Paid $' + (o.amountCents / 100).toFixed(2);
            case 'shipped': return 'Shipped (' + o.trackingId + ')';
            case 'cancelled': return 'Cancelled: ' + o.reason;
            default: {
              const never: never = o;
              throw new Error('unknown status');
            }
          }
        }
      `,
      tests: [
        ['each state', "assert.equal(mod.describeOrder({ status: 'pending', createdAt: 1 }), 'Awaiting payment'); assert.equal(mod.describeOrder({ status: 'paid', paidAt: 2, amountCents: 1999 }), 'Paid $19.99'); assert.equal(mod.describeOrder({ status: 'shipped', trackingId: 'TRK9' }), 'Shipped (TRK9)'); assert.equal(mod.describeOrder({ status: 'cancelled', reason: 'out of stock' }), 'Cancelled: out of stock');"],
        ['unknown status', "assert.throws(() => mod.describeOrder({ status: 'lost' }), { message: 'unknown status' });"],
        ["money formatting and empty reasons", "assert.equal(mod.describeOrder({ status: 'paid', paidAt: 1, amountCents: 5 }), 'Paid $0.05'); assert.equal(mod.describeOrder({ status: 'paid', paidAt: 1, amountCents: 120000 }), 'Paid $1200.00'); assert.equal(mod.describeOrder({ status: 'cancelled', reason: '' }), 'Cancelled: ');"],
      ],
      nudge: "Each status is one switch case, and its message only uses that state's own fields.",
      hint: 'Switch on `o.status`; TypeScript narrows each case so only that state\'s fields are available.',
      why: 'The union makes each state carry exactly its own data: a shipped order has a tracking id, and a pending one cannot. The `never` assignment in the default branch makes the compiler flag any new state you forget to handle, while the runtime throw guards against bad data.',
      skills: ['discriminated-unions'],
    }),
    cx({
      slug: 'order-machine-challenge',
      title: 'Challenge: an order machine with guards, hooks and snapshots',
      difficulty: 3,
      fn: 'createOrderMachine',
      sig: 'createOrderMachine({ total, clock, onTransition })',
      prompt: code`
        Export \`createOrderMachine({ total, clock, onTransition })\` returning \`{ dispatch(event, payload = {}), snapshot(), can(event) }\`. Lifecycle: ${ORDER_TABLE_TEXT}.
        - Initial snapshot: \`{ status: 'pending', paidCents: 0, trackingId: null, history: [] }\`.
        - Guards: \`pay\` requires \`payload.amountCents === total\` (else throw \`'amount mismatch'\`); \`ship\` requires a non-empty \`payload.trackingId\` (else throw \`'tracking id required'\`).
        - Effects: pay sets paidCents; ship sets trackingId; refund sets paidCents to 0.
        - Illegal events throw \`'cannot ' + event + ' when ' + status\`, checked before guards.
        - Each successful transition appends \`{ from, to, at: clock() }\` to history, THEN calls \`onTransition({ from, to, event })\` (if provided). If onTransition throws, the transition still stands (it is already committed) and dispatch does not throw.
        - A failed dispatch changes nothing.
        - \`snapshot()\` returns a deep copy, so callers cannot mutate internal state. \`can(event)\` reports whether the event is legal right now (ignoring guards).
        - dispatch returns the new snapshot.
      `,
      solution: code`
        const T = { pending: { pay: 'paid', cancel: 'cancelled' }, paid: { ship: 'shipped', refund: 'refunded' }, shipped: { deliver: 'delivered' } };
        export function createOrderMachine({ total, clock, onTransition }) {
          let state = { status: 'pending', paidCents: 0, trackingId: null, history: [] };
          const copy = (s) => ({ ...s, history: s.history.map((h) => ({ ...h })) });
          const can = (event) => Object.hasOwn(T, state.status) && Object.hasOwn(T[state.status], event);
          const EFFECTS = {
            pay: (s, p) => {
              if (p.amountCents !== total) throw new Error('amount mismatch');
              return { ...s, paidCents: p.amountCents };
            },
            ship: (s, p) => {
              if (!p.trackingId) throw new Error('tracking id required');
              return { ...s, trackingId: p.trackingId };
            },
            refund: (s) => ({ ...s, paidCents: 0 }),
          };
          return {
            can,
            snapshot: () => copy(state),
            dispatch(event, payload = {}) {
              if (!can(event)) throw new Error('cannot ' + event + ' when ' + state.status);
              const from = state.status;
              const to = T[from][event];
              const effect = Object.hasOwn(EFFECTS, event) ? EFFECTS[event] : (s) => s;
              const next = effect(state, payload);
              state = { ...next, status: to, history: [...state.history, { from, to, at: clock() }] };
              if (onTransition) {
                try { onTransition({ from, to, event }); } catch { /* hook failures do not undo a committed transition */ }
              }
              return copy(state);
            },
          };
        }
      `,
      tests: [
        ['full lifecycle with history and hook', "let t = 100; const seen = []; const m = mod.createOrderMachine({ total: 2500, clock: () => t++, onTransition: (e) => seen.push(e.event + ':' + e.from + '>' + e.to) }); m.dispatch('pay', { amountCents: 2500 }); m.dispatch('ship', { trackingId: 'TRK1' }); const snap = m.dispatch('deliver'); assert.deepStrictEqual(snap, { status: 'delivered', paidCents: 2500, trackingId: 'TRK1', history: [{ from: 'pending', to: 'paid', at: 100 }, { from: 'paid', to: 'shipped', at: 101 }, { from: 'shipped', to: 'delivered', at: 102 }] }); assert.deepStrictEqual(seen, ['pay:pending>paid', 'ship:paid>shipped', 'deliver:shipped>delivered']);"],
        ['guards reject and change nothing', "const m = mod.createOrderMachine({ total: 100, clock: () => 1 }); assert.throws(() => m.dispatch('pay', { amountCents: 99 }), { message: 'amount mismatch' }); assert.deepStrictEqual(m.snapshot(), { status: 'pending', paidCents: 0, trackingId: null, history: [] }); m.dispatch('pay', { amountCents: 100 }); assert.throws(() => m.dispatch('ship', {}), { message: 'tracking id required' }); assert.equal(m.snapshot().status, 'paid'); assert.equal(m.snapshot().history.length, 1);"],
        ['illegal events checked before guards', "const m = mod.createOrderMachine({ total: 100, clock: () => 1 }); assert.throws(() => m.dispatch('ship', {}), { message: 'cannot ship when pending' }); m.dispatch('cancel'); assert.throws(() => m.dispatch('pay', { amountCents: 100 }), { message: 'cannot pay when cancelled' }); assert.equal(m.can('pay'), false);"],
        ['refund resets paidCents; can() reflects the table', "const m = mod.createOrderMachine({ total: 50, clock: () => 0 }); assert.equal(m.can('pay'), true); assert.equal(m.can('ship'), false); assert.equal(m.can('constructor'), false); m.dispatch('pay', { amountCents: 50 }); const s = m.dispatch('refund'); assert.equal(s.status, 'refunded'); assert.equal(s.paidCents, 0);"],
        ['a throwing hook does not undo the transition', "const m = mod.createOrderMachine({ total: 1, clock: () => 0, onTransition: () => { throw new Error('email down'); } }); const s = m.dispatch('pay', { amountCents: 1 }); assert.equal(s.status, 'paid'); assert.equal(m.snapshot().status, 'paid');"],
        ['snapshots are deep copies', "const m = mod.createOrderMachine({ total: 1, clock: () => 7 }); const s = m.dispatch('pay', { amountCents: 1 }); s.status = 'hacked'; s.history[0].to = 'hacked'; s.history.push({}); const fresh = m.snapshot(); assert.equal(fresh.status, 'paid'); assert.deepStrictEqual(fresh.history, [{ from: 'pending', to: 'paid', at: 7 }]);"],
      ],
      hints: [
        'Order of operations: legality check, guard/effect computing the next state, commit, then hook.',
        'Compute the whole next state object before assigning it, so a guard throw leaves `state` untouched.',
        'Copy the history entries in snapshot(), not just the outer object.',
      ],
      explanation:
        'The structure mirrors production order services: the table decides legality, per-event effects enforce preconditions and compute data changes, and only after a complete new state exists is it committed. Hooks run after commit because notifications (emails, webhooks) must never be able to undo a payment that already happened; they report failures through other channels. Deep-copied snapshots keep the machine the only writer of its own state.',
      skills: ['design-patterns', 'immutability'],
    }),
    cx({
      slug: 'ticket-machine',
      title: 'A generic machine interpreter for support tickets',
      reviewOf: ref(M, 'state-machines', 'order-machine-challenge'),
      fn: 'createMachine',
      sig: 'createMachine(config)',
      prompt: code`
        Instead of hard-coding one lifecycle, interpret a config. Export \`createMachine(config)\` where config is
        \`{ initial, states: { [name]: { on: { [EVENT]: target }, final?: true } } }\`.
        Return \`{ state(), send(event), done(), visited() }\`:
        - \`send\` moves to the target state, or returns false (changing nothing) if the event is not accepted; it returns true on success. Final states accept nothing.
        - \`done()\` is true when the current state has \`final: true\`.
        - \`visited()\` is the list of states entered so far, starting with initial.
        Also throw an Error \`'invalid config: ' + target\` at creation time if any transition targets a state that is not defined.
        Example ticket config: open --START--> in_progress --RESOLVE--> resolved --CLOSE--> closed (final), resolved --REOPEN--> open.
      `,
      solution: code`
        export function createMachine(config) {
          for (const def of Object.values(config.states)) {
            for (const target of Object.values(def.on ?? {})) {
              if (!Object.hasOwn(config.states, target)) throw new Error('invalid config: ' + target);
            }
          }
          let current = config.initial;
          const visited = [current];
          const def = () => config.states[current];
          return {
            state: () => current,
            done: () => def().final === true,
            visited: () => [...visited],
            send(event) {
              const d = def();
              if (d.final) return false;
              const on = d.on ?? {};
              if (!Object.hasOwn(on, event)) return false;
              current = on[event];
              visited.push(current);
              return true;
            },
          };
        }
      `,
      tests: [
        ['ticket lifecycle with reopen', "const cfg = { initial: 'open', states: { open: { on: { START: 'in_progress' } }, in_progress: { on: { RESOLVE: 'resolved' } }, resolved: { on: { CLOSE: 'closed', REOPEN: 'open' } }, closed: { final: true } } }; const m = mod.createMachine(cfg); assert.equal(m.send('START'), true); m.send('RESOLVE'); m.send('REOPEN'); m.send('START'); m.send('RESOLVE'); m.send('CLOSE'); assert.equal(m.state(), 'closed'); assert.equal(m.done(), true); assert.deepStrictEqual(m.visited(), ['open', 'in_progress', 'resolved', 'open', 'in_progress', 'resolved', 'closed']);"],
        ['rejected events change nothing', "const m = mod.createMachine({ initial: 'a', states: { a: { on: { GO: 'b' } }, b: { final: true, on: { BACK: 'a' } } } }); assert.equal(m.send('NOPE'), false); assert.equal(m.send('toString'), false); assert.equal(m.state(), 'a'); m.send('GO'); assert.equal(m.send('BACK'), false); assert.equal(m.state(), 'b'); assert.deepStrictEqual(m.visited(), ['a', 'b']);"],
        ['invalid config detected up front', "assert.throws(() => mod.createMachine({ initial: 'a', states: { a: { on: { GO: 'ghost' } } } }), { message: 'invalid config: ghost' });"],
        ['visited() is a copy', "const m = mod.createMachine({ initial: 'a', states: { a: {} } }); m.visited().push('x'); assert.deepStrictEqual(m.visited(), ['a']); assert.equal(m.done(), false);"],
      ],
      hints: ['Validate every target against Object.hasOwn(config.states, target) before returning the machine.', 'send: reject when the current state is final or its `on` map lacks the event.'],
      why: 'The order machine hard-coded one table; this one interprets any table, which is the idea behind libraries like XState. Validating the config at creation turns a typo in a state name into an immediate, descriptive failure instead of a ticket stuck in a nonexistent state months later.',
      skills: ['design-patterns'],
    }),
  ]
);

export default module_(M, 'Behavioral Patterns', [strategyObserver, commandChain, stateMachines]);
