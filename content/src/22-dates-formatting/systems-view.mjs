// "Systems view" lesson for dates-formatting: time across many machines (buckets, TTLs, clock skew).
// Every clock is injected, so the examples are deterministic. Capped at 8 exercises (wave 15).
import { lesson, fnEx, codeEx, quiz, outputEx, code } from '../_lib.mjs';

const ID = 'dates-formatting/calendar-logic/systems-view';

export default lesson(
  'systems-view',
  'Systems view: time at scale',
  `
## Time once there is more than one machine

Real services run in several regions, on many servers whose clocks disagree slightly, and they keep asking time questions: *Has this cache entry expired? Which minute does this request belong to on the dashboard?* The rules from this course answer them; this lesson only changes the scale.

- **Store instants, convert at the edge.** Every service stores and exchanges UTC instants, and only the final display converts to a viewer's zone with Intl, as in [Intl.DateTimeFormat with an explicit timeZone](/lesson/dates-formatting/formatting/date-patterns).
- **Time-bucketed metrics.** A dashboard counts requests per minute. The bucket of an instant is \`Math.floor(ms / size) * size\`: buckets are half-open ranges, and because every server floors against the same epoch, all of them agree on where a minute starts.
- **TTL expiry.** A cache entry or a session stores an absolute \`expiresAt\` and compares it with an **injected clock**, the same fake-clock technique used to test timeouts without waiting.
- **Clock skew.** Two servers' clocks can differ by hundreds of milliseconds. Sorting events from different machines by their own wall-clock timestamps can put an effect before its cause.

### Worked example: per-minute request counts

\`\`\`js
const MIN = 60_000;
function bucketOf(iso) {
  const ms = Date.parse(iso);
  return new Date(Math.floor(ms / MIN) * MIN).toISOString();
}
const counts = new Map();
for (const at of requestTimes) counts.set(bucketOf(at), (counts.get(bucketOf(at)) ?? 0) + 1);
\`\`\`

Line by line: \`Date.parse\` turns the ISO string into epoch ms. Dividing by the bucket size and flooring gives the bucket number, and multiplying back gives the bucket's start instant. \`toISOString\` produces the canonical key, so \`10:07:42.123Z\` and \`10:07:05Z\` both land in \`10:07:00.000Z\`. A \`Map\` counts per key. This is the same \`GROUP BY day\` idea from Advanced SQL, done on the timestamp itself.

### Common mistakes

- Bucketing by each server's **local** hour. Two regions then disagree about which hour a request belongs to, and the dashboard double-counts or splits the data.
- Leaving empty buckets out of a chart. A minute with zero requests must appear as 0, or the line silently skips the outage.
- Calling \`Date.now()\` deep inside cache or lease logic, which makes expiry untestable. Inject the clock.
- Trusting timestamps from different machines to order events. A server whose clock runs 2 seconds fast makes its events look later than they were.
`,
  [
    quiz({
      slug: 'quiz-store-utc',
      prompt:
        'Order services run in Sydney, Berlin and New York and write `createdAt` into one shared database. What should they store?',
      options: [
        'UTC instants (ISO with Z), converted only for display',
        'Each server\'s local time, which is what its own customers see',
        'Local time plus a separate column naming the server that wrote it',
        'Only the date, since times are confusing across many regions',
      ],
      answer: 0,
      skills: ['system-design', 'timestamps'],
      hints: ['Which representation lets you compare two rows written in different regions with a plain `<`?'],
      explanation:
        'A UTC instant means the same moment everywhere, so rows from every region sort, compare and bucket correctly with plain arithmetic. Local times are ambiguous: 09:00 in Sydney and 09:00 in Berlin are nine hours apart, and the information needed to fix that has to be reconstructed. Display is the only place local time belongs, which is the same rule the Epoch milliseconds & ISO-8601 lesson started with.',
    }),
    quiz({
      slug: 'quiz-skew-ordering',
      prompt:
        'Server B\'s clock runs 2 seconds fast. A user clicks "pay" (handled by server A at true time 10:00:01) and then "refund" (handled by B at true time 10:00:02). Sorting the two log lines by their recorded timestamps gives which order?',
      options: [
        'Pay then refund: correct here, but only by luck of which server ran fast',
        'Always the true order, since ISO timestamps keep the milliseconds',
        'An error, because the timestamps come from different servers',
        'Refund first, because server B\'s clock runs ahead of server A\'s',
      ],
      answer: 0,
      skills: ['system-design', 'consistency'],
      hints: ['B adds 2 seconds to everything it records. Ask what happens when the fast server handles the EARLIER event.'],
      explanation:
        'Recorded timestamps are only as good as the clock that wrote them. Here the skew happens to push the later event even later, so the order survives. If B had handled the earlier event, its +2 s error could easily move it after A\'s later event. Millisecond precision is not accuracy. Systems either correct for estimated offsets, use a single sequencer, or attach logical sequence numbers when order matters.',
    }),
    quiz({
      slug: 'quiz-ttl-absolute',
      prompt: 'A cache tier stores entries with a 30-second TTL. Which design is easiest to reason about and to test?',
      options: [
        'Store `expiresAt = clock() + ttl`; check it on each read',
        'Start a real 30-second `setTimeout` per entry that deletes it',
        'Store each entry\'s age and bump it every second with `setInterval`',
        'Call `Date.now()` inside `get` and hope tests run fast enough',
      ],
      answer: 0,
      skills: ['system-design', 'caching'],
      hints: ['What does a test need to control in order to check expiry instantly?'],
      explanation:
        'An absolute expiry instant turns "has it expired?" into one comparison, with no background timers to leak or drift. Injecting the clock lets a test jump time forward 30 seconds instantly, the same fake-clock technique used in Testing & Quality. A timer per entry costs memory and is hard to test. Age counters accumulate error, and a hard-coded Date.now makes the logic depend on real time.',
    }),
    quiz({
      slug: 'quiz-aligned-buckets',
      prompt:
        'Twenty servers each count their requests per minute and ship the counts to a central dashboard that adds them up. How should each server decide which minute a request belongs to?',
      options: [
        'Floor the request\'s UTC epoch ms to a multiple of 60,000',
        'Start counting from when the server booted, in 60-second chunks',
        'Use the server\'s local wall-clock minute in its own time zone',
        'Let each server pick boundaries and let the dashboard interpolate',
      ],
      answer: 0,
      skills: ['system-design', 'observability'],
      hints: ['Adding counts from twenty servers only works if "10:07" means the same interval on all of them.'],
      explanation:
        'Aggregating metrics across machines requires every machine to use the same bucket edges. Flooring UTC epoch milliseconds gives edges every server computes independently with no coordination, and half-open buckets mean a request at exactly 10:08:00.000 belongs to the 10:08 bucket only. Boot-relative or local-time buckets are offset from each other, so their sums mix different intervals.',
    }),
    outputEx({
      slug: 'output-bucket-floor',
      title: 'Bucketing timestamps',
      code: code`
        const size = 5 * 60_000; // 5-minute buckets
        const bucket = (iso) => new Date(Math.floor(Date.parse(iso) / size) * size).toISOString().slice(11, 16);
        console.log(bucket('2024-03-10T10:04:59.999Z'));
        console.log(bucket('2024-03-10T10:05:00.000Z'));
        console.log(bucket('2024-03-10T10:09:30Z'));
        console.log(bucket('2024-03-10T09:58:00Z'));
      `,
      skills: ['system-design', 'observability'],
      hints: ['Each bucket covers [start, start + 5 minutes). Which side of 10:05 is 10:04:59.999?'],
      explanation:
        'Flooring maps every instant to the start of its half-open bucket: 10:04:59.999 is still in [10:00, 10:05), while exactly 10:05:00.000 starts the next bucket, and 10:09:30 belongs there too. 09:58 falls in [09:55, 10:00). The slice(11, 16) only trims the canonical ISO string down to HH:mm for display.',
    }),
    fnEx({
      slug: 'bucket-start',
      title: 'bucketStart for metrics',
      prompt: code`
        Export \`bucketStart(iso, bucketMinutes)\` returning the canonical ISO string (\`toISOString()\`) of the start of the half-open time bucket that contains \`iso\`. Buckets are aligned to the UTC epoch, so 5-minute buckets start at :00, :05, :10, and so on, and 1440-minute buckets start at UTC midnight.
      `,
      fn: 'bucketStart',
      cases: [
        { args: ['2024-03-10T10:07:42.123Z', 1], expect: '2024-03-10T10:07:00.000Z' },
        { args: ['2024-03-10T10:07:42Z', 5], expect: '2024-03-10T10:05:00.000Z' },
        { args: ['2024-03-10T10:59:59.999Z', 60], expect: '2024-03-10T10:00:00.000Z' },
        { args: ['2024-03-10T10:15:00Z', 15], expect: '2024-03-10T10:15:00.000Z' },
        { args: ['2024-03-10T23:30:00Z', 1440], expect: '2024-03-10T00:00:00.000Z' },
      ],
      starter: code`
        export function bucketStart(iso, bucketMinutes) {
          // floor the epoch ms to a multiple of the bucket size
        }
      `,
      solution: code`
        export function bucketStart(iso, bucketMinutes) {
          const size = bucketMinutes * 60000;
          return new Date(Math.floor(Date.parse(iso) / size) * size).toISOString();
        }
      `,
      skills: ['system-design', 'observability'],
      hints: ['size = bucketMinutes * 60000; start = Math.floor(ms / size) * size.'],
      explanation:
        'Flooring against the epoch gives every server identical bucket edges with no coordination, which is what makes per-minute counts from many machines addable. An instant exactly on an edge (10:15:00) starts its bucket rather than ending the previous one, which is the half-open rule from Date ranges & overlap.',
    }),
    fnEx({
      slug: 'dense-series',
      title: 'Fill the empty buckets',
      prompt: code`
        Charts need a point for **every** bucket, including the quiet ones. Export \`denseSeries(startIso, endIso, bucketMinutes, counts)\`:

        - \`startIso\` is already aligned to a bucket edge. The range is half-open \`[start, end)\`.
        - \`counts\` is a sparse array of \`{ bucket, count }\` with canonical ISO bucket keys, as produced by \`bucketCounts\`.
        - Return \`[{ bucket, count }]\` for every bucket start in the range, in order, using 0 where \`counts\` has no entry. Ignore entries outside the range.
      `,
      fn: 'denseSeries',
      cases: [
        {
          args: ['2024-03-10T10:00:00Z', '2024-03-10T10:20:00Z', 5, [
            { bucket: '2024-03-10T10:05:00.000Z', count: 3 },
            { bucket: '2024-03-10T10:15:00.000Z', count: 1 },
            { bucket: '2024-03-10T10:20:00.000Z', count: 9 },
          ]],
          expect: [
            { bucket: '2024-03-10T10:00:00.000Z', count: 0 },
            { bucket: '2024-03-10T10:05:00.000Z', count: 3 },
            { bucket: '2024-03-10T10:10:00.000Z', count: 0 },
            { bucket: '2024-03-10T10:15:00.000Z', count: 1 },
          ],
        },
        {
          args: ['2024-03-10T22:00:00Z', '2024-03-11T01:00:00Z', 60, []],
          expect: [
            { bucket: '2024-03-10T22:00:00.000Z', count: 0 },
            { bucket: '2024-03-10T23:00:00.000Z', count: 0 },
            { bucket: '2024-03-11T00:00:00.000Z', count: 0 },
          ],
        },
        { args: ['2024-03-10T10:00:00Z', '2024-03-10T10:00:00Z', 5, []], expect: [] },
      ],
      starter: code`
        export function denseSeries(startIso, endIso, bucketMinutes, counts) {
          // step from start to end by the bucket size; look each bucket up in counts
        }
      `,
      solution: code`
        export function denseSeries(startIso, endIso, bucketMinutes, counts) {
          const size = bucketMinutes * 60000;
          const byBucket = new Map(counts.map((c) => [c.bucket, c.count]));
          const out = [];
          for (let t = Date.parse(startIso); t < Date.parse(endIso); t += size) {
            const bucket = new Date(t).toISOString();
            out.push({ bucket, count: byBucket.get(bucket) ?? 0 });
          }
          return out;
        }
      `,
      skills: ['system-design', 'observability'],
      hints: [
        'Index counts in a Map keyed by bucket string.',
        'Loop t from Date.parse(startIso) while t < Date.parse(endIso), stepping by the bucket size in ms.',
      ],
      explanation:
        'Dense series make absence visible: a zero at 10:10 is information (maybe an outage), whereas a missing point lets the chart draw a straight line across the gap. Stepping by a fixed number of milliseconds is exact in UTC, the same day-stepping technique as dates-in-range, and the half-open loop bound keeps the 10:20 entry out.',
    }),
    codeEx({
      slug: 'ttl-cache',
      title: 'A TTL cache with an injected clock',
      prompt: code`
        Build the expiry logic of a cache tier. Export \`createTtlCache(clock)\`, where \`clock()\` returns the current time in epoch ms (tests pass a fake). It returns an object with:

        - \`set(key, value, ttlMs)\`: store the value with \`expiresAt = clock() + ttlMs\`. Setting an existing key replaces the value and resets its expiry.
        - \`get(key)\`: return the value if \`clock() < expiresAt\`. Otherwise return \`undefined\` and delete the stale entry.
        - \`size()\`: the number of entries that have **not** expired at \`clock()\`.

        Keep the entries private inside the closure. Never call \`Date.now()\`.
      `,
      starter: code`
        export function createTtlCache(clock) {
          // const entries = new Map();
          return {
            set(key, value, ttlMs) {},
            get(key) {},
            size() {},
          };
        }
      `,
      solution: code`
        export function createTtlCache(clock) {
          const entries = new Map();
          return {
            set(key, value, ttlMs) {
              entries.set(key, { value, expiresAt: clock() + ttlMs });
            },
            get(key) {
              const e = entries.get(key);
              if (!e) return undefined;
              if (clock() < e.expiresAt) return e.value;
              entries.delete(key);
              return undefined;
            },
            size() {
              const now = clock();
              for (const [k, e] of entries) if (now >= e.expiresAt) entries.delete(k);
              return entries.size;
            },
          };
        }
      `,
      tests: [
        {
          name: 'values live until exactly expiresAt',
          code: `
assert.equal(typeof mod.createTtlCache, 'function', 'export a function named createTtlCache');
let now = 1000;
const c = mod.createTtlCache(() => now);
c.set('a', 'A', 500);
assert.equal(c.get('a'), 'A');
now = 1499;
assert.equal(c.get('a'), 'A', 'still fresh 1 ms before expiry');
now = 1500;
assert.equal(c.get('a'), undefined, 'expired exactly at expiresAt');
assert.equal(c.get('missing'), undefined);
`,
        },
        {
          name: 'set resets the expiry and size counts only live entries',
          code: `
assert.equal(typeof mod.createTtlCache, 'function', 'export a function named createTtlCache');
let now = 0;
const c = mod.createTtlCache(() => now);
c.set('a', 1, 100);
c.set('b', 2, 300);
assert.equal(c.size(), 2);
now = 90;
c.set('a', 10, 100); // refreshed: now expires at 190
now = 150;
assert.equal(c.get('a'), 10, 'the refreshed entry is still alive');
assert.equal(c.size(), 2);
now = 200;
assert.equal(c.size(), 1, 'a expired at 190; only b remains');
now = 300;
assert.equal(c.size(), 0);
assert.equal(c.get('b'), undefined);
`,
        },
        {
          name: 'two caches with different clocks do not share state',
          code: `
assert.equal(typeof mod.createTtlCache, 'function', 'export a function named createTtlCache');
const c1 = mod.createTtlCache(() => 0);
const c2 = mod.createTtlCache(() => 0);
c1.set('k', 'one', 10);
assert.equal(c2.get('k'), undefined, 'each cache needs its own entries map');
assert.equal(c1.get('k'), 'one');
`,
        },
      ],
      skills: ['system-design', 'caching'],
      hints: [
        'Store { value, expiresAt } in a Map created inside createTtlCache.',
        'Expired means clock() >= expiresAt. Delete stale entries when you notice them in get and size.',
      ],
      explanation:
        'Absolute expiry plus an injected clock turns cache freshness into a pure comparison you can test by assigning a variable, with no timers and no waiting. The closure keeps entries private per cache instance, the factory pattern from Functions Deep Dive. Lazy deletion (removing stale entries when they are touched) is how many real caches avoid a background sweeper, and size() shows why "entries in the map" and "live entries" are different numbers.',
    }),
  ]
);
