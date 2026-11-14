import { codeEx, quiz, outputEx, writtenEx, reviewEx, estimateEx, branchEx, retrieve, code } from '../_lib.mjs';
import { COUNTED, starter } from './_perf.mjs';

// Wave 15 (c12, round 2) core shape for Performance & Caching: one explain-back per core lesson (each states one key
// idea and puts its "why" in the rubric), explicit core picks (1-2 code items plus one new-format item per module),
// the retrievals that open a lesson whose mechanism an earlier course owns, and the big-O items rescued from the
// archived Algorithms course (18). `finish(path, exercises)` applies the plan to one lesson's exercise list.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

// ---------- measuring-cost/accidental-quadratic: rescued big-O items (from algorithms/complexity, maps-sets) ----------

const quizGrowthOrder = quiz({
  slug: 'quiz-growth-order',
  prompt: 'Which list orders these growth rates from the one that grows slowest (best) to the one that grows fastest (worst)?',
  options: ['O(n), O(log n), O(n log n), O(n²)', 'O(log n), O(n), O(n log n), O(n²)', 'O(log n), O(n log n), O(n), O(n²)', 'O(n²), O(n log n), O(n), O(log n)'],
  answer: 1,
  skills: ['complexity'],
  hints: ['A logarithm grows more slowly than any linear function, and n² is the fastest of these.'],
  explanation:
    'Best to worst: logarithmic, linear, linearithmic, quadratic. For n = 1,000,000: log2(n) ≈ 20, n = 1,000,000, n·log2(n) ≈ 20,000,000 and n² = 10^12. Each step up is a huge jump in real work, which is why an accidental n² is the one that times out.',
});

const quizDropConstants = quiz({
  slug: 'quiz-drop-constant-factors',
  prompt: 'A function performs exactly `3n + 10` basic operations for input size `n`. What is its big-O?',
  options: ['O(3n)', 'O(n + 10)', 'O(n)', 'O(n²)'],
  answer: 2,
  skills: ['complexity'],
  hints: ['Big-O keeps the dominant term and drops constant multipliers.'],
  explanation:
    'Big-O classifies the shape of the growth, not the exact count. The multiplier 3 and the constant 10 both vanish, leaving O(n): double the input, double the work. Constants still matter for real timings, but they never turn linear code into quadratic code.',
});

const quizFixedInner = quiz({
  slug: 'quiz-fixed-inner-loop',
  prompt: 'For each of `n` orders, a report loops over the 3 currencies the shop supports to print a converted price. How does its cost grow with `n`?',
  options: [
    'O(n): the inner loop always runs a constant 3 times per order',
    'O(n²): any loop nested inside a loop is quadratic',
    'O(3^n): each order triples the work of the one before',
    'O(log n): currency lookups halve the work',
  ],
  answer: 0,
  skills: ['complexity'],
  hints: ['Multiply the two loop counts. Which one grows with n?'],
  explanation:
    'Nested loops multiply their counts: n orders × 3 currencies = 3n steps, which is O(n). Nesting alone does not make code quadratic. It is quadratic when the inner loop also grows with the input, as `includes` over a growing list does.',
});

const outputHalving = outputEx({
  slug: 'output-halving-vs-linear',
  code: code`
    function linearOps(n) {
      let ops = 0;
      for (let i = 0; i < n; i++) ops++;
      return ops;
    }
    function halvingOps(n) {
      let ops = 0;
      while (n > 1) {
        n = Math.floor(n / 2);
        ops++;
      }
      return ops;
    }
    console.log(linearOps(16), halvingOps(16));
    console.log(linearOps(1024), halvingOps(1024));
  `,
  skills: ['complexity'],
  hints: ['How many times can you halve 16 before reaching 1? And 1024?'],
  explanation:
    'Linear work equals n: 16 and 1024. Halving work is log2(n): 16 → 8 → 4 → 2 → 1 is 4 steps, and 1024 takes 10. The input grew 64 times, the linear count grew 64 times and the halving count grew by 6. That gap is why a sorted index or a B-tree lookup stays fast as tables grow.',
});

const countTagsLinear = codeEx({
  slug: 'count-tags-linear',
  title: 'Count tags without a nested loop',
  prompt: code`
    A dashboard counts how often each tag is used with \`[...new Set(tags)].map((t) => [t, tags.filter((u) => u === t).length])\`, which rescans the whole list once per distinct tag.
    Export \`countTags(tags)\` returning an array of \`[tag, count]\` pairs, one per distinct tag in **first-seen order**, in a single pass with a \`Map\`. The tests pass a counted array and allow at most 3 reads per element.
  `,
  starter: starter('countTags(tags)'),
  solution: 'export function countTags(tags) {\n  const counts = new Map();\n  for (const t of tags) counts.set(t, (counts.get(t) ?? 0) + 1);\n  return [...counts];\n}',
  tests: [
    { name: 'counts in first-seen order', code: "assert.equal(typeof mod.countTags, 'function', 'export countTags'); assert.deepStrictEqual(mod.countTags(['sql', 'js', 'sql', 'css', 'js', 'sql']), [['sql', 3], ['js', 2], ['css', 1]]);" },
    { name: 'empty and single', code: "assert.deepStrictEqual(mod.countTags([]), []); assert.deepStrictEqual(mod.countTags(['x']), [['x', 1]]);" },
    { name: 'linear with many distinct tags', code: COUNTED + "const raw = Array.from({ length: 3000 }, (_, i) => 't' + (i % 1000)); const [arr, box] = counted(raw); const out = mod.countTags(arr); assert.equal(out.length, 1000); assert.deepStrictEqual(out[0], ['t0', 3]); assert.ok(box.reads <= 9000, 'read ' + box.reads + ' elements; one pass reads about 3000');" },
  ],
  hints: ['One Map from tag to count, updated as you scan.', 'A Map iterates in insertion order, so spreading it gives first-seen order.'],
  explanation:
    'The filter-per-tag version is O(distinct × n): with 1,000 distinct tags in 3,000 rows it reads 3 million elements. A Map counts in one pass, and because Map keeps insertion order, `[...counts]` is already in first-seen order. This is the frequency-count pattern from the archived Algorithms course, applied to a real report.',
  skills: ['complexity', 'data-transformation'],
});

const estNestedLoop = estimateEx({
  slug: 'est-nested-loop-cost',
  title: 'Estimate: an import with a hidden scan',
  tier: 'core',
  prompt: 'A nightly import checks each of **50,000** incoming rows against **20,000** existing SKUs with `existing.some((s) => s.sku === row.sku)`. A simple comparison costs about 10 ns in V8 (10^8 per second). **Estimate the worst-case seconds the import spends on these checks.**',
  unit: 'seconds',
  answer: 10,
  chain: '- Each `some` can scan all 20,000 SKUs\n- 50,000 × 20,000 = 10^9 comparisons\n- 10^9 × 10 ns = 10 s\n- With a Set built once: 20,000 inserts + 50,000 lookups ≈ 70,000 operations, well under a millisecond',
  decides: 'Ten seconds per run is a code problem, not a hardware problem: build a Set of SKUs once and the checks cost about a millisecond.',
  skills: ['complexity'],
});

// ---------- measuring-cost/indexing-batching ----------

const quizParallelStillN = quiz({
  slug: 'quiz-parallel-still-n',
  prompt: 'A handler loads 40 orders, then runs `await getCustomer(o.customerId)` in a `for` loop. You replace the loop with `await Promise.all(orders.map((o) => getCustomer(o.customerId)))`. What changes?',
  options: [
    'Wall time drops to about one round trip, but the database still runs 40 queries',
    'The database now runs a single query, exactly like a WHERE id IN (...) batch',
    'Nothing changes: Promise.all awaits each call in turn, just like the loop',
    'Both stay the same, because the calls share one connection pool',
  ],
  answer: 0,
  hints: ['Promise.all starts every call before awaiting any. How many calls are there?'],
  explanation:
    'Starting the 40 calls together removes the waiting between them, so the page waits about one round trip. The database still receives 40 queries, and duplicate customers are still fetched twice. Batching the unique ids into one query is what removes the queries themselves.',
  skills: ['async-control-flow', 'complexity'],
});

const reviewNPlusOne = reviewEx({
  slug: 'review-n-plus-one',
  title: 'Review: customers and products on the orders page',
  tier: 'core',
  prompt: 'This PR adds the customer name and the product to every order on a shop\'s orders page. A shop has up to 500 orders, most of them for a handful of products. Flag each line with a problem and tag it.',
  before: [
    "router.get('/orders', async (req, res) => {",
    "  const orders = await db.all('SELECT * FROM orders WHERE shop_id = ?', req.shopId);",
    '  res.json(orders);',
    '});',
  ].join('\n'),
  after: [
    "router.get('/orders', async (req, res) => {",
    "  const orders = await db.all('SELECT * FROM orders WHERE shop_id = ?', req.shopId);",
    '  for (const order of orders) {',
    "    order.customer = await db.get('SELECT name FROM customers WHERE id = ?', order.customerId);",
    '  }',
    '  const ids = orders.map((o) => o.productId);',
    "  const marks = ids.map(() => '?').join(',');",
    "  const products = await db.all('SELECT * FROM products WHERE id IN (' + marks + ')', ids);",
    '  orders.forEach((o, i) => { o.product = products[i]; });',
    '  res.json(orders);',
    '});',
  ].join('\n'),
  issues: [
    { match: 'SELECT name FROM customers WHERE id = ?', category: 'performance', note: 'One query per order: 500 orders make 501 round trips (N+1). Collect the unique customer ids and load them with one `IN (...)` query.' },
    { match: 'const ids = orders.map((o) => o.productId);', category: 'performance', note: 'The ids are not de-duplicated, so 500 orders for 5 products send 500 parameters. Use `[...new Set(...)]`.' },
    { match: 'o.product = products[i]', category: 'bug', note: '`IN (...)` returns one row per distinct id, in no promised order, so position `i` attaches the wrong product. Index the rows in a Map by id.' },
  ],
  explanation: 'Both halves of the change are the lesson in miniature: a query inside a loop is N+1, and a batch is only correct when its results are indexed by id rather than zipped by position.',
  skills: ['complexity', 'code-reading'],
});

// ---------- memoization/memo-keys ----------

const reviewMemoKey = reviewEx({
  slug: 'review-memo-key',
  title: 'Review: memoizing the price lookup',
  tier: 'core',
  prompt: 'This PR memoizes `priceFor`. A price depends on the sku, the region and the currency; exchange rates are reloaded every morning; some promotional items cost 0. Flag each line with a problem and tag it.',
  before: [
    'export function priceFor(sku, region, currency) {',
    '  return catalog.base(sku) * rates.factor(region, currency);',
    '}',
  ].join('\n'),
  after: [
    'const cache = {};',
    '',
    'export function priceFor(sku, region, currency) {',
    '  const key = sku + region;',
    '  if (cache[key]) return cache[key];',
    '  const price = catalog.base(sku) * rates.factor(region, currency);',
    '  cache[key] = price;',
    '  return price;',
    '}',
  ].join('\n'),
  issues: [
    { match: 'const key = sku + region;', category: 'bug', note: 'The key leaves out `currency`, so a EUR caller gets the cached USD price, and plain concatenation collides (`"AB" + "1US"` = `"AB1" + "US"`). Key on every input: `JSON.stringify([sku, region, currency])`.' },
    { match: 'if (cache[key])', category: 'performance', note: 'A truthiness check treats a cached price of 0 as a miss, so free items are recomputed on every call. Use a Map and `has`.' },
    { match: 'const cache = {};', category: 'bug', note: 'A module-level cache never sees the morning rate reload and never shrinks: prices stay stale until restart. Clear it when rates change (or key on the rates version) and bound its size.' },
  ],
  explanation: 'A memo cache is correct only when its key holds every input the result depends on and its lifetime matches the data behind it.',
  skills: ['memoization', 'code-reading'],
});

// ---------- caches/lru-ttl ----------

const estCacheMemory = estimateEx({
  slug: 'est-cache-memory',
  title: 'Estimate: how big is the hot set?',
  tier: 'core',
  prompt: 'Each app server wants an in-process LRU of product records. The catalog has **2 million** products; one cached record takes about **4 KB** of heap. Traffic is skewed: the hottest **10%** of products receive 90% of reads. **Estimate the memory (MB) an LRU needs to hold that hot set.**',
  unit: 'MB',
  answer: 800,
  chain: '- Hot set: 10% of 2,000,000 = 200,000 products\n- 200,000 × 4 KB = 800,000 KB ≈ 800 MB\n- The whole catalog would be 8 GB',
  decides: 'About 800 MB per server is too much for a 1 GB container: cap the in-process LRU at the hottest ~1% (about 80 MB) and put the rest behind a shared cache tier.',
  skills: ['caching', 'capacity-estimation'],
});

// ---------- caches/cache-patterns ----------

const reviewCacheKeyLeak = reviewEx({
  slug: 'review-cache-key-leak',
  title: 'Review: caching "my recent orders"',
  tier: 'core',
  prompt: 'This PR caches the signed-in user\'s recent orders for a minute and clears the cache when an order is cancelled. Flag each line with a problem and tag it.',
  before: [
    "app.get('/me/orders', async (req, res) => {",
    '  const orders = await db.recentOrders(req.user.id);',
    '  res.json(orders);',
    '});',
    '',
    "app.post('/orders/:id/cancel', async (req, res) => {",
    '  await db.cancelOrder(req.params.id, req.user.id);',
    '  res.status(204).end();',
    '});',
  ].join('\n'),
  after: [
    "app.get('/me/orders', async (req, res) => {",
    "  const key = 'orders:recent';",
    '  if (cache.has(key)) return res.json(cache.get(key));',
    '  const orders = await db.recentOrders(req.user.id);',
    '  cache.set(key, orders, { ttlMs: 60_000 });',
    '  res.json(orders);',
    '});',
    '',
    "app.post('/orders/:id/cancel', async (req, res) => {",
    "  cache.delete('orders:recent');",
    '  await db.cancelOrder(req.params.id, req.user.id);',
    '  res.status(204).end();',
    '});',
  ].join('\n'),
  issues: [
    { match: "const key = 'orders:recent';", category: 'security', note: 'The key has no user id, so the first user to load the page has their orders served to everyone for a minute. Use `\'orders:recent:\' + req.user.id`.' },
    { match: "cache.delete('orders:recent');", category: 'bug', note: 'Deleting before the write lets a concurrent read miss, reload the old orders and cache them again. Write the database first, then delete the user\'s key.' },
  ],
  explanation: 'Private data needs the owner in the cache key, and invalidation happens after the source of truth changes.',
  skills: ['caching', 'authorization'],
});

// ---------- rate-control/coalescing-backpressure ----------

const branchQueue = branchEx({
  slug: 'debug-export-backlog',
  title: 'Debugging session: exports that slow down all afternoon',
  tier: 'core',
  prompt: 'Since Monday\'s marketing email, **p99 latency of export jobs climbs all afternoon**, and the export worker restarts with "JavaScript heap out of memory" about every two hours. Jobs wait in an in-memory array before 4 workers process them.',
  steps: [
    { text: 'The dashboard shows the queue length rising in a straight line from 13:00 and dropping to zero at each restart.', question: 'What do you check first?', options: [
      { text: 'Compare the arrival rate with the completion rate', correct: true, result: 'Arrivals: 1,200 jobs/min. Completions: 900 jobs/min. The backlog grows by 300 every minute.' },
      { text: 'Give the worker 4 GB of heap instead of 1 GB', result: 'Restarts now come every eight hours, and p99 latency reaches 40 minutes before each one.' },
      { text: 'Restart the worker every hour on a schedule', result: 'Each restart throws away every queued export, and users open tickets about missing files.' },
    ] },
    { text: 'Arrivals outpace completions by 300 jobs a minute, so the array grows without limit and every job waits behind all earlier ones.', question: 'What is the right fix?', options: [
      { text: 'Bound the queue and answer 503 with Retry-After when it is full', correct: true, result: 'Memory stays flat, waits stay under a minute, and clients retry later or show "try again shortly".' },
      { text: 'Move the unbounded queue to disk so memory no longer runs out', result: 'No more crashes, but by evening an export waits three hours: the backlog still grows 300 a minute.' },
      { text: 'Silently drop the oldest queued exports when the array passes 10,000', result: 'Customers who paid for exports never receive them and never learn why.' },
    ] },
    { text: 'The queue is now bounded at 2,000 jobs and rejects with 503 when full. Product asks how to serve the extra demand.', question: 'What do you do next?', options: [
      { text: 'Add workers until completions exceed peak arrivals, keeping the bound', correct: true, result: 'Six workers finish 1,350 jobs/min; the queue drains every evening and 503s stop.' },
      { text: 'Raise the bound to 200,000 so nobody ever sees a 503', result: 'That is an unbounded queue again: the waits and the heap problem come back on the next busy day.' },
      { text: 'Retry rejected jobs inside the server in a tight loop', result: 'The retries add their own load, and the queue stays full of retried jobs.' },
    ] },
  ],
  resolution: 'A bounded queue turned slow death into an explicit 503 the client can handle, and capacity was then sized from the measured arrival and completion rates.',
  skills: ['reliability', 'background-jobs'],
});

// ---------- http-caching/cache-control-vary ----------

const reviewCacheHeaders = reviewEx({
  slug: 'review-cache-headers',
  title: 'Review: Cache-Control for four routes',
  tier: 'core',
  prompt: 'A CDN sits in front of this app. Review the caching headers. `/assets/app.js` keeps its name on every deploy; `/api/products` returns names in the language of `Accept-Language`; `/checkout/receipt` shows the last four card digits and the billing address. Flag each line with a problem and tag it.',
  code: [
    'function cacheHeaders(path, res) {',
    "  if (path === '/account') {",
    "    res.set('Cache-Control', 'public, max-age=300');",
    "  } else if (path === '/api/products') {",
    "    res.set('Cache-Control', 'public, max-age=60'); // names follow Accept-Language",
    "  } else if (path === '/assets/app.js') {",
    "    res.set('Cache-Control', 'public, max-age=31536000, immutable');",
    "  } else if (path === '/checkout/receipt') {",
    "    res.set('Cache-Control', 'no-cache');",
    '  }',
    '}',
  ].join('\n'),
  issues: [
    { match: "'public, max-age=300'", category: 'security', note: 'An account page marked public is stored by the CDN and served to other users. Use `private` (or `no-store`).' },
    { match: '// names follow Accept-Language', category: 'bug', note: 'The body depends on Accept-Language but no `Vary: Accept-Language` is sent, so the CDN serves the first language it stored to everyone.' },
    { match: "'public, max-age=31536000, immutable'", category: 'bug', note: '`immutable` for a year is only safe for fingerprinted names (`app.3f9a.js`). This file keeps its name, so users run the old script after every deploy.' },
    { match: "'no-cache'", category: 'security', note: '`no-cache` still lets caches store the receipt; it only forces revalidation. Personal payment data needs `no-store`.' },
  ],
  explanation: 'Each header answers three questions in order: may this be stored, by whom, and for how long without asking. Vary then says which request headers are part of the key.',
  skills: ['http-semantics', 'caching'],
});

// ---------- explain-backs (one per core lesson) ----------

export const EXPLAIN_BACKS = {
  'measuring-cost/accidental-quadratic': explain({
    slug: 'explain-index-not-scan',
    title: 'Explain: index instead of scanning',
    prompt: 'In 2–3 sentences, explain why `rows.filter((r) => ids.includes(r.id))` gets slow as both lists grow, what you change, and why it matters for an endpoint.',
    solution:
      'includes scans ids for every row, so the work is rows × ids: O(n²) when both grow, a million steps at 1,000 each. Build a Set from ids once, outside the loop, and each check becomes a constant-time lookup. Code that is instant on 100 test rows times out on 10,000 real ones.',
    rubric: [
      { id: 'hidden-scan', label: 'Says includes (or find/filter) inside a loop is a hidden scan, so the cost is n × m, quadratic when both grow.' },
      { id: 'index-once', label: 'Builds a Set or Map once, outside the loop, so each lookup is about constant time.' },
      { id: 'why-scale', label: 'Says small test data hides the cost, so endpoints that pass tests time out at production sizes.' },
    ],
    hints: ['How many elements does `includes` look at on each call?'],
    explanation: 'A method call looks like one step, but its cost is the length of what it scans. Naming the hidden loop is how you spot accidental quadratics in review.',
    skills: ['complexity'],
  }),
  'measuring-cost/indexing-batching': explain({
    slug: 'explain-batch-n-plus-one',
    title: 'Explain: the N+1 query and its fix',
    prompt: 'In 2–3 sentences, explain what an N+1 query is, how you fix it, and why it is slow even when every single query is fast.',
    solution:
      'Loading a list with one query and then each row\'s related record with its own query makes 1 + N round trips. Collect the unique ids, load them with one WHERE id IN (...) query, and index the rows by id. Each round trip costs network time however small the query, so 51 trips dominate a page.',
    rubric: [
      { id: 'define', label: 'Defines N+1 as one query for the list plus one query per row.' },
      { id: 'batch', label: 'Fixes it by batching the unique ids into one query (or a join) and indexing the results by id.' },
      { id: 'why-round-trips', label: 'Says every round trip has a fixed latency cost, so the count of trips, not query speed, dominates.' },
    ],
    hints: ['What does each query cost before the database even starts working?'],
    explanation: 'N+1 is the most common ORM performance bug because each line of code looks innocent. Counting round trips, not timing queries, is what exposes it.',
    skills: ['complexity', 'async-control-flow'],
  }),
  'memoization/memo-keys': explain({
    slug: 'explain-memo-key',
    title: 'Explain: what a memo key must hold',
    prompt: 'In 2–3 sentences, explain what a memo key must contain, what goes wrong when it is incomplete or the cache is unbounded, and why.',
    solution:
      'The key must include every input the result depends on, normalized so equivalent calls share one entry: a price keyed only on the sku ignores region and currency. An incomplete key serves one caller\'s answer to another, and a cache with no bound grows with every new input until memory runs out.',
    rubric: [
      { id: 'complete', label: 'Says the key holds every input that changes the result (normalized so equivalent calls match).' },
      { id: 'bounded', label: 'Says the cache needs a size bound (or eviction) because inputs keep arriving.' },
      { id: 'why-wrong-answers', label: 'Says an incomplete key returns wrong results to other callers and an unbounded cache leaks memory.' },
    ],
    hints: ['Which caller gets hurt when two different calls share one key?'],
    explanation: 'Most memoization bugs are key bugs. Writing the key down as "everything the answer depends on" turns a vague worry into a checklist.',
    skills: ['memoization'],
  }),
  'memoization/promise-dedupe': explain({
    slug: 'explain-inflight-dedupe',
    title: 'Explain: cache the promise, drop the failure',
    prompt: 'In 2–3 sentences, explain why an async memoizer stores the promise rather than the value, what it does when that promise rejects, and why.',
    solution:
      'Storing the promise before it settles lets every concurrent caller share one request; storing the value after await lets all of them miss and fetch. A rejected promise is removed, if it is still the cached one, so the next call retries. Otherwise one network blip fails that key until restart.',
    rubric: [
      { id: 'promise', label: 'Stores the pending promise synchronously so concurrent callers share one request.' },
      { id: 'evict', label: 'Removes a rejected promise (only if it is still the current entry) so the next call retries.' },
      { id: 'why-herd-and-stuck', label: 'Says storing after await lets a burst of callers all miss, and a cached rejection fails forever.' },
    ],
    hints: ['What do the second and third callers see while the first request is still pending?'],
    explanation: 'One Map of promises is both the in-flight table and the cache. React Query and SWR dedupe requests with exactly this mechanism.',
    skills: ['memoization', 'async-control-flow'],
  }),
  'caches/lru-ttl': explain({
    slug: 'explain-lru-ttl',
    title: 'Explain: what LRU and TTL each bound',
    prompt: 'In 2–3 sentences, explain what LRU and TTL each bound, why most caches need both, and how you would choose their sizes.',
    solution:
      'LRU bounds memory: when the cache is full it evicts the entry unused the longest. TTL bounds staleness: an entry older than its time to live counts as missing. Without both, a cache grows until the process runs out of memory or serves old data forever; size them from the hot set and how stale the data may be.',
    rubric: [
      { id: 'lru', label: 'Says LRU limits memory by evicting the least recently used entry when full.' },
      { id: 'ttl', label: 'Says TTL limits staleness by expiring entries after a fixed time.' },
      { id: 'why-both', label: 'Says without both the cache either leaks memory or serves stale data, and sizes come from the hot set and the allowed staleness.' },
    ],
    hints: ['Which policy answers "what if it is full?" and which answers "what if it is old?"'],
    explanation: 'Libraries such as lru-cache and Redis eviction policies implement both for you. The engineering decision is the numbers: how many entries, and how old is too old.',
    skills: ['caching'],
  }),
  'caches/cache-patterns': explain({
    slug: 'explain-cache-aside',
    title: 'Explain: cache-aside reads, writes and keys',
    prompt: 'In 2–3 sentences, explain how cache-aside handles a read and a write, the safe order on writes, and why private data needs the user in the cache key.',
    solution:
      'A read checks the cache, loads from the database on a miss and stores the row. A write updates the database first, then deletes every affected key, so a concurrent reader cannot refill old data. Keys for private data include the user or tenant id, or one user\'s cached page is served to another.',
    rubric: [
      { id: 'read-path', label: 'Describes the read: check the cache, load from the source on a miss, store the result.' },
      { id: 'write-order', label: 'Writes the database first and then invalidates every affected key.' },
      { id: 'why-key-and-order', label: 'Says deleting first lets a reader re-cache old data, and a key without the user leaks data across users.' },
    ],
    hints: ['What can a concurrent reader do between your two write steps?'],
    explanation: 'Cache-aside is simple, which is why its two classic bugs are so common: the wrong write order and a key that forgets whose data it is.',
    skills: ['caching', 'authorization'],
  }),
  'rate-control/debounce-throttle': explain({
    slug: 'explain-debounce-throttle',
    title: 'Explain: debounce or throttle?',
    prompt: 'In 2–3 sentences, explain when you debounce and when you throttle, with one example of each, and why these wrappers are tested on a fake scheduler.',
    solution:
      'Debounce waits until events stop for wait ms, then runs once with the latest value: search-as-you-type, autosave. Throttle runs at most once per interval during a burst: scroll, drag. Both depend on time, so a fake scheduler lets a test move the clock exactly instead of sleeping and flaking.',
    rubric: [
      { id: 'debounce', label: 'Debounce runs once after events stop (search box, autosave).' },
      { id: 'throttle', label: 'Throttle runs at most once per interval while events continue (scroll, drag).' },
      { id: 'why-fake-clock', label: 'Says real timers make tests slow and flaky, so an injected scheduler makes timing exact.' },
    ],
    hints: ['Should the handler run while the events are still arriving?'],
    explanation: 'Picking the wrong wrapper either floods the API or makes the UI feel frozen. The fake scheduler is what lets you prove which one you built.',
    skills: ['rate-limiting', 'testing'],
  }),
  'rate-control/coalescing-backpressure': explain({
    slug: 'explain-bounded-queue',
    title: 'Explain: why the queue must be bounded',
    prompt: 'In 2–3 sentences, explain why a queue in front of a slow dependency must be bounded, what it should do when full, and why.',
    solution:
      'If jobs arrive faster than workers finish them, an unbounded queue grows without limit, so latency and memory climb until the process dies. A bounded queue decides at the moment of overload: reject new work (503 or 429) when every item matters, or drop the oldest when only fresh data counts.',
    rubric: [
      { id: 'growth', label: 'Says arrivals above completions make an unbounded queue grow without limit.' },
      { id: 'policy', label: 'Names the overflow policies: reject new work (503/429) or drop the oldest, and when each fits.' },
      { id: 'why-fail-fast', label: 'Says the bound turns a slow outage (rising latency, out of memory) into an explicit signal callers can handle.' },
    ],
    hints: ['Compare 1,000 arrivals per second with 800 completions per second.'],
    explanation: 'Backpressure is the system telling producers "not now" early, while they can still retry, instead of failing everyone later.',
    skills: ['reliability'],
  }),
  'http-caching/etags-304': explain({
    slug: 'explain-revalidation',
    title: 'Explain: revalidation and what a 304 saves',
    prompt: 'In 2–3 sentences, explain how a client revalidates a cached response with an ETag, what a 304 saves and what it does not, and why that matters.',
    solution:
      'The client sends its stored tag in If-None-Match; if it matches the current ETag (weak comparison), the server answers 304 with no body and the client reuses its copy. A 304 saves the body\'s bytes but not the round trip, so it helps large responses, not latency; max-age avoids the trip.',
    rubric: [
      { id: 'flow', label: 'Describes If-None-Match carrying the stored ETag and a matching tag producing a bodiless 304.' },
      { id: 'saves', label: 'Says a 304 saves bandwidth (the body) but still costs a round trip.' },
      { id: 'why-latency', label: 'Says that is why freshness (max-age) is needed to save latency, while ETags save bytes.' },
    ],
    hints: ['Does the client still wait for the server when it revalidates?'],
    explanation: 'Revalidation and freshness are different tools. Confusing them leads to "we added ETags, why is the page still slow?"',
    skills: ['http-semantics'],
  }),
  'http-caching/cache-control-vary': explain({
    slug: 'explain-cache-control',
    title: 'Explain: Cache-Control for three kinds of response',
    prompt: 'In 2–3 sentences, choose Cache-Control for an account page, a fingerprinted script and a public product list, say what Vary adds, and why the choice matters.',
    solution:
      'The account page gets private (or no-store) so no CDN keeps it; the fingerprinted script gets public, max-age=31536000, immutable because its URL changes with its content; the product list gets public and a short max-age. Vary names request headers that change the body, so shared caches key on them.',
    rubric: [
      { id: 'user-data', label: 'Marks per-user pages private or no-store.' },
      { id: 'assets', label: 'Gives fingerprinted assets a long public max-age with immutable, and shared data a short public max-age.' },
      { id: 'why-shared', label: 'Says a shared cache serves one stored copy to everyone, so a wrong header (or missing Vary) leaks data or serves the wrong variant.' },
    ],
    hints: ['Who else can receive a copy that a CDN stored?'],
    explanation: 'Headers are instructions to every cache between you and the user. The defaults you pick decide whether a CDN is a speed-up or an incident.',
    skills: ['http-semantics', 'caching'],
  }),
};

// ---------- the plan per lesson ----------

/**
 * retrieve: [[slug | exercise, ideaId, title?]] items that open the lesson (moved to the front, wrapped in retrieve(); the
 *   optional title replaces a helper default such as 'Quick check', which the loader cannot humanise behind 'Retrieve: ').
 * core / extra: slugs whose tier is set explicitly. add: new exercises appended before the explain-back.
 */
const PLAN = {
  'measuring-cost/accidental-quadratic': {
    core: ['unique-ordered'],
    add: [quizGrowthOrder, quizDropConstants, quizFixedInner, outputHalving, countTagsLinear, estNestedLoop],
  },
  'measuring-cost/indexing-batching': {
    retrieve: [['index-by', 'arrays-objects/data-shaping/index-by-id'], [quizParallelStillN, 'async-js/patterns/parallel-when-independent', 'Promise.all versus one batch']],
    core: ['load-authors-batched'],
    add: [reviewNPlusOne],
  },
  'memoization/memo-keys': {
    retrieve: [['output-memo-calls', 'functions-deep/higher-order/closure-per-instance-state', 'Count the calls behind a memo'], ['quiz-pure-only', 'functions-deep/applied-patterns/pure-core', 'Which function is safe to memoize?']],
    core: ['price-quote-normalized'],
    extra: ['memoize-one-arg'],
    add: [reviewMemoKey],
  },
  'memoization/promise-dedupe': {
    core: ['memoize-async', 'config-loader-invalidate'],
  },
  'caches/lru-ttl': {
    core: ['simulate-ttl'],
    add: [estCacheMemory],
  },
  'caches/cache-patterns': {
    core: ['cache-aside-get'],
    add: [reviewCacheKeyLeak],
  },
  'rate-control/debounce-throttle': {
    core: ['debounce-trailing', 'typeahead'],
  },
  'rate-control/coalescing-backpressure': {
    core: ['bounded-queue'],
    add: [branchQueue],
  },
  'http-caching/etags-304': {
    retrieve: [['check-if-match', 'fullstack-crud/api-patterns/etags-and-idempotency-keys']],
    core: ['conditional-get', 'validator-precedence'],
  },
  'http-caching/cache-control-vary': {
    core: ['choose-cache-control'],
    add: [reviewCacheHeaders],
  },
};

/** Apply the plan for `path` ('module/lesson') to a lesson's exercises. Throws on a slug that does not exist. */
export function finish(path, exercises) {
  const plan = PLAN[path];
  if (!plan) throw new Error(`reinforce: no plan for ${path}`);
  let list = [...exercises, ...(plan.add ?? [])];
  const find = (slug) => {
    const ex = list.find((e) => e.id === slug);
    if (!ex) throw new Error(`reinforce ${path}: no exercise "${slug}"`);
    return ex;
  };
  const front = (plan.retrieve ?? []).map(([item, idea, title]) => {
    const ex = typeof item === 'string' ? find(item) : item;
    list = list.filter((e) => e !== ex);
    return retrieve(idea, title ? { ...ex, title } : ex);
  });
  const tiers = new Map([...(plan.core ?? []).map((s) => [s, 'core']), ...(plan.extra ?? []).map((s) => [s, 'extra'])]);
  for (const slug of tiers.keys()) find(slug);
  list = list.map((e) => (tiers.has(e.id) ? { ...e, tier: tiers.get(e.id) } : e));
  const back = EXPLAIN_BACKS[path];
  if (!back) throw new Error(`reinforce ${path}: no explain-back`);
  return [...front, ...list, back];
}
