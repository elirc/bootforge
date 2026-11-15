import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for System Design Case Studies: the URL shortener, rate limiter, news feed,
// chat and notifications, file storage, autocomplete and payments ledger, practiced through
// recall, Parsons problems, completion, spot-the-bug, matching, and worked examples.
// Snippets are the course's in-memory simulations; SQL snippets mirror its real SQLite schemas.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from the seven case studies: the URL shortener, the rate limiter, the news feed, chat and notifications, file storage, autocomplete, and the payments ledger. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Four API nodes behind a round-robin balancer each enforce "100 requests per minute per user" with their own memory. What limit does a user really get?*

1. Commit to an answer first, for example "100, because each node checks it".
2. Flip: about **400 per minute**. Round robin spreads the user's requests over four nodes, and each node counts only the quarter it sees.
3. You missed it, so press **Again**. The card trains the reason every distributed limiter needs a shared counter store.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing a number without its derivation. For estimate cards, recall the formula as well as the result.
`, [
  flashcard({ slug: 'card-shortener-estimate', front: '100 million new links a month with 100 redirects per link created. About how many writes and reads per second?', back: 'A 30-day month is 2,592,000 seconds, so about **39 writes/s** and **3,900 reads/s**. At 500 bytes per link kept 5 years, storage is about 3 TB: read latency is the hard part, not storage.', explanation: 'Always attach units to an estimate: "39 writes/s", not "39".', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-code-length', front: 'How many codes do 6 and 7 base-62 characters give?', back: '62^6 is about **56.8 billion** and 62^7 is about **3.5 trillion**. Six billion links over five years fit comfortably in 7 characters.', explanation: 'Find the smallest length L with 62^L >= the number of keys, using integer multiplication rather than logarithms.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-id-strategies', front: 'Compare counter + base62 with hash + truncate for short codes.', back: '**Counter + base62**: unique by construction, but sequential codes are guessable; servers lease id blocks to avoid a central counter per request. **Hash + truncate**: random-looking, but codes can collide, so check the store and retry with a salt.', explanation: 'A hash collision with the **same** URL is not an error. It is a free dedupe: return the existing code.', skills: ['system-design'] }),
  flashcard({ slug: 'card-301-302', front: 'Why does a shortener that counts clicks return 302 instead of 301?', back: 'Browsers cache a **301** and go straight to the long URL next time, so later clicks never reach the service. A **302** sends every click through the service, where it can be counted.', explanation: 'The trade-off: 302 costs more redirect traffic in exchange for accurate analytics and the ability to change or expire links.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-cache-record', front: 'In the redirect cache, why cache the link record and not the HTTP response?', back: 'Expiry is evaluated against the clock on **every** request. A cached "302" would keep redirecting after the link expired, instead of returning 410 Gone.', explanation: 'Edits and deletes still need cache invalidation; caching the record only fixes time-based checks.', skills: ['caching'] }),
  flashcard({ slug: 'card-click-batching', front: 'A viral link gets 20,000 clicks per second. Why not run `UPDATE links SET clicks = clicks + 1` per redirect?', back: 'One row becomes a lock-contention hotspot and every redirect waits on a write. Count in memory and **flush in batches** every few seconds: one write per link per interval, off the critical path.', explanation: 'The trade-off is a few seconds of freshness, and possibly losing an unflushed batch in a crash.', skills: ['system-design'] }),
  flashcard({ slug: 'card-limiter-algorithms', front: 'Which rate-limiting algorithm\'s memory grows with the limit, and which allows 2x the limit across a boundary?', back: 'The **sliding log** stores one timestamp per allowed request, so memory grows with the limit. The **fixed window** allows up to 2x the limit in a short span that straddles a window boundary.', explanation: 'The sliding window counter (2 counters) and the token bucket (tokens + last refill) both use constant memory per key.', skills: ['rate-limiting'] }),
  flashcard({ slug: 'card-token-bucket', front: 'How does a per-key token bucket refill without a timer per key?', back: 'Lazily, from elapsed time on each request: `tokens = min(capacity, tokens + elapsedMs * ratePerSec / 1000)`. The state is two numbers, about 16 bytes per key.', explanation: 'Capping at capacity keeps a key that was idle for a day from getting a huge burst.', skills: ['rate-limiting'] }),
  flashcard({ slug: 'card-local-counters', front: 'Four nodes behind round robin each enforce 100 requests per minute in local memory. What limit does a user really get?', back: 'About **400 per minute**: each node sees a quarter of the requests. Use a **shared counter store** with an atomic increment, sharded by key so one key\'s count lives on one shard.', explanation: 'Read-then-write (`get`, compare, `set`) also races across nodes. The increment must be atomic.', skills: ['rate-limiting', 'scalability'] }),
  flashcard({ slug: 'card-fail-open-closed', front: 'The limiter\'s store is down. When should it fail open, and when fail closed?', back: '**Fail open** (allow) for ordinary reads, so a limiter outage does not become a product outage. **Fail closed** (deny) where abuse is costly: SMS codes, password guesses, payouts. Either way, mark the decision degraded and alert.', explanation: 'Add a short timeout on the store call so a slow store cannot become a slow API.', skills: ['rate-limiting', 'reliability'] }),
  flashcard({ slug: 'card-push-pull', front: 'What do fan-out on write and fan-out on read each cost?', back: '**Push** (on write): one timeline insert per follower when someone posts; reads are a single lookup. **Pull** (on read): posts stored per author, so reads fetch every followee\'s recent posts and merge them; writes are cheap.', explanation: 'The follower-count tail decides: one celebrity post with push means millions of inserts at once.', skills: ['system-design'] }),
  flashcard({ slug: 'card-fanout-math', front: '10 million posts a day, 200 followers on average. How many timeline inserts per second does push need?', back: '10M x 200 = 2 billion per day, about **23,000 per second** on average. Fine across workers, but one 30-million-follower post is 30 million inserts at once.', explanation: 'That asymmetry is why real feeds use the hybrid: push for most authors, pull for celebrities.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-cursor-vs-offset', front: 'Why does offset pagination break on a feed, and what does a cursor store?', back: 'New posts at the top shift every offset, so page 2 repeats posts. A cursor stores the `(ts, id)` of the last item seen; the next page is everything strictly older.', explanation: 'The id tie-breaker makes the order total, so posts with equal timestamps are never skipped or repeated.', skills: ['pagination'] }),
  flashcard({ slug: 'card-sequence-numbers', front: 'Why does a chat server order messages by a per-conversation sequence number instead of the sender\'s timestamp?', back: 'Phone clocks are skewed and messages take different network paths. The server assigns a monotonic sequence number on accept, and clients deliver strictly by it, buffering early arrivals.', explanation: 'Order is needed only within a conversation; one global sequencer would become a bottleneck.', skills: ['consistency'] }),
  flashcard({ slug: 'card-gateways', front: '50 million concurrent users, 50,000 WebSockets per gateway, 20% headroom. How many gateways?', back: 'Each gateway is filled to 40,000 connections, so 50,000,000 / 40,000 = **1,250 gateways**.', explanation: 'For chat, connections rather than messages are often the first scaling limit.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-receipts', front: 'A message is marked "read", then a delayed "delivered" event arrives. What should the status be?', back: 'Still **read**. Receipts move only forward (`sent < delivered < read`); a reducer ignores any event that is not newer than the current status.', explanation: 'Networks reorder events, so state machines must not move backwards on late arrivals.', skills: ['reducers'] }),
  flashcard({ slug: 'card-offline-inbox', front: 'Why must a user\'s offline inbox be bounded, and what happens to dropped messages?', back: 'A user away for a month in busy groups cannot have an unlimited queue. Dropping the oldest is acceptable because the client can fetch history by **sequence range** after reconnecting.', explanation: 'Clients also dedupe by message id, because redelivery after a lost ack is normal.', skills: ['system-design'] }),
  flashcard({ slug: 'card-chunked-upload', front: 'Why do large-file upload APIs split files into chunks?', back: 'A failure at 1.9 GB of a 2 GB single request means starting over. With chunks, the server records which ones arrived, and the client resends only the missing ones; chunks can also go in parallel.', explanation: 'Every chunk except the last has exactly the chunk size, which lets the server validate lengths.', skills: ['system-design'] }),
  flashcard({ slug: 'card-trust-hash', front: 'A client says "my file has SHA-256 X" and the server already stores blob X. Should it skip the upload and link the blob?', back: '**No.** Compute the hash from the bytes actually received. Otherwise anyone who learns a hash could claim a file they do not have and gain access to it.', explanation: 'Content-addressed dedupe is safe only when the server derives the address itself.', skills: ['system-design'] }),
  flashcard({ slug: 'card-refcount', front: 'Two files point to the same blob and one is deleted. What happens to the blob?', back: 'Its **reference count** drops from 2 to 1 and the blob stays. Only when the count reaches 0 is the blob freed. The count must change in the same transaction as the file row.', explanation: 'A count updated separately from the rows it counts drifts forever after one crash.', skills: ['sql-transactions'] }),
  flashcard({ slug: 'card-topk-precompute', front: 'Why does a production autocomplete trie store a top-k list at every node?', back: 'A query then walks `prefix.length` nodes and returns a stored list, independent of how many words sit below. Collecting the whole subtree of "s" on every keystroke would be far too slow.', explanation: 'Insertion re-ranks the word at each node on its path and trims the list to k.', skills: ['system-design'] }),
  flashcard({ slug: 'card-keystroke-qps', front: '10 million daily users x 10 searches x about 6 keystroke requests. What is the average request rate?', back: '600 million per day / 86,400 is about **6,900 requests per second**, about 14,000 at a 2x peak. Client debouncing can cut that by half or more.', explanation: 'Autocomplete multiplies search traffic by the keystrokes per search.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-prefix-invalidation', front: 'The word "cart" changes rank. Which cached prefixes must be invalidated?', back: 'Exactly the cached keys that are **prefixes of the word**: "c", "ca", "car", "cart". A list for prefix p can change only when a word starting with p changes rank.', explanation: 'Flushing the whole cache would throw away the hottest entries for no reason.', skills: ['caching'] }),
  flashcard({ slug: 'card-integer-cents', front: 'Why do payment systems store integer cents rather than floating-point dollars?', back: 'Floats cannot represent most decimal fractions exactly (`0.1 + 0.2 !== 0.3`), so sums drift. Integer cents add exactly. Parse "12.99" as a string into 1299, never with `parseFloat(...) * 100`.', explanation: '`0.29 * 100` is 28.999999999999996 in floating point.', skills: ['data-integrity'] }),
  flashcard({ slug: 'card-double-entry', front: 'In a double-entry ledger, what is always true, and how is a mistake fixed?', back: 'Every transaction\'s entries **sum to zero**, so the whole ledger sums to zero. Entries are append-only: a mistake is fixed by posting a **reversing** transaction, never by an UPDATE or DELETE.', explanation: 'A balance is the sum of an account\'s entries, not a mutable column, so it can always be audited.', skills: ['data-integrity', 'sql-transactions'] }),
  flashcard({ slug: 'card-idempotency-key', front: 'Where must a payment\'s idempotency key be stored, and what if the same key arrives with a different amount?', back: 'In the **same transaction** as the ledger entries, with a fingerprint of the request and the response. Same key and same request: replay the stored response. Same key, different request: **reject** it.', explanation: 'Storing the key separately leaves a window where a retry slips through and charges twice.', skills: ['idempotency'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **structure**: which check must come first, which line belongs inside a loop, and where the function returns. In these case studies order carries meaning: a 404 check must come before an expiry check, a blob row must exist before a file row can reference it, and a request fingerprint must be compared before a stored response is replayed.

Some problems include **distractors**: plausible lines that do not belong, usually a mistake from one of the case studies. Leave them out.

### Worked example

Goal: \`resolveRedirect(record, now)\` returns 404 for a missing record, 410 for an expired one, otherwise a 301 or 302. Scrambled:

\`\`\`js
  return { status: record.permanent ? 301 : 302, location: record.url };
function resolveRedirect(record, now) {
  if (typeof record.expiresAt === 'number' && now >= record.expiresAt) return { status: 410 };
}
  if (!record) return { status: 404 };
\`\`\`

Reasoning: the signature first and the brace last. The expiry check reads \`record.expiresAt\`, which would throw on \`null\`, so the 404 check must come first. The redirect is the fall-through case after both checks.

### Common mistakes

- Ordering checks by how often they happen instead of by what each one needs to be safe.
- Picking a distractor because it is shorter. Ask which failure from the case studies it would cause.
- Forgetting that nothing after a \`return\` runs.
`, [
  parsonsEx({
    slug: 'parsons-encode-base62', title: 'Encode base 62', difficulty: 1,
    prompt: 'Arrange the lines into `encodeBase62(n)` using a 62-character `ALPHABET`. Zero is `"0"`; otherwise take the lowest digit with `%`, put it in front, and divide.',
    lines: ['function encodeBase62(n) {', "  if (n === 0) return '0';", "  let out = '';", '  while (n > 0) {', '    out = ALPHABET[n % 62] + out;', '    n = Math.floor(n / 62);', '  }', '  return out;', '}'],
    distractors: ['    out = out + ALPHABET[n % 62];'],
    hints: ['The loop would never run for 0.', 'The remainder is the lowest digit, so it goes in front.'],
    explanation: 'Zero is special-cased because the loop never runs for it. Each pass prepends the lowest base-62 digit and divides by 62, the same algorithm as printing a number in base 10. Appending (the distractor) produces the digits reversed.',
    skills: ['system-design'],
  }),
  parsonsEx({
    slug: 'parsons-resolve-redirect', title: 'Record to redirect', difficulty: 1,
    prompt: 'Arrange the lines into `resolveRedirect(record, now)`: `null` gives 404; a numeric `expiresAt` with `now >= expiresAt` gives 410; otherwise 301 for permanent links and 302 for the rest.',
    lines: ['function resolveRedirect(record, now) {', '  if (!record) return { status: 404 };', "  if (typeof record.expiresAt === 'number' && now >= record.expiresAt) return { status: 410 };", '  return { status: record.permanent ? 301 : 302, location: record.url };', '}'],
    distractors: ["  if (typeof record.expiresAt === 'number' && now > record.expiresAt) return { status: 410 };"],
    hints: ['Which check would throw if it ran on `null`?', 'Is a link still valid at exactly its expiry time?'],
    explanation: 'The 404 check guards the property reads below it. A link is expired **at** `expiresAt`, so the check uses `>=`. The distractor keeps redirecting for one extra millisecond.',
    skills: ['http-semantics'],
  }),
  parsonsEx({
    slug: 'parsons-token-bucket', title: 'One token-bucket decision',
    prompt: 'Arrange the lines into `allow(buckets, key, t, { capacity, ratePerSec })`: a new key starts full; refill lazily from elapsed milliseconds, capped at capacity; spend a token if at least one is available; store the new state.',
    lines: ['function allow(buckets, key, t, { capacity, ratePerSec }) {', '  const b = buckets.get(key) ?? { tokens: capacity, last: t };', '  const tokens = Math.min(capacity, b.tokens + ((t - b.last) * ratePerSec) / 1000);', '  const allowed = tokens >= 1;', '  buckets.set(key, { tokens: allowed ? tokens - 1 : tokens, last: t });', '  return allowed;', '}'],
    distractors: ['  const tokens = b.tokens + ((t - b.last) * ratePerSec) / 1000;'],
    hints: ['Each line uses a value computed on the line before.', 'What happens to a key that was idle for a day without a cap?'],
    explanation: 'The bucket is loaded (or created full), refilled from elapsed time, and capped. The decision spends one token only when allowed, and the refill time moves to `t` either way. The uncapped distractor gives an idle key an enormous burst.',
    skills: ['rate-limiting'],
  }),
  parsonsEx({
    slug: 'parsons-sliding-log', title: 'An exact sliding log',
    prompt: 'Arrange the lines into `allow(logs, key, t, { limit, windowMs })`: keep only timestamps newer than `t - windowMs`, allow if fewer than `limit` remain, and log the timestamp **only** for allowed requests.',
    lines: ['function allow(logs, key, t, { limit, windowMs }) {', '  const log = (logs.get(key) ?? []).filter((ts) => ts > t - windowMs);', '  const allowed = log.length < limit;', '  logs.set(key, allowed ? [...log, t] : log);', '  return allowed;', '}'],
    distractors: ['  logs.set(key, [...log, t]);'],
    hints: ['Prune before you count.', 'Should a rejected request take up a slot in the window?'],
    explanation: 'Pruning first makes the count exact for the window. Logging only allowed requests matters: the distractor logs rejections too, so a client that keeps retrying stays blocked forever and wastes memory.',
    skills: ['rate-limiting'],
  }),
  parsonsEx({
    slug: 'parsons-fixed-window-store', title: 'Fixed window on a shared store', difficulty: 1,
    prompt: 'Arrange the lines into `allowFixedWindow(store, key, { limit, windowMs, now })`. The window index is part of the counter key, and `store.incr(key, ttlMs)` is an atomic increment that sets a TTL on first use.',
    lines: ['function allowFixedWindow(store, key, { limit, windowMs, now }) {', "  const windowKey = key + ':' + Math.floor(now / windowMs);", '  const count = store.incr(windowKey, windowMs);', '  return { allowed: count <= limit, count };', '}'],
    distractors: ['  const count = (store.get(windowKey) ?? 0) + 1;'],
    hints: ['Two nodes can handle the same key at the same moment.'],
    explanation: 'Each window gets a fresh key that simply expires, so no cleanup job is needed. The atomic `incr` keeps two nodes from both reading 99 and both writing 100. The distractor is read-then-write, which races across nodes.',
    skills: ['rate-limiting'],
  }),
  parsonsEx({
    slug: 'parsons-failure-policy', title: 'Fail open or closed', difficulty: 1,
    prompt: 'Arrange the lines into `withFailurePolicy(check, policy)`. It returns a function: when `check(key)` succeeds, return `{ allowed: result, degraded: false }`; when it throws, allow only if the policy is `"open"`, and mark the decision degraded.',
    lines: ['function withFailurePolicy(check, policy) {', '  return (key) => {', '    try {', '      return { allowed: check(key), degraded: false };', '    } catch {', "      return { allowed: policy === 'open', degraded: true };", '    }', '  };', '}'],
    hints: ['The normal path goes inside `try`.'],
    explanation: 'The happy path returns the store\'s answer. If the store is unreachable, the policy decides, and `degraded: true` lets the caller count and alert on these decisions.',
    skills: ['rate-limiting', 'reliability'],
  }),
  parsonsEx({
    slug: 'parsons-page-after', title: 'A keyset page over a feed',
    prompt: 'Arrange the lines into `pageAfter(items, cursor, limit)`. Items are sorted newest first (ts descending, then id descending). Keep items strictly after the cursor, take one page, and return the last item as the next cursor only if more items remain.',
    lines: ['function pageAfter(items, cursor, limit) {', '  const older = cursor', '    ? items.filter((p) => p.ts < cursor.ts || (p.ts === cursor.ts && p.id < cursor.id))', '    : items;', '  const page = older.slice(0, limit);', '  const last = page[page.length - 1];', '  return { items: page, next: older.length > limit ? { ts: last.ts, id: last.id } : null };', '}'],
    distractors: ['    ? items.filter((p) => p.ts < cursor.ts)'],
    hints: ['The ternary spans three lines.', 'What happens to a post that has the same timestamp as the cursor?'],
    explanation: 'The cursor filter keeps posts that are older, or equally old with a smaller id, which is the tie-breaker that makes the order total. The distractor skips posts sharing the cursor\'s timestamp.',
    skills: ['pagination'],
  }),
  parsonsEx({
    slug: 'parsons-split-followees', title: 'Push or pull per author', difficulty: 1,
    prompt: 'Arrange the lines into `splitFollowees(followees, followerCounts, threshold)`: authors with at least `threshold` followers are pulled at read time; everyone else is pushed. Missing counts mean 0. Keep the input order.',
    lines: ['function splitFollowees(followees, followerCounts, threshold) {', '  const push = [], pull = [];', '  for (const a of followees) {', '    if ((followerCounts[a] ?? 0) >= threshold) pull.push(a);', '    else push.push(a);', '  }', '  return { push, pull };', '}'],
    hints: ['Celebrities are the ones at or above the threshold.'],
    explanation: 'This is the core decision of the hybrid feed: celebrity posts are merged in at read time instead of fanned out to millions of timelines. Missing counts default to 0, so unknown authors are pushed.',
    skills: ['system-design'],
  }),
  parsonsEx({
    slug: 'parsons-missing-ranges', title: 'Which messages to re-request',
    prompt: 'Arrange the lines into `missingRanges(receivedSeqs, upTo)`: return the missing sequence numbers in `1..upTo` as inclusive `[from, to]` ranges, extending the last range when numbers are consecutive.',
    lines: ['function missingRanges(receivedSeqs, upTo) {', '  const have = new Set(receivedSeqs), ranges = [];', '  for (let s = 1; s <= upTo; s++) {', '    if (have.has(s)) continue;', '    const last = ranges[ranges.length - 1];', '    if (last && last[1] === s - 1) last[1] = s;', '    else ranges.push([s, s]);', '  }', '  return ranges;', '}'],
    hints: ['Skip numbers you already have before looking at the ranges.'],
    explanation: 'A set makes membership checks constant time. Each missing number either extends the previous range (when it is consecutive) or starts a new one. After reconnecting, the client re-requests exactly these ranges.',
    skills: ['consistency'],
  }),
  parsonsEx({
    slug: 'parsons-offline-inbox', title: 'A bounded offline inbox',
    prompt: 'Arrange the lines into `enqueue(boxes, user, msg, maxPerUser)`: append the message; if the inbox now exceeds `maxPerUser`, drop the **oldest** and return 1; otherwise return 0.',
    lines: ['function enqueue(boxes, user, msg, maxPerUser) {', '  if (!boxes.has(user)) boxes.set(user, []);', '  const box = boxes.get(user);', '  box.push(msg);', '  if (box.length > maxPerUser) {', '    box.shift();', '    return 1;', '  }', '  return 0;', '}'],
    distractors: ['    box.pop();'],
    hints: ['Make sure the inbox exists before reading it.', 'Where is the oldest message in the array?'],
    explanation: 'The inbox is created on first use, the message is appended, and the bound is enforced by removing the oldest message at the front. `pop` would drop the message that just arrived.',
    skills: ['system-design'],
  }),
  parsonsEx({
    slug: 'parsons-plan-chunks', title: 'Plan chunk boundaries', difficulty: 1,
    prompt: 'Arrange the lines into `planChunks(size, chunkSize)` returning `[{ index, start, end }]` with `end` exclusive. The last chunk may be shorter and must not run past the file.',
    lines: ['function planChunks(size, chunkSize) {', '  const chunks = [];', '  for (let start = 0, index = 0; start < size; start += chunkSize, index++) {', '    chunks.push({ index, start, end: Math.min(size, start + chunkSize) });', '  }', '  return chunks;', '}'],
    distractors: ['    chunks.push({ index, start, end: start + chunkSize });'],
    hints: ['Where should the last chunk of a 20-byte file with 8-byte chunks end?'],
    explanation: 'The loop steps through the file in chunk-size strides, and `Math.min` clamps the last end to the file size: `planChunks(20, 8)` ends at 8, 16 and 20. The distractor would claim bytes 20 to 24 exist.',
    skills: ['system-design'],
  }),
  parsonsEx({
    slug: 'parsons-register-file', title: 'Register a file with dedupe',
    prompt: 'Arrange the lines into `registerFile(db, f)`. In one transaction, upsert the blob (insert with 1 reference, or add a reference), then insert the file row that references it by hash. Roll back and rethrow on any error.',
    lines: ['function registerFile(db, f) {', "  db.exec('BEGIN');", '  try {', "    db.prepare('INSERT INTO blobs(hash, size, ref_count) VALUES (?, ?, 1) ON CONFLICT(hash) DO UPDATE SET ref_count = ref_count + 1').run(f.hash, f.size);", "    db.prepare('INSERT INTO files(id, owner, name, hash, created_at) VALUES (?, ?, ?, ?, ?)').run(f.id, f.owner, f.name, f.hash, f.createdAt);", "    db.exec('COMMIT');", '  } catch (err) {', "    db.exec('ROLLBACK');", '    throw err;', '  }', '}'],
    hints: ['`files.hash` is a foreign key to `blobs.hash`.'],
    explanation: 'The blob row must exist before a file row can reference it, so the upsert comes first. If the file insert fails (say, a duplicate name for that owner), the rollback undoes the reference bump too, so counts never drift.',
    skills: ['sql-transactions'],
  }),
  parsonsEx({
    slug: 'parsons-invalidate-word', title: 'Precise prefix invalidation', difficulty: 1,
    prompt: 'Arrange the lines into `invalidateWord(cache, word)`: delete every cached prefix that the changed word starts with. Copy the keys before deleting.',
    lines: ['function invalidateWord(cache, word) {', '  for (const prefix of [...cache.keys()]) {', '    if (word.startsWith(prefix)) cache.delete(prefix);', '  }', '}'],
    distractors: ['    if (prefix.startsWith(word)) cache.delete(prefix);'],
    hints: ['For the word "cart", should the cached list for "ca" be removed?'],
    explanation: 'A cached list for prefix p can change only when a word starting with p changes rank, so the test is `word.startsWith(prefix)`. The distractor tests the opposite direction and would leave "c", "ca" and "car" stale.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-idempotent-payment', title: 'The idempotency step',
    prompt: 'Arrange the lines into `handlePayment(store, key, requestHash, charge)`. (Here `store` is an in-memory stand-in; in the course it is a table written in the same transaction as the ledger.) A known key with a **different** request is rejected; a known key with the same request replays the stored response; a new key charges and records the result.',
    lines: ['function handlePayment(store, key, requestHash, charge) {', '  const prior = store.get(key);', "  if (prior && prior.requestHash !== requestHash) throw new Error('idempotency key reused');", '  if (prior) return { ...prior.response, replayed: true };', '  const response = charge();', '  store.set(key, { requestHash, response });', '  return response;', '}'],
    hints: ['If the replay check came first, what would a reused key with a new amount return?'],
    explanation: 'The mismatch check must run before the replay, or a client bug that reuses a key for a different payment silently gets the old payment\'s response. A new key charges once and records the response with its fingerprint.',
    skills: ['idempotency'],
  }),
  parsonsEx({
    slug: 'parsons-to-cents', title: 'Parse money as cents',
    prompt: 'Arrange the lines into `toCents(text)`: accept only digits with an optional dot and 1 or 2 fractional digits, return `null` otherwise, and build integer cents from the two parts with string parsing.',
    lines: ['function toCents(text) {', "  const m = /^(\\d+)(?:\\.(\\d{1,2}))?$/.exec(text);", '  if (!m) return null;', "  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));", '}'],
    distractors: ['  return Math.round(parseFloat(text) * 100);'],
    hints: ['Validate the format before converting.', '"12.5" means 50 cents, not 5.'],
    explanation: 'The regex rejects signs, separators and a third decimal. Whole units times 100 plus the fraction padded to two digits gives exact cents: "12.5" becomes 1250. The distractor goes through a float and would also accept "12abc".',
    skills: ['data-integrity'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the single decision each blank represents. In the case studies those decisions are the details a design review checks: \`>=\` at an expiry boundary, a tie-breaker in a cursor, \`+ 1\` in an upsert, or \`SUM\` versus a stored balance.

Type exactly what belongs in each blank. Extra spaces do not matter, and a trailing semicolon is ignored. Code blanks are case-sensitive (SQL keywords too, as written in the course); the vocabulary blanks at the end are not.

### Worked example

\`\`\`js
// estimate = previous window weighted by its overlap, plus the current window
const estimate = prev * (windowMs - elapsedMs) / ___ + curr;
\`\`\`

The previous window counts only for the part of it that still overlaps the sliding window. That overlap is \`windowMs - elapsedMs\` out of a full \`windowMs\`, so the fraction is \`(windowMs - elapsedMs) / windowMs\`. With \`prev = 80\`, \`curr = 30\`, a 60-second window and 15 seconds elapsed: 80 x 45/60 + 30 = 90. The blank is \`windowMs\`.

### Common mistakes

- Typing a whole line when the blank is one token.
- Choosing the operator you usually write instead of the one the comment requires.
- Skipping the boundary check. Test each blank mentally with the exact boundary value, such as \`now === expiresAt\`.
`, [
  fillEx({
    slug: 'fill-base62', title: 'One base-62 digit', difficulty: 1,
    prompt: 'Complete the loop body of `encodeBase62`: take the lowest digit, then drop it from `n`.',
    template: 'out = ALPHABET[n ___ 62] + out;\nn = Math.___(n / 62);',
    blanks: [['%'], ['floor']],
    hints: ['The remainder is the lowest digit. Integer division rounds down.'],
    explanation: '`n % 62` is the lowest base-62 digit, and `Math.floor(n / 62)` removes it. For 125: digit 1 (`125 % 62`), then n = 2, then digit 2, giving "21".',
    skills: ['system-design'],
  }),
  fillEx({
    slug: 'fill-shortener-estimate', title: 'Shortener QPS', difficulty: 1,
    prompt: 'Complete the write rate (from new links per 30-day month) and the read rate (from the read ratio).',
    template: 'const writeQps = Math.ceil(newPerMonth / ___);\nconst readQps = writeQps * ___;',
    blanks: [['2592000', '2_592_000', '30 * 86400', '30 * 24 * 3600', '30 * 24 * 60 * 60'], ['readRatio']],
    hints: ['A 30-day month has 30 x 86,400 seconds.'],
    explanation: 'A 30-day month is 2,592,000 seconds, so 100 million links a month is about 39 writes per second, rounded up. With 100 reads per write, reads are about 3,900 per second.',
    skills: ['capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-expired-link', title: 'Expired links',
    prompt: 'A link is gone **at** its expiry time. Complete the comparison and the status code for "Gone".',
    template: "if (typeof record.expiresAt === 'number' && now ___ record.expiresAt) return { status: ___ };",
    blanks: [['>='], ['410']],
    hints: ['"At" includes the boundary.', 'It is not 404: the link existed.'],
    explanation: '`>=` makes the link expire exactly at `expiresAt`. 410 Gone tells clients the link existed but is no longer available, unlike 404 for a code that never existed.',
    skills: ['http-semantics'],
  }),
  fillEx({
    slug: 'fill-refill', title: 'Lazy token refill',
    prompt: 'Complete the refill: elapsed milliseconds times a per-second rate, capped at capacity.',
    template: 'const tokens = Math.___(capacity, b.tokens + ((t - b.last) * ratePerSec) / ___);',
    blanks: [['min'], ['1000', '1e3', '1_000']],
    hints: ['The cap is an upper limit.', 'Convert milliseconds to seconds.'],
    explanation: '`Math.min` keeps a long-idle key from collecting more than `capacity` tokens. Dividing by 1000 converts elapsed milliseconds into seconds for the per-second rate.',
    skills: ['rate-limiting'],
  }),
  fillEx({
    slug: 'fill-sliding-estimate', title: 'Sliding window counter',
    prompt: 'Complete the weighted estimate and the allow rule: allow only if one more request keeps the estimate within the limit.',
    template: 'const estimate = (prev * (windowMs - elapsedMs)) / ___ + curr;\nconst allowed = estimate + 1 ___ limit;',
    blanks: [['windowMs'], ['<=']],
    hints: ['The previous window counts by the fraction that still overlaps.', 'Reaching the limit exactly is allowed.'],
    explanation: 'The previous window is weighted by `(windowMs - elapsedMs) / windowMs`, the share of it still inside the sliding window. A request is allowed when `estimate + 1 <= limit`, so the limit itself is reachable but not exceeded.',
    skills: ['rate-limiting'],
  }),
  fillEx({
    slug: 'fill-window-key', title: 'A window counter key',
    prompt: 'Complete the counter key (one per fixed window) and the atomic store call.',
    template: "const windowKey = key + ':' + Math.___(now / windowMs);\nconst count = store.___(windowKey, windowMs);",
    blanks: [['floor'], ['incr']],
    hints: ['Every timestamp in one window must give the same index.', 'The store offers an atomic increment.'],
    explanation: '`Math.floor(now / windowMs)` gives every moment in a window the same index, so each window gets its own counter that simply expires. `incr` increments atomically, so concurrent nodes cannot lose updates.',
    skills: ['rate-limiting'],
  }),
  fillEx({
    slug: 'fill-fail-policy', title: 'Degraded decisions',
    prompt: 'When the counter store throws, the decision depends on the configured policy. Complete it.',
    template: "catch {\n  return { allowed: policy === '___', degraded: ___ };\n}",
    blanks: [['open'], ['true']],
    hints: ['Which policy allows requests when the store is down?'],
    explanation: 'Fail open allows the request; fail closed denies it. Either way `degraded: true` marks the decision so it can be counted and alerted on.',
    skills: ['rate-limiting', 'reliability'],
  }),
  fillEx({
    slug: 'fill-fanout-cost', title: 'Fan-out write cost', difficulty: 1,
    prompt: 'Complete the daily timeline inserts for fan-out on write and the average per second.',
    template: 'const insertsPerDay = postsPerDay * ___;\nconst insertsPerSecond = Math.round(insertsPerDay / ___);',
    blanks: [['avgFollowers'], ['86400', '86_400', '24 * 60 * 60', '24 * 3600']],
    hints: ['Each post is copied into every follower\'s timeline.'],
    explanation: 'Push writes one timeline entry per follower per post. 10 million posts with 200 followers each is 2 billion inserts a day, about 23,148 per second.',
    skills: ['capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-cursor-filter', title: 'Strictly after the cursor',
    prompt: 'Items are sorted ts descending, then id descending. Complete the filter that keeps items strictly after the cursor.',
    template: 'items.filter((p) => p.ts < cursor.ts || (p.ts ___ cursor.ts && p.id ___ cursor.id))',
    blanks: [['===', '=='], ['<']],
    hints: ['For equal timestamps, the id breaks the tie in the same descending direction.'],
    explanation: 'Older timestamps come after the cursor, and so do posts with the **same** timestamp and a smaller id. That tie-breaker makes the order total, so equal timestamps are never skipped or repeated.',
    skills: ['pagination'],
  }),
  fillEx({
    slug: 'fill-reorder-buffer', title: 'Release in sequence',
    prompt: 'Complete the reorder buffer: ignore duplicates, then release every consecutive message starting at `expected`.',
    template: 'if (msg.seq ___ expected || waiting.has(msg.seq)) return [];\nwaiting.set(msg.seq, msg);\nconst ready = [];\n___ (waiting.has(expected)) {\n  ready.push(waiting.get(expected));\n  waiting.delete(expected++);\n}',
    blanks: [['<'], ['while']],
    hints: ['A sequence number below the expected one was already delivered.', 'One arrival can release several buffered messages.'],
    explanation: 'Anything below `expected` is a redelivery and is ignored. A `while` loop releases the whole consecutive run: when message 2 arrives with 3 and 4 buffered, all three come out together.',
    skills: ['consistency'],
  }),
  fillEx({
    slug: 'fill-receipt-rank', title: 'Receipts never move backwards',
    prompt: 'Statuses rank `sent: 0`, `delivered: 1`, `read: 2`. Ignore any event that is not newer than the current status.',
    template: 'if (RANK[event.status] ___ RANK[state.status]) return state;\nreturn { ...state, status: event.status };',
    blanks: [['<=']],
    hints: ['An event with the same status is not newer either.'],
    explanation: '`<=` ignores both older and repeated statuses, so a late "delivered" after "read" changes nothing. Only a strictly higher rank produces a new state.',
    skills: ['reducers'],
  }),
  fillEx({
    slug: 'fill-quiet-hours', title: 'Quiet hours past midnight',
    prompt: 'Quiet hours `[start, end]` cover `start <= hour < end`, or wrap past midnight when `start > end` (`[22, 7]` covers 22-23 and 0-6). Complete the wrapped case.',
    template: 'const quiet = q[0] <= q[1] ? h >= q[0] && h < q[1] : h >= q[0] ___ h < q[1];',
    blanks: [['||']],
    hints: ['At 23:00 and at 03:00, which half of the condition is true?'],
    explanation: 'A wrapped range is the union of "late evening" (`h >= start`) and "early morning" (`h < end`), so the halves join with `||`. With `&&`, no hour could satisfy both.',
    skills: ['date-math'],
  }),
  fillEx({
    slug: 'fill-storage-dedupe', title: 'Storage after dedupe and replicas',
    prompt: 'Complete the bytes stored per day: dedupe removes a fraction `dedupeRatio`, and every stored byte is kept `replication` times.',
    template: 'const perDay = uploadsPerDay * avgBytes * (1 - ___) * ___;',
    blanks: [['dedupeRatio'], ['replication']],
    hints: ['Dedupe removes a fraction; replication multiplies what is left.'],
    explanation: '1 million uploads of 5 MB is 5 TB logical per day. With 20% dedupe and 3 replicas: 5 x 0.8 x 3 = 12 TB of raw disk per day.',
    skills: ['capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-blob-upsert', title: 'Reference counts in SQL',
    prompt: 'Registering a file adds a reference to its blob; deleting a file removes one. Complete both statements.',
    template: "INSERT INTO blobs(hash, size, ref_count) VALUES (?, ?, 1)\n  ON CONFLICT(hash) DO UPDATE SET ref_count = ref_count ___ 1;\nUPDATE blobs SET ref_count = ref_count ___ 1 WHERE hash = ?;",
    blanks: [['+'], ['-']],
    hints: ['A second file with the same content is a new reference.'],
    explanation: 'The upsert inserts a new blob with one reference or adds a reference to an existing one. Deleting a file decrements the count, and the blob is freed only when it reaches 0.',
    skills: ['sql-transactions'],
  }),
  fillEx({
    slug: 'fill-topk-order', title: 'A stable top-k order',
    prompt: 'Sort words by count descending, then by word ascending, so equal counts never flicker between keystrokes.',
    template: 'words.sort((a, b) => counts.get(___) - counts.get(___) || (a < b ? -1 : 1));',
    blanks: [['b'], ['a']],
    hints: ['Descending order puts the larger count first.'],
    explanation: '`counts.get(b) - counts.get(a)` sorts by count descending. When counts are equal the difference is 0, and the `||` falls through to the alphabetical tie-break, giving a stable order.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-balance-sql', title: 'A balance is a sum',
    prompt: 'Complete the balance query: the sum of the account\'s entries, or 0 when it has none.',
    template: 'SELECT ___(___(amount), 0) AS b FROM entries WHERE account_id = ?',
    blanks: [['COALESCE'], ['SUM']],
    hints: ['`SUM` over no rows is NULL.'],
    explanation: 'In double-entry bookkeeping a balance is derived from the entries, not stored. `SUM` adds them, and `COALESCE(..., 0)` turns the NULL from an account without entries into 0.',
    skills: ['sql-aggregation'],
  }),
  fillEx({
    slug: 'fill-vocab-shortener-limiter', title: 'Shortener and limiter vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word or number.',
    template: 'To count every click, a shortener answers with status ___ rather than 301. A limiter that allows requests while its store is down fails ___. A token bucket allows short ___ up to its capacity.',
    blanks: [['302'], ['open'], ['bursts', 'burst']],
    hints: ['These terms come from the first two case studies.'],
    explanation: 'Browsers cache a 301, so only a 302 sends every click through the service. Failing open keeps the API up during a limiter outage. A token bucket smooths the average rate while permitting bursts.',
    skills: ['rate-limiting'],
  }),
  fillEx({
    slug: 'fill-vocab-feed-chat', title: 'Feed and chat vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Copying each new post into every follower\'s timeline is fan-out on ___. A feed that pushes for most authors and pulls for celebrities is a ___ design. A chat server orders messages within a conversation by a per-conversation ___ number.',
    blanks: [['write'], ['hybrid'], ['sequence']],
    hints: ['These terms come from the news feed and chat case studies.'],
    explanation: 'Fan-out on write pays at post time; the hybrid avoids celebrity write storms; sequence numbers give each conversation a reliable order regardless of client clocks.',
    skills: ['system-design'],
  }),
  fillEx({
    slug: 'fill-vocab-storage-search', title: 'Storage and autocomplete vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Storing bytes under the hash of their content is content-___ storage. A blob is freed when its reference ___ reaches zero. An autocomplete service stores suggestions in a ___, a tree keyed by characters.',
    blanks: [['addressed'], ['count'], ['trie']],
    hints: ['These terms come from the file storage and autocomplete case studies.'],
    explanation: 'Content addressing makes identical uploads share one blob, reference counts say when it is safe to delete, and a trie with precomputed top-k lists answers prefix queries quickly.',
    skills: ['system-design'],
  }),
  fillEx({
    slug: 'fill-vocab-payments', title: 'Payments vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word or hyphenated word.',
    template: 'In ___ bookkeeping, every transaction\'s entries sum to zero. A client retrying a timed-out payment sends the same idempotency ___. Matching your ledger against the bank\'s settlement file is called ___.',
    blanks: [['double-entry', 'double entry'], ['key'], ['reconciliation']],
    hints: ['These terms come from the payments case study.'],
    explanation: 'Double-entry bookkeeping keeps money conserved, idempotency keys make retries safe, and reconciliation catches disagreements between your records and the bank\'s.',
    skills: ['idempotency', 'data-integrity'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet is a piece of one of the seven case studies with a defect, plus a symptom written the way a bug report, an incident note or a design review would describe it: the input, what happened, and what should have happened. Read the code, trace the example through it, and click the line that **causes** the failure. Some snippets have two faulty lines; the prompt says so.

Case-study bugs tend to hide in the same places: a missing tie-breaker, an inverted comparison, a value trusted from the client, or two correct lines in the wrong order. Each one turns into a real incident at scale, which is why the course makes you build the pieces yourself.

### Worked example

\`\`\`js
function gatewayServers({ concurrentUsers, perServer, headroom }) {
  const capacity = Math.floor(perServer * headroom);
  return Math.ceil(concurrentUsers / capacity);
}
\`\`\`

Review note: "50 million users, 50,000 sockets per server, 20% headroom: the estimate says 5,000 gateways; the design doc says 1,250." Trace it: line 2 computes 50,000 x 0.2 = 10,000 connections per server, so line 3 gives 5,000. Headroom is the part kept **free**, so each server should be filled to \`perServer * (1 - headroom)\` = 40,000, which gives 1,250. The bug is line 2.

### Common mistakes

- Clicking where the wrong value **shows up** instead of where it is **created**.
- Trusting the familiar shape of the code. Read each operator and each argument, especially at boundaries and in comparators.
- In two-line bugs, picking only one of the lines that must change.
`, [
  spotEx({
    slug: 'spot-base62-append', title: 'Codes come out reversed', difficulty: 1,
    prompt: '`encodeBase62(125)` should return `"21"` (125 = 2 x 62 + 1), but it returns `"12"`. Click the buggy line.',
    code: code`
      const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
      function encodeBase62(n) {
        if (n === 0) return '0';
        let out = '';
        while (n > 0) {
          out = out + ALPHABET[n % 62];
          n = Math.floor(n / 62);
        }
        return out;
      }`,
    bugLines: [6],
    hints: ['Which digit does `n % 62` produce first: the highest or the lowest?'],
    explanation: 'The remainder is the **lowest** digit, so it must be prepended: `out = ALPHABET[n % 62] + out`. Line 6 appends it, so the digits come out in reverse order.',
    skills: ['debugging', 'system-design'],
  }),
  spotEx({
    slug: 'spot-same-url-dedupe', title: 'Duplicate codes for one URL',
    prompt: 'Shortening the same URL twice should return the same code (`created: false`). Instead the second call stores a second code under a salted hash, after 2 attempts. Click the buggy line.',
    code: code`
      function shorten(store, url, hashFn, length) {
        for (let n = 0; n < 5; n++) {
          const code = hashFn(n === 0 ? url : url + '#' + n).slice(0, length);
          const existing = store.get(code);
          if (existing === code) return { code, attempts: n + 1, created: false };
          if (existing === undefined) {
            store.set(code, url);
            return { code, attempts: n + 1, created: true };
          }
        }
        throw new Error('too many collisions');
      }`,
    bugLines: [5],
    hints: ['What does the store map a code to?'],
    explanation: 'The store maps codes to URLs, so `existing` is a URL and never equals the code. Line 5 must compare with the URL: `existing === url`. As written, the same URL looks like a collision and gets a salted second code.',
    skills: ['debugging', 'system-design'],
  }),
  spotEx({
    slug: 'spot-block-overlap', title: 'Two links with the same id',
    prompt: 'With `blockSize: 100`, server A leases the first block and hands out ids 1 to 100. Server B leases the next block, and its first id is 100, so two links get id 100. Click the buggy line.',
    code: code`
      function createAllocator(blockSize) {
        let nextFrom = 1;
        return {
          lease() {
            const block = { from: nextFrom, to: nextFrom + blockSize };
            nextFrom += blockSize - 1;
            return block;
          },
        };
      }`,
    bugLines: [6],
    hints: ['The first block is `{ from: 1, to: 101 }` with `to` exclusive. Where should the next one start?'],
    explanation: 'The first block covers ids 1 to 100 (`to` is exclusive), so the next block must start at 101. Line 6 advances by `blockSize - 1`, making consecutive blocks overlap by one id. It should be `nextFrom += blockSize`.',
    skills: ['debugging', 'system-design'],
  }),
  spotEx({
    slug: 'spot-bucket-no-cap', title: 'A burst far above capacity',
    prompt: 'Capacity 10, 1 token per second. A key makes one request at t = 0, then sends 15 requests at t = 60,000 ms. Only 10 should be allowed; all 15 are. Click the buggy line.',
    code: code`
      function createTokenBucketLimiter({ capacity, ratePerSec, now }) {
        const buckets = new Map();
        return {
          allow(key) {
            const t = now();
            const b = buckets.get(key) ?? { tokens: capacity, last: t };
            const tokens = b.tokens + ((t - b.last) * ratePerSec) / 1000;
            const allowed = tokens >= 1;
            buckets.set(key, { tokens: allowed ? tokens - 1 : tokens, last: t });
            return allowed;
          },
        };
      }`,
    bugLines: [7],
    hints: ['How many tokens does the bucket hold after 60 idle seconds?'],
    explanation: 'Line 7 refills without a cap: 9 + 60 = 69 tokens, so all 15 requests pass. A bucket never holds more than its capacity: `Math.min(capacity, b.tokens + ...)` gives 10 tokens and exactly 10 allowed requests.',
    skills: ['debugging', 'rate-limiting'],
  }),
  spotEx({
    slug: 'spot-sliding-log-rejected', title: 'Blocked forever',
    prompt: 'Limit 3 per 1,000 ms. A client makes 3 allowed requests at t = 0, 1 and 2, then retries every 100 ms. At t = 1000 one request should be allowed again (only 2 accepted requests are still inside the window), but every retry is rejected indefinitely. Click the buggy line.',
    code: code`
      function createSlidingLogLimiter({ limit, windowMs, now }) {
        const logs = new Map();
        return {
          allow(key) {
            const t = now();
            const log = (logs.get(key) ?? []).filter((ts) => ts > t - windowMs);
            const allowed = log.length < limit;
            log.push(t);
            logs.set(key, log);
            return allowed;
          },
        };
      }`,
    bugLines: [8],
    hints: ['Which requests end up in the log?'],
    explanation: 'Line 8 logs every request, including rejected ones, so the retries keep the window full and the client never gets through. Only allowed requests should be logged: `if (allowed) log.push(t);`.',
    skills: ['debugging', 'rate-limiting'],
  }),
  spotEx({
    slug: 'spot-read-then-write', title: 'Over the limit under concurrency', difficulty: 2,
    prompt: 'With a limit of 100 per minute, a user hitting two API nodes at the same moment got 130 requests through in one minute. The trace shows both nodes reading 99 and both writing 100. The store offers an atomic `incr(key, ttlMs)`. **Two lines** are at fault. Click both.',
    code: code`
      function allowFixedWindow(store, key, { limit, windowMs, now }) {
        const windowKey = key + ':' + Math.floor(now / windowMs);
        const count = (store.get(windowKey) ?? 0) + 1;
        store.set(windowKey, count, windowMs);
        return { allowed: count <= limit, count };
      }`,
    bugLines: [3, 4],
    hints: ['Between a node\'s read and its write, what can another node do?'],
    explanation: 'Lines 3 and 4 are a read-then-write: two nodes can read the same value, and one increment is lost. Replace both with one atomic call, `const count = store.incr(windowKey, windowMs);`, so every request gets a distinct count.',
    skills: ['debugging', 'rate-limiting'],
  }),
  spotEx({
    slug: 'spot-fail-policy-inverted', title: 'SMS spam during an outage',
    prompt: 'During a counter-store outage, the SMS verification endpoint (configured `"closed"`) let every request through, while product search (configured `"open"`) rejected everything. Click the buggy line.',
    code: code`
      function withFailurePolicy(check, policy) {
        return (key) => {
          try {
            return { allowed: check(key), degraded: false };
          } catch {
            return { allowed: policy === 'closed', degraded: true };
          }
        };
      }`,
    bugLines: [6],
    hints: ['What should "fail closed" do to a request?'],
    explanation: 'Line 6 allows requests when the policy is "closed", the opposite of its meaning. Fail open allows and fail closed denies, so the line should be `allowed: policy === "open"`.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-merge-tiebreak', title: 'Order flips between refreshes',
    prompt: 'Two posts share `ts: 100`: `{ id: 5 }` in list `a` and `{ id: 3 }` in list `b`. The feed order is ts descending, then id descending, so id 5 must come first. `mergeTwo` puts id 3 first. Click the buggy line.',
    code: code`
      const newer = (x, y) => x.ts > y.ts;
      function mergeTwo(a, b) {
        const out = [];
        let i = 0, j = 0;
        while (i < a.length && j < b.length) out.push(newer(a[i], b[j]) ? a[i++] : b[j++]);
        return out.concat(a.slice(i), b.slice(j));
      }`,
    bugLines: [1],
    hints: ['What does `newer` return when the timestamps are equal?'],
    explanation: 'Line 1 has no tie-breaker: for equal timestamps `newer` is false, so whichever list is passed second wins. The comparator must fall back to the id: `x.ts !== y.ts ? x.ts > y.ts : x.id > y.id`. That gives the total order cursors depend on.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-cursor-tiebreak', title: 'A post skipped on page 2',
    prompt: 'Feed items (newest first): ids 9 (ts 300), 8 (ts 200), 7 (ts 200), 6 (ts 100). With limit 2, page 1 is ids 9 and 8, and the cursor is `{ ts: 200, id: 8 }`. Page 2 should be ids 7 and 6, but it is only id 6. Click the buggy line.',
    code: code`
      function pageAfter(items, cursor, limit) {
        const older = cursor ? items.filter((p) => p.ts < cursor.ts) : items;
        const page = older.slice(0, limit);
        const last = page[page.length - 1];
        return { items: page, next: older.length > limit ? { ts: last.ts, id: last.id } : null };
      }`,
    bugLines: [2],
    hints: ['Post 7 has the same timestamp as the cursor.'],
    explanation: 'Line 2 keeps only strictly older timestamps, so post 7 (same ts as the cursor) is skipped. Items after the cursor also include equal timestamps with a smaller id: `p.ts < cursor.ts || (p.ts === cursor.ts && p.id < cursor.id)`.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-reorder-if', title: 'A message stuck in the buffer',
    prompt: 'Message 3 arrives first and is buffered. When message 2 arrives, `receive` should release `[2, 3]`, but it returns only `[2]`, and message 3 stays stuck until message 4 arrives. Click the buggy line.',
    code: code`
      function createReorderBuffer(start = 1) {
        let expected = start;
        const waiting = new Map();
        return {
          receive(msg) {
            if (msg.seq < expected || waiting.has(msg.seq)) return [];
            waiting.set(msg.seq, msg);
            const ready = [];
            if (waiting.has(expected)) {
              ready.push(waiting.get(expected));
              waiting.delete(expected++);
            }
            return ready;
          },
        };
      }`,
    bugLines: [9],
    hints: ['How many messages can one arrival release?'],
    explanation: 'Line 9 uses `if`, so each arrival releases at most one message. After 2 is released, 3 is next in line and already buffered. A `while` loop releases the whole consecutive run.',
    skills: ['debugging', 'consistency'],
  }),
  spotEx({
    slug: 'spot-receipt-backwards', title: 'Read receipts revert',
    prompt: 'A message marked `"read"` receives a late `"delivered"` event and goes back to `"delivered"`. Meanwhile, a `"sent"` message ignores its `"delivered"` event. Click the buggy line.',
    code: code`
      const RANK = { sent: 0, delivered: 1, read: 2 };
      function applyReceipt(state, event) {
        if (event.messageId !== state.messageId) return state;
        if (RANK[event.status] >= RANK[state.status]) return state;
        return { ...state, status: event.status };
      }`,
    bugLines: [4],
    hints: ['Which events should be ignored: newer ones or older ones?'],
    explanation: 'Line 4 ignores events that are newer or equal and applies older ones, exactly backwards. Receipts must only move forward: ignore when `RANK[event.status] <= RANK[state.status]`.',
    skills: ['debugging', 'reducers'],
  }),
  spotEx({
    slug: 'spot-presence-order', title: 'Nobody is ever offline', difficulty: 2,
    prompt: 'With `awayMs: 60000` and `offlineMs: 300000`, a user silent for an hour shows as `"away"` instead of `"offline"`. **Two lines** are at fault. Click both.',
    code: code`
      function presenceStatus(lastSeen, now, { awayMs, offlineMs }) {
        if (lastSeen === null) return 'offline';
        const idle = now - lastSeen;
        if (idle >= awayMs) return 'away';
        if (idle >= offlineMs) return 'offline';
        return 'online';
      }`,
    bugLines: [4, 5],
    hints: ['Any idle time that passes the offline check also passes the away check.'],
    explanation: 'Lines 4 and 5 are in the wrong order. An hour of silence is at least `awayMs`, so line 4 returns "away" before the offline check can run. Check the larger threshold first: offline, then away.',
    skills: ['debugging', 'system-design'],
  }),
  spotEx({
    slug: 'spot-chunk-overrun', title: 'A chunk past the end of the file', difficulty: 1,
    prompt: '`planChunks(20, 8)` should end with `{ index: 2, start: 16, end: 20 }`. It returns `end: 24`, and the server rejects the last chunk as too short. Click the buggy line.',
    code: code`
      function planChunks(size, chunkSize) {
        const chunks = [];
        for (let start = 0, index = 0; start < size; start += chunkSize, index++) {
          chunks.push({ index, start, end: start + chunkSize });
        }
        return chunks;
      }`,
    bugLines: [4],
    hints: ['The last chunk may be shorter than `chunkSize`.'],
    explanation: 'Line 4 never clamps the end to the file size. With `end: Math.min(size, start + chunkSize)` the last chunk covers bytes 16 to 20, and the server can validate its real length.',
    skills: ['debugging', 'system-design'],
  }),
  spotEx({
    slug: 'spot-blob-release', title: 'A shared photo disappears',
    prompt: 'Ana and Ben uploaded the same photo, so its blob has 2 references. Ana deletes her copy, and Ben\'s download now fails because the blob was freed. Click the buggy line.',
    code: code`
      function createBlobStore() {
        const blobs = new Map();
        return {
          put(hash, size) {
            const b = blobs.get(hash);
            if (b) { b.refs++; return { deduped: true }; }
            blobs.set(hash, { size, refs: 1 });
            return { deduped: false };
          },
          release(hash) {
            const b = blobs.get(hash);
            if (!b) return false;
            b.refs--;
            if (b.refs > 1) return false;
            blobs.delete(hash);
            return true;
          },
        };
      }`,
    bugLines: [14],
    hints: ['After Ana\'s release, how many references remain, and what does line 14 do with that number?'],
    explanation: 'After the decrement one reference (Ben\'s) remains, but line 14 keeps the blob only while more than one remains. The blob may be freed only when no references are left: `if (b.refs > 0) return false;`.',
    skills: ['debugging', 'system-design'],
  }),
  spotEx({
    slug: 'spot-trusted-hash', title: 'Access to a file you never had', difficulty: 2,
    prompt: 'Security report: a user uploaded a 1-byte file while claiming the SHA-256 of a colleague\'s private contract. The upload was "deduped" and linked to the contract\'s blob, so they could download it. Click the buggy line.',
    code: code`
      function finalizeUpload(store, chunks, claimedHash) {
        const actual = contentHash(chunks);
        const hash = claimedHash;
        const { deduped } = store.put(hash, chunks.join('').length);
        return { hash, deduped };
      }`,
    bugLines: [3],
    hints: ['Line 2 computes something that is then never used.'],
    explanation: 'Line 3 trusts the hash the client claims. The server already computed `actual` from the received bytes on line 2, and the blob address must come from that: `const hash = actual;`. A mismatch with the claimed hash should be an error.',
    skills: ['debugging', 'system-design'],
  }),
  spotEx({
    slug: 'spot-normalize-order', title: '"New York" becomes "ew ork"', difficulty: 2,
    prompt: 'Popularity for "New York" is split across odd entries: `normalizeQuery("New York")` returns `"ew ork"`. It should return `"new york"`. **Two lines** are at fault. Click both.',
    code: code`
      function normalizeQuery(q) {
        return q
          .replace(/[^a-z0-9\\s]/g, '')
          .toLowerCase()
          .replace(/\\s+/g, ' ')
          .trim();
      }`,
    bugLines: [3, 4],
    hints: ['When the character filter runs, are the capital letters still capitals?'],
    explanation: 'Lines 3 and 4 are in the wrong order: the filter removes everything outside `a-z0-9`, including the capital N and Y, before lowercasing. Lowercase first, then filter, then collapse whitespace and trim.',
    skills: ['debugging', 'regex-basics'],
  }),
  spotEx({
    slug: 'spot-invalidate-direction', title: 'Stale suggestions after a ranking update',
    prompt: 'After "cart" jumps in popularity, typing "ca" still shows the old suggestions. The cache held "c", "ca", "car" and "do"; after invalidation it still holds all four. Click the buggy line.',
    code: code`
      function invalidateWord(cache, word) {
        let removed = 0;
        for (const prefix of [...cache.keys()]) {
          if (prefix.startsWith(word)) {
            cache.delete(prefix);
            removed++;
          }
        }
        return removed;
      }`,
    bugLines: [4],
    hints: ['Does "ca" start with "cart", or does "cart" start with "ca"?'],
    explanation: 'Line 4 tests the wrong direction: it removes prefixes that start with the word, such as "carton". The lists that can change are the cached prefixes **of** the word: `word.startsWith(prefix)` removes "c", "ca" and "car" and leaves "do".',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-float-cents', title: 'A payment of 28.999999999999996 cents', difficulty: 1,
    prompt: 'A payment of "0.29" fails the `INTEGER` check on `entries.amount`: `toCents("0.29")` returns `28.999999999999996`. It should return 29, and reject inputs like "12abc". Click the buggy line.',
    code: code`
      function toCents(text) {
        if (typeof text !== 'string' || text === '') return null;
        const cents = parseFloat(text) * 100;
        return Number.isNaN(cents) ? null : cents;
      }`,
    bugLines: [3],
    hints: ['What is `0.29 * 100` in floating point?'],
    explanation: 'Line 3 converts through a float, so 0.29 x 100 is not exactly 29, and `parseFloat` also accepts "12abc" as 12. Parse the string instead: match `^(\\d+)(?:\\.(\\d{1,2}))?$` and combine the whole and fractional parts as integers.',
    skills: ['debugging', 'data-integrity'],
  }),
  spotEx({
    slug: 'spot-entry-sign', title: 'The ledger no longer sums to zero', difficulty: 1,
    prompt: 'After one transfer of 1,000 cents from ana to ben, the trial balance total is +2000 instead of 0, and ana\'s balance went **up**. Click the buggy line.',
    code: code`
      function transferEntries(txnId, from, to, amount) {
        return [
          { txn: txnId, account: from, amount },
          { txn: txnId, account: to, amount },
        ];
      }`,
    bugLines: [3],
    hints: ['Money leaving an account is recorded with which sign?'],
    explanation: 'Line 3 records the debit as +1000. Money leaving an account is negative: `amount: -amount`. Then the transaction\'s entries sum to zero and the ledger stays balanced.',
    skills: ['debugging', 'data-integrity'],
  }),
  spotEx({
    slug: 'spot-idempotency-order', title: 'A reused key replays the wrong payment', difficulty: 2,
    prompt: 'A client bug reused idempotency key `k1`: first for a 25.00 payment, then for a 50.00 payment. The second request got the old 25.00 response marked `replayed: true` instead of an "idempotency key reused" error. **Two lines** are at fault. Click both.',
    code: code`
      function handlePayment(store, key, requestHash, charge) {
        const prior = store.get(key);
        if (prior) return { ...prior.response, replayed: true };
        if (prior && prior.requestHash !== requestHash) throw new Error('idempotency key reused');
        const response = charge();
        store.set(key, { requestHash, response });
        return response;
      }`,
    bugLines: [3, 4],
    hints: ['Can line 4 ever run when `prior` exists?'],
    explanation: 'Lines 3 and 4 are in the wrong order: any known key replays on line 3, so the mismatch check on line 4 can never fire. Compare the request fingerprint first, then replay.',
    skills: ['debugging', 'idempotency'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a failure and the mechanism that prevents it, an estimate and its result, a design choice and its cost. The case studies reuse a small set of moves (sequence numbers, idempotency keys, cursors, reference counts, batching) in very different systems. Matching trains you to recognize the move behind the surface details.

### Worked example

Match each chat problem with its mechanism: *phone clocks disagree* goes with **server-assigned sequence numbers**, *message 3 arrives before message 2* goes with **a reorder buffer**, and *the ack was lost and the server redelivers* goes with **client-side dedupe by message id**.

Place the pairs you are sure of first. For the rest, ask which failure each right-hand item would actually prevent, and in which component it lives.

### Common mistakes

- Matching on a shared word ("cache", "queue") instead of the mechanism.
- Guessing early. Place the certain pairs first, then reason about what is left.
- Not reading the whole right-hand column before starting.
`, [
  matchEx({
    slug: 'match-shortener-ids', title: 'Short-code techniques', difficulty: 1,
    prompt: 'Match each short-code technique with its property.',
    pairs: [['counter + base62', 'unique by construction but guessable'], ['hash + truncate', 'random-looking but can collide'], ['salted retry', 'resolves a collision with another URL'], ['leasing id blocks', 'no central counter call per link'], ['same URL already stored', 'return the existing code']],
    explanation: 'Counters guarantee uniqueness, hashes hide sequence, salts resolve collisions, leased blocks remove the central bottleneck, and a hash hit on the same URL is a free dedupe.',
    skills: ['system-design'],
  }),
  matchEx({
    slug: 'match-redirect-status', title: 'Status code to meaning', difficulty: 1,
    prompt: 'Match each status code with what it means for a short link.',
    pairs: [['301', 'browsers cache it and skip the service later'], ['302', 'every click reaches the service'], ['404', 'the code never existed'], ['410', 'the link existed but has expired'], ['429', 'the client is over its rate limit']],
    explanation: 'The redirect status decides whether clicks can be counted. 404 and 410 distinguish unknown codes from expired ones, and 429 is the rate limiter\'s answer.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-limiter-algorithms', title: 'Limiter algorithm to behavior', difficulty: 2,
    prompt: 'Match each rate-limiting algorithm with its behavior.',
    pairs: [['fixed window', 'up to 2x the limit across a boundary'], ['sliding log', 'exact, memory grows with the limit'], ['sliding window counter', 'two counters, close approximation'], ['token bucket', 'bursts up to capacity, smooth average']],
    explanation: 'The four algorithms trade accuracy, memory and burst behavior. With 10 million keys, constant memory per key often decides between them.',
    skills: ['rate-limiting'],
  }),
  matchEx({
    slug: 'match-distributed-limiter', title: 'Distributed limiter design', difficulty: 2,
    prompt: 'Match each distributed limiter design choice with its consequence.',
    pairs: [['counters in each node\'s memory', 'the limit multiplies by the node count'], ['shared store with atomic INCR', 'exact counts across all nodes'], ['shard the store by key hash', 'one key\'s count lives on one shard'], ['fail open', 'API stays up but unprotected'], ['fail closed', 'abuse blocked, real users denied too'], ['per-region share of the limit', 'no cross-region call per request']],
    explanation: 'A shared, sharded, atomic store makes counts exact. The failure policy decides who pays during a store outage, and regional shares trade exactness for latency.',
    skills: ['rate-limiting', 'scalability'],
  }),
  matchEx({
    slug: 'match-feed-design', title: 'Feed design choice to effect', difficulty: 2,
    prompt: 'Match each news-feed design choice with its effect.',
    pairs: [['fan-out on write', 'cheap reads, one insert per follower'], ['fan-out on read', 'cheap writes, merge at read time'], ['hybrid by follower threshold', 'no write storm for celebrities'], ['capped timelines', 'only the newest few hundred ids kept'], ['ids instead of post bodies', 'memory does not multiply by followers'], ['fan-out in a background job', 'posting returns before delivery']],
    explanation: 'Each choice moves cost between writes, reads and memory. The hybrid, capped id lists and background fan-out together keep both posting and reading fast.',
    skills: ['system-design'],
  }),
  matchEx({
    slug: 'match-pagination', title: 'Pagination choice to outcome', difficulty: 2,
    prompt: 'Match each feed pagination choice with its outcome.',
    pairs: [['offset and limit', 'duplicates when new posts arrive'], ['cursor on ts alone', 'equal timestamps skipped or repeated'], ['cursor on ts and id', 'a stable total order'], ['base64url cursor', 'clients pass it back without parsing'], ['null next cursor on the last page', 'no extra empty request']],
    explanation: 'A keyset cursor with a tie-breaker survives new posts arriving at the top. Making it opaque lets the server change its contents later, and a null cursor tells clients to stop.',
    skills: ['pagination'],
  }),
  matchEx({
    slug: 'match-chat-mechanisms', title: 'Chat problem to mechanism', difficulty: 2,
    prompt: 'Match each chat problem with the mechanism that handles it.',
    pairs: [['phone clocks disagree', 'server-assigned sequence numbers'], ['message 3 arrives before message 2', 'reorder buffer on the client'], ['ack lost, server redelivers', 'client dedupe by message id'], ['late "delivered" after "read"', 'receipts only move forward'], ['gap after a reconnect', 're-request missing sequence ranges'], ['recipient is not connected', 'bounded offline inbox']],
    explanation: 'Sequence numbers define the order, reorder buffers and dedupe enforce it on the client, forward-only receipts survive reordering, and missing ranges plus bounded inboxes recover from disconnects.',
    skills: ['consistency'],
  }),
  matchEx({
    slug: 'match-storage-parts', title: 'File storage component to job', difficulty: 1,
    prompt: 'Match each part of the file storage design with its job.',
    pairs: [['chunked upload', 'resume after a dropped connection'], ['SHA-256 of the content', 'identify identical bytes'], ['reference count', 'free a blob only when unused'], ['object storage', 'hold the bytes cheaply'], ['metadata database', 'answer who owns which file'], ['garbage-collection sweep', 'remove orphaned blobs']],
    explanation: 'Bytes and metadata live apart: object storage holds content addressed by hash, while the relational database holds ownership, names and reference counts that can be queried and updated transactionally.',
    skills: ['system-design'],
  }),
  matchEx({
    slug: 'match-upload-failures', title: 'Upload failure to fix', difficulty: 2,
    prompt: 'Match each file-storage failure with its fix.',
    pairs: [['client claims a hash it has not proven', 'hash the received bytes on the server'], ['two files share a blob and one is deleted', 'decrement the count, keep the blob'], ['bytes stored but the metadata write failed', 'sweep blobs with no references'], ['a chunk with the wrong length', 'reject it with an error'], ['listing a user\'s 50,000 files', 'keyset pagination by name'], ['ref count updated in a separate transaction', 'update it with the file row']],
    explanation: 'Each failure comes from the course\'s common-mistakes lists: trusting the client, freeing shared blobs, orphans after partial failures, unvalidated chunks, offset paging, and counts that drift from the rows they count.',
    skills: ['system-design', 'sql-transactions'],
  }),
  matchEx({
    slug: 'match-autocomplete', title: 'Autocomplete technique to purpose', difficulty: 2,
    prompt: 'Match each autocomplete technique with its purpose.',
    pairs: [['top-k list at every trie node', 'answer in time proportional to the prefix'], ['query normalization', 'merge "New York" and "new york "'], ['client debounce', 'fewer requests per search'], ['LRU prefix cache', 'serve the hottest short prefixes'], ['time decay with a half-life', 'let old news fade'], ['shard ranges sized by traffic', 'avoid a hot "s" shard']],
    explanation: 'Precomputation makes reads cheap, normalization keeps popularity from splitting, debounce and caching cut load, decay keeps rankings current, and traffic-based ranges balance shards.',
    skills: ['system-design', 'caching'],
  }),
  matchEx({
    slug: 'match-payment-tools', title: 'Payment failure to tool', difficulty: 2,
    prompt: 'Match each payments failure mode with the tool that handles it.',
    pairs: [['client times out after the charge', 'idempotency key'], ['commit succeeds, event publish is lost', 'transactional outbox'], ['ledger and bank file disagree', 'reconciliation'], ['a payment was posted by mistake', 'reversing transaction'], ['0.1 + 0.2 drifts', 'integer cents'], ['two payments both pass the balance check', 'check inside the posting transaction']],
    explanation: 'Each tool targets one way money goes wrong: retries, lost events, external disagreement, mistakes, rounding, and races. Together they keep the ledger correct and auditable.',
    skills: ['idempotency', 'data-integrity'],
  }),
  matchEx({
    slug: 'match-case-numbers', title: 'Estimate to result', difficulty: 2,
    prompt: 'Match each case-study estimate with its result.',
    pairs: [['shortener writes at 100M links a month', 'about 39 per second'], ['codes from 7 base-62 characters', 'about 3.5 trillion'], ['push inserts for 10M posts x 200 followers', 'about 23,000 per second'], ['gateways for 50M sockets at 40,000 each', '1,250 servers'], ['autocomplete at 10M users x 10 x 6', 'about 6,900 requests per second'], ['1M uploads of 5 MB with 3 replicas', '15 TB of raw disk per day']],
    hints: ['A day is 86,400 seconds; a 30-day month is about 2.6 million.'],
    explanation: 'Each number comes from one line of arithmetic in its case study. Remembering both the formula and the order of magnitude lets you sanity-check a design quickly.',
    skills: ['capacity-estimation'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active. At each checkpoint, **predict the next step before you reveal it**.

These examples walk through the key decisions of each case study: sizing the shortener and choosing its codes, designing the redirect path, tracing a token bucket and a sliding window counter, distributing a limiter, choosing a feed strategy, paginating with cursors, ordering chat messages, routing offline delivery, deduplicating uploads, building autocomplete, and keeping a ledger correct under retries.

### Worked example

How to work each one:

1. Read the goal and the step.
2. Answer the checkpoint: what should the next step show? Use the numbers and inputs given.
3. Lock in your answer, then compare it with the next step. If you were wrong, find the sentence that explains why before you continue.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you will not learn much from the example.
- Reading the final design first. The steps teach the decisions; the final design only records them.
- Treating trade-offs as opinion. Each checkpoint has a reason grounded in a number or a failure scenario.
`, [
  stepsEx({
    slug: 'worked-shortener-sizing', title: 'Sizing a URL shortener', difficulty: 1,
    prompt: 'Goal: size a shortener for 100 million new links per month, 100 redirects per link created, 500 bytes per record kept 5 years, and choose its code length and id strategy.',
    steps: [
      { text: 'A 30-day month is 30 x 86,400 = 2,592,000 seconds.',
        question: 'About how many writes per second?', options: ['About 4', 'About 39', 'About 390'], answer: 1 },
      { text: '100,000,000 / 2,592,000 = 38.6, so about **39 writes/s**, and with 100:1 about **3,900 reads/s**. Storage: 100M x 12 x 5 x 500 bytes.',
        question: 'How much storage over 5 years?', options: ['About 300 GB', 'About 3 TB', 'About 30 TB'], answer: 1 },
      { text: '6 billion links x 500 bytes = **3 TB**, which fits on a few machines. Code length: 62^6 is about 56.8 billion and 62^7 about 3.5 trillion.',
        question: 'What is the shortest base-62 code length for 6 billion links?', options: ['6 characters', '7 characters'], answer: 0 },
      { text: 'Six characters (56.8 billion codes) already cover 6 billion links, and **7** leaves room to grow and keeps random codes sparse, so they are hard to guess. For ids, lease blocks from a counter (unique, no per-request bottleneck) or hash and truncate with a collision retry if codes must not be sequential. The real challenge is 3,900 low-latency reads per second, so the redirect path gets a cache.' },
    ],
    hints: ['Divide by the seconds in a month, not in a day.'],
    explanation: 'The estimate shows a read-heavy system with modest storage. Code length follows from 62^L against the number of links, and the id strategy trades uniqueness by construction against guessability.',
    skills: ['capacity-estimation', 'system-design'],
  }),
  stepsEx({
    slug: 'worked-redirect-path', title: 'Designing the redirect path',
    prompt: 'Goal: design the redirect path for about 3,900 reads per second, where a few viral links take most of the traffic, links can expire, and product wants accurate click counts.',
    steps: [
      { text: 'Link popularity follows a power law, so a small in-memory LRU cache absorbs most lookups. On a miss, read the database and fill the cache.',
        question: 'What should the cache store?', options: ['The finished 302 response', 'The link record'], answer: 1 },
      { text: 'Cache the **record** and evaluate expiry against the clock on every request; a cached 302 would keep redirecting after the link expired instead of returning 410.',
        question: 'Which redirect status keeps click counts accurate?', options: ['301', '302'], answer: 1 },
      { text: 'Browsers cache 301s and stop coming back, so return **302**. Next, counting: a viral link gets 20,000 clicks per second.',
        question: 'How should clicks be written?', options: ['UPDATE the row on every redirect', 'Count in memory and flush in batches'], answer: 1 },
      { text: 'Per-redirect updates turn one row into a lock hotspot and put a write on the critical path. Batching writes one row per link every few seconds. Do not count 404s and 410s as clicks, and invalidate the cache when a link is edited or deleted.' },
    ],
    hints: ['Which checks must still run after a cache hit?'],
    explanation: 'Caching records rather than responses keeps expiry correct, 302 keeps clicks visible, and batched counting keeps writes off the hot path.',
    skills: ['caching', 'http-semantics'],
  }),
  stepsEx({
    slug: 'worked-token-bucket', title: 'Tracing a token bucket',
    prompt: 'Goal: trace a per-key token bucket with capacity 10 and 1 token per second. The key makes 1 request at t = 0, then 15 requests at t = 60,000 ms, then one at t = 60,500 and one at t = 61,000.',
    steps: [
      { text: 'A new key starts full. The request at t = 0 spends one token, leaving 9.',
        question: 'How many tokens are available at t = 60,000?', options: ['10', '69'], answer: 0 },
      { text: 'The refill would add 60, but the bucket is capped: min(10, 9 + 60) = **10**.',
        question: 'How many of the 15 requests at t = 60,000 are allowed?', options: ['10', '15'], answer: 0 },
      { text: 'Ten requests spend all ten tokens; the other five get 429. Their `Retry-After` is ceil((1 - 0) / 1) = 1 second.',
        question: 'Is the request at t = 60,500 allowed?', options: ['Yes', 'No, only 0.5 tokens have refilled'], answer: 1 },
      { text: 'At t = 60,500 the bucket holds 0.5 tokens, so it is rejected (and the refill time still moves to 60,500). At t = 61,000 it holds 1 token, so that request is allowed. The bucket allows a burst up to its capacity, then enforces the average rate.' },
    ],
    hints: ['Refill is elapsed seconds times the rate, capped at capacity.'],
    explanation: 'Lazy refill with a cap gives bursts up to capacity and a smooth average rate afterwards. Fractional tokens accumulate between requests, which is why the request at 61,000 ms succeeds.',
    skills: ['rate-limiting'],
  }),
  stepsEx({
    slug: 'worked-sliding-counter', title: 'A sliding window counter decision',
    prompt: 'Goal: decide requests with a sliding window counter, limit 100 per 60-second window. The previous window counted 80 requests; the current one has 30 so far; we are 15 seconds into the current window.',
    steps: [
      { text: 'The previous window counts only for the share that still overlaps the sliding window: (60 - 15) / 60 = 0.75.',
        question: 'What is the estimate?', options: ['80', '90', '110'], answer: 1 },
      { text: 'estimate = 80 x 0.75 + 30 = **90**. A request is allowed if estimate + 1 <= limit.',
        question: 'Is the next request allowed?', options: ['Yes, 91 <= 100', 'No'], answer: 0 },
      { text: 'Allowed, and `curr` becomes 31. Suppose instead the clock jumps to 15 seconds into the window **after** the next one, so a whole window passed with no requests.',
        question: 'What are `prev` and `curr` then?', options: ['prev = 31, curr = 0', 'prev = 0, curr = 0'], answer: 1 },
      { text: 'Moving to the very next window shifts `prev = curr`, but skipping a window means the previous window had no requests: both counts reset to 0. The algorithm needs only two counters per key, unlike the sliding log, whose memory grows with the limit.' },
    ],
    hints: ['Weight the previous window by how much of it is still inside the last 60 seconds.'],
    explanation: 'The sliding window counter approximates an exact sliding window with constant memory by weighting the previous window\'s count by its remaining overlap.',
    skills: ['rate-limiting'],
  }),
  stepsEx({
    slug: 'worked-distributed-limiter', title: 'Rolling out a distributed limiter',
    prompt: 'Goal: review a plan where 6 API nodes behind round robin each enforce "100 requests per minute per API key" in local memory.',
    steps: [
      { text: 'Round robin spreads one key\'s requests across all six nodes.',
        question: 'What limit does a key really get?', options: ['100 per minute', 'About 600 per minute'], answer: 1 },
      { text: 'Each node sees a sixth of the traffic, so the real limit is about **600**. Move the counters to a shared store and increment `key:window` atomically.',
        question: 'One store becomes a bottleneck. How do you scale it without breaking exact counts?', options: ['Send each request to a random store node', 'Shard by hash(key) so each key lives on one shard'], answer: 1 },
      { text: 'All requests for a key hit the same shard, so its count stays exact while keys spread across shards. Now the failure case: a shard times out.',
        question: 'What should the password-login endpoint do when its shard is unreachable?', options: ['Fail open', 'Fail closed'], answer: 1 },
      { text: 'Password guessing is abuse-sensitive, so login **fails closed**, while ordinary reads fail open. Every degraded decision is counted and alerted on, and the store call gets a short timeout so a slow shard cannot slow the API.' },
    ],
    hints: ['Count how many nodes see one key\'s requests.'],
    explanation: 'Local counters multiply the limit by the node count. A sharded shared store with atomic increments keeps counts exact, and the failure policy is chosen per endpoint by the cost of abuse.',
    skills: ['rate-limiting', 'scalability'],
  }),
  stepsEx({
    slug: 'worked-feed-strategy', title: 'Choosing a feed strategy',
    prompt: 'Goal: choose a timeline strategy for 10 million posts per day, 200 followers per author on average, and a few accounts with 30 million followers.',
    steps: [
      { text: 'Start with pure fan-out on write: every post is inserted into every follower\'s timeline.',
        question: 'About how many inserts per second on average?', options: ['About 2,300', 'About 23,000', 'About 230,000'], answer: 1 },
      { text: '10M x 200 = 2 billion per day / 86,400 = about **23,000 per second**, which background workers can handle. But one celebrity post means 30 million inserts at once.',
        question: 'What does the hybrid design do with celebrity posts?', options: ['Pushes them with more workers', 'Stores them once and merges them in at read time'], answer: 1 },
      { text: 'Authors at or above a follower threshold are **pulled**: their posts stay in their own list and are merged into a reader\'s pushed timeline at read time.',
        question: 'What does reading the first page cost a user who follows 400 normal accounts and 3 celebrities?', options: ['403 fetches', 'Their pushed timeline plus 3 celebrity fetches, merged'], answer: 1 },
      { text: 'One timeline lookup plus 3 small fetches, merged with a k-way merge that stops after one page. Fan-out runs in background jobs, timelines store capped lists of ids, and a post that arrives by both push and pull is deduped by id.' },
    ],
    hints: ['Average cost is fine; the tail of the follower distribution is the problem.'],
    explanation: 'The arithmetic shows push is affordable on average but explodes for celebrities. The hybrid keeps reads cheap for everyone while removing celebrity write storms.',
    skills: ['system-design', 'capacity-estimation'],
  }),
  stepsEx({
    slug: 'worked-feed-cursor', title: 'Paging a live feed',
    prompt: 'Goal: page a feed (newest first) with limit 2. Items: id 9 (ts 300), id 8 (ts 200), id 7 (ts 200), id 6 (ts 100). Between page 1 and page 2, a new post id 10 (ts 400) arrives.',
    steps: [
      { text: 'Page 1 is ids 9 and 8. With offset pagination, page 2 asks for `offset=2`, but the new post shifted everything down by one.',
        question: 'What does offset page 2 return?', options: ['Ids 7 and 6', 'Ids 8 and 7, repeating id 8'], answer: 1 },
      { text: 'The list is now 10, 9, 8, 7, 6, so offset 2 starts at id 8: a duplicate. A cursor instead records the last item seen: `{ ts: 200, id: 8 }`.',
        question: 'Which items come strictly after that cursor?', options: ['Only id 6', 'Ids 7 and 6'], answer: 1 },
      { text: 'Id 7 has the same timestamp but a smaller id, so it sorts after the cursor; id 6 is older. The new post at the top does not move this window.',
        question: 'Should page 2 return a next cursor?', options: ['Yes, the last item', 'No, no items remain after it'], answer: 1 },
      { text: 'Page 2 ends the feed, so `next` is null and the client makes no extra empty request. On the wire the cursor is base64url of "200:8", opaque to the client and validated when decoded.' },
    ],
    hints: ['Use `(ts, id)` and the tie-breaker direction of the sort.'],
    explanation: 'Offsets shift when new posts arrive; a `(ts, id)` keyset cursor does not. The id tie-breaker keeps equal timestamps from being skipped, and a null cursor marks the end.',
    skills: ['pagination'],
  }),
  stepsEx({
    slug: 'worked-chat-ordering', title: 'Ordering chat messages',
    prompt: 'Goal: a client\'s reorder buffer expects sequence 1. Messages arrive in this order: 1, 3, 2, 2 (a redelivery), 4. Trace what is released to the screen.',
    steps: [
      { text: 'Message 1 arrives and matches `expected`, so it is released at once; `expected` becomes 2.',
        question: 'Message 3 arrives next. What is released?', options: ['Message 3', 'Nothing; it is buffered'], answer: 1 },
      { text: 'Message 3 waits, because 2 has not arrived yet. Then message 2 arrives.',
        question: 'What is released now?', options: ['Only message 2', 'Messages 2 and 3'], answer: 1 },
      { text: 'The buffer releases the whole consecutive run, 2 then 3, and `expected` becomes 4. Then the redelivered message 2 arrives.',
        question: 'What happens to the second copy of message 2?', options: ['It is shown again', 'It is ignored, because 2 < expected'], answer: 1 },
      { text: 'Anything below `expected` is a duplicate, which is normal after a lost ack. Message 4 is then released immediately. The screen shows 1, 2, 3, 4, each exactly once, regardless of network order or the senders\' clock skew.' },
    ],
    hints: ['Release the longest consecutive run starting at `expected`.'],
    explanation: 'Server-assigned sequence numbers plus a client reorder buffer give in-order, exactly-once display over a network that reorders and redelivers.',
    skills: ['consistency'],
  }),
  stepsEx({
    slug: 'worked-offline-delivery', title: 'Delivering to offline users',
    prompt: 'Goal: route one message from ana to a group of ana, ben (online) and cy (offline, push notifications on, quiet hours 22-7). It is 23:00.',
    steps: [
      { text: 'Route each member except the sender: online members get a live push over their socket, offline members get the message in their inbox.',
        question: 'What happens for ben and cy?', options: ['Both are queued', 'Ben gets it live; cy\'s copy goes to the offline inbox'], answer: 1 },
      { text: 'Ana is skipped because her own client already shows the message. Cy\'s inbox is bounded: if it is full, the oldest message is dropped, because the client can fetch history by sequence range later.',
        question: 'Does cy get a push notification at 23:00?', options: ['Yes', 'No, 23:00 is inside the quiet hours 22-7'], answer: 1 },
      { text: 'Quiet hours wrap past midnight (22-23 and 0-6), so no push; email, if enabled, would still be sent. Over the next minute, nine more messages arrive for cy.',
        question: 'How many notifications should cy get for them once quiet hours end?', options: ['Ten', 'One batched notification'], answer: 1 },
      { text: 'Notifications are coalesced per user into one "10 new messages". When cy reconnects, the client drains the inbox in sequence order, dedupes by message id, and re-requests any missing ranges.' },
    ],
    hints: ['Never deliver or notify the sender.'],
    explanation: 'Per-recipient routing, bounded inboxes, quiet hours and batching keep delivery reliable without spamming users, and sequence numbers let the client recover anything it missed.',
    skills: ['system-design'],
  }),
  stepsEx({
    slug: 'worked-upload-dedupe', title: 'Uploads with dedupe',
    prompt: 'Goal: size and design file storage for 1 million uploads per day at 5 MB average, 3 replicas, and about 20% duplicate uploads. Then follow a 20 MB upload with 8 MB chunks.',
    steps: [
      { text: 'Logical volume: 1M x 5 MB = 5 TB per day. Every byte is stored 3 times.',
        question: 'Raw disk per day before dedupe?', options: ['5 TB', '15 TB'], answer: 1 },
      { text: '5 TB x 3 = **15 TB** per day. Content-hash dedupe stores each distinct blob once, saving 20%: 15 x 0.8 = 12 TB per day. Now the upload: 20 MB in 8 MB chunks.',
        question: 'How many chunks, and how long is the last?', options: ['2 chunks, the last 12 MB', '3 chunks, the last 4 MB'], answer: 1 },
      { text: 'Chunks cover 0-8, 8-16 and 16-20 MB. The server records which arrived, so after a disconnect the client sends only the missing ones. When all arrive, the server hashes the content itself.',
        question: 'The hash matches an existing blob. What does registering the file do?', options: ['Store the bytes again', 'Add a reference to the blob and insert the file row, in one transaction'], answer: 1 },
      { text: 'The blob\'s reference count rises to 2 in the same transaction as the new file row. Deleting either file later decrements the count, and only a count of 0 frees the blob. Blobs whose metadata write failed are removed by a periodic garbage-collection sweep.' },
    ],
    hints: ['Replication multiplies; dedupe removes a fraction.'],
    explanation: 'Storage cost is driven by replication and reduced by dedupe. Chunking makes uploads resumable, server-side hashing makes dedupe safe, and transactional reference counts make deletes safe.',
    skills: ['capacity-estimation', 'system-design'],
  }),
  stepsEx({
    slug: 'worked-autocomplete', title: 'Building autocomplete',
    prompt: 'Goal: design autocomplete for 10 million daily users who make 10 searches a day, each sending about 6 keystroke requests, with a 2x peak.',
    steps: [
      { text: 'Requests per day: 10M x 10 x 6 = 600 million.',
        question: 'Average requests per second?', options: ['About 690', 'About 6,900', 'About 69,000'], answer: 1 },
      { text: '600,000,000 / 86,400 = about **6,900 per second**, about 13,900 at peak. Every request must answer within about 50 ms.',
        question: 'How should the trie answer the prefix "s", which has millions of completions?', options: ['Collect the subtree and sort it', 'Return the top-k list precomputed at that node'], answer: 1 },
      { text: 'Precomputed top-k lists make each query a walk of `prefix.length` nodes. Popularity comes from the query log, aggregated in batches every few minutes. After a batch, "cart" has a new rank.',
        question: 'Which cached prefixes are invalidated?', options: ['The whole cache', 'Only cached prefixes of "cart": c, ca, car, cart'], answer: 1 },
      { text: 'Only lists for prefixes of the changed word can change. Scores decay with a half-life, so a query with count 100 that is 48 hours old, with a 24-hour half-life, scores 100 x 0.5^2 = 25. Shards are split by traffic-sized ranges, not one per first letter.' },
    ],
    hints: ['Multiply users, searches and keystrokes, then divide by 86,400.'],
    explanation: 'Keystroke traffic multiplies search volume, so the read path must be precomputed and cached. Batched ranking updates, precise invalidation and decay keep suggestions fresh without flushing the cache.',
    skills: ['capacity-estimation', 'caching'],
  }),
  stepsEx({
    slug: 'worked-ledger-retry', title: 'A payment retry, end to end',
    prompt: 'Goal: ana pays ben 25.00 with a 0.30 platform fee taken from ben\'s side. The app times out and retries with the same idempotency key. Keep the ledger correct.',
    steps: [
      { text: 'Parse "25.00" as a string into **2500** cents, never through a float. The payment posts three entries: ana -2500, ben +2470, fees +30.',
        question: 'What must the three entries sum to?', options: ['2500', '0'], answer: 1 },
      { text: '-2500 + 2470 + 30 = **0**: money moves, none is created or destroyed. The balance check, the entries and the idempotency key with its request fingerprint are all written in one transaction. Then the response is lost and the app retries with the same key.',
        question: 'What does the server return for the retry?', options: ['A second payment', 'The stored response, marked as a replay'], answer: 1 },
      { text: 'The key is found with a matching fingerprint, so the stored response is replayed and no new entries are posted. A `payment.posted` event was written to the outbox in the same transaction, and the relay publishes it, possibly twice.',
        question: 'Later, ben asks for a refund. How is it recorded?', options: ['UPDATE the original entries', 'Post a new reversing transaction'], answer: 1 },
      { text: 'Entries are append-only, so the refund is a new transaction with the opposite amounts that references the original. Nightly reconciliation compares the ledger with the bank file and reports anything missing or mismatched for investigation.' },
    ],
    hints: ['Debits are negative, credits positive.'],
    explanation: 'Integer cents and zero-sum entries keep money conserved, an idempotency key in the same transaction makes retries safe, the outbox makes events reliable, and reversals plus reconciliation keep the history auditable.',
    skills: ['idempotency', 'data-integrity'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
