// Written checkpoint for the end of the course: a PR review of a component refactor.
import { writtenEx, codeEx, code } from '../_lib.mjs';

const DIFF = `
\`\`\`diff
--- a/src/OrderList.jsx
+++ b/src/OrderList.jsx
@@ -1,36 +1,44 @@
-export function OrderList({ userId, client }) {
-  const [orders, setOrders] = useState([]);
-  const [query, setQuery] = useState('');
-
-  useEffect(() => {
-    let ignore = false;
-    client.fetchOrders(userId).then((data) => {
-      if (!ignore) setOrders(data);
-    });
-    return () => { ignore = true; };
-  }, [userId, client]);
-
-  useEffect(() => {
-    const unsubscribe = client.onOrderShipped(userId, (id) => {
-      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: 'shipped' } : o)));
-    });
-    return unsubscribe;
-  }, [userId, client]);
-
-  const visible = orders.filter((o) => o.title.toLowerCase().includes(query.toLowerCase()));
+export function OrderList({ userId, client }) {
+  const [orders, setOrders] = useState([]);
+  const [query, setQuery] = useState('');
+  const [visible, setVisible] = useState([]);
+  const [shippedCount, setShippedCount] = useState(0);
+
+  // load once
+  useEffect(() => {
+    client.fetchOrders(userId).then(setOrders);
+  }, []);
+
+  // live updates
+  useEffect(() => {
+    client.onOrderShipped(userId, (id) => {
+      const order = orders.find((o) => o.id === id);
+      order.status = 'shipped';
+      setOrders(orders);
+      setShippedCount(shippedCount + 1);
+    });
+  }, [userId]);
+
+  // keep the filtered list in sync
+  useEffect(() => {
+    setVisible(orders.filter((o) => o.title.toLowerCase().includes(query.toLowerCase())));
+  }, [query]);

   return (
     <section>
       <input value={query} onChange={(e) => setQuery(e.target.value)} />
+      <p>{shippedCount} shipped</p>
       <ul>
         {visible.map((o) => <li key={o.id}>{o.title}: {o.status}</li>)}
       </ul>
     </section>
   );
 }
\`\`\`
`;

export default writtenEx({
  slug: 'review-component-refactor',
  title: 'Checkpoint: review a component refactor',
  format: 'pr-review',
  skills: ['immutability', 'async-control-flow'],
  prompt: `
A teammate opened a PR titled **"OrderList: simplify effects, add shipped counter"**. The description says: *"Loads orders once, listens for shipped events, and keeps a filtered list in state so the render is cheaper. Adds a count of orders shipped while the page is open."*

The component receives \`userId\` (it changes when an admin switches between customers on the same page) and \`client\`, an API object where \`fetchOrders(userId)\` returns a Promise and \`onOrderShipped(userId, cb)\` subscribes and **returns an unsubscribe function**.

${DIFF}

Write a review as you would post it on the PR:

1. **Findings.** List each defect. For each one, name the exact line(s), the user-visible symptom, and the React rule it breaks.
2. **Correction.** Describe (or sketch in code) the fixed component.
3. **Regression tests.** Name the scenarios you would check, using this course's pure-function style where possible (reducers, derived selectors, an effect manager with fake subscriptions).

This is self-assessed: compare your review with the rubric and the model answer afterwards. Nothing here runs the component.
`,
  starter: 'Findings:\n\n- \n\nCorrection:\n\n\nRegression tests:\n\n- \n',
  solution: `
Findings:

1. State mutation in the shipped handler. \`order.status = 'shipped'\` changes an object that is already in state, and \`setOrders(orders)\` passes the SAME array reference back. React compares with Object.is, sees no change and may skip the re-render, so the status never appears. If \`find\` returns undefined (an event for an order not loaded yet) it also throws. Fix: \`setOrders(prev => prev.map(o => o.id === id ? { ...o, status: 'shipped' } : o))\`.

2. Stale closures in the subscription. The callback captures the \`orders\` and \`shippedCount\` from the render where the effect ran. With \`[userId]\` deps, \`orders\` is the initial \`[]\` forever (find returns undefined), and \`setShippedCount(shippedCount + 1)\` always writes 1. Use functional updates (\`setShippedCount(c => c + 1)\`) so the effect does not need to read state at all.

3. Missing subscription cleanup. The old version returned \`unsubscribe\`; the new one drops it. Every change of \`userId\` (and StrictMode's dev double-run) adds another listener that is never removed: events for the previous customer keep updating this list, and the counter double counts. Return the unsubscribe function from the effect.

4. The fetch effect has dishonest deps and lost its race guard. \`[]\` means switching \`userId\` never refetches, so the admin sees the previous customer's orders. Restoring \`[userId, client]\` alone is not enough: without the \`ignore\` flag, a slow response for the old user can land after the new one and overwrite it. Restore the cleanup flag (or an AbortController).

5. Derived state stored in state. \`visible\` can be computed from \`orders\` and \`query\`. Keeping it in state plus a sync effect renders one frame of stale data on every change, and because the effect only lists \`[query]\`, it never re-runs when orders load or change: the list stays empty until the user types. Delete \`visible\` state and compute it during render (useMemo only if profiling shows it matters). The "cheaper render" claim is backwards: the effect causes an extra render.

6. Minor: \`shippedCount\` should reset when \`userId\` changes (or be keyed by user), otherwise one customer's count carries over to the next.

Correction:

const [orders, setOrders] = useState([]);
const [query, setQuery] = useState('');
const [shippedCount, setShippedCount] = useState(0);
useEffect(() => {
  let ignore = false;
  setShippedCount(0);
  client.fetchOrders(userId).then((data) => { if (!ignore) setOrders(data); });
  return () => { ignore = true; };
}, [userId, client]);
useEffect(() => {
  return client.onOrderShipped(userId, (id) => {
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: 'shipped' } : o)));
    setShippedCount((c) => c + 1);
  });
}, [userId, client]);
const visible = orders.filter((o) => o.title.toLowerCase().includes(query.toLowerCase()));

Regression tests:
- Pure updater \`markShipped(orders, id)\`: returns a new array, a new object for the matching order, the same references for the others, and does not mutate the input; an unknown id returns the orders unchanged.
- Derived selector \`visibleOrders(orders, query)\`: loaded orders appear with an empty query, and filtering reacts to both inputs.
- Effect manager with a fake client: switching userId 1 -> 2 calls unsubscribe for user 1 exactly once before subscribing to user 2; unmount unsubscribes; an event for user 1 after the switch changes nothing.
- Race: resolve user 2's fetch before user 1's; the final orders belong to user 2.
- Counter: two shipped events give 2, not 1.
`.trim(),
  rubric: [
    { id: 'mutation', label: 'Identifies the in-place `order.status` mutation plus `setOrders(orders)` (same reference, so the update is skipped) and fixes it with a functional, non-mutating map.' },
    { id: 'stale-closure', label: 'Explains that the subscription callback reads stale `orders`/`shippedCount` from an old render, and fixes it with functional updates instead of adding state to the deps.' },
    { id: 'cleanup', label: 'Notes the dropped unsubscribe: listeners pile up on every userId change (and StrictMode), so events leak across customers. Fix: return the unsubscribe function.' },
    { id: 'fetch-deps-race', label: 'Flags the `[]` deps on the fetch (no refetch when userId changes) and the removed ignore flag that guarded against out-of-order responses.' },
    { id: 'derived-state', label: 'Calls out `visible` as derived state: the sync effect with `[query]` misses order changes and adds an extra render. Fix: compute it during render.' },
    { id: 'tests', label: 'Proposes concrete regression checks: user switch and unmount cleanup, an out-of-order fetch, a pure updater with a mutation check, and counter increments.' },
  ],
  hints: [
    'Read each effect and ask: which render\'s variables does this callback see, and what happens on the NEXT userId?',
    'Compare the removed lines with the added ones: what did the old effects return that the new ones do not?',
    'For every piece of state, ask whether it could be computed from other state during render.',
  ],
  explanation:
    'This refactor packs the course\'s main failure modes into one diff: mutation hidden behind a setter call, stale closures caused by dependency arrays that leave things out, subscriptions with no teardown, a fetch with no race guard, and derived data copied into state and synced by an effect. A strong review ties each one to a symptom a user would see, because that is what convinces the author. It also proposes fixes that remove the need for the problematic dependencies (functional updates, derivation during render) rather than piling more values into the arrays.',
});

// Designated alternate for the written checkpoint: the same defect family (mutation hidden
// behind a setter, a dropped unsubscribe, state shared outside the component) in a
// different component, fixed in code and verified by tests.
export const fixPresenceEffect = codeEx({
  slug: 'fix-presence-effect',
  title: 'Debug: the presence effect that leaks',
  format: 'debugging',
  skills: ['immutability', 'event-driven'],
  prompt: code`
    A chat header shows who is online. The component calls
    \`useEffect(() => presenceEffect(roomId, client, setOnline), [roomId, client])\`,
    so \`presenceEffect\` is the **effect body**: whatever it returns is used as the cleanup.

    \`client.subscribe(roomId, callback)\` registers a listener and **returns an unsubscribe function**.
    The callback receives events \`{ type: 'join', userId }\` or \`{ type: 'leave', userId }\`.

    Bug reports:
    - "The online list does not update until something else re-renders."
    - "After switching rooms, people from the old room still show up."
    - "Two chat windows open at once show each other's users."

    Fix \`presenceEffect\` so that:
    1. It returns the unsubscribe function, so React can clean up.
    2. Every update uses a **functional update** \`setOnline(prev => next)\` that never mutates \`prev\`.
    3. A join for a user who is already online changes nothing (return \`prev\` itself); a leave removes that user.
    4. No state lives outside the call (each component instance keeps its own list).
  `,
  difficulty: 2,
  starter: code`
    let online = [];

    export function presenceEffect(roomId, client, setOnline) {
      client.subscribe(roomId, (event) => {
        if (event.type === 'join') {
          online.push(event.userId);
          setOnline(online);
        }
        if (event.type === 'leave') {
          online.splice(online.indexOf(event.userId), 1);
          setOnline(online);
        }
      });
    }
  `,
  solution: code`
    export function presenceEffect(roomId, client, setOnline) {
      return client.subscribe(roomId, (event) => {
        if (event.type === 'join') {
          setOnline((prev) => (prev.includes(event.userId) ? prev : [...prev, event.userId]));
        } else if (event.type === 'leave') {
          setOnline((prev) => prev.filter((id) => id !== event.userId));
        }
      });
    }
  `,
  tests: [
    {
      name: 'returns the unsubscribe function as cleanup',
      code: code`
        assert.equal(typeof mod.presenceEffect, 'function', 'export a function named presenceEffect');
        const subs = [];
        const client = { subscribe(room, cb) { const s = { room, cb, active: true }; subs.push(s); return () => { s.active = false; }; } };
        const cleanup = mod.presenceEffect('lobby', client, () => {});
        assert.equal(subs.length, 1, 'subscribe exactly once');
        assert.equal(subs[0].room, 'lobby');
        assert.equal(typeof cleanup, 'function', 'the effect must return a cleanup function');
        cleanup();
        assert.equal(subs[0].active, false, 'calling the cleanup must unsubscribe');
      `,
    },
    {
      name: 'functional, non-mutating updates',
      code: code`
        const subs = [];
        const client = { subscribe(room, cb) { subs.push(cb); return () => {}; } };
        let state = ['ada'];
        const setOnline = (u) => {
          assert.equal(typeof u, 'function', 'use a functional update: setOnline(prev => next)');
          const prev = state;
          const before = [...prev];
          state = u(prev);
          assert.deepStrictEqual(prev, before, 'prev was MUTATED');
        };
        mod.presenceEffect('lobby', client, setOnline);
        const emit = subs[0];
        emit({ type: 'join', userId: 'grace' });
        assert.deepStrictEqual(state, ['ada', 'grace']);
        const afterJoin = state;
        emit({ type: 'join', userId: 'grace' });
        assert.strictEqual(state, afterJoin, 'a duplicate join must return prev itself');
        emit({ type: 'leave', userId: 'ada' });
        assert.deepStrictEqual(state, ['grace']);
        emit({ type: 'leave', userId: 'nobody' });
        assert.deepStrictEqual(state, ['grace']);
      `,
    },
    {
      name: 'two component instances do not share state',
      code: code`
        const subs = [];
        const client = { subscribe(room, cb) { subs.push(cb); return () => {}; } };
        const states = [[], []];
        const setter = (i) => (u) => { states[i] = typeof u === 'function' ? u(states[i]) : u; };
        mod.presenceEffect('room-a', client, setter(0));
        mod.presenceEffect('room-b', client, setter(1));
        subs[0]({ type: 'join', userId: 'ada' });
        subs[1]({ type: 'join', userId: 'linus' });
        assert.deepStrictEqual(states[0], ['ada'], 'room-a must only see its own users');
        assert.deepStrictEqual(states[1], ['linus'], 'room-b must only see its own users');
      `,
    },
  ],
  hints: [
    'The effect body must RETURN something for React to clean up. What does subscribe give you?',
    'Delete the module-level array. Read the current list from `prev` inside a functional update instead.',
    'join: `prev.includes(id) ? prev : [...prev, id]`; leave: `prev.filter(...)`.',
  ],
  explanation:
    'All three bug reports come from one root cause: the list lived outside React. Mutating a shared module array and passing the same reference to the setter means React sees no change (no re-render), and every instance writes into the same array (windows leak into each other). Dropping the unsubscribe means old rooms keep calling the setter after a switch. Functional updates read the per-instance state React already holds, return new arrays only when something changes, and returning `subscribe`\'s result gives React the teardown it needs.',
});
