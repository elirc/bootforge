// "Systems view" lesson for dates-formatting: time in distributed systems.
// Regions use FIXED offsets (no daylight saving) and every clock is injected, so the
// examples are deterministic simulations of multi-region services, not live time zone data.
import { lesson, fnEx, codeEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

const ID = 'dates-formatting/calendar-logic/systems-view';

const REGIONS = [
  { name: 'sydney', offsetMinutes: 600 },
  { name: 'berlin', offsetMinutes: 60 },
  { name: 'new-york', offsetMinutes: -300 },
  { name: 'mumbai', offsetMinutes: 330 },
];

export default lesson(
  'systems-view',
  'Systems view: time at scale',
  `
## Time once there is more than one machine

Everything in this course ran on one machine with one notion of "now". Real services run in several regions, on many servers whose clocks disagree slightly, and they constantly ask time questions: *Has this cache entry expired? Which minute does this request belong to on the dashboard? Is the support team in Berlin awake?* The skills you already have answer all of them. This lesson only changes the scale.

- **Store instants, convert at the edge.** In *Epoch milliseconds & ISO-8601* you normalized every timestamp to a UTC instant. At scale that rule becomes non-negotiable: every service stores and exchanges UTC, and only the final display converts to a region's local time. Here regions use **fixed offsets** (Berlin +60 minutes, New York -300). That is a deliberate simplification. Real zones change offset with daylight saving, which is why production code uses a zone database.
- **Time-bucketed metrics.** A dashboard does not plot single requests. It counts requests per minute. The bucket of an instant is \`Math.floor(ms / size) * size\`, the same epoch arithmetic as *Adding and subtracting time*. Buckets are half-open ranges, exactly like the \`[start, end)\` ranges from *Date ranges & overlap*. Because every server floors against the same epoch, all of them agree on where a minute starts.
- **TTL expiry.** A cache entry or a session stores an absolute \`expiresAt\`, like \`session-expiry\` earlier in this course, and compares it with an **injected clock**. That is the same fake-clock technique Testing & Quality used to test timeouts without waiting.
- **Clock skew.** Two servers' clocks can differ by hundreds of milliseconds. Sorting events from different machines by their own wall-clock timestamps can put an effect before its cause, so systems estimate each server's offset and correct for it, or avoid wall clocks for ordering entirely.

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
        'A UTC instant (epoch ms or an ISO string ending in Z), converting to local time only when displaying to a user',
        'Each server\'s local time, since that is what the customers in that region see',
        'Local time plus a separate column naming the server that wrote it',
        'Only the date, since times are confusing across regions',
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
        'pay (10:00:01), then refund recorded as 10:00:04, which happens to be correct here, but a refund handled by A and a pay by B could easily come out reversed',
        'Always the true order, because ISO timestamps are precise to the millisecond',
        'An error, because the timestamps come from different servers',
        'Refund first, because B is faster',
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
        'Store an absolute `expiresAt = clock() + ttlMs` with each entry and compare `clock() < expiresAt` on read, where `clock` is injected',
        'Start a real 30-second `setTimeout` per entry that deletes it',
        'Store the TTL and the entry\'s current age next to the value, then increment every stored entry\'s age once per second with a `setInterval` timer',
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
        'Floor the request\'s UTC epoch ms to a multiple of 60,000, so every server uses identical bucket boundaries',
        'Start counting from when the server booted, in 60-second chunks',
        'Use the server\'s local wall-clock minute in its own time zone',
        'Let each server pick its own bucket boundaries and have the dashboard interpolate between them when it merges the series',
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
    outputEx({
      slug: 'output-skew-order',
      title: 'Correcting for a fast clock',
      code: code`
        const events = [
          { id: 'pay', server: 'A', at: '2024-03-10T10:00:01.000Z' },
          { id: 'refund', server: 'B', at: '2024-03-10T10:00:00.500Z' },
          { id: 'ship', server: 'B', at: '2024-03-10T10:00:04.000Z' },
        ];
        const offsets = { A: 0, B: -1500 }; // B's clock runs 1.5 s SLOW
        const byRecorded = [...events].sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
        console.log(byRecorded.map((e) => e.id).join(' '));
        const corrected = (e) => Date.parse(e.at) - offsets[e.server];
        const byCorrected = [...events].sort((x, y) => corrected(x) - corrected(y));
        console.log(byCorrected.map((e) => e.id).join(' '));
        console.log(new Date(corrected(events[1])).toISOString().slice(17, 23));
      `,
      skills: ['system-design', 'consistency'],
      hints: ['A slow clock records times that are too EARLY. Correcting means subtracting a negative offset, which adds 1.5 s.'],
      explanation:
        'By recorded time the refund (B says 10:00:00.5) appears before the payment, which is impossible. B\'s clock is 1.5 s slow, so its true times are 1.5 s later: the refund really happened at 10:00:02.000, after the payment, and the ship event moves to 10:00:05.5. Correction is "recorded minus offset", where the offset is how far ahead the server\'s clock runs. A negative offset means a slow clock.',
    }),
    outputEx({
      slug: 'output-ttl-fake-clock',
      title: 'A TTL check with a fake clock',
      code: code`
        let now = Date.parse('2024-03-10T10:00:00Z');
        const clock = () => now;
        const entries = new Map();
        const set = (k, v, ttl) => entries.set(k, { v, expiresAt: clock() + ttl });
        const get = (k) => {
          const e = entries.get(k);
          return e && clock() < e.expiresAt ? e.v : 'miss';
        };
        set('user:1', 'Ada', 30_000);
        console.log(get('user:1'));
        now += 29_999;
        console.log(get('user:1'));
        now += 1;
        console.log(get('user:1'));
      `,
      skills: ['system-design', 'caching'],
      hints: ['The entry expires at exactly 10:00:30.000. Is clock() < expiresAt true at that instant?'],
      explanation:
        'The entry stores an absolute expiry, 30 seconds after it was set. At +29,999 ms it is still fresh. At exactly +30,000 the strict `<` fails, so the read misses: the TTL window is half-open, like every range in this course. The fake clock is just a variable, which is why the test runs instantly and gives the same answer every time.',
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
      slug: 'bucket-counts',
      title: 'Count requests per bucket',
      prompt: code`
        Export \`bucketCounts(isos, bucketMinutes)\`. \`isos\` is an array of request timestamps in any order. Return \`[{ bucket, count }]\` for every bucket that contains at least one request, sorted by bucket ascending. \`bucket\` is the canonical ISO start of the bucket, aligned to the UTC epoch.
      `,
      fn: 'bucketCounts',
      cases: [
        {
          args: [['2024-03-10T10:01:00Z', '2024-03-10T10:04:59Z', '2024-03-10T10:05:00Z', '2024-03-10T09:59:00Z'], 5],
          expect: [
            { bucket: '2024-03-10T09:55:00.000Z', count: 1 },
            { bucket: '2024-03-10T10:00:00.000Z', count: 2 },
            { bucket: '2024-03-10T10:05:00.000Z', count: 1 },
          ],
        },
        { args: [[], 5], expect: [] },
        {
          args: [['2024-03-10T12:30:00Z', '2024-03-10T10:10:00Z', '2024-03-10T12:00:00Z', '2024-03-10T10:59:59.999Z'], 60],
          expect: [
            { bucket: '2024-03-10T10:00:00.000Z', count: 2 },
            { bucket: '2024-03-10T12:00:00.000Z', count: 2 },
          ],
        },
      ],
      starter: code`
        export function bucketCounts(isos, bucketMinutes) {
          // floor each timestamp, count per bucket, sort
        }
      `,
      solution: code`
        export function bucketCounts(isos, bucketMinutes) {
          const size = bucketMinutes * 60000;
          const counts = new Map();
          for (const iso of isos) {
            const start = Math.floor(Date.parse(iso) / size) * size;
            counts.set(start, (counts.get(start) ?? 0) + 1);
          }
          return [...counts.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([start, count]) => ({ bucket: new Date(start).toISOString(), count }));
        }
      `,
      skills: ['system-design', 'observability'],
      hints: [
        'Key a Map by the bucket start in epoch ms. Numbers sort correctly with a - b.',
        'Convert to ISO only when building the output objects.',
      ],
      explanation:
        'This is the per-server half of a metrics pipeline: floor, count, emit. Keying by the numeric bucket start keeps sorting trivial and avoids comparing strings, and converting to canonical ISO at the end gives a stable key the central dashboard can merge across servers. Note the 11:00 hour is simply absent here, and the next exercise fixes that for charts.',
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
    fnEx({
      slug: 'to-region-local',
      title: 'Display an instant in a region',
      prompt: code`
        Services exchange UTC. Only the display layer converts. Export \`toRegionLocal(iso, offsetMinutes)\` returning the instant as \`'YYYY-MM-DD HH:mm UTC+hh:mm'\` in a region with a **fixed** UTC offset (a simulation: real zones also change offset for daylight saving). Negative offsets print as \`UTC-hh:mm\`, and zero prints as \`UTC+00:00\`. The local date can differ from the UTC date.
      `,
      fn: 'toRegionLocal',
      cases: [
        { args: ['2024-03-10T22:30:00Z', 330], expect: '2024-03-11 04:00 UTC+05:30' },
        { args: ['2024-03-10T02:15:00Z', -300], expect: '2024-03-09 21:15 UTC-05:00' },
        { args: ['2024-03-10T12:00:00Z', 0], expect: '2024-03-10 12:00 UTC+00:00' },
        { args: ['2024-12-31T23:00:00Z', 540], expect: '2025-01-01 08:00 UTC+09:00' },
        { args: ['2024-03-01T01:00:00Z', -600], expect: '2024-02-29 15:00 UTC-10:00' },
      ],
      starter: code`
        export function toRegionLocal(iso, offsetMinutes) {
          // shift the instant, then read UTC fields of the shifted value
        }
      `,
      solution: code`
        export function toRegionLocal(iso, offsetMinutes) {
          const shifted = new Date(Date.parse(iso) + offsetMinutes * 60000).toISOString();
          const sign = offsetMinutes < 0 ? '-' : '+';
          const abs = Math.abs(offsetMinutes);
          const hh = String(Math.floor(abs / 60)).padStart(2, '0');
          const mm = String(abs % 60).padStart(2, '0');
          return shifted.slice(0, 10) + ' ' + shifted.slice(11, 16) + ' UTC' + sign + hh + ':' + mm;
        }
      `,
      skills: ['system-design', 'timestamps'],
      hints: [
        'Add offsetMinutes * 60000 to the epoch ms, then the UTC fields of that shifted Date are the local wall-clock fields.',
        'Build the suffix from Math.abs(offset): hours = Math.floor(abs / 60), minutes = abs % 60, each padded to 2 digits.',
      ],
      explanation:
        'Shifting the epoch value by the offset and then reading UTC fields is the standard trick for fixed offsets: the shifted value is not a real instant, only a vehicle for formatting, so it must never be stored. Rollovers into the next day, year, or back into a leap day come for free from Date. The suffix makes the output unambiguous, and padStart formatting is straight from Zero-padding & date patterns.',
    }),
    fnEx({
      slug: 'regions-open',
      title: 'Follow-the-sun routing',
      prompt: code`
        A support system routes tickets to regions whose team is currently working. Export \`regionsOpen(iso, regions)\`: \`regions\` is an array of \`{ name, offsetMinutes }\` with fixed offsets. A region is open when its **local** time is Monday to Friday and the local hour is in \`[9, 17)\`. Return the names of open regions, in input order.

        The tests use: ${JSON.stringify(REGIONS)}
      `,
      fn: 'regionsOpen',
      cases: [
        { args: ['2024-03-11T09:00:00Z', REGIONS], expect: ['berlin', 'mumbai'] },
        { args: ['2024-03-08T23:30:00Z', REGIONS], expect: [] },
        { args: ['2024-03-11T15:00:00Z', REGIONS], expect: ['berlin', 'new-york'] },
        { args: ['2024-03-10T23:00:00Z', REGIONS], expect: ['sydney'] },
        { args: ['2024-03-11T16:00:00Z', REGIONS], expect: ['new-york'] },
      ],
      starter: code`
        export function regionsOpen(iso, regions) {
          // for each region: shift to local, check weekday and hour
        }
      `,
      solution: code`
        export function regionsOpen(iso, regions) {
          const ms = Date.parse(iso);
          return regions
            .filter((r) => {
              const local = new Date(ms + r.offsetMinutes * 60000);
              const day = local.getUTCDay();
              const hour = local.getUTCHours();
              return day >= 1 && day <= 5 && hour >= 9 && hour < 17;
            })
            .map((r) => r.name);
        }
      `,
      skills: ['system-design', 'date-math'],
      hints: [
        'Shift by the offset, then getUTCDay() and getUTCHours() of the shifted Date are the local weekday and hour.',
        'Sunday is 0 and Saturday is 6, so weekdays are 1 to 5. 17:00 itself is closed.',
      ],
      explanation:
        'The same UTC instant is Monday morning in Sydney and Sunday evening in New York, so open/closed has to be computed per region from the shifted value. This combines the fixed-offset shift with is-weekend and calendar-field logic from earlier lessons. The half-open [9, 17) hour range means a ticket at exactly 17:00 local goes to the next region.',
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
    fnEx({
      slug: 'lease-available',
      title: 'Leases with a clock-skew margin',
      prompt: code`
        Workers coordinate a scheduled job with a **lease**: \`{ holder, expiresAt }\` (ISO), or \`null\` when nobody holds it. Clocks on different workers can disagree by up to \`skewMs\`, so another worker must wait until \`expiresAt + skewMs\` before taking over.

        Export \`leaseAvailable(lease, requester, nowIso, skewMs)\` returning \`true\` when \`requester\` may take or renew the lease:

        - no lease at all: \`true\`
        - the requester already holds it (renewal): \`true\`
        - otherwise: \`true\` only when \`now >= expiresAt + skewMs\`
      `,
      fn: 'leaseAvailable',
      cases: [
        { args: [null, 'w1', '2024-03-10T10:00:00Z', 2000], expect: true },
        { args: [{ holder: 'w1', expiresAt: '2024-03-10T10:00:30Z' }, 'w2', '2024-03-10T10:00:10Z', 2000], expect: false },
        { args: [{ holder: 'w1', expiresAt: '2024-03-10T10:00:30Z' }, 'w2', '2024-03-10T10:00:31Z', 2000], expect: false },
        { args: [{ holder: 'w1', expiresAt: '2024-03-10T10:00:30Z' }, 'w2', '2024-03-10T10:00:32Z', 2000], expect: true },
        { args: [{ holder: 'w1', expiresAt: '2024-03-10T10:00:30Z' }, 'w1', '2024-03-10T10:00:10Z', 2000], expect: true },
        { args: [{ holder: 'w1', expiresAt: '2024-03-10T10:00:30Z' }, 'w3', '2024-03-10T10:00:30Z', 0], expect: true },
      ],
      starter: code`
        export function leaseAvailable(lease, requester, nowIso, skewMs) {
          // null lease, renewal, or expired past the skew margin
        }
      `,
      solution: code`
        export function leaseAvailable(lease, requester, nowIso, skewMs) {
          if (lease === null) return true;
          if (lease.holder === requester) return true;
          return Date.parse(nowIso) >= Date.parse(lease.expiresAt) + skewMs;
        }
      `,
      skills: ['system-design', 'reliability'],
      hints: ['Handle null and renewal first, then compare epoch ms: now >= expiresAt + skewMs.'],
      explanation:
        'A lease is a TTL that grants exclusive work. If worker w2\'s clock runs a little fast, it could believe w1\'s lease has expired while w1 still thinks it holds it, and both would run the job. Waiting an extra skew margin before taking over makes that overlap impossible as long as clocks stay within the bound. It is a deliberate trade: a short gap with nobody working, in exchange for never having two workers at once.',
    }),
    fnEx({
      slug: 'clock-offset',
      title: 'Estimate a server\'s clock offset',
      prompt: code`
        Clock synchronization (the idea behind NTP) uses four timestamps from one round trip: the client sends at \`t0\` (client clock), the server receives at \`t1\` and replies at \`t2\` (server clock), and the client receives at \`t3\` (client clock). All are epoch ms numbers.

        Export \`clockOffset(t0, t1, t2, t3)\` returning \`{ offsetMs, delayMs }\`, where:

        - \`offsetMs = ((t1 - t0) + (t2 - t3)) / 2\` is how far the server clock is **ahead** of the client clock
        - \`delayMs = (t3 - t0) - (t2 - t1)\` is the round-trip network time, excluding the server's processing
      `,
      fn: 'clockOffset',
      cases: [
        { args: [1000, 1600, 1610, 1030], expect: { offsetMs: 590, delayMs: 20 } },
        { args: [5000, 4010, 4012, 5030], expect: { offsetMs: -1004, delayMs: 28 } },
        { args: [0, 10, 10, 20], expect: { offsetMs: 0, delayMs: 20 } },
      ],
      starter: code`
        export function clockOffset(t0, t1, t2, t3) {
          // apply the two formulas
        }
      `,
      solution: code`
        export function clockOffset(t0, t1, t2, t3) {
          return { offsetMs: (t1 - t0 + (t2 - t3)) / 2, delayMs: t3 - t0 - (t2 - t1) };
        }
      `,
      skills: ['system-design', 'consistency'],
      hints: ["The offset is the average of (t1 - t0) and (t2 - t3); the delay is the round trip minus the server's processing time.", 'Translate the formulas directly, keeping the parentheses.'],
      explanation:
        'Each leg of the trip mixes network delay with clock offset. Averaging the outbound difference (t1 - t0) and the inbound difference (t2 - t3) cancels the delay, assuming the two legs take equally long, and leaves the offset. Subtracting the server\'s processing time (t2 - t1) from the total round trip gives the network delay, which bounds how wrong the estimate can be.',
    }),
    fnEx({
      slug: 'order-by-corrected-time',
      title: 'Order events across servers',
      prompt: code`
        Export \`orderByCorrectedTime(events, offsets)\`. \`events\` are \`{ id, server, at }\` (ISO, recorded by that server's own clock). \`offsets\` maps a server name to how many ms its clock runs **ahead** (negative means slow). Servers missing from \`offsets\` are assumed accurate. Correct each time as \`recorded - offset\` and return the event ids sorted by corrected time. Break ties by id, alphabetically.
      `,
      fn: 'orderByCorrectedTime',
      cases: [
        {
          args: [
            [
              { id: 'a1', server: 'A', at: '2024-03-10T10:00:01.000Z' },
              { id: 'b1', server: 'B', at: '2024-03-10T10:00:02.500Z' },
              { id: 'a2', server: 'A', at: '2024-03-10T10:00:03.000Z' },
            ],
            { A: 0, B: 2000 },
          ],
          expect: ['b1', 'a1', 'a2'],
        },
        {
          args: [
            [
              { id: 'x', server: 'C', at: '2024-03-10T10:00:00Z' },
              { id: 'w', server: 'A', at: '2024-03-10T10:00:01Z' },
            ],
            { A: 1000 },
          ],
          expect: ['w', 'x'],
        },
        { args: [[], {}], expect: [] },
        {
          args: [
            [
              { id: 'late', server: 'S', at: '2024-03-10T09:59:59Z' },
              { id: 'early', server: 'A', at: '2024-03-10T10:00:00Z' },
            ],
            { S: -3000 },
          ],
          expect: ['early', 'late'],
        },
      ],
      starter: code`
        export function orderByCorrectedTime(events, offsets) {
          // corrected = Date.parse(at) - (offsets[server] ?? 0)
        }
      `,
      solution: code`
        export function orderByCorrectedTime(events, offsets) {
          const t = (e) => Date.parse(e.at) - (offsets[e.server] ?? 0);
          return [...events]
            .sort((a, b) => t(a) - t(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
            .map((e) => e.id);
        }
      `,
      skills: ['system-design', 'consistency'],
      hints: [
        'Compute each corrected time with the ?? 0 default for unknown servers.',
        'Sort a copy by corrected time, and use || to fall back to comparing ids when times are equal.',
      ],
      explanation:
        'Correction undoes each clock\'s known error before comparing, which is what clockOffset estimates are for. The tiebreaker makes the order deterministic, which matters when several replicas must agree on one sequence. Remember the limit: an estimated offset is only accurate to within the network delay, so events closer together than that cannot be ordered reliably by wall clocks at all.',
    }),
    fnEx({
      slug: 'bucket-error-rates',
      title: 'Per-bucket error counts',
      reviewOf: `${ID}/challenge-alert-windows`,
      prompt: code`
        Export \`bucketErrorRates(events, startIso, endIso, bucketMinutes)\`. \`events\` are \`{ at, ok }\` request results in any order. Return a **dense** array \`[{ bucket, total, errors }]\` with one entry for every epoch-aligned bucket in the half-open range \`[start, end)\` (\`startIso\` is aligned), where \`errors\` counts results with \`ok === false\`. Events outside the range are ignored.
      `,
      fn: 'bucketErrorRates',
      cases: [
        {
          args: [
            [
              { at: '2024-03-10T10:01:00Z', ok: true },
              { at: '2024-03-10T10:02:00Z', ok: false },
              { at: '2024-03-10T10:03:00Z', ok: true },
              { at: '2024-03-10T10:11:00Z', ok: false },
              { at: '2024-03-10T09:59:00Z', ok: false },
              { at: '2024-03-10T10:15:00Z', ok: false },
            ],
            '2024-03-10T10:00:00Z',
            '2024-03-10T10:15:00Z',
            5,
          ],
          expect: [
            { bucket: '2024-03-10T10:00:00.000Z', total: 3, errors: 1 },
            { bucket: '2024-03-10T10:05:00.000Z', total: 0, errors: 0 },
            { bucket: '2024-03-10T10:10:00.000Z', total: 1, errors: 1 },
          ],
        },
        {
          args: [[], '2024-03-10T00:00:00Z', '2024-03-10T02:00:00Z', 60],
          expect: [
            { bucket: '2024-03-10T00:00:00.000Z', total: 0, errors: 0 },
            { bucket: '2024-03-10T01:00:00.000Z', total: 0, errors: 0 },
          ],
        },
        {
          label: 'unsorted events, offset timestamps, partial last bucket',
          args: [
            [
              { at: '2024-03-10T10:11:30Z', ok: false },
              { at: '2024-03-10T12:06:00+02:00', ok: true },
              { at: '2024-03-10T10:12:00Z', ok: false },
              { at: '2024-03-10T10:04:59Z', ok: true },
              { at: '2024-03-10T10:00:00Z', ok: true },
            ],
            '2024-03-10T10:00:00Z',
            '2024-03-10T10:12:00Z',
            5,
          ],
          expect: [
            { bucket: '2024-03-10T10:00:00.000Z', total: 2, errors: 0 },
            { bucket: '2024-03-10T10:05:00.000Z', total: 1, errors: 0 },
            { bucket: '2024-03-10T10:10:00.000Z', total: 1, errors: 1 },
          ],
        },
      ],
      starter: code`
        export function bucketErrorRates(events, startIso, endIso, bucketMinutes) {
          // build the dense buckets first, then drop each event into its bucket
        }
      `,
      solution: code`
        export function bucketErrorRates(events, startIso, endIso, bucketMinutes) {
          const size = bucketMinutes * 60000;
          const start = Date.parse(startIso);
          const end = Date.parse(endIso);
          const out = [];
          for (let t = start; t < end; t += size) out.push({ bucket: new Date(t).toISOString(), total: 0, errors: 0 });
          for (const e of events) {
            const ms = Date.parse(e.at);
            if (ms < start || ms >= end) continue;
            const b = out[Math.floor((ms - start) / size)];
            b.total++;
            if (e.ok === false) b.errors++;
          }
          return out;
        }
      `,
      skills: ['system-design', 'observability'],
      hints: [
        'Create all the empty buckets first, then the bucket index of an event is Math.floor((ms - start) / size).',
        'Skip events with ms < start or ms >= end.',
      ],
      explanation:
        'Building the dense skeleton first and then indexing into it arithmetically is both simple and fast. There is no map lookup, because the bucket index is just elapsed time divided by bucket size. Error counts per bucket are the raw material of every availability dashboard, and the empty 10:05 bucket is reported as zero, not skipped.',
    }),
    fnEx({
      slug: 'challenge-alert-windows',
      title: 'Challenge: sliding-window error alerts',
      difficulty: 3,
      prompt: code`
        An alerting rule fires when the error rate over the last few buckets is too high. Export \`alertWindows(events, rule)\` where \`events\` are \`{ at, ok }\` (any order) and \`rule\` is \`{ startIso, endIso, bucketMinutes, windowBuckets, threshold }\`.

        1. Build dense, epoch-aligned buckets over \`[start, end)\` (\`startIso\` is aligned), counting \`total\` and \`errors\` (\`ok === false\`). Ignore events outside the range.
        2. For each bucket \`i\`, the window is buckets \`max(0, i - windowBuckets + 1)\` through \`i\`. Sum their totals and errors.
        3. If the window total is greater than 0 and \`errors / total >= threshold\`, include \`{ bucket, errorRate }\` for bucket \`i\`, where \`errorRate\` is rounded to 3 decimals with \`Math.round(rate * 1000) / 1000\`.

        Return the firing buckets in order.
      `,
      fn: 'alertWindows',
      cases: (() => {
        const ev = [
          ...['10:00:10', '10:01:00', '10:02:00', '10:04:00'].map((t) => ({ at: `2024-03-10T${t}Z`, ok: true })),
          { at: '2024-03-10T10:06:00Z', ok: true },
          { at: '2024-03-10T10:07:00Z', ok: false },
          { at: '2024-03-10T10:11:00Z', ok: false },
          { at: '2024-03-10T10:12:00Z', ok: false },
          { at: '2024-03-10T10:21:00Z', ok: true },
          { at: '2024-03-10T09:58:00Z', ok: false },
          { at: '2024-03-10T10:25:00Z', ok: false },
        ];
        const rule = (windowBuckets, threshold) => ({
          startIso: '2024-03-10T10:00:00Z',
          endIso: '2024-03-10T10:25:00Z',
          bucketMinutes: 5,
          windowBuckets,
          threshold,
        });
        return [
          { args: [ev, rule(2, 0.5)], expect: [{ bucket: '2024-03-10T10:10:00.000Z', errorRate: 0.75 }, { bucket: '2024-03-10T10:15:00.000Z', errorRate: 1 }] },
          { args: [ev, rule(1, 0.3)], expect: [{ bucket: '2024-03-10T10:05:00.000Z', errorRate: 0.5 }, { bucket: '2024-03-10T10:10:00.000Z', errorRate: 1 }] },
          {
            args: [ev, rule(3, 0.25)],
            expect: [
              { bucket: '2024-03-10T10:10:00.000Z', errorRate: 0.375 },
              { bucket: '2024-03-10T10:15:00.000Z', errorRate: 0.75 },
              { bucket: '2024-03-10T10:20:00.000Z', errorRate: 0.667 },
            ],
          },
          { args: [[], rule(2, 0.1)], expect: [] },
        ];
      })(),
      starter: code`
        export function alertWindows(events, rule) {
          // 1) dense buckets  2) sliding window sums  3) threshold check
        }
      `,
      solution: code`
        export function alertWindows(events, rule) {
          const { startIso, endIso, bucketMinutes, windowBuckets, threshold } = rule;
          const size = bucketMinutes * 60000;
          const start = Date.parse(startIso);
          const end = Date.parse(endIso);
          const buckets = [];
          for (let t = start; t < end; t += size) buckets.push({ t, total: 0, errors: 0 });
          for (const e of events) {
            const ms = Date.parse(e.at);
            if (ms < start || ms >= end) continue;
            const b = buckets[Math.floor((ms - start) / size)];
            b.total++;
            if (e.ok === false) b.errors++;
          }
          const out = [];
          for (let i = 0; i < buckets.length; i++) {
            let total = 0;
            let errors = 0;
            for (let j = Math.max(0, i - windowBuckets + 1); j <= i; j++) {
              total += buckets[j].total;
              errors += buckets[j].errors;
            }
            if (total > 0 && errors / total >= threshold) {
              out.push({ bucket: new Date(buckets[i].t).toISOString(), errorRate: Math.round((errors / total) * 1000) / 1000 });
            }
          }
          return out;
        }
      `,
      skills: ['system-design', 'observability'],
      hints: [
        'Start from your bucketErrorRates logic to get dense { total, errors } buckets.',
        'For bucket i, loop j from Math.max(0, i - windowBuckets + 1) to i and add up totals and errors.',
        'Skip windows whose total is 0 (no traffic means no rate), and round only the reported value.',
      ],
      explanation:
        'Real alert rules are written exactly like this: "error rate over the last N minutes above X". Bucketing first turns thousands of events into a short fixed-size series, and the sliding window then smooths single-bucket noise, so one failed request in a quiet minute does not page anyone while a sustained problem does. The empty 10:15 bucket shows why windows matter: on its own it has no rate, but the window still carries the 10:10 failures forward. Skipping zero-traffic windows avoids dividing by zero.',
    }),
    writtenEx({
      slug: 'review-scheduler-time',
      title: 'Design review: a multi-region job scheduler',
      format: 'pr-review',
      difficulty: 2,
      prompt: code`
        A teammate proposes this design for a job scheduler that runs in three regions (Sydney, Berlin, New York). Review it.

        > 1. Each job row stores \`runAt\` as the **local time of the server that created it**, e.g. \`"2024-03-11 09:00"\`.
        > 2. To stop two regions running the same job, a worker writes \`lockedUntil = Date.now() + 30000\` (its own clock) on the job row. Other workers skip the job while \`Date.now() < lockedUntil\` on *their* clocks.
        > 3. Each server counts job failures per hour of **its local clock** and the dashboard adds the three regions' counts for "hour 10".
        > 4. Tests for lock expiry use \`await sleep(30000)\`.

        Explain what goes wrong in each point, with a concrete failure scenario, and propose a corrected design using techniques from this course.
      `,
      starter: 'Point 1:\n\nPoint 2:\n\nPoint 3:\n\nPoint 4:\n\nCorrected design:\n',
      solution: code`
        1. Local runAt is ambiguous. "09:00" written by Sydney means 23:00 UTC the previous day, but a New York worker reading it treats it as its own 09:00, 15 hours later, so the job runs at the wrong time or twice. Fix: store runAt as a UTC instant (ISO with Z or epoch ms) and convert to local time only in the UI.
        2. The lock compares two different clocks. If Berlin's clock is 3 s fast, it thinks a New York lock expired 3 s early, and both run the job. Fix: a lease { holder, expiresAt } in UTC, renewal by the holder, and others wait until expiresAt + a skew margin larger than the worst expected skew. Better still, take the time from the database or one source so all comparisons use the same clock. Keep clock skew monitored, for example with NTP-style offset estimates.
        3. "Hour 10" is a different UTC hour in each region, so the sum mixes three unrelated intervals and an incident in one region is spread across the wrong hours. Fix: bucket by flooring UTC epoch ms (Math.floor(ms / 3600000) * 3600000), emit dense series with zeros, and convert bucket labels for display.
        4. Real sleeps make the suite slow and flaky, and they do not test the boundary. Fix: inject a clock (clock() returning ms) into the lease and scheduler logic, so tests jump time forward by 29,999 and then 30,000 ms instantly and check both sides of expiry.
        Corrected design: UTC everywhere in storage and between services; leases with expiry and a skew margin; epoch-aligned metric buckets; injected clocks everywhere time is read.
      `,
      rubric: [
        { id: 'utc-storage', label: 'Identifies that local runAt is ambiguous across regions and requires storing UTC instants, converting only for display.' },
        { id: 'skewed-lock', label: 'Explains that comparing lockedUntil against different machines\' clocks lets two workers run the job when clocks are skewed.' },
        { id: 'lease-fix', label: 'Proposes a lease with holder and absolute expiry plus a skew margin, or a single shared time source.' },
        { id: 'aligned-buckets', label: 'Explains that local-hour buckets mix different intervals and proposes epoch-aligned UTC buckets with dense zero-filled series.' },
        { id: 'fake-clock', label: 'Replaces real sleeps with an injected clock and tests both sides of the expiry boundary.' },
      ],
      skills: ['system-design', 'timestamps'],
      hints: [
        'For each point, ask: whose clock or whose time zone is this value relative to?',
        'Picture the same instant as seen from Sydney and from New York.',
      ],
      explanation:
        'Every defect in this design comes from mixing reference frames: local times from different zones, or "now" from different machines. The fixes are the habits this course drilled. Store UTC instants, compare instants on one consistent clock with an explicit margin for skew, bucket by epoch arithmetic, and inject the clock so the behavior at the boundary is testable instead of hoped for.',
    }),
  ]
);
