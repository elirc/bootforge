import { lesson, module_, codeEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { P, t, starter, drills } from './_sd.mjs';

const C = P('scaling-writes');

// Reference FNV-1a (32-bit) used by tests to compute expected shard placements.
const FNV =
  'const fnv1a = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };\n';

// Reference ring: points fnv1a(node + "#" + i), sorted by point then node; lookup = first point >= hash, wrapping.
const REF_RING =
  FNV +
  "const refRing = (nodes, v) => { const r = []; for (const n of nodes) for (let i = 0; i < v; i++) r.push({ point: fnv1a(n + '#' + i), node: n }); r.sort((a, b) => a.point - b.point || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0)); return r; };\n" +
  "const refLookup = (r, key) => { if (!r.length) return null; const h = fnv1a(key); for (const e of r) if (e.point >= h) return e.node; return r[0].node; };\n" +
  "const KEYS = Array.from({ length: 300 }, (_, i) => 'user:' + i);\n";

const FNV_SRC = code`
  function fnv1a(str) {
    let h = 0x811c9dc5;                         // offset basis
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);                   // mix in one character
      h = Math.imul(h, 0x01000193) >>> 0;       // multiply by the FNV prime, keep 32 bits
    }
    return h >>> 0;                             // unsigned 32-bit integer
  }
`;

// ---------- Lesson: partitioning ----------

const partitioning = lesson(
  'partitioning',
  'Partitioning and Consistent Hashing',
  `
## When one database cannot take the writes

Read replicas (previous module) multiply **read** capacity, but every write still lands on one primary. When the write rate or the data size outgrows a single machine, you **partition** (shard) the data: each shard owns a subset of the keys, and each write goes to exactly one shard.

There are two classic ways to decide which shard owns a key:

- **Range partitioning** splits the key space at boundaries (\`a-f\`, \`g-m\`, ...). Range scans such as "all orders between two dates" touch one or two shards. The risk: sequential keys (timestamps, auto-increment ids) all land on the *last* shard, creating a write hot spot.
- **Hash partitioning** hashes the key and maps the hash to a shard. Keys spread evenly, but a range query must now ask every shard (**scatter-gather**).

In this simulation every shard is just an array or Map in memory, and our hash is the small, deterministic **FNV-1a** function:

\`\`\`js
${FNV_SRC}

const shardFor = (key, n) => fnv1a(key) % n;
shardFor('user:42', 4); // always the same shard for the same key and n
\`\`\`

Line by line: start from a fixed offset basis, XOR in each character code, multiply by the FNV prime with \`Math.imul\` (32-bit multiplication), and \`>>> 0\` to keep the value an unsigned 32-bit integer. Same input, same output, on every machine. That is the whole requirement for routing.

### The problem with \`hash % N\`

Grow from 4 shards to 5 and \`hash % 4\` versus \`hash % 5\` disagree for roughly **80%** of keys, so almost all data must move. **Consistent hashing** fixes this: place each node at several points on a ring of hash values (**virtual nodes**), and send a key to the first node point clockwise from the key's hash. Adding a node only steals the keys just before its points, about 1/N of the data. Finding "the first point at or after h" in a sorted array is the lower-bound **binary search** you wrote in Data Structures & Algorithms (search-variants): an exact-match search returns -1, while a lower bound returns the insertion point.

This is the same grouping move as the lookup tables in Arrays & Objects: \`groupBy(keys, shardFor)\` is a partitioning plan.

### Common mistakes

- Using \`Math.random()\` or object identity to place keys: a router must be a **pure function** of the key.
- Forgetting to **wrap around** the ring: a hash larger than every point belongs to the first point.
- Too few virtual nodes: with one point per node, ring segments are wildly uneven.
- Range-partitioning on a timestamp and wondering why one shard takes all the writes.
- Choosing \`hash % N\` for a cluster you *know* will grow.
`,
  [
    quiz({
      slug: 'quiz-range-vs-hash',
      prompt:
        'An analytics service mostly runs "all events for tenant T between 09:00 and 10:00" queries. Events are written at a steady rate by thousands of tenants. Which partition key is the best fit?',
      options: [
        'Range-partition on (tenantId, timestamp), so one tenant\'s time range sits on one shard',
        'Range-partition on timestamp alone',
        'Hash-partition on eventId',
        'Put everything on one shard and add read replicas',
      ],
      answer: 0,
      hints: ['Which choice keeps the common query on one shard without sending all current writes to one shard?'],
      explanation:
        'Leading with tenantId spreads concurrent writes across tenants (different tenants fall in different ranges), while the timestamp suffix keeps one tenant\'s hour contiguous, so the query is a single-shard range scan. Timestamp alone sends every new write to the newest range (a hot spot). Hashing eventId spreads writes but forces every time-range query to scatter to all shards.',
      skills: ['partitioning'],
    }),
    quiz({
      slug: 'quiz-mod-n-movement',
      prompt:
        'A cache cluster routes keys with `fnv1a(key) % N`. It grows from 4 to 5 nodes. Roughly what fraction of keys now map to a different node, and what would consistent hashing move instead?',
      options: [
        'About 80% move with mod N; about 20% (1/5) with consistent hashing',
        'About 20% move with mod N; about 80% (4/5) with consistent hashing',
        'About 25% either way',
        'None: the hash function did not change',
      ],
      answer: 0,
      hints: ['A key stays put only if hash % 4 === hash % 5.'],
      explanation:
        'hash % 4 and hash % 5 agree only for about 1 in 5 hashes (the agreement repeats every 20 values: residues 0-3 out of 20), so about 80% of keys move, which for a cache means an 80% miss storm. On a consistent-hashing ring the new node only takes over the arcs just before its points, about 1/5 of the keys, and every moved key moves to the new node.',
      skills: ['partitioning', 'consistent-hashing'],
    }),
    outputEx({
      slug: 'output-mod-n-moves',
      prompt: 'This simulation places 8 keys with `fnv1a(key) % n` for 3 shards and then 4 shards. Predict what it prints.',
      code: FNV_SRC + '\n' + code`
        const keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
        const before = keys.map((k) => fnv1a(k) % 3);
        const after = keys.map((k) => fnv1a(k) % 4);
        console.log(before.join(' '));
        console.log(after.join(' '));
        const moved = keys.filter((k, i) => before[i] !== after[i]);
        console.log('moved', moved.length, 'of', keys.length);
      `,
      difficulty: 2,
      hints: ['For one-character keys the low bits of FNV-1a follow the character code, so mod 4 simply cycles.', 'A key stays only when its two residues happen to match.'],
      explanation:
        'For one-character keys the low bits of the hash track the character code, so mod 4 cycles 0 1 2 3 while mod 3 follows a different pattern. Only keys whose two residues happen to agree stay put (2 of 8 here); 6 of 8 move. Scale that to millions of keys and "just add a shard" becomes "re-copy most of the database", which is why mod-N placement is only safe for clusters that never change size.',
      skills: ['partitioning'],
    }),
    outputEx({
      slug: 'output-ring-walk',
      prompt: 'A tiny hand-made ring with fixed points (no hashing, so you can trace it). Predict the output.',
      code: code`
        const ring = [
          { point: 100, node: 'A' },
          { point: 400, node: 'B' },
          { point: 700, node: 'C' },
        ];
        const lookup = (r, h) => (r.find((e) => e.point >= h) ?? r[0]).node;
        const hashes = [50, 100, 450, 900];
        console.log(hashes.map((h) => lookup(ring, h)).join(' '));
        const grown = [...ring, { point: 550, node: 'D' }].sort((x, y) => x.point - y.point);
        console.log(hashes.map((h) => lookup(grown, h)).join(' '));
      `,
      hints: ['Walk clockwise: the first point at or after the hash wins.', 'Hash 900 is past every point, so it wraps to the first point.'],
      explanation:
        'Hash 50 and 100 go to A (100 is "at or after" 100), 450 goes to C, and 900 wraps around to A. After D joins at 550, only hash 450 changes owner (C to D): D took the arc (400, 550]. Every other key stayed where it was, which is the whole point of the ring.',
      skills: ['consistent-hashing'],
    }),
    ...drills(
      [
        {
          slug: 'fnv1a-hash',
          title: 'A deterministic routing hash',
          prompt: code`
            Routers need a hash that gives the same number for the same key on every machine and every run. Export \`fnv1a(str)\` implementing 32-bit FNV-1a:

            - start with \`h = 0x811c9dc5\`;
            - for each character: \`h ^= str.charCodeAt(i)\`, then \`h = Math.imul(h, 0x01000193) >>> 0\`;
            - return \`h >>> 0\` (an unsigned 32-bit integer).

            \`fnv1a('')\` is 2166136261.
          `,
          starter: starter('fnv1a(str)'),
          sol: code`
            export function fnv1a(str) {
              let h = 0x811c9dc5;
              for (let i = 0; i < str.length; i++) {
                h ^= str.charCodeAt(i);
                h = Math.imul(h, 0x01000193) >>> 0;
              }
              return h >>> 0;
            }
          `,
          tests: [
            t('empty string is the offset basis', "assert.equal(typeof mod.fnv1a, 'function', 'export fnv1a'); assert.equal(mod.fnv1a(''), 2166136261);"),
            t('matches the reference for many keys', FNV + "for (const k of ['a', 'user:42', 'order-9001', 'Zürich', 'x'.repeat(50)]) assert.equal(mod.fnv1a(k), fnv1a(k), k);"),
            t('always an unsigned 32-bit integer', "for (const k of ['a', 'b', 'hello', 'cart:7']) { const h = mod.fnv1a(k); assert.ok(Number.isInteger(h) && h >= 0 && h < 2 ** 32, k + ' gave ' + h); }"),
          ],
          hints: ['`Math.imul` multiplies as 32-bit integers, so the product never loses precision.', '`>>> 0` converts a possibly negative 32-bit result to unsigned.'],
          why: 'A shard router is only correct if every app server computes the same shard for the same key, forever. FNV-1a is tiny, fast and fully deterministic. Math.imul keeps the multiplication in 32-bit integer space (a plain * would exceed 2^53 and lose bits), and >>> 0 normalizes the sign. Real systems use hashes such as Murmur3 or xxHash for better spread, but the contract is the same.',
          skills: ['partitioning'],
        },
        {
          slug: 'assign-shards',
          title: 'Group keys into hash shards',
          prompt: code`
            Export \`assignShards(keys, shardCount)\`. Each key belongs to shard \`fnv1a(key) % shardCount\`, using 32-bit FNV-1a (start \`0x811c9dc5\`; per char \`h ^= code; h = Math.imul(h, 0x01000193) >>> 0\`).
            Return an array of \`shardCount\` arrays, where array i holds the keys of shard i in their original order. Empty shards are empty arrays.
            This is the "group records into a lookup table" move from Arrays & Objects, with the shard number as the group key.
          `,
          starter: starter('assignShards(keys, shardCount)'),
          sol: code`
            const fnv1a = (s) => {
              let h = 0x811c9dc5;
              for (let i = 0; i < s.length; i++) {
                h ^= s.charCodeAt(i);
                h = Math.imul(h, 0x01000193) >>> 0;
              }
              return h >>> 0;
            };

            export function assignShards(keys, shardCount) {
              const shards = Array.from({ length: shardCount }, () => []);
              for (const key of keys) shards[fnv1a(key) % shardCount].push(key);
              return shards;
            }
          `,
          tests: [
            t('matches the reference placement', FNV + "assert.equal(typeof mod.assignShards, 'function', 'export assignShards'); const keys = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7']; const exp = [[], [], []]; for (const k of keys) exp[fnv1a(k) % 3].push(k); assert.deepStrictEqual(mod.assignShards(keys, 3), exp);"),
            t('always returns shardCount arrays', "const r = mod.assignShards(['only'], 5); assert.equal(r.length, 5); assert.equal(r.flat().length, 1); assert.deepStrictEqual(mod.assignShards([], 2), [[], []]);"),
            t('the same key always lands together', "const r = mod.assignShards(['k', 'x', 'k'], 4); const holder = r.find((s) => s.includes('k')); assert.deepStrictEqual(holder.filter((v) => v === 'k'), ['k', 'k']);"),
          ],
          hints: ['Create the empty arrays first with Array.from({ length: n }, () => []).', 'Push each key into shards[fnv1a(key) % n].'],
          why: 'Partitioning is grouping with a deterministic key function. Pre-creating every shard array means callers can treat an empty shard like any other, which matters when a job iterates over shards to send batched writes. The duplicate-key test shows the property routing depends on: equal keys always meet on the same shard.',
          skills: ['partitioning', 'data-transformation'],
        },
        {
          slug: 'range-shard',
          title: 'Route a key by range boundaries',
          prompt: code`
            A range-partitioned table is split at sorted boundary keys. With \`splits = ['g', 'n', 't']\` there are 4 shards: keys \`< 'g'\` go to 0, \`'g' <= key < 'n'\` to 1, \`'n' <= key < 't'\` to 2, and \`>= 't'\` to 3.
            Export \`rangeShard(key, splits)\` returning the shard index (the number of splits that are \`<= key\`, by plain string comparison). Use a binary search (the lower/upper-bound search from Data Structures & Algorithms) so routing stays O(log n) with thousands of splits.
          `,
          starter: starter('rangeShard(key, splits)'),
          sol: code`
            export function rangeShard(key, splits) {
              let lo = 0;
              let hi = splits.length;
              while (lo < hi) {
                const mid = (lo + hi) >> 1;
                if (splits[mid] <= key) lo = mid + 1;
                else hi = mid;
              }
              return lo;
            }
          `,
          tests: [
            t('routes around the boundaries', "assert.equal(typeof mod.rangeShard, 'function', 'export rangeShard'); const s = ['g', 'n', 't']; assert.equal(mod.rangeShard('apple', s), 0); assert.equal(mod.rangeShard('g', s), 1, 'a boundary key belongs to the shard it starts'); assert.equal(mod.rangeShard('mango', s), 1); assert.equal(mod.rangeShard('n', s), 2); assert.equal(mod.rangeShard('zebra', s), 3);"),
            t('no splits means one shard', "assert.equal(mod.rangeShard('anything', []), 0);"),
            t('many splits', "const splits = Array.from({ length: 1000 }, (_, i) => 'k' + String(i).padStart(4, '0')); assert.equal(mod.rangeShard('k0000', splits), 1); assert.equal(mod.rangeShard('k0499x', splits), 500); assert.equal(mod.rangeShard('a', splits), 0); assert.equal(mod.rangeShard('z', splits), 1000);"),
          ],
          hints: ['You want the count of splits that are <= key: an upper-bound binary search.', 'Keep lo as the answer: move lo past mid when splits[mid] <= key.'],
          why: 'Range routing is an upper-bound binary search over the split points. A key equal to a boundary belongs to the shard that starts at that boundary, which is the edge most implementations get wrong. Because adjacent keys share a shard, range scans stay local, which is the main reason to accept range partitioning\'s hot-spot risk.',
          skills: ['partitioning'],
        },
        {
          slug: 'moved-keys',
          title: 'Measure the cost of resharding with mod N',
          prompt: code`
            Before changing a cluster's size, estimate how much data moves. Export \`movedKeys(keys, oldN, newN)\` returning \`{ moved, fraction }\` where a key moves when \`fnv1a(key) % oldN !== fnv1a(key) % newN\` (32-bit FNV-1a: start \`0x811c9dc5\`, per char \`h ^= code; h = Math.imul(h, 0x01000193) >>> 0\`).
            \`fraction\` is \`moved / keys.length\` rounded to 2 decimals (0 for no keys).
          `,
          starter: starter('movedKeys(keys, oldN, newN)'),
          sol: code`
            const fnv1a = (s) => {
              let h = 0x811c9dc5;
              for (let i = 0; i < s.length; i++) {
                h ^= s.charCodeAt(i);
                h = Math.imul(h, 0x01000193) >>> 0;
              }
              return h >>> 0;
            };

            export function movedKeys(keys, oldN, newN) {
              let moved = 0;
              for (const k of keys) {
                const h = fnv1a(k);
                if (h % oldN !== h % newN) moved++;
              }
              const fraction = keys.length ? Math.round((moved / keys.length) * 100) / 100 : 0;
              return { moved, fraction };
            }
          `,
          tests: [
            t('matches the reference count', REF_RING + "assert.equal(typeof mod.movedKeys, 'function', 'export movedKeys'); const exp = KEYS.filter((k) => fnv1a(k) % 4 !== fnv1a(k) % 5).length; const r = mod.movedKeys(KEYS, 4, 5); assert.equal(r.moved, exp); assert.equal(r.fraction, Math.round((exp / 300) * 100) / 100); assert.ok(r.fraction > 0.6, 'mod-N resharding moves most keys');"),
            t('same N moves nothing', REF_RING + "assert.deepStrictEqual(mod.movedKeys(KEYS, 6, 6), { moved: 0, fraction: 0 });"),
            t('empty input', "assert.deepStrictEqual(mod.movedKeys([], 2, 3), { moved: 0, fraction: 0 });"),
          ],
          hints: ['Compute the hash once per key and compare both residues.', 'Guard the division when there are no keys.'],
          why: 'Measuring before migrating turns a vague worry into a number: going from 4 to 5 shards with mod N moves around 80% of the keys. That number is what justifies consistent hashing or the "many logical shards mapped onto few machines" trick, where the modulus never changes and only whole logical shards move.',
          skills: ['partitioning', 'capacity-estimation'],
        },
        {
          slug: 'build-ring',
          title: 'Build a consistent-hashing ring with virtual nodes',
          prompt: code`
            Export \`buildRing(nodes, vnodes)\`. For each node and each \`i\` from 0 to \`vnodes - 1\`, create a point \`{ point: fnv1a(node + '#' + i), node }\` (32-bit FNV-1a: start \`0x811c9dc5\`, per char \`h ^= code; h = Math.imul(h, 0x01000193) >>> 0\`).
            Return all points sorted by \`point\` ascending, breaking ties by node name ascending.
          `,
          starter: starter('buildRing(nodes, vnodes)'),
          sol: code`
            const fnv1a = (s) => {
              let h = 0x811c9dc5;
              for (let i = 0; i < s.length; i++) {
                h ^= s.charCodeAt(i);
                h = Math.imul(h, 0x01000193) >>> 0;
              }
              return h >>> 0;
            };

            export function buildRing(nodes, vnodes) {
              const ring = [];
              for (const node of nodes)
                for (let i = 0; i < vnodes; i++) ring.push({ point: fnv1a(node + '#' + i), node });
              ring.sort((a, b) => a.point - b.point || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0));
              return ring;
            }
          `,
          tests: [
            t('matches the reference ring', REF_RING + "assert.equal(typeof mod.buildRing, 'function', 'export buildRing'); assert.deepStrictEqual(mod.buildRing(['cache-a', 'cache-b', 'cache-c'], 4), refRing(['cache-a', 'cache-b', 'cache-c'], 4));"),
            t('sorted with nodes x vnodes points', "const r = mod.buildRing(['n1', 'n2'], 10); assert.equal(r.length, 20); for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].point <= r[i].point, 'ring must be sorted');"),
            t('empty cluster', "assert.deepStrictEqual(mod.buildRing([], 8), []);"),
          ],
          hints: ['Two nested loops push the points, then one sort.', 'Sort numerically with a.point - b.point, never with the default string sort.'],
          why: 'Virtual nodes give each machine many small arcs instead of one big one, which evens out load and means a departing node\'s keys spread over all survivors rather than dumping onto one neighbor. The default Array sort compares as strings ("10" < "9"), so the numeric comparator is essential; the tie-break makes the ring identical on every server.',
          skills: ['partitioning', 'consistent-hashing'],
        },
        {
          slug: 'ring-lookup',
          title: 'Find a key\'s node with binary search',
          prompt: code`
            Export \`ringLookup(ring, key)\`. \`ring\` is a sorted array of \`{ point, node }\` (as built by buildRing). Hash the key with 32-bit FNV-1a (start \`0x811c9dc5\`, per char \`h ^= code; h = Math.imul(h, 0x01000193) >>> 0\`) and return the node of the **first point >= hash**, wrapping to \`ring[0]\` when the hash is past the last point. Return \`null\` for an empty ring.
            Use a lower-bound binary search (Data Structures & Algorithms, search-variants): a ring can have 100,000 points.
          `,
          starter: starter('ringLookup(ring, key)'),
          sol: code`
            const fnv1a = (s) => {
              let h = 0x811c9dc5;
              for (let i = 0; i < s.length; i++) {
                h ^= s.charCodeAt(i);
                h = Math.imul(h, 0x01000193) >>> 0;
              }
              return h >>> 0;
            };

            export function ringLookup(ring, key) {
              if (ring.length === 0) return null;
              const h = fnv1a(key);
              let lo = 0;
              let hi = ring.length;
              while (lo < hi) {
                const mid = (lo + hi) >> 1;
                if (ring[mid].point < h) lo = mid + 1;
                else hi = mid;
              }
              return ring[lo === ring.length ? 0 : lo].node;
            }
          `,
          tests: [
            t('matches the reference lookup', REF_RING + "assert.equal(typeof mod.ringLookup, 'function', 'export ringLookup'); const r = refRing(['a', 'b', 'c', 'd'], 16); for (const k of KEYS) assert.equal(mod.ringLookup(r, k), refLookup(r, k), k);"),
            t('wraps around and handles exact points', FNV + "const h = fnv1a('wrap-me'); const r = [{ point: h - 10, node: 'low' }, { point: h, node: 'exact' }]; assert.equal(mod.ringLookup(r, 'wrap-me'), 'exact'); const r2 = [{ point: 0, node: 'first' }, { point: h - 1, node: 'last' }]; assert.equal(mod.ringLookup(r2, 'wrap-me'), 'first');"),
            t('empty ring', "assert.equal(mod.ringLookup([], 'k'), null);"),
          ],
          hints: ['Lower bound: find the smallest index whose point is >= h.', 'If that index equals ring.length, wrap to index 0.'],
          why: 'The ring lookup is a lower-bound binary search plus one wrap-around rule. The "exact point" case belongs to that point (>=, not >), and a hash past the last point belongs to the first point, closing the circle. Binary search keeps routing O(log n) even with hundreds of virtual nodes per machine.',
          skills: ['consistent-hashing'],
        },
        {
          slug: 'rendezvous-node',
          title: 'Rendezvous hashing: another way to move few keys',
          prompt: code`
            Rendezvous (highest-random-weight) hashing needs no ring: every node "bids" on every key, and the highest bid wins. Export \`rendezvousNode(key, nodes)\` returning the node with the largest \`fnv1a(node + ':' + key)\` (32-bit FNV-1a: start \`0x811c9dc5\`, per char \`h ^= code; h = Math.imul(h, 0x01000193) >>> 0\`). Break ties by the smaller node name. Return \`null\` when \`nodes\` is empty.
            Like the consistent-hashing ring in this lesson's challenge, removing a node must only move the keys that node owned.
          `,
          starter: starter('rendezvousNode(key, nodes)'),
          sol: code`
            const fnv1a = (s) => {
              let h = 0x811c9dc5;
              for (let i = 0; i < s.length; i++) {
                h ^= s.charCodeAt(i);
                h = Math.imul(h, 0x01000193) >>> 0;
              }
              return h >>> 0;
            };

            export function rendezvousNode(key, nodes) {
              let best = null;
              let bestScore = -1;
              for (const node of nodes) {
                const score = fnv1a(node + ':' + key);
                if (score > bestScore || (score === bestScore && node < best)) {
                  best = node;
                  bestScore = score;
                }
              }
              return best;
            }
          `,
          tests: [
            t('matches the reference winner', REF_RING + "assert.equal(typeof mod.rendezvousNode, 'function', 'export rendezvousNode'); const nodes = ['s1', 's2', 's3', 's4']; for (const k of KEYS.slice(0, 80)) { let best = null, score = -1; for (const n of nodes) { const v = fnv1a(n + ':' + k); if (v > score || (v === score && n < best)) { best = n; score = v; } } assert.equal(mod.rendezvousNode(k, nodes), best, k); }"),
            t('removing a node only moves its keys', REF_RING + "const all = ['s1', 's2', 's3', 's4']; const rest = ['s1', 's2', 's4']; for (const k of KEYS) { const before = mod.rendezvousNode(k, all); const after = mod.rendezvousNode(k, rest); if (before !== 's3') assert.equal(after, before, k + ' should not move'); else assert.notEqual(after, 's3'); }"),
            t('order of nodes does not matter; empty list', "assert.equal(mod.rendezvousNode('cart:9', ['b', 'a', 'c']), mod.rendezvousNode('cart:9', ['c', 'b', 'a'])); assert.equal(mod.rendezvousNode('x', []), null);"),
          ],
          hints: ['Score every node with fnv1a(node + ":" + key) and keep the maximum.', 'Ties: prefer the smaller node name so the answer does not depend on input order.'],
          why: 'Rendezvous hashing reaches the same goal as the ring (a removed node\'s keys spread across survivors, everyone else stays put) with no data structure at all, at the cost of O(nodes) work per lookup. That trade is excellent for a handful of nodes and worse for thousands. The removal test checks the property both schemes exist for: minimal movement.',
          skills: ['partitioning', 'consistent-hashing'],
          reviewOf: `${C}/partitioning/ring-challenge`,
        },
      ],
      ['partitioning']
    ),
    writtenEx({
      slug: 'review-shard-plan',
      title: 'Design review: sharding the users table',
      difficulty: 2,
      format: 'pr-review',
      skills: ['partitioning', 'system-design'],
      prompt: code`
        A design doc proposes splitting a 60 GB \`users\` table (growing 4 GB a month, 3,000 writes/s at peak) across database hosts:

        > "Route each user with \`shard = user_id % 4\` across 4 Postgres hosts. Next quarter we will add 2 more hosts and change the modulus to 6. The admin dashboard's 'newest signups per country' query will keep running as-is. user_id is an auto-increment integer."

        Write a review: what breaks or gets expensive, and what you would change. Connect your points to this lesson (mod-N movement, consistent hashing or logical shards, scatter-gather) and to what you know about indexes from Advanced SQL.
      `,
      starter: 'Risks:\n\nProposed changes:\n\nMigration plan:\n',
      solution: code`
        Risks:
        1. Changing the modulus from 4 to 6 moves every user whose user_id % 4 differs from user_id % 6: about two thirds of all rows must be copied between hosts while traffic continues. That is a large, risky migration scheduled as if it were a config change.
        2. The dashboard query "newest signups per country" no longer lives in one database. It becomes a scatter-gather: ask every shard for its newest N per country, then merge and re-sort in the app. Its latency becomes the slowest shard's latency, and the "as-is" SQL simply cannot run.
        3. Hashing a small-integer auto-increment id with plain modulo spreads well today, but auto-increment ids need a single sequence; with several primaries you need a cluster-wide id scheme (ranges per shard, or ids such as ULIDs).
        4. Every shard needs its own indexes (country, created_at); an index on one host says nothing about rows on another.

        Proposed changes:
        - Use many logical shards (say 256) mapped onto physical hosts with a lookup table, or a consistent-hashing ring with virtual nodes. Growing from 4 to 6 hosts then moves whole logical shards (about 1/3 of data, chosen deliberately), not two thirds of rows at random.
        - Serve the dashboard from a separate read model: a small global table of recent signups maintained asynchronously, or an analytics copy, instead of scatter-gather on the hot path.
        - Generate ids that do not depend on one sequence.

        Migration plan: copy logical shards one at a time (backfill, then dual-write or change-data-capture until caught up), verify row counts and checksums, flip the routing table entry, and keep the old copy for rollback.
      `,
      rubric: [
        { id: 'mod-n-movement', label: 'Quantifies that changing the modulus from 4 to 6 moves a large fraction of rows (about two thirds), not a small slice.' },
        { id: 'logical-shards', label: 'Proposes consistent hashing with virtual nodes or many logical shards mapped to hosts, so growth moves a bounded, chosen set of data.' },
        { id: 'cross-shard-query', label: 'Explains that the per-country dashboard query becomes a scatter-gather (or needs a separate read model) and why that hurts latency.' },
        { id: 'id-generation', label: 'Notes that an auto-increment id needs a cluster-wide scheme once there are several primaries.' },
        { id: 'migration-steps', label: 'Describes a safe migration: backfill, dual-write or change capture, verification, routing flip, rollback.' },
      ],
      hints: ['Compute how many ids satisfy id % 4 === id % 6 over one cycle of 12.', 'Ask which queries filter on something other than user_id.'],
      explanation:
        'The two classic sharding traps are a placement function that cannot grow and queries that silently assume one database. Naming the movement cost as a number, and moving to logical shards or a ring, makes growth a routine operation. Cross-shard reads need an explicit plan, usually a separate read model rather than scatter-gather on every request.',
    }),
    codeEx({
      slug: 'ring-challenge',
      title: 'Challenge: a consistent-hashing ring that grows and shrinks',
      difficulty: 3,
      prompt: code`
        Build the routing table a cache cluster would use (simulated in memory). Export \`createRing({ vnodes })\` returning:

        - \`addNode(name)\`: add \`vnodes\` points \`fnv1a(name + '#' + i)\` for i = 0..vnodes-1. Adding an existing node does nothing.
        - \`removeNode(name)\`: remove all its points; return \`true\` if it existed, otherwise \`false\`.
        - \`nodeFor(key)\`: the node of the first point >= \`fnv1a(key)\`, wrapping to the first point; \`null\` if there are no nodes. Keep points sorted by point, ties by node name, and use binary search.
        - \`nodes()\`: node names sorted alphabetically.
        - \`distribution(keys)\`: an object mapping **every** current node to how many of \`keys\` it owns (0 if none).

        Use 32-bit FNV-1a: start \`0x811c9dc5\`, per char \`h ^= code; h = Math.imul(h, 0x01000193) >>> 0\`, return \`h >>> 0\`. This combines buildRing and ringLookup from the drills into a live structure.
      `,
      starter: starter('createRing({ vnodes })'),
      solution: code`
        const fnv1a = (s) => {
          let h = 0x811c9dc5;
          for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 0x01000193) >>> 0;
          }
          return h >>> 0;
        };

        export function createRing({ vnodes }) {
          let ring = [];                // sorted { point, node }
          const members = new Set();
          const cmp = (a, b) => a.point - b.point || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0);
          const nodeFor = (key) => {
            if (ring.length === 0) return null;
            const h = fnv1a(key);
            let lo = 0;
            let hi = ring.length;
            while (lo < hi) {
              const mid = (lo + hi) >> 1;
              if (ring[mid].point < h) lo = mid + 1;
              else hi = mid;
            }
            return ring[lo === ring.length ? 0 : lo].node;
          };
          return {
            addNode(name) {
              if (members.has(name)) return;
              members.add(name);
              for (let i = 0; i < vnodes; i++) ring.push({ point: fnv1a(name + '#' + i), node: name });
              ring.sort(cmp);
            },
            removeNode(name) {
              if (!members.delete(name)) return false;
              ring = ring.filter((p) => p.node !== name);
              return true;
            },
            nodeFor,
            nodes: () => [...members].sort(),
            distribution(keys) {
              const out = {};
              for (const n of [...members].sort()) out[n] = 0;
              for (const k of keys) {
                const n = nodeFor(k);
                if (n !== null) out[n]++;
              }
              return out;
            },
          };
        }
      `,
      tests: [
        t('routes like the reference ring', REF_RING + "assert.equal(typeof mod.createRing, 'function', 'export createRing'); const ring = mod.createRing({ vnodes: 20 }); for (const n of ['c', 'a', 'b']) ring.addNode(n); const ref = refRing(['a', 'b', 'c'], 20); for (const k of KEYS) assert.equal(ring.nodeFor(k), refLookup(ref, k), k); assert.deepStrictEqual(ring.nodes(), ['a', 'b', 'c']);"),
        t('adding a node only moves keys to the new node', REF_RING + "const ring = mod.createRing({ vnodes: 32 }); ['n1', 'n2', 'n3'].forEach((n) => ring.addNode(n)); const before = KEYS.map((k) => ring.nodeFor(k)); ring.addNode('n4'); let moved = 0; KEYS.forEach((k, i) => { const now = ring.nodeFor(k); if (now !== before[i]) { moved++; assert.equal(now, 'n4', k + ' moved to an old node'); } }); assert.ok(moved > 10 && moved < 150, 'a minority of keys (roughly a quarter) should move, got ' + moved);"),
        t('removing a node only moves its keys', REF_RING + "const ring = mod.createRing({ vnodes: 32 }); ['n1', 'n2', 'n3', 'n4'].forEach((n) => ring.addNode(n)); const before = KEYS.map((k) => ring.nodeFor(k)); assert.equal(ring.removeNode('n2'), true); assert.equal(ring.removeNode('n2'), false); KEYS.forEach((k, i) => { const now = ring.nodeFor(k); if (before[i] !== 'n2') assert.equal(now, before[i], k); else assert.notEqual(now, 'n2'); }); assert.deepStrictEqual(ring.nodes(), ['n1', 'n3', 'n4']);"),
        t('duplicates, distribution and empty ring', REF_RING + "const ring = mod.createRing({ vnodes: 8 }); assert.equal(ring.nodeFor('k'), null); ring.addNode('x'); ring.addNode('x'); ring.addNode('y'); const d = ring.distribution(KEYS); assert.deepStrictEqual(Object.keys(d).sort(), ['x', 'y']); assert.equal(d.x + d.y, 300); const ref = refRing(['x', 'y'], 8); assert.equal(d.x, KEYS.filter((k) => refLookup(ref, k) === 'x').length, 'duplicate addNode must not add points twice'); ring.addNode('z'); assert.equal(typeof ring.distribution([]).z, 'number');"),
      ],
      hints: [
        'Keep a Set of member names plus one sorted array of points.',
        'removeNode can filter the points array; the order of the survivors stays sorted.',
        'distribution: start every member at 0, then count nodeFor(key) for each key.',
      ],
      explanation:
        'A live ring is a sorted array of virtual-node points plus a lower-bound search. The movement tests prove the property that makes consistent hashing worth it: adding a fourth node moves roughly a quarter of the keys, all of them to the new node, and removing a node moves only the keys it owned. Ignoring duplicate adds matters in practice, because membership updates are often delivered more than once (the at-least-once theme of the next module).',
      skills: ['partitioning', 'consistent-hashing'],
    }),
  ]
);

// ---------- Lesson: data-modeling ----------

const dataModeling = lesson(
  'data-modeling',
  'Hot Keys, Secondary Indexes and Data Models',
  `
## Partitioning changes how you model data

Once rows live on different shards, three design questions that were invisible on one database come back.

**1. Hot keys.** Hashing spreads *keys* evenly, not *traffic*. If one celebrity's profile or one flash-sale product takes 30% of all requests, the shard that owns it melts while the others idle. Detect hot keys by counting requests per key (the frequency-map pattern from Data Structures & Algorithms), then **split** them: write to one of several salted sub-keys such as \`product:7#0 ... product:7#3\` and read all of them back, or put a cache tier in front (as in Scaling Reads).

**2. Secondary indexes.** Rows are placed by their partition key (say \`orderId\`), but users also query by \`customerId\`. A **local index** lives on each shard and covers only that shard's rows, so a query by customer must ask every shard (scatter-gather). A **global index** is partitioned by the indexed value itself, so a lookup touches the index plus only the shards holding matches, at the cost of an extra write (often asynchronous) on every insert and update. It is the same idea as the indexes you created in Advanced SQL, now spread across machines.

**3. Denormalization.** In SQL & Data Modeling you normalized tables and used joins. Across shards a join may become a scatter-gather, so systems often copy data (an author's name into each post) to answer reads from one place. Every copy is a write you now owe whenever the source changes.

\`\`\`js
// Simulated shards: plain arrays of rows.
const shards = [
  [{ id: 'o1', customer: 'c9' }],
  [{ id: 'o2', customer: 'c1' }, { id: 'o3', customer: 'c9' }],
];
// Local index => scatter-gather: ask every shard.
const viaLocal = shards.flatMap((rows) => rows.filter((r) => r.customer === 'c9'));
// Global index => one lookup, then only the shards that hold matches.
const globalIdx = { c9: [{ shard: 0, id: 'o1' }, { shard: 1, id: 'o3' }] };
const viaGlobal = globalIdx.c9.map(({ shard, id }) => shards[shard].find((r) => r.id === id));
\`\`\`

Both give o1 and o3. The local version touched 2 of 2 shards; with 100 shards it would touch 100. The global version touched the index plus the shards in its entries.

**SQL or key-value?** Choose a relational database when you need multi-row transactions, constraints and ad-hoc queries (ledgers, orders, inventory). Choose a key-value store when access is "get/put by one key" at very high volume with simple shapes (sessions, carts, feature flags, counters). Many systems use both.

### Common mistakes

- Assuming an even key spread means an even load: measure traffic per key.
- Salting writes but forgetting that reads must now gather every salted sub-key.
- Adding a global index without a plan for keeping it in sync on update and delete.
- Denormalizing a field that changes often (a user's status) into millions of rows.
- Picking a key-value store for data that needs transactions across several keys.
`,
  [
    quiz({
      slug: 'quiz-sql-or-kv-cart',
      prompt:
        'A store keeps each visitor\'s shopping cart: read and written by session id on every page view (40,000 ops/s), never joined with other data, and fine to lose after 7 days. Which store fits best?',
      options: [
        'A key-value store keyed by session id, with a TTL',
        'A relational database with a carts table joined to products on every read',
        'A data warehouse',
        'A global secondary index on session id',
      ],
      answer: 0,
      hints: ['Look at the access pattern: one key in, one value out.'],
      explanation:
        'Every access is a get or put by one key, values are small, there are no joins or cross-key transactions, and expiry is built into the requirements. That is the key-value sweet spot, and such stores partition by key trivially. The relational design would work but pays for features (joins, constraints) this data never uses.',
      skills: ['system-design'],
    }),
    quiz({
      slug: 'quiz-sql-or-kv-ledger',
      prompt:
        'A wallet service moves money between accounts. Each transfer must debit one account and credit another atomically, balances must never go negative, and finance runs ad-hoc reports. Which store fits best?',
      options: [
        'A relational database with transactions and CHECK constraints',
        'A key-value store with one key per account and atomic increments',
        'A cache with write-behind',
        'A message queue',
      ],
      answer: 0,
      hints: ['Which requirement involves two keys changing together?'],
      explanation:
        'Atomic multi-row updates, constraints such as "balance >= 0", and ad-hoc reporting are exactly what relational databases provide (the BEGIN/COMMIT transactions from SQL & Data Modeling and Advanced SQL). A key-value store would force you to rebuild cross-key atomicity yourself, which is where money gets lost.',
      skills: ['system-design', 'sql-transactions'],
    }),
    quiz({
      slug: 'quiz-local-index',
      prompt:
        'Orders are hash-partitioned by orderId across 50 shards, and each shard has a local index on customerId. How many shards does "all orders for customer c7" have to query?',
      options: [
        'All 50: a local index only covers its own shard, so this is a scatter-gather',
        'Exactly 1: the shard that owns c7',
        'About 25 on average',
        'None: the local indexes are merged at the router, so it answers without touching shards',
      ],
      answer: 0,
      hints: ['Where were c7\'s orders placed? By customerId or by orderId?'],
      explanation:
        'Rows were placed by orderId, so c7\'s orders can be on any shard, and each local index only knows its own rows. The router has to ask all 50 and merge, and the query is as slow as the slowest shard. A global index on customerId (partitioned by customer) would point straight at the few shards that hold matches.',
      skills: ['partitioning'],
    }),
    outputEx({
      slug: 'output-hot-key',
      prompt: 'A simulated request log, a frequency count, and a salted split of the hottest key. Predict the output.',
      code: code`
        const log = ['p7', 'p1', 'p7', 'p7', 'p2', 'p7', 'p1', 'p7', 'p3', 'p7'];
        const counts = new Map();
        for (const k of log) counts.set(k, (counts.get(k) ?? 0) + 1);
        const [hotKey, hotCount] = [...counts].sort((a, b) => b[1] - a[1])[0];
        console.log(hotKey, hotCount / log.length);
        const buckets = 3;
        const writes = {};
        let seq = 0;
        for (const k of log) {
          const target = k === hotKey ? k + '#' + (seq++ % buckets) : k;
          writes[target] = (writes[target] ?? 0) + 1;
        }
        console.log(Object.entries(writes).map(([k, v]) => k + '=' + v).join(' '));
      `,
      difficulty: 2,
      hints: ['Count p7 first: it decides the hot key.', 'The salted writes rotate p7#0, p7#1, p7#2 in order.'],
      explanation:
        'p7 appears 6 times in 10 requests, a 0.6 share: one key takes most of the traffic. Salting rotates its writes over three sub-keys (2 each), so the load can spread over up to three shards, while cold keys keep their plain names. Reading p7 back now means summing p7#0 + p7#1 + p7#2.',
      skills: ['partitioning'],
    }),
    outputEx({
      slug: 'output-denormalized-stale',
      prompt: 'This uses a real in-memory SQLite database (node:sqlite). Predict what it prints after the author is renamed.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec("CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE posts (id INTEGER PRIMARY KEY, author_id INTEGER, author_name TEXT, title TEXT); INSERT INTO authors VALUES (1, 'Ada'); INSERT INTO posts VALUES (10, 1, 'Ada', 'Engines'), (11, 1, 'Ada', 'Notes');");
        db.exec("UPDATE authors SET name = 'Ada L.' WHERE id = 1");
        const joined = db.prepare('SELECT p.title, a.name FROM posts p JOIN authors a ON a.id = p.author_id ORDER BY p.id').all();
        const copied = db.prepare('SELECT title, author_name FROM posts ORDER BY id').all();
        console.log(joined.map((r) => r.title + ':' + r.name).join(', '));
        console.log(copied.map((r) => r.title + ':' + r.author_name).join(', '));
        const fix = db.prepare("UPDATE posts SET author_name = 'Ada L.' WHERE author_id = 1").run();
        console.log('rows rewritten:', fix.changes);
      `,
      difficulty: 2,
      hints: ['The join reads the name from authors at query time.', 'The copied column only changes when something rewrites it.'],
      explanation:
        'The normalized join (SQL & Data Modeling) always shows the current name, Ada L. The denormalized author_name column still says Ada until a second UPDATE rewrites every post by that author, here 2 rows, in a real system possibly millions spread across shards. Denormalization trades cheap reads for this fan-out of writes and a window of staleness.',
      skills: ['schema-design'],
    }),
    ...drills(
      [
        {
          slug: 'find-hot-keys',
          title: 'Detect hot keys from a request log',
          prompt: code`
            Export \`findHotKeys(keys, minShare)\`. \`keys\` is a log of requested keys. Return \`[{ key, count, share }]\` for every key whose \`share = count / keys.length\` is **at least** \`minShare\`, sorted by count descending, then key ascending. Return \`[]\` for an empty log.
            This is the frequency-map pattern from Data Structures & Algorithms, applied to shard traffic.
          `,
          starter: starter('findHotKeys(keys, minShare)'),
          sol: code`
            export function findHotKeys(keys, minShare) {
              if (keys.length === 0) return [];
              const counts = new Map();
              for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
              return [...counts]
                .map(([key, count]) => ({ key, count, share: count / keys.length }))
                .filter((r) => r.share >= minShare)
                .sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
            }
          `,
          tests: [
            t('finds keys at or above the share', "assert.equal(typeof mod.findHotKeys, 'function', 'export findHotKeys'); const log = ['a', 'b', 'a', 'c', 'a', 'b', 'a', 'd', 'b', 'a']; assert.deepStrictEqual(mod.findHotKeys(log, 0.3), [{ key: 'a', count: 5, share: 0.5 }, { key: 'b', count: 3, share: 0.3 }]);"),
            t('ties sort by key', "assert.deepStrictEqual(mod.findHotKeys(['y', 'x', 'y', 'x'], 0.5), [{ key: 'x', count: 2, share: 0.5 }, { key: 'y', count: 2, share: 0.5 }]);"),
            t('empty log and no hot keys', "assert.deepStrictEqual(mod.findHotKeys([], 0.1), []); assert.deepStrictEqual(mod.findHotKeys(['a', 'b', 'c', 'd'], 0.5), []);"),
          ],
          hints: ['Count with a Map, then map entries to objects.', 'Filter by share >= minShare before sorting.'],
          why: 'Hash partitioning balances keys, not requests, so the first step against a melting shard is measuring per-key traffic. Reporting the share (not just the count) makes the threshold independent of log size, which is how a real detector compares a 1-minute window with a 1-hour one.',
          skills: ['partitioning', 'data-transformation'],
        },
        {
          slug: 'salted-hot-key',
          title: 'Split a hot counter across salted sub-keys',
          prompt: code`
            A like-counter for one viral post overloads its shard. Spread it over \`buckets\` sub-keys. Export three functions:

            - \`saltedWriteKey(key, buckets, seq)\` returns \`key + '#' + (seq % buckets)\` (the caller passes an increasing sequence number, so writes rotate deterministically).
            - \`saltedReadKeys(key, buckets)\` returns every sub-key, \`[key#0, key#1, ...]\`.
            - \`readTotal(store, key, buckets)\` sums \`store[subKey]\` over all sub-keys, treating missing ones as 0.
          `,
          starter: 'export function saltedWriteKey(key, buckets, seq) {\n  // your code here\n}\n\nexport function saltedReadKeys(key, buckets) {\n  // your code here\n}\n\nexport function readTotal(store, key, buckets) {\n  // your code here\n}\n',
          sol: code`
            export function saltedWriteKey(key, buckets, seq) {
              return key + '#' + (seq % buckets);
            }

            export function saltedReadKeys(key, buckets) {
              return Array.from({ length: buckets }, (_, i) => key + '#' + i);
            }

            export function readTotal(store, key, buckets) {
              let total = 0;
              for (const k of saltedReadKeys(key, buckets)) total += store[k] ?? 0;
              return total;
            }
          `,
          tests: [
            t('writes rotate over the buckets', "assert.equal(typeof mod.saltedWriteKey, 'function', 'export saltedWriteKey'); assert.deepStrictEqual([0, 1, 2, 3, 4].map((s) => mod.saltedWriteKey('likes:post9', 3, s)), ['likes:post9#0', 'likes:post9#1', 'likes:post9#2', 'likes:post9#0', 'likes:post9#1']);"),
            t('reads list every sub-key', "assert.equal(typeof mod.saltedReadKeys, 'function', 'export saltedReadKeys'); assert.deepStrictEqual(mod.saltedReadKeys('k', 4), ['k#0', 'k#1', 'k#2', 'k#3']);"),
            t('round trip: total equals number of writes', "assert.equal(typeof mod.readTotal, 'function', 'export readTotal'); const store = {}; for (let s = 0; s < 10; s++) { const k = mod.saltedWriteKey('c', 4, s); store[k] = (store[k] ?? 0) + 1; } assert.equal(mod.readTotal(store, 'c', 4), 10); assert.equal(mod.readTotal({ 'c#1': 2 }, 'c', 4), 2, 'missing sub-keys count as 0');"),
          ],
          hints: ['seq % buckets picks the sub-key.', 'readTotal can reuse saltedReadKeys.'],
          why: 'Salting turns one hot key into several keys that hash to different shards, multiplying the write capacity for that item. The price is on the read side: every read becomes a small gather over all sub-keys. That is why salting suits write-heavy counters, and why the bucket count should stay small.',
          skills: ['partitioning'],
        },
        {
          slug: 'local-index-query',
          title: 'Query a local secondary index with scatter-gather',
          prompt: code`
            Simulated shards are arrays of rows \`{ id, ... }\`, each with a local index on other fields. Export \`localIndexQuery(shards, field, value, limit)\` that asks **every** shard for rows where \`row[field] === value\`, merges them, sorts by \`id\` ascending (string comparison), and returns \`{ rows, shardsQueried }\` with at most \`limit\` rows. \`shardsQueried\` is the number of shards asked.
            Each shard only needs to send its own first \`limit\` matches: no shard can contribute more than that to the merged top \`limit\`.
          `,
          starter: starter('localIndexQuery(shards, field, value, limit)'),
          sol: code`
            const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

            export function localIndexQuery(shards, field, value, limit) {
              const partials = shards.map((rows) => rows.filter((r) => r[field] === value).sort(byId).slice(0, limit));
              const rows = partials.flat().sort(byId).slice(0, limit);
              return { rows, shardsQueried: shards.length };
            }
          `,
          tests: [
            t('merges matches from every shard', "assert.equal(typeof mod.localIndexQuery, 'function', 'export localIndexQuery'); const shards = [[{ id: 'o5', c: 'c9' }, { id: 'o1', c: 'c2' }], [{ id: 'o3', c: 'c9' }], [{ id: 'o2', c: 'c9' }, { id: 'o4', c: 'c9' }]]; assert.deepStrictEqual(mod.localIndexQuery(shards, 'c', 'c9', 10), { rows: [{ id: 'o2', c: 'c9' }, { id: 'o3', c: 'c9' }, { id: 'o4', c: 'c9' }, { id: 'o5', c: 'c9' }], shardsQueried: 3 });"),
            t('applies the limit after merging', "const shards = [[{ id: 'b', k: 1 }, { id: 'd', k: 1 }], [{ id: 'a', k: 1 }, { id: 'c', k: 1 }]]; assert.deepStrictEqual(mod.localIndexQuery(shards, 'k', 1, 3).rows.map((r) => r.id), ['a', 'b', 'c']);"),
            t('still asks every shard when nothing matches', "assert.deepStrictEqual(mod.localIndexQuery([[], [{ id: 'x', k: 2 }], []], 'k', 1, 5), { rows: [], shardsQueried: 3 });"),
          ],
          hints: ['Filter, sort and slice each shard, then flatten, sort and slice again.', 'shardsQueried is always shards.length for a local index.'],
          why: 'A local index is cheap to maintain (it lives next to its rows) but every query must fan out to all shards, and the merged result is only correct if each shard sends its own top `limit` and the router re-sorts. The shardsQueried number makes the cost visible: it grows with the cluster even when no shard has a match.',
          skills: ['partitioning'],
        },
        {
          slug: 'build-global-index',
          title: 'Build a global secondary index',
          prompt: code`
            Export \`buildGlobalIndex(shards, field)\`. \`shards\` is an array of arrays of rows \`{ id, ... }\`. Return a plain object mapping each value of \`row[field]\` (as a string key) to an array of \`{ shard, id }\` entries sorted by id ascending. Skip rows where the field is \`undefined\`.
            This is the lookup-table indexing from Arrays & Objects, with the twist that each entry must remember **which shard** holds the row.
          `,
          starter: starter('buildGlobalIndex(shards, field)'),
          sol: code`
            export function buildGlobalIndex(shards, field) {
              const index = {};
              shards.forEach((rows, shard) => {
                for (const row of rows) {
                  if (row[field] === undefined) continue;
                  const key = String(row[field]);
                  if (!Object.hasOwn(index, key)) index[key] = [];
                  index[key].push({ shard, id: row.id });
                }
              });
              for (const key of Object.keys(index)) index[key].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
              return index;
            }
          `,
          tests: [
            t('indexes values with shard locations', "assert.equal(typeof mod.buildGlobalIndex, 'function', 'export buildGlobalIndex'); const shards = [[{ id: 'o3', customer: 'c9' }], [{ id: 'o1', customer: 'c9' }, { id: 'o2', customer: 'c1' }]]; assert.deepStrictEqual(mod.buildGlobalIndex(shards, 'customer'), { c9: [{ shard: 1, id: 'o1' }, { shard: 0, id: 'o3' }], c1: [{ shard: 1, id: 'o2' }] });"),
            t('skips missing fields, stringifies values', "const shards = [[{ id: 'a', tier: 2 }, { id: 'b' }], [{ id: 'c', tier: 2 }]]; assert.deepStrictEqual(mod.buildGlobalIndex(shards, 'tier'), { 2: [{ shard: 0, id: 'a' }, { shard: 1, id: 'c' }] });"),
            t('values that look like Object.prototype keys', "const r = mod.buildGlobalIndex([[{ id: 'x', tag: 'constructor' }]], 'tag'); assert.deepStrictEqual(r.constructor, [{ shard: 0, id: 'x' }]);"),
          ],
          hints: ['forEach gives you the shard index as the second argument.', 'Use Object.hasOwn so a value like "constructor" does not find an inherited property.'],
          why: 'A global index stores "value -> where the rows live", so a query can skip every shard that has no match. Recording the shard alongside the id is what makes it useful across machines. Real systems partition this index by value too, and update it as a second write that can lag behind the base row.',
          skills: ['partitioning', 'data-transformation'],
        },
        {
          slug: 'global-index-query',
          title: 'Answer a query through a global index',
          prompt: code`
            Export \`globalIndexQuery(index, shards, value)\`. \`index\` maps a value to \`[{ shard, id }]\` (as built by buildGlobalIndex); \`shards\` are arrays of rows \`{ id, ... }\`.
            Fetch each entry's row from its shard and return \`{ rows, shardsQueried }\`: rows sorted by id ascending, and the number of **distinct** shards fetched from. Global indexes are often updated asynchronously, so an entry whose row no longer exists is **stale**: skip it (its shard still counts as queried). A value with no entry (including names like \`'toString'\`) gives \`{ rows: [], shardsQueried: 0 }\`.
            This is the read path of this lesson's sharded-store challenge.
          `,
          starter: starter('globalIndexQuery(index, shards, value)'),
          sol: code`
            export function globalIndexQuery(index, shards, value) {
              const entries = Object.hasOwn(index, value) ? index[value] : [];
              const rows = [];
              const touched = new Set();
              for (const { shard, id } of entries) {
                touched.add(shard);
                const row = shards[shard].find((r) => r.id === id);
                if (row) rows.push(row);
              }
              rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
              return { rows, shardsQueried: touched.size };
            }
          `,
          tests: [
            t('fetches only from shards with matches', "assert.equal(typeof mod.globalIndexQuery, 'function', 'export globalIndexQuery'); const shards = [[{ id: 'o3', c: 'c9' }], [{ id: 'o2', c: 'c1' }], [{ id: 'o1', c: 'c9' }, { id: 'o4', c: 'c9' }]]; const index = { c9: [{ shard: 2, id: 'o4' }, { shard: 0, id: 'o3' }, { shard: 2, id: 'o1' }] }; assert.deepStrictEqual(mod.globalIndexQuery(index, shards, 'c9'), { rows: [{ id: 'o1', c: 'c9' }, { id: 'o3', c: 'c9' }, { id: 'o4', c: 'c9' }], shardsQueried: 2 });"),
            t('skips stale entries', "const shards = [[{ id: 'a', k: 'v' }], []]; const index = { v: [{ shard: 0, id: 'a' }, { shard: 1, id: 'gone' }] }; assert.deepStrictEqual(mod.globalIndexQuery(index, shards, 'v'), { rows: [{ id: 'a', k: 'v' }], shardsQueried: 2 });"),
            t('unknown values touch no shard', "assert.deepStrictEqual(mod.globalIndexQuery({}, [[]], 'nope'), { rows: [], shardsQueried: 0 }); assert.deepStrictEqual(mod.globalIndexQuery({}, [[]], 'toString'), { rows: [], shardsQueried: 0 });"),
          ],
          hints: ['Use Object.hasOwn(index, value) before reading the entries.', 'A Set of shard numbers gives the distinct count.'],
          why: 'The global index replaces "ask all N shards" with "ask the index, then only the shards that hold matches". Because index updates usually lag the base data, a robust reader treats a missing row as a stale entry instead of an error. The shardsQueried metric shows the win: 2 shards instead of all of them.',
          skills: ['partitioning', 'consistency'],
          reviewOf: `${C}/data-modeling/sharded-store-challenge`,
        },
        {
          slug: 'rename-denormalized',
          title: 'Price a denormalized rename',
          prompt: code`
            Posts embed a copy of their author's name: \`{ id, authorId, authorName, title }\`. Export \`renameAuthor(posts, authorId, name)\` returning \`{ posts, rowsWritten }\`:
            - a **new** array where each post by that author is a new object with \`authorName: name\`, and every other post is the same object as before (no mutation, as in React State's immutable updates);
            - \`rowsWritten\`: how many posts actually changed (a post that already has the new name is not rewritten).
          `,
          starter: starter('renameAuthor(posts, authorId, name)'),
          sol: code`
            export function renameAuthor(posts, authorId, name) {
              let rowsWritten = 0;
              const next = posts.map((p) => {
                if (p.authorId !== authorId || p.authorName === name) return p;
                rowsWritten++;
                return { ...p, authorName: name };
              });
              return { posts: next, rowsWritten };
            }
          `,
          tests: [
            t('updates every copy and counts writes', "assert.equal(typeof mod.renameAuthor, 'function', 'export renameAuthor'); const posts = [{ id: 1, authorId: 'a', authorName: 'Ada', title: 'x' }, { id: 2, authorId: 'b', authorName: 'Bo', title: 'y' }, { id: 3, authorId: 'a', authorName: 'Ada', title: 'z' }]; const r = mod.renameAuthor(posts, 'a', 'Ada L.'); assert.equal(r.rowsWritten, 2); assert.deepStrictEqual(r.posts.map((p) => p.authorName), ['Ada L.', 'Bo', 'Ada L.']);"),
            t('does not mutate; untouched posts keep identity', "const posts = [{ id: 1, authorId: 'a', authorName: 'Ada' }, { id: 2, authorId: 'b', authorName: 'Bo' }]; const r = mod.renameAuthor(posts, 'a', 'Z'); assert.equal(posts[0].authorName, 'Ada'); assert.notEqual(r.posts, posts); assert.equal(r.posts[1], posts[1]); assert.notEqual(r.posts[0], posts[0]);"),
            t('already-current copies are not rewritten', "const posts = [{ id: 1, authorId: 'a', authorName: 'New' }, { id: 2, authorId: 'a', authorName: 'Old' }]; const r = mod.renameAuthor(posts, 'a', 'New'); assert.equal(r.rowsWritten, 1); assert.equal(r.posts[0], posts[0]);"),
          ],
          hints: ['map over posts and return the same object when nothing changes.', 'Count only the posts you actually copy.'],
          why: 'The rowsWritten count is the hidden cost of denormalization: one logical change ("Ada renamed herself") becomes one write per copy, possibly across many shards. Skipping already-current rows makes the update idempotent and safe to retry, the property the next module\'s at-least-once consumers depend on.',
          skills: ['schema-design', 'immutability'],
        },
        {
          slug: 'denormalized-counter-sqlite',
          title: 'Keep a denormalized counter correct with a transaction',
          prompt: code`
            This uses real \`node:sqlite\`. The tests create:
            \`authors (id INTEGER PRIMARY KEY, name TEXT, post_count INTEGER NOT NULL DEFAULT 0)\` and \`posts (id INTEGER PRIMARY KEY, author_id INTEGER NOT NULL, title TEXT NOT NULL)\`.
            \`post_count\` is a denormalized copy of "how many posts this author has", so profile pages need no COUNT query.
            Export \`addPost(db, { id, authorId, title })\` that, inside one transaction (\`BEGIN\` / \`COMMIT\`, \`ROLLBACK\` on any error), inserts the post and increments the author's \`post_count\`, then returns the new count.
            If the author does not exist (the UPDATE changes 0 rows), throw an Error and roll back so no orphan post remains. Errors from the INSERT (such as a duplicate post id) must also roll back and rethrow. Use parameterized statements (\`?\`), as in SQL & Data Modeling.
          `,
          starter: starter('addPost(db, { id, authorId, title })'),
          sol: code`
            export function addPost(db, { id, authorId, title }) {
              db.exec('BEGIN');
              try {
                db.prepare('INSERT INTO posts (id, author_id, title) VALUES (?, ?, ?)').run(id, authorId, title);
                const r = db.prepare('UPDATE authors SET post_count = post_count + 1 WHERE id = ?').run(authorId);
                if (r.changes === 0) throw new Error('unknown author ' + authorId);
                const { post_count } = db.prepare('SELECT post_count FROM authors WHERE id = ?').get(authorId);
                db.exec('COMMIT');
                return post_count;
              } catch (err) {
                db.exec('ROLLBACK');
                throw err;
              }
            }
          `,
          tests: [
            t('inserts and increments together', "assert.equal(typeof mod.addPost, 'function', 'export addPost'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec(\"CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT, post_count INTEGER NOT NULL DEFAULT 0); CREATE TABLE posts (id INTEGER PRIMARY KEY, author_id INTEGER NOT NULL, title TEXT NOT NULL); INSERT INTO authors (id, name) VALUES (1, 'Ada');\"); assert.equal(mod.addPost(db, { id: 10, authorId: 1, title: 'a' }), 1); assert.equal(mod.addPost(db, { id: 11, authorId: 1, title: 'b' }), 2); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM posts').get().n, 2);"),
            t('unknown author rolls back the insert', "const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec(\"CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT, post_count INTEGER NOT NULL DEFAULT 0); CREATE TABLE posts (id INTEGER PRIMARY KEY, author_id INTEGER NOT NULL, title TEXT NOT NULL);\"); assert.throws(() => mod.addPost(db, { id: 1, authorId: 99, title: 'x' })); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM posts').get().n, 0, 'no orphan post'); assert.equal(db.isTransaction, false, 'transaction must be closed');"),
            t('duplicate post id leaves the counter alone', "const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec(\"CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT, post_count INTEGER NOT NULL DEFAULT 0); CREATE TABLE posts (id INTEGER PRIMARY KEY, author_id INTEGER NOT NULL, title TEXT NOT NULL); INSERT INTO authors (id, name) VALUES (1, 'Ada');\"); mod.addPost(db, { id: 5, authorId: 1, title: 'a' }); assert.throws(() => mod.addPost(db, { id: 5, authorId: 1, title: 'dup' })); assert.equal(db.prepare('SELECT post_count FROM authors WHERE id = 1').get().post_count, 1); assert.equal(mod.addPost(db, { id: 6, authorId: 1, title: 'c' }), 2, 'connection still usable');"),
          ],
          hints: ['Wrap everything after BEGIN in try/catch; ROLLBACK in the catch and rethrow.', 'The UPDATE result has a `changes` property: 0 means no such author.'],
          why: 'A denormalized counter is only trustworthy if it changes atomically with the rows it counts. Inside one database a transaction gives that for free, which is a strong argument for keeping such pairs on the same shard (partition posts by author). Across shards you would need the outbox and idempotent consumers from the next module instead.',
          skills: ['sql-transactions', 'schema-design'],
        },
      ],
      ['partitioning']
    ),
    writtenEx({
      slug: 'review-denormalized-listings',
      title: 'Design review: denormalized marketplace listings',
      difficulty: 2,
      format: 'pr-review',
      skills: ['schema-design', 'system-design'],
      prompt: code`
        A marketplace stores 40 million listings, hash-partitioned by \`listingId\` over 32 shards. A proposal says:

        > "To make search-result pages a single read, copy \`sellerName\`, \`sellerRating\` (recomputed after every review, roughly 200,000 reviews/day) and \`sellerCountry\` into every listing row. Add a local secondary index on \`category\` on each shard so 'browse category' pages work. Sellers have up to 50,000 listings."

        Review the proposal. For each copied field and for the index, say whether you agree, what it costs (estimate writes where you can), and what you would do instead. Refer to the normalization and joins from SQL & Data Modeling and the indexes from Advanced SQL.
      `,
      starter: 'Copied fields:\n\nCategory index:\n\nRecommendation:\n',
      solution: code`
        Copied fields:
        - sellerName: changes rarely, so copying it is reasonable. A rename fans out to up to 50,000 listing rows across many shards, which must be done by an idempotent background job (skip rows that already have the new name) and tolerated as briefly stale.
        - sellerRating: changes on every review. With 200,000 reviews a day and sellers owning thousands of listings, copying it means potentially hundreds of millions of row writes per day, all for a number that only needs to be roughly current. Keep it normalized in a sellers table (or a seller-profile cache keyed by sellerId) and fetch it per page by sellerId; or copy a rounded rating refreshed on a schedule.
        - sellerCountry: effectively immutable and used for filtering, a good candidate to copy.

        Category index: with listings placed by listingId, a local index on category means every "browse category" page is a scatter-gather to all 32 shards, merging and re-sorting the top results, so latency is the slowest shard's and load multiplies by 32. Use a global secondary index partitioned by category (accepting asynchronous lag), or a separate search/read model built from listing change events.

        Recommendation: copy only stable fields, keep volatile ones normalized or cached, run fan-out updates as idempotent background jobs, and serve category browsing from a global index or search index rather than per-shard local indexes.
      `,
      rubric: [
        { id: 'volatility', label: 'Distinguishes fields by how often they change, accepting stable copies (country, maybe name) and rejecting the frequently changing rating.' },
        { id: 'write-amplification', label: 'Estimates the write amplification of copying the rating (reviews per day times listings per seller) as a concrete magnitude.' },
        { id: 'scatter-gather', label: 'Explains that a local category index forces every browse page to query all 32 shards and merge.' },
        { id: 'global-alternative', label: 'Proposes a global secondary index or separate search/read model for category, noting its update lag.' },
        { id: 'safe-fanout', label: 'Says how fan-out updates should run (background, idempotent, tolerating brief staleness).' },
      ],
      hints: ['For each field, ask how often it changes and how many rows hold a copy.', 'Where were listings placed, and does a category query know which shard to ask?'],
      explanation:
        'Denormalization is a read-versus-write trade, and its price is "change frequency times number of copies". Stable fields are cheap to copy; volatile ones explode into write storms. Secondary indexes on a sharded table force a choice between local indexes (cheap writes, scatter-gather reads) and global ones (targeted reads, extra lagging writes), and a good review makes that choice explicit.',
    }),
    codeEx({
      slug: 'sharded-store-challenge',
      title: 'Challenge: a sharded store with a global secondary index',
      difficulty: 3,
      prompt: code`
        Simulate a tiny sharded database. Export \`createShardedStore({ shardCount, indexedFields })\` returning:

        - \`shardOf(id)\`: \`fnv1a(id) % shardCount\` (32-bit FNV-1a: start \`0x811c9dc5\`, per char \`h ^= code; h = Math.imul(h, 0x01000193) >>> 0\`, return \`h >>> 0\`).
        - \`put(record)\`: store a **copy** of \`record\` (it has a string \`id\`) on its shard, inserting or replacing. Keep a global index for every field in \`indexedFields\`; on replace, remove the old values' entries first.
        - \`get(id)\`: a copy of the record, or \`undefined\`.
        - \`remove(id)\`: delete the record and its index entries; return whether it existed.
        - \`findBy(field, value)\`: return \`{ rows, shardsQueried }\` with rows (copies) sorted by id ascending. For an indexed field, use the index: \`shardsQueried\` is the number of distinct shards holding matches. For any other field, scatter-gather: check every shard, \`shardsQueried = shardCount\`.

        Index values can be any type (numbers, strings), so compare with the value itself rather than a stringified key.
      `,
      starter: starter('createShardedStore({ shardCount, indexedFields })'),
      solution: code`
        const fnv1a = (s) => {
          let h = 0x811c9dc5;
          for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 0x01000193) >>> 0;
          }
          return h >>> 0;
        };

        export function createShardedStore({ shardCount, indexedFields }) {
          const shards = Array.from({ length: shardCount }, () => new Map());
          const indexes = new Map(indexedFields.map((f) => [f, new Map()])); // field -> value -> Set(id)
          const shardOf = (id) => fnv1a(id) % shardCount;
          const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

          const unindex = (rec) => {
            for (const [field, idx] of indexes) {
              const ids = idx.get(rec[field]);
              if (!ids) continue;
              ids.delete(rec.id);
              if (ids.size === 0) idx.delete(rec[field]);
            }
          };
          const index = (rec) => {
            for (const [field, idx] of indexes) {
              if (rec[field] === undefined) continue;
              if (!idx.has(rec[field])) idx.set(rec[field], new Set());
              idx.get(rec[field]).add(rec.id);
            }
          };

          return {
            shardOf,
            put(record) {
              const shard = shards[shardOf(record.id)];
              const old = shard.get(record.id);
              if (old) unindex(old);
              const copy = { ...record };
              shard.set(record.id, copy);
              index(copy);
            },
            get(id) {
              const rec = shards[shardOf(id)].get(id);
              return rec ? { ...rec } : undefined;
            },
            remove(id) {
              const shard = shards[shardOf(id)];
              const old = shard.get(id);
              if (!old) return false;
              unindex(old);
              shard.delete(id);
              return true;
            },
            findBy(field, value) {
              if (indexes.has(field)) {
                const ids = [...(indexes.get(field).get(value) ?? [])];
                const touched = new Set(ids.map(shardOf));
                const rows = ids.map((id) => ({ ...shards[shardOf(id)].get(id) })).sort(byId);
                return { rows, shardsQueried: touched.size };
              }
              const rows = [];
              for (const shard of shards) for (const rec of shard.values()) if (rec[field] === value) rows.push({ ...rec });
              return { rows: rows.sort(byId), shardsQueried: shardCount };
            },
          };
        }
      `,
      tests: [
        t('places records by hash and reads them back', FNV + "assert.equal(typeof mod.createShardedStore, 'function', 'export createShardedStore'); const s = mod.createShardedStore({ shardCount: 8, indexedFields: ['customer'] }); for (const id of ['o1', 'o2', 'o3', 'o4']) assert.equal(s.shardOf(id), fnv1a(id) % 8); s.put({ id: 'o1', customer: 'c9', total: 5 }); assert.deepStrictEqual(s.get('o1'), { id: 'o1', customer: 'c9', total: 5 }); assert.equal(s.get('nope'), undefined);"),
        t('indexed queries touch only shards with matches', FNV + "const s = mod.createShardedStore({ shardCount: 16, indexedFields: ['customer'] }); const ids = Array.from({ length: 40 }, (_, i) => 'o' + i); ids.forEach((id, i) => s.put({ id, customer: i % 10 === 0 ? 'vip' : 'c' + i })); const r = s.findBy('customer', 'vip'); const exp = ['o0', 'o10', 'o20', 'o30']; assert.deepStrictEqual(r.rows.map((x) => x.id), exp); assert.equal(r.shardsQueried, new Set(exp.map((id) => fnv1a(id) % 16)).size); const scan = s.findBy('total', undefined); assert.equal(scan.shardsQueried, 16, 'non-indexed field scatters to every shard');"),
        t('updates move index entries', "const s = mod.createShardedStore({ shardCount: 4, indexedFields: ['status', 'tier'] }); s.put({ id: 'a', status: 'open', tier: 1 }); s.put({ id: 'b', status: 'open', tier: 2 }); s.put({ id: 'a', status: 'closed', tier: 1 }); assert.deepStrictEqual(s.findBy('status', 'open').rows.map((r) => r.id), ['b']); assert.deepStrictEqual(s.findBy('status', 'closed').rows, [{ id: 'a', status: 'closed', tier: 1 }]); assert.deepStrictEqual(s.findBy('tier', 1).rows.map((r) => r.id), ['a'], 'numbers are index values too'); assert.deepStrictEqual(s.findBy('tier', '1').rows, [], 'do not stringify values');"),
        t('remove cleans the index; stored data is copied', "const s = mod.createShardedStore({ shardCount: 4, indexedFields: ['status'] }); const rec = { id: 'x', status: 'open' }; s.put(rec); rec.status = 'hacked'; assert.equal(s.get('x').status, 'open', 'put must store a copy'); const got = s.get('x'); got.status = 'mutated'; assert.equal(s.findBy('status', 'open').rows[0].status, 'open', 'get must return a copy'); assert.equal(s.remove('x'), true); assert.equal(s.remove('x'), false); assert.deepStrictEqual(s.findBy('status', 'open'), { rows: [], shardsQueried: 0 }); const scan = s.findBy('other', 1); assert.deepStrictEqual(scan, { rows: [], shardsQueried: 4 });"),
      ],
      hints: [
        'Use one Map per shard (id -> record) and, per indexed field, a Map from value to a Set of ids.',
        'On put, if the id already exists, remove its old index entries before adding the new ones.',
        'For indexed findBy, the distinct shards are new Set(ids.map(shardOf)).size.',
      ],
      explanation:
        'This store puts the lesson together: hash placement decides where a row lives, a global index answers queries on another field while touching only the shards that hold matches, and anything not indexed falls back to scatter-gather across every shard. The subtle part is index maintenance: an update must remove the old value\'s entry or the index returns rows that no longer match. Keying the index by the real value (a Map, not an object) keeps 1 and "1" distinct, and copying on put and get stops callers from silently changing stored data behind the index\'s back.',
      skills: ['partitioning', 'schema-design'],
    }),
  ]
);

export default module_('scaling-writes', 'Scaling Writes & Data', [partitioning, dataModeling]);
