import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_sdi.mjs';

const M = 'estimation';
const DAY = 86400;

// ---------- build-time references ----------
const avgQpsRef = (perDay) => Math.ceil(perDay / DAY);
const peakQpsRef = (dau, perUser, factor) => Math.ceil(((dau * perUser) / DAY) * factor);
function storageRef(itemsPerDay, bytesPerItem, replication, years = 1) {
  return itemsPerDay * bytesPerItem * 365 * years * replication;
}
function humanBytesRef(n) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let i = 0;
  while (i < units.length - 1 && n >= 1000 ** (i + 1)) i++;
  const v = Math.round((n / 1000 ** i) * 10) / 10;
  return v + ' ' + units[i];
}
const bandwidthRef = (qps, bytes) => ({ bytesPerSec: qps * bytes, mbps: Math.round((qps * bytes * 8) / 1e6) });

const serversRef = (peak, perServer, util) => Math.ceil(peak / (perServer * util)) + 1;
const concurrencyRef = (qps, latencyMs) => Math.ceil((qps * latencyMs) / 1000);
function cacheRef(items, bytes, hot, overhead) {
  const b = Math.ceil(Math.ceil(items * hot) * bytes * overhead);
  return { bytes: b, gb: Math.round((b / 1e9) * 10) / 10 };
}
function shardRef(totalBytes, bytesPerShard, writeQps, writesPerShard) {
  const byStorage = Math.ceil(totalBytes / bytesPerShard);
  const byWrites = Math.ceil(writeQps / writesPerShard);
  return { shards: Math.max(byStorage, byWrites), boundBy: byWrites > byStorage ? 'writes' : 'storage' };
}
function fanoutRef(eventsPerSec, recipients, optInRate, batchSize) {
  const deliveriesPerSec = Math.ceil(eventsPerSec * recipients * optInRate);
  return { deliveriesPerSec, batchesPerSec: Math.ceil(deliveriesPerSec / batchSize) };
}

// ---------- Lesson 1: traffic and storage ----------

const trafficStorage = lesson('traffic-storage', 'Traffic and storage drills', `
## Numbers that steer the design

Estimates are not a math test. They exist to make decisions: does the data fit on one machine? Is the read path or the write path the problem? Do you need a CDN? Course 29 taught the method. Here you drill it until it is fast, and you code calculators so every number has an exact answer you can check.

The conversions you use constantly:

- **1 day = 86,400 seconds.** For mental math, round to 100,000. So 1M events a day is about 10 to 12 per second.
- **Peak** traffic is a multiple of the average: 2x to 3x for steady consumer apps, 10x to 100x for launches and flash sales.
- **Storage per year** = items per day x bytes per item x 365 x replication factor.
- **Bandwidth** = QPS x bytes per response. Multiply by 8 for bits per second.
- Decimal units: 1 KB = 1,000 bytes, 1 GB = 10^9, 1 TB = 10^12. Interviews use decimal units because they are easier to multiply.

In this course, calculators use exact seconds (86,400) and round QPS **up** with \`Math.ceil\`, because capacity you provision must cover the fractional request too.

### Worked example: a storage line

\`\`\`js
function storagePerYear(itemsPerDay, bytesPerItem, replication) {
  const bytes = itemsPerDay * bytesPerItem * 365 * replication;
  return { bytes, tb: Math.round(bytes / 1e12 * 10) / 10 };
}
storagePerYear(5_000_000, 10_000, 3);  // { bytes: 54750000000000, tb: 54.8 }
\`\`\`

Line by line: 5M pastes a day at 10 KB is 50 GB a day. Times 365 is about 18 TB, and three replicas make it about 55 TB. Saying "about 55 TB a year, so the bodies go to object storage" is the decision the number buys you.

### Common mistakes

- Using 3,600 (an hour) instead of 86,400 (a day).
- Forgetting replication, or forgetting that metadata and indexes add 10% to 30%.
- Mixing bits and bytes in bandwidth (a factor of 8).
- Reporting \`54750000000000\` instead of "about 55 TB". Round when you speak, stay exact when you compute.
`, [
  quiz({
    slug: 'quiz-100m-per-day',
    prompt: 'A service handles 100 million requests per day, spread evenly. Roughly what is the average QPS?',
    options: ['About 1,200 per second', 'About 100 per second', 'About 28,000 per second', 'About 100,000 per second'],
    answer: 0,
    hints: ['Divide by roughly 100,000 seconds in a day.'],
    explanation: '100,000,000 / 86,400 is about 1,157. The shortcut of dividing by 100,000 gives 1,000, close enough to choose an architecture. 28,000 is what you get by mistakenly dividing by 3,600 seconds.',
  }),
  flashcard({
    slug: 'card-per-day-per-second',
    front: 'Quick conversion: 1 million events per day is about how many per second?',
    back: 'About **12 per second** (1,000,000 / 86,400 = 11.6). With the 100,000-second shortcut it is 10.',
    explanation: 'Memorize this one ratio and scale it: 100M a day is about 1,200 per second, 1B a day about 12,000.',
  }),
  stepsEx({
    slug: 'worked-ticket-estimates',
    title: 'Estimating a ticket site',
    prompt: 'Assumptions on the board: 2M daily active users, each views 20 pages a day, 200k bookings a day, 1 KB per booking record, and a peak factor of 10 during big on-sales. Predict each number.',
    steps: [
      { text: 'Reads first: 2M users x 20 pages = **40M page reads a day**.',
        question: 'What is the average read QPS, rounded up?', options: ['463', '4,630', '11,111'], answer: 0 },
      { text: '40,000,000 / 86,400 = 462.96, so **463 reads per second** on average.',
        question: 'What should you provision for at peak?', options: ['About 4,630 reads per second', 'About 463 reads per second', 'About 46,300 reads per second'], answer: 0 },
      { text: 'Peak factor 10 gives **about 4,630 reads per second**. Writes: 200,000 / 86,400 = 2.3, so **3 bookings per second** on average, around 30 at peak.',
        question: 'How much booking data accumulates per year, before replication?', options: ['About 73 GB', 'About 73 TB', 'About 200 MB'], answer: 0 },
      { text: '200,000 x 1 KB x 365 = **73 GB a year**. Conclusions to say out loud: the booking data fits comfortably in one relational database; writes are tiny on average; the hard part is the **peak** read and booking burst during an on-sale, so the deep dive should be about that burst, not about storage.' },
    ],
    hints: ['Average first, then peak, then storage.'],
    explanation: 'The numbers tell you where not to spend time (storage) and where the design is hard (the on-sale burst). That is the whole point of estimating: each number should end with "so...".',
    skills: ['capacity-estimation'],
  }),
  fnEx({
    slug: 'avg-qps',
    title: 'Average QPS from a daily count',
    prompt: 'Export `avgQps(perDay)` that converts a daily request count into average requests per second, using 86,400 seconds per day and rounding **up** with `Math.ceil`.',
    fn: 'avgQps',
    cases: [100_000_000, 1_000_000, 86_400, 5_000_000, 1, 0].map((n) => ({ args: [n], expect: avgQpsRef(n) })),
    starter: S('avgQps(perDay)'),
    solution: code`
      export function avgQps(perDay) {
        return Math.ceil(perDay / 86400);
      }
    `,
    hints: ['A day has 24 x 60 x 60 seconds.', "Divide by 86,400 and apply `Math.ceil` to the result, so any fraction of a request per second rounds up."],
    explanation: 'Rounding up is the provisioning habit: 11.6 requests per second needs capacity for 12. The exact divisor matters when an interviewer checks your math, while the 100,000 shortcut is for speaking.',
    skills: ['capacity-estimation'],
  }),
  fnEx({
    slug: 'peak-qps',
    title: 'Peak QPS',
    prompt: 'Export `peakQps(dau, actionsPerUser, peakFactor)`: daily actions are `dau * actionsPerUser`, the average is that over 86,400 seconds, and the peak is the average times `peakFactor`. Round the final result up.',
    fn: 'peakQps',
    cases: [[10_000_000, 5, 3], [2_000_000, 20, 10], [500_000, 1, 50], [50_000_000, 0.2, 2]].map((args) => ({ args, expect: peakQpsRef(...args) })),
    starter: S('peakQps(dau, actionsPerUser, peakFactor)'),
    solution: code`
      export function peakQps(dau, actionsPerUser, peakFactor) {
        return Math.ceil((dau * actionsPerUser) / 86400 * peakFactor);
      }
    `,
    hints: ['Round once, at the end, so intermediate rounding does not compound.'],
    explanation: 'Systems are sized for the peak, not the average. Rounding only at the end keeps the answer exact; rounding the average first and then multiplying can overshoot by up to the peak factor.',
    skills: ['capacity-estimation'],
  }),
  fnEx({
    slug: 'storage-per-year',
    title: 'Storage over years',
    prompt: 'Export `storage(itemsPerDay, bytesPerItem, replication, years)` returning `{ bytes, tb }` where `bytes = itemsPerDay * bytesPerItem * 365 * years * replication` and `tb` is `bytes / 1e12` rounded to one decimal place (`Math.round(x * 10) / 10`).',
    fn: 'storage',
    cases: [[5_000_000, 10_000, 3, 1], [200_000, 1_000, 1, 1], [1_000_000_000, 200, 3, 5], [2_000_000, 2_000_000, 1, 1]].map((args) => {
      const bytes = storageRef(args[0], args[1], args[2], args[3]);
      return { args, expect: { bytes, tb: Math.round((bytes / 1e12) * 10) / 10 } };
    }),
    starter: S('storage(itemsPerDay, bytesPerItem, replication, years)'),
    solution: code`
      export function storage(itemsPerDay, bytesPerItem, replication, years) {
        const bytes = itemsPerDay * bytesPerItem * 365 * years * replication;
        return { bytes, tb: Math.round((bytes / 1e12) * 10) / 10 };
      }
    `,
    hints: ['Multiply everything first, then convert to terabytes and round.', "Return `{ bytes, tb: Math.round((bytes / 1e12) * 10) / 10 }`: round only the terabytes, never `bytes`."],
    explanation: 'A billion 200-byte events a day kept five years with three replicas is about 1,095 TB, over a petabyte, which immediately rules out a single database and points to partitioned or tiered storage. One line of arithmetic, one big design decision.',
    skills: ['capacity-estimation'],
    reviewOf: ref(M, 'traffic-storage', 'estimate-sheet'),
  }),
  fnEx({
    slug: 'human-bytes',
    title: 'Say it like a human',
    prompt: "Export `humanBytes(n)`. Use decimal units `B, KB, MB, GB, TB, PB` (each 1000x the previous). Pick the largest unit whose size is `<= n` (stop at PB), divide, round to one decimal, and return `value + ' ' + unit`. A whole number shows no `.0` (number-to-string does this for you).",
    fn: 'humanBytes',
    cases: [999, 1500, 54_750_000_000_000, 73_000_000_000, 1_000_000, 2_190_000_000_000_000, 0, 5e18].map((n) => ({ args: [n], expect: humanBytesRef(n) })),
    starter: S('humanBytes(n)'),
    solution: code`
      export function humanBytes(n) {
        const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
        let i = 0;
        while (i < units.length - 1 && n >= 1000 ** (i + 1)) i++;
        const value = Math.round((n / 1000 ** i) * 10) / 10;
        return value + ' ' + units[i];
      }
    `,
    hints: ['Step up a unit while the next unit still fits.', '`String(54.8)` is `"54.8"` and `String(73)` is `"73"`.'],
    explanation: 'You compute exactly and speak in rounded units. "About 55 TB" is what the interviewer needs to hear; the exact byte count is for your own checking. Capping at PB keeps very large values readable.',
  }),
  fnEx({
    slug: 'bandwidth',
    title: 'Egress bandwidth',
    prompt: 'Export `bandwidth(qps, bytesPerResponse)` returning `{ bytesPerSec, mbps }` where `bytesPerSec = qps * bytesPerResponse` and `mbps` is megabits per second (`bytesPerSec * 8 / 1e6`) rounded to the nearest whole number.',
    fn: 'bandwidth',
    cases: [[4630, 50_000], [1200, 2_000_000], [10, 1000], [100_000, 500]].map((args) => ({ args, expect: bandwidthRef(...args) })),
    starter: S('bandwidth(qps, bytesPerResponse)'),
    solution: code`
      export function bandwidth(qps, bytesPerResponse) {
        const bytesPerSec = qps * bytesPerResponse;
        return { bytesPerSec, mbps: Math.round((bytesPerSec * 8) / 1e6) };
      }
    `,
    hints: ['Network links are quoted in bits; storage in bytes.'],
    explanation: '1,200 photo views per second at 2 MB is 19,200 Mbps, about 19 Gbps. That number is the argument for a CDN: serving it from your own servers would need many saturated network cards.',
    skills: ['capacity-estimation'],
  }),
  outputEx({
    slug: 'output-powers',
    title: 'Powers of two versus powers of ten',
    code: code`
      for (const [name, p] of [['KiB', 10], ['MiB', 20], ['GiB', 30]]) {
        const exact = 2 ** p;
        const decimal = 10 ** (p / 10 * 3);
        console.log(name, exact, Math.round((exact / decimal - 1) * 100) + '%');
      }`,
    hints: ['2^10 = 1024, 2^20 = 1,048,576, 2^30 = 1,073,741,824.'],
    explanation: 'Binary units drift above decimal ones by about 2%, 5%, and 7% at kilo, mega, and giga. That is why interviews happily use decimal units: the error is far smaller than the uncertainty in your assumptions.',
  }),
  parsonsEx({
    slug: 'parsons-daily-storage',
    title: 'Daily writes to yearly storage',
    prompt: 'Arrange the lines into `yearlyTb(dau, writesPerUser, bytesPerWrite, replication)` returning terabytes per year, rounded to one decimal.',
    lines: [
      'function yearlyTb(dau, writesPerUser, bytesPerWrite, replication) {',
      '  const writesPerDay = dau * writesPerUser;',
      '  const bytesPerDay = writesPerDay * bytesPerWrite;',
      '  const bytesPerYear = bytesPerDay * 365 * replication;',
      '  return Math.round(bytesPerYear / 1e12 * 10) / 10;',
      '}',
    ],
    distractors: ['  const bytesPerYear = bytesPerDay * 3600 * replication;'],
    hints: ['Each line uses the value computed just above it.'],
    explanation: 'The calculation is a chain: writes per day, bytes per day, bytes per year with replicas, then a unit conversion. The distractor multiplies by 3,600 (seconds in an hour), a common slip that mixes up time units.',
  }),
  spotEx({
    slug: 'spot-qps-hour',
    title: 'QPS 24 times too high',
    prompt: '`avgQps(8_640_000)` should be 100, but it returns 2400. Click the buggy line.',
    code: code`
      const SECONDS_PER_MINUTE = 60;
      const SECONDS_PER_HOUR = 60 * SECONDS_PER_MINUTE;
      const SECONDS_PER_DAY = SECONDS_PER_HOUR;
      function avgQps(perDay) {
        return Math.ceil(perDay / SECONDS_PER_DAY);
      }`,
    bugLines: [3],
    hints: ['How many seconds does `SECONDS_PER_DAY` actually hold?'],
    explanation: 'Line 3 sets the day to 3,600 seconds, which is one hour. Every QPS is then 24 times too large. The division on line 5 is fine; the wrong constant is the cause.',
    skills: ['capacity-estimation', 'debugging'],
  }),
  fillEx({
    slug: 'fill-conversions',
    title: 'Conversions to know cold',
    mode: 'text',
    prompt: 'Fill in the numbers (digits only, no commas).',
    template: 'A day has ___ seconds. One gigabyte in decimal units is 10 to the power ___ bytes. To turn bytes per second into bits per second, multiply by ___.',
    blanks: [['86400', '86,400'], ['9'], ['8']],
    hints: ['24 x 3600; giga means billion; a byte has how many bits?'],
    explanation: 'These three conversions cover most interview math: time (86,400 s per day), size (10^9 bytes per GB), and network (8 bits per byte).',
  }),
  codeEx({
    slug: 'estimate-sheet',
    title: 'Challenge: a full estimate sheet',
    difficulty: 3,
    prompt:
      'Export `estimateSheet(spec)`. `spec` has `dau`, `readsPerUser`, `writesPerUser`, `bytesPerWrite`, `bytesPerRead`, `peakFactor`, `replication`, and `years`. Return:\n\n' +
      '- `readQps`, `writeQps`: daily totals over 86,400 seconds, rounded **up**\n' +
      '- `peakReadQps`, `peakWriteQps`: the **unrounded** average times `peakFactor`, rounded up\n' +
      '- `readWriteRatio`: `Math.round(reads / writes)` (use `null` when there are no writes)\n' +
      '- `storageBytes`: `dau * writesPerUser * bytesPerWrite * 365 * years * replication`\n' +
      '- `storage`: `storageBytes` formatted like `humanBytes` (decimal units B..PB, one decimal, `"54.8 TB"`)\n' +
      '- `peakEgressMbps`: `peakReadQps * bytesPerRead * 8 / 1e6`, rounded to the nearest whole number',
    starter: S('estimateSheet(spec)'),
    solution: code`
      function humanBytes(n) {
        const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
        let i = 0;
        while (i < units.length - 1 && n >= 1000 ** (i + 1)) i++;
        return Math.round((n / 1000 ** i) * 10) / 10 + ' ' + units[i];
      }

      export function estimateSheet(spec) {
        const { dau, readsPerUser, writesPerUser, bytesPerWrite, bytesPerRead, peakFactor, replication, years } = spec;
        const reads = dau * readsPerUser;
        const writes = dau * writesPerUser;
        const peakReadQps = Math.ceil((reads / 86400) * peakFactor);
        const storageBytes = writes * bytesPerWrite * 365 * years * replication;
        return {
          readQps: Math.ceil(reads / 86400),
          writeQps: Math.ceil(writes / 86400),
          peakReadQps,
          peakWriteQps: Math.ceil((writes / 86400) * peakFactor),
          readWriteRatio: writes === 0 ? null : Math.round(reads / writes),
          storageBytes,
          storage: humanBytes(storageBytes),
          peakEgressMbps: Math.round((peakReadQps * bytesPerRead * 8) / 1e6),
        };
      }
    `,
    tests: [
      t('photo app sheet', `${has('estimateSheet')}
        const r = mod.estimateSheet({ dau: 20_000_000, readsPerUser: 50, writesPerUser: 0.1, bytesPerWrite: 2_000_000, bytesPerRead: 200_000, peakFactor: 3, replication: 3, years: 1 });
        assert.deepStrictEqual(r, { readQps: 11575, writeQps: 24, peakReadQps: 34723, peakWriteQps: 70, readWriteRatio: 500,
          storageBytes: 4380000000000000, storage: '4.4 PB', peakEgressMbps: 55557 });`),
      t('ticket site sheet', `${has('estimateSheet')}
        const r = mod.estimateSheet({ dau: 2_000_000, readsPerUser: 20, writesPerUser: 0.1, bytesPerWrite: 1000, bytesPerRead: 30_000, peakFactor: 10, replication: 3, years: 2 });
        assert.equal(r.readQps, 463);
        assert.equal(r.writeQps, 3);
        assert.equal(r.peakReadQps, 4630);
        assert.equal(r.peakWriteQps, 24, 'peak uses the unrounded average: 2.31 * 10');
        assert.equal(r.readWriteRatio, 200);
        assert.equal(r.storageBytes, 438000000000);
        assert.equal(r.storage, '438 GB');
        assert.equal(r.peakEgressMbps, 1111);`),
      t('read-only system', `${has('estimateSheet')}
        const r = mod.estimateSheet({ dau: 1000, readsPerUser: 10, writesPerUser: 0, bytesPerWrite: 100, bytesPerRead: 100, peakFactor: 2, replication: 1, years: 1 });
        assert.equal(r.readWriteRatio, null);
        assert.equal(r.writeQps, 0);
        assert.equal(r.storage, '0 B');`),
    ],
    hints: ['Compute daily reads and writes once and reuse them.', 'Peak must use the unrounded average; round only the final value.', 'Reuse your `humanBytes` helper for `storage`.'],
    explanation: 'This is the sheet you sketch in phase two, made exact. The photo-app numbers say a lot at once: about 35k peak reads per second and 55 Gbps of egress (CDN territory), petabytes per year (object storage with tiering), and a 500:1 ratio (cache the read path). Each field maps to a design decision.',
    skills: ['capacity-estimation'],
  }),
]);

// ---------- Lesson 2: capacity planning ----------

const capacityPlanning = lesson('capacity-planning', 'Capacity planning drills', `
## From load to machines

Once you have peak QPS and storage, the next question is "how many of each box?" Interviewers rarely need exact server counts, but working one out shows you understand what limits each component.

Four formulas cover most of it:

- **Servers** = ceil(peak QPS / (QPS per server x target utilization)) + 1. Run servers at 60% to 70% so a spike or a lost machine does not tip them over. The **+1** is N+1 redundancy: you can lose one server and still carry peak.
- **Little's law**: requests in flight = throughput x latency. 2,000 req/s at 50 ms means 100 requests in progress at any moment. That sets thread pools and connection pools.
- **Cache size** = hot items x bytes per item x overhead. The 80/20 rule says about 20% of items get most reads. Cache servers add per-entry overhead, so multiply by 1.2 to 1.5.
- **Shards** = the larger of (storage / storage per shard) and (write QPS / writes per shard). Whichever is larger is the **binding constraint**, and you should say which one it is.

### Worked example: N+1 servers

\`\`\`js
function serversNeeded(peakQps, qpsPerServer, targetUtil) {
  const usable = qpsPerServer * targetUtil;     // e.g. 1000 * 0.7 = 700
  return Math.ceil(peakQps / usable) + 1;       // cover peak, plus one spare
}
serversNeeded(4630, 1000, 0.7);  // ceil(6.61) + 1 = 8
\`\`\`

Line by line: a server that benchmarks at 1,000 QPS is only trusted with 700. Peak needs 6.61 of those, so 7, and one spare makes 8.

### Common mistakes

- Planning at 100% utilization, so any spike causes queueing and timeouts.
- Forgetting redundancy, so one failed host means an outage at peak.
- Sizing shards only by storage when writes are the real limit (or the reverse).
- Ignoring Little's law: a slow dependency raises latency, which raises in-flight requests, which exhausts pools.
`, [
  quiz({
    slug: 'quiz-target-utilization',
    prompt: 'Why plan for servers to run at about 60% to 70% utilization at peak instead of 100%?',
    options: [
      'Queueing delay grows sharply near full load, and you need headroom for spikes and a failed host',
      'Servers are cheaper when they are idle',
      'Load balancers cannot send traffic to busy servers',
      'Databases require it',
    ],
    answer: 0,
    hints: ['What happens to wait times as a queue approaches full utilization?'],
    explanation: 'As utilization approaches 100%, waiting time grows much faster than linearly, so p99 latency explodes. Headroom absorbs bursts and lets the fleet survive losing a machine.',
    skills: ['capacity-estimation', 'scalability'],
  }),
  flashcard({
    slug: 'card-littles-law',
    front: 'State Little\'s law and apply it to 2,000 requests per second at 50 ms average latency.',
    back: 'In-flight requests = throughput x latency. 2,000/s x 0.05 s = **100 requests in flight** on average.',
    explanation: 'It sizes thread pools, connection pools, and concurrency limits, and it explains why a slow dependency exhausts them.',
  }),
  stepsEx({
    slug: 'worked-cache-sizing',
    title: 'Sizing a product-catalog cache',
    prompt: 'A store has 10M products at about 2 KB each. Reads follow an 80/20 pattern. You have 16 GB cache nodes. Predict each step.',
    steps: [
      { text: 'Total catalog size: 10M x 2 KB = **20 GB**. Caching all of it is possible but wasteful.',
        question: 'How much data covers most reads under the 80/20 rule?', options: ['About 4 GB (the hottest 20%)', 'About 16 GB', 'About 400 MB'], answer: 0 },
      { text: '20% of 20 GB is **4 GB**. Cache servers store keys, pointers, and expiry data per entry.',
        question: 'With a 1.3x overhead factor, how much memory do you need?', options: ['About 5.2 GB', 'About 4 GB', 'About 26 GB'], answer: 0 },
      { text: '4 GB x 1.3 = **5.2 GB**, which fits in one 16 GB node with room to grow.',
        question: 'How many cache nodes should you run?', options: ['Two, so losing one does not send every read to the database', 'One, because the data fits', 'Ten, one per million products, so each node holds its own slice'], answer: 0 },
      { text: 'Two nodes (or one primary and one replica): capacity says one, **availability** says two. If the only cache node dies, the database suddenly sees every read, which is the classic cache-stampede outage. State both reasons out loud.' },
    ],
    hints: ['Total, hot fraction, overhead, redundancy.'],
    explanation: 'Cache sizing has the same shape as server sizing: compute the need, add overhead, then add redundancy for failure. The redundancy argument is often more important than the capacity one.',
    skills: ['capacity-estimation', 'caching'],
  }),
  fnEx({
    slug: 'servers-needed',
    title: 'Servers with headroom and a spare',
    prompt: 'Export `serversNeeded(peakQps, qpsPerServer, targetUtil)` = `Math.ceil(peakQps / (qpsPerServer * targetUtil)) + 1`.',
    fn: 'serversNeeded',
    cases: [[4630, 1000, 0.7], [34723, 2000, 0.6], [10, 500, 0.7], [7000, 1000, 0.7]].map((args) => ({ args, expect: serversRef(...args) })),
    starter: S('serversNeeded(peakQps, qpsPerServer, targetUtil)'),
    solution: code`
      export function serversNeeded(peakQps, qpsPerServer, targetUtil) {
        return Math.ceil(peakQps / (qpsPerServer * targetUtil)) + 1;
      }
    `,
    hints: ['Usable capacity per server is `qpsPerServer * targetUtil`.'],
    explanation: 'Even a tiny load (10 QPS) gets 2 servers, because one server is a single point of failure. At 7,000 QPS with 700 usable each you need exactly 10, plus one spare.',
    skills: ['capacity-estimation', 'scalability'],
  }),
  fnEx({
    slug: 'in-flight',
    title: 'Little\'s law',
    prompt: 'Export `inFlight(qps, latencyMs)` returning the average number of requests in progress: `qps * latencyMs / 1000`, rounded up.',
    fn: 'inFlight',
    cases: [[2000, 50], [4630, 120], [100, 2000], [35000, 8]].map((args) => ({ args, expect: concurrencyRef(...args) })),
    starter: S('inFlight(qps, latencyMs)'),
    solution: code`
      export function inFlight(qps, latencyMs) {
        return Math.ceil((qps * latencyMs) / 1000);
      }
    `,
    hints: ['Convert milliseconds to seconds before multiplying.'],
    explanation: '100 requests per second that each take 2 seconds keep 200 requests open at once. If a pool only allows 50 connections, requests queue and latency climbs further: that feedback loop is why timeouts matter.',
    skills: ['capacity-estimation'],
  }),
  fnEx({
    slug: 'cache-memory',
    title: 'Cache memory for the hot set',
    prompt: 'Export `cacheMemory(items, bytesPerItem, hotFraction, overhead)`. Hot items are `Math.ceil(items * hotFraction)`. Bytes are `Math.ceil(hotItems * bytesPerItem * overhead)`. Return `{ bytes, gb }` with `gb` rounded to one decimal.',
    fn: 'cacheMemory',
    cases: [[10_000_000, 2000, 0.2, 1.3], [500_000_000, 500, 0.1, 1.5], [1234, 100, 0.33, 1.2]].map((args) => ({ args, expect: cacheRef(...args) })),
    starter: S('cacheMemory(items, bytesPerItem, hotFraction, overhead)'),
    solution: code`
      export function cacheMemory(items, bytesPerItem, hotFraction, overhead) {
        const hotItems = Math.ceil(items * hotFraction);
        const bytes = Math.ceil(hotItems * bytesPerItem * overhead);
        return { bytes, gb: Math.round((bytes / 1e9) * 10) / 10 };
      }
    `,
    hints: ['Round hot items up first; you cannot cache a fraction of an item.'],
    explanation: '50M hot items at 500 bytes with 1.5x overhead is 37.5 GB, more than one typical cache node. The calculation tells you to shard the cache, before anyone asks.',
    skills: ['capacity-estimation', 'caching'],
  }),
  fnEx({
    slug: 'shard-count',
    title: 'Shards and the binding constraint',
    prompt: "Export `shardCount(totalBytes, bytesPerShard, writeQps, writeQpsPerShard)`. Compute shards needed for storage and for writes (each rounded up). Return `{ shards, boundBy }` where `shards` is the larger, and `boundBy` is `'writes'` if the write count is strictly larger, otherwise `'storage'`.",
    fn: 'shardCount',
    cases: [[54_750_000_000_000, 4_000_000_000_000, 600, 2000], [1_000_000_000_000, 2_000_000_000_000, 125_000, 10_000], [4e12, 2e12, 4000, 2000]].map((args) => ({ args, expect: shardRef(...args) })),
    starter: S('shardCount(totalBytes, bytesPerShard, writeQps, writeQpsPerShard)'),
    solution: code`
      export function shardCount(totalBytes, bytesPerShard, writeQps, writeQpsPerShard) {
        const byStorage = Math.ceil(totalBytes / bytesPerShard);
        const byWrites = Math.ceil(writeQps / writeQpsPerShard);
        return { shards: Math.max(byStorage, byWrites), boundBy: byWrites > byStorage ? 'writes' : 'storage' };
      }
    `,
    hints: ['Compute both counts, then compare.', "Use `Math.ceil` for both `totalBytes / bytesPerShard` and `writeQps / writeQpsPerShard`. On a tie, `boundBy` is `'storage'`."],
    explanation: 'A location-tracking system with 125k writes per second and only 1 TB of data needs 13 shards for writes but 1 for storage. Naming the binding constraint tells the interviewer you know which resource you are actually scaling.',
    skills: ['capacity-estimation', 'partitioning'],
    reviewOf: ref(M, 'capacity-planning', 'plan-capacity'),
  }),
  fnEx({
    slug: 'fanout-rate',
    title: 'Notification fan-out rate',
    prompt: 'Export `fanoutRate(eventsPerSec, recipientsPerEvent, optInRate, batchSize)`. Deliveries per second are `Math.ceil(eventsPerSec * recipientsPerEvent * optInRate)`. Messages to the push provider are batched, so `batchesPerSec = Math.ceil(deliveriesPerSec / batchSize)`. Return `{ deliveriesPerSec, batchesPerSec }`.',
    fn: 'fanoutRate',
    cases: [[50, 2000, 0.4, 500], [3, 1_000_000, 0.1, 1000], [1000, 3, 1, 100]].map((args) => ({ args, expect: fanoutRef(...args) })),
    starter: S('fanoutRate(eventsPerSec, recipientsPerEvent, optInRate, batchSize)'),
    solution: code`
      export function fanoutRate(eventsPerSec, recipientsPerEvent, optInRate, batchSize) {
        const deliveriesPerSec = Math.ceil(eventsPerSec * recipientsPerEvent * optInRate);
        return { deliveriesPerSec, batchesPerSec: Math.ceil(deliveriesPerSec / batchSize) };
      }
    `,
    hints: ['Fan-out multiplies: events times recipients times the share who opted in.'],
    explanation: 'Three events per second sounds tiny until each reaches a million followers: that is 300,000 deliveries per second. Fan-out is the number that makes notification systems hard, so it belongs in the estimate.',
    skills: ['capacity-estimation'],
  }),
  parsonsEx({
    slug: 'parsons-pool-size',
    title: 'Size a connection pool',
    prompt: 'Arrange the lines into `poolPerServer(peakQps, dbLatencyMs, servers)`: total in-flight DB queries by Little\'s law, split across servers, with 50% headroom, rounded up.',
    lines: [
      'function poolPerServer(peakQps, dbLatencyMs, servers) {',
      '  const inFlight = peakQps * dbLatencyMs / 1000;',
      '  const perServer = inFlight / servers;',
      '  return Math.ceil(perServer * 1.5);',
      '}',
    ],
    distractors: ['  const inFlight = peakQps * dbLatencyMs;'],
    hints: ['Latency is in milliseconds; throughput is per second.'],
    explanation: 'Little\'s law gives total concurrent queries, dividing by servers gives each server\'s share, and headroom covers bursts. The distractor forgets to convert milliseconds, producing a pool 1,000 times too large.',
  }),
  spotEx({
    slug: 'spot-utilization',
    title: 'Too few servers',
    prompt: '`serversNeeded(7000, 1000, 0.7)` should be 11 (10 to carry peak at 70%, plus a spare), but it returns 6. Click the buggy line.',
    code: code`
      function serversNeeded(peakQps, qpsPerServer, targetUtil) {
        const usable = qpsPerServer / targetUtil;
        const forPeak = Math.ceil(peakQps / usable);
        return forPeak + 1;
      }`,
    bugLines: [2],
    hints: ['Should usable capacity be more or less than the benchmark number?'],
    explanation: 'Line 2 divides by the utilization, inflating each server to 1,428 QPS of "usable" capacity. Usable capacity must be smaller than the benchmark: `qpsPerServer * targetUtil` gives 700, and the result becomes 10 + 1.',
    skills: ['capacity-estimation', 'debugging'],
  }),
  matchEx({
    slug: 'match-reference-sizes',
    title: 'Reference sizes',
    prompt: 'Match each item with a reasonable size to assume in an interview.',
    pairs: [
      ['A short text post with metadata', 'About 1 KB'],
      ['A compressed phone photo', 'About 2 MB'],
      ['A minute of 1080p video', 'About 100 MB'],
      ['A GPS location update', 'About 100 bytes'],
      ['A user profile row', 'About 500 bytes to a few KB'],
    ],
    hints: ['Text is tiny, media is large, coordinates are tinier still.'],
    explanation: 'Having default sizes ready keeps estimates fast. State them as assumptions; the interviewer cares that the order of magnitude is right, not the exact byte.',
  }),
  outputEx({
    slug: 'output-binding',
    title: 'Which constraint binds?',
    code: code`
      const plans = [
        { name: 'chat', bytes: 9e12, perShard: 2e12, writes: 4000, writesPerShard: 5000 },
        { name: 'gps', bytes: 1e12, perShard: 2e12, writes: 125000, writesPerShard: 10000 },
      ];
      for (const p of plans) {
        const s = Math.ceil(p.bytes / p.perShard);
        const w = Math.ceil(p.writes / p.writesPerShard);
        console.log(p.name, Math.max(s, w), w > s ? 'writes' : 'storage');
      }`,
    hints: ['Compute both counts for each plan before comparing.'],
    explanation: 'Chat needs 5 shards for storage and 1 for writes, so storage binds. GPS needs 1 for storage but 13 for writes, so writes bind. Same formula, opposite answers, which is why you compute both.',
    skills: ['capacity-estimation', 'partitioning'],
  }),
  codeEx({
    slug: 'plan-capacity',
    title: 'Challenge: a capacity plan',
    difficulty: 3,
    prompt:
      'Export `planCapacity(load, limits)`.\n\n' +
      '`load`: `{ peakQps, latencyMs, writeQps, storageBytes, hotBytes }`.\n' +
      '`limits`: `{ qpsPerServer, targetUtil, threadsPerServer, cacheNodeBytes, shardBytes, writeQpsPerShard }`.\n\n' +
      'Return `{ inFlight, appServers, cacheNodes, shards, shardBoundBy }`:\n' +
      '- `inFlight` = `Math.ceil(peakQps * latencyMs / 1000)`\n' +
      '- `appServers` = the larger of `Math.ceil(peakQps / (qpsPerServer * targetUtil))` and `Math.ceil(inFlight / threadsPerServer)`, **plus 1**\n' +
      '- `cacheNodes` = `Math.ceil(hotBytes / cacheNodeBytes)`, but at least 2 when `hotBytes > 0` (0 when there is no hot data)\n' +
      "- `shards` / `shardBoundBy` as in `shardCount`: the larger of the storage and write counts, `'writes'` only when strictly larger",
    starter: S('planCapacity(load, limits)'),
    solution: code`
      export function planCapacity(load, limits) {
        const inFlight = Math.ceil((load.peakQps * load.latencyMs) / 1000);
        const byQps = Math.ceil(load.peakQps / (limits.qpsPerServer * limits.targetUtil));
        const byThreads = Math.ceil(inFlight / limits.threadsPerServer);
        const appServers = Math.max(byQps, byThreads) + 1;
        const cacheNodes = load.hotBytes > 0 ? Math.max(2, Math.ceil(load.hotBytes / limits.cacheNodeBytes)) : 0;
        const byStorage = Math.ceil(load.storageBytes / limits.shardBytes);
        const byWrites = Math.ceil(load.writeQps / limits.writeQpsPerShard);
        return {
          inFlight,
          appServers,
          cacheNodes,
          shards: Math.max(byStorage, byWrites),
          shardBoundBy: byWrites > byStorage ? 'writes' : 'storage',
        };
      }
    `,
    tests: [
      t('qps-bound app tier', `${has('planCapacity')}
        const r = mod.planCapacity({ peakQps: 4630, latencyMs: 80, writeQps: 30, storageBytes: 438e9, hotBytes: 5.2e9 },
          { qpsPerServer: 1000, targetUtil: 0.7, threadsPerServer: 200, cacheNodeBytes: 16e9, shardBytes: 2e12, writeQpsPerShard: 2000 });
        assert.deepStrictEqual(r, { inFlight: 371, appServers: 8, cacheNodes: 2, shards: 1, shardBoundBy: 'storage' });`),
      t('thread-bound app tier with a slow dependency', `${has('planCapacity')}
        const r = mod.planCapacity({ peakQps: 4630, latencyMs: 1500, writeQps: 125000, storageBytes: 1e12, hotBytes: 40e9 },
          { qpsPerServer: 1000, targetUtil: 0.7, threadsPerServer: 200, cacheNodeBytes: 16e9, shardBytes: 2e12, writeQpsPerShard: 10000 });
        assert.equal(r.inFlight, 6945);
        assert.equal(r.appServers, 36, 'ceil(6945 / 200) = 35 servers for threads, plus a spare');
        assert.equal(r.cacheNodes, 3);
        assert.equal(r.shards, 13);
        assert.equal(r.shardBoundBy, 'writes');`),
      t('no hot data means no cache', `${has('planCapacity')}
        const r = mod.planCapacity({ peakQps: 10, latencyMs: 10, writeQps: 1, storageBytes: 1, hotBytes: 0 },
          { qpsPerServer: 1000, targetUtil: 0.7, threadsPerServer: 200, cacheNodeBytes: 16e9, shardBytes: 2e12, writeQpsPerShard: 2000 });
        assert.deepStrictEqual(r, { inFlight: 1, appServers: 2, cacheNodes: 0, shards: 1, shardBoundBy: 'storage' });`),
    ],
    hints: ['Compute in-flight requests first; the app tier needs it.', 'The app tier is bound by whichever is larger: CPU (QPS) or threads (in-flight).', 'Redundancy rules: +1 app server, at least 2 cache nodes.'],
    explanation: 'The second test is the interesting one: with a 1.5-second dependency, threads run out long before CPU does, so the app tier needs 36 servers instead of 8. That is Little\'s law turning a latency problem into a capacity problem, and why the fix is often a timeout or async call rather than more servers.',
    skills: ['capacity-estimation', 'scalability'],
  }),
]);

export default module_(M, 'Estimation Drills', [trafficStorage, capacityPlanning]);
