import { lesson, module_, codeEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { P, t, starter, drills } from './_sd.mjs';

const M = P('scaling-reads');

// ---------- Lesson: load-balancing ----------

const loadBalancing = lesson(
  'load-balancing',
  'Load Balancers and Stateless Services',
  `
## One address, many servers

When one server cannot keep up with read traffic, the first move is **horizontal scaling**: run several identical copies of the service and put a **load balancer** in front of them. Clients talk to one address. The balancer picks a backend for each request, using a **strategy**:

- **Round robin**: take servers in turn, A, B, C, A, B, C. Simple and fair when requests cost about the same.
- **Least connections**: send the request to the server with the fewest in-flight requests. Better when request durations vary a lot (a slow report next to fast lookups).
- **Weighted**: a server with weight 3 gets three times the traffic of a weight-1 server. Useful when machines differ in size, or to send 5% of traffic to a canary.
- **Sticky sessions**: hash something stable (a session id) to pick the server, so the same user always lands on the same box.

A balancer also runs **health checks** and stops sending traffic to servers that fail them.

In this lesson every balancer is a **simulation**: plain functions and small objects that choose a server id. No sockets are opened. Real balancers (nginx, HAProxy, cloud load balancers) make these same decisions per request.

\`\`\`js
function createRoundRobin(servers) {
  let i = 0;
  return {
    next() {
      const server = servers[i % servers.length];
      i++;
      return server;
    },
  };
}
const lb = createRoundRobin(['a', 'b', 'c']);
[1, 2, 3, 4].map(() => lb.next()); // ['a', 'b', 'c', 'a']
\`\`\`

Line by line: the closure keeps one counter \`i\` (the closure-backed private state you built in Functions Deep Dive). Each call takes \`i % servers.length\`, so the index wraps back to 0 after the last server. The balancer itself is the only thing holding state.

### Why stateless services make balancing easy

In Building APIs (Express Patterns) your handlers took a request and returned a response without remembering anything between calls. That property is what lets **any** server answer **any** request. If a server keeps a user's cart in its own memory, the user must be pinned to it with sticky sessions, the load spreads unevenly, and a deploy or crash logs everyone on that box out. The fix is to move session state into a **shared store** (the session stores from Web Security & Auth Fundamentals, which in production would be Redis or a database) so the service instances become interchangeable.

### Common mistakes

- Keeping per-user state in instance memory and "fixing" it with sticky sessions. Stickiness hides the problem until a server restarts.
- Picking the "first server with the fewest connections" without a stable tie-break, which makes behavior hard to test and reason about.
- Hashing with \`hash % servers.length\` and forgetting that adding one server remaps almost every session (consistent hashing in the next module fixes that).
- Removing a server on a single failed health check. One timeout is noise; use consecutive-failure thresholds.
`,
  [
    quiz({
      slug: 'quiz-round-robin',
      prompt: 'A round-robin balancer has servers `[A, B, C]` and starts at A. Which server handles the 7th request?',
      options: ['A', 'B', 'C', 'It depends on server load'],
      answer: 0,
      hints: ['Requests 1-3 go to A, B, C. Requests 4-6 repeat the cycle.'],
      explanation:
        'Round robin cycles in a fixed order and ignores load. Request n goes to index (n - 1) % 3, so request 7 goes to index 0, server A. That predictability is its strength and also its weakness when some requests are much slower than others.',
      skills: ['scalability'],
    }),
    quiz({
      slug: 'quiz-least-connections',
      prompt: 'Which workload benefits most from **least connections** over round robin?',
      options: [
        'An API where most requests take 5 ms but some report exports take 30 seconds',
        'A static file server where every request takes about 2 ms, behind one balancer',
        'A service with exactly one backend server',
        'A batch job that sends one request per hour',
      ],
      answer: 0,
      hints: ['Round robin keeps sending new work to a server even while it is stuck on a long request.'],
      explanation:
        'When durations vary widely, round robin keeps assigning requests to a server that is busy with a 30-second export, so a queue builds up there. Least connections looks at in-flight work and routes around the busy server. When every request costs the same, both strategies behave about the same.',
      skills: ['scalability'],
    }),
    quiz({
      slug: 'quiz-stateless',
      prompt:
        'A service keeps each user\'s shopping cart in a `Map` inside the Node process. You add a second instance behind a round-robin balancer. What happens?',
      options: [
        'Carts appear to randomly empty, because each request may land on an instance that never saw the earlier items',
        'Nothing changes, because the balancer copies memory between instances',
        'Carts double, because both instances store every item',
        'The balancer refuses to start until the Map is removed',
      ],
      answer: 0,
      hints: ['Each instance has its own memory. What does instance B know about requests that went to instance A?'],
      explanation:
        'Process memory is not shared. Half the requests go to an instance that has a different, partial cart. The robust fix is to make the service stateless by storing carts in a shared session store, which is exactly the role the session stores from Web Security & Auth play. Sticky sessions only paper over it until a server restarts.',
      skills: ['scalability', 'system-design'],
    }),
    outputEx({
      slug: 'output-health-rr',
      code: code`
        const servers = ['a', 'b', 'c'];
        const healthy = new Set(['a', 'b', 'c']);
        let i = 0;
        const next = () => {
          const live = servers.filter((s) => healthy.has(s));
          const pick = live[i % live.length];
          i++;
          return pick;
        };
        const out = [next(), next()];
        healthy.delete('b');
        out.push(next(), next(), next());
        console.log(out.join(' '));
      `,
      difficulty: 2,
      hints: ['After b is removed, the live list is [a, c], but the counter keeps counting from where it was.'],
      explanation:
        'The first two picks are a (i = 0) and b (i = 1). Then b fails its health check, so the live list is [a, c]. The counter continues: i = 2 gives index 0 (a), i = 3 gives index 1 (c), i = 4 gives index 0 (a). Output: a b a c a. Health filtering happens on every pick, so a removed server stops getting traffic immediately.',
    }),
    ...drills(
      [
        {
          slug: 'round-robin',
          title: 'A round-robin balancer',
          prompt: code`
            Export \`createRoundRobin(servers)\` returning \`{ next() }\`. \`next()\` returns the servers in order, wrapping around after the last one.
            If \`servers\` is empty, \`next()\` returns \`null\`.
          `,
          starter: starter('createRoundRobin(servers)'),
          sol: code`
            export function createRoundRobin(servers) {
              let i = 0;
              return {
                next() {
                  if (servers.length === 0) return null;
                  const s = servers[i % servers.length];
                  i++;
                  return s;
                },
              };
            }
          `,
          tests: [
            t('cycles in order', "assert.equal(typeof mod.createRoundRobin, 'function', 'export createRoundRobin'); const lb = mod.createRoundRobin(['a', 'b', 'c']); assert.deepStrictEqual([1, 2, 3, 4, 5, 6, 7].map(() => lb.next()), ['a', 'b', 'c', 'a', 'b', 'c', 'a']);"),
            t('independent balancers', "const x = mod.createRoundRobin(['p', 'q']); const y = mod.createRoundRobin(['p', 'q']); x.next(); assert.equal(y.next(), 'p'); assert.equal(x.next(), 'q');"),
            t('empty pool', 'const lb = mod.createRoundRobin([]); assert.equal(lb.next(), null);'),
          ],
          hints: ['Keep a counter in the closure and use the remainder operator to wrap.', "Check for an empty list first and return `null`. Otherwise read `servers[i % servers.length]` and then increment `i`, so the first call returns `servers[0]`."],
          why: 'The balancer is a closure with one counter, the same captured-state pattern as the counters in Functions Deep Dive. Each balancer gets its own counter, so two balancers never interfere. Round robin spreads requests evenly by count, which is ideal when requests cost about the same.',
          skills: ['scalability', 'closures'],
        },
        {
          slug: 'least-connections',
          title: 'Pick the least-loaded server',
          prompt: code`
            Export \`pickLeastConnections(servers)\` where \`servers\` is an array of \`{ id, active }\` (\`active\` = in-flight requests).
            Return the \`id\` with the smallest \`active\`. On a tie, return the one that appears first. Return \`null\` for an empty array.
          `,
          starter: starter('pickLeastConnections(servers)'),
          sol: code`
            export function pickLeastConnections(servers) {
              let best = null;
              for (const s of servers) if (best === null || s.active < best.active) best = s;
              return best ? best.id : null;
            }
          `,
          tests: [
            t('fewest active wins', "assert.equal(typeof mod.pickLeastConnections, 'function', 'export pickLeastConnections'); assert.equal(mod.pickLeastConnections([{ id: 'a', active: 4 }, { id: 'b', active: 1 }, { id: 'c', active: 3 }]), 'b');"),
            t('ties go to the first', "assert.equal(mod.pickLeastConnections([{ id: 'a', active: 2 }, { id: 'b', active: 0 }, { id: 'c', active: 0 }]), 'b');"),
            t('empty', 'assert.equal(mod.pickLeastConnections([]), null);'),
          ],
          hints: ['Track the best server so far and only replace it on a strictly smaller count.', "Start with `best = null`, replace it when `best === null || s.active < best.active`, and return `best ? best.id : null`. Using `<=` would pick the last of the tied servers."],
          why: 'Using a strict less-than comparison makes ties deterministic: the earliest server wins. Least connections reacts to real load, so a server stuck on slow requests stops receiving new ones until it catches up.',
          skills: ['scalability'],
        },
        {
          slug: 'weighted-round-robin',
          title: 'Smooth weighted round robin',
          prompt: code`
            Export \`createWeighted(servers)\` where \`servers\` is \`[{ id, weight }]\`, returning \`{ next() }\`. Use the "smooth weighted round robin" algorithm (the one nginx uses):

            1. Every server has a \`current\` score starting at 0.
            2. On each \`next()\`, add each server's \`weight\` to its \`current\`.
            3. Pick the server with the highest \`current\` (ties: earliest in the list).
            4. Subtract the total of all weights from the picked server's \`current\`, and return its id.

            With weights a=5, b=1, c=1 the first seven picks are a a b a c a a.
          `,
          starter: starter('createWeighted(servers)'),
          sol: code`
            export function createWeighted(servers) {
              const current = servers.map(() => 0);
              const total = servers.reduce((sum, s) => sum + s.weight, 0);
              return {
                next() {
                  let best = -1;
                  for (let i = 0; i < servers.length; i++) {
                    current[i] += servers[i].weight;
                    if (best === -1 || current[i] > current[best]) best = i;
                  }
                  current[best] -= total;
                  return servers[best].id;
                },
              };
            }
          `,
          tests: [
            t('5:1:1 interleaves smoothly', "assert.equal(typeof mod.createWeighted, 'function', 'export createWeighted'); const lb = mod.createWeighted([{ id: 'a', weight: 5 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }]); assert.deepStrictEqual(Array.from({ length: 7 }, () => lb.next()), ['a', 'a', 'b', 'a', 'c', 'a', 'a']);"),
            t('proportions over many picks', "const lb = mod.createWeighted([{ id: 'big', weight: 3 }, { id: 'small', weight: 1 }]); const counts = { big: 0, small: 0 }; for (let i = 0; i < 400; i++) counts[lb.next()]++; assert.deepStrictEqual(counts, { big: 300, small: 100 });"),
            t('equal weights behave like round robin', "const lb = mod.createWeighted([{ id: 'x', weight: 2 }, { id: 'y', weight: 2 }]); assert.deepStrictEqual([lb.next(), lb.next(), lb.next(), lb.next()], ['x', 'y', 'x', 'y']);"),
          ],
          hints: ['Keep an array of current scores parallel to servers.', 'Add every weight first, then pick the max, then subtract the total from the winner only.'],
          why: 'A naive weighted balancer repeats each server weight times in a list (a a a a a b c), which sends bursts to one server. The smooth algorithm gives the same proportions but interleaves the light servers, so no server sees long bursts. Over every cycle of total-weight picks, each server is chosen exactly weight times.',
          skills: ['scalability'],
        },
        {
          slug: 'sticky-hash',
          title: 'Sticky sessions by hashing',
          prompt: code`
            Export \`hashString(s)\` and \`stickyPick(sessionId, servers)\`.
            - \`hashString\` computes \`h = 0\`, then for each character \`h = (h * 31 + charCode) >>> 0\`, and returns \`h\`.
            - \`stickyPick\` returns \`servers[hashString(sessionId) % servers.length]\`, or \`null\` if \`servers\` is empty.

            The same session id always maps to the same server, as long as the server list does not change.
          `,
          starter: 'export function hashString(s) {\n  // your code here\n}\n\nexport function stickyPick(sessionId, servers) {\n  // your code here\n}\n',
          sol: code`
            export function hashString(s) {
              let h = 0;
              for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
              return h;
            }

            export function stickyPick(sessionId, servers) {
              if (servers.length === 0) return null;
              return servers[hashString(sessionId) % servers.length];
            }
          `,
          tests: [
            t('hash values', "assert.equal(typeof mod.hashString, 'function', 'export hashString'); assert.equal(mod.hashString(''), 0); assert.equal(mod.hashString('a'), 97); assert.equal(mod.hashString('ab'), 3105); assert.equal(mod.hashString('session-12345'), 3001142844);"),
            t('stable picks', "assert.equal(typeof mod.stickyPick, 'function', 'export stickyPick'); const s = ['s0', 's1', 's2']; assert.equal(mod.stickyPick('ab', s), 's0'); assert.equal(mod.stickyPick('a', s), 's1'); for (let i = 0; i < 5; i++) assert.equal(mod.stickyPick('user-9', s), mod.stickyPick('user-9', s));"),
            t('empty list', "assert.equal(mod.stickyPick('x', []), null);"),
          ],
          hints: ['`>>> 0` keeps the hash an unsigned 32-bit integer so it never overflows into floats.', 'Use the remainder of the hash to index the list.'],
          why: 'Hashing a stable key gives affinity without storing a lookup table: any balancer instance computes the same answer. The weakness is the modulo: change servers.length from 3 to 4 and most sessions move to a different server. Consistent hashing, in Scaling Writes, keeps most keys in place when the server list changes.',
          skills: ['scalability'],
        },
        {
          slug: 'health-tracker',
          title: 'Health checks with thresholds',
          prompt: code`
            Export \`createHealthTracker({ failThreshold, passThreshold })\` returning \`{ record(id, ok), isHealthy(id), healthy(ids) }\`.
            - Every server starts healthy.
            - A healthy server becomes unhealthy after \`failThreshold\` **consecutive** failed checks.
            - An unhealthy server becomes healthy again after \`passThreshold\` **consecutive** passing checks.
            - \`healthy(ids)\` returns the healthy ids from \`ids\`, in their original order.
          `,
          starter: starter('createHealthTracker({ failThreshold, passThreshold })'),
          sol: code`
            export function createHealthTracker({ failThreshold, passThreshold }) {
              const state = new Map(); // id -> { up, streak }
              const get = (id) => {
                if (!state.has(id)) state.set(id, { up: true, streak: 0 });
                return state.get(id);
              };
              return {
                record(id, ok) {
                  const s = get(id);
                  if (s.up) {
                    s.streak = ok ? 0 : s.streak + 1;
                    if (s.streak >= failThreshold) { s.up = false; s.streak = 0; }
                  } else {
                    s.streak = ok ? s.streak + 1 : 0;
                    if (s.streak >= passThreshold) { s.up = true; s.streak = 0; }
                  }
                },
                isHealthy: (id) => get(id).up,
                healthy: (ids) => ids.filter((id) => get(id).up),
              };
            }
          `,
          tests: [
            t('goes down after consecutive failures', "assert.equal(typeof mod.createHealthTracker, 'function', 'export createHealthTracker'); const h = mod.createHealthTracker({ failThreshold: 3, passThreshold: 2 }); h.record('a', false); h.record('a', false); assert.equal(h.isHealthy('a'), true); h.record('a', false); assert.equal(h.isHealthy('a'), false);"),
            t('a pass resets the failure streak', "const h = mod.createHealthTracker({ failThreshold: 2, passThreshold: 2 }); h.record('a', false); h.record('a', true); h.record('a', false); assert.equal(h.isHealthy('a'), true);"),
            t('recovers after consecutive passes', "const h = mod.createHealthTracker({ failThreshold: 1, passThreshold: 2 }); h.record('a', false); assert.equal(h.isHealthy('a'), false); h.record('a', true); h.record('a', false); h.record('a', true); assert.equal(h.isHealthy('a'), false); h.record('a', true); assert.equal(h.isHealthy('a'), true);"),
            t('healthy() filters in order', "const h = mod.createHealthTracker({ failThreshold: 1, passThreshold: 1 }); h.record('b', false); assert.deepStrictEqual(h.healthy(['a', 'b', 'c']), ['a', 'c']);"),
          ],
          hints: ['Store `{ up, streak }` per server; the streak counts failures while up and passes while down.', 'Reset the streak whenever the opposite result arrives or the state flips.'],
          why: 'Thresholds add hysteresis: one dropped health check does not eject a server, and one lucky pass does not put a flapping server back into rotation. Load balancers such as AWS ELB expose exactly these two numbers (unhealthy and healthy thresholds).',
          skills: ['scalability', 'reliability'],
        },
        {
          slug: 'stateless-cart',
          title: 'Move session state to a shared store',
          prompt: code`
            This exercise simulates two service instances behind a balancer. Export \`createCartService(store)\` where \`store\` is a shared session store with \`get(key)\` and \`set(key, value)\` (the same contract as the session stores in Web Security & Auth).
            Return \`{ addItem(sessionId, item), getCart(sessionId) }\`:
            - Keep **no** cart data inside the service instance. Every call reads from and writes to \`store\` under the key \`'cart:' + sessionId\`.
            - \`getCart\` returns an array (empty if nothing stored).
            - \`addItem\` stores a **new** array (do not mutate the array read from the store) and returns the new cart.
          `,
          starter: starter('createCartService(store)'),
          sol: code`
            export function createCartService(store) {
              const key = (id) => 'cart:' + id;
              const getCart = (sessionId) => store.get(key(sessionId)) ?? [];
              return {
                getCart,
                addItem(sessionId, item) {
                  const next = [...getCart(sessionId), item];
                  store.set(key(sessionId), next);
                  return next;
                },
              };
            }
          `,
          tests: [
            t('two instances share carts through the store', "assert.equal(typeof mod.createCartService, 'function', 'export createCartService'); const m = new Map(); const store = { get: (k) => m.get(k), set: (k, v) => m.set(k, v) }; const a = mod.createCartService(store); const b = mod.createCartService(store); a.addItem('s1', 'book'); b.addItem('s1', 'pen'); assert.deepStrictEqual(a.getCart('s1'), ['book', 'pen']); assert.deepStrictEqual(m.get('cart:s1'), ['book', 'pen']);"),
            t('a fresh instance sees existing state', "const m = new Map([['cart:s2', ['mug']]]); const store = { get: (k) => m.get(k), set: (k, v) => m.set(k, v) }; const c = mod.createCartService(store); assert.deepStrictEqual(c.getCart('s2'), ['mug']); assert.deepStrictEqual(c.getCart('nobody'), []);"),
            t('does not mutate stored arrays', "const saved = Object.freeze(['a']); const m = new Map([['cart:s', saved]]); const store = { get: (k) => m.get(k), set: (k, v) => m.set(k, v) }; const svc = mod.createCartService(store); assert.deepStrictEqual(svc.addItem('s', 'b'), ['a', 'b']); assert.deepStrictEqual(saved, ['a']);"),
            t('no instance-local caching', "const m = new Map(); const store = { get: (k) => m.get(k), set: (k, v) => m.set(k, v) }; const svc = mod.createCartService(store); svc.addItem('s', 'x'); m.set('cart:s', ['changed elsewhere']); assert.deepStrictEqual(svc.getCart('s'), ['changed elsewhere']);"),
          ],
          hints: ['Do not declare a Map inside createCartService; only use `store`.', 'Build the next cart with spread: `[...current, item]`.'],
          why: 'Once state lives in the shared store, any instance can serve any request, so the balancer can use plain round robin and instances can be added, removed or restarted freely. The non-mutating update is the same immutable-update habit from Arrays & Objects; it matters here because real stores hand back shared or serialized objects.',
          skills: ['scalability', 'immutability'],
        },
        {
          slug: 'weighted-least-connections',
          title: 'Weighted least connections',
          reviewOf: `${M}/load-balancing/lb-challenge`,
          prompt: code`
            A fleet mixes large and small machines. Export \`pickWeightedLeast(servers)\` where \`servers\` is \`[{ id, active, weight, healthy }]\`.
            Ignore servers with \`healthy === false\`. Among the rest, return the id with the lowest \`active / weight\` ratio (ties: earliest in the list).
            Return \`null\` if no healthy server remains.
          `,
          starter: starter('pickWeightedLeast(servers)'),
          sol: code`
            export function pickWeightedLeast(servers) {
              let best = null;
              for (const s of servers) {
                if (s.healthy === false) continue;
                if (best === null || s.active / s.weight < best.active / best.weight) best = s;
              }
              return best ? best.id : null;
            }
          `,
          tests: [
            t('ratio, not raw count', "assert.equal(typeof mod.pickWeightedLeast, 'function', 'export pickWeightedLeast'); assert.equal(mod.pickWeightedLeast([{ id: 'small', active: 2, weight: 1, healthy: true }, { id: 'big', active: 6, weight: 4, healthy: true }]), 'big');"),
            t('skips unhealthy servers', "assert.equal(mod.pickWeightedLeast([{ id: 'a', active: 0, weight: 1, healthy: false }, { id: 'b', active: 5, weight: 1, healthy: true }]), 'b');"),
            t('ties and none healthy', "assert.equal(mod.pickWeightedLeast([{ id: 'a', active: 2, weight: 2, healthy: true }, { id: 'b', active: 1, weight: 1, healthy: true }]), 'a'); assert.equal(mod.pickWeightedLeast([{ id: 'a', active: 0, weight: 1, healthy: false }]), null);"),
          ],
          hints: ['Compare `active / weight`, not `active`.', 'Skip unhealthy servers before comparing.'],
          why: 'A machine with four times the capacity should carry about four times the in-flight work, so the fair comparison is load per unit of capacity. This combines two strategies from the lesson (weights and least connections) with health filtering, the same decisions the balancer challenge makes in a stateful object.',
          skills: ['scalability'],
        },
      ],
      ['scalability']
    ),
    writtenEx({
      slug: 'review-sticky-design',
      title: 'Design review: sticky sessions for a growing store',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'scalability'],
      prompt: code`
        An online store runs three Node instances behind a load balancer. Carts and login sessions live in an in-process \`Map\` on each instance, so the balancer uses sticky sessions (hash of the session cookie). The team reports:

        - Every deploy (rolling restart) logs out about a third of users and empties their carts.
        - During a flash sale, one instance hit 95% CPU while the others sat at 30%. A few large resellers with very busy sessions were all hashed to it.
        - The proposal in the design doc: "add a fourth instance and keep sticky sessions."

        Review the proposal. Explain what will happen with the fourth instance, what the root cause is, and what you would change. Include how you would roll out the change without logging everyone out.
      `,
      starter: 'What happens with a fourth instance:\n\nRoot cause:\n\nProposed design:\n\nRollout:\n',
      solution: code`
        What happens with a fourth instance: with hash % N stickiness, going from 3 to 4 instances remaps roughly three quarters of sessions to a different instance, so most users lose their in-memory session and cart at the moment of scaling. It also does not fix hot sessions: a heavy reseller still pins all its traffic to one box.

        Root cause: the service is stateful. Session and cart data live in process memory, so the balancer is forced to route by user instead of by load, and any restart destroys state.

        Proposed design: move sessions and carts to a shared session store (Redis or a database table, the role the session stores from Web Security & Auth play), keyed by session id with a TTL. Instances become stateless and interchangeable, so the balancer can use least connections, which routes around the busy instance during a flash sale. Deploys and autoscaling no longer touch user state.

        Rollout: deploy code that reads from the shared store first and falls back to local memory, writing every change to the shared store (dual write). After one session TTL most active sessions have migrated; then remove the local fallback and switch the balancer from sticky to least connections. Monitor login rate and cart abandonment during the switch.
      `,
      rubric: [
        { id: 'remap-on-scale', label: 'Explains that hash-mod stickiness remaps most sessions when the instance count changes, so adding a fourth instance itself logs users out.' },
        { id: 'stateful-root-cause', label: 'Names the root cause: session and cart state in process memory makes the service stateful.' },
        { id: 'shared-store', label: 'Proposes moving sessions/carts to a shared store with a TTL so instances are interchangeable.' },
        { id: 'load-strategy', label: 'Switches to a load-aware strategy (least connections) and explains how it handles the hot resellers.' },
        { id: 'safe-rollout', label: 'Describes a rollout (dual write or fallback read) that avoids a mass logout during migration.' },
      ],
      hints: ['Compute where a session goes with hash % 3 versus hash % 4.', 'Ask why the balancer needs stickiness at all.'],
      explanation:
        'Sticky sessions treat the symptom (state is local) instead of the cause. Moving state to a shared store is the classic step that makes horizontal scaling work: once any instance can answer any request, the balancer is free to route by load, deploys are routine, and scaling out is safe. The rollout matters as much as the target design, because a migration that logs everyone out is itself an incident.',
    }),
    codeEx({
      slug: 'lb-challenge',
      title: 'Challenge: a load balancer with strategies and health',
      difficulty: 3,
      prompt: code`
        Build a simulated load balancer. Export \`createLoadBalancer({ servers, strategy })\` where \`servers\` is \`[{ id, weight }]\` and \`strategy\` is \`'round-robin'\`, \`'least-connections'\` or \`'weighted'\`. Return:

        - \`acquire()\`: pick a server among those currently **up**, increment its active count, and return its id. Return \`null\` if none are up.
        - \`release(id)\`: decrement that server's active count (never below 0).
        - \`markDown(id)\` / \`markUp(id)\`: remove a server from or return it to rotation. A down server keeps its active count.
        - \`active(id)\`: the current active count.

        Strategy rules, applied only to the up servers in their original list order:
        - \`round-robin\`: a counter increments on every successful acquire; pick \`up[counter % up.length]\`.
        - \`least-connections\`: smallest active count, ties to the earliest.
        - \`weighted\`: smooth weighted round robin over the up servers (add each up server's weight to its current score, pick the highest, ties earliest, subtract the total weight of the up servers from the winner). Down servers keep their score unchanged.
      `,
      starter: starter('createLoadBalancer({ servers, strategy })'),
      solution: code`
        export function createLoadBalancer({ servers, strategy }) {
          const state = servers.map((s) => ({ id: s.id, weight: s.weight, up: true, active: 0, current: 0 }));
          const byId = new Map(state.map((s) => [s.id, s]));
          let counter = 0;
          const pick = (up) => {
            if (strategy === 'round-robin') return up[counter % up.length];
            if (strategy === 'least-connections') {
              let best = up[0];
              for (const s of up) if (s.active < best.active) best = s;
              return best;
            }
            const total = up.reduce((sum, s) => sum + s.weight, 0);
            let best = null;
            for (const s of up) {
              s.current += s.weight;
              if (best === null || s.current > best.current) best = s;
            }
            best.current -= total;
            return best;
          };
          return {
            acquire() {
              const up = state.filter((s) => s.up);
              if (up.length === 0) return null;
              const s = pick(up);
              counter++;
              s.active++;
              return s.id;
            },
            release(id) {
              const s = byId.get(id);
              if (s && s.active > 0) s.active--;
            },
            markDown(id) { byId.get(id).up = false; },
            markUp(id) { byId.get(id).up = true; },
            active: (id) => byId.get(id).active,
          };
        }
      `,
      tests: [
        t('round robin skips down servers', "assert.equal(typeof mod.createLoadBalancer, 'function', 'export createLoadBalancer'); const lb = mod.createLoadBalancer({ servers: [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }], strategy: 'round-robin' }); assert.deepStrictEqual([lb.acquire(), lb.acquire(), lb.acquire()], ['a', 'b', 'c']); lb.markDown('b'); assert.deepStrictEqual([lb.acquire(), lb.acquire()], ['c', 'a']); lb.markUp('b'); assert.equal(lb.acquire(), 'c');"),
        t('least connections follows releases', "const lb = mod.createLoadBalancer({ servers: [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }], strategy: 'least-connections' }); assert.equal(lb.acquire(), 'a'); assert.equal(lb.acquire(), 'b'); assert.equal(lb.acquire(), 'a'); lb.release('b'); assert.equal(lb.acquire(), 'b'); assert.equal(lb.active('a'), 2); assert.equal(lb.active('b'), 1); lb.release('b'); lb.release('b'); assert.equal(lb.active('b'), 0, 'never below zero');"),
        t('weighted proportions', "const lb = mod.createLoadBalancer({ servers: [{ id: 'a', weight: 5 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }], strategy: 'weighted' }); assert.deepStrictEqual(Array.from({ length: 7 }, () => lb.acquire()), ['a', 'a', 'b', 'a', 'c', 'a', 'a']);"),
        t('weighted with a server down', "const lb = mod.createLoadBalancer({ servers: [{ id: 'a', weight: 2 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }], strategy: 'weighted' }); lb.markDown('a'); assert.deepStrictEqual([lb.acquire(), lb.acquire(), lb.acquire(), lb.acquire()], ['b', 'c', 'b', 'c']);"),
        t('all down returns null and changes nothing', "const lb = mod.createLoadBalancer({ servers: [{ id: 'a', weight: 1 }], strategy: 'least-connections' }); lb.acquire(); lb.markDown('a'); assert.equal(lb.acquire(), null); assert.equal(lb.active('a'), 1); lb.markUp('a'); assert.equal(lb.acquire(), 'a'); assert.equal(lb.active('a'), 2);"),
      ],
      hints: [
        'Keep one record per server: `{ id, weight, up, active, current }`, plus a Map from id to record.',
        'On every acquire, compute the up list first; each strategy only ever looks at that list.',
        'For weighted, use the total weight of the up servers, and only touch the up servers\' scores.',
      ],
      explanation:
        'This is the core decision loop of a real balancer: filter by health, apply a strategy, track in-flight work. Keeping the strategies as small functions over the same up list makes health handling uniform, so a down server is invisible to every strategy without special cases. Least connections only works if releases are tracked, which is why acquire and release come as a pair; real proxies do this when a connection closes.',
      skills: ['scalability', 'system-design'],
    }),
  ]
);

// ---------- Lesson: replicas-caches ----------

const replicasCaches = lesson(
  'replicas-caches',
  'Read Replicas, Cache Tiers and CDN Keys',
  `
## Three ways to stop reads hitting the primary

Most web systems read far more than they write (a product page is viewed thousands of times per edit). Once a stateless service tier scales out, the **database** becomes the bottleneck. Three layers take read load off it:

1. **Read replicas.** The primary database ships its change log to replicas, which apply it and serve reads. Replication is asynchronous, so a replica is behind by some **replication lag**. A read from a replica can return data older than a write that already succeeded.
2. **A cache tier.** In Performance & Caching you built an LRU (evict least recently used when full) and a TTL cache (an entry set at time s expires once \`now() - s >= ttlMs\`), and the cache-aside pattern: read the cache, on a miss load from the source and fill the cache, and on a write update the source and **delete** the cached key. Here that same object sits as a tier in front of the database, shared by every service instance.
3. **A CDN.** Edge servers cache whole HTTP responses close to users. They obey the Cache-Control and Vary headers you studied in Performance & Caching, and they look responses up by a **cache key** built from the URL.

All three are **simulated** in this lesson with Maps, injected clocks and plain objects.

\`\`\`js
function createReplicatedStore({ lagMs, now }) {
  const log = new Map(); // key -> [{ value, at }] in write order
  return {
    write(key, value) {
      if (!log.has(key)) log.set(key, []);
      log.get(key).push({ value, at: now() });
    },
    readPrimary: (key) => log.get(key)?.at(-1)?.value,
    readReplica(key) {
      const visible = (log.get(key) ?? []).filter((v) => now() - v.at >= lagMs);
      return visible.at(-1)?.value;
    },
  };
}
\`\`\`

Walking through it: every write is appended with its timestamp. The primary sees the latest version at once. The replica only sees versions that are at least \`lagMs\` old, which models a replica that applies the log \`lagMs\` behind. Write at t = 0 with 100 ms lag: at t = 50 the replica still returns the old value; at t = 100 it returns the new one.

### Read-your-writes

The classic bug: a user edits their profile, the page reloads from a replica, and their change is "gone". **Read-your-writes** routing fixes it by sending that user's reads to the primary for a window after their own write, while everyone else keeps using replicas.

### CDN cache keys

Two URLs that return the same content should share a cache entry. \`/p?id=1&utm_source=mail\` and \`/p?utm_source=ads&id=1\` are the same page, so the key drops tracking parameters and sorts the rest. Headers listed in \`Vary\` must become part of the key, or a gzip response could be served to a client that asked for plain text.

### Common mistakes

- Filling the cache from a lagging replica right after a write, which caches the stale value for a whole TTL.
- Updating the cache on write instead of deleting it, which races with concurrent writers.
- Routing every read to the primary "to be safe", which removes the benefit of replicas.
- Putting every query parameter in the CDN key (one entry per tracking id) or forgetting Vary headers (wrong variants served).
`,
  [
    quiz({
      slug: 'quiz-replica-lag',
      prompt:
        'A user saves a new display name. The save returns 200, but the page they are redirected to still shows the old name, and a refresh a second later shows the new one. What is the most likely cause?',
      options: [
        'The redirect read came from a read replica that had not applied the write yet',
        'The browser cached the POST response and showed the profile page from before the save',
        'The write was lost and then retried',
        'The load balancer used round robin',
      ],
      answer: 0,
      hints: ['The data appears correctly a moment later. What component is "a moment behind"?'],
      explanation:
        'Asynchronous replication means a replica lags the primary. The write succeeded on the primary, but the immediate read went to a replica that had not caught up. Read-your-writes routing (primary reads for that user for a short window) fixes this without giving up replicas for everyone else.',
      skills: ['consistency'],
    }),
    quiz({
      slug: 'quiz-cache-aside-write',
      prompt: 'In the cache-aside pattern from Performance & Caching, what should a write do to the cache?',
      options: [
        'Write to the database, then delete the cached key so the next read reloads it',
        'Write the new value to the cache first, then to the database',
        'Only write to the cache; the database is updated later by the next read of that key',
        'Nothing; the TTL will eventually fix it',
      ],
      answer: 0,
      hints: ['Which order leaves the cache correct if the database write fails?'],
      explanation:
        'Updating the source of truth first and then deleting the cached copy means a failed database write never leaves a value in the cache that does not exist in the database, and concurrent writers cannot leave an older value behind by setting it last. Relying only on TTL serves stale data for the whole TTL.',
      skills: ['caching', 'consistency'],
    }),
    quiz({
      slug: 'quiz-cdn-key',
      prompt: 'Why do CDNs usually strip `utm_*` parameters from the cache key?',
      options: [
        'They do not change the response, and keeping them creates a separate cache entry for every campaign link',
        'They contain passwords',
        'Browsers refuse to send them',
        'They make the URL too long for HTTP',
      ],
      answer: 0,
      hints: ['How many distinct utm values might point at one product page?'],
      explanation:
        'Tracking parameters are read by analytics, not by the server that renders the page. If they stay in the key, every campaign variant is a cache miss that goes to the origin and stores a duplicate copy. Normalizing the key raises the hit ratio without changing what users see.',
      skills: ['caching'],
    }),
    outputEx({
      slug: 'output-replica-trace',
      code: code`
        let t = 0;
        const now = () => t;
        const lagMs = 100;
        const log = [];
        const write = (v) => log.push({ v, at: now() });
        const replica = () => log.filter((e) => now() - e.at >= lagMs).at(-1)?.v ?? 'none';
        const primary = () => log.at(-1)?.v ?? 'none';
        write('v1');
        t = 60;
        console.log(primary(), replica());
        write('v2');
        t = 120;
        console.log(primary(), replica());
        t = 160;
        console.log(primary(), replica());
      `,
      difficulty: 2,
      hints: ['v1 was written at t = 0 and v2 at t = 60. Each becomes visible on the replica 100 ms later.'],
      explanation:
        'At t = 60 the primary has v1 but the replica has nothing (v1 becomes visible at 100). At t = 120 the primary has v2, while the replica sees v1 (visible since 100) but not v2 (visible at 160). At t = 160 both agree on v2. The replica always shows a consistent but older history.',
      skills: ['consistency'],
    }),
    ...drills(
      [
        {
          slug: 'replicated-store',
          title: 'Simulate replication lag',
          prompt: code`
            Export \`createReplicatedStore({ lagMs, now })\` returning \`{ write(key, value), readPrimary(key), readReplica(key) }\`.
            - \`write\` records the value with the time \`now()\`.
            - \`readPrimary\` returns the latest written value (or \`undefined\`).
            - \`readReplica\` returns the latest value written at least \`lagMs\` ago (\`now() - writtenAt >= lagMs\`), or \`undefined\` if none is visible yet.
          `,
          starter: starter('createReplicatedStore({ lagMs, now })'),
          sol: code`
            export function createReplicatedStore({ lagMs, now }) {
              const log = new Map();
              return {
                write(key, value) {
                  if (!log.has(key)) log.set(key, []);
                  log.get(key).push({ value, at: now() });
                },
                readPrimary(key) {
                  const versions = log.get(key);
                  return versions ? versions[versions.length - 1].value : undefined;
                },
                readReplica(key) {
                  let found;
                  for (const v of log.get(key) ?? []) if (now() - v.at >= lagMs) found = v.value;
                  return found;
                },
              };
            }
          `,
          tests: [
            t('replica trails the primary', "assert.equal(typeof mod.createReplicatedStore, 'function', 'export createReplicatedStore'); let t = 0; const s = mod.createReplicatedStore({ lagMs: 100, now: () => t }); s.write('k', 1); assert.equal(s.readPrimary('k'), 1); assert.equal(s.readReplica('k'), undefined); t = 99; assert.equal(s.readReplica('k'), undefined); t = 100; assert.equal(s.readReplica('k'), 1);"),
            t('replica shows the older version during lag', "let t = 0; const s = mod.createReplicatedStore({ lagMs: 50, now: () => t }); s.write('k', 'old'); t = 200; s.write('k', 'new'); t = 220; assert.equal(s.readPrimary('k'), 'new'); assert.equal(s.readReplica('k'), 'old'); t = 250; assert.equal(s.readReplica('k'), 'new');"),
            t('unknown keys', "const s = mod.createReplicatedStore({ lagMs: 10, now: () => 0 }); assert.equal(s.readPrimary('x'), undefined); assert.equal(s.readReplica('x'), undefined);"),
          ],
          hints: ['Keep a list of `{ value, at }` versions per key.', 'The replica answer is the last version that passes `now() - at >= lagMs`.'],
          why: 'Modeling the replica as "the log, delayed by lagMs" captures the essential property of asynchronous replication: the replica is consistent with some past moment of the primary, never ahead of it. Every routing rule in this lesson is a response to that delay.',
          skills: ['consistency'],
        },
        {
          slug: 'read-your-writes',
          title: 'Read-your-writes routing',
          prompt: code`
            Export \`createRywRouter({ windowMs, now })\` returning \`{ recordWrite(userId), route(userId) }\`.
            \`route\` returns \`'primary'\` if this user wrote less than \`windowMs\` ago (\`now() - lastWrite < windowMs\`), otherwise \`'replica'\`.
            Users who never wrote always get \`'replica'\`. A later write restarts that user's window.
          `,
          starter: starter('createRywRouter({ windowMs, now })'),
          sol: code`
            export function createRywRouter({ windowMs, now }) {
              const lastWrite = new Map();
              return {
                recordWrite(userId) {
                  lastWrite.set(userId, now());
                },
                route(userId) {
                  const at = lastWrite.get(userId);
                  return at !== undefined && now() - at < windowMs ? 'primary' : 'replica';
                },
              };
            }
          `,
          tests: [
            t('writer reads from primary inside the window', "assert.equal(typeof mod.createRywRouter, 'function', 'export createRywRouter'); let t = 1000; const r = mod.createRywRouter({ windowMs: 500, now: () => t }); r.recordWrite('u1'); assert.equal(r.route('u1'), 'primary'); assert.equal(r.route('u2'), 'replica'); t = 1499; assert.equal(r.route('u1'), 'primary'); t = 1500; assert.equal(r.route('u1'), 'replica');"),
            t('a new write restarts the window', "let t = 0; const r = mod.createRywRouter({ windowMs: 100, now: () => t }); r.recordWrite('u'); t = 90; r.recordWrite('u'); t = 150; assert.equal(r.route('u'), 'primary'); t = 190; assert.equal(r.route('u'), 'replica');"),
            t('write at time zero still counts', "let t = 0; const r = mod.createRywRouter({ windowMs: 10, now: () => t }); r.recordWrite('z'); assert.equal(r.route('z'), 'primary');"),
          ],
          hints: ['Store the last write time per user in a Map.', 'Check for `undefined` explicitly; a write at time 0 is falsy.'],
          why: 'Only the user who wrote needs the fresh value immediately, so only their reads pay the cost of the primary, and only for about as long as the replica can lag. Set windowMs comfortably above the observed replication lag. The time-zero test catches the common `if (!at)` bug.',
          skills: ['consistency', 'scalability'],
        },
        {
          slug: 'cache-aside-tier',
          title: 'A cache-aside tier in front of the database',
          prompt: code`
            Reuse the cache-aside pattern from Performance & Caching as a shared tier. Export \`createCacheAside({ db, cache })\`:
            - \`db\` has \`get(key)\` and \`set(key, value)\`.
            - \`cache\` is any object with \`get(key)\`, \`set(key, value)\` and \`delete(key)\` (for example the LRU you built, where \`get\` returns \`undefined\` on a miss).

            Return \`{ read(key), write(key, value) }\`:
            - \`read\`: return the cached value on a hit. On a miss, load from \`db\`, store it in the cache **only if it is not \`undefined\`**, and return it.
            - \`write\`: call \`db.set\` first, then \`cache.delete(key)\`.
          `,
          starter: starter('createCacheAside({ db, cache })'),
          sol: code`
            export function createCacheAside({ db, cache }) {
              return {
                read(key) {
                  const hit = cache.get(key);
                  if (hit !== undefined) return hit;
                  const value = db.get(key);
                  if (value !== undefined) cache.set(key, value);
                  return value;
                },
                write(key, value) {
                  db.set(key, value);
                  cache.delete(key);
                },
              };
            }
          `,
          tests: [
            t('misses load once, hits skip the db', "assert.equal(typeof mod.createCacheAside, 'function', 'export createCacheAside'); const rows = new Map([['p1', 'Lamp']]); let dbReads = 0; const db = { get: (k) => { dbReads++; return rows.get(k); }, set: (k, v) => rows.set(k, v) }; const cache = new Map(); const tier = mod.createCacheAside({ db, cache }); assert.equal(tier.read('p1'), 'Lamp'); assert.equal(tier.read('p1'), 'Lamp'); assert.equal(dbReads, 1);"),
            t('writes invalidate after the db write', "const calls = []; const rows = new Map([['p1', 'Lamp']]); const db = { get: (k) => rows.get(k), set: (k, v) => { calls.push('db.set'); rows.set(k, v); } }; const m = new Map(); const cache = { get: (k) => m.get(k), set: (k, v) => m.set(k, v), delete: (k) => { calls.push('cache.delete'); return m.delete(k); } }; const tier = mod.createCacheAside({ db, cache }); tier.read('p1'); tier.write('p1', 'Desk lamp'); assert.deepStrictEqual(calls, ['db.set', 'cache.delete']); assert.equal(tier.read('p1'), 'Desk lamp');"),
            t('missing rows are not cached', "let dbReads = 0; const db = { get: () => { dbReads++; return undefined; }, set: () => {} }; const cache = new Map(); const tier = mod.createCacheAside({ db, cache }); assert.equal(tier.read('nope'), undefined); tier.read('nope'); assert.equal(dbReads, 2); assert.equal(cache.size, 0);"),
          ],
          hints: ['A cache miss is `cache.get(key) === undefined`.', 'Order matters on write: database first, then delete.'],
          why: 'Because the tier only relies on the get/set/delete contract, the LRU or TTL cache from Performance & Caching drops straight in (a Map works too). Deleting after the database write means the next read refills from the source of truth. Not caching undefined avoids pinning "not found" for keys that may be created soon; negative caching is a separate, deliberate choice with its own short TTL.',
          skills: ['caching'],
        },
        {
          slug: 'versioned-cache-fill',
          title: 'Reject stale cache fills with versions',
          reviewOf: `${M}/replicas-caches/read-path-challenge`,
          prompt: code`
            A slow reader can fetch an old row, get delayed, and fill the cache **after** a newer write invalidated it. Guard against that with versions.
            Export \`createVersionedCache()\` returning \`{ get(key), fill(key, value, version), invalidate(key, version) }\`:
            - \`fill\` stores the value only if \`version\` is greater than or equal to the highest version seen for that key (from earlier fills or invalidations). It returns \`true\` if stored, \`false\` if rejected.
            - \`invalidate\` removes the cached value and records \`version\` as the highest seen (if it is higher).
            - \`get\` returns the stored value or \`undefined\`.
          `,
          starter: starter('createVersionedCache()'),
          sol: code`
            export function createVersionedCache() {
              const values = new Map();
              const highest = new Map();
              const seen = (key) => highest.get(key) ?? -Infinity;
              return {
                get: (key) => values.get(key),
                fill(key, value, version) {
                  if (version < seen(key)) return false;
                  highest.set(key, version);
                  values.set(key, value);
                  return true;
                },
                invalidate(key, version) {
                  values.delete(key);
                  if (version > seen(key)) highest.set(key, version);
                },
              };
            }
          `,
          tests: [
            t('late stale fill is rejected', "assert.equal(typeof mod.createVersionedCache, 'function', 'export createVersionedCache'); const c = mod.createVersionedCache(); c.invalidate('p', 2); assert.equal(c.fill('p', 'price v1', 1), false); assert.equal(c.get('p'), undefined); assert.equal(c.fill('p', 'price v2', 2), true); assert.equal(c.get('p'), 'price v2');"),
            t('newer fills replace older ones', "const c = mod.createVersionedCache(); assert.equal(c.fill('k', 'a', 1), true); assert.equal(c.fill('k', 'b', 3), true); assert.equal(c.fill('k', 'old', 2), false); assert.equal(c.get('k'), 'b');"),
            t('invalidate removes and never lowers the version', "const c = mod.createVersionedCache(); c.fill('k', 'x', 5); c.invalidate('k', 3); assert.equal(c.get('k'), undefined); assert.equal(c.fill('k', 'y', 4), false); assert.equal(c.fill('k', 'z', 5), true);"),
          ],
          hints: ['Track the highest version per key separately from the values, so it survives invalidation.', 'Compare with `<` so a fill at exactly the invalidated version is allowed.'],
          why: 'Deleting on write is not enough when reads and writes race: a reader that loaded version 1 can fill the cache after the version-2 invalidation. Remembering the highest version seen turns that late fill into a no-op. The read-path challenge prevents the same staleness from a different source, a lagging replica.',
          skills: ['caching', 'consistency'],
        },
        {
          slug: 'cdn-cache-key',
          title: 'Normalize a CDN cache key',
          prompt: code`
            Export \`cdnCacheKey(url, ignoreParams)\`. \`url\` is an absolute URL string and \`ignoreParams\` is an array of parameter names to drop.
            Build the key as \`host + pathname\`, then \`'?' + query\` if any parameters remain, where:
            - \`host\` is lowercased (the URL class does this for you).
            - Parameters named in \`ignoreParams\`, or starting with \`utm_\`, are removed.
            - Remaining parameters are sorted by name, then by value, and joined as \`name=value\` with \`&\` (use \`URLSearchParams\` to encode them).
            - The fragment (\`#...\`) is never part of the key.
          `,
          starter: starter('cdnCacheKey(url, ignoreParams)'),
          sol: code`
            export function cdnCacheKey(url, ignoreParams) {
              const u = new URL(url);
              const pairs = [...u.searchParams]
                .filter(([name]) => !ignoreParams.includes(name) && !name.startsWith('utm_'))
                .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
              const query = new URLSearchParams(pairs).toString();
              return u.host + u.pathname + (query ? '?' + query : '');
            }
          `,
          tests: [
            t('drops tracking and sorts', "assert.equal(typeof mod.cdnCacheKey, 'function', 'export cdnCacheKey'); assert.equal(mod.cdnCacheKey('https://Shop.Example.com/p?size=m&id=7&utm_source=mail', []), 'shop.example.com/p?id=7&size=m');"),
            t('same page, same key', "const a = mod.cdnCacheKey('https://x.com/list?b=2&a=1&fbclid=zz#top', ['fbclid']); const b = mod.cdnCacheKey('https://x.com/list?a=1&utm_campaign=q&b=2', ['fbclid']); assert.equal(a, b); assert.equal(a, 'x.com/list?a=1&b=2');"),
            t('repeated params sort by value', "assert.equal(mod.cdnCacheKey('https://x.com/s?tag=red&tag=blue', []), 'x.com/s?tag=blue&tag=red');"),
            t('no query left', "assert.equal(mod.cdnCacheKey('https://x.com/a?utm_medium=e', []), 'x.com/a');"),
          ],
          hints: ['`[...new URL(url).searchParams]` gives an array of `[name, value]` pairs.', 'Sort by name first and fall back to the value when names are equal.'],
          why: 'Normalization collapses URLs that render the same response into one cache entry, which directly raises the CDN hit ratio and cuts origin load. Sorting by name and then value makes the key independent of parameter order, while keeping meaningful repeated parameters. Dropping the fragment is correct because browsers never send it to the server.',
          skills: ['caching'],
        },
        {
          slug: 'vary-key',
          title: 'Add Vary headers to the cache key',
          prompt: code`
            In Performance & Caching you learned that \`Vary\` names request headers that change the response. A CDN must include them in its key.
            Export \`varyKey(baseKey, vary, requestHeaders)\`:
            - \`vary\` is the response's Vary header value (a comma-separated list, possibly empty or missing). \`requestHeaders\` is an object with lowercase header names.
            - If \`vary\` contains \`*\`, return \`null\` (the response cannot be shared).
            - Otherwise, lowercase and trim each header name, drop empty names, de-duplicate, sort them, and append \`'|' + name + '=' + value\` for each, using \`''\` for missing request headers.
          `,
          starter: starter('varyKey(baseKey, vary, requestHeaders)'),
          sol: code`
            export function varyKey(baseKey, vary, requestHeaders) {
              const names = [...new Set(String(vary ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))].sort();
              if (names.includes('*')) return null;
              return baseKey + names.map((n) => '|' + n + '=' + (requestHeaders[n] ?? '')).join('');
            }
          `,
          tests: [
            t('sorted, lowercased names', "assert.equal(typeof mod.varyKey, 'function', 'export varyKey'); assert.equal(mod.varyKey('x.com/a', 'Accept-Language, Accept-Encoding', { 'accept-encoding': 'gzip', 'accept-language': 'en' }), 'x.com/a|accept-encoding=gzip|accept-language=en');"),
            t('missing header and duplicates', "assert.equal(mod.varyKey('k', 'Origin, origin,', {}), 'k|origin=');"),
            t('no vary', "assert.equal(mod.varyKey('k', '', { a: '1' }), 'k'); assert.equal(mod.varyKey('k', undefined, {}), 'k');"),
            t('star is uncacheable', "assert.equal(mod.varyKey('k', 'Accept, *', {}), null);"),
          ],
          hints: ['Split on commas, trim, lowercase, then use a Set to remove duplicates.', 'Check for `*` before building the key.'],
          why: 'Two clients asking for the same URL can get different bytes (gzip versus plain, English versus French). Folding exactly the Vary headers into the key keeps those variants apart while still sharing entries between clients that send the same values. Sorting makes the key independent of header order in the Vary list.',
          skills: ['caching', 'http-semantics'],
        },
        {
          slug: 'edge-ttl',
          title: 'Compute the edge TTL from Cache-Control',
          prompt: code`
            Export \`edgeTtl(cacheControl)\` returning how many seconds a shared cache (a CDN) may store a response, following the Cache-Control rules from Performance & Caching:
            - \`no-store\`, \`private\` or \`no-cache\` present: return 0.
            - Otherwise, \`s-maxage=N\` wins if present (it applies only to shared caches).
            - Otherwise \`max-age=N\`.
            - Otherwise 0.
            Directive names are case-insensitive, separated by commas with optional spaces. A missing header returns 0.
          `,
          starter: starter('edgeTtl(cacheControl)'),
          sol: code`
            export function edgeTtl(cacheControl) {
              const directives = new Map();
              for (const part of String(cacheControl ?? '').split(',')) {
                const [rawName, rawValue] = part.trim().split('=');
                if (rawName) directives.set(rawName.toLowerCase(), rawValue);
              }
              if (directives.has('no-store') || directives.has('private') || directives.has('no-cache')) return 0;
              for (const name of ['s-maxage', 'max-age']) {
                if (directives.has(name)) {
                  const n = Number(directives.get(name));
                  return Number.isFinite(n) && n > 0 ? n : 0;
                }
              }
              return 0;
            }
          `,
          tests: [
            t('s-maxage beats max-age', "assert.equal(typeof mod.edgeTtl, 'function', 'export edgeTtl'); assert.equal(mod.edgeTtl('public, max-age=60, s-maxage=600'), 600); assert.equal(mod.edgeTtl('max-age=120'), 120);"),
            t('private and no-store', "assert.equal(mod.edgeTtl('private, max-age=300'), 0); assert.equal(mod.edgeTtl('no-store'), 0); assert.equal(mod.edgeTtl('No-Cache, s-maxage=50'), 0);"),
            t('case and spacing', "assert.equal(mod.edgeTtl('Public,S-MaxAge=30'), 30);"),
            t('missing', "assert.equal(mod.edgeTtl(undefined), 0); assert.equal(mod.edgeTtl('public'), 0);"),
          ],
          hints: ['Parse the header into a Map of lowercase directive name to value.', 'Check the "never store" directives before looking at ages.'],
          why: 'A CDN is a shared cache, so it must honor private (per-user responses such as a dashboard) and may use s-maxage to keep responses at the edge longer than browsers keep them. That split lets you give browsers a short max-age while the CDN absorbs most traffic and you purge it on change.',
          skills: ['caching', 'http-semantics'],
        },
      ],
      ['caching']
    ),
    writtenEx({
      slug: 'review-catalog-reads',
      title: 'Design review: scaling product catalog reads',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'consistency'],
      prompt: code`
        A product catalog serves 20,000 reads per second and 50 writes per second (price and stock edits by merchants). The primary database is at 85% CPU. The design doc proposes:

        1. Add two read replicas (observed lag: usually 200 ms, up to 5 s during bulk imports) and send all reads to them.
        2. Put a shared cache with a 10-minute TTL in front of the replicas. On a cache miss, read the replica and fill the cache.
        3. Put product pages behind a CDN using the full URL as the cache key, with \`Cache-Control: public, max-age=600\`.

        Merchants have complained in the past that edits "don't save". Review the design: list the problems, a concrete example of each, and your corrections.
      `,
      starter: 'Problems and examples:\n\nCorrections:\n\nWhat to monitor:\n',
      solution: code`
        Problems and examples:
        1. Merchant read-after-write: a merchant edits a price and the admin page re-reads from a replica 200 ms to 5 s behind, so the edit appears lost. This matches the past complaints.
        2. Stale cache fill from a lagging replica: a write invalidates the key, the next miss reads the replica before it applied the write, and the old price is cached for 10 minutes. With 5 s lag during imports this is likely.
        3. CDN key and TTL: the full URL includes utm and other tracking parameters, so hit ratio is poor; and max-age=600 means browsers also keep stale prices for 10 minutes, with no way to purge them.
        4. No invalidation story for the CDN at all; price changes can take up to 10 minutes to appear at the edge.

        Corrections:
        - Read-your-writes: route a merchant's reads (and the admin UI) to the primary for a window above max lag, e.g. 10 s after their write. Shoppers keep using replicas.
        - Fill the cache only from a source that is known fresh: either read the primary on a miss right after an invalidation, or use version numbers so stale fills are rejected. Shorter TTL (e.g. 60 s) as a safety net.
        - CDN key: drop utm_* and other tracking params, sort the rest. Use Cache-Control: public, max-age=30, s-maxage=600 and purge product URLs on price change, so the edge holds content long but browsers do not.
        - Keep stock counts out of the long-cached page (fetch them separately with a short TTL) because they change more often than descriptions.

        What to monitor: replica lag (alert above 2 s), cache hit ratio, CDN hit ratio, primary CPU, and a synthetic check that edits a test product and measures time until the new price is visible.
      `,
      rubric: [
        { id: 'read-your-writes', label: 'Identifies the merchant read-after-write problem with replica lag and proposes read-your-writes routing to the primary for a window larger than max lag.' },
        { id: 'stale-fill', label: 'Explains how a cache miss filled from a lagging replica caches the old value for the full TTL, and offers a fix (primary fill, versions, or shorter TTL).' },
        { id: 'cdn-key', label: 'Points out that full-URL CDN keys fragment the cache on tracking parameters and proposes key normalization.' },
        { id: 'cdn-freshness', label: 'Separates browser and edge freshness (s-maxage versus max-age) and adds purging on price change.' },
        { id: 'monitoring', label: 'Names concrete signals to monitor, such as replica lag, hit ratios and time-to-visible for an edit.' },
      ],
      hints: ['Follow one price edit through every layer: primary, replica, cache, CDN, browser.', 'For each layer, ask how long it can show the old price.'],
      explanation:
        'Each read-scaling layer is a copy, and every copy can be stale. A good review traces one write through every copy and asks how long the old value can survive in each one. The fixes in this lesson (read-your-writes, safe fills, normalized keys, separate edge and browser TTLs) each shorten one of those windows, so you can keep the read capacity without breaking the merchant experience.',
    }),
    codeEx({
      slug: 'read-path-challenge',
      title: 'Challenge: a read path with replicas, a cache and read-your-writes',
      difficulty: 3,
      prompt: code`
        Combine the lesson's pieces into one simulated read path. Export \`createReadPath({ lagMs, windowMs, ttlMs, now })\` returning \`{ write(userId, key, value), read(userId, key) }\`.

        The system has a primary, one replica that sees a write once \`now() - writtenAt >= lagMs\`, and a shared TTL cache (an entry filled at time s is fresh while \`now() - s < ttlMs\`).

        - \`write(userId, key, value)\`: record the value on the primary at \`now()\`, delete \`key\` from the cache, and remember that \`userId\` wrote at \`now()\`.
        - \`read(userId, key)\` returns \`{ value, source }\`:
          1. If \`userId\` wrote (any key) less than \`windowMs\` ago, read the primary directly and return \`source: 'primary'\`. Do not touch the cache.
          2. Else, if the cache has a fresh entry, return it with \`source: 'cache'\`. Expired entries are deleted.
          3. Else read the replica and return \`source: 'replica'\`. Fill the cache with that value **only if** the replica value is the primary's latest version for that key (the replica has caught up) and the value is not \`undefined\`.
      `,
      starter: starter('createReadPath({ lagMs, windowMs, ttlMs, now })'),
      solution: code`
        export function createReadPath({ lagMs, windowMs, ttlMs, now }) {
          const log = new Map(); // key -> [{ value, at }]
          const cache = new Map(); // key -> { value, at }
          const lastWrite = new Map(); // userId -> time
          const versions = (key) => log.get(key) ?? [];
          return {
            write(userId, key, value) {
              if (!log.has(key)) log.set(key, []);
              log.get(key).push({ value, at: now() });
              cache.delete(key);
              lastWrite.set(userId, now());
            },
            read(userId, key) {
              const all = versions(key);
              const at = lastWrite.get(userId);
              if (at !== undefined && now() - at < windowMs) {
                return { value: all.length ? all[all.length - 1].value : undefined, source: 'primary' };
              }
              const hit = cache.get(key);
              if (hit) {
                if (now() - hit.at < ttlMs) return { value: hit.value, source: 'cache' };
                cache.delete(key);
              }
              let visible = -1;
              all.forEach((v, i) => { if (now() - v.at >= lagMs) visible = i; });
              const value = visible >= 0 ? all[visible].value : undefined;
              if (visible >= 0 && visible === all.length - 1) cache.set(key, { value, at: now() });
              return { value, source: 'replica' };
            },
          };
        }
      `,
      tests: [
        t('writer reads own write from the primary', "assert.equal(typeof mod.createReadPath, 'function', 'export createReadPath'); let t = 0; const rp = mod.createReadPath({ lagMs: 100, windowMs: 500, ttlMs: 1000, now: () => t }); rp.write('alice', 'p1', 'v1'); t = 10; assert.deepStrictEqual(rp.read('alice', 'p1'), { value: 'v1', source: 'primary' }); assert.deepStrictEqual(rp.read('bob', 'p1'), { value: undefined, source: 'replica' });"),
        t('caches only caught-up replica values', "let t = 0; const rp = mod.createReadPath({ lagMs: 100, windowMs: 50, ttlMs: 1000, now: () => t }); rp.write('m', 'k', 'old'); t = 200; assert.deepStrictEqual(rp.read('x', 'k'), { value: 'old', source: 'replica' }); assert.deepStrictEqual(rp.read('x', 'k'), { value: 'old', source: 'cache' }); rp.write('m', 'k', 'new'); t = 250; assert.deepStrictEqual(rp.read('x', 'k'), { value: 'old', source: 'replica' }, 'replica still lagging'); t = 260; assert.deepStrictEqual(rp.read('x', 'k'), { value: 'old', source: 'replica' }, 'stale value must not have been cached'); t = 300; assert.deepStrictEqual(rp.read('x', 'k'), { value: 'new', source: 'replica' }); assert.deepStrictEqual(rp.read('x', 'k'), { value: 'new', source: 'cache' });"),
        t('cache entries expire', "let t = 0; const rp = mod.createReadPath({ lagMs: 0, windowMs: 1, ttlMs: 100, now: () => t }); rp.write('m', 'k', 'v'); t = 5; assert.equal(rp.read('x', 'k').source, 'replica'); t = 104; assert.equal(rp.read('x', 'k').source, 'cache'); t = 105; assert.equal(rp.read('x', 'k').source, 'replica');"),
        t('primary reads bypass the cache and the window ends', "let t = 0; const rp = mod.createReadPath({ lagMs: 0, windowMs: 100, ttlMs: 1000, now: () => t }); rp.write('w', 'a', 1); t = 50; assert.equal(rp.read('w', 'a').source, 'primary'); assert.equal(rp.read('z', 'a').source, 'replica'); t = 60; assert.equal(rp.read('w', 'a').source, 'primary', 'still inside the window even though the cache is warm'); t = 100; assert.deepStrictEqual(rp.read('w', 'a'), { value: 1, source: 'cache' });"),
        t('undefined is never cached', "let t = 0; const rp = mod.createReadPath({ lagMs: 10, windowMs: 1, ttlMs: 1000, now: () => t }); assert.equal(rp.read('x', 'none').source, 'replica'); assert.equal(rp.read('x', 'none').source, 'replica');"),
      ],
      hints: [
        'Keep three Maps: the version log per key, the cache entries `{ value, at }`, and the last write time per user.',
        'Find the index of the newest replica-visible version; the replica has caught up when that index is the last one.',
        'Order of checks in read: read-your-writes window, then cache, then replica.',
      ],
      explanation:
        'This is the read path of many real services: a short read-your-writes window for the writer, a shared cache for everyone else, and replicas as the cache\'s backing store. The subtle rule is the guarded fill. Without it, a reader who misses during the lag window caches the old value for a full TTL, which is exactly the "my edit did not save" bug. Checking that the replica has caught up (or, in production, comparing row versions) closes that window.',
      skills: ['consistency', 'caching'],
    }),
  ]
);

export default module_('scaling-reads', 'Scaling Reads', [loadBalancing, replicasCaches]);
