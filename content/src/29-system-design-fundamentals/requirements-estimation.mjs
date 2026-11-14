import { lesson, module_, codeEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { P, t, starter, drills } from './_sd.mjs';

const M = P('requirements-estimation');

// ---------- Lesson: requirements ----------

const requirements = lesson(
  'requirements',
  'Requirements and Read/Write Ratios',
  `
## Start with what the system must do, and how well

Every system design starts with two lists:

1. **Functional requirements** say *what* the system does: "users can shorten a URL", "a follower sees new posts in their feed", "an admin can export invoices".
2. **Non-functional requirements** say *how well* it does it, and they always carry a number: "p99 redirect latency under 50 ms", "99.9% monthly availability", "keep 5 years of data", "handle 3x the average load at peak".

A requirement without a number ("fast", "scalable", "reliable") is a wish. You cannot test a wish, and you cannot size servers for one. Part of design work is turning wishes into **targets**.

The second thing to learn early is the **shape of the traffic**. The single most useful number is the **read/write ratio**. A URL shortener might see 100 redirects (reads) for every link created (write). A logging pipeline is the opposite: almost all writes. Read-heavy systems scale with caches and read replicas (module 2). Write-heavy systems need partitioning and queues (modules 3 and 4).

You already have the tools to measure this. In **Arrays & Objects** you grouped records with \`reduce\` into a lookup object; in **SQL & Data Modeling** you did the same with \`GROUP BY\` and \`COUNT(*)\`. A request log is just records to group. In this course the log is an in-memory array standing in for real access logs, a simulation, but the counting code is exactly what you would run over a real log export.

\`\`\`js
const READS = new Set(['GET', 'HEAD']);
function readWriteCounts(log) {
  return log.reduce(
    (acc, req) => {
      if (READS.has(req.method)) acc.reads++;
      else acc.writes++;
      return acc;
    },
    { reads: 0, writes: 0 }
  );
}
readWriteCounts([{ method: 'GET' }, { method: 'GET' }, { method: 'POST' }]);
// { reads: 2, writes: 1 } -> a 2:1 read/write ratio
\`\`\`

Line by line: the \`Set\` defines which HTTP methods count as reads (the safe methods from **HTTP & REST**). \`reduce\` starts from \`{ reads: 0, writes: 0 }\` and bumps one counter per request. The result tells you which way the system leans.

### Peak versus average

Traffic is never flat. Lunchtime, evenings, and product launches create **peaks** several times the daily average. You size for the peak, not the average: \`peakFactor = peakQps / averageQps\`. A common rule of thumb when you have no data is a peak factor of 2 to 3, plus **headroom** (spare capacity) so one failed server does not tip the rest over.

### Common mistakes

- Writing non-functional requirements without numbers ("should be fast").
- Sizing for average load and falling over at the daily peak.
- Counting every request as equal: one write that fans out to 1,000 feeds costs more than 1,000 cached reads.
- Measuring the ratio over the whole system when one hot endpoint dominates. Break it down per endpoint.
`,
  [
    quiz({
      slug: 'quiz-functional-vs-nonfunctional',
      prompt: 'Which of these is a **non-functional** requirement for a URL shortener?',
      options: [
        '95% of redirects complete in under 30 ms',
        'Users can create a short link for any URL',
        'Visiting a short link redirects to the original URL',
        'Users can delete links they created',
      ],
      answer: 0,
      hints: ['Non-functional requirements describe how well, and usually carry a number.'],
      explanation:
        'Creating, following and deleting links are things the system does: functional requirements. "95% of redirects under 30 ms" is a quality target with a measurable number, so it is non-functional. It is also what will drive design choices like a redirect cache.',
      skills: ['system-design'],
    }),
    quiz({
      slug: 'quiz-peak-vs-average',
      prompt: 'A service averages 400 requests per second over the day, but its busiest minute runs at 1,200 requests per second. What should you size the servers for?',
      options: [
        'At least 1,200 requests per second, plus headroom',
        '400 requests per second, since that is the average',
        '800 requests per second, the midpoint',
        'Whatever the cloud provider auto-scales to; sizing is unnecessary',
      ],
      answer: 0,
      hints: ['What happens to requests that arrive above capacity?'],
      explanation:
        'Users experience the peak, not the average. If capacity is 400 rps, the busiest minute queues or drops two thirds of its traffic. Size for the peak (a peak factor of 3 here) plus headroom so a lost server or a traffic spike still fits. Auto-scaling helps but reacts in minutes, so you still need a baseline.',
      skills: ['capacity-estimation'],
    }),
    quiz({
      slug: 'quiz-read-heavy',
      prompt: 'You measure a 200:1 read/write ratio on a product catalog. Which design direction does that number most directly suggest?',
      options: [
        'Add a cache and read replicas',
        'Partition the database by product id to spread writes',
        'Put every write on a queue so the database is never blocked',
        'Switch from SQL to a write-optimized log store',
      ],
      answer: 0,
      hints: ['Where is almost all of the work happening?'],
      explanation:
        'With 200 reads per write, the reads dominate the load, and the data changes rarely, so cached copies stay fresh for a long time. Caches and read replicas (module 2) multiply read capacity. Partitioning and queues are tools for write-heavy loads, which this is not.',
      skills: ['system-design', 'scalability'],
    }),
    outputEx({
      slug: 'output-ratio-trace',
      code: code`
        const log = [
          { method: 'GET', path: '/p/1' },
          { method: 'GET', path: '/p/2' },
          { method: 'POST', path: '/p' },
          { method: 'HEAD', path: '/p/1' },
          { method: 'GET', path: '/p/1' },
          { method: 'DELETE', path: '/p/2' },
        ];
        const READS = new Set(['GET', 'HEAD']);
        const c = log.reduce((acc, r) => {
          acc[READS.has(r.method) ? 'reads' : 'writes']++;
          return acc;
        }, { reads: 0, writes: 0 });
        console.log(c.reads, c.writes);
        console.log((c.reads / c.writes).toFixed(1) + ':1');
      `,
      hints: ['HEAD counts as a read; DELETE counts as a write.'],
      explanation:
        'GET, GET, HEAD and GET are four reads; POST and DELETE are two writes. 4 / 2 = 2, printed with one decimal as 2.0:1. This is the same reduce-into-counters pattern from Arrays & Objects, applied to a request log.',
      skills: ['data-transformation'],
    }),
    ...drills(
      [
        {
          slug: 'split-requirements',
          title: 'Separate functional from non-functional requirements',
          prompt: code`
            A requirements list is an array of \`{ id, text, metric }\`. A requirement is **non-functional** when it has a \`metric\` object (\`{ name, target }\`), and **functional** when \`metric\` is missing or \`null\`.
            Export \`splitRequirements(reqs)\` returning \`{ functional: [ids], nonFunctional: [ids] }\`, keeping input order.
            Also export \`vagueRequirements(reqs)\` returning the ids of requirements whose text contains (case-insensitive) one of the words "fast", "scalable" or "reliable" but which have **no** metric: wishes that still need a number.
          `,
          starter: 'export function splitRequirements(reqs) {\n  // your code here\n}\n\nexport function vagueRequirements(reqs) {\n  // your code here\n}\n',
          sol: code`
            export function splitRequirements(reqs) {
              const out = { functional: [], nonFunctional: [] };
              for (const r of reqs) (r.metric ? out.nonFunctional : out.functional).push(r.id);
              return out;
            }

            export function vagueRequirements(reqs) {
              return reqs.filter((r) => !r.metric && /fast|scalable|reliable/i.test(r.text)).map((r) => r.id);
            }
          `,
          tests: [
            t('splits by metric', "assert.equal(typeof mod.splitRequirements, 'function', 'export splitRequirements'); const reqs = [{ id: 'r1', text: 'Users can shorten a URL' }, { id: 'r2', text: 'Redirects are fast', metric: { name: 'p95Ms', target: 30 } }, { id: 'r3', text: 'Links can expire', metric: null }, { id: 'r4', text: 'Available', metric: { name: 'availability', target: 0.999 } }]; assert.deepStrictEqual(mod.splitRequirements(reqs), { functional: ['r1', 'r3'], nonFunctional: ['r2', 'r4'] });"),
            t('finds vague wishes', "assert.equal(typeof mod.vagueRequirements, 'function', 'export vagueRequirements'); const reqs = [{ id: 'a', text: 'The API must be FAST' }, { id: 'b', text: 'Fast redirects', metric: { name: 'p95Ms', target: 30 } }, { id: 'c', text: 'Highly Scalable storage' }, { id: 'd', text: 'Users can log in' }, { id: 'e', text: 'Reliable delivery of emails' }]; assert.deepStrictEqual(mod.vagueRequirements(reqs), ['a', 'c', 'e']);"),
            t('empty list', "assert.deepStrictEqual(mod.splitRequirements([]), { functional: [], nonFunctional: [] }); assert.deepStrictEqual(mod.vagueRequirements([]), []);"),
          ],
          hints: ['A truthy `metric` means non-functional.', 'A case-insensitive regex with alternation handles the three words.'],
          why: 'The split is mechanical once requirements are written as data, which is the point: a non-functional requirement is only real when it carries a measurable metric. Flagging vague words without a metric gives a review checklist of wishes that still need a target before anyone can size a system for them.',
          skills: ['system-design'],
        },
        {
          slug: 'read-write-ratio',
          title: 'Read/write ratio from a request log',
          prompt: code`
            Export \`readWriteRatio(log)\`. Each entry is \`{ method, path }\`. GET and HEAD are reads; POST, PUT, PATCH and DELETE are writes; ignore any other method (such as OPTIONS).
            Return \`{ reads, writes, ratio }\` where \`ratio\` is reads per write rounded to one decimal place as a number (\`Math.round(x * 10) / 10\`), or \`null\` when there are no writes.
          `,
          starter: starter('readWriteRatio(log)'),
          sol: code`
            const READS = new Set(['GET', 'HEAD']);
            const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
            export function readWriteRatio(log) {
              let reads = 0;
              let writes = 0;
              for (const { method } of log) {
                if (READS.has(method)) reads++;
                else if (WRITES.has(method)) writes++;
              }
              return { reads, writes, ratio: writes === 0 ? null : Math.round((reads / writes) * 10) / 10 };
            }
          `,
          tests: [
            t('counts and ratio', "assert.equal(typeof mod.readWriteRatio, 'function', 'export readWriteRatio'); const log = [{ method: 'GET' }, { method: 'GET' }, { method: 'HEAD' }, { method: 'POST' }, { method: 'GET' }, { method: 'PATCH' }, { method: 'GET' }]; assert.deepStrictEqual(mod.readWriteRatio(log), { reads: 5, writes: 2, ratio: 2.5 });"),
            t('ignores OPTIONS and rounds', "const log = [{ method: 'OPTIONS' }, { method: 'GET' }, { method: 'GET' }, { method: 'GET' }, { method: 'GET' }, { method: 'PUT' }, { method: 'DELETE' }, { method: 'POST' }]; assert.deepStrictEqual(mod.readWriteRatio(log), { reads: 4, writes: 3, ratio: 1.3 });"),
            t('no writes gives null', "assert.deepStrictEqual(mod.readWriteRatio([{ method: 'GET' }]), { reads: 1, writes: 0, ratio: null }); assert.deepStrictEqual(mod.readWriteRatio([]), { reads: 0, writes: 0, ratio: null });"),
          ],
          hints: ['Two Sets make the classification explicit, and an unknown method falls through both.', 'Guard the division when writes is 0.'],
          why: 'Treating unknown methods as neither read nor write keeps CORS preflights from skewing the ratio. Returning null instead of Infinity for a write-free log makes "no data" explicit, so a dashboard can show "n/a" instead of a meaningless number.',
          skills: ['system-design', 'data-transformation'],
        },
        {
          slug: 'ratio-by-endpoint',
          title: 'Break the ratio down per endpoint',
          prompt: code`
            One hot endpoint can hide behind a system-wide average. Export \`ratioByEndpoint(log)\` returning an object keyed by \`path\`, each value \`{ reads, writes }\` (GET/HEAD are reads, everything else is a write).
            This is the grouping-into-a-lookup-object pattern from **Arrays & Objects** (\`acc[key] ??= ...\`), or \`GROUP BY path\` from **SQL & Data Modeling**.
            Also export \`writeHotspots(log, minWrites)\` returning the paths with at least \`minWrites\` writes, sorted by writes descending, ties broken by path ascending.
          `,
          starter: 'export function ratioByEndpoint(log) {\n  // your code here\n}\n\nexport function writeHotspots(log, minWrites) {\n  // your code here\n}\n',
          sol: code`
            export function ratioByEndpoint(log) {
              const out = {};
              for (const { method, path } of log) {
                out[path] ??= { reads: 0, writes: 0 };
                if (method === 'GET' || method === 'HEAD') out[path].reads++;
                else out[path].writes++;
              }
              return out;
            }

            export function writeHotspots(log, minWrites) {
              return Object.entries(ratioByEndpoint(log))
                .filter(([, c]) => c.writes >= minWrites)
                .sort((a, b) => b[1].writes - a[1].writes || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
                .map(([path]) => path);
            }
          `,
          tests: [
            t('groups per path', "assert.equal(typeof mod.ratioByEndpoint, 'function', 'export ratioByEndpoint'); const log = [{ method: 'GET', path: '/feed' }, { method: 'POST', path: '/posts' }, { method: 'GET', path: '/feed' }, { method: 'HEAD', path: '/posts' }, { method: 'PUT', path: '/me' }]; assert.deepStrictEqual(mod.ratioByEndpoint(log), { '/feed': { reads: 2, writes: 0 }, '/posts': { reads: 1, writes: 1 }, '/me': { reads: 0, writes: 1 } });"),
            t('write hotspots sorted', "assert.equal(typeof mod.writeHotspots, 'function', 'export writeHotspots'); const w = (path) => ({ method: 'POST', path }); const log = [w('/b'), w('/a'), w('/c'), w('/c'), w('/c'), w('/a'), w('/b'), { method: 'GET', path: '/d' }, w('/e')]; assert.deepStrictEqual(mod.writeHotspots(log, 2), ['/c', '/a', '/b']); assert.deepStrictEqual(mod.writeHotspots(log, 4), []);"),
          ],
          hints: ['`out[path] ??= { reads: 0, writes: 0 }` creates the bucket on first sight.', 'Reuse ratioByEndpoint inside writeHotspots, then filter and sort the entries.'],
          why: 'A system can be 50:1 read-heavy overall while one endpoint (say, view counters) is all writes. Per-endpoint numbers tell you which component needs a cache and which needs a write path designed for volume. The code is ordinary grouping; the design value is in looking at the breakdown.',
          skills: ['data-transformation', 'system-design'],
        },
        {
          slug: 'peak-qps',
          title: 'Peak QPS from request timestamps',
          prompt: code`
            Export \`peakQps(timestampsMs)\`. Each timestamp is milliseconds since the start of the log. Bucket requests into whole seconds (\`Math.floor(ms / 1000)\`) and return \`{ peak, peakSecond, average }\`:
            - \`peak\`: the most requests in any one second; \`peakSecond\`: the earliest second with that count.
            - \`average\`: total requests divided by the number of seconds from second 0 through the last second seen (inclusive), rounded to 2 decimals (\`Math.round(x * 100) / 100\`). Empty seconds count toward the average.
            For an empty log return \`{ peak: 0, peakSecond: null, average: 0 }\`.
          `,
          starter: starter('peakQps(timestampsMs)'),
          sol: code`
            export function peakQps(timestampsMs) {
              if (timestampsMs.length === 0) return { peak: 0, peakSecond: null, average: 0 };
              const counts = new Map();
              let last = 0;
              for (const ms of timestampsMs) {
                const s = Math.floor(ms / 1000);
                counts.set(s, (counts.get(s) ?? 0) + 1);
                if (s > last) last = s;
              }
              let peak = 0;
              let peakSecond = null;
              for (const [s, c] of counts) {
                if (c > peak || (c === peak && s < peakSecond)) {
                  peak = c;
                  peakSecond = s;
                }
              }
              const average = Math.round((timestampsMs.length / (last + 1)) * 100) / 100;
              return { peak, peakSecond, average };
            }
          `,
          tests: [
            t('finds the busiest second', "assert.equal(typeof mod.peakQps, 'function', 'export peakQps'); assert.deepStrictEqual(mod.peakQps([10, 900, 1500, 2100, 2200, 2300, 2999, 3500]), { peak: 4, peakSecond: 2, average: 2 });"),
            t('empty seconds lower the average', "assert.deepStrictEqual(mod.peakQps([0, 1, 2, 9000]), { peak: 3, peakSecond: 0, average: 0.4 });"),
            t('ties pick the earliest second, unsorted input', "assert.deepStrictEqual(mod.peakQps([5100, 5200, 1100, 1300, 2500]), { peak: 2, peakSecond: 1, average: 0.83 });"),
            t('empty log', "assert.deepStrictEqual(mod.peakQps([]), { peak: 0, peakSecond: null, average: 0 });"),
          ],
          hints: ['Count per `Math.floor(ms / 1000)` in a Map.', 'The window length is lastSecond + 1, because second 0 is included.'],
          why: 'Bucketing by second turns a stream of timestamps into a load curve, and its maximum is the number you size servers for. Counting empty seconds in the average matters: averaging only over busy seconds would hide how spiky the traffic really is, and the peak factor would look smaller than it is.',
          skills: ['capacity-estimation'],
        },
        {
          slug: 'meets-targets',
          title: 'Check measurements against non-functional targets',
          prompt: code`
            Export \`checkTargets(measured, targets)\`. \`measured\` is an object like \`{ p99Ms: 180, availability: 0.9991, errorRate: 0.02 }\`. \`targets\` is an array of \`{ name, max }\` or \`{ name, min }\` (exactly one of the two).
            Return an array of failures \`{ name, target, actual }\` in target order, where \`target\` is the max or min value. A target whose metric is missing from \`measured\` fails with \`actual: null\`. A value equal to its limit passes.
          `,
          starter: starter('checkTargets(measured, targets)'),
          sol: code`
            export function checkTargets(measured, targets) {
              const failures = [];
              for (const tg of targets) {
                const target = 'max' in tg ? tg.max : tg.min;
                const actual = measured[tg.name];
                if (actual === undefined || actual === null) {
                  failures.push({ name: tg.name, target, actual: null });
                } else if ('max' in tg ? actual > tg.max : actual < tg.min) {
                  failures.push({ name: tg.name, target, actual });
                }
              }
              return failures;
            }
          `,
          tests: [
            t('max and min targets', "assert.equal(typeof mod.checkTargets, 'function', 'export checkTargets'); const got = mod.checkTargets({ p99Ms: 250, availability: 0.9991, errorRate: 0.02 }, [{ name: 'p99Ms', max: 200 }, { name: 'availability', min: 0.999 }, { name: 'errorRate', max: 0.01 }]); assert.deepStrictEqual(got, [{ name: 'p99Ms', target: 200, actual: 250 }, { name: 'errorRate', target: 0.01, actual: 0.02 }]);"),
            t('boundary values pass', "assert.deepStrictEqual(mod.checkTargets({ p99Ms: 200, availability: 0.999 }, [{ name: 'p99Ms', max: 200 }, { name: 'availability', min: 0.999 }]), []);"),
            t('missing metric fails', "assert.deepStrictEqual(mod.checkTargets({}, [{ name: 'p95Ms', max: 100 }]), [{ name: 'p95Ms', target: 100, actual: null }]);"),
            t('a zero measurement is not missing', "assert.deepStrictEqual(mod.checkTargets({ errorRate: 0 }, [{ name: 'errorRate', max: 0.01 }]), []);"),
          ],
          hints: ['`\'max\' in tg` tells you which kind of target you have.', 'Check for undefined/null explicitly so that a measured 0 still counts.'],
          why: 'Once non-functional requirements are data with numbers, checking them is a loop, which is how real SLO dashboards and release gates work. Two details carry the design meaning: a missing metric is a failure (you cannot claim a target you do not measure), and a 0 error rate is a real measurement, not a missing one.',
          skills: ['system-design', 'observability'],
        },
        {
          slug: 'traffic-summary',
          title: 'Summarize traffic for a capacity review',
          reviewOf: `${M}/requirements/workload-profile-challenge`,
          prompt: code`
            A team pastes a day of **hourly** totals per endpoint into a capacity review. Export \`trafficSummary(rows)\`, where each row is \`{ hour, path, reads, writes }\` (hour 0-23, possibly several rows per hour).
            Return \`{ totalReads, totalWrites, busiestHour, busiestPath }\`:
            - \`busiestHour\`: the hour with the most reads + writes summed over all paths (earliest hour on ties).
            - \`busiestPath\`: the path with the most reads + writes over the day (alphabetically first on ties).
            For no rows return \`{ totalReads: 0, totalWrites: 0, busiestHour: null, busiestPath: null }\`.
          `,
          starter: starter('trafficSummary(rows)'),
          sol: code`
            export function trafficSummary(rows) {
              let totalReads = 0;
              let totalWrites = 0;
              const byHour = new Map();
              const byPath = new Map();
              for (const { hour, path, reads, writes } of rows) {
                totalReads += reads;
                totalWrites += writes;
                byHour.set(hour, (byHour.get(hour) ?? 0) + reads + writes);
                byPath.set(path, (byPath.get(path) ?? 0) + reads + writes);
              }
              const best = (map, better) => {
                let key = null;
                for (const [k, v] of map) if (key === null || v > map.get(key) || (v === map.get(key) && better(k, key))) key = k;
                return key;
              };
              return {
                totalReads,
                totalWrites,
                busiestHour: best(byHour, (a, b) => a < b),
                busiestPath: best(byPath, (a, b) => a < b),
              };
            }
          `,
          tests: [
            t('totals and busiest', "assert.equal(typeof mod.trafficSummary, 'function', 'export trafficSummary'); const rows = [{ hour: 9, path: '/feed', reads: 500, writes: 0 }, { hour: 9, path: '/posts', reads: 50, writes: 40 }, { hour: 20, path: '/feed', reads: 600, writes: 0 }, { hour: 20, path: '/posts', reads: 10, writes: 5 }]; assert.deepStrictEqual(mod.trafficSummary(rows), { totalReads: 1160, totalWrites: 45, busiestHour: 20, busiestPath: '/feed' });"),
            t('ties', "const rows = [{ hour: 5, path: '/b', reads: 10, writes: 0 }, { hour: 3, path: '/a', reads: 5, writes: 5 }]; assert.deepStrictEqual(mod.trafficSummary(rows), { totalReads: 15, totalWrites: 5, busiestHour: 3, busiestPath: '/a' });"),
            t('empty', "assert.deepStrictEqual(mod.trafficSummary([]), { totalReads: 0, totalWrites: 0, busiestHour: null, busiestPath: null });"),
          ],
          hints: ['Two Maps: one keyed by hour, one by path.', 'Scan each Map for the max, comparing keys on ties.'],
          why: 'This works on pre-aggregated hourly rows, the shape you get from a metrics system or a SQL GROUP BY, instead of raw timestamps. It practices the same workload questions as the challenge (where is the load, and when) from a different data source, and shows that the analysis does not depend on having raw logs.',
          skills: ['capacity-estimation', 'data-transformation'],
        },
      ],
      ['system-design']
    ),
    writtenEx({
      slug: 'review-requirements-doc',
      title: 'Review a requirements section',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'capacity-estimation'],
      prompt: code`
        A teammate wrote this requirements section for a new **photo-sharing** service and asked for review before design starts:

        > **Requirements**
        > 1. Users can upload photos and see a feed of photos from people they follow.
        > 2. The system must be fast and scalable.
        > 3. It must be highly available.
        > 4. We expect about 2 million daily active users; each views about 50 photos a day and uploads about 1.
        > 5. Photos must never be lost.

        Write review comments. For each problem, say what is missing and propose a concrete, testable replacement. Use the traffic numbers to say what kind of workload this is.
      `,
      starter: 'Findings:\n\nProposed targets:\n\nWorkload shape:\n',
      solution: code`
        Findings:
        - (2) "Fast and scalable" has no number. Replace with latency targets per operation, e.g. "feed loads in under 300 ms at p95; uploads acknowledge in under 2 s at p95 for photos up to 10 MB".
        - (3) "Highly available" needs a number and a window: "99.9% of feed requests succeed per 30-day window" (about 43 minutes of budget a month). Uploads may get a different target.
        - (5) "Never lost" should become a durability target: "a photo acknowledged to the user survives any single-zone failure; 99.999999999% annual object durability", which drives replication and when we acknowledge an upload.
        - (1) is fine as functional scope, but it should list what is out of scope (comments, likes, video) and whether the feed is chronological.
        - Missing: peak traffic, retention, maximum photo size, and growth.

        Workload shape: 2M DAU x 50 views = 100M reads/day, about 1,160 reads/s average; 2M uploads/day, about 23 writes/s. That is a 50:1 read-heavy system, so the design should lean on CDN and caching for photo bytes and on a precomputed or cached feed. With a peak factor of 3, plan for about 3,500 reads/s. Storage: 2M photos/day x ~2 MB is ~4 TB/day before replication, so storage growth, not QPS, is the dominant cost.
      `,
      rubric: [
        { id: 'numbers-for-nfrs', label: 'Rewrites "fast and scalable" as specific latency targets with a percentile and an operation.' },
        { id: 'availability-window', label: 'Gives availability a percentage and a measurement window (and ideally the resulting downtime budget).' },
        { id: 'durability', label: 'Turns "never lost" into a durability requirement that affects replication or when uploads are acknowledged.' },
        { id: 'ratio-from-numbers', label: 'Computes reads and writes per day or per second from the DAU numbers and names the roughly 50:1 read-heavy ratio.' },
        { id: 'missing-inputs', label: 'Lists missing inputs such as peak factor, photo size, retention, growth, or out-of-scope features.' },
      ],
      hints: ['Underline every adjective that has no number next to it.', 'Multiply DAU by actions per user, then divide by 86,400.'],
      explanation:
        'A requirements review is mostly about converting adjectives into measurable targets, because those numbers decide the architecture. Here the traffic numbers alone reveal a read-heavy workload (pointing to caching and a CDN) and a large storage growth rate (pointing to object storage), before any boxes are drawn.',
    }),
    codeEx({
      slug: 'workload-profile-challenge',
      title: 'Challenge: profile a workload from a raw log',
      difficulty: 3,
      prompt: code`
        Export \`workloadProfile(log)\`. Each entry is \`{ ms, method, path }\` (\`ms\` since the start of the log, not necessarily sorted). GET and HEAD are reads; POST, PUT, PATCH and DELETE are writes; other methods are ignored entirely (they do not count toward any number below).
        Return:
        - \`reads\`, \`writes\`: counts.
        - \`readsPerWrite\`: reads / writes rounded to 1 decimal, or \`null\` with no writes.
        - \`kind\`: \`'read-heavy'\` when readsPerWrite >= 10 or there are reads but no writes; \`'write-heavy'\` when writes > reads; otherwise \`'balanced'\`. An empty (or all-ignored) log is \`'balanced'\`.
        - \`peakQps\`: the most counted requests in any whole second (\`Math.floor(ms / 1000)\`).
        - \`avgQps\`: counted requests / (last counted second + 1), rounded to 2 decimals.
        - \`peakFactor\`: peakQps / avgQps (unrounded avg) rounded to 1 decimal, or \`null\` when nothing was counted.
        - \`topWritePath\`: the path with the most writes (alphabetical on ties), or \`null\` with no writes.

        This combines the per-endpoint grouping and the per-second bucketing from earlier in this lesson.
      `,
      starter: starter('workloadProfile(log)'),
      solution: code`
        const READS = new Set(['GET', 'HEAD']);
        const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
        const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

        export function workloadProfile(log) {
          let reads = 0;
          let writes = 0;
          let last = -1;
          const perSecond = new Map();
          const writesByPath = new Map();
          for (const { ms, method, path } of log) {
            const isRead = READS.has(method);
            if (!isRead && !WRITES.has(method)) continue;
            if (isRead) reads++;
            else {
              writes++;
              writesByPath.set(path, (writesByPath.get(path) ?? 0) + 1);
            }
            const s = Math.floor(ms / 1000);
            perSecond.set(s, (perSecond.get(s) ?? 0) + 1);
            if (s > last) last = s;
          }
          const counted = reads + writes;
          const readsPerWrite = writes === 0 ? null : round(reads / writes, 1);
          let kind = 'balanced';
          if ((writes === 0 && reads > 0) || (readsPerWrite !== null && readsPerWrite >= 10)) kind = 'read-heavy';
          else if (writes > reads) kind = 'write-heavy';
          const peakQps = Math.max(0, ...perSecond.values());
          const avg = counted === 0 ? 0 : counted / (last + 1);
          let topWritePath = null;
          for (const [p, n] of writesByPath) {
            if (topWritePath === null || n > writesByPath.get(topWritePath) || (n === writesByPath.get(topWritePath) && p < topWritePath)) topWritePath = p;
          }
          return {
            reads,
            writes,
            readsPerWrite,
            kind,
            peakQps,
            avgQps: round(avg, 2),
            peakFactor: counted === 0 ? null : round(peakQps / avg, 1),
            topWritePath,
          };
        }
      `,
      tests: [
        t('read-heavy profile', "assert.equal(typeof mod.workloadProfile, 'function', 'export workloadProfile'); const log = []; for (let i = 0; i < 20; i++) log.push({ ms: i * 100, method: 'GET', path: '/feed' }); log.push({ ms: 3500, method: 'POST', path: '/posts' }); log.push({ ms: 3600, method: 'GET', path: '/feed' }); const r = mod.workloadProfile(log); assert.deepStrictEqual(r, { reads: 21, writes: 1, readsPerWrite: 21, kind: 'read-heavy', peakQps: 10, avgQps: 5.5, peakFactor: 1.8, topWritePath: '/posts' });"),
        t('write-heavy, unsorted, top write path tie', "const log = [{ ms: 2500, method: 'POST', path: '/b' }, { ms: 100, method: 'PUT', path: '/a' }, { ms: 200, method: 'POST', path: '/b' }, { ms: 300, method: 'PATCH', path: '/a' }, { ms: 1200, method: 'GET', path: '/a' }]; assert.deepStrictEqual(mod.workloadProfile(log), { reads: 1, writes: 4, readsPerWrite: 0.3, kind: 'write-heavy', peakQps: 3, avgQps: 1.67, peakFactor: 1.8, topWritePath: '/a' });"),
        t('balanced and ignored methods', "const log = [{ ms: 0, method: 'GET', path: '/x' }, { ms: 0, method: 'GET', path: '/x' }, { ms: 1000, method: 'DELETE', path: '/x' }, { ms: 9000, method: 'OPTIONS', path: '/x' }]; assert.deepStrictEqual(mod.workloadProfile(log), { reads: 2, writes: 1, readsPerWrite: 2, kind: 'balanced', peakQps: 2, avgQps: 1.5, peakFactor: 1.3, topWritePath: '/x' });"),
        t('reads only', "assert.deepStrictEqual(mod.workloadProfile([{ ms: 0, method: 'HEAD', path: '/h' }]), { reads: 1, writes: 0, readsPerWrite: null, kind: 'read-heavy', peakQps: 1, avgQps: 1, peakFactor: 1, topWritePath: null });"),
        t('empty and all-ignored', "const e = { reads: 0, writes: 0, readsPerWrite: null, kind: 'balanced', peakQps: 0, avgQps: 0, peakFactor: null, topWritePath: null }; assert.deepStrictEqual(mod.workloadProfile([]), e); assert.deepStrictEqual(mod.workloadProfile([{ ms: 5000, method: 'OPTIONS', path: '/' }]), e);"),
      ],
      hints: [
        'Skip ignored methods at the top of the loop so they never reach any counter or bucket.',
        'Track per-second counts, writes per path, and the last counted second in one pass.',
        'Decide `kind` in order: read-heavy first, then write-heavy, else balanced.',
      ],
      explanation:
        'A workload profile is the first artifact of a design: it says whether to invest in read scaling or write scaling, how spiky the load is, and which endpoint is the write hotspot. The implementation is one pass with a few Maps, the grouping pattern from Arrays & Objects. The subtle parts are consistency rules: ignored methods must be excluded from every number (otherwise a preflight extends the window and lowers the average), and the peak factor must use the unrounded average.',
      skills: ['system-design', 'capacity-estimation'],
    }),
  ]
);

// ---------- Lesson: estimation ----------

const estimation = lesson(
  'estimation',
  'Quick Estimation: Numbers Before Boxes',
  `
## Numbers before boxes

Before drawing a single component, estimate the load. Back-of-envelope math answers "one server or a hundred?", "one database or shards?", "does it fit in memory?" in a few lines. The goal is the right **order of magnitude**, not three significant figures.

The core conversions:

- A day has 86,400 seconds; round to **~100,000 (10^5)** for mental math.
- **QPS from DAU**: \`dau * actionsPerUser / 86400\`, then multiply by a **peak factor** (2-3 if unknown).
- **Storage growth**: \`writesPerDay * bytesPerWrite * days * replicationFactor\`.
- **Bandwidth**: \`qps * bytesPerResponse * 8\` bits per second.
- **Fan-out cost**: one post to a user with F followers becomes F feed inserts when you fan out on write.

\`\`\`js
function estimate({ dau, actionsPerUser, peakFactor, bytesPerAction }) {
  const avgQps = (dau * actionsPerUser) / 86400;
  const peakQps = avgQps * peakFactor;
  const bytesPerDay = dau * actionsPerUser * bytesPerAction;
  return { avgQps: Math.ceil(avgQps), peakQps: Math.ceil(peakQps), gbPerDay: bytesPerDay / 1e9 };
}
estimate({ dau: 10_000_000, actionsPerUser: 5, peakFactor: 3, bytesPerAction: 1000 });
// { avgQps: 579, peakQps: 1737, gbPerDay: 50 }
\`\`\`

Line by line: 10M users times 5 actions is 50M actions per day. Dividing by 86,400 gives about 579 per second on average. A peak factor of 3 turns that into about 1,737 per second, the number servers must survive. 50M actions at 1 KB each is 50 GB per day, about 18 TB per year before replication. We round QPS **up**: capacity estimates should err toward surviving.

### Latency numbers worth knowing

Rough orders of magnitude: reading memory takes ~100 ns, an SSD random read ~100 us, a round trip inside one data center ~0.5 ms, a disk seek ~10 ms, and a round trip across an ocean ~150 ms. The lesson: **network hops and disks dominate**, so a design that makes five sequential cross-region calls cannot meet a 100 ms target, whatever the code does. In **Performance & Caching** you measured the cost of hidden loops in code; here the same habit applies to hops between machines.

### Estimates, not formulas

Most practice here asks for a **number**, not code: you choose the chain of assumptions, type an answer such as \`1700\`, \`1.7k\` or \`2e6\`, and it passes when it is within the stated tolerance of the reference (usually 2-3×, tighter when the chain is fixed). After you answer, the reference chain and **what the number decides** appear. That last line is the point: an estimate that does not change a design choice was not worth the minutes.

### Common mistakes

- Mixing bits and bytes: network links are quoted in **bits** per second, storage in **bytes**. Multiply by 8.
- Mixing 1000 and 1024: pick one (this course uses powers of 1000) and say so.
- Forgetting replication: three copies triple the storage bill.
- Forgetting the peak factor, or applying it to storage (storage grows with totals, not peaks).
- False precision: reporting 1,736.11 QPS from inputs that were guesses.
`,
  [
    quiz({
      slug: 'quiz-latency-order',
      prompt: 'Order these from fastest to slowest: (A) round trip within one data center, (B) reading 1 KB from main memory, (C) round trip from California to Europe, (D) SSD random read.',
      options: ['B, D, A, C', 'B, A, D, C', 'D, B, A, C', 'A, B, D, C'],
      answer: 0,
      hints: ['Memory is nanoseconds; crossing an ocean is bounded by the speed of light.'],
      explanation:
        'Memory reads are around 100 ns or less, an SSD random read is around 100 us, a same-data-center round trip about 0.5 ms, and a transatlantic round trip about 150 ms. Each step is roughly 1,000x or more. Designs that hop across regions per request spend their whole latency budget on the network.',
      skills: ['capacity-estimation'],
    }),
    quiz({
      slug: 'quiz-seconds-per-day',
      prompt: 'A service gets 864 million requests per day. Roughly what is its **average** QPS?',
      options: ['10,000', '1,000', '100,000', '36,000'],
      answer: 0,
      hints: ['A day has 86,400 seconds.'],
      explanation:
        '864,000,000 / 86,400 = 10,000 requests per second on average. Rounding a day to 10^5 seconds gives ~8,640, close enough for a first estimate. Remember to apply a peak factor before sizing.',
      skills: ['capacity-estimation'],
    }),
    quiz({
      slug: 'quiz-fanout-cost',
      prompt: 'A social app fans out on write: each new post is inserted into every follower\'s feed. A celebrity with 20 million followers posts 10 times a day. How many feed inserts does that one account cause per day?',
      options: ['200 million', '20 million', '2 million', '10'],
      answer: 0,
      hints: ['Inserts = posts x followers.'],
      explanation:
        '10 posts x 20,000,000 followers = 200,000,000 inserts per day from one account, about 2,300 per second on average, arriving in bursts after each post. This is why feed systems treat celebrity accounts specially and fan them out on read instead (module 4).',
      skills: ['capacity-estimation', 'system-design'],
    }),
    outputEx({
      slug: 'output-qps-math',
      code: code`
        const dau = 5_000_000;
        const actions = 20;
        const perDay = dau * actions;
        const avg = perDay / 86400;
        console.log(perDay);
        console.log(Math.ceil(avg));
        console.log(Math.ceil(avg * 3));
        console.log(Math.round(perDay / 1e5));
      `,
      hints: ['5M x 20 = 100M.', 'The last line uses the 10^5 seconds-per-day shortcut.'],
      explanation:
        '100,000,000 actions per day divided by 86,400 is 1,157.4, rounded up to 1158. Tripled for the peak it is 3,472.2, rounded up to 3473. The 10^5 shortcut gives 1,000: within 15% of the exact average, good enough for an order-of-magnitude answer.',
      skills: ['capacity-estimation'],
    }),
    outputEx({
      slug: 'output-bits-bytes',
      difficulty: 2,
      code: code`
        const qps = 2000;
        const bytesPerResponse = 50_000;
        const bytesPerSec = qps * bytesPerResponse;
        console.log(bytesPerSec / 1e6 + ' MB/s');
        console.log((bytesPerSec * 8) / 1e6 + ' Mbps');
        console.log((bytesPerSec * 8) / 1e9 + ' Gbps');
        const perDayTB = (bytesPerSec * 86400) / 1e12;
        console.log(perDayTB.toFixed(2) + ' TB/day');
      `,
      hints: ['Multiply bytes by 8 to get bits.', 'Divide by 1e12 for terabytes (powers of 1000).'],
      explanation:
        '2,000 responses of 50 KB is 100 MB/s. Network links are rated in bits: 800 Mbps, or 0.8 Gbps, which already saturates most of a 1 Gbps link. Over a day that is 8.64 TB of egress. Mixing up the factor of 8 between bytes and bits is the classic estimation mistake.',
      skills: ['capacity-estimation'],
    }),
    ...drills(
      [
        {
          slug: 'format-bytes',
          title: 'Human-readable byte counts',
          prompt: code`
            Export \`formatBytes(n)\` using **powers of 1000** and units B, KB, MB, GB, TB, PB.
            Values under 1000 print as a whole number of bytes (\`'512 B'\`). Otherwise pick the largest unit where the value is at least 1 and print it with one decimal (\`'1.5 KB'\`, \`'2.0 GB'\`). Values beyond PB stay in PB (\`'2500.0 PB'\`).
          `,
          starter: starter('formatBytes(n)'),
          sol: code`
            const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
            export function formatBytes(n) {
              if (n < 1000) return Math.round(n) + ' B';
              let i = 0;
              let v = n;
              while (v >= 1000 && i < UNITS.length - 1) {
                v /= 1000;
                i++;
              }
              return v.toFixed(1) + ' ' + UNITS[i];
            }
          `,
          tests: [
            t('small values', "assert.equal(typeof mod.formatBytes, 'function', 'export formatBytes'); assert.equal(mod.formatBytes(0), '0 B'); assert.equal(mod.formatBytes(999), '999 B');"),
            t('units', "assert.equal(mod.formatBytes(1000), '1.0 KB'); assert.equal(mod.formatBytes(1500), '1.5 KB'); assert.equal(mod.formatBytes(2e9), '2.0 GB'); assert.equal(mod.formatBytes(18250000000000), '18.3 TB');"),
            t('caps at PB', "assert.equal(mod.formatBytes(3e15), '3.0 PB'); assert.equal(mod.formatBytes(2.5e18), '2500.0 PB');"),
          ],
          hints: ['Divide by 1000 while the value is at least 1000 and there is a bigger unit.', 'toFixed(1) gives the single decimal.'],
          why: 'Estimates are communicated to humans, and "18.3 TB" is reviewable at a glance where 18250000000000 is not. Committing to powers of 1000 (and saying so) avoids the 2.4% per step drift between KB and KiB that confuses capacity discussions.',
          skills: null,
        },
        {
          slug: 'fanout-writes',
          title: 'Fan-out-on-write cost',
          prompt: code`
            Export \`fanoutCost(users, { celebrityThreshold })\`. Each user is \`{ id, postsPerDay, followers }\`. With fan-out on write, every post is inserted into every follower's feed.
            Return \`{ insertsPerDay, insertsPerSecond, celebrityShare, celebrities }\`:
            - \`insertsPerDay\`: sum of postsPerDay * followers.
            - \`insertsPerSecond\`: insertsPerDay / 86400 rounded up.
            - \`celebrities\`: ids of users with followers >= celebrityThreshold, in input order.
            - \`celebrityShare\`: the fraction of insertsPerDay caused by celebrities, rounded to 2 decimals (0 when insertsPerDay is 0).
          `,
          starter: starter('fanoutCost(users, { celebrityThreshold })'),
          sol: code`
            export function fanoutCost(users, { celebrityThreshold }) {
              let total = 0;
              let celeb = 0;
              const celebrities = [];
              for (const u of users) {
                const n = u.postsPerDay * u.followers;
                total += n;
                if (u.followers >= celebrityThreshold) {
                  celeb += n;
                  celebrities.push(u.id);
                }
              }
              return {
                insertsPerDay: total,
                insertsPerSecond: Math.ceil(total / 86400),
                celebrityShare: total === 0 ? 0 : Math.round((celeb / total) * 100) / 100,
                celebrities,
              };
            }
          `,
          tests: [
            t('celebrities dominate', "assert.equal(typeof mod.fanoutCost, 'function', 'export fanoutCost'); const users = [{ id: 'a', postsPerDay: 2, followers: 200 }, { id: 'star', postsPerDay: 5, followers: 1000000 }, { id: 'b', postsPerDay: 1, followers: 600 }]; assert.deepStrictEqual(mod.fanoutCost(users, { celebrityThreshold: 100000 }), { insertsPerDay: 5001000, insertsPerSecond: 58, celebrityShare: 1, celebrities: ['star'] });"),
            t('no celebrities', "const users = [{ id: 'a', postsPerDay: 10, followers: 4320 }, { id: 'b', postsPerDay: 0, followers: 9 }]; assert.deepStrictEqual(mod.fanoutCost(users, { celebrityThreshold: 10000 }), { insertsPerDay: 43200, insertsPerSecond: 1, celebrityShare: 0, celebrities: [] });"),
            t('threshold is inclusive, share rounds', "const users = [{ id: 'x', postsPerDay: 1, followers: 100 }, { id: 'y', postsPerDay: 1, followers: 200 }]; assert.deepStrictEqual(mod.fanoutCost(users, { celebrityThreshold: 200 }), { insertsPerDay: 300, insertsPerSecond: 1, celebrityShare: 0.67, celebrities: ['y'] });"),
            t('empty', "assert.deepStrictEqual(mod.fanoutCost([], { celebrityThreshold: 1 }), { insertsPerDay: 0, insertsPerSecond: 0, celebrityShare: 0, celebrities: [] });"),
          ],
          hints: ['One loop: accumulate the total and the celebrity subtotal separately.', 'Guard the share against division by zero.'],
          why: 'Fan-out cost is multiplicative, so a handful of accounts can create nearly all of the write load. Quantifying the celebrity share is the argument for a hybrid design (fan out on write for normal users, on read for celebrities) that the async module builds later.',
          skills: ['capacity-estimation', 'system-design'],
        },
        {
          slug: 'latency-budget',
          title: 'Sum a latency budget',
          prompt: code`
            Export \`latencyBudget(steps, budgetMs)\`. Each step is \`{ name, ms, times }\` (\`times\` defaults to 1), executed **sequentially**.
            Return \`{ totalMs, overBy, slowest }\`: \`totalMs\` is the sum of ms * times rounded to 2 decimals; \`overBy\` is how far totalMs exceeds budgetMs (0 if within budget, rounded to 2 decimals); \`slowest\` is the name of the step with the largest ms * times (first on ties), or null for no steps.
            Use rough latency numbers: a same-data-center round trip is about 0.5 ms, an SSD read about 0.1 ms, a cross-ocean round trip about 150 ms.
          `,
          starter: starter('latencyBudget(steps, budgetMs)'),
          sol: code`
            export function latencyBudget(steps, budgetMs) {
              const r2 = (x) => Math.round(x * 100) / 100;
              let total = 0;
              let slowest = null;
              let worst = -1;
              for (const { name, ms, times = 1 } of steps) {
                const cost = ms * times;
                total += cost;
                if (cost > worst) {
                  worst = cost;
                  slowest = name;
                }
              }
              return { totalMs: r2(total), overBy: r2(Math.max(0, total - budgetMs)), slowest };
            }
          `,
          tests: [
            t('cross-region calls blow the budget', "assert.equal(typeof mod.latencyBudget, 'function', 'export latencyBudget'); const steps = [{ name: 'auth', ms: 0.5 }, { name: 'db', ms: 0.1, times: 5 }, { name: 'eu-call', ms: 150, times: 2 }]; assert.deepStrictEqual(mod.latencyBudget(steps, 100), { totalMs: 301, overBy: 201, slowest: 'eu-call' });"),
            t('within budget', "const steps = [{ name: 'cache', ms: 0.5, times: 3 }, { name: 'render', ms: 20 }]; assert.deepStrictEqual(mod.latencyBudget(steps, 50), { totalMs: 21.5, overBy: 0, slowest: 'render' });"),
            t('ties and empty', "assert.deepStrictEqual(mod.latencyBudget([{ name: 'a', ms: 1 }, { name: 'b', ms: 0.5, times: 2 }], 1), { totalMs: 2, overBy: 1, slowest: 'a' }); assert.deepStrictEqual(mod.latencyBudget([], 10), { totalMs: 0, overBy: 0, slowest: null });"),
          ],
          hints: ['Destructure with a default: `{ name, ms, times = 1 }`.', 'Use a strict > comparison so the first step wins ties.'],
          why: 'A latency budget makes the latency-numbers table actionable: two cross-ocean round trips alone cost 300 ms, so no amount of code optimization meets a 100 ms target. The fix is architectural (move the data closer, parallelize, or cache), which is exactly the kind of decision estimation is meant to surface early.',
          skills: ['capacity-estimation'],
        },
      ],
      ['capacity-estimation']
    ),
    writtenEx({
      slug: 'review-estimate',
      title: 'Review a capacity estimate',
      format: 'pr-review',
      difficulty: 2,
      skills: ['capacity-estimation', 'system-design'],
      prompt: code`
        A design doc for a **video thumbnail service** includes this estimate. Review it.

        > - 20M DAU, each loads 100 thumbnails per day: 2B requests/day.
        > - 2B / 86,400 = ~23,000 QPS. One server handles 5,000 QPS, so **5 servers**.
        > - Each thumbnail is 20 KB, so bandwidth is 23,000 x 20 KB = 460 MB/s, which fits our 1 Gbps link.
        > - New thumbnails: 1M per day x 20 KB = 20 GB/day; over 3 years that is about 22 TB. We will buy 25 TB of disk.

        Identify each error or missing factor, show the corrected arithmetic, and say what the corrected numbers imply for the design.
      `,
      starter: 'Errors and missing factors:\n\nCorrected numbers:\n\nDesign implications:\n',
      solution: code`
        Errors and missing factors:
        1. No peak factor: 23,000 QPS is the average. With a peak factor of 3 the service must handle ~70,000 QPS.
        2. Servers sized at 100% utilization with no spare: 23,000 / 5,000 rounds up to 5, which is exactly full. At 60% target utilization and peak load: 70,000 / 3,000 = 24 servers, plus 1 spare = 25.
        3. Bits vs bytes: 460 MB/s is 3,680 Mbps, about 3.7 Gbps at average and ~11 Gbps at peak. It does not fit a 1 Gbps link.
        4. Storage ignores replication and overhead: 22 TB x 3 replicas = 66 TB, plus ~20% for metadata, about 80 TB. 25 TB lasts about a year.

        Corrected numbers: peak ~70k QPS, ~25 servers, ~11 Gbps peak egress, ~80 TB over 3 years.

        Design implications: this is overwhelmingly read traffic of small immutable files, so the right move is a CDN in front of object storage. The CDN absorbs most of the 11 Gbps and most of the QPS, and the origin servers shrink to a handful. Thumbnails never change once made, so they can be cached with long max-age and content-hash URLs.
      `,
      rubric: [
        { id: 'peak-factor', label: 'Notes the missing peak factor and multiplies the average QPS by a stated factor.' },
        { id: 'utilization-spare', label: 'Points out the servers are sized at 100% with no spare, and recomputes with a target utilization and N+1.' },
        { id: 'bits-bytes', label: 'Catches the bytes vs bits error: 460 MB/s is about 3.7 Gbps and does not fit a 1 Gbps link.' },
        { id: 'replication', label: 'Adds replication (and optionally overhead) to the storage estimate.' },
        { id: 'cdn-implication', label: 'Concludes that the read-heavy, immutable workload calls for a CDN or caching tier, not just more origin servers.' },
      ],
      hints: ['Check every unit: is each number average or peak, bits or bytes, one copy or three?'],
      explanation:
        'Most estimation errors are missing multipliers: peak factor, utilization headroom, bits per byte, replication. Each one alone is a 2-8x error, and together they turned 5 servers and 25 TB into roughly 25 servers and 80 TB. The corrected numbers also change the architecture, which is why estimates are reviewed before design.',
    }),
  ]
);

export default module_('requirements-estimation', 'Requirements & Estimation', [requirements, estimation]);
