import { lesson, fnEx, quiz, outputEx, writtenEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: systems-view ----------
// Cache clusters, shards, and rate limiters are SIMULATED as plain arrays and
// functions. Expected values below are computed at BUILD TIME with reference
// implementations of exactly the contracts stated in each prompt.

const ID = 'algorithms/sorting/systems-view';

// ----- reference implementations (build-time test vectors) -----
// FNV-1a over the char codes, then the MurmurHash3 32-bit finalizer so that
// similar short keys ('user:1', 'user:2') spread across the whole ring.
const hash32 = (s) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
};
const buildRing = (nodes, vnodes) => {
  const ring = [];
  for (const node of nodes) for (let i = 0; i < vnodes; i++) ring.push([hash32(node + '#' + i), node]);
  return ring.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
};
const ringLookup = (ring, point) => {
  let lo = 0;
  let hi = ring.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ring[mid][0] < point) lo = mid + 1;
    else hi = mid;
  }
  return ring[lo === ring.length ? 0 : lo][1];
};
const bloomIdx = (w, m, k) => Array.from({ length: k }, (_, i) => hash32(i + ':' + w) % m);
const bloomBuild = (words, m, k) => {
  const bits = new Array(m).fill(0);
  for (const w of words) for (const i of bloomIdx(w, m, k)) bits[i] = 1;
  return bits;
};
const bloomCheck = (bits, w, k) => bloomIdx(w, bits.length, k).every((i) => bits[i] === 1);
const addNodeMoves = (nodes, vnodes, keys, newNode) => {
  const before = buildRing(nodes, vnodes);
  const after = buildRing([...nodes, newNode], vnodes);
  const moved = [];
  const from = {};
  for (const key of keys) {
    const a = ringLookup(before, hash32(key));
    const b = ringLookup(after, hash32(key));
    if (a !== b) {
      moved.push(key);
      from[a] = (from[a] ?? 0) + 1;
    }
  }
  return { moved: moved.sort(), from };
};
const movedKeys = (keys, oldN, newN) => keys.filter((k) => hash32(k) % oldN !== hash32(k) % newN).length;

const KEYS = Array.from({ length: 12 }, (_, i) => 'user:' + (i + 1));
const KEYS2 = ['cart:a', 'cart:b', 'cart:c', 'cart:d', 'cart:e', 'cart:f', 'cart:g', 'cart:h'];
const BLOOM_WORDS = ['alice', 'bob', 'carol'];
const BLOOM_BITS = bloomBuild(BLOOM_WORDS, 16, 2);
// find a word that is NOT in the set but the filter still says "maybe" (a false positive)
const FALSE_POSITIVE = (() => {
  for (let i = 0; i < 500; i++) {
    const w = 'u' + i;
    if (bloomCheck(BLOOM_BITS, w, 2)) return w;
  }
  throw new Error('no false positive found for the bloom test vector');
})();
const TRUE_NEGATIVE = (() => {
  for (let i = 0; i < 500; i++) {
    const w = 'n' + i;
    if (!bloomCheck(BLOOM_BITS, w, 2)) return w;
  }
  throw new Error('no negative found');
})();

const HASH_SRC = code`
  function hash32(s) {
    let h = 0x811c9dc5;                 // FNV-1a offset basis
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);     // FNV prime, exact 32-bit multiply
    }
    h ^= h >>> 16;                      // finalizer: mix high bits into low bits
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return h >>> 0;                     // unsigned 32-bit result
  }
`;
const HASH_MD =
  'Use this deterministic string hash (copy it into your file; it is restated in every prompt so each function stands alone):\n\n```js\n' +
  HASH_SRC +
  '\n```';
const RING_SRC = code`
  function buildRing(nodes, vnodes) {
    const ring = [];
    for (const node of nodes) for (let i = 0; i < vnodes; i++) ring.push([hash32(node + '#' + i), node]);
    return ring.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  }
  function ringLookup(ring, point) {
    let lo = 0;
    let hi = ring.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ring[mid][0] < point) lo = mid + 1;
      else hi = mid;
    }
    return ring[lo === ring.length ? 0 : lo][1];
  }
`;
const RING_MD =
  'A ring is an array of `[position, node]` pairs sorted by position ascending (ties broken by node name ascending). Building it: for each node and each `i` from `0` to `vnodes - 1`, add `[hash32(node + "#" + i), node]` (these are the *virtual nodes*). Looking up a point: the owner is the FIRST entry whose position is `>= point`; if no entry qualifies, wrap around to the first entry.';

const systemsLesson = lesson(
  'systems-view',
  'Systems view: algorithms at scale',
  `
## The data structures inside distributed systems

When a system outgrows one machine, its hardest problems turn into the algorithms from this course. In this lesson the systems are **simulated** as plain arrays and functions (no real cluster), but the code is the same logic real caches, databases and rate limiters run.

- **Which server holds this key?** A cache cluster or a sharded database must map every key to a node. \`hash(key) % N\` works until N changes. Then almost every key moves, and a cache cluster loses most of its hits at once. **Consistent hashing** fixes this: nodes and keys are hashed onto a ring (a sorted array), and a key belongs to the first node position at or after it. Finding that position is the \`lowerBound\` binary search from *Binary search variants*, with a wrap-around.
- **Top-k at scale.** "The 10 most-viewed videos out of a billion views" cannot sort everything. A min-heap of size k keeps the current top k in O(n log k) time and O(k) memory. It extends \`topKFrequent\` from *Frequency counting with Maps*.
- **Merging k sorted streams.** A database merges sorted files, and a feed merges sorted timelines. That is the parallel-pointer \`mergeSorted\` from *Converging and parallel pointers*, extended to k inputs.
- **"Have we seen this?" with little memory.** A **Bloom filter** is a bit array plus k hash functions. It answers "definitely not" or "maybe", and it never gives a false "no". Databases use one to skip disk reads for keys that are not there.
- **Sliding windows over time.** Rate limiters count requests in the last N milliseconds. On a sorted array of timestamps, that count is two binary searches. It is the *Sliding windows* idea applied to time.

### Worked example: a ring lookup

~~~js
const ring = [[10, 'A'], [40, 'B'], [70, 'C']];   // sorted by position
function ringLookup(ring, point) {
  let lo = 0, hi = ring.length;
  while (lo < hi) {                                  // lowerBound on position
    const mid = (lo + hi) >> 1;
    if (ring[mid][0] < point) lo = mid + 1;
    else hi = mid;
  }
  return ring[lo === ring.length ? 0 : lo][1];       // wrap past the end
}
ringLookup(ring, 35);   // 'B': first position >= 35 is 40
ringLookup(ring, 95);   // 'A': nothing >= 95, so wrap to the start
~~~

The loop is exactly \`lowerBound\`: it finds the first index whose position is \`>= point\`. The only new idea is the last line. A ring has no end, so "past the last position" wraps to the first node. If a node is added at position 55, only the keys between 41 and 55 move (from C to the new node). Every other key keeps its owner. With \`% N\`, adding one server moves most keys.

Real systems give each server many **virtual nodes** (many positions on the ring), so the load spreads evenly and a departing server's keys scatter across all the others instead of landing on one neighbor.

### Common mistakes

- Using \`hash % N\` for a cache cluster that will grow, then losing most of the cache on every scale-up.
- Treating a Bloom filter "maybe" as "yes". It can be a false positive, so it can only skip work, never confirm it.
- Sorting a whole stream to get the top 10, when a size-k heap needs O(k) memory.
- Forgetting the wrap-around in the ring lookup, which crashes or misroutes keys hashed past the last node.
`,
  [
    quiz({
      slug: 'quiz-mod-n-remap',
      prompt:
        'A cache cluster places keys with `hash(key) % N`. It grows from 4 to 5 servers. Roughly what fraction of keys now map to a DIFFERENT server?',
      options: [
        'About 80%: a key stays only if hash % 4 equals hash % 5, which is rare',
        'About 20%: only the keys that now belong to the new server\'s share have to move',
        'None: hashing is deterministic',
        'Exactly 50%',
      ],
      answer: 0,
      skills: ['system-design', 'partitioning'],
      hints: ['Try hashes 0 to 19 and compare h % 4 with h % 5.'],
      explanation:
        'Changing the modulus reshuffles almost everything: for h from 0 to 19, h % 4 equals h % 5 only for 0, 1, 2 and 3, which is 4 of 20. So about 80% of keys move, and a cache cluster suddenly misses on most keys and floods the database. Consistent hashing moves only about 1/N of keys, the share the new server takes over.',
    }),
    quiz({
      slug: 'quiz-bloom-guarantee',
      prompt: 'A database checks a Bloom filter before reading a key from disk. Which statement is true?',
      options: [
        '"Not present" is always correct, so the disk read can be skipped. "Maybe present" can be wrong, so the disk must still be checked.',
        '"Maybe present" is always correct, but "not present" can be wrong',
        'Both answers are always correct',
        'A Bloom filter stores the keys themselves, compressed',
      ],
      answer: 0,
      skills: ['system-design'],
      hints: ['Adding a key sets bits. Can another key\'s bits cover all of yours?'],
      explanation:
        'Adding a key sets its k bits, and bits are never cleared. So if any of a key\'s bits is 0, the key was definitely never added. If all k bits are 1, other keys may have set them, so the answer is only "maybe". That one-sided guarantee is what makes the filter useful: it can safely skip work, but never confirm a key.',
    }),
    quiz({
      slug: 'quiz-heap-top-k',
      prompt:
        'You need the 100 highest scores from a stream of 1 billion events, and memory is limited. Which approach fits?',
      options: [
        'Keep a min-heap of size 100: push each score, and pop the minimum when the size exceeds 100. O(n log k) time, O(k) memory.',
        'Store everything and sort descending: O(n log n) time, O(n) memory',
        'Keep a max-heap of all scores',
        'Binary search each score into an unsorted array',
      ],
      answer: 0,
      skills: ['system-design'],
      hints: ['Which element must be evicted when a new score beats the current top 100?'],
      explanation:
        'The root of a size-k min-heap is the weakest of the current top k, which is exactly the element a better score replaces. Each event costs O(log k) and memory stays at k items however long the stream runs. Sorting would need all 1 billion scores in memory at once.',
    }),
    quiz({
      slug: 'quiz-merge-k',
      prompt:
        'A search service gets sorted results from 20 shards and must return one merged, sorted list. What is the efficient merge?',
      options: [
        'A k-way merge: repeatedly take the smallest head among the 20 lists (with a heap: O(N log k))',
        'Concatenate all lists and sort: always the best',
        'Merge the lists with nested loops comparing every pair: O(N²)',
        'Return the shard with the most results',
      ],
      answer: 0,
      skills: ['system-design'],
      hints: ['Each list is already sorted. Which element could be the next overall smallest?'],
      explanation:
        'Because each shard\'s list is sorted, the next smallest overall item must be one of the 20 current heads. A heap of heads finds it in O(log k), giving O(N log k) total. It is the two-pointer merge from earlier in this course, generalized to k pointers. It is also how databases merge sorted files and how feeds merge timelines.',
    }),
    outputEx({
      slug: 'output-mod-n-moves',
      code: code`
        const keys = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
        const moved = keys.filter((k) => k % 3 !== k % 4);
        console.log('moved', moved.length, 'of', keys.length);
        console.log(moved.join(','));
      `,
      skills: ['partitioning'],
      hints: ['k % 3 equals k % 4 only while k is below 3 (and again at 12).'],
      explanation:
        'For k from 0 to 11, k % 3 and k % 4 agree only for 0, 1 and 2. Every other key changes server, so 9 of 12 keys (75%) move when a 3-node cluster becomes 4 nodes. This simulation shows why modulo placement is a bad fit for clusters that change size.',
    }),
    outputEx({
      slug: 'output-ring-wrap',
      code: code`
        const ring = [[10, 'A'], [40, 'B'], [70, 'C']];
        const owner = (p) => (ring.find(([pos]) => pos >= p) ?? ring[0])[1];
        console.log([5, 10, 41, 70, 99].map(owner).join(' '));
        ring.splice(2, 0, [55, 'D']);
        console.log([5, 10, 41, 70, 99].map(owner).join(' '));
      `,
      skills: ['partitioning'],
      hints: ['Owner = first position >= point, or the first entry if none. After the splice the ring is 10, 40, 55, 70.'],
      explanation:
        'Before: 5 and 10 go to A (10 >= both), 41 and 70 go to C, and 99 wraps to A. After inserting D at 55, only point 41 changes owner (C to D), because D took over the arc from 41 to 55. Every other point keeps its owner. That is the consistent-hashing property: adding a node moves only the keys in the new arc.',
    }),
    ...variants(
      [
        {
          slug: 'hash32',
          title: 'A deterministic string hash',
          fn: 'hash32',
          prompt:
            'Every placement scheme starts with a hash that every server agrees on. Export `hash32(s)`: 32-bit FNV-1a followed by a mixing finalizer. Start with `h = 0x811c9dc5`. For each character: `h ^= charCode`, then `h = Math.imul(h, 0x01000193)`. Then finalize: `h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;` and return `h >>> 0` (an unsigned 32-bit integer). The rest of this lesson uses this function.',
          starter: 'export function hash32(s) {\n  // fold each char code into h, keep it unsigned 32-bit\n}\n',
          solution: `export ${HASH_SRC}\n`,
          cases: [
            { args: [''], expect: hash32('') },
            { args: ['a'], expect: hash32('a') },
            { args: ['user:2'], expect: hash32('user:2') },
            { args: ['user:1'], expect: hash32('user:1') },
            { args: ['a much longer key that overflows 32 bits'], expect: hash32('a much longer key that overflows 32 bits') },
          ],
          hint: 'Use `Math.imul` for the multiplies, because plain `*` loses precision once the product passes 2^53. Finish with `h >>> 0` so the result is never negative.',
          why: 'FNV-1a is a simple, widely used non-cryptographic hash. The finalizer (from MurmurHash3) matters for placement: without it, similar keys like `user:1` and `user:2` land close together and pile onto one node of the ring. `Math.imul` gives exact 32-bit multiplication, so the result is the same on every machine and every run. Deterministic hashing is what lets 40 stateless servers agree on where a key lives without talking to each other.',
          skills: ['hash-maps'],
        },
        {
          slug: 'moved-keys',
          title: 'Measure modulo reshuffling',
          fn: 'movedKeys',
          prompt: `Export \`movedKeys(keys, oldN, newN)\` returning how many keys get a different server when placement \`hash32(key) % N\` changes from \`oldN\` to \`newN\` servers.\n\n${HASH_MD}`,
          starter: 'export function movedKeys(keys, oldN, newN) {\n  // compare hash32(key) % oldN with hash32(key) % newN\n}\n',
          solution: `${HASH_SRC}\nexport function movedKeys(keys, oldN, newN) {\n  return keys.filter((k) => hash32(k) % oldN !== hash32(k) % newN).length;\n}\n`,
          cases: [
            { args: [KEYS, 4, 5], expect: movedKeys(KEYS, 4, 5) },
            { args: [KEYS2, 3, 4], expect: movedKeys(KEYS2, 3, 4) },
            { args: [KEYS, 4, 4], expect: 0 },
            { args: [[], 2, 3], expect: 0 },
          ],
          hint: 'Copy hash32 into your file, then filter keys whose two remainders differ.',
          why: `With 12 keys going from 4 to 5 servers, ${movedKeys(KEYS, 4, 5)} keys move in this data set. That is the cache-miss storm consistent hashing avoids. Measuring it with a pure function is a small version of what capacity planners do before resizing a cluster.`,
          skills: ['partitioning'],
        },
        {
          slug: 'build-ring',
          title: 'Build a ring with virtual nodes',
          fn: 'buildRing',
          prompt: `Export \`buildRing(nodes, vnodes)\` returning the consistent-hashing ring.\n\n${RING_MD}\n\n${HASH_MD}`,
          starter: 'export function buildRing(nodes, vnodes) {\n  // push [hash32(node + "#" + i), node] for every vnode, then sort\n}\n',
          solution: `${HASH_SRC}\nexport function buildRing(nodes, vnodes) {\n  const ring = [];\n  for (const node of nodes) for (let i = 0; i < vnodes; i++) ring.push([hash32(node + '#' + i), node]);\n  return ring.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));\n}\n`,
          cases: [
            { args: [['A', 'B'], 1], expect: buildRing(['A', 'B'], 1) },
            { args: [['cache-1', 'cache-2', 'cache-3'], 2], expect: buildRing(['cache-1', 'cache-2', 'cache-3'], 2) },
            { args: [['solo'], 3], expect: buildRing(['solo'], 3) },
            { args: [[], 4], expect: [] },
          ],
          hint: 'Use a numeric comparator `a[0] - b[0]`. A default sort would compare the pairs as strings.',
          why: 'The ring is just a sorted array, which is why lookups can binary search it. Virtual nodes give each server several positions, so the arcs between positions even out and no single server owns a huge slice of the key space. The numeric comparator matters: the default sort would order positions as strings, which is the classic sorting bug from this module.',
          skills: ['partitioning', 'sorting'],
        },
        {
          slug: 'ring-lookup',
          title: 'Find a key\'s owner on the ring',
          fn: 'ringLookup',
          reviewOf: `${ID}/add-node-moves`,
          prompt:
            'Export `ringLookup(ring, point)` where `ring` is a non-empty array of `[position, node]` pairs sorted by position. Return the node of the FIRST entry whose position is `>= point`, or the first entry\'s node if none qualifies (wrap around). Use binary search (the `lowerBound` from *Binary search variants*), not a linear scan.',
          starter: 'export function ringLookup(ring, point) {\n  // lowerBound on ring[i][0], then wrap past the end\n}\n',
          solution: code`
            export function ringLookup(ring, point) {
              let lo = 0;
              let hi = ring.length;
              while (lo < hi) {
                const mid = (lo + hi) >> 1;
                if (ring[mid][0] < point) lo = mid + 1;
                else hi = mid;
              }
              return ring[lo === ring.length ? 0 : lo][1];
            }
          `,
          cases: [
            { args: [[[10, 'A'], [40, 'B'], [70, 'C']], 35], expect: 'B' },
            { args: [[[10, 'A'], [40, 'B'], [70, 'C']], 40], expect: 'B' },
            { args: [[[10, 'A'], [40, 'B'], [70, 'C']], 95], expect: 'A' },
            { args: [[[10, 'A'], [40, 'B'], [70, 'C']], 0], expect: 'A' },
            { args: [[[5, 'X']], 6], expect: 'X' },
            { args: [[[1, 'A'], [2, 'B'], [3, 'A'], [9, 'C']], 3], expect: 'A' },
          ],
          nudge: "This is lowerBound on positions, plus one extra rule for points past the last position.",
          hint: 'If ring[mid][0] < point, the owner is to the right (lo = mid + 1). Otherwise mid may be the owner (hi = mid). When lo reaches ring.length, use index 0.',
          why: 'A ring lookup is lowerBound plus a wrap. With thousands of virtual nodes, the O(log n) search matters because it runs on every cache get. The second case shows the boundary: a point equal to a position belongs to that node. The single-node case shows that wrapping is just "the first node owns everything past the end".',
          skills: ['partitioning', 'binary-search'],
        },
        {
          slug: 'bloom-build',
          title: 'Build a Bloom filter',
          fn: 'bloomBuild',
          prompt: `Export \`bloomBuild(words, m, k)\` returning an array of \`m\` bits (numbers 0 or 1). For each word and each \`i\` from \`0\` to \`k - 1\`, set bit \`hash32(i + ":" + word) % m\` to 1.\n\n${HASH_MD}`,
          starter: 'export function bloomBuild(words, m, k) {\n  // start with m zeros; each word sets k bits\n}\n',
          solution: `${HASH_SRC}\nexport function bloomBuild(words, m, k) {\n  const bits = new Array(m).fill(0);\n  for (const w of words) {\n    for (let i = 0; i < k; i++) bits[hash32(i + ':' + w) % m] = 1;\n  }\n  return bits;\n}\n`,
          cases: [
            { args: [BLOOM_WORDS, 16, 2], expect: BLOOM_BITS },
            { args: [['x'], 8, 3], expect: bloomBuild(['x'], 8, 3) },
            { args: [[], 4, 2], expect: [0, 0, 0, 0] },
            { args: [['a', 'b', 'c', 'd', 'e', 'f'], 32, 3], expect: bloomBuild(['a', 'b', 'c', 'd', 'e', 'f'], 32, 3) },
          ],
          hint: 'Use `new Array(m).fill(0)`. Prefixing with `i + ":"` turns one hash function into k different ones.',
          why: 'A Bloom filter stores no words at all, only bits, so a million keys can fit in about a megabyte. Salting one hash with the index `i` is a cheap way to get k independent-looking hash functions. Bits are only ever set, never cleared, and that is what makes the "definitely not" answer trustworthy.',
          skills: ['hash-maps'],
        },
        {
          slug: 'bloom-check',
          title: 'Query a Bloom filter',
          fn: 'bloomCheck',
          prompt: `Export \`bloomCheck(bits, word, k)\` returning \`true\` ("maybe present") if ALL k bits \`hash32(i + ":" + word) % bits.length\` (for \`i\` from \`0\` to \`k - 1\`) are 1, otherwise \`false\` ("definitely absent").\n\nThe tests use the filter built from \`["alice", "bob", "carol"]\` with m = 16 and k = 2. One test checks a word that was never added but still returns \`true\`: a real false positive.\n\n${HASH_MD}`,
          starter: 'export function bloomCheck(bits, word, k) {\n  // every one of the k bits must be 1\n}\n',
          solution: `${HASH_SRC}\nexport function bloomCheck(bits, word, k) {\n  for (let i = 0; i < k; i++) {\n    if (bits[hash32(i + ':' + word) % bits.length] !== 1) return false;\n  }\n  return true;\n}\n`,
          cases: [
            { args: [BLOOM_BITS, 'alice', 2], expect: true },
            { args: [BLOOM_BITS, 'carol', 2], expect: true },
            { args: [BLOOM_BITS, TRUE_NEGATIVE, 2], expect: false },
            { args: [BLOOM_BITS, FALSE_POSITIVE, 2], expect: true },
            { args: [[0, 0, 0, 0], 'anything', 3], expect: false },
          ],
          hint: 'Return false as soon as one bit is 0. Only if all k bits are 1 is the answer "maybe".',
          why: `The test word "${FALSE_POSITIVE}" was never added, yet all its bits were set by other words. That is a false positive, and it is why a "true" can only mean "go check the real store". Added words always return true, because their own bits were set and bits are never cleared. This is the guarantee databases rely on to skip disk reads for absent keys.`,
          skills: ['hash-maps'],
        },
        {
          slug: 'heap-push',
          title: 'Min-heap push (sift up)',
          fn: 'heapPush',
          prompt:
            'A binary min-heap is stored in an array: the children of index `i` are `2i + 1` and `2i + 2`, and every parent is `<=` its children. Export `heapPush(heap, value)` returning a NEW array (do not mutate the input): append the value, then sift up by swapping it with its parent (`Math.floor((i - 1) / 2)`) while it is strictly smaller than the parent.',
          starter: 'export function heapPush(heap, value) {\n  // copy, append, then swap upward while smaller than the parent\n}\n',
          solution: code`
            export function heapPush(heap, value) {
              const h = [...heap, value];
              let i = h.length - 1;
              while (i > 0) {
                const p = Math.floor((i - 1) / 2);
                if (h[i] >= h[p]) break;
                [h[i], h[p]] = [h[p], h[i]];
                i = p;
              }
              return h;
            }
          `,
          cases: [
            { args: [[], 5], expect: [5] },
            { args: [[1, 3, 2, 5, 4], 0], expect: [0, 3, 1, 5, 4, 2] },
            { args: [[1, 3, 2], 4], expect: [1, 3, 2, 4] },
            { args: [[2, 4, 3], 3], expect: [2, 3, 3, 4] },
            { args: [[1, 1], 1], expect: [1, 1, 1] },
          ],
          hint: 'Parent of i is Math.floor((i - 1) / 2). Stop when the value is >= its parent or you reach index 0.',
          why: 'Sift-up walks only one path from a leaf to the root, which is O(log n) steps, the cost that makes a heap a good priority queue for top-k and k-way merges. Stopping on `>=` (not `>`) means equal values do not swap, so the work is minimal. Copying first keeps the function pure, in the style of this course\'s array exercises.',
          skills: ['trees'],
        },
        {
          slug: 'heap-pop',
          title: 'Min-heap pop (sift down)',
          fn: 'heapPop',
          prompt:
            'Export `heapPop(heap)` for a non-empty min-heap array (same layout as `heapPush`). Return `{ min, heap }` where `heap` is a NEW array: move the last element to the root, then sift down by swapping with the SMALLER child (prefer the left child on a tie) while that child is strictly smaller.',
          starter: 'export function heapPop(heap) {\n  // take the root, move the last element up, sift it down\n}\n',
          solution: code`
            export function heapPop(heap) {
              const h = [...heap];
              const min = h[0];
              const last = h.pop();
              if (h.length > 0) {
                h[0] = last;
                let i = 0;
                for (;;) {
                  const l = 2 * i + 1;
                  const r = l + 1;
                  let c = l;
                  if (l >= h.length) break;
                  if (r < h.length && h[r] < h[l]) c = r;
                  if (h[c] >= h[i]) break;
                  [h[i], h[c]] = [h[c], h[i]];
                  i = c;
                }
              }
              return { min, heap: h };
            }
          `,
          cases: [
            { args: [[7]], expect: { min: 7, heap: [] } },
            { args: [[0, 3, 1, 5, 4, 2]], expect: { min: 0, heap: [1, 3, 2, 5, 4] } },
            { args: [[1, 2, 2, 3]], expect: { min: 1, heap: [2, 3, 2] } },
            { args: [[1, 5, 2, 6, 7, 3]], expect: { min: 1, heap: [2, 5, 3, 6, 7] } },
          ],
          hint: 'Choose the smaller child, using right only if it exists and is strictly smaller. Stop when no child is smaller than the current element.',
          why: 'Moving the last element to the root keeps the array compact, and sifting it down restores the heap property in O(log n). Choosing the smaller child is what keeps the root the minimum. In the top-k pattern this is the "evict the weakest" step that runs whenever the heap grows past k.',
          skills: ['trees'],
        },
        {
          slug: 'top-k-scores',
          title: 'Top-k from a stream',
          fn: 'topKScores',
          prompt:
            'Export `topKScores(stream, k)` returning the k largest numbers in `stream`, sorted descending (fewer if the stream is shorter). Process the stream in one pass while keeping at most k items, as a size-k min-heap would. The tests check the result. Your `heapPush`/`heapPop` drills are the intended tools, and a small sorted buffer is acceptable too.',
          starter: 'export function topKScores(stream, k) {\n  // keep at most k items; evict the smallest when over k\n}\n',
          solution: code`
            function push(h, v) {
              h.push(v);
              let i = h.length - 1;
              while (i > 0) {
                const p = (i - 1) >> 1;
                if (h[i] >= h[p]) break;
                [h[i], h[p]] = [h[p], h[i]];
                i = p;
              }
            }
            function pop(h) {
              const min = h[0];
              const last = h.pop();
              if (h.length) {
                h[0] = last;
                let i = 0;
                for (;;) {
                  const l = 2 * i + 1;
                  if (l >= h.length) break;
                  const c = l + 1 < h.length && h[l + 1] < h[l] ? l + 1 : l;
                  if (h[c] >= h[i]) break;
                  [h[i], h[c]] = [h[c], h[i]];
                  i = c;
                }
              }
              return min;
            }
            export function topKScores(stream, k) {
              const heap = [];
              if (k <= 0) return [];
              for (const v of stream) {
                push(heap, v);
                if (heap.length > k) pop(heap);
              }
              return heap.sort((a, b) => b - a);
            }
          `,
          cases: [
            { args: [[5, 1, 9, 3, 7, 9, 2], 3], expect: [9, 9, 7] },
            { args: [[4, 2], 5], expect: [4, 2] },
            { args: [[10, 20, 30], 0], expect: [] },
            { args: [[-1, -5, -3], 2], expect: [-1, -3] },
          ],
          hint: 'Push every value, and pop the minimum whenever the size exceeds k. At the end, sort the k survivors descending.',
          why: 'The heap root is always the weakest of the current top k, so evicting it whenever the size passes k keeps exactly the k best seen so far. Memory never exceeds k + 1 items, whether the stream has seven values or seven billion. That is how "top 10 trending" services work over unbounded event streams.',
          skills: ['system-design', 'sorting'],
        },
        {
          slug: 'merge-k-sorted',
          title: 'Merge k sorted shard results',
          fn: 'mergeKSorted',
          prompt:
            'Export `mergeKSorted(lists)` merging k ascending number arrays (results from k shards) into one ascending array, without sorting the concatenation. Keep one pointer per list and repeatedly take the smallest current head, as in *Converging and parallel pointers* but with k pointers. On a tie, take from the earlier list first.',
          starter: 'export function mergeKSorted(lists) {\n  // one index per list; repeatedly pick the smallest head\n}\n',
          solution: code`
            export function mergeKSorted(lists) {
              const idx = lists.map(() => 0);
              const out = [];
              for (;;) {
                let best = -1;
                for (let j = 0; j < lists.length; j++) {
                  if (idx[j] < lists[j].length && (best === -1 || lists[j][idx[j]] < lists[best][idx[best]])) best = j;
                }
                if (best === -1) return out;
                out.push(lists[best][idx[best]++]);
              }
            }
          `,
          cases: [
            { args: [[[1, 4, 9], [2, 3, 10], [5]]], expect: [1, 2, 3, 4, 5, 9, 10] },
            { args: [[[], [1], []]], expect: [1] },
            { args: [[]], expect: [] },
            { args: [[[1, 1], [1, 2], [0]]], expect: [0, 1, 1, 1, 2] },
          ],
          nudge: "It is the two-pointer merge generalised: one index per list, and each step takes the smallest current head.",
          hint: 'Each round, scan the k heads to find the smallest. Skip lists whose pointer has reached the end, and stop when every list is exhausted.',
          why: 'Each list is sorted, so the next output must be one of the k heads. This version scans the heads in O(k) per item. Swapping the scan for a heap of heads makes it O(log k), which matters when a search service fans out to hundreds of shards. Merging never needs the whole result in one unsorted pile, so it also works on streams too large for memory.',
          skills: ['system-design', 'two-pointers'],
        },
        {
          slug: 'lru-trace',
          title: 'Simulate an LRU cache tier',
          fn: 'lruTrace',
          prompt:
            "Export `lruTrace(capacity, keys)` simulating a cache of `capacity` entries in front of a database. Process the requested keys in order and return an array of `'hit'` or `'miss'`. A hit makes the key most recently used. A miss inserts the key, and if the cache is then over capacity, evicts the LEAST recently used key. Hint: a `Map` remembers insertion order, so delete and re-set a key to move it to the end.",
          starter: 'export function lruTrace(capacity, keys) {\n  // Map as an ordered set: the oldest entry comes first\n}\n',
          solution: code`
            export function lruTrace(capacity, keys) {
              const cache = new Map();
              const out = [];
              for (const k of keys) {
                if (cache.has(k)) {
                  cache.delete(k);
                  cache.set(k, true);
                  out.push('hit');
                } else {
                  cache.set(k, true);
                  if (cache.size > capacity) cache.delete(cache.keys().next().value);
                  out.push('miss');
                }
              }
              return out;
            }
          `,
          cases: [
            { args: [2, ['a', 'b', 'a', 'c', 'b']], expect: ['miss', 'miss', 'hit', 'miss', 'miss'] },
            { args: [2, ['a', 'b', 'a', 'c', 'a']], expect: ['miss', 'miss', 'hit', 'miss', 'hit'] },
            { args: [1, ['x', 'x', 'y', 'x']], expect: ['miss', 'hit', 'miss', 'miss'] },
            { args: [3, []], expect: [] },
          ],
          nudge: "A Map keeps keys in insertion order, so the oldest key comes first. Moving a key to the newest position means reinserting it.",
          hint: '`cache.keys().next().value` is the oldest key. On a hit, delete then set, so the key moves to the newest position.',
          why: 'The Map acts as a queue (from *Queues, turns & undo history*) with O(1) removal from the middle: the front is the least recently used key, and a hit moves its key to the back. Cases one and two differ only in the last request, and show that recency, not insertion time, decides what is evicted. A cache tier in front of a database is exactly this logic plus a fetch on each miss.',
          skills: ['caching', 'queues'],
        },
        {
          slug: 'window-count',
          title: 'Sliding-window request count',
          fn: 'windowCount',
          prompt:
            'A rate limiter keeps a SORTED ascending array of request timestamps (ms). Export `windowCount(timestamps, now, windowMs)` returning how many timestamps `t` satisfy `now - windowMs < t <= now`. Use two binary searches (an upper bound for each end, as in *Binary search variants*), not a linear filter. Timestamps after `now` may exist and must not be counted.',
          starter: 'export function windowCount(timestamps, now, windowMs) {\n  // index of first t > now  minus  index of first t > now - windowMs\n}\n',
          solution: code`
            function upperBound(arr, x) {
              let lo = 0;
              let hi = arr.length;
              while (lo < hi) {
                const mid = (lo + hi) >> 1;
                if (arr[mid] <= x) lo = mid + 1;
                else hi = mid;
              }
              return lo;
            }
            export function windowCount(timestamps, now, windowMs) {
              return upperBound(timestamps, now) - upperBound(timestamps, now - windowMs);
            }
          `,
          cases: [
            { args: [[100, 200, 300, 400, 500], 500, 250], expect: 3 },
            { args: [[100, 200, 300], 300, 200], expect: 2 },
            { args: [[100, 200, 900], 500, 1000], expect: 2 },
            { args: [[], 10, 5], expect: 0 },
            { args: [[5, 5, 5, 6], 6, 1], expect: 1 },
          ],
          hint: 'upperBound(arr, x) is the first index with a value > x. The count is upperBound(now) - upperBound(now - windowMs).',
          why: 'Two O(log n) searches replace a scan of every stored timestamp, which matters when a limiter checks thousands of keys per second. The half-open window (exclusive start, inclusive end) means a request exactly windowMs old has just expired, so it is not counted twice across adjacent windows. Rate limiting is this count compared against a limit.',
          skills: ['rate-limiting', 'binary-search'],
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: p.prompt,
          fn: p.fn,
          difficulty: 2,
          starter: p.starter,
          solution: p.solution,
          cases: p.cases,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
          skills: p.skills,
          reviewOf: p.reviewOf,
        })
    ),
    writtenEx({
      slug: 'review-cache-cluster',
      title: 'Design review: a cache cluster plan',
      difficulty: 2,
      format: 'pr-review',
      skills: ['system-design', 'partitioning'],
      prompt: code`
        A team runs a session cache in front of their user database: 6 cache servers, about 30 million keys,
        and a database that can serve about 5,000 reads per second (the cache absorbs about 60,000 reads per second).
        Their design doc says:

        1. "A key lives on server hash(key) % 6. Next month we add 2 servers for the holiday peak."
        2. "To answer 'is this username taken?' we check a Bloom filter of all usernames. If it says present,
           we reject the signup."
        3. "The trending-users page sorts every user by today's view count on each request."
        4. "Each search query asks all 6 servers for matching sessions, concatenates the sorted lists, and re-sorts."

        Review the doc. For each point, explain what goes wrong at this scale (estimate where you can) and propose
        a concrete fix using algorithms from this course.
      `,
      starter: 'Point 1:\n\nPoint 2:\n\nPoint 3:\n\nPoint 4:\n',
      solution: code`
        Point 1: going from % 6 to % 8 changes the server for most keys (a key stays only if h % 6 == h % 8,
        which is about 1 in 4 keys, so roughly 75% move). The cache goes cold at the holiday peak, and 75% of
        60k reads/s (about 45k/s) hits a database rated for 5k/s, which is an outage. Fix: consistent hashing,
        a sorted ring with virtual nodes per server and a lowerBound lookup that wraps. Adding 2 servers to 6 then
        moves only about 2/8 = 25% of keys, spread across all old servers. Warm the new nodes before the peak.

        Point 2: a Bloom filter "present" can be a false positive, so real users would be rejected for names nobody
        has. Use it the other way: "absent" means the name is definitely free, so skip the DB check. "Maybe" means
        query the database or unique index, which stays the source of truth. Size m and k for a target false-positive
        rate.

        Point 3: sorting all users per request is O(n log n) and O(n) memory on every page view. Keep a top-k with a
        size-k min-heap updated from the view stream (O(log k) per event), or compute it periodically and cache
        the result.

        Point 4: re-sorting the concatenation ignores that each shard's list is already sorted. Use a k-way merge of
        the 6 heads (with a heap, O(N log k)), and stop after the first page of results so the full lists are never
        materialized.
      `,
      rubric: [
        { id: 'modulo-reshuffle', label: 'Explains that changing % 6 to % 8 moves most keys (about 75%) and estimates the database overload this causes.' },
        { id: 'consistent-hashing', label: 'Proposes consistent hashing with virtual nodes and states that only about 1/N of keys move.' },
        { id: 'bloom-direction', label: 'Identifies that a Bloom "present" can be a false positive and uses the filter only to skip work on "absent".' },
        { id: 'top-k-heap', label: 'Replaces the full sort with a size-k heap or a precomputed and cached top-k.' },
        { id: 'k-way-merge', label: 'Replaces concatenate-and-sort with a k-way merge of the already-sorted shard results.' },
      ],
      hints: ['For point 1, compare h % 6 with h % 8 for a range of h.', 'For point 2, which answer of a Bloom filter is guaranteed?'],
      explanation:
        'Each point uses a correct-looking algorithm in the wrong place. Modulo placement is fine until the cluster changes size. A Bloom filter is fine when you trust only its "no". Sorting and concatenation are fine for small inputs. At scale, consistent hashing, size-k heaps, and k-way merges from this lesson make the difference between a smooth holiday peak and a database outage.',
    }),
    fnEx({
      slug: 'add-node-moves',
      title: 'Challenge: rebalancing a consistent-hash ring',
      difficulty: 3,
      fn: 'addNodeMoves',
      skills: ['system-design', 'partitioning'],
      prompt: `Before adding a server to a cache cluster, an operator wants to know exactly which keys will move. Export \`addNodeMoves(nodes, vnodes, keys, newNode)\` that builds the ring for \`nodes\`, builds the ring for \`[...nodes, newNode]\`, and looks up each key's owner (at point \`hash32(key)\`) on both rings.\n\nReturn \`{ moved, from }\`: \`moved\` is the sorted array of keys whose owner changed, and \`from\` is an object counting moved keys by their OLD owner (only owners that lost at least one key appear). With consistent hashing, every moved key goes to \`newNode\`. That is the property this report checks.\n\n${RING_MD}\n\n${HASH_MD}`,
      starter: code`
        export function addNodeMoves(nodes, vnodes, keys, newNode) {
          // hash32, buildRing, ringLookup (with wrap), then compare owners per key
        }
      `,
      solution: `${HASH_SRC}\n${RING_SRC}\nexport function addNodeMoves(nodes, vnodes, keys, newNode) {\n  const before = buildRing(nodes, vnodes);\n  const after = buildRing([...nodes, newNode], vnodes);\n  const moved = [];\n  const from = {};\n  for (const key of keys) {\n    const a = ringLookup(before, hash32(key));\n    const b = ringLookup(after, hash32(key));\n    if (a !== b) {\n      moved.push(key);\n      from[a] = (from[a] ?? 0) + 1;\n    }\n  }\n  return { moved: moved.sort(), from };\n}\n`,
      cases: [
        { args: [['cache-a', 'cache-b', 'cache-c'], 4, KEYS, 'cache-d'], expect: addNodeMoves(['cache-a', 'cache-b', 'cache-c'], 4, KEYS, 'cache-d') },
        { args: [['n1', 'n2'], 3, KEYS2, 'n3'], expect: addNodeMoves(['n1', 'n2'], 3, KEYS2, 'n3') },
        { args: [['solo'], 2, ['k1', 'k2', 'k3', 'k4', 'k5', 'k6'], 'duo'], expect: addNodeMoves(['solo'], 2, ['k1', 'k2', 'k3', 'k4', 'k5', 'k6'], 'duo') },
        { args: [['a', 'b'], 2, [], 'c'], expect: { moved: [], from: {} } },
      ],
      hints: [
        'Write three helpers first: hash32, buildRing (numeric sort, ties by node) and ringLookup (lowerBound plus wrap).',
        'Build both rings once, outside the key loop. Only lookups happen per key.',
        'Sort `moved` at the end. Build `from` with `(from[a] ?? 0) + 1`.',
      ],
      explanation:
        'This brings the lesson together: a deterministic hash every server agrees on, a sorted ring built with virtual nodes, and a binary-search lookup with wrap-around. Comparing owners before and after shows the consistent-hashing guarantee directly: only keys in arcs the new node took over move, and they come from several old nodes, not just one neighbor, thanks to the virtual nodes. With modulo placement the same report would list most of the keys.',
    }),
  ]
);

export default systemsLesson;
