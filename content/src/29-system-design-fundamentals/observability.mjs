import { lesson, module_, codeEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { P, t, starter, drills } from './_sd.mjs';

const C = P('observability');

// ---------- Lesson: logs-metrics ----------

const logsMetrics = lesson(
  'logs-metrics',
  'Structured Logs, Metrics and Percentiles',
  `
## Seeing inside a running system

Once a system has more than one process, you can no longer attach a debugger and watch it. You learn what it is doing from three kinds of telemetry: **logs** (one record per event), **metrics** (numbers aggregated over time) and **traces** (the path of one request across services, next lesson). In this lesson every log stream, metric store and latency sample is a **simulated in-memory array** with injected timestamps, so the logic is deterministic and testable. Real systems ship the same records to tools like Loki, Prometheus or Datadog, but the arithmetic is identical.

### Structured logs

A log line such as \`user 42 paid 19.99\` is easy to write and painful to query. A **structured** log line is a JSON object with consistent fields: \`{"ts":1700000000000,"level":"info","msg":"payment","userId":42,"amount":19.99}\`. In **Regex & Text Processing** (structured-lines) you parsed loosely formatted lines with capture groups; structured logging removes that work by making every line machine-readable from the start. Two rules matter: use the **same field names everywhere** (\`userId\`, never \`user_id\` in one service and \`uid\` in another), and **redact secrets before they are written**: passwords, tokens and authorization headers must never reach the log store.

### Metrics: counters, gauges, histograms

- A **counter** only goes up (requests served, errors). You sum increments.
- A **gauge** is a current value (queue depth, memory). The latest reading wins.
- A **histogram** records a distribution (latency), usually as counts per bucket.

Metrics are grouped into **time buckets**, exactly the epoch arithmetic from **Dates, Time & Formatting**: \`bucket = Math.floor(ts / bucketMs) * bucketMs\`. Grouping events into buckets is the reduce-into-an-object pattern from **Arrays & Objects**.

### Percentiles, and why averages lie

Latency is never one number. Ten requests at 12 ms and one at 900 ms average about 92 ms, which describes *no* real request. Users feel the **tail**, so we report percentiles. This course uses the **nearest-rank** method:

\`\`\`js
function percentile(values, p) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b); // copy: never reorder the caller's array
  const rank = Math.max(1, Math.ceil((p * sorted.length) / 100));
  return sorted[rank - 1];                          // ranks are 1-based
}
percentile([12, 15, 11, 14, 900], 50); // sorted 11,12,14,15,900; rank ceil(2.5)=3 -> 14
percentile([12, 15, 11, 14, 900], 99); // rank ceil(4.95)=5 -> 900
\`\`\`

Line by line: an empty sample has no percentile, so return \`null\`. Sorting a copy uses the numeric comparator from the sorting lessons in **Data Structures & Algorithms** (the default sort compares strings, putting 100 before 9). The rank is \`ceil(p * n / 100)\`, clamped to at least 1 so p0 is the minimum. Computing \`p * n / 100\` instead of \`(p / 100) * n\` keeps integer inputs exact, avoiding floating-point surprises like \`0.95 * 20\`. p50 is the median, p95 and p99 show the tail, and max shows the worst case.

When you only have **histogram buckets** (counts per latency range) you cannot sort raw values. Instead you walk the buckets accumulating counts until you reach the target rank and report that bucket's upper bound: an estimate that is never too optimistic.

### Common mistakes

- Averaging percentiles: the p99 of two servers is **not** the mean of their p99s. Merge the raw samples or histograms, then compute.
- Sorting with the default comparator, or sorting the caller's array in place.
- Logging secrets "just for debugging". Logs are copied to many systems and kept for months.
- Putting unbounded values such as user ids into metric names or labels, which explodes the number of time series.
- Treating a gauge like a counter (summing queue depths) or a counter like a gauge (keeping only the last increment).
`,
  [
    quiz({
      slug: 'quiz-average-hides-tail',
      prompt: 'An endpoint served 99 requests in 20 ms and 1 request in 4,000 ms. Which statement is true?',
      options: [
        'The average (about 60 ms) hides the slow request; p99 by nearest rank is 20 ms and max is 4,000 ms, so you need the tail metrics too',
        'The average of about 60 ms accurately describes a typical request',
        'p50 will be 4,000 ms because one request was slow',
        'Percentiles and averages always tell the same story for latency',
      ],
      answer: 0,
      hints: ['Compute (99 * 20 + 4000) / 100.', 'Which request actually took about 60 ms?'],
      explanation:
        'The mean is (1980 + 4000) / 100 = 59.8 ms, a value no request actually experienced. With 100 samples, p99 by nearest rank is the 99th sorted value, 20 ms, and the max is 4,000 ms. That is why dashboards show p50, p95, p99 and max: each describes a different part of the distribution, and the one unlucky user lives in the tail.',
      skills: ['observability'],
    }),
    quiz({
      slug: 'quiz-nearest-rank',
      prompt: 'Using the nearest-rank method (rank = ceil(p * n / 100), 1-based), which element of 20 sorted latencies is p95?',
      options: ['The 19th', 'The 20th', 'The 18th', 'The average of the 19th and 20th'],
      answer: 0,
      hints: ['95 * 20 / 100 = 19, and ceil(19) = 19.'],
      explanation:
        'rank = ceil(95 * 20 / 100) = 19, so p95 is the 19th smallest value (index 18). Nearest rank always returns a real observed sample, never an interpolated one. Other definitions (linear interpolation) exist, which is why a system must document which one it uses before numbers from two tools are compared.',
      skills: ['observability', 'percentiles'],
    }),
    outputEx({
      slug: 'output-mean-vs-percentiles',
      code: code`
        const ms = [12, 15, 11, 14, 13, 10, 900, 12, 13, 11];
        const sorted = [...ms].sort((a, b) => a - b);
        const pct = (p) => sorted[Math.max(1, Math.ceil((p * sorted.length) / 100)) - 1];
        const mean = ms.reduce((s, x) => s + x, 0) / ms.length;
        console.log('mean', mean);
        console.log('p50', pct(50));
        console.log('p90', pct(90));
        console.log('p99', pct(99));
      `,
      hints: ['Sort first: 10, 11, 11, 12, 12, 13, 13, 14, 15, 900.', 'p99 rank is ceil(9.9) = 10.'],
      explanation:
        'The sum is 1011, so the mean is 101.1 ms, dragged up by one outlier. The p50 rank is 5, giving 12 ms; the p90 rank is 9, giving 15 ms; the p99 rank is ceil(9.9) = 10, giving 900 ms. The mean is eight times the typical request yet far below the worst one: it describes nobody.',
      skills: ['percentiles'],
    }),
    ...drills(
      [
        {
          slug: 'format-log-line',
          title: 'Emit a structured, redacted log line',
          prompt: code`
            Export \`formatLogLine(fields)\` that returns one JSON log line (a string with no newline).
            - \`fields\` always has \`ts\`, \`level\` and \`msg\`. These three keys come first, in that order.
            - All other keys follow in default \`.sort()\` order of their names.
            - Any key whose lower-cased name is \`password\`, \`token\` or \`authorization\` keeps its key but its value becomes the string \`'[REDACTED]'\` (top-level keys only).
            - Do not mutate \`fields\`.
          `,
          starter: starter('formatLogLine(fields)'),
          sol: "export function formatLogLine(fields) {\n  const SECRET = new Set(['password', 'token', 'authorization']);\n  const { ts, level, msg, ...rest } = fields;\n  const out = { ts, level, msg };\n  for (const key of Object.keys(rest).sort()) {\n    out[key] = SECRET.has(key.toLowerCase()) ? '[REDACTED]' : rest[key];\n  }\n  return JSON.stringify(out);\n}",
          tests: [
            t('fixed field order and sorted extras', `assert.equal(typeof mod.formatLogLine, 'function', 'export formatLogLine'); const line = mod.formatLogLine({ userId: 7, msg: 'login', route: '/login', level: 'info', ts: 1000 }); assert.equal(typeof line, 'string'); assert.ok(!line.includes('\\n')); assert.deepStrictEqual(Object.keys(JSON.parse(line)), ['ts', 'level', 'msg', 'route', 'userId']);`),
            t('secrets are redacted case-insensitively', `const input = { ts: 1, level: 'warn', msg: 'auth', password: 'hunter2', Token: 'abc', Authorization: 'Bearer x', user: 'u1' }; const line = mod.formatLogLine(input); assert.ok(!line.includes('hunter2') && !line.includes('abc') && !line.includes('Bearer'), 'no secret may appear'); assert.deepStrictEqual(JSON.parse(line), { ts: 1, level: 'warn', msg: 'auth', Authorization: '[REDACTED]', Token: '[REDACTED]', password: '[REDACTED]', user: 'u1' }); assert.equal(input.password, 'hunter2', 'do not mutate the input');`),
            t("only top-level keys are redacted, and the input is untouched", "const input = { msg: 'm', ts: 5, level: 'error', meta: { token: 'keep' } }; const before = JSON.stringify(input); assert.equal(mod.formatLogLine(input), '{\"ts\":5,\"level\":\"error\",\"msg\":\"m\",\"meta\":{\"token\":\"keep\"}}'); assert.equal(JSON.stringify(input), before);"),
          ],
          hints: ['Destructure `{ ts, level, msg, ...rest }`, then build a new object in the order you want.', 'JSON.stringify preserves insertion order for string keys.'],
          why: 'Consistent field order and names make lines easy to scan and to query, and redacting at the moment of writing is the only safe place: once a token is in the log pipeline it is copied to every downstream system. The same rest-destructuring and key sorting from Arrays & Objects does all the work.',
          skills: ['observability', 'structured-logging'],
        },
        {
          slug: 'parse-log-lines',
          title: 'Parse a JSON log stream, skipping junk',
          prompt: code`
            In Regex & Text Processing you parsed loosely formatted lines with capture groups. Structured logs are easier: one JSON object per line.
            Export \`parseLogLines(text)\` returning \`{ entries, invalid }\`.
            - Split on newlines (lines may end in \`\\r\\n\`), trim each line, and ignore blank lines.
            - A line that parses with \`JSON.parse\` to a plain object (not \`null\`, not an array) goes into \`entries\`, in order.
            - Every other non-blank line (bad JSON, numbers, arrays, \`null\`) increments \`invalid\`.
          `,
          starter: starter('parseLogLines(text)'),
          sol: "export function parseLogLines(text) {\n  const entries = [];\n  let invalid = 0;\n  for (const raw of text.split('\\n')) {\n    const line = raw.trim();\n    if (!line) continue;\n    try {\n      const v = JSON.parse(line);\n      if (v !== null && typeof v === 'object' && !Array.isArray(v)) entries.push(v);\n      else invalid++;\n    } catch {\n      invalid++;\n    }\n  }\n  return { entries, invalid };\n}",
          tests: [
            t('parses objects and counts junk', `assert.equal(typeof mod.parseLogLines, 'function', 'export parseLogLines'); const text = '{"level":"info","msg":"a"}\\r\\n\\nnot json\\n{"level":"error","msg":"b"}\\n42\\n[1,2]\\nnull\\n   \\n'; assert.deepStrictEqual(mod.parseLogLines(text), { entries: [{ level: 'info', msg: 'a' }, { level: 'error', msg: 'b' }], invalid: 4 });`),
            t('empty input', `assert.deepStrictEqual(mod.parseLogLines(''), { entries: [], invalid: 0 });`),
            t('truncated last line from a crashed writer', `assert.deepStrictEqual(mod.parseLogLines('{"msg":"ok"}\\n{"msg":"cut'), { entries: [{ msg: 'ok' }], invalid: 1 });`),
          ],
          hints: ['Wrap JSON.parse in try/catch.', 'typeof null is "object", and arrays are objects too: check both.'],
          why: 'Log pipelines must survive bad input: a process killed mid-write leaves a truncated last line, and a stray console.log(42) is valid JSON but not a log record. Counting invalid lines instead of throwing keeps ingestion running while still surfacing the problem as a number you can alert on.',
          skills: ['observability', 'error-handling'],
        },
        {
          slug: 'filter-logs',
          title: 'Filter logs by level, service and time',
          prompt: code`
            Export \`filterLogs(entries, { minLevel = 'debug', service, since })\`. Levels rank \`debug < info < warn < error\`.
            Keep an entry (preserving order) when its level ranks at or above \`minLevel\`, \`service\` is undefined or equals \`entry.service\`, and \`since\` is undefined or \`entry.ts >= since\`.
            Entries with an unknown level are always dropped.
          `,
          starter: starter("filterLogs(entries, { minLevel = 'debug', service, since } = {})"),
          sol: "export function filterLogs(entries, { minLevel = 'debug', service, since } = {}) {\n  const RANK = { debug: 10, info: 20, warn: 30, error: 40 };\n  return entries.filter((e) =>\n    RANK[e.level] !== undefined &&\n    RANK[e.level] >= RANK[minLevel] &&\n    (service === undefined || e.service === service) &&\n    (since === undefined || e.ts >= since));\n}",
          tests: [
            t('level threshold', `assert.equal(typeof mod.filterLogs, 'function', 'export filterLogs'); const logs = [{ ts: 1, level: 'debug', service: 'api' }, { ts: 2, level: 'warn', service: 'api' }, { ts: 3, level: 'error', service: 'db' }, { ts: 4, level: 'trace', service: 'api' }, { ts: 5, level: 'info', service: 'db' }]; assert.deepStrictEqual(mod.filterLogs(logs, { minLevel: 'warn' }).map((e) => e.ts), [2, 3]); assert.deepStrictEqual(mod.filterLogs(logs, {}).map((e) => e.ts), [1, 2, 3, 5]);`),
            t('service and since combine', `const logs = [{ ts: 10, level: 'info', service: 'api' }, { ts: 20, level: 'error', service: 'api' }, { ts: 30, level: 'info', service: 'db' }, { ts: 40, level: 'warn', service: 'api' }]; assert.deepStrictEqual(mod.filterLogs(logs, { service: 'api', since: 20 }).map((e) => e.ts), [20, 40]); assert.deepStrictEqual(mod.filterLogs(logs, { minLevel: 'info', since: 41 }), []);`),
            t("defaults keep every known level; unknown levels are dropped", "const logs = [{ ts: 1, level: 'eror', service: 'api' }, { ts: 2, level: 'debug', service: 'api' }, { ts: 3, level: 'info', service: 'db' }]; assert.deepStrictEqual(mod.filterLogs(logs, {}), [logs[1], logs[2]]); assert.deepStrictEqual(mod.filterLogs(logs, { minLevel: 'error' }), []); assert.deepStrictEqual(mod.filterLogs(logs, { since: 3, service: 'db' }), [logs[2]]);"),
          ],
          hints: ['Map level names to numbers so "at or above" is a numeric comparison.', 'An unknown level maps to undefined; reject it explicitly.'],
          why: 'This is the query every log tool runs first: narrow by severity, by service and by time window. Ranking levels as numbers turns a string comparison problem into a numeric one, and dropping unknown levels stops a typo such as "eror" from silently passing every filter.',
          skills: ['observability', 'data-transformation'],
        },
        {
          slug: 'bucket-counts',
          title: 'Count events per time bucket',
          prompt: code`
            Metrics are stored per time bucket. Using the epoch arithmetic from Dates, Time & Formatting, an event at \`ts\` belongs to bucket \`Math.floor(ts / bucketMs) * bucketMs\`.
            Export \`bucketCounts(events, bucketMs)\` where \`events\` is an array of \`{ ts, name }\` in any order. Return an array of \`{ bucket, counts }\` sorted by \`bucket\` ascending, where \`counts\` maps each event name to how many times it occurred in that bucket. Only buckets with at least one event appear.
          `,
          starter: starter('bucketCounts(events, bucketMs)'),
          sol: "export function bucketCounts(events, bucketMs) {\n  const byBucket = new Map();\n  for (const { ts, name } of events) {\n    const bucket = Math.floor(ts / bucketMs) * bucketMs;\n    if (!byBucket.has(bucket)) byBucket.set(bucket, {});\n    const counts = byBucket.get(bucket);\n    counts[name] = (counts[name] ?? 0) + 1;\n  }\n  return [...byBucket.entries()].sort((a, b) => a[0] - b[0]).map(([bucket, counts]) => ({ bucket, counts }));\n}",
          tests: [
            t('groups into one-minute buckets', `assert.equal(typeof mod.bucketCounts, 'function', 'export bucketCounts'); const ev = [{ ts: 125000, name: 'error' }, { ts: 60000, name: 'req' }, { ts: 119999, name: 'req' }, { ts: 120000, name: 'req' }, { ts: 61000, name: 'error' }, { ts: 0, name: 'req' }]; assert.deepStrictEqual(mod.bucketCounts(ev, 60000), [{ bucket: 0, counts: { req: 1 } }, { bucket: 60000, counts: { req: 2, error: 1 } }, { bucket: 120000, counts: { req: 1, error: 1 } }]);`),
            t('no events', `assert.deepStrictEqual(mod.bucketCounts([], 1000), []);`),
            t("unsorted input and the zero bucket", "assert.deepStrictEqual(mod.bucketCounts([{ ts: 2500, name: 'a' }, { ts: 10, name: 'b' }, { ts: 999, name: 'a' }, { ts: 2000, name: 'a' }], 1000), [{ bucket: 0, counts: { b: 1, a: 1 } }, { bucket: 2000, counts: { a: 2 } }]);"),
          ],
          hints: ['A Map from bucket start to a counts object works well.', 'Sort the buckets numerically at the end.'],
          why: 'Every metrics backend stores pre-aggregated buckets because keeping each raw event forever is too expensive. The bucket boundary rule (119999 is in the 60000 bucket, 120000 starts the next) is the same floor-division trick used to group timestamps by day, and the counting is the reduce-into-object pattern from Arrays & Objects.',
          skills: ['observability', 'data-transformation'],
        },
        {
          slug: 'aggregate-metrics',
          title: 'Aggregate counters, gauges and histograms',
          prompt: code`
            Export \`aggregateMetrics(samples)\`. Each sample is \`{ type, name, value }\` with \`type\` one of \`'counter'\`, \`'gauge'\`, \`'histogram'\`, processed in array order. Return \`{ counters, gauges, histograms }\`:
            - counters: sum of values per name. A negative counter value throws an \`Error\` (counters only go up).
            - gauges: the **last** value seen per name.
            - histograms: per name, \`{ count, sum, min, max }\` of the observed values.
            Unknown types are ignored.
          `,
          starter: starter('aggregateMetrics(samples)'),
          sol: "export function aggregateMetrics(samples) {\n  const counters = {};\n  const gauges = {};\n  const histograms = {};\n  for (const { type, name, value } of samples) {\n    if (type === 'counter') {\n      if (value < 0) throw new Error('counter ' + name + ' cannot decrease');\n      counters[name] = (counters[name] ?? 0) + value;\n    } else if (type === 'gauge') {\n      gauges[name] = value;\n    } else if (type === 'histogram') {\n      const h = histograms[name];\n      if (!h) histograms[name] = { count: 1, sum: value, min: value, max: value };\n      else {\n        h.count++;\n        h.sum += value;\n        h.min = Math.min(h.min, value);\n        h.max = Math.max(h.max, value);\n      }\n    }\n  }\n  return { counters, gauges, histograms };\n}",
          tests: [
            t('each type aggregates differently', `assert.equal(typeof mod.aggregateMetrics, 'function', 'export aggregateMetrics'); const r = mod.aggregateMetrics([{ type: 'counter', name: 'requests', value: 1 }, { type: 'gauge', name: 'queue_depth', value: 12 }, { type: 'histogram', name: 'latency_ms', value: 40 }, { type: 'counter', name: 'requests', value: 3 }, { type: 'gauge', name: 'queue_depth', value: 5 }, { type: 'histogram', name: 'latency_ms', value: 10 }, { type: 'histogram', name: 'latency_ms', value: 250 }, { type: 'summary', name: 'x', value: 1 }]); assert.deepStrictEqual(r, { counters: { requests: 4 }, gauges: { queue_depth: 5 }, histograms: { latency_ms: { count: 3, sum: 300, min: 10, max: 250 } } });`),
            t('negative counter throws', `assert.throws(() => mod.aggregateMetrics([{ type: 'counter', name: 'errors', value: -1 }]), Error);`),
            t('empty', `assert.deepStrictEqual(mod.aggregateMetrics([]), { counters: {}, gauges: {}, histograms: {} });`),
          ],
          hints: ['Branch on type; each branch updates its own result object.', 'Initialize a histogram entry from the first value so min and max start correctly.'],
          why: 'The three metric types answer different questions, so they merge differently: summing gauges or keeping only the last counter increment produces nonsense dashboards. Rejecting negative counter values enforces the "only goes up" contract that rate calculations depend on.',
          skills: ['observability'],
        },
        {
          slug: 'percentile-nearest-rank',
          title: 'Nearest-rank percentile',
          prompt: code`
            Export \`percentile(values, p)\` using the nearest-rank method: sort a **copy** of \`values\` ascending (numerically), let \`rank = max(1, ceil(p * n / 100))\` and return the element at 1-based position \`rank\`.
            Return \`null\` for an empty array. \`p\` is between 0 and 100. Do not reorder the caller's array.
          `,
          starter: starter('percentile(values, p)'),
          sol: 'export function percentile(values, p) {\n  if (values.length === 0) return null;\n  const sorted = [...values].sort((a, b) => a - b);\n  const rank = Math.max(1, Math.ceil((p * sorted.length) / 100));\n  return sorted[rank - 1];\n}',
          tests: [
            t('p50, p95, p99 over 1..100', `assert.equal(typeof mod.percentile, 'function', 'export percentile'); const v = Array.from({ length: 100 }, (_, i) => 100 - i); assert.equal(mod.percentile(v, 50), 50); assert.equal(mod.percentile(v, 95), 95); assert.equal(mod.percentile(v, 99), 99); assert.equal(mod.percentile(v, 100), 100); assert.equal(mod.percentile(v, 0), 1);`),
            t('numeric sort and small samples', `const v = [100, 9, 25]; assert.equal(mod.percentile(v, 50), 25); assert.equal(mod.percentile(v, 99), 100); assert.deepStrictEqual(v, [100, 9, 25], 'do not sort in place'); assert.equal(mod.percentile([7], 99), 7);`),
            t('p95 of 20 values is the 19th', `const v = Array.from({ length: 20 }, (_, i) => (i + 1) * 10); assert.equal(mod.percentile(v, 95), 190);`),
            t('empty', `assert.equal(mod.percentile([], 50), null);`),
          ],
          hints: ['`[...values].sort((a, b) => a - b)`: copy, then numeric comparator.', 'Compute `p * n / 100` (not `p / 100 * n`) to keep integer math exact.'],
          why: 'Nearest rank always returns a real observed latency, which makes it easy to explain ("99% of requests were at or below this sample"). The two classic bugs are the default string sort (100 sorts before 9) and sorting in place, which silently reorders data another part of the system still uses.',
          skills: ['observability', 'percentiles'],
        },
        {
          slug: 'histogram-percentile',
          title: 'Estimate a percentile from histogram buckets',
          prompt: code`
            Production metrics often keep only bucket counts, not raw samples. Export \`histogramPercentile(buckets, p)\`. \`buckets\` is an array of \`{ le, count }\` sorted by \`le\` ascending, where \`count\` is the number of samples in that bucket (not cumulative) and \`le\` is the bucket's upper bound (the last may be \`Infinity\`).
            Let \`total\` be the sum of counts and \`rank = max(1, ceil(p * total / 100))\`. Walk the buckets accumulating counts and return the \`le\` of the first bucket where the running total reaches \`rank\`. Return \`null\` when \`total\` is 0.
          `,
          starter: starter('histogramPercentile(buckets, p)'),
          sol: 'export function histogramPercentile(buckets, p) {\n  const total = buckets.reduce((s, b) => s + b.count, 0);\n  if (total === 0) return null;\n  const rank = Math.max(1, Math.ceil((p * total) / 100));\n  let seen = 0;\n  for (const b of buckets) {\n    seen += b.count;\n    if (seen >= rank) return b.le;\n  }\n  return null;\n}',
          tests: [
            t('walks cumulative counts', `assert.equal(typeof mod.histogramPercentile, 'function', 'export histogramPercentile'); const b = [{ le: 50, count: 60 }, { le: 100, count: 30 }, { le: 250, count: 8 }, { le: 1000, count: 2 }]; assert.equal(mod.histogramPercentile(b, 50), 50); assert.equal(mod.histogramPercentile(b, 90), 100); assert.equal(mod.histogramPercentile(b, 95), 250); assert.equal(mod.histogramPercentile(b, 99), 1000);`),
            t('empty buckets are skipped and Infinity is allowed', `const b = [{ le: 10, count: 0 }, { le: 20, count: 3 }, { le: Infinity, count: 1 }]; assert.equal(mod.histogramPercentile(b, 50), 20); assert.equal(mod.histogramPercentile(b, 99), Infinity);`),
            t('no samples', `assert.equal(mod.histogramPercentile([{ le: 10, count: 0 }], 50), null); assert.equal(mod.histogramPercentile([], 50), null);`),
          ],
          hints: ['First sum all counts to get the total.', 'Keep a running sum and stop at the first bucket where it reaches the rank.'],
          why: 'Histograms let you compute percentiles across thousands of servers by adding bucket counts, which raw percentiles cannot do (you cannot average p99s). The cost is resolution: the answer is a bucket boundary, an upper bound on the true value, so bucket edges should sit near your SLO thresholds.',
          skills: ['observability', 'percentiles'],
        },
        {
          slug: 'p95-by-route',
          title: 'p95 latency per route',
          reviewOf: `${C}/logs-metrics/latency-report-challenge`,
          prompt: code`
            Export \`p95ByRoute(requests)\` where each request is \`{ route, ms }\`. Return an object mapping each route to its p95 latency using nearest rank: sort that route's latencies ascending and take 1-based rank \`max(1, ceil(95 * n / 100))\`.
            (This is the same percentile contract as the \`percentile(values, p)\` drill, applied per group.)
          `,
          starter: starter('p95ByRoute(requests)'),
          sol: 'export function p95ByRoute(requests) {\n  const groups = {};\n  for (const { route, ms } of requests) (groups[route] ??= []).push(ms);\n  const out = {};\n  for (const [route, list] of Object.entries(groups)) {\n    list.sort((a, b) => a - b);\n    out[route] = list[Math.max(1, Math.ceil((95 * list.length) / 100)) - 1];\n  }\n  return out;\n}',
          tests: [
            t('separate tails per route', `assert.equal(typeof mod.p95ByRoute, 'function', 'export p95ByRoute'); const reqs = []; for (let i = 1; i <= 20; i++) reqs.push({ route: '/search', ms: i * 10 }); reqs.push({ route: '/health', ms: 2 }, { route: '/health', ms: 1 }); assert.deepStrictEqual(mod.p95ByRoute(reqs), { '/search': 190, '/health': 2 });`),
            t('empty', `assert.deepStrictEqual(mod.p95ByRoute([]), {});`),
            t("unsorted input, nearest rank rounds up", "const reqs = [{ route: '/one', ms: 7 }]; for (let i = 19; i >= 1; i--) reqs.push({ route: '/x', ms: i }); assert.deepStrictEqual(mod.p95ByRoute(reqs), { '/one': 7, '/x': 19 });"),
          ],
          hints: ['Group latencies by route first.', 'Then apply the nearest-rank formula to each sorted group.'],
          why: 'A single global p95 blends a fast health check with a slow search and hides which route is in trouble. Grouping before computing percentiles is the same group-then-reduce pattern as the latency-report challenge, without the time buckets and error rates.',
          skills: ['observability', 'data-transformation'],
        },
      ],
      ['observability'],
    ),
    writtenEx({
      slug: 'review-checkout-telemetry',
      title: 'Review a telemetry plan for checkout',
      format: 'pr-review',
      difficulty: 2,
      skills: ['observability', 'system-design'],
      prompt: code`
        A team adds monitoring to a checkout service handling about 300 requests per second across 12 instances. Their PR does three things:

        1. Logs each payment as \`console.log('user ' + email + ' paid ' + amount + ' with card ' + cardNumber + ' token ' + authToken)\`.
        2. Records a metric named \`checkout_latency_user_<userId>\` per request and builds a dashboard showing the **hourly average** latency.
        3. Computes a fleet-wide "p99" by averaging the 12 instances' own p99 values every minute.

        The product requirement says "99% of checkouts complete within 800 ms". Write review findings explaining what is wrong with each item and what the team should do instead.
      `,
      starter: 'Logging:\n\nMetrics and dashboard:\n\nFleet-wide p99:\n\nWhat to build instead:\n',
      solution: code`
        Logging: the line leaks personal data and secrets (email, full card number, auth token) into a log store that is copied widely and retained for months; this is a compliance incident. It is also unstructured, so it can only be searched with fragile regexes. Emit a structured JSON line with consistent fields such as {ts, level:'info', msg:'payment', orderId, userIdHash, amount, latencyMs, status}, never the card or token, and redact password/token/authorization keys centrally.

        Metrics: putting userId in the metric name creates one time series per user (unbounded cardinality), which overwhelms the metrics backend. Use one metric checkout_latency_ms with bounded labels (route, status class, region). An hourly average cannot answer the requirement: one 10-second spike of 5 s requests disappears into an hour of 120 ms requests. Show p50/p95/p99 and max per minute.

        Fleet p99: the average of per-instance p99s is not the fleet p99; a single bad instance with p99 = 4 s is diluted 12 times. Record latency as a histogram with fixed buckets (including an edge at 800 ms), sum bucket counts across instances, then compute the percentile from the merged histogram.

        Instead: structured redacted logs, a latency histogram with an 800 ms bucket edge, a dashboard of per-minute p99 and the fraction of checkouts under 800 ms (the SLI), and an alert on that SLI rather than on averages.
      `,
      rubric: [
        { id: 'pii-secrets', label: 'Flags that email, card number and auth token are written to logs and requires removing or redacting them.' },
        { id: 'structured-fields', label: 'Proposes structured JSON log lines with consistent field names in place of string concatenation.' },
        { id: 'cardinality', label: 'Identifies userId in the metric name as unbounded cardinality and proposes bounded labels.' },
        { id: 'average-hides-tail', label: 'Explains that an hourly average cannot verify "99% within 800 ms" and proposes per-minute percentiles or the fraction under 800 ms.' },
        { id: 'merge-not-average', label: 'Explains that averaging per-instance p99s is wrong and proposes merging raw samples or histogram buckets (ideally with an 800 ms bucket edge).' },
      ],
      hints: ['Read each item asking "what could go wrong at 300 requests per second for months?"', 'Can the average of twelve p99 values ever describe the slowest instance?'],
      explanation:
        'Each item is a common real-world telemetry mistake: secrets in logs, unbounded metric cardinality, averages standing in for tails, and averaging percentiles. The fixes come straight from this lesson: structured redacted logs, bounded metric labels, histograms that can be merged across instances, and percentiles (or the fraction under the threshold) that match how the requirement is written.',
    }),
    codeEx({
      slug: 'latency-report-challenge',
      title: 'Challenge: a per-route latency report',
      difficulty: 3,
      prompt: code`
        Build the table behind a latency dashboard. Export \`latencyReport(requests, bucketMs)\`, where each request is \`{ ts, route, ms, status }\` (simulated access-log records, any order).

        - Skip malformed requests: \`ts\` or \`ms\` not a finite number, or \`route\` not a non-empty string.
        - Group the rest by \`route\` and time bucket \`Math.floor(ts / bucketMs) * bucketMs\`.
        - For each group return \`{ route, bucket, count, errorRate, p50, p95, p99, max }\`. Percentiles use nearest rank (\`rank = max(1, ceil(p * n / 100))\` over the ascending-sorted latencies). \`errorRate\` is the fraction of requests with \`status >= 500\`, rounded to 3 decimals (\`Math.round(x * 1000) / 1000\`).
        - Sort rows by \`bucket\` ascending, then \`route\` ascending (string comparison).
      `,
      starter: starter('latencyReport(requests, bucketMs)'),
      solution: code`
        export function latencyReport(requests, bucketMs) {
          const groups = new Map();
          for (const r of requests) {
            if (!Number.isFinite(r.ts) || !Number.isFinite(r.ms)) continue;
            if (typeof r.route !== 'string' || r.route === '') continue;
            const bucket = Math.floor(r.ts / bucketMs) * bucketMs;
            const key = bucket + ' ' + r.route;
            if (!groups.has(key)) groups.set(key, { route: r.route, bucket, ms: [], errors: 0 });
            const g = groups.get(key);
            g.ms.push(r.ms);
            if (r.status >= 500) g.errors++;
          }
          const rows = [];
          for (const g of groups.values()) {
            const sorted = g.ms.sort((a, b) => a - b);
            const n = sorted.length;
            const pct = (p) => sorted[Math.max(1, Math.ceil((p * n) / 100)) - 1];
            rows.push({
              route: g.route,
              bucket: g.bucket,
              count: n,
              errorRate: Math.round((g.errors / n) * 1000) / 1000,
              p50: pct(50),
              p95: pct(95),
              p99: pct(99),
              max: sorted[n - 1],
            });
          }
          return rows.sort((a, b) => a.bucket - b.bucket || (a.route < b.route ? -1 : a.route > b.route ? 1 : 0));
        }
      `,
      tests: [
        t('one route, one bucket', `assert.equal(typeof mod.latencyReport, 'function', 'export latencyReport'); const reqs = [12, 15, 11, 14, 13, 10, 900, 12, 13, 11].map((ms, i) => ({ ts: 1000 + i, route: '/pay', ms, status: i === 6 ? 503 : 200 })); assert.deepStrictEqual(mod.latencyReport(reqs, 60000), [{ route: '/pay', bucket: 0, count: 10, errorRate: 0.1, p50: 12, p95: 900, p99: 900, max: 900 }]);`),
        t('groups by bucket then route, sorted', `const reqs = [{ ts: 61000, route: '/b', ms: 5, status: 200 }, { ts: 61500, route: '/a', ms: 7, status: 500 }, { ts: 1000, route: '/b', ms: 3, status: 200 }, { ts: 59999, route: '/b', ms: 9, status: 404 }, { ts: 62000, route: '/a', ms: 1, status: 200 }, { ts: 63000, route: '/a', ms: 4, status: 200 }]; assert.deepStrictEqual(mod.latencyReport(reqs, 60000), [{ route: '/b', bucket: 0, count: 2, errorRate: 0, p50: 3, p95: 9, p99: 9, max: 9 }, { route: '/a', bucket: 60000, count: 3, errorRate: 0.333, p50: 4, p95: 7, p99: 7, max: 7 }, { route: '/b', bucket: 60000, count: 1, errorRate: 0, p50: 5, p95: 5, p99: 5, max: 5 }]);`),
        t('skips malformed records', `const reqs = [{ ts: 0, route: '/x', ms: 10, status: 200 }, { ts: 0, route: '/x', ms: NaN, status: 200 }, { ts: 'later', route: '/x', ms: 5, status: 200 }, { ts: 0, route: '', ms: 5, status: 200 }, { ts: 0, ms: 5, status: 200 }]; assert.deepStrictEqual(mod.latencyReport(reqs, 1000), [{ route: '/x', bucket: 0, count: 1, errorRate: 0, p50: 10, p95: 10, p99: 10, max: 10 }]);`),
        t('p95 differs from p99 with 40 samples', `const reqs = Array.from({ length: 40 }, (_, i) => ({ ts: 5, route: '/s', ms: i + 1, status: 200 })); const [row] = mod.latencyReport(reqs, 10); assert.equal(row.p50, 20); assert.equal(row.p95, 38); assert.equal(row.p99, 40); assert.equal(row.max, 40);`),
        t('does not mutate the input', `const reqs = [{ ts: 5, route: '/s', ms: 3, status: 200 }, { ts: 6, route: '/s', ms: 1, status: 200 }]; const copy = JSON.parse(JSON.stringify(reqs)); mod.latencyReport(reqs, 10); assert.deepStrictEqual(reqs, copy);`),
      ],
      hints: [
        'Use a Map keyed by bucket and route together, collecting latencies and an error count per group.',
        'Write a small nearest-rank helper over each sorted group.',
        'Sort the final rows with a numeric comparison on bucket, falling back to a string comparison on route.',
      ],
      explanation:
        'This combines the whole lesson: validating structured records, time-bucketing with floor division, grouping like a reduce from Arrays & Objects, and nearest-rank percentiles over numerically sorted samples. Real metrics systems do the same grouping, but over histograms so results can be merged across servers. Showing count and errorRate next to the percentiles matters: a p99 computed from three requests or a fast p50 on a route returning 500s are both misleading on their own.',
      skills: ['observability', 'data-transformation'],
    }),
  ],
);

// ---------- Lesson: traces-alerts ----------

const tracesAlerts = lesson(
  'traces-alerts',
  'Traces, Critical Paths and Alert Rules',
  `
## Following one request through many services

A checkout request may touch an API gateway, an auth service, a cart service, a database and a payment provider. **Distributed tracing** records each unit of work as a **span**: \`{ id, parentId, name, service, start, end }\`. All spans of one request share a trace id, and \`parentId\` links a span to the span that called it. In this lesson traces are **simulated arrays of span objects** with made-up millisecond timestamps; real tracers (OpenTelemetry, Jaeger) produce the same shape.

A flat list of spans with parent pointers is a **tree** in disguise. In **Data Structures & Algorithms** (recursion-trees) you walked trees recursively; here you first build the tree from the list, then walk it:

\`\`\`js
function buildTree(spans) {
  const byId = new Map(spans.map((s) => [s.id, { ...s, children: [] }]));
  const roots = [];
  for (const node of byId.values()) {
    const parent = byId.get(node.parentId);
    if (parent) parent.children.push(node); // attach to its caller
    else roots.push(node);                  // no (known) parent: a root
  }
  return roots;
}
\`\`\`

Line by line: the first pass indexes every span by id, copying it with an empty \`children\` array so the input is not mutated. The second pass attaches each node to its parent. A span whose parent is missing (dropped by sampling, or the root) becomes a root. Two linear passes, no recursion needed to build; recursion is for **walking**.

### What to compute from a trace

- **Duration** = \`end - start\`.
- **Self time** = the part of a span's duration not covered by its children. If a handler takes 120 ms and its database call takes 100 ms, the handler's self time is 20 ms. Parallel children overlap, so cover their **union** (the interval-merging idea from the ranges-and-overlap lesson in **Dates, Time & Formatting**).
- **Critical path**: the chain of spans that determined the total latency. Starting at the root, repeatedly follow the child that **finished last**: the parent could not end before it. Speeding up anything off the critical path does not make the request faster.

## Alert rules

Dashboards are for humans who are already looking; **alerts** decide when to wake someone up. Good rules are:

- **Sustained**: fire only after a condition holds for N consecutive windows, so one noisy minute does not page.
- **Relative where needed**: rate-of-change rules catch a sudden jump (errors up 300%) even below an absolute threshold.
- **SLO-based**: the **burn rate** is the observed error rate divided by the error budget rate (1 - SLO). Burn rate 1 spends the budget exactly over the SLO window; 14.4 spends a 30-day budget in about two days. A **multi-window** rule pages only if both a long window (1 hour) and a short window (5 minutes) burn fast: the long window proves it matters, the short one proves it is still happening.
- **Deduplicated**: repeated notifications for the same alert key within a quiet period are suppressed.

### Common mistakes

- Treating the slowest span as the bottleneck even when it runs in parallel with a longer chain; use the critical path.
- Computing self time by subtracting the sum of child durations, which goes negative when children run in parallel.
- Paging on a single window crossing a threshold, which causes flapping and alert fatigue.
- Alerting on causes (CPU at 80%) instead of symptoms users feel (errors, latency against the SLO).
- Forgetting orphan spans whose parent was not sampled; they must not crash the tree builder.
`,
  [
    quiz({
      slug: 'quiz-critical-path',
      prompt: 'A 300 ms request span has two parallel children: `auth` (0-40 ms) and `search` (10-290 ms). Which change shortens the request the most?',
      options: [
        'Speeding up search, because it is on the critical path',
        'Speeding up auth, because it starts first',
        'Speeding up either one equally',
        'Neither; parallel children never affect the duration of the parent',
      ],
      answer: 0,
      hints: ['Which child finishes last? The parent cannot finish before it.'],
      explanation:
        'search ends at 290 ms, so the parent waits for it: search is on the critical path. Making auth instantly fast still leaves the request waiting for search. This is why trace tools highlight the critical path rather than just listing span durations.',
      skills: ['observability', 'tracing'],
    }),
    quiz({
      slug: 'quiz-burn-rate',
      prompt: 'A service has a 99.9% availability SLO over 30 days. In the last hour 1.44% of requests failed. What is the burn rate, and what does it mean?',
      options: [
        '14.4: at this pace the whole 30-day error budget is gone in about 2 days',
        '1.44: the service is slightly over budget and runs out near the end of the window',
        '0.0144: the service is well within budget',
        '99.9: the service is meeting its SLO',
      ],
      answer: 0,
      hints: ['The error budget rate is 1 - 0.999 = 0.1%.', 'Burn rate = observed error rate / budget rate.'],
      explanation:
        'Burn rate = 1.44% / 0.1% = 14.4. A burn rate of 1 would spend the budget exactly over 30 days, so 14.4 spends it in 30 / 14.4, about 2.1 days. That is the classic threshold for a fast-burn page in multi-window burn-rate alerting.',
      skills: ['observability', 'reliability'],
    }),
    outputEx({
      slug: 'output-print-trace',
      code: code`
        const spans = [
          { id: 'c', parentId: 'a', name: 'db.query', start: 20, end: 90 },
          { id: 'a', parentId: null, name: 'GET /cart', start: 0, end: 120 },
          { id: 'b', parentId: 'a', name: 'auth', start: 2, end: 15 },
          { id: 'd', parentId: 'c', name: 'pool.acquire', start: 20, end: 35 },
        ];
        const kids = (id) => spans.filter((s) => s.parentId === id).sort((x, y) => x.start - y.start);
        const walk = (span, depth) => {
          console.log('  '.repeat(depth) + span.name + ' ' + (span.end - span.start) + 'ms');
          for (const child of kids(span.id)) walk(child, depth + 1);
        };
        walk(spans.find((s) => s.parentId === null), 0);
      `,
      hints: ['Start at the span with no parent, then visit children sorted by start time.', 'Each level of depth adds two spaces.'],
      explanation:
        'The root GET /cart (120 ms) prints first. Its children sorted by start are auth (13 ms, start 2) and db.query (70 ms, start 20). db.query has one child, pool.acquire (15 ms), printed one level deeper. This depth-first walk is the recursive tree traversal from Data Structures & Algorithms, and it is exactly how a trace viewer draws its waterfall.',
      skills: ['tracing', 'recursion'],
    }),
    ...drills(
      [
        {
          slug: 'build-span-tree',
          title: 'Build a span tree from a flat list',
          prompt: code`
            Export \`buildSpanTree(spans)\`. Each span is \`{ id, parentId, name, start, end }\` (\`parentId\` is \`null\` for a root). Return an array of root nodes, where every node is \`{ id, name, start, duration, children }\` and \`duration = end - start\`.
            - A span whose \`parentId\` is \`null\` **or not found** in the list is a root (an orphan whose parent was not sampled).
            - Sort roots and every \`children\` array by \`start\` ascending, ties by \`id\` ascending (string comparison).
            - Do not mutate the input spans.
          `,
          starter: starter('buildSpanTree(spans)'),
          sol: "export function buildSpanTree(spans) {\n  const nodes = new Map();\n  for (const s of spans) nodes.set(s.id, { id: s.id, name: s.name, start: s.start, duration: s.end - s.start, children: [] });\n  const roots = [];\n  for (const s of spans) {\n    const node = nodes.get(s.id);\n    const parent = s.parentId == null ? undefined : nodes.get(s.parentId);\n    if (parent) parent.children.push(node);\n    else roots.push(node);\n  }\n  const order = (a, b) => a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);\n  const sortAll = (list) => {\n    list.sort(order);\n    for (const n of list) sortAll(n.children);\n  };\n  sortAll(roots);\n  return roots;\n}",
          tests: [
            t('nests children under parents', `assert.equal(typeof mod.buildSpanTree, 'function', 'export buildSpanTree'); const spans = [{ id: 'c', parentId: 'a', name: 'db', start: 20, end: 90 }, { id: 'a', parentId: null, name: 'GET /cart', start: 0, end: 120 }, { id: 'b', parentId: 'a', name: 'auth', start: 2, end: 15 }, { id: 'd', parentId: 'c', name: 'pool', start: 20, end: 35 }]; assert.deepStrictEqual(mod.buildSpanTree(spans), [{ id: 'a', name: 'GET /cart', start: 0, duration: 120, children: [{ id: 'b', name: 'auth', start: 2, duration: 13, children: [] }, { id: 'c', name: 'db', start: 20, duration: 70, children: [{ id: 'd', name: 'pool', start: 20, duration: 15, children: [] }] }] }]);`),
            t('orphans become roots, ties by id', `const spans = [{ id: 'x2', parentId: 'gone', name: 'cache', start: 5, end: 6 }, { id: 'r', parentId: null, name: 'job', start: 0, end: 50 }, { id: 'k2', parentId: 'r', name: 'b', start: 10, end: 20 }, { id: 'k1', parentId: 'r', name: 'a', start: 10, end: 30 }]; const roots = mod.buildSpanTree(spans); assert.deepStrictEqual(roots.map((n) => n.id), ['r', 'x2']); assert.deepStrictEqual(roots[0].children.map((n) => n.id), ['k1', 'k2']); assert.equal(spans[1].children, undefined, 'do not mutate input spans');`),
            t('empty', `assert.deepStrictEqual(mod.buildSpanTree([]), []);`),
          ],
          hints: ['First pass: create a node for every span in a Map keyed by id.', 'Second pass: push each node into its parent\'s children, or into roots.', 'Sort recursively at the end.'],
          why: 'Building the index first makes the algorithm order-independent: a child may appear before its parent in the list, which is normal because spans are reported when they finish. Treating unknown parents as roots keeps the viewer working when sampling drops a span, and the recursive sort is the tree walk from Data Structures & Algorithms.',
          skills: ['tracing', 'recursion'],
        },
        {
          slug: 'span-self-time',
          title: 'Self time with overlapping children',
          prompt: code`
            Export \`selfTime(spans)\`, spans as \`{ id, parentId, start, end }\`. Return an object mapping every span id to its self time: its duration minus the total length of the **union** of its direct children's intervals, each child clipped to the parent's \`[start, end]\`.
            Parallel children overlap, so do not just subtract the sum of child durations. (Merging intervals is the ranges-and-overlap idea from Dates, Time & Formatting.)
          `,
          starter: starter('selfTime(spans)'),
          sol: 'export function selfTime(spans) {\n  const kids = new Map();\n  for (const s of spans) {\n    if (s.parentId == null) continue;\n    if (!kids.has(s.parentId)) kids.set(s.parentId, []);\n    kids.get(s.parentId).push(s);\n  }\n  const out = {};\n  for (const s of spans) {\n    const iv = (kids.get(s.id) ?? [])\n      .map((c) => [Math.max(c.start, s.start), Math.min(c.end, s.end)])\n      .filter(([a, b]) => b > a)\n      .sort((x, y) => x[0] - y[0]);\n    let covered = 0;\n    let curS = null;\n    let curE = null;\n    for (const [a, b] of iv) {\n      if (curE === null || a > curE) {\n        if (curE !== null) covered += curE - curS;\n        curS = a;\n        curE = b;\n      } else {\n        curE = Math.max(curE, b);\n      }\n    }\n    if (curE !== null) covered += curE - curS;\n    out[s.id] = s.end - s.start - covered;\n  }\n  return out;\n}',
          tests: [
            t('sequential children', `assert.equal(typeof mod.selfTime, 'function', 'export selfTime'); const spans = [{ id: 'a', parentId: null, start: 0, end: 120 }, { id: 'b', parentId: 'a', start: 2, end: 15 }, { id: 'c', parentId: 'a', start: 20, end: 90 }, { id: 'd', parentId: 'c', start: 20, end: 35 }]; assert.deepStrictEqual(mod.selfTime(spans), { a: 37, b: 13, c: 55, d: 15 });`),
            t('parallel children overlap', `const spans = [{ id: 'p', parentId: null, start: 0, end: 100 }, { id: 'x', parentId: 'p', start: 10, end: 60 }, { id: 'y', parentId: 'p', start: 30, end: 80 }, { id: 'z', parentId: 'p', start: 40, end: 50 }]; assert.equal(mod.selfTime(spans).p, 30, 'union of children covers 10..80 = 70ms');`),
            t('children are clipped to the parent', `const spans = [{ id: 'p', parentId: null, start: 0, end: 50 }, { id: 'late', parentId: 'p', start: 40, end: 70 }]; assert.deepStrictEqual(mod.selfTime(spans), { p: 40, late: 30 });`),
          ],
          hints: ['Collect each span\'s direct children, clip them, and sort by start.', 'Merge overlapping intervals as you walk them, adding each merged run\'s length.'],
          why: 'Self time answers "where is the time actually spent?". Subtracting summed child durations double-counts parallel work and can even go negative. Merging the sorted intervals counts every covered millisecond once, and clipping protects against a child reported as ending after its parent (clock skew between hosts).',
          skills: ['tracing', 'observability'],
        },
        {
          slug: 'service-time',
          title: 'Which service spends the most time?',
          prompt: code`
            Export \`serviceTime(spans)\`, spans as \`{ id, parentId, service, start, end }\`, where every span's children run **sequentially** (no overlap). A span's self time is its duration minus the sum of its direct children's durations, clamped at 0.
            Return an array of \`{ service, ms }\` totalling self time per service, sorted by \`ms\` descending, ties by \`service\` ascending.
          `,
          starter: starter('serviceTime(spans)'),
          sol: 'export function serviceTime(spans) {\n  const childSum = {};\n  for (const s of spans) if (s.parentId != null) childSum[s.parentId] = (childSum[s.parentId] ?? 0) + (s.end - s.start);\n  const totals = {};\n  for (const s of spans) {\n    const self = Math.max(0, s.end - s.start - (childSum[s.id] ?? 0));\n    totals[s.service] = (totals[s.service] ?? 0) + self;\n  }\n  return Object.entries(totals)\n    .map(([service, ms]) => ({ service, ms }))\n    .sort((a, b) => b.ms - a.ms || (a.service < b.service ? -1 : a.service > b.service ? 1 : 0));\n}',
          tests: [
            t('ranks services by self time', `assert.equal(typeof mod.serviceTime, 'function', 'export serviceTime'); const spans = [{ id: '1', parentId: null, service: 'gateway', start: 0, end: 200 }, { id: '2', parentId: '1', service: 'orders', start: 10, end: 160 }, { id: '3', parentId: '2', service: 'postgres', start: 20, end: 140 }, { id: '4', parentId: '1', service: 'auth', start: 160, end: 190 }]; assert.deepStrictEqual(mod.serviceTime(spans), [{ service: 'postgres', ms: 120 }, { service: 'auth', ms: 30 }, { service: 'orders', ms: 30 }, { service: 'gateway', ms: 20 }]);`),
            t('same service across spans adds up and clamps at 0', `const spans = [{ id: 'a', parentId: null, service: 'api', start: 0, end: 10 }, { id: 'b', parentId: 'a', service: 'db', start: 0, end: 8 }, { id: 'c', parentId: 'a', service: 'db', start: 0, end: 8 }]; assert.deepStrictEqual(mod.serviceTime(spans), [{ service: 'db', ms: 16 }, { service: 'api', ms: 0 }]);`),
            t("several roots, ties sorted by service", "const spans = [{ id: '1', parentId: null, service: 'b', start: 0, end: 30 }, { id: '2', parentId: null, service: 'a', start: 5, end: 45 }, { id: '3', parentId: '2', service: 'c', start: 5, end: 15 }]; assert.deepStrictEqual(mod.serviceTime(spans), [{ service: 'a', ms: 30 }, { service: 'b', ms: 30 }, { service: 'c', ms: 10 }]);"),
          ],
          hints: ['First sum child durations per parent id.', 'Then accumulate each span\'s clamped self time into its service.'],
          why: 'Ranking by self time rather than total duration avoids blaming the gateway for everything beneath it: its 200 ms includes the database\'s 120 ms. Under the stated sequential-children assumption the simple subtraction is exact; the clamp guards against reports that violate it.',
          skills: ['tracing', 'data-transformation'],
        },
        {
          slug: 'critical-path',
          title: 'Follow the critical path down a tree',
          reviewOf: `${C}/traces-alerts/analyze-trace-challenge`,
          prompt: code`
            Export \`criticalPath(node)\` where a node is \`{ name, start, end, children }\` (an already-built tree, children in any order).
            Return the array of names on the critical path: start with \`node.name\`, then repeatedly move to the child with the **largest \`end\`** (on a tie, the one that appears first in \`children\`), until a node has no children.
          `,
          starter: starter('criticalPath(node)'),
          sol: 'export function criticalPath(node) {\n  const path = [node.name];\n  let current = node;\n  while (current.children.length > 0) {\n    let next = current.children[0];\n    for (const c of current.children) if (c.end > next.end) next = c;\n    path.push(next.name);\n    current = next;\n  }\n  return path;\n}',
          tests: [
            t('follows the child that ends last', `assert.equal(typeof mod.criticalPath, 'function', 'export criticalPath'); const tree = { name: 'GET /search', start: 0, end: 300, children: [{ name: 'auth', start: 0, end: 40, children: [] }, { name: 'search', start: 10, end: 290, children: [{ name: 'shard-1', start: 12, end: 150, children: [] }, { name: 'shard-2', start: 12, end: 280, children: [] }] }] }; assert.deepStrictEqual(mod.criticalPath(tree), ['GET /search', 'search', 'shard-2']);`),
            t('ties keep the first child', `const tree = { name: 'job', start: 0, end: 10, children: [{ name: 'a', start: 0, end: 9, children: [] }, { name: 'b', start: 1, end: 9, children: [] }] }; assert.deepStrictEqual(mod.criticalPath(tree), ['job', 'a']);`),
            t('leaf only', `assert.deepStrictEqual(mod.criticalPath({ name: 'solo', start: 0, end: 1, children: [] }), ['solo']);`),
          ],
          hints: ['Loop while the current node has children.', 'Pick the child with the maximum end, using a strict > so ties keep the earlier child.'],
          why: 'The parent cannot finish before its last child finishes, so the latest-ending child is what the parent was waiting on. Following that choice down the tree gives the chain worth optimizing. The analyze-trace challenge does the same walk but must first build the tree from raw spans and handle orphans.',
          skills: ['tracing', 'recursion'],
        },
        {
          slug: 'threshold-alert',
          title: 'Fire after N consecutive bad windows',
          prompt: code`
            Export \`thresholdAlert(values, { threshold, forWindows })\`. \`values\` is one metric value per window, in order. The alert starts \`ok\`.
            - While \`ok\`, count consecutive windows with value **>** \`threshold\`. When the count reaches \`forWindows\`, emit \`{ i, state: 'firing' }\` (i is that window's index) and become firing. A window at or below threshold resets the count.
            - While firing, the first window with value <= threshold emits \`{ i, state: 'resolved' }\`, returns to \`ok\` and resets the count.
            Return the array of emitted events.
          `,
          starter: starter('thresholdAlert(values, { threshold, forWindows })'),
          sol: "export function thresholdAlert(values, { threshold, forWindows }) {\n  const events = [];\n  let firing = false;\n  let run = 0;\n  values.forEach((v, i) => {\n    if (!firing) {\n      run = v > threshold ? run + 1 : 0;\n      if (run >= forWindows) {\n        events.push({ i, state: 'firing' });\n        firing = true;\n      }\n    } else if (v <= threshold) {\n      events.push({ i, state: 'resolved' });\n      firing = false;\n      run = 0;\n    }\n  });\n  return events;\n}",
          tests: [
            t('ignores a single spike', `assert.equal(typeof mod.thresholdAlert, 'function', 'export thresholdAlert'); assert.deepStrictEqual(mod.thresholdAlert([100, 950, 120, 900, 910, 120], { threshold: 800, forWindows: 3 }), []);`),
            t('fires and resolves', `assert.deepStrictEqual(mod.thresholdAlert([100, 900, 850, 990, 1200, 700, 820, 810, 830], { threshold: 800, forWindows: 3 }), [{ i: 3, state: 'firing' }, { i: 5, state: 'resolved' }, { i: 8, state: 'firing' }]);`),
            t('equal to threshold is not bad', `assert.deepStrictEqual(mod.thresholdAlert([5, 5, 5, 6], { threshold: 5, forWindows: 1 }), [{ i: 3, state: 'firing' }]);`),
          ],
          hints: ['Keep two pieces of state: firing (boolean) and the current run length.', 'Only emit on transitions, not on every bad window.'],
          why: 'Requiring a sustained breach is the simplest defence against flapping: one slow minute (a GC pause, a cold cache) should not wake anyone. Emitting only transitions mirrors how Prometheus Alertmanager notifies on firing and resolved, rather than once per evaluation.',
          skills: ['observability', 'alerting'],
        },
        {
          slug: 'rate-of-change',
          title: 'Alert on a sudden jump',
          prompt: code`
            Export \`rateOfChange(series, maxIncreasePct)\`. \`series\` is an array of \`{ t, v }\` in time order. Return the \`t\` of every point whose value increased by **more than** \`maxIncreasePct\` percent over the previous point. Skip points whose previous value is 0 or less (percent change is undefined).
            Compare with \`(v - prev) * 100 > maxIncreasePct * prev\` to avoid floating-point division surprises.
          `,
          starter: starter('rateOfChange(series, maxIncreasePct)'),
          sol: 'export function rateOfChange(series, maxIncreasePct) {\n  const out = [];\n  for (let i = 1; i < series.length; i++) {\n    const prev = series[i - 1].v;\n    const v = series[i].v;\n    if (prev <= 0) continue;\n    if ((v - prev) * 100 > maxIncreasePct * prev) out.push(series[i].t);\n  }\n  return out;\n}',
          tests: [
            t('flags big relative jumps', `assert.equal(typeof mod.rateOfChange, 'function', 'export rateOfChange'); const s = [{ t: 0, v: 10 }, { t: 1, v: 12 }, { t: 2, v: 40 }, { t: 3, v: 41 }, { t: 4, v: 20 }, { t: 5, v: 60 }]; assert.deepStrictEqual(mod.rateOfChange(s, 100), [2, 5]);`),
            t('exactly the limit is not more than it', `assert.deepStrictEqual(mod.rateOfChange([{ t: 0, v: 50 }, { t: 1, v: 100 }], 100), []);`),
            t('skips zero baselines', `assert.deepStrictEqual(mod.rateOfChange([{ t: 0, v: 0 }, { t: 1, v: 5 }, { t: 2, v: 30 }], 200), [2]); assert.deepStrictEqual(mod.rateOfChange([], 10), []);`),
          ],
          hints: ['Compare each point with the one before it, starting at index 1.', 'Multiply instead of dividing.'],
          why: 'A static threshold misses a service whose error count jumps from 2 to 40 per minute while still under "100". Relative rules catch that change early. Multiplying both sides avoids dividing by tiny numbers and keeps the boundary exact for integer data.',
          skills: ['observability', 'alerting'],
        },
        {
          slug: 'burn-rate-alert',
          title: 'Multi-window burn-rate paging',
          prompt: code`
            Export \`burnRateAlert({ long, short }, slo, factor)\`. \`long\` and \`short\` are \`{ errors, total }\` counts for a long window (say 1 hour) and a short window (say 5 minutes); \`slo\` is a target such as \`0.999\`.
            Burn rate = \`(errors / total) / (1 - slo)\`, rounded to 2 decimals (\`Math.round(x * 100) / 100\`), and 0 when \`total\` is 0.
            Return \`{ longBurn, shortBurn, page }\` where \`page\` is true only if **both** rounded burn rates are >= \`factor\`.
          `,
          starter: starter('burnRateAlert({ long, short }, slo, factor)'),
          sol: 'export function burnRateAlert({ long, short }, slo, factor) {\n  const burn = ({ errors, total }) => (total === 0 ? 0 : Math.round(((errors / total) / (1 - slo)) * 100) / 100);\n  const longBurn = burn(long);\n  const shortBurn = burn(short);\n  return { longBurn, shortBurn, page: longBurn >= factor && shortBurn >= factor };\n}',
          tests: [
            t('both windows burning fast', `assert.equal(typeof mod.burnRateAlert, 'function', 'export burnRateAlert'); assert.deepStrictEqual(mod.burnRateAlert({ long: { errors: 15, total: 1000 }, short: { errors: 3, total: 100 } }, 0.999, 14.4), { longBurn: 15, shortBurn: 30, page: true });`),
            t('already recovered: short window is calm', `assert.deepStrictEqual(mod.burnRateAlert({ long: { errors: 15, total: 1000 }, short: { errors: 0, total: 100 } }, 0.999, 14.4), { longBurn: 15, shortBurn: 0, page: false });`),
            t('brief blip: long window is calm', `assert.deepStrictEqual(mod.burnRateAlert({ long: { errors: 2, total: 1000 }, short: { errors: 2, total: 100 } }, 0.999, 14.4), { longBurn: 2, shortBurn: 20, page: false });`),
            t('no traffic', `assert.deepStrictEqual(mod.burnRateAlert({ long: { errors: 0, total: 0 }, short: { errors: 0, total: 0 } }, 0.99, 6), { longBurn: 0, shortBurn: 0, page: false });`),
          ],
          hints: ['Write one helper that computes a rounded burn rate from { errors, total }.', 'Rounding hides floating-point noise such as 1 - 0.999 not being exactly 0.001.'],
          why: 'The long window ensures enough budget is at stake to justify a page; the short window ensures the problem is still happening, so a page does not arrive after recovery. Neither alone works: the tests show a recovered incident and a short blip that both stay quiet. This is the SLO error-budget math from the Reliability module turned into an alert.',
          skills: ['observability', 'reliability'],
        },
        {
          slug: 'dedupe-alerts',
          title: 'Suppress repeated notifications',
          prompt: code`
            Export \`dedupeAlerts(alerts, quietMs)\`. \`alerts\` is an array of \`{ t, key }\` sorted by \`t\`. An alert is **sent** if no alert with the same key has been sent yet, or if \`t - lastSentT >= quietMs\` for that key; otherwise it is suppressed.
            Return \`{ sent, suppressed }\`: \`sent\` is the array of sent \`{ t, key }\` objects in order and \`suppressed\` maps each key to how many of its alerts were suppressed (only keys with at least one).
          `,
          starter: starter('dedupeAlerts(alerts, quietMs)'),
          sol: 'export function dedupeAlerts(alerts, quietMs) {\n  const lastSent = new Map();\n  const sent = [];\n  const suppressed = {};\n  for (const a of alerts) {\n    const last = lastSent.get(a.key);\n    if (last === undefined || a.t - last >= quietMs) {\n      lastSent.set(a.key, a.t);\n      sent.push({ t: a.t, key: a.key });\n    } else {\n      suppressed[a.key] = (suppressed[a.key] ?? 0) + 1;\n    }\n  }\n  return { sent, suppressed };\n}',
          tests: [
            t('quiet period per key', `assert.equal(typeof mod.dedupeAlerts, 'function', 'export dedupeAlerts'); const alerts = [{ t: 0, key: 'db-down' }, { t: 10, key: 'db-down' }, { t: 20, key: 'disk' }, { t: 59, key: 'db-down' }, { t: 60, key: 'db-down' }, { t: 70, key: 'disk' }, { t: 100, key: 'db-down' }]; assert.deepStrictEqual(mod.dedupeAlerts(alerts, 60), { sent: [{ t: 0, key: 'db-down' }, { t: 20, key: 'disk' }, { t: 60, key: 'db-down' }], suppressed: { 'db-down': 3, disk: 1 } });`),
            t('quiet period counts from the last sent alert, not the last seen', `const alerts = [0, 30, 60, 90, 120].map((t) => ({ t, key: 'k' })); assert.deepStrictEqual(mod.dedupeAlerts(alerts, 100).sent, [{ t: 0, key: 'k' }, { t: 120, key: 'k' }]);`),
            t('empty', `assert.deepStrictEqual(mod.dedupeAlerts([], 10), { sent: [], suppressed: {} });`),
          ],
          hints: ['Track the time of the last *sent* alert per key in a Map.', 'Suppressed alerts must not reset the quiet period.'],
          why: 'Without dedupe an ongoing outage sends a notification every evaluation, and on-call engineers start ignoring the channel. Measuring the quiet period from the last sent notification (not the last suppressed one) guarantees a reminder eventually gets through during a long incident. It is the same keyed-timestamp idea as a per-key rate limiter.',
          skills: ['observability', 'alerting'],
        },
      ],
      ['observability'],
    ),
    writtenEx({
      slug: 'review-alert-config',
      title: 'Review an on-call alert configuration',
      format: 'pr-review',
      difficulty: 2,
      skills: ['observability', 'reliability'],
      prompt: code`
        The payments API has an SLO of 99.9% successful requests over 30 days and serves about 2,000 requests per minute by day and 50 per minute at night. A PR proposes these alert rules:

        1. Page on-call whenever p99 latency is above 800 ms in any single 1-minute window.
        2. Page on-call when the error **count** exceeds 50 in a 5-minute window.
        3. Page on-call when CPU on any host exceeds 80%.
        4. Every rule re-notifies on each 1-minute evaluation while true; there is no grouping.

        Last month the team received 400 pages, most of which resolved by themselves within two minutes. Review the rules and propose a replacement set.
      `,
      starter: 'Problems with the current rules:\n\nProposed rules:\n\nHow you would validate them:\n',
      solution: code`
        Problems: (1) A single 1-minute window over 800 ms pages on every GC pause or cold cache, causing flapping; most of the 400 self-resolving pages come from this. Require the condition for several consecutive windows, or alert on the latency SLI over a longer window. (2) An absolute error count ignores traffic: 50 errors at 2,000 req/min over 5 minutes is 0.5% (5x budget burn), but at night 50 errors out of 250 requests is 20% and the rule may still fire too late or, if traffic is lower, never. Use error rate relative to the SLO. (3) CPU at 80% is a cause, not a user-facing symptom; it should be a dashboard or ticket, not a page. (4) Re-notifying every minute floods the channel; group by alert key and suppress repeats for a quiet period, while still sending a resolved notification.

        Proposed: page on a multi-window burn rate: burn >= 14.4 over both 1 hour and 5 minutes (about 2% of the 30-day budget per hour); open a ticket for burn >= 6 over 6 hours and 30 minutes. For latency, define an SLI "fraction of requests under 800 ms" with its own SLO and apply the same burn-rate rules. Deduplicate notifications per key with a 30-minute quiet period.

        Validate: replay last month's metrics through the new rules and count pages (expect a handful), confirm every real incident from the postmortem log would still have paged, and review the rules after a month of use.
      `,
      rubric: [
        { id: 'flapping', label: 'Explains that single-window latency paging causes flapping and requires a sustained condition or longer window.' },
        { id: 'rate-not-count', label: 'Explains why an absolute error count is wrong across 2,000 vs 50 requests per minute and switches to an error rate.' },
        { id: 'symptom-not-cause', label: 'Moves CPU from paging to dashboards or tickets because it is a cause rather than a user-visible symptom.' },
        { id: 'burn-rate', label: 'Proposes SLO burn-rate alerts with both a long and a short window and concrete thresholds.' },
        { id: 'dedupe', label: 'Adds deduplication or grouping of repeated notifications with a quiet period.' },
        { id: 'validation', label: 'Proposes validating the new rules by replaying historical data against past incidents.' },
      ],
      hints: ['For each rule, ask: does this fire when users are hurting, and only then?', 'What does 50 errors mean at 2,000 requests per minute vs 50?'],
      explanation:
        'Alert fatigue comes from rules that fire on noise, on causes rather than symptoms, or repeatedly for one incident. Tying alerts to the SLO via burn rate makes "is this worth waking someone?" a calculation, the two windows remove both slow detection and late pages, and deduplication keeps one incident to one conversation. Replaying history turns the proposal from opinion into evidence.',
    }),
    codeEx({
      slug: 'analyze-trace-challenge',
      title: 'Challenge: analyze a raw trace',
      difficulty: 3,
      prompt: code`
        Export \`analyzeTrace(spans)\` for a simulated trace. Each span is \`{ id, parentId, name, start, end }\`.

        - **Orphans**: a span whose \`parentId\` is not \`null\` and does not match any span id is an orphan. Exclude orphans from the tree (their descendants still attach to them, but are unreachable from the root). Return orphan ids sorted ascending.
        - **Root**: the span with \`parentId === null\`; if several, the one with the smallest \`start\` (ties: first in input order). If there is none, return \`null\`.
        - \`totalMs\` = root \`end - start\`.
        - \`criticalPath\`: names from the root, repeatedly moving to the child with the largest \`end\`; ties go to the child with the smaller \`start\`, then the one earlier in input order.
        - \`slowest\`: among spans reachable from the root, \`{ name, selfMs }\` with the largest self time, where self time is duration minus the length of the **union** of its direct children's intervals clipped to the span. Ties: the earlier span in input order.

        Return \`{ rootId, totalMs, criticalPath, slowest, orphans }\`.
      `,
      starter: starter('analyzeTrace(spans)'),
      solution: code`
        export function analyzeTrace(spans) {
          const byId = new Map(spans.map((s) => [s.id, s]));
          const orphans = spans
            .filter((s) => s.parentId !== null && !byId.has(s.parentId))
            .map((s) => s.id)
            .sort();
          const children = new Map();
          for (const s of spans) {
            if (s.parentId === null || !byId.has(s.parentId)) continue;
            if (!children.has(s.parentId)) children.set(s.parentId, []);
            children.get(s.parentId).push(s);
          }
          let root = null;
          for (const s of spans) if (s.parentId === null && (root === null || s.start < root.start)) root = s;
          if (root === null) return null;

          const kids = (s) => children.get(s.id) ?? [];
          const criticalPath = [root.name];
          let current = root;
          while (kids(current).length > 0) {
            let next = kids(current)[0];
            for (const c of kids(current)) if (c.end > next.end || (c.end === next.end && c.start < next.start)) next = c;
            criticalPath.push(next.name);
            current = next;
          }

          const selfMs = (s) => {
            const iv = kids(s)
              .map((c) => [Math.max(c.start, s.start), Math.min(c.end, s.end)])
              .filter(([a, b]) => b > a)
              .sort((x, y) => x[0] - y[0]);
            let covered = 0;
            let runStart = null;
            let runEnd = null;
            for (const [a, b] of iv) {
              if (runEnd === null || a > runEnd) {
                if (runEnd !== null) covered += runEnd - runStart;
                runStart = a;
                runEnd = b;
              } else runEnd = Math.max(runEnd, b);
            }
            if (runEnd !== null) covered += runEnd - runStart;
            return s.end - s.start - covered;
          };

          const reachable = new Set();
          const stack = [root];
          while (stack.length) {
            const s = stack.pop();
            reachable.add(s.id);
            stack.push(...kids(s));
          }
          let slowest = null;
          for (const s of spans) {
            if (!reachable.has(s.id)) continue;
            const ms = selfMs(s);
            if (slowest === null || ms > slowest.selfMs) slowest = { name: s.name, selfMs: ms };
          }
          return { rootId: root.id, totalMs: root.end - root.start, criticalPath, slowest, orphans };
        }
      `,
      tests: [
        t('a sequential checkout trace', `assert.equal(typeof mod.analyzeTrace, 'function', 'export analyzeTrace'); const spans = [{ id: 'c', parentId: 'a', name: 'db.query', start: 20, end: 90 }, { id: 'a', parentId: null, name: 'POST /checkout', start: 0, end: 120 }, { id: 'b', parentId: 'a', name: 'auth', start: 2, end: 15 }, { id: 'd', parentId: 'c', name: 'pool.acquire', start: 20, end: 35 }]; assert.deepStrictEqual(mod.analyzeTrace(spans), { rootId: 'a', totalMs: 120, criticalPath: ['POST /checkout', 'db.query', 'pool.acquire'], slowest: { name: 'db.query', selfMs: 55 }, orphans: [] });`),
        t('parallel fan-out uses the union for self time', `const spans = [{ id: 'r', parentId: null, name: 'GET /search', start: 0, end: 100 }, { id: 's1', parentId: 'r', name: 'shard-1', start: 5, end: 60 }, { id: 's2', parentId: 'r', name: 'shard-2', start: 5, end: 95 }, { id: 's3', parentId: 'r', name: 'shard-3', start: 10, end: 40 }]; const out = mod.analyzeTrace(spans); assert.deepStrictEqual(out.criticalPath, ['GET /search', 'shard-2']); assert.deepStrictEqual(out.slowest, { name: 'shard-2', selfMs: 90 }); assert.equal(out.totalMs, 100);`),
        t('orphans are reported and excluded', `const spans = [{ id: 'r', parentId: null, name: 'job', start: 0, end: 50 }, { id: 'o', parentId: 'missing', name: 'lost', start: 0, end: 500 }, { id: 'oc', parentId: 'o', name: 'lost-child', start: 0, end: 400 }, { id: 'k', parentId: 'r', name: 'work', start: 10, end: 20 }, { id: 'a0', parentId: 'nope', name: 'x', start: 1, end: 2 }]; assert.deepStrictEqual(mod.analyzeTrace(spans), { rootId: 'r', totalMs: 50, criticalPath: ['job', 'work'], slowest: { name: 'job', selfMs: 40 }, orphans: ['a0', 'o'] });`),
        t('critical path ties prefer the earlier start', `const spans = [{ id: 'r', parentId: null, name: 'root', start: 0, end: 30 }, { id: 'late', parentId: 'r', name: 'late-start', start: 10, end: 25 }, { id: 'early', parentId: 'r', name: 'early-start', start: 2, end: 25 }]; assert.deepStrictEqual(mod.analyzeTrace(spans).criticalPath, ['root', 'early-start']);`),
        t('multiple roots and no root', `const spans = [{ id: 'r2', parentId: null, name: 'second', start: 5, end: 6 }, { id: 'r1', parentId: null, name: 'first', start: 1, end: 9 }]; assert.equal(mod.analyzeTrace(spans).rootId, 'r1'); assert.equal(mod.analyzeTrace([{ id: 'x', parentId: 'y', name: 'x', start: 0, end: 1 }]), null);`),
      ],
      hints: [
        'Index spans by id, then build a children map that skips spans whose parent is missing.',
        'Walk down from the root picking the latest-ending child for the critical path; collect reachable spans with a stack.',
        'Self time: clip and sort each span\'s child intervals, merge overlaps, subtract the merged length.',
      ],
      explanation:
        'This is what a trace viewer computes when you open a trace: it reconstructs the tree (the parent-pointer-to-tree build from Data Structures & Algorithms), handles spans whose parents were dropped by sampling, highlights the critical path and ranks spans by self time. The two answers can differ: the critical path tells you which chain bounded latency, while self time tells you where that chain actually spent its milliseconds. Merging child intervals keeps parallel fan-out from producing negative or double-counted self time.',
      skills: ['tracing', 'observability'],
    }),
  ],
);

export default module_('observability', 'Observability', [logsMetrics, tracesAlerts]);
