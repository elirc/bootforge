import { lesson, codeEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// ---------- Lesson: systems-view (final lesson of the sse-polling module) ----------

const C = 'realtime-events/sse-polling/systems-view';
const SD = 'system-design';

/** Code drill around one exported function. tests: [[name, code], ...] */
function cx({ slug, title, prompt, fn, sig, sol, tests, hints, why, difficulty = 2, skills, reviewOf }) {
  return codeEx({
    slug,
    title,
    prompt,
    difficulty,
    starter: `export function ${sig} {\n  // your code here\n}\n`,
    solution: sol,
    tests: tests.map(([name, c]) => ({
      name,
      code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n${c}`,
    })),
    hints,
    explanation: why,
    skills,
    ...(reviewOf ? { reviewOf } : {}),
  });
}

const FNV_PROMPT =
  'Use the numeric FNV-1a hash: start with `h = 0x811c9dc5`, and for each char code c do `h ^= c; h = Math.imul(h, 0x01000193) >>> 0`.';

const RANGE_RULE =
  'Range assignment: sort consumer ids with the default string sort. With P partitions and C consumers, each consumer gets `Math.floor(P / C)` contiguous partitions, and the first `P % C` consumers (in sorted order) get one extra. Partitions are handed out in ascending order.';

const EXPLANATION = `
## From one broker to a distributed log

In this course you built an in-process broker (\`broker-challenge\`), job queues with retries and idempotency (\`job-queue-challenge\`, \`worker-pool-challenge\`), and fan-out with backpressure (\`broadcaster-challenge\`). Systems such as Kafka, Redpanda, Kinesis and Pulsar run the same ideas across many machines. The vocabulary changes in a few important ways:

- A **topic** is split into **partitions**. Each partition is an append-only log, and every record gets an increasing **offset**.
- A record's **key** chooses its partition (\`hash(key) % partitions\`). Ordering is guaranteed **only within a partition**, so everything that must stay in order (all events for one order, one chat room, one user) has to share a key.
- A **consumer group** shares the work. Each partition is read by exactly one member of the group, so the group's parallelism is capped by the number of partitions. A sixth consumer on a five-partition topic sits idle.
- Consumers **commit offsets** to record their progress. When a member joins or leaves, partitions are **rebalanced**, and the new owner starts from the last *committed* offset.

> As in the rest of this course, everything here is a **deterministic simulation**: arrays as partitions, objects as consumers, no network. Real brokers add replication and persistence, but the offset arithmetic is identical.

### Worked example: when you commit decides the guarantee

\`\`\`js
function run(records, mode, crashAt) {
  const processed = [];
  let committed = 0;
  for (let i = 0; i < records.length; i++) {
    if (mode === 'before') { committed = i + 1; if (i === crashAt) break; processed.push(records[i]); }
    else { processed.push(records[i]); if (i === crashAt) break; committed = i + 1; }
  }
  for (let i = committed; i < records.length; i++) processed.push(records[i]); // restart
  return processed;
}
run(['a', 'b', 'c'], 'before', 1); // ['a', 'c']        b is lost:      at-most-once
run(['a', 'b', 'c'], 'after', 1);  // ['a', 'b', 'b', 'c'] b is repeated: at-least-once
\`\`\`

Line by line: in \`'before'\` mode the offset is committed and then the process crashes before handling \`b\`. The restart begins after \`b\`, so \`b\` is never processed. In \`'after'\` mode \`b\` is handled, the crash hits before the commit, and the restart processes \`b\` again. There is no third ordering of "process" and "commit" that avoids both, because they are two separate actions on two separate systems.

### "Exactly once" is a property you build

Brokers that advertise exactly-once mean something narrower, such as transactions *within* the broker. End to end, the practical recipe is **at-least-once delivery plus an idempotent consumer**: dedupe by message id (\`idempotent-handler\`, \`dedupe-window\`), or store the last applied offset in the *same* transaction as the effect (\`apply-payment-once\`). Duplicates still arrive. They just have no effect the second time.

### Common mistakes

- **Random or missing keys.** Events for one order spread across partitions and are consumed out of order.
- **More consumers than partitions.** The extra consumers do nothing. Plan the partition count for peak parallelism.
- **One hot key.** A single celebrity chat room puts all its traffic on one partition. Per-key ordering and perfect balance pull against each other.
- **Ignoring consumer lag.** Lag (end offset minus committed offset) is the most important metric for a stream consumer. A growing lag means you are falling behind.
- **Non-idempotent side effects** such as emails or charges in an at-least-once consumer.
`;

const drillsList = [
  cx({
    slug: 'partition-for',
    title: 'Choose a partition from a key',
    fn: 'partitionFor',
    sig: 'partitionFor(key, partitions)',
    prompt: `Export \`partitionFor(key, partitions)\` returning \`fnv1a(key) % partitions\`. ${FNV_PROMPT} Every producer must compute the same partition for the same key, so the hash must be deterministic.`,
    sol: code`
      export function partitionFor(key, partitions) {
        let h = 0x811c9dc5;
        for (let i = 0; i < key.length; i++) {
          h ^= key.charCodeAt(i);
          h = Math.imul(h, 0x01000193) >>> 0;
        }
        return h % partitions;
      }
    `,
    tests: [
      ['known keys', "assert.equal(mod.partitionFor('user-1', 3), 1); assert.equal(mod.partitionFor('user-3', 3), 2); assert.equal(mod.partitionFor('order-42', 6), 2); assert.equal(mod.partitionFor('user-1', 6), 4);"],
      ['same key, same partition; empty key', "assert.equal(mod.partitionFor('order-43', 3), mod.partitionFor('order-43', 3)); assert.equal(mod.partitionFor('', 3), 1);"],
      ['stays in range', "for (let i = 0; i < 200; i++) { const p = mod.partitionFor('k' + i, 7); assert.ok(Number.isInteger(p) && p >= 0 && p < 7); }"],
    ],
    hints: ['`>>> 0` keeps the hash unsigned, so the remainder is never negative.'],
    why: 'Key-based partitioning is what gives per-key ordering: every event for order-42 lands in the same partition and is read in append order. Hashing (rather than, say, a round-robin counter) lets independent producers agree without coordination. The cost is that changing the partition count remaps keys, which is why partition counts are chosen generously up front.',
    skills: [SD, 'partitioning'],
  }),
  cx({
    slug: 'partitioned-log',
    title: 'A partitioned append-only log',
    fn: 'createPartitionedLog',
    sig: 'createPartitionedLog(partitions, partitionFor)',
    prompt: code`
      Export \`createPartitionedLog(partitions, partitionFor)\` returning \`{ append(key, value), read(partition, fromOffset, max), endOffsets() }\`. \`partitionFor(key, partitions)\` is injected.
      - \`append\` adds \`{ offset, key, value }\` to the chosen partition, with offsets counting from 0 *per partition*, and returns \`{ partition, offset }\`.
      - \`read\` returns up to \`max\` records from that partition starting at \`fromOffset\` (copies, oldest first). Reading past the end returns \`[]\`.
      - \`endOffsets()\` returns an array with each partition's next offset (its length).
    `,
    sol: code`
      export function createPartitionedLog(partitions, partitionFor) {
        const logs = Array.from({ length: partitions }, () => []);
        return {
          append(key, value) {
            const partition = partitionFor(key, partitions);
            const offset = logs[partition].length;
            logs[partition].push({ offset, key, value });
            return { partition, offset };
          },
          read(partition, fromOffset, max) {
            return logs[partition].slice(fromOffset, fromOffset + max).map((r) => ({ ...r }));
          },
          endOffsets: () => logs.map((l) => l.length),
        };
      }
    `,
    tests: [
      ['offsets are per partition', "const log = mod.createPartitionedLog(2, (k) => (k.startsWith('a') ? 0 : 1)); assert.deepStrictEqual(log.append('a1', 'x'), { partition: 0, offset: 0 }); assert.deepStrictEqual(log.append('b1', 'y'), { partition: 1, offset: 0 }); assert.deepStrictEqual(log.append('a2', 'z'), { partition: 0, offset: 1 }); assert.deepStrictEqual(log.endOffsets(), [2, 1]);"],
      ['read windows', "const log = mod.createPartitionedLog(1, () => 0); ['a', 'b', 'c', 'd'].forEach((v) => log.append('k', v)); assert.deepStrictEqual(log.read(0, 1, 2).map((r) => r.value), ['b', 'c']); assert.deepStrictEqual(log.read(0, 3, 10), [{ offset: 3, key: 'k', value: 'd' }]); assert.deepStrictEqual(log.read(0, 9, 5), []);"],
      ['reads are copies', "const log = mod.createPartitionedLog(1, () => 0); log.append('k', 1); log.read(0, 0, 1)[0].value = 99; assert.equal(log.read(0, 0, 1)[0].value, 1);"],
    ],
    hints: ['Use one array per partition. The offset of a new record is the array length before the push.'],
    why: 'Unlike the job queues earlier in this course, a log does not delete a record when it is read. Consumers just remember an offset. That lets many independent consumer groups read the same events at their own pace, and lets a consumer rewind and replay history after a bug fix. Offsets are per partition, which is why "ordering" is also per partition.',
    skills: [SD, 'event-driven'],
  }),
  cx({
    slug: 'assign-partitions',
    title: 'Range assignment in a consumer group',
    fn: 'assignPartitions',
    sig: 'assignPartitions(partitions, consumers)',
    prompt: `Export \`assignPartitions(partitions, consumers)\` returning an object mapping each consumer id to its array of partition numbers. ${RANGE_RULE} Consumers left without partitions get \`[]\`. Do not mutate \`consumers\`.`,
    sol: code`
      export function assignPartitions(partitions, consumers) {
        const sorted = [...consumers].sort();
        const out = {};
        const base = Math.floor(partitions / sorted.length);
        const extra = partitions % sorted.length;
        let next = 0;
        sorted.forEach((c, i) => {
          const n = base + (i < extra ? 1 : 0);
          out[c] = Array.from({ length: n }, (_, j) => next + j);
          next += n;
        });
        return out;
      }
    `,
    tests: [
      ['even and uneven splits', "assert.deepStrictEqual(mod.assignPartitions(6, ['c2', 'c1', 'c3']), { c1: [0, 1], c2: [2, 3], c3: [4, 5] }); assert.deepStrictEqual(mod.assignPartitions(5, ['b', 'a']), { a: [0, 1, 2], b: [3, 4] });"],
      ['more consumers than partitions', "assert.deepStrictEqual(mod.assignPartitions(2, ['x', 'y', 'z']), { x: [0], y: [1], z: [] });"],
      ['input not mutated', "const cs = ['b', 'a']; mod.assignPartitions(4, cs); assert.deepStrictEqual(cs, ['b', 'a']);"],
    ],
    hints: ['Sort a copy, then walk it with a running `next` partition counter.'],
    why: 'Every member must compute the same assignment, so the rule depends only on sorted ids and the partition count. The third test shows the scaling ceiling: with 2 partitions, a third consumer gets nothing. To scale a consumer group beyond its partition count you have to repartition, which remaps keys, so partition counts are a capacity decision made early.',
    skills: [SD, 'scalability'],
  }),
  cx({
    slug: 'consumer-lag',
    title: 'Consumer lag per partition',
    fn: 'consumerLag',
    sig: 'consumerLag(endOffsets, committed)',
    prompt: 'Export `consumerLag(endOffsets, committed)`. `endOffsets` is an array of each partition\'s next offset. `committed` is an object from partition number (as a key) to the group\'s committed offset, and a missing partition counts as 0. Return `{ perPartition, total, worst }`: `perPartition` is an array of `end - committed`, `total` is their sum, and `worst` is the partition index with the largest lag (the lowest index on ties, or `null` when every lag is 0).',
    sol: code`
      export function consumerLag(endOffsets, committed) {
        const perPartition = endOffsets.map((end, p) => end - (committed[p] ?? 0));
        const total = perPartition.reduce((a, b) => a + b, 0);
        let worst = null;
        perPartition.forEach((lag, p) => {
          if (lag > 0 && (worst === null || lag > perPartition[worst])) worst = p;
        });
        return { perPartition, total, worst };
      }
    `,
    tests: [
      ['lag per partition', "assert.deepStrictEqual(mod.consumerLag([100, 250, 80], { 0: 100, 1: 50, 2: 70 }), { perPartition: [0, 200, 10], total: 210, worst: 1 });"],
      ['missing commits count from zero; ties pick lowest', "assert.deepStrictEqual(mod.consumerLag([5, 5], {}), { perPartition: [5, 5], total: 10, worst: 0 });"],
      ['caught up', "assert.deepStrictEqual(mod.consumerLag([3, 4], { 0: 3, 1: 4 }), { perPartition: [0, 0], total: 0, worst: null });"],
    ],
    hints: ['`committed[p] ?? 0` handles partitions that were never committed.'],
    why: 'Lag answers "how far behind is this consumer group", in messages. Reporting the worst partition matters because total lag can look healthy while one hot or stuck partition falls hours behind. Alerting on lag that keeps growing, rather than on any non-zero lag, separates a backlog that is draining from one that never will.',
    skills: [SD, 'observability'],
  }),
  cx({
    slug: 'commit-timing',
    title: 'Simulate a crash under each commit strategy',
    fn: 'simulateCrash',
    sig: 'simulateCrash(records, mode, crashAt)',
    prompt: code`
      Export \`simulateCrash(records, mode, crashAt)\` returning every record processed across a crash and a restart, in order. Start with \`committed = 0\`.
      - First run, for each index i from 0: in mode \`'before'\`, set \`committed = i + 1\`, then if \`i === crashAt\` stop (crash), otherwise process \`records[i]\`. In mode \`'after'\`, process \`records[i]\`, then if \`i === crashAt\` stop, otherwise set \`committed = i + 1\`.
      - Restart: process every record from index \`committed\` to the end.
      - If \`crashAt\` is \`-1\`, there is no crash: the first run completes and the restart processes nothing new.
    `,
    sol: code`
      export function simulateCrash(records, mode, crashAt) {
        const processed = [];
        let committed = 0;
        for (let i = 0; i < records.length; i++) {
          if (mode === 'before') {
            committed = i + 1;
            if (i === crashAt) break;
            processed.push(records[i]);
          } else {
            processed.push(records[i]);
            if (i === crashAt) break;
            committed = i + 1;
          }
        }
        for (let i = committed; i < records.length; i++) processed.push(records[i]);
        return processed;
      }
    `,
    tests: [
      ['commit before: at-most-once', "assert.deepStrictEqual(mod.simulateCrash(['a', 'b', 'c', 'd'], 'before', 1), ['a', 'c', 'd']);"],
      ['commit after: at-least-once', "assert.deepStrictEqual(mod.simulateCrash(['a', 'b', 'c', 'd'], 'after', 1), ['a', 'b', 'b', 'c', 'd']);"],
      ['no crash and crash at the end', "assert.deepStrictEqual(mod.simulateCrash(['a', 'b'], 'after', -1), ['a', 'b']); assert.deepStrictEqual(mod.simulateCrash(['a', 'b'], 'before', -1), ['a', 'b']); assert.deepStrictEqual(mod.simulateCrash(['a', 'b'], 'after', 1), ['a', 'b', 'b']); assert.deepStrictEqual(mod.simulateCrash(['a', 'b'], 'before', 0), ['b']);"],
    ],
    hints: ['Write the two branches exactly in the order the prompt lists the steps.', 'The restart loop starts at whatever `committed` was when the first loop stopped.'],
    why: 'This one function shows the whole delivery-guarantee debate. Committing first loses the in-flight record on a crash. Committing after processing replays it. Since you cannot make "process" and "commit" atomic across two systems, real consumers choose at-least-once and make processing idempotent, as the job-queue lessons did with `idempotent-handler`.',
    skills: [SD, 'reliability'],
  }),
  cx({
    slug: 'deduping-consumer',
    title: 'An idempotent consumer with bounded memory',
    fn: 'createDedupingConsumer',
    sig: 'createDedupingConsumer(handler, windowSize)',
    prompt: code`
      \`dedupe-window\` earlier in this course deduplicated by time. A stream consumer that runs for months cannot remember every id it has seen, so it remembers the last \`windowSize\` ids.

      Export \`createDedupingConsumer(handler, windowSize)\` returning \`{ handle(msg) }\`, where \`msg\` has an \`id\`:
      - If \`msg.id\` is among the remembered ids, skip it and return \`false\`.
      - Otherwise call \`handler(msg)\`. Only if it returns without throwing, remember the id and return \`true\`. If it throws, rethrow and do not remember the id.
      - When more than \`windowSize\` ids are remembered, forget the oldest.
    `,
    sol: code`
      export function createDedupingConsumer(handler, windowSize) {
        const seen = new Set();
        return {
          handle(msg) {
            if (seen.has(msg.id)) return false;
            handler(msg);
            seen.add(msg.id);
            if (seen.size > windowSize) seen.delete(seen.values().next().value);
            return true;
          },
        };
      }
    `,
    tests: [
      ['duplicates skipped', "const got = []; const c = mod.createDedupingConsumer((m) => got.push(m.id), 3); assert.equal(c.handle({ id: 'm1' }), true); assert.equal(c.handle({ id: 'm1' }), false); c.handle({ id: 'm2' }); assert.deepStrictEqual(got, ['m1', 'm2']);"],
      ['window forgets the oldest', "const got = []; const c = mod.createDedupingConsumer((m) => got.push(m.id), 2); ['a', 'b', 'c'].forEach((id) => c.handle({ id })); assert.equal(c.handle({ id: 'b' }), false); assert.equal(c.handle({ id: 'a' }), true, 'a fell out of the window'); assert.deepStrictEqual(got, ['a', 'b', 'c', 'a']);"],
      ['failures are not remembered', "let fail = true; const c = mod.createDedupingConsumer(() => { if (fail) throw new Error('smtp down'); }, 5); assert.throws(() => c.handle({ id: 'x' }), /smtp down/); fail = false; assert.equal(c.handle({ id: 'x' }), true);"],
    ],
    hints: ['A Set keeps insertion order, so `seen.values().next().value` is the oldest id.', "Return `false` for an id already in the Set. Otherwise call the handler first; only after it returns, add the id, drop the oldest when `seen.size > windowSize`, and return `true`."],
    why: 'Redeliveries in a log consumer are close together: they come from a crash or rebalance, which replays the last uncommitted batch. A window a few times larger than a batch catches them with constant memory. Remembering an id only after success keeps a failed message retryable. When duplicates can be arbitrarily old, the id or offset has to be stored durably, as the next drill does.',
    skills: [SD, 'idempotency'],
  }),
  cx({
    slug: 'apply-with-offset',
    title: 'Store the offset with the effect',
    fn: 'applyWithOffset',
    sig: 'applyWithOffset(state, record)',
    prompt: code`
      The most robust form of "effectively once" stores the last applied offset *in the same state* as the effect, so they change together. That is \`apply-payment-once\` from Job Queues written as a pure reducer (the same pure-reducer shape as \`room-reducer\` earlier in this course).

      Export \`applyWithOffset(state, record)\`. \`state\` is \`{ balance, applied }\`, where \`applied\` maps partition number to the last applied offset. \`record\` is \`{ partition, offset, amount }\`.
      - If \`record.offset\` is less than or equal to \`applied[record.partition]\`, return the **same** state object (a duplicate).
      - Otherwise return a **new** state with \`balance + amount\` and \`applied[partition] = offset\`. Never mutate the input.
    `,
    sol: code`
      export function applyWithOffset(state, record) {
        const last = state.applied[record.partition];
        if (last !== undefined && record.offset <= last) return state;
        return {
          balance: state.balance + record.amount,
          applied: { ...state.applied, [record.partition]: record.offset },
        };
      }
    `,
    tests: [
      ['applies new records', "const s0 = { balance: 0, applied: {} }; const s1 = mod.applyWithOffset(s0, { partition: 0, offset: 0, amount: 10 }); assert.deepStrictEqual(s1, { balance: 10, applied: { 0: 0 } }); assert.deepStrictEqual(s0, { balance: 0, applied: {} }, 'input not mutated');"],
      ['replays are no-ops', "const recs = [{ partition: 0, offset: 0, amount: 10 }, { partition: 1, offset: 0, amount: 5 }, { partition: 0, offset: 1, amount: 7 }]; const replayed = [...recs, recs[0], recs[2], { partition: 0, offset: 2, amount: 1 }]; const s = replayed.reduce(mod.applyWithOffset, { balance: 0, applied: {} }); assert.deepStrictEqual(s, { balance: 23, applied: { 0: 2, 1: 0 } });"],
      ['duplicate returns the same object', "const s = { balance: 3, applied: { 2: 9 } }; assert.equal(mod.applyWithOffset(s, { partition: 2, offset: 4, amount: 100 }), s);"],
    ],
    hints: ['Compare against `state.applied[record.partition]`, which is undefined for a partition seen for the first time.'],
    why: 'When the offset and the balance live in one row or one transaction, they can never disagree: either both changed or neither did. Replaying a whole partition from the start is then harmless, which makes recovery, rebalances and reprocessing safe. Offsets increase within a partition, so a single number per partition replaces an ever-growing set of seen ids.',
    skills: [SD, 'idempotency'],
  }),
  cx({
    slug: 'backplane',
    title: 'A pub/sub backplane for WebSocket nodes',
    fn: 'createBackplane',
    sig: 'createBackplane()',
    prompt: code`
      \`room-hub\` in this module fanned messages out to rooms inside one server. With many WebSocket servers behind a load balancer, room members are spread across nodes, so a **backplane** (often Redis pub/sub) forwards each room message to the nodes that have members in that room.

      Export \`createBackplane()\` returning \`{ connect(node, userId, room), disconnect(node, userId, room), publish(room, msg) }\`:
      - \`connect\` and \`disconnect\` track which users are in each room on each node. Disconnecting an unknown membership does nothing.
      - \`publish\` returns \`{ nodes, deliveries }\`. \`nodes\` is the sorted list of nodes with at least one member in the room, which is one backplane message per node no matter how many members it has. \`deliveries\` is an array of \`{ node, userId, msg }\`, sorted by node and then by userId.
    `,
    sol: code`
      export function createBackplane() {
        const rooms = new Map(); // room -> Map(node -> Set(userId))
        return {
          connect(node, userId, room) {
            if (!rooms.has(room)) rooms.set(room, new Map());
            const nodes = rooms.get(room);
            if (!nodes.has(node)) nodes.set(node, new Set());
            nodes.get(node).add(userId);
          },
          disconnect(node, userId, room) {
            const users = rooms.get(room)?.get(node);
            if (!users) return;
            users.delete(userId);
            if (users.size === 0) rooms.get(room).delete(node);
          },
          publish(room, msg) {
            const nodes = [...(rooms.get(room) ?? new Map()).keys()].sort();
            const deliveries = [];
            for (const node of nodes) {
              for (const userId of [...rooms.get(room).get(node)].sort()) deliveries.push({ node, userId, msg });
            }
            return { nodes, deliveries };
          },
        };
      }
    `,
    tests: [
      ['one backplane message per interested node', "const bp = mod.createBackplane(); bp.connect('ws-2', 'bob', 'r1'); bp.connect('ws-1', 'ann', 'r1'); bp.connect('ws-1', 'cy', 'r1'); bp.connect('ws-3', 'dee', 'r2'); const out = bp.publish('r1', 'hi'); assert.deepStrictEqual(out.nodes, ['ws-1', 'ws-2']); assert.deepStrictEqual(out.deliveries, [{ node: 'ws-1', userId: 'ann', msg: 'hi' }, { node: 'ws-1', userId: 'cy', msg: 'hi' }, { node: 'ws-2', userId: 'bob', msg: 'hi' }]);"],
      ['disconnect removes empty nodes', "const bp = mod.createBackplane(); bp.connect('a', 'u1', 'r'); bp.connect('b', 'u2', 'r'); bp.disconnect('b', 'u2', 'r'); bp.disconnect('z', 'nobody', 'r'); bp.disconnect('a', 'u1', 'nope'); assert.deepStrictEqual(bp.publish('r', 1).nodes, ['a']);"],
      ['unknown room', "assert.deepStrictEqual(mod.createBackplane().publish('ghost', 'x'), { nodes: [], deliveries: [] });"],
    ],
    hints: ['Nest Maps: room to (node to Set of users).', 'Delete a node from a room when its last user leaves, so publish does not notify it.'],
    why: 'Horizontal scaling of WebSocket servers breaks the simple in-memory room: the sender\'s server does not hold every recipient\'s socket. Routing by room-to-node membership keeps backplane traffic proportional to the number of interested nodes, not to the number of servers or members. It is the broker-challenge topic routing again, with servers as the subscribers.',
    skills: [SD, 'scalability'],
  }),
  cx({
    slug: 'consumers-needed',
    title: 'How many consumers does the group need?',
    fn: 'consumersNeeded',
    sig: 'consumersNeeded({ ratePerSec, perConsumerRate, partitions })',
    prompt: 'Export `consumersNeeded({ ratePerSec, perConsumerRate, partitions })`. The group needs `Math.ceil(ratePerSec / perConsumerRate)` consumers to keep up (at least 1). It can use at most `partitions` of them. Return `{ consumers, partitionBound }`, where `consumers` is the useful number (the need, capped at `partitions`) and `partitionBound` is `true` when the need exceeds the partition count, meaning the topic must be repartitioned (or the handler made faster) to keep up.',
    sol: code`
      export function consumersNeeded({ ratePerSec, perConsumerRate, partitions }) {
        const need = Math.max(1, Math.ceil(ratePerSec / perConsumerRate));
        return { consumers: Math.min(need, partitions), partitionBound: need > partitions };
      }
    `,
    tests: [
      ['fits', 'assert.deepStrictEqual(mod.consumersNeeded({ ratePerSec: 4500, perConsumerRate: 1000, partitions: 12 }), { consumers: 5, partitionBound: false });'],
      ['partition bound', 'assert.deepStrictEqual(mod.consumersNeeded({ ratePerSec: 20000, perConsumerRate: 1000, partitions: 12 }), { consumers: 12, partitionBound: true });'],
      ['at least one, exact fit', 'assert.deepStrictEqual(mod.consumersNeeded({ ratePerSec: 0, perConsumerRate: 500, partitions: 3 }), { consumers: 1, partitionBound: false }); assert.deepStrictEqual(mod.consumersNeeded({ ratePerSec: 3000, perConsumerRate: 1000, partitions: 3 }), { consumers: 3, partitionBound: false });'],
    ],
    hints: ['Compute the raw need first, then cap it.'],
    why: 'Back-of-envelope sizing for a stream: throughput per consumer times consumers must exceed the produce rate, or lag grows forever. Partitions cap the useful consumer count, so a topic created with 12 partitions cannot be consumed faster than 12 consumers allow. That is why teams choose partition counts for future peak load, not today\'s.',
    skills: [SD, 'capacity-estimation'],
  }),
  cx({
    slug: 'hot-partitions',
    title: 'Detect hot partitions',
    fn: 'hotPartitions',
    sig: 'hotPartitions(counts, factor)',
    prompt: 'Export `hotPartitions(counts, factor)`. `counts` is an array of messages per partition in some window. Return the indexes (ascending) of partitions whose count is strictly greater than `factor` times the mean count. Return `[]` for an empty array or when every count is 0.',
    sol: code`
      export function hotPartitions(counts, factor) {
        if (counts.length === 0) return [];
        const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
        if (mean === 0) return [];
        return counts.flatMap((c, i) => (c > factor * mean ? [i] : []));
      }
    `,
    tests: [
      ['one hot partition', 'assert.deepStrictEqual(mod.hotPartitions([100, 120, 900, 80], 2), [2]);'],
      ['strictly greater, several', 'assert.deepStrictEqual(mod.hotPartitions([10, 10, 10, 10], 1), []); assert.deepStrictEqual(mod.hotPartitions([50, 0, 50, 0], 1.5), [0, 2]);'],
      ['empty and silent', 'assert.deepStrictEqual(mod.hotPartitions([], 2), []); assert.deepStrictEqual(mod.hotPartitions([0, 0], 2), []);'],
    ],
    hints: ['Compute the mean once, then compare each count against `factor * mean`.', "Return `[]` for an empty array or a mean of 0. Otherwise collect each index `i` with `counts[i] > factor * mean`, which is already ascending."],
    why: 'Key-based partitioning balances load only if keys are evenly busy. One celebrity room or one bulk-importing tenant puts its entire load on one partition, and its single consumer falls behind while the others idle. Detecting the skew is the first step. Fixes include salting the hot key (giving up its ordering) or giving that tenant its own topic.',
    skills: [SD, 'partitioning'],
  }),
  cx({
    slug: 'compact-log',
    title: 'Log compaction',
    fn: 'compact',
    sig: 'compact(records)',
    prompt: 'A **compacted** topic keeps only the latest record per key, so a new consumer can rebuild current state without replaying all of history. Export `compact(records)`, where records are `{ offset, key, value }` in offset order. Keep only the last record for each key, and drop keys whose last record has `value === null` (a tombstone, meaning "deleted"). Return the survivors in ascending offset order, without mutating the input.',
    sol: code`
      export function compact(records) {
        const last = new Map();
        for (const r of records) last.set(r.key, r);
        return [...last.values()].filter((r) => r.value !== null).sort((a, b) => a.offset - b.offset);
      }
    `,
    tests: [
      ['latest per key, in offset order', "const recs = [{ offset: 0, key: 'u1', value: 'Ann' }, { offset: 1, key: 'u2', value: 'Bob' }, { offset: 2, key: 'u1', value: 'Anna' }, { offset: 3, key: 'u3', value: 'Cy' }]; assert.deepStrictEqual(mod.compact(recs), [{ offset: 1, key: 'u2', value: 'Bob' }, { offset: 2, key: 'u1', value: 'Anna' }, { offset: 3, key: 'u3', value: 'Cy' }]); assert.equal(recs.length, 4);"],
      ['tombstones delete', "assert.deepStrictEqual(mod.compact([{ offset: 0, key: 'a', value: 1 }, { offset: 1, key: 'a', value: null }, { offset: 2, key: 'b', value: 2 }]), [{ offset: 2, key: 'b', value: 2 }]); assert.deepStrictEqual(mod.compact([]), []);"],
      ["a key deleted and then written again survives with its new value", "assert.deepStrictEqual(mod.compact([{ offset: 1, key: 'a', value: 1 }, { offset: 2, key: 'a', value: null }, { offset: 3, key: 'b', value: 2 }, { offset: 4, key: 'a', value: 3 }]), [{ offset: 3, key: 'b', value: 2 }, { offset: 4, key: 'a', value: 3 }]); assert.deepStrictEqual(mod.compact([]), []);"],
    ],
    hints: ['A Map assignment keeps the last record per key. Then filter tombstones and sort by offset.', "`const last = new Map(); for (const r of records) last.set(r.key, r);` then `[...last.values()].filter((r) => r.value !== null).sort((a, b) => a.offset - b.offset)`."],
    why: 'Compaction turns an event log into a durable snapshot of current state: user profiles, feature flags, or the presence map from `apply-presence`. Offsets stay unchanged, so consumers can still track progress. Tombstones are how a delete is expressed in an append-only system, since you cannot remove a record, only supersede it.',
    skills: [SD, 'event-driven'],
  }),
];

const groupChallenge = codeEx({
  slug: 'consumer-group-challenge',
  title: 'Challenge: a consumer group with rebalances and commits',
  difficulty: 3,
  prompt: code`
    Simulate a consumer group reading a partitioned log, and observe at-least-once delivery happen across a rebalance.

    Export \`createConsumerGroup(partitions)\`, where \`partitions\` is an array of arrays of values (partition p's record at offset i is \`partitions[p][i]\`). Return \`{ join(id), leave(id), assignment(id), poll(id, max), commit(id), lag() }\`:
    - **Rebalance** on every \`join\` and \`leave\`: recompute the assignment for the current members. ${RANGE_RULE} Then reset *every* partition's read position to its committed offset (uncommitted progress is lost, as when partitions move to a new owner). Committed offsets start at 0.
    - \`assignment(id)\` returns that member's partitions (\`[]\` if it is not a member).
    - \`poll(id, max)\` returns up to \`max\` records \`{ partition, offset, value }\` from the member's partitions, visiting them in ascending order and reading each from its current position until \`max\` is reached. It advances the positions. Non-members get \`[]\`.
    - \`commit(id)\` sets the committed offset of each of the member's partitions to its current position.
    - \`lag()\` returns the total over all partitions of \`length - committed\`.
  `,
  starter: 'export function createConsumerGroup(partitions) {\n  // your code here\n}\n',
  solution: code`
    export function createConsumerGroup(partitions) {
      const members = new Set();
      const committed = partitions.map(() => 0);
      let position = partitions.map(() => 0);
      let owners = {};

      function rebalance() {
        const sorted = [...members].sort();
        owners = {};
        const base = sorted.length ? Math.floor(partitions.length / sorted.length) : 0;
        const extra = sorted.length ? partitions.length % sorted.length : 0;
        let next = 0;
        sorted.forEach((c, i) => {
          const n = base + (i < extra ? 1 : 0);
          owners[c] = Array.from({ length: n }, (_, j) => next + j);
          next += n;
        });
        position = [...committed];
      }

      return {
        join(id) {
          members.add(id);
          rebalance();
        },
        leave(id) {
          members.delete(id);
          rebalance();
        },
        assignment: (id) => [...(owners[id] ?? [])],
        poll(id, max) {
          const out = [];
          for (const p of owners[id] ?? []) {
            while (out.length < max && position[p] < partitions[p].length) {
              out.push({ partition: p, offset: position[p], value: partitions[p][position[p]] });
              position[p]++;
            }
          }
          return out;
        },
        commit(id) {
          for (const p of owners[id] ?? []) committed[p] = position[p];
        },
        lag: () => partitions.reduce((sum, recs, p) => sum + recs.length - committed[p], 0),
      };
    }
  `,
  tests: [
    { name: 'single member reads everything in partition order', code: "assert.equal(typeof mod.createConsumerGroup, 'function', 'export createConsumerGroup'); const g = mod.createConsumerGroup([['a0', 'a1', 'a2'], ['b0', 'b1']]); g.join('c1'); assert.deepStrictEqual(g.assignment('c1'), [0, 1]); assert.deepStrictEqual(g.poll('c1', 4).map((r) => r.value), ['a0', 'a1', 'a2', 'b0']); assert.deepStrictEqual(g.poll('c1', 4), [{ partition: 1, offset: 1, value: 'b1' }]); assert.deepStrictEqual(g.poll('c1', 4), []); assert.equal(g.lag(), 5); g.commit('c1'); assert.equal(g.lag(), 0);" },
    { name: 'rebalance redelivers uncommitted records', code: "const g = mod.createConsumerGroup([['a0', 'a1', 'a2'], ['b0', 'b1']]); g.join('c1'); g.poll('c1', 3); g.commit('c1'); assert.deepStrictEqual(g.poll('c1', 10).map((r) => r.value), ['b0', 'b1']); g.join('c2'); assert.deepStrictEqual(g.assignment('c1'), [0]); assert.deepStrictEqual(g.assignment('c2'), [1]); assert.deepStrictEqual(g.poll('c2', 10).map((r) => r.value), ['b0', 'b1'], 'b0 and b1 were never committed'); assert.deepStrictEqual(g.poll('c1', 10), []); assert.equal(g.lag(), 2);" },
    { name: 'leave hands partitions back', code: "const g = mod.createConsumerGroup([['x'], ['y'], ['z']]); g.join('b'); g.join('a'); g.join('c'); assert.deepStrictEqual([g.assignment('a'), g.assignment('b'), g.assignment('c')], [[0], [1], [2]]); assert.deepStrictEqual(g.poll('b', 5).map((r) => r.value), ['y']); g.commit('b'); g.leave('b'); assert.deepStrictEqual(g.assignment('a'), [0, 1]); assert.deepStrictEqual(g.assignment('c'), [2]); assert.deepStrictEqual(g.assignment('b'), []); assert.deepStrictEqual(g.poll('a', 5).map((r) => r.value), ['x'], 'partition 1 resumes after its committed offset'); assert.deepStrictEqual(g.poll('b', 5), []);" },
    { name: 'idle members and uneven splits', code: "const g = mod.createConsumerGroup([['p0'], ['p1']]); ['m1', 'm2', 'm3'].forEach((m) => g.join(m)); assert.deepStrictEqual(g.assignment('m3'), []); assert.deepStrictEqual(g.poll('m3', 5), []); const h = mod.createConsumerGroup([[1], [2], [3], [4], [5]]); h.join('y'); h.join('x'); assert.deepStrictEqual(h.assignment('x'), [0, 1, 2]); assert.deepStrictEqual(h.assignment('y'), [3, 4]);" },
    { name: 'a rebalance resets positions even for partitions that stay put', code: "const g = mod.createConsumerGroup([['a0', 'a1'], ['b0']]); g.join('c1'); g.join('c2'); assert.deepStrictEqual(g.poll('c1', 1).map((r) => r.value), ['a0']); g.join('c0'); assert.deepStrictEqual(g.assignment('c0'), [0]); assert.deepStrictEqual(g.poll('c0', 5).map((r) => r.value), ['a0', 'a1']); assert.equal(g.lag(), 3);" },
  ],
  hints: [
    'Keep `committed` and `position` arrays indexed by partition, plus an `owners` object from member id to partitions.',
    'Write one `rebalance()` helper that recomputes `owners` with the range rule and copies `committed` into `position`.',
    'In `poll`, loop over the member\'s partitions in order, and inside each one loop while you are under `max` and not at the end.',
  ],
  explanation:
    'This is the core of how Kafka-style consumer groups behave, reduced to arrays. Range assignment spreads partitions over members, and the partition count caps useful parallelism, as the idle m3 shows. The second test is the lesson in one line: records polled but not committed come back to the next owner after a rebalance. Real consumers see this duplication on every deploy and every crash, so the handler must be idempotent (dedupe by id, or store offsets with the effect). Lag measured from committed offsets is the honest progress metric, because position alone can be lost.',
  skills: [SD, 'event-driven'],
});

const redelivery = cx({
  slug: 'redelivery-exposure',
  title: 'Which records will be delivered twice?',
  fn: 'redeliveryExposure',
  sig: 'redeliveryExposure(positions, committed)',
  reviewOf: `${C}/consumer-group-challenge`,
  prompt: code`
    During an incident review you need to know which records a deploy (which forces a rebalance) will deliver a second time. In the consumer-group challenge, a rebalance resets every partition's position to its committed offset, so everything between the two is redelivered.

    Export \`redeliveryExposure(positions, committed)\`. Both are arrays indexed by partition. Return \`{ ranges, total }\`, where \`ranges\` lists \`{ partition, from, to }\` (to exclusive) for every partition whose position is ahead of its committed offset, in partition order, and \`total\` is the number of records in those ranges.
  `,
  sol: code`
    export function redeliveryExposure(positions, committed) {
      const ranges = [];
      let total = 0;
      positions.forEach((pos, p) => {
        const from = committed[p] ?? 0;
        if (pos > from) {
          ranges.push({ partition: p, from, to: pos });
          total += pos - from;
        }
      });
      return { ranges, total };
    }
  `,
  tests: [
    ['uncommitted windows', 'assert.deepStrictEqual(mod.redeliveryExposure([120, 40, 7], [100, 40, 0]), { ranges: [{ partition: 0, from: 100, to: 120 }, { partition: 2, from: 0, to: 7 }], total: 27 });'],
    ['fully committed', 'assert.deepStrictEqual(mod.redeliveryExposure([5, 5], [5, 5]), { ranges: [], total: 0 }); assert.deepStrictEqual(mod.redeliveryExposure([], []), { ranges: [], total: 0 });'],
    ['missing committed entries count as 0', 'assert.deepStrictEqual(mod.redeliveryExposure([3], []), { ranges: [{ partition: 0, from: 0, to: 3 }], total: 3 });'],
  ],
  hints: ['For each partition, compare its position with its committed offset (defaulting to 0).', "Records from the committed offset (inclusive) up to the position (exclusive) are delivered again. A partition with no commit starts at 0, and a partition whose position equals its commit adds nothing."],
  why: 'The gap between position and committed offset is exactly the at-least-once duplicate window. Committing more often shrinks it, at the cost of more commit traffic, but it never reaches zero. That is why this number guides how often to commit, while correctness still comes from idempotent handlers.',
  skills: [SD, 'reliability'],
});

const review = writtenEx({
  slug: 'review-notification-pipeline',
  title: 'Design review: an order-notification pipeline',
  difficulty: 2,
  format: 'pr-review',
  skills: [SD, 'event-driven'],
  prompt: code`
    A team proposes this pipeline for order notifications. Order events are published to a topic \`order-events\` with **3 partitions**. The producer sets the record key to a fresh random UUID "for even load". A consumer group of **10 instances** handles the events. Each instance auto-commits offsets every 5 seconds, *independently of processing*. For each \`OrderShipped\` event it sends an email through an SMTP provider and increments a "shipped" counter in Redis. Events for one order (Placed, Paid, Shipped, Cancelled) must be shown to customers in order.

    Review this design using this lesson's ideas: partitions, keys, consumer groups, commit timing and idempotency. Name concrete failure scenarios and specific fixes.
  `,
  starter: 'Failure scenarios:\n\nRoot causes:\n\nChanges:\n\nMetrics and alerts:\n',
  rubric: [
    { id: 'key-ordering', label: 'Explains that random keys spread one order\'s events across partitions, so Shipped can be processed before Paid or after Cancelled, and proposes keying by order id.' },
    { id: 'idle-consumers', label: 'Notes that only 3 of the 10 consumers can be assigned partitions, and proposes more partitions (sized for peak throughput) or fewer instances.' },
    { id: 'commit-semantics', label: 'Identifies that time-based auto-commit independent of processing can lose events (commit before processing finishes) or duplicate them (crash before the next commit), and proposes committing after processing.' },
    { id: 'idempotent-effects', label: 'Points out that the email and the counter increment are not idempotent under redelivery, and proposes dedupe by event id or storing the processed offset or id with the effect.' },
    { id: 'lag-monitoring', label: 'Proposes monitoring consumer lag per partition (and redelivery or duplicate counts), with alerts on growing lag.' },
  ],
  solution:
    'Ordering: keying by a random UUID sends each event of one order to an arbitrary partition. Ordering only holds within a partition, so OrderShipped can be consumed before OrderPaid, or an email can go out after OrderCancelled. Key by orderId, so all of an order\'s events share a partition and are read in append order. Parallelism: with 3 partitions, range assignment gives partitions to only 3 of the 10 instances, and the other 7 sit idle (they only help as failover). Size partitions for peak throughput (for example 12 to 24) or run 3 instances. Commit timing: auto-commit every 5 seconds regardless of processing is at-most-once and at-least-once at the same time. A commit can fire while an email is still in flight, and if the process then crashes, that event is skipped. A crash after processing but before the next commit replays up to 5 seconds of events, re-sending emails and double-incrementing the counter. Commit after processing a batch instead. Idempotency: assume duplicates (every deploy triggers a rebalance). Record processed event ids, or per-partition offsets, in a store in the same transaction as the counter update. Send emails with a provider idempotency key derived from the event id, or record "email sent for event X" before acknowledging. A Redis INCR is not idempotent, so derive counts from a set of event ids or from offsets stored with the counter. Monitoring: alert on consumer lag per partition (worst partition and growth rate), on rebalances and on duplicate-skip counts, and route poison messages to a dead-letter topic as in the job-queue lessons.',
  hints: ['Draw where each event of one order lands.', 'Replay the last 5 seconds after a crash and list every side effect.'],
  explanation:
    'Most streaming bugs come from the gap between what people assume ("events arrive in order, exactly once") and what the log guarantees (per-partition order, at-least-once). Key choice decides ordering, partition count decides parallelism, commit timing decides whether you lose or duplicate, and idempotent effects make duplicates harmless. Lag is how you find out which of these is hurting you in production.',
});

export default lesson('systems-view', 'Systems view: events and real-time at scale', EXPLANATION, [
  quiz({
    slug: 'quiz-exactly-once',
    prompt: 'A vendor says its queue delivers "exactly once". Your consumer charges a card for each message. What should you still do?',
    options: [
      'Make the consumer idempotent (dedupe by message id or store offsets with the effect), because a crash between the charge and the acknowledgement still causes redelivery',
      'Nothing. Exactly-once delivery means duplicates cannot happen.',
      'Commit offsets before charging, so the charge cannot repeat',
      'Use more partitions, which removes duplicates',
    ],
    answer: 0,
    hints: ['Where does the charge happen, inside the broker or outside it?'],
    skills: [SD, 'idempotency'],
    explanation:
      'Broker exactly-once features cover the broker\'s own reads and writes. A side effect in an external system (a card network, an email provider) happens outside that transaction, so a crash after the effect but before the acknowledgement redelivers the message. Committing first avoids the duplicate only by risking a lost charge. Idempotent consumers are how real systems get effectively-once results.',
  }),
  quiz({
    slug: 'quiz-ordering-key',
    prompt: 'Chat messages must appear in order within each room, and the system has thousands of rooms. What should the partition key be?',
    options: ['The room id', 'A random id, for even load', 'The sender\'s user id', 'No key: use a single partition for everything'],
    answer: 0,
    hints: ['Ordering holds only within one partition.'],
    skills: [SD, 'partitioning'],
    explanation:
      'All messages in a room must share a partition to be read in order, so the key is the room id. Thousands of rooms still spread load across partitions. A random key breaks ordering, the sender id orders each sender but not the room, and a single partition orders everything but cannot scale past one consumer.',
  }),
  quiz({
    slug: 'quiz-idle-consumers',
    prompt: 'A topic has 4 partitions and its consumer group runs 6 instances. Lag is growing. What happens if you add 4 more instances?',
    options: [
      'Nothing improves. At most 4 instances can own partitions, and the rest sit idle until partitions are added.',
      'Throughput rises by about 66%',
      'Each partition is split between the extra instances automatically, so all five instances share the work',
      'Lag resets to zero',
    ],
    answer: 0,
    hints: ['Think of the `assignPartitions` drill with more consumers than partitions.'],
    skills: [SD, 'scalability'],
    explanation:
      'Within a group, each partition has exactly one owner, so parallelism is capped at the partition count. Two of the six instances are already idle. To scale out you need more partitions (which remaps keys) or a faster handler.',
  }),
  quiz({
    slug: 'quiz-commit-before',
    prompt: 'A consumer commits each offset *before* processing the record. The process crashes mid-processing. What happens to that record?',
    options: [
      'It is lost. The restart begins after the committed offset (at-most-once).',
      'It is processed twice (at-least-once)',
      'It is processed exactly once',
      'The broker detects the crash and redelivers it anyway, because commits are per message',
    ],
    answer: 0,
    hints: ['See the `simulateCrash` drill in mode "before".'],
    skills: [SD, 'reliability'],
    explanation:
      'The committed offset already points past the record, so the restarted consumer never sees it. That is at-most-once, which is acceptable for metrics sampling but not for payments. Committing after processing flips the failure into a duplicate, which idempotency can neutralize.',
  }),
  outputEx({
    slug: 'output-range-assign',
    difficulty: 2,
    code: code`
      function assign(partitions, consumers) {
        const sorted = [...consumers].sort();
        const base = Math.floor(partitions / sorted.length);
        const extra = partitions % sorted.length;
        let next = 0;
        return sorted.map((c, i) => {
          const n = base + (i < extra ? 1 : 0);
          const ps = Array.from({ length: n }, (_, j) => next + j);
          next += n;
          return c + ':[' + ps.join(',') + ']';
        }).join(' ');
      }
      console.log(assign(7, ['w2', 'w1', 'w3']));
      console.log(assign(3, ['w1', 'w2', 'w3', 'w4']));
    `,
    hints: ['7 = 3 x 2 + 1, so the first consumer in sorted order gets one extra.'],
    skills: [SD, 'scalability'],
    explanation:
      'Sorting gives w1, w2, w3. Seven partitions over three consumers is 2 each with 1 left over, so w1 gets [0,1,2], w2 gets [3,4] and w3 gets [5,6]. With 3 partitions and 4 consumers, the base is 0 and the first three get one each, so w4 gets nothing. That idle member is the parallelism cap in action.',
  }),
  outputEx({
    slug: 'output-commit-crash',
    difficulty: 2,
    code: code`
      function run(records, mode, crashAt) {
        const processed = [];
        let committed = 0;
        for (let i = 0; i < records.length; i++) {
          if (mode === 'before') { committed = i + 1; if (i === crashAt) break; processed.push(records[i]); }
          else { processed.push(records[i]); if (i === crashAt) break; committed = i + 1; }
        }
        for (let i = committed; i < records.length; i++) processed.push(records[i]);
        return processed.join('');
      }
      console.log('before', run(['p', 'q', 'r', 's'], 'before', 2));
      console.log('after ', run(['p', 'q', 'r', 's'], 'after', 2));
    `,
    hints: ['In "before" mode the crashed record has already been committed.'],
    skills: [SD, 'reliability'],
    explanation:
      'With commit-before, r is committed and then the process crashes before handling it, so the restart starts at s and the output is pqs: r is lost. With commit-after, r is processed, the crash skips its commit, and the restart replays from r, so the output is pqrrs: r is duplicated. Neither ordering is safe on its own. Idempotency makes the second one correct.',
  }),
  ...drillsList,
  groupChallenge,
  redelivery,
  review,
]);
