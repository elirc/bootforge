import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref } from './_cs.mjs';

const M = 'url-shortener';

// ---------- Lesson 1: requirements, estimates and ids ----------

const idsLesson = lesson(
  'ids-and-estimates',
  'Requirements, estimates and short ids',
  `
## What you already know

This case study reuses skills from earlier courses:

- **JavaScript Fundamentals**: loops, integer division and \`%\`, which are all a base-62 encoder needs.
- **Data Structures & Algorithms** (maps and sets): a \`Map\` from short code to long URL is the whole data model of a shortener.
- **Web Security & Auth Fundamentals** (hashing): "What makes a hash useful?" showed that a hash is deterministic and spreads inputs evenly. Here a hash proposes short codes.
- **HTTP & REST**: the difference between \`301 Moved Permanently\` and \`302 Found\` decides whether browsers come back to you.
- **Functions Deep Dive** (closures): every stateful component in this course is a factory function that closes over its state.

## The system

A URL shortener turns \`https://example.com/some/very/long/path?with=params\` into \`https://sho.rt/3fZ9aQ\`. Visiting the short link redirects to the long one.

**Functional requirements:** create a short link (optionally with a custom alias and an expiry), redirect, and count clicks.
**Non-functional requirements:** redirects must be fast (they sit in front of every click) and highly available; codes must be unique and hard to guess in sequence; the system is **read-heavy**, often 100 reads per write.

### Back-of-envelope numbers

Say 100 million new links per month and a 100:1 read ratio. A month is about 2.6 million seconds (30 x 86,400), so writes are about 100,000,000 / 2,592,000 = **39 per second** and reads about **3,900 per second**. At 500 bytes per record kept for 5 years: 100M x 12 x 5 x 500 bytes = **3 TB**. That fits on a few machines; the hard part is read latency, not storage.

How long must codes be? With 62 characters (\`0-9a-zA-Z\`), 6 characters give 62^6 = 56.8 billion codes and 7 give 3.5 trillion. Six billion links over five years fit comfortably in 7 characters.

### Worked example: base 62

\`\`\`js
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
function encodeBase62(n) {
  if (n === 0) return '0';
  let out = '';
  while (n > 0) {
    out = ALPHABET[n % 62] + out; // lowest digit first, so prepend
    n = Math.floor(n / 62);
  }
  return out;
}
encodeBase62(125); // '21' because 125 = 2 * 62 + 1
\`\`\`

Line by line: zero is a special case because the loop would never run. Each pass takes the remainder (the lowest base-62 digit), prepends its character, and divides by 62. It is the same algorithm as printing a number in base 10, with a bigger alphabet.

### Where ids come from

- **Counter + base62:** every id is unique by construction. To avoid one central counter on every request, each app server **leases a block** of ids (say 1,000 at a time) and hands them out locally. The downside is that sequential codes are guessable.
- **Hash + truncate:** hash the URL and keep the first 7 characters. Codes look random, but two URLs can collide, so you must check the store and retry with a salt.

### Common mistakes

- Forgetting the zero case in the encoder, or appending digits instead of prepending them.
- Using the full hash as the code: unique, but far too long for a "short" link.
- Treating a collision with the **same** URL as an error. It is a free dedupe: return the existing code.
- Doing estimates without units. Write "39 writes/s" and "3 TB", not "39" and "3".
`,
  [
    quiz({
      slug: 'quiz-read-heavy',
      prompt: 'A shortener serves about 100 redirects for every link created. Which path deserves most of the optimization effort?',
      options: [
        'The redirect path: lookups by code, served from cache where possible',
        'The create path: generating unique codes and inserting rows as fast as possible',
        'The analytics dashboard',
        'Neither; a 100:1 ratio means load is balanced',
      ],
      answer: 0,
      hints: ['Which request happens 100 times more often?'],
      skills: ['system-design', 'capacity-estimation'],
      explanation:
        'With a 100:1 read/write ratio, nearly all traffic is redirects. Lookups by a single key are ideal for caching and read replicas, so the design concentrates on making that path fast and available. Creates at 39/s are easy for one database.',
    }),
    quiz({
      slug: 'quiz-code-length',
      prompt: 'You expect at most 1 trillion (10^12) links. What is the shortest base-62 code length that can give each one a unique code? (62^6 is about 5.7 x 10^10 and 62^7 is about 3.5 x 10^12.)',
      options: ['7 characters', '6 characters', '8 characters', '12 characters'],
      answer: 0,
      hints: ['Find the first power of 62 that is at least 10^12.'],
      skills: ['capacity-estimation'],
      explanation:
        '62^6 is only about 57 billion, too few. 62^7 is about 3.5 trillion, which covers 10^12 with room to spare. In practice teams add one more character of headroom when hash-based codes are used, because collisions grow as the space fills.',
    }),
    quiz({
      slug: 'quiz-301-302',
      prompt: 'Product wants an accurate click count for every short link. Which redirect status should the service return?',
      options: [
        '302 Found, because browsers do not cache it, so every click reaches the service',
        '301 Moved Permanently, because browsers cache it and every later click is faster',
        '200 OK with the long URL in the body',
        '404, then let the client retry',
      ],
      answer: 0,
      hints: ['Remember from HTTP & REST which redirect browsers cache.'],
      skills: ['http-semantics', 'system-design'],
      explanation:
        'Browsers cache a 301 and stop asking, which saves load but makes repeat clicks invisible. A 302 (or 307) is not cached by default, so each click comes back and can be counted. This is a real tradeoff: analytics versus load.',
    }),
    outputEx({
      slug: 'output-base62',
      code: code`
        const A = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
        function enc(n) {
          if (n === 0) return '0';
          let s = '';
          while (n > 0) { s = A[n % 62] + s; n = Math.floor(n / 62); }
          return s;
        }
        console.log([0, 9, 10, 61, 62, 125, 3843].map(enc).join(' '));
      `,
      hints: ['Digits 0-9 come first, then a-z (10-35), then A-Z (36-61).', '62 is "10" in base 62.'],
      explanation:
        'Values below 62 are single characters: 9 is "9", 10 is "a", 61 is "Z". 62 rolls over to "10", 125 = 2 x 62 + 1 is "21", and 3843 = 61 x 62 + 61 is "ZZ", the largest two-character code.',
    }),
    fnEx({
      slug: 'estimate-shortener',
      title: 'Back-of-envelope estimate',
      prompt: code`
        Export \`estimateShortener({ newPerMonth, readRatio, bytesPerRecord, years })\` returning \`{ writeQps, readQps, storageBytes }\`:
        - \`writeQps\` = \`Math.ceil(newPerMonth / 2592000)\` (a 30-day month in seconds)
        - \`readQps\` = \`writeQps * readRatio\`
        - \`storageBytes\` = \`newPerMonth * 12 * years * bytesPerRecord\`
      `,
      fn: 'estimateShortener',
      cases: [
        { args: [{ newPerMonth: 100000000, readRatio: 100, bytesPerRecord: 500, years: 5 }], expect: { writeQps: 39, readQps: 3900, storageBytes: 3000000000000 } },
        { args: [{ newPerMonth: 2592000, readRatio: 10, bytesPerRecord: 1000, years: 1 }], expect: { writeQps: 1, readQps: 10, storageBytes: 31104000000 } },
        { args: [{ newPerMonth: 10000, readRatio: 50, bytesPerRecord: 200, years: 2 }], expect: { writeQps: 1, readQps: 50, storageBytes: 48000000 } },
      ],
      starter: 'export function estimateShortener({ newPerMonth, readRatio, bytesPerRecord, years }) {\n  // your code here\n}\n',
      solution: code`
        export function estimateShortener({ newPerMonth, readRatio, bytesPerRecord, years }) {
          const writeQps = Math.ceil(newPerMonth / 2592000);
          return { writeQps, readQps: writeQps * readRatio, storageBytes: newPerMonth * 12 * years * bytesPerRecord };
        }
      `,
      hints: ['A 30-day month is 30 * 86400 = 2,592,000 seconds.', 'Round write QPS up: capacity is planned for the ceiling, not the floor.'],
      skills: ['capacity-estimation'],
      explanation:
        'Back-of-envelope estimates turn vague requirements into numbers you can design against. Rounding QPS up is deliberate: you provision for at least the load you expect. The storage figure shows that a shortener is small, so the design effort goes into latency and availability.',
    }),
    fnEx({
      slug: 'min-code-length',
      title: 'How many characters?',
      prompt: code`
        Export \`minCodeLength(totalKeys, alphabetSize)\`: the smallest length \`L >= 1\` such that \`alphabetSize ** L >= totalKeys\`.
        Use repeated multiplication (not floating-point logarithms, which can be off by one at exact powers).
      `,
      fn: 'minCodeLength',
      cases: [
        { args: [1, 62], expect: 1 },
        { args: [62, 62], expect: 1 },
        { args: [63, 62], expect: 2 },
        { args: [1000000000000, 62], expect: 7 },
        { args: [3600000000000, 62], expect: 8 },
        { args: [65536, 16], expect: 4 },
        { args: [65537, 16], expect: 5 },
      ],
      starter: 'export function minCodeLength(totalKeys, alphabetSize) {\n  // your code here\n}\n',
      solution: code`
        export function minCodeLength(totalKeys, alphabetSize) {
          let length = 1;
          let capacity = alphabetSize;
          while (capacity < totalKeys) {
            capacity *= alphabetSize;
            length++;
          }
          return length;
        }
      `,
      hints: ['Start with length 1 and capacity alphabetSize.', 'Multiply capacity until it reaches totalKeys.'],
      skills: ['capacity-estimation'],
      explanation:
        'Each extra character multiplies the code space by the alphabet size. The loop stops at the first length whose space covers every key. Math.log can return 3.9999999 or 4.0000001 at exact powers, so integer multiplication is the safer tool for small, exact answers.',
    }),
    fnEx({
      slug: 'encode-base62',
      title: 'Encode base 62',
      prompt: code`
        Export \`encodeBase62(n)\` for a non-negative integer \`n\`, using the alphabet
        \`0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ\` (digit value = index). \`encodeBase62(0)\` is \`'0'\`.
      `,
      fn: 'encodeBase62',
      cases: [
        { args: [0], expect: '0' },
        { args: [61], expect: 'Z' },
        { args: [62], expect: '10' },
        { args: [125], expect: '21' },
        { args: [238328], expect: '1000' },
        { args: [3521614606207], expect: 'ZZZZZZZ' },
      ],
      starter: 'const ALPHABET = \'0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ\';\n\nexport function encodeBase62(n) {\n  // your code here\n}\n',
      solution: code`
        const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

        export function encodeBase62(n) {
          if (n === 0) return '0';
          let out = '';
          while (n > 0) {
            out = ALPHABET[n % 62] + out;
            n = Math.floor(n / 62);
          }
          return out;
        }
      `,
      hints: ['n % 62 is the lowest digit.', 'Prepend each digit, then divide n by 62 (rounding down).'],
      explanation:
        'This is ordinary base conversion. Prepending works because remainders come out lowest digit first. 3,521,614,606,207 is 62^7 - 1, the largest 7-character code, which is why counter-based shorteners stay at 7 characters for trillions of links.',
    }),
    fnEx({
      slug: 'decode-base62',
      title: 'Decode base 62',
      prompt: code`
        Export \`decodeBase62(code)\`, the inverse of \`encodeBase62\` with the same alphabet. Return \`null\` if \`code\` is empty or contains a character outside the alphabet.
      `,
      fn: 'decodeBase62',
      cases: [
        { args: ['0'], expect: 0 },
        { args: ['Z'], expect: 61 },
        { args: ['21'], expect: 125 },
        { args: ['1000'], expect: 238328 },
        { args: ['ZZZZZZZ'], expect: 3521614606207 },
        { args: ['ab-c'], expect: null },
        { args: [''], expect: null },
      ],
      starter: 'const ALPHABET = \'0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ\';\n\nexport function decodeBase62(code) {\n  // your code here\n}\n',
      solution: code`
        const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

        export function decodeBase62(code) {
          if (!code) return null;
          let n = 0;
          for (const ch of code) {
            const digit = ALPHABET.indexOf(ch);
            if (digit < 0) return null;
            n = n * 62 + digit;
          }
          return n;
        }
      `,
      hints: ['Walk left to right: n = n * 62 + digit.', 'indexOf returns -1 for characters outside the alphabet.'],
      skills: ['crud-validation'],
      explanation:
        'Horner\'s rule builds the number one digit at a time. Rejecting unknown characters matters because codes arrive in URLs typed by strangers; a malformed code should become a 404, not a crash or a lookup of NaN.',
    }),
    fnEx({
      slug: 'valid-alias',
      title: 'Validate a custom alias',
      prompt: code`
        Users may pick a custom alias such as \`sho.rt/spring-sale\`. Export \`isValidAlias(alias)\`: true when
        - it is 4 to 30 characters of \`A-Z\`, \`a-z\`, \`0-9\`, \`_\` or \`-\`, and
        - its lowercase form is not reserved: \`api\`, \`admin\`, \`login\`, \`static\`, \`health\`.
        (Reserved words would shadow real routes on the same domain, as in Building APIs.)
      `,
      fn: 'isValidAlias',
      cases: [
        { args: ['spring-sale'], expect: true },
        { args: ['abc'], expect: false },
        { args: ['Admin'], expect: false },
        { args: ['HEALTH'], expect: false },
        { args: ['healthy'], expect: true },
        { args: ['has space'], expect: false },
        { args: ['a'.repeat(30)], expect: true },
        { args: ['a'.repeat(31)], expect: false },
        { args: ['emoji_ok_1'], expect: true },
      ],
      starter: 'export function isValidAlias(alias) {\n  // your code here\n}\n',
      solution: code`
        const RESERVED = new Set(['api', 'admin', 'login', 'static', 'health']);

        export function isValidAlias(alias) {
          return /^[A-Za-z0-9_-]{4,30}$/.test(alias) && !RESERVED.has(alias.toLowerCase());
        }
      `,
      hints: ['An anchored regex with a {4,30} quantifier handles length and characters together.', 'Compare against the reserved set in lowercase.'],
      skills: ['crud-validation', 'regex-basics'],
      explanation:
        'Validation at the edge keeps junk out of the key space. Reserved words matter in a shortener because short links and real routes like /api or /health share one domain; letting a user claim "admin" would hijack a route.',
    }),
    codeEx({
      slug: 'block-allocator',
      title: 'Lease id blocks to app servers',
      prompt: code`
        One central counter per request would be a bottleneck. Instead each app server leases a block of ids and hands them out locally.

        Export:
        - \`createAllocator(blockSize)\` with \`lease()\` returning \`{ from, to }\` (\`to\` exclusive). Blocks are consecutive, starting at 1: \`{ from: 1, to: 1 + blockSize }\`, then the next block, and so on.
        - \`createIdSource(allocator)\` with \`next()\` returning the next id from its current block. It leases **lazily**: only when it has no block or the block is used up.
      `,
      starter: 'export function createAllocator(blockSize) {\n  // your code here\n}\n\nexport function createIdSource(allocator) {\n  // your code here\n}\n',
      solution: code`
        export function createAllocator(blockSize) {
          let nextFrom = 1;
          return {
            lease() {
              const block = { from: nextFrom, to: nextFrom + blockSize };
              nextFrom += blockSize;
              return block;
            },
          };
        }

        export function createIdSource(allocator) {
          let current = null;
          let cursor = 0;
          return {
            next() {
              if (!current || cursor >= current.to) {
                current = allocator.lease();
                cursor = current.from;
              }
              return cursor++;
            },
          };
        }
      `,
      tests: [
        t('blocks are consecutive', "assert.equal(typeof mod.createAllocator, 'function', 'export createAllocator'); const a = mod.createAllocator(1000); assert.deepStrictEqual(a.lease(), { from: 1, to: 1001 }); assert.deepStrictEqual(a.lease(), { from: 1001, to: 2001 });"),
        t('two servers never share ids', "assert.equal(typeof mod.createIdSource, 'function', 'export createIdSource'); const alloc = mod.createAllocator(3); const a = mod.createIdSource(alloc); const b = mod.createIdSource(alloc); assert.equal(b.next(), 1, 'b asked first, so b gets the first block (lease lazily)'); assert.equal(a.next(), 4); assert.equal(a.next(), 5); assert.equal(a.next(), 6); assert.equal(a.next(), 7, 'a leases a fresh block'); assert.equal(b.next(), 2); assert.equal(b.next(), 3); assert.equal(b.next(), 10);"),
        t("lazy leasing with tiny blocks", "const alloc = mod.createAllocator(1); const s = mod.createIdSource(alloc); assert.deepStrictEqual(alloc.lease(), { from: 1, to: 2 }, 'creating a source must not lease a block'); assert.deepStrictEqual([s.next(), s.next(), s.next()], [2, 3, 4]); assert.deepStrictEqual(alloc.lease(), { from: 5, to: 6 });"),
      ],
      hints: ['The allocator only needs one number: where the next block starts.', 'The source keeps its block and a cursor; lease when the cursor reaches block.to.'],
      skills: ['scalability', 'closures'],
      explanation:
        'Block leasing turns one coordination call per id into one per thousand ids. If a server crashes, the rest of its block is simply skipped, so ids have gaps but never repeat. Gaps are harmless for short codes; duplicates would be a correctness bug.',
    }),
    codeEx({
      slug: 'hash-with-retry',
      title: 'Hash-based codes with collision retry',
      prompt: code`
        Export \`shorten(store, url, hashFn, length)\`. \`store\` is a \`Map\` from code to URL; \`hashFn(text)\` returns a long string (injected, so tests can force collisions).
        For attempt \`n = 0, 1, 2, ...\`:
        - the candidate is \`hashFn(url).slice(0, length)\` for \`n = 0\`, and \`hashFn(url + '#' + n).slice(0, length)\` after that (a salt);
        - if the store maps the candidate to **this same url**, return \`{ code, attempts: n + 1, created: false }\` (free dedupe);
        - if it maps it to a different url, that is a collision: try the next \`n\`;
        - otherwise store it and return \`{ code, attempts: n + 1, created: true }\`.
        After 5 failed attempts throw \`new Error('too many collisions')\`.
      `,
      starter: 'export function shorten(store, url, hashFn, length) {\n  // your code here\n}\n',
      solution: code`
        export function shorten(store, url, hashFn, length) {
          for (let n = 0; n < 5; n++) {
            const code = hashFn(n === 0 ? url : url + '#' + n).slice(0, length);
            const existing = store.get(code);
            if (existing === url) return { code, attempts: n + 1, created: false };
            if (existing === undefined) {
              store.set(code, url);
              return { code, attempts: n + 1, created: true };
            }
          }
          throw new Error('too many collisions');
        }
      `,
      tests: [
        t('first try and dedupe', "assert.equal(typeof mod.shorten, 'function', 'export shorten'); const store = new Map(); const h = (s) => ({ 'https://a.test': 'abc123xyz', 'https://b.test': 'qqq999zzz' })[s]; assert.deepStrictEqual(mod.shorten(store, 'https://a.test', h, 6), { code: 'abc123', attempts: 1, created: true }); assert.deepStrictEqual(mod.shorten(store, 'https://a.test', h, 6), { code: 'abc123', attempts: 1, created: false }); assert.equal(store.size, 1);"),
        t('collision retries with a salt', "const store = new Map([['abc123', 'https://other.test']]); const seen = []; const h = (s) => { seen.push(s); return ({ 'https://a.test': 'abc123xyz', 'https://a.test#1': 'abc123ppp', 'https://a.test#2': 'k9k9k9k9' })[s]; }; assert.deepStrictEqual(mod.shorten(store, 'https://a.test', h, 6), { code: 'k9k9k9', attempts: 3, created: true }); assert.deepStrictEqual(seen, ['https://a.test', 'https://a.test#1', 'https://a.test#2']); assert.equal(store.get('abc123'), 'https://other.test');"),
        t('gives up after 5 attempts', "const store = new Map([['zzzzzz', 'https://taken.test']]); assert.throws(() => mod.shorten(store, 'https://a.test', () => 'zzzzzzzz', 6), /too many collisions/);"),
      ],
      hints: ['Loop n from 0 to 4 and build the hash input with or without the salt.', 'Three outcomes per candidate: same url, different url, or free.'],
      skills: ['system-design', 'idempotency'],
      explanation:
        'Truncating a hash makes short codes, but it also makes collisions possible, and they become more likely as the table fills (the birthday problem). Salting and retrying resolves them. The "same url" branch makes shortening idempotent: asking twice yields the same link instead of two rows.',
    }),
  ],
);

// ---------- Lesson 2: redirect path, cache and analytics ----------

const redirectLesson = lesson(
  'redirects-and-analytics',
  'Redirect path, cache and click analytics',
  `
## What you already know

- **Performance & Caching**: "An LRU cache on Map" and "Cache-aside read". Here that same LRU becomes a cache tier in front of the link database.
- **Performance & Caching** (rate control): "Coalesce items into a window" batches many small events into one write, exactly what click counting needs.
- **Arrays & Objects**: grouping and counting with objects and \`reduce\`, which builds analytics rollups.
- **HTTP & REST**: 301, 302, 404 and 410 (Gone) status codes.

## The redirect path

Every click runs: parse code, look it up, check expiry, return a redirect. With 3,900 reads per second and a few hot links taking most traffic (link popularity follows a power law), a small in-memory **LRU cache** absorbs most lookups.

> The cache, database and counters in this lesson are **in-memory simulations** (\`Map\`s and objects). A production system would use Redis or Memcached and a real database, but the logic is identical.

### Worked example: cache-aside with expiry

\`\`\`js
function resolve(code) {
  let record = cache.get(code);          // 1. try the cache
  if (record) hits++;
  else {
    misses++;
    record = db.get(code) ?? null;       // 2. fall back to the database
    if (record) cache.set(code, record); // 3. fill the cache for next time
  }
  if (!record) return { status: 404 };
  if (record.expiresAt != null && now() >= record.expiresAt) return { status: 410 };
  return { status: record.permanent ? 301 : 302, location: record.url };
}
\`\`\`

Line by line: the cache is checked first and counted as a hit or miss. On a miss we read the database and fill the cache. Note what is cached: the **record**, not the response, so expiry is evaluated against the clock on every request. Caching a "302" response would keep redirecting after the link expired.

### Click analytics without a hot row

The naive approach runs \`UPDATE links SET clicks = clicks + 1\` on every redirect. A viral link then turns one database row into a lock-contention hotspot, and the redirect waits on a write. Instead, count in memory and **flush in batches** every few seconds: one write per link per interval, off the critical path. You trade a few seconds of freshness (and possibly losing an unflushed batch in a crash) for much cheaper writes.

### Common mistakes

- Caching responses instead of records, so expiry and edits are ignored.
- Forgetting to **invalidate** the cache when a link is edited or deleted.
- Counting clicks synchronously in the redirect path.
- Counting 404s and 410s as clicks.
`,
  [
    quiz({
      slug: 'quiz-power-law',
      prompt: 'The link table has 6 billion rows, but a cache holding only 1 million records serves 90% of redirects. Why does such a small cache work?',
      options: [
        'Link popularity is skewed: a small set of hot links gets most of the clicks',
        'The cache compresses records 6,000 to 1',
        'Most redirects are for links that do not exist',
        'The database is faster than the cache, so cache misses never cost anything extra',
      ],
      answer: 0,
      hints: ['Think about how clicks are distributed across links.'],
      skills: ['caching', 'system-design'],
      explanation:
        'Real traffic follows a power law: today\'s viral links get millions of clicks while most old links get none. An LRU keeps exactly the recently clicked links, so its hit ratio stays high even though it holds a tiny fraction of the data.',
    }),
    quiz({
      slug: 'quiz-counter-hotspot',
      prompt: 'A link goes viral at 20,000 clicks per second, and each redirect runs `UPDATE links SET clicks = clicks + 1 WHERE code = ?`. What goes wrong first?',
      options: [
        'Every request contends for a lock on the same row, so redirects queue behind writes',
        'The clicks column overflows',
        'The cache hit ratio drops to zero',
        'Nothing; a database handles single-row updates at any rate, so redirects stay just as fast',
      ],
      answer: 0,
      hints: ['All 20,000 writes target one row.'],
      skills: ['scalability', 'system-design'],
      explanation:
        'Concurrent updates to one row serialize on its lock, so throughput is capped and latency climbs for the redirect itself. Batching counts in memory and flushing periodically (or sharding the counter) removes the hotspot from the critical path.',
    }),
    outputEx({
      slug: 'output-lru-trace',
      code: code`
        const cache = new Map();
        let hits = 0, misses = 0;
        function get(code) {
          if (cache.has(code)) {
            const v = cache.get(code); cache.delete(code); cache.set(code, v); hits++;
          } else {
            misses++; cache.set(code, 'url-' + code);
            if (cache.size > 2) cache.delete(cache.keys().next().value);
          }
        }
        for (const c of ['a', 'b', 'a', 'c', 'b', 'a']) get(c);
        console.log('hits', hits, 'misses', misses, 'cached', [...cache.keys()].join(','));
      `,
      difficulty: 2,
      hints: ['Capacity is 2. Track the recency order after each step.', 'After a, b, a the order is b, a. Adding c evicts b.'],
      skills: ['caching'],
      explanation:
        'a miss, b miss, a hit (order b,a), c miss evicts b (order a,c), b miss evicts a (order c,b), a miss evicts c (order b,a). One hit and five misses: a cache smaller than the working set thrashes.',
    }),
    codeEx({
      slug: 'lru-tier',
      title: 'The LRU cache tier',
      prompt: code`
        In Performance & Caching you built an LRU on a \`Map\`. Rebuild it here as the redirect cache tier.
        Export \`createLru(capacity)\` returning \`{ get(key), set(key, value), delete(key), size }\`:
        - \`get\` returns the value (or \`undefined\`) and marks the key most recently used;
        - \`set\` inserts or overwrites (an overwrite also counts as a use) and evicts the least recently used key when over capacity;
        - \`delete\` removes a key (for invalidation); \`size\` is a getter.
      `,
      starter: 'export function createLru(capacity) {\n  // your code here\n}\n',
      solution: code`
        export function createLru(capacity) {
          const map = new Map();
          return {
            get(key) {
              if (!map.has(key)) return undefined;
              const value = map.get(key);
              map.delete(key);
              map.set(key, value);
              return value;
            },
            set(key, value) {
              if (map.has(key)) map.delete(key);
              map.set(key, value);
              if (map.size > capacity) map.delete(map.keys().next().value);
            },
            delete(key) {
              map.delete(key);
            },
            get size() {
              return map.size;
            },
          };
        }
      `,
      tests: [
        t('evicts least recently used', "assert.equal(typeof mod.createLru, 'function', 'export createLru'); const c = mod.createLru(2); c.set('a', 1); c.set('b', 2); assert.equal(c.get('a'), 1); c.set('c', 3); assert.equal(c.get('b'), undefined, 'b was least recently used'); assert.equal(c.get('a'), 1); assert.equal(c.get('c'), 3); assert.equal(c.size, 2);"),
        t('overwrite counts as use, delete invalidates', "const c = mod.createLru(2); c.set('a', 1); c.set('b', 2); c.set('a', 10); c.set('c', 3); assert.equal(c.get('a'), 10); assert.equal(c.get('b'), undefined); c.delete('a'); assert.equal(c.get('a'), undefined); assert.equal(c.size, 1);"),
      ],
      hints: ['Map iterates in insertion order, so the first key is the oldest.', 'Delete then set to move a key to the end.'],
      skills: ['caching'],
      explanation:
        'Same contract as the Performance & Caching LRU, now with delete for invalidation. Every operation is O(1), which matters at thousands of lookups per second. In production this tier is often a shared Redis with an LRU eviction policy configured.',
    }),
    fnEx({
      slug: 'resolve-record',
      title: 'Record to HTTP response',
      prompt: code`
        Export \`resolveRedirect(record, now)\`:
        - \`record\` is \`null\`: \`{ status: 404 }\`
        - \`record.expiresAt\` is a number and \`now >= record.expiresAt\`: \`{ status: 410 }\` (Gone)
        - otherwise \`{ status: record.permanent ? 301 : 302, location: record.url }\`
      `,
      fn: 'resolveRedirect',
      cases: [
        { args: [null, 0], expect: { status: 404 } },
        { args: [{ url: 'https://a.test' }, 5], expect: { status: 302, location: 'https://a.test' } },
        { args: [{ url: 'https://a.test', permanent: true }, 5], expect: { status: 301, location: 'https://a.test' } },
        { args: [{ url: 'https://a.test', expiresAt: 100 }, 99], expect: { status: 302, location: 'https://a.test' } },
        { args: [{ url: 'https://a.test', expiresAt: 100 }, 100], expect: { status: 410 } },
        { args: [{ url: 'https://a.test', expiresAt: null }, 1e12], expect: { status: 302, location: 'https://a.test' } },
      ],
      starter: 'export function resolveRedirect(record, now) {\n  // your code here\n}\n',
      solution: code`
        export function resolveRedirect(record, now) {
          if (!record) return { status: 404 };
          if (typeof record.expiresAt === 'number' && now >= record.expiresAt) return { status: 410 };
          return { status: record.permanent ? 301 : 302, location: record.url };
        }
      `,
      hints: ['Check missing, then expired, then build the redirect.', 'expiresAt may be absent or null: only numbers expire.'],
      skills: ['http-semantics'],
      explanation:
        '410 Gone tells clients and crawlers the link existed but was retired, which is more honest than 404. Keeping this mapping a pure function of (record, now) lets the cache store records and still apply expiry correctly on every request.',
    }),
    codeEx({
      slug: 'redirect-service',
      title: 'Cache-aside redirect service',
      prompt: code`
        Export \`createRedirectService({ db, cacheSize, now })\`. \`db\` is a \`Map\` from code to record \`{ url, expiresAt?, permanent? }\`; \`now()\` is an injected clock.
        Return:
        - \`resolve(code)\`: look in an LRU cache of **records** (capacity \`cacheSize\`); on a miss read \`db\` and cache the record if it exists. Then respond as in \`resolveRedirect\`: 404 if missing, 410 if \`now() >= expiresAt\`, else 301/302 with \`location\`.
        - \`invalidate(code)\`: drop the code from the cache (called after an edit or delete).
        - \`stats()\`: \`{ hits, misses }\`.
      `,
      starter: 'export function createRedirectService({ db, cacheSize, now }) {\n  // your code here\n}\n',
      solution: code`
        export function createRedirectService({ db, cacheSize, now }) {
          const cache = new Map();
          let hits = 0;
          let misses = 0;
          return {
            resolve(code) {
              let record;
              if (cache.has(code)) {
                hits++;
                record = cache.get(code);
                cache.delete(code);
                cache.set(code, record);
              } else {
                misses++;
                record = db.get(code) ?? null;
                if (record) {
                  cache.set(code, record);
                  if (cache.size > cacheSize) cache.delete(cache.keys().next().value);
                }
              }
              if (!record) return { status: 404 };
              if (typeof record.expiresAt === 'number' && now() >= record.expiresAt) return { status: 410 };
              return { status: record.permanent ? 301 : 302, location: record.url };
            },
            invalidate(code) {
              cache.delete(code);
            },
            stats() {
              return { hits, misses };
            },
          };
        }
      `,
      tests: [
        t('miss then hit', "assert.equal(typeof mod.createRedirectService, 'function', 'export createRedirectService'); const db = new Map([['a', { url: 'https://a.test' }]]); const s = mod.createRedirectService({ db, cacheSize: 10, now: () => 0 }); assert.deepStrictEqual(s.resolve('a'), { status: 302, location: 'https://a.test' }); assert.deepStrictEqual(s.resolve('a'), { status: 302, location: 'https://a.test' }); assert.deepStrictEqual(s.resolve('nope'), { status: 404 }); assert.deepStrictEqual(s.stats(), { hits: 1, misses: 2 });"),
        t('expiry is checked on cached records', "let t = 0; const db = new Map([['a', { url: 'https://a.test', expiresAt: 50 }]]); const s = mod.createRedirectService({ db, cacheSize: 10, now: () => t }); assert.equal(s.resolve('a').status, 302); t = 50; assert.deepStrictEqual(s.resolve('a'), { status: 410 }); assert.deepStrictEqual(s.stats(), { hits: 1, misses: 1 });"),
        t('invalidate picks up edits', "const db = new Map([['a', { url: 'https://old.test' }]]); const s = mod.createRedirectService({ db, cacheSize: 10, now: () => 0 }); s.resolve('a'); db.set('a', { url: 'https://new.test', permanent: true }); assert.equal(s.resolve('a').location, 'https://old.test', 'stale until invalidated'); s.invalidate('a'); assert.deepStrictEqual(s.resolve('a'), { status: 301, location: 'https://new.test' });"),
        t('capacity is respected', "const db = new Map([['a', { url: 'A' }], ['b', { url: 'B' }]]); const s = mod.createRedirectService({ db, cacheSize: 1, now: () => 0 }); s.resolve('a'); s.resolve('b'); s.resolve('a'); assert.deepStrictEqual(s.stats(), { hits: 0, misses: 3 });"),
      ],
      hints: ['Cache the record, not the response.', 'Count a hit or miss before deciding the status.', 'The LRU logic from the previous exercise fits inside the factory.'],
      skills: ['caching', 'system-design'],
      explanation:
        'This is cache-aside: the application reads the cache, falls back to the store, and fills the cache. Because records are cached, expiry is evaluated freshly on every hit. The invalidate test shows the classic risk: without invalidation, an edited link keeps redirecting to the old target until it is evicted.',
    }),
    codeEx({
      slug: 'click-batcher',
      title: 'Batch click counts',
      prompt: code`
        Like "Coalesce items into a window" from Performance & Caching, count clicks in memory and write them in batches.
        Export \`createClickCounter()\` with:
        - \`record(code)\`: count one click;
        - \`flush()\`: return \`[[code, count], ...]\` sorted by code (ascending), and reset the counts so the next flush only reports new clicks;
        - \`pending()\`: the total number of clicks not yet flushed.
      `,
      starter: 'export function createClickCounter() {\n  // your code here\n}\n',
      solution: code`
        export function createClickCounter() {
          let counts = new Map();
          let total = 0;
          return {
            record(code) {
              counts.set(code, (counts.get(code) ?? 0) + 1);
              total++;
            },
            flush() {
              const batch = [...counts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
              counts = new Map();
              total = 0;
              return batch;
            },
            pending() {
              return total;
            },
          };
        }
      `,
      tests: [
        t('batches and resets', "assert.equal(typeof mod.createClickCounter, 'function', 'export createClickCounter'); const c = mod.createClickCounter(); for (const x of ['b', 'a', 'b', 'b', 'c']) c.record(x); assert.equal(c.pending(), 5); assert.deepStrictEqual(c.flush(), [['a', 1], ['b', 3], ['c', 1]]); assert.equal(c.pending(), 0); assert.deepStrictEqual(c.flush(), []); c.record('a'); assert.deepStrictEqual(c.flush(), [['a', 1]]);"),
        t("pending counts every click across codes", "const c = mod.createClickCounter(); assert.equal(c.pending(), 0); assert.deepStrictEqual(c.flush(), []); for (const x of ['k9', 'a1', 'k10', 'a1']) c.record(x); assert.equal(c.pending(), 4); assert.deepStrictEqual(c.flush(), [['a1', 2], ['k10', 1], ['k9', 1]]); assert.equal(c.pending(), 0);"),
        t("counters are independent", "const a = mod.createClickCounter(); const b = mod.createClickCounter(); a.record('x'); a.record('x'); assert.equal(b.pending(), 0, 'b has no clicks'); assert.deepStrictEqual(b.flush(), []); assert.deepStrictEqual(a.flush(), [['x', 2]]);"),
      ],
      hints: ['A Map from code to count.', 'Sort the entries, then replace the Map with a new empty one.'],
      skills: ['system-design', 'data-transformation'],
      explanation:
        'Five clicks became three writes; for a viral link, 20,000 clicks per second become one write per flush interval. The tradeoff is freshness and durability: unflushed counts are lost if the process dies, which is usually acceptable for analytics but never for money.',
    }),
    fnEx({
      slug: 'top-links',
      title: 'Top links from a click log',
      prompt: code`
        Export \`topLinks(clicks, k)\`. \`clicks\` is an array of codes, one per click. Return the \`k\` most clicked as \`[[code, count], ...]\`, sorted by count descending, then code ascending.
      `,
      fn: 'topLinks',
      cases: [
        { args: [['a', 'b', 'a', 'c', 'b', 'a'], 2], expect: [['a', 3], ['b', 2]] },
        { args: [['x', 'y', 'z'], 2], expect: [['x', 1], ['y', 1]] },
        { args: [['q'], 5], expect: [['q', 1]] },
        { args: [[], 3], expect: [] },
      ],
      starter: 'export function topLinks(clicks, k) {\n  // your code here\n}\n',
      solution: code`
        export function topLinks(clicks, k) {
          const counts = new Map();
          for (const c of clicks) counts.set(c, (counts.get(c) ?? 0) + 1);
          return [...counts.entries()]
            .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
            .slice(0, k);
        }
      `,
      hints: ['Count first, then sort the entries.', 'Use a tie-breaker so the order is deterministic.'],
      skills: ['data-transformation'],
      explanation:
        'Counting then sorting is O(n + m log m). A deterministic tie-breaker matters for dashboards and tests: without it, equal counts can swap places between refreshes. Data Structures & Algorithms shows a heap can do this in O(m log k) when m is huge.',
    }),
    fnEx({
      slug: 'clicks-per-day',
      title: 'Daily click rollup',
      prompt: code`
        Export \`clicksPerDay(events)\`. Each event is \`{ code, ts }\` with \`ts\` in epoch milliseconds. Return an object \`{ [code]: { [day]: count } }\` where \`day\` is the UTC date \`YYYY-MM-DD\` (\`new Date(ts).toISOString().slice(0, 10)\`).
      `,
      fn: 'clicksPerDay',
      cases: [
        { args: [[{ code: 'a', ts: 0 }, { code: 'a', ts: 86399999 }, { code: 'a', ts: 86400000 }, { code: 'b', ts: 1000 }]], expect: { a: { '1970-01-01': 2, '1970-01-02': 1 }, b: { '1970-01-01': 1 } } },
        { args: [[]], expect: {} },
        { args: [[{ code: 'z', ts: 1700000000000 }, { code: 'z', ts: 1700000000001 }]], expect: { z: { '2023-11-14': 2 } } },
      ],
      starter: 'export function clicksPerDay(events) {\n  // your code here\n}\n',
      solution: code`
        export function clicksPerDay(events) {
          const out = {};
          for (const { code, ts } of events) {
            const day = new Date(ts).toISOString().slice(0, 10);
            out[code] ??= {};
            out[code][day] = (out[code][day] ?? 0) + 1;
          }
          return out;
        }
      `,
      hints: ['Group by code first, then by day inside it.', '??= creates the inner object on first use.'],
      skills: ['data-transformation', 'timestamps'],
      explanation:
        'Rollups precompute what dashboards ask for, so a chart reads 30 small rows instead of scanning millions of raw click events. Bucketing in UTC avoids each viewer seeing different day boundaries; converting to a local time zone is a display concern.',
    }),
    codeEx({
      slug: 'shortener-challenge',
      title: 'Challenge: the whole shortener',
      difficulty: 3,
      prompt: code`
        Integrate the pieces. Export \`createShortener({ hash, length, cacheSize, now })\`:
        - \`shorten(url, { alias, ttlMs } = {})\` returns a code.
          - With \`alias\`: if it is not valid (4-30 of \`A-Za-z0-9_-\`, lowercase not one of \`api admin login static health\`) throw \`Error('invalid alias')\`. If the alias belongs to a **different** url throw \`Error('alias taken')\`. Otherwise store it (or reuse it for the same url).
          - Without alias: candidates are \`hash(url).slice(0, length)\`, then \`hash(url + '#' + n).slice(0, length)\` for n = 1..4. Reuse a candidate that already maps to this url; skip one that maps to another url; store the first free one. After 5 tries throw \`Error('too many collisions')\`.
          - A new record is \`{ url, expiresAt: ttlMs ? now() + ttlMs : null }\`. Reused records keep their expiry.
        - \`resolve(code)\` returns \`{ status: 302, location }\`, \`{ status: 404 }\` or \`{ status: 410 }\` (when \`now() >= expiresAt\`). Reads go through an LRU cache of records with capacity \`cacheSize\`; only records that exist are cached. Each 302 counts one click.
        - \`clicks(code)\` returns the click count (0 if none).
        - \`stats()\` returns \`{ hits, misses }\` for the cache.
      `,
      starter: 'export function createShortener({ hash, length, cacheSize, now }) {\n  // your code here\n}\n',
      solution: code`
        const RESERVED = new Set(['api', 'admin', 'login', 'static', 'health']);
        const validAlias = (a) => /^[A-Za-z0-9_-]{4,30}$/.test(a) && !RESERVED.has(a.toLowerCase());

        export function createShortener({ hash, length, cacheSize, now }) {
          const db = new Map();
          const cache = new Map();
          const clickCounts = new Map();
          let hits = 0;
          let misses = 0;
          const record = (url, ttlMs) => ({ url, expiresAt: ttlMs ? now() + ttlMs : null });

          function shorten(url, { alias, ttlMs } = {}) {
            if (alias !== undefined) {
              if (!validAlias(alias)) throw new Error('invalid alias');
              const existing = db.get(alias);
              if (existing && existing.url !== url) throw new Error('alias taken');
              if (!existing) db.set(alias, record(url, ttlMs));
              return alias;
            }
            for (let n = 0; n < 5; n++) {
              const code = hash(n === 0 ? url : url + '#' + n).slice(0, length);
              const existing = db.get(code);
              if (existing && existing.url === url) return code;
              if (!existing) {
                db.set(code, record(url, ttlMs));
                return code;
              }
            }
            throw new Error('too many collisions');
          }

          function lookup(code) {
            if (cache.has(code)) {
              hits++;
              const rec = cache.get(code);
              cache.delete(code);
              cache.set(code, rec);
              return rec;
            }
            misses++;
            const rec = db.get(code) ?? null;
            if (rec) {
              cache.set(code, rec);
              if (cache.size > cacheSize) cache.delete(cache.keys().next().value);
            }
            return rec;
          }

          function resolve(code) {
            const rec = lookup(code);
            if (!rec) return { status: 404 };
            if (rec.expiresAt !== null && now() >= rec.expiresAt) return { status: 410 };
            clickCounts.set(code, (clickCounts.get(code) ?? 0) + 1);
            return { status: 302, location: rec.url };
          }

          return {
            shorten,
            resolve,
            clicks: (code) => clickCounts.get(code) ?? 0,
            stats: () => ({ hits, misses }),
          };
        }
      `,
      tests: [
        t('hash codes, dedupe, resolve, clicks', "assert.equal(typeof mod.createShortener, 'function', 'export createShortener'); const h = (s) => ({ 'https://a.test': 'aaaa1111', 'https://b.test': 'bbbb2222' })[s]; const s = mod.createShortener({ hash: h, length: 4, cacheSize: 10, now: () => 0 }); assert.equal(s.shorten('https://a.test'), 'aaaa'); assert.equal(s.shorten('https://a.test'), 'aaaa'); assert.equal(s.shorten('https://b.test'), 'bbbb'); assert.deepStrictEqual(s.resolve('aaaa'), { status: 302, location: 'https://a.test' }); s.resolve('aaaa'); assert.deepStrictEqual(s.resolve('zzzz'), { status: 404 }); assert.equal(s.clicks('aaaa'), 2); assert.equal(s.clicks('zzzz'), 0); assert.deepStrictEqual(s.stats(), { hits: 1, misses: 2 });"),
        t('collisions salt and retry', "const h = (s) => ({ 'https://a.test': 'xxxx0000', 'https://b.test': 'xxxx9999', 'https://b.test#1': 'yyyy0000' })[s]; const s = mod.createShortener({ hash: h, length: 4, cacheSize: 10, now: () => 0 }); assert.equal(s.shorten('https://a.test'), 'xxxx'); assert.equal(s.shorten('https://b.test'), 'yyyy'); assert.equal(s.resolve('yyyy').location, 'https://b.test'); const always = mod.createShortener({ hash: () => 'cccc', length: 4, cacheSize: 1, now: () => 0 }); always.shorten('https://first.test'); assert.throws(() => always.shorten('https://second.test'), /too many collisions/);"),
        t('aliases', "const s = mod.createShortener({ hash: () => 'hhhhhhhh', length: 4, cacheSize: 10, now: () => 0 }); assert.equal(s.shorten('https://sale.test', { alias: 'spring-sale' }), 'spring-sale'); assert.equal(s.shorten('https://sale.test', { alias: 'spring-sale' }), 'spring-sale'); assert.throws(() => s.shorten('https://other.test', { alias: 'spring-sale' }), /alias taken/); assert.throws(() => s.shorten('https://x.test', { alias: 'Admin' }), /invalid alias/); assert.throws(() => s.shorten('https://x.test', { alias: 'no' }), /invalid alias/); assert.equal(s.resolve('spring-sale').location, 'https://sale.test');"),
        t('ttl expiry through the cache, no clicks counted when gone', "let t = 1000; const s = mod.createShortener({ hash: () => 'tttt0000', length: 4, cacheSize: 10, now: () => t }); const c = s.shorten('https://t.test', { ttlMs: 500 }); assert.equal(s.resolve(c).status, 302); t = 1499; assert.equal(s.resolve(c).status, 302); t = 1500; assert.deepStrictEqual(s.resolve(c), { status: 410 }); assert.equal(s.clicks(c), 2); assert.deepStrictEqual(s.stats(), { hits: 2, misses: 1 });"),
        t('LRU capacity', "const h = (s) => s.replace('https://', '').padEnd(8, '0'); const s = mod.createShortener({ hash: h, length: 4, cacheSize: 2, now: () => 0 }); const a = s.shorten('https://aaaa'); const b = s.shorten('https://bbbb'); const c = s.shorten('https://cccc'); s.resolve(a); s.resolve(b); s.resolve(a); s.resolve(c); s.resolve(b); assert.deepStrictEqual(s.stats(), { hits: 1, misses: 4 });"),
      ],
      hints: [
        'Keep three Maps: the database of records, the LRU cache, and click counts.',
        'Write shorten in two branches (alias vs hash loop) and resolve as lookup + status.',
        'Only count a click on the 302 branch, after the expiry check.',
      ],
      skills: ['system-design', 'caching'],
      explanation:
        'This combines every component from the module: alias validation, hash codes with salted retries and dedupe, a TTL-aware cache-aside read path, and click counting. Keeping the record (with expiresAt) in the cache, not the response, is what makes expiry correct for hot links; counting only successful redirects keeps analytics honest.',
    }),
    fnEx({
      slug: 'simulate-redirects',
      title: 'Replay a redirect log through the cache',
      reviewOf: ref(M, 'redirects-and-analytics', 'shortener-challenge'),
      prompt: code`
        Capacity planning question: "with a cache of N records, what hit ratio does yesterday's traffic get?"
        Export \`simulateRedirects(records, log, cacheSize, now)\`. \`records\` is an object \`{ [code]: { url, expiresAt?, permanent? } }\` (the database) and \`log\` is an array of requested codes.
        Replay the log through an LRU cache of records (only existing records are cached; every lookup is a hit or a miss). Return \`{ statuses, hits, misses }\` where \`statuses\` lists the status for each request: 404 missing, 410 when \`expiresAt\` is a number and \`now >= expiresAt\`, 301 when \`permanent\`, else 302.
      `,
      fn: 'simulateRedirects',
      cases: [
        {
          args: [{ a: { url: 'A' }, b: { url: 'B', expiresAt: 50 }, c: { url: 'C', permanent: true } }, ['a', 'b', 'a', 'c', 'b', 'x', 'a'], 2, 100],
          expect: { statuses: [302, 410, 302, 301, 410, 404, 302], hits: 1, misses: 6 },
        },
        { args: [{ a: { url: 'A' } }, ['a', 'a', 'a'], 1, 0], expect: { statuses: [302, 302, 302], hits: 2, misses: 1 } },
        { args: [{}, ['q', 'q'], 5, 0], expect: { statuses: [404, 404], hits: 0, misses: 2 } },
      ],
      starter: 'export function simulateRedirects(records, log, cacheSize, now) {\n  // your code here\n}\n',
      solution: code`
        export function simulateRedirects(records, log, cacheSize, now) {
          const cache = new Map();
          let hits = 0;
          let misses = 0;
          const statuses = log.map((code) => {
            let rec;
            if (cache.has(code)) {
              hits++;
              rec = cache.get(code);
              cache.delete(code);
              cache.set(code, rec);
            } else {
              misses++;
              rec = Object.hasOwn(records, code) ? records[code] : null;
              if (rec) {
                cache.set(code, rec);
                if (cache.size > cacheSize) cache.delete(cache.keys().next().value);
              }
            }
            if (!rec) return 404;
            if (typeof rec.expiresAt === 'number' && now >= rec.expiresAt) return 410;
            return rec.permanent ? 301 : 302;
          });
          return { statuses, hits, misses };
        }
      `,
      hints: ['Use the same Map-based LRU as before.', 'Decide hit or miss first, then the status from the record.'],
      skills: ['caching', 'capacity-estimation'],
      explanation:
        'Replaying real traffic through a simulated cache is how teams size cache tiers before buying memory. Note the third case: missing codes are never cached here, so a flood of bogus codes misses every time. Production systems often cache negative results briefly to protect the database from that.',
    }),
    writtenEx({
      slug: 'review-shortener-pr',
      title: 'Design review: "make redirects faster"',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'caching'],
      prompt: code`
        A teammate's PR titled "Make redirects faster" changes the shortener as follows:

        1. Redirects now return **301** instead of 302 "so browsers cache them and we get less traffic".
        2. The redirect handler runs \`UPDATE links SET clicks = clicks + 1 WHERE code = ?\` before responding, "so the dashboard is always exact".
        3. A new in-process cache stores the **final HTTP response** (\`{ status, location }\`) per code for 24 hours. There is no invalidation on edit or delete.
        4. Codes are now the first 5 characters of the URL's SHA-256 hex digest; on a collision the insert fails with a 500.

        Context: 3,900 redirects/s at peak, product sells "click analytics" and link expiry, and users can edit a link's target.
        Write a review: findings (with the concrete failure each causes), what to change, and how you would verify it.
      `,
      starter: 'Findings:\n\nRequested changes:\n\nVerification:\n',
      solution: code`
        Findings:
        1. 301 is cached by browsers indefinitely. Repeat clicks never reach us, so the paid click analytics undercount, and edits or expiry cannot take effect for anyone who already clicked. Keep 302 (or 307); reduce load with our own cache instead.
        2. A synchronous UPDATE per redirect puts a write on the hot path and makes a viral link's row a lock hotspot: redirect latency rises with popularity. Count in memory and flush batched increments every few seconds (or publish click events to a queue and aggregate).
        3. Caching responses for 24h breaks expiry (an expired link keeps redirecting for up to a day) and edits (old target served until TTL). Cache the record (url, expiresAt) with a shorter TTL, evaluate expiry on each request, and invalidate on edit/delete.
        4. Five hex characters is only 16^5 = ~1M codes; at 39 new links/s collisions start within minutes and every one is a user-facing 500. Use base62 and 7+ characters, and on collision retry with a salt (or reuse the code when it maps to the same URL).
        Verification: unit tests for expiry through the cache, an edit followed by resolve, a forced collision via an injected hash; a load test comparing p99 redirect latency before/after; and a reconciliation check that flushed click totals match the raw click log within the flush interval.
      `,
      rubric: rubric([
        ['status-code', 'Explains that 301 is cached by browsers and so breaks click analytics, edits and expiry; recommends 302/307.'],
        ['hot-row', 'Identifies the synchronous per-click UPDATE as a hot-row write on the critical path and proposes batching or async aggregation.'],
        ['cache-records', 'Points out that caching responses without invalidation ignores expiry and edits; proposes caching records plus invalidation or short TTL.'],
        ['code-space', 'Does the math showing 5 hex characters (about 1M codes) collide quickly, and proposes longer base62 codes with salted retry or dedupe.'],
        ['verification', 'Proposes concrete verification: tests with an injected clock/hash and a load or reconciliation check.'],
      ]),
      hints: ['Check each change against a stated requirement: analytics, expiry, edits, load.', 'Do the arithmetic on 16^5.'],
      explanation:
        'Every change in the PR optimizes one number while breaking a product requirement. A good design review ties each finding to a concrete failure and a measurable fix. Notice how the earlier exercises map onto it: status mapping, cache-aside with invalidation, batching, and collision handling.',
    }),
  ],
);

export default module_(M, 'Case study: URL shortener', [idsLesson, redirectLesson]);
