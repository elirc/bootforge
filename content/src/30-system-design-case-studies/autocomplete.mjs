import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref } from './_cs.mjs';

const M = 'autocomplete';
const ORDER = 'count descending, ties by word ascending';

// ---------- Lesson 1: a trie with top-k ----------

const trie = lesson(
  'trie-topk',
  'A trie with precomputed top-k',
  `
## What you already know

- **Data Structures & Algorithms** (recursion and trees): walking a tree recursively and collecting results from subtrees; a trie is a tree keyed by characters.
- **Data Structures & Algorithms** (maps and sets): \`Map\` for children and counts.
- **API Design & Data Contracts**: "Build a multi-field comparator", which here becomes "count descending, then word ascending".
- **Performance & Caching**: "Debounced typeahead that skips useless searches". The client side of autocomplete already cuts request volume before it reaches this service.
- **Regex & Text Processing**: normalizing text before comparing it.

## The system

As a user types "new y", the search box suggests "new york", "new year", "new york times". Suggestions come from what people actually search for, ranked by popularity.

**Functional:** given a prefix, return the top k (say 5-10) completions; popularity updates from the query log.
**Non-functional:** results within ~50 ms end to end (it runs on every keystroke); ranking may lag reality by minutes; very read-heavy.

### Estimate

10 million daily users x 10 searches x about 6 keystrokes that trigger a request = 600 million requests per day, about **6,900 per second** on average and ~14,000 at a 2x peak. Debouncing on the client (Performance & Caching) can cut that by half or more.

### The data structure

A **trie** stores strings by shared prefixes: each node is one character, and every word is a path from the root. Finding all completions of "ca" means walking to the "c" -> "a" node and collecting every word below it. That collection can be large ("s" has millions of completions), so production tries **precompute the top-k list at every node** during insertion. A query then walks \`prefix.length\` nodes and returns a stored list: O(prefix length), independent of how many words exist.

\`\`\`js
function insert(root, word, count, k, counts) {
  counts.set(word, (counts.get(word) ?? 0) + count);
  let node = root;
  for (const ch of word) {
    if (!node.children.has(ch)) node.children.set(ch, { children: new Map(), top: [] });
    node = node.children.get(ch);
    const top = node.top.filter((w) => w !== word).concat(word);   // re-rank this word here
    top.sort((a, b) => counts.get(b) - counts.get(a) || (a < b ? -1 : 1));
    node.top = top.slice(0, k);
  }
}
\`\`\`

Line by line: the word's total count is updated first. Then we walk (creating nodes as needed), and at **each** node along the path we put the word into that node's top list, re-sort with the comparator and trim to k. Because counts only increase, a word can only rise, so a word that falls off a list can never need to come back without being inserted again, and the lists stay correct.

> The trie, caches and shards in this module are **in-memory simulations** of what would be a distributed service.

### Common mistakes

- Collecting the whole subtree on every keystroke for short prefixes.
- Not normalizing ("New York", "new york ", "NEW YORK!") so popularity is split across variants.
- Unstable ordering for equal counts, so suggestions flicker between keystrokes.
- Updating the trie synchronously on every search instead of in batches.
`,
  [
    quiz({
      slug: 'quiz-precompute',
      prompt: 'Why do production autocomplete tries store a precomputed top-k list at every node?',
      options: [
        'So a query is a walk of prefix-length nodes, instead of collecting and sorting a possibly huge subtree on every keystroke',
        'To save memory',
        'Because tries cannot be traversed recursively',
        'So that the ranking never changes',
      ],
      answer: 0,
      hints: ['How many words start with "s"?'],
      skills: ['system-design', 'memoization'],
      explanation:
        'Short prefixes have enormous subtrees. Precomputing top-k moves the work from read time (thousands of times per second) to write time (batched, offline), trading memory for latency, the same trade as a cache.',
    }),
    quiz({
      slug: 'quiz-keystroke-qps',
      prompt: '10 million daily users each make 10 searches, and each search sends about 6 autocomplete requests. Roughly what is the average request rate?',
      options: ['About 7,000 per second', 'About 700 per second', 'About 70,000 per second', 'About 600 million per second'],
      answer: 0,
      hints: ['600 million per day / 86,400 seconds.'],
      skills: ['capacity-estimation'],
      explanation:
        '10M x 10 x 6 = 600M requests per day, and 600,000,000 / 86,400 is about 6,900 per second, with peaks perhaps double. That is why the read path must be a few memory lookups.',
    }),
    quiz({
      slug: 'quiz-debounce',
      prompt: 'The client debounces input by 150 ms before requesting suggestions (as in Performance & Caching). What is the main system-level effect?',
      options: [
        'Fast typists send far fewer requests, cutting backend QPS without hurting perceived quality',
        'Suggestions become more accurate',
        'The server no longer needs a cache',
        'It guarantees responses arrive in the order the keys were typed, so a stale list never shows',
      ],
      answer: 0,
      hints: ['How many requests does "new york" typed quickly produce?'],
      skills: ['scalability'],
      explanation:
        'Without debouncing, typing "new york" sends 8 requests; with it, a fast typist may send 1 or 2. Client-side load shedding is the cheapest capacity you can buy. Ordering still needs care: discard responses for prefixes the user has typed past.',
    }),
    outputEx({
      slug: 'output-trie-nodes',
      code: code`
        const root = new Map();
        let nodes = 0;
        for (const w of ['car', 'cart', 'cat', 'dog']) {
          let node = root;
          for (const ch of w) {
            if (!node.has(ch)) { node.set(ch, new Map()); nodes++; }
            node = node.get(ch);
          }
        }
        console.log('nodes', nodes, 'top-level', [...root.keys()].join(''));
      `,
      hints: ['car, cart and cat share "ca".', 'Count each new character node once.'],
      explanation:
        'car creates c, a, r (3). cart adds only t (4). cat adds a second t under a (5). dog adds d, o, g (8). Shared prefixes are stored once, which is why tries compress large vocabularies well.',
    }),
    fnEx({
      slug: 'normalize-query',
      title: 'Normalize a query',
      prompt: code`
        Export \`normalizeQuery(q)\`: lowercase, remove every character that is not \`a-z\`, \`0-9\` or whitespace, collapse runs of whitespace to one space, and trim.
      `,
      fn: 'normalizeQuery',
      cases: [
        { args: ['  New   York!! '], expect: 'new york' },
        { args: ['C++ Tutorial'], expect: 'c tutorial' },
        { args: ['Café'], expect: 'caf' },
        { args: ['\tA\nB '], expect: 'a b' },
        { args: ['!!!'], expect: '' },
      ],
      starter: 'export function normalizeQuery(q) {\n  // your code here\n}\n',
      solution: code`
        export function normalizeQuery(q) {
          return q.toLowerCase().replace(/[^a-z0-9\\s]/g, '').replace(/\\s+/g, ' ').trim();
        }
      `,
      hints: ['Three replace steps and a trim.', 'Lowercase first so the character class can be a-z only.'],
      skills: ['regex-basics', 'data-transformation'],
      explanation:
        'Normalization merges variants so popularity is counted once ("New York!" and "new york" are the same query). A real system would transliterate accents (é to e) rather than drop them; the point is that the same function must run on both the query log and the typed prefix.',
    }),
    fnEx({
      slug: 'top-k',
      title: 'Top k with a stable order',
      prompt: code`
        Export \`topK(entries, k)\` where \`entries\` is \`[[word, count], ...]\`. Return the first \`k\` entries sorted by ${ORDER}, without mutating the input.
      `,
      fn: 'topK',
      cases: [
        { args: [[['cat', 5], ['car', 9], ['cart', 5], ['care', 1]], 3], expect: [['car', 9], ['cart', 5], ['cat', 5]] },
        { args: [[['a', 1]], 5], expect: [['a', 1]] },
        { args: [[], 2], expect: [] },
      ],
      starter: 'export function topK(entries, k) {\n  // your code here\n}\n',
      solution: code`
        export function topK(entries, k) {
          return [...entries].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, k);
        }
      `,
      hints: ['Copy, sort with a two-level comparator, slice.', "The comparator returns b[1] - a[1] first; when that is 0, compare the words with < and >. Copy with [...entries] first, because sort works in place."],
      skills: ['data-transformation'],
      explanation:
        'The tie-breaker keeps suggestions stable between keystrokes: "cart" and "cat" with equal counts always appear in the same order. Sorting a copy keeps the caller\'s data untouched, which matters when the same entries feed several shards or caches.',
    }),
    codeEx({
      slug: 'trie-complete',
      title: 'A trie with prefix completion',
      prompt: code`
        Export \`createTrie()\` with:
        - \`insert(word, count = 1)\`: add \`count\` to the word's total;
        - \`count(word)\`: the word's total (0 if absent; a prefix that is not itself a word has 0);
        - \`complete(prefix, k)\`: the top \`k\` words starting with \`prefix\` as \`[[word, count], ...]\`, ${ORDER}. Collect them by walking to the prefix node and visiting its subtree.
      `,
      starter: 'export function createTrie() {\n  // your code here\n}\n',
      solution: code`
        export function createTrie() {
          const root = { children: new Map(), count: 0 };
          function nodeFor(prefix) {
            let node = root;
            for (const ch of prefix) {
              node = node.children.get(ch);
              if (!node) return null;
            }
            return node;
          }
          return {
            insert(word, count = 1) {
              let node = root;
              for (const ch of word) {
                if (!node.children.has(ch)) node.children.set(ch, { children: new Map(), count: 0 });
                node = node.children.get(ch);
              }
              node.count += count;
            },
            count(word) {
              return nodeFor(word)?.count ?? 0;
            },
            complete(prefix, k) {
              const start = nodeFor(prefix);
              if (!start) return [];
              const found = [];
              (function walk(node, word) {
                if (node.count > 0) found.push([word, node.count]);
                for (const [ch, child] of node.children) walk(child, word + ch);
              })(start, prefix);
              return found.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, k);
            },
          };
        }
      `,
      tests: [
        t('counts and completes', "assert.equal(typeof mod.createTrie, 'function', 'export createTrie'); const tr = mod.createTrie(); tr.insert('car', 5); tr.insert('cart', 3); tr.insert('cat', 3); tr.insert('car'); tr.insert('dog', 10); assert.equal(tr.count('car'), 6); assert.equal(tr.count('ca'), 0); assert.equal(tr.count('zebra'), 0); assert.deepStrictEqual(tr.complete('ca', 2), [['car', 6], ['cart', 3]]); assert.deepStrictEqual(tr.complete('ca', 10), [['car', 6], ['cart', 3], ['cat', 3]]); assert.deepStrictEqual(tr.complete('', 1), [['dog', 10]]); assert.deepStrictEqual(tr.complete('x', 3), []); assert.deepStrictEqual(tr.complete('cart', 3), [['cart', 3]]);"),
        t("ties by word and partial words", "const tr = mod.createTrie(); tr.insert('cat', 3); tr.insert('car', 3); tr.insert('cab'); tr.insert('ca', 2); assert.deepStrictEqual(tr.complete('ca', 3), [['car', 3], ['cat', 3], ['ca', 2]]); assert.equal(tr.count('c'), 0); assert.equal(tr.count('cab'), 1); assert.deepStrictEqual(tr.complete('cab', 5), [['cab', 1]]);"),
        t("separate tries and default count", "const a = mod.createTrie(); const b = mod.createTrie(); a.insert('x'); a.insert('x'); assert.equal(a.count('x'), 2); assert.equal(b.count('x'), 0); assert.deepStrictEqual(b.complete('', 5), []);"),
      ],
      hints: ['Each node: { children: Map, count }.', 'complete = walk to the prefix node, then recursively collect (word, count) for nodes with count > 0.'],
      skills: ['recursion', 'data-transformation'],
      explanation:
        'This is the textbook trie: insertion walks and creates nodes, and completion is a recursive subtree walk like the tree exercises in Data Structures & Algorithms. It is correct but its cost grows with the subtree, which the next exercise fixes by precomputing.',
    }),
    codeEx({
      slug: 'topk-trie',
      title: 'Precompute top-k at every node',
      prompt: code`
        Export \`createTopKTrie(k)\` with:
        - \`insert(word, count)\` where \`count > 0\` is **added** to the word's total; every node on the word's path keeps a list of at most \`k\` words with the highest totals among words passing through it (${ORDER});
        - \`suggest(prefix)\`: the stored list of words (strings) at the prefix's node, or \`[]\` if the prefix is unknown. It must not walk the subtree.
        - \`nodeCount()\`: number of nodes excluding the root.
      `,
      starter: 'export function createTopKTrie(k) {\n  // your code here\n}\n',
      solution: code`
        export function createTopKTrie(k) {
          const counts = new Map();
          const root = { children: new Map(), top: [] };
          let nodes = 0;
          const better = (a, b) => counts.get(b) - counts.get(a) || (a < b ? -1 : a > b ? 1 : 0);
          return {
            insert(word, count) {
              counts.set(word, (counts.get(word) ?? 0) + count);
              let node = root;
              for (const ch of word) {
                if (!node.children.has(ch)) {
                  node.children.set(ch, { children: new Map(), top: [] });
                  nodes++;
                }
                node = node.children.get(ch);
                node.top = node.top.filter((w) => w !== word).concat(word).sort(better).slice(0, k);
              }
            },
            suggest(prefix) {
              let node = root;
              for (const ch of prefix) {
                node = node.children.get(ch);
                if (!node) return [];
              }
              return [...node.top];
            },
            nodeCount() {
              return nodes;
            },
          };
        }
      `,
      tests: [
        t('stores top-k per node', "assert.equal(typeof mod.createTopKTrie, 'function', 'export createTopKTrie'); const tr = mod.createTopKTrie(2); tr.insert('car', 5); tr.insert('cat', 3); tr.insert('cart', 4); assert.deepStrictEqual(tr.suggest('c'), ['car', 'cart']); assert.deepStrictEqual(tr.suggest('cat'), ['cat']); tr.insert('cat', 3); assert.deepStrictEqual(tr.suggest('ca'), ['cat', 'car'], 'cat rose to 6'); assert.deepStrictEqual(tr.suggest('car'), ['car', 'cart']); assert.deepStrictEqual(tr.suggest('q'), []); assert.equal(tr.nodeCount(), 5);"),
        t('ties and k = 1', "const tr = mod.createTopKTrie(1); tr.insert('beta', 2); tr.insert('alpha', 2); assert.deepStrictEqual(tr.suggest(''), [], 'the root is not a prefix node with stored suggestions'); assert.deepStrictEqual(tr.suggest('a'), ['alpha']); tr.insert('ab', 1); tr.insert('ab', 2); assert.deepStrictEqual(tr.suggest('a'), ['ab']);"),
        t('does not walk the subtree', "const tr = mod.createTopKTrie(3); tr.insert('ab', 1); tr.insert('ac', 2); const words = tr.suggest('a'); words.push('mutated'); assert.deepStrictEqual(tr.suggest('a'), ['ac', 'ab'], 'return a copy');"),
      ],
      hints: ['Keep a Map of totals and, at each node, a small array top.', 'On insert, for every node on the path: remove the word from top, add it, sort, slice to k.'],
      skills: ['memoization', 'system-design'],
      explanation:
        'Precomputation makes suggest O(prefix length). It is correct here because counts only increase: a word only climbs, so a node\'s list never needs a word that was trimmed off earlier. Supporting decreases (or decay) needs a periodic rebuild, which is how production systems do it anyway: build a fresh trie offline and swap it in.',
    }),
    fnEx({
      slug: 'keystroke-qps',
      title: 'Autocomplete request rate',
      prompt: code`
        Export \`keystrokeQps({ dau, searchesPerUser, charsPerSearch, peakFactor })\`: with \`x = dau * searchesPerUser * charsPerSearch / 86400\`, return \`{ avg: Math.round(x), peak: Math.round(x * peakFactor) }\`.
      `,
      fn: 'keystrokeQps',
      cases: [
        { args: [{ dau: 10000000, searchesPerUser: 10, charsPerSearch: 6, peakFactor: 2 }], expect: { avg: 6944, peak: 13889 } },
        { args: [{ dau: 86400, searchesPerUser: 1, charsPerSearch: 1, peakFactor: 3 }], expect: { avg: 1, peak: 3 } },
        { args: [{ dau: 1000000, searchesPerUser: 4, charsPerSearch: 5, peakFactor: 2.5 }], expect: { avg: 231, peak: 579 } },
      ],
      starter: 'export function keystrokeQps({ dau, searchesPerUser, charsPerSearch, peakFactor }) {\n  // your code here\n}\n',
      solution: code`
        export function keystrokeQps({ dau, searchesPerUser, charsPerSearch, peakFactor }) {
          const x = (dau * searchesPerUser * charsPerSearch) / 86400;
          return { avg: Math.round(x), peak: Math.round(x * peakFactor) };
        }
      `,
      hints: ['Compute the unrounded average once and derive both numbers from it.'],
      skills: ['capacity-estimation'],
      explanation:
        'Rounding the peak from the unrounded average avoids compounding rounding errors. Capacity is planned for the peak, and the peak factor usually comes from looking at real traffic graphs (evenings, events).',
    }),
    fnEx({
      slug: 'prefixes-of',
      title: 'Cache keys for a word',
      difficulty: 1,
      prompt: code`
        Export \`prefixesOf(word, minLen)\`: every prefix of \`word\` with length from \`minLen\` up to the full word, shortest first. (These are the cache keys a ranking change to \`word\` can affect.)
      `,
      fn: 'prefixesOf',
      cases: [
        { args: ['cart', 1], expect: ['c', 'ca', 'car', 'cart'] },
        { args: ['cart', 3], expect: ['car', 'cart'] },
        { args: ['go', 3], expect: [] },
      ],
      starter: 'export function prefixesOf(word, minLen) {\n  // your code here\n}\n',
      solution: code`
        export function prefixesOf(word, minLen) {
          const out = [];
          for (let n = minLen; n <= word.length; n++) out.push(word.slice(0, n));
          return out;
        }
      `,
      hints: ['Loop n from minLen to word.length and slice.'],
      skills: ['caching'],
      explanation:
        'When "cart" becomes more popular, only cached suggestion lists for its prefixes can change. Enumerating them gives precise invalidation instead of flushing the whole cache.',
    }),
    fnEx({
      slug: 'merge-shard-suggestions',
      title: 'Merge suggestions from shards',
      prompt: code`
        Suggestions are computed per shard (for example per region or per data center) and merged. Export \`mergeShardSuggestions(lists, k)\`: each list is \`[[word, count], ...]\`. Sum counts per word across lists and return the top \`k\` as \`[[word, total], ...]\`, ${ORDER}.
      `,
      fn: 'mergeShardSuggestions',
      cases: [
        { args: [[[['car', 5], ['cat', 2]], [['cat', 4], ['cab', 1]], [['car', 1]]], 2], expect: [['car', 6], ['cat', 6]] },
        { args: [[[['x', 1]], []], 3], expect: [['x', 1]] },
        { args: [[], 3], expect: [] },
      ],
      starter: 'export function mergeShardSuggestions(lists, k) {\n  // your code here\n}\n',
      solution: code`
        export function mergeShardSuggestions(lists, k) {
          const totals = new Map();
          for (const list of lists) for (const [w, c] of list) totals.set(w, (totals.get(w) ?? 0) + c);
          return [...totals].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, k);
        }
      `,
      hints: ['Sum into a Map, then sort its entries.', "Sort the Map entries by total descending, then by word ascending, and slice to k."],
      skills: ['partitioning', 'data-transformation'],
      explanation:
        'Merging per-shard top-k lists is approximate: a word ranked 11th on every shard could be first overall but appears in no list. Asking each shard for more than k (say 3k) is the usual mitigation; exact answers require partitioning by prefix instead.',
    }),
  ],
);

// ---------- Lesson 2: prefix caching and ranking updates ----------

const caching = lesson(
  'caching-ranking',
  'Prefix caching, sharding and ranking updates',
  `
## What you already know

- **Lesson 1**: the trie, top-k and normalization.
- **Performance & Caching**: "An LRU cache on Map", "Invalidate by key prefix" and "Tag-based invalidation". Here the cache key is the typed prefix itself.
- **URL shortener** (this course): batching counts and flushing them periodically, now applied to query popularity.
- **Dates, Time & Formatting**: time-based decay of scores.

## The read path: cache the hottest prefixes

A handful of short prefixes ("a", "th", "new") get a huge share of traffic. An LRU **prefix cache** in front of the trie serves them from memory; a CDN can cache them too (with a short TTL) because the response depends only on the prefix.

## The write path: batch, then rebuild or patch

Searches are appended to a log. Every few minutes a job **aggregates** the log (normalize, count, drop rare queries), applies the counts to the ranking data and **invalidates** the cached prefixes those words affect. Popularity should also **decay**, so last year's news does not outrank today's: \`score = count x 0.5^(age / halfLife)\`.

### Worked example: precise invalidation

\`\`\`js
function invalidateWord(cache, word) {   // cache: Map prefix -> suggestions
  let removed = 0;
  for (const prefix of [...cache.keys()])
    if (word.startsWith(prefix)) { cache.delete(prefix); removed++; }
  return removed;
}
\`\`\`

Line by line: a cached list for prefix p can only change when a word **starting with p** changes rank, so we delete exactly the keys that are prefixes of the changed word. Copying the keys first (\`[...cache.keys()]\`) avoids deleting from a Map while iterating it. For "cart", that removes "c", "ca", "car" and "cart" if cached, and leaves "do" alone.

## Sharding

One trie may not fit or keep up. Splitting by **first letter** is simple but uneven: far more queries start with "s" than "x", so the "s" shard runs hot. Splitting by **ranges sized from real traffic** (a-c, d-f, ..., s alone) balances load.

> Caches, shards and logs here are in-memory simulations.

### Common mistakes

- Flushing the whole cache on every ranking update (throws away the hottest entries).
- Forgetting to apply the **same** normalization to the log and to typed prefixes.
- Splitting shards alphabetically without looking at traffic.
- Letting blocked or offensive suggestions back in through a stale cache entry.
`,
  [
    quiz({
      slug: 'quiz-hot-shard',
      prompt: 'An autocomplete service shards its trie by the first letter of the prefix: 26 shards. What problem should you expect?',
      options: [
        'Uneven load: shards for common letters like "s" or "c" get many times the traffic of "x" or "q"',
        'Prefixes will be routed to random shards',
        'Each query must contact all 26 shards',
        'No problem; first letters of real queries are spread evenly, so every shard gets an equal share of load',
      ],
      answer: 0,
      hints: ['Think about how many English words start with "s" versus "x".'],
      skills: ['partitioning'],
      explanation:
        'Natural language is skewed, so letter-based partitions are skewed too. Using ranges chosen from measured traffic (or splitting hot letters further by second character) balances the shards. This is the hot-partition problem in a new costume.',
    }),
    outputEx({
      slug: 'output-decay',
      code: code`
        const score = (count, ageHours, halfLife) => Math.round(count * 0.5 ** (ageHours / halfLife) * 100) / 100;
        const items = [['world cup', 1000, 72], ['weather', 300, 0], ['wordle', 500, 24]];
        const ranked = items.map(([q, c, age]) => [q, score(c, age, 24)]).sort((a, b) => b[1] - a[1]);
        console.log(ranked.map(([q, s]) => q + '=' + s).join(' | '));
      `,
      difficulty: 2,
      hints: ['72 hours is three half-lives: 1000 / 8.', '24 hours is one half-life.'],
      explanation:
        'world cup decays to 125, wordle to 250, and weather keeps 300. The most-searched query overall ranks last because its searches are old. Decay keeps suggestions fresh without deleting history.',
    }),
    fnEx({
      slug: 'decayed-score',
      title: 'Time-decayed popularity',
      prompt: code`
        Export \`decayedScore(count, ageHours, halfLifeHours)\`: \`count * 0.5 ** (ageHours / halfLifeHours)\`, rounded to 2 decimals (\`Math.round(x * 100) / 100\`).
      `,
      fn: 'decayedScore',
      cases: [
        { args: [100, 24, 24], expect: 50 },
        { args: [100, 0, 24], expect: 100 },
        { args: [80, 36, 12], expect: 10 },
        { args: [10, 1, 24], expect: 9.72 },
        { args: [3, 48, 24], expect: 0.75 },
      ],
      starter: 'export function decayedScore(count, ageHours, halfLifeHours) {\n  // your code here\n}\n',
      solution: code`
        export function decayedScore(count, ageHours, halfLifeHours) {
          return Math.round(count * 0.5 ** (ageHours / halfLifeHours) * 100) / 100;
        }
      `,
      hints: ['** is the exponent operator.'],
      explanation:
        'Exponential decay halves a query\'s weight every half-life, so recency and volume both count. Choosing the half-life is a product decision: hours for news, weeks for products.',
    }),
    codeEx({
      slug: 'prefix-cache',
      title: 'LRU prefix cache with precise invalidation',
      prompt: code`
        Export \`createPrefixCache({ capacity })\` with:
        - \`get(prefix)\` (marks it most recently used; \`undefined\` on a miss) and \`set(prefix, suggestions)\` (evicts the least recently used entry beyond \`capacity\`), as in the Performance & Caching LRU;
        - \`invalidateWord(word)\`: delete every cached prefix that \`word\` starts with, and return how many were deleted;
        - \`size\` getter.
      `,
      starter: 'export function createPrefixCache({ capacity }) {\n  // your code here\n}\n',
      solution: code`
        export function createPrefixCache({ capacity }) {
          const map = new Map();
          return {
            get(prefix) {
              if (!map.has(prefix)) return undefined;
              const v = map.get(prefix);
              map.delete(prefix);
              map.set(prefix, v);
              return v;
            },
            set(prefix, suggestions) {
              map.delete(prefix);
              map.set(prefix, suggestions);
              if (map.size > capacity) map.delete(map.keys().next().value);
            },
            invalidateWord(word) {
              let removed = 0;
              for (const p of [...map.keys()]) {
                if (word.startsWith(p)) {
                  map.delete(p);
                  removed++;
                }
              }
              return removed;
            },
            get size() {
              return map.size;
            },
          };
        }
      `,
      tests: [
        t('LRU behavior', "assert.equal(typeof mod.createPrefixCache, 'function', 'export createPrefixCache'); const c = mod.createPrefixCache({ capacity: 2 }); c.set('a', ['apple']); c.set('b', ['bat']); c.get('a'); c.set('c', ['cat']); assert.equal(c.get('b'), undefined); assert.deepStrictEqual(c.get('a'), ['apple']); assert.equal(c.size, 2);"),
        t('invalidates only affected prefixes', "const c = mod.createPrefixCache({ capacity: 10 }); for (const p of ['c', 'ca', 'car', 'cat', 'do']) c.set(p, [p]); assert.equal(c.invalidateWord('cart'), 3); assert.equal(c.get('car'), undefined); assert.equal(c.get('ca'), undefined); assert.deepStrictEqual(c.get('cat'), ['cat']); assert.deepStrictEqual(c.get('do'), ['do']); assert.equal(c.invalidateWord('zzz'), 0); assert.equal(c.size, 2);"),
        t("set on an existing key refreshes it", "const c = mod.createPrefixCache({ capacity: 2 }); c.set('a', [1]); c.set('b', [2]); c.set('a', [3]); assert.equal(c.size, 2); c.set('c', [4]); assert.equal(c.get('b'), undefined, 'b was least recently used'); assert.deepStrictEqual(c.get('a'), [3]); assert.equal(c.get('zz'), undefined);"),
      ],
      hints: ['Start from the Map-based LRU.', 'Copy the keys before deleting while iterating.'],
      skills: ['caching'],
      explanation:
        'Precise invalidation keeps the hit ratio high: "cat" and "do" survive a ranking change to "cart". It is the same idea as "Invalidate by key prefix" in Performance & Caching, inverted: there you deleted keys starting with a prefix; here you delete keys that are prefixes of a word.',
    }),
    fnEx({
      slug: 'aggregate-log',
      title: 'Aggregate the query log',
      prompt: code`
        Export \`aggregateQueryLog(log, minCount)\`: normalize each query (lowercase; drop characters other than \`a-z\`, \`0-9\` and whitespace; collapse whitespace; trim), skip empty results, count, keep queries with \`count >= minCount\`, and return \`[[query, count], ...]\` sorted by ${ORDER}.
      `,
      fn: 'aggregateQueryLog',
      cases: [
        { args: [['New York', 'new york!', 'NEW  YORK', 'newark', 'Newark', 'nyc', '???'], 2], expect: [['new york', 3], ['newark', 2]] },
        { args: [['a', 'b', 'a'], 1], expect: [['a', 2], ['b', 1]] },
        { args: [[], 1], expect: [] },
      ],
      starter: 'export function aggregateQueryLog(log, minCount) {\n  // your code here\n}\n',
      solution: code`
        const normalize = (q) => q.toLowerCase().replace(/[^a-z0-9\\s]/g, '').replace(/\\s+/g, ' ').trim();

        export function aggregateQueryLog(log, minCount) {
          const counts = new Map();
          for (const raw of log) {
            const q = normalize(raw);
            if (q) counts.set(q, (counts.get(q) ?? 0) + 1);
          }
          return [...counts].filter(([, n]) => n >= minCount).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
        }
      `,
      hints: ['Normalize, count in a Map, filter, sort.', "normalize = toLowerCase, then remove every character outside a-z, 0-9 and whitespace, collapse runs of whitespace to one space, and trim. Skip the query when that leaves an empty string."],
      skills: ['data-transformation'],
      explanation:
        'The minimum count does double duty: it drops noise and typos, and it is a privacy control, because a query typed by only one person (which may contain personal data) never becomes a suggestion for everyone else.',
    }),
    fnEx({
      slug: 'affected-prefixes',
      title: 'Prefixes touched by a batch',
      prompt: code`
        Export \`affectedPrefixes(words)\`: the set of all non-empty prefixes of all the words, deduplicated and sorted ascending. These are the trie nodes whose top-k lists a batch update must recompute.
      `,
      fn: 'affectedPrefixes',
      cases: [
        { args: [['car', 'cat']], expect: ['c', 'ca', 'car', 'cat'] },
        { args: [['do', 'dog', 'b']], expect: ['b', 'd', 'do', 'dog'] },
        { args: [[]], expect: [] },
      ],
      starter: 'export function affectedPrefixes(words) {\n  // your code here\n}\n',
      solution: code`
        export function affectedPrefixes(words) {
          const set = new Set();
          for (const w of words) for (let n = 1; n <= w.length; n++) set.add(w.slice(0, n));
          return [...set].sort();
        }
      `,
      hints: ['A Set dedupes shared prefixes like "c" and "ca".', "For each word add word.slice(0, n) for n from 1 to word.length, then spread the Set into an array and sort it."],
      skills: ['caching', 'data-transformation'],
      explanation:
        'Batching updates pays off here: 1,000 changed words that share prefixes touch far fewer than 1,000 x length nodes. Computing the affected set once lets the job recompute each node a single time and invalidate exactly those cache keys.',
    }),
    fnEx({
      slug: 'shard-for-prefix',
      title: 'Range-partition prefixes',
      prompt: code`
        Export \`shardFor(prefix, ranges)\`. \`ranges\` is \`[[fromChar, toChar, shard], ...]\` (inclusive, on the prefix's first character). Return the matching shard name, or \`null\` if the prefix is empty or no range matches.
      `,
      fn: 'shardFor',
      cases: [
        { args: ['apple', [['a', 'h', 's1'], ['i', 'r', 's2'], ['s', 's', 's3'], ['t', 'z', 's4']]], expect: 's1' },
        { args: ['summer', [['a', 'h', 's1'], ['i', 'r', 's2'], ['s', 's', 's3'], ['t', 'z', 's4']]], expect: 's3' },
        { args: ['zoo', [['a', 'h', 's1'], ['i', 'r', 's2'], ['s', 's', 's3'], ['t', 'z', 's4']]], expect: 's4' },
        { args: ['9lives', [['a', 'z', 's1']]], expect: null },
        { args: ['', [['a', 'z', 's1']]], expect: null },
      ],
      starter: 'export function shardFor(prefix, ranges) {\n  // your code here\n}\n',
      solution: code`
        export function shardFor(prefix, ranges) {
          if (!prefix) return null;
          const ch = prefix[0];
          const hit = ranges.find(([from, to]) => ch >= from && ch <= to);
          return hit ? hit[2] : null;
        }
      `,
      hints: ['Compare the first character with each range using >= and <=.', "Return null for an empty prefix first; then ranges.find(([from, to]) => ch >= from && ch <= to) and return its third element, or null when nothing matched."],
      skills: ['partitioning'],
      explanation:
        'Range partitioning keeps all completions of a prefix on one shard, so a query touches exactly one shard and its answer is exact. Giving "s" its own shard is how you fix the hot-letter problem from the quiz.',
    }),
    fnEx({
      slug: 'filter-blocked',
      title: 'Filter blocked suggestions',
      prompt: code`
        Export \`filterBlocked(suggestions, blocklist)\`: remove any suggestion containing a blocked word as a **whole word** (split on spaces), comparing case-insensitively. Keep the order.
      `,
      fn: 'filterBlocked',
      cases: [
        { args: [['free money', 'freedom', 'free badword now'], ['badword']], expect: ['free money', 'freedom'] },
        { args: [['free money', 'moneyball'], ['Money']], expect: ['moneyball'] },
        { args: [['a b'], []], expect: ['a b'] },
      ],
      starter: 'export function filterBlocked(suggestions, blocklist) {\n  // your code here\n}\n',
      solution: code`
        export function filterBlocked(suggestions, blocklist) {
          const blocked = new Set(blocklist.map((w) => w.toLowerCase()));
          return suggestions.filter((s) => !s.toLowerCase().split(' ').some((w) => blocked.has(w)));
        }
      `,
      hints: ['Lowercase the blocklist into a Set.', 'Split each suggestion into words and check each.'],
      skills: ['data-transformation'],
      explanation:
        'Whole-word matching avoids blocking innocent words that contain a blocked one ("moneyball"). Filtering must happen before caching, or a blocked suggestion lives on in the cache until it expires, which is a real incident pattern.',
    }),
    codeEx({
      slug: 'autocomplete-challenge',
      title: 'Challenge: autocomplete service with batched ranking',
      difficulty: 3,
      prompt: code`
        Export \`createAutocomplete({ k, cacheSize })\` with:
        - \`record(query)\`: normalize (lowercase; drop characters other than \`a-z\`, \`0-9\`, whitespace; collapse whitespace; trim). Ignore empty results. Count it in a **pending** batch; suggestions do not change yet.
        - \`flush()\`: add pending counts to the totals, invalidate cached prefixes of every changed query (precise invalidation), clear the batch, and return the number of distinct queries updated.
        - \`suggest(prefix)\`: normalize the prefix (an empty result returns \`[]\` and touches nothing). Return the top \`k\` queries starting with it, ${ORDER}, excluding queries that contain a blocked word (whole word). Serve from an LRU cache of capacity \`cacheSize\` keyed by the normalized prefix (count a hit), otherwise compute, cache and count a miss.
        - \`block(word)\`: block a word (case-insensitive) and clear the whole cache.
        - \`stats()\`: \`{ hits, misses }\`.
      `,
      starter: 'export function createAutocomplete({ k, cacheSize }) {\n  // your code here\n}\n',
      solution: code`
        const normalize = (q) => q.toLowerCase().replace(/[^a-z0-9\\s]/g, '').replace(/\\s+/g, ' ').trim();

        export function createAutocomplete({ k, cacheSize }) {
          const totals = new Map();
          let pending = new Map();
          const cache = new Map();
          const blocked = new Set();
          let hits = 0;
          let misses = 0;

          const allowed = (q) => !q.split(' ').some((w) => blocked.has(w));

          function compute(prefix) {
            return [...totals]
              .filter(([q]) => q.startsWith(prefix) && allowed(q))
              .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
              .slice(0, k)
              .map(([q]) => q);
          }

          return {
            record(query) {
              const q = normalize(query);
              if (q) pending.set(q, (pending.get(q) ?? 0) + 1);
            },
            flush() {
              for (const [q, n] of pending) {
                totals.set(q, (totals.get(q) ?? 0) + n);
                for (const p of [...cache.keys()]) if (q.startsWith(p)) cache.delete(p);
              }
              const updated = pending.size;
              pending = new Map();
              return updated;
            },
            suggest(prefix) {
              const p = normalize(prefix);
              if (!p) return [];
              if (cache.has(p)) {
                hits++;
                const v = cache.get(p);
                cache.delete(p);
                cache.set(p, v);
                return [...v];
              }
              misses++;
              const v = compute(p);
              cache.set(p, v);
              if (cache.size > cacheSize) cache.delete(cache.keys().next().value);
              return [...v];
            },
            block(word) {
              blocked.add(word.toLowerCase());
              cache.clear();
            },
            stats() {
              return { hits, misses };
            },
          };
        }
      `,
      tests: [
        t('batched updates and suggestions', "assert.equal(typeof mod.createAutocomplete, 'function', 'export createAutocomplete'); const ac = mod.createAutocomplete({ k: 2, cacheSize: 10 }); for (const q of ['New York', 'new york!', 'newark', 'new year', 'New Year', 'new year', '???']) ac.record(q); assert.deepStrictEqual(ac.suggest('new'), [], 'nothing until flush'); assert.equal(ac.flush(), 3); assert.equal(ac.flush(), 0); assert.deepStrictEqual(ac.suggest('NEW '), ['new year', 'new york']); assert.deepStrictEqual(ac.suggest('new y'), ['new year', 'new york']); assert.deepStrictEqual(ac.suggest('newa'), ['newark']); assert.deepStrictEqual(ac.suggest('  '), []); assert.deepStrictEqual(ac.stats(), { hits: 0, misses: 4 });"),
        t('cache hits and precise invalidation', "const ac = mod.createAutocomplete({ k: 3, cacheSize: 10 }); for (const q of ['cat', 'cat', 'car', 'dog']) ac.record(q); ac.flush(); assert.deepStrictEqual(ac.suggest('ca'), ['cat', 'car']); assert.deepStrictEqual(ac.suggest('ca'), ['cat', 'car']); assert.deepStrictEqual(ac.suggest('d'), ['dog']); assert.deepStrictEqual(ac.stats(), { hits: 1, misses: 2 }); for (let i = 0; i < 3; i++) ac.record('car'); ac.flush(); assert.deepStrictEqual(ac.suggest('ca'), ['car', 'cat'], 'ranking update invalidated ca'); assert.deepStrictEqual(ac.suggest('d'), ['dog']); assert.deepStrictEqual(ac.stats(), { hits: 2, misses: 3 }, 'd stayed cached');"),
        t('blocking and LRU capacity', "const ac = mod.createAutocomplete({ k: 5, cacheSize: 1 }); for (const q of ['free money', 'free money', 'freedom', 'free badword']) ac.record(q); ac.flush(); assert.deepStrictEqual(ac.suggest('free'), ['free money', 'free badword', 'freedom']); ac.block('BadWord'); assert.deepStrictEqual(ac.suggest('free'), ['free money', 'freedom']); ac.suggest('fr'); ac.suggest('free'); assert.deepStrictEqual(ac.stats(), { hits: 0, misses: 4 }); const v = ac.suggest('free'); v.push('x'); assert.deepStrictEqual(ac.suggest('free'), ['free money', 'freedom'], 'callers cannot mutate the cache');"),
      ],
      hints: [
        'Keep totals, a pending Map, an LRU Map cache, and a blocked Set.',
        'flush applies pending counts and deletes cached prefixes p where query.startsWith(p).',
        'Return copies of cached arrays so callers cannot corrupt the cache.',
      ],
      skills: ['system-design', 'caching'],
      explanation:
        'The service separates the write path (record, batched flush) from the read path (cached suggest), the core shape of real autocomplete systems. Precise invalidation keeps unrelated prefixes hot; blocking clears everything because a safety fix must take effect immediately. Here compute scans totals for simplicity; the top-k trie from lesson 1 is the scalable replacement.',
    }),
    fnEx({
      slug: 'suggest-from-log',
      title: 'Suggestions straight from a log',
      reviewOf: ref(M, 'caching-ranking', 'autocomplete-challenge'),
      prompt: code`
        For an offline experiment, compute suggestions directly from a query log. Export \`suggestFromLog(log, prefix, k)\`: normalize every query and the prefix (lowercase; drop characters other than \`a-z\`, \`0-9\`, whitespace; collapse whitespace; trim), skip empty queries, count, keep queries starting with the normalized prefix, and return the top \`k\` query strings by ${ORDER}. An empty normalized prefix returns \`[]\`.
      `,
      fn: 'suggestFromLog',
      cases: [
        { args: [['New York', 'new york!', 'newark', 'New Year', 'new year', 'new year', 'nyc'], 'NEW', 2], expect: ['new year', 'new york'] },
        { args: [['cat', 'Cat', 'car', 'dog'], 'ca', 5], expect: ['cat', 'car'] },
        { args: [['cat'], '  ', 3], expect: [] },
        { args: [['cat'], 'z', 3], expect: [] },
      ],
      starter: 'export function suggestFromLog(log, prefix, k) {\n  // your code here\n}\n',
      solution: code`
        const normalize = (q) => q.toLowerCase().replace(/[^a-z0-9\\s]/g, '').replace(/\\s+/g, ' ').trim();

        export function suggestFromLog(log, prefix, k) {
          const p = normalize(prefix);
          if (!p) return [];
          const counts = new Map();
          for (const raw of log) {
            const q = normalize(raw);
            if (q) counts.set(q, (counts.get(q) ?? 0) + 1);
          }
          return [...counts]
            .filter(([q]) => q.startsWith(p))
            .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
            .slice(0, k)
            .map(([q]) => q);
        }
      `,
      hints: ['Normalize both sides with the same function.', 'Count, filter by prefix, sort, slice, map to strings.'],
      skills: ['data-transformation', 'system-design'],
      explanation:
        'This brute-force version is the reference implementation teams use to check the production trie and caches: run both on the same log and compare. Using one normalize function for queries and prefixes is the detail that makes "NEW" match "new year".',
    }),
    writtenEx({
      slug: 'review-autocomplete-design',
      title: 'Design review: search suggestions v1',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'caching'],
      prompt: code`
        A design for search suggestions proposes:

        - On every keystroke the client calls \`GET /suggest?q=<prefix>\` (no debounce).
        - The server runs \`SELECT query, COUNT(*) FROM search_log WHERE query LIKE ? || '%' GROUP BY query ORDER BY 2 DESC LIMIT 5\` against the raw log table (2 billion rows).
        - Results are cached in Redis for 24 hours per prefix; there is no invalidation, and blocked terms are filtered **before** caching only on cache misses.
        - The log stores queries exactly as typed.
        - Phase 2 shards suggestions into 26 servers by first letter.

        Expected load: about 7,000 requests/s average. Write a review with concrete problems, an improved design, and one estimate.
      `,
      starter: 'Problems:\n\nImproved design:\n\nEstimate:\n',
      solution: code`
        Problems:
        - A LIKE + GROUP BY over 2B raw rows per keystroke cannot meet a 50 ms budget at 7,000 req/s; it scans huge ranges for short prefixes. Precompute: aggregate the log in batches into (query, count) with decay, build a trie with top-k per node, and serve reads from memory.
        - No client debounce roughly doubles or triples QPS; add a 100-150 ms debounce and discard stale responses.
        - Raw, un-normalized queries split popularity ("New York" vs "new york!") and can leak personal data typed by a single user. Normalize at ingest and at query time with the same function, and require a minimum count before a query can be suggested.
        - 24 h cache without invalidation shows stale rankings all day, and a newly blocked term stays in cached results for up to a day. Use a shorter TTL plus precise invalidation of prefixes of changed queries after each batch, and clear (or filter at read time) when the blocklist changes.
        - 26 shards by first letter are badly skewed ("s" vs "x"). Use ranges sized by measured traffic, splitting hot letters further.
        Improved design: query log -> periodic aggregation job (normalize, count, decay, min-count filter) -> top-k trie built offline and swapped in -> suggestion servers with an LRU prefix cache, range-partitioned by prefix -> CDN caching of hot short prefixes with a short TTL.
        Estimate: 10M DAU x 10 searches x 6 keystrokes = 600M req/day = ~6,900/s average, ~14k/s peak; a 150 ms debounce that halves requests saves ~3,500 req/s. The top-k trie read is ~prefix-length map lookups (microseconds), versus a multi-second scan.
      `,
      rubric: rubric([
        ['precompute', 'Replaces per-request scans of the raw log with batch aggregation and a precomputed top-k structure.'],
        ['debounce', 'Adds client debouncing / stale-response handling to cut QPS.'],
        ['normalize-privacy', 'Normalizes queries consistently and adds a minimum-count threshold (noise and privacy).'],
        ['cache-invalidation', 'Fixes the 24 h stale cache: shorter TTL, precise invalidation, immediate effect for blocked terms.'],
        ['sharding', 'Identifies first-letter skew and proposes traffic-based range partitioning.'],
        ['estimate', 'Gives a concrete QPS or latency estimate with units.'],
      ]),
      hints: ['How long does the LIKE query take for the prefix "s"?', 'What happens when legal asks you to block a term today?'],
      explanation:
        'Autocomplete is a lesson in moving work off the read path: aggregate and rank in batches, serve precomputed answers from memory, and cache carefully with invalidation that respects safety requirements. Each finding maps to an exercise in this module.',
    }),
  ],
);

export default module_(M, 'Case study: search autocomplete', [trie, caching]);
